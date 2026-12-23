const crypto = require('crypto');
const express = require('express');
const fs = require('fs');
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const sharp = require('sharp');
const { Post } = require('./models');

const CHANNELS = ['facebook', 'instagram']; // keep in sync with src/channels.js
const INSTAGRAM_CAPTION_MAX = 2200;
const IMAGE_WIDTH_MAX = 1440; // the widest image Instagram accepts
const CAPTION_MAX = 5000;
const MAX_IMAGES = 4;
const MAX_FILE_MB = 200; // keep in sync with src/pages/PostEditor.js

// Identifies a file from its first bytes, because the type a browser sends can be faked
const detectType = (head) => {
  const ascii = (start, end) => head.toString('latin1', start, end);
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12);
    if (brand === 'qt  ') return 'video/quicktime';
    // Photos such as HEIC use the same container, so accept only known video brands
    if (/^(iso[m2-9]|mp4[12]|avc1|M4V |MSNV|mmp4|dash|3g[p2])/.test(brand)) return 'video/mp4';
  }
  return null;
};

const readType = async (file) => {
  const handle = await fs.promises.open(file, 'r');
  try {
    const head = Buffer.alloc(16);
    await handle.read(head, 0, 16, 0);
    return detectType(head);
  } finally {
    await handle.close();
  }
};

const publicPost = (post) => ({
  id: post._id,
  status: post.status,
  channels: post.channels,
  caption: post.caption,
  channelCaptions: Object.fromEntries(post.channelCaptions || []),
  media: post.media.map((item, index) => ({
    url: `/api/posts/${post._id}/media/${index}`,
    type: item.mime.split('/')[0],
    name: item.name,
  })),
  scheduledAt: post.scheduledAt || null,
  results: post.deliveries.map(({ channel, state, error, url }) => ({ channel, state, error, url })),
  updatedAt: post.updatedAt,
});

class BadRequest extends Error {}
class Locked extends Error {}

const publishedChannels = (post) => (
  post.deliveries.filter(({ state }) => state === 'published').map(({ channel }) => channel)
);

// Turns the form fields into post values, or throws BadRequest with a message for the user.
// Fields that were not sent keep the value the post already has.
const parseFields = (body, post) => {
  const json = (value, fallback) => {
    try {
      return value === undefined ? fallback : JSON.parse(value);
    } catch (error) {
      throw new BadRequest('The post could not be read');
    }
  };

  const channels = json(body.channels, [...post.channels]);
  if (!Array.isArray(channels) || channels.some((c) => !CHANNELS.includes(c))) {
    throw new BadRequest('Choose from the available channels');
  }

  const caption = typeof body.caption === 'string' ? body.caption : post.caption;
  const given = json(body.channelCaptions, Object.fromEntries(post.channelCaptions)) || {};
  const channelCaptions = {};
  CHANNELS.forEach((channel) => {
    if (typeof given[channel] === 'string' && given[channel].trim()) {
      channelCaptions[channel] = given[channel];
    }
  });
  if ([caption, ...Object.values(channelCaptions)].some((c) => c.length > CAPTION_MAX)) {
    throw new BadRequest(`Captions can be up to ${CAPTION_MAX} characters`);
  }

  const status = ['draft', 'planned'].includes(body.status) ? body.status : post.status;
  let scheduledAt = body.scheduledAt === undefined ? post.scheduledAt : undefined;
  if (body.scheduledAt) {
    scheduledAt = new Date(body.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) throw new BadRequest('Choose a valid date and time');
  }
  return { status, channels: [...new Set(channels)], caption, channelCaptions, scheduledAt };
};

// Rules a post must meet before it goes on the calendar. Drafts can be incomplete.
const checkPlanned = (fields, media) => {
  if (fields.status !== 'planned') return;
  if (!fields.channels.length) throw new BadRequest('Select at least one channel');
  if (!fields.scheduledAt) throw new BadRequest('Choose a date and time');
  if (fields.scheduledAt <= new Date()) throw new BadRequest('Choose a time in the future');
  fields.channels.forEach((channel) => {
    const caption = fields.channelCaptions[channel] || fields.caption;
    if (channel === 'instagram') {
      if (!media.length) throw new BadRequest('Instagram: add an image or video');
      if (caption.length > INSTAGRAM_CAPTION_MAX) {
        throw new BadRequest(`Instagram: the caption can be up to ${INSTAGRAM_CAPTION_MAX} characters`);
      }
      if ((caption.match(/#[^\s#]+/g) || []).length > 30) {
        throw new BadRequest('Instagram: use up to 30 hashtags');
      }
      media.filter(({ width }) => width).forEach(({ width, height }) => {
        if (width < 320) throw new BadRequest('Instagram: images must be at least 320 pixels wide');
        // A little slack, because resizing rounds to whole pixels
        if (width / height < 0.795 || width / height > 1.92) {
          throw new BadRequest('Instagram: images can\'t be taller than 4:5 or wider than 1.91:1. Crop the image');
        }
      });
    }
    if (!caption.trim() && !media.length) {
      throw new BadRequest('Add a caption, an image or a video');
    }
  });
};

// Instagram only takes JPEG, so every image is stored as one. This also turns photos the
// right way up and drops hidden details such as where they were taken.
const prepareImage = async (file) => {
  try {
    const { data, info } = await sharp(file)
      .rotate()
      .flatten({ background: '#fff' })
      .resize({ width: IMAGE_WIDTH_MAX, withoutEnlargement: true })
      .jpeg({ quality: 90 })
      .toBuffer({ resolveWithObject: true });
    await fs.promises.writeFile(file, data);
    return { mime: 'image/jpeg', width: info.width, height: info.height };
  } catch (error) {
    throw new BadRequest('That image could not be read. Try a different file');
  }
};

module.exports = function createPosts({ requireAuth, uploadsDir, secrets }) {
  fs.mkdirSync(uploadsDir, { recursive: true });

  const upload = multer({
    storage: multer.diskStorage({
      destination: uploadsDir,
      filename: (req, file, cb) => cb(null, crypto.randomUUID()),
    }),
    limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: MAX_IMAGES },
  }).array('media', MAX_IMAGES);

  const receiveFiles = (req, res, next) => upload(req, res, (error) => {
    if (!error) return next();
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ message: `Files can be up to ${MAX_FILE_MB} MB` });
    }
    if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ message: `Add up to ${MAX_IMAGES} images or one video` });
    }
    next(error);
  });

  const removeFiles = (names) => Promise.all(names.map((name) => (
    fs.promises.unlink(path.join(uploadsDir, name)).catch((error) => {
      if (error.code !== 'ENOENT') console.error('Could not delete media:', error.message);
    })
  )));

  const describeFiles = async (files) => {
    const media = await Promise.all(files.map(async (file) => {
      const mime = await readType(file.path);
      if (!mime) throw new BadRequest('Use JPG, PNG or WebP images, or MP4 or MOV video');
      const details = mime.startsWith('image/') ? await prepareImage(file.path) : { mime };
      return { file: file.filename, name: file.originalname, ...details };
    }));
    if (media.length > 1 && media.some((item) => item.mime.startsWith('video/'))) {
      throw new BadRequest(`Add up to ${MAX_IMAGES} images or one video`);
    }
    return media;
  };

  const findOwn = async (req, res, next) => {
    try {
      req.post = mongoose.isValidObjectId(req.params.id)
        && await Post.findOne({ _id: req.params.id, user: req.user._id });
      if (!req.post) return res.status(404).json({ message: 'Post not found' });
      next();
    } catch (error) {
      next(error);
    }
  };

  // Creates or updates a post. New files replace the old ones; without new files the old ones stay.
  const save = async (req, res, next) => {
    const files = req.files || [];
    try {
      const post = req.post || new Post({ user: req.user._id });
      if (post.status === 'publishing') throw new Locked('This post is being sent, so it can\'t be changed');
      if (post.status === 'published') throw new Locked('This post has been published, so it can\'t be changed');
      const fields = parseFields(req.body, post);
      // After a partial failure, channels that worked stay as they are and are never sent again
      const done = publishedChannels(post);
      const remaining = fields.channels.filter((channel) => !done.includes(channel));
      if (done.length && !remaining.length) throw new BadRequest('Select a channel that hasn\'t been sent yet');
      const added = await describeFiles(files);
      const replaceMedia = added.length > 0 || req.body.removeMedia === 'true';
      const oldFiles = replaceMedia ? post.media.map((item) => item.file) : [];
      const media = replaceMedia ? added : post.media;
      checkPlanned({ ...fields, channels: remaining }, media);

      post.set({ ...fields, media, channels: [...done, ...remaining] });
      if (fields.status !== 'failed') {
        const planned = fields.status === 'planned';
        post.deliveries = [
          ...post.deliveries.filter(({ state }) => state === 'published'),
          ...(planned ? remaining.map((channel) => ({ channel })) : []),
        ];
        post.nextRunAt = planned ? fields.scheduledAt : undefined;
      }
      const isNew = post.isNew;
      await post.save();
      await removeFiles(oldFiles);
      res.status(isNew ? 201 : 200).json({ post: publicPost(post) });
    } catch (error) {
      await removeFiles(files.map((file) => file.filename));
      if (error instanceof BadRequest) return res.status(400).json({ message: error.message });
      if (error instanceof Locked) return res.status(409).json({ message: error.message });
      if (['VersionError', 'DocumentNotFoundError'].includes(error.name)) {
        return res.status(409).json({ message: 'This post was changed somewhere else. Reload it and try again' });
      }
      next(error);
    }
  };

  const router = express.Router();
  router.use('/posts', requireAuth);

  router.get('/posts', async (req, res, next) => {
    try {
      const posts = await Post.find({ user: req.user._id }).sort({ scheduledAt: 1, updatedAt: -1 });
      res.json({ posts: posts.map(publicPost) });
    } catch (error) {
      next(error);
    }
  });

  router.post('/posts', receiveFiles, save);
  router.get('/posts/:id', findOwn, (req, res) => res.json({ post: publicPost(req.post) }));
  router.patch('/posts/:id', findOwn, receiveFiles, save);

  router.delete('/posts/:id', findOwn, async (req, res, next) => {
    try {
      const deleted = await Post.findOneAndDelete({ _id: req.post._id, status: { $ne: 'publishing' } });
      if (!deleted) return res.status(409).json({ message: 'This post is being sent. Try again in a few minutes' });
      await removeFiles(deleted.media.map((item) => item.file));
      res.json({ message: 'Post deleted' });
    } catch (error) {
      next(error);
    }
  });

  const sendMedia = (item, res, next) => {
    res.set({
      'Content-Type': item.mime,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-cache',
    });
    res.sendFile(item.file, { root: uploadsDir }, (error) => {
      if (error && !res.headersSent) next(error);
    });
  };

  const itemAt = (post, index) => (/^\d$/.test(index) ? post.media[Number(index)] : undefined);

  router.get('/posts/:id/media/:index', findOwn, (req, res, next) => {
    const item = itemAt(req.post, req.params.index);
    if (!item) return res.status(404).json({ message: 'File not found' });
    sendMedia(item, res, next);
  });

  // Instagram collects media from here. It can't log in, so the link itself is signed and expires.
  router.get('/media/:id/:index/:expires/:signature', async (req, res, next) => {
    try {
      const { id, index, expires, signature } = req.params;
      const post = mongoose.isValidObjectId(id) && await Post.findById(id);
      const item = post && itemAt(post, index);
      if (!item || !secrets.isValidLink(item.file, expires, signature)) {
        return res.status(404).json({ message: 'File not found' });
      }
      sendMedia(item, res, next);
    } catch (error) {
      next(error);
    }
  });

  return router;
};
