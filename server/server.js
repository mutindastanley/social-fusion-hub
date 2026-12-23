// Load environment variables from server/.env (never commit that file)
require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const mongoose = require('mongoose');
const path = require('path');
const createApp = require('./app');
const addSocialLogin = require('./socialLogin');

const {
  PORT = 5000,
  MONGODB_URI = 'mongodb://127.0.0.1:27017/socialFusionHub',
  JWT_SECRET,
  SESSION_SECRET,
  NODE_ENV,
} = process.env;

if (!JWT_SECRET || !SESSION_SECRET) {
  console.error('Missing JWT_SECRET or SESSION_SECRET. Copy server/.env.example to server/.env and fill it in.');
  process.exit(1);
}

const app = createApp({
  jwtSecret: JWT_SECRET,
  uploadsDir: path.join(__dirname, 'uploads'),
  production: NODE_ENV === 'production',
  setup: addSocialLogin,
});

// Mongoose doesn't retry a failed first connection, so stop instead of running without a database
mongoose.connect(MONGODB_URI)
  .then(() => {
    console.log('Connected to MongoDB');
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  })
  .catch((err) => {
    console.error('Could not connect to MongoDB:', err.message);
    process.exit(1);
  });
