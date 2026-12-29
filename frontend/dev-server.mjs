import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PORT = Number(process.env.PORT || 4173);
const API_ORIGIN = process.env.BACKEND_ORIGIN || 'https://exchange.loka.cash';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const ROUTES = {
  '/': 'match.html',
  '/match': 'match.html',
  '/match/': 'match.html',
  '/debt-desk': 'debt-desk.html',
  '/debt-desk/': 'debt-desk.html',
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const path = url.pathname;

  if (path.startsWith('/api/') || path === '/company-contacts.json') {
    try {
      const target = new URL(path + url.search, API_ORIGIN);
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const upstream = await fetch(target, {
        method: req.method,
        headers: {
          Accept: 'application/json',
          ...(req.headers['content-type'] ? { 'Content-Type': req.headers['content-type'] } : {}),
        },
        ...(chunks.length ? { body: Buffer.concat(chunks) } : {}),
      });
      res.writeHead(upstream.status, {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
      });
      res.end(Buffer.from(await upstream.arrayBuffer()));
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Upstream proxy error', detail: err?.message }));
    }
    return;
  }

  const mapped = ROUTES[path] || (path.startsWith('/debt-desk/') ? 'debt-desk.html' : path.replace(/^\/+/, ''));
  const filePath = resolve(HERE, mapped);
  if (!filePath.startsWith(HERE)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const content = await readFile(filePath);
    res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
    res.end(content);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[loka-frontend] http://127.0.0.1:${PORT}/match  (API -> ${API_ORIGIN})`);
});
