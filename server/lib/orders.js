const { transaction } = require('../db');

// Marks an order paid exactly once and takes the items out of stock.
// Safe to call from both the callback verify route and the Paystack webhook.
async function markPaid(orderId, { reference = null } = {}) {
  return transaction(async (tx) => {
    const [order] = await tx.query('SELECT id, status FROM orders WHERE id = :id FOR UPDATE', { id: orderId });
    if (!order) return false;
    if (order.status !== 'pending') return false;
    await tx.query(
      `UPDATE orders SET status = 'paid', paid_at = NOW(), paystack_reference = COALESCE(:ref, paystack_reference) WHERE id = :id`,
      { id: orderId, ref: reference }
    );
    const items = await tx.query('SELECT product_id, qty FROM order_items WHERE order_id = :id', { id: orderId });
    for (const it of items) {
      await tx.query('UPDATE products SET stock = GREATEST(stock - :qty, 0) WHERE id = :pid', { qty: it.qty, pid: it.product_id });
    }
    return true;
  });
}

module.exports = { markPaid };
