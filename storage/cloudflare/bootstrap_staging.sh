#!/usr/bin/env bash
# Guided 3-minute Staging bootstrap for Neon PostgreSQL + Cloudflare Hyperdrive.
# NEVER run against a production database or production Cloudflare Worker.
#
# Prerequisites (supplied by you when you explicitly authorize Staging creation):
#   export LOKA_ENV=staging
#   export LOKA_ALLOW_CLOUD_STAGING=1
#   export NEON_ADMIN_STAGING_URL="postgresql://<admin>:<pw>@<ep>.neon.tech/loka_exchange_staging?sslmode=require"
#   export NEON_APP_STAGING_URL="postgresql://loka_app_rw:<app_pw>@<ep>.neon.tech/loka_exchange_staging?sslmode=require"

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
STORAGE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

if [[ "${LOKA_ENV:-}" != "staging" || "${LOKA_ALLOW_CLOUD_STAGING:-}" != "1" ]]; then
  echo "Refused: set LOKA_ENV=staging and LOKA_ALLOW_CLOUD_STAGING=1 explicitly." >&2
  exit 1
fi

if [[ -z "${NEON_ADMIN_STAGING_URL:-}" ]]; then
  echo "Missing NEON_ADMIN_STAGING_URL (must point to a *_staging Neon database with sslmode=require)." >&2
  exit 1
fi

echo "==> 1. Validating Neon Staging URL through guard.mjs (refuses production/non-TLS)..."
node -e "
import('$STORAGE_DIR/postgres/guard.mjs').then(({ assertSafeCloudStagingDatabase }) => {
  const info = assertSafeCloudStagingDatabase(process.env.NEON_ADMIN_STAGING_URL);
  console.log('Validated staging target:', info.maskedUrl, 'sslMode=' + info.sslMode);
});
"

echo "==> 2. Applying idempotent PostgreSQL migrations 0001..0006 to Staging DB..."
node -e "
import pg from 'pg';
import { assertSafeCloudStagingDatabase } from '$STORAGE_DIR/postgres/guard.mjs';
import { runMigrations } from '$STORAGE_DIR/postgres/migrate.mjs';

assertSafeCloudStagingDatabase(process.env.NEON_ADMIN_STAGING_URL);
const pool = new pg.Pool({ connectionString: process.env.NEON_ADMIN_STAGING_URL, max: 2 });
try {
  const res = await runMigrations(pool);
  console.log('Migrations:', JSON.stringify(res));
} finally {
  await pool.end();
}
"

echo "==> 3. Generating fresh 32-byte Staging AES-256-GCM & Blind Index keys..."
PII_KEY="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
BLIND_KEY="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"

echo "==> 4. Pushing encrypted secrets to isolated Staging Worker (loka-exchange-storage-staging)..."
printf '%s' "$PII_KEY" | npx wrangler secret put LOKA_PII_MASTER_KEY --config "$SCRIPT_DIR/wrangler.staging.jsonc"
printf '%s' "$BLIND_KEY" | npx wrangler secret put LOKA_BLIND_INDEX_KEY --config "$SCRIPT_DIR/wrangler.staging.jsonc"

echo ""
echo "Next manual confirmation steps (printed only, not executed automatically):"
echo "  a) Run init_roles.sql on Neon Staging with strong generated passwords for loka_migrator / loka_app_rw / loka_audit_ro"
echo "  b) Create Hyperdrive binding pointing to loka_app_rw:"
echo "       npx wrangler hyperdrive create loka-exchange-staging --connection-string=\"\$NEON_APP_STAGING_URL\""
echo "  c) Put the returned Hyperdrive ID into storage/cloudflare/wrangler.staging.jsonc"
echo "  d) Deploy isolated Staging Worker:"
echo "       npx wrangler deploy --config storage/cloudflare/wrangler.staging.jsonc"
