// Test-only helpers. Runs SQL against the database named in .env.local.
import fs from 'node:fs';
import pg from 'pg';

const env = Object.fromEntries(
  fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n').filter(l => l.includes('=') && !l.trim().startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; })
);
const pool = new pg.Pool({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const q = async (s, a) => (await pool.query(s, a)).rows;

const [cmd, email, arg] = process.argv.slice(2);
if (cmd === 'setequity') {
  const r = await q('update companies set equity_sold=$1 where user_id=(select id from users where email=$2) returning id,equity_sold', [Number(arg), email]);
  console.log('set equity:', JSON.stringify(r));
} else if (cmd === 'audit') {
  const u = (await q('select id,cash,xp,xp_carry,trust,difficulty,dist_owner,dist_bonus,dist_reserve,dist_dev,summary_ack from users where email=$1', [email]))[0];
  console.log('user:', JSON.stringify(u));
  console.log('accruals:', JSON.stringify(await q('select id,seconds,hours,capped,revenue,costs,interest,net,investor_paid,owner_paid,bonus_paid,reserve_added,dev_added,xp_gain,trust_delta from accruals where user_id=$1 order by id', [u.id])));
  console.log('companies:', JSON.stringify(await q('select id,level,employees,invested,value,last_profit,equity_sold,reserve,investor_paid from companies where user_id=$1', [u.id])));
  console.log('ledger:', JSON.stringify(await q('select type,amount,balance_after,note from ledger where user_id=$1 order by id', [u.id])));
} else if (cmd === 'schema') {
  const sql = fs.readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
  await pool.query(sql); console.log('schema run #1: ok');
  await pool.query(sql); console.log('schema run #2 (idempotent): ok');
  console.log('tables:', (await q("select table_name from information_schema.tables where table_schema='public' order by 1")).map(r => r.table_name).join(','));
  console.log('constraints:', (await q("select conname from pg_constraint where conname in ('users_difficulty_chk','users_dist_chk') order by 1")).map(r => r.conname).join(','));
  console.log('users:', JSON.stringify(await q('select id,username,email,cash,xp,trust,difficulty,last_tick from users order by id')));
  console.log('assets:', JSON.stringify(await q('select id,user_id,kind,mode,price from assets')));
  console.log('accruals:', (await q('select count(*)::int n from accruals'))[0].n);
} else if (cmd === 'shift') {
  const h = Number(arg);
  const r = await q("update users set last_tick = now() + make_interval(mins => $1) where email=$2 returning id,last_tick", [Math.round(h * 60), email]);
  console.log('shifted:', JSON.stringify(r));
} else if (cmd === 'cleanup') {
  const r = await q("delete from users where email like 'p%@example.com' returning id");
  await q("delete from idem where user_id not in (select id from users)");
  console.log('deleted test users:', r.length);
} else if (cmd === 'all') {
  console.log('users:', JSON.stringify(await q('select id,username,email,cash,xp,trust,difficulty,last_tick from users order by id')));
  console.log('counts:', JSON.stringify(await q('select (select count(*) from users) u,(select count(*) from companies) c,(select count(*) from accruals) a,(select count(*) from ledger) l')));
}
await pool.end();
