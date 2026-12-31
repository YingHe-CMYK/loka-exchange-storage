-- 0024_verified_stripe_revenue.sql
-- TrustMRR-grade read-only Stripe API automatic revenue verification.
-- Stores ONLY AES-256-GCM encrypted restricted read-only keys (rk_live_*)
-- alongside verified MRR, 30-day revenue, all-time revenue, active subscriptions,
-- MoM growth, and 6-month verified monthly series.

CREATE TABLE IF NOT EXISTS verified_revenue_connections (
  id                     TEXT PRIMARY KEY,
  owner_user_id          TEXT NOT NULL,
  domain                 TEXT NOT NULL UNIQUE,
  startup_name           TEXT NOT NULL,
  tagline                TEXT NOT NULL DEFAULT '',
  category               TEXT NOT NULL DEFAULT 'AI SaaS',
  founder_name           TEXT NOT NULL DEFAULT '',
  founder_x              TEXT NOT NULL DEFAULT '',
  provider               TEXT NOT NULL DEFAULT 'stripe' CHECK (provider IN ('stripe', 'polar', 'lemon_squeezy', 'revenuecat')),
  key_mode               TEXT NOT NULL DEFAULT 'live' CHECK (key_mode IN ('live', 'test')),
  key_fingerprint_sha256 TEXT NOT NULL,
  key_masked             TEXT NOT NULL,
  key_version            TEXT NOT NULL,
  key_iv_hex             TEXT NOT NULL,
  key_auth_tag_hex       TEXT NOT NULL,
  key_ciphertext_b64     TEXT NOT NULL,
  stripe_account_id      TEXT,
  currency               TEXT NOT NULL DEFAULT 'USD',
  mrr_usd                NUMERIC(14, 2) NOT NULL DEFAULT 0,
  revenue_30d_usd        NUMERIC(14, 2) NOT NULL DEFAULT 0,
  prev_30d_revenue_usd   NUMERIC(14, 2) NOT NULL DEFAULT 0,
  all_time_revenue_usd   NUMERIC(14, 2) NOT NULL DEFAULT 0,
  all_time_truncated     BOOLEAN NOT NULL DEFAULT FALSE,
  mom_growth_pct         NUMERIC(8, 2),
  active_subscriptions   INTEGER NOT NULL DEFAULT 0,
  asking_price_usd       NUMERIC(14, 2),
  multiple_arr           NUMERIC(8, 2),
  monthly_series_json    JSONB NOT NULL DEFAULT '[]'::jsonb,
  status                 TEXT NOT NULL DEFAULT 'verified' CHECK (status IN ('verified', 'sync_error', 'disconnected')),
  last_error             TEXT,
  last_synced_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vrc_status_mrr
  ON verified_revenue_connections (status, mrr_usd DESC);

CREATE INDEX IF NOT EXISTS idx_vrc_owner
  ON verified_revenue_connections (owner_user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS verified_revenue_snapshots (
  id                   TEXT PRIMARY KEY,
  connection_id        TEXT NOT NULL REFERENCES verified_revenue_connections(id) ON DELETE CASCADE,
  domain               TEXT NOT NULL,
  provider             TEXT NOT NULL DEFAULT 'stripe',
  mrr_usd              NUMERIC(14, 2) NOT NULL DEFAULT 0,
  revenue_30d_usd      NUMERIC(14, 2) NOT NULL DEFAULT 0,
  all_time_revenue_usd NUMERIC(14, 2) NOT NULL DEFAULT 0,
  mom_growth_pct       NUMERIC(8, 2),
  active_subscriptions INTEGER NOT NULL DEFAULT 0,
  synced_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vrs_conn_synced
  ON verified_revenue_snapshots (connection_id, synced_at DESC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'loka_app_rw') THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE verified_revenue_connections TO loka_app_rw;
    GRANT SELECT, INSERT ON TABLE verified_revenue_snapshots TO loka_app_rw;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'loka_audit_ro') THEN
    GRANT SELECT ON TABLE verified_revenue_connections, verified_revenue_snapshots TO loka_audit_ro;
  END IF;
END $$;
