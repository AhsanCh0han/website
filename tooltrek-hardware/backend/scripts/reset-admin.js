'use strict';
/* npm run reset-admin -- [username]
   Sets a NEW RANDOM password for that admin (creates the user if missing) and prints it once.
   To choose the password yourself: NEW_ADMIN_PASSWORD='...' npm run reset-admin -- admin  */
require('dotenv').config();
const { loadConfig } = require('../src/config');
const { openDatabase } = require('../src/db/connection');
const { runMigrations } = require('../src/db/migrations');
const { generatePassword, hashPasswordSync, checkPasswordStrength } = require('../src/lib/passwords');

const cfg = loadConfig(process.env, { forScript: true });
const username = (process.argv[2] || cfg.adminUsername || 'admin').trim();
const provided = process.env.NEW_ADMIN_PASSWORD;

if (provided) {
  const problem = checkPasswordStrength(provided, { username });
  if (problem) { console.error(`❌ ${problem}`); process.exit(1); }
}
const password = provided || generatePassword();

const { db } = openDatabase(cfg);
runMigrations(db, cfg);
const hash = hashPasswordSync(password, cfg.bcryptCost);
const existing = db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)').get(username);
if (existing) {
  db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?').run(hash, existing.id);
} else {
  db.prepare("INSERT INTO users (username, password_hash, role, created_at) VALUES (?, ?, 'admin', ?)").run(username, hash, new Date().toISOString());
}
db.close();
console.log(`\n✓ Password ${existing ? 'reset' : 'set (user created)'} for "${username}". All existing sessions were signed out.`);
if (!provided) console.log(`  New password (shown once): ${password}\n`);
