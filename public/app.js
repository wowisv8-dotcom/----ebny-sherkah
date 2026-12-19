'use strict';
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(Number(n)).toLocaleString('ar-EG');
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
let S = null, tab = 'home', note = null, mode = 'login', manageId = null;
// The four crises the server can run. The admin picks one and a duration; the
// factor comes with it, so "the economy" is a thing he can actually switch on.
const CRISIS_LIST = [
  { name: 'ركود اقتصادي', f: 0.7 },
  { name: 'ارتفاع أسعار الطاقة', f: 0.8 },
  { name: 'أزمة عقارات', f: 0.85 },
  { name: 'نقص موارد', f: 0.75 }
];
// A phone keyboard in Arabic types ١٫٥, not 1.5. Read arabic digits, the arabic
// decimal separator and a comma as the decimal point. Two decimal points means
// he meant something else, so say the number is wrong instead of guessing.
const numAr = v => {
  if (v === undefined || v === null) return undefined;
  const s = String(v).trim()
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٫,]/g, '.').replace(/[\s٬]/g, '').replace(/[^0-9.\-]/g, '');
  if (!s || s === '.' || s === '-') return undefined;
  if ((s.match(/\./g) || []).length > 1) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
};
let q3d = localStorage.getItem('ebny3d.q') || (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 'low' : 'medium');
let nearCo = null;
let tod3d = localStorage.getItem('ebny3d.tod') || 'day';

async function api(url, body) {
  const o = { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', headers: {} };
  if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.headers['Idempotency-Key'] = uid(); o.body = JSON.stringify(body); }
  const r = await fetch(url, o); const j = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== '/api/login') { S = null; render(); throw new Error(j.error || 'سجّل الدخول'); }
  if (!r.ok) throw new Error(j.error || 'حدث خطأ');
  return j;
}
async function run(url, body) {
  try {
    const j = await api(url, body); if (j.state) S = j.state;
    const got = j.unlocked || [];
    note = got.length ? { ok: true, t: `🏆 إنجاز: ${got.map(a => a.name).join('، ')} (+${got.reduce((s, a) => s + a.xp, 0)} خبرة)` }
      : j.msg ? { ok: true, t: j.msg } : null;
  } catch (e) { note = { ok: false, t: e.message }; }
  render();
}
let booted = false;
async function load() { try { S = (await api('/api/state')).state; } catch { S = null; } booted = true; maybeStartTour(); render(); }

// ---------- first run: tour, section sheet, readable profit ----------
let tourStep = null, sheetOpen = false, refreshTimer = null;
const tourKey = () => 'ebny.tour.' + (S && S.user ? S.user.id : 'anon');
function maybeStartTour() {
  if (!S || !S.user) return;
  if (tourStep !== null) return;
  try { if (localStorage.getItem(tourKey())) return; } catch (e) { return; }
  tourStep = 0;
}
const TOUR = [
  { icon: '١', title: 'أهلًا بيك في ابني شركة', body: 'هدفك بسيط: تبني شركة وتكسب منها. معاك ٥٠ ألف جنيه تبدأ بيهم، وشركتك بتشتغل وبتكسب حتى وإنت مش موجود.' },
  { icon: '٢', title: 'خطوة واحدة في كل مرة', body: 'في الرئيسية هتلاقي «خطوتك التالية» وزر كبير بيوديك للمكان الصح. وفي باقي الشاشات نفس الخطوة ظاهرة فوق. امشِ وراها ومش هتتوه.' },
  { icon: '٣', title: 'أرقامك دايمًا قدامك', body: 'فوق على طول: رصيدك، وبتكسب ولا بتخسر في الساعة، وعدد شركاتك. الربح = إيراد ناقص مرتبات ومصاريف.' },
  { icon: '٤', title: 'ابدأ دلوقتي', body: 'أول خطوة: أسّس أول شركة، وبعدها عيّن موظف وظبط السعر. الأقسام المتقدمة موجودة في ☰ «كل الأقسام» فوق لما تكبر.' }
];
function tourView() {
  const t = TOUR[tourStep];
  return `<div class="tourwrap"><div class="tourcard">
    <span class="ticon">${t.icon}</span>
    <h2>${t.title}</h2><p>${t.body}</p>
    <div class="dots">${TOUR.map((_, i) => `<i class="${i === tourStep ? 'on' : ''}"></i>`).join('')}</div>
    <div class="row">
      ${tourStep > 0 ? '<button class="sec" data-act="tourback">السابق</button>' : '<button class="sec" data-act="tourskip">تخطّي</button>'}
      <button data-act="${tourStep === TOUR.length - 1 ? 'tourdone' : 'tournext'}">${tourStep === TOUR.length - 1 ? 'ابدأ اللعب' : 'التالي'}</button>
    </div>
    <div class="mut" style="margin-top:8px"><a href="#" data-act="tourskip" style="color:inherit">تخطّي الشرح</a></div>
  </div></div>`;
}
function sheetView() {
  const groups = [['إدارة شركاتي', ['home', 'co', 'city']], ['السوق والفرص', ['mk', 'souq', 'tz', 'sh', 'iv']], ['حسابي', ['as', 'news', 'st', 'adm']]];
  const T = tabs();
  const item = t => {
    const locked = !S.companies.length && ['mk', 'souq', 'tz', 'sh', 'iv'].includes(t[0]);
    return `<button class="${tab === t[0] ? 'on' : ''}${locked ? ' locked' : ''}" data-tab="${t[0]}" ${locked ? 'data-locked="1"' : ''}>${t[1]}${locked ? ' 🔒' : ''}</button>`;
  };
  return `<div class="sheetwrap" data-act="closesheet"><div class="sheet">
    <div class="row"><b>كل الأقسام</b><button class="sec" data-act="closesheet">إغلاق</button></div>
    ${groups.map(([label, keys]) => `<div class="sgroup">${label}</div>${keys.map(k => { const t = T.find(x => x[0] === k); return t ? item(t) : ''; }).join('')}`).join('')}
  </div></div>`;
}
// The profit the server last computed is one tick, and it is 0 until the first tick
// lands. Show the average of the last few readings instead, and say so while waiting.
function profitHistory(id) { try { return JSON.parse(localStorage.getItem('ebny.profit.' + id) || '[]'); } catch (e) { return []; } }
function noteProfit(id, v) {
  const now = Date.now(); let h = profitHistory(id).filter(x => x && now - x.t < 15 * 60000);
  if (!h.length || now - h[h.length - 1].t > 3000) h.push({ v: Number(v), t: now });
  h = h.slice(-3);
  try { localStorage.setItem('ebny.profit.' + id, JSON.stringify(h)); } catch (e) {}
  return h;
}
function profitAvg(k) {
  const v = Number(k.last_profit);
  if (!v && !Number(k.peak_profit)) {
    if (!refreshTimer) refreshTimer = setTimeout(() => { refreshTimer = null; load(); }, 7000);
    return null;
  }
  const h = noteProfit(k.id, v);
  return Math.round(h.reduce((a, x) => a + x.v, 0) / h.length);
}
function companyProfitTile() {
  if (!S.companies.length) return `<b class="gold">${fmt(0)}</b>`;
  const vals = S.companies.map(profitAvg);
  if (vals.some(v => v === null)) return `<b class="mut">بيتحسب…</b>`;
  const sum = vals.reduce((a, b) => a + b, 0);
  return `<b class="${sum < 0 ? 'red' : 'gold'}">${fmt(sum)}</b>`;
}
function profitCell(k, cls = '') {
  const a = profitAvg(k);
  if (a === null) return `<b class="${cls} mut">بيتحسب…</b>`;
  return `<b class="${cls} ${a < 0 ? 'red' : 'gold'}">${fmt(a)}</b>`;
}



// A pasted address can arrive with quotes, spaces or invisible direction marks
// attached by the copy, and the browser's own message for that is English and
// useless in this screen. Clean the value first, then validate it ourselves in
// Arabic, so a paste can never dead-end the sign-in.
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u00ad]/g;
const cleanEmail = v => String(v == null ? '' : v).replace(INVISIBLE, '').replace(/["'`\u201c\u201d\u2018\u2019\u00ab\u00bb]/g, '').replace(/\s+/g, '').toLowerCase();
const cleanSecret = v => String(v == null ? '' : v).replace(INVISIBLE, '').replace(/^\s+|\s+$/g, '');
function authProblem(kind, b) {
  const email = cleanEmail(b.email);
  if (!email) return 'اكتب البريد الإلكتروني الأول.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return 'البريد الإلكتروني مش مظبوط. لازم يبقى شكله كده: name@example.com — من غير مسافات ولا علامات زيادة.';
  const pw = cleanSecret(b.password);
  if (!pw) return 'اكتب كلمة المرور.';
  if (kind === 'register') {
    if (!String(b.username || '').trim()) return 'اكتب اسم مستخدم.';
    if (pw.length < 8) return 'كلمة المرور لازم ٨ أحرف على الأقل.';
    if (cleanSecret(b.confirm) !== pw) return 'كلمتين المرور مش زي بعض. اكتبهم تاني بنفس الشكل.';
  }
  return null;
}
function authView() {
  const reg = mode === 'register';
  return `<div class="card auth-hero"><h2>ابنِ شركتك من الصفر</h2>
  <p class="mut">تبدأ برأس مال قدره 50 ألف جنيه. أسّس شركة، وظّف فريقًا، واضبط السعر والإعلان، ثم نافس الشركات الأخرى في السوق. تعمل شركتك وتكسب حتى أثناء غيابك.</p>
  <ol class="steps">
    <li><span class="n">1</span><span><b>أسّس أول شركة</b><br><span class="mut">اختر مجالًا تستطيع تحمّل تكلفة تأسيسه.</span></span></li>
    <li><span class="n">2</span><span><b>وظّف فريقًا</b><br><span class="mut">الموظفون يزيدون الإيراد، لكن رواتبهم تُخصم كل ساعة.</span></span></li>
    <li><span class="n">3</span><span><b>راقب الربح ونافس</b><br><span class="mut">عدّل السعر والإعلان، وتابع نصيبك من السوق.</span></span></li>
  </ol></div>
  <div class="card"><h3>${reg ? 'إنشاء حساب جديد' : 'تسجيل الدخول'}</h3>
  <form data-form="${mode}" novalidate>
  ${reg ? '<label>اسم المستخدم<input name="username" placeholder="مثال: hassan" autocomplete="username"></label>' : ''}
  <label>البريد الإلكتروني<input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false" data-clean="email" placeholder="name@example.com"></label>
  <label>كلمة المرور<input name="password" type="password" autocomplete="current-password" data-clean="secret" placeholder="ثمانية أحرف على الأقل"></label>
  ${reg ? '<label>تأكيد كلمة المرور<input name="confirm" type="password" autocomplete="new-password" data-clean="secret" placeholder="أعد كتابة كلمة المرور"></label>' : ''}
  <button class="primary-cta">${reg ? 'إنشاء الحساب والبدء' : 'دخول اللعبة'}</button></form>
  ${note ? `<div class="alert">${esc(note.t)}</div>` : ''}
  <button class="sec" data-act="mode">${reg ? 'لديّ حساب بالفعل' : 'ليس لديّ حساب — إنشاء حساب'}</button></div>`;
}

function timeLeft(d) {
  const ms = new Date(d) - Date.now(); if (ms <= 0) return '';
  const h = Math.floor(ms / 3600000);
  if (h >= 24) return `${Math.floor(h / 24)} يوم و ${h % 24} ساعة`;
  if (h >= 1) return `${h} ساعة و ${Math.floor((ms % 3600000) / 60000)} دقيقة`;
  return `${Math.max(1, Math.floor(ms / 60000))} دقيقة`;
}
function dur(seconds) {
  if (seconds < 60) return `${Math.round(seconds)} ثانية`;
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m} دقيقة`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ساعة و ${m % 60} دقيقة`;
  return `${Math.floor(h / 24)} يوم و ${h % 24} ساعة`;
}

function visitBanner() {
  const v = S.lastVisit; if (!v) return '';
  const when = v.capped ? ` (أقصى تعويض ${S.rates.maxOfflineHours} ساعة)` : '';
  const good = v.net >= 0;
  return `<div class="card visit"><h3>${good ? '💰' : '⚠️'} ملخص فترة غيابك</h3>
  <div class="mut">آخر ${dur(v.seconds)}${when}</div>
  <div class="row"><span>إيرادات</span><b class="gold">${fmt(v.revenue)} ج.م</b></div>
  <div class="row"><span>مصاريف</span><b class="red">${fmt(v.costs)} ج.م</b></div>
  ${v.interest ? `<div class="row"><span>فائدة</span><b class="red">${fmt(v.interest)} ج.م</b></div>` : ''}
  ${v.investorPaid ? `<div class="row"><span>حصة المستثمرين</span><b>${fmt(v.investorPaid)} ج.م</b></div>` : ''}
  ${v.reserveAdded ? `<div class="row"><span>احتياطي الشركات</span><b>${fmt(v.reserveAdded)} ج.م</b></div>` : ''}
  ${v.devAdded ? `<div class="row"><span>تطوير</span><b>${fmt(v.devAdded)} ج.م</b></div>` : ''}
  <div class="row"><span>صافي التغيير في الرصيد</span><b class="${good ? 'gold' : 'red'}">${Math.abs(v.net) < 1 ? '٠' : fmt(v.net)} ج.م</b></div>
  <div class="row"><span>خبرة + ثقة</span><b>+${fmt(v.xpGain)} / ${v.trustDelta >= 0 ? '+' : ''}${Number(v.trustDelta).toFixed(1)}</b></div>
  <button data-act="ack" data-id="${v.id}">تم</button></div>`;
}

// One place decides what the player should do next, so the dashboard, the bar
// above every other tab and the menu all point at the same thing.
function nextStepOf() {
  const staffTotal = S.companies.reduce((sum, k) => sum + Object.values(k.staff || {}).reduce((a, b) => a + Number(b), 0), 0);
  const profitHour = S.companies.reduce((sum, k) => sum + Number(k.last_profit || 0), 0);
  const wage = fmt(S.rates.wage);
  if (!S.companies.length) return { n: 1, title: 'أسّس أول شركة', body: 'هذه خطوتك الأولى والوحيدة الآن. اختر مجالًا تستطيع تحمّل تكلفة تأسيسه، وستبدأ الشركة العمل والكسب حتى أثناء غيابك.', cta: 'تأسيس أول شركة', tab: 'co' };
  if (staffTotal === 0) return { n: 2, title: 'وظّف أول موظف', body: `شركتك قائمة بلا فريق. كل موظف يرفع إيرادك، وراتبه ${wage} ج.م في الساعة يُخصم تلقائيًا، فتابع أثره في «الربح في الساعة» بعد التوظيف.`, cta: 'الذهاب إلى شركاتي', tab: 'co' };
  if (profitHour < 0) return { n: 3, title: 'أوقف الخسارة: قلل المصاريف', body: `ربحك في الساعة الآن ${fmt(profitHour)} ج.م. المصاريف الثابتة مضروبة في التضخم ×${Number(S.econ.inflation).toFixed(2)}، فالإيجار والرواتب بياكلوا الإيراد. افتح إدارة الشركة وقلل الإعلان الأول، وشوف الرقم.`, cta: 'إدارة الشركة', tab: 'co' };
  return { n: 4, title: 'نافس في السوق', body: 'شركتك تكسب الآن. راقب نصيبك من السوق مقابل المنافسين: كل ما كبر منافس، أخذ من إيرادك على نفس الشغل.', cta: 'عرض السوق والمنافسين', tab: 'souq' };
}

// The button that carries out the next step, wherever it is shown.
function nextStepBtn(cls = '') {
  const g = nextStepOf();
  const first = S.companies[0];
  if (g.n === 1) return `<button class="${cls}" data-act="focusco">${g.cta}</button>`;
  if (g.n === 2 && first) return `<button class="${cls}" data-act="manage" data-id="${first.id}">إدارة الشركة والتوظيف</button>`;
  if (g.n === 3 && first) return `<button class="${cls}" data-act="manage" data-id="${first.id}">إدارة الشركة</button>`;
  return `<button class="${cls}" data-tab="${g.tab}">${g.cta}</button>`;
}

// The same next step, shown above every tab that is not the dashboard, so a
// player who wanders into a section still sees the way back to one action.
function guideBar() {
  const g = nextStepOf();
  return `<div class="card guide"><div class="row"><b><span class="step-no">${g.n}</span>خطوتك التالية: ${g.title}</b></div>
  <div class="mut">${g.body}</div>
  ${nextStepBtn()}</div>`;
}

function home() {
  const u = S.user, e = S.econ, r = S.rates;
  const pct = u.levelTo ? Math.min(100, (u.xp - u.levelFrom) / (u.levelTo - u.levelFrom) * 100) : 100;
  const bookValue = S.companies.reduce((sum, k) => sum + Number(k.value) * (1 - Number(k.equity_sold) / 100), 0);
  const tiles = [
    ['co', 'شركاتي', `${S.companies.length}`],
    ['mk', 'فرص السوق', S.openProposals ? `${S.openProposals} جديد` : '—'],
    ['news', 'الأخبار', S.unread ? `${S.unread} جديد` : '—'],
    ['sh', 'شارك تانك', !S.companies.length ? 'تحتاج إلى شركة أولًا' : (S.shark.canEnter ? 'متاح' : 'غير متاح حاليًا')]
  ];
  if (S.tender) tiles.splice(1, 0, ['tz', 'مزاد توريد', `${Math.max(0, Math.ceil((S.tender.seconds_left || 0) / 60))} دقيقة`]);
  const staffTotal = S.companies.reduce((sum, k) => sum + Object.values(k.staff || {}).reduce((a, b) => a + Number(b), 0), 0);
  const profitHour = S.companies.reduce((sum, k) => sum + Number(k.last_profit || 0), 0);
  const nextStep = nextStepOf();
  return `${visitBanner()}
  <h2 class="page-title">لوحة التحكم</h2>
  <p class="page-sub">أهم أرقامك وخطوتك التالية في مكان واحد.</p>
  <div class="kpis">
    <div class="kpi"><span class="mut">الرصيد المتاح</span><b class="${u.cash < 0 ? 'red' : 'gold'}">${fmt(u.cash)}</b><small>جنيه مصري</small></div>
    <div class="kpi"><span class="mut">الربح في الساعة</span>${companyProfitTile()}<small>إيراد − مصاريف − رواتب</small></div>
    <div class="kpi"><span class="mut">شركاتي</span><b>${fmt(S.companies.length)}</b><small>أقصى عدد ${fmt(S.maxCompanies)}</small></div>
    <div class="kpi"><span class="mut">صافي الثروة</span><b>${fmt(S.net)}</b><small>جنيه مصري</small></div>
  </div>
  <div class="card next-step"><h3><span class="step-no">${nextStep.n}</span>خطوتك التالية: ${nextStep.title}</h3>
    <p>${nextStep.body}</p>
    <ol class="steps">
      <li class="${S.companies.length ? 'done' : ''}"><span class="n">${S.companies.length ? '✓' : '1'}</span><span>تأسيس أول شركة</span></li>
      <li class="${staffTotal ? 'done' : ''}"><span class="n">${staffTotal ? '✓' : '2'}</span><span>توظيف فريق</span></li>
      <li><span class="n">3</span><span>ضبط السعر والإعلان ومنافسة السوق</span></li>
    </ol>
    ${nextStepBtn('primary-cta')}</div>
  <div class="card mood ${esc(S.mood.key)}"><div>${esc(S.mood.line)}</div></div>

  <div class="card"><div class="row"><span class="mut">المستوى: ${esc(u.levelName)}</span><span class="mut">الخبرة ${fmt(u.xp)}${u.levelTo ? ' / ' + fmt(u.levelTo) : ''}</span></div>
  <div class="bar"><i style="width:${pct}%"></i></div>
  <div class="row"><span class="mut">الثقة</span><b class="${u.trust < 40 ? 'red' : 'gold'}">${Number(u.trust).toFixed(1)} من 100</b></div>
  <div class="bar"><i style="width:${Number(u.trust)}%"></i></div>
  <div class="mut">الخبرة تفتح مستويات وشركات أكثر. الثقة بتزيد مع الربح وبتقل مع الخسارة، والمستثمرين بيدفعوا أكتر لمين بيثقوا فيه.</div></div>

  ${e.crisis_name ? `<div class="alert">⚠️ أزمة: ${esc(e.crisis_name)} — بتقلل إيراد كل الشركات بنسبة ${Math.round((1 - Number(e.crisis_factor || 1)) * 100)}% لحد ما تخلص.</div>` : ''}
  <div class="card"><div class="row"><span class="mut">التضخم</span><b>×${Number(e.inflation).toFixed(2)}</b></div>
  <div class="mut">التضخم بيضرب مصاريفك (الإيجار والمرتبات والمعيشة) مش إيرادك. كل ما يزيد، نفس الشغل بيكلفك أكتر، وده اللي بيخلي الشركة الصغيرة تخسر في الأول.</div></div>
  <div class="card"><div class="mut">اللعبة بتشتغل بالوقت الحقيقي: شركتك بتكسب وتصرف كل ساعة حتى وإنت مش موجود. لو غبت، بتلاقي ملخص اللي حصل.</div></div>`;
}

function emptyCard(title, body, label, act) {
  return `<div class="empty"><b>${title}</b><p class="mut">${body}</p>${label ? `<button class="sec" ${act}>${label}</button>` : ''}</div>`;
}
function companyCard(k) {
  const total = Object.values(k.staff || {}).reduce((a, b) => a + Number(b), 0);
  return `<div class="card"><h3>${esc(k.name)}</h3>
  <div class="mut">${esc(S.sectors[k.sector].name)} • مستوى ${k.level}/5 • ${fmt(total)} موظف • ${k.sites.branch} فرع • ${k.sites.factory} مصنع</div>
  <div class="row"><span>ربح/ساعة</span>${profitCell(k)}</div>
  <div class="row"><span>القيمة</span><b>${fmt(k.value)}</b></div>
  <button data-act="manage" data-id="${k.id}">إدارة الشركة</button></div>`;
}

function companies() {
  if (manageId) return manage();
  const cash = Number(S.user.cash);
  // Cheapest first, and a sector he cannot pay for is shown with the reason and
  // disabled, so the first thing the game ever says to a new player is never a
  // rejection on submit.
  const list = Object.entries(S.sectors).sort((a, b) => a[1].setup - b[1].setup);
  const opts = list.map(([k, s]) => s.setup <= cash
    ? `<option value="${k}">${esc(s.name)} — ${fmt(s.setup)} ج.م</option>`
    : `<option value="${k}" disabled>${esc(s.name)} — ${fmt(s.setup)} ج.م (تحتاج إلى ${fmt(s.setup - cash)} إضافية)</option>`).join('');
  const can = list.filter(([, s]) => s.setup <= cash).length;
  const hint = can ? '' : `<div class="mut red">لا يكفي رصيدك لتأسيس أي شركة الآن. بيع أصل أو الحصول على استثمار سيفتح الطريق.</div>`;
  return `<div class="card"><h3>تأسيس شركة (${S.companies.length}/${S.maxCompanies})</h3>
  ${hint}
  <form data-form="company"><input name="name" placeholder="اسم الشركة" required maxlength="40"><select name="sector">${opts}</select><button>تأسيس</button></form>
  <div class="mut">تعمل الشركة التي تؤسسها أثناء غيابك وتكسب طوال تلك الفترة. تُخصم تكلفة التأسيس مرة واحدة.</div></div>
  ${S.companies.map(companyCard).join('') || emptyCard('لسه مفيش شركة', 'أسّس أول شركة من الفورم اللي تحت، وابدأ بالمجال الأرخص عشان يفضل معاك فلوس تشتغل بيها.', 'روح للفورم', 'data-act="focusco"')}`;
}

function manage() {
  const k = S.companies.find(x => x.id === manageId);
  if (!k) { manageId = null; return companies(); }
  const sec = S.sectors[k.sector];
  const staff = k.staff || {};
  const total = Object.values(staff).reduce((a, b) => a + Number(b), 0);
  const price = Number(k.price_index) || 1;
  const profit = Number(k.last_profit);
  const roles = Object.entries(S.roles);
  const firstRole = roles[0];
  let act;
  if (!total) act = {
    title: 'وظّف أول موظف',
    body: `من غير فريق الشركة مش هتكسب. أول ${firstRole[1].name} بيتدفع له ${fmt(firstRole[1].hire)} مرة واحدة و${fmt(firstRole[1].salary)} كل ساعة.`,
    btn: `<button data-act="hire2" data-id="${k.id}" data-role="${firstRole[0]}">وظّف ${firstRole[1].name} (${fmt(firstRole[1].hire)})</button>`
  };
  else if (profit < 0) act = {
    title: 'أوقف الخسارة',
    body: `بتخسر ${fmt(Math.abs(profit))} في الساعة. المصاريف الثابتة (الإيجار والرواتب) مضروبة في التضخم ×${Number(S.econ.inflation).toFixed(2)}${Number(k.ad_spend) > 0 ? `، وإنت بتدفع ${fmt(k.ad_spend)} إعلان كل ساعة` : ''}. الإعلان هو المصروف اللي تقدر تتحكم فيه بالكامل: قلله أو وقفه، وشوف الرقم.`,
    btn: `<button data-act="openprice">اضبط الإعلان والسعر</button>`
  };
  else if (profit === 0) act = {
    title: 'خلّي الشركة تكسب',
    body: 'الشركة شغالة. الرقم ده بيتحسب كل ثانية على السيرفر، فاستنى لحظات وحدّث الصفحة. لو فضل صفر، زوّد موظف أو أعلن شوية عشان الإيراد يزيد.',
    btn: `<button data-act="openprice">اضبط السعر والإعلان</button>`
  };
  else act = {
    title: 'شركتك بتكسب',
    body: `ربحك ${fmt(profit)} في الساعة. كل موظف أو فرع جديد بيزوده، وشوف نصيبك من السوق مقابل المنافسين.`,
    btn: `<button class="sec" data-tab="souq">شوف المنافسين</button>`
  };
  const rows = roles.map(([role, r]) => {
    const n = Number(staff[role] || 0);
    return `<div class="row staff"><span>${esc(r.name)} ×${n}<br><span class="mut">${esc(r.note)} • ${fmt(r.salary)}/ساعة</span></span>
      <span class="nowrap"><button class="sec" data-act="fire" data-id="${k.id}" data-role="${role}" ${n ? '' : 'disabled'}>−</button>
      <button data-act="hire2" data-id="${k.id}" data-role="${role}">+ ${fmt(r.hire)}</button></span></div>`;
  }).join('');
  return `<button class="sec" data-act="back">عودة إلى جميع الشركات</button>
  <div class="card"><h3>${esc(k.name)}</h3>
  <div class="mut">${esc(sec.name)} • مستوى ${k.level}/5</div>
  <div class="row"><span>ربحك في الساعة</span>${profitCell(k)}</div>
  <div class="row"><span>فلوس محجوزة للطوارئ</span><b>${fmt(k.reserve)} ج.م</b></div>
  <div class="row"><span>أعلى ربح وصلك</span><b>${Number(k.peak_profit) ? fmt(k.peak_profit) + ' في الساعة' : 'لسه مفيش'}</b></div>
  ${Number(k.equity_sold) > 0 ? `<div class="mut">مستثمرين: ${k.equity_sold}% • اتدفع لهم ${fmt(k.investor_paid)}</div>` : ''}</div>

  <div class="card guide"><div class="row"><b><span class="step-no">•</span>خطوتك التالية: ${act.title}</b></div>
  <div class="mut">${act.body}</div>${act.btn}</div>

  <div class="card"><h3>الفريق (${total}/${S.staffCap * k.level})</h3>${rows}</div>

  <details class="card price"><summary>السعر والإعلان</summary>
  <div class="mut">سعرك دلوقتي ×${price.toFixed(2)} من سعر السوق. كل ما ترفع السعر، الطلب يقل.</div>
  <form data-form="price" data-id="${k.id}"><input name="price" type="number" step="0.05" min="${S.priceMin}" max="${S.priceMax}" value="${price}"><button>حدّد السعر</button></form>
  <div class="mut">الإعلان بتدفعه كل ساعة عشان تجيب عملاء. أقصى مبلغ ${fmt(sec.rev * S.maxAds)} في الساعة.</div>
  <form data-form="ads" data-id="${k.id}"><input name="spend" type="number" min="0" max="${Math.round(sec.rev * S.maxAds)}" step="50" value="${Math.round(Number(k.ad_spend))}"><button>حفظ الإعلان</button></form></details>

  <details class="card grow"><summary>الفروع والمصانع والتطوير</summary>
  <div class="row"><span>فروع: ${k.sites.branch}/${2 * k.level}<br><span class="mut">أول فرع +40% إيراد وكل واحد بعده أقل • إيجار ${fmt(S.branchRent)}/ساعة</span></span>
  <button data-act="site" data-id="${k.id}" data-kind="branch">فرع (${fmt(Math.round(sec.setup * S.branchSetup))})</button></div>
  <div class="row"><span>مصانع: ${k.sites.factory}/${k.level}<br><span class="mut">بتقلل تكلفة الخامات • صيانة ${fmt(S.factoryUpkeep)}/ساعة</span></span>
  <button data-act="site" data-id="${k.id}" data-kind="factory">مصنع (${fmt(Math.round(sec.setup * S.factorySetup))})</button></div>
  <div class="row"><button data-act="upgrade" data-id="${k.id}">تطوير الشركة (${fmt(sec.setup * k.level * S.rates.upgradeMult)})</button>
  <button class="danger" data-act="sellco" data-id="${k.id}">بيع الشركة</button></div></details>`;
}

function assets() {
  const hasRent = S.assets.some(a => a.kind === 'villa' && a.mode === 'rent');
  const cat = Object.entries(S.catalog).map(([k, c]) => `<div class="card"><h3>${esc(c.name)}</h3>
  <div class="row"><span>السعر</span><b>${fmt(c.price)}</b></div><div class="mut">صيانة/ساعة: ${fmt(c.upkeep)}</div>
  <button data-act="buy" data-kind="${k}">شراء</button>
  ${k === 'villa' && !hasRent ? `<button class="sec" data-act="rent">إيجار (${fmt(c.rent)}/ساعة)</button>` : ''}</div>`).join('');
  const mine = S.assets.map(a => `<div class="row card"><span>${esc(S.catalog[a.kind].name)} (${a.mode === 'rent' ? 'إيجار' : 'ملك'})</span>
  <button class="sec" data-act="sellasset" data-id="${a.id}">${a.mode === 'rent' ? 'إلغاء الإيجار' : 'بيع (75%)'}</button></div>`).join('');
  return `<h3 class="gold">أصولي</h3>${mine || emptyCard('مفيش أصول لسه', 'الأصول بتزوّد ثروتك وبتقلل مصاريفك. ابدأ بأرخص واحدة من السوق تحت.', 'شوف شركاتي', 'data-tab="co"')}<h3 class="gold">السوق</h3>${cat}`;
}

function news() {
  const items = S.news.length ? S.news.map(n => `<div class="card news ${n.read ? '' : 'unread'} ${esc(n.tone)}">
    <div class="row"><b>${esc(n.title)}</b><span class="mut">${n.read ? '' : 'جديد'}</span></div>
    <div>${esc(n.body)}</div></div>`).join('') : emptyCard('مفيش أخبار لسه', 'أول ما يحصل حاجة تستاهل في شركتك، هتلاقيها هنا.', 'ارجع للرئيسية', 'data-tab="home"');
  const done = S.achievements.filter(a => a.unlocked).length;
  const achs = S.achievements.map(a => `<div class="ach ${a.unlocked ? 'on' : ''}">
    <b>${a.unlocked ? '🏆' : '🔒'} ${esc(a.name)}</b>
    <div class="mut">${esc(a.desc)} • ${a.xp} خبرة</div></div>`).join('');
  return `<div class="row"><h3 class="gold">مركز الأخبار</h3>
  ${S.unread ? `<button class="sec" data-act="readall">علّم الكل مقروء</button>` : ''}</div>
  ${items}
  <h3 class="gold">الإنجازات (${done}/${S.achievements.length})</h3>
  <div class="achgrid">${achs}</div>`;
}

function termsLine(t) {
  const bits = [];
  if (t.amount) bits.push(`مبلغ ${fmt(t.amount)} ج.م`);
  if (t.equity) bits.push(`مقابل ${t.equity}% من الشركة`);
  if (t.upfront) bits.push(`مقدم ${fmt(t.upfront)} ج.م`);
  if (t.perHour) bits.push(`${fmt(t.perHour)} ج.م كل ساعة`);
  if (t.revBoost) bits.push(`إيراد +${Math.round((Number(t.revBoost) - 1) * 100)}%`);
  if (t.cogsAdd) bits.push(`خامات +${Math.round(Number(t.cogsAdd) * 100)} نقطة`);
  if (t.durationHours) bits.push(`لمدة ${t.durationHours} ساعة`);
  return bits.join(' • ');
}

function market() {
  const open = S.proposals.filter(p => p.status === 'open');
  const past = S.proposals.filter(p => p.status !== 'open');
  const live = S.contracts.filter(x => x.status === 'active');
  const card = p => `<div class="card news unread">
    <div class="row"><b>${esc(p.title)}</b><span class="mut">${esc(p.kindName || '')}</span></div>
    <div class="mut">من ${esc(p.from)} • ينتهي بعد ${timeLeft(p.expiresAt) || 'لحظات'}</div>
    <p>${esc(p.body)}</p>
    <div class="mut">${esc(termsLine(p.terms))}</div>
    <button data-act="paccept" data-id="${p.id}">قبول</button>
    ${p.negotiated ? '' : `<button class="sec" data-act="pnego" data-id="${p.id}">تفاوض</button>`}
    <button class="sec" data-act="pdecline" data-id="${p.id}">رفض</button></div>`;
  const ct = x => `<div class="card"><div class="row"><b>${esc(x.from)}</b><span class="mut">${esc(x.kindName || '')}</span></div>
    <div class="mut">${esc(termsLine(x.terms))} • باقي ${timeLeft(x.endsAt) || 'بيخلص'}</div>
    ${x.breaches ? `<div class="red">تأخير في الالتزام: ${x.breaches}/3</div>` : ''}</div>`;
  return `<h3 class="gold">فرص السوق</h3>
  <div class="mut">عروض بتيجي من شركات ومستثمرين. كل عرض ليه مكسب ومخاطرة، والرفض مجاني.</div>
  ${open.length ? open.map(card).join('') : emptyCard('مفيش عروض مفتوحة دلوقتي', 'العروض بتيجي مع الوقت. تقدر تشتغل على شركتك لحد ما يوصل عرض.', 'شوف شركاتي', 'data-tab="co"')}
  ${live.length ? `<h3 class="gold">عقود شغالة</h3>${live.map(ct).join('')}` : ''}
  ${past.length ? `<h3 class="gold">عروض سابقة</h3>${past.slice(0, 6).map(p => `<div class="row card"><span>${esc(p.title)}<br><span class="mut">${esc(termsLine(p.terms))}</span></span><span class="mut">${p.status === 'accepted' ? 'اتقبل' : p.status === 'declined' ? 'مرفوض' : p.status === 'expired' ? 'انتهى' : p.status}</span></div>`).join('')}` : ''}`;
}

function city() {
  const q = ['low', 'medium', 'high'].map(x => `<option value="${x}" ${q3d === x ? 'selected' : ''}>${{ low: 'منخفضة', medium: 'متوسطة', high: 'عالية' }[x]}</option>`).join('');
  return `<div class="citywrap">
    <div id="c3d"></div>
    <div class="hud">
      <div class="row"><b>مدينتك</b><span class="mut">${S.companies.length} مبنى ليك</span></div>
      <div class="row"><span class="mut">الرصيد</span><b class="gold">${fmt(S.user.cash)} ج.م</b></div>
      <div class="row"><span class="mut">جودة</span><select data-act="q3d">${q}</select></div>
      <div class="row"><span class="mut">وقت اليوم</span><select data-act="t3d">${['day', 'night'].map(x => `<option value="${x}" ${tod3d === x ? 'selected' : ''}>${x === 'day' ? 'نهار' : 'ليل'}</option>`).join('')}</select></div>
      <div class="hudtip">اسحب تلف الكاميرا · WASD تمشي · على الموبايل الجويستيك</div>
    </div>
    <div class="citybar">
      ${S.companies.map(k => `<button class="sec citybtn" data-act="enter3d" data-id="${k.id}">${esc(k.name)}</button>`).join('') || '<div class="mut">مفيش شركات لسه.</div>'}
    </div>
    <div id="nearBox" class="prompt" style="display:none"></div>
    <div id="carBox" class="prompt" style="display:none;bottom:64px"></div>
    <div id="garageBox" class="prompt" style="display:none;bottom:112px"></div>
    <div id="insideBox" class="prompt" style="display:none"></div>
    <div id="joy"></div>
  </div>`;
}

function mount3d(tries) {
  const el = document.getElementById('c3d');
  if (!el) return;
  if (!window.EBNY3D) { if ((tries || 0) < 20) setTimeout(() => mount3d((tries || 0) + 1), 150); return; }
  window.__EBNY_COMPANIES = S.companies;
  window.EBNY3D.start(el, S.companies, {
    quality: q3d,
    timeOfDay: tod3d,
    assets: S.assets,
    onGarage: (on) => {
      const box = document.getElementById('garageBox');
      if (!box) return;
      if (on) {
        box.innerHTML = `الجراج هنا <button data-act="garage">ادخل الجراج</button>`;
        box.style.display = 'block';
      } else box.style.display = 'none';
    },
    onCar: (st) => {
      const box = document.getElementById('carBox');
      if (!box) return;
      if (st === 'near') {
        box.innerHTML = `العربية واقفة هنا <button data-act="car">اركب</button>`;
        box.style.display = 'block';
      } else if (st === 'in') {
        box.innerHTML = `سايق <span class="mut">· WASD أو الأسهم · <b>E</b> تنزل</span> <button data-act="car">انزل</button>`;
        box.style.display = 'block';
      } else box.style.display = 'none';
    },
    onNear: (id, o) => {
      nearCo = o ? { id, name: o.name } : null;
      const box = document.getElementById('nearBox');
      if (!box) return;
      if (nearCo) {
        box.innerHTML = `قربت من <b>${esc(nearCo.name)}</b> <button data-act="enter3d" data-id="${nearCo.id}">ادخل</button>`;
        box.style.display = 'block';
      } else box.style.display = 'none';
    }
  });
  const joy = document.getElementById('joy');
  if (joy) {
    let active = false, cx = 0, cy = 0;
    const set = (e) => {
      const r = joy.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      window.EBNY3D.joystick(true, Math.max(-1, Math.min(1, dx)), Math.max(-1, Math.min(1, dy)));
    };
    joy.addEventListener('pointerdown', e => { active = true; joy.setPointerCapture(e.pointerId); set(e); });
    joy.addEventListener('pointermove', e => { if (active) set(e); });
    const end = () => { active = false; window.EBNY3D.joystick(false, 0, 0); };
    joy.addEventListener('pointerup', end);
    joy.addEventListener('pointercancel', end);
  }
}

function shark() {
  const sh = S.shark; const s = sh.session;
  let h = '';
  if (!sh.canEnter) h += `<div class="alert">شارك تانك غير متاح حاليًا. تقدر تدخل تاني بعد: ${timeLeft(sh.nextAt)}</div>`;
  else if (!S.companies.length) h += `<div class="card"><h3>شارك تانك</h3>
    <div class="mut">المستثمرين بيسمعوا صاحب شركة. افتح شركة الأول وبعدين ارجع هنا وقدّم مشروعك.</div>
    <div class="row"><button data-act="firstco">افتح شركة</button></div></div>`;
  else {
    const opts = S.companies.map(k => `<option value="${k.id}">${esc(k.name)}</option>`).join('');
    const askOpts = Object.entries(S.askTypes).map(([k, v]) => `<option value="${k}">${esc(v.name)} — ${esc(v.note)}</option>`).join('');
    h += `<div class="card"><h3>قدّم مشروعك (مرة كل ${S.rates.sharkCooldownHours} ساعة)</h3><form data-form="pitch">
    <select name="company_id">${opts}</select>
    <select name="ask_type">${askOpts}</select>
    <input name="ask" type="number" min="1000" placeholder="التمويل المطلوب (جنيه)" required>
    <input name="equity" type="number" min="1" max="49" step="0.5" placeholder="النسبة اللي هتبيعها %" required>
    <textarea name="message" rows="3" maxlength="500" placeholder="كلّم المستثمرين: أنا عايز تمويل وخبرة..."></textarea>
    <button>ادخل شارك تانك</button></form></div>`;
  }
  if (s && s.stage === 'questions' && s.questions) {
    h += `<div class="card"><h3>أسئلة المستثمرين</h3>
    <div class="mut">جاوب بصراحة. الإجابات بتأثر على العرض اللي هتاخده.</div>
    <form data-form="answers" data-id="${s.id}">
    ${s.questions.map((q, i) => `<div class="card"><b>${esc(q.q)}</b>
      ${q.opts.map((o, j) => `<label class="opt"><input type="radio" name="q${i}" value="${j}" ${j === 0 ? 'checked' : ''} required> ${esc(o)}</label>`).join('')}
    </div>`).join('')}
    <button>ابعت الإجابات</button></form></div>`;
  }
  if (s && s.stage !== 'questions') {
    h += `<div class="card"><h3>آخر جلسة (${s.status === 'open' ? 'مفتوحة' : s.status === 'accepted' ? 'تمت الصفقة' : 'خسرت'})</h3>`;
    s.offers.forEach((o, i) => {
      h += `<div class="card"><b>${esc(o.name)}</b> <span class="mut">${esc(o.title)}</span><p>${esc(o.line)}</p>
      ${o.decision !== 'out' && s.status === 'open' ? `<button data-act="accept" data-sid="${s.id}" data-idx="${i}">قبول (${fmt(o.amount)} مقابل ${o.equity}%)</button>` : ''}</div>`;
    });
    if (s.tips) h += `<div class="alert"><b>نصايح:</b><br>${s.tips.map(esc).join('<br>')}</div>`;
    if (s.quality != null) h += `<div class="mut">تقييم إجاباتك: ${Math.round(Number(s.quality) * 100)}%</div>`;
    h += '</div>';
  }
  return h;
}

function ledger() {
  return `<div class="card"><h3>سجل العمليات</h3><table>${S.ledger.map(l => `<tr><td>${esc(l.type)}<br><span class="mut">${esc(l.note || '')}</span></td>
  <td class="${Number(l.amount) < 0 ? 'red' : 'gold'}">${fmt(l.amount)}</td><td class="mut">${fmt(l.balance_after)}</td></tr>`).join('')}</table></div>`;
}

function distributionCard() {
  const d = S.dist;
  const row = (k, label, hint) => `<div class="row"><span>${label}<br><span class="mut">${hint}</span></span>
    <input type="number" min="0" max="100" step="1" class="num" name="${k}" value="${d[k]}" data-dist="${k}"></div>`;
  return `<div class="card"><h3>توزيع الأرباح</h3>
  <div class="mut">كل ربح شركة بيتقسم كده بعد حق المستثمرين. المجموع لازم 100%.</div>
  ${row('owner', 'المالك (كاش)', 'يدخل رصيدك')}
  ${row('bonus', 'مكافآت الموظفين', 'بتخرج من الكاش بس بترفع إنتاجية الشركة')}
  ${row('reserve', 'احتياطي', 'يغطي خسائر الشركة قبل ما تلمس رصيدك')}
  ${row('dev', 'تطوير', 'بيكبّر قيمة الشركة')}
  <div class="row"><span>المجموع</span><b id="distsum" class="${d.owner + d.bonus + d.reserve + d.dev === 100 ? 'gold' : 'red'}">${d.owner + d.bonus + d.reserve + d.dev}%</b></div>
  <button data-act="savedist">حفظ التوزيع</button></div>`;
}

function settings() {
  const on = (S.user.mode || '2d') === '3d';
  return `<div class="card"><h3>وضع اللعب</h3>
  <div class="mut">الوضع العادي إدارة الشركات بالأرقام. وضع المدينة بيديك نفس شركاتك على الأرض، بتمشي فيها وتدخلها. نفس الحساب ونفس الفلوس في الوضعين.</div>
  <div class="row"><span>${on ? 'وضع المدينة مفعّل' : 'وضع الإدارة'}</span>
  <button data-act="setmode" data-mode="${on ? '2d' : '3d'}">${on ? 'رجّعني للإدارة' : 'فعّل وضع المدينة'}</button></div></div>
  ${distributionCard()}
  ${ledger()}
  <div class="card"><h3>الشرح السريع</h3>
    <div class="mut">نفس الشرح اللي ظهر أول ما دخلت اللعبة، في أربع خطوات.</div>
    <button class="sec" data-act="tourreplay">شغّل الشرح تاني</button></div>
  <div class="card"><h3>الصوت</h3>
    <div class="mut">صوت اللعبة بيتكلم بالمصري. بيتشغّل بعد أول لمسة منك، ومش بيتكرر أكتر من ٢٠ مرة، ومش بيشتغل وإنت في صفقة.</div>
    <button class="sec" data-act="voicetoggle">${VOICE.muted ? 'شغّل الصوت' : 'اكتم الصوت'}</button></div>
  <div class="card"><h3>تغيير كلمة المرور</h3><form data-form="pw">
  <input name="old" type="password" placeholder="القديمة" required><input name="next" type="password" placeholder="الجديدة" minlength="8" required><button>تغيير</button></form></div>
  <button class="danger" data-act="logout">تسجيل الخروج</button>`;
}

const BASE_TABS = [['home', 'الرئيسية', home], ['co', 'شركاتي', companies], ['as', 'الأصول والعقارات', assets],
  ['mk', 'فرص السوق', market], ['souq', 'السوق والمنافسون', marketBoard], ['news', 'الأخبار والإنجازات', news], ['sh', 'شارك تانك', shark], ['iv', 'الاستثمار', investor],
  ['st', 'إعدادات', settings]];
function tenderTab() {
  const t = S.tender;
  if (!t) return `<h3 class="gold">مزاد توريد</h3><div class="mut">مفيش مزاد شغال دلوقتي. بيفتح واحد جديد لوحده كل شوية.</div>`;
  const left = t.seconds_left || 0;
  const mm = String(Math.floor(left / 60)).padStart(2, '0'), ss = String(left % 60).padStart(2, '0');
  const worth = t.per_hour * t.duration_hours;
  const next = t.best + t.increment;
  const mine = t.my_bid || 0;
  const winning = mine > 0 && mine >= t.best;
  return `<h3 class="gold">مزاد: ${esc(t.title)}</h3>
  <div class="card">
    <div class="mut">${esc(t.body || '')}</div>
    <div class="row"><span>بيدفع في الساعة</span><b class="gold">${fmt(t.per_hour)}</b></div>
    <div class="row"><span>لمدة</span><b>${t.duration_hours} ساعة</b><span>قيمة العقد</span><b>${fmt(worth)}</b></div>
    <div class="row"><span>${esc(t.rival_a || 'منافس')} واقف عند</span><b class="${winning ? '' : 'red'}">${fmt(t.best)}</b></div>
    <div class="row"><span>مزايدتك</span><b class="${winning ? 'gold' : ''}">${mine ? fmt(mine) : 'لسه مزايدتش'}</b></div>
    <div class="row"><span>يقفل بعد</span><b class="${left < 300 ? 'red' : ''}">${mm}:${ss}</b></div>
    <div class="mut">لو كسبت بتدفع مزايدتك مرة واحدة، والعقد بيدفع ${fmt(t.per_hour)} كل ساعة. لو زايدت فوق قيمة العقد (${fmt(worth)}) بتخسر.</div>
    <div class="row"><input type="text" inputmode="decimal" data-bid="${t.id}" value="${next}"></div>
    <div class="row"><button data-act="bid" data-id="${t.id}">زايد</button>
      <button class="sec" data-act="bidplus" data-id="${t.id}" data-n="3">+٣ خطوات</button></div>
  </div>`;
}
function tabs() {
  if (!S) return BASE_TABS;
  const T = (S.user.mode || '2d') === '3d' ? [['city', 'مدينتي ثلاثية الأبعاد', city]].concat(BASE_TABS) : BASE_TABS.slice();
  const st = T.find(x => x[0] === 'st');
  const arr = T.filter(x => x[0] !== 'st');
  if (S.tender) arr.push(['tz', 'مزاد التوريد', tenderTab]);
  arr.push(st);
  return S.admin ? arr.concat([['adm', 'الإدارة', adminPanel]]) : arr;
}

// The market: his share against named rivals in every sector he is in. The one
// line at the top of each card is the point, so a smaller income is legible
// without arithmetic.
function marketBoard() {
  const m = S.market || [];
  if (!m.length) return `<h3 class="gold">السوق</h3>
    <div class="mut">لسه مفيش شركة ليك، فمفيش سوق تحسب فيه. أول ما تفتح شركة هتلاقي منافسين بأسماء وكل واحد بياخد نصيب.</div>`;
  return `<h3 class="gold">السوق</h3>
  <div class="mut">كل مجال فيه منافسين بيكبروا لوحدهم. نصيبك من السوق هو اللي بيحدد إيرادك: كل ما حد يكبر، إنت بتاخد أقل على نفس الشغل.</div>
  <div class="mut">النسبة اللي تحت كل اسم هي نصيبه من شغل المجال، مش أرباحه. لو نسبتك ٢٠٪ يبقى بتاخد خُمس الشغل في مجالك.</div>
  ${m.map(b => `<div class="card">
    <div class="row"><b>${esc(b.name)}</b><span class="mut">${b.rank ? 'مركزك ' + b.rank + ' من ' + b.of : ''}</span></div>
    <div class="${b.rank === 1 ? 'gold' : 'mut'}">${esc(b.summary || '')}</div>
    ${b.rows.map(r => `<div class="row"><span class="${r.you ? 'gold' : ''}">${r.you ? '★ ' : ''}${esc(r.name)}${r.grew ? ` <span class="mut">+${r.grew}%</span>` : ''}</span><b class="${r.you ? 'gold' : ''}">${r.share}%</b></div>`).join('')}
  </div>`).join('')}`;
}

// Voice: the gates exist now, the recordings come later. Nothing plays before his
// first tap of the session, nothing plays during a pitch or while he is typing, a
// line stops for good after twenty hearings, and the windows are enforced here
// rather than by whoever fires the line.
const VOICE_CLIPS = {
  greet_day: 'audio/greet_day.mp3', co_founded: 'audio/co_founded.mp3', first_profit: 'audio/first_profit.mp3',
  rival_passed_a: 'audio/rival_passed_a.mp3', rival_passed_b: 'audio/rival_passed_b.mp3',
  sector_lead_a: 'audio/sector_lead_a.mp3', sector_lead_b: 'audio/sector_lead_b.mp3',
  shark_deal: 'audio/shark_deal.mp3', shark_lost: 'audio/shark_lost.mp3', level_up: 'audio/level_up.mp3',
  crisis: 'audio/crisis.mp3', branch: 'audio/branch.mp3', million: 'audio/million.mp3', back_3d: 'audio/back_3d.mp3',
  rival_1: 'audio/rival_1.mp3', rival_2: 'audio/rival_2.mp3', rival_3: 'audio/rival_3.mp3', rival_4: 'audio/rival_4.mp3',
  rival_5: 'audio/rival_5.mp3', rival_6: 'audio/rival_6.mp3', rival_7: 'audio/rival_7.mp3', rival_8: 'audio/rival_8.mp3',
  rival_9: 'audio/rival_9.mp3', rival_10: 'audio/rival_10.mp3', rival_11: 'audio/rival_11.mp3', rival_12: 'audio/rival_12.mp3',
  sector_food: 'audio/sector_food.mp3', sector_retail: 'audio/sector_retail.mp3', sector_clothes: 'audio/sector_clothes.mp3',
  sector_transport: 'audio/sector_transport.mp3', sector_tech: 'audio/sector_tech.mp3', sector_industry: 'audio/sector_industry.mp3'
};
// Which recorded name belongs to which rival, so a line can name the one who passed him.
const RIVAL_CLIPS = {
  'حلويات عبد المعبود': 'rival_1', 'مطاعم الشبراوي': 'rival_2', 'سوبر ماركت الخير': 'rival_3', 'بقالة النور': 'rival_4',
  'بيت الأزياء': 'rival_5', 'أقمشة القاضي': 'rival_6', 'مواصلات النيل': 'rival_7', 'شحن سريع': 'rival_8',
  'سوفت وير مصر': 'rival_9', 'أبلكيوم': 'rival_10', 'مصنع العلب': 'rival_11', 'حديد الدلتا': 'rival_12'
};
const SECTOR_CLIPS = { food: 'sector_food', retail: 'sector_retail', clothes: 'sector_clothes', transport: 'sector_transport', tech: 'sector_tech', industry: 'sector_industry' };

const VOICE = {
  files: VOICE_CLIPS,
  muted: localStorage.getItem('ebny.voice.muted') === '1',
  last: JSON.parse(localStorage.getItem('ebny.voice.last') || '{}'),
  heard: JSON.parse(localStorage.getItem('ebny.voice.heard') || '{}'),
  woke: false,
  windows: { daily: 24 * 3600e3, hourly: 3600e3, tenMin: 600e3, once: Infinity },
  cap: 20,
  save() {
    localStorage.setItem('ebny.voice.muted', this.muted ? '1' : '0');
    localStorage.setItem('ebny.voice.last', JSON.stringify(this.last));
    localStorage.setItem('ebny.voice.heard', JSON.stringify(this.heard));
  },
  can(opts) {
    if (this.muted) return false;
    if (!this.woke) return false;
    if (opts.requireFile !== false && !this.files[opts.key]) return false;
    if ((this.heard[opts.key] || 0) >= this.cap) return false;
    if (S && S.shark && S.shark.session && S.shark.session.status === 'open') return false;
    const el = document.activeElement;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return false;
    if (opts.night === false) { const h = new Date().getHours(); if (h >= 23 || h < 5) return false; }
    const gap = this.windows[opts.every || 'always'];
    if (gap !== undefined && gap !== Infinity && Date.now() - (this.last[opts.key] || 0) < gap) return false;
    if (opts.every === 'once' && this.last[opts.key]) return false;
    return true;
  },
  seq(keys, opts) {
    if (!keys.every(k => this.files[k])) return false;
    if (!this.can({ ...opts, requireFile: false })) return false;
    let i = 0;
    const next = () => {
      if (i >= keys.length) return;
      const a = new Audio(this.files[keys[i++]]);
      a.onended = next;
      a.play().catch(() => {});
    };
    next();
    this.last[opts.key] = Date.now();
    this.heard[opts.key] = (this.heard[opts.key] || 0) + 1;
    this.save();
    return true;
  },
  say(opts) {
    if (!this.can(opts)) return false;
    const a = new Audio(this.files[opts.key]);
    a.play().catch(() => {});
    this.last[opts.key] = Date.now();
    this.heard[opts.key] = (this.heard[opts.key] || 0) + 1;
    this.save();
    return true;
  }
};
document.addEventListener('pointerdown', () => { VOICE.woke = true; }, { once: true });

// The investor side: his own money into other people's companies, and the
// portfolio that shows what each stake has actually paid him.
let SD = null;
function investor() {
  if (!SD) return `<h3 class="gold">كمستثمر</h3><div class="mut">بيتحمّل…</div><button data-act="ivload">تحميل</button>`;
  const me = SD.settings || {};
  const head = `<div class="row"><h3 class="gold">${esc(me.display_name || 'Admin')} <span class="mut">${esc(me.sub_name || '')}</span></h3>
    <button class="sec" data-act="ivload">تحديث</button></div>
    <div class="mut">رصيدك: ${fmt(SD.cash)}. بتستثمر فلوسك في شركة، وبتاخد نسبة من أرباحها كل ما تكسب. وممكن تخسر.</div>`;
  const deals = (SD.ventures || []).map(v => {
    const profit = Number(v.last_profit);
    const sector = S.sectors && S.sectors[v.sector] ? S.sectors[v.sector].name : v.sector;
    return `<div class="card">
      <div class="row"><b>${esc(v.name)}</b><span class="mut">${v.kind === 'member' ? 'عضو حقيقي' : 'مؤسس'} • ${esc(sector)}</span></div>
      <div class="mut">${esc(v.founder)} — ${esc(v.story || '')}</div>
      <div class="row"><span>قيمة</span><b>${fmt(v.value)}</b><span>ربح/ساعة</span><b class="${profit < 0 ? 'red' : 'gold'}">${fmt(profit)}</b></div>
      <div class="row"><span>طالب</span><b>${fmt(v.ask_amount)}</b><span>مقابل</span><b>${Number(v.equity_offered)}%</b></div>
      ${v.rival_name ? `<div class="mut red">منافس: ${esc(v.rival_name)} مستعد ياخد ${Number(v.rival_equity)}% بنفس المبلغ. لو حصتك أعلى، هياخده.</div>` : ''}
      <div class="row"><span>المبلغ</span><input type="number" step="any" data-iv-amt="${v.id}" value="${Math.round(Number(v.ask_amount))}">
        <span>الحصة</span><input type="number" step="any" data-iv-eq="${v.id}" value="${Math.round(Number(v.equity_offered))}"></div>
      <button data-act="ivgo" data-id="${v.id}">استثمر</button>
    </div>`;
  }).join('');
  const pf = (SD.portfolio || []).length ? SD.portfolio.map(p => {
    const paid = Number(p.paid_total), amt = Number(p.amount);
    // the stake is worth what he paid, moved by how the company's value moved since
    const nowVal = p.company_value != null ? Number(p.company_value) : (p.venture_status === 'gone' ? 0 : Number(p.venture_value || 0));
    const atDeal = Number(p.value_at_deal) || 0;
    const worth = atDeal > 0 ? amt * (nowVal / atDeal) : amt;
    return `<div class="card"><div class="row"><b>${esc(p.venture_name)}</b>
      <span class="mut">${p.status === 'lost' ? 'اتقفلت وخسرت' : 'شغالة'}</span></div>
      <div class="row"><span>دفعت</span><b>${fmt(amt)}</b><span>حصة</span><b>${Number(p.equity)}%</b></div>
      <div class="row"><span>قيمتها دلوقتي</span><b class="${worth < amt ? 'red' : 'gold'}">${fmt(worth)}</b><span>دفعتلك</span><b class="gold">${fmt(paid)}</b></div></div>`;
  }).join('') : '<div class="mut">مفيش استثمارات لسه</div>';
  return `${head}<h3 class="gold">شركات بتدور على شريك</h3>${deals || '<div class="mut">مفيش فرص دلوقتي</div>'}
    <h3 class="gold">محفظتي</h3>${pf}`;
}

// The admin screen only exists when the server says this account is an admin;
// the flag comes from the user row, never from anything the page can set.
let ADM = null;
function adminPanel() {
  if (!ADM) return `<h3 class="gold">الإدارة</h3><div class="mut">بيتحمّل…</div>
    <button data-act="admload">تحميل تاني</button>`;
  const num = (id, kind, f, v) => `<input type="number" step="any" data-adm-${kind}="${id}" data-f="${f}" value="${v === null || v === undefined ? '' : v}">`;
  const users = ADM.users.map(x => `<div class="card">
    <div class="row"><b>#${x.id} ${esc(x.username)}</b><span class="mut">${esc(x.email)}${x.is_admin ? ' • أدمن' : ''} • ${x.companies} شركة</span></div>
    <div class="row"><span>كاش</span>${num(x.id, 'u', 'cash', x.cash)}</div>
    <div class="row"><span>خبرة</span>${num(x.id, 'u', 'xp', x.xp)}</div>
    <div class="row"><span>ثقة</span>${num(x.id, 'u', 'trust', x.trust)}</div>
    <div class="row"><button data-act="admuser" data-id="${x.id}">حفظ</button>
    <button class="sec" data-act="admas" data-id="${x.id}">ادخل كده</button></div>
  </div>`).join('');
  const cos = ADM.companies.map(k => `<div class="card">
    <div class="row"><b>#${k.id} ${esc(k.name)}</b><span class="mut">${esc(k.username)} • ${esc(k.sector)}</span></div>
    <div class="row"><span>مستوى</span>${num(k.id, 'c', 'level', k.level)}<span>موظفين</span>${num(k.id, 'c', 'employees', k.employees)}</div>
    <div class="row"><span>قيمة</span>${num(k.id, 'c', 'value', k.value)}</div>
    <div class="row"><span>ربح/ساعة</span>${num(k.id, 'c', 'last_profit', k.last_profit)}<span>حصة مبيعة</span>${num(k.id, 'c', 'equity_sold', k.equity_sold)}</div>
    <div class="row"><button data-act="admco" data-id="${k.id}">حفظ</button>
    <button class="sec" data-act="admas" data-id="${k.user_id}">افتح الشركة</button></div>
  </div>`).join('');
  const t = ADM.totals || {};
  const msgs = ADM.messages || [];
  const msgList = msgs.length ? msgs.map(m => `<div class="card">
    <div class="row"><b>${esc(m.sender)}</b><span class="mut">${new Date(m.created_at).toLocaleString('ar-EG')}</span></div>
    <div>${esc(m.message)}</div>
    <div class="row"><button class="sec" data-act="msgdel" data-id="${m.id}">امسح الرسالة</button></div></div>`).join('')
    : '<div class="mut">مفيش رسايل لسه</div>';
  return `<div class="row"><h3 class="gold">الإدارة</h3><button class="sec" data-act="admload">تحديث</button></div>
  <div class="mut">كل مستخدم وكل شركة وكل رقم. التعديل هنا مباشر على قاعدة البيانات. الأرقام: دفتر ${t.ledger_rows ?? '—'} قيد، ${t.shark_sessions ?? '—'} جلسة شارك تانك، ${t.staff ?? '—'} موظف.</div>
  <div class="card"><h3>الاقتصاد</h3>
    <div class="mut">التضخم بيضرب مصاريفك (إيجار ومرتبات ومعيشة)، مش إيرادك. ومعامل الأزمة مش بيتحسب غير وقت ما في أزمة شغالة.</div>
    <div class="row"><span>تضخم ٠.٥ - ٣</span><input type="text" inputmode="decimal" data-adm-e data-f="inflation" value="${ADM.econ ? ADM.econ.inflation : ''}"></div>
    <div class="row"><span>معامل أزمة ٠.٣ - ١.٢</span><input type="text" inputmode="decimal" data-adm-e data-f="crisis_factor" value="${ADM.econ ? ADM.econ.crisis_factor : ''}"></div>
    <button data-act="admecon">حفظ الأرقام</button>
    <div class="mut">${ADM.econ && ADM.econ.crisis_name ? `أزمة شغالة: ${esc(ADM.econ.crisis_name)}${ADM.econ.crisis_until ? ' لحد ' + new Date(ADM.econ.crisis_until).toLocaleString('ar-EG') : ''}` : 'مفيش أزمة شغالة دلوقتي'}</div>
    <div class="row"><span>أزمة</span><select data-adm-crisis>${CRISIS_LIST.map(c => `<option${ADM.econ && ADM.econ.crisis_name === c.name ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <span>ساعات</span><input type="text" inputmode="numeric" data-adm-hours value="6"></div>
    <div class="row"><button data-act="admcrisis">ابدأ الأزمة</button><button class="sec" data-act="admcrisisend">أنهي الأزمة</button></div></div>
  <h3 class="gold">رسايل الموقع (${msgs.length})</h3>
  <div class="mut">اللي حد بعته من فورم التواصل في صفحة البروفايل، الأحدث الأول.</div>
  ${msgList}
  <h3 class="gold">المستخدمين (${ADM.users.length})</h3>${users}
  <h3 class="gold">الشركات (${ADM.companies.length})</h3>${cos || '<div class="mut">مفيش شركات</div>'}`;
}
// What the game says, and when. Every branch is a condition on state the server
// already sent, so a line can only fire for something that really happened. A
// marker in localStorage makes each one happen once; the heard counter and the
// windows in VOICE stop any of them becoming wallpaper.
function voiceScan() {
  try {
    if (!S || !S.user) return;
    const get = (k, d) => { const v = localStorage.getItem('ebny.voice.' + k); return v === null ? d : v; };
    const put = (k, v) => localStorage.setItem('ebny.voice.' + k, v);
    const drop = k => localStorage.removeItem('ebny.voice.' + k);
    const V = VOICE;

    // A greeting once a day, and never in the middle of the night.
    V.say({ key: 'greet_day', every: 'daily', night: false });

    // The first profit a company ever makes, once per company.
    for (const c of S.companies || []) {
      if (Number(c.last_profit) > 0 && !get('profit.' + c.id, '')) {
        if (V.say({ key: 'first_profit', every: 'tenMin' })) put('profit.' + c.id, '1');
      }
    }

    const lvl = Number(S.user.level) || 1;
    if (lvl > Number(get('lvl', '1'))) V.say({ key: 'level_up', every: 'tenMin' });
    put('lvl', String(lvl));

    const book = (S.companies || []).reduce((t, c) => t + Number(c.value || 0), 0);
    if (book >= 1000000) V.say({ key: 'million', every: 'once' });

    const cr = (S.econ && S.econ.crisis_name) || '';
    if (cr && get('crisis', '') !== cr) { V.say({ key: 'crisis', every: 'hourly' }); put('crisis', cr); }
    if (!cr && get('crisis', '')) put('crisis', '');

    // Back after three days or more.
    const seen = Number(get('seen', '0'));
    if (seen && Date.now() - seen >= 3 * 86400e3) V.say({ key: 'back_3d' });
    put('seen', String(Date.now()));

    // News since he last looked: a rival passing him, a deal closed, a branch.
    const lastNews = Number(get('news', '0'));
    let maxNews = lastNews;
    for (const n of S.news || []) {
      if (Number(n.id) <= lastNews) continue;
      maxNews = Math.max(maxNews, Number(n.id));
      if (!lastNews) continue;                       // first run: learn where he is, say nothing
      if (n.kind === 'market_down') {
        const who = Object.keys(RIVAL_CLIPS).find(x => String(n.title).includes(x));
        if (!who || !V.seq(['rival_passed_a', RIVAL_CLIPS[who], 'rival_passed_b'], { key: 'rival_passed', every: 'hourly' })) {
          V.say({ key: 'rival_passed_a', every: 'hourly' });
        }
      } else if (n.kind === 'shark_backer') V.say({ key: 'shark_deal', every: 'tenMin' });
      else if (n.kind === 'branch') V.say({ key: 'branch', every: 'tenMin' });
    }
    if (maxNews > lastNews) put('news', String(maxNews));

    // First place in a sector, each time he takes it.
    for (const b of S.market || []) {
      const mark = 'lead.' + b.sector;
      if (b.rank === 1 && !get(mark, '')) {
        if (V.seq(['sector_lead_a', SECTOR_CLIPS[b.sector] || 'sector_retail', 'sector_lead_b'], { key: 'sector_lead', every: 'tenMin' })) put(mark, '1');
      } else if (b.rank !== 1 && get(mark, '')) drop(mark);
    }

    // A company he did not have last time.
    const ids = (S.companies || []).map(c => c.id).join(',');
    const was = get('cos', '');
    if (was !== ids) {
      const before = was.split(',').filter(Boolean).map(Number);
      const added = (S.companies || []).filter(c => !before.includes(Number(c.id)));
      if (before.length && added.length) V.say({ key: 'co_founded', every: 'tenMin' });
      put('cos', ids);
    }

    // The end of a shark session, once per session and outcome.
    const sess = S.shark && S.shark.session;
    if (sess && sess.id) {
      const stamp = sess.id + ':' + sess.status;
      if (get('sess', '') !== stamp) {
        if (sess.status === 'accepted') V.say({ key: 'shark_deal', every: 'tenMin' });
        if (sess.status === 'lost') V.say({ key: 'shark_lost', every: 'tenMin' });
        put('sess', stamp);
      }
    }
  } catch (e) {}
}

function render() {
  if (!S && !booted) { app.innerHTML = `<div class="boot"><b>ابني شركة</b><p>بنجهّز حسابك…</p><p class="mut">لحظات وهتلاقي نفسك جوه اللعبة.</p></div>`;
    document.querySelector('nav')?.remove(); return; }
  if (!S) { app.innerHTML = authView(); document.querySelector('nav')?.remove(); document.body.classList.remove('menu-open');
    const cashEl = document.getElementById('appbarCash'); if (cashEl) cashEl.innerHTML = ''; return; }
  const T = tabs();
  if (!T.find(t => t[0] === tab)) tab = 'home';
  const view = T.find(t => t[0] === tab)[2];
  const asBar = S.actingAs ? `<div class="toast">انت بتتصرف كـ <b>${esc(S.actingAs.username)}</b> (#${S.actingAs.id})
    <button class="sec" data-act="admas" data-id="0">رجوع لحسابي</button></div>` : '';
  const guide = (tab === 'home' || tab === 'adm' || tab === 'city' || (tab === 'co' && manageId)) ? '' : guideBar();
  app.innerHTML = asBar + (note ? `<div class="${note.ok ? 'toast' : 'alert'}">${esc(note.t)}</div>` : '') + guide + view();
  let sheet = document.getElementById('allsec');
  if (sheetOpen && S) { if (!sheet) { sheet = document.createElement('div'); sheet.id = 'allsec'; document.body.appendChild(sheet); } sheet.innerHTML = sheetView(); }
  else if (sheet) sheet.innerHTML = '';
  let tour = document.getElementById('tour');
  if (tourStep !== null && S) { if (!tour) { tour = document.createElement('div'); tour.id = 'tour'; document.body.appendChild(tour); } tour.innerHTML = tourView(); }
  else if (tour) tour.innerHTML = '';
  if (window.EBNY3D) window.EBNY3D.stop();
  if (tab === 'city') mount3d();
  let nav = document.querySelector('nav');
  const appbar = document.querySelector('header.appbar');
  let dock = document.querySelector('.topdock');
  if (!dock && appbar) { dock = document.createElement('div'); dock.className = 'topdock'; appbar.parentNode.insertBefore(dock, appbar); dock.appendChild(appbar); }
  if (!nav) nav = document.createElement('nav');
  if (dock && nav.parentNode !== dock) dock.appendChild(nav);
  voiceScan();
  nav.id = 'mainNav';
  nav.setAttribute('aria-label', 'أقسام اللعبة');
  const groups = [['إدارة شركاتي', ['home', 'co', 'city']], ['السوق والفرص', ['mk', 'souq', 'tz', 'sh', 'iv']], ['حسابي', ['as', 'news', 'st', 'adm']]];
  const NEEDS_COMPANY = ['mk', 'souq', 'tz', 'sh', 'iv'];
  const btn = t => {
    const badge = t[0] === 'news' && S.unread ? ` <span class="dot">${S.unread}</span>`
      : t[0] === 'mk' && S.openProposals ? ` <span class="dot">${S.openProposals}</span>` : '';
    const locked = !S.companies.length && NEEDS_COMPANY.includes(t[0]);
    return `<button data-tab="${t[0]}" class="${t[0] === tab ? 'on' : ''}${locked ? ' locked' : ''}" ${t[0] === tab ? 'aria-current="page"' : ''} ${locked ? 'data-locked="1"' : ''}>${t[1]}${badge}${locked ? ' 🔒' : ''}</button>`;
  };
  const grouped = groups.map(([label, keys]) => {
    const items = keys.map(k => T.find(t => t[0] === k)).filter(Boolean);
    return items.length ? `<div class="nav-group">${label}</div>` + items.map(btn).join('') : '';
  }).join('');
  const rest = T.filter(t => !groups.some(([, keys]) => keys.includes(t[0])));
  nav.innerHTML = grouped + rest.map(btn).join('');
  // The bar scrolls on a phone, so the way to every section sits in the app bar
  // where it is always visible, instead of covering the end of the bar.
  const ab = document.querySelector('header.appbar');
  if (ab && !document.getElementById('allsecBtn')) {
    const b = document.createElement('button');
    b.id = 'allsecBtn'; b.className = 'allsecbtn'; b.type = 'button';
    b.setAttribute('data-act', 'allsec'); b.setAttribute('aria-label', 'كل الأقسام');
    b.textContent = '☰';
    ab.appendChild(b);
  }
  const actBtn = nav.querySelector('button.on');
  if (actBtn && actBtn.scrollIntoView) { try { actBtn.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {} }
  const cashEl = document.getElementById('appbarCash');
  if (cashEl) {
    const avgs = S.companies.map(profitAvg);
    const hourly = avgs.length && avgs.every(v => v !== null) ? avgs.reduce((a, b) => a + b, 0)
      : S.companies.reduce((sum, k) => sum + Number(k.last_profit || 0), 0);
    cashEl.innerHTML = `<span><small>الرصيد</small><b>${fmt(S.user.cash)}</b></span>`
      + `<span><small>في الساعة</small><b class="${hourly < 0 ? 'red' : 'gold'}">${fmt(hourly)}</b></span>`
      + `<span><small>شركاتي</small><b>${fmt(S.companies.length)}</b></span>`;
  }
}

document.addEventListener('change', e => {
  if (e.target.dataset && e.target.dataset.act === 't3d') {
    tod3d = e.target.value;
    localStorage.setItem('ebny3d.tod', tod3d);
    if (window.EBNY3D) window.EBNY3D.setTimeOfDay(tod3d);
  }
  if (e.target.dataset && e.target.dataset.act === 'q3d') {
    q3d = e.target.value;
    localStorage.setItem('ebny3d.q', q3d);
    if (window.EBNY3D) window.EBNY3D.setQuality(q3d);
  }
});

document.addEventListener('input', e => {
  if (!e.target.dataset.dist) return;
  const sum = [...document.querySelectorAll('[data-dist]')].reduce((s, i) => s + (Number(i.value) || 0), 0);
  const el = document.getElementById('distsum');
  if (el) { el.textContent = sum + '%'; el.className = sum === 100 ? 'gold' : 'red'; }
});

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-tab],[data-act]'); if (!t) return;
  if (t.dataset.tab) {
    document.body.classList.remove('menu-open');
    if (t.dataset.locked) {
      note = { ok: false, t: 'هذا القسم يفتح بعد أن تؤسّس شركتك الأولى. ابدأ من «شركاتي».' };
      tab = 'home'; return render();
    }
    const mb = document.getElementById('menuBtn'); if (mb) mb.setAttribute('aria-expanded', 'false');
    const sc = document.getElementById('scrim'); if (sc) sc.hidden = true;
    tab = t.dataset.tab; note = null; if (tab !== 'co') manageId = null;
    if (tab === 'adm') { try { ADM = await api('/api/admin/overview'); } catch (e) { ADM = null; note = { ok: false, t: e.message }; } }
    if (tab === 'iv') { try { SD = await api('/api/shark/deals'); } catch (e) { SD = null; note = { ok: false, t: e.message }; } }
    if (tab === 'souq') { try { await api('/api/market/seen', {}); } catch (e) {} }
    return render();
  }
  const d = t.dataset;
  switch (d.act) {
    case 'mode': mode = mode === 'login' ? 'register' : 'login'; note = null; return render();
    case 'closemenu': {
      document.body.classList.remove('menu-open');
      const mb = document.getElementById('menuBtn'); if (mb) mb.setAttribute('aria-expanded', 'false');
      const sc = document.getElementById('scrim'); if (sc) sc.hidden = true;
      return;
    }
    case 'logout': await api('/api/logout', {}); S = null; note = null; return render();
    case 'ack': return run('/api/visit/ack', { id: Number(d.id) });
    case 'manage': manageId = Number(d.id); note = null; return render();
    case 'back': manageId = null; note = null; return render();
    case 'hire2': return run(`/api/company/${d.id}/staff`, { role: d.role });
    case 'tourreplay': tourStep = 0; return render();
    case 'allsec': sheetOpen = !sheetOpen; return render();
    case 'closesheet': sheetOpen = false; return render();
    case 'tournext': tourStep = Math.min(TOUR.length - 1, tourStep + 1); return render();
    case 'tourback': tourStep = Math.max(0, tourStep - 1); return render();
    case 'tourskip': case 'tourdone': try { localStorage.setItem(tourKey(), '1'); } catch (e) {} tourStep = null; return render();
    case 'focusco': { tab = 'co'; manageId = null; note = null; render();
      const i = document.querySelector('form[data-form="company"] input[name=name]');
      if (i) { i.scrollIntoView({ block: 'center' }); i.focus(); } return; }
    case 'openprice': { const x = document.querySelector('details.price'); if (x) { x.open = true; x.scrollIntoView({ block: 'start' }); } return; }
    case 'fire': return run(`/api/company/${d.id}/staff/fire`, { role: d.role });
    case 'site': return run(`/api/company/${d.id}/site`, { kind: d.kind });
    case 'upgrade': return run(`/api/company/${d.id}/upgrade`, {});
    case 'sellco': if (confirm('هل أنت متأكد من بيع الشركة؟ ستحصل على 70% من قيمتها مضافًا إليها الاحتياطي')) { manageId = null; return run(`/api/company/${d.id}/sell`, {}); } return;
    case 'buy': return run('/api/asset/buy', { kind: d.kind });
    case 'rent': return run('/api/asset/rent-villa', {});
    case 'sellasset': return run(`/api/asset/${d.id}/sell`, {});
    case 'accept': return run('/api/shark/accept', { session_id: Number(d.sid), index: Number(d.idx) });
    case 'readall': return run('/api/news/read', { all: true });
    case 'firstco': localStorage.setItem('ebny.firstrun', '1'); tab = 'co'; note = null; return render();
    case 'firstdismiss': localStorage.setItem('ebny.firstrun', '1'); return render();
    case 'voicetoggle': VOICE.muted = !VOICE.muted; VOICE.save(); note = { ok: true, t: VOICE.muted ? 'الصوت غير متاح حاليًا' : 'تم تشغيل الصوت' }; return render();
    case 'ivload': try { SD = await api('/api/shark/deals'); note = null; } catch (e) { note = { ok: false, t: e.message }; } return render();
    case 'ivgo': {
      const amt = Number((document.querySelector(`[data-iv-amt="${d.id}"]`) || {}).value);
      const eq = Number((document.querySelector(`[data-iv-eq="${d.id}"]`) || {}).value);
      try {
        const j = await api('/api/shark/invest', { venture_id: Number(d.id), amount: amt, equity: eq });
        if (j.state) S = j.state;
        SD = await api('/api/shark/deals');
        note = { ok: true, t: j.msg };
      } catch (e) { note = { ok: false, t: e.message }; }
      return render();
    }
    case 'bid': case 'bidplus': {
      let amount = numAr((document.querySelector(`[data-bid="${d.id}"]`) || {}).value);
      if (d.act === 'bidplus' && S.tender) amount = S.tender.best + S.tender.increment * (Number(d.n) || 3);
      if (amount === undefined) { note = { ok: false, t: 'اكتب مبلغًا صحيحًا' }; return render(); }
      try {
        const j = await api(`/api/tender/${d.id}/bid`, { amount });
        if (j.state) S = j.state;
        note = { ok: true, t: j.msg };
      } catch (e) { note = { ok: false, t: e.message }; }
      return render();
    }
    case 'msgdel': {
      try {
        await api(`/api/admin/message/${Number(d.id)}/delete`, {});
        ADM = await api('/api/admin/overview');
        note = { ok: true, t: 'تم حذف الرسالة' };
      } catch (e) { note = { ok: false, t: e.message }; }
      return render();
    }
    case 'admload': try { ADM = await api('/api/admin/overview'); note = null; } catch (e) { note = { ok: false, t: e.message }; } return render();
    case 'admuser': {
      // Only the fields the admin actually changed are sent, and the row's loaded
      // values go with them: the server refuses the save if the account has moved
      // since the panel was drawn, instead of writing stale numbers back over it.
      const row = (ADM.users || []).find(u => Number(u.id) === Number(d.id)) || {};
      const g = f => { const el = document.querySelector(`[data-adm-u="${d.id}"][data-f="${f}"]`); return el ? Number(el.value) : undefined; };
      const body = {}, changed = [];
      for (const f of ['cash', 'xp', 'trust']) {
        const v = g(f);
        if (v === undefined || !Number.isFinite(v)) continue;
        if (Math.abs(Number(row[f]) - v) < 0.005) continue;
        body[f] = v; changed.push(`${f}: ${row[f]} → ${v}`);
      }
      if (!changed.length) { note = { ok: true, t: 'لم يتغير شيء' }; return render(); }
      if (!confirm(`تعديل ${row.username}\n${changed.join('\n')}`)) return;
      body.expect = { cash: Number(row.cash), xp: Number(row.xp), trust: Number(row.trust) };
      try {
        await api(`/api/admin/user/${d.id}`, body);
        ADM = await api('/api/admin/overview'); note = { ok: true, t: 'تم الحفظ' };
      } catch (e) { note = { ok: false, t: e.message }; }
      return render();
    }
    case 'admco': {
      const g = f => { const el = document.querySelector(`[data-adm-c="${d.id}"][data-f="${f}"]`); return el ? Number(el.value) : undefined; };
      try {
        await api(`/api/admin/company/${d.id}`, { level: g('level'), employees: g('employees'), value: g('value'), last_profit: g('last_profit'), equity_sold: g('equity_sold') });
        ADM = await api('/api/admin/overview'); note = { ok: true, t: 'تم الحفظ' };
      } catch (e) { note = { ok: false, t: e.message }; }
      return render();
    }
    case 'admecon': {
      const g = f => numAr((document.querySelector(`[data-adm-e][data-f="${f}"]`) || {}).value);
      const infl = g('inflation'), cf = g('crisis_factor');
      if (infl === undefined && cf === undefined) { note = { ok: false, t: 'اكتب رقمًا صحيحًا' }; return render(); }
      if (infl !== undefined && (infl < 0.5 || infl > 3)) { note = { ok: false, t: 'التضخم لازم يكون من ٠.٥ لـ٣' }; return render(); }
      if (cf !== undefined && (cf < 0.3 || cf > 1.2)) { note = { ok: false, t: 'معامل الأزمة لازم يكون من ٠.٣ لـ١.٢' }; return render(); }
      const body = {};
      if (infl !== undefined) body.inflation = infl;
      if (cf !== undefined) body.crisis_factor = cf;
      try {
        await api('/api/admin/economy', body);
        ADM = await api('/api/admin/overview'); note = { ok: true, t: 'تم الحفظ' };
      } catch (e) { note = { ok: false, t: e.message }; }
      return render();
    }
    case 'admcrisis': {
      const sel = document.querySelector('[data-adm-crisis]');
      const c = CRISIS_LIST.find(x => x.name === (sel ? sel.value : '')) || CRISIS_LIST[0];
      const hrs = Math.max(1, Math.min(72, numAr((document.querySelector('[data-adm-hours]') || {}).value) || 6));
      try {
        await api('/api/admin/economy', { crisis_name: c.name, crisis_factor: c.f, crisis_until: new Date(Date.now() + hrs * 3600000).toISOString() });
        ADM = await api('/api/admin/overview'); note = { ok: true, t: `أزمة ${c.name} شغالة لمدة ${hrs} ساعة` };
      } catch (e) { note = { ok: false, t: e.message }; }
      return render();
    }
    case 'admcrisisend': {
      try {
        await api('/api/admin/economy', { crisis_name: null, crisis_factor: 1, crisis_until: null });
        ADM = await api('/api/admin/overview'); note = { ok: true, t: 'الأزمة اتلغت' };
      } catch (e) { note = { ok: false, t: e.message }; }
      return render();
    }
    case 'admas': {
      try {
        const j = await api('/api/admin/act-as', { user_id: Number(d.id) });
        await load(); tab = 'home';
        note = { ok: true, t: j.actingAs ? `انت جوه حساب ${j.actingAs.username}` : 'رجعت لحسابك' };
      } catch (e) { note = { ok: false, t: e.message }; }
      return render();
    }
    case 'setmode': { const m = d.mode; try { const j = await api('/api/mode', { mode: m }); S = j.state; note = j.msg ? { ok: true, t: j.msg } : null; tab = m === '3d' ? 'city' : 'home'; } catch (e) { note = { ok: false, t: e.message }; } return render(); }
    case 'enter3d': {
      const ok = window.EBNY3D && window.EBNY3D.enter(Number(d.id));
      const box = document.getElementById('insideBox'), nb = document.getElementById('nearBox');
      if (ok) {
        const k = S.companies.find(x => Number(x.id) === Number(d.id));
        if (box) { box.innerHTML = `<b>${esc(k ? k.name : '')}</b> — ${k ? esc(S.sectors[k.sector].name) : ''} • ربح/ساعة ${k ? fmt(k.last_profit) : ''} <button data-act="exit3d">اخرج</button>`; box.style.display = 'block'; }
        if (nb) nb.style.display = 'none';
      }
      return;
    }
    case 'car': { if (window.EBNY3D) window.EBNY3D.carToggle(); return; }
    case 'garage': {
      if (window.EBNY3D && window.EBNY3D.enterGarage()) {
        const gb = document.getElementById('garageBox'), cb = document.getElementById('carBox');
        if (gb) gb.style.display = 'none';
        if (cb) cb.style.display = 'none';
        const box = document.getElementById('insideBox');
        if (box) { box.innerHTML = `جراج عربياتك <button data-act="exit3d">اخرج</button>`; box.style.display = 'block'; }
      }
      return;
    }
    case 'exit3d': { if (window.EBNY3D) window.EBNY3D.exit(); const box = document.getElementById('insideBox'); if (box) box.style.display = 'none'; return; }
    case 'paccept': return run(`/api/proposal/${d.id}`, { action: 'accept' });
    case 'pdecline': return run(`/api/proposal/${d.id}`, { action: 'decline' });
    case 'pnego': return run(`/api/proposal/${d.id}`, { action: 'negotiate' });
    case 'savedist': {
      const v = k => Number(document.querySelector(`[data-dist="${k}"]`).value) || 0;
      return run('/api/distribution', { owner: v('owner'), bonus: v('bonus'), reserve: v('reserve'), dev: v('dev') });
    }
  }
});

document.addEventListener('input', e => {
  const el = e.target; if (!el || !el.dataset) return;
  if (el.dataset.clean === 'email') {
    const v = cleanEmail(el.value);
    if (v !== el.value && /["'`\u201c\u201d\u2018\u2019\s\u200b-\u200f]/.test(el.value)) el.value = v;
  }
});
document.addEventListener('blur', e => {
  const el = e.target; if (!el || !el.dataset || el.dataset.clean !== 'secret') return;
  const v = cleanSecret(el.value); if (v !== el.value) el.value = v;
}, true);
document.addEventListener('submit', async e => {
  const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault();
  const b = Object.fromEntries(new FormData(f)); const k = f.dataset.form;
  if (k === 'login' || k === 'register') {
    const problem = authProblem(k, b);
    if (problem) { note = { ok: false, t: problem }; render(); return; }
    const payload = { ...b, email: cleanEmail(b.email), password: cleanSecret(b.password) };
    if (k === 'register') payload.confirm = cleanSecret(b.confirm);
    try { await api('/api/' + k, payload); note = null; await load(); } catch (err) { note = { ok: false, t: err.message }; render(); }
  } else if (k === 'company') run('/api/company', b);
  else if (k === 'price') run(`/api/company/${f.dataset.id}/price`, { price: Number(b.price) });
  else if (k === 'ads') run(`/api/company/${f.dataset.id}/ads`, { spend: Number(b.spend) });
  else if (k === 'pitch') run('/api/shark/pitch', { ...b, company_id: Number(b.company_id), ask: Number(b.ask), equity: Number(b.equity) });
  else if (k === 'answers') run('/api/shark/answer', { session_id: Number(f.dataset.id),
    answers: S.shark.session.questions.map((_, i) => Number(b['q' + i])) });
  else if (k === 'pw') { try { await api('/api/password', b); note = { ok: true, t: 'تم تغيير كلمة المرور' }; } catch (err) { note = { ok: false, t: err.message }; } render(); }
});
const menuBtn = document.getElementById('menuBtn');
const scrim = document.getElementById('scrim');
function setMenu(open) {
  document.body.classList.toggle('menu-open', open);
  if (menuBtn) { menuBtn.setAttribute('aria-expanded', String(open)); menuBtn.setAttribute('aria-label', open ? 'إغلاق القائمة' : 'فتح القائمة'); }
  if (scrim) scrim.hidden = !open;
}
if (menuBtn) menuBtn.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
if (scrim) scrim.addEventListener('click', () => setMenu(false));
document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
load();
