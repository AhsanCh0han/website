'use strict';
const fs = require('fs');
const { openDatabase } = require('./connection');
const { runMigrations } = require('./migrations');
const { seedIfEmpty } = require('./legacyImport');
const { generatePassword, hashPasswordSync, isDefaultPasswordHash, checkPasswordStrength } = require('../lib/passwords');

/** Creates the first admin only when the database has NO users. */
function ensureAdmin(db, cfg, log = console) {
  const count = Number(db.prepare('SELECT COUNT(*) AS c FROM users').get().c);
  if (count > 0) return null;

  const username = cfg.adminUsername || 'admin';
  let password = cfg.adminPassword;
  let generated = false;
  if (password) {
    const problem = checkPasswordStrength(password, { username });
    if (problem) throw new Error(`ADMIN_PASSWORD is not acceptable: ${problem}`);
  } else {
    password = generatePassword();
    generated = true;
  }
  db.prepare('INSERT INTO users (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)')
    .run(username, hashPasswordSync(password, cfg.bcryptCost), 'admin', new Date().toISOString());

  if (generated) {
    log.log('\n┌──────────────────────────────────────────────────────────┐');
    log.log('│  FIRST-RUN ADMIN ACCOUNT CREATED — SAVE THIS NOW         │');
    log.log(`│  Username: ${username.padEnd(46)}│`);
    log.log(`│  Password: ${password.padEnd(46)}│`);
    log.log('│  It is shown only once. Change it in Admin → Settings.   │');
    log.log('└──────────────────────────────────────────────────────────┘\n');
  } else {
    log.log(`   ✓ Created admin user "${username}" from ADMIN_PASSWORD`);
  }
  return { username, generated };
}

/** The old repo shipped a public default password. Refuse to run production with it. */
function auditCredentials(db, cfg, log = console) {
  const users = db.prepare('SELECT username, password_hash FROM users').all();
  const bad = users.filter(u => isDefaultPasswordHash(u.password_hash)).map(u => u.username);
  if (!bad.length) return;
  const msg = `Admin user(s) [${bad.join(', ')}] still use the publicly known default password.`;
  if (cfg.isProd && !cfg.allowDefaultCredentials) {
    throw new Error(`${msg}\n  Fix it with:  npm run reset-admin -- ${bad[0]}\n  (the command prints a new random password)`);
  }
  log.warn(`\n⚠️  SECURITY: ${msg} Run "npm run reset-admin -- ${bad[0]}" before going live.\n`);
}

function bootstrap(cfg, log = console) {
  [cfg.dataDir, cfg.uploadDir].forEach(d => fs.mkdirSync(d, { recursive: true }));
  const { db, driver } = openDatabase(cfg);
  const migration = runMigrations(db, cfg, log);
  seedIfEmpty(db, cfg, log);
  const admin = ensureAdmin(db, cfg, log);
  auditCredentials(db, cfg, log);
  return { db, driver, migration, admin };
}

module.exports = { bootstrap, ensureAdmin, auditCredentials };
