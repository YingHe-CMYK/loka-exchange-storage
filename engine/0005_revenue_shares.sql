ALTER TABLE shared_rounds ADD COLUMN share_bps INTEGER NOT NULL DEFAULT 0;
CREATE TABLE share_months(round_id TEXT REFERENCES shared_rounds(id), period TEXT, rate INTEGER NOT NULL, gross INTEGER NOT NULL, refunds INTEGER NOT NULL, pool INTEGER NOT NULL, capital INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'review', PRIMARY KEY(round_id,period));
CREATE TABLE share_lines(round_id TEXT, period TEXT, sub TEXT REFERENCES subscriptions(id), capital INTEGER NOT NULL, due INTEGER NOT NULL, PRIMARY KEY(round_id,period,sub), FOREIGN KEY(round_id,period) REFERENCES share_months(round_id,period));
