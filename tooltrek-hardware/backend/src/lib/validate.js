'use strict';
/* Small dependency-free validators. Every function throws HttpError(400) with a
   human-readable message, which the admin UI shows as a toast. */
const { badRequest } = require('./errors');

// eslint-disable-next-line no-control-regex
const CTRL_ALL = /[\u0000-\u001F\u007F]/g;                              // single-line text
// eslint-disable-next-line no-control-regex
const CTRL_KEEP_NEWLINE = /[\u0000-\u0008\u000B-\u001F\u007F]/g;      // multi-line text keeps \t and \n

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;

function cleanText(value, { field = 'Value', max = 255, min = 0, required = false, multiline = false } = {}) {
  let s;
  if (value === undefined || value === null) s = '';
  else if (typeof value === 'string') s = value;
  else if (typeof value === 'number' || typeof value === 'boolean') s = String(value);
  else throw badRequest(`${field} must be text`);

  if (multiline) s = s.replace(/\r\n?/g, '\n').replace(CTRL_KEEP_NEWLINE, '').trim();
  else s = s.replace(/\s+/g, ' ').replace(CTRL_ALL, '').trim();
  if (required && !s) throw badRequest(`${field} is required`);
  if (s && s.length < min) throw badRequest(`${field} must be at least ${min} characters`);
  if (s.length > max) throw badRequest(`${field} is too long (max ${max} characters)`);
  return s;
}

function parseMoney(value, field = 'Amount', { max = 10_000_000, allowEmpty = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (allowEmpty) return null;
    throw badRequest(`${field} is required`);
  }
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(n)) throw badRequest(`${field} must be a number`);
  if (n < 0) throw badRequest(`${field} cannot be negative`);
  if (n > max) throw badRequest(`${field} is too large`);
  return Math.round(n * 100) / 100;
}

function parseInteger(value, field = 'Number', { min = 0, max = 1_000_000_000 } = {}) {
  const n = typeof value === 'number' ? value : Number(String(value ?? '').trim());
  if (!Number.isFinite(n) || !Number.isInteger(n)) throw badRequest(`${field} must be a whole number`);
  if (n < min) throw badRequest(`${field} must be at least ${min}`);
  if (n > max) throw badRequest(`${field} must be at most ${max}`);
  return n;
}

function parseNumberInRange(value, field, min, max) {
  const n = typeof value === 'number' ? value : Number(String(value ?? '').trim());
  if (!Number.isFinite(n) || n < min || n > max) throw badRequest(`${field} must be between ${min} and ${max}`);
  return n;
}

function parseBool(value, fallback = false) {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'boolean') return value;
  const s = String(value).trim().toLowerCase();
  if (['true', '1', 'on', 'yes'].includes(s)) return true;
  if (['false', '0', 'off', 'no', ''].includes(s)) return false;
  return fallback;
}

function isEmail(s) { return typeof s === 'string' && s.length <= 254 && EMAIL_RE.test(s); }

function slugify(input, fallbackPrefix = 'item') {
  const s = String(input ?? '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 80).replace(/-+$/g, '');
  return s || `${fallbackPrefix}-${Date.now().toString(36)}`;
}

/** Accepts a JSON string or an already-parsed value; throws a clear error on bad JSON. */
function parseJsonField(value, field, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); }
  catch { throw badRequest(`${field} is not valid JSON`); }
}

/** Links that may be rendered into href="". Blocks javascript:, data:, vbscript: etc. */
function safeHref(value, field = 'Link') {
  const s = cleanText(value, { field, max: 500 });
  if (!s) return '';
  if (/^(#|\/(?!\/)|\.\.?\/)/.test(s)) return s;                // #anchor, /path, ./rel
  if (/^(https?:\/\/|mailto:|tel:)/i.test(s)) return s;
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) throw badRequest(`${field} must be http(s), mailto, tel or a relative link`);
  return s;                                                      // relative like "products.html"
}

/** Image/asset URLs: site-relative or http(s) only. */
function safeImageUrl(value, field = 'Image') {
  const s = cleanText(value, { field, max: 500 });
  if (!s) return null;
  if (/^\/(?!\/)/.test(s) || /^https?:\/\//i.test(s)) return s;
  throw badRequest(`${field} must be an uploaded image or an http(s) link`);
}

function cents(amount) { return Math.round(Number(amount) * 100); }
function fromCents(c) { return Math.round(c) / 100; }

module.exports = {
  cleanText, parseMoney, parseInteger, parseNumberInRange, parseBool, isEmail,
  slugify, parseJsonField, safeHref, safeImageUrl, cents, fromCents
};
