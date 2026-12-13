p='server.js'; s=open(p).read()
def rep(old,new):
    global s
    assert old in s, 'MISSING: '+old[:90]
    s = s.replace(old,new,1)

# ---------------- trust: only the inputs the spec lists ----------------
rep("""const ACHIEVEMENTS = [""",
"""// Trust moves only through the inputs section 5 of the brief lists.
const TRUST = {
  shark_deal: 7,          // a successful Shark Tank deal has to be noticeable
  investor_deal: 4,       // a successful investor negotiation
  loan_repaid: 3,         // fully repaying a loan
  contract_done: 3,       // completing a contract, honouring a partnership
  contract_broken: -5,    // breaking an agreement
  defaulting: -2,         // per hour spent with a negative balance
  poor_management: -1     // a company stuck in a loss streak
};
async function moveTrust(c, u, delta, title, body, tone = 'info') {
  if (!delta) return;
  await bump(c, u, 0, delta);
  if (Math.abs(delta) >= 3 && title) await addNews(c, u.id, 'trust', tone, title, body);
}

const PROPOSALS = {
  investment:  { name: 'استثمار',       tone: 'celebrate' },
  partnership: { name: 'شراكة',          tone: 'info' },
  sponsorship: { name: 'رعاية',          tone: 'info' },
  distributor: { name: 'توزيع',          tone: 'info' },
  joint_venture: { name: 'مشروع مشترك', tone: 'info' }
};
const SUITORS = ['الشركة العربية للتوزيع', 'مجموعة النيل القابضة', 'بنك القاهرة التجاري', 'شركة الدلتا للاستثمار',
  'مجموعة سينا للأغذية', 'صندوق أموال مصر', 'الشركة المصرية للتصدير', 'مجموعة الأهرام التجارية'];

const SHARK_QUESTIONS = [
  { q: 'الشركة بتكسب من إمتى؟ وإيه اللي اتغيّر؟',
    opts: [
      { t: 'من أول أسبوع، وبنكبر بالفروع', q: 0.9, reply: 'كلام واضح وأرقامه معاه. عجبني.' },
      { t: 'بدأنا نكسب قريب، وبنثبت', q: 0.7, reply: 'الصراحة دي أحسن من الأرقام المزّيفة.' },
      { t: 'السوق صعب، بس إحنا بنحاول', q: 0.35, reply: '«بنحاول» مش خطة يا باشا.' }] },
  { q: 'لو خدت الفلوس، هتعمل بيها إيه بالظبط؟',
    opts: [
      { t: 'فرع جديد ومصنع يقلل التكلفة', q: 1, reply: 'كده أنا فاهم فلوسي هتروح فين.' },
      { t: 'إعلانات وتوسع في السوق', q: 0.7, reply: 'مقبول، بس الإعلان مش أصل.' },
      { t: 'هسدّد التزامات قديمة', q: 0.2, reply: 'يعني أنا بسدّد ديون غيري؟ شكرًا.' }] },
  { q: 'إيه أكبر خطر على الشركة دلوقتي؟',
    opts: [
      { t: 'الخامات والتضخم، وعندي خطة ليهم', q: 1, reply: 'اللي يعرف خطره بيقدر يعديه.' },
      { t: 'المنافسة، وبنحاول نتميز', q: 0.6, reply: 'طيب، إيه اللي بيميزك فعلًا؟' },
      { t: 'مفيش خطر كبير', q: 0.1, reply: 'مفيش خطر؟ ده أكبر خطر.' }] },
  { q: 'فريقي هيشتغل مع فريقك إزاي؟',
    opts: [
      { t: 'مراجعة شهرية وأرقام مفتوحة', q: 1, reply: 'أنا بحب اللي بيفتح دفاتره.' },
      { t: 'أنا اللي بقرر في الآخر', q: 0.5, reply: 'طيب، بس أنا مش حاطط فلوس في شركة مقفولة.' },
      { t: 'مش بحب حد يتدخل', q: 0.1, reply: 'لو مش عايز شريك، يبقى إنت عايز قرض مش مستثمر.' }] },
  { q: 'لو السوق نزل 30%، هتعمل إيه؟',
    opts: [
      { t: 'أقلل المصاريف وأحافظ على الفريق الأساسي', q: 1, reply: 'ده تفكير راجل أعمال.' },
      { t: 'أستلف وأكمل', q: 0.4, reply: 'السلفة في النازلة بتقتل.' },
      { t: 'أقفل الفرع الأضعف فورًا', q: 0.7, reply: 'قرار صعب، بس ممكن يكون صح.' }] }
];

const ACHIEVEMENTS = [""")

# ---------------- contracts + proposals applied in the accrual ----------------
rep("""  const newsOut = [];""",
"""  const newsOut = [];

  // Live contracts change what a company earns while they run.
  const contracts = (await c.query("select * from contracts where user_id=$1 and status='active'", [uid])).rows;
  const contractBoost = {}, contractCogs = {};
  let sponsorPerHour = 0;
  for (const ct of contracts) {
    const t = ct.terms || {};
    if (ct.kind === 'sponsorship') { sponsorPerHour += Number(t.perHour) || 0; continue; }
    if (ct.company_id == null) continue;
    if (t.revBoost) contractBoost[ct.company_id] = (contractBoost[ct.company_id] || 1) * Number(t.revBoost);
    if (t.cogsAdd) contractCogs[ct.company_id] = (contractCogs[ct.company_id] || 0) + Number(t.cogsAdd);
  }

  // A new business proposal can arrive while he is away.
  const openProposals = Number((await c.query("select count(*)::int n from proposals where user_id=$1 and status='open' and expires_at > now()", [uid])).rows[0].n);
  if (companies.length && openProposals < 2 && Math.random() < 1 - Math.exp(-0.05 * hours)) {
    await makeProposal(c, uid, companies[Math.floor(Math.random() * companies.length)]);
  }""")

rep("""    const adBoost = adSpend > 0 ? 1 + 0.30 * (1 - Math.exp(-adSpend / (s.rev * 2))) * (1 + 0.5 * n('marketing')) : 1;""",
"""    const adBoost = adSpend > 0 ? 1 + 0.30 * (1 - Math.exp(-adSpend / (s.rev * 2))) * (1 + 0.5 * n('marketing')) : 1;
    const expertise = k.expertise_until && new Date(k.expertise_until) > new Date() ? Number(k.expertise_boost) : 1;
    const dealBoost = Number(k.expansion_boost || 1) * (contractBoost[k.id] || 1) * expertise;""")
rep("""    const units = baseRev * volume * demand * crisis * bonusBoost * branchBoost * salesBoost * managerBoost * adBoost * hours;""",
"""    const units = baseRev * volume * demand * crisis * bonusBoost * branchBoost * salesBoost * managerBoost * adBoost * dealBoost * hours;""")
rep("""    const cogsRate = Math.max(0.10, s.cogs - 0.025 * n('engineer'));""",
"""    const cogsRate = Math.max(0.10, s.cogs - 0.025 * n('engineer') - Number(k.cogs_bonus || 0) + (contractCogs[k.id] || 0));""")

# sponsorship income + trust for repayment + contract lifecycle, after costs
rep("""  // Experience: business scale. Trust: how reliably the business performs.""",
"""  // Sponsorship is money in, every hour, for as long as the contract runs.
  if (sponsorPerHour > 0) {
    const inc = sponsorPerHour * hours;
    cash += inc; revenue += inc;
    await c.query("update contracts set paid=paid+$1 where user_id=$2 and status='active' and kind='sponsorship'", [round2(inc), uid]);
  }
  if (cashBefore < 0 && cash >= 0) {
    await moveTrust(c, u, TRUST.loan_repaid, 'سدّدت اللي عليك',
      'الرصيد رجع فوق الصفر. البنوك بتفتكر الحاجة دي، وكمان إحنا.', 'celebrate');
  }
  // Contracts finish or break.
  for (const ct of contracts) {
    if (new Date(ct.ends_at) <= new Date()) {
      await c.query("update contracts set status='completed',finished_at=now() where id=$1", [ct.id]);
      await moveTrust(c, u, TRUST.contract_done, `خلصت عقد ${ct.from_name}`,
        `العقد اتنفّذ لآخره. الالتزام بالكلمة بيرفع الثقة، والثقة بتفتح أبواب.`, 'celebrate');
      await bump(c, u, 100, 0);
    } else if (cash < 0) {
      const breaches = Number(ct.breaches) + 1;
      if (breaches >= 3) {
        await c.query("update contracts set status='broken',breaches=$1,finished_at=now() where id=$2", [breaches, ct.id]);
        await moveTrust(c, u, TRUST.contract_broken, `العقد مع ${ct.from_name} اتفسخ`,
          'الشريك مشي لأن الالتزامات اتأخرت. الثقة نزلت، والسمعة بتتصلح أبطأ بكتير من ما بتتكسر.', 'encourage');
      } else {
        await c.query('update contracts set breaches=$1 where id=$2', [breaches, ct.id]);
      }
    }
  }

  // Experience: business scale. Trust: how reliably the business performs.""")

# poor management trust hit when a company sticks in losses
rep("""    } else if (streak === 3) {""",
"""    } else if (streak === 3) {
      await moveTrust(c, u, TRUST.poor_management, `${k.name} خسرت 3 فترات ورا بعض`,
        'الإدارة الضعيفة بتتحسب عليك عند البنوك والمستثمرين، مش بس في الكاش.');""")

# XP numbers from the spec
rep("""  await c.query('insert into companies(user_id,name,sector,invested,value) values($1,$2,$3,$4,$5)', [u.id, name, b.sector, setup, setup * 0.8]);
  await bump(c, u, 150, 0.5);""",
"""  const isFirst = Number((await c.query('select count(*)::int n from companies where user_id=$1', [u.id])).rows[0].n) === 0;
  await c.query('insert into companies(user_id,name,sector,invested,value) values($1,$2,$3,$4,$5)', [u.id, name, b.sector, setup, setup * 0.8]);
  await bump(c, u, isFirst ? 150 : 200, 0.5);""")
rep("""  await bump(c, u, kind === 'branch' ? 80 : 100, 0.3);""",
"""  await bump(c, u, kind === 'branch' ? 75 : 120, 0.3);""")
open(p,'w').write(s)
print('phase3 patch A ok')
