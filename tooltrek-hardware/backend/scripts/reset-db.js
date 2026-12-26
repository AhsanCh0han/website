'use strict';
/* npm run reset-db -- --yes   Deletes the database (a backup copy is made first). */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { loadConfig } = require('../src/config');
const { openDatabase, backupDatabase } = require('../src/db/connection');

if (!process.argv.includes('--yes')) {
  console.error('This DELETES all products, orders, quotes and users.\nRe-run with --yes to confirm:  npm run reset-db -- --yes');
  process.exit(1);
}
const cfg = loadConfig(process.env, { forScript: true });
if (fs.existsSync(cfg.dbFile)) {
  const { db } = openDatabase(cfg);
  const dest = backupDatabase(db, path.join(cfg.backupDir, `before-reset-${Date.now()}.db`));
  db.close();
  console.log(`✓ Backup saved to ${dest}`);
}
['', '-wal', '-shm'].forEach(s => { try { fs.rmSync(cfg.dbFile + s); } catch { /* not there */ } });
console.log('✓ Database deleted. Start the server to create a fresh one.');
