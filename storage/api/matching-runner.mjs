// Background Continuous Matching Sweep & Scheduler for Loka Cash Flow Exchange.
//
// Runs both:
// 1. Event-triggered incremental sweeps (on new listing, listing edit, cashflow
//    verification, or new buyer mandate), and
// 2. Scheduled background sweeps (when the buyer has closed the browser) so
//    expired listings are automatically retired, newly qualified matches are
//    persisted idempotently, and off-site notifications are dispatched with
//    auditable delivery receipts.

import { withTransaction } from '../postgres/client.mjs';
import {
  evaluateListingAgainstMandate,
  expireStaleListings,
} from './agent-matching.mjs';
import { computeListingTermsSnapshot } from './deals.mjs';
import { newId, termsDigest } from './errors.mjs';
import {
  dispatchPendingNotifications,
  enqueueMatchNotificationInTx,
  ensureInAppChannelInTx,
} from './notifications.mjs';

/**
 * Execute one full (or scoped) automated matching sweep + notification dispatch.
 */
export async function runMatchingSweep(
  pool,
  {
    triggerSource = 'scheduled',
    mandateId = null,
    listingId = null,
    now = new Date(),
    transports = {},
    fetchImpl = fetch,
    dispatchNotifications = true,
    allowLocalWebhook = process.env.LOKA_ALLOW_LOCAL_WEBHOOK === '1',
  } = {}
) {
  const runId = newId('run');
  await pool.query(
    `INSERT INTO agent_match_runs (id, trigger_source, status)
     VALUES ($1, $2, 'running')`,
    [runId, triggerSource]
  );

  try {
    // 1. Retire any listings past expires_at first so expired offers never match.
    const expiry = await expireStaleListings(pool, now);

    // 2. Load active mandates & active non-demo unexpired listings.
    const mandateParams = [];
    const mandateWhere = ["status = 'active'"];
    if (mandateId) {
      mandateParams.push(mandateId);
      mandateWhere.push(`id = $${mandateParams.length}`);
    }
    const mandatesRes = await pool.query(
      `SELECT * FROM agent_match_mandates WHERE ${mandateWhere.join(' AND ')} ORDER BY created_at ASC`,
      mandateParams
    );

    const listingParams = [];
    const listingWhere = [];
    if (listingId) {
      listingParams.push(listingId);
      listingWhere.push(`listing_id = $${listingParams.length}`);
    }
    const listingsRes = await pool.query(
      `SELECT * FROM v_active_eligible_listings ${listingWhere.length ? 'WHERE ' + listingWhere.join(' AND ') : ''} ORDER BY created_at DESC`,
      listingParams
    );

    const mandates = mandatesRes.rows;
    const listings = listingsRes.rows;

    // 3. Batch-load corroborative company verifications & operating cash flow records.
    const domains = [...new Set(listings.map((l) => l.domain).filter(Boolean))];
    const listingIds = listings.map((l) => l.listing_id);

    const companyMap = new Map();
    if (domains.length > 0) {
      const compRes = await pool.query(
        `SELECT * FROM company_verifications WHERE domain = ANY($1::text[])`,
        [domains]
      );
      for (const c of compRes.rows) companyMap.set(c.domain, c);
    }

    const cashflowMap = new Map();
    if (listingIds.length > 0) {
      const cfRes = await pool.query(
        `SELECT listing_id, month, net_cashflow_cents, source_url, verification_status
           FROM listing_cashflow_records
          WHERE listing_id = ANY($1::text[])
          ORDER BY listing_id, month ASC`,
        [listingIds]
      );
      for (const cf of cfRes.rows) {
        const arr = cashflowMap.get(cf.listing_id) || [];
        arr.push(cf);
        cashflowMap.set(cf.listing_id, arr);
      }
    }

    let qualifiedHits = 0;
    let pendingHits = 0;
    let notificationsQueued = 0;

    // 4. Evaluate each (mandate, listing) pair deterministically & persist hits idempotently.
    for (const mandate of mandates) {
      for (const listing of listings) {
        const company = listing.domain ? companyMap.get(listing.domain) || null : null;
        const cfRecords = cashflowMap.get(listing.listing_id) || [];
        const evalResult = evaluateListingAgainstMandate(listing, company, cfRecords, mandate, now);
        const listingSnapshot = computeListingTermsSnapshot(listing);
        const digest = termsDigest(listingSnapshot);

        if (evalResult.outcome === 'disqualified') {
          await pool.query(
            `UPDATE agent_match_hits
                SET match_status = 'stale', updated_at = NOW()
              WHERE mandate_id = $1 AND listing_id = $2
                AND match_status IN ('qualified', 'pending_verification')`,
            [mandate.id, listing.listing_id]
          );
          continue;
        }

        if (evalResult.outcome === 'qualified') qualifiedHits += 1;
        else pendingHits += 1;

        const queuedForPair = await withTransaction(pool, async (client) => {
          // Stale any older-terms hits on the same (mandate, listing) pair.
          await client.query(
            `UPDATE agent_match_hits
                SET match_status = 'stale', updated_at = NOW()
              WHERE mandate_id = $1 AND listing_id = $2
                AND listing_terms_digest <> $3
                AND match_status IN ('qualified', 'pending_verification')`,
            [mandate.id, listing.listing_id, digest]
          );

          const hitRes = await client.query(
            `INSERT INTO agent_match_hits (
               id, mandate_id, buyer_user_id, listing_id, seller_user_id,
               listing_terms_digest, match_status, school_preferred_matched,
               checks_json, pending_reasons, cashflow_summary_json,
               first_matched_at, last_verified_at, updated_at
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11::jsonb,NOW(),NOW(),NOW())
             ON CONFLICT (mandate_id, listing_id, listing_terms_digest) DO UPDATE SET
               match_status = CASE
                 WHEN agent_match_hits.match_status IN ('promoted', 'dismissed') THEN agent_match_hits.match_status
                 ELSE EXCLUDED.match_status
               END,
               school_preferred_matched = EXCLUDED.school_preferred_matched,
               checks_json = EXCLUDED.checks_json,
               pending_reasons = EXCLUDED.pending_reasons,
               cashflow_summary_json = EXCLUDED.cashflow_summary_json,
               last_verified_at = NOW(),
               updated_at = NOW()
             RETURNING *`,
            [
              newId('hit'),
              mandate.id,
              mandate.buyer_user_id,
              listing.listing_id,
              listing.seller_user_id,
              digest,
              evalResult.outcome,
              Boolean(evalResult.school_preferred_matched),
              JSON.stringify(evalResult.checks || {}),
              JSON.stringify(evalResult.pending_reasons || []),
              JSON.stringify(evalResult.cashflow_summary || {}),
            ]
          );

          const hit = hitRes.rows[0];
          let queued = 0;

          const shouldNotifyQualified = hit.match_status === 'qualified' && mandate.notify_on_qualified === true;
          const shouldNotifyPending = hit.match_status === 'pending_verification' && mandate.notify_on_pending === true;

          if (shouldNotifyQualified || shouldNotifyPending) {
            await ensureInAppChannelInTx(client, mandate.buyer_user_id);
            const chRes = await client.query(
              `SELECT * FROM notification_channels
                WHERE user_id = $1 AND enabled = TRUE AND verified = TRUE`,
              [mandate.buyer_user_id]
            );
            const kind = hit.match_status === 'qualified' ? 'qualified_match' : 'pending_verification_match';
            for (const channel of chRes.rows) {
              const inserted = await enqueueMatchNotificationInTx(client, {
                hit,
                mandate,
                listing,
                channel,
                notificationKind: kind,
              });
              if (inserted) queued += 1;
            }
          }

          return queued;
        });

        notificationsQueued += queuedForPair;
      }

      await pool.query(
        `UPDATE agent_match_mandates SET last_evaluated_at = NOW(), updated_at = NOW() WHERE id = $1`,
        [mandate.id]
      );
    }

    // 5. Dispatch newly queued & retry-due notifications via real channels.
    const dispatchStats = dispatchNotifications
      ? await dispatchPendingNotifications(pool, { transports, fetchImpl, now, allowLocalWebhook })
      : { processed: 0, delivered: 0, retrying: 0, failed: 0, suppressed: 0 };

    // 6. Finalize run audit record.
    const doneRes = await pool.query(
      `UPDATE agent_match_runs
          SET scanned_mandates = $1,
              scanned_listings = $2,
              expired_listings_count = $3,
              qualified_hits = $4,
              pending_hits = $5,
              notifications_queued = $6,
              notifications_delivered = $7,
              notifications_failed = $8,
              status = 'completed',
              finished_at = NOW()
        WHERE id = $9
        RETURNING *`,
      [
        mandates.length,
        listings.length,
        expiry.expired_count,
        qualifiedHits,
        pendingHits,
        notificationsQueued,
        dispatchStats.delivered,
        dispatchStats.failed,
        runId,
      ]
    );

    return {
      run: doneRes.rows[0],
      expired: expiry,
      dispatch: dispatchStats,
    };
  } catch (err) {
    await pool.query(
      `UPDATE agent_match_runs
          SET status = 'failed',
              error_message = $1,
              finished_at = NOW()
        WHERE id = $2`,
      [String(err?.message || 'Sweep failed').slice(0, 500), runId]
    );
    throw err;
  }
}

/**
 * Start a non-overlapping continuous background matching loop for standalone
 * worker / local API server execution.
 */
export function startBackgroundMatchingLoop(
  pool,
  { intervalMs = 60_000, transports = {}, fetchImpl = fetch, allowLocalWebhook = false, onSweep = null, onError = null } = {}
) {
  let stopped = false;
  let running = false;

  async function tick() {
    if (stopped || running) return;
    running = true;
    try {
      const result = await runMatchingSweep(pool, {
        triggerSource: 'scheduled',
        transports,
        fetchImpl,
        allowLocalWebhook,
      });
      if (typeof onSweep === 'function') onSweep(result);
    } catch (err) {
      if (typeof onError === 'function') onError(err);
    } finally {
      running = false;
    }
  }

  const timer = setInterval(tick, Math.max(250, Number(intervalMs) || 60_000));
  if (typeof timer.unref === 'function') timer.unref();

  return {
    triggerNow: tick,
    stop() {
      stopped = true;
      clearInterval(timer);
    },
  };
}
