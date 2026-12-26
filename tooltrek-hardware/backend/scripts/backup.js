'use strict';
/* npm run backup — consistent snapshot of the database into backend/backups/ (keeps the newest N). */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { loadConfig } = require('../src/config');
const { openDatabase, backupDatabase } = require('../src/db/connection');

const cfg = loadConfig(process.env, { forScript: true });
if (!fs.existsSync(cfg.dbFile)) { console.error(`No database found at ${cfg.dbFile}`); process.exit(1); }

const { db } = openDatabase(cfg);
const d = new Date();
const pad = (n) => String(n).padStart(2, '0');
const name = `tooltrek-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.db`;
const dest = backupDatabase(db, path.join(cfg.backupDir, name));
db.close();
console.log(`✓ Backup written: ${dest} (${(fs.statSync(dest).size / 1024).toFixed(0)} KB)`);

const old = fs.readdirSync(cfg.backupDir).filter(f => /^tooltrek-.*\.db$/.test(f)).sort().reverse().slice(cfg.backupKeep);
old.forEach(f => { fs.unlinkSync(path.join(cfg.backupDir, f)); console.log(`  removed old backup ${f}`); });
console.log('Tip: also copy frontend/uploads/ — product images are not inside the database.');
