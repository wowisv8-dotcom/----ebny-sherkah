// Test-only: give a user owned assets (cars, villa, palace).
import fs from 'node:fs';
import pg from 'pg';

const env = Object.fromEntries(
  fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n').filter(l => l.includes('=') && !l.trim().startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; })
);
const pool = new pg.Pool({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const [email, ...kinds] = process.argv.slice(2);
const u = (await pool.query('select id from users where email=$1', [email])).rows[0];
if (!u) { console.log('no user'); process.exit(1); }
const price = { apartment: 900000, car: 450000, villa: 2500000, palace: 20000000 };
for (const k of kinds) {
  await pool.query("insert into assets(user_id,kind,mode,price) values($1,$2,'own',$3)", [u.id, k, price[k] || 0]);
}
const r = await pool.query('select kind,count(*)::int n from assets where user_id=$1 group by 1 order by 1', [u.id]);
console.log('assets:', JSON.stringify(r.rows));
await pool.end();
