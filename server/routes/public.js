const express = require('express');
const { query } = require('../db');
const config = require('../config');
const paystack = require('../lib/paystack');
const { PRODUCT_COLUMNS, toProduct, searchClause, relevanceOrder } = require('../lib/catalog');

const router = express.Router();

router.get('/config', async (req, res, next) => {
  try {
    const rows = await query(`SELECT name, value FROM settings WHERE name IN ('delivery_fee','returns_policy','delivery_info','shop_address')`);
    const s = Object.fromEntries(rows.map((r) => [r.name, r.value]));
    res.json({
      whatsapp: config.whatsapp,
      supportEmail: config.supportEmail,
      cardPayments: paystack.enabled(),
      deliveryFee: Number(s.delivery_fee || 0),
      returnsPolicy: s.returns_policy || '',
      deliveryInfo: s.delivery_info || '',
      shopAddress: s.shop_address || ''
    });
  } catch (e) { next(e); }
});

router.get('/categories', async (req, res, next) => {
  try {
    const rows = await query(`SELECT c.slug, c.name, COUNT(p.id) AS count
      FROM categories c LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
      GROUP BY c.id ORDER BY c.sort_order`);
    res.json(rows.map((r) => ({ slug: r.slug, name: r.name, count: Number(r.count) })));
  } catch (e) { next(e); }
});

const SORTS = {
  popular: 'p.is_featured DESC, p.id DESC',
  newest: 'p.created_at DESC',
  price_asc: 'p.price IS NULL, p.price ASC',
  price_desc: 'p.price IS NULL, p.price DESC'
};

router.get('/products', async (req, res, next) => {
  try {
    const where = ['p.is_active = 1'];
    const params = {};
    const { category, condition, brand, storage, q, flag, sort, min, max } = req.query;
    if (category) { where.push('c.slug = :category'); params.category = String(category).slice(0, 60); }
    if (condition === 'new' || condition === 'pre-owned') { where.push('p.item_condition = :condition'); params.condition = condition; }
    if (brand) {
      const brands = String(brand).split(',').slice(0, 10).map((b) => b.trim()).filter(Boolean);
      if (brands.length) {
        where.push(`p.brand IN (${brands.map((_, i) => `:b${i}`).join(',')})`);
        brands.forEach((b, i) => { params[`b${i}`] = b.slice(0, 80); });
      }
    }
    if (storage) {
      const sizes = String(storage).split(',').slice(0, 8).map((s) => s.trim()).filter(Boolean);
      if (sizes.length) {
        where.push(`p.storage IN (${sizes.map((_, i) => `:s${i}`).join(',')})`);
        sizes.forEach((s, i) => { params[`s${i}`] = s.slice(0, 40); });
      }
    }
    const qClause = q ? searchClause(q, params) : null;
    if (qClause) where.push(qClause);
    if (flag === 'deal') where.push('p.is_deal = 1');
    if (flag === 'featured') where.push('p.is_featured = 1');
    if (min && /^\d+$/.test(min)) { where.push('p.price >= :min'); params.min = Number(min); }
    if (max && /^\d+$/.test(max)) { where.push('p.price <= :max'); params.max = Number(max); }
    const rel = qClause && !SORTS[sort] ? relevanceOrder(q, params) : null;
    const order = rel ? `${rel}, ${SORTS.popular}` : SORTS[sort] || SORTS.popular;
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 60, 1), 100);
    const rows = await query(
      `SELECT ${PRODUCT_COLUMNS} FROM products p JOIN categories c ON c.id = p.category_id
       WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${limit}`,
      params
    );
    res.json(rows.map(toProduct));
  } catch (e) { next(e); }
});

router.get('/products/:slug', async (req, res, next) => {
  try {
    const [row] = await query(
      `SELECT ${PRODUCT_COLUMNS} FROM products p JOIN categories c ON c.id = p.category_id
       WHERE p.slug = :slug AND p.is_active = 1`,
      { slug: String(req.params.slug).slice(0, 160) }
    );
    if (!row) return res.status(404).json({ error: 'Product not found' });
    res.json(toProduct(row));
  } catch (e) { next(e); }
});

// Instant search for the search box: top products plus text suggestions.
router.get('/search', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 80);
    if (!q) return res.json({ q, products: [], suggestions: [], categories: [], total: 0, fuzzy: false });

    const run = async (mode) => {
      const params = {};
      const clause = searchClause(q, params, mode);
      if (!clause) return { rows: [], total: 0 };
      const rel = relevanceOrder(q, params);
      const where = `p.is_active = 1 AND ${clause}`;
      const rows = await query(
        `SELECT ${PRODUCT_COLUMNS} FROM products p JOIN categories c ON c.id = p.category_id
         WHERE ${where} ORDER BY ${rel}, ${SORTS.popular} LIMIT 6`, params);
      const [{ n }] = await query(
        `SELECT COUNT(*) AS n FROM products p JOIN categories c ON c.id = p.category_id WHERE ${where}`, params);
      return { rows, total: Number(n) };
    };

    let fuzzy = false;
    let { rows, total } = await run('all');
    if (!rows.length && q.split(/\s+/).length > 1) { ({ rows, total } = await run('any')); fuzzy = rows.length > 0; }

    const like = { like: `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`, start: `${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%` };
    const cats = await query(
      `SELECT c.slug, c.name FROM categories c WHERE c.name LIKE :like OR c.slug LIKE :like
       ORDER BY (c.name LIKE :start) DESC, c.sort_order LIMIT 3`, like);
    const brands = await query(
      `SELECT p.brand FROM products p WHERE p.is_active = 1 AND p.brand LIKE :like
       GROUP BY p.brand ORDER BY MAX(p.brand LIKE :start) DESC, p.brand LIMIT 3`, like);

    // Text suggestions: matching brands and product names, de-duplicated, phrase-first.
    const seen = new Set();
    const suggestions = [];
    const push = (s) => { const k = s.toLowerCase(); if (s && !seen.has(k) && k !== q.toLowerCase()) { seen.add(k); suggestions.push(s); } };
    brands.forEach((b) => push(b.brand));
    rows.forEach((r) => push(r.name));
    res.set('Cache-Control', 'public, max-age=30');
    res.json({
      q,
      products: rows.map(toProduct),
      suggestions: suggestions.slice(0, 5),
      categories: cats.map((c) => ({ slug: c.slug, name: c.name })),
      total,
      fuzzy
    });
  } catch (e) { next(e); }
});

module.exports = router;
