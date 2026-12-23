#!/usr/bin/env node
// Strictly read-only inspector for local .demo.sqlite and .market.sqlite.
// Reports schema objects, row counts, non-PII numeric/enum ranges, and PII
// column classifications. NEVER prints emails, names, tokens, hashes, or free text.

import { DatabaseSync } from 'node:sqlite';
import { existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = resolve(HERE, '../../..');

const PII_COLUMNS = new Set([
  'email', 'seller_email', 'sender', 'recipient', 'mailbox', 'owner', 'investor',
  'salt', 'pw', 'digest', 'token', 'profile', 'body', 'subject', 'message',
  'question', 'answer', 'text', 'description', 'instructions', 'content',
  'reference', 'name', 'actor', 'snapshot', 'drafts', 'inbox_body', 'ref_headers',
]);

function openReadOnly(dbPath) {
  if (!existsSync(dbPath)) {
    throw new Error(`SQLite file not found: ${dbPath}`);
  }
  return new DatabaseSync(dbPath, { readOnly: true });
}

function inspectDatabase(dbPath, label) {
  const db = openReadOnly(dbPath);
  try {
    const stat = statSync(dbPath);
    const objects = db
      .prepare(
        `SELECT type, name FROM sqlite_master
          WHERE name NOT LIKE 'sqlite_%'
          ORDER BY type, name`
      )
      .all();

    const tables = {};
    for (const obj of objects) {
      if (obj.type !== 'table') continue;
      const countRow = db.prepare(`SELECT COUNT(*) AS cnt FROM "${obj.name}"`).get();
      const cols = db.prepare(`PRAGMA table_info("${obj.name}")`).all();
      const fks = db.prepare(`PRAGMA foreign_key_list("${obj.name}")`).all();
      tables[obj.name] = {
        row_count: Number(countRow.cnt),
        columns: cols.map((c) => ({
          name: c.name,
          type: c.type,
          notnull: Boolean(c.notnull),
          pk: Boolean(c.pk),
          pii_redaction_required: PII_COLUMNS.has(c.name.toLowerCase()),
        })),
        foreign_keys: fks.map((fk) => ({
          from: fk.from,
          table: fk.table,
          to: fk.to,
        })),
      };
    }

    const aggregates = {};
    if (tables.shared_rounds) {
      aggregates.shared_rounds = db
        .prepare(
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN listed = 1 THEN 1 ELSE 0 END) AS listed_count,
                  SUM(CASE WHEN share_bps > 0 THEN 1 ELSE 0 END) AS revshare_count,
                  MIN(mrr) AS min_mrr, MAX(mrr) AS max_mrr,
                  MIN(valuation) AS min_valuation, MAX(valuation) AS max_valuation,
                  MIN(allocation) AS min_allocation, MAX(allocation) AS max_allocation
             FROM shared_rounds`
        )
        .get();
    }
    if (tables.subscriptions) {
      aggregates.subscriptions = db
        .prepare(
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN confirmed > 0 THEN 1 ELSE 0 END) AS confirmed_count,
                  MIN(amount) AS min_amount, MAX(amount) AS max_amount
             FROM subscriptions`
        )
        .get();
    }
    if (tables.payment_receipts) {
      aggregates.payment_receipts = db
        .prepare(
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN reviewed_at IS NOT NULL THEN 1 ELSE 0 END) AS reviewed_count,
                  MIN(amount_cents) AS min_amount_cents, MAX(amount_cents) AS max_amount_cents
             FROM payment_receipts`
        )
        .get();
    }
    if (tables.local_sales) {
      aggregates.local_sales = db
        .prepare(
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS active_count,
                  MIN(asking) AS min_asking, MAX(asking) AS max_asking,
                  MIN(mrr) AS min_mrr, MAX(mrr) AS max_mrr
             FROM local_sales`
        )
        .get();
    }
    if (tables.share_months) {
      aggregates.share_months = db
        .prepare('SELECT state, COUNT(*) AS cnt FROM share_months GROUP BY state ORDER BY state')
        .all();
    }
    if (tables.local_schema) {
      aggregates.applied_sqlite_migrations = db
        .prepare('SELECT file FROM local_schema ORDER BY file')
        .all()
        .map((r) => r.file);
    }
    if (tables.users) {
      aggregates.users = db
        .prepare(
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN revision > 0 THEN 1 ELSE 0 END) AS with_profile_updates
             FROM users`
        )
        .get();
    }
    if (tables.sessions) {
      aggregates.sessions = db
        .prepare(
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN expires > strftime('%s','now') THEN 1 ELSE 0 END) AS active_count
             FROM sessions`
        )
        .get();
    }
    if (tables.outreach) {
      aggregates.outreach_by_state = db
        .prepare('SELECT state, COUNT(*) AS cnt FROM outreach GROUP BY state ORDER BY state')
        .all();
    }

    return {
      source: label,
      bytes: stat.size,
      read_only: true,
      table_count: Object.keys(tables).length,
      tables,
      non_pii_aggregates: aggregates,
    };
  } finally {
    db.close();
  }
}

export function inspectLocalSqliteSources({
  demoDbPath = join(PROJECT_ROOT, '.demo.sqlite'),
  marketDbPath = join(PROJECT_ROOT, '.market.sqlite'),
} = {}) {
  return {
    inspected_at: new Date().toISOString(),
    pii_printed: false,
    sources: {
      demo: inspectDatabase(demoDbPath, '.demo.sqlite'),
      market: inspectDatabase(marketDbPath, '.market.sqlite'),
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const report = inspectLocalSqliteSources();
  console.log(JSON.stringify(report, null, 2));
}
