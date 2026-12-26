'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const { startTestApp, formWith, PNG, ADMIN_PASSWORD, FRONTEND } = require('./helpers');

const customer = { name: 'Test Buyer', email: 'buyer@example.com', phone: '0300', company: 'ACME', address: 'Lahore' };
const order = (items, extra = {}) => ({ customer, items, ...extra });

describe('public catalogue + health', () => {
  let t;
  before(async () => { t = await startTestApp(); });
  after(() => t.close());

  it('health works and does not leak business stats', async () => {
    const r = await t.call('GET', '/api/health');
    assert.equal(r.status, 200);
    assert.equal(r.body.ok, true);
    assert.equal(r.body.stats, undefined);
  });
  it('lists seeded products and categories', async () => {
    const p = await t.call('GET', '/api/products');
    assert.equal(p.status, 200);
    assert.ok(p.body.length >= 9);
    assert.ok(Array.isArray(p.body[0].variants) && Array.isArray(p.body[0].gallery) && Array.isArray(p.body[0].specs));
    const c = await t.call('GET', '/api/categories');
    assert.equal(c.body.length, 7);
  });
  it('finds a product by id and by SKU, 404 otherwise', async () => {
    assert.equal((await t.call('GET', '/api/products/1')).status, 200);
    assert.equal((await t.call('GET', '/api/products/tt-pc8')).body.sku, 'TT-PC8');
    assert.equal((await t.call('GET', '/api/products/nope')).status, 404);
  });
  it('supports filtering by category and search', async () => {
    const r = await t.call('GET', '/api/products?cat=pneumatics');
    assert.ok(r.body.length >= 3 && r.body.every(p => p.cat === 'pneumatics'));
    const s = await t.call('GET', '/api/products?q=hammer');
    assert.equal(s.body.length, 1);
  });
  it('unknown API routes return JSON 404', async () => {
    const r = await t.call('GET', '/api/zzz');
    assert.equal(r.status, 404);
    assert.ok(r.body.error);
  });
  it('serves the storefront and robots/sitemap', async () => {
    assert.equal((await t.call('GET', '/')).status, 200);
    assert.match((await t.call('GET', '/robots.txt')).text, /Sitemap:/);
    const sm = await t.call('GET', '/sitemap.xml');
    assert.match(sm.text, /<urlset/);
    assert.match(sm.text, /\/product\/TT-PC8/);
  });
  it('does not expose server files or data', async () => {
    for (const p of ['/backend/data/tooltrek.db', '/../backend/server.js', '/.env', '/%2e%2e/backend/server.js']) {
      const res = await fetch(t.base + p, { redirect: 'manual' });
      assert.ok([400, 403, 404].includes(res.status), `${p} -> ${res.status}`);
    }
  });
});

describe('security headers, CORS', () => {
  let t;
  before(async () => { t = await startTestApp(); });
  after(() => t.close());

  it('sets security headers and hides x-powered-by', async () => {
    const r = await t.call('GET', '/api/settings');
    assert.ok(r.headers.get('content-security-policy').includes("object-src 'none'"));
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('x-powered-by'), null);
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });
  it('sends no CORS headers to foreign origins by default', async () => {
    const r = await t.call('GET', '/api/settings', { headers: { Origin: 'https://evil.example' } });
    assert.equal(r.headers.get('access-control-allow-origin'), null);
  });
  it('allows only configured CORS origins', async () => {
    const t2 = await startTestApp({ CORS_ORIGINS: 'https://shop.example' });
    try {
      const ok = await t2.call('GET', '/api/settings', { headers: { Origin: 'https://shop.example' } });
      const bad = await t2.call('GET', '/api/settings', { headers: { Origin: 'https://evil.example' } });
      assert.equal(ok.headers.get('access-control-allow-origin'), 'https://shop.example');
      assert.equal(bad.headers.get('access-control-allow-origin'), null);
    } finally { await t2.close(); }
  });
});

describe('authentication', () => {
  let t;
  before(async () => { t = await startTestApp(); });
  after(() => t.close());

  it('logs in with the configured admin password', async () => {
    const r = await t.call('POST', '/api/auth/login', { json: { username: 'admin', password: ADMIN_PASSWORD } });
    assert.equal(r.status, 200);
    assert.ok(r.body.token);
    assert.equal(r.body.user.username, 'admin');
  });
  it('rejects the old public default password', async () => {
    assert.equal(await t.login('admin', 'tooltrek2026'), null);
  });
  it('rejects wrong password, unknown user and malformed input', async () => {
    assert.equal((await t.call('POST', '/api/auth/login', { json: { username: 'admin', password: 'nope' } })).status, 401);
    assert.equal((await t.call('POST', '/api/auth/login', { json: { username: 'ghost', password: 'nope' } })).status, 401);
    assert.equal((await t.call('POST', '/api/auth/login', { json: { username: { $ne: 1 }, password: 'x' } })).status, 400);
    assert.equal((await t.call('POST', '/api/auth/login', { json: {} })).status, 400);
  });
  it('protected routes need a valid token', async () => {
    for (const [m, u] of [['GET', '/api/orders'], ['POST', '/api/products'], ['PUT', '/api/settings'], ['GET', '/api/quotes'], ['DELETE', '/api/categories/1']]) {
      assert.equal((await t.call(m, u)).status, 401, `${m} ${u}`);
    }
    assert.equal((await t.call('GET', '/api/orders', { token: 'garbage' })).status, 401);
  });
  it('rejects tokens forged with the OLD hard-coded secret', async () => {
    const forged = jwt.sign({ sub: 1, username: 'admin', role: 'admin' }, 'tooltrek-dev-secret-change-in-production');
    assert.equal((await t.call('GET', '/api/orders', { token: forged })).status, 401);
  });
  it('rejects tokens signed with alg "none" and tokens for deleted users', async () => {
    const none = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url') + '.' +
      Buffer.from(JSON.stringify({ sub: 1, role: 'admin' })).toString('base64url') + '.';
    assert.equal((await t.call('GET', '/api/orders', { token: none })).status, 401);
    const ghost = jwt.sign({ sub: 9999, username: 'x', role: 'admin', tv: 0 }, t.cfg.jwtSecret, { issuer: 'tooltrek-hardware' });
    assert.equal((await t.call('GET', '/api/orders', { token: ghost })).status, 401);
  });
  it('password change enforces policy and signs out old sessions', async () => {
    const old = await t.login();
    const weak = await t.call('POST', '/api/auth/change-password', { token: old, json: { currentPassword: ADMIN_PASSWORD, newPassword: 'short' } });
    assert.equal(weak.status, 400);
    const common = await t.call('POST', '/api/auth/change-password', { token: old, json: { currentPassword: ADMIN_PASSWORD, newPassword: 'tooltrek2026' } });
    assert.equal(common.status, 400);
    const wrong = await t.call('POST', '/api/auth/change-password', { token: old, json: { currentPassword: 'wrong-password', newPassword: 'A-brand-new-pass-1' } });
    assert.equal(wrong.status, 400);

    const ok = await t.call('POST', '/api/auth/change-password', { token: old, json: { currentPassword: ADMIN_PASSWORD, newPassword: 'A-brand-new-pass-1' } });
    assert.equal(ok.status, 200);
    assert.equal((await t.call('GET', '/api/orders', { token: old })).status, 401, 'old token must be revoked');
    assert.equal((await t.call('GET', '/api/orders', { token: ok.body.token })).status, 200, 'returned token works');
    assert.equal(await t.login('admin', ADMIN_PASSWORD), null);
    assert.ok(await t.login('admin', 'A-brand-new-pass-1'));
  });
});

describe('login rate limiting', () => {
  it('blocks brute force after repeated failures', async () => {
    const t = await startTestApp({ RL_LOGIN_MAX: '5', RL_LOGIN_USER_MAX: '1000' });
    try {
      const codes = [];
      for (let i = 0; i < 8; i++) codes.push((await t.call('POST', '/api/auth/login', { json: { username: 'admin', password: 'bad' + i } })).status);
      assert.deepEqual(codes.slice(0, 5), [401, 401, 401, 401, 401]);
      assert.ok(codes.slice(5).every(c => c === 429), codes.join(','));
      assert.equal((await t.call('POST', '/api/auth/login', { json: { username: 'admin', password: ADMIN_PASSWORD } })).status, 429);
    } finally { await t.close(); }
  });
  it('limits attempts per username across IPs', async () => {
    const t = await startTestApp({ RL_LOGIN_MAX: '1000', RL_LOGIN_USER_MAX: '3' });
    try {
      const codes = [];
      for (let i = 0; i < 5; i++) codes.push((await t.call('POST', '/api/auth/login', { json: { username: 'Admin', password: 'bad' + i } })).status);
      assert.deepEqual(codes, [401, 401, 401, 429, 429]);
    } finally { await t.close(); }
  });
  it('successful logins are not counted', async () => {
    const t = await startTestApp({ RL_LOGIN_MAX: '2' });
    try {
      for (let i = 0; i < 6; i++) assert.equal((await t.call('POST', '/api/auth/login', { json: { username: 'admin', password: ADMIN_PASSWORD } })).status, 200);
    } finally { await t.close(); }
  });
});

describe('orders: server-side pricing, stock and totals', () => {
  let t, token;
  before(async () => { t = await startTestApp(); token = await t.login(); });
  after(() => t.close());
  const stockOf = (id) => t.db.prepare('SELECT stock FROM products WHERE id = ?').get(id).stock;
  const vStock = (pid, code) => t.db.prepare('SELECT stock FROM product_variants WHERE product_id = ? AND variant_code = ?').get(pid, code).stock;

  it('ignores client prices and names (price tampering)', async () => {
    const r = await t.call('POST', '/api/orders', { json: order([{ id: 1, qty: 1, price: 0.01, name: 'Hacked' }]) });
    assert.equal(r.status, 201);
    const o = r.body.order;
    assert.equal(o.items[0].price, 189.99);
    assert.equal(o.items[0].name, 'TrekDrive 20V Brushless Hammer Drill');
    assert.equal(o.subtotal, 189.99);
    assert.equal(o.shipping, 25);
    assert.equal(o.total, 214.99);
    assert.equal(o.status, 'pending');
  });
  it('ignores a client-supplied discount (negative, huge or any)', async () => {
    for (const d of [-5000, 5000, 100, '50%']) {
      const r = await t.call('POST', '/api/orders', { json: order([{ id: 4, qty: 1 }], { discount: d, total: 1, shipping: 0 }) });
      assert.equal(r.body.order.discount, 0);
      assert.equal(r.body.order.total, 49.99);
    }
  });
  it('applies free shipping from the server threshold', async () => {
    const r = await t.call('POST', '/api/orders', { json: order([{ id: 5, qty: 2 }]) });
    assert.equal(r.body.order.subtotal, 490);
    assert.equal(r.body.order.shipping, 0);
    assert.equal(r.body.order.total, 490);
  });
  it('prices variants from the database and deducts variant stock', async () => {
    const before = vStock(7, 'PC8-02');
    const r = await t.call('POST', '/api/orders', { json: order([{ id: 7, variantId: 'PC8-02', qty: 3, price: 1 }]) });
    assert.equal(r.status, 201);
    assert.equal(r.body.order.items[0].price, 47);
    assert.equal(r.body.order.items[0].variant, 'PC 8-02 — 1/4" BSPT');
    assert.equal(vStock(7, 'PC8-02'), before - 3);
  });
  it('requires a valid option for variant products', async () => {
    assert.equal((await t.call('POST', '/api/orders', { json: order([{ id: 7, qty: 1 }]) })).status, 400);
    assert.equal((await t.call('POST', '/api/orders', { json: order([{ id: 7, variantId: 'NOPE', qty: 1 }]) })).status, 400);
    assert.equal((await t.call('POST', '/api/orders', { json: order([{ id: 1, variantId: 'X', qty: 1 }]) })).status, 400);
  });
  it('rejects bad quantities and unknown products', async () => {
    for (const qty of [0, -1, 1.5, 'abc', 1001, null]) {
      assert.equal((await t.call('POST', '/api/orders', { json: order([{ id: 1, qty }]) })).status, 400, `qty=${qty}`);
    }
    assert.equal((await t.call('POST', '/api/orders', { json: order([{ id: 99999, qty: 1 }]) })).status, 400);
    assert.equal((await t.call('POST', '/api/orders', { json: order([{ id: 'abc', qty: 1 }]) })).status, 400);
    assert.equal((await t.call('POST', '/api/orders', { json: order([]) })).status, 400);
    assert.equal((await t.call('POST', '/api/orders', { json: { customer } })).status, 400);
  });
  it('refuses to oversell and leaves stock untouched (atomic rollback)', async () => {
    const s4 = stockOf(4), s1 = stockOf(1);
    const r = await t.call('POST', '/api/orders', { json: order([{ id: 1, qty: 1 }, { id: 4, qty: s4 + 1 }]) });
    assert.equal(r.status, 409);
    assert.match(r.body.error, /left in stock|out of stock/);
    assert.equal(stockOf(4), s4);
    assert.equal(stockOf(1), s1, 'first line must roll back too');
    assert.equal(t.db.prepare("SELECT COUNT(*) c FROM orders WHERE customer_email = 'buyer@example.com' AND total = 0").get().c, 0);
  });
  it('merges duplicate cart lines', async () => {
    const r = await t.call('POST', '/api/orders', { json: order([{ id: 2, qty: 1 }, { id: 2, qty: 2 }]) });
    assert.equal(r.body.order.items.length, 1);
    assert.equal(r.body.order.items[0].qty, 3);
  });
  it('validates customer details', async () => {
    const bad = (c) => t.call('POST', '/api/orders', { json: { customer: c, items: [{ id: 1, qty: 1 }] } });
    assert.equal((await bad({ ...customer, email: 'not-an-email' })).status, 400);
    assert.equal((await bad({ ...customer, email: undefined })).status, 400);
    assert.equal((await bad({ ...customer, name: '' })).status, 400);
    assert.equal((await bad({ ...customer, address: 'x'.repeat(501) })).status, 400);
    assert.equal((await bad(null)).status, 400);
  });
  it('stores custom-build lines at price 0 and flags the order for review', async () => {
    const r = await t.call('POST', '/api/orders', { json: order([{ id: 'custom-1234', name: 'My custom kit', qty: 1, price: 1 }]) });
    assert.equal(r.status, 201);
    assert.equal(r.body.order.total, 0);
    assert.equal(r.body.order.requiresReview, true);
    assert.match(r.body.order.notes, /CUSTOM BUILD/);
  });
  it('generates unique sequential order numbers', async () => {
    const a = await t.call('POST', '/api/orders', { json: order([{ id: 3, qty: 1 }]) });
    const b = await t.call('POST', '/api/orders', { json: order([{ id: 3, qty: 1 }]) });
    assert.notEqual(a.body.order.orderNumber, b.body.order.orderNumber);
    assert.match(a.body.order.orderNumber, /^TT-\d{4}-\d{4}$/);
  });
  it('cancelling restocks once; un-cancelling deducts again; delete restocks open orders', async () => {
    const s = stockOf(3);
    const o = (await t.call('POST', '/api/orders', { json: order([{ id: 3, qty: 5 }]) })).body.order;
    assert.equal(stockOf(3), s - 5);
    await t.call('PUT', `/api/orders/${o.id}`, { token, json: { status: 'cancelled' } });
    assert.equal(stockOf(3), s);
    await t.call('PUT', `/api/orders/${o.id}`, { token, json: { status: 'cancelled', notes: 'again' } });
    assert.equal(stockOf(3), s, 'second cancel must not restock twice');
    const re = await t.call('PUT', `/api/orders/${o.id}`, { token, json: { status: 'confirmed' } });
    assert.equal(re.status, 200);
    assert.equal(stockOf(3), s - 5);
    await t.call('DELETE', `/api/orders/${o.id}`, { token });
    assert.equal(stockOf(3), s, 'deleting an open order restocks');
  });
  it('admin can list, filter, update and delete orders; bad values are rejected', async () => {
    const list = await t.call('GET', '/api/orders', { token });
    assert.ok(list.body.length > 3);
    const o = list.body[0];
    assert.equal((await t.call('PUT', `/api/orders/${o.id}`, { token, json: { status: 'hacked' } })).status, 400);
    assert.equal((await t.call('PUT', `/api/orders/${o.id}`, { token, json: { paymentStatus: 'paid', status: 'shipped' } })).body.paymentStatus, 'paid');
    const f = await t.call('GET', '/api/orders?status=shipped', { token });
    assert.ok(f.body.every(x => x.status === 'shipped') && f.body.length >= 1);
    assert.equal((await t.call('GET', "/api/orders?status=x'%20OR%201=1--", { token })).status, 400);
    assert.equal((await t.call('GET', '/api/orders/999999', { token })).status, 404);
    assert.equal((await t.call('GET', '/api/orders/abc', { token })).status, 400);
  });
});

describe('orders rate limit', () => {
  it('throttles order spam per IP', async () => {
    const t = await startTestApp({ RL_ORDERS_MAX: '3' });
    try {
      const codes = [];
      for (let i = 0; i < 5; i++) codes.push((await t.call('POST', '/api/orders', { json: order([{ id: 3, qty: 1 }]) })).status);
      assert.deepEqual(codes, [201, 201, 201, 429, 429]);
    } finally { await t.close(); }
  });
});

describe('quotes', () => {
  let t, token;
  before(async () => { t = await startTestApp(); token = await t.login(); });
  after(() => t.close());
  it('accepts a valid quote and lets admin list/delete it', async () => {
    const r = await t.call('POST', '/api/quotes', { json: { company: 'ACME', contact: 'a@b.co', message: 'Need 500 M12 bolts' } });
    assert.equal(r.status, 201);
    const list = await t.call('GET', '/api/quotes', { token });
    assert.equal(list.body.length, 1);
    assert.equal((await t.call('DELETE', `/api/quotes/${list.body[0].id}`, { token })).status, 200);
    assert.equal((await t.call('DELETE', '/api/quotes/9999', { token })).status, 404);
  });
  it('rejects empty or oversized quotes', async () => {
    assert.equal((await t.call('POST', '/api/quotes', { json: { company: 'x' } })).status, 400);
    assert.equal((await t.call('POST', '/api/quotes', { json: { contact: 'a', message: 'x'.repeat(3001) } })).status, 400);
    assert.equal((await t.call('POST', '/api/quotes', { json: { contact: { a: 1 }, message: 'hello there' } })).status, 400);
  });
  it('rejects malformed and oversized JSON bodies cleanly', async () => {
    const bad = await t.call('POST', '/api/quotes', { headers: { 'Content-Type': 'application/json' }, form: '{not json' });
    assert.equal(bad.status, 400);
    const huge = await t.call('POST', '/api/quotes', { json: { contact: 'a', message: 'x'.repeat(400_000) } });
    assert.equal(huge.status, 413);
  });
});

describe('product + category admin', () => {
  let t, token;
  before(async () => { t = await startTestApp(); token = await t.login(); });
  after(() => t.close());

  it('creates a product with variants, specs and SKU/slug rules', async () => {
    const r = await t.call('POST', '/api/products', { token, form: formWith({
      name: 'Test Valve 1/2"', sku: 'TV-12', cat: 'pneumatics', price: '12.5', stock: '40', featured: 'true',
      description: 'A valve.', variants: JSON.stringify([{ id: 'A', label: 'Small', price: 10, stock: 5 }, { id: 'B', label: 'Large', price: 15, stock: 7 }]),
      specs: JSON.stringify([{ label: 'Size', value: '1/2"' }, { label: '', value: 'dropped' }])
    }) });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.variants.length, 2);
    assert.equal(r.body.specs.length, 1);
    assert.equal(r.body.catLabel, 'Pneumatics & Fittings');
    assert.equal(r.body.slug, 'test-valve-1-2');
    const dupSku = await t.call('POST', '/api/products', { token, json: { name: 'Other', sku: 'tv-12', cat: 'pneumatics', price: 1 } });
    assert.equal(dupSku.status, 409);
    const sameName = await t.call('POST', '/api/products', { token, json: { name: 'Test Valve 1/2"', sku: 'TV-13', cat: 'pneumatics', price: 1 } });
    assert.equal(sameName.status, 201);
    assert.equal(sameName.body.slug, 'test-valve-1-2-2', 'slug collisions get a suffix instead of a 500');
  });
  it('validates product input', async () => {
    const post = (j) => t.call('POST', '/api/products', { token, json: j });
    assert.equal((await post({ cat: 'power', price: 1 })).status, 400);
    assert.equal((await post({ name: 'x', cat: 'nope', price: 1 })).status, 400);
    assert.equal((await post({ name: 'x', cat: 'power', price: -5 })).status, 400);
    assert.equal((await post({ name: 'x', cat: 'power', price: 'abc' })).status, 400);
    assert.equal((await post({ name: 'x', cat: 'power', price: 1, stock: 1.5 })).status, 400);
    assert.equal((await post({ name: 'x', cat: 'power', price: 1, rating: 9 })).status, 400);
    assert.equal((await post({ name: 'x', cat: 'power', price: 1, variants: [{ id: 'A', label: 'a' }, { id: 'a', label: 'b' }] })).status, 400);
    assert.equal((await post({ name: 'x', cat: 'power', price: 1, variants: '{bad' })).status, 400);
    assert.equal((await post({ name: 'x', cat: 'power', price: 1, thumbnail: 'javascript:alert(1)' })).status, 400);
    assert.equal((await post({ name: 'x', cat: 'power', price: 1, icon: '"><script>' })).status, 400);
  });
  it('updates keep the slug (stable URLs) and sync the category label', async () => {
    const p = (await t.call('POST', '/api/products', { token, json: { name: 'Slug Keeper', sku: 'SK-1', cat: 'power', price: 5 } })).body;
    const u = await t.call('PUT', `/api/products/${p.id}`, { token, json: { name: 'Renamed Product', price: '7.25' } });
    assert.equal(u.status, 200);
    assert.equal(u.body.slug, p.slug);
    assert.equal(u.body.price, 7.25);
    assert.equal(u.body.sku, 'SK-1');
    assert.equal((await t.call('PUT', '/api/products/99999', { token, json: { name: 'x' } })).status, 404);
  });
  it('category slug rename cascades; delete is blocked while products use it', async () => {
    const c = (await t.call('POST', '/api/categories', { token, json: { name: 'Welding', slug: 'welding' } })).body;
    assert.equal((await t.call('POST', '/api/categories', { token, json: { name: 'Dup', slug: 'welding' } })).status, 409);
    const p = (await t.call('POST', '/api/products', { token, json: { name: 'Mask', sku: 'WM-1', cat: 'welding', price: 20 } })).body;
    assert.equal(p.catLabel, 'Welding');
    await t.call('PUT', `/api/categories/${c.id}`, { token, json: { name: 'Welding Gear', slug: 'welding-gear' } });
    const after = (await t.call('GET', `/api/products/${p.id}`)).body;
    assert.equal(after.cat, 'welding-gear');
    assert.equal(after.catLabel, 'Welding Gear');
    const blocked = await t.call('DELETE', `/api/categories/${c.id}`, { token });
    assert.equal(blocked.status, 409);
    assert.match(blocked.body.error, /1 product/);
    await t.call('DELETE', `/api/products/${p.id}`, { token });
    assert.equal((await t.call('DELETE', `/api/categories/${c.id}`, { token })).status, 200);
  });
  it('deleting a product removes it and cascades children', async () => {
    const p = (await t.call('POST', '/api/products', { token, json: { name: 'Temp', sku: 'TMP-1', cat: 'power', price: 5, variants: [{ id: 'A', label: 'a', price: 1 }] } })).body;
    assert.equal((await t.call('DELETE', `/api/products/${p.id}`, { token })).status, 200);
    assert.equal((await t.call('GET', `/api/products/${p.id}`)).status, 404);
    assert.equal(t.db.prepare('SELECT COUNT(*) c FROM product_variants WHERE product_id = ?').get(p.id).c, 0);
  });
});

describe('uploads', () => {
  let t, token;
  before(async () => { t = await startTestApp(); token = await t.login(); });
  after(() => t.close());
  const base = { name: 'Img Product', sku: 'IMG-1', cat: 'power', price: '5' };
  const files = () => fs.readdirSync(t.cfg.uploadDir);

  it('accepts a real PNG, stores it with a random name and serves it as an inert image', async () => {
    const r = await t.call('POST', '/api/products', { token, form: formWith(base, [{ field: 'thumbnail', data: PNG, type: 'image/png', name: '../../evil.png' }]) });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.match(r.body.thumbnail, /^\/uploads\/img-\d+-[0-9a-f]{10}\.png$/);
    const img = await fetch(t.base + r.body.thumbnail);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('x-content-type-options'), 'nosniff');
    assert.match(img.headers.get('content-security-policy'), /sandbox/);
  });
  it('rejects SVG (script-capable) uploads', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const before = files().length;
    const r = await t.call('POST', '/api/products', { token, form: formWith({ ...base, sku: 'IMG-2' }, [{ field: 'thumbnail', data: svg, type: 'image/svg+xml', name: 'x.svg' }]) });
    assert.equal(r.status, 400);
    assert.equal(files().length, before);
  });
  it('rejects files whose bytes are not the declared image type, and cleans up', async () => {
    const before = files().length;
    const r = await t.call('POST', '/api/products', { token, form: formWith({ ...base, sku: 'IMG-3' }, [{ field: 'thumbnail', data: Buffer.from('<?php echo 1; ?>'), type: 'image/png', name: 'shell.png' }]) });
    assert.equal(r.status, 400);
    assert.match(r.body.error, /not a valid/);
    assert.equal(files().length, before);
  });
  it('deletes uploaded files when the request fails validation afterwards', async () => {
    const before = files().length;
    const r = await t.call('POST', '/api/products', { token, form: formWith({ ...base, sku: 'IMG-4', price: '-1' }, [{ field: 'thumbnail', data: PNG, type: 'image/png', name: 'a.png' }]) });
    assert.equal(r.status, 400);
    assert.equal(files().length, before, 'orphan upload must be removed');
  });
  it('enforces the file-size limit with a clear 413', async () => {
    const t2 = await startTestApp({ MAX_UPLOAD_MB: '1' });
    try {
      const tok = await t2.login();
      const big = Buffer.concat([PNG, Buffer.alloc(1_100_000)]);
      const r = await t2.call('POST', '/api/products', { token: tok, form: formWith(base, [{ field: 'thumbnail', data: big, type: 'image/png', name: 'big.png' }]) });
      assert.equal(r.status, 413);
    } finally { await t2.close(); }
  });
  it('replacing/removing images deletes old files only after a successful save', async () => {
    const p = (await t.call('POST', '/api/products', { token, form: formWith({ ...base, sku: 'IMG-5' }, [{ field: 'thumbnail', data: PNG, type: 'image/png', name: 'a.png' }]) })).body;
    const oldFile = path.join(t.cfg.uploadDir, path.basename(p.thumbnail));
    const bad = await t.call('PUT', `/api/products/${p.id}`, { token, form: formWith({ price: '-9' }, [{ field: 'thumbnail', data: PNG, type: 'image/png', name: 'b.png' }]) });
    assert.equal(bad.status, 400);
    assert.ok(fs.existsSync(oldFile), 'old image must survive a failed update');
    const ok = await t.call('PUT', `/api/products/${p.id}`, { token, form: formWith({}, [{ field: 'thumbnail', data: PNG, type: 'image/png', name: 'b.png' }]) });
    assert.equal(ok.status, 200);
    assert.ok(!fs.existsSync(oldFile));
    const rm = await t.call('PUT', `/api/products/${p.id}`, { token, form: formWith({ removeThumbnail: 'true' }) });
    assert.equal(rm.body.thumbnail, null);
  });
});

describe('settings', () => {
  let t, token;
  before(async () => { t = await startTestApp(); token = await t.login(); });
  after(() => t.close());
  it('stores only known keys and merges social links', async () => {
    const r = await t.call('PUT', '/api/settings', { token, json: { siteName: 'My Shop', evil: '<script>', social: { facebook: 'https://fb.com/x' }, heroWords: 'A, B ,C' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.siteName, 'My Shop');
    assert.equal(r.body.evil, undefined);
    assert.equal(r.body.social.facebook, 'https://fb.com/x');
    assert.equal(r.body.social.instagram, '#');
    assert.deepEqual(r.body.heroWords, ['A', 'B', 'C']);
    assert.equal((await t.call('GET', '/api/settings')).body.siteName, 'My Shop');
  });
  it('rejects javascript: links, bad URLs, bad email and bad currency', async () => {
    const put = (j) => t.call('PUT', '/api/settings', { token, json: j });
    assert.equal((await put({ heroCtaPrimaryHref: 'javascript:alert(1)' })).status, 400);
    assert.equal((await put({ social: { facebook: 'javascript:alert(1)' } })).status, 400);
    assert.equal((await put({ canonicalBase: 'ftp://x.com' })).status, 400);
    assert.equal((await put({ email: 'nope' })).status, 400);
    assert.equal((await put({ currency: 'DOLLARS' })).status, 400);
    assert.equal((await put({ freeShipThreshold: -1 })).status, 400);
    assert.equal((await put('string')).status, 400);
    assert.equal((await put({ canonicalBase: 'https://shop.example.com/' })).body.canonicalBase, 'https://shop.example.com');
    assert.equal((await put({ heroCtaPrimaryHref: 'products.html', currency: 'pkr' })).body.currency, 'PKR');
  });
  it('changing the free-shipping threshold and flat rate changes order totals', async () => {
    await t.call('PUT', '/api/settings', { token, json: { freeShipThreshold: 1000, shippingFlat: 40 } });
    const r = await t.call('POST', '/api/orders', { json: order([{ id: 5, qty: 1 }]) });
    assert.equal(r.body.order.shipping, 40);
    assert.equal(r.body.order.total, 285);
  });
});

describe('server-rendered product page (XSS safety)', { skip: !fs.existsSync(path.join(FRONTEND, 'product.html')) }, () => {
  let t, token;
  before(async () => { t = await startTestApp(); token = await t.login(); });
  after(() => t.close());

  it('escapes hostile names and descriptions everywhere they are rendered', async () => {
    const evilName = '</title><script>alert(1)</script>"><img src=x onerror=alert(3)> $& $1';
    const evilDesc = '</script><img src=x onerror=alert(2)> \u2028 end';
    const p = (await t.call('POST', '/api/products', { token, json: { name: evilName, sku: 'XSS-1', cat: 'power', price: 5, description: evilDesc } })).body;
    const page = await t.call('GET', `/product/${p.sku}`);
    assert.equal(page.status, 200);
    assert.ok(!page.text.includes('<script>alert(1)</script>'), 'raw script tag from name');
    assert.ok(!page.text.includes('<img src=x onerror=alert(2)>'), 'raw img from description (JSON-LD breakout)');
    assert.ok(!page.text.includes('<img src=x onerror=alert(3)>'), 'raw img from name');
    assert.ok(page.text.includes('&lt;/title&gt;&lt;script&gt;'), 'name is HTML-escaped');
    assert.ok(page.text.includes('$&amp; $1'), '"$&" in a name must not trigger replace() patterns');
    const ld = page.text.match(/<script id="pdpJsonLd" type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(ld, 'JSON-LD present');
    const parsed = JSON.parse(ld[1]);
    assert.equal(parsed.name, evilName, 'JSON-LD round-trips exactly');
  });
  it('does not reflect the URL key and returns 404 for unknown products', async () => {
    const r = await t.call('GET', '/product/%3Cscript%3Ealert(1)%3C%2Fscript%3E');
    assert.equal(r.status, 404);
    assert.ok(!r.text.includes('<script>'));
    assert.equal((await t.call('GET', '/product/%E0%A4%A')).status, 400);
  });
  it('renders availability and currency from real data', async () => {
    await t.call('PUT', '/api/settings', { token, json: { currency: 'PKR' } });
    const page = await t.call('GET', '/product/TT-PC8');
    const ld = JSON.parse(page.text.match(/application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(ld.offers.priceCurrency, 'PKR');
    assert.equal(ld.offers['@type'], 'AggregateOffer');
    assert.equal(ld.offers.availability, 'https://schema.org/InStock');
  });
});
