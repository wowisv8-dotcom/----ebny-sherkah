// Neon Functions entry: a fetch handler in front of the Express app.
// The app listens on a loopback port inside this process and each request is
// proxied to it, so Express, cookies, bodies and streaming behave exactly as
// they do on a normal server.
import http from 'node:http';
import { createRequire } from 'node:module';

process.env.EBNY_NO_LISTEN = '1';
const require = createRequire(import.meta.url);
const app = require('./server.js');

const server = http.createServer(app);
let portPromise;
function localPort() {
  portPromise ||= new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
  return portPromise;
}

export default {
  async fetch(request) {
    await app.ready();
    const port = await localPort();
    const url = new URL(request.url);
    const headers = new Headers(request.headers);
    headers.delete('host');

    const init = { method: request.method, headers, redirect: 'manual' };
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      init.body = Buffer.from(await request.arrayBuffer());
    }

    const upstream = await fetch(`http://127.0.0.1:${port}${url.pathname}${url.search}`, init);

    const out = new Headers();
    upstream.headers.forEach((value, key) => {
      if (key === 'set-cookie' || key === 'content-length' || key === 'transfer-encoding') return;
      out.append(key, value);
    });
    for (const cookie of upstream.headers.getSetCookie?.() ?? []) out.append('set-cookie', cookie);

    return new Response(upstream.body, { status: upstream.status, headers: out });
  },
};

// deploy probe 1797146199
