# Loka Cash Flow Exchange — PostgreSQL Storage & Migration Runbook

> **Scope & Safety Boundary**
> - Local isolated implementation & migration drill only (`postgres:16-alpine` bound strictly to `127.0.0.1:55432`).
> - **AI USD Double-Entry Ledger (`0006_ai_usd_double_entry_ledger.sql`)**: built as an append-only, zero-sum accounting ledger behind an admin kill-switch (`system_feature_flags.ai_usd_mode`: `'disabled' | 'sandbox' | 'enabled'`). Local test DBs default to `'sandbox'`; production templates MUST start as `'disabled'` until legal/custody sign-off.
> - **No cloud database provisioned, no Cloudflare production bindings modified, no deployment executed.**
> - **Production-refusal guardrail (`storage/postgres/guard.mjs`)**: refuses any non-loopback host, cloud DB domain, non-test database name, or `NODE_ENV/LOKA_ENV/APP_ENV/CLOUDFLARE_ENV=production` by default.

---

## 1. Architecture Overview

```
Existing Exchange (Unmodified)               New PostgreSQL Backend (storage/)
──────────────────────────────               ─────────────────────────────────
web/ + deploy/pages/_worker.js               storage/postgres/migrations/
engine/*.mjs + engine/*.sql                    0001_identity_rbac.sql
release/acquisition/*                          0002_listings_rounds_and_demands.sql
.demo.sqlite & .market.sqlite  ──(RO Drill)──▶ 0003_unified_deals_evidence_audit.sql
                                               0004_reputation_ledger.sql
                                             storage/api/
                                               auth.mjs, audit.mjs, deals.mjs,
                                               reputation.mjs, compat-router.mjs, server.mjs
```

### Unified Transaction Number (`deal_no`)
Every match/introduction, direct inquiry, or financing subscription creates a canonical `deals` row with an immutable `deal_no`:
- Live transactions: `DEAL-YYYYMMDD-XXXXXXXX`
- Migrated drill records: `DEAL-MIG-XXXXXXXXXXXX` (deterministic HMAC/SHA-256 key for idempotency)

All lifecycle artifacts attach via foreign keys to both `deal_id` and `deal_no`:
1. **Buyer Demand (`buyer_demands`)** — private acquisition brief + structured 3-filter mandate
2. **Seller Listing (`sale_listings`)** or **Financing Round (`financing_rounds`)**
3. **Match Result (`deal_matches`)** — candidate terms snapshot + mutual consent status
4. **Bilateral Confirmations (`deal_confirmations`)** — explicit per-party consent rows pinned to `terms_digest`
5. **Evidence Records (`evidence_records`)** — seller 3-month payout statements, payment receipts, research reports (`content_sha256` + verification status)
6. **Evidence-Backed Reputation Ledger (`reputation_entries`)** — append-only score deltas requiring a valid `evidence_record_id` on the same `deal_no`
7. **Immutable Audit History (`audit_events`)** — append-only state transitions across all entities (database trigger blocks `UPDATE`/`DELETE`)

---

## 2. Data Mapping (SQLite / D1 → PostgreSQL)

### 2.1 Source Inventory Observed (Read-Only Inspection)

| Source SQLite DB | Table | Observed Rows | Migration Scope | PII Handling in Drill |
|---|---|---:|---|---|
| `.demo.sqlite` | `users` | 238 | Migrated → `users` + `user_roles` | Email → HMAC `anon_<12hex>@redacted.loka.test`; `salt`/`pw`/`profile` dropped (`NULL` / `{"redacted":true}`) |
| `.demo.sqlite` | `sessions` | 239 (0 active) | **Not exported** (ephemeral auth) | Raw tokens never exported |
| `.demo.sqlite` | `codes` | 1 | **Not exported** (ephemeral OTP) | Never exported |
| `.demo.sqlite` | `editions`, `outreach*`, `decision_rooms`, `review_*` | 75 total | **Not exported** (local demo UI/email) | Kept local; excluded from exchange core drill |
| `.market.sqlite` | `account_claims` | 0 | Migrated → `account_claims` | `guest` → HMAC `guest_<16hex>`; `drafts` reduced to count only |
| `.market.sqlite` | `local_sales` (`sale_pages`) | 1 | Migrated → `sale_listings` | Owner → anon user/guest; name/description redacted; USD float → `BIGINT` cents |
| `.market.sqlite` | `local_inquiries` (`sale_inquiries`) | 1 | Migrated → `sale_inquiries` + `deals` (`direct_inquiry`) | Email → anon email; message → `[redacted-inquiry-message len=N]` |
| `.market.sqlite` | `shared_rounds` | 10 | Migrated → `financing_rounds` | `demo-issuer` → `demo-issuer@redacted.loka.test`; amounts → `BIGINT` cents |
| `.market.sqlite` | `subscriptions` | 12 | Migrated → `round_subscriptions` + `deals` (`financing_subscription`) | Investor → anon user/guest; question/instructions redacted; amounts → `BIGINT` cents |
| `.market.sqlite` | `payment_receipts` | 3 | Migrated → `evidence_records` + `payment_receipts` + `reputation_entries` (for verified receipts) | Raw base64 proof dropped (`content_b64 = NULL`); `content_sha256` derived via HMAC; reference → `REF-ANON-...` |
| `.market.sqlite` | `share_months` | 2 | Migrated → `revenue_share_months` | Exact integer cents preserved |
| `.market.sqlite` | `share_lines` | 2 | Migrated → `revenue_share_lines` | Exact integer cents preserved |

### 2.2 Forward-Compatible Engine Tables (`engine/0005..0008` & `release/acquisition/`)

| Legacy SQLite/D1 Table / View | PostgreSQL Target | Key Transformations & Invariants |
|---|---|---|
| `acquisition_sessions` (`release/acquisition/identity.mjs`) | `user_sessions` | Stores `session_hash` (64-hex SHA-256) only; adds `auth_method`, `revoked_at`, `TIMESTAMPTZ` expiry |
| `local_briefs` / `acquisition_briefs` (`0005_introductions.sql`) | `buyer_demands` | `max_price`/`min_mrr` USD float → `BIGINT` cents; partial unique index on active `(buyer_user_id, LOWER(sector), max_price_cents, min_mrr_cents, text)`; `currency = 'USD'` |
| `local_introductions` / `acquisition_introductions` (`0005_introductions.sql`) | `deals` + `deal_matches` + `deal_confirmations` | Unified under `deal_no`; enforces `(status='accepted') = (seller_contact_email IS NOT NULL)`; auto-cancel triggers on listing edit or brief withdrawal append `audit_events` |
| `local_business_sales` & `local_business_candidates` | `v_eligible_business_listings` & `v_business_sale_candidates` | Account-backed active listings only; exact 3-filter matching (`sector`, `asking_cents <= max_price_cents`, `mrr_cents >= min_mrr_cents`) |
| `local_listing_reviews` (`0006_listing_review.sql`) | `listing_reviews` | Exact HTTPS URL syntax/no-query/no-fragment CHECK constraints preserved |
| `local_review_orders` + `local_review_order_events` (`0007_review_orders.sql`) | `review_orders` + `review_order_events` | Linked to optional `deal_id`/`deal_no`; JSONB report; case-insensitive unique `receipt_ref` |
| `local_seller_disclosures` + `local_active_disclosures` (`0008_seller_disclosures.sql`) | `seller_disclosures` + `v_active_disclosures` + `evidence_records` | Linked to `deal_id`/`deal_no`; sharing a statement creates an `evidence_records` row and evidence-backed reputation entry |
| `staff_operation_audit` (`release/acquisition/staff/schema.sql`) | `staff_operation_audit` + `audit_events` | Preserves zero-PII/zero-figures operator journal + `role='finance' <=> action='pay'` CHECK |

---

## 3. Permissions & Server-Side Authorization (RBAC)

### 3.1 Authentication Sources
- **Member sessions**: Bearer token or HttpOnly `__Host-loka_identity` / `loka_demo` cookie hashed via SHA-256 and looked up in `user_sessions` (must be unrevoked, unexpired, and linked to an `active` user).
- **Staff operators**: Authenticated via Cloudflare Access JWT (`release/acquisition/staff/worker.mjs`) mapped to `staff_operators` (`research` or `finance` role; never trusts client headers or roles).
- **Legacy guest claim**: Only the caller's own `__Host-loka_session` cookie may be claimed via `POST /api/rounds/claim-account`, requiring explicit `claim_sales: true` if guest listings exist.

### 3.2 Role-Permission Matrix

| Role | Allowed Permissions | Explicit Denials / Isolation |
|---|---|---|
| `buyer` | `briefs:*`, `intros:request`, `intros:cancel_own`, `reviews:*`, `orders:manage_own`, `disclosures:request`, `deals:read_own`, `reputation:read_public` | Cannot accept/decline as seller; cannot read non-owned deals (`404`); cannot read raw seller payout `payload_json` |
| `seller` | `sales:publish`, `sales:edit_own`, `sales:withdraw_own`, `sales:read_own`, `intros:read_own`, `intros:accept_own`, `intros:decline_own`, `intros:cancel_own`, `disclosures:share_own`, `deals:read_own` | Cannot edit/withdraw other sellers' listings (`403/404`); cannot see buyer email until mutual accept while terms are unchanged |
| `investor` | `rounds:apply`, `rounds:read_own`, `receipts:submit_own`, `receipts:read_own`, `shares:read_own`, `deals:read_own` | Cannot confirm allocations or self-verify receipts |
| `issuer` | `rounds:publish`, `rounds:manage_own`, `subscriptions:confirm_own`, `receipts:verify_own`, `shares:manage_own`, `deals:read_own` | Scoped strictly to own `financing_rounds` |
| `research` | `staff:queue`, `reviews:answer`, `orders:quote`, `orders:deliver`, `orders:revoke`, `evidence:verify`, `reputation:issue`, `deals:read_staff`, `audit:read_staff` | Cannot record offline payment (`orders:pay` is `finance`-only); cannot reverse reputation entries |
| `finance` | `staff:queue`, `orders:pay`, `receipts:reconcile`, `reputation:issue`, `deals:read_staff`, `audit:read_staff` | Cannot answer reviews, quote, or deliver reports |
| `admin` | `roles:grant`, `roles:revoke`, `deals:read_staff`, `audit:read_staff`, `reputation:reverse` | Cannot `UPDATE`/`DELETE` `audit_events` or `reputation_entries` (blocked by PostgreSQL triggers; reversals must append a `dispute_reversal` counter-entry) |

### 3.3 Database-Enforced Integrity Guards
1. `trg_audit_events_immutable`: raises exception on any `UPDATE` or `DELETE` of `audit_events`.
2. `trg_reputation_validate_evidence`: blocks any `reputation_entries` insert whose `evidence_record_id` does not exist on the same `(deal_id, deal_no)`, whose `evidence_sha256` mismatches, or whose verified event lacks `verification_status = 'verified'`.
3. `trg_reputation_protect_ledger`: blocks `DELETE` and blocks any `UPDATE` except `status: 'active' -> 'reversed'`.
4. `trg_sale_listings_invalidate_matches` & `trg_buyer_demands_invalidate_matches`: automatically cancel open `deal_matches`, clear `seller_contact_email`, revoke open `seller_disclosures` and payout evidence, update `deals.status = 'cancelled'`, and append an immutable `audit_events` record whenever listing terms/active state change or a buyer withdraws a demand.

---

## 4. Secrets & Key Management

| Secret / Config Key | Scope | Storage & Handling Rules | Rotation Policy |
|---|---|---|---|
| `LOKA_PG_TEST_URL` | Local Docker test/drill only | Local shell env only (`127.0.0.1:55432/loka_exchange_*`); never committed; masked in logs via `maskConnectionString()` | Ephemeral local container (`tmpfs`) |
| `LOKA_DRILL_SALT` | Local anonymization drill | Local env only; deterministic per drill session so re-runs remain idempotent; **never** reuse in production | Rotate per drill cycle |
| `DATABASE_URL` / Hyperdrive binding *(future prod, NOT created)* | Future production Postgres | Managed secret store (Cloudflare Secrets / KMS); separate least-privilege DB roles (`loka_app_rw`, `loka_migrator`, `loka_readonly_audit`) | 90-day credential rotation with dual-role cutover |
| `PRIVY_APP_ID` / JWKS | User authentication | Public JWKS fetched over HTTPS; ES256 signature verification only | Automatic JWKS key rotation |
| `STAFF_TEAM`, `STAFF_AUDIENCE`, `STAFF_OPERATORS` | Private staff Worker | Wrangler secret bindings on isolated staff Worker only; never bound to public exchange | Immediate revoke on operator offboarding |
| Session tokens (`__Host-loka_identity`) | Client cookie | `Secure; HttpOnly; SameSite=Lax; Path=/`; **only SHA-256 hex digest** stored in `user_sessions.session_hash` | Max 1h session TTL; immediate revocation via `revoked_at` |

**Hard Rules**:
- Never commit `.env`, `.sqlite`, `.dump`, or drill artifact files (`storage/.gitignore` excludes them).
- Never print raw emails, tokens, password hashes, or payment proof bytes to stdout/stderr/logs.

---

## 5. Backup & Restore Procedures

### 5.1 Local Test / Drill Snapshot (via Docker `pg_dump`)
Because local `psql`/`pg_dump` are not installed on the host, run them inside the `postgres:16-alpine` container:

```bash
# 1. Create custom-format compressed backup with SHA-256 checksum
mkdir -p storage/.drill-artifacts
docker exec loka-exchange-pg-test pg_dump \
  -U loka_test -d loka_exchange_drill -Fc --no-owner --no-acl \
  > storage/.drill-artifacts/loka_exchange_drill_$(date -u +%Y%m%dT%H%M%SZ).dump
shasum -a 256 storage/.drill-artifacts/loka_exchange_drill_*.dump

# 2. Restore into a separate verification database (never overwrite active DB directly)
docker exec loka-exchange-pg-test psql -U loka_test -d postgres -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS loka_restore_test WITH (FORCE);" \
  -c "CREATE DATABASE loka_restore_test OWNER loka_test;"
docker exec -i loka-exchange-pg-test pg_restore \
  -U loka_test -d loka_restore_test --no-owner --no-acl --exit-on-error \
  < storage/.drill-artifacts/loka_exchange_drill_<TIMESTAMP>.dump

# 3. Run automated post-restore verification against the restored DB
LOKA_PG_TEST_URL="postgresql://loka_test:loka_test_local_only@127.0.0.1:55432/loka_restore_test" \
  node storage/postgres/drill/verify.mjs
```

### 5.2 Future Production Backup Standard (Before Any Future Cloud Authorization)
- Continuous WAL archiving + Point-in-Time Recovery (PITR) with ≥ 14–30 day retention.
- Daily automated `pg_dump -Fc` encrypted with KMS/age to separate object storage bucket with object-lock/immutability.
- Weekly automated restore drill into an isolated `*_restore_test` database running `verify.mjs` checks (row counts, `pg_constraint` validation, audit/reputation trigger integrity).

---

## 6. Rollback Procedures

### 6.1 Local Storage / Drill Rollback
All local PostgreSQL work is completely isolated in `storage/` and ephemeral Docker container `loka-exchange-pg-test` (`--tmpfs`):
1. Stop and remove the isolated test container:
   ```bash
   cd storage && npm run pg:down
   ```
2. Existing exchange files (`engine/`, `server.py`, `deploy/`, `release/`, `.demo.sqlite`, `.market.sqlite`) remain 100% untouched and continue running as before.

### 6.2 Future Phased Production Cutover & Rollback Plan (Requires Explicit Authorization)
When PostgreSQL is later authorized for production cutover, follow a zero-downtime reversible rollout:
1. **Stage A — Shadow Read-Only Drill**: Export D1 snapshot read-only → import to isolated staging PostgreSQL → pass `verify.mjs` 2x (idempotency + parity).
2. **Stage B — Feature-Flagged Dual-Write (D1 Primary, PG Shadow)**: Keep existing Cloudflare D1 (`env.EXCHANGE`) as source of truth; mirror writes asynchronously to PG and compare digests. Rollback = flip feature flag `PG_SHADOW_WRITE=false` (zero user impact).
3. **Stage C — Cutover (PG Primary, D1 Frozen Snapshot)**: Take final pre-cutover D1 backup + PG snapshot before switching `STORAGE_BACKEND=postgres`.
4. **Emergency Rollback from Stage C (Three Built-In Layers)**:
   - **Layer 1 — Instant Hot Kill-Switch (0s redeploy)**: Set Pages env var `STORAGE_DISABLED=1` on `loka-round-exchange`; `deploy/pages/_worker.js` immediately returns `503` on `/api/v2/*` and `/api/storage/health` while keeping `/api/rounds/*` (D1) 100% live.
   - **Layer 2 — One-Command CLI Rollback Script (`< 30s`)**:
     - Dry-run preview (safe): `./storage/cloudflare/rollback_prod.sh --dry-run`
     - Execute Pages rollback to pre-STORAGE deployment `3b5b565a-6da7-4aea-ae5f-20cefe12d089`: `./storage/cloudflare/rollback_prod.sh --execute`
     - Execute Storage Worker rollback: `./storage/cloudflare/rollback_prod.sh --execute --worker`
   - **Layer 3 — Cloudflare Dashboard 1-Click Rollback**: In Cloudflare Pages → `loka-round-exchange` → Deployments, roll back to `3b5b565a-6da7-4aea-ae5f-20cefe12d089` (pre-STORAGE pure D1 deployment).
   - **Forensic & Schema Safety**: Freeze PG writes (`REVOKE INSERT, UPDATE, DELETE` from `loka_app_rw`) to preserve `audit_events` and `deals` in `loka_exchange_prod`. For schema rollback, prefer forward-fix migrations; only restore from pre-migration `pg_dump` snapshot if a migration failed prior to traffic cutover.

---

## 7. Storage Location, Encrypted PII Vault & AI USD Ledger (`0005` + `0006`)

### 7.1 Where Data Lives Right Now vs. Future Cloud Deployment
- **Current local state**:
  - New PostgreSQL 16 database runs **exclusively on this Mac** inside Docker Desktop container `loka-exchange-pg-test` (`127.0.0.1:55432`), defaulting to ephemeral RAM (`--tmpfs`) for clean drills; set `LOKA_PG_PERSISTENT=1` to mount a local Docker named volume (`loka-exchange-pg-test-data`).
  - Existing local demo files (`.demo.sqlite`, `.market.sqlite`) and production Cloudflare D1 (`deploy/pages/wrangler.jsonc`) remain completely untouched.
- **Recommended future production hosting (requires explicit authorization)**:
  - Managed PostgreSQL (e.g., AWS RDS PostgreSQL / Supabase Dedicated / Neon / Cloud SQL) inside a private VPC with TLS 1.3 (`sslmode=verify-full`), KMS-backed disk encryption + application-layer AES-256-GCM envelope keys in KMS/Vault, Cloudflare Hyperdrive connection pooling, and automated PITR backups.

### 7.2 Encrypted User PII Vault & Full Transaction Archive (`0005`)
- `user_pii_vault`: encrypts sensitive fields (`legal_name`, `phone`, `fund_name`, `investment_mandate`, `bank_routing_last4`, etc.) via **AES-256-GCM** with per-record 96-bit random IV and AAD bound to `user_pii_vault:<user_id>` (prevents ciphertext swapping across users). Supports `key_version` rotation and HMAC-SHA256 `email_hmac` blind indexing. Every decrypt writes an immutable `pii_vault_read` audit event; admin reads require an explicit audit reason (`>= 5` chars).
- `user_profile_records`: stores encrypted/archived user institutional mandates, Twin passages, outreach and decision-room records under `user_id`.
- `deal_artifacts`: append-only archive (`trg_deal_artifacts_immutable`) storing full negotiation notes, financial dialog turns, terms sheets, and diligence memos under unified `deal_no` with `participants` / `staff_only` / `author_only` visibility and optional AES-256-GCM encryption.

### 7.3 AI USD Double-Entry Ledger & Reputation Tier Coupling (`0006`)
- Precision: exact integer `BIGINT` micro-units (`1 AI_USD = 1,000,000 micro-units`).
- **Database-enforced accounting invariants**:
  - `trg_ai_usd_journal_balanced` (`DEFERRABLE INITIALLY DEFERRED`): every `ai_usd_journal_entries` transaction MUST have `>= 2` lines and `SUM(amount_micro) = 0` at `COMMIT`.
  - `trg_ai_usd_journal_immutable` & `trg_ai_usd_lines_immutable`: strictly append-only; no `UPDATE` or `DELETE` ever permitted.
  - Non-negative balance constraint (`balance_micro >= 0`) on all user/escrow/fee accounts; deadlock-free deterministic locking (`ORDER BY id FOR UPDATE`).
- **Reputation Tier Risk Controls (`v_user_reputation_tiers`)**:
  - `T0_unverified` (`< 10` pts): `5,000 AI_USD` single-deal escrow limit
  - `T1_verified` (`>= 10` pts, `>= 1` evidence): `25,000 AI_USD` limit
  - `T2_trusted` (`>= 30` pts, `>= 1` verified deal): `100,000 AI_USD` limit
  - `T3_institutional` (`>= 100` pts, `>= 3` verified deals): `500,000 AI_USD` limit
- Escrow settlement (`POST /api/v2/ai-usd/escrow/settle`) requires a **`verified`** `evidence_record_id` on the same `deal_no` and automatically posts evidence-backed `ai_usd_escrow_settled` reputation points to both counterparties.
