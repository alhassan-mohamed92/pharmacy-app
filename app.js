'use strict';
/* ============ صيدلية الحسن والحسين — نسخة الويب ============ */
/* نفس نموذج بيانات التطبيق (v1): sales / expenses / withdrawals / payments / shortages / drawer / companies / barcodes */

const APP_VERSION = '1.1.0-web (13-12)';
const BRANCH_LABEL = { naser: 'النواصر', abugadal: 'أبو جدال' };
const CLOSED_BRANCHES = { abugadal: true };

const DEFAULT_DB = () => ({
  v: 1,
  sales: [], expenses: [], shortages: [], withdrawals: [], payments: [],
  drawer: [], salaries: [], fixed: [],
  companies: ['ابن سينا', 'اوفرسيز', 'المدينة للمستلزمات', 'مكتب التقوي', 'المتحدة', 'المؤسسة', 'ايبيكو',
    'فالكون تجميل', 'مراجعة المتحدة', 'هاي فارما', 'سفنكس فارما', 'الأقصر الدولية', 'كاش شهر', 'تجميل', 'أخرى',
    'مالتي فارما', 'كاش', 'مكتب الاتحاد', 'مكتب الرازي', 'الطارق', 'مكتب الاخوة', 'مشتريات', 'مسحوبات من ياسر', 'مشتريات ادوية'],
  barcodes: {},
  settings: { theme: 'light', font: 1, branch: 'naser', syncUrl: '', lastSync: 0 },
  meta: { createdAt: Date.now(), version: APP_VERSION }
});

let db = null;
let mutated = false;
const ui = { tab: 'today', branch: 'naser', date: todayISO(), month: thisMonth(), company: '' };

/* ---------- helpers ---------- */
const IC = {
  trash: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>',
  cam: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M3 8h3l2-3h8l2 3h3v11H3z"/><circle cx="12" cy="13" r="3.4"/></svg>',
  copy: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="9" y="9" width="11" height="12" rx="2"/><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>',
  down: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 4v12M6 12l6 6 6-6M5 20h14"/></svg>',
  up: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 20V8M6 12l6-6 6 6M5 4h14"/></svg>'
};
function uid() { return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function todayISO(d) { const x = d || new Date(); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
function thisMonth(d) { return (d || todayISO()).slice(0, 7); }
function n(v) { const x = Number(v); return isFinite(x) ? x : 0; }
function money(v) { const x = n(v); return x.toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function bLabel(id) { return BRANCH_LABEL[id] || id; }
function daysInMonth(ym) { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); }
function prevMonth(ym) { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 2, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
function monthLabel(ym) { const [y, m] = ym.split('-').map(Number); return AR_MONTHS[m - 1] + ' ' + y; }
function dayLabel(iso) { const d = new Date(iso + 'T00:00:00'); return d.getDate() + ' ' + AR_MONTHS[d.getMonth()]; }
function toast(msg) {
  const t = document.getElementById('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2400);
}

/* ---------- storage (IndexedDB, with localStorage fallback) ---------- */
const IDB_NAME = 'pharm-web', IDB_STORE = 'kv';
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(IDB_NAME, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(IDB_STORE)) r.result.createObjectStore(IDB_STORE); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function storeGet(key) {
  try { const d = await idb(); return await new Promise((res, rej) => { const t = d.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key); t.onsuccess = () => res(t.result); t.onerror = () => rej(t.error); }); }
  catch (e) { try { return JSON.parse(localStorage.getItem('pharm.v1') || 'null'); } catch (_) { return null; } }
}
async function storeSet(key, val) {
  try { const d = await idb(); await new Promise((res, rej) => { const t = d.transaction(IDB_STORE, 'readwrite').objectStore(IDB_STORE).put(val, key); t.onsuccess = () => res(); t.onerror = () => rej(t.error); }); }
  catch (e) { try { localStorage.setItem('pharm.v1', JSON.stringify(val)); } catch (_) { toast('مساحة التخزين اتملت'); } }
}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { storeSet('db', db); }, 120);
}
function applyPrefs() {
  document.documentElement.setAttribute('data-theme', db.settings.theme === 'dark' ? 'dark' : 'light');
  document.documentElement.style.setProperty('--fs', db.settings.font || 1);
}

/* ---------- data ops ---------- */
function recTs(r) { return n(r.ts) || 0; }
function upsert(type, rec) {
  const arr = db[type]; const i = arr.findIndex(x => x.id === rec.id);
  rec.ts = Date.now();
  if (i >= 0) arr[i] = Object.assign(arr[i], rec); else arr.push(rec);
  mutated = true; save(); dirty = true; updateSyncDot(); return rec;
}
function remove(type, id) {
  const arr = db[type]; const i = arr.findIndex(x => x.id === id);
  if (i >= 0) { arr[i].del = true; arr[i].ts = Date.now(); mutated = true; save(); dirty = true; updateSyncDot(); }
}
function alive(type, filter) { return db[type].filter(r => !r.del).filter(filter || (() => true)); }
function saleFor(date, branch) { return alive('sales', r => r.date === date && r.branch === branch)[0] || null; }
function saleValue(s) { return s ? (n(s.shift) || (n(s.cash) + n(s.visa) + n(s.credit))) : 0; }
function dayTotals(date, branch) {
  const s = saleFor(date, branch);
  const ex = alive('expenses', r => r.date === date && r.branch === branch).reduce((a, r) => a + n(r.amount), 0);
  const wd = alive('withdrawals', r => r.date === date && r.branch === branch).reduce((a, r) => a + n(r.amount), 0);
  const pay = alive('payments', r => r.date === date && r.branch === branch).reduce((a, r) => a + n(r.amount), 0);
  const sale = saleValue(s);
  return { sale, expenses: ex, withdrawals: wd, payments: pay, net: sale - ex, hasSale: !!s };
}
function monthTotals(ym, branch) {
  const f = r => (!branch || r.branch === branch);
  const sales = alive('sales', r => r.date.startsWith(ym) && f(r));
  const ex = alive('expenses', r => r.date.startsWith(ym) && f(r));
  const wd = alive('withdrawals', r => r.date.startsWith(ym) && f(r));
  const pay = alive('payments', r => r.date.startsWith(ym) && f(r));
  const t = { sale: 0, expenses: 0, withdrawals: 0, payments: 0, net: 0, days: sales.length };
  sales.forEach(r => t.sale += saleValue(r));
  ex.forEach(r => t.expenses += n(r.amount));
  wd.forEach(r => t.withdrawals += n(r.amount));
  pay.forEach(r => t.payments += n(r.amount));
  t.net = t.sale - t.expenses;
  return t;
}
function companyTotals(ym, branch) {
  const f = r => (!branch || r.branch === branch);
  const out = {};
  const touch = c => (out[c] = out[c] || { wd: 0, pay: 0 });
  alive('withdrawals', r => r.date.startsWith(ym) && f(r)).forEach(r => { touch(r.company); out[r.company].wd += n(r.amount); });
  alive('payments', r => r.date.startsWith(ym) && f(r)).forEach(r => { touch(r.company); out[r.company].pay += n(r.amount); });
  return out;
}

/* ---------- sync ---------- */
let dirty = false;
function updateSyncDot() {
  const d = document.getElementById('syncdot'); if (!d) return;
  const on = !!(db.settings && db.settings.ghToken);
  d.className = 'dotl ' + (!on ? 'off' : (dirty ? 'off' : 'ok'));
  const lbl = document.getElementById('synclabel');
  if (lbl) lbl.textContent = !on ? 'البيانات على الجهاز (مفيش مزامنة)' : (dirty ? 'فيه تعديلات لسه بتترفع…' : 'متزامن');
}
const SYNC_TYPES = ['sales', 'expenses', 'withdrawals', 'payments', 'shortages', 'drawer'];
function ensureArrays() {
  ['sales', 'expenses', 'withdrawals', 'payments', 'shortages', 'drawer', 'salaries', 'fixed'].forEach(t => { if (!Array.isArray(db[t])) db[t] = []; });
  if (!Array.isArray(db.companies)) db.companies = DEFAULT_DB().companies.slice();
  if (!db.barcodes || typeof db.barcodes !== 'object') db.barcodes = {};
  if (!db.settings) db.settings = DEFAULT_DB().settings;
}
function mergeInto(type, incoming) {
  if (!Array.isArray(incoming)) return 0;
  if (!Array.isArray(db[type])) db[type] = [];
  let changed = 0;
  const map = new Map(db[type].map(r => [r.id, r]));
  incoming.forEach(r => {
    if (!r || !r.id) return;
    const cur = map.get(r.id);
    if (!cur || recTs(r) > recTs(cur)) { map.set(r.id, r); changed++; }
  });
  db[type] = Array.from(map.values());
  return changed;
}
async function syncNow(silent) {
  const url = (db.settings.syncUrl || '').trim();
  if (!url) { if (!silent) toast('مفيش رابط مزامنة في الإعدادات'); return false; }
  try {
    if (!silent) toast('بيزامن…');
    const res = await fetch(url + (url.includes('?') ? '&' : '?') + 'action=all', { method: 'GET', redirect: 'follow' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const remote = await res.json();
    let changed = 0;
    SYNC_TYPES.forEach(t => { changed += mergeInto(t, remote[t]); });
    save();
    const payload = { action: 'bulk' };
    SYNC_TYPES.forEach(t => payload[t] = db[t]);
    payload.companies = db.companies; payload.barcodes = db.barcodes;
    const pr = await fetch(url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
    if (!pr.ok) throw new Error('HTTP ' + pr.status);
    dirty = false; db.settings.lastSync = Date.now(); save(); updateSyncDot(); render();
    if (!silent) toast(changed ? ('اتزامن — اتحدّث ' + changed + ' سجل') : 'متزامن');
    return true;
  } catch (e) { console.error(e); if (!silent) toast('المزامنة فشلت — البيانات محفوظة على الجهاز'); return false; }
}


/* ---------- GitHub sync ---------- */
const GH_API = 'https://api.github.com';
const b64enc = (str) => {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(bin);
};
const b64dec = (b64) => {
  const bin = atob(String(b64).replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
};
function ghConf() {
  const st = db.settings || {};
  return { token: st.ghToken || '', repo: st.ghRepo || 'alhassan-mohamed92/pharmacy-data', path: 'data.json' };
}
function ghHeaders(token) {
  return { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
}
function ghCounts(d) {
  const o = {};
  if (!d) return o;
  ['sales', 'expenses', 'withdrawals', 'payments', 'shortages', 'drawer'].forEach(t => { o[t] = Array.isArray(d[t]) ? d[t].length : 0; });
  return o;
}
async function ghPull() {
  const c = ghConf();
  const url = GH_API + '/repos/' + c.repo + '/contents/' + c.path;
  const meta = await fetch(url + '?ref=main&t=' + Date.now(), { headers: ghHeaders(c.token) });
  if (meta.status === 404) return { missing: true };
  if (meta.status === 401 || meta.status === 403) throw new Error('المفتاح مرفوض — اتأكد إنه لسه شغال');
  if (!meta.ok) throw new Error('قراءة الريبو فشلت (HTTP ' + meta.status + ') — مش هكتب أي حاجة');
  const j = await meta.json();
  const sha = j && j.sha;
  let txt = '';
  if (j && j.content && j.encoding !== 'none') {
    txt = b64dec(j.content);
  } else {
    const raw = await fetch(url + '?ref=main&t=' + Date.now(), { headers: Object.assign({}, ghHeaders(c.token), { Accept: 'application/vnd.github.raw' }) });
    if (!raw.ok) throw new Error('تحميل الملف من الريبو فشل (HTTP ' + raw.status + ') — مش هكتب أي حاجة');
    txt = await raw.text();
  }
  if (!txt || !txt.trim()) throw new Error('ملف الريبو رجع فاضي — المزامنة اتوقفت ومحصلش أي كتابة');
  let data;
  try { data = JSON.parse(txt); }
  catch (e) { throw new Error('ملف الريبو مش JSON سليم — المزامنة اتوقفت ومحصلش أي كتابة'); }
  return { data: data, sha: sha };
}
async function ghPush(sha, remoteCounts) {
  const c = ghConf();
  const payload = { v: 1, sales: db.sales, expenses: db.expenses, shortages: db.shortages, withdrawals: db.withdrawals, payments: db.payments, drawer: db.drawer, salaries: db.salaries, companies: db.companies, barcodes: db.barcodes, fixed: db.fixed };
  const mine = ghCounts(payload);
  if (!mine.sales && !mine.expenses && !mine.withdrawals && !mine.payments) throw new Error('مفيش بيانات على الجهاز — مش هرفع ملف فاضي');
  if (remoteCounts) {
    const bad = Object.keys(remoteCounts).filter(k => (mine[k] || 0) < remoteCounts[k]);
    if (bad.length) throw new Error('الرفع اتوقف: الريبو فيه سجلات أكتر من الجهاز (' + bad.join('، ') + ')');
  }
  const body = { message: 'sync ' + new Date().toISOString(), content: b64enc(JSON.stringify(payload)), branch: 'main' };
  if (sha) body.sha = sha;
  const r = await fetch(GH_API + '/repos/' + c.repo + '/contents/' + c.path, { method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json' }, ghHeaders(c.token)), body: JSON.stringify(body) });
  if (!r.ok) { const t = await r.text(); throw new Error('push HTTP ' + r.status + ' ' + t.slice(0, 80)); }
  return true;
}
let syncing = false;
async function ghSync(silent) {
  const c = ghConf();
  if (!c.token) { if (!silent) toast('اربط المزامنة الأول بمفتاح الوصول'); return false; }
  if (syncing) return false;
  syncing = true; updateSyncDot();
  try {
    if (!silent) toast('بيزامن مع GitHub…');
    const remote = await ghPull();
    let changed = 0;
    const remoteCounts = remote.data ? ghCounts(remote.data) : null;
    if (remote.data) {
      SYNC_TYPES.concat(['salaries', 'fixed']).forEach(t => { try { changed += mergeInto(t, remote.data[t]); } catch (e) { } });
      if (Array.isArray(remote.data.companies)) remote.data.companies.forEach(x => { if (x && !db.companies.includes(x)) db.companies.push(x); });
      if (remote.data.barcodes) db.barcodes = Object.assign({}, remote.data.barcodes, db.barcodes);
      save();
    }
    await ghPush(remote.sha, remoteCounts);
    db.settings.lastSync = Date.now(); dirty = false; save();
    if (!silent) { render(); toast(changed ? ('اتزامن — ' + changed + ' سجل جديد') : 'متزامن'); }
    return true;
  } catch (e) {
    console.error(e);
    if (!silent) toast('المزامنة فشلت: ' + String(e.message || e).slice(0, 60));
    return false;
  } finally { syncing = false; updateSyncDot(); }
}
async function ghConnect() {
  const tok = (document.getElementById('gh_token') || {}).value || '';
  const repo = ((document.getElementById('gh_repo') || {}).value || '').trim() || 'alhassan-mohamed92/pharmacy-data';
  if (!tok.trim()) { toast('الصق مفتاح الوصول'); return; }
  db.settings.ghToken = tok.trim(); db.settings.ghRepo = repo; save();
  try {
    const r = await fetch(GH_API + '/repos/' + repo, { headers: ghHeaders(db.settings.ghToken) });
    if (r.status === 401 || r.status === 403) { db.settings.ghToken = ''; save(); toast('المفتاح مرفوض — اتأكد إنه لسه شغال'); render(); return; }
    if (!r.ok) { toast('مش لاقي الريبو (' + r.status + ')'); return; }
    toast('اتربط ✓'); render(); ghSync(false);
  } catch (e) { toast('مش قادر أوصل GitHub — اتأكد من النت'); }
}
function ghDisconnect() { db.settings.ghToken = ''; save(); toast('اتفصل الجهاز — المفتاح اتشال من المتصفح'); render(); }


/* ---------- charts (SVG, no libs) ---------- */
const C_NAVY = '#17266C', C_TEAL = '#48AAB3', C_AMBER = '#D98324', C_LINE = '#E2E9EF';
function svgBars(items, opts) {
  const o = Object.assign({ h: 150, gap: 2, color: C_TEAL, color2: null, labelEvery: 5 }, opts || {});
  if (!items.length) return '<div class="empty">مفيش بيانات</div>';
  const W = 320, H = o.h, pad = 18;
  const max = Math.max.apply(null, items.map(i => o.color2 ? Math.max(i.value, i.value2 || 0) : i.value)) || 1;
  const bw = (W - pad * 2) / items.length;
  let bars = '';
  items.forEach((it, idx) => {
    const x = pad + idx * bw;
    const bh = it.value > 0 ? Math.max(3, (it.value / max) * (H - 26)) : 0;
    bars += '<rect x="' + (x + o.gap / 2).toFixed(1) + '" y="' + (H - 18 - bh).toFixed(1) + '" width="' + Math.max(1, bw - o.gap).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="2" fill="' + o.color + '"/>';
    if (o.color2 && it.value2) {
      const bh2 = Math.max(0, (it.value2 / max) * (H - 26));
      bars += '<rect x="' + (x + o.gap / 2).toFixed(1) + '" y="' + (H - 18 - bh) + '" width="' + Math.max(1, bw - o.gap).toFixed(1) + '" height="' + bh2.toFixed(1) + '" rx="2" fill="' + o.color2 + '" opacity="0.85"/>';
    }
    if (idx % o.labelEvery === 0) bars += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 5) + '" font-size="8" fill="#8C9AAE" text-anchor="middle">' + it.label + '</text>';
  });
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="direction:ltr;display:block">' +
    '<line x1="' + pad + '" y1="' + (H - 18) + '" x2="' + (W - pad) + '" y2="' + (H - 18) + '" stroke="' + C_LINE + '" stroke-width="1"/>' + bars + '</svg>' +
    '<div class="row" style="justify-content:space-between;margin-top:6px"><span class="hint">أعلى قيمة: ' + money(max) + '</span></div>';
}
function svgSplit(parts) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  if (!total) return '<div class="empty">مفيش بيانات</div>';
  let x = 0; let rects = '';
  parts.forEach(p => {
    const w = (p.value / total) * 300;
    if (w > 0) rects += '<rect x="' + x.toFixed(1) + '" y="0" width="' + w.toFixed(1) + '" height="16" fill="' + p.color + '"/>';
    x += w;
  });
  return '<svg viewBox="0 0 300 16" width="100%" height="16" preserveAspectRatio="none" style="direction:ltr;border-radius:6px;overflow:hidden">' + rects + '</svg>' +
    '<div class="row wrap" style="gap:10px;margin-top:8px">' + parts.map(p => '<span class="hint"><span style="color:' + p.color + '">■</span> ' + p.label + ' ' + money(p.value) + '</span>').join('') + '</div>';
}

function kfmt(v) { const x = n(v); if (Math.abs(x) >= 1000) { const k = x / 1000; return (Math.abs(k) >= 10 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, '')) + 'k'; } return String(Math.round(x)); }
function svgGrouped(items, opts) {
  const o = Object.assign({ h: 170, barW: 13, gapIn: 4, gapOut: 16 }, opts || {});
  if (!items.length) return '<div class="empty">مفيش بيانات</div>';
  const max = Math.max.apply(null, items.map(i => Math.max(i.a || 0, i.b || 0))) || 1;
  const groupW = o.barW * 2 + o.gapIn + o.gapOut;
  const W = items.length * groupW + 16, H = o.h, baseY = H - 20, top = 18;
  let g = '';
  items.forEach((it, i) => {
    const x0 = 8 + i * groupW + o.gapOut / 2;
    const ha = (it.a || 0) > 0 ? Math.max(2, (it.a / max) * (baseY - top)) : 0;
    const hb = (it.b || 0) > 0 ? Math.max(2, (it.b / max) * (baseY - top)) : 0;
    g += '<rect x="' + x0.toFixed(1) + '" y="' + (baseY - ha).toFixed(1) + '" width="' + o.barW + '" height="' + ha.toFixed(1) + '" rx="2" fill="' + C_TEAL + '"/>';
    g += '<rect x="' + (x0 + o.barW + o.gapIn).toFixed(1) + '" y="' + (baseY - hb).toFixed(1) + '" width="' + o.barW + '" height="' + hb.toFixed(1) + '" rx="2" fill="' + C_NAVY + '"/>';
    if (it.a) g += '<text x="' + (x0 + o.barW / 2).toFixed(1) + '" y="' + (baseY - ha - 4).toFixed(1) + '" font-size="9" fill="#5A6B85" text-anchor="middle">' + kfmt(it.a) + '</text>';
    if (it.b) g += '<text x="' + (x0 + o.barW * 1.5 + o.gapIn).toFixed(1) + '" y="' + (baseY - hb - 4).toFixed(1) + '" font-size="9" fill="#5A6B85" text-anchor="middle">' + kfmt(it.b) + '</text>';
    g += '<text x="' + (x0 + o.barW + o.gapIn / 2).toFixed(1) + '" y="' + (H - 6) + '" font-size="9" fill="#8C9AAE" text-anchor="middle">' + it.label + '</text>';
  });
  return '<div style="overflow-x:auto;direction:ltr;-webkit-overflow-scrolling:touch"><svg viewBox="0 0 ' + W + ' ' + H + '" style="direction:ltr;display:block;width:' + Math.max(320, W) + 'px;height:' + H + 'px">' +
    '<line x1="6" y1="' + baseY + '" x2="' + (W - 6) + '" y2="' + baseY + '" stroke="' + C_LINE + '"/>' + g + '</svg></div>' +
    '<div class="row wrap" style="gap:12px;margin-top:6px;justify-content:flex-end"><span class="hint"><span style="color:' + C_TEAL + '">■</span> بيع</span><span class="hint"><span style="color:' + C_NAVY + '">■</span> مصروفات</span></div>';
}
function svgStacked(items, opts) {
  const o = Object.assign({ h: 170, barW: 20, gapOut: 14 }, opts || {});
  if (!items.length) return '<div class="empty">مفيش بيانات</div>';
  const totals = items.map(i => i.parts.reduce((a, p) => a + (p.v || 0), 0));
  const max = Math.max.apply(null, totals) || 1;
  const W = items.length * (o.barW + o.gapOut) + 16, H = o.h, baseY = H - 20, top = 18;
  let g = '';
  items.forEach((it, i) => {
    const x = 8 + i * (o.barW + o.gapOut) + o.gapOut / 2;
    let y = baseY;
    it.parts.forEach(p => {
      const h = p.v > 0 ? Math.max(1, (p.v / max) * (baseY - top)) : 0;
      if (h > 0) { y -= h; g += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + o.barW + '" height="' + h.toFixed(1) + '" fill="' + p.color + '"/>'; }
    });
    if (totals[i]) g += '<text x="' + (x + o.barW / 2).toFixed(1) + '" y="' + (y - 4).toFixed(1) + '" font-size="9" fill="#5A6B85" text-anchor="middle">' + kfmt(totals[i]) + '</text>';
    g += '<text x="' + (x + o.barW / 2).toFixed(1) + '" y="' + (H - 6) + '" font-size="9" fill="#8C9AAE" text-anchor="middle">' + it.label + '</text>';
  });
  return '<div style="overflow-x:auto;direction:ltr;-webkit-overflow-scrolling:touch"><svg viewBox="0 0 ' + W + ' ' + H + '" style="direction:ltr;display:block;width:' + Math.max(320, W) + 'px;height:' + H + 'px">' +
    '<line x1="6" y1="' + baseY + '" x2="' + (W - 6) + '" y2="' + baseY + '" stroke="' + C_LINE + '"/>' + g + '</svg></div>';
}
function svgDayBars(items, opts) {
  const o = Object.assign({ h: 190, barW: 20, gapOut: 8 }, opts || {});
  if (!items.length) return '<div class="empty">مفيش بيانات</div>';
  const max = Math.max.apply(null, items.map(i => i.value || 0)) || 1;
  const padL = 34, W = padL + items.length * (o.barW + o.gapOut) + 10, H = o.h, baseY = H - 22, top = 14;
  let g = '';
  [0, 0.5, 1].forEach(f => {
    const y = baseY - f * (baseY - top);
    g += '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - 6) + '" y2="' + y.toFixed(1) + '" stroke="' + C_LINE + '" stroke-dasharray="' + (f ? '3 3' : '0') + '"/>';
    g += '<text x="' + (padL - 5) + '" y="' + (y + 3).toFixed(1) + '" font-size="8" fill="#8C9AAE" text-anchor="end">' + kfmt(max * f) + '</text>';
  });
  items.forEach((it, i) => {
    const x = padL + i * (o.barW + o.gapOut) + o.gapOut / 2;
    const h = (it.value || 0) > 0 ? Math.max(2, (it.value / max) * (baseY - top)) : 0;
    if (h > 0) g += '<rect x="' + x.toFixed(1) + '" y="' + (baseY - h).toFixed(1) + '" width="' + o.barW + '" height="' + h.toFixed(1) + '" rx="2" fill="' + C_TEAL + '"/>';
    g += '<text x="' + (x + o.barW / 2).toFixed(1) + '" y="' + (H - 6) + '" font-size="9" fill="#8C9AAE" text-anchor="middle">' + it.label + '</text>';
  });
  return '<div style="overflow-x:auto;direction:ltr;-webkit-overflow-scrolling:touch"><svg viewBox="0 0 ' + W + ' ' + H + '" style="direction:ltr;display:block;width:' + Math.max(320, W) + 'px;height:' + H + 'px">' + g + '</svg></div>';
}

/* ---------- render ---------- */
function render() {
  applyPrefs();
  const v = document.getElementById('view');
  const fns = { today: viewToday, expenses: viewExpenses, companies: viewCompanies, shortages: viewShortages, reports: viewReports, settings: viewSettings };
  v.innerHTML = (fns[ui.tab] || viewToday)();
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
  updateSyncDot();
}
function branchChips(fn) {
  return '<div class="chips">' + Object.keys(BRANCH_LABEL).map(id =>
    `<button class="chip ${ui.branch === id ? 'on' : ''}" onclick="${fn}('${id}')">${bLabel(id)}${CLOSED_BRANCHES[id] ? ' <span class="tag">(مقفول)</span>' : ''}</button>`
  ).join('') + '</div>';
}

function viewToday() {
  const t = dayTotals(ui.date, ui.branch);
  const s = saleFor(ui.date, ui.branch);
  const ex = alive('expenses', r => r.date === ui.date && r.branch === ui.branch);
  const wd = alive('withdrawals', r => r.date === ui.date && r.branch === ui.branch);
  return `
  <div class="card">
    <div class="row wrap" style="gap:10px">
      <div class="grow"><label class="f">التاريخ</label><input type="date" value="${ui.date}" onchange="setDate(this.value)"></div>
      <div class="grow"><label class="f">الفرع</label>${branchChips('setBranch')}</div>
    </div>
  </div>

  <div class="kpis" style="margin-bottom:12px">
    <div class="kpi teal"><div class="k">بيع اليوم</div><div class="v">${money(t.sale)}</div></div>
    <div class="kpi warn"><div class="k">مصروفات</div><div class="v">${money(t.expenses)}</div></div>
    <div class="kpi navy"><div class="k">مسحوبات</div><div class="v">${money(t.withdrawals)}</div></div>
    <div class="kpi ok"><div class="k">الصافي</div><div class="v">${money(t.net)}</div></div>
  </div>

  <div class="card">
    <h2><span class="dot"></span>بيع اليوم</h2>
    ${s ? `
      <div class="row"><div class="grow"><div style="font-size:1.5em;font-weight:800;color:var(--teal)">${money(saleValue(s))}</div>
      ${s.note ? `<div class="d">${esc(s.note)}</div>` : ''}</div>
      <button class="ghost" onclick="editSale('${s.id}')">تعديل</button>
      <button class="mini danger" onclick="delSale('${s.id}')">${IC.trash}</button></div>
      ${(n(s.cash) || n(s.visa) || n(s.credit)) ? `<div class="hint" style="margin-top:8px">كاش ${money(s.cash)} · فيزا ${money(s.visa)} · آجل ${money(s.credit)}</div>` : ''}
    ` : `
      <label class="f">إجمالي بيع اليوم</label>
      <input id="s_shift" type="number" inputmode="decimal" placeholder="0" style="font-size:1.2em;font-weight:700">
      <details style="margin-top:8px"><summary class="hint">تقسيم كاش / فيزا / آجل (اختياري)</summary>
        <div class="row" style="gap:8px;margin-top:6px">
          <div class="grow"><label class="f">كاش</label><input id="s_cash" type="number" inputmode="decimal" placeholder="0"></div>
          <div class="grow"><label class="f">فيزا</label><input id="s_visa" type="number" inputmode="decimal" placeholder="0"></div>
          <div class="grow"><label class="f">آجل</label><input id="s_credit" type="number" inputmode="decimal" placeholder="0"></div>
        </div></details>
      <label class="f">ملاحظة (اختياري)</label><input id="s_note" placeholder="">
      <button class="primary" onclick="saveSale()">حفظ بيع اليوم</button>
    `}
  </div>

  <div class="card">
    <div class="row" style="align-items:center;gap:8px">
      <h2 style="margin:0"><span class="dot"></span>دعم الدرج</h2>
      <div class="spacer" style="flex:1"></div>
      <button class="primary" style="width:auto;padding:8px 14px;font-size:.95em" onclick="openDrawerSheet()">+ دعم الدرج</button>
    </div>
    ${(() => { const dr = drawerRecs(ui.date, ui.branch), dm = drawerMonthRecs(ui.month, ui.branch);
      const ds = dr.reduce((a, r) => a + n(r.amount), 0), ms = dm.reduce((a, r) => a + n(r.amount), 0);
      return dr.length ? `<div class="row" style="margin-top:10px;align-items:flex-end"><div class="grow"><div class="hint">دعم النهاردة</div><div style="font-size:1.35em;font-weight:800;color:#1F9D55">${money(ds)}</div></div><div class="hint">${dr.length} سجل</div></div>
      <ul class="list">${dr.map(r => `<li class="item"><div class="grow"><div class="t">${esc(r.source || '—')} · ${esc(bLabel(r.branch))}</div>${r.note ? `<div class="d">${esc(r.note)}</div>` : ''}</div><div class="amt" style="color:#1F9D55">+${money(r.amount)}</div><button class="mini danger" onclick="delDrawer('${r.id}')">${IC.trash}</button></li>`).join('')}</ul>`
      : '<div class="empty">مفيش دعم درج مسجل النهاردة.</div>' + (dm.length ? `<div class="hint" style="margin-top:6px">${dm.length} سجل الشهر ده</div>` : '');
    })()}
    <div class="sep"></div>
    <div class="row"><span class="hint">إجمالي ${esc(monthLabel(ui.month))}</span><div style="flex:1"></div><b>${money(drawerMonthRecs(ui.month, ui.branch).reduce((a, r) => a + n(r.amount), 0))}</b></div>
    <div class="hint" style="margin-top:6px;color:#8C9AAE">دعم الدرج مش بيع ومش مصروف — خارج الصافي التشغيلي</div>
  </div>
  <div class="sheet" id="drawerSheet"><div class="inner">
    <h3>إضافة دعم درج</h3>
    <label class="f">التاريخ</label><input id="d_date" type="date" value="${ui.date}">
    <label class="f">الفرع</label>
    <select id="d_branch"><option value="naser">النواصر</option><option value="abugadal">أبو جدال</option></select>
    <label class="f">المصدر</label>
    <div class="row" style="gap:8px"><div class="grow"><input id="d_source" placeholder="مصدر الدعم"></div><button class="ghost" style="width:auto;padding:0 14px" onclick="document.getElementById('d_source').value='الحسن'">الحسن</button></div>
    <label class="f">المبلغ</label><input id="d_amount" type="number" inputmode="decimal" placeholder="0">
    <label class="f">ملاحظة (اختياري)</label><input id="d_note" placeholder="اختياري">
    <button class="primary" onclick="addDrawer()">حفظ</button>
    <button class="ghost" style="width:100%;margin-top:8px" onclick="document.getElementById('drawerSheet').classList.remove('open')">إلغاء</button>
  </div></div>

  <div class="card">
    <h2><span class="dot"></span>مصروفات اليوم</h2>
    ${ex.length ? `<ul class="list">${ex.map(e => `
      <li class="item"><div class="grow"><div class="t">${esc(e.item)}</div>${e.note ? `<div class="d">${esc(e.note)}</div>` : ''}</div>
      <div class="amt">${money(e.amount)}</div>
      <button class="mini danger" onclick="delExpense('${e.id}')">${IC.trash}</button></li>`).join('')}</ul>`
      : '<div class="empty">مفيش مصروفات النهاردة</div>'}
    <div class="sep"></div>
    <div class="row" style="gap:8px">
      <div class="grow"><input id="e_item" placeholder="البند"></div>
      <div style="width:110px"><input id="e_amount" type="number" inputmode="decimal" placeholder="المبلغ"></div>
    </div>
    <button class="ghost" style="width:100%;margin-top:8px" onclick="addExpense()">+ إضافة مصروف</button>
  </div>

  ${wd.length ? `<div class="card"><h2><span class="dot"></span>مسحوبات النهاردة</h2><ul class="list">
    ${wd.map(r => `<li class="item"><div class="grow"><div class="t">${esc(r.company)}</div>${r.note ? `<div class="d">${esc(r.note)}</div>` : ''}</div>
    <div class="amt">${money(r.amount)}</div><button class="mini danger" onclick="delMove('withdrawals','${r.id}')">${IC.trash}</button></li>`).join('')}
  </ul></div>` : ''}

  <div class="card">
    <h2><span class="dot"></span>آخر ٧ أيام — ${esc(bLabel(ui.branch))}</h2>
    <table><thead><tr><th>اليوم</th><th>بيع</th><th>مصروف</th><th>صافي</th></tr></thead><tbody>
    ${last7(ui.branch).map(d => `<tr><td>${dayLabel(d.date)}</td><td class="num">${money(d.sale)}</td><td class="num">${money(d.expenses)}</td><td class="num">${money(d.net)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">مفيش بيانات</td></tr>'}
    </tbody></table>
  </div>`;
}
function last7(branch) {
  const out = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(ui.date + 'T00:00:00'); d.setDate(d.getDate() - i);
    const iso = todayISO(d); const t = dayTotals(iso, branch);
    if (t.hasSale || t.expenses || t.withdrawals) out.push({ date: iso, sale: t.sale, expenses: t.expenses, net: t.net });
  }
  return out;
}

function viewExpenses() {
  const ym = ui.month;
  const rows = alive('expenses', r => r.date.startsWith(ym) && r.branch === ui.branch).sort((a, b) => b.date.localeCompare(a.date) || recTs(b) - recTs(a));
  const total = rows.reduce((a, r) => a + n(r.amount), 0);
  const byItem = {};
  rows.forEach(r => { byItem[r.item] = (byItem[r.item] || 0) + n(r.amount); });
  const top = Object.entries(byItem).sort((a, b) => b[1] - a[1]).slice(0, 10);
  return `
  <div class="card"><div class="row wrap" style="gap:10px">
    <div class="grow"><label class="f">الشهر</label><input type="month" value="${ym}" onchange="setMonth(this.value)"></div>
    <div class="grow"><label class="f">الفرع</label>${branchChips('setBranch')}</div>
  </div></div>
  <div class="kpis" style="margin-bottom:12px">
    <div class="kpi warn"><div class="k">مصروفات ${esc(monthLabel(ym))}</div><div class="v">${money(total)}</div></div>
    <div class="kpi"><div class="k">عدد البنود</div><div class="v">${rows.length}</div></div>
  </div>
  <div class="card"><h2><span class="dot"></span>إضافة مصروف</h2>
    <div class="row" style="gap:8px">
      <div class="grow"><label class="f">التاريخ</label><input id="x_date" type="date" value="${ui.date}"></div>
    </div>
    <div class="row" style="gap:8px">
      <div class="grow"><label class="f">البند</label><input id="x_item" placeholder="كهربا / مرتب / بوفيه"></div>
      <div style="width:120px"><label class="f">المبلغ</label><input id="x_amount" type="number" inputmode="decimal" placeholder="0"></div>
    </div>
    <label class="f">ملاحظة</label><input id="x_note" placeholder="اختياري">
    <button class="primary" onclick="addExpenseFull()">حفظ</button>
  </div>
  ${top.length ? `<div class="card"><h2><span class="dot"></span>أكبر البنود</h2><table><tbody>${top.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${money(v)}</td></tr>`).join('')}</tbody></table></div>` : ''}
  <div class="card"><h2><span class="dot"></span>مصروفات ${esc(monthLabel(ym))}</h2>
    ${rows.length ? `<ul class="list">${rows.slice(0, 400).map(r => `
      <li class="item"><div class="grow"><div class="t">${esc(r.item)}</div><div class="d">${dayLabel(r.date)}${r.note ? ' · ' + esc(r.note) : ''}</div></div>
      <div class="amt">${money(r.amount)}</div><button class="mini danger" onclick="delExpense('${r.id}')">${IC.trash}</button></li>`).join('')}</ul>` : '<div class="empty">مفيش مصروفات الشهر ده</div>'}
  </div>`;
}

function viewCompanies() {
  const ym = ui.month;
  const tot = companyTotals(ym, ui.branch);
  const names = Object.keys(tot).sort((a, b) => (tot[b].wd + tot[b].pay) - (tot[a].wd + tot[a].pay));
  const sumWd = names.reduce((a, c) => a + tot[c].wd, 0), sumPay = names.reduce((a, c) => a + tot[c].pay, 0);
  return `
  <div class="card"><div class="row wrap" style="gap:10px">
    <div class="grow"><label class="f">الشهر</label><input type="month" value="${ym}" onchange="setMonth(this.value)"></div>
    <div class="grow"><label class="f">الفرع</label>${branchChips('setBranch')}</div>
  </div></div>
  <div class="kpis" style="margin-bottom:12px">
    <div class="kpi navy"><div class="k">مسحوبات الشهر</div><div class="v">${money(sumWd)}</div></div>
    <div class="kpi ok"><div class="k">دفعات الشهر</div><div class="v">${money(sumPay)}</div></div>
  </div>
  <div class="card"><h2><span class="dot"></span>تسجيل مسحوب / دفعة</h2>
    <div class="row" style="gap:8px">
      <div class="grow"><label class="f">النوع</label><select id="m_type"><option value="withdrawals">مسحوب</option><option value="payments">دفعة</option></select></div>
      <div style="width:130px"><label class="f">المبلغ</label><input id="m_amount" type="number" inputmode="decimal" placeholder="0"></div>
    </div>
    <div class="row" style="gap:8px">
      <div class="grow"><label class="f">الشركة</label><select id="m_company">${db.companies.map(c => `<option>${esc(c)}</option>`).join('')}</select></div>
      <div class="grow"><label class="f">التاريخ</label><input id="m_date" type="date" value="${ui.date}"></div>
    </div>
    <label class="f">ملاحظة</label><input id="m_note" placeholder="اختياري">
    <button class="primary" onclick="addMove()">حفظ</button>
  </div>
  <div class="card"><h2><span class="dot"></span>الشركات — ${esc(monthLabel(ym))}</h2>
    ${names.length ? `<table><thead><tr><th>الشركة</th><th>مسحوب</th><th>دفعة</th><th>الصافي</th></tr></thead><tbody>
    ${names.map(c => `<tr><td>${esc(c)}</td><td class="num">${money(tot[c].wd)}</td><td class="num">${money(tot[c].pay)}</td><td class="num">${money(tot[c].wd - tot[c].pay)}</td></tr>`).join('')}
    </tbody></table>` : '<div class="empty">مفيش حركة شركات الشهر ده</div>'}
  </div>`;
}

function viewShortages() {
  const rows = alive('shortages').sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || recTs(b) - recTs(a));
  const open = rows.filter(r => !r.done);
  return `
  <div class="card"><h2><span class="dot"></span>إضافة صنف ناقص</h2>
    <div class="row" style="gap:8px">
      <div class="grow"><label class="f">اسم الصنف</label><input id="sh_name" placeholder="اسم الدوا"></div>
      <div style="width:90px"><label class="f">الكمية</label><input id="sh_qty" type="number" inputmode="numeric" placeholder="1"></div>
    </div>
    <div class="row" style="gap:8px">
      <div class="grow"><label class="f">باركود (اختياري)</label><input id="sh_barcode" placeholder="امسح أو اكتب" oninput="dictFill(this.value)"></div>
      <button class="ghost" style="align-self:flex-end" onclick="openScanner()">${IC.cam} مسح</button>
    </div>
    <label class="f">ملاحظة</label><input id="sh_note" placeholder="اختياري">
    <button class="primary" onclick="addShortage()">إضافة للقايمة</button>
  </div>
  <div class="card"><h2><span class="dot"></span>النواقص (${open.length})</h2>
    ${rows.length ? `<ul class="list">${rows.map(r => `
      <li class="item"><div class="grow"><div class="t">${esc(r.name)} ${r.done ? '<span class="badge mut">اتوفر</span>' : '<span class="badge warn">مطلوب</span>'}</div>
      <div class="d">${r.qty ? 'كمية ' + esc(r.qty) : ''}${r.barcode ? ' · ' + esc(r.barcode) : ''}${r.note ? ' · ' + esc(r.note) : ''}</div></div>
      <button class="mini" onclick="toggleShortage('${r.id}')">${r.done ? '↺' : '✓'}</button>
      <button class="mini danger" onclick="delShortage('${r.id}')">${IC.trash}</button></li>`).join('')}</ul>` : '<div class="empty">مفيش نواقص</div>'}
    ${open.length ? `<button class="ghost" style="width:100%;margin-top:10px" onclick="copyShortages()">${IC.copy} نسخ القايمة للمورد</button>` : ''}
  </div>
  <div class="sheet" id="scanSheet"><div class="inner">
    <h3>مسح باركود</h3><video id="cam" playsinline muted></video>
    <div class="hint" style="margin-top:8px" id="scanmsg">وجّه الكاميرا على الباركود</div>
    <button class="ghost" style="width:100%;margin-top:10px" onclick="closeScanner()">إغلاق</button>
  </div></div>
  <div class="sheet" id="dictSheet"><div class="inner">
    <h3>الباركود ده عليه أكتر من صنف — اختار</h3>
    <div id="dictList"></div>
    <button class="ghost" style="width:100%;margin-top:10px" onclick="document.getElementById('dictSheet').classList.remove('open')">إلغاء</button>
  </div></div>`;
}

function viewReports() {
  const ym = ui.month, t = monthTotals(ym, ui.branch), p = monthTotals(prevMonth(ym), ui.branch);
  const daySeries = [];
  for (let d = 1; d <= daysInMonth(ym); d++) {
    const iso = ym + '-' + String(d).padStart(2, '0');
    const dt = dayTotals(iso, ui.branch);
    daySeries.push({ label: String(d), value: dt.sale, value2: dt.expenses });
  }
  const monthSeries = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(ym + '-01T00:00:00'); d.setMonth(d.getMonth() - i);
    const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    monthSeries.push({ label: String(d.getMonth() + 1), value: monthTotals(key, ui.branch).sale });
  }
  const diff = t.net - p.net, pct = p.net ? Math.round((diff / Math.abs(p.net)) * 100) : 0;
  const rows = [];
  for (let d = 1; d <= daysInMonth(ym); d++) {
    const iso = ym + '-' + String(d).padStart(2, '0'); const dt = dayTotals(iso, ui.branch);
    if (dt.hasSale || dt.expenses || dt.withdrawals) rows.push({ d, ...dt });
  }
  const all = monthTotals(ym, null);
  const year = ym.slice(0, 4);
  const yKeys = AR_MONTHS.map((nm, i) => year + '-' + String(i + 1).padStart(2, '0'));
  const yPair = yKeys.map((k, i) => { const mt = monthTotals(k, ui.branch); return { label: AR_MONTHS[i], a: mt.sale, b: mt.expenses }; });
  const splitBars = yKeys.map((k, i) => {
    const rows = alive('sales', r => r.date.startsWith(k) && r.branch === ui.branch);
    return { label: AR_MONTHS[i], parts: [
      { v: rows.reduce((a, r) => a + n(r.cash), 0), color: C_TEAL },
      { v: rows.reduce((a, r) => a + n(r.visa), 0), color: C_NAVY },
      { v: rows.reduce((a, r) => a + n(r.credit), 0), color: C_AMBER }] };
  });
  const hasSplit = splitBars.some(b => b.parts.some(x => x.v > 0));
  const ySale = yKeys.map((k, i) => ({ label: AR_MONTHS[i], value: monthTotals(k, ui.branch).sale }));
  const years = Array.from(new Set(alive('sales').map(r => r.date.slice(0, 4)))).sort();
  return `
  <div class="card"><div class="row wrap" style="gap:10px">
    <div class="grow"><label class="f">الشهر</label><input type="month" value="${ym}" onchange="setMonth(this.value)"></div>
    <div class="grow"><label class="f">الفرع</label>${branchChips('setBranch')}</div>
  </div></div>
  <div class="kpis" style="margin-bottom:12px">
    <div class="kpi teal"><div class="k">بيع الشهر</div><div class="v">${money(t.sale)}</div></div>
    <div class="kpi warn"><div class="k">مصروفات</div><div class="v">${money(t.expenses)}</div></div>
    <div class="kpi ok"><div class="k">الصافي</div><div class="v">${money(t.net)}</div></div>
    <div class="kpi navy"><div class="k">عن الشهر اللي فات</div><div class="v" style="font-size:1em">${diff >= 0 ? '▲' : '▼'} ${money(Math.abs(diff))}${p.net ? ' (' + pct + '%)' : ''}</div></div>
  </div>
  <div class="card"><h2><span class="dot"></span>تقرير ${esc(String(year))} — بيع ومصروفات كل شهر</h2>
    ${svgGrouped(yPair, { h: 175 })}
    <div class="hint" style="margin-top:6px">يناير-ديسمبر ${esc(String(year))} — اسحب لليسار تشوف باقي الشهور.</div>
  </div>
  <div class="card"><h2><span class="dot"></span>شهور ${esc(String(year))} — بيع ومصروفات</h2>
    <div style="height:165px;overflow:hidden">${svgGrouped(yPair, { h: 165 })}</div>
  </div>
  <div class="card"><h2><span class="dot"></span>طريقة البيع — شهور ${esc(String(year))}</h2>
    ${hasSplit ? svgStacked(splitBars, { h: 165 }) + '<div class="row wrap" style="gap:12px;margin-top:6px;justify-content:flex-end"><span class="hint"><span style="color:' + C_TEAL + '">■</span> كاش</span><span class="hint"><span style="color:' + C_NAVY + '">■</span> فيزا</span><span class="hint"><span style="color:' + C_AMBER + '">■</span> آجل</span></div>'
      : '<div class="hint" style="margin-bottom:6px">إجمالي البيع</div>' + svgDayBars(ySale, { h: 165 }) + '<div class="hint" style="margin-top:6px">التفصيل كاش/فيزا/آجل بيبدأ من الأيام اللي اتسجلت في التطبيق.</div>'}
  </div>
  <div class="card"><h2><span class="dot"></span>بيع ${esc(monthLabel(ym))} يوم بيوم</h2>
    ${svgDayBars(daySeries, { h: 190 })}
  </div>
  <div class="card"><h2><span class="dot"></span>ملخص ${esc(monthLabel(ym))}</h2>
    <table><tbody>
      <tr><td>بيع</td><td class="num">${money(t.sale)}</td></tr>
      <tr><td>مصروفات</td><td class="num">${money(t.expenses)}</td></tr>
      <tr><td><b>صافي</b></td><td class="num"><b>${money(t.net)}</b></td></tr>
      <tr><td>مسحوبات من الشركات</td><td class="num">${money(t.withdrawals)}</td></tr>
      <tr><td>دفعات للشركات</td><td class="num">${money(t.payments)}</td></tr>
      <tr><td>عدد أيام مسجلة</td><td class="num">${t.days}</td></tr>
      <tr><td>متوسط البيع في اليوم</td><td class="num">${t.days ? money(t.sale / t.days) : 0}</td></tr>
    </tbody></table>
  </div>
  <div class="card"><h2><span class="dot"></span>الفرعين مع بعض</h2>
    <table><tbody>
      <tr><td>بيع النواصر</td><td class="num">${money(monthTotals(ym, 'naser').sale)}</td></tr>
      <tr><td>بيع أبو جدال</td><td class="num">${money(monthTotals(ym, 'abugadal').sale)}</td></tr>
      <tr><td><b>إجمالي البيع</b></td><td class="num"><b>${money(all.sale)}</b></td></tr>
      <tr><td>مصروفات الاتنين</td><td class="num">${money(all.expenses)}</td></tr>
      <tr><td><b>الصافي</b></td><td class="num"><b>${money(all.net)}</b></td></tr>
    </tbody></table>
  </div>
  <div class="card"><h2><span class="dot"></span>يوم بيوم</h2>
    ${rows.length ? `<table><thead><tr><th>اليوم</th><th>بيع</th><th>مصروف</th><th>صافي</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${r.d}</td><td class="num">${money(r.sale)}</td><td class="num">${money(r.expenses)}</td><td class="num">${money(r.net)}</td></tr>`).join('')}
    </tbody></table>` : '<div class="empty">مفيش بيانات الشهر ده</div>'}
  </div>
  <div class="card"><h2><span class="dot"></span>بالسنة</h2>
    <table><thead><tr><th>السنة</th><th>بيع</th><th>مصروفات</th></tr></thead><tbody>
    ${years.map(y => { const s = alive('sales', r => r.date.startsWith(y) && r.branch === ui.branch).reduce((a, r) => a + saleValue(r), 0);
      const e = alive('expenses', r => r.date.startsWith(y) && r.branch === ui.branch).reduce((a, r) => a + n(r.amount), 0);
      return `<tr><td>${y}</td><td class="num">${money(s)}</td><td class="num">${money(e)}</td></tr>`; }).join('')}
    </tbody></table>
  </div>`;
}

function viewSettings() {
  return `
  <div class="card"><h2><span class="dot"></span>الشكل</h2>
    <div class="row" style="gap:8px">
      <button class="ghost grow" onclick="toggleTheme()">${db.settings.theme === 'dark' ? 'وضع نهاري' : 'وضع ليلي'}</button>
      <button class="ghost grow" onclick="fontScale(0.1)">A+</button>
      <button class="ghost grow" onclick="fontScale(-0.1)">A−</button>
    </div>
  </div>
  <div class="card"><h2><span class="dot"></span>المزامنة بين الأجهزة</h2>
    ${db.settings.ghToken ? `
      <div class="syncbar"><span class="dotl" id="syncdot"></span><span id="synclabel"></span></div>
      <div class="hint" style="margin-top:6px">الريبو: ${esc(db.settings.ghRepo || '')}</div>
      <div class="hint">آخر مزامنة: ${db.settings.lastSync ? new Date(db.settings.lastSync).toLocaleString('ar-EG') : 'ولا مرة'}</div>
      <button class="primary" onclick="ghSync(false)">مزامنة دلوقتي</button>
      <button class="ghost" style="width:100%;margin-top:8px" onclick="ghDisconnect()">فصل الجهاز (يمسح المفتاح)</button>
    ` : `
      <div class="hint">اربط الجهاز بمفتاح الوصول مرة واحدة، وبعدها أي تعديل هنا يبان على أي جهاز تاني مربوط بنفس الريبو.</div>
      <label class="f">مفتاح الوصول (GitHub)</label>
      <input id="gh_token" type="password" placeholder="github_pat_…" autocomplete="off">
      <label class="f">الريبو</label>
      <input id="gh_repo" value="${esc(db.settings.ghRepo || 'alhassan-mohamed92/pharmacy-data')}">
      <button class="primary" onclick="ghConnect()">اربط المزامنة</button>
    `}
  </div>
  <div class="card"><h2><span class="dot"></span>الإكسل والنسخ الاحتياطي</h2>
    <button class="primary" style="margin-top:0" onclick="document.getElementById('json_in').click()">${IC.up} استرجاع نسخة احتياطية (ملف JSON من التطبيق)</button>
    <input type="file" id="json_in" accept="*/*" style="display:none" onchange="importJson(this.files[0])">
    <button class="ghost" style="width:100%;margin-top:8px" onclick="exportJson()">${IC.down} تنزيل نسخة احتياطية (JSON)</button>
    <div class="sep"></div>
    <div class="hint">الإكسل للتصدير والمراجعة على الكمبيوتر:</div>
    <button class="ghost" style="width:100%" onclick="exportExcel()">${IC.down} تصدير إكسل (xlsx)</button>
    <button class="ghost" style="width:100%;margin-top:8px" onclick="document.getElementById('xlsx_in').click()">${IC.up} استيراد بيانات من ملف إكسل (xlsx)</button>
    <input type="file" id="xlsx_in" accept=".xlsx,.xls,.json" style="display:none" onchange="importExcel(this.files[0])">
  </div>
  <div class="card"><h2><span class="dot"></span>الأرقام في الجهاز</h2>
    <table><tbody>
      <tr><td>بيع</td><td class="num">${alive('sales').length}</td></tr>
      <tr><td>مصروفات</td><td class="num">${alive('expenses').length}</td></tr>
      <tr><td>مسحوبات</td><td class="num">${alive('withdrawals').length}</td></tr>
      <tr><td>دفعات</td><td class="num">${alive('payments').length}</td></tr>
      <tr><td>نواقص</td><td class="num">${alive('shortages').length}</td></tr>
      <tr><td>درج</td><td class="num">${alive('drawer').length}</td></tr>
      <tr><td>شركات</td><td class="num">${db.companies.length}</td></tr>
      <tr><td>باركودات</td><td class="num">${Object.keys(db.barcodes || {}).length}</td></tr>
    </tbody></table>
  </div>
  <div class="card"><h2><span class="dot"></span>الفروع</h2>
    ${Object.keys(BRANCH_LABEL).map(id => `<div class="item"><div class="grow"><div class="t">${bLabel(id)}</div>
      <div class="d">${CLOSED_BRANCHES[id] ? 'مقفول — أرقامه محفوظة وبتتحسب لوحده' : 'شغال'}</div></div>
      <button class="ghost" onclick="toggleBranch('${id}')">${CLOSED_BRANCHES[id] ? 'افتحه' : 'اقفله'}</button></div>`).join('')}
  </div>
  <div class="card"><h2><span class="dot"></span>عن النسخة</h2>
    <div class="hint">نسخة الويب ${APP_VERSION} — نفس التطبيق على أي موبايل.</div>
  </div>`;
}

/* ---------- actions ---------- */
function setTab(t) { ui.tab = t; render(); }
function setBranch(b) { ui.branch = b; render(); }
function setDate(d) { if (d) { ui.date = d; render(); } }
function setMonth(m) { if (m) { ui.month = m; render(); } }
function toggleTheme() { db.settings.theme = db.settings.theme === 'dark' ? 'light' : 'dark'; save(); render(); }
function fontScale(d) { db.settings.font = Math.min(1.4, Math.max(0.85, (db.settings.font || 1) + d)); save(); render(); }
function toggleBranch(id) { CLOSED_BRANCHES[id] = !CLOSED_BRANCHES[id]; render(); }
function val(id) { const el = document.getElementById(id); return el ? el.value.trim() : ''; }

function saveSale() {
  const shift = n(val('s_shift'));
  if (!shift) { toast('اكتب إجمالي بيع اليوم'); return; }
  const rec = { id: uid(), date: ui.date, branch: ui.branch, cash: n(val('s_cash')), visa: n(val('s_visa')), credit: n(val('s_credit')), shift, note: val('s_note') || '', sent: false };
  upsert('sales', rec);
  toast('اتحفظ بيع ' + dayLabel(ui.date) + ' — ' + money(shift)); render();
}
function editSale(id) {
  const s = db.sales.find(x => x.id === id); if (!s) return;
  openSheet(`<h3>تعديل بيع ${dayLabel(s.date)} — ${esc(bLabel(s.branch))}</h3>
    <label class="f">إجمالي البيع</label><input id="es_shift" type="number" value="${n(saleValue(s))}">
    <div class="row" style="gap:8px"><div class="grow"><label class="f">كاش</label><input id="es_cash" type="number" value="${n(s.cash)}"></div>
    <div class="grow"><label class="f">فيزا</label><input id="es_visa" type="number" value="${n(s.visa)}"></div>
    <div class="grow"><label class="f">آجل</label><input id="es_credit" type="number" value="${n(s.credit)}"></div></div>
    <label class="f">ملاحظة</label><input id="es_note" value="${esc(s.note || '')}">
    <button class="primary" onclick="saveSaleEdit('${s.id}')">حفظ التعديل</button>`);
}
function saveSaleEdit(id) {
  upsert('sales', { id, shift: n(val('es_shift')), cash: n(val('es_cash')), visa: n(val('es_visa')), credit: n(val('es_credit')), note: val('es_note') || '' });
  closeSheet(); toast('اتعدّل'); render();
}
function delSale(id) { if (!confirm('تحذف بيع اليوم ده؟')) return; remove('sales', id); toast('اتحذف'); render(); }

function addExpense() {
  const item = val('e_item'), amount = n(val('e_amount'));
  if (!item || !amount) { toast('اكتب البند والمبلغ'); return; }
  upsert('expenses', { id: uid(), date: ui.date, branch: ui.branch, item, amount, note: '', fixedId: null, sent: false });
  toast('اتسجل مصروف ' + money(amount)); render();
}
function addExpenseFull() {
  const item = val('x_item'), amount = n(val('x_amount'));
  if (!item || !amount) { toast('اكتب البند والمبلغ'); return; }
  upsert('expenses', { id: uid(), date: val('x_date') || ui.date, branch: ui.branch, item, amount, note: val('x_note') || '', fixedId: null, sent: false });
  toast('اتسجل مصروف ' + money(amount)); render();
}
function delExpense(id) { if (!confirm('تحذف المصروف ده؟')) return; remove('expenses', id); toast('اتحذف'); render(); }

function addMove() {
  const type = val('m_type'), amount = n(val('m_amount')), company = val('m_company');
  if (!amount) { toast('اكتب المبلغ'); return; }
  upsert(type, { id: uid(), date: val('m_date') || ui.date, branch: ui.branch, company, amount, note: val('m_note') || '', photo: '', sent: false });
  toast('اتحفظ'); render();
}
function delMove(type, id) { if (!confirm('تحذف الحركة دي؟')) return; remove(type, id); render(); }

function addShortage() {
  const name = val('sh_name');
  if (!name) { toast('اكتب اسم الصنف'); return; }
  const bc = val('sh_barcode');
  upsert('shortages', { id: uid(), barcode: bc, name, qty: val('sh_qty') || '', note: val('sh_note') || '', photo: '', exp: '', branch: ui.branch, done: false });
  if (bc) { db.barcodes = db.barcodes || {}; db.barcodes[bc] = name; save(); }
  toast('اتضاف للقايمة'); render();
}
function toggleShortage(id) { const r = db.shortages.find(x => x.id === id); if (!r) return; upsert('shortages', { id, done: !r.done }); render(); }
function delShortage(id) { remove('shortages', id); render(); }
function drawerRecs(date, branch) { return alive('drawer', r => r.date === date && r.branch === branch); }
function drawerMonthRecs(ym, branch) { return alive('drawer', r => r.date.startsWith(ym) && r.branch === branch); }
function openDrawerSheet() { const s = document.getElementById('drawerSheet'); if (s) s.classList.add('open'); }
function addDrawer() {
  const amount = n(val('d_amount'));
  if (!amount) { toast('اكتب المبلغ'); return; }
  const sel = document.getElementById('d_branch');
  upsert('drawer', { id: uid(), date: val('d_date') || ui.date, branch: sel ? sel.value : ui.branch, source: val('d_source') || '', amount, note: val('d_note') || '', sent: false });
  const s = document.getElementById('drawerSheet'); if (s) s.classList.remove('open');
  toast('اتحفظ دعم الدرج — ' + money(amount)); render();
}
function delDrawer(id) { if (!confirm('تحذف سجل دعم الدرج ده؟')) return; remove('drawer', id); render(); }

function copyShortages() {
  const rows = alive('shortages').filter(r => !r.done);
  const txt = 'نواقص صيدلية الحسن والحسين — ' + dayLabel(todayISO()) + '\n' + rows.map((r, i) => (i + 1) + '. ' + r.name + (r.qty ? ' — كمية ' + r.qty : '')).join('\n');
  navigator.clipboard.writeText(txt).then(() => toast('اتنسخت القايمة'), () => toast('مش قادر أنسخ'));
}

/* ---------- barcode dictionary (from 2.9.3) ---------- */
function dictItems(bc) {
  const d = window.BARCODE_DB;
  if (!d || !bc) return null;
  const k = String(bc).replace(/\s/g, '');
  const v = d[k];
  return (v && v.length) ? v : null;
}
function dictFill(bc) {
  const items = dictItems(bc);
  if (!items) return false;
  const nameEl = document.getElementById('sh_name');
  if (!nameEl) return false;
  if (items.length === 1) { if (!nameEl.value) nameEl.value = items[0][0]; return true; }
  dictPick(bc, items);
  return true;
}
function dictPick(bc, items) {
  const sheet = document.getElementById('dictSheet');
  const box = document.getElementById('dictList');
  if (!sheet || !box) return;
  window.__dictItems = items;
  box.innerHTML = items.map((it, i) => '<button class="ghost" style="width:100%;margin-top:6px;text-align:right" onclick="dictChoose(' + i + ')">' + esc(it[0]) + (it[3] ? ' — ' + esc(it[3]) : '') + '</button>').join('');
  sheet.classList.add('open');
}
function dictChoose(i) {
  const items = window.__dictItems || [];
  const it = items[i];
  const nameEl = document.getElementById('sh_name');
  if (it && nameEl) nameEl.value = it[0];
  const s = document.getElementById('dictSheet'); if (s) s.classList.remove('open');
  if (it) toast('اتاختار: ' + it[0]);
}

/* scanner */
let scanStream = null, scanTimer = null;
function openScanner() {
  const sheet = document.getElementById('scanSheet'); if (sheet) sheet.classList.add('open');
  const msg = document.getElementById('scanmsg');
  if (!('BarcodeDetector' in window)) { if (msg) msg.textContent = 'المتصفح ده مش بيدعم المسح — اكتب الباركود بإيدك'; return; }
  const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'code_128', 'upc_a', 'upc_e', 'qr_code'] });
  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(stream => {
    scanStream = stream; const v = document.getElementById('cam'); v.srcObject = stream; v.play();
    scanTimer = setInterval(async () => {
      try {
        const codes = await det.detect(v);
        if (codes && codes.length) {
          const bc = codes[0].rawValue;
          document.getElementById('sh_barcode').value = bc;
          const items = dictItems(bc);
          if (items && items.length === 1) { const nm = document.getElementById('sh_name'); if (nm && !nm.value) nm.value = items[0][0]; }
          else if (items && items.length > 1) { dictPick(bc, items); }
          else { const known = (db.barcodes || {})[bc] || (db.shortages.find(s => s.barcode === bc) || {}).name; if (known && !document.getElementById('sh_name').value) document.getElementById('sh_name').value = known; }
          toast('اتقرأ: ' + bc); closeScanner();
        }
      } catch (e) { }
    }, 400);
  }).catch(err => { if (msg) msg.textContent = 'مش قادر أفتح الكاميرا (' + ((err && (err.name || err.message)) || '') + ') — اكتب الباركود بإيدك'; });
}
function closeScanner() {
  if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
  if (scanStream) { scanStream.getTracks().forEach(t => t.stop()); scanStream = null; }
  const s = document.getElementById('scanSheet'); if (s) s.classList.remove('open');
}

/* sheet */
function openSheet(html) {
  let s = document.getElementById('sheet');
  if (!s) { s = document.createElement('div'); s.id = 'sheet'; s.className = 'sheet'; s.onclick = e => { if (e.target === s) closeSheet(); }; document.body.appendChild(s); }
  s.innerHTML = '<div class="inner">' + html + '</div>'; s.classList.add('open');
}
function closeSheet() { const s = document.getElementById('sheet'); if (s) s.classList.remove('open'); }
function saveSyncUrl() { db.settings.syncUrl = (document.getElementById('sync_url').value || '').trim(); save(); toast('اتحفظ'); render(); syncNow(true); }

/* ---------- excel / backup ---------- */
function rowsFor(type) {
  if (type === 'sales') return alive('sales').sort((a, b) => a.date.localeCompare(b.date)).map(r => ({
    'التاريخ': r.date, 'الفرع': bLabel(r.branch), 'إجمالي البيع': saleValue(r), 'كاش': n(r.cash), 'فيزا': n(r.visa), 'آجل': n(r.credit), 'ملاحظة': r.note || ''
  }));
  if (type === 'expenses') return alive('expenses').sort((a, b) => a.date.localeCompare(b.date)).map(r => ({
    'التاريخ': r.date, 'الفرع': bLabel(r.branch), 'البند': r.item, 'المبلغ': n(r.amount), 'ملاحظة': r.note || ''
  }));
  if (type === 'withdrawals') return alive('withdrawals').sort((a, b) => a.date.localeCompare(b.date)).map(r => ({
    'التاريخ': r.date, 'الفرع': bLabel(r.branch), 'الشركة': r.company, 'المبلغ': n(r.amount), 'ملاحظة': r.note || ''
  }));
  if (type === 'payments') return alive('payments').sort((a, b) => a.date.localeCompare(b.date)).map(r => ({
    'التاريخ': r.date, 'الفرع': bLabel(r.branch), 'الشركة': r.company, 'المبلغ': n(r.amount), 'ملاحظة': r.note || ''
  }));
  return alive('shortages').map(r => ({ 'الصنف': r.name, 'الكمية': r.qty || '', 'الباركود': r.barcode || '', 'الفرع': bLabel(r.branch), 'الحالة': r.done ? 'اتوفر' : 'مطلوب', 'ملاحظة': r.note || '' }));
}
function exportExcel() {
  if (typeof XLSX === 'undefined') { toast('مكتبة الإكسل مش محمّلة'); return; }
  const wb = XLSX.utils.book_new();
  [['بيع', 'sales'], ['مصروفات', 'expenses'], ['مسحوبات', 'withdrawals'], ['دفعات', 'payments'], ['نواقص', 'shortages']]
    .forEach(([name, t]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsFor(t)), name));
  const months = Array.from(new Set(alive('sales').map(r => r.date.slice(0, 7)))).sort();
  const sum = months.map(m => {
    const a = monthTotals(m, 'naser'), b = monthTotals(m, 'abugadal');
    return { 'الشهر': m, 'بيع النواصر': a.sale, 'مصروفات النواصر': a.expenses, 'صافي النواصر': a.net, 'بيع أبو جدال': b.sale, 'مصروفات أبو جدال': b.expenses, 'صافي أبو جدال': b.net, 'إجمالي الصافي': a.net + b.net };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sum), 'ملخص شهري');
  XLSX.writeFile(wb, 'صيدلية-الحسن-' + todayISO() + '.xlsx');
  toast('اتصدّر ملف الإكسل');
}
function importExcel(file) {
  if (!file) return;
  if (/\.json$/i.test(file.name || '')) { importJson(file); return; }
  if (typeof XLSX === 'undefined') { toast('مكتبة الإكسل مش محمّلة — جرّب تحدّث الصفحة'); return; }
  const fr = new FileReader();
  fr.onload = e => {
    try {
      const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
      const sh = nm => wb.Sheets[nm] ? XLSX.utils.sheet_to_json(wb.Sheets[nm]) : null;
      const bid = nm => (nm === 'أبو جدال' ? 'abugadal' : 'naser');
      let added = 0;
      (sh('بيع') || []).forEach(r => { if (!r['التاريخ']) return;
        upsert('sales', { id: uid(), date: String(r['التاريخ']).slice(0, 10), branch: bid(r['الفرع']), shift: n(r['إجمالي البيع']), cash: n(r['كاش']), visa: n(r['فيزا']), credit: n(r['آجل']), note: r['ملاحظة'] || '' }); added++; });
      (sh('مصروفات') || []).forEach(r => { if (!r['التاريخ'] || !r['البند']) return;
        upsert('expenses', { id: uid(), date: String(r['التاريخ']).slice(0, 10), branch: bid(r['الفرع']), item: r['البند'], amount: n(r['المبلغ']), note: r['ملاحظة'] || '' }); added++; });
      (sh('مسحوبات') || []).forEach(r => { if (!r['التاريخ'] || !r['الشركة']) return;
        upsert('withdrawals', { id: uid(), date: String(r['التاريخ']).slice(0, 10), branch: bid(r['الفرع']), company: r['الشركة'], amount: n(r['المبلغ']), note: r['ملاحظة'] || '' }); added++; });
      (sh('دفعات') || []).forEach(r => { if (!r['التاريخ'] || !r['الشركة']) return;
        upsert('payments', { id: uid(), date: String(r['التاريخ']).slice(0, 10), branch: bid(r['الفرع']), company: r['الشركة'], amount: n(r['المبلغ']), note: r['ملاحظة'] || '' }); added++; });
      toast('اتقرأ ' + added + ' سجل من الإكسل'); render();
    } catch (err) { console.error(err); toast('ده مش ملف إكسل صالح (' + Math.max(1, Math.round((file.size || 0) / 1024)) + ' ك.ب) — لو الملف JSON استخدم زرار «استرجاع نسخة احتياطية»'); }
  };
  fr.readAsArrayBuffer(file);
}
function exportJson() {
  const out = { v: 1, sales: db.sales, expenses: db.expenses, shortages: db.shortages, withdrawals: db.withdrawals, payments: db.payments, drawer: db.drawer, salaries: db.salaries, companies: db.companies, barcodes: db.barcodes, fixed: db.fixed, settings: db.settings };
  const blob = new Blob([JSON.stringify(out)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'نسخة-صيدلية-' + todayISO() + '.json'; a.click();
  toast('اتنزلت النسخة');
}
function pickBackup(d) {
  const isData = x => x && typeof x === 'object' && ['sales', 'expenses', 'withdrawals', 'payments', 'shortages', 'drawer'].some(k => Array.isArray(x[k]));
  if (isData(d)) return { payload: d, fmt: 'التطبيق (مسطّح)' };
  if (d && isData(d.data)) return { payload: d.data, fmt: 'الويب (مغلّف)' };
  if (d && isData(d.backup)) return { payload: d.backup, fmt: 'نسخة مغلّفة' };
  if (d && isData(d.db)) return { payload: d.db, fmt: 'نسخة مغلّفة' };
  return null;
}
function importJson(file) {
  if (!file) return;
  const kb = Math.max(1, Math.round(file.size / 1024));
  if (!file.size) { toast('الملف فاضي (٠ ك.ب) — نزّله تاني واختاره من «التنزيلات»'); return; }
  toast('بيقرا الملف (' + kb + ' ك.ب)…');
  const fr = new FileReader();
  fr.onerror = () => toast('مش قادر أقرا الملف من الموبايل — جرّب تختاره من مجلد «التنزيلات»');
  fr.onload = e => {
    let txt = String((e.target && e.target.result) || '');
    txt = txt.replace(/^\uFEFF/, '').trim();
    let d = null;
    try { d = JSON.parse(txt); }
    catch (err) {
      toast('الملف مش JSON صالح (' + kb + ' ك.ب) — ' + String(err && err.message || '').slice(0, 40));
      return;
    }
    const pick = pickBackup(d);
    if (!pick) {
      const keys = (d && typeof d === 'object') ? Object.keys(d).slice(0, 6).join(', ') : typeof d;
      toast('الملف مش صيغة نسخة صيدلية معروفة — لقيت: ' + keys + ' · الملف: ' + (file.name || ''));
      return;
    }
    const d2 = pick.payload;
    let res = '';
    const empty = !alive('sales').length && !alive('expenses').length && !alive('withdrawals').length;
    try { res = empty ? rawRestore(d2) : applyBackup(d2); }
    catch (err) {
      try { res = rawRestore(d2); }
      catch (err2) { toast('الاسترجاع وقف: ' + String(err2 && err2.message || err2).slice(0, 50)); return; }
    }
    dirty = true; save();
    try { render(); } catch (err) { }
    toast('اترجعت (' + pick.fmt + '): ' + res);
  };
  fr.readAsText(file, 'utf-8');
}
function applyBackup(d) {
  ensureArrays();
  let added = 0;
  mutated = true;
  SYNC_TYPES.concat(['salaries', 'fixed']).forEach(t => {
    try { added += mergeInto(t, d[t]); } catch (e) { console.warn('merge ' + t, e); }
  });
  if (Array.isArray(d.companies)) d.companies.forEach(c => { if (c && !db.companies.includes(c)) db.companies.push(c); });
  if (d.barcodes && typeof d.barcodes === 'object') db.barcodes = Object.assign({}, db.barcodes, d.barcodes);
  ensureArrays();
  return added + ' سجل (بيع ' + db.sales.length + ' · مصروفات ' + db.expenses.length + ')';
}
/* استرجاع كامل بدون دمج — للطوارئ لو الدمج فشل */
function rawRestore(d) {
  SYNC_TYPES.concat(['salaries', 'fixed']).forEach(t => { if (Array.isArray(d[t])) db[t] = d[t].slice(); });
  if (Array.isArray(d.companies) && d.companies.length) db.companies = d.companies.slice();
  if (d.barcodes && typeof d.barcodes === 'object') db.barcodes = Object.assign({}, d.barcodes);
  if (d.settings && typeof d.settings === 'object') db.settings = Object.assign(DEFAULT_DB().settings, d.settings);
  ensureArrays();
  return 'استرجاع كامل: ' + db.sales.length + ' بيع · ' + db.expenses.length + ' مصروف';
}

/* ---------- boot ---------- */
async function boot() {
  db = DEFAULT_DB();
  applyPrefs();
  const h0 = (location.hash || '').replace('#', '');
  if (['today', 'expenses', 'companies', 'shortages', 'reports', 'settings'].includes(h0)) ui.tab = h0;
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => setTab(b.dataset.tab));
  render();
  const saved = await Promise.race([storeGet('db'), new Promise(r => setTimeout(() => r(null), 2500))]);
  if (saved && !mutated) {
    Object.assign(db, saved);
    db.settings = Object.assign(DEFAULT_DB().settings, saved.settings || {});
  }
  SYNC_TYPES.concat(['salaries', 'fixed']).forEach(t => { if (!Array.isArray(db[t])) db[t] = []; });
  if (!Array.isArray(db.companies) || !db.companies.length) db.companies = DEFAULT_DB().companies;
  if (!db.barcodes || typeof db.barcodes !== 'object') db.barcodes = {};
  applyPrefs();
  render();
  if (db.settings.ghToken) setTimeout(() => ghSync(true), 800);
  window.addEventListener('online', () => { if (db.settings.ghToken && dirty) ghSync(true); });
  setInterval(() => { if (db.settings.ghToken && dirty && navigator.onLine) ghSync(true); }, 20000);
}
document.addEventListener('DOMContentLoaded', boot);
