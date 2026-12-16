-- EBNY SHERKAH schema. Runs on every boot against the live database, so every
-- statement here must be idempotent and additive: create-if-not-exists, add
-- column-if-not-exists, guarded constraints. Never drop, rename or narrow.

create table if not exists users(
  id serial primary key,
  username text unique not null,
  email text unique not null,
  password_hash text not null,
  display_name text not null,
  cash numeric(18,2) not null default 50000,
  xp bigint not null default 0,
  trust numeric(6,2) not null default 30,
  tv int not null default 0,
  last_tick timestamptz not null default now(),
  last_shark timestamptz,
  created_at timestamptz not null default now()
);
-- Admin is one boolean on the user row and nothing else. There is no route that
-- sets it: it is changed only in the database, so no player can grant it, ask
-- for it, or see it on anyone else.
alter table users add column if not exists is_admin boolean not null default false;
create table if not exists companies(
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  name text not null,
  sector text not null,
  level int not null default 1,
  employees int not null default 0,
  invested numeric(18,2) not null,
  value numeric(18,2) not null,
  last_profit numeric(18,2) not null default 0,
  equity_sold numeric(5,2) not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists assets(
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  kind text not null,
  mode text not null check (mode in ('own','rent')),
  price numeric(18,2) not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists ledger(
  id bigserial primary key,
  user_id int not null references users(id) on delete cascade,
  type text not null,
  amount numeric(18,2) not null,
  balance_after numeric(18,2) not null,
  note text,
  created_at timestamptz not null default now()
);
create table if not exists shark_sessions(
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  company_id int,
  pitch jsonb not null,
  offers jsonb not null,
  status text not null default 'open',
  tips jsonb,
  created_at timestamptz not null default now()
);
create table if not exists idem(
  user_id int not null,
  key text not null,
  created_at timestamptz not null default now(),
  primary key(user_id,key)
);
create table if not exists economy(
  id int primary key,
  inflation numeric(12,6) not null default 1,
  crisis_name text,
  crisis_factor numeric(6,3) not null default 1,
  crisis_until timestamptz,
  updated_at timestamptz not null default now()
);
insert into economy(id) values(1) on conflict do nothing;
create index if not exists ledger_user on ledger(user_id,id desc);

-- ---------------------------------------------------------------------------
-- Phase 1: real-time economy, difficulty, split XP/trust, profit distribution
-- ---------------------------------------------------------------------------

-- Difficulty the player picked. Existing accounts default to normal.
alter table users add column if not exists difficulty text not null default 'normal';
alter table users add column if not exists difficulty_changed_at timestamptz;
alter table users add column if not exists difficulty_easier_at timestamptz;

-- Fractional XP that has not yet reached a whole point, so short real-time
-- ticks accumulate instead of being rounded away.
alter table users add column if not exists xp_carry numeric(18,4) not null default 0;

-- Profit distribution, four shares that must always add up to 100.
alter table users add column if not exists dist_owner int not null default 70;
alter table users add column if not exists dist_bonus int not null default 10;
alter table users add column if not exists dist_reserve int not null default 10;
alter table users add column if not exists dist_dev int not null default 10;

-- Highest accrual summary the player has already been shown.
alter table users add column if not exists summary_ack bigint not null default 0;

-- Per-company reserves (absorb losses) and lifetime investor payouts.
alter table companies add column if not exists reserve numeric(18,2) not null default 0;
alter table companies add column if not exists investor_paid numeric(18,2) not null default 0;

-- One row per real-time accrual. This is the audit trail behind the
-- "since your last visit" summary and makes double counting visible.
create table if not exists accruals(
  id bigserial primary key,
  user_id int not null references users(id) on delete cascade,
  from_ts timestamptz not null,
  to_ts timestamptz not null,
  seconds int not null,
  hours numeric(12,4) not null,
  capped boolean not null default false,
  revenue numeric(18,2) not null default 0,
  costs numeric(18,2) not null default 0,
  interest numeric(18,2) not null default 0,
  net numeric(18,2) not null default 0,
  investor_paid numeric(18,2) not null default 0,
  owner_paid numeric(18,2) not null default 0,
  bonus_paid numeric(18,2) not null default 0,
  reserve_added numeric(18,2) not null default 0,
  dev_added numeric(18,2) not null default 0,
  xp_gain int not null default 0,
  trust_delta numeric(6,2) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists accruals_user on accruals(user_id,id desc);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'users_difficulty_chk') then
    alter table users add constraint users_difficulty_chk
      check (difficulty in ('easy','normal','hard')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'users_dist_chk') then
    alter table users add constraint users_dist_chk
      check (dist_owner >= 0 and dist_bonus >= 0 and dist_reserve >= 0 and dist_dev >= 0
             and dist_owner + dist_bonus + dist_reserve + dist_dev = 100) not valid;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Phase 2: company management (staff, branches, factories, pricing, ads),
-- news centre, achievements. All additive and safe to run on every boot.
-- ---------------------------------------------------------------------------

alter table companies add column if not exists price_index numeric(5,3) not null default 1;
alter table companies add column if not exists ad_spend numeric(18,2) not null default 0;
alter table companies add column if not exists peak_profit numeric(18,2) not null default 0;
alter table companies add column if not exists loss_streak int not null default 0;

create table if not exists staff(
  id bigserial primary key,
  company_id int not null references companies(id) on delete cascade,
  user_id int not null references users(id) on delete cascade,
  role text not null,
  salary numeric(18,2) not null,
  hired_at timestamptz not null default now()
);
create index if not exists staff_company on staff(company_id);
create index if not exists staff_user on staff(user_id);

create table if not exists sites(
  id bigserial primary key,
  company_id int not null references companies(id) on delete cascade,
  user_id int not null references users(id) on delete cascade,
  kind text not null check (kind in ('branch','factory')),
  name text not null,
  opened_at timestamptz not null default now()
);
create index if not exists sites_company on sites(company_id);

create table if not exists news(
  id bigserial primary key,
  user_id int not null references users(id) on delete cascade,
  kind text not null,
  tone text not null default 'info',
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists news_user on news(user_id, id desc);

create table if not exists achievements(
  user_id int not null references users(id) on delete cascade,
  code text not null,
  xp_awarded int not null default 0,
  unlocked_at timestamptz not null default now(),
  primary key(user_id, code)
);

-- Legacy companies stored only a headcount. Give each of those workers a row
-- once; afterwards the guard is false because staff rows exist.
insert into staff(company_id, user_id, role, salary)
select c.id, c.user_id, 'worker', 300
from companies c, generate_series(1, c.employees) g
where c.employees > 0
  and not exists (select 1 from staff s where s.company_id = c.id);

-- ---------------------------------------------------------------------------
-- Phase 3: market opportunities (proposals and contracts) and the shark tank
-- rework. Additive only.
-- ---------------------------------------------------------------------------

alter table companies add column if not exists expertise_until timestamptz;
alter table companies add column if not exists expertise_boost numeric(6,3) not null default 1;
alter table companies add column if not exists expansion_boost numeric(6,3) not null default 1;
alter table companies add column if not exists cogs_bonus numeric(6,4) not null default 0;

alter table shark_sessions add column if not exists stage text not null default 'offers';
alter table shark_sessions add column if not exists questions jsonb;
alter table shark_sessions add column if not exists answers jsonb;
alter table shark_sessions add column if not exists ask_type text;
alter table shark_sessions add column if not exists quality numeric(6,3);

create table if not exists proposals(
  id bigserial primary key,
  user_id int not null references users(id) on delete cascade,
  company_id int,
  kind text not null,
  from_name text not null,
  title text not null,
  body text not null,
  terms jsonb not null,
  status text not null default 'open',
  negotiated boolean not null default false,
  expires_at timestamptz not null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists proposals_user on proposals(user_id, status, id desc);

create table if not exists contracts(
  id bigserial primary key,
  user_id int not null references users(id) on delete cascade,
  company_id int,
  proposal_id bigint,
  kind text not null,
  from_name text not null,
  terms jsonb not null,
  status text not null default 'active',
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  paid numeric(18,2) not null default 0,
  breaches int not null default 0,
  finished_at timestamptz
);
create index if not exists contracts_user on contracts(user_id, status);

-- Phase 4 (3D slice): the player's preferred view. Purely a view setting; the
-- economy, companies and everything authoritative stay in the same tables.
alter table users add column if not exists mode text not null default '2d';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'users_mode_chk') then
    alter table users add constraint users_mode_chk check (mode in ('2d','3d')) not valid;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Shark side: the player as the investor. Generated founders are the deal flow;
-- a real member's own pitch also lands here, tagged as a member.
-- ---------------------------------------------------------------------------
create table if not exists shark_settings(
  id int primary key,
  display_name text not null default 'Admin',
  sub_name text not null default 'حسن',
  congrats text not null default 'مبروك! واحد من مطوري اللعبة بقى شريك في مشروعك.'
);
insert into shark_settings(id) values(1) on conflict do nothing;

create table if not exists ventures(
  id serial primary key,
  kind text not null default 'generated',
  user_id int references users(id) on delete cascade,
  company_id int references companies(id) on delete cascade,
  founder text not null,
  name text not null,
  sector text not null,
  value numeric(18,2) not null,
  last_profit numeric(18,2) not null default 0,
  ask_amount numeric(18,2) not null,
  equity_offered numeric(5,2) not null,
  profile text not null default 'safe',
  story text,
  risk numeric(6,3) not null default 0.4,
  status text not null default 'open',
  closes_at timestamptz not null default now() + interval '72 hours',
  created_at timestamptz not null default now()
);
create index if not exists ventures_open on ventures(status, closes_at);

create table if not exists investments(
  id serial primary key,
  shark_user_id int not null references users(id) on delete cascade,
  venture_id int not null references ventures(id) on delete cascade,
  owner_user_id int references users(id) on delete set null,
  company_id int references companies(id) on delete set null,
  founder text not null,
  venture_name text not null,
  sector text not null,
  amount numeric(18,2) not null,
  equity numeric(5,2) not null,
  paid_total numeric(18,2) not null default 0,
  status text not null default 'active',
  created_at timestamptz not null default now()
);
create index if not exists investments_shark on investments(shark_user_id, id desc);
create index if not exists investments_company on investments(company_id);

-- Settlement of a member company's dividend: the estimate made on the shark's
-- clock and the real figure from the member's own clock are kept apart, and the
-- payout is always credit minus what has already been paid, so nothing is paid
-- twice and the real profit wins as soon as it exists.
alter table investments add column if not exists est_total numeric(18,2) not null default 0;
alter table investments add column if not exists real_total numeric(18,2) not null default 0;
alter table investments add column if not exists credit numeric(18,2) not null default 0;
-- What the company was worth when the deal was struck, so the stake's worth can
-- follow the company's value instead of being compared to book value at purchase.
alter table investments add column if not exists value_at_deal numeric(18,2) not null default 0;

-- The panel competes for a deal: one of the four sharks may be willing to take
-- less equity for the same money, and if his offer is worse than theirs the
-- founder takes theirs instead.
alter table ventures add column if not exists rival_name text;
alter table ventures add column if not exists rival_equity numeric(5,2);

-- ---------------------------------------------------------------------------
-- The living market: two named rivals per sector who grow on the world clock, so
-- a company's revenue is its share of a market rather than a number that only
-- ever goes up. Nothing here ever touches the player's own assets.
-- ---------------------------------------------------------------------------
create table if not exists rivals(
  id serial primary key,
  sector text not null,
  name text not null,
  level int not null default 1,
  value numeric(18,2) not null default 80000,
  profit numeric(18,2) not null default 500,
  branches int not null default 0,
  updated_at timestamptz not null default now(),
  unique(sector, name)
);
insert into rivals(sector,name,level,value,profit,branches) values
  ('food','حلويات عبد المعبود',2,190000,900,1),
  ('food','مطاعم الشبراوي',1,95000,520,0),
  ('retail','سوبر ماركت الخير',2,165000,780,1),
  ('retail','بقالة النور',1,88000,430,0),
  ('clothes','بيت الأزياء',2,205000,940,1),
  ('clothes','أقمشة القاضي',1,102000,470,0),
  ('transport','مواصلات النيل',2,240000,1100,1),
  ('transport','شحن سريع',1,120000,560,0),
  ('tech','سوفت وير مصر',2,265000,1250,1),
  ('tech','أبلكيوم',1,130000,610,0),
  ('industry','مصنع العلب',2,320000,1500,1),
  ('industry','حديد الدلتا',1,175000,720,0)
on conflict (sector,name) do nothing;
alter table users add column if not exists market_prev jsonb;
alter table users add column if not exists market_seen jsonb;

-- Every privileged edit of a player's position leaves a record here. Without
-- this, one save on the admin panel can rewrite cash, xp and trust with nothing
-- in the game's own history to explain where the money came from.
create table if not exists admin_edits (
  id bigserial primary key,
  admin_id int,
  target_user_id int,
  table_name text not null,
  row_id int,
  field text not null,
  before_value text,
  after_value text,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists admin_edits_target on admin_edits (target_user_id, id desc);

-- Supply tenders: a contract goes to the highest bidder on a real clock, and
-- the rivals' best offer climbs while the clock runs. The bid is money he pays
-- when he wins, so bidding above what the contract pays is a real loss.
create table if not exists tenders (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  company_id int,
  sector text not null,
  title text not null,
  from_name text not null,
  body text,
  per_hour numeric(18,2) not null,
  duration_hours int not null,
  min_bid numeric(18,2) not null,
  increment numeric(18,2) not null,
  rival_a text,
  rival_b text,
  seed int not null,
  my_bid numeric(18,2),
  closes_at timestamptz not null,
  status text not null default 'open',
  winner text,
  settled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists tenders_user on tenders(user_id, status, closes_at desc);

-- messages from the contact form on the profile page. No readable address and
-- no browser string: the address is only kept as a peppered hash, and only for
-- the rate counter, which is swept after a day.
create table if not exists contact_messages (
  id serial primary key,
  sender text not null,
  message text not null,
  ip_hash text,
  page text,
  created_at timestamptz not null default now()
);
create index if not exists contact_messages_created_idx on contact_messages (created_at desc);
create index if not exists contact_messages_ip_idx on contact_messages (ip_hash, created_at desc);
-- Profile content: the page reads its copy, projects and photos from these
-- tables instead of the files. Seeded once from the site as it was built,
-- so every statement is insert-if-missing and never overwrites an edit.

create table if not exists profile_copy(
  key text not null,
  lang text not null,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (key, lang)
);
create table if not exists profile_projects(
  id serial primary key,
  slug text unique not null,
  sort_order int not null default 0,
  url text not null default '',
  art text not null default 'city',
  color text not null default '#ccebd8',
  external boolean not null default false,
  visible boolean not null default true,
  updated_at timestamptz not null default now()
);
create table if not exists profile_media(
  key text primary key,
  url text not null,
  alt_ar text not null default '',
  alt_en text not null default '',
  updated_at timestamptz not null default now()
);

insert into profile_copy(key,lang,value) values ('title','ar','"HASSAN EL-SAYED"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('nav.home','ar','"الرئيسية"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('nav.about','ar','"من أنا"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('nav.skills','ar','"مهاراتي"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('nav.projects','ar','"مشاريعي"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('nav.contact','ar','"تواصل"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('nav.talk','ar','"تواصل معي"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('nav.menu','ar','"القائمة"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.kicker','ar','"مطوّر ألعاب ومواقع ناشئ من القاهرة"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.name','ar','"حسن السيد"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.subA','ar','"أبني ألعابًا ومواقع،"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.subB','ar','"وأحوّل الأفكار إلى تجارب حقيقية"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.lede','ar','"أنا حسن السيد، طالب في الصف السادس الابتدائي. أتعلم البرمجة وأبني مشاريع يمكنكم تجربتها بأنفسكم، من ألعاب التفكير إلى لعبة محاكاة إدارة الشركات."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.cta1','ar','"استكشف مشاريعي"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.watch','ar','"شاهد المقدمة"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.scroll','ar','"تابع القراءة"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.alt','ar','"حسن السيد"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('stats.projects','ar','"مشاريع"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('stats.skills','ar','"مهارات"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('stats.dreams','ar','"طموح كبير"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('about.kicker','ar','"من أنا"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('about.q1','ar','"من"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('about.q2','ar','"هو حسن؟"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('about.more','ar','"تعرّف إلى مهاراتي"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('about','ar','["أنا حسن، أعيش في القاهرة وعمري اثنا عشر عامًا.","منذ أن كنت في الحادية عشرة من عمري، بدأت أفكر في كيفية إنشاء موقع إلكتروني خاص بي، أستفيد منه في التعلم وتنفيذ أفكاري، وفي كيفية إنجاز أمور كثيرة باستخدام التكنولوجيا.","بدأت رحلتي مع البرمجة بنفسي، وكنت أتعلم بمساعدة الذكاء الاصطناعي، فأجرّب وأكتشف وأتعلم أمورًا جديدة.","ثم بدأت أول خطوة تعليمية منظمة لي من خلال دورة CURVO، فساعدتني على تعلم البرمجة بعمق أكبر وتطوير مهاراتي.","ما زلت في بداية الطريق، لكن لديّ طموحًا كبيرًا لأن أتعلم وأطوّر نفسي، وأحوّل أفكاري إلى مشاريع حقيقية يراها الناس ويستخدمونها.","وهذه مجرد البداية، وما زالت لديّ أفكار كثيرة أرغب في تنفيذها! 🚀"]'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('aboutCards','ar','["برمجة وتطوير","أفكار وابتكار","طموح ونمو"]'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills.kicker','ar','"مهاراتي"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills.h1','ar','"مهارات"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills.h2','ar','"تبني"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills.h3','ar','"المستقبل"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills.note','ar','"أتعلم كل يوم وأطوّر مهاراتي خطوة بعد خطوة."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills.more','ar','"استكشف المشاريع"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills.ring','ar','"متوسط المهارات"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills','ar','[{"name":"HTML","level":82,"glyph":"</>","tint":"#e2453a"},{"name":"CSS","level":68,"glyph":"#","tint":"#3f7fd0"},{"name":"JavaScript","level":51,"glyph":"JS","tint":"#d9a520"},{"name":"Scratch","level":74,"glyph":"S","tint":"#e8823a"},{"name":"حل المشكلات","level":66,"glyph":"?","tint":"#8b5cf6"}]'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('projects.kicker','ar','"مشاريعي"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('projects.h1','ar','"أبرز"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('projects.h2','ar','"مشاريعي"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('projects.note','ar','"جميع المشاريع هنا من صنعي، ويمكنكم تجربتها بأنفسكم."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('projects','ar','{"calc":{"name":"تحدّي الحساب","tag":"ألعاب وتفكير","desc":"سباق قصير مع الأرقام. هل تستطيع حل المسألة؟"},"color":{"name":"معمل الألوان","tag":"ويب","desc":"اضغط مرة وشاهد لونًا جديدًا يظهر أمامك."},"memory":{"name":"لعبة الذاكرة","tag":"ألعاب وتفكير","desc":"اقلب البطاقات وابحث عن كل شكلين متطابقين."},"ebny":{"name":"ابني شركة – EBNY SHERKAH","tag":"استثمار ومحاكاة","desc":"أسّس شركتك، واتخذ قراراتك، وشاهد مدينتك تنمو كل يوم."}}'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('contact.kicker','ar','"تواصل معي"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('contact.h1','ar','"لديك"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('contact.h2','ar','"فكرة؟"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('contact.note','ar','"اكتبها هنا في نموذج الرسائل، وسأقرؤها بنفسي."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('dialog.close','ar','"إغلاق"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.right','ar','"أحسنت! إجابة صحيحة."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.wrong','ar','"اقتربت كثيرًا، حاول مرة أخرى."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.newRound','ar','"مسألة جديدة"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.changeColor','ar','"غيّر اللون"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.foundPair','ar','"وجدت زوجًا متطابقًا!"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.foundAll','ar','"وجدت جميع الأشكال!"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.playAgain','ar','"العب مرة أخرى"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.remember','ar','"حاول أن تتذكر أماكنها."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.flip','ar','"اقلب البطاقة"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('colors.violet','ar','"بنفسجي"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('colors.blue','ar','"أزرق"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('colors.yellow','ar','"أصفر"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('colors.green','ar','"أخضر"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.name','ar','"اسمك"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.message','ar','"رسالتك"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.send','ar','"أرسل الرسالة"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.errName','ar','"اكتب اسمك أولًا."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.errMsg','ar','"اكتب رسالتك أولًا."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.sending','ar','"جارٍ الإرسال…"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.ok','ar','"شكرًا يا {name}! وصلتني رسالتك."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.fail','ar','"تعذّر إرسال الرسالة الآن. حاول مرة أخرى."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.net','ar','"تعذّر الاتصال الآن. حاول مرة أخرى."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('footer.line','ar','"صُنع بحب للكود"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('footer.city','ar','"القاهرة"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('intro.skip','ar','"تخطّي ← عرض الملف الشخصي"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('intro.kicker','ar','"مرحبًا بكم في عالمي"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('intro.h1pre','ar','"أنا"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('intro.name','ar','"حسن السيد"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('intro.sub','ar','"أبني ألعابًا ومواقع، وأحوّل الأفكار إلى تجارب حقيقية"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('intro.bio','ar','"أنا طالب في الصف السادس الابتدائي، أحب البرمجة وألعاب التفكير. هنا أحوّل أفكاري إلى ألعاب وتجارب يمكنكم تجربتها بأنفسكم."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('intro.hint','ar','"اضغط «تخطّي» في أي وقت للدخول مباشرة"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('title','en','"HASSAN EL-SAYED"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('nav.home','en','"Home"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('nav.about','en','"About"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('nav.skills','en','"Skills"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('nav.projects','en','"Projects"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('nav.contact','en','"Contact"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('nav.talk','en','"Let''s Talk"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('nav.menu','en','"Menu"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.kicker','en','"This is Hassan El-Sayed"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.name','en','"Hassan"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.subA','en','"A Young Developer &"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.subB','en','"Dreamer"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.lede','en','"In 6th grade he tried hard to pass but failed. He didn''t give up, and in the end he passed, and he wanted to share his success with you."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.cta1','en','"Explore My Work"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.watch','en','"Watch Intro"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.scroll','en','"Scroll Down"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('hero.alt','en','"Hassan El-Sayed"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('stats.projects','en','"Projects"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('stats.skills','en','"Skills"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('stats.dreams','en','"Big Dreams"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('about.kicker','en','"About me"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('about.q1','en','"Who"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('about.q2','en','"Am I?"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('about.more','en','"Learn More"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('about','en','["Look, I''m Hassan, a kid living in Cairo, and I''m 12 years old.","When I was 11, I started thinking about how I could build a website of my own, use it to learn and to carry out my ideas, and how I could do a lot of things with technology.","I started my programming journey on my own, learning with help from AI, trying things out, discovering and learning new stuff.","Then I took my first organised learning step with the CURVO course, and that helped me start learning programming more deeply and improve my skills.","I''m still at the start of the road, but I have a big ambition to learn, improve myself, and turn my ideas into real projects that people see and use.","And this is just the beginning, I still have so many ideas I want to build! 🚀"]'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('aboutCards','en','["Coding & Development","Creativity & Innovation","Ambition & Growth"]'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills.kicker','en','"My skills"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills.h1','en','"Skills"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills.h2','en','"That Build the"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills.h3','en','"Future"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills.note','en','"I keep learning every day and improving step by step."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills.more','en','"Explore More"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills.ring','en','"Skills Progress"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('skills','en','[{"name":"HTML","level":82,"glyph":"</>","tint":"#e2453a"},{"name":"CSS","level":68,"glyph":"#","tint":"#3f7fd0"},{"name":"JavaScript","level":51,"glyph":"JS","tint":"#d9a520"},{"name":"Scratch","level":74,"glyph":"S","tint":"#e8823a"},{"name":"Problem solving","level":66,"glyph":"?","tint":"#8b5cf6"}]'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('projects.kicker','en','"My projects"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('projects.h1','en','"My Amazing"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('projects.h2','en','"Projects"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('projects.note','en','"Everything here is built by me, and you can try it yourself."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('projects','en','{"calc":{"name":"Number Challenge","tag":"Games & thinking","desc":"A small race with numbers. Can you solve it?"},"color":{"name":"Color Lab","tag":"Web","desc":"One tap and a new color shows up in front of you."},"memory":{"name":"Memory Game","tag":"Games & thinking","desc":"Flip the cards and find every matching pair."},"ebny":{"name":"EBNY SHERKAH","tag":"Investment & simulation","desc":"Open your company, make your decisions, and watch your city grow every day."}}'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('contact.kicker','en','"Let''s talk"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('contact.h1','en','"Got an"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('contact.h2','en','"Idea?"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('contact.note','en','"Write it in the message box and I''ll read it myself."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('dialog.close','en','"Close"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.right','en','"Nice! That''s right."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.wrong','en','"Close. Try again."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.newRound','en','"New problem"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.changeColor','en','"Change color"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.foundPair','en','"You found a pair!"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.foundAll','en','"You found every pair!"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.playAgain','en','"Play again"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.remember','en','"Try to remember where they are."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('demo.flip','en','"Flip card"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('colors.violet','en','"Violet"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('colors.blue','en','"Blue"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('colors.yellow','en','"Yellow"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('colors.green','en','"Green"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.name','en','"Your name"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.message','en','"Your message"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.send','en','"Send message"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.errName','en','"Type your name first."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.errMsg','en','"Type your message first."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.sending','en','"Sending…"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.ok','en','"Thanks {name}! Your message arrived."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.fail','en','"I can''t send the message right now. Try again."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('form.net','en','"The connection isn''t cooperating. Try again."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('footer.line','en','"Made with love for code"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('footer.city','en','"Cairo"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('intro.skip','en','"Skip → See the profile"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('intro.kicker','en','"Welcome to my world"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('intro.h1pre','en','"I''m"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('intro.name','en','"Hassan"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('intro.sub','en','"A Young Developer & Dreamer"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('intro.bio','en','"A 6th-grade student who loves coding and thinking games. This is where I turn my ideas into games and experiments you can try yourself."'::jsonb) on conflict (key,lang) do nothing;
insert into profile_copy(key,lang,value) values ('intro.hint','en','"Tap «Skip» any time to go straight in"'::jsonb) on conflict (key,lang) do nothing;
insert into profile_projects(slug,sort_order,url,art,color,external) values ('ebny',0,'','city','#ccebd8',true) on conflict (slug) do nothing;
insert into profile_projects(slug,sort_order,url,art,color,external) values ('calc',1,'','calc','#c0dbff',false) on conflict (slug) do nothing;
insert into profile_projects(slug,sort_order,url,art,color,external) values ('color',2,'','color','#e0cdf4',false) on conflict (slug) do nothing;
insert into profile_projects(slug,sort_order,url,art,color,external) values ('memory',3,'','memory','#ffe396',false) on conflict (slug) do nothing;
insert into profile_media(key,url,alt_ar,alt_en) values ('portrait','portrait.webp','حسن السيد','Hassan El-Sayed') on conflict (key) do nothing;
