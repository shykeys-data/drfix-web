const jwt = require('jsonwebtoken');
const config = require('../config');

const COOKIE = 'drfix_admin';

function issue(res, admin) {
  const token = jwt.sign({ sub: admin.id, email: admin.email }, config.jwtSecret, { expiresIn: '8h' });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'strict',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/api'
  });
}

function clear(res) {
  res.clearCookie(COOKIE, { path: '/api' });
}

function requireAdmin(req, res, next) {
  const token = req.cookies && req.cookies[COOKIE];
  if (!token) return res.status(401).json({ error: 'Please sign in' });
  try {
    req.admin = jwt.verify(token, config.jwtSecret);
    return next();
  } catch {
    return res.status(401).json({ error: 'Your session has ended. Please sign in again.' });
  }
}

module.exports = { issue, clear, requireAdmin };
