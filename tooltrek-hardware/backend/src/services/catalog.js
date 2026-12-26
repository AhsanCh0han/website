'use strict';
/* Read-side helpers shared by routes: batch hydration (no N+1 queries), slugs, lookups. */

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function groupBy(rows, key) {
  const map = new Map();
  for (const r of rows) {
    const k = r[key];
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(r);
  }
  return map;
}

function hydrateProducts(db, rows) {
  if (!rows.length) return [];
  const variants = [], images = [], specs = [];
  for (const ids of chunk(rows.map(r => r.id), 400)) {
    const ph = ids.map(() => '?').join(',');
    variants.push(...db.prepare(`SELECT * FROM product_variants WHERE product_id IN (${ph}) ORDER BY sort_order, rowid`).all(...ids));
    images.push(...db.prepare(`SELECT product_id, url FROM product_images WHERE product_id IN (${ph}) ORDER BY sort_order, id`).all(...ids));
    specs.push(...db.prepare(`SELECT product_id, label, value FROM product_specs WHERE product_id IN (${ph}) ORDER BY sort_order, id`).all(...ids));
  }
  const vBy = groupBy(variants, 'product_id'), iBy = groupBy(images, 'product_id'), sBy = groupBy(specs, 'product_id');

  return rows.map(row => ({
    id: row.id,
    sku: row.sku || '',
    name: row.name,
    slug: row.slug,
    cat: row.category_slug,
    catLabel: row.category_label,
    price: row.price,
    compareAtPrice: row.compare_at_price,
    rating: row.rating,
    reviews: row.reviews,
    stock: row.stock,
    badge: row.badge || '',
    badgeClass: row.badge_class || '',
    icon: row.icon || 'drill',
    spec: row.spec || '',
    description: row.description || '',
    featured: !!row.featured,
    thumbnail: row.thumbnail || null,
    image: row.thumbnail || null,
    gallery: (iBy.get(row.id) || []).map(i => i.url),
    specs: (sBy.get(row.id) || []).map(s => ({ label: s.label, value: s.value })),
    variants: (vBy.get(row.id) || []).map(v => ({
      id: v.variant_code, label: v.label, price: v.price, stock: v.stock, sku: v.sku || '', image: v.image || null
    })),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }));
}

const hydrateProduct = (db, row) => (row ? hydrateProducts(db, [row])[0] : null);

function hydrateCategory(row) {
  if (!row) return null;
  return {
    id: row.id, name: row.name, slug: row.slug, icon: row.icon || '🔩',
    description: row.description || '', count: row.count_text || 'In Stock',
    order: row.sort_order, featured: !!row.featured, thumbnail: row.thumbnail || null, createdAt: row.created_at
  };
}

/** TABLE is always a literal from our own code, never user input. */
function uniqueSlug(db, table, base, excludeId = null) {
  let slug = base, i = 2;
  const stmt = db.prepare(`SELECT 1 FROM ${table} WHERE slug = ? AND id != ?`);
  while (stmt.get(slug, excludeId ?? -1)) slug = `${base}-${i++}`;
  return slug;
}

function findProductRow(db, key) {
  return db.prepare(
    'SELECT * FROM products WHERE CAST(id AS TEXT) = ? OR LOWER(sku) = LOWER(?) OR LOWER(slug) = LOWER(?) LIMIT 1'
  ).get(String(key), String(key), String(key));
}

module.exports = { hydrateProducts, hydrateProduct, hydrateCategory, uniqueSlug, findProductRow };
