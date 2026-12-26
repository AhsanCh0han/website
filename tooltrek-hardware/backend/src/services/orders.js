'use strict';
/* Order business rules. The server is the single source of truth for prices, stock,
   shipping and totals — nothing money-related is ever taken from the browser. */
const { badRequest, notFound, conflict } = require('../lib/errors');
const { cleanText, parseInteger, isEmail, cents, fromCents } = require('../lib/validate');

const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
const PAYMENT_STATUSES = ['unpaid', 'paid', 'refunded'];
const RESTOCK_ON_DELETE = ['pending', 'confirmed', 'processing'];

const nowIso = () => new Date().toISOString();

/* ---------- reading ---------- */
function hydrateOrders(db, rows) {
  if (!rows.length) return [];
  const itemsBy = new Map();
  for (let i = 0; i < rows.length; i += 400) {
    const ids = rows.slice(i, i + 400).map(r => r.id);
    const ph = ids.map(() => '?').join(',');
    for (const it of db.prepare(`SELECT * FROM order_items WHERE order_id IN (${ph}) ORDER BY id`).all(...ids)) {
      if (!itemsBy.has(it.order_id)) itemsBy.set(it.order_id, []);
      itemsBy.get(it.order_id).push(it);
    }
  }
  return rows.map(row => ({
    id: row.id,
    orderNumber: row.order_number,
    customer: {
      name: row.customer_name, email: row.customer_email, phone: row.customer_phone || '',
      company: row.customer_company || '', address: row.customer_address || ''
    },
    items: (itemsBy.get(row.id) || []).map(it => ({
      id: it.product_id, variantId: it.variant_code, name: it.name, sku: it.sku || '',
      variant: it.variant_label || '', price: it.price, qty: it.qty, image: it.image || null
    })),
    subtotal: row.subtotal, shipping: row.shipping, discount: row.discount, total: row.total,
    status: row.status, paymentStatus: row.payment_status, notes: row.notes || '',
    requiresReview: !!row.requires_review,
    createdAt: row.created_at, updatedAt: row.updated_at
  }));
}
const hydrateOrder = (db, row) => (row ? hydrateOrders(db, [row])[0] : null);

function listOrders(db, { status, limit = 1000, offset = 0 } = {}) {
  let rows;
  const lim = Math.min(5000, Math.max(1, Number(limit) || 1000));
  const off = Math.max(0, Number(offset) || 0);
  if (status) {
    if (!ORDER_STATUSES.includes(status)) throw badRequest('Unknown order status');
    rows = db.prepare('SELECT * FROM orders WHERE status = ? ORDER BY id DESC LIMIT ? OFFSET ?').all(status, lim, off);
  } else {
    rows = db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT ? OFFSET ?').all(lim, off);
  }
  return hydrateOrders(db, rows);
}

function getOrder(db, id) {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!row) throw notFound('Order not found');
  return hydrateOrder(db, row);
}

/* ---------- stock ---------- */
function deductLine(db, line) {
  const { product_id: pid, variant_code: vcode, qty, name } = line;
  const res = vcode
    ? db.prepare('UPDATE product_variants SET stock = stock - ? WHERE product_id = ? AND variant_code = ? AND stock >= ?').run(qty, pid, vcode, qty)
    : db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?').run(qty, pid, qty);
  if (Number(res.changes) === 0) {
    const row = vcode
      ? db.prepare('SELECT stock FROM product_variants WHERE product_id = ? AND variant_code = ?').get(pid, vcode)
      : db.prepare('SELECT stock FROM products WHERE id = ?').get(pid);
    if (!row) throw badRequest(`"${name}" is no longer available`);
    throw conflict(row.stock > 0 ? `Only ${row.stock} of "${name}" left in stock` : `"${name}" is out of stock`);
  }
}
function restockLine(db, line) {
  const { product_id: pid, variant_code: vcode, qty } = line;
  if (vcode) db.prepare('UPDATE product_variants SET stock = stock + ? WHERE product_id = ? AND variant_code = ?').run(qty, pid, vcode);
  else db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(qty, pid);
}
function stockLines(db, orderId) {
  return db.prepare('SELECT product_id, variant_code, qty, name FROM order_items WHERE order_id = ? AND product_id IS NOT NULL').all(orderId);
}

/* ---------- creating ---------- */
function parseCustomer(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const email = cleanText(c.email, { field: 'Email', max: 254, required: true });
  if (!isEmail(email)) throw badRequest('Please enter a valid email address');
  return {
    name: cleanText(c.name, { field: 'Name', max: 120, min: 2, required: true }),
    email,
    phone: cleanText(c.phone, { field: 'Phone', max: 40 }),
    company: cleanText(c.company, { field: 'Company', max: 120 }),
    address: cleanText(c.address, { field: 'Address', max: 500 })
  };
}

function nextOrderNumber(db) {
  const prefix = `TT-${new Date().getFullYear()}-`;
  const row = db.prepare('SELECT order_number FROM orders WHERE order_number LIKE ? ORDER BY order_number DESC LIMIT 1').get(prefix + '%');
  let next = 1;
  if (row) { const n = parseInt(row.order_number.slice(prefix.length), 10); if (Number.isFinite(n)) next = n + 1; }
  return prefix + String(next).padStart(4, '0');
}

/** Turns the browser's cart into trusted lines: real product, real variant, real price. */
function resolveLines(db, cfg, rawItems) {
  const merged = new Map();
  let customCount = 0;

  rawItems.forEach((it, idx) => {
    if (!it || typeof it !== 'object') throw badRequest(`Item ${idx + 1} is invalid`);
    const qty = parseInteger(it.qty, 'Quantity', { min: 1, max: cfg.limits.maxLineQty });
    const id = it.id;

    if (typeof id === 'string' && /^custom-[A-Za-z0-9_-]{1,40}$/.test(id)) {
      // "Custom build" from the configurator: the browser sets its price, so we do NOT trust it.
      // The line is recorded at 0 and the order is flagged for staff to price.
      customCount++;
      merged.set(`custom::${idx}`, {
        custom: true, qty,
        name: cleanText(it.name, { field: 'Item name', max: 160 }) || 'Custom build'
      });
      return;
    }
    if (!(typeof id === 'number' || (typeof id === 'string' && /^\d{1,12}$/.test(id)))) throw badRequest(`Item ${idx + 1} is invalid`);

    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(id));
    if (!product) throw badRequest('One of the products in your cart is no longer available. Please refresh and try again.');
    const variants = db.prepare('SELECT * FROM product_variants WHERE product_id = ? ORDER BY sort_order, rowid').all(product.id);

    let variant = null;
    if (variants.length) {
      if (it.variantId === undefined || it.variantId === null || it.variantId === '') throw badRequest(`Please choose an option for "${product.name}"`);
      variant = variants.find(v => v.variant_code === String(it.variantId));
      if (!variant) throw badRequest(`That option of "${product.name}" is no longer available. Please refresh and try again.`);
    } else if (it.variantId) {
      throw badRequest(`That option of "${product.name}" is no longer available. Please refresh and try again.`);
    }

    const priceCents = cents(variant ? variant.price : product.price);
    if (priceCents <= 0) throw badRequest(`"${product.name}" has no online price — please request a quote`);

    const key = `${product.id}::${variant ? variant.variant_code : ''}`;
    const existing = merged.get(key);
    if (existing) { existing.qty += qty; if (existing.qty > cfg.limits.maxLineQty) throw badRequest(`Quantity of "${product.name}" is too large`); return; }
    merged.set(key, { custom: false, product, variant, qty, priceCents });
  });

  return { lines: [...merged.values()], customCount };
}

function createOrder(db, cfg, settings, body) {
  const customer = parseCustomer(body.customer);
  const customerNotes = cleanText(body.notes, { field: 'Notes', max: 1000, multiline: true });
  if (!Array.isArray(body.items) || !body.items.length) throw badRequest('Order has no items');
  if (body.items.length > cfg.limits.maxOrderLines) throw badRequest(`Too many line items (max ${cfg.limits.maxOrderLines})`);

  const run = db.transaction(() => {
    const { lines, customCount } = resolveLines(db, cfg, body.items);

    const subtotalC = lines.reduce((s, l) => s + (l.custom ? 0 : l.priceCents * l.qty), 0);
    const thresholdC = cents(Number.isFinite(Number(settings.freeShipThreshold)) ? Number(settings.freeShipThreshold) : cfg.limits.defaultFreeShipThreshold);
    const flatC = cents(Number.isFinite(Number(settings.shippingFlat)) ? Number(settings.shippingFlat) : cfg.limits.defaultShippingFlat);
    const shippingC = subtotalC === 0 || subtotalC >= thresholdC ? 0 : flatC;
    const totalC = subtotalC + shippingC;
    // Discounts are not accepted from the browser. Add a coupon feature here later, validated on the server.

    const created = nowIso();
    const notes = (customCount ? '[CUSTOM BUILD — price to be confirmed by sales] ' : '') + customerNotes;
    const info = db.prepare(`
      INSERT INTO orders (order_number, customer_name, customer_email, customer_phone, customer_company, customer_address,
        subtotal, shipping, discount, total, status, payment_status, notes, created_at, updated_at, stock_deducted, requires_review)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'pending', 'unpaid', ?, ?, ?, 1, ?)`
    ).run(nextOrderNumber(db), customer.name, customer.email, customer.phone, customer.company, customer.address,
      fromCents(subtotalC), fromCents(shippingC), fromCents(totalC), notes, created, created, customCount ? 1 : 0);
    const orderId = Number(info.lastInsertRowid);

    const insertItem = db.prepare(`INSERT INTO order_items (order_id, product_id, variant_code, name, sku, variant_label, price, qty, image)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const l of lines) {
      if (l.custom) {
        insertItem.run(orderId, null, null, l.name, '', 'Custom Build', 0, l.qty, null);
      } else {
        const { product: p, variant: v } = l;
        insertItem.run(orderId, p.id, v ? v.variant_code : null, v ? `${p.name} — ${v.label}` : p.name,
          (v && v.sku) || p.sku || '', v ? v.label : '', fromCents(l.priceCents), l.qty, (v && v.image) || p.thumbnail || null);
      }
    }
    // Atomic "stock >= qty" check; any shortage throws and the whole order rolls back.
    stockLines(db, orderId).forEach(line => deductLine(db, line));
    return orderId;
  });

  const orderId = run();
  return getOrder(db, orderId);
}

/* ---------- updating ---------- */
function updateOrder(db, id, body) {
  const old = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!old) throw notFound('Order not found');
  const b = body || {};

  let status = old.status, payment = old.payment_status, notes = old.notes;
  if (b.status !== undefined) {
    if (!ORDER_STATUSES.includes(b.status)) throw badRequest(`Status must be one of: ${ORDER_STATUSES.join(', ')}`);
    status = b.status;
  }
  if (b.paymentStatus !== undefined) {
    if (!PAYMENT_STATUSES.includes(b.paymentStatus)) throw badRequest(`Payment status must be one of: ${PAYMENT_STATUSES.join(', ')}`);
    payment = b.paymentStatus;
  }
  if (b.notes !== undefined) notes = cleanText(b.notes, { field: 'Notes', max: 2000, multiline: true });

  db.transaction(() => {
    let deducted = old.stock_deducted;
    if (status === 'cancelled' && old.status !== 'cancelled' && deducted) {
      stockLines(db, id).forEach(l => restockLine(db, l));
      deducted = 0;
    } else if (old.status === 'cancelled' && status !== 'cancelled' && !deducted) {
      stockLines(db, id).forEach(l => deductLine(db, l));   // 409 if the stock is gone in the meantime
      deducted = 1;
    }
    db.prepare('UPDATE orders SET status = ?, payment_status = ?, notes = ?, stock_deducted = ?, updated_at = ? WHERE id = ?')
      .run(status, payment, notes, deducted, nowIso(), id);
  })();
  return getOrder(db, id);
}

function deleteOrder(db, id) {
  const old = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!old) throw notFound('Order not found');
  db.transaction(() => {
    if (old.stock_deducted && RESTOCK_ON_DELETE.includes(old.status)) stockLines(db, id).forEach(l => restockLine(db, l));
    db.prepare('DELETE FROM orders WHERE id = ?').run(id);
  })();
}

module.exports = { listOrders, getOrder, createOrder, updateOrder, deleteOrder, ORDER_STATUSES, PAYMENT_STATUSES };
