'use strict';
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const KNOWN_WEAK = new Set([
  'tooltrek2026', 'tooltrek123', 'password', 'password123', 'admin123', 'admin1234',
  'qwerty123', 'letmein123', '1234567890', '0123456789', 'welcome123'
]);
const DEFAULT_PASSWORD = 'tooltrek2026'; // the old seeded password

/** Returns an error message, or null when the password is acceptable. */
function checkPasswordStrength(password, { username = '' } = {}) {
  if (typeof password !== 'string') return 'Password is required';
  if (password.length < 10) return 'Password must be at least 10 characters';
  if (Buffer.byteLength(password, 'utf8') > 72) return 'Password must be at most 72 bytes (bcrypt limit)';
  const lower = password.toLowerCase();
  if (KNOWN_WEAK.has(lower)) return 'That password is too common';
  if (username && lower.includes(String(username).toLowerCase()) && username.length >= 3) return 'Password must not contain your username';
  if (/^(.)\1+$/.test(password)) return 'Password must not be a single repeated character';
  return null;
}

function generatePassword() {
  return crypto.randomBytes(12).toString('base64url'); // 16 chars, ~96 bits
}

const hashPassword = (pw, cost) => bcrypt.hash(pw, cost);
const hashPasswordSync = (pw, cost) => bcrypt.hashSync(pw, cost);
const verifyPassword = (pw, hash) => bcrypt.compare(pw, hash);
const isDefaultPasswordHash = (hash) => { try { return bcrypt.compareSync(DEFAULT_PASSWORD, hash); } catch { return false; } };

let dummyHash = null;
/** Compared against when a username does not exist, so timing doesn't reveal valid usernames. */
function getDummyHash(cost) {
  if (!dummyHash) dummyHash = bcrypt.hashSync('not-a-real-password-' + crypto.randomBytes(8).toString('hex'), cost);
  return dummyHash;
}

module.exports = {
  checkPasswordStrength, generatePassword, hashPassword, hashPasswordSync,
  verifyPassword, isDefaultPasswordHash, getDummyHash
};
