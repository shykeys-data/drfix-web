const express = require('express');
const { query } = require('../../db');
const { requirePerm } = require('../../middleware/auth');
const { sendCsv } = require('../../lib/csv');
const { audit } = require('../../lib/audit');
const { num, PAID_SQL, dateRange, DAY_RE, addDays } = require('./_util');
const { filters: orderFilters } = require('./orders');
const { SUMMARY: CUSTOMER_SUMMARY, shape: customerShape } = require('./customers');

const router = express.Router();

const GROUPS = {
  day: "DATE_FORMAT(o.paid_at, '%Y-%m-%d')",
  week: "DATE_FORMAT(o.paid_at - INTERVAL WEEKDAY(o.paid_at) DAY, '%Y-%m-%d')",
  month: "DATE_FORMAT(o.paid_at, '%Y-%m')"
};

// Revenue is what customers paid for items (excluding delivery). Cost and profit only count lines with a cost price.
function lineSums(costs) {
  return `SUM(oi.qty) AS units, SUM(oi.unit_price * oi.qty) AS revenue
    ${costs ? `, SUM(CASE WHEN oi.unit_cost IS NOT NULL THEN oi.unit_cost * oi.qty END) AS cost,
      SUM(CASE WHEN oi.unit_cost IS NOT NULL THEN (oi.unit_price - oi.unit_cost) * oi.qty END) AS profit,
      SUM(CASE WHEN oi.unit_cost IS NULL THEN oi.qty ELSE 0 END) AS units_without_cost` : ''}`;
}
const money = (r, costs) => ({
  units: num(r.units), revenue: num(r.revenue),
  ...(costs ? { cost: num(r.cost), profit: num(r.profit), unitsWithoutCost: num(r.units_without_cost), margin: num(r.revenue) ? Math.round((num(r.profit) / num(r.revenue)) * 1000) / 10 : null } : {})
});

router.get('/sales', requirePerm('reports'), async (req, res, next) => {
  try {
    const costs = req.can('costs');
    const { from, to, toNext } = dateRange(req.query, 30);
    const group = GROUPS[req.query.group] ? req.query.group : 'day';
    const params = { from, toNext };
    const range = `${PAID_SQL} AND o.paid_at >= :from AND o.paid_at < :toNext`;

    const periods = await query(
      `SELECT ${GROUPS[group]} AS period, COUNT(DISTINCT o.id) AS orders, ${lineSums(costs)}
       FROM orders o JOIN order_items oi ON oi.order_id = o.id WHERE ${range} GROUP BY period ORDER BY period`,
      params
    );
    const [fees] = await query(`SELECT COALESCE(SUM(o.delivery_fee), 0) AS delivery, COUNT(*) AS orders, COALESCE(SUM(o.total), 0) AS total FROM orders o WHERE ${range}`, params);
    const byCategory = await query(
      `SELECT c.name AS label, COUNT(DISTINCT o.id) AS orders, ${lineSums(costs)}
       FROM orders o JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id JOIN categories c ON c.id = p.category_id
       WHERE ${range} GROUP BY c.id, c.name ORDER BY revenue DESC`,
      params
    );
    const byBrand = await query(
      `SELECT COALESCE(NULLIF(p.brand, ''), 'Other') AS label, COUNT(DISTINCT o.id) AS orders, ${lineSums(costs)}
       FROM orders o JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id
       WHERE ${range} GROUP BY label ORDER BY revenue DESC LIMIT 20`,
      params
    );
    const byProduct = await query(
      `SELECT oi.product_id AS id, MAX(oi.name) AS label, COUNT(DISTINCT o.id) AS orders, ${lineSums(costs)}
       FROM orders o JOIN order_items oi ON oi.order_id = o.id
       WHERE ${range} GROUP BY oi.product_id ORDER BY units DESC, revenue DESC LIMIT 20`,
      params
    );
    const byPayment = await query(
      `SELECT o.payment_method AS label, COUNT(*) AS orders, SUM(o.total) AS total FROM orders o WHERE ${range} GROUP BY o.payment_method`,
      params
    );

    const rows = periods.map((r) => ({ period: r.period, orders: num(r.orders), ...money(r, costs) }));
    const totals = rows.reduce((t, r) => {
      for (const k of ['orders', 'units', 'revenue', 'cost', 'profit', 'unitsWithoutCost']) if (r[k] !== undefined) t[k] = (t[k] || 0) + r[k];
      return t;
    }, {});
    if (costs) totals.margin = totals.revenue ? Math.round((totals.profit / totals.revenue) * 1000) / 10 : null;

    if (req.query.format === 'csv') {
      await audit(req, 'report_exported', 'report', 'sales', { from, to, group });
      return sendCsv(res, `drfix-sales-${from}-to-${to}.csv`, [
        { label: group === 'month' ? 'Month' : group === 'week' ? 'Week starting' : 'Date', key: 'period' },
        { label: 'Orders', key: 'orders' }, { label: 'Units', key: 'units' }, { label: 'Revenue (NGN)', key: 'revenue' },
        ...(costs ? [{ label: 'Cost (NGN)', key: 'cost' }, { label: 'Profit (NGN)', key: 'profit' }, { label: 'Margin %', key: 'margin' }, { label: 'Units without cost price', key: 'unitsWithoutCost' }] : [])
      ], rows);
    }
    res.json({
      from, to, group, rows,
      totals: { ...totals, deliveryFees: num(fees.delivery), collected: num(fees.total) },
      byCategory: byCategory.map((r) => ({ label: r.label, orders: num(r.orders), ...money(r, costs) })),
      byBrand: byBrand.map((r) => ({ label: r.label, orders: num(r.orders), ...money(r, costs) })),
      byProduct: byProduct.map((r) => ({ id: r.id, label: r.label, orders: num(r.orders), ...money(r, costs) })),
      byPayment: byPayment.map((r) => ({ label: r.label, orders: num(r.orders), total: num(r.total) }))
    });
  } catch (e) { next(e); }
});

// ---------- CSV exports ----------
router.get('/export/orders.csv', requirePerm('orders.view'), async (req, res, next) => {
  try {
    const costs = req.can('costs');
    const { where, params } = orderFilters(req.query);
    const rows = await query(
      `SELECT o.ref, o.created_at, o.paid_at, o.status, o.customer_name, o.phone, o.email, o.payment_method, o.delivery_method, o.address,
              o.subtotal, o.delivery_fee, o.total,
              (SELECT GROUP_CONCAT(CONCAT(oi.name, ' x', oi.qty) SEPARATOR '; ') FROM order_items oi WHERE oi.order_id = o.id) AS items,
              (SELECT SUM(oi.unit_cost * oi.qty) FROM order_items oi WHERE oi.order_id = o.id) AS cost
       FROM orders o ${where} ORDER BY o.created_at DESC LIMIT 20000`,
      params
    );
    await audit(req, 'orders_exported', 'order', null, { count: rows.length });
    sendCsv(res, 'drfix-orders.csv', [
      { label: 'Ref', key: 'ref' }, { label: 'Placed', key: 'created_at' }, { label: 'Paid', key: 'paid_at' }, { label: 'Status', key: 'status' },
      { label: 'Customer', key: 'customer_name' }, { label: 'Phone', key: 'phone' }, { label: 'Email', key: 'email' },
      { label: 'Payment', key: 'payment_method' }, { label: 'Delivery', key: 'delivery_method' }, { label: 'Address', key: 'address' },
      { label: 'Items', key: 'items' }, { label: 'Subtotal (NGN)', key: 'subtotal' }, { label: 'Delivery fee (NGN)', key: 'delivery_fee' },
      { label: 'Total (NGN)', key: 'total' }, ...(costs ? [{ label: 'Cost (NGN)', key: 'cost' }] : [])
    ], rows);
  } catch (e) { next(e); }
});

router.get('/export/products.csv', requirePerm('products.view'), async (req, res, next) => {
  try {
    const costs = req.can('costs');
    const rows = await query(
      `SELECT p.sku, p.slug, p.name, p.brand, c.slug AS category, p.item_condition AS \`condition\`, p.storage, p.price, p.old_price,
              p.cost_price, p.stock, p.low_stock_at, p.description, REPLACE(p.specs, '\n', '; ') AS specs, p.image_url,
              IF(p.is_featured, 'yes', 'no') AS featured, IF(p.is_deal, 'yes', 'no') AS deal, IF(p.is_active, 'yes', 'no') AS active
       FROM products p JOIN categories c ON c.id = p.category_id ORDER BY p.id`
    );
    await audit(req, 'products_exported', 'product', null, { count: rows.length });
    const cols = ['sku', 'slug', 'name', 'brand', 'category', 'condition', 'storage', 'price', 'old_price', ...(costs ? ['cost_price'] : []),
      'stock', 'low_stock_at', 'description', 'specs', 'image_url', 'featured', 'deal', 'active'];
    sendCsv(res, 'drfix-products.csv', cols.map((k) => ({ label: k, key: k })), rows);
  } catch (e) { next(e); }
});

router.get('/export/customers.csv', requirePerm('customers'), async (req, res, next) => {
  try {
    const rows = (await query(`${CUSTOMER_SUMMARY} GROUP BY o.phone ORDER BY spend DESC LIMIT 20000`)).map(customerShape);
    await audit(req, 'customers_exported', 'customer', null, { count: rows.length });
    sendCsv(res, 'drfix-customers.csv', [
      { label: 'Name', key: 'name' }, { label: 'Phone', key: 'phone' }, { label: 'Email', key: 'email' }, { label: 'Orders', key: 'orders' },
      { label: 'Paid orders', key: 'paidOrders' }, { label: 'Total spend (NGN)', key: 'spend' }, { label: 'First order', key: 'firstOrder' }, { label: 'Last order', key: 'lastOrder' }
    ], rows);
  } catch (e) { next(e); }
});

router.get('/export/stock-movements.csv', requirePerm('inventory'), async (req, res, next) => {
  try {
    const costs = req.can('costs');
    const from = DAY_RE.test(req.query.from || '') ? req.query.from : '2000-01-01';
    const toNext = DAY_RE.test(req.query.to || '') ? addDays(req.query.to, 1) : '2999-01-01';
    const rows = await query(
      `SELECT m.created_at, p.sku, p.name, p.storage, m.reason, m.change_qty, m.balance_after, m.unit_cost, o.ref AS order_ref, a.name AS by_name, m.note
       FROM stock_movements m JOIN products p ON p.id = m.product_id LEFT JOIN orders o ON o.id = m.order_id LEFT JOIN admins a ON a.id = m.admin_id
       WHERE m.created_at >= :from AND m.created_at < :toNext ORDER BY m.created_at DESC LIMIT 50000`,
      { from, toNext }
    );
    sendCsv(res, 'drfix-stock-history.csv', [
      { label: 'When', key: 'created_at' }, { label: 'SKU', key: 'sku' }, { label: 'Product', value: (r) => [r.name, r.storage].filter(Boolean).join(' ') },
      { label: 'Reason', key: 'reason' }, { label: 'Change', key: 'change_qty' }, { label: 'Stock after', key: 'balance_after' },
      ...(costs ? [{ label: 'Unit cost (NGN)', key: 'unit_cost' }] : []), { label: 'Order', key: 'order_ref' }, { label: 'By', key: 'by_name' }, { label: 'Note', key: 'note' }
    ], rows);
  } catch (e) { next(e); }
});

module.exports = router;
