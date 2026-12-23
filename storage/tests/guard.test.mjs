import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UnsafeDatabaseTargetError,
  assertSafeLocalTestDatabase,
  maskConnectionString,
} from '../postgres/guard.mjs';

test('guard accepts local loopback *_test, *_drill, and *_local databases', () => {
  for (const url of [
    'postgresql://loka_test:secret@127.0.0.1:55432/loka_exchange_test',
    'postgres://dev:pw@localhost:5432/loka_exchange_drill',
    'postgresql://dev:pw@[::1]:5432/loka_local',
  ]) {
    const info = assertSafeLocalTestDatabase(url, { env: { NODE_ENV: 'test' } });
    assert.ok(info.database.endsWith('_test') || info.database.endsWith('_drill') || info.database.endsWith('_local'));
    assert.ok(!info.maskedUrl.includes('secret') && !info.maskedUrl.includes('pw'));
  }
});

test('guard refuses production environments, cloud hosts, and non-test DB names by default', () => {
  const forbiddenUrls = [
    '',
    'https://127.0.0.1:5432/loka_exchange_test',
    'postgresql://u:p@db.neon.tech:5432/loka_exchange_test',
    'postgresql://u:p@aws-0-us-east-1.pooler.supabase.com:6543/loka_exchange_test',
    'postgresql://u:p@my-db.rds.amazonaws.com:5432/loka_exchange_test',
    'postgresql://u:p@db.loka.cash:5432/loka_exchange_test',
    'postgresql://u:p@10.0.0.5:5432/loka_exchange_test',
    'postgresql://u:p@127.0.0.1:5432/postgres',
    'postgresql://u:p@127.0.0.1:5432/loka_exchange',
    'postgresql://u:p@127.0.0.1:5432/loka_production_test',
    'postgresql://u:p@127.0.0.1:5432/loka_live_drill',
  ];

  for (const url of forbiddenUrls) {
    assert.throws(
      () => assertSafeLocalTestDatabase(url, { env: { NODE_ENV: 'test' } }),
      UnsafeDatabaseTargetError,
      `Expected refusal for ${url}`
    );
  }

  for (const envKey of ['NODE_ENV', 'LOKA_ENV', 'APP_ENV', 'CLOUDFLARE_ENV']) {
    assert.throws(
      () =>
        assertSafeLocalTestDatabase(
          'postgresql://u:p@127.0.0.1:55432/loka_exchange_test',
          { env: { [envKey]: 'production' } }
        ),
      UnsafeDatabaseTargetError
    );
  }
});

test('maskConnectionString strips credentials cleanly', () => {
  const masked = maskConnectionString('postgresql://alice:supersecret123@127.0.0.1:55432/loka_exchange_test');
  assert.equal(masked, 'postgresql://alice:***@127.0.0.1:55432/loka_exchange_test');
  assert.ok(!masked.includes('supersecret123'));
});
