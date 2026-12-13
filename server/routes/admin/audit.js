const express = require('express');
const { query } = require('../../db');
const { requirePerm } = require('../../middleware/auth');
const { paging, pageResult } = require('./_util');

const router = express.Router();

router.get('/', requirePerm('audit'), async (req, res, next) => {
  try {
    const pg = paging(req.query, { per: 50, max: 200 });
    const where = [];
    const params = {};
    if (req.query.adminId) { where.push('l.admin_id = :a'); params.a = Number(req.query.adminId) || 0; }
    if (req.query.entity) { where.push('l.entity = :e'); params.e = String(req.query.entity).slice(0, 40); }
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [{ n }] = await query(`SELECT COUNT(*) AS n FROM audit_log l ${w}`, params);
    const rows = await query(
      `SELECT l.id, l.action, l.entity, l.entity_id, l.details, l.ip, l.created_at, a.name AS admin_name, a.email AS admin_email
       FROM audit_log l LEFT JOIN admins a ON a.id = l.admin_id ${w} ORDER BY l.id DESC ${pg.limit}`,
      params
    );
    res.json(pageResult(rows.map((r) => {
      let details = null;
      try { details = r.details ? JSON.parse(r.details) : null; } catch { details = null; }
      return { id: r.id, action: r.action, entity: r.entity, entityId: r.entity_id, details, ip: r.ip, at: r.created_at, by: r.admin_name || r.admin_email || null };
    }), n, pg));
  } catch (e) { next(e); }
});

module.exports = router;
