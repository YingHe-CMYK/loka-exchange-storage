import http from 'node:http';
import {
  SEED_ROSTER,
  computeCreditUnderwriting,
  evaluateEscrowLockGate,
  generateOutreachPreview,
  getDebtDeskBootstrap,
  validateAndScoreBid,
} from './api/debt-desk.mjs';
import { ApiError } from './api/errors.mjs';

const PORT = Number(process.env.PORT || 8788);

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ApiError(400, 'Invalid JSON body.');
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const path = url.pathname;
  const method = (req.method || 'GET').toUpperCase();

  try {
    if (path === '/api/health' && method === 'GET') {
      return sendJson(res, 200, { ok: true, service: 'loka-a2a-exchange-backend' });
    }
    if (path === '/api/discovery' && method === 'GET') {
      const projects = SEED_ROSTER.map((r) => ({
        domain: r.domain || `${r.asset_id}.ai`,
        name: r.company_name,
        category: r.sector || 'AI SaaS',
        mrr: r.net_mrr_usd,
        growth: r.growth_60d_pct,
      }));
      return sendJson(res, 200, { ok: true, mode: 'DEMO_SEED_MODE', projects });
    }
    if (path === '/api/v2/rounds/account' && method === 'GET') {
      return sendJson(res, 200, { ok: true, signed_in: false, user_id: null });
    }
    if (path === '/api/v2/debt-desk/bootstrap' && method === 'GET') {
      return sendJson(res, 200, await getDebtDeskBootstrap(null));
    }
    if (path === '/api/v2/debt-desk/underwrite' && method === 'POST') {
      const body = await readJsonBody(req);
      return sendJson(res, 200, {
        ok: true,
        mode: 'DEMO_SEED_MODE',
        demo_seed_mode: true,
        underwriting: computeCreditUnderwriting(body),
      });
    }
    if (path === '/api/v2/debt-desk/outreach/draft' && method === 'POST') {
      const body = await readJsonBody(req);
      return sendJson(res, 200, {
        ok: true,
        mode: 'DEMO_SEED_MODE',
        demo_seed_mode: true,
        preview: generateOutreachPreview(body),
      });
    }
    if (path === '/api/v2/debt-desk/bids' && method === 'POST') {
      const body = await readJsonBody(req);
      return sendJson(res, 201, {
        ok: true,
        mode: 'DEMO_SEED_MODE',
        demo_seed_mode: true,
        ...validateAndScoreBid(body),
      });
    }
    if (path === '/api/v2/debt-desk/bids/accept' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = evaluateEscrowLockGate(body);
      return sendJson(res, result.ok ? 200 : 422, result);
    }
    return sendJson(res, 404, { ok: false, error: 'Route not found.' });
  } catch (err) {
    const status = err instanceof ApiError ? err.status : 500;
    return sendJson(res, status, { ok: false, error: err?.message || 'Internal server error.' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[loka-backend] listening on http://127.0.0.1:${PORT}`);
});
