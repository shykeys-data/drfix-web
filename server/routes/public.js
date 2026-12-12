const express = require('express');
const { query } = require('../db');
const config = require('../config');
const paystack = require('../lib/paystack');
const { PRODUCT_COLUMNS, toProduct } = require('../lib/catalog');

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
    if (q) { where.push('(p.name LIKE :q OR p.brand LIKE :q)'); params.q = `%${String(q).slice(0, 80)}%`; }
    if (flag === 'deal') where.push('p.is_deal = 1');
    if (flag === 'featured') where.push('p.is_featured = 1');
    if (min && /^\d+$/.test(min)) { where.push('p.price >= :min'); params.min = Number(min); }
    if (max && /^\d+$/.test(max)) { where.push('p.price <= :max'); params.max = Number(max); }
    const order = SORTS[sort] || SORTS.popular;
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

module.exports = router;
