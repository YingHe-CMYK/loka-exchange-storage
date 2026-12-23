-- 0004_reputation_ledger.sql
-- Evidence-backed, append-only reputation ledger and idempotent migration tracking.
-- Every reputation delta MUST reference both a unified deal (deal_id / deal_no)
-- and an evidence_record_id belonging to that same deal.

CREATE TABLE IF NOT EXISTS reputation_entries (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) BETWEEN 1 AND 128),
  entry_seq BIGSERIAL UNIQUE,
  subject_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  counterparty_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE RESTRICT,
  deal_no TEXT NOT NULL REFERENCES deals(deal_no) ON DELETE RESTRICT,
  evidence_record_id TEXT NOT NULL REFERENCES evidence_records(id) ON DELETE RESTRICT,
  evidence_sha256 TEXT NOT NULL CHECK (evidence_sha256 ~ '^[0-9a-f]{64}$'),
  event_code TEXT NOT NULL CHECK (event_code IN (
    'mutual_intro_confirmed',
    'seller_disclosure_shared',
    'seller_disclosure_verified',
    'payment_receipt_verified',
    'revenue_share_settled',
    'review_report_approved',
    'late_revocation_penalty',
    'terms_breach_penalty',
    'dispute_reversal'
  )),
  dimension TEXT NOT NULL CHECK (dimension IN (
    'disclosure_integrity',
    'settlement_reliability',
    'responsiveness',
    'counterparty_conduct'
  )),
  score_delta INTEGER NOT NULL CHECK (score_delta BETWEEN -100 AND 100 AND score_delta <> 0),
  weight_bps INTEGER NOT NULL DEFAULT 10000 CHECK (weight_bps BETWEEN 1 AND 10000),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'reversed')),
  reverses_entry_id TEXT UNIQUE REFERENCES reputation_entries(id) ON DELETE RESTRICT,
  issued_by_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  rationale TEXT NOT NULL CHECK (length(trim(rationale)) BETWEEN 1 AND 600),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (counterparty_user_id IS NULL OR counterparty_user_id <> subject_user_id),
  CHECK ((event_code = 'dispute_reversal') = (reverses_entry_id IS NOT NULL))
);

-- Idempotency: replaying the same evidence + event for a user on a deal never double-counts.
CREATE UNIQUE INDEX IF NOT EXISTS uq_reputation_idempotent
  ON reputation_entries (subject_user_id, deal_id, evidence_record_id, event_code)
  WHERE event_code <> 'dispute_reversal';

CREATE INDEX IF NOT EXISTS idx_reputation_subject ON reputation_entries (subject_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reputation_deal ON reputation_entries (deal_id, created_at);

-- Database-level invariant check: evidence must belong to the same deal_id & deal_no,
-- and evidence_sha256 must match the evidence record's content_sha256.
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

  IF NEW.event_code IN ('seller_disclosure_verified', 'payment_receipt_verified', 'revenue_share_settled', 'review_report_approved')
     AND ev.verification_status <> 'verified' THEN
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

DROP TRIGGER IF EXISTS trg_reputation_validate_evidence ON reputation_entries;
CREATE TRIGGER trg_reputation_validate_evidence
  BEFORE INSERT ON reputation_entries
  FOR EACH ROW EXECUTE FUNCTION fn_validate_reputation_evidence();

-- Append-only ledger guard: never DELETE rows, and allow UPDATE ONLY for
-- marking status 'active' -> 'reversed' without touching any other field.
CREATE OR REPLACE FUNCTION fn_protect_reputation_ledger()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'reputation_entries is append-only and cannot be deleted';
  END IF;
  IF OLD.status = 'active' AND NEW.status = 'reversed'
     AND NEW.id = OLD.id
     AND NEW.subject_user_id = OLD.subject_user_id
     AND NEW.counterparty_user_id IS NOT DISTINCT FROM OLD.counterparty_user_id
     AND NEW.deal_id = OLD.deal_id
     AND NEW.deal_no = OLD.deal_no
     AND NEW.evidence_record_id = OLD.evidence_record_id
     AND NEW.evidence_sha256 = OLD.evidence_sha256
     AND NEW.event_code = OLD.event_code
     AND NEW.dimension = OLD.dimension
     AND NEW.score_delta = OLD.score_delta
     AND NEW.weight_bps = OLD.weight_bps
     AND NEW.reverses_entry_id IS NOT DISTINCT FROM OLD.reverses_entry_id
     AND NEW.issued_by_user_id IS NOT DISTINCT FROM OLD.issued_by_user_id
     AND NEW.rationale = OLD.rationale
     AND NEW.created_at = OLD.created_at
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'reputation_entries fields are immutable; post a reversal entry instead';
END;
$$;

DROP TRIGGER IF EXISTS trg_reputation_protect_ledger ON reputation_entries;
CREATE TRIGGER trg_reputation_protect_ledger
  BEFORE UPDATE OR DELETE ON reputation_entries
  FOR EACH ROW EXECUTE FUNCTION fn_protect_reputation_ledger();

-- Aggregated reputation view per user (only verified/active net ledger deltas).
CREATE OR REPLACE VIEW v_user_reputation_summary AS
SELECT
  u.id AS user_id,
  COALESCE(SUM(ROUND((r.score_delta::numeric * r.weight_bps) / 10000.0)), 0)::BIGINT AS total_score,
  COUNT(r.id) FILTER (WHERE r.event_code <> 'dispute_reversal') AS total_events,
  COUNT(DISTINCT r.deal_id) AS verified_deals_count,
  COUNT(DISTINCT r.evidence_record_id) AS evidence_count,
  COALESCE(SUM(r.score_delta) FILTER (WHERE r.dimension = 'disclosure_integrity'), 0)::BIGINT AS disclosure_score,
  COALESCE(SUM(r.score_delta) FILTER (WHERE r.dimension = 'settlement_reliability'), 0)::BIGINT AS settlement_score,
  COALESCE(SUM(r.score_delta) FILTER (WHERE r.dimension = 'responsiveness'), 0)::BIGINT AS responsiveness_score,
  COALESCE(SUM(r.score_delta) FILTER (WHERE r.dimension = 'counterparty_conduct'), 0)::BIGINT AS conduct_score,
  MAX(r.created_at) AS last_event_at
FROM users u
LEFT JOIN reputation_entries r ON r.subject_user_id = u.id
GROUP BY u.id;

-- Unified deal dossier view combining demand, listing, match, confirmations,
-- evidence counts, and reputation counts under one deal_no.
CREATE OR REPLACE VIEW v_deal_dossier AS
SELECT
  d.id AS deal_id,
  d.deal_no,
  d.deal_type,
  d.currency,
  d.status,
  d.buyer_user_id,
  d.seller_user_id,
  d.buyer_demand_id,
  d.sale_listing_id,
  d.financing_round_id,
  d.subscription_id,
  d.snapshot_asking_cents,
  d.snapshot_mrr_cents,
  d.snapshot_amount_cents,
  d.buyer_confirmed_at,
  d.seller_confirmed_at,
  m.id AS match_id,
  m.status AS match_status,
  (SELECT COUNT(*) FROM deal_confirmations c WHERE c.deal_id = d.id) AS confirmation_count,
  (SELECT COUNT(*) FROM evidence_records e WHERE e.deal_id = d.id) AS evidence_count,
  (SELECT COUNT(*) FROM evidence_records e WHERE e.deal_id = d.id AND e.verification_status = 'verified') AS verified_evidence_count,
  (SELECT COUNT(*) FROM reputation_entries rep WHERE rep.deal_id = d.id) AS reputation_entry_count,
  (SELECT COUNT(*) FROM audit_events a WHERE a.deal_id = d.id) AS audit_event_count,
  d.created_at,
  d.updated_at,
  d.closed_at
FROM deals d
LEFT JOIN deal_matches m ON m.deal_id = d.id;

-- Migration drill tracking tables for idempotent SQLite/D1 -> Postgres imports.
CREATE TABLE IF NOT EXISTS migration_runs (
  run_id TEXT PRIMARY KEY,
  source_name TEXT NOT NULL,
  source_fingerprint TEXT NOT NULL,
  anonymized BOOLEAN NOT NULL CHECK (anonymized = TRUE),
  status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed')),
  summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS migration_record_map (
  source_db TEXT NOT NULL,
  source_table TEXT NOT NULL,
  source_pk TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_pk TEXT NOT NULL,
  deal_no TEXT REFERENCES deals(deal_no) ON DELETE RESTRICT,
  first_run_id TEXT NOT NULL REFERENCES migration_runs(run_id) ON DELETE RESTRICT,
  last_run_id TEXT NOT NULL REFERENCES migration_runs(run_id) ON DELETE RESTRICT,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (source_db, source_table, source_pk)
);
