'use strict';
const path = require('path');
const crypto = require('crypto');
const express = require('express');

const { securityHeaders, corsMiddleware, createLimiters } = require('./middleware/security');
const { createAuth } = require('./middleware/auth');
const { errorHandler, notFoundApi } = require('./middleware/errorHandler');
const { createUploads } = require('./lib/uploads');

const authRoutes = require('./routes/auth');
const settingsRoutes = require('./routes/settings');
const categoryRoutes = require('./routes/categories');
const productRoutes = require('./routes/products');
const orderRoutes = require('./routes/orders');
const quoteRoutes = require('./routes/quotes');
const seoRoutes = require('./routes/seo');

function createApp(cfg, db, log = console) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', cfg.trustProxy);

  const limiters = createLimiters(cfg);
  const auth = createAuth(cfg, db);
  const uploads = createUploads(cfg);
  const deps = { db, cfg, auth, uploads, limiters };

  /* ---- request id + access log ---- */
  app.use((req, res, next) => {
    req.id = crypto.randomBytes(4).toString('hex');
    res.setHeader('X-Request-Id', req.id);
    if (cfg.logRequests) {
      const t0 = Date.now();
      res.on('finish', () => {
        if (req.path.startsWith('/api') || req.path.startsWith('/product/')) {
          log.log(`${new Date().toISOString()} ${req.ip} ${req.method} ${req.originalUrl.split('?')[0]} ${res.statusCode} ${Date.now() - t0}ms`);
        }
      });
    }
    next();
  });

  app.use(securityHeaders(cfg));
  app.use(corsMiddleware(cfg));
  app.use(['/admin', '/admin.html'], (req, res, next) => { res.setHeader('X-Robots-Tag', 'noindex, nofollow'); next(); });

  /* ---- API ---- */
  const api = express.Router();
  api.use((req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  api.use(limiters.api);
  api.use(express.json({ limit: cfg.jsonLimit }));
  api.use(express.urlencoded({ extended: false, limit: cfg.jsonLimit }));

  api.get('/health', (req, res) => {
    try { db.prepare('SELECT 1').get(); res.json({ ok: true, service: 'TOOLTREK HARDWARE backend', db: 'sqlite', time: new Date().toISOString() }); }
    catch { res.status(503).json({ ok: false, error: 'Database unavailable' }); }
  });
  api.use('/auth', authRoutes(deps));
  api.use('/settings', settingsRoutes(deps));
  api.use('/categories', categoryRoutes(deps));
  api.use('/products', productRoutes(deps));
  api.use('/orders', orderRoutes(deps));
  api.use('/quotes', quoteRoutes(deps));
  api.use(notFoundApi);
  app.use('/api', api);

  /* ---- uploaded images: served as inert images only ---- */
  app.use('/uploads', express.static(cfg.uploadDir, {
    dotfiles: 'ignore', index: false, maxAge: cfg.isProd ? '7d' : 0,
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    }
  }));

  /* ---- SEO + server-rendered product pages, then the static storefront ---- */
  app.use(seoRoutes(deps));
  app.use(express.static(cfg.frontendDir, { dotfiles: 'ignore', index: 'index.html' }));

  app.use((req, res) => res.status(404).type('text/plain').send('Not found'));
  app.use(errorHandler(cfg, log));
  return app;
}

module.exports = { createApp };
