const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { BIO_MAX, Session, THEMES, User } = require('./models');
const createPicture = require('./picture');

const COOKIE = 'sfh_session';
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// The length check comes first because the pattern is slow on very long text
const isEmail = (value) => value.length <= 254 && EMAIL.test(value);

// Compared when an email isn't registered, so both kinds of failed login take as long
const NO_USER_HASH = bcrypt.hashSync('no such user', 10);

const text = (value) => (typeof value === 'string' ? value.trim() : '');

const isTimezone = (value) => {
  try {
    Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch (error) {
    return false;
  }
};

const publicUser = (user) => ({
  email: user.email,
  accountType: user.accountType,
  businessName: user.businessName,
  contactEmail: user.contactEmail,
  bio: user.bio,
  // The time makes browsers load a new picture instead of showing the old one
  picture: user.pictureAt ? `/api/me/picture?v=${user.pictureAt.getTime()}` : null,
  timezone: user.timezone,
  theme: user.theme,
});

module.exports = function createAuth({ jwtSecret, secureCookies, authLimit = 20 }) {
  // Page scripts can't read this cookie, and other sites can't send it with a form post
  const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: secureCookies, path: '/' };

  const startSession = async (res, user) => {
    const session = await Session.create({ user: user._id, expiresAt: new Date(Date.now() + SESSION_MS) });
    const token = jwt.sign({ sid: session._id }, jwtSecret, { expiresIn: SESSION_MS / 1000 });
    res.cookie(COOKIE, token, { ...cookieOptions, maxAge: SESSION_MS });
  };

  // The session id from a valid cookie, or null
  const readSession = (req) => {
    try {
      return jwt.verify(req.cookies[COOKIE] || '', jwtSecret, { algorithms: ['HS256'] }).sid || null;
    } catch (error) {
      return null;
    }
  };

  const readUser = async (req) => {
    const sid = readSession(req);
    const session = sid && await Session.findById(sid).populate('user');
    return session ? session.user : null;
  };

  const requireAuth = async (req, res, next) => {
    try {
      req.user = await readUser(req);
    } catch (error) {
      return next(error);
    }
    if (!req.user) return res.status(401).json({ message: 'Please log in to continue' });
    next();
  };

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: authLimit,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many attempts. Please wait 15 minutes and try again' },
  });

  const router = express.Router();

  router.post('/auth/register', limiter, async (req, res, next) => {
    const email = text(req.body.email).toLowerCase();
    const businessName = text(req.body.businessName);
    const timezone = text(req.body.timezone);
    const { password } = req.body;
    if (!isEmail(email)) return res.status(400).json({ message: 'Enter a valid email address' });
    if (!businessName) return res.status(400).json({ message: 'Enter your business name' });
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ message: 'Use a password with at least 8 characters' });
    }
    // bcrypt ignores everything after 72 bytes
    if (Buffer.byteLength(password) > 72) {
      return res.status(400).json({ message: 'Use a shorter password (72 characters at most)' });
    }
    try {
      const user = await User.create({
        email,
        businessName,
        contactEmail: email,
        // A zone we can't use shouldn't stop a sign-up. It can be changed in the profile
        timezone: isTimezone(timezone) ? timezone : 'UTC',
        password: await bcrypt.hash(password, 10),
      });
      await startSession(res, user);
      res.status(201).json({ user: publicUser(user) });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({ message: 'That email is already registered' });
      }
      next(error);
    }
  });

  router.post('/auth/login', limiter, async (req, res, next) => {
    const email = text(req.body.email).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    try {
      const user = await User.findOne({ email });
      const matches = await bcrypt.compare(password, user ? user.password : NO_USER_HASH);
      if (!user || !matches) {
        return res.status(400).json({ message: 'Wrong email or password' });
      }
      await startSession(res, user);
      res.json({ user: publicUser(user) });
    } catch (error) {
      next(error);
    }
  });

  router.post('/auth/logout', async (req, res, next) => {
    try {
      const sid = readSession(req);
      if (sid) await Session.deleteOne({ _id: sid });
      res.clearCookie(COOKIE, cookieOptions);
      res.json({ message: 'Signed out' });
    } catch (error) {
      next(error);
    }
  });

  router.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

  router.patch('/me', requireAuth, async (req, res, next) => {
    // Details that are not sent stay the same
    const details = { ...publicUser(req.user), ...req.body };
    const businessName = text(details.businessName);
    const contactEmail = text(details.contactEmail);
    const bio = text(details.bio);
    const timezone = text(details.timezone);
    const { theme } = details;
    if (!businessName) return res.status(400).json({ message: 'Enter your business name' });
    if (contactEmail && !isEmail(contactEmail)) {
      return res.status(400).json({ message: 'Enter a valid contact email' });
    }
    if (bio.length > BIO_MAX) return res.status(400).json({ message: `Your bio can be up to ${BIO_MAX} characters` });
    if (!isTimezone(timezone)) return res.status(400).json({ message: 'Choose a valid time zone' });
    if (!THEMES.includes(theme)) return res.status(400).json({ message: 'Choose one of the available styles' });
    try {
      Object.assign(req.user, { businessName, contactEmail, bio, timezone, theme });
      await req.user.save();
      res.json({ user: publicUser(req.user) });
    } catch (error) {
      next(error);
    }
  });

  router.use(createPicture({ requireAuth, publicUser }));

  return { router, readUser, requireAuth };
};
