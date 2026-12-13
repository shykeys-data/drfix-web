const express = require('express');
const { query, transaction } = require('../../db');
const { requirePerm } = require('../../middleware/auth');
const { markPaid, setStatus, addEvent, NEXT } = require('../../lib/orders');
const { audit } = require('../../lib/audit');
const config = require('../../config');
const v = require('../../lib/validate');
const { num, paging, pageResult, inList, likeParam, DAY_RE, addDays } = require('./_util');

const router = express.Router();
const STATUSES = ['pending', 'paid', 'processing', 'shipped', 'completed', 'cancelled'];

function filters(q) {
  const where = [];
  const params = {};
  if (STATUSES.includes(q.status)) { where.push('o.status = :status'); params.status = q.status; }
  if (q.status === 'open') where.push("o.status IN ('pending','paid','processing','shipped')");
  if (q.status === 'to_fulfil') where.push("o.status IN ('paid','processing')");
  if (q.attention === '1') where.push("o.needs_attention = 1 AND o.status <> 'cancelled'");
  if (['card', 'transfer'].includes(q.payment)) { where.push('o.payment_method = :pay'); params.pay = q.payment; }
  if (q.q && String(q.q).trim()) {
    where.push('(o.ref LIKE :q OR o.customer_name LIKE :q OR o.phone LIKE :q OR o.email LIKE :q)');
    params.q = likeParam(q.q);
  }
  if (DAY_RE.test(q.from || '')) { where.push('o.created_at >= :from'); params.from = q.from; }
  if (DAY_RE.test(q.to || '')) { where.push('o.created_at < :toNext'); params.toNext = addDays(q.to, 1); }
  return { where: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

router.get('/', requirePerm('orders.view'), async (req, res, next) => {
  try {
    const pg = paging(req.query);
    const { where, params } = filters(req.query);
    const [{ n }] = await query(`SELECT COUNT(*) AS n FROM orders o ${where}`, params);
    const rows = await query(
      `SELECT o.id, o.ref, o.customer_name, o.phone, o.email, o.delivery_method, o.payment_method, o.status,
              o.total, o.needs_attention, o.created_at, o.paid_at
       FROM orders o ${where} ORDER BY o.created_at DESC ${pg.limit}`,
      params
    );
    const ids = rows.map((r) => r.id);
    const { sql, params: ip } = inList(ids, 'o');
    const items = ids.length ? await query(`SELECT order_id, name, qty FROM order_items WHERE order_id IN (${sql})`, ip) : [];
    res.json(pageResult(rows.map((o) => ({
      id: o.id, ref: o.ref, customer: o.customer_name, phone: o.phone, email: o.email,
      delivery: o.delivery_method, payment: o.payment_method, status: o.status, total: o.total,
      attention: Boolean(o.needs_attention), createdAt: o.created_at, paidAt: o.paid_at,
      items: items.filter((i) => i.order_id === o.id).map((i) => ({ name: i.name, qty: i.qty }))
    })), n, pg));
  } catch (e) { next(e); }
});

async function loadOrder(id, costs) {
  const [o] = await query('SELECT * FROM orders WHERE id = :id', { id });
  if (!o) return null;
  const items = await query(
    `SELECT oi.id, oi.product_id, oi.name, oi.unit_price, oi.unit_cost, oi.qty, p.slug, p.stock, p.sku
     FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id WHERE oi.order_id = :id ORDER BY oi.id`,
    { id }
  );
  const events = await query(
    `SELECT e.id, e.type, e.status, e.note, e.created_at, a.name AS admin_name
     FROM order_events e LEFT JOIN admins a ON a.id = e.admin_id WHERE e.order_id = :id ORDER BY e.created_at, e.id`,
    { id }
  );
  const [cust] = await query(
    `SELECT COUNT(*) AS orders, COALESCE(SUM(CASE WHEN status IN ('paid','processing','shipped','completed') THEN total END), 0) AS spend
     FROM orders WHERE phone = :phone`,
    { phone: o.phone }
  );
  const payments = await query('SELECT event, outcome, amount, created_at FROM payment_events WHERE order_id = :id ORDER BY created_at', { id });
  const cost = items.every((i) => i.unit_cost !== null) ? items.reduce((s, i) => s + i.unit_cost * i.qty, 0) : null;
  return {
    id: o.id, ref: o.ref, status: o.status, next: NEXT[o.status] || [],
    customer: { name: o.customer_name, phone: o.phone, email: o.email, orders: num(cust.orders), spend: num(cust.spend) },
    delivery: o.delivery_method, address: o.address, payment: o.payment_method, paystackReference: o.paystack_reference,
    subtotal: o.subtotal, deliveryFee: o.delivery_fee, total: o.total,
    attention: Boolean(o.needs_attention), attentionReason: o.attention_reason,
    createdAt: o.created_at, paidAt: o.paid_at, cancelledAt: o.cancelled_at,
    items: items.map((i) => ({
      id: i.id, productId: i.product_id, name: i.name, unitPrice: i.unit_price, qty: i.qty, lineTotal: i.unit_price * i.qty,
      slug: i.slug, sku: i.sku, stockNow: i.stock, ...(costs ? { unitCost: i.unit_cost } : {})
    })),
    ...(costs && cost !== null ? { cost, profit: o.subtotal - cost } : {}),
    events: events.map((e) => ({ id: e.id, type: e.type, status: e.status, note: e.note, by: e.admin_name, at: e.created_at })),
    payments: payments.map((p) => ({ event: p.event, outcome: p.outcome, amount: p.amount === null ? null : Number(p.amount) / 100, at: p.created_at })),
    shop: { name: 'DrFix', email: config.supportEmail, whatsapp: config.whatsapp }
  };
}

router.get('/:id', requirePerm('orders.view'), async (req, res, next) => {
  try {
    const order = await loadOrder(v.int(req.params.id, { name: 'Order', min: 1 }), req.can('costs'));
    if (!order) return res.status(404).json({ error: 'Order not found' });
    const [settings] = await query("SELECT value FROM settings WHERE name = 'shop_address'");
    order.shop.address = settings ? settings.value : '';
    res.json(order);
  } catch (e) { next(e); }
});

// Change status. "paid" confirms a bank transfer (or a card payment checked by hand) and takes stock.
router.post('/:id/status', requirePerm('orders.manage'), async (req, res, next) => {
  try {
    const id = v.int(req.params.id, { name: 'Order', min: 1 });
    const status = v.oneOf(req.body && req.body.status, STATUSES, 'Status');
    const note = v.str(req.body && req.body.note, { name: 'Note', max: 500, optional: true });
    const [o] = await query('SELECT id, status, payment_method FROM orders WHERE id = :id', { id });
    if (!o) return res.status(404).json({ error: 'Order not found' });
    let result;
    if (status === 'paid') {
      if (o.status !== 'pending') throw new v.ValidationError(`This order is already ${o.status}`);
      result = await markPaid(id, { adminId: req.admin.id, via: o.payment_method === 'transfer' ? 'transfer' : 'admin' });
      if (note) await transaction((tx) => addEvent(tx, id, { type: 'note', note, adminId: req.admin.id }));
    } else {
      result = await setStatus(id, status, { adminId: req.admin.id, note, canCancelPaid: req.can('orders.cancel_paid') });
    }
    await audit(req, 'order_status', 'order', id, { from: o.status, to: status });
    res.json({ ok: true, short: result.short || [], order: await loadOrder(id, req.can('costs')) });
  } catch (e) { next(e); }
});

router.post('/:id/note', requirePerm('orders.manage'), async (req, res, next) => {
  try {
    const id = v.int(req.params.id, { name: 'Order', min: 1 });
    const note = v.str(req.body && req.body.note, { name: 'Note', min: 1, max: 1000 });
    const [o] = await query('SELECT id FROM orders WHERE id = :id', { id });
    if (!o) return res.status(404).json({ error: 'Order not found' });
    await transaction((tx) => addEvent(tx, id, { type: 'note', note, adminId: req.admin.id }));
    await audit(req, 'order_note', 'order', id);
    res.json({ ok: true, order: await loadOrder(id, req.can('costs')) });
  } catch (e) { next(e); }
});

// Clear the "needs attention" flag once staff have dealt with it.
router.post('/:id/resolve', requirePerm('orders.manage'), async (req, res, next) => {
  try {
    const id = v.int(req.params.id, { name: 'Order', min: 1 });
    const note = v.str(req.body && req.body.note, { name: 'Note', max: 500, optional: true }) || 'Marked as resolved';
    await transaction(async (tx) => {
      await tx.query('UPDATE orders SET needs_attention = 0 WHERE id = :id', { id });
      await addEvent(tx, id, { type: 'resolved', note, adminId: req.admin.id });
    });
    await audit(req, 'order_resolved', 'order', id);
    res.json({ ok: true, order: await loadOrder(id, req.can('costs')) });
  } catch (e) { next(e); }
});

module.exports = router;
module.exports.filters = filters;
