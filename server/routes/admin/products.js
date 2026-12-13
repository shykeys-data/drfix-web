const express = require('express');
const { query, transaction } = require('../../db');
const { requirePerm } = require('../../middleware/auth');
const { moveStock } = require('../../lib/stock');
const { audit } = require('../../lib/audit');
const { parseCsv } = require('../../lib/csv');
const v = require('../../lib/validate');
const { num, paging, pageResult, inList, likeParam } = require('./_util');

const router = express.Router();

const COLS = `p.id, p.slug, p.sku, p.name, p.brand, p.item_condition, p.storage, p.description, p.specs, p.price, p.old_price,
  p.cost_price, p.stock, p.low_stock_at, p.image_url, p.gallery, p.is_featured, p.is_deal, p.is_active, p.created_at, p.updated_at,
  c.slug AS category_slug, c.name AS category_name`;

function parseGallery(text) {
  try { const g = JSON.parse(text || '[]'); return Array.isArray(g) ? g.filter((x) => typeof x === 'string') : []; } catch { return []; }
}

function toAdminProduct(r, costs) {
  return {
    id: r.id, slug: r.slug, sku: r.sku, name: r.name, brand: r.brand, condition: r.item_condition, storage: r.storage,
    description: r.description || '', specs: r.specs || '', price: r.price, oldPrice: r.old_price,
    stock: r.stock, lowStockAt: r.low_stock_at, imageUrl: r.image_url, gallery: parseGallery(r.gallery),
    featured: Boolean(r.is_featured), deal: Boolean(r.is_deal), active: Boolean(r.is_active),
    category: { slug: r.category_slug, name: r.category_name }, createdAt: r.created_at, updatedAt: r.updated_at,
    ...(costs ? { costPrice: r.cost_price, margin: r.price !== null && r.cost_price !== null ? r.price - r.cost_price : null } : {})
  };
}

const validImageUrl = (url) => !url || /^https:\/\/[^\s"'<>]+$/i.test(url) || /^\/(uploads|assets)\/[\w./-]+$/.test(url);

async function categoryId(slug) {
  const [cat] = await query('SELECT id FROM categories WHERE slug = :s', { s: v.str(slug, { name: 'Category', max: 60 }) });
  if (!cat) throw new v.ValidationError('Category is not valid');
  return cat.id;
}

// Validates the editable fields. Stock is not here: it only changes through stock movements.
async function readProduct(b, { costs }) {
  const imageUrl = v.str(b.imageUrl, { name: 'Image', max: 500, optional: true });
  if (!validImageUrl(imageUrl)) throw new v.ValidationError('Image must be an uploaded photo or an https:// link');
  const gallery = Array.isArray(b.gallery) ? b.gallery.slice(0, 8).map((g) => String(g).trim()).filter(Boolean) : [];
  if (!gallery.every(validImageUrl)) throw new v.ValidationError('Extra photos must be uploaded photos or https:// links');
  const sku = v.str(b.sku, { name: 'SKU', max: 60, optional: true });
  if (sku && !/^[\w.-]+$/.test(sku)) throw new v.ValidationError('SKU can only use letters, numbers, dots, dashes and underscores');
  const p = {
    name: v.str(b.name, { name: 'Name', min: 2, max: 200 }),
    sku: sku ? sku.toUpperCase() : null,
    brand: v.str(b.brand, { name: 'Brand', max: 80, optional: true }) || '',
    category_id: await categoryId(b.category),
    item_condition: v.oneOf(b.condition || 'new', ['new', 'pre-owned'], 'Condition'),
    storage: v.str(b.storage, { name: 'Storage', max: 40, optional: true }) || '',
    description: v.str(b.description, { name: 'Description', max: 5000, optional: true }),
    specs: v.str(b.specs, { name: 'Specs', max: 5000, optional: true }),
    price: v.int(b.price, { name: 'Price', min: 0, max: 1e9, optional: true }),
    old_price: v.int(b.oldPrice, { name: 'Old price', min: 0, max: 1e9, optional: true }),
    low_stock_at: v.int(b.lowStockAt ?? 1, { name: 'Low-stock level', min: 0, max: 100000 }),
    image_url: imageUrl,
    gallery: JSON.stringify(gallery),
    is_featured: b.featured ? 1 : 0,
    is_deal: b.deal ? 1 : 0,
    is_active: b.active === false ? 0 : 1
  };
  if (costs) p.cost_price = v.int(b.costPrice, { name: 'Cost price', min: 0, max: 1e9, optional: true });
  return p;
}

async function uniqueSlug(base, excludeId = 0) {
  const root = v.slugify(base) || `item-${Date.now().toString(36)}`;
  let slug = root;
  for (let i = 2; i < 50; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    const [hit] = await query('SELECT id FROM products WHERE slug = :slug AND id <> :id', { slug, id: excludeId });
    if (!hit) return slug;
    slug = `${root}-${i}`;
  }
  return `${root}-${Date.now().toString(36)}`;
}

function duplicateSku(err) {
  if (err && err.code === 'ER_DUP_ENTRY' && /sku/i.test(err.message)) return new v.ValidationError('Another product already uses this SKU');
  return err;
}

// ---------- List ----------
router.get('/', requirePerm('products.view'), async (req, res, next) => {
  try {
    const costs = req.can('costs');
    const pg = paging(req.query, { per: 50, max: 200 });
    const where = [];
    const params = {};
    if (req.query.q && String(req.query.q).trim()) {
      where.push('(p.name LIKE :q OR p.brand LIKE :q OR p.sku LIKE :q OR p.storage LIKE :q)');
      params.q = likeParam(req.query.q);
    }
    if (req.query.category) { where.push('c.slug = :cat'); params.cat = String(req.query.category).slice(0, 60); }
    const f = req.query.filter;
    if (f === 'active') where.push('p.is_active = 1');
    if (f === 'hidden') where.push('p.is_active = 0');
    if (f === 'low') where.push('p.is_active = 1 AND p.stock <= p.low_stock_at AND p.stock > 0');
    if (f === 'out') where.push('p.stock <= 0');
    if (f === 'noprice') where.push('p.price IS NULL');
    if (f === 'nophoto') where.push("(p.image_url IS NULL OR p.image_url = '')");
    if (f === 'nocost' && costs) where.push('p.cost_price IS NULL');
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const sort = {
      newest: 'p.id DESC', name: 'p.name ASC', price: 'p.price IS NULL, p.price DESC', stock: 'p.stock ASC', updated: 'p.updated_at DESC'
    }[req.query.sort] || 'p.is_active DESC, p.id DESC';
    const [{ n }] = await query(`SELECT COUNT(*) AS n FROM products p JOIN categories c ON c.id = p.category_id ${w}`, params);
    const rows = await query(`SELECT ${COLS} FROM products p JOIN categories c ON c.id = p.category_id ${w} ORDER BY ${sort} ${pg.limit}`, params);
    res.json(pageResult(rows.map((r) => toAdminProduct(r, costs)), n, pg));
  } catch (e) { next(e); }
});

router.get('/:id', requirePerm('products.view'), async (req, res, next) => {
  try {
    const id = v.int(req.params.id, { name: 'Product', min: 1 });
    const [r] = await query(`SELECT ${COLS} FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = :id`, { id });
    if (!r) return res.status(404).json({ error: 'Product not found' });
    const [sales = {}] = await query(
      `SELECT COALESCE(SUM(oi.qty), 0) AS qty, COALESCE(SUM(oi.qty * oi.unit_price), 0) AS revenue
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.product_id = :id AND o.status IN ('paid','processing','shipped','completed')`,
      { id }
    );
    res.json({ ...toAdminProduct(r, req.can('costs')), sold: num(sales.qty), soldRevenue: num(sales.revenue) });
  } catch (e) { next(e); }
});

// ---------- Create / update ----------
router.post('/', requirePerm('products.manage'), async (req, res, next) => {
  try {
    const b = req.body || {};
    const p = await readProduct(b, { costs: req.can('costs') });
    const stock = v.int(b.stock ?? 0, { name: 'Opening stock', min: 0, max: 100000 });
    const slug = await uniqueSlug(`${p.name} ${p.storage}`);
    const fields = Object.keys(p);
    const id = await transaction(async (tx) => {
      const r = await tx.query(
        `INSERT INTO products (slug, stock, ${fields.join(', ')}) VALUES (:slug, 0, ${fields.map((f) => `:${f}`).join(', ')})`,
        { slug, ...p }
      );
      if (stock > 0) await moveStock(tx, { productId: r.insertId, change: stock, reason: 'initial', note: 'Opening stock', unitCost: p.cost_price ?? null, adminId: req.admin.id });
      return r.insertId;
    }).catch((err) => { throw duplicateSku(err); });
    await audit(req, 'product_created', 'product', id, { name: p.name, stock });
    res.status(201).json({ id, slug });
  } catch (e) { next(e); }
});

router.put('/:id', requirePerm('products.manage'), async (req, res, next) => {
  try {
    const id = v.int(req.params.id, { name: 'Product', min: 1 });
    const p = await readProduct(req.body || {}, { costs: req.can('costs') });
    const sets = Object.keys(p).map((f) => `${f} = :${f}`).join(', ');
    const r = await query(`UPDATE products SET ${sets} WHERE id = :id`, { id, ...p }).catch((err) => { throw duplicateSku(err); });
    if (!r.affectedRows) return res.status(404).json({ error: 'Product not found' });
    await audit(req, 'product_updated', 'product', id, { name: p.name, price: p.price });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Products are hidden, not deleted, so past orders keep their history.
router.delete('/:id', requirePerm('products.manage'), async (req, res, next) => {
  try {
    const id = v.int(req.params.id, { name: 'Product', min: 1 });
    await query('UPDATE products SET is_active = 0 WHERE id = :id', { id });
    await audit(req, 'product_hidden', 'product', id);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Copy a listing (e.g. another unit of the same phone). The copy starts hidden with no stock and no SKU.
router.post('/:id/duplicate', requirePerm('products.manage'), async (req, res, next) => {
  try {
    const id = v.int(req.params.id, { name: 'Product', min: 1 });
    const [src] = await query('SELECT * FROM products WHERE id = :id', { id });
    if (!src) return res.status(404).json({ error: 'Product not found' });
    const slug = await uniqueSlug(`${src.name} ${src.storage}`);
    const r = await query(
      `INSERT INTO products (slug, name, brand, category_id, item_condition, storage, description, specs, price, old_price, cost_price,
         stock, low_stock_at, image_url, gallery, is_featured, is_deal, is_active)
       VALUES (:slug, :name, :brand, :cat, :cond, :storage, :description, :specs, :price, :old, :cost, 0, :low, :img, :gallery, 0, 0, 0)`,
      {
        slug, name: src.name, brand: src.brand, cat: src.category_id, cond: src.item_condition, storage: src.storage,
        description: src.description, specs: src.specs, price: src.price, old: src.old_price, cost: src.cost_price,
        low: src.low_stock_at, img: src.image_url, gallery: src.gallery
      }
    );
    await audit(req, 'product_duplicated', 'product', r.insertId, { from: id });
    res.status(201).json({ id: r.insertId, slug });
  } catch (e) { next(e); }
});

// ---------- Bulk actions ----------
const BULK = ['show', 'hide', 'feature', 'unfeature', 'deal', 'undeal', 'category', 'price_set', 'price_percent', 'low_stock_at'];

router.post('/bulk', requirePerm('products.manage'), async (req, res, next) => {
  try {
    const b = req.body || {};
    const ids = (Array.isArray(b.ids) ? b.ids : []).slice(0, 500).map((x) => v.int(x, { name: 'Product', min: 1 }));
    if (!ids.length) throw new v.ValidationError('Select at least one product');
    const action = v.oneOf(b.action, BULK, 'Action');
    const { sql, params } = inList(ids);
    let set;
    const extra = {};
    if (action === 'show') set = 'is_active = 1';
    if (action === 'hide') set = 'is_active = 0';
    if (action === 'feature') set = 'is_featured = 1';
    if (action === 'unfeature') set = 'is_featured = 0';
    if (action === 'deal') set = 'is_deal = 1';
    if (action === 'undeal') set = 'is_deal = 0';
    if (action === 'category') { set = 'category_id = :cat'; extra.cat = await categoryId(b.value); }
    if (action === 'price_set') { set = 'price = :val'; extra.val = v.int(b.value, { name: 'Price', min: 0, max: 1e9 }); }
    if (action === 'low_stock_at') { set = 'low_stock_at = :val'; extra.val = v.int(b.value, { name: 'Low-stock level', min: 0, max: 100000 }); }
    if (action === 'price_percent') {
      const pct = Number(b.value);
      if (!Number.isFinite(pct) || pct < -90 || pct > 500) throw new v.ValidationError('Percentage must be between -90 and 500');
      // Rounded to the nearest ₦100. Products without a price stay without one.
      set = 'price = ROUND(price * :factor / 100) * 100';
      extra.factor = (100 + pct) / 100;
    }
    const r = await query(`UPDATE products SET ${set} WHERE id IN (${sql})${action === 'price_percent' ? ' AND price IS NOT NULL' : ''}`, { ...params, ...extra });
    await audit(req, 'products_bulk', 'product', null, { action, value: b.value ?? null, count: ids.length });
    res.json({ ok: true, updated: r.affectedRows });
  } catch (e) { next(e); }
});

// ---------- CSV import ----------
// Matches rows to products by SKU, then by slug. New rows are created. Stock differences become 'import' movements.
const truthy = (s) => /^(1|yes|y|true|x)$/i.test(String(s || '').trim());
const intOrNull = (s, name) => {
  const t = String(s ?? '').replace(/[₦,\s]/g, '');
  return t === '' ? null : v.int(t, { name, min: 0, max: 1e9 });
};

router.post('/import', requirePerm('products.manage'), async (req, res, next) => {
  try {
    const costs = req.can('costs');
    const dryRun = req.body && req.body.dryRun !== false;
    const { header, records } = parseCsv(v.str(req.body && req.body.csv, { name: 'CSV', max: 2_000_000 }));
    if (!header.includes('name')) throw new v.ValidationError('The file needs at least a "name" column. Download the template to see all columns.');
    if (records.length > 2000) throw new v.ValidationError('Import up to 2,000 rows at a time');
    const cats = new Map((await query('SELECT id, slug, name FROM categories')).flatMap((c) => [[c.slug, c.id], [c.name.toLowerCase(), c.id]]));

    const plan = [];
    const errors = [];
    for (let i = 0; i < records.length; i += 1) {
      const row = records[i];
      const line = i + 2;
      try {
        const sku = row.sku ? String(row.sku).trim().toUpperCase() : null;
        if (sku && !/^[\w.-]{1,60}$/.test(sku)) throw new v.ValidationError('SKU has characters that are not allowed');
        let existing = null;
        if (sku) [existing] = await query('SELECT id, stock FROM products WHERE sku = :sku', { sku });
        if (!existing && row.slug) [existing] = await query('SELECT id, stock FROM products WHERE slug = :slug', { slug: String(row.slug).trim() });
        const catKey = String(row.category || '').trim().toLowerCase();
        const catId = catKey ? cats.get(catKey) : null;
        if (catKey && !catId) throw new v.ValidationError(`Unknown category "${row.category}"`);
        if (!existing && !catId) throw new v.ValidationError('New products need a category');
        const img = String(row.image_url || '').trim() || null;
        if (!validImageUrl(img)) throw new v.ValidationError('image_url must be an https:// link or an uploaded photo path');
        const fields = {
          name: v.str(row.name, { name: 'name', min: 2, max: 200 }),
          ...(sku ? { sku } : {}),
          ...(row.brand !== undefined ? { brand: String(row.brand).trim().slice(0, 80) } : {}),
          ...(catId ? { category_id: catId } : {}),
          ...(row.condition ? { item_condition: v.oneOf(String(row.condition).trim().toLowerCase().replace(/\s+/g, '-').replace('used', 'pre-owned'), ['new', 'pre-owned'], 'condition') } : {}),
          ...(row.storage !== undefined ? { storage: String(row.storage).trim().slice(0, 40) } : {}),
          ...(row.price !== undefined ? { price: intOrNull(row.price, 'price') } : {}),
          ...(row.old_price !== undefined ? { old_price: intOrNull(row.old_price, 'old_price') } : {}),
          ...(costs && row.cost_price !== undefined ? { cost_price: intOrNull(row.cost_price, 'cost_price') } : {}),
          ...(row.low_stock_at ? { low_stock_at: v.int(row.low_stock_at, { name: 'low_stock_at', min: 0, max: 100000 }) } : {}),
          ...(row.description !== undefined ? { description: String(row.description).slice(0, 5000) } : {}),
          ...(row.specs !== undefined ? { specs: String(row.specs).replace(/\s*;\s*/g, '\n').slice(0, 5000) } : {}),
          ...(row.image_url !== undefined ? { image_url: img } : {}),
          ...(row.featured !== undefined ? { is_featured: truthy(row.featured) ? 1 : 0 } : {}),
          ...(row.deal !== undefined ? { is_deal: truthy(row.deal) ? 1 : 0 } : {}),
          ...(row.active !== undefined && row.active !== '' ? { is_active: truthy(row.active) ? 1 : 0 } : {})
        };
        const stock = row.stock !== undefined && row.stock !== '' ? v.int(String(row.stock).trim(), { name: 'stock', min: 0, max: 100000 }) : null;
        plan.push({ line, action: existing ? 'update' : 'create', id: existing ? existing.id : null, currentStock: existing ? existing.stock : 0, fields, stock });
      } catch (err) {
        errors.push({ line, error: err.message });
      }
    }

    const summary = {
      rows: records.length,
      create: plan.filter((p) => p.action === 'create').length,
      update: plan.filter((p) => p.action === 'update').length,
      stockChanges: plan.filter((p) => p.stock !== null && p.stock !== p.currentStock).length,
      errors
    };
    if (dryRun || errors.length) return res.json({ dryRun: true, ...summary, preview: plan.slice(0, 20).map((p) => ({ line: p.line, action: p.action, name: p.fields.name, stock: p.stock })) });

    await transaction(async (tx) => {
      for (const p of plan) {
        let id = p.id;
        const f = p.fields;
        if (p.action === 'create') {
          const slug = await uniqueSlug(`${f.name} ${f.storage || ''}`);
          const keys = Object.keys(f);
          const r = await tx.query(
            `INSERT INTO products (slug, stock, ${keys.join(', ')}) VALUES (:slug, 0, ${keys.map((k) => `:${k}`).join(', ')})`,
            { slug, ...f }
          );
          id = r.insertId;
        } else {
          const keys = Object.keys(f);
          await tx.query(`UPDATE products SET ${keys.map((k) => `${k} = :${k}`).join(', ')} WHERE id = :id`, { id, ...f });
        }
        if (p.stock !== null && p.stock !== p.currentStock) {
          await moveStock(tx, { productId: id, change: p.stock - p.currentStock, reason: p.action === 'create' ? 'initial' : 'import', note: 'CSV import', adminId: req.admin.id, allowNegative: true });
        }
      }
    }).catch((err) => { throw duplicateSku(err); });
    await audit(req, 'products_imported', 'product', null, { create: summary.create, update: summary.update });
    res.json({ dryRun: false, ...summary });
  } catch (e) { next(e); }
});

module.exports = router;
module.exports.toAdminProduct = toAdminProduct;
module.exports.COLS = COLS;
