'use strict';
const { SEED_SETTINGS } = require('../db/seedData');
const { badRequest } = require('../lib/errors');
const { cleanText, parseMoney, isEmail, safeHref } = require('../lib/validate');

const TEXT_FIELDS = {
  siteName: 120, tagline: 200, metaTitle: 200, metaDescription: 400, metaKeywords: 500,
  phone: 60, address: 300, announcement: 300, heroEyebrow: 200, heroSubtitle: 600,
  heroCtaPrimaryLabel: 80, heroCtaSecondaryLabel: 80
};
const LINK_FIELDS = ['ogImage', 'heroCtaPrimaryHref', 'heroCtaSecondaryHref'];
const SOCIAL_KEYS = ['facebook', 'instagram', 'linkedin', 'twitter', 'youtube'];

function getSettings(db) {
  const row = db.prepare('SELECT json FROM settings WHERE id = 1').get();
  let stored = {};
  if (row) { try { stored = JSON.parse(row.json) || {}; } catch { stored = {}; } }
  return { ...SEED_SETTINGS, ...stored, social: { ...SEED_SETTINGS.social, ...(stored.social || {}) } };
}

function writeSettings(db, obj) {
  db.prepare('INSERT INTO settings (id, json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json')
    .run(JSON.stringify(obj));
}

/** Validates the admin payload and returns ONLY known keys. Unknown keys are dropped, never stored. */
function sanitizeSettingsInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw badRequest('Settings must be an object');
  const out = {};

  for (const [key, max] of Object.entries(TEXT_FIELDS)) {
    if (input[key] !== undefined) out[key] = cleanText(input[key], { field: key, max });
  }
  for (const key of LINK_FIELDS) {
    if (input[key] !== undefined) out[key] = safeHref(input[key], key);
  }

  if (input.canonicalBase !== undefined) {
    const raw = cleanText(input.canonicalBase, { field: 'Canonical base URL', max: 200 });
    if (raw) {
      let u;
      try { u = new URL(raw); } catch { throw badRequest('Canonical base URL must be a full URL like https://example.com'); }
      if (!/^https?:$/.test(u.protocol)) throw badRequest('Canonical base URL must start with http:// or https://');
      out.canonicalBase = u.origin + (u.pathname === '/' ? '' : u.pathname.replace(/\/$/, ''));
    } else out.canonicalBase = '';
  }
  if (input.email !== undefined) {
    const email = cleanText(input.email, { field: 'Email', max: 254 });
    if (email && !isEmail(email)) throw badRequest('Email address is not valid');
    out.email = email;
  }
  if (input.freeShipThreshold !== undefined) out.freeShipThreshold = parseMoney(input.freeShipThreshold, 'Free shipping threshold');
  if (input.shippingFlat !== undefined) out.shippingFlat = parseMoney(input.shippingFlat, 'Flat shipping rate');
  if (input.currency !== undefined) {
    const c = cleanText(input.currency, { field: 'Currency', max: 3 }).toUpperCase();
    if (!/^[A-Z]{3}$/.test(c)) throw badRequest('Currency must be a 3-letter code such as USD or PKR');
    out.currency = c;
  }
  if (input.heroWords !== undefined) {
    const words = Array.isArray(input.heroWords) ? input.heroWords : String(input.heroWords).split(',');
    if (words.length > 12) throw badRequest('At most 12 hero words');
    out.heroWords = words.map(w => cleanText(w, { field: 'Hero word', max: 60 })).filter(Boolean);
  }
  if (input.social !== undefined) {
    if (!input.social || typeof input.social !== 'object') throw badRequest('social must be an object');
    out.social = {};
    for (const k of SOCIAL_KEYS) {
      if (input.social[k] === undefined) continue;
      const v = cleanText(input.social[k], { field: `${k} URL`, max: 300 });
      if (v && v !== '#' && !/^https?:\/\//i.test(v)) throw badRequest(`${k} URL must start with http:// or https://`);
      out.social[k] = v;
    }
  }
  return out;
}

function updateSettings(db, input) {
  const patch = sanitizeSettingsInput(input);
  const current = getSettings(db);
  const next = { ...current, ...patch, social: { ...current.social, ...(patch.social || {}) } };
  writeSettings(db, next);
  return next;
}

module.exports = { getSettings, writeSettings, updateSettings, sanitizeSettingsInput };
