// Strict double-entry, append-only AI USD Ledger service.
// Precision: 1 AI_USD = 1,000,000 micro-units (exact integer BIGINT).
// Features:
// - Feature-flag kill-switch ('disabled' | 'sandbox' | 'enabled')
// - Deadlock-free deterministic account locking (ORDER BY id FOR UPDATE)
// - Database deferrable zero-sum constraint trigger (SUM(amount_micro) = 0)
// - Non-negative balance enforcement for all user & escrow accounts
// - Reputation-tier single-deal escrow limit enforcement
// - Unified deal_no & verified evidence linkage + automatic reputation credit

import { randomBytes } from 'node:crypto';
import { withTransaction } from '../postgres/client.mjs';
import { recordAuditEvent } from './audit.mjs';
import { hasStaffRole, requireAuth, requirePermission } from './auth.mjs';
import { ApiError, newId } from './errors.mjs';
import { postReputationInTx } from './reputation.mjs';

export const AI_USD_MICRO_SCALE = 1_000_000;
export const TREASURY_MINT_ACCOUNT = 'acct_aiusd_treasury_mint';
export const PLATFORM_FEE_ACCOUNT = 'acct_aiusd_platform_fee';

export function generateJournalNo(date = new Date()) {
  const ymd = date.toISOString().slice(0, 10).replaceAll('-', '');
  const suffix = randomBytes(4).toString('hex').toUpperCase();
  return `JRN-${ymd}-${suffix}`;
}

export function aiUsdToMicro(amount) {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 1e9) {
    return null;
  }
  const micro = Math.round(amount * AI_USD_MICRO_SCALE);
  if (!Number.isSafeInteger(micro) || micro <= 0) return null;
  return micro;
}

export async function getAiUsdMode(clientOrPool) {
  const { rows } = await clientOrPool.query(
    "SELECT value FROM system_feature_flags WHERE key = 'ai_usd_mode'"
  );
  return rows[0]?.value || 'disabled';
}

export async function setAiUsdMode(pool, principal, mode) {
  requirePermission(principal, 'ai_usd:config', 'Admin permission required to configure AI USD mode.');
  if (!['disabled', 'sandbox', 'enabled'].includes(mode)) {
    throw new ApiError(400, 'ai_usd_mode must be disabled, sandbox, or enabled.');
  }
  return withTransaction(pool, async (client) => {
    const prev = await getAiUsdMode(client);
    await client.query(
      `INSERT INTO system_feature_flags (key, value, updated_by_user_id, updated_at)
       VALUES ('ai_usd_mode', $1, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by_user_id = EXCLUDED.updated_by_user_id, updated_at = NOW()`,
      [mode, principal.userId]
    );
    await recordAuditEvent(client, {
      entityType: 'system_feature_flag',
      entityId: 'ai_usd_mode',
      action: 'feature_flag_updated',
      fromStatus: prev,
      toStatus: mode,
      actorUserId: principal.userId,
      actorRole: 'admin',
    });
    return { ok: true, key: 'ai_usd_mode', value: mode };
  });
}

async function assertAiUsdActive(client, { requireSandbox = false } = {}) {
  const mode = await getAiUsdMode(client);
  if (mode === 'disabled') {
    throw new ApiError(403, 'AI USD ledger is currently disabled by system policy.', 'AI_USD_DISABLED');
  }
  if (requireSandbox && mode !== 'sandbox') {
    throw new ApiError(403, 'Sandbox minting is only permitted when ai_usd_mode = sandbox.', 'SANDBOX_ONLY');
  }
  return mode;
}

export async function ensureUserAiUsdAccount(client, userId) {
  const existing = await client.query(
    `SELECT id, owner_user_id, account_type, balance_micro, status
       FROM ai_usd_accounts
      WHERE owner_user_id = $1 AND account_type = 'user_available'`,
    [userId]
  );
  if (existing.rowCount > 0) return existing.rows[0];

  const accountId = `acct_aiusd_u_${userId.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 48)}`;
  const inserted = await client.query(
    `INSERT INTO ai_usd_accounts (id, owner_user_id, account_type, currency, allow_negative, balance_micro)
     VALUES ($1, $2, 'user_available', 'AI_USD', FALSE, 0)
     ON CONFLICT (owner_user_id) WHERE account_type = 'user_available' DO NOTHING
     RETURNING id, owner_user_id, account_type, balance_micro, status`,
    [accountId, userId]
  );
  if (inserted.rowCount > 0) return inserted.rows[0];
  const reload = await client.query(
    `SELECT id, owner_user_id, account_type, balance_micro, status
       FROM ai_usd_accounts
      WHERE owner_user_id = $1 AND account_type = 'user_available'`,
    [userId]
  );
  return reload.rows[0];
}

export async function ensureDealEscrowAccount(client, dealId) {
  const existing = await client.query(
    `SELECT id, deal_id, account_type, balance_micro, status
       FROM ai_usd_accounts
      WHERE deal_id = $1 AND account_type = 'deal_escrow'`,
    [dealId]
  );
  if (existing.rowCount > 0) return existing.rows[0];

  const accountId = `acct_aiusd_esc_${dealId.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 48)}`;
  const inserted = await client.query(
    `INSERT INTO ai_usd_accounts (id, deal_id, account_type, currency, allow_negative, balance_micro)
     VALUES ($1, $2, 'deal_escrow', 'AI_USD', FALSE, 0)
     ON CONFLICT (deal_id) WHERE account_type = 'deal_escrow' DO NOTHING
     RETURNING id, deal_id, account_type, balance_micro, status`,
    [accountId, dealId]
  );
  if (inserted.rowCount > 0) return inserted.rows[0];
  const reload = await client.query(
    `SELECT id, deal_id, account_type, balance_micro, status
       FROM ai_usd_accounts
      WHERE deal_id = $1 AND account_type = 'deal_escrow'`,
    [dealId]
  );
  return reload.rows[0];
}

/**
 * Core double-entry posting primitive inside an open transaction.
 * Locks all involved accounts in deterministic ascending ID order to prevent deadlocks.
 */
export async function postBalancedJournalInTx(
  client,
  {
    idempotencyKey,
    entryType,
    dealId = null,
    dealNo = null,
    evidenceRecordId = null,
    actorUserId = null,
    actorRole = 'system',
    memo,
    metadata = {},
    lines,
  }
) {
  if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim() || idempotencyKey.length > 160) {
    throw new ApiError(400, 'A valid idempotency_key is required.', 'INVALID_IDEMPOTENCY_KEY');
  }
  if (!Array.isArray(lines) || lines.length < 2) {
    throw new ApiError(400, 'Double-entry journal requires at least 2 ledger lines.', 'INVALID_JOURNAL_LINES');
  }
  let netSum = 0n;
  for (const l of lines) {
    if (!l || typeof l.accountId !== 'string' || !Number.isSafeInteger(l.amountMicro) || l.amountMicro === 0) {
      throw new ApiError(400, 'Each ledger line requires accountId and non-zero integer amountMicro.', 'INVALID_LINE');
    }
    netSum += BigInt(l.amountMicro);
  }
  if (netSum !== 0n) {
    throw new ApiError(400, `Unbalanced AI USD journal (net=${netSum.toString()}, must be 0).`, 'UNBALANCED_JOURNAL');
  }

  // Idempotent replay check
  const prior = await client.query(
    `SELECT id, journal_no, entry_type, deal_no, created_at
       FROM ai_usd_journal_entries
      WHERE idempotency_key = $1`,
    [idempotencyKey]
  );
  if (prior.rowCount > 0) {
    return { journal: prior.rows[0], idempotent: true };
  }

  // Lock all affected accounts in sorted ID order (deadlock-free)
  const accountIds = [...new Set(lines.map((l) => l.accountId))].sort();
  const acctRes = await client.query(
    `SELECT id, allow_negative, balance_micro, status
       FROM ai_usd_accounts
      WHERE id = ANY($1::text[])
      ORDER BY id ASC
      FOR UPDATE`,
    [accountIds]
  );
  if (acctRes.rowCount !== accountIds.length) {
    throw new ApiError(404, 'One or more AI USD accounts do not exist.', 'ACCOUNT_NOT_FOUND');
  }

  const acctMap = new Map();
  for (const row of acctRes.rows) {
    if (row.status !== 'active') {
      throw new ApiError(409, `AI USD account ${row.id} is ${row.status}.`, 'ACCOUNT_NOT_ACTIVE');
    }
    acctMap.set(row.id, {
      ...row,
      balanceBig: BigInt(row.balance_micro),
    });
  }

  const journalId = newId('jrn');
  const journalNo = generateJournalNo();

  const jRes = await client.query(
    `INSERT INTO ai_usd_journal_entries (
       id, journal_no, idempotency_key, currency, entry_type,
       deal_id, deal_no, evidence_record_id, actor_user_id, memo, metadata_json
     ) VALUES ($1,$2,$3,'AI_USD',$4,$5,$6,$7,$8,$9,$10::jsonb)
     RETURNING id, journal_no, entry_type, deal_no, created_at`,
    [
      journalId,
      journalNo,
      idempotencyKey,
      entryType,
      dealId,
      dealNo,
      evidenceRecordId,
      actorUserId,
      String(memo || entryType).slice(0, 500),
      JSON.stringify(metadata || {}),
    ]
  );

  for (const l of lines) {
    const acct = acctMap.get(l.accountId);
    const nextBal = acct.balanceBig + BigInt(l.amountMicro);
    if (!acct.allow_negative && nextBal < 0n) {
      throw new ApiError(409, 'Insufficient AI USD balance for this operation.', 'INSUFFICIENT_AI_USD_BALANCE');
    }
    acct.balanceBig = nextBal;

    await client.query(
      `INSERT INTO ai_usd_ledger_lines (journal_id, account_id, amount_micro, balance_after_micro)
       VALUES ($1, $2, $3, $4)`,
      [journalId, l.accountId, l.amountMicro, nextBal.toString()]
    );
  }

  for (const [id, acct] of acctMap.entries()) {
    await client.query(
      'UPDATE ai_usd_accounts SET balance_micro = $1, updated_at = NOW() WHERE id = $2',
      [acct.balanceBig.toString(), id]
    );
  }

  await recordAuditEvent(client, {
    dealId,
    dealNo,
    entityType: 'ai_usd_journal',
    entityId: journalId,
    action: `ai_usd_${entryType}`,
    toStatus: 'posted',
    actorUserId,
    actorRole,
    reason: String(memo || '').slice(0, 300),
    metadata: { journal_no: journalNo, line_count: lines.length, idempotency_key: idempotencyKey },
  });

  return { journal: jRes.rows[0], idempotent: false };
}

/**
 * Sandbox-only minting for isolated local testing (finance/admin only).
 */
export async function sandboxMintAiUsd(
  pool,
  principal,
  { user_id, amount_ai_usd, idempotency_key, memo = 'Local sandbox AI USD allocation' }
) {
  requirePermission(principal, 'ai_usd:sandbox_mint', 'Finance or admin role required for sandbox AI USD minting.');
  const amountMicro = aiUsdToMicro(amount_ai_usd);
  if (!amountMicro) throw new ApiError(400, 'Enter a positive AI USD amount.');

  return withTransaction(pool, async (client) => {
    await assertAiUsdActive(client, { requireSandbox: true });
    const uRes = await client.query('SELECT id FROM users WHERE id = $1 AND status = $2', [user_id, 'active']);
    if (uRes.rowCount === 0) throw new ApiError(404, 'Target user not found.');

    const userAcct = await ensureUserAiUsdAccount(client, user_id);
    return postBalancedJournalInTx(client, {
      idempotencyKey: idempotency_key || `mint:${user_id}:${Date.now()}`,
      entryType: 'sandbox_mint',
      actorUserId: principal.userId,
      actorRole: principal.roles.has('admin') ? 'admin' : 'finance',
      memo,
      lines: [
        { accountId: TREASURY_MINT_ACCOUNT, amountMicro: -amountMicro },
        { accountId: userAcct.id, amountMicro: amountMicro },
      ],
    });
  });
}

/**
 * Buyer locks AI USD into a deal-specific escrow account tied to unified deal_no.
 * Enforces reputation-tier single-deal escrow limit automatically!
 */
export async function lockDealEscrow(
  pool,
  principal,
  { deal_no, amount_ai_usd, idempotency_key }
) {
  requirePermission(principal, 'ai_usd:escrow_own', 'Sign in to lock deal escrow.');
  const amountMicro = aiUsdToMicro(amount_ai_usd);
  if (!amountMicro) throw new ApiError(400, 'Enter a positive AI USD escrow amount.');

  return withTransaction(pool, async (client) => {
    await assertAiUsdActive(client);
    const dealRes = await client.query(
      'SELECT id, deal_no, buyer_user_id, seller_user_id, status FROM deals WHERE deal_no = $1 FOR UPDATE',
      [deal_no]
    );
    const deal = dealRes.rows[0];
    if (!deal || deal.buyer_user_id !== principal.userId) {
      throw new ApiError(404, 'Deal unavailable.');
    }
    if (['cancelled', 'declined', 'revoked', 'settled'].includes(deal.status)) {
      throw new ApiError(409, 'Closed deal cannot accept escrow locks.');
    }

    // Enforce reputation-tier single-deal limit
    const tierRes = await client.query(
      'SELECT reputation_tier, ai_usd_single_deal_limit_micro FROM v_user_reputation_tiers WHERE user_id = $1',
      [principal.userId]
    );
    const tier = tierRes.rows[0];
    if (tier && BigInt(amountMicro) > BigInt(tier.ai_usd_single_deal_limit_micro)) {
      throw new ApiError(
        403,
        `Escrow amount exceeds your current reputation tier (${tier.reputation_tier}) single-deal limit.`,
        'REPUTATION_LIMIT_EXCEEDED'
      );
    }

    const buyerAcct = await ensureUserAiUsdAccount(client, principal.userId);
    const escrowAcct = await ensureDealEscrowAccount(client, deal.id);

    return postBalancedJournalInTx(client, {
      idempotencyKey: idempotency_key || `escrow_lock:${deal.deal_no}:${amountMicro}`,
      entryType: 'escrow_lock',
      dealId: deal.id,
      dealNo: deal.deal_no,
      actorUserId: principal.userId,
      actorRole: 'buyer',
      memo: `Buyer locked AI USD escrow for ${deal.deal_no}`,
      lines: [
        { accountId: buyerAcct.id, amountMicro: -amountMicro },
        { accountId: escrowAcct.id, amountMicro: amountMicro },
      ],
    });
  });
}

/**
 * Finance/Admin settles locked AI USD escrow to seller (minus optional platform fee)
 * ONLY when a verified evidence_record_id exists on the same deal_no!
 * Automatically credits settlement_reliability reputation points to both buyer & seller.
 */
export async function settleDealEscrow(
  pool,
  principal,
  { deal_no, evidence_record_id, fee_bps = 0, idempotency_key }
) {
  requirePermission(principal, 'ai_usd:settle', 'Finance or admin role required to settle AI USD escrow.');
  if (!Number.isInteger(fee_bps) || fee_bps < 0 || fee_bps > 1000) {
    throw new ApiError(400, 'fee_bps must be between 0 and 1000 (0% - 10%).');
  }

  return withTransaction(pool, async (client) => {
    await assertAiUsdActive(client);
    const dealRes = await client.query(
      'SELECT id, deal_no, buyer_user_id, seller_user_id, status FROM deals WHERE deal_no = $1 FOR UPDATE',
      [deal_no]
    );
    const deal = dealRes.rows[0];
    if (!deal || !deal.seller_user_id || !deal.buyer_user_id) {
      throw new ApiError(404, 'Deal unavailable.');
    }

    const evRes = await client.query(
      `SELECT id, verification_status FROM evidence_records
        WHERE id = $1 AND deal_id = $2 AND deal_no = $3`,
      [evidence_record_id, deal.id, deal.deal_no]
    );
    const ev = evRes.rows[0];
    if (!ev || ev.verification_status !== 'verified') {
      throw new ApiError(409, 'Verified evidence on this deal is required before settling escrow.', 'VERIFIED_EVIDENCE_REQUIRED');
    }

    const escrowAcct = await ensureDealEscrowAccount(client, deal.id);
    const escrowRow = (
      await client.query('SELECT balance_micro FROM ai_usd_accounts WHERE id = $1 FOR UPDATE', [escrowAcct.id])
    ).rows[0];
    const escrowMicro = Number(escrowRow.balance_micro);
    if (escrowMicro <= 0) {
      throw new ApiError(409, 'No locked AI USD escrow balance available to settle.', 'EMPTY_ESCROW');
    }

    const feeMicro = Math.round((escrowMicro * fee_bps) / 10000);
    const sellerMicro = escrowMicro - feeMicro;
    const sellerAcct = await ensureUserAiUsdAccount(client, deal.seller_user_id);

    const lines = [
      { accountId: escrowAcct.id, amountMicro: -escrowMicro },
      { accountId: sellerAcct.id, amountMicro: sellerMicro },
    ];
    if (feeMicro > 0) {
      lines.push({ accountId: PLATFORM_FEE_ACCOUNT, amountMicro: feeMicro });
    }

    const posted = await postBalancedJournalInTx(client, {
      idempotencyKey: idempotency_key || `escrow_settle:${deal.deal_no}:${evidence_record_id}`,
      entryType: 'deal_settlement',
      dealId: deal.id,
      dealNo: deal.deal_no,
      evidenceRecordId: ev.id,
      actorUserId: principal.userId,
      actorRole: principal.roles.has('admin') ? 'admin' : 'finance',
      memo: `Settled AI USD escrow for ${deal.deal_no} against verified evidence ${ev.id}`,
      metadata: { fee_bps, fee_micro: feeMicro, seller_micro: sellerMicro },
      lines,
    });

    await client.query(
      `UPDATE deals SET status = 'settled', closed_at = COALESCE(closed_at, NOW()), updated_at = NOW() WHERE id = $1`,
      [deal.id]
    );

    // Award evidence-backed reputation points to both counterparties
    const sellerRep = await postReputationInTx(client, {
      subjectUserId: deal.seller_user_id,
      counterpartyUserId: deal.buyer_user_id,
      dealId: deal.id,
      dealNo: deal.deal_no,
      evidenceRecordId: ev.id,
      eventCode: 'ai_usd_escrow_settled',
      dimension: 'settlement_reliability',
      scoreDelta: 15,
      issuedByUserId: principal.userId,
      actorRole: principal.roles.has('admin') ? 'admin' : 'finance',
      rationale: `AI USD escrow settled for seller under ${deal.deal_no} (${posted.journal.journal_no}).`,
    });
    const buyerRep = await postReputationInTx(client, {
      subjectUserId: deal.buyer_user_id,
      counterpartyUserId: deal.seller_user_id,
      dealId: deal.id,
      dealNo: deal.deal_no,
      evidenceRecordId: ev.id,
      eventCode: 'ai_usd_escrow_settled',
      dimension: 'settlement_reliability',
      scoreDelta: 15,
      issuedByUserId: principal.userId,
      actorRole: principal.roles.has('admin') ? 'admin' : 'finance',
      rationale: `AI USD escrow settled for buyer under ${deal.deal_no} (${posted.journal.journal_no}).`,
    });

    return {
      ok: true,
      deal_no: deal.deal_no,
      journal: posted.journal,
      settled_micro: escrowMicro,
      fee_micro: feeMicro,
      seller_received_micro: sellerMicro,
      reputation_entries: [sellerRep.entry.id, buyerRep.entry.id],
    };
  });
}

/**
 * Refund locked AI USD escrow back to buyer (e.g., cancelled/revoked deal).
 */
export async function refundDealEscrow(pool, principal, { deal_no, reason = 'Deal cancelled', idempotency_key }) {
  requirePermission(principal, 'ai_usd:settle', 'Finance or admin role required to refund AI USD escrow.');
  return withTransaction(pool, async (client) => {
    await assertAiUsdActive(client);
    const dealRes = await client.query(
      'SELECT id, deal_no, buyer_user_id FROM deals WHERE deal_no = $1 FOR UPDATE',
      [deal_no]
    );
    const deal = dealRes.rows[0];
    if (!deal || !deal.buyer_user_id) throw new ApiError(404, 'Deal unavailable.');

    const escrowAcct = await ensureDealEscrowAccount(client, deal.id);
    const escrowRow = (
      await client.query('SELECT balance_micro FROM ai_usd_accounts WHERE id = $1 FOR UPDATE', [escrowAcct.id])
    ).rows[0];
    const escrowMicro = Number(escrowRow.balance_micro);
    if (escrowMicro <= 0) throw new ApiError(409, 'No locked AI USD escrow balance to refund.');

    const buyerAcct = await ensureUserAiUsdAccount(client, deal.buyer_user_id);
    return postBalancedJournalInTx(client, {
      idempotencyKey: idempotency_key || `escrow_refund:${deal.deal_no}:${escrowMicro}`,
      entryType: 'escrow_refund',
      dealId: deal.id,
      dealNo: deal.deal_no,
      actorUserId: principal.userId,
      actorRole: principal.roles.has('admin') ? 'admin' : 'finance',
      memo: `Refunded AI USD escrow for ${deal.deal_no}: ${reason}`,
      lines: [
        { accountId: escrowAcct.id, amountMicro: -escrowMicro },
        { accountId: buyerAcct.id, amountMicro: escrowMicro },
      ],
    });
  });
}

export async function getUserAiUsdStatement(pool, principal, targetUserId) {
  requireAuth(principal);
  const isSelf = principal.userId === targetUserId;
  const isStaff = hasStaffRole(principal);
  if (!isSelf && !isStaff) {
    throw new ApiError(404, 'Account unavailable.');
  }

  const mode = await getAiUsdMode(pool);
  const acctRes = await pool.query(
    `SELECT id, account_type, currency, balance_micro, status, updated_at
       FROM ai_usd_accounts
      WHERE owner_user_id = $1 AND account_type = 'user_available'`,
    [targetUserId]
  );
  const tierRes = await pool.query(
    'SELECT reputation_tier, total_score, ai_usd_single_deal_limit_micro FROM v_user_reputation_tiers WHERE user_id = $1',
    [targetUserId]
  );
  const acct = acctRes.rows[0] || null;
  let entries = [];
  if (acct) {
    const linesRes = await pool.query(
      `SELECT l.id, j.journal_no, j.entry_type, j.deal_no, j.evidence_record_id,
              l.amount_micro, l.balance_after_micro, j.memo, l.created_at
         FROM ai_usd_ledger_lines l
         JOIN ai_usd_journal_entries j ON j.id = l.journal_id
        WHERE l.account_id = $1
        ORDER BY l.id DESC
        LIMIT 100`,
      [acct.id]
    );
    entries = linesRes.rows;
  }

  return {
    ai_usd_mode: mode,
    user_id: targetUserId,
    balance_micro: acct ? Number(acct.balance_micro) : 0,
    balance_ai_usd: acct ? Number(acct.balance_micro) / AI_USD_MICRO_SCALE : 0,
    reputation_tier: tierRes.rows[0]?.reputation_tier || 'T0_unverified',
    single_deal_limit_ai_usd:
      Number(tierRes.rows[0]?.ai_usd_single_deal_limit_micro || 5_000_000_000) / AI_USD_MICRO_SCALE,
    entries,
  };
}
