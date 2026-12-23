-- A request for a quote is free. It does not grant access to seller records,
-- authorize outreach, or initiate a payment. References are staff-only IDs.
CREATE TABLE local_review_orders (
  id TEXT PRIMARY KEY NOT NULL,
  review_id TEXT NOT NULL UNIQUE REFERENCES local_listing_reviews(id),
  status TEXT NOT NULL DEFAULT 'requested' CHECK(status IN
    ('requested','quoted','accepted','delivered','approved','paid','cancelled','revoked')),
  version INTEGER NOT NULL DEFAULT 0 CHECK (version IN (0,1)),
  price_cents INTEGER CHECK(price_cents IS NULL OR
    (typeof(price_cents)='integer' AND price_cents BETWEEN 1 AND 1000000000000)),
  period_start TEXT,
  period_end TEXT,
  authority_ref TEXT,
  materials_ref TEXT,
  expires_on TEXT,
  report TEXT,
  receipt_ref TEXT COLLATE NOCASE UNIQUE,
  received_cents INTEGER,
  requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  quoted_at TEXT,
  accepted_at TEXT,
  delivered_at TEXT,
  approved_at TEXT,
  paid_at TEXT,
  ended_at TEXT,
  CHECK ((status IN ('cancelled','revoked'))=(ended_at IS NOT NULL)),
  CHECK ((version=0 AND price_cents IS NULL AND period_start IS NULL AND period_end IS NULL
           AND authority_ref IS NULL AND materials_ref IS NULL AND expires_on IS NULL AND quoted_at IS NULL)
    OR (version=1 AND price_cents IS NOT NULL AND quoted_at IS NOT NULL
        AND period_start IS NOT NULL AND period_start IS strftime('%Y-%m',period_start||'-01')
        AND period_end IS NOT NULL AND period_end IS strftime('%Y-%m',period_start||'-01','+2 months')
        AND expires_on IS NOT NULL AND expires_on IS date(expires_on,'+0 days')
        AND authority_ref IS NOT NULL AND authority_ref=trim(authority_ref)
        AND length(authority_ref) BETWEEN 1 AND 120 AND authority_ref NOT GLOB '*[@?]*' AND instr(authority_ref,'://')=0
        AND materials_ref IS NOT NULL AND materials_ref=trim(materials_ref)
        AND length(materials_ref) BETWEEN 1 AND 120 AND materials_ref NOT GLOB '*[@?]*' AND instr(materials_ref,'://')=0)),
  CHECK ((report IS NULL AND delivered_at IS NULL) OR
    (report IS NOT NULL AND delivered_at IS NOT NULL AND length(trim(report)) BETWEEN 1 AND 8000)),
  CHECK ((receipt_ref IS NULL AND received_cents IS NULL AND paid_at IS NULL)
    OR (receipt_ref IS NOT NULL AND receipt_ref=trim(receipt_ref) AND length(receipt_ref) BETWEEN 1 AND 120
        AND receipt_ref NOT GLOB '*[@?]*' AND instr(receipt_ref,'://')=0
        AND typeof(received_cents)='integer' AND received_cents IS price_cents AND paid_at IS NOT NULL))
);
CREATE INDEX local_review_orders_queue ON local_review_orders(status,requested_at);

CREATE TABLE local_review_order_events (
  id INTEGER PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES local_review_orders(id),
  status TEXT NOT NULL,
  version INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(order_id,status)
);

-- No backfilling an approved order, changing an accepted quote or rewriting
-- a report after delivery. A staff revocation blocks any further steps and
-- retains any prior receipt for reconciliation.
CREATE TRIGGER local_review_request_only BEFORE INSERT ON local_review_orders
WHEN NEW.status<>'requested' OR NEW.version<>0 OR NEW.accepted_at IS NOT NULL
  OR NEW.delivered_at IS NOT NULL OR NEW.approved_at IS NOT NULL OR NEW.paid_at IS NOT NULL
  OR NOT EXISTS (SELECT 1 FROM local_listing_reviews WHERE id=NEW.review_id AND status='reviewed')
BEGIN
  SELECT RAISE(ABORT,'A reviewed request must come first');
END;

CREATE TRIGGER local_review_order_transition BEFORE UPDATE ON local_review_orders
WHEN OLD.id IS NOT NEW.id OR OLD.review_id IS NOT NEW.review_id OR OLD.requested_at IS NOT NEW.requested_at
  OR NOT (
    (OLD.status='requested' AND NEW.status='quoted' AND NEW.version=1 AND NEW.expires_on>=date('now'))
    OR (OLD.status='quoted' AND NEW.status='accepted' AND NEW.accepted_at IS NOT NULL)
    OR (OLD.status='accepted' AND NEW.status='delivered' AND NEW.delivered_at IS NOT NULL)
    OR (OLD.status='delivered' AND NEW.status='approved' AND NEW.approved_at IS NOT NULL)
    OR (OLD.status='approved' AND NEW.status='paid' AND NEW.paid_at IS NOT NULL)
    OR (OLD.status IN ('requested','quoted') AND NEW.status='cancelled')
    OR (OLD.status NOT IN ('revoked','cancelled') AND NEW.status='revoked')
  )
  OR (NEW.status NOT IN ('revoked','cancelled') AND OLD.expires_on<date('now'))
  OR (NEW.status<>'quoted' AND (
      NEW.version IS NOT OLD.version OR NEW.price_cents IS NOT OLD.price_cents
      OR NEW.period_start IS NOT OLD.period_start OR NEW.period_end IS NOT OLD.period_end
      OR NEW.authority_ref IS NOT OLD.authority_ref OR NEW.materials_ref IS NOT OLD.materials_ref
      OR NEW.expires_on IS NOT OLD.expires_on OR NEW.quoted_at IS NOT OLD.quoted_at))
  OR (NEW.status<>'accepted' AND NEW.accepted_at IS NOT OLD.accepted_at)
  OR (NEW.status<>'delivered' AND (NEW.report IS NOT OLD.report OR NEW.delivered_at IS NOT OLD.delivered_at))
  OR (NEW.status<>'approved' AND NEW.approved_at IS NOT OLD.approved_at)
  OR (NEW.status<>'paid' AND (NEW.receipt_ref IS NOT OLD.receipt_ref OR
      NEW.received_cents IS NOT OLD.received_cents OR NEW.paid_at IS NOT OLD.paid_at))
BEGIN
  SELECT RAISE(ABORT,'Review order terms or state changed');
END;

CREATE TRIGGER local_review_request_event AFTER INSERT ON local_review_orders
BEGIN
  INSERT INTO local_review_order_events(order_id,status,version) VALUES(NEW.id,NEW.status,NEW.version);
END;

CREATE TRIGGER local_review_transition_event AFTER UPDATE OF status ON local_review_orders
BEGIN
  INSERT INTO local_review_order_events(order_id,status,version) VALUES(NEW.id,NEW.status,NEW.version);
END;
