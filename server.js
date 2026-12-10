'use strict';
const express = require('express'), { Pool } = require('pg'), bcrypt = require('bcryptjs'),
  jwt = require('jsonwebtoken'), cookieParser = require('cookie-parser'), helmet = require('helmet'),
  rateLimit = require('express-rate-limit'), fs = require('fs'), path = require('path');

const PROD = process.env.NODE_ENV === 'production';
const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.length < 24) { console.error('JWT_SECRET (24+ chars) is required'); process.exit(1); }
if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is required'); process.exit(1); }
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false }
});

// ---------- Game config (all numbers live on the server only) ----------
// 1 real hour = 1 game day
const WAGE = 450, LIVING = 150, SHARK_COOLDOWN_MS = 10 * 86400000;
const SECTORS = {
  food:      { name: 'أغذية ومشروبات', setup: 40000,  rev: 1800, rent: 600,  cogs: .35 },
  retail:    { name: 'تجارة',          setup: 30000,  rev: 1500, rent: 500,  cogs: .40 },
  clothes:   { name: 'ملابس',          setup: 45000,  rev: 2000, rent: 650,  cogs: .38 },
  transport: { name: 'نقل وخدمات',     setup: 70000,  rev: 2600, rent: 700,  cogs: .35 },
  tech:      { name: 'تكنولوجيا',      setup: 60000,  rev: 2800, rent: 800,  cogs: .28 },
  industry:  { name: 'صناعة',          setup: 150000, rev: 6500, rent: 1800, cogs: .40 }
};
const CATALOG = {
  apartment: { name: 'شقة',   price: 900000,   upkeep: 100 },
  car:       { name: 'عربية', price: 450000,   upkeep: 80 },
  villa:     { name: 'فيلا',  price: 2500000,  upkeep: 300, rent: 1200 },
  palace:    { name: 'قصر',   price: 20000000, upkeep: 2000 }
};
const SELL_BACK = 0.75;
const LEVELS = [[0, 'رجل أعمال مبتدئ'], [400, 'رجل أعمال محلي'], [3000, 'مستثمر إقليمي'],
  [20000, 'رجل أعمال دولي'], [120000, 'إمبراطورية اقتصادية']];
const CRISES = [{ n: 'ركود اقتصادي', f: .7 }, { n: 'ارتفاع أسعار الطاقة', f: .8 }, { n: 'أزمة عقارات', f: .85 }, { n: 'نقص موارد', f: .75 }];
const SHARKS = [
  { id: 's1', name: 'حاج منصور',   title: 'ملك الصناعة',        focus: ['industry', 'transport'],       greed: .95 },
  { id: 's2', name: 'ندى فؤاد',     title: 'استثمار التكنولوجيا', focus: ['tech', 'retail'],              greed: .85 },
  { id: 's3', name: 'سامي الجمال', title: 'تجارة وأغذية',       focus: ['food', 'retail', 'clothes'],   greed: 1.0 },
  { id: 's4', name: 'ريم عبد الله', title: 'التوسع والأسواق',    focus: ['clothes', 'food', 'tech'],     greed: .9 }
];

const lvlOf = xp => { let i = 0; LEVELS.forEach((l, k) => { if (xp >= l[0]) i = k; }); return i; };
const E = (status, error) => Object.assign(new Error(error), { status });
const num = (v, min, max) => { v = Number(v); if (!Number.isFinite(v) || v < min || v > max) return null; return v; };

// ---------- DB helpers ----------
async function tx(fn) {
  const c = await pool.connect();
  try { await c.query('begin'); const r = await fn(c); await c.query('commit'); return r; }
  catch (e) { await c.query('rollback').catch(() => {}); throw e; }
  finally { c.release(); }
}
async function money(c, u, delta, type, note) {
  u.cash = Math.round((Number(u.cash) + delta) * 100) / 100;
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

// Advances the player's world by elapsed game days (server-side only)
async function tick(c, uid) {
  const u = (await c.query('select * from users where id=$1 for update', [uid])).rows[0];
  if (!u) throw E(401, 'الحساب مش موجود');
  const econ = await getEcon(c);
  const days = Math.min(72, Math.floor((Date.now() - new Date(u.last_tick)) / 3600000));
  if (days < 1) return u;
  const comps = (await c.query('select * from companies where user_id=$1', [uid])).rows;
  const assets = (await c.query('select * from assets where user_id=$1', [uid])).rows;
  let cash = Number(u.cash), xp = Number(u.xp), trust = Number(u.trust), income = 0, costs = 0;
  const assetVal = assets.filter(a => a.mode === 'own').reduce((s, a) => s + Number(a.price), 0)
    + comps.reduce((s, k) => s + Number(k.invested), 0);
  for (let d = 0; d < days; d++) {
    let dayProfit = 0;
    for (const k of comps) {
      const s = SECTORS[k.sector];
      const mood = 0.55 + Math.random() * 0.6;
      const rev = (s.rev * k.level + k.employees * s.rev * 0.6) * mood * econ.crisis_factor;
      const cost = s.rent * k.level * econ.inflation + k.employees * WAGE * econ.inflation + rev * s.cogs;
      let p = rev - cost; if (p > 0) p *= 0.9;               // tax
      k.last_profit = p;
      dayProfit += p > 0 ? p * (1 - Number(k.equity_sold) / 100) : p;
    }
    let out = LIVING * econ.inflation;
    for (const a of assets) {
      const cat = CATALOG[a.kind];
      out += (a.mode === 'rent' ? cat.rent : cat.upkeep) * econ.inflation;
    }
    cash += dayProfit - out; income += dayProfit; costs += out;
    if (cash < 0) { const i = -cash * 0.015; cash -= i; costs += i; trust -= 1.5; }
    else if (dayProfit > 0) trust += 0.1;
    xp += Math.floor(assetVal / 10000) + 3 * comps.length + assets.length;
    trust = Math.max(0, Math.min(100, trust));
  }
  cash = Math.round(cash * 100) / 100;
  for (const k of comps) {
    const val = Number(k.invested) * 0.8 + Math.max(0, k.last_profit) * 60;
    await c.query('update companies set last_profit=$1,value=$2 where id=$3', [k.last_profit.toFixed(2), val.toFixed(2), k.id]);
  }
  const nt = new Date(new Date(u.last_tick).getTime() + days * 3600000);
  await c.query('update users set cash=$1,xp=$2,trust=$3,last_tick=$4 where id=$5', [cash, xp, trust, nt, uid]);
  if (income) await c.query('insert into ledger(user_id,type,amount,balance_after,note) values($1,$2,$3,$4,$5)', [uid, 'company_net', income.toFixed(2), cash, `${days} يوم`]);
  if (costs) await c.query('insert into ledger(user_id,type,amount,balance_after,note) values($1,$2,$3,$4,$5)', [uid, 'living_rent', (-costs).toFixed(2), cash, 'معيشة وإيجار وصيانة']);
  Object.assign(u, { cash, xp, trust });
  return u;
}

async function buildState(c, uid) {
  const u = (await c.query('select * from users where id=$1', [uid])).rows[0];
  const companies = (await c.query('select * from companies where user_id=$1 order by id', [uid])).rows;
  const assets = (await c.query('select * from assets where user_id=$1 order by id', [uid])).rows;
  const econ = (await c.query('select inflation,crisis_name,crisis_factor,crisis_until from economy where id=1')).rows[0];
  const ledger = (await c.query('select type,amount,balance_after,note,created_at from ledger where user_id=$1 order by id desc limit 30', [uid])).rows;
  const sess = (await c.query("select * from shark_sessions where user_id=$1 order by id desc limit 1", [uid])).rows[0] || null;
  const xp = Number(u.xp), li = lvlOf(xp);
  const net = Number(u.cash)
    + companies.reduce((s, k) => s + Number(k.value) * (1 - Number(k.equity_sold) / 100), 0)
    + assets.filter(a => a.mode === 'own').reduce((s, a) => s + Number(a.price) * SELL_BACK, 0);
  const nextAt = u.last_shark ? new Date(new Date(u.last_shark).getTime() + SHARK_COOLDOWN_MS) : null;
  return {
    user: { username: u.username, name: u.display_name, cash: Number(u.cash), xp, trust: Number(u.trust),
      level: li + 1, levelName: LEVELS[li][1], levelFrom: LEVELS[li][0], levelTo: LEVELS[li + 1] ? LEVELS[li + 1][0] : null },
    net, companies, assets, econ, ledger,
    catalog: CATALOG, sectors: SECTORS, maxCompanies: (li + 1) * 2,
    shark: { canEnter: !nextAt || nextAt <= new Date(), nextAt, session: sess },
    now: new Date()
  };
}

// ---------- App ----------
const app = express();
app.set('trust proxy', 1);
app.use(helmet());
app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });

const setCookie = (res, u) => res.cookie('token', jwt.sign({ id: u.id, tv: u.tv }, SECRET, { expiresIn: '30d' }),
  { httpOnly: true, sameSite: 'lax', secure: PROD, maxAge: 30 * 864e5 });

async function auth(req, res, next) {
  try {
    const p = jwt.verify(req.cookies.token || '', SECRET);
    const r = await pool.query('select id,tv from users where id=$1', [p.id]);
    if (!r.rows[0] || r.rows[0].tv !== p.tv) throw 0;
    req.uid = p.id; next();
  } catch { res.status(401).json({ error: 'سجّل دخول الأول' }); }
}
// Wraps a game action: one DB transaction, user row locked (no double spend), idempotency key
const act = fn => async (req, res, next) => {
  try {
    const out = await tx(async c => {
      const u = await tick(c, req.uid);
      const key = req.get('Idempotency-Key');
      if (key) {
        const r = await c.query('insert into idem(user_id,key) values($1,$2) on conflict do nothing returning key', [u.id, key.slice(0, 64)]);
        if (!r.rowCount) throw E(409, 'الطلب ده اتنفذ قبل كده');
      }
      const msg = await fn(c, u, req.body || {}, req);
      return { msg, state: await buildState(c, u.id) };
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

app.post('/api/company', auth, act(async (c, u, b) => {
  const s = SECTORS[b.sector]; const name = String(b.name || '').trim().slice(0, 40);
  if (!s) throw E(400, 'مجال غير صحيح'); if (name.length < 2) throw E(400, 'اكتب اسم الشركة');
  const n = (await c.query('select count(*)::int n from companies where user_id=$1', [u.id])).rows[0].n;
  if (n >= (lvlOf(Number(u.xp)) + 1) * 2) throw E(403, 'وصلت للحد الأقصى للشركات في مستواك');
  if (Number(u.cash) < s.setup) throw E(402, 'الرصيد مش كفاية');
  await money(c, u, -s.setup, 'company_setup', name);
  await c.query('insert into companies(user_id,name,sector,invested,value) values($1,$2,$3,$4,$5)', [u.id, name, b.sector, s.setup, s.setup * 0.8]);
  await bump(c, u, 150, 0.5);
  return 'اتأسست الشركة. السوق صعب، خلي بالك من المصاريف.';
}));
const myCompany = async (c, u, id) => {
  const k = (await c.query('select * from companies where id=$1 and user_id=$2 for update', [Number(id), u.id])).rows[0];
  if (!k) throw E(404, 'الشركة مش موجودة'); return k;
};
app.post('/api/company/:id/hire', auth, act(async (c, u, b, req) => {
  const k = await myCompany(c, u, req.params.id);
  if (k.employees >= 3 * k.level) throw E(403, 'وصلت للحد الأقصى للموظفين، طوّر الشركة');
  const cost = 5000; if (Number(u.cash) < cost) throw E(402, 'الرصيد مش كفاية');
  await money(c, u, -cost, 'hire', k.name);
  await c.query('update companies set employees=employees+1,invested=invested+$1 where id=$2', [cost, k.id]);
  await bump(c, u, 20, 0); return 'تم التعيين';
}));
app.post('/api/company/:id/upgrade', auth, act(async (c, u, b, req) => {
  const k = await myCompany(c, u, req.params.id);
  if (k.level >= 5) throw E(403, 'أعلى مستوى للشركة');
  const cost = Math.round(SECTORS[k.sector].setup * k.level * 1.2);
  if (Number(u.cash) < cost) throw E(402, 'الرصيد مش كفاية');
  await money(c, u, -cost, 'upgrade', k.name);
  await c.query('update companies set level=level+1,invested=invested+$1 where id=$2', [cost, k.id]);
  await bump(c, u, 100 * k.level, 0.3); return 'تم تطوير الشركة';
}));
app.post('/api/company/:id/sell', auth, act(async (c, u, b, req) => {
  const k = await myCompany(c, u, req.params.id);
  const price = Math.round(Number(k.value) * 0.7 * (1 - Number(k.equity_sold) / 100));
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
  return 'استأجرت الفيلا، الإيجار بيتخصم كل يوم لعبة';
}));
app.post('/api/asset/:id/sell', auth, act(async (c, u, b, req) => {
  const a = (await c.query('select * from assets where id=$1 and user_id=$2 for update', [Number(req.params.id), u.id])).rows[0];
  if (!a) throw E(404, 'مش موجود');
  await c.query('delete from assets where id=$1', [a.id]);
  if (a.mode === 'own') { await money(c, u, Math.round(Number(a.price) * SELL_BACK), 'asset_sale', CATALOG[a.kind].name); return 'اتباع'; }
  return 'اتلغى الإيجار';
}));

// ---------- Shark Tank ----------
app.post('/api/shark/pitch', auth, act(async (c, u, b) => {
  if (u.last_shark && Date.now() - new Date(u.last_shark) < SHARK_COOLDOWN_MS) {
    const left = Math.ceil((SHARK_COOLDOWN_MS - (Date.now() - new Date(u.last_shark))) / 3600000);
    throw E(403, `شارك تانك مقفول، باقي حوالي ${left} ساعة`);
  }
  const k = await myCompany(c, u, b.company_id);
  const ask = num(b.ask, 1000, 1e10), eq = num(b.equity, 1, 49);
  if (ask === null || eq === null) throw E(400, 'المبلغ أو النسبة غير صحيحة (النسبة من 1 إلى 49)');
  if (Number(k.equity_sold) + eq > 70) throw E(403, 'مينفعش تبيع أكتر من 70% من الشركة');
  const fair = Math.max(0, Number(k.value) + 60 * Math.max(0, Number(k.last_profit)));
  const V = ask / (eq / 100), r = fair > 0 ? V / fair : Infinity;
  const trust = Number(u.trust), offers = [];
  for (const sh of SHARKS) {
    const focus = sh.focus.includes(k.sector);
    const L = (0.55 + trust / 100 * 0.5) * (focus ? 1 : 0.75) * sh.greed * (0.9 + Math.random() * 0.2);
    let o = { id: sh.id, name: sh.name, title: sh.title };
    if (fair < 10000 || Number(k.last_profit) <= 0) {
      o = { ...o, decision: 'out', line: 'أنا خارج. الشركة لسه مش بتكسب.' };
    } else if (r <= L) {
      o = { ...o, decision: 'accept', amount: ask, equity: eq, line: `تمام يا باشا، ${Math.round(ask)} جنيه مقابل ${eq}%. أنا معاك.` };
    } else {
      const eq2 = Math.round(ask / (L * fair) * 1000) / 10;
      if (eq2 <= 45 && Number(k.equity_sold) + eq2 <= 70) o = { ...o, decision: 'counter', amount: ask, equity: eq2, line: `الرقم كبير شوية. هديك ${Math.round(ask)} بس مقابل ${eq2}%.` };
      else o = { ...o, decision: 'out', line: 'التقييم اللي طالبه عالي أوي. أنا خارج.' };
    }
    offers.push(o);
  }
  const won = offers.some(o => o.decision !== 'out');
  const tips = won ? null : [
    Number(k.last_profit) <= 0 ? 'اشتغل على إن الشركة تكسب الأول قبل ما تدخل شارك تانك.' : 'قلّل النسبة اللي بتطلبها أو اطلب مبلغ أقل.',
    'ارفع ثقتك بالالتزام وبالأرباح المستمرة: المستثمرين بيدفعوا أكتر لمين بيثقوا فيه.',
    'جرّب مجال المستثمر المتخصص فيه، كل مستثمر ليه مجال.'
  ];
  await c.query('update users set last_shark=now() where id=$1', [u.id]);
  await c.query('insert into shark_sessions(user_id,company_id,pitch,offers,status,tips) values($1,$2,$3,$4,$5,$6)',
    [u.id, k.id, JSON.stringify({ ask, equity: eq, message: String(b.message || '').slice(0, 500) }), JSON.stringify(offers), won ? 'open' : 'lost', tips && JSON.stringify(tips)]);
  if (!won) await bump(c, u, 30, -0.5);
  return won ? 'فيه عروض، اختار واحد قبل ما تخرج' : 'خسرت المشاركة دي. شوف النصايح.';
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
  await c.query("update shark_sessions set status='accepted' where id=$1", [s.id]);
  await money(c, u, o.amount, 'shark_funding', `${o.name} - ${o.equity}% من ${k.name}`);
  await bump(c, u, 250, 2);
  return 'مبروك، الصفقة اتمت والمبلغ دخل رصيدك';
}));

app.use((req, res) => res.status(404).json({ error: 'مش موجود' }));
app.use((e, req, res, next) => {
  if (!e.status) console.error(e);
  res.status(e.status || 500).json({ error: e.status ? e.message : 'خطأ في السيرفر' });
});

(async () => {
  await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  app.listen(process.env.PORT || 3000, () => console.log('EBNY SHERKAH up'));
})().catch(e => { console.error(e); process.exit(1); });
