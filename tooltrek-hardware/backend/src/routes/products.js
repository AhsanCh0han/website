'use strict';
const express = require('express');
const crypto = require('crypto');
const { badRequest, notFound, conflict } = require('../lib/errors');
const {
  cleanText, parseMoney, parseInteger, parseNumberInRange, parseBool, slugify,
  parseJsonField, safeImageUrl
} = require('../lib/validate');
const { hydrateProducts, hydrateProduct, uniqueSlug, findProductRow } = require('../services/catalog');

const MAX_GALLERY = 12;
const CLASS_RE = /^[A-Za-z0-9_-]*$/;
const SKU_RE = /^[A-Za-z0-9._\-/ ]+$/;

function parseVariants(raw) {
  const list = parseJsonField(raw, 'Variants', []);
  if (!Array.isArray(list)) throw badRequest('Variants must be a list');
  if (list.length > 60) throw badRequest('At most 60 options per product');
  const seen = new Set();
  return list.filter(v => v && typeof v === 'object' && (v.label || v.id)).map((v, i) => {
    const id = cleanText(v.id || v.sku || v.label || `v${i + 1}`, { field: 'Option id', max: 64, required: true });
    if (seen.has(id.toLowerCase())) throw badRequest(`Duplicate option id "${id}"`);
    seen.add(id.toLowerCase());
    return {
      id,
      label: cleanText(v.label || v.id || `Option ${i + 1}`, { field: 'Option label', max: 120, required: true }),
      price: parseMoney(v.price === undefined || v.price === '' ? 0 : v.price, `Price of option "${id}"`),
      stock: parseInteger(v.stock === undefined || v.stock === '' ? 0 : v.stock, `Stock of option "${id}"`, { min: 0, max: 10_000_000 }),
      sku: cleanText(v.sku, { field: 'Option SKU', max: 64 }),
      image: safeImageUrl(v.image, 'Option image')
    };
  });
}

function parseSpecs(raw) {
  const list = parseJsonField(raw, 'Specs', []);
  if (!Array.isArray(list)) throw badRequest('Specs must be a list');
  if (list.length > 50) throw badRequest('At most 50 specification rows');
  return list
    .filter(s => s && typeof s === 'object')
    .map(s => ({ label: cleanText(s.label, { field: 'Spec label', max: 100 }), value: cleanText(s.value, { field: 'Spec value', max: 300 }) }))
    .filter(s => s.label && s.value);
}

/** Validates + normalises the request. `old` is the existing DB row when updating. */
function parseProductFields(db, b, old) {
  const isCreate = !old;
  const name = b.name !== undefined ? cleanText(b.name, { field: 'Name', max: 200, required: true }) : (old && old.name);
  if (!name) throw badRequest('Name is required');

  let cat = old && old.category_slug, catLabel = old && old.category_label;
  if (isCreate || b.cat !== undefined) {
    const slug = cleanText(b.cat, { field: 'Category', max: 80, required: true });
    const row = db.prepare('SELECT name, slug FROM categories WHERE slug = ?').get(slug);
    if (!row) throw badRequest(`Unknown category "${slug}"`);
    cat = row.slug; catLabel = row.name;
  }

  let sku = b.sku !== undefined ? cleanText(b.sku, { field: 'SKU', max: 64 }) : (old && old.sku) || '';
  if (sku && !SKU_RE.test(sku)) throw badRequest('SKU may only contain letters, numbers, spaces and - _ . /');
  if (!sku && isCreate) sku = `TT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const badgeClass = b.badgeClass !== undefined ? cleanText(b.badgeClass, { field: 'Badge style', max: 30 }) : (old ? old.badge_class || '' : '');
  const icon = b.icon !== undefined ? cleanText(b.icon, { field: 'Icon', max: 30 }) : (old ? old.icon || '' : '');
  if (!CLASS_RE.test(badgeClass) || !CLASS_RE.test(icon)) throw badRequest('Badge style and icon may only contain letters, numbers, - and _');

  const compare = b.compareAtPrice === undefined ? (old ? old.compare_at_price : null)
    : (b.compareAtPrice === '' || b.compareAtPrice === null ? null : parseMoney(b.compareAtPrice, 'Compare-at price'));

  return {
    name, cat, catLabel, sku,
    explicitSlug: b.slug !== undefined && cleanText(b.slug, { field: 'Slug', max: 80 }) ? slugify(b.slug) : null,
    price: b.price !== undefined ? parseMoney(b.price, 'Price') : (old ? old.price : 0),
    compareAtPrice: compare,
    rating: b.rating !== undefined && b.rating !== '' ? parseNumberInRange(b.rating, 'Rating', 0, 5) : (old ? old.rating : 4.8),
    reviews: b.reviews !== undefined && b.reviews !== '' ? parseInteger(b.reviews, 'Reviews', { min: 0, max: 10_000_000 }) : (old ? old.reviews : 0),
    stock: b.stock !== undefined && b.stock !== '' ? parseInteger(b.stock, 'Stock', { min: 0, max: 10_000_000 }) : (old ? old.stock : 0),
    badge: b.badge !== undefined ? cleanText(b.badge, { field: 'Badge', max: 40 }) : (old ? old.badge || '' : ''),
    badgeClass, icon: icon || 'drill',
    spec: b.spec !== undefined ? cleanText(b.spec, { field: 'Short spec', max: 200 }) : (old ? old.spec || '' : ''),
    description: b.description !== undefined ? cleanText(b.description, { field: 'Description', max: 5000, multiline: true }) : (old ? old.description || '' : ''),
    featured: b.featured !== undefined ? parseBool(b.featured, false) : !!(old && old.featured),
    variants: b.variants !== undefined ? parseVariants(b.variants) : null,
    specs: b.specs !== undefined ? parseSpecs(b.specs) : null
  };
}

function assertSkuFree(db, sku, exceptId) {
  if (!sku) return;
  const clash = db.prepare('SELECT id, name FROM products WHERE LOWER(sku) = LOWER(?) AND id != ?').get(sku, exceptId ?? -1);
  if (clash) throw conflict(`SKU "${sku}" is already used by "${clash.name}"`);
}

function writeChildren(db, pid, { variants, gallery, specs }) {
  if (variants) {
    db.prepare('DELETE FROM product_variants WHERE product_id = ?').run(pid);
    const ins = db.prepare('INSERT INTO product_variants (product_id, variant_code, label, price, stock, sku, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    variants.forEach((v, i) => ins.run(pid, v.id, v.label, v.price, v.stock, v.sku, v.image, i));
  }
  if (gallery) {
    db.prepare('DELETE FROM product_images WHERE product_id = ?').run(pid);
    const ins = db.prepare('INSERT INTO product_images (product_id, url, sort_order) VALUES (?, ?, ?)');
    gallery.forEach((url, i) => ins.run(pid, url, i));
  }
  if (specs) {
    db.prepare('DELETE FROM product_specs WHERE product_id = ?').run(pid);
    const ins = db.prepare('INSERT INTO product_specs (product_id, label, value, sort_order) VALUES (?, ?, ?, ?)');
    specs.forEach((s, i) => ins.run(pid, s.label, s.value, i));
  }
}

module.exports = function productRoutes({ db, auth, uploads }) {
  const router = express.Router();
  const nowIso = () => new Date().toISOString();
  const fileFields = uploads.fields([{ name: 'thumbnail', maxCount: 1 }, { name: 'gallery', maxCount: MAX_GALLERY }]);
  const idParam = (req) => parseInteger(req.params.id, 'Product id', { min: 1 });

  router.get('/', (req, res) => {
    const where = [], params = [];
    if (typeof req.query.cat === 'string' && req.query.cat) { where.push('category_slug = ?'); params.push(req.query.cat); }
    if (req.query.featured !== undefined) { where.push('featured = ?'); params.push(parseBool(req.query.featured) ? 1 : 0); }
    if (typeof req.query.q === 'string' && req.query.q.trim()) {
      const like = `%${req.query.q.trim().slice(0, 60).replace(/[\\%_]/g, m => '\\' + m)}%`;
      where.push("(name LIKE ? ESCAPE '\\' OR sku LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\')");
      params.push(like, like, like);
    }
    const sql = `SELECT * FROM products${where.length ? ' WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC`;
    res.json(hydrateProducts(db, db.prepare(sql).all(...params)));
  });

  router.get('/:id', (req, res) => {
    const row = findProductRow(db, req.params.id);
    if (!row) throw notFound('Product not found');
    res.json(hydrateProduct(db, row));
  });

  router.post('/', auth.requireAuth, fileFields, (req, res) => {
    const b = req.body || {};
    const f = parseProductFields(db, b, null);
    assertSkuFree(db, f.sku, null);

    const thumbFile = req.files && req.files.thumbnail && req.files.thumbnail[0];
    const galleryFiles = (req.files && req.files.gallery) || [];
    const thumbnail = thumbFile ? uploads.urlFor(thumbFile) : safeImageUrl(b.thumbnail ?? b.image, 'Thumbnail');
    const keep = parseJsonField(b.existingGallery, 'Gallery', []);
    if (!Array.isArray(keep)) throw badRequest('Gallery must be a list');
    const gallery = [...keep.map(u => safeImageUrl(u, 'Gallery image')).filter(Boolean), ...galleryFiles.map(uploads.urlFor)];
    if (gallery.length > MAX_GALLERY) throw badRequest(`At most ${MAX_GALLERY} gallery images`);

    const pid = db.transaction(() => {
      const created = nowIso();
      const slug = uniqueSlug(db, 'products', f.explicitSlug || slugify(f.name, 'product'));
      const info = db.prepare(`INSERT INTO products (sku, name, slug, category_slug, category_label, price, compare_at_price, rating, reviews, stock,
          badge, badge_class, icon, spec, description, featured, thumbnail, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        f.sku, f.name, slug, f.cat, f.catLabel, f.price, f.compareAtPrice, f.rating, f.reviews, f.stock,
        f.badge, f.badgeClass, f.icon, f.spec, f.description, f.featured ? 1 : 0, thumbnail, created, created);
      const id = Number(info.lastInsertRowid);
      writeChildren(db, id, { variants: f.variants || [], gallery, specs: f.specs || [] });
      return id;
    })();
    res.status(201).json(hydrateProduct(db, db.prepare('SELECT * FROM products WHERE id = ?').get(pid)));
  });

  router.put('/:id', auth.requireAuth, fileFields, (req, res) => {
    const id = idParam(req);
    const old = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!old) throw notFound('Product not found');
    const b = req.body || {};
    const f = parseProductFields(db, b, old);
    if (f.sku && f.sku.toLowerCase() !== String(old.sku || '').toLowerCase()) assertSkuFree(db, f.sku, id);

    const toDelete = [];
    const newThumbFile = req.files && req.files.thumbnail && req.files.thumbnail[0];
    let thumbnail = old.thumbnail || null;
    if (newThumbFile) { if (thumbnail) toDelete.push(thumbnail); thumbnail = uploads.urlFor(newThumbFile); }
    else if (parseBool(b.removeThumbnail, false) && thumbnail) { toDelete.push(thumbnail); thumbnail = null; }

    const oldGallery = db.prepare('SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order, id').all(id).map(r => r.url);
    let keepGallery = oldGallery;
    if (b.existingGallery !== undefined) {
      const wanted = parseJsonField(b.existingGallery, 'Gallery', []);
      if (!Array.isArray(wanted)) throw badRequest('Gallery must be a list');
      keepGallery = oldGallery.filter(u => wanted.includes(u));            // can only keep images that really belong to this product
      oldGallery.filter(u => !wanted.includes(u)).forEach(u => toDelete.push(u));
    }
    const gallery = [...keepGallery, ...(((req.files && req.files.gallery) || []).map(uploads.urlFor))];
    if (gallery.length > MAX_GALLERY) throw badRequest(`At most ${MAX_GALLERY} gallery images`);

    db.transaction(() => {
      const slug = f.explicitSlug ? uniqueSlug(db, 'products', f.explicitSlug, id) : old.slug;   // URLs stay stable unless you set a slug
      db.prepare(`UPDATE products SET name = ?, slug = ?, sku = ?, category_slug = ?, category_label = ?, price = ?, compare_at_price = ?,
          rating = ?, reviews = ?, stock = ?, badge = ?, badge_class = ?, icon = ?, spec = ?, description = ?, featured = ?, thumbnail = ?, updated_at = ?
        WHERE id = ?`).run(
        f.name, slug, f.sku || null, f.cat, f.catLabel, f.price, f.compareAtPrice, f.rating, f.reviews, f.stock,
        f.badge, f.badgeClass, f.icon, f.spec, f.description, f.featured ? 1 : 0, thumbnail, nowIso(), id);
      writeChildren(db, id, { variants: f.variants, gallery, specs: f.specs });
    })();

    toDelete.forEach(u => uploads.deleteUploadUrl(u));       // only after the database change succeeded
    res.json(hydrateProduct(db, db.prepare('SELECT * FROM products WHERE id = ?').get(id)));
  });

  router.delete('/:id', auth.requireAuth, (req, res) => {
    const id = idParam(req);
    const p = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!p) throw notFound('Product not found');
    const files = [p.thumbnail, ...db.prepare('SELECT url FROM product_images WHERE product_id = ?').all(id).map(r => r.url)];
    db.prepare('DELETE FROM products WHERE id = ?').run(id);  // variants/images/specs cascade
    files.forEach(u => uploads.deleteUploadUrl(u));
    res.json({ success: true });
  });

  return router;
};
