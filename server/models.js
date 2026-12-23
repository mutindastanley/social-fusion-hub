const mongoose = require('mongoose');

const userRef = { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true };
// MongoDB deletes the record once this time passes
const expiresAt = { type: Date, required: true, expires: 0 };

// The looks a business can choose. Keep in sync with src/themes.js
const THEMES = ['bright', 'night', 'magazine'];

// Keep in sync with src/pages/Profile.js
const BIO_MAX = 160;

const User = mongoose.model('User', new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  accountType: { type: String, enum: ['business', 'student'], default: 'business' },
  businessName: { type: String, required: true, trim: true },
  contactEmail: { type: String, trim: true, default: '' },
  bio: { type: String, trim: true, default: '' },
  // A small JPEG. Left out of normal reads, because the user is loaded on every request
  picture: { type: Buffer, select: false },
  pictureAt: Date,
  // Sign-up always sets this. The default only covers accounts made before it was saved
  timezone: { type: String, default: 'Africa/Nairobi' },
  theme: { type: String, enum: THEMES, default: THEMES[0] },
}, { timestamps: true }));

// One record per login. Deleting it ends that login, even if its cookie was copied.
const Session = mongoose.model('Session', new mongoose.Schema({ user: userRef, expiresAt }));

// A connected Facebook Page or Instagram account. Tokens are stored encrypted.
const channelSchema = new mongoose.Schema({
  user: userRef,
  channel: { type: String, enum: ['facebook', 'instagram'], required: true },
  accountId: { type: String, required: true },
  name: String,
  token: { type: String, required: true },
  needsReconnect: { type: Boolean, default: false },
}, { timestamps: true });
channelSchema.index({ user: 1, channel: 1 }, { unique: true });
const Channel = mongoose.model('Channel', channelSchema);

// Pages waiting for the business to choose one, kept for a few minutes after a Facebook login
const PageChoice = mongoose.model('PageChoice', new mongoose.Schema({
  user: { ...userRef, unique: true },
  pages: [{
    _id: false, pageId: String, name: String, token: String, instagramId: String, instagramName: String,
  }],
  expiresAt,
}));

const postSchema = new mongoose.Schema({
  user: { ...userRef, index: true },
  status: {
    type: String,
    enum: ['draft', 'planned', 'publishing', 'published', 'failed'],
    default: 'draft',
  },
  channels: [String],
  caption: { type: String, default: '' },
  // Optional caption per channel, used instead of the main one
  channelCaptions: { type: Map, of: String, default: {} },
  media: [{
    _id: false, file: String, mime: String, name: String, width: Number, height: Number,
  }],
  scheduledAt: Date,
  // When the publisher should next look at this post
  nextRunAt: Date,
  // What happened on each channel
  deliveries: [{
    _id: false,
    channel: String,
    // "sending" is saved just before the call that makes a post public. If the server stops
    // there, we can tell that the post may already be live.
    state: { type: String, enum: ['waiting', 'sending', 'published', 'failed'], default: 'waiting' },
    retries: { type: Number, default: 0 },
    nextAttemptAt: Date,
    error: String,
    containerId: String,
    checks: { type: Number, default: 0 },
    remoteId: String,
    url: String,
  }],
  // Rejects a save if the post changed since it was read, so overlapping edits can't mix
}, { timestamps: true, optimisticConcurrency: true });
postSchema.index({ status: 1, nextRunAt: 1 });
const Post = mongoose.model('Post', postSchema);

module.exports = { BIO_MAX, THEMES, User, Session, Channel, PageChoice, Post };
