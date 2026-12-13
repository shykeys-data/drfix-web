const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { query } = require('../db');
const auth = require('../middleware/auth');
const { audit } = require('../lib/audit');
const v = require('../lib/validate');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' }
});

// Same cost as a real check, so response time doesn't reveal whether an email exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-just-timing', 12);

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const email = v.email(req.body && req.body.email, false).toLowerCase();
    const password = v.str(req.body && req.body.password, { name: 'Password', max: 200 });
    const [admin] = await query(
      'SELECT id, email, name, role, password_hash, is_active, token_version, must_change_password FROM admins WHERE email = :email',
      { email }
    );
    const ok = await bcrypt.compare(password, admin ? admin.password_hash : DUMMY_HASH);
    if (!admin || !ok || !admin.is_active) {
      await audit(req, 'login_failed', 'admin', admin ? admin.id : null, { email });
      return res.status(401).json({ error: 'Email or password is wrong' });
    }
    await query('UPDATE admins SET last_login_at = NOW() WHERE id = :id', { id: admin.id });
    auth.issue(res, admin);
    req.admin = { id: admin.id };
    await audit(req, 'login', 'admin', admin.id);
    res.json(auth.profile(admin));
  } catch (e) { next(e); }
});

router.post('/logout', (req, res) => {
  auth.clear(res);
  res.json({ ok: true });
});

router.get('/me', auth.requireAdmin, (req, res) => res.json(auth.profile(req.admin)));

// Changing your password signs out every other session (token version goes up) and re-issues this one.
router.post('/password', auth.requireAdmin, async (req, res, next) => {
  try {
    const current = v.str(req.body && req.body.current, { name: 'Current password', max: 200 });
    const next1 = v.str(req.body && req.body.next, { name: 'New password', min: 12, max: 200 });
    if (next1 === current) throw new v.ValidationError('Choose a password you have not used here before');
    const [admin] = await query('SELECT id, password_hash, token_version FROM admins WHERE id = :id', { id: req.admin.id });
    if (!admin || !(await bcrypt.compare(current, admin.password_hash))) return res.status(400).json({ error: 'Current password is wrong' });
    await query(
      'UPDATE admins SET password_hash = :h, token_version = token_version + 1, must_change_password = 0 WHERE id = :id',
      { h: await bcrypt.hash(next1, 12), id: admin.id }
    );
    auth.issue(res, { id: admin.id, token_version: Number(admin.token_version) + 1 });
    await audit(req, 'password_changed', 'admin', admin.id);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
