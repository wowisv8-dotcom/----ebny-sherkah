// Test-only: add a company of a given sector to a user by email.
import fs from 'node:fs';
import pg from 'pg';

const env = Object.fromEntries(
  fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n').filter(l => l.includes('=') && !l.trim().startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; })
);
const pool = new pg.Pool({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const [email, sector, name] = process.argv.slice(2);
const u = (await pool.query('select id from users where email=$1', [email])).rows[0];
if (!u) { console.log('no user'); process.exit(1); }
const r = await pool.query(
  `insert into companies (user_id, name, sector, level, employees, invested, value, last_profit)
   values ($1,$2,$3,1,2,40000,40000,900) returning id,name,sector`,
  [u.id, name || 'شركة تجريبية', sector || 'tech']
);
console.log('company:', JSON.stringify(r.rows[0]));
await pool.end();
