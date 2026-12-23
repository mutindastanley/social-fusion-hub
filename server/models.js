const mongoose = require('mongoose');

const User = mongoose.model('User', new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  accountType: { type: String, enum: ['business', 'student'], default: 'business' },
  businessName: { type: String, required: true, trim: true },
  contactEmail: { type: String, trim: true, default: '' },
  timezone: { type: String, default: 'Africa/Nairobi' },
}, { timestamps: true }));

// One record per login. Deleting it ends that login, even if its cookie was copied.
const Session = mongoose.model('Session', new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  // MongoDB deletes the record once this time passes
  expiresAt: { type: Date, required: true, expires: 0 },
}));

const Post = mongoose.model('Post', new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  // "planned" posts sit on the calendar. Nothing is sent until publishing is connected.
  status: { type: String, enum: ['draft', 'planned'], default: 'draft' },
  channels: [String],
  caption: { type: String, default: '' },
  // Optional caption per channel, used instead of the main one
  channelCaptions: { type: Map, of: String, default: {} },
  media: [{ _id: false, file: String, mime: String, name: String }],
  scheduledAt: Date,
  // Rejects a save if the post changed since it was read, so overlapping edits can't mix
}, { timestamps: true, optimisticConcurrency: true }));

module.exports = { User, Session, Post };
