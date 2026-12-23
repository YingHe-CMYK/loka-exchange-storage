import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { dropDatabase, ensureUp } from '../postgres/docker-pg.mjs';
import { PROJECT_ROOT, inspectLocalSqliteSources } from '../postgres/drill/inspect.mjs';
import { runFullDrill } from '../postgres/drill/run_drill.mjs';

const DRILL_TEST_DB = 'loka_exchange_drill_test';

test('read-only inspector reports schema & counts without printing PII', () => {
  const report = inspectLocalSqliteSources();
  assert.equal(report.pii_printed, false);
  assert.equal(report.sources.demo.read_only, true);
  assert.equal(report.sources.market.read_only, true);
  assert.ok(report.sources.demo.table_count >= 10);
  assert.ok(report.sources.market.table_count >= 8);

  const serialized = JSON.stringify(report);
  // Ensure no email addresses leaked into inspection report
  assert.equal(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(serialized), false);
});

test('full anonymized migration drill is read-only, idempotent across repeat runs, FK-clean, and zero-PII', async () => {
  const demoPath = join(PROJECT_ROOT, '.demo.sqlite');
  const marketPath = join(PROJECT_ROOT, '.market.sqlite');
  const beforeDemo = statSync(demoPath);
  const beforeMarket = statSync(marketPath);

  ensureUp();
  dropDatabase(DRILL_TEST_DB);

  const result = await runFullDrill({ dbName: DRILL_TEST_DB });
  assert.equal(result.ok, true, JSON.stringify(result, null, 2));
  assert.equal(result.idempotent_second_run_zero_inserts, true);
  assert.equal(result.verification.ok, true);

  // Confirm every single verification check passed
  for (const check of result.verification.checks) {
    assert.equal(check.ok, true, `Failed check ${check.name}: ${JSON.stringify(check.details)}`);
  }

  // Confirm source SQLite files were strictly untouched (read-only)
  const afterDemo = statSync(demoPath);
  const afterMarket = statSync(marketPath);
  assert.equal(afterDemo.mtimeMs, beforeDemo.mtimeMs);
  assert.equal(afterDemo.size, beforeDemo.size);
  assert.equal(afterMarket.mtimeMs, beforeMarket.mtimeMs);
  assert.equal(afterMarket.size, beforeMarket.size);
});
