-- 0007_agent_auto_matching.sql
-- Agent automatic matching, fractional unit seller listings (right_type, units,
-- unit price, USD currency, expiry), immutable listing status history,
-- verifiable consecutive operating cash flow records, verified company profiles,
-- and off-site match notification channels with auditable delivery receipts.
-- AI USD remains strictly disabled/unaccepted for all listings and mandates.

-- ---------------------------------------------------------------------------
-- 1. Extend sale_listings with fractional unit terms, expiry, authorization,
--    linked domain, lifecycle status, and anti-demo guard.
-- ---------------------------------------------------------------------------
ALTER TABLE sale_listings
  ADD COLUMN IF NOT EXISTS right_type TEXT NOT NULL DEFAULT 'whole_business',
  ADD COLUMN IF NOT EXISTS domain TEXT,
  ADD COLUMN IF NOT EXISTS available_units INTEGER,
  ADD COLUMN IF NOT EXISTS unit_price_cents BIGINT,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS seller_authorized BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS listing_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE sale_listings
   SET listing_status = CASE WHEN active THEN 'active' ELSE 'withdrawn' END
 WHERE listing_status NOT IN ('active', 'withdrawn', 'expired', 'suspended')
    OR (active = FALSE AND listing_status = 'active');

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sale_listings_right_type') THEN
    ALTER TABLE sale_listings
      ADD CONSTRAINT chk_sale_listings_right_type
      CHECK (right_type IN ('whole_business', 'cashflow_unit', 'revenue_share_unit'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sale_listings_domain') THEN
    ALTER TABLE sale_listings
      ADD CONSTRAINT chk_sale_listings_domain
      CHECK (
        domain IS NULL
        OR (
          length(trim(domain)) BETWEEN 3 AND 255
          AND domain = LOWER(trim(domain))
          AND position(' ' IN domain) = 0
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sale_listings_status') THEN
    ALTER TABLE sale_listings
      ADD CONSTRAINT chk_sale_listings_status
      CHECK (
        listing_status IN ('active', 'withdrawn', 'expired', 'suspended')
        AND (active = (listing_status = 'active'))
      );
  END IF;
END
$$;

-- Keep legacy active-only writers (e.g. anonymized SQLite migration drill)
-- synchronized with listing_status before CHECK constraints execute.
CREATE OR REPLACE FUNCTION fn_sync_sale_listing_status()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.active = FALSE AND NEW.listing_status = 'active' THEN
      NEW.listing_status := 'withdrawn';
    ELSIF NEW.listing_status <> 'active' AND NEW.active = TRUE THEN
      NEW.active := FALSE;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.active = TRUE AND NEW.active = FALSE AND NEW.listing_status = 'active' THEN
      NEW.listing_status := 'withdrawn';
    ELSIF OLD.active = FALSE AND NEW.active = TRUE AND NEW.listing_status <> 'active' THEN
      NEW.listing_status := 'active';
    ELSIF OLD.listing_status = 'active' AND NEW.listing_status <> 'active' AND NEW.active = TRUE THEN
      NEW.active := FALSE;
    ELSIF OLD.listing_status <> 'active' AND NEW.listing_status = 'active' AND NEW.active = FALSE THEN
      NEW.active := TRUE;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sale_listings_sync_status ON sale_listings;
CREATE TRIGGER trg_sale_listings_sync_status
  BEFORE INSERT OR UPDATE ON sale_listings
  FOR EACH ROW EXECUTE FUNCTION fn_sync_sale_listing_status();

DO $$
BEGIN

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sale_listings_kind_terms') THEN
    ALTER TABLE sale_listings
      ADD CONSTRAINT chk_sale_listings_kind_terms
      CHECK (
        (
          kind = 'business'
          AND right_type = 'whole_business'
          AND available_units IS NULL
          AND unit_price_cents IS NULL
        )
        OR (
          kind = 'unit'
          AND right_type IN ('cashflow_unit', 'revenue_share_unit')
          AND available_units IS NOT NULL AND available_units > 0 AND available_units <= 1000000000
          AND unit_price_cents IS NOT NULL AND unit_price_cents > 0 AND unit_price_cents <= 1000000000000
          AND expires_at IS NOT NULL
          AND seller_authorized = TRUE
          AND asking_cents = (available_units::BIGINT * unit_price_cents)
        )
      );
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_sale_listings_kind_active
  ON sale_listings (kind, active, listing_status, expires_at);
CREATE INDEX IF NOT EXISTS idx_sale_listings_domain
  ON sale_listings (domain) WHERE domain IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 2. Immutable listing status history (append-only).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS listing_status_history (
  id BIGSERIAL PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES sale_listings(id) ON DELETE RESTRICT,
  from_status TEXT CHECK (from_status IS NULL OR from_status IN ('active', 'withdrawn', 'expired', 'suspended')),
  to_status TEXT NOT NULL CHECK (to_status IN ('active', 'withdrawn', 'expired', 'suspended')),
  change_reason TEXT NOT NULL DEFAULT '' CHECK (length(change_reason) <= 400),
  actor_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  actor_role TEXT NOT NULL CHECK (length(trim(actor_role)) BETWEEN 1 AND 32),
  terms_digest TEXT NOT NULL CHECK (terms_digest ~ '^[0-9a-f]{64}$'),
  terms_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_listing_status_history_listing
  ON listing_status_history (listing_id, created_at ASC);

CREATE OR REPLACE FUNCTION fn_forbid_append_only_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only and cannot be modified or deleted', TG_TABLE_NAME;
END;
$$;

DROP TRIGGER IF EXISTS trg_listing_status_history_immutable ON listing_status_history;
CREATE TRIGGER trg_listing_status_history_immutable
  BEFORE UPDATE OR DELETE ON listing_status_history
  FOR EACH ROW EXECUTE FUNCTION fn_forbid_append_only_mutation();

-- ---------------------------------------------------------------------------
-- 3. Verifiable consecutive operating cash flow records (never substituted by MRR)
--    and verified company reference profiles (strictly corroborative, never sellers).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS listing_cashflow_records (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  listing_id TEXT NOT NULL REFERENCES sale_listings(id) ON DELETE RESTRICT,
  month TEXT NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  net_cashflow_cents BIGINT NOT NULL CHECK (abs(net_cashflow_cents) <= 100000000000000),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  source_url TEXT NOT NULL CHECK (
    length(source_url) BETWEEN 10 AND 2048
    AND source_url LIKE 'https://%'
    AND position('?' IN source_url) = 0
    AND position('#' IN source_url) = 0
  ),
  content_sha256 TEXT NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  submitted_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  verification_status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    verification_status IN ('submitted', 'verified', 'rejected', 'revoked')
  ),
  verified_by_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  verified_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  rationale TEXT NOT NULL DEFAULT '' CHECK (length(rationale) <= 600),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (listing_id, month),
  CHECK (verification_status <> 'verified' OR (verified_at IS NOT NULL AND verified_by_user_id IS NOT NULL)),
  CHECK (verification_status <> 'revoked' OR revoked_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_listing_cashflow_listing_status
  ON listing_cashflow_records (listing_id, verification_status, month DESC);

CREATE TABLE IF NOT EXISTS company_verifications (
  domain TEXT PRIMARY KEY CHECK (
    length(trim(domain)) BETWEEN 3 AND 255
    AND domain = LOWER(trim(domain))
    AND position(' ' IN domain) = 0
  ),
  company_name TEXT NOT NULL CHECK (length(trim(company_name)) BETWEEN 1 AND 180),
  canonical_sector TEXT NOT NULL DEFAULT '' CHECK (length(canonical_sector) <= 150),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 1000),
  jurisdiction TEXT CHECK (jurisdiction IS NULL OR length(trim(jurisdiction)) BETWEEN 2 AND 120),
  jurisdiction_source_url TEXT CHECK (
    jurisdiction_source_url IS NULL
    OR (jurisdiction_source_url LIKE 'https://%' AND position('?' IN jurisdiction_source_url) = 0 AND position('#' IN jurisdiction_source_url) = 0)
  ),
  founder_names JSONB NOT NULL DEFAULT '[]'::jsonb,
  founder_school TEXT CHECK (founder_school IS NULL OR length(trim(founder_school)) BETWEEN 2 AND 120),
  school_source_url TEXT CHECK (
    school_source_url IS NULL
    OR (school_source_url LIKE 'https://%' AND position('?' IN school_source_url) = 0 AND position('#' IN school_source_url) = 0)
  ),
  verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (
    verification_status IN ('submitted', 'verified', 'revoked')
  ),
  verified_by_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 4. Agent automatic matching mandates, sweep runs, and idempotent match hits.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS agent_match_mandates (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  buyer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 200),
  raw_query TEXT NOT NULL DEFAULT '' CHECK (length(raw_query) <= 1200),
  kind TEXT NOT NULL CHECK (kind IN ('business', 'unit')),
  right_types JSONB NOT NULL DEFAULT '[]'::jsonb,
  sector TEXT NOT NULL DEFAULT '' CHECK (length(sector) <= 150),
  exact_sector BOOLEAN NOT NULL DEFAULT FALSE,
  domain TEXT CHECK (
    domain IS NULL
    OR (length(trim(domain)) BETWEEN 3 AND 255 AND domain = LOWER(trim(domain)) AND position(' ' IN domain) = 0)
  ),
  region TEXT NOT NULL DEFAULT '' CHECK (length(region) <= 120),
  school TEXT NOT NULL DEFAULT '' CHECK (length(school) <= 120),
  require_school BOOLEAN NOT NULL DEFAULT FALSE,
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  max_price_cents BIGINT CHECK (max_price_cents IS NULL OR (max_price_cents > 0 AND max_price_cents <= 100000000000000)),
  max_unit_price_cents BIGINT CHECK (max_unit_price_cents IS NULL OR (max_unit_price_cents > 0 AND max_unit_price_cents <= 1000000000000)),
  min_available_units INTEGER CHECK (min_available_units IS NULL OR (min_available_units > 0 AND min_available_units <= 1000000000)),
  min_mrr_cents BIGINT CHECK (min_mrr_cents IS NULL OR (min_mrr_cents >= 0 AND min_mrr_cents <= 100000000000000)),
  cashflow_required BOOLEAN NOT NULL DEFAULT FALSE,
  cashflow_months INTEGER CHECK (cashflow_months IS NULL OR cashflow_months BETWEEN 1 AND 24),
  -- Growth multiplier stored in basis points (10000 = 1.00x, 30000 = 3.00x) for exact integer math.
  cashflow_factor_bps INTEGER CHECK (cashflow_factor_bps IS NULL OR (cashflow_factor_bps >= 100 AND cashflow_factor_bps <= 10000000)),
  notify_on_qualified BOOLEAN NOT NULL DEFAULT TRUE,
  notify_on_pending BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'closed')),
  last_evaluated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  CHECK (NOT require_school OR length(trim(school)) > 0),
  CHECK ((kind = 'unit' AND max_price_cents IS NULL) OR (kind = 'business' AND max_unit_price_cents IS NULL AND min_available_units IS NULL)),
  CHECK ((status = 'closed') = (closed_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_agent_mandates_active
  ON agent_match_mandates (status, kind, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_mandates_buyer
  ON agent_match_mandates (buyer_user_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS agent_match_runs (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  trigger_source TEXT NOT NULL CHECK (
    trigger_source IN ('scheduled', 'listing_published', 'listing_updated', 'cashflow_verified', 'mandate_created', 'manual')
  ),
  scanned_mandates INTEGER NOT NULL DEFAULT 0 CHECK (scanned_mandates >= 0),
  scanned_listings INTEGER NOT NULL DEFAULT 0 CHECK (scanned_listings >= 0),
  expired_listings_count INTEGER NOT NULL DEFAULT 0 CHECK (expired_listings_count >= 0),
  qualified_hits INTEGER NOT NULL DEFAULT 0 CHECK (qualified_hits >= 0),
  pending_hits INTEGER NOT NULL DEFAULT 0 CHECK (pending_hits >= 0),
  notifications_queued INTEGER NOT NULL DEFAULT 0 CHECK (notifications_queued >= 0),
  notifications_delivered INTEGER NOT NULL DEFAULT 0 CHECK (notifications_delivered >= 0),
  notifications_failed INTEGER NOT NULL DEFAULT 0 CHECK (notifications_failed >= 0),
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed')),
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_agent_match_runs_started
  ON agent_match_runs (started_at DESC);

CREATE TABLE IF NOT EXISTS agent_match_hits (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  mandate_id TEXT NOT NULL REFERENCES agent_match_mandates(id) ON DELETE RESTRICT,
  buyer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  listing_id TEXT NOT NULL REFERENCES sale_listings(id) ON DELETE RESTRICT,
  seller_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  listing_terms_digest TEXT NOT NULL CHECK (listing_terms_digest ~ '^[0-9a-f]{64}$'),
  match_status TEXT NOT NULL CHECK (
    match_status IN ('qualified', 'pending_verification', 'stale', 'promoted', 'dismissed')
  ),
  school_preferred_matched BOOLEAN NOT NULL DEFAULT FALSE,
  checks_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  pending_reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  cashflow_summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  promoted_deal_id TEXT REFERENCES deals(id) ON DELETE RESTRICT,
  promoted_deal_no TEXT REFERENCES deals(deal_no) ON DELETE RESTRICT,
  first_matched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (mandate_id, listing_id, listing_terms_digest),
  CHECK (buyer_user_id <> seller_user_id)
);

CREATE INDEX IF NOT EXISTS idx_agent_match_hits_buyer
  ON agent_match_hits (buyer_user_id, match_status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_match_hits_listing
  ON agent_match_hits (listing_id, match_status);

-- ---------------------------------------------------------------------------
-- 5. Off-site notification channels & auditable delivery receipts.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notification_channels (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  channel_type TEXT NOT NULL CHECK (channel_type IN ('in_app', 'webhook', 'web_push', 'email')),
  label TEXT NOT NULL DEFAULT '' CHECK (length(label) <= 120),
  target_address TEXT NOT NULL CHECK (length(trim(target_address)) BETWEEN 1 AND 2048),
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  last_delivery_status TEXT,
  last_delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, channel_type, target_address)
);

CREATE INDEX IF NOT EXISTS idx_notification_channels_user
  ON notification_channels (user_id, enabled, channel_type);

CREATE TABLE IF NOT EXISTS match_notifications (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  hit_id TEXT NOT NULL REFERENCES agent_match_hits(id) ON DELETE RESTRICT,
  mandate_id TEXT NOT NULL REFERENCES agent_match_mandates(id) ON DELETE RESTRICT,
  listing_id TEXT NOT NULL REFERENCES sale_listings(id) ON DELETE RESTRICT,
  recipient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  channel_id TEXT NOT NULL REFERENCES notification_channels(id) ON DELETE RESTRICT,
  channel_type TEXT NOT NULL CHECK (channel_type IN ('in_app', 'webhook', 'web_push', 'email')),
  dedupe_key TEXT NOT NULL UNIQUE CHECK (dedupe_key ~ '^[0-9a-f]{64}$'),
  notification_kind TEXT NOT NULL CHECK (
    notification_kind IN ('qualified_match', 'pending_verification_match', 'deal_confirmed')
  ),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
  body TEXT NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 1000),
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (
    status IN ('queued', 'sending', 'delivered', 'retrying', 'failed', 'suppressed', 'read')
  ),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts BETWEEN 1 AND 20),
  provider_name TEXT,
  provider_message_id TEXT,
  last_http_status INTEGER,
  last_error_code TEXT,
  last_error_message TEXT,
  next_retry_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_match_notifications_recipient
  ON match_notifications (recipient_user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_match_notifications_queue
  ON match_notifications (status, next_retry_at, created_at ASC)
  WHERE status IN ('queued', 'retrying');

CREATE TABLE IF NOT EXISTS notification_delivery_attempts (
  id BIGSERIAL PRIMARY KEY,
  notification_id TEXT NOT NULL REFERENCES match_notifications(id) ON DELETE RESTRICT,
  attempt_no INTEGER NOT NULL CHECK (attempt_no >= 1),
  channel_type TEXT NOT NULL CHECK (channel_type IN ('in_app', 'webhook', 'web_push', 'email')),
  provider_name TEXT NOT NULL CHECK (length(trim(provider_name)) BETWEEN 1 AND 80),
  outcome TEXT NOT NULL CHECK (outcome IN ('delivered', 'retryable_error', 'permanent_error', 'suppressed')),
  http_status INTEGER,
  provider_message_id TEXT,
  error_code TEXT,
  error_message TEXT,
  duration_ms INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (notification_id, attempt_no)
);

CREATE INDEX IF NOT EXISTS idx_notification_attempts_notif
  ON notification_delivery_attempts (notification_id, attempt_no ASC);

DROP TRIGGER IF EXISTS trg_notification_delivery_attempts_immutable ON notification_delivery_attempts;
CREATE TRIGGER trg_notification_delivery_attempts_immutable
  BEFORE UPDATE OR DELETE ON notification_delivery_attempts
  FOR EACH ROW EXECUTE FUNCTION fn_forbid_append_only_mutation();

-- ---------------------------------------------------------------------------
-- 6. Extend deals & deal_matches so qualified Agent hits (both business and
--    fractional unit offers) can seamlessly enter bilateral confirmation under
--    one canonical deal_no.
-- ---------------------------------------------------------------------------
ALTER TABLE deals
  ADD COLUMN IF NOT EXISTS agent_mandate_id TEXT REFERENCES agent_match_mandates(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS agent_hit_id TEXT REFERENCES agent_match_hits(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS snapshot_right_type TEXT,
  ADD COLUMN IF NOT EXISTS snapshot_available_units INTEGER,
  ADD COLUMN IF NOT EXISTS snapshot_unit_price_cents BIGINT,
  ADD COLUMN IF NOT EXISTS snapshot_expires_at TIMESTAMPTZ;

ALTER TABLE deal_matches
  ALTER COLUMN buyer_demand_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS agent_mandate_id TEXT REFERENCES agent_match_mandates(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS agent_hit_id TEXT REFERENCES agent_match_hits(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS snapshot_right_type TEXT,
  ADD COLUMN IF NOT EXISTS snapshot_available_units INTEGER,
  ADD COLUMN IF NOT EXISTS snapshot_unit_price_cents BIGINT,
  ADD COLUMN IF NOT EXISTS snapshot_expires_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS uq_deals_agent_mandate_listing
  ON deals (agent_mandate_id, sale_listing_id)
  WHERE agent_mandate_id IS NOT NULL AND sale_listing_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_deal_matches_agent_mandate_listing
  ON deal_matches (agent_mandate_id, sale_listing_id)
  WHERE agent_mandate_id IS NOT NULL AND sale_listing_id IS NOT NULL;

DO $$
DECLARE
  c RECORD;
BEGIN
  -- Replace anonymous CHECK constraints on deals referencing deal_type so
  -- 'unit_offer_intro' and 'agent_auto_intro' are allowed alongside legacy types.
  FOR c IN
    SELECT conname
      FROM pg_constraint
     WHERE conrelid = 'deals'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) LIKE '%acquisition_intro%'
  LOOP
    EXECUTE format('ALTER TABLE deals DROP CONSTRAINT %I', c.conname);
  END LOOP;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_deals_deal_type_v2') THEN
    ALTER TABLE deals
      ADD CONSTRAINT chk_deals_deal_type_v2
      CHECK (deal_type IN (
        'acquisition_intro',
        'unit_offer_intro',
        'agent_auto_intro',
        'financing_subscription',
        'direct_inquiry'
      ));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_deals_links_v2') THEN
    ALTER TABLE deals
      ADD CONSTRAINT chk_deals_links_v2
      CHECK (
        (deal_type = 'acquisition_intro' AND buyer_demand_id IS NOT NULL AND sale_listing_id IS NOT NULL)
        OR (deal_type IN ('unit_offer_intro', 'agent_auto_intro') AND agent_mandate_id IS NOT NULL AND sale_listing_id IS NOT NULL)
        OR (deal_type = 'financing_subscription' AND financing_round_id IS NOT NULL AND subscription_id IS NOT NULL)
        OR (deal_type = 'direct_inquiry' AND sale_listing_id IS NOT NULL AND inquiry_id IS NOT NULL)
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_deal_matches_origin') THEN
    ALTER TABLE deal_matches
      ADD CONSTRAINT chk_deal_matches_origin
      CHECK (buyer_demand_id IS NOT NULL OR agent_mandate_id IS NOT NULL);
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 7. Active eligible listings view (excludes demo/test, withdrawn, expired,
--    and unowned guest listings) & updated listing-change invalidation trigger.
-- ---------------------------------------------------------------------------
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
  AND s.is_demo = FALSE
  AND s.id !~* '^(demo|sample|test)-'
  AND COALESCE(s.seller_user_id, c.user_id) IS NOT NULL
  AND (s.expires_at IS NULL OR s.expires_at > NOW());

-- Keep legacy whole-business views filtering out demo/expired listings cleanly.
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
  AND s.is_demo = FALSE
  AND (s.expires_at IS NULL OR s.expires_at > NOW())
  AND COALESCE(s.seller_user_id, c.user_id) IS NOT NULL;

CREATE OR REPLACE FUNCTION fn_invalidate_on_listing_change()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  rec RECORD;
BEGIN
  IF NEW.active IS DISTINCT FROM TRUE
     OR NEW.listing_status IS DISTINCT FROM 'active'
     OR OLD.seller_user_id IS DISTINCT FROM NEW.seller_user_id
     OR OLD.kind IS DISTINCT FROM NEW.kind
     OR OLD.right_type IS DISTINCT FROM NEW.right_type
     OR OLD.domain IS DISTINCT FROM NEW.domain
     OR OLD.name IS DISTINCT FROM NEW.name
     OR OLD.sector IS DISTINCT FROM NEW.sector
     OR OLD.description IS DISTINCT FROM NEW.description
     OR OLD.asking_cents IS DISTINCT FROM NEW.asking_cents
     OR OLD.mrr_cents IS DISTINCT FROM NEW.mrr_cents
     OR OLD.margin_bps IS DISTINCT FROM NEW.margin_bps
     OR OLD.available_units IS DISTINCT FROM NEW.available_units
     OR OLD.unit_price_cents IS DISTINCT FROM NEW.unit_price_cents
     OR OLD.expires_at IS DISTINCT FROM NEW.expires_at
     OR OLD.seller_authorized IS DISTINCT FROM NEW.seller_authorized
  THEN
    -- Mark prior active agent match hits as stale so stale terms cannot be promoted.
    UPDATE agent_match_hits
       SET match_status = 'stale', updated_at = NOW()
     WHERE listing_id = OLD.id
       AND match_status IN ('qualified', 'pending_verification');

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
        jsonb_build_object('listing_id', OLD.id, 'active', NEW.active, 'listing_status', NEW.listing_status)
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 8. Expand RBAC role permissions idempotently for Agent auto-matching,
--    operating cash flow verification, and notification management.
-- ---------------------------------------------------------------------------
UPDATE roles
   SET permissions = (
     SELECT jsonb_agg(DISTINCT elem)
       FROM jsonb_array_elements_text(
         permissions || '["matching:manage_own","notifications:manage_own"]'::jsonb
       ) AS elem
   )
 WHERE code = 'buyer';

UPDATE roles
   SET permissions = (
     SELECT jsonb_agg(DISTINCT elem)
       FROM jsonb_array_elements_text(
         permissions || '["cashflow:submit_own","listings:history_own","notifications:manage_own"]'::jsonb
       ) AS elem
   )
 WHERE code = 'seller';

UPDATE roles
   SET permissions = (
     SELECT jsonb_agg(DISTINCT elem)
       FROM jsonb_array_elements_text(
         permissions || '["cashflow:verify","company_verification:manage","matching:run_staff","listings:history_staff"]'::jsonb
       ) AS elem
   )
 WHERE code = 'research';

UPDATE roles
   SET permissions = (
     SELECT jsonb_agg(DISTINCT elem)
       FROM jsonb_array_elements_text(
         permissions || '["matching:run_staff","notifications:audit_staff","listings:history_staff","company_verification:manage"]'::jsonb
       ) AS elem
   )
 WHERE code = 'admin';
