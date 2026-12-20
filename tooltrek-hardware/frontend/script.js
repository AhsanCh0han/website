/* ============================================================
   TOOLTREK HARDWARE v3.2 — Frontend Interactive Engine
   - Fixed wide navbar search (no more modal)
   - Real-time results: image left | name center | price right
   - Fallback exception handling throughout
   ============================================================ */

const FALLBACK_PRODUCTS = [
  { id: 1, sku: "TT-20VHD", name: "TrekDrive 20V Brushless Hammer Drill", cat: "power", catLabel: "Power Tools", price: 189.99, rating: 4.9, reviews: 312, stock: 84, badge: "HOT", badgeClass: "hot", icon: "drill", spec: "1,200 in-lbs • 20V Max", featured: true, thumbnail: null, image: null, variants: [], specs: [{label:"Voltage",value:"20V Max"},{label:"Torque",value:"1,200 in-lbs"},{label:"Chuck",value:'1/2" Keyless'},{label:"Warranty",value:"48 Months"}] },
  { id: 2, sku: "TT-RAT12", name: "TitanGrip 12-Pc Metric/SAE Ratchet Set", cat: "hand", catLabel: "Hand Tools", price: 79.5, rating: 4.8, reviews: 198, stock: 120, badge: "TOP RATED", badgeClass: "", icon: "wrench", spec: "Chrome Vanadium • 72T", featured: true, thumbnail: null, image: null, variants: [], specs: [{label:"Material",value:"Chrome Vanadium"},{label:"Teeth",value:"72T"},{label:"Pieces",value:"12"},{label:"Drive",value:"1/4 & 3/8"}] },
  { id: 3, sku: "TT-AFM12", name: "AnchorForce M12 Structural Bolt Kit (50pk)", cat: "fasteners", catLabel: "Fasteners & Anchors", price: 42.0, rating: 4.9, reviews: 420, stock: 310, badge: "BULK", badgeClass: "new", icon: "bolt", spec: "Grade 10.9 • HDG Coated", featured: true, thumbnail: null, image: null, variants: [], specs: [{label:"Size",value:"M12"},{label:"Grade",value:"10.9"},{label:"Coating",value:"Hot-Dip Galvanized"},{label:"Pack",value:"50 pcs"}] },
  { id: 4, sku: "TT-GLV5", name: "ArmorShield Pro Cut-Resistant Gloves", cat: "safety", catLabel: "Safety & PPE", price: 24.99, rating: 4.7, reviews: 145, stock: 190, badge: "ANSI A5", badgeClass: "", icon: "glove", spec: "Level 5 Cut • Touchscreen", featured: false, thumbnail: null, image: null, variants: [], specs: [{label:"Cut Level",value:"ANSI A5"},{label:"Coating",value:"Nitrile Foam"},{label:"Touch",value:"Touchscreen"},{label:"Pack",value:"1 Pair"}] },
  { id: 5, sku: "TT-JCK2T", name: "VortexLift 2-Ton Hydraulic Jack", cat: "hydraulics", catLabel: "Hydraulics & Lifting", price: 245.0, rating: 4.9, reviews: 88, stock: 26, badge: "HEAVY DUTY", badgeClass: "hot", icon: "jack", spec: "4,000 lbs • Dual Pump", featured: true, thumbnail: null, image: null, variants: [], specs: [{label:"Capacity",value:"4,000 lbs"},{label:"Lift",value:'18.5"'},{label:"Pump",value:"Dual Pistons"},{label:"Weight",value:"38 kg"}] },
  { id: 6, sku: "TT-LSR360", name: "LaserTrek 360° Green Cross-Line Level", cat: "measuring", catLabel: "Measuring & Precision", price: 129.0, rating: 4.8, reviews: 230, stock: 64, badge: "PRECISION", badgeClass: "new", icon: "laser", spec: '±1/16" • Self-Leveling', featured: false, thumbnail: null, image: null, variants: [], specs: [{label:"Beam",value:"Green 360°"},{label:"Accuracy",value:'±1/16"'},{label:"Range",value:"30m"},{label:"Battery",value:"Li-ion"}] },
  {
    id: 7, sku: "TT-PC8", name: "Pneumatic PC Connector 8mm Series", cat: "pneumatics", catLabel: "Pneumatics & Fittings",
    price: 42.5, rating: 4.9, reviews: 264, stock: 310, badge: "SIZE SERIES", badgeClass: "new", icon: "bolt",
    spec: "Tube 8mm • 5 Thread Sizes • Push-to-Connect",
    description: 'Nickel-plated brass push-to-connect PC series straight connector for 8mm polyurethane air tubing. Available in 5mm/6mm metric and 1/8"–1/2" BSPT thread sizes.',
    featured: true, thumbnail: null, image: null,
    specs: [
      { label: "Tube OD", value: "8 mm" },
      { label: "Body Material", value: "Nickel-Plated Brass" },
      { label: "Working Pressure", value: "0–1.0 MPa (145 psi)" },
      { label: "Temperature", value: "-20°C to +60°C" },
      { label: "Seal", value: "NBR O-Ring" }
    ],
    variants: [
      { id: "PC8-5M", label: "PC 8-5M — 5mm Thread", price: 42.5, stock: 120, sku: "TT-PC8-5M" },
      { id: "PC8-6M", label: "PC 8-6M — 6mm Thread", price: 44.0, stock: 95, sku: "TT-PC8-6M" },
      { id: "PC8-01", label: 'PC 8-01 — 1/8" BSPT', price: 45.5, stock: 84, sku: "TT-PC8-01" },
      { id: "PC8-02", label: 'PC 8-02 — 1/4" BSPT', price: 47.0, stock: 76, sku: "TT-PC8-02" },
      { id: "PC8-03", label: 'PC 8-03 — 3/8" BSPT', price: 49.5, stock: 52, sku: "TT-PC8-03" },
      { id: "PC8-04", label: 'PC 8-04 — 1/2" BSPT', price: 52.0, stock: 40, sku: "TT-PC8-04" }
    ]
  },
  {
    id: 8, sku: "TT-PU8", name: "Polyurethane Air Hose 8mm Series", cat: "pneumatics", catLabel: "Pneumatics & Fittings",
    price: 18.5, rating: 4.8, reviews: 142, stock: 275, badge: "LENGTH SERIES", badgeClass: "hot", icon: "jack",
    spec: "8mm ID • 10m / 50m / 100m Rolls",
    description: "Flexible high-visibility polyurethane air hose compatible with PC push-to-connect fittings.",
    featured: false, thumbnail: null, image: null,
    specs: [
      { label: "Inner Diameter", value: "8 mm" },
      { label: "Working Pressure", value: "1.0 MPa" },
      { label: "Material", value: "Polyurethane (PU)" }
    ],
    variants: [
      { id: "PU8-10", label: "10m Roll", price: 18.5, stock: 150, sku: "TT-PU8-10" },
      { id: "PU8-50", label: "50m Roll", price: 52.0, stock: 80, sku: "TT-PU8-50" },
      { id: "PU8-100", label: "100m Roll", price: 89.0, stock: 45, sku: "TT-PU8-100" }
    ]
  },
  {
    id: 9, sku: "TT-QC4", name: "Pneumatic Quick Coupler Set (4pc)", cat: "pneumatics", catLabel: "Pneumatics & Fittings",
    price: 34.5, rating: 4.8, reviews: 96, stock: 140, badge: "TOP RATED", badgeClass: "", icon: "wrench",
    spec: '1/4" BSP • Steel Body',
    description: "Hardened steel quick-release air coupler set for workshop compressors and pneumatic tools.",
    featured: false, thumbnail: null, image: null, variants: [],
    specs: [
      { label: "Thread", value: '1/4" BSP' },
      { label: "Material", value: "Hardened Steel" },
      { label: "Pieces", value: "4" }
    ]
  }
];

const FALLBACK_CATEGORIES = [
  { id: 1, name: "Power Tools", slug: "power", icon: "⚡", description: "Brushless hammer drills, impact wrenches, and cordless grinders.", count: "8,420 SKUs", thumbnail: null },
  { id: 2, name: "Hand Tools", slug: "hand", icon: "🔧", description: "72-tooth ratchet sets, forged wrenches, and bar clamps.", count: "11,150 SKUs", thumbnail: null },
  { id: 3, name: "Fasteners & Anchors", slug: "fasteners", icon: "🔩", description: "Grade 10.9 structural bolts and 316 stainless wedge anchors.", count: "19,800 SKUs", thumbnail: null },
  { id: 4, name: "Safety & PPE", slug: "safety", icon: "🦺", description: "ANSI A5 cut-resistant gloves and panoramic anti-fog goggles.", count: "5,300 SKUs", thumbnail: null },
  { id: 5, name: "Hydraulics & Lifting", slug: "hydraulics", icon: "🏋️", description: "2-ton dual-pump floor jacks and load-rated shop cranes.", count: "2,140 SKUs", thumbnail: null },
  { id: 6, name: "Measuring & Precision", slug: "measuring", icon: "📐", description: "360° green cross-line lasers and 0.0005\" digital calipers.", count: "3,190 SKUs", thumbnail: null },
  { id: 7, name: "Pneumatics & Fittings", slug: "pneumatics", icon: "🔗", description: "Push-to-connect PC fittings, PU air hose, and quick couplers.", count: "4,200 SKUs", thumbnail: null }
];

const CAT_IMAGES = {
  drill: `<svg viewBox="0 0 100 100" fill="none"><rect x="20" y="22" width="54" height="26" rx="6" fill="#FFD100"/><rect x="72" y="30" width="18" height="10" fill="#98A4B8"/><path d="M34 48 L26 82 H44 L48 48 Z" fill="#E5B800"/><rect x="20" y="76" width="32" height="10" rx="3" fill="#1E2634" stroke="#FFD100" stroke-width="2"/></svg>`,
  wrench: `<svg viewBox="0 0 100 100" fill="none"><path d="M22 76 L64 34 M64 34 C60 24 72 14 82 20 L74 28 L78 34 L86 28 C90 38 78 48 68 42" stroke="#FFD100" stroke-width="8" stroke-linecap="round"/></svg>`,
  bolt: `<svg viewBox="0 0 100 100" fill="none"><polygon points="50,12 68,22 68,42 50,52 32,42 32,22" fill="#FFD100"/><rect x="42" y="50" width="16" height="38" fill="#98A4B8"/><path d="M42 58 H58 M42 68 H58 M42 78 H58" stroke="#090C12" stroke-width="3"/></svg>`,
  glove: `<svg viewBox="0 0 100 100" fill="none"><path d="M30 82 V44 C30 38 38 38 38 44 V30 C38 24 46 24 46 30 V26 C46 20 54 20 54 26 V32 C54 26 62 26 62 32 V50 L70 44 C74 42 78 48 74 54 L62 76 V82 Z" fill="#FFD100"/></svg>`,
  jack: `<svg viewBox="0 0 100 100" fill="none"><rect x="18" y="72" width="64" height="12" rx="4" fill="#FFD100"/><rect x="42" y="34" width="16" height="38" fill="#98A4B8"/><rect x="28" y="24" width="44" height="10" rx="3" fill="#FFD100"/><path d="M64 34 L82 20" stroke="#00D8FF" stroke-width="6" stroke-linecap="round"/></svg>`,
  laser: `<svg viewBox="0 0 100 100" fill="none"><rect x="24" y="24" width="52" height="52" rx="10" stroke="#FFD100" stroke-width="6"/><circle cx="50" cy="50" r="8" fill="#00D8FF"/><path d="M50 8 V22 M50 78 V92 M8 50 H22 M78 50 H92" stroke="#FFD100" stroke-width="4"/></svg>`
};

/* ---------- Safe storage helpers ---------- */
function safeGetStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function safeSetStorage(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); return true; }
  catch { return false; }
}

let PRODUCTS = [...FALLBACK_PRODUCTS];
let CATEGORIES = [...FALLBACK_CATEGORIES];
let BACKEND_ONLINE = false;
let cart = safeGetStorage('tooltrek_cart_v2', []);
if (!Array.isArray(cart)) cart = [];
cart = cart.filter(i => i && i.id != null && i.price != null).map(i => ({
  ...i,
  key: i.key || `${i.id}::base`,
  variantLabel: i.variantLabel || '',
  sku: i.sku || '',
  qty: Number(i.qty) > 0 ? Number(i.qty) : 1
}));
let compareList = [];
let SITE_SETTINGS = {};

/* ---------- Data Loading ---------- */
async function loadAllData() {
  try {
    const [pRes, cRes, sRes] = await Promise.all([
      fetch('/api/products').catch(() => null),
      fetch('/api/categories').catch(() => null),
      fetch('/api/settings').catch(() => null)
    ]);
    if (pRes && pRes.ok) {
      const data = await pRes.json().catch(() => null);
      if (Array.isArray(data) && data.length) { PRODUCTS = data; BACKEND_ONLINE = true; }
    }
    if (cRes && cRes.ok) {
      const data = await cRes.json().catch(() => null);
      if (Array.isArray(data) && data.length) CATEGORIES = data;
    }
    if (sRes && sRes.ok) {
      const data = await sRes.json().catch(() => null);
      if (data && typeof data === 'object') {
        SITE_SETTINGS = data;
        applySiteSettings();
      }
    }
  } catch (err) {
    console.warn('[tooltrek] loadAllData failed, using fallback catalog:', err);
  }
  const notice = document.getElementById('backendNotice');
  if (notice && !BACKEND_ONLINE) notice.style.display = 'flex';

  renderAll();
  window.TOOLTREK_DATA_LOADED = true;
  window.dispatchEvent(new CustomEvent('tooltrek:data-ready'));
}

function renderAll() {
  try { renderCategoryGrid(); } catch (e) { console.warn(e); }
  try { renderMegaCategories(); } catch (e) { console.warn(e); }
  try { populateCategoryFilter(); } catch (e) { console.warn(e); }
  try { renderHotSelling(); } catch (e) { console.warn(e); }
  try { renderShopPage(); } catch (e) { console.warn(e); }
  try { initHeroRotator(); } catch (e) { console.warn(e); }
  try { updateEstimator(); } catch (e) { console.warn(e); }
  try { updateBoltMatcher(); } catch (e) { console.warn(e); }
  try { updateCartUI(); } catch (e) { console.warn(e); }
  try { renderCompareBar(); } catch (e) { console.warn(e); }
}

function applySiteSettings() {
  const s = SITE_SETTINGS;
  if (s.announcement) {
    const el = document.getElementById('announcementText');
    if (el) el.textContent = s.announcement;
  }
  if (s.heroEyebrow) {
    const el = document.getElementById('heroEyebrow');
    if (el) el.textContent = s.heroEyebrow;
  }
  if (s.heroSubtitle) {
    const el = document.getElementById('heroSubtitle');
    if (el) el.textContent = s.heroSubtitle;
  }
  if (Array.isArray(s.heroWords) && s.heroWords.length) {
    HERO_WORDS.length = 0;
    s.heroWords.forEach(w => HERO_WORDS.push(w));
  }
  if (s.heroCtaPrimaryLabel) {
    const el = document.getElementById('heroCtaPrimary');
    if (el) el.textContent = s.heroCtaPrimaryLabel;
  }
  if (s.heroCtaPrimaryHref) {
    const el = document.getElementById('heroCtaPrimary');
    if (el) el.setAttribute('href', s.heroCtaPrimaryHref);
  }
  if (s.heroCtaSecondaryLabel) {
    const el = document.getElementById('heroCtaSecondary');
    if (el) el.textContent = s.heroCtaSecondaryLabel;
  }
  if (s.heroCtaSecondaryHref) {
    const el = document.getElementById('heroCtaSecondary');
    if (el) el.setAttribute('href', s.heroCtaSecondaryHref);
  }
  if (s.phone) {
    const fp = document.getElementById('footerPhone');
    if (fp) fp.textContent = s.phone;
    const tp = document.getElementById('topbarPhone');
    if (tp) tp.textContent = '📞 ' + s.phone;
  }
  if (!window.TOOLTREK_IS_PDP) {
    if (s.metaTitle) document.title = s.metaTitle;
    const md = document.querySelector('meta[name="description"]');
    if (md && s.metaDescription) md.setAttribute('content', s.metaDescription);
  }
}

/* ---------- Global Footer Injection ---------- */
function mountGlobalFooter() {
  const el = document.getElementById('siteFooter');
  if (!el) return;
  el.className = 'footer';
  el.innerHTML = `
    <div class="container">
      <div class="footer-grid">
        <div>
          <div class="brand" style="margin-bottom:14px;">
            <img src="assets/logo-badge.svg" alt="TOOLTREK" class="brand-mark" />
            <div class="brand-text"><span class="brand-name">TOOLTREK</span><span class="brand-sub">HARDWARE</span></div>
          </div>
          <p style="color:var(--muted);font-size:0.9rem;max-width:320px;">Industrial power tools, structural fasteners, and jobsite PPE engineered for crews that never stop.</p>
        </div>
        <div>
          <h4>Catalog</h4>
          <ul>
            <li><a href="products.html?cat=power">Power Tools</a></li>
            <li><a href="products.html?cat=hand">Hand Tools</a></li>
            <li><a href="products.html?cat=fasteners">Fasteners & Anchors</a></li>
            <li><a href="products.html?cat=safety">Safety & PPE</a></li>
            <li><a href="products.html?cat=pneumatics">Pneumatics & Fittings</a></li>
          </ul>
        </div>
        <div>
          <h4>Company</h4>
          <ul>
            <li><a href="about.html">About ToolTrek</a></li>
            <li><a href="index.html#estimator">Project Estimator</a></li>
            <li><a href="contact.html#quote">Bulk Procurement</a></li>
            <li><a href="contact.html#faq">Help & FAQ</a></li>
          </ul>
        </div>
        <div>
          <h4>Jobsite Dispatch</h4>
          <p style="color:var(--muted);font-size:0.88rem;">📍 4800 Industrial Parkway, Suite 120<br>Detroit / Regional Fulfillment Hubs</p>
          <p id="footerPhone" style="color:var(--yellow);font-family:var(--font-mono);margin-top:8px;">1-800-TOOLTREK</p>
        </div>
      </div>
      <div class="footer-bottom">
        <span>© 2026 TOOLTREK HARDWARE. All rights reserved.</span>
        <span>Built for the Long Trek • <a href="contact.html">Support</a></span>
      </div>
    </div>
  `;
}

/* ---------- Category Grid & Mega List ---------- */
function renderCategoryGrid() {
  const grid = document.getElementById('catGrid');
  if (!grid) return;
  const list = CATEGORIES.length ? CATEGORIES : FALLBACK_CATEGORIES;
  grid.innerHTML = list.map(c => {
    const visual = c.thumbnail
      ? `<img src="${escAttr(c.thumbnail)}" alt="${escAttr(c.name)}" loading="lazy" onerror="window.__tooltrekImgFallback && window.__tooltrekImgFallback(this)" data-icon="${escAttr(c.icon || 'bolt')}">`
      : `<div class="cat-icon">${c.icon || '🔩'}</div>`;
    return `
      <a href="products.html?cat=${encodeURIComponent(c.slug)}" class="cat-card">
        ${visual}
        <h3>${escHtml(c.name)}</h3>
        <p>${escHtml(c.description || '')}</p>
        <div class="cat-meta"><span>${escHtml(c.count || 'In Stock')}</span><span>Explore →</span></div>
      </a>
    `;
  }).join('');
}

function renderMegaCategories() {
  const ul = document.getElementById('megaCatList');
  if (!ul) return;
  const list = CATEGORIES.length ? CATEGORIES : FALLBACK_CATEGORIES;
  ul.innerHTML = list.map(c =>
    `<li><a href="products.html?cat=${encodeURIComponent(c.slug)}">${c.icon || '🔩'} ${escHtml(c.name)}</a></li>`
  ).join('');
}

function populateCategoryFilter() {
  const sel = document.getElementById('catFilter');
  if (!sel) return;
  const current = shopState.cat;
  const list = CATEGORIES.length ? CATEGORIES : FALLBACK_CATEGORIES;
  sel.innerHTML = `<option value="all">All Categories</option>` + list.map(c => `<option value="${escAttr(c.slug)}">${escHtml(c.name)}</option>`).join('');
  if ([...sel.options].some(o => o.value === current)) sel.value = current;
}

/* ---------- Helpers & Product Card ---------- */
function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}
function escAttr(s) { return escHtml(s); }

function productUrl(p) {
  try {
    const key = encodeURIComponent(p.sku || p.id);
    if (location.protocol === 'file:') return `product.html?id=${key}`;
    if (BACKEND_ONLINE) return `/product/${key}`;
    return `product.html?sku=${key}`;
  } catch { return 'products.html'; }
}

function minPriceOf(p) {
  try {
    if (Array.isArray(p.variants) && p.variants.length) {
      const prices = p.variants.map(v => Number(v.price)).filter(n => !isNaN(n));
      if (prices.length) return Math.min(...prices);
    }
    const base = Number(p.price);
    return isNaN(base) ? 0 : base;
  } catch { return 0; }
}

function productCardHTML(p) {
  try {
    const stockPct = Math.min(100, Math.round(((Number(p.stock) || 0) / 320) * 100));
    const hasVariants = Array.isArray(p.variants) && p.variants.length > 0;
    const priceLabel = hasVariants ? `From $${minPriceOf(p).toFixed(2)}` : `$${minPriceOf(p).toFixed(2)}`;
    const imgSrc = p.thumbnail || p.image;
    const visual = imgSrc
      ? `<img src="${escAttr(imgSrc)}" alt="${escAttr(p.name || 'Product')}" loading="lazy" onerror="window.__tooltrekImgFallback && window.__tooltrekImgFallback(this)" data-icon="${escAttr(p.icon || 'drill')}">`
      : (CAT_IMAGES[p.icon] || CAT_IMAGES.drill);
    const url = productUrl(p);

    return `
      <div class="product-card" data-cat="${escAttr(p.cat || '')}">
        ${p.badge ? `<span class="product-badge ${escAttr(p.badgeClass || '')}">${escHtml(p.badge)}</span>` : ''}
        <a class="product-visual" href="${escAttr(url)}" aria-label="${escAttr(p.name || 'Product')}">${visual}</a>
        <div class="product-body">
          <div class="product-cat">${escHtml(p.catLabel || '')}</div>
          <h3 class="product-title"><a href="${escAttr(url)}">${escHtml(p.name || 'Unnamed Product')}</a></h3>
          <div class="product-rating"><span class="stars">★★★★★</span> ${p.rating || '—'} <span>(${p.reviews || 0})</span></div>
          <div class="product-spec">${escHtml(p.spec || '')}</div>
          ${hasVariants ? `<div class="product-variants-note">${p.variants.length} sizes / options</div>` : ''}
          <div class="stock-bar"><div class="stock-fill" style="width:${stockPct}%"></div></div>
          <div class="product-footer">
            <div class="price">${priceLabel} <small>/ea</small></div>
            <button class="btn btn-primary btn-sm" onclick="addToCart(${p.id}, 1, this)">+ Add</button>
          </div>
          <label class="compare-check">
            <input type="checkbox" onchange="toggleCompare(${p.id})" ${compareList.includes(p.id) ? 'checked' : ''}>
            Compare
          </label>
        </div>
      </div>
    `;
  } catch (err) {
    console.warn('[productCard] failed:', err, p);
    return '';
  }
}

/* ---------- Image Fallback Handler ---------- */
window.__tooltrekImgFallback = function(img) {
  try {
    const iconKey = img.getAttribute('data-icon') || 'drill';
    const svg = CAT_IMAGES[iconKey] || CAT_IMAGES.drill;
    const parent = img.parentElement;
    if (parent) parent.innerHTML = svg;
  } catch (e) { console.warn('[imgFallback]', e); }
};

/* ---------- Fixed Navbar Search ---------- */
function initNavSearch() {
  const input = document.getElementById('navSearchInput');
  const dropdown = document.getElementById('navSearchDropdown');
  const clearBtn = document.getElementById('navSearchClear');
  if (!input || !dropdown) return;

  let searchTimer = null;

  function showClear() {
    if (clearBtn) clearBtn.style.display = input.value && input.value.length ? 'grid' : 'none';
  }

  function closeDropdown() {
    dropdown.classList.remove('open');
    dropdown.innerHTML = '';
  }

  function renderResults(query) {
    try {
      if (!query || !query.trim()) { closeDropdown(); return; }
      if (!Array.isArray(PRODUCTS) || !PRODUCTS.length) {
        dropdown.innerHTML = `<div class="search-result-empty">⚠️ Product catalog is loading. Please try again in a moment.</div>`;
        dropdown.classList.add('open');
        return;
      }

      const q = query.trim().toLowerCase();
      const results = PRODUCTS.filter(p => {
        try {
          const hay = [p.name, p.sku, p.catLabel, p.cat, p.spec, p.description].filter(Boolean).join(' ').toLowerCase();
          return hay.includes(q);
        } catch { return false; }
      }).slice(0, 7);

      if (!results.length) {
        dropdown.innerHTML = `
          <div class="search-result-empty">
            No products found for <strong>"${escHtml(query.trim())}"</strong>.<br>
            <small>Try <strong>drill</strong>, <strong>bolt</strong>, <strong>PC8</strong>, <strong>glove</strong>, or <a href="products.html" style="color:var(--yellow)">browse full catalog</a>.</small>
          </div>
        `;
        dropdown.classList.add('open');
        return;
      }

      const itemsHtml = results.map(p => {
        const iconKey = p.icon || 'drill';
        const imgSrc = p.thumbnail || p.image;
        const thumb = imgSrc
          ? `<img src="${escAttr(imgSrc)}" alt="${escAttr(p.name || '')}" data-icon="${escAttr(iconKey)}" onerror="window.__tooltrekImgFallback && window.__tooltrekImgFallback(this)" />`
          : (CAT_IMAGES[iconKey] || CAT_IMAGES.drill);

        const hasVar = Array.isArray(p.variants) && p.variants.length > 0;
        const price = minPriceOf(p);
        const priceHtml = hasVar
          ? `<small>From</small>$${price.toFixed(2)}`
          : `$${price.toFixed(2)}`;

        const url = productUrl(p);
        const skuTxt = p.sku ? ` • ${escHtml(p.sku)}` : '';
        const sizesTxt = hasVar ? ` • ${p.variants.length} sizes` : '';

        return `
          <div class="search-result-item" role="option" tabindex="0" data-url="${escAttr(url)}">
            <div class="search-result-thumb">${thumb}</div>
            <div class="search-result-info">
              <div class="search-result-name">${escHtml(p.name || 'Unnamed Product')}</div>
              <div class="search-result-meta">
                <span class="sr-cat">${escHtml(p.catLabel || p.cat || 'Hardware')}</span>${skuTxt}${sizesTxt}
              </div>
            </div>
            <div class="search-result-price">${priceHtml}</div>
          </div>
        `;
      }).join('');

      const footerHtml = `
        <div class="search-results-footer">
          <a href="products.html?q=${encodeURIComponent(query.trim())}">View all results for "${escHtml(query.trim())}" →</a>
        </div>
      `;

      dropdown.innerHTML = itemsHtml + footerHtml;
      dropdown.classList.add('open');

      dropdown.querySelectorAll('.search-result-item').forEach(el => {
        el.addEventListener('click', () => {
          const url = el.getAttribute('data-url');
          if (url) {
            closeDropdown();
            input.value = '';
            showClear();
            location.href = url;
          }
        });
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            el.click();
          }
        });
      });
    } catch (err) {
      console.error('[search] error:', err);
      dropdown.innerHTML = `<div class="search-result-empty">⚠️ Search error. Please try again.</div>`;
      dropdown.classList.add('open');
    }
  }

  input.addEventListener('input', () => {
    showClear();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => renderResults(input.value), 140);
  });

  input.addEventListener('focus', () => {
    if (input.value && input.value.trim()) renderResults(input.value);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      if (document.getElementById('shopGrid')) {
        shopState.search = q;
        const ss = document.getElementById('shopSearch');
        if (ss) ss.value = q;
        renderShopPage();
        closeDropdown();
        document.getElementById('shopGrid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        location.href = `products.html?q=${encodeURIComponent(q)}`;
      }
    } else if (e.key === 'Escape') {
      closeDropdown();
      input.blur();
    }
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      input.value = '';
      showClear();
      closeDropdown();
      input.focus();
    });
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.nav-search-wrap')) closeDropdown();
  });

  window.addEventListener('scroll', () => closeDropdown(), { passive: true });
}

/* Backwards-compat stubs so any old onclick handlers don't break */
function openSearch() {
  const input = document.getElementById('navSearchInput');
  if (input) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => input.focus(), 250);
  }
}
function closeSearch() {
  document.getElementById('navSearchDropdown')?.classList.remove('open');
  document.getElementById('searchOverlay')?.classList.remove('open');
}
function renderSearchResults(q) {
  const input = document.getElementById('navSearchInput');
  if (input) {
    input.value = q;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

/* ---------- Dynamic Hero Rotator ---------- */
let HERO_SLIDES = [];
let heroIdx = 0, heroTimer = null;

function initHeroRotator() {
  const card = document.getElementById('heroProductCard');
  if (!card) return;
  HERO_SLIDES = PRODUCTS.filter(p => p.featured).slice(0, 4);
  if (!HERO_SLIDES.length) HERO_SLIDES = PRODUCTS.slice(0, 4);
  if (!HERO_SLIDES.length) return;

  const dotsWrap = document.getElementById('heroDots');
  if (dotsWrap) {
    dotsWrap.innerHTML = HERO_SLIDES.map((_, i) =>
      `<button class="hero-dot ${i === 0 ? 'active' : ''}" onclick="renderHeroSlide(${i})" aria-label="Slide ${i + 1}"></button>`
    ).join('');
  }

  renderHeroSlide(0);
  clearInterval(heroTimer);
  heroTimer = setInterval(() => {
    heroIdx = (heroIdx + 1) % HERO_SLIDES.length;
    renderHeroSlide(heroIdx);
  }, 4500);
}

function renderHeroSlide(i) {
  try {
    const p = HERO_SLIDES[i];
    if (!p) return;
    heroIdx = i;

    const visual = document.getElementById('heroProductVisual');
    const title = document.getElementById('heroProductTitle');
    const spec = document.getElementById('heroProductSpec');
    const price = document.getElementById('heroProductPrice');
    const specs = document.getElementById('heroProductSpecs');
    const sku = document.getElementById('heroProductSku');
    const addBtn = document.getElementById('heroProductAdd');

    if (visual) {
      const imgSrc = p.thumbnail || p.image;
      visual.innerHTML = imgSrc
        ? `<img src="${escAttr(imgSrc)}" alt="${escAttr(p.name || '')}" onerror="window.__tooltrekImgFallback && window.__tooltrekImgFallback(this)" data-icon="${escAttr(p.icon || 'drill')}">`
        : (CAT_IMAGES[p.icon] || CAT_IMAGES.drill);
    }
    if (title) title.textContent = p.name || 'Unnamed Product';
    if (spec) spec.textContent = p.spec || '';
    if (price) {
      const hasVar = Array.isArray(p.variants) && p.variants.length;
      price.innerHTML = hasVar
        ? `From $${minPriceOf(p).toFixed(2)} <small>Free Ship</small>`
        : `$${minPriceOf(p).toFixed(2)} <small>Free Ship</small>`;
    }
    if (sku) sku.textContent = `SKU: ${p.sku || 'TT-PRO'}`;
    if (addBtn) addBtn.onclick = () => addToCart(p.id);

    if (specs) {
      const list = Array.isArray(p.specs) && p.specs.length
        ? p.specs.slice(0, 3)
        : [{ label: 'Stock', value: `${p.stock || 0}` }, { label: 'Rating', value: `${p.rating || 4.8}★` }, { label: 'Warranty', value: '48M' }];
      specs.innerHTML = list.map(s => `<div class="spec-box"><strong>${escHtml(s.value)}</strong><span>${escHtml(s.label)}</span></div>`).join('');
    }

    document.querySelectorAll('.hero-dot').forEach((d, idx) => {
      d.classList.toggle('active', idx === i);
    });
  } catch (err) { console.warn('[heroSlide]', err); }
}

/* ---------- Canvas Particles ---------- */
function initCanvas() {
  try {
    const canvas = document.getElementById('heroCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let w = canvas.width = canvas.offsetWidth || 1200;
    let h = canvas.height = canvas.offsetHeight || 600;

    const colors = ['rgba(255,209,0,0.85)', 'rgba(255,91,34,0.75)', 'rgba(0,216,255,0.75)', 'rgba(0,102,255,0.7)'];
    const dots = Array.from({ length: 52 }, (_, i) => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.55, vy: (Math.random() - 0.5) * 0.55,
      r: Math.random() * 2.2 + 1, color: colors[i % colors.length]
    }));

    function draw() {
      ctx.clearRect(0, 0, w, h);
      dots.forEach((d, i) => {
        d.x += d.vx; d.y += d.vy;
        if (d.x < 0 || d.x > w) d.vx *= -1;
        if (d.y < 0 || d.y > h) d.vy *= -1;

        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fillStyle = d.color;
        ctx.shadowBlur = 12;
        ctx.shadowColor = d.color;
        ctx.fill();
        ctx.shadowBlur = 0;

        for (let j = i + 1; j < dots.length; j++) {
          const dx = d.x - dots[j].x, dy = d.y - dots[j].y;
          const dist = Math.hypot(dx, dy);
          if (dist < 135) {
            ctx.beginPath();
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(dots[j].x, dots[j].y);
            ctx.strokeStyle = `rgba(255, 209, 0, ${0.16 * (1 - dist / 135)})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      });
      requestAnimationFrame(draw);
    }
    draw();

    window.addEventListener('resize', () => {
      w = canvas.width = canvas.offsetWidth;
      h = canvas.height = canvas.offsetHeight;
    });
  } catch (err) { console.warn('[canvas]', err); }
}

/* ---------- Hot Selling & Shop Filters ---------- */
function renderHotSelling() {
  const grid = document.getElementById('hotSellingGrid');
  if (!grid) return;
  grid.innerHTML = PRODUCTS.slice(0, 8).map(productCardHTML).join('');
}

let shopState = { cat: 'all', search: '', maxPrice: 300, sort: 'featured' };

function renderShopPage() {
  const grid = document.getElementById('shopGrid');
  if (!grid) return;

  try {
    let list = PRODUCTS.filter(p => {
      if (shopState.cat !== 'all' && p.cat !== shopState.cat) return false;
      if (minPriceOf(p) > shopState.maxPrice) return false;
      const q = shopState.search.toLowerCase();
      if (q && !(p.name || '').toLowerCase().includes(q) && !(p.catLabel || '').toLowerCase().includes(q) && !(p.sku || '').toLowerCase().includes(q)) return false;
      return true;
    });

    if (shopState.sort === 'price-asc') list.sort((a, b) => minPriceOf(a) - minPriceOf(b));
    if (shopState.sort === 'price-desc') list.sort((a, b) => minPriceOf(b) - minPriceOf(a));
    if (shopState.sort === 'rating') list.sort((a, b) => (b.rating || 0) - (a.rating || 0));

    const countEl = document.getElementById('shopCount');
    if (countEl) countEl.textContent = `Showing ${list.length} of ${PRODUCTS.length} industrial items`;
    grid.innerHTML = list.length
      ? list.map(productCardHTML).join('')
      : `<p style="color:var(--muted)">No products match your filters.</p>`;
  } catch (err) {
    console.warn('[renderShopPage]', err);
    grid.innerHTML = `<p style="color:var(--red)">Unable to load catalog. Please refresh.</p>`;
  }
}

/* ---------- Compare Engine ---------- */
function toggleCompare(id) {
  if (compareList.includes(id)) compareList = compareList.filter(x => x !== id);
  else {
    if (compareList.length >= 3) { showToast('You can compare up to 3 products at once.'); return; }
    compareList.push(id);
  }
  renderCompareBar();
}

function renderCompareBar() {
  let bar = document.getElementById('compareBar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'compareBar';
    bar.className = 'compare-bar';
    document.body.appendChild(bar);
  }
  bar.classList.toggle('show', compareList.length > 0);
  bar.innerHTML = `
    <span style="font-family:var(--font-mono);font-size:0.82rem;">⚖️ <strong>${compareList.length}</strong> selected</span>
    <button class="btn btn-primary btn-sm" onclick="openCompare()">Compare Now</button>
    <button class="btn btn-outline btn-sm" onclick="clearCompare()">Clear</button>
  `;
}

function clearCompare() {
  compareList = [];
  renderCompareBar();
  document.querySelectorAll('.compare-check input').forEach(cb => cb.checked = false);
}

function openCompare() {
  if (!compareList.length) return;
  const selected = PRODUCTS.filter(p => compareList.includes(p.id));
  let modal = document.getElementById('compareModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'compareModal';
    modal.className = 'compare-modal';
    document.body.appendChild(modal);
  }
  modal.innerHTML = `
    <div class="compare-box">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
        <h3 style="font-family:var(--font-display);">Side-by-Side Comparison</h3>
        <button class="btn btn-outline btn-sm" onclick="document.getElementById('compareModal').classList.remove('open')">✕ Close</button>
      </div>
      <table class="compare-table">
        <thead><tr><th>Attribute</th>${selected.map(p => `<th>${escHtml(p.name || '')}</th>`).join('')}</tr></thead>
        <tbody>
          <tr><td><strong>Price</strong></td>${selected.map(p => `<td style="color:var(--yellow);font-weight:800;">$${minPriceOf(p).toFixed(2)}</td>`).join('')}</tr>
          <tr><td><strong>Category</strong></td>${selected.map(p => `<td>${escHtml(p.catLabel || '')}</td>`).join('')}</tr>
          <tr><td><strong>Rating</strong></td>${selected.map(p => `<td>${p.rating || '—'} / 5 (${p.reviews || 0})</td>`).join('')}</tr>
          <tr><td><strong>Stock</strong></td>${selected.map(p => `<td>${p.stock || 0} units</td>`).join('')}</tr>
          <tr><td><strong>Key Spec</strong></td>${selected.map(p => `<td>${escHtml(p.spec || '—')}</td>`).join('')}</tr>
          <tr><td><strong>Action</strong></td>${selected.map(p => `<td><button class="btn btn-primary btn-sm" onclick="addToCart(${p.id}, 1, this)">+ Add</button></td>`).join('')}</tr>
        </tbody>
      </table>
    </div>
  `;
  modal.classList.add('open');
}

/* ---------- Cart + Notifications ---------- */
function saveCart() {
  safeSetStorage('tooltrek_cart_v2', cart);
  updateCartUI();
}

function showCartNotify(name, price, image) {
  try {
    let box = document.getElementById('cartNotifyStack');
    if (!box) {
      box = document.createElement('div');
      box.id = 'cartNotifyStack';
      box.className = 'cart-notify-stack';
      document.body.appendChild(box);
    }
    const el = document.createElement('div');
    el.className = 'cart-notify';
    el.innerHTML = `
      <div class="cart-notify-img">${image ? `<img src="${escAttr(image)}" alt="" onerror="this.onerror=null;this.parentElement.textContent='🛒';">` : '🛒'}</div>
      <div>
        <div class="cart-notify-title">Added to Cart!</div>
        <div class="cart-notify-sub">${escHtml(name)} • $${Number(price).toFixed(2)}</div>
      </div>
      <div class="cart-notify-check">✓</div>
    `;
    box.appendChild(el);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 300);
    }, 2600);
  } catch (e) { console.warn('[notify]', e); }
}

function flyToCart(sourceEl) {
  try {
    if (!sourceEl || !sourceEl.getBoundingClientRect) return;
    const cartBtn = document.querySelector('.nav-actions button[onclick="openCart()"]');
    if (!cartBtn) return;
    const s = sourceEl.getBoundingClientRect();
    const t = cartBtn.getBoundingClientRect();
    if (!s.width && !s.height) return;

    const dot = document.createElement('span');
    dot.className = 'fly-dot';
    dot.style.left = (s.left + s.width / 2) + 'px';
    dot.style.top = (s.top + s.height / 2) + 'px';
    document.body.appendChild(dot);

    const dx = (t.left + t.width / 2) - (s.left + s.width / 2);
    const dy = (t.top + t.height / 2) - (s.top + s.height / 2);

    dot.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 80}px) scale(1.4)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.4)`, opacity: 0.2 }
    ], { duration: 650, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }).onfinish = () => {
      dot.remove();
      cartBtn.classList.remove('cart-bounce');
      void cartBtn.offsetWidth;
      cartBtn.classList.add('cart-bounce');
    };
  } catch (e) { console.warn('[flyToCart]', e); }
}

function addVariantToCart(productId, variantId, qty = 1, sourceEl = null) {
  const p = PRODUCTS.find(x => x.id === productId);
  if (!p) return;
  const v = (p.variants || []).find(x => String(x.id) === String(variantId));
  const price = v ? Number(v.price) : Number(p.price);
  const stock = v ? Number(v.stock || 0) : Number(p.stock || 0);
  if (stock <= 0) { showToast('This option is out of stock'); return; }
  qty = Math.max(1, Math.min(Number(qty) || 1, stock));

  const key = `${p.id}::${v ? v.id : 'base'}`;
  const existing = cart.find(i => String(i.key) === key);
  if (existing) existing.qty += qty;
  else cart.push({
    key, id: p.id,
    variantId: v ? v.id : null,
    variantLabel: v ? v.label : '',
    sku: (v && v.sku) || p.sku || '',
    name: p.name, price, qty,
    icon: p.icon || 'drill',
    image: (v && v.image) || p.thumbnail || p.image || null
  });

  saveCart();
  flyToCart(sourceEl);
  showCartNotify(p.name + (v ? ` — ${v.label}` : ''), price, p.thumbnail || p.image);
  showToast(`Added ${p.name}${v ? ` (${v.label})` : ''} to your kit!`);
}

function addToCart(id, qty = 1, sourceEl = null) {
  try {
    const p = PRODUCTS.find(x => x.id === id);
    if (!p) return;
    const variants = p.variants || [];
    let variantId = null;
    if (variants.length) {
      const firstInStock = variants.find(v => Number(v.stock || 0) > 0) || variants[0];
      variantId = firstInStock.id;
    }
    addVariantToCart(id, variantId, qty, sourceEl);
  } catch (err) { console.warn('[addToCart]', err); showToast('Could not add item — please try again.'); }
}

function addCustomToCart(name, price) {
  const id = `custom-${Date.now()}`;
  cart.push({ key: id, id, variantId: null, variantLabel: 'Custom Build', sku: '', name, price, qty: 1, icon: 'drill', image: null });
  saveCart();
  showCartNotify(name, price, null);
  showToast(`Added custom build: ${name}`);
  openCart();
}

function changeQty(key, delta) {
  const item = cart.find(x => String(x.key || x.id) === String(key));
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) cart = cart.filter(x => String(x.key || x.id) !== String(key));
  saveCart();
}

function removeFromCart(key) {
  cart = cart.filter(x => String(x.key || x.id) !== String(key));
  saveCart();
}

function updateCartUI() {
  try {
    document.querySelectorAll('.cart-count').forEach(el => {
      el.textContent = cart.reduce((s, i) => s + i.qty, 0);
    });
    const body = document.getElementById('cartBody');
    const subtotalEl = document.getElementById('cartSubtotal');
    const shipBar = document.getElementById('shipFill');
    const shipText = document.getElementById('shipText');
    if (!body) return;

    if (!cart.length) {
      body.innerHTML = `<p style="color:var(--muted);text-align:center;margin-top:40px;">Your ToolTrek kit is empty.<br><br><a href="products.html" class="btn btn-primary btn-sm">Browse Hardware</a></p>`;
    } else {
      body.innerHTML = cart.map(item => {
        const k = String(item.key || item.id).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        const thumb = item.image
          ? `<img src="${escAttr(item.image)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:8px;" onerror="this.onerror=null;this.parentElement.innerHTML='🛒';">`
          : (CAT_IMAGES[item.icon] || CAT_IMAGES.drill);
        return `
          <div class="cart-item">
            <div style="width:46px;height:46px;background:#090C12;border-radius:8px;display:grid;place-items:center;padding:5px;overflow:hidden;">${thumb}</div>
            <div class="cart-item-info">
              <div style="font-weight:700;font-size:0.86rem;">${escHtml(item.name)}</div>
              ${item.variantLabel ? `<div style="font-size:0.72rem;color:var(--cyan);font-family:var(--font-mono);">${escHtml(item.variantLabel)}</div>` : ''}
              ${item.sku ? `<div style="font-size:0.68rem;color:var(--muted);font-family:var(--font-mono);">SKU: ${escHtml(item.sku)}</div>` : ''}
              <div style="color:var(--yellow);font-family:var(--font-mono);font-size:0.84rem;">$${Number(item.price).toFixed(2)}</div>
              <div class="qty-controls">
                <button class="qty-btn" onclick="changeQty('${k}', -1)">-</button>
                <span>${item.qty}</span>
                <button class="qty-btn" onclick="changeQty('${k}', 1)">+</button>
              </div>
            </div>
            <button class="qty-btn" style="border-color:var(--red);color:var(--red);" onclick="removeFromCart('${k}')">✕</button>
          </div>
        `;
      }).join('');
    }

    const subtotal = cart.reduce((s, i) => s + Number(i.price) * Number(i.qty), 0);
    if (subtotalEl) subtotalEl.textContent = `$${subtotal.toFixed(2)}`;
    const threshold = Number(SITE_SETTINGS.freeShipThreshold) || 250;
    const pct = Math.min(100, (subtotal / threshold) * 100);
    if (shipBar) shipBar.style.width = pct + '%';
    if (shipText) shipText.textContent = subtotal >= threshold
      ? '🎉 Free Express Freight Unlocked!'
      : `Add $${(threshold - subtotal).toFixed(2)} more for FREE Express Freight`;
  } catch (err) { console.warn('[updateCartUI]', err); }
}

function openCart() {
  document.getElementById('cartDrawer')?.classList.add('open');
  document.getElementById('drawerOverlay')?.classList.add('open');
}
function closeCart() {
  document.getElementById('cartDrawer')?.classList.remove('open');
  document.getElementById('drawerOverlay')?.classList.remove('open');
}

/* ---------- Checkout Modal ---------- */
function openCheckout() {
  if (!cart.length) { showToast('Your kit is empty — add items first.'); return; }
  closeCart();
  let modal = document.getElementById('checkoutModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'checkoutModal';
    modal.className = 'compare-modal';
    document.body.appendChild(modal);
  }
  const subtotal = cart.reduce((s, i) => s + Number(i.price) * Number(i.qty), 0);
  modal.innerHTML = `
    <div class="compare-box" style="max-width:640px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
        <h3 style="font-family:var(--font-display);">Express Order / Checkout</h3>
        <button class="btn btn-outline btn-sm" onclick="closeCheckout()">✕</button>
      </div>
      <p style="color:var(--muted);font-size:0.88rem;margin-bottom:14px;">Items: <strong>${cart.reduce((s, i) => s + i.qty, 0)}</strong> • Subtotal: <strong style="color:var(--yellow)">$${subtotal.toFixed(2)}</strong></p>
      <form onsubmit="submitOrder(event)">
        <div class="form-group"><label>Full Name *</label><input class="input" name="name" required /></div>
        <div class="form-group"><label>Email *</label><input class="input" type="email" name="email" required /></div>
        <div class="form-group"><label>Phone</label><input class="input" name="phone" /></div>
        <div class="form-group"><label>Company</label><input class="input" name="company" /></div>
        <div class="form-group"><label>Delivery Address</label><textarea class="input" name="address" rows="2"></textarea></div>
        <div class="form-group"><label>Order Notes</label><textarea class="input" name="notes" rows="2" placeholder="PO number, delivery instructions..."></textarea></div>
        <button class="btn btn-primary" type="submit" style="width:100%;">Submit Order Request →</button>
      </form>
    </div>
  `;
  modal.classList.add('open');
}
function closeCheckout() { document.getElementById('checkoutModal')?.classList.remove('open'); }

async function submitOrder(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const customer = {
    name: fd.get('name'), email: fd.get('email'), phone: fd.get('phone'),
    company: fd.get('company'), address: fd.get('address')
  };
  const notes = fd.get('notes') || '';
  const items = cart.map(i => ({
    id: i.id,
    variantId: i.variantId || null,
    name: i.variantLabel ? `${i.name} — ${i.variantLabel}` : i.name,
    variant: i.variantLabel || '',
    sku: i.sku || '',
    price: Number(i.price),
    qty: Number(i.qty),
    image: i.image || null
  }));
  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer, items, notes })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Order failed');
    cart = [];
    saveCart();
    closeCheckout();
    showToast(`✅ Order ${data.order?.orderNumber || ''} received! Our team will confirm shortly.`);
  } catch (err) {
    showToast('⚠️ ' + (err.message || 'Could not submit order — please call 1-800-TOOLTREK.'));
  }
}

/* ---------- Project Estimator ---------- */
const KITS = {
  framing: { name: 'Steel Framing & Construction', items: [1, 3, 4], base: 282.88 },
  electrical: { name: 'Electrical & Conduit', items: [1, 6, 4], base: 343.98 },
  auto: { name: 'Auto & Fleet Workshop', items: [2, 5, 4], base: 349.49 },
  concrete: { name: 'Concrete & Structural Anchoring', items: [1, 3, 6], base: 360.99 }
};

function updateEstimator() {
  const typeEl = document.getElementById('estProject');
  const scaleEl = document.getElementById('estScale');
  const outList = document.getElementById('estList');
  const outTotal = document.getElementById('estTotal');
  if (!typeEl || !outList) return;

  try {
    const kit = KITS[typeEl.value] || KITS.framing;
    const scale = parseInt(scaleEl?.value || 4, 10);
    const scaleVal = document.getElementById('estScaleVal');
    if (scaleVal) scaleVal.textContent = `${scale} crew / stations`;

    const items = kit.items.map(id => PRODUCTS.find(p => p.id === id)).filter(Boolean);
    const subtotal = (kit.base + 120) * scale;
    const discount = subtotal > 800 ? subtotal * 0.14 : subtotal > 400 ? subtotal * 0.08 : 0;
    const total = subtotal - discount;

    outList.innerHTML = items.map(p => `<li><span>${escHtml(p.name)}</span><strong>$${minPriceOf(p).toFixed(2)}</strong></li>`).join('');
    if (outTotal) outTotal.textContent = `$${total.toFixed(2)}`;
  } catch (err) { console.warn('[estimator]', err); }
}

function addEstimatorKitToCart() {
  const typeEl = document.getElementById('estProject');
  const scaleEl = document.getElementById('estScale');
  if (!typeEl) return;
  const kit = KITS[typeEl.value] || KITS.framing;
  const scale = Math.min(3, parseInt(scaleEl?.value || 1, 10));
  kit.items.forEach(id => addToCart(id, scale));
  openCart();
}

/* ---------- Product Configurator ---------- */
const configState = { voltage: '20V', voltagePrice: 0, batteries: 1, batteryPrice: 0, chuck: '1/2"', chuckPrice: 0, brushless: true, brushlessPrice: 40 };

function selectConfig(key, value, price, el) {
  configState[key] = value;
  if (key === 'voltage') configState.voltagePrice = price;
  if (key === 'batteries') configState.batteryPrice = price;
  if (key === 'chuck') configState.chuckPrice = price;
  if (el) {
    el.parentElement.querySelectorAll('.config-opt').forEach(o => o.classList.remove('active'));
    el.classList.add('active');
  }
  renderConfigPrice();
}

function renderConfigPrice() {
  const base = 129.99;
  const total = base + configState.voltagePrice + configState.batteryPrice + configState.chuckPrice + configState.brushlessPrice;
  const name = `TrekDrive Custom Build — ${configState.voltage}, ${configState.batteries}x Battery, ${configState.chuck} Chuck${configState.brushless ? ', Brushless' : ''}`;
  const priceEl = document.getElementById('configPrice');
  const nameEl = document.getElementById('configName');
  if (priceEl) priceEl.textContent = `$${total.toFixed(2)}`;
  if (nameEl) nameEl.textContent = name;
  const addBtn = document.getElementById('configAddBtn');
  if (addBtn) addBtn.onclick = () => addCustomToCart(name, total);
}

/* ---------- Bolt Matcher ---------- */
const BOLT_DATA = {
  M6:  { socket: '10mm', wrench: '10mm', torque: '9.5 Nm (7 ft-lbs)', grade: '8.8 / A2-70' },
  M8:  { socket: '13mm', wrench: '13mm', torque: '23 Nm (17 ft-lbs)', grade: '8.8 / 10.9' },
  M10: { socket: '17mm', wrench: '17mm', torque: '46 Nm (34 ft-lbs)', grade: '10.9 HDG' },
  M12: { socket: '19mm', wrench: '19mm', torque: '80 Nm (59 ft-lbs)', grade: '10.9 Structural' }
};
function updateBoltMatcher() {
  const size = document.getElementById('boltSize')?.value || 'M10';
  const d = BOLT_DATA[size];
  const out = document.getElementById('boltResult');
  if (!out || !d) return;
  out.innerHTML = `
    <div class="gauge-row" style="margin:0;">
      <div class="gauge-card"><span style="font-size:0.72rem;color:var(--muted)">SOCKET</span><div class="gauge-val">${d.socket}</div></div>
      <div class="gauge-card"><span style="font-size:0.72rem;color:var(--muted)">TORQUE SPEC</span><div class="gauge-val" style="font-size:0.95rem;">${d.torque}</div></div>
      <div class="gauge-card"><span style="font-size:0.72rem;color:var(--muted)">REC. GRADE</span><div class="gauge-val" style="font-size:0.95rem;">${d.grade}</div></div>
    </div>
  `;
}

/* ---------- Hero Trade Selector & Dynamic Word ---------- */
function selectTrade(trade, btn) {
  document.querySelectorAll('.trade-pill').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const map = {
    electrician: '⚡ Recommended: LaserTrek 360° Level + TrekDrive 20V Drill + ArmorShield Gloves',
    contractor: '🏗️ Recommended: AnchorForce M12 Kit + TrekDrive Hammer Drill + ArmorShield Gloves',
    mechanic: '🔧 Recommended: ImpactCore Wrench + VortexLift 2-Ton Jack + TitanGrip Ratchet Set',
    fabricator: '⚙️ Recommended: SteelFoot Grinder + MicroTorque Caliper + IronClamp 36"'
  };
  const res = document.getElementById('tradeResult');
  if (res) res.textContent = map[trade] || '';
}

const HERO_WORDS = ['Power Tools', 'Structural Fasteners', 'Hydraulic Jacks', 'Safety Gear', 'Precision Lasers'];
let heroWordIdx = 0;

/* ---------- Toast ---------- */
function showToast(msg) {
  try {
    let stack = document.getElementById('toastStack');
    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'toastStack';
      stack.className = 'toast-stack';
      document.body.appendChild(stack);
    }
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    stack.appendChild(t);
    setTimeout(() => t.remove(), 3200);
  } catch (e) { console.warn('[toast]', e); }
}

/* ---------- Chatbot ---------- */
function toggleChat() {
  document.getElementById('chatWindow')?.classList.toggle('open');
}
function sendChat(text) {
  const input = document.getElementById('chatInput');
  const msg = text || (input ? input.value.trim() : '');
  if (!msg) return;
  if (input && !text) input.value = '';
  const box = document.getElementById('chatMessages');
  if (!box) return;
  box.insertAdjacentHTML('beforeend', `<div class="msg user">${escHtml(msg)}</div>`);
  box.scrollTop = box.scrollHeight;

  setTimeout(() => {
    try {
      const low = msg.toLowerCase();
      let reply = `I can match the right ToolTrek hardware! Ask about <strong>drills</strong>, <strong>bolts</strong>, <strong>PC fittings</strong>, <strong>safety gloves</strong>, or <strong>bulk discounts</strong>.`;
      if (low.includes('drill') || low.includes('power')) reply = `Our flagship is the <strong>TrekDrive 20V Brushless Hammer Drill ($189.99)</strong>. <button class="btn btn-primary btn-sm" onclick="addToCart(1)">+ Add</button>`;
      else if (low.includes('pc8') || low.includes('pneumatic') || low.includes('fitting') || low.includes('connector')) reply = `Our <strong>Pneumatic PC Connector 8mm Series</strong> has 6 thread sizes (5M, 6M, 01–04) from $42.50. <a href="product.html?sku=TT-PC8" style="color:var(--yellow);text-decoration:underline">View size series →</a>`;
      else if (low.includes('bolt') || low.includes('anchor') || low.includes('fastener')) reply = `For structural anchoring: <strong>AnchorForce M12 Bolt Kit ($42.00)</strong>. <button class="btn btn-primary btn-sm" onclick="addToCart(3)">+ Add</button>`;
      else if (low.includes('glove') || low.includes('safety') || low.includes('ppe')) reply = `Protect your crew with <strong>ArmorShield ANSI A5 Gloves ($24.99)</strong>. <button class="btn btn-primary btn-sm" onclick="addToCart(4)">+ Add</button>`;
      else if (low.includes('ship') || low.includes('deliver')) reply = `🚚 Orders over <strong>$250</strong> unlock FREE Express Freight. Same-day dispatch before 4PM EST.`;
      else if (low.includes('bulk') || low.includes('quote')) reply = `📦 Up to 18% off bulk orders! Use the <a href="contact.html#quote" style="color:var(--yellow);text-decoration:underline">Bulk Quote Form</a>.`;
      box.insertAdjacentHTML('beforeend', `<div class="msg bot">${reply}</div>`);
      box.scrollTop = box.scrollHeight;
    } catch (err) { console.warn('[chat]', err); }
  }, 320);
}

/* ---------- Mobile Menu ---------- */
function toggleMobileMenu() {
  document.getElementById('navLinks')?.classList.toggle('open');
}

/* ---------- Boot ---------- */
document.addEventListener('DOMContentLoaded', () => {
  try {
    mountGlobalFooter();
    initCanvas();
    updateCartUI();
    initNavSearch();
    mountWhatsAppButton();

    const params = new URLSearchParams(location.search);
    if (params.get('cat')) shopState.cat = params.get('cat');
    if (params.get('q')) {
      shopState.search = params.get('q');
      const shopSearch = document.getElementById('shopSearch');
      if (shopSearch) shopSearch.value = shopState.search;
    }

    loadAllData();

    const nav = document.querySelector('.navbar');
    window.addEventListener('scroll', () => nav?.classList.toggle('scrolled', window.scrollY > 30));

    const dynEl = document.getElementById('dynamicWord');
    if (dynEl) {
      setInterval(() => {
        heroWordIdx = (heroWordIdx + 1) % HERO_WORDS.length;
        dynEl.style.opacity = '0';
        setTimeout(() => {
          dynEl.textContent = HERO_WORDS[heroWordIdx];
          dynEl.style.opacity = '1';
        }, 200);
      }, 2400);
    }

    renderConfigPrice();
    if (document.getElementById('shopGrid')) renderShopPage();
  } catch (err) {
    console.error('[boot]', err);
  }
});

/* ---------- WhatsApp Quick Chat Button ---------- */
const WHATSAPP_NUMBER = '923244651561'; // +92-324-4651561

function buildWhatsAppMessage() {
  // Detect product page — set by product.js / product.html inline script
  const isProductPage =
    window.TOOLTREK_IS_PDP === true ||
    /\/product\//.test(location.pathname) ||
    location.pathname.endsWith('/product.html');

  if (isProductPage) {
    return `Hi, I want to know about this product from your website: ${location.href}`;
  }
  return 'Hi, I want to know about ';
}

function buildWhatsAppUrl() {
  const msg = buildWhatsAppMessage();
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
}

function mountWhatsAppButton() {
  // Prevent duplicate injection (e.g. if script loaded twice)
  if (document.getElementById('whatsappTrigger')) return;

  const btn = document.createElement('a');
  btn.id = 'whatsappTrigger';
  btn.className = 'whatsapp-trigger';
  btn.setAttribute('aria-label', 'Chat with us on WhatsApp');
  btn.setAttribute('title', 'Chat with us on WhatsApp');
  btn.setAttribute('target', '_blank');
  btn.setAttribute('rel', 'noopener noreferrer');
  btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
  </svg>`;

  // Set href on mount — stays accurate because product page URL is stable
  btn.href = buildWhatsAppUrl();

  // Recompute on click — in case user navigated within SPA-like product state
  btn.addEventListener('click', () => {
    btn.href = buildWhatsAppUrl();
  });

  document.body.appendChild(btn);
}