'use strict';
const express = require('express');
const { asyncHandler, badRequest, unauthorized } = require('../lib/errors');
const { checkPasswordStrength, hashPassword, verifyPassword, getDummyHash } = require('../lib/passwords');

module.exports = function authRoutes({ db, cfg, auth, limiters }) {
  const router = express.Router();

  router.post('/login', limiters.login, limiters.loginUser, asyncHandler(async (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) throw badRequest('Username and password required');
    if (username.length > 100 || password.length > 200) throw unauthorized('Invalid credentials');

    const user = db.prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)').get(username.trim());
    // Always run one bcrypt comparison so response time doesn't reveal whether the username exists.
    const ok = await verifyPassword(password, user ? user.password_hash : getDummyHash(cfg.bcryptCost));
    if (!user || !ok) throw unauthorized('Invalid credentials');

    res.json({
      token: auth.signToken(user),
      user: { id: user.id, username: user.username, role: user.role || 'admin' }
    });
  }));

  router.get('/me', auth.requireAuth, (req, res) => res.json({ user: req.user }));

  router.post('/change-password', auth.requireAuth, asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword || !newPassword) {
      throw badRequest('Provide your current password and a new password');
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!user) throw unauthorized('Session expired — please log in again');
    if (!(await verifyPassword(currentPassword, user.password_hash))) throw badRequest('Current password is incorrect');
    if (newPassword === currentPassword) throw badRequest('New password must be different from the current one');
    const problem = checkPasswordStrength(newPassword, { username: user.username });
    if (problem) throw badRequest(problem);

    const hash = await hashPassword(newPassword, cfg.bcryptCost);
    // Bumping token_version signs out every other session that still holds an old token.
    db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?').run(hash, user.id);
    const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    res.json({ success: true, token: auth.signToken(fresh) });
  }));

  return router;
};
