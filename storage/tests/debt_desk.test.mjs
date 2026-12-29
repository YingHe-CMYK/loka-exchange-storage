import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCreditUnderwriting,
  DEBT_DESK_MODE_DEMO,
  evaluateEscrowLockGate,
  generateOutreachPreview,
  getDebtDeskBootstrap,
  rankReverseBids,
  SEED_ROSTER,
  validateAndScoreBid,
} from '../api/debt-desk.mjs';
import { createExchangeRouter } from '../api/compat-router.mjs';
import { checkPublicTerms } from '../../deploy/pages/release-check.mjs';

test('Debt Desk bootstrap returns DEMO_SEED_MODE, 4 Tier S targets, 4 community nodes, and passes public terms guard', async () => {
  const payload = await getDebtDeskBootstrap(null);
  assert.equal(payload.ok, true);
  assert.equal(payload.mode, DEBT_DESK_MODE_DEMO);
  assert.equal(payload.demo_seed_mode, true);
  assert.equal(payload.escrow_policy.fake_settled_receipts_allowed, false);
  assert.equal(payload.roster.length, 4);
  assert.deepEqual(
    payload.roster.map((r) => r.asset_id),
    ['moltsets', 'gojiberry', 'pingo', 'helios-gpu']
  );
  assert.equal(payload.community_nodes.length, 4);
  assert.equal(payload.phase2_locked_modules[0].status, 'LOCKED');

  // Verify response JSON contains zero private partner terms
  checkPublicTerms(JSON.stringify(payload), '/api/v2/debt-desk/bootstrap');
});

test('Deterministic credit underwriting keeps backtest error <14% and valid facility bands across all regimes', () => {
  for (const asset of SEED_ROSTER) {
    const uw = computeCreditUnderwriting(asset);
    assert.ok(uw.simulation.historical_backtest_error_pct < 14, 'Backtest error must be <14%');
    assert.equal(uw.simulation.simulation_groups, 10000);
    assert.equal(uw.simulation.agent_votes.length, 5);
    assert.ok(['A', 'B', 'C'].includes(uw.recommendation.risk_grade));
    assert.ok(uw.recommendation.max_credit_line_usd > 0);
    assert.equal(uw.recommendation.seller_fee_pct, 0);
    assert.equal(uw.recommendation.equity_dilution_pct, 0);
    if (asset.regime !== 'GPU_LONG_TERM_LEASE') {
      assert.ok(uw.recommendation.mrr_multiple >= 4.0 && uw.recommendation.mrr_multiple <= 6.0);
    } else {
      assert.equal(uw.recommendation.max_credit_line_usd, 10000000);
    }
  }
});

test('Outreach preview generates anonymized DFY Debt Card and 3-sentence EN/ZH drafts', () => {
  const preview = generateOutreachPreview(SEED_ROSTER[0], 'gmail', 'Hannah');
  assert.equal(preview.operator, 'Hannah');
  assert.equal(preview.anonymized_card.equity_dilution_pct, 0);
  assert.equal(preview.anonymized_card.seller_fee_pct, 0);
  assert.match(preview.draft_en, /0% equity dilution/i);
  assert.match(preview.draft_zh, /0% 费用/);
  checkPublicTerms(JSON.stringify(preview), '/api/v2/debt-desk/outreach/draft');
});

test('Reverse rate bid ranking prioritizes lowest APR and compliance gate enforces NCNDA + >=50% external buyer ratio', async () => {
  const router = createExchangeRouter({ query: async () => ({ rows: [] }) });

  // 1. Submit a lower APR bid
  const bidRes = await router({
    method: 'POST',
    path: '/api/v2/debt-desk/bids',
    body: {
      asset_id: 'moltsets',
      node_code: 'SG_NODE',
      bidder_name: 'Meridian SG Live',
      amount_usdc: 600000,
      proposed_apr_pct: 16.2,
      return_cap_multiple: 1.18,
      monthly_sweep_pct: 18,
      tenor_months: 12,
      settlement_hours: 12,
      is_external_buyer: true,
      ncnda_signed: true,
    },
  });
  assert.equal(bidRes.status, 201);
  assert.equal(bidRes.body.fee_allocation_preview.post_deal_fee_pool_usdc, 7200); // 600k * 3% * 40%
  checkPublicTerms(JSON.stringify(bidRes.body), '/api/v2/debt-desk/bids');

  const ranked = rankReverseBids([
    { proposed_apr_pct: 18.4, return_cap_multiple: 1.21, settlement_hours: 24 },
    bidRes.body.bid,
  ]);
  assert.equal(ranked[0].proposed_apr_pct, 16.2);

  // 2. Accept valid bid -> passes gate, NEVER issues settled receipt
  const passRes = await router({
    method: 'POST',
    path: '/api/v2/debt-desk/bids/accept',
    body: {
      asset_id: 'moltsets',
      node_code: 'SG_NODE',
      amount_usdc: 600000,
      ncnda_signed: true,
      external_buyer_ratio: 0.72,
    },
  });
  assert.equal(passRes.status, 200);
  assert.equal(passRes.body.gate_passed, true);
  assert.equal(passRes.body.reservation.deal_state, 'CLOSING_ESCROW_RESERVED');
  assert.equal(passRes.body.reservation.receipt_issued, false);
  assert.equal(passRes.body.reservation.post_deal_fee_pool_usdc, 7200);
  checkPublicTerms(JSON.stringify(passRes.body), '/api/v2/debt-desk/bids/accept');

  // 3. Reject bid when external buyer ratio < 50% or NCNDA unsigned
  const failRes = await router({
    method: 'POST',
    path: '/api/v2/debt-desk/bids/accept',
    body: {
      asset_id: 'moltsets',
      node_code: 'SG_NODE',
      amount_usdc: 600000,
      ncnda_signed: false,
      external_buyer_ratio: 0.35,
    },
  });
  assert.equal(failRes.status, 422);
  assert.equal(failRes.body.gate_passed, false);
  assert.deepEqual(failRes.body.failed_checks, ['NCNDA_UNSIGNED', 'EXTERNAL_BUYER_RATIO_BELOW_50PCT']);
  assert.equal(failRes.body.reservation, null);
});
