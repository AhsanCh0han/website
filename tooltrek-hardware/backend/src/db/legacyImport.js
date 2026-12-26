'use strict';
/* One-time import of the old JSON files into an EMPTY database.
   After the first run the JSON files are never read again. */
const fs = require('fs');
const path = require('path');
const { slugify } = require('../lib/validate');
const { isDefaultPasswordHash } = require('../lib/passwords');
const { SEED_PRODUCTS, SEED_CATEGORIES, SEED_SETTINGS } = require('./seedData');

const nowIso = () => new Date().toISOString();

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function unique(base, used) {
  let s = base, i = 2;
  while (used.has(s)) s = `${base}-${i++}`;
  used.add(s);
  return s;
}

function importProducts(db, list) {
  const insertProduct = db.prepare(`
    INSERT INTO products (sku, name, slug, category_slug, category_label, price, compare_at_price, rating, reviews, stock,
      badge, badge_class, icon, spec, description, featured, thumbnail, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insertVariant = db.prepare('INSERT INTO product_variants (product_id, variant_code, label, price, stock, sku, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const insertImage = db.prepare('INSERT INTO product_images (product_id, url, sort_order) VALUES (?, ?, ?)');
  const insertSpec = db.prepare('INSERT INTO product_specs (product_id, label, value, sort_order) VALUES (?, ?, ?, ?)');
  const usedSlugs = new Set(), usedSkus = new Set();

  db.transaction(() => {
    list.forEach((p, idx) => {
      const slug = unique(p.slug ? slugify(p.slug) : slugify(p.name || `product-${idx}`), usedSlugs);
      let sku = p.sku ? String(p.sku) : null;
      if (sku) { if (usedSkus.has(sku.toLowerCase())) sku = `${sku}-${idx + 1}`; usedSkus.add(sku.toLowerCase()); }
      const res = insertProduct.run(
        sku, p.name || 'Unnamed Product', slug, p.cat || 'power', p.catLabel || 'Industrial',
        Number(p.price) || 0, p.compareAtPrice ? Number(p.compareAtPrice) : null,
        Number(p.rating) || 4.8, Number(p.reviews) || 0, Math.max(0, Math.trunc(Number(p.stock) || 0)),
        p.badge || '', p.badgeClass || '', p.icon || 'drill', p.spec || '', p.description || '',
        p.featured ? 1 : 0, p.thumbnail || p.image || null, p.createdAt || nowIso(), p.updatedAt || nowIso()
      );
      const pid = Number(res.lastInsertRowid);
      const seenVariants = new Set();
      (p.variants || []).forEach((v, i) => {
        const code = String(v.id || v.sku || v.label || `v${i + 1}`).trim();
        if (seenVariants.has(code)) return;
        seenVariants.add(code);
        insertVariant.run(pid, code, String(v.label || v.id || `Option ${i + 1}`).trim(),
          Number(v.price) || 0, Math.max(0, Math.trunc(Number(v.stock) || 0)), v.sku || '', v.image || null, i);
      });
      (Array.isArray(p.gallery) ? p.gallery : (p.images || [])).forEach((url, i) => insertImage.run(pid, url, i));
      (p.specs || []).forEach((s, i) => {
        if (s && s.label != null && s.value != null) insertSpec.run(pid, String(s.label), String(s.value), i);
      });
    });
  })();
}

function importCategories(db, list) {
  const stmt = db.prepare(`INSERT INTO categories (name, slug, icon, description, count_text, thumbnail, sort_order, featured, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const used = new Set();
  db.transaction(() => {
    list.forEach((c, idx) => {
      stmt.run(c.name || 'Category', unique(c.slug ? slugify(c.slug) : slugify(c.name || `category-${idx}`), used),
        c.icon || '🔩', c.description || '', c.count || 'In Stock', c.thumbnail || null,
        Number(c.order) || idx + 1, c.featured === false ? 0 : 1, c.createdAt || nowIso());
    });
  })();
}

function importUsers(db, list) {
  const stmt = db.prepare('INSERT OR IGNORE INTO users (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)');
  let imported = 0, skippedDefault = 0;
  db.transaction(() => {
    list.forEach(u => {
      if (!u || !u.username || !u.passwordHash) return;
      // The old repo shipped a user whose password was the public default; never import that.
      if (isDefaultPasswordHash(u.passwordHash)) { skippedDefault++; return; }
      stmt.run(String(u.username), String(u.passwordHash), u.role || 'admin', u.createdAt || nowIso());
      imported++;
    });
  })();
  return { imported, skippedDefault };
}

function importOrders(db, list) {
  const insertOrder = db.prepare(`INSERT OR IGNORE INTO orders (order_number, customer_name, customer_email, customer_phone, customer_company,
    customer_address, subtotal, shipping, discount, total, status, payment_status, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insertItem = db.prepare(`INSERT INTO order_items (order_id, product_id, variant_code, name, sku, variant_label, price, qty, image)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  db.transaction(() => {
    list.forEach((o, idx) => {
      const c = o.customer || {};
      const res = insertOrder.run(o.orderNumber || `TT-LEGACY-${idx + 1}`, c.name || 'Unknown', c.email || '', c.phone || '',
        c.company || '', c.address || '', Number(o.subtotal) || 0, Number(o.shipping) || 0, Number(o.discount) || 0,
        Number(o.total) || 0, o.status || 'pending', o.paymentStatus || 'unpaid', o.notes || '',
        o.createdAt || nowIso(), o.updatedAt || nowIso());
      if (!Number(res.changes)) return;
      const oid = Number(res.lastInsertRowid);
      (o.items || []).forEach(it => insertItem.run(oid, it.id != null && Number.isFinite(Number(it.id)) ? Number(it.id) : null,
        it.variantId ? String(it.variantId) : null, it.name || 'Item', it.sku || '', it.variant || '',
        Number(it.price) || 0, Math.max(1, Math.trunc(Number(it.qty) || 1)), it.image || null));
    });
  })();
}

function importQuotes(db, list) {
  const stmt = db.prepare('INSERT INTO quotes (company, contact, message, created_at) VALUES (?, ?, ?, ?)');
  db.transaction(() => list.forEach(q => stmt.run(q.company || '', q.contact || '', q.message || '', q.createdAt || nowIso())))();
}

/** Fills an empty database from legacy JSON (if present) or built-in seed data. */
function seedIfEmpty(db, cfg, log = console) {
  const f = (name) => path.join(cfg.dataDir, name);
  const count = (t) => Number(db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get().c);

  if (count('products') === 0 && count('categories') === 0) {
    log.log('\n📦 Empty database — importing legacy JSON or seeding defaults…');
    const products = readJSON(f('products.json'), []);
    const categories = readJSON(f('categories.json'), []);
    if (Array.isArray(products) && products.length) { importProducts(db, products); log.log(`   ✓ Imported ${products.length} products`); }
    else { importProducts(db, SEED_PRODUCTS); log.log(`   ✓ Seeded ${SEED_PRODUCTS.length} default products`); }
    if (Array.isArray(categories) && categories.length) { importCategories(db, categories); log.log(`   ✓ Imported ${categories.length} categories`); }
    else { importCategories(db, SEED_CATEGORIES); log.log(`   ✓ Seeded ${SEED_CATEGORIES.length} default categories`); }

    const users = readJSON(f('users.json'), []);
    if (Array.isArray(users) && users.length) {
      const r = importUsers(db, users);
      if (r.imported) log.log(`   ✓ Imported ${r.imported} admin user(s)`);
      if (r.skippedDefault) log.log(`   ⚠ Skipped ${r.skippedDefault} user(s) that still used the old public default password`);
    }
    const orders = readJSON(f('orders.json'), []);
    if (Array.isArray(orders) && orders.length) { importOrders(db, orders); log.log(`   ✓ Imported ${orders.length} historical orders`); }
    const quotes = readJSON(f('quotes.json'), []);
    if (Array.isArray(quotes) && quotes.length) { importQuotes(db, quotes); log.log(`   ✓ Imported ${quotes.length} quote requests`); }
  }

  if (!db.prepare('SELECT 1 FROM settings WHERE id = 1').get()) {
    const legacy = readJSON(f('settings.json'), null);
    const obj = legacy && typeof legacy === 'object' && !Array.isArray(legacy) ? legacy : SEED_SETTINGS;
    db.prepare('INSERT INTO settings (id, json) VALUES (1, ?)').run(JSON.stringify(obj));
    log.log('   ✓ Site settings initialised');
  }
}

module.exports = { seedIfEmpty };
