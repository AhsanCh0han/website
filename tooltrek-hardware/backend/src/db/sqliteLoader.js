'use strict';
/* SQLite driver loader: better-sqlite3 first, Node's built-in node:sqlite (22.5+) as a fallback.
   Force one with SQLITE_DRIVER=better-sqlite3 | node-sqlite. */

function wrapNodeSqlite(db) {
  db.pragma = (str) => db.exec(`PRAGMA ${str}`);
  let depth = 0;
  // Nested calls become SAVEPOINTs, matching better-sqlite3 behaviour.
  db.transaction = (fn) => (...args) => {
    const outer = depth === 0;
    const sp = `sp_${depth}`;
    db.exec(outer ? 'BEGIN IMMEDIATE' : `SAVEPOINT ${sp}`);
    depth++;
    try {
      const result = fn(...args);
      depth--;
      db.exec(outer ? 'COMMIT' : `RELEASE ${sp}`);
      return result;
    } catch (err) {
      depth--;
      try {
        if (outer) db.exec('ROLLBACK');
        else db.exec(`ROLLBACK TO ${sp}; RELEASE ${sp}`);
      } catch { /* connection already rolled back */ }
      throw err;
    }
  };
  return db;
}

function loadSQLite(preferred = 'auto') {
  const errors = [];
  if (preferred === 'auto' || preferred === 'better-sqlite3') {
    try {
      const Database = require('better-sqlite3');
      return { create: (file) => new Database(file), source: 'better-sqlite3' };
    } catch (err) { errors.push(`better-sqlite3: ${err.message}`); }
  }
  if (preferred === 'auto' || preferred === 'node-sqlite') {
    try {
      const { DatabaseSync } = require('node:sqlite');
      return { create: (file) => wrapNodeSqlite(new DatabaseSync(file)), source: 'node:sqlite' };
    } catch (err) { errors.push(`node:sqlite: ${err.message}`); }
  }
  throw new Error(
    'No SQLite driver available.\n' +
    '  Option A: npm install better-sqlite3\n' +
    `  Option B: use Node.js 22.5+ (you are on ${process.version})\n` + errors.join('\n')
  );
}

module.exports = { loadSQLite };
