// Encrypted User PII Vault, unified user profile archive, and append-only
// full deal artifact archive (all tied to user_id and unified deal_no).

import { withTransaction } from '../postgres/client.mjs';
import { recordAuditEvent } from './audit.mjs';
import { hasStaffRole, requireAuth } from './auth.mjs';
import { blindIndexEmail, decryptJsonPayload, encryptJsonPayload } from './crypto.mjs';
import { ApiError, newId, sha256Hex } from './errors.mjs';

const ALLOWED_PII_FIELDS = [
  'legal_name',
  'contact_email',
  'phone',
  'wechat_or_telegram',
  'jurisdiction',
  'entity_name',
  'fund_name',
  'investment_mandate',
  'bank_routing_last4',
  'kyc_status',
  'notes',
];

const ALLOWED_PROFILE_KINDS = new Set([
  'investor_mandate',
  'twin_passage',
  'outreach_record',
  'decision_room_ref',
  'kyc_attestation',
]);

const ALLOWED_ARTIFACT_TYPES = new Set([
  'match_snapshot',
  'negotiation_note',
  'terms_sheet',
  'diligence_memo',
  'financial_dialog_turn',
  'settlement_record',
  'dispute_filing',
]);

function sanitizePiiObject(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ApiError(400, 'Vault payload must be a JSON object.', 'INVALID_VAULT_PAYLOAD');
  }
  const unknown = Object.keys(input).filter((k) => !ALLOWED_PII_FIELDS.includes(k));
  if (unknown.length > 0) {
    throw new ApiError(400, `Unsupported vault fields: ${unknown.join(', ')}`, 'UNSUPPORTED_VAULT_FIELD');
  }
  const clean = {};
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined || v === null) continue;
    const str = String(v).trim();
    if (str.length > 4000) {
      throw new ApiError(400, `Field "${k}" exceeds 4,000 characters.`, 'VAULT_FIELD_TOO_LONG');
    }
    clean[k] = str;
  }
  if (Object.keys(clean).length === 0) {
    throw new ApiError(400, 'At least one vault field is required.', 'EMPTY_VAULT_PAYLOAD');
  }
  return clean;
}

/**
 * Encrypt and store sensitive user PII at rest (AES-256-GCM + AAD bound to userId).
 * Only the user themselves (or governance admin) may write to their vault.
 */
export async function upsertUserPiiVault(pool, principal, targetUserId, input, { cryptoEnv = process.env } = {}) {
  requireAuth(principal, 'Sign in to update your secure information vault.');
  const isSelf = principal.userId === targetUserId;
  const isAdmin = principal.roles.has('admin');
  if (!isSelf && !isAdmin) {
    throw new ApiError(403, 'You are not authorized to modify another user’s information vault.', 'FORBIDDEN');
  }

  const sanitized = sanitizePiiObject(input);

  return withTransaction(pool, async (client) => {
    const uRes = await client.query('SELECT id, email FROM users WHERE id = $1', [targetUserId]);
    const user = uRes.rows[0];
    if (!user) throw new ApiError(404, 'User not found.', 'USER_NOT_FOUND');

    const aad = `user_pii_vault:${user.id}`;
    const envBox = encryptJsonPayload(sanitized, aad, cryptoEnv);
    const emailHmac = blindIndexEmail(sanitized.contact_email || user.email, cryptoEnv);
    const fieldsManifest = Object.keys(sanitized).sort();

    await client.query(
      `INSERT INTO user_pii_vault (
         user_id, email_hmac, key_version, algorithm, iv_hex, auth_tag_hex,
         ciphertext_b64, fields_manifest, payload_sha256, updated_by_user_id, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         email_hmac = EXCLUDED.email_hmac,
         key_version = EXCLUDED.key_version,
         iv_hex = EXCLUDED.iv_hex,
         auth_tag_hex = EXCLUDED.auth_tag_hex,
         ciphertext_b64 = EXCLUDED.ciphertext_b64,
         fields_manifest = EXCLUDED.fields_manifest,
         payload_sha256 = EXCLUDED.payload_sha256,
         updated_by_user_id = EXCLUDED.updated_by_user_id,
         updated_at = NOW()`,
      [
        user.id,
        emailHmac,
        envBox.keyVersion,
        envBox.algorithm,
        envBox.ivHex,
        envBox.authTagHex,
        envBox.ciphertextB64,
        JSON.stringify(fieldsManifest),
        envBox.payloadSha256,
        principal.userId,
      ]
    );

    await recordAuditEvent(client, {
      entityType: 'user_pii_vault',
      entityId: user.id,
      action: 'pii_vault_upserted',
      toStatus: 'encrypted',
      actorUserId: principal.userId,
      actorRole: isAdmin && !isSelf ? 'admin' : 'owner',
      afterState: { key_version: envBox.keyVersion, fields: fieldsManifest },
    });

    return {
      ok: true,
      user_id: user.id,
      key_version: envBox.keyVersion,
      fields_manifest: fieldsManifest,
      payload_sha256: envBox.payloadSha256,
    };
  });
}

/**
 * Decrypt and return user PII ONLY for the account owner or an auditing admin,
 * and ALWAYS write an immutable audit log entry recording the read and reason.
 */
export async function readUserPiiVault(pool, principal, targetUserId, { reason = 'self_service_read', cryptoEnv = process.env } = {}) {
  requireAuth(principal, 'Sign in to access your secure information vault.');
  const isSelf = principal.userId === targetUserId;
  const isAdmin = principal.roles.has('admin') && principal.permissions.has('vault:read_audit');
  if (!isSelf && !isAdmin) {
    throw new ApiError(404, 'Record unavailable.', 'VAULT_NOT_FOUND');
  }
  if (!isSelf && (typeof reason !== 'string' || reason.trim().length < 5)) {
    throw new ApiError(400, 'Admin vault reads require an explicit audit reason (>= 5 chars).', 'AUDIT_REASON_REQUIRED');
  }

  return withTransaction(pool, async (client) => {
    const { rows } = await client.query(
      `SELECT user_id, key_version, algorithm, iv_hex, auth_tag_hex,
              ciphertext_b64, fields_manifest, payload_sha256, updated_at
         FROM user_pii_vault
        WHERE user_id = $1`,
      [targetUserId]
    );
    const row = rows[0];
    if (!row) throw new ApiError(404, 'Record unavailable.', 'VAULT_NOT_FOUND');

    const aad = `user_pii_vault:${row.user_id}`;
    const data = decryptJsonPayload(
      { ivHex: row.iv_hex, authTagHex: row.auth_tag_hex, ciphertextB64: row.ciphertext_b64 },
      aad,
      cryptoEnv
    );

    await recordAuditEvent(client, {
      entityType: 'user_pii_vault',
      entityId: row.user_id,
      action: 'pii_vault_read',
      actorUserId: principal.userId,
      actorRole: isAdmin && !isSelf ? 'admin' : 'owner',
      reason: String(reason || 'self_service_read').trim().slice(0, 300),
      metadata: { fields_accessed: row.fields_manifest, key_version: row.key_version },
    });

    return {
      user_id: row.user_id,
      key_version: row.key_version,
      fields_manifest: row.fields_manifest,
      updated_at: row.updated_at,
      data,
    };
  });
}

/**
 * Store a user profile archive record (mandate, twin passage, outreach, decision room).
 */
export async function saveUserProfileRecord(
  pool,
  principal,
  targetUserId,
  { record_kind, payload, public_metadata = {}, encrypt = true },
  { cryptoEnv = process.env } = {}
) {
  requireAuth(principal);
  if (principal.userId !== targetUserId && !principal.roles.has('admin')) {
    throw new ApiError(403, 'Cannot write profile records for another user.');
  }
  if (!ALLOWED_PROFILE_KINDS.has(record_kind)) {
    throw new ApiError(400, `Unsupported record_kind: ${record_kind}`);
  }
  if (!payload || typeof payload !== 'object') {
    throw new ApiError(400, 'Profile record payload must be an object.');
  }

  return withTransaction(pool, async (client) => {
    const id = newId('upr');
    let envBox = null;
    let contentHash;
    if (encrypt) {
      envBox = encryptJsonPayload(payload, `user_profile_record:${targetUserId}:${id}`, cryptoEnv);
      contentHash = envBox.payloadSha256;
    } else {
      contentHash = sha256Hex(payload);
    }

    await client.query(
      `INSERT INTO user_profile_records (
         id, user_id, record_kind, is_encrypted, key_version, iv_hex,
         auth_tag_hex, ciphertext_b64, public_metadata_json, content_sha256
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10)`,
      [
        id,
        targetUserId,
        record_kind,
        Boolean(encrypt),
        envBox?.keyVersion || null,
        envBox?.ivHex || null,
        envBox?.authTagHex || null,
        envBox?.ciphertextB64 || null,
        JSON.stringify(encrypt ? public_metadata : { ...public_metadata, payload }),
        contentHash,
      ]
    );

    await recordAuditEvent(client, {
      entityType: 'user_profile_record',
      entityId: id,
      action: 'profile_record_saved',
      toStatus: encrypt ? 'encrypted' : 'stored',
      actorUserId: principal.userId,
      actorRole: principal.userId === targetUserId ? 'owner' : 'admin',
      metadata: { record_kind, encrypted: Boolean(encrypt) },
    });

    return { id, user_id: targetUserId, record_kind, is_encrypted: Boolean(encrypt), content_sha256: contentHash };
  });
}

/**
 * Append an immutable deal artifact (negotiation note, financial dialog turn,
 * terms sheet, diligence memo, settlement record) under a unified deal_no.
 */
export async function appendDealArtifact(
  pool,
  principal,
  dealNo,
  { artifact_type, title, payload, visibility = 'participants', encrypt = false },
  { cryptoEnv = process.env } = {}
) {
  requireAuth(principal, 'Sign in to archive deal artifacts.');
  if (!ALLOWED_ARTIFACT_TYPES.has(artifact_type)) {
    throw new ApiError(400, `Unsupported artifact_type: ${artifact_type}`);
  }
  if (!['participants', 'staff_only', 'author_only'].includes(visibility)) {
    throw new ApiError(400, 'Invalid visibility scope.');
  }
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 200) {
    throw new ApiError(400, 'Artifact title (1..200 chars) is required.');
  }
  if (!payload || typeof payload !== 'object') {
    throw new ApiError(400, 'Artifact payload must be a JSON object.');
  }

  return withTransaction(pool, async (client) => {
    const dRes = await client.query(
      'SELECT id, deal_no, buyer_user_id, seller_user_id FROM deals WHERE deal_no = $1',
      [dealNo]
    );
    const deal = dRes.rows[0];
    const isParticipant = deal && (principal.userId === deal.buyer_user_id || principal.userId === deal.seller_user_id);
    const isStaff = hasStaffRole(principal);
    if (!deal || (!isParticipant && !isStaff)) {
      throw new ApiError(404, 'Deal unavailable.');
    }
    if (visibility === 'staff_only' && !isStaff) {
      throw new ApiError(403, 'Only staff may create staff-only artifacts.');
    }

    const artifactId = newId('art');
    let envBox = null;
    let contentHash;
    let storedPayload = payload;
    if (encrypt) {
      envBox = encryptJsonPayload(payload, `deal_artifact:${deal.deal_no}:${artifactId}`, cryptoEnv);
      contentHash = envBox.payloadSha256;
      storedPayload = { encrypted: true };
    } else {
      contentHash = sha256Hex(payload);
    }

    await client.query(
      `INSERT INTO deal_artifacts (
         id, deal_id, deal_no, artifact_type, title, visibility, author_user_id,
         is_encrypted, key_version, iv_hex, auth_tag_hex, ciphertext_b64,
         payload_json, content_sha256
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14)`,
      [
        artifactId,
        deal.id,
        deal.deal_no,
        artifact_type,
        title.trim(),
        visibility,
        principal.userId,
        Boolean(encrypt),
        envBox?.keyVersion || null,
        envBox?.ivHex || null,
        envBox?.authTagHex || null,
        envBox?.ciphertextB64 || null,
        JSON.stringify(storedPayload),
        contentHash,
      ]
    );

    await recordAuditEvent(client, {
      dealId: deal.id,
      dealNo: deal.deal_no,
      entityType: 'deal_artifact',
      entityId: artifactId,
      action: 'deal_artifact_archived',
      toStatus: 'archived',
      actorUserId: principal.userId,
      actorRole: isStaff ? (principal.staffRole || 'admin') : principal.userId === deal.buyer_user_id ? 'buyer' : 'seller',
      metadata: { artifact_type, visibility, encrypted: Boolean(encrypt) },
    });

    return {
      id: artifactId,
      deal_no: deal.deal_no,
      artifact_type,
      title: title.trim(),
      visibility,
      is_encrypted: Boolean(encrypt),
      content_sha256: contentHash,
    };
  });
}

export async function listDealArtifacts(pool, principal, dealNo, { cryptoEnv = process.env } = {}) {
  requireAuth(principal);
  const dRes = await pool.query(
    'SELECT id, deal_no, buyer_user_id, seller_user_id FROM deals WHERE deal_no = $1',
    [dealNo]
  );
  const deal = dRes.rows[0];
  const isParticipant = deal && (principal.userId === deal.buyer_user_id || principal.userId === deal.seller_user_id);
  const isStaff = hasStaffRole(principal);
  if (!deal || (!isParticipant && !isStaff)) {
    throw new ApiError(404, 'Deal unavailable.');
  }

  const { rows } = await pool.query(
    `SELECT id, deal_no, artifact_type, title, visibility, author_user_id,
            is_encrypted, key_version, iv_hex, auth_tag_hex, ciphertext_b64,
            payload_json, content_sha256, created_at
       FROM deal_artifacts
      WHERE deal_id = $1
        AND (
          visibility = 'participants'
          OR (visibility = 'staff_only' AND $2::boolean)
          OR (visibility = 'author_only' AND (author_user_id = $3 OR $2::boolean))
        )
      ORDER BY created_at ASC`,
    [deal.id, isStaff, principal.userId]
  );

  return rows.map((r) => {
    let payload = r.payload_json;
    if (r.is_encrypted) {
      payload = decryptJsonPayload(
        { ivHex: r.iv_hex, authTagHex: r.auth_tag_hex, ciphertextB64: r.ciphertext_b64 },
        `deal_artifact:${r.deal_no}:${r.id}`,
        cryptoEnv
      );
    }
    return {
      id: r.id,
      deal_no: r.deal_no,
      artifact_type: r.artifact_type,
      title: r.title,
      visibility: r.visibility,
      author_user_id: r.author_user_id,
      is_encrypted: r.is_encrypted,
      content_sha256: r.content_sha256,
      payload,
      created_at: r.created_at,
    };
  });
}

/**
 * Unified User 360° Archive Summary (self or staff only): combines user record,
 * roles, encrypted vault status (without auto-decrypting), reputation tier,
 * AI USD balance, listings, demands, and deals.
 */
export async function getUserFullArchive(pool, principal, targetUserId) {
  requireAuth(principal);
  const isSelf = principal.userId === targetUserId;
  const isStaff = hasStaffRole(principal);
  if (!isSelf && !isStaff) {
    throw new ApiError(404, 'Record unavailable.');
  }

  const [uRes, rolesRes, vaultRes, repRes, dealsRes, listingsRes, demandsRes, recordsRes] = await Promise.all([
    pool.query(
      'SELECT id, external_subject, email, display_name, status, is_redacted, created_at FROM users WHERE id = $1',
      [targetUserId]
    ),
    pool.query('SELECT role_code FROM user_roles WHERE user_id = $1 AND revoked_at IS NULL ORDER BY role_code', [
      targetUserId,
    ]),
    pool.query(
      'SELECT key_version, algorithm, fields_manifest, payload_sha256, updated_at FROM user_pii_vault WHERE user_id = $1',
      [targetUserId]
    ),
    pool.query('SELECT * FROM v_user_reputation_tiers WHERE user_id = $1', [targetUserId]),
    pool.query(
      `SELECT deal_no, deal_type, currency, status, buyer_user_id, seller_user_id,
              snapshot_asking_cents, snapshot_amount_cents, created_at, updated_at
         FROM deals
        WHERE buyer_user_id = $1 OR seller_user_id = $1
        ORDER BY created_at DESC`,
      [targetUserId]
    ),
    pool.query(
      'SELECT id, name, sector, asking_cents, mrr_cents, currency, active, created_at FROM sale_listings WHERE seller_user_id = $1 ORDER BY created_at DESC',
      [targetUserId]
    ),
    pool.query(
      'SELECT id, sector, max_price_cents, min_mrr_cents, currency, active, created_at FROM buyer_demands WHERE buyer_user_id = $1 ORDER BY created_at DESC',
      [targetUserId]
    ),
    pool.query(
      'SELECT id, record_kind, is_encrypted, public_metadata_json, content_sha256, created_at FROM user_profile_records WHERE user_id = $1 ORDER BY created_at DESC',
      [targetUserId]
    ),
  ]);

  if (uRes.rowCount === 0) throw new ApiError(404, 'User not found.');

  return {
    user: uRes.rows[0],
    roles: rolesRes.rows.map((r) => r.role_code),
    pii_vault_status: vaultRes.rows[0] || null,
    reputation_and_limits: repRes.rows[0] || null,
    deals: dealsRes.rows,
    sale_listings: listingsRes.rows,
    buyer_demands: demandsRes.rows,
    profile_records: recordsRes.rows,
  };
}
