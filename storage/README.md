# Loka Cash Flow Exchange — PostgreSQL Storage (`storage/`)

Isolated local PostgreSQL 16 storage backend, RBAC/resource authorization layer, unified deal ledger (`deal_no`), evidence-backed reputation ledger, and read-only anonymized SQLite migration drill.

> **Safety Notice**: All scripts enforce `storage/postgres/guard.mjs`, which **refuses production/cloud databases by default**. The AI USD double-entry ledger is gated by `system_feature_flags.ai_usd_mode` (`sandbox` locally, `disabled` in prod templates). Existing `engine/`, `deploy/`, `release/`, `.demo.sqlite`, and `.market.sqlite` files are never modified.

## Directory Layout

- `postgres/guard.mjs` — Production-refusal DB URL guardrail & credential masker.
- `postgres/client.mjs` — Guarded `pg` pool & transaction helper.
- `postgres/docker-pg.mjs` — Isolated `postgres:16-alpine` Docker test container manager (`127.0.0.1:55432`, `tmpfs`).
- `postgres/migrate.mjs` — Checksummed, idempotent SQL migration runner.
- `postgres/migrations/`
  - `0001_identity_rbac.sql` — Users, roles, permissions, hashed sessions, legacy `account_claims`, `staff_operators`.
  - `0002_listings_rounds_and_demands.sql` — Listings, inquiries, buyer demands, financing rounds, subscriptions, revenue share, candidate view.
  - `0003_unified_deals_evidence_audit.sql` — Unified `deals` (`deal_no`), `deal_matches`, `deal_confirmations`, reviews/orders/disclosures, `evidence_records`, `payment_receipts`, append-only `audit_events`, invalidation triggers.
  - `0004_reputation_ledger.sql` — Append-only evidence-backed `reputation_entries`, views (`v_user_reputation_summary`, `v_deal_dossier`), migration tracking tables.
  - `0005_user_pii_vault_and_full_archive.sql` — AES-256-GCM encrypted `user_pii_vault`, `user_profile_records`, append-only `deal_artifacts`.
  - `0006_ai_usd_double_entry_ledger.sql` — Feature-flagged double-entry AI USD ledger (`ai_usd_accounts`, `ai_usd_journal_entries`, `ai_usd_ledger_lines`) + `v_user_reputation_tiers` escrow limits.
- `postgres/drill/`
  - `inspect.mjs` — Strictly read-only `.demo.sqlite` & `.market.sqlite` schema/range inspector (zero PII output).
  - `export_anonymized.mjs` — Deterministic HMAC PII anonymizer.
  - `import_postgres.mjs` — Idempotent PostgreSQL importer.
  - `verify.mjs` — Post-import row-count, FK, key-field, and zero-PII verifier.
  - `run_drill.mjs` — Full double-run idempotency drill orchestrator.
- `api/`
  - `crypto.mjs` — AES-256-GCM field-level encryption & HMAC blind indexing.
  - `vault.mjs` — Encrypted user PII vault, user 360° archive, append-only deal artifacts.
  - `ai-usd.mjs` — Double-entry AI USD escrow/settlement ledger with reputation tier limits & kill-switch.
  - `errors.mjs` — Validation helpers, currency checks, `deal_no` generator, whole-business filter parity.
  - `audit.mjs` — Append-only audit writer & staff query helper.
  - `auth.mjs` — Server-side identity, session hashing, RBAC checks, `account_claims` ownership resolver.
  - `reputation.mjs` — Evidence-backed reputation posting & governance reversal.
  - `deals.mjs` — Compatible listings/briefs/introductions/disclosures + unified deal dossier service.
  - `compat-router.mjs` — `/api/rounds/*` compatibility router + `/api/v2/{deals,evidence,reputation,audit}` endpoints.
  - `server.mjs` — Local-only HTTP test server (`127.0.0.1`).
- `tests/` — Guard, end-to-end PostgreSQL RBAC/deal/reputation/audit, and migration drill tests.
- `docs/POSTGRES_STORAGE_RUNBOOK.md` — Full data mapping, RBAC matrix, secrets, backup/restore, and rollback runbook.

## Quick Local Verification Commands

```bash
cd storage
npm install
npm run pg:up          # Start isolated postgres:16-alpine on 127.0.0.1:55432
npm run migrate        # Apply migrations idempotently
npm run drill:inspect  # Read-only inspection of .demo.sqlite & .market.sqlite (no PII)
npm run drill:run      # Full anonymized read-only export + 2x idempotent import + verification
npm test               # Run all automated guard, API/RBAC/reputation & migration drill tests
npm run pg:down        # Tear down isolated test container when finished
```
