-- 0025_startup_detail_daily_and_metrics.sql
-- Extends verified_revenue_connections with 60-day daily Stripe series and
-- TrustMRR startup detail metadata (founded_month, country, x_followers, profit_margin_pct),
-- plus real persistent view/save/buyer-interest counters for all startup detail pages.

ALTER TABLE verified_revenue_connections
  ADD COLUMN IF NOT EXISTS daily_series_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS founded_month TEXT,
  ADD COLUMN IF NOT EXISTS country_code TEXT,
  ADD COLUMN IF NOT EXISTS country_name TEXT,
  ADD COLUMN IF NOT EXISTS x_followers INTEGER,
  ADD COLUMN IF NOT EXISTS profit_margin_pct NUMERIC(5, 2);

CREATE TABLE IF NOT EXISTS startup_profile_metrics (
  domain           TEXT PRIMARY KEY,
  view_count       INTEGER NOT NULL DEFAULT 0,
  interested_count INTEGER NOT NULL DEFAULT 0,
  save_count       INTEGER NOT NULL DEFAULT 0,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS startup_profile_interests (
  domain      TEXT NOT NULL,
  actor_key   TEXT NOT NULL,
  action_type TEXT NOT NULL CHECK (action_type IN ('interested', 'saved')),
  note        TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (domain, actor_key, action_type)
);

CREATE INDEX IF NOT EXISTS idx_spi_domain_action
  ON startup_profile_interests (domain, action_type);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'loka_app_rw') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE startup_profile_metrics TO loka_app_rw;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE startup_profile_interests TO loka_app_rw;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'loka_audit_ro') THEN
    GRANT SELECT ON TABLE startup_profile_metrics, startup_profile_interests TO loka_audit_ro;
  END IF;
END $$;
