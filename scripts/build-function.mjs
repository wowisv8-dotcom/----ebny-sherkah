// Assembles dist/fn for the Neon Function: the Express app, its schema, the
// static frontend, the fetch entry, and only the runtime dependencies.
import { rm, mkdir, cp, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const out = 'dist/fn';
await rm('dist', { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp('server.js', `${out}/server.js`);
await cp('schema.sql', `${out}/schema.sql`);
await cp('public', `${out}/public`, { recursive: true });
await cp('function/index.mjs', `${out}/index.mjs`);
await writeFile(`${out}/package.json`, JSON.stringify({
  name: 'ebny-function',
  private: true,
  version: '0.0.0',
  dependencies: {
    bcryptjs: '^2.4.3',
    'cookie-parser': '^1.4.6',
    express: '^4.19.2',
    'express-rate-limit': '^7.4.0',
    helmet: '^7.1.0',
    jsonwebtoken: '^9.0.2',
    pg: '^8.12.0',
  },
}, null, 2));
execFileSync('npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], { cwd: out, stdio: 'inherit' });
console.log('built', out);
