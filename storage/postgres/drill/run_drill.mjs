#!/usr/bin/env node
// Full read-only anonymized migration drill against an isolated PostgreSQL drill database:
// 1) Inspect local .demo.sqlite & .market.sqlite (read-only, zero PII)
// 2) Export deterministically anonymized dataset
// 3) Run import #1 -> record inserted counts
// 4) Run import #2 -> assert 0 new rows (strict idempotency)
// 5) Run full row-count, FK, key-field, and zero-PII verification

import { pathToFileURL } from 'node:url';
import { createGuardedPool } from '../client.mjs';
import { ensureDatabase, ensureUp } from '../docker-pg.mjs';
import { exportAnonymizedBundle } from './export_anonymized.mjs';
import { importAnonymizedBundle } from './import_postgres.mjs';
import { verifyDrillDatabase } from './verify.mjs';

export async function runFullDrill({ dbName = 'loka_exchange_drill' } = {}) {
  const pgInfo = ensureUp();
  ensureDatabase(dbName);

  const drillUrl = pgInfo.url.replace(/\/[^/]+$/, `/${dbName}`);
  const pool = createGuardedPool(drillUrl);
  try {
    const bundle = exportAnonymizedBundle();
    const run1 = await importAnonymizedBundle(pool, bundle);
    const run2 = await importAnonymizedBundle(pool, bundle);
    const run2TotalInserted = Object.values(run2.inserted).reduce((a, b) => a + b, 0);
    const verification = await verifyDrillDatabase(pool, bundle);

    return {
      ok: verification.ok && run2TotalInserted === 0,
      target: pool.lokaTarget.maskedUrl,
      source_counts: bundle.source_counts,
      run1_inserted: run1.inserted,
      run2_inserted: run2.inserted,
      idempotent_second_run_zero_inserts: run2TotalInserted === 0,
      verification,
    };
  } finally {
    await pool.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const result = await runFullDrill();
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}
