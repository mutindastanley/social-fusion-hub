const express = require('express');
const jwt = require('jsonwebtoken');
const { Channel, PageChoice } = require('./models');

const CHOICE_MS = 15 * 60 * 1000;

// Connects a business's Facebook Page and the Instagram account linked to it
module.exports = function createChannels({ auth, meta, secrets, jwtSecret, apiUrl, siteUrl, canReachMedia }) {
  const redirectUri = `${apiUrl}/api/channels/meta/callback`;
  const router = express.Router();

  const connect = async (user, page) => {
    const save = (channel, accountId, name) => Channel.findOneAndUpdate(
      { user, channel },
      { accountId, name, token: page.token, needsReconnect: false },
      { upsert: true }
    );
    await save('facebook', page.pageId, page.name);
    if (page.instagramId) await save('instagram', page.instagramId, page.instagramName);
    // Don't keep an Instagram account that belongs to a different Page
    else await Channel.deleteOne({ user, channel: 'instagram' });
    await PageChoice.deleteOne({ user });
  };

  router.get('/channels', auth.requireAuth, async (req, res, next) => {
    try {
      const user = req.user._id;
      const [connected, choice] = await Promise.all([
        Channel.find({ user }),
        PageChoice.findOne({ user, expiresAt: { $gt: new Date() } }),
      ]);
      res.json({
        available: meta.configured,
        canReachMedia,
        connected: connected.map(({ channel, name, needsReconnect, token }) => ({
          id: channel,
          name,
          // A saved login can't be read any more once JWT_SECRET changes
          needsReconnect: needsReconnect || !secrets.canDecrypt(token),
        })),
        pages: choice ? choice.pages.map(({ pageId, name, instagramName }) => ({
          id: pageId, name, instagram: instagramName || null,
        })) : [],
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/channels/meta/start', auth.requireAuth, (req, res) => {
    if (!meta.configured) {
      return res.status(503).json({ message: 'Connecting accounts isn\'t set up on this server yet' });
    }
    // Ties the Facebook login to this user, so nobody can attach their own Page to someone else
    const state = jwt.sign({ connect: String(req.user._id) }, jwtSecret, { expiresIn: '10m' });
    res.json({ url: meta.loginUrl({ redirectUri, state }) });
  });

  // Facebook sends the browser back here after the login
  router.get('/channels/meta/callback', async (req, res) => {
    const finish = (result) => res.redirect(`${siteUrl}/channels?result=${result}`);
    try {
      const user = await auth.readUser(req);
      const { connect: startedBy } = jwt.verify(String(req.query.state), jwtSecret, { algorithms: ['HS256'] });
      if (!user || !startedBy || startedBy !== String(user._id)) return finish('failed');
      if (req.query.error || !req.query.code) return finish('denied');

      const found = await meta.getPages({ code: String(req.query.code), redirectUri });
      const pages = found.map((page) => {
        const instagram = page.instagram_business_account || {};
        return {
          pageId: page.id,
          name: page.name,
          token: secrets.encrypt(page.access_token),
          instagramId: instagram.id,
          instagramName: instagram.username,
        };
      });
      if (!pages.length) return finish('no-pages');
      if (pages.length === 1) {
        await connect(user._id, pages[0]);
        return finish('connected');
      }
      await PageChoice.findOneAndUpdate(
        { user: user._id },
        { pages, expiresAt: new Date(Date.now() + CHOICE_MS) },
        { upsert: true }
      );
      finish('choose');
    } catch (error) {
      console.error('Could not connect Facebook:', error.message);
      finish('failed');
    }
  });

  router.post('/channels/meta/page', auth.requireAuth, async (req, res, next) => {
    try {
      const choice = await PageChoice.findOne({ user: req.user._id, expiresAt: { $gt: new Date() } });
      const page = choice && choice.pages.find(({ pageId }) => pageId === req.body.id);
      if (!page) return res.status(400).json({ message: 'That choice has expired. Connect again' });
      await connect(req.user._id, page);
      res.json({ message: 'Connected' });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/channels/:channel', auth.requireAuth, async (req, res, next) => {
    try {
      await Channel.deleteOne({ user: req.user._id, channel: String(req.params.channel) });
      res.json({ message: 'Disconnected' });
    } catch (error) {
      next(error);
    }
  });

  return router;
};
