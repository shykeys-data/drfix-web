const jwt = require('jsonwebtoken');
const config = require('../config');
const { query } = require('../db');
const { can, permsFor } = require('../lib/perms');

const COOKIE = 'drfix_admin';
const MAX_AGE_MS = 8 * 60 * 60 * 1000;

// The cookie holds only the account id and a token version. Role and active status are read from the
// database on every request, so deactivating someone or changing their role takes effect immediately.
function issue(res, admin) {
  const token = jwt.sign({ sub: admin.id, tv: admin.token_version || 0 }, config.jwtSecret, { expiresIn: '8h' });
  res.cookie(COOKIE, token, { httpOnly: true, secure: config.isProd, sameSite: 'strict', maxAge: MAX_AGE_MS, path: '/api' });
}

function clear(res) {
  res.clearCookie(COOKIE, { path: '/api', httpOnly: true, secure: config.isProd, sameSite: 'strict' });
}

async function requireAdmin(req, res, next) {
  const token = req.cookies && req.cookies[COOKIE];
  if (!token) return res.status(401).json({ error: 'Please sign in' });
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return res.status(401).json({ error: 'Your session has ended. Please sign in again.' });
  }
  try {
    const [a] = await query(
      'SELECT id, email, name, role, is_active, token_version, must_change_password FROM admins WHERE id = :id',
      { id: Number(payload.sub) || 0 }
    );
    if (!a || !a.is_active || Number(a.token_version) !== Number(payload.tv || 0)) {
      clear(res);
      return res.status(401).json({ error: 'Your session has ended. Please sign in again.' });
    }
    req.admin = { id: a.id, email: a.email, name: a.name, role: a.role, mustChangePassword: Boolean(a.must_change_password) };
    req.can = (perm) => can(a.role, perm);
    return next();
  } catch (err) {
    return next(err);
  }
}

// Route guard: requirePerm('orders.manage').
function requirePerm(...perms) {
  return (req, res, next) => {
    if (!req.admin) return res.status(401).json({ error: 'Please sign in' });
    if (!perms.some((p) => can(req.admin.role, p))) return res.status(403).json({ error: "Your account doesn't have access to this" });
    return next();
  };
}

const profile = (admin) => ({
  id: admin.id, email: admin.email, name: admin.name, role: admin.role,
  perms: permsFor(admin.role), mustChangePassword: Boolean(admin.mustChangePassword ?? admin.must_change_password)
});

module.exports = { issue, clear, requireAdmin, requirePerm, profile, COOKIE };
