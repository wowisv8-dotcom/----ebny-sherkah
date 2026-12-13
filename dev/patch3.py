p='server.js'; s=open(p).read()
def rep(old,new):
    global s
    assert old in s, 'MISSING: '+old[:80]
    s = s.replace(old,new,1)

# ---- buildState: staff, sites, news, achievements, mood ----
rep("""  const sess = (await c.query("select * from shark_sessions where user_id=$1 order by id desc limit 1", [uid])).rows[0] || null;""",
"""  const sess = (await c.query("select * from shark_sessions where user_id=$1 order by id desc limit 1", [uid])).rows[0] || null;
  const staffRows = (await c.query('select company_id, role, count(*)::int n from staff where user_id=$1 group by 1,2', [uid])).rows;
  const siteRows = (await c.query('select company_id, kind, count(*)::int n from sites where user_id=$1 group by 1,2', [uid])).rows;
  const newsRows = (await c.query('select id,kind,tone,title,body,read_at,created_at from news where user_id=$1 order by id desc limit 40', [uid])).rows;
  const achRows = (await c.query('select code,unlocked_at from achievements where user_id=$1', [uid])).rows;
  const staffBy = {}, siteBy = {};
  staffRows.forEach(r => { (staffBy[r.company_id] ||= {})[r.role] = r.n; });
  siteRows.forEach(r => { (siteBy[r.company_id] ||= {})[r.kind] = r.n; });
  const companiesOut = companies.map(k => ({
    ...k,
    staff: staffBy[k.id] || {},
    sites: { branch: (siteBy[k.id] || {}).branch || 0, factory: (siteBy[k.id] || {}).factory || 0 }
  }));""")

rep("""  return {
    user: { username: u.username, name: u.display_name, cash: Number(u.cash), xp, trust: Number(u.trust),""",
"""  const mood = Number(u.cash) < 0 ? 'broke'
    : (summary && summary.net > 0 && summary.hours >= 0.25) ? 'celebrate'
    : (summary && summary.net < 0) || companies.some(k => Number(k.last_profit) < 0) ? 'encourage' : 'calm';
  const unlockedSet = new Set(achRows.map(r => r.code));

  return {
    user: { username: u.username, name: u.display_name, cash: Number(u.cash), xp, trust: Number(u.trust),""")

rep("""    net, companies, assets, econ, ledger,""",
"""    net, companies: companiesOut, assets, econ, ledger,
    news: newsRows.map(r => ({ id: Number(r.id), kind: r.kind, tone: r.tone, title: r.title, body: r.body,
      read: !!r.read_at, at: r.created_at })),
    unread: newsRows.filter(r => !r.read_at).length,
    achievements: ACHIEVEMENTS.map(a => ({ code: a.code, name: a.name, desc: a.desc, xp: a.xp,
      unlocked: unlockedSet.has(a.code), at: (achRows.find(r => r.code === a.code) || {}).unlocked_at || null })),
    roles: ROLES, staffCap: MAX_STAFF_PER_LEVEL, priceMin: PRICE_MIN, priceMax: PRICE_MAX,
    branchRent: BRANCH_RENT, factoryUpkeep: FACTORY_UPKEEP,
    mood: { key: mood, line: moodLine(u.id, mood) },""")

# ---- act: achievements on every action ----
rep("""      const msg = await fn(c, u, req.body || {}, req);
      return { msg, state: await buildState(c, u.id, summary) };""",
"""      const msg = await fn(c, u, req.body || {}, req);
      const unlocked = await checkAchievements(c, u, { comeback: await isComeback(c, u.id, summary) });
      return { msg, state: await buildState(c, u.id, summary), unlocked };""")

rep("""// Wraps a game action: one DB transaction, user row locked (no double spend),""",
"""async function isComeback(c, uid, summary) {
  if (!summary || summary.net <= 0) return false;
  const prev = (await c.query('select net from accruals where user_id=$1 and id<$2 order by id desc limit 3', [uid, summary.id])).rows;
  return prev.length === 3 && prev.every(r => Number(r.net) < 0);
}

// Wraps a game action: one DB transaction, user row locked (no double spend),""")

# ---- new routes ----
rep("""app.use((req, res) => res.status(404).json({ error: 'مش موجود' }));""",
"""// ---------- Company management: staff, price, ads, branches, factories ----------
app.post('/api/company/:id/staff', auth, act(async (c, u, b, req) => {
  const k = await myCompany(c, u, req.params.id);
  const role = ROLES[b.role] ? b.role : null;
  if (!role) throw E(400, 'وظيفة غير معروفة');
  const total = Number((await c.query('select count(*)::int n from staff where company_id=$1', [k.id])).rows[0].n);
  const cap = MAX_STAFF_PER_LEVEL * k.level;
  if (total >= cap) throw E(403, `الشركة مستوعبة ${cap} موظف على مستواها. طوّر الشركة الأول`);
  if (Number(u.cash) < ROLES[role].hire) throw E(402, 'الرصيد مش كفاية');
  await money(c, u, -ROLES[role].hire, 'hire', `${ROLES[role].name} - ${k.name}`);
  await c.query('insert into staff(company_id,user_id,role,salary) values($1,$2,$3,$4)', [k.id, u.id, role, ROLES[role].salary]);
  await c.query('update companies set employees=(select count(*) from staff where company_id=$1) where id=$1', [k.id]);
  await bump(c, u, 20, 0);
  await addNews(c, u.id, 'staff', 'info', `موظف جديد في ${k.name}`,
    `${ROLES[role].name} بدأ شغل. مرتبه ${ROLES[role].salary} جنيه كل ساعة، يعني الحساب بقى بيفتح بالساعة كمان.`);
  return `${ROLES[role].name} اتعيّن في ${k.name}`;
}));
app.post('/api/company/:id/staff/fire', auth, act(async (c, u, b, req) => {
  const k = await myCompany(c, u, req.params.id);
  const role = ROLES[b.role] ? b.role : null;
  if (!role) throw E(400, 'وظيفة غير معروفة');
  const r = await c.query('delete from staff where id = (select id from staff where company_id=$1 and role=$2 order by id desc limit 1) returning id', [k.id, role]);
  if (!r.rowCount) throw E(404, 'مفيش موظف بالوظيفة دي');
  await c.query('update companies set employees=(select count(*) from staff where company_id=$1) where id=$1', [k.id]);
  await addNews(c, u.id, 'staff', 'info', `تقليص في ${k.name}`,
    `${ROLES[role].name} خرج من الشركة. المرتب وقف، والقدرة الإنتاجية نزلت معاه.`);
  return `${ROLES[role].name} خرج من ${k.name}`;
}));
app.post('/api/company/:id/price', auth, act(async (c, u, b, req) => {
  const k = await myCompany(c, u, req.params.id);
  const price = num(b.price, PRICE_MIN, PRICE_MAX);
  if (price === null) throw E(400, `السعر لازم يكون بين ${PRICE_MIN} و${PRICE_MAX} من سعر السوق`);
  await c.query('update companies set price_index=$1 where id=$2', [price, k.id]);
  const e = ELASTICITY[k.sector] ?? 1.1;
  const vol = Math.max(0.35, 1 + e * (1 - price));
  return `السعر بقى ×${price.toFixed(2)}. الطلب المتوقع بقى ×${vol.toFixed(2)} من الطبيعي.`;
}));
app.post('/api/company/:id/ads', auth, act(async (c, u, b, req) => {
  const k = await myCompany(c, u, req.params.id);
  const s = SECTORS[k.sector];
  const spend = num(b.spend, 0, s.rev * MAX_ADS);
  if (spend === null) throw E(400, `الإعلان من 0 لـ${Math.round(s.rev * MAX_ADS)} جنيه في الساعة`);
  if (spend > 0 && Number(u.cash) <= 0) throw E(402, 'مفيش كاش تدفع بيه إعلان');
  await c.query('update companies set ad_spend=$1 where id=$2', [spend, k.id]);
  if (spend <= 0) return 'وقفت الإعلان، والفلوس رجعت تتنفس.';
  const boost = 1 + 0.30 * (1 - Math.exp(-spend / (s.rev * 2)));
  return `الإعلان شغال بـ${Math.round(spend)} في الساعة، وده بيجيب حوالي +${Math.round((boost - 1) * 100)}% طلب.`;
}));
app.post('/api/company/:id/site', auth, act(async (c, u, b, req) => {
  const k = await myCompany(c, u, req.params.id);
  const kind = b.kind === 'factory' ? 'factory' : b.kind === 'branch' ? 'branch' : null;
  if (!kind) throw E(400, 'نوع غير معروف');
  const s = SECTORS[k.sector];
  const have = Number((await c.query('select count(*)::int n from sites where company_id=$1 and kind=$2', [k.id, kind])).rows[0].n);
  const cap = kind === 'branch' ? 2 * k.level : k.level;
  if (have >= cap) throw E(403, kind === 'branch' ? 'وصلت لأقصى عدد فروع على مستواك' : 'وصلت لأقصى عدد مصانع على مستواك');
  const cost = Math.round(s.setup * (kind === 'branch' ? BRANCH_SETUP : FACTORY_SETUP));
  if (Number(u.cash) < cost) throw E(402, 'الرصيد مش كفاية');
  const name = String(b.name || '').trim().slice(0, 40) || (kind === 'branch' ? `فرع ${have + 1}` : `مصنع ${have + 1}`);
  await money(c, u, -cost, kind, `${name} - ${k.name}`);
  await c.query('insert into sites(company_id,user_id,kind,name) values($1,$2,$3,$4)', [k.id, u.id, kind, name]);
  await c.query('update companies set invested=invested+$1 where id=$2', [cost, k.id]);
  await bump(c, u, kind === 'branch' ? 80 : 100, 0.3);
  await addNews(c, u.id, kind, 'celebrate', kind === 'branch' ? `فرع جديد: ${name}` : `مصنع جديد: ${name}`,
    kind === 'branch' ? 'الفرع بيفتح سوق جديد، وإيجاره بقى بيلف على الحساب كل ساعة.'
      : 'المصنع بيقلل تكلفة الخامات، وصيانته بتتحسب بالساعة.');
  return `اتفتح ${name}`;
}));
app.post('/api/news/read', auth, act(async (c, u, b) => {
  if (b && b.all) { await c.query('update news set read_at=now() where user_id=$1 and read_at is null', [u.id]); return 'اتقري كله'; }
  const id = num(b && b.id, 1, Number.MAX_SAFE_INTEGER);
  if (id === null) throw E(400, 'خبر غير صحيح');
  await c.query('update news set read_at=now() where id=$1 and user_id=$2', [id, u.id]);
  return '';
}));

app.use((req, res) => res.status(404).json({ error: 'مش موجود' }));""")
open(p,'w').write(s)
print('patch part 2 ok')
