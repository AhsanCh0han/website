'use strict';
const express = require('express');
const { notFound } = require('../lib/errors');
const { cleanText, parseInteger } = require('../lib/validate');

module.exports = function quoteRoutes({ db, auth, limiters }) {
  const router = express.Router();
  const hydrate = (r) => ({ id: r.id, company: r.company || '', contact: r.contact || '', message: r.message || '', createdAt: r.created_at });

  router.post('/', limiters.quotes, (req, res) => {
    const b = req.body || {};
    const company = cleanText(b.company, { field: 'Company', max: 200 });
    const contact = cleanText(b.contact, { field: 'Contact', max: 200, required: true });
    const message = cleanText(b.message, { field: 'Message', max: 3000, min: 3, required: true, multiline: true });
    const info = db.prepare('INSERT INTO quotes (company, contact, message, created_at) VALUES (?, ?, ?, ?)')
      .run(company, contact, message, new Date().toISOString());
    res.status(201).json({ success: true, quote: hydrate(db.prepare('SELECT * FROM quotes WHERE id = ?').get(Number(info.lastInsertRowid))) });
  });

  router.get('/', auth.requireAuth, (req, res) => {
    res.json(db.prepare('SELECT * FROM quotes ORDER BY id DESC LIMIT 5000').all().map(hydrate));
  });

  router.delete('/:id', auth.requireAuth, (req, res) => {
    const id = parseInteger(req.params.id, 'Quote id', { min: 1 });
    if (!db.prepare('SELECT 1 FROM quotes WHERE id = ?').get(id)) throw notFound('Quote not found');
    db.prepare('DELETE FROM quotes WHERE id = ?').run(id);
    res.json({ success: true });
  });

  return router;
};
