p='public/app.js'; s=open(p).read()
def rep(a,b):
    global s
    assert a in s, 'MISS '+a[:70]
    s=s.replace(a,b,1)

rep("""function home() {
  const u = S.user, e = S.econ, r = S.rates;
  const pct = u.levelTo ? Math.min(100, (u.xp - u.levelFrom) / (u.levelTo - u.levelFrom) * 100) : 100;
  return `${visitBanner()}
  <div class="card mood ${esc(S.mood.key)}"><div>${esc(S.mood.line)}</div></div>
  <div class="card"><h3>${esc(u.name)} – ${esc(u.levelName)}</h3>
  <div class="row"><span>الرصيد</span><b class="${u.cash < 0 ? 'red' : 'gold'}">${fmt(u.cash)} ج.م</b></div>
  <div class="row"><span>صافي الثروة</span><b>${fmt(S.net)} ج.م</b></div>
  <div class="bar"><i style="width:${pct}%"></i></div>
  <div class="mut">المستوى ${u.level} • الخبرة ${fmt(u.xp)}${u.levelTo ? ' / ' + fmt(u.levelTo) : ''}</div></div>
""",
"""function home() {
  const u = S.user, e = S.econ, r = S.rates;
  const pct = u.levelTo ? Math.min(100, (u.xp - u.levelFrom) / (u.levelTo - u.levelFrom) * 100) : 100;
  const bookValue = S.companies.reduce((sum, k) => sum + Number(k.value) * (1 - Number(k.equity_sold) / 100), 0);
  const tiles = [
    ['co', 'شركاتي', `${S.companies.length}`],
    ['mk', 'فرص السوق', S.openProposals ? `${S.openProposals} جديد` : '—'],
    ['news', 'الأخبار', S.unread ? `${S.unread} جديد` : '—'],
    ['sh', 'شارك تانك', S.shark.canEnter ? 'متاح' : 'مقفول']
  ];
  return `${visitBanner()}
  <div class="card mood ${esc(S.mood.key)}"><div>${esc(S.mood.line)}</div></div>

  <div class="card hero"><div class="mut">رأس المال المتاح</div>
  <div class="big ${u.cash < 0 ? 'red' : 'gold'}">${fmt(u.cash)} <span class="unit">ج.م</span></div>
  <div class="tiles">
    <div class="tile"><div class="mut">قيمة الشركات</div><b>${fmt(bookValue)}</b></div>
    <div class="tile"><div class="mut">السمعة (الثقة)</div><b class="${u.trust < 40 ? 'red' : 'gold'}">${Number(u.trust).toFixed(1)}</b></div>
  </div>
  <div class="row"><span class="mut">صافي الثروة</span><b>${fmt(S.net)} ج.م</b></div>
  <div class="row"><span class="mut">${esc(u.levelName)}</span><span class="mut">الخبرة ${fmt(u.xp)}${u.levelTo ? ' / ' + fmt(u.levelTo) : ''}</span></div>
  <div class="bar"><i style="width:${pct}%"></i></div></div>

  <div class="grid">${tiles.map(([t, label, sub]) => `<button class="gbtn" data-tab="${t}">${esc(label)}<span class="mut">${esc(sub)}</span></button>`).join('')}</div>
""")
open(p,'w').write(s)
print('home layout matched to reference 3')
