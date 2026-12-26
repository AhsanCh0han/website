'use strict';
const jwt = require('jsonwebtoken');
const { unauthorized, forbidden } = require('../lib/errors');

const ISSUER = 'tooltrek-hardware';

function createAuth(cfg, db) {
  function signToken(user) {
    return jwt.sign(
      { sub: user.id, username: user.username, role: user.role || 'admin', tv: user.token_version || 0 },
      cfg.jwtSecret,
      { algorithm: 'HS256', expiresIn: cfg.tokenExpiry, issuer: ISSUER }
    );
  }

  /** Verifies the token AND re-checks the user in the database, so deleted users and
      sessions from before a password change stop working immediately. */
  function requireAuth(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) return next(unauthorized('Unauthorized'));

    let payload;
    try { payload = jwt.verify(token, cfg.jwtSecret, { algorithms: ['HS256'], issuer: ISSUER }); }
    catch { return next(unauthorized('Invalid or expired token')); }

    const user = db.prepare('SELECT id, username, role, token_version FROM users WHERE id = ?').get(payload.sub);
    if (!user || (user.token_version || 0) !== (payload.tv || 0)) return next(unauthorized('Session expired — please log in again'));
    if ((user.role || 'admin') !== 'admin') return next(forbidden('Admin access required'));

    req.user = { id: user.id, username: user.username, role: user.role || 'admin' };
    next();
  }

  return { signToken, requireAuth };
}

module.exports = { createAuth };
