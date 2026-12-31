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
  computeCashflowAiTelemetry,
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
import {
  DEFAULT_MANDATE,
  MIN_PREIPO_BASE_USD,
  buildSwarmPlan,
  computeAgentMatchScore,
  createMcpTraceEntry,
  findAutoPilotOpportunity,
  parseSwarmIntent,
  validateMandateGuardrails,
} from '../match-v12/swarm.js';
import { renderFrontstage } from '../match-v12/frontstage.js';
import {
  ASSET_CLASSES,
  COMPUTE_POOLS,
  buildMcpPluginConfig,
  computeGpuAiTelemetry,
  computeGpuExitSettlement,
  computeGpuLoanProjection,
} from '../match-v12/compute.js';
import { renderV15App } from '../match-v12/v15-ui.js';
import {
  AGENT_STRATEGIES,
  buildAssetOrderBook,
  buildAgentTradeProposal,
  buildV16McpSnippet,
  computeAiAssetSignal,
  computeTraderTicker,
  createInitialV16State,
  generateOhlcvSeries,
  renderV16App,
} from '../match-v12/markets.js';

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
    'web/match-v12/swarm.js',
    'web/match-v12/compute.js',
    'web/match-v12/charts.js',
    'web/match-v12/arena.js',
    'web/match-v12/frontstage.js',
    'web/match-v12/v15-ui.js',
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

test('9. V13 AI-Native Omnibar Intent Parser, Multi-Agent Swarm Plan & Pre-IPO <$500K Hard Rejection', () => {
  const projects = SEED_FALLBACK_ASSETS.map((x, i) => normalizeDiscoveryProject(x, i));
  const mockState = {
    lang: 'zh',
    projects,
    stressRatio: 1.0,
    preipoOtcShockBps: 0,
    preipoBaseOverrides: {},
    wallet: { aiusdBalance: 50000 },
    mandate: { ...DEFAULT_MANDATE },
    selectedAmmDomain: projects[0].domain,
  };

  // AMM diversify intent splits into multi-agent steps with -30% guard
  const ammIntent = parseSwarmIntent('用 $10,000 分散 Buy 年化 >18% 的现金流池，分身自动守卫 -30% 止损', projects);
  assert.equal(ammIntent.intentType, 'AMM_DIVERSIFY_GUARD');
  assert.equal(ammIntent.budgetUsd, 10000);
  assert.equal(ammIntent.minAprPct, 18);
  assert.equal(ammIntent.stopLossPct, -30);

  const ammPlan = buildSwarmPlan(ammIntent.rawIntent, mockState, { getSelectedAmm: () => projects[0] });
  assert.equal(ammPlan.status, 'AWAITING_APPROVAL');
  assert.equal(ammPlan.agents.length, 4);
  assert.ok(ammPlan.planSteps.length >= 2);
  assert.ok(ammPlan.planSteps[0].stopLossTriggerSellPer1000 > 0);

  // Pre-IPO blind negotiation passes >=$500K normally, and blocks with -32010 when <$500K
  const prePass = buildSwarmPlan('派分身去和 SpaceX 票方 Agent 盲谈 $25,000 额度，底池不满 $50 万直接拒单', mockState);
  assert.equal(prePass.status, 'AWAITING_APPROVAL');
  assert.equal(prePass.targetAssetId, 'preipo-spacex');

  const preBlock = buildSwarmPlan('派分身去和 SpaceX 盲谈 $25,000，测试拒单 底池38万', mockState);
  assert.equal(preBlock.status, 'BLOCKED_GUARD');
  assert.equal(preBlock.blockReason, 'BASE_POOL_FLOOR_VIOLATION');

  // Auto-Pilot opportunity scanner finds high-yield normal pool within cap
  const opp = findAutoPilotOpportunity(mockState);
  assert.ok(opp);
  assert.ok(opp.amountUsd <= DEFAULT_MANDATE.maxPerTradeUsd);
});

test('10. V13 Mandate Guardrails, Living Agent Match Score & Honest JSON-RPC 2.0 Trace', () => {
  const projects = SEED_FALLBACK_ASSETS.map((x, i) => normalizeDiscoveryProject(x, i));
  const vBase = validateMandateGuardrails(DEFAULT_MANDATE, { market: 'preipo', amountUsd: 5000, sellerBaseUsd: 380000, availableAiusd: 50000 });
  assert.equal(vBase.ok, false);
  assert.equal(vBase.primaryViolation.code, -32010);

  const vCap = validateMandateGuardrails(DEFAULT_MANDATE, { market: 'amm', amountUsd: 25000, availableAiusd: 50000 });
  assert.equal(vCap.ok, false);
  assert.equal(vCap.primaryViolation.code, -32011);

  const vHalt = validateMandateGuardrails(DEFAULT_MANDATE, { market: 'amm', amountUsd: 2000, riskState: 'AI_RISK_PAUSE', availableAiusd: 50000 });
  assert.equal(vHalt.ok, false);
  assert.equal(vHalt.primaryViolation.code, -32012);

  const score = computeAgentMatchScore(projects[0], 'amm', { stressRatio: 1.0 });
  assert.ok(score.score >= 28 && score.score <= 99);
  assert.ok(['Quote', 'Arb', 'Paused'].includes(score.agentStatus));

  const trace = createMcpTraceEntry({ tool: 'aiusd_trade', agentRole: 'MY_TWIN', params: { amount_usd: 1000 }, response: { status: 'FILLED' }, ok: true });
  assert.equal(trace.request.jsonrpc, '2.0');
  assert.equal(trace.response.result.leaked_fields, 0);
  assert.equal(trace.response.result.receipt_issued, false);
  assert.equal(MIN_PREIPO_BASE_USD, 500000);
});

test('11. V14 Zero Pure-Black Color Gate & Daylight-First Default Theme', () => {
  const css = fs.readFileSync(resolve(ROOT, 'web/match.css'), 'utf8');
  const html = fs.readFileSync(resolve(ROOT, 'web/match.html'), 'utf8');
  const pureBlacks = [/#000000\b/i, /#000\b/i, /#05070B\b/i, /#06090D\b/i, /#0A0E14\b/i, /#06090F\b/i];
  for (const rx of pureBlacks) {
    assert.equal(css.match(rx), null, `Pure black color found in match.css: ${rx}`);
  }
  assert.ok(html.includes('data-theme="light"'), 'match.html must default to calm Daylight light theme');
  const mig = migrateState({});
  assert.equal(mig.state.theme, 'light');
  assert.equal(mig.state.uiSurface, 'frontstage');
});

test('12. V14 Frontstage Zero-Jargon Gate (Clean Human Language, Zero Dev/Protocol Noise)', () => {
  const projects = SEED_FALLBACK_ASSETS.map((x, i) => normalizeDiscoveryProject(x, i));
  const mockState = {
    theme: 'light',
    lang: 'zh',
    market: 'amm',
    uiSurface: 'frontstage',
    frontTab: 'trade',
    side: 'buy',
    stressRatio: 1.0,
    faceValue: 5000,
    preipoQtyUsd: 5000,
    preipoOtcShockBps: 0,
    preipoBaseOverrides: {},
    vaultAmtUsd: 10000,
    vaultContributions: {},
    vaultSimActivity: {},
    agentMode: 'copilot',
    mandate: { ...DEFAULT_MANDATE },
    wallet: { aiusdBalance: 50000, gasRebateSavedUsd: 0 },
    projects,
    selectedAmmDomain: projects[0].domain,
    selectedPreipoId: PREIPO_POOLS[0].id,
    selectedVaultId: AGENT_VAULTS[0].id,
    positions: [],
    openOrders: [],
    pendingHoldbacks: [],
    orders: [],
  };
  const helpers = {
    getSelectedAmm: () => projects[0],
    getSelectedPreipo: () => PREIPO_POOLS[0],
    getSelectedVault: () => AGENT_VAULTS[0],
  };
  const rendered = renderFrontstage(mockState, helpers);
  const bannedFrontstageJargon = [
    /GROTH16/i,
    /JSON-RPC/i,
    /aiusd_quote|aiusd_trade|aiusd_balance/i,
    /DEMO_SIMULATED/i,
    /receipt_issued/i,
    /#0x7e4a/i,
    /\bSWM-[A-Z0-9]+/,
    /\b\d+ms\b/,
  ];
  for (const rx of bannedFrontstageJargon) {
    assert.equal(rendered.match(rx), null, `Developer jargon leaked onto User Frontstage: ${rx}`);
  }
  assert.ok(rendered.includes('Buy') && rendered.includes('Sell'), 'Frontstage must preserve Buy/Sell verbs');
  assert.ok(rendered.includes('专业后台'), 'Frontstage must provide quiet entry to Pro Backstage Studio');
});

test('13. V15 Phala GPU / Data Center Financing Math (30%/70% Residual Exit & 36-Mo Lease)', () => {
  assert.ok(ASSET_CLASSES.some((c) => c.id === 'cashflow'));
  assert.ok(ASSET_CLASSES.some((c) => c.id === 'compute'));
  assert.ok(ASSET_CLASSES.some((c) => c.id === 'more'));

  // Exact Phala Vera Rubin NVL72 DGX ($7.60M) Exit Settlement table verification (Page 14)
  assert.equal(computeGpuExitSettlement(7_600_000, 25).totalExitM, 3.61);
  assert.equal(computeGpuExitSettlement(7_600_000, 50).totalExitM, 4.94);
  assert.equal(computeGpuExitSettlement(7_600_000, 75).totalExitM, 6.27);
  assert.equal(computeGpuExitSettlement(7_600_000, 100).totalExitM, 7.60);

  // Lease mode ($253,333 * 36 / $7.60M = 1.20x total return)
  const rubin = COMPUTE_POOLS.find((p) => p.id === 'phala-rubin-nvl72');
  const leaseProj = computeGpuLoanProjection(rubin, 10000, 'lease', 50);
  assert.equal(leaseProj.totalCashbackUsd, 12000);
  assert.equal(leaseProj.netProfitUsd, 2000);

  // Profit-share mode (B300 active fleet 20.6% annualized + residual exit)
  const b300 = COMPUTE_POOLS.find((p) => p.id === 'phala-b300-fleet');
  const psProj = computeGpuLoanProjection(b300, 10000, 'profit_share', 50);
  assert.equal(psProj.exitSettlementUsd, 6500);
  assert.ok(psProj.totalDistributionsUsd > 6000);
  assert.ok(psProj.totalCashbackUsd > 12500);
});

test('14. V15 AIUSD-MCP Standalone Plugin Config Builder (5 Hosts) & Monochrome Render Check', () => {
  for (const host of ['lokachat', 'codex', 'claude', 'telegram', 'dev']) {
    const cfg = buildMcpPluginConfig(host, 10000, true, true);
    assert.ok(cfg.includes('10000'), `Config for ${host} must embed policy cap`);
    assert.ok(cfg.toLowerCase().includes('loka'), `Config for ${host} must reference Loka MCP plugin`);
  }

  const projects = SEED_FALLBACK_ASSETS.map((x, i) => normalizeDiscoveryProject(x, i));
  const mockState = {
    theme: 'light',
    lang: 'zh',
    v15Page: 'markets',
    assetClass: 'compute',
    selectedComputeId: COMPUTE_POOLS[0].id,
    computeMode: 'profit_share',
    computeResidualPct: 50,
    computeAmtUsd: 10000,
    side: 'buy',
    stressRatio: 1.0,
    faceValue: 5000,
    preipoQtyUsd: 5000,
    preipoOtcShockBps: 0,
    vaultAmtUsd: 10000,
    vaultContributions: {},
    vaultSimActivity: {},
    agentMode: 'copilot',
    mandate: { ...DEFAULT_MANDATE },
    wallet: { aiusdBalance: 50000, gasRebateSavedUsd: 0 },
    projects,
    selectedAmmDomain: projects[0].domain,
    selectedPreipoId: PREIPO_POOLS[0].id,
    selectedVaultId: AGENT_VAULTS[0].id,
    selectedNodeId: LOCAL_NODES[0].id,
    nodeVolUsd: 3800000,
    nodeFeeRateModel: 'blended',
    nodeAllocPct: 45,
    positions: [],
    openOrders: [],
    pendingHoldbacks: [],
    orders: [],
  };
  const html = renderV15App(mockState, {
    getSelectedAmm: () => projects[0],
    getSelectedPreipo: () => PREIPO_POOLS[0],
    getSelectedVault: () => AGENT_VAULTS[0],
    getSelectedNode: () => LOCAL_NODES[0],
  });
  assert.ok(html.includes('数据中心 / 算力借贷'));
  assert.ok(html.includes('AIUSD-MCP 插件'));
  assert.ok(html.includes('白 · 切黑'));
  assert.ok(html.includes('Phala'));
});

test('15. V16 Topbar & Strict Negative Constraints Gate (Zero 现金流公司 / 我的分身 / 节点与上柜 / AIUSD / +领币)', () => {
  const views = [
    createInitialV16State({ tab: 'cash', selectedId: '' }),
    createInitialV16State({ tab: 'gpu', selectedId: '' }),
    createInitialV16State({ tab: 'cash', selectedId: 'pingo.ai' }),
    createInitialV16State({ tab: 'gpu', selectedId: 'phala-b300-fleet' }),
    createInitialV16State({ tab: 'mcp', selectedId: '' }),
  ];

  const bannedV16Terms = [/现金流公司/, /我的分身/, /节点与上柜/, /可扩展类目/, /\+领币/, /\bAIUSD\b/i];

  for (const st of views) {
    const html = renderV16App(st);
    assert.ok(html.includes('>MCP<'), 'Topbar right must include standalone MCP entry');
    if (!st.selectedId && st.tab !== 'mcp') {
      assert.ok(html.includes('现金流交易'), 'Market category tabs must include 现金流交易');
      assert.ok(html.includes('数据中心 / 算力借贷'), 'Market category tabs must include 数据中心 / 算力借贷');
    }
    for (const rx of bannedV16Terms) {
      assert.equal(html.match(rx), null, `Retired V15 term leaked in V16 view (${st.tab}/${st.selectedId}): ${rx}`);
    }
  }
});

test('16. V16 Twin Registration State Machine, Exact 托管|确认 Labels & Buy/Sell Execution Dock', () => {
  // Unregistered state shows inline Twin registration card, NEVER "我的分身"
  const unregHtml = renderV16App(createInitialV16State({ tab: 'cash', selectedId: 'pingo.ai', twinProfile: null }));
  assert.ok(unregHtml.includes('未注册 Twin'));
  assert.ok(unregHtml.includes('注册并激活 Twin'));
  assert.ok(unregHtml.includes('>托管<') && unregHtml.includes('>确认<'));
  assert.ok(unregHtml.includes('>Buy<') && unregHtml.includes('>Sell<'));
  assert.equal(unregHtml.includes('我的分身'), false);

  // Registered state displays registered Twin name directly
  const regHtml = renderV16App(
    createInitialV16State({
      tab: 'cash',
      selectedId: 'pingo.ai',
      twinProfile: { name: 'sepera.twin', riskTier: 'balanced' },
      execMode: 'managed',
    })
  );
  assert.ok(regHtml.includes('sepera.twin'), 'Dock must display registered Twin name');
  assert.ok(regHtml.includes('授权 Twin 提交 1 笔买单') && regHtml.includes('急停'), 'Managed mode must display autonomous Agent execution & kill-switch');
  assert.ok(regHtml.includes('持仓') && regHtml.includes('委托') && regHtml.includes('成交'));
});

test('17. V16 Compute Leaderboard (4 Pools), Phala Detail Analytics & Standalone MCP Plugin Hub', () => {
  const gpuBoard = renderV16App(createInitialV16State({ tab: 'gpu', selectedId: '' }));
  assert.ok(gpuBoard.includes('Phala · DGX B300'));
  assert.ok(gpuBoard.includes('Phala · Vera Rubin NVL72'));
  assert.ok(gpuBoard.includes('Helios DC'));
  assert.ok(gpuBoard.includes('Aegis AI'));

  const gpuDetail = renderV16App(createInitialV16State({ tab: 'gpu', selectedId: 'phala-b300-fleet', bottomTab: 'asset', computeMode: 'profit_share', residualPct: 50 }));
  assert.ok(gpuDetail.includes('Loss Payee'));
  assert.ok(gpuDetail.includes('$837.9k') && gpuDetail.includes('$747.3k'));
  assert.ok(gpuDetail.includes('26.71%') && gpuDetail.includes('43.48%'));
  assert.ok(gpuDetail.includes('Hillsboro'));

  for (const host of ['lokachat', 'codex', 'claude', 'telegram', 'dev']) {
    const snip = buildV16McpSnippet(createInitialV16State({ mcpHost: host, mcpMaxTxUsd: 25000 }));
    assert.ok(snip.includes('25000'));
    assert.ok(snip.toLowerCase().includes('loka'));
  }
});

test('18. V16 Red-Team Regression Gate (Waterfall netWithLoka, Helios 1.15x Lease, Pool-Specific Residual, Category)', () => {
  // P0-1: Stress tab displays actual positive netWithLoka gain instead of $0 undefined
  const stressHtml = renderV16App(createInitialV16State({ tab: 'cash', selectedId: 'pingo.ai', chartMode: 'model', cashTab: 'stress', amount: 5000 }));
  assert.ok(stressHtml.includes('+$'), 'Stress waterfall must display positive Net P&L via netWithLoka');

  // P0-3 & P0-8: Helios H200 uses 1.15x lease multiple ($11,500 on $10,000) & $4.20M residual base (not hardcoded $7.60M)
  const helios = COMPUTE_POOLS.find((p) => p.id === 'helios-h200-sxm');
  const heliosLease = computeGpuLoanProjection(helios, 10000, 'lease', 50);
  assert.equal(heliosLease.totalCashbackUsd, 11500);
  assert.equal(heliosLease.netProfitUsd, 1500);

  const heliosDetail = renderV16App(createInitialV16State({ tab: 'gpu', selectedId: 'helios-h200-sxm', chartMode: 'model', computeMode: 'profit_share', residualPct: 50 }));
  assert.ok(heliosDetail.includes('$2.73M'), 'Helios 50% residual quick button must use $4.20M base -> $2.73M');
  assert.equal(heliosDetail.includes('$4.94M'), false, 'Helios must not hardcode $7.60M DGX residual $4.94M');
});

test('19. V19 Gated Agent Vault (Locked Until Registered), Lower Category Tabs & Live 3-Column Order Book', () => {
  assert.equal(AGENT_STRATEGIES.length, 3);

  // Unregistered homepage: Agent module MUST be locked/gated, reminding user to register
  const homeUnreg = renderV16App(createInitialV16State({ tab: 'cash', selectedId: '', twinProfile: null }));
  assert.ok(homeUnreg.includes('LOCKED · 未开放'), 'Agent module must be locked when unregistered');
  assert.ok(homeUnreg.includes('注册 Twin 后解锁你的自主交易 Agent'));
  assert.ok(homeUnreg.includes('A2A NETWORK LIVE'), 'Top AI-native network pulse must be visible immediately');
  assert.equal(homeUnreg.includes('启动 Agent 自动交易'), false, 'Live trading controls must stay locked prior to registration');
  assert.equal(homeUnreg.includes('我的分身'), false);

  // Category tabs appear BELOW the Agent module (not in topbar header)
  const headerEnd = homeUnreg.indexOf('</header>');
  const agentEnd = homeUnreg.indexOf('</section>');
  const catIdx = homeUnreg.indexOf('v19-cat-bar');
  assert.ok(catIdx > headerEnd && catIdx > agentEnd, 'Market category tabs must render below the Agent module');

  // Registered Twin unlocks full Agent Engine + 4-stage pipeline + A2A live stream + Copy Agent
  const stReg = createInitialV16State({
    tab: 'cash',
    selectedId: '',
    twinProfile: { name: 'sepera.twin', riskTier: 'balanced' },
  });
  stReg.pendingProposal = buildAgentTradeProposal(stReg);
  const homeReg = renderV16App(stReg);
  assert.ok(homeReg.includes('sepera.twin') && homeReg.includes('AGENT #0x'));
  assert.ok(homeReg.includes('01 扫描全市场') && homeReg.includes('02 A2A 对手询价'));
  assert.ok(homeReg.includes('启动 Agent 自动交易') && homeReg.includes('批准由 Agent 成交'));
  assert.ok(homeReg.includes('复制策略'));

  // Level 2 Detail Page MUST include live 8-level Order Book + Fundamentals tab (under model/asset)
  const detailCash = renderV16App(createInitialV16State({ tab: 'cash', selectedId: 'pingo.ai', execMode: 'confirm' }));
  assert.ok(detailCash.includes('盘口深度') && detailCash.includes('最新成交') && detailCash.includes('盘口总深度'));
  assert.ok(detailCash.includes('批准 Agent Buy'));
  const detailModel = renderV16App(createInitialV16State({ tab: 'cash', selectedId: 'pingo.ai', chartMode: 'model' }));
  assert.ok(detailModel.includes('基本面与账本核验'));

  const ob = buildAssetOrderBook(stReg.projects[0], 1.0);
  assert.equal(ob.asks.length, 10);
  assert.equal(ob.bids.length, 10);
  assert.ok(ob.totalDepthUsd > 0);
  const sig = computeAiAssetSignal(stReg.projects[0], true);
  assert.ok(sig.score >= 72 && sig.score <= 97);
});

test('20. V20 Binance-Grade Level 2 Trading Terminal (K-Line OHLCV, Depth, 24H Ticker, Money Flow, Slippage & 25-100% Dock)', () => {
  const stCash = createInitialV16State({ tab: 'cash', selectedId: 'pingo.ai' });
  const pingo = stCash.projects.find((p) => p.domain === 'pingo.ai' || p.id === 'pingo.ai') || stCash.projects[0];
  const series = generateOhlcvSeries(pingo, '1H', 1.0);
  assert.equal(series.candles.length, 32);
  assert.equal(series.ma7.length, 32);
  assert.equal(series.ma25.length, 32);

  const tk = computeTraderTicker(pingo, stCash);
  assert.ok(tk.low24h <= tk.lastPrice && tk.lastPrice <= tk.high24h);
  assert.equal(tk.flow.rows.length, 3);
  assert.equal(tk.slippageRows.length, 4);

  // Cashflow Level 2 renders Binance live ticker bar, K-line default chart, 10-level Order Book, 25-100% buttons & Standard Money Flow workbench
  const cashHtml = renderV16App(stCash);
  assert.ok(cashHtml.includes('标记 / 模型估值') && cashHtml.includes('24H 最高') && cashHtml.includes('24H 最低') && cashHtml.includes('未平仓 / 池深度'));
  assert.ok(cashHtml.includes('K线图') && cashHtml.includes('深度图') && cashHtml.includes('MA(7)') && cashHtml.includes('MA(25)'));
  assert.ok(cashHtml.includes('15m') && cashHtml.includes('1H') && cashHtml.includes('4H') && cashHtml.includes('1D') && cashHtml.includes('1W'));
  assert.ok(cashHtml.includes('24H 资金流向（大单 / 中单 / 小单）') && cashHtml.includes('订单冲击成本与滑点估算（Order Book vs RFQ）'));
  assert.ok(cashHtml.includes('大单 (≥$25K)') && cashHtml.includes('中单 ($5K–$25K)') && cashHtml.includes('小单 (&lt;$5K)'));
  assert.ok(cashHtml.includes('25%') && cashHtml.includes('50%') && cashHtml.includes('75%') && cashHtml.includes('100%'));
  assert.ok(cashHtml.includes('最大可买') && cashHtml.includes('每日撮合'));

  // Depth chart mode renders cumulative bid/ask walls
  const depthHtml = renderV16App(createInitialV16State({ tab: 'cash', selectedId: 'pingo.ai', chartMode: 'depth' }));
  assert.ok(depthHtml.includes('depth-area-bid') && depthHtml.includes('depth-area-ask'));

  // GPU Compute Debt Level 2 ALSO uses full Binance trading terminal + Yield Model + Asset Info tab
  const gpuHtml = renderV16App(createInitialV16State({ tab: 'gpu', selectedId: 'phala-b300-fleet' }));
  assert.ok(gpuHtml.includes('B300 / USD') && gpuHtml.includes('收益/残值模型') && gpuHtml.includes('资产档案与风控证明'));
  assert.ok(gpuHtml.includes('24H 资金流向（大单 / 中单 / 小单）') && gpuHtml.includes('盘口深度'));
});

test('21. V22 Institutional Terminology, Real-Data Guardrails & Zero-Gap Level 2 Layout Gate', () => {
  const stCash = createInitialV16State({ tab: 'cash', selectedId: '' });
  const pingo = stCash.projects.find((p) => p.domain === 'pingo.ai') || stCash.projects[0];
  const cfTel = computeCashflowAiTelemetry(pingo, 1.0);
  assert.ok(cfTel.fairPer1000 > cfTel.bookAskPer1000 && cfTel.basisBps > 0);
  assert.ok(cfTel.zeroLossDropPct > 20 && cfTel.haltDistancePct === 40);
  assert.equal(cfTel.snapshotHash, undefined, 'Must not fabricate fake client-side sha256 hashes');
  assert.equal(cfTel.heartbeatSec, undefined, 'Must not fabricate fake Stripe polling seconds');

  const phala = COMPUTE_POOLS[0];
  const gpuTel = computeGpuAiTelemetry(phala, 50);
  assert.equal(gpuTel.activeNodes, 19);
  assert.equal(gpuTel.totalNodes, 32);
  assert.ok(gpuTel.rentalHedgePct > 50 && gpuTel.lossPayeeVerified === true);

  // Homepage Unregistered = Glass Floor + Strictly Locked Personal Vault + Standard Finance Copy
  const homeGuest = renderV16App(createInitialV16State({ tab: 'cash', selectedId: '', twinProfile: null }));
  assert.ok(homeGuest.includes('LIVE A2A EXCHANGE FLOOR') && homeGuest.includes('LOCKED · 未开放'));
  assert.ok(homeGuest.includes('折价池 P < 估值') && homeGuest.includes('筛选摘要'));
  assert.ok(homeGuest.includes('alpha.twin') && homeGuest.includes('yield.twin'));

  // Level 2 Cashflow = Standard Finance & AI Terms ONLY, zero invented jargon or fake live telemetry
  const cashTerm = renderV16App(createInitialV16State({ tab: 'cash', selectedId: 'pingo.ai' }));
  assert.ok(cashTerm.includes('PINGO / USD'), 'Cashflow pair must be readable PINGO / USD');
  assert.ok(cashTerm.includes('实时 RFQ 询价与成交流') && cashTerm.includes('定量定价与风控指标') && cashTerm.includes('v22-fact-mini-grid'));
  // Cashflow orders fill in the engine's daily auction, so routing and order-splitting controls are for compute debt only
  const gpuTerm = renderV16App(createInitialV16State({ tab: 'gpu', selectedId: 'phala-b300-fleet' }));
  assert.ok(gpuTerm.includes('RFQ 询价路由预计省') && gpuTerm.includes('智能路由 SOR') && cashTerm.includes('RFQ 询价记录'));
  assert.ok(gpuTerm.includes('市价优先') && gpuTerm.includes('冰山拆单') && cashTerm.includes('成交方式'));
  assert.equal(cashTerm.includes('冰山拆单'), false);
  assert.equal(cashTerm.includes('dock-ledger'), false, 'Level 2 right dock must omit duplicate Zone D ledger');

  // Strict Anti-Invented-Jargon & Anti-Fabricated-Data Gate across Home + Level 2
  const bannedFakeTerms = [
    /自主\s*Agent\s*vs\s*池做市/,
    /人工分层/,
    /AI\s*实时量化因子脉搏/,
    /本标的实时\s*A2A\s*博弈与核验流/,
    /影子扫描捕获错价/,
    /AI\s*意图扫描/,
    /账本\/硬件心跳/,
    /sha256:/i,
    /Agent\s*成交占比\s*94\.2%/,
  ];
  for (const rx of bannedFakeTerms) {
    assert.equal(homeGuest.match(rx), null, `Invented/fake term leaked in Homepage: ${rx}`);
    assert.equal(cashTerm.match(rx), null, `Invented/fake term leaked in Level 2: ${rx}`);
  }

  // Level 2 RFQ Quotes Workbench tab renders clean rows
  const a2aTabHtml = renderV16App(createInitialV16State({ tab: 'cash', selectedId: 'pingo.ai', bottomTab: 'a2a' }));
  assert.ok(a2aTabHtml.includes('Tokyo-Yield') && a2aTabHtml.includes('带入报价'));
});
