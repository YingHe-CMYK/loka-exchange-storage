// Cloudflare Worker + Hyperdrive entry point for Loka Cash Flow Exchange
// PostgreSQL storage backend (isolated Staging / future authorized Production).
// Requires Wrangler compatibility_flags: ["nodejs_compat"] and env.HYPERDRIVE.

import { timingSafeEqual } from 'node:crypto';
import pg from 'pg';
import {
  createSession,
  ensureUser,
  extractSessionToken,
  registerStaffOperator,
  revokeSession,
} from '../api/auth.mjs';
import { createExchangeRouter } from '../api/compat-router.mjs';
import { runMatchingSweep } from '../api/matching-runner.mjs';

const { Pool } = pg;

// Parse BIGINT as JS Number when within safe integer range.
pg.types.setTypeParser(20, (val) => {
  const n = Number(val);
  return Number.isSafeInteger(n) ? n : val;
});

const SECURITY_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
};

const STAGING_PERSONAS = {
  seller: {
    email: 'staging-seller@staging.loka.test',
    displayName: 'Staging Seller (Acme Cashflow)',
    roles: ['buyer', 'seller', 'investor', 'issuer'],
  },
  buyer: {
    email: 'staging-buyer@staging.loka.test',
    displayName: 'Staging Buyer (Redwood LP)',
    roles: ['buyer', 'seller', 'investor', 'issuer'],
  },
  research: {
    email: 'staging-research@staging.loka.test',
    displayName: 'Staging Research Operator',
    roles: ['research'],
    operatorId: 'op_staging_research',
    staffRole: 'research',
  },
  finance: {
    email: 'staging-finance@staging.loka.test',
    displayName: 'Staging Finance Operator',
    roles: ['finance'],
    operatorId: 'op_staging_finance',
    staffRole: 'finance',
  },
  admin: {
    email: 'staging-admin@staging.loka.test',
    displayName: 'Staging Governance Admin',
    roles: ['admin', 'research', 'finance'],
    operatorId: 'op_staging_admin',
    staffRole: 'research',
  },
};

function makeResponse(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...SECURITY_HEADERS,
      ...extra,
    },
  });
}

function resolveConnectionString(env) {
  if (env?.HYPERDRIVE?.connectionString) return env.HYPERDRIVE.connectionString;
  if (env?.LOCAL_PG_URL) return env.LOCAL_PG_URL;
  return null;
}

function verifyStagingKey(request, env) {
  if (env?.LOKA_ENV !== 'staging') return false;
  const expected = typeof env?.LOKA_STAGING_LOGIN_KEY === 'string' ? env.LOKA_STAGING_LOGIN_KEY.trim() : '';
  const provided = (request.headers.get('x-loka-staging-key') || '').trim();
  if (!expected || expected.length < 32 || provided.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(provided, 'utf8'), Buffer.from(expected, 'utf8'));
  } catch {
    return false;
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const connStr = resolveConnectionString(env);
    if (!connStr) {
      return makeResponse({ error: 'Database binding is not configured.' }, 503);
    }

    // In Cloudflare Workers, create a short-lived Pool per request backed by
    // Hyperdrive's managed connection pool and close it cleanly via waitUntil.
    const pool = new Pool({
      connectionString: connStr,
      max: 5,
      connectionTimeoutMillis: 15_000,
      idleTimeoutMillis: 5_000,
    });

    try {
      if (url.pathname === '/health' && request.method === 'GET') {
        const res = await pool.query(
          `SELECT current_database() AS db,
                  (SELECT value FROM system_feature_flags WHERE key = 'ai_usd_mode') AS ai_usd_mode`
        );
        return makeResponse({
          ok: true,
          env: env.LOKA_ENV || 'unknown',
          database: res.rows[0]?.db || null,
          ai_usd_mode: res.rows[0]?.ai_usd_mode || 'disabled',
        });
      }

      let body = null;
      if (request.method === 'POST') {
        const contentLen = Number(request.headers.get('content-length') || 0);
        if (contentLen > 512_000) {
          return makeResponse({ error: 'Payload too large.' }, 413);
        }
        const raw = await request.text();
        if (raw.length > 512_000) {
          return makeResponse({ error: 'Payload too large.' }, 413);
        }
        if (raw.trim().length > 0) {
          try {
            body = JSON.parse(raw);
          } catch {
            return makeResponse({ error: 'Invalid JSON.' }, 400);
          }
        }
      }

      // ---------- Staging-Only Test Console Endpoints (hard-disabled outside staging) ----------
      if (url.pathname.startsWith('/api/staging/')) {
        if (env?.LOKA_ENV !== 'staging') {
          return makeResponse({ error: 'Not found.' }, 404);
        }
        if (!verifyStagingKey(request, env)) {
          return makeResponse({ error: 'Staging access key required.' }, 403);
        }

        if (url.pathname === '/api/staging/session' && request.method === 'POST') {
          const personaKey = String(body?.persona || '').trim().toLowerCase();
          const cfg = STAGING_PERSONAS[personaKey];
          if (!cfg) {
            return makeResponse(
              { error: 'Unknown staging persona. Use seller, buyer, research, finance, or admin.' },
              400
            );
          }
          const user = await ensureUser(pool, {
            email: cfg.email,
            displayName: cfg.displayName,
            roles: cfg.roles,
          });
          if (cfg.operatorId && cfg.staffRole) {
            await registerStaffOperator(pool, {
              operatorId: cfg.operatorId,
              userId: user.id,
              roleCode: cfg.staffRole,
            });
          }
          const sess = await createSession(pool, {
            userId: user.id,
            authMethod: 'local_password',
            ttlSeconds: 14400,
          });
          return makeResponse({
            ok: true,
            persona: personaKey,
            token: sess.token,
            expires_at: sess.expiresAt,
            user: {
              id: user.id,
              email: user.email,
              display_name: user.display_name,
              roles: cfg.roles,
            },
          });
        }

        if (url.pathname === '/api/staging/signout' && request.method === 'POST') {
          const tok = extractSessionToken(request.headers);
          if (tok) await revokeSession(pool, tok);
          return makeResponse({ ok: true });
        }

        if (url.pathname === '/api/staging/overview' && request.method === 'GET') {
          const [counts, deals, zeroSum] = await Promise.all([
            pool.query(`
              SELECT
                (SELECT COUNT(*)::int FROM users) AS users_count,
                (SELECT COUNT(*)::int FROM user_pii_vault) AS pii_vault_count,
                (SELECT COUNT(*)::int FROM sale_listings WHERE active = TRUE) AS active_listings_count,
                (SELECT COUNT(*)::int FROM buyer_demands WHERE active = TRUE) AS active_demands_count,
                (SELECT COUNT(*)::int FROM deals) AS deals_count,
                (SELECT COUNT(*)::int FROM evidence_records) AS evidence_count,
                (SELECT COUNT(*)::int FROM reputation_entries) AS reputation_entries_count,
                (SELECT COUNT(*)::int FROM audit_events) AS audit_events_count,
                (SELECT value FROM system_feature_flags WHERE key = 'ai_usd_mode') AS ai_usd_mode
            `),
            pool.query(`
              SELECT deal_no, deal_type, status, currency, created_at
                FROM deals
               ORDER BY created_at DESC
               LIMIT 15
            `),
            pool.query(`
              SELECT COUNT(*)::int AS journal_count,
                     COALESCE(SUM(amount_micro), 0)::bigint AS global_ledger_sum_micro
                FROM ai_usd_ledger_lines
            `),
          ]);
          return makeResponse({
            ok: true,
            metrics: counts.rows[0],
            ledger_integrity: {
              ledger_lines: zeroSum.rows[0].journal_count,
              global_sum_micro: Number(zeroSum.rows[0].global_ledger_sum_micro),
              balanced: Number(zeroSum.rows[0].global_ledger_sum_micro) === 0,
            },
            recent_deals: deals.rows,
          });
        }

        return makeResponse({ error: 'Not found.' }, 404);
      }

      const router = createExchangeRouter(pool, { cryptoEnv: env });
      const reply = await router({
        method: request.method,
        path: url.pathname,
        headers: request.headers,
        body,
        query: Object.fromEntries(url.searchParams),
      });

      return makeResponse(reply.body, reply.status, reply.headers);
    } finally {
      const cleanup = pool.end().catch(() => {});
      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(cleanup);
      } else {
        await cleanup;
      }
    }
  },

  async scheduled(_event, env, ctx) {
    const connStr = resolveConnectionString(env);
    if (!connStr) return;
    const pool = new Pool({
      connectionString: connStr,
      max: 2,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 5_000,
    });
    const job = (async () => {
      try {
        await runMatchingSweep(pool, {
          triggerSource: 'scheduled',
          allowLocalWebhook: env?.LOKA_ALLOW_LOCAL_WEBHOOK === '1',
        });
      } finally {
        await pool.end().catch(() => {});
      }
    })();
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(job);
    } else {
      await job;
    }
  },
};
