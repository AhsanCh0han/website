'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const bcrypt = require('bcryptjs');
const { loadConfig } = require('../src/config');
const { bootstrap } = require('../src/db/bootstrap');
const { openDatabase } = require('../src/db/connection');
const { silent } = require('./helpers');

const mk = (env = {}) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-boot-'));
  return { tmp, env: { NODE_ENV: 'test', DATA_DIR: path.join(tmp, 'data'), UPLOAD_DIR: path.join(tmp, 'up'), JWT_SECRET: 'z'.repeat(40), ...(process.env.SQLITE_DRIVER ? { SQLITE_DRIVER: process.env.SQLITE_DRIVER } : {}), LOG_REQUESTS: 'false', ...env } };
};

describe('configuration', () => {
  it('refuses to start in production without a strong JWT_SECRET', () => {
    assert.throws(() => loadConfig({ NODE_ENV: 'production' }), /JWT_SECRET/);
    assert.throws(() => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'short' }), /JWT_SECRET/);
    assert.doesNotThrow(() => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'a'.repeat(40) }));
  });
  it('never accepts the old hard-coded secret', () => {
    assert.throws(() => loadConfig({ NODE_ENV: 'development', JWT_SECRET: 'tooltrek-dev-secret-change-in-production' }), /publicly known/);
  });
  it('uses a random secret in development when none is set', () => {
    const a = loadConfig({ NODE_ENV: 'development' }), b = loadConfig({ NODE_ENV: 'development' });
    assert.notEqual(a.jwtSecret, b.jwtSecret);
    assert.ok(a.warnings.length > 0);
  });
});

describe('first run', () => {
  it('generates a random admin password when none is configured (no default password)', () => {
    const { env } = mk();
    const lines = [];
    const ctx = bootstrap(loadConfig(env), { ...silent, log: (m) => lines.push(String(m)) });
    const out = lines.join('\n');
    const pw = out.match(/Password: (\S+)/)[1];
    const user = ctx.db.prepare('SELECT * FROM users').get();
    assert.ok(bcrypt.compareSync(pw, user.password_hash));
    assert.ok(!bcrypt.compareSync('tooltrek2026', user.password_hash));
    assert.ok(pw.length >= 16);
    ctx.db.close();
  });
  it('rejects a weak ADMIN_PASSWORD', () => {
    const { env } = mk({ ADMIN_PASSWORD: 'admin123' });
    assert.throws(() => bootstrap(loadConfig(env), silent), /ADMIN_PASSWORD/);
  });
  it('does not import a legacy users.json that still has the public default password', () => {
    const { env, tmp } = mk();
    fs.mkdirSync(path.join(tmp, 'data'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'data', 'users.json'), JSON.stringify([{ username: 'admin', passwordHash: bcrypt.hashSync('tooltrek2026', 4), role: 'admin' }]));
    fs.writeFileSync(path.join(tmp, 'data', 'orders.json'), '');   // empty file, like the real repo
    const ctx = bootstrap(loadConfig(env), silent);
    const u = ctx.db.prepare('SELECT * FROM users').all();
    assert.equal(u.length, 1);
    assert.ok(!bcrypt.compareSync('tooltrek2026', u[0].password_hash));
    ctx.db.close();
  });
});

describe('credential audit on an existing database', () => {
  function legacyDbWithDefaultPassword(env) {
    const cfg = loadConfig(env);
    const first = bootstrap(cfg, silent);
    first.db.prepare('UPDATE users SET password_hash = ?').run(bcrypt.hashSync('tooltrek2026', 4));
    first.db.close();
    return cfg;
  }
  it('refuses to start in production while the default password is in use', () => {
    const { env } = mk();
    legacyDbWithDefaultPassword(env);
    const prod = loadConfig({ ...env, NODE_ENV: 'production' });
    assert.throws(() => bootstrap(prod, silent), /npm run reset-admin/);
  });
  it('only warns outside production', () => {
    const { env } = mk();
    legacyDbWithDefaultPassword(env);
    const warns = [];
    const ctx = bootstrap(loadConfig(env), { ...silent, warn: (m) => warns.push(m) });
    assert.ok(warns.join('').includes('default password'));
    ctx.db.close();
  });
});

describe('migrating an existing (pre-v4) database', () => {
  it('upgrades in place, backs up first, keeps all data, and is idempotent', () => {
    const { env, tmp } = mk();
    const cfg = loadConfig(env);
    // Build a "v1-style" database: schema from the old server, user_version 0, real data.
    fs.mkdirSync(cfg.dataDir, { recursive: true });
    const { db } = openDatabase(cfg);
    const { runMigrations } = require('../src/db/migrations');
    runMigrations(db, cfg, silent);
    db.exec('PRAGMA user_version = 0');
    db.exec('ALTER TABLE users DROP COLUMN token_version; ALTER TABLE orders DROP COLUMN stock_deducted; ALTER TABLE orders DROP COLUMN requires_review;');
    db.prepare("INSERT INTO categories (name, slug, created_at) VALUES ('Old', 'old', 'x')").run();
    db.prepare("INSERT INTO products (sku, name, slug, category_slug, category_label, price, stock, created_at, updated_at) VALUES ('OLD-1','Old Product','old-product','old','Old', 9.5, 3, 'x','x')").run();
    db.prepare("INSERT INTO users (username, password_hash, role, created_at) VALUES ('boss', ?, 'admin', 'x')").run(bcrypt.hashSync('Strong-Pass-123', 4));
    db.close();

    const logs = [];
    const ctx = bootstrap(cfg, { ...silent, log: (m) => logs.push(m) });
    assert.equal(ctx.migration.from, 0);
    assert.equal(ctx.migration.to, 2);
    assert.ok(ctx.migration.backup && fs.existsSync(ctx.migration.backup), 'pre-migration backup exists');
    assert.equal(ctx.db.prepare('SELECT COUNT(*) c FROM products').get().c, 1, 'no seed data added to a populated DB');
    assert.equal(ctx.db.prepare('SELECT COUNT(*) c FROM users').get().c, 1, 'no extra admin created');
    assert.equal(ctx.db.prepare('SELECT token_version FROM users').get().token_version, 0);
    assert.equal(ctx.db.prepare("SELECT stock FROM products WHERE sku = 'OLD-1'").get().stock, 3);
    ctx.db.close();
    const again = bootstrap(cfg, silent);       // second start: nothing to do
    assert.equal(again.migration.from, 2);
    again.db.close();
  });
});
