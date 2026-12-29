-- 0023_twin_match_biseoting.sql
-- Pickle + Biseoting + Bui "Dual-Twin Autonomous Pre-Chat" schema:
--   1. twin_secret_gists: private user mandate & dealbreakers (never exposed pre-unlock)
--   2. twin_match_reports: 100-point compatibility report cards from background Agent <-> Agent chat
--      with silent-pass and mutual-approval identity unlock
--   3. twin_cloud_executions: zero-copy-paste autonomous cloud execution queue
--      (cloud mail relay, cloud browser LinkedIn/web task, AI voice call scheduling, deal room group)

CREATE TABLE IF NOT EXISTS twin_secret_gists (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  role_mode TEXT NOT NULL DEFAULT 'buyer' CHECK (role_mode IN ('buyer', 'seller', 'sourcer')),
  core_mandate TEXT NOT NULL,
  dealbreakers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ticket_band TEXT NOT NULL DEFAULT '$100k–$1M',
  timeline TEXT NOT NULL DEFAULT '30 days',
  lang TEXT NOT NULL DEFAULT 'zh' CHECK (lang IN ('en', 'zh')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS twin_match_reports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  gist_id TEXT NOT NULL REFERENCES twin_secret_gists(id) ON DELETE CASCADE,
  candidate_domain TEXT NOT NULL,
  blind_code TEXT NOT NULL,
  blind_headline_en TEXT NOT NULL,
  blind_headline_zh TEXT NOT NULL,
  candidate_company_name TEXT NOT NULL,
  candidate_founder TEXT NOT NULL DEFAULT '',
  candidate_email TEXT NOT NULL DEFAULT '',
  candidate_linkedin TEXT NOT NULL DEFAULT '',
  candidate_sector TEXT NOT NULL DEFAULT '',
  candidate_mrr_usd NUMERIC(18,2),
  candidate_growth_pct NUMERIC(8,2),
  compatibility_score INTEGER NOT NULL CHECK (compatibility_score BETWEEN 0 AND 100),
  subscores_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  why_meet_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  complementarity_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  background_twins_screened INTEGER NOT NULL DEFAULT 32,
  background_rounds INTEGER NOT NULL DEFAULT 6,
  user_decision TEXT NOT NULL DEFAULT 'pending' CHECK (user_decision IN ('pending', 'approved', 'passed')),
  counterparty_decision TEXT NOT NULL DEFAULT 'pending' CHECK (counterparty_decision IN ('pending', 'approved', 'passed')),
  status TEXT NOT NULL DEFAULT 'report_ready'
    CHECK (status IN ('report_ready', 'awaiting_counterparty', 'mutual_unlocked', 'silently_closed')),
  deal_room_code TEXT,
  unlocked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, candidate_domain)
);

CREATE INDEX IF NOT EXISTS idx_twin_match_reports_user_status
  ON twin_match_reports (user_id, status, compatibility_score DESC);

CREATE TABLE IF NOT EXISTS twin_cloud_executions (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES twin_match_reports(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action_type TEXT NOT NULL CHECK (action_type IN ('cloud_mail_relay', 'cloud_browser_linkedin', 'ai_voice_call', 'deal_room_group')),
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  execution_status TEXT NOT NULL DEFAULT 'queued_cloud_runner'
    CHECK (execution_status IN ('queued_cloud_runner', 'dispatched', 'completed', 'awaiting_provider_key', 'failed')),
  runner_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_twin_cloud_executions_match
  ON twin_cloud_executions (match_id, created_at DESC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'loka_app_rw') THEN
    GRANT SELECT, INSERT, UPDATE ON twin_secret_gists, twin_match_reports, twin_cloud_executions TO loka_app_rw;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'loka_audit_ro') THEN
    GRANT SELECT ON twin_secret_gists, twin_match_reports, twin_cloud_executions TO loka_audit_ro;
  END IF;
END
$$;
