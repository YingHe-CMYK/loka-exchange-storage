import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCreditUnderwriting,
  evaluateEscrowLockGate,
  generateOutreachPreview,
  getDebtDeskBootstrap,
  rankReverseBids,
  SEED_BIDS_BY_ASSET,
  SEED_ROSTER,
  validateAndScoreBid,
} from '../api/debt-desk.mjs';

test('getDebtDeskBootstrap returns DEMO_SEED_MODE, 4 Tier S targets, and 4 community nodes', async () => {
  const payload = await getDebtDeskBootstrap(null);
  assert.equal(payload.ok, true);
  assert.equal(payload.mode, 'DEMO_SEED_MODE');
  assert.equal(payload.roster.length, 4);
  assert.equal(payload.community_nodes.length, 4);
  assert.equal(payload.escrow_policy.fake_settled_receipts_allowed, false);
});

test('computeCreditUnderwriting keeps historical backtest error <14% across all regimes', () => {
  for (const asset of SEED_ROSTER) {
    const uw = computeCreditUnderwriting(asset);
    assert.ok(uw.simulation.historical_backtest_error_pct < 14);
    assert.ok(['A', 'B', 'C'].includes(uw.recommendation.risk_grade));
    assert.ok(uw.recommendation.max_credit_line_usd > 0);
  }
});

test('generateOutreachPreview produces anonymized DFY debt card and bilingual drafts', () => {
  const preview = generateOutreachPreview({ asset_id: 'moltsets' });
  assert.equal(preview.anonymized_card.equity_dilution_pct, 0);
  assert.equal(preview.anonymized_card.seller_fee_pct, 0);
  assert.equal(preview.human_approval_required, true);
  assert.ok(preview.draft_en.length > 40);
  assert.ok(preview.draft_zh.length > 20);
});

test('reverse rate bid ranking prioritizes lowest APR and compliance gate enforces NCNDA + >=50% external buyer', () => {
  const scored = validateAndScoreBid({
    asset_id: 'moltsets',
    amount_usdc: 500000,
    proposed_apr_pct: 16.5,
    monthly_sweep_pct: 18,
    tenor_months: 12,
  });
  const ranked = rankReverseBids([...SEED_BIDS_BY_ASSET.moltsets, scored.bid]);
  assert.equal(ranked[0].bid_id, scored.bid.bid_id);

  const blocked = evaluateEscrowLockGate({ amount_usdc: 500000, ncnda_signed: false, external_buyer_ratio: 0.4 });
  assert.equal(blocked.ok, false);
  assert.ok(blocked.failed_checks.includes('NCNDA_UNSIGNED'));
  assert.ok(blocked.failed_checks.includes('EXTERNAL_BUYER_RATIO_BELOW_50PCT'));

  const passed = evaluateEscrowLockGate({ amount_usdc: 500000, ncnda_signed: true, external_buyer_ratio: 0.72 });
  assert.equal(passed.ok, true);
  assert.equal(passed.reservation.receipt_issued, false);
});
