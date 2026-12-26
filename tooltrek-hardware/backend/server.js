'use strict';
require('dotenv').config();

const { loadConfig } = require('./src/config');
const { bootstrap } = require('./src/db/bootstrap');
const { createApp } = require('./src/app');

function main() {
  let cfg, ctx;
  try {
    cfg = loadConfig();
    cfg.warnings.forEach(w => console.warn(`⚠️  ${w}`));
    ctx = bootstrap(cfg);
  } catch (err) {
    console.error(`\n❌ Cannot start: ${err.message}\n`);
    process.exit(1);
  }

  const app = createApp(cfg, ctx.db);
  const server = app.listen(cfg.port, cfg.host, () => {
    const shown = cfg.host === '0.0.0.0' ? 'localhost' : cfg.host;
    console.log(`\n⚡ TOOLTREK HARDWARE server running (${cfg.nodeEnv}, SQLite via ${ctx.driver})`);
    console.log(`   Storefront:  http://${shown}:${cfg.port}`);
    console.log(`   Admin login: http://${shown}:${cfg.port}/admin/login.html`);
    console.log(`   Health:      http://${shown}:${cfg.port}/api/health`);
    console.log(`   Database:    ${cfg.dbFile}\n`);
  });

  let closing = false;
  function shutdown(signal) {
    if (closing) return;
    closing = true;
    console.log(`\n${signal} received — shutting down…`);
    server.close(() => {
      try { ctx.db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); ctx.db.close(); } catch { /* already closed */ }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  }
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err));
}

main();
