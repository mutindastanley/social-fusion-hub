// Load environment variables from server/.env (never commit that file)
require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const mongoose = require('mongoose');
const path = require('path');
const createApp = require('./app');
const createMeta = require('./meta');
const createPublisher = require('./publisher');
const createSecrets = require('./secrets');
const addSocialLogin = require('./socialLogin');

const {
  PORT = 5000,
  MONGODB_URI = 'mongodb://127.0.0.1:27017/socialFusionHub',
  JWT_SECRET,
  SESSION_SECRET,
  NODE_ENV,
  PUBLIC_URL,
  META_APP_ID,
  META_APP_SECRET,
  META_CONFIG_ID,
} = process.env;

if (!JWT_SECRET || !SESSION_SECRET) {
  console.error('Missing JWT_SECRET or SESSION_SECRET. Copy server/.env.example to server/.env and fill it in.');
  process.exit(1);
}

const PUBLISH_EVERY = 15 * 1000;
const uploadsDir = path.join(__dirname, 'uploads');
const publicUrl = (PUBLIC_URL || '').replace(/\/+$/, '');
const meta = createMeta({ appId: META_APP_ID, appSecret: META_APP_SECRET, configId: META_CONFIG_ID });
const secrets = createSecrets(JWT_SECRET);
const publishDuePosts = createPublisher({ meta, secrets, uploadsDir, publicUrl });

const app = createApp({
  jwtSecret: JWT_SECRET,
  uploadsDir,
  meta,
  secrets,
  publicUrl,
  apiUrl: publicUrl || `http://localhost:${PORT}`,
  siteUrl: publicUrl || 'http://localhost:3000',
  production: NODE_ENV === 'production',
  setup: addSocialLogin,
});

// Mongoose doesn't retry a failed first connection, so stop instead of running without a database
mongoose.connect(MONGODB_URI)
  .then(() => {
    console.log('Connected to MongoDB');
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
    setInterval(() => {
      publishDuePosts().catch((err) => console.error('Publisher failed:', err.message));
    }, PUBLISH_EVERY);
  })
  .catch((err) => {
    console.error('Could not connect to MongoDB:', err.message);
    process.exit(1);
  });
