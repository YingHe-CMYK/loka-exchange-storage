#!/usr/bin/env node
// Local-only Staging Test Frontend & Same-Origin Proxy for Loka Exchange Cloud Staging.
// Binds strictly to 127.0.0.1:4888. Reads LOKA_STAGING_LOGIN_KEY server-side from
// ~/.config/loka/staging-proxy.env and NEVER exposes it to browser JS.

import http from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const STATIC_FILES = {
  '/': { file: 'index.html', mime: 'text/html; charset=utf-8' },
  '/index.html': { file: 'index.html', mime: 'text/html; charset=utf-8' },
  '/style.css': { file: 'style.css', mime: 'text/css; charset=utf-8' },
  '/app.js': { file: 'app.js', mime: 'application/javascript; charset=utf-8' },
};

export function loadStagingProxyConfig(env = process.env) {
  let apiUrl = env.LOKA_STAGING_API_URL || '';
  let loginKey = env.LOKA_STAGING_LOGIN_KEY || '';
  const envFile = join(homedir(), '.config/loka/staging-proxy.env');
  if ((!apiUrl || !loginKey) && existsSync(envFile)) {
    for (const line of readFileSync(envFile, 'utf8').split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx <= 0) continue;
      const k = trimmed.slice(0, idx).trim();
      const v = trimmed.slice(idx + 1).trim();
      if (k === 'LOKA_STAGING_API_URL' && !apiUrl) apiUrl = v;
      if (k === 'LOKA_STAGING_LOGIN_KEY' && !loginKey) loginKey = v;
    }
  }
  if (!apiUrl || !/^https:\/\/[a-z0-9.-]+/i.test(apiUrl)) {
    throw new Error('Missing valid HTTPS LOKA_STAGING_API_URL (check ~/.config/loka/staging-proxy.env).');
  }
  if (/exchange\.loka\.cash/i.test(apiUrl)) {
    throw new Error('Refusing to proxy Staging UI to production exchange.loka.cash.');
  }
  return { apiUrl: apiUrl.replace(/\/+$/, ''), loginKey };
}

export function startStagingFrontendServer({
  port = Number(process.env.LOKA_STAGING_UI_PORT || 4888),
  config = loadStagingProxyConfig(),
} = {}) {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);

      // Serve static UI assets
      if (req.method === 'GET' && Object.hasOwn(STATIC_FILES, url.pathname)) {
        const asset = STATIC_FILES[url.pathname];
        const body = readFileSync(join(HERE, asset.file));
        res.writeHead(200, {
          'Content-Type': asset.mime,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'DENY',
          'Content-Length': String(body.byteLength),
        });
        res.end(body);
        return;
      }

      // Same-origin proxy to Cloudflare Staging Worker (/health and /api/*)
      if (url.pathname === '/health' || url.pathname.startsWith('/api/')) {
        if (!['GET', 'POST'].includes(req.method || '')) {
          res.writeHead(405, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Method not allowed.' }));
          return;
        }

        let bodyBuf;
        if (req.method === 'POST') {
          const chunks = [];
          let total = 0;
          for await (const c of req) {
            total += c.length;
            if (total > 512_000) {
              res.writeHead(413, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'Payload too large.' }));
              return;
            }
            chunks.push(c);
          }
          bodyBuf = Buffer.concat(chunks);
        }

        const headers = {
          Accept: 'application/json',
        };
        if (req.headers.authorization) headers.Authorization = req.headers.authorization;
        if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type'];
        // Attach staging login key ONLY server-side for /api/staging/* routes
        if (url.pathname.startsWith('/api/staging/') && config.loginKey) {
          headers['X-Loka-Staging-Key'] = config.loginKey;
        }

        const upstream = await fetch(`${config.apiUrl}${url.pathname}${url.search}`, {
          method: req.method,
          headers,
          ...(bodyBuf ? { body: bodyBuf } : {}),
        });
        const upstreamText = await upstream.text();
        res.writeHead(upstream.status, {
          'Content-Type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(upstreamText);
        return;
      }

      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found.' }));
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Staging proxy request failed.', detail: String(err?.message || '') }));
    }
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      resolve({
        server,
        port: server.address().port,
        apiUrl: config.apiUrl,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const srv = await startStagingFrontendServer();
  console.log(`Loka Staging 联调控制台已启动: http://127.0.0.1:${srv.port}/ -> ${srv.apiUrl}`);
}
