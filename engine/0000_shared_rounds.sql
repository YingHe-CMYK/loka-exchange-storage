CREATE TABLE shared_rounds (id TEXT PRIMARY KEY, owner TEXT NOT NULL, client_key TEXT NOT NULL, name TEXT NOT NULL, sector TEXT NOT NULL, description TEXT NOT NULL, mrr INTEGER NOT NULL, valuation INTEGER NOT NULL, allocation INTEGER NOT NULL, UNIQUE(owner,client_key));
--> statement-breakpoint
CREATE TABLE subscriptions (id TEXT PRIMARY KEY, round_id TEXT NOT NULL REFERENCES shared_rounds(id), investor TEXT NOT NULL, amount INTEGER NOT NULL, question TEXT NOT NULL, confirmed INTEGER NOT NULL DEFAULT 0, UNIQUE(round_id,investor));
