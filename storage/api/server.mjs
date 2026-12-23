#!/usr/bin/env node
// Local-only HTTP server for testing storage/api against an isolated PostgreSQL
// test database. Always binds to 127.0.0.1 and refuses production databases.

import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { createGuardedPool } from '../postgres/client.mjs';
import { defaultTestDatabaseUrl } from '../postgres/guard.mjs';
import { createExchangeRouter } from './compat-router.mjs';
import { startBackgroundMatchingLoop } from './matching-runner.mjs';

export function startLocalApiServer({
  port = Number(process.env.LOKA_PG_API_PORT || 4899),
  connectionString = defaultTestDatabaseUrl(),
  allowLocalWebhook = process.env.LOKA_ALLOW_LOCAL_WEBHOOK === '1',
  enableBackgroundMatching = process.env.LOKA_ENABLE_BG_MATCHING === '1',
  matchingIntervalMs = Number(process.env.LOKA_BG_MATCHING_INTERVAL_MS || 60_000),
  transports = {},
} = {}) {
  const pool = createGuardedPool(connectionString);
  const route = createExchangeRouter(pool, { allowLocalWebhook, transports });
  const bgLoop = enableBackgroundMatching
    ? startBackgroundMatchingLoop(pool, { intervalMs: matchingIntervalMs, transports, allowLocalWebhook })
    : null;

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    let body = null;
    if (req.method === 'POST') {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 512_000) {
          res.writeHead(413, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Payload too large.' }));
          return;
        }
        chunks.push(chunk);
      }
      if (chunks.length > 0) {
        try {
          body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid JSON.' }));
          return;
        }
      }
    }

    const reply = await route({
      method: req.method,
      path: url.pathname,
      headers: req.headers,
      body,
      query: Object.fromEntries(url.searchParams),
    });

    res.writeHead(reply.status, reply.headers);
    res.end(JSON.stringify(reply.body));
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      resolve({
        server,
        pool,
        port: server.address().port,
        close: async () => {
          bgLoop?.stop();
          await new Promise((r) => server.close(r));
          await pool.end();
        },
        bgLoop,
      });
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const instance = await startLocalApiServer();
  console.log(`Loka PostgreSQL local API listening on http://127.0.0.1:${instance.port} (${instance.pool.lokaTarget.maskedUrl})`);
}
