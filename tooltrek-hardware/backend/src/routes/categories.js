'use strict';
const express = require('express');
const { badRequest, notFound, conflict } = require('../lib/errors');
const { cleanText, parseInteger, parseBool, slugify } = require('../lib/validate');
const { hydrateCategory, uniqueSlug } = require('../services/catalog');

module.exports = function categoryRoutes({ db, auth, uploads }) {
  const router = express.Router();
  const nowIso = () => new Date().toISOString();
  const getRow = (id) => db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  const idParam = (req) => parseInteger(req.params.id, 'Category id', { min: 1 });

  router.get('/', (req, res) => {
    res.json(db.prepare('SELECT * FROM categories ORDER BY sort_order, id').all().map(hydrateCategory));
  });

  router.post('/', auth.requireAuth, uploads.single('thumbnail'), (req, res) => {
    const b = req.body || {};
    const name = cleanText(b.name, { field: 'Name', max: 100, required: true });
    const explicit = cleanText(b.slug, { field: 'Slug', max: 80 });
    let slug;
    if (explicit) {
      slug = slugify(explicit);
      if (db.prepare('SELECT 1 FROM categories WHERE slug = ?').get(slug)) throw conflict(`A category with slug "${slug}" already exists`);
    } else slug = uniqueSlug(db, 'categories', slugify(name, 'category'));

    const thumb = req.file ? uploads.urlFor(req.file) : null;
    const order = b.order !== undefined && b.order !== ''
      ? parseInteger(b.order, 'Order', { min: 0, max: 100000 })
      : Number(db.prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM categories').get().n);

    const info = db.prepare(`INSERT INTO categories (name, slug, icon, description, count_text, thumbnail, sort_order, featured, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      name, slug, cleanText(b.icon, { field: 'Icon', max: 16 }) || '🔩',
      cleanText(b.description, { field: 'Description', max: 300 }),
      cleanText(b.count, { field: 'Count text', max: 60 }) || 'In Stock',
      thumb, order, parseBool(b.featured, true) ? 1 : 0, nowIso());
    res.status(201).json(hydrateCategory(getRow(Number(info.lastInsertRowid))));
  });

  router.put('/:id', auth.requireAuth, uploads.single('thumbnail'), (req, res) => {
    const id = idParam(req);
    const old = getRow(id);
    if (!old) throw notFound('Category not found');
    const b = req.body || {};

    const name = b.name !== undefined ? cleanText(b.name, { field: 'Name', max: 100, required: true }) : old.name;
    let slug = old.slug;
    if (b.slug !== undefined && cleanText(b.slug, { field: 'Slug', max: 80 })) slug = slugify(b.slug);
    if (slug !== old.slug && db.prepare('SELECT 1 FROM categories WHERE slug = ? AND id != ?').get(slug, id)) {
      throw conflict(`A category with slug "${slug}" already exists`);
    }

    let thumb = old.thumbnail || null;
    const oldThumbToDelete = [];
    if (req.file) { if (thumb) oldThumbToDelete.push(thumb); thumb = uploads.urlFor(req.file); }
    else if (parseBool(b.removeThumbnail, false) && thumb) { oldThumbToDelete.push(thumb); thumb = null; }

    db.transaction(() => {
      db.prepare(`UPDATE categories SET name = ?, slug = ?, icon = ?, description = ?, count_text = ?, sort_order = ?, featured = ?, thumbnail = ? WHERE id = ?`).run(
        name, slug,
        b.icon !== undefined ? (cleanText(b.icon, { field: 'Icon', max: 16 }) || '🔩') : old.icon,
        b.description !== undefined ? cleanText(b.description, { field: 'Description', max: 300 }) : old.description,
        b.count !== undefined ? (cleanText(b.count, { field: 'Count text', max: 60 }) || 'In Stock') : old.count_text,
        b.order !== undefined && b.order !== '' ? parseInteger(b.order, 'Order', { min: 0, max: 100000 }) : old.sort_order,
        b.featured !== undefined ? (parseBool(b.featured, !!old.featured) ? 1 : 0) : old.featured,
        thumb, id);
      // Products reference their category by slug + label, so keep them in sync.
      if (slug !== old.slug || name !== old.name) {
        db.prepare('UPDATE products SET category_slug = ?, category_label = ? WHERE category_slug = ?').run(slug, name, old.slug);
      }
    })();
    oldThumbToDelete.forEach(u => uploads.deleteUploadUrl(u));
    res.json(hydrateCategory(getRow(id)));
  });

  router.delete('/:id', auth.requireAuth, (req, res) => {
    const id = idParam(req);
    const cat = getRow(id);
    if (!cat) throw notFound('Category not found');
    const n = Number(db.prepare('SELECT COUNT(*) AS c FROM products WHERE category_slug = ?').get(cat.slug).c);
    if (n > 0) throw conflict(`Cannot delete: ${n} product${n === 1 ? '' : 's'} still use this category. Move or delete them first.`);
    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    uploads.deleteUploadUrl(cat.thumbnail);
    res.json({ success: true });
  });

  return router;
};
