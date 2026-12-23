-- 0001_identity_rbac.sql
-- Identity, server-side RBAC, hashed session storage, legacy guest workspace
-- claims, and private staff operator roster for Loka Cash Flow Exchange.
-- AI USD is explicitly NOT enabled in this schema.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  external_subject TEXT UNIQUE,
  email TEXT NOT NULL CHECK (length(trim(email)) BETWEEN 3 AND 254 AND position('@' IN email) > 1),
  email_verified_at TIMESTAMPTZ,
  password_salt TEXT,
  password_hash TEXT,
  display_name TEXT NOT NULL DEFAULT '',
  profile_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  profile_revision INTEGER NOT NULL DEFAULT 0 CHECK (profile_revision >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'disabled')),
  is_redacted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower ON users (LOWER(email));

CREATE TABLE IF NOT EXISTS roles (
  code TEXT PRIMARY KEY CHECK (code IN ('buyer', 'seller', 'investor', 'issuer', 'research', 'finance', 'admin')),
  description TEXT NOT NULL,
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  role_code TEXT NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  granted_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  PRIMARY KEY (user_id, role_code)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_active ON user_roles (user_id) WHERE revoked_at IS NULL;

-- Store only SHA-256 hex digests of session tokens (mirrors acquisition_sessions).
CREATE TABLE IF NOT EXISTS user_sessions (
  session_hash TEXT PRIMARY KEY CHECK (session_hash ~ '^[0-9a-f]{64}$'),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  auth_method TEXT NOT NULL CHECK (auth_method IN ('privy_email', 'local_password', 'cf_access', 'drill_placeholder')),
  workspace_key TEXT NOT NULL DEFAULT '',
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions (user_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expiry ON user_sessions (expires_at);

-- Mirrors engine/0003_account_claims.sql for server-side resolution of legacy
-- guest workspaces without trusting client-supplied owner IDs.
CREATE TABLE IF NOT EXISTS account_claims (
  guest_id TEXT PRIMARY KEY CHECK (length(trim(guest_id)) BETWEEN 1 AND 128),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  legacy_account_key TEXT NOT NULL CHECK (length(trim(legacy_account_key)) BETWEEN 1 AND 256),
  drafts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_account_claims_user ON account_claims (user_id);
CREATE INDEX IF NOT EXISTS idx_account_claims_legacy ON account_claims (legacy_account_key);

-- Mirrors release/acquisition/staff/worker.mjs & schema.sql operator separation.
CREATE TABLE IF NOT EXISTS staff_operators (
  operator_id TEXT PRIMARY KEY CHECK (
    operator_id ~ '^[a-z0-9][a-z0-9_-]{0,63}$' AND position('@' IN operator_id) = 0
  ),
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  cf_subject TEXT UNIQUE,
  role_code TEXT NOT NULL CHECK (role_code IN ('research', 'finance')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed canonical roles and least-privilege permission sets (idempotent).
INSERT INTO roles (code, description, permissions) VALUES
  ('buyer', 'Whole-business buyer submitting private acquisition briefs and requesting introductions',
   '["briefs:create","briefs:read_own","briefs:withdraw_own","intros:request","intros:cancel_own","reviews:create","reviews:read_own","orders:manage_own","disclosures:request","deals:read_own","reputation:read_public"]'::jsonb),
  ('seller', 'Business owner publishing sale listings, responding to introductions and sharing payout totals',
   '["sales:publish","sales:edit_own","sales:withdraw_own","sales:read_own","intros:read_own","intros:accept_own","intros:decline_own","intros:cancel_own","disclosures:share_own","disclosures:decline_own","disclosures:revoke_own","deals:read_own","reputation:read_public"]'::jsonb),
  ('investor', 'Round investor applying for allocations and submitting payment proofs',
   '["rounds:apply","rounds:read_own","receipts:submit_own","receipts:read_own","shares:read_own","deals:read_own","reputation:read_public"]'::jsonb),
  ('issuer', 'Company founder publishing financing rounds, confirming allocations and verifying receipts',
   '["rounds:publish","rounds:manage_own","subscriptions:confirm_own","receipts:verify_own","shares:manage_own","deals:read_own","reputation:read_public"]'::jsonb),
  ('research', 'Internal research operator reviewing public listings, quoting, delivering reports and verifying evidence',
   '["staff:queue","reviews:answer","orders:quote","orders:deliver","orders:revoke","evidence:verify","reputation:issue","deals:read_staff","audit:read_staff"]'::jsonb),
  ('finance', 'Internal finance operator reconciling approved offline payments',
   '["staff:queue","orders:pay","receipts:reconcile","reputation:issue","deals:read_staff","audit:read_staff"]'::jsonb),
  ('admin', 'System administrator for role governance and audit inspection (non-bypassable audit)',
   '["roles:grant","roles:revoke","deals:read_staff","audit:read_staff","reputation:reverse"]'::jsonb)
ON CONFLICT (code) DO UPDATE SET
  description = EXCLUDED.description,
  permissions = EXCLUDED.permissions;
