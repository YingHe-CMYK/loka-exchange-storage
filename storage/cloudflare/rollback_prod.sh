#!/usr/bin/env bash
# Emergency Rollback Script for Loka Exchange Production STORAGE Integration.
# Defaults to --dry-run (prints exact rollback actions without modifying production).
# Pass --execute to perform rollback, or --worker to roll back loka-exchange-storage-prod.
#
# Never drops or modifies data in Neon PostgreSQL (loka_exchange_prod).
#
# Usage:
#   ./storage/cloudflare/rollback_prod.sh                           # Dry-run check (safe)
#   ./storage/cloudflare/rollback_prod.sh --execute                 # Roll back Pages to pre-STORAGE deployment
#   ./storage/cloudflare/rollback_prod.sh --execute --target <ID>   # Roll back Pages to specific deployment ID
#   ./storage/cloudflare/rollback_prod.sh --execute --worker        # Roll back loka-exchange-storage-prod Worker

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
PAGES_PROJECT="loka-round-exchange"
PRE_STORAGE_DEPLOYMENT_ID="3b5b565a-6da7-4aea-ae5f-20cefe12d089"
PROD_ORIGIN="https://exchange.loka.cash"

EXECUTE=0
ROLLBACK_WORKER=0
TARGET_ID="$PRE_STORAGE_DEPLOYMENT_ID"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --execute) EXECUTE=1; shift ;;
    --worker)  ROLLBACK_WORKER=1; shift ;;
    --target)  TARGET_ID="${2:?Missing deployment ID}"; shift 2 ;;
    --dry-run) EXECUTE=0; shift ;;
    -h|--help)
      sed -n '2,14p' "$0"
      exit 0
      ;;
    *) echo "Unknown flag: $1" >&2; exit 1 ;;
  esac
done

WRANGLER_BIN="${WRANGLER_BIN:-}"
if [[ -z "$WRANGLER_BIN" ]]; then
  if command -v wrangler >/dev/null 2>&1; then
    WRANGLER_BIN="$(command -v wrangler)"
  elif [[ -x "$ROOT_DIR/../../node_modules/.bin/wrangler" ]]; then
    WRANGLER_BIN="$ROOT_DIR/../../node_modules/.bin/wrangler"
  else
    WRANGLER_BIN="npx wrangler"
  fi
fi

echo "=== Loka Production Rollback Plan ==="
echo "Mode:                    $([[ $EXECUTE -eq 1 ]] && echo 'EXECUTE (LIVE)' || echo 'DRY-RUN (safe preview)')"
echo "Pages Project:           $PAGES_PROJECT ($PROD_ORIGIN)"
echo "Target Pages Deployment: $TARGET_ID (pre-STORAGE pure D1 baseline)"
echo "Rollback Storage Worker: $([[ $ROLLBACK_WORKER -eq 1 ]] && echo 'YES' || echo 'NO (pass --worker to also roll back Worker)')"
echo "Neon DB Impact:          NONE (loka_exchange_prod data & audit_events remain intact)"
echo ""

if [[ $EXECUTE -eq 0 ]]; then
  echo "[DRY-RUN] Checking current production status..."
  curl -fsS "$PROD_ORIGIN/api/storage/health" 2>/dev/null || echo "(storage health unreachable)"
  echo ""
  echo "[DRY-RUN] To execute Pages rollback to pre-STORAGE deployment ($TARGET_ID):"
  echo "  Option A (CLI with CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID):"
  echo "    curl -X POST \"https://api.cloudflare.com/client/v4/accounts/\$CLOUDFLARE_ACCOUNT_ID/pages/projects/$PAGES_PROJECT/deployments/$TARGET_ID/rollback\" \\"
  echo "      -H \"Authorization: Bearer \$CLOUDFLARE_API_TOKEN\""
  echo "  Option B (Re-deploy clean Pages config without STORAGE binding):"
  echo "    ./storage/cloudflare/rollback_prod.sh --execute"
  echo "  Option C (Instant hot kill-switch without redeploy):"
  echo "    Set environment variable STORAGE_DISABLED=1 on Cloudflare Pages project '$PAGES_PROJECT'."
  exit 0
fi

if [[ $ROLLBACK_WORKER -eq 1 ]]; then
  echo "==> Rolling back Worker loka-exchange-storage-prod..."
  $WRANGLER_BIN rollback --config "$SCRIPT_DIR/wrangler.prod.jsonc" --yes
fi

# Roll back Pages either via Cloudflare API (if token+account set) or by deploying a clean pre-STORAGE Pages bundle
if [[ -n "${CLOUDFLARE_API_TOKEN:-}" && -n "${CLOUDFLARE_ACCOUNT_ID:-}" ]]; then
  echo "==> Triggering Cloudflare Pages instant rollback to deployment $TARGET_ID..."
  curl -fsS -X POST \
    "https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/pages/projects/${PAGES_PROJECT}/deployments/${TARGET_ID}/rollback" \
    -H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN}" \
    -H "Content-Type: application/json"
  echo ""
else
  echo "==> Re-deploying $PAGES_PROJECT with STORAGE binding removed (using logged-in wrangler)..."
  TMP_DIR="$(mktemp -d /tmp/loka-pages-rollback-XXXXXX)"
  trap 'rm -rf "$TMP_DIR"' EXIT
  cp -R "$ROOT_DIR/deploy/pages/public" "$TMP_DIR/public"
  cat > "$TMP_DIR/wrangler.jsonc" <<'JSON'
{"name":"loka-round-exchange","pages_build_output_dir":"./public","compatibility_date":"2026-05-01","services":[{"binding":"EXCHANGE","service":"loka-round-exchange"},{"binding":"ALERTS","service":"loka-exchange-match-alerts"}]}
JSON
  (cd "$TMP_DIR" && $WRANGLER_BIN pages deploy ./public --project-name="$PAGES_PROJECT" --branch=main --commit-dirty=true)
fi

echo "==> Post-rollback verification on $PROD_ORIGIN..."
HOME_CODE="$(curl -s -o /dev/null -w '%{http_code}' "$PROD_ORIGIN/")"
DISC_CODE="$(curl -s -o /dev/null -w '%{http_code}' "$PROD_ORIGIN/api/discovery")"
HEALTH_CODE="$(curl -s -o /dev/null -w '%{http_code}' "$PROD_ORIGIN/api/storage/health")"
echo "  GET /                  -> HTTP $HOME_CODE (expected 200)"
echo "  GET /api/discovery     -> HTTP $DISC_CODE (expected 200)"
echo "  GET /api/storage/health-> HTTP $HEALTH_CODE (expected 404 or 503 after rollback)"
