const cookieParser = require('cookie-parser');
const express = require('express');
const fs = require('fs');
const path = require('path');
const createAuth = require('./auth');
const createChannels = require('./channels');
const createPosts = require('./posts');

module.exports = function createApp({
  jwtSecret, uploadsDir, meta, secrets, publicUrl, apiUrl, siteUrl, production = false, authLimit, setup,
}) {
  const app = express();
  app.disable('x-powered-by');
  // One proxy sits in front of the app when hosted, so rate limits see the visitor's address
  if (production) app.set('trust proxy', 1);

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  if (setup) setup(app);

  const auth = createAuth({ jwtSecret, secureCookies: production, authLimit });
  app.use('/api', auth.router);
  app.use('/api', createChannels({
    auth, meta, secrets, jwtSecret, apiUrl, siteUrl, canReachMedia: Boolean(publicUrl),
  }));
  app.use('/api', createPosts({ requireAuth: auth.requireAuth, uploadsDir, secrets }));
  // A free monitor can call this every few minutes so the host doesn't put the server to sleep
  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api', (req, res) => res.status(404).json({ message: 'Not found' }));

  // When the website has been built, serve it from the same address as the API
  const site = path.join(__dirname, '..', 'build');
  if (production && fs.existsSync(site)) {
    app.use(express.static(site));
    app.get('*', (req, res) => res.sendFile(path.join(site, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    const status = error.status >= 400 && error.status < 500 ? error.status : 500;
    if (status === 500) console.error('Request failed:', error);
    res.status(status).json({
      message: status === 500 ? 'Something went wrong. Please try again' : 'The request could not be read',
    });
  });

  return app;
};
