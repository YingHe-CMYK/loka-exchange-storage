// Server-side identity, session hashing, RBAC, and legacy workspace claim checks.
// Never trusts client-supplied roles, owner IDs, or unverified email addresses.

import { randomUUID } from 'node:crypto';
import { withTransaction } from '../postgres/client.mjs';
import { recordAuditEvent } from './audit.mjs';
import { ApiError, newId, sha256Hex, validEmail } from './errors.mjs';

export const DEFAULT_MEMBER_ROLES = ['buyer', 'seller', 'investor', 'issuer'];

/**
 * Create or load a user and assign requested roles inside a transaction.
 */
export async function ensureUser(
  pool,
  {
    id = newId('usr'),
    externalSubject = null,
    email,
    displayName = '',
    roles = DEFAULT_MEMBER_ROLES,
    emailVerified = true,
    actorUserId = null,
  }
) {
  if (!validEmail(email)) {
    throw new ApiError(400, 'A valid email address is required.', 'INVALID_EMAIL');
  }
  const normalizedEmail = email.trim().toLowerCase();

  return withTransaction(pool, async (client) => {
    const existing = await client.query(
      'SELECT id, external_subject, email, display_name, status FROM users WHERE LOWER(email) = LOWER($1)',
      [normalizedEmail]
    );
    let user = existing.rows[0];
    if (!user) {
      const inserted = await client.query(
        `INSERT INTO users (id, external_subject, email, email_verified_at, display_name)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, external_subject, email, display_name, status`,
        [id, externalSubject, normalizedEmail, emailVerified ? new Date() : null, displayName]
      );
      user = inserted.rows[0];
      await recordAuditEvent(client, {
        entityType: 'user',
        entityId: user.id,
        action: 'user_created',
        toStatus: user.status,
        actorUserId: actorUserId || user.id,
        actorRole: actorUserId ? 'admin' : 'system',
        metadata: { roles },
      });
    }

    for (const roleCode of roles) {
      await client.query(
        `INSERT INTO user_roles (user_id, role_code, granted_by)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, role_code) DO UPDATE SET revoked_at = NULL`,
        [user.id, roleCode, actorUserId]
      );
    }

    return user;
  });
}

export async function registerStaffOperator(
  pool,
  { operatorId, userId, roleCode, cfSubject = null, grantedBy = null }
) {
  if (!['research', 'finance'].includes(roleCode)) {
    throw new ApiError(400, 'Staff role must be research or finance.', 'INVALID_ROLE');
  }
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(operatorId)) {
    throw new ApiError(400, 'Invalid operator identifier.', 'INVALID_OPERATOR_ID');
  }

  return withTransaction(pool, async (client) => {
    await client.query(
      `INSERT INTO user_roles (user_id, role_code, granted_by)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, role_code) DO UPDATE SET revoked_at = NULL`,
      [userId, roleCode, grantedBy]
    );
    const { rows } = await client.query(
      `INSERT INTO staff_operators (operator_id, user_id, cf_subject, role_code, active)
       VALUES ($1, $2, $3, $4, TRUE)
       ON CONFLICT (operator_id) DO UPDATE SET
         role_code = EXCLUDED.role_code,
         active = TRUE
       RETURNING operator_id, user_id, role_code, active`,
      [operatorId, userId, cfSubject, roleCode]
    );
    await recordAuditEvent(client, {
      entityType: 'staff_operator',
      entityId: operatorId,
      action: 'staff_operator_registered',
      toStatus: 'active',
      actorUserId: grantedBy || userId,
      actorRole: 'admin',
      metadata: { role_code: roleCode },
    });
    return rows[0];
  });
}

/**
 * Issue a server-side session; returns the raw token ONCE while persisting ONLY its SHA-256 hash.
 */
export async function createSession(
  pool,
  { userId, authMethod = 'privy_email', workspaceKey = '', ttlSeconds = 3600 }
) {
  const rawToken = randomUUID();
  const sessionHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

  await pool.query(
    `INSERT INTO user_sessions (session_hash, user_id, auth_method, workspace_key, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [sessionHash, userId, authMethod, workspaceKey, expiresAt]
  );

  return { token: rawToken, sessionHash, expiresAt };
}

export async function revokeSession(pool, rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return;
  const sessionHash = sha256Hex(rawToken);
  await pool.query(
    'UPDATE user_sessions SET revoked_at = NOW() WHERE session_hash = $1 AND revoked_at IS NULL',
    [sessionHash]
  );
}

/**
 * Load a full authenticated principal from a raw session token (server-side lookup).
 */
export async function authenticateToken(pool, rawToken) {
  if (!rawToken || typeof rawToken !== 'string' || rawToken.length > 256) return null;
  const sessionHash = sha256Hex(rawToken.trim());

  const { rows } = await pool.query(
    `SELECT u.id, u.external_subject, u.email, u.status, u.display_name,
            s.auth_method, s.workspace_key, s.expires_at,
            so.operator_id, so.role_code AS staff_role
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN staff_operators so ON so.user_id = u.id AND so.active = TRUE
      WHERE s.session_hash = $1
        AND s.revoked_at IS NULL
        AND s.expires_at > NOW()`,
    [sessionHash]
  );
  const row = rows[0];
  if (!row || row.status !== 'active') return null;

  const roleRows = await pool.query(
    `SELECT r.code, r.permissions
       FROM user_roles ur
       JOIN roles r ON r.code = ur.role_code
      WHERE ur.user_id = $1 AND ur.revoked_at IS NULL`,
    [row.id]
  );

  const roles = new Set();
  const permissions = new Set();
  for (const r of roleRows.rows) {
    roles.add(r.code);
    for (const p of Array.isArray(r.permissions) ? r.permissions : []) {
      permissions.add(p);
    }
  }

  return {
    userId: row.id,
    externalSubject: row.external_subject,
    email: row.email,
    displayName: row.display_name,
    authMethod: row.auth_method,
    workspaceKey: row.workspace_key,
    operatorId: row.operator_id || null,
    staffRole: row.staff_role || null,
    roles,
    permissions,
    legacyAccountKey: `account:${row.external_subject || row.email}`,
  };
}

export function extractSessionToken(headers = {}) {
  const get = (k) => {
    if (typeof headers.get === 'function') return headers.get(k);
    const key = Object.keys(headers).find((h) => h.toLowerCase() === k.toLowerCase());
    return key ? headers[key] : null;
  };
  const auth = get('authorization');
  if (typeof auth === 'string') {
    const m = auth.match(/^Bearer\s+([^\s]+)$/i);
    if (m) return m[1];
  }
  const cookie = get('cookie');
  if (typeof cookie === 'string') {
    const m = cookie.match(/(?:^|;\s*)(?:__Host-loka_identity|loka_demo)=([^\s;]+)/);
    if (m) return m[1];
  }
  return null;
}

export function extractGuestCookie(headers = {}) {
  const get = (k) => {
    if (typeof headers.get === 'function') return headers.get(k);
    const key = Object.keys(headers).find((h) => h.toLowerCase() === k.toLowerCase());
    return key ? headers[key] : null;
  };
  const cookie = get('cookie');
  if (typeof cookie !== 'string') return null;
  const m = cookie.match(/(?:^|;\s*)__Host-loka_session=([\da-f-]{36})(?:;|$)/i);
  return m ? m[1] : null;
}

export function requireAuth(principal, message = 'Sign in to continue.') {
  if (!principal || !principal.userId) {
    throw new ApiError(401, message, 'UNAUTHENTICATED');
  }
  return principal;
}

export function requirePermission(principal, permission, message = 'Insufficient permissions for this action.') {
  requireAuth(principal);
  if (!principal.permissions.has(permission)) {
    throw new ApiError(403, message, 'FORBIDDEN');
  }
  return principal;
}

export function hasStaffRole(principal) {
  return Boolean(
    principal &&
      (principal.roles.has('research') || principal.roles.has('finance') || principal.roles.has('admin'))
  );
}

/**
 * Resolve all legacy owner keys (account:<id> + claimed guest IDs) owned by a user.
 */
export async function getOwnedLegacyKeys(client, userId) {
  const keys = new Set();
  const u = await client.query('SELECT id, external_subject, email FROM users WHERE id = $1', [userId]);
  if (u.rows[0]) {
    const row = u.rows[0];
    keys.add(row.id);
    if (row.external_subject) keys.add(`account:${row.external_subject}`);
    keys.add(`account:${row.email}`);
  }
  const claims = await client.query(
    'SELECT guest_id, legacy_account_key FROM account_claims WHERE user_id = $1',
    [userId]
  );
  for (const c of claims.rows) {
    keys.add(c.guest_id);
    keys.add(c.legacy_account_key);
  }
  return [...keys];
}

/**
 * Compatible with engine/market.mjs POST /api/rounds/claim-account.
 * Server-side validation of guest cookie ownership and explicit claim_sales consent.
 */
export async function claimGuestWorkspace(pool, principal, { guestId, drafts = [], claimSales = false }) {
  requireAuth(principal, 'Sign in from the original browser to link its records.');
  if (!guestId || typeof guestId !== 'string') {
    throw new ApiError(403, 'Sign in from the original browser to link its records.', 'MISSING_GUEST_SESSION');
  }
  if (!Array.isArray(drafts) || drafts.length > 1000) {
    throw new ApiError(400, 'Invalid draft profiles.', 'INVALID_DRAFTS');
  }

  return withTransaction(pool, async (client) => {
    const prior = await client.query(
      'SELECT user_id FROM account_claims WHERE guest_id = $1',
      [guestId]
    );
    if (prior.rowCount > 0) {
      if (prior.rows[0].user_id === principal.userId) return { ok: true, idempotent: true };
      throw new ApiError(403, 'Workspace already linked.', 'WORKSPACE_ALREADY_CLAIMED');
    }

    const salesCheck = await client.query(
      'SELECT 1 FROM sale_listings WHERE legacy_owner_key = $1 LIMIT 1',
      [guestId]
    );
    const hasSales = salesCheck.rowCount > 0;
    if (hasSales && claimSales !== true) {
      throw new ApiError(
        409,
        'Confirm that the guest sale listings and inquiries belong to you before linking.',
        'CONFIRM_CLAIM_SALES'
      );
    }

    const sanitizedDrafts = drafts.map((p) => ({
      name: String(p?.name || '').slice(0, 150),
      sector: String(p?.sector || '').slice(0, 150),
      description: String(p?.description || '').slice(0, 500),
      mrr: Number.isFinite(p?.mrr) && p.mrr >= 0 ? p.mrr : 0,
    }));

    await client.query(
      `INSERT INTO account_claims (guest_id, user_id, legacy_account_key, drafts_json)
       VALUES ($1, $2, $3, $4::jsonb)`,
      [guestId, principal.userId, principal.legacyAccountKey, JSON.stringify(sanitizedDrafts)]
    );

    if (hasSales) {
      await client.query(
        `UPDATE sale_listings
            SET seller_user_id = $1,
                legacy_owner_key = $2,
                workspace_key = 'legacy:' || id,
                updated_at = NOW()
          WHERE legacy_owner_key = $3`,
        [principal.userId, principal.legacyAccountKey, guestId]
      );
    }

    await client.query(
      `UPDATE financing_rounds
          SET issuer_user_id = $1,
              legacy_owner_key = $2,
              client_key = $3 || ':' || client_key,
              updated_at = NOW()
        WHERE legacy_owner_key = $3`,
      [principal.userId, principal.legacyAccountKey, guestId]
    );

    await client.query(
      `UPDATE round_subscriptions
          SET investor_user_id = $1,
              legacy_investor_key = $2,
              updated_at = NOW()
        WHERE legacy_investor_key = $3`,
      [principal.userId, principal.legacyAccountKey, guestId]
    );

    await recordAuditEvent(client, {
      entityType: 'account_claim',
      entityId: guestId,
      action: 'guest_workspace_claimed',
      toStatus: 'claimed',
      actorUserId: principal.userId,
      actorRole: 'seller',
      metadata: { claimed_sales: hasSales, draft_count: sanitizedDrafts.length },
    });

    return { ok: true, idempotent: false };
  });
}
