// Read-only extractor & deterministic PII anonymizer for .demo.sqlite and .market.sqlite.
// Produces a sanitized, referentially consistent dataset ready for idempotent
// import into an isolated PostgreSQL test/drill database.
// NEVER outputs real emails, password hashes, tokens, free text, or receipt blobs.

import { createHash, createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { PROJECT_ROOT } from './inspect.mjs';
import { deterministicMigrationDealNo } from '../../api/errors.mjs';

const DEFAULT_DRILL_SALT = 'loka-local-drill-anonymization-v1-non-production';

function hmacHex(salt, namespace, raw) {
  return createHmac('sha256', salt).update(`${namespace}:${String(raw ?? '')}`).digest('hex');
}

function sha256Hex(raw) {
  return createHash('sha256').update(String(raw ?? '')).digest('hex');
}

function tableExists(db, tableName) {
  const row = db
    .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?")
    .get(tableName);
  return Boolean(row);
}

function toCents(dollars, { allowZero = true, minCents = 0 } = {}) {
  const n = Number(dollars);
  if (!Number.isFinite(n)) return minCents;
  const c = Math.round(n * 100);
  if (!allowZero && c <= 0) return Math.max(100, minCents);
  return Math.max(minCents, c);
}

function normalizeTimestamp(raw) {
  if (!raw || typeof raw !== 'string') return null;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(raw)) {
    return raw.replace(' ', 'T') + 'Z';
  }
  const dt = new Date(raw);
  return Number.isFinite(dt.getTime()) ? dt.toISOString() : null;
}

/**
 * Extract and deterministically anonymize all records from .demo.sqlite and
 * .market.sqlite in strictly read-only mode.
 */
export function exportAnonymizedBundle({
  demoDbPath = join(PROJECT_ROOT, '.demo.sqlite'),
  marketDbPath = join(PROJECT_ROOT, '.market.sqlite'),
  drillSalt = process.env.LOKA_DRILL_SALT || DEFAULT_DRILL_SALT,
} = {}) {
  if (!existsSync(demoDbPath)) throw new Error(`Missing source DB: ${demoDbPath}`);
  if (!existsSync(marketDbPath)) throw new Error(`Missing source DB: ${marketDbPath}`);

  const demoDb = new DatabaseSync(demoDbPath, { readOnly: true });
  const marketDb = new DatabaseSync(marketDbPath, { readOnly: true });

  // Deterministic identity registry so emails/owners across both SQLite DBs map
  // to the exact same anonymized user_id and @redacted.loka.test address.
  const usersByKey = new Map();

  function registerAnonUser(rawIdentity, roles = ['buyer', 'seller', 'investor', 'issuer'], sourceTable = 'synthetic') {
    const cleaned = String(rawIdentity || '').trim();
    const isDemoIssuer = cleaned === 'demo-issuer';
    const isAccountPrefixed = cleaned.startsWith('account:');
    const bare = isAccountPrefixed ? cleaned.slice('account:'.length).trim().toLowerCase() : cleaned.toLowerCase();

    const canonicalKey = isDemoIssuer ? 'demo-issuer' : `id:${bare}`;
    if (usersByKey.has(canonicalKey)) {
      const existing = usersByKey.get(canonicalKey);
      for (const r of roles) existing.roles.add(r);
      return existing;
    }

    const digest = hmacHex(drillSalt, 'user', canonicalKey).slice(0, 12);
    const userId = isDemoIssuer ? 'usr_mig_demo_issuer' : `usr_mig_${digest}`;
    const email = isDemoIssuer
      ? 'demo-issuer@redacted.loka.test'
      : `anon_${digest}@redacted.loka.test`;
    const legacyKey = isDemoIssuer
      ? 'demo-issuer'
      : isAccountPrefixed
        ? `account:${email}`
        : `guest_${digest}`;

    const entry = {
      id: userId,
      external_subject: isDemoIssuer ? 'demo-issuer' : `mig:${digest}`,
      email,
      display_name: isDemoIssuer ? 'Demo Issuer (Redacted)' : `Participant ${digest.slice(0, 6).toUpperCase()}`,
      legacy_key: legacyKey,
      profile_revision: 0,
      roles: new Set(roles),
      source_table: sourceTable,
      source_pk_hash: sha256Hex(canonicalKey),
    };
    usersByKey.set(canonicalKey, entry);
    return entry;
  }

  try {
    const sourceCounts = { demo: {}, market: {} };

    // 1. .demo.sqlite -> users (emails, passwords, profiles strictly anonymized)
    if (tableExists(demoDb, 'users')) {
      const rows = demoDb.prepare('SELECT email, revision FROM users ORDER BY rowid ASC').all();
      sourceCounts.demo.users = rows.length;
      for (const row of rows) {
        const u = registerAnonUser(`account:${row.email}`, ['buyer', 'seller', 'investor', 'issuer'], 'demo.users');
        u.profile_revision = Math.max(0, Number(row.revision) || 0);
      }
    }

    // Track non-exported ephemeral tables for audit transparency
    for (const t of ['sessions', 'codes', 'editions', 'outreach', 'decision_rooms']) {
      if (tableExists(demoDb, t)) {
        sourceCounts.demo[t] = Number(demoDb.prepare(`SELECT COUNT(*) AS cnt FROM "${t}"`).get().cnt);
      }
    }

    // 2. .market.sqlite -> account_claims
    const accountClaims = [];
    if (tableExists(marketDb, 'account_claims')) {
      const rows = marketDb.prepare('SELECT guest, account, drafts, claimed_at FROM account_claims ORDER BY rowid ASC').all();
      sourceCounts.market.account_claims = rows.length;
      for (const row of rows) {
        const u = registerAnonUser(row.account, ['buyer', 'seller', 'investor', 'issuer'], 'market.account_claims');
        const anonGuest = `guest_${hmacHex(drillSalt, 'guest', row.guest).slice(0, 16)}`;
        let draftCount = 0;
        try {
          const parsed = JSON.parse(row.drafts || '[]');
          draftCount = Array.isArray(parsed) ? parsed.length : 0;
        } catch {
          draftCount = 0;
        }
        accountClaims.push({
          guest_id: anonGuest,
          user_id: u.id,
          legacy_account_key: u.legacy_key,
          drafts_json: [{ redacted: true, original_draft_count: draftCount }],
          claimed_at: normalizeTimestamp(row.claimed_at),
          source_pk: sha256Hex(row.guest),
        });
      }
    }

    // 3. .market.sqlite -> local_sales -> sale_listings
    const saleListings = [];
    const listingIdMap = new Map();
    if (tableExists(marketDb, 'local_sales')) {
      const rows = marketDb
        .prepare(
          'SELECT id, owner, workspace_key, sector, mrr, asking, margin, active, created_at FROM local_sales ORDER BY rowid ASC'
        )
        .all();
      sourceCounts.market.local_sales = rows.length;
      for (const row of rows) {
        const isAccount = String(row.owner || '').startsWith('account:');
        const seller = isAccount ? registerAnonUser(row.owner, ['seller'], 'market.local_sales') : null;
        const anonId = `lst_mig_${hmacHex(drillSalt, 'sale', row.id).slice(0, 16)}`;
        listingIdMap.set(row.id, { anonId, sellerUserId: seller?.id || null });
        const anonWs = `ws_${hmacHex(drillSalt, 'ws', row.workspace_key).slice(0, 12)}`;
        const sectorClean = String(row.sector || 'General').trim().slice(0, 80) || 'General';
        saleListings.push({
          id: anonId,
          seller_user_id: seller?.id || null,
          legacy_owner_key: seller ? seller.legacy_key : `guest_${hmacHex(drillSalt, 'guest', row.owner).slice(0, 16)}`,
          workspace_key: anonWs,
          kind: 'business',
          name: `Redacted Business ${anonId.slice(-6).toUpperCase()}`,
          sector: sectorClean,
          description: `[redacted-listing-description source=local_sales sector=${sectorClean}]`,
          mrr_cents: toCents(row.mrr, { allowZero: true, minCents: 0 }),
          asking_cents: toCents(row.asking, { allowZero: false, minCents: 100 }),
          margin_bps: Math.min(10000, Math.max(-10000, Math.round((Number(row.margin) || 0) * 100))),
          currency: 'USD',
          active: Number(row.active) === 1,
          created_at: normalizeTimestamp(row.created_at),
          source_pk: sha256Hex(row.id),
        });
      }
    }

    // 4. .market.sqlite -> local_inquiries -> sale_inquiries + unified direct_inquiry deals
    const saleInquiries = [];
    if (tableExists(marketDb, 'local_inquiries')) {
      const rows = marketDb
        .prepare('SELECT id, listing, email, length(message) AS msg_len FROM local_inquiries ORDER BY rowid ASC')
        .all();
      sourceCounts.market.local_inquiries = rows.length;
      for (const row of rows) {
        const targetListing = listingIdMap.get(row.listing);
        if (!targetListing) continue;
        const buyer = registerAnonUser(`account:${row.email}`, ['buyer'], 'market.local_inquiries');
        const anonInqId = `inq_mig_${hmacHex(drillSalt, 'inq', row.id).slice(0, 16)}`;
        const dealNo = deterministicMigrationDealNo(`inquiry:${row.id}`);
        saleInquiries.push({
          id: anonInqId,
          listing_id: targetListing.anonId,
          buyer_user_id: buyer.id,
          seller_user_id: targetListing.sellerUserId,
          buyer_key: buyer.legacy_key,
          contact_email: buyer.email,
          message: `[redacted-inquiry-message len=${Number(row.msg_len) || 0}]`,
          deal_id: `deal_mig_inq_${hmacHex(drillSalt, 'deal_inq', row.id).slice(0, 14)}`,
          deal_no: dealNo,
          source_pk: sha256Hex(row.id),
        });
      }
    }

    // 5. .market.sqlite -> shared_rounds -> financing_rounds
    const financingRounds = [];
    const roundIdMap = new Map();
    if (tableExists(marketDb, 'shared_rounds')) {
      const rows = marketDb
        .prepare(
          'SELECT id, owner, client_key, sector, mrr, valuation, allocation, listed, share_bps FROM shared_rounds ORDER BY rowid ASC'
        )
        .all();
      sourceCounts.market.shared_rounds = rows.length;
      for (const row of rows) {
        const isAccountOrDemo = row.owner === 'demo-issuer' || String(row.owner || '').startsWith('account:');
        const issuer = isAccountOrDemo ? registerAnonUser(row.owner, ['issuer'], 'market.shared_rounds') : null;
        const anonRoundId = `rnd_mig_${hmacHex(drillSalt, 'round', row.id).slice(0, 16)}`;
        roundIdMap.set(row.id, { anonRoundId, issuerUserId: issuer?.id || null });
        const sectorClean = String(row.sector || 'SaaS').trim().slice(0, 80) || 'SaaS';
        financingRounds.push({
          id: anonRoundId,
          issuer_user_id: issuer?.id || null,
          legacy_owner_key: issuer ? issuer.legacy_key : `guest_${hmacHex(drillSalt, 'guest', row.owner).slice(0, 16)}`,
          client_key: `ck_${hmacHex(drillSalt, 'ck', `${row.owner}:${row.client_key}`).slice(0, 16)}`,
          name: `Redacted Round ${anonRoundId.slice(-6).toUpperCase()}`,
          sector: sectorClean,
          description: `[redacted-round-description sector=${sectorClean}]`,
          mrr_cents: toCents(row.mrr, { allowZero: true, minCents: 0 }),
          valuation_cents: toCents(row.valuation, { allowZero: false, minCents: 100 }),
          allocation_cents: toCents(row.allocation, { allowZero: false, minCents: 100 }),
          currency: 'USD',
          listed: Number(row.listed) === 1,
          share_bps: Math.min(10000, Math.max(0, Number(row.share_bps) || 0)),
          source_pk: sha256Hex(row.id),
        });
      }
    }

    // 6. .market.sqlite -> subscriptions -> round_subscriptions + unified financing_subscription deals
    const roundSubscriptions = [];
    const subIdMap = new Map();
    if (tableExists(marketDb, 'subscriptions')) {
      const rows = marketDb
        .prepare(
          'SELECT id, round_id, investor, amount, length(question) AS q_len, confirmed, length(instructions) AS inst_len FROM subscriptions ORDER BY rowid ASC'
        )
        .all();
      sourceCounts.market.subscriptions = rows.length;
      for (const row of rows) {
        const targetRound = roundIdMap.get(row.round_id);
        if (!targetRound) continue;
        const isAccount = String(row.investor || '').startsWith('account:');
        const investor = isAccount ? registerAnonUser(row.investor, ['investor'], 'market.subscriptions') : null;
        const anonSubId = `sub_mig_${hmacHex(drillSalt, 'sub', row.id).slice(0, 16)}`;
        const dealId = `deal_mig_sub_${hmacHex(drillSalt, 'deal_sub', row.id).slice(0, 14)}`;
        const dealNo = deterministicMigrationDealNo(`subscription:${row.id}`);
        const amountCents = toCents(row.amount, { allowZero: false, minCents: 100 });
        const confirmedCents = Math.min(amountCents, toCents(row.confirmed, { allowZero: true, minCents: 0 }));

        subIdMap.set(row.id, {
          anonSubId,
          dealId,
          dealNo,
          investorUserId: investor?.id || null,
          issuerUserId: targetRound.issuerUserId,
        });

        roundSubscriptions.push({
          id: anonSubId,
          round_id: targetRound.anonRoundId,
          investor_user_id: investor?.id || null,
          issuer_user_id: targetRound.issuerUserId,
          legacy_investor_key: investor ? investor.legacy_key : `guest_${hmacHex(drillSalt, 'guest', row.investor).slice(0, 16)}`,
          amount_cents: amountCents,
          question: Number(row.q_len) > 0 ? `[redacted-question len=${row.q_len}]` : '',
          confirmed_cents: confirmedCents,
          instructions: Number(row.inst_len) > 0 ? `[redacted-payment-instructions len=${row.inst_len}]` : '',
          deal_id: dealId,
          deal_no: dealNo,
          source_pk: sha256Hex(row.id),
        });
      }
    }

    // 7. .market.sqlite -> payment_receipts -> evidence_records + payment_receipts + verified reputation
    const paymentReceipts = [];
    if (tableExists(marketDb, 'payment_receipts')) {
      const rows = marketDb
        .prepare(
          `SELECT id, subscription_id, amount_cents, received_cents, file_type,
                  length(content) AS content_len, submitted_at, reviewed_at
             FROM payment_receipts ORDER BY rowid ASC`
        )
        .all();
      sourceCounts.market.payment_receipts = rows.length;
      for (const row of rows) {
        const targetSub = subIdMap.get(row.subscription_id);
        if (!targetSub) continue;
        const anonReceiptId = `rcp_mig_${hmacHex(drillSalt, 'receipt', row.id).slice(0, 16)}`;
        const anonEvidenceId = `evd_mig_${hmacHex(drillSalt, 'evd_rcp', row.id).slice(0, 16)}`;
        const contentSha = hmacHex(drillSalt, 'receipt_blob', `${row.id}:${row.amount_cents}:${row.content_len}`);
        const verified = row.reviewed_at !== null && row.received_cents !== null;
        paymentReceipts.push({
          id: anonReceiptId,
          subscription_id: targetSub.anonSubId,
          deal_id: targetSub.dealId,
          deal_no: targetSub.dealNo,
          evidence_record_id: anonEvidenceId,
          investor_user_id: targetSub.investorUserId,
          issuer_user_id: targetSub.issuerUserId,
          amount_cents: Math.max(1, Number(row.amount_cents) || 1),
          received_cents: row.received_cents === null ? null : Math.max(0, Number(row.received_cents)),
          reference: `REF-ANON-${anonReceiptId.slice(-8).toUpperCase()}`,
          instructions: '[redacted-payment-instructions]',
          file_type: ['application/pdf', 'image/png', 'image/jpeg'].includes(row.file_type)
            ? row.file_type
            : 'application/pdf',
          content_sha256: contentSha,
          redacted_byte_len: Number(row.content_len) || 0,
          verified,
          submitted_at: normalizeTimestamp(row.submitted_at),
          reviewed_at: normalizeTimestamp(row.reviewed_at),
          source_pk: sha256Hex(row.id),
        });
      }
    }

    // 8. .market.sqlite -> share_months & share_lines
    const shareMonths = [];
    if (tableExists(marketDb, 'share_months')) {
      const rows = marketDb
        .prepare('SELECT round_id, period, rate, gross, refunds, pool, capital, state FROM share_months ORDER BY rowid ASC')
        .all();
      sourceCounts.market.share_months = rows.length;
      for (const row of rows) {
        const targetRound = roundIdMap.get(row.round_id);
        if (!targetRound) continue;
        shareMonths.push({
          round_id: targetRound.anonRoundId,
          period: row.period,
          rate_bps: Number(row.rate),
          gross_cents: Number(row.gross),
          refunds_cents: Number(row.refunds),
          pool_cents: Number(row.pool),
          capital_cents: Math.max(1, Number(row.capital)),
          state: ['review', 'approved', 'test_settled'].includes(row.state) ? row.state : 'review',
          source_pk: sha256Hex(`${row.round_id}:${row.period}`),
        });
      }
    }

    const shareLines = [];
    if (tableExists(marketDb, 'share_lines')) {
      const rows = marketDb
        .prepare('SELECT round_id, period, sub, capital, due FROM share_lines ORDER BY rowid ASC')
        .all();
      sourceCounts.market.share_lines = rows.length;
      for (const row of rows) {
        const targetRound = roundIdMap.get(row.round_id);
        const targetSub = subIdMap.get(row.sub);
        if (!targetRound || !targetSub) continue;
        shareLines.push({
          round_id: targetRound.anonRoundId,
          period: row.period,
          subscription_id: targetSub.anonSubId,
          capital_cents: Math.max(1, Number(row.capital)),
          due_cents: Math.max(0, Number(row.due)),
          source_pk: sha256Hex(`${row.round_id}:${row.period}:${row.sub}`),
        });
      }
    }

    const users = [...usersByKey.values()].map((u) => ({
      id: u.id,
      external_subject: u.external_subject,
      email: u.email,
      display_name: u.display_name,
      profile_revision: u.profile_revision,
      roles: [...u.roles].sort(),
      source_table: u.source_table,
      source_pk: u.source_pk_hash,
    }));

    const fingerprint = sha256Hex(
      JSON.stringify({
        sourceCounts,
        users: users.length,
        saleListings: saleListings.length,
        saleInquiries: saleInquiries.length,
        financingRounds: financingRounds.length,
        roundSubscriptions: roundSubscriptions.length,
        paymentReceipts: paymentReceipts.length,
        shareMonths: shareMonths.length,
        shareLines: shareLines.length,
      })
    );

    return {
      version: 1,
      anonymized: true,
      exported_at: new Date().toISOString(),
      source_fingerprint: fingerprint,
      source_counts: sourceCounts,
      data: {
        users,
        account_claims: accountClaims,
        sale_listings: saleListings,
        sale_inquiries: saleInquiries,
        financing_rounds: financingRounds,
        round_subscriptions: roundSubscriptions,
        payment_receipts: paymentReceipts,
        share_months: shareMonths,
        share_lines: shareLines,
      },
    };
  } finally {
    demoDb.close();
    marketDb.close();
  }
}
