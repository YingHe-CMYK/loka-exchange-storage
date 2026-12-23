-- init_roles.sql
-- Least-privilege PostgreSQL roles for Loka Cash Flow Exchange (Neon / RDS / Local).
-- Requires PostgreSQL 16+. Passwords must be supplied via psql -v variables,
-- NEVER hardcoded in SQL or committed to Git:
--   psql "$ADMIN_URL" \
--     -v migrator_pw="'...'" -v app_pw="'...'" -v audit_pw="'...'" \
--     -f storage/postgres/init_roles.sql

-- Pass psql variables safely into session GUCs before entering the DO block
-- (psql does not interpolate :'var' inside dollar-quoted $$ blocks).
SELECT set_config('loka.migrator_pw', :'migrator_pw', false),
       set_config('loka.app_pw',      :'app_pw',      false),
       set_config('loka.audit_pw',    :'audit_pw',    false);

DO $$
DECLARE
  v_migrator_pw TEXT := current_setting('loka.migrator_pw');
  v_app_pw      TEXT := current_setting('loka.app_pw');
  v_audit_pw    TEXT := current_setting('loka.audit_pw');
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'loka_migrator') THEN
    EXECUTE format('CREATE ROLE loka_migrator LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE', v_migrator_pw);
  ELSE
    EXECUTE format('ALTER ROLE loka_migrator WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE', v_migrator_pw);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'loka_app_rw') THEN
    EXECUTE format('CREATE ROLE loka_app_rw LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE', v_app_pw);
  ELSE
    EXECUTE format('ALTER ROLE loka_app_rw WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE', v_app_pw);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'loka_audit_ro') THEN
    EXECUTE format('CREATE ROLE loka_audit_ro LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE', v_audit_pw);
  ELSE
    EXECUTE format('ALTER ROLE loka_audit_ro WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE', v_audit_pw);
  END IF;
END
$$;

-- Lock down schema creation for application & audit accounts
REVOKE CREATE ON SCHEMA public FROM PUBLIC, loka_app_rw, loka_audit_ro;
GRANT USAGE ON SCHEMA public TO loka_migrator, loka_app_rw, loka_audit_ro;
GRANT CREATE ON SCHEMA public TO loka_migrator;

-- Reset existing privileges cleanly before granting exact least-privilege surface
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM loka_app_rw, loka_audit_ro;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM loka_app_rw, loka_audit_ro;

-- 1. loka_migrator: DDL & migration runner only (never used by runtime Worker)
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO loka_migrator;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO loka_migrator;

-- 2. loka_app_rw: runtime API Worker account (NO DROP, NO ALTER, NO TRUNCATE)
GRANT SELECT, INSERT, UPDATE ON
  users,
  roles,
  user_roles,
  user_sessions,
  account_claims,
  staff_operators,
  sale_listings,
  sale_inquiries,
  buyer_demands,
  financing_rounds,
  round_subscriptions,
  revenue_share_months,
  revenue_share_lines,
  deals,
  deal_matches,
  deal_confirmations,
  listing_reviews,
  review_orders,
  seller_disclosures,
  evidence_records,
  payment_receipts,
  user_pii_vault,
  user_profile_records,
  system_feature_flags,
  ai_usd_accounts,
  listing_cashflow_records,
  company_verifications,
  agent_match_mandates,
  agent_match_runs,
  agent_match_hits,
  agent_negotiation_sessions,
  notification_channels,
  match_notifications
TO loka_app_rw;

-- Strictly append-only tables: loka_app_rw has NO UPDATE and NO DELETE
GRANT SELECT, INSERT ON
  audit_events,
  staff_operation_audit,
  review_order_events,
  deal_artifacts,
  ai_usd_journal_entries,
  ai_usd_ledger_lines,
  listing_status_history,
  notification_delivery_attempts,
  agent_negotiation_rounds
TO loka_app_rw;

-- reputation_entries: INSERT + column-scoped UPDATE(status) only (for reversals); NO DELETE
GRANT SELECT, INSERT, UPDATE (status) ON reputation_entries TO loka_app_rw;

-- Read-only access to views & sequences
GRANT SELECT ON
  v_active_eligible_listings,
  v_eligible_business_listings,
  v_business_sale_candidates,
  v_record_pairs,
  v_active_disclosures,
  v_user_reputation_summary,
  v_user_reputation_tiers,
  v_deal_dossier
TO loka_app_rw;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO loka_app_rw;

-- 3. loka_audit_ro: read-only reconciliation/audit account (NO access to user_pii_vault!)
GRANT SELECT ON
  deals,
  deal_matches,
  deal_confirmations,
  evidence_records,
  reputation_entries,
  audit_events,
  staff_operation_audit,
  listing_status_history,
  listing_cashflow_records,
  agent_match_runs,
  agent_match_hits,
  agent_negotiation_sessions,
  agent_negotiation_rounds,
  match_notifications,
  notification_delivery_attempts,
  ai_usd_accounts,
  ai_usd_journal_entries,
  ai_usd_ledger_lines,
  v_active_eligible_listings,
  v_deal_dossier,
  v_user_reputation_summary,
  v_user_reputation_tiers,
  schema_migrations,
  migration_runs,
  migration_record_map
TO loka_audit_ro;
