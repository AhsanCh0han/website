'use strict';
const express = require('express');
const { parseInteger } = require('../lib/validate');
const { getSettings } = require('../services/settings');
const orders = require('../services/orders');

module.exports = function orderRoutes({ db, cfg, auth, limiters }) {
  const router = express.Router();
  const idParam = (req) => parseInteger(req.params.id, 'Order id', { min: 1 });

  // Public: customers place orders. Prices, stock and totals are computed on the server.
  router.post('/', limiters.orders, (req, res) => {
    const order = orders.createOrder(db, cfg, getSettings(db), req.body || {});
    res.status(201).json({ success: true, order });
  });

  router.get('/', auth.requireAuth, (req, res) => {
    const { status, limit, offset } = req.query;
    res.json(orders.listOrders(db, { status: typeof status === 'string' ? status : undefined, limit, offset }));
  });
  router.get('/:id', auth.requireAuth, (req, res) => res.json(orders.getOrder(db, idParam(req))));
  router.put('/:id', auth.requireAuth, (req, res) => res.json(orders.updateOrder(db, idParam(req), req.body)));
  router.delete('/:id', auth.requireAuth, (req, res) => { orders.deleteOrder(db, idParam(req)); res.json({ success: true }); });

  return router;
};
