'use strict';
const express = require('express');
const { getSettings, updateSettings } = require('../services/settings');

module.exports = function settingsRoutes({ db, auth }) {
  const router = express.Router();
  router.get('/', (req, res) => res.json(getSettings(db)));
  router.put('/', auth.requireAuth, (req, res) => res.json(updateSettings(db, req.body)));
  return router;
};
