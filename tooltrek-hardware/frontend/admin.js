/* TOOLTREK ADMIN — shared auth, shell, fetch, toast */
const ADMIN_TOKEN_KEY = 'tooltrek_admin_token';
const ADMIN_USER_KEY = 'tooltrek_admin_user';

function getToken() { return localStorage.getItem(ADMIN_TOKEN_KEY); }
function setToken(t) { localStorage.setItem(ADMIN_TOKEN_KEY, t); }
function getUser() { try { return JSON.parse(localStorage.getItem(ADMIN_USER_KEY) || 'null'); } catch { return null; } }
function setUser(u) { localStorage.setItem(ADMIN_USER_KEY, JSON.stringify(u)); }

function adminLogout() {
  localStorage.removeItem(ADMIN_TOKEN_KEY);
  localStorage.removeItem(ADMIN_USER_KEY);
  location.href = 'login.html';
}

async function adminFetch(url, opts = {}) {
  const token = getToken();
  const headers = { ...(opts.headers || {}) };
  if (token) headers['Authorization'] = 'Bearer ' + token;
  const isForm = typeof FormData !== 'undefined' && opts.body instanceof FormData;
  if (opts.body && !isForm) {
    headers['Content-Type'] = 'application/json';
    if (typeof opts.body !== 'string') opts.body = JSON.stringify(opts.body);
  }
  const res = await fetch(url, { ...opts, headers });
  if (res.status === 401) {
    adminLogout();
    throw new Error('Session expired — please log in again.');
  }
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function adminToast(msg, type = 'info') {
  let stack = document.getElementById('toastStack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'toastStack';
    stack.className = 'toast-stack';
    document.body.appendChild(stack);
  }
  const t = document.createElement('div');
  t.className = 'toast' + (type === 'error' ? ' error' : '');
  t.textContent = msg;
  stack.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

function openAdminModal(id) { document.getElementById(id)?.classList.add('open'); }
function closeAdminModal(id) { document.getElementById(id)?.classList.remove('open'); }

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function mountAdminSidebar(active) {
  const el = document.getElementById('adminSidebar');
  if (!el) return;
  el.innerHTML = `
    <div class="admin-brand">
      <img src="../assets/logo-badge.svg" alt="TOOLTREK" class="brand-mark" />
      <div class="brand-text"><span class="brand-name">TOOLTREK</span><span class="brand-sub">ADMIN</span></div>
    </div>
    <nav class="admin-nav">
      <a href="index.html" class="${active === 'dashboard' ? 'active' : ''}">📊 Dashboard</a>
      <a href="products.html" class="${active === 'products' ? 'active' : ''}">📦 Products</a>
      <a href="categories.html" class="${active === 'categories' ? 'active' : ''}">🗂️ Categories</a>
      <a href="orders.html" class="${active === 'orders' ? 'active' : ''}">🧾 Orders</a>
      <a href="quotes.html" class="${active === 'quotes' ? 'active' : ''}">💬 Quotes</a>
      <a href="settings.html" class="${active === 'settings' ? 'active' : ''}">⚙️ Settings</a>
    </nav>
    <div class="admin-sidebar-footer">
      <a href="../index.html" target="_blank">🌐 View Storefront</a>
      <button onclick="adminLogout()">🚪 Logout</button>
    </div>
  `;
}

async function guardAdmin() {
  const token = getToken();
  if (!token) { location.href = 'login.html'; return false; }
  try {
    const me = await adminFetch('/api/auth/me');
    setUser(me.user);
    const el = document.getElementById('adminUser');
    if (el) el.textContent = `${me.user.username} (${me.user.role})`;
    return true;
  } catch {
    return false;
  }
}