-- 0009_matrix_and_negotiation.sql
-- Multi-dimensional Matrix Matching attributes (founder age band, school,
-- jurisdiction, verified cash flow growth, seller reserve price, sandbox flag)
-- and persistent Agent1 <-> Agent2 automated negotiation sessions & rounds
-- handing off to Setu conditional DvP settlement terms.

-- 1. Extend sale_listings with multi-dimensional matrix profile & seller floor price
ALTER TABLE sale_listings
  ADD COLUMN IF NOT EXISTS founder_age_min INTEGER CHECK (founder_age_min IS NULL OR founder_age_min BETWEEN 16 AND 99),
  ADD COLUMN IF NOT EXISTS founder_age_max INTEGER CHECK (founder_age_max IS NULL OR founder_age_max BETWEEN 16 AND 99),
  ADD COLUMN IF NOT EXISTS founder_school TEXT CHECK (founder_school IS NULL OR length(trim(founder_school)) <= 120),
  ADD COLUMN IF NOT EXISTS jurisdiction TEXT CHECK (jurisdiction IS NULL OR length(trim(jurisdiction)) <= 120),
  ADD COLUMN IF NOT EXISTS min_unit_price_cents BIGINT CHECK (min_unit_price_cents IS NULL OR (min_unit_price_cents > 0 AND min_unit_price_cents <= 1000000000000)),
  ADD COLUMN IF NOT EXISTS is_sandbox_agent BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS agent_profile_json JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 2. Extend agent_match_mandates with founder age range & negotiation flexibility
ALTER TABLE agent_match_mandates
  ADD COLUMN IF NOT EXISTS max_founder_age INTEGER CHECK (max_founder_age IS NULL OR max_founder_age BETWEEN 18 AND 99),
  ADD COLUMN IF NOT EXISTS min_founder_age INTEGER CHECK (min_founder_age IS NULL OR min_founder_age BETWEEN 16 AND 99),
  ADD COLUMN IF NOT EXISTS desired_units INTEGER CHECK (desired_units IS NULL OR (desired_units > 0 AND desired_units <= 1000000000)),
  ADD COLUMN IF NOT EXISTS allow_sandbox_demo BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. Persistent Agent 1 (Buyer) <-> Agent 2 (Seller) negotiation sessions
CREATE TABLE IF NOT EXISTS agent_negotiation_sessions (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  mandate_id TEXT REFERENCES agent_match_mandates(id) ON DELETE RESTRICT,
  listing_id TEXT NOT NULL REFERENCES sale_listings(id) ON DELETE RESTRICT,
  buyer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  seller_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  initiator_role TEXT NOT NULL CHECK (initiator_role IN ('buyer', 'seller')),
  kind TEXT NOT NULL CHECK (kind IN ('business', 'unit')),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  matrix_score INTEGER NOT NULL CHECK (matrix_score BETWEEN 0 AND 100),
  matrix_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL CHECK (
    status IN ('negotiating', 'agreed_pending_setu', 'agreed_pending_verification', 'no_deal', 'confirmed_deal')
  ),
  agreed_units INTEGER CHECK (agreed_units IS NULL OR agreed_units > 0),
  agreed_unit_price_cents BIGINT CHECK (agreed_unit_price_cents IS NULL OR agreed_unit_price_cents > 0),
  agreed_total_cents BIGINT CHECK (agreed_total_cents IS NULL OR agreed_total_cents > 0),
  setu_conditions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_sandbox_counterparty BOOLEAN NOT NULL DEFAULT FALSE,
  deal_id TEXT REFERENCES deals(id) ON DELETE RESTRICT,
  deal_no TEXT REFERENCES deals(deal_no) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (buyer_user_id <> seller_user_id)
);

CREATE INDEX IF NOT EXISTS idx_agent_neg_buyer ON agent_negotiation_sessions (buyer_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_neg_seller ON agent_negotiation_sessions (seller_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_neg_listing ON agent_negotiation_sessions (listing_id, created_at DESC);

-- 4. Append-only negotiation rounds log (full auditable Agent1 <-> Agent2 transcript)
CREATE TABLE IF NOT EXISTS agent_negotiation_rounds (
  id BIGSERIAL PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES agent_negotiation_sessions(id) ON DELETE RESTRICT,
  round_no INTEGER NOT NULL CHECK (round_no BETWEEN 1 AND 20),
  speaker TEXT NOT NULL CHECK (speaker IN ('agent1_buyer', 'agent2_seller', 'matrix_engine', 'setu_guard')),
  action TEXT NOT NULL CHECK (action IN ('matrix_eval', 'bid', 'ask', 'counter', 'accept', 'reject', 'setu_lock')),
  proposed_units INTEGER,
  proposed_unit_price_cents BIGINT,
  proposed_total_cents BIGINT,
  message TEXT NOT NULL CHECK (length(trim(message)) BETWEEN 1 AND 1200),
  evidence_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, round_no)
);

CREATE INDEX IF NOT EXISTS idx_agent_neg_rounds_session ON agent_negotiation_rounds (session_id, round_no ASC);

DROP TRIGGER IF EXISTS trg_agent_neg_rounds_immutable ON agent_negotiation_rounds;
CREATE TRIGGER trg_agent_neg_rounds_immutable
  BEFORE UPDATE OR DELETE ON agent_negotiation_rounds
  FOR EACH ROW EXECUTE FUNCTION fn_forbid_append_only_mutation();

-- Ensure sandbox demo agents NEVER leak into strict real-listing views
CREATE OR REPLACE VIEW v_active_eligible_listings AS
SELECT
  s.id AS listing_id,
  COALESCE(s.seller_user_id, c.user_id) AS seller_user_id,
  s.kind,
  s.right_type,
  s.domain,
  s.name,
  s.sector,
  s.description,
  s.mrr_cents,
  s.asking_cents,
  s.margin_bps,
  s.available_units,
  s.unit_price_cents,
  s.currency,
  s.expires_at,
  s.seller_authorized,
  s.listing_status,
  s.active,
  s.created_at,
  s.updated_at
FROM sale_listings s
LEFT JOIN account_claims c ON c.guest_id = s.legacy_owner_key
WHERE s.active = TRUE
  AND s.listing_status = 'active'
  AND s.currency = 'USD'
  AND s.is_demo = FALSE
  AND s.is_sandbox_agent = FALSE
  AND s.id !~* '^(demo|sample|test)-'
  AND COALESCE(s.seller_user_id, c.user_id) IS NOT NULL
  AND (s.expires_at IS NULL OR s.expires_at > NOW());
