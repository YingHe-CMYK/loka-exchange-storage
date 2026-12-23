// Evidence-backed, append-only reputation ledger service.
// Every reputation delta MUST link to an existing evidence_record_id and unified deal_no.

import { withTransaction } from '../postgres/client.mjs';
import { recordAuditEvent } from './audit.mjs';
import { requirePermission } from './auth.mjs';
import { ApiError, newId } from './errors.mjs';

const ALLOWED_EVENTS = new Set([
  'mutual_intro_confirmed',
  'seller_disclosure_shared',
  'seller_disclosure_verified',
  'payment_receipt_verified',
  'revenue_share_settled',
  'review_report_approved',
  'ai_usd_escrow_settled',
  'late_revocation_penalty',
  'terms_breach_penalty',
]);

const ALLOWED_DIMENSIONS = new Set([
  'disclosure_integrity',
  'settlement_reliability',
  'responsiveness',
  'counterparty_conduct',
]);

/**
 * Post an evidence-backed reputation entry inside an existing transaction.
 * Idempotent on (subject_user_id, deal_id, evidence_record_id, event_code).
 */
export async function postReputationInTx(
  client,
  {
    id = newId('rep'),
    subjectUserId,
    counterpartyUserId = null,
    dealId,
    dealNo,
    evidenceRecordId,
    eventCode,
    dimension,
    scoreDelta,
    weightBps = 10000,
    issuedByUserId = null,
    actorRole = 'system',
    rationale,
  }
) {
  if (!ALLOWED_EVENTS.has(eventCode)) {
    throw new ApiError(400, `Unsupported reputation event_code: ${eventCode}`, 'INVALID_EVENT_CODE');
  }
  if (!ALLOWED_DIMENSIONS.has(dimension)) {
    throw new ApiError(400, `Unsupported reputation dimension: ${dimension}`, 'INVALID_DIMENSION');
  }
  if (!Number.isInteger(scoreDelta) || scoreDelta === 0 || scoreDelta < -100 || scoreDelta > 100) {
    throw new ApiError(400, 'scoreDelta must be a non-zero integer between -100 and 100.', 'INVALID_SCORE_DELTA');
  }
  if (typeof rationale !== 'string' || !rationale.trim() || rationale.trim().length > 600) {
    throw new ApiError(400, 'A concise rationale (1..600 chars) is required.', 'INVALID_RATIONALE');
  }

  const evRes = await client.query(
    `SELECT id, deal_id, deal_no, content_sha256, verification_status
       FROM evidence_records
      WHERE id = $1`,
    [evidenceRecordId]
  );
  const ev = evRes.rows[0];
  if (!ev) {
    throw new ApiError(404, 'Referenced evidence record not found.', 'EVIDENCE_NOT_FOUND');
  }
  if (ev.deal_id !== dealId || ev.deal_no !== dealNo) {
    throw new ApiError(409, 'Evidence record does not belong to the specified deal.', 'EVIDENCE_DEAL_MISMATCH');
  }

  const inserted = await client.query(
    `INSERT INTO reputation_entries (
       id, subject_user_id, counterparty_user_id, deal_id, deal_no,
       evidence_record_id, evidence_sha256, event_code, dimension,
       score_delta, weight_bps, issued_by_user_id, rationale
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     ON CONFLICT (subject_user_id, deal_id, evidence_record_id, event_code)
     WHERE event_code <> 'dispute_reversal'
     DO NOTHING
     RETURNING id, entry_seq, subject_user_id, deal_no, evidence_record_id,
               event_code, dimension, score_delta, weight_bps, status, created_at`,
    [
      id,
      subjectUserId,
      counterpartyUserId,
      dealId,
      dealNo,
      evidenceRecordId,
      ev.content_sha256,
      eventCode,
      dimension,
      scoreDelta,
      weightBps,
      issuedByUserId,
      rationale.trim(),
    ]
  );

  if (inserted.rowCount > 0) {
    const entry = inserted.rows[0];
    await recordAuditEvent(client, {
      dealId,
      dealNo,
      entityType: 'reputation_entry',
      entityId: entry.id,
      action: 'reputation_posted',
      toStatus: 'active',
      actorUserId: issuedByUserId,
      actorRole,
      reason: rationale.trim(),
      afterState: {
        subject_user_id: subjectUserId,
        evidence_record_id: evidenceRecordId,
        event_code: eventCode,
        score_delta: scoreDelta,
      },
    });
    return { entry, created: true };
  }

  const existing = await client.query(
    `SELECT id, entry_seq, subject_user_id, deal_no, evidence_record_id,
            event_code, dimension, score_delta, weight_bps, status, created_at
       FROM reputation_entries
      WHERE subject_user_id = $1 AND deal_id = $2
        AND evidence_record_id = $3 AND event_code = $4`,
    [subjectUserId, dealId, evidenceRecordId, eventCode]
  );
  return { entry: existing.rows[0], created: false };
}

/**
 * Reverse an active reputation entry by posting an exact negating counter-entry.
 * Preserves append-only history and requires 'reputation:reverse' permission.
 */
export async function reverseReputationEntry(pool, principal, { entryId, reason }) {
  requirePermission(principal, 'reputation:reverse', 'Only authorized governance admins may reverse reputation entries.');
  if (typeof reason !== 'string' || !reason.trim() || reason.trim().length > 600) {
    throw new ApiError(400, 'A reversal reason (1..600 chars) is required.', 'INVALID_REASON');
  }

  return withTransaction(pool, async (client) => {
    const origRes = await client.query(
      `SELECT id, subject_user_id, counterparty_user_id, deal_id, deal_no,
              evidence_record_id, evidence_sha256, dimension, score_delta, weight_bps, status
         FROM reputation_entries
        WHERE id = $1
        FOR UPDATE`,
      [entryId]
    );
    const orig = origRes.rows[0];
    if (!orig) throw new ApiError(404, 'Reputation entry not found.', 'REPUTATION_NOT_FOUND');
    if (orig.status === 'reversed') {
      throw new ApiError(409, 'Reputation entry has already been reversed.', 'ALREADY_REVERSED');
    }

    await client.query(
      `UPDATE reputation_entries SET status = 'reversed' WHERE id = $1 AND status = 'active'`,
      [entryId]
    );

    const reversalId = newId('rep_rev');
    const revRes = await client.query(
      `INSERT INTO reputation_entries (
         id, subject_user_id, counterparty_user_id, deal_id, deal_no,
         evidence_record_id, evidence_sha256, event_code, dimension,
         score_delta, weight_bps, status, reverses_entry_id, issued_by_user_id, rationale
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,'dispute_reversal',$8,$9,$10,'active',$11,$12,$13)
       RETURNING id, entry_seq, subject_user_id, deal_no, evidence_record_id,
                 event_code, dimension, score_delta, status, reverses_entry_id, created_at`,
      [
        reversalId,
        orig.subject_user_id,
        orig.counterparty_user_id,
        orig.deal_id,
        orig.deal_no,
        orig.evidence_record_id,
        orig.evidence_sha256,
        orig.dimension,
        -orig.score_delta,
        orig.weight_bps,
        orig.id,
        principal.userId,
        reason.trim(),
      ]
    );

    await recordAuditEvent(client, {
      dealId: orig.deal_id,
      dealNo: orig.deal_no,
      entityType: 'reputation_entry',
      entityId: orig.id,
      action: 'reputation_reversed',
      fromStatus: 'active',
      toStatus: 'reversed',
      actorUserId: principal.userId,
      actorRole: 'admin',
      reason: reason.trim(),
      metadata: { reversal_entry_id: reversalId, negated_delta: -orig.score_delta },
    });

    return { reversed: orig.id, reversalEntry: revRes.rows[0] };
  });
}

export async function getUserReputation(pool, userId) {
  const summaryRes = await pool.query(
    'SELECT * FROM v_user_reputation_tiers WHERE user_id = $1',
    [userId]
  );
  if (summaryRes.rowCount === 0) {
    throw new ApiError(404, 'User not found.', 'USER_NOT_FOUND');
  }
  const ledgerRes = await pool.query(
    `SELECT r.id, r.entry_seq, r.deal_no, r.evidence_record_id, r.evidence_sha256,
            r.event_code, r.dimension, r.score_delta, r.weight_bps, r.status,
            r.reverses_entry_id, r.rationale, r.created_at,
            e.evidence_type, e.verification_status
       FROM reputation_entries r
       JOIN evidence_records e ON e.id = r.evidence_record_id
      WHERE r.subject_user_id = $1
      ORDER BY r.entry_seq DESC`,
    [userId]
  );
  return {
    summary: summaryRes.rows[0],
    entries: ledgerRes.rows,
  };
}

export async function listDealReputation(pool, dealNo) {
  const { rows } = await pool.query(
    `SELECT r.id, r.entry_seq, r.subject_user_id, r.counterparty_user_id, r.deal_no,
            r.evidence_record_id, r.evidence_sha256, r.event_code, r.dimension,
            r.score_delta, r.weight_bps, r.status, r.reverses_entry_id, r.rationale, r.created_at
       FROM reputation_entries r
      WHERE r.deal_no = $1
      ORDER BY r.entry_seq ASC`,
    [dealNo]
  );
  return rows;
}
