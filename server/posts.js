const crypto = require('crypto');
const express = require('express');
const fs = require('fs');
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const { Post } = require('./models');

const CHANNELS = ['facebook', 'instagram']; // keep in sync with src/channels.js
const INSTAGRAM_CAPTION_MAX = 2200;
const CAPTION_MAX = 5000;
const MAX_IMAGES = 4;
const MAX_FILE_MB = 200; // keep in sync with src/pages/PostEditor.js

// Identifies a file from its first bytes, because the type a browser sends can be faked
const detectType = (head) => {
  const ascii = (start, end) => head.toString('latin1', start, end);
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (head.readUInt32BE(0) === 0x1a45dfa3) return 'video/webm';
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
  updatedAt: post.updatedAt,
});

class BadRequest extends Error {}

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
    }
    if (!caption.trim() && !media.length) {
      throw new BadRequest('Add a caption, an image or a video');
    }
  });
};

module.exports = function createPosts({ requireAuth, uploadsDir }) {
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
      if (!mime) throw new BadRequest('Use JPG, PNG or WebP images, or MP4, MOV or WebM video');
      return { file: file.filename, mime, name: file.originalname };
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
      const fields = parseFields(req.body, post);
      const added = await describeFiles(files);
      const replaceMedia = added.length > 0 || req.body.removeMedia === 'true';
      const oldFiles = replaceMedia ? post.media.map((item) => item.file) : [];
      const media = replaceMedia ? added : post.media;
      checkPlanned(fields, media);

      post.set({ ...fields, media });
      const isNew = post.isNew;
      await post.save();
      await removeFiles(oldFiles);
      res.status(isNew ? 201 : 200).json({ post: publicPost(post) });
    } catch (error) {
      await removeFiles(files.map((file) => file.filename));
      if (error instanceof BadRequest) return res.status(400).json({ message: error.message });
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
      const deleted = await Post.findOneAndDelete({ _id: req.post._id });
      if (deleted) await removeFiles(deleted.media.map((item) => item.file));
      res.json({ message: 'Post deleted' });
    } catch (error) {
      next(error);
    }
  });

  router.get('/posts/:id/media/:index', findOwn, (req, res, next) => {
    const item = /^\d$/.test(req.params.index) && req.post.media[Number(req.params.index)];
    if (!item) return res.status(404).json({ message: 'File not found' });
    res.set({
      'Content-Type': item.mime,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-cache',
    });
    res.sendFile(item.file, { root: uploadsDir }, (error) => {
      if (error && !res.headersSent) next(error);
    });
  });

  return router;
};
