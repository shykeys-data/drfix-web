const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { query } = require('../../db');
const { requirePerm } = require('../../middleware/auth');
const { ROLES } = require('../../lib/perms');
const { audit } = require('../../lib/audit');
const v = require('../../lib/validate');

const router = express.Router();
router.use(requirePerm('staff'));

// A temporary password, shown once to the owner. The staff member must change it at first sign-in.
function tempPassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  return Array.from(crypto.randomBytes(16), (b) => alphabet[b % alphabet.length]).join('');
}

const shape = (a) => ({
  id: a.id, name: a.name, email: a.email, role: a.role, active: Boolean(a.is_active),
  lastLoginAt: a.last_login_at, createdAt: a.created_at, mustChangePassword: Boolean(a.must_change_password)
});

router.get('/', async (req, res, next) => {
  try {
    const rows = await query('SELECT id, name, email, role, is_active, last_login_at, created_at, must_change_password FROM admins ORDER BY is_active DESC, role, name');
    res.json(rows.map(shape));
  } catch (e) { next(e); }
});

router.post('/', async (req, res, next) => {
  try {
    const b = req.body || {};
    const name = v.str(b.name, { name: 'Name', min: 2, max: 120 });
    const email = v.email(b.email, false).toLowerCase();
    const role = v.oneOf(b.role, ROLES, 'Role');
    const [exists] = await query('SELECT id FROM admins WHERE email = :email', { email });
    if (exists) throw new v.ValidationError('An account with this email already exists');
    const password = tempPassword();
    const r = await query(
      'INSERT INTO admins (email, password_hash, name, role, must_change_password) VALUES (:email, :h, :name, :role, 1)',
      { email, h: await bcrypt.hash(password, 12), name, role }
    );
    await audit(req, 'staff_created', 'admin', r.insertId, { email, role });
    res.status(201).json({ id: r.insertId, tempPassword: password });
  } catch (e) { next(e); }
});

// The last active owner can't be demoted or deactivated, so the shop can't be locked out of its own back office.
async function assertNotLastOwner(id) {
  const [{ n }] = await query("SELECT COUNT(*) AS n FROM admins WHERE role = 'owner' AND is_active = 1 AND id <> :id", { id });
  if (Number(n) === 0) throw new v.ValidationError('There must always be at least one active owner');
}

router.patch('/:id', async (req, res, next) => {
  try {
    const id = v.int(req.params.id, { name: 'Staff member', min: 1 });
    const b = req.body || {};
    const [a] = await query('SELECT id, role, is_active FROM admins WHERE id = :id', { id });
    if (!a) return res.status(404).json({ error: 'Staff member not found' });
    const sets = [];
    const params = { id };
    let signOut = false;
    if (b.name !== undefined) { sets.push('name = :name'); params.name = v.str(b.name, { name: 'Name', min: 2, max: 120 }); }
    if (b.role !== undefined) {
      const role = v.oneOf(b.role, ROLES, 'Role');
      if (role !== a.role) {
        if (a.role === 'owner') await assertNotLastOwner(id);
        sets.push('role = :role'); params.role = role; signOut = true;
      }
    }
    if (b.active !== undefined) {
      const active = b.active ? 1 : 0;
      if (active !== a.is_active) {
        if (!active && id === req.admin.id) throw new v.ValidationError("You can't deactivate your own account");
        if (!active && a.role === 'owner') await assertNotLastOwner(id);
        sets.push('is_active = :active'); params.active = active; signOut = signOut || !active;
      }
    }
    if (!sets.length) return res.json({ ok: true });
    if (signOut) sets.push('token_version = token_version + 1');
    await query(`UPDATE admins SET ${sets.join(', ')} WHERE id = :id`, params);
    await audit(req, 'staff_updated', 'admin', id, { name: params.name, role: params.role, active: params.active });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Issues a new temporary password and signs the person out everywhere.
router.post('/:id/reset-password', async (req, res, next) => {
  try {
    const id = v.int(req.params.id, { name: 'Staff member', min: 1 });
    if (id === req.admin.id) throw new v.ValidationError('Use "Change password" under My account for your own password');
    const password = tempPassword();
    const r = await query(
      'UPDATE admins SET password_hash = :h, must_change_password = 1, token_version = token_version + 1 WHERE id = :id',
      { h: await bcrypt.hash(password, 12), id }
    );
    if (!r.affectedRows) return res.status(404).json({ error: 'Staff member not found' });
    await audit(req, 'staff_password_reset', 'admin', id);
    res.json({ tempPassword: password });
  } catch (e) { next(e); }
});

module.exports = router;
