'use strict';
/* Versioned schema migrations using PRAGMA user_version.
   - v1 is the original schema (CREATE IF NOT EXISTS), so an existing tooltrek.db upgrades in place.
   - Add new migrations to the END of the list; never edit an old one.
   - Before upgrading an existing database, a backup copy is written to backups/. */
const path = require('path');
const { backupDatabase } = require('./connection');

const SCHEMA_V1 = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  icon TEXT DEFAULT '🔩',
  description TEXT DEFAULT '',
  count_text TEXT DEFAULT 'In Stock',
  thumbnail TEXT,
  sort_order INTEGER DEFAULT 0,
  featured INTEGER DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT UNIQUE,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  category_slug TEXT NOT NULL,
  category_label TEXT NOT NULL,
  price REAL NOT NULL DEFAULT 0,
  compare_at_price REAL,
  rating REAL DEFAULT 4.8,
  reviews INTEGER DEFAULT 0,
  stock INTEGER DEFAULT 0,
  badge TEXT DEFAULT '',
  badge_class TEXT DEFAULT '',
  icon TEXT DEFAULT 'drill',
  spec TEXT DEFAULT '',
  description TEXT DEFAULT '',
  featured INTEGER DEFAULT 0,
  thumbnail TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS product_variants (
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_code TEXT NOT NULL,
  label TEXT NOT NULL,
  price REAL NOT NULL DEFAULT 0,
  stock INTEGER DEFAULT 0,
  sku TEXT,
  image TEXT,
  sort_order INTEGER DEFAULT 0,
  PRIMARY KEY (product_id, variant_code)
);
CREATE TABLE IF NOT EXISTS product_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  sort_order INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS product_specs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  sort_order INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number TEXT UNIQUE NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT DEFAULT '',
  customer_company TEXT DEFAULT '',
  customer_address TEXT DEFAULT '',
  subtotal REAL NOT NULL DEFAULT 0,
  shipping REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  payment_status TEXT NOT NULL DEFAULT 'unpaid',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER,
  variant_code TEXT,
  name TEXT NOT NULL,
  sku TEXT DEFAULT '',
  variant_label TEXT DEFAULT '',
  price REAL NOT NULL,
  qty INTEGER NOT NULL,
  image TEXT
);
CREATE TABLE IF NOT EXISTS quotes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company TEXT DEFAULT '',
  contact TEXT DEFAULT '',
  message TEXT DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_slug);
CREATE INDEX IF NOT EXISTS idx_products_featured ON products(featured);
CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);
CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_images_product ON product_images(product_id);
CREATE INDEX IF NOT EXISTS idx_specs_product ON product_specs(product_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
`;

function hasColumn(db, table, column) {
  return db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column);
}
function addColumnIfMissing(db, table, column, definition) {
  if (!hasColumn(db, table, column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

const MIGRATIONS = [
  { version: 1, name: 'baseline schema', up: (db) => db.exec(SCHEMA_V1) },
  {
    version: 2, name: 'session revocation, order stock tracking, review flag',
    up: (db) => {
      // Bumped on password change so old tokens stop working.
      addColumnIfMissing(db, 'users', 'token_version', 'INTEGER NOT NULL DEFAULT 0');
      // 1 while the order's items are deducted from stock (so cancel/delete can restock exactly once).
      addColumnIfMissing(db, 'orders', 'stock_deducted', 'INTEGER NOT NULL DEFAULT 1');
      // 1 when the order has lines whose price must be confirmed by staff (custom builds).
      addColumnIfMissing(db, 'orders', 'requires_review', 'INTEGER NOT NULL DEFAULT 0');
      db.exec('CREATE INDEX IF NOT EXISTS idx_orders_email ON orders(customer_email)');
      db.exec('CREATE INDEX IF NOT EXISTS idx_products_slug ON products(slug)');
    }
  }
];

const LATEST = MIGRATIONS[MIGRATIONS.length - 1].version;

function getVersion(db) { return Number(db.prepare('PRAGMA user_version').get().user_version) || 0; }

function runMigrations(db, cfg, log = console) {
  const current = getVersion(db);
  if (current >= LATEST) return { from: current, to: current, backup: null };

  const hasExistingData = !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='products'").get();
  let backup = null;
  if (hasExistingData) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    backup = path.join(cfg.backupDir, `pre-migration-v${current}-${stamp}.db`);
    backupDatabase(db, backup);
    log.log(`   ✓ Backed up existing database to ${backup}`);
  }

  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    db.transaction(() => {
      m.up(db);
      db.exec(`PRAGMA user_version = ${m.version}`);
    })();
    log.log(`   ✓ Applied migration v${m.version}: ${m.name}`);
  }
  return { from: current, to: LATEST, backup };
}

module.exports = { runMigrations, getVersion, LATEST };
