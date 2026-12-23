// Idempotent PostgreSQL importer for anonymized SQLite/D1 drill bundles.
// Running repeatedly against the same isolated PostgreSQL test database produces
// ZERO duplicate rows and preserves all foreign keys, unified deal_no links,
// evidence records, reputation entries, and audit history.

import { withTransaction } from '../client.mjs';
import { runMigrations } from '../migrate.mjs';
import { newId, termsDigest } from '../../api/errors.mjs';
import { recordAuditEvent } from '../../api/audit.mjs';

async function trackMapping(client, { sourceDb, sourceTable, sourcePk, targetTable, targetPk, dealNo = null, runId }) {
  await client.query(
    `INSERT INTO migration_record_map (
       source_db, source_table, source_pk, target_table, target_pk, deal_no, first_run_id, last_run_id
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$7)
     ON CONFLICT (source_db, source_table, source_pk)
     DO UPDATE SET last_run_id = EXCLUDED.last_run_id`,
    [sourceDb, sourceTable, sourcePk, targetTable, targetPk, dealNo, runId]
  );
}

/**
 * Import an anonymized bundle idempotently into an isolated PostgreSQL pool.
 */
export async function importAnonymizedBundle(pool, bundle) {
  if (!bundle || bundle.anonymized !== true) {
    throw new Error('Refusing to import non-anonymized bundle.');
  }

  // Ensure schema migrations are applied first (idempotent)
  await runMigrations(pool);

  const runId = newId('mig');
  const inserted = {
    users: 0,
    account_claims: 0,
    sale_listings: 0,
    sale_inquiries: 0,
    financing_rounds: 0,
    round_subscriptions: 0,
    deals: 0,
    evidence_records: 0,
    payment_receipts: 0,
    reputation_entries: 0,
    share_months: 0,
    share_lines: 0,
  };

  await withTransaction(pool, async (client) => {
    await client.query(
      `INSERT INTO migration_runs (run_id, source_name, source_fingerprint, anonymized, status)
       VALUES ($1, 'sqlite_demo_and_market', $2, TRUE, 'running')`,
      [runId, bundle.source_fingerprint]
    );

    const { data } = bundle;

    // 1. Users & roles (bulk UNNEST for fast WAN/Neon performance, identical semantics)
    if (data.users.length > 0) {
      const userIds = data.users.map((u) => u.id);
      const extSubs = data.users.map((u) => u.external_subject);
      const emails = data.users.map((u) => u.email);
      const displayNames = data.users.map((u) => u.display_name);
      const revisions = data.users.map((u) => u.profile_revision);

      const uRes = await client.query(
        `INSERT INTO users (
           id, external_subject, email, email_verified_at,
           password_salt, password_hash, display_name,
           profile_json, profile_revision, status, is_redacted
         )
         SELECT x.id, x.ext_sub, x.email, NOW(), NULL, NULL, x.display_name,
                '{"redacted":true}'::jsonb, x.rev, 'active', TRUE
           FROM UNNEST($1::text[], $2::text[], $3::text[], $4::text[], $5::int[])
             AS x(id, ext_sub, email, display_name, rev)
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [userIds, extSubs, emails, displayNames, revisions]
      );
      inserted.users += uRes.rowCount;

      const roleUserIds = [];
      const roleCodes = [];
      for (const u of data.users) {
        for (const r of u.roles) {
          roleUserIds.push(u.id);
          roleCodes.push(r);
        }
      }
      if (roleUserIds.length > 0) {
        await client.query(
          `INSERT INTO user_roles (user_id, role_code)
           SELECT x.user_id, x.role_code
             FROM UNNEST($1::text[], $2::text[]) AS x(user_id, role_code)
           ON CONFLICT (user_id, role_code) DO NOTHING`,
          [roleUserIds, roleCodes]
        );
      }

      const mapSourceDbs = data.users.map((u) => (u.source_table.startsWith('demo.') ? '.demo.sqlite' : '.market.sqlite'));
      const mapSourceTables = data.users.map((u) => u.source_table);
      const mapSourcePks = data.users.map((u) => u.source_pk);
      await client.query(
        `INSERT INTO migration_record_map (
           source_db, source_table, source_pk, target_table, target_pk, deal_no, first_run_id, last_run_id
         )
         SELECT x.src_db, x.src_tbl, x.src_pk, 'users', x.target_pk, NULL, $5, $5
           FROM UNNEST($1::text[], $2::text[], $3::text[], $4::text[])
             AS x(src_db, src_tbl, src_pk, target_pk)
         ON CONFLICT (source_db, source_table, source_pk)
         DO UPDATE SET last_run_id = EXCLUDED.last_run_id`,
        [mapSourceDbs, mapSourceTables, mapSourcePks, userIds, runId]
      );
    }

    // 2. Account claims
    for (const c of data.account_claims) {
      const res = await client.query(
        `INSERT INTO account_claims (guest_id, user_id, legacy_account_key, drafts_json, claimed_at)
         VALUES ($1,$2,$3,$4::jsonb,COALESCE($5::timestamptz, NOW()))
         ON CONFLICT (guest_id) DO NOTHING
         RETURNING guest_id`,
        [c.guest_id, c.user_id, c.legacy_account_key, JSON.stringify(c.drafts_json), c.claimed_at]
      );
      if (res.rowCount > 0) inserted.account_claims++;
      await trackMapping(client, {
        sourceDb: '.market.sqlite',
        sourceTable: 'account_claims',
        sourcePk: c.source_pk,
        targetTable: 'account_claims',
        targetPk: c.guest_id,
        runId,
      });
    }

    // 3. Sale listings
    for (const s of data.sale_listings) {
      const res = await client.query(
        `INSERT INTO sale_listings (
           id, seller_user_id, legacy_owner_key, workspace_key, kind,
           name, sector, description, mrr_cents, asking_cents, margin_bps,
           currency, active, created_at, withdrawn_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'USD',$12,COALESCE($13::timestamptz, NOW()),
                   CASE WHEN $12 THEN NULL ELSE COALESCE($13::timestamptz, NOW()) END)
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [
          s.id,
          s.seller_user_id,
          s.legacy_owner_key,
          s.workspace_key,
          s.kind,
          s.name,
          s.sector,
          s.description,
          s.mrr_cents,
          s.asking_cents,
          s.margin_bps,
          s.active,
          s.created_at,
        ]
      );
      if (res.rowCount > 0) inserted.sale_listings++;
      await trackMapping(client, {
        sourceDb: '.market.sqlite',
        sourceTable: 'local_sales',
        sourcePk: s.source_pk,
        targetTable: 'sale_listings',
        targetPk: s.id,
        runId,
      });
    }

    // 4. Sale inquiries + unified direct_inquiry deals
    for (const inq of data.sale_inquiries) {
      const res = await client.query(
        `INSERT INTO sale_inquiries (id, listing_id, buyer_user_id, buyer_key, contact_email, message)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [inq.id, inq.listing_id, inq.buyer_user_id, inq.buyer_key, inq.contact_email, inq.message]
      );
      if (res.rowCount > 0) inserted.sale_inquiries++;

      const sellerUserId = inq.seller_user_id && inq.seller_user_id !== inq.buyer_user_id ? inq.seller_user_id : null;
      const dealRes = await client.query(
        `INSERT INTO deals (
           id, deal_no, deal_type, currency, sale_listing_id, inquiry_id,
           buyer_user_id, seller_user_id, terms_digest, status, buyer_confirmed_at
         ) VALUES ($1,$2,'direct_inquiry','USD',$3,$4,$5,$6,$7,'buyer_requested',NOW())
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [
          inq.deal_id,
          inq.deal_no,
          inq.listing_id,
          inq.id,
          inq.buyer_user_id,
          sellerUserId,
          termsDigest({ inquiry_id: inq.id, listing_id: inq.listing_id }),
        ]
      );
      if (dealRes.rowCount > 0) {
        inserted.deals++;
        await recordAuditEvent(client, {
          eventId: `evt_mig_inq_${inq.id}`,
          dealId: inq.deal_id,
          dealNo: inq.deal_no,
          entityType: 'deal',
          entityId: inq.deal_id,
          action: 'migrated_direct_inquiry',
          toStatus: 'buyer_requested',
          actorUserId: inq.buyer_user_id,
          actorRole: 'system',
          reason: 'Anonymized read-only SQLite migration drill.',
        });
      }

      await trackMapping(client, {
        sourceDb: '.market.sqlite',
        sourceTable: 'local_inquiries',
        sourcePk: inq.source_pk,
        targetTable: 'sale_inquiries',
        targetPk: inq.id,
        dealNo: inq.deal_no,
        runId,
      });
    }

    // 5. Financing rounds
    for (const r of data.financing_rounds) {
      const res = await client.query(
        `INSERT INTO financing_rounds (
           id, issuer_user_id, legacy_owner_key, client_key, name, sector,
           description, mrr_cents, valuation_cents, allocation_cents,
           currency, listed, share_bps
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'USD',$11,$12)
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [
          r.id,
          r.issuer_user_id,
          r.legacy_owner_key,
          r.client_key,
          r.name,
          r.sector,
          r.description,
          r.mrr_cents,
          r.valuation_cents,
          r.allocation_cents,
          r.listed,
          r.share_bps,
        ]
      );
      if (res.rowCount > 0) inserted.financing_rounds++;
      await trackMapping(client, {
        sourceDb: '.market.sqlite',
        sourceTable: 'shared_rounds',
        sourcePk: r.source_pk,
        targetTable: 'financing_rounds',
        targetPk: r.id,
        runId,
      });
    }

    // 6. Round subscriptions + unified financing_subscription deals
    for (const sub of data.round_subscriptions) {
      const res = await client.query(
        `INSERT INTO round_subscriptions (
           id, round_id, investor_user_id, legacy_investor_key,
           amount_cents, question, confirmed_cents, instructions
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [
          sub.id,
          sub.round_id,
          sub.investor_user_id,
          sub.legacy_investor_key,
          sub.amount_cents,
          sub.question,
          sub.confirmed_cents,
          sub.instructions,
        ]
      );
      if (res.rowCount > 0) inserted.round_subscriptions++;

      const sellerUserId =
        sub.issuer_user_id && sub.issuer_user_id !== sub.investor_user_id ? sub.issuer_user_id : null;
      const dealStatus = sub.confirmed_cents > 0 ? 'seller_accepted' : 'buyer_requested';
      const dealRes = await client.query(
        `INSERT INTO deals (
           id, deal_no, deal_type, currency, financing_round_id, subscription_id,
           buyer_user_id, seller_user_id, snapshot_amount_cents,
           terms_digest, status, buyer_confirmed_at, seller_confirmed_at
         ) VALUES ($1,$2,'financing_subscription','USD',$3,$4,$5,$6,$7,$8,$9,NOW(),
                   CASE WHEN $10 > 0 THEN NOW() ELSE NULL END)
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [
          sub.deal_id,
          sub.deal_no,
          sub.round_id,
          sub.id,
          sub.investor_user_id,
          sellerUserId,
          sub.amount_cents,
          termsDigest({ round_id: sub.round_id, subscription_id: sub.id, amount_cents: sub.amount_cents }),
          dealStatus,
          sub.confirmed_cents,
        ]
      );
      if (dealRes.rowCount > 0) {
        inserted.deals++;
        await recordAuditEvent(client, {
          eventId: `evt_mig_sub_${sub.id}`,
          dealId: sub.deal_id,
          dealNo: sub.deal_no,
          entityType: 'deal',
          entityId: sub.deal_id,
          action: 'migrated_financing_subscription',
          toStatus: dealStatus,
          actorUserId: sub.investor_user_id,
          actorRole: 'system',
          reason: 'Anonymized read-only SQLite migration drill.',
        });
      }

      await trackMapping(client, {
        sourceDb: '.market.sqlite',
        sourceTable: 'subscriptions',
        sourcePk: sub.source_pk,
        targetTable: 'round_subscriptions',
        targetPk: sub.id,
        dealNo: sub.deal_no,
        runId,
      });
    }

    // 7. Payment receipts -> evidence_records + payment_receipts + verified reputation
    for (const p of data.payment_receipts) {
      const evRes = await client.query(
        `INSERT INTO evidence_records (
           id, deal_id, deal_no, evidence_type, submitted_by_user_id, verified_by_user_id,
           source_ref, file_type, content_sha256, payload_json,
           amount_cents, verified_cents, verification_status, submitted_at, verified_at
         ) VALUES (
           $1,$2,$3,'payment_receipt',$4,$5,$6,$7,$8,$9::jsonb,
           $10,$11,$12,COALESCE($13::timestamptz, NOW()),
           CASE WHEN $12 = 'verified' THEN COALESCE($14::timestamptz, NOW()) ELSE NULL END
         )
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [
          p.evidence_record_id,
          p.deal_id,
          p.deal_no,
          p.investor_user_id,
          p.verified ? p.issuer_user_id : null,
          p.reference,
          p.file_type,
          p.content_sha256,
          JSON.stringify({ redacted: true, original_b64_length: p.redacted_byte_len }),
          p.amount_cents,
          p.received_cents,
          p.verified ? 'verified' : 'submitted',
          p.submitted_at,
          p.reviewed_at,
        ]
      );
      if (evRes.rowCount > 0) inserted.evidence_records++;

      const rcpRes = await client.query(
        `INSERT INTO payment_receipts (
           id, subscription_id, deal_id, deal_no, evidence_record_id,
           amount_cents, received_cents, reference, instructions, file_type,
           content_sha256, content_b64, submitted_at, reviewed_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NULL,COALESCE($12::timestamptz, NOW()),$13::timestamptz)
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [
          p.id,
          p.subscription_id,
          p.deal_id,
          p.deal_no,
          p.evidence_record_id,
          p.amount_cents,
          p.received_cents,
          p.reference,
          p.instructions,
          p.file_type,
          p.content_sha256,
          p.submitted_at,
          p.reviewed_at,
        ]
      );
      if (rcpRes.rowCount > 0) inserted.payment_receipts++;

      if (p.verified) {
        await client.query(
          `UPDATE deals SET status = 'verified', updated_at = NOW() WHERE id = $1 AND status <> 'settled'`,
          [p.deal_id]
        );
        if (p.investor_user_id) {
          const counterparty =
            p.issuer_user_id && p.issuer_user_id !== p.investor_user_id ? p.issuer_user_id : null;
          const repRes = await client.query(
            `INSERT INTO reputation_entries (
               id, subject_user_id, counterparty_user_id, deal_id, deal_no,
               evidence_record_id, evidence_sha256, event_code, dimension,
               score_delta, issued_by_user_id, rationale
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,'payment_receipt_verified','settlement_reliability',10,$8,$9)
             ON CONFLICT (subject_user_id, deal_id, evidence_record_id, event_code)
             WHERE event_code <> 'dispute_reversal'
             DO NOTHING
             RETURNING id`,
            [
              `rep_mig_${p.id}`,
              p.investor_user_id,
              counterparty,
              p.deal_id,
              p.deal_no,
              p.evidence_record_id,
              p.content_sha256,
              p.issuer_user_id,
              `Migrated verified payment receipt (${p.reference}) linked to ${p.deal_no}.`,
            ]
          );
          if (repRes.rowCount > 0) inserted.reputation_entries++;
        }
      }

      await trackMapping(client, {
        sourceDb: '.market.sqlite',
        sourceTable: 'payment_receipts',
        sourcePk: p.source_pk,
        targetTable: 'payment_receipts',
        targetPk: p.id,
        dealNo: p.deal_no,
        runId,
      });
    }

    // 8. Revenue share months & lines
    for (const m of data.share_months) {
      const res = await client.query(
        `INSERT INTO revenue_share_months (
           round_id, period, rate_bps, gross_cents, refunds_cents, pool_cents, capital_cents, state
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (round_id, period) DO NOTHING
         RETURNING round_id`,
        [m.round_id, m.period, m.rate_bps, m.gross_cents, m.refunds_cents, m.pool_cents, m.capital_cents, m.state]
      );
      if (res.rowCount > 0) inserted.share_months++;
      await trackMapping(client, {
        sourceDb: '.market.sqlite',
        sourceTable: 'share_months',
        sourcePk: m.source_pk,
        targetTable: 'revenue_share_months',
        targetPk: `${m.round_id}:${m.period}`,
        runId,
      });
    }

    for (const l of data.share_lines) {
      const res = await client.query(
        `INSERT INTO revenue_share_lines (round_id, period, subscription_id, capital_cents, due_cents)
         VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (round_id, period, subscription_id) DO NOTHING
         RETURNING subscription_id`,
        [l.round_id, l.period, l.subscription_id, l.capital_cents, l.due_cents]
      );
      if (res.rowCount > 0) inserted.share_lines++;
      await trackMapping(client, {
        sourceDb: '.market.sqlite',
        sourceTable: 'share_lines',
        sourcePk: l.source_pk,
        targetTable: 'revenue_share_lines',
        targetPk: `${l.round_id}:${l.period}:${l.subscription_id}`,
        runId,
      });
    }

    await client.query(
      `UPDATE migration_runs
          SET status = 'completed', summary_json = $1::jsonb, completed_at = NOW()
        WHERE run_id = $2`,
      [JSON.stringify({ inserted, source_counts: bundle.source_counts }), runId]
    );
  });

  return { run_id: runId, inserted };
}
