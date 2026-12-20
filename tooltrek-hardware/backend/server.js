const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { loadSQLite } = require('./sqlite-loader');
const { create: createDb, source: DB_SOURCE } = loadSQLite();
const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'tooltrek-dev-secret-change-in-production';
const TOKEN_EXPIRY = '12h';

const BACKEND_DIR = __dirname;
const DATA_DIR = path.join(BACKEND_DIR, 'data');
const DB_FILE = path.join(DATA_DIR, 'tooltrek.db');

// Legacy JSON files — read once during migration, then ignored
const PRODUCTS_FILE = path.join(DATA_DIR, 'products.json');
const CATEGORIES_FILE = path.join(DATA_DIR, 'categories.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const QUOTES_FILE = path.join(DATA_DIR, 'quotes.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

const FRONTEND_DIR = path.join(BACKEND_DIR, '..', 'frontend');
const UPLOAD_DIR = path.join(FRONTEND_DIR, 'uploads');

[DATA_DIR, FRONTEND_DIR, UPLOAD_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

/* ---------- DB Setup ---------- */
const db = createDb(DB_FILE);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('synchronous = NORMAL');

const SCHEMA_SQL = `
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

db.exec(SCHEMA_SQL);

/* ---------- Helpers ---------- */
function readJSON(file, fallback = []) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return fallback; }
}
function slugify(s) {
  return String(s || '').toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || `item-${Date.now()}`;
}
function deleteFileIfExists(urlPath) {
  if (!urlPath || !urlPath.startsWith('/uploads/')) return;
  const fp = path.join(UPLOAD_DIR, path.basename(urlPath));
  if (fs.existsSync(fp)) { try { fs.unlinkSync(fp); } catch {} }
}
function nowIso() { return new Date().toISOString(); }

function sanitizeVariants(raw) {
  let list = raw;
  if (typeof raw === 'string') {
    try { list = JSON.parse(raw); } catch { list = []; }
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter(v => v && (v.label || v.id))
    .map((v, i) => ({
      id: String(v.id || v.sku || v.label || `v${i + 1}`).trim(),
      label: String(v.label || v.id || `Option ${i + 1}`).trim(),
      price: Number(v.price) || 0,
      stock: v.stock !== undefined ? Number(v.stock) : 0,
      sku: v.sku || '',
      image: v.image || null
    }));
}

/* ---------- Seed Data (fallback for fresh installs) ---------- */
const SEED_CATEGORIES = [
  { id: 1, name: "Power Tools", slug: "power", icon: "⚡", description: "Brushless hammer drills, impact wrenches, and cordless grinders.", count: "8,420 SKUs", thumbnail: null, order: 1, featured: true },
  { id: 2, name: "Hand Tools", slug: "hand", icon: "🔧", description: "72-tooth ratchet sets, forged wrenches, and bar clamps.", count: "11,150 SKUs", thumbnail: null, order: 2, featured: true },
  { id: 3, name: "Fasteners & Anchors", slug: "fasteners", icon: "🔩", description: "Grade 10.9 structural bolts and 316 stainless wedge anchors.", count: "19,800 SKUs", thumbnail: null, order: 3, featured: true },
  { id: 4, name: "Safety & PPE", slug: "safety", icon: "🦺", description: "ANSI A5 cut-resistant gloves and panoramic anti-fog goggles.", count: "5,300 SKUs", thumbnail: null, order: 4, featured: true },
  { id: 5, name: "Hydraulics & Lifting", slug: "hydraulics", icon: "🏋️", description: "2-ton dual-pump floor jacks and load-rated shop cranes.", count: "2,140 SKUs", thumbnail: null, order: 5, featured: true },
  { id: 6, name: "Measuring & Precision", slug: "measuring", icon: "📐", description: "360° green cross-line lasers and 0.0005\" digital calipers.", count: "3,190 SKUs", thumbnail: null, order: 6, featured: true },
  { id: 7, name: "Pneumatics & Fittings", slug: "pneumatics", icon: "🔗", description: "Push-to-connect PC fittings, PU air hose, and quick couplers.", count: "4,200 SKUs", thumbnail: null, order: 7, featured: true }
];

const SEED_SETTINGS = {
  siteName: "TOOLTREK HARDWARE",
  tagline: "Industrial Power Tools, Fasteners & Safety Gear",
  metaTitle: "TOOLTREK HARDWARE — Industrial Power Tools, Fasteners & Safety Gear",
  metaDescription: "ToolTrek Hardware engineers battle-tested power tools, structural fasteners, and jobsite safety gear for crews who measure uptime in decades.",
  metaKeywords: "industrial hardware, power tools, brushless drill, structural fasteners, anchor bolts, safety PPE, hydraulic jack, laser level, contractor tools",
  ogImage: "/assets/logo-badge.svg",
  canonicalBase: "https://tooltrekhardware.com",
  phone: "1-800-TOOLTREK",
  email: "dispatch@tooltrekhardware.com",
  address: "4800 Industrial Parkway, Suite 120, Detroit",
  announcement: "⚡ Free Express Freight over $250 • ISO 9001:2025 Certified • Same-Day Dispatch before 4PM EST",
  freeShipThreshold: 250,
  heroEyebrow: "INDUSTRIAL HARDWARE • BUILT FOR THE LONG TREK",
  heroSubtitle: "ToolTrek Hardware engineers battle-tested power tools, structural fasteners, and jobsite safety gear for crews who measure uptime in decades—not days.",
  heroWords: ["Power Tools", "Structural Fasteners", "Hydraulic Jacks", "Safety Gear", "Precision Lasers"],
  heroCtaPrimaryLabel: "Explore Full Catalog",
  heroCtaPrimaryHref: "products.html",
  heroCtaSecondaryLabel: "Build Custom Tool",
  heroCtaSecondaryHref: "#configurator",
  social: { facebook: "#", instagram: "#", linkedin: "#", twitter: "#", youtube: "#" }
};

const SEED_PRODUCTS = [
  { id: 1, sku: "TT-20VHD", name: "TrekDrive 20V Brushless Hammer Drill", slug: "trekdrive-20v-brushless-hammer-drill", cat: "power", catLabel: "Power Tools", price: 189.99, rating: 4.9, reviews: 312, stock: 84, badge: "HOT", badgeClass: "hot", icon: "drill", spec: "1,200 in-lbs • 20V Max", description: "Flagship brushless hammer drill built for heavy-duty framing and masonry.", featured: true, thumbnail: null, image: null, gallery: [], variants: [], specs: [{ label: "Voltage", value: "20V Max" }, { label: "Torque", value: "1,200 in-lbs" }, { label: "Chuck", value: "1/2\" Keyless" }, { label: "Warranty", value: "48 Months" }] },
  { id: 2, sku: "TT-RAT12", name: "TitanGrip 12-Pc Metric/SAE Ratchet Set", slug: "titangrip-12-pc-ratchet-set", cat: "hand", catLabel: "Hand Tools", price: 79.5, rating: 4.8, reviews: 198, stock: 120, badge: "TOP RATED", badgeClass: "", icon: "wrench", spec: "Chrome Vanadium • 72T", description: "Precision-forged ratchet set with 72-tooth low-profile head.", featured: true, thumbnail: null, image: null, gallery: [], variants: [], specs: [{ label: "Material", value: "Chrome Vanadium" }, { label: "Teeth", value: "72T" }, { label: "Pieces", value: "12" }, { label: "Drive", value: "1/4 & 3/8" }] },
  { id: 3, sku: "TT-AFM12", name: "AnchorForce M12 Structural Bolt Kit (50pk)", slug: "anchorforce-m12-bolt-kit", cat: "fasteners", catLabel: "Fasteners & Anchors", price: 42.0, rating: 4.9, reviews: 420, stock: 310, badge: "BULK", badgeClass: "new", icon: "bolt", spec: "Grade 10.9 • HDG Coated", description: "Hot-dip galvanized Grade 10.9 structural bolts for steel framing.", featured: true, thumbnail: null, image: null, gallery: [], variants: [], specs: [{ label: "Size", value: "M12" }, { label: "Grade", value: "10.9" }, { label: "Coating", value: "Hot-Dip Galvanized" }, { label: "Pack", value: "50 pcs" }] },
  { id: 4, sku: "TT-GLV5", name: "ArmorShield Pro Cut-Resistant Gloves", slug: "armorshield-pro-cut-resistant-gloves", cat: "safety", catLabel: "Safety & PPE", price: 24.99, rating: 4.7, reviews: 145, stock: 190, badge: "ANSI A5", badgeClass: "", icon: "glove", spec: "Level 5 Cut • Touchscreen", description: "ANSI A5 rated gloves with nitrile-foam palm and touchscreen fingertips.", featured: false, thumbnail: null, image: null, gallery: [], variants: [], specs: [{ label: "Cut Level", value: "ANSI A5" }, { label: "Coating", value: "Nitrile Foam" }, { label: "Touch", value: "Touchscreen" }, { label: "Pack", value: "1 Pair" }] },
  { id: 5, sku: "TT-JCK2T", name: "VortexLift 2-Ton Hydraulic Jack", slug: "vortexlift-2-ton-hydraulic-jack", cat: "hydraulics", catLabel: "Hydraulics & Lifting", price: 245.0, rating: 4.9, reviews: 88, stock: 26, badge: "HEAVY DUTY", badgeClass: "hot", icon: "jack", spec: "4,000 lbs • Dual Pump", description: "Dual-piston low-profile floor jack rated for 2 tons.", featured: true, thumbnail: null, image: null, gallery: [], variants: [], specs: [{ label: "Capacity", value: "4,000 lbs" }, { label: "Lift", value: "18.5\"" }, { label: "Pump", value: "Dual Pistons" }, { label: "Weight", value: "38 kg" }] },
  { id: 6, sku: "TT-LSR360", name: "LaserTrek 360° Green Cross-Line Level", slug: "lasertrek-360-green-cross-line-level", cat: "measuring", catLabel: "Measuring & Precision", price: 129.0, rating: 4.8, reviews: 230, stock: 64, badge: "PRECISION", badgeClass: "new", icon: "laser", spec: "±1/16\" • Self-Leveling", description: "Green 360° self-leveling laser with ±1/16-inch accuracy.", featured: false, thumbnail: null, image: null, gallery: [], variants: [], specs: [{ label: "Beam", value: "Green 360°" }, { label: "Accuracy", value: "±1/16\"" }, { label: "Range", value: "30m" }, { label: "Battery", value: "Li-ion" }] },
  { id: 7, sku: "TT-PC8", name: "Pneumatic PC Connector 8mm Series", slug: "pneumatic-pc-connector-8mm-series", cat: "pneumatics", catLabel: "Pneumatics & Fittings", price: 42.5, rating: 4.9, reviews: 264, stock: 310, badge: "SIZE SERIES", badgeClass: "new", icon: "bolt", spec: "Tube 8mm • 5 Thread Sizes • Push-to-Connect", description: "Nickel-plated brass push-to-connect PC series straight connector for 8mm polyurethane air tubing.", featured: true, thumbnail: null, image: null, gallery: [], specs: [{ label: "Tube OD", value: "8 mm" }, { label: "Body Material", value: "Nickel-Plated Brass" }, { label: "Working Pressure", value: "0–1.0 MPa (145 psi)" }, { label: "Temperature", value: "-20°C to +60°C" }, { label: "Seal", value: "NBR O-Ring" }], variants: [{ id: "PC8-5M", label: "PC 8-5M — 5mm Thread", price: 42.5, stock: 120, sku: "TT-PC8-5M" }, { id: "PC8-6M", label: "PC 8-6M — 6mm Thread", price: 44.0, stock: 95, sku: "TT-PC8-6M" }, { id: "PC8-01", label: "PC 8-01 — 1/8\" BSPT", price: 45.5, stock: 84, sku: "TT-PC8-01" }, { id: "PC8-02", label: "PC 8-02 — 1/4\" BSPT", price: 47.0, stock: 76, sku: "TT-PC8-02" }, { id: "PC8-03", label: "PC 8-03 — 3/8\" BSPT", price: 49.5, stock: 52, sku: "TT-PC8-03" }, { id: "PC8-04", label: "PC 8-04 — 1/2\" BSPT", price: 52.0, stock: 40, sku: "TT-PC8-04" }] },
  { id: 8, sku: "TT-PU8", name: "Polyurethane Air Hose 8mm Series", slug: "polyurethane-air-hose-8mm-series", cat: "pneumatics", catLabel: "Pneumatics & Fittings", price: 18.5, rating: 4.8, reviews: 142, stock: 275, badge: "LENGTH SERIES", badgeClass: "hot", icon: "jack", spec: "8mm ID • 10m / 50m / 100m Rolls", description: "Flexible high-visibility polyurethane air hose compatible with PC push-to-connect fittings.", featured: false, thumbnail: null, image: null, gallery: [], specs: [{ label: "Inner Diameter", value: "8 mm" }, { label: "Working Pressure", value: "1.0 MPa" }, { label: "Material", value: "Polyurethane (PU)" }], variants: [{ id: "PU8-10", label: "10m Roll", price: 18.5, stock: 150, sku: "TT-PU8-10" }, { id: "PU8-50", label: "50m Roll", price: 52.0, stock: 80, sku: "TT-PU8-50" }, { id: "PU8-100", label: "100m Roll", price: 89.0, stock: 45, sku: "TT-PU8-100" }] },
  { id: 9, sku: "TT-QC4", name: "Pneumatic Quick Coupler Set (4pc)", slug: "pneumatic-quick-coupler-set-4pc", cat: "pneumatics", catLabel: "Pneumatics & Fittings", price: 34.5, rating: 4.8, reviews: 96, stock: 140, badge: "TOP RATED", badgeClass: "", icon: "wrench", spec: "1/4\" BSP • Steel Body", description: "Hardened steel quick-release air coupler set for workshop compressors and pneumatic tools.", featured: false, thumbnail: null, image: null, gallery: [], variants: [], specs: [{ label: "Thread", value: "1/4\" BSP" }, { label: "Material", value: "Hardened Steel" }, { label: "Pieces", value: "4" }] }
];

/* ---------- First-Run Migration / Seeding ---------- */
function importProducts(list) {
  const insertProduct = db.prepare(`
    INSERT INTO products (sku, name, slug, category_slug, category_label, price, compare_at_price,
      rating, reviews, stock, badge, badge_class, icon, spec, description, featured, thumbnail, created_at, updated_at)
    VALUES (@sku, @name, @slug, @category_slug, @category_label, @price, @compare_at_price,
      @rating, @reviews, @stock, @badge, @badge_class, @icon, @spec, @description, @featured, @thumbnail, @created_at, @updated_at)
  `);
  const insertVariant = db.prepare(`
    INSERT INTO product_variants (product_id, variant_code, label, price, stock, sku, image, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertImage = db.prepare(`INSERT INTO product_images (product_id, url, sort_order) VALUES (?, ?, ?)`);
  const insertSpec = db.prepare(`INSERT INTO product_specs (product_id, label, value, sort_order) VALUES (?, ?, ?, ?)`);

  const tx = db.transaction(() => {
    list.forEach((p, idx) => {
      const thumb = p.thumbnail || p.image || null;
      const res = insertProduct.run({
        sku: p.sku || null,
        name: p.name || 'Unnamed Product',
        slug: p.slug ? slugify(p.slug) : slugify(p.name || `product-${idx}`),
        category_slug: p.cat || 'power',
        category_label: p.catLabel || 'Industrial',
        price: Number(p.price) || 0,
        compare_at_price: p.compareAtPrice ? Number(p.compareAtPrice) : null,
        rating: Number(p.rating) || 4.8,
        reviews: Number(p.reviews) || 0,
        stock: Number(p.stock) || 0,
        badge: p.badge || '',
        badge_class: p.badgeClass || '',
        icon: p.icon || 'drill',
        spec: p.spec || '',
        description: p.description || '',
        featured: p.featured ? 1 : 0,
        thumbnail: thumb,
        created_at: p.createdAt || nowIso(),
        updated_at: p.updatedAt || nowIso()
      });
      const pid = res.lastInsertRowid;

      (p.variants || []).forEach((v, i) => {
        insertVariant.run(
          pid,
          String(v.id || v.sku || v.label || `v${i + 1}`).trim(),
          String(v.label || v.id || `Option ${i + 1}`).trim(),
          Number(v.price) || 0,
          Number(v.stock) || 0,
          v.sku || '',
          v.image || null,
          i
        );
      });

      const gallery = Array.isArray(p.gallery) ? p.gallery : (p.images || []);
      gallery.forEach((url, i) => insertImage.run(pid, url, i));

      (p.specs || []).forEach((s, i) => {
        if (s && s.label != null && s.value != null) {
          insertSpec.run(pid, String(s.label), String(s.value), i);
        }
      });
    });
  });
  tx();
}

function importCategories(list) {
  const stmt = db.prepare(`
    INSERT INTO categories (name, slug, icon, description, count_text, thumbnail, sort_order, featured, created_at)
    VALUES (@name, @slug, @icon, @description, @count_text, @thumbnail, @sort_order, @featured, @created_at)
  `);
  const tx = db.transaction(() => {
    list.forEach((c, idx) => {
      stmt.run({
        name: c.name || 'Category',
        slug: c.slug ? slugify(c.slug) : slugify(c.name || `category-${idx}`),
        icon: c.icon || '🔩',
        description: c.description || '',
        count_text: c.count || 'In Stock',
        thumbnail: c.thumbnail || null,
        sort_order: Number(c.order) || idx + 1,
        featured: c.featured === false ? 0 : 1,
        created_at: c.createdAt || nowIso()
      });
    });
  });
  tx();
}

function importUsers(list) {
  const stmt = db.prepare(`INSERT INTO users (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)`);
  const tx = db.transaction(() => {
    list.forEach(u => {
      stmt.run(u.username, u.passwordHash, u.role || 'admin', u.createdAt || nowIso());
    });
  });
  tx();
}

function importSettings(obj) {
  db.prepare('INSERT INTO settings (id, json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json')
    .run(JSON.stringify(obj || {}));
}

function importOrders(list) {
  const insertOrder = db.prepare(`
    INSERT INTO orders (order_number, customer_name, customer_email, customer_phone, customer_company, customer_address,
      subtotal, shipping, discount, total, status, payment_status, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertItem = db.prepare(`
    INSERT INTO order_items (order_id, product_id, variant_code, name, sku, variant_label, price, qty, image)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const tx = db.transaction(() => {
    list.forEach(o => {
      const c = o.customer || {};
      const res = insertOrder.run(
        o.orderNumber || `TT-LEGACY-${Date.now()}`,
        c.name || 'Unknown', c.email || '', c.phone || '', c.company || '', c.address || '',
        Number(o.subtotal) || 0, Number(o.shipping) || 0, Number(o.discount) || 0, Number(o.total) || 0,
        o.status || 'pending', o.paymentStatus || 'unpaid', o.notes || '',
        o.createdAt || nowIso(), o.updatedAt || nowIso()
      );
      const oid = res.lastInsertRowid;
      (o.items || []).forEach(it => {
        insertItem.run(
          oid,
          it.id != null ? Number(it.id) : null,
          it.variantId ? String(it.variantId) : null,
          it.name || 'Item',
          it.sku || '',
          it.variant || '',
          Number(it.price) || 0,
          Number(it.qty) || 1,
          it.image || null
        );
      });
    });
  });
  tx();
}

function importQuotes(list) {
  const stmt = db.prepare(`INSERT INTO quotes (company, contact, message, created_at) VALUES (?, ?, ?, ?)`);
  const tx = db.transaction(() => {
    list.forEach(q => stmt.run(q.company || '', q.contact || '', q.message || '', q.createdAt || nowIso()));
  });
  tx();
}

function runMigration() {
  const productCount = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
  if (productCount > 0) return; // already populated

  console.log('\n📦 Empty database detected — running first-time migration / seed…');

  // Products — prefer existing JSON, fall back to seed
  if (fs.existsSync(PRODUCTS_FILE)) {
    const list = readJSON(PRODUCTS_FILE, []);
    if (list.length) {
      importProducts(list);
      console.log(`   ✓ Imported ${list.length} products from products.json`);
    } else {
      importProducts(SEED_PRODUCTS);
      console.log(`   ✓ Seeded ${SEED_PRODUCTS.length} default products`);
    }
  } else {
    importProducts(SEED_PRODUCTS);
    console.log(`   ✓ Seeded ${SEED_PRODUCTS.length} default products`);
  }

  // Categories
  if (fs.existsSync(CATEGORIES_FILE)) {
    const list = readJSON(CATEGORIES_FILE, []);
    if (list.length) {
      importCategories(list);
      console.log(`   ✓ Imported ${list.length} categories from categories.json`);
    } else {
      importCategories(SEED_CATEGORIES);
      console.log(`   ✓ Seeded ${SEED_CATEGORIES.length} default categories`);
    }
  } else {
    importCategories(SEED_CATEGORIES);
    console.log(`   ✓ Seeded ${SEED_CATEGORIES.length} default categories`);
  }

  // Users
  if (fs.existsSync(USERS_FILE)) {
    const list = readJSON(USERS_FILE, []);
    if (list.length) {
      importUsers(list);
      console.log(`   ✓ Imported ${list.length} admin users from users.json`);
    }
  } else {
    const defaultPass = process.env.ADMIN_PASSWORD || 'tooltrek2026';
    const hash = bcrypt.hashSync(defaultPass, 10);
    importUsers([{ username: 'admin', passwordHash: hash, role: 'admin', createdAt: nowIso() }]);
    console.log(`   ⚠️  Seeded admin user: admin / ${defaultPass}`);
    if (defaultPass === 'tooltrek2026') console.log('   Change this password immediately in Admin → Settings → Security!');
  }
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    const defaultPass = process.env.ADMIN_PASSWORD || 'tooltrek2026';
    const hash = bcrypt.hashSync(defaultPass, 10);
    importUsers([{ username: 'admin', passwordHash: hash, role: 'admin', createdAt: nowIso() }]);
    console.log(`   ⚠️  Seeded fallback admin user: admin / ${defaultPass}`);
  }

  // Settings
  if (fs.existsSync(SETTINGS_FILE)) {
    const obj = readJSON(SETTINGS_FILE, {});
    importSettings(obj && typeof obj === 'object' ? obj : SEED_SETTINGS);
    console.log(`   ✓ Imported site settings`);
  } else {
    importSettings(SEED_SETTINGS);
    console.log(`   ✓ Seeded default site settings`);
  }

  // Orders
  if (fs.existsSync(ORDERS_FILE)) {
    const list = readJSON(ORDERS_FILE, []);
    if (list.length) {
      importOrders(list);
      console.log(`   ✓ Imported ${list.length} historical orders`);
    }
  }

  // Quotes
  if (fs.existsSync(QUOTES_FILE)) {
    const list = readJSON(QUOTES_FILE, []);
    if (list.length) {
      importQuotes(list);
      console.log(`   ✓ Imported ${list.length} quote requests`);
    }
  }

  console.log('📦 Migration complete. JSON files are now ignored.\n');
}

runMigration();

/* ---------- DB Read/Write Helpers ---------- */
function getSettings() {
  const row = db.prepare('SELECT json FROM settings WHERE id = 1').get();
  if (!row) return {};
  try { return JSON.parse(row.json); }
  catch { return {}; }
}
function setSettings(obj) {
  db.prepare('INSERT INTO settings (id, json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json')
    .run(JSON.stringify(obj));
}

function hydrateProduct(row) {
  if (!row) return null;
  const variants = db.prepare('SELECT * FROM product_variants WHERE product_id = ? ORDER BY sort_order, rowid').all(row.id);
  const images = db.prepare('SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order, rowid').all(row.id);
  const specs = db.prepare('SELECT label, value FROM product_specs WHERE product_id = ? ORDER BY sort_order, rowid').all(row.id);

  return {
    id: row.id,
    sku: row.sku || '',
    name: row.name,
    slug: row.slug,
    cat: row.category_slug,
    catLabel: row.category_label,
    price: row.price,
    compareAtPrice: row.compare_at_price,
    rating: row.rating,
    reviews: row.reviews,
    stock: row.stock,
    badge: row.badge || '',
    badgeClass: row.badge_class || '',
    icon: row.icon || 'drill',
    spec: row.spec || '',
    description: row.description || '',
    featured: !!row.featured,
    thumbnail: row.thumbnail || null,
    image: row.thumbnail || null,
    gallery: images.map(i => i.url),
    specs: specs.map(s => ({ label: s.label, value: s.value })),
    variants: variants.map(v => ({
      id: v.variant_code,
      label: v.label,
      price: v.price,
      stock: v.stock,
      sku: v.sku || '',
      image: v.image || null
    })),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function hydrateCategory(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    icon: row.icon || '🔩',
    description: row.description || '',
    count: row.count_text || 'In Stock',
    order: row.sort_order,
    featured: !!row.featured,
    thumbnail: row.thumbnail || null,
    createdAt: row.created_at
  };
}

function hydrateOrder(row) {
  if (!row) return null;
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id').all(row.id);
  return {
    id: row.id,
    orderNumber: row.order_number,
    customer: {
      name: row.customer_name,
      email: row.customer_email,
      phone: row.customer_phone || '',
      company: row.customer_company || '',
      address: row.customer_address || ''
    },
    items: items.map(it => ({
      id: it.product_id,
      variantId: it.variant_code,
      name: it.name,
      sku: it.sku || '',
      variant: it.variant_label || '',
      price: it.price,
      qty: it.qty,
      image: it.image || null
    })),
    subtotal: row.subtotal,
    shipping: row.shipping,
    discount: row.discount,
    total: row.total,
    status: row.status,
    paymentStatus: row.payment_status,
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function hydrateQuote(row) {
  if (!row) return null;
  return {
    id: row.id,
    company: row.company || '',
    contact: row.contact || '',
    message: row.message || '',
    createdAt: row.created_at
  };
}

function nextOrderNumber() {
  const year = new Date().getFullYear();
  const prefix = `TT-${year}-`;
  const row = db.prepare(
    "SELECT order_number FROM orders WHERE order_number LIKE ? ORDER BY order_number DESC LIMIT 1"
  ).get(prefix + '%');
  let next = 1;
  if (row) {
    const n = parseInt(row.order_number.slice(prefix.length), 10);
    if (!isNaN(n)) next = n + 1;
  }
  return prefix + String(next).padStart(4, '0');
}

/* ---------- Uploads (unchanged from JSON version) ---------- */
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    cb(null, `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif|svg\+xml)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  }
});

/* ---------- Middleware ---------- */
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/* ---------- Health ---------- */
app.get('/api/health', (req, res) => {
  const stats = {
    products: db.prepare('SELECT COUNT(*) AS c FROM products').get().c,
    categories: db.prepare('SELECT COUNT(*) AS c FROM categories').get().c,
    orders: db.prepare('SELECT COUNT(*) AS c FROM orders').get().c
  };
  res.json({ ok: true, service: 'TOOLTREK HARDWARE backend', db: 'sqlite', stats, time: new Date().toISOString() });
});

/* ---------- SEO Routes ---------- */
app.get('/robots.txt', (req, res) => {
  const s = getSettings();
  const base = (s.canonicalBase || `http://localhost:${PORT}`).replace(/\/$/, '');
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /admin.html\nDisallow: /api/\nDisallow: /uploads/\n\nSitemap: ${base}/sitemap.xml\n`
  );
});

app.get('/sitemap.xml', (req, res) => {
  const s = getSettings();
  const base = (s.canonicalBase || `http://localhost:${PORT}`).replace(/\/$/, '');
  const products = db.prepare('SELECT id, sku, updated_at FROM products ORDER BY id').all();
  const categories = db.prepare('SELECT slug FROM categories ORDER BY sort_order').all();
  const today = new Date().toISOString().slice(0, 10);
  const staticPages = ['', 'products.html', 'about.html', 'contact.html'];

  const urls = staticPages.map(p =>
    `<url><loc>${base}/${p}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>${p === '' ? '1.0' : '0.8'}</priority></url>`
  );

  categories.forEach(c => {
    urls.push(`<url><loc>${base}/products.html?cat=${encodeURIComponent(c.slug)}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.7</priority></url>`);
  });

  products.forEach(p => {
    const key = encodeURIComponent(p.sku || p.id);
    urls.push(`<url><loc>${base}/product/${key}</loc><lastmod>${(p.updated_at || today).slice(0, 10)}</lastmod><changefreq>weekly</changefreq><priority>0.6</priority></url>`);
  });

  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`
  );
});

/* ---------- Server-rendered Product Page ---------- */
app.get('/product/:key', (req, res) => {
  let key = req.params.key;
  try { key = decodeURIComponent(key); } catch {}
  const row = db.prepare(
    'SELECT * FROM products WHERE CAST(id AS TEXT) = ? OR LOWER(sku) = LOWER(?) OR LOWER(slug) = LOWER(?) LIMIT 1'
  ).get(key, key, key);
  if (!row) return res.status(404).send('Product not found');

  const p = hydrateProduct(row);
  const s = getSettings();
  const base = (s.canonicalBase || `http://localhost:${PORT}`).replace(/\/$/, '');
  const productFile = path.join(FRONTEND_DIR, 'product.html');
  if (!fs.existsSync(productFile)) return res.status(404).send('Product page not found');

  let html = fs.readFileSync(productFile, 'utf8');
  const title = `${p.name} — ${s.siteName || 'TOOLTREK HARDWARE'}`;
  const desc = (p.description || `Buy ${p.name} online at ToolTrek Hardware.`).replace(/"/g, '&quot;');
  const rawImg = p.thumbnail || '/assets/logo-badge.svg';
  const img = rawImg.startsWith('http') ? rawImg : `${base}${rawImg}`;
  const url = `${base}/product/${encodeURIComponent(p.sku || p.id)}`;

  const offers = (p.variants && p.variants.length)
    ? {
        "@type": "AggregateOffer",
        "priceCurrency": "USD",
        "lowPrice": Math.min(...p.variants.map(v => Number(v.price) || 0)),
        "highPrice": Math.max(...p.variants.map(v => Number(v.price) || 0)),
        "offerCount": p.variants.length,
        "availability": "https://schema.org/InStock"
      }
    : {
        "@type": "Offer",
        "priceCurrency": "USD",
        "price": Number(p.price) || 0,
        "availability": "https://schema.org/InStock",
        "url": url
      };

  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    "name": p.name,
    "sku": p.sku || "",
    "description": p.description || "",
    "image": [img],
    "brand": { "@type": "Brand", "name": "TOOLTREK HARDWARE" },
    "aggregateRating": {
      "@type": "AggregateRating",
      "ratingValue": Number(p.rating) || 4.8,
      "reviewCount": Number(p.reviews) || 1
    },
    "offers": offers
  };

  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`);
  html = html.replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${desc}" />`);
  html = html.replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${url}" />`);
  html = html.replace(/<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${title.replace(/"/g, '&quot;')}" />`);
  html = html.replace(/<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${desc}" />`);
  html = html.replace(/<meta property="og:url" content="[^"]*"\s*\/?>/, `<meta property="og:url" content="${url}" />`);
  html = html.replace(/<meta property="og:image" content="[^"]*"\s*\/?>/, `<meta property="og:image" content="${img}" />`);
  html = html.replace('<!-- PRODUCT_JSONLD -->', `<script id="pdpJsonLd" type="application/ld+json">${JSON.stringify(ld)}</script>`);

  res.type('html').send(html);
});

/* ---------- Static Frontend ---------- */
app.use(express.static(FRONTEND_DIR));

/* ---------- AUTH ---------- */
app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
  const token = jwt.sign({ sub: user.id, username: user.username, role: user.role || 'admin' }, JWT_SECRET, { expiresIn: TOKEN_EXPIRY });
  res.json({ token, user: { id: user.id, username: user.username, role: user.role || 'admin' } });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: { id: req.user.sub, username: req.user.username, role: req.user.role } });
});

app.post('/api/auth/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || newPassword.length < 6) {
    return res.status(400).json({ error: 'Provide current password and new password (min 6 chars)' });
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.sub);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const ok = await bcrypt.compare(currentPassword, user.password_hash);
  if (!ok) return res.status(400).json({ error: 'Current password incorrect' });
  const newHash = await bcrypt.hash(newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, user.id);
  res.json({ success: true });
});

/* ---------- SETTINGS ---------- */
app.get('/api/settings', (req, res) => res.json(getSettings()));

app.put('/api/settings', requireAuth, (req, res) => {
  const current = getSettings();
  const updated = { ...current, ...(req.body || {}) };
  setSettings(updated);
  res.json(updated);
});

/* ---------- CATEGORIES ---------- */
app.get('/api/categories', (req, res) => {
  const rows = db.prepare('SELECT * FROM categories ORDER BY sort_order, id').all();
  res.json(rows.map(hydrateCategory));
});

app.post('/api/categories', requireAuth, upload.single('thumbnail'), (req, res) => {
  const b = req.body;
  const thumb = req.file ? `/uploads/${req.file.filename}` : (b.thumbnail || null);
  const info = db.prepare(`
    INSERT INTO categories (name, slug, icon, description, count_text, thumbnail, sort_order, featured, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    b.name || 'New Category',
    slugify(b.slug || b.name || 'category'),
    b.icon || '🔩',
    b.description || '',
    b.count || 'In Stock',
    thumb,
    Number(b.order) || (db.prepare('SELECT COUNT(*) AS c FROM categories').get().c + 1),
    b.featured === 'false' ? 0 : 1,
    nowIso()
  );
  const row = db.prepare('SELECT * FROM categories WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(hydrateCategory(row));
});

app.put('/api/categories/:id', requireAuth, upload.single('thumbnail'), (req, res) => {
  const id = Number(req.params.id);
  const old = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!old) return res.status(404).json({ error: 'Category not found' });

  const b = req.body;
  const removeThumb = b.removeThumbnail === 'true';
  let thumb = old.thumbnail || null;
  if (removeThumb && !req.file) { deleteFileIfExists(thumb); thumb = null; }
  if (req.file) { deleteFileIfExists(old.thumbnail); thumb = `/uploads/${req.file.filename}`; }

  db.prepare(`
    UPDATE categories SET name = ?, slug = ?, icon = ?, description = ?, count_text = ?, sort_order = ?, featured = ?, thumbnail = ?
    WHERE id = ?
  `).run(
    b.name ?? old.name,
    b.slug ? slugify(b.slug) : (b.name ? slugify(b.name) : old.slug),
    b.icon ?? old.icon,
    b.description ?? old.description,
    b.count ?? old.count_text,
    b.order !== undefined ? Number(b.order) : old.sort_order,
    b.featured !== undefined ? (b.featured === 'true' || b.featured === true ? 1 : 0) : old.featured,
    thumb,
    id
  );
  const row = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  res.json(hydrateCategory(row));
});

app.delete('/api/categories/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const cat = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!cat) return res.status(404).json({ error: 'Category not found' });
  deleteFileIfExists(cat.thumbnail);
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  res.json({ success: true });
});

/* ---------- PRODUCTS ---------- */
app.get('/api/products', (req, res) => {
  const rows = db.prepare('SELECT * FROM products ORDER BY id DESC').all();
  res.json(rows.map(hydrateProduct));
});

app.get('/api/products/:id', (req, res) => {
  const key = req.params.id;
  const row = db.prepare(
    'SELECT * FROM products WHERE CAST(id AS TEXT) = ? OR LOWER(sku) = LOWER(?) LIMIT 1'
  ).get(key, key);
  if (!row) return res.status(404).json({ error: 'Product not found' });
  res.json(hydrateProduct(row));
});

app.post('/api/products', requireAuth,
  upload.fields([{ name: 'thumbnail', maxCount: 1 }, { name: 'gallery', maxCount: 12 }]),
  (req, res) => {
    const b = req.body;
    const thumbFile = req.files?.thumbnail?.[0];
    const galleryFiles = req.files?.gallery || [];
    const thumb = thumbFile ? `/uploads/${thumbFile.filename}` : (b.thumbnail || b.image || null);
    let existingGallery = [];
    if (b.existingGallery) { try { existingGallery = JSON.parse(b.existingGallery); } catch {} }
    const galleryFilesArr = [...existingGallery, ...galleryFiles.map(f => `/uploads/${f.filename}`)];
    const variants = sanitizeVariants(b.variants);
    let specs = [];
    if (b.specs) { try { specs = typeof b.specs === 'string' ? JSON.parse(b.specs) : b.specs; } catch { specs = []; } }

    const created = nowIso();
    const tx = db.transaction(() => {
      const info = db.prepare(`
        INSERT INTO products (sku, name, slug, category_slug, category_label, price, compare_at_price, rating, reviews, stock,
          badge, badge_class, icon, spec, description, featured, thumbnail, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        b.sku || `TT-${Date.now().toString().slice(-6)}`,
        b.name || 'Unnamed Industrial Product',
        slugify(b.slug || b.name || 'product'),
        b.cat || 'power',
        b.catLabel || 'Industrial',
        Number(b.price) || 0,
        b.compareAtPrice ? Number(b.compareAtPrice) : null,
        Number(b.rating) || 4.8,
        Number(b.reviews) || 0,
        Number(b.stock) || 0,
        b.badge || '',
        b.badgeClass || '',
        b.icon || 'drill',
        b.spec || '',
        b.description || '',
        b.featured === 'true' || b.featured === true ? 1 : 0,
        thumb, created, created
      );
      const pid = info.lastInsertRowid;

      variants.forEach((v, i) => {
        db.prepare(`INSERT INTO product_variants (product_id, variant_code, label, price, stock, sku, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(pid, v.id, v.label, v.price, v.stock, v.sku, v.image, i);
      });
      galleryFilesArr.forEach((url, i) => {
        db.prepare('INSERT INTO product_images (product_id, url, sort_order) VALUES (?, ?, ?)').run(pid, url, i);
      });
      if (Array.isArray(specs)) {
        specs.forEach((s, i) => {
          if (s && s.label != null && s.value != null) {
            db.prepare('INSERT INTO product_specs (product_id, label, value, sort_order) VALUES (?, ?, ?, ?)').run(pid, String(s.label), String(s.value), i);
          }
        });
      }
      return pid;
    });

    const pid = tx();
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(pid);
    res.status(201).json(hydrateProduct(row));
  }
);

app.put('/api/products/:id', requireAuth,
  upload.fields([{ name: 'thumbnail', maxCount: 1 }, { name: 'gallery', maxCount: 12 }]),
  (req, res) => {
    const id = Number(req.params.id);
    const old = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!old) return res.status(404).json({ error: 'Product not found' });

    const b = req.body;
    const newThumbFile = req.files?.thumbnail?.[0];
    const newGalleryFiles = req.files?.gallery || [];
    const removeThumb = b.removeThumbnail === 'true';

    let thumb = old.thumbnail || null;
    if (removeThumb && !newThumbFile) { deleteFileIfExists(thumb); thumb = null; }
    if (newThumbFile) { deleteFileIfExists(old.thumbnail); thumb = `/uploads/${newThumbFile.filename}`; }

    const oldGallery = db.prepare('SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order').all(id).map(r => r.url);
    let keepGallery = [...oldGallery];
    if (b.existingGallery !== undefined) {
      try {
        const keep = JSON.parse(b.existingGallery);
        if (Array.isArray(keep)) {
          oldGallery.filter(g => !keep.includes(g)).forEach(deleteFileIfExists);
          keepGallery = keep;
        }
      } catch {}
    }
    const gallery = [...keepGallery, ...newGalleryFiles.map(f => `/uploads/${f.filename}`)];

    const variants = b.variants !== undefined ? sanitizeVariants(b.variants) : null;
    let specs = null;
    if (b.specs !== undefined) {
      try { specs = typeof b.specs === 'string' ? JSON.parse(b.specs) : b.specs; } catch { specs = null; }
    }

    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE products SET name = ?, slug = ?, sku = ?, category_slug = ?, category_label = ?, price = ?, compare_at_price = ?,
          rating = ?, reviews = ?, stock = ?, badge = ?, badge_class = ?, icon = ?, spec = ?, description = ?,
          featured = ?, thumbnail = ?, updated_at = ?
        WHERE id = ?
      `).run(
        b.name ?? old.name,
        b.slug ? slugify(b.slug) : (b.name ? slugify(b.name) : old.slug),
        b.sku ?? old.sku,
        b.cat ?? old.category_slug,
        b.catLabel ?? old.category_label,
        b.price !== undefined ? Number(b.price) : old.price,
        b.compareAtPrice ? Number(b.compareAtPrice) : (b.compareAtPrice === '' ? null : old.compare_at_price),
        b.rating !== undefined ? Number(b.rating) : old.rating,
        b.reviews !== undefined ? Number(b.reviews) : old.reviews,
        b.stock !== undefined ? Number(b.stock) : old.stock,
        b.badge ?? old.badge,
        b.badgeClass ?? old.badge_class,
        b.icon ?? old.icon,
        b.spec ?? old.spec,
        b.description ?? old.description,
        b.featured !== undefined ? (b.featured === 'true' || b.featured === true ? 1 : 0) : old.featured,
        thumb,
        nowIso(),
        id
      );

      if (variants !== null) {
        db.prepare('DELETE FROM product_variants WHERE product_id = ?').run(id);
        variants.forEach((v, i) => {
          db.prepare(`INSERT INTO product_variants (product_id, variant_code, label, price, stock, sku, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
            .run(id, v.id, v.label, v.price, v.stock, v.sku, v.image, i);
        });
      }

      db.prepare('DELETE FROM product_images WHERE product_id = ?').run(id);
      gallery.forEach((url, i) => {
        db.prepare('INSERT INTO product_images (product_id, url, sort_order) VALUES (?, ?, ?)').run(id, url, i);
      });

      if (specs !== null) {
        db.prepare('DELETE FROM product_specs WHERE product_id = ?').run(id);
        if (Array.isArray(specs)) {
          specs.forEach((s, i) => {
            if (s && s.label != null && s.value != null) {
              db.prepare('INSERT INTO product_specs (product_id, label, value, sort_order) VALUES (?, ?, ?, ?)').run(id, String(s.label), String(s.value), i);
            }
          });
        }
      }
    });
    tx();

    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    res.json(hydrateProduct(row));
  }
);

app.delete('/api/products/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const p = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!p) return res.status(404).json({ error: 'Product not found' });
  deleteFileIfExists(p.thumbnail);
  db.prepare('SELECT url FROM product_images WHERE product_id = ?').all(id).forEach(r => deleteFileIfExists(r.url));
  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  res.json({ success: true });
});

/* ---------- ORDERS ---------- */
const createOrderTx = db.transaction((payload) => {
  const items = payload.items;
  const customer = payload.customer;
  const settings = getSettings();
  const threshold = Number(settings.freeShipThreshold) || 250;

  const subtotal = items.reduce((s, i) => s + Number(i.price) * Number(i.qty), 0);
  const shipping = subtotal >= threshold ? 0 : 25;
  const discount = Number(payload.discount) || 0;
  const total = Math.max(0, subtotal + shipping - discount);

  const orderNumber = nextOrderNumber();
  const created = nowIso();

  const info = db.prepare(`
    INSERT INTO orders (order_number, customer_name, customer_email, customer_phone, customer_company, customer_address,
      subtotal, shipping, discount, total, status, payment_status, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'unpaid', ?, ?, ?)
  `).run(
    orderNumber,
    customer.name, customer.email, customer.phone || '', customer.company || '', customer.address || '',
    subtotal, shipping, discount, total,
    payload.notes || '', created, created
  );
  const orderId = info.lastInsertRowid;

  const insertItem = db.prepare(`
    INSERT INTO order_items (order_id, product_id, variant_code, name, sku, variant_label, price, qty, image)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const decVariant = db.prepare('UPDATE product_variants SET stock = MAX(0, stock - ?) WHERE product_id = ? AND variant_code = ?');
  const decProduct = db.prepare('UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?');

  for (const it of items) {
    const pid = it.id != null ? Number(it.id) : null;
    const vcode = it.variantId ? String(it.variantId) : null;
    insertItem.run(
      orderId, pid, vcode,
      it.name || 'Item',
      it.sku || '',
      it.variant || '',
      Number(it.price) || 0,
      Number(it.qty) || 1,
      it.image || null
    );
    if (pid) {
      if (vcode) {
        decVariant.run(Number(it.qty) || 1, pid, vcode);
      } else {
        decProduct.run(Number(it.qty) || 1, pid);
      }
    }
  }

  return hydrateOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId));
});

app.post('/api/orders', (req, res) => {
  const b = req.body || {};
  const items = Array.isArray(b.items) ? b.items.filter(i => i && i.price != null && i.qty > 0) : [];
  if (!items.length) return res.status(400).json({ error: 'Order has no items' });
  const customer = b.customer || {};
  if (!customer.name || !customer.email) return res.status(400).json({ error: 'Customer name and email required' });

  try {
    const order = createOrderTx({ items, customer, discount: b.discount, notes: b.notes });
    res.status(201).json({ success: true, order });
  } catch (err) {
    console.error('[createOrder]', err);
    res.status(500).json({ error: 'Could not create order' });
  }
});

app.get('/api/orders', requireAuth, (req, res) => {
  const { status } = req.query;
  let rows;
  if (status) {
    rows = db.prepare('SELECT * FROM orders WHERE status = ? ORDER BY id DESC').all(status);
  } else {
    rows = db.prepare('SELECT * FROM orders ORDER BY id DESC').all();
  }
  res.json(rows.map(hydrateOrder));
});

app.get('/api/orders/:id', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Order not found' });
  res.json(hydrateOrder(row));
});

app.put('/api/orders/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const old = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!old) return res.status(404).json({ error: 'Order not found' });
  const b = req.body || {};
  const allowedStatus = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
  const allowedPay = ['unpaid', 'paid', 'refunded'];

  db.prepare('UPDATE orders SET status = ?, payment_status = ?, notes = ?, updated_at = ? WHERE id = ?').run(
    allowedStatus.includes(b.status) ? b.status : old.status,
    allowedPay.includes(b.paymentStatus) ? b.paymentStatus : old.payment_status,
    b.notes !== undefined ? b.notes : old.notes,
    nowIso(),
    id
  );
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  res.json(hydrateOrder(row));
});

app.delete('/api/orders/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const old = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!old) return res.status(404).json({ error: 'Order not found' });
  db.prepare('DELETE FROM orders WHERE id = ?').run(id);
  res.json({ success: true });
});

/* ---------- QUOTES ---------- */
app.post('/api/quotes', (req, res) => {
  const b = req.body || {};
  const info = db.prepare('INSERT INTO quotes (company, contact, message, created_at) VALUES (?, ?, ?, ?)').run(
    b.company || '', b.contact || '', b.message || '', nowIso()
  );
  const row = db.prepare('SELECT * FROM quotes WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ success: true, quote: hydrateQuote(row) });
});

app.get('/api/quotes', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM quotes ORDER BY id DESC').all();
  res.json(rows.map(hydrateQuote));
});

app.delete('/api/quotes/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const old = db.prepare('SELECT * FROM quotes WHERE id = ?').get(id);
  if (!old) return res.status(404).json({ error: 'Quote not found' });
  db.prepare('DELETE FROM quotes WHERE id = ?').run(id);
  res.json({ success: true });
});

/* ---------- 404 for unknown /api routes ---------- */
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found', path: req.originalUrl });
});

/* ---------- Boot ---------- */
app.listen(PORT, () => {
  const stats = {
    products: db.prepare('SELECT COUNT(*) AS c FROM products').get().c,
    categories: db.prepare('SELECT COUNT(*) AS c FROM categories').get().c,
    orders: db.prepare('SELECT COUNT(*) AS c FROM orders').get().c,
    users: db.prepare('SELECT COUNT(*) AS c FROM users').get().c
  };
  console.log(`\n⚡ TOOLTREK HARDWARE server running (SQLite):`);
  console.log(`   Storefront:  http://localhost:${PORT}`);
  console.log(`   Products:    http://localhost:${PORT}/products.html`);
  console.log(`   PC8 Demo:    http://localhost:${PORT}/product/TT-PC8`);
  console.log(`   Admin Login: http://localhost:${PORT}/admin/login.html`);
  console.log(`   API Health:  http://localhost:${PORT}/api/health`);
  console.log(`   Database:    ${DB_FILE} (driver: ${DB_SOURCE})`);
  console.log(`   Records:     ${stats.products} products, ${stats.categories} categories, ${stats.orders} orders, ${stats.users} users\n`);
});