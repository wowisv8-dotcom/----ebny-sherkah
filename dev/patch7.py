p='public/app.js'; s=open(p).read()
def rep(old,new):
    global s
    assert old in s, 'MISSING: '+old[:80]
    s = s.replace(old,new,1)

# ---- market opportunities view ----
rep("""function shark() {""",
"""function termsLine(t) {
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
  ${open.length ? open.map(card).join('') : '<div class="mut">مفيش عروض مفتوحة دلوقتي. بتوصل مع الوقت.</div>'}
  ${live.length ? `<h3 class="gold">عقود شغالة</h3>${live.map(ct).join('')}` : ''}
  ${past.length ? `<h3 class="gold">عروض سابقة</h3>${past.slice(0, 6).map(p => `<div class="row card"><span>${esc(p.title)}<br><span class="mut">${esc(termsLine(p.terms))}</span></span><span class="mut">${p.status === 'accepted' ? 'اتقبل' : p.status === 'declined' ? 'مرفوض' : p.status === 'expired' ? 'انتهى' : p.status}</span></div>`).join('')}` : ''}`;
}

function shark() {""")

# ---- shark: ask type + questions ----
rep("""    h += `<div class="card"><h3>قدّم مشروعك (مرة كل ${S.rates.sharkCooldownHours} ساعة)</h3><form data-form="pitch">
    <select name="company_id">${opts}</select>""",
"""    const askOpts = Object.entries(S.askTypes).map(([k, v]) => `<option value="${k}">${esc(v.name)} — ${esc(v.note)}</option>`).join('');
    h += `<div class="card"><h3>قدّم مشروعك (مرة كل ${S.rates.sharkCooldownHours} ساعة)</h3><form data-form="pitch">
    <select name="company_id">${opts}</select>
    <select name="ask_type">${askOpts}</select>""")

rep("""  if (s) {
    h += `<div class="card"><h3>آخر جلسة (${s.status === 'open' ? 'مفتوحة' : s.status === 'accepted' ? 'تمت الصفقة' : 'خسرت'})</h3>`;
    s.offers.forEach((o, i) => {""",
"""  if (s && s.stage === 'questions' && s.questions) {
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
    s.offers.forEach((o, i) => {""")

rep("""    if (s.tips) h += `<div class="alert"><b>نصايح:</b><br>${s.tips.map(esc).join('<br>')}</div>`;""",
"""    if (s.tips) h += `<div class="alert"><b>نصايح:</b><br>${s.tips.map(esc).join('<br>')}</div>`;
    if (s.quality != null) h += `<div class="mut">تقييم إجاباتك: ${Math.round(Number(s.quality) * 100)}%</div>`;""")

# ---- nav ----
rep("""const TABS = [['home', 'الرئيسية', home], ['co', 'شركاتي', companies], ['as', 'عقارات', assets],
  ['news', 'أخبار', news], ['sh', 'شارك تانك', shark], ['st', 'إعدادات', settings]];""",
"""const TABS = [['home', 'الرئيسية', home], ['co', 'شركاتي', companies], ['as', 'عقارات', assets],
  ['mk', 'فرص', market], ['news', 'أخبار', news], ['sh', 'شارك تانك', shark], ['st', 'إعدادات', settings]];""")

rep("""  nav.innerHTML = TABS.map(t => `<button data-tab="${t[0]}" class="${t[0] === tab ? 'on' : ''}">${t[1]}${t[0] === 'news' && S.unread ? ' <span class="dot">' + S.unread + '</span>' : ''}</button>`).join('');""",
"""  nav.innerHTML = TABS.map(t => {
    const badge = t[0] === 'news' && S.unread ? ` <span class="dot">${S.unread}</span>`
      : t[0] === 'mk' && S.openProposals ? ` <span class="dot">${S.openProposals}</span>` : '';
    return `<button data-tab="${t[0]}" class="${t[0] === tab ? 'on' : ''}">${t[1]}${badge}</button>`;
  }).join('');""")

# ---- actions ----
rep("""    case 'readall': return run('/api/news/read', { all: true });""",
"""    case 'readall': return run('/api/news/read', { all: true });
    case 'paccept': return run(`/api/proposal/${d.id}`, { action: 'accept' });
    case 'pdecline': return run(`/api/proposal/${d.id}`, { action: 'decline' });
    case 'pnego': return run(`/api/proposal/${d.id}`, { action: 'negotiate' });""")

rep("""  else if (k === 'pitch') run('/api/shark/pitch', { ...b, company_id: Number(b.company_id), ask: Number(b.ask), equity: Number(b.equity) });""",
"""  else if (k === 'pitch') run('/api/shark/pitch', { ...b, company_id: Number(b.company_id), ask: Number(b.ask), equity: Number(b.equity) });
  else if (k === 'answers') run('/api/shark/answer', { session_id: Number(f.dataset.id),
    answers: S.shark.session.questions.map((_, i) => Number(b['q' + i])) });""")
open(p,'w').write(s)
print('frontend patch ok')
