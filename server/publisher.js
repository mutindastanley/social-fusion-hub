// Sends planned posts when their time comes
const path = require('path');
const { MetaError } = require('./meta');
const { Channel, Post } = require('./models');

const MINUTE = 60 * 1000;
const RETRY_AFTER = [1 * MINUTE, 5 * MINUTE, 15 * MINUTE];
const CHECK_EVERY = 1 * MINUTE; // Meta asks for one status check a minute, for five minutes at most
const MAX_CHECKS = 5;
const TOO_LATE = 60 * MINUTE;
// How long one run may work on a post before another run may take over.
// It must be longer than the slowest upload.
const CLAIM = 20 * MINUTE;

const NAMES = { facebook: 'Facebook', instagram: 'Instagram' };
const NOT_SURE = 'We couldn\'t confirm whether this was posted. Check your account before you try again.';

// Stops work on a channel for now. It isn't an error and doesn't use up a retry.
class NotReady extends Error {}
class Unconfirmed extends Error {}

module.exports = function createPublisher({ meta, secrets, uploadsDir, publicUrl, now = () => new Date() }) {
  const later = (ms) => new Date(now().getTime() + ms);

  const sendToFacebook = async ({ post, caption, account, token, goPublic }) => {
    const files = post.media.map((item) => ({
      path: path.join(uploadsDir, item.file), mime: item.mime, name: item.name,
    }));
    const page = account.accountId;
    let result;
    if (!files.length) {
      result = await goPublic(() => meta.postText(token, page, caption));
    } else if (files[0].mime.startsWith('video/')) {
      result = await goPublic(() => meta.postVideo(token, page, files[0], caption));
    } else if (files.length === 1) {
      result = await goPublic(() => meta.postPhoto(token, page, files[0], caption));
    } else {
      const ids = [];
      for (const file of files) ids.push((await meta.uploadPhoto(token, page, file)).id);
      result = await goPublic(() => meta.postPhotos(token, page, ids, caption));
    }
    const id = result.post_id || result.id;
    return { id, url: `https://www.facebook.com/${id}` };
  };

  const prepareInstagram = async ({ post, caption, account, token }) => {
    const create = async (params) => (await meta.createContainer(token, account.accountId, params)).id;
    const link = (index) => publicUrl + secrets.mediaPath(post, index);
    if (post.media[0].mime.startsWith('video/')) {
      return create({ media_type: 'REELS', video_url: link(0), caption });
    }
    if (post.media.length === 1) return create({ image_url: link(0), caption });
    const children = [];
    for (let index = 0; index < post.media.length; index += 1) {
      children.push(await create({ image_url: link(index), is_carousel_item: 'true' }));
    }
    return create({ media_type: 'CAROUSEL', children: children.join(','), caption });
  };

  // Finds a post that went out just before the server stopped. Two posts can share a caption,
  // so it only answers when a single post fits.
  const findOnInstagram = async ({ post, caption, account, token }) => {
    const plain = (text) => (text || '').replace(/\s+/g, ' ').trim();
    const matches = (await meta.recentPosts(token, account.accountId)).filter((item) => (
      plain(item.caption) === plain(caption) && new Date(item.timestamp) >= post.scheduledAt
    ));
    return matches.length === 1 ? { id: matches[0].id, url: matches[0].permalink } : {};
  };

  const sendToInstagram = async (context) => {
    const { post, delivery, account, token, goPublic } = context;
    if (!publicUrl) {
      throw new MetaError('permanent', 'Instagram can only collect media from a public web address, and this server doesn\'t have one yet');
    }
    if (!delivery.containerId) {
      delivery.containerId = await prepareInstagram(context);
      await post.save();
    }
    const status = await meta.containerStatus(token, delivery.containerId);
    // The last run published it but stopped before saving the post's own ID and link.
    // The post is live, so it still counts as published when they can't be found.
    if (status === 'PUBLISHED') return findOnInstagram(context).catch(() => ({}));
    if (status === 'ERROR' || status === 'EXPIRED') {
      delivery.containerId = undefined;
      throw new MetaError('permanent', 'Instagram couldn\'t use this image or video. Try a different file');
    }
    if (status !== 'FINISHED') {
      delivery.checks += 1;
      if (delivery.checks < MAX_CHECKS) throw new NotReady();
      delivery.checks = 0;
      throw new MetaError('temporary', 'Instagram took too long to process the media');
    }
    const { id } = await goPublic(() => meta.publishContainer(token, account.accountId, delivery.containerId));
    // The post is live, so a missing link must not count as a failure
    const url = await meta.permalink(token, id).catch(() => undefined);
    return { id, url };
  };

  const deliver = async (post, delivery) => {
    const { channel } = delivery;
    const fail = (message) => Object.assign(delivery, { state: 'failed', error: message });
    const interrupted = delivery.state === 'sending';

    // Instagram can tell us whether an interrupted post went out. Facebook can't.
    if (interrupted && channel === 'facebook') return fail(NOT_SURE);
    const started = interrupted || delivery.retries || delivery.checks || delivery.containerId;
    if (!started && now() - post.scheduledAt > TOO_LATE) {
      return fail('The server was off at the planned time, so this wasn\'t sent. Choose a new time.');
    }

    const account = await Channel.findOne({ user: post.user, channel });
    if (!account) return fail(`${NAMES[channel]} isn't connected. Connect it, then choose a new time.`);

    // Runs the one call that makes the post public
    const goPublic = async (request) => {
      delivery.state = 'sending';
      await post.save();
      try {
        return await request();
      } catch (error) {
        // For Instagram, the next try first checks whether this one worked
        if (error.kind === 'unknown' && channel === 'facebook') throw new Unconfirmed();
        throw error;
      }
    };

    try {
      if (!secrets.canDecrypt(account.token)) throw new MetaError('reconnect', 'The saved login can\'t be read');
      const context = {
        post,
        delivery,
        account,
        goPublic,
        token: secrets.decrypt(account.token),
        caption: post.channelCaptions.get(channel) || post.caption,
      };
      const { id, url } = await (channel === 'facebook' ? sendToFacebook : sendToInstagram)(context);
      Object.assign(delivery, { state: 'published', remoteId: id, url, error: undefined });
    } catch (error) {
      if (error instanceof NotReady) {
        delivery.state = 'waiting';
        delivery.nextAttemptAt = later(CHECK_EVERY);
      } else if (error instanceof Unconfirmed) {
        fail(NOT_SURE);
      } else if (error.kind === 'reconnect') {
        await Channel.updateOne({ _id: account._id }, { needsReconnect: true });
        fail(`${NAMES[channel]} needs to be connected again. Connect it, then choose a new time.`);
      } else if (error.kind === 'temporary' || error.kind === 'unknown') {
        if (delivery.retries >= RETRY_AFTER.length) {
          fail(`${NAMES[channel]} didn't accept this after several tries: ${error.message}`);
        } else {
          delivery.state = 'waiting';
          delivery.error = error.message;
          delivery.nextAttemptAt = later(RETRY_AFTER[delivery.retries]);
          delivery.retries += 1;
        }
      } else if (error.kind === 'permanent') {
        fail(error.message);
      } else {
        console.error(`Publishing to ${channel} failed:`, error);
        fail('Something went wrong on our side. Choose a new time to try again.');
      }
    }
  };

  const publish = async (post) => {
    // Posts planned before publishing was added have no deliveries yet
    if (!post.deliveries.length) post.deliveries = post.channels.map((channel) => ({ channel }));
    for (const delivery of post.deliveries) {
      const open = ['waiting', 'sending'].includes(delivery.state);
      if (open && !(delivery.nextAttemptAt > now())) {
        await deliver(post, delivery);
        await post.save();
      }
    }
    const waiting = post.deliveries.filter(({ state }) => state === 'waiting');
    if (waiting.length) {
      post.nextRunAt = new Date(Math.min(...waiting.map((item) => item.nextAttemptAt || now())));
    } else {
      post.status = post.deliveries.every(({ state }) => state === 'published') ? 'published' : 'failed';
      post.nextRunAt = undefined;
    }
    await post.save();
  };

  let running = false;
  return async function publishDuePosts() {
    if (running) return;
    running = true;
    try {
      for (;;) {
        // Claiming is one database step, so two servers can't send the same post.
        // The version change makes an edit that is already open fail to save.
        const post = await Post.findOneAndUpdate(
          {
            status: { $in: ['planned', 'publishing'] },
            $or: [{ nextRunAt: { $lte: now() } }, { nextRunAt: null, scheduledAt: { $lte: now() } }],
          },
          { $set: { status: 'publishing', nextRunAt: later(CLAIM) }, $inc: { __v: 1 } },
          { sort: { nextRunAt: 1 }, new: true }
        );
        if (!post) return;
        try {
          await publish(post);
        } catch (error) {
          // The claim runs out later, and the saved state shows how far this got
          console.error('Publisher stopped on a post:', error.message);
        }
      }
    } finally {
      running = false;
    }
  };
};
