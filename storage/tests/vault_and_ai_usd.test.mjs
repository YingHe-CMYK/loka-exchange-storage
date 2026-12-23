import test from 'node:test';
import assert from 'node:assert/strict';
import { createGuardedPool } from '../postgres/client.mjs';
import { dropDatabase, ensureDatabase, ensureUp } from '../postgres/docker-pg.mjs';
import { runMigrations } from '../postgres/migrate.mjs';
import { createSession, ensureUser, registerStaffOperator } from '../api/auth.mjs';
import { createExchangeRouter } from '../api/compat-router.mjs';
import { decryptJsonPayload, encryptJsonPayload, getMasterKey } from '../api/crypto.mjs';

const TEST_DB = 'loka_exchange_vault_aiusd_test';

async function setupDb(t) {
  const pgInfo = ensureUp();
  dropDatabase(TEST_DB);
  ensureDatabase(TEST_DB);
  const url = pgInfo.url.replace(/\/[^/]+$/, `/${TEST_DB}`);
  const pool = createGuardedPool(url);
  await runMigrations(pool);
  t.after(async () => {
    await pool.end();
  });
  return { pool, route: createExchangeRouter(pool) };
}

const bearer = (token) => ({ authorization: `Bearer ${token}` });

test('crypto refuses fallback master key in production and detects GCM tampering / AAD swap', () => {
  assert.throws(() => getMasterKey({ NODE_ENV: 'production' }), /master key must be provided/i);
  const box = encryptJsonPayload({ secret: 'hello' }, 'user_pii_vault:u1');
  assert.deepEqual(decryptJsonPayload(box, 'user_pii_vault:u1'), { secret: 'hello' });
  // Swapped AAD context must fail
  assert.throws(() => decryptJsonPayload(box, 'user_pii_vault:u2'), /integrity check failed/i);
  // Tampered ciphertext must fail auth tag check
  const tampered = { ...box, ciphertextB64: Buffer.from('tampered').toString('base64') };
  assert.throws(() => decryptJsonPayload(tampered, 'user_pii_vault:u1'), /integrity check failed/i);
});

test('encrypted user PII vault, full deal artifact archive, and strict access auditing', async (t) => {
  const { pool, route } = await setupDb(t);

  const buyer = await ensureUser(pool, { email: 'vault-buyer@loka.test', displayName: 'Vault Buyer' });
  const seller = await ensureUser(pool, { email: 'vault-seller@loka.test', displayName: 'Vault Seller' });
  const outsider = await ensureUser(pool, { email: 'vault-outsider@loka.test' });
  const admin = await ensureUser(pool, { email: 'vault-admin@loka.test', roles: ['admin'] });

  const buyerTok = (await createSession(pool, { userId: buyer.id })).token;
  const sellerTok = (await createSession(pool, { userId: seller.id })).token;
  const outsiderTok = (await createSession(pool, { userId: outsider.id })).token;
  const adminTok = (await createSession(pool, { userId: admin.id })).token;

  // 1. Write sensitive PII to vault
  const sensitivePayload = {
    legal_name: 'Alice Zhang Institutional LP',
    phone: '+1-415-555-0199',
    fund_name: 'Redwood Cashflow Partners',
    investment_mandate: 'Acquire profitable AI SaaS with >$3k MRR',
    bank_routing_last4: '8842',
  };
  const writeRes = await route({
    method: 'POST',
    path: `/api/v2/users/${buyer.id}/vault`,
    headers: bearer(buyerTok),
    body: sensitivePayload,
  });
  assert.equal(writeRes.status, 200);
  assert.equal(writeRes.body.key_version, 'local-v1');

  // Verify raw DB table contains ZERO plaintext sensitive fields
  const rawRow = (await pool.query('SELECT * FROM user_pii_vault WHERE user_id = $1', [buyer.id])).rows[0];
  const rawSerialized = JSON.stringify(rawRow);
  assert.ok(!rawSerialized.includes('Alice Zhang'));
  assert.ok(!rawSerialized.includes('415-555-0199'));
  assert.ok(!rawSerialized.includes('Redwood Cashflow'));
  assert.ok(!rawSerialized.includes('8842'));

  // Outsider cannot read or write buyer's vault
  assert.equal(
    (await route({ method: 'GET', path: `/api/v2/users/${buyer.id}/vault`, headers: bearer(outsiderTok) })).status,
    404
  );
  assert.equal(
    (
      await route({
        method: 'POST',
        path: `/api/v2/users/${buyer.id}/vault`,
        headers: bearer(outsiderTok),
        body: { notes: 'hijack' },
      })
    ).status,
    403
  );

  // Owner decrypts vault cleanly & logs pii_vault_read audit event
  const selfRead = await route({
    method: 'GET',
    path: `/api/v2/users/${buyer.id}/vault`,
    headers: bearer(buyerTok),
  });
  assert.equal(selfRead.status, 200);
  assert.deepEqual(selfRead.body.data, sensitivePayload);

  // Admin must provide explicit audit reason (>= 5 chars)
  const adminNoReason = await route({
    method: 'GET',
    path: `/api/v2/users/${buyer.id}/vault`,
    headers: bearer(adminTok),
    query: { reason: 'hi' },
  });
  assert.equal(adminNoReason.status, 400);

  const adminWithReason = await route({
    method: 'GET',
    path: `/api/v2/users/${buyer.id}/vault`,
    headers: bearer(adminTok),
    query: { reason: 'Compliance KYC review ticket #402' },
  });
  assert.equal(adminWithReason.status, 200);
  assert.equal(adminWithReason.body.data.fund_name, 'Redwood Cashflow Partners');

  const vaultAudit = await route({
    method: 'GET',
    path: '/api/v2/audit',
    headers: bearer(adminTok),
    query: { entity_type: 'user_pii_vault', entity_id: buyer.id },
  });
  assert.equal(vaultAudit.status, 200);
  assert.equal(vaultAudit.body.events.filter((e) => e.action === 'pii_vault_read').length, 2);

  // 2. Save encrypted user profile record (twin passage / investor mandate)
  const recRes = await route({
    method: 'POST',
    path: `/api/v2/users/${buyer.id}/profile-records`,
    headers: bearer(buyerTok),
    body: {
      record_kind: 'investor_mandate',
      payload: { preferred_sectors: ['SaaS', 'AI4Life'], min_nrr: 110 },
      public_metadata: { label: 'Q4 Mandate' },
      encrypt: true,
    },
  });
  assert.equal(recRes.status, 200);
  assert.equal(recRes.body.is_encrypted, true);

  // 3. Create a unified deal and archive encrypted financial dialog turn + staff-only memo
  const lst = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: bearer(sellerTok),
    body: { workspace_key: 'v1', name: 'Vault SaaS', sector: 'SaaS', description: 'Clean cashflow', asking: 40000, mrr: 2000, margin: 50 },
  });
  const dem = await route({
    method: 'POST',
    path: '/api/rounds/briefs',
    headers: bearer(buyerTok),
    body: { kind: 'business', text: 'Buy 100% of a SaaS company', sector: 'SaaS', max_price: 50000, min_mrr: 1500, confirmed: true, email: buyer.email },
  });
  const intro = await route({
    method: 'POST',
    path: `/api/rounds/briefs/${dem.body.id}/request`,
    headers: bearer(buyerTok),
    body: { listing_id: lst.body.id, consent: true, asking: 40000, mrr: 2000 },
  });
  const dealNo = intro.body.deal_no;

  const dialogArt = await route({
    method: 'POST',
    path: `/api/v2/deals/${dealNo}/artifacts`,
    headers: bearer(buyerTok),
    body: {
      artifact_type: 'financial_dialog_turn',
      title: 'Initial valuation question',
      payload: { question: 'Confirm churn over last 3 months', target_multiple: 2.5 },
      visibility: 'participants',
      encrypt: true,
    },
  });
  assert.equal(dialogArt.status, 200);

  const staffArt = await route({
    method: 'POST',
    path: `/api/v2/deals/${dealNo}/artifacts`,
    headers: bearer(adminTok),
    body: {
      artifact_type: 'diligence_memo',
      title: 'Internal risk notes',
      payload: { risk_level: 'low' },
      visibility: 'staff_only',
      encrypt: false,
    },
  });
  assert.equal(staffArt.status, 200);

  // Buyer sees participant artifact (decrypted) but NOT staff_only artifact
  const buyerArts = await route({
    method: 'GET',
    path: `/api/v2/deals/${dealNo}/artifacts`,
    headers: bearer(buyerTok),
  });
  assert.equal(buyerArts.status, 200);
  assert.equal(buyerArts.body.artifacts.length, 1);
  assert.equal(buyerArts.body.artifacts[0].payload.target_multiple, 2.5);

  // Admin sees both artifacts
  const adminArts = await route({
    method: 'GET',
    path: `/api/v2/deals/${dealNo}/artifacts`,
    headers: bearer(adminTok),
  });
  assert.equal(adminArts.body.artifacts.length, 2);

  // DB trigger enforces append-only on deal_artifacts
  await assert.rejects(() => pool.query('DELETE FROM deal_artifacts'));

  // 4. Unified 360° User Archive Summary
  const archive = await route({
    method: 'GET',
    path: `/api/v2/users/${buyer.id}/archive`,
    headers: bearer(buyerTok),
  });
  assert.equal(archive.status, 200);
  assert.equal(archive.body.pii_vault_status.key_version, 'local-v1');
  assert.equal(archive.body.deals.length, 1);
  assert.equal(archive.body.deals[0].deal_no, dealNo);
  assert.equal(archive.body.profile_records.length, 1);
});

test('AI USD double-entry ledger, reputation tier caps, verified escrow settlement, and DB zero-sum enforcement', async (t) => {
  const { pool, route } = await setupDb(t);

  const buyer = await ensureUser(pool, { email: 'aiusd-buyer@loka.test' });
  const seller = await ensureUser(pool, { email: 'aiusd-seller@loka.test' });
  const researcher = await ensureUser(pool, { email: 'aiusd-research@loka.test', roles: ['research'] });
  const finance = await ensureUser(pool, { email: 'aiusd-finance@loka.test', roles: ['finance'] });
  const admin = await ensureUser(pool, { email: 'aiusd-admin@loka.test', roles: ['admin'] });
  await registerStaffOperator(pool, { operatorId: 'op_res_aiusd', userId: researcher.id, roleCode: 'research' });
  await registerStaffOperator(pool, { operatorId: 'op_fin_aiusd', userId: finance.id, roleCode: 'finance' });

  const buyerTok = (await createSession(pool, { userId: buyer.id })).token;
  const sellerTok = (await createSession(pool, { userId: seller.id })).token;
  const researchTok = (await createSession(pool, { userId: researcher.id })).token;
  const financeTok = (await createSession(pool, { userId: finance.id })).token;
  const adminTok = (await createSession(pool, { userId: admin.id })).token;

  // 1. Sandbox mint 10,000 AI USD to buyer (idempotent on key)
  const mint1 = await route({
    method: 'POST',
    path: '/api/v2/ai-usd/mint',
    headers: bearer(financeTok),
    body: { user_id: buyer.id, amount_ai_usd: 10000, idempotency_key: 'mint-buyer-001' },
  });
  assert.equal(mint1.status, 200);
  assert.equal(mint1.body.idempotent, false);

  const mintReplay = await route({
    method: 'POST',
    path: '/api/v2/ai-usd/mint',
    headers: bearer(financeTok),
    body: { user_id: buyer.id, amount_ai_usd: 10000, idempotency_key: 'mint-buyer-001' },
  });
  assert.equal(mintReplay.status, 200);
  assert.equal(mintReplay.body.idempotent, true);
  assert.equal(mintReplay.body.journal.journal_no, mint1.body.journal.journal_no);

  // Regular user cannot mint
  assert.equal(
    (
      await route({
        method: 'POST',
        path: '/api/v2/ai-usd/mint',
        headers: bearer(buyerTok),
        body: { user_id: buyer.id, amount_ai_usd: 100, idempotency_key: 'mint-hijack' },
      })
    ).status,
    403
  );

  // 2. Establish an accepted deal with verified seller evidence
  const lst = await route({
    method: 'POST',
    path: '/api/rounds/sales/publish',
    headers: bearer(sellerTok),
    body: { workspace_key: 'ai1', name: 'Cashflow AI Co', sector: 'SaaS', description: 'Steady MRR', asking: 4000, mrr: 500, margin: 60 },
  });
  const dem = await route({
    method: 'POST',
    path: '/api/rounds/briefs',
    headers: bearer(buyerTok),
    body: { kind: 'business', text: 'Buy 100% of Cashflow AI Co', sector: 'SaaS', max_price: 10000, min_mrr: 400, confirmed: true, email: buyer.email },
  });
  const intro = await route({
    method: 'POST',
    path: `/api/rounds/briefs/${dem.body.id}/request`,
    headers: bearer(buyerTok),
    body: { listing_id: lst.body.id, consent: true, asking: 4000, mrr: 500 },
  });
  const matchId = intro.body.id;
  const dealNo = intro.body.deal_no;

  await route({
    method: 'POST',
    path: `/api/rounds/introductions/${matchId}/accept`,
    headers: bearer(sellerTok),
    body: { consent: true, email: seller.email },
  });

  // 3. Reputation-tier escrow limit check: T0_unverified limit is 5,000 AI USD
  const overLimit = await route({
    method: 'POST',
    path: '/api/v2/ai-usd/escrow/lock',
    headers: bearer(buyerTok),
    body: { deal_no: dealNo, amount_ai_usd: 6000, idempotency_key: 'esc-over-1' },
  });
  assert.equal(overLimit.status, 403);
  assert.equal(overLimit.body.code, 'REPUTATION_LIMIT_EXCEEDED');

  // Lock 4,000 AI USD into deal escrow
  const lockOk = await route({
    method: 'POST',
    path: '/api/v2/ai-usd/escrow/lock',
    headers: bearer(buyerTok),
    body: { deal_no: dealNo, amount_ai_usd: 4000, idempotency_key: 'esc-lock-1' },
  });
  assert.equal(lockOk.status, 200);

  // Share seller payout statement -> submit evidence (unverified yet)
  await route({
    method: 'POST',
    path: `/api/rounds/introductions/${matchId}/ask-records`,
    headers: bearer(buyerTok),
    body: { consent: true, period_start: '2026-07' },
  });
  const shared = await route({
    method: 'POST',
    path: `/api/rounds/introductions/${matchId}/share-records`,
    headers: bearer(sellerTok),
    body: {
      consent: true,
      months: [
        { month: '2026-07', subscription: 50000, one_time: 0, refund: 0, fee: 1500, received: 48500, mrr: 50000 },
        { month: '2026-08', subscription: 52000, one_time: 0, refund: 0, fee: 1560, received: 50440, mrr: 52000 },
        { month: '2026-09', subscription: 54000, one_time: 0, refund: 0, fee: 1620, received: 52380, mrr: 54000 },
      ],
    },
  });
  const evidenceId = shared.body.evidence_record_id;

  // Cannot settle escrow before evidence is verified (409)
  const prematureSettle = await route({
    method: 'POST',
    path: '/api/v2/ai-usd/escrow/settle',
    headers: bearer(financeTok),
    body: { deal_no: dealNo, evidence_record_id: evidenceId, fee_bps: 100, idempotency_key: 'settle-early' },
  });
  assert.equal(prematureSettle.status, 409);
  assert.equal(prematureSettle.body.code, 'VERIFIED_EVIDENCE_REQUIRED');

  // Research verifies evidence -> Finance settles escrow (1% fee = 40 AI USD, seller = 3,960 AI USD)
  assert.equal(
    (
      await route({
        method: 'POST',
        path: `/api/v2/evidence/${evidenceId}/verify`,
        headers: bearer(researchTok),
        body: { decision: 'verified', rationale: 'Payout totals verified.' },
      })
    ).status,
    200
  );

  const settled = await route({
    method: 'POST',
    path: '/api/v2/ai-usd/escrow/settle',
    headers: bearer(financeTok),
    body: { deal_no: dealNo, evidence_record_id: evidenceId, fee_bps: 100, idempotency_key: 'settle-final-1' },
  });
  assert.equal(settled.status, 200);
  assert.equal(settled.body.seller_received_micro, 3_960_000_000);
  assert.equal(settled.body.fee_micro, 40_000_000);

  // Verify balances & reputation tier upgrades
  const buyerStmt = await route({ method: 'GET', path: `/api/v2/ai-usd/accounts/${buyer.id}`, headers: bearer(buyerTok) });
  const sellerStmt = await route({ method: 'GET', path: `/api/v2/ai-usd/accounts/${seller.id}`, headers: bearer(sellerTok) });
  assert.equal(buyerStmt.body.balance_ai_usd, 6000);
  assert.equal(buyerStmt.body.reputation_tier, 'T1_verified'); // upgraded from T0_unverified!
  assert.equal(buyerStmt.body.single_deal_limit_ai_usd, 25000);
  assert.equal(sellerStmt.body.balance_ai_usd, 3960);
  assert.equal(sellerStmt.body.reputation_tier, 'T2_trusted'); // 5 + 15 + 15 = 35 pts, 1 verified deal!

  // Verify global double-entry sum across ALL ledger lines is strictly 0
  const globalSum = (await pool.query('SELECT COALESCE(SUM(amount_micro), 0)::bigint AS s FROM ai_usd_ledger_lines')).rows[0].s;
  assert.equal(Number(globalSum), 0);

  // Direct DB tampering tests: unbalanced journal & ledger mutation must fail
  await assert.rejects(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO ai_usd_journal_entries (id, journal_no, idempotency_key, entry_type, memo)
         VALUES ('jrn_bad', 'JRN-20261223-BAD00001', 'bad-key', 'sandbox_mint', 'unbalanced test')`
      );
      await client.query(
        `INSERT INTO ai_usd_ledger_lines (journal_id, account_id, amount_micro, balance_after_micro)
         VALUES ('jrn_bad', 'acct_aiusd_platform_fee', 1000, 1000)`
      );
      await client.query('COMMIT');
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      client.release();
    }
  }, /at least 2 ledger lines|unbalanced/i);

  await assert.rejects(() => pool.query('DELETE FROM ai_usd_ledger_lines'));
  await assert.rejects(() => pool.query("UPDATE ai_usd_journal_entries SET memo = 'tampered'"));

  // 4. Admin kill-switch disables AI USD immediately
  const disableRes = await route({
    method: 'POST',
    path: '/api/v2/ai-usd/mode',
    headers: bearer(adminTok),
    body: { mode: 'disabled' },
  });
  assert.equal(disableRes.status, 200);

  const blockedMint = await route({
    method: 'POST',
    path: '/api/v2/ai-usd/mint',
    headers: bearer(financeTok),
    body: { user_id: buyer.id, amount_ai_usd: 100, idempotency_key: 'mint-while-disabled' },
  });
  assert.equal(blockedMint.status, 403);
  assert.equal(blockedMint.body.code, 'AI_USD_DISABLED');
});
