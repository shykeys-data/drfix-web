// Shared product helpers.

const PRODUCT_COLUMNS = `p.id, p.slug, p.name, p.brand, p.item_condition, p.storage, p.description, p.specs,
  p.price, p.old_price, p.stock, p.image_url, p.is_featured, p.is_deal, p.is_active,
  c.slug AS category_slug, c.name AS category_name`;

function toProduct(r) {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    brand: r.brand,
    condition: r.item_condition,
    storage: r.storage,
    description: r.description || '',
    specs: (r.specs || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const i = l.indexOf(':');
      return i > 0 ? { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() } : { label: '', value: l };
    }),
    price: r.price,
    oldPrice: r.old_price,
    inStock: r.stock > 0,
    stock: r.stock,
    imageUrl: r.image_url,
    featured: Boolean(r.is_featured),
    deal: Boolean(r.is_deal),
    active: Boolean(r.is_active),
    category: { slug: r.category_slug, name: r.category_name }
  };
}

module.exports = { PRODUCT_COLUMNS, toProduct };

// ---------- Search ----------
// Splits a query into words and requires every word to match somewhere in the
// product (name, brand, category, storage or description). Values are always
// passed as named parameters; LIKE wildcards typed by the user are escaped.
const escapeLike = (s) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

function searchWords(q) {
  return String(q || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s.+-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6)
    .map((w) => w.slice(0, 40));
}

// mode 'all' = every word must match; 'any' = at least one word (used as a fallback).
function searchClause(q, params, mode = 'all', prefix = 'w') {
  const words = searchWords(q);
  if (!words.length) return null;
  const parts = words.map((w, i) => {
    params[`${prefix}${i}`] = `%${escapeLike(w)}%`;
    const k = `:${prefix}${i}`;
    return `(p.name LIKE ${k} OR p.brand LIKE ${k} OR c.name LIKE ${k} OR p.storage LIKE ${k} OR p.description LIKE ${k})`;
  });
  return `(${parts.join(mode === 'all' ? ' AND ' : ' OR ')})`;
}

// Ranks name-prefix matches first, then name matches, then everything else.
function relevanceOrder(q, params) {
  const phrase = String(q || '').trim().slice(0, 80);
  if (!phrase) return null;
  params.rStart = `${escapeLike(phrase)}%`;
  params.rWord = `% ${escapeLike(phrase)}%`;
  params.rAny = `%${escapeLike(phrase)}%`;
  params.rBrand = `${escapeLike(phrase)}%`;
  return `CASE WHEN p.name LIKE :rStart THEN 0 WHEN p.brand LIKE :rBrand THEN 1
    WHEN p.name LIKE :rWord THEN 2 WHEN p.name LIKE :rAny THEN 3 ELSE 4 END`;
}

module.exports.searchWords = searchWords;
module.exports.searchClause = searchClause;
module.exports.relevanceOrder = relevanceOrder;
