#!/usr/bin/env node
// Post-import verification for the anonymized SQLite -> PostgreSQL migration drill.
// Verifies:
// 1) Row-count reconciliation against source SQLite bundle
// 2) Foreign key integrity across all tables (zero orphans + validated pg_constraint)
// 3) Key field invariants (USD-only, positive cents, unified deal_no links)
// 4) Zero PII leakage (only @redacted.loka.test addresses, no passwords, no raw blobs)

import { pathToFileURL } from 'node:url';
import { createGuardedPool } from '../client.mjs';
import { defaultTestDatabaseUrl } from '../guard.mjs';
import { exportAnonymizedBundle } from './export_anonymized.mjs';

export async function verifyDrillDatabase(pool, bundle = exportAnonymizedBundle()) {
  const checks = [];
  const assertCheck = (name, ok, details) => {
    checks.push({ name, ok: Boolean(ok), details });
  };

  // 1. Row count reconciliation
  const tableCounts = {};
  const targets = [
    ['users', bundle.data.users.length],
    ['account_claims', bundle.data.account_claims.length],
    ['sale_listings', bundle.data.sale_listings.length],
    ['sale_inquiries', bundle.data.sale_inquiries.length],
    ['financing_rounds', bundle.data.financing_rounds.length],
    ['round_subscriptions', bundle.data.round_subscriptions.length],
    ['payment_receipts', bundle.data.payment_receipts.length],
    ['revenue_share_months', bundle.data.share_months.length],
    ['revenue_share_lines', bundle.data.share_lines.length],
  ];

  for (const [table, expected] of targets) {
    const { rows } = await pool.query(`SELECT COUNT(*)::int AS cnt FROM ${table}`);
    const actual = rows[0].cnt;
    tableCounts[table] = { expected, actual };
    assertCheck(`row_count:${table}`, actual === expected, { expected, actual });
  }

  const expectedDeals = bundle.data.sale_inquiries.length + bundle.data.round_subscriptions.length;
  const dealsCnt = (await pool.query('SELECT COUNT(*)::int AS cnt FROM deals')).rows[0].cnt;
  tableCounts.deals = { expected: expectedDeals, actual: dealsCnt };
  assertCheck('row_count:deals', dealsCnt === expectedDeals, { expected: expectedDeals, actual: dealsCnt });

  const evCnt = (await pool.query('SELECT COUNT(*)::int AS cnt FROM evidence_records')).rows[0].cnt;
  tableCounts.evidence_records = { expected: bundle.data.payment_receipts.length, actual: evCnt };
  assertCheck('row_count:evidence_records', evCnt === bundle.data.payment_receipts.length, {
    expected: bundle.data.payment_receipts.length,
    actual: evCnt,
  });

  // 2. Foreign key constraint validation & orphan checks
  const unvalidatedFks = await pool.query(
    `SELECT conname FROM pg_constraint WHERE contype = 'f' AND NOT convalidated`
  );
  assertCheck('fk_all_constraints_validated', unvalidatedFks.rowCount === 0, {
    unvalidated_count: unvalidatedFks.rowCount,
  });

  const orphanChecks = [
    [
      'orphan_receipts_without_deal_or_evidence',
      `SELECT COUNT(*)::int AS cnt FROM payment_receipts p
         LEFT JOIN deals d ON d.id = p.deal_id AND d.deal_no = p.deal_no
         LEFT JOIN evidence_records e ON e.id = p.evidence_record_id AND e.deal_id = p.deal_id
        WHERE d.id IS NULL OR e.id IS NULL`,
    ],
    [
      'orphan_reputation_without_matching_evidence_and_deal',
      `SELECT COUNT(*)::int AS cnt FROM reputation_entries r
         LEFT JOIN evidence_records e ON e.id = r.evidence_record_id
               AND e.deal_id = r.deal_id AND e.deal_no = r.deal_no
               AND e.content_sha256 = r.evidence_sha256
        WHERE e.id IS NULL`,
    ],
    [
      'orphan_subscriptions_without_round',
      `SELECT COUNT(*)::int AS cnt FROM round_subscriptions s
         LEFT JOIN financing_rounds r ON r.id = s.round_id
        WHERE r.id IS NULL`,
    ],
  ];
  for (const [name, sql] of orphanChecks) {
    const cnt = (await pool.query(sql)).rows[0].cnt;
    assertCheck(name, cnt === 0, { orphan_count: cnt });
  }

  // 3. Key field invariants (USD-only, positive cents, deal_no format)
  const nonUsd = (
    await pool.query(
      `SELECT (
         (SELECT COUNT(*) FROM sale_listings WHERE currency <> 'USD') +
         (SELECT COUNT(*) FROM buyer_demands WHERE currency <> 'USD') +
         (SELECT COUNT(*) FROM financing_rounds WHERE currency <> 'USD') +
         (SELECT COUNT(*) FROM deals WHERE currency <> 'USD')
       )::int AS cnt`
    )
  ).rows[0].cnt;
  assertCheck('currency_usd_only_no_ai_usd', nonUsd === 0, { non_usd_rows: nonUsd });

  const badAmounts = (
    await pool.query(
      `SELECT (
         (SELECT COUNT(*) FROM sale_listings WHERE asking_cents <= 0 OR mrr_cents < 0) +
         (SELECT COUNT(*) FROM financing_rounds WHERE valuation_cents <= 0 OR allocation_cents <= 0) +
         (SELECT COUNT(*) FROM round_subscriptions WHERE amount_cents <= 0 OR confirmed_cents > amount_cents) +
         (SELECT COUNT(*) FROM payment_receipts WHERE amount_cents <= 0)
       )::int AS cnt`
    )
  ).rows[0].cnt;
  assertCheck('key_numeric_fields_valid', badAmounts === 0, { invalid_rows: badAmounts });

  const auditCount = (await pool.query('SELECT COUNT(*)::int AS cnt FROM audit_events')).rows[0].cnt;
  assertCheck('audit_events_populated', auditCount >= expectedDeals, { audit_events: auditCount, expected_min: expectedDeals });

  // 4. Zero-PII leakage check
  const piiViolations = (
    await pool.query(
      `SELECT (
         (SELECT COUNT(*) FROM users WHERE email NOT LIKE '%@redacted.loka.test' OR password_hash IS NOT NULL OR password_salt IS NOT NULL OR is_redacted = FALSE) +
         (SELECT COUNT(*) FROM sale_inquiries WHERE contact_email NOT LIKE '%@redacted.loka.test') +
         (SELECT COUNT(*) FROM payment_receipts WHERE content_b64 IS NOT NULL)
       )::int AS cnt`
    )
  ).rows[0].cnt;
  assertCheck('zero_pii_leakage', piiViolations === 0, { pii_violations: piiViolations });

  const allPassed = checks.every((c) => c.ok);
  return {
    ok: allPassed,
    target: pool.lokaTarget.maskedUrl,
    table_counts: tableCounts,
    checks,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const pool = createGuardedPool(defaultTestDatabaseUrl());
  try {
    const result = await verifyDrillDatabase(pool);
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
