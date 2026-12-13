const express = require('express');
const { query, transaction } = require('../../db');
const { requirePerm } = require('../../middleware/auth');
const { moveStock, MANUAL_REASONS } = require('../../lib/stock');
const { audit } = require('../../lib/audit');
const v = require('../../lib/validate');
const { num, paging, pageResult, likeParam, dateRange } = require('./_util');

const router = express.Router();
router.use(requirePerm('inventory'));

// Stock levels with value. Cost figures only for accounts that may see costs.
router.get('/', async (req, res, next) => {
  try {
    const costs = req.can('costs');
    const pg = paging(req.query, { per: 50, max: 200 });
    const where = ['p.is_active = 1'];
    const params = {};
    if (req.query.filter === 'all') where.length = 0;
    if (req.query.filter === 'low') where.push('p.stock <= p.low_stock_at AND p.stock > 0');
    if (req.query.filter === 'out') where.push('p.stock <= 0');
    if (req.query.filter === 'in') where.push('p.stock > 0');
    if (req.query.q && String(req.query.q).trim()) {
      where.push('(p.name LIKE :q OR p.brand LIKE :q OR p.sku LIKE :q)');
      params.q = likeParam(req.query.q);
    }
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [t] = await query(
      `SELECT COUNT(*) AS n, COALESCE(SUM(GREATEST(p.stock, 0)), 0) AS units,
              COALESCE(SUM(GREATEST(p.stock, 0) * COALESCE(p.price, 0)), 0) AS retail,
              COALESCE(SUM(CASE WHEN p.cost_price IS NOT NULL THEN GREATEST(p.stock, 0) * p.cost_price END), 0) AS cost,
              COALESCE(SUM(CASE WHEN p.cost_price IS NOT NULL AND p.price IS NOT NULL THEN GREATEST(p.stock, 0) * (p.price - p.cost_price) END), 0) AS potential
       FROM products p JOIN categories c ON c.id = p.category_id ${w}`,
      params
    );
    const rows = await query(
      `SELECT p.id, p.sku, p.name, p.storage, p.brand, p.item_condition, p.stock, p.low_stock_at, p.price, p.cost_price, p.is_active,
              c.name AS category,
              (SELECT MAX(m.created_at) FROM stock_movements m WHERE m.product_id = p.id) AS last_movement,
              (SELECT COALESCE(SUM(-m.change_qty), 0) FROM stock_movements m WHERE m.product_id = p.id AND m.reason IN ('sale','in_store_sale')
                 AND m.created_at >= NOW() - INTERVAL 30 DAY) AS sold_30d
       FROM products p JOIN categories c ON c.id = p.category_id ${w}
       ORDER BY (p.stock <= p.low_stock_at) DESC, p.stock ASC, p.name ${pg.limit}`,
      params
    );
    res.json({
      ...pageResult(rows.map((r) => ({
        id: r.id, sku: r.sku, name: [r.name, r.storage].filter(Boolean).join(' '), brand: r.brand, condition: r.item_condition,
        category: r.category, stock: r.stock, lowStockAt: r.low_stock_at, price: r.price, active: Boolean(r.is_active),
        status: r.stock <= 0 ? 'out' : r.stock <= r.low_stock_at ? 'low' : 'ok',
        retailValue: Math.max(r.stock, 0) * (r.price || 0), sold30d: num(r.sold_30d), lastMovement: r.last_movement,
        ...(costs ? { costPrice: r.cost_price, costValue: r.cost_price === null ? null : Math.max(r.stock, 0) * r.cost_price } : {})
      })), t.n, pg),
      totals: { units: num(t.units), retailValue: num(t.retail), ...(costs ? { costValue: num(t.cost), potentialProfit: num(t.potential) } : {}) },
      reasons: MANUAL_REASONS
    });
  } catch (e) { next(e); }
});

// Manual stock change: restock (+), in-store sale (-), return (+), damaged (-), correction (+/-).
const SIGN = { restock: 1, return: 1, in_store_sale: -1, damaged: -1 };

router.post('/adjust', async (req, res, next) => {
  try {
    const b = req.body || {};
    const productId = v.int(b.productId, { name: 'Product', min: 1 });
    const reason = v.oneOf(b.reason, MANUAL_REASONS, 'Reason');
    const qty = v.int(b.qty, { name: 'Quantity', min: reason === 'correction' ? -100000 : 1, max: 100000 });
    if (qty === 0) throw new v.ValidationError('Quantity must not be 0');
    const change = SIGN[reason] ? SIGN[reason] * Math.abs(qty) : qty;
    const note = v.str(b.note, { name: 'Note', max: 255, optional: true });
    if (['damaged', 'correction'].includes(reason) && !note) throw new v.ValidationError('Add a short note explaining this change');
    const unitCost = reason === 'restock' && req.can('costs') ? v.int(b.unitCost, { name: 'Unit cost', min: 0, max: 1e9, optional: true }) : null;
    const balance = await transaction((tx) => moveStock(tx, { productId, change, reason, note, unitCost, adminId: req.admin.id }));
    await audit(req, 'stock_adjusted', 'product', productId, { reason, change, balance });
    res.json({ ok: true, stock: balance });
  } catch (e) { next(e); }
});

// Stock history, for one product or all of them.
router.get('/movements', async (req, res, next) => {
  try {
    const costs = req.can('costs');
    const pg = paging(req.query, { per: 50, max: 200 });
    const { from, toNext } = dateRange(req.query, 90);
    const where = ['m.created_at >= :from', 'm.created_at < :toNext'];
    const params = { from, toNext };
    if (req.query.productId) { where.push('m.product_id = :pid'); params.pid = v.int(req.query.productId, { name: 'Product', min: 1 }); }
    if (req.query.reason) { where.push('m.reason = :reason'); params.reason = String(req.query.reason).slice(0, 30); }
    const w = `WHERE ${where.join(' AND ')}`;
    const [{ n }] = await query(`SELECT COUNT(*) AS n FROM stock_movements m ${w}`, params);
    const rows = await query(
      `SELECT m.id, m.product_id, p.name, p.storage, m.change_qty, m.balance_after, m.reason, m.note, m.unit_cost, m.order_id,
              o.ref AS order_ref, a.name AS admin_name, m.created_at
       FROM stock_movements m JOIN products p ON p.id = m.product_id
       LEFT JOIN orders o ON o.id = m.order_id LEFT JOIN admins a ON a.id = m.admin_id
       ${w} ORDER BY m.created_at DESC, m.id DESC ${pg.limit}`,
      params
    );
    res.json(pageResult(rows.map((r) => ({
      id: r.id, productId: r.product_id, product: [r.name, r.storage].filter(Boolean).join(' '), change: r.change_qty,
      balance: r.balance_after, reason: r.reason, note: r.note, orderId: r.order_id, orderRef: r.order_ref,
      by: r.admin_name, at: r.created_at, ...(costs ? { unitCost: r.unit_cost } : {})
    })), n, pg));
  } catch (e) { next(e); }
});

module.exports = router;
