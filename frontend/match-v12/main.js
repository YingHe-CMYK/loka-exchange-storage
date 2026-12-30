// Loka V12 — World-Class A2A Privacy Exchange Terminal Main Engine
// Partitioned incremental DOM, Zero-Rebuild SVG Crosshair, Lossless v11->v12 Migration,
// Twin Auto-Limit State Machine, 4-Persona Journeys & 90s Guided Pitch Player

import {
  AGENT_VAULTS,
  LOCAL_NODES,
  PREIPO_POOLS,
  SCHEMA_VERSION,
  SEED_FALLBACK_ASSETS,
  STORAGE_KEY_V11,
  STORAGE_KEY_V12,
  buildOrdersCsv,
  buildPreipoOrderbook,
  buyPer1000ToYieldPct,
  clamp,
  computeIssuerListingPlan,
  computeNodeTierAuto,
  computeNodeYieldBreakdown,
  computePoolPricing,
  computePortfolioSummary,
  computePreipoSnapshot,
  computeVaultSnapshot,
  computeYieldBenchmark,
  createCleanSandboxPrefs,
  esc,
  fmtCompact,
  fmtSignedUsd,
  fmtUsd,
  migrateState,
  normalizeDiscoveryProject,
  shortHash,
  solveTwinTriggerStress,
  yieldPctToBuyPer1000,
} from './data.js';
import {
  AMM_SVG_GEOM,
  renderAmmCurveSvgOnly,
  renderAmmStage,
  renderAmmWaterfallSvgOnly,
  renderMcpStage,
  renderNodeAnalyticsOnly,
  renderPreipoStage,
  renderSparkline,
  renderVaultStage,
} from './charts.js';
import {
  buildCopilotReply,
  buildInitialTape,
  buildMcpRpcPayload,
  generateLiveTapeEvent,
  getMcpClientSnippet,
  nowTimeStr,
} from './copilot.js';
import { WALKTHROUGH_ACTS, renderModalHost, renderWalkthroughBar } from './modals.js';
import {
  DEFAULT_MANDATE,
  MIN_PREIPO_BASE_USD,
  SWARM_PRESETS,
  buildSwarmPlan,
  computeAgentMatchScore,
  createMcpTraceEntry,
  findAutoPilotOpportunity,
  validateMandateGuardrails,
} from './swarm.js';
import { renderA2AArena, renderMcpTelemetryRail, renderOmnibar } from './arena.js';
import { FRONT_QUICK_INTENTS, renderFrontstage } from './frontstage.js';
import { ARENA_AGENTS, COMPUTE_POOLS, buildMcpPluginConfig, computeGpuLoanProjection } from './compute.js';
import { renderV15App } from './v15-ui.js';

function loadInitialPersisted() {
  try {
    const rawV12 = localStorage.getItem(STORAGE_KEY_V12);
    if (rawV12) return migrateState(JSON.parse(rawV12));
    const rawV11 = localStorage.getItem(STORAGE_KEY_V11);
    if (rawV11) {
      const mig = migrateState(JSON.parse(rawV11));
      if (!mig.readonlyFuture) localStorage.setItem(STORAGE_KEY_V12, JSON.stringify(mig.state));
      return mig;
    }
  } catch {
    // Corrupted JSON recovers cleanly
  }
  return { state: createCleanSandboxPrefs(), migrated: false, readonlyFuture: false };
}

const bootMigration = loadInitialPersisted();
const initPrefs = bootMigration.state;

const state = {
  schemaVersion: SCHEMA_VERSION,
  readonlyFuture: bootMigration.readonlyFuture,
  theme: initPrefs.theme,
  lang: initPrefs.lang,
  market: initPrefs.market,
  uiSurface: initPrefs.uiSurface || 'frontstage', // 'frontstage' (V15 monochrome exchange) | 'backstage'
  v15Page: 'markets', // 'markets' | 'arena' | 'plugin' | 'ecosystem'
  assetClass: 'cashflow', // 'cashflow' | 'compute' | 'more'
  moreSubMarket: 'preipo', // 'preipo' | 'vault'
  selectedComputeId: COMPUTE_POOLS[0].id,
  computeMode: 'profit_share',
  computeResidualPct: 50,
  computeAmtUsd: 10000,
  cashflowShowAll: false,
  twinCollapsed: false,
  pluginHost: 'lokachat',
  pluginAllowCashflow: true,
  pluginAllowCompute: true,
  pluginLastTest: null,
  frontTab: 'trade', // 'trade' | 'assets'
  frontShowAllAmm: false,
  stageView: 'arena', // 'arena' | 'evidence' (used inside Backstage Studio)
  agentMode: initPrefs.agentMode || 'copilot', // 'copilot' | 'autopilot'
  mandate: { ...DEFAULT_MANDATE, ...(initPrefs.mandate || {}) },
  mandateEditKey: null,
  activeSwarm: null,
  swarmDrawerOpen: false,
  omnibarInput: '',
  arenaRoundIdx: 0,
  arenaFilterAgent: null,
  arenaOnlyZkp: false,
  arenaExpandedRound: null,
  wlAgentFilter: 'all', // 'all' | 'Quote' | 'Arb' | 'Paused'
  preipoBaseOverrides: {},
  mcpCallTrace: [],
  mcpRailOpen: false,
  mcpRailSelectedId: null,
  mcpRailTab: 'trace',
  autoPilotFilledCount: 0,
  side: 'buy',
  orderMode: 'market', // 'market' | 'twin_limit'
  ammChartView: 'curve', // 'curve' | 'waterfall'
  limitInputMode: 'price', // 'price' | 'yield'
  limitTargetBuyPer1000: 880,
  limitTargetSellPer1000: 850,
  zkpPrivate: true,
  vaultChannel: 'direct',
  dataSource: 'LOADING',
  signedIn: false,
  showValueBar: true,
  mobileWlOpen: false,

  wallet: { ...initPrefs.wallet },
  positions: [...initPrefs.positions],
  openOrders: [...initPrefs.openOrders],
  pendingHoldbacks: [...initPrefs.pendingHoldbacks],
  orders: [...initPrefs.orders],
  vaultContributions: { ...initPrefs.vaultContributions },
  vaultStrategies: { ...initPrefs.vaultStrategies },
  vaultSimActivity: {},
  vaultSettledReceipts: {},
  nodeApplications: [...initPrefs.nodeApplications],
  nodeGasDeltas: {},

  projects: [],
  boardQuery: '',
  sortBy: 'rev',
  selectedAmmDomain: null,
  selectedPreipoId: PREIPO_POOLS[0].id,
  selectedPreipoLimit: null,
  selectedVaultId: AGENT_VAULTS[0].id,
  selectedNodeId: LOCAL_NODES[0].id,

  stressRatio: 1.0,
  hoverAmmT: null,
  preipoOtcShockBps: 0,
  otcShockStage: 0,
  faceValue: 5000,
  preipoQtyUsd: 5000,
  vaultAmtUsd: 10000,
  vaultStageMode: 'topology',
  vaultReplay: { roundIdx: 0, playing: false, speed: 1, expandedClaimRound: null, timerId: null },
  vaultStratOpen: false,
  vaultStratDraft: { maxPerVaultUsd: 25000, minThreshold: 14.5, notifyTg: true, notifyModal: true },

  nodeCalcMode: 'volume', // 'volume' | 'community'
  nodeMembers: 400,
  nodeAvgVolPerMember: 10000,
  nodeVolUsd: 3800000,
  nodeFeeRateModel: 'blended',
  nodeAllocPct: 45,

  benchTab: 'copilot', // 'copilot' | 'tape' | 'portfolio'
  portfolioSubTab: 'positions', // 'positions' | 'open_orders' | 'holdbacks' | 'orders'
  expandedOrderId: null,
  resetArmed: false,
  resetTimerId: null,
  tapeViewMode: 'blind',
  tapePaused: false,
  tapeEvents: [],
  tapeSeq: 1,

  mcpConsoleTab: 'debug',
  mcpSnippetClient: 'codex',
  mcpActiveTool: 'aiusd_trade',
  mcpLogViewMode: 'response',
  mcpLogs: [],
  mcpSyncToPortfolio: true,
  mcpDraft: {
    aiusd_balance: { asset: 'AIUSD', localNodeId: 'jp-tokyo' },
    aiusd_quote: { market: 'amm', assetId: 'pingo.ai', amountUsd: 5000, localNodeId: 'jp-tokyo' },
    aiusd_trade: { side: 'buy', market: 'amm', assetId: 'pingo.ai', amountUsd: 1000, localNodeId: 'jp-tokyo', privacyZkp: true },
    aiusd_settle: { localNodeId: 'jp-tokyo', tierPct: 45 },
  },

  issuerCalc: { tab: 'preipo', plannedSaleUsd: 2000000, tierKey: 'standard', ammMrrUsd: 120000, ammRaiseUsd: 120000 },
  nodeAppDraft: { nodeName: '', regionCode: 'JP-Tokyo', communitySize: 5000, expectedMonthlyVolUsd: 4000000, mixPreset: 'balanced' },
  activeNodeAppId: null,
  activeModal: null,
  walkthrough: { active: false, actIdx: 0 },

  messages: [],
  calcU: 200000,
  calcM: 20000,
  calcQ: 0.99,
  calcOverlayEnabled: false,
};

let imeComposing = false;
let chRafId = 0;
let chPendingPos = null;
let otcShockTimers = [];
let arenaAutoTimer = null;
let autoPilotTimer = null;

function savePersisted() {
  if (state.readonlyFuture) return;
  const activeOrders = state.openOrders.filter((o) => o.status === 'OPEN' || o.status === 'PAUSED_RISK');
  const closedOrders = state.openOrders.filter((o) => o.status !== 'OPEN' && o.status !== 'PAUSED_RISK').slice(0, 20);
  const payload = {
    schemaVersion: SCHEMA_VERSION,
    v14SurfaceInit: true,
    theme: state.theme,
    lang: state.lang,
    market: state.market,
    uiSurface: state.uiSurface,
    agentMode: state.agentMode,
    mandate: state.mandate,
    wallet: state.wallet,
    positions: state.positions,
    openOrders: [...activeOrders, ...closedOrders],
    pendingHoldbacks: state.pendingHoldbacks.slice(0, 40),
    orders: state.orders.slice(0, 100),
    vaultContributions: state.vaultContributions,
    vaultStrategies: state.vaultStrategies,
    nodeApplications: state.nodeApplications.slice(0, 10),
  };
  try {
    localStorage.setItem(STORAGE_KEY_V12, JSON.stringify(payload));
  } catch {
    try {
      payload.orders = state.orders.slice(0, 30);
      localStorage.setItem(STORAGE_KEY_V12, JSON.stringify(payload));
    } catch {}
  }
}

function getAllNodes() {
  const custom = state.nodeApplications
    .filter((a) => a.mountedInWatchlist)
    .map((a) => ({
      id: a.draftNodeId,
      code: a.regionCode.slice(0, 2).toUpperCase(),
      tone: 'teal',
      nameZh: `${a.nodeName} (沙盒)`,
      nameEn: `${a.nodeName} (Sandbox)`,
      region: a.regionCode,
      fxCode: a.regionCode.startsWith('JP') ? 'JPY' : a.regionCode.startsWith('KR') ? 'KRW' : 'USD',
      fxRate: a.regionCode.startsWith('JP') ? 154 : a.regionCode.startsWith('KR') ? 1380 : 1,
      volumeUsd: a.expectedMonthlyVolUsd,
      tierPct: a.tierPct,
      statusZh: '沙盒已挂载',
      statusEn: 'Sandbox Live',
      spark: [1.5, 2.1, 2.6, 3.0, 3.4, 3.8, a.expectedMonthlyVolUsd / 1_000_000],
      businessMix: a.businessMix,
      gasSubsidyPool: { budgetUsd: a.launchGasPoolUsd, usedUsd: 0, txCount: 0, earlyUsersCovered: 0 },
    }));
  return [...custom, ...LOCAL_NODES];
}

function getSelectedAmm() {
  return state.projects.find((p) => p.domain === state.selectedAmmDomain) || state.projects[0] || null;
}
function getSelectedPreipo() {
  return PREIPO_POOLS.find((p) => p.id === state.selectedPreipoId) || PREIPO_POOLS[0];
}
function getSelectedVault() {
  return AGENT_VAULTS.find((v) => v.id === state.selectedVaultId) || AGENT_VAULTS[0];
}
function getSelectedNode() {
  const all = getAllNodes();
  return all.find((n) => n.id === state.selectedNodeId) || all[0];
}
function getNodeById(id) {
  const all = getAllNodes();
  return all.find((n) => n.id === id) || all[0];
}

const helpers = { getSelectedAmm, getSelectedPreipo, getSelectedVault, getSelectedNode, getNodeById };

function syncCalcFromAmm() {
  const co = getSelectedAmm();
  if (!co) return;
  const pr = computePoolPricing(co, state.stressRatio);
  state.calcU = pr.U;
  state.calcM = pr.m;
  state.calcQ = pr.q;
  // Keep default Twin Limit Buy target strictly below current Buy price
  state.limitTargetBuyPer1000 = Math.max(520, pr.buyPer1000 - 24);
  state.limitTargetSellPer1000 = Math.min(900, Math.max(450, pr.sellPer1000 + 20));
}

function stopVaultReplayTimer() {
  if (state.vaultReplay.timerId) {
    clearInterval(state.vaultReplay.timerId);
    state.vaultReplay.timerId = null;
  }
  state.vaultReplay.playing = false;
}

function showToast(msg, variant = 'ok') {
  const host = document.getElementById('lkToastHost');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `lk-toast ${variant === 'warn' ? 'is-warn' : ''}`;
  el.innerHTML = `<span class="lk-toast-ico">${variant === 'warn' ? '⚠' : '✓'}</span><span class="lk-toast-msg">${esc(msg)}</span><span class="lk-toast-bar"></span>`;
  host.appendChild(el);
  setTimeout(() => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 200);
  }, 3400);
}

function flashBalance(isUp = true) {
  const cls = isUp ? 'lk-num-up' : 'lk-num-down';
  document.querySelectorAll('.lk-wallet-pill, .lk-bal-val').forEach((node) => {
    node.classList.remove('lk-num-up', 'lk-num-down');
    void node.offsetWidth;
    node.classList.add(cls);
  });
}

function pushTapeEvent(ev) {
  state.tapeEvents.unshift(ev);
  if (state.tapeEvents.length > 36) state.tapeEvents.length = 36;
  patchTape(true);
  if (state.benchTab === 'tape') patchBenchBody();
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
}

async function loadMarketData() {
  // Fast paint with Seed roster immediately while fetching real /api/discovery
  state.projects = SEED_FALLBACK_ASSETS.map((item, idx) => normalizeDiscoveryProject(item, idx)).filter(Boolean);
  state.selectedAmmDomain = state.projects[0]?.domain || null;
  syncCalcFromAmm();
  state.tapeEvents = buildInitialTape(state.projects, state.lang);

  if (state.messages.length === 0) {
    const isZh = state.lang === 'zh';
    state.messages.push({
      role: 'ai',
      ts: nowTimeStr(),
      text: isZh
        ? '欢迎使用 Loka V13 AI-Native A2A 隐私交易所！在顶部 Omnibar 直接下达意图（如「用 $10K 分散 Buy 年化 >18%」「SpaceX 盲谈 $25K 底池不满 $50万拒单」），观看 My-Twin 与对手方 Agent 实时盲谈并经由 AIUSD-MCP 原子结算。'
        : 'Welcome to Loka V13 AI-Native A2A Privacy Exchange! Use the top Omnibar to dispatch multi-agent intents and watch My-Twin negotiate live over AIUSD-MCP.',
    });
  }
  patchAll();

  if (window.__LOKA_DEMO_OFFLINE__) {
    state.dataSource = 'DEMO_SEED_FALLBACK';
    patchWatchlistHeader();
    return;
  }

  const [discRes, acctRes] = await Promise.allSettled([
    fetch('/api/discovery', { headers: { Accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null)),
    fetch('/api/v2/rounds/account', { headers: { Accept: 'application/json' }, credentials: 'same-origin' }).then((r) =>
      r.ok ? r.json() : null
    ),
  ]);

  const rawList =
    discRes.status === 'fulfilled' && discRes.value
      ? Array.isArray(discRes.value.projects)
        ? discRes.value.projects
        : Array.isArray(discRes.value)
          ? discRes.value
          : []
      : [];

  const seen = new Set();
  const normalized = [];
  rawList.forEach((item, idx) => {
    const p = normalizeDiscoveryProject(item, idx);
    if (!p || seen.has(p.domain)) return;
    seen.add(p.domain);
    normalized.push(p);
  });

  if (normalized.length > 0) {
    normalized.sort((a, b) => b.mrr - a.mrr);
    state.projects = normalized;
    state.dataSource = 'LIVE_DISCOVERY';
    if (!state.projects.some((p) => p.domain === state.selectedAmmDomain)) {
      state.selectedAmmDomain = state.projects[0].domain;
    }
    syncCalcFromAmm();
    state.tapeEvents = buildInitialTape(state.projects, state.lang);
  } else {
    state.dataSource = 'DEMO_SEED_FALLBACK';
  }
  state.signedIn = Boolean(acctRes.status === 'fulfilled' && acctRes.value?.user_id);
  patchAll();
}

/* ============================================================
 * PARTITIONED SHELL & RENDERERS
 * ============================================================ */

function emitMcpTrace(tool, agentRole, params, response, ok = true, assetName = '', latencyMs = 19) {
  const entry = createMcpTraceEntry({ tool, agentRole, params, response, ok, latencyMs, assetName });
  state.mcpCallTrace.unshift(entry);
  if (state.mcpCallTrace.length > 30) state.mcpCallTrace.length = 30;
  state.mcpRailSelectedId = entry.id;
  patchMcpRail();
  return entry;
}

function stopArenaAutoDemo() {
  if (arenaAutoTimer) {
    clearInterval(arenaAutoTimer);
    arenaAutoTimer = null;
  }
}

function startArenaAutoDemo(reset = false) {
  stopArenaAutoDemo();
  if (reset) state.arenaRoundIdx = 0;
  arenaAutoTimer = setInterval(() => {
    if (document.hidden || state.stageView !== 'arena') return;
    if (state.arenaRoundIdx < 3) {
      state.arenaRoundIdx += 1;
      patchStage();
    } else {
      stopArenaAutoDemo();
    }
  }, 1350);
}

function stopAutoPilotLoop() {
  if (autoPilotTimer) {
    clearInterval(autoPilotTimer);
    autoPilotTimer = null;
  }
}

function triggerKillSwitch() {
  const isZh = state.lang === 'zh';
  stopAutoPilotLoop();
  state.agentMode = 'copilot';
  if (state.activeSwarm?.status === 'AUTOPILOT_ARMED') {
    state.activeSwarm.status = 'COMPLETED';
    state.activeSwarm.summaryZh = '■ 已触发急停 Kill-Switch：Auto-Pilot 已停止，所有资金保持安全。';
    state.activeSwarm.summaryEn = '■ Kill-Switch triggered: Auto-Pilot stopped safely.';
  }
  savePersisted();
  patchAll();
  showToast(isZh ? '■ 急停 Kill-Switch 已生效：已切回 Copilot 审批模式' : '■ Kill-Switch active: returned to Copilot mode', 'warn');
}

function runAutoPilotStep() {
  const isZh = state.lang === 'zh';
  const maxTx = state.mandate.maxAutoSessionTrades || 3;
  if (state.autoPilotFilledCount >= maxTx) {
    stopAutoPilotLoop();
    showToast(isZh ? `Auto-Pilot 已达单会话安全上限 (${maxTx} 笔)，自动停泊等待复核` : `Auto-Pilot hit session cap (${maxTx} fills).`, 'warn');
    return false;
  }
  const opp = findAutoPilotOpportunity(state);
  if (!opp) {
    showToast(isZh ? '暂无同时满足护栏门槛的标的，继续扫描中…' : 'No matching opportunity within guardrails.', 'warn');
    return false;
  }
  let res = { ok: false };
  if (opp.market === 'amm') {
    const co = state.projects.find((p) => p.domain === opp.assetId);
    if (co) {
      state.market = 'amm';
      state.selectedAmmDomain = co.domain;
      res = executeAmmOrder(co, 'buy', opp.faceValue, 'MCP');
    }
  } else if (opp.market === 'preipo') {
    const pool = PREIPO_POOLS.find((p) => p.id === opp.assetId);
    if (pool) {
      state.market = 'preipo';
      state.selectedPreipoId = pool.id;
      res = executePreipoOrder(pool, 'buy', opp.amountUsd, 'MCP');
    }
  }
  if (res.ok) {
    state.autoPilotFilledCount += 1;
    state.arenaRoundIdx = 3;
    patchAll();
    showToast(isZh ? `⚡ Auto-Pilot 自动成交 Buy ${opp.assetName} (${state.autoPilotFilledCount}/${maxTx})` : `⚡ Auto-Pilot filled Buy ${opp.assetName}`);
    return true;
  }
  return false;
}

function startAutoPilotLoop() {
  stopAutoPilotLoop();
  autoPilotTimer = setInterval(() => {
    if (document.hidden || state.agentMode !== 'autopilot') return;
    if (state.autoPilotFilledCount >= (state.mandate.maxAutoSessionTrades || 3)) {
      stopAutoPilotLoop();
      return;
    }
    runAutoPilotStep();
  }, 5500);
}

function dispatchSwarmIntent(rawText) {
  const isZh = state.lang === 'zh';
  const q = String(rawText || '').trim();
  if (!q) return;
  state.omnibarInput = q;
  const plan = buildSwarmPlan(q, state, helpers);
  state.activeSwarm = plan;
  state.swarmDrawerOpen = true;

  // Switch cleanly to target market & asset
  if (plan.targetMarket) state.market = plan.targetMarket;
  if (plan.targetMarket === 'amm' && plan.targetAssetId) {
    state.selectedAmmDomain = plan.targetAssetId;
    syncCalcFromAmm();
  } else if (plan.targetMarket === 'preipo' && plan.targetAssetId) {
    state.selectedPreipoId = plan.targetAssetId;
    state.selectedPreipoLimit = null;
  } else if (plan.targetMarket === 'vault' && plan.targetAssetId) {
    state.selectedVaultId = plan.targetAssetId;
  }

  emitMcpTrace(
    'aiusd_quote',
    'ORACLE',
    { intent: plan.intentType, target_market: plan.targetMarket, asset_id: plan.targetAssetId },
    { swarm_id: plan.swarmId, status: plan.status, steps: plan.planSteps.length, block_reason: plan.blockReason },
    plan.status !== 'BLOCKED_GUARD',
    plan.targetAssetId || '',
    22
  );

  if (plan.intentType === 'STRESS_HEDGE') {
    state.stressRatio = 0.5;
    state.stageView = 'evidence';
    state.ammChartView = 'waterfall';
    patchAll();
    showToast(isZh ? '已切换至 -50% 营收冲击与 20% 首损瀑布证据图' : 'Simulated -50% shock & 20% waterfall');
    return;
  }

  if (plan.intentType === 'AUTOPILOT_DISCOUNT_SCAN') {
    state.agentMode = 'autopilot';
    state.stageView = 'arena';
    state.arenaRoundIdx = 3;
    savePersisted();
    patchAll();
    startAutoPilotLoop();
    showToast(isZh ? '⚡ Auto-Pilot 自动驾驶已启动（可随时点急停 Kill-Switch）' : '⚡ Auto-Pilot armed!');
    return;
  }

  state.stageView = 'arena';
  state.arenaRoundIdx = 3;
  patchAll();
  if (plan.status === 'BLOCKED_GUARD') {
    showToast(isZh ? `⛔ Risk Sentinel 已拦截：${plan.blockMessageZh || plan.summaryZh}` : `⛔ Guard Blocked: ${plan.blockMessageEn || plan.summaryEn}`, 'warn');
  } else if (state.agentMode === 'autopilot' && plan.planSteps.length > 0) {
    approveActiveSwarm();
  }
}

function approveActiveSwarm() {
  const isZh = state.lang === 'zh';
  const plan = state.activeSwarm;
  if (!plan || plan.status !== 'AWAITING_APPROVAL' || !plan.planSteps.length) return;
  let filled = 0;

  for (const step of plan.planSteps) {
    if (step.market === 'amm') {
      const co = state.projects.find((p) => p.domain === step.assetId);
      if (co) {
        const res = executeAmmOrder(co, 'buy', step.faceValue || step.amountUsd, 'MCP');
        if (res.ok) {
          step.status = 'DONE';
          filled += 1;
          if (step.stopLossTriggerSellPer1000) {
            createTwinLimitOrder(co, 'sell', step.faceValue || step.amountUsd, step.stopLossTriggerSellPer1000);
          }
        }
      }
    } else if (step.market === 'preipo') {
      const pool = PREIPO_POOLS.find((p) => p.id === step.assetId);
      if (pool) {
        const res = executePreipoOrder(pool, 'buy', step.amountUsd, 'MCP');
        if (res.ok) {
          step.status = 'DONE';
          filled += 1;
        }
      }
    } else if (step.market === 'vault') {
      const v = AGENT_VAULTS.find((x) => x.id === step.assetId);
      if (v && executeVaultJoin(v, step.amountUsd)) {
        step.status = 'DONE';
        filled += 1;
      }
    }
  }

  if (filled > 0) {
    plan.status = 'COMPLETED';
    plan.agents.forEach((a) => { if (a.role === 'SETTLER') { a.status = 'DONE'; a.summary = isZh ? `已完成 ${filled} 笔 AIUSD-MCP 原子结算 (Gas $0.00)` : `Executed ${filled} AIUSD-MCP fills ($0 Gas)`; } });
    plan.summaryZh = `✓ Swarm ${plan.swarmId} 已自动执行 ${filled} 笔 Buy 并同步挂接风控守卫，已写入持仓与 MCP 报文轨。`;
    plan.summaryEn = `✓ Swarm ${plan.swarmId} executed ${filled} Buy fills with active guards.`;
    state.benchTab = 'portfolio';
    state.portfolioSubTab = 'positions';
    patchAll();
    showToast(isZh ? `✦ Swarm 已通过 AIUSD-MCP 完成 ${filled} 笔成交！` : `✦ Swarm completed ${filled} fills via AIUSD-MCP!`);
  }
}

function mountShell() {
  const root = document.getElementById('match-root');
  if (!root) return;
  root.innerHTML = `
    <div id="lkFrontHost"></div>
    <div class="lk-shell" id="lkBackHost" style="display:none;">
      <header class="lk-topbar" id="lkTopbar"></header>
      <section class="lk-omnibar-host" id="lkOmnibar" aria-label="AI-Native Intent Command Center"></section>
      <main class="lk-terminal" id="lkTerminal">
        <aside class="lk-col lk-wl-col" id="lkWatchlistCol">
          <div class="lk-wl-head">
            <div class="lk-wl-search-wrap">
              <input id="lkSearchInput" class="lk-wl-search" type="text" autocomplete="off" />
              <span class="lk-wl-kbd">/</span>
            </div>
            <div class="lk-wl-sorts" id="lkWlSorts"></div>
          </div>
          <div class="lk-wl-colhead" id="lkWlColHead"></div>
          <div class="lk-wl-list" id="lkWlList"></div>
          <div class="lk-wl-foot" id="lkWlFoot"></div>
        </aside>

        <section class="lk-col lk-center">
          <div class="lk-asset-head" id="lkAssetHead"></div>
          <div class="lk-stage" id="lkStage"></div>
          <div class="lk-bench">
            <div class="lk-bench-tabs" id="lkBenchTabs"></div>
            <div class="lk-bench-body" id="lkBenchBody"></div>
          </div>
        </section>

        <aside class="lk-col lk-ticket-col" id="lkTicketCol"></aside>
      </main>
      <footer class="lk-mcp-rail-host" id="lkMcpRail"></footer>
      <div class="lk-mobile-bar" id="lkMobileBar"></div>
    </div>
    <div id="lkWalkthroughHost"></div>
    <div id="lkModalHost"></div>
    <div class="lk-toast-host" id="lkToastHost"></div>`;
}

function patchFrontstage() {
  const frontHost = document.getElementById('lkFrontHost');
  const backHost = document.getElementById('lkBackHost');
  if (!frontHost || !backHost) return;
  if (state.uiSurface !== 'frontstage') {
    frontHost.style.display = 'none';
    frontHost.innerHTML = '';
    backHost.style.display = '';
    return;
  }
  backHost.style.display = 'none';
  frontHost.style.display = 'block';
  const activeId = document.activeElement?.id;
  const selStart = activeId === 'lk15TwinCmdIn' || activeId === 'lkAmountInput' || activeId === 'lk15ComputeInput' ? document.activeElement.selectionStart : null;
  frontHost.innerHTML = renderV15App(state, helpers);
  if (activeId === 'lk15TwinCmdIn' || activeId === 'lkAmountInput' || activeId === 'lk15ComputeInput') {
    const inp = document.getElementById(activeId);
    if (inp) {
      inp.focus();
      if (selStart !== null && inp.type === 'text') inp.setSelectionRange(selStart, selStart);
    }
  }
}

function executeComputeOrder(pool, side, amtRaw, mode = 'profit_share', residualPct = 50, sourceChannel = 'YOU') {
  const isZh = state.lang === 'zh';
  const amt = Math.max(1000, Math.round(Number(amtRaw) || 10000));
  const proj = computeGpuLoanProjection(pool, amt, mode, residualPct);
  const assetKey = `compute:${pool.id}`;
  const txHash = shortHash(`gpu:${side}:${pool.id}:${amt}:${Date.now()}`);
  const ordId = `ORD-${Date.now().toString(36).slice(-5).toUpperCase()}`;

  if (side === 'buy') {
    if (amt > state.wallet.aiusdBalance) {
      showToast(isZh ? `AIUSD 余额不足（需 ${fmtUsd(amt)}），点击顶栏 +领币` : `Insufficient AIUSD (need ${fmtUsd(amt)}).`, 'warn');
      return { ok: false, reason: 'INSUFFICIENT_AIUSD' };
    }
    state.wallet.aiusdBalance -= amt;
    state.wallet.gasRebateSavedUsd += 3.50;
    const ex = state.positions.find((p) => p.assetKey === assetKey);
    if (ex) {
      ex.faceValue += amt;
      ex.costBasisUsd += amt;
    } else {
      state.positions.unshift({
        assetKey,
        market: 'compute',
        assetId: pool.id,
        assetName: isZh ? pool.nameZh : pool.nameEn,
        faceValue: amt,
        shares: 0,
        costBasisUsd: amt,
        computeMode: mode,
        openedAt: Date.now(),
      });
    }
    state.orders.unshift({
      id: ordId,
      ts: nowTimeStr(),
      timestampIso: new Date().toISOString(),
      market: 'compute',
      assetId: pool.id,
      assetName: pool.code,
      side: 'buy',
      orderType: mode === 'lease' ? 'GPU_LEASE' : 'GPU_PROFIT_SHARE',
      channel: sourceChannel,
      aiusdDelta: -amt,
      gasSavedUsd: 3.50,
      zkpPrivate: true,
      txHash,
      mode: 'DEMO_SIMULATED',
      receiptIssued: false,
    });
    showToast(isZh ? `Buy ${pool.code} 算力债权成功 · ${fmtUsd(amt)} AIUSD（预计年化 ${proj.estAprPct}%）` : `Bought ${fmtUsd(amt)} ${pool.code} (${proj.estAprPct}% est. APR)`);
    savePersisted();
    flashBalance(false);
    return { ok: true, txHash, estAprPct: proj.estAprPct };
  }

  // Secondary Sell exit for Compute Debt
  const pos = state.positions.find((p) => p.assetKey === assetKey);
  if (!pos || pos.costBasisUsd <= 0) {
    showToast(isZh ? `暂未持有 ${pool.code} 算力债权` : `No ${pool.code} position held.`, 'warn');
    return { ok: false, reason: 'INSUFFICIENT_POSITION' };
  }
  const sellPrincipal = Math.min(amt, pos.costBasisUsd);
  const exitProceeds = Math.round(sellPrincipal * (1 - (pool.secondarySellHaircutPct || 3.5) / 100));
  if (sellPrincipal >= pos.costBasisUsd) {
    state.positions = state.positions.filter((p) => p.assetKey !== assetKey);
  } else {
    pos.costBasisUsd -= sellPrincipal;
    pos.faceValue = pos.costBasisUsd;
  }
  state.wallet.aiusdBalance += exitProceeds;
  state.wallet.gasRebateSavedUsd += 3.50;
  state.orders.unshift({
    id: ordId,
    ts: nowTimeStr(),
    timestampIso: new Date().toISOString(),
    market: 'compute',
    assetId: pool.id,
    assetName: pool.code,
    side: 'sell',
    orderType: 'GPU_SECONDARY_SELL',
    channel: sourceChannel,
    aiusdDelta: exitProceeds,
    gasSavedUsd: 3.50,
    zkpPrivate: true,
    txHash,
    mode: 'DEMO_SIMULATED',
    receiptIssued: false,
  });
  showToast(isZh ? `Sell ${pool.code} 算力债权成交 · +${fmtUsd(exitProceeds)} AIUSD 已入账` : `Sold ${pool.code} for +${fmtUsd(exitProceeds)} AIUSD`);
  savePersisted();
  flashBalance(true);
  return { ok: true, txHash };
}

function patchOmnibar() {
  if (state.uiSurface === 'frontstage') { patchFrontstage(); return; }
  const el = document.getElementById('lkOmnibar');
  if (!el) return;
  const activeId = document.activeElement?.id;
  const selStart = activeId === 'lkOmnibarInput' ? document.activeElement.selectionStart : null;
  el.innerHTML = renderOmnibar(state);
  if (activeId === 'lkOmnibarInput') {
    const inp = document.getElementById('lkOmnibarInput');
    if (inp) {
      inp.focus();
      if (selStart !== null) inp.setSelectionRange(selStart, selStart);
    }
  }
}

function patchMcpRail() {
  const el = document.getElementById('lkMcpRail');
  if (!el) return;
  el.innerHTML = renderMcpTelemetryRail(state);
}

function patchTopbar() {
  if (state.uiSurface === 'frontstage') { patchFrontstage(); return; }
  const el = document.getElementById('lkTopbar');
  if (!el) return;
  const isZh = state.lang === 'zh';
  const isAuto = state.agentMode === 'autopilot';
  const tabs = [
    ['amm', isZh ? 'AMM 现金流' : 'AMM Pools'],
    ['preipo', isZh ? 'Pre-IPO 底池' : 'Pre-IPO'],
    ['vault', isZh ? 'Agent 机枪池' : 'Agent Vaults'],
    ['mcp', isZh ? 'AIUSD · 节点' : 'AIUSD · MCP'],
  ];

  el.innerHTML = `
    <div class="lk-top-left">
      <button type="button" class="lk-icon-btn lk-wl-toggle" data-lk-mobile-wl="1">☰ ${isZh ? '雷达' : 'Agents'}</button>
      <button type="button" class="lk-back-front-btn" data-lk-surface="frontstage" title="${isZh ? '返回简洁用户前台 (⌘⇧D)' : 'Back to Calm User Frontstage'}">← ${isZh ? '返回交易台' : 'User View'}</button>
      <a class="lk-brand" href="/" title="Loka Pro Studio">
        <span class="lk-brand-mark">L</span>
        <span>Loka</span>
        <span class="lk-brand-badge">STUDIO</span>
      </a>
      <nav class="lk-nav-tabs" aria-label="Backstage Modules">
        ${tabs.map(([id, label]) => `<button type="button" class="lk-nav-tab ${state.market === id ? 'is-active' : ''}" data-lk-market="${id}">${label}</button>`).join('')}
      </nav>
    </div>
    <div class="lk-top-right">
      <button type="button" class="lk-twin-pill ${isAuto ? 'is-auto' : ''}" data-lk-toggle-mode="1" title="${isZh ? '点击切换 Copilot / Auto-Pilot 模式' : 'Toggle Copilot / Auto-Pilot'}">
        <i class="lk-pulse-dot"></i>
        <span>My-Twin #0x7e4a</span>
        <span class="lk-tp-mode">${isAuto ? '⚡ AUTO' : 'COPILOT'}</span>
      </button>
      <button type="button" class="lk-icon-btn is-pitch" data-lk-wt="start" title="${isZh ? '90 秒投资人四幕自动路演 (Shift+P)' : '90s Investor Walkthrough'}">▶ ${isZh ? '90s 路演' : '90s Pitch'}</button>
      <button type="button" class="lk-wallet-pill num" data-lk-faucet="1" title="${isZh ? '点击免费领取 +$25,000 演示 AIUSD' : 'Click to mint +$25,000 demo AIUSD'}">
        <span>${fmtUsd(state.wallet.aiusdBalance)} AIUSD</span>
        <span class="lk-wallet-gas">· +${isZh ? '领币' : 'Mint'}</span>
      </button>
      <button type="button" class="lk-icon-btn" data-lk-theme="1" title="${isZh ? '切换暗黑/亮色主题' : 'Toggle Dark/Light'}">${state.theme === 'dark' ? '☀' : '☾'}</button>
      <button type="button" class="lk-icon-btn" data-lk-lang="1">${isZh ? 'EN' : '中文'}</button>
      <button type="button" class="lk-icon-btn is-primary" data-lk-signin="1">${state.signedIn ? (isZh ? '已登录' : 'Signed In') : (isZh ? '登录' : 'Sign In')}</button>
    </div>`;
}

function patchValueBar() { /* Replaced by Hero AI-Native Omnibar in V13 */ }
function patchTape() { /* Unified into Bottom Micro MCP Telemetry Rail + Bench Tape in V13 */ }

function patchWatchlistHeader() {
  const input = document.getElementById('lkSearchInput');
  const sortsEl = document.getElementById('lkWlSorts');
  const colHead = document.getElementById('lkWlColHead');
  const isZh = state.lang === 'zh';

  if (input) {
    input.placeholder =
      state.market === 'amm' ? (isZh ? '搜索已核验公司…' : 'Search verified pools…')
        : state.market === 'preipo' ? (isZh ? '搜索 Pre-IPO 标的…' : 'Search Pre-IPO…')
          : state.market === 'vault' ? (isZh ? '搜索机枪池大单…' : 'Search Agent vaults…')
            : isZh ? '搜索日韩/亚太节点…' : 'Search local nodes…';
  }

  if (sortsEl) {
    if (state.market === 'amm') {
      const filters = [
        ['all', isZh ? '全部' : 'All'],
        ['Quote', isZh ? '报价' : 'Quote'],
        ['Arb', isZh ? '套利' : 'Arb'],
        ['Paused', isZh ? '受护' : 'Halt'],
      ];
      sortsEl.innerHTML = `
        <div class="lk-sort-group">
          ${filters.map(([k, lbl]) => `<button type="button" class="lk-sort-btn ${state.wlAgentFilter === k ? 'is-active' : ''}" data-lk-wlfilter="${k}">${lbl}</button>`).join('')}
        </div>
        <div class="lk-sort-group">
          <button type="button" class="lk-sort-btn ${state.sortBy === 'rev' ? 'is-active' : ''}" data-lk-sort="rev">${isZh ? '营收' : 'Rev'}</button>
          <button type="button" class="lk-sort-btn ${state.sortBy === 'yield' ? 'is-active' : ''}" data-lk-sort="yield">${isZh ? '收益' : 'Yield'}</button>
        </div>`;
    } else if (state.market === 'preipo') {
      sortsEl.innerHTML = `<span class="lk-wl-count">${isZh ? '● 4 票方 Agent 在线 · 底池 ≥$500K' : '● 4 Issuer Agents · ≥$500K'}</span>`;
    } else if (state.market === 'vault') {
      sortsEl.innerHTML = `<span class="lk-wl-count">${isZh ? '● 3 机枪池 Agent 群 · TG & 链上' : '● 3 Blind Vault Swarms'}</span>`;
    } else {
      sortsEl.innerHTML = `<span class="lk-wl-count">● ${getAllNodes().length} ${isZh ? '节点路由 · 40%–50% 激励' : 'Node Routers · 40%-50%'}</span>`;
    }
  }

  if (colHead) {
    if (state.market === 'amm') {
      colHead.innerHTML = `<span>${isZh ? '对手方 Agent · 状态' : 'Counterparty Agent'}</span><span>${isZh ? '匹配' : 'Match'}</span><span>Buy/$1K</span>`;
    } else if (state.market === 'preipo') {
      colHead.innerHTML = `<span>${isZh ? '票方 Agent · 底池' : 'Issuer Agent'}</span><span>${isZh ? '匹配' : 'Match'}</span><span>Buy / ${isZh ? '折价' : 'Disc'}</span>`;
    } else if (state.market === 'vault') {
      colHead.innerHTML = `<span>${isZh ? '机枪池 Agent 群' : 'Vault Swarm'}</span><span>${isZh ? '匹配' : 'Match'}</span><span>${isZh ? '进度/回报' : 'Fill/Est'}</span>`;
    } else {
      colHead.innerHTML = `<span>${isZh ? '区域节点 Agent' : 'Node Agent'}</span><span>${isZh ? '匹配' : 'Match'}</span><span>${isZh ? '档位/月量' : 'Tier/Vol'}</span>`;
    }
  }
}

function renderEmptySearchHtml() {
  const isZh = state.lang === 'zh';
  return `
    <div class="lk-empty-box">
      <div>${isZh ? `未找到匹配「${esc(state.boardQuery)}」的标的` : `No results for "${esc(state.boardQuery)}"`}</div>
      <button type="button" class="lk-mini-chip is-active" style="margin-top:8px;" data-lk-clear-search="1">${isZh ? '清空搜索词' : 'Clear search'}</button>
    </div>`;
}

function patchWatchlistList() {
  if (state.uiSurface === 'frontstage') { patchFrontstage(); return; }
  const listEl = document.getElementById('lkWlList');
  const footEl = document.getElementById('lkWlFoot');
  const col = document.getElementById('lkWatchlistCol');
  if (col) col.classList.toggle('is-open', state.mobileWlOpen);
  if (!listEl) return;

  const isZh = state.lang === 'zh';
  const q = state.boardQuery.trim().toLowerCase();
  const matchedSet = new Set(state.activeSwarm?.matchedIds || []);

  if (state.market === 'amm') {
    const items = state.projects
      .filter((p) => !q || `${p.name} ${p.domain} ${p.category}`.toLowerCase().includes(q))
      .map((p) => ({ p, pr: computePoolPricing(p, state.stressRatio), ag: computeAgentMatchScore(p, 'amm', state) }))
      .filter(({ ag }) => state.wlAgentFilter === 'all' || ag.agentStatus === state.wlAgentFilter);
    if (state.sortBy === 'yield') items.sort((a, b) => b.pr.yieldPct - a.pr.yieldPct);
    else if (state.sortBy === 'depth') items.sort((a, b) => b.pr.poolDepthUsd - a.pr.poolDepthUsd);
    else items.sort((a, b) => b.pr.rev30d - a.pr.rev30d);

    listEl.innerHTML = items.length
      ? items
          .map(({ p, pr, ag }) => {
            const stCls = ag.agentStatus.toLowerCase();
            return `
            <div class="lk-wl-row ${p.domain === state.selectedAmmDomain ? 'is-selected' : ''} ${matchedSet.has(p.domain) ? 'is-swarm-hit' : ''}" data-lk-pick-amm="${esc(p.domain)}">
              <div class="lk-wl-co">
                <span class="lk-ico-sm lk-tone-${esc(p.tone)} lk-agent-ico">
                  ${esc(p.code)}
                  <i class="lk-agent-dot is-${stCls}" title="${esc(ag.agentStatus)}"></i>
                </span>
                <div style="min-width:0;">
                  <div class="lk-wl-name">${esc(p.name)}</div>
                  <div class="lk-wl-sub num"><span class="lk-ag-pill is-${stCls}">${esc(ag.agentStatus)}</span> ${ag.latencyMs}ms · ${fmtCompact(pr.rev30d)}</div>
                </div>
              </div>
              <div class="lk-wl-match num" title="${isZh ? 'AI 匹配度' : 'AI Match Score'}"><b>${ag.score}</b></div>
              <div class="lk-wl-right">
                <div class="lk-wl-px num">${fmtUsd(pr.buyPer1000)}</div>
                <div class="lk-wl-meta num">+${pr.yieldPct}%</div>
              </div>
            </div>`;
          })
          .join('')
      : renderEmptySearchHtml();
  } else if (state.market === 'preipo') {
    const items = PREIPO_POOLS.filter((p) => !q || `${p.name} ${p.sector}`.toLowerCase().includes(q));
    listEl.innerHTML = items.length
      ? items
          .map((p) => {
            const s = computePreipoSnapshot(p, state.preipoOtcShockBps);
            const ag = computeAgentMatchScore(p, 'preipo', state);
            const stCls = ag.agentStatus.toLowerCase();
            const effBase = state.preipoBaseOverrides?.[p.id] ?? s.sellerBaseUsd;
            return `
              <div class="lk-wl-row ${p.id === state.selectedPreipoId ? 'is-selected' : ''} ${matchedSet.has(p.id) ? 'is-swarm-hit' : ''}" data-lk-pick-preipo="${esc(p.id)}">
                <div class="lk-wl-co">
                  <span class="lk-ico-sm lk-tone-${esc(p.tone)} lk-agent-ico">
                    ${esc(p.code)}
                    <i class="lk-agent-dot is-${stCls}"></i>
                  </span>
                  <div style="min-width:0;">
                    <div class="lk-wl-name">${esc(p.name)}</div>
                    <div class="lk-wl-sub num"><span class="lk-ag-pill is-${stCls}">${esc(ag.agentStatus)}</span> ${fmtCompact(effBase)} · ${s.bidAskBps}bps</div>
                  </div>
                </div>
                <div class="lk-wl-match num"><b>${ag.score}</b></div>
                <div class="lk-wl-right">
                  <div class="lk-wl-px num">$${s.buyPrice.toFixed(2)}</div>
                  <div class="lk-wl-meta num">${esc(s.discountPct)}</div>
                </div>
              </div>`;
          })
          .join('')
      : renderEmptySearchHtml();
  } else if (state.market === 'vault') {
    const items = AGENT_VAULTS.filter((v) => !q || `${v.nameZh} ${v.nameEn}`.toLowerCase().includes(q));
    listEl.innerHTML = items.length
      ? items
          .map((v) => {
            const s = computeVaultSnapshot(v, state.vaultContributions[v.id], state.vaultSimActivity[v.id]);
            const ag = computeAgentMatchScore(v, 'vault', state);
            const stCls = ag.agentStatus.toLowerCase();
            return `
              <div class="lk-wl-row ${v.id === state.selectedVaultId ? 'is-selected' : ''} ${matchedSet.has(v.id) ? 'is-swarm-hit' : ''}" data-lk-pick-vault="${esc(v.id)}">
                <div class="lk-wl-co">
                  <span class="lk-ico-sm lk-tone-${esc(v.tone)} lk-agent-ico">
                    ${esc(v.code)}
                    <i class="lk-agent-dot is-${stCls}"></i>
                  </span>
                  <div style="min-width:0;">
                    <div class="lk-wl-name">${esc(isZh ? v.nameZh : v.nameEn)}</div>
                    <div class="lk-wl-sub num"><span class="lk-ag-pill is-${stCls}">${s.totalAgents}A</span> ${fmtCompact(s.filledUsd)}/${fmtCompact(s.targetUsd)}</div>
                  </div>
                </div>
                <div class="lk-wl-match num"><b>${ag.score}</b></div>
                <div class="lk-wl-right">
                  <div class="lk-wl-px num">${s.progressPct}%</div>
                  <div class="lk-wl-meta num">${esc(v.estReturnPct)}</div>
                </div>
              </div>`;
          })
          .join('')
      : renderEmptySearchHtml();
  } else {
    const items = getAllNodes().filter((n) => !q || `${n.nameZh} ${n.nameEn} ${n.region}`.toLowerCase().includes(q));
    listEl.innerHTML = items.length
      ? items
          .map((n) => {
            const ag = computeAgentMatchScore(n, 'mcp', state);
            return `
            <div class="lk-wl-row ${n.id === state.selectedNodeId ? 'is-selected' : ''}" data-lk-pick-node="${esc(n.id)}">
              <div class="lk-wl-co">
                <span class="lk-ico-sm lk-tone-${esc(n.tone)} lk-agent-ico">
                  ${esc(n.code)}
                  <i class="lk-agent-dot is-quote"></i>
                </span>
                <div style="min-width:0;">
                  <div class="lk-wl-name">${esc(isZh ? n.nameZh : n.nameEn)}</div>
                  <div class="lk-wl-sub"><span class="lk-ag-pill is-quote">MCP</span> ${esc(n.region)}</div>
                </div>
              </div>
              <div class="lk-wl-match num"><b>${ag.score}</b></div>
              <div class="lk-wl-right">
                <div class="lk-wl-px num">${n.tierPct}%</div>
                <div class="lk-wl-meta num">${fmtCompact(n.volumeUsd)}</div>
              </div>
            </div>`;
          })
          .join('')
      : renderEmptySearchHtml();
  }

  if (footEl) {
    footEl.innerHTML = `
      <span class="num">${isZh ? '24h $4.82M · DEMO' : '24h $4.82M · DEMO'}</span>
      <button type="button" class="lk-faucet-btn" data-lk-open-issuer="1">+ ${isZh ? '资产上柜' : 'List Asset'}</button>`;
  }
}

function patchAssetHead() {
  const el = document.getElementById('lkAssetHead');
  if (!el) return;
  const isZh = state.lang === 'zh';

  if (state.market === 'amm') {
    const co = getSelectedAmm();
    if (!co) return;
    const pr = computePoolPricing(co, state.stressRatio);
    el.innerHTML = `
      <div class="lk-ah-left">
        <span class="lk-ico-md lk-tone-${esc(co.tone)}">${esc(co.code)}</span>
        <div>
          <div class="lk-ah-name">${esc(co.name)} <span class="lk-ah-sub">· ${esc(co.category)}</span></div>
          <div class="lk-ah-badges">
            <span class="lk-tag is-buy">✓ ${isZh ? 'Stripe/银行核验' : 'Verified Rev'}</span>
            <span class="lk-tag is-a2a">🔒 ${isZh ? '隐私托管' : 'Blind Escrow'}</span>
          </div>
        </div>
      </div>
      <div class="lk-ah-kpis">
        <div class="lk-kpi"><span class="k">${isZh ? 'Buy (每 $1,000)' : 'Buy / $1K'}</span><span class="v num is-buy">${fmtUsd(pr.buyPer1000)}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? 'Sell (每 $1,000)' : 'Sell / $1K'}</span><span class="v num is-sell">${fmtUsd(pr.sellPer1000)}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '有效月营收' : 'Eff. 30d Rev'}</span><span class="v num ${pr.ratio < 0.8 ? 'is-warn' : ''}">${fmtCompact(pr.rev30d)}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '预计回款周期' : 'Payback'}</span><span class="v num">${pr.t} ${isZh ? '个月' : 'mo'}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '到期净收益率' : 'Net Return'}</span><span class="v num is-buy">+${pr.yieldPct}%</span></div>
      </div>`;
    return;
  }

  if (state.market === 'preipo') {
    const p = computePreipoSnapshot(getSelectedPreipo(), state.preipoOtcShockBps);
    el.innerHTML = `
      <div class="lk-ah-left">
        <span class="lk-ico-md lk-tone-${esc(p.tone)}">${esc(p.code)}</span>
        <div>
          <div class="lk-ah-name">${esc(p.name)}</div>
          <div class="lk-ah-badges">
            <span class="lk-tag is-buy">✓ ${isZh ? '票方 ≥$500K 底池已锁' : '≥$500K Base Locked'}</span>
            <span class="lk-tag is-a2a">AIUSD MM 搬砖在线</span>
          </div>
        </div>
      </div>
      <div class="lk-ah-kpis">
        <div class="lk-kpi"><span class="k">Buy</span><span class="v num is-buy">$${p.buyPrice.toFixed(2)}</span></div>
        <div class="lk-kpi"><span class="k">Sell</span><span class="v num is-sell">$${p.sellPrice.toFixed(2)}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? 'Buy / Sell 点差' : 'Spread'}</span><span class="v num">${p.bidAskBps} bps</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '总池深度' : 'Depth'}</span><span class="v num">${fmtCompact(p.totalDepthUsd)}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '较上轮折价' : 'Discount'}</span><span class="v num is-buy">${esc(p.discountPct)}</span></div>
      </div>`;
    return;
  }

  if (state.market === 'vault') {
    const v = computeVaultSnapshot(getSelectedVault(), state.vaultContributions[state.selectedVaultId], state.vaultSimActivity[state.selectedVaultId]);
    el.innerHTML = `
      <div class="lk-ah-left">
        <span class="lk-ico-md lk-tone-${esc(v.tone)}">${esc(v.code)}</span>
        <div>
          <div class="lk-ah-name">${esc(isZh ? v.nameZh : v.nameEn)}</div>
          <div class="lk-ah-badges">
            <span class="lk-tag is-a2a">🔒 ${isZh ? '双分身隐身锁价' : 'Twin Blind Lock'}</span>
            <span class="lk-tag is-buy">${esc(isZh ? v.tenorZh : v.tenorEn)}</span>
          </div>
        </div>
      </div>
      <div class="lk-ah-kpis">
        <div class="lk-kpi"><span class="k">${isZh ? '目标规模' : 'Target'}</span><span class="v num">${fmtCompact(v.targetUsd)}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '已聚合进度' : 'Filled'}</span><span class="v num is-buy">${fmtCompact(v.filledUsd)} (${v.progressPct}%)</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '参与 Agent' : 'Agents'}</span><span class="v num">${v.totalAgents}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '预期回报' : 'Est. Yield'}</span><span class="v num is-buy">${esc(v.estReturnPct)}</span></div>
      </div>`;
    return;
  }

  const node = getSelectedNode();
  const calc = computeNodeYieldBreakdown(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct, node.businessMix);
  el.innerHTML = `
    <div class="lk-ah-left">
      <span class="lk-ico-md lk-tone-${esc(node.tone)}">${esc(node.code)}</span>
      <div>
        <div class="lk-ah-name">${esc(isZh ? node.nameZh : node.nameEn)}</div>
        <div class="lk-ah-badges">
          <span class="lk-tag is-a2a">AIUSD-MCP Open Spec</span>
          <span class="lk-tag is-buy">${isZh ? 'Gas $0.00 协议补贴' : '100% Gas Rebate'}</span>
        </div>
      </div>
    </div>
    <div class="lk-ah-kpis">
      <div class="lk-kpi"><span class="k">${isZh ? '模拟月量' : 'Est. Vol'}</span><span class="v num">${fmtCompact(calc.volumeUsd)}</span></div>
      <div class="lk-kpi"><span class="k">${isZh ? '激励档位' : 'Incentive'}</span><span class="v num is-buy">${calc.tierPct}%</span></div>
      <div class="lk-kpi"><span class="k">${isZh ? '预计月收益' : 'Monthly'}</span><span class="v num is-buy">${fmtUsd(calc.monthlyNodePayout)}</span></div>
      <div class="lk-kpi"><span class="k">${isZh ? '预计年化池' : 'Annualized'}</span><span class="v num">${fmtCompact(calc.annualNodePayout)}</span></div>
    </div>`;
}

function renderStageViewTabs() {
  const isZh = state.lang === 'zh';
  const isArena = state.stageView === 'arena';
  const evLabel =
    state.market === 'amm'
      ? (isZh ? 'P = qᵗ 曲线' : 'P = q^t Curve')
      : state.market === 'preipo'
        ? (isZh ? '三层底池 & 4 档盘口' : '3-Layer Depth & Book')
        : state.market === 'vault'
          ? (isZh ? '机枪池聚合环' : 'Vault Topology')
          : (isZh ? 'MCP 控制台 & 日韩节点' : 'MCP & Node Analytics');

  return `
    <div class="lk-stage-switcher">
      <div class="lk-sw-group">
        <button type="button" class="lk-sw-btn ${isArena ? 'is-active is-arena' : ''}" data-lk-stageview="arena">⚡ ${isZh ? 'Live A2A 博弈台' : 'Live A2A Arena'}</button>
        <button type="button" class="lk-sw-btn ${!isArena && (state.market !== 'amm' || state.ammChartView === 'curve') ? 'is-active' : ''}" data-lk-stageview="evidence">${isZh ? `📊 数学证据：${evLabel}` : `📊 Evidence: ${evLabel}`}</button>
        ${state.market === 'amm' ? `<button type="button" class="lk-sw-btn ${!isArena && state.ammChartView === 'waterfall' ? 'is-active' : ''}" data-lk-stageview="waterfall">🛡 ${isZh ? '20% 首损瀑布' : '20% Shield Waterfall'}</button>` : ''}
      </div>
      <span class="lk-sw-hint">${isArena ? (isZh ? '双分身实时盲谈 · 1 键切入底层数学证据' : 'Live Blind Twin Negotiation · 1-Click Proof') : (isZh ? '此视图正为当前 A2A 谈判提供实时数学证明' : 'Quantitative Proof for Active A2A Match')}</span>
    </div>`;
}

function patchStage() {
  if (state.uiSurface === 'frontstage') { patchFrontstage(); return; }
  const el = document.getElementById('lkStage');
  if (!el) return;
  const switcher = renderStageViewTabs();

  if (state.stageView === 'arena') {
    el.innerHTML = `${switcher}${renderA2AArena(state, helpers)}`;
    return;
  }

  let evidenceHtml = '';
  if (state.market === 'amm') {
    const co = getSelectedAmm();
    if (!co) return;
    evidenceHtml = renderAmmStage(co, state);
  } else if (state.market === 'preipo') {
    evidenceHtml = renderPreipoStage(getSelectedPreipo(), state);
  } else if (state.market === 'vault') {
    evidenceHtml = renderVaultStage(getSelectedVault(), state);
  } else {
    evidenceHtml = renderMcpStage(getSelectedNode(), state, getAllNodes());
  }
  el.innerHTML = `${switcher}<div class="lk-evidence-body">${evidenceHtml}</div>`;
}

function patchAmmLiveDuringSliderDrag() {
  const co = getSelectedAmm();
  if (!co) return;
  const pr = computePoolPricing(co, state.stressRatio);
  const isZh = state.lang === 'zh';
  const pctDisplay = Math.round(pr.ratio * 100);

  const slider = document.getElementById('lkStressSlider');
  if (slider) slider.style.setProperty('--pct', `${pctDisplay - 50}%`);

  const valLbl = document.getElementById('lkStressValLbl');
  if (valLbl) {
    valLbl.textContent = `${pctDisplay}%`;
    valLbl.classList.toggle('is-warn', pctDisplay < 80);
  }

  const fPill = document.getElementById('lkAmmFormulaPill');
  if (fPill) fPill.textContent = `P = ${pr.q}^${pr.t} = ${pr.buyRate.toFixed(3)}`;

  const sPill = document.getElementById('lkAmmStatusPill');
  if (sPill) {
    sPill.className = `lk-tag ${pr.riskState === 'NORMAL' ? 'is-buy' : 'is-warn'}`;
    sPill.textContent =
      pr.riskState === 'AI_RISK_PAUSE'
        ? isZh ? '⚠ AI 异常保护触发' : '⚠ AI Risk Pause'
        : pr.riskState === 'WATCH'
          ? isZh ? '折价扩大 · 监控中' : 'Watch · Wider Discount'
          : isZh ? '● AI 监控正常' : '● AI Watch Normal';
  }

  document.querySelectorAll('[data-lk-stress]').forEach((btn) => {
    const bv = Math.round(Number(btn.dataset.lkStress) * 100);
    btn.classList.toggle('is-warn', bv === 50 && pctDisplay === 50);
    btn.classList.toggle('is-active', bv !== 50 && bv === pctDisplay);
  });

  const svgWrap = document.querySelector('[data-lk-amm-svg-wrap="1"]');
  if (svgWrap) {
    svgWrap.innerHTML = state.ammChartView === 'waterfall' ? renderAmmWaterfallSvgOnly(co, state) : renderAmmCurveSvgOnly(co, state);
  }

  patchAssetHead();
  patchWatchlistList();
  patchTicketCalcOnly();
  if (state.benchTab === 'portfolio') patchBenchBody();
}

function patchBenchTabs() {
  const el = document.getElementById('lkBenchTabs');
  if (!el) return;
  const isZh = state.lang === 'zh';
  const openCnt = state.openOrders.filter((o) => o.status === 'OPEN' || o.status === 'PAUSED_RISK').length;
  const lockedCnt = state.pendingHoldbacks.filter((h) => h.status === 'LOCKED').length;
  const badgeCnt = state.positions.length + openCnt + lockedCnt;

  let rightSlot = '';
  if (state.benchTab === 'tape') {
    rightSlot = `
      <div class="lk-sort-group">
        <button type="button" class="lk-sort-btn ${state.tapeViewMode === 'blind' ? 'is-active' : ''}" data-lk-tapemode="blind">${isZh ? '隐私脱敏' : 'Blind View'}</button>
        <button type="button" class="lk-sort-btn ${state.tapeViewMode === 'hash' ? 'is-active' : ''}" data-lk-tapemode="hash">${isZh ? '链上哈希核验' : 'Hash Proof'}</button>
      </div>`;
  } else if (state.benchTab === 'portfolio') {
    rightSlot = `
      <div class="lk-sort-group">
        <button type="button" class="lk-sort-btn ${state.portfolioSubTab === 'positions' ? 'is-active' : ''}" data-lk-psub="positions">${isZh ? `持仓 (${state.positions.length})` : `Pos (${state.positions.length})`}</button>
        <button type="button" class="lk-sort-btn ${state.portfolioSubTab === 'open_orders' ? 'is-active' : ''}" data-lk-psub="open_orders">${isZh ? `委托挂单 (${openCnt})` : `Orders (${openCnt})`}</button>
        <button type="button" class="lk-sort-btn ${state.portfolioSubTab === 'holdbacks' ? 'is-active' : ''}" data-lk-psub="holdbacks">${isZh ? `45天锁定 (${lockedCnt})` : `45d (${lockedCnt})`}</button>
        <button type="button" class="lk-sort-btn ${state.portfolioSubTab === 'orders' ? 'is-active' : ''}" data-lk-psub="orders">${isZh ? `成交 (${state.orders.length})` : `Fills (${state.orders.length})`}</button>
      </div>`;
  } else {
    rightSlot = `<span class="lk-ah-sub num">● ${isZh ? '交互沙盒 (DEMO_SIMULATED)' : 'Sandbox (DEMO_SIMULATED)'}</span>`;
  }

  el.innerHTML = `
    <div class="lk-btab-list">
      <button type="button" class="lk-btab ${state.benchTab === 'copilot' ? 'is-active' : ''}" data-lk-btab="copilot">✦ ${isZh ? 'AI 副驾驶' : 'AI Copilot'}</button>
      <button type="button" class="lk-btab ${state.benchTab === 'tape' ? 'is-active' : ''}" data-lk-btab="tape">${isZh ? 'A2A 实时撮合流' : 'A2A Tape'}</button>
      <button type="button" class="lk-btab ${state.benchTab === 'portfolio' ? 'is-active' : ''}" data-lk-btab="portfolio">${isZh ? '我的持仓与账本' : 'Portfolio'} <span class="lk-cnt-pill">${badgeCnt}</span></button>
    </div>
    <div>${rightSlot}</div>`;
}

function renderCopilotWidget(msg) {
  const isZh = state.lang === 'zh';
  if (msg.widget === 'portfolio_stress_diag' && msg.diag) {
    return `
      <table class="lk-mini-tbl">
        <thead><tr><th>${isZh ? '压力情景' : 'Scenario'}</th><th>${isZh ? '即时 Sell 估值' : 'Mark Sell'}</th><th>${isZh ? '裸回撤' : 'Raw DD'}</th><th>${isZh ? '20% 首损吸收' : 'Loka 20%'}</th><th>${isZh ? '保护后净回撤' : 'Net DD'}</th><th>${isZh ? '风控态' : 'Gate'}</th></tr></thead>
        <tbody>
          ${msg.diag.scenarios
            .map(
              (s) => `
              <tr>
                <td><b>${esc(isZh ? s.labelZh : s.labelEn)}</b></td>
                <td class="num">${fmtUsd(s.totalSellVal)}</td>
                <td class="num" style="color:var(--sell-bright);">${s.rawDrawdownPct}%</td>
                <td class="num" style="color:var(--buy-bright);font-weight:700;">+${fmtUsd(s.totalLokaAbsorbed)}</td>
                <td class="num" style="color:${s.netDrawdownPct === 0 ? 'var(--buy-bright)' : 'var(--warn)'};font-weight:700;">${s.netDrawdownPct}%</td>
                <td><span class="lk-side-tag ${s.riskGate === 'NORMAL' ? 'is-buy' : 'is-sell'}">${esc(s.riskGate)}</span></td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>`;
  }

  if (msg.widget === 'formula_calc') {
    const t = Number((Math.max(1000, state.calcU) / Math.max(500, state.calcM)).toFixed(1));
    const q = clamp(state.calcQ, 0.90, 0.999);
    const buy = Math.round(1000 * Math.pow(q, t));
    const sell = Math.round(1000 * Math.min(0.90, Math.pow(q, 2 * t)));
    return `
      <div class="lk-calc-inline">
        <div class="lk-calc-f"><label>U (${isZh ? '未收总额' : 'Unpaid'})</label><input data-lk-calc="U" type="number" step="10000" value="${state.calcU}"/></div>
        <div class="lk-calc-f"><label>m (${isZh ? '月抽成' : 'Monthly'})</label><input data-lk-calc="m" type="number" step="1000" value="${state.calcM}"/></div>
        <div class="lk-calc-f"><label>q (${isZh ? '月折现' : 'Factor'})</label><input data-lk-calc="q" type="number" step="0.005" min="0.90" max="0.999" value="${state.calcQ}"/></div>
        <div style="display:flex;flex-direction:column;gap:4px;">
          <div class="num" id="lkCalcOut" style="font-size:11.5px;color:var(--buy-bright);font-weight:800;">t=${t}m · Buy $${buy} · Sell $${sell}</div>
          <label class="lk-inline-toggle"><input type="checkbox" data-lk-calc-pin="1" ${state.calcOverlayEnabled ? 'checked' : ''}/><span>${isZh ? '叠加标点到主曲线' : 'Pin on curve'}</span></label>
        </div>
      </div>`;
  }

  if (msg.widget === 'amm_top3' && Array.isArray(msg.rows)) {
    return `
      <table class="lk-mini-tbl">
        <thead><tr><th>${isZh ? '公司' : 'Asset'}</th><th>${isZh ? '月营收' : '30d Rev'}</th><th>${isZh ? '周期' : 'Term'}</th><th>Buy/$1K</th><th>${isZh ? '预计净收益' : 'Est. Gain'}</th><th></th></tr></thead>
        <tbody>
          ${msg.rows
            .map(
              (r) => `
              <tr>
                <td><b>${esc(r.name)}</b></td>
                <td class="num">${esc(r.mrr)}</td>
                <td class="num">${esc(r.t)}</td>
                <td class="num" style="color:var(--buy-bright);font-weight:700;">${esc(r.buyPer1000)}</td>
                <td class="num" style="color:var(--buy-bright);font-weight:700;">+${esc(r.netProfit)}</td>
                <td style="text-align:right;"><button type="button" class="lk-mini-chip is-active" data-lk-load-buy="${esc(r.domain)}|${r.faceEst}">${isZh ? '载入 Buy →' : 'Load Buy →'}</button></td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>`;
  }

  if (msg.widget === 'preipo_compare' && Array.isArray(msg.rows)) {
    return `
      <table class="lk-mini-tbl">
        <thead><tr><th>Pre-IPO</th><th>${isZh ? '票方底池' : 'Seller Base'}</th><th>${isZh ? '总深度' : 'Depth'}</th><th>Buy</th><th>Spread</th><th></th></tr></thead>
        <tbody>
          ${msg.rows
            .map(
              (r) => `
              <tr>
                <td><b>${esc(r.name)}</b></td>
                <td class="num" style="color:var(--buy-bright);">${esc(r.sellerBase)}</td>
                <td class="num">${esc(r.totalDepth)}</td>
                <td class="num">${esc(r.buy)}</td>
                <td class="num">${esc(r.spread)}</td>
                <td style="text-align:right;"><button type="button" class="lk-mini-chip" data-lk-jump-preipo="${esc(r.id)}">${isZh ? '盘口 →' : 'Book →'}</button></td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>`;
  }

  if (msg.widget === 'vault_list' && Array.isArray(msg.rows)) {
    return `
      <table class="lk-mini-tbl">
        <thead><tr><th>${isZh ? '机枪池' : 'Vault'}</th><th>${isZh ? '已聚合进度' : 'Progress'}</th><th>Agents</th><th>${isZh ? '回报' : 'Yield'}</th><th></th></tr></thead>
        <tbody>
          ${msg.rows
            .map(
              (r) => `
              <tr>
                <td><b>${esc(r.name)}</b></td>
                <td class="num" style="color:var(--buy-bright);">${esc(r.filled)}</td>
                <td class="num">${esc(r.agents)}</td>
                <td class="num">${esc(r.yieldStr)}</td>
                <td style="text-align:right;"><button type="button" class="lk-mini-chip" data-lk-jump-vault="${esc(r.id)}">${isZh ? '跟投 →' : 'Join →'}</button></td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>`;
  }
  return '';
}

function patchBenchBody() {
  if (state.uiSurface === 'frontstage') { patchFrontstage(); return; }
  const el = document.getElementById('lkBenchBody');
  if (!el) return;
  const isZh = state.lang === 'zh';

  if (state.benchTab === 'copilot') {
    const pillsByMarket = {
      amm: isZh
        ? ['诊断我的持仓抗压', 'Pingo 跌到 $880 自动买 $3,000', '$10K 最优配置', '复算 P = qᵗ 公式']
        : ['Diagnose my portfolio stress', 'Buy $3,000 Pingo below $880', 'Best $10K allocation', 'Verify P = q^t'],
      preipo: isZh
        ? ['对比 SpaceX 和 Databricks 底池', '打开票方 ≥$500K 上柜测算', '启动 90 秒路演剧本']
        : ['Compare SpaceX vs Databricks', 'Open Issuer ≥$500K Calc', 'Start 90s Pitch'],
      vault: isZh
        ? ['回放双分身隐私谈判', 'Telegram Agent 怎么跟单', '诊断我的持仓抗压']
        : ['Replay blind twin chat', 'How TG agents fill vaults', 'Diagnose portfolio stress'],
      mcp: isZh
        ? ['日韩节点激励测算', '演示 Codex / Telegram 接入', '清空对话']
        : ['JP/KR node yield model', 'Show Codex / Telegram MCP', 'Clear chat'],
    }[state.market];

    const feedHtml = state.messages
      .map((m) => {
        if (m.role === 'user') return `<div class="lk-msg is-user"><div class="lk-b-user">${esc(m.text)}</div></div>`;
        const actionsHtml =
          Array.isArray(m.actions) && m.actions.length
            ? `<div class="lk-ai-actions">${m.actions
                .map((a) => `<button type="button" class="lk-ai-act" data-lk-aiact="${esc(JSON.stringify(a))}">${esc(a.label)}</button>`)
                .join('')}</div>`
            : '';
        return `
          <div class="lk-msg is-ai">
            <div class="lk-b-ai">
              <div class="lk-b-ai-head"><span>✦ Loka A2A Copilot</span><span class="num" style="color:var(--ink-muted);">${esc(m.ts || '')}</span></div>
              <p class="lk-b-ai-text">${esc(m.text)}</p>
              ${renderCopilotWidget(m)}
              ${actionsHtml}
            </div>
          </div>`;
      })
      .join('');

    const existingFeed = document.getElementById('lkChatFeed');
    if (existingFeed) {
      existingFeed.innerHTML = feedHtml;
      existingFeed.scrollTop = existingFeed.scrollHeight;
      const pillBar = document.getElementById('lkCmdPills');
      if (pillBar) pillBar.innerHTML = pillsByMarket.map((q) => `<button type="button" class="lk-cmd-pill" data-lk-ask="${esc(q)}">${esc(q)}</button>`).join('');
      return;
    }

    el.innerHTML = `
      <div class="lk-chat-feed" id="lkChatFeed">${feedHtml}</div>
      <div class="lk-copilot-foot">
        <div class="lk-cmd-pills" id="lkCmdPills">
          ${pillsByMarket.map((q) => `<button type="button" class="lk-cmd-pill" data-lk-ask="${esc(q)}">${esc(q)}</button>`).join('')}
        </div>
        <form class="lk-cmd-bar" id="lkCopilotForm">
          <input id="lkCopilotInput" class="lk-cmd-input" type="text" placeholder="${isZh ? '输入指令（如：诊断持仓抗压 / Pingo 跌到 $880 自动买 $3,000 / 切亮色）…' : 'Ask or command (e.g. Diagnose stress / Buy $3,000 Pingo below $880)…'}" />
          <button type="submit" class="lk-cmd-send">${isZh ? '发送' : 'Run'}</button>
        </form>
      </div>`;
    const feed = document.getElementById('lkChatFeed');
    if (feed) feed.scrollTop = feed.scrollHeight;
    return;
  }

  if (state.benchTab === 'tape') {
    el.innerHTML = `
      <div class="lk-dense-wrap">
        <table class="lk-dense-tbl">
          <thead>
            <tr>
              <th>${isZh ? '时间' : 'Time'}</th>
              <th>${isZh ? '通道' : 'Rail'}</th>
              <th>${isZh ? '方向' : 'Side'}</th>
              <th>${isZh ? '标的' : 'Asset'}</th>
              <th>${state.tapeViewMode === 'blind' ? (isZh ? '隐私对手方' : 'Blind Counterparty') : (isZh ? '链上盲态哈希' : 'ZKP Hash')}</th>
              <th class="is-r">${isZh ? '金额' : 'Size'}</th>
              <th class="is-r">${isZh ? '报价 / 进度' : 'Quote'}</th>
              <th class="is-r">Gas</th>
            </tr>
          </thead>
          <tbody>
            ${state.tapeEvents
              .map((ev) => {
                const sideCls = ev.side === 'sell' ? 'is-sell' : ev.side === 'buy' ? 'is-buy' : 'is-a2a';
                return `
                  <tr class="${ev.isUser ? 'is-flash' : ''}" style="cursor:pointer;" data-lk-tape-jump="${esc(ev.market)}|${esc(ev.targetId)}">
                    <td class="num" style="color:var(--ink-muted);">${esc(ev.ts)}</td>
                    <td><span class="lk-tape-badge">${esc(ev.channel)}</span></td>
                    <td><span class="lk-side-tag ${sideCls}">${esc(ev.side)}</span></td>
                    <td><b>${esc(ev.assetName)}</b></td>
                    <td class="num" style="color:var(--ink-secondary);">${esc(state.tapeViewMode === 'blind' ? ev.actorBlind : ev.txHash)}</td>
                    <td class="is-r num">${fmtUsd(ev.amountUsd)}</td>
                    <td class="is-r num">${esc(ev.priceLabel)}</td>
                    <td class="is-r num" style="color:var(--buy-bright);">$0.00</td>
                  </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>`;
    return;
  }

  // PORTFOLIO TAB: Account Equity Strip + 4 Sub-Tabs
  const sum = computePortfolioSummary(state, state.projects);
  const equityStripHtml = `
    <div class="lk-equity-strip">
      <div class="lk-eq-cell"><span class="k">${isZh ? '总资产净值 Equity' : 'Total Equity'}</span><b class="v num">${fmtUsd(sum.equityUsd)}</b></div>
      <div class="lk-eq-cell"><span class="k">${isZh ? '可用 AIUSD' : 'Available'}</span><b class="v num">${fmtUsd(sum.availableUsd)}${sum.reservedOrdersUsd > 0 ? `<small> (+${fmtCompact(sum.reservedOrdersUsd)} 挂单)</small>` : ''}</b></div>
      <div class="lk-eq-cell"><span class="k">${isZh ? '持仓现值' : 'Mark Value'}</span><b class="v num">${fmtUsd(sum.positionsMarkUsd)}</b></div>
      <div class="lk-eq-cell"><span class="k">${isZh ? '45天待解锁' : '45d Locked'}</span><b class="v num">${fmtUsd(sum.lockedHoldbackUsd)}</b></div>
      <div class="lk-eq-cell"><span class="k">${isZh ? '预计到期净赚' : 'Est. Gain'}</span><b class="v num" style="color:var(--buy-bright);">${fmtSignedUsd(sum.estMaturityGainUsd)}</b></div>
      <div class="lk-eq-cell"><span class="k">${isZh ? '累计省下 Gas' : 'Gas Saved'}</span><b class="v num" style="color:var(--buy-bright);">${fmtUsd(sum.gasSavedUsd, 2)}</b></div>
      <div class="lk-eq-acts">
        <button type="button" class="lk-mini-chip" data-lk-export="csv" title="${isZh ? '导出安全 CSV 演示账单' : 'Export CSV'}">CSV</button>
        <button type="button" class="lk-mini-chip" data-lk-export="json" title="${isZh ? '导出 JSON 演示账单' : 'Export JSON'}">JSON</button>
        <button type="button" class="lk-mini-chip ${state.resetArmed ? 'is-warn' : ''}" data-lk-reset-sandbox="1">${state.resetArmed ? (isZh ? '确认重置?' : 'Confirm?') : (isZh ? '重置沙盒' : 'Reset')}</button>
      </div>
    </div>`;

  let bodyHtml = '';

  if (state.portfolioSubTab === 'positions') {
    if (!state.positions.length) {
      bodyHtml = `
        <div class="lk-empty-box">
          <div>${isZh ? '暂无持仓。点击右侧 <b>Buy</b>（或部署 <b>分身自动挂单</b>），这里将实时追踪持有到期净赚与即时 Sell 估值。' : 'No open positions. Execute a Buy or Twin Limit order on the right.'}</div>
          <button type="button" class="lk-mini-chip is-active" style="margin-top:8px;" data-lk-seed-demo-pos="1">${isZh ? '一键 Buy $1,000 Pingo 体验完整持仓闭环 →' : 'Quick Buy $1,000 Pingo Demo →'}</button>
        </div>`;
    } else {
      bodyHtml = `
        <div class="lk-dense-wrap">
          <table class="lk-dense-tbl">
            <thead>
              <tr>
                <th>${isZh ? '标的' : 'Asset'}</th>
                <th>${isZh ? '市场' : 'Market'}</th>
                <th class="is-r">${isZh ? '面值 / 份数' : 'Size'}</th>
                <th class="is-r">${isZh ? 'Buy 成本' : 'Buy Cost'}</th>
                <th class="is-r">${isZh ? '持有到期预计净赚' : 'Hold-to-Maturity Gain'}</th>
                <th class="is-r">${isZh ? '此刻提前 Sell 可得' : 'Instant Sell Value'}</th>
                <th class="is-r">${isZh ? '操作' : 'Action'}</th>
              </tr>
            </thead>
            <tbody>
              ${state.positions
                .map((pos) => {
                  let markVal = pos.costBasisUsd;
                  let maturityGain = 0;
                  let sizeStr = fmtUsd(pos.faceValue);
                  let canSell = true;
                  let nameDisplay = pos.assetName;

                  if (pos.market === 'amm') {
                    const co = state.projects.find((p) => p.domain === pos.assetId);
                    const pr = computePoolPricing(co || { mrr: 170000 }, state.stressRatio);
                    markVal = Math.round(pos.faceValue * pr.sellRate);
                    maturityGain = pos.faceValue - pos.costBasisUsd;
                    if (co) nameDisplay = co.name;
                  } else if (pos.market === 'preipo') {
                    const p = PREIPO_POOLS.find((x) => x.id === pos.assetId);
                    markVal = Math.round(pos.shares * (p ? p.sellPrice : 90));
                    maturityGain = p ? Math.round(pos.shares * p.otcRefPrice - pos.costBasisUsd) : 0;
                    sizeStr = `${Number(pos.shares).toFixed(2)} sh`;
                  } else {
                    canSell = false;
                    const v = AGENT_VAULTS.find((x) => x.id === pos.assetId);
                    if (v) {
                      nameDisplay = isZh ? v.nameZh : v.nameEn;
                      maturityGain = v.returnKind === 'apr' ? Math.round(pos.costBasisUsd * (v.estNumericPct / 100)) : Math.round(pos.costBasisUsd * (1 / (1 - v.estNumericPct / 100) - 1));
                    }
                  }
                  return `
                    <tr>
                      <td><b>${esc(nameDisplay)}</b></td>
                      <td><span class="lk-tape-badge">${esc(pos.market.toUpperCase())}</span></td>
                      <td class="is-r num">${sizeStr}</td>
                      <td class="is-r num">${fmtUsd(pos.costBasisUsd)}</td>
                      <td class="is-r num" style="color:var(--buy-bright);font-weight:700;">${fmtSignedUsd(maturityGain)}</td>
                      <td class="is-r num" title="${isZh ? '提前 Sell 按 q²ᵗ 定价防挤兑' : 'Early Sell priced at q²ᵗ'}">${fmtUsd(markVal)}</td>
                      <td class="is-r">
                        ${canSell ? `<button type="button" class="lk-mini-chip is-warn" data-lk-quick-sell="${esc(pos.assetKey)}">${isZh ? '一键 Sell' : 'Sell'}</button>` : `<span class="num" style="color:var(--a2a);">${isZh ? '托管拼单中' : 'Escrow'}</span>`}
                      </td>
                    </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>`;
    }
  } else if (state.portfolioSubTab === 'open_orders') {
    const active = state.openOrders.filter((o) => o.status === 'OPEN' || o.status === 'PAUSED_RISK');
    if (!active.length) {
      bodyHtml = `
        <div class="lk-empty-box">
          <div>${isZh ? '暂无活跃的分身自动挂单。在右侧 AMM 下单框切换「<b>分身自动挂单</b>」，设好目标折价后拖动营收滑块即可体验自动触价成交！' : 'No active Twin Limit orders. Switch right ticket to Twin Limit to place one.'}</div>
          <button type="button" class="lk-mini-chip is-active" style="margin-top:8px;" data-lk-ordermode="twin_limit">${isZh ? '切至分身自动挂单模式 →' : 'Switch to Twin Limit →'}</button>
        </div>`;
    } else {
      bodyHtml = `
        <div class="lk-dense-wrap">
          <table class="lk-dense-tbl">
            <thead>
              <tr>
                <th>${isZh ? '标的' : 'Asset'}</th>
                <th>${isZh ? '方向' : 'Side'}</th>
                <th class="is-r">${isZh ? '面值' : 'Face'}</th>
                <th class="is-r">${isZh ? '目标触发价' : 'Trigger'}</th>
                <th class="is-r">${isZh ? '当前市价' : 'Live'}</th>
                <th class="is-r">${isZh ? '冻结资金' : 'Reserved'}</th>
                <th>${isZh ? '状态' : 'Status'}</th>
                <th class="is-r">${isZh ? '操作' : 'Action'}</th>
              </tr>
            </thead>
            <tbody>
              ${active
                .map((o) => {
                  const co = state.projects.find((p) => p.domain === o.assetId);
                  const pr = computePoolPricing(co || { mrr: 170000 }, state.stressRatio);
                  const live = o.side === 'buy' ? pr.buyPer1000 : pr.sellPer1000;
                  return `
                    <tr>
                      <td><b>${esc(o.assetName)}</b></td>
                      <td><span class="lk-side-tag ${o.side === 'buy' ? 'is-buy' : 'is-sell'}">${o.side}</span></td>
                      <td class="is-r num">${fmtUsd(o.faceValue)}</td>
                      <td class="is-r num" style="color:var(--a2a-cyan);font-weight:700;">${o.triggerOp === 'LTE' ? '≤' : '≥'} $${o.triggerPer1000}</td>
                      <td class="is-r num">$${live}</td>
                      <td class="is-r num">${o.reservedAiusd > 0 ? fmtUsd(o.reservedAiusd) : '—'}</td>
                      <td><span class="lk-side-tag ${o.status === 'PAUSED_RISK' ? 'is-sell' : 'is-a2a'}">${o.status === 'PAUSED_RISK' ? (isZh ? '风控暂挂' : 'PAUSED') : 'OPEN'}</span></td>
                      <td class="is-r">
                        ${o.status === 'PAUSED_RISK' ? `<button type="button" class="lk-mini-chip is-active" data-lk-force-twin="${esc(o.id)}">${isZh ? '试算成交' : 'Sim Fill'}</button> ` : ''}
                        <button type="button" class="lk-mini-chip is-warn" data-lk-cancel-order="${esc(o.id)}">${isZh ? '撤单' : 'Cancel'}</button>
                      </td>
                    </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>`;
    }
  } else if (state.portfolioSubTab === 'holdbacks') {
    const explainer = `<div class="lk-hold-note">${isZh ? '🛡 <b>为什么有 45 天 15% 锁定？</b>提前 Sell 时 85% 立即入账 AIUSD；剩余 15% 仅用于覆盖源头 Stripe/银行 45 天退款拒付观察期，保护流动池不穿仓，无争议到期自动释放。' : '🛡 <b>Why 15% 45d holdback?</b> 85% settles instantly; 15% covers source Stripe/bank chargeback window and releases automatically.'}</div>`;
    if (!state.pendingHoldbacks.length) {
      bodyHtml = `${explainer}<div class="lk-empty-box">${isZh ? '暂无 45 天锁定尾款。对 AMM 持仓执行一次 <b>Sell</b> 即可在此追踪并一键模拟到期解锁。' : 'No 45d holdbacks yet. Sell an AMM position to test.'}</div>`;
    } else {
      bodyHtml = `
        ${explainer}
        <div class="lk-dense-wrap">
          <table class="lk-dense-tbl">
            <thead><tr><th>ID</th><th>${isZh ? '标的' : 'Asset'}</th><th class="is-r">${isZh ? '15% 锁定尾款' : '15% Hold'}</th><th>${isZh ? '状态' : 'Status'}</th><th class="is-r">${isZh ? '演示验证' : 'Action'}</th></tr></thead>
            <tbody>
              ${state.pendingHoldbacks
                .map(
                  (h) => `
                  <tr>
                    <td class="num">${esc(h.id)}</td>
                    <td><b>${esc(h.assetName)}</b></td>
                    <td class="is-r num" style="color:var(--buy-bright);font-weight:700;">${fmtUsd(h.amountAiusd)} AIUSD</td>
                    <td><span class="lk-side-tag ${h.status === 'UNLOCKED' ? 'is-buy' : 'is-a2a'}">${h.status === 'UNLOCKED' ? (isZh ? '已结清入账' : 'Settled') : (isZh ? '第 1/45 天观察期' : 'Day 1/45 Locked')}</span></td>
                    <td class="is-r">${h.status === 'LOCKED' ? `<button type="button" class="lk-mini-chip is-active" data-lk-unlock-hold="${esc(h.id)}">${isZh ? '模拟 45 天到期解锁 →' : 'Sim 45d Unlock →'}</button>` : '✓'}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>`;
    }
  } else {
    if (!state.orders.length) {
      bodyHtml = `<div class="lk-empty-box">${isZh ? '暂无成交记录。执行任意 Buy / Sell 后，点击行可展开盲态凭证详情。' : 'No fills yet.'}</div>`;
    } else {
      bodyHtml = `
        <div class="lk-dense-wrap">
          <table class="lk-dense-tbl">
            <thead><tr><th>${isZh ? '时间' : 'Time'}</th><th>${isZh ? '方向' : 'Side'}</th><th>${isZh ? '标的' : 'Asset'}</th><th class="is-r">${isZh ? 'AIUSD 变动' : 'Flow'}</th><th>${isZh ? '盲态哈希 (点击展开)' : 'Proof (Click)'}</th><th class="is-r">Gas</th></tr></thead>
            <tbody>
              ${state.orders
                .slice(0, 30)
                .map((o) => {
                  const exp = state.expandedOrderId === o.id;
                  return `
                    <tr style="cursor:pointer;" data-lk-order-expand="${esc(o.id)}">
                      <td class="num" style="color:var(--ink-muted);">${esc(o.ts)}</td>
                      <td><span class="lk-side-tag ${o.side === 'sell' ? 'is-sell' : o.side === 'buy' ? 'is-buy' : 'is-a2a'}">${esc(o.side)}</span></td>
                      <td><b>${esc(o.assetName)}</b></td>
                      <td class="is-r num" style="color:${o.aiusdDelta >= 0 ? 'var(--buy-bright)' : 'var(--ink-primary)'};font-weight:700;">${fmtSignedUsd(o.aiusdDelta)}</td>
                      <td class="num" style="color:var(--ink-muted);">${esc(o.txHash)} · ${esc(o.orderType || 'MARKET')}</td>
                      <td class="is-r num" style="color:var(--buy-bright);">$0.00</td>
                    </tr>
                    ${
                      exp
                        ? `<tr class="lk-order-detail"><td colspan="6"><div class="lk-od-card num">ID: ${esc(o.id)} · Mode: DEMO_SIMULATED (receipt_issued: false) · ZKP: ${o.zkpPrivate ? 'BLIND_MASKED' : 'STANDARD'} · Gas Saved: ${fmtUsd(o.gasSavedUsd || 0, 2)} · Hash: ${esc(o.txHash)}</div></td></tr>`
                        : ''
                    }`;
                })
                .join('')}
            </tbody>
          </table>
        </div>`;
    }
  }

  el.innerHTML = `${equityStripHtml}${bodyHtml}`;
}

/* ============================================================
 * RIGHT EXECUTION TICKET (AMM Market/Twin Limit, Pre-IPO, Vault Strategy, Node Dual Mode)
 * ============================================================ */

function renderTwinMandateCard() {
  const isZh = state.lang === 'zh';
  const m = state.mandate || DEFAULT_MANDATE;
  const isAuto = state.agentMode === 'autopilot';
  const activeGuards = state.openOrders.filter((o) => o.status === 'OPEN' || o.status === 'PAUSED_RISK');
  const editKey = state.mandateEditKey;

  let editorHtml = '';
  if (editKey === 'cap') {
    editorHtml = `
      <div class="lk-mandate-editor">
        <span>${isZh ? '单笔风控上限' : 'Max Cap / Tx'} <b class="num">${fmtUsd(m.maxPerTradeUsd)}</b></span>
        <input type="range" min="1000" max="50000" step="1000" value="${m.maxPerTradeUsd}" data-lk-mandate-slider="maxPerTradeUsd" />
      </div>`;
  } else if (editKey === 'yield') {
    editorHtml = `
      <div class="lk-mandate-editor">
        <span>${isZh ? '最低回报/折价门槛' : 'Min Return / Disc'} <b class="num">${m.minDiscountOrAprPct}%</b></span>
        <input type="range" min="5" max="30" step="1" value="${m.minDiscountOrAprPct}" data-lk-mandate-slider="minDiscountOrAprPct" />
      </div>`;
  }

  return `
    <div class="lk-mandate-card ${isAuto ? 'is-auto' : ''}">
      <div class="lk-mc-top">
        <div class="lk-mc-id">
          <span class="lk-mc-dot ${isAuto ? 'is-auto' : ''}"></span>
          <b>My-Twin #0x7e4a</b>
        </div>
        <div class="lk-mc-mode">
          <button type="button" class="lk-mc-mbtn ${!isAuto ? 'is-on' : ''}" data-lk-set-mode="copilot">${isZh ? 'Copilot' : 'Copilot'}</button>
          <button type="button" class="lk-mc-mbtn ${isAuto ? 'is-on is-auto' : ''}" data-lk-set-mode="autopilot">⚡ Auto</button>
          ${isAuto ? `<button type="button" class="lk-mc-kill" data-lk-killswitch="1" title="${isZh ? '紧急急停' : 'Kill-Switch'}">■ ${isZh ? '急停' : 'Stop'}</button>` : ''}
        </div>
      </div>
      <div class="lk-mc-chips">
        <button type="button" class="lk-mc-chip ${editKey === 'cap' ? 'is-open' : ''}" data-lk-mandate-edit="cap">${isZh ? '单笔' : 'Cap'} ≤${fmtCompact(m.maxPerTradeUsd)}</button>
        <button type="button" class="lk-mc-chip ${editKey === 'yield' ? 'is-open' : ''}" data-lk-mandate-edit="yield">${isZh ? '回报' : 'Min'} ≥${m.minDiscountOrAprPct}%</button>
        <button type="button" class="lk-mc-chip ${m.autoPauseDrop40 ? 'is-locked' : ''}" data-lk-mandate-toggle="autoPauseDrop40">${m.autoPauseDrop40 ? '🛡 -40% 停盘 ON' : '🛡 停盘 OFF'}</button>
        <span class="lk-mc-chip is-iron" title="${isZh ? 'Pre-IPO 强制硬门槛，不可调低' : 'Immutable Pre-IPO Base Gate'}">🔒 底池≥$500K</span>
      </div>
      ${editorHtml}
      ${isAuto ? `<div class="lk-mc-auto-note">⚡ ${isZh ? `Auto-Pilot 巡航中 (${state.autoPilotFilledCount}/${m.maxAutoSessionTrades} 笔) · 护栏内自动盲谈成交` : `Auto-Pilot armed (${state.autoPilotFilledCount}/${m.maxAutoSessionTrades})`}</div>` : ''}
      ${activeGuards.length ? `<div class="lk-mc-guards"><span>● ${isZh ? `${activeGuards.length} 枚后台值守分身在线` : `${activeGuards.length} Active Watchdogs`}</span><button type="button" class="lk-faucet-btn" data-lk-goto-guards="1">${isZh ? '查看 →' : 'View →'}</button></div>` : ''}
    </div>`;
}

function patchTicket() {
  if (state.uiSurface === 'frontstage') { patchFrontstage(); return; }
  const el = document.getElementById('lkTicketCol');
  if (!el) return;
  const isZh = state.lang === 'zh';
  const mandateCardHtml = renderTwinMandateCard();

  // 1. LOCAL NODE DUAL-MODE YIELD SIMULATOR
  if (state.market === 'mcp') {
    const node = getSelectedNode();
    const calc = computeNodeYieldBreakdown(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct, node.businessMix);
    const fxVal = node.fxRate > 1 ? `≈ ${(calc.monthlyNodePayout * node.fxRate).toLocaleString('en-US', { maximumFractionDigits: 0 })} ${node.fxCode}` : '';

    el.innerHTML = `${mandateCardHtml}
      <div class="lk-tk-head">
        <div class="lk-tk-asset">
          <span class="lk-ico-md lk-tone-${esc(node.tone)}">${esc(node.code)}</span>
          <div style="min-width:0;">
            <div class="lk-tk-title">${esc(isZh ? node.nameZh : node.nameEn)}</div>
            <div class="lk-tk-sub">${esc(node.region)} · ${esc(isZh ? node.statusZh : node.statusEn)}</div>
          </div>
        </div>
        <span class="lk-tag is-a2a">MCP</span>
      </div>

      <div class="lk-side-seg">
        <button type="button" class="lk-side-btn ${state.nodeCalcMode === 'volume' ? 'is-buy-on' : ''}" data-lk-ncmode="volume">${isZh ? '按月交易量' : 'By Volume'}</button>
        <button type="button" class="lk-side-btn ${state.nodeCalcMode === 'community' ? 'is-a2a-on' : ''}" data-lk-ncmode="community">${isZh ? '按社区人数' : 'By Members'}</button>
      </div>

      ${
        state.nodeCalcMode === 'volume'
          ? `
            <div class="lk-input-well">
              <div class="lk-well-top">
                <span>${isZh ? '月引入交易量' : 'Monthly Local Volume'}</span>
                <b class="num" style="color:var(--buy-bright);" id="lkNodeVolLbl">${fmtCompact(calc.volumeUsd)}</b>
              </div>
              <input id="lkNodeVolSlider" class="lk-range-full" style="--pct:${Math.round(((calc.volumeUsd - 1_000_000) / 19_000_000) * 100)}%" type="range" min="1000000" max="20000000" step="500000" value="${calc.volumeUsd}"/>
              <div class="lk-pct-row">
                ${[2000000, 5000000, 10000000, 20000000].map((v) => `<button type="button" class="lk-pct-btn ${calc.volumeUsd === v ? 'is-active' : ''}" data-lk-nodevol="${v}">${fmtCompact(v)}</button>`).join('')}
              </div>
            </div>`
          : `
            <div class="lk-input-well">
              <div class="lk-well-top"><span>${isZh ? '活跃交易人数 × 人均月额' : 'Members × Avg Monthly Vol'}</span><b class="num" style="color:var(--buy-bright);" id="lkNodeVolLbl">${fmtCompact(calc.volumeUsd)}</b></div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div class="lk-calc-f"><label>${isZh ? '活跃人数' : 'Members'}</label><input id="lkNodeMemIn" type="number" step="50" min="50" max="2000" value="${state.nodeMembers}"/></div>
                <div class="lk-calc-f"><label>${isZh ? '人均月额 ($)' : 'Avg Vol ($)'}</label><input id="lkNodeAvgIn" type="number" step="1000" min="1000" max="20000" value="${state.nodeAvgVolPerMember}"/></div>
              </div>
            </div>`
      }

      <div class="lk-input-well">
        <div class="lk-well-top"><span>${isZh ? '节点协议费激励档位 (40%–50%)' : 'Protocol Fee Incentive (40%-50%)'}</span><b class="num" style="color:var(--buy-bright);">${calc.tierPct}%</b></div>
        <div class="lk-pct-row" style="grid-template-columns:repeat(3,1fr);">
          ${[40, 45, 50].map((p) => `<button type="button" class="lk-pct-btn ${calc.tierPct === p ? 'is-active' : ''}" data-lk-nodetier="${p}">${p}%</button>`).join('')}
        </div>
      </div>

      <div class="lk-receipt" id="lkTicketReceipt">
        <div class="lk-r-line is-hero">
          <span>${isZh ? '节点预计月收益' : 'Est. Monthly Pool'}</span>
          <b class="num">${fmtUsd(calc.monthlyNodePayout)} AIUSD</b>
        </div>
        ${fxVal ? `<div class="lk-r-line"><span>${isZh ? `本地币参考 (${node.fxCode})` : `Ref (${node.fxCode})`}</span><b class="num">${fxVal}</b></div>` : ''}
        <div class="lk-r-line"><span>${isZh ? '预计年化节点激励池' : 'Annualized'}</span><b class="num is-buy">${fmtUsd(calc.annualNodePayout)}</b></div>
        <div class="lk-r-line"><span>${isZh ? '社区用户 Gas 补贴' : 'User Gas Cost'}</span><b class="is-buy">${isZh ? '$0.00（协议金库出资）' : '$0.00 (Treasury)'}</b></div>
        <div class="lk-r-line"><span>${isZh ? '结算通道' : 'Settlement'}</span><b class="num">AIUSD · MCP T+0</b></div>
      </div>

      <div class="lk-tk-sticky-foot">
        <button type="button" class="lk-cta is-buy" data-lk-node-apply="1">${isZh ? '申请成为本地节点 (JP/KR/SG) →' : 'Apply as Local Node →'}</button>
        <div class="lk-tk-foot">${isZh ? '首发标的均带核验月收或 ≥$500K 底池 · 补贴金库独立出资不扣节点激励' : 'Treasury funds user gas rebates separately · 0 deduction from node incentives'}</div>
      </div>`;
    return;
  }

  // 2. AGENT VAULT BIG-DEAL + STRATEGY CONFIG TICKET
  if (state.market === 'vault') {
    const v = computeVaultSnapshot(getSelectedVault(), state.vaultContributions[state.selectedVaultId], state.vaultSimActivity[state.selectedVaultId]);
    const amt = Math.max(1000, Number(state.vaultAmtUsd) || 10000);
    const exceedsRem = amt > v.remainingUsd && v.remainingUsd > 0;
    const strat = state.vaultStrategies[v.id];
    const minThr = Number(state.vaultStratDraft.minThreshold) || v.defaultMinThreshold;
    const thrPass = v.estNumericPct >= minThr;

    el.innerHTML = `${mandateCardHtml}
      <div class="lk-tk-head">
        <div class="lk-tk-asset">
          <span class="lk-ico-md lk-tone-${esc(v.tone)}">${esc(v.code)}</span>
          <div style="min-width:0;">
            <div class="lk-tk-title">${esc(isZh ? v.nameZh : v.nameEn)}</div>
            <div class="lk-tk-sub">${esc(isZh ? v.tenorZh : v.tenorEn)}</div>
          </div>
        </div>
        <button type="button" class="lk-zkp-switch ${state.zkpPrivate ? '' : 'is-off'}" data-lk-zkp="1">🔒 ZKP</button>
      </div>

      <div class="lk-side-seg">
        <button type="button" class="lk-side-btn ${state.vaultChannel === 'direct' ? 'is-buy-on' : ''}" data-lk-vch="direct">${isZh ? '链上机枪池直投' : 'On-Chain Vault'}</button>
        <button type="button" class="lk-side-btn ${state.vaultChannel === 'telegram' ? 'is-a2a-on' : ''}" data-lk-vch="telegram">${isZh ? 'TG Agent 跟单' : 'TG Agent'}</button>
      </div>

      <div class="lk-bal-row">
        <span>${isZh ? '可用余额' : 'Available'}</span>
        <span><b class="lk-bal-val num">${fmtUsd(state.wallet.aiusdBalance)} AIUSD</b> · <button type="button" class="lk-faucet-btn" data-lk-faucet="1">+$25K</button></span>
      </div>

      <!-- Collapsible Agent Strategy Guard -->
      <div class="lk-strat-box">
        <button type="button" class="lk-strat-toggle" data-lk-vstrat-toggle="1">
          <span>⚙ ${isZh ? '自动跟单策略风控' : 'Agent Strategy Guard'}</span>
          <span class="num" style="color:${thrPass ? 'var(--buy-bright)' : 'var(--warn)'};">${thrPass ? '✓ PASS' : '⚠ 门槛拦截'} ${state.vaultStratOpen ? '▴' : '▾'}</span>
        </button>
        ${
          state.vaultStratOpen
            ? `
              <div class="lk-strat-grid">
                <div class="lk-calc-f">
                  <label>${isZh ? '单笔上限 ($)' : 'Max Cap ($)'}</label>
                  <input type="number" step="5000" min="1000" data-lk-vstrat-in="maxPerVaultUsd" value="${state.vaultStratDraft.maxPerVaultUsd}"/>
                </div>
                <div class="lk-calc-f">
                  <label>${v.returnKind === 'discount' ? (isZh ? '最低折价保护 (%)' : 'Min Disc (%)') : (isZh ? '最低年化门槛 (%)' : 'Min APR (%)')}</label>
                  <input type="number" step="${v.thresholdRange.step}" min="${v.thresholdRange.min}" max="${v.thresholdRange.max}" data-lk-vstrat-in="minThreshold" value="${minThr}"/>
                </div>
              </div>
              <div class="lk-strat-note">${state.vaultChannel === 'telegram' ? (isZh ? 'TG 路由 @loka_twin_bot · 满额自动推送清算单' : 'TG @loka_twin_bot · Auto-notify on fill') : (isZh ? '链上滑点保护 15bps · 72h 未满自动退回' : 'On-chain 15bps guard · 72h auto-refund')}</div>`
            : ''
        }
      </div>

      ${strat ? `<div class="lk-picked-pill num"><span>✓ ${isZh ? '策略已激活' : 'Active'} ${esc(strat.strategyId)} · ${esc(strat.blindHash)}</span></div>` : ''}

      <form id="lkOrderForm" style="display:flex;flex-direction:column;gap:9px;">
        <div class="lk-input-well">
          <div class="lk-well-top">
            <span>${isZh ? '跟投金额' : 'Allocation'}</span>
            <span class="num">${isZh ? '剩余可投' : 'Remaining'} ${fmtCompact(v.remainingUsd)}</span>
          </div>
          <div class="lk-well-row">
            <span class="lk-well-pre">$</span>
            <input id="lkAmountInput" class="lk-well-num" type="number" min="1000" step="1000" value="${amt}"/>
            <span class="lk-well-unit">AIUSD</span>
          </div>
          <div class="lk-pct-row">
            ${[5000, 10000, 25000, 50000].map((x) => `<button type="button" class="lk-pct-btn ${amt === x ? 'is-active' : ''}" data-lk-amt="${x}">${fmtCompact(x)}</button>`).join('')}
          </div>
        </div>

        ${
          exceedsRem
            ? `<div class="lk-tk-warn">${isZh ? `超出剩余可投额 ${fmtUsd(v.remainingUsd)}` : `Exceeds remaining ${fmtUsd(v.remainingUsd)}`} · <button type="button" class="lk-faucet-btn" data-lk-amt="${v.remainingUsd}">${isZh ? '按剩余额填入' : 'Fill Max'}</button></div>`
            : ''
        }

        <div class="lk-receipt" id="lkTicketReceipt">${buildTicketReceiptHtml()}</div>

        <div class="lk-tk-sticky-foot">
          <button type="submit" class="lk-cta is-buy" id="lkOrderCta" ${v.readyToSettle ? 'disabled' : ''}>${v.readyToSettle ? (isZh ? '该池已 100% 满额交割' : 'Vault 100% Filled') : buildTicketCtaLabel()}</button>
          <div class="lk-tk-foot">${state.zkpPrivate ? (isZh ? 'ZKP 隐身托管 · 满额前零身份泄露 · DEMO_SIMULATED' : 'ZKP Blind Escrow · Zero Pre-Fill Leak') : (isZh ? '⚠ 演示对照：公开视图（建议开启 ZKP 隐私保护）' : '⚠ Standard view (ZKP recommended)')}</div>
        </div>
      </form>`;
    return;
  }

  // 3. AMM OR PRE-IPO BUY / SELL TICKET
  const isPreipo = state.market === 'preipo';
  const asset = isPreipo ? computePreipoSnapshot(getSelectedPreipo(), state.preipoOtcShockBps) : getSelectedAmm();
  if (!asset) return;
  const pr = isPreipo ? null : computePoolPricing(asset, state.stressRatio);
  const assetKey = isPreipo ? `preipo:${asset.id}` : `amm:${asset.domain}`;
  const heldPos = state.positions.find((p) => p.assetKey === assetKey);
  const currentAmt = isPreipo ? state.preipoQtyUsd : state.faceValue;
  const isTwinMode = !isPreipo && state.orderMode === 'twin_limit';

  // Empty-Position Guidance Card when user switches to Sell without holding this asset
  const showEmptySellGuide = state.side === 'sell' && !heldPos;

  // Dynamic Twin Limit Trigger Info
  let twinPanelHtml = '';
  if (isTwinMode && !showEmptySellGuide) {
    const targetPx = state.side === 'buy' ? state.limitTargetBuyPer1000 : state.limitTargetSellPer1000;
    const op = state.side === 'buy' ? 'LTE' : targetPx >= pr.sellPer1000 ? 'GTE' : 'LTE';
    const solved = solveTwinTriggerStress(asset, state.side, targetPx, op);
    const rawPresets = [
      Math.max(520, pr.buyPer1000 - 15),
      Math.max(520, pr.buyPer1000 - 30),
      Math.max(520, computePoolPricing(asset, 0.80).buyPer1000),
      Math.max(520, computePoolPricing(asset, 0.70).buyPer1000),
    ].filter((px) => px < pr.buyPer1000);
    const presets = [...new Set(rawPresets)].sort((a, b) => b - a);
    const yieldVal = buyPer1000ToYieldPct(targetPx);

    twinPanelHtml = `
      <div class="lk-input-well" style="border-color:var(--a2a-border);">
        <div class="lk-well-top">
          <span>${state.side === 'buy' ? (isZh ? '分身自动 Buy 触发条件' : 'Twin Auto-Buy Trigger') : (isZh ? '分身自动 Sell 触发价 (≤$900)' : 'Twin Auto-Sell Trigger')}</span>
          ${
            state.side === 'buy'
              ? `<div class="lk-sort-group">
                   <button type="button" class="lk-sort-btn ${state.limitInputMode === 'price' ? 'is-active' : ''}" data-lk-limitmode="price">$</button>
                   <button type="button" class="lk-sort-btn ${state.limitInputMode === 'yield' ? 'is-active' : ''}" data-lk-limitmode="yield">%</button>
                 </div>`
              : `<span class="num">${op === 'GTE' ? (isZh ? '回弹止盈 ≥' : 'Take Profit ≥') : (isZh ? '回撤止损 ≤' : 'Stop ≤')}</span>`
          }
        </div>
        <div class="lk-well-row">
          <span class="lk-well-pre">${state.limitInputMode === 'yield' && state.side === 'buy' ? '≥' : state.side === 'buy' ? '≤$' : '$'}</span>
          <input id="lkLimitTargetInput" class="lk-well-num" type="number" step="${state.limitInputMode === 'yield' ? '0.5' : '5'}" value="${state.limitInputMode === 'yield' && state.side === 'buy' ? yieldVal : targetPx}"/>
          <span class="lk-well-unit">${state.limitInputMode === 'yield' && state.side === 'buy' ? '%' : '/$1K'}</span>
        </div>
        ${
          state.side === 'buy'
            ? `<div class="lk-pct-row" style="grid-template-columns:repeat(${Math.max(1, presets.length)},1fr);">
                 ${presets.map((px) => `<button type="button" class="lk-pct-btn ${targetPx === px ? 'is-active' : ''}" data-lk-limit-preset="${px}">≤$${px}</button>`).join('')}
               </div>`
            : ''
        }
        <div class="lk-strat-note" id="lkTwinHint">
          ${
            solved.reachable
              ? isZh
                ? `拖动上方营收滑块至 ${op === 'LTE' ? '≤' : '≥'} <b>${solved.estStressPct}%</b> 时，分身自动为您成交！${solved.isPauseBand ? ' (进入 AI 保护带)' : ''}`
                : `Drag stress slider to ${op === 'LTE' ? '≤' : '≥'} <b>${solved.estStressPct}%</b> to auto-fill!`
              : isZh
                ? '目标价超出 50%–150% 营收压力滑块范围，请调近现价以便体验触发。'
                : 'Target outside 50%-150% stress slider range.'
          }
        </div>
      </div>`;
  }

  // Yield Benchmark Micro-Card (Buy mode on AMM)
  let benchmarkHtml = '';
  if (!isPreipo && state.side === 'buy') {
    const bm = computeYieldBenchmark(asset, state.stressRatio, currentAmt, isTwinMode ? state.limitTargetBuyPer1000 : null);
    benchmarkHtml = `
      <div class="lk-yield-cmp" id="lkYieldCmp">
        <div class="lk-yc-row">
          <span>${isZh ? 'Loka AMM 预计净赚' : 'Loka AMM Est.'}</span>
          <b class="num is-buy">+${fmtUsd(bm.lokaGain)} (${bm.lokaApyPct}% APY)</b>
        </div>
        <div class="lk-yc-row">
          <span>${isZh ? '同期活期美元 (~4.5%)' : 'USD Savings (~4.5%)'}</span>
          <span class="num">+${fmtUsd(bm.bankGain)} · <b style="color:var(--buy-bright);">${isZh ? `多赚 +${fmtUsd(bm.excessGain)} (${bm.multiple}×)` : `+${fmtUsd(bm.excessGain)} (${bm.multiple}x)`}</b></span>
        </div>
      </div>`;
  }

  const activePreLim = isPreipo && state.selectedPreipoLimit && state.selectedPreipoLimit.poolId === asset.id && state.selectedPreipoLimit.side === state.side ? state.selectedPreipoLimit : null;
  const pickedLimitHtml = activePreLim
    ? `<div class="lk-picked-pill num"><span>${isZh ? '已选盘口' : 'Book'}: ${activePreLim.side.toUpperCase()} L${activePreLim.level} · $${activePreLim.price.toFixed(2)}</span><button type="button" class="lk-tape-ctrl" data-lk-ob-clear="1">× ${isZh ? '最优' : 'BBO'}</button></div>`
    : '';

  const rateLabel = isPreipo
    ? `$${(activePreLim ? activePreLim.price : state.side === 'buy' ? asset.buyPrice : asset.sellPrice).toFixed(2)}/sh`
    : state.side === 'buy'
      ? `Buy = ${pr.buyRate.toFixed(3)}`
      : `Sell = ${pr.sellRate.toFixed(3)}`;

  el.innerHTML = `${mandateCardHtml}
    <div class="lk-tk-head">
      <div class="lk-tk-asset">
        <span class="lk-ico-md lk-tone-${esc(asset.tone)}">${esc(asset.code)}</span>
        <div style="min-width:0;">
          <div class="lk-tk-title">${esc(asset.name)}</div>
          <div class="lk-tk-sub num">${isPreipo ? `Spread ${asset.bidAskBps}bps · ${esc(asset.discountPct)}` : `${fmtCompact(pr.rev30d)}/mo · ${pr.t}m`}</div>
        </div>
      </div>
      <button type="button" class="lk-zkp-switch ${state.zkpPrivate ? '' : 'is-off'}" data-lk-zkp="1" title="${isZh ? '切换 ZKP 隐身隐私模式' : 'Toggle ZKP Privacy'}">🔒 ZKP</button>
    </div>

    <div class="lk-side-seg">
      <button type="button" class="lk-side-btn ${state.side === 'buy' ? 'is-buy-on' : ''}" data-lk-side="buy">Buy</button>
      <button type="button" class="lk-side-btn ${state.side === 'sell' ? 'is-sell-on' : ''}" data-lk-side="sell">Sell</button>
    </div>

    ${
      !isPreipo
        ? `<div class="lk-mode-seg">
             <button type="button" class="lk-mode-btn ${!isTwinMode ? 'is-active' : ''}" data-lk-ordermode="market">${isZh ? '市价秒成' : 'Instant Market'}</button>
             <button type="button" class="lk-mode-btn ${isTwinMode ? 'is-twin-on' : ''}" data-lk-ordermode="twin_limit">✦ ${isZh ? '分身自动挂单' : 'Twin Auto-Limit'}</button>
           </div>`
        : ''
    }

    <div class="lk-bal-row">
      <span>${state.side === 'buy' ? (isZh ? '可用 AIUSD' : 'Available') : (isZh ? '当前可 Sell 持仓' : 'Held Position')}</span>
      <span>
        <b class="lk-bal-val num">
          ${
            state.side === 'buy'
              ? `${fmtUsd(state.wallet.aiusdBalance)} AIUSD`
              : heldPos
                ? isPreipo
                  ? `${heldPos.shares.toFixed(2)} sh (${fmtUsd(heldPos.shares * asset.sellPrice)})`
                  : `${fmtUsd(heldPos.faceValue)} ${isZh ? '面值' : 'Face'}`
                : isZh ? '暂无持仓' : '$0 Held'
          }
        </b>
        ${state.side === 'buy' ? ` · <button type="button" class="lk-faucet-btn" data-lk-faucet="1">+$25K</button>` : ''}
      </span>
    </div>

    ${!isPreipo && pr.riskState === 'AI_RISK_PAUSE' ? `<div class="lk-tk-warn" id="lkAmmWarnBanner">⚠ ${isZh ? '当前处于营收腰斩压力测试：实盘环境 AI 已触发停盘保护防挤兑；演示沙盒仍允许试算折价成交。' : 'Stress test active: live AI halt triggers here; sandbox allows simulated pricing.'}</div>` : '<div id="lkAmmWarnBanner"></div>'}

    ${
      showEmptySellGuide
        ? `
          <div class="lk-empty-sell-card">
            <h4>${isZh ? `尚未持有 ${esc(asset.name)}` : `No ${esc(asset.name)} position yet`}</h4>
            <p>${isZh ? '先 Buy 一笔即可体验随时 Sell 回池子（85% 即时到账 AIUSD + 15% 45 天观察期结清）。' : 'Buy a position first to test instant Sell back to the pool (85% instant + 15% 45d).'}</p>
            <button type="button" class="lk-cta is-buy" style="height:38px;" data-lk-side="buy">${isZh ? '切回 Buy 体验首单 →' : 'Switch to Buy →'}</button>
            <button type="button" class="lk-mini-chip" style="margin-top:6px;width:100%;" data-lk-seed-demo-pos="1">${isZh ? '或直接建仓 $1,000 演示仓位' : 'Or quick-buy $1,000 demo position'}</button>
          </div>`
        : `
          ${pickedLimitHtml}
          <form id="lkOrderForm" style="display:flex;flex-direction:column;gap:9px;">
            ${twinPanelHtml}
            <div class="lk-input-well">
              <div class="lk-well-top">
                <span>${isPreipo ? (state.side === 'buy' ? 'Buy Amount' : 'Sell Amount') : state.side === 'buy' ? (isZh ? 'Buy 面值（到期收回）' : 'Buy Face Value') : (isZh ? 'Sell 面值（随时 Sell 回池子）' : 'Sell Face Value')}</span>
                <span class="num">${rateLabel}</span>
              </div>
              <div class="lk-well-row">
                <span class="lk-well-pre">$</span>
                <input id="lkAmountInput" class="lk-well-num" type="number" min="100" step="100" value="${Math.round(currentAmt)}"/>
                <span class="lk-well-unit">AIUSD</span>
              </div>
              <div class="lk-pct-row">
                ${[25, 50, 75, 100].map((pct) => `<button type="button" class="lk-pct-btn" data-lk-pct="${pct}">${pct === 100 ? 'MAX' : `${pct}%`}</button>`).join('')}
              </div>
            </div>

            <div class="lk-receipt" id="lkTicketReceipt">${buildTicketReceiptHtml()}</div>
            ${benchmarkHtml}

            <div class="lk-tk-sticky-foot">
              <button type="submit" class="lk-cta ${isTwinMode ? 'is-twin' : state.side === 'buy' ? 'is-buy' : 'is-sell'}" id="lkOrderCta">${buildTicketCtaLabel()}</button>
              <div class="lk-tk-foot">
                ${
                  !state.zkpPrivate
                    ? isZh ? '⚠ 演示对照：公开视图（建议开启 ZKP 隐私保护）' : '⚠ Standard view (ZKP recommended)'
                    : isPreipo
                      ? isZh ? '票方 ≥$500K 硬锁防假货 · 三方 MM 搬砖 · DEMO_SIMULATED' : '≥$500K Seller Pool · 3P MM Arb · DEMO_SIMULATED'
                      : isZh ? 'Loka 20% 首损保护 · AI 异常停盘 · Gas 全额补贴' : 'Loka 20% Shield · AI Risk Halt · 100% Gas Rebated'
                }
              </div>
            </div>
          </form>`
    }`;
}

function buildTicketReceiptHtml() {
  const isZh = state.lang === 'zh';
  const zkpLine = `<div class="lk-r-line"><span>${isZh ? '隐私模式' : 'Privacy'}</span><b style="color:${state.zkpPrivate ? 'var(--a2a)' : 'var(--warn)'};">${state.zkpPrivate ? (isZh ? 'ZKP 双盲隐匿' : 'ZKP Blind') : (isZh ? '公开对照模式' : 'Standard')}</b></div>`;

  if (state.market === 'vault') {
    const v = computeVaultSnapshot(getSelectedVault(), state.vaultContributions[state.selectedVaultId], state.vaultSimActivity[state.selectedVaultId]);
    const amt = Math.max(1000, Number(state.vaultAmtUsd) || 10000);
    return `
      <div class="lk-r-line is-hero"><span>${isZh ? '投入资金' : 'Deposit'}</span><b class="num">${fmtUsd(amt)} AIUSD</b></div>
      <div class="lk-r-line"><span>${isZh ? '预期回报 / 折价' : 'Est. Yield'}</span><b class="num is-buy">${esc(v.estReturnPct)}</b></div>
      ${zkpLine}
      <div class="lk-r-line"><span>${isZh ? 'Gas & 基础费' : 'Gas & Base'}</span><b class="num is-buy"><span class="lk-strike">$4.20</span>$0.00</b></div>`;
  }

  if (state.market === 'preipo') {
    const p = computePreipoSnapshot(getSelectedPreipo(), state.preipoOtcShockBps);
    const amt = Math.max(100, Number(state.preipoQtyUsd) || 5000);
    const lim = state.selectedPreipoLimit && state.selectedPreipoLimit.poolId === p.id && state.selectedPreipoLimit.side === state.side ? state.selectedPreipoLimit : null;
    const px = lim ? lim.price : state.side === 'buy' ? p.buyPrice : p.sellPrice;
    const shares = (amt / px).toFixed(2);
    return `
      <div class="lk-r-line is-hero ${state.side === 'sell' ? 'is-sell' : ''}">
        <span>${state.side === 'buy' ? (isZh ? '预计获得份数' : 'Est. Shares') : (isZh ? '立即到账 AIUSD' : 'Instant Proceeds')}</span>
        <b class="num">${state.side === 'buy' ? `${shares} sh` : fmtUsd(amt)}</b>
      </div>
      <div class="lk-r-line"><span>${isZh ? '成交单价 / 份数' : 'Exec Price / Qty'}</span><b class="num">$${px.toFixed(2)} · ${shares} sh</b></div>
      <div class="lk-r-line"><span>${isZh ? '票方硬锁底池' : 'Seller Base'}</span><b class="num is-buy">${fmtCompact(p.sellerBaseUsd)} (≥$500K)</b></div>
      ${zkpLine}
      <div class="lk-r-line"><span>${isZh ? 'Gas & 基础费' : 'Gas & Base'}</span><b class="num is-buy"><span class="lk-strike">$3.10</span>$0.00</b></div>`;
  }

  const co = getSelectedAmm();
  if (!co) return '';
  const pr = computePoolPricing(co, state.stressRatio);
  const face = Math.max(100, Number(state.faceValue) || 5000);
  const isTwin = state.orderMode === 'twin_limit';

  if (state.side === 'buy') {
    const rate = isTwin ? clamp(state.limitTargetBuyPer1000 / 1000, 0.5, 0.999) : pr.buyRate;
    const payNow = Math.round(face * rate);
    const gain = face - payNow;
    return `
      <div class="lk-r-line is-hero"><span>${isTwin ? (isZh ? '挂单预冻结资金' : 'Reserved AIUSD') : (isZh ? '今日实付' : 'Pay Today')}</span><b class="num">${fmtUsd(payNow)} AIUSD</b></div>
      <div class="lk-r-line"><span>${isZh ? '到期收回 / 净收益' : 'Maturity / Net Gain'}</span><b class="num is-buy">${fmtUsd(face)} (+${fmtUsd(gain)})</b></div>
      ${zkpLine}
      <div class="lk-r-line"><span>${isZh ? 'Gas & 基础费' : 'Gas & Base'}</span><b class="num is-buy"><span class="lk-strike">$2.85</span>$0.00</b></div>`;
  }

  const rate = isTwin ? clamp(state.limitTargetSellPer1000 / 1000, 0.4, 0.9) : pr.sellRate;
  const sellTotal = Math.round(face * rate);
  const now85 = Math.round(sellTotal * 0.85);
  const hold15 = sellTotal - now85;
  return `
    <div class="lk-r-line is-hero is-sell"><span>${isZh ? '立即可提（85%）' : 'Instant (85%)'}</span><b class="num">${fmtUsd(now85)} AIUSD</b></div>
    <div class="lk-split-bar" title="85% Instant / 15% 45d Holdback"><span style="width:85%;background:var(--buy);"></span><span style="width:15%;background:var(--a2a-cyan);"></span></div>
    <div class="lk-r-line"><span>${isZh ? '45 天观察期结清（15%）' : '45d Holdback (15%)'}</span><b class="num">${fmtUsd(hold15)} AIUSD</b></div>
    ${zkpLine}
    <div class="lk-r-line"><span>${isZh ? 'Gas & 基础费' : 'Gas & Base'}</span><b class="num is-buy"><span class="lk-strike">$2.40</span>$0.00</b></div>`;
}

function buildTicketCtaLabel() {
  const isZh = state.lang === 'zh';
  if (state.market === 'vault') {
    const amt = Math.max(1000, Number(state.vaultAmtUsd) || 10000);
    return state.vaultChannel === 'telegram'
      ? isZh ? `派 TG Agent 跟投 ${fmtUsd(amt)}` : `Dispatch TG Agent · ${fmtUsd(amt)}`
      : isZh ? `加入机枪池 · ${fmtUsd(amt)} AIUSD` : `Join Vault · ${fmtUsd(amt)}`;
  }
  if (state.market === 'preipo') {
    const amt = Math.max(100, Number(state.preipoQtyUsd) || 5000);
    return `${state.side === 'buy' ? 'Buy' : 'Sell'} · ${fmtUsd(amt)} AIUSD`;
  }
  const co = getSelectedAmm();
  if (!co) return 'Buy';
  const pr = computePoolPricing(co, state.stressRatio);
  const face = Math.max(100, Number(state.faceValue) || 5000);
  if (state.orderMode === 'twin_limit') {
    const px = state.side === 'buy' ? state.limitTargetBuyPer1000 : state.limitTargetSellPer1000;
    return isZh ? `部署分身挂单 · ${state.side === 'buy' ? 'Buy ≤' : 'Sell'} $${px}` : `Place Twin Limit · $${px}`;
  }
  if (state.side === 'buy') {
    const pay = fmtUsd(Math.round(face * pr.buyRate));
    return state.agentMode === 'autopilot'
      ? (isZh ? `⚡ 授权分身 Buy ${co.name} · ${pay}` : `⚡ Auto-Buy ${co.name} · ${pay}`)
      : (isZh ? `✦ 派分身谈判并 Buy ${co.name} · ${pay}` : `✦ Twin Negotiate & Buy ${co.name} · ${pay}`);
  }
  const now85 = Math.round(Math.round(face * pr.sellRate) * 0.85);
  return isZh ? `✦ 派分身 Sell ${co.name} · 立得 ${fmtUsd(now85)}` : `✦ Twin Sell ${co.name} · Get ${fmtUsd(now85)}`;
}

function patchTicketCalcOnly() {
  if (state.uiSurface === 'frontstage') {
    patchFrontstage();
    return;
  }
  const rec = document.getElementById('lkTicketReceipt');
  const cta = document.getElementById('lkOrderCta');
  if (rec) rec.innerHTML = buildTicketReceiptHtml();
  if (cta) cta.textContent = buildTicketCtaLabel();
  if (state.market === 'amm' && state.side === 'buy') {
    const co = getSelectedAmm();
    const cmp = document.getElementById('lkYieldCmp');
    if (co && cmp) {
      const bm = computeYieldBenchmark(co, state.stressRatio, state.faceValue, state.orderMode === 'twin_limit' ? state.limitTargetBuyPer1000 : null);
      const isZh = state.lang === 'zh';
      cmp.innerHTML = `
        <div class="lk-yc-row"><span>${isZh ? 'Loka AMM 预计净赚' : 'Loka AMM Est.'}</span><b class="num is-buy">+${fmtUsd(bm.lokaGain)} (${bm.lokaApyPct}% APY)</b></div>
        <div class="lk-yc-row"><span>${isZh ? '同期活期美元 (~4.5%)' : 'USD Savings (~4.5%)'}</span><span class="num">+${fmtUsd(bm.bankGain)} · <b style="color:var(--buy-bright);">${isZh ? `多赚 +${fmtUsd(bm.excessGain)} (${bm.multiple}×)` : `+${fmtUsd(bm.excessGain)} (${bm.multiple}x)`}</b></span></div>`;
    }
  }
  // Sync AI_RISK_PAUSE banner without rebuilding ticket inputs
  const warnEl = document.getElementById('lkAmmWarnBanner');
  if (warnEl && state.market === 'amm') {
    const co = getSelectedAmm();
    const pr = co ? computePoolPricing(co, state.stressRatio) : null;
    if (pr && pr.riskState === 'AI_RISK_PAUSE') {
      warnEl.className = 'lk-tk-warn';
      warnEl.textContent = state.lang === 'zh'
        ? '⚠ 当前处于营收腰斩压力测试：实盘环境 AI 已触发停盘保护防挤兑；演示沙盒仍允许试算折价成交。'
        : '⚠ Stress test active: live AI halt triggers here; sandbox allows simulated pricing.';
    } else {
      warnEl.className = '';
      warnEl.textContent = '';
    }
  }
}

function patchMobileBar() {
  const el = document.getElementById('lkMobileBar');
  if (!el) return;
  const isZh = state.lang === 'zh';
  el.innerHTML = `
    <button type="button" class="lk-cta is-buy" style="height:38px;" data-lk-mobile-trade="buy">${isZh ? 'Buy 下单' : 'Buy'}</button>
    <button type="button" class="lk-cta is-sell" style="height:38px;" data-lk-mobile-trade="sell">${isZh ? 'Sell 平仓' : 'Sell'}</button>`;
}

function patchOverlays() {
  const wtHost = document.getElementById('lkWalkthroughHost');
  if (wtHost) wtHost.innerHTML = renderWalkthroughBar(state);
  const mHost = document.getElementById('lkModalHost');
  if (mHost) mHost.innerHTML = renderModalHost(state, helpers);
}

function patchAll() {
  applyTheme();
  if (state.uiSurface === 'frontstage') {
    patchFrontstage();
    patchOverlays();
    return;
  }
  patchFrontstage();
  patchTopbar();
  patchOmnibar();
  patchWatchlistHeader();
  patchWatchlistList();
  patchAssetHead();
  patchStage();
  patchBenchTabs();
  patchBenchBody();
  patchTicket();
  patchMcpRail();
  patchMobileBar();
  patchOverlays();
}

/* ============================================================
 * REAL EXECUTION LEDGER (BUY / SELL / TWIN LIMIT / VAULT / MCP)
 * ============================================================ */

function bumpNodeGasDelta(nodeId, gasUsd) {
  const id = nodeId || state.selectedNodeId || 'jp-tokyo';
  const cur = state.nodeGasDeltas[id] || { extraUsedUsd: 0, extraTxCount: 0 };
  state.nodeGasDeltas[id] = { extraUsedUsd: cur.extraUsedUsd + gasUsd, extraTxCount: cur.extraTxCount + 1 };
}

function upsertAmmPosition(co, face, payUsd, buyRate) {
  const assetKey = `amm:${co.domain}`;
  const ex = state.positions.find((p) => p.assetKey === assetKey);
  if (ex) {
    ex.faceValue += face;
    ex.costBasisUsd += payUsd;
    ex.entryBuyRate = ex.costBasisUsd / ex.faceValue;
  } else {
    state.positions.unshift({
      assetKey,
      market: 'amm',
      assetId: co.domain,
      assetName: co.name,
      faceValue: face,
      shares: 0,
      costBasisUsd: payUsd,
      entryBuyRate: buyRate,
      openedAt: Date.now(),
    });
  }
}

function executeAmmOrder(co, side, faceRaw, sourceChannel = 'YOU', gasNodeId = null) {
  const isZh = state.lang === 'zh';
  const pr = computePoolPricing(co, state.stressRatio);
  const face = Math.max(100, Math.round(Number(faceRaw) || 1000));
  const assetKey = `amm:${co.domain}`;
  const txHash = shortHash(`amm:${side}:${co.domain}:${face}:${Date.now()}`);
  const ordId = `ORD-${Date.now().toString(36).slice(-5).toUpperCase()}`;

  if (side === 'buy') {
    const payNow = Math.round(face * pr.buyRate);
    if (payNow > state.wallet.aiusdBalance) {
      showToast(isZh ? `AIUSD 余额不足（需 ${fmtUsd(payNow)}），点击右上角余额领 +$25,000` : `Insufficient AIUSD (need ${fmtUsd(payNow)}).`, 'warn');
      return { ok: false, code: -32002, reason: 'INSUFFICIENT_AIUSD', hint: `Need ${payNow} AIUSD.` };
    }
    state.wallet.aiusdBalance -= payNow;
    state.wallet.gasRebateSavedUsd += 2.85;
    bumpNodeGasDelta(gasNodeId || state.selectedNodeId, 2.85);
    upsertAmmPosition(co, face, payNow, pr.buyRate);

    state.orders.unshift({
      id: ordId,
      ts: nowTimeStr(),
      timestampIso: new Date().toISOString(),
      market: 'amm',
      assetId: co.domain,
      assetName: co.name,
      side: 'buy',
      orderType: 'MARKET',
      channel: sourceChannel,
      aiusdDelta: -payNow,
      gasSavedUsd: 2.85,
      zkpPrivate: state.zkpPrivate,
      txHash,
      mode: 'DEMO_SIMULATED',
      receiptIssued: false,
    });

    pushTapeEvent({
      id: `u-${Date.now()}`,
      ts: nowTimeStr(),
      channel: sourceChannel,
      side: 'buy',
      market: 'amm',
      targetId: co.domain,
      assetName: co.name,
      actorBlind: state.zkpPrivate ? (sourceChannel === 'MCP' ? 'Your MCP Agent' : 'Your ZKP Twin') : 'Public Wallet #Demo',
      txHash,
      amountUsd: payNow,
      priceLabel: pr.buyRate.toFixed(3),
      summaryZh: `${sourceChannel === 'MCP' ? 'MCP Agent' : '你的分身'} · Buy ${co.name} 面值 ${fmtUsd(face)} (付 ${fmtUsd(payNow)}) · Gas $0`,
      summaryEn: `${sourceChannel === 'MCP' ? 'MCP Agent' : 'Your Twin'} · Buy ${co.name} ${fmtUsd(face)} (Paid ${fmtUsd(payNow)}) · Gas $0`,
      isUser: true,
    });

    showToast(isZh ? `Buy 成功 · ${co.name} 面值 ${fmtUsd(face)}（实付 ${fmtUsd(payNow)} · 省 Gas $2.85）` : `Bought ${fmtUsd(face)} ${co.name} for ${fmtUsd(payNow)}`);
    emitMcpTrace('aiusd_trade', sourceChannel === 'MCP' ? 'SETTLER' : 'MY_TWIN', { side: 'buy', market: 'amm', asset_id: co.domain, face_value: face }, { status: 'FILLED', paid_aiusd: payNow, gas_fee_aiusd: 0, tx_hash: txHash }, true, co.name, 16);
    savePersisted();
    flashBalance(false);
    return { ok: true, txHash, assetName: co.name, synced: true };
  }

  // SELL (strict check against held position minus locked sell limit orders)
  const pos = state.positions.find((p) => p.assetKey === assetKey);
  const lockedSell = state.openOrders
    .filter((o) => (o.status === 'OPEN' || o.status === 'PAUSED_RISK') && o.side === 'sell' && o.assetId === co.domain)
    .reduce((s, o) => s + Number(o.faceValue || 0), 0);
  const freeFace = pos ? Math.max(0, pos.faceValue - lockedSell) : 0;

  if (!pos || freeFace <= 0) {
    showToast(isZh ? `当前无可卖持仓 ${co.name}，请先 Buy 建仓` : `No free ${co.name} position to Sell.`, 'warn');
    return { ok: false, code: -32001, reason: 'INSUFFICIENT_POSITION', hint: `Buy ${co.name} before calling Sell.` };
  }
  if (face > freeFace) {
    showToast(isZh ? `Sell 面值 ${fmtUsd(face)} 超过可用持仓 ${fmtUsd(freeFace)}，请调低金额` : `Amount exceeds held ${fmtUsd(freeFace)}.`, 'warn');
    return { ok: false, code: -32001, reason: 'EXCEEDS_HELD_POSITION', hint: `Max free face value is ${freeFace}.` };
  }

  const sellTotal = Math.round(face * pr.sellRate);
  const now85 = Math.round(sellTotal * 0.85);
  const hold15 = sellTotal - now85;

  if (face >= pos.faceValue) {
    state.positions = state.positions.filter((p) => p.assetKey !== assetKey);
  } else {
    const costSold = Math.round(pos.costBasisUsd * (face / pos.faceValue));
    pos.faceValue -= face;
    pos.costBasisUsd = Math.max(0, pos.costBasisUsd - costSold);
  }

  state.wallet.aiusdBalance += now85;
  state.wallet.gasRebateSavedUsd += 2.40;
  bumpNodeGasDelta(gasNodeId || state.selectedNodeId, 2.40);
  state.pendingHoldbacks.unshift({
    id: `HLD-${Date.now().toString(36).slice(-5).toUpperCase()}`,
    assetId: co.domain,
    assetName: co.name,
    amountAiusd: hold15,
    status: 'LOCKED',
    createdAt: Date.now(),
    unlockAt: Date.now() + 45 * 86400_000,
  });
  state.orders.unshift({
    id: ordId,
    ts: nowTimeStr(),
    timestampIso: new Date().toISOString(),
    market: 'amm',
    assetId: co.domain,
    assetName: co.name,
    side: 'sell',
    orderType: 'MARKET',
    channel: sourceChannel,
    aiusdDelta: now85,
    gasSavedUsd: 2.40,
    zkpPrivate: state.zkpPrivate,
    txHash,
    mode: 'DEMO_SIMULATED',
    receiptIssued: false,
  });

  pushTapeEvent({
    id: `u-${Date.now()}`,
    ts: nowTimeStr(),
    channel: sourceChannel,
    side: 'sell',
    market: 'amm',
    targetId: co.domain,
    assetName: co.name,
    actorBlind: state.zkpPrivate ? 'Your ZKP Twin' : 'Public Wallet #Demo',
    txHash,
    amountUsd: now85,
    priceLabel: pr.sellRate.toFixed(3),
    summaryZh: `你的分身 · Sell ${co.name} 立得 ${fmtUsd(now85)} (85%) + ${fmtUsd(hold15)} 锁定 45 天`,
    summaryEn: `Your Twin · Sell ${co.name} +${fmtUsd(now85)} instant + ${fmtUsd(hold15)} 45d`,
    isUser: true,
  });

  showToast(isZh ? `Sell 成功 · 85% (${fmtUsd(now85)}) 已入账，15% (${fmtUsd(hold15)}) 进入 45 天锁定` : `Sold · +${fmtUsd(now85)} settled + ${fmtUsd(hold15)} 45d holdback`);
  savePersisted();
  flashBalance(true);
  return { ok: true, txHash, assetName: co.name, synced: true };
}

function createTwinLimitOrder(co, side, faceRaw, targetPer1000Raw) {
  const isZh = state.lang === 'zh';
  const pr = computePoolPricing(co, state.stressRatio);
  const face = Math.max(100, Math.round(Number(faceRaw) || 5000));
  const targetPx = side === 'sell' ? clamp(Math.round(targetPer1000Raw), 400, 900) : clamp(Math.round(targetPer1000Raw), 500, 999);

  if (side === 'buy') {
    if (targetPx >= pr.buyPer1000) {
      showToast(isZh ? `目标价 $${targetPx} 已优于或等于现价 $${pr.buyPer1000}，请直接用「市价秒成」` : `Target $${targetPx} already marketable vs $${pr.buyPer1000}.`, 'warn');
      return false;
    }
    const reservedUsd = Math.round(face * (targetPx / 1000));
    if (reservedUsd > state.wallet.aiusdBalance) {
      showToast(isZh ? `可用 AIUSD 不足预冻结 ${fmtUsd(reservedUsd)}，请先领测试币` : `Insufficient AIUSD to reserve ${fmtUsd(reservedUsd)}.`, 'warn');
      return false;
    }
    state.wallet.aiusdBalance -= reservedUsd;
    state.openOrders.unshift({
      id: `TWN-${Date.now().toString(36).slice(-5).toUpperCase()}`,
      orderType: 'TWIN_LIMIT',
      market: 'amm',
      assetId: co.domain,
      assetName: co.name,
      side: 'buy',
      triggerOp: 'LTE',
      faceValue: face,
      triggerPer1000: targetPx,
      reservedAiusd: reservedUsd,
      riskGuardEnabled: true,
      status: 'OPEN',
      createdAt: Date.now(),
      zkpPrivate: state.zkpPrivate,
      mode: 'DEMO_SIMULATED',
    });
    savePersisted();
    showToast(isZh ? `分身挂单已部署 · 拖动上方营收滑块触发 Buy ≤ $${targetPx}` : `Twin Limit deployed · Drag stress slider to trigger Buy ≤ $${targetPx}`);
    flashBalance(false);
    return true;
  }

  // Sell Twin Limit
  const pos = state.positions.find((p) => p.assetKey === `amm:${co.domain}`);
  const locked = state.openOrders
    .filter((o) => (o.status === 'OPEN' || o.status === 'PAUSED_RISK') && o.side === 'sell' && o.assetId === co.domain)
    .reduce((s, o) => s + Number(o.faceValue || 0), 0);
  const free = pos ? Math.max(0, pos.faceValue - locked) : 0;
  if (face > free) {
    showToast(isZh ? `可挂单持仓仅 ${fmtUsd(free)}，无法挂 ${fmtUsd(face)}` : `Only ${fmtUsd(free)} free to place Sell limit.`, 'warn');
    return false;
  }
  const op = targetPx >= pr.sellPer1000 ? 'GTE' : 'LTE';
  state.openOrders.unshift({
    id: `TWN-${Date.now().toString(36).slice(-5).toUpperCase()}`,
    orderType: 'TWIN_LIMIT',
    market: 'amm',
    assetId: co.domain,
    assetName: co.name,
    side: 'sell',
    triggerOp: op,
    faceValue: face,
    triggerPer1000: targetPx,
    reservedAiusd: 0,
    riskGuardEnabled: false,
    status: 'OPEN',
    createdAt: Date.now(),
    zkpPrivate: state.zkpPrivate,
    mode: 'DEMO_SIMULATED',
  });
  savePersisted();
  showToast(isZh ? `分身 Sell 挂单已部署（${op === 'GTE' ? '≥' : '≤'} $${targetPx}）` : `Twin Sell limit placed ($${targetPx})`);
  return true;
}

function evaluateTwinOpenOrders(forceOrderId = null) {
  const fills = [];
  const isZh = state.lang === 'zh';
  for (const ord of state.openOrders) {
    if (ord.status !== 'OPEN' && ord.status !== 'PAUSED_RISK') continue;
    if (forceOrderId && ord.id !== forceOrderId) continue;
    const co = state.projects.find((p) => p.domain === ord.assetId);
    if (!co) continue;
    const pr = computePoolPricing(co, state.stressRatio);

    if (ord.status === 'PAUSED_RISK' && pr.riskState !== 'AI_RISK_PAUSE' && !forceOrderId) {
      ord.status = 'OPEN';
    }

    const live = ord.side === 'buy' ? pr.buyPer1000 : pr.sellPer1000;
    const hit = ord.triggerOp === 'LTE' ? live <= ord.triggerPer1000 : live >= ord.triggerPer1000;
    if (!hit && !forceOrderId) continue;

    if (pr.riskState === 'AI_RISK_PAUSE' && ord.riskGuardEnabled && !forceOrderId) {
      if (ord.status !== 'PAUSED_RISK') {
        ord.status = 'PAUSED_RISK';
        showToast(isZh ? `分身挂单 ${ord.assetName} 触达 AI 停盘带已自动暂挂防接飞刀（可在委托挂单页手动试算成交）` : `Twin order ${ord.assetName} paused by AI risk guard`, 'warn');
      }
      continue;
    }

    ord.status = 'FILLED';
    ord.filledPer1000 = live;
    ord.triggerStressPct = Math.round(state.stressRatio * 100);
    const txHash = shortHash(`twin:${ord.id}:${live}:${Date.now()}`);
    ord.txHash = txHash;

    if (ord.side === 'buy') {
      const actualPay = Math.round(ord.faceValue * pr.buyRate);
      const refund = Math.max(0, ord.reservedAiusd - actualPay);
      const effPay = Math.min(actualPay, ord.reservedAiusd);
      state.wallet.aiusdBalance += refund;
      state.wallet.gasRebateSavedUsd += 2.85;
      bumpNodeGasDelta(state.selectedNodeId, 2.85);
      ord.priceImprovementUsd = refund;
      upsertAmmPosition(co, ord.faceValue, effPay, pr.buyRate);
      state.orders.unshift({
        id: `ORD-${Date.now().toString(36).slice(-5).toUpperCase()}`,
        ts: nowTimeStr(),
        timestampIso: new Date().toISOString(),
        market: 'amm',
        assetId: co.domain,
        assetName: co.name,
        side: 'buy',
        orderType: 'TWIN_LIMIT',
        channel: 'TWIN',
        aiusdDelta: -effPay,
        gasSavedUsd: 2.85,
        zkpPrivate: ord.zkpPrivate,
        txHash,
        mode: 'DEMO_SIMULATED',
        receiptIssued: false,
      });
      pushTapeEvent({
        id: `tw-${Date.now()}`,
        ts: nowTimeStr(),
        channel: 'TWIN',
        side: 'buy',
        market: 'amm',
        targetId: co.domain,
        assetName: co.name,
        actorBlind: 'Your Auto-Twin',
        txHash,
        amountUsd: effPay,
        priceLabel: pr.buyRate.toFixed(3),
        summaryZh: `分身自动成交 · Buy ${co.name} 面值 ${fmtUsd(ord.faceValue)} @ $${live}${refund > 0 ? ` (退差 +$${refund})` : ''}`,
        summaryEn: `Auto-Twin Filled · Buy ${co.name} ${fmtUsd(ord.faceValue)} @ $${live}`,
        isUser: true,
      });
    } else {
      ord.priceImprovementUsd = 0;
      const sellRes = executeAmmOrder(co, 'sell', ord.faceValue, 'TWIN');
      if (!sellRes.ok) {
        ord.status = 'OPEN';
        continue;
      }
      ord.txHash = sellRes.txHash;
    }
    fills.push(ord);
  }

  if (fills.length > 0) {
    savePersisted();
    state.activeModal = { type: 'twin_fill', fills };
    patchTopbar();
    patchAssetHead();
    patchWatchlistList();
    patchBenchTabs();
    patchBenchBody();
    patchTicket();
    patchOverlays();
  }
}

function executePreipoOrder(pool, side, amtRaw, sourceChannel = 'YOU', gasNodeId = null) {
  const isZh = state.lang === 'zh';
  const snap = computePreipoSnapshot(pool, state.preipoOtcShockBps);
  const amt = Math.max(100, Math.round(Number(amtRaw) || 5000));
  const useLim = sourceChannel !== 'MCP' && state.selectedPreipoLimit && state.selectedPreipoLimit.poolId === pool.id && state.selectedPreipoLimit.side === side;
  const execPx = useLim ? state.selectedPreipoLimit.price : side === 'buy' ? snap.buyPrice : snap.sellPrice;
  const assetKey = `preipo:${pool.id}`;
  const txHash = shortHash(`preipo:${side}:${pool.id}:${amt}:${Date.now()}`);
  const ordId = `ORD-${Date.now().toString(36).slice(-5).toUpperCase()}`;

  if (side === 'buy') {
    const effBase = state.preipoBaseOverrides?.[pool.id] ?? snap.sellerBaseUsd;
    if (effBase < MIN_PREIPO_BASE_USD) {
      emitMcpTrace('aiusd_trade', 'SENTINEL', { side: 'buy', market: 'preipo', asset_id: pool.id, amount_usd: amt }, { code: -32010, reason: 'BASE_POOL_FLOOR_VIOLATION' }, false, pool.name, 12);
      showToast(isZh ? `⛔ 拒单拦截：${pool.name} 票方底池 ${fmtCompact(effBase)} 低于 $500K 硬门槛` : `⛔ Rejected: ${pool.name} seller base below $500K floor`, 'warn');
      return { ok: false, code: -32010, reason: 'BASE_POOL_FLOOR_VIOLATION' };
    }
    if (amt > state.wallet.aiusdBalance) {
      showToast(isZh ? 'AIUSD 余额不足，点右上角可免费领 +$25,000' : 'Insufficient AIUSD.', 'warn');
      return { ok: false, code: -32002, reason: 'INSUFFICIENT_AIUSD' };
    }
    const shares = amt / execPx;
    state.wallet.aiusdBalance -= amt;
    state.wallet.gasRebateSavedUsd += 3.10;
    bumpNodeGasDelta(gasNodeId || state.selectedNodeId, 3.10);
    const ex = state.positions.find((p) => p.assetKey === assetKey);
    if (ex) {
      ex.shares += shares;
      ex.costBasisUsd += amt;
      ex.avgEntryPrice = ex.costBasisUsd / ex.shares;
    } else {
      state.positions.unshift({ assetKey, market: 'preipo', assetId: pool.id, assetName: pool.name, faceValue: amt, shares, costBasisUsd: amt, avgEntryPrice: execPx, openedAt: Date.now() });
    }
    state.orders.unshift({ id: ordId, ts: nowTimeStr(), timestampIso: new Date().toISOString(), market: 'preipo', assetId: pool.id, assetName: pool.name, side: 'buy', orderType: 'MARKET', channel: sourceChannel, aiusdDelta: -amt, gasSavedUsd: 3.10, zkpPrivate: state.zkpPrivate, txHash, mode: 'DEMO_SIMULATED', receiptIssued: false });
    pushTapeEvent({ id: `u-${Date.now()}`, ts: nowTimeStr(), channel: sourceChannel, side: 'buy', market: 'preipo', targetId: pool.id, assetName: pool.name, actorBlind: state.zkpPrivate ? 'Your ZKP Twin' : 'Public Wallet', txHash, amountUsd: amt, priceLabel: `$${execPx.toFixed(2)}`, summaryZh: `你的分身 · Buy ${pool.name} ${fmtUsd(amt)} (${shares.toFixed(1)} sh @ $${execPx.toFixed(2)})`, summaryEn: `Your Twin · Buy ${pool.name} ${fmtUsd(amt)} (${shares.toFixed(1)} sh)`, isUser: true });
    showToast(isZh ? `Pre-IPO Buy 成交 · 获得 ${shares.toFixed(2)} 份 ${pool.name}` : `Bought ${shares.toFixed(2)} sh ${pool.name}`);
    emitMcpTrace('aiusd_trade', sourceChannel === 'MCP' ? 'SETTLER' : 'MY_TWIN', { side: 'buy', market: 'preipo', asset_id: pool.id, amount_usd: amt }, { status: 'FILLED', shares: Number(shares.toFixed(2)), exec_px: execPx, gas_fee_aiusd: 0, tx_hash: txHash }, true, pool.name, 17);
    savePersisted();
    flashBalance(false);
    return { ok: true, txHash, assetName: pool.name, synced: true };
  }

  const pos = state.positions.find((p) => p.assetKey === assetKey);
  if (!pos || pos.shares <= 0) {
    showToast(isZh ? `暂未持有 ${pool.name}` : `No ${pool.name} position.`, 'warn');
    return { ok: false, code: -32001, reason: 'INSUFFICIENT_POSITION' };
  }
  const maxProceeds = Math.round(pos.shares * execPx);
  if (amt > maxProceeds + 1) {
    showToast(isZh ? `Sell 金额超出持仓估值 ${fmtUsd(maxProceeds)}` : `Exceeds position value ${fmtUsd(maxProceeds)}.`, 'warn');
    return { ok: false, code: -32001, reason: 'EXCEEDS_HELD_POSITION' };
  }
  const sellAmt = Math.min(amt, maxProceeds);
  const sharesSold = sellAmt / execPx;
  const frac = clamp(sharesSold / pos.shares, 0, 1);
  pos.shares -= sharesSold;
  pos.costBasisUsd = Math.round(pos.costBasisUsd * (1 - frac));
  if (pos.shares <= 0.05) state.positions = state.positions.filter((p) => p.assetKey !== assetKey);
  state.wallet.aiusdBalance += sellAmt;
  state.wallet.gasRebateSavedUsd += 3.10;
  bumpNodeGasDelta(gasNodeId || state.selectedNodeId, 3.10);
  state.orders.unshift({ id: ordId, ts: nowTimeStr(), timestampIso: new Date().toISOString(), market: 'preipo', assetId: pool.id, assetName: pool.name, side: 'sell', orderType: 'MARKET', channel: sourceChannel, aiusdDelta: sellAmt, gasSavedUsd: 3.10, zkpPrivate: state.zkpPrivate, txHash, mode: 'DEMO_SIMULATED', receiptIssued: false });
  pushTapeEvent({ id: `u-${Date.now()}`, ts: nowTimeStr(), channel: sourceChannel, side: 'sell', market: 'preipo', targetId: pool.id, assetName: pool.name, actorBlind: 'Your ZKP Twin', txHash, amountUsd: sellAmt, priceLabel: `$${execPx.toFixed(2)}`, summaryZh: `你的分身 · Sell ${pool.name} 到账 +${fmtUsd(sellAmt)} AIUSD`, summaryEn: `Your Twin · Sell ${pool.name} +${fmtUsd(sellAmt)}`, isUser: true });
  showToast(isZh ? `Pre-IPO Sell 成交 · +${fmtUsd(sellAmt)} AIUSD 已入账` : `Sold ${pool.name} for +${fmtUsd(sellAmt)}`);
  savePersisted();
  flashBalance(true);
  return { ok: true, txHash, assetName: pool.name, synced: true };
}

function openVaultSettlementModal(vault, triggerSource = 'MANUAL_DRILL') {
  const snap = computeVaultSnapshot(vault, state.vaultContributions[vault.id], state.vaultSimActivity[vault.id]);
  const simFillUsd = Math.max(0, snap.targetUsd - vault.filledUsd - snap.userUsd);
  const simExtra = state.vaultSimActivity[vault.id] || { extraTgAgents: 0, extraOnchainAgents: 0 };
  const simAgents = Number(simExtra.extraTgAgents || 0) + Number(simExtra.extraOnchainAgents || 0);
  const rec = {
    vaultId: vault.id,
    vaultNameZh: vault.nameZh,
    vaultNameEn: vault.nameEn,
    targetUsd: vault.targetUsd,
    basePoolUsd: vault.filledUsd,
    baseAgents: vault.agentCount,
    simFillUsd,
    simAgents,
    userUsd: snap.userUsd,
    totalAgents: snap.totalAgents,
    totalGasRebatedUsd: round2(snap.totalAgents * (vault.gasPerAgentUsd || 4.2)),
    escrowHash: shortHash(`settle:${vault.id}:${Date.now()}`),
    triggerSource,
    mode: 'DEMO_SIMULATED',
    receiptIssued: false,
  };
  state.vaultSettledReceipts[vault.id] = rec;
  state.activeModal = { type: 'vault_settlement', receipt: rec };
  patchOverlays();
}

function executeVaultJoin(vault, amtRaw) {
  const isZh = state.lang === 'zh';
  const snap = computeVaultSnapshot(vault, state.vaultContributions[vault.id], state.vaultSimActivity[vault.id]);
  const amt = Math.max(1000, Math.round(Number(amtRaw) || 10000));
  if (snap.remainingUsd <= 0) {
    showToast(isZh ? '该机枪池已满额' : 'Vault already 100% filled.', 'warn');
    return false;
  }
  if (amt > snap.remainingUsd) {
    showToast(isZh ? `超出剩余可投额 ${fmtUsd(snap.remainingUsd)}，请点击「按剩余额填入」` : `Exceeds remaining ${fmtUsd(snap.remainingUsd)}.`, 'warn');
    return false;
  }
  if (amt > state.wallet.aiusdBalance) {
    showToast(isZh ? 'AIUSD 余额不足，请点击右上角领 +$25,000' : 'Insufficient AIUSD.', 'warn');
    return false;
  }
  const maxCap = Number(state.vaultStratDraft.maxPerVaultUsd) || 25000;
  if (amt > maxCap) {
    showToast(isZh ? `触发策略风控：金额超过单笔上限 ${fmtUsd(maxCap)}（可在上方策略栏调高）` : `Blocked by strategy cap (${fmtUsd(maxCap)}).`, 'warn');
    return false;
  }
  const minThr = Number(state.vaultStratDraft.minThreshold) || 0;
  if (vault.estNumericPct < minThr) {
    showToast(isZh ? `触发策略风控：当前回报 ${vault.estNumericPct}% 低于你设定的最低门槛 ${minThr}%` : `Blocked: yield ${vault.estNumericPct}% below min threshold ${minThr}%.`, 'warn');
    return false;
  }

  const txHash = shortHash(`vlt:${vault.id}:${amt}:${Date.now()}`);
  state.wallet.aiusdBalance -= amt;
  state.wallet.gasRebateSavedUsd += 4.20;
  bumpNodeGasDelta(state.selectedNodeId, 4.20);

  const cur = state.vaultContributions[vault.id] || { usd: 0, channel: state.vaultChannel, byChannelUsd: { direct: 0, telegram: 0 } };
  const byCh = cur.byChannelUsd || { direct: cur.channel === 'direct' ? cur.usd : 0, telegram: cur.channel === 'telegram' ? cur.usd : 0 };
  byCh[state.vaultChannel] = (byCh[state.vaultChannel] || 0) + amt;
  state.vaultContributions[vault.id] = { usd: cur.usd + amt, channel: state.vaultChannel, byChannelUsd: byCh };

  state.vaultStrategies[vault.id] = {
    strategyId: `STR-${vault.code}-${Date.now().toString(36).slice(-4).toUpperCase()}`,
    blindHash: shortHash(`str:${vault.id}:${amt}`),
  };

  const assetKey = `vault:${vault.id}`;
  const ex = state.positions.find((p) => p.assetKey === assetKey);
  if (ex) {
    ex.faceValue += amt;
    ex.costBasisUsd += amt;
  } else {
    state.positions.unshift({ assetKey, market: 'vault', assetId: vault.id, assetName: vault.nameZh, faceValue: amt, shares: 0, costBasisUsd: amt, openedAt: Date.now() });
  }

  state.orders.unshift({ id: `ORD-${Date.now().toString(36).slice(-5).toUpperCase()}`, ts: nowTimeStr(), timestampIso: new Date().toISOString(), market: 'vault', assetId: vault.id, assetName: vault.nameZh, side: 'vault', orderType: 'VAULT_JOIN', channel: state.vaultChannel === 'telegram' ? 'TG' : 'VAULT', aiusdDelta: -amt, gasSavedUsd: 4.20, zkpPrivate: state.zkpPrivate, txHash, mode: 'DEMO_SIMULATED', receiptIssued: false });

  const after = computeVaultSnapshot(vault, state.vaultContributions[vault.id], state.vaultSimActivity[vault.id]);
  pushTapeEvent({ id: `u-${Date.now()}`, ts: nowTimeStr(), channel: state.vaultChannel === 'telegram' ? 'TG' : 'VAULT', side: 'join', market: 'vault', targetId: vault.id, assetName: vault.nameZh, actorBlind: state.vaultChannel === 'telegram' ? 'Your TG Agent' : 'Your On-Chain Agent', txHash, amountUsd: amt, priceLabel: `${after.progressPct}%`, summaryZh: `你的 Agent · 跟投 ${vault.code} +${fmtUsd(amt)} AIUSD (进度 ${after.progressPct}%)`, summaryEn: `Your Agent · Joined ${vault.code} +${fmtUsd(amt)} (${after.progressPct}%)`, isUser: true });
  showToast(isZh ? `已加入机枪池 ${vault.code} · ${fmtUsd(amt)} AIUSD (${after.progressPct}%)` : `Joined ${vault.code} · ${fmtUsd(amt)}`);
  emitMcpTrace('aiusd_trade', 'VAULT_AGENT', { side: 'buy', market: 'vault', vault_id: vault.id, amount_usd: amt }, { status: 'JOINED', progress_pct: after.progressPct, gas_fee_aiusd: 0, tx_hash: txHash }, true, vault.code, 21);
  savePersisted();
  flashBalance(false);
  if (after.readyToSettle) openVaultSettlementModal(vault, 'AUTO_100PCT');
  return true;
}

function runMcpTool(toolName) {
  const isZh = state.lang === 'zh';
  const fn = toolName || state.mcpActiveTool;
  let execOutcome = null;

  if (fn === 'aiusd_trade' && state.mcpSyncToPortfolio) {
    const d = state.mcpDraft.aiusd_trade;
    if (d.market === 'preipo') {
      const p = PREIPO_POOLS.find((x) => x.id === d.assetId) || getSelectedPreipo();
      execOutcome = executePreipoOrder(p, d.side, d.amountUsd, 'MCP', d.localNodeId);
    } else {
      const co = state.projects.find((x) => x.domain === d.assetId) || getSelectedAmm();
      execOutcome = co ? executeAmmOrder(co, d.side, d.amountUsd, 'MCP', d.localNodeId) : { ok: false, reason: 'ASSET_NOT_FOUND' };
    }
  }

  const payload = buildMcpRpcPayload(fn, state, helpers, execOutcome);
  state.mcpLogs.unshift({ ts: nowTimeStr(), tool: fn, ok: payload.ok, latencyMs: payload.latencyMs, request: payload.request, response: payload.response });
  if (state.mcpLogs.length > 10) state.mcpLogs.length = 10;

  if (!execOutcome) {
    showToast(isZh ? `MCP ${fn}() 返回 200 OK (${payload.latencyMs}ms)` : `MCP ${fn}() 200 OK (${payload.latencyMs}ms)`);
  }
  patchTopbar();
  patchAssetHead();
  patchWatchlistList();
  patchStage();
  patchBenchTabs();
  patchTicket();
  if (state.benchTab === 'portfolio') patchBenchBody();
}

function clearOtcShockTimers() {
  otcShockTimers.forEach((id) => clearTimeout(id));
  otcShockTimers = [];
  state.otcShockStage = 0;
}

// Controlled 4-stage 3.2s OTC/MM Arbitrage Demo
function triggerOtcShock() {
  if (state.otcShockStage > 0) return;
  const isZh = state.lang === 'zh';
  const pool = getSelectedPreipo();
  state.preipoOtcShockBps = 45;
  state.otcShockStage = 1;
  patchAssetHead();
  patchStage();
  showToast(isZh ? '① 外部 OTC 上涨 +45 bps · MM 搬砖监控触发…' : '① OTC +45bps shock detected…', 'warn');

  otcShockTimers.push(
    setTimeout(() => {
      state.otcShockStage = 2;
      if (state.market === 'preipo') patchStage();
    }, 850),
    setTimeout(() => {
      state.otcShockStage = 3;
      if (state.market === 'preipo') patchStage();
    }, 1700),
    setTimeout(() => {
      state.preipoOtcShockBps = 0;
      clearOtcShockTimers();
      const snap = computePreipoSnapshot(pool, 0);
      pushTapeEvent({
        id: `mm-${Date.now()}`,
        ts: nowTimeStr(),
        channel: 'MM',
        side: 'arb',
        market: 'preipo',
        targetId: pool.id,
        assetName: pool.name,
        actorBlind: '3P MM Bot · Auto-Peg',
        txHash: shortHash(`arb:${Date.now()}`),
        amountUsd: 38000,
        priceLabel: `${snap.bidAskBps} bps`,
        summaryZh: `3P MM Bot · AIUSD 搬砖拉平 ${pool.name.split(' · ')[0]} 价差至 ${snap.bidAskBps}bps`,
        summaryEn: `3P MM Bot · Re-pegged ${pool.name.split(' · ')[0]} to ${snap.bidAskBps}bps`,
        isUser: false,
      });
      if (state.market === 'preipo') {
        patchAssetHead();
        patchStage();
      }
      showToast(isZh ? `④ 3P MM 搬砖完成 · 点差已收敛回 ${snap.bidAskBps} bps` : `④ MM Arb complete · Spread restored to ${snap.bidAskBps} bps`);
    }, 2600)
  );
}

function goWalkthroughAct(idx) {
  const actIdx = clamp(idx, 0, WALKTHROUGH_ACTS.length - 1);
  state.walkthrough = { active: true, actIdx };
  const act = WALKTHROUGH_ACTS[actIdx];
  state.market = act.market;
  stopVaultReplayTimer();

  if (actIdx === 0) {
    state.ammChartView = 'curve';
    state.stressRatio = 1.0;
    patchAll();
    setTimeout(() => {
      if (state.walkthrough.active && state.walkthrough.actIdx === 0) {
        state.stressRatio = 0.5;
        patchAmmLiveDuringSliderDrag();
      }
    }, 900);
  } else if (actIdx === 1) {
    state.selectedPreipoId = 'preipo-databricks';
    patchAll();
    setTimeout(() => {
      if (state.walkthrough.active && state.walkthrough.actIdx === 1) triggerOtcShock();
    }, 450);
  } else if (actIdx === 2) {
    state.selectedVaultId = 'vault-saas-01';
    state.vaultStratDraft.minThreshold = AGENT_VAULTS[0].defaultMinThreshold;
    state.vaultStageMode = 'replay';
    state.vaultReplay.roundIdx = 0;
    patchAll();
    startVaultReplayLoop();
  } else if (actIdx === 3) {
    state.selectedNodeId = 'kr-seoul';
    state.nodeVolUsd = 10000000;
    state.nodeAllocPct = 50;
    state.mcpConsoleTab = 'debug';
    state.mcpActiveTool = 'aiusd_quote';
    state.mcpDraft.aiusd_quote.localNodeId = 'kr-seoul';
    patchAll();
    runMcpTool('aiusd_quote');
  }
}

function startVaultReplayLoop() {
  stopVaultReplayTimer();
  const v = getSelectedVault();
  const total = (v.negotiationRounds || []).length;
  if (total <= 1) return;
  state.vaultReplay.playing = true;
  if (state.vaultReplay.roundIdx >= total - 1) state.vaultReplay.roundIdx = 0;
  patchStage();
  state.vaultReplay.timerId = setInterval(() => {
    if (state.market !== 'vault' || state.vaultStageMode !== 'replay') {
      stopVaultReplayTimer();
      return;
    }
    if (state.vaultReplay.roundIdx < total - 1) {
      state.vaultReplay.roundIdx += 1;
      patchStage();
      const s = document.getElementById('lkReplayStream');
      if (s) s.scrollTop = s.scrollHeight;
    } else {
      stopVaultReplayTimer();
      patchStage();
    }
  }, state.vaultReplay.speed === 2 ? 900 : 1700);
}

function resetSandboxAll() {
  stopVaultReplayTimer();
  stopAutoPilotLoop();
  clearOtcShockTimers();
  const clean = createCleanSandboxPrefs({ theme: state.theme, lang: state.lang, market: state.market });
  state.agentMode = 'copilot';
  state.mandate = { ...DEFAULT_MANDATE };
  state.mandateEditKey = null;
  state.activeSwarm = null;
  state.swarmDrawerOpen = false;
  state.preipoBaseOverrides = {};
  state.autoPilotFilledCount = 0;
  state.arenaFilterAgent = null;
  state.arenaExpandedRound = null;
  state.wallet = { ...clean.wallet };
  state.positions = [];
  state.openOrders = [];
  state.pendingHoldbacks = [];
  state.orders = [];
  state.vaultContributions = {};
  state.vaultStrategies = {};
  state.vaultSimActivity = {};
  state.vaultSettledReceipts = {};
  state.nodeApplications = [];
  state.activeNodeAppId = null;
  state.nodeGasDeltas = {};
  state.mcpLogs = [];
  state.stressRatio = 1.0;
  state.preipoOtcShockBps = 0;
  state.selectedPreipoLimit = null;
  state.expandedOrderId = null;
  state.resetArmed = false;
  state.activeModal = null;
  state.tapeEvents = buildInitialTape(state.projects, state.lang);
  savePersisted();
  patchAll();
  showToast(state.lang === 'zh' ? '已重置沙盒账户至初始 $50,000 AIUSD 干净状态' : 'Sandbox reset to clean $50,000 AIUSD');
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function askCopilot(text) {
  const clean = String(text || '').trim();
  if (!clean) return;
  state.benchTab = 'copilot';
  const reply = buildCopilotReply(clean, state, helpers);

  if (reply.effect?.type === 'clear_chat') {
    state.messages = [{ role: 'ai', ts: nowTimeStr(), ...reply }];
    patchAll();
    return;
  }

  state.messages.push({ role: 'user', text: clean });
  state.messages.push({ role: 'ai', ts: nowTimeStr(), ...reply });

  if (reply.effect) {
    if (reply.effect.type === 'set_theme') {
      state.theme = reply.effect.value;
      savePersisted();
    } else if (reply.effect.type === 'stress') {
      state.market = 'amm';
      state.stressRatio = reply.effect.value;
      evaluateTwinOpenOrders();
    } else if (reply.effect.type === 'prefill_amm') {
      state.market = 'amm';
      state.orderMode = 'market';
      state.selectedAmmDomain = reply.effect.domain;
      state.side = reply.effect.side;
      state.faceValue = reply.effect.faceValue;
    } else if (reply.effect.type === 'prefill_twin_limit') {
      state.market = 'amm';
      state.orderMode = 'twin_limit';
      state.selectedAmmDomain = reply.effect.domain;
      state.side = reply.effect.side;
      state.faceValue = reply.effect.faceValue;
      if (reply.effect.side === 'buy') state.limitTargetBuyPer1000 = reply.effect.triggerPer1000;
      else state.limitTargetSellPer1000 = reply.effect.triggerPer1000;
    }
  }
  patchAll();
}

/* ============================================================
 * ZERO-REBUILD SVG CROSSHAIR (getScreenCTM().inverse() + rAF)
 * ============================================================ */

function updateAmmCrosshairInPlace(clientX, clientY) {
  const svg = document.getElementById('lkAmmSvg');
  const g = document.getElementById('lkCrosshairGroup');
  const co = getSelectedAmm();
  if (!svg || !g || !co) return;

  const { W, padL, padR, topY, curveBotY, maxT, minP, maxP } = AMM_SVG_GEOM;
  let svgX = padL;
  const ctm = svg.getScreenCTM?.();
  if (ctm && typeof svg.createSVGPoint === 'function') {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    svgX = pt.matrixTransform(ctm.inverse()).x;
  } else {
    const rect = svg.getBoundingClientRect();
    svgX = ((clientX - rect.left) / Math.max(1, rect.width)) * W;
  }

  const tVal = Math.round(clamp(((svgX - padL) / (W - padL - padR)) * maxT, 0.5, maxT) * 2) / 2;
  if (tVal === state.hoverAmmT && g.getAttribute('visibility') === 'visible') return;
  state.hoverAmmT = tVal;

  const q = co.q || 0.99;
  const hb = Math.pow(q, tVal);
  const hs = Math.min(0.90, hb * hb);
  const hx = padL + (clamp(tVal, 0, maxT) / maxT) * (W - padL - padR);
  const yOf = (p) => curveBotY - ((clamp(p, minP, maxP) - minP) / (maxP - minP)) * (curveBotY - topY);
  const tipX = hx > W - 180 ? hx - 168 : hx + 10;

  g.setAttribute('visibility', 'visible');
  document.getElementById('lkChLine')?.setAttribute('x1', hx.toFixed(1));
  document.getElementById('lkChLine')?.setAttribute('x2', hx.toFixed(1));
  document.getElementById('lkChBuyDot')?.setAttribute('cx', hx.toFixed(1));
  document.getElementById('lkChBuyDot')?.setAttribute('cy', yOf(hb).toFixed(1));
  document.getElementById('lkChSellDot')?.setAttribute('cx', hx.toFixed(1));
  document.getElementById('lkChSellDot')?.setAttribute('cy', yOf(hs).toFixed(1));
  document.getElementById('lkChTipBg')?.setAttribute('x', tipX.toFixed(1));
  const txtT = document.getElementById('lkChTipT');
  const txtV = document.getElementById('lkChTipVal');
  if (txtT) {
    txtT.setAttribute('x', (tipX + 8).toFixed(1));
    txtT.textContent = `t = ${tVal.toFixed(1)} ${state.lang === 'zh' ? '个月' : 'mo'}`;
  }
  if (txtV) {
    txtV.setAttribute('x', (tipX + 8).toFixed(1));
    txtV.textContent = `Buy $${Math.round(hb * 1000)} · Sell $${Math.round(hs * 1000)}`;
  }
}

function hideAmmCrosshair() {
  state.hoverAmmT = null;
  document.getElementById('lkCrosshairGroup')?.setAttribute('visibility', 'hidden');
}

/* ============================================================
 * SINGLE DELEGATED EVENT HUB + IME SAFETY
 * ============================================================ */

function bindEvents() {
  const root = document.getElementById('match-root');
  if (!root || root.dataset.lkBound === '1') return;
  root.dataset.lkBound = '1';

  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      state.uiSurface = state.uiSurface === 'frontstage' ? 'backstage' : 'frontstage';
      savePersisted();
      patchAll();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const omni = document.getElementById('lkOmnibarInput');
      if (omni) {
        omni.focus();
        omni.select();
      }
      return;
    }
    if (e.key === 'Escape') {
      if (state.activeModal) {
        state.activeModal = null;
        patchOverlays();
      } else if (state.swarmDrawerOpen) {
        state.swarmDrawerOpen = false;
        patchOmnibar();
      } else if (state.mobileWlOpen) {
        state.mobileWlOpen = false;
        patchWatchlistList();
      }
      return;
    }
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
    if (e.key === '/') {
      e.preventDefault();
      document.getElementById('lkSearchInput')?.focus();
    } else if (e.shiftKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      if (state.walkthrough.active) {
        state.walkthrough.active = false;
        patchOverlays();
      } else {
        goWalkthroughAct(0);
      }
    }
  });

  root.addEventListener('compositionstart', () => { imeComposing = true; });
  root.addEventListener('compositionend', (e) => {
    imeComposing = false;
    if (e.target.id === 'lkSearchInput') {
      state.boardQuery = e.target.value;
      patchWatchlistList();
    }
  });

  root.addEventListener('click', (e) => {
    // Backdrop close only if clicking backdrop directly
    if (e.target.classList?.contains('lk-modal-backdrop')) {
      state.activeModal = null;
      patchOverlays();
      return;
    }

    const t = e.target.closest('[data-lk15-page],[data-lk15-class],[data-lk15-more],[data-lk15-compute],[data-lk15-cmode],[data-lk15-resbtn],[data-lk15-camt],[data-lk15-cfall],[data-lk15-copy-agent],[data-lk15-host],[data-lk15-copy-plugin],[data-lk15-test-plugin],[data-lk15-toggle-twin],[data-lk15-pos-sell],[data-lk-surface],[data-lk-ftab],[data-lk-front-preset],[data-lk-front-all],[data-lk-front-sell],[data-lk-swarm-preset],[data-lk-approve-swarm],[data-lk-close-swarm],[data-lk-restore-preipo-base],[data-lk-autopilot-step],[data-lk-killswitch],[data-lk-toggle-mode],[data-lk-set-mode],[data-lk-mandate-edit],[data-lk-mandate-toggle],[data-lk-goto-guards],[data-lk-stageview],[data-lk-arena-step],[data-lk-arena-replay],[data-lk-arena-zkp],[data-lk-arena-filter],[data-lk-arena-rpc],[data-lk-jump-evidence],[data-lk-toggle-low-base],[data-lk-wlfilter],[data-lk-toggle-rail],[data-lk-open-trace],[data-lk-select-trace],[data-lk-rail-tab],[data-lk-copy-snippet],[data-lk-market],[data-lk-theme],[data-lk-lang],[data-lk-faucet],[data-lk-signin],[data-lk-mobile-wl],[data-lk-mobile-trade],[data-lk-hide-vb],[data-lk-clear-search],[data-lk-sort],[data-lk-pick-amm],[data-lk-pick-preipo],[data-lk-pick-vault],[data-lk-pick-node],[data-lk-ammview],[data-lk-stress],[data-lk-ordermode],[data-lk-limitmode],[data-lk-limit-preset],[data-lk-ob-pick],[data-lk-ob-clear],[data-lk-open-proof],[data-lk-open-issuer],[data-lk-issuer-tab],[data-lk-issuer-amt],[data-lk-issuer-tier],[data-lk-issuer-submit],[data-lk-otc-shock],[data-lk-vmode],[data-lk-replay-ctrl],[data-lk-replay-jump],[data-lk-replay-speed],[data-lk-replay-claim],[data-lk-vault-pulse],[data-lk-vault-drill],[data-lk-vault-receipt],[data-lk-vault-reset],[data-lk-copy-receipt],[data-lk-vstrat-toggle],[data-lk-mcp-tab],[data-lk-mcp-client],[data-lk-mcp-select],[data-lk-mcp-exec],[data-lk-mcp-logmode],[data-lk-mcp-copy-snippet],[data-lk-feemodel],[data-lk-ncmode],[data-lk-node-apply],[data-lk-nodeapp-mix],[data-lk-nodeapp-mount],[data-lk-nodeapp-reset],[data-lk-btab],[data-lk-tapemode],[data-lk-psub],[data-lk-export],[data-lk-reset-sandbox],[data-lk-seed-demo-pos],[data-lk-quick-sell],[data-lk-cancel-order],[data-lk-force-twin],[data-lk-unlock-hold],[data-lk-order-expand],[data-lk-side],[data-lk-vch],[data-lk-zkp],[data-lk-pct],[data-lk-amt],[data-lk-nodevol],[data-lk-nodetier],[data-lk-ask],[data-lk-aiact],[data-lk-load-buy],[data-lk-jump-preipo],[data-lk-jump-vault],[data-lk-tape-jump],[data-lk-tape-toggle],[data-lk-modal-close],[data-lk-modal-goto],[data-lk-wt]');
    if (!t) return;
    const isZh = state.lang === 'zh';

    // === V15 PURE MONOCHROME EXCHANGE & AIUSD-MCP PLUGIN HANDLERS ===
    if (t.dataset.lk15Page) {
      state.v15Page = t.dataset.lk15Page;
      patchFrontstage();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (t.dataset.lk15Class) {
      state.assetClass = t.dataset.lk15Class;
      state.side = 'buy';
      if (state.assetClass === 'cashflow') state.market = 'amm';
      else if (state.assetClass === 'more') state.market = state.moreSubMarket;
      patchFrontstage();
      return;
    }
    if (t.dataset.lk15More) {
      state.moreSubMarket = t.dataset.lk15More === 'vault' ? 'vault' : 'preipo';
      state.market = state.moreSubMarket;
      patchFrontstage();
      return;
    }
    if (t.dataset.lk15Compute) {
      state.selectedComputeId = t.dataset.lk15Compute;
      const p = COMPUTE_POOLS.find((x) => x.id === state.selectedComputeId);
      if (p) state.computeMode = p.defaultMode;
      patchFrontstage();
      return;
    }
    if (t.dataset.lk15Cmode) {
      state.computeMode = t.dataset.lk15Cmode === 'lease' ? 'lease' : 'profit_share';
      patchFrontstage();
      return;
    }
    if (t.dataset.lk15Resbtn) {
      state.computeResidualPct = Number(t.dataset.lk15Resbtn);
      patchFrontstage();
      return;
    }
    if (t.dataset.lk15Camt) {
      state.computeAmtUsd = Number(t.dataset.lk15Camt);
      patchFrontstage();
      return;
    }
    if (t.dataset.lk15Cfall) {
      state.cashflowShowAll = !state.cashflowShowAll;
      patchFrontstage();
      return;
    }
    if (t.dataset.lk15ToggleTwin) {
      state.twinCollapsed = !state.twinCollapsed;
      patchFrontstage();
      return;
    }
    if (t.dataset.lk15CopyAgent) {
      const ag = ARENA_AGENTS.find((a) => a.id === t.dataset.lk15CopyAgent);
      if (!ag) return;
      const ct = ag.copyTarget;
      state.v15Page = 'markets';
      state.assetClass = ct.assetClass;
      state.side = 'buy';
      if (ct.assetClass === 'compute') {
        state.selectedComputeId = ct.assetId;
        state.computeAmtUsd = ct.amountUsd;
      } else if (ct.assetClass === 'cashflow') {
        state.market = 'amm';
        state.selectedAmmDomain = ct.assetId;
        state.faceValue = ct.amountUsd;
      } else {
        state.moreSubMarket = 'preipo';
        state.market = 'preipo';
        state.selectedPreipoId = ct.assetId;
        state.preipoQtyUsd = ct.amountUsd;
      }
      state.twinCollapsed = false;
      patchFrontstage();
      showToast(isZh ? `已载入 ${ag.name} 同款策略至右侧分身执行台，确认即可一键 Buy` : `Loaded ${ag.name} strategy into My Twin panel`);
      return;
    }
    if (t.dataset.lk15Host) {
      state.pluginHost = t.dataset.lk15Host;
      patchFrontstage();
      return;
    }
    if (t.dataset.lk15CopyPlugin) {
      const txt = buildMcpPluginConfig(state.pluginHost, state.mandate?.maxPerTradeUsd || 10000, state.pluginAllowCompute, state.pluginAllowCashflow);
      navigator.clipboard?.writeText(txt).catch(() => {});
      showToast(isZh ? `已复制 ${state.pluginHost.toUpperCase()} AIUSD-MCP 插件配置` : `Copied ${state.pluginHost} AIUSD-MCP plugin setup`);
      return;
    }
    if (t.dataset.lk15TestPlugin) {
      const pool = COMPUTE_POOLS[0];
      const res = executeComputeOrder(pool, 'buy', 5000, 'profit_share', 50, 'MCP');
      if (res.ok) {
        state.pluginLastTest = {
          ts: nowTimeStr(),
          summary: isZh ? `外部 Agent 成功调用 aiusd_trade Buy Phala B300 $5,000（已同步至持仓 · Gas $0.00）` : `External Agent filled Buy $5,000 Phala B300 via aiusd_trade`,
        };
        patchFrontstage();
      }
      return;
    }
    if (t.dataset.lk15PosSell) {
      const pos = state.positions.find((p) => p.assetKey === t.dataset.lk15PosSell);
      if (!pos) return;
      state.v15Page = 'markets';
      state.side = 'sell';
      if (pos.market === 'compute') {
        state.assetClass = 'compute';
        state.selectedComputeId = pos.assetId;
        state.computeAmtUsd = pos.costBasisUsd;
      } else if (pos.market === 'amm') {
        state.assetClass = 'cashflow';
        state.market = 'amm';
        state.selectedAmmDomain = pos.assetId;
        state.faceValue = Math.round(pos.faceValue);
      } else if (pos.market === 'preipo') {
        state.assetClass = 'more';
        state.moreSubMarket = 'preipo';
        state.market = 'preipo';
        state.selectedPreipoId = pos.assetId;
        state.preipoQtyUsd = Math.round(pos.costBasisUsd);
      }
      patchFrontstage();
      return;
    }

    // === V14 FRONTSTAGE <-> BACKSTAGE SURFACE & CALM NAVIGATION ===
    if (t.dataset.lkSurface) {
      state.uiSurface = t.dataset.lkSurface === 'backstage' ? 'backstage' : 'frontstage';
      if (state.uiSurface === 'frontstage' && state.market === 'mcp') state.market = 'amm';
      savePersisted();
      patchAll();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (state.uiSurface === 'backstage' && state.stageView === 'arena') startArenaAutoDemo(false);
      return;
    }
    if (t.dataset.lkFtab) {
      state.frontTab = t.dataset.lkFtab === 'assets' ? 'assets' : 'trade';
      patchFrontstage();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (t.dataset.lkFrontPreset) {
      const p = FRONT_QUICK_INTENTS.find((x) => x.id === t.dataset.lkFrontPreset);
      if (p) {
        state.frontTab = 'trade';
        dispatchSwarmIntent(isZh ? p.promptZh : p.promptEn);
      }
      return;
    }
    if (t.dataset.lkFrontAll) {
      state.frontShowAllAmm = !state.frontShowAllAmm;
      patchFrontstage();
      return;
    }
    if (t.dataset.lkFrontSell) {
      const pos = state.positions.find((p) => p.assetKey === t.dataset.lkFrontSell);
      if (!pos) return;
      state.frontTab = 'trade';
      state.market = pos.market;
      state.orderMode = 'market';
      state.side = 'sell';
      if (pos.market === 'amm') {
        state.selectedAmmDomain = pos.assetId;
        state.faceValue = Math.round(pos.faceValue);
      } else if (pos.market === 'preipo') {
        state.selectedPreipoId = pos.assetId;
        state.selectedPreipoLimit = null;
        const p = PREIPO_POOLS.find((x) => x.id === pos.assetId);
        state.preipoQtyUsd = Math.round(pos.shares * (p ? p.sellPrice : 90));
      }
      patchFrontstage();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // === V13 AI-NATIVE OMNIBAR / SWARM / MANDATE / ARENA / MCP RAIL HANDLERS ===
    if (t.dataset.lkSwarmPreset) {
      const p = SWARM_PRESETS.find((x) => x.id === t.dataset.lkSwarmPreset);
      if (p) dispatchSwarmIntent(isZh ? p.promptZh : p.promptEn);
      return;
    }
    if (t.dataset.lkApproveSwarm) {
      approveActiveSwarm();
      return;
    }
    if (t.dataset.lkCloseSwarm) {
      state.swarmDrawerOpen = false;
      patchOmnibar();
      return;
    }
    if (t.dataset.lkRestorePreipoBase) {
      delete state.preipoBaseOverrides[t.dataset.lkRestorePreipoBase];
      if (state.activeSwarm) {
        dispatchSwarmIntent(state.activeSwarm.rawIntent.replace(/测试拒单|不足\s*50|低于\s*50|38\s*万|380k/gi, ''));
      } else {
        patchAll();
      }
      return;
    }
    if (t.dataset.lkAutopilotStep) {
      runAutoPilotStep();
      return;
    }
    if (t.dataset.lkKillswitch) {
      triggerKillSwitch();
      return;
    }
    if (t.dataset.lkToggleMode || t.dataset.lkSetMode) {
      const next = t.dataset.lkSetMode || (state.agentMode === 'autopilot' ? 'copilot' : 'autopilot');
      state.agentMode = next;
      if (next === 'autopilot') {
        startAutoPilotLoop();
        showToast(isZh ? '⚡ 已切换至 Auto-Pilot 自动驾驶（护栏内自主盲谈执行）' : '⚡ Auto-Pilot armed within guardrails');
      } else {
        stopAutoPilotLoop();
        showToast(isZh ? '已切回 Copilot 审批模式（每笔需人工 1 键确认）' : 'Switched to Copilot approval mode');
      }
      savePersisted();
      patchAll();
      return;
    }
    if (t.dataset.lkMandateEdit) {
      state.mandateEditKey = state.mandateEditKey === t.dataset.lkMandateEdit ? null : t.dataset.lkMandateEdit;
      patchTicket();
      return;
    }
    if (t.dataset.lkMandateToggle) {
      const k = t.dataset.lkMandateToggle;
      state.mandate[k] = !state.mandate[k];
      savePersisted();
      patchTicket();
      return;
    }
    if (t.dataset.lkGotoGuards) {
      state.benchTab = 'portfolio';
      state.portfolioSubTab = 'open_orders';
      patchBenchTabs();
      patchBenchBody();
      return;
    }
    if (t.dataset.lkStageview) {
      const sv = t.dataset.lkStageview;
      if (sv === 'arena') {
        state.stageView = 'arena';
      } else if (sv === 'waterfall') {
        state.stageView = 'evidence';
        state.ammChartView = 'waterfall';
      } else {
        state.stageView = 'evidence';
        if (state.market === 'amm') state.ammChartView = 'curve';
      }
      patchStage();
      return;
    }
    if (t.dataset.lkArenaStep) {
      stopArenaAutoDemo();
      state.arenaRoundIdx = (state.arenaRoundIdx + 1) % 4;
      patchStage();
      return;
    }
    if (t.dataset.lkArenaReplay) {
      state.arenaFilterAgent = null;
      state.arenaExpandedRound = null;
      state.arenaRoundIdx = 0;
      patchStage();
      startArenaAutoDemo(true);
      return;
    }
    if (t.dataset.lkArenaZkp) {
      state.arenaOnlyZkp = !state.arenaOnlyZkp;
      patchStage();
      return;
    }
    if (t.dataset.lkArenaFilter) {
      const k = t.dataset.lkArenaFilter;
      state.arenaFilterAgent = state.arenaFilterAgent === k ? null : k;
      patchStage();
      return;
    }
    if (t.dataset.lkArenaRpc) {
      const r = Number(t.dataset.lkArenaRpc);
      state.arenaExpandedRound = state.arenaExpandedRound === r ? null : r;
      patchStage();
      return;
    }
    if (t.dataset.lkJumpEvidence) {
      const v = t.dataset.lkJumpEvidence;
      state.stageView = 'evidence';
      if (v === 'waterfall') state.ammChartView = 'waterfall';
      else if (v === 'curve') state.ammChartView = 'curve';
      patchStage();
      return;
    }
    if (t.dataset.lkToggleLowBase) {
      const pid = t.dataset.lkToggleLowBase;
      const pool = PREIPO_POOLS.find((x) => x.id === pid) || getSelectedPreipo();
      const cur = state.preipoBaseOverrides?.[pid] ?? pool.sellerBaseUsd;
      if (cur < MIN_PREIPO_BASE_USD) {
        delete state.preipoBaseOverrides[pid];
        showToast(isZh ? `已恢复 ${pool.name} 真实底池 ${fmtCompact(pool.sellerBaseUsd)} ≥ $500K` : `Restored ${pool.name} base pool`);
      } else {
        state.preipoBaseOverrides[pid] = 380_000;
        state.arenaRoundIdx = 3;
        emitMcpTrace('aiusd_quote', 'SENTINEL', { market: 'preipo', pool_id: pid, seller_base_usd: 380000 }, { code: -32010, reason: 'BASE_POOL_FLOOR_VIOLATION' }, false, pool.name, 14);
        showToast(isZh ? `⛔ 模拟底池降至 $380K < $500K：Risk Sentinel 已物理拒单！` : `⛔ Simulated $380K base < $500K: Risk Sentinel rejected!`, 'warn');
      }
      patchWatchlistList();
      patchStage();
      patchTicket();
      return;
    }
    if (t.dataset.lkWlfilter) {
      state.wlAgentFilter = t.dataset.lkWlfilter;
      patchWatchlistHeader();
      patchWatchlistList();
      return;
    }
    if (t.dataset.lkToggleRail) {
      state.mcpRailOpen = !state.mcpRailOpen;
      patchMcpRail();
      return;
    }
    if (t.dataset.lkOpenTrace) {
      state.mcpRailOpen = true;
      state.mcpRailTab = 'trace';
      state.mcpRailSelectedId = t.dataset.lkOpenTrace;
      patchMcpRail();
      return;
    }
    if (t.dataset.lkSelectTrace) {
      state.mcpRailSelectedId = t.dataset.lkSelectTrace;
      patchMcpRail();
      return;
    }
    if (t.dataset.lkRailTab) {
      state.mcpRailTab = t.dataset.lkRailTab;
      patchMcpRail();
      return;
    }
    if (t.dataset.lkCopySnippet) {
      const txt = getMcpClientSnippet(state.mcpSnippetClient || 'codex', state.selectedNodeId || 'jp-tokyo', state.selectedAmmDomain || 'pingo.ai');
      navigator.clipboard?.writeText(txt).catch(() => {});
      showToast(isZh ? `已复制 ${state.mcpSnippetClient} MCP 配置` : `Copied ${state.mcpSnippetClient} config`);
      return;
    }

    if (t.dataset.lkModalClose) {
      state.activeModal = null;
      patchOverlays();
      return;
    }
    if (t.dataset.lkModalGoto === 'positions') {
      state.activeModal = null;
      state.benchTab = 'portfolio';
      state.portfolioSubTab = 'positions';
      patchAll();
      return;
    }
    if (t.dataset.lkWt) {
      const a = t.dataset.lkWt;
      if (a === 'start') goWalkthroughAct(0);
      else if (a === 'prev') goWalkthroughAct(state.walkthrough.actIdx - 1);
      else if (a === 'next') {
        if (state.walkthrough.actIdx >= WALKTHROUGH_ACTS.length - 1) {
          state.walkthrough.active = false;
          patchOverlays();
          showToast(isZh ? '4 幕路演已完成！可随时点击「重置沙盒」复原演示态' : '4-Act Pitch complete!');
        } else {
          goWalkthroughAct(state.walkthrough.actIdx + 1);
        }
      } else if (a === 'reset') resetSandboxAll();
      else if (a === 'close') {
        state.walkthrough.active = false;
        patchOverlays();
      }
      return;
    }

    if (t.dataset.lkMarket) {
      stopVaultReplayTimer();
      state.hoverAmmT = null;
      state.selectedPreipoLimit = null;
      state.arenaFilterAgent = null;
      state.arenaExpandedRound = null;
      state.market = t.dataset.lkMarket;
      state.boardQuery = '';
      state.mobileWlOpen = false;
      const s = document.getElementById('lkSearchInput');
      if (s) s.value = '';
      savePersisted();
      patchAll();
      if (state.stageView === 'arena') startArenaAutoDemo(true);
      return;
    }
    if (t.dataset.lkTheme) {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      savePersisted();
      patchAll();
      return;
    }
    if (t.dataset.lkLang) {
      state.lang = state.lang === 'zh' ? 'en' : 'zh';
      savePersisted();
      patchAll();
      return;
    }
    if (t.dataset.lkHideVb) {
      state.showValueBar = false;
      patchValueBar();
      return;
    }
    if (t.dataset.lkMobileWl) {
      state.mobileWlOpen = !state.mobileWlOpen;
      patchWatchlistList();
      return;
    }
    if (t.dataset.lkMobileTrade) {
      state.side = t.dataset.lkMobileTrade;
      patchTicket();
      document.getElementById('lkTicketCol')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (t.dataset.lkClearSearch) {
      state.boardQuery = '';
      const s = document.getElementById('lkSearchInput');
      if (s) s.value = '';
      patchWatchlistList();
      return;
    }
    if (t.dataset.lkFaucet) {
      state.wallet.aiusdBalance += 25000;
      state.wallet.faucetTotalUsd = (state.wallet.faucetTotalUsd || 0) + 25000;
      savePersisted();
      patchTopbar();
      patchTicket();
      if (state.benchTab === 'portfolio') patchBenchBody();
      flashBalance(true);
      showToast(isZh ? '已领取 +$25,000 演示 AIUSD' : 'Minted +$25,000 demo AIUSD');
      return;
    }
    if (t.dataset.lkSignin) {
      if (window.LokaAccount?.openAuth) window.LokaAccount.openAuth();
      else showToast(isZh ? '交互沙盒已启用：所有持仓与挂单本地自动持久化' : 'Sandbox mode active.');
      return;
    }
    if (t.dataset.lkSort) {
      state.sortBy = t.dataset.lkSort;
      patchWatchlistHeader();
      patchWatchlistList();
      return;
    }
    if (t.dataset.lkPickAmm) {
      state.selectedAmmDomain = t.dataset.lkPickAmm;
      state.mobileWlOpen = false;
      syncCalcFromAmm();
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }
    if (t.dataset.lkPickPreipo) {
      state.selectedPreipoId = t.dataset.lkPickPreipo;
      state.selectedPreipoLimit = null;
      state.mobileWlOpen = false;
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }
    if (t.dataset.lkPickVault) {
      stopVaultReplayTimer();
      state.selectedVaultId = t.dataset.lkPickVault;
      state.vaultReplay.roundIdx = 0;
      const v = getSelectedVault();
      state.vaultStratDraft.minThreshold = v.defaultMinThreshold;
      state.mobileWlOpen = false;
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }
    if (t.dataset.lkPickNode) {
      state.selectedNodeId = t.dataset.lkPickNode;
      const node = getSelectedNode();
      state.nodeAllocPct = node.tierPct;
      state.nodeVolUsd = node.volumeUsd;
      state.mobileWlOpen = false;
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }

    // AMM Controls
    if (t.dataset.lkAmmview) {
      state.ammChartView = t.dataset.lkAmmview;
      state.hoverAmmT = null;
      patchStage();
      return;
    }
    if (t.dataset.lkStress) {
      state.stressRatio = Number(t.dataset.lkStress);
      evaluateTwinOpenOrders();
      patchStage();
      patchAssetHead();
      patchWatchlistList();
      patchTicket();
      if (state.benchTab === 'portfolio') patchBenchBody();
      return;
    }
    if (t.dataset.lkOrdermode) {
      state.orderMode = t.dataset.lkOrdermode;
      if (state.market !== 'amm') {
        state.market = 'amm';
        patchAll();
      } else {
        patchTicket();
      }
      return;
    }
    if (t.dataset.lkLimitmode) {
      state.limitInputMode = t.dataset.lkLimitmode;
      patchTicket();
      return;
    }
    if (t.dataset.lkLimitPreset) {
      state.limitTargetBuyPer1000 = Number(t.dataset.lkLimitPreset);
      patchTicket();
      return;
    }

    // Pre-IPO Orderbook & Modals
    if (t.dataset.lkObPick) {
      const [obSide, lvl, px, src, sz] = t.dataset.lkObPick.split('|');
      state.side = obSide === 'ask' ? 'buy' : 'sell';
      state.selectedPreipoLimit = { poolId: state.selectedPreipoId, side: state.side, level: Number(lvl), price: Number(px), source: src, levelLiquidityUsd: Number(sz) };
      patchTicket();
      showToast(isZh ? `已带入盘口 ${obSide.toUpperCase()} L${lvl} ($${Number(px).toFixed(2)})` : `Loaded ${obSide.toUpperCase()} L${lvl} ($${Number(px).toFixed(2)})`);
      return;
    }
    if (t.dataset.lkObClear) {
      state.selectedPreipoLimit = null;
      patchTicket();
      return;
    }
    if (t.dataset.lkOpenProof) {
      state.activeModal = { type: 'preipo_proof', poolId: state.selectedPreipoId };
      patchOverlays();
      return;
    }
    if (t.dataset.lkOpenIssuer) {
      state.activeModal = { type: 'issuer_calc' };
      patchOverlays();
      return;
    }
    if (t.dataset.lkIssuerTab) {
      state.issuerCalc.tab = t.dataset.lkIssuerTab;
      patchOverlays();
      return;
    }
    if (t.dataset.lkIssuerAmt) {
      state.issuerCalc.plannedSaleUsd = Number(t.dataset.lkIssuerAmt);
      patchOverlays();
      return;
    }
    if (t.dataset.lkIssuerTier) {
      state.issuerCalc.tierKey = t.dataset.lkIssuerTier;
      patchOverlays();
      return;
    }
    if (t.dataset.lkIssuerSubmit) {
      const code = `LIST-${Date.now().toString(36).slice(-5).toUpperCase()}`;
      state.activeModal = null;
      patchOverlays();
      showToast(isZh ? `上柜预审评估卡已生成 (${code} · DEMO_SIMULATED)` : `Issuer pre-review card generated (${code})`);
      return;
    }
    if (t.dataset.lkOtcShock) {
      triggerOtcShock();
      return;
    }

    // Agent Vault Replay, Strategy & Full-Fill Settlement
    if (t.dataset.lkVmode) {
      state.vaultStageMode = t.dataset.lkVmode;
      if (state.vaultStageMode === 'replay') startVaultReplayLoop();
      else {
        stopVaultReplayTimer();
        patchStage();
      }
      return;
    }
    if (t.dataset.lkReplayCtrl) {
      const v = getSelectedVault();
      const total = (v.negotiationRounds || []).length;
      const cmd = t.dataset.lkReplayCtrl;
      if (cmd === 'prev') {
        stopVaultReplayTimer();
        state.vaultReplay.roundIdx = Math.max(0, state.vaultReplay.roundIdx - 1);
        patchStage();
      } else if (cmd === 'next') {
        stopVaultReplayTimer();
        state.vaultReplay.roundIdx = Math.min(total - 1, state.vaultReplay.roundIdx + 1);
        patchStage();
      } else if (cmd === 'restart') {
        state.vaultReplay.roundIdx = 0;
        startVaultReplayLoop();
      } else if (cmd === 'toggle') {
        if (state.vaultReplay.playing) {
          stopVaultReplayTimer();
          patchStage();
        } else {
          startVaultReplayLoop();
        }
      }
      return;
    }
    if (t.dataset.lkReplayJump !== undefined) {
      stopVaultReplayTimer();
      state.vaultReplay.roundIdx = Number(t.dataset.lkReplayJump);
      patchStage();
      return;
    }
    if (t.dataset.lkReplaySpeed) {
      state.vaultReplay.speed = state.vaultReplay.speed === 1 ? 2 : 1;
      if (state.vaultReplay.playing) startVaultReplayLoop();
      else patchStage();
      return;
    }
    if (t.dataset.lkReplayClaim) {
      const rn = Number(t.dataset.lkReplayClaim);
      state.vaultReplay.expandedClaimRound = state.vaultReplay.expandedClaimRound === rn ? null : rn;
      patchStage();
      return;
    }
    if (t.dataset.lkVstratToggle) {
      state.vaultStratOpen = !state.vaultStratOpen;
      patchTicket();
      return;
    }
    if (t.dataset.lkVaultPulse) {
      const v = getSelectedVault();
      const snap = computeVaultSnapshot(v, state.vaultContributions[v.id], state.vaultSimActivity[v.id]);
      if (snap.remainingUsd <= 0) return;
      const addUsd = Math.min(50000, snap.remainingUsd);
      const cur = state.vaultSimActivity[v.id] || { extraUsd: 0, extraTgAgents: 0, extraOnchainAgents: 0 };
      const isTg = (cur.extraTgAgents + cur.extraOnchainAgents) % 2 === 0;
      state.vaultSimActivity[v.id] = { extraUsd: cur.extraUsd + addUsd, extraTgAgents: cur.extraTgAgents + (isTg ? 1 : 0), extraOnchainAgents: cur.extraOnchainAgents + (isTg ? 0 : 1) };
      pushTapeEvent({ id: `vp-${Date.now()}`, ts: nowTimeStr(), channel: isTg ? 'TG' : 'VAULT', side: 'join', market: 'vault', targetId: v.id, assetName: v.nameZh, actorBlind: isTg ? 'TG Agent #KR-21' : 'On-Chain #7c1f', txHash: shortHash(`vp:${Date.now()}`), amountUsd: addUsd, priceLabel: v.estReturnPct, summaryZh: `${isTg ? 'TG Agent #KR-21' : '链上 Agent'} · 自动跟单 ${v.code} +${fmtUsd(addUsd)}`, summaryEn: `Agent filled ${v.code} +${fmtUsd(addUsd)}`, isUser: false });
      const after = computeVaultSnapshot(v, state.vaultContributions[v.id], state.vaultSimActivity[v.id]);
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      if (after.readyToSettle) openVaultSettlementModal(v, 'AUTO_100PCT');
      return;
    }
    if (t.dataset.lkVaultDrill) {
      const v = getSelectedVault();
      const snap = computeVaultSnapshot(v, state.vaultContributions[v.id], state.vaultSimActivity[v.id]);
      if (snap.remainingUsd > 0) {
        const cur = state.vaultSimActivity[v.id] || { extraUsd: 0, extraTgAgents: 0, extraOnchainAgents: 0 };
        state.vaultSimActivity[v.id] = { extraUsd: cur.extraUsd + snap.remainingUsd, extraTgAgents: cur.extraTgAgents + 2, extraOnchainAgents: cur.extraOnchainAgents + 1 };
      }
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      openVaultSettlementModal(v, 'MANUAL_DRILL');
      return;
    }
    if (t.dataset.lkVaultReceipt) {
      const v = AGENT_VAULTS.find((x) => x.id === t.dataset.lkVaultReceipt) || getSelectedVault();
      const rec = state.vaultSettledReceipts[v.id];
      if (rec) {
        state.activeModal = { type: 'vault_settlement', receipt: rec };
        patchOverlays();
      } else {
        openVaultSettlementModal(v, 'MANUAL_DRILL');
      }
      return;
    }
    if (t.dataset.lkVaultReset) {
      delete state.vaultSimActivity[t.dataset.lkVaultReset];
      delete state.vaultSettledReceipts[t.dataset.lkVaultReset];
      state.activeModal = null;
      patchAll();
      showToast(isZh ? '已重置该机枪池模拟进度' : 'Pool drill reset');
      return;
    }
    if (t.dataset.lkCopyReceipt) {
      const rec = state.vaultSettledReceipts[t.dataset.lkCopyReceipt];
      if (rec) navigator.clipboard?.writeText(JSON.stringify(rec, null, 2)).catch(() => {});
      showToast(isZh ? '已复制 DEMO_SIMULATED 清算单 JSON' : 'Copied settlement JSON');
      return;
    }

    // MCP Console & Local Nodes
    if (t.dataset.lkMcpTab) {
      state.mcpConsoleTab = t.dataset.lkMcpTab;
      patchStage();
      return;
    }
    if (t.dataset.lkMcpClient) {
      state.mcpSnippetClient = t.dataset.lkMcpClient;
      patchStage();
      patchMcpRail();
      return;
    }
    if (t.dataset.lkMcpSelect) {
      state.mcpActiveTool = t.dataset.lkMcpSelect;
      patchStage();
      return;
    }
    if (t.dataset.lkMcpExec) {
      runMcpTool(state.mcpActiveTool);
      return;
    }
    if (t.dataset.lkMcpLogmode) {
      state.mcpLogViewMode = t.dataset.lkMcpLogmode;
      patchStage();
      return;
    }
    if (t.dataset.lkMcpCopySnippet) {
      const node = getSelectedNode();
      const txt = getMcpClientSnippet(state.mcpSnippetClient, node.id, state.projects[0]?.domain || 'pingo.ai');
      navigator.clipboard?.writeText(txt).catch(() => {});
      showToast(isZh ? `已复制 ${state.mcpSnippetClient} 接入配置（含节点 ${node.id}）` : `Copied ${state.mcpSnippetClient} config`);
      return;
    }
    if (t.dataset.lkFeemodel) {
      state.nodeFeeRateModel = t.dataset.lkFeemodel;
      patchAssetHead();
      const box = document.querySelector('[data-lk-node-analytics="1"]');
      if (box) box.innerHTML = renderNodeAnalyticsOnly(getSelectedNode(), state);
      patchTicket();
      return;
    }
    if (t.dataset.lkNcmode) {
      state.nodeCalcMode = t.dataset.lkNcmode;
      patchTicket();
      return;
    }
    if (t.dataset.lkNodeApply) {
      state.activeModal = { type: 'node_apply' };
      patchOverlays();
      return;
    }
    if (t.dataset.lkNodeappMix) {
      state.nodeAppDraft.mixPreset = t.dataset.lkNodeappMix;
      patchOverlays();
      return;
    }
    if (t.dataset.lkNodeappMount) {
      const app = state.nodeApplications.find((a) => a.applicationId === t.dataset.lkNodeappMount);
      if (app) {
        app.mountedInWatchlist = true;
        state.market = 'mcp';
        state.selectedNodeId = app.draftNodeId;
        state.nodeVolUsd = app.expectedMonthlyVolUsd;
        state.nodeAllocPct = app.tierPct;
        state.activeModal = null;
        savePersisted();
        patchAll();
        showToast(isZh ? `已将「${app.nodeName}」挂载到工作台预览！` : `Mounted "${app.nodeName}" in Watchlist!`);
      }
      return;
    }
    if (t.dataset.lkNodeappReset) {
      state.activeNodeAppId = null;
      patchOverlays();
      return;
    }

    // Workbench & Portfolio Actions
    if (t.dataset.lkBtab) {
      state.benchTab = t.dataset.lkBtab;
      patchBenchTabs();
      patchBenchBody();
      return;
    }
    if (t.dataset.lkTapemode) {
      state.tapeViewMode = t.dataset.lkTapemode;
      patchBenchTabs();
      patchBenchBody();
      return;
    }
    if (t.dataset.lkPsub) {
      state.portfolioSubTab = t.dataset.lkPsub;
      patchBenchTabs();
      patchBenchBody();
      return;
    }
    if (t.dataset.lkExport) {
      const stamp = new Date().toISOString().slice(0, 10);
      if (t.dataset.lkExport === 'csv') {
        downloadFile(`loka-sandbox-ledger-${stamp}.csv`, buildOrdersCsv(state.orders), 'text/csv;charset=utf-8');
      } else {
        const dump = { schemaVersion: 12, exportedAt: new Date().toISOString(), mode: 'DEMO_SIMULATED', receipt_issued: false, summary: computePortfolioSummary(state, state.projects), positions: state.positions, openOrders: state.openOrders, pendingHoldbacks: state.pendingHoldbacks, orders: state.orders };
        downloadFile(`loka-sandbox-ledger-${stamp}.json`, JSON.stringify(dump, null, 2), 'application/json');
      }
      showToast(isZh ? `已导出 DEMO_SIMULATED 演示账单 (${t.dataset.lkExport.toUpperCase()})` : `Exported ${t.dataset.lkExport.toUpperCase()} ledger`);
      return;
    }
    if (t.dataset.lkResetSandbox) {
      if (!state.resetArmed) {
        state.resetArmed = true;
        patchBenchBody();
        clearTimeout(state.resetTimerId);
        state.resetTimerId = setTimeout(() => {
          state.resetArmed = false;
          if (state.benchTab === 'portfolio') patchBenchBody();
        }, 3200);
      } else {
        clearTimeout(state.resetTimerId);
        resetSandboxAll();
      }
      return;
    }
    if (t.dataset.lkSeedDemoPos) {
      const co = getSelectedAmm() || state.projects[0];
      if (co) {
        const res = executeAmmOrder(co, 'buy', 1000, 'YOU');
        if (res.ok) {
          state.market = 'amm';
          state.benchTab = 'portfolio';
          state.portfolioSubTab = 'positions';
          patchAll();
        }
      }
      return;
    }
    if (t.dataset.lkQuickSell) {
      const pos = state.positions.find((p) => p.assetKey === t.dataset.lkQuickSell);
      if (!pos) return;
      state.market = pos.market;
      state.orderMode = 'market';
      state.side = 'sell';
      if (pos.market === 'amm') {
        state.selectedAmmDomain = pos.assetId;
        state.faceValue = Math.round(pos.faceValue);
      } else if (pos.market === 'preipo') {
        state.selectedPreipoId = pos.assetId;
        state.selectedPreipoLimit = null;
        const p = PREIPO_POOLS.find((x) => x.id === pos.assetId);
        state.preipoQtyUsd = Math.round(pos.shares * (p ? p.sellPrice : 90));
      }
      patchAll();
      const tk = document.getElementById('lkTicketCol');
      if (tk) {
        tk.scrollIntoView({ behavior: 'smooth', block: 'center' });
        tk.classList.remove('lk-pulse-sell');
        void tk.offsetWidth;
        tk.classList.add('lk-pulse-sell');
      }
      return;
    }
    if (t.dataset.lkCancelOrder) {
      const ord = state.openOrders.find((o) => o.id === t.dataset.lkCancelOrder && (o.status === 'OPEN' || o.status === 'PAUSED_RISK'));
      if (!ord) return;
      ord.status = 'CANCELLED';
      if (ord.reservedAiusd > 0) {
        state.wallet.aiusdBalance += ord.reservedAiusd;
        ord.reservedAiusd = 0;
        flashBalance(true);
      }
      savePersisted();
      patchAll();
      showToast(isZh ? '已撤销分身挂单，预冻结资金全额退回' : 'Twin Limit cancelled; reserved AIUSD refunded');
      return;
    }
    if (t.dataset.lkForceTwin) {
      evaluateTwinOpenOrders(t.dataset.lkForceTwin);
      return;
    }
    if (t.dataset.lkUnlockHold) {
      const h = state.pendingHoldbacks.find((x) => x.id === t.dataset.lkUnlockHold && x.status === 'LOCKED');
      if (!h) return;
      h.status = 'UNLOCKED';
      state.wallet.aiusdBalance += h.amountAiusd;
      state.wallet.gasRebateSavedUsd += 1.20;
      state.orders.unshift({ id: `ORD-${Date.now().toString(36).slice(-5).toUpperCase()}`, ts: nowTimeStr(), timestampIso: new Date().toISOString(), market: 'holdback', assetId: h.assetId, assetName: h.assetName, side: 'unlock', orderType: 'HOLDBACK_UNLOCK', channel: 'YOU', aiusdDelta: h.amountAiusd, gasSavedUsd: 1.20, zkpPrivate: true, txHash: shortHash(`unl:${h.id}`), mode: 'DEMO_SIMULATED', receiptIssued: false });
      savePersisted();
      patchTopbar();
      patchBenchTabs();
      patchBenchBody();
      patchTicket();
      flashBalance(true);
      showToast(isZh ? `45 天观察期到期 · +${fmtUsd(h.amountAiusd)} AIUSD 已划转入账` : `45d holdback unlocked · +${fmtUsd(h.amountAiusd)}`);
      return;
    }
    if (t.dataset.lkOrderExpand) {
      state.expandedOrderId = state.expandedOrderId === t.dataset.lkOrderExpand ? null : t.dataset.lkOrderExpand;
      patchBenchBody();
      return;
    }

    // Ticket Side / ZKP / Presets
    if (t.dataset.lkSide) {
      state.side = t.dataset.lkSide;
      state.selectedPreipoLimit = null;
      patchTicket();
      return;
    }
    if (t.dataset.lkVch) {
      state.vaultChannel = t.dataset.lkVch;
      patchTicket();
      return;
    }
    if (t.dataset.lkZkp) {
      state.zkpPrivate = !state.zkpPrivate;
      state.tapeViewMode = state.zkpPrivate ? 'blind' : 'hash';
      patchTicket();
      if (state.benchTab === 'tape') patchBenchBody();
      showToast(state.zkpPrivate ? (isZh ? '已开启 ZKP 双盲隐私保护' : 'ZKP Blind Privacy ON') : (isZh ? '已切至公开对照视图（建议大额交易开启 ZKP）' : 'Switched to standard contrast view'), state.zkpPrivate ? 'ok' : 'warn');
      return;
    }
    if (t.dataset.lkPct) {
      const pct = Number(t.dataset.lkPct) / 100;
      if (state.market === 'amm') {
        const co = getSelectedAmm();
        const pr = computePoolPricing(co, state.stressRatio);
        if (state.side === 'buy') {
          const maxFace = Math.floor((state.wallet.aiusdBalance / pr.buyRate) / 100) * 100;
          state.faceValue = Math.max(100, Math.round((maxFace * pct) / 100) * 100);
        } else {
          const pos = state.positions.find((p) => p.assetKey === `amm:${co.domain}`);
          const lockedSell = state.openOrders
            .filter((o) => (o.status === 'OPEN' || o.status === 'PAUSED_RISK') && o.side === 'sell' && o.assetId === co.domain)
            .reduce((s, o) => s + Number(o.faceValue || 0), 0);
          const free = pos ? Math.max(0, pos.faceValue - lockedSell) : 0;
          state.faceValue = free > 0 ? Math.max(100, Math.round(free * pct)) : 100;
        }
        const inp = document.getElementById('lkAmountInput');
        if (inp) inp.value = String(state.faceValue);
      } else if (state.market === 'preipo') {
        const p = getSelectedPreipo();
        if (state.side === 'buy') {
          state.preipoQtyUsd = Math.max(500, Math.round((state.wallet.aiusdBalance * pct) / 100) * 100);
        } else {
          const pos = state.positions.find((x) => x.assetKey === `preipo:${p.id}`);
          state.preipoQtyUsd = pos ? Math.max(100, Math.round(pos.shares * p.sellPrice * pct)) : 100;
        }
        const inp = document.getElementById('lkAmountInput');
        if (inp) inp.value = String(state.preipoQtyUsd);
      }
      document.querySelectorAll('[data-lk-pct]').forEach((b) => b.classList.toggle('is-active', b === t));
      patchTicketCalcOnly();
      return;
    }
    if (t.dataset.lkAmt) {
      state.vaultAmtUsd = Number(t.dataset.lkAmt);
      patchTicket();
      return;
    }
    if (t.dataset.lkNodevol) {
      state.nodeVolUsd = Number(t.dataset.lkNodevol);
      patchAssetHead();
      const box = document.querySelector('[data-lk-node-analytics="1"]');
      if (box) box.innerHTML = renderNodeAnalyticsOnly(getSelectedNode(), state);
      patchTicket();
      return;
    }
    if (t.dataset.lkNodetier) {
      state.nodeAllocPct = Number(t.dataset.lkNodetier);
      patchAssetHead();
      const box = document.querySelector('[data-lk-node-analytics="1"]');
      if (box) box.innerHTML = renderNodeAnalyticsOnly(getSelectedNode(), state);
      patchTicket();
      return;
    }

    // Copilot Actions
    if (t.dataset.lkAsk) {
      askCopilot(t.dataset.lkAsk);
      return;
    }
    if (t.dataset.lkAiact) {
      try {
        const act = JSON.parse(t.dataset.lkAiact);
        if (act.type === 'market') { state.market = act.value; patchAll(); }
        else if (act.type === 'amm_view') { state.market = 'amm'; state.ammChartView = act.value; patchAll(); }
        else if (act.type === 'stress') { state.market = 'amm'; state.stressRatio = act.value; patchAll(); evaluateTwinOpenOrders(); }
        else if (act.type === 'start_walkthrough') goWalkthroughAct(0);
        else if (act.type === 'open_issuer') { state.activeModal = { type: 'issuer_calc' }; patchOverlays(); }
        else if (act.type === 'open_node_drawer') { state.activeModal = { type: 'node_apply' }; patchOverlays(); }
        else if (act.type === 'vault_replay') { state.market = 'vault'; state.vaultStageMode = 'replay'; patchAll(); startVaultReplayLoop(); }
        else if (act.type === 'prefill_amm') { state.market = 'amm'; state.orderMode = 'market'; state.selectedAmmDomain = act.domain; state.side = act.side; state.faceValue = act.faceValue; patchAll(); }
        else if (act.type === 'prefill_twin_limit') { state.market = 'amm'; state.orderMode = 'twin_limit'; state.selectedAmmDomain = act.domain; state.side = act.side; state.faceValue = act.faceValue; if (act.side === 'buy') state.limitTargetBuyPer1000 = act.triggerPer1000; else state.limitTargetSellPer1000 = act.triggerPer1000; patchAll(); }
        else if (act.type === 'create_twin_limit') {
          const co = state.projects.find((p) => p.domain === act.domain) || getSelectedAmm();
          if (co && createTwinLimitOrder(co, act.side, act.faceValue, act.triggerPer1000)) {
            state.market = 'amm';
            state.benchTab = 'portfolio';
            state.portfolioSubTab = 'open_orders';
            patchAll();
          }
        }
      } catch {}
      return;
    }
    if (t.dataset.lkLoadBuy) {
      const [dom, faceStr] = t.dataset.lkLoadBuy.split('|');
      state.market = 'amm';
      state.orderMode = 'market';
      state.selectedAmmDomain = dom;
      state.side = 'buy';
      state.faceValue = Math.max(100, Number(faceStr) || 5000);
      patchAll();
      return;
    }
    if (t.dataset.lkJumpPreipo) { state.market = 'preipo'; state.selectedPreipoId = t.dataset.lkJumpPreipo; state.selectedPreipoLimit = null; patchAll(); return; }
    if (t.dataset.lkJumpVault) {
      state.market = 'vault';
      state.selectedVaultId = t.dataset.lkJumpVault;
      const v = getSelectedVault();
      if (v) state.vaultStratDraft.minThreshold = v.defaultMinThreshold;
      patchAll();
      return;
    }
    if (t.dataset.lkTapeJump) {
      const [mkt, id] = t.dataset.lkTapeJump.split('|');
      state.market = mkt;
      state.selectedPreipoLimit = null;
      if (mkt === 'amm') state.selectedAmmDomain = id;
      else if (mkt === 'preipo') state.selectedPreipoId = id;
      else if (mkt === 'vault') {
        state.selectedVaultId = id;
        const v = getSelectedVault();
        if (v) state.vaultStratDraft.minThreshold = v.defaultMinThreshold;
      }
      else if (mkt === 'mcp') state.selectedNodeId = id;
      patchAll();
      return;
    }
    if (t.dataset.lkTapeToggle) {
      state.tapePaused = !state.tapePaused;
      patchTape(false);
    }
  });

  // Smooth non-destructive inputs
  root.addEventListener('input', (e) => {
    const el = e.target;
    if (el.id === 'lkSearchInput') {
      if (imeComposing) return;
      state.boardQuery = el.value;
      patchWatchlistList();
      return;
    }
    if (el.id === 'lkAmountInput') {
      const v = Number(el.value);
      const valid = Number.isFinite(v) && v >= 100;
      const cta = document.getElementById('lkOrderCta');
      if (cta) cta.disabled = !valid;
      if (!valid) return;
      if (state.market === 'amm') state.faceValue = v;
      else if (state.market === 'preipo') state.preipoQtyUsd = v;
      else if (state.market === 'vault') state.vaultAmtUsd = v;
      patchTicketCalcOnly();
      return;
    }
    if (el.id === 'lkLimitTargetInput') {
      const raw = Number(el.value);
      if (!Number.isFinite(raw) || raw <= 0) return;
      if (state.side === 'buy') {
        state.limitTargetBuyPer1000 = state.limitInputMode === 'yield' ? yieldPctToBuyPer1000(raw) : clamp(Math.round(raw), 500, 999);
      } else {
        state.limitTargetSellPer1000 = clamp(Math.round(raw), 400, 900);
      }
      const co = getSelectedAmm();
      const hint = document.getElementById('lkTwinHint');
      if (co && hint) {
        const pr = computePoolPricing(co, state.stressRatio);
        const px = state.side === 'buy' ? state.limitTargetBuyPer1000 : state.limitTargetSellPer1000;
        const op = state.side === 'buy' ? 'LTE' : px >= pr.sellPer1000 ? 'GTE' : 'LTE';
        const solved = solveTwinTriggerStress(co, state.side, px, op);
        hint.innerHTML = solved.reachable
          ? state.lang === 'zh'
            ? `拖动上方营收滑块至 ${op === 'LTE' ? '≤' : '≥'} <b>${solved.estStressPct}%</b> 时，分身自动为您成交！`
            : `Drag stress slider to ${op === 'LTE' ? '≤' : '≥'} <b>${solved.estStressPct}%</b> to auto-fill!`
          : state.lang === 'zh' ? '目标价超出 50%–150% 滑块范围' : 'Outside 50%-150% range';
      }
      patchTicketCalcOnly();
      return;
    }
    if (el.id === 'lkStressSlider') {
      state.stressRatio = clamp(Number(el.value) / 100, 0.5, 1.5);
      patchAmmLiveDuringSliderDrag();
      evaluateTwinOpenOrders();
      return;
    }
    if (el.id === 'lkNodeVolSlider') {
      state.nodeVolUsd = Number(el.value);
      el.style.setProperty('--pct', `${Math.round(((state.nodeVolUsd - 1_000_000) / 19_000_000) * 100)}%`);
      const lbl = document.getElementById('lkNodeVolLbl');
      if (lbl) lbl.textContent = fmtCompact(state.nodeVolUsd);
      patchAssetHead();
      // Update ONLY right analytics box, NEVER destroying left MCP console inputs!
      const box = document.querySelector('[data-lk-node-analytics="1"]');
      if (box) box.innerHTML = renderNodeAnalyticsOnly(getSelectedNode(), state);
      const node = getSelectedNode();
      const calc = computeNodeYieldBreakdown(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct, node.businessMix);
      const rec = document.getElementById('lkTicketReceipt');
      if (rec) {
        const isZh = state.lang === 'zh';
        const fxVal = node.fxRate > 1 ? `≈ ${(calc.monthlyNodePayout * node.fxRate).toLocaleString('en-US', { maximumFractionDigits: 0 })} ${node.fxCode}` : '';
        rec.innerHTML = `
          <div class="lk-r-line is-hero"><span>${isZh ? '节点预计月收益' : 'Est. Monthly Pool'}</span><b class="num">${fmtUsd(calc.monthlyNodePayout)} AIUSD</b></div>
          ${fxVal ? `<div class="lk-r-line"><span>${isZh ? `本地币参考 (${node.fxCode})` : `Ref (${node.fxCode})`}</span><b class="num">${fxVal}</b></div>` : ''}
          <div class="lk-r-line"><span>${isZh ? '预计年化节点激励池' : 'Annualized'}</span><b class="num is-buy">${fmtUsd(calc.annualNodePayout)}</b></div>
          <div class="lk-r-line"><span>${isZh ? '社区用户 Gas 补贴' : 'User Gas Cost'}</span><b class="is-buy">${isZh ? '$0.00（协议金库出资）' : '$0.00 (Treasury)'}</b></div>
          <div class="lk-r-line"><span>${isZh ? '结算通道' : 'Settlement'}</span><b class="num">AIUSD · MCP T+0</b></div>`;
      }
      return;
    }
    if (el.id === 'lkNodeMemIn' || el.id === 'lkNodeAvgIn') {
      if (el.id === 'lkNodeMemIn') state.nodeMembers = clamp(Number(el.value) || 100, 50, 2000);
      if (el.id === 'lkNodeAvgIn') state.nodeAvgVolPerMember = clamp(Number(el.value) || 5000, 1000, 20000);
      state.nodeVolUsd = clamp(state.nodeMembers * state.nodeAvgVolPerMember, 1_000_000, 20_000_000);
      const lbl = document.getElementById('lkNodeVolLbl');
      if (lbl) lbl.textContent = fmtCompact(state.nodeVolUsd);
      patchAssetHead();
      const node = getSelectedNode();
      const box = document.querySelector('[data-lk-node-analytics="1"]');
      if (box) box.innerHTML = renderNodeAnalyticsOnly(node, state);
      const rec = document.getElementById('lkTicketReceipt');
      if (rec) {
        const calc = computeNodeYieldBreakdown(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct, node.businessMix);
        const isZh = state.lang === 'zh';
        const fxVal = node.fxRate > 1 ? `≈ ${(calc.monthlyNodePayout * node.fxRate).toLocaleString('en-US', { maximumFractionDigits: 0 })} ${node.fxCode}` : '';
        rec.innerHTML = `
          <div class="lk-r-line is-hero"><span>${isZh ? '节点预计月收益' : 'Est. Monthly Pool'}</span><b class="num">${fmtUsd(calc.monthlyNodePayout)} AIUSD</b></div>
          ${fxVal ? `<div class="lk-r-line"><span>${isZh ? `本地币参考 (${node.fxCode})` : `Ref (${node.fxCode})`}</span><b class="num">${fxVal}</b></div>` : ''}
          <div class="lk-r-line"><span>${isZh ? '预计年化节点激励池' : 'Annualized'}</span><b class="num is-buy">${fmtUsd(calc.annualNodePayout)}</b></div>
          <div class="lk-r-line"><span>${isZh ? '社区用户 Gas 补贴' : 'User Gas Cost'}</span><b class="is-buy">${isZh ? '$0.00（协议金库出资）' : '$0.00 (Treasury)'}</b></div>
          <div class="lk-r-line"><span>${isZh ? '结算通道' : 'Settlement'}</span><b class="num">AIUSD · MCP T+0</b></div>`;
      }
      return;
    }
    if (el.id === 'lkIssuerAmtSlider') {
      state.issuerCalc.plannedSaleUsd = Number(el.value);
      el.style.setProperty('--pct', `${Math.round(((state.issuerCalc.plannedSaleUsd - 500000) / 9500000) * 100)}%`);
      const lbl = document.getElementById('lkIssuerAmtLbl');
      if (lbl) lbl.textContent = fmtUsd(state.issuerCalc.plannedSaleUsd);
      const res = document.getElementById('lkIssuerResult');
      if (res) {
        const plan = computeIssuerListingPlan(state.issuerCalc.plannedSaleUsd, state.issuerCalc.tierKey);
        const isZh = state.lang === 'zh';
        res.innerHTML = `
          <div class="lk-receipt">
            <div class="lk-r-line is-hero"><span>${isZh ? '须锁定票方硬底池 (AIUSD)' : 'Required Seller Base Pool'}</span><b class="num">${fmtUsd(plan.requiredSellerBaseUsd)}</b></div>
            ${plan.floorTriggered ? `<div class="lk-tk-warn" style="margin:2px 0;">${isZh ? '✓ 已触发最低 $500,000 硬底线保护' : '✓ Enforced $500,000 minimum hard floor'}</div>` : ''}
            <div class="lk-r-line"><span>${isZh ? 'Loka 同步配池' : 'Loka Co-Pool'}</span><b class="num" style="color:var(--a2a);">${fmtUsd(plan.lokaCoPoolUsd)}</b></div>
            <div class="lk-r-line"><span>${isZh ? '三方 MM AIUSD 搬砖流动性' : '3P MM Liquidity'}</span><b class="num" style="color:var(--a2a-cyan);">${fmtUsd(plan.mmCapitalUsd)}</b></div>
            <div class="lk-r-line"><span>${isZh ? '开盘总池深度' : 'Opening Depth'}</span><b class="num is-buy">${fmtUsd(plan.totalOpeningDepthUsd)} (${plan.depthMultiple}×)</b></div>
            <div class="lk-r-line"><span>${isZh ? '预期日均 MM 搬砖 / 消化周期' : 'Est. Daily Arb / Clear'}</span><b class="num">${fmtCompact(plan.minDailyArbUsd)}–${fmtCompact(plan.maxDailyArbUsd)} · ~${plan.estClearDays}d</b></div>
          </div>`;
      }
      return;
    }
    if (el.id === 'lkIssuerMrrIn' || el.id === 'lkIssuerRaiseIn') {
      if (el.id === 'lkIssuerMrrIn') state.issuerCalc.ammMrrUsd = Number(el.value) || 120000;
      if (el.id === 'lkIssuerRaiseIn') state.issuerCalc.ammRaiseUsd = Number(el.value) || 120000;
      const box = document.getElementById('lkIssuerAmmRes');
      if (box) {
        const mrr = Math.max(15000, state.issuerCalc.ammMrrUsd);
        const raise = Math.max(20000, state.issuerCalc.ammRaiseUsd);
        const pr = computePoolPricing({ mrr, unpaidMonthsBase: raise / (mrr * 0.10), q: 0.99 }, 1.0);
        const isZh = state.lang === 'zh';
        box.innerHTML = `
          <div class="lk-r-line is-hero"><span>${isZh ? '立即可得现金（零股权稀释）' : 'Instant Cash (0% Dilution)'}</span><b class="num">${fmtUsd(Math.round(raise * pr.buyRate))} AIUSD</b></div>
          <div class="lk-r-line"><span>${isZh ? '预计回款周期 (10% 月抽成)' : 'Est. Payback'}</span><b class="num">${pr.t} ${isZh ? '个月' : 'mo'}</b></div>
          <div class="lk-r-line"><span>${isZh ? '隐含折价率 (P = 0.99ᵗ)' : 'Implied Rate'}</span><b class="num">${pr.buyRate.toFixed(3)}</b></div>
          <div class="lk-r-line"><span>${isZh ? '发行方限时费用' : 'Issuer Fee'}</span><b class="is-buy">0% ($0)</b></div>`;
      }
      return;
    }
    if (el.dataset.lkVstratIn) {
      state.vaultStratDraft[el.dataset.lkVstratIn] = Number(el.value) || 0;
      const v = getSelectedVault();
      const badge = document.querySelector('.lk-strat-toggle .num');
      if (v && badge) {
        const pass = v.estNumericPct >= (Number(state.vaultStratDraft.minThreshold) || 0);
        badge.style.color = pass ? 'var(--buy-bright)' : 'var(--warn)';
        badge.textContent = `${pass ? '✓ PASS' : '⚠ 门槛拦截'} ${state.vaultStratOpen ? '▴' : '▾'}`;
      }
      return;
    }
    if (el.dataset.lkMcpArg) {
      const key = el.dataset.lkMcpArg;
      if (key === 'market') return; // Handled once in change event
      const tool = state.mcpActiveTool;
      state.mcpDraft[tool][key] = key === 'amountUsd' || key === 'tierPct' ? Number(el.value) : el.value;
      return;
    }
    if (el.dataset.lkNodeappIn) {
      const k = el.dataset.lkNodeappIn;
      state.nodeAppDraft[k] = k === 'communitySize' || k === 'expectedMonthlyVolUsd' ? Number(el.value) : el.value;
      if (k === 'expectedMonthlyVolUsd') {
        el.style.setProperty('--pct', `${Math.round(((state.nodeAppDraft.expectedMonthlyVolUsd - 1000000) / 19000000) * 100)}%`);
      }
      const lbl = document.getElementById('lkNodeAppVolLbl');
      if (lbl) lbl.textContent = fmtCompact(state.nodeAppDraft.expectedMonthlyVolUsd);
      const prev = document.getElementById('lkNodeAppPreview');
      if (prev) {
        const d = state.nodeAppDraft;
        const autoTier = computeNodeTierAuto(d.regionCode, d.communitySize, d.expectedMonthlyVolUsd);
        const calc = computeNodeYieldBreakdown(d.expectedMonthlyVolUsd, 'blended', autoTier.tierPct);
        prev.innerHTML = `
          <div class="lk-r-line is-hero"><span>${esc(state.lang === 'zh' ? autoTier.badgeZh : autoTier.badgeEn)}</span><b class="num">${fmtUsd(calc.monthlyNodePayout)}/mo</b></div>
          <div class="lk-r-line"><span>${state.lang === 'zh' ? '预计年化节点激励池' : 'Annualized Pool'}</span><b class="num is-buy">${fmtUsd(calc.annualNodePayout)} AIUSD</b></div>
          <div class="lk-r-line"><span>${state.lang === 'zh' ? '社区早期 Gas 补贴' : 'User Gas Cost'}</span><b class="is-buy">$0.00 (协议金库全额补贴)</b></div>`;
      }
      return;
    }
    if (el.id === 'lk15ComputeInput') {
      state.computeAmtUsd = Math.max(1000, Number(el.value) || 1000);
      patchFrontstage();
      return;
    }
    if (el.dataset.lk15Residual) {
      state.computeResidualPct = Number(el.value);
      patchFrontstage();
      return;
    }
    if (el.id === 'lkOmnibarInput') {
      state.omnibarInput = el.value;
      return;
    }
    if (el.dataset.lkMandateSlider) {
      const k = el.dataset.lkMandateSlider;
      state.mandate[k] = Number(el.value);
      savePersisted();
      patchTicket();
      if (state.stageView === 'arena') patchStage();
      return;
    }
    if (el.dataset.lkCalc) {
      const k = el.dataset.lkCalc;
      if (k === 'U') state.calcU = Math.max(1000, Number(el.value) || 1000);
      if (k === 'm') state.calcM = Math.max(500, Number(el.value) || 500);
      if (k === 'q') state.calcQ = clamp(Number(el.value) || 0.99, 0.90, 0.999);
      const t = Number((state.calcU / state.calcM).toFixed(1));
      const buy = Math.round(1000 * Math.pow(state.calcQ, t));
      const sell = Math.round(1000 * Math.min(0.90, Math.pow(state.calcQ, 2 * t)));
      const out = document.getElementById('lkCalcOut');
      if (out) out.textContent = `t=${t}m · Buy $${buy} · Sell $${sell}`;
      if (state.calcOverlayEnabled && state.market === 'amm') patchAmmLiveDuringSliderDrag();
    }
  });

  root.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.lk15Scope) {
      if (el.dataset.lk15Scope === 'cashflow') state.pluginAllowCashflow = el.checked;
      if (el.dataset.lk15Scope === 'compute') state.pluginAllowCompute = el.checked;
      patchFrontstage();
      return;
    }
    if (el.dataset.lkFrontAuto) {
      state.agentMode = el.checked ? 'autopilot' : 'copilot';
      if (state.agentMode === 'autopilot') {
        startAutoPilotLoop();
        showToast(state.lang === 'zh' ? '自动守护已开启（每次最多执行 3 笔，随时可一键暂停）' : 'Auto-Guard enabled (up to 3 fills).');
      } else {
        stopAutoPilotLoop();
        showToast(state.lang === 'zh' ? '已暂停自动守护，切回人工确认模式' : 'Auto-Guard paused.');
      }
      savePersisted();
      patchFrontstage();
      return;
    }
    if (el.id === 'lkMcpSyncPos') { state.mcpSyncToPortfolio = el.checked; return; }
    if (el.dataset.lkCalcPin) { state.calcOverlayEnabled = el.checked; if (state.market === 'amm') patchAmmLiveDuringSliderDrag(); return; }
    if (el.dataset.lkMcpArg) {
      const key = el.dataset.lkMcpArg;
      const tool = state.mcpActiveTool;
      state.mcpDraft[tool][key] = key === 'amountUsd' || key === 'tierPct' ? Number(el.value) : el.value;
      if (key === 'market') {
        state.mcpDraft[tool].assetId = el.value === 'preipo' ? PREIPO_POOLS[0].id : (state.projects[0]?.domain || 'pingo.ai');
        patchStage();
      }
    }
  });

  // Zero-rebuild rAF SVG Crosshair (only on AMM curve view)
  root.addEventListener('pointermove', (e) => {
    if (state.market !== 'amm' || state.ammChartView !== 'curve') return;
    if (!e.target.closest?.('#lkAmmSvg')) return;
    chPendingPos = { x: e.clientX, y: e.clientY };
    if (!chRafId) {
      chRafId = requestAnimationFrame(() => {
        chRafId = 0;
        if (chPendingPos) updateAmmCrosshairInPlace(chPendingPos.x, chPendingPos.y);
      });
    }
  });

  root.addEventListener('pointerout', (e) => {
    const svg = document.getElementById('lkAmmSvg');
    if (svg && !svg.contains(e.relatedTarget)) hideAmmCrosshair();
  });

  root.addEventListener('submit', (e) => {
    if (e.target.id === 'lk15ComputeForm') {
      e.preventDefault();
      const pool = COMPUTE_POOLS.find((p) => p.id === state.selectedComputeId) || COMPUTE_POOLS[0];
      const res = executeComputeOrder(pool, state.side, state.computeAmtUsd, state.computeMode, state.computeResidualPct, 'YOU');
      if (res.ok) patchFrontstage();
      return;
    }

    if (e.target.id === 'lk15TwinCmdForm') {
      e.preventDefault();
      if (imeComposing) return;
      const inp = document.getElementById('lk15TwinCmdIn');
      const txt = (inp?.value || '').trim();
      if (!txt) return;
      inp.value = '';
      if (/phala|b300|rubin|nvl72|算力|数据中心|gpu|租赁/i.test(txt)) {
        state.v15Page = 'markets';
        state.assetClass = 'compute';
        state.selectedComputeId = /rubin|nvl72/i.test(txt) ? 'phala-rubin-nvl72' : 'phala-b300-fleet';
        if (/租赁|lease/i.test(txt)) state.computeMode = 'lease';
        const m = txt.match(/\$?\s*(\d+(?:\.\d+)?)\s*[kK]/);
        if (m) state.computeAmtUsd = Math.max(1000, Math.round(Number(m[1]) * 1000));
        state.side = /sell|卖|退/i.test(txt) ? 'sell' : 'buy';
        patchFrontstage();
        showToast(state.lang === 'zh' ? '分身已定位到算力借贷池并填好方案，确认即可执行' : 'Twin loaded Compute Debt proposal');
        return;
      }
      if (/pre-?ipo|spacex|databricks|stripe/i.test(txt)) {
        state.v15Page = 'markets';
        state.assetClass = 'more';
        state.moreSubMarket = 'preipo';
        state.market = 'preipo';
        patchFrontstage();
        showToast(state.lang === 'zh' ? '分身已切至 Pre-IPO 三层底池' : 'Switched to Pre-IPO pool');
        return;
      }
      state.v15Page = 'markets';
      state.assetClass = 'cashflow';
      state.market = 'amm';
      const co = state.projects.find((p) => txt.toLowerCase().includes(p.name.toLowerCase()));
      if (co) state.selectedAmmDomain = co.domain;
      patchFrontstage();
      showToast(state.lang === 'zh' ? `分身已为你打开 ${co ? co.name : '现金流池'} 实时报价` : 'Twin loaded cashflow quote');
      return;
    }

    if (e.target.id === 'lkOmnibarForm') {
      e.preventDefault();
      if (imeComposing) return;
      const inp = document.getElementById('lkOmnibarInput');
      const q = (inp?.value || state.omnibarInput || '').trim();
      if (!q) {
        dispatchSwarmIntent(state.lang === 'zh' ? SWARM_PRESETS[0].promptZh : SWARM_PRESETS[0].promptEn);
        return;
      }
      dispatchSwarmIntent(q);
      return;
    }

    if (e.target.id === 'lkCopilotForm') {
      e.preventDefault();
      if (imeComposing) return;
      const inp = document.getElementById('lkCopilotInput');
      if (!inp || !inp.value.trim()) return;
      const q = inp.value.trim();
      inp.value = '';
      askCopilot(q);
      return;
    }

    if (e.target.id === 'lkNodeApplyForm') {
      e.preventDefault();
      const d = state.nodeAppDraft;
      const name = String(d.nodeName || '').trim() || `${d.regionCode} Community Desk`;
      const autoTier = computeNodeTierAuto(d.regionCode, d.communitySize, d.expectedMonthlyVolUsd);
      const mixMap = {
        balanced: { ammPct: 40, preipoPct: 30, vaultPct: 30 },
        vault_heavy: { ammPct: 25, preipoPct: 25, vaultPct: 50 },
        preipo_heavy: { ammPct: 25, preipoPct: 50, vaultPct: 25 },
        amm_heavy: { ammPct: 55, preipoPct: 25, vaultPct: 20 },
      };
      const mix = mixMap[d.mixPreset] || mixMap.balanced;
      const calc = computeNodeYieldBreakdown(d.expectedMonthlyVolUsd, 'blended', autoTier.tierPct, mix);
      const suffix = Date.now().toString(36).slice(-4).toUpperCase();
      const rec = {
        applicationId: `ND-${d.regionCode.slice(0, 2).toUpperCase()}-${suffix}`,
        draftNodeId: `sandbox-${d.regionCode.slice(0, 2).toLowerCase()}-${suffix.toLowerCase()}`,
        nodeName: name,
        regionCode: d.regionCode,
        communitySize: d.communitySize,
        expectedMonthlyVolUsd: d.expectedMonthlyVolUsd,
        businessMix: mix,
        tierPct: autoTier.tierPct,
        monthlyPayoutUsd: calc.monthlyNodePayout,
        launchGasPoolUsd: clamp(Math.round(d.expectedMonthlyVolUsd * 0.005), 10000, 35000),
        sandboxTokenMask: `loka_sbx_••••_${suffix.toLowerCase()}`,
        mountedInWatchlist: false,
        mode: 'DEMO_SIMULATED',
      };
      state.nodeApplications.unshift(rec);
      state.activeNodeAppId = rec.applicationId;
      savePersisted();
      patchOverlays();
      return;
    }

    if (e.target.id === 'lkOrderForm') {
      e.preventDefault();
      let ok = false;
      if (state.market === 'amm') {
        const co = getSelectedAmm();
        if (co) {
          if (state.orderMode === 'twin_limit') {
            ok = createTwinLimitOrder(co, state.side, state.faceValue, state.side === 'buy' ? state.limitTargetBuyPer1000 : state.limitTargetSellPer1000);
            if (ok) {
              state.benchTab = 'portfolio';
              state.portfolioSubTab = 'open_orders';
              patchAll();
            }
            return;
          }
          ok = executeAmmOrder(co, state.side, state.faceValue, 'YOU').ok;
        }
      } else if (state.market === 'preipo') {
        ok = executePreipoOrder(getSelectedPreipo(), state.side, state.preipoQtyUsd, 'YOU').ok;
      } else if (state.market === 'vault') {
        ok = executeVaultJoin(getSelectedVault(), state.vaultAmtUsd);
      }
      if (ok) {
        state.benchTab = 'portfolio';
        state.portfolioSubTab = 'positions';
        patchAll();
      }
    }
  });
}

function startLiveTapeLoop() {
  setInterval(() => {
    if (document.hidden || state.tapePaused || !state.projects.length) return;
    state.tapeSeq += 1;
    pushTapeEvent(generateLiveTapeEvent(state.projects, state.tapeSeq));
  }, 5200);
}

async function boot() {
  applyTheme();
  mountShell();
  bindEvents();
  await loadMarketData();
  emitMcpTrace(
    'aiusd_balance',
    'MY_TWIN',
    { local_node_id: state.selectedNodeId, agent: 'My-Twin #0x7e4a' },
    { available_aiusd: state.wallet.aiusdBalance, gas_rebate_tier: '100% Subsidized', agents_online: 4 },
    true,
    'AIUSD',
    14
  );
  emitMcpTrace(
    'aiusd_quote',
    'ORACLE',
    { market: 'amm', asset_id: state.selectedAmmDomain || 'pingo.ai', formula: 'P=q^t' },
    { buy_per_1000: 851, zkp_verified: true, risk_gate: 'NORMAL' },
    true,
    'Pingo',
    19
  );
  startArenaAutoDemo(false);
  startLiveTapeLoop();
}

boot();
