const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { query } = require('../db');
const auth = require('../middleware/auth');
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
    const [admin] = await query('SELECT id, email, password_hash FROM admins WHERE email = :email', { email });
    const ok = await bcrypt.compare(password, admin ? admin.password_hash : DUMMY_HASH);
    if (!admin || !ok) return res.status(401).json({ error: 'Email or password is wrong' });
    auth.issue(res, admin);
    res.json({ email: admin.email });
  } catch (e) { next(e); }
});

router.post('/logout', (req, res) => {
  auth.clear(res);
  res.json({ ok: true });
});

router.get('/me', auth.requireAdmin, (req, res) => res.json({ email: req.admin.email }));

router.post('/password', auth.requireAdmin, async (req, res, next) => {
  try {
    const current = v.str(req.body && req.body.current, { name: 'Current password', max: 200 });
    const next1 = v.str(req.body && req.body.next, { name: 'New password', min: 12, max: 200 });
    const [admin] = await query('SELECT id, password_hash FROM admins WHERE id = :id', { id: req.admin.sub });
    if (!admin || !(await bcrypt.compare(current, admin.password_hash))) return res.status(400).json({ error: 'Current password is wrong' });
    await query('UPDATE admins SET password_hash = :h WHERE id = :id', { h: await bcrypt.hash(next1, 12), id: admin.id });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
