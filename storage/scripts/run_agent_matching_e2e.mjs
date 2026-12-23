#!/usr/bin/env node
// Isolated end-to-end drill for Agent Auto-Matching, Fractional Unit Listings,
// Verifiable Consecutive Operating Cash Flow, Off-Site Webhook Notifications,
// and Bilateral Deal Confirmation (DEAL-...).
//
// Safety:
// - Runs strictly against a local isolated Docker PostgreSQL test database
//   (enforced by storage/postgres/guard.mjs).
// - Uses synthetic test accounts and a local 127.0.0.1 webhook receiver.
// - Never modifies production data, never contacts real companies/founders.

import http from 'node:http';
import { createHmac } from 'node:crypto';
import { createGuardedPool } from '../postgres/client.mjs';
import { dropDatabase, ensureDatabase, ensureUp } from '../postgres/docker-pg.mjs';
import { runMigrations } from '../postgres/migrate.mjs';
import { createSession, ensureUser, registerStaffOperator } from '../api/auth.mjs';
import { startLocalApiServer } from '../api/server.mjs';

const DRILL_DB = 'loka_agent_matching_local';

async function apiJson(baseUrl, path, { method = 'GET', token = null, body = null } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

async function main() {
  const pgInfo = ensureUp();
  dropDatabase(DRILL_DB);
  ensureDatabase(DRILL_DB);
  const dbUrl = pgInfo.url.replace(/\/[^/]+$/, `/${DRILL_DB}`);
  const pool = createGuardedPool(dbUrl);

  const mig = await runMigrations(pool);
  const webhookEvents = [];
  const webhookSecret = 'drill_hmac_secret_local_only_987654321';

  const hookServer = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString('utf8');
    const expectedSig = 'sha256=' + createHmac('sha256', webhookSecret).update(raw).digest('hex');
    const receiptId = `local_hook_rcpt_${webhookEvents.length + 1}`;
    webhookEvents.push({
      signature_valid: req.headers['x-loka-signature'] === expectedSig,
      receipt_id: receiptId,
      payload: JSON.parse(raw),
    });
    res.writeHead(200, { 'Content-Type': 'application/json', 'X-Request-Id': receiptId });
    res.end(JSON.stringify({ ok: true, message_id: receiptId }));
  });

  await new Promise((r) => hookServer.listen(0, '127.0.0.1', r));
  const hookUrl = `http://127.0.0.1:${hookServer.address().port}/buyer-offline-alerts`;

  const apiSrv = await startLocalApiServer({
    port: 0,
    connectionString: dbUrl,
    allowLocalWebhook: true,
    enableBackgroundMatching: true,
    matchingIntervalMs: 1000,
  });
  const baseUrl = `http://127.0.0.1:${apiSrv.port}`;

  try {
    // 1. Provision isolated test accounts
    const buyer = await ensureUser(pool, { email: 'buyer.drill@loka.test', displayName: 'Test Buyer' });
    const seller = await ensureUser(pool, { email: 'seller.drill@loka.test', displayName: 'Test Seller' });
    const researcher = await ensureUser(pool, {
      email: 'research.drill@loka.test',
      displayName: 'Test Researcher',
      roles: ['research'],
    });
    await registerStaffOperator(pool, {
      operatorId: 'op_drill_research',
      userId: researcher.id,
      roleCode: 'research',
    });

    const buyerSess = await createSession(pool, { userId: buyer.id });
    const sellerSess = await createSession(pool, { userId: seller.id });
    const researchSess = await createSession(pool, { userId: researcher.id });

    // 2. Research team records verified company incorporation & school evidence (corroboration only)
    await apiJson(baseUrl, '/api/v2/companies/verify', {
      method: 'POST',
      token: researchSess.token,
      body: {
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
    });

    // 3. Buyer binds off-site webhook channel & creates hard-criteria Agent mandate
    const channelRes = await apiJson(baseUrl, '/api/v2/notifications/channels', {
      method: 'POST',
      token: buyerSess.token,
      body: {
        channel_type: 'webhook',
        label: 'Buyer Offline Webhook',
        url: hookUrl,
        signing_secret: webhookSecret,
      },
    });

    const mandateRes = await apiJson(baseUrl, '/api/v2/matching/mandates', {
      method: 'POST',
      token: buyerSess.token,
      body: {
        title: 'Delaware AI4Life 3x Cash Flow (<= $3/unit)',
        raw_query: '特拉华州 AI4Life，斯坦福优先，连续两个月经营现金流达到上月 3 倍，每份最高 3 美元',
        kind: 'unit',
        right_types: ['cashflow_unit'],
        sector: 'AI4Life',
        region: 'Delaware',
        school: 'Stanford',
        require_school: false,
        max_unit_price: 3,
        min_available_units: 100,
        cashflow_required: true,
        cashflow_months: 2,
        cashflow_factor: 3,
        currency: 'USD',
      },
    });

    const hitsWithNoSeller = await apiJson(baseUrl, '/api/v2/matching/hits', { token: buyerSess.token });

    // 4. Seller publishes authorized fractional unit listing (USD + expiry)
    const listingRes = await apiJson(baseUrl, '/api/rounds/sales/publish', {
      method: 'POST',
      token: sellerSess.token,
      body: {
        workspace_key: 'drill-unit-listing-1',
        kind: 'unit',
        right_type: 'cashflow_unit',
        domain: 'tamarind.bio',
        name: 'Tamarind Bio',
        sector: 'AI4Life',
        description: 'Computational protein design platform for life sciences',
        mrr: 45000,
        margin: 42,
        available_units: 400,
        unit_price: 2.75,
        currency: 'USD',
        expires_at: '2099-01-01T00:00:00Z',
        seller_authorized: true,
      },
    });
    const listingId = listingRes.data.id;

    // 5. Before cash flow verification -> hit MUST be pending_verification, 0 off-site webhooks sent
    const hitsBeforeVerify = await apiJson(baseUrl, '/api/v2/matching/hits', { token: buyerSess.token });

    // 6. Seller submits 3 closed months of operating net cash flow -> Research staff verifies all 3
    const cfSubmit = await apiJson(baseUrl, `/api/v2/listings/${listingId}/cashflow`, {
      method: 'POST',
      token: sellerSess.token,
      body: {
        months: [
          { month: '2026-08', net_cashflow_cents: 50000, source_url: 'https://records.loka.test/drill/2026-08' },
          { month: '2026-09', net_cashflow_cents: 150000, source_url: 'https://records.loka.test/drill/2026-09' },
          { month: '2026-10', net_cashflow_cents: 450000, source_url: 'https://records.loka.test/drill/2026-10' },
        ],
      },
    });

    for (const rec of cfSubmit.data.records) {
      await apiJson(baseUrl, `/api/v2/cashflow/${rec.id}/verify`, {
        method: 'POST',
        token: researchSess.token,
        body: { decision: 'verified', rationale: 'Drill bank payout verification passed.' },
      });
    }

    // 7. Inspect upgraded qualified hit & auditable off-site delivery receipt
    const hitsAfterVerify = await apiJson(baseUrl, '/api/v2/matching/hits', { token: buyerSess.token });
    const notifications = await apiJson(baseUrl, '/api/v2/notifications', { token: buyerSess.token });
    const qualifiedHit = hitsAfterVerify.data.hits[0];

    // 8. Buyer promotes qualified hit -> Seller accepts -> Unified DEAL-... confirmed
    const promoted = await apiJson(baseUrl, `/api/v2/matching/hits/${qualifiedHit.id}/promote`, {
      method: 'POST',
      token: buyerSess.token,
      body: { consent: true },
    });
    const sellerAccept = await apiJson(baseUrl, `/api/rounds/introductions/${promoted.data.id}/accept`, {
      method: 'POST',
      token: sellerSess.token,
      body: { consent: true, email: seller.email },
    });
    const dossier = await apiJson(baseUrl, `/api/v2/deals/${promoted.data.deal_no}`, { token: buyerSess.token });
    const listingHistory = await apiJson(baseUrl, `/api/v2/listings/${listingId}/history`, { token: sellerSess.token });

    const summary = {
      isolated_db: pool.lokaTarget.maskedUrl,
      migrations_total: mig.total,
      channel_id: channelRes.data.channel.id,
      mandate_id: mandateRes.data.mandate.id,
      hits_without_seller: hitsWithNoSeller.data.hits.length,
      hit_status_before_cashflow_verification: hitsBeforeVerify.data.hits[0]?.match_status,
      pending_reasons_before_verification: hitsBeforeVerify.data.hits[0]?.pending_reasons,
      hit_status_after_cashflow_verification: qualifiedHit?.match_status,
      verified_min_growth_ratio_bps: qualifiedHit?.checks?.cashflow?.min_ratio_bps,
      offline_webhook_deliveries: webhookEvents.length,
      offline_webhook_signature_valid: webhookEvents[0]?.signature_valid === true,
      notification_statuses: notifications.data.notifications.map((n) => ({
        channel_type: n.channel_type,
        status: n.status,
        provider_name: n.provider_name,
        provider_message_id: n.provider_message_id,
        http_status: n.last_http_status,
        attempts: n.attempts.length,
      })),
      deal_no: promoted.data.deal_no,
      deal_type: promoted.data.deal_type,
      seller_accept_status: sellerAccept.data.status,
      dossier_status: dossier.data.deal.status,
      confirmations_count: dossier.data.confirmations.length,
      listing_history_entries: listingHistory.data.history.length,
    };

    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await apiSrv.close();
    await new Promise((r) => hookServer.close(r));
    await pool.end();
  }
}

await main();
