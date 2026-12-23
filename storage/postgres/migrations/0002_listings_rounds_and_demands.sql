-- 0002_listings_rounds_and_demands.sql
-- Compatible PostgreSQL schema for seller listings (local_sales / sale_pages),
-- direct inquiries, buyer demands (local_briefs), financing rounds (shared_rounds),
-- subscriptions, revenue-share distributions, and candidate matching view.
-- All monetary amounts are stored as exact integer USD cents (BIGINT).
-- Currency is strictly constrained to 'USD' (AI USD is NOT enabled).

CREATE TABLE IF NOT EXISTS sale_listings (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  seller_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  legacy_owner_key TEXT NOT NULL CHECK (length(trim(legacy_owner_key)) BETWEEN 1 AND 256),
  workspace_key TEXT NOT NULL CHECK (length(trim(workspace_key)) BETWEEN 1 AND 160),
  kind TEXT NOT NULL DEFAULT 'business' CHECK (kind IN ('business', 'unit')),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 150),
  sector TEXT NOT NULL CHECK (length(trim(sector)) BETWEEN 1 AND 150),
  description TEXT NOT NULL CHECK (length(trim(description)) BETWEEN 1 AND 500),
  mrr_cents BIGINT NOT NULL CHECK (mrr_cents >= 0 AND mrr_cents <= 100000000000000),
  asking_cents BIGINT NOT NULL CHECK (asking_cents > 0 AND asking_cents <= 100000000000000),
  margin_bps INTEGER NOT NULL CHECK (margin_bps <= 10000 AND margin_bps >= -100000),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  withdrawn_at TIMESTAMPTZ,
  UNIQUE (legacy_owner_key, workspace_key)
);

CREATE INDEX IF NOT EXISTS idx_sale_listings_active ON sale_listings (active, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sale_listings_seller ON sale_listings (seller_user_id, active);

CREATE TABLE IF NOT EXISTS sale_inquiries (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  listing_id TEXT NOT NULL REFERENCES sale_listings(id) ON DELETE RESTRICT,
  buyer_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  buyer_key TEXT,
  contact_email TEXT NOT NULL CHECK (length(trim(contact_email)) BETWEEN 3 AND 254),
  message TEXT NOT NULL CHECK (length(trim(message)) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sale_inquiries_listing ON sale_inquiries (listing_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sale_inquiries_listing_buyer
  ON sale_inquiries (listing_id, buyer_key) WHERE buyer_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS buyer_demands (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  buyer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL DEFAULT 'business' CHECK (kind = 'business'),
  text TEXT NOT NULL CHECK (length(trim(text)) BETWEEN 1 AND 1200),
  sector TEXT NOT NULL DEFAULT '' CHECK (length(trim(sector)) <= 150),
  max_price_cents BIGINT NOT NULL CHECK (max_price_cents > 0 AND max_price_cents <= 100000000000000),
  min_mrr_cents BIGINT NOT NULL CHECK (min_mrr_cents >= 0 AND min_mrr_cents <= 100000000000000),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  contact_email TEXT NOT NULL CHECK (length(trim(contact_email)) BETWEEN 3 AND 254),
  criteria_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  withdrawn_at TIMESTAMPTZ,
  CHECK ((active = FALSE) = (withdrawn_at IS NOT NULL) OR active = TRUE)
);

-- Mirrors engine/0005_introductions.sql partial unique index on active briefs.
CREATE UNIQUE INDEX IF NOT EXISTS uq_buyer_demands_active
  ON buyer_demands (buyer_user_id, LOWER(sector), max_price_cents, min_mrr_cents, text)
  WHERE active = TRUE;

CREATE INDEX IF NOT EXISTS idx_buyer_demands_owner ON buyer_demands (buyer_user_id, active, created_at DESC);

-- Mirrors engine/0000_shared_rounds.sql + 0001 + 0005_revenue_shares.sql
CREATE TABLE IF NOT EXISTS financing_rounds (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  issuer_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  legacy_owner_key TEXT NOT NULL CHECK (length(trim(legacy_owner_key)) BETWEEN 1 AND 256),
  client_key TEXT NOT NULL CHECK (length(trim(client_key)) BETWEEN 1 AND 500),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 500),
  sector TEXT NOT NULL CHECK (length(trim(sector)) BETWEEN 1 AND 500),
  description TEXT NOT NULL CHECK (length(trim(description)) BETWEEN 1 AND 500),
  mrr_cents BIGINT NOT NULL CHECK (mrr_cents >= 0),
  valuation_cents BIGINT NOT NULL CHECK (valuation_cents > 0),
  allocation_cents BIGINT NOT NULL CHECK (allocation_cents > 0),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  listed BOOLEAN NOT NULL DEFAULT FALSE,
  share_bps INTEGER NOT NULL DEFAULT 0 CHECK (share_bps BETWEEN 0 AND 10000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (legacy_owner_key, client_key)
);

CREATE INDEX IF NOT EXISTS idx_financing_rounds_listed ON financing_rounds (listed, created_at DESC);

CREATE TABLE IF NOT EXISTS round_subscriptions (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  round_id TEXT NOT NULL REFERENCES financing_rounds(id) ON DELETE RESTRICT,
  investor_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  legacy_investor_key TEXT NOT NULL CHECK (length(trim(legacy_investor_key)) BETWEEN 1 AND 256),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  question TEXT NOT NULL DEFAULT '' CHECK (length(question) <= 300),
  confirmed_cents BIGINT NOT NULL DEFAULT 0 CHECK (confirmed_cents >= 0 AND confirmed_cents <= amount_cents),
  instructions TEXT NOT NULL DEFAULT '' CHECK (length(instructions) <= 1200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (round_id, legacy_investor_key)
);

CREATE INDEX IF NOT EXISTS idx_round_subscriptions_round ON round_subscriptions (round_id);
CREATE INDEX IF NOT EXISTS idx_round_subscriptions_investor ON round_subscriptions (investor_user_id);

CREATE TABLE IF NOT EXISTS revenue_share_months (
  round_id TEXT NOT NULL REFERENCES financing_rounds(id) ON DELETE RESTRICT,
  period TEXT NOT NULL CHECK (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  rate_bps INTEGER NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000),
  gross_cents BIGINT NOT NULL CHECK (gross_cents >= 0),
  refunds_cents BIGINT NOT NULL CHECK (refunds_cents >= 0 AND refunds_cents <= gross_cents),
  pool_cents BIGINT NOT NULL CHECK (pool_cents >= 0),
  capital_cents BIGINT NOT NULL CHECK (capital_cents > 0),
  state TEXT NOT NULL DEFAULT 'review' CHECK (state IN ('review', 'approved', 'test_settled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (round_id, period)
);

CREATE TABLE IF NOT EXISTS revenue_share_lines (
  round_id TEXT NOT NULL,
  period TEXT NOT NULL,
  subscription_id TEXT NOT NULL REFERENCES round_subscriptions(id) ON DELETE RESTRICT,
  capital_cents BIGINT NOT NULL CHECK (capital_cents > 0),
  due_cents BIGINT NOT NULL CHECK (due_cents >= 0),
  PRIMARY KEY (round_id, period, subscription_id),
  FOREIGN KEY (round_id, period) REFERENCES revenue_share_months(round_id, period) ON DELETE RESTRICT
);

-- Mirrors local_business_sales + local_business_candidates in engine/0005_introductions.sql.
-- Only account-backed active whole-business listings are eligible. Free text in
-- buyer_demands is never used as a matching signal.
CREATE OR REPLACE VIEW v_eligible_business_listings AS
SELECT
  s.id AS listing_id,
  s.name,
  s.sector,
  s.asking_cents,
  s.mrr_cents,
  s.active,
  COALESCE(s.seller_user_id, c.user_id) AS seller_user_id
FROM sale_listings s
LEFT JOIN account_claims c ON c.guest_id = s.legacy_owner_key
WHERE s.kind = 'business'
  AND COALESCE(s.seller_user_id, c.user_id) IS NOT NULL;

CREATE OR REPLACE VIEW v_business_sale_candidates AS
SELECT
  b.id AS demand_id,
  b.buyer_user_id,
  s.listing_id,
  s.seller_user_id,
  s.name,
  s.sector,
  s.asking_cents,
  s.mrr_cents
FROM buyer_demands b
JOIN v_eligible_business_listings s
  ON b.active = TRUE
 AND s.active = TRUE
 AND b.buyer_user_id <> s.seller_user_id
 AND s.asking_cents <= b.max_price_cents
 AND s.mrr_cents >= b.min_mrr_cents
 AND (b.sector = '' OR LOWER(TRIM(b.sector)) = LOWER(TRIM(s.sector)));
