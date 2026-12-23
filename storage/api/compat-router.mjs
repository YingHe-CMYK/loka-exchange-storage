// Compatibility HTTP/Fetch router for the PostgreSQL backend.
// Preserves existing /api/rounds/{account,sales,briefs,introductions,claim-account}
// routes and exposes unified /api/v2/{users,deals,evidence,reputation,ai-usd,audit}
// endpoints with server-side RBAC, encrypted PII vault, and double-entry AI USD ledger.

import {
  getUserAiUsdStatement,
  lockDealEscrow,
  refundDealEscrow,
  sandboxMintAiUsd,
  setAiUsdMode,
  settleDealEscrow,
} from './ai-usd.mjs';
import { listAuditEvents } from './audit.mjs';
import {
  authenticateToken,
  claimGuestWorkspace,
  extractGuestCookie,
  extractSessionToken,
  hasStaffRole,
  requireAuth,
  requirePermission,
} from './auth.mjs';
import {
  createMatchMandate,
  listListingCashflow,
  listMyMatchHits,
  listMyMatchMandates,
  promoteHitToDeal,
  submitListingCashflow,
  updateMatchMandateStatus,
  upsertCompanyVerification,
  verifyListingCashflow,
} from './agent-matching.mjs';
import {
  createBuyerDemand,
  getDealDossier,
  getListingDetail,
  getListingStatusHistory,
  listMyDemandsAndMatches,
  listMyListings,
  listMySellerIntroductions,
  listPublicListings,
  publishListing,
  requestIntroduction,
  requestSellerDisclosure,
  respondIntroduction,
  shareSellerDisclosure,
  submitListingInquiry,
  verifyEvidenceRecord,
  withdrawBuyerDemand,
  withdrawListing,
} from './deals.mjs';
import { ApiError } from './errors.mjs';
import { runMatchingSweep } from './matching-runner.mjs';
import { runBuyerMatrixMatch, runSellerMatrixMatch } from './matrix-negotiation.mjs';
import {
  disableNotificationChannel,
  listMyNotificationChannels,
  listMyNotifications,
  listRecentNotificationAudit,
  markNotificationRead,
  registerNotificationChannel,
} from './notifications.mjs';
import { getUserReputation, reverseReputationEntry } from './reputation.mjs';
import {
  appendDealArtifact,
  getUserFullArchive,
  listDealArtifacts,
  readUserPiiVault,
  saveUserProfileRecord,
  upsertUserPiiVault,
} from './vault.mjs';

function jsonReply(data, status = 200, extraHeaders = {}) {
  return {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
      ...extraHeaders,
    },
    body: data,
  };
}

/**
 * Framework-agnostic request dispatcher (works in unit tests, Node HTTP server,
 * or future Worker/Hyperdrive gateway).
 *
 * @param {import('pg').Pool} pool
 */
export function createExchangeRouter(pool, options = {}) {
  const cryptoEnv = options.cryptoEnv ?? process.env;
  const allowLocalWebhook = Boolean(options.allowLocalWebhook);
  const transports = options.transports ?? {};
  const fetchImpl = options.fetchImpl ?? fetch;
  const autoMatchOnWrite = options.autoMatchOnWrite !== false;

  return async function handle({ method = 'GET', path = '/', headers = {}, body = null, query = {} }) {
    try {
      const upper = method.toUpperCase();
      if (!['GET', 'POST'].includes(upper)) {
        return jsonReply({ error: 'Method not allowed.' }, 405);
      }

      const token = extractSessionToken(headers);
      const guestId = extractGuestCookie(headers);
      const principal = token ? await authenticateToken(pool, token) : null;

      // ---------- Existing Exchange Compatibility Layer (/api/rounds/...) ----------
      if (path.startsWith('/api/rounds/')) {
        const sub = path.slice('/api/rounds/'.length);

        if (sub === 'account' && upper === 'GET') {
          const archives = principal
            ? (
                await pool.query(
                  'SELECT drafts_json, claimed_at FROM account_claims WHERE user_id = $1 ORDER BY claimed_at DESC',
                  [principal.userId]
                )
              ).rows.map((a) => ({ at: a.claimed_at, projects: a.drafts_json }))
            : [];
          return jsonReply({
            user_id: principal?.userId || null,
            email: principal?.email || null,
            roles: principal ? [...principal.roles].sort() : [],
            canClaim: Boolean(principal && guestId),
            archives,
          });
        }

        if (sub === 'claim-account' && upper === 'POST') {
          return jsonReply(
            await claimGuestWorkspace(pool, principal, {
              guestId,
              drafts: body?.projects || [],
              claimSales: body?.claim_sales === true,
            })
          );
        }

        // Sales
        if (sub === 'sales' && upper === 'GET') {
          return jsonReply(await listPublicListings(pool));
        }
        if (sub === 'sales/mine' && upper === 'GET') {
          return jsonReply(await listMyListings(pool, principal));
        }
        if (sub === 'sales/publish' && upper === 'POST') {
          const isEditing = Boolean(body && Object.hasOwn(body, 'listing_id'));
          const result = await publishListing(pool, principal, body);
          if (autoMatchOnWrite && result?.id) {
            await runMatchingSweep(pool, {
              triggerSource: isEditing ? 'listing_updated' : 'listing_published',
              listingId: result.id,
              transports,
              fetchImpl,
              allowLocalWebhook,
            });
          }
          return jsonReply(result);
        }
        const saleMatch = sub.match(/^sales\/([^/]+)(?:\/(withdraw|inquire))?$/);
        if (saleMatch) {
          const [, listingId, action] = saleMatch;
          if (!action && upper === 'GET') {
            return jsonReply(await getListingDetail(pool, principal, listingId));
          }
          if (action === 'withdraw' && upper === 'POST') {
            return jsonReply(await withdrawListing(pool, principal, listingId));
          }
          if (action === 'inquire' && upper === 'POST') {
            return jsonReply(await submitListingInquiry(pool, principal, listingId, body));
          }
          return jsonReply({ error: 'Action unavailable.' }, 403);
        }

        // Briefs (Buyer Demands)
        if (sub === 'briefs' && upper === 'POST') {
          return jsonReply(await createBuyerDemand(pool, principal, body));
        }
        if (sub === 'briefs/mine' && upper === 'GET') {
          return jsonReply(await listMyDemandsAndMatches(pool, principal));
        }
        const briefMatch = sub.match(/^briefs\/([^/]+)\/(withdraw|request)$/);
        if (briefMatch && upper === 'POST') {
          const [, demandId, action] = briefMatch;
          if (action === 'withdraw') {
            return jsonReply(await withdrawBuyerDemand(pool, principal, demandId));
          }
          return jsonReply(await requestIntroduction(pool, principal, demandId, body));
        }

        // Introductions & Disclosures
        if (sub === 'introductions/mine' && upper === 'GET') {
          return jsonReply(await listMySellerIntroductions(pool, principal));
        }
        const introMatch = sub.match(
          /^introductions\/([^/]+)\/(accept|decline|cancel|ask-records|share-records)$/
        );
        if (introMatch && upper === 'POST') {
          const [, matchId, action] = introMatch;
          if (action === 'ask-records') {
            return jsonReply(await requestSellerDisclosure(pool, principal, matchId, body));
          }
          if (action === 'share-records') {
            return jsonReply(await shareSellerDisclosure(pool, principal, matchId, body));
          }
          return jsonReply(await respondIntroduction(pool, principal, matchId, action, body));
        }

        return jsonReply({ error: 'Not found.' }, 404);
      }

      // ---------- Unified User Vault & Profile Archive (/api/v2/users/...) ----------
      const userVaultMatch = path.match(/^\/api\/v2\/users\/([^/]+)\/vault$/);
      if (userVaultMatch) {
        const targetUserId = userVaultMatch[1];
        if (upper === 'POST') {
          return jsonReply(await upsertUserPiiVault(pool, principal, targetUserId, body, { cryptoEnv }));
        }
        return jsonReply(
          await readUserPiiVault(pool, principal, targetUserId, {
            reason: query.reason || 'self_service_read',
            cryptoEnv,
          })
        );
      }

      const userProfRecMatch = path.match(/^\/api\/v2\/users\/([^/]+)\/profile-records$/);
      if (userProfRecMatch && upper === 'POST') {
        return jsonReply(await saveUserProfileRecord(pool, principal, userProfRecMatch[1], body || {}, { cryptoEnv }));
      }

      const userArchiveMatch = path.match(/^\/api\/v2\/users\/([^/]+)\/archive$/);
      if (userArchiveMatch && upper === 'GET') {
        return jsonReply(await getUserFullArchive(pool, principal, userArchiveMatch[1]));
      }

      // ---------- Unified Deals & Full Deal Artifacts (/api/v2/deals/...) ----------
      const dealArtMatch = path.match(/^\/api\/v2\/deals\/([A-Z0-9-]+)\/artifacts$/);
      if (dealArtMatch) {
        if (upper === 'POST') {
          return jsonReply(await appendDealArtifact(pool, principal, dealArtMatch[1], body || {}, { cryptoEnv }));
        }
        return jsonReply({ artifacts: await listDealArtifacts(pool, principal, dealArtMatch[1], { cryptoEnv }) });
      }

      const dealMatch = path.match(/^\/api\/v2\/deals\/([A-Z0-9-]+)$/);
      if (dealMatch && upper === 'GET') {
        return jsonReply(await getDealDossier(pool, principal, dealMatch[1]));
      }

      // ---------- Evidence & Reputation Ledger ----------
      const verifyMatch = path.match(/^\/api\/v2\/evidence\/([^/]+)\/verify$/);
      if (verifyMatch && upper === 'POST') {
        return jsonReply(await verifyEvidenceRecord(pool, principal, verifyMatch[1], body || {}));
      }

      const repUserMatch = path.match(/^\/api\/v2\/reputation\/([^/]+)$/);
      if (repUserMatch && upper === 'GET') {
        requireAuth(principal, 'Sign in to view reputation records.');
        return jsonReply(await getUserReputation(pool, repUserMatch[1]));
      }

      const repRevMatch = path.match(/^\/api\/v2\/reputation\/([^/]+)\/reverse$/);
      if (repRevMatch && upper === 'POST') {
        return jsonReply(
          await reverseReputationEntry(pool, principal, {
            entryId: repRevMatch[1],
            reason: body?.reason || '',
          })
        );
      }

      // ---------- AI USD Double-Entry Ledger (/api/v2/ai-usd/...) ----------
      const aiAcctMatch = path.match(/^\/api\/v2\/ai-usd\/accounts\/([^/]+)$/);
      if (aiAcctMatch && upper === 'GET') {
        return jsonReply(await getUserAiUsdStatement(pool, principal, aiAcctMatch[1]));
      }
      if (path === '/api/v2/ai-usd/mint' && upper === 'POST') {
        return jsonReply(await sandboxMintAiUsd(pool, principal, body || {}));
      }
      if (path === '/api/v2/ai-usd/escrow/lock' && upper === 'POST') {
        return jsonReply(await lockDealEscrow(pool, principal, body || {}));
      }
      if (path === '/api/v2/ai-usd/escrow/settle' && upper === 'POST') {
        return jsonReply(await settleDealEscrow(pool, principal, body || {}));
      }
      if (path === '/api/v2/ai-usd/escrow/refund' && upper === 'POST') {
        return jsonReply(await refundDealEscrow(pool, principal, body || {}));
      }
      if (path === '/api/v2/ai-usd/mode' && upper === 'POST') {
        return jsonReply(await setAiUsdMode(pool, principal, body?.mode));
      }

      // ---------- Listing Status History & Verifiable Operating Cash Flow ----------
      const listingHistMatch = path.match(/^\/api\/v2\/listings\/([^/]+)\/history$/);
      if (listingHistMatch && upper === 'GET') {
        return jsonReply(await getListingStatusHistory(pool, principal, listingHistMatch[1]));
      }

      const listingCfMatch = path.match(/^\/api\/v2\/listings\/([^/]+)\/cashflow$/);
      if (listingCfMatch) {
        if (upper === 'GET') {
          return jsonReply(await listListingCashflow(pool, principal, listingCfMatch[1]));
        }
        return jsonReply(await submitListingCashflow(pool, principal, listingCfMatch[1], body || {}));
      }

      const verifyCfMatch = path.match(/^\/api\/v2\/cashflow\/([^/]+)\/verify$/);
      if (verifyCfMatch && upper === 'POST') {
        const res = await verifyListingCashflow(pool, principal, verifyCfMatch[1], body || {});
        if (autoMatchOnWrite && res?.record?.listing_id) {
          await runMatchingSweep(pool, {
            triggerSource: 'cashflow_verified',
            listingId: res.record.listing_id,
            transports,
            fetchImpl,
            allowLocalWebhook,
          });
        }
        return jsonReply(res);
      }

      if (path === '/api/v2/companies/verify' && upper === 'POST') {
        const res = await upsertCompanyVerification(pool, principal, body || {});
        if (autoMatchOnWrite && Array.isArray(res.affected_listing_ids)) {
          for (const lid of res.affected_listing_ids) {
            await runMatchingSweep(pool, {
              triggerSource: 'listing_updated',
              listingId: lid,
              transports,
              fetchImpl,
              allowLocalWebhook,
            });
          }
        }
        return jsonReply(res);
      }

      // ---------- Agent Auto-Matching Mandates, Hits & Sweep ----------
      if (path === '/api/v2/matching/mandates') {
        if (upper === 'GET') {
          return jsonReply(await listMyMatchMandates(pool, principal));
        }
        const created = await createMatchMandate(pool, principal, body || {});
        if (autoMatchOnWrite && created?.mandate?.id) {
          const sweep = await runMatchingSweep(pool, {
            triggerSource: 'mandate_created',
            mandateId: created.mandate.id,
            transports,
            fetchImpl,
            allowLocalWebhook,
          });
          return jsonReply({ ...created, initial_sweep: sweep.run });
        }
        return jsonReply(created);
      }

      const mandateStatusMatch = path.match(/^\/api\/v2\/matching\/mandates\/([^/]+)\/status$/);
      if (mandateStatusMatch && upper === 'POST') {
        return jsonReply(
          await updateMatchMandateStatus(pool, principal, mandateStatusMatch[1], body?.status)
        );
      }

      if (path === '/api/v2/matching/hits' && upper === 'GET') {
        return jsonReply(
          await listMyMatchHits(pool, principal, {
            mandateId: query.mandate_id || null,
            status: query.status || null,
          })
        );
      }

      const promoteHitMatch = path.match(/^\/api\/v2\/matching\/hits\/([^/]+)\/promote$/);
      if (promoteHitMatch && upper === 'POST') {
        return jsonReply(await promoteHitToDeal(pool, principal, promoteHitMatch[1], body || {}));
      }

      if (path === '/api/v2/matching/matrix-negotiate' && upper === 'POST') {
        const res = await runBuyerMatrixMatch(pool, principal, {
          mandateId: body?.mandate_id,
          includeSandbox: body?.include_sandbox === true,
          autoNegotiate: body?.auto_negotiate !== false,
          listingId: body?.listing_id || null,
          zh: body?.zh !== false,
        });
        return jsonReply(res);
      }

      if (path === '/api/v2/matching/seller-negotiate' && upper === 'POST') {
        const res = await runSellerMatrixMatch(pool, principal, {
          listingId: body?.listing_id,
          includeSandbox: body?.include_sandbox === true,
          autoNegotiate: body?.auto_negotiate !== false,
          zh: body?.zh !== false,
        });
        return jsonReply(res);
      }

      if (path === '/api/v2/matching/sweep' && upper === 'POST') {
        requirePermission(principal, 'matching:run_staff', 'Only staff may trigger a global matching sweep.');
        const triggerSource = body?.trigger_source || 'manual';
        const allowedSources = ['scheduled', 'listing_published', 'listing_updated', 'cashflow_verified', 'mandate_created', 'manual'];
        if (!allowedSources.includes(triggerSource)) {
          throw new ApiError(400, `trigger_source must be one of: ${allowedSources.join(', ')}.`, 'INVALID_TRIGGER_SOURCE');
        }
        const sweep = await runMatchingSweep(pool, {
          triggerSource,
          mandateId: body?.mandate_id || null,
          listingId: body?.listing_id || null,
          transports,
          fetchImpl,
          allowLocalWebhook,
        });
        return jsonReply(sweep);
      }

      if (path === '/api/v2/matching/runs' && upper === 'GET') {
        requirePermission(principal, 'audit:read_staff', 'Staff permission required.');
        const safeLimit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
        const { rows } = await pool.query(
          `SELECT * FROM agent_match_runs ORDER BY started_at DESC LIMIT $1`,
          [safeLimit]
        );
        return jsonReply({ runs: rows });
      }

      // ---------- Off-site & In-app Notification Channels & Auditable Delivery ----------
      if (path === '/api/v2/notifications/channels') {
        if (upper === 'GET') {
          return jsonReply(await listMyNotificationChannels(pool, principal));
        }
        return jsonReply(
          await registerNotificationChannel(pool, principal, body || {}, { allowLocalWebhook })
        );
      }

      const disableChMatch = path.match(/^\/api\/v2\/notifications\/channels\/([^/]+)\/disable$/);
      if (disableChMatch && upper === 'POST') {
        return jsonReply(await disableNotificationChannel(pool, principal, disableChMatch[1]));
      }

      if (path === '/api/v2/notifications/audit' && upper === 'GET') {
        return jsonReply(await listRecentNotificationAudit(pool, principal, { limit: query.limit }));
      }

      if (path === '/api/v2/notifications' && upper === 'GET') {
        return jsonReply(
          await listMyNotifications(pool, principal, {
            status: query.status || null,
            mandateId: query.mandate_id || null,
            limit: query.limit,
          })
        );
      }

      const readNotifMatch = path.match(/^\/api\/v2\/notifications\/([^/]+)\/read$/);
      if (readNotifMatch && upper === 'POST') {
        return jsonReply(await markNotificationRead(pool, principal, readNotifMatch[1]));
      }

      // ---------- Staff Audit ----------
      if (path === '/api/v2/audit' && upper === 'GET') {
        requirePermission(principal, 'audit:read_staff', 'Staff audit permission required.');
        if (!hasStaffRole(principal)) throw new ApiError(403, 'Forbidden.');
        const events = await listAuditEvents(pool, {
          dealNo: query.deal_no || null,
          entityType: query.entity_type || null,
          entityId: query.entity_id || null,
          limit: query.limit,
        });
        return jsonReply({ events });
      }

      return jsonReply({ error: 'Not found.' }, 404);
    } catch (err) {
      if (err instanceof ApiError) {
        return jsonReply({ error: err.message, code: err.code }, err.status);
      }
      if (err?.code === '23505' || err?.code === '23514' || err?.code === 'P0001') {
        return jsonReply({ error: 'Terms, consent, or state constraint rejected this write.' }, 409);
      }
      return jsonReply({ error: 'Storage service unavailable.' }, 503);
    }
  };
}
