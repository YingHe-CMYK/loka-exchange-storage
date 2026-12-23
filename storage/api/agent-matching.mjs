// Agent Automatic Matching Engine, Verifiable Consecutive Operating Cash Flow,
// Company Verification Corroboration, Listing Expiry Sweeper, and Qualified-Hit
// Promotion to Unified Bilateral Deals (DEAL-...).
//
// Core invariants:
// 1. Directory/company verification records NEVER act as sellers. Only real,
//    active, non-demo, unexpired, account-backed sale_listings may match.
// 2. Whole-business ('business') and fractional unit ('unit') offers NEVER cross.
// 3. Operating cash flow requirements MUST be proven by consecutive, closed,
//    independently VERIFIED monthly net cash flow records (exact BigInt math).
//    MRR, margin, or unverified self-reports NEVER satisfy cash flow rules.
//    Missing or unverified data marks the match as 'pending_verification', never
//    'qualified'.
// 4. Only USD is accepted; AI USD and non-USD currencies are rejected.

import { withTransaction } from '../postgres/client.mjs';
import { recordAuditEvent } from './audit.mjs';
import {
  getOwnedLegacyKeys,
  hasStaffRole,
  requireAuth,
  requirePermission,
} from './auth.mjs';
import {
  computeListingTermsSnapshot,
  recordListingStatusHistory,
} from './deals.mjs';
import {
  ApiError,
  assertUsdOnly,
  centsToDollars,
  dollarsToCents,
  generateDealNo,
  newId,
  sha256Hex,
  termsDigest,
} from './errors.mjs';

const AI4LIFE_PATTERNS = [
  /\bmolecular design\b/i,
  /\bmedicinal chemistry\b/i,
  /\bdrug discovery\b/i,
  /\bdrug development\b/i,
  /\benzyme design\b/i,
  /\bprecision oncology\b/i,
  /\bregulatory and medical writing\b/i,
  /\bregulatory intelligence\b/i,
  /\bfiber photometry\b/i,
  /\b(?:life sciences?|biotech|genomics|protein design|computational biology|bioinformatics)\b/i,
];

const TOPIC_PATTERNS = new Map([
  ['AI4Life', /ai\s*(?:4|for)\s*life|生命科学|生物科技|药物发现|biotech|drug discovery/i],
  ['Healthcare', /\b(?:healthcare|medical|clinical|patient|dental)\b|医疗|诊所|牙科/i],
  ['SaaS', /\bsaas\b/i],
  ['Fintech', /\bfintech\b|金融科技/i],
  ['Ecommerce', /电商|e-?commerce/i],
  ['Education', /\beducation\b|教育/i],
  ['AI', /\bAI\b|人工智能/i],
]);

function normalizeText(v) {
  return typeof v === 'string' ? v.trim().toLowerCase() : '';
}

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

function validHttpsNoQuery(url) {
  return (
    typeof url === 'string' &&
    url.length >= 10 &&
    url.length <= 2048 &&
    url.startsWith('https://') &&
    !url.includes('?') &&
    !url.includes('#') &&
    /^https:\/\/[^/\s?#]+/i.test(url)
  );
}

function monthToIndex(ym) {
  const [y, m] = ym.split('-').map(Number);
  return y * 12 + m;
}

function currentUtcMonth(now = new Date()) {
  return new Date(now).toISOString().slice(0, 7);
}

function sectorMatches(mandate, listing, company) {
  const target = (mandate.sector || '').trim();
  if (!target) return { matched: true, basis: 'any_sector' };

  const targetLower = target.toLowerCase();
  const listingSector = (listing.sector || '').trim();
  const companySector = (company?.canonical_sector || '').trim();

  if (listingSector.toLowerCase() === targetLower || companySector.toLowerCase() === targetLower) {
    return { matched: true, basis: 'exact_sector' };
  }
  if (mandate.exact_sector) {
    return { matched: false, basis: 'exact_sector_mismatch' };
  }

  const corpus = `${listingSector} ${listing.description || ''} ${companySector} ${company?.description || ''}`;
  if (targetLower === 'ai4life') {
    if (AI4LIFE_PATTERNS.some((re) => re.test(corpus))) {
      return { matched: true, basis: 'related_ai4life' };
    }
  }
  const canonicalKey = [...TOPIC_PATTERNS.keys()].find((k) => k.toLowerCase() === targetLower);
  if (canonicalKey && TOPIC_PATTERNS.get(canonicalKey).test(corpus)) {
    return { matched: true, basis: 'related_sector' };
  }
  return { matched: false, basis: 'sector_mismatch' };
}

/**
 * Pure deterministic evaluator for consecutive, verified monthly net operating
 * cash flow. Uses exact BigInt ratio arithmetic (factor in basis points:
 * 10000 = 1.00x, 30000 = 3.00x) and strictly enforces:
 * - Only completed past calendar months (< currentUtcMonth) are eligible.
 * - Freshness window: latest verified month must be within maxLagMonths (default 3)
 *   of the current UTC month (prevents ancient historical data from qualifying).
 * - Newer-month guard: if a newer closed month exists after the verified window
 *   and is rejected/revoked, disqualify; if submitted/pending, stay pending.
 */
export function evaluateOperatingCashFlow(records, mandate, now = new Date(), { maxLagMonths = 3 } = {}) {
  if (!mandate.cashflow_required) {
    return { status: 'not_required' };
  }

  const growthMonths = mandate.cashflow_months ?? (mandate.cashflow_factor_bps ? 1 : 0);
  const requiredPoints = growthMonths + 1;
  const factorBps = mandate.cashflow_factor_bps ?? 10000;
  const currentYm = currentUtcMonth(now);
  const currentIdx = monthToIndex(currentYm);

  const list = Array.isArray(records) ? records : [];
  const verifiedByIdx = new Map();
  const submittedIdxList = [];
  const invalidatedIdxList = [];

  for (const r of list) {
    if (!r || typeof r.month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(r.month)) continue;
    if (r.month >= currentYm) continue; // unclosed current or future month cannot count
    const idx = monthToIndex(r.month);
    if (r.verification_status === 'submitted') {
      submittedIdxList.push(idx);
      continue;
    }
    if (r.verification_status === 'rejected' || r.verification_status === 'revoked') {
      invalidatedIdxList.push(idx);
      continue;
    }
    if (r.verification_status !== 'verified') continue;
    if (!validHttpsNoQuery(r.source_url)) continue;
    const net = Number(r.net_cashflow_cents);
    if (!Number.isSafeInteger(net)) continue;
    verifiedByIdx.set(idx, {
      month: r.month,
      net_cashflow_cents: net,
      source_url: r.source_url,
    });
  }

  const submittedCount = submittedIdxList.length;
  if (verifiedByIdx.size < requiredPoints) {
    return {
      status: 'pending',
      reason: submittedCount > 0 ? 'cashflow_verification_pending' : 'cashflow_missing_consecutive_months',
      verified_months_count: verifiedByIdx.size,
      submitted_months_count: submittedCount,
      required_months_count: requiredPoints,
    };
  }

  const endIdx = Math.max(...verifiedByIdx.keys());

  // Newer-month guard: never ignore a rejected/revoked/submitted newer closed month
  if (invalidatedIdxList.some((idx) => idx > endIdx)) {
    return {
      status: 'failed',
      reason: 'cashflow_newer_month_invalidated',
      verified_months_count: verifiedByIdx.size,
      factor_bps: factorBps,
    };
  }
  if (submittedIdxList.some((idx) => idx > endIdx)) {
    return {
      status: 'pending',
      reason: 'cashflow_newer_month_pending',
      verified_months_count: verifiedByIdx.size,
      submitted_months_count: submittedCount,
      required_months_count: requiredPoints,
    };
  }

  // Freshness guard: latest verified closed month must be recent (within maxLagMonths of current UTC month)
  if (Number.isSafeInteger(maxLagMonths) && maxLagMonths >= 1 && currentIdx - endIdx > maxLagMonths) {
    return {
      status: 'pending',
      reason: 'cashflow_stale_months',
      verified_months_count: verifiedByIdx.size,
      submitted_months_count: submittedCount,
      required_months_count: requiredPoints,
      max_lag_months: maxLagMonths,
    };
  }

  const windowPoints = [];
  for (let idx = endIdx - growthMonths; idx <= endIdx; idx += 1) {
    const pt = verifiedByIdx.get(idx);
    if (!pt) {
      return {
        status: 'pending',
        reason: submittedCount > 0 ? 'cashflow_verification_pending' : 'cashflow_non_consecutive_months',
        verified_months_count: verifiedByIdx.size,
        submitted_months_count: submittedCount,
        required_months_count: requiredPoints,
      };
    }
    windowPoints.push(pt);
  }

  // Every month in the verified window must have positive net cash flow
  for (const pt of windowPoints) {
    if (pt.net_cashflow_cents <= 0) {
      return {
        status: 'failed',
        reason: 'cashflow_non_positive_base',
        checked_months: windowPoints.map((p) => ({ month: p.month, net_cashflow_cents: p.net_cashflow_cents })),
        factor_bps: factorBps,
      };
    }
  }

  let minRatioBps = null;
  const targetBps = BigInt(factorBps);
  const MAX_DISPLAY_RATIO_BPS = 1_000_000_000n;
  for (let i = 1; i < windowPoints.length; i += 1) {
    const prev = BigInt(windowPoints[i - 1].net_cashflow_cents);
    const curr = BigInt(windowPoints[i].net_cashflow_cents);
    const ratioBig = (curr * 10000n) / prev;
    const ratioBps = Number(ratioBig > MAX_DISPLAY_RATIO_BPS ? MAX_DISPLAY_RATIO_BPS : ratioBig);
    if (minRatioBps === null || ratioBps < minRatioBps) minRatioBps = ratioBps;
    if (curr * 10000n < prev * targetBps) {
      return {
        status: 'failed',
        reason: 'cashflow_growth_below_target',
        checked_months: windowPoints.map((p) => ({ month: p.month, net_cashflow_cents: p.net_cashflow_cents })),
        factor_bps: factorBps,
        min_ratio_bps: minRatioBps,
      };
    }
  }

  return {
    status: 'verified',
    verified_months_count: verifiedByIdx.size,
    checked_months: windowPoints.map((p) => ({
      month: p.month,
      net_cashflow_cents: p.net_cashflow_cents,
      source_url: p.source_url,
    })),
    factor_bps: factorBps,
    min_ratio_bps: minRatioBps,
  };
}

/**
 * Pure deterministic matching function between one active listing and one active buyer mandate.
 *
 * Returns:
 * - { outcome: 'disqualified', reason, checks }
 * - { outcome: 'pending_verification', pending_reasons, checks, cashflow_summary, school_preferred_matched }
 * - { outcome: 'qualified', pending_reasons: [], checks, cashflow_summary, school_preferred_matched }
 */
export function evaluateListingAgainstMandate(listing, company, cashflowRecords, mandate, now = new Date()) {
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  const checks = {};
  const pendingReasons = [];

  // 1. Listing authenticity, status, non-demo, USD-only, non-self
  if (
    !listing ||
    !listing.active ||
    listing.listing_status !== 'active' ||
    listing.is_demo ||
    /^(demo|sample|test)-/i.test(String(listing.id || '')) ||
    listing.currency !== 'USD' ||
    !listing.seller_user_id ||
    listing.seller_user_id === mandate.buyer_user_id
  ) {
    return { outcome: 'disqualified', reason: 'listing_ineligible', checks };
  }

  // 2. Expiry hard check
  if (listing.expires_at) {
    const expMs = new Date(listing.expires_at).getTime();
    if (!Number.isFinite(expMs) || expMs <= nowMs) {
      return { outcome: 'disqualified', reason: 'listing_expired', checks };
    }
    checks.expiry = { status: 'met', expires_at: new Date(expMs).toISOString() };
  } else if (listing.kind === 'unit') {
    return { outcome: 'disqualified', reason: 'unit_listing_missing_expiry', checks };
  }

  // 3. Kind & right_type hard isolation (business vs unit never cross)
  if (listing.kind !== mandate.kind) {
    return { outcome: 'disqualified', reason: 'kind_mismatch', checks };
  }
  const allowedRights = Array.isArray(mandate.right_types) ? mandate.right_types : [];
  if (allowedRights.length > 0 && !allowedRights.includes(listing.right_type)) {
    return { outcome: 'disqualified', reason: 'right_type_mismatch', checks };
  }
  checks.right_type = { status: 'met', kind: listing.kind, right_type: listing.right_type };

  // 4. Price & unit terms hard checks
  if (mandate.kind === 'unit') {
    if (
      listing.seller_authorized !== true ||
      !Number.isSafeInteger(Number(listing.available_units)) ||
      Number(listing.available_units) <= 0 ||
      !Number.isSafeInteger(Number(listing.unit_price_cents)) ||
      Number(listing.unit_price_cents) <= 0
    ) {
      return { outcome: 'disqualified', reason: 'invalid_unit_terms', checks };
    }
    if (mandate.max_unit_price_cents != null && Number(listing.unit_price_cents) > Number(mandate.max_unit_price_cents)) {
      return { outcome: 'disqualified', reason: 'unit_price_exceeds_limit', checks };
    }
    if (mandate.min_available_units != null && Number(listing.available_units) < Number(mandate.min_available_units)) {
      return { outcome: 'disqualified', reason: 'insufficient_available_units', checks };
    }
    checks.price = {
      status: 'met',
      unit_price_cents: Number(listing.unit_price_cents),
      available_units: Number(listing.available_units),
      currency: 'USD',
    };
  } else {
    if (!Number.isFinite(Number(listing.asking_cents)) || Number(listing.asking_cents) <= 0) {
      return { outcome: 'disqualified', reason: 'invalid_asking_price', checks };
    }
    if (mandate.max_price_cents != null && Number(listing.asking_cents) > Number(mandate.max_price_cents)) {
      return { outcome: 'disqualified', reason: 'asking_exceeds_budget', checks };
    }
    checks.price = {
      status: 'met',
      asking_cents: Number(listing.asking_cents),
      currency: 'USD',
    };
  }

  // 5. Minimum MRR hard check
  if (mandate.min_mrr_cents != null) {
    if (!Number.isFinite(Number(listing.mrr_cents)) || Number(listing.mrr_cents) < Number(mandate.min_mrr_cents)) {
      return { outcome: 'disqualified', reason: 'mrr_below_minimum', checks };
    }
    checks.mrr = { status: 'met', mrr_cents: Number(listing.mrr_cents) };
  }

  // 6. Specific company domain hard check
  if (mandate.domain && normalizeText(listing.domain) !== normalizeText(mandate.domain)) {
    return { outcome: 'disqualified', reason: 'domain_mismatch', checks };
  }

  // 7. Sector / industry hard check
  const sec = sectorMatches(mandate, listing, company);
  if (!sec.matched) {
    return { outcome: 'disqualified', reason: sec.basis, checks };
  }
  checks.sector = { status: 'met', basis: sec.basis, sector: listing.sector };

  // 8. Verified jurisdiction (region) check
  const verifiedCompany = company && company.verification_status === 'verified' ? company : null;
  if (mandate.region) {
    if (verifiedCompany?.jurisdiction) {
      if (normalizeText(verifiedCompany.jurisdiction) !== normalizeText(mandate.region)) {
        return { outcome: 'disqualified', reason: 'region_mismatch', checks };
      }
      checks.region = {
        status: 'met',
        jurisdiction: verifiedCompany.jurisdiction,
        source_url: verifiedCompany.jurisdiction_source_url || null,
      };
    } else {
      checks.region = { status: 'pending_verification', requested: mandate.region };
      pendingReasons.push('region_unverified');
    }
  }

  // 9. Verified founder school check (preferred vs required)
  let schoolPreferredMatched = false;
  if (mandate.school) {
    if (verifiedCompany?.founder_school) {
      const sameSchool = normalizeText(verifiedCompany.founder_school) === normalizeText(mandate.school);
      if (sameSchool) {
        schoolPreferredMatched = true;
        checks.school = {
          status: 'met',
          school: verifiedCompany.founder_school,
          required: Boolean(mandate.require_school),
          source_url: verifiedCompany.school_source_url || null,
        };
      } else if (mandate.require_school) {
        return { outcome: 'disqualified', reason: 'school_mismatch', checks };
      } else {
        checks.school = { status: 'unmatched_preference', requested: mandate.school, actual: verifiedCompany.founder_school };
      }
    } else if (mandate.require_school) {
      checks.school = { status: 'pending_verification', requested: mandate.school, required: true };
      pendingReasons.push('school_unverified');
    } else {
      checks.school = { status: 'unverified_preference', requested: mandate.school, required: false };
    }
  }

  // 10. Consecutive verified operating cash flow check
  const cf = evaluateOperatingCashFlow(cashflowRecords, mandate, now);
  if (cf.status === 'failed') {
    return { outcome: 'disqualified', reason: cf.reason, checks: { ...checks, cashflow: cf } };
  }
  if (cf.status === 'pending') {
    checks.cashflow = { ...cf, status: 'pending_verification' };
    pendingReasons.push(cf.reason);
  } else if (cf.status === 'verified') {
    checks.cashflow = { ...cf, status: 'met' };
  }

  if (pendingReasons.length > 0) {
    return {
      outcome: 'pending_verification',
      pending_reasons: pendingReasons,
      checks,
      cashflow_summary: cf,
      school_preferred_matched: schoolPreferredMatched,
    };
  }

  return {
    outcome: 'qualified',
    pending_reasons: [],
    checks,
    cashflow_summary: cf,
    school_preferred_matched: schoolPreferredMatched,
  };
}

// ---------------------------------------------------------------------------
// Shared Invalidation Helper for Verification / Cashflow / Company Changes
// ---------------------------------------------------------------------------

export async function invalidateOpenAgentDealsForListing(
  client,
  listingId,
  { reason, action = 'auto_cancel_verification_changed', actorUserId = null, actorRole = 'system' }
) {
  await client.query(
    `UPDATE agent_match_hits
        SET match_status = 'stale', updated_at = NOW()
      WHERE listing_id = $1
        AND match_status IN ('qualified', 'pending_verification', 'promoted')`,
    [listingId]
  );

  const cancelledMatches = await client.query(
    `UPDATE deal_matches
        SET status = 'cancelled', seller_contact_email = NULL, updated_at = NOW()
      WHERE sale_listing_id = $1
        AND agent_mandate_id IS NOT NULL
        AND status IN ('requested', 'accepted')
      RETURNING id, deal_id, deal_no`,
    [listingId]
  );

  for (const rec of cancelledMatches.rows) {
    await client.query(
      `UPDATE deals
          SET status = 'cancelled', closed_at = COALESCE(closed_at, NOW()), updated_at = NOW()
        WHERE id = $1 AND status NOT IN ('declined', 'cancelled', 'revoked', 'settled')`,
      [rec.deal_id]
    );
    await client.query(
      `UPDATE seller_disclosures
          SET status = 'revoked', statement_json = NULL, ended_at = NOW()
        WHERE match_id = $1 AND status IN ('requested', 'shared')`,
      [rec.id]
    );
    await client.query(
      `UPDATE evidence_records
          SET verification_status = 'revoked', revoked_at = COALESCE(revoked_at, NOW())
        WHERE deal_id = $1
          AND evidence_type = 'seller_payout_statement'
          AND verification_status IN ('submitted', 'verified')`,
      [rec.deal_id]
    );
    await recordAuditEvent(client, {
      dealId: rec.deal_id,
      dealNo: rec.deal_no,
      entityType: 'deal_match',
      entityId: rec.id,
      action,
      fromStatus: 'open',
      toStatus: 'cancelled',
      actorUserId,
      actorRole,
      reason,
      metadata: { listing_id: listingId },
    });
  }

  return cancelledMatches.rowCount;
}

// ---------------------------------------------------------------------------
// Operating Cash Flow Submission & Independent Staff Verification
// ---------------------------------------------------------------------------

export async function submitListingCashflow(pool, principal, listingId, data) {
  requirePermission(principal, 'cashflow:submit_own', 'Sign in as the listing seller to submit cash flow records.');
  if (!data || typeof data !== 'object' || !Array.isArray(data.months) || data.months.length === 0 || data.months.length > 24) {
    throw new ApiError(400, 'Provide 1 to 24 closed calendar months of USD net operating cash flow.', 'INVALID_CASHFLOW_PAYLOAD');
  }

  const currentYm = currentUtcMonth();
  const seenMonths = new Set();
  const normalizedRows = [];

  for (const row of data.months) {
    if (!row || typeof row !== 'object') {
      throw new ApiError(400, 'Invalid cash flow row.', 'INVALID_CASHFLOW_ROW');
    }
    assertUsdOnly(row.currency);
    const month = String(row.month || '').trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month >= currentYm) {
      throw new ApiError(
        400,
        `Month "${month}" must be a completed past calendar month (YYYY-MM before ${currentYm}).`,
        'INVALID_CASHFLOW_MONTH'
      );
    }
    if (seenMonths.has(month)) {
      throw new ApiError(400, `Duplicate cash flow month "${month}".`, 'DUPLICATE_CASHFLOW_MONTH');
    }
    seenMonths.add(month);

    let netCents;
    if (Object.hasOwn(row, 'net_cashflow_cents') || Object.hasOwn(row, 'netCents')) {
      const raw = Object.hasOwn(row, 'net_cashflow_cents') ? row.net_cashflow_cents : row.netCents;
      if (!Number.isSafeInteger(raw) || Math.abs(raw) > 1e14) {
        throw new ApiError(400, 'net_cashflow_cents must be a whole integer in USD cents.', 'INVALID_CASHFLOW_AMOUNT');
      }
      netCents = raw;
    } else if (typeof row.net_cashflow === 'number' && Number.isFinite(row.net_cashflow)) {
      const rounded = Math.round(row.net_cashflow * 100);
      if (Math.abs(rounded / 100 - row.net_cashflow) > 1e-9 || Math.abs(rounded) > 1e14) {
        throw new ApiError(400, 'net_cashflow must be a valid USD amount with at most 2 decimal places.', 'INVALID_CASHFLOW_AMOUNT');
      }
      netCents = rounded;
    } else {
      throw new ApiError(400, 'Provide net_cashflow_cents (or net_cashflow in USD).', 'MISSING_CASHFLOW_AMOUNT');
    }

    const sourceUrl = String(row.source_url || row.source || '').trim();
    if (!validHttpsNoQuery(sourceUrl)) {
      throw new ApiError(
        400,
        'Each month requires a canonical HTTPS source_url without query or fragment.',
        'INVALID_SOURCE_URL'
      );
    }

    const contentHash = sha256Hex({ listing_id: listingId, month, net_cashflow_cents: netCents, source_url: sourceUrl, currency: 'USD' });
    normalizedRows.push({ month, netCents, sourceUrl, contentHash });
  }

  return withTransaction(pool, async (client) => {
    const ownedKeys = await getOwnedLegacyKeys(client, principal.userId);
    const lstRes = await client.query(
      `SELECT id, seller_user_id, legacy_owner_key
         FROM sale_listings
        WHERE id = $1 AND (seller_user_id = $2 OR legacy_owner_key = ANY($3::text[]))
        FOR UPDATE`,
      [listingId, principal.userId, ownedKeys]
    );
    if (lstRes.rowCount === 0) {
      throw new ApiError(404, 'Listing unavailable.', 'LISTING_NOT_FOUND');
    }

    const saved = [];
    for (const r of normalizedRows) {
      const recId = newId('cf');
      const res = await client.query(
        `INSERT INTO listing_cashflow_records (
           id, listing_id, month, net_cashflow_cents, currency, source_url,
           content_sha256, submitted_by_user_id, verification_status
         ) VALUES ($1,$2,$3,$4,'USD',$5,$6,$7,'submitted')
         ON CONFLICT (listing_id, month) DO UPDATE SET
           net_cashflow_cents = EXCLUDED.net_cashflow_cents,
           source_url = EXCLUDED.source_url,
           content_sha256 = EXCLUDED.content_sha256,
           submitted_by_user_id = EXCLUDED.submitted_by_user_id,
           verification_status = 'submitted',
           verified_by_user_id = NULL,
           verified_at = NULL,
           revoked_at = NULL,
           rationale = '',
           updated_at = NOW()
         RETURNING id, listing_id, month, net_cashflow_cents, currency, source_url,
                   content_sha256, verification_status, created_at, updated_at`,
        [recId, listingId, r.month, r.netCents, r.sourceUrl, r.contentHash, principal.userId]
      );
      saved.push(res.rows[0]);
    }

    // Re-submitting cash flow invalidates prior qualified hits AND cancels open
    // Agent-matched deals until the updated cash flow records are re-verified.
    await invalidateOpenAgentDealsForListing(client, listingId, {
      action: 'auto_cancel_cashflow_resubmitted',
      reason: 'Seller resubmitted operating cash flow records; prior verification invalidated.',
      actorUserId: principal.userId,
      actorRole: 'seller',
    });

    await recordAuditEvent(client, {
      entityType: 'listing_cashflow',
      entityId: listingId,
      action: 'cashflow_submitted',
      toStatus: 'submitted',
      actorUserId: principal.userId,
      actorRole: 'seller',
      metadata: { months: saved.map((s) => s.month), count: saved.length },
    });

    return { listing_id: listingId, records: saved };
  });
}

export async function verifyListingCashflow(pool, principal, recordId, { decision = 'verified', rationale = '' } = {}) {
  requirePermission(principal, 'cashflow:verify', 'Only research staff may verify operating cash flow records.');
  if (!['verified', 'rejected', 'revoked'].includes(decision)) {
    throw new ApiError(400, 'Decision must be verified, rejected, or revoked.', 'INVALID_DECISION');
  }

  return withTransaction(pool, async (client) => {
    const existingRes = await client.query(
      `SELECT c.id, c.listing_id, c.month, c.net_cashflow_cents, c.verification_status,
              c.submitted_by_user_id, s.seller_user_id
         FROM listing_cashflow_records c
         JOIN sale_listings s ON s.id = c.listing_id
        WHERE c.id = $1
        FOR UPDATE OF c`,
      [recordId]
    );
    const rec = existingRes.rows[0];
    if (!rec) throw new ApiError(404, 'Cash flow record not found.', 'CASHFLOW_NOT_FOUND');

    // Four-eyes segregation of duties: submitter or listing seller may never self-verify.
    if (rec.submitted_by_user_id === principal.userId || rec.seller_user_id === principal.userId) {
      throw new ApiError(
        403,
        'Segregation of duties: submitter or listing seller cannot verify their own operating cash flow.',
        'SELF_VERIFICATION_FORBIDDEN'
      );
    }

    const updated = await client.query(
      `UPDATE listing_cashflow_records
          SET verification_status = $1,
              verified_by_user_id = CASE WHEN $1 = 'verified' THEN $2 ELSE verified_by_user_id END,
              verified_at = CASE WHEN $1 = 'verified' THEN NOW() ELSE verified_at END,
              revoked_at = CASE WHEN $1 = 'revoked' THEN NOW() ELSE NULL END,
              rationale = $3,
              updated_at = NOW()
        WHERE id = $4
        RETURNING id, listing_id, month, net_cashflow_cents, currency, source_url,
                  verification_status, verified_by_user_id, verified_at, revoked_at, rationale`,
      [decision, principal.userId, String(rationale || '').trim().slice(0, 600), recordId]
    );

    if (decision === 'revoked' || decision === 'rejected') {
      await invalidateOpenAgentDealsForListing(client, rec.listing_id, {
        action: `auto_cancel_cashflow_${decision}`,
        reason: `Operating cash flow month ${rec.month} was ${decision}; prior matching and open confirmations invalidated.`,
        actorUserId: principal.userId,
        actorRole: principal.staffRole || 'research',
      });
    }

    await recordAuditEvent(client, {
      entityType: 'listing_cashflow',
      entityId: recordId,
      action: `cashflow_${decision}`,
      fromStatus: rec.verification_status,
      toStatus: decision,
      actorUserId: principal.userId,
      actorRole: principal.staffRole || 'research',
      reason: String(rationale || '').trim(),
      metadata: { listing_id: rec.listing_id, month: rec.month },
    });

    return { record: updated.rows[0] };
  });
}

export async function listListingCashflow(pool, principal, listingId) {
  const isStaff = hasStaffRole(principal);
  const ownedKeys = principal ? await getOwnedLegacyKeys(pool, principal.userId) : [];
  const lstRes = await pool.query(
    `SELECT id, seller_user_id, legacy_owner_key, active, listing_status, is_demo, currency, expires_at
       FROM sale_listings
      WHERE id = $1`,
    [listingId]
  );
  const lst = lstRes.rows[0];
  if (!lst) throw new ApiError(404, 'Listing unavailable.', 'LISTING_NOT_FOUND');
  const isOwner = Boolean(
    principal && (lst.seller_user_id === principal.userId || ownedKeys.includes(lst.legacy_owner_key))
  );
  const publiclyVisible =
    lst.active &&
    lst.listing_status === 'active' &&
    lst.currency === 'USD' &&
    !lst.is_demo &&
    !/^(demo|sample|test)-/i.test(lst.id) &&
    (!lst.expires_at || new Date(lst.expires_at).getTime() > Date.now());
  if (!publiclyVisible && !isOwner && !isStaff) {
    throw new ApiError(404, 'Listing unavailable.', 'LISTING_NOT_FOUND');
  }

  const { rows } = await pool.query(
    `SELECT id, listing_id, month, net_cashflow_cents, currency, source_url,
            content_sha256, verification_status, verified_at, revoked_at, created_at
       FROM listing_cashflow_records
      WHERE listing_id = $1
      ORDER BY month ASC`,
    [listingId]
  );

  // Strict data access control: non-owners/non-staff only see verified records
  // plus aggregate count of unverified submissions (never raw unverified source URLs).
  if (isOwner || isStaff) {
    return { listing_id: listingId, records: rows };
  }
  const verified = rows.filter((r) => r.verification_status === 'verified');
  const pendingCount = rows.filter((r) => r.verification_status === 'submitted').length;
  return {
    listing_id: listingId,
    records: verified,
    pending_verification_months: pendingCount,
  };
}

// ---------------------------------------------------------------------------
// Verified Company Profiles (Corroboration Only — Never Sellers)
// ---------------------------------------------------------------------------

export async function upsertCompanyVerification(pool, principal, data) {
  requirePermission(principal, 'company_verification:manage', 'Only research or admin staff may manage company verifications.');
  const domain = normalizeDomain(data?.domain);
  if (!domain) throw new ApiError(400, 'A valid lowercase domain is required.', 'INVALID_DOMAIN');
  const companyName = String(data?.company_name || '').trim();
  if (!companyName || companyName.length > 180) {
    throw new ApiError(400, 'company_name is required (max 180 chars).', 'INVALID_COMPANY_NAME');
  }
  const jurisdiction = data?.jurisdiction ? String(data.jurisdiction).trim() : null;
  const jurisdictionSourceUrl = data?.jurisdiction_source_url ? String(data.jurisdiction_source_url).trim() : null;
  if (jurisdictionSourceUrl && !validHttpsNoQuery(jurisdictionSourceUrl)) {
    throw new ApiError(400, 'jurisdiction_source_url must be canonical HTTPS without query/fragment.', 'INVALID_SOURCE_URL');
  }
  const founderSchool = data?.founder_school ? String(data.founder_school).trim() : null;
  const schoolSourceUrl = data?.school_source_url ? String(data.school_source_url).trim() : null;
  if (schoolSourceUrl && !validHttpsNoQuery(schoolSourceUrl)) {
    throw new ApiError(400, 'school_source_url must be canonical HTTPS without query/fragment.', 'INVALID_SOURCE_URL');
  }
  const founderNames = Array.isArray(data?.founder_names)
    ? data.founder_names.map((n) => String(n || '').trim()).filter(Boolean).slice(0, 20)
    : [];
  const verificationStatus = data?.verification_status || 'verified';
  if (!['submitted', 'verified', 'revoked'].includes(verificationStatus)) {
    throw new ApiError(400, 'Invalid verification_status.', 'INVALID_STATUS');
  }

  return withTransaction(pool, async (client) => {
    const res = await client.query(
      `INSERT INTO company_verifications (
         domain, company_name, canonical_sector, description,
         jurisdiction, jurisdiction_source_url, founder_names,
         founder_school, school_source_url, verification_status, verified_by_user_id
       ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11)
       ON CONFLICT (domain) DO UPDATE SET
         company_name = EXCLUDED.company_name,
         canonical_sector = EXCLUDED.canonical_sector,
         description = EXCLUDED.description,
         jurisdiction = EXCLUDED.jurisdiction,
         jurisdiction_source_url = EXCLUDED.jurisdiction_source_url,
         founder_names = EXCLUDED.founder_names,
         founder_school = EXCLUDED.founder_school,
         school_source_url = EXCLUDED.school_source_url,
         verification_status = EXCLUDED.verification_status,
         verified_by_user_id = EXCLUDED.verified_by_user_id,
         updated_at = NOW()
       RETURNING *`,
      [
        domain,
        companyName,
        String(data?.canonical_sector || '').trim().slice(0, 150),
        String(data?.description || '').trim().slice(0, 1000),
        jurisdiction,
        jurisdictionSourceUrl,
        JSON.stringify(founderNames),
        founderSchool,
        schoolSourceUrl,
        verificationStatus,
        principal.userId,
      ]
    );

    // If company verification is updated or revoked, invalidate hits & open deals on linked listings.
    const linked = await client.query(
      `SELECT id FROM sale_listings WHERE domain = $1`,
      [domain]
    );
    for (const row of linked.rows) {
      await invalidateOpenAgentDealsForListing(client, row.id, {
        action: 'auto_cancel_company_verification_changed',
        reason: `Verified company profile for ${domain} changed (status=${verificationStatus}); re-evaluation required.`,
        actorUserId: principal.userId,
        actorRole: principal.staffRole || 'admin',
      });
    }

    await recordAuditEvent(client, {
      entityType: 'company_verification',
      entityId: domain,
      action: 'company_verification_upserted',
      toStatus: verificationStatus,
      actorUserId: principal.userId,
      actorRole: principal.staffRole || 'admin',
      metadata: { domain, jurisdiction, founder_school: founderSchool, affected_listings: linked.rowCount },
    });

    return { verification: res.rows[0], affected_listing_ids: linked.rows.map((r) => r.id) };
  });
}

// ---------------------------------------------------------------------------
// Buyer Agent Auto-Matching Mandates
// ---------------------------------------------------------------------------

function formatMandate(row) {
  return {
    id: row.id,
    title: row.title,
    raw_query: row.raw_query,
    kind: row.kind,
    right_types: row.right_types || [],
    sector: row.sector,
    exact_sector: Boolean(row.exact_sector),
    domain: row.domain || null,
    region: row.region,
    school: row.school,
    require_school: Boolean(row.require_school),
    currency: row.currency,
    max_price: row.max_price_cents != null ? centsToDollars(row.max_price_cents) : null,
    max_price_cents: row.max_price_cents != null ? Number(row.max_price_cents) : null,
    max_unit_price: row.max_unit_price_cents != null ? centsToDollars(row.max_unit_price_cents) : null,
    max_unit_price_cents: row.max_unit_price_cents != null ? Number(row.max_unit_price_cents) : null,
    min_available_units: row.min_available_units != null ? Number(row.min_available_units) : null,
    min_mrr: row.min_mrr_cents != null ? centsToDollars(row.min_mrr_cents) : null,
    min_mrr_cents: row.min_mrr_cents != null ? Number(row.min_mrr_cents) : null,
    cashflow_required: Boolean(row.cashflow_required),
    cashflow_months: row.cashflow_months != null ? Number(row.cashflow_months) : null,
    cashflow_factor: row.cashflow_factor_bps != null ? Number((row.cashflow_factor_bps / 10000).toFixed(4)) : null,
    cashflow_factor_bps: row.cashflow_factor_bps != null ? Number(row.cashflow_factor_bps) : null,
    max_founder_age: row.max_founder_age != null ? Number(row.max_founder_age) : null,
    min_founder_age: row.min_founder_age != null ? Number(row.min_founder_age) : null,
    desired_units: row.desired_units != null ? Number(row.desired_units) : null,
    allow_sandbox_demo: Boolean(row.allow_sandbox_demo),
    notify_on_qualified: Boolean(row.notify_on_qualified),
    notify_on_pending: Boolean(row.notify_on_pending),
    status: row.status,
    last_evaluated_at: row.last_evaluated_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    closed_at: row.closed_at,
  };
}

export async function createMatchMandate(pool, principal, data) {
  requirePermission(principal, 'matching:manage_own', 'Sign in as a buyer to create an automatic matching mandate.');
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new ApiError(400, 'Invalid matching mandate.', 'INVALID_MANDATE');
  }
  assertUsdOnly(data.currency);

  const kind = String(data.kind || '').trim().toLowerCase();
  if (!['business', 'unit'].includes(kind)) {
    throw new ApiError(400, 'Mandate kind must be business or unit.', 'INVALID_MANDATE_KIND');
  }

  let rightTypes = [];
  if (kind === 'unit') {
    const rawRights = Array.isArray(data.right_types)
      ? data.right_types
      : data.right_type
        ? [data.right_type]
        : ['cashflow_unit', 'revenue_share_unit'];
    rightTypes = [...new Set(rawRights.map((r) => String(r || '').trim()))];
    if (!rightTypes.length || rightTypes.some((r) => !['cashflow_unit', 'revenue_share_unit'].includes(r))) {
      throw new ApiError(400, 'Unit mandate right_types must be cashflow_unit and/or revenue_share_unit.', 'INVALID_RIGHT_TYPES');
    }
    if (data.max_price != null || data.max_price_cents != null) {
      throw new ApiError(400, 'Unit mandates use max_unit_price, not whole-business max_price.', 'MIXED_MANDATE_TERMS');
    }
  } else {
    rightTypes = ['whole_business'];
    if (data.max_unit_price != null || data.max_unit_price_cents != null || data.min_available_units != null) {
      throw new ApiError(400, 'Whole-business mandates cannot set per-unit price or unit quantity filters.', 'MIXED_MANDATE_TERMS');
    }
  }

  const domain = normalizeDomain(data.domain);
  if (domain === undefined) {
    throw new ApiError(400, 'Invalid domain format.', 'INVALID_DOMAIN');
  }

  let maxPriceCents = null;
  if (data.max_price_cents != null) {
    if (!Number.isSafeInteger(data.max_price_cents) || data.max_price_cents <= 0) {
      throw new ApiError(400, 'max_price_cents must be a positive integer.', 'INVALID_MAX_PRICE');
    }
    maxPriceCents = data.max_price_cents;
  } else if (data.max_price != null) {
    maxPriceCents = dollarsToCents(data.max_price, { allowZero: false });
    if (maxPriceCents === null) throw new ApiError(400, 'max_price must be a positive USD amount.', 'INVALID_MAX_PRICE');
  }

  let maxUnitPriceCents = null;
  if (data.max_unit_price_cents != null) {
    if (!Number.isSafeInteger(data.max_unit_price_cents) || data.max_unit_price_cents <= 0) {
      throw new ApiError(400, 'max_unit_price_cents must be a positive integer.', 'INVALID_UNIT_PRICE');
    }
    maxUnitPriceCents = data.max_unit_price_cents;
  } else if (data.max_unit_price != null) {
    maxUnitPriceCents = dollarsToCents(data.max_unit_price, { allowZero: false });
    if (maxUnitPriceCents === null) {
      throw new ApiError(400, 'max_unit_price must be a positive USD amount.', 'INVALID_UNIT_PRICE');
    }
  }

  let minAvailableUnits = null;
  if (data.min_available_units != null) {
    if (!Number.isSafeInteger(data.min_available_units) || data.min_available_units <= 0) {
      throw new ApiError(400, 'min_available_units must be a positive integer.', 'INVALID_MIN_UNITS');
    }
    minAvailableUnits = data.min_available_units;
  }

  let minMrrCents = null;
  if (data.min_mrr_cents != null) {
    if (!Number.isSafeInteger(data.min_mrr_cents) || data.min_mrr_cents < 0) {
      throw new ApiError(400, 'min_mrr_cents must be a non-negative integer.', 'INVALID_MIN_MRR');
    }
    minMrrCents = data.min_mrr_cents;
  } else if (data.min_mrr != null) {
    minMrrCents = dollarsToCents(data.min_mrr, { allowZero: true });
    if (minMrrCents === null) throw new ApiError(400, 'min_mrr must be a non-negative USD amount.', 'INVALID_MIN_MRR');
  }

  const sector = String(data.sector || '').trim().slice(0, 150);
  const region = String(data.region || '').trim().slice(0, 120);
  const school = String(data.school || '').trim().slice(0, 120);
  const requireSchool = data.require_school === true;
  if (requireSchool && !school) {
    throw new ApiError(400, 'require_school requires a non-empty school filter.', 'INVALID_SCHOOL_FILTER');
  }

  const cashflowRequired = Boolean(data.cashflow_required || data.cashflow_months != null || data.cashflow_factor != null || data.cashflow_factor_bps != null);
  let cashflowMonths = null;
  let cashflowFactorBps = null;
  if (cashflowRequired) {
    if (data.cashflow_months != null) {
      if (!Number.isSafeInteger(data.cashflow_months) || data.cashflow_months < 1 || data.cashflow_months > 24) {
        throw new ApiError(400, 'cashflow_months must be an integer between 1 and 24.', 'INVALID_CASHFLOW_MONTHS');
      }
      cashflowMonths = data.cashflow_months;
    }
    if (data.cashflow_factor_bps != null) {
      if (!Number.isSafeInteger(data.cashflow_factor_bps) || data.cashflow_factor_bps < 100 || data.cashflow_factor_bps > 10_000_000) {
        throw new ApiError(400, 'cashflow_factor_bps must be an integer between 100 and 10000000.', 'INVALID_CASHFLOW_FACTOR');
      }
      cashflowFactorBps = data.cashflow_factor_bps;
    } else if (data.cashflow_factor != null) {
      const f = Number(data.cashflow_factor);
      if (!Number.isFinite(f) || f < 0.01 || f > 1000) {
        throw new ApiError(400, 'cashflow_factor must be a positive number between 0.01 and 1000.', 'INVALID_CASHFLOW_FACTOR');
      }
      cashflowFactorBps = Math.round(f * 10000);
    }
  }

  const title = String(data.title || '').trim().slice(0, 200);
  const rawQuery = String(data.raw_query || '').trim().slice(0, 1200);
  const notifyOnQualified = data.notify_on_qualified !== false;
  const notifyOnPending = data.notify_on_pending === true;
  const maxFounderAge =
    Number.isSafeInteger(data.max_founder_age) && data.max_founder_age >= 18 && data.max_founder_age <= 99
      ? data.max_founder_age
      : null;
  const minFounderAge =
    Number.isSafeInteger(data.min_founder_age) && data.min_founder_age >= 16 && data.min_founder_age <= 99
      ? data.min_founder_age
      : null;
  const desiredUnits =
    Number.isSafeInteger(data.desired_units) && data.desired_units > 0 && data.desired_units <= 1_000_000_000
      ? data.desired_units
      : null;
  const allowSandboxDemo = data.allow_sandbox_demo === true;

  return withTransaction(pool, async (client) => {
    const mandateId = newId('mnd');
    const inserted = await client.query(
      `INSERT INTO agent_match_mandates (
         id, buyer_user_id, title, raw_query, kind, right_types, sector, exact_sector,
         domain, region, school, require_school, currency,
         max_price_cents, max_unit_price_cents, min_available_units, min_mrr_cents,
         cashflow_required, cashflow_months, cashflow_factor_bps,
         max_founder_age, min_founder_age, desired_units, allow_sandbox_demo,
         notify_on_qualified, notify_on_pending, status
       ) VALUES (
         $1,$2,$3,$4,$5,$6::jsonb,$7,$8,
         $9,$10,$11,$12,'USD',
         $13,$14,$15,$16,
         $17,$18,$19,
         $20,$21,$22,$23,
         $24,$25,'active'
       )
       RETURNING *`,
      [
        mandateId,
        principal.userId,
        title,
        rawQuery,
        kind,
        JSON.stringify(rightTypes),
        sector,
        data.exact_sector === true,
        domain,
        region,
        school,
        requireSchool,
        maxPriceCents,
        maxUnitPriceCents,
        minAvailableUnits,
        minMrrCents,
        cashflowRequired,
        cashflowMonths,
        cashflowFactorBps,
        maxFounderAge,
        minFounderAge,
        desiredUnits,
        allowSandboxDemo,
        notifyOnQualified,
        notifyOnPending,
      ]
    );

    await recordAuditEvent(client, {
      entityType: 'agent_match_mandate',
      entityId: mandateId,
      action: 'mandate_created',
      toStatus: 'active',
      actorUserId: principal.userId,
      actorRole: 'buyer',
      afterState: {
        kind,
        right_types: rightTypes,
        sector,
        region,
        school,
        require_school: requireSchool,
        max_price_cents: maxPriceCents,
        max_unit_price_cents: maxUnitPriceCents,
        cashflow_required: cashflowRequired,
        cashflow_months: cashflowMonths,
        cashflow_factor_bps: cashflowFactorBps,
      },
    });

    return { mandate: formatMandate(inserted.rows[0]) };
  });
}

export async function listMyMatchMandates(pool, principal) {
  requirePermission(principal, 'matching:manage_own', 'Sign in to view your automatic matching mandates.');
  const { rows } = await pool.query(
    `SELECT *
       FROM agent_match_mandates
      WHERE buyer_user_id = $1
      ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END, created_at DESC`,
    [principal.userId]
  );
  return { mandates: rows.map(formatMandate) };
}

export async function updateMatchMandateStatus(pool, principal, mandateId, nextStatus) {
  requirePermission(principal, 'matching:manage_own', 'Sign in to update your matching mandate.');
  if (!['active', 'paused', 'closed'].includes(nextStatus)) {
    throw new ApiError(400, 'Status must be active, paused, or closed.', 'INVALID_STATUS');
  }
  return withTransaction(pool, async (client) => {
    const existingRes = await client.query(
      `SELECT id, status FROM agent_match_mandates WHERE id = $1 AND buyer_user_id = $2 FOR UPDATE`,
      [mandateId, principal.userId]
    );
    const rec = existingRes.rows[0];
    if (!rec) throw new ApiError(404, 'Matching mandate unavailable.', 'MANDATE_NOT_FOUND');
    if (rec.status === 'closed' && nextStatus !== 'closed') {
      throw new ApiError(409, 'Closed mandates cannot be reopened; create a new mandate.', 'MANDATE_CLOSED');
    }

    const updated = await client.query(
      `UPDATE agent_match_mandates
          SET status = $1,
              closed_at = CASE WHEN $1 = 'closed' THEN COALESCE(closed_at, NOW()) ELSE NULL END,
              updated_at = NOW()
        WHERE id = $2
        RETURNING *`,
      [nextStatus, mandateId]
    );

    if (nextStatus === 'closed') {
      await client.query(
        `UPDATE agent_match_hits
            SET match_status = 'stale', updated_at = NOW()
          WHERE mandate_id = $1 AND match_status IN ('qualified', 'pending_verification')`,
        [mandateId]
      );
    }

    await recordAuditEvent(client, {
      entityType: 'agent_match_mandate',
      entityId: mandateId,
      action: `mandate_${nextStatus}`,
      fromStatus: rec.status,
      toStatus: nextStatus,
      actorUserId: principal.userId,
      actorRole: 'buyer',
    });

    return { mandate: formatMandate(updated.rows[0]) };
  });
}

export async function listMyMatchHits(pool, principal, { mandateId = null, status = null } = {}) {
  requirePermission(principal, 'matching:manage_own', 'Sign in to view automatic match results.');
  const params = [principal.userId];
  const where = ['h.buyer_user_id = $1'];
  if (mandateId) {
    params.push(mandateId);
    where.push(`h.mandate_id = $${params.length}`);
  }
  if (status) {
    params.push(status);
    where.push(`h.match_status = $${params.length}`);
  }

  const { rows } = await pool.query(
    `SELECT h.*,
            s.name AS listing_name, s.sector AS listing_sector, s.kind AS listing_kind,
            s.right_type AS listing_right_type, s.domain AS listing_domain,
            s.asking_cents, s.mrr_cents, s.available_units, s.unit_price_cents,
            s.currency, s.expires_at, s.listing_status, s.active AS listing_active
       FROM agent_match_hits h
       JOIN sale_listings s ON s.id = h.listing_id
      WHERE ${where.join(' AND ')}
      ORDER BY CASE h.match_status WHEN 'qualified' THEN 0 WHEN 'pending_verification' THEN 1 WHEN 'promoted' THEN 2 ELSE 3 END,
               h.school_preferred_matched DESC,
               COALESCE(s.unit_price_cents, s.asking_cents) ASC,
               h.updated_at DESC`,
    params
  );

  return {
    hits: rows.map((r) => ({
      id: r.id,
      mandate_id: r.mandate_id,
      listing_id: r.listing_id,
      listing_terms_digest: r.listing_terms_digest,
      match_status: r.match_status,
      school_preferred_matched: Boolean(r.school_preferred_matched),
      checks: r.checks_json,
      pending_reasons: r.pending_reasons,
      cashflow_summary: r.cashflow_summary_json,
      promoted_deal_id: r.promoted_deal_id || null,
      promoted_deal_no: r.promoted_deal_no || null,
      listing: {
        id: r.listing_id,
        name: r.listing_name,
        sector: r.listing_sector,
        kind: r.listing_kind,
        right_type: r.listing_right_type,
        domain: r.listing_domain || null,
        asking: centsToDollars(r.asking_cents),
        mrr: centsToDollars(r.mrr_cents),
        available_units: r.available_units != null ? Number(r.available_units) : null,
        unit_price: r.unit_price_cents != null ? centsToDollars(r.unit_price_cents) : null,
        unit_price_cents: r.unit_price_cents != null ? Number(r.unit_price_cents) : null,
        currency: r.currency,
        expires_at: r.expires_at ? new Date(r.expires_at).toISOString() : null,
        listing_status: r.listing_status,
      },
      first_matched_at: r.first_matched_at,
      last_verified_at: r.last_verified_at,
    })),
  };
}

// ---------------------------------------------------------------------------
// Listing Expiry Sweeper
// ---------------------------------------------------------------------------

export async function expireStaleListings(pool, now = new Date()) {
  const nowIso = new Date(now).toISOString();
  return withTransaction(pool, async (client) => {
    const expiredRes = await client.query(
      `UPDATE sale_listings
          SET active = FALSE,
              listing_status = 'expired',
              updated_at = NOW()
        WHERE active = TRUE
          AND listing_status = 'active'
          AND expires_at IS NOT NULL
          AND expires_at <= $1::timestamptz
        RETURNING id, seller_user_id, kind, right_type, domain, name, sector, description,
                  mrr_cents, asking_cents, margin_bps, available_units, unit_price_cents,
                  currency, expires_at, seller_authorized, listing_status, active`,
      [nowIso]
    );

    for (const row of expiredRes.rows) {
      await recordListingStatusHistory(client, {
        listingId: row.id,
        fromStatus: 'active',
        toStatus: 'expired',
        reason: 'Listing passed expires_at deadline during automated sweep',
        actorUserId: null,
        actorRole: 'system',
        snapshot: computeListingTermsSnapshot(row),
      });
      await recordAuditEvent(client, {
        entityType: 'sale_listing',
        entityId: row.id,
        action: 'listing_expired',
        fromStatus: 'active',
        toStatus: 'expired',
        actorUserId: null,
        actorRole: 'system',
        metadata: { expires_at: row.expires_at },
      });
    }

    return { expired_count: expiredRes.rowCount, expired_ids: expiredRes.rows.map((r) => r.id) };
  });
}

// ---------------------------------------------------------------------------
// Promote Qualified Agent Hit -> Unified Bilateral Deal (DEAL-...)
// ---------------------------------------------------------------------------

export async function promoteHitToDeal(pool, principal, hitId, data = {}) {
  requirePermission(principal, 'intros:request', 'Sign in as a buyer to confirm a matched listing.');
  if (data?.consent !== true) {
    throw new ApiError(400, 'Explicit buyer consent is required to initiate bilateral confirmation.', 'CONSENT_REQUIRED');
  }

  return withTransaction(pool, async (client) => {
    const hitRes = await client.query(
      `SELECT h.*, m.status AS mandate_status, m.kind AS mandate_kind, m.sector AS mandate_sector
         FROM agent_match_hits h
         JOIN agent_match_mandates m ON m.id = h.mandate_id
        WHERE h.id = $1 AND h.buyer_user_id = $2
        FOR UPDATE OF h`,
      [hitId, principal.userId]
    );
    const hit = hitRes.rows[0];
    if (!hit) throw new ApiError(404, 'Match hit unavailable.', 'HIT_NOT_FOUND');

    if (hit.match_status === 'promoted' && hit.promoted_deal_no) {
      const dm = await client.query('SELECT id, deal_id, deal_no FROM deal_matches WHERE agent_hit_id = $1', [hit.id]);
      if (dm.rowCount > 0) {
        return {
          id: dm.rows[0].id,
          deal_id: dm.rows[0].deal_id,
          deal_no: dm.rows[0].deal_no,
          idempotent: true,
        };
      }
    }

    if (hit.match_status !== 'qualified') {
      throw new ApiError(
        409,
        hit.match_status === 'pending_verification'
          ? 'This listing still has unverified criteria and cannot enter bilateral confirmation yet.'
          : 'Listing terms or verification status changed. Refresh your matches before continuing.',
        'HIT_NOT_QUALIFIED'
      );
    }
    if (hit.mandate_status !== 'active') {
      throw new ApiError(409, 'Mandate is no longer active.', 'MANDATE_INACTIVE');
    }

    // Re-verify live listing terms digest inside transaction
    const lstRes = await client.query(
      `SELECT * FROM v_active_eligible_listings WHERE listing_id = $1`,
      [hit.listing_id]
    );
    const lst = lstRes.rows[0];
    if (!lst || lst.seller_user_id === principal.userId) {
      throw new ApiError(409, 'Listing is no longer active or eligible.', 'LISTING_INELIGIBLE');
    }

    const liveDigest = termsDigest(computeListingTermsSnapshot(lst));
    if (liveDigest !== hit.listing_terms_digest) {
      await client.query(`UPDATE agent_match_hits SET match_status = 'stale', updated_at = NOW() WHERE id = $1`, [hit.id]);
      throw new ApiError(409, 'Listing terms changed since matching. Refresh before confirming.', 'TERMS_CHANGED');
    }

    // Check existing deal_match for same (agent_mandate_id, sale_listing_id)
    const existingDm = await client.query(
      `SELECT id, deal_id, deal_no, status
         FROM deal_matches
        WHERE agent_mandate_id = $1 AND sale_listing_id = $2`,
      [hit.mandate_id, hit.listing_id]
    );
    if (existingDm.rowCount > 0) {
      const ex = existingDm.rows[0];
      if (['requested', 'accepted'].includes(ex.status)) {
        return { id: ex.id, deal_id: ex.deal_id, deal_no: ex.deal_no, idempotent: true };
      }
      throw new ApiError(409, 'A previous confirmation on this pair was already closed.', 'DEAL_CLOSED');
    }

    const dealId = newId('deal');
    const dealNo = generateDealNo();
    const matchId = newId('int');
    const dealType = lst.kind === 'unit' ? 'unit_offer_intro' : 'agent_auto_intro';

    await client.query(
      `INSERT INTO deals (
         id, deal_no, deal_type, currency, agent_mandate_id, agent_hit_id, sale_listing_id,
         buyer_user_id, seller_user_id, snapshot_asking_cents, snapshot_mrr_cents,
         snapshot_right_type, snapshot_available_units, snapshot_unit_price_cents, snapshot_expires_at,
         terms_digest, status, buyer_confirmed_at
       ) VALUES ($1,$2,$3,'USD',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'buyer_requested',NOW())`,
      [
        dealId,
        dealNo,
        dealType,
        hit.mandate_id,
        hit.id,
        lst.listing_id,
        principal.userId,
        lst.seller_user_id,
        lst.asking_cents,
        lst.mrr_cents,
        lst.right_type,
        lst.available_units,
        lst.unit_price_cents,
        lst.expires_at,
        liveDigest,
      ]
    );

    await client.query(
      `INSERT INTO deal_matches (
         id, deal_id, deal_no, agent_mandate_id, agent_hit_id, sale_listing_id, match_source,
         snapshot_asking_cents, snapshot_mrr_cents,
         snapshot_right_type, snapshot_available_units, snapshot_unit_price_cents, snapshot_expires_at,
         filter_snapshot_json, status
       ) VALUES ($1,$2,$3,$4,$5,$6,'matching_agent',$7,$8,$9,$10,$11,$12,$13::jsonb,'requested')`,
      [
        matchId,
        dealId,
        dealNo,
        hit.mandate_id,
        hit.id,
        lst.listing_id,
        lst.asking_cents,
        lst.mrr_cents,
        lst.right_type,
        lst.available_units,
        lst.unit_price_cents,
        lst.expires_at,
        JSON.stringify({ checks: hit.checks_json, cashflow_summary: hit.cashflow_summary_json }),
      ]
    );

    await client.query(
      `INSERT INTO deal_confirmations (
         id, deal_id, deal_no, party_role, actor_user_id, action, terms_digest, consent_confirmed
       ) VALUES ($1,$2,$3,'buyer',$4,'intro_request',$5,TRUE)
       ON CONFLICT (deal_id, party_role, action, terms_digest) DO NOTHING`,
      [newId('cnf'), dealId, dealNo, principal.userId, liveDigest]
    );

    await client.query(
      `UPDATE agent_match_hits
          SET match_status = 'promoted',
              promoted_deal_id = $1,
              promoted_deal_no = $2,
              updated_at = NOW()
        WHERE id = $3`,
      [dealId, dealNo, hit.id]
    );

    await recordAuditEvent(client, {
      dealId,
      dealNo,
      entityType: 'deal',
      entityId: dealId,
      action: 'agent_hit_promoted_to_deal',
      fromStatus: 'matched',
      toStatus: 'buyer_requested',
      actorUserId: principal.userId,
      actorRole: 'buyer',
      afterState: {
        deal_no: dealNo,
        deal_type: dealType,
        mandate_id: hit.mandate_id,
        hit_id: hit.id,
        listing_id: lst.listing_id,
        right_type: lst.right_type,
        unit_price_cents: lst.unit_price_cents,
        available_units: lst.available_units,
      },
    });

    return { id: matchId, deal_id: dealId, deal_no: dealNo, deal_type: dealType };
  });
}
