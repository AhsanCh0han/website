/* ============================================================
   TOOLTREK HARDWARE — Product Detail Page Engine
   ============================================================ */
let pdpProduct = null;
let pdpVariants = [];
let pdpSelectedVariant = null;
let pdpQty = 1;
let pdpGallery = [];
let pdpGalleryIndex = 0;
let pdpAutoTimer = null;
let pdpBooted = false;

function getPdpKey() {
  const m = location.pathname.match(/\/product\/([^\/]+)\/?$/);
  if (m) return decodeURIComponent(m[1]);
  const q = new URLSearchParams(location.search);
  return q.get('id') || q.get('sku') || q.get('slug') || '';
}

function xmlEsc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function makeFallbackView(p, idx, variantLabel) {
  const tags = ['FRONT VIEW', 'THREAD DETAIL', 'PACKAGING', 'DIMENSIONS'];
  const accents = ['#FFD100', '#00D8FF', '#FF5B22', '#20E070'];
  const acc = accents[idx % accents.length];
  const tag = tags[idx % tags.length];
  const title = xmlEsc(p.name || 'TOOLTREK');
  const sub = xmlEsc(variantLabel || 'INDUSTRIAL HARDWARE');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1A2333"/>
      <stop offset="1" stop-color="#070B11"/>
    </linearGradient>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M40 0H0V40" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="800" height="600" fill="url(#bg)"/>
  <rect width="800" height="600" fill="url(#grid)"/>
  <circle cx="400" cy="265" r="150" fill="none" stroke="${acc}" stroke-width="2" opacity="0.25"/>
  <circle cx="400" cy="265" r="105" fill="none" stroke="${acc}" stroke-width="10" opacity="0.9"/>
  <circle cx="400" cy="265" r="62" fill="none" stroke="${acc}" stroke-width="5" opacity="0.55"/>
  <rect x="362" y="120" width="76" height="290" rx="14" fill="${acc}" fill-opacity="0.16" stroke="${acc}" stroke-width="4"/>
  <rect x="330" y="230" width="140" height="70" rx="12" fill="#0B111A" stroke="${acc}" stroke-width="3" opacity="0.9"/>
  <path d="M400 120 V410" stroke="${acc}" stroke-width="2" stroke-dasharray="8 8" opacity="0.5"/>
  <text x="400" y="510" text-anchor="middle" fill="#F4F6FA" font-family="Arial, sans-serif" font-weight="700" font-size="30">${title}</text>
  <text x="400" y="545" text-anchor="middle" fill="${acc}" font-family="monospace" font-size="16" letter-spacing="3">${tag} • ${sub}</text>
  <text x="400" y="578" text-anchor="middle" fill="#7E8AA0" font-family="monospace" font-size="13">TOOLTREK HARDWARE • UPLOAD REAL PHOTO IN ADMIN</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function buildGallery(p, variant) {
  const list = [];
  if (variant && variant.image) list.push(variant.image);
  if (p.thumbnail || p.image) list.push(p.thumbnail || p.image);
  (p.gallery || []).forEach(g => { if (g) list.push(g); });
  const unique = [...new Set(list)];
  if (!unique.length) {
    return [0, 1, 2, 3].map(i => makeFallbackView(p, i, variant ? variant.label : ''));
  }
  return unique;
}

function currentStock() {
  if (!pdpProduct) return 0;
  return pdpSelectedVariant ? Number(pdpSelectedVariant.stock || 0) : Number(pdpProduct.stock || 0);
}
function currentSku() {
  if (!pdpProduct) return '';
  return pdpSelectedVariant && pdpSelectedVariant.sku ? pdpSelectedVariant.sku : (pdpProduct.sku || '');
}

function renderPDPShell() {
  const root = document.getElementById('pdpRoot');
  root.innerHTML = `
  <section class="section" style="padding-top:10px;padding-bottom:26px;">
    <div class="container">
      <div class="pdp-grid">
        <div class="pdp-gallery">
          <div class="pdp-main" id="pdpZoomWrap">
            <span class="pdp-badge" id="pdpBadge" style="display:none;"></span>
            <img id="pdpMainImg" alt="" draggable="false" />
            <button type="button" class="pdp-nav prev" id="pdpPrev" aria-label="Previous image">‹</button>
            <button type="button" class="pdp-nav next" id="pdpNext" aria-label="Next image">›</button>
            <span class="pdp-counter" id="pdpCounter">1 / 1</span>
            <span class="pdp-zoom-hint">🔍 Hover to zoom</span>
          </div>
          <div class="pdp-thumbs-wrap">
            <button type="button" class="pdp-thumb-arrow" id="thumbPrev" aria-label="Scroll thumbnails left">‹</button>
            <div class="pdp-thumbs" id="pdpThumbs"></div>
            <button type="button" class="pdp-thumb-arrow" id="thumbNext" aria-label="Scroll thumbnails right">›</button>
          </div>
        </div>

        <div class="pdp-info">
          <div class="pdp-meta-row">
            <a class="pdp-cat-chip" id="pdpCatLink" href="#"></a>
            <span class="pdp-sku" id="pdpSku"></span>
          </div>
          <h1 class="pdp-title" id="pdpTitle"></h1>
          <div class="pdp-rating-row">
            <span class="stars">★★★★★</span>
            <strong id="pdpRating" style="color:var(--text)"></strong>
            <span id="pdpReviews"></span>
            <span class="pdp-stock-badge in" id="pdpStockBadge"></span>
          </div>
          <p class="pdp-short" id="pdpDesc"></p>
          <div class="pdp-spec-line" id="pdpSpecLine"></div>

          <div class="pdp-price-row">
            <div class="pdp-price" id="pdpPrice">$0.00</div>
            <div class="pdp-compare" id="pdpCompare"></div>
            <div class="pdp-unit" id="pdpUnit">per unit</div>
          </div>

          <div class="pdp-variant-box" id="pdpVariantBox" style="display:none;">
            <label for="variantSelect">Select Size / Thread</label>
            <select class="input" id="variantSelect"></select>
            <div class="pdp-variant-note" id="variantNote"></div>
          </div>

          <div class="pdp-stock-bar"><div class="pdp-stock-fill" id="pdpStockFill"></div></div>

          <div class="pdp-buy-row">
            <div class="pdp-qty">
              <button type="button" id="qtyMinus" aria-label="Decrease quantity">−</button>
              <input id="pdpQty" type="number" min="1" value="1" aria-label="Quantity" />
              <button type="button" id="qtyPlus" aria-label="Increase quantity">+</button>
            </div>
            <button type="button" class="btn btn-primary pdp-add-btn" id="pdpAddBtn">🛒 Add to Cart</button>
            <button type="button" class="btn btn-outline" id="pdpBuyBtn">⚡ Buy Now</button>
          </div>

          <div class="pdp-trust">
            <span>🛡️ 48-Month Warranty</span>
            <span>🚚 Same-Day Dispatch</span>
            <span>📦 Free Freight over $250</span>
          </div>

          <div class="pdp-tabs">
            <div class="pdp-tab-buttons">
              <button type="button" class="active" data-tab="desc">Description</button>
              <button type="button" data-tab="specs">Specifications</button>
              <button type="button" data-tab="shipping">Shipping & Warranty</button>
            </div>
            <div class="pdp-tab-panel active" id="tab-desc"></div>
            <div class="pdp-tab-panel" id="tab-specs"></div>
            <div class="pdp-tab-panel" id="tab-shipping">
              <p>Same-day dispatch on in-stock orders before 4:00 PM EST. Orders over $250 ship free via express freight. Every ToolTrek brushless tool includes a 48-month commercial warranty; fasteners meet ASTM / ISO Grade 10.9 specs.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="section pdp-extra" id="otherSizesSection" style="padding-top:12px;padding-bottom:34px;background:rgba(11,16,25,0.45);display:none;">
    <div class="container">
      <div class="section-header">
        <div>
          <span class="section-tag">// SIZE SERIES</span>
          <h2 class="section-title">Other Sizes in This Series</h2>
          <p class="section-sub">Pick the exact thread or size — prices and stock update automatically.</p>
        </div>
      </div>
      <div class="other-sizes-grid" id="otherSizesGrid"></div>
    </div>
  </section>

  <section class="section pdp-extra" id="relatedSection" style="padding-top:34px;">
    <div class="container">
      <div class="section-header">
        <div>
          <span class="section-tag">// RELATED HARDWARE</span>
          <h2 class="section-title">Related Products</h2>
          <p class="section-sub">Crews who bought this also stocked up on these.</p>
        </div>
        <a href="products.html" class="btn btn-outline btn-sm">Browse All →</a>
      </div>
      <div class="product-grid" id="relatedGrid"></div>
    </div>
  </section>`;
}

function bindPDPEvents() {
  document.getElementById('variantSelect')?.addEventListener('change', e => selectVariant(e.target.value));

  document.getElementById('qtyMinus')?.addEventListener('click', () => setPdpQty(pdpQty - 1));
  document.getElementById('qtyPlus')?.addEventListener('click', () => setPdpQty(pdpQty + 1));
  const qtyInput = document.getElementById('pdpQty');
  qtyInput?.addEventListener('change', () => setPdpQty(qtyInput.value));
  qtyInput?.addEventListener('blur', () => setPdpQty(qtyInput.value));

  document.getElementById('pdpAddBtn')?.addEventListener('click', e => pdpAddToCart(e.currentTarget));
  document.getElementById('pdpBuyBtn')?.addEventListener('click', () => pdpBuyNow());

  document.getElementById('pdpPrev')?.addEventListener('click', () => pdpSetGallery(pdpGalleryIndex - 1));
  document.getElementById('pdpNext')?.addEventListener('click', () => pdpSetGallery(pdpGalleryIndex + 1));
  document.getElementById('thumbPrev')?.addEventListener('click', () => scrollThumbs(-1));
  document.getElementById('thumbNext')?.addEventListener('click', () => scrollThumbs(1));

  document.querySelectorAll('.pdp-tab-buttons button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.pdp-tab-buttons button').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.pdp-tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('tab-' + btn.dataset.tab)?.classList.add('active');
    });
  });

  const wrap = document.getElementById('pdpZoomWrap');
  const img = document.getElementById('pdpMainImg');
  wrap?.addEventListener('mouseenter', () => {
    stopPdpAuto();
    wrap.classList.add('zooming');
  });
  wrap?.addEventListener('mousemove', e => {
    if (!img) return;
    const r = wrap.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
    img.style.transformOrigin = `${x}% ${y}%`;
    img.style.transform = 'scale(2.2)';
  });
  wrap?.addEventListener('mouseleave', () => {
    if (img) {
      img.style.transform = 'scale(1)';
      img.style.transformOrigin = 'center center';
    }
    wrap.classList.remove('zooming');
    startPdpAuto();
  });

  const thumbsWrap = document.querySelector('.pdp-thumbs-wrap');
  thumbsWrap?.addEventListener('mouseenter', stopPdpAuto);
  thumbsWrap?.addEventListener('mouseleave', startPdpAuto);
}

function startPdpAuto() {
  stopPdpAuto();
  if (pdpGallery.length < 2) return;
  pdpAutoTimer = setInterval(() => {
    pdpGalleryIndex = (pdpGalleryIndex + 1) % pdpGallery.length;
    renderGallery();
  }, 3400);
}
function stopPdpAuto() {
  if (pdpAutoTimer) { clearInterval(pdpAutoTimer); pdpAutoTimer = null; }
}

function renderGallery() {
  const main = document.getElementById('pdpMainImg');
  if (!main || !pdpGallery.length) return;
  main.style.transform = 'scale(1)';
  main.style.transformOrigin = 'center center';
  main.src = pdpGallery[pdpGalleryIndex];
  main.alt = pdpProduct.name + (pdpSelectedVariant ? ' — ' + pdpSelectedVariant.label : '');

  const counter = document.getElementById('pdpCounter');
  if (counter) counter.textContent = `${pdpGalleryIndex + 1} / ${pdpGallery.length}`;

  const multi = pdpGallery.length > 1;
  ['pdpPrev', 'pdpNext', 'thumbPrev', 'thumbNext'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.visibility = multi ? 'visible' : 'hidden';
  });

  const thumbs = document.getElementById('pdpThumbs');
  if (thumbs) {
    thumbs.innerHTML = pdpGallery.map((src, i) => `
      <button type="button" class="pdp-thumb ${i === pdpGalleryIndex ? 'active' : ''}" onclick="pdpSetGallery(${i})" aria-label="View image ${i + 1}">
        <img src="${src}" alt="View ${i + 1}">
      </button>
    `).join('');
    const active = thumbs.querySelector('.active');
    if (active) {
      const left = active.offsetLeft - thumbs.clientWidth / 2 + active.clientWidth / 2;
      thumbs.scrollTo({ left, behavior: 'smooth' });
    }
  }
}

function pdpSetGallery(i) {
  if (!pdpGallery.length) return;
  pdpGalleryIndex = (i + pdpGallery.length) % pdpGallery.length;
  renderGallery();
  startPdpAuto();
}

function scrollThumbs(dir) {
  const el = document.getElementById('pdpThumbs');
  el?.scrollBy({ left: dir * 220, behavior: 'smooth' });
}

function renderVariantSelect() {
  const box = document.getElementById('pdpVariantBox');
  const sel = document.getElementById('variantSelect');
  if (!box || !sel) return;
  if (!pdpVariants.length) { box.style.display = 'none'; return; }
  box.style.display = 'block';
  sel.innerHTML = pdpVariants.map(v => `
    <option value="${escAttr(v.id)}" ${pdpSelectedVariant && String(v.id) === String(pdpSelectedVariant.id) ? 'selected' : ''}>
      ${escHtml(v.label)} — $${Number(v.price).toFixed(2)}
    </option>
  `).join('');
  const note = document.getElementById('variantNote');
  if (note && pdpSelectedVariant) {
    const st = Number(pdpSelectedVariant.stock || 0);
    note.textContent = `Selected: ${pdpSelectedVariant.label} • SKU ${pdpSelectedVariant.sku || currentSku()} • ${st > 0 ? st + ' in stock' : 'Out of stock'}`;
  }
}

function selectVariant(id) {
  const v = pdpVariants.find(x => String(x.id) === String(id));
  if (!v) return;
  pdpSelectedVariant = v;
  pdpQty = 1;
  pdpGallery = buildGallery(pdpProduct, v);
  pdpGalleryIndex = 0;
  refreshPDP();
}

function setPdpQty(v) {
  const max = Math.max(1, currentStock() || 1);
  pdpQty = Math.max(1, Math.min(Number(v) || 1, max));
  const inp = document.getElementById('pdpQty');
  if (inp) inp.value = pdpQty;
}

function updatePdpInfo() {
  const p = pdpProduct;
  if (!p) return;
  const v = pdpSelectedVariant;
  const price = v ? Number(v.price) : Number(p.price);
  const stock = v ? Number(v.stock || 0) : Number(p.stock || 0);
  const sku = v && v.sku ? v.sku : (p.sku || '');

  const badge = document.getElementById('pdpBadge');
  if (badge) {
    if (p.badge) {
      badge.textContent = p.badge;
      badge.className = 'pdp-badge ' + (p.badgeClass || '');
      badge.style.display = 'block';
    } else badge.style.display = 'none';
  }

  const catLink = document.getElementById('pdpCatLink');
  if (catLink) {
    catLink.textContent = p.catLabel || 'Hardware';
    catLink.href = `products.html?cat=${encodeURIComponent(p.cat)}`;
  }

  const skuEl = document.getElementById('pdpSku');
  if (skuEl) skuEl.textContent = `SKU: ${sku}`;
  const titleEl = document.getElementById('pdpTitle');
  if (titleEl) titleEl.textContent = p.name;
  const ratingEl = document.getElementById('pdpRating');
  if (ratingEl) ratingEl.textContent = `${p.rating || 4.8}`;
  const reviewsEl = document.getElementById('pdpReviews');
  if (reviewsEl) reviewsEl.textContent = `(${p.reviews || 0} reviews)`;
  const descEl = document.getElementById('pdpDesc');
  if (descEl) descEl.textContent = p.description || '';
  const specLine = document.getElementById('pdpSpecLine');
  if (specLine) specLine.textContent = p.spec || '';

  const priceEl = document.getElementById('pdpPrice');
  if (priceEl) priceEl.textContent = `$${price.toFixed(2)}`;

  const cmpEl = document.getElementById('pdpCompare');
  if (cmpEl) {
    const cmp = Number(p.compareAtPrice) || 0;
    if (cmp > price) {
      const save = Math.round(((cmp - price) / cmp) * 100);
      cmpEl.innerHTML = `<s>$${cmp.toFixed(2)}</s> <strong>Save ${save}%</strong>`;
    } else cmpEl.innerHTML = '';
  }

  const unitEl = document.getElementById('pdpUnit');
  if (unitEl) unitEl.textContent = v ? 'per selected size' : 'per unit';

  const stockBadge = document.getElementById('pdpStockBadge');
  if (stockBadge) {
    if (stock <= 0) {
      stockBadge.className = 'pdp-stock-badge out';
      stockBadge.textContent = 'Out of Stock';
    } else if (stock <= 30) {
      stockBadge.className = 'pdp-stock-badge low';
      stockBadge.textContent = `Only ${stock} left`;
    } else {
      stockBadge.className = 'pdp-stock-badge in';
      stockBadge.textContent = `In Stock — ${stock} units`;
    }
  }

  const fill = document.getElementById('pdpStockFill');
  if (fill) fill.style.width = Math.min(100, Math.round((stock / 320) * 100)) + '%';

  const qtyInput = document.getElementById('pdpQty');
  if (qtyInput) {
    const max = Math.max(stock, 1);
    qtyInput.max = max;
    if (pdpQty > max) pdpQty = Math.max(1, stock);
    qtyInput.value = pdpQty;
  }

  const addBtn = document.getElementById('pdpAddBtn');
  const buyBtn = document.getElementById('pdpBuyBtn');
  if (addBtn) {
    addBtn.disabled = stock <= 0;
    addBtn.textContent = stock <= 0 ? 'Out of Stock' : '🛒 Add to Cart';
  }
  if (buyBtn) buyBtn.disabled = stock <= 0;

  const note = document.getElementById('variantNote');
  if (note && v) {
    note.textContent = `Selected: ${v.label} • SKU ${v.sku || sku} • ${stock > 0 ? stock + ' in stock' : 'Out of stock'}`;
  }

  const tabDesc = document.getElementById('tab-desc');
  if (tabDesc) {
    tabDesc.innerHTML = `
      <p>${escHtml(p.description || 'Industrial-grade hardware engineered for demanding jobsite conditions.')}</p>
      ${v ? `<p style="margin-top:10px;color:var(--cyan);font-family:var(--font-mono);font-size:0.82rem;">Selected configuration: ${escHtml(v.label)} (${escHtml(v.sku || sku)})</p>` : ''}
    `;
  }

  const tabSpecs = document.getElementById('tab-specs');
  if (tabSpecs) {
    const rows = [];
    if (v) {
      rows.push(['Selected Size', v.label]);
      rows.push(['Variant SKU', v.sku || '—']);
      rows.push(['Variant Price', `$${Number(v.price).toFixed(2)}`]);
      rows.push(['Variant Stock', `${stock} units`]);
    }
    rows.push(['Base SKU', p.sku || '—']);
    (p.specs || []).forEach(s => rows.push([s.label || '', s.value || '']));
    tabSpecs.innerHTML = `<table class="pdp-spec-table">${rows.map(([k, val]) => `<tr><td>${escHtml(k)}</td><td>${escHtml(val)}</td></tr>`).join('')}</table>`;
  }
}

function renderOtherSizes() {
  const sec = document.getElementById('otherSizesSection');
  const grid = document.getElementById('otherSizesGrid');
  if (!sec || !grid) return;
  if (!pdpVariants.length || pdpVariants.length < 2) {
    sec.style.display = 'none';
    return;
  }
  sec.style.display = 'block';
  grid.innerHTML = pdpVariants.map(v => {
    const stock = Number(v.stock || 0);
    const cls = stock <= 0 ? 'out' : stock <= 30 ? 'low' : 'in';
    const txt = stock <= 0 ? 'Out of stock' : stock <= 30 ? `Only ${stock} left` : 'In stock';
    const active = pdpSelectedVariant && String(v.id) === String(pdpSelectedVariant.id);
    return `
      <div class="size-card ${active ? 'active' : ''}">
        <div class="size-card-top">
          <span class="size-sku">${escHtml(v.sku || '')}</span>
          <span class="size-stock ${cls}">${txt}</span>
        </div>
        <h4>${escHtml(v.label)}</h4>
        <div class="size-price">$${Number(v.price).toFixed(2)}</div>
        <div class="size-actions">
          <button type="button" class="btn btn-outline btn-sm" onclick="pdpSelectVariantFromCard('${escAttr(v.id)}')">${active ? 'Selected' : 'Select'}</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="pdpAddVariantCard('${escAttr(v.id)}', this)" ${stock <= 0 ? 'disabled' : ''}>+ Add</button>
        </div>
      </div>
    `;
  }).join('');
}

function pdpSelectVariantFromCard(id) {
  selectVariant(id);
  const grid = document.querySelector('.pdp-grid');
  if (grid) {
    window.scrollTo({ top: grid.offsetTop - 96, behavior: 'smooth' });
  }
}

function pdpAddVariantCard(id, btn) {
  const rect = btn && btn.getBoundingClientRect ? btn.getBoundingClientRect() : null;
  selectVariant(id);
  if (rect) {
    const proxy = document.createElement('span');
    proxy.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;opacity:0;pointer-events:none;`;
    document.body.appendChild(proxy);
    addVariantToCart(pdpProduct.id, id, 1, proxy);
    setTimeout(() => proxy.remove(), 850);
  } else {
    addVariantToCart(pdpProduct.id, id, 1, null);
  }
}

function renderRelated() {
  const grid = document.getElementById('relatedGrid');
  if (!grid || !pdpProduct) return;
  const p = pdpProduct;
  let rel = PRODUCTS.filter(x => x.id !== p.id && x.cat === p.cat);
  if (rel.length < 4) {
    const extra = PRODUCTS.filter(x => x.id !== p.id && x.featured && !rel.some(r => r.id === x.id));
    rel = rel.concat(extra);
  }
  rel = rel.slice(0, 4);
  grid.innerHTML = rel.length
    ? rel.map(productCardHTML).join('')
    : '<p style="color:var(--muted)">No related products yet.</p>';
}

function pdpAddToCart(btn) {
  if (!pdpProduct) return;
  const stock = currentStock();
  if (stock <= 0) { showToast('This option is out of stock'); return; }
  const qty = Math.max(1, Math.min(pdpQty, stock));
  addVariantToCart(pdpProduct.id, pdpSelectedVariant ? pdpSelectedVariant.id : null, qty, btn || document.getElementById('pdpAddBtn'));
}

function pdpBuyNow() {
  pdpAddToCart(document.getElementById('pdpBuyBtn'));
  openCheckout();
}

function updatePDPSeo(p) {
  const s = SITE_SETTINGS || {};
  const base = (s.canonicalBase || location.origin).replace(/\/$/, '');
  const skuKey = p.sku || p.id;
  const url = `${base}/product/${encodeURIComponent(skuKey)}`;
  const title = `${p.name} — ${s.siteName || 'TOOLTREK HARDWARE'}`;
  const desc = p.description || `Buy ${p.name} at ToolTrek Hardware.`;

  document.title = title;
  const setMeta = (sel, attr, val) => {
    const el = document.querySelector(sel);
    if (el) el.setAttribute(attr, val);
  };
  setMeta('meta[name="description"]', 'content', desc);
  setMeta('link[rel="canonical"]', 'href', url);
  setMeta('meta[property="og:title"]', 'content', title);
  setMeta('meta[property="og:description"]', 'content', desc);
  setMeta('meta[property="og:url"]', 'content', url);

  const rawImg = p.thumbnail || p.image || '/assets/logo-badge.svg';
  const img = rawImg.startsWith('http') ? rawImg : `${base}${rawImg}`;
  setMeta('meta[property="og:image"]', 'content', img);
  setMeta('meta[name="twitter:title"]', 'content', title);
  setMeta('meta[name="twitter:description"]', 'content', desc);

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

  let script = document.getElementById('pdpJsonLd');
  if (!script) {
    script = document.createElement('script');
    script.id = 'pdpJsonLd';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(ld);
}

function refreshPDP() {
  renderVariantSelect();
  renderGallery();
  startPdpAuto();
  updatePdpInfo();
  renderOtherSizes();
}

function renderPDPError(title, msg) {
  const root = document.getElementById('pdpRoot');
  if (!root) return;
  root.innerHTML = `
    <div class="container">
      <div class="pdp-error">
        <h2>${escHtml(title)}</h2>
        <p style="color:var(--muted);margin-bottom:18px;">${escHtml(msg)}</p>
        <a href="products.html" class="btn btn-primary">Browse All Products →</a>
      </div>
    </div>
  `;
}

function initPDP() {
  if (pdpBooted) return;
  pdpBooted = true;

  const key = getPdpKey();
  const root = document.getElementById('pdpRoot');
  if (!root) return;

  if (!key) {
    renderPDPError('No product specified', 'Open a product from the catalog to view details.');
    return;
  }

  const p = PRODUCTS.find(x =>
    String(x.id) === String(key) ||
    (x.sku && x.sku.toLowerCase() === String(key).toLowerCase()) ||
    (x.slug && x.slug === key)
  );

  if (!p) {
    renderPDPError('Product not found', 'The item you are looking for may have been moved or removed.');
    return;
  }

  pdpProduct = p;
  pdpVariants = Array.isArray(p.variants) ? p.variants : [];
  pdpSelectedVariant = pdpVariants.length ? pdpVariants[0] : null;
  pdpQty = 1;
  pdpGallery = buildGallery(p, pdpSelectedVariant);
  pdpGalleryIndex = 0;

  const bc = document.getElementById('pdpBreadcrumb');
  if (bc) {
    bc.innerHTML = `
      <a href="index.html">HOME</a> / <a href="products.html">PRODUCTS</a> /
      <a href="products.html?cat=${encodeURIComponent(p.cat)}">${escHtml(p.catLabel || '')}</a> /
      <span style="color:var(--text)">${escHtml(p.name)}</span>
    `;
  }

  renderPDPShell();
  bindPDPEvents();
  refreshPDP();
  renderRelated();
  updatePDPSeo(p);
}

/* Boot when script.js finishes loading data */
(function () {
  function tryBoot() {
    if (window.TOOLTREK_DATA_LOADED) initPDP();
  }
  window.addEventListener('tooltrek:data-ready', () => initPDP());
  document.addEventListener('DOMContentLoaded', () => {
    if (window.TOOLTREK_DATA_LOADED) tryBoot();
    else setTimeout(tryBoot, 1800);
  });
})();