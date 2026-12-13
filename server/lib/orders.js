const { transaction } = require('../db');
const v = require('./validate');

const PAID_STATUSES = ['paid', 'processing', 'shipped', 'completed'];

// Allowed status moves. "paid" is only reached through markPaid, which also takes stock.
const NEXT = {
  pending: ['paid', 'cancelled'],
  paid: ['processing', 'shipped', 'completed', 'cancelled'],
  processing: ['shipped', 'completed', 'cancelled'],
  shipped: ['completed'],
  completed: [],
  cancelled: []
};

async function addEvent(tx, orderId, { type, status = null, note = null, adminId = null }) {
  await tx.query('INSERT INTO order_events (order_id, type, status, note, admin_id) VALUES (:o, :t, :s, :n, :a)',
    { o: orderId, t: type, s: status, n: note, a: adminId });
}

/**
 * Marks an order paid exactly once, takes the items out of stock and records each line's cost.
 * Safe to call from the verify route, the webhook and the admin "confirm transfer" button at the same time:
 * the order row is locked, and only a pending order moves on.
 * If any item no longer has enough stock, the order is still marked paid (the money has arrived) but flagged
 * for attention so staff can arrange a refund or a substitute. Stock never goes below zero.
 */
async function markPaid(orderId, { reference = null, adminId = null, via = 'card' } = {}) {
  return transaction(async (tx) => {
    const [order] = await tx.query('SELECT id, status FROM orders WHERE id = :id FOR UPDATE', { id: orderId });
    if (!order || order.status !== 'pending') return { changed: false, short: [] };

    await tx.query(
      `UPDATE orders SET status = 'paid', paid_at = NOW(), stock_taken = 1,
       paystack_reference = COALESCE(:ref, paystack_reference) WHERE id = :id`,
      { id: orderId, ref: reference }
    );
    const items = await tx.query('SELECT id, product_id, name, qty FROM order_items WHERE order_id = :id', { id: orderId });
    const short = [];
    for (const it of items) {
      const r = await tx.query('UPDATE products SET stock = stock - :qty WHERE id = :pid AND stock >= :qty', { qty: it.qty, pid: it.product_id });
      if (!r.affectedRows) { short.push(it.name); continue; }
      const [p] = await tx.query('SELECT stock, cost_price FROM products WHERE id = :pid', { pid: it.product_id });
      await tx.query('UPDATE order_items SET unit_cost = :c WHERE id = :id', { c: p.cost_price, id: it.id });
      await tx.query(
        `INSERT INTO stock_movements (product_id, change_qty, balance_after, reason, note, unit_cost, order_id, admin_id)
         VALUES (:p, :ch, :bal, 'sale', NULL, :uc, :o, :a)`,
        { p: it.product_id, ch: -it.qty, bal: p.stock, uc: p.cost_price, o: orderId, a: adminId }
      );
    }
    const note = via === 'transfer' ? 'Bank transfer confirmed' : via === 'admin' ? 'Marked paid by staff' : 'Card payment received';
    await addEvent(tx, orderId, { type: 'status', status: 'paid', note, adminId });
    if (short.length) {
      const reason = `Paid, but not enough stock for: ${short.join(', ')}`.slice(0, 255);
      await tx.query('UPDATE orders SET needs_attention = 1, attention_reason = :r WHERE id = :id', { r: reason, id: orderId });
      await addEvent(tx, orderId, { type: 'alert', note: reason, adminId });
    }
    return { changed: true, short };
  });
}

/** Moves an order to a new status (not "paid": use markPaid). Cancelling a paid order puts its stock back. */
async function setStatus(orderId, status, { adminId = null, note = null, canCancelPaid = false } = {}) {
  return transaction(async (tx) => {
    const [o] = await tx.query('SELECT id, status, stock_taken FROM orders WHERE id = :id FOR UPDATE', { id: orderId });
    if (!o) throw Object.assign(new v.ValidationError('Order not found'), { status: 404 });
    if (o.status === status) return { changed: false };
    if (!(NEXT[o.status] || []).includes(status)) throw new v.ValidationError(`An order that is ${o.status} can't be moved to ${status}`);
    if (status === 'cancelled' && PAID_STATUSES.includes(o.status) && !canCancelPaid) {
      throw Object.assign(new v.ValidationError('Only the owner can cancel an order that has been paid'), { status: 403 });
    }

    if (status === 'cancelled') {
      await tx.query('UPDATE orders SET status = :s, cancelled_at = NOW(), stock_taken = 0 WHERE id = :id', { s: status, id: orderId });
      if (o.stock_taken) {
        const items = await tx.query(
          `SELECT oi.product_id, oi.qty FROM order_items oi
           WHERE oi.order_id = :id AND EXISTS (SELECT 1 FROM stock_movements m WHERE m.order_id = :id AND m.product_id = oi.product_id AND m.reason = 'sale')`,
          { id: orderId }
        );
        for (const it of items) {
          await tx.query('UPDATE products SET stock = stock + :q WHERE id = :p', { q: it.qty, p: it.product_id });
          const [p] = await tx.query('SELECT stock FROM products WHERE id = :p', { p: it.product_id });
          await tx.query(
            `INSERT INTO stock_movements (product_id, change_qty, balance_after, reason, note, order_id, admin_id)
             VALUES (:p, :q, :bal, 'cancelled_order', NULL, :o, :a)`,
            { p: it.product_id, q: it.qty, bal: p.stock, o: orderId, a: adminId }
          );
        }
      }
    } else {
      await tx.query('UPDATE orders SET status = :s WHERE id = :id', { s: status, id: orderId });
    }
    await addEvent(tx, orderId, { type: 'status', status, note, adminId });
    return { changed: true };
  });
}

module.exports = { markPaid, setStatus, addEvent, NEXT, PAID_STATUSES };
