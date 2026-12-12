const express = require('express');
const { query } = require('../db');
const { requireAdmin } = require('../middleware/auth');
const { PRODUCT_COLUMNS, toProduct } = require('../lib/catalog');
const { markPaid } = require('../lib/orders');
const v = require('../lib/validate');

const router = express.Router();
router.use(requireAdmin);

// ---------- Products ----------
router.get('/products', async (req, res, next) => {
  try {
    const rows = await query(`SELECT ${PRODUCT_COLUMNS} FROM products p JOIN categories c ON c.id = p.category_id ORDER BY p.is_active DESC, p.id DESC`);
    res.json(rows.map(toProduct));
  } catch (e) { next(e); }
});

async function readProduct(b) {
  const name = v.str(b.name, { name: 'Name', min: 2, max: 200 });
  const [cat] = await query('SELECT id FROM categories WHERE slug = :s', { s: v.str(b.category, { name: 'Category', max: 60 }) });
  if (!cat) throw new v.ValidationError('Category is not valid');
  const url = v.str(b.imageUrl, { name: 'Image URL', max: 500, optional: true });
  if (url && !/^https:\/\//i.test(url) && !url.startsWith('/')) throw new v.ValidationError('Image URL must start with https:// or /');
  return {
    name,
    brand: v.str(b.brand, { name: 'Brand', max: 80, optional: true }) || '',
    category_id: cat.id,
    item_condition: v.oneOf(b.condition || 'new', ['new', 'pre-owned'], 'Condition'),
    storage: v.str(b.storage, { name: 'Storage', max: 40, optional: true }) || '',
    description: v.str(b.description, { name: 'Description', max: 5000, optional: true }),
    specs: v.str(b.specs, { name: 'Specs', max: 5000, optional: true }),
    price: v.int(b.price, { name: 'Price', min: 0, max: 1e9, optional: true }),
    old_price: v.int(b.oldPrice, { name: 'Old price', min: 0, max: 1e9, optional: true }),
    stock: v.int(b.stock ?? 0, { name: 'Stock', min: 0, max: 100000 }),
    image_url: url,
    is_featured: b.featured ? 1 : 0,
    is_deal: b.deal ? 1 : 0,
    is_active: b.active === false ? 0 : 1
  };
}

router.post('/products', async (req, res, next) => {
  try {
    const p = await readProduct(req.body || {});
    let slug = v.slugify(`${p.name} ${p.storage}`) || `item-${Date.now()}`;
    const [exists] = await query('SELECT id FROM products WHERE slug = :slug', { slug });
    if (exists) slug = `${slug}-${Date.now().toString(36)}`;
    const r = await query(
      `INSERT INTO products (slug, name, brand, category_id, item_condition, storage, description, specs, price, old_price, stock, image_url, is_featured, is_deal, is_active)
       VALUES (:slug, :name, :brand, :category_id, :item_condition, :storage, :description, :specs, :price, :old_price, :stock, :image_url, :is_featured, :is_deal, :is_active)`,
      { slug, ...p }
    );
    res.status(201).json({ id: r.insertId, slug });
  } catch (e) { next(e); }
});

router.put('/products/:id', async (req, res, next) => {
  try {
    const id = v.int(req.params.id, { name: 'Product', min: 1 });
    const p = await readProduct(req.body || {});
    const r = await query(
      `UPDATE products SET name=:name, brand=:brand, category_id=:category_id, item_condition=:item_condition, storage=:storage,
       description=:description, specs=:specs, price=:price, old_price=:old_price, stock=:stock, image_url=:image_url,
       is_featured=:is_featured, is_deal=:is_deal, is_active=:is_active WHERE id=:id`,
      { id, ...p }
    );
    if (!r.affectedRows) return res.status(404).json({ error: 'Product not found' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Products are hidden, not deleted, so past orders keep their history.
router.delete('/products/:id', async (req, res, next) => {
  try {
    const id = v.int(req.params.id, { name: 'Product', min: 1 });
    await query('UPDATE products SET is_active = 0 WHERE id = :id', { id });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ---------- Orders ----------
router.get('/orders', async (req, res, next) => {
  try {
    const orders = await query(`SELECT id, ref, customer_name, phone, email, delivery_method, address, payment_method, status,
      subtotal, delivery_fee, total, created_at, paid_at FROM orders ORDER BY created_at DESC LIMIT 200`);
    const ids = orders.map((o) => o.id);
    const items = ids.length
      ? await query(`SELECT order_id, name, unit_price, qty FROM order_items WHERE order_id IN (${ids.map((_, i) => `:o${i}`).join(',')})`,
        Object.fromEntries(ids.map((id, i) => [`o${i}`, id])))
      : [];
    res.json(orders.map((o) => ({ ...o, items: items.filter((i) => i.order_id === o.id) })));
  } catch (e) { next(e); }
});

router.patch('/orders/:id', async (req, res, next) => {
  try {
    const id = v.int(req.params.id, { name: 'Order', min: 1 });
    const status = v.oneOf(req.body && req.body.status, ['pending', 'paid', 'processing', 'shipped', 'completed', 'cancelled'], 'Status');
    if (status === 'paid') {
      // Bank transfers are confirmed by hand; markPaid also takes the items out of stock.
      await markPaid(id);
    } else {
      await query('UPDATE orders SET status = :status WHERE id = :id', { status, id });
    }
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ---------- Service requests ----------
router.get('/requests', async (req, res, next) => {
  try {
    const rows = await query('SELECT * FROM service_requests ORDER BY created_at DESC LIMIT 300');
    res.json(rows.map((r) => ({ ...r, details: JSON.parse(r.details || '{}') })));
  } catch (e) { next(e); }
});

router.patch('/requests/:id', async (req, res, next) => {
  try {
    const id = v.int(req.params.id, { name: 'Request', min: 1 });
    const status = v.oneOf(req.body && req.body.status, ['new', 'contacted', 'in_progress', 'done', 'closed'], 'Status');
    await query('UPDATE service_requests SET status = :status WHERE id = :id', { status, id });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ---------- Settings ----------
const SETTING_KEYS = ['delivery_fee', 'returns_policy', 'delivery_info', 'shop_address'];

router.get('/settings', async (req, res, next) => {
  try {
    const rows = await query('SELECT name, value FROM settings');
    res.json(Object.fromEntries(rows.filter((r) => SETTING_KEYS.includes(r.name)).map((r) => [r.name, r.value])));
  } catch (e) { next(e); }
});

router.put('/settings', async (req, res, next) => {
  try {
    const b = req.body || {};
    for (const key of SETTING_KEYS) {
      if (b[key] === undefined) continue;
      const value = key === 'delivery_fee'
        ? String(v.int(b[key], { name: 'Delivery fee', min: 0, max: 1e7 }))
        : v.str(b[key], { name: key, max: 2000, optional: true }) || '';
      await query('INSERT INTO settings (name, value) VALUES (:n, :v) ON DUPLICATE KEY UPDATE value = VALUES(value)', { n: key, v: value });
    }
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
