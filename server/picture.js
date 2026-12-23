const express = require('express');
const multer = require('multer');
const sharp = require('sharp');
const detectType = require('./fileType');
const { User } = require('./models');

const MAX_FILE_MB = 10; // keep in sync with src/components/ProfilePicture.js
const SIZE = 320;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: 1 },
}).single('picture');

const receivePicture = (req, res, next) => upload(req, res, (error) => {
  if (!error) return next();
  if (error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ message: `Pictures can be up to ${MAX_FILE_MB} MB` });
  }
  if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({ message: 'Choose one picture' });
  }
  next(error);
});

// Crops to a small square, turns photos the right way up and drops hidden details such as
// where they were taken
const preparePicture = (data) => sharp(data)
  .rotate()
  .flatten({ background: '#fff' })
  .resize({ width: SIZE, height: SIZE, fit: 'cover' })
  .jpeg({ quality: 85 })
  .toBuffer();

module.exports = function createPicture({ requireAuth, publicUser }) {
  const router = express.Router();
  router.use('/me/picture', requireAuth);

  const save = async (req, res, next, picture) => {
    try {
      req.user.set({ picture, pictureAt: picture && new Date() });
      await req.user.save();
      res.json({ user: publicUser(req.user) });
    } catch (error) {
      next(error);
    }
  };

  router.get('/me/picture', async (req, res, next) => {
    try {
      const { picture } = await User.findById(req.user._id).select('picture') || {};
      if (!picture) return res.status(404).json({ message: 'No picture' });
      res.set({
        'Content-Type': 'image/jpeg',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-cache',
      });
      res.send(picture);
    } catch (error) {
      next(error);
    }
  });

  router.put('/me/picture', receivePicture, async (req, res, next) => {
    const type = req.file && detectType(req.file.buffer);
    if (!type || !type.startsWith('image/')) {
      return res.status(400).json({ message: 'Use a JPG, PNG or WebP image' });
    }
    let picture;
    try {
      picture = await preparePicture(req.file.buffer);
    } catch (error) {
      return res.status(400).json({ message: 'That image could not be read. Try a different file' });
    }
    save(req, res, next, picture);
  });

  router.delete('/me/picture', (req, res, next) => save(req, res, next, null));

  return router;
};
