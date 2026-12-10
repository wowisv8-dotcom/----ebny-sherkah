'use strict';
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(Number(n)).toLocaleString('ar-EG');
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
let S = null, tab = 'home', note = null, mode = 'login';

async function api(url, body) {
  const o = { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', headers: {} };
  if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.headers['Idempotency-Key'] = uid(); o.body = JSON.stringify(body); }
  const r = await fetch(url, o); const j = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== '/api/login') { S = null; render(); throw new Error(j.error || 'سجّل دخول'); }
  if (!r.ok) throw new Error(j.error || 'حصل خطأ');
  return j;
}
async function run(url, body) {
  try { const j = await api(url, body); if (j.state) S = j.state; note = j.msg ? { ok: true, t: j.msg } : null; }
  catch (e) { note = { ok: false, t: e.message }; }
  render();
}
async function load() { try { S = (await api('/api/state')).state; } catch { S = null; } render(); }

function authView() {
  const reg = mode === 'register';
  return `<div class="card"><h3>${reg ? 'حساب جديد' : 'تسجيل الدخول'}</h3>
  <form data-form="${mode}">
  ${reg ? '<input name="username" placeholder="اسم المستخدم" required>' : ''}
  <input name="email" type="email" placeholder="البريد الإلكتروني" required>
  <input name="password" type="password" placeholder="كلمة المرور" required minlength="8">
  ${reg ? '<input name="confirm" type="password" placeholder="تأكيد كلمة المرور" required>' : ''}
  <button>${reg ? 'إنشاء الحساب' : 'دخول'}</button></form>
  <button class="sec" data-act="mode">${reg ? 'عندي حساب' : 'مش عندي حساب'}</button></div>
  ${note ? `<div class="alert">${esc(note.t)}</div>` : ''}`;
}

function timeLeft(d) {
  const ms = new Date(d) - Date.now(); if (ms <= 0) return '';
  const h = Math.floor(ms / 3600000); return `${Math.floor(h / 24)} يوم و ${h % 24} ساعة`;
}

function home() {
  const u = S.user, e = S.econ;
  const pct = u.levelTo ? Math.min(100, (u.xp - u.levelFrom) / (u.levelTo - u.levelFrom) * 100) : 100;
  return `<div class="card"><h3>${esc(u.name)} – ${esc(u.levelName)}</h3>
  <div class="row"><span>الرصيد</span><b class="${u.cash < 0 ? 'red' : 'gold'}">${fmt(u.cash)} ج.م</b></div>
  <div class="row"><span>صافي الثروة</span><b>${fmt(S.net)} ج.م</b></div>
  <div class="row"><span>الثقة</span><b>${u.trust.toFixed(1)} / 100</b></div>
  <div class="mut">الخبرة: ${fmt(u.xp)}${u.levelTo ? ' / ' + fmt(u.levelTo) : ''}</div>
  <div class="bar"><i style="width:${pct}%"></i></div></div>
  ${e.crisis_name ? `<div class="alert">⚠️ أزمة: ${esc(e.crisis_name)} (الإيرادات أقل لكل الشركات)</div>` : ''}
  <div class="card"><div class="mut">التضخم: ×${Number(e.inflation).toFixed(3)} • كل ساعة حقيقية = يوم في اللعبة. الخبرة بتزيد يوميًا حسب أصولك وشركاتك وعقاراتك. لو الرصيد نزل تحت الصفر الديون بتزيد 1.5% يوميًا والثقة بتقع.</div></div>`;
}

function companies() {
  const opts = Object.entries(S.sectors).map(([k, s]) => `<option value="${k}">${esc(s.name)} – ${fmt(s.setup)} ج.م</option>`).join('');
  const list = S.companies.map(k => `<div class="card"><h3>${esc(k.name)}</h3>
  <div class="mut">${esc(S.sectors[k.sector].name)} • مستوى ${k.level}/5 • موظفين ${k.employees}/${3 * k.level}</div>
  <div class="row"><span>القيمة</span><b>${fmt(k.value)}</b></div>
  <div class="row"><span>آخر ربح يومي</span><b class="${Number(k.last_profit) < 0 ? 'red' : ''}">${fmt(k.last_profit)}</b></div>
  ${Number(k.equity_sold) > 0 ? `<div class="mut">مباع للمستثمرين: ${k.equity_sold}%</div>` : ''}
  <button data-act="hire" data-id="${k.id}">تعيين موظف (5,000)</button>
  <button data-act="upgrade" data-id="${k.id}">تطوير (${fmt(S.sectors[k.sector].setup * k.level * 1.2)})</button>
  <button class="danger" data-act="sellco" data-id="${k.id}">بيع الشركة</button></div>`).join('');
  return `<div class="card"><h3>تأسيس شركة (${S.companies.length}/${S.maxCompanies})</h3>
  <form data-form="company"><input name="name" placeholder="اسم الشركة" required maxlength="40"><select name="sector">${opts}</select><button>تأسيس</button></form></div>${list}`;
}

function assets() {
  const hasRent = S.assets.some(a => a.kind === 'villa' && a.mode === 'rent');
  const cat = Object.entries(S.catalog).map(([k, c]) => `<div class="card"><h3>${esc(c.name)}</h3>
  <div class="row"><span>السعر</span><b>${fmt(c.price)}</b></div><div class="mut">صيانة يومية: ${fmt(c.upkeep)}</div>
  <button data-act="buy" data-kind="${k}">شراء</button>
  ${k === 'villa' && !hasRent ? `<button class="sec" data-act="rent">إيجار (${fmt(c.rent)} يوميًا)</button>` : ''}</div>`).join('');
  const mine = S.assets.map(a => `<div class="row card"><span>${esc(S.catalog[a.kind].name)} (${a.mode === 'rent' ? 'إيجار' : 'ملك'})</span>
  <button class="sec" data-act="sellasset" data-id="${a.id}">${a.mode === 'rent' ? 'إلغاء الإيجار' : 'بيع (75%)'}</button></div>`).join('');
  return `<h3 class="gold">أصولي</h3>${mine || '<div class="mut">مفيش أصول لسه</div>'}<h3 class="gold">السوق</h3>${cat}`;
}

function shark() {
  const sh = S.shark; const s = sh.session;
  let h = '';
  if (!sh.canEnter) h += `<div class="alert">شارك تانك مقفول. تقدر تدخل تاني بعد: ${timeLeft(sh.nextAt)}</div>`;
  else if (!S.companies.length) h += '<div class="alert">لازم يبقى عندك شركة الأول.</div>';
  else {
    const opts = S.companies.map(k => `<option value="${k.id}">${esc(k.name)}</option>`).join('');
    h += `<div class="card"><h3>قدّم مشروعك (مرة كل 10 أيام)</h3><form data-form="pitch">
    <select name="company_id">${opts}</select>
    <input name="ask" type="number" min="1000" placeholder="التمويل المطلوب (جنيه)" required>
    <input name="equity" type="number" min="1" max="49" step="0.5" placeholder="النسبة اللي هتبيعها %" required>
    <textarea name="message" rows="3" maxlength="500" placeholder="كلّم المستثمرين: أنا عايز تمويل وخبرة..."></textarea>
    <button>ادخل شارك تانك</button></form></div>`;
  }
  if (s) {
    h += `<div class="card"><h3>آخر جلسة (${s.status === 'open' ? 'مفتوحة' : s.status === 'accepted' ? 'تمت الصفقة' : 'خسرت'})</h3>`;
    s.offers.forEach((o, i) => {
      h += `<div class="card"><b>${esc(o.name)}</b> <span class="mut">${esc(o.title)}</span><p>${esc(o.line)}</p>
      ${o.decision !== 'out' && s.status === 'open' ? `<button data-act="accept" data-sid="${s.id}" data-idx="${i}">قبول (${fmt(o.amount)} مقابل ${o.equity}%)</button>` : ''}</div>`;
    });
    if (s.tips) h += `<div class="alert"><b>نصايح:</b><br>${s.tips.map(esc).join('<br>')}</div>`;
    h += '</div>';
  }
  return h;
}

function ledger() {
  return `<div class="card"><h3>سجل العمليات</h3><table>${S.ledger.map(l => `<tr><td>${esc(l.type)}<br><span class="mut">${esc(l.note || '')}</span></td>
  <td class="${Number(l.amount) < 0 ? 'red' : 'gold'}">${fmt(l.amount)}</td><td class="mut">${fmt(l.balance_after)}</td></tr>`).join('')}</table></div>`;
}

function settings() {
  return `<div class="card"><h3>تغيير كلمة المرور</h3><form data-form="pw">
  <input name="old" type="password" placeholder="القديمة" required><input name="next" type="password" placeholder="الجديدة" minlength="8" required><button>تغيير</button></form></div>
  <button class="danger" data-act="logout">تسجيل الخروج</button>`;
}

const TABS = [['home', 'الرئيسية', home], ['co', 'شركاتي', companies], ['as', 'عقارات', assets], ['sh', 'شارك تانك', shark], ['lg', 'السجل', ledger], ['st', 'إعدادات', settings]];
function render() {
  if (!S) { app.innerHTML = authView(); document.querySelector('nav')?.remove(); return; }
  const view = TABS.find(t => t[0] === tab)[2];
  app.innerHTML = (note ? `<div class="${note.ok ? 'toast' : 'alert'}">${esc(note.t)}</div>` : '') + view();
  let nav = document.querySelector('nav');
  if (!nav) { nav = document.createElement('nav'); document.body.appendChild(nav); }
  nav.innerHTML = TABS.map(t => `<button data-tab="${t[0]}" class="${t[0] === tab ? 'on' : ''}">${t[1]}</button>`).join('');
}

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-tab],[data-act]'); if (!t) return;
  if (t.dataset.tab) { tab = t.dataset.tab; note = null; return render(); }
  const d = t.dataset;
  switch (d.act) {
    case 'mode': mode = mode === 'login' ? 'register' : 'login'; note = null; return render();
    case 'logout': await api('/api/logout', {}); S = null; note = null; return render();
    case 'hire': return run(`/api/company/${d.id}/hire`, {});
    case 'upgrade': return run(`/api/company/${d.id}/upgrade`, {});
    case 'sellco': if (confirm('متأكد إنك عايز تبيع الشركة؟ هتاخد 70% من قيمتها')) return run(`/api/company/${d.id}/sell`, {}); return;
    case 'buy': return run('/api/asset/buy', { kind: d.kind });
    case 'rent': return run('/api/asset/rent-villa', {});
    case 'sellasset': return run(`/api/asset/${d.id}/sell`, {});
    case 'accept': return run('/api/shark/accept', { session_id: Number(d.sid), index: Number(d.idx) });
  }
});
document.addEventListener('submit', async e => {
  const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault();
  const b = Object.fromEntries(new FormData(f)); const k = f.dataset.form;
  if (k === 'login' || k === 'register') {
    try { await api('/api/' + k, b); note = null; await load(); } catch (err) { note = { ok: false, t: err.message }; render(); }
  } else if (k === 'company') run('/api/company', b);
  else if (k === 'pitch') run('/api/shark/pitch', { ...b, company_id: Number(b.company_id), ask: Number(b.ask), equity: Number(b.equity) });
  else if (k === 'pw') { try { await api('/api/password', b); note = { ok: true, t: 'اتغيرت كلمة المرور' }; } catch (err) { note = { ok: false, t: err.message }; } render(); }
});
load();
