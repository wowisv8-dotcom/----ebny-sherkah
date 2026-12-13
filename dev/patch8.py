p='public/app.js'; s=open(p).read()
def rep(old,new):
    global s
    assert old in s, 'MISSING: '+old[:80]
    s = s.replace(old,new,1)

# ---- state for the 3D view ----
rep("let S = null, tab = 'home', note = null, mode = 'login', manageId = null;",
"""let S = null, tab = 'home', note = null, mode = 'login', manageId = null;
let q3d = localStorage.getItem('ebny3d.q') || (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 'low' : 'medium');
let nearCo = null;""")

# ---- city view ----
rep("""function shark() {""",
"""function city() {
  const q = ['low', 'medium', 'high'].map(x => `<option value="${x}" ${q3d === x ? 'selected' : ''}>${{ low: 'منخفضة', medium: 'متوسطة', high: 'عالية' }[x]}</option>`).join('');
  return `<div class="citywrap">
    <div id="c3d"></div>
    <div class="hud">
      <div class="row"><b>مدينتك</b><span class="mut">${S.companies.length} مبنى ليك</span></div>
      <div class="mut">اسحب تلف الكاميرا. الأسهم أو WASD تمشي، وعلى الموبايل استخدم الجويستيك.</div>
      <div class="row"><span class="mut">جودة الرسم</span><select data-act="q3d">${q}</select></div>
    </div>
    <div id="nearBox" class="prompt" style="display:none"></div>
    <div id="insideBox" class="prompt" style="display:none"></div>
    <div id="joy"></div>
  </div>`;
}

function mount3d() {
  const el = document.getElementById('c3d');
  if (!el || !window.EBNY3D) return;
  window.__EBNY_COMPANIES = S.companies;
  window.EBNY3D.start(el, S.companies, {
    quality: q3d,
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

function shark() {""")

# ---- settings: the mode switch ----
rep("""function settings() {
  return `${distributionCard()}""",
"""function settings() {
  const on = (S.user.mode || '2d') === '3d';
  return `<div class="card"><h3>وضع اللعب</h3>
  <div class="mut">الوضع العادي إدارة الشركات بالأرقام. وضع المدينة بيديك نفس شركاتك على الأرض، بتمشي فيها وتدخلها. نفس الحساب ونفس الفلوس في الوضعين.</div>
  <div class="row"><span>${on ? 'وضع المدينة مفعّل' : 'وضع الإدارة'}</span>
  <button data-act="setmode" data-mode="${on ? '2d' : '3d'}">${on ? 'رجّعني للإدارة' : 'فعّل وضع المدينة'}</button></div></div>
  ${distributionCard()}""")

# ---- nav: city tab when the mode is on ----
rep("""const TABS = [['home', 'الرئيسية', home], ['co', 'شركاتي', companies], ['as', 'عقارات', assets],
  ['mk', 'فرص', market], ['news', 'أخبار', news], ['sh', 'شارك تانك', shark], ['st', 'إعدادات', settings]];""",
"""const BASE_TABS = [['home', 'الرئيسية', home], ['co', 'شركاتي', companies], ['as', 'عقارات', assets],
  ['mk', 'فرص', market], ['news', 'أخبار', news], ['sh', 'شارك تانك', shark], ['st', 'إعدادات', settings]];
function tabs() {
  if (!S) return BASE_TABS;
  return (S.user.mode || '2d') === '3d' ? [['city', 'المدينة', city]].concat(BASE_TABS) : BASE_TABS;
}""")

rep("""function render() {
  if (!S) { app.innerHTML = authView(); document.querySelector('nav')?.remove(); return; }
  const view = TABS.find(t => t[0] === tab)[2];""",
"""function render() {
  if (!S) { app.innerHTML = authView(); document.querySelector('nav')?.remove(); return; }
  const T = tabs();
  if (!T.find(t => t[0] === tab)) tab = 'home';
  const view = T.find(t => t[0] === tab)[2];""")

rep("""  nav.innerHTML = TABS.map(t => {""", """  nav.innerHTML = T.map(t => {""")

rep("""  app.innerHTML = (note ? `<div class="${note.ok ? 'toast' : 'alert'}">${esc(note.t)}</div>` : '') + view();""",
"""  app.innerHTML = (note ? `<div class="${note.ok ? 'toast' : 'alert'}">${esc(note.t)}</div>` : '') + view();
  if (window.EBNY3D) window.EBNY3D.stop();
  if (tab === 'city') mount3d();""")

# ---- actions ----
rep("""    case 'paccept': return run(`/api/proposal/${d.id}`, { action: 'accept' });""",
"""    case 'setmode': { const m = d.mode; try { const j = await api('/api/mode', { mode: m }); S = j.state; note = j.msg ? { ok: true, t: j.msg } : null; tab = m === '3d' ? 'city' : 'home'; } catch (e) { note = { ok: false, t: e.message }; } return render(); }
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
    case 'exit3d': { if (window.EBNY3D) window.EBNY3D.exit(); const box = document.getElementById('insideBox'); if (box) box.style.display = 'none'; return; }
    case 'paccept': return run(`/api/proposal/${d.id}`, { action: 'accept' });""")

rep("""document.addEventListener('input', e => {""",
"""document.addEventListener('change', e => {
  if (e.target.dataset && e.target.dataset.act === 'q3d') {
    q3d = e.target.value;
    localStorage.setItem('ebny3d.q', q3d);
    if (window.EBNY3D) window.EBNY3D.setQuality(q3d);
  }
});

document.addEventListener('input', e => {""")
open(p,'w').write(s)
print('app.js 3d integration ok')
