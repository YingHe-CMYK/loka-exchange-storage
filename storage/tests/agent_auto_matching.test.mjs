import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createGuardedPool } from '../postgres/client.mjs';
import { CONTAINER_NAME, PG_PORT, PG_USER, dropDatabase, ensureDatabase, ensureUp } from '../postgres/docker-pg.mjs';
import { runMigrations } from '../postgres/migrate.mjs';
import { createSession, ensureUser, registerStaffOperator } from '../api/auth.mjs';
import { createExchangeRouter } from '../api/compat-router.mjs';
import { runMatchingSweep } from '../api/matching-runner.mjs';
import { dispatchPendingNotifications } from '../api/notifications.mjs';
import { startLocalApiServer } from '../api/server.mjs';
import worker from '../cloudflare/worker-entry.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const INIT_ROLES_SQL = readFileSync(join(HERE, '../postgres/init_roles.sql'), 'utf8');
const TEST_DB = 'loka_agent_matching_test';

async function setupFreshTestDb(t, routerOptions = {}) {
  const pgInfo = ensureUp();
  dropDatabase(TEST_DB);
  ensureDatabase(TEST_DB);
  const url = pgInfo.url.replace(/\/[^/]+$/, `/${TEST_DB}`);
  const pool = createGuardedPool(url);
  await runMigrations(pool);
  t.after(async () => {
    await pool.end();
  });
  return {
    pool,
    url,
    route: createExchangeRouter(pool, { allowLocalWebhook: true, ...routerOptions }),
  };
}

function authHeaders(token) {
  return { authorization: `Bearer ${token}` };
}

function startWebhookReceiver(t, { statusSequence = [200] } = {}) {
  const received = [];
  let idx = 0;
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const rawBody = Buffer.concat(chunks).toString('utf8');
    const code = statusSequence[Math.min(idx, statusSequence.length - 1)];
    idx += 1;
    const msgId = `rcpt_${idx}_${Date.now()}`;
    received.push({
      method: req.method,
      url: req.url,
      headers: req.headers,
      rawBody,
      body: JSON.parse(rawBody),
      respondedStatus: code,
      msgId,
    });
    res.writeHead(code, { 'Content-Type': 'application/json', 'X-Request-Id': msgId });
    res.end(JSON.stringify({ ok: code >= 200 && code < 300, message_id: msgId }));
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      t.after(() => new Promise((r) => server.close(r)));
      resolve({ url: `http://127.0.0.1:${port}/hook`, received });
    });
  });
}

test('unit listings enforce right_type, units, unit price, USD-only, expiry, authorization & immutable status history', async (t) => {
  const { pool, route } = await setupFreshTestDb(t);
  const seller = await ensureUser(pool, { email: 'unit-seller@example.test', displayName: 'Unit Seller' });
  const outsider = await ensureUser(pool, { email: 'outsider-hist@example.test', displayName: 'Outsider' });
  const sellerSess = await createSession(pool, { userId: seller.id });
  const outsiderSess = await createSession(pool, { userId: outsider.id });

  const baseUnit = {
    workspace_key: 'ws-unit-1',
    kind: 'unit',
    right_type: 'cashflow_unit',
    domain: 'numerionlabs.ai',
    name: 'Numerion Labs',
    sector: 'AI4Life',
    description: 'AI discovery of small-molecule drugs',
    mrr: 12000,
    margin: 35,
    available_units: 1000,
    unit_price: 2.8,
    currency: 'USD',
    expires_at: '2099-01-01T00:00:00Z',
    seller_authorized: true,
  };

  // Invalid variants must be rejected
  for (const [label, patch] of [
    ['AI USD currency', { currency: 'AI_USD' }],
    ['EUR currency', { currency: 'EUR' }],
    ['missing right_type', { right_type: '' }],
    ['wrong right_type', { right_type: 'whole_business' }],
    ['fractional units', { available_units: 10.5 }],
    ['zero units', { available_units: 0 }],
    ['missing expiry', { expires_at: null }],
    ['past expiry', { expires_at: '2020-01-01T00:00:00Z' }],
    ['missing authorization', { seller_authorized: false }],
    ['zero unit price', { unit_price: 0 }],
  ]) {
    const res = await route({
      method: 'POST',
      path: '/api/rounds/sales/publish',
      headers: authHeaders(sellerSess.token),
      body: { ...baseUnit, ...patch },
    });
    assert.equal(res.status, 400, `Expected 400 for ${label}, got ${res.status}`);
  }

  // Valid unit listing succeeds & outputs seller-match.js compatible fields
  const pub = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(sellerSess.token),
    body: baseUnit,
  });
  assert.equal(pub.status, 200);
  const listingId = pub.body.id;

  // Demo listing is excluded from public listings
  const demoPub = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(sellerSess.token),
    body: { ...baseUnit, workspace_key: 'ws-demo-1', name: 'Demo Fake Seller', is_demo: true },
  });
  assert.equal(demoPub.status, 200);

  const pubList = await route({ method: 'GET', path: '/api/rounds/sales' });
  assert.equal(pubList.status, 200);
  assert.equal(pubList.body.listings.length, 1);
  const item = pubList.body.listings[0];
  assert.equal(item.id, listingId);
  assert.equal(item.kind, 'unit');
  assert.equal(item.right_type, 'cashflow_unit');
  assert.equal(item.availableUnits, 1000);
  assert.equal(item.unitPriceCents, 280);
  assert.equal(item.asking, 2800);
  assert.equal(item.authorization, true);
  assert.equal(item.currency, 'USD');
  assert.equal(item.expiresAt, '2099-01-01T00:00:00.000Z');

  // Edit unit price -> withdraw -> inspect immutable status history
  const edit = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(sellerSess.token),
    body: { ...baseUnit, listing_id: listingId, unit_price: 2.95 },
  });
  assert.equal(edit.status, 200);

  const withdraw = await route({
    method: 'POST',
    path: `/api/rounds/sales/${listingId}/withdraw`,
    headers: authHeaders(sellerSess.token),
    body: {},
  });
  assert.equal(withdraw.status, 200);

  // Outsider cannot read seller's status history
  const outsiderHist = await route({
    method: 'GET',
    path: `/api/v2/listings/${listingId}/history`,
    headers: authHeaders(outsiderSess.token),
  });
  assert.equal(outsiderHist.status, 404);

  const hist = await route({
    method: 'GET',
    path: `/api/v2/listings/${listingId}/history`,
    headers: authHeaders(sellerSess.token),
  });
  assert.equal(hist.status, 200);
  assert.equal(hist.body.current_status, 'withdrawn');
  assert.deepEqual(
    hist.body.history.map((h) => [h.from_status, h.to_status]),
    [
      [null, 'active'],
      ['active', 'active'],
      ['active', 'withdrawn'],
    ]
  );

  // DB trigger forbids tampering with listing_status_history
  await assert.rejects(() => pool.query('DELETE FROM listing_status_history'));
  await assert.rejects(() => pool.query("UPDATE listing_status_history SET to_status = 'active'"));
});

test('Agent auto-matching end-to-end: directory never sells, unverified cash flow stays pending_verification, staff verification triggers off-site webhook delivery & bilateral deal promotion', async (t) => {
  const { pool, route } = await setupFreshTestDb(t);
  const webhook = await startWebhookReceiver(t, { statusSequence: [200] });
  const signingSecret = 'test_webhook_secret_key_1234567890';

  const buyer = await ensureUser(pool, { email: 'buyer-agent@example.test', displayName: 'Agent Buyer' });
  const seller = await ensureUser(pool, { email: 'seller-agent@example.test', displayName: 'Real Seller' });
  const outsider = await ensureUser(pool, { email: 'outsider-agent@example.test', displayName: 'Outsider' });
  const researcher = await ensureUser(pool, {
    email: 'research-agent@loka.test',
    displayName: 'Researcher',
    roles: ['research'],
  });
  await registerStaffOperator(pool, {
    operatorId: 'op_agent_research',
    userId: researcher.id,
    roleCode: 'research',
  });

  const buyerSess = await createSession(pool, { userId: buyer.id });
  const sellerSess = await createSession(pool, { userId: seller.id });
  const outsiderSess = await createSession(pool, { userId: outsider.id });
  const researchSess = await createSession(pool, { userId: researcher.id });

  // 1. Seed verified company profiles (directory corroboration ONLY - NOT sellers!)
  const verifyComp = await route({
    method: 'POST',
    path: '/api/v2/companies/verify',
    headers: authHeaders(researchSess.token),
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
  assert.equal(verifyComp.status, 200);

  // 2. Buyer registers off-site webhook channel (and an unconfigured email channel to verify truthful failure logging)
  const chHook = await route({
    method: 'POST',
    path: '/api/v2/notifications/channels',
    headers: authHeaders(buyerSess.token),
    body: {
      channel_type: 'webhook',
      label: 'Buyer Offline Agent Webhook',
      url: webhook.url,
      signing_secret: signingSecret,
    },
  });
  assert.equal(chHook.status, 200);

  const chEmail = await route({
    method: 'POST',
    path: '/api/v2/notifications/channels',
    headers: authHeaders(buyerSess.token),
    body: { channel_type: 'email', label: 'Account Email', email: buyer.email },
  });
  assert.equal(chEmail.status, 200);

  // Buyer cannot register someone else's email to spam third parties
  const badEmailCh = await route({
    method: 'POST',
    path: '/api/v2/notifications/channels',
    headers: authHeaders(buyerSess.token),
    body: { channel_type: 'email', email: 'founder@tamarind.bio' },
  });
  assert.equal(badEmailCh.status, 400);

  // 3. Buyer creates real hard-criteria Agent mandate (Delaware AI4Life, Stanford preferred,
  //    2 consecutive months 3x operating cash flow, <= $3/unit, USD only)
  const mandateRes = await route({
    method: 'POST',
    path: '/api/v2/matching/mandates',
    headers: authHeaders(buyerSess.token),
    body: {
      title: 'Delaware AI4Life 3x Cashflow Units',
      raw_query: 'SECRET_PRIVATE_NOTE_DO_NOT_LEAK_TO_WEBHOOK: 我想买特拉华州 AI4Life，连续2个月现金流3倍，每份<=3美元',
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
  assert.equal(mandateRes.status, 200);
  const mandateId = mandateRes.body.mandate.id;

  // Company profile exists, but NO real seller listing -> 0 hits, 0 notifications!
  const hitsEmpty = await route({
    method: 'GET',
    path: '/api/v2/matching/hits',
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(hitsEmpty.body.hits.length, 0);
  assert.equal(webhook.received.length, 0);

  // 4. Seller publishes a real fractional unit listing (WITHOUT operating cash flow yet)
  const pubRes = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(sellerSess.token),
    body: {
      workspace_key: 'ws-tamarind-units',
      kind: 'unit',
      right_type: 'cashflow_unit',
      domain: 'tamarind.bio',
      name: 'Tamarind Bio',
      sector: 'AI4Life',
      description: 'Computational protein design platform for life sciences',
      mrr: 50000,
      margin: 40,
      available_units: 500,
      unit_price: 2.5,
      currency: 'USD',
      expires_at: '2099-06-01T00:00:00Z',
      seller_authorized: true,
    },
  });
  assert.equal(pubRes.status, 200);
  const listingId = pubRes.body.id;

  // Missing cash flow MUST be marked pending_verification (NOT qualified, NO qualified webhook sent!)
  const hitsMissingCf = await route({
    method: 'GET',
    path: '/api/v2/matching/hits',
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(hitsMissingCf.body.hits.length, 1);
  const pendingHit = hitsMissingCf.body.hits[0];
  assert.equal(pendingHit.match_status, 'pending_verification');
  assert.deepEqual(pendingHit.pending_reasons, ['cashflow_missing_consecutive_months']);
  assert.equal(pendingHit.school_preferred_matched, true);
  assert.equal(webhook.received.length, 0);

  // Cannot promote a pending_verification hit to bilateral deal confirmation
  const blockedPromote = await route({
    method: 'POST',
    path: `/api/v2/matching/hits/${pendingHit.id}/promote`,
    headers: authHeaders(buyerSess.token),
    body: { consent: true },
  });
  assert.equal(blockedPromote.status, 409);
  assert.equal(blockedPromote.body.code, 'HIT_NOT_QUALIFIED');

  // 5. Seller submits 3 consecutive closed months of USD operating net cash flow (1000 -> 3000 -> 9000)
  //    While unverified ('submitted'), it MUST still stay pending_verification!
  const cfSub = await route({
    method: 'POST',
    path: `/api/v2/listings/${listingId}/cashflow`,
    headers: authHeaders(sellerSess.token),
    body: {
      months: [
        { month: '2026-08', net_cashflow_cents: 100000, source_url: 'https://records.loka.test/cf/2026-08' },
        { month: '2026-09', net_cashflow_cents: 300000, source_url: 'https://records.loka.test/cf/2026-09' },
        { month: '2026-10', net_cashflow_cents: 900000, source_url: 'https://records.loka.test/cf/2026-10' },
      ],
    },
  });
  assert.equal(cfSub.status, 200);
  assert.equal(cfSub.body.records.length, 3);

  // Non-owner buyer sees 0 verified months + pending count only (no raw unverified source URLs)
  const buyerCfView = await route({
    method: 'GET',
    path: `/api/v2/listings/${listingId}/cashflow`,
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(buyerCfView.status, 200);
  assert.equal(buyerCfView.body.records.length, 0);
  assert.equal(buyerCfView.body.pending_verification_months, 3);

  // Seller cannot self-verify operating cash flow
  const selfVerify = await route({
    method: 'POST',
    path: `/api/v2/cashflow/${cfSub.body.records[0].id}/verify`,
    headers: authHeaders(sellerSess.token),
    body: { decision: 'verified' },
  });
  assert.equal(selfVerify.status, 403);

  // Sweep while unverified -> still pending_verification with reason cashflow_verification_pending
  await runMatchingSweep(pool, { triggerSource: 'scheduled' });
  const hitsUnverified = await route({
    method: 'GET',
    path: '/api/v2/matching/hits',
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(hitsUnverified.body.hits[0].match_status, 'pending_verification');
  assert.deepEqual(hitsUnverified.body.hits[0].pending_reasons, ['cashflow_verification_pending']);
  assert.equal(webhook.received.length, 0);

  // 6. Research staff independently verifies all 3 months -> auto-match upgrades hit to 'qualified'
  //    and dispatches REAL off-site webhook delivery even with buyer offline!
  for (const rec of cfSub.body.records) {
    const ver = await route({
      method: 'POST',
      path: `/api/v2/cashflow/${rec.id}/verify`,
      headers: authHeaders(researchSess.token),
      body: { decision: 'verified', rationale: 'Reconciled with Stripe payout & bank statement.' },
    });
    assert.equal(ver.status, 200);
  }

  const hitsQualified = await route({
    method: 'GET',
    path: '/api/v2/matching/hits',
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(hitsQualified.body.hits.length, 1);
  const qHit = hitsQualified.body.hits[0];
  assert.equal(qHit.match_status, 'qualified');
  assert.deepEqual(qHit.pending_reasons, []);
  assert.equal(qHit.checks.cashflow.status, 'met');
  assert.equal(qHit.checks.cashflow.min_ratio_bps, 30000);

  // Verify off-site webhook received EXACTLY 1 signed delivery without leaking private raw_query
  assert.equal(webhook.received.length, 1);
  const delivery = webhook.received[0];
  assert.equal(delivery.body.kind, 'qualified_match');
  assert.equal(delivery.body.data.listing_id, listingId);
  assert.equal(delivery.body.data.unit_price_cents, 250);
  assert.ok(!delivery.rawBody.includes('SECRET_PRIVATE_NOTE_DO_NOT_LEAK_TO_WEBHOOK'));
  const expectedSig = 'sha256=' + createHmac('sha256', signingSecret).update(delivery.rawBody).digest('hex');
  assert.equal(delivery.headers['x-loka-signature'], expectedSig);

  // Repeat background sweeps MUST be deduplicated (still exactly 1 webhook delivery!)
  await runMatchingSweep(pool, { triggerSource: 'scheduled' });
  await runMatchingSweep(pool, { triggerSource: 'scheduled' });
  assert.equal(webhook.received.length, 1);

  // 7. Buyer inspects auditable notification delivery status across all channels
  const notifs = await route({
    method: 'GET',
    path: '/api/v2/notifications',
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(notifs.status, 200);
  const byType = Object.fromEntries(notifs.body.notifications.map((n) => [n.channel_type, n]));
  assert.equal(byType.webhook.status, 'delivered');
  assert.equal(byType.webhook.last_http_status, 200);
  assert.equal(byType.webhook.provider_message_id, delivery.msgId);
  assert.equal(byType.webhook.attempts.length, 1);
  assert.equal(byType.webhook.attempts[0].outcome, 'delivered');

  assert.equal(byType.in_app.status, 'delivered');
  assert.equal(byType.in_app.provider_name, 'loka_in_app');

  // Unconfigured email provider MUST NOT fake delivery!
  assert.equal(byType.email.status, 'failed');
  assert.equal(byType.email.last_error_code, 'PROVIDER_NOT_CONFIGURED');
  assert.equal(byType.email.attempts[0].outcome, 'permanent_error');

  // Delivery attempts table is immutable at DB trigger level
  await assert.rejects(() => pool.query('DELETE FROM notification_delivery_attempts'));

  // Outsider cannot read buyer's mandates, hits, or notifications
  const outsiderNotifs = await route({
    method: 'GET',
    path: '/api/v2/notifications',
    headers: authHeaders(outsiderSess.token),
  });
  assert.equal(outsiderNotifs.body.notifications.length, 0);

  // 8. Buyer promotes qualified hit -> unified DEAL-... bilateral confirmation flow
  const promoted = await route({
    method: 'POST',
    path: `/api/v2/matching/hits/${qHit.id}/promote`,
    headers: authHeaders(buyerSess.token),
    body: { consent: true },
  });
  assert.equal(promoted.status, 200);
  assert.equal(promoted.body.deal_type, 'unit_offer_intro');
  assert.match(promoted.body.deal_no, /^DEAL-\d{8}-[A-F0-9]{8}$/);
  const matchId = promoted.body.id;
  const dealNo = promoted.body.deal_no;

  // Seller sees incoming Agent-matched unit introduction (buyer email hidden before accept)
  const sellerInboxBefore = await route({
    method: 'GET',
    path: '/api/rounds/introductions/mine',
    headers: authHeaders(sellerSess.token),
  });
  assert.equal(sellerInboxBefore.status, 200);
  assert.equal(sellerInboxBefore.body.introductions.length, 1);
  assert.equal(sellerInboxBefore.body.introductions[0].match_source, 'matching_agent');
  assert.equal(sellerInboxBefore.body.introductions[0].unit_price, 2.5);
  assert.equal(sellerInboxBefore.body.introductions[0].available_units, 500);
  assert.ok(!('buyer_email' in sellerInboxBefore.body.introductions[0]));

  // Seller accepts -> bilateral confirmation completes & mutual contact email revealed
  const sellerAccept = await route({
    method: 'POST',
    path: `/api/rounds/introductions/${matchId}/accept`,
    headers: authHeaders(sellerSess.token),
    body: { consent: true, email: seller.email },
  });
  assert.equal(sellerAccept.status, 200);
  assert.equal(sellerAccept.body.status, 'accepted');

  const sellerInboxAfter = await route({
    method: 'GET',
    path: '/api/rounds/introductions/mine',
    headers: authHeaders(sellerSess.token),
  });
  assert.equal(sellerInboxAfter.body.introductions[0].buyer_email, buyer.email);

  const dossier = await route({
    method: 'GET',
    path: `/api/v2/deals/${dealNo}`,
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(dossier.status, 200);
  assert.equal(dossier.body.deal.deal_type, 'unit_offer_intro');
  assert.equal(dossier.body.deal.status, 'seller_accepted');
  assert.equal(dossier.body.match.seller_contact_email, seller.email);
  assert.equal(dossier.body.confirmations.length, 2);

  // Mark notification read
  const readRes = await route({
    method: 'POST',
    path: `/api/v2/notifications/${byType.in_app.id}/read`,
    headers: authHeaders(buyerSess.token),
    body: {},
  });
  assert.equal(readRes.status, 200);
  assert.equal(readRes.body.notification.status, 'read');
  assert.ok(mandateId);
});

test('retry backoff recovers transient 503 webhook, failed cashflow ratio disqualifies, and expired listings auto-retire under least-privilege loka_app_rw & Worker scheduled()', async (t) => {
  const pgInfo = ensureUp();
  dropDatabase(TEST_DB);
  ensureDatabase(TEST_DB);
  const adminUrl = pgInfo.url.replace(/\/[^/]+$/, `/${TEST_DB}`);
  const adminPool = createGuardedPool(adminUrl);
  await runMigrations(adminPool);

  // Apply init_roles.sql to verify Agent auto-matching works cleanly under loka_app_rw (non-superuser)
  const appPw = 'app_rw_matching_test_pw';
  const auditPw = 'audit_ro_matching_test_pw';
  const migPw = 'migrator_matching_test_pw';
  execFileSync(
    'docker',
    [
      'exec', '-i', CONTAINER_NAME, 'psql',
      '-U', PG_USER, '-d', TEST_DB,
      '-v', 'ON_ERROR_STOP=1',
      '-v', `migrator_pw=${migPw}`,
      '-v', `app_pw=${appPw}`,
      '-v', `audit_pw=${auditPw}`,
    ],
    { input: INIT_ROLES_SQL, encoding: 'utf8' }
  );

  const appUrl = `postgresql://loka_app_rw:${appPw}@127.0.0.1:${PG_PORT}/${TEST_DB}`;
  const auditUrl = `postgresql://loka_audit_ro:${auditPw}@127.0.0.1:${PG_PORT}/${TEST_DB}`;
  const appPool = new pg.Pool({ connectionString: appUrl, max: 4 });
  const auditPool = new pg.Pool({ connectionString: auditUrl, max: 2 });
  t.after(async () => {
    await appPool.end();
    await auditPool.end();
    await adminPool.end();
  });

  // Confirm loka_app_rw cannot tamper with append-only tables
  await assert.rejects(() => appPool.query('DELETE FROM listing_status_history'), /permission denied/i);
  await assert.rejects(() => appPool.query('DELETE FROM notification_delivery_attempts'), /permission denied/i);

  const webhook = await startWebhookReceiver(t, { statusSequence: [503, 200] });
  const route = createExchangeRouter(appPool, { allowLocalWebhook: true, autoMatchOnWrite: false });

  const buyer = await ensureUser(appPool, { email: 'retry-buyer@example.test' });
  const seller = await ensureUser(appPool, { email: 'retry-seller@example.test' });
  const researcher = await ensureUser(appPool, { email: 'retry-res@loka.test', roles: ['research'] });
  const buyerSess = await createSession(appPool, { userId: buyer.id });
  const sellerSess = await createSession(appPool, { userId: seller.id });
  const researchSess = await createSession(appPool, { userId: researcher.id });

  await route({
    method: 'POST',
    path: '/api/v2/notifications/channels',
    headers: authHeaders(buyerSess.token),
    body: { channel_type: 'webhook', url: webhook.url },
  });

  await route({
    method: 'POST',
    path: '/api/v2/matching/mandates',
    headers: authHeaders(buyerSess.token),
    body: {
      kind: 'unit',
      right_types: ['cashflow_unit'],
      sector: 'SaaS',
      max_unit_price: 5,
      cashflow_required: true,
      cashflow_months: 2,
      cashflow_factor: 3,
    },
  });

  // Listing A: meets 3x cash flow, expires soon (for auto-expiry check)
  const soonExpiry = new Date(Date.now() + 60_000).toISOString();
  const pubA = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(sellerSess.token),
    body: {
      workspace_key: 'ws-a',
      kind: 'unit',
      right_type: 'cashflow_unit',
      name: 'FastGrow SaaS',
      sector: 'SaaS',
      description: 'Verified 3x cashflow growth',
      mrr: 10000,
      margin: 50,
      available_units: 200,
      unit_price: 4,
      expires_at: soonExpiry,
      seller_authorized: true,
    },
  });
  assert.equal(pubA.status, 200);

  // Listing B: verified cash flow ONLY 2.99x (899 vs 900) -> MUST be disqualified, never pending
  const pubB = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(sellerSess.token),
    body: {
      workspace_key: 'ws-b',
      kind: 'unit',
      right_type: 'cashflow_unit',
      name: 'Almost3x SaaS',
      sector: 'SaaS',
      description: 'Slightly below 3x cashflow',
      mrr: 10000,
      margin: 50,
      available_units: 200,
      unit_price: 4,
      expires_at: '2099-01-01T00:00:00Z',
      seller_authorized: true,
    },
  });
  assert.equal(pubB.status, 200);

  const cfA = await route({
    method: 'POST',
    path: `/api/v2/listings/${pubA.body.id}/cashflow`,
    headers: authHeaders(sellerSess.token),
    body: {
      months: [
        { month: '2026-08', net_cashflow_cents: 10000, source_url: 'https://records.loka.test/a/08' },
        { month: '2026-09', net_cashflow_cents: 30000, source_url: 'https://records.loka.test/a/09' },
        { month: '2026-10', net_cashflow_cents: 90000, source_url: 'https://records.loka.test/a/10' },
      ],
    },
  });
  const cfB = await route({
    method: 'POST',
    path: `/api/v2/listings/${pubB.body.id}/cashflow`,
    headers: authHeaders(sellerSess.token),
    body: {
      months: [
        { month: '2026-08', net_cashflow_cents: 10000, source_url: 'https://records.loka.test/b/08' },
        { month: '2026-09', net_cashflow_cents: 30000, source_url: 'https://records.loka.test/b/09' },
        { month: '2026-10', net_cashflow_cents: 89999, source_url: 'https://records.loka.test/b/10' },
      ],
    },
  });
  for (const rec of [...cfA.body.records, ...cfB.body.records]) {
    const v = await route({
      method: 'POST',
      path: `/api/v2/cashflow/${rec.id}/verify`,
      headers: authHeaders(researchSess.token),
      body: { decision: 'verified' },
    });
    assert.equal(v.status, 200);
  }

  // First sweep via Cloudflare Worker scheduled() handler -> webhook returns 503 -> retrying
  const waitList = [];
  await worker.scheduled(
    {},
    { HYPERDRIVE: { connectionString: appUrl }, LOKA_ALLOW_LOCAL_WEBHOOK: '1' },
    { waitUntil: (p) => waitList.push(p) }
  );
  await Promise.all(waitList);

  const hits = await route({
    method: 'GET',
    path: '/api/v2/matching/hits',
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(hits.body.hits.length, 1);
  assert.equal(hits.body.hits[0].listing_id, pubA.body.id);
  assert.equal(hits.body.hits[0].match_status, 'qualified');

  const notifs1 = await route({
    method: 'GET',
    path: '/api/v2/notifications',
    headers: authHeaders(buyerSess.token),
  });
  const hookNotif1 = notifs1.body.notifications.find((n) => n.channel_type === 'webhook');
  assert.equal(hookNotif1.status, 'retrying');
  assert.equal(hookNotif1.last_http_status, 503);
  assert.equal(hookNotif1.attempts.length, 1);

  // Advance clock past backoff & retry -> webhook returns 200 -> delivered with 2 recorded attempts
  await dispatchPendingNotifications(appPool, {
    now: new Date(Date.now() + 120_000),
    allowLocalWebhook: true,
  });
  const notifs2 = await route({
    method: 'GET',
    path: '/api/v2/notifications',
    headers: authHeaders(buyerSess.token),
  });
  const hookNotif2 = notifs2.body.notifications.find((n) => n.channel_type === 'webhook');
  assert.equal(hookNotif2.status, 'delivered');
  assert.equal(hookNotif2.last_http_status, 200);
  assert.equal(hookNotif2.attempts.length, 2);
  assert.deepEqual(
    hookNotif2.attempts.map((a) => [a.attempt_no, a.outcome, a.http_status]),
    [
      [1, 'retryable_error', 503],
      [2, 'delivered', 200],
    ]
  );

  // Advance clock past Listing A expires_at -> sweep auto-retires Listing A & marks hit stale
  const expSweep = await runMatchingSweep(appPool, {
    triggerSource: 'scheduled',
    now: new Date(Date.now() + 180_000),
  });
  assert.equal(expSweep.expired.expired_count, 1);
  assert.equal(expSweep.expired.expired_ids[0], pubA.body.id);

  const histA = await route({
    method: 'GET',
    path: `/api/v2/listings/${pubA.body.id}/history`,
    headers: authHeaders(sellerSess.token),
  });
  assert.equal(histA.body.current_status, 'expired');
  assert.equal(histA.body.history.at(-1).to_status, 'expired');

  // Audit role can inspect runs, notifications, delivery attempts & status history (read-only)
  const auditRuns = await auditPool.query('SELECT COUNT(*)::int AS cnt FROM agent_match_runs');
  const auditAttempts = await auditPool.query('SELECT COUNT(*)::int AS cnt FROM notification_delivery_attempts');
  assert.ok(auditRuns.rows[0].cnt >= 2);
  assert.ok(auditAttempts.rows[0].cnt >= 2);

  // Local HTTP server with background matching loop starts & shuts down cleanly
  const srv = await startLocalApiServer({
    port: 0,
    connectionString: adminUrl,
    enableBackgroundMatching: true,
    matchingIntervalMs: 500,
  });
  t.after(() => srv.close());
  const salesRes = await fetch(`http://127.0.0.1:${srv.port}/api/rounds/sales`);
  assert.equal(salesRes.status, 200);
});

test('security hardening regressions: P0 cashflow revocation cancels open deal, stale/newer-rejected cashflow blocked, IPv6-mapped SSRF blocked, demo detail/inquire blocked, four-eyes & ask-records work', async (t) => {
  const { pool, route } = await setupFreshTestDb(t);

  const buyer = await ensureUser(pool, { email: 'sec-buyer@example.test' });
  const seller = await ensureUser(pool, { email: 'sec-seller@example.test', roles: ['buyer', 'seller', 'research'] });
  const researcher = await ensureUser(pool, { email: 'sec-research@loka.test', roles: ['research'] });
  const finance = await ensureUser(pool, { email: 'sec-finance@loka.test', roles: ['finance'] });

  const buyerSess = await createSession(pool, { userId: buyer.id });
  const sellerSess = await createSession(pool, { userId: seller.id });
  const researchSess = await createSession(pool, { userId: researcher.id });
  const financeSess = await createSession(pool, { userId: finance.id });

  // P1-3: IPv4-mapped IPv6 & reserved SSRF webhook URLs MUST be rejected (strict prod router without allowLocalWebhook)
  const strictRoute = createExchangeRouter(pool, { allowLocalWebhook: false });
  for (const badUrl of [
    'https://[::ffff:169.254.169.254]/latest/meta-data',
    'https://[::ffff:127.0.0.1]/hook',
    'https://[::1]/hook',
    'https://[0:0:0:0:0:0:0:0]/hook',
    'https://100.64.0.1/hook',
    'https://[fe80::1]/hook',
  ]) {
    const res = await strictRoute({
      method: 'POST',
      path: '/api/v2/notifications/channels',
      headers: authHeaders(buyerSess.token),
      body: { channel_type: 'webhook', url: badUrl },
    });
    assert.equal(res.status, 400, `Expected SSRF block for ${badUrl}, got ${res.status}`);
  }
  // Even with allowLocalWebhook=true, cloud metadata IPv4-mapped IPv6 MUST still be rejected
  const metaEvenLocal = await route({
    method: 'POST',
    path: '/api/v2/notifications/channels',
    headers: authHeaders(buyerSess.token),
    body: { channel_type: 'webhook', url: 'https://[::ffff:169.254.169.254]/latest/meta-data' },
  });
  assert.equal(metaEvenLocal.status, 400);

  // P2-3: Whole-business listing rejects camelCase rightType / unitPrice
  const mixedBiz = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(sellerSess.token),
    body: {
      workspace_key: 'ws-mixed',
      kind: 'business',
      rightType: 'cashflow_unit',
      name: 'Mixed Biz',
      sector: 'SaaS',
      description: 'Should fail',
      asking: 10000,
      mrr: 500,
      margin: 20,
    },
  });
  assert.equal(mixedBiz.status, 400);

  // P1-4: Demo listing cannot be viewed or inquired by outsiders
  const demoLst = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(sellerSess.token),
    body: {
      workspace_key: 'ws-demo-hidden',
      kind: 'unit',
      right_type: 'cashflow_unit',
      name: 'Hidden Demo',
      sector: 'SaaS',
      description: 'Demo only',
      mrr: 1000,
      margin: 30,
      available_units: 100,
      unit_price: 2,
      expires_at: '2099-01-01T00:00:00Z',
      seller_authorized: true,
      is_demo: true,
    },
  });
  assert.equal(demoLst.status, 200);
  const demoDetail = await route({
    method: 'GET',
    path: `/api/rounds/sales/${demoLst.body.id}`,
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(demoDetail.status, 404);
  const demoInq = await route({
    method: 'POST',
    path: `/api/rounds/sales/${demoLst.body.id}/inquire`,
    headers: authHeaders(buyerSess.token),
    body: { email: buyer.email, message: 'Attempting to inquire demo listing' },
  });
  assert.equal(demoInq.status, 404);

  // Publish real unit listing + create mandate
  const realLst = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(sellerSess.token),
    body: {
      workspace_key: 'ws-real-sec',
      kind: 'unit',
      right_type: 'cashflow_unit',
      name: 'Real Sec Co',
      sector: 'SaaS',
      description: 'Real SaaS cashflow',
      mrr: 10000,
      margin: 40,
      available_units: 200,
      unit_price: 2.5,
      expires_at: '2099-01-01T00:00:00Z',
      seller_authorized: true,
    },
  });
  assert.equal(realLst.status, 200);
  const lid = realLst.body.id;

  // P2-4: Finance role without listings:history_staff cannot read seller's status history
  const finHist = await route({
    method: 'GET',
    path: `/api/v2/listings/${lid}/history`,
    headers: authHeaders(financeSess.token),
  });
  assert.equal(finHist.status, 404);

  const mnd = await route({
    method: 'POST',
    path: '/api/v2/matching/mandates',
    headers: authHeaders(buyerSess.token),
    body: {
      kind: 'unit',
      right_types: ['cashflow_unit'],
      sector: 'SaaS',
      max_unit_price: 3,
      cashflow_required: true,
      cashflow_months: 2,
      cashflow_factor: 3,
    },
  });
  assert.equal(mnd.status, 200);

  // P1-2: 6-year-old 2020 cashflow MUST NOT qualify (stale window)
  const oldCf = await route({
    method: 'POST',
    path: `/api/v2/listings/${lid}/cashflow`,
    headers: authHeaders(sellerSess.token),
    body: {
      months: [
        { month: '2020-01', net_cashflow_cents: 10000, source_url: 'https://records.loka.test/old/01' },
        { month: '2020-02', net_cashflow_cents: 30000, source_url: 'https://records.loka.test/old/02' },
        { month: '2020-03', net_cashflow_cents: 90000, source_url: 'https://records.loka.test/old/03' },
      ],
    },
  });
  assert.equal(oldCf.status, 200);

  // P1-5: Seller who ALSO holds research role CANNOT self-verify (four-eyes principle)
  const selfVer = await route({
    method: 'POST',
    path: `/api/v2/cashflow/${oldCf.body.records[0].id}/verify`,
    headers: authHeaders(sellerSess.token),
    body: { decision: 'verified' },
  });
  assert.equal(selfVer.status, 403);
  assert.equal(selfVer.body.code, 'SELF_VERIFICATION_FORBIDDEN');

  for (const r of oldCf.body.records) {
    const v = await route({
      method: 'POST',
      path: `/api/v2/cashflow/${r.id}/verify`,
      headers: authHeaders(researchSess.token),
      body: { decision: 'verified' },
    });
    assert.equal(v.status, 200);
  }
  const staleHits = await route({
    method: 'GET',
    path: '/api/v2/matching/hits',
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(staleHits.body.hits[0].match_status, 'pending_verification');
  assert.deepEqual(staleHits.body.hits[0].pending_reasons, ['cashflow_stale_months']);

  // Submit recent consecutive 3 months + a newer rejected month -> MUST disqualify!
  const recentCf = await route({
    method: 'POST',
    path: `/api/v2/listings/${lid}/cashflow`,
    headers: authHeaders(sellerSess.token),
    body: {
      months: [
        { month: '2026-08', net_cashflow_cents: 10000, source_url: 'https://records.loka.test/r/08' },
        { month: '2026-09', net_cashflow_cents: 30000, source_url: 'https://records.loka.test/r/09' },
        { month: '2026-10', net_cashflow_cents: 90000, source_url: 'https://records.loka.test/r/10' },
        { month: '2026-11', net_cashflow_cents: 500, source_url: 'https://records.loka.test/r/11' },
      ],
    },
  });
  for (const r of recentCf.body.records.slice(0, 3)) {
    await route({
      method: 'POST',
      path: `/api/v2/cashflow/${r.id}/verify`,
      headers: authHeaders(researchSess.token),
      body: { decision: 'verified' },
    });
  }
  // While 2026-11 is still submitted -> MUST remain pending_verification
  const pendingNewer = await route({
    method: 'GET',
    path: '/api/v2/matching/hits',
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(pendingNewer.body.hits[0].match_status, 'pending_verification');
  assert.deepEqual(pendingNewer.body.hits[0].pending_reasons, ['cashflow_newer_month_pending']);

  // Reject 2026-11 -> MUST disqualify (hits marked stale)
  await route({
    method: 'POST',
    path: `/api/v2/cashflow/${recentCf.body.records[3].id}/verify`,
    headers: authHeaders(researchSess.token),
    body: { decision: 'rejected', rationale: 'Collapse in Nov' },
  });
  const afterReject = await route({
    method: 'GET',
    path: '/api/v2/matching/hits',
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(afterReject.body.hits[0].match_status, 'stale');

  // Fix 2026-11 to 270000 & verify -> qualifies!
  const fixNov = await route({
    method: 'POST',
    path: `/api/v2/listings/${lid}/cashflow`,
    headers: authHeaders(sellerSess.token),
    body: {
      months: [{ month: '2026-11', net_cashflow_cents: 270000, source_url: 'https://records.loka.test/r/11-ok' }],
    },
  });
  await route({
    method: 'POST',
    path: `/api/v2/cashflow/${fixNov.body.records[0].id}/verify`,
    headers: authHeaders(researchSess.token),
    body: { decision: 'verified' },
  });

  const qHits = await route({
    method: 'GET',
    path: '/api/v2/matching/hits',
    headers: authHeaders(buyerSess.token),
    query: { status: 'qualified' },
  });
  assert.equal(qHits.body.hits.length, 1);

  // P0-1: Promote -> revoke cashflow -> seller accept MUST FAIL (409) & deal cancelled!
  const prom = await route({
    method: 'POST',
    path: `/api/v2/matching/hits/${qHits.body.hits[0].id}/promote`,
    headers: authHeaders(buyerSess.token),
    body: { consent: true },
  });
  assert.equal(prom.status, 200);

  await route({
    method: 'POST',
    path: `/api/v2/cashflow/${fixNov.body.records[0].id}/verify`,
    headers: authHeaders(researchSess.token),
    body: { decision: 'revoked', rationale: 'Found invalid' },
  });

  const acceptAfterRevoke = await route({
    method: 'POST',
    path: `/api/rounds/introductions/${prom.body.id}/accept`,
    headers: authHeaders(sellerSess.token),
    body: { consent: true, email: seller.email },
  });
  assert.equal(acceptAfterRevoke.status, 409);

  // P1-5: Suspended listing CANNOT be reactivated by seller edit
  await pool.query(`UPDATE sale_listings SET active = FALSE, listing_status = 'suspended' WHERE id = $1`, [lid]);
  const reactivateSuspended = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(sellerSess.token),
    body: {
      listing_id: lid,
      kind: 'unit',
      right_type: 'cashflow_unit',
      name: 'Real Sec Co',
      sector: 'SaaS',
      description: 'Trying to self-unsuspend',
      mrr: 10000,
      margin: 40,
      available_units: 200,
      unit_price: 2.5,
      expires_at: '2099-01-01T00:00:00Z',
      seller_authorized: true,
    },
  });
  assert.equal(reactivateSuspended.status, 403);
  assert.equal(reactivateSuspended.body.code, 'LISTING_SUSPENDED');

  // P2-1 + P2-2 + P1-5 (mandate close cancels accepted deal): fresh listing -> accept -> ask-records -> dossier snapshots -> close mandate cancels deal!
  const lid2Res = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(sellerSess.token),
    body: {
      workspace_key: 'ws-real-sec-2',
      kind: 'unit',
      right_type: 'cashflow_unit',
      name: 'Real Sec Co 2',
      sector: 'SaaS',
      description: 'Second unit listing',
      mrr: 10000,
      margin: 40,
      available_units: 300,
      unit_price: 2,
      expires_at: '2099-01-01T00:00:00Z',
      seller_authorized: true,
    },
  });
  const cf2 = await route({
    method: 'POST',
    path: `/api/v2/listings/${lid2Res.body.id}/cashflow`,
    headers: authHeaders(sellerSess.token),
    body: {
      months: [
        { month: '2026-09', net_cashflow_cents: 10000, source_url: 'https://records.loka.test/c2/09' },
        { month: '2026-10', net_cashflow_cents: 30000, source_url: 'https://records.loka.test/c2/10' },
        { month: '2026-11', net_cashflow_cents: 90000, source_url: 'https://records.loka.test/c2/11' },
      ],
    },
  });
  for (const r of cf2.body.records) {
    await route({
      method: 'POST',
      path: `/api/v2/cashflow/${r.id}/verify`,
      headers: authHeaders(researchSess.token),
      body: { decision: 'verified' },
    });
  }
  const hit2 = (await route({
    method: 'GET',
    path: '/api/v2/matching/hits',
    headers: authHeaders(buyerSess.token),
    query: { status: 'qualified' },
  })).body.hits.find((h) => h.listing_id === lid2Res.body.id);

  const prom2 = await route({
    method: 'POST',
    path: `/api/v2/matching/hits/${hit2.id}/promote`,
    headers: authHeaders(buyerSess.token),
    body: { consent: true },
  });
  const acc2 = await route({
    method: 'POST',
    path: `/api/rounds/introductions/${prom2.body.id}/accept`,
    headers: authHeaders(sellerSess.token),
    body: { consent: true, email: seller.email },
  });
  assert.equal(acc2.status, 200);

  // P2-1: Dossier exposes full unit snapshots
  const dossier2 = await route({
    method: 'GET',
    path: `/api/v2/deals/${prom2.body.deal_no}`,
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(dossier2.status, 200);
  assert.equal(dossier2.body.deal.snapshot_right_type, 'cashflow_unit');
  assert.equal(dossier2.body.deal.snapshot_available_units, 300);
  assert.equal(dossier2.body.deal.snapshot_unit_price_cents, 200);
  assert.equal(dossier2.body.match.snapshot_unit_price_cents, 200);

  // P2-2: Accepted Agent-matched deal CAN invoke ask-records!
  const askRec2 = await route({
    method: 'POST',
    path: `/api/rounds/introductions/${prom2.body.id}/ask-records`,
    headers: authHeaders(buyerSess.token),
    body: { consent: true, period_start: '2026-09' },
  });
  assert.equal(askRec2.status, 200);

  // P1-5: Closing mandate automatically cancels accepted deal & revokes disclosure
  const closeMnd = await route({
    method: 'POST',
    path: `/api/v2/matching/mandates/${mnd.body.mandate.id}/status`,
    headers: authHeaders(buyerSess.token),
    body: { status: 'closed' },
  });
  assert.equal(closeMnd.status, 200);

  const dossierAfterClose = await route({
    method: 'GET',
    path: `/api/v2/deals/${prom2.body.deal_no}`,
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(dossierAfterClose.body.deal.status, 'cancelled');
  assert.equal(dossierAfterClose.body.match.status, 'cancelled');
  assert.equal(dossierAfterClose.body.match.seller_contact_email, null);

  // P2-4: Invalid trigger_source returns 400
  const badSweep = await route({
    method: 'POST',
    path: '/api/v2/matching/sweep',
    headers: authHeaders(researchSess.token),
    body: { trigger_source: 'invalid_source' },
  });
  assert.equal(badSweep.status, 400);
});
