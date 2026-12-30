// Loka V12 Comprehensive Quantitative, Accounting, NLP & Compliance Unit Test Suite (Zero External Deps)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  AGENT_VAULTS,
  LOCAL_NODES,
  PREIPO_POOLS,
  SEED_FALLBACK_ASSETS,
  buildOrdersCsv,
  buildPreipoOrderbook,
  buyPer1000ToYieldPct,
  computeIssuerListingPlan,
  computeNodeTierAuto,
  computeNodeYieldBreakdown,
  computePoolPricing,
  computePortfolioSummary,
  computeVaultSnapshot,
  computeWaterfallScenarios,
  computeYieldBenchmark,
  csvEscape,
  diagnosePortfolioStress,
  migrateState,
  normalizeDiscoveryProject,
  parseVaultReturnLabel,
  solveTwinTriggerStress,
  yieldPctToBuyPer1000,
} from '../match-v12/data.js';
import { buildMcpRpcPayload, getMcpClientSnippet, parseTwinLimitIntent } from '../match-v12/copilot.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');

test('1. AMM Pricing Engine handles exact P=q^t, Sell 0.90 cap, AI_RISK_PAUSE, and stressRatio=0 clamp', () => {
  const co = { mrr: 200000, unpaidMonthsBase: 10, q: 0.99 };
  const p100 = computePoolPricing(co, 1.0);
  assert.equal(p100.t, 10);
  assert.equal(p100.buyPer1000, 904);
  assert.equal(p100.sellInstant85 + p100.sellHold15, p100.sellPer1000);
  assert.equal(p100.riskState, 'NORMAL');

  const p70 = computePoolPricing(co, 0.7);
  assert.equal(p70.riskState, 'WATCH');

  const p50 = computePoolPricing(co, 0.5);
  assert.equal(p50.t, 20);
  assert.equal(p50.riskState, 'AI_RISK_PAUSE');

  // Regression: stressRatio = 0 must clamp to 0.5, NOT fallback to 1.0!
  const pZero = computePoolPricing(co, 0);
  assert.equal(pZero.ratio, 0.5);
  assert.equal(pZero.riskState, 'AI_RISK_PAUSE');
});

test('2. Twin Limit closed-form inverse solver & Dual-slot NL parser ("Pingo 跌到 $880 自动买 $3,000")', () => {
  const projects = SEED_FALLBACK_ASSETS.map((x, i) => normalizeDiscoveryProject(x, i));
  const parsed = parseTwinLimitIntent('Pingo 跌到 $880 自动买 $3,000', projects);
  assert.ok(parsed);
  assert.equal(parsed.domain, 'pingo.ai');
  assert.equal(parsed.side, 'buy');
  assert.equal(parsed.triggerPer1000, 880);
  assert.equal(parsed.faceValue, 3000);

  // Fractional rate 0.88 normalizes to 880
  const parsedFrac = parseTwinLimitIntent('Pingo <= 0.88 挂单买 2万', projects);
  assert.equal(parsedFrac.triggerPer1000, 880);
  assert.equal(parsedFrac.faceValue, 20000);

  // Closed-form stress trigger verification
  const co = { mrr: 200000, unpaidMonthsBase: 10, q: 0.99 };
  const solved = solveTwinTriggerStress(co, 'buy', 880, 'LTE');
  assert.equal(solved.reachable, true);
  assert.equal(solved.estStressPct, 78);
  const checkAt78 = computePoolPricing(co, 0.78);
  assert.ok(checkAt78.buyPer1000 <= 880);

  // Price <-> Yield bidirectional consistency
  assert.equal(yieldPctToBuyPer1000(13.0), 885);
  assert.ok(buyPer1000ToYieldPct(880) >= 13.5);
});

test('3. Loka 20% First-Loss Waterfall & Yield Benchmark vs 4.5% USD Savings', () => {
  const co = { mrr: 200000, unpaidMonthsBase: 10, q: 0.99 };
  const wf = computeWaterfallScenarios(co, 1.0, 5000);
  const r20 = wf.rows.find((r) => r.dropPct === 20);
  const r30 = wf.rows.find((r) => r.dropPct === 30);
  assert.equal(r20.lokaAbsorbed, 1000);
  assert.equal(r20.buyerPayout, 5000);
  assert.equal(r30.principalSavedByLoka, 1000);
  assert.ok(wf.breakevenDropPct > wf.noShieldBreakevenDropPct + 19.9);

  const bm = computeYieldBenchmark(co, 1.0, 5000);
  assert.equal(bm.lokaGain - bm.bankGain, bm.excessGain);
  assert.ok(bm.multiple >= 2.0);
});

test('4. Pre-IPO Orderbook 100% Depth Conservation & Issuer >=$500K Hard Floor', () => {
  for (const pool of PREIPO_POOLS) {
    assert.ok(pool.sellerBaseUsd >= 500_000);
    const ob = buildPreipoOrderbook(pool, 0);
    assert.equal(ob.invariantOk, true, `Orderbook conservation failed on ${pool.id}`);
    assert.equal(ob.totalAskUsd + ob.totalBidUsd, ob.snap.totalDepthUsd);
    assert.ok(ob.snap.bidAskBps >= 10 && ob.snap.bidAskBps <= 30);
  }

  // Issuer $1M sale triggers >=$500K hard floor
  const p1m = computeIssuerListingPlan(1_000_000, 'standard');
  assert.equal(p1m.floorTriggered, true);
  assert.equal(p1m.requiredSellerBaseUsd, 500_000);

  // SpaceX tier-1 calibration check ($4M -> $1M / $350K / $720K = $2.07M)
  const p4m = computeIssuerListingPlan(4_000_000, 'tier1');
  assert.equal(p4m.requiredSellerBaseUsd, 1_000_000);
  assert.equal(p4m.lokaCoPoolUsd, 350_000);
  assert.equal(p4m.mmCapitalUsd, 720_000);
  assert.equal(p4m.totalOpeningDepthUsd, 2_070_000);
});

test('5. Agent Vault Multi-Channel Conservation, 4-Round Zero-Leak Scripts & Discount Parsing', () => {
  assert.deepEqual(parseVaultReturnLabel('-24% 折价'), { kind: 'discount', pct: 24 });
  assert.deepEqual(parseVaultReturnLabel('15.8%'), { kind: 'yield', pct: 15.8 });

  for (const v of AGENT_VAULTS) {
    assert.equal(v.negotiationRounds.length, 4);
    const snap = computeVaultSnapshot(v, { usd: 10000, byChannelUsd: { direct: 5000, telegram: 5000 } }, { extraUsd: 9_999_999, extraTgAgents: 2, extraOnchainAgents: 1 });
    assert.equal(snap.filledUsd, v.targetUsd);
    assert.equal(snap.readyToSettle, true);
    assert.equal(snap.tgAgents, v.tgAgents + 2 + 1);
    assert.equal(snap.onchainAgents, v.onchainAgents + 1 + 1);
  }
});

test('6. Local Node 3-Line Revenue Breakdown (Zero Rounding Drift) & MCP Multi-Client Snippets', () => {
  for (const node of LOCAL_NODES) {
    const bd = computeNodeYieldBreakdown(node.volumeUsd, 'blended', node.tierPct, node.businessMix);
    const sumLines = bd.lines.reduce((s, l) => s + l.payoutUsd, 0);
    assert.equal(sumLines, bd.monthlyNodePayout, `Line sum drift on ${node.id}`);
    assert.equal(bd.annualNodePayout, bd.monthlyNodePayout * 12);
  }
  const jpTier = computeNodeTierAuto('JP-Tokyo', 6000, 4_200_000);
  assert.equal(jpTier.tierPct, 50);

  for (const cli of ['codex', 'claude', 'telegram', 'generic']) {
    const s = getMcpClientSnippet(cli, 'kr-seoul', 'pingo.ai');
    assert.ok(s.includes('kr-seoul'));
    assert.ok(s.includes('<YOUR_LOKA_AGENT_TOKEN>'));
  }

  // Honest RPC -32001 error on rejected Sell
  const rpcErr = buildMcpRpcPayload(
    'aiusd_trade',
    { wallet: { aiusdBalance: 50000, gasRebateSavedUsd: 0 }, positions: [], openOrders: [], pendingHoldbacks: [], projects: [], stressRatio: 1, preipoOtcShockBps: 0, selectedNodeId: 'jp-tokyo', mcpDraft: { aiusd_trade: { side: 'sell', market: 'amm', assetId: 'pingo.ai', amountUsd: 1000 } } },
    { getSelectedNode: () => LOCAL_NODES[0], getSelectedAmm: () => null, getSelectedPreipo: () => PREIPO_POOLS[0] },
    { ok: false, code: -32001, reason: 'INSUFFICIENT_POSITION' }
  );
  assert.equal(rpcErr.ok, false);
  assert.equal(rpcErr.response.error.code, -32001);
});

test('7. Portfolio Equity Accounting, Stress Diagnostics, v11->v12 Migration & OWASP CSV Guard', () => {
  const projects = SEED_FALLBACK_ASSETS.map((x, i) => normalizeDiscoveryProject(x, i));
  const mockState = {
    wallet: { aiusdBalance: 40000, initialCapitalUsd: 50000, faucetTotalUsd: 0, gasRebateSavedUsd: 5.25 },
    positions: [{ assetKey: 'amm:pingo.ai', market: 'amm', assetId: 'pingo.ai', assetName: 'Pingo', faceValue: 5000, shares: 0, costBasisUsd: 4614 }],
    openOrders: [{ id: 'TWN-1', side: 'buy', status: 'OPEN', reservedAiusd: 2640 }],
    pendingHoldbacks: [{ id: 'HLD-1', status: 'LOCKED', amountAiusd: 120 }],
    stressRatio: 1.0,
    preipoOtcShockBps: 0,
  };
  const sum = computePortfolioSummary(mockState, projects);
  assert.equal(sum.equityUsd, sum.availableUsd + sum.reservedOrdersUsd + sum.positionsMarkUsd + sum.lockedHoldbackUsd);

  const diag = diagnosePortfolioStress(mockState, projects);
  assert.equal(diag.scenarios.length, 3);
  for (const sc of diag.scenarios) {
    assert.ok(sc.totalLokaAbsorbed <= Math.round(4614 * 0.20));
  }

  // Migration v11 -> v12 lossless + corrupted recovery + future version protection
  const mig = migrateState({ schemaVersion: 11, wallet: { aiusdBalance: 12345 }, positions: [{ assetKey: 'amm:pingo.ai', market: 'amm', faceValue: 1000, costBasisUsd: 904 }], orders: [{ ts: '12:00:00', side: 'buy', assetName: 'Pingo', aiusdDelta: -904, txHash: '0x1234' }] });
  assert.equal(mig.migrated, true);
  assert.equal(mig.state.schemaVersion, 12);
  assert.equal(mig.state.wallet.aiusdBalance, 12345);
  assert.equal(mig.state.orders[0].receiptIssued, false);

  const fut = migrateState({ schemaVersion: 99, wallet: { aiusdBalance: 1 } });
  assert.equal(fut.readonlyFuture, true);

  // OWASP CSV Formula Injection Protection
  assert.equal(csvEscape('=CMD|calc'), `"'=CMD|calc"`);
  assert.ok(buildOrdersCsv([{ id: '1', assetName: '+1+1', mode: 'DEMO_SIMULATED', receiptIssued: false }]).startsWith('\uFEFF'));
});

test('8. Public-Terms, Honest Sandbox & Secret Hygiene Scan across ALL V12 Files', () => {
  const files = [
    'web/match.html',
    'web/match.css',
    'web/match.js',
    'web/match-v12/data.js',
    'web/match-v12/copilot.js',
    'web/match-v12/charts.js',
    'web/match-v12/modals.js',
    'web/match-v12/main.js',
  ];
  const forbidden = [
    /\b(?:split_pct|split_bps|partner_rate|partner_share|accrued_share|kol_[a-z_]+|loka_partner_ops)\b/i,
    /(?:KOL|referrals?|commission|partners?|分佣|返佣|佣金比例|渠道分成)[^\n]{0,90}\d+%/i,
    /\d+%[^\n]{0,90}(?:KOL|referrals?|commission|partners?|分佣|返佣|佣金比例|渠道分成)/i,
    /\b(?:Ellie|Hannah)\b/i,
    /receipt_issued\s*:\s*true|SETTLED_ESCROW_RECEIPT/i,
    /(?:ghp_|gho_|github_pat_|sk-[a-zA-Z0-9]{20,}|napi_[a-zA-Z0-9]{10,})/,
  ];

  for (const rel of files) {
    const txt = fs.readFileSync(resolve(ROOT, rel), 'utf8');
    for (const rx of forbidden) {
      const m = txt.match(rx);
      assert.equal(m, null, `Forbidden pattern in ${rel}: ${m?.[0]}`);
    }
  }
});
