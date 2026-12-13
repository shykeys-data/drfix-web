const express = require('express');
const { query, transaction } = require('../../db');
const { requirePerm } = require('../../middleware/auth');
const { audit } = require('../../lib/audit');
const v = require('../../lib/validate');
const { paging, pageResult, likeParam } = require('./_util');

const router = express.Router();
router.use(requirePerm('requests'));

const STATUSES = ['new', 'contacted', 'in_progress', 'done', 'closed'];
const TYPES = ['repair', 'starlink', 'custom_pc'];

const parseDetails = (s) => { try { return JSON.parse(s || '{}'); } catch { return {}; } };

router.get('/', async (req, res, next) => {
  try {
    const pg = paging(req.query);
    const where = [];
    const params = {};
    if (TYPES.includes(req.query.type)) { where.push('r.type = :type'); params.type = req.query.type; }
    if (STATUSES.includes(req.query.status)) { where.push('r.status = :status'); params.status = req.query.status; }
    if (req.query.status === 'open') where.push("r.status IN ('new','contacted','in_progress')");
    if (req.query.assigned === 'me') { where.push('r.assigned_to = :me'); params.me = req.admin.id; }
    if (req.query.assigned === 'none') where.push('r.assigned_to IS NULL');
    if (req.query.q && String(req.query.q).trim()) {
      where.push('(r.ref LIKE :q OR r.name LIKE :q OR r.phone LIKE :q OR r.email LIKE :q OR r.details LIKE :q)');
      params.q = likeParam(req.query.q);
    }
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [{ n }] = await query(`SELECT COUNT(*) AS n FROM service_requests r ${w}`, params);
    const rows = await query(
      `SELECT r.id, r.ref, r.type, r.name, r.phone, r.email, r.channel, r.details, r.status, r.quoted_price, r.created_at, r.updated_at,
              a.id AS assignee_id, a.name AS assignee
       FROM service_requests r LEFT JOIN admins a ON a.id = r.assigned_to ${w}
       ORDER BY FIELD(r.status, 'new', 'contacted', 'in_progress', 'done', 'closed'), r.created_at DESC ${pg.limit}`,
      params
    );
    res.json(pageResult(rows.map((r) => ({
      id: r.id, ref: r.ref, type: r.type, name: r.name, phone: r.phone, email: r.email, channel: r.channel,
      details: parseDetails(r.details), status: r.status, quotedPrice: r.quoted_price,
      assignee: r.assignee_id ? { id: r.assignee_id, name: r.assignee } : null, createdAt: r.created_at, updatedAt: r.updated_at
    })), n, pg));
  } catch (e) { next(e); }
});

// People a request can be assigned to.
router.get('/assignees', async (req, res, next) => {
  try {
    const rows = await query("SELECT id, name, role FROM admins WHERE is_active = 1 AND role IN ('owner','technician','sales') ORDER BY role = 'technician' DESC, name");
    res.json(rows);
  } catch (e) { next(e); }
});

async function loadRequest(id) {
  const [r] = await query(
    `SELECT r.*, a.name AS assignee FROM service_requests r LEFT JOIN admins a ON a.id = r.assigned_to WHERE r.id = :id`,
    { id }
  );
  if (!r) return null;
  const events = await query(
    `SELECT e.id, e.type, e.note, e.created_at, a.name AS admin_name FROM request_events e
     LEFT JOIN admins a ON a.id = e.admin_id WHERE e.request_id = :id ORDER BY e.created_at, e.id`,
    { id }
  );
  return {
    id: r.id, ref: r.ref, type: r.type, name: r.name, phone: r.phone, email: r.email, channel: r.channel,
    details: parseDetails(r.details), status: r.status, quotedPrice: r.quoted_price, internalNote: r.internal_note || '',
    assignee: r.assigned_to ? { id: r.assigned_to, name: r.assignee } : null, createdAt: r.created_at, updatedAt: r.updated_at,
    events: events.map((e) => ({ id: e.id, type: e.type, note: e.note, by: e.admin_name, at: e.created_at }))
  };
}

router.get('/:id', async (req, res, next) => {
  try {
    const r = await loadRequest(v.int(req.params.id, { name: 'Request', min: 1 }));
    if (!r) return res.status(404).json({ error: 'Request not found' });
    res.json(r);
  } catch (e) { next(e); }
});

// Update status, assignee, quote and private note. Each change is written to the request's timeline.
router.patch('/:id', async (req, res, next) => {
  try {
    const id = v.int(req.params.id, { name: 'Request', min: 1 });
    const b = req.body || {};
    const [cur] = await query('SELECT id, status, assigned_to, quoted_price, internal_note FROM service_requests WHERE id = :id', { id });
    if (!cur) return res.status(404).json({ error: 'Request not found' });
    const changes = [];
    const sets = [];
    const params = { id };
    if (b.status !== undefined) {
      const s = v.oneOf(b.status, STATUSES, 'Status');
      if (s !== cur.status) { sets.push('status = :status'); params.status = s; changes.push(`Status: ${cur.status} → ${s}`); }
    }
    if (b.assignedTo !== undefined) {
      const to = b.assignedTo === null || b.assignedTo === '' ? null : v.int(b.assignedTo, { name: 'Assignee', min: 1 });
      if (to !== cur.assigned_to) {
        let label = 'nobody';
        if (to) {
          const [a] = await query('SELECT name FROM admins WHERE id = :id AND is_active = 1', { id: to });
          if (!a) throw new v.ValidationError('That staff member was not found');
          label = a.name;
        }
        sets.push('assigned_to = :to'); params.to = to; changes.push(`Assigned to ${label}`);
      }
    }
    if (b.quotedPrice !== undefined) {
      const q = v.int(b.quotedPrice, { name: 'Quote', min: 0, max: 1e9, optional: true });
      if (q !== cur.quoted_price) { sets.push('quoted_price = :qp'); params.qp = q; changes.push(q === null ? 'Quote removed' : `Quoted ₦${q.toLocaleString('en-NG')}`); }
    }
    if (b.internalNote !== undefined) {
      const n = v.str(b.internalNote, { name: 'Private note', max: 5000, optional: true }) || '';
      if (n !== (cur.internal_note || '')) { sets.push('internal_note = :note'); params.note = n; changes.push('Private note updated'); }
    }
    const comment = v.str(b.comment, { name: 'Comment', max: 1000, optional: true });
    if (!sets.length && !comment) return res.json(await loadRequest(id));
    await transaction(async (tx) => {
      if (sets.length) await tx.query(`UPDATE service_requests SET ${sets.join(', ')} WHERE id = :id`, params);
      for (const c of changes) await tx.query("INSERT INTO request_events (request_id, type, note, admin_id) VALUES (:id, 'change', :n, :a)", { id, n: c, a: req.admin.id });
      if (comment) await tx.query("INSERT INTO request_events (request_id, type, note, admin_id) VALUES (:id, 'comment', :n, :a)", { id, n: comment, a: req.admin.id });
    });
    await audit(req, 'request_updated', 'request', id, { changes });
    res.json(await loadRequest(id));
  } catch (e) { next(e); }
});

module.exports = router;
