const path = require('path');
const fs = require('fs');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const config = require('./config');
const { ping } = require('./db');
const { requireAdmin } = require('./middleware/auth');
const { log, requestLogger } = require('./lib/log');
const { router: paymentsRouter, webhook } = require('./routes/payments');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // DirectAdmin/Passenger sits behind a proxy

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'", 'https://fonts.googleapis.com', "'unsafe-inline'"],
      'font-src': ["'self'", 'https://fonts.gstatic.com'],
      'img-src': ["'self'", 'data:', 'https:'],
      'connect-src': ["'self'"],
      'form-action': ["'self'", 'https://checkout.paystack.com'],
      'frame-ancestors': ["'none'"]
    }
  },
  crossOriginEmbedderPolicy: false
}));

// Webhook needs the raw body for its signature check, so it is mounted before express.json().
app.post('/api/payments/paystack/webhook', express.raw({ type: 'application/json', limit: '200kb' }), webhook);

// Health check for uptime monitors: is the app running and can it reach the database?
app.get('/api/health', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    await ping();
    res.json({ status: 'ok', db: 'ok', uptime: Math.round(process.uptime()) });
  } catch (err) {
    log.error('health check: database unreachable', { err });
    res.status(503).json({ status: 'error', db: 'unreachable' });
  }
});

app.use('/api', requestLogger);

// Larger bodies only where they are needed: photo uploads and CSV imports (both admin-only).
// The sign-in check runs first, so only staff can send large bodies.
app.use(cookieParser());
app.use('/api/admin/uploads', requireAdmin, express.json({ limit: '8mb' }));
app.use('/api/admin/products/import', requireAdmin, express.json({ limit: '3mb' }));
app.use(express.json({ limit: '100kb' }));

const formLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a few minutes and try again.' }
});

// Search fires as people type, so it gets its own, looser limit.
const searchLimiter = rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many searches. Please slow down.' } });
app.use('/api/search', searchLimiter);
app.use('/api', require('./routes/public'));
app.use('/api/orders', (req, res, next) => (req.method === 'POST' ? formLimiter(req, res, next) : next()), require('./routes/orders'));
app.use('/api/payments', paymentsRouter);
app.use('/api/requests', formLimiter, require('./routes/requests'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/admin', require('./routes/admin/index'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Static React build. Hashed asset files can be cached for a long time; index.html never.
const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir, {
  index: false,
  setHeaders(res, file) {
    if (/assets\/.+\.(js|css)$/.test(file)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    // Uploaded photos have random names and never change, so they can be cached for a long time too.
    if (/uploads\/.+\.(jpg|png|webp)$/.test(file)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }
}));

const indexHtml = path.join(publicDir, 'index.html');
app.get('*', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  if (fs.existsSync(indexHtml)) return res.sendFile(indexHtml);
  return res.status(503).send('Site is being built');
});

// Errors: validation messages go to the customer; anything else is logged and hidden.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) log.error('unhandled error', { method: req.method, path: req.originalUrl.split('?')[0], err });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That upload is too large' });
  res.status(status).json({ error: err.expose || status < 500 ? err.message : 'Something went wrong. Please try again.' });
});

module.exports = app;
