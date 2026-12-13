const express = require('express');
const { query } = require('../../db');
const { requirePerm } = require('../../middleware/auth');
const { num, PAID_SQL, addDays, lagosToday } = require('./_util');

const router = express.Router();

router.get('/', requirePerm('dashboard'), async (req, res, next) => {
  try {
    const days = Math.max(7, Math.min(365, parseInt(req.query.days, 10) || 30));
    const costs = req.can('costs');
    const today = lagosToday();
    const start = addDays(today, -(days - 1));
    const monthStart = `${today.slice(0, 8)}01`;
    const weekStart = addDays(today, -6);

    const [k] = await query(
      `SELECT
         COALESCE(SUM(CASE WHEN o.paid_at >= :today THEN o.total END), 0) AS today,
         COALESCE(SUM(CASE WHEN o.paid_at >= :week THEN o.total END), 0) AS week,
         COALESCE(SUM(CASE WHEN o.paid_at >= :month THEN o.total END), 0) AS month,
         COUNT(CASE WHEN o.paid_at >= :month THEN 1 END) AS month_orders,
         COALESCE(SUM(CASE WHEN o.paid_at >= :start THEN o.total END), 0) AS period,
         COUNT(CASE WHEN o.paid_at >= :start THEN 1 END) AS period_orders
       FROM orders o WHERE ${PAID_SQL}`,
      { today, week: weekStart, month: monthStart, start }
    );
    const [c] = await query(
      `SELECT SUM(status = 'pending') AS pending, SUM(status IN ('paid','processing')) AS to_fulfil,
              SUM(status = 'shipped') AS shipped, SUM(needs_attention = 1 AND status <> 'cancelled') AS attention
       FROM orders`
    );
    const reqRows = await query("SELECT type, COUNT(*) AS n FROM service_requests WHERE status = 'new' GROUP BY type");
    const lowStock = await query(
      `SELECT id, name, storage, stock, low_stock_at FROM products
       WHERE is_active = 1 AND stock <= low_stock_at ORDER BY stock ASC, name LIMIT 8`
    );
    const [lowCount] = await query('SELECT COUNT(*) AS n, SUM(stock <= 0) AS out_of_stock FROM products WHERE is_active = 1 AND stock <= low_stock_at');

    const daily = await query(
      `SELECT DATE_FORMAT(o.paid_at, '%Y-%m-%d') AS d, COUNT(*) AS orders, SUM(o.total) AS revenue
       FROM orders o WHERE ${PAID_SQL} AND o.paid_at >= :start GROUP BY d`,
      { start }
    );
    const dailyProfit = costs ? await query(
      `SELECT DATE_FORMAT(o.paid_at, '%Y-%m-%d') AS d,
              SUM(CASE WHEN oi.unit_cost IS NOT NULL THEN (oi.unit_price - oi.unit_cost) * oi.qty ELSE 0 END) AS profit
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE ${PAID_SQL} AND o.paid_at >= :start GROUP BY d`,
      { start }
    ) : [];
    const byDay = new Map(daily.map((r) => [r.d, r]));
    const profitByDay = new Map(dailyProfit.map((r) => [r.d, num(r.profit)]));
    const series = [];
    for (let i = 0; i < days; i += 1) {
      const d = addDays(start, i);
      const r = byDay.get(d);
      series.push({ date: d, revenue: num(r && r.revenue), orders: num(r && r.orders), ...(costs ? { profit: profitByDay.get(d) || 0 } : {}) });
    }

    const top = await query(
      `SELECT oi.product_id AS id, MAX(oi.name) AS name, SUM(oi.qty) AS qty, SUM(oi.unit_price * oi.qty) AS revenue
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE ${PAID_SQL} AND o.paid_at >= :start
       GROUP BY oi.product_id ORDER BY qty DESC, revenue DESC LIMIT 5`,
      { start }
    );
    const recent = await query(
      `SELECT id, ref, customer_name, total, status, payment_method, needs_attention, created_at
       FROM orders ORDER BY created_at DESC LIMIT 6`
    );
    const [inv] = await query(
      `SELECT COALESCE(SUM(stock), 0) AS units, COALESCE(SUM(stock * COALESCE(price, 0)), 0) AS retail,
              COALESCE(SUM(CASE WHEN cost_price IS NOT NULL THEN stock * cost_price END), 0) AS cost,
              SUM(cost_price IS NULL) AS no_cost, SUM(price IS NULL) AS no_price
       FROM products WHERE is_active = 1 AND stock > 0`
    );

    const periodOrders = num(k.period_orders);
    res.json({
      days,
      sales: {
        today: num(k.today), week: num(k.week), month: num(k.month), monthOrders: num(k.month_orders),
        period: num(k.period), periodOrders, avgOrder: periodOrders ? Math.round(num(k.period) / periodOrders) : 0,
        ...(costs ? { periodProfit: series.reduce((s, d) => s + d.profit, 0) } : {})
      },
      orders: { pending: num(c.pending), toFulfil: num(c.to_fulfil), shipped: num(c.shipped), attention: num(c.attention) },
      requests: Object.fromEntries(reqRows.map((r) => [r.type, num(r.n)])),
      stock: {
        low: num(lowCount.n), out: num(lowCount.out_of_stock),
        items: lowStock.map((p) => ({ id: p.id, name: [p.name, p.storage].filter(Boolean).join(' '), stock: p.stock, lowStockAt: p.low_stock_at })),
        units: num(inv.units), retailValue: num(inv.retail), missingPrice: num(inv.no_price),
        ...(costs ? { costValue: num(inv.cost), missingCost: num(inv.no_cost) } : {})
      },
      series,
      topProducts: top.map((t) => ({ id: t.id, name: t.name, qty: num(t.qty), revenue: num(t.revenue) })),
      recentOrders: recent.map((o) => ({ id: o.id, ref: o.ref, customer: o.customer_name, total: o.total, status: o.status, payment: o.payment_method, attention: Boolean(o.needs_attention), createdAt: o.created_at }))
    });
  } catch (e) { next(e); }
});

module.exports = router;
