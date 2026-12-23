import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { UnsafeDatabaseTargetError, assertSafeCloudStagingDatabase } from '../postgres/guard.mjs';
import { CONTAINER_NAME, PG_PORT, PG_USER, dropDatabase, ensureDatabase, ensureUp } from '../postgres/docker-pg.mjs';
import { createGuardedPool } from '../postgres/client.mjs';
import { runMigrations } from '../postgres/migrate.mjs';
import { createSession, ensureUser } from '../api/auth.mjs';
import worker from '../cloudflare/worker-entry.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const INIT_ROLES_SQL = readFileSync(join(HERE, '../postgres/init_roles.sql'), 'utf8');
const TEST_DB = 'loka_cloud_staging_test';

test('cloud staging guard requires explicit staging flags, allowlisted host, staging DB name, and TLS', () => {
  const validNeon = 'postgresql://loka_app_rw:pw@ep-cool-sky-123.us-east-1.aws.neon.tech/loka_exchange_staging?sslmode=require';

  // Refused without explicit flags
  assert.throws(() => assertSafeCloudStagingDatabase(validNeon, { env: {} }), UnsafeDatabaseTargetError);

  // Refused when NODE_ENV=production
  assert.throws(
    () => assertSafeCloudStagingDatabase(validNeon, { env: { NODE_ENV: 'production', LOKA_ENV: 'staging', LOKA_ALLOW_CLOUD_STAGING: '1' } }),
    UnsafeDatabaseTargetError
  );

  // Refused without TLS sslmode
  assert.throws(
    () =>
      assertSafeCloudStagingDatabase('postgresql://u:p@ep-abc.neon.tech/loka_exchange_staging', {
        env: { LOKA_ENV: 'staging', LOKA_ALLOW_CLOUD_STAGING: '1' },
      }),
    UnsafeDatabaseTargetError
  );

  // Refused for production-named host or DB
  assert.throws(
    () =>
      assertSafeCloudStagingDatabase('postgresql://u:p@ep-prod.neon.tech/loka_exchange_staging?sslmode=require', {
        env: { LOKA_ENV: 'staging', LOKA_ALLOW_CLOUD_STAGING: '1' },
      }),
    UnsafeDatabaseTargetError
  );
  assert.throws(
    () =>
      assertSafeCloudStagingDatabase('postgresql://u:p@ep-abc.neon.tech/loka_exchange?sslmode=require', {
        env: { LOKA_ENV: 'staging', LOKA_ALLOW_CLOUD_STAGING: '1' },
      }),
    UnsafeDatabaseTargetError
  );

  // Accepted with all required staging guards
  const ok = assertSafeCloudStagingDatabase(validNeon, {
    env: { LOKA_ENV: 'staging', LOKA_ALLOW_CLOUD_STAGING: '1' },
  });
  assert.equal(ok.database, 'loka_exchange_staging');
  assert.equal(ok.sslMode, 'require');
  assert.ok(!ok.maskedUrl.includes(':pw@'));
});

test('init_roles.sql enforces least-privilege PostgreSQL permissions & Cloudflare Worker Hyperdrive entry works end-to-end', async (t) => {
  const pgInfo = ensureUp();
  dropDatabase(TEST_DB);
  ensureDatabase(TEST_DB);

  const adminUrl = pgInfo.url.replace(/\/[^/]+$/, `/${TEST_DB}`);
  const adminPool = createGuardedPool(adminUrl);
  await runMigrations(adminPool);

  // Apply init_roles.sql via docker psql with ephemeral test passwords
  const appPw = 'app_rw_local_test_pw';
  const auditPw = 'audit_ro_local_test_pw';
  const migPw = 'migrator_local_test_pw';
  execFileSync(
    'docker',
    [
      'exec', '-i', CONTAINER_NAME, 'psql',
      '-U', PG_USER, '-d', TEST_DB,
      '-v', 'ON_ERROR_STOP=1',
      '-v', `migrator_pw=${migPw}`,
      '-v', `app_pw=${appPw}`,
      '-v', `audit_pw=${auditPw}`,
    ],
    { input: INIT_ROLES_SQL, encoding: 'utf8' }
  );

  const appUrl = `postgresql://loka_app_rw:${appPw}@127.0.0.1:${PG_PORT}/${TEST_DB}`;
  const auditUrl = `postgresql://loka_audit_ro:${auditPw}@127.0.0.1:${PG_PORT}/${TEST_DB}`;

  const appPool = new pg.Pool({ connectionString: appUrl, max: 3 });
  const auditPool = new pg.Pool({ connectionString: auditUrl, max: 2 });
  t.after(async () => {
    await appPool.end();
    await auditPool.end();
    await adminPool.end();
  });

  // Seed user & session using the restricted loka_app_rw role (proves runtime works without superuser!)
  const user = await ensureUser(appPool, { email: 'worker-user@loka.test', displayName: 'Worker User' });
  const sess = await createSession(appPool, { userId: user.id });

  // Verify PostgreSQL permission layer blocks destructive / tamper actions for loka_app_rw
  await assert.rejects(() => appPool.query('DROP TABLE users'), /must be owner|permission denied/i);
  await assert.rejects(() => appPool.query('DELETE FROM audit_events'), /permission denied/i);
  await assert.rejects(() => appPool.query("UPDATE audit_events SET action = 'x'"), /permission denied/i);
  await assert.rejects(() => appPool.query('DELETE FROM ai_usd_ledger_lines'), /permission denied/i);
  await assert.rejects(() => appPool.query('DELETE FROM reputation_entries'), /permission denied/i);

  // Verify loka_audit_ro can read audit_events & deals, but CANNOT read user_pii_vault
  const auditRead = await auditPool.query('SELECT COUNT(*)::int AS cnt FROM audit_events');
  assert.ok(auditRead.rows[0].cnt >= 1);
  await assert.rejects(() => auditPool.query('SELECT * FROM user_pii_vault'), /permission denied/i);

  // Exercise Cloudflare Worker entry (worker-entry.mjs) with simulated Hyperdrive & Worker Secrets
  const workerEnv = {
    LOKA_ENV: 'staging',
    LOKA_PII_KEY_VERSION: 'stg-v1',
    LOKA_PII_MASTER_KEY: randomBytes(32).toString('hex'),
    LOKA_BLIND_INDEX_KEY: randomBytes(32).toString('hex'),
    HYPERDRIVE: { connectionString: appUrl },
  };
  const pending = [];
  const ctx = { waitUntil: (p) => pending.push(p) };

  // 1) /health
  const healthRes = await worker.fetch(new Request('https://staging-storage.loka.test/health'), workerEnv, ctx);
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get('X-Content-Type-Options'), 'nosniff');
  const healthBody = await healthRes.json();
  assert.equal(healthBody.ok, true);
  assert.equal(healthBody.database, TEST_DB);
  assert.equal(healthBody.ai_usd_mode, 'sandbox');

  // 2) Encrypted PII vault write + read through Cloudflare Worker using Worker env master key
  const vaultWrite = await worker.fetch(
    new Request(`https://staging-storage.loka.test/api/v2/users/${user.id}/vault`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${sess.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ legal_name: 'Staging LP Entity', fund_name: 'Loka Staging Fund' }),
    }),
    workerEnv,
    ctx
  );
  assert.equal(vaultWrite.status, 200);
  assert.equal((await vaultWrite.json()).key_version, 'stg-v1');

  const vaultRead = await worker.fetch(
    new Request(`https://staging-storage.loka.test/api/v2/users/${user.id}/vault`, {
      headers: { Authorization: `Bearer ${sess.token}` },
    }),
    workerEnv,
    ctx
  );
  assert.equal(vaultRead.status, 200);
  assert.equal((await vaultRead.json()).data.fund_name, 'Loka Staging Fund');

  await Promise.all(pending);
});
