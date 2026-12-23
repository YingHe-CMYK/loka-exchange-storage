#!/usr/bin/env node
// Full-Stack Isolated Public Demo Server for Loka Cash Flow Exchange.
//
// Serves:
//   - `/`           : The real AI-Native Cash Flow Exchange homepage with
//                     seamless conversational Agent buy/sell/matching integrated
//                     into the "Automatic matching" box (zero backend friction).
//   - `/admin`      : Research verification & audit console (verify cash flow,
//                     inspect offline webhook receipts, reset isolated demo DB).
//   - `/api/rounds/*`, `/api/v2/*`, `/api/discovery`, `/api/valuations`, etc.
//
// Safety:
//   - Strictly connects ONLY to local isolated Docker PostgreSQL database
//     `loka_agent_matching_demo_local` (enforced by storage/postgres/guard.mjs).
//   - Never touches production exchange.loka.cash, .demo.sqlite, or .market.sqlite.
//   - Never contacts real companies or founders.

import http from 'node:http';
import { createHmac, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGuardedPool } from '../postgres/client.mjs';
import { dropDatabase, ensureDatabase, ensureUp } from '../postgres/docker-pg.mjs';
import { runMigrations } from '../postgres/migrate.mjs';
import {
  authenticateToken,
  createSession,
  ensureUser,
  extractSessionToken,
  registerStaffOperator,
} from '../api/auth.mjs';
import {
  createMatchMandate,
  submitListingCashflow,
  upsertCompanyVerification,
  verifyListingCashflow,
} from '../api/agent-matching.mjs';
import { publishListing } from '../api/deals.mjs';
import { createExchangeRouter } from '../api/compat-router.mjs';
import { startBackgroundMatchingLoop } from '../api/matching-runner.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '../..');
const WEB_DIR = join(REPO_ROOT, 'web');
const PRIVATE_DETAILS_DIR = join(REPO_ROOT, 'private', 'details');
const ADMIN_HTML = readFileSync(join(HERE, 'index.html'), 'utf8');
const DISCOVERY_DATA = JSON.parse(readFileSync(join(WEB_DIR, 'discovery.json'), 'utf8'));
const DISCOVERY_BY_DOMAIN = new Map(
  (DISCOVERY_DATA.projects || []).map((p) => [String(p.domain || '').toLowerCase(), p])
);

const DEMO_DB = 'loka_agent_matching_demo_local';
const PORT = Number(process.env.LOKA_DEMO_PORT || 4899);
const HOST = process.env.LOKA_DEMO_HOST || '0.0.0.0';
const DEMO_WEBHOOK_SECRET = 'demo_webhook_signing_secret_2026';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.csv': 'text/csv; charset=utf-8',
  '.riv': 'application/octet-stream',
};

let pool = null;
let route = null;
let bgLoop = null;
let demoAccounts = null;
const webhookInbox = [];

function buildHomepageHtml(workspaceScope = 'loka-demo-visitor-') {
  let html = readFileSync(join(WEB_DIR, 'index.html'), 'utf8');
  html = html.replace('data-workspace="loka-market-"', `data-workspace="${workspaceScope}"`);
  const bridgeTags =
    '<link rel="stylesheet" href="/agent-conversational-bridge.css">' +
    '<script defer src="/agent-conversational-bridge.js"></script>';
  if (html.includes('<script src="/market.js')) {
    html = html.replace('<script src="/market.js', bridgeTags + '<script src="/market.js');
  } else {
    html += bridgeTags;
  }
  return html;
}

function serveWebStatic(res, reqPath) {
  const cleanRel = decodeURIComponent(reqPath).replace(/^\/+/, '');
  if (!cleanRel || cleanRel.includes('..') || cleanRel.includes('\0')) return false;
  const fullPath = resolve(WEB_DIR, cleanRel);
  if (!fullPath.startsWith(WEB_DIR + '/') || !existsSync(fullPath)) return false;
  const st = statSync(fullPath);
  if (!st.isFile()) return false;
  const ext = extname(fullPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=300',
  });
  res.end(readFileSync(fullPath));
  return true;
}

function serveCompanyIcon(res, domainRaw) {
  const domain = decodeURIComponent(domainRaw || '').trim().toLowerCase();
  if (!domain || domain.includes('/') || domain.includes('..')) {
    res.writeHead(404);
    res.end();
    return;
  }
  const logoDir = join(WEB_DIR, 'logos', domain);
  for (const candidate of [
    join(logoDir, 'icon.png'),
    join(logoDir, 'icon.svg'),
    join(logoDir, 'icon.webp'),
    join(logoDir, 'icon.jpg'),
    join(logoDir, 'favicon.png'),
    join(logoDir, 'favicon.ico'),
  ]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      const ext = extname(candidate).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'image/png', 'Cache-Control': 'public, max-age=3600' });
      res.end(readFileSync(candidate));
      return;
    }
  }
  res.writeHead(404);
  res.end();
}

function getPublicCompanyDetail(domainRaw) {
  const domain = decodeURIComponent(domainRaw || '').trim().toLowerCase();
  const project = DISCOVERY_BY_DOMAIN.get(domain);
  if (!project) return null;
  const result = { project, history: [], rounds: [], operating: [] };
  const detailFile = join(PRIVATE_DETAILS_DIR, `${domain}.json`);
  if (existsSync(detailFile)) {
    try {
      const detail = JSON.parse(readFileSync(detailFile, 'utf8'));
      result.project = { ...(detail.project || {}), ...project };
      for (const k of ['history', 'rounds', 'operating']) {
        if (Array.isArray(detail[k])) result[k] = detail[k];
      }
    } catch {}
  }
  return result;
}

async function seedDemoDatabase() {
  const pgInfo = ensureUp();
  if (bgLoop) {
    bgLoop.stop();
    bgLoop = null;
  }
  if (pool) {
    await pool.end().catch(() => {});
    pool = null;
  }
  dropDatabase(DEMO_DB);
  ensureDatabase(DEMO_DB);

  const dbUrl = pgInfo.url.replace(/\/[^/]+$/, `/${DEMO_DB}`);
  pool = createGuardedPool(dbUrl);
  await runMigrations(pool);

  const buyer = await ensureUser(pool, { email: 'buyer.demo@loka.test', displayName: 'Demo Buyer' });
  const seller = await ensureUser(pool, { email: 'seller.demo@loka.test', displayName: 'Demo Seller' });
  const researcher = await ensureUser(pool, {
    email: 'research.demo@loka.test',
    displayName: 'Demo Researcher',
    roles: ['research'],
  });
  await registerStaffOperator(pool, {
    operatorId: 'op_demo_research',
    userId: researcher.id,
    roleCode: 'research',
  });

  const buyerSess = await createSession(pool, { userId: buyer.id, ttlSeconds: 86400 * 14 });
  const sellerSess = await createSession(pool, { userId: seller.id, ttlSeconds: 86400 * 14 });
  const researchSess = await createSession(pool, { userId: researcher.id, ttlSeconds: 86400 * 14 });

  // Seed verified public company profiles (CORROBORATION ONLY — NOT sellers!)
  const researchPrincipal = {
    userId: researcher.id,
    staffRole: 'research',
    roles: new Set(['research']),
    permissions: new Set(['company_verification:manage']),
  };
  for (const company of [
    {
      domain: 'tamarind.bio',
      company_name: 'Tamarind Bio',
      canonical_sector: 'AI4Life',
      description: 'Computational protein design platform for life sciences',
      jurisdiction: 'Delaware',
      jurisdiction_source_url: 'https://www.sec.gov/Archives/edgar/data/2068537/000206853725000001/primary_doc.xml',
      founder_names: ['Deniz Kavi', 'Sherry Liu'],
      founder_school: 'Stanford',
      school_source_url: 'https://www.ycombinator.com/companies/tamarind-bio',
    },
    {
      domain: 'numerionlabs.ai',
      company_name: 'Numerion Labs',
      canonical_sector: 'AI4Life',
      description: 'AI discovery of small-molecule drugs',
      jurisdiction: 'Delaware',
      jurisdiction_source_url: 'https://www.sec.gov/Archives/edgar/data/1736153/000123191926000263/primary_doc.xml',
      founder_names: ['Abraham Heifets', 'Alex Levy', 'Izhar Wallach'],
      founder_school: null,
      school_source_url: null,
    },
    {
      domain: 'postera.ai',
      company_name: 'PostEra',
      canonical_sector: 'AI4Life',
      description: 'AI medicinal chemistry for drug discovery',
      jurisdiction: 'Delaware',
      jurisdiction_source_url: 'https://www.sec.gov/Archives/edgar/data/1904407/000190440722000002/primary_doc.xml',
      founder_names: ['Aaron Morris'],
      founder_school: null,
      school_source_url: null,
    },
  ]) {
    await upsertCompanyVerification(pool, researchPrincipal, company);
  }

  demoAccounts = {
    buyer: { id: buyer.id, email: buyer.email, token: buyerSess.token },
    seller: { id: seller.id, email: seller.email, token: sellerSess.token },
    research: { id: researcher.id, email: researcher.email, token: researchSess.token },
  };
  webhookInbox.length = 0;

  // Seed clearly-marked Sandbox Seller Agents (fictional names ONLY, never real
  // companies, strictly excluded from real-seller views via is_sandbox_agent=TRUE)
  // so public Demo visitors immediately experience live Matrix matching, Agent1 <->
  // Agent2 negotiation, and Setu conditional DvP handoff.
  const sandboxSeller = await ensureUser(pool, {
    email: 'sandbox.seller.agent@demo.loka.test',
    displayName: 'Sandbox Seller Agent Pool',
  });
  const sandboxBuyer = await ensureUser(pool, {
    email: 'sandbox.buyer.agent@demo.loka.test',
    displayName: 'Loka Institutional Buyer Agent (Demo)',
  });
  const sandboxSellerPrincipal = {
    userId: sandboxSeller.id,
    email: sandboxSeller.email,
    legacyAccountKey: `account:${sandboxSeller.email}`,
    roles: new Set(['seller']),
    permissions: new Set(['sales:publish', 'sales:read_own', 'cashflow:submit_own']),
  };
  const sandboxBuyerPrincipal = {
    userId: sandboxBuyer.id,
    email: sandboxBuyer.email,
    legacyAccountKey: `account:${sandboxBuyer.email}`,
    roles: new Set(['buyer']),
    permissions: new Set(['matching:manage_own']),
  };
  const fullResearchPrincipal = {
    userId: researcher.id,
    email: researcher.email,
    staffRole: 'research',
    roles: new Set(['research']),
    permissions: new Set(['company_verification:manage', 'cashflow:verify']),
  };

  // Last 3 closed UTC calendar months dynamically computed so freshness checks always pass
  const nowDt = new Date();
  const closedMonths = [3, 2, 1].map((ago) =>
    new Date(Date.UTC(nowDt.getUTCFullYear(), nowDt.getUTCMonth() - ago, 1)).toISOString().slice(0, 7)
  );

  for (const sb of [
    {
      workspace_key: 'sb-biopulse',
      domain: 'biopulse.sandbox.loka.test',
      name: 'BioPulse Labs',
      sector: 'AI4Life',
      description: 'AI molecular design & rapid assay platform (Sandbox Demo Agent)',
      jurisdiction: 'Delaware',
      founder_school: 'Stanford',
      founder_age_min: 23,
      founder_age_max: 24,
      available_units: 600,
      unit_price: 3.2,
      min_unit_price: 2.8,
      mrr: 62000,
      margin: 44,
      verifyCashflow: true,
      cashflowAmounts: [1200, 3800, 12100],
    },
    {
      workspace_key: 'sb-geneforge',
      domain: 'geneforge.sandbox.loka.test',
      name: 'GeneForge AI',
      sector: 'AI4Life',
      description: 'Computational enzyme optimization for biotech labs (Sandbox Demo Agent)',
      jurisdiction: 'Delaware',
      founder_school: 'Stanford',
      founder_age_min: 25,
      founder_age_max: 26,
      available_units: 800,
      unit_price: 2.6,
      min_unit_price: 2.4,
      mrr: 38000,
      margin: 39,
      verifyCashflow: false,
      cashflowAmounts: [800, 2500, 7800],
    },
    {
      workspace_key: 'sb-cellflow',
      domain: 'cellflow.sandbox.loka.test',
      name: 'CellFlow Bio',
      sector: 'AI4Life',
      description: 'Autonomous clinical lab workflow AI (Sandbox Demo Agent)',
      jurisdiction: 'Delaware',
      founder_school: 'MIT',
      founder_age_min: 27,
      founder_age_max: 28,
      available_units: 400,
      unit_price: 4.2,
      min_unit_price: 3.8,
      mrr: 95000,
      margin: 48,
      verifyCashflow: true,
      cashflowAmounts: [2000, 6400, 20500],
    },
  ]) {
    await upsertCompanyVerification(pool, fullResearchPrincipal, {
      domain: sb.domain,
      company_name: sb.name,
      canonical_sector: sb.sector,
      description: sb.description,
      jurisdiction: sb.jurisdiction,
      jurisdiction_source_url: `https://records.loka.test/sandbox/${sb.workspace_key}/delaware-filing`,
      founder_names: ['Sandbox Founder A', 'Sandbox Founder B'],
      founder_school: sb.founder_school,
      school_source_url: `https://records.loka.test/sandbox/${sb.workspace_key}/school`,
    });

    const pub = await publishListing(pool, sandboxSellerPrincipal, {
      workspace_key: sb.workspace_key,
      kind: 'unit',
      right_type: 'cashflow_unit',
      domain: sb.domain,
      name: sb.name,
      sector: sb.sector,
      description: sb.description,
      mrr: sb.mrr,
      margin: sb.margin,
      available_units: sb.available_units,
      unit_price: sb.unit_price,
      min_unit_price: sb.min_unit_price,
      currency: 'USD',
      expires_at: '2099-01-01T00:00:00Z',
      seller_authorized: true,
      founder_age_min: sb.founder_age_min,
      founder_age_max: sb.founder_age_max,
      founder_school: sb.founder_school,
      jurisdiction: sb.jurisdiction,
      is_sandbox_agent: true,
    });

    const cfRes = await submitListingCashflow(pool, sandboxSellerPrincipal, pub.id, {
      months: closedMonths.map((month, idx) => ({
        month,
        net_cashflow: sb.cashflowAmounts[idx],
        source_url: `https://records.loka.test/sandbox/${sb.workspace_key}/${month}`,
      })),
    });

    if (sb.verifyCashflow) {
      for (const rec of cfRes.records) {
        await verifyListingCashflow(pool, fullResearchPrincipal, rec.id, {
          decision: 'verified',
          rationale: 'Sandbox demo cash flow pre-verified for Matrix negotiation showcase.',
        });
      }
    }
  }

  // Seed 2 active sandbox Buyer Agents so seller visitors immediately see reverse Matrix negotiation
  await createMatchMandate(pool, sandboxBuyerPrincipal, {
    title: '特拉华 AI4Life 年轻斯坦福团队 · 3x 现金流份额（上限 $3.20/份）',
    raw_query: 'Buying Delaware AI4Life high-growth cashflow units up to $3.20/unit',
    kind: 'unit',
    right_types: ['cashflow_unit', 'revenue_share_unit'],
    sector: 'AI4Life',
    region: 'Delaware',
    school: 'Stanford',
    max_founder_age: 29,
    desired_units: 300,
    max_unit_price: 3.2,
    cashflow_required: true,
    cashflow_months: 2,
    cashflow_factor: 3,
    currency: 'USD',
    allow_sandbox_demo: true,
  });

  route = createExchangeRouter(pool, { allowLocalWebhook: true, autoMatchOnWrite: true });
  bgLoop = startBackgroundMatchingLoop(pool, { intervalMs: 10_000, allowLocalWebhook: true });
}

await seedDemoDatabase();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const path = url.pathname;

  // 1. Main Exchange Homepage (seamless conversational Agent experience)
  if ((path === '/' || path === '/index.html') && req.method === 'GET') {
    const token = extractSessionToken(req.headers);
    const principal = token ? await authenticateToken(pool, token) : null;
    const scope = principal ? `loka-user-${principal.userId.slice(0, 12)}-` : 'loka-demo-visitor-';
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
    });
    res.end(buildHomepageHtml(scope));
    return;
  }

  // 2. Research Verification & Audit Console (/admin)
  if ((path === '/admin' || path === '/admin/') && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(ADMIN_HTML);
    return;
  }

  // 3. Seamless visitor session provisioning (POST /api/rounds/session)
  if (path === '/api/rounds/session' && req.method === 'POST') {
    const existingToken = extractSessionToken(req.headers);
    const existing = existingToken ? await authenticateToken(pool, existingToken) : null;
    if (existing) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' });
      res.end(JSON.stringify({ ok: true, user_id: existing.userId, email: existing.email }));
      return;
    }
    const slug = randomBytes(4).toString('hex');
    const visitor = await ensureUser(pool, {
      email: `visitor_${slug}@demo.loka.test`,
      displayName: `Visitor ${slug.toUpperCase()}`,
    });
    const sess = await createSession(pool, {
      userId: visitor.id,
      authMethod: 'local_password',
      ttlSeconds: 86400 * 7,
    });
    const isHttps = req.headers['x-forwarded-proto'] === 'https';
    const cookieFlags = `HttpOnly; SameSite=Lax; Path=/; Max-Age=${86400 * 7}${isHttps ? '; Secure' : ''}`;
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'Set-Cookie': `loka_demo=${sess.token}; ${cookieFlags}`,
    });
    res.end(JSON.stringify({ ok: true, user_id: visitor.id, email: visitor.email }));
    return;
  }

  // 4. Exchange public directory, company details, valuations, icons & rounds market
  if (path === '/api/discovery' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
    res.end(JSON.stringify(DISCOVERY_DATA));
    return;
  }

  if (path.startsWith('/api/discovery/') && req.method === 'GET') {
    const detail = getPublicCompanyDetail(path.slice('/api/discovery/'.length));
    if (!detail) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Company not found.' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(detail));
    return;
  }

  if (path === '/api/valuations' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
    res.end(JSON.stringify({ valuations: [] }));
    return;
  }

  if (path.startsWith('/company-icon/') && req.method === 'GET') {
    serveCompanyIcon(res, path.slice('/company-icon/'.length));
    return;
  }

  if (path === '/api/rounds/market' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ rounds: [] }));
    return;
  }

  // 5. Demo Audit / Admin helpers
  if (path === '/demo/bootstrap' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(
      JSON.stringify({
        ok: true,
        database: pool.lokaTarget.maskedUrl,
        webhook_receiver_url: `http://127.0.0.1:${PORT}/demo/webhook-receiver`,
        accounts: demoAccounts,
      })
    );
    return;
  }

  if (path === '/demo/webhook-receiver' && req.method === 'POST') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString('utf8');
    const expectedSig = 'sha256=' + createHmac('sha256', DEMO_WEBHOOK_SECRET).update(raw).digest('hex');
    const receiptId = `demo_hook_${webhookInbox.length + 1}_${Date.now()}`;
    webhookInbox.unshift({
      receipt_id: receiptId,
      received_at: new Date().toISOString(),
      signature_valid: req.headers['x-loka-signature'] === expectedSig,
      payload: JSON.parse(raw),
    });
    res.writeHead(200, { 'Content-Type': 'application/json', 'X-Request-Id': receiptId });
    res.end(JSON.stringify({ ok: true, message_id: receiptId }));
    return;
  }

  if (path === '/demo/webhook-inbox' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ events: webhookInbox.slice(0, 30) }));
    return;
  }

  if (path === '/demo/cashflows' && req.method === 'GET') {
    const { rows } = await pool.query(
      `SELECT c.id, c.listing_id, s.name AS listing_name, c.month, c.net_cashflow_cents,
              c.source_url, c.verification_status, c.verified_at, c.created_at
         FROM listing_cashflow_records c
         JOIN sale_listings s ON s.id = c.listing_id
        ORDER BY c.created_at DESC, c.month ASC`
    );
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ records: rows }));
    return;
  }

  if (path === '/demo/reset' && req.method === 'POST') {
    await seedDemoDatabase();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  // 6. Exchange API routes (/api/rounds/* and /api/v2/*)
  if (path.startsWith('/api/rounds/') || path.startsWith('/api/v2/')) {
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
      path,
      headers: req.headers,
      body,
      query: Object.fromEntries(url.searchParams),
    });
    res.writeHead(reply.status, reply.headers);
    res.end(JSON.stringify(reply.body));
    return;
  }

  // 7. Static web assets from web/
  if (req.method === 'GET' && serveWebStatic(res, path)) {
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: 'Not found.' }));
});

server.listen(PORT, HOST, () => {
  console.log(`Loka Exchange Public Demo running at http://127.0.0.1:${PORT}/ (bind ${HOST}, DB ${pool.lokaTarget.maskedUrl})`);
});
