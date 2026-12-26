'use strict';
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

function securityHeaders(cfg) {
  const csp = cfg.cspMode === 'off' ? false : {
    useDefaults: false,
    reportOnly: cfg.cspMode === 'report-only',
    directives: {
      defaultSrc: ["'self'"],
      // The current storefront uses inline <script> blocks and onclick="" handlers.
      // Moving them into files would let you remove 'unsafe-inline' here.
      scriptSrc: ["'self'", "'unsafe-inline'"],
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'self'"]
    }
  };
  return helmet({
    contentSecurityPolicy: csp,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },   // product images are shared to WhatsApp/Facebook previews
    hsts: cfg.isProd ? { maxAge: 15552000, includeSubDomains: false } : false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    frameguard: { action: 'sameorigin' }
  });
}

/** No CORS headers at all unless CORS_ORIGINS is set (the storefront is same-origin). */
function corsMiddleware(cfg) {
  if (!cfg.corsOrigins.length) return (req, res, next) => next();
  return cors({
    origin: (origin, cb) => cb(null, !origin || cfg.corsOrigins.includes(origin)),
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600
  });
}

function createLimiters(cfg) {
  const make = (conf, message, extra = {}) => rateLimit({
    windowMs: conf.windowMs,
    limit: conf.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ error: message }),
    ...extra
  });
  const tooMany = 'Too many requests. Please wait a few minutes and try again.';
  return {
    api: make(cfg.rateLimits.api, 'Too many requests. Please slow down.'),
    // Only FAILED logins count toward the limits.
    login: make(cfg.rateLimits.login, 'Too many login attempts. Try again in 15 minutes.', { skipSuccessfulRequests: true }),
    loginUser: make(cfg.rateLimits.loginUser, 'Too many login attempts for this account. Try again in 15 minutes.', {
      skipSuccessfulRequests: true,
      keyGenerator: (req) => `user:${String((req.body && req.body.username) || '').toLowerCase().slice(0, 64)}`
    }),
    orders: make(cfg.rateLimits.orders, tooMany),
    quotes: make(cfg.rateLimits.quotes, tooMany)
  };
}

module.exports = { securityHeaders, corsMiddleware, createLimiters };
