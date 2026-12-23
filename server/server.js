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

mongoose.connect(MONGODB_URI)
  .then(() => console.log('Connected to MongoDB'))
  .catch((err) => console.error('Error connecting to MongoDB:', err.message));

const app = createApp({
  jwtSecret: JWT_SECRET,
  uploadsDir: path.join(__dirname, 'uploads'),
  production: NODE_ENV === 'production',
  setup: addSocialLogin,
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
