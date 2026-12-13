import fs from 'node:fs'; import pg from 'pg';
const env = Object.fromEntries(fs.readFileSync('/home/sandbox/ebny/.env.local','utf8').split('\n').filter(l=>l.includes('=')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i).trim(), l.slice(i+1).trim().replace(/^["']|["']$/g,'')];}));
const p = new pg.Pool({ connectionString: env.DATABASE_URL, ssl:{rejectUnauthorized:false} });
const q = async (s,a)=>(await p.query(s,a)).rows;
console.log('user6 ledger:', JSON.stringify(await q('select type,amount,balance_after,note,created_at from ledger where user_id=6 order by id')));
console.log('user6 accruals:', JSON.stringify(await q('select id,seconds,hours,capped,revenue,costs,net,from_ts,to_ts from accruals where user_id=6 order by id')));
console.log('user6 assets:', JSON.stringify(await q('select kind,mode,price from assets where user_id=6')));
console.log('user6 companies:', JSON.stringify(await q('select id,name,sector,level,employees,invested,value,last_profit,created_at from companies where user_id=6')));
await p.end();
