// Local dev server: serves public/ and dispatches /api/* to the same handler
// modules Vercel runs, so what is tested here is what deploys.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

function shim(req, res) {
  const u = new URL(req.url, 'http://localhost');
  req.query = Object.fromEntries(u.searchParams);
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); return res; };
  res.send = (s) => { res.end(String(s)); return res; };
  const origEnd = res.end.bind(res);
  res.end = (...a) => origEnd(...a);
  return u;
}

const server = http.createServer(async (req, res) => {
  const u = shim(req, res);
  let p = u.pathname;

  if (p.startsWith('/api/')) {
    const file = path.join(here, `${p}.js`);
    if (!existsSync(file)) return res.status(404).json({ error: `no route ${p}` });
    if (req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const raw = Buffer.concat(chunks).toString();
      try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = {}; }
    }
    try {
      const mod = await import(`${file}?t=${Date.now()}`);
      await mod.default(req, res);
    } catch (err) {
      console.error(`[api ${p}]`, err);
      if (!res.headersSent) res.status(500).json({ error: String(err.message || err) });
      else res.end();
    }
    return;
  }

  if (p === '/') p = '/index.html';
  const file = path.join(here, 'public', p);
  if (!existsSync(file)) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream');
  res.end(await readFile(file));
});

const PORT = process.env.PORT || 3300;
server.listen(PORT, () => console.log(`nammakam dev on http://localhost:${PORT}`));
