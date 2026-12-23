import pg from 'pg';
import { assertSafeLocalTestDatabase, defaultTestDatabaseUrl } from './guard.mjs';

const { Pool } = pg;

// Return BIGINT (OID 20) as JS Number when within safe integer range, otherwise string.
pg.types.setTypeParser(20, (val) => {
  const n = Number(val);
  return Number.isSafeInteger(n) ? n : val;
});

/**
 * Create a guarded PostgreSQL Pool that refuses production/cloud targets by default.
 */
export function createGuardedPool(connectionString = defaultTestDatabaseUrl(), options = {}) {
  const target = assertSafeLocalTestDatabase(connectionString, options);
  const pool = new Pool({
    connectionString,
    max: options.max ?? 10,
    idleTimeoutMillis: options.idleTimeoutMillis ?? 10_000,
    connectionTimeoutMillis: options.connectionTimeoutMillis ?? 5_000,
    application_name: options.applicationName ?? 'loka-exchange-storage-local',
  });
  pool.lokaTarget = target;
  return pool;
}

/**
 * Run a callback inside a single PostgreSQL transaction (BEGIN ... COMMIT/ROLLBACK).
 */
export async function withTransaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // preserve original error
    }
    throw err;
  } finally {
    client.release();
  }
}
