-- 0022_agent_seller_outreach.sql
-- Stores authenticated Exchange Agent seller-sourcing outreach logs
-- (Gmail / Email & LinkedIn founder outreach) with cross-user collision
-- protection and status tracking (drafted -> email_sent / linkedin_contacted -> replied -> onboarded).

CREATE TABLE IF NOT EXISTS agent_seller_outreach (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  domain TEXT NOT NULL,
  company_name TEXT NOT NULL,
  founder_name TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL CHECK (channel IN ('gmail', 'email', 'linkedin', 'x')),
  target_address TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  message_preview TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'contacted'
    CHECK (status IN ('drafted', 'email_sent', 'linkedin_contacted', 'replied', 'onboarded', 'opted_out')),
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_seller_outreach_user_time
  ON agent_seller_outreach (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_agent_seller_outreach_domain_time
  ON agent_seller_outreach (lower(domain), updated_at DESC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'loka_app_rw') THEN
    GRANT SELECT, INSERT, UPDATE ON agent_seller_outreach TO loka_app_rw;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'loka_audit_ro') THEN
    GRANT SELECT ON agent_seller_outreach TO loka_audit_ro;
  END IF;
END
$$;
