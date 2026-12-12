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
