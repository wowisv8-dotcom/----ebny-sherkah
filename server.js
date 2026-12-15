'use strict';
const express = require('express'), { Pool } = require('pg'), bcrypt = require('bcryptjs'),
  jwt = require('jsonwebtoken'), cookieParser = require('cookie-parser'), helmet = require('helmet'),
  rateLimit = require('express-rate-limit'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const PROD = process.env.NODE_ENV === 'production';
const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.length < 24) { console.error('JWT_SECRET (24+ chars) is required'); process.exit(1); }
if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is required'); process.exit(1); }
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false }
});

// ---------- Game config (all numbers live on the server only) ----------
// The economy runs on real elapsed time. Every rate below is per real hour and
// is applied to the exact number of seconds since the last accrual, so there
// are no game days and no hour-sized steps.
const WAGE = 300;              // salary per employee per real hour
const LIVING = 90;             // living cost per real hour
const TAX = 0.10;              // tax on positive company profit
const MAX_OFFLINE_HOURS = 72;  // longest stretch of absence that still earns
const MIN_TICK_MS = 5000;      // below this, do not bother accruing
const SHARK_COOLDOWN_MS = 10 * 3600000;
const LOAN_RATE = 0.005;       // per hour on a negative balance, before trust scaling
const CRISIS_SOFTEN = 0.5;     // a crisis now moves half as far from normal
const HIRE_COST = 3500;
const UPGRADE_MULT = 1.1;

// Staff roles: each one costs a real salary every hour and buys a different
// lever. Nothing here is decoration.
const ROLES = {
  worker:    { name: 'عامل',           salary: 300, hire: 3500, flat: .55, note: 'إنتاج مباشر: +55% من إيراد المجال، وبتحمّل تكلفة خامات' },
  sales:     { name: 'مندوب مبيعات',   salary: 420, hire: 4000, flat: .50, note: 'بيجيب شغل: +50% إيراد مجال و+3% إيراد' },
  marketing: { name: 'مسؤول تسويق',    salary: 450, hire: 4500, flat: .50, note: 'بيخلي كل جنيه إعلان يجيب ضعف نتيجته' },
  engineer:  { name: 'مهندس',          salary: 600, hire: 6000, flat: .55, note: 'بيقلل تكلفة الخامات 2.5 نقطة' },
  manager:   { name: 'مدير',           salary: 700, hire: 8000, flat: .60, note: 'بينظّم الشغل: +2% طلب دايم' }
};
const ROLE_KEYS = Object.keys(ROLES);
const MAX_STAFF_PER_LEVEL = 4;
const PRICE_MIN = 0.7, PRICE_MAX = 1.5;
// How much a sector's customers run away when you raise the price.
const ELASTICITY = { food: 1.4, retail: 1.3, clothes: 1.0, transport: 0.9, tech: 0.7, industry: 0.6 };
const BRANCH_RENT = 250;        // per hour, per branch
const FACTORY_UPKEEP = 400;     // per hour, per factory
const BRANCH_SETUP = 0.6;       // share of sector setup cost
const FACTORY_SETUP = 0.9;
const MAX_ADS = 5;              // multiple of the sector's hourly revenue

// One fixed balance for everyone: cheaper setup, rent and salaries, cheaper
// debt, softer crises, so the first company pays for itself in a session.
const SECTORS = {
  food:      { name: 'أغذية ومشروبات', setup: 30000,  rev: 1800, rent: 390,  cogs: .35 },
  retail:    { name: 'تجارة',          setup: 22000,  rev: 1500, rent: 325,  cogs: .40 },
  clothes:   { name: 'ملابس',          setup: 33000,  rev: 2000, rent: 420,  cogs: .38 },
  transport: { name: 'نقل وخدمات',     setup: 52000,  rev: 2600, rent: 455,  cogs: .35 },
  tech:      { name: 'تكنولوجيا',      setup: 45000,  rev: 2800, rent: 520,  cogs: .28 },
  industry:  { name: 'صناعة',          setup: 112000, rev: 6500, rent: 1170, cogs: .40 }
};
const CATALOG = {
  apartment: { name: 'شقة',   price: 900000,   upkeep: 100 },
  car:       { name: 'عربية', price: 450000,   upkeep: 80 },
  villa:     { name: 'فيلا',  price: 2500000,  upkeep: 300, rent: 1200 },
  palace:    { name: 'قصر',   price: 20000000, upkeep: 2000 }
};
const SELL_BACK = 0.75;
const LEVELS = [[0, 'رجل أعمال مبتدئ'], [300, 'رجل أعمال محلي'], [2000, 'مستثمر إقليمي'],
  [12000, 'رجل أعمال دولي'], [60000, 'إمبراطورية اقتصادية']];
const CRISES = [{ n: 'ركود اقتصادي', f: .7 }, { n: 'ارتفاع أسعار الطاقة', f: .8 }, { n: 'أزمة عقارات', f: .85 }, { n: 'نقص موارد', f: .75 }];
const SHARKS = [
  { id: 's1', name: 'حاج منصور',   title: 'ملك الصناعة',        focus: ['industry', 'transport'],       greed: .95 },
  { id: 's2', name: 'ندى فؤاد',     title: 'استثمار التكنولوجيا', focus: ['tech', 'retail'],              greed: .85 },
  { id: 's3', name: 'سامي الجمال', title: 'تجارة وأغذية',       focus: ['food', 'retail', 'clothes'],   greed: 1.0 },
  { id: 's4', name: 'ريم عبد الله', title: 'التوسع والأسواق',    focus: ['clothes', 'food', 'tech'],     greed: .9 }
];

const distOf = u => ({ owner: Number(u.dist_owner), bonus: Number(u.dist_bonus),
  reserve: Number(u.dist_reserve), dev: Number(u.dist_dev) });

const lvlOf = xp => { let i = 0; LEVELS.forEach((l, k) => { if (xp >= l[0]) i = k; }); return i; };
const E = (status, error) => Object.assign(new Error(error), { status });
const num = (v, min, max) => { v = Number(v); if (!Number.isFinite(v) || v < min || v > max) return null; return v; };
const round2 = v => Math.round(v * 100) / 100;

// Deterministic demand: a company's hourly mood depends only on the player id
// and the absolute hour, never on when the request happened or on Math.random.
// The same elapsed window therefore always produces the same money, which is
// what makes duplicate and replayed requests harmless.
function mulberry32(a) {
  a = a >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hourMood = (uid, epochHour) => 0.55 + 0.6 * mulberry32((uid * 2654435761 + epochHour * 2246822519) >>> 0)();
function avgMood(uid, fromMs, toMs) {
  const first = Math.floor(fromMs / 3600000), lastH = Math.floor(toMs / 3600000);
  let total = 0, weight = 0;
  for (let i = first; i <= lastH && i - first <= 200; i++) {
    const hStart = i * 3600000, hEnd = hStart + 3600000;
    const overlap = Math.min(toMs, hEnd) - Math.max(fromMs, hStart);
    if (overlap > 0) { total += hourMood(uid, i) * overlap; weight += overlap; }
  }
  return weight > 0 ? total / weight : 1;
}

// ---------- DB helpers ----------
async function tx(fn) {
  const c = await pool.connect();
  try { await c.query('begin'); const r = await fn(c); await c.query('commit'); return r; }
  catch (e) { await c.query('rollback').catch(() => {}); throw e; }
  finally { c.release(); }
}
async function money(c, u, delta, type, note) {
  u.cash = round2(Number(u.cash) + delta);
  await c.query('update users set cash=$1 where id=$2', [u.cash, u.id]);
  await c.query('insert into ledger(user_id,type,amount,balance_after,note) values($1,$2,$3,$4,$5)', [u.id, type, delta, u.cash, note]);
}
async function bump(c, u, xp, trust) {
  u.xp = Number(u.xp) + xp;
  u.trust = Math.max(0, Math.min(100, Number(u.trust) + trust));
  await c.query('update users set xp=$1,trust=$2 where id=$3', [u.xp, u.trust, u.id]);
}

async function getEcon(c) {
  const e = (await c.query('select * from economy where id=1 for update')).rows[0];
  const h = Math.max(0, (Date.now() - new Date(e.updated_at)) / 3600000);
  let infl = Number(e.inflation) * Math.pow(1.0004, h);
  let name = e.crisis_name, f = Number(e.crisis_factor), until = e.crisis_until;
  if (until && new Date(until) < new Date()) { name = null; f = 1; until = null; }
  if (!until && Math.random() < Math.min(0.5, 0.02 * h)) {
    const cr = CRISES[Math.floor(Math.random() * CRISES.length)];
    name = cr.n; f = cr.f; until = new Date(Date.now() + (6 + Math.random() * 18) * 3600000); infl *= 1.01;
  }
  await c.query('update economy set inflation=$1,crisis_name=$2,crisis_factor=$3,crisis_until=$4,updated_at=now() where id=1', [infl, name, f, until]);
  return { inflation: infl, crisis_name: name, crisis_factor: f, crisis_until: until };
}

// ---------- Supply tenders: an auction on a real clock ----------
// The idea is borrowed from two games and rebuilt for this economy: an auction
// for a scarce contract (Power Grid) whose competition moves in real time (Offworld
// Trading Company), so the number he is bidding against climbs while he watches.
// A rival's best offer is a pure function of the tender's seed and how far the
// clock has run, so it needs no background job and cannot be gamed by refreshing.
const TENDER_BUYERS = ['سلسلة سوبر ماركت', 'شركة تصدير', 'مجموعة فنادق', 'محطات بنزين', 'بيت توزيع جملة'];
function rivalBestBid(t, nowMs) {
  const start = new Date(t.created_at).getTime(), end = new Date(t.closes_at).getTime();
  const frac = Math.min(1, Math.max(0, (nowMs - start) / Math.max(1, end - start)));
  const r = mulberry32(Number(t.seed) >>> 0)();
  const worth = Number(t.per_hour) * Number(t.duration_hours);
  const top = worth * (0.45 + 0.35 * r);            // rivals stop somewhere under the contract's worth
  const min = Number(t.min_bid), inc = Number(t.increment);
  return Math.round((min + (top - min) * Math.pow(frac, 0.8)) / inc) * inc;
}
async function ensureTender(c, u, companies) {
  if (!companies.length) return;
  if ((await c.query("select 1 from tenders where user_id=$1 and status='open'", [u.id])).rowCount) return;
  const k = companies[Math.floor(Math.random() * companies.length)];
  const s = SECTORS[k.sector] || SECTORS.food;
  const perHour = Math.max(120, Math.round(s.rev * k.level * (0.10 + Math.random() * 0.08) / 10) * 10);
  const hours = 12 + Math.floor(Math.random() * 25);
  const worth = perHour * hours;
  const minBid = Math.max(500, Math.round(worth * 0.15 / 500) * 500);
  const increment = Math.max(250, Math.round(worth * 0.01 / 250) * 250);
  const rivals = (await c.query('select name from rivals where sector=$1 order by value desc', [k.sector])).rows.map(r => r.name);
  const from = TENDER_BUYERS[Math.floor(Math.random() * TENDER_BUYERS.length)];
  const minutes = 20 + Math.floor(Math.random() * 40);
  const body = `${from} بيشتري توريد ${k.name}: ${perHour.toLocaleString('ar-EG')} جنيه كل ساعة لمدة ${hours} ساعة، والعقد لصاحب أعلى مزايدة.`;
  await c.query(`insert into tenders(user_id,company_id,sector,title,from_name,body,per_hour,duration_hours,min_bid,increment,rival_a,rival_b,seed,closes_at)
    values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, now() + make_interval(mins => $14))`,
    [u.id, k.id, k.sector, `توريد ${k.name}`, from, body, perHour, hours, minBid, increment,
     rivals[0] || 'منافس', rivals[1] || null, Math.floor(Math.random() * 2147483647), minutes]);
  await addNews(c, u.id, 'tender', 'info', `مزاد جديد: ${from}`,
    `${body} المزاد قافل بعد ${minutes} دقيقة، والمنافسين بيعلى عليك.`);
}

// ---------- Voice: what the game says to him ----------
// One line per mood, picked deterministically per player per day, so it feels
// written for today and does not flicker on every refresh.
const MOODS = {
  celebrate: [
    'النهاردة الأرقام بتقول إنك عملت حاجة صح. خد نفسك وكمّل.',
    'الشركة ماشية حلو. متنساش تاكل حاجة غير القهوة.',
    'أنا شايف اللي بيحصل ده. مبروك، وعقبال الأكبر.',
    'كل حاجة بتكبر شوية بشوية. إنت كبرت النهاردة.'
  ],
  encourage: [
    'الوقت صعب، بس ده مش أول وقت صعب تعدّي فيه.',
    'الخسارة النهاردة درس، مش حكم. صلّح حاجة واحدة بس وارجع.',
    'كل رجل أعمال شاطر عنده قصة شهر وحش. ده شهرك.',
    'الشركة بتتنفس، بس محتاجة هوا. شوف أكبر مصروف وقلله.'
  ],
  broke: [
    'الرصيد تحت الصفر. بلاش كلام كبير، اقفل أكبر مصروف النهاردة.',
    'إحنا في المنطقة الحمرا. قلّل الفريق أو ارفع السعر، مش الاتنين في نفس اللحظة.',
    'دي مش نهاية الحكاية، دي فاتورة. سدّها واحدة واحدة.'
  ],
  fresh: [
    'معاك ٥٠ ألف. مش مبلغ يخوّف، بس كفاية تبدأ بيه صح.',
    'لسه مفيش شركة. ابدأ بالصغيرة، والكبيرة بتيجي بعدين.'
  ],
  calm: [
    'كل حاجة هادية النهاردة. الهدوء فرصة تراجع الأرقام.',
    'مفيش أخبار طارئة. وقت مناسب تبص على السعر والتسويق.',
    'الشغل ماشي. الطموح مش عيب، بس متوسّعش بفلوس مش موجودة.'
  ]
};
const dayNumber = () => Math.floor(Date.now() / 86400000);
function moodLine(uid, mood) {
  const pool = MOODS[mood] || MOODS.calm;
  return pool[Math.floor(mulberry32((uid * 7919 + dayNumber()) >>> 0)() * pool.length) % pool.length];
}

// Trust moves only through the inputs section 5 of the brief lists.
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

const ACHIEVEMENTS = [
  { code: 'first_company', name: 'أول شركة',        xp: 50,  desc: 'أسّست أول شركة',                    test: s => s.companies >= 1 },
  { code: 'first_hire',    name: 'أول تعيين',        xp: 30,  desc: 'عينت أول موظف',                     test: s => s.staff >= 1 },
  { code: 'team_five',     name: 'فريق كامل',        xp: 60,  desc: 'خمسة موظفين على الرواتب',            test: s => s.staff >= 5 },
  { code: 'first_branch',  name: 'أول فرع',          xp: 80,  desc: 'فتحت أول فرع',                       test: s => s.branches >= 1 },
  { code: 'first_factory', name: 'أول مصنع',         xp: 80,  desc: 'فتحت أول مصنع',                      test: s => s.factories >= 1 },
  { code: 'first_profit',  name: 'أول مكسب',         xp: 40,  desc: 'أول فترة تطلع فيها كسبان',            test: s => s.profitableAccruals >= 1 },
  { code: 'record_1k',     name: 'ألف في الساعة',    xp: 100, desc: 'شركة وصلت 1,000 جنيه ربح في الساعة', test: s => s.peak >= 1000 },
  { code: 'first_ad',      name: 'أول إعلان',        xp: 30,  desc: 'بدأت تدفع على إعلان',                test: s => s.ads >= 1 },
  { code: 'price_master',  name: 'بائع شاطر',        xp: 120, desc: 'ربح 1,500/ساعة بسعر فوق السوق',      test: s => s.priceHigh >= 1 },
  { code: 'comeback',      name: 'قام تاني',         xp: 90,  desc: 'رجعت تكسب بعد 3 فترات خسارة',        test: s => s.comeback },
  { code: 'cash_100k',     name: 'أول 100 ألف',      xp: 100, desc: 'الرصيد وصل 100,000 جنيه',            test: s => s.cash >= 100000 },
  { code: 'net_500k',      name: 'نص مليون',         xp: 200, desc: 'صافي الثروة وصل 500,000',            test: s => s.net >= 500000 },
  { code: 'trust_50',      name: 'اسم بيتبني',       xp: 60,  desc: 'الثقة وصلت 50',                      test: s => s.trust >= 50 },
  { code: 'level_3',       name: 'مستثمر إقليمي',    xp: 150, desc: 'وصلت للمستوى الثالث',                test: s => s.level >= 3 }
];

async function addNews(c, uid, kind, tone, title, body) {
  await c.query('insert into news(user_id,kind,tone,title,body) values($1,$2,$3,$4,$5)',
    [uid, kind, tone, title, body]);
}

async function makeProposal(c, uid, company) {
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

async function checkAchievements(c, u, extra = {}) {
  const have = new Set((await c.query('select code from achievements where user_id=$1', [u.id])).rows.map(r => r.code));
  const pending = ACHIEVEMENTS.filter(a => !have.has(a.code));
  if (!pending.length) return [];
  const one = async (sql, args = [u.id]) => Number((await c.query(sql, args)).rows[0].n);
  const net = Number(u.cash)
    + Number((await c.query('select coalesce(sum(value*(1-equity_sold/100)),0) v from companies where user_id=$1', [u.id])).rows[0].v)
    + Number((await c.query("select coalesce(sum(price*0.75),0) v from assets where user_id=$1 and mode='own'", [u.id])).rows[0].v);
  const st = {
    companies: await one('select count(*)::int n from companies where user_id=$1'),
    staff: await one('select count(*)::int n from staff where user_id=$1'),
    branches: await one("select count(*)::int n from sites where user_id=$1 and kind='branch'"),
    factories: await one("select count(*)::int n from sites where user_id=$1 and kind='factory'"),
    peak: Number((await c.query('select coalesce(max(peak_profit),0) p from companies where user_id=$1', [u.id])).rows[0].p),
    priceHigh: await one('select count(*)::int n from companies where user_id=$1 and price_index >= 1.2 and last_profit >= 1500'),
    ads: await one('select count(*)::int n from companies where user_id=$1 and ad_spend > 0'),
    profitableAccruals: await one('select count(*)::int n from accruals where user_id=$1 and net > 0'),
    cash: Number(u.cash), net, trust: Number(u.trust), level: lvlOf(Number(u.xp)) + 1,
    comeback: false, ...extra
  };
  const got = [];
  for (const a of pending) {
    let ok = false;
    try { ok = a.test(st); } catch { ok = false; }
    if (!ok) continue;
    const ins = await c.query('insert into achievements(user_id,code,xp_awarded) values($1,$2,$3) on conflict do nothing returning code', [u.id, a.code, a.xp]);
    if (!ins.rowCount) continue;
    await bump(c, u, a.xp, 0);
    await addNews(c, u.id, 'achievement', 'celebrate', `إنجاز: ${a.name}`,
      `${a.desc}. خد ${a.xp} خبرة. مبروك، وعقبال اللي بعده.`);
    got.push({ code: a.code, name: a.name, xp: a.xp, desc: a.desc });
  }
  return got;
}

// ---------- Real-time accrual ----------
// Advances the player's world by the real time that passed since last_tick.
// Time comes only from the server clock; the client never sends a timestamp.
// The user row is locked by the caller's transaction, so the same window can
// never be credited twice, and last_tick only ever moves forward.
// The world moves whether or not the player does. Rivals grow on real elapsed
// time, capped at twelve hours per tick, so a week away does not hand them the
// world and an hour away does not hand them nothing. Nothing here decays, and no
// rival can ever take a company away from him.
const RIVAL_GROWTH = 0.006;      // per hour, compounding on value
async function advanceRivals(c) {
  const rows = (await c.query('select id,value,profit,level,updated_at from rivals')).rows;
  const now = Date.now();
  for (const r of rows) {
    const h = Math.min(12, Math.max(0, (now - new Date(r.updated_at).getTime()) / 3600000));
    if (h < 0.05) continue;
    const value = Number(r.value) * Math.pow(1 + RIVAL_GROWTH, h);
    const profit = Number(r.profit) * (1 + 0.35 * RIVAL_GROWTH * h);
    let level = Number(r.level);
    if (value > 120000 * level * level && level < 8) level += 1;
    await c.query('update rivals set value=$1,profit=$2,level=$3,updated_at=now() where id=$4',
      [round2(value), round2(profit), level, r.id]);
  }
}

// How strong a company is in its market: level, people and sites, not cash.
function companyPower(k, staffCount, branches, factories) {
  return Math.pow(Math.max(1, Number(k.level)), 1.15) * (1 + 0.03 * staffCount + 0.12 * branches + 0.06 * factories);
}
function rivalPowerOf(r) {
  return Math.pow(Number(r.value) / 60000, 0.5) * Math.pow(Math.max(1, Number(r.level)), 0.3) * (1 + 0.1 * Number(r.branches || 0));
}
// A market share turns into a revenue multiplier: 0.55 at the bottom of a
// sector, 1.0 at parity, 1.35 for a company that dominates it.
const shareMultiplier = share => 0.55 + 0.8 * share;

async function tick(c, uid) {
  const u = (await c.query('select * from users where id=$1 for update', [uid])).rows[0];
  if (!u) throw E(401, 'الحساب مش موجود');
  const now = Date.now();
  const lastMs = new Date(u.last_tick).getTime();
  let elapsed = now - lastMs;
  if (!Number.isFinite(elapsed) || elapsed < 0) elapsed = 0;   // clock moved back: no credit, no rewind
  if (elapsed < MIN_TICK_MS) {
    // Too soon to pay anything out, but a player who just founded a company
    // should still see the first auction waiting for him, not wait a minute.
    const cos = (await c.query('select id,name,sector,level from companies where user_id=$1', [uid])).rows;
    await ensureTender(c, u, cos);
    return { u, summary: null };
  }

  const capped = elapsed > MAX_OFFLINE_HOURS * 3600000;
  const useMs = Math.min(elapsed, MAX_OFFLINE_HOURS * 3600000);
  const hours = useMs / 3600000;
  const dist = distOf(u);
  const econ = await getEcon(c);
  const crisis = 1 - (1 - Number(econ.crisis_factor)) * CRISIS_SOFTEN;
  const inflation = Number(econ.inflation);
  const demand = avgMood(u.id, lastMs, lastMs + useMs);
  const companies = (await c.query('select * from companies where user_id=$1 order by id', [uid])).rows;
  const assets = (await c.query('select * from assets where user_id=$1', [uid])).rows;
  await advanceRivals(c);
  const rivalRowsNow = (await c.query('select sector,name,level,value,branches from rivals')).rows;
  const rivalPower = {}, rivalBest = {};
  for (const r of rivalRowsNow) {
    const p = rivalPowerOf(r);
    rivalPower[r.sector] = (rivalPower[r.sector] || 0) + p;
    if (!rivalBest[r.sector] || p > rivalBest[r.sector].power) rivalBest[r.sector] = { name: r.name, power: p };
  }
  const myBest = {};

  const cashBefore = Number(u.cash);
  let cash = cashBefore;
  let revenue = 0, costs = 0, investorPaid = 0, ownerPaid = 0, bonusPaid = 0, reserveAdded = 0, devAdded = 0;
  const assetVal = assets.filter(a => a.mode === 'own').reduce((s, a) => s + Number(a.price), 0)
    + companies.reduce((s, k) => s + Number(k.invested), 0);

  // Staff and sites for every company in one read each.
  const staffBy = {}, siteBy = {};
  for (const r of (await c.query('select company_id, role, count(*)::int n from staff where user_id=$1 group by 1,2', [uid])).rows) {
    (staffBy[r.company_id] ||= {})[r.role] = r.n;
  }
  for (const r of (await c.query('select company_id, kind, count(*)::int n from sites where user_id=$1 group by 1,2', [uid])).rows) {
    (siteBy[r.company_id] ||= {})[r.kind] = r.n;
  }
  const newsOut = [];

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
  }

  for (const k of companies) {
    const s = SECTORS[k.sector];
    const st = staffBy[k.id] || {};
    const n = role => st[role] || 0;
    const sites = siteBy[k.id] || {};
    const nBranch = sites.branch || 0, nFactory = sites.factory || 0;
    const price = Math.min(PRICE_MAX, Math.max(PRICE_MIN, Number(k.price_index) || 1));
    const elasticity = ELASTICITY[k.sector] ?? 1.1;
    const volume = Math.max(0.35, 1 + elasticity * (1 - price));   // dearer price, fewer buyers
    const bonusBoost = 1 + (dist.bonus / 100) * 0.5;               // paid bonuses buy productivity
    const branchBoost = 1 + 0.4 * Math.sqrt(nBranch);              // branches pay off less each time
    const salesBoost = 1 + 0.03 * n('sales');
    const managerBoost = 1 + 0.02 * n('manager');
    const adSpend = Math.max(0, Number(k.ad_spend) || 0);
    const adCap = s.rev * MAX_ADS;
    const adBoost = adSpend > 0 ? 1 + 0.30 * (1 - Math.exp(-adSpend / (s.rev * 2))) * (1 + 0.5 * n('marketing')) : 1;
    const expertise = k.expertise_until && new Date(k.expertise_until) > new Date() ? Number(k.expertise_boost) : 1;
    const dealBoost = Number(k.expansion_boost || 1) * (contractBoost[k.id] || 1) * expertise;
    let baseRev = s.rev * k.level;
    for (const role of ROLE_KEYS) baseRev += n(role) * s.rev * ROLES[role].flat;
    const staffCount = ROLE_KEYS.reduce((a, role) => a + n(role), 0);
    const myPower = companyPower(k, staffCount, nBranch, nFactory);
    if (!myBest[k.sector] || myPower > myBest[k.sector]) myBest[k.sector] = myPower;
    const rp = rivalPower[k.sector] || 0;
    const share = rp > 0 ? myPower / (myPower + rp) : 1;
    const marketMult = shareMultiplier(share);
    const units = baseRev * volume * demand * crisis * bonusBoost * branchBoost * salesBoost * managerBoost * adBoost * dealBoost * marketMult * hours;
    const rev = units * price;
    const cogsRate = Math.max(0.10, s.cogs - 0.025 * n('engineer') - Number(k.cogs_bonus || 0) + (contractCogs[k.id] || 0));
    const cogs = cogsRate * units;                                  // cost of goods follows volume, not price
    let salaries = 0;
    for (const role of ROLE_KEYS) salaries += n(role) * ROLES[role].salary;
    const fixed = (s.rent * k.level + salaries + nBranch * BRANCH_RENT + nFactory * FACTORY_UPKEEP
      + Math.min(adSpend, adCap)) * inflation * hours;
    revenue += rev; costs += fixed + cogs;
    let gross = rev - fixed - cogs;
    if (gross > 0) gross *= (1 - TAX);
    let reserve = Number(k.reserve), invested = Number(k.invested);
    if (gross > 0) {
      const investor = gross * Number(k.equity_sold) / 100;   // investors are paid first
      // A player who took a stake in this company is paid his share of that pool
      // here, out of real profit. Whatever is left of it belongs to the AI panel.
      if (investor > 0) {
        const backs = (await c.query("select id,shark_user_id,equity from investments where company_id=$1 and status='active'", [k.id])).rows;
        const soldEq = Number(k.equity_sold);
        for (const inv of backs) {
          const share = soldEq > 0 ? investor * Number(inv.equity) / soldEq : 0;
          if (share <= 0.5) continue;
          // the real profit is authoritative, and it can never claw back money the
          // shark has already been paid: it only sets what is still owed
          await c.query(`update investments set real_total=real_total+$1,
              credit=greatest(real_total+$1, paid_total) where id=$2`, [round2(share), inv.id]);
        }
      }
      const rest = gross - investor;
      const toOwner = rest * dist.owner / 100;
      const toBonus = rest * dist.bonus / 100;
      const toReserve = rest * dist.reserve / 100;
      const toDev = rest * dist.dev / 100;
      investorPaid += investor; ownerPaid += toOwner; bonusPaid += toBonus;
      reserveAdded += toReserve; devAdded += toDev;
      reserve += toReserve; invested += toDev;
      cash += toOwner - toBonus;           // bonus leaves the player, reserve/dev stay in the company
      await c.query('update companies set investor_paid=investor_paid+$1 where id=$2', [round2(investor), k.id]);
    } else {
      let loss = -gross;
      const fromReserve = Math.min(reserve, loss);
      reserve -= fromReserve; loss -= fromReserve;
      cash -= loss;
    }
    const perHour = gross / hours;
    const value = invested * 0.8 + Math.max(0, perHour) * 24;   // one day of profit, not 60
    const peak = Math.max(Number(k.peak_profit), perHour);
    const streak = perHour < 0 ? Number(k.loss_streak) + 1 : 0;
    if (perHour > Number(k.peak_profit) * 1.5 && perHour > 200 && hours >= 0.25) {
      newsOut.push(['record', 'celebrate', `${k.name} كسرت رقمها`,
        `أعلى ربح ساعة عندك بقى ${Math.round(perHour).toLocaleString('ar-EG')} جنيه. الشركة كبرت، والرقم ده مش صدفة.`]);
    } else if (streak === 3) {
      await moveTrust(c, u, TRUST.poor_management, `${k.name} خسرت 3 فترات ورا بعض`,
        'الإدارة الضعيفة بتتحسب عليك عند البنوك والمستثمرين، مش بس في الكاش.');
      newsOut.push(['loss', 'encourage', `${k.name} في خسارة 3 فترات`,
        'الخسارة بقالها 3 فترات. بص على السعر والتسويق: واحد منهم غالبًا غلط. مش عيب، بس محتاج قرار.']);
    }
    await c.query('update companies set reserve=$1,invested=$2,value=$3,last_profit=$4,peak_profit=$5,loss_streak=$6 where id=$7',
      [round2(reserve), round2(invested), round2(value), round2(perHour), round2(peak), streak, k.id]);
  }

  // Tenders whose clock ran out are decided here, on the server clock, so a
  // player who was away still gets his answer and nothing can be replayed.
  const closedT = (await c.query("select * from tenders where user_id=$1 and status='open' and closes_at <= now() for update", [uid])).rows;
  let tenderSpend = 0;
  for (const t of closedT) {
    const best = rivalBestBid(t, new Date(t.closes_at).getTime());
    const mine = Number(t.my_bid || 0);
    if (mine > 0 && mine >= best && cash >= mine) {
      tenderSpend += mine;
      await c.query(`insert into contracts(user_id,company_id,kind,from_name,terms,ends_at)
        values($1,$2,'sponsorship',$3,$4, now() + make_interval(hours => $5))`,
        [uid, t.company_id, t.from_name, JSON.stringify({ perHour: Number(t.per_hour), durationHours: Number(t.duration_hours), tender: t.id }), Number(t.duration_hours)]);
      await c.query("update tenders set status='won', winner=$1, settled_at=now() where id=$2", [u.display_name || 'أنت', t.id]);
      await bump(c, u, 80, 0.2);
      newsOut.push(['tender', 'celebrate', `كسبت مزاد ${t.title}`,
        `دفعت ${Math.round(mine).toLocaleString('ar-EG')} جنيه، والعقد بيدفع ${Math.round(Number(t.per_hour)).toLocaleString('ar-EG')} كل ساعة لمدة ${t.duration_hours} ساعة.`]);
    } else {
      const why = mine > 0 && mine >= best ? 'الرصيد مكانش كفاية وقت الإقفال' : `${t.rival_a} زايد عليك`;
      await c.query("update tenders set status='lost', winner=$1, settled_at=now() where id=$2", [t.rival_a, t.id]);
      newsOut.push(['tender', 'encourage', `${t.title} راح`, `${why}. المزاد اللي بعده جاي، ومفيش حاجة اتدفعت.`]);
    }
  }
  await ensureTender(c, u, companies);

  // Living, upkeep and rent, then loan interest on a negative balance.
  let out = LIVING * inflation * hours;
  for (const a of assets) {
    const cat = CATALOG[a.kind];
    out += (a.mode === 'rent' ? cat.rent : cat.upkeep) * inflation * hours;
  }
  costs += out;
  cash -= out;
  let interest = 0;
  if (cash < 0) {
    const rate = LOAN_RATE * (1.5 - Math.min(100, Math.max(0, Number(u.trust))) / 100);   // trust buys a cheaper loan
    interest = -cash * rate * hours;
    cash -= interest;
  }

  // Sponsorship is money in, every hour, for as long as the contract runs.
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

  // Stakes in generated ventures pay from the venture's own profit, and a dud pays
  // nothing. A venture can also go under, which takes the stake with it.
  let genDiv = 0;
  // A stake in a real member's company keeps paying on the shark's own clock at
  // that company's last known profit rate, so an investment is never dead just
  // because the member has not opened the game. The member's own tick later
  // replaces the estimate with the real figure; the payout is credit minus paid,
  // so the difference settles once and nothing is paid twice.
  const memInv = (await c.query(`select i.id,i.equity,i.paid_total,i.credit,i.est_total,i.real_total,i.venture_name,
      c.last_profit,c.peak_profit,c.level,c.sector from investments i join companies c on c.id=i.company_id
     where i.shark_user_id=$1 and i.status='active'`, [uid])).rows;
  for (const inv of memInv) {
    // a company that has never ticked has no last_profit yet, so the estimate
    // falls back to what its sector and level should earn, otherwise a member who
    // never opens the game would pay him nothing at all
    let rate = Number(inv.last_profit);
    if (!(rate > 0)) rate = Math.max(Number(inv.peak_profit) || 0, sectorRate(inv.sector, Number(inv.level) || 1));
    const est = Math.max(0, rate) * Number(inv.equity) / 100 * hours;
    if (est > 0.5) {
      await c.query(`update investments set est_total=est_total+$1,
          credit=case when real_total > 0 then greatest(real_total, paid_total)
                      else greatest(est_total+$1, paid_total) end
        where id=$2`, [round2(est), inv.id]);
      inv.credit = Number(inv.real_total) > 0
        ? Math.max(Number(inv.real_total), Number(inv.paid_total))
        : Math.max(Number(inv.est_total) + est, Number(inv.paid_total));
    }
    const due = Number(inv.credit) - Number(inv.paid_total);
    if (due > 0.5) {
      genDiv += due;
      await c.query('update investments set paid_total=paid_total+$1 where id=$2', [round2(due), inv.id]);
    }
  }
  const genInv = (await c.query(`select i.id,i.amount,i.equity,i.venture_name,v.last_profit,v.risk,v.status
      from investments i join ventures v on v.id=i.venture_id
     where i.shark_user_id=$1 and i.status='active' and i.company_id is null`, [uid])).rows;
  for (const inv of genInv) {
    if (inv.status !== 'open' && inv.status !== 'funded') continue;
    if (hours > 0.4 && Math.random() < Number(inv.risk) * 0.05 * hours) {
      await c.query("update ventures set status='gone' where id=(select venture_id from investments where id=$1)", [inv.id]);
      await c.query("update investments set status='lost' where id=$1", [inv.id]);
      newsOut.push(['shark_lost', 'encourage', `${inv.venture_name} قفلت`,
        `الشركة اللي حطيت فيها فلوس سابت السوق. خسرت ${Math.round(Number(inv.amount)).toLocaleString('ar-EG')} جنيه. ده بيحصل، والمهم إنك متحطش كل بيضك في سلة واحدة.`]);
      continue;
    }
    if (Number(inv.last_profit) > 0) {
      const pay = Number(inv.last_profit) * Number(inv.equity) / 100 * hours;
      if (pay > 0.5) {
        genDiv += pay;
        await c.query('update investments set paid_total=paid_total+$1 where id=$2', [round2(pay), inv.id]);
      }
    }
  }
  cash += genDiv;

  // Standing, and the news when it moves. One short line each, in his dialect,
  // saying what changed and who did it.
  const prevRanks = (u.market_prev && typeof u.market_prev === 'object') ? u.market_prev : {};
  const nextRanks = { ...prevRanks };
  for (const [sector, power] of Object.entries(myBest)) {
    const ahead = rivalRowsNow.filter(r => r.sector === sector && rivalPowerOf(r) > power)
      .sort((a, b) => rivalPowerOf(b) - rivalPowerOf(a));
    const rank = ahead.length + 1;
    const was = prevRanks[sector];
    if (was !== undefined && rank > Number(was)) {
      newsOut.push(['market_down', 'encourage', `${ahead[0] ? ahead[0].name : 'منافس'} سبقك في ${SECTORS[sector] ? SECTORS[sector].name : sector}`,
        `${ahead[0] ? ahead[0].name : 'المنافس'} كبر وعدّاك. نصيبك من السوق قلّ، فإيرادك قلّ من غير ما تعمل حاجة غلط. الطريقة الوحيدة ترجع: فرع أو موظفين أو مستوى أعلى.`]);
    } else if (was !== undefined && rank < Number(was)) {
      newsOut.push(['market_up', 'celebrate', `عدّيت ${ahead.length ? (ahead[ahead.length - 1] || {}).name || 'منافس' : 'الكل'} في ${SECTORS[sector] ? SECTORS[sector].name : sector}`,
        `مكانك بقى أحسن في السوق. نصيبك كبر، وإيرادك هيزيد على نفس الشغل.`]);
    }
    nextRanks[sector] = rank;
  }
  if (Object.keys(nextRanks).length) {
    await c.query('update users set market_prev=$1 where id=$2', [JSON.stringify(nextRanks), uid]);
  }

  // Experience: business scale. Trust: how reliably the business performs.
  const xpPerHour = assetVal / 2000 + 5 * companies.length + 2 * assets.length;
  const xpTotal = xpPerHour * hours + Number(u.xp_carry);
  const xpGain = Math.floor(xpTotal);
  const xpCarry = round2((xpTotal - xpGain) * 10000) / 10000;

  const netPerHour = (cash - cashBefore) / hours;
  let trustDelta = 0;
  if (cash < 0) trustDelta = -Math.min(10, 2 * hours);
  else if (netPerHour > 0) trustDelta = Math.min(3, 0.3 * hours);

  cash = round2(cash);
  const trust = Math.round(Math.max(0, Math.min(100, Number(u.trust) + trustDelta)) * 100) / 100;
  const xp = Number(u.xp) + xpGain;
  const toTs = new Date(capped ? now : lastMs + useMs);   // a capped absence drops the overflow

  await c.query('update users set cash=$1,xp=$2,xp_carry=$3,trust=$4,last_tick=$5 where id=$6',
    [cash, xp, xpCarry, trust, toTs, uid]);

  if (genDiv > 0.5) {
    await c.query(`insert into ledger(user_id,type,amount,balance_after,note)
      select id,'shark_dividend',$1,cash,'نصيبك من استثماراتك' from users where id=$2`, [round2(genDiv), uid]);
  }
  if (tenderSpend > 0) {
    // Paid once, and named once: the tick's own accrual stays a clean delta of
    // the company's day, and the auction payment is its own line in the ledger.
    await c.query('update users set cash=cash-$1 where id=$2', [round2(tenderSpend), uid]);
    cash = round2(cash - tenderSpend);
    await c.query('insert into ledger(user_id,type,amount,balance_after,note) values($1,$2,$3,$4,$5)',
      [uid, 'tender_win', -round2(tenderSpend), cash, 'مزاد توريد كسبته']);
  }

  const acc = (await c.query(
    `insert into accruals(user_id,from_ts,to_ts,seconds,hours,capped,revenue,costs,interest,net,
       investor_paid,owner_paid,bonus_paid,reserve_added,dev_added,xp_gain,trust_delta)
     values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning id`,
    [uid, new Date(lastMs), toTs, Math.round(useMs / 1000), Math.round(hours * 10000) / 10000, capped,
     round2(revenue), round2(costs), round2(interest), round2(cash + tenderSpend - cashBefore),
     round2(investorPaid), round2(ownerPaid), round2(bonusPaid), round2(reserveAdded), round2(devAdded),
     xpGain, Math.round(trustDelta * 100) / 100])).rows[0];

  const note = `${Math.round(hours * 60)} دقيقة`;
  if (Math.abs(cash - cashBefore) >= 1) {
    await c.query('insert into ledger(user_id,type,amount,balance_after,note) values($1,$2,$3,$4,$5)',
      [uid, 'accrual', round2(cash + tenderSpend - cashBefore), cash, note]);
  }
  if (interest >= 1) {
    await c.query('insert into ledger(user_id,type,amount,balance_after,note) values($1,$2,$3,$4,$5)',
      [uid, 'loan_interest', -round2(interest), cash, 'فايدة الرصيد السالب']);
  }

  for (const [kind, tone, title, body] of newsOut) await addNews(c, uid, kind, tone, title, body);
  if (hours >= 0.5 && cash < cashBefore && netPerHour < 0 && (await c.query('select 1 from news where user_id=$1 and kind=\'broke\' and created_at > now() - interval \'6 hours\'', [uid])).rowCount === 0) {
    await addNews(c, uid, 'broke', 'encourage', 'الرصيد بينزل',
      moodLine(uid, 'encourage') + ' بص على أكبر مصروف في شركاتك وابدأ بيه.');
  }

  Object.assign(u, { cash, xp, trust, xp_carry: xpCarry, last_tick: toTs });
  return { u, summary: { id: acc.id, seconds: Math.round(useMs / 1000), hours: Math.round(hours * 10000) / 10000,
    capped, revenue: round2(revenue), costs: round2(costs), interest: round2(interest),
    net: round2(cash - cashBefore), investorPaid: round2(investorPaid), ownerPaid: round2(ownerPaid),
    bonusPaid: round2(bonusPaid), reserveAdded: round2(reserveAdded), devAdded: round2(devAdded),
    xpGain, trustDelta: Math.round(trustDelta * 100) / 100, at: toTs } };
}

async function buildState(c, uid, summary, ctx = {}) {
  const u = (await c.query('select * from users where id=$1', [uid])).rows[0];
  const companies = (await c.query('select * from companies where user_id=$1 order by id', [uid])).rows;
  const assets = (await c.query('select * from assets where user_id=$1 order by id', [uid])).rows;
  const econ = (await c.query('select inflation,crisis_name,crisis_factor,crisis_until from economy where id=1')).rows[0];
  const ledger = (await c.query('select type,amount,balance_after,note,created_at from ledger where user_id=$1 order by id desc limit 30', [uid])).rows;
  const sess = (await c.query("select * from shark_sessions where user_id=$1 order by id desc limit 1", [uid])).rows[0] || null;
  const staffRows = (await c.query('select company_id, role, count(*)::int n from staff where user_id=$1 group by 1,2', [uid])).rows;
  const siteRows = (await c.query('select company_id, kind, count(*)::int n from sites where user_id=$1 group by 1,2', [uid])).rows;
  const newsRows = (await c.query('select id,kind,tone,title,body,read_at,created_at from news where user_id=$1 order by id desc limit 40', [uid])).rows;
  const achRows = (await c.query('select code,unlocked_at from achievements where user_id=$1', [uid])).rows;
  const propRows = (await c.query('select * from proposals where user_id=$1 order by id desc limit 20', [uid])).rows;
  const ctRows = (await c.query('select * from contracts where user_id=$1 order by id desc limit 20', [uid])).rows;
  // The open tender, with the rivals' best offer as it stands at this second.
  const tRow = (await c.query("select * from tenders where user_id=$1 and status='open' order by id desc limit 1", [uid])).rows[0];
  const tender = tRow ? {
    id: Number(tRow.id), title: tRow.title, from_name: tRow.from_name, body: tRow.body,
    per_hour: Number(tRow.per_hour), duration_hours: Number(tRow.duration_hours),
    min_bid: Number(tRow.min_bid), increment: Number(tRow.increment),
    rival_a: tRow.rival_a, rival_b: tRow.rival_b,
    best: rivalBestBid(tRow, Date.now()), my_bid: tRow.my_bid === null ? null : Number(tRow.my_bid),
    closes_at: tRow.closes_at,
    seconds_left: Math.max(0, Math.round((new Date(tRow.closes_at).getTime() - Date.now()) / 1000))
  } : null;
  const staffBy = {}, siteBy = {};
  staffRows.forEach(r => { (staffBy[r.company_id] ||= {})[r.role] = r.n; });
  siteRows.forEach(r => { (siteBy[r.company_id] ||= {})[r.kind] = r.n; });
  const companiesOut = companies.map(k => ({
    ...k,
    staff: staffBy[k.id] || {},
    sites: { branch: (siteBy[k.id] || {}).branch || 0, factory: (siteBy[k.id] || {}).factory || 0 }
  }));
  const xp = Number(u.xp), li = lvlOf(xp);
  const net = Number(u.cash)
    + companies.reduce((s, k) => s + Number(k.value) * (1 - Number(k.equity_sold) / 100), 0)
    + assets.filter(a => a.mode === 'own').reduce((s, a) => s + Number(a.price) * SELL_BACK, 0);
  const nextAt = u.last_shark ? new Date(new Date(u.last_shark).getTime() + SHARK_COOLDOWN_MS) : null;

  // The last accrual is shown once: only if the player has not acknowledged it.
  let lastVisit = null;
  const ack = Number(u.summary_ack);
  const worthShowing = v => v && (v.seconds >= 60 || v.capped);   // skip second-sized noise
  if (summary && summary.id > ack && worthShowing(summary)) lastVisit = summary;
  else if (summary && summary.id > ack) { /* tiny accrual: absorbed silently, kept in accruals */ }
  else {
    const prev = (await c.query('select * from accruals where user_id=$1 and id>$2 order by id desc limit 1', [uid, ack])).rows[0];
    if (prev && worthShowing(prev)) lastVisit = {
      id: Number(prev.id), seconds: prev.seconds, hours: Number(prev.hours), capped: prev.capped,
      revenue: Number(prev.revenue), costs: Number(prev.costs), interest: Number(prev.interest),
      net: Number(prev.net), investorPaid: Number(prev.investor_paid), ownerPaid: Number(prev.owner_paid),
      bonusPaid: Number(prev.bonus_paid), reserveAdded: Number(prev.reserve_added), devAdded: Number(prev.dev_added),
      xpGain: prev.xp_gain, trustDelta: Number(prev.trust_delta), at: prev.to_ts
    };
  }

  // The market board: for every sector he is in, his share against the rivals,
  // ranked, with how much each rival has grown since he last opened the panel so
  // a falling income can be read in one line instead of worked out.
  const marketBoard = [];
  const rivalRows = (await c.query('select id,sector,name,level,value,branches from rivals order by sector')).rows;
  const seen = (u.market_seen && typeof u.market_seen === 'object') ? u.market_seen : {};
  const bySector = rivalRows.reduce((a, r) => { (a[r.sector] ||= []).push(r); return a; }, {});
  for (const [sector, list] of Object.entries(bySector)) {
    const mine = companiesOut.filter(k => k.sector === sector);
    if (!mine.length) continue;             // only the markets he actually competes in
    const staffOf = k => Object.values(k.staff || {}).reduce((a, b) => a + Number(b), 0);
    const rows = mine.map(k => ({ you: true, name: k.name, id: k.id,
      power: companyPower(k, staffOf(k), (k.sites || {}).branch || 0, (k.sites || {}).factory || 0) }))
      .concat(list.map(r => {
        const before = Number(seen[r.id]);
        return { you: false, name: r.name, power: rivalPowerOf(r), value: Number(r.value),
          grew: before > 0 ? Math.round((Number(r.value) / before - 1) * 1000) / 10 : null };
      }));
    const total = rows.reduce((a, r) => a + r.power, 0) || 1;
    rows.forEach(r => { r.share = Math.round(r.power / total * 1000) / 10; });
    rows.sort((a, b) => b.power - a.power);
    rows.forEach((r, i) => { r.rank = i + 1; });
    const best = rows.find(r => r.you);
    const risers = rows.filter(r => !r.you && r.grew > 0).sort((a, b) => b.grew - a.grew);
    let summary = null;
    if (best) {
      summary = best.rank === 1
        ? `إنت رقم واحد في ${SECTORS[sector] ? SECTORS[sector].name : sector} بنصيب ${best.share}%.`
        : `${rows[0].name} قدّامك بنصيب ${rows[0].share}% مقابل ${best.share}%، وفات عليه ${risers[0] ? risers[0].name + ' كبر ' + risers[0].grew + '%' : 'مفيش حد كبر'} من آخر مرة شفت.`;
    }
    marketBoard.push({ sector, name: SECTORS[sector] ? SECTORS[sector].name : sector, rows,
      rank: best ? best.rank : null, of: rows.length, share: best ? best.share : 0, summary });
  }

  const sectors = {};
  for (const [k, s] of Object.entries(SECTORS)) {
    sectors[k] = { name: s.name, setup: s.setup, rev: s.rev, rent: s.rent, cogs: s.cogs, elastic: ELASTICITY[k] ?? 1.1 };
  }

  const mood = !companies.length ? 'fresh' : Number(u.cash) < 0 ? 'broke'
    : (summary && summary.net > 0 && summary.hours >= 0.25) ? 'celebrate'
    : (summary && summary.net < 0) || companies.some(k => Number(k.last_profit) < 0) ? 'encourage' : 'calm';
  const unlockedSet = new Set(achRows.map(r => r.code));

  return {
    user: { username: u.username, name: u.display_name, cash: Number(u.cash), xp, trust: Number(u.trust), mode: u.mode || '2d',
      level: li + 1, levelName: LEVELS[li][1], levelFrom: LEVELS[li][0], levelTo: LEVELS[li + 1] ? LEVELS[li + 1][0] : null },
    net, companies: companiesOut, assets, econ, ledger,
    news: newsRows.map(r => ({ id: Number(r.id), kind: r.kind, tone: r.tone, title: r.title, body: r.body,
      read: !!r.read_at, at: r.created_at })),
    tender,
    unread: newsRows.filter(r => !r.read_at).length,
    achievements: ACHIEVEMENTS.map(a => ({ code: a.code, name: a.name, desc: a.desc, xp: a.xp,
      unlocked: unlockedSet.has(a.code), at: (achRows.find(r => r.code === a.code) || {}).unlocked_at || null })),
    proposals: propRows.map(p => ({ id: Number(p.id), kind: p.kind, kindName: (PROPOSALS[p.kind] || {}).name,
      from: p.from_name, title: p.title, body: p.body, terms: p.terms, status: p.status, negotiated: p.negotiated,
      expiresAt: p.expires_at, companyId: p.company_id, decidedAt: p.decided_at })),
    contracts: ctRows.map(x => ({ id: Number(x.id), kind: x.kind, kindName: (PROPOSALS[x.kind] || {}).name,
      from: x.from_name, terms: x.terms, status: x.status, endsAt: x.ends_at, paid: Number(x.paid), breaches: x.breaches })),
    openProposals: propRows.filter(p => p.status === 'open').length,
    askTypes: ASK_TYPES,
    roles: ROLES, staffCap: MAX_STAFF_PER_LEVEL, priceMin: PRICE_MIN, priceMax: PRICE_MAX,
    branchRent: BRANCH_RENT, factoryUpkeep: FACTORY_UPKEEP, branchSetup: BRANCH_SETUP, factorySetup: FACTORY_SETUP, maxAds: MAX_ADS,
    mood: { key: mood, line: moodLine(u.id, mood) },
    catalog: CATALOG, sectors, maxCompanies: (li + 1) * 2,
    dist: distOf(u),
    rates: { wage: WAGE, living: LIVING, tax: TAX, hire: HIRE_COST, upgradeMult: UPGRADE_MULT,
      loanRate: LOAN_RATE, maxOfflineHours: MAX_OFFLINE_HOURS, sharkCooldownHours: SHARK_COOLDOWN_MS / 3600000 },
    lastVisit,
    market: marketBoard,
    admin: !!ctx.admin,
    actingAs: ctx.actingAs || null,
    shark: { canEnter: !nextAt || nextAt <= new Date(), nextAt, session: sess },
    now: new Date()
  };
}

// ---------- App ----------
const app = express();
app.set('trust proxy', 1);
app.use(helmet({
  // The 3D city loads glTF models whose textures are embedded: the loader turns
  // them into blob: URLs, which the default policy blocks. Nothing else widens.
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      'img-src': ["'self'", 'data:', 'blob:'],
      'connect-src': ["'self'", 'blob:'],
      'media-src': ["'self'", 'blob:']
    }
  }
}));
app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());
// The profile has its own address. On that host the root is the page he shares,
// so "/" goes straight to the profile; every other host keeps the company root
// exactly as it was. Nothing else about the request is touched.
const PROFILE_HOSTS = new Set(['hassan.int.yt']);
app.use((req, res, next) => {
  if (!PROFILE_HOSTS.has(String(req.hostname || '').toLowerCase())) return next();
  if (req.path === '/' && (req.method === 'GET' || req.method === 'HEAD')) {
    return res.redirect(302, '/profile/');
  }
  next();
});

app.use(express.static(path.join(__dirname, 'public')));
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });

const setCookie = (res, u) => res.cookie('token', jwt.sign({ id: u.id, tv: u.tv }, SECRET, { expiresIn: '30d' }),
  { httpOnly: true, sameSite: 'lax', secure: PROD, maxAge: 30 * 864e5 });

async function auth(req, res, next) {
  try {
    const p = jwt.verify(req.cookies.token || '', SECRET);
    const r = await pool.query('select id,tv,is_admin from users where id=$1', [p.id]);
    const row = r.rows[0];
    if (!row || row.tv !== p.tv) throw 0;
    // the token carries no privilege: admin is read from the row on every request,
    // so revoking it in the database takes effect immediately
    req.realUid = p.id;
    req.admin = !!row.is_admin;
    req.uid = p.id;
    req.actingAs = null;
    if (req.admin) {
      const as = Number(req.cookies.as_user || 0);
      if (as && as !== p.id) {
        const t = (await pool.query('select id,username from users where id=$1', [as])).rows[0];
        if (t) { req.uid = as; req.actingAs = { id: t.id, username: t.username }; }
      }
    }
    next();
  } catch { res.status(401).json({ error: 'سجّل دخول الأول' }); }
}
const adminOnly = (req, res, next) => (req.admin ? next() : res.status(403).json({ error: 'مش مسموح' }));
async function isComeback(c, uid, summary) {
  if (!summary || summary.net <= 0) return false;
  const prev = (await c.query('select net from accruals where user_id=$1 and id<$2 order by id desc limit 3', [uid, summary.id])).rows;
  return prev.length === 3 && prev.every(r => Number(r.net) < 0);
}

// Wraps a game action: one DB transaction, user row locked (no double spend),
// real-time accrual applied once, idempotency key for the mutation itself.
const act = fn => async (req, res, next) => {
  try {
    const out = await tx(async c => {
      const { u, summary } = await tick(c, req.uid);
      const key = req.get('Idempotency-Key');
      if (key) {
        const r = await c.query('insert into idem(user_id,key) values($1,$2) on conflict do nothing returning key', [u.id, key.slice(0, 64)]);
        if (!r.rowCount) throw E(409, 'الطلب ده اتنفذ قبل كده');
      }
      const msg = await fn(c, u, req.body || {}, req);
      const unlocked = await checkAchievements(c, u, { comeback: await isComeback(c, u.id, summary) });
      return { msg, state: await buildState(c, u.id, summary, { actingAs: req.actingAs || null, admin: !!req.admin }), unlocked };
    });
    res.json(out);
  } catch (e) { next(e); }
};

app.post('/api/register', authLimiter, async (req, res, next) => {
  try {
    const { username, email, password, confirm } = req.body || {};
    if (!/^[\w\u0600-\u06FF]{3,20}$/.test(username || '')) throw E(400, 'اسم المستخدم 3-20 حرف');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || '')) throw E(400, 'البريد غير صحيح');
    if (typeof password !== 'string' || password.length < 8) throw E(400, 'كلمة المرور 8 حروف على الأقل');
    if (password !== confirm) throw E(400, 'كلمتا المرور غير متطابقتين');
    const hash = await bcrypt.hash(password, 12);
    const r = await pool.query('insert into users(username,email,password_hash,display_name) values($1,lower($2),$3,$1) returning id,tv', [username, email, hash]);
    setCookie(res, r.rows[0]); res.json({ ok: true });
  } catch (e) { if (e.code === '23505') e = E(409, 'اسم المستخدم أو البريد مستخدم قبل كده'); next(e); }
});
app.post('/api/login', authLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    const r = await pool.query('select id,tv,password_hash from users where email=lower($1)', [String(email || '')]);
    const u = r.rows[0];
    if (!u || !(await bcrypt.compare(String(password || ''), u.password_hash))) throw E(401, 'البريد أو كلمة المرور غلط');
    setCookie(res, u); res.json({ ok: true });
  } catch (e) { next(e); }
});
app.post('/api/logout', (req, res) => { res.clearCookie('token'); res.json({ ok: true }); });
app.post('/api/password', auth, authLimiter, async (req, res, next) => {
  try {
    const { old, next: np } = req.body || {};
    if (typeof np !== 'string' || np.length < 8) throw E(400, 'كلمة المرور الجديدة 8 حروف على الأقل');
    const u = (await pool.query('select password_hash from users where id=$1', [req.uid])).rows[0];
    if (!(await bcrypt.compare(String(old || ''), u.password_hash))) throw E(401, 'كلمة المرور القديمة غلط');
    const r = await pool.query('update users set password_hash=$1,tv=tv+1 where id=$2 returning id,tv', [await bcrypt.hash(np, 12), req.uid]);
    setCookie(res, r.rows[0]); res.json({ ok: true });
  } catch (e) { next(e); }
});

app.get('/api/state', auth, act(async () => ''));

// He opened the market panel: remember where the rivals stood, so the next visit
// can say which one grew and by how much.
app.post('/api/market/seen', auth, async (req, res, next) => {
  try {
    const rows = (await pool.query('select id,value from rivals')).rows;
    const map = {};
    rows.forEach(r => { map[r.id] = Number(r.value); });
    await pool.query('update users set market_seen=$1 where id=$2', [JSON.stringify(map), req.uid]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Acknowledge the since-last-visit summary so it is shown once.
app.post('/api/visit/ack', auth, act(async (c, u, b) => {
  const id = Number(b && b.id);
  if (!Number.isFinite(id) || id <= 0) throw E(400, 'ملخص غير صحيح');
  await c.query('update users set summary_ack=greatest(summary_ack,$1) where id=$2', [Math.floor(id), u.id]);
  return '';
}));

// Profit distribution: four shares, always exactly 100.
app.post('/api/distribution', auth, act(async (c, u, b) => {
  const owner = num(b && b.owner, 0, 100), bonus = num(b && b.bonus, 0, 100),
    reserve = num(b && b.reserve, 0, 100), dev = num(b && b.dev, 0, 100);
  if ([owner, bonus, reserve, dev].some(v => v === null || !Number.isInteger(v))) throw E(400, 'النسب لازم تكون أعداد صحيحة من 0 لـ100');
  if (owner + bonus + reserve + dev !== 100) throw E(400, `مجموع النسب لازم 100% بالظبط. إنت جمعت ${owner + bonus + reserve + dev}%`);
  await c.query('update users set dist_owner=$1,dist_bonus=$2,dist_reserve=$3,dist_dev=$4 where id=$5',
    [owner, bonus, reserve, dev, u.id]);
  u.dist_owner = owner; u.dist_bonus = bonus; u.dist_reserve = reserve; u.dist_dev = dev;
  return 'اتحفظ توزيع الأرباح';
}));

app.post('/api/company', auth, act(async (c, u, b) => {
  const s = SECTORS[b.sector]; const name = String(b.name || '').trim().slice(0, 40);
  if (!s) throw E(400, 'مجال غير صحيح'); if (name.length < 2) throw E(400, 'اكتب اسم الشركة');
  const setup = s.setup;
  const n = (await c.query('select count(*)::int n from companies where user_id=$1', [u.id])).rows[0].n;
  if (n >= (lvlOf(Number(u.xp)) + 1) * 2) throw E(403, 'وصلت للحد الأقصى للشركات في مستواك');
  if (Number(u.cash) < setup) throw E(402, 'الرصيد مش كفاية');
  await money(c, u, -setup, 'company_setup', name);
  const isFirst = Number((await c.query('select count(*)::int n from companies where user_id=$1', [u.id])).rows[0].n) === 0;
  await c.query('insert into companies(user_id,name,sector,invested,value) values($1,$2,$3,$4,$5)', [u.id, name, b.sector, setup, setup * 0.8]);
  await bump(c, u, isFirst ? 150 : 200, 0.5);
  return 'اتأسست الشركة. السوق بيمشي بالوقت الحقيقي، خلي بالك من المصاريف.';
}));
const myCompany = async (c, u, id) => {
  const k = (await c.query('select * from companies where id=$1 and user_id=$2 for update', [Number(id), u.id])).rows[0];
  if (!k) throw E(404, 'الشركة مش موجودة'); return k;
};
app.post('/api/company/:id/hire', auth, act(async (c, u, b, req) => {
  const k = await myCompany(c, u, req.params.id);
  if (k.employees >= 3 * k.level) throw E(403, 'وصلت للحد الأقصى للموظفين، طوّر الشركة');
  const cost = HIRE_COST;
  if (Number(u.cash) < cost) throw E(402, 'الرصيد مش كفاية');
  await money(c, u, -cost, 'hire', k.name);
  await c.query('update companies set employees=employees+1,invested=invested+$1 where id=$2', [cost, k.id]);
  await bump(c, u, 20, 0); return 'تم التعيين';
}));
app.post('/api/company/:id/upgrade', auth, act(async (c, u, b, req) => {
  const k = await myCompany(c, u, req.params.id);
  if (k.level >= 5) throw E(403, 'أعلى مستوى للشركة');
  const cost = Math.round(SECTORS[k.sector].setup * k.level * UPGRADE_MULT);
  if (Number(u.cash) < cost) throw E(402, 'الرصيد مش كفاية');
  await money(c, u, -cost, 'upgrade', k.name);
  await c.query('update companies set level=level+1,invested=invested+$1 where id=$2', [cost, k.id]);
  await bump(c, u, 100 * k.level, 0.3); return 'تم تطوير الشركة';
}));
app.post('/api/company/:id/sell', auth, act(async (c, u, b, req) => {
  const k = await myCompany(c, u, req.params.id);
  const price = Math.round(Number(k.value) * 0.7 * (1 - Number(k.equity_sold) / 100) + Number(k.reserve));
  const win = Number(k.value) > Number(k.invested);
  await money(c, u, price, 'company_sale', k.name);
  await c.query('delete from companies where id=$1', [k.id]);
  await bump(c, u, win ? 200 : 20, win ? 1 : -1); return `اتباعت بـ ${price}`;
}));

app.post('/api/asset/buy', auth, act(async (c, u, b) => {
  const cat = CATALOG[b.kind]; if (!cat) throw E(400, 'نوع غير صحيح');
  if (Number(u.cash) < cat.price) throw E(402, 'الرصيد مش كفاية');
  await money(c, u, -cat.price, 'asset_buy', cat.name);
  await c.query("insert into assets(user_id,kind,mode,price) values($1,$2,'own',$3)", [u.id, b.kind, cat.price]);
  await bump(c, u, Math.round(cat.price / 20000), 0); return `اشتريت ${cat.name}`;
}));
app.post('/api/asset/rent-villa', auth, act(async (c, u) => {
  const r = await c.query("select 1 from assets where user_id=$1 and kind='villa' and mode='rent'", [u.id]);
  if (r.rowCount) throw E(409, 'إنت مأجّر فيلا بالفعل');
  await c.query("insert into assets(user_id,kind,mode,price) values($1,'villa','rent',0)", [u.id]);
  return 'استأجرت الفيلا، الإيجار بيتخصم بالساعة';
}));
app.post('/api/asset/:id/sell', auth, act(async (c, u, b, req) => {
  const a = (await c.query('select * from assets where id=$1 and user_id=$2 for update', [Number(req.params.id), u.id])).rows[0];
  if (!a) throw E(404, 'مش موجود');
  await c.query('delete from assets where id=$1', [a.id]);
  if (a.mode === 'own') { await money(c, u, Math.round(Number(a.price) * SELL_BACK), 'asset_sale', CATALOG[a.kind].name); return 'اتباع'; }
  return 'اتلغى الإيجار';
}));

// ---------- Shark Tank ----------
const ASK_TYPES = {
  cash:        { name: 'تمويل كاش',        cash: 1,    eq: 1,    note: 'فلوس على طول مقابل حصة.' },
  partnership: { name: 'شراكة',            cash: 1,    eq: 0.8,  note: 'شريك بيشتغل معاك، وحصته أقل من فلوسه.' },
  expertise:   { name: 'خبرة إدارة',       cash: 0.5,  eq: 0.85, note: 'فلوس أقل، بس إدارة بتشتغل معاك 48 ساعة.' },
  expansion:   { name: 'توسع',             cash: 0.6,  eq: 0.8,  note: 'فلوس أقل، وقنوات توسع بترفع إيرادك دايم.' },
  connections: { name: 'علاقات تجارية',    cash: 0.5,  eq: 0.7,  note: 'فلوس أقل، وموردين بيقللوا تكلفتك دايم.' }
};

function sharkOffers(u, k, ask, eq, askType, quality) {
  const fair = Math.max(0, Number(k.value) + 24 * Math.max(0, Number(k.last_profit)));
  const V = ask / (eq / 100), r = fair > 0 ? V / fair : Infinity;
  const trust = Number(u.trust), offers = [];
  const at = ASK_TYPES[askType] || ASK_TYPES.cash;
  const answerBoost = 0.85 + 0.3 * quality;          // how well he handled the questions
  for (const sh of SHARKS) {
    const focus = sh.focus.includes(k.sector);
    const L = (0.55 + trust / 100 * 0.5) * (focus ? 1 : 0.75) * sh.greed * answerBoost * (0.9 + Math.random() * 0.2);
    let o = { id: sh.id, name: sh.name, title: sh.title, askType };
    if (fair < 10000 || Number(k.last_profit) <= 0) {
      o = { ...o, decision: 'out', line: 'أنا خارج. الشركة لسه مش بتكسب.' };
    } else if (r <= L) {
      o = { ...o, decision: 'accept', amount: Math.round(ask * at.cash), equity: Math.round(eq * at.eq * 10) / 10, line: `تمام يا باشا، ${Math.round(ask * at.cash)} جنيه مقابل ${Math.round(eq * at.eq * 10) / 10}%. أنا معاك.` };
    } else {
      const eq2 = Math.round(ask * at.cash / (L * fair) * 1000) / 10;   // a counter asks for more equity, never less
      if (eq2 <= 45 && Number(k.equity_sold) + eq2 <= 70) o = { ...o, decision: 'counter', amount: Math.round(ask * at.cash), equity: eq2, line: `الرقم كبير شوية. هديك ${Math.round(ask * at.cash)} بس مقابل ${eq2}%.` };
      else o = { ...o, decision: 'out', line: 'التقييم اللي طالبه عالي أوي. أنا خارج.' };
    }
    offers.push(o);
  }
  return offers;
}

app.post('/api/shark/pitch', auth, act(async (c, u, b) => {
  if (u.last_shark && Date.now() - new Date(u.last_shark) < SHARK_COOLDOWN_MS) {
    const left = Math.ceil((SHARK_COOLDOWN_MS - (Date.now() - new Date(u.last_shark))) / 3600000);
    throw E(403, `شارك تانك مقفول، باقي حوالي ${left} ساعة`);
  }
  const k = await myCompany(c, u, b.company_id);
  const ask = num(b.ask, 1000, 1e10), eq = num(b.equity, 1, 49);
  if (ask === null || eq === null) throw E(400, 'المبلغ أو النسبة غير صحيحة (النسبة من 1 إلى 49)');
  if (Number(k.equity_sold) + eq > 70) throw E(403, 'مينفعش تبيع أكتر من 70% من الشركة');
  const askType = ASK_TYPES[b.ask_type] ? b.ask_type : 'cash';
  // Three questions from the panel, picked deterministically for this player.
  const pick = mulberry32((u.id * 104729 + Math.floor(Date.now() / 60000)) >>> 0);
  const pool = SHARK_QUESTIONS.slice();
  const questions = [];
  while (questions.length < 3 && pool.length) questions.push(pool.splice(Math.floor(pick() * pool.length), 1)[0]);
  await c.query('update users set last_shark=now() where id=$1', [u.id]);
  const ins = await c.query(`insert into shark_sessions(user_id,company_id,pitch,offers,status,stage,questions,ask_type)
    values($1,$2,$3,'[]','open','questions',$4,$5) returning id`,
    [u.id, k.id, JSON.stringify({ ask, equity: eq, message: String(b.message || '').slice(0, 500), ask_type: askType }),
      JSON.stringify(questions.map(q => ({ q: q.q, opts: q.opts.map(o => o.t) }))), askType]);
  // the pitch also lands in the investor deal flow, tagged as a real member
  const openMember = (await c.query("select 1 from ventures where kind='member' and company_id=$1 and status='open'", [k.id])).rowCount;
  if (!openMember && await isRealPlayer(c, u.id)) {
    const rival = Math.random() < 0.7 ? SHARKS[Math.floor(Math.random() * SHARKS.length)] : null;
    const rivalEq = rival ? Math.max(1, Math.round(eq * (0.8 + Math.random() * 0.35) * 10) / 10) : null;
    await c.query(`insert into ventures(kind,user_id,company_id,founder,name,sector,value,last_profit,ask_amount,equity_offered,profile,story,risk,rival_name,rival_equity)
      values('member',$1,$2,$3,$4,$5,$6,$7,$8,$9,'member',$10,0.3,$11,$12)`,
      [u.id, k.id, u.display_name || u.username, k.name, k.sector, Number(k.value), Number(k.last_profit), ask, eq,
        `صاحب شركة حقيقية بيدور على شريك: طالب ${Math.round(ask).toLocaleString('ar-EG')} مقابل ${eq}%.`,
        rival ? rival.name : null, rivalEq]);
  }
  return `دخلت الأوضة. المستثمرين عندهم ${questions.length} أسئلة قبل ما يحطوا فلوس. جاوب بصراحة، الإجابات بتتحسب. (جلسة ${ins.rows[0].id})`;
}));

app.post('/api/shark/answer', auth, act(async (c, u, b) => {
  const sess = (await c.query('select * from shark_sessions where id=$1 and user_id=$2 for update', [Number(b.session_id), u.id])).rows[0];
  if (!sess) throw E(404, 'الجلسة مش موجودة');
  if (sess.stage !== 'questions') throw E(409, 'الأسئلة دي اتجاوبت خلاص');
  const qs = sess.questions || [];
  const answers = Array.isArray(b.answers) ? b.answers.map(Number) : [];
  if (answers.length !== qs.length || answers.some((a, i) => !(a >= 0 && a < qs[i].opts.length))) throw E(400, 'لازم تجاوب على كل الأسئلة');
  const replies = [];
  let total = 0;
  qs.forEach((q, i) => {
    const chosen = SHARK_QUESTIONS.find(x => x.q === q.q);
    const opt = chosen ? chosen.opts[answers[i]] : null;
    total += opt ? opt.q : 0.5;
    if (opt) replies.push(opt.reply);
  });
  const quality = Math.round((total / qs.length) * 1000) / 1000;
  const pitch = sess.pitch || {};
  const k = (await c.query('select * from companies where id=$1 and user_id=$2', [sess.company_id, u.id])).rows[0];
  if (!k) throw E(404, 'الشركة اتباعت');
  const offers = sharkOffers(u, k, Number(pitch.ask), Number(pitch.equity), sess.ask_type || 'cash', quality);
  const won = offers.some(o => o.decision !== 'out');
  const tips = won ? null : [
    quality < 0.6 ? 'إجاباتك في الأسئلة كانت ضعيفة. المستثمر بيسمع الكلام قبل الأرقام.' : 'الإجابات كانت كويسة، بس الأرقام لسه مش مقنعة.',
    Number(k.last_profit) <= 0 ? 'خلّي الشركة تكسب الأول قبل ما تدخل شارك تانك.' : 'قلّل النسبة اللي بتطلبها أو اطلب مبلغ أقل.',
    'الثقة بتفرق: كل ما تلتزم أكتر، العروض تبقى أحسن.'
  ];
  await c.query("update shark_sessions set stage='offers',offers=$1,answers=$2,quality=$3,status=$4,tips=$5 where id=$6",
    [JSON.stringify(offers), JSON.stringify(answers), quality, won ? 'open' : 'lost', tips && JSON.stringify(tips), sess.id]);
  if (!won) { await bump(c, u, 30, -0.5); return `مفيش عروض المرة دي. ${replies.join(' ')} شوف النصايح.`; }
  return `فيه عروض. ${replies.join(' ')} اختار واحد قبل ما تخرج.`;
}));

app.post('/api/shark/accept', auth, act(async (c, u, b) => {
  const s = (await c.query('select * from shark_sessions where id=$1 and user_id=$2 for update', [Number(b.session_id), u.id])).rows[0];
  if (!s || s.status !== 'open') throw E(404, 'العرض مش متاح');
  const o = s.offers[Number(b.index)];
  if (!o || o.decision === 'out') throw E(400, 'عرض غير صحيح');
  const k = (await c.query('select * from companies where id=$1 and user_id=$2 for update', [s.company_id, u.id])).rows[0];
  if (!k) throw E(404, 'الشركة اتباعت');
  if (Number(k.equity_sold) + o.equity > 70) throw E(403, 'نسبة الملكية المتاحة مش كفاية');
  await c.query('update companies set equity_sold=equity_sold+$1 where id=$2', [o.equity, k.id]);
  const at = s.ask_type || 'cash';
  if (at === 'expertise') await c.query("update companies set expertise_boost=1.15, expertise_until=now() + interval '48 hours' where id=$1", [k.id]);
  if (at === 'expansion') await c.query('update companies set expansion_boost=expansion_boost*1.10 where id=$1', [k.id]);
  if (at === 'connections') await c.query('update companies set cogs_bonus=cogs_bonus+0.015 where id=$1', [k.id]);
  await c.query("update shark_sessions set status='accepted' where id=$1", [s.id]);
  await money(c, u, o.amount, 'shark_funding', `${o.name} - ${o.equity}% من ${k.name}`);
  await bump(c, u, 250, 0);
  await moveTrust(c, u, TRUST.shark_deal, `صفقة شارك تانك مع ${o.name}`,
    `وقّعت مع ${o.name} قدام كل المستثمرين. ده مش فلوس بس: السوق شافك، والثقة زادت ${TRUST.shark_deal} نقطة.`, 'celebrate');
  return 'مبروك، الصفقة اتمت والمبلغ دخل رصيدك. المستثمر بقى ليه نصيب في أرباح الشركة.';
}));

// ---------- Shark side: the player as investor ----------
// Deal flow is generated founders, one of each of four profiles, so there is
// always a choice between a safe earner, a fast grower, an obvious dud and one
// that wants exactly what this player can bring. A real member's own pitch also
// lands here, tagged, and taking that deal is the human case: the member is told.
const FOUNDER_NAMES = ['كريم عبد الله', 'منى شعبان', 'طارق العشري', 'هدى لطفي', 'سامح جابر',
  'ياسمين فؤاد', 'أمير رشدي', 'نورا حلمي', 'شادي منير', 'رانيا القاضي'];
const VENTURE_NAMES = ['حلويات أم منى', 'نور للبرمجة', 'خط توزيع سريع', 'مخبز الحي', 'ورشة الحديد',
  'بيت الطبيخ', 'أبلكيشن الترند', 'أقمشة النخبة', 'مواصلات سمارت', 'مصنع العلب'];
const VENTURE_PROFILES = {
  safe: { risk: 0.08, profit: [0.03, 0.06], story: 'شغال من ٦ سنين، بيكسب كل شهر بس مش طاير.', value: [90000, 260000] },
  grower: { risk: 0.55, profit: [-0.02, 0.10], story: 'نمو سريع جدًا. ممكن يبقى حاجة كبيرة، وممكن يقفل السنه الجاية.', value: [140000, 420000] },
  bad: { risk: 0.85, profit: [-0.12, -0.03], story: 'بيخسر من ٨ شهور. صاحبه مصدق إن اللي جاي أحسن.', value: [40000, 120000] },
  fit: { risk: 0.25, profit: [0.01, 0.05], story: 'محتاج بالظبط اللي إنت بتعرفه: تمويل وإدارة وتوزيع.', value: [80000, 200000] }
};

async function ensureDealFlow(c) {
  await c.query("update ventures set status='gone' where status='open' and closes_at < now() and kind='generated'");
  const open = (await c.query("select profile from ventures where status='open' and kind='generated' and closes_at > now()")).rows.map(r => r.profile);
  const have = new Set(open);
  for (const [profile, spec] of Object.entries(VENTURE_PROFILES)) {
    if (have.has(profile)) continue;
    const r = mulberry32((Date.now() ^ (profile.charCodeAt(0) * 7919)) >>> 0);
    const pick = arr => arr[Math.floor(r() * arr.length)];
    const sector = pick(Object.keys(SECTORS));
    const value = Math.round((spec.value[0] + r() * (spec.value[1] - spec.value[0])) / 1000) * 1000;
    const profit = Math.round(value * (spec.profit[0] + r() * (spec.profit[1] - spec.profit[0])) / 24);
    const equity = Math.round((8 + r() * 17) * 10) / 10;
    const ask = Math.round(value * (0.08 + r() * 0.22) / 1000) * 1000;
    // the panel does not sit still: on most deals one of them is ready to take
    // less equity for the same money, and beating that is the game
    const rival = r() < 0.7 ? SHARKS[Math.floor(r() * SHARKS.length)] : null;
    const rivalEq = rival ? Math.max(1, Math.round(equity * (0.8 + r() * 0.35) * 10) / 10) : null;
    await c.query(`insert into ventures(kind,founder,name,sector,value,last_profit,ask_amount,equity_offered,profile,story,risk,rival_name,rival_equity)
      values('generated',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [pick(FOUNDER_NAMES), pick(VENTURE_NAMES), sector, value, profit, Math.max(5000, ask), equity, profile, spec.story, spec.risk,
       rival ? rival.name : null, rivalEq]);
  }
}

// What a company of this sector and level should earn an hour before it has ever
// reported a profit of its own. Used only for the estimate side of a settlement.
function sectorRate(sector, level) {
  const s = SECTORS[sector] || SECTORS.retail;
  return Math.max(0, (s.rev * (1 - s.cogs) - s.rent) * Math.max(1, level));
}

// A member deal only exists for a real player account: the QA and throwaway rows
// in this database are not members, and a test row wearing a member badge is
// worse than an empty shelf.
const isRealPlayer = async (c, uid) => {
  const r = (await c.query('select email from users where id=$1', [uid])).rows[0];
  if (!r || !r.email) return false;
  const e = String(r.email).toLowerCase();
  return !e.endsWith('@example.com') && !e.startsWith('p5') && e !== 'verify1@example.com';
};

const sharkIdentity = async c => (await c.query('select * from shark_settings where id=1')).rows[0]
  || { display_name: 'Admin', sub_name: 'حسن', congrats: 'مبروك! واحد من مطوري اللعبة بقى شريك في مشروعك.' };

app.get('/api/shark/deals', auth, async (req, res, next) => {
  try {
    await ensureDealFlow(pool);
    const id = req.uid;
    const ventures = (await pool.query(`select v.*, u.display_name as member
        from ventures v left join users u on u.id=v.user_id
       where v.status='open' and v.closes_at > now()
         and (v.user_id is null or (v.user_id <> $1 and u.email not ilike '%@example.com'))
       order by (v.kind='member') desc, v.id desc limit 12`, [id])).rows;
    const portfolio = (await pool.query(`select i.*, c.value as company_value, c.last_profit as company_profit,
        v.value as venture_value, v.last_profit as venture_profit, v.status as venture_status
        from investments i
        left join companies c on c.id=i.company_id
        left join ventures v on v.id=i.venture_id
       where i.shark_user_id=$1 order by i.id desc`, [id])).rows;
    const u = (await pool.query('select cash from users where id=$1', [id])).rows[0];
    res.json({ settings: await sharkIdentity(pool), ventures, portfolio, cash: Number(u.cash) });
  } catch (e) { next(e); }
});

app.post('/api/shark/invest', auth, act(async (c, u, b) => {
  const v = (await c.query("select * from ventures where id=$1 for update", [Number(b.venture_id)])).rows[0];
  if (!v || v.status !== 'open' || new Date(v.closes_at) < new Date()) throw E(404, 'الفرصة دي مش متاحة خلاص');
  if (v.kind === 'member' && Number(v.user_id) === u.id) throw E(400, 'مينفعش تستثمر في شركتك');
  const amount = num(b.amount, 5000, 1e12);
  const equity = num(b.equity, 1, 45);
  if (amount === null || equity === null) throw E(400, 'المبلغ لازم 5,000 على الأقل، والحصة من 1% لـ45%');
  if (Number(u.cash) < amount) throw E(402, 'الرصيد مش كفاية للاستثمار ده');
  // He can push for more equity than the founder offered, but a greedy ask walks
  // away: the founder is not a vending machine.
  const fair = Number(v.equity_offered) * (amount / Math.max(1, Number(v.ask_amount)));
  if (equity > fair * 1.35) throw E(409, `${v.founder} شاف العرض قليل ورجع في كلامه. جرّب مبلغ أكبر أو حصة أقل.`);
  // a rival on the panel may be offering the founder better terms for the same
  // money; if his ask is greedier than theirs, the founder takes theirs and he
  // walks away with nothing
  if (v.rival_name && v.rival_equity != null && equity > Number(v.rival_equity)) {
    // The deal really is gone, so it is written inside the same transaction and
    // the route returns normally. It must NOT use a second connection: the row is
    // already locked by this transaction and that deadlocks the request.
    await c.query("update ventures set status='lost_to_rival' where id=$1", [v.id]);
    return `${v.rival_name} سبقك. كان مستعد ياخد ${Number(v.rival_equity)}% بنفس المبلغ، وصاحب الشركة اختاره. العرض اللي بعده لازم يكون أحسن منهم، مش أحسن من الشركة بس.`;
  }
  const settings = await sharkIdentity(c);
  await money(c, u, -amount, 'shark_invest', `${v.name} — ${equity}%`);
  await c.query("update ventures set status='funded' where id=$1", [v.id]);
  await c.query(`insert into investments(shark_user_id,venture_id,owner_user_id,company_id,founder,venture_name,sector,amount,equity,value_at_deal)
    values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [u.id, v.id, v.user_id || null, v.company_id || null, v.founder, v.name, v.sector, amount, equity, Number(v.value) || 0]);
  let msg = `اتفقت مع ${v.founder}: ${Math.round(amount).toLocaleString('ar-EG')} مقابل ${equity}% من ${v.name}.`;
  if (v.kind === 'member' && v.user_id) {
    const owner = (await c.query('select * from users where id=$1 for update', [v.user_id])).rows[0];
    if (owner) {
      if (v.company_id) {
        const k = (await c.query('select * from companies where id=$1 and user_id=$2 for update', [v.company_id, owner.id])).rows[0];
        if (!k) throw E(409, 'الشركة دي مش موجودة خلاص');
        if (Number(k.equity_sold) + equity > 70) throw E(409, 'الشركة دي باعت حصة كبيرة بالفعل');
        await c.query('update companies set equity_sold=equity_sold+$1 where id=$2', [equity, k.id]);
      }
      await money(c, owner, amount, 'shark_backing', `${settings.display_name} — استثمار في ${v.name}`);
      await addNews(c, owner.id, 'shark_backer', 'celebrate', `${settings.display_name} بقى شريك في ${v.name}`,
        `${settings.congrats} (${settings.display_name} — ${settings.sub_name})`);
      msg += ' وهو هيعرف بالخبر أول ما يفتح اللعبة.';
    }
  }
  await bump(c, u, 40, 0.2);
  return msg;
}));

app.post('/api/shark/settings', auth, adminOnly, async (req, res, next) => {
  try {
    const b = req.body || {}, sets = [], vals = [];
    const put = (col, v) => { vals.push(v); sets.push(`${col}=$${vals.length}`); };
    if (b.display_name !== undefined) { const v = String(b.display_name || '').trim().slice(0, 40); if (!v) throw E(400, 'اسم غير صحيح'); put('display_name', v); }
    if (b.sub_name !== undefined) put('sub_name', String(b.sub_name || '').trim().slice(0, 40));
    if (b.congrats !== undefined) { const v = String(b.congrats || '').trim().slice(0, 200); if (v.length < 5) throw E(400, 'نص التهنئة قصير'); put('congrats', v); }
    if (!sets.length) throw E(400, 'مفيش حاجة تتعدل');
    const r = await pool.query(`update shark_settings set ${sets.join(',')} where id=1 returning *`, vals);
    res.json({ ok: true, settings: r.rows[0] });
  } catch (e) { next(e); }
});

// ---------- Admin ----------
// A player is an admin when users.is_admin is true. Nothing here can set that
// column, and nothing outside this block and the auth middleware reads it, so it
// is not visible to other players and not grantable by them. Acting as another
// player is a cookie that only names a target: the right to use it is re-checked
// from the database on every single request.
// The only thing the client may ask about debug tooling: whether this session is
// allowed to have it at all. It grants nothing else and reveals nothing.
app.get('/api/admin/hooks', auth, adminOnly, (req, res) => res.json({ ok: true }));

app.get('/api/admin/overview', auth, adminOnly, async (req, res, next) => {
  try {
    const users = (await pool.query(
      `select u.id,u.username,u.email,u.display_name,u.cash,u.xp,u.trust,u.mode,u.is_admin,u.created_at,u.last_shark,
              (select count(*)::int from companies c where c.user_id=u.id) as companies
         from users u order by u.id`)).rows;
    const companies = (await pool.query(
      `select c.id,c.user_id,u.username,c.name,c.sector,c.level,c.employees,c.invested,c.value,c.last_profit,c.equity_sold
         from companies c join users u on u.id=c.user_id order by c.id`)).rows;
    const econ = (await pool.query('select inflation,crisis_name,crisis_factor,crisis_until from economy where id=1')).rows[0];
    const messages = (await pool.query(
      'select id,sender,message,created_at from contact_messages order by created_at desc limit 50')).rows;
    const totals = (await pool.query(
      `select (select count(*)::int from ledger) as ledger_rows,
              (select count(*)::int from shark_sessions) as shark_sessions,
              (select count(*)::int from proposals) as proposals,
              (select count(*)::int from contracts) as contracts,
              (select count(*)::int from staff) as staff,
              (select count(*)::int from assets) as assets`)).rows[0];
    res.json({ users, companies, econ, totals, messages, actingAs: req.actingAs, me: req.realUid });
  } catch (e) { next(e); }
});

app.post('/api/admin/user/:id', auth, adminOnly, async (req, res, next) => {
  try {
    const id = Number(req.params.id), b = req.body || {};
    const sets = [], vals = [];
    const put = (col, v) => { vals.push(v); sets.push(`${col}=$${vals.length}`); };
    if (b.cash !== undefined) { const v = num(b.cash, -1e12, 1e12); if (v === null) throw E(400, 'كاش غير صحيح'); put('cash', v); }
    if (b.xp !== undefined) { const v = num(b.xp, 0, 1e12); if (v === null) throw E(400, 'خبرة غير صحيحة'); put('xp', Math.round(v)); }
    if (b.trust !== undefined) { const v = num(b.trust, 0, 100); if (v === null) throw E(400, 'ثقة غير صحيحة'); put('trust', v); }
    if (b.display_name !== undefined) {
      const v = String(b.display_name || '').trim().slice(0, 40);
      if (v.length < 2) throw E(400, 'اسم غير صحيح');
      put('display_name', v);
    }
    if (!sets.length) throw E(400, 'مفيش حاجة تتعدل');
    // The panel says what it thought the row held. If the account moved since the
    // screen was drawn, the save is refused instead of silently writing the old
    // numbers back over money the player earned in the meantime.
    const expect = (b.expect && typeof b.expect === 'object') ? b.expect : {};
    const adminId = req.realUid ?? req.uid;
    const out = await tx(async c => {
      const before = (await c.query('select id,username,cash,xp,trust,display_name from users where id=$1 for update', [id])).rows[0];
      if (!before) throw E(404, 'المستخدم مش موجود');
      for (const f of ['cash', 'xp', 'trust']) {
        if (expect[f] === undefined || expect[f] === null) continue;
        if (Math.abs(Number(expect[f]) - Number(before[f])) > 0.005) {
          throw E(409, 'الحساب اتغير من ساعة ما فتحت الشاشة. حمّل تاني وشوف الأرقام الجديدة قبل ما تحفظ.');
        }
      }
      vals.push(id);
      const r = await c.query(`update users set ${sets.join(',')} where id=$${vals.length}
        returning id,username,display_name,cash,xp,trust,is_admin`, vals);
      const after = r.rows[0];
      for (const f of ['cash', 'xp', 'trust', 'display_name']) {
        if (String(before[f]) === String(after[f])) continue;
        await c.query(`insert into admin_edits(admin_id,target_user_id,table_name,row_id,field,before_value,after_value,note)
          values($1,$2,$3,$4,$5,$6,$7,$8)`,
          [adminId, id, 'users', id, f, String(before[f]), String(after[f]), String(b.note || '').slice(0, 200) || null]);
      }
      // A cash change is money: it goes into the ledger too, so the player's own
      // record can always explain the balance.
      if (Math.abs(Number(before.cash) - Number(after.cash)) > 0.005) {
        await c.query('insert into ledger(user_id,type,amount,balance_after,note) values($1,$2,$3,$4,$5)',
          [id, 'admin_adjust', round2(Number(after.cash) - Number(before.cash)), Number(after.cash), 'تعديل من الإدارة']);
      }
      return after;
    });
    res.json({ ok: true, user: out });
  } catch (e) { next(e); }
});

app.post('/api/admin/company/:id', auth, adminOnly, async (req, res, next) => {
  try {
    const id = Number(req.params.id), b = req.body || {};
    const sets = [], vals = [];
    const put = (col, v) => { vals.push(v); sets.push(`${col}=$${vals.length}`); };
    if (b.name !== undefined) {
      const v = String(b.name || '').trim().slice(0, 40);
      if (v.length < 2) throw E(400, 'اسم الشركة غير صحيح');
      put('name', v);
    }
    if (b.sector !== undefined) { if (!SECTORS[b.sector]) throw E(400, 'مجال غير صحيح'); put('sector', b.sector); }
    if (b.level !== undefined) { const v = num(b.level, 1, 99); if (v === null) throw E(400, 'مستوى غير صحيح'); put('level', Math.round(v)); }
    if (b.employees !== undefined) { const v = num(b.employees, 0, 1e6); if (v === null) throw E(400, 'موظفين غير صحيح'); put('employees', Math.round(v)); }
    if (b.value !== undefined) { const v = num(b.value, 0, 1e15); if (v === null) throw E(400, 'قيمة غير صحيحة'); put('value', v); }
    if (b.invested !== undefined) { const v = num(b.invested, 0, 1e15); if (v === null) throw E(400, 'استثمار غير صحيح'); put('invested', v); }
    if (b.last_profit !== undefined) { const v = num(b.last_profit, -1e15, 1e15); if (v === null) throw E(400, 'ربح غير صحيح'); put('last_profit', v); }
    if (b.equity_sold !== undefined) { const v = num(b.equity_sold, 0, 100); if (v === null) throw E(400, 'حصة غير صحيحة'); put('equity_sold', v); }
    if (!sets.length) throw E(400, 'مفيش حاجة تتعدل');
    const adminId = req.realUid ?? req.uid;
    const out = await tx(async c => {
      const before = (await c.query('select * from companies where id=$1 for update', [id])).rows[0];
      if (!before) throw E(404, 'الشركة مش موجودة');
      vals.push(id);
      const r = await c.query(`update companies set ${sets.join(',')} where id=$${vals.length} returning *`, vals);
      const after = r.rows[0];
      for (const f of ['name', 'sector', 'level', 'employees', 'value', 'invested', 'last_profit', 'equity_sold']) {
        if (String(before[f]) === String(after[f])) continue;
        await c.query(`insert into admin_edits(admin_id,target_user_id,table_name,row_id,field,before_value,after_value,note)
          values($1,$2,$3,$4,$5,$6,$7,$8)`,
          [adminId, after.user_id, 'companies', id, f, String(before[f]), String(after[f]), String(b.note || '').slice(0, 200) || null]);
      }
      return after;
    });
    res.json({ ok: true, company: out });
  } catch (e) { next(e); }
});

app.post('/api/admin/economy', auth, adminOnly, async (req, res, next) => {
  try {
    const b = req.body || {}, sets = [], vals = [];
    const put = (col, v) => { vals.push(v); sets.push(`${col}=$${vals.length}`); };
    if (b.inflation !== undefined) { const v = num(b.inflation, 0.01, 100); if (v === null) throw E(400, 'تضخم غير صحيح'); put('inflation', v); }
    if (b.crisis_name !== undefined) put('crisis_name', b.crisis_name === null ? null : String(b.crisis_name).slice(0, 60));
    if (b.crisis_factor !== undefined) { const v = num(b.crisis_factor, 0.01, 100); if (v === null) throw E(400, 'معامل أزمة غير صحيح'); put('crisis_factor', v); }
    if (b.crisis_until !== undefined) put('crisis_until', b.crisis_until ? new Date(b.crisis_until) : null);
    if (!sets.length) throw E(400, 'مفيش حاجة تتعدل');
    sets.push('updated_at=now()');
    const adminId = req.realUid ?? req.uid;
    // The economy is the world every player lives in, so a change to it is
    // recorded like any other privileged edit: who, which field, before, after.
    const out = await tx(async c => {
      const before = (await c.query('select inflation,crisis_name,crisis_factor,crisis_until from economy where id=1 for update')).rows[0];
      const r = await c.query(`update economy set ${sets.join(',')} where id=1 returning inflation,crisis_name,crisis_factor,crisis_until`, vals);
      const after = r.rows[0];
      for (const f of ['inflation', 'crisis_name', 'crisis_factor', 'crisis_until']) {
        if (String(before[f]) === String(after[f])) continue;
        await c.query(`insert into admin_edits(admin_id,target_user_id,table_name,row_id,field,before_value,after_value,note)
          values($1,$2,$3,$4,$5,$6,$7,$8)`,
          [adminId, null, 'economy', 1, f, String(before[f]), String(after[f]), String(b.note || '').slice(0, 200) || null]);
      }
      return after;
    });
    res.json({ ok: true, econ: out });
  } catch (e) { next(e); }
});

// Open any account as if it were his own. The cookie only names the target.
app.post('/api/admin/act-as', auth, adminOnly, async (req, res, next) => {
  try {
    const id = Number((req.body || {}).user_id) || 0;
    if (!id || id === req.realUid) {
      res.clearCookie('as_user');
      return res.json({ ok: true, actingAs: null });
    }
    const t = (await pool.query('select id,username from users where id=$1', [id])).rows[0];
    if (!t) throw E(404, 'المستخدم مش موجود');
    res.cookie('as_user', String(id), { httpOnly: true, sameSite: 'lax', secure: PROD, maxAge: 12 * 3600e3 });
    res.json({ ok: true, actingAs: { id: t.id, username: t.username } });
  } catch (e) { next(e); }
});

// ---------- Company management: staff, price, ads, branches, factories ----------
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
  await bump(c, u, kind === 'branch' ? 75 : 120, 0.3);
  await addNews(c, u.id, kind, 'celebrate', kind === 'branch' ? `فرع جديد: ${name}` : `مصنع جديد: ${name}`,
    kind === 'branch' ? 'الفرع بيفتح سوق جديد، وإيجاره بقى بيلف على الحساب كل ساعة.'
      : 'المصنع بيقلل تكلفة الخامات، وصيانته بتتحسب بالساعة.');
  return `اتفتح ${name}`;
}));
app.post('/api/proposal/:id', auth, act(async (c, u, b, req) => {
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

// The 3D view is opt-in and lives in settings, but it is stored on the account
// so it follows the player across devices. It changes nothing about the game.
app.post('/api/tender/:id/bid', auth, act(async (c, u, b, req) => {
  const t = (await c.query("select * from tenders where id=$1 and user_id=$2 and status='open' for update", [Number(req.params.id), u.id])).rows[0];
  if (!t) throw E(404, 'المزاد مش موجود أو قفل خلاص');
  if (new Date(t.closes_at) <= new Date()) throw E(409, 'المزاد قفل خلاص');
  const best = rivalBestBid(t, Date.now());
  const minNext = best + Number(t.increment);
  const amount = num(b.amount, 0, 1e12);
  if (amount === null) throw E(400, 'اكتب مبلغ صحيح');
  if (amount < minNext) throw E(409, `لازم تزايد ${minNext.toLocaleString('ar-EG')} على الأقل، لأن ${t.rival_a} واقف عند ${best.toLocaleString('ar-EG')}`);
  if (amount > Number(u.cash)) throw E(402, 'الرصيد مش كفاية للمزايدة دي');
  if (Number(t.my_bid || 0) >= amount) throw E(409, 'مزايدتك الحالية أعلى من كده');
  await c.query('update tenders set my_bid=$1 where id=$2', [amount, t.id]);
  return `مزايدتك بقت ${amount.toLocaleString('ar-EG')} جنيه. لو المزاد قفل وهي الأعلى، العقد ليك وإنت بتدفع المبلغ مرة واحدة بس.`;
}));
app.post('/api/mode', auth, act(async (c, u, b) => {
  const mode = b && b.mode === '3d' ? '3d' : b && b.mode === '2d' ? '2d' : null;
  if (!mode) throw E(400, 'وضع غير معروف');
  await c.query('update users set mode=$1 where id=$2', [mode, u.id]);
  u.mode = mode;
  return mode === '3d' ? 'وضع المدينة اتفعّل. تقدر ترجع للإدارة في أي وقت.' : 'رجعت لوضع الإدارة.';
}));

app.post('/api/news/read', auth, act(async (c, u, b) => {
  if (b && b.all) { await c.query('update news set read_at=now() where user_id=$1 and read_at is null', [u.id]); return 'اتقري كله'; }
  const id = num(b && b.id, 1, Number.MAX_SAFE_INTEGER);
  if (id === null) throw E(400, 'خبر غير صحيح');
  await c.query('update news set read_at=now() where id=$1 and user_id=$2', [id, u.id]);
  return '';
}));

// The contact form on the profile page. A stranger's only way in, so: the same
// lengths the form declares, a reject on empty, and a per-address cap that
// survives a restart because it is counted in the table itself.
// The contact form on the profile page. A stranger's only way in, so: the same
// lengths the form declares, a reject on empty, and a per-address cap.
//
// The address is only ever kept as a peppered hash, and only for the counter:
// the readable address is never stored, and the hash is swept after a day.
// Which address: the last hop of X-Forwarded-For, not the first. A visitor can
// put anything at the front of that header; the nearest proxy appends the
// address it actually saw the connection come from, so the last entry is the
// one the platform vouches for.
const contactKey = req => {
  const hops = String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).filter(Boolean);
  return (hops.length ? hops[hops.length - 1] : (req.ip || 'unknown'));
};
const contactHash = addr => crypto.createHmac('sha256', SECRET).update(String(addr)).digest('hex').slice(0, 32);
const contactLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false,
  keyGenerator: contactKey,
  message: { error: 'بعتنالنا كتير في وقت قصير. جرّب تاني بعد شوية.' }
});
app.post('/api/contact', contactLimiter, async (req, res, next) => {
  try {
    const b = req.body || {};
    const sender = String(b.sender == null ? '' : b.sender).trim();
    const message = String(b.message == null ? '' : b.message).trim();
    if (!sender) throw E(400, 'اكتب اسمك الأول.');
    if (!message) throw E(400, 'اكتب رسالتك الأول.');
    if (sender.length > 60) throw E(400, 'الاسم أطول من ٦٠ حرف.');
    if (message.length > 1000) throw E(400, 'الرسالة أطول من ١٠٠٠ حرف.');
    const hash = contactHash(contactKey(req));
    const recent = (await pool.query(
      "select count(*)::int n from contact_messages where ip_hash=$1 and created_at > now() - interval '1 hour'", [hash])).rows[0].n;
    if (recent >= 5) throw E(429, 'بعتنالنا كتير في وقت قصير. جرّب تاني بعد شوية.');
    // the counter only looks back an hour, so a day-old hash has no use at all
    await pool.query("update contact_messages set ip_hash=null where ip_hash is not null and created_at < now() - interval '24 hours'");
    await pool.query('insert into contact_messages(sender,message,ip_hash,page) values($1,$2,$3,$4)',
      [sender.slice(0, 60), message.slice(0, 1000), hash, '/profile']);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

app.post('/api/admin/message/:id/delete', auth, adminOnly, async (req, res, next) => {
  try {
    const n = (await pool.query('delete from contact_messages where id=$1', [Number(req.params.id)])).rowCount;
    res.json({ ok: n > 0 });
  } catch (e) { next(e); }
});

// ---- profile content ------------------------------------------------------
// The profile page reads its copy, its projects and its photo from Postgres,
// so entries can be added or edited without touching the page code. The public
// read returns only visible projects and is cheap to cache; every write is
// behind the same admin gate as the rest of the panel.
app.get('/api/profile', async (req, res, next) => {
  try {
    await app.ready();
    const [copy, projects, media] = await Promise.all([
      pool.query('select key,lang,value from profile_copy'),
      pool.query('select slug,sort_order,url,art,color,external from profile_projects where visible order by sort_order, slug'),
      pool.query('select key,url,alt_ar,alt_en from profile_media'),
    ]);
    const dict = { ar: {}, en: {} };
    for (const r of copy.rows) (dict[r.lang] || (dict[r.lang] = {}))[r.key] = r.value;
    const mediaOut = {};
    for (const r of media.rows) mediaOut[r.key] = { url: r.url, alt_ar: r.alt_ar, alt_en: r.alt_en };
    res.set('cache-control', 'public, max-age=30');
    res.json({ copy: dict, projects: projects.rows, media: mediaOut });
  } catch (e) { next(e); }
});

app.get('/api/admin/profile', auth, adminOnly, async (req, res, next) => {
  try {
    const [copy, projects, media] = await Promise.all([
      pool.query('select key,lang,value,updated_at from profile_copy order by key,lang'),
      pool.query('select slug,sort_order,url,art,color,external,visible from profile_projects order by sort_order, slug'),
      pool.query('select key,url,alt_ar,alt_en from profile_media order by key'),
    ]);
    res.json({ copy: copy.rows, projects: projects.rows, media: media.rows });
  } catch (e) { next(e); }
});

app.post('/api/admin/profile/copy', auth, adminOnly, async (req, res, next) => {
  try {
    const b = req.body || {};
    const key = String(b.key || '').trim();
    const lang = b.lang === 'en' ? 'en' : 'ar';
    if (!key) throw E(400, 'مفتاح ناقص');
    const raw = JSON.stringify(b.value === undefined ? '' : b.value);
    if (raw.length > 8000) throw E(400, 'النص طويل أوي');
    await pool.query(`insert into profile_copy(key,lang,value) values($1,$2,$3::jsonb)
      on conflict (key,lang) do update set value=excluded.value, updated_at=now()`, [key, lang, raw]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

app.post('/api/admin/profile/project', auth, adminOnly, async (req, res, next) => {
  try {
    const b = req.body || {};
    const slug = String(b.slug || '').trim().toLowerCase();
    if (!/^[a-z0-9_-]{2,24}$/.test(slug)) throw E(400, 'الاسم المختصر: حروف إنجليزي صغيرة وأرقام، من ٢ لـ ٢٤');
    await pool.query(`insert into profile_projects(slug,sort_order,url,art,color,external,visible)
      values($1,$2,$3,$4,$5,$6,$7)
      on conflict (slug) do update set sort_order=excluded.sort_order, url=excluded.url, art=excluded.art,
        color=excluded.color, external=excluded.external, visible=excluded.visible, updated_at=now()`,
      [slug, Number(b.sort_order) || 0, String(b.url || '').slice(0, 400), String(b.art || 'city'),
       String(b.color || '#ccebd8'), !!b.external, b.visible !== false]);
    // the words on the card live in the projects copy object, one per language
    for (const lang of ['ar', 'en']) {
      const text = b[lang] || {};
      const cur = await pool.query('select value from profile_copy where key=$1 and lang=$2', ['projects', lang]);
      const obj = (cur.rows[0] && cur.rows[0].value) || {};
      obj[slug] = { tag: String(text.tag || ''), name: String(text.name || ''), desc: String(text.desc || '') };
      await pool.query(`insert into profile_copy(key,lang,value) values($1,$2,$3::jsonb)
        on conflict (key,lang) do update set value=excluded.value, updated_at=now()`, ['projects', lang, JSON.stringify(obj)]);
    }
    res.json({ ok: true, slug });
  } catch (e) { next(e); }
});

app.post('/api/admin/profile/project/delete', auth, adminOnly, async (req, res, next) => {
  try {
    const slug = String((req.body || {}).slug || '').trim().toLowerCase();
    if (!slug) throw E(400, 'مشروع غير معروف');
    const n = (await pool.query('delete from profile_projects where slug=$1', [slug])).rowCount;
    for (const lang of ['ar', 'en']) {
      const cur = await pool.query('select value from profile_copy where key=$1 and lang=$2', ['projects', lang]);
      if (!cur.rows[0]) continue;
      const obj = cur.rows[0].value || {};
      delete obj[slug];
      await pool.query('update profile_copy set value=$3::jsonb, updated_at=now() where key=$1 and lang=$2',
        ['projects', lang, JSON.stringify(obj)]);
    }
    res.json({ ok: n > 0 });
  } catch (e) { next(e); }
});

app.post('/api/admin/profile/media', auth, adminOnly, async (req, res, next) => {
  try {
    const b = req.body || {};
    const key = String(b.key || '').trim() || 'portrait';
    if (!/^[a-z0-9_-]{2,24}$/.test(key)) throw E(400, 'مفتاح غير صالح');
    const url = String(b.url || '').trim();
    if (!/^(https?:\/\/|\/|[\w.-]+\.(webp|jpg|jpeg|png|avif))/i.test(url)) throw E(400, 'لينك الصورة مش صالح');
    await pool.query(`insert into profile_media(key,url,alt_ar,alt_en) values($1,$2,$3,$4)
      on conflict (key) do update set url=excluded.url, alt_ar=excluded.alt_ar, alt_en=excluded.alt_en, updated_at=now()`,
      [key, url.slice(0, 400), String(b.alt_ar || '').slice(0, 120), String(b.alt_en || '').slice(0, 120)]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

app.use((req, res) => res.status(404).json({ error: 'مش موجود' }));
app.use((e, req, res, next) => {
  if (!e.status) console.error(e);
  res.status(e.status || 500).json({ error: e.status ? e.message : 'خطأ في السيرفر' });
});

// Schema runs once per process, then the server listens. A serverless host
// (Neon Functions) sets EBNY_NO_LISTEN and drives the app itself via app.ready().
let schemaReady = null;
app.ready = () => (schemaReady ||= pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')));
module.exports = app;
if (!process.env.EBNY_NO_LISTEN) {
  app.ready()
    .then(() => app.listen(process.env.PORT || 3000, () => console.log('EBNY SHERKAH up')))
    .catch(e => { console.error(e); process.exit(1); });
}
