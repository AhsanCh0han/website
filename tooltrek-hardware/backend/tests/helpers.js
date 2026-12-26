'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { loadConfig } = require('../src/config');
const { bootstrap } = require('../src/db/bootstrap');
const { createApp } = require('../src/app');

const silent = { log() {}, warn() {}, error() {} };
const FRONTEND = path.resolve(__dirname, '..', '..', 'frontend');
const ADMIN_PASSWORD = 'Correct-Horse-9';

async function startTestApp(env = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-test-'));
  const cfg = loadConfig({
    NODE_ENV: 'test', DATA_DIR: path.join(tmp, 'data'), UPLOAD_DIR: path.join(tmp, 'uploads'), FRONTEND_DIR: FRONTEND,
    JWT_SECRET: 'test-secret-'.repeat(5), ...(process.env.SQLITE_DRIVER ? { SQLITE_DRIVER: process.env.SQLITE_DRIVER } : {}), ADMIN_USERNAME: 'admin', ADMIN_PASSWORD,
    RL_LOGIN_MAX: '1000', RL_LOGIN_USER_MAX: '1000', RL_ORDERS_MAX: '1000', RL_QUOTES_MAX: '1000', RL_API_MAX: '100000',
    ...env
  });
  const ctx = bootstrap(cfg, silent);
  const app = createApp(cfg, ctx.db, silent);
  const server = http.createServer(app);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  async function call(method, url, { token, json, form, headers = {} } = {}) {
    const h = { ...headers };
    if (token) h.Authorization = `Bearer ${token}`;
    let body;
    if (json !== undefined) { h['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
    if (form) body = form;
    const res = await fetch(base + url, { method, headers: h, body });
    const text = await res.text();
    let data; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: res.status, body: data, headers: res.headers, text };
  }
  async function login(username = 'admin', password = ADMIN_PASSWORD) {
    const r = await call('POST', '/api/auth/login', { json: { username, password } });
    return r.status === 200 ? r.body.token : null;
  }
  async function close() {
    await new Promise(r => server.close(r));
    try { ctx.db.close(); } catch { /* closed */ }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return { cfg, db: ctx.db, base, call, login, close, tmp };
}

// 1x1 transparent PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

function formWith(fields, files = []) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  for (const f of files) fd.append(f.field, new Blob([f.data], { type: f.type }), f.name);
  return fd;
}

module.exports = { startTestApp, formWith, PNG, ADMIN_PASSWORD, FRONTEND, silent };
