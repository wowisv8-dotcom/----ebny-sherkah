p='server.js'; s=open(p).read()
def rep(old,new):
    global s
    assert old in s, 'MISSING: '+old[:90]
    s = s.replace(old,new,1)

# ---------------- proposal generator + state ----------------
rep("""async function checkAchievements(c, u, extra = {}) {""",
"""async function makeProposal(c, uid, company) {
  const kinds = ['investment', 'partnership', 'sponsorship', 'distributor', 'joint_venture'];
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  const value = Math.max(15000, Number(company.value) || 20000);
  const from = SUITORS[Math.floor(Math.random() * SUITORS.length)];
  const hours = 48 + Math.floor(Math.random() * 73);
  const r2 = v => Math.round(v * 100) / 100;
  let terms = {}, title = '', body = '';
  if (kind === 'investment') {
    const amount = Math.round(value * (0.25 + Math.random() * 0.2));
    const equity = Math.round((6 + Math.random() * 10) * 10) / 10;
    terms = { amount, equity, durationHours: 0 };
    title = `${from} عايز حصة في ${company.name}`;
    body = `عرضنا ${amount.toLocaleString('ar-EG')} جنيه مقابل ${equity}% من الشركة. الفلوس تتحول على طول، والحصة بتاخد نصيبها من الأرباح زي أي مستثمر.`;
  } else if (kind === 'partnership') {
    const revBoost = Math.round((1.05 + Math.random() * 0.07) * 1000) / 1000;
    const upfront = Math.round(value * 0.05);
    terms = { revBoost, durationHours: hours, upfront };
    title = `شراكة تشغيل مع ${from}`;
    body = `بندخل بقنوات توزيعنا: إيراد ${company.name} يزيد حوالي ${Math.round((revBoost - 1) * 100)}% لمدة ${hours} ساعة، ومقدمًا ${upfront.toLocaleString('ar-EG')} جنيه.`;
  } else if (kind === 'sponsorship') {
    const perHour = r2(value * 0.004);
    terms = { perHour, durationHours: hours };
    title = `رعاية من ${from}`;
    body = `هندفع ${perHour.toLocaleString('ar-EG')} جنيه كل ساعة لمدة ${hours} ساعة مقابل إن اسمنا يبقى على منتجاتك. فلوس ثابتة، بس بتربط اسمك بينا.`;
  } else if (kind === 'distributor') {
    const revBoost = Math.round((1.1 + Math.random() * 0.08) * 1000) / 1000;
    terms = { revBoost, cogsAdd: 0.02, durationHours: hours, upfront: Math.round(value * 0.03) };
    title = `${from} عايز يبقى موزّعك الحصري`;
    body = `توزيع حصري: إيرادك يزيد ${Math.round((revBoost - 1) * 100)}% لمدة ${hours} ساعة، بس تكلفة الخامات تزيد نقطتين لأننا بنشيل من هامشك.`;
  } else {
    const revBoost = Math.round((1.04 + Math.random() * 0.04) * 1000) / 1000;
    const upfront = Math.round(value * 0.12);
    terms = { revBoost, durationHours: hours, upfront };
    title = `مشروع مشترك مع ${from}`;
    body = `نحط فلوس وإنت تحط التشغيل: ${upfront.toLocaleString('ar-EG')} جنيه مقدمًا، وإيراد ${company.name} يزيد ${Math.round((revBoost - 1) * 100)}% لمدة ${hours} ساعة.`;
  }
  await c.query(`insert into proposals(user_id,company_id,kind,from_name,title,body,terms,expires_at)
    values($1,$2,$3,$4,$5,$6,$7, now() + interval '24 hours')`,
    [uid, company.id, kind, from, title, body, JSON.stringify(terms)]);
  await addNews(c, uid, 'proposal', 'info', 'فرصة جديدة في السوق', `${title} — افتح «فرص السوق» وشوف التفاصيل.`);
}

async function checkAchievements(c, u, extra = {}) {""")

rep("""  const achRows = (await c.query('select code,unlocked_at from achievements where user_id=$1', [uid])).rows;""",
"""  const achRows = (await c.query('select code,unlocked_at from achievements where user_id=$1', [uid])).rows;
  const propRows = (await c.query('select * from proposals where user_id=$1 order by id desc limit 20', [uid])).rows;
  const ctRows = (await c.query('select * from contracts where user_id=$1 order by id desc limit 20', [uid])).rows;""")

rep("""    roles: ROLES, staffCap: MAX_STAFF_PER_LEVEL,""",
"""    proposals: propRows.map(p => ({ id: Number(p.id), kind: p.kind, kindName: (PROPOSALS[p.kind] || {}).name,
      from: p.from_name, title: p.title, body: p.body, terms: p.terms, status: p.status, negotiated: p.negotiated,
      expiresAt: p.expires_at, companyId: p.company_id, decidedAt: p.decided_at })),
    contracts: ctRows.map(x => ({ id: Number(x.id), kind: x.kind, kindName: (PROPOSALS[x.kind] || {}).name,
      from: x.from_name, terms: x.terms, status: x.status, endsAt: x.ends_at, paid: Number(x.paid), breaches: x.breaches })),
    openProposals: propRows.filter(p => p.status === 'open').length,
    roles: ROLES, staffCap: MAX_STAFF_PER_LEVEL,""")

# ---------------- proposal routes ----------------
rep("""app.post('/api/news/read', auth, act(async (c, u, b) => {""",
"""app.post('/api/proposal/:id', auth, act(async (c, u, b, req) => {
  const p = (await c.query('select * from proposals where id=$1 and user_id=$2 for update', [Number(req.params.id), u.id])).rows[0];
  if (!p) throw E(404, 'العرض مش موجود');
  if (p.status !== 'open') throw E(409, 'العرض ده اتقرر فيه خلاص');
  if (new Date(p.expires_at) < new Date()) {
    await c.query("update proposals set status='expired' where id=$1", [p.id]);
    throw E(409, 'العرض انتهت مدته');
  }
  const t = p.terms || {};
  if (b.action === 'decline') {
    await c.query("update proposals set status='declined',decided_at=now() where id=$1", [p.id]);
    return 'رفضت العرض. مفيش أي التزام عليك.';
  }
  if (b.action === 'negotiate') {
    if (p.negotiated) throw E(409, 'تفاوضت مرة خلاص على العرض ده');
    if (Number(u.trust) < 45) {
      await c.query("update proposals set status='declined',negotiated=true,decided_at=now() where id=$1", [p.id]);
      await addNews(c, u.id, 'proposal', 'encourage', `${p.from_name} سحب العرض`,
        'قالوا إن سمعة الشركة لسه مش كفاية للتفاوض. الثقة تحت 45، وده اللي بيقفل باب الكلام. اشتغل على الأرباح والالتزامات.');
      return 'الطرف التاني مش شايف سمعة الشركة كفاية للتفاوض، وسحب العرض.';
    }
    const t2 = { ...t };
    if (t2.equity) t2.equity = Math.max(2, Math.round((Number(t2.equity) - 3) * 10) / 10);
    if (t2.revBoost) t2.revBoost = Math.round((Number(t2.revBoost) + 0.02) * 1000) / 1000;
    if (t2.perHour) t2.perHour = Math.round(Number(t2.perHour) * 1.25 * 10) / 10;
    if (t2.upfront) t2.upfront = Math.round(Number(t2.upfront) * 1.3);
    await c.query('update proposals set terms=$1,negotiated=true where id=$2', [JSON.stringify(t2), p.id]);
    return 'اتفقنا على شروط أحسن. راجع العرض المحدّث.';
  }
  if (b.action !== 'accept') throw E(400, 'إجراء غير معروف');
  await c.query("update proposals set status='accepted',decided_at=now() where id=$1", [p.id]);
  if (p.kind === 'investment') {
    const k = (await c.query('select * from companies where id=$1 and user_id=$2 for update', [p.company_id, u.id])).rows[0];
    if (!k) throw E(404, 'الشركة مش موجودة');
    if (Number(k.equity_sold) + Number(t.equity) > 70) throw E(403, 'نسبة الملكية المتاحة مش كفاية');
    await money(c, u, Number(t.amount), 'investment', `${p.from_name} - ${t.equity}% من ${k.name}`);
    await c.query('update companies set equity_sold=equity_sold+$1,invested=invested+$2 where id=$3',
      [Number(t.equity), Number(t.amount), k.id]);
    await moveTrust(c, u, TRUST.investor_deal, `اتفقت مع ${p.from_name}`,
      'تفاوض مع مستثمر خلص بالاتفاق. الثقة بتزيد لما حد يحط فلوسه معاك.', 'celebrate');
    await bump(c, u, 100, 0);
    return 'الفلوس دخلت والحصة اتسجلت في الشركة';
  }
  if (t.upfront) await money(c, u, Number(t.upfront), 'contract_upfront', p.from_name);
  await c.query(`insert into contracts(user_id,company_id,proposal_id,kind,from_name,terms,ends_at)
    values($1,$2,$3,$4,$5,$6, now() + make_interval(hours => $7))`,
    [u.id, p.company_id, p.id, p.kind, p.from_name, JSON.stringify(t), Number(t.durationHours) || 48]);
  await bump(c, u, 100, 0);
  return `اتوقّع العقد مع ${p.from_name}. كمّله لآخره والثقة هتزيد، وأي تأخير في الالتزام هيتحسب.`;
}));

app.post('/api/news/read', auth, act(async (c, u, b) => {""")
open(p,'w').write(s)
print('phase3 patch B ok')
