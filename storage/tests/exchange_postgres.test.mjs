import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createGuardedPool } from '../postgres/client.mjs';
import { dropDatabase, ensureDatabase, ensureUp } from '../postgres/docker-pg.mjs';
import { runMigrations } from '../postgres/migrate.mjs';
import {
  createSession,
  ensureUser,
  registerStaffOperator,
  revokeSession,
} from '../api/auth.mjs';
import { createExchangeRouter } from '../api/compat-router.mjs';
import { startLocalApiServer } from '../api/server.mjs';

const TEST_DB = 'loka_exchange_api_test';

async function setupFreshTestDb(t) {
  const pgInfo = ensureUp();
  dropDatabase(TEST_DB);
  ensureDatabase(TEST_DB);
  const url = pgInfo.url.replace(/\/[^/]+$/, `/${TEST_DB}`);
  const pool = createGuardedPool(url);
  await runMigrations(pool);
  t.after(async () => {
    await pool.end();
  });
  return { pool, url, route: createExchangeRouter(pool) };
}

function authHeaders(token, extra = {}) {
  return {
    authorization: `Bearer ${token}`,
    ...extra,
  };
}

test('full unified deal lifecycle: RBAC, matching, bilateral confirmation, evidence, reputation, reversal, and immutable audit', async (t) => {
  const { pool, route } = await setupFreshTestDb(t);

  // Provision users & roles server-side
  const seller = await ensureUser(pool, { email: 'seller@example.test', displayName: 'Seller Co' });
  const buyer = await ensureUser(pool, { email: 'buyer@example.test', displayName: 'Buyer Fund' });
  const outsider = await ensureUser(pool, { email: 'outsider@example.test', displayName: 'Outsider' });
  const researcher = await ensureUser(pool, {
    email: 'researcher@loka.test',
    displayName: 'Research Op',
    roles: ['research'],
  });
  await registerStaffOperator(pool, {
    operatorId: 'op_research_01',
    userId: researcher.id,
    roleCode: 'research',
  });
  const admin = await ensureUser(pool, {
    email: 'admin@loka.test',
    displayName: 'Governance Admin',
    roles: ['admin'],
  });

  const sellerSess = await createSession(pool, { userId: seller.id });
  const buyerSess = await createSession(pool, { userId: buyer.id });
  const outsiderSess = await createSession(pool, { userId: outsider.id });
  const researchSess = await createSession(pool, { userId: researcher.id });
  const adminSess = await createSession(pool, { userId: admin.id });

  // 1. Auth & AI USD rejection checks
  const unauth = await route({ method: 'POST', path: '/api/rounds/sales/publish', body: {} });
  assert.equal(unauth.status, 401);

  const aiUsdListing = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(sellerSess.token),
    body: {
      workspace_key: 'ws-aiusd',
      name: 'Alpha AI',
      sector: 'SaaS',
      description: 'AI USD test',
      asking: 50000,
      mrr: 2000,
      margin: 40,
      currency: 'AI_USD',
    },
  });
  assert.equal(aiUsdListing.status, 400);
  assert.equal(aiUsdListing.body.code, 'UNSUPPORTED_CURRENCY');

  // 2. Seller publishes listing (idempotent retry returns same ID)
  const offer = {
    workspace_key: 'ws-1',
    name: 'Acme Cashflow SaaS',
    sector: ' SaaS ',
    description: 'Profitable B2B subscription business',
    asking: 80000,
    mrr: 3500,
    margin: 45,
  };
  const pub1 = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(sellerSess.token),
    body: offer,
  });
  assert.equal(pub1.status, 200);
  const listingId = pub1.body.id;

  const pubReplay = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(sellerSess.token),
    body: offer,
  });
  assert.equal(pubReplay.status, 200);
  assert.equal(pubReplay.body.id, listingId);

  // Outsider cannot edit or withdraw seller's listing
  const hijackEdit = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(outsiderSess.token),
    body: { ...offer, listing_id: listingId, asking: 1000 },
  });
  assert.equal(hijackEdit.status, 404);

  const hijackWithdraw = await route({
    method: 'POST',
    path: `/api/rounds/sales/${listingId}/withdraw`,
    headers: authHeaders(outsiderSess.token),
    body: {},
  });
  assert.equal(hijackWithdraw.status, 403);

  // 3. Buyer creates acquisition demand (AI USD / fractional text blocked)
  const badBrief = await route({
    method: 'POST',
    path: '/api/rounds/briefs',
    headers: authHeaders(buyerSess.token),
    body: {
      kind: 'business',
      text: 'I want to buy 20% equity paid in AI USD',
      sector: 'SAAS',
      max_price: 100000,
      min_mrr: 3000,
      confirmed: true,
      email: buyer.email,
    },
  });
  assert.equal(badBrief.status, 400);

  const goodBrief = await route({
    method: 'POST',
    path: '/api/rounds/briefs',
    headers: authHeaders(buyerSess.token),
    body: {
      kind: 'business',
      text: 'Looking to acquire 100% of a profitable SaaS company',
      sector: 'SAAS',
      max_price: 100000,
      min_mrr: 3000,
      confirmed: true,
      email: buyer.email,
    },
  });
  assert.equal(goodBrief.status, 200);
  const demandId = goodBrief.body.id;

  // 4. Candidate match visible to buyer, email NOT revealed yet
  const mineBefore = await route({
    method: 'GET',
    path: '/api/rounds/briefs/mine',
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(mineBefore.status, 200);
  assert.equal(mineBefore.body.matches.length, 1);
  assert.equal(mineBefore.body.matches[0].status, 'eligible');
  assert.ok(!('seller_email' in mineBefore.body.matches[0]));

  // 5. Buyer requests introduction -> unified DEAL-... created
  const introReq = await route({
    method: 'POST',
    path: `/api/rounds/briefs/${demandId}/request`,
    headers: authHeaders(buyerSess.token),
    body: { listing_id: listingId, consent: true, asking: 80000, mrr: 3500 },
  });
  assert.equal(introReq.status, 200);
  assert.match(introReq.body.deal_no, /^DEAL-\d{8}-[A-F0-9]{8}$/);
  const matchId = introReq.body.id;
  const dealNo = introReq.body.deal_no;

  // Idempotent retry returns exact same intro ID and deal_no
  const introReplay = await route({
    method: 'POST',
    path: `/api/rounds/briefs/${demandId}/request`,
    headers: authHeaders(buyerSess.token),
    body: { listing_id: listingId, consent: true, asking: 80000, mrr: 3500 },
  });
  assert.equal(introReplay.status, 200);
  assert.equal(introReplay.body.id, matchId);
  assert.equal(introReplay.body.deal_no, dealNo);

  // Outsider cannot read deal dossier (404 to avoid existence leak)
  const outsiderDossier = await route({
    method: 'GET',
    path: `/api/v2/deals/${dealNo}`,
    headers: authHeaders(outsiderSess.token),
  });
  assert.equal(outsiderDossier.status, 404);

  // Buyer cannot accept on behalf of seller
  const buyerAccept = await route({
    method: 'POST',
    path: `/api/rounds/introductions/${matchId}/accept`,
    headers: authHeaders(buyerSess.token),
    body: { consent: true, email: buyer.email },
  });
  assert.equal(buyerAccept.status, 404);

  // 6. Seller accepts introduction -> bilateral confirmation & mutual email reveal
  const sellerAccept = await route({
    method: 'POST',
    path: `/api/rounds/introductions/${matchId}/accept`,
    headers: authHeaders(sellerSess.token),
    body: { consent: true, email: seller.email },
  });
  assert.equal(sellerAccept.status, 200);
  assert.equal(sellerAccept.body.status, 'accepted');
  assert.equal(sellerAccept.body.deal_no, dealNo);

  const buyerAfterAccept = await route({
    method: 'GET',
    path: '/api/rounds/briefs/mine',
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(buyerAfterAccept.body.matches[0].seller_email, seller.email);
  assert.equal(buyerAfterAccept.body.matches[0].deal_no, dealNo);

  const sellerInbox = await route({
    method: 'GET',
    path: '/api/rounds/introductions/mine',
    headers: authHeaders(sellerSess.token),
  });
  assert.equal(sellerInbox.body.introductions[0].buyer_email, buyer.email);
  assert.equal(sellerInbox.body.introductions[0].deal_no, dealNo);

  // 7. Evidence workflow: buyer requests disclosure -> seller submits 3 months payout totals
  const askRec = await route({
    method: 'POST',
    path: `/api/rounds/introductions/${matchId}/ask-records`,
    headers: authHeaders(buyerSess.token),
    body: { consent: true, period_start: '2026-07' },
  });
  assert.equal(askRec.status, 200);
  assert.equal(askRec.body.deal_no, dealNo);

  const shareRec = await route({
    method: 'POST',
    path: `/api/rounds/introductions/${matchId}/share-records`,
    headers: authHeaders(sellerSess.token),
    body: {
      consent: true,
      months: [
        { month: '2026-07', subscription: 320000, one_time: 10000, refund: 0, fee: 9500, received: 320500, mrr: 350000 },
        { month: '2026-08', subscription: 340000, one_time: 5000, refund: 2000, fee: 10100, received: 332900, mrr: 355000 },
        { month: '2026-09', subscription: 350000, one_time: 0, refund: 0, fee: 10200, received: 339800, mrr: 360000 },
      ],
    },
  });
  assert.equal(shareRec.status, 200);
  assert.equal(shareRec.body.deal_no, dealNo);
  const evidenceId = shareRec.body.evidence_record_id;
  const sharedRepId = shareRec.body.reputation_entry_id;
  assert.ok(evidenceId);
  assert.ok(sharedRepId);

  // Non-research user cannot verify evidence (403)
  const unauthVerify = await route({
    method: 'POST',
    path: `/api/v2/evidence/${evidenceId}/verify`,
    headers: authHeaders(buyerSess.token),
    body: { decision: 'verified' },
  });
  assert.equal(unauthVerify.status, 403);

  // 8. Research staff verifies evidence -> posts verified reputation entry (+15)
  const verified = await route({
    method: 'POST',
    path: `/api/v2/evidence/${evidenceId}/verify`,
    headers: authHeaders(researchSess.token),
    body: { decision: 'verified', rationale: 'Three-month totals reconciled with bank statement.' },
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.body.verification_status, 'verified');
  assert.equal(verified.body.reputation_entry.score_delta, 15);

  // Check seller reputation ledger (+5 shared + 15 verified = 20)
  const repCheck = await route({
    method: 'GET',
    path: `/api/v2/reputation/${seller.id}`,
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(repCheck.status, 200);
  assert.equal(Number(repCheck.body.summary.total_score), 20);
  assert.equal(repCheck.body.entries.length, 2);
  assert.ok(repCheck.body.entries.every((e) => e.deal_no === dealNo && e.evidence_record_id === evidenceId));

  // 9. Unified Deal Dossier links demand, listing, match, bilateral confirmations, evidence, reputation & audit
  const dossierRes = await route({
    method: 'GET',
    path: `/api/v2/deals/${dealNo}`,
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(dossierRes.status, 200);
  assert.equal(dossierRes.body.deal.deal_no, dealNo);
  assert.equal(dossierRes.body.deal.status, 'verified');
  assert.ok(dossierRes.body.deal.buyer_confirmed_at);
  assert.ok(dossierRes.body.deal.seller_confirmed_at);
  assert.equal(dossierRes.body.buyer_demand.id, demandId);
  assert.equal(dossierRes.body.sale_listing.id, listingId);
  assert.equal(dossierRes.body.confirmations.length, 4); // intro_request, intro_accept, disclosure_request, disclosure_share
  assert.equal(dossierRes.body.evidence.length, 1);
  // Buyer cannot see raw seller payout payload_json (only staff & submitting seller see it)
  assert.deepEqual(dossierRes.body.evidence[0].payload_json, {});
  assert.equal(dossierRes.body.reputation.length, 2);
  assert.ok(dossierRes.body.audit_history.length >= 6);

  // Staff CAN see full audit endpoint; regular member gets 403
  const memberAudit = await route({
    method: 'GET',
    path: '/api/v2/audit',
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(memberAudit.status, 403);

  const staffAudit = await route({
    method: 'GET',
    path: '/api/v2/audit',
    headers: authHeaders(researchSess.token),
    query: { deal_no: dealNo },
  });
  assert.equal(staffAudit.status, 200);
  assert.ok(staffAudit.body.events.length >= 6);

  // 10. Governance reversal of reputation entry + DB-level immutability checks
  const nonAdminRev = await route({
    method: 'POST',
    path: `/api/v2/reputation/${sharedRepId}/reverse`,
    headers: authHeaders(researchSess.token),
    body: { reason: 'Not allowed for non-admin' },
  });
  assert.equal(nonAdminRev.status, 403);

  const adminRev = await route({
    method: 'POST',
    path: `/api/v2/reputation/${sharedRepId}/reverse`,
    headers: authHeaders(adminSess.token),
    body: { reason: 'Duplicate credit superseded by verified score.' },
  });
  assert.equal(adminRev.status, 200);
  assert.equal(adminRev.body.reversalEntry.score_delta, -5);

  const repAfterRev = await route({
    method: 'GET',
    path: `/api/v2/reputation/${seller.id}`,
    headers: authHeaders(buyerSess.token),
  });
  assert.equal(Number(repAfterRev.body.summary.total_score), 15);

  // Direct UPDATE/DELETE on audit_events and reputation_entries must fail at DB trigger level
  await assert.rejects(() => pool.query('DELETE FROM audit_events'));
  await assert.rejects(() => pool.query("UPDATE audit_events SET action = 'tampered'"));
  await assert.rejects(() => pool.query('DELETE FROM reputation_entries'));
  await assert.rejects(() => pool.query('UPDATE reputation_entries SET score_delta = 99'));

  // 11. Editing listing price automatically cancels active match, clears email, and logs audit event
  const priceEdit = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: authHeaders(sellerSess.token),
    body: { ...offer, listing_id: listingId, asking: 79000 },
  });
  assert.equal(priceEdit.status, 200);

  const dossierAfterEdit = await route({
    method: 'GET',
    path: `/api/v2/deals/${dealNo}`,
    headers: authHeaders(researchSess.token),
  });
  assert.equal(dossierAfterEdit.body.match.status, 'cancelled');
  assert.equal(dossierAfterEdit.body.match.seller_contact_email, null);
  assert.equal(dossierAfterEdit.body.deal.status, 'cancelled');
  assert.ok(
    dossierAfterEdit.body.audit_history.some((e) => e.action === 'auto_cancel_listing_changed')
  );

  // 12. Revoked session is immediately rejected
  await revokeSession(pool, sellerSess.token);
  const afterRevoke = await route({
    method: 'GET',
    path: '/api/rounds/sales/mine',
    headers: authHeaders(sellerSess.token),
  });
  assert.equal(afterRevoke.status, 401);
});

test('legacy guest workspace claim requires confirmation and preserves listings', async (t) => {
  const { pool, route } = await setupFreshTestDb(t);
  const seller = await ensureUser(pool, { email: 'legacy-seller@example.test' });
  const sellerSess = await createSession(pool, { userId: seller.id });
  const guestId = randomUUID();

  await pool.query(
    `INSERT INTO sale_listings (
       id, seller_user_id, legacy_owner_key, workspace_key, kind,
       name, sector, description, mrr_cents, asking_cents, margin_bps, currency
     ) VALUES ('lst_guest_1', NULL, $1, '1', 'business', 'Legacy Biz', 'SaaS', 'Guest created', 10000, 120000, 3000, 'USD')`,
    [guestId]
  );

  const withoutConfirm = await route({
    method: 'POST',
    path: '/api/rounds/claim-account',
    headers: authHeaders(sellerSess.token, { cookie: `__Host-loka_session=${guestId}` }),
    body: { projects: [] },
  });
  assert.equal(withoutConfirm.status, 409);

  const withConfirm = await route({
    method: 'POST',
    path: '/api/rounds/claim-account',
    headers: authHeaders(sellerSess.token, { cookie: `__Host-loka_session=${guestId}` }),
    body: { projects: [], claim_sales: true },
  });
  assert.equal(withConfirm.status, 200);

  const mine = await route({
    method: 'GET',
    path: '/api/rounds/sales/mine',
    headers: authHeaders(sellerSess.token),
  });
  assert.equal(mine.status, 200);
  assert.equal(mine.body.listings.length, 1);
  assert.equal(mine.body.listings[0].id, 'lst_guest_1');
});

test('local HTTP server serves guarded API on 127.0.0.1', async (t) => {
  const { url } = await setupFreshTestDb(t);
  const srv = await startLocalApiServer({ port: 0, connectionString: url });
  t.after(async () => {
    await srv.close();
  });

  const res = await fetch(`http://127.0.0.1:${srv.port}/api/rounds/sales`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body, { listings: [] });
});
