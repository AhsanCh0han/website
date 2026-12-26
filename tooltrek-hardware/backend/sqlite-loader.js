/* ============================================================
   SQLite driver loader — tries better-sqlite3 first, falls back
   to Node.js built-in node:sqlite (Node 22.5+, no install needed).
   ============================================================ */

function loadSQLite() {
  try {
    const Database = require('better-sqlite3');
    return {
      create: (filepath) => new Database(filepath),
      source: 'better-sqlite3'
    };
  } catch (err) {
    try {
      const { DatabaseSync } = require('node:sqlite');

      return {
        create: (filepath) => {
          const db = new DatabaseSync(filepath);
          db.pragma = (str) => db.exec(`PRAGMA ${str}`);
          db.transaction = (fn) => {
            return (...args) => {
              db.exec('BEGIN');
              try {
                const result = fn(...args);
                db.exec('COMMIT');
                return result;
              } catch (err) {
                db.exec('ROLLBACK');
                throw err;
              }
            };
          };
          return db;
        },
        source: 'node:sqlite'
      };
    } catch (err2) {
      throw new Error(
        'No SQLite driver available.\n' +
        '  Option A: npm install better-sqlite3\n' +
        '  Option B: Upgrade to Node.js 22.5+ (you are on ' + process.version + ')\n' +
        'Original errors:\n' +
        '  better-sqlite3: ' + err.message + '\n' +
        '  node:sqlite:    ' + err2.message
      );
    }
  }
}

module.exports = { loadSQLite };