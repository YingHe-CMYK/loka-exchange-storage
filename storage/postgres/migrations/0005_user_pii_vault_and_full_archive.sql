-- 0005_user_pii_vault_and_full_archive.sql
-- Adds field-level AES-256-GCM encrypted user PII vault, unified user profile
-- archive, complete deal content/artifact archive (linked to deal_no), and
-- reputation tier policy views.

-- Encrypted sensitive user PII vault (AES-256-GCM ciphertext + blind index HMAC).
-- Raw phone numbers, legal names, identity docs, banking/contact details, and
-- private investment mandates stay encrypted at rest; reads require explicit
-- authorization and are logged in audit_events.
CREATE TABLE IF NOT EXISTS user_pii_vault (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT,
  email_hmac TEXT NOT NULL CHECK (email_hmac ~ '^[0-9a-f]{64}$'),
  key_version TEXT NOT NULL CHECK (length(trim(key_version)) BETWEEN 1 AND 32),
  algorithm TEXT NOT NULL DEFAULT 'aes-256-gcm' CHECK (algorithm = 'aes-256-gcm'),
  iv_hex TEXT NOT NULL CHECK (iv_hex ~ '^[0-9a-f]{24}$'),
  auth_tag_hex TEXT NOT NULL CHECK (auth_tag_hex ~ '^[0-9a-f]{32}$'),
  ciphertext_b64 TEXT NOT NULL CHECK (length(ciphertext_b64) BETWEEN 1 AND 262144),
  fields_manifest JSONB NOT NULL DEFAULT '[]'::jsonb,
  payload_sha256 TEXT NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  updated_by_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_pii_vault_email_hmac ON user_pii_vault (email_hmac);

-- Unified user activity & institutional profile archive (twin mandates,
-- preferences, outreach/room pointers) tied to user_id.
CREATE TABLE IF NOT EXISTS user_profile_records (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  record_kind TEXT NOT NULL CHECK (record_kind IN (
    'investor_mandate', 'twin_passage', 'outreach_record', 'decision_room_ref', 'kyc_attestation'
  )),
  is_encrypted BOOLEAN NOT NULL DEFAULT FALSE,
  key_version TEXT,
  iv_hex TEXT,
  auth_tag_hex TEXT,
  ciphertext_b64 TEXT,
  public_metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  content_sha256 TEXT NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (is_encrypted = FALSE AND ciphertext_b64 IS NULL)
    OR (is_encrypted = TRUE AND key_version IS NOT NULL AND iv_hex ~ '^[0-9a-f]{24}$'
        AND auth_tag_hex ~ '^[0-9a-f]{32}$' AND ciphertext_b64 IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_user_profile_records_user ON user_profile_records (user_id, record_kind, created_at DESC);

-- Full transaction content archive (negotiation turns, signed term snapshots,
-- agent match reasoning, structured deal memos) linked to unified deal_id & deal_no.
CREATE TABLE IF NOT EXISTS deal_artifacts (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE RESTRICT,
  deal_no TEXT NOT NULL REFERENCES deals(deal_no) ON DELETE RESTRICT,
  artifact_type TEXT NOT NULL CHECK (artifact_type IN (
    'match_snapshot', 'negotiation_note', 'terms_sheet', 'diligence_memo',
    'financial_dialog_turn', 'settlement_record', 'dispute_filing'
  )),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
  visibility TEXT NOT NULL DEFAULT 'participants' CHECK (visibility IN ('participants', 'staff_only', 'author_only')),
  author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  is_encrypted BOOLEAN NOT NULL DEFAULT FALSE,
  key_version TEXT,
  iv_hex TEXT,
  auth_tag_hex TEXT,
  ciphertext_b64 TEXT,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  content_sha256 TEXT NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (is_encrypted = FALSE AND ciphertext_b64 IS NULL)
    OR (is_encrypted = TRUE AND key_version IS NOT NULL AND iv_hex ~ '^[0-9a-f]{24}$'
        AND auth_tag_hex ~ '^[0-9a-f]{32}$' AND ciphertext_b64 IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_deal_artifacts_deal ON deal_artifacts (deal_id, created_at ASC);

-- Prevent tampering/deletion of archived deal artifacts once written.
CREATE OR REPLACE FUNCTION fn_forbid_deal_artifact_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'deal_artifacts is append-only; append a new revision artifact instead';
END;
$$;

DROP TRIGGER IF EXISTS trg_deal_artifacts_immutable ON deal_artifacts;
CREATE TRIGGER trg_deal_artifacts_immutable
  BEFORE UPDATE OR DELETE ON deal_artifacts
  FOR EACH ROW EXECUTE FUNCTION fn_forbid_deal_artifact_mutation();

-- Expand role permissions for PII vault, full deal archives, and AI USD ledger.
UPDATE roles
   SET permissions = permissions || '["vault:read_own","vault:write_own","deals:append_artifact","ai_usd:read_own","ai_usd:escrow_own"]'::jsonb
 WHERE code IN ('buyer', 'seller', 'investor', 'issuer')
   AND NOT (permissions @> '["vault:read_own"]'::jsonb);

UPDATE roles
   SET permissions = permissions || '["deals:append_artifact","ai_usd:read_staff"]'::jsonb
 WHERE code = 'research'
   AND NOT (permissions @> '["ai_usd:read_staff"]'::jsonb);

UPDATE roles
   SET permissions = permissions || '["ai_usd:read_staff","ai_usd:settle","ai_usd:sandbox_mint"]'::jsonb
 WHERE code = 'finance'
   AND NOT (permissions @> '["ai_usd:settle"]'::jsonb);

UPDATE roles
   SET permissions = permissions || '["vault:read_audit","ai_usd:read_staff","ai_usd:sandbox_mint","ai_usd:settle","ai_usd:config"]'::jsonb
 WHERE code = 'admin'
   AND NOT (permissions @> '["vault:read_audit"]'::jsonb);
