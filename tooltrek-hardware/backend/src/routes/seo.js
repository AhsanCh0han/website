'use strict';
const fs = require('fs');
const path = require('path');
const express = require('express');
const { escapeHtml, escapeXml, jsonForScript } = require('../lib/html');
const { getSettings } = require('../services/settings');
const { hydrateProduct, findProductRow } = require('../services/catalog');

module.exports = function seoRoutes({ db, cfg }) {
  const router = express.Router();
  const baseUrl = (s) => String(s.canonicalBase || `http://localhost:${cfg.port}`).replace(/\/+$/, '');

  /* Template cache: re-read only when product.html changes on disk. */
  let tpl = { mtime: 0, html: null };
  function template() {
    const file = path.join(cfg.frontendDir, 'product.html');
    let st;
    try { st = fs.statSync(file); } catch { return null; }
    if (!tpl.html || st.mtimeMs !== tpl.mtime) tpl = { mtime: st.mtimeMs, html: fs.readFileSync(file, 'utf8') };
    return tpl.html;
  }

  router.get('/robots.txt', (req, res) => {
    const base = baseUrl(getSettings(db));
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /admin.html\nDisallow: /api/\n\nSitemap: ${base}/sitemap.xml\n`
    );
  });

  router.get('/sitemap.xml', (req, res) => {
    const base = baseUrl(getSettings(db));
    const today = new Date().toISOString().slice(0, 10);
    const url = (loc, lastmod, prio) =>
      `<url><loc>${escapeXml(loc)}</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq><priority>${prio}</priority></url>`;
    const urls = ['', 'products.html', 'about.html', 'contact.html'].map(p => url(`${base}/${p}`, today, p === '' ? '1.0' : '0.8'));
    db.prepare('SELECT slug FROM categories ORDER BY sort_order').all()
      .forEach(c => urls.push(url(`${base}/products.html?cat=${encodeURIComponent(c.slug)}`, today, '0.7')));
    db.prepare('SELECT id, sku, updated_at FROM products ORDER BY id').all()
      .forEach(p => urls.push(url(`${base}/product/${encodeURIComponent(p.sku || p.id)}`, String(p.updated_at || today).slice(0, 10), '0.6')));
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`);
  });

  /* Server-rendered product page for SEO. Every dynamic value is encoded for the place it lands. */
  router.get('/product/:key', (req, res) => {
    const row = findProductRow(db, req.params.key);
    if (!row) return res.status(404).type('text/plain').send('Product not found');
    const html0 = template();
    if (!html0) return res.status(404).type('text/plain').send('Product page not found');

    const p = hydrateProduct(db, row);
    const s = getSettings(db);
    const base = baseUrl(s);
    const siteName = s.siteName || 'TOOLTREK HARDWARE';
    const title = `${p.name} — ${siteName}`;
    const desc = (p.description || `Buy ${p.name} online at ${siteName}.`).replace(/\s+/g, ' ').trim().slice(0, 300);
    const rawImg = p.thumbnail || '/assets/logo-badge.svg';
    const img = /^https?:\/\//i.test(rawImg) ? rawImg : `${base}${rawImg}`;
    const url = `${base}/product/${encodeURIComponent(p.sku || p.id)}`;
    const currency = s.currency || cfg.currency;

    const inStock = p.variants.length ? p.variants.some(v => Number(v.stock) > 0) : Number(p.stock) > 0;
    const availability = `https://schema.org/${inStock ? 'InStock' : 'OutOfStock'}`;
    const prices = p.variants.length ? p.variants.map(v => Number(v.price) || 0) : [];
    const offers = prices.length
      ? { '@type': 'AggregateOffer', priceCurrency: currency, lowPrice: Math.min(...prices), highPrice: Math.max(...prices), offerCount: prices.length, availability }
      : { '@type': 'Offer', priceCurrency: currency, price: Number(p.price) || 0, availability, url };
    const ld = {
      '@context': 'https://schema.org', '@type': 'Product', name: p.name, sku: p.sku || '', description: p.description || '',
      image: [img], brand: { '@type': 'Brand', name: siteName },
      aggregateRating: { '@type': 'AggregateRating', ratingValue: Number(p.rating) || 4.8, reviewCount: Math.max(1, Number(p.reviews) || 1) },
      offers
    };

    // Replacement *functions* are used on purpose: with a string, "$&" or "$1" in a product name would be interpreted.
    const e = escapeHtml;
    let html = html0;
    html = html.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${e(title)}</title>`);
    html = html.replace(/<meta name="description" content="[^"]*"\s*\/?>/, () => `<meta name="description" content="${e(desc.slice(0, 160))}" />`);
    html = html.replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, () => `<link rel="canonical" href="${e(url)}" />`);
    html = html.replace(/<meta property="og:title" content="[^"]*"\s*\/?>/, () => `<meta property="og:title" content="${e(title)}" />`);
    html = html.replace(/<meta property="og:description" content="[^"]*"\s*\/?>/, () => `<meta property="og:description" content="${e(desc.slice(0, 200))}" />`);
    html = html.replace(/<meta property="og:url" content="[^"]*"\s*\/?>/, () => `<meta property="og:url" content="${e(url)}" />`);
    html = html.replace(/<meta property="og:image" content="[^"]*"\s*\/?>/, () => `<meta property="og:image" content="${e(img)}" />`);
    html = html.replace('<!-- PRODUCT_JSONLD -->', () => `<script id="pdpJsonLd" type="application/ld+json">${jsonForScript(ld)}</script>`);
    res.type('html').send(html);
  });

  return router;
};
