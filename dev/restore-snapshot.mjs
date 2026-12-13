// Restore an account from a row in account_snapshots (see snapshots of user 6, 2026-12-13).
// Usage: node dev/restore-snapshot.mjs <snapshot_id> [--commit]
// Without --commit it runs inside a transaction, prints what it would restore, and rolls back.
import fs from 'node:fs';
const env = Object.fromEntries(fs.readFileSync('/home/sandbox/ebny/.env.local','utf8').split('\n').filter(l=>l.includes('=')&&!l.trim().startsWith('#')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i).trim(),l.slice(i+1).trim().replace(/^["']|["']$/g,'')];}));
const pg = (await import('/home/sandbox/ebny/dist/fn/node_modules/pg/lib/index.js')).default;
const db = new pg.Client({ connectionString: env.DATABASE_URL_UNPOOLED || env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await db.connect();
const id = Number(process.argv[2]);
const commit = process.argv.includes('--commit');
const row = (await db.query('select user_id,payload from account_snapshots where id=$1', [id])).rows[0];
if (!row) { console.log('no such snapshot'); process.exit(1); }
const p = row.payload;
// parents before children
const order = ['users','companies','sites','staff','assets','accruals','contracts','proposals','shark_sessions','ventures','investments','ledger','news','achievements','idem'];
await db.query('begin');
try {
  if (p.user) {
    const cols = Object.keys(p.user);
    const ph = cols.map((_, i) => '$' + (i + 1)).join(',');
    const upd = cols.filter(c => c !== 'id' && c !== 'created_at').map(c => `${c}=excluded.${c}`).join(',');
    await db.query(`insert into users (${cols.join(',')}) values (${ph}) on conflict (id) do update set ${upd}`, cols.map(c => p.user[c]));
    console.log('restored users 1');
  }
  for (const t of order) {
    const rows = (p.tables && p.tables[t]) || [];
    const types = Object.fromEntries((await db.query("select column_name,udt_name from information_schema.columns where table_name=$1", [t])).rows.map(x => [x.column_name, x.udt_name]));
    for (const r of rows) {
      const cols = Object.keys(r);
      const vals = cols.map(c => {
        const v = r[c];
        const ty = types[c] || '';
        if (v !== null && typeof v === 'object' && (ty === 'json' || ty === 'jsonb')) return JSON.stringify(v);
        return v;
      });
      const ph = cols.map((_, i) => '$' + (i + 1)).join(',');
      if (cols.includes('id')) {
        const upd = cols.filter(c => c !== 'id' && c !== 'created_at').map(c => `${c}=excluded.${c}`).join(',');
        await db.query(`insert into ${t} (${cols.join(',')}) values (${ph}) on conflict (id) do update set ${upd}`, vals);
      } else {
        await db.query(`insert into ${t} (${cols.join(',')}) values (${ph}) on conflict do nothing`, vals);
      }
    }
    if (rows.length) console.log('restored', t, rows.length);
  }
  // put the sequences back above the restored ids so new inserts do not collide
  for (const t of ['companies','assets','accruals','contracts','proposals','shark_sessions','ventures','investments','ledger','news','idem','account_snapshots']) {
    const has = (await db.query("select 1 from information_schema.columns where table_name=$1 and column_name='id'", [t])).rows.length;
    if (!has) continue;
    await db.query(`select setval(pg_get_serial_sequence('${t}','id'), coalesce((select max(id) from ${t}), 1))`);
  }
  const check = (await db.query('select cash,xp,trust,(select count(*)::int from companies where user_id=$1) comps from users where id=$1', [p.user.id])).rows[0];
  console.log('restored user:', JSON.stringify(check));
  if (commit) { await db.query('commit'); console.log('COMMITTED'); }
  else { await db.query('rollback'); console.log('rolled back (dry run)'); }
} catch (e) { await db.query('rollback'); console.log('FAILED, rolled back:', e.message); process.exit(1); }
await db.end();
