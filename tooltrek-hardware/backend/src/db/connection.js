'use strict';
const fs = require('fs');
const { loadSQLite } = require('./sqliteLoader');

function openDatabase(cfg) {
  fs.mkdirSync(cfg.dataDir, { recursive: true });
  const { create, source } = loadSQLite(cfg.sqliteDriver);
  const db = create(cfg.dbFile);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('synchronous = NORMAL');
  db.pragma('busy_timeout = 5000');
  return { db, driver: source };
}

/** Consistent online backup that works on both SQLite drivers. */
function backupDatabase(db, destFile) {
  fs.mkdirSync(require('path').dirname(destFile), { recursive: true });
  if (fs.existsSync(destFile)) fs.rmSync(destFile);
  db.exec(`VACUUM INTO '${destFile.replace(/'/g, "''")}'`);
  return destFile;
}

module.exports = { openDatabase, backupDatabase };
