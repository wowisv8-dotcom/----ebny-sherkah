import fs from 'node:fs';
import pg from 'pg';
const env = Object.fromEntries(fs.readFileSync('/home/sandbox/ebny/.env.local', 'utf8').split('\n').filter(l => l.includes('=')).map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; }));
const p = new pg.Pool({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const q = async (s, a) => (await p.query(s, a)).rows;
const [cmd, email, arg] = process.argv.slice(2);
if (cmd === 'boost') {
  console.log('boosted:', JSON.stringify(await q("update companies set last_profit=800, value=60000, peak_profit=800, invested=40000 where user_id=(select id from users where email=$1) returning id,value,last_profit", [email])));
} else if (cmd === 'mkprop') {
  const kind = arg || 'partnership';
  const terms = kind === 'investment' ? { amount: 15000, equity: 10, durationHours: 0 } : { revBoost: 1.1, durationHours: 48, upfront: 2000 };
  console.log('proposal:', JSON.stringify(await q("insert into proposals(user_id,company_id,kind,from_name,title,body,terms,expires_at) select u.id, c.id, $2, 'شركة النيل', 'عرض تجربة', 'جسم العرض', $3, now() + interval '24 hours' from users u join companies c on c.user_id=u.id where u.email=$1 returning id", [email, kind, JSON.stringify(terms)])));
} else if (cmd === 'show') {
  const u = (await q('select id,trust,xp,cash from users where email=$1', [email]))[0];
  console.log('user:', JSON.stringify(u));
  console.log('proposals:', JSON.stringify(await q('select id,kind,status,terms from proposals where user_id=$1 order by id', [u.id])));
  console.log('contracts:', JSON.stringify(await q('select id,kind,status,ends_at,paid,breaches from contracts where user_id=$1 order by id', [u.id])));
  console.log('shark:', JSON.stringify(await q('select id,stage,status,quality,ask_type from shark_sessions where user_id=$1 order by id desc limit 2', [u.id])));
  console.log('news:', JSON.stringify(await q('select kind,tone,title from news where user_id=$1 order by id desc limit 6', [u.id])));
}
await p.end();
