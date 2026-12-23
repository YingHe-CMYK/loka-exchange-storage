-- An account's private request for a free manual review. No purchase or
-- subscription is created. Only internal staff may supply a reviewed answer.
CREATE TABLE local_listing_reviews (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  url TEXT NOT NULL CHECK (length(url) BETWEEN 1 AND 2048 AND url LIKE 'https://%'
    AND instr(url,'?')=0 AND instr(url,'#')=0),
  question TEXT NOT NULL CHECK (length(trim(question)) BETWEEN 1 AND 480),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','reviewed')),
  source TEXT NOT NULL CHECK (source IN ('direct','x','community','research')),
  answer TEXT,
  evidence_url TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(owner,url),
  CHECK (
    (status='submitted' AND answer IS NULL AND evidence_url IS NULL) OR
    (status='reviewed' AND answer IS NOT NULL AND length(trim(answer)) BETWEEN 1 AND 4000
      AND evidence_url IS NOT NULL AND length(evidence_url) BETWEEN 1 AND 2048
      AND evidence_url LIKE 'https://%' AND instr(evidence_url,'?')=0 AND instr(evidence_url,'#')=0)
  )
);
CREATE INDEX local_reviews_waiting ON local_listing_reviews(status,created_at);
