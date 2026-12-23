-- One buyer-selected public URL per accepted introduction and quote request.
-- Only seller-entered monthly totals are stored. No credentials or files.
CREATE TABLE local_seller_disclosures (
  id TEXT PRIMARY KEY NOT NULL,
  intro_id TEXT NOT NULL UNIQUE REFERENCES local_introductions(id),
  order_id TEXT NOT NULL UNIQUE REFERENCES local_review_orders(id),
  review_id TEXT NOT NULL UNIQUE REFERENCES local_listing_reviews(id),
  status TEXT NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','shared','declined','revoked')),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  expires_on TEXT NOT NULL,
  statement TEXT,
  requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  shared_at TEXT,
  ended_at TEXT,
  CHECK ((status IN ('revoked','declined'))=(ended_at IS NOT NULL)),
  CHECK ((status='shared' AND statement IS NOT NULL AND length(statement) BETWEEN 1 AND 8000
           AND shared_at IS NOT NULL) OR (status<>'shared' AND statement IS NULL))
);

CREATE VIEW local_record_pairs AS
  SELECT i.id AS intro_id,c.buyer,c.seller
    FROM local_introductions i JOIN local_business_candidates c USING(brief_id,listing_id)
   WHERE i.status='accepted' AND c.buyer<>c.seller AND c.asking=i.asking AND c.mrr=i.mrr;

-- This is the only source of current figures for staff. The order may have
-- a shorter lifetime than the original consent. Never fall back to raw rows.
CREATE VIEW local_active_disclosures AS
  SELECT d.id,d.intro_id,d.review_id,d.order_id,d.period_start,d.period_end,
         d.expires_on,d.statement,d.shared_at
    FROM local_seller_disclosures d JOIN local_record_pairs p ON p.intro_id=d.intro_id
    JOIN local_listing_reviews r ON r.id=d.review_id AND r.owner=p.buyer AND r.status='reviewed'
    JOIN local_review_orders o ON o.id=d.order_id AND o.review_id=r.id
   WHERE d.status='shared' AND d.expires_on>=date('now')
     AND (o.status='requested' OR
       (o.status IN ('quoted','accepted','delivered','approved','paid') AND
        o.period_start=d.period_start AND o.period_end=d.period_end AND
        o.expires_on BETWEEN date('now') AND d.expires_on));

CREATE TRIGGER local_disclosure_new BEFORE INSERT ON local_seller_disclosures
WHEN NEW.status<>'requested' OR NEW.shared_at IS NOT NULL
  OR NEW.period_start IS NOT strftime('%Y-%m',NEW.period_start||'-01')
  OR NEW.period_start NOT BETWEEN strftime('%Y-%m','now','start of month','-12 months')
                              AND strftime('%Y-%m','now','start of month','-3 months')
  OR NEW.period_end IS NOT strftime('%Y-%m',NEW.period_start||'-01','+2 months')
  OR NEW.expires_on<>date('now','+29 days')
  OR NOT EXISTS (
     SELECT 1 FROM local_record_pairs p JOIN local_listing_reviews r ON r.owner=p.buyer
       JOIN local_review_orders o ON o.review_id=r.id
      WHERE p.intro_id=NEW.intro_id AND r.id=NEW.review_id AND r.status='reviewed'
        AND o.id=NEW.order_id AND o.status='requested')
BEGIN
  SELECT RAISE(ABORT,'An active introduction and a matching quote request are required');
END;

CREATE TRIGGER local_disclosure_transition BEFORE UPDATE ON local_seller_disclosures
WHEN NEW.id IS NOT OLD.id OR NEW.intro_id IS NOT OLD.intro_id OR NEW.order_id IS NOT OLD.order_id
  OR NEW.review_id IS NOT OLD.review_id OR NEW.period_start IS NOT OLD.period_start
  OR NEW.period_end IS NOT OLD.period_end OR NEW.expires_on IS NOT OLD.expires_on
  OR NEW.requested_at IS NOT OLD.requested_at
  OR NOT (
     (OLD.status='requested' AND NEW.status='shared' AND OLD.expires_on>=date('now')
       AND EXISTS (
         SELECT 1 FROM local_record_pairs p JOIN local_listing_reviews r ON r.owner=p.buyer
           JOIN local_review_orders o ON o.review_id=r.id
          WHERE p.intro_id=OLD.intro_id AND r.id=OLD.review_id AND r.status='reviewed'
            AND o.id=OLD.order_id AND o.status='requested'))
     OR (OLD.status='requested' AND NEW.status='declined' AND NEW.shared_at IS NULL)
     OR (OLD.status IN ('requested','shared') AND NEW.status='revoked' AND NEW.shared_at IS OLD.shared_at)
  )
BEGIN
  SELECT RAISE(ABORT,'Disclosure changed or no longer available');
END;

-- The original manual evidence path is valid only for unlinked orders.
CREATE TRIGGER local_disclosure_quote_guard BEFORE UPDATE OF status ON local_review_orders
WHEN NEW.status IN ('quoted','accepted','delivered','approved','paid')
  AND EXISTS (SELECT 1 FROM local_seller_disclosures WHERE order_id=OLD.id)
  AND NOT EXISTS (
    SELECT 1 FROM local_active_disclosures d WHERE d.order_id=OLD.id
      AND d.period_start=NEW.period_start AND d.period_end=NEW.period_end AND d.expires_on>=NEW.expires_on)
BEGIN
  SELECT RAISE(ABORT,'Seller consent is missing or does not cover these terms');
END;

-- Each trigger does one conditional update. The terminal-state guards stop
-- the reverse link from firing twice, including with recursive triggers on.
CREATE TRIGGER local_disclosure_intro_closed AFTER UPDATE OF status ON local_introductions
WHEN NEW.status<>'accepted'
BEGIN
  UPDATE local_seller_disclosures SET status='revoked',statement=NULL,ended_at=CURRENT_TIMESTAMP
   WHERE intro_id=NEW.id AND status IN ('requested','shared');
END;

CREATE TRIGGER local_disclosure_order_closed AFTER UPDATE OF status ON local_review_orders
WHEN NEW.status IN ('cancelled','revoked')
BEGIN
  UPDATE local_seller_disclosures SET status='revoked',statement=NULL,ended_at=CURRENT_TIMESTAMP
   WHERE order_id=NEW.id AND status IN ('requested','shared');
END;

CREATE TRIGGER local_disclosure_seller_stopped AFTER UPDATE OF status ON local_seller_disclosures
WHEN NEW.status IN ('declined','revoked')
BEGIN
  UPDATE local_review_orders SET status='revoked',ended_at=CURRENT_TIMESTAMP
   WHERE id=NEW.order_id AND status NOT IN ('cancelled','revoked');
END;
