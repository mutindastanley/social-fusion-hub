// Load environment variables from server/.env (never commit that file)
require('dotenv').config();

const express = require('express');
const passport = require('passport');
const session = require('express-session');
const FacebookStrategy = require('passport-facebook').Strategy;
const TwitterStrategy = require('passport-twitter').Strategy;
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const LinkedInStrategy = require('passport-linkedin-oauth2').Strategy;
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const {
  PORT = 5000,
  MONGODB_URI = 'mongodb://localhost:27017/socialFusionHub',
  JWT_SECRET,
  SESSION_SECRET,
  FACEBOOK_APP_ID,
  FACEBOOK_APP_SECRET,
  TWITTER_CONSUMER_KEY,
  TWITTER_CONSUMER_SECRET,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  LINKEDIN_CLIENT_ID,
  LINKEDIN_CLIENT_SECRET,
} = process.env;

if (!JWT_SECRET || !SESSION_SECRET) {
  console.error('Missing JWT_SECRET or SESSION_SECRET. Copy server/.env.example to server/.env and fill it in.');
  process.exit(1);
}

const app = express();

app.use(express.json());
app.use(cors());
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: true,
}));
app.use(passport.initialize());
app.use(passport.session());

// ---------- Social login (each provider is enabled only if its keys are set) ----------

if (FACEBOOK_APP_ID && FACEBOOK_APP_SECRET) {
  passport.use(new FacebookStrategy({
    clientID: FACEBOOK_APP_ID,
    clientSecret: FACEBOOK_APP_SECRET,
    callbackURL: '/auth/facebook/callback',
    profileFields: ['id', 'emails', 'name', 'picture.type(large)'],
  }, (accessToken, refreshToken, profile, done) => done(null, profile)));

  app.get('/auth/facebook', passport.authenticate('facebook', { scope: ['email'] }));
  app.get('/auth/facebook/callback',
    passport.authenticate('facebook', { failureRedirect: '/login' }),
    (req, res) => res.redirect('/'));
}

if (TWITTER_CONSUMER_KEY && TWITTER_CONSUMER_SECRET) {
  passport.use(new TwitterStrategy({
    consumerKey: TWITTER_CONSUMER_KEY,
    consumerSecret: TWITTER_CONSUMER_SECRET,
    callbackURL: '/auth/twitter/callback',
  }, (token, tokenSecret, profile, done) => done(null, profile)));

  app.get('/auth/twitter', passport.authenticate('twitter'));
  app.get('/auth/twitter/callback',
    passport.authenticate('twitter', { failureRedirect: '/login' }),
    (req, res) => res.redirect('/'));
}

if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET) {
  passport.use(new GoogleStrategy({
    clientID: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    callbackURL: '/auth/google/callback',
  }, (token, tokenSecret, profile, done) => done(null, profile)));

  app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));
  app.get('/auth/google/callback',
    passport.authenticate('google', { failureRedirect: '/login' }),
    (req, res) => res.redirect('/'));
}

if (LINKEDIN_CLIENT_ID && LINKEDIN_CLIENT_SECRET) {
  passport.use(new LinkedInStrategy({
    clientID: LINKEDIN_CLIENT_ID,
    clientSecret: LINKEDIN_CLIENT_SECRET,
    callbackURL: '/auth/linkedin/callback',
    scope: ['r_liteprofile', 'r_emailaddress'],
  }, (token, tokenSecret, profile, done) => done(null, profile)));

  app.get('/auth/linkedin', passport.authenticate('linkedin'));
  app.get('/auth/linkedin/callback',
    passport.authenticate('linkedin', { failureRedirect: '/login' }),
    (req, res) => res.redirect('/'));
}

passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((obj, done) => done(null, obj));

// ---------- Database ----------

mongoose.connect(MONGODB_URI)
  .then(() => console.log('Connected to MongoDB'))
  .catch((err) => console.error('Error connecting to MongoDB:', err));

const User = mongoose.model('User', new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
}));

const UploadModel = mongoose.model('Upload', new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  channels: [String],
  description: String,
  videoPath: String,
  uploadedAt: { type: Date, default: Date.now },
}));

// ---------- Auth endpoints ----------

app.post('/register', async (req, res) => {
  const { username, password } = req.body;
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    await new User({ username, password: hashedPassword }).save();
    res.status(201).send({ message: 'User registered successfully' });
  } catch (error) {
    res.status(400).send({ message: 'Error registering user: ' + error.message });
  }
});

app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const user = await User.findOne({ username });
    if (user && await bcrypt.compare(password, user.password)) {
      const token = jwt.sign({ id: user._id }, JWT_SECRET, { expiresIn: '1h' });
      res.status(200).send({ message: 'Login successful', token });
    } else {
      res.status(400).send({ message: 'Invalid credentials' });
    }
  } catch (error) {
    res.status(500).send({ message: 'Error logging in: ' + error.message });
  }
});

// Rejects requests without a valid "Authorization: Bearer <token>" header
const requireAuth = (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Please log in to continue' });
  }
  try {
    req.userId = jwt.verify(token, JWT_SECRET).id;
  } catch (error) {
    return res.status(401).json({ message: 'Your session has expired. Please log in again' });
  }
  next();
};

// ---------- Video uploads ----------

const MAX_VIDEO_MB = 200; // keep in sync with src/Create.js

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir);

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname)),
  }),
  limits: { fileSize: MAX_VIDEO_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('video/')) return cb(null, true);
    cb(new Error('Only video files can be uploaded'));
  },
});

// Runs multer and turns its errors into JSON responses
const receiveVideo = (req, res, next) => {
  upload.single('videoFile')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ message: `Video is too large. The limit is ${MAX_VIDEO_MB} MB` });
    }
    res.status(400).json({ message: err.message });
  });
};

app.post('/api/upload', requireAuth, receiveVideo, async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'No video file uploaded' });

  // Don't leave the video on disk if it can't be recorded
  const reject = (status, message) => {
    fs.unlink(req.file.path, () => res.status(status).json({ message }));
  };

  let selectedChannels;
  try {
    selectedChannels = JSON.parse(req.body.selectedChannels || '[]');
  } catch (error) {
    return reject(400, 'Invalid selectedChannels value');
  }
  if (!Array.isArray(selectedChannels) || selectedChannels.length === 0) {
    return reject(400, 'Select at least one channel');
  }

  try {
    const saved = await UploadModel.create({
      user: req.userId,
      channels: selectedChannels,
      description: req.body.description,
      videoPath: req.file.path,
    });
    res.status(201).json({ message: 'Upload successful', id: saved._id });
  } catch (error) {
    console.error('Error saving upload:', error);
    reject(500, 'Could not save the upload');
  }
});

// ---------- Start ----------

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
