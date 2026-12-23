// Unified exchange deals, listings, buyer demands, matches, bilateral
// confirmations, evidence records, and server-side resource authorization.
// Preserves compatibility with engine/sales.mjs, engine/introductions.mjs,
// and engine/market.mjs while unifying everything under one deal_no.

import { withTransaction } from '../postgres/client.mjs';
import { recordAuditEvent } from './audit.mjs';
import {
  getOwnedLegacyKeys,
  hasStaffRole,
  requireAuth,
  requirePermission,
} from './auth.mjs';
import {
  ApiError,
  addMonths,
  assertUsdOnly,
  centsToDollars,
  dollarsToCents,
  generateDealNo,
  isIncompatibleBriefText,
  matchesAccountEmail,
  newId,
  sha256Hex,
  termsDigest,
  validEmail,
  validateSellerStatement,
} from './errors.mjs';
import { postReputationInTx } from './reputation.mjs';
import { evaluateListingAgainstMandate } from './agent-matching.mjs';

function normalizeDomain(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const cleaned = value.trim().toLowerCase();
  if (cleaned.length < 3 || cleaned.length > 255) return undefined;
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(cleaned)) {
    return undefined;
  }
  return cleaned;
}

function parseIsoUtcTimestamp(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(trimmed)) return undefined;
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return undefined;
  const canonical = new Date(ms).toISOString();
  if (canonical !== trimmed.replace(/:(\d{2})Z$/, ':$1.000Z')) return undefined;
  return new Date(ms);
}

export function computeListingTermsSnapshot(row) {
  return {
    kind: row.kind || 'business',
    right_type: row.right_type || 'whole_business',
    domain: row.domain || null,
    name: row.name,
    sector: row.sector,
    description: row.description,
    mrr_cents: Number(row.mrr_cents),
    asking_cents: Number(row.asking_cents),
    margin_bps: Number(row.margin_bps),
    available_units: row.available_units == null ? null : Number(row.available_units),
    unit_price_cents: row.unit_price_cents == null ? null : Number(row.unit_price_cents),
    currency: row.currency || 'USD',
    expires_at: row.expires_at ? new Date(row.expires_at).toISOString() : null,
    seller_authorized: Boolean(row.seller_authorized),
  };
}

export async function recordListingStatusHistory(
  client,
  { listingId, fromStatus = null, toStatus, reason = '', actorUserId = null, actorRole = 'system', snapshot }
) {
  const digest = termsDigest(snapshot || { listing_id: listingId, to_status: toStatus });
  await client.query(
    `INSERT INTO listing_status_history (
       listing_id, from_status, to_status, change_reason,
       actor_user_id, actor_role, terms_digest, terms_snapshot_json
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
    [
      listingId,
      fromStatus,
      toStatus,
      String(reason || '').slice(0, 400),
      actorUserId,
      actorRole,
      digest,
      JSON.stringify(snapshot || {}),
    ]
  );
  return digest;
}

function formatListing(row) {
  const isUnit = row.kind === 'unit';
  const expiresIso = row.expires_at ? new Date(row.expires_at).toISOString() : null;
  const out = {
    id: row.id,
    kind: row.kind || 'business',
    right_type: row.right_type || 'whole_business',
    domain: row.domain || null,
    name: row.name,
    sector: row.sector,
    description: row.description,
    mrr: centsToDollars(row.mrr_cents),
    asking: centsToDollars(row.asking_cents),
    margin: Number((row.margin_bps / 100).toFixed(2)),
    mrr_cents: row.mrr_cents,
    asking_cents: row.asking_cents,
    margin_bps: row.margin_bps,
    currency: row.currency,
    active: row.active ? 1 : 0,
    listing_status: row.listing_status || (row.active ? 'active' : 'withdrawn'),
    expires_at: expiresIso,
    seller_authorized: Boolean(row.seller_authorized),
    created_at: row.created_at,
    ...(row.inquiry_count !== undefined ? { inquiry_count: Number(row.inquiry_count) } : {}),
  };
  if (isUnit) {
    out.available_units = Number(row.available_units);
    out.unit_price_cents = Number(row.unit_price_cents);
    out.unit_price = centsToDollars(row.unit_price_cents);
    // Direct camelCase parity for web/seller-match.js unit offer contract
    out.availableUnits = Number(row.available_units);
    out.unitPriceCents = Number(row.unit_price_cents);
    out.authorization = Boolean(row.seller_authorized);
    out.expiresAt = expiresIso;
  }
  if (Array.isArray(row.operating_cashflow)) {
    out.operatingCashFlow = row.operating_cashflow;
  }
  if (row.verified_cashflow_months !== undefined) {
    out.cashflow_summary = {
      verified_months: Number(row.verified_cashflow_months || 0),
      pending_months: Number(row.pending_cashflow_months || 0),
    };
  }
  return out;
}

const LISTING_SELECT_COLS = `
  s.id, s.kind, s.right_type, s.domain, s.name, s.sector, s.description,
  s.mrr_cents, s.asking_cents, s.margin_bps, s.available_units, s.unit_price_cents,
  s.currency, s.expires_at, s.seller_authorized, s.listing_status, s.active, s.created_at
`;

async function attachVerifiedCashflows(pool, rows) {
  if (!rows.length) return rows;
  const ids = rows.map((r) => r.id);
  const { rows: cfRows } = await pool.query(
    `SELECT listing_id, month, net_cashflow_cents, source_url, verification_status
       FROM listing_cashflow_records
      WHERE listing_id = ANY($1::text[])
        AND verification_status IN ('submitted', 'verified')
      ORDER BY listing_id, month ASC`,
    [ids]
  );
  const byListing = new Map();
  const counts = new Map();
  for (const r of cfRows) {
    const c = counts.get(r.listing_id) || { verified: 0, pending: 0 };
    if (r.verification_status === 'verified') {
      c.verified += 1;
      const arr = byListing.get(r.listing_id) || [];
      arr.push({
        month: r.month,
        netCents: Number(r.net_cashflow_cents),
        verified: true,
        source: r.source_url,
      });
      byListing.set(r.listing_id, arr);
    } else {
      c.pending += 1;
    }
    counts.set(r.listing_id, c);
  }
  return rows.map((row) => {
    const c = counts.get(row.id) || { verified: 0, pending: 0 };
    return {
      ...row,
      operating_cashflow: byListing.get(row.id) || [],
      verified_cashflow_months: c.verified,
      pending_cashflow_months: c.pending,
    };
  });
}

// ---------- Seller listings (compatible with engine/sales.mjs + fractional units) ----------

export async function listPublicListings(pool) {
  const { rows } = await pool.query(
    `SELECT ${LISTING_SELECT_COLS}
       FROM sale_listings s
      WHERE s.active = TRUE
        AND s.listing_status = 'active'
        AND s.currency = 'USD'
        AND s.is_demo = FALSE
        AND s.is_sandbox_agent = FALSE
        AND s.id !~* '^(demo|sample|test)-'
        AND (s.expires_at IS NULL OR s.expires_at > NOW())
      ORDER BY s.created_at DESC, s.id DESC`
  );
  const enriched = await attachVerifiedCashflows(pool, rows);
  return { listings: enriched.map(formatListing) };
}

export async function listMyListings(pool, principal) {
  requirePermission(principal, 'sales:read_own', 'Sign in to publish or manage sale listings.');
  const ownedKeys = await getOwnedLegacyKeys(pool, principal.userId);
  const { rows } = await pool.query(
    `SELECT ${LISTING_SELECT_COLS},
            (SELECT COUNT(*) FROM sale_inquiries i WHERE i.listing_id = s.id) AS inquiry_count
       FROM sale_listings s
      WHERE s.seller_user_id = $1 OR s.legacy_owner_key = ANY($2::text[])
      ORDER BY s.active DESC, s.created_at DESC, s.id DESC`,
    [principal.userId, ownedKeys]
  );
  const enriched = await attachVerifiedCashflows(pool, rows);
  return { listings: enriched.map(formatListing) };
}

export async function publishListing(pool, principal, data) {
  requirePermission(principal, 'sales:publish', 'Sign in to publish or manage sale listings.');
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new ApiError(400, 'Invalid listing.', 'INVALID_LISTING');
  }
  assertUsdOnly(data.currency);

  const editing = Object.hasOwn(data, 'listing_id');
  const bounded = (k, max) => typeof data[k] === 'string' && data[k].trim() && data[k].length <= max;
  const kind = data.kind === undefined || data.kind === null ? 'business' : String(data.kind).trim().toLowerCase();
  if (!['business', 'unit'].includes(kind)) {
    throw new ApiError(400, 'Listing kind must be business or unit.', 'INVALID_LISTING_KIND');
  }

  const domain = normalizeDomain(data.domain);
  if (domain === undefined) {
    throw new ApiError(400, 'Domain must be a valid bare hostname (e.g. company.ai).', 'INVALID_DOMAIN');
  }

  const rawExpiry = Object.hasOwn(data, 'expires_at') ? data.expires_at : data.expiresAt;
  const expiresAt = parseIsoUtcTimestamp(rawExpiry);
  if (expiresAt === undefined) {
    throw new ApiError(400, 'expires_at must be an ISO-8601 UTC timestamp (YYYY-MM-DDTHH:MM:SSZ).', 'INVALID_EXPIRY');
  }
  if (expiresAt && expiresAt.getTime() <= Date.now()) {
    throw new ApiError(400, 'Listing expiry must be in the future.', 'EXPIRED_LISTING');
  }

  const mrrCents = dollarsToCents(data.mrr ?? 0, { allowZero: true });
  const marginValue = data.margin === undefined && kind === 'unit' ? 0 : data.margin;
  const marginValid = typeof marginValue === 'number' && Number.isFinite(marginValue) && marginValue <= 100 && marginValue >= -100;

  let rightType = 'whole_business';
  let availableUnits = null;
  let unitPriceCents = null;
  let askingCents = null;
  let sellerAuthorized = Boolean(data.seller_authorized === true || data.authorization === true);

  if (kind === 'unit') {
    rightType = String(data.right_type || data.rightType || '').trim();
    if (!['cashflow_unit', 'revenue_share_unit'].includes(rightType)) {
      throw new ApiError(
        400,
        'Unit listings require right_type of cashflow_unit or revenue_share_unit.',
        'INVALID_RIGHT_TYPE'
      );
    }
    const rawUnits = Object.hasOwn(data, 'available_units') ? data.available_units : data.availableUnits;
    if (!Number.isSafeInteger(rawUnits) || rawUnits <= 0 || rawUnits > 1_000_000_000) {
      throw new ApiError(400, 'Unit listings require a positive whole number of available_units.', 'INVALID_UNITS');
    }
    availableUnits = rawUnits;

    if (Object.hasOwn(data, 'unit_price_cents') || Object.hasOwn(data, 'unitPriceCents')) {
      const rawCents = Object.hasOwn(data, 'unit_price_cents') ? data.unit_price_cents : data.unitPriceCents;
      if (!Number.isSafeInteger(rawCents) || rawCents <= 0 || rawCents > 1e12) {
        throw new ApiError(400, 'unit_price_cents must be a positive integer in USD cents.', 'INVALID_UNIT_PRICE');
      }
      unitPriceCents = rawCents;
    } else {
      const rawUnitPrice = Object.hasOwn(data, 'unit_price') ? data.unit_price : data.unitPrice;
      unitPriceCents = dollarsToCents(rawUnitPrice, { allowZero: false });
      if (unitPriceCents === null) {
        throw new ApiError(400, 'Unit listings require a positive USD unit_price.', 'INVALID_UNIT_PRICE');
      }
    }

    if (!expiresAt) {
      throw new ApiError(400, 'Unit listings require a future UTC expires_at timestamp.', 'MISSING_EXPIRY');
    }
    if (!sellerAuthorized) {
      throw new ApiError(
        400,
        'Seller authorization confirmation is required to publish fractional unit offers.',
        'MISSING_SELLER_AUTHORIZATION'
      );
    }

    const total = BigInt(availableUnits) * BigInt(unitPriceCents);
    if (total > 100000000000000n) {
      throw new ApiError(400, 'Total offer value exceeds supported bounds.', 'AMOUNT_OUT_OF_RANGE');
    }
    askingCents = Number(total);
  } else {
    const rawBusinessRight = data.right_type ?? data.rightType;
    if (rawBusinessRight && rawBusinessRight !== 'whole_business') {
      throw new ApiError(400, 'Whole-business listings must use right_type whole_business.', 'INVALID_RIGHT_TYPE');
    }
    if (
      Object.hasOwn(data, 'available_units') ||
      Object.hasOwn(data, 'availableUnits') ||
      Object.hasOwn(data, 'unit_price') ||
      Object.hasOwn(data, 'unitPrice') ||
      Object.hasOwn(data, 'unit_price_cents') ||
      Object.hasOwn(data, 'unitPriceCents')
    ) {
      throw new ApiError(
        400,
        'Whole-business listings cannot carry fractional unit quantity or unit price fields.',
        'MIXED_LISTING_TERMS'
      );
    }
    askingCents = dollarsToCents(data.asking, { allowZero: false });
  }

  if (
    (editing
      ? !bounded('listing_id', 120)
      : !bounded('workspace_key', 120) || data.workspace_key.startsWith('legacy:')) ||
    !bounded('name', 150) ||
    !bounded('sector', 150) ||
    !bounded('description', 500) ||
    askingCents === null ||
    mrrCents === null ||
    !marginValid
  ) {
    throw new ApiError(400, 'Check the listing details and amounts.', 'INVALID_LISTING_FIELDS');
  }
  const marginBps = Math.round(marginValue * 100);
  const isDemo = data.is_demo === true;
  const isSandboxAgent = data.is_sandbox_agent === true;
  const founderAgeMin =
    Number.isSafeInteger(data.founder_age_min) && data.founder_age_min >= 16 && data.founder_age_min <= 99
      ? data.founder_age_min
      : null;
  const founderAgeMax =
    Number.isSafeInteger(data.founder_age_max) && data.founder_age_max >= 16 && data.founder_age_max <= 99
      ? data.founder_age_max
      : founderAgeMin;
  const founderSchool = typeof data.founder_school === 'string' && data.founder_school.trim() ? data.founder_school.trim().slice(0, 120) : null;
  const jurisdiction = typeof data.jurisdiction === 'string' && data.jurisdiction.trim() ? data.jurisdiction.trim().slice(0, 120) : null;
  let minUnitPriceCents = null;
  if (kind === 'unit') {
    if (Number.isSafeInteger(data.min_unit_price_cents) && data.min_unit_price_cents > 0) {
      minUnitPriceCents = data.min_unit_price_cents;
    } else if (typeof data.min_unit_price === 'number' && Number.isFinite(data.min_unit_price) && data.min_unit_price > 0) {
      minUnitPriceCents = dollarsToCents(data.min_unit_price, { allowZero: false });
    }
  }

  return withTransaction(pool, async (client) => {
    const ownedKeys = await getOwnedLegacyKeys(client, principal.userId);

    if (editing) {
      const existingRes = await client.query(
        `SELECT id, kind, right_type, domain, name, sector, description,
                mrr_cents, asking_cents, margin_bps, available_units, unit_price_cents,
                currency, expires_at, seller_authorized, listing_status, active
           FROM sale_listings
          WHERE id = $1 AND (seller_user_id = $2 OR legacy_owner_key = ANY($3::text[]))
          FOR UPDATE`,
        [data.listing_id, principal.userId, ownedKeys]
      );
      const record = existingRes.rows[0];
      if (!record) throw new ApiError(404, 'Listing unavailable.', 'LISTING_NOT_FOUND');
      if (record.listing_status === 'suspended') {
        throw new ApiError(403, 'Suspended listings cannot be reactivated by editing.', 'LISTING_SUSPENDED');
      }
      if (record.name !== data.name || record.sector !== data.sector) {
        throw new ApiError(409, 'A different business needs a new listing.', 'BUSINESS_IDENTITY_MISMATCH');
      }

      const updated = await client.query(
        `UPDATE sale_listings
            SET kind = $1, right_type = $2, domain = $3,
                description = $4, mrr_cents = $5, asking_cents = $6, margin_bps = $7,
                available_units = $8, unit_price_cents = $9, expires_at = $10,
                seller_authorized = $11, active = TRUE, listing_status = 'active',
                withdrawn_at = NULL, seller_user_id = $12, updated_at = NOW()
          WHERE id = $13
          RETURNING id, kind, right_type, domain, name, sector, description,
                    mrr_cents, asking_cents, margin_bps, available_units, unit_price_cents,
                    currency, expires_at, seller_authorized, listing_status, active, created_at`,
        [
          kind,
          rightType,
          domain,
          data.description,
          mrrCents,
          askingCents,
          marginBps,
          availableUnits,
          unitPriceCents,
          expiresAt,
          sellerAuthorized,
          principal.userId,
          record.id,
        ]
      );
      const afterSnapshot = computeListingTermsSnapshot(updated.rows[0]);
      await recordListingStatusHistory(client, {
        listingId: record.id,
        fromStatus: record.listing_status || (record.active ? 'active' : 'withdrawn'),
        toStatus: 'active',
        reason: 'Seller updated listing terms',
        actorUserId: principal.userId,
        actorRole: 'seller',
        snapshot: afterSnapshot,
      });
      await recordAuditEvent(client, {
        entityType: 'sale_listing',
        entityId: record.id,
        action: 'listing_updated',
        fromStatus: record.listing_status || (record.active ? 'active' : 'withdrawn'),
        toStatus: 'active',
        actorUserId: principal.userId,
        actorRole: 'seller',
        beforeState: computeListingTermsSnapshot(record),
        afterState: afterSnapshot,
      });
      return { id: updated.rows[0].id };
    }

    const listingId = newId('lst');
    const inserted = await client.query(
      `INSERT INTO sale_listings (
         id, seller_user_id, legacy_owner_key, workspace_key, kind, right_type, domain,
         name, sector, description, mrr_cents, asking_cents, margin_bps,
         available_units, unit_price_cents, currency, expires_at,
         seller_authorized, listing_status, active, is_demo,
         founder_age_min, founder_age_max, founder_school, jurisdiction,
         min_unit_price_cents, is_sandbox_agent
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'USD',$16,$17,'active',TRUE,$18,$19,$20,$21,$22,$23,$24)
       ON CONFLICT (legacy_owner_key, workspace_key) DO NOTHING
       RETURNING id, kind, right_type, domain, name, sector, description,
                 mrr_cents, asking_cents, margin_bps, available_units, unit_price_cents,
                 currency, expires_at, seller_authorized, listing_status, active, created_at`,
      [
        listingId,
        principal.userId,
        principal.legacyAccountKey,
        data.workspace_key,
        kind,
        rightType,
        domain,
        data.name,
        data.sector,
        data.description,
        mrrCents,
        askingCents,
        marginBps,
        availableUnits,
        unitPriceCents,
        expiresAt,
        sellerAuthorized,
        isDemo,
        founderAgeMin,
        founderAgeMax,
        founderSchool,
        jurisdiction,
        minUnitPriceCents,
        isSandboxAgent,
      ]
    );
    if (inserted.rowCount > 0) {
      const snapshot = computeListingTermsSnapshot(inserted.rows[0]);
      await recordListingStatusHistory(client, {
        listingId,
        fromStatus: null,
        toStatus: 'active',
        reason: 'Seller published listing',
        actorUserId: principal.userId,
        actorRole: 'seller',
        snapshot,
      });
      await recordAuditEvent(client, {
        entityType: 'sale_listing',
        entityId: listingId,
        action: 'listing_published',
        toStatus: 'active',
        actorUserId: principal.userId,
        actorRole: 'seller',
        afterState: snapshot,
      });
      return { id: inserted.rows[0].id };
    }

    const replay = await client.query(
      `SELECT id FROM sale_listings
        WHERE legacy_owner_key = $1 AND workspace_key = $2 AND active = TRUE
          AND kind = $3 AND right_type = $4 AND domain IS NOT DISTINCT FROM $5
          AND name = $6 AND sector = $7 AND description = $8
          AND mrr_cents = $9 AND asking_cents = $10 AND margin_bps = $11
          AND available_units IS NOT DISTINCT FROM $12
          AND unit_price_cents IS NOT DISTINCT FROM $13
          AND expires_at IS NOT DISTINCT FROM $14
          AND seller_authorized = $15`,
      [
        principal.legacyAccountKey,
        data.workspace_key,
        kind,
        rightType,
        domain,
        data.name,
        data.sector,
        data.description,
        mrrCents,
        askingCents,
        marginBps,
        availableUnits,
        unitPriceCents,
        expiresAt,
        sellerAuthorized,
      ]
    );
    if (replay.rowCount > 0) return replay.rows[0];
    throw new ApiError(
      409,
      'This workspace key is in use. Open your existing listing or create a new one.',
      'WORKSPACE_KEY_CONFLICT'
    );
  });
}

export async function getListingDetail(pool, principal, listingId) {
  const ownedKeys = principal ? await getOwnedLegacyKeys(pool, principal.userId) : [];
  const userId = principal?.userId || null;
  const { rows } = await pool.query(
    `SELECT ${LISTING_SELECT_COLS}, s.seller_user_id, s.legacy_owner_key, s.is_demo
       FROM sale_listings s
      WHERE s.id = $1
        AND (
          (
            s.active = TRUE
            AND s.listing_status = 'active'
            AND s.currency = 'USD'
            AND s.is_demo = FALSE
            AND s.id !~* '^(demo|sample|test)-'
            AND (s.expires_at IS NULL OR s.expires_at > NOW())
          )
          OR s.seller_user_id = $2
          OR s.legacy_owner_key = ANY($3::text[])
        )`,
    [listingId, userId, ownedKeys]
  );
  const row = rows[0];
  if (!row) throw new ApiError(404, 'Listing unavailable.', 'LISTING_NOT_FOUND');
  const mine = Boolean(
    principal && (row.seller_user_id === principal.userId || ownedKeys.includes(row.legacy_owner_key))
  );
  const [enriched] = await attachVerifiedCashflows(pool, [row]);
  let inquiries = [];
  if (mine) {
    const inq = await pool.query(
      `SELECT contact_email AS email, message, created_at
         FROM sale_inquiries
        WHERE listing_id = $1
        ORDER BY created_at DESC`,
      [listingId]
    );
    inquiries = inq.rows;
  }
  return { item: { ...formatListing(enriched), mine }, inquiries };
}

export async function getListingStatusHistory(pool, principal, listingId) {
  requireAuth(principal, 'Sign in to inspect listing status history.');
  const ownedKeys = await getOwnedLegacyKeys(pool, principal.userId);
  const canStaffHistory = principal.permissions.has('listings:history_staff');
  const { rows } = await pool.query(
    `SELECT id, seller_user_id, legacy_owner_key, listing_status, active, expires_at
       FROM sale_listings
      WHERE id = $1`,
    [listingId]
  );
  const listing = rows[0];
  const isOwner =
    listing &&
    (listing.seller_user_id === principal.userId || ownedKeys.includes(listing.legacy_owner_key)) &&
    (principal.permissions.has('listings:history_own') || principal.permissions.has('sales:read_own'));
  if (!listing || (!isOwner && !canStaffHistory)) {
    throw new ApiError(404, 'Listing unavailable.', 'LISTING_NOT_FOUND');
  }
  const hist = await pool.query(
    `SELECT id, listing_id, from_status, to_status, change_reason,
            actor_user_id, actor_role, terms_digest, terms_snapshot_json, created_at
       FROM listing_status_history
      WHERE listing_id = $1
      ORDER BY id ASC`,
    [listingId]
  );
  return {
    listing_id: listingId,
    current_status: listing.listing_status,
    history: hist.rows,
  };
}

export async function withdrawListing(pool, principal, listingId) {
  requirePermission(principal, 'sales:withdraw_own', 'Sign in to manage listings.');
  return withTransaction(pool, async (client) => {
    const ownedKeys = await getOwnedLegacyKeys(client, principal.userId);
    const { rows } = await client.query(
      `SELECT id, kind, right_type, domain, name, sector, description,
              mrr_cents, asking_cents, margin_bps, available_units, unit_price_cents,
              currency, expires_at, seller_authorized, listing_status, active
         FROM sale_listings
        WHERE id = $1 AND (seller_user_id = $2 OR legacy_owner_key = ANY($3::text[]))
        FOR UPDATE`,
      [listingId, principal.userId, ownedKeys]
    );
    if (rows.length === 0) {
      const exists = await client.query('SELECT 1 FROM sale_listings WHERE id = $1', [listingId]);
      throw new ApiError(exists.rowCount > 0 ? 403 : 404, exists.rowCount > 0 ? 'Action unavailable.' : 'Listing unavailable.');
    }
    if (rows[0].active) {
      await client.query(
        `UPDATE sale_listings
            SET active = FALSE, listing_status = 'withdrawn', withdrawn_at = NOW(), updated_at = NOW()
          WHERE id = $1`,
        [listingId]
      );
      await recordListingStatusHistory(client, {
        listingId,
        fromStatus: rows[0].listing_status || 'active',
        toStatus: 'withdrawn',
        reason: 'Seller withdrew listing',
        actorUserId: principal.userId,
        actorRole: 'seller',
        snapshot: computeListingTermsSnapshot(rows[0]),
      });
      await recordAuditEvent(client, {
        entityType: 'sale_listing',
        entityId: listingId,
        action: 'listing_withdrawn',
        fromStatus: 'active',
        toStatus: 'withdrawn',
        actorUserId: principal.userId,
        actorRole: 'seller',
      });
    }
    return { ok: true };
  });
}

export async function submitListingInquiry(pool, principal, listingId, data) {
  if (!data || typeof data !== 'object') {
    throw new ApiError(400, 'Enter a contact email and message.');
  }
  const email = String(data.email || '').trim();
  const message = String(data.message || '').trim();
  if (!validEmail(email) || !message || message.length > 2000) {
    throw new ApiError(400, 'Enter a contact email and message.');
  }

  return withTransaction(pool, async (client) => {
    const ownedKeys = principal ? await getOwnedLegacyKeys(client, principal.userId) : [];
    const lstRes = await client.query(
      `SELECT id, seller_user_id, legacy_owner_key, asking_cents, mrr_cents,
              active, listing_status, currency, is_demo, expires_at
         FROM sale_listings
        WHERE id = $1`,
      [listingId]
    );
    const lst = lstRes.rows[0];
    const lstLive =
      lst &&
      lst.active &&
      lst.listing_status === 'active' &&
      lst.currency === 'USD' &&
      !lst.is_demo &&
      !/^(demo|sample|test)-/i.test(lst.id) &&
      (!lst.expires_at || new Date(lst.expires_at).getTime() > Date.now());
    if (!lstLive) throw new ApiError(404, 'Listing unavailable.');
    if (principal && (lst.seller_user_id === principal.userId || ownedKeys.includes(lst.legacy_owner_key))) {
      throw new ApiError(403, 'Action unavailable.');
    }

    const inquiryId = newId('inq');
    await client.query(
      `INSERT INTO sale_inquiries (id, listing_id, buyer_user_id, buyer_key, contact_email, message)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [inquiryId, listingId, principal?.userId || null, principal?.legacyAccountKey || null, email, message]
    );

    const dealId = newId('deal');
    const dealNo = generateDealNo();
    const digest = termsDigest({ listing_id: listingId, asking_cents: lst.asking_cents, mrr_cents: lst.mrr_cents });
    await client.query(
      `INSERT INTO deals (
         id, deal_no, deal_type, currency, sale_listing_id, inquiry_id,
         buyer_user_id, seller_user_id, snapshot_asking_cents, snapshot_mrr_cents,
         terms_digest, status, buyer_confirmed_at
       ) VALUES ($1,$2,'direct_inquiry','USD',$3,$4,$5,$6,$7,$8,$9,'buyer_requested',NOW())`,
      [
        dealId,
        dealNo,
        listingId,
        inquiryId,
        principal?.userId || null,
        lst.seller_user_id,
        lst.asking_cents,
        lst.mrr_cents,
        digest,
      ]
    );

    await recordAuditEvent(client, {
      dealId,
      dealNo,
      entityType: 'sale_inquiry',
      entityId: inquiryId,
      action: 'direct_inquiry_submitted',
      toStatus: 'buyer_requested',
      actorUserId: principal?.userId || null,
      actorRole: principal ? 'buyer' : 'guest',
    });

    return { ok: true, id: inquiryId, deal_no: dealNo };
  });
}

// ---------- Buyer demands & unified introductions (compatible with engine/introductions.mjs) ----------

export async function createBuyerDemand(pool, principal, data) {
  requirePermission(principal, 'briefs:create', 'Sign in to manage acquisition requests.');
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new ApiError(400, 'Invalid request.');
  }
  const allowedKeys = ['text', 'sector', 'max_price', 'min_mrr', 'kind', 'confirmed', 'email', 'currency', 'criteria'];
  if (Object.keys(data).some((k) => !allowedKeys.includes(k))) {
    throw new ApiError(400, 'Only sector, total price and minimum MRR are searchable. Review any additional conditions separately.');
  }
  assertUsdOnly(data.currency);
  if (data.kind !== 'business' || data.confirmed !== true) {
    throw new ApiError(400, 'Confirm the three search filters for a whole-business acquisition.');
  }
  const maxPriceCents = dollarsToCents(data.max_price, { allowZero: false });
  const minMrrCents = dollarsToCents(data.min_mrr, { allowZero: true });
  if (
    typeof data.text !== 'string' ||
    !data.text.trim() ||
    data.text.trim().length > 1200 ||
    typeof data.sector !== 'string' ||
    data.sector.trim().length > 150 ||
    maxPriceCents === null ||
    minMrrCents === null
  ) {
    throw new ApiError(400, 'Check your description, sector and USD amounts.');
  }
  if (!matchesAccountEmail(data.email, principal.email)) {
    throw new ApiError(400, 'Use your signed-in account email.');
  }
  if (isIncompatibleBriefText(data.text)) {
    throw new ApiError(400, 'Only whole-business acquisitions in USD are supported here.');
  }

  return withTransaction(pool, async (client) => {
    const demandId = newId('dem');
    const sector = data.sector.trim();
    const text = data.text.trim();
    const criteria = data.criteria && typeof data.criteria === 'object' ? data.criteria : {};

    const saved = await client.query(
      `INSERT INTO buyer_demands (
         id, buyer_user_id, kind, text, sector, max_price_cents, min_mrr_cents,
         currency, contact_email, criteria_json
       ) VALUES ($1,$2,'business',$3,$4,$5,$6,'USD',$7,$8::jsonb)
       ON CONFLICT (buyer_user_id, LOWER(sector), max_price_cents, min_mrr_cents, text)
       WHERE active = TRUE
       DO NOTHING
       RETURNING id`,
      [demandId, principal.userId, text, sector, maxPriceCents, minMrrCents, principal.email, JSON.stringify(criteria)]
    );

    if (saved.rowCount > 0) {
      await recordAuditEvent(client, {
        entityType: 'buyer_demand',
        entityId: demandId,
        action: 'demand_created',
        toStatus: 'active',
        actorUserId: principal.userId,
        actorRole: 'buyer',
        afterState: { sector, max_price_cents: maxPriceCents, min_mrr_cents: minMrrCents },
      });
      return saved.rows[0];
    }

    const existing = await client.query(
      `SELECT id FROM buyer_demands
        WHERE active = TRUE AND buyer_user_id = $1 AND LOWER(sector) = LOWER($2)
          AND max_price_cents = $3 AND min_mrr_cents = $4 AND text = $5`,
      [principal.userId, sector, maxPriceCents, minMrrCents, text]
    );
    if (existing.rowCount > 0) return existing.rows[0];
    throw new ApiError(409, 'Terms or consent changed. Refresh before continuing.');
  });
}

export async function listMyDemandsAndMatches(pool, principal) {
  requirePermission(principal, 'briefs:read_own', 'Sign in to manage acquisition requests.');

  const briefsRes = await pool.query(
    `SELECT id, kind, text, sector, max_price_cents, min_mrr_cents, currency,
            contact_email AS email, active, created_at, withdrawn_at
       FROM buyer_demands
      WHERE buyer_user_id = $1
      ORDER BY active DESC, created_at DESC`,
    [principal.userId]
  );

  const matchesRes = await pool.query(
    `SELECT c.demand_id AS brief_id, c.listing_id, c.name, c.sector,
            c.mrr_cents, c.asking_cents,
            m.id, m.deal_no,
            COALESCE(m.status, 'eligible') AS status,
            CASE
              WHEN m.status = 'accepted'
               AND m.snapshot_asking_cents = c.asking_cents
               AND m.snapshot_mrr_cents = c.mrr_cents
              THEN m.seller_contact_email
            END AS seller_email
       FROM v_business_sale_candidates c
       LEFT JOIN deal_matches m
         ON m.buyer_demand_id = c.demand_id AND m.sale_listing_id = c.listing_id
      WHERE c.buyer_user_id = $1
      ORDER BY c.demand_id, c.asking_cents ASC, c.mrr_cents DESC, c.listing_id`,
    [principal.userId]
  );

  const briefs = briefsRes.rows.map((b) => ({
    id: b.id,
    kind: b.kind,
    text: b.text,
    sector: b.sector,
    max_price: centsToDollars(b.max_price_cents),
    min_mrr: centsToDollars(b.min_mrr_cents),
    currency: b.currency,
    email: b.email,
    active: b.active ? 1 : 0,
    created_at: b.created_at,
    withdrawn_at: b.withdrawn_at,
  }));

  const matches = matchesRes.rows.map((r) => {
    const out = {
      brief_id: r.brief_id,
      listing_id: r.listing_id,
      name: r.name,
      sector: r.sector,
      mrr: centsToDollars(r.mrr_cents),
      asking: centsToDollars(r.asking_cents),
      status: r.status,
    };
    if (r.id) out.id = r.id;
    if (r.deal_no) out.deal_no = r.deal_no;
    if (r.seller_email) out.seller_email = r.seller_email;
    return out;
  });

  return { briefs, matches };
}

export async function withdrawBuyerDemand(pool, principal, demandId) {
  requirePermission(principal, 'briefs:withdraw_own', 'Sign in to manage acquisition requests.');
  return withTransaction(pool, async (client) => {
    const res = await client.query(
      'SELECT id, active FROM buyer_demands WHERE id = $1 AND buyer_user_id = $2 FOR UPDATE',
      [demandId, principal.userId]
    );
    if (res.rowCount === 0) throw new ApiError(404, 'Record unavailable.');
    if (res.rows[0].active) {
      await client.query(
        'UPDATE buyer_demands SET active = FALSE, withdrawn_at = NOW() WHERE id = $1',
        [demandId]
      );
      await recordAuditEvent(client, {
        entityType: 'buyer_demand',
        entityId: demandId,
        action: 'demand_withdrawn',
        fromStatus: 'active',
        toStatus: 'withdrawn',
        actorUserId: principal.userId,
        actorRole: 'buyer',
      });
    }
    return { ok: true };
  });
}

/**
 * Buyer requests an introduction for a candidate listing -> creates a unified
 * DEAL-... record linking buyer_demand, sale_listing, deal_match,
 * deal_confirmation (buyer side), and audit_events in a single transaction.
 */
export async function requestIntroduction(pool, principal, demandId, data) {
  requirePermission(principal, 'intros:request', 'Sign in to manage acquisition requests.');
  const askingCents = dollarsToCents(data?.asking, { allowZero: false });
  const mrrCents = dollarsToCents(data?.mrr, { allowZero: true });
  if (
    data?.consent !== true ||
    typeof data?.listing_id !== 'string' ||
    !data.listing_id ||
    askingCents === null ||
    mrrCents === null
  ) {
    throw new ApiError(400, 'Review the listing and confirm your introduction request.');
  }

  return withTransaction(pool, async (client) => {
    const demandRes = await client.query(
      'SELECT id, active, sector, max_price_cents, min_mrr_cents FROM buyer_demands WHERE id = $1 AND buyer_user_id = $2',
      [demandId, principal.userId]
    );
    const demand = demandRes.rows[0];
    if (!demand) throw new ApiError(404, 'Record unavailable.');
    if (!demand.active) throw new ApiError(409, 'Terms or consent changed. Refresh before continuing.');

    const candRes = await client.query(
      `SELECT demand_id, buyer_user_id, listing_id, seller_user_id, name, sector, asking_cents, mrr_cents
         FROM v_business_sale_candidates
        WHERE demand_id = $1 AND buyer_user_id = $2 AND listing_id = $3
          AND asking_cents = $4 AND mrr_cents = $5`,
      [demandId, principal.userId, data.listing_id, askingCents, mrrCents]
    );
    const cand = candRes.rows[0];
    if (!cand) throw new ApiError(409, 'Terms or consent changed. Refresh before continuing.');

    // Check existing match/deal first for idempotency
    const existingRes = await client.query(
      `SELECT id, deal_id, deal_no, status, snapshot_asking_cents, snapshot_mrr_cents
         FROM deal_matches
        WHERE buyer_demand_id = $1 AND sale_listing_id = $2`,
      [demandId, data.listing_id]
    );
    if (existingRes.rowCount > 0) {
      const ex = existingRes.rows[0];
      if (
        ['requested', 'accepted'].includes(ex.status) &&
        ex.snapshot_asking_cents === askingCents &&
        ex.snapshot_mrr_cents === mrrCents
      ) {
        return { id: ex.id, deal_id: ex.deal_id, deal_no: ex.deal_no };
      }
      throw new ApiError(409, 'Terms or consent changed. Refresh before continuing.');
    }

    const dealId = newId('deal');
    const dealNo = generateDealNo();
    const matchId = newId('int');
    const digest = termsDigest({
      demand_id: demandId,
      listing_id: cand.listing_id,
      asking_cents: cand.asking_cents,
      mrr_cents: cand.mrr_cents,
      currency: 'USD',
    });

    await client.query(
      `INSERT INTO deals (
         id, deal_no, deal_type, currency, buyer_demand_id, sale_listing_id,
         buyer_user_id, seller_user_id, snapshot_asking_cents, snapshot_mrr_cents,
         terms_digest, status, buyer_confirmed_at
       ) VALUES ($1,$2,'acquisition_intro','USD',$3,$4,$5,$6,$7,$8,$9,'buyer_requested',NOW())`,
      [
        dealId,
        dealNo,
        demandId,
        cand.listing_id,
        cand.buyer_user_id,
        cand.seller_user_id,
        cand.asking_cents,
        cand.mrr_cents,
        digest,
      ]
    );

    await client.query(
      `INSERT INTO deal_matches (
         id, deal_id, deal_no, buyer_demand_id, sale_listing_id, match_source,
         snapshot_asking_cents, snapshot_mrr_cents, filter_snapshot_json, status
       ) VALUES ($1,$2,$3,$4,$5,'structured_filter',$6,$7,$8::jsonb,'requested')`,
      [
        matchId,
        dealId,
        dealNo,
        demandId,
        cand.listing_id,
        cand.asking_cents,
        cand.mrr_cents,
        JSON.stringify({
          sector: demand.sector,
          max_price_cents: demand.max_price_cents,
          min_mrr_cents: demand.min_mrr_cents,
        }),
      ]
    );

    await client.query(
      `INSERT INTO deal_confirmations (
         id, deal_id, deal_no, party_role, actor_user_id, action, terms_digest, consent_confirmed
       ) VALUES ($1,$2,$3,'buyer',$4,'intro_request',$5,TRUE)
       ON CONFLICT (deal_id, party_role, action, terms_digest) DO NOTHING`,
      [newId('cnf'), dealId, dealNo, principal.userId, digest]
    );

    await recordAuditEvent(client, {
      dealId,
      dealNo,
      entityType: 'deal',
      entityId: dealId,
      action: 'intro_requested',
      fromStatus: 'matched',
      toStatus: 'buyer_requested',
      actorUserId: principal.userId,
      actorRole: 'buyer',
      afterState: {
        deal_no: dealNo,
        demand_id: demandId,
        listing_id: cand.listing_id,
        asking_cents: cand.asking_cents,
        mrr_cents: cand.mrr_cents,
      },
    });

    return { id: matchId, deal_id: dealId, deal_no: dealNo };
  });
}

export async function listMySellerIntroductions(pool, principal) {
  requirePermission(principal, 'intros:read_own', 'Sign in to manage acquisition requests.');
  const { rows } = await pool.query(
    `SELECT m.id, m.deal_no, m.sale_listing_id AS listing_id, m.match_source,
            s.name, s.sector, s.kind, s.right_type,
            m.snapshot_asking_cents, m.snapshot_mrr_cents,
            m.snapshot_available_units, m.snapshot_unit_price_cents, m.snapshot_expires_at,
            m.status, m.created_at, m.updated_at,
            CASE
              WHEN m.status = 'accepted'
               AND s.active = TRUE
               AND s.listing_status = 'active'
               AND (s.expires_at IS NULL OR s.expires_at > NOW())
               AND s.asking_cents = m.snapshot_asking_cents
               AND s.mrr_cents = m.snapshot_mrr_cents
               AND s.available_units IS NOT DISTINCT FROM m.snapshot_available_units
               AND s.unit_price_cents IS NOT DISTINCT FROM m.snapshot_unit_price_cents
               AND (
                 (m.buyer_demand_id IS NOT NULL AND b.active = TRUE)
                 OR (m.agent_mandate_id IS NOT NULL AND am.status = 'active')
               )
              THEN COALESCE(b.contact_email, u_buyer.email)
            END AS buyer_email
       FROM deal_matches m
       JOIN deals d ON d.id = m.deal_id
       JOIN sale_listings s ON s.id = m.sale_listing_id
       LEFT JOIN account_claims ac ON ac.guest_id = s.legacy_owner_key
       LEFT JOIN buyer_demands b ON b.id = m.buyer_demand_id
       LEFT JOIN agent_match_mandates am ON am.id = m.agent_mandate_id
       LEFT JOIN users u_buyer ON u_buyer.id = d.buyer_user_id
      WHERE COALESCE(s.seller_user_id, ac.user_id) = $1
        AND d.buyer_user_id <> COALESCE(s.seller_user_id, ac.user_id)
      ORDER BY m.created_at DESC`,
    [principal.userId]
  );

  return {
    introductions: rows.map((r) => {
      const out = {
        id: r.id,
        deal_no: r.deal_no,
        listing_id: r.listing_id,
        match_source: r.match_source,
        kind: r.kind,
        right_type: r.right_type,
        name: r.name,
        sector: r.sector,
        asking: centsToDollars(r.snapshot_asking_cents),
        mrr: centsToDollars(r.snapshot_mrr_cents),
        status: r.status,
        created_at: r.created_at,
        updated_at: r.updated_at,
      };
      if (r.snapshot_available_units != null) out.available_units = Number(r.snapshot_available_units);
      if (r.snapshot_unit_price_cents != null) {
        out.unit_price_cents = Number(r.snapshot_unit_price_cents);
        out.unit_price = centsToDollars(r.snapshot_unit_price_cents);
      }
      if (r.snapshot_expires_at) out.expires_at = new Date(r.snapshot_expires_at).toISOString();
      if (r.buyer_email) out.buyer_email = r.buyer_email;
      return out;
    }),
  };
}

/**
 * Seller accepts/declines, or buyer/seller cancels an introduction.
 * Supports both legacy buyer_demand introductions and Agent auto-match deals.
 * Records bilateral confirmation and immutable audit event under the unified deal_no.
 */
export async function respondIntroduction(pool, principal, matchId, action, data = {}) {
  if (!['accept', 'decline', 'cancel'].includes(action)) {
    throw new ApiError(404, 'Record unavailable.');
  }
  requireAuth(principal, 'Sign in to manage acquisition requests.');

  return withTransaction(pool, async (client) => {
    const recRes = await client.query(
      `SELECT m.id, m.deal_id, m.deal_no, m.buyer_demand_id, m.agent_mandate_id, m.sale_listing_id,
              m.snapshot_asking_cents, m.snapshot_mrr_cents,
              m.snapshot_available_units, m.snapshot_unit_price_cents, m.snapshot_expires_at,
              m.status, d.buyer_user_id, d.seller_user_id, d.terms_digest, d.status AS deal_status
         FROM deal_matches m
         JOIN deals d ON d.id = m.deal_id
        WHERE m.id = $1
        FOR UPDATE OF m, d`,
      [matchId]
    );
    const rec = recRes.rows[0];
    const isSeller = rec && principal.userId === rec.seller_user_id;
    const isBuyer = rec && principal.userId === rec.buyer_user_id;

    if (!rec || (!isSeller && !(action === 'cancel' && isBuyer))) {
      throw new ApiError(404, 'Record unavailable.');
    }

    if (action === 'accept') {
      requirePermission(principal, 'intros:accept_own');
      if (data?.consent !== true || !matchesAccountEmail(data?.email, principal.email)) {
        throw new ApiError(400, 'Confirm the introduction with your signed-in account email.');
      }
    }

    const nextMatchStatus = { accept: 'accepted', decline: 'declined', cancel: 'cancelled' }[action];
    const nextDealStatus = { accept: 'seller_accepted', decline: 'declined', cancel: 'cancelled' }[action];

    if (rec.status === nextMatchStatus) {
      return { ok: true, status: nextMatchStatus, deal_no: rec.deal_no };
    }
    if (rec.status !== 'requested' && !(rec.status === 'accepted' && action === 'cancel')) {
      throw new ApiError(409, 'Terms or consent changed. Refresh before continuing.');
    }

    // Re-verify live eligibility and unchanged terms inside the write transaction.
    let liveValid = false;
    if (rec.buyer_demand_id) {
      const candCheck = await client.query(
        `SELECT 1 FROM v_business_sale_candidates
          WHERE demand_id = $1 AND listing_id = $2
            AND buyer_user_id = $3 AND seller_user_id = $4
            AND asking_cents = $5 AND mrr_cents = $6`,
        [
          rec.buyer_demand_id,
          rec.sale_listing_id,
          rec.buyer_user_id,
          rec.seller_user_id,
          rec.snapshot_asking_cents,
          rec.snapshot_mrr_cents,
        ]
      );
      liveValid = candCheck.rowCount > 0;
    } else if (rec.agent_mandate_id) {
      const agentCheck = await client.query(
        `SELECT am.*, s.listing_id AS _lid, s.seller_user_id AS _sid,
                s.kind AS _s_kind, s.right_type AS _s_right_type, s.domain AS _s_domain,
                s.name AS _s_name, s.sector AS _s_sector, s.description AS _s_description,
                s.mrr_cents AS _s_mrr_cents, s.asking_cents AS _s_asking_cents,
                s.margin_bps AS _s_margin_bps, s.available_units AS _s_available_units,
                s.unit_price_cents AS _s_unit_price_cents, s.currency AS _s_currency,
                s.expires_at AS _s_expires_at, s.seller_authorized AS _s_seller_authorized,
                s.listing_status AS _s_listing_status, s.active AS _s_active
           FROM agent_match_mandates am
           JOIN v_active_eligible_listings s ON s.listing_id = $2
          WHERE am.id = $1
            AND am.status = 'active'
            AND am.buyer_user_id = $3
            AND s.seller_user_id = $4
            AND s.asking_cents = $5
            AND s.mrr_cents = $6
            AND s.available_units IS NOT DISTINCT FROM $7
            AND s.unit_price_cents IS NOT DISTINCT FROM $8
            AND s.expires_at IS NOT DISTINCT FROM $9`,
        [
          rec.agent_mandate_id,
          rec.sale_listing_id,
          rec.buyer_user_id,
          rec.seller_user_id,
          rec.snapshot_asking_cents,
          rec.snapshot_mrr_cents,
          rec.snapshot_available_units,
          rec.snapshot_unit_price_cents,
          rec.snapshot_expires_at,
        ]
      );
      if (agentCheck.rowCount > 0) {
        if (action === 'accept') {
          const row = agentCheck.rows[0];
          const liveListing = {
            id: row._lid,
            listing_id: row._lid,
            seller_user_id: row._sid,
            kind: row._s_kind,
            right_type: row._s_right_type,
            domain: row._s_domain,
            name: row._s_name,
            sector: row._s_sector,
            description: row._s_description,
            mrr_cents: row._s_mrr_cents,
            asking_cents: row._s_asking_cents,
            margin_bps: row._s_margin_bps,
            available_units: row._s_available_units,
            unit_price_cents: row._s_unit_price_cents,
            currency: row._s_currency,
            expires_at: row._s_expires_at,
            seller_authorized: row._s_seller_authorized,
            listing_status: row._s_listing_status,
            active: row._s_active,
            is_demo: false,
          };
          const [compRes, cfRes] = await Promise.all([
            liveListing.domain
              ? client.query('SELECT * FROM company_verifications WHERE domain = $1', [liveListing.domain])
              : { rows: [] },
            client.query(
              `SELECT listing_id, month, net_cashflow_cents, source_url, verification_status
                 FROM listing_cashflow_records
                WHERE listing_id = $1`,
              [rec.sale_listing_id]
            ),
          ]);
          const evalNow = evaluateListingAgainstMandate(
            liveListing,
            compRes.rows[0] || null,
            cfRes.rows,
            row
          );
          liveValid = evalNow.outcome === 'qualified';
        } else {
          liveValid = true;
        }
      }
    }
    if (!liveValid) {
      throw new ApiError(409, 'Terms or consent changed. Refresh before continuing.');
    }

    await client.query(
      `UPDATE deal_matches
          SET status = $1, seller_contact_email = $2, updated_at = NOW()
        WHERE id = $3 AND status = $4`,
      [nextMatchStatus, action === 'accept' ? principal.email : null, matchId, rec.status]
    );

    if (action === 'accept') {
      await client.query(
        `UPDATE deals
            SET status = 'seller_accepted', seller_confirmed_at = NOW(), updated_at = NOW()
          WHERE id = $1`,
        [rec.deal_id]
      );
    } else {
      await client.query(
        `UPDATE deals
            SET status = $1, closed_at = NOW(), updated_at = NOW()
          WHERE id = $2`,
        [nextDealStatus, rec.deal_id]
      );
      await client.query(
        `UPDATE seller_disclosures
            SET status = 'revoked', statement_json = NULL, ended_at = NOW()
          WHERE match_id = $1 AND status IN ('requested', 'shared')`,
        [matchId]
      );
    }

    const confirmAction = { accept: 'intro_accept', decline: 'intro_decline', cancel: 'intro_cancel' }[action];
    const partyRole = isSeller ? 'seller' : 'buyer';
    await client.query(
      `INSERT INTO deal_confirmations (
         id, deal_id, deal_no, party_role, actor_user_id, action, terms_digest, consent_confirmed
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE)
       ON CONFLICT (deal_id, party_role, action, terms_digest) DO NOTHING`,
      [newId('cnf'), rec.deal_id, rec.deal_no, partyRole, principal.userId, confirmAction, rec.terms_digest]
    );

    await recordAuditEvent(client, {
      dealId: rec.deal_id,
      dealNo: rec.deal_no,
      entityType: 'deal_match',
      entityId: matchId,
      action: `intro_${action}ed`.replace('declineed', 'declined').replace('canceleed', 'cancelled'),
      fromStatus: rec.deal_status,
      toStatus: nextDealStatus,
      actorUserId: principal.userId,
      actorRole: partyRole,
    });

    return { ok: true, status: nextMatchStatus, deal_no: rec.deal_no };
  });
}

// ---------- Evidence & seller disclosures linked to unified deal_no ----------

export async function requestSellerDisclosure(pool, principal, matchId, data) {
  requirePermission(principal, 'disclosures:request');
  if (data?.consent !== true) {
    throw new ApiError(400, 'Review the public listing and confirm this action.');
  }
  const periodStart = data.period_start;
  if (typeof periodStart !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodStart)) {
    throw new ApiError(400, 'Choose three completed calendar months within the last twelve months.');
  }
  const periodEnd = addMonths(periodStart, 2);
  const expiresOn = new Date(Date.now() + 29 * 86400_000).toISOString().slice(0, 10);

  return withTransaction(pool, async (client) => {
    const pairRes = await client.query(
      `SELECT match_id, deal_id, deal_no, buyer_user_id, seller_user_id
         FROM v_record_pairs
        WHERE match_id = $1`,
      [matchId]
    );
    const pair = pairRes.rows[0];
    if (!pair || pair.buyer_user_id !== principal.userId) {
      throw new ApiError(404, 'Record unavailable.');
    }

    const existing = await client.query(
      'SELECT id, status, deal_no FROM seller_disclosures WHERE match_id = $1',
      [matchId]
    );
    if (existing.rowCount > 0) {
      const row = existing.rows[0];
      if (row.status === 'requested') return row;
      throw new ApiError(409, 'Terms or consent changed. Refresh before continuing.');
    }

    const discId = newId('dsc');
    await client.query(
      `INSERT INTO seller_disclosures (
         id, deal_id, deal_no, match_id, status, period_start, period_end, expires_on
       ) VALUES ($1,$2,$3,$4,'requested',$5,$6,$7)`,
      [discId, pair.deal_id, pair.deal_no, matchId, periodStart, periodEnd, expiresOn]
    );

    await client.query(
      `UPDATE deals SET status = 'evidence_requested', updated_at = NOW() WHERE id = $1`,
      [pair.deal_id]
    );

    await client.query(
      `INSERT INTO deal_confirmations (
         id, deal_id, deal_no, party_role, actor_user_id, action, terms_digest, consent_confirmed
       ) VALUES ($1,$2,$3,'buyer',$4,'disclosure_request',$5,TRUE)
       ON CONFLICT (deal_id, party_role, action, terms_digest) DO NOTHING`,
      [
        newId('cnf'),
        pair.deal_id,
        pair.deal_no,
        principal.userId,
        termsDigest({ match_id: matchId, period_start: periodStart, period_end: periodEnd }),
      ]
    );

    await recordAuditEvent(client, {
      dealId: pair.deal_id,
      dealNo: pair.deal_no,
      entityType: 'seller_disclosure',
      entityId: discId,
      action: 'disclosure_requested',
      fromStatus: 'seller_accepted',
      toStatus: 'evidence_requested',
      actorUserId: principal.userId,
      actorRole: 'buyer',
      metadata: { period_start: periodStart, period_end: periodEnd, expires_on: expiresOn },
    });

    return { id: discId, status: 'requested', deal_no: pair.deal_no, period_start: periodStart, period_end: periodEnd, expires_on: expiresOn };
  });
}

export async function shareSellerDisclosure(pool, principal, matchId, data) {
  requirePermission(principal, 'disclosures:share_own');
  if (data?.consent !== true) {
    throw new ApiError(400, 'Confirm authorization before sharing payout totals.');
  }

  return withTransaction(pool, async (client) => {
    const discRes = await client.query(
      `SELECT d.id, d.deal_id, d.deal_no, d.status, d.period_start, d.period_end, d.expires_on,
              p.buyer_user_id, p.seller_user_id
         FROM seller_disclosures d
         JOIN v_record_pairs p ON p.match_id = d.match_id
        WHERE d.match_id = $1
        FOR UPDATE OF d`,
      [matchId]
    );
    const disc = discRes.rows[0];
    if (!disc || disc.seller_user_id !== principal.userId) {
      throw new ApiError(404, 'Record unavailable.');
    }
    if (disc.status !== 'requested') {
      throw new ApiError(409, 'Terms or consent changed. Refresh before continuing.');
    }

    const statement = validateSellerStatement(data.months, disc.period_start);
    if (!statement) {
      throw new ApiError(400, 'Use the three requested calendar months and whole USD cents.');
    }

    const statementStr = JSON.stringify(statement);
    const contentHash = sha256Hex(statementStr);

    await client.query(
      `UPDATE seller_disclosures
          SET status = 'shared', statement_json = $1::jsonb, shared_at = NOW()
        WHERE id = $2 AND status = 'requested'`,
      [statementStr, disc.id]
    );

    const evidenceId = newId('evd');
    await client.query(
      `INSERT INTO evidence_records (
         id, deal_id, deal_no, evidence_type, submitted_by_user_id,
         source_ref, content_sha256, payload_json, verification_status,
         period_start, period_end, expires_on
       ) VALUES ($1,$2,$3,'seller_payout_statement',$4,$5,$6,$7::jsonb,'submitted',$8,$9,$10)`,
      [
        evidenceId,
        disc.deal_id,
        disc.deal_no,
        principal.userId,
        disc.id,
        contentHash,
        statementStr,
        disc.period_start,
        disc.period_end,
        disc.expires_on,
      ]
    );

    await client.query(
      `UPDATE deals SET status = 'evidence_shared', updated_at = NOW() WHERE id = $1`,
      [disc.deal_id]
    );

    await client.query(
      `INSERT INTO deal_confirmations (
         id, deal_id, deal_no, party_role, actor_user_id, action, terms_digest, consent_confirmed
       ) VALUES ($1,$2,$3,'seller',$4,'disclosure_share',$5,TRUE)
       ON CONFLICT (deal_id, party_role, action, terms_digest) DO NOTHING`,
      [newId('cnf'), disc.deal_id, disc.deal_no, principal.userId, contentHash]
    );

    const rep = await postReputationInTx(client, {
      subjectUserId: principal.userId,
      counterpartyUserId: disc.buyer_user_id,
      dealId: disc.deal_id,
      dealNo: disc.deal_no,
      evidenceRecordId: evidenceId,
      eventCode: 'seller_disclosure_shared',
      dimension: 'disclosure_integrity',
      scoreDelta: 5,
      issuedByUserId: principal.userId,
      actorRole: 'seller',
      rationale: `Seller submitted three-month USD payout statement (${disc.period_start} to ${disc.period_end}) under ${disc.deal_no}.`,
    });

    await recordAuditEvent(client, {
      dealId: disc.deal_id,
      dealNo: disc.deal_no,
      entityType: 'seller_disclosure',
      entityId: disc.id,
      action: 'disclosure_shared',
      fromStatus: 'evidence_requested',
      toStatus: 'evidence_shared',
      actorUserId: principal.userId,
      actorRole: 'seller',
      afterState: { evidence_record_id: evidenceId, content_sha256: contentHash },
    });

    return {
      id: disc.id,
      status: 'shared',
      deal_no: disc.deal_no,
      evidence_record_id: evidenceId,
      reputation_entry_id: rep.entry.id,
    };
  });
}

/**
 * Staff (research role) verifies an evidence record and posts a verified reputation entry.
 */
export async function verifyEvidenceRecord(pool, principal, evidenceId, { decision = 'verified', rationale = '' } = {}) {
  requirePermission(principal, 'evidence:verify', 'Only research staff may verify deal evidence.');
  if (!['verified', 'rejected'].includes(decision)) {
    throw new ApiError(400, 'Decision must be verified or rejected.');
  }

  return withTransaction(pool, async (client) => {
    const evRes = await client.query(
      `SELECT e.id, e.deal_id, e.deal_no, e.evidence_type, e.submitted_by_user_id,
              e.verification_status, d.buyer_user_id, d.seller_user_id, d.status AS deal_status
         FROM evidence_records e
         JOIN deals d ON d.id = e.deal_id
        WHERE e.id = $1
        FOR UPDATE OF e, d`,
      [evidenceId]
    );
    const ev = evRes.rows[0];
    if (!ev) throw new ApiError(404, 'Evidence record not found.');
    if (ev.submitted_by_user_id === principal.userId || ev.seller_user_id === principal.userId) {
      throw new ApiError(403, 'Segregation of duties: submitter or seller cannot self-verify evidence.', 'SELF_VERIFICATION_FORBIDDEN');
    }
    if (ev.verification_status !== 'submitted') {
      throw new ApiError(409, 'Evidence has already been reviewed or revoked.');
    }

    await client.query(
      `UPDATE evidence_records
          SET verification_status = $1,
              verified_by_user_id = $2,
              verified_at = CASE WHEN $1 = 'verified' THEN NOW() ELSE NULL END
        WHERE id = $3`,
      [decision, principal.userId, evidenceId]
    );

    let repEntry = null;
    if (decision === 'verified') {
      await client.query(
        `UPDATE deals SET status = 'verified', updated_at = NOW() WHERE id = $1 AND status NOT IN ('cancelled','revoked','declined')`,
        [ev.deal_id]
      );
      if (ev.submitted_by_user_id) {
        const eventCode =
          ev.evidence_type === 'payment_receipt' ? 'payment_receipt_verified' : 'seller_disclosure_verified';
        const dimension =
          ev.evidence_type === 'payment_receipt' ? 'settlement_reliability' : 'disclosure_integrity';
        const counterparty =
          ev.submitted_by_user_id === ev.seller_user_id ? ev.buyer_user_id : ev.seller_user_id;
        const rep = await postReputationInTx(client, {
          subjectUserId: ev.submitted_by_user_id,
          counterpartyUserId: counterparty,
          dealId: ev.deal_id,
          dealNo: ev.deal_no,
          evidenceRecordId: ev.id,
          eventCode,
          dimension,
          scoreDelta: 15,
          issuedByUserId: principal.userId,
          actorRole: principal.staffRole || 'research',
          rationale: rationale.trim() || `Independent verification passed for ${ev.evidence_type} on ${ev.deal_no}.`,
        });
        repEntry = rep.entry;
      }
    }

    await recordAuditEvent(client, {
      dealId: ev.deal_id,
      dealNo: ev.deal_no,
      entityType: 'evidence_record',
      entityId: ev.id,
      action: `evidence_${decision}`,
      fromStatus: ev.verification_status,
      toStatus: decision,
      actorUserId: principal.userId,
      actorRole: principal.staffRole || 'research',
      reason: rationale.trim(),
    });

    return {
      ok: true,
      evidence_id: ev.id,
      deal_no: ev.deal_no,
      verification_status: decision,
      reputation_entry: repEntry,
    };
  });
}

// ---------- Unified Deal Dossier (strict server-side resource authorization) ----------

export async function getDealDossier(pool, principal, dealNo) {
  requireAuth(principal, 'Sign in to view transaction details.');
  const dealRes = await pool.query('SELECT * FROM deals WHERE deal_no = $1', [dealNo]);
  const deal = dealRes.rows[0];
  if (!deal) throw new ApiError(404, 'Deal unavailable.', 'DEAL_NOT_FOUND');

  const isParticipant =
    principal.userId === deal.buyer_user_id || principal.userId === deal.seller_user_id;
  const isStaff = hasStaffRole(principal);
  if (!isParticipant && !isStaff) {
    // Return 404 to avoid leaking deal existence to unauthorized accounts.
    throw new ApiError(404, 'Deal unavailable.', 'DEAL_NOT_FOUND');
  }

  const [demandRes, listingRes, matchRes, confRes, evRes, repRes, auditRes, artRes, jrnRes] = await Promise.all([
    deal.buyer_demand_id
      ? pool.query(
          `SELECT id, kind, sector, max_price_cents, min_mrr_cents, currency, active, created_at, withdrawn_at
             FROM buyer_demands WHERE id = $1`,
          [deal.buyer_demand_id]
        )
      : { rows: [] },
    deal.sale_listing_id
      ? pool.query(
          `SELECT id, kind, right_type, domain, name, sector, description,
                  mrr_cents, asking_cents, margin_bps, available_units, unit_price_cents,
                  currency, expires_at, seller_authorized, listing_status, active, created_at
             FROM sale_listings WHERE id = $1`,
          [deal.sale_listing_id]
        )
      : { rows: [] },
    pool.query(
      `SELECT id, match_source, agent_mandate_id, agent_hit_id,
              snapshot_asking_cents, snapshot_mrr_cents, snapshot_right_type,
              snapshot_available_units, snapshot_unit_price_cents, snapshot_expires_at,
              status,
              CASE WHEN status = 'accepted' AND ($2::boolean OR $3::boolean) THEN seller_contact_email END AS seller_contact_email,
              created_at, updated_at
         FROM deal_matches WHERE deal_id = $1`,
      [deal.id, principal.userId === deal.buyer_user_id, isStaff]
    ),
    pool.query(
      `SELECT id, party_role, actor_user_id, action, terms_digest, consent_confirmed, confirmed_at
         FROM deal_confirmations WHERE deal_id = $1 ORDER BY confirmed_at ASC`,
      [deal.id]
    ),
    pool.query(
      `SELECT id, evidence_type, submitted_by_user_id, verified_by_user_id, source_ref, source_url,
              file_type, content_sha256, amount_cents, verified_cents, verification_status,
              period_start, period_end, expires_on, submitted_at, verified_at, revoked_at,
              CASE WHEN $2::boolean OR submitted_by_user_id = $3 THEN payload_json ELSE '{}'::jsonb END AS payload_json
         FROM evidence_records WHERE deal_id = $1 ORDER BY submitted_at ASC`,
      [deal.id, isStaff, principal.userId]
    ),
    pool.query(
      `SELECT id, entry_seq, subject_user_id, counterparty_user_id, evidence_record_id,
              evidence_sha256, event_code, dimension, score_delta, weight_bps, status,
              reverses_entry_id, rationale, created_at
         FROM reputation_entries WHERE deal_id = $1 ORDER BY entry_seq ASC`,
      [deal.id]
    ),
    pool.query(
      `SELECT id, event_id, entity_type, entity_id, action, from_status, to_status,
              actor_user_id, actor_role, reason, before_digest, after_digest, created_at
         FROM audit_events WHERE deal_id = $1 ORDER BY id ASC`,
      [deal.id]
    ),
    pool.query(
      `SELECT id, artifact_type, title, visibility, author_user_id, is_encrypted, content_sha256, created_at
         FROM deal_artifacts
        WHERE deal_id = $1
          AND (
            visibility = 'participants'
            OR (visibility = 'staff_only' AND $2::boolean)
            OR (visibility = 'author_only' AND (author_user_id = $3 OR $2::boolean))
          )
        ORDER BY created_at ASC`,
      [deal.id, isStaff, principal.userId]
    ),
    pool.query(
      `SELECT id, journal_no, entry_type, currency, evidence_record_id, memo, created_at
         FROM ai_usd_journal_entries WHERE deal_id = $1 ORDER BY journal_seq ASC`,
      [deal.id]
    ),
  ]);

  return {
    deal: {
      id: deal.id,
      deal_no: deal.deal_no,
      deal_type: deal.deal_type,
      currency: deal.currency,
      status: deal.status,
      buyer_user_id: deal.buyer_user_id,
      seller_user_id: deal.seller_user_id,
      agent_mandate_id: deal.agent_mandate_id || null,
      agent_hit_id: deal.agent_hit_id || null,
      snapshot_asking_cents: deal.snapshot_asking_cents,
      snapshot_mrr_cents: deal.snapshot_mrr_cents,
      snapshot_amount_cents: deal.snapshot_amount_cents,
      snapshot_right_type: deal.snapshot_right_type || null,
      snapshot_available_units: deal.snapshot_available_units != null ? Number(deal.snapshot_available_units) : null,
      snapshot_unit_price_cents: deal.snapshot_unit_price_cents != null ? Number(deal.snapshot_unit_price_cents) : null,
      snapshot_expires_at: deal.snapshot_expires_at ? new Date(deal.snapshot_expires_at).toISOString() : null,
      buyer_confirmed_at: deal.buyer_confirmed_at,
      seller_confirmed_at: deal.seller_confirmed_at,
      created_at: deal.created_at,
      updated_at: deal.updated_at,
      closed_at: deal.closed_at,
    },
    buyer_demand: demandRes.rows[0] || null,
    sale_listing: listingRes.rows[0] || null,
    match: matchRes.rows[0] || null,
    confirmations: confRes.rows,
    evidence: evRes.rows,
    artifacts: artRes.rows,
    ai_usd_journals: jrnRes.rows,
    reputation: repRes.rows,
    audit_history: auditRes.rows,
  };
}
