// TrustMRR-grade Stripe Restricted Read-Only API automatic revenue verification.
// Security invariants:
//   1. Accepts ONLY restricted read-only keys (rk_live_* in prod; rejects sk_live_* full-write keys).
//   2. Encrypts keys at rest with AES-256-GCM + AAD bound to domain & owner user_id.
//   3. Never logs, caches in plaintext, or returns any raw API key in public or private responses.
//   4. Computes deterministic USD MRR, 30-day revenue, previous 30-day MoM growth %,
//      all-time revenue, active subscriptions, and 6-month verified revenue series directly from Stripe API.

import { createHash, randomBytes } from 'node:crypto';
import { recordAuditEvent } from './audit.mjs';
import { requireAuth } from './auth.mjs';
import { decryptJsonPayload, encryptJsonPayload } from './crypto.mjs';
import { ApiError } from './errors.mjs';

const STRIPE_API_BASE = 'https://api.stripe.com/v1';
const STRIPE_API_VERSION = '2024-06-20';

// Zero-decimal Stripe currencies (amounts are already whole units, not cents)
const ZERO_DECIMAL_CURRENCIES = new Set([
  'bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga',
  'pyg', 'rwf', 'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf',
]);

// Reference FX rates to USD for multi-currency Stripe SaaS accounts
const FX_TO_USD = {
  usd: 1,
  eur: 1.09,
  gbp: 1.27,
  cad: 0.72,
  aud: 0.65,
  sgd: 0.75,
  chf: 1.13,
  jpy: 0.0065,
  krw: 0.00072,
  hkd: 0.128,
  cny: 0.138,
  inr: 0.0119,
  brl: 0.175,
  mxn: 0.05,
  nzd: 0.59,
  sek: 0.095,
  nok: 0.092,
  dkk: 0.146,
  pln: 0.25,
};

function newId(prefix) {
  return `${prefix}_${randomBytes(10).toString('hex')}`;
}

function sha256Hex(str) {
  return createHash('sha256').update(String(str || ''), 'utf8').digest('hex');
}

export function normalizeDomain(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[/?#].*$/, '')
    .replace(/\.+$/, '');
  if (!cleaned || cleaned.length > 253 || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(cleaned)) {
    throw new ApiError(400, 'Please enter a valid domain name (e.g. acme.ai).', 'INVALID_DOMAIN');
  }
  return cleaned;
}

export function validateRestrictedStripeKey(rawKey, { allowTestMode = false } = {}) {
  const key = String(rawKey || '').trim();
  if (!key) {
    throw new ApiError(400, 'Stripe Restricted Read-Only API Key (rk_live_...) is required.', 'MISSING_STRIPE_KEY');
  }
  if (/^sk_(?:live|test)_/i.test(key)) {
    throw new ApiError(
      400,
      'For your security, secret write keys (sk_*) are rejected. Please create a Restricted Read-Only Key (rk_live_...) with read permissions only.',
      'WRITE_KEY_REJECTED'
    );
  }
  if (/^pk_(?:live|test)_/i.test(key)) {
    throw new ApiError(
      400,
      'Publishable keys (pk_*) cannot read revenue. Please use a Restricted Read-Only Key (rk_live_...).',
      'PUBLISHABLE_KEY_REJECTED'
    );
  }
  const match = /^rk_(live|test)_([a-zA-Z0-9]{16,})$/.exec(key);
  if (!match || /placeholder|example|dummy|changeme/i.test(key)) {
    throw new ApiError(
      400,
      'Invalid Stripe Restricted Key format. Expected rk_live_... created in Stripe Dashboard.',
      'INVALID_STRIPE_KEY'
    );
  }
  const mode = match[1];
  if (mode === 'test' && !allowTestMode) {
    throw new ApiError(
      400,
      'Test keys (rk_test_*) cannot be published on the live leaderboard. Please use a live Restricted Read-Only Key (rk_live_...).',
      'TEST_KEY_REJECTED'
    );
  }
  const tail = key.slice(-4);
  return {
    key,
    mode,
    fingerprint: sha256Hex(key),
    masked: `rk_${mode}_****${tail}`,
  };
}

export function toUsdMajor(minorAmount, currency = 'usd') {
  const cur = String(currency || 'usd').toLowerCase();
  const divisor = ZERO_DECIMAL_CURRENCIES.has(cur) ? 1 : 100;
  const major = Number(minorAmount || 0) / divisor;
  const fx = FX_TO_USD[cur] ?? 1;
  return major * fx;
}

export function normalizeSubscriptionItemMonthlyUsd(item) {
  const price = item?.price || item?.plan || {};
  const qty = Number(item?.quantity ?? 1);
  if (!Number.isFinite(qty) || qty <= 0) return 0;

  const unitAmount = Number(price.unit_amount ?? price.amount ?? 0);
  if (!Number.isFinite(unitAmount) || unitAmount <= 0) return 0;

  const cur = price.currency || 'usd';
  const grossUsd = toUsdMajor(unitAmount * qty, cur);
  const rec = price.recurring || {};
  const interval = String(rec.interval || price.interval || 'month').toLowerCase();
  const intervalCount = Math.max(1, Number(rec.interval_count || price.interval_count || 1));

  if (interval === 'year') return grossUsd / (12 * intervalCount);
  if (interval === 'month') return grossUsd / intervalCount;
  if (interval === 'week') return (grossUsd * (52 / 12)) / intervalCount;
  if (interval === 'day') return (grossUsd * 30) / intervalCount;
  return grossUsd;
}

export function computeSubscriptionMrrUsd(sub) {
  const items = Array.isArray(sub?.items?.data) ? sub.items.data : [];
  let monthly = items.reduce((sum, it) => sum + normalizeSubscriptionItemMonthlyUsd(it), 0);
  const coupon = sub?.discount?.coupon;
  if (coupon) {
    if (Number.isFinite(Number(coupon.percent_off)) && Number(coupon.percent_off) > 0) {
      monthly *= Math.max(0, 1 - Number(coupon.percent_off) / 100);
    } else if (Number.isFinite(Number(coupon.amount_off)) && Number(coupon.amount_off) > 0) {
      monthly = Math.max(0, monthly - toUsdMajor(coupon.amount_off, coupon.currency || 'usd'));
    }
  }
  return monthly;
}

async function stripeGet(apiKey, path, query = {}, { fetchImpl = fetch } = {}) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query || {})) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  }
  const url = `${STRIPE_API_BASE}${path}${qs.toString() ? `?${qs.toString()}` : ''}`;
  const res = await fetchImpl(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Stripe-Version': STRIPE_API_VERSION,
      Accept: 'application/json',
    },
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  }).catch(() => {
    throw new ApiError(502, 'Unable to reach Stripe API. Please try again shortly.', 'STRIPE_NETWORK_ERROR');
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data?.error?.code || '';
    const msg = String(data?.error?.message || '').slice(0, 220);
    if (res.status === 401) {
      throw new ApiError(400, 'Stripe rejected this API key. Please check that the key is active and copied correctly.', 'STRIPE_KEY_UNAUTHORIZED');
    }
    if (res.status === 403) {
      throw new ApiError(
        400,
        `This Restricted Key is missing required read permissions (${path}). Enable Read access for Subscriptions & Charges in Stripe.`,
        'STRIPE_KEY_FORBIDDEN'
      );
    }
    throw new ApiError(400, `Stripe API error (${res.status}${code ? `: ${code}` : ''}): ${msg || 'Request rejected'}`, 'STRIPE_API_ERROR');
  }
  return data;
}

async function paginateStripe(apiKey, path, baseQuery, { fetchImpl = fetch, maxPages = 5 } = {}) {
  const rows = [];
  let startingAfter = '';
  let hasMore = false;
  for (let page = 0; page < maxPages; page += 1) {
    const q = { ...baseQuery, limit: 100 };
    if (startingAfter) q.starting_after = startingAfter;
    const res = await stripeGet(apiKey, path, q, { fetchImpl });
    const items = Array.isArray(res?.data) ? res.data : [];
    rows.push(...items);
    hasMore = Boolean(res?.has_more);
    if (!hasMore || items.length === 0) break;
    startingAfter = items[items.length - 1]?.id || '';
    if (!startingAfter) break;
  }
  return { rows, truncated: hasMore };
}

function buildMonthBuckets(nowMs, count = 12) {
  const d = new Date(nowMs);
  const buckets = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const dt = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
    const ym = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = dt.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
    buckets.push({ month: ym, label, revenue_usd: 0 });
  }
  return buckets;
}

export function buildDailyBuckets(nowMs, days = 60) {
  const d = new Date(nowMs);
  const todayUtc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const buckets = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const dt = new Date(todayUtc - i * 86400 * 1000);
    const iso = dt.toISOString().slice(0, 10);
    const label = dt.toLocaleString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    buckets.push({ date: iso, label, revenue_usd: 0 });
  }
  return buckets;
}

const COUNTRY_NAMES = Object.freeze({
  US: 'United States',
  AE: 'United Arab Emirates',
  SG: 'Singapore',
  GB: 'United Kingdom',
  CA: 'Canada',
  DE: 'Germany',
  FR: 'France',
  JP: 'Japan',
  KR: 'South Korea',
  CN: 'China',
  HK: 'Hong Kong',
  AU: 'Australia',
  IN: 'India',
  NL: 'Netherlands',
  IL: 'Israel',
  CH: 'Switzerland',
});

function sanitizeOptionalProfileMeta(body = {}) {
  const foundedRaw = String(body.founded_month || '').trim();
  const foundedMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(foundedRaw) ? foundedRaw : null;

  const ccRaw = String(body.country_code || '').trim().toUpperCase();
  const countryCode = /^[A-Z]{2}$/.test(ccRaw) ? ccRaw : null;
  const cnRaw = String(body.country_name || '').trim().slice(0, 64);
  const countryName = cnRaw || (countryCode ? COUNTRY_NAMES[countryCode] || countryCode : null);

  const xfRaw = body.x_followers != null && body.x_followers !== '' ? Number(body.x_followers) : null;
  const xFollowers =
    xfRaw !== null && Number.isFinite(xfRaw) && xfRaw >= 0 && xfRaw <= 5e8 ? Math.round(xfRaw) : null;

  const pmRaw = body.profit_margin_pct != null && body.profit_margin_pct !== '' ? Number(body.profit_margin_pct) : null;
  const profitMarginPct =
    pmRaw !== null && Number.isFinite(pmRaw) && pmRaw >= 0 && pmRaw <= 100 ? Number(pmRaw.toFixed(2)) : null;

  return { foundedMonth, countryCode, countryName, xFollowers, profitMarginPct };
}

/**
 * Pull live verified metrics directly from Stripe using a Restricted Read-Only Key.
 */
export async function fetchStripeVerifiedMetrics(apiKey, { fetchImpl = fetch, nowMs = Date.now(), maxPages = 6 } = {}) {
  const nowSec = Math.floor(nowMs / 1000);
  const day30Ago = nowSec - 30 * 86400;
  const day60Ago = nowSec - 60 * 86400;

  // 1. Active subscriptions -> exact MRR & active subscriber count
  let subs = [];
  let subsPermitted = true;
  try {
    const res = await paginateStripe(apiKey, '/subscriptions', { status: 'active' }, { fetchImpl, maxPages });
    subs = res.rows;
  } catch (err) {
    if (err instanceof ApiError && err.code === 'STRIPE_KEY_FORBIDDEN') {
      subsPermitted = false;
    } else {
      throw err;
    }
  }

  // 2. Charges -> 30D revenue, prev 30D revenue (MoM growth), 6-month series, and all-time revenue
  let charges = [];
  let chargesTruncated = false;
  let chargesPermitted = true;
  try {
    const res = await paginateStripe(apiKey, '/charges', {}, { fetchImpl, maxPages });
    charges = res.rows;
    chargesTruncated = res.truncated;
  } catch (err) {
    if (err instanceof ApiError && err.code === 'STRIPE_KEY_FORBIDDEN') {
      chargesPermitted = false;
    } else {
      throw err;
    }
  }

  if (!subsPermitted && !chargesPermitted) {
    throw new ApiError(
      400,
      'Your Stripe Restricted Key needs Read permission on at least Subscriptions and Charges.',
      'STRIPE_KEY_FORBIDDEN'
    );
  }

  // 3. Optional account metadata (restricted keys often lack /account read — fail gracefully)
  let stripeAccountId = null;
  try {
    const acct = await stripeGet(apiKey, '/account', {}, { fetchImpl });
    if (acct?.object === 'account' && acct.id) stripeAccountId = String(acct.id);
  } catch {
    stripeAccountId = null;
  }

  // Compute MRR from active subscriptions
  const activeSubscriptions = subs.length;
  const rawSubMrr = subs.reduce((sum, s) => sum + computeSubscriptionMrrUsd(s), 0);

  // Compute charge-based revenues (net of refunds, only succeeded & paid)
  const buckets = buildMonthBuckets(nowMs, 12);
  const bucketMap = new Map(buckets.map((b) => [b.month, b]));
  const dailyBuckets = buildDailyBuckets(nowMs, 60);
  const dailyMap = new Map(dailyBuckets.map((b) => [b.date, b]));

  let revenue30d = 0;
  let prev30dRevenue = 0;
  let allTimeRevenue = 0;

  for (const ch of charges) {
    if (!ch || ch.paid !== true || ch.status !== 'succeeded') continue;
    const netMinor = Math.max(0, Number(ch.amount || 0) - Number(ch.amount_refunded || 0));
    if (netMinor <= 0) continue;
    const usd = toUsdMajor(netMinor, ch.currency || 'usd');
    allTimeRevenue += usd;

    const created = Number(ch.created || 0);
    if (created >= day30Ago) {
      revenue30d += usd;
    } else if (created >= day60Ago) {
      prev30dRevenue += usd;
    }

    if (created > 0) {
      const dt = new Date(created * 1000);
      const ym = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      const b = bucketMap.get(ym);
      if (b) b.revenue_usd += usd;
      const isoDay = dt.toISOString().slice(0, 10);
      const db = dailyMap.get(isoDay);
      if (db) db.revenue_usd += usd;
    }
  }

  const mrrUsd = Number((rawSubMrr > 0 ? rawSubMrr : revenue30d).toFixed(2));
  const revenue30dUsd = Number(revenue30d.toFixed(2));
  const prev30dRevenueUsd = Number(prev30dRevenue.toFixed(2));
  const allTimeRevenueUsd = Number(allTimeRevenue.toFixed(2));

  let momGrowthPct = null;
  if (prev30dRevenueUsd >= 1) {
    momGrowthPct = Number((((revenue30dUsd - prev30dRevenueUsd) / prev30dRevenueUsd) * 100).toFixed(1));
  }

  const monthlySeries = buckets.map((b) => ({
    month: b.month,
    label: b.label,
    revenue_usd: Math.round(b.revenue_usd),
  }));

  const dailySeries = dailyBuckets.map((b) => ({
    date: b.date,
    label: b.label,
    revenue_usd: Number(b.revenue_usd.toFixed(2)),
  }));

  return {
    stripeAccountId,
    mrrUsd,
    revenue30dUsd,
    prev30dRevenueUsd,
    allTimeRevenueUsd,
    allTimeTruncated: chargesTruncated,
    momGrowthPct,
    activeSubscriptions,
    monthlySeries,
    dailySeries,
    permissions: {
      subscriptions: subsPermitted,
      charges: chargesPermitted,
    },
  };
}

function serializePublicConnection(row, { includePrivateMargin = false, rank = null } = {}) {
  if (!row) return null;
  const mrr = Number(row.mrr_usd || 0);
  const rev30d = Number(row.revenue_30d_usd || 0);
  const prevRev30d = Number(row.prev_30d_revenue_usd || 0);
  const allTime = Number(row.all_time_revenue_usd || 0);
  const asking = row.asking_price_usd != null ? Number(row.asking_price_usd) : null;
  const annualized = Math.max(mrr, rev30d) * 12;
  const multiple =
    row.multiple_arr != null
      ? Number(row.multiple_arr)
      : asking && annualized > 0
        ? Number((asking / annualized).toFixed(1))
        : null;

  return {
    domain: row.domain,
    name: row.startup_name,
    description: row.tagline || '',
    category: row.category || 'AI SaaS',
    founder: row.founder_name || row.founder_x || '',
    founder_x: row.founder_x || '',
    x_followers: row.x_followers != null ? Number(row.x_followers) : null,
    founded_month: row.founded_month || null,
    country_code: row.country_code || null,
    country_name: row.country_name || null,
    has_profit_margin: row.profit_margin_pct != null,
    profit_margin_pct:
      includePrivateMargin && row.profit_margin_pct != null ? Number(row.profit_margin_pct) : null,
    rank: rank != null ? Number(rank) : null,
    provider: row.provider || 'stripe',
    verified: row.status === 'verified',
    mrr: Math.round(mrr),
    revenue_30d: Math.round(rev30d),
    prev_revenue_30d: Math.round(prevRev30d),
    all_time_revenue: Math.round(allTime),
    all_time_truncated: Boolean(row.all_time_truncated),
    growth: row.mom_growth_pct != null ? Number(row.mom_growth_pct) : null,
    active_subscriptions: Number(row.active_subscriptions || 0),
    asking_price: asking,
    multiple_arr: multiple,
    monthly_series: Array.isArray(row.monthly_series_json) ? row.monthly_series_json : [],
    daily_series: Array.isArray(row.daily_series_json) ? row.daily_series_json : [],
    metric_basis: 'Stripe API verified',
    metric_date: row.last_synced_at ? new Date(row.last_synced_at).toISOString().slice(0, 10) : null,
    last_synced_at: row.last_synced_at ? new Date(row.last_synced_at).toISOString() : null,
  };
}

export async function connectStripeReadOnlyRevenue(pool, principal, body = {}, options = {}) {
  requireAuth(principal);
  const cryptoEnv = options.cryptoEnv || process.env;
  const allowTestMode = Boolean(options.allowTestMode || cryptoEnv?.LOKA_ENV !== 'production');

  const domain = normalizeDomain(body.domain);
  const startupName = String(body.startup_name || body.name || domain.split('.')[0]).trim().slice(0, 80);
  const tagline = String(body.tagline || body.description || '').trim().slice(0, 220);
  const category = String(body.category || 'AI SaaS').trim().slice(0, 48) || 'AI SaaS';
  const founderName = String(body.founder_name || body.founder || '').trim().slice(0, 80);
  const founderX = String(body.founder_x || '').trim().replace(/^@/, '').slice(0, 48);
  const askingRaw = body.asking_price_usd != null && body.asking_price_usd !== '' ? Number(body.asking_price_usd) : null;
  const askingPriceUsd =
    askingRaw !== null && Number.isFinite(askingRaw) && askingRaw > 0 && askingRaw <= 1e10
      ? Number(askingRaw.toFixed(2))
      : null;
  const optMeta = sanitizeOptionalProfileMeta(body);

  const validated = validateRestrictedStripeKey(body.api_key || body.stripe_api_key, { allowTestMode });

  // Ownership check if domain already connected
  const existing = await pool.query(
    `SELECT id, owner_user_id FROM verified_revenue_connections WHERE domain = $1`,
    [domain]
  );
  if (existing.rows[0] && existing.rows[0].owner_user_id !== principal.userId) {
    throw new ApiError(409, 'This domain is already verified by another account.', 'DOMAIN_ALREADY_VERIFIED');
  }

  // Pull REAL metrics directly from Stripe right now
  const metrics = await fetchStripeVerifiedMetrics(validated.key, {
    fetchImpl: options.fetchImpl ?? fetch,
    nowMs: options.nowMs ?? Date.now(),
  });

  const annualized = Math.max(metrics.mrrUsd, metrics.revenue30dUsd) * 12;
  const multipleArr =
    askingPriceUsd && annualized > 0 ? Number((askingPriceUsd / annualized).toFixed(2)) : null;

  const aad = `loka:stripe-ro:${domain}:${principal.userId}`;
  const enc = encryptJsonPayload({ apiKey: validated.key }, aad, cryptoEnv);
  const connId = existing.rows[0]?.id || newId('vrc');

  const upsert = await pool.query(
    `INSERT INTO verified_revenue_connections (
       id, owner_user_id, domain, startup_name, tagline, category, founder_name, founder_x,
       provider, key_mode, key_fingerprint_sha256, key_masked,
       key_version, key_iv_hex, key_auth_tag_hex, key_ciphertext_b64,
       stripe_account_id, currency,
       mrr_usd, revenue_30d_usd, prev_30d_revenue_usd, all_time_revenue_usd, all_time_truncated,
       mom_growth_pct, active_subscriptions, asking_price_usd, multiple_arr,
       monthly_series_json, daily_series_json,
       founded_month, country_code, country_name, x_followers, profit_margin_pct,
       status, last_error, last_synced_at, updated_at
     ) VALUES (
       $1,$2,$3,$4,$5,$6,$7,$8,
       'stripe',$9,$10,$11,
       $12,$13,$14,$15,
       $16,'USD',
       $17,$18,$19,$20,$21,
       $22,$23,$24,$25,
       $26::jsonb,$27::jsonb,
       $28,$29,$30,$31,$32,
       'verified',NULL,NOW(),NOW()
     )
     ON CONFLICT (domain) DO UPDATE SET
       startup_name = EXCLUDED.startup_name,
       tagline = EXCLUDED.tagline,
       category = EXCLUDED.category,
       founder_name = EXCLUDED.founder_name,
       founder_x = EXCLUDED.founder_x,
       key_mode = EXCLUDED.key_mode,
       key_fingerprint_sha256 = EXCLUDED.key_fingerprint_sha256,
       key_masked = EXCLUDED.key_masked,
       key_version = EXCLUDED.key_version,
       key_iv_hex = EXCLUDED.key_iv_hex,
       key_auth_tag_hex = EXCLUDED.key_auth_tag_hex,
       key_ciphertext_b64 = EXCLUDED.key_ciphertext_b64,
       stripe_account_id = EXCLUDED.stripe_account_id,
       mrr_usd = EXCLUDED.mrr_usd,
       revenue_30d_usd = EXCLUDED.revenue_30d_usd,
       prev_30d_revenue_usd = EXCLUDED.prev_30d_revenue_usd,
       all_time_revenue_usd = EXCLUDED.all_time_revenue_usd,
       all_time_truncated = EXCLUDED.all_time_truncated,
       mom_growth_pct = EXCLUDED.mom_growth_pct,
       active_subscriptions = EXCLUDED.active_subscriptions,
       asking_price_usd = EXCLUDED.asking_price_usd,
       multiple_arr = EXCLUDED.multiple_arr,
       monthly_series_json = EXCLUDED.monthly_series_json,
       daily_series_json = EXCLUDED.daily_series_json,
       founded_month = COALESCE(EXCLUDED.founded_month, verified_revenue_connections.founded_month),
       country_code = COALESCE(EXCLUDED.country_code, verified_revenue_connections.country_code),
       country_name = COALESCE(EXCLUDED.country_name, verified_revenue_connections.country_name),
       x_followers = COALESCE(EXCLUDED.x_followers, verified_revenue_connections.x_followers),
       profit_margin_pct = COALESCE(EXCLUDED.profit_margin_pct, verified_revenue_connections.profit_margin_pct),
       status = 'verified',
       last_error = NULL,
       last_synced_at = NOW(),
       updated_at = NOW()
     RETURNING *`,
    [
      connId, principal.userId, domain, startupName, tagline, category, founderName, founderX,
      validated.mode, validated.fingerprint, validated.masked,
      enc.keyVersion, enc.ivHex, enc.authTagHex, enc.ciphertextB64,
      metrics.stripeAccountId,
      metrics.mrrUsd, metrics.revenue30dUsd, metrics.prev30dRevenueUsd, metrics.allTimeRevenueUsd, metrics.allTimeTruncated,
      metrics.momGrowthPct, metrics.activeSubscriptions, askingPriceUsd, multipleArr,
      JSON.stringify(metrics.monthlySeries), JSON.stringify(metrics.dailySeries),
      optMeta.foundedMonth, optMeta.countryCode, optMeta.countryName, optMeta.xFollowers, optMeta.profitMarginPct,
    ]
  );

  const row = upsert.rows[0];
  await pool.query(
    `INSERT INTO verified_revenue_snapshots
       (id, connection_id, domain, provider, mrr_usd, revenue_30d_usd, all_time_revenue_usd, mom_growth_pct, active_subscriptions)
     VALUES ($1,$2,$3,'stripe',$4,$5,$6,$7,$8)`,
    [
      newId('vrs'), row.id, domain,
      metrics.mrrUsd, metrics.revenue30dUsd, metrics.allTimeRevenueUsd, metrics.momGrowthPct, metrics.activeSubscriptions,
    ]
  );

  await recordAuditEvent(pool, {
    actorUserId: principal.userId,
    action: 'stripe.revenue_verified',
    targetType: 'verified_revenue_connection',
    targetId: row.id,
    details: {
      domain,
      key_masked: validated.masked,
      mrr_usd: metrics.mrrUsd,
      revenue_30d_usd: metrics.revenue30dUsd,
      active_subscriptions: metrics.activeSubscriptions,
    },
  }).catch(() => {});

  return {
    ok: true,
    startup: serializePublicConnection(row),
    key_masked: row.key_masked,
    permissions: metrics.permissions,
  };
}

export async function syncStripeReadOnlyRevenue(pool, principal, body = {}, options = {}) {
  requireAuth(principal);
  const cryptoEnv = options.cryptoEnv || process.env;
  const domain = normalizeDomain(body.domain);

  const res = await pool.query(
    `SELECT * FROM verified_revenue_connections WHERE domain = $1 AND status != 'disconnected'`,
    [domain]
  );
  const row = res.rows[0];
  if (!row) throw new ApiError(404, 'No connected Stripe revenue record found for this domain.', 'CONNECTION_NOT_FOUND');
  if (row.owner_user_id !== principal.userId) {
    throw new ApiError(403, 'Only the verified founder account can sync this connection.', 'FORBIDDEN');
  }

  const aad = `loka:stripe-ro:${domain}:${row.owner_user_id}`;
  const { apiKey } = decryptJsonPayload(
    { ivHex: row.key_iv_hex, authTagHex: row.key_auth_tag_hex, ciphertextB64: row.key_ciphertext_b64 },
    aad,
    cryptoEnv
  );

  const metrics = await fetchStripeVerifiedMetrics(apiKey, {
    fetchImpl: options.fetchImpl ?? fetch,
    nowMs: options.nowMs ?? Date.now(),
  });

  const asking = row.asking_price_usd != null ? Number(row.asking_price_usd) : null;
  const annualized = Math.max(metrics.mrrUsd, metrics.revenue30dUsd) * 12;
  const multipleArr = asking && annualized > 0 ? Number((asking / annualized).toFixed(2)) : null;

  const updated = await pool.query(
    `UPDATE verified_revenue_connections SET
       mrr_usd = $2,
       revenue_30d_usd = $3,
       prev_30d_revenue_usd = $4,
       all_time_revenue_usd = $5,
       all_time_truncated = $6,
       mom_growth_pct = $7,
       active_subscriptions = $8,
       multiple_arr = $9,
       monthly_series_json = $10::jsonb,
       daily_series_json = $11::jsonb,
       status = 'verified',
       last_error = NULL,
       last_synced_at = NOW(),
       updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [
      row.id,
      metrics.mrrUsd, metrics.revenue30dUsd, metrics.prev30dRevenueUsd, metrics.allTimeRevenueUsd, metrics.allTimeTruncated,
      metrics.momGrowthPct, metrics.activeSubscriptions, multipleArr,
      JSON.stringify(metrics.monthlySeries), JSON.stringify(metrics.dailySeries),
    ]
  );

  await pool.query(
    `INSERT INTO verified_revenue_snapshots
       (id, connection_id, domain, provider, mrr_usd, revenue_30d_usd, all_time_revenue_usd, mom_growth_pct, active_subscriptions)
     VALUES ($1,$2,$3,'stripe',$4,$5,$6,$7,$8)`,
    [
      newId('vrs'), row.id, domain,
      metrics.mrrUsd, metrics.revenue30dUsd, metrics.allTimeRevenueUsd, metrics.momGrowthPct, metrics.activeSubscriptions,
    ]
  );

  return {
    ok: true,
    startup: serializePublicConnection(updated.rows[0]),
    key_masked: updated.rows[0].key_masked,
  };
}

export async function disconnectStripeReadOnlyRevenue(pool, principal, body = {}) {
  requireAuth(principal);
  const domain = normalizeDomain(body.domain);
  const res = await pool.query(
    `UPDATE verified_revenue_connections
     SET status = 'disconnected', key_ciphertext_b64 = '', key_iv_hex = '', key_auth_tag_hex = '', updated_at = NOW()
     WHERE domain = $1 AND owner_user_id = $2
     RETURNING id, domain`,
    [domain, principal.userId]
  );
  if (!res.rows[0]) {
    throw new ApiError(404, 'Connection not found or not owned by this account.', 'CONNECTION_NOT_FOUND');
  }
  return { ok: true, domain, disconnected: true };
}

export async function listPublicVerifiedRevenue(pool, { limit = 100 } = {}) {
  const lim = Math.min(200, Math.max(1, Number(limit) || 100));
  const res = await pool.query(
    `SELECT domain, startup_name, tagline, category, founder_name, founder_x, provider,
            mrr_usd, revenue_30d_usd, prev_30d_revenue_usd, all_time_revenue_usd, all_time_truncated,
            mom_growth_pct, active_subscriptions, asking_price_usd, multiple_arr,
            monthly_series_json, daily_series_json,
            founded_month, country_code, country_name, x_followers, profit_margin_pct,
            status, last_synced_at
     FROM verified_revenue_connections
     WHERE status = 'verified' AND key_mode = 'live'
     ORDER BY mrr_usd DESC, last_synced_at DESC
     LIMIT $1`,
    [lim]
  );
  return {
    ok: true,
    startups: res.rows.map((r, idx) => serializePublicConnection(r, { rank: idx + 1 })),
  };
}

export async function listMyVerifiedRevenue(pool, principal) {
  requireAuth(principal);
  const res = await pool.query(
    `SELECT domain, startup_name, tagline, category, founder_name, founder_x, provider,
            key_masked, key_mode, mrr_usd, revenue_30d_usd, prev_30d_revenue_usd, all_time_revenue_usd, all_time_truncated,
            mom_growth_pct, active_subscriptions, asking_price_usd, multiple_arr,
            monthly_series_json, daily_series_json,
            founded_month, country_code, country_name, x_followers, profit_margin_pct,
            status, last_synced_at
     FROM verified_revenue_connections
     WHERE owner_user_id = $1 AND status != 'disconnected'
     ORDER BY updated_at DESC`,
    [principal.userId]
  );
  return {
    ok: true,
    connections: res.rows.map((r) => ({
      ...serializePublicConnection(r, { includePrivateMargin: true }),
      key_masked: r.key_masked,
      key_mode: r.key_mode,
    })),
  };
}

function resolveActorKey(principal, visitorId) {
  if (principal?.userId) return `u:${principal.userId}`;
  const raw = String(visitorId || '').trim();
  if (raw.length >= 6 && raw.length <= 128) {
    return `v:${sha256Hex(raw).slice(0, 24)}`;
  }
  return null;
}

export async function getPublicStartupProfile(pool, principal, { domain: rawDomain, visitorId } = {}) {
  const domain = normalizeDomain(rawDomain);
  const includePrivateMargin = Boolean(principal?.userId);
  const actorKey = resolveActorKey(principal, visitorId);

  const [connRes, metricsRes, actorRes] = await Promise.all([
    pool.query(
      `SELECT domain, startup_name, tagline, category, founder_name, founder_x, provider,
              mrr_usd, revenue_30d_usd, prev_30d_revenue_usd, all_time_revenue_usd, all_time_truncated,
              mom_growth_pct, active_subscriptions, asking_price_usd, multiple_arr,
              monthly_series_json, daily_series_json,
              founded_month, country_code, country_name, x_followers, profit_margin_pct,
              status, last_synced_at
       FROM verified_revenue_connections
       WHERE domain = $1 AND status = 'verified' AND key_mode = 'live'`,
      [domain]
    ),
    pool.query(
      `SELECT view_count, interested_count, save_count
       FROM startup_profile_metrics
       WHERE domain = $1`,
      [domain]
    ),
    actorKey
      ? pool.query(
          `SELECT action_type FROM startup_profile_interests WHERE domain = $1 AND actor_key = $2`,
          [domain, actorKey]
        )
      : Promise.resolve({ rows: [] }),
  ]);

  let rank = null;
  if (connRes.rows[0]) {
    const rankRes = await pool.query(
      `SELECT COUNT(*)::int + 1 AS rank
       FROM verified_revenue_connections
       WHERE status = 'verified' AND key_mode = 'live' AND mrr_usd > $1`,
      [connRes.rows[0].mrr_usd]
    );
    rank = Number(rankRes.rows[0]?.rank || 1);
  }

  const m = metricsRes.rows[0] || { view_count: 0, interested_count: 0, save_count: 0 };
  const actions = new Set((actorRes.rows || []).map((r) => r.action_type));

  return {
    ok: true,
    domain,
    startup: connRes.rows[0] ? serializePublicConnection(connRes.rows[0], { includePrivateMargin, rank }) : null,
    engagement: {
      view_count: Number(m.view_count || 0),
      interested_count: Number(m.interested_count || 0),
      save_count: Number(m.save_count || 0),
      viewer_saved: actions.has('saved'),
      viewer_interested: actions.has('interested'),
    },
  };
}

export async function recordStartupProfileView(pool, body = {}) {
  const domain = normalizeDomain(body.domain);
  const res = await pool.query(
    `INSERT INTO startup_profile_metrics (domain, view_count, interested_count, save_count, updated_at)
     VALUES ($1, 1, 0, 0, NOW())
     ON CONFLICT (domain) DO UPDATE SET
       view_count = startup_profile_metrics.view_count + 1,
       updated_at = NOW()
     RETURNING view_count, interested_count, save_count`,
    [domain]
  );
  const row = res.rows[0] || { view_count: 1, interested_count: 0, save_count: 0 };
  return {
    ok: true,
    domain,
    view_count: Number(row.view_count || 0),
    interested_count: Number(row.interested_count || 0),
    save_count: Number(row.save_count || 0),
  };
}

export async function recordStartupProfileAction(pool, principal, body = {}) {
  const domain = normalizeDomain(body.domain);
  const action = String(body.action || '').trim().toLowerCase();
  if (action !== 'saved' && action !== 'interested') {
    throw new ApiError(400, 'Action must be "saved" or "interested".', 'INVALID_ACTION');
  }
  const actorKey = resolveActorKey(principal, body.visitor_id);
  if (!actorKey) {
    throw new ApiError(400, 'A signed-in account or visitor identifier is required.', 'ACTOR_REQUIRED');
  }
  const note = String(body.note || '').trim().slice(0, 400);
  const toggle = body.toggle === true;

  const existing = await pool.query(
    `SELECT 1 FROM startup_profile_interests WHERE domain = $1 AND actor_key = $2 AND action_type = $3`,
    [domain, actorKey, action]
  );

  let active = true;
  if (existing.rows[0] && toggle) {
    await pool.query(
      `DELETE FROM startup_profile_interests WHERE domain = $1 AND actor_key = $2 AND action_type = $3`,
      [domain, actorKey, action]
    );
    active = false;
  } else {
    await pool.query(
      `INSERT INTO startup_profile_interests (domain, actor_key, action_type, note, created_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (domain, actor_key, action_type) DO UPDATE SET
         note = CASE WHEN EXCLUDED.note <> '' THEN EXCLUDED.note ELSE startup_profile_interests.note END`,
      [domain, actorKey, action, note]
    );
    active = true;
  }

  const counts = await pool.query(
    `SELECT
       COUNT(*) FILTER (WHERE action_type = 'interested')::int AS interested_count,
       COUNT(*) FILTER (WHERE action_type = 'saved')::int AS save_count
     FROM startup_profile_interests
     WHERE domain = $1`,
    [domain]
  );
  const interestedCount = Number(counts.rows[0]?.interested_count || 0);
  const saveCount = Number(counts.rows[0]?.save_count || 0);

  const synced = await pool.query(
    `INSERT INTO startup_profile_metrics (domain, view_count, interested_count, save_count, updated_at)
     VALUES ($1, 0, $2, $3, NOW())
     ON CONFLICT (domain) DO UPDATE SET
       interested_count = EXCLUDED.interested_count,
       save_count = EXCLUDED.save_count,
       updated_at = NOW()
     RETURNING view_count, interested_count, save_count`,
    [domain, interestedCount, saveCount]
  );
  const row = synced.rows[0] || { view_count: 0, interested_count: interestedCount, save_count: saveCount };
  return {
    ok: true,
    domain,
    action,
    active,
    view_count: Number(row.view_count || 0),
    interested_count: Number(row.interested_count || 0),
    save_count: Number(row.save_count || 0),
  };
}
