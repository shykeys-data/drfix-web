const express = require('express');
const { query } = require('../../db');
const { requirePerm } = require('../../middleware/auth');
const { audit } = require('../../lib/audit');
const v = require('../../lib/validate');

const router = express.Router();
router.use(requirePerm('settings'));

const SETTING_KEYS = ['delivery_fee', 'returns_policy', 'delivery_info', 'shop_address'];

router.get('/', async (req, res, next) => {
  try {
    const rows = await query('SELECT name, value FROM settings');
    res.json(Object.fromEntries(rows.filter((r) => SETTING_KEYS.includes(r.name)).map((r) => [r.name, r.value])));
  } catch (e) { next(e); }
});

router.put('/', async (req, res, next) => {
  try {
    const b = req.body || {};
    const changed = [];
    for (const key of SETTING_KEYS) {
      if (b[key] === undefined) continue;
      const value = key === 'delivery_fee'
        ? String(v.int(b[key], { name: 'Delivery fee', min: 0, max: 1e7 }))
        : v.str(b[key], { name: key, max: 2000, optional: true }) || '';
      await query('INSERT INTO settings (name, value) VALUES (:n, :v) ON DUPLICATE KEY UPDATE value = VALUES(value)', { n: key, v: value });
      changed.push(key);
    }
    await audit(req, 'settings_updated', 'settings', null, { changed });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
