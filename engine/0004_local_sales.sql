CREATE TABLE local_sales (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, workspace_key TEXT NOT NULL,
 name TEXT NOT NULL, sector TEXT NOT NULL, description TEXT NOT NULL,
 mrr REAL NOT NULL, asking REAL NOT NULL, margin REAL NOT NULL, active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(owner,workspace_key)
);
CREATE TABLE local_inquiries (
 id TEXT PRIMARY KEY, listing TEXT NOT NULL REFERENCES local_sales(id),
 email TEXT NOT NULL, message TEXT NOT NULL
);
