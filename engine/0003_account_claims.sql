CREATE TABLE account_claims (guest TEXT PRIMARY KEY, account TEXT NOT NULL, drafts TEXT NOT NULL, claimed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
--> statement-breakpoint
CREATE INDEX claims_by_account ON account_claims(account);
