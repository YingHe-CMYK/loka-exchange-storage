#!/usr/bin/env node
// Idempotent PostgreSQL migration runner for storage/postgres/migrations/*.sql.
// Uses SHA-256 checksums to detect drift and refuses production DB targets by default.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createGuardedPool, withTransaction } from './client.mjs';
import { defaultTestDatabaseUrl } from './guard.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = join(HERE, 'migrations');

export async function runMigrations(pool, migrationsDir = MIGRATIONS_DIR) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      sha256 TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const applied = [];
  const skipped = [];

  for (const file of files) {
    const sql = readFileSync(join(migrationsDir, file), 'utf8');
    const sha256 = createHash('sha256').update(sql).digest('hex');

    const existing = await pool.query(
      'SELECT filename, sha256 FROM schema_migrations WHERE filename = $1',
      [file]
    );
    if (existing.rowCount > 0) {
      if (existing.rows[0].sha256 !== sha256) {
        throw new Error(
          `Migration checksum mismatch for ${file}: expected ${existing.rows[0].sha256}, found ${sha256}`
        );
      }
      skipped.push(file);
      continue;
    }

    await withTransaction(pool, async (client) => {
      await client.query(sql);
      await client.query(
        'INSERT INTO schema_migrations (filename, sha256) VALUES ($1, $2)',
        [file, sha256]
      );
    });
    applied.push(file);
  }

  return { applied, skipped, total: files.length };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const pool = createGuardedPool(defaultTestDatabaseUrl());
  try {
    const result = await runMigrations(pool);
    console.log(JSON.stringify({ target: pool.lokaTarget.maskedUrl, ...result }, null, 2));
  } finally {
    await pool.end();
  }
}
