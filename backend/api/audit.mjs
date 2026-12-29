import { canonicalJson, newId, sha256Hex } from './errors.mjs';

/**
 * Append an immutable state-change audit event inside the caller's transaction.
 */
export async function recordAuditEvent(
  client,
  {
    eventId = newId('evt'),
    dealId = null,
    dealNo = null,
    entityType,
    entityId,
    action,
    fromStatus = null,
    toStatus = null,
    actorUserId = null,
    actorRole = 'system',
    reason = '',
    beforeState = null,
    afterState = null,
    metadata = {},
  }
) {
  const beforeDigest = beforeState === null ? null : sha256Hex(canonicalJson(beforeState));
  const afterDigest = afterState === null ? null : sha256Hex(canonicalJson(afterState));

  const res = await client.query(
    `INSERT INTO audit_events (
       event_id, deal_id, deal_no, entity_type, entity_id, action,
       from_status, to_status, actor_user_id, actor_role, reason,
       before_digest, after_digest, metadata_json
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)
     ON CONFLICT (event_id) DO NOTHING
     RETURNING id, event_id, created_at`,
    [
      eventId,
      dealId,
      dealNo,
      entityType,
      entityId,
      action,
      fromStatus,
      toStatus,
      actorUserId,
      actorRole,
      reason,
      beforeDigest,
      afterDigest,
      JSON.stringify(metadata || {}),
    ]
  );
  return res.rows[0] || null;
}
