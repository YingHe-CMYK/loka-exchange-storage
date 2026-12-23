-- 0003_unified_deals_evidence_audit.sql
-- Unified transaction number (deal_no) linking buyer demands, seller listings,
-- match results, bilateral confirmations, reviews/orders/disclosures, evidence
-- records, payment receipts, and append-only state-change audit history.

CREATE TABLE IF NOT EXISTS deals (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  deal_no TEXT NOT NULL UNIQUE CHECK (deal_no ~ '^DEAL-(?:[0-9]{8}-[A-Z0-9]{6,12}|MIG-[A-Z0-9]{6,16})$'),
  deal_type TEXT NOT NULL CHECK (deal_type IN ('acquisition_intro', 'financing_subscription', 'direct_inquiry')),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  buyer_demand_id TEXT REFERENCES buyer_demands(id) ON DELETE RESTRICT,
  sale_listing_id TEXT REFERENCES sale_listings(id) ON DELETE RESTRICT,
  financing_round_id TEXT REFERENCES financing_rounds(id) ON DELETE RESTRICT,
  subscription_id TEXT UNIQUE REFERENCES round_subscriptions(id) ON DELETE RESTRICT,
  inquiry_id TEXT UNIQUE REFERENCES sale_inquiries(id) ON DELETE RESTRICT,
  buyer_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  seller_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  snapshot_asking_cents BIGINT CHECK (snapshot_asking_cents IS NULL OR snapshot_asking_cents > 0),
  snapshot_mrr_cents BIGINT CHECK (snapshot_mrr_cents IS NULL OR snapshot_mrr_cents >= 0),
  snapshot_amount_cents BIGINT CHECK (snapshot_amount_cents IS NULL OR snapshot_amount_cents > 0),
  terms_digest TEXT NOT NULL CHECK (terms_digest ~ '^[0-9a-f]{64}$'),
  status TEXT NOT NULL CHECK (status IN (
    'matched', 'buyer_requested', 'seller_accepted', 'evidence_requested',
    'evidence_shared', 'verified', 'settled', 'declined', 'cancelled', 'revoked', 'expired'
  )),
  buyer_confirmed_at TIMESTAMPTZ,
  seller_confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  CHECK (buyer_user_id IS NULL OR seller_user_id IS NULL OR buyer_user_id <> seller_user_id),
  CHECK (
    (deal_type = 'acquisition_intro' AND buyer_demand_id IS NOT NULL AND sale_listing_id IS NOT NULL)
    OR (deal_type = 'financing_subscription' AND financing_round_id IS NOT NULL AND subscription_id IS NOT NULL)
    OR (deal_type = 'direct_inquiry' AND sale_listing_id IS NOT NULL AND inquiry_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_deals_demand_listing
  ON deals (buyer_demand_id, sale_listing_id)
  WHERE buyer_demand_id IS NOT NULL AND sale_listing_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_deals_buyer ON deals (buyer_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deals_seller ON deals (seller_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deals_status ON deals (status, updated_at DESC);

-- Match & introduction records (compatible with engine/0005_introductions.sql)
-- linked directly to unified deal_id + deal_no.
CREATE TABLE IF NOT EXISTS deal_matches (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  deal_id TEXT NOT NULL UNIQUE REFERENCES deals(id) ON DELETE RESTRICT,
  deal_no TEXT NOT NULL UNIQUE REFERENCES deals(deal_no) ON DELETE RESTRICT,
  buyer_demand_id TEXT NOT NULL REFERENCES buyer_demands(id) ON DELETE RESTRICT,
  sale_listing_id TEXT NOT NULL REFERENCES sale_listings(id) ON DELETE RESTRICT,
  match_source TEXT NOT NULL DEFAULT 'structured_filter' CHECK (
    match_source IN ('structured_filter', 'matching_agent', 'legacy_migration')
  ),
  snapshot_asking_cents BIGINT NOT NULL CHECK (snapshot_asking_cents > 0),
  snapshot_mrr_cents BIGINT NOT NULL CHECK (snapshot_mrr_cents >= 0),
  filter_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (
    status IN ('requested', 'accepted', 'declined', 'cancelled')
  ),
  seller_contact_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (buyer_demand_id, sale_listing_id),
  CHECK ((status = 'accepted') = (seller_contact_email IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_deal_matches_listing_status ON deal_matches (sale_listing_id, status);

-- Bilateral confirmation records linked to unified deal_no.
CREATE TABLE IF NOT EXISTS deal_confirmations (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE RESTRICT,
  deal_no TEXT NOT NULL REFERENCES deals(deal_no) ON DELETE RESTRICT,
  party_role TEXT NOT NULL CHECK (party_role IN ('buyer', 'seller', 'investor', 'issuer', 'research', 'finance')),
  actor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN (
    'demand_confirm', 'intro_request', 'intro_accept', 'intro_decline', 'intro_cancel',
    'disclosure_request', 'disclosure_share', 'disclosure_decline', 'disclosure_revoke',
    'quote_request', 'quote_accept', 'report_approve',
    'allocation_confirm', 'receipt_verify', 'staff_revoke'
  )),
  terms_digest TEXT NOT NULL CHECK (terms_digest ~ '^[0-9a-f]{64}$'),
  consent_confirmed BOOLEAN NOT NULL CHECK (consent_confirmed = TRUE),
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (deal_id, party_role, action, terms_digest)
);

CREATE INDEX IF NOT EXISTS idx_deal_confirmations_deal ON deal_confirmations (deal_id, confirmed_at);

-- Private manual listing reviews (compatible with engine/0006_listing_review.sql)
CREATE TABLE IF NOT EXISTS listing_reviews (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  url TEXT NOT NULL CHECK (
    length(url) BETWEEN 1 AND 2048
    AND url LIKE 'https://%'
    AND position('?' IN url) = 0
    AND position('#' IN url) = 0
  ),
  question TEXT NOT NULL CHECK (length(trim(question)) BETWEEN 1 AND 480),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'reviewed')),
  source TEXT NOT NULL CHECK (source IN ('direct', 'x', 'community', 'research')),
  answer TEXT,
  evidence_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_user_id, url),
  CHECK (
    (status = 'submitted' AND answer IS NULL AND evidence_url IS NULL)
    OR (
      status = 'reviewed'
      AND answer IS NOT NULL AND length(trim(answer)) BETWEEN 1 AND 4000
      AND evidence_url IS NOT NULL AND length(evidence_url) BETWEEN 1 AND 2048
      AND evidence_url LIKE 'https://%'
      AND position('?' IN evidence_url) = 0
      AND position('#' IN evidence_url) = 0
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_listing_reviews_waiting ON listing_reviews (status, created_at);

-- Paid verification orders (compatible with engine/0007_review_orders.sql)
CREATE TABLE IF NOT EXISTS review_orders (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  review_id TEXT NOT NULL UNIQUE REFERENCES listing_reviews(id) ON DELETE RESTRICT,
  deal_id TEXT REFERENCES deals(id) ON DELETE RESTRICT,
  deal_no TEXT REFERENCES deals(deal_no) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN (
    'requested', 'quoted', 'accepted', 'delivered', 'approved', 'paid', 'cancelled', 'revoked'
  )),
  version INTEGER NOT NULL DEFAULT 0 CHECK (version IN (0, 1)),
  price_cents BIGINT CHECK (price_cents IS NULL OR (price_cents BETWEEN 1 AND 1000000000000)),
  period_start TEXT CHECK (period_start IS NULL OR period_start ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  period_end TEXT CHECK (period_end IS NULL OR period_end ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  authority_ref TEXT,
  materials_ref TEXT,
  expires_on DATE,
  report_json JSONB,
  receipt_ref TEXT,
  received_cents BIGINT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  quoted_at TIMESTAMPTZ,
  accepted_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  CHECK ((status IN ('cancelled', 'revoked')) = (ended_at IS NOT NULL)),
  CHECK (
    (version = 0 AND price_cents IS NULL AND period_start IS NULL AND period_end IS NULL
     AND authority_ref IS NULL AND materials_ref IS NULL AND expires_on IS NULL AND quoted_at IS NULL)
    OR (
      version = 1 AND price_cents IS NOT NULL AND quoted_at IS NOT NULL
      AND period_start IS NOT NULL AND period_end IS NOT NULL AND expires_on IS NOT NULL
      AND authority_ref IS NOT NULL AND authority_ref = trim(authority_ref) AND length(authority_ref) BETWEEN 1 AND 120
      AND materials_ref IS NOT NULL AND materials_ref = trim(materials_ref) AND length(materials_ref) BETWEEN 1 AND 120
    )
  ),
  CHECK ((report_json IS NULL AND delivered_at IS NULL) OR (report_json IS NOT NULL AND delivered_at IS NOT NULL)),
  CHECK (
    (receipt_ref IS NULL AND received_cents IS NULL AND paid_at IS NULL)
    OR (receipt_ref IS NOT NULL AND received_cents = price_cents AND paid_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_review_orders_receipt_ref_lower
  ON review_orders (LOWER(receipt_ref)) WHERE receipt_ref IS NOT NULL;

CREATE TABLE IF NOT EXISTS review_order_events (
  id BIGSERIAL PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES review_orders(id) ON DELETE RESTRICT,
  status TEXT NOT NULL,
  version INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, status)
);

-- Seller payout disclosures (compatible with engine/0008_seller_disclosures.sql)
CREATE TABLE IF NOT EXISTS seller_disclosures (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  deal_id TEXT NOT NULL UNIQUE REFERENCES deals(id) ON DELETE RESTRICT,
  deal_no TEXT NOT NULL UNIQUE REFERENCES deals(deal_no) ON DELETE RESTRICT,
  match_id TEXT NOT NULL UNIQUE REFERENCES deal_matches(id) ON DELETE RESTRICT,
  order_id TEXT UNIQUE REFERENCES review_orders(id) ON DELETE RESTRICT,
  review_id TEXT UNIQUE REFERENCES listing_reviews(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'shared', 'declined', 'revoked')),
  period_start TEXT NOT NULL CHECK (period_start ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  period_end TEXT NOT NULL CHECK (period_end ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  expires_on DATE NOT NULL,
  statement_json JSONB,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  shared_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  CHECK ((status IN ('revoked', 'declined')) = (ended_at IS NOT NULL)),
  CHECK ((status = 'shared' AND statement_json IS NOT NULL AND shared_at IS NOT NULL)
         OR (status <> 'shared' AND statement_json IS NULL))
);

-- Unified evidence records linked to deal_id + deal_no.
CREATE TABLE IF NOT EXISTS evidence_records (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE RESTRICT,
  deal_no TEXT NOT NULL REFERENCES deals(deal_no) ON DELETE RESTRICT,
  evidence_type TEXT NOT NULL CHECK (evidence_type IN (
    'payment_receipt', 'seller_payout_statement', 'research_review_source',
    'research_report', 'outreach_receipt', 'revenue_share_settlement', 'legacy_snapshot'
  )),
  submitted_by_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  verified_by_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  source_ref TEXT,
  source_url TEXT CHECK (
    source_url IS NULL
    OR (source_url LIKE 'https://%' AND position('?' IN source_url) = 0 AND position('#' IN source_url) = 0)
  ),
  file_type TEXT,
  content_sha256 TEXT NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  amount_cents BIGINT CHECK (amount_cents IS NULL OR amount_cents >= 0),
  verified_cents BIGINT CHECK (verified_cents IS NULL OR verified_cents >= 0),
  verification_status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    verification_status IN ('submitted', 'verified', 'rejected', 'revoked', 'expired')
  ),
  period_start TEXT CHECK (period_start IS NULL OR period_start ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  period_end TEXT CHECK (period_end IS NULL OR period_end ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  expires_on DATE,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  CHECK (verification_status <> 'verified' OR verified_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_evidence_records_deal ON evidence_records (deal_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_evidence_records_status ON evidence_records (verification_status, evidence_type);

-- Payment receipts compatibility table (mirrors engine/0002_payment_receipts.sql)
CREATE TABLE IF NOT EXISTS payment_receipts (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  subscription_id TEXT NOT NULL REFERENCES round_subscriptions(id) ON DELETE RESTRICT,
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE RESTRICT,
  deal_no TEXT NOT NULL REFERENCES deals(deal_no) ON DELETE RESTRICT,
  evidence_record_id TEXT NOT NULL UNIQUE REFERENCES evidence_records(id) ON DELETE RESTRICT,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  received_cents BIGINT CHECK (received_cents IS NULL OR (received_cents >= 0 AND received_cents <= amount_cents)),
  reference TEXT NOT NULL CHECK (length(trim(reference)) BETWEEN 1 AND 120),
  instructions TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('application/pdf', 'image/png', 'image/jpeg')),
  content_sha256 TEXT NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  content_b64 TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_one_pending_payment_receipt
  ON payment_receipts (subscription_id) WHERE received_cents IS NULL;

-- Append-only audit log for ALL state transitions across the exchange.
CREATE TABLE IF NOT EXISTS audit_events (
  id BIGSERIAL PRIMARY KEY,
  event_id TEXT NOT NULL UNIQUE CHECK (length(trim(event_id)) BETWEEN 1 AND 128),
  deal_id TEXT REFERENCES deals(id) ON DELETE RESTRICT,
  deal_no TEXT REFERENCES deals(deal_no) ON DELETE RESTRICT,
  entity_type TEXT NOT NULL CHECK (length(trim(entity_type)) BETWEEN 1 AND 64),
  entity_id TEXT NOT NULL CHECK (length(trim(entity_id)) BETWEEN 1 AND 128),
  action TEXT NOT NULL CHECK (length(trim(action)) BETWEEN 1 AND 64),
  from_status TEXT,
  to_status TEXT,
  actor_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  actor_role TEXT NOT NULL CHECK (length(trim(actor_role)) BETWEEN 1 AND 32),
  reason TEXT NOT NULL DEFAULT '',
  before_digest TEXT,
  after_digest TEXT,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_events_deal ON audit_events (deal_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_events_entity ON audit_events (entity_type, entity_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_events_actor ON audit_events (actor_user_id, created_at DESC);

-- Enforce strict append-only immutability on audit_events.
CREATE OR REPLACE FUNCTION fn_forbid_audit_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only and cannot be modified or deleted';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_events_immutable ON audit_events;
CREATE TRIGGER trg_audit_events_immutable
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION fn_forbid_audit_mutation();

-- Private operator journal (compatible with release/acquisition/staff/schema.sql)
CREATE TABLE IF NOT EXISTS staff_operation_audit (
  id BIGSERIAL PRIMARY KEY,
  operator_id TEXT NOT NULL REFERENCES staff_operators(operator_id) ON DELETE RESTRICT,
  role TEXT NOT NULL CHECK (role IN ('research', 'finance')),
  action TEXT NOT NULL CHECK (action IN ('queue', 'answer', 'quote', 'deliver', 'revoke', 'pay')),
  target_id TEXT,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((action = 'queue') = (target_id IS NULL)),
  CHECK (action = 'queue' OR (role = 'finance') = (action = 'pay'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_staff_op_action_target
  ON staff_operation_audit (action, target_id) WHERE target_id IS NOT NULL;

-- Active authorized disclosure views (mirrors engine/0008_seller_disclosures.sql)
CREATE OR REPLACE VIEW v_record_pairs AS
SELECT
  m.id AS match_id,
  m.deal_id,
  m.deal_no,
  c.buyer_user_id,
  c.seller_user_id
FROM deal_matches m
JOIN v_business_sale_candidates c
  ON c.demand_id = m.buyer_demand_id AND c.listing_id = m.sale_listing_id
WHERE m.status = 'accepted'
  AND c.buyer_user_id <> c.seller_user_id
  AND c.asking_cents = m.snapshot_asking_cents
  AND c.mrr_cents = m.snapshot_mrr_cents;

CREATE OR REPLACE VIEW v_active_disclosures AS
SELECT
  d.id,
  d.deal_id,
  d.deal_no,
  d.match_id,
  d.review_id,
  d.order_id,
  d.period_start,
  d.period_end,
  d.expires_on,
  d.statement_json,
  d.shared_at
FROM seller_disclosures d
JOIN v_record_pairs p ON p.match_id = d.match_id
LEFT JOIN listing_reviews r ON r.id = d.review_id
LEFT JOIN review_orders o ON o.id = d.order_id
WHERE d.status = 'shared'
  AND d.expires_on >= CURRENT_DATE
  AND (
    d.order_id IS NULL
    OR (
      r.owner_user_id = p.buyer_user_id
      AND r.status = 'reviewed'
      AND (
        o.status = 'requested'
        OR (
          o.status IN ('quoted', 'accepted', 'delivered', 'approved', 'paid')
          AND o.period_start = d.period_start
          AND o.period_end = d.period_end
          AND o.expires_on BETWEEN CURRENT_DATE AND d.expires_on
        )
      )
    )
  );

-- Automatic invalidation triggers (mirrors engine/0005_introductions.sql & 0008):
-- When a listing's active flag or business terms change, cancel open matches,
-- clear revealed seller contact emails, revoke open disclosures, update deal status,
-- and append an immutable audit event automatically.
CREATE OR REPLACE FUNCTION fn_invalidate_on_listing_change()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  rec RECORD;
BEGIN
  IF NEW.active IS DISTINCT FROM TRUE
     OR OLD.seller_user_id IS DISTINCT FROM NEW.seller_user_id
     OR OLD.name IS DISTINCT FROM NEW.name
     OR OLD.sector IS DISTINCT FROM NEW.sector
     OR OLD.description IS DISTINCT FROM NEW.description
     OR OLD.asking_cents IS DISTINCT FROM NEW.asking_cents
     OR OLD.mrr_cents IS DISTINCT FROM NEW.mrr_cents
     OR OLD.margin_bps IS DISTINCT FROM NEW.margin_bps
  THEN
    FOR rec IN
      UPDATE deal_matches
         SET status = 'cancelled', seller_contact_email = NULL, updated_at = NOW()
       WHERE sale_listing_id = OLD.id AND status IN ('requested', 'accepted')
       RETURNING id, deal_id, deal_no
    LOOP
      UPDATE deals
         SET status = 'cancelled', closed_at = COALESCE(closed_at, NOW()), updated_at = NOW()
       WHERE id = rec.deal_id AND status NOT IN ('declined', 'cancelled', 'revoked', 'settled');

      UPDATE seller_disclosures
         SET status = 'revoked', statement_json = NULL, ended_at = NOW()
       WHERE match_id = rec.id AND status IN ('requested', 'shared');

      UPDATE evidence_records
         SET verification_status = 'revoked', revoked_at = COALESCE(revoked_at, NOW())
       WHERE deal_id = rec.deal_id
         AND evidence_type = 'seller_payout_statement'
         AND verification_status IN ('submitted', 'verified');

      INSERT INTO audit_events(
        event_id, deal_id, deal_no, entity_type, entity_id, action,
        from_status, to_status, actor_user_id, actor_role, reason, metadata_json
      ) VALUES (
        'evt_trig_list_' || md5(rec.id || ':' || clock_timestamp()::text || ':' || random()::text),
        rec.deal_id, rec.deal_no, 'deal_match', rec.id, 'auto_cancel_listing_changed',
        'open', 'cancelled', NEW.seller_user_id, 'system',
        'Listing terms or active status changed; prior consent invalidated.',
        jsonb_build_object('listing_id', OLD.id, 'active', NEW.active)
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sale_listings_invalidate_matches ON sale_listings;
CREATE TRIGGER trg_sale_listings_invalidate_matches
  AFTER UPDATE ON sale_listings
  FOR EACH ROW EXECUTE FUNCTION fn_invalidate_on_listing_change();

CREATE OR REPLACE FUNCTION fn_invalidate_on_demand_withdraw()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  rec RECORD;
BEGIN
  IF OLD.active = TRUE AND NEW.active = FALSE THEN
    FOR rec IN
      UPDATE deal_matches
         SET status = 'cancelled', seller_contact_email = NULL, updated_at = NOW()
       WHERE buyer_demand_id = OLD.id AND status IN ('requested', 'accepted')
       RETURNING id, deal_id, deal_no
    LOOP
      UPDATE deals
         SET status = 'cancelled', closed_at = COALESCE(closed_at, NOW()), updated_at = NOW()
       WHERE id = rec.deal_id AND status NOT IN ('declined', 'cancelled', 'revoked', 'settled');

      UPDATE seller_disclosures
         SET status = 'revoked', statement_json = NULL, ended_at = NOW()
       WHERE match_id = rec.id AND status IN ('requested', 'shared');

      INSERT INTO audit_events(
        event_id, deal_id, deal_no, entity_type, entity_id, action,
        from_status, to_status, actor_user_id, actor_role, reason, metadata_json
      ) VALUES (
        'evt_trig_dem_' || md5(rec.id || ':' || clock_timestamp()::text || ':' || random()::text),
        rec.deal_id, rec.deal_no, 'deal_match', rec.id, 'auto_cancel_demand_withdrawn',
        'open', 'cancelled', NEW.buyer_user_id, 'system',
        'Buyer demand withdrawn; prior consent invalidated.',
        jsonb_build_object('demand_id', OLD.id)
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_buyer_demands_invalidate_matches ON buyer_demands;
CREATE TRIGGER trg_buyer_demands_invalidate_matches
  AFTER UPDATE OF active ON buyer_demands
  FOR EACH ROW EXECUTE FUNCTION fn_invalidate_on_demand_withdraw();
