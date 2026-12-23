-- Whole-business introductions. No bids, ownership transfers or payments.
CREATE TABLE local_briefs (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind='business'),
  text TEXT NOT NULL,
  sector TEXT NOT NULL,
  max_price REAL NOT NULL CHECK (max_price>0),
  min_mrr REAL NOT NULL CHECK (min_mrr>=0),
  email TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  withdrawn_at TEXT
);
CREATE UNIQUE INDEX local_active_brief
  ON local_briefs(owner,sector COLLATE NOCASE,max_price,min_mrr,text) WHERE active=1;

CREATE TABLE local_introductions (
  id TEXT PRIMARY KEY,
  brief_id TEXT NOT NULL REFERENCES local_briefs(id),
  listing_id TEXT NOT NULL REFERENCES local_sales(id),
  asking REAL NOT NULL,
  mrr REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested','accepted','declined','cancelled')),
  seller_email TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(brief_id,listing_id),
  CHECK ((status='accepted')=(seller_email IS NOT NULL))
);
CREATE INDEX local_intros_by_listing ON local_introductions(listing_id,status);

-- Legacy workspace links can own listings. Unclaimed guest listings have
-- no account to consent to an introduction and are not eligible here.
CREATE VIEW local_business_sales AS
  SELECT s.id,s.name,s.sector,s.asking,s.mrr,s.active,COALESCE(c.account,s.owner) AS seller
    FROM local_sales s LEFT JOIN account_claims c ON c.guest=s.owner
   WHERE COALESCE(c.account,s.owner) LIKE 'account:%';

-- The private free text is never itself a matching signal. Only the three
-- structured filters reviewed by the buyer are used. Do not persist candidates.
CREATE VIEW local_business_candidates AS
  SELECT b.id AS brief_id,b.owner AS buyer,s.id AS listing_id,s.seller,s.name,s.sector,s.asking,s.mrr
    FROM local_briefs b JOIN local_business_sales s
      ON b.active=1 AND s.active=1 AND b.owner<>s.seller
     AND s.asking<=b.max_price AND s.mrr>=b.min_mrr
     AND (b.sector='' OR b.sector=trim(s.sector) COLLATE NOCASE);

-- Invalidate both pending requests and existing email access at the same
-- time as the underlying change. Re-listing never restores earlier consent.
CREATE TRIGGER local_intro_listing_changed AFTER UPDATE ON local_sales
WHEN NEW.active<>1 OR OLD.owner IS NOT NEW.owner OR OLD.name IS NOT NEW.name
  OR OLD.sector IS NOT NEW.sector OR OLD.description IS NOT NEW.description
  OR OLD.asking IS NOT NEW.asking OR OLD.mrr IS NOT NEW.mrr OR OLD.margin IS NOT NEW.margin
BEGIN
  UPDATE local_introductions SET status='cancelled',seller_email=NULL,updated_at=CURRENT_TIMESTAMP
   WHERE listing_id=OLD.id AND status IN ('requested','accepted');
END;

CREATE TRIGGER local_intro_brief_withdrawn AFTER UPDATE OF active ON local_briefs
WHEN NEW.active=0
BEGIN
  UPDATE local_introductions SET status='cancelled',seller_email=NULL,updated_at=CURRENT_TIMESTAMP
   WHERE brief_id=OLD.id AND status IN ('requested','accepted');
END;
