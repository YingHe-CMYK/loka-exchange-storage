-- 0006_ai_usd_double_entry_ledger.sql
-- Strict double-entry, append-only AI USD accounting ledger + reputation tier
-- integration.
-- Precision: 1 AI_USD = 1,000,000 micro-units (BIGINT), supporting both exact
-- USD cents parity (10,000 micro = $0.01) and sub-cent AI agent metering.
-- Feature flag controls activation ('disabled' | 'sandbox' | 'enabled').

CREATE TABLE IF NOT EXISTS system_feature_flags (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_by_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Default to 'sandbox' in isolated local test/drill DBs; production templates
-- set 'disabled' until compliance/custody authorization is signed off.
INSERT INTO system_feature_flags (key, value) VALUES
  ('ai_usd_mode', 'sandbox')
ON CONFLICT (key) DO NOTHING;

-- Allow deals & listings to declare 'AI_USD' explicitly (never mixed with USD
-- in the same transaction; enforced by application & ledger currency checks).
ALTER TABLE sale_listings DROP CONSTRAINT IF EXISTS sale_listings_currency_check;
ALTER TABLE sale_listings ADD CONSTRAINT sale_listings_currency_check CHECK (currency IN ('USD', 'AI_USD'));

ALTER TABLE buyer_demands DROP CONSTRAINT IF EXISTS buyer_demands_currency_check;
ALTER TABLE buyer_demands ADD CONSTRAINT buyer_demands_currency_check CHECK (currency IN ('USD', 'AI_USD'));

ALTER TABLE financing_rounds DROP CONSTRAINT IF EXISTS financing_rounds_currency_check;
ALTER TABLE financing_rounds ADD CONSTRAINT financing_rounds_currency_check CHECK (currency IN ('USD', 'AI_USD'));

ALTER TABLE deals DROP CONSTRAINT IF EXISTS deals_currency_check;
ALTER TABLE deals ADD CONSTRAINT deals_currency_check CHECK (currency IN ('USD', 'AI_USD'));

-- Expand reputation event codes to include AI USD escrow settlement & breach.
ALTER TABLE reputation_entries DROP CONSTRAINT IF EXISTS reputation_entries_event_code_check;
ALTER TABLE reputation_entries ADD CONSTRAINT reputation_entries_event_code_check CHECK (event_code IN (
  'mutual_intro_confirmed',
  'seller_disclosure_shared',
  'seller_disclosure_verified',
  'payment_receipt_verified',
  'revenue_share_settled',
  'review_report_approved',
  'ai_usd_escrow_settled',
  'late_revocation_penalty',
  'terms_breach_penalty',
  'dispute_reversal'
));

-- AI USD Accounts (user available, user/deal escrow, platform fee, treasury).
CREATE TABLE IF NOT EXISTS ai_usd_accounts (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  owner_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  deal_id TEXT REFERENCES deals(id) ON DELETE RESTRICT,
  account_type TEXT NOT NULL CHECK (account_type IN (
    'user_available', 'deal_escrow', 'platform_fee', 'treasury_mint', 'treasury_burn'
  )),
  currency TEXT NOT NULL DEFAULT 'AI_USD' CHECK (currency = 'AI_USD'),
  allow_negative BOOLEAN NOT NULL DEFAULT FALSE,
  balance_micro BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'frozen', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (allow_negative = TRUE OR balance_micro >= 0),
  CHECK ((account_type = 'treasury_mint') = (allow_negative = TRUE)),
  CHECK ((account_type = 'user_available') = (owner_user_id IS NOT NULL)),
  CHECK ((account_type = 'deal_escrow') = (deal_id IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_usd_user_available
  ON ai_usd_accounts (owner_user_id) WHERE account_type = 'user_available';

CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_usd_deal_escrow
  ON ai_usd_accounts (deal_id) WHERE account_type = 'deal_escrow';

CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_usd_system_singleton
  ON ai_usd_accounts (account_type) WHERE account_type IN ('platform_fee', 'treasury_mint', 'treasury_burn');

-- Seed system contra/fee accounts (idempotent).
INSERT INTO ai_usd_accounts (id, account_type, currency, allow_negative, balance_micro) VALUES
  ('acct_aiusd_treasury_mint', 'treasury_mint', 'AI_USD', TRUE, 0),
  ('acct_aiusd_treasury_burn', 'treasury_burn', 'AI_USD', FALSE, 0),
  ('acct_aiusd_platform_fee',  'platform_fee',  'AI_USD', FALSE, 0)
ON CONFLICT (id) DO NOTHING;

-- Append-only Journal Header (each journal entry must sum to 0 across its lines).
CREATE TABLE IF NOT EXISTS ai_usd_journal_entries (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  journal_seq BIGSERIAL UNIQUE,
  journal_no TEXT NOT NULL UNIQUE CHECK (journal_no ~ '^JRN-[0-9]{8}-[A-Z0-9]{6,12}$'),
  idempotency_key TEXT NOT NULL UNIQUE CHECK (length(trim(idempotency_key)) BETWEEN 1 AND 160),
  currency TEXT NOT NULL DEFAULT 'AI_USD' CHECK (currency = 'AI_USD'),
  entry_type TEXT NOT NULL CHECK (entry_type IN (
    'sandbox_mint', 'escrow_lock', 'escrow_release', 'escrow_refund',
    'deal_settlement', 'platform_fee', 'reputation_reward', 'reversal'
  )),
  deal_id TEXT REFERENCES deals(id) ON DELETE RESTRICT,
  deal_no TEXT REFERENCES deals(deal_no) ON DELETE RESTRICT,
  evidence_record_id TEXT REFERENCES evidence_records(id) ON DELETE RESTRICT,
  actor_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  memo TEXT NOT NULL CHECK (length(trim(memo)) BETWEEN 1 AND 500),
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((deal_id IS NULL) = (deal_no IS NULL))
);

CREATE INDEX IF NOT EXISTS idx_ai_usd_journal_deal ON ai_usd_journal_entries (deal_id, created_at);

-- Append-only Double-Entry Ledger Lines (debit negative, credit positive; SUM = 0).
CREATE TABLE IF NOT EXISTS ai_usd_ledger_lines (
  id BIGSERIAL PRIMARY KEY,
  journal_id TEXT NOT NULL REFERENCES ai_usd_journal_entries(id) ON DELETE RESTRICT,
  account_id TEXT NOT NULL REFERENCES ai_usd_accounts(id) ON DELETE RESTRICT,
  amount_micro BIGINT NOT NULL CHECK (amount_micro <> 0),
  balance_after_micro BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_usd_lines_account ON ai_usd_ledger_lines (account_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usd_lines_journal ON ai_usd_ledger_lines (journal_id);

-- Enforce strict zero-sum double-entry invariant at transaction COMMIT.
CREATE OR REPLACE FUNCTION fn_verify_ai_usd_journal_balanced()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  line_count INTEGER;
  net_sum BIGINT;
BEGIN
  SELECT COUNT(*), COALESCE(SUM(amount_micro), 0)
    INTO line_count, net_sum
    FROM ai_usd_ledger_lines
   WHERE journal_id = NEW.id;

  IF line_count < 2 THEN
    RAISE EXCEPTION 'AI USD journal % must contain at least 2 ledger lines (found %)', NEW.journal_no, line_count;
  END IF;
  IF net_sum <> 0 THEN
    RAISE EXCEPTION 'AI USD journal % is unbalanced (sum=% micro-units, must be 0)', NEW.journal_no, net_sum;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ai_usd_journal_balanced ON ai_usd_journal_entries;
CREATE CONSTRAINT TRIGGER trg_ai_usd_journal_balanced
  AFTER INSERT ON ai_usd_journal_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION fn_verify_ai_usd_journal_balanced();

-- Enforce append-only immutability on journal headers & ledger lines.
CREATE OR REPLACE FUNCTION fn_forbid_ai_usd_ledger_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'AI USD ledger tables are strictly append-only; post a reversal journal instead';
END;
$$;

DROP TRIGGER IF EXISTS trg_ai_usd_journal_immutable ON ai_usd_journal_entries;
CREATE TRIGGER trg_ai_usd_journal_immutable
  BEFORE UPDATE OR DELETE ON ai_usd_journal_entries
  FOR EACH ROW EXECUTE FUNCTION fn_forbid_ai_usd_ledger_mutation();

DROP TRIGGER IF EXISTS trg_ai_usd_lines_immutable ON ai_usd_ledger_lines;
CREATE TRIGGER trg_ai_usd_lines_immutable
  BEFORE UPDATE OR DELETE ON ai_usd_ledger_lines
  FOR EACH ROW EXECUTE FUNCTION fn_forbid_ai_usd_ledger_mutation();

-- Update reputation evidence trigger so ai_usd_escrow_settled also requires verified evidence.
CREATE OR REPLACE FUNCTION fn_validate_reputation_evidence()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  ev RECORD;
  orig RECORD;
BEGIN
  SELECT id, deal_id, deal_no, content_sha256, verification_status
    INTO ev
    FROM evidence_records
   WHERE id = NEW.evidence_record_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reputation entry requires an existing evidence_record_id';
  END IF;

  IF ev.deal_id <> NEW.deal_id OR ev.deal_no <> NEW.deal_no THEN
    RAISE EXCEPTION 'Reputation entry deal_id/deal_no must match evidence_records';
  END IF;

  IF ev.content_sha256 <> NEW.evidence_sha256 THEN
    RAISE EXCEPTION 'Reputation entry evidence_sha256 does not match evidence_records';
  END IF;

  IF NEW.event_code IN (
       'seller_disclosure_verified', 'payment_receipt_verified',
       'revenue_share_settled', 'review_report_approved', 'ai_usd_escrow_settled'
     ) AND ev.verification_status <> 'verified' THEN
    RAISE EXCEPTION 'Verified reputation event requires verified evidence status';
  END IF;

  IF NEW.reverses_entry_id IS NOT NULL THEN
    SELECT id, subject_user_id, deal_id, score_delta, status
      INTO orig
      FROM reputation_entries
     WHERE id = NEW.reverses_entry_id;

    IF NOT FOUND OR orig.subject_user_id <> NEW.subject_user_id OR orig.deal_id <> NEW.deal_id THEN
      RAISE EXCEPTION 'Reversal entry must target the same user and deal';
    END IF;
    IF NEW.score_delta <> -orig.score_delta THEN
      RAISE EXCEPTION 'Reversal score_delta must exactly negate original entry';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Reputation Tier + AI USD Risk Policy View (links信誉积分 to AI USD escrow caps).
CREATE OR REPLACE VIEW v_user_reputation_tiers AS
SELECT
  s.user_id,
  s.total_score,
  s.total_events,
  s.verified_deals_count,
  s.evidence_count,
  s.disclosure_score,
  s.settlement_score,
  s.responsiveness_score,
  s.conduct_score,
  s.last_event_at,
  CASE
    WHEN s.total_score >= 100 AND s.verified_deals_count >= 3 THEN 'T3_institutional'
    WHEN s.total_score >= 30 AND s.verified_deals_count >= 1 THEN 'T2_trusted'
    WHEN s.total_score >= 10 AND s.evidence_count >= 1 THEN 'T1_verified'
    ELSE 'T0_unverified'
  END AS reputation_tier,
  CASE
    WHEN s.total_score >= 100 AND s.verified_deals_count >= 3 THEN 500000000000::BIGINT   -- 500,000 AI_USD
    WHEN s.total_score >= 30 AND s.verified_deals_count >= 1 THEN 100000000000::BIGINT    -- 100,000 AI_USD
    WHEN s.total_score >= 10 AND s.evidence_count >= 1 THEN 25000000000::BIGINT           --  25,000 AI_USD
    ELSE 5000000000::BIGINT                                                               --   5,000 AI_USD
  END AS ai_usd_single_deal_limit_micro,
  COALESCE(a.balance_micro, 0)::BIGINT AS ai_usd_available_micro
FROM v_user_reputation_summary s
LEFT JOIN ai_usd_accounts a
  ON a.owner_user_id = s.user_id AND a.account_type = 'user_available';
