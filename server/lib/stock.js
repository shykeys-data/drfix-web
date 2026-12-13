// Stock changes always go through here so every change is recorded in stock_movements.
const v = require('./validate');

const REASONS = ['initial', 'restock', 'sale', 'in_store_sale', 'return', 'damaged', 'correction', 'cancelled_order', 'import'];
const MANUAL_REASONS = ['restock', 'in_store_sale', 'return', 'damaged', 'correction'];

/**
 * Changes a product's stock by `change` inside an open transaction `tx`.
 * Refuses to go below zero unless allowNegative. Returns the new balance.
 * For a restock with a unit cost, the product's cost price becomes the weighted average.
 */
async function moveStock(tx, { productId, change, reason, note = null, unitCost = null, orderId = null, adminId = null, allowNegative = false }) {
  if (!REASONS.includes(reason)) throw new v.ValidationError('Stock reason is not valid');
  if (!Number.isInteger(change) || change === 0) throw new v.ValidationError('Quantity must be a whole number other than 0');
  const [p] = await tx.query('SELECT id, name, stock, cost_price FROM products WHERE id = :id FOR UPDATE', { id: productId });
  if (!p) throw new v.ValidationError('Product not found');
  const next = p.stock + change;
  if (next < 0 && !allowNegative) throw new v.ValidationError(`Only ${p.stock} of ${p.name} in stock`);

  let cost = p.cost_price;
  if (change > 0 && unitCost !== null && unitCost !== undefined) {
    const held = Math.max(p.stock, 0);
    cost = cost === null || held === 0 ? unitCost : Math.round((held * cost + change * unitCost) / (held + change));
  }
  await tx.query('UPDATE products SET stock = :s, cost_price = :c WHERE id = :id', { s: next, c: cost, id: p.id });
  await tx.query(
    `INSERT INTO stock_movements (product_id, change_qty, balance_after, reason, note, unit_cost, order_id, admin_id)
     VALUES (:p, :ch, :bal, :r, :n, :uc, :o, :a)`,
    { p: p.id, ch: change, bal: next, r: reason, n: note, uc: unitCost ?? null, o: orderId, a: adminId }
  );
  return next;
}

module.exports = { moveStock, REASONS, MANUAL_REASONS };
