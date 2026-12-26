'use strict';
/* ============================================================
   Central configuration. Everything comes from environment
   variables (optionally loaded from .env by server.js).
   loadConfig() is a pure function so tests can build a config
   without touching process.env.
   ============================================================ */
const path = require('path');
const crypto = require('crypto');

const KNOWN_BAD_SECRETS = new Set([
  'tooltrek-dev-secret-change-in-production', // the old hard-coded fallback, publicly visible in git history
  'changeme', 'secret', 'password'
]);

function toInt(v, fallback, { min = -Infinity, max = Infinity } = {}) {
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
function toBool(v, fallback = false) {
  if (v === undefined || v === null || v === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase());
}
function parseTrustProxy(v) {
  if (v === undefined || v === '' || v === 'false') return false;
  if (/^\d+$/.test(String(v))) return Number(v) || false;
  if (v === 'true') return 1; // "true" would trust every hop and defeats rate limiting
  return String(v); // e.g. "loopback" or a CIDR list
}

function loadConfig(env = process.env, overrides = {}) {
  const backendDir = path.resolve(__dirname, '..');
  const nodeEnv = env.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';
  const isTest = nodeEnv === 'test';
  const warnings = [];

  /* ---- JWT secret: never fall back to a known value ---- */
  let jwtSecret = env.JWT_SECRET || '';
  if (KNOWN_BAD_SECRETS.has(jwtSecret)) {
    throw new Error('JWT_SECRET is set to a publicly known value. Generate a new one (see .env.example).');
  }
  if (!jwtSecret || jwtSecret.length < 32) {
    if (isProd && !overrides.forScript) {
      throw new Error(
        'JWT_SECRET must be set to a random string of at least 32 characters when NODE_ENV=production.\n' +
        '  Generate one:  node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"'
      );
    }
    jwtSecret = crypto.randomBytes(48).toString('hex');
    if (!isTest) warnings.push('JWT_SECRET is not set (or too short): using a random secret for this run. Admin logins will reset on every restart.');
  }

  const dataDir = path.resolve(env.DATA_DIR || path.join(backendDir, 'data'));
  const frontendDir = path.resolve(env.FRONTEND_DIR || path.join(backendDir, '..', 'frontend'));
  const uploadDir = path.resolve(env.UPLOAD_DIR || path.join(frontendDir, 'uploads'));

  const corsOrigins = String(env.CORS_ORIGINS || '')
    .split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);

  const cspMode = ['enforce', 'report-only', 'off'].includes(env.CSP_MODE) ? env.CSP_MODE : 'enforce';

  return {
    nodeEnv, isProd, isTest,
    port: toInt(env.PORT, 3000, { min: 0, max: 65535 }),
    host: env.HOST || '0.0.0.0',
    trustProxy: parseTrustProxy(env.TRUST_PROXY),

    backendDir, dataDir, frontendDir, uploadDir,
    dbFile: path.join(dataDir, 'tooltrek.db'),
    backupDir: path.resolve(env.BACKUP_DIR || path.join(backendDir, 'backups')),
    backupKeep: toInt(env.BACKUP_KEEP, 14, { min: 1, max: 365 }),
    sqliteDriver: env.SQLITE_DRIVER || 'auto',

    jwtSecret,
    tokenExpiry: env.TOKEN_EXPIRY || '12h',
    bcryptCost: toInt(env.BCRYPT_COST, isTest ? 4 : 12, { min: 4, max: 15 }),
    adminUsername: (env.ADMIN_USERNAME || 'admin').trim(),
    adminPassword: env.ADMIN_PASSWORD || '',
    allowDefaultCredentials: toBool(env.ALLOW_DEFAULT_CREDENTIALS, false),

    corsOrigins,
    cspMode,
    currency: /^[A-Za-z]{3}$/.test(env.CURRENCY || '') ? env.CURRENCY.toUpperCase() : 'USD',

    maxUploadBytes: toInt(env.MAX_UPLOAD_MB, 5, { min: 1, max: 50 }) * 1024 * 1024,
    jsonLimit: env.JSON_LIMIT || '256kb',

    // Business rules
    limits: {
      maxOrderLines: 50,
      maxLineQty: 1000,
      defaultShippingFlat: 25,
      defaultFreeShipThreshold: 250
    },

    // Rate limits (requests per window)
    rateLimits: {
      login:     { windowMs: toInt(env.RL_LOGIN_WINDOW_MS, 15 * 60 * 1000), limit: toInt(env.RL_LOGIN_MAX, 10) },
      loginUser: { windowMs: toInt(env.RL_LOGIN_WINDOW_MS, 15 * 60 * 1000), limit: toInt(env.RL_LOGIN_USER_MAX, 15) },
      orders:    { windowMs: toInt(env.RL_ORDERS_WINDOW_MS, 15 * 60 * 1000), limit: toInt(env.RL_ORDERS_MAX, 20) },
      quotes:    { windowMs: toInt(env.RL_QUOTES_WINDOW_MS, 15 * 60 * 1000), limit: toInt(env.RL_QUOTES_MAX, 10) },
      api:       { windowMs: toInt(env.RL_API_WINDOW_MS, 60 * 1000), limit: toInt(env.RL_API_MAX, 600) }
    },

    logRequests: toBool(env.LOG_REQUESTS, !isTest),
    warnings
  };
}

module.exports = { loadConfig };
