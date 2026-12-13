const express = require('express');
const { query } = require('../../db');
const { requirePerm } = require('../../middleware/auth');
const { num, PAID_SQL, paging, pageResult, likeParam } = require('./_util');

const router = express.Router();
router.use(requirePerm('customers'));

// Customers are built from orders and grouped by phone number (every order has one; email is optional).
const SUMMARY = `
  SELECT o.phone,
    SUBSTRING_INDEX(GROUP_CONCAT(o.customer_name ORDER BY o.created_at DESC SEPARATOR '||'), '||', 1) AS name,
    SUBSTRING_INDEX(GROUP_CONCAT(o.email ORDER BY o.created_at DESC SEPARATOR '||'), '||', 1) AS email,
    COUNT(*) AS orders,
    SUM(CASE WHEN ${PAID_SQL} THEN 1 ELSE 0 END) AS paid_orders,
    COALESCE(SUM(CASE WHEN ${PAID_SQL} THEN o.total END), 0) AS spend,
    MAX(o.created_at) AS last_order, MIN(o.created_at) AS first_order
  FROM orders o`;

const shape = (r) => ({
  phone: r.phone, name: r.name, email: r.email || null, orders: num(r.orders), paidOrders: num(r.paid_orders),
  spend: num(r.spend), lastOrder: r.last_order, firstOrder: r.first_order
});

function where(q) {
  if (!q.q || !String(q.q).trim()) return { sql: '', params: {} };
  return { sql: 'WHERE (o.customer_name LIKE :q OR o.phone LIKE :q OR o.email LIKE :q)', params: { q: likeParam(q.q) } };
}

router.get('/', async (req, res, next) => {
  try {
    const pg = paging(req.query);
    const w = where(req.query);
    const sort = { spend: 'spend DESC', recent: 'last_order DESC', orders: 'orders DESC' }[req.query.sort] || 'last_order DESC';
    const [{ n }] = await query(`SELECT COUNT(DISTINCT o.phone) AS n FROM orders o ${w.sql}`, w.params);
    const rows = await query(`${SUMMARY} ${w.sql} GROUP BY o.phone ORDER BY ${sort} ${pg.limit}`, w.params);
    res.json(pageResult(rows.map(shape), n, pg));
  } catch (e) { next(e); }
});

router.get('/:phone', async (req, res, next) => {
  try {
    const phone = String(req.params.phone).slice(0, 30);
    const [summary] = await query(`${SUMMARY} WHERE o.phone = :phone GROUP BY o.phone`, { phone });
    if (!summary) return res.status(404).json({ error: 'Customer not found' });
    const orders = await query(
      `SELECT o.id, o.ref, o.status, o.total, o.payment_method, o.delivery_method, o.address, o.created_at,
              (SELECT GROUP_CONCAT(CONCAT(oi.name, ' × ', oi.qty) SEPARATOR ', ') FROM order_items oi WHERE oi.order_id = o.id) AS items
       FROM orders o WHERE o.phone = :phone ORDER BY o.created_at DESC LIMIT 200`,
      { phone }
    );
    const requests = await query(
      'SELECT id, ref, type, status, created_at FROM service_requests WHERE phone = :phone ORDER BY created_at DESC LIMIT 50',
      { phone }
    );
    res.json({
      ...shape(summary),
      addresses: [...new Set(orders.map((o) => o.address).filter(Boolean))].slice(0, 5),
      orders: orders.map((o) => ({ id: o.id, ref: o.ref, status: o.status, total: o.total, payment: o.payment_method, delivery: o.delivery_method, items: o.items, createdAt: o.created_at })),
      requests: requests.map((r) => ({ id: r.id, ref: r.ref, type: r.type, status: r.status, createdAt: r.created_at }))
    });
  } catch (e) { next(e); }
});

module.exports = router;
module.exports.SUMMARY = SUMMARY;
module.exports.shape = shape;
