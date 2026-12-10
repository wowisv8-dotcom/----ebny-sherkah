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
