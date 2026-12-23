ALTER TABLE subscriptions ADD COLUMN instructions TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE payment_receipts (id TEXT PRIMARY KEY, subscription_id TEXT NOT NULL REFERENCES subscriptions(id), amount_cents INTEGER NOT NULL, received_cents INTEGER, reference TEXT NOT NULL, instructions TEXT NOT NULL, file_type TEXT NOT NULL, content TEXT NOT NULL, submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, reviewed_at TEXT);
--> statement-breakpoint
CREATE UNIQUE INDEX one_pending_receipt ON payment_receipts(subscription_id) WHERE received_cents IS NULL;
