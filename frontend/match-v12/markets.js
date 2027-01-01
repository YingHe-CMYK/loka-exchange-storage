// Loka V16 — Pure Monochrome Black & White Institutional Exchange Terminal
// Architecture:
//   Topbar: LOKA | 现金流交易 | 数据中心 / 算力借贷   ...   MCP | 白/黑 | EN/中 | 登录
//   Level 1 (100% Full-Width): Institutional Leaderboards & Live Market Data (Zero clutter)
//   Level 2 (Click any row): Deep Asset Analytics + Right 380px Professional Twin Execution Dock
//   Standalone MCP Page (#mcp): Installable Plugin Landing for LokaChat Twin / Codex / Claude / Telegram / Dev Agents

import {
  SEED_FALLBACK_ASSETS,
  clamp,
  computeCashflowAiTelemetry,
  computePoolPricing,
  computeWaterfallScenarios,
  esc,
  fmtCompact,
  fmtUsd,
  normalizeDiscoveryProject,
} from './data.js';
import {
  ARENA_AGENTS,
  COMPUTE_POOLS,
  computeGpuAiTelemetry,
  computeGpuExitSettlement,
  computeGpuLoanProjection,
} from './compute.js';
import { createEngineClient, engineMessage } from './engine-client.js';
import { createTwinPanel } from './twin-panel.js';


const money = fmtUsd;
const px = (n) => `$${Number(n).toFixed(1).replace(/\.0$/, '')}`;
/** Splits a sale into what arrived at once and what the pool still held back at that time. */
const heldText = (f, t) => t(`成交时到账 ${money(f.receivedUsd, 2)}，暂扣 ${money(f.heldUsd, 2)}`, `Received at the time ${money(f.receivedUsd, 2)}, held ${money(f.heldUsd, 2)}`);
/** Where a cashflow price comes from: the engine, nowhere yet ('none'), or this page's own estimate ('model'). */
const quoteOf = (item) => (item.gpu || computePoolPricing(item, 1).quoted ? 'engine' : item.engineListed ? 'none' : 'model');
const amt = (n) => money(n, Number.isInteger(Number(n)) ? 0 : 2);
const pct = (n, d = 1) => `${Number(n || 0).toFixed(d)}%`;

const ICON_BACK =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5m6-6-6 6 6 6"/></svg>';
const ICON_SEARCH =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const ICON_SUN =
  '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/></svg>';
const ICON_MOON =
  '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>';
const ICON_GEAR =
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/></svg>';

function nowClock() {
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((x) => String(x).padStart(2, '0')).join(':');
}

export function createInitialV16State(overrides = {}) {
  const seedProjects = SEED_FALLBACK_ASSETS.map((o, i) => normalizeDiscoveryProject(o, i))
    .filter(Boolean)
    .map((p) => ({ ...p, date: '2026-12', basis: 'Stripe / Bank Verified' }));

  return {
    tab: 'cash', // 'cash' | 'gpu' | 'mcp'
    selectedId: '',
    theme: 'light', // 'light' | 'dark'
    lang: 'zh', // 'zh' | 'en'
    loading: false,
    account: null,
    twinProfile: null, // { name: 'sepera.twin', riskTier: 'balanced', registeredAt }
    twinEditOpen: false,
    twinNameDraft: '',
    twinRiskDraft: 'balanced', // 'conservative' | 'balanced' | 'growth'
    twinPromptHighlight: false,
    pendingIntent: null,

    // Market data
    projects: seedProjects,
    dataSource: 'SEED',
    query: '',
    riskFilter: 'all', // 'all' | 'NORMAL' | 'WATCH'
    gpuFilter: 'all', // 'all' | 'verified' | 'benchmark'
    sort: 'value',
    desc: true,

    // Detail analytics & Binance-grade AI-Native trading terminal state
    cashTab: 'curve', // 'curve' | 'stress' | 'receipts' | 'fundamentals'
    chartMode: 'kline', // 'kline' | 'depth' | 'model'
    chartOverlayFair: true,
    chartOverlayPins: true,
    chartOverlayGuard: true,
    tf: '1H', // '15m' | '1H' | '4H' | '1D' | '1W'
    obTab: 'book', // 'book' | 'trades'
    bottomTab: 'flow', // 'flow' | 'a2a' | 'positions' | 'orders' | 'fills' | 'asset'
    execAlgo: 'optimal', // 'optimal' | 'iceberg' | 'dark_rfq'
    useA2aRoute: true,
    expandedRowId: '',
    stressRatio: 1.0, // 0.50 .. 1.50
    computeMode: 'profit_share', // 'profit_share' | 'lease'
    residualPct: 50, // 0 .. 100
    selectedFleetCell: 0,
    liveActiveAgents: 312,
    liveLatencyMs: 112,
    liveFillsPerMin: 48,
    livePipeStep: 2,
    networkFeed: [
      {
        ts: '17:58:42',
        stage: 'FILL',
        assetId: 'sembly.ai',
        textZh: '模拟成交 · Pool(Sembly AI) · Buy $10,000 @ $904（低于模型估值 $914 · 首损缓冲 20%）',
        textEn: 'Sim Fill · Pool(Sembly AI) · Buy $10,000 @ $904 (Model $914 · 20% Buffer)',
      },
      {
        ts: '17:58:39',
        stage: 'RISK',
        assetId: 'phala-b300-fleet',
        textZh: '风控校验 · Phala B300 · 19/32 节点在线 · Hillsboro 504kW · Loss Payee $12.5M',
        textEn: 'Risk Check · Phala B300 · 19/32 Nodes · Hillsboro 504kW · Loss Payee $12.5M',
      },
      {
        ts: '17:58:35',
        stage: 'RFQ',
        assetId: 'pingo.ai',
        textZh: 'RFQ 询价 · Pool(Pingo) · $15,000 · Buy $923 vs 模型估值 $935（回款周期 8 mo）',
        textEn: 'RFQ Quote · Pool(Pingo) · $15,000 · Buy $923 vs Model $935 (8m Payback)',
      },
      {
        ts: '17:58:31',
        stage: 'QUOTE',
        assetId: 'moltsets.com',
        textZh: '定价更新 · MoltSets · P = qᵗ 测算 Buy $904 · 20% 首损缓冲 + -40% 熔断线',
        textEn: 'Pricing · MoltSets · P = q^t Buy $904 · 20% First-Loss + -40% Circuit Breaker',
      },
    ],

    // Right 380px Execution Dock state
    execMode: 'confirm', // 'managed' (托管) | 'confirm' (确认)
    managedCapUsd: 10000,
    managedCircuitBreaker: true,
    managedCmdDraft: '',
    side: 'buy', // 'buy' | 'sell'
    orderType: 'market', // 'market' | 'limit'
    limitBuyPer1000: 880,
    limitDraft: '880',
    amount: 5000,
    amountDraft: '5000',
    review: false,
    notice: '',
    noticeTone: 'info', // 'info' | 'warn' | 'ok'

    // Portfolio & Ledger (Zone D)
    balanceUsd: 50000,
    ledgerTab: 'positions', // 'positions' | 'orders' | 'fills'
    positions: [],
    openOrders: [],
    fills: [],

    // MCP Standalone Landing state
    mcpHost: 'lokachat', // 'lokachat' | 'codex' | 'claude' | 'telegram' | 'dev'
    mcpMaxTxUsd: 10000,
    mcpAllowCashflow: true,
    mcpAllowCompute: true,
    mcpAutoCircuit: true,
    mcpCopied: false,
    mcpSandboxOutput: null,

    // V18 Autonomous Agent Trading Engine state (Zero chatboxes)
    agentStrategy: 'dual_engine', // 'cashflow_arb' | 'gpu_yield' | 'dual_engine'
    agentRunning: false,
    agentCycleCount: 0,
    agentSessionFills: 0,
    pendingProposal: null, // { id, tab, assetId, assetName, counterparty, side, faceValue, payUsd, estGainLabel, reason, mode }
    agentLog: [
      {
        ts: '17:24:10',
        stage: 'SCAN',
        textZh: 'Agent 引擎就绪 · 已接入 13 个核验现金流池 + 4 个算力借贷池实时报价',
        textEn: 'Agent engine ready · Connected to 13 cashflow + 4 GPU debt pools',
      },
      {
        ts: '17:24:18',
        stage: 'A2A',
        textZh: 'Tokyo-Yield-Agent ↔ Pool-Agent(phala-b300) · 核验 Loss Payee $12.5M 生效',
        textEn: 'Tokyo-Yield-Agent ↔ Pool-Agent(phala-b300) · Loss Payee $12.5M verified',
      },
      {
        ts: '17:24:25',
        stage: 'BUY',
        textZh: 'Cashflow-Discount-Twin 自动成交 Buy Sembly AI · $4,520（20% 首损零亏保护）',
        textEn: 'Cashflow-Discount-Twin filled Buy Sembly AI · $4,520 (20% first-loss active)',
      },
    ],
    ...overrides,
  };
}

function getEffectiveTwin(st) {
  if (st.twinProfile && typeof st.twinProfile.name === 'string' && st.twinProfile.name.trim()) {
    return {
      name: st.twinProfile.name.trim(),
      riskTier: st.twinProfile.riskTier || 'balanced',
      source: 'local',
    };
  }
  const apiTwin = st.account?.twin;
  if (st.account?.user_id && apiTwin?.registered === true && typeof apiTwin.name === 'string' && apiTwin.name.trim()) {
    return {
      name: apiTwin.name.trim(),
      riskTier: apiTwin.riskTier || 'balanced',
      source: 'account',
    };
  }
  return null;
}

export function resolveActiveAsset(st) {
  if (!st.selectedId) return null;
  const target = String(st.selectedId).toLowerCase();
  if (st.tab === 'gpu') {
    return buildComputeRows().find((p) => String(p.id).toLowerCase() === target) || null;
  }
  const found = buildCashflowRows(st.projects).find((p) => String(p.id).toLowerCase() === target);
  if (found) return found;
  const fallback = SEED_FALLBACK_ASSETS.map((o, i) => normalizeDiscoveryProject(o, i)).filter(Boolean);
  return buildCashflowRows(fallback).find((p) => String(p.id).toLowerCase() === target) || null;
}

let seqCounter = 1;
function makeId(prefix) {
  seqCounter += 1;
  return `${prefix}-${Date.now().toString(36).slice(-4).toUpperCase()}${String(seqCounter).padStart(2, '0')}`;
}

export function buildV16McpSnippet(st) {
  const maxTx = Math.max(1000, Number(st.mcpMaxTxUsd) || 10000);
  const scopes = [
    ...(st.mcpAllowCashflow ? ['cashflow:buy', 'cashflow:sell'] : []),
    ...(st.mcpAllowCompute ? ['compute_debt:buy', 'compute_debt:sell'] : []),
    'markets:read',
    'pricing:quote',
  ];
  const circuitFlag = st.mcpAutoCircuit ? 'auto_pause_40pct=true' : 'auto_pause_40pct=false';

  if (st.mcpHost === 'lokachat') {
    return `# 在 LokaChat 分身中一键安装 Loka MCP 交易插件
/plugin install @loka/mcp-server
/policy set max_order_usd=${maxTx} ${circuitFlag} scopes=${scopes.join(',')}

# 装好后直接对分身下达交易指令：
"查看 Phala B300 算力债与 Pingo 现金流实时报价，各 Buy $5,000，触发 -40% 自动停盘"`;
  }
  if (st.mcpHost === 'codex') {
    return `# Codex CLI 一行注册 Loka MCP 插件
codex mcp add loka-exchange -- npx -y @loka/mcp-server \\
  --max-order-usd ${maxTx} \\
  --scopes "${scopes.join(',')}" \\
  --circuit-breaker ${st.mcpAutoCircuit ? 'on' : 'off'}`;
  }
  if (st.mcpHost === 'claude') {
    return JSON.stringify(
      {
        mcpServers: {
          'loka-exchange': {
            command: 'npx',
            args: ['-y', '@loka/mcp-server'],
            env: {
              LOKA_API_KEY: '<YOUR_SCOPED_KEY>',
              LOKA_MAX_ORDER_USD: String(maxTx),
              LOKA_SCOPES: scopes.join(','),
              LOKA_AUTO_PAUSE_40PCT: String(Boolean(st.mcpAutoCircuit)),
            },
          },
        },
      },
      null,
      2
    );
  }
  if (st.mcpHost === 'telegram') {
    return `# 在 Telegram Bot 中挂载 Loka MCP
1. 向 @LokaTwinBot 发送配对指令：
   /bind_mcp max_order=${maxTx} ${circuitFlag}
2. 群聊或私聊直接执行：
   /quote phala-b300-fleet
   /buy pingo.ai 5000 limit=880`;
  }
  return `// 外部开发者 Agent 接入 Loka MCP SDK
import { createLokaMcpClient } from '@loka/mcp-server';

const loka = createLokaMcpClient({
  apiKey: process.env.LOKA_API_KEY,
  policy: {
    maxOrderUsd: ${maxTx},
    autoCircuitBreaker: ${Boolean(st.mcpAutoCircuit)},
    scopes: ${JSON.stringify(scopes)},
  },
});

const quote = await loka.call('quote_pricing', { market: 'cashflow', assetId: 'pingo.ai', side: 'Buy', amountUsd: 5000 });
const gpu   = await loka.call('simulate_compute_structure', { assetId: 'phala-b300-fleet', mode: 'profit_share', residualPct: 50 });`;
}

export function computeAiAssetSignal(item, isZh = true, stressRatio = 1.0, residualPct = 50) {
  if (item.gpu) {
    const covRatio = item.facilityUsd > 0 ? item.equipmentValueUsd / item.facilityUsd : 1.2;
    const isVerified = item.listingTier === 'verified';
    const proj = computeGpuLoanProjection(item, 10000, item.defaultMode || 'profit_share', residualPct);
    const score = clamp(
      Math.round(80 + (isVerified ? 9 : 2) + Math.min(5, covRatio * 2.5) + (item.aprHigh >= 20 ? 3 : 1)),
      76,
      97
    );
    const badge = isVerified
      ? isZh
        ? `AI ${score} · 实盘优先`
        : `AI ${score} · Verified Top`
      : isZh
        ? `AI ${score} · 基准对比`
        : `AI ${score} · Benchmark`;
    const thesis = isZh
      ? `${item.operator} ${item.hardware}，财产险 Loss Payee ${fmtCompact(item.insurance?.propertyLimitUsd || 0)} 第一顺位保障；当前模式按 $10K 测算总回款 ${money(proj.totalCashbackUsd)}（单利年化 ${proj.estAprPct}%）。`
      : `${item.operator} ${item.hardware} with ${fmtCompact(item.insurance?.propertyLimitUsd || 0)} Loss Payee lien; $10K projects ${money(proj.totalCashbackUsd)} total return (${proj.estAprPct}% simple APR).`;
    return { score, badge, thesis, tone: isVerified ? 'buy' : 'neutral' };
  }

  const pr = computePoolPricing(item, stressRatio);
  const netRet = pr.buyPer1000 > 0 ? Number((((1000 - pr.buyPer1000) / pr.buyPer1000) * 100).toFixed(1)) : 0;
  const zeroLossDrop = (20 + netRet).toFixed(1);
  const paused = pr.riskState === 'AI_RISK_PAUSE';
  const mrrBonus = item.mrr >= 100000 ? 10 : item.mrr >= 40000 ? 6 : 2;
  const termBonus = pr.t <= 10 ? 5 : 2;
  const score = paused ? 48 : clamp(Math.round(76 + mrrBonus + termBonus + Math.min(5, netRet * 0.35)), 72, 96);
  const badge = paused
    ? isZh
      ? `AI ${score} · 熔断停盘`
      : `AI ${score} · Halted`
    : score >= 90
      ? isZh
        ? `AI ${score} · 建议 Buy`
        : `AI ${score} · Buy Signal`
      : isZh
        ? `AI ${score} · 首损稳健`
        : `AI ${score} · Buffered`;
  const thesis = paused
    ? isZh
      ? `营收跌破 -40% 阈值，Twin AI 已自动触发熔断停盘并冻结新增 Buy，优先保护存量回款。`
      : `Revenue breached -40% circuit breaker; Twin AI froze new Buy fills to protect existing holders.`
    : isZh
      ? `月收 ${amt(item.mrr)} · ${pr.t}m 回款，当前 Buy $${pr.buyPer1000}（净赚 +${netRet}%）；叠加 20% 首损后回款缺口达 -${zeroLossDrop}% 仍不亏本金。`
      : `MRR ${amt(item.mrr)} over ${pr.t}m at Buy $${pr.buyPer1000} (+${netRet}%); 20% first-loss buffer protects principal down to -${zeroLossDrop}%.`;
  return { score, badge, thesis, tone: paused ? 'sell' : score >= 90 ? 'buy' : 'neutral' };
}

export function runTwinAiQuery(rawText, st) {
  const isZh = st.lang === 'zh';
  const q = String(rawText || '').trim();
  const qLow = q.toLowerCase();
  const cashRows = buildCashflowRows(st.projects)
    .map((r) => ({ ...r, ai: computeAiAssetSignal(r, isZh) }))
    .sort((a, b) => b.ai.score - a.ai.score);
  const gpuRows = buildComputeRows()
    .map((r) => ({ ...r, ai: computeAiAssetSignal(r, isZh) }))
    .sort((a, b) => b.ai.score - a.ai.score);
  const twinName = getEffectiveTwin(st)?.name || 'Twin AI';

  // 1. Phala Profit-Share vs Lease comparison
  if (/phala|b300|nvl72|利润|租赁|算力|gpu|lease/i.test(qLow) && !/组合|配置|分散|alloc/i.test(qLow)) {
    const b300 = gpuRows.find((p) => p.id === 'phala-b300-fleet') || gpuRows[0];
    const nvl = gpuRows.find((p) => p.id === 'phala-rubin-nvl72') || gpuRows[1] || b300;
    const ps50 = computeGpuLoanProjection(b300, 10000, 'profit_share', 50);
    const lease = computeGpuLoanProjection(nvl, 10000, 'lease', 50);
    return {
      kind: 'compare_gpu',
      title: isZh ? `${twinName} 研判 · Phala 利润分成 70% vs 36期固定租赁` : `${twinName} · Phala Profit-Share vs 36m Lease`,
      summary: isZh
        ? `按 $10,000 本金测算：Phala B300 利润分成（50% 残值）预计每季分红 ${money(ps50.quarterlyPayoutUsd)} + 退出回收 ${money(ps50.exitSettlementUsd)} = 合计 ${money(ps50.totalCashbackUsd)}；Vera Rubin NVL72 36 期租赁每月固定回款 ${money(lease.monthlyPayoutUsd)}，合计 ${money(lease.totalCashbackUsd)}（1.20×，波动最低）。`
        : `On $10,000: B300 Profit-Share (50% residual) totals ${money(ps50.totalCashbackUsd)} (${money(ps50.quarterlyPayoutUsd)}/Q); NVL72 36m Lease pays fixed ${money(lease.monthlyPayoutUsd)}/mo totaling ${money(lease.totalCashbackUsd)} (1.20x).`,
      items: [
        {
          label: isZh ? 'Phala · DGX B300（70% 利润分成）' : 'Phala · DGX B300 (70% Profit-Share)',
          meta: isZh ? `AI ${b300.ai.score} · 季分 ${money(ps50.quarterlyPayoutUsd)} · 残值退出 ${money(ps50.exitSettlementUsd)}` : `AI ${b300.ai.score} · ${money(ps50.quarterlyPayoutUsd)}/Q`,
          href: `#gpu/${encodeURIComponent(b300.id)}`,
        },
        {
          label: isZh ? 'Phala · Vera Rubin NVL72（36期租赁）' : 'Phala · Vera Rubin NVL72 (36m Lease)',
          meta: isZh ? `AI ${nvl.ai.score} · 月付 ${money(lease.monthlyPayoutUsd)} · Loss Payee $34M` : `AI ${nvl.ai.score} · ${money(lease.monthlyPayoutUsd)}/mo`,
          href: `#gpu/${encodeURIComponent(nvl.id)}`,
        },
      ],
      execPlan: [
        { tab: 'gpu', id: b300.id, name: b300.code, amount: 5000, mode: 'profit_share' },
        { tab: 'gpu', id: nvl.id, name: nvl.code, amount: 5000, mode: 'lease' },
      ],
    };
  }

  // 2. Full-market -40% stress test & circuit breaker diagnostics
  if (/压力|40%|风险|预警|首损|熔断|stress|risk/i.test(qLow)) {
    const top3 = cashRows.slice(0, 3);
    return {
      kind: 'stress_scan',
      title: isZh ? `${twinName} 全盘风控扫描 · -40% 营收压力与 20% 首损验算` : `${twinName} Risk Scan · -40% Shock & 20% First-Loss`,
      summary: isZh
        ? `已对全部 ${cashRows.length} 个现金流池执行 -20% / -40% 压力验算：20% 缺口内所有池均由首损缓冲 100% 吸收（买方本金零损）；当月收偏离 ≤ -40% 时，AI 自动熔断冻结新增 Buy。以下 3 个标的抗跌安全边际最高：`
        : `Stress-tested all ${cashRows.length} cashflow pools: 20% first-loss fully absorbs up to -20% shortfall; <= -40% triggers AI circuit breaker. Top resilient pools:`,
      items: top3.map((r) => ({
        label: `${r.name} (${r.sub})`,
        meta: isZh
          ? `月收 ${amt(r.mrr)} · 零亏容错 -${(20 + r.netReturnPct).toFixed(1)}% · Buy $${r.buyPer1000}`
          : `MRR ${amt(r.mrr)} · Zero-loss down to -${(20 + r.netReturnPct).toFixed(1)}%`,
        href: `#cash/${encodeURIComponent(r.id)}`,
      })),
      execPlan: top3.slice(0, 1).map((r) => ({ tab: 'cash', id: r.id, name: r.name, amount: 5000 })),
    };
  }

  // 3. Multi-asset portfolio allocation ($10,000 cashflow + GPU debt)
  if (/配置|组合|分散|买|buy|10000|10,000|1万|5000|alloc/i.test(qLow)) {
    const kMatch = q.match(/\$?\s*(\d+(?:\.\d+)?)\s*[kK]\b/);
    const bigMatch = q.match(/\$?\s*(\d{1,3}(?:,\d{3})+|\d{4,7})\b/);
    let budget = 10000;
    if (kMatch) budget = Math.round(Number(kMatch[1]) * 1000);
    else if (bigMatch) budget = Math.round(Number(bigMatch[1].replace(/,/g, '')));
    budget = clamp(Math.round(budget / 1000) * 1000, 2000, 25000);
    const cashAmt = Math.max(1000, Math.floor(budget / 2000) * 1000);
    const gpuAmt = Math.max(1000, budget - cashAmt);
    const bestCash = cashRows[0];
    const bestGpu = gpuRows[0];

    return {
      kind: 'allocate',
      title: isZh ? `${twinName} 跨品类组合建议 · ${money(budget)}（现金流 + 算力债）` : `${twinName} Cross-Asset Plan · ${money(budget)}`,
      summary: isZh
        ? `按风险收益比最优分配 ${money(budget)}：50% 买入高月收现金流池 ${bestCash.name}（Buy $${bestCash.buyPer1000} · 20% 首损保护），50% 配置实盘算力债 ${bestGpu.code}（Loss Payee 保险第一顺位）。点击下方按钮可由 Twin 一键模拟成交。`
        : `Optimal ${money(budget)} split: 50% ${bestCash.name} cashflow (20% first-loss) + 50% ${bestGpu.code} insured GPU debt. Click below for 1-click Twin execution.`,
      items: [
        {
          label: `Buy ${bestCash.name} · ${money(cashAmt)}`,
          meta: isZh ? `${bestCash.ai.badge} · 月收 ${amt(bestCash.mrr)} · 净赚 +${bestCash.netReturnPct}%` : `${bestCash.ai.badge} · +${bestCash.netReturnPct}%`,
          href: `#cash/${encodeURIComponent(bestCash.id)}`,
        },
        {
          label: `Buy ${bestGpu.nameZh} · ${money(gpuAmt)}`,
          meta: isZh ? `${bestGpu.ai.badge} · 年化 ${pct(bestGpu.aprLow, 1)}–${pct(bestGpu.aprHigh, 1)}` : `${bestGpu.ai.badge}`,
          href: `#gpu/${encodeURIComponent(bestGpu.id)}`,
        },
      ],
      execPlan: [
        { tab: 'cash', id: bestCash.id, name: bestCash.name, amount: cashAmt },
        { tab: 'gpu', id: bestGpu.id, name: bestGpu.code, amount: gpuAmt, mode: bestGpu.defaultMode || 'profit_share' },
      ],
    };
  }

  // 4. Default: AI Top 3 Leaderboard Scan
  const picks = [cashRows[0], cashRows[1], gpuRows[0]].filter(Boolean);
  return {
    kind: 'top_scan',
    title: isZh ? `${twinName} 全市场扫描 · AI 综合评分 Top 3 标的` : `${twinName} Market Scan · Top 3 AI-Rated Pools`,
    summary: isZh
      ? `已实时核验 ${cashRows.length} 个现金流池与 ${gpuRows.length} 个算力借贷池，按「月收覆盖度 + 首损安全边际 + 抵押保险顺位」筛出当前最高性价比 Top 3：`
      : `Scanned ${cashRows.length} cashflow pools and ${gpuRows.length} compute debt facilities by revenue coverage, first-loss safety, and insured lien:`,
    items: picks.map((p) => ({
      label: p.gpu ? (isZh ? p.nameZh : p.nameEn) : `${p.name} (${p.sub})`,
      meta: p.gpu
        ? `${p.ai.badge} · ${pct(p.aprLow, 1)}–${pct(p.aprHigh, 1)} · Loss Payee ${fmtCompact(p.insurance.propertyLimitUsd)}`
        : `${p.ai.badge} · Buy $${p.buyPer1000} · +${p.netReturnPct}%`,
      href: `#${p.gpu ? 'gpu' : 'cash'}/${encodeURIComponent(p.id)}`,
    })),
    execPlan: [
      { tab: 'cash', id: cashRows[0].id, name: cashRows[0].name, amount: 5000 },
    ],
  };
}

export const AGENT_STRATEGIES = [
  {
    id: 'cashflow_arb',
    nameZh: '现金流折价套利',
    nameEn: 'Cashflow Discount Arb',
    descZh: '自动扫描月收 ≥$40K · 净赚 ≥9% 自动 Buy · 20% 首损守护',
    descEn: 'Auto-Buy verified MRR ≥$40K pools with ≥9% net return',
  },
  {
    id: 'gpu_yield',
    nameZh: '算力债收益收割',
    nameEn: 'GPU Debt Yield Hunter',
    descZh: '自动配置 Phala B300 利润分成 70% & NVL72 36期租赁',
    descEn: 'Allocate across Phala B300 70% profit-share & NVL72 36m lease',
  },
  {
    id: 'dual_engine',
    nameZh: '跨品类双引擎轮动',
    nameEn: 'Cross-Asset Dual Engine',
    descZh: '50% 现金流 + 50% 算力债自动均衡 · -40% 自动熔断停盘',
    descEn: 'Auto-rebalance 50% Cashflow + 50% Insured GPU Debt',
  },
];

export function buildAgentTradeProposal(st, specificItem = null) {
  const isZh = st.lang === 'zh';
  const cashRows = buildCashflowRows(st.projects)
    .map((r) => ({ ...r, ai: computeAiAssetSignal(r, isZh) }))
    .sort((a, b) => b.ai.score - a.ai.score);
  const gpuRows = buildComputeRows()
    .map((r) => ({ ...r, ai: computeAiAssetSignal(r, isZh) }))
    .sort((a, b) => b.ai.score - a.ai.score);

  let target = specificItem;
  const listed = cashRows.filter((r) => quoteOf(r) === 'engine');
  if (!target && listed.length) {
    target = listed[(st.agentCycleCount || 0) % listed.length];
  } else if (!target) {
    const idx = st.agentCycleCount || 0;
    if (st.agentStrategy === 'cashflow_arb') {
      target = cashRows[idx % Math.max(1, Math.min(4, cashRows.length))];
    } else if (st.agentStrategy === 'gpu_yield') {
      target = gpuRows[idx % Math.max(1, Math.min(2, gpuRows.length))];
    } else {
      target = idx % 2 === 0 ? cashRows[Math.floor(idx / 2) % Math.max(1, Math.min(4, cashRows.length))] : gpuRows[Math.floor(idx / 2) % Math.max(1, Math.min(2, gpuRows.length))];
    }
  }
  if (!target) return null;

  const isGpu = Boolean(target.gpu);
  const cap = Math.max(1000, Math.min(Number(st.managedCapUsd) || 5000, 10000));
  const faceValue = Math.min(cap, st.balanceUsd >= cap ? cap : Math.max(1000, Math.floor(st.balanceUsd / 1000) * 1000));
  if (isGpu) {
    const mode = target.defaultMode || 'profit_share';
    const proj = computeGpuLoanProjection(target, faceValue, mode, st.residualPct || 50);
    const sig = computeAiAssetSignal(target, isZh, 1.0, st.residualPct || 50);
    return {
      id: makeId('PROP'),
      tab: 'gpu',
      assetId: target.id,
      assetName: isZh ? target.nameZh : target.nameEn,
      code: target.code,
      counterparty: `Pool-Agent(${target.code.toLowerCase()})`,
      side: 'buy',
      faceValue,
      payUsd: faceValue,
      mode,
      score: sig.score,
      priceLabel: `${proj.estAprPct}% APR`,
      estGainLabel: isZh ? `预计总回款 ${money(proj.totalCashbackUsd)}` : `Proj. ${money(proj.totalCashbackUsd)}`,
      reason: isZh
        ? `AI ${sig.score} 分 · Loss Payee ${fmtCompact(target.insurance.propertyLimitUsd)} 核验通过 · ${mode === 'profit_share' ? '70% 利润分成' : `${target.tenorMonths}期固定月租`}`
        : `AI ${sig.score} · Loss Payee ${fmtCompact(target.insurance.propertyLimitUsd)} verified`,
    };
  }

  const pr = computePoolPricing(target, st.stressRatio || 1.0);
  const payUsd = Math.round((pr.buyPer1000 * faceValue) / 1000);
  const netGain = Math.max(0, faceValue - payUsd);
  const sig = computeAiAssetSignal(target, isZh, st.stressRatio || 1.0);
  return {
    id: makeId('PROP'),
    tab: 'cash',
    assetId: target.id,
    assetName: target.name,
    code: target.code || target.name,
    counterparty: `Pool-Agent(${target.id})`,
    side: 'buy',
    faceValue,
    payUsd,
    mode: 'market',
    score: sig.score,
    priceLabel: `$${pr.buyPer1000}`,
    estGainLabel: isZh ? `到期净赚 +${money(netGain)}` : `Net +${money(netGain)}`,
    reason: isZh
      ? `AI ${sig.score} 分 · 月收 ${amt(target.mrr)} · Buy $${pr.buyPer1000} · 20% 首损安全`
      : `AI ${sig.score} · MRR ${amt(target.mrr)} · Buy $${pr.buyPer1000} · 20% buffer`,
  };
}

function formatTradingPair(item) {
  if (item?.gpu) return `${String(item.code || 'GPU').toUpperCase()} / USD`;
  const cleaned = String(item?.name || item?.domain || 'ASSET')
    .replace(/\.[a-z]+$/i, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)[0];
  const sym = (cleaned || item?.code || 'LOKA').slice(0, 9).toUpperCase();
  return `${sym} / USD`;
}

function renderEqualizer(isBuy = true) {
  return `<span class="v21-eq ${isBuy ? 'is-buy' : ''}" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>`;
}

function renderAgentIdenticon(hexStr = 'A9F2', running = false) {
  const seed = parseInt(String(hexStr).replace(/[^0-9A-F]/gi, ''), 16) || 0xa9f2;
  const rects = [];
  for (let y = 0; y < 5; y += 1) {
    for (let x = 0; x < 3; x += 1) {
      const bit = (seed >> ((y * 3 + x) % 16)) & 1;
      if (bit || (x === 2 && y === 2)) {
        rects.push(`<rect x="${x * 4 + 2}" y="${y * 4 + 2}" width="3.2" height="3.2" fill="currentColor"/>`);
        if (x < 2) {
          rects.push(`<rect x="${(4 - x) * 4 + 2}" y="${y * 4 + 2}" width="3.2" height="3.2" fill="currentColor"/>`);
        }
      }
    }
  }
  return `<span class="v21-identicon ${running ? 'is-running' : ''}" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24">${rects.join('')}</svg></span>`;
}

function renderA2APulseStrip(st) {
  const isZh = st.lang === 'zh';
  const t = (zh, en) => (isZh ? zh : en);
  const cashRows = buildCashflowRows(st.projects);
  const totalMrr = cashRows.reduce((s, r) => s + (r.value || 0), 0);
  const totalGpuEquip = COMPUTE_POOLS.reduce((s, p) => s + (p.equipmentValueUsd || 0), 0);
  const arbCount = cashRows.filter((r) => r.aiTel?.isArb).length;
  const liveEvent = (st.networkFeed || [])[0] || (st.agentLog || [])[0];
  const liveTxt = liveEvent ? (isZh ? liveEvent.textZh : liveEvent.textEn) : '';
  return `
    <div class="v19-pulse-strip" aria-label="AI-Native A2A Network Status">
      <div class="frame v19-pulse-inner">
        <span class="v19-pulse-tag">${renderEqualizer(true)}<span>A2A NETWORK LIVE</span></span>
        <span class="v19-pulse-item">${t('可交易池', 'POOLS')} <b class="num">${cashRows.length} ${t('现金流', 'Cashflow')} · ${COMPUTE_POOLS.length} ${t('算力债', 'GPU')}</b></span>
        <span class="v19-pulse-item">${t('核验月收总额', 'TOTAL MRR')} <b class="num">${fmtCompact(totalMrr)}</b></span>
        <span class="v19-pulse-item">${t('硬件抵押总值', 'GPU COLLATERAL')} <b class="num">${fmtCompact(totalGpuEquip)}</b></span>
        <button type="button" class="v21-pulse-arb-btn" data-a="risk-filter" data-v="ARB">${t(`折价池 ${arbCount} (P < 估值)`, `${arbCount} Discounted Pools`)}</button>
        <span class="v19-pulse-latest" id="v21LiveWire">${esc(liveTxt)}</span>
      </div>
    </div>`;
}

function renderMarketCategoryTabs(st) {
  const isZh = st.lang === 'zh';
  const t = (zh, en) => (isZh ? zh : en);
  const cashCount = (st.projects || []).length;
  const gpuCount = COMPUTE_POOLS.length;
  return `
    <div class="v19-cat-bar" role="tablist" aria-label="Asset Categories">
      <div class="v19-cat-tabs">
        <a href="#cash" data-nav="cash" class="v19-cat-tab ${st.tab === 'cash' ? 'active' : ''}">
          <span>${t('现金流交易', 'Cashflow Trading')}</span>
          <em class="num">${cashCount}</em>
        </a>
        <a href="#gpu" data-nav="gpu" class="v19-cat-tab ${st.tab === 'gpu' ? 'active' : ''}">
          <span>${t('数据中心 / 算力借贷', 'Data Center / GPU Debt')}</span>
          <em class="num">${gpuCount}</em>
        </a>
      </div>
      <div class="v19-cat-meta">
        <span class="v16-status-pill"><i class="live-dot"></i>${st.tab === 'gpu' ? t('硬件抵押 · 70%利润分成 / 36期租赁 · Loss Payee', 'GPU Collateral · Profit-Share / Lease · Loss Payee') : t('Stripe / 公开面板核验 · P = qᵗ 实时定价 · 20% 首损', 'Verified Cashflow · P = q^t Pricing · 20% First-Loss')}</span>
        <span class="v16-sim-pill">${t('模拟交易 · USD', 'SIMULATION · USD')}</span>
      </div>
    </div>`;
}

function renderHomeTwinCommandBar(st) {
  const isZh = st.lang === 'zh';
  const t = (zh, en) => (isZh ? zh : en);
  const twin = getEffectiveTwin(st);
  const isManaged = st.execMode === 'managed';
  const riskLabels = {
    conservative: t('稳健', 'Conservative'),
    balanced: t('平衡', 'Balanced'),
    growth: t('进取', 'Growth'),
  };

  const cashRows = buildCashflowRows(st.projects);
  const topArb = cashRows.slice().sort((a, b) => (b.aiTel?.basisBps || 0) - (a.aiTel?.basisBps || 0))[0];

  // V21 Glass Floor, Locked Trigger:
  // Left 58% = 0-second Live Public A2A Exchange Floor (Spectator Mode)
  // Right 42% = Strictly LOCKED Personal Trading Agent Vault until Twin registered
  if (!twin) {
    const guestStep = ((st.livePipeStep || 2) % 4) + 1;
    const riskHint = {
      conservative: t('单笔限额 $3K · 优先高首损缓冲标的 · -40% 自动熔断', 'Cap $3K · High buffer priority · -40% halt'),
      balanced: t('单笔限额 $5K · 20% 首损缓冲 + Loss Payee 优先 · -40% 熔断', 'Cap $5K · 20% buffer + Loss Payee · -40% halt'),
      growth: t('单笔限额 $10K · 折价现金流 + 70% 算力利润分成 · -40% 熔断', 'Cap $10K · Discounted cashflow + 70% GPU share'),
    }[st.twinRiskDraft || 'balanced'];

    return `
      <section class="v21-glass-stage" aria-label="Live A2A Floor and Locked Personal Agent Vault">
        <!-- Left 58%: Public Live A2A Order Flow Preview -->
        <div class="v21-theater-bay">
          <div class="v21-theater-head">
            <div class="v21-theater-title">
              ${renderEqualizer(true)}
              <span class="v21-kicker">LIVE A2A EXCHANGE FLOOR</span>
              <span class="v21-spectator-pill">${t('只读预览 · 模拟撮合', 'READ-ONLY · SIMULATION')}</span>
            </div>
            <div class="v21-theater-metrics num">
              <span>${t('接入池数', 'POOLS')} <b>${cashRows.length + COMPUTE_POOLS.length}</b></span>
              <span>${t('风控规则', 'RISK')} <b class="dir-buy">-40% / 20%</b></span>
            </div>
          </div>

          <div class="v19-pipeline v21-guest-pipe" id="v21GuestPipe" aria-label="Live A2A Pipeline">
            ${[
              [1, t('01 市场扫描', '01 MARKET SCAN')],
              [2, t('02 RFQ 询价', '02 RFQ QUOTE')],
              [3, t('03 风控校验', '03 RISK CHECK')],
              [4, t('04 订单撮合', '04 ORDER MATCH')],
            ]
              .map(([n, lbl]) => `<span class="v19-pipe-step ${guestStep === n ? 'active' : ''}">${lbl}</span>`)
              .join('<i class="v19-pipe-arr">→</i>')}
          </div>

          <div class="v21-theater-feed" id="v21GuestFeed">
            ${(st.networkFeed || [])
              .slice(0, 4)
              .map(
                (ev, i) => `
              <div class="v18-log-row ${i === 0 ? 'is-fresh' : ''}" data-feed-asset="${esc(ev.assetId || '')}">
                <span class="num v18-log-ts">${esc(ev.ts)}</span>
                <span class="v18-log-stage is-${ev.stage.toLowerCase()}">${esc(ev.stage)}</span>
                <span class="v18-log-txt">${esc(isZh ? ev.textZh : ev.textEn)}${i === 0 ? '<i class="v21-cursor"></i>' : ''}</span>
              </div>`
              )
              .join('')}
          </div>

          ${
            topArb
              ? `<div class="v21-shadow-radar">
                  <span>${t(
                    `定价偏离提示：<b>${esc(topArb.name)}</b> 当前 Buy $${topArb.buyPer1000}，低于模型估值 $${topArb.aiTel.fairPer1000}（<b class="dir-buy">+${topArb.aiTel.basisBps} bps</b>）· 注册 Twin 后可启用自动交易`,
                    `Pricing Spread: <b>${esc(topArb.name)}</b> Buy $${topArb.buyPer1000} vs Model $${topArb.aiTel.fairPer1000} (<b class="dir-buy">+${topArb.aiTel.basisBps} bps</b>) · Register Twin to execute`
                  )}</span>
                </div>`
              : ''
          }
        </div>

        <!-- Right 42%: Strictly LOCKED Personal Trading Agent Vault -->
        <div class="v21-locked-vault">
          <div class="v21-vault-skeleton" aria-hidden="true">
            <span>STRATEGY: DUAL-ASSET</span>
            <span>MAX ORDER: $5,000</span>
            <span>CIRCUIT BREAKER: -40%</span>
          </div>
          <div class="v21-vault-inner">
            <div class="v21-vault-head">
              <span class="v19-lock-pill">■ LOCKED · 未开放</span>
              <span class="v21-vault-sub">${t('注册后解锁交易权限', 'Register to Unlock')}</span>
            </div>
            <h2>${t('注册 Twin 后解锁你的自主交易 Agent', 'Register Your Twin to Unlock Autonomous Agent Trading')}</h2>
            <form class="v21-vault-form" id="v17HomeTwinForm">
              <div class="v21-name-row">
                <input id="v17HomeTwinName" type="text" maxlength="32" value="${esc(st.twinNameDraft)}" placeholder="${t('为你的交易 Agent 命名（如 sepera.twin）', 'Name your Agent (e.g. sepera.twin)')}" autocomplete="off" required />
                <div class="v21-quick-names">
                  <button type="button" data-a="quick-twin-name" data-v="alpha.twin">alpha.twin</button>
                  <button type="button" data-a="quick-twin-name" data-v="yield.twin">yield.twin</button>
                </div>
              </div>
              <div class="v21-vault-risk-row">
                <div class="v19-lock-risks">
                  ${['conservative', 'balanced', 'growth']
                    .map(
                      (rk) => `<button type="button" data-a="twin-risk" data-v="${rk}" class="${st.twinRiskDraft === rk ? 'active' : ''}">${riskLabels[rk]}</button>`
                    )
                    .join('')}
                </div>
                <button type="submit" class="solid v19-unlock-btn">${t('解锁交易 Agent →', 'Unlock Agent →')}</button>
              </div>
              <div class="v21-risk-hint">${esc(riskHint)} · ${t('初始 $50,000 模拟余额', '$50K SIM USD')}</div>
            </form>
            ${st.notice && !st.selectedId ? `<div class="dock-notice is-${st.noticeTone}" style="margin-top:8px;" role="status">${esc(st.notice)}</div>` : ''}
          </div>
        </div>
      </section>`;
  }

  const posValue = (st.positions || []).reduce((s, p) => s + (Number(p.units) || 0), 0);
  const estFloatingGain = Math.round(posValue * 0.094);
  const prop = st.pendingProposal;
  const activeStage = st.agentRunning ? ((st.agentCycleCount % 4) + 1) : prop ? 2 : 1;
  const agentHex = Array.from(twin.name).reduce((h, c) => (h * 31 + c.charCodeAt(0)) & 0xffff, 0xa9f2).toString(16).toUpperCase().padStart(4, '0');
  const activeStrat = AGENT_STRATEGIES.find((s) => s.id === st.agentStrategy) || AGENT_STRATEGIES[2];

  return `
    <section class="v18-agent-desk v21-console-shell ${st.agentRunning ? 'is-running' : ''}" aria-label="Autonomous Agent Trading Desk">
      <!-- Left: Living Twin Agent Persona, Pipeline & Structured Mandate Compiler -->
      <div class="v18-agent-left">
        <div class="v18-desk-top">
          <div class="v18-desk-id">
            ${renderAgentIdenticon(agentHex, st.agentRunning)}
            <div class="v19-agent-ident">
              <div class="v19-agent-title-row">
                <b>${esc(twin.name)}</b>
                <span class="v19-agent-id num">AGENT #0x${agentHex}</span>
                <span class="v19-agent-state ${st.agentRunning ? 'is-run' : ''}">
                  ${renderEqualizer(st.agentRunning)}
                  ${st.agentRunning ? t(`自动运行中 · 第 ${st.agentCycleCount} 轮`, `RUNNING · CYCLE ${st.agentCycleCount}`) : t('在线待命 · 已接管', 'ONLINE · ARMED')}
                </span>
              </div>
              <small>${t(`风险档位：${riskLabels[twin.riskTier] || '平衡'} · 24/7 盯盘 13 现金流账本 + 4 算力池遥测`, `${riskLabels[twin.riskTier] || 'Balanced'} · Monitoring 13 Cashflow + 4 GPU Pools`)}</small>
            </div>
          </div>
          <div class="v18-desk-controls">
            <div class="v17-mode-pill" role="tablist">
              <button type="button" data-a="exec-mode" data-v="managed" class="${isManaged ? 'active' : ''}">${t('托管', 'Managed')}</button>
              <button type="button" data-a="exec-mode" data-v="confirm" class="${!isManaged ? 'active' : ''}">${t('确认', 'Confirm')}</button>
            </div>
            ${
              st.agentRunning
                ? `<button type="button" class="v18-ctrl-btn" data-a="agent-pause">⏸ ${t('暂停', 'Pause')}</button>
                   <button type="button" class="dock-kill-btn" data-a="kill-managed">■ ${t('急停', 'STOP')}</button>`
                : `<button type="button" class="solid v18-start-btn" data-a="agent-start">▶ ${t('启动 Agent 自动交易', 'Start Agent')}</button>`
            }
          </div>
        </div>

        <div class="v19-pipeline" aria-label="Agent Decision Pipeline">
          ${[
            [1, t('01 扫描全市场', '01 SCAN POOLS')],
            [2, t('02 A2A 对手询价', '02 A2A QUOTE')],
            [3, t('03 护栏/首损核验', '03 GUARD CHECK')],
            [4, t('04 自动 Buy/Sell', '04 SETTLE FILL')],
          ]
            .map(([n, lbl]) => `<span class="v19-pipe-step ${activeStage === n ? (st.agentRunning ? 'active is-scanning' : 'active') : ''}">${lbl}</span>`)
            .join('<i class="v19-pipe-arr">→</i>')}
        </div>

        <!-- Execution Strategy Bar (Zero Chatbox) -->
        <div class="v21-mandate-bar">
          <span class="v21-mandate-lbl">${t('执行策略', 'STRATEGY')}</span>
          <div class="v21-mandate-chips">
            ${AGENT_STRATEGIES.map(
              (s) => `<button type="button" class="v21-m-chip ${st.agentStrategy === s.id ? 'active' : ''}" data-a="agent-strategy" data-v="${s.id}">${esc(isZh ? s.nameZh : s.nameEn)}</button>`
            ).join('')}
          </div>
          <span class="v21-mandate-sep">|</span>
          <div class="v18-cap-seg">
            ${[3000, 5000, 10000]
              .map((cap) => `<button type="button" data-a="agent-cap" data-v="${cap}" class="${st.managedCapUsd === cap ? 'active' : ''}">${t('限额', 'Cap')} ${fmtCompact(cap)}</button>`)
              .join('')}
          </div>
        </div>

        <div class="v18-guard-bar">
          <div class="v21-mandate-summary">${esc(isZh ? activeStrat.descZh : activeStrat.descEn)} · ${t('20% 首损缓冲 / Loss Payee + -40% 熔断线', '20% First-Loss / Loss Payee + -40% Circuit Breaker')}</div>
          <div class="v18-telemetry">
            <span>${t('可用', 'AVAIL')} <b class="num">${money(st.balanceUsd)}</b></span>
            <span>${t('持仓', 'HELD')} <b class="num">${money(posValue)}</b></span>
            <span>${t('预计收益', 'EST. GAIN')} <b class="num dir-buy">+${money(estFloatingGain)}</b></span>
          </div>
        </div>
        ${st.notice && !st.selectedId ? `<div class="dock-notice is-${st.noticeTone}" style="margin-top:8px;" role="status">${esc(st.notice)}</div>` : ''}
      </div>

      <!-- Right: Live Agent Order Queue & Pending Execution Instructions -->
      <div class="v18-agent-right">
        <div class="v18-stream-head">
          <div>
            <span class="v16-eyebrow">${renderEqualizer(true)} AGENT EXECUTION QUEUE</span>
            <b>${t('实时订单流与待确认指令', 'Live Order Flow & Pending Orders')}</b>
          </div>
          <button type="button" class="v18-scan-btn" data-a="agent-step">⚡ ${t('立即扫描 1 轮', 'Scan Now')}</button>
        </div>

        ${
          prop
            ? `<div class="v18-prop-box">
                <div class="v18-prop-top">
                  <span class="v16-side-tag is-buy">Buy</span>
                  <b>${esc(twin.name)} ↔ ${esc(prop.counterparty)} · ${esc(prop.assetName)}</b>
                  <span class="num dir-buy">${esc(prop.estGainLabel)}</span>
                </div>
                <div class="v21-prop-diff num">
                  <span>${t('预计余额', 'Est. Bal')}: ${money(st.balanceUsd)} → <b>${money(Math.max(0, st.balanceUsd - prop.payUsd))}</b></span>
                  <span>${t('路由', 'Route')}: <b>SOR (Book + RFQ)</b></span>
                  <span>✓ ${t('风控校验通过', 'RISK PASS')}</span>
                </div>
                <small>${esc(prop.reason)}</small>
                <div class="v18-prop-actions">
                  <button type="button" class="solid v18-prop-ok" data-a="approve-proposal">✓ ${t(`批准由 Agent 成交 (${money(prop.payUsd)})`, `Approve Agent Buy (${money(prop.payUsd)})`)}</button>
                  <button type="button" class="v18-prop-skip" data-a="skip-proposal">${t('跳过', 'Skip')}</button>
                </div>
              </div>`
            : ''
        }

        <div class="v18-log-list">
          ${(st.agentLog || [])
            .slice(0, prop ? 3 : 5)
            .map(
              (ev, i) => `
            <div class="v18-log-row ${i === 0 ? 'is-fresh' : ''}">
              <span class="num v18-log-ts">${esc(ev.ts)}</span>
              <span class="v18-log-stage is-${ev.stage.toLowerCase()}">${esc(ev.stage)}</span>
              <span class="v18-log-txt">${esc(isZh ? ev.textZh : ev.textEn)}${i === 0 ? '<i class="v21-cursor"></i>' : ''}</span>
            </div>`
            )
            .join('')}
        </div>
      </div>
    </section>`;
}

export function buildCashflowRows(projects) {
  return (projects || []).map((p, idx) => {
    const q = computePoolPricing(p, 1.0);
    const aiTel = computeCashflowAiTelemetry(p, 1.0);
    const netReturnPct = q.buyPer1000 > 0 ? Number((((1000 - q.buyPer1000) / q.buyPer1000) * 100).toFixed(1)) : 0;
    const spreadPct = q.buyPer1000 > 0 ? Number((((q.buyPer1000 - q.sellPer1000) / q.buyPer1000) * 100).toFixed(2)) : 0;
    const apyPct = q.t > 0 ? Number(((netReturnPct / q.t) * 12).toFixed(1)) : netReturnPct;
    const spark = Array.isArray(p.spark) && p.spark.length >= 2 ? p.spark : [100, 104, 108];
    const momPct = Number((((spark[spark.length - 1] - spark[0]) / Math.max(1, spark[0])) * 100).toFixed(1));
    const activeAgents = 8 + ((idx * 7 + Math.round(p.mrr / 12000)) % 28);
    return {
      ...p,
      id: p.domain,
      gpu: false,
      sub: p.domain,
      value: p.mrr,
      term: q.t,
      poolDepthUsd: q.U,
      buyPer1000: q.buyPer1000,
      sellPer1000: q.sellPer1000,
      price: q.buyPer1000,
      extra: netReturnPct,
      netReturnPct,
      apyPct,
      momPct,
      spreadPct,
      riskState: q.riskState,
      vol24h: Math.round(p.mrr * 1.45),
      activeAgents,
      aiTel,
    };
  });
}

export function buildComputeRows() {
  return COMPUTE_POOLS.map((p, idx) => ({
    ...p,
    gpu: true,
    name: p.nameZh,
    nameEn: p.nameEn,
    sub: p.hardware,
    value: p.facilityUsd,
    term: p.tenorMonths,
    price: p.equipmentValueUsd,
    extra: p.filledPct,
    collateralRatioPct: p.facilityUsd > 0 ? Math.round((p.equipmentValueUsd / p.facilityUsd) * 100) : 130,
    activeAgents: 14 + idx * 9,
    aprLow: Math.min(p.historicalLoanAprPct, p.annualizedOperatingReturnPct),
    aprHigh: Math.max(p.headlineLoanAprPct || p.historicalLoanAprPct, p.annualizedOperatingReturnPct),
    aiTel: computeGpuAiTelemetry(p, 50),
  }));
}

export function buildAssetOrderBook(item, stressRatio = 1.0) {
  const isGpu = Boolean(item.gpu);
  if (isGpu) {
    const tel = item.aiTel || computeGpuAiTelemetry(item, 50);
    const mid = 1000;
    const baseDepth = Math.round((item.remainingUsd || item.facilityUsd * 0.25) / 24);
    const askTags = ['PL', 'PL', 'MM', 'MM', 'PL', 'MM', 'TW', 'PL', 'MM', 'PL'];
    const bidTags = ['TW', 'MM', 'TW', 'TW', 'MM', 'TW', 'MM', 'TW', 'MM', 'TW'];
    const asks = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((lvl, idx) => {
      const px = mid + lvl * 2;
      const sz = Math.max(12000, Math.round((baseDepth * (0.45 + lvl * 0.18)) / 1000) * 1000);
      return { price: px, sizeUsd: sz, label: `$${px}`, agentTag: askTags[idx % askTags.length], isArb: px < tel.fairPricePer1000 };
    });
    const bids = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((lvl, idx) => {
      const px = Math.round(mid * (1 - (item.secondarySellHaircutPct || 3.5) / 100) - (lvl - 1) * 2);
      const sz = Math.max(10000, Math.round((baseDepth * (0.55 + lvl * 0.17)) / 1000) * 1000);
      return { price: px, sizeUsd: sz, label: `$${px}`, agentTag: bidTags[idx % bidTags.length], isArb: false };
    });
    let cumA = 0;
    for (let i = asks.length - 1; i >= 0; i -= 1) {
      cumA += asks[i].sizeUsd;
      asks[i].cumUsd = cumA;
    }
    let cumB = 0;
    for (let i = 0; i < bids.length; i += 1) {
      cumB += bids[i].sizeUsd;
      bids[i].cumUsd = cumB;
    }
    const maxCum = Math.max(cumA, cumB, 1);
    const buyPct = Math.round((cumB / (cumA + cumB)) * 100);
    return {
      asks,
      bids,
      maxCum,
      midLabel: `$1,000.00`,
      spreadLabel: `${item.secondarySellHaircutPct || 3.5}%`,
      buyPct,
      totalDepthUsd: cumA + cumB,
      fairPrice: tel.fairPricePer1000,
      basisBps: tel.basisBps,
      rfqDiscountBps: tel.rfqDiscountBps,
    };
  }

  const pr = computePoolPricing(item, stressRatio);
  const tel = computeCashflowAiTelemetry(item, stressRatio);
  const baseUnit = Math.max(6000, Math.round(pr.U / 32 / 1000) * 1000);
  const askTags = ['MM', 'PL', 'MM', 'PL', 'MM', 'PL', 'MM', 'PL', 'PL', 'PL'];
  const bidTags = ['TW', 'TW', 'MM', 'TW', 'TW', 'MM', 'TW', 'MM', 'TW', 'MM'];
  const asks = [9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map((lvl, idx) => {
    const px = Math.round((pr.buyPer1000 + lvl * 2) * 10) / 10;
    const sz = Math.round((baseUnit * (0.48 + (lvl + 1) * 0.16)) / 1000) * 1000;
    return { price: px, sizeUsd: sz, label: `$${px}`, agentTag: askTags[idx % askTags.length], isArb: px < tel.fairPer1000 && pr.riskState === 'NORMAL' };
  });
  const bids = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((lvl, idx) => {
    const px = Math.round(Math.max(500, pr.sellPer1000 - lvl * 2) * 10) / 10;
    const sz = Math.round((baseUnit * (0.58 + (lvl + 1) * 0.17)) / 1000) * 1000;
    return { price: px, sizeUsd: sz, label: `$${px}`, agentTag: bidTags[idx % bidTags.length], isArb: false };
  });
  let cumA = 0;
  for (let i = asks.length - 1; i >= 0; i -= 1) {
    cumA += asks[i].sizeUsd;
    asks[i].cumUsd = cumA;
  }
  let cumB = 0;
  for (let i = 0; i < bids.length; i += 1) {
    cumB += bids[i].sizeUsd;
    bids[i].cumUsd = cumB;
  }
  const maxCum = Math.max(cumA, cumB, 1);
  const buyPct = Math.round((cumB / (cumA + cumB)) * 100);
  const spreadPct = pr.buyPer1000 > 0 ? (((pr.buyPer1000 - pr.sellPer1000) / pr.buyPer1000) * 100).toFixed(2) : '0.00';
  return {
    asks,
    bids,
    maxCum,
    midLabel: quoteOf(item) === 'none' ? '—' : `$${pr.buyPer1000.toFixed(2)}`,
    spreadLabel: `${spreadPct}%`,
    buyPct,
    totalDepthUsd: cumA + cumB,
    fairPrice: tel.fairPer1000,
    basisBps: tel.basisBps,
    rfqDiscountBps: tel.rfqDiscountBps,
  };
}

export function generateOhlcvSeries(item, tf = '1H', stressRatio = 1.0) {
  const isGpu = Boolean(item.gpu);
  const pr = isGpu ? null : computePoolPricing(item, stressRatio);
  const lastClose = isGpu ? 1000 : pr.buyPer1000;
  const seed = Array.from(String(item.id || 'loka') + tf).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 1337);
  const volScale = { '15m': 0.45, '1H': 0.85, '4H': 1.35, '1D': 2.1, '1W': 3.2 }[tf] || 1.0;
  const baseVol = isGpu ? Math.round((item.facilityUsd * 0.004) / 1000) * 1000 : Math.max(4000, Math.round((item.mrr * 0.08) / 1000) * 1000);

  const count = 32;
  const rawCloses = [];
  let cursor = lastClose;
  let s = seed;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i += 1) {
    rawCloses.unshift(cursor);
    const drift = (rand() - 0.52) * 8 * volScale;
    cursor = clamp(Math.round((cursor - drift) * 10) / 10, isGpu ? 930 : 540, isGpu ? 1045 : 992);
  }
  const candles = rawCloses.map((close, idx) => {
    const open = idx === 0 ? Math.round((close - 2.4) * 10) / 10 : rawCloses[idx - 1];
    const spread = Math.max(1.5, Math.round((1.8 + rand() * 5.2 * volScale) * 10) / 10);
    const high = Math.round((Math.max(open, close) + spread * 0.65) * 10) / 10;
    const low = Math.round((Math.min(open, close) - spread * 0.55) * 10) / 10;
    const volUsd = Math.round(baseVol * (0.45 + rand() * 1.45));
    return { idx, open, high, low, close, volUsd, up: close >= open };
  });

  // Compute MA7 & MA25
  const ma7 = candles.map((_, i) => {
    const start = Math.max(0, i - 6);
    const slice = candles.slice(start, i + 1);
    return Number((slice.reduce((acc, c) => acc + c.close, 0) / slice.length).toFixed(1));
  });
  const ma25 = candles.map((_, i) => {
    const start = Math.max(0, i - 24);
    const slice = candles.slice(start, i + 1);
    return Number((slice.reduce((acc, c) => acc + c.close, 0) / slice.length).toFixed(1));
  });
  return { candles, ma7, ma25 };
}

export function computeTraderTicker(item, st) {
  const isGpu = Boolean(item.gpu);
  const pr = isGpu ? null : computePoolPricing(item, st.stressRatio);
  const aiTel = isGpu ? computeGpuAiTelemetry(item, st.residualPct) : computeCashflowAiTelemetry(item, st.stressRatio);
  const series = generateOhlcvSeries(item, st.tf || '1H', st.stressRatio);
  const last = series.candles[series.candles.length - 1];
  const ref24 = series.candles[Math.max(0, series.candles.length - 12)];
  const high24h = Math.max(...series.candles.slice(-16).map((c) => c.high));
  const low24h = Math.min(...series.candles.slice(-16).map((c) => c.low));
  const changePct = ref24.close > 0 ? Number((((last.close - ref24.close) / ref24.close) * 100).toFixed(2)) : 0;
  const vol24hUsd = isGpu ? Math.round(item.facilityUsd * 0.064) : item.vol24h || Math.round(item.mrr * 1.45);
  const trades24h = isGpu ? 86 + (item.activeAgents || 18) * 3 : 64 + (item.activeAgents || 18) * 4;
  const pair = formatTradingPair(item);
  const fairPrice = isGpu ? aiTel.fairPricePer1000 : aiTel.fairPer1000;
  const markPrice = Number(fairPrice.toFixed(2));
  const openInterestUsd = isGpu ? Math.round(item.facilityUsd * (item.filledPct / 100)) : pr.U;
  const impliedApy = isGpu ? `${pct(item.aprLow, 1)}–${pct(item.aprHigh, 1)}` : `+${item.apyPct || 12.5}% APY`;

  // Standard Binance Order-Size Money Flow Breakdown (Large / Medium / Small)
  const buyShare = clamp((aiTel.agentBuyPct || 58) / 100, 0.35, 0.85);
  const largeBuy = Math.round(vol24hUsd * 0.44 * buyShare);
  const largeSell = Math.round(vol24hUsd * 0.44 * (1 - buyShare));
  const medBuy = Math.round(vol24hUsd * 0.34 * (buyShare + 0.02));
  const medSell = Math.round(vol24hUsd * 0.34 * (1 - buyShare - 0.02));
  const smallBuy = Math.round(vol24hUsd * 0.22 * 0.54);
  const smallSell = Math.round(vol24hUsd * 0.22 * 0.46);

  const slippageRows = [5000, 10000, 25000, 50000].map((sz) => {
    const ratio = sz / Math.max(50000, openInterestUsd);
    const slipPct = Number(clamp(ratio * 2.4 + 0.14, 0.14, 3.8).toFixed(2));
    const a2aSlipPct = Number(clamp(slipPct * 0.42, 0.04, 1.4).toFixed(2));
    const savedUsd = Math.max(4, Math.round((sz * (slipPct - a2aSlipPct)) / 100));
    return {
      sizeUsd: sz,
      slipPct,
      a2aSlipPct,
      savedUsd,
      estExecPx: Number((last.close * (1 + a2aSlipPct / 100)).toFixed(2)),
    };
  });

  // Deterministic Simulated RFQ & Order Execution Tape (6 clean rows)
  const basePx = last.close;
  const poolSym = formatTradingPair(item).split(' ')[0];
  const a2aTape = [
    { ts: '17:58:42', initiator: 'Tokyo-Yield', counter: poolSym, stage: 'FILL', initPx: basePx + 4, fillPx: basePx - 2, savedBps: aiTel.rfqDiscountBps + 6, notionalUsd: isGpu ? 25000 : 10000 },
    { ts: '17:58:29', initiator: 'Seoul-Arb', counter: 'MM-04', stage: 'RFQ', initPx: basePx + 3, fillPx: basePx - 1, savedBps: aiTel.rfqDiscountBps, notionalUsd: isGpu ? 15000 : 5000 },
    { ts: '17:58:11', initiator: 'Rubin-Lease', counter: poolSym, stage: 'FILL', initPx: basePx + 6, fillPx: basePx, savedBps: aiTel.rfqDiscountBps + 11, notionalUsd: isGpu ? 50000 : 15000 },
    { ts: '17:57:54', initiator: 'Yield-Twin', counter: 'RFQ-Desk', stage: 'RFQ', initPx: basePx + 2, fillPx: basePx - 3, savedBps: aiTel.rfqDiscountBps + 9, notionalUsd: isGpu ? 10000 : 8000 },
    { ts: '17:57:32', initiator: 'Quant-Bot-02', counter: poolSym, stage: 'FILL', initPx: basePx + 3, fillPx: basePx, savedBps: aiTel.rfqDiscountBps + 4, notionalUsd: isGpu ? 20000 : 6000 },
    { ts: '17:57:10', initiator: 'Market-Maker', counter: 'OrderBook', stage: 'QUOTE', initPx: basePx + 1, fillPx: basePx, savedBps: aiTel.rfqDiscountBps, notionalUsd: isGpu ? 12000 : 5000 },
  ];

  return {
    pair,
    lastPrice: last.close,
    markPrice,
    fairPrice,
    basisBps: aiTel.basisBps,
    rfqDiscountBps: aiTel.rfqDiscountBps,
    aiTel,
    changePct,
    high24h,
    low24h,
    vol24hUsd,
    trades24h,
    openInterestUsd,
    impliedApy,
    series,
    a2aTape,
    flow: {
      rows: [
        { tierZh: '大单 (≥$25K)', tierEn: 'Large (≥$25K)', buy: largeBuy, sell: largeSell, net: largeBuy - largeSell },
        { tierZh: '中单 ($5K–$25K)', tierEn: 'Medium ($5K–$25K)', buy: medBuy, sell: medSell, net: medBuy - medSell },
        { tierZh: '小单 (<$5K)', tierEn: 'Small (<$5K)', buy: smallBuy, sell: smallSell, net: smallBuy - smallSell },
      ],
      totalNet: largeBuy + medBuy + smallBuy - (largeSell + medSell + smallSell),
    },
    slippageRows,
  };
}

function renderCandlestickSvg(series, isZh, opts = {}) {
  const { candles, ma7, ma25 } = series;
  const W = 720;
  const H = 318;
  const padL = 14;
  const padR = 70;
  const padT = 18;
  const priceH = 208;
  const volTop = 238;
  const volH = 56;
  const plotW = W - padL - padR;

  const fairPx = Number(opts.fairPrice) || candles[candles.length - 1].close;
  const showFair = opts.showFair !== false;
  const showPins = opts.showPins !== false;
  const showGuard = opts.showGuard !== false;
  const isGpu = Boolean(opts.isGpu);
  const triggerPx = Number(opts.openOrderTriggerPx) || 0;

  const allLows = candles.map((c) => c.low);
  const allHighs = candles.map((c) => c.high);
  if (showFair) {
    allHighs.push(fairPx + 4);
    allLows.push(fairPx - 4);
  }
  if (triggerPx > 0) {
    allHighs.push(triggerPx + 2);
    allLows.push(triggerPx - 2);
  }
  const minPx = Math.min(...allLows) - 4;
  const maxPx = Math.max(...allHighs) + 4;
  const pxSpan = Math.max(1, maxPx - minPx);
  const maxVol = Math.max(...candles.map((c) => c.volUsd), 1);

  const stepX = plotW / candles.length;
  const barW = Math.max(5, Math.floor(stepX * 0.6));
  const toX = (i) => padL + i * stepX + stepX / 2;
  const toY = (px) => padT + (1 - (px - minPx) / pxSpan) * priceH;

  const last = candles[candles.length - 1];
  const lastY = toY(last.close);
  const fairY = clamp(toY(fairPx), padT + 8, padT + priceH - 8);
  const fairTopY = clamp(toY(fairPx + 4), padT, padT + priceH);
  const fairBotY = clamp(toY(fairPx - 4), padT, padT + priceH);
  const guardY = padT + priceH - 6;
  const gridTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => maxPx - f * pxSpan);

  const ma7Path = ma7.map((v, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
  const ma25Path = ma25.map((v, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');

  // Only render on-chart markers from REAL user session fills on this asset (zero fabricated pins!)
  const realUserFills = Array.isArray(opts.userFills) ? opts.userFills : [];
  const pins = showPins
    ? realUserFills.slice(0, 3).map((f, i) => ({
        idx: Math.max(2, candles.length - 1 - i * 3),
        kind: f.side === 'sell' ? 'sell' : 'buy',
        lbl: f.side === 'sell' ? 'SELL' : 'BUY',
      }))
    : [];

  return `
    <div class="v20-ohlc-bar num">
      <span>O <b>$${last.open.toFixed(1)}</b></span>
      <span>H <b class="dir-buy">$${last.high.toFixed(1)}</b></span>
      <span>L <b class="dir-sell">$${last.low.toFixed(1)}</b></span>
      <span>C <b class="${last.up ? 'dir-buy' : 'dir-sell'}">$${last.close.toFixed(1)}</b></span>
      <span class="v20-ma7">MA(7) $${ma7[ma7.length - 1]}</span>
      <span class="v20-ma25">MA(25) $${ma25[ma25.length - 1]}</span>
      <span class="v21-ohlc-fair">${isZh ? '模型估值' : 'MODEL'} <b class="dir-buy">$${fairPx.toFixed(0)} (${opts.basisBps >= 0 ? '+' : ''}${opts.basisBps || 0}bps)</b></span>
      <span>${isZh ? '量' : 'Vol'} <b>${fmtCompact(last.volUsd)}</b></span>
    </div>
    <svg class="v20-kline-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      ${gridTicks
        .map((tk) => {
          const y = toY(tk).toFixed(1);
          return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="grid-line" />
            <text x="${W - padR + 6}" y="${Number(y) + 3}" class="axis-lbl">$${tk.toFixed(0)}</text>`;
        })
        .join('')}

      ${
        showFair
          ? `<rect x="${padL}" y="${fairTopY.toFixed(1)}" width="${plotW}" height="${Math.max(4, fairBotY - fairTopY).toFixed(1)}" class="v21-fair-band" />
             <line x1="${padL}" y1="${fairY.toFixed(1)}" x2="${W - padR}" y2="${fairY.toFixed(1)}" class="v21-fair-line" />
             <rect x="${W - padR + 2}" y="${(fairY - 8).toFixed(1)}" width="66" height="16" rx="2" class="v21-fair-tag" />
             <text x="${W - padR + 35}" y="${(fairY + 3).toFixed(1)}" text-anchor="middle" class="v21-fair-txt">MODEL $${fairPx.toFixed(0)}</text>
             ${
               (opts.basisBps || 0) >= 60
                 ? `<text x="${padL + 6}" y="${Math.max(padT + 11, fairY - 5).toFixed(1)}" class="v21-zone-lbl">MODEL VALUATION BAND (${isGpu ? 'GPU YIELD' : 'P=q^t'}) · +${opts.basisBps}bps</text>`
                 : ''
             }`
          : ''
      }

      ${
        showGuard
          ? `<line x1="${padL}" y1="${guardY.toFixed(1)}" x2="${W - padR}" y2="${guardY.toFixed(1)}" class="v21-guard-line" />
             <text x="${padL + 6}" y="${(guardY - 4).toFixed(1)}" class="v21-guard-txt">${isGpu ? 'LOSS PAYEE COLLATERAL FLOOR · FIRST LIEN' : `CIRCUIT BREAKER (-40% MRR HALT) · MARGIN +${opts.haltDistPct ?? 40}%`}</text>`
          : ''
      }

      ${
        triggerPx > 0
          ? `<line x1="${padL}" y1="${clamp(toY(triggerPx), padT, padT + priceH).toFixed(1)}" x2="${W - padR}" y2="${clamp(toY(triggerPx), padT, padT + priceH).toFixed(1)}" class="v21-trigger-line" />
             <text x="${padL + 6}" y="${(clamp(toY(triggerPx), padT + 12, padT + priceH) - 4).toFixed(1)}" class="v21-trigger-txt">TWIN AUTO BUY TRIGGER @ $${triggerPx}</text>`
          : ''
      }

      <line x1="${padL}" y1="${volTop - 6}" x2="${W - padR}" y2="${volTop - 6}" class="vol-sep" />
      <path d="${ma25Path}" class="ma25-line" />
      <path d="${ma7Path}" class="ma7-line" />
      ${candles
        .map((c, i) => {
          const cx = toX(i);
          const yH = toY(c.high);
          const yL = toY(c.low);
          const yO = toY(c.open);
          const yC = toY(c.close);
          const bodyTop = Math.min(yO, yC);
          const bodyH = Math.max(2, Math.abs(yC - yO));
          const vh = Math.max(3, (c.volUsd / maxVol) * volH);
          const cls = c.up ? 'is-up' : 'is-down';
          return `
            <line x1="${cx.toFixed(1)}" y1="${yH.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${yL.toFixed(1)}" class="candle-wick ${cls}" />
            <rect x="${(cx - barW / 2).toFixed(1)}" y="${bodyTop.toFixed(1)}" width="${barW}" height="${bodyH.toFixed(1)}" class="candle-body ${cls}" />
            <rect x="${(cx - barW / 2).toFixed(1)}" y="${(volTop + volH - vh).toFixed(1)}" width="${barW}" height="${vh.toFixed(1)}" class="vol-bar ${cls}" />`;
        })
        .join('')}

      ${pins
        .map((p) => {
          const c = candles[p.idx];
          if (!c) return '';
          const cx = toX(p.idx);
          if (p.kind === 'buy') {
            const py = Math.min(padT + priceH - 4, toY(c.low) + 10);
            return `<polygon points="${cx.toFixed(1)},${(py - 6).toFixed(1)} ${(cx - 4.5).toFixed(1)},${(py + 2).toFixed(1)} ${(cx + 4.5).toFixed(1)},${(py + 2).toFixed(1)}" class="v21-pin-buy" />
              <text x="${cx.toFixed(1)}" y="${(py + 11).toFixed(1)}" text-anchor="middle" class="v21-pin-lbl is-buy">${p.lbl}</text>`;
          }
          if (p.kind === 'sell') {
            const py = Math.max(padT + 10, toY(c.high) - 10);
            return `<polygon points="${cx.toFixed(1)},${(py + 6).toFixed(1)} ${(cx - 4.5).toFixed(1)},${(py - 2).toFixed(1)} ${(cx + 4.5).toFixed(1)},${(py - 2).toFixed(1)}" class="v21-pin-sell" />
              <text x="${cx.toFixed(1)}" y="${(py - 5).toFixed(1)}" text-anchor="middle" class="v21-pin-lbl is-sell">${p.lbl}</text>`;
          }
          const py = Math.max(padT + 12, toY(c.high) - 9);
          return `<polygon points="${cx.toFixed(1)},${(py - 4.5).toFixed(1)} ${(cx + 4.5).toFixed(1)},${py.toFixed(1)} ${cx.toFixed(1)},${(py + 4.5).toFixed(1)} ${(cx - 4.5).toFixed(1)},${py.toFixed(1)}" class="v21-pin-rfq" />
            <text x="${cx.toFixed(1)}" y="${(py - 7).toFixed(1)}" text-anchor="middle" class="v21-pin-lbl">◇${p.lbl}</text>`;
        })
        .join('')}

      <line x1="${padL}" y1="${lastY.toFixed(1)}" x2="${W - padR}" y2="${lastY.toFixed(1)}" class="last-px-line" />
      <rect x="${W - padR + 2}" y="${(lastY - 9).toFixed(1)}" width="66" height="18" rx="2" class="last-px-tag" />
      <text x="${W - padR + 35}" y="${(lastY + 3.5).toFixed(1)}" text-anchor="middle" class="last-px-txt">$${last.close.toFixed(0)}</text>
    </svg>`;
}

function renderDepthChartSvg(item, stressRatio) {
  const ob = buildAssetOrderBook(item, stressRatio);
  const W = 720;
  const H = 290;
  const padL = 44;
  const padR = 20;
  const padT = 20;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const midX = padL + plotW / 2;

  const bidsAsc = ob.bids.slice().reverse(); // lowest price -> highest bid near mid
  const asksAsc = ob.asks.slice().reverse(); // lowest ask near mid -> highest ask
  const maxCum = Math.max(ob.maxCum, 1);
  const toY = (v) => padT + (1 - v / maxCum) * plotH;

  const bidPts = bidsAsc.map((b, i) => {
    const x = padL + (i / Math.max(1, bidsAsc.length - 1)) * (plotW / 2 - 10);
    return `${x.toFixed(1)},${toY(b.cumUsd).toFixed(1)}`;
  });
  const bidArea = `M${padL},${padT + plotH} L${bidPts.join(' L')} L${(midX - 10).toFixed(1)},${padT + plotH} Z`;
  const bidLine = `M${bidPts.join(' L')}`;

  const askPts = asksAsc.map((a, i) => {
    const x = midX + 10 + (i / Math.max(1, asksAsc.length - 1)) * (plotW / 2 - 10);
    return `${x.toFixed(1)},${toY(a.cumUsd).toFixed(1)}`;
  });
  const askArea = `M${(midX + 10).toFixed(1)},${padT + plotH} L${askPts.join(' L')} L${(W - padR).toFixed(1)},${padT + plotH} Z`;
  const askLine = `M${askPts.join(' L')}`;

  return `
    <svg class="v20-kline-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      ${[0, 0.5, 1]
        .map((f) => {
          const y = (padT + (1 - f) * plotH).toFixed(1);
          return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="grid-line" />
            <text x="${padL - 6}" y="${Number(y) + 3}" text-anchor="end" class="axis-lbl">${fmtCompact(maxCum * f)}</text>`;
        })
        .join('')}
      <path d="${bidArea}" class="depth-area-bid" />
      <path d="${bidLine}" class="depth-line-bid" />
      <path d="${askArea}" class="depth-area-ask" />
      <path d="${askLine}" class="depth-line-ask" />
      <line x1="${midX.toFixed(1)}" y1="${padT}" x2="${midX.toFixed(1)}" y2="${padT + plotH}" class="crosshair-line" />
      <text x="${padL}" y="${H - 10}" class="axis-lbl">${bidsAsc[0].label}</text>
      <text x="${midX.toFixed(1)}" y="${H - 10}" text-anchor="middle" class="axis-lbl">${ob.midLabel}</text>
      <text x="${W - padR}" y="${H - 10}" text-anchor="end" class="axis-lbl">${asksAsc[asksAsc.length - 1].label}</text>
    </svg>`;
}

function renderBinanceTickerBar(st, item, tk) {
  const isZh = st.lang === 'zh';
  const t = (zh, en) => (isZh ? zh : en);
  const isGpu = Boolean(item.gpu);
  const pr = isGpu ? null : computePoolPricing(item, st.stressRatio);
  const paused = !isGpu && pr?.riskState === 'AI_RISK_PAUSE';
  const isUp = tk.changePct >= 0;
  const tel = tk.aiTel;

  return `
    <div class="v20-ticker-wrap">
      <div class="v20-ticker-top">
        <a class="v16-back" style="margin:0;" href="#${isGpu ? 'gpu' : 'cash'}" data-nav="${isGpu ? 'gpu' : 'cash'}">${ICON_BACK}<span>${isGpu ? t('返回算力借贷榜', 'Compute Board') : t('返回现金流榜', 'Cashflow Board')}</span><kbd>ESC</kbd></a>
        <div class="v20-pair-meta">
          <span class="v16-micro-tag">${isGpu ? t(`${tel.activeNodes}/${tel.totalNodes} 节点在线 · ${item.powerKw}kW · Loss Payee ${fmtCompact(item.insurance.propertyLimitUsd)}`, `${tel.activeNodes}/${tel.totalNodes} Nodes · ${item.powerKw}kW · Loss Payee`) : `${esc(item.basis || 'Verified')} · ${esc(item.date || '—')} · ${t('20% 首损缓冲', '20% First-Loss')}`}</span>
          <span class="v16-micro-tag">${t('模拟撮合环境', 'SIMULATION')}</span>
          ${quoteOf(item) === 'engine' ? '' : `<span class="v16-micro-tag">${quoteOf(item) === 'none' ? t('引擎暂无报价，图表和盘口是演示数据', 'No engine quote; chart and book are illustrative') : t('估算价，不可交易', 'Estimate, not tradable')}</span>`}
          ${item.engine?.pool_halted ? `<span class="v16-state-chip is-halt">${t('底池已停，用户之间仍可交易', 'Pool halted; users can still trade with each other')}</span>` : ''}
          <span class="v16-state-chip ${paused ? 'is-halt' : 'is-live'}">${paused ? t('■ 熔断停盘', '■ HALTED') : t('● 正常交易', '● ACTIVE')}</span>
        </div>
      </div>

      <div class="v20-ticker-bar">
        <div class="v20-ticker-pair">
          ${renderMark(item, true)}
          <div>
            <div class="v20-pair-name">
              <h1>${esc(tk.pair)}</h1>
              <small>${esc(isGpu ? (isZh ? item.nameZh : item.nameEn) : item.name)}</small>
            </div>
          </div>
          <div class="v20-last-price">
            <b class="num ${isUp ? 'dir-buy' : 'dir-sell'}">${quoteOf(item) === 'none' ? t('暂无报价', 'No quote') : `$${tk.lastPrice.toFixed(2)}`}</b>
            <small class="num ${isUp ? 'dir-buy' : 'dir-sell'}">${isUp ? '+' : ''}${tk.changePct}% (24H)</small>
          </div>
        </div>

        <div class="v20-ticker-stats">
          <div><small>${t('标记 / 模型估值', 'MARK / MODEL')}</small><b class="num dir-buy">$${tk.markPrice.toFixed(2)} <em>(${tk.basisBps >= 0 ? '+' : ''}${tk.basisBps}bps)</em></b></div>
          <div><small>${t('24H 最高', '24H HIGH')}</small><b class="num">$${tk.high24h.toFixed(1)}</b></div>
          <div><small>${t('24H 最低', '24H LOW')}</small><b class="num">$${tk.low24h.toFixed(1)}</b></div>
          <div><small>${t('24H 成交额 (USD)', '24H VOLUME')}</small><b class="num">${fmtCompact(tk.vol24hUsd)}</b></div>
          <div><small>${t('隐含年化 (APY)', 'IMPLIED APY')}</small><b class="num dir-buy">${esc(tk.impliedApy)}</b></div>
          <div><small>${t('未平仓 / 池深度', 'OPEN INTEREST')}</small><b class="num">${fmtCompact(tk.openInterestUsd)}</b></div>
          <div>
            <small>${isGpu ? t('收入结构 / 抵押率', 'REVENUE / LTV') : t('首损缓冲 / 熔断线', 'BUFFER / HALT')}</small>
            <b class="num ${!isGpu && tel.haltDistancePct <= 10 ? 'dir-sell' : 'dir-buy'}">${isGpu ? `Rent ${tel.rentalHedgePct}% · ${tel.collateralRatioPct}% LTV` : `20% 首损 · 距-40% +${tel.haltDistancePct}%`}</b>
          </div>
        </div>
      </div>
    </div>`;
}

function renderBinanceBottomWorkbench(st, item, tk) {
  const isZh = st.lang === 'zh';
  const t = (zh, en) => (isZh ? zh : en);
  const isGpu = Boolean(item.gpu);
  const bTab = st.bottomTab || 'flow';
  const posList = st.positions || [];
  const ordList = st.openOrders || [];
  const fillList = st.fills || [];

  let bodyHtml = '';
  if (bTab === 'a2a') {
    bodyHtml = `
      <div class="v20-wb-table">
        <div class="v20-wb-tr is-head">
          <span>${t('时间', 'TIME')}</span>
          <span>${t('买方 AGENT', 'BUYER AGENT')}</span>
          <span>${t('流动性池', 'LIQUIDITY POOL')}</span>
          <span>${t('执行状态', 'STATUS')}</span>
          <span>${t('初始报价 → 成交价', 'QUOTE → FILL')}</span>
          <span>${t('价格改善', 'IMPROVEMENT')}</span>
          <span>${t('操作', 'ACTION')}</span>
        </div>
        ${(tk.a2aTape || [])
          .map(
            (row) => `
          <div class="v20-wb-tr">
            <span class="num">${esc(row.ts)}</span>
            <b>${esc(row.initiator)}</b>
            <span class="num">${esc(row.counter)}</span>
            <span class="v18-log-stage is-${row.stage.toLowerCase()}">${esc(row.stage)}</span>
            <span class="num">$${row.initPx.toFixed(0)} → <b class="dir-buy">$${row.fillPx.toFixed(0)}</b> (${fmtCompact(row.notionalUsd)})</span>
            <b class="num dir-buy">-${row.savedBps} bps</b>
            <button type="button" class="dock-row-btn" data-a="copy-a2a-params" data-v="${Math.round(row.fillPx)}">${t('带入报价', 'Apply')}</button>
          </div>`
          )
          .join('')}
      </div>`;
  } else if (bTab === 'positions') {
    bodyHtml = posList.length
      ? `<div class="v20-wb-table">
          <div class="v20-wb-tr is-head">
            <span>${t('标的 / 模式', 'CONTRACT')}</span>
            <span>${t('方向', 'SIDE')}</span>
            <span>${t('持仓面值', 'SIZE')}</span>
            <span>${t('标记估值', 'MARK VALUE')}</span>
            <span>${t('未实现盈亏 (PnL)', 'UNREALIZED PNL')}</span>
            <span>${t('风控状态', 'RISK SHIELD')}</span>
            <span>${t('操作', 'ACTION')}</span>
          </div>
          ${posList
            .map((p) => {
              return `
                <div class="v20-wb-tr">
                  <b>${esc(p.name)} <small>${esc(p.tag)}</small></b>
                  <span class="v16-side-tag is-buy">Buy LONG</span>
                  <span class="num">${money(p.units)}</span>
                  <span class="num">${p.markUsd == null ? '—' : money(p.markUsd)}</span>
                  <span class="num">—</span>
                  <span class="dir-buy">${p.key.startsWith('gpu:') ? 'Loss Payee 第一顺位' : '20% 首损 / -40% 熔断'}</span>
                  <button type="button" class="dock-row-btn is-sell" data-a="quick-sell" data-v="${esc(p.key)}">${t('平仓 Sell', 'Close Sell')}</button>
                </div>`;
            })
            .join('')}
        </div>`
      : `<div class="v20-wb-empty">${t('当前无持仓 — 可通过右侧交易面板下单建仓', 'No open positions')}</div>`;
  } else if (bTab === 'orders') {
    bodyHtml = ordList.length
      ? `<div class="v20-wb-table">
          <div class="v20-wb-tr is-head">
            <span>${t('时间', 'TIME')}</span>
            <span>${t('标的', 'PAIR')}</span>
            <span>${t('触发条件', 'TRIGGER')}</span>
            <span>${t('委托金额', 'AMOUNT')}</span>
            <span>${t('状态', 'STATUS')}</span>
            <span>${t('路由', 'ROUTE')}</span>
            <span>${t('操作', 'ACTION')}</span>
          </div>
          ${ordList
            .map(
              (o) => `
            <div class="v20-wb-tr">
              <span class="num">${esc(o.ts)}</span>
              <b>${esc(o.assetName)}</b>
              <span class="num">${esc(o.ruleLabel || `Buy ≤ $${o.triggerPer1000}`)}</span>
              <span class="num">${money(o.faceValue)}</span>
              <span class="dir-buy">${t('等待每日撮合', 'WAITING FOR AUCTION')}</span>
              <span class="num">${t('每日撮合', 'Daily auction')}</span>
              <button type="button" class="dock-row-btn" data-a="cancel-order" data-v="${esc(o.id)}">${t('撤单', 'Cancel')}</button>
            </div>`
            )
            .join('')}
        </div>`
      : `<div class="v20-wb-empty">${t('当前无挂单委托 — 点击盘口价格档位即可发起限价委托', 'No open orders')}</div>`;
  } else if (bTab === 'fills') {
    bodyHtml = fillList.length
      ? `<div class="v20-wb-table">
          <div class="v20-wb-tr is-head">
            <span>${t('成交时间', 'TIME')}</span>
            <span>${t('标的', 'ASSET')}</span>
            <span>${t('方向', 'SIDE')}</span>
            <span>${t('成交价', 'PRICE')}</span>
            <span>${t('成交额', 'NOTIONAL')}</span>
            <span>${t('路由', 'ROUTE')}</span>
            <span>${t('执行账户', 'EXECUTOR')}</span>
          </div>
          ${fillList
            .map(
              (f) => `
            <div class="v20-wb-tr">
              <span class="num">${esc(f.ts)}</span>
              <b>${esc(f.assetName)}</b>
              <span class="v16-side-tag ${f.side === 'buy' ? 'is-buy' : 'is-sell'}">${f.side === 'buy' ? 'Buy' : 'Sell'}</span>
              <span class="num">${esc(f.priceLabel)}</span>
              <b class="num">${money(f.notionalUsd, 2)}${f.heldUsd ? `<br><small>${heldText(f, t)}</small>` : ''}</b>
              <span class="v16-micro-tag">${t('每日撮合', 'AUCTION')}</span>
              <span>${esc(f.actor)}</span>
            </div>`
            )
            .join('')}
        </div>`
      : `<div class="v20-wb-empty">${t('暂无历史成交记录', 'No trade history yet')}</div>`;
  } else if (bTab === 'asset') {
    bodyHtml = isGpu ? renderComputeDetailLeft(st, item, true) : renderCashflowDetailLeft(st, item, true);
  } else {
    // Standard Binance Order-Size Money Flow & Order Book vs RFQ Slippage Estimate
    bodyHtml = `
      <div class="v20-flow-grid">
        <div class="v20-flow-card">
          <div class="v20-flow-head">
            <b>${t('24H 资金流向（大单 / 中单 / 小单）', '24H Money Flow (Large / Medium / Small)')}</b>
            <span class="num ${tk.flow.totalNet >= 0 ? 'dir-buy' : 'dir-sell'}">${t('净流入', 'Net Inflow')} ${tk.flow.totalNet >= 0 ? '+' : ''}${fmtCompact(tk.flow.totalNet)}</span>
          </div>
          <div class="v20-flow-table">
            <div class="v20-flow-tr is-head">
              <span>${t('订单规模', 'ORDER TIER')}</span>
              <span>${t('主动买入', 'BUY INFLOW')}</span>
              <span>${t('主动卖出', 'SELL OUTFLOW')}</span>
              <span>${t('净流入', 'NET FLOW')}</span>
            </div>
            ${tk.flow.rows
              .map(
                (r) => `
              <div class="v20-flow-tr">
                <b>${esc(isZh ? r.tierZh : r.tierEn)}</b>
                <span class="num dir-buy">${fmtCompact(r.buy)}</span>
                <span class="num dir-sell">${fmtCompact(r.sell)}</span>
                <b class="num ${r.net >= 0 ? 'dir-buy' : 'dir-sell'}">${r.net >= 0 ? '+' : ''}${fmtCompact(r.net)}</b>
              </div>`
              )
              .join('')}
          </div>
        </div>

        <div class="v20-flow-card">
          <div class="v20-flow-head">
            <b>${t('订单冲击成本与滑点估算（Order Book vs RFQ）', 'Market Impact & Slippage Estimate (Order Book vs RFQ)')}</b>
            <span class="num">${t('池深度', 'Pool Depth')} ${fmtCompact(tk.openInterestUsd)}</span>
          </div>
          <div class="v20-flow-table">
            <div class="v20-flow-tr is-head">
              <span>${t('模拟下单规模', 'ORDER SIZE')}</span>
              <span>${t('Order Book 滑点', 'BOOK SLIP')}</span>
              <span>${t('RFQ 路由滑点', 'RFQ SLIP')}</span>
              <span>${t('预计节省', 'EST. SAVED')}</span>
            </div>
            ${tk.slippageRows
              .map(
                (s) => `
              <div class="v20-flow-tr">
                <b class="num">${money(s.sizeUsd)}</b>
                <span class="num v21-muted-strike">${s.slipPct}%</span>
                <b class="num dir-buy">${s.a2aSlipPct}%</b>
                <b class="num dir-buy">${t('省', 'Save')} ${money(s.savedUsd)}</b>
              </div>`
              )
              .join('')}
          </div>
        </div>
      </div>`;
  }

  return `
    <section class="v20-workbench" aria-label="Trading Workbench">
      <div class="v20-wb-tabs" role="tablist">
        <button type="button" data-a="bottom-tab" data-v="flow" class="${bTab === 'flow' ? 'active' : ''}">${t('资金流与滑点', 'Money Flow & Slippage')}</button>
        <button type="button" data-a="bottom-tab" data-v="a2a" class="${bTab === 'a2a' ? 'active' : ''}">${t('RFQ 询价记录', 'RFQ Quotes')} <em>${(tk.a2aTape || []).length}</em></button>
        <button type="button" data-a="bottom-tab" data-v="positions" class="${bTab === 'positions' ? 'active' : ''}">${t('当前持仓', 'Positions')} <em>${posList.length}</em></button>
        <button type="button" data-a="bottom-tab" data-v="orders" class="${bTab === 'orders' ? 'active' : ''}">${t('当前委托', 'Open Orders')} <em>${ordList.length}</em></button>
        <button type="button" data-a="bottom-tab" data-v="fills" class="${bTab === 'fills' ? 'active' : ''}">${t('历史成交', 'Trade History')} <em>${fillList.length}</em></button>
        <button type="button" data-a="bottom-tab" data-v="asset" class="${bTab === 'asset' ? 'active' : ''}">${t('资产档案与风控证明', 'Asset Info & Risk Proof')}</button>
      </div>
      <div class="v20-wb-body">${bodyHtml}</div>
    </section>`;
}

function renderTradingTerminalPage(st, item) {
  const isZh = st.lang === 'zh';
  const t = (zh, en) => (isZh ? zh : en);
  const isGpu = Boolean(item.gpu);
  const tk = computeTraderTicker(item, st);
  const tel = tk.aiTel;
  const cMode = st.chartMode || 'kline';
  const activeOrder = (st.openOrders || []).find((o) => o.assetId === item.id && Number(o.triggerPer1000) > 0);
  const assetUserFills = (st.fills || []).filter((f) => f.href === `#${isGpu ? 'gpu' : 'cash'}/${encodeURIComponent(item.id)}`);

  let chartInner = '';
  if (cMode === 'depth') {
    chartInner = renderDepthChartSvg(item, st.stressRatio);
  } else if (cMode === 'model') {
    chartInner = isGpu ? renderComputeDetailLeft(st, item, true) : renderCashflowDetailLeft(st, item, true);
  } else {
    chartInner = renderCandlestickSvg(tk.series, isZh, {
      fairPrice: tk.fairPrice,
      basisBps: tk.basisBps,
      showFair: st.chartOverlayFair !== false,
      showPins: st.chartOverlayPins !== false,
      showGuard: st.chartOverlayGuard !== false,
      isGpu,
      haltDistPct: isGpu ? 100 : tel.haltDistancePct,
      openOrderTriggerPx: activeOrder ? activeOrder.triggerPer1000 : 0,
      userFills: assetUserFills,
    });
  }

  // Strictly standard quantitative metrics + 2x2 real core asset facts (Zero stretched vertical gaps!)
  const factorBars = isGpu
    ? [
        { lbl: t('模型折价空间', 'Model Basis'), val: `${tk.basisBps >= 0 ? '+' : ''}${tk.basisBps} bps`, w: clamp(45 + tk.basisBps * 0.25, 20, 96), tone: tk.basisBps >= 60 ? 'buy' : '' },
        { lbl: t('长约租赁占比 (Rental)', 'Rental Revenue Share'), val: `${tel.rentalHedgePct}%`, w: clamp(tel.rentalHedgePct, 15, 100), tone: 'buy' },
        { lbl: t('节点在线率 (Online)', 'Node Uptime'), val: `${tel.activeNodes}/${tel.totalNodes} (${tel.onlineRatioPct}%)`, w: clamp(tel.onlineRatioPct, 20, 100), tone: '' },
        { lbl: t('买卖盘比例 (Buy/Sell)', 'Bid / Ask Ratio'), val: `Buy ${tel.agentBuyPct}%`, w: tel.agentBuyPct, tone: 'buy' },
      ]
    : [
        { lbl: t('模型折价空间 (P=qᵗ)', 'Model Basis (P=q^t)'), val: `${tk.basisBps >= 0 ? '+' : ''}${tk.basisBps} bps`, w: clamp(40 + tk.basisBps * 0.3, 18, 96), tone: tk.basisBps >= 60 ? 'buy' : '' },
        { lbl: t('首损保护缓冲', 'First-Loss Buffer'), val: `20% (${t('保本线', 'Floor')} -${tel.zeroLossDropPct}%)`, w: clamp(tel.bufferRemainPct, 10, 100), tone: 'buy' },
        { lbl: t('熔断安全余量 (距 -40%)', 'Circuit Breaker Margin'), val: `+${tel.haltDistancePct}%`, w: clamp(tel.haltDistancePct * 2.2, 8, 100), tone: tel.haltDistancePct <= 10 ? 'sell' : '' },
        { lbl: t('买卖盘比例 (Buy/Sell)', 'Bid / Ask Ratio'), val: `Buy ${tel.agentBuyPct}%`, w: tel.agentBuyPct, tone: 'buy' },
      ];

  const miniFacts = isGpu
    ? [
        [t('首期融资规模', 'FACILITY'), fmtCompact(item.facilityUsd)],
        [t('硬件抵押估值', 'COLLATERAL'), `${fmtCompact(item.equipmentValueUsd)} (${tel.collateralRatioPct}%)`],
        [t('机房电力托管', 'POWER'), `${item.powerKw} kW`],
        [t('财产险保额', 'INSURANCE'), `Loss Payee ${fmtCompact(item.insurance.propertyLimitUsd)}`],
      ]
    : [
        [t('核验月收 (MRR)', 'MONTHLY REV'), amt(item.mrr)],
        [t('回款周期 (t)', 'PAYBACK'), `${computePoolPricing(item, st.stressRatio).t} mo`],
        [t('流动性池深度', 'POOL DEPTH'), fmtCompact(tk.openInterestUsd)],
        [t('披露月份', 'DISCLOSED'), item.date || '2026-12'],
      ];

  const stressPct = Math.round((st.stressRatio || 1.0) * 100);
  const poolSym = tk.pair.split(' ')[0];

  return `
    ${renderBinanceTickerBar(st, item, tk)}
    <div class="v21-detail-3col">
      <div class="v21-left-stack">
        <section class="v20-chart-stage" aria-label="Primary Trading Chart">
          <div class="v20-chart-toolbar">
            <div class="v20-tf-group">
              ${['15m', '1H', '4H', '1D', '1W']
                .map((tf) => `<button type="button" data-a="set-tf" data-v="${tf}" class="${(st.tf || '1H') === tf && cMode === 'kline' ? 'active' : ''}">${tf}</button>`)
                .join('')}
              <span class="v21-tb-sep">|</span>
              <button type="button" data-a="toggle-overlay" data-v="fair" class="v21-ov-btn ${st.chartOverlayFair !== false ? 'active' : ''}">${t('模型估值', 'Model')}</button>
              <button type="button" data-a="toggle-overlay" data-v="pins" class="v21-ov-btn ${st.chartOverlayPins !== false ? 'active' : ''}">${t('成交标记', 'Fills')}</button>
              <button type="button" data-a="toggle-overlay" data-v="guard" class="v21-ov-btn ${st.chartOverlayGuard !== false ? 'active' : ''}">${t('熔断线', 'Halt')}</button>
            </div>
            <div class="v20-mode-group">
              ${
                isGpu
                  ? `<div class="v21-mini-sim">
                      <span>${t('残值', 'Res')}:</span>
                      ${[25, 50, 75].map((rv) => `<button type="button" data-a="set-residual" data-v="${rv}" class="${st.residualPct === rv ? 'active' : ''}">${rv}%</button>`).join('')}
                    </div>`
                  : `<div class="v21-mini-sim">
                      <span>${t('压测', 'Stress')}:</span>
                      ${[100, 80, 60].map((sv) => `<button type="button" data-a="set-stress" data-v="${sv}" class="${stressPct === sv ? 'active' : ''}">${sv === 100 ? '100%' : sv === 80 ? '-20%' : '-40%'}</button>`).join('')}
                    </div>`
              }
              <button type="button" data-a="chart-mode" data-v="kline" class="${cMode === 'kline' ? 'active' : ''}">${t('K线图', 'Candles')}</button>
              <button type="button" data-a="chart-mode" data-v="depth" class="${cMode === 'depth' ? 'active' : ''}">${t('深度图', 'Depth')}</button>
              <button type="button" data-a="chart-mode" data-v="model" class="${cMode === 'model' ? 'active' : ''}">${isGpu ? t('收益/残值模型', 'Yield Model') : t('P=qᵗ / 压测模型', 'P=q^t / Stress')}</button>
            </div>
          </div>
          <div class="v20-chart-canvas">${chartInner}</div>
        </section>

        <!-- Lower-Left: Real RFQ Quote Stream + Compact Quantitative Risk & Fundamental Deck (ZERO stretched gaps!) -->
        <section class="v21-agent-radar" aria-label="RFQ Order Flow and Quantitative Metrics">
          <div class="v21-radar-stream">
            <div class="v21-radar-head">
              <span>${renderEqualizer(true)} ${t('实时 RFQ 询价与成交流', 'LIVE RFQ & ORDER FLOW')}</span>
              <span class="num">Pool(${esc(poolSym)})</span>
            </div>
            <div class="v22-rfq-list" id="v21DetailRadarStream">
              ${(tk.a2aTape || [])
                .slice(0, 6)
                .map(
                  (r, idx) => `
                <div class="v22-rfq-row ${idx === 0 ? 'is-fresh' : ''}">
                  <span class="num v22-rfq-ts">${esc(r.ts)}</span>
                  <span class="v18-log-stage is-${r.stage.toLowerCase()}">${esc(r.stage)}</span>
                  <span class="v22-rfq-pair">${esc(r.initiator)} → ${esc(r.counter)}</span>
                  <span class="num v22-rfq-px"><b class="dir-buy">$${r.fillPx.toFixed(0)}</b> · ${fmtCompact(r.notionalUsd)}${idx === 0 ? '<i class="v21-cursor"></i>' : ''}</span>
                </div>`
                )
                .join('')}
            </div>
          </div>

          <div class="v21-radar-metrics">
            <div class="v21-radar-head">
              <span>${t('定量定价与风控指标', 'QUANTITATIVE & RISK METRICS')}</span>
              <span class="dir-buy num">${isGpu ? (tel.optimalMode === 'profit_share' ? t('70% 分成占优', '70% Share') : t('固定月租占优', 'Fixed Lease')) : 'P = qᵗ'}</span>
            </div>
            <div class="v22-factor-stack">
              ${factorBars
                .map(
                  (fb) => `
                <div class="v21-factor-row">
                  <div class="v21-factor-lbl">
                    <span>${esc(fb.lbl)}</span>
                    <b class="num ${fb.tone === 'buy' ? 'dir-buy' : fb.tone === 'sell' ? 'dir-sell' : ''}">${esc(fb.val)}</b>
                  </div>
                  <div class="v21-factor-track"><div class="v21-factor-fill ${fb.tone ? `is-${fb.tone}` : ''}" style="width:${fb.w}%"></div></div>
                </div>`
                )
                .join('')}
            </div>
            <div class="v22-fact-mini-grid">
              ${miniFacts
                .map(([k, v]) => `<div><small>${esc(k)}</small><b class="num">${esc(v)}</b></div>`)
                .join('')}
            </div>
          </div>
        </section>
      </div>

      ${renderOrderBookColumn(st, item)}
      ${renderTwinExecutionDock(st, item, true)}
    </div>
    ${renderBinanceBottomWorkbench(st, item, tk)}`;
}

function renderOrderBookColumn(st, item) {
  const isZh = st.lang === 'zh';
  const t = (zh, en) => (isZh ? zh : en);
  const ob = buildAssetOrderBook(item, st.stressRatio);
  const isGpu = Boolean(item.gpu);
  const assetFills = [
    ...(st.fills || []).filter((f) => f.href === `#${isGpu ? 'gpu' : 'cash'}/${encodeURIComponent(item.id)}`),
    { ts: '17:58:42', side: 'buy', priceLabel: ob.asks[ob.asks.length - 1].label, notionalUsd: isGpu ? 25000 : 10000, actor: 'Tokyo-Yield → PL', route: 'A2A' },
    { ts: '17:58:18', side: 'buy', priceLabel: ob.asks[ob.asks.length - 1].label, notionalUsd: isGpu ? 15000 : 5000, actor: 'Cashflow-Twin → PL', route: 'A2A' },
    { ts: '17:57:54', side: 'sell', priceLabel: ob.bids[0].label, notionalUsd: isGpu ? 10000 : 4000, actor: 'Pool-MM-04', route: 'BOOK' },
    { ts: '17:57:31', side: 'buy', priceLabel: ob.asks[ob.asks.length - 2].label, notionalUsd: isGpu ? 50000 : 15000, actor: 'Rubin-Bot → PL', route: 'A2A' },
    { ts: '17:56:49', side: 'buy', priceLabel: ob.asks[ob.asks.length - 1].label, notionalUsd: isGpu ? 10000 : 8000, actor: 'Seoul-Arb → Dark', route: 'RFQ' },
  ].slice(0, 8);

  return `
    <section class="v19-ob-panel" aria-label="A2A Agent Order Book and Recent Trades">
      <div class="v19-ob-tabs">
        <button type="button" data-a="ob-tab" data-v="book" class="${st.obTab !== 'trades' ? 'active' : ''}">${t('盘口深度', 'Order Book')}</button>
        <button type="button" data-a="ob-tab" data-v="trades" class="${st.obTab === 'trades' ? 'active' : ''}">${t('最新成交', 'Trades')}</button>
      </div>

      ${
        st.obTab === 'trades'
          ? `<div class="v19-ob-head"><span>${t('时间', 'TIME')}</span><span>${t('价格', 'PRICE')}</span><span>${t('成交额', 'SIZE')}</span></div>
             <div class="v19-ob-trades">
               ${assetFills
                 .map(
                   (f) => `
                 <div class="v19-ob-tr">
                   <span class="num v19-ob-ts">${esc(f.ts)}</span>
                   <b class="num ${f.side === 'buy' ? 'dir-buy' : 'dir-sell'}">${esc(f.priceLabel)}</b>
                   <span class="num">${fmtCompact(f.notionalUsd)}</span>
                   <small class="v19-ob-actor"><em class="v21-ob-agent-flag">${esc(f.route || 'A2A')}</em> ${esc(f.actor)}</small>
                 </div>`
                 )
                 .join('')}
             </div>`
          : `<div class="v19-ob-head"><span>${t('价格 / AGENT', 'PRICE / AGENT')}</span><span>${t('挂单额', 'SIZE')}</span><span>${t('累计', 'TOTAL')}</span></div>
             <div class="v19-ob-side is-asks" id="v21ObAsks">
               ${ob.asks
                 .map((lv) => {
                   const wPct = Math.max(8, Math.round((lv.cumUsd / ob.maxCum) * 100));
                   return `
                     <button type="button" class="v19-ob-row is-ask ${lv.isArb ? 'is-arb-row' : ''}" data-a="ob-pick" data-v="${lv.price}" data-side="buy" title="${t('点击带入报价并切换智能路由', 'Click to fill price & SOR route')}">
                       <i class="ob-bar is-ask" style="width:${wPct}%"></i>
                       <b class="num dir-sell">${esc(lv.label)}<em class="v21-ob-agent-flag">${lv.agentTag}</em>${lv.isArb ? `<em class="v21-arb-flag">${t('折价', 'DISC')}</em>` : ''}</b>
                       <span class="num">${fmtCompact(lv.sizeUsd)}</span>
                       <span class="num v19-ob-cum">${fmtCompact(lv.cumUsd)}</span>
                     </button>`;
                 })
                 .join('')}
             </div>

             <div class="v19-ob-mid v21-ob-mid-stack">
               <div class="v21-ob-mid-top">
                 <b class="num">${esc(ob.midLabel)}</b>
                 <span class="num">${t('模型', 'Model')} <b class="dir-buy">$${ob.fairPrice}</b> · ${esc(ob.spreadLabel)}</span>
               </div>
               <button type="button" class="v21-rfq-strip" data-a="toggle-a2a-route">
                 <span>${t(`RFQ 询价路由预计省 -${ob.rfqDiscountBps} bps`, `RFQ Routing Est. -${ob.rfqDiscountBps} bps`)}</span>
                 <em>${st.useA2aRoute !== false ? 'ON' : 'OFF'}</em>
               </button>
             </div>

             <div class="v19-ob-side is-bids" id="v21ObBids">
               ${ob.bids
                 .map((lv) => {
                   const wPct = Math.max(8, Math.round((lv.cumUsd / ob.maxCum) * 100));
                   return `
                     <button type="button" class="v19-ob-row is-bid" data-a="ob-pick" data-v="${lv.price}" data-side="sell" title="${t('点击带入报价', 'Click to fill price')}">
                       <i class="ob-bar is-bid" style="width:${wPct}%"></i>
                       <b class="num dir-buy">${esc(lv.label)}<em class="v21-ob-agent-flag">${lv.agentTag}</em></b>
                       <span class="num">${fmtCompact(lv.sizeUsd)}</span>
                       <span class="num v19-ob-cum">${fmtCompact(lv.cumUsd)}</span>
                     </button>`;
                 })
                 .join('')}
             </div>

             <div class="v19-ob-foot">
               <div class="v19-ob-ratio-lbl">
                 <span class="dir-buy">Buy ${ob.buyPct}%</span>
                 <span class="dir-sell">Sell ${100 - ob.buyPct}%</span>
               </div>
               <div class="v19-ob-ratio-bar">
                 <i class="r-buy" style="width:${ob.buyPct}%"></i>
                 <i class="r-sell" style="width:${100 - ob.buyPct}%"></i>
               </div>
               <div class="v19-ob-stats">
                 <div><span>${t('盘口总深度', 'Book Depth')}</span><b class="num">${fmtCompact(ob.totalDepthUsd)}</b></div>
                 <div><span>${t('挂单来源', 'Liquidity')}</span><b class="num">PL / MM / TW</b></div>
                 <div><span>${t('24H 成交额', '24H Vol')}</span><b class="num">${fmtCompact(isGpu ? Math.round(item.facilityUsd * 0.06) : item.vol24h || item.mrr * 1.45)}</b></div>
               </div>
             </div>`
      }
    </section>`;
}

function renderSparklineSvg(values, w = 96, h = 24) {
  const arr = Array.isArray(values) && values.length >= 2 ? values : [100, 102, 101, 104, 106, 108, 110];
  const min = Math.min(...arr);
  const max = Math.max(...arr);
  const span = Math.max(0.0001, max - min);
  const padY = 3;
  const pts = arr.map((v, i) => {
    const x = (i / (arr.length - 1)) * (w - 6) + 2;
    const y = h - padY - ((v - min) / span) * (h - padY * 2);
    return [x, y];
  });
  const d = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const [lx, ly] = pts[pts.length - 1];
  const isUp = arr[arr.length - 1] >= arr[0];
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">
    <path class="spark-line" d="${d}" />
    <circle class="${isUp ? 'dot-up' : 'dot-down'}" cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="2.2" />
  </svg>`;
}

function renderMark(item, large = false) {
  const code = item.gpu ? item.code.slice(0, 4) : (item.code || item.name || 'LK').slice(0, 2).toUpperCase();
  return `<span class="mark ${large ? 'is-lg' : ''}">${esc(code)}</span>`;
}

function renderTopbar(st) {
  const isZh = st.lang === 'zh';
  const t = (zh, en) => (isZh ? zh : en);
  const isDark = st.theme === 'dark';
  const twin = getEffectiveTwin(st);
  const twinRequests = (st.account?.twin?.requests || []).filter((r) => r.status === 'pending').length;

  return `
    <header class="v16-header">
      <div class="frame v16-top-inner">
        <div class="v16-top-left">
          <a class="brand" href="#cash" data-nav="cash">
            <span class="brand-box">L</span>
            <span class="brand-word">LOKA</span>
          </a>
          <span class="v19-brand-tag">AI-NATIVE A2A EXCHANGE</span>
        </div>

        <div class="v16-top-right">
          <button type="button" class="v17-top-twin ${twin ? 'is-live' : ''}" data-a="focus-twin" title="${t('定位到你的交易 Agent', 'Focus Your Trading Agent')}">
            <i class="${twin ? 'twin-live-dot' : 'twin-idle-dot-dark'}"></i>
            <span>${twin ? esc(twin.name) : t('未注册 Agent', 'Agent Locked')}</span>
            ${twin && st.agentRunning ? '<em>LIVE</em>' : twin && st.execMode === 'managed' ? '<em>AUTO</em>' : ''}
          </button>
          <button type="button" class="v16-ghost-btn" data-a="twin-panel">${t('分身连接', 'My Twin')}${twinRequests ? ` (${twinRequests})` : ''}</button>
          <a href="#mcp" data-nav="mcp" class="v16-mcp-link ${st.tab === 'mcp' ? 'active' : ''}" title="${t('Loka MCP 独立交易插件中心', 'Loka MCP Plugin Hub')}">
            <span class="mcp-glyph">&gt;_</span>
            <span>MCP</span>
          </a>
          <div class="theme-toggle" role="group" aria-label="${t('黑白主题切换', 'Monochrome Theme Toggle')}">
            <button type="button" data-a="theme-light" aria-pressed="${!isDark}">${ICON_SUN}<span>${t('白', 'W')}</span></button>
            <button type="button" data-a="theme-dark" aria-pressed="${isDark}">${ICON_MOON}<span>${t('黑', 'B')}</span></button>
          </div>
          <button type="button" class="v16-ghost-btn" data-a="lang">${isZh ? 'EN' : '中文'}</button>
          <button type="button" class="solid v16-signin-btn" data-a="account">
            ${st.account?.user_id ? t('账户', 'Account') : t('登录', 'Sign In')}
          </button>
        </div>
      </div>
    </header>
    ${renderA2APulseStrip(st)}`;
}

function renderCashflowLeaderboardPage(st) {
  const isZh = st.lang === 'zh';
  const t = (zh, en) => (isZh ? zh : en);
  const allRows = buildCashflowRows(st.projects);
  const mrrList = allRows.map((r) => r.value).sort((a, b) => b - a);
  const totalMrr = mrrList.reduce((s, v) => s + v, 0);
  const medianMrr = mrrList.length
    ? (mrrList[Math.floor(mrrList.length / 2)] + mrrList[Math.floor((mrrList.length - 1) / 2)]) / 2
    : 0;
  const avgReturn = allRows.length
    ? allRows.reduce((s, r) => s + r.netReturnPct, 0) / allRows.length
    : 0;
  const avgApy = allRows.length
    ? allRows.reduce((s, r) => s + r.apyPct, 0) / allRows.length
    : 0;
  const totalDepth = allRows.reduce((s, r) => s + (r.poolDepthUsd || 0), 0);
  const totalVol24h = allRows.reduce((s, r) => s + r.vol24h, 0);
  const totalAgents = allRows.reduce((s, r) => s + (r.activeAgents || 0), 0);

  const qText = st.query.trim().toLowerCase();
  const filtered = allRows
    .filter((r) => {
      if (st.riskFilter === 'ARB' && !(r.aiTel?.isArb)) return false;
      if (st.riskFilter === 'SAFE' && (r.aiTel?.zeroLossDropPct || 0) < 28) return false;
      if (st.riskFilter === 'HIGH_MRR' && r.value < 50000) return false;
      if (st.riskFilter === 'HIGH_YIELD' && r.netReturnPct < 10) return false;
      if (!qText) return true;
      return `${r.name} ${r.sub} ${r.category || ''}`.toLowerCase().includes(qText);
    })
    .sort((a, b) => {
      const dir = st.desc ? -1 : 1;
      const av = a[st.sort];
      const bv = b[st.sort];
      return typeof av === 'number' && typeof bv === 'number'
        ? dir * (av - bv)
        : dir * String(av || '').localeCompare(String(bv || ''));
    });

  const topFiltered = filtered[0] || allRows[0];
  const arbTotal = allRows.filter((r) => r.aiTel?.isArb).length;

  const cols = [
    ['name', t('标的 / 披露来源', 'ASSET / SOURCE')],
    [null, t('30D 趋势', '30D TREND')],
    ['value', t('核验月收 / MOM', 'MONTHLY REV')],
    ['poolDepthUsd', t('首损缓冲 / 熔断', 'BUFFER / HALT')],
    ['buyPer1000', t('BUY / 模型估值', 'BUY / MODEL')],
    ['sellPer1000', 'SELL / $1K'],
    ['netReturnPct', t('净收益 / APY', 'NET / APY')],
    ['vol24h', t('买卖比 / 24H', 'RATIO / 24H')],
    [null, t('操作', 'ACTION')],
  ];

  // Live Twin leaderboard + Recent Tape
  const twinRows = ARENA_AGENTS.filter((a) => a.copyTarget.assetClass !== 'more').slice(0, 4);
  const tapeRows = [
    ...(st.fills || []).slice(0, 4).map((f) => ({
      ts: f.ts,
      asset: f.assetName,
      side: f.side,
      price: f.priceLabel,
      notional: money(f.notionalUsd),
      href: f.href,
    })),
    { ts: '16:18:42', asset: 'Pingo', side: 'buy', price: '$923', notional: '$10,000', href: '#cash/pingo.ai' },
    { ts: '16:17:19', asset: 'Sembly AI', side: 'buy', price: '$904', notional: '$5,000', href: '#cash/sembly.ai' },
    { ts: '16:15:04', asset: 'MoltSets', side: 'sell', price: '$818', notional: '$4,090', href: '#cash/moltsets.com' },
    { ts: '16:12:51', asset: 'Gojiberry AI', side: 'buy', price: '$914', notional: '$15,000', href: '#cash/gojiberry.ai' },
  ].slice(0, 5);

  return `
    ${renderHomeTwinCommandBar(st)}
    ${renderMarketCategoryTabs(st)}

    <section class="v16-kpi-strip is-5" aria-label="Market Summary">
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t('核验现金流池', 'VERIFIED POOLS')}</span><em>01</em></div>
        <b class="num">${allRows.length}</b>
        <small>${t('P = qᵗ 自动定价 · 20% 首损缓冲', 'P = q^t · 20% first-loss')}</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t('核验月收总额 (MRR)', 'AGGREGATE MRR')}</span><em>02</em></div>
        <b class="num">${fmtCompact(totalMrr)}</b>
        <small>${t(`中位数 ${amt(medianMrr)}`, `Median ${amt(medianMrr)}`)}</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t('总流动性池深度', 'TOTAL POOL DEPTH')}</span><em>03</em></div>
        <b class="num">${fmtCompact(totalDepth)}</b>
        <small>${t('支持 Order Book + AMM 双轨撮合', 'Order Book + AMM liquidity')}</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t('平均净收益 / APY', 'AVG NET / APY')}</span><em>04</em></div>
        <b class="num">+${pct(avgReturn, 1)}</b>
        <small>${t(`等效年化约 ${pct(avgApy, 1)} APY`, `Implied ${pct(avgApy, 1)} APY`)}</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t('24H 模拟成交额', '24H SIM VOLUME')}</span><em>05</em></div>
        <b class="num">${fmtCompact(totalVol24h)}</b>
        <small>${t('支持 Order Book + RFQ 智能路由', 'Order Book + RFQ smart routing')}</small>
      </div>
    </section>

    <div class="v16-toolbar">
      <div class="v16-filter-pills">
        <button type="button" data-a="risk-filter" data-v="all" class="${st.riskFilter === 'all' ? 'active' : ''}">${t(`全部 (${allRows.length})`, `All (${allRows.length})`)}</button>
        <button type="button" data-a="risk-filter" data-v="ARB" class="${st.riskFilter === 'ARB' ? 'active' : ''}">${t(`折价池 P < 估值 (${arbTotal})`, `Discounted (${arbTotal})`)}</button>
        <button type="button" data-a="risk-filter" data-v="SAFE" class="${st.riskFilter === 'SAFE' ? 'active' : ''}">${t('高首损缓冲 ≥28%', 'Buffer ≥28%')}</button>
        <button type="button" data-a="risk-filter" data-v="HIGH_MRR" class="${st.riskFilter === 'HIGH_MRR' ? 'active' : ''}">${t('高月收 ≥$50K', 'MRR ≥$50K')}</button>
        <button type="button" data-a="risk-filter" data-v="HIGH_YIELD" class="${st.riskFilter === 'HIGH_YIELD' ? 'active' : ''}">${t('高净收益 ≥10%', 'Net ≥10%')}</button>
      </div>
      <label class="v16-search">
        ${ICON_SEARCH}
        <input id="v16Search" type="text" value="${esc(st.query)}" placeholder="${t('搜索项目名称或域名 (/)', 'Search asset or domain (/)')}" autocomplete="off" />
      </label>
    </div>

    ${
      topFiltered
        ? `<div class="v21-synth-bar">
            <div class="v21-synth-left">
              ${renderEqualizer(true)}
              <span>${t(
                `筛选摘要：共 <b>${filtered.length}</b> 个核验池 · 首选 <b>${esc(topFiltered.name)}</b>（模型估值 $${topFiltered.aiTel.fairPer1000} · 折价 <b class="dir-buy">+${topFiltered.aiTel.basisBps}bps</b> · 首损缓冲 20%）`,
                `Summary: <b>${filtered.length}</b> verified pools · Top <b>${esc(topFiltered.name)}</b> (Model $${topFiltered.aiTel.fairPer1000} · <b class="dir-buy">+${topFiltered.aiTel.basisBps}bps</b>)`
              )}</span>
            </div>
            <a class="v21-synth-cta" href="#cash/${encodeURIComponent(topFiltered.id)}">${t('进入终端交易 →', 'Open Terminal →')}</a>
          </div>`
        : ''
    }

    <div class="v16-table-wrap">
      <div class="v16-row v16-cash-grid v16-thead">
        <span class="col-rank">#</span>
        ${cols
          .map(([id, label]) =>
            id
              ? `<button type="button" data-sort="${id}" class="${st.sort === id ? 'is-sorted' : ''}">${label}${st.sort === id ? (st.desc ? ' ↓' : ' ↑') : ''}</button>`
              : `<span>${label}</span>`
          )
          .join('')}
      </div>
      <div id="v16CashBody">
        ${
          filtered.length
            ? filtered
                .map((r, idx) => {
                  const tel = r.aiTel;
                  const isExp = st.expandedRowId === r.id;
                  const blocksOn = r.activeAgents >= 26 ? 3 : r.activeAgents >= 16 ? 2 : 1;
                  return `
          <div class="v21-tr-group" data-row-id="${esc(r.id)}">
            <a class="v16-row v16-cash-grid v16-tr" href="#cash/${encodeURIComponent(r.id)}">
              <span class="col-rank num">${String(idx + 1).padStart(2, '0')}</span>
              <div class="v16-asset-cell">
                ${renderMark(r)}
                <div class="v16-asset-meta">
                  <div class="v16-title-line">
                    <b>${esc(r.name)}</b>
                    <span class="v21-hb-tag">${esc(r.basis || 'Verified')} · ${esc(r.date || '—')}</span>
                  </div>
                  <small>${esc(r.sub)} · ${r.term}mo · ${fmtCompact(r.poolDepthUsd)} ${t('池深', 'Depth')}</small>
                </div>
              </div>
              <div class="v16-spark-cell">${renderSparklineSvg(r.spark)}</div>
              <div class="v16-num-cell">
                <b class="num">${amt(r.value)}</b>
                <small class="${r.momPct >= 0 ? 'dir-buy' : 'dir-sell'}">${r.momPct >= 0 ? '▲ +' : '▼ '}${r.momPct}% MoM</small>
              </div>
              <div class="v16-num-cell">
                <b class="num">${t('首损 20%', '20% Buffer')}</b>
                <small class="dir-buy">${t(`熔断 -40%`, `Halt -40%`)}</small>
              </div>
              <div class="v16-num-cell">
                <b class="num">${quoteOf(r) === 'none' ? t('暂无报价', 'No quote') : px(r.buyPer1000)}</b>
                <small class="num ${tel.isArb ? 'dir-buy' : ''}">${quoteOf(r) === 'model' ? t('估算价，不可交易 · ', 'Estimate, not tradable · ') : ''}${t('模型', 'Model')} $${tel.fairPer1000} (${tel.basisBps >= 0 ? '+' : ''}${tel.basisBps}bps)</small>
              </div>
              <div class="v16-num-cell">
                <span class="num">${quoteOf(r) === 'none' ? t('暂无报价', 'No quote') : px(r.sellPer1000)}</span>
                <small>${t(`价差 ${r.spreadPct}%`, `${r.spreadPct}% spd`)}</small>
              </div>
              <div class="v16-num-cell">
                <b class="num dir-buy">+${r.netReturnPct}%</b>
                <small class="num">${r.apyPct}% APY</small>
              </div>
              <div class="v16-num-cell">
                <div class="v21-ag-cell-top">
                  <b class="num">${fmtCompact(r.vol24h)}</b>
                  <span class="num dir-buy">${tel.agentBuyPct}%B</span>
                </div>
                <div class="v21-cons-bar"><i style="width:${tel.agentBuyPct}%"></i></div>
              </div>
              <div class="v16-act-cell v21-act-pair">
                <button type="button" class="v21-drawer-btn ${isExp ? 'active' : ''}" data-a="toggle-row-drawer" data-v="${esc(r.id)}">${t('详情', 'Info')}</button>
                <span class="row-cta"><span class="label">${t('交易', 'Trade')}</span> →</span>
              </div>
            </a>
            ${
              isExp
                ? `<div class="v21-row-drawer">
                    <div><small>${t('P=qᵗ 定价模型拆解', 'P=q^t PRICING FORMULA')}</small><b class="num">P = ${r.q.toFixed(3)}^${r.term} → Buy $${r.buyPer1000} · ${t('模型估值', 'Model')} $${tel.fairPer1000} · ${esc(r.basis || 'Verified')} (${esc(r.date || '—')})</b></div>
                    <div><small>${t('风控护盾与路由', 'RISK & EXECUTION')}</small><b class="num dir-buy">20% ${t('首损缓冲（保本线', 'First-Loss (Floor')} -${tel.zeroLossDropPct}%）· -40% ${t('熔断线 · RFQ 路由估算省', 'Halt · RFQ est.')} -${tel.rfqDiscountBps} bps</b></div>
                    <a class="solid v21-drawer-go" href="#cash/${encodeURIComponent(r.id)}">${t('进入终端 Buy / Sell →', 'Open Terminal →')}</a>
                  </div>`
                : ''
            }
          </div>`;
                })
                .join('')
            : `<div class="v16-empty-row">${t('没有匹配的现金流标的', 'No matching cashflow assets')}</div>`
        }
      </div>
    </div>

    <section class="v16-lower-deck">
      <div class="v16-deck-panel">
        <div class="v16-deck-head">
          <h2>${t('Twin 实盘收益排行榜', 'Top Performing Twins')}</h2>
          <span class="v16-deck-sub">${t('一键复制头部 Agent 交易策略到你的 Twin', '1-click copy top Agent strategy')}</span>
        </div>
        <div class="v16-mini-table">
          ${twinRows
            .map(
              (ag, i) => `
            <div class="v16-mini-row">
              <span class="col-rank num">0${i + 1}</span>
              <a class="v16-mini-id" href="#${ag.copyTarget.assetClass === 'compute' ? 'gpu' : 'cash'}/${encodeURIComponent(ag.copyTarget.assetId)}">
                <b>${esc(ag.name)}</b>
                <small>${esc(isZh ? ag.focusZh : ag.focusEn)}</small>
              </a>
              <div class="v16-mini-spark">${renderSparklineSvg(ag.equityCurve, 72, 20)}</div>
              <div class="v16-mini-stat">
                <b class="num dir-buy">+${ag.returnPct}%</b>
                <small>${t(`胜率 ${ag.winRatePct}%`, `${ag.winRatePct}% win`)}</small>
              </div>
              <button type="button" class="v18-copy-btn" data-a="copy-agent" data-v="${esc(ag.id)}">${t('复制策略', 'Copy')}</button>
            </div>`
            )
            .join('')}
        </div>
      </div>

      <div class="v16-deck-panel">
        <div class="v16-deck-head">
          <h2>${t('近期模拟成交流', 'Recent Simulated Fills')}</h2>
          <span class="v16-deck-sub">${t('实时 Buy / Sell 动态', 'Live Buy / Sell tape')}</span>
        </div>
        <div class="v16-mini-table">
          ${tapeRows
            .map(
              (f) => `
            <a class="v16-tape-row" href="${esc(f.href)}">
              <span class="num v16-tape-ts">${esc(f.ts)}</span>
              <b class="v16-tape-name">${esc(f.asset)}</b>
              <span class="v16-side-tag ${f.side === 'buy' ? 'is-buy' : 'is-sell'}">${f.side === 'buy' ? 'Buy' : 'Sell'}</span>
              <span class="num v16-tape-px">${esc(f.price)}</span>
              <b class="num v16-tape-amt">${esc(f.notional)}</b>
            </a>`
            )
            .join('')}
        </div>
      </div>
    </section>

    <p class="v16-footnote">
      ${t(
        '各项目披露月份与口径不同。Buy / Sell 价格按每 $1,000 到期面值通过 P = qᵗ 模拟测算，当前为交互演练环境，不发生真实资金划转。',
        'Disclosure dates vary across projects. Buy / Sell quotes per $1,000 face value are model-derived (P = q^t) in simulation mode.'
      )}
    </p>`;
}

function renderComputeLeaderboardPage(st) {
  const isZh = st.lang === 'zh';
  const t = (zh, en) => (isZh ? zh : en);
  const allRows = buildComputeRows();
  const totalFacility = allRows.reduce((s, r) => s + r.facilityUsd, 0);
  const totalEquip = allRows.reduce((s, r) => s + r.equipmentValueUsd, 0);
  const totalInsured = allRows.reduce((s, r) => s + (r.insurance?.propertyLimitUsd || 0), 0);
  const totalKw = allRows.reduce((s, r) => s + (r.powerKw || 0), 0);
  const totalGpus = allRows.reduce((s, r) => s + (r.gpuCount || 0), 0);
  const avgCollateralRatio = totalFacility > 0 ? Math.round((totalEquip / totalFacility) * 100) : 150;

  const qText = st.query.trim().toLowerCase();
  const filtered = allRows
    .filter((r) => {
      if (st.gpuFilter === 'verified' && r.listingTier !== 'verified') return false;
      if (st.gpuFilter === 'ps_opt' && r.aiTel?.optimalMode !== 'profit_share') return false;
      if (st.gpuFilter === 'benchmark' && r.listingTier !== 'benchmark') return false;
      if (!qText) return true;
      return `${r.nameZh} ${r.nameEn} ${r.operator} ${r.hardware} ${r.code}`.toLowerCase().includes(qText);
    })
    .sort((a, b) => {
      const dir = st.desc ? -1 : 1;
      const key = st.sort === 'name' && !isZh ? 'nameEn' : st.sort;
      const av = a[key] ?? a.value;
      const bv = b[key] ?? b.value;
      return typeof av === 'number' && typeof bv === 'number'
        ? dir * (av - bv)
        : dir * String(av).localeCompare(String(bv));
    });
  const topGpu = filtered[0] || allRows[0];

  return `
    ${renderHomeTwinCommandBar(st)}
    ${renderMarketCategoryTabs(st)}

    <section class="v16-kpi-strip is-5" aria-label="Compute Debt Summary">
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t('总融资规模', 'TOTAL FACILITIES')}</span><em>01</em></div>
        <b class="num">${fmtCompact(totalFacility)}</b>
        <small>${t(`${allRows.length} 个算力债池（含 Phala 实盘结构）`, `${allRows.length} GPU facilities`)}</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t('抵押硬件总值 / 抵押率', 'COLLATERAL / LTV')}</span><em>02</em></div>
        <b class="num">${fmtCompact(totalEquip)}</b>
        <small>${t(`加权硬件抵押率 ${avgCollateralRatio}%`, `Weighted coverage ${avgCollateralRatio}%`)}</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t('纳管 NVIDIA GPU', 'MANAGED GPUS')}</span><em>03</em></div>
        <b class="num">${totalGpus} ${t('卡', 'GPUs')}</b>
        <small>B300 · Vera Rubin NVL72 · B200 · H200</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t('财产险总保额', 'INSURED COVERAGE')}</span><em>04</em></div>
        <b class="num">${fmtCompact(totalInsured)}</b>
        <small>${t('Loss Payee 第一顺位赔款受偿人', 'First-loss payee lien')}</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t('机房托管总电力', 'COLOCATION POWER')}</span><em>05</em></div>
        <b class="num">${(totalKw / 1000).toFixed(2)} MW</b>
        <small>${t('Hillsboro 504 kW 等 Tier-III/IV 园区', 'Tier-III/IV dual-feed campuses')}</small>
      </div>
    </section>

    <div class="v16-toolbar">
      <div class="v16-filter-pills">
        <button type="button" data-a="gpu-filter" data-v="all" class="${st.gpuFilter === 'all' ? 'active' : ''}">${t(`全部 (${allRows.length})`, `All (${allRows.length})`)}</button>
        <button type="button" data-a="gpu-filter" data-v="verified" class="${st.gpuFilter === 'verified' ? 'active' : ''}">● ${t('实盘结构 (Phala)', 'Verified (Phala)')}</button>
        <button type="button" data-a="gpu-filter" data-v="ps_opt" class="${st.gpuFilter === 'ps_opt' ? 'active' : ''}">${t('利润分成占优', 'Profit-Share Optimal')}</button>
        <button type="button" data-a="gpu-filter" data-v="benchmark" class="${st.gpuFilter === 'benchmark' ? 'active' : ''}">◐ ${t('基准演练', 'Benchmark')}</button>
      </div>
      <label class="v16-search">
        ${ICON_SEARCH}
        <input id="v16Search" type="text" value="${esc(st.query)}" placeholder="${t('搜索运营商 / GPU 型号', 'Search operator or GPU model')}" autocomplete="off" />
      </label>
    </div>

    ${
      topGpu
        ? `<div class="v21-synth-bar">
            <div class="v21-synth-left">
              ${renderEqualizer(true)}
              <span>${t(
                `算力池摘要：<b>${esc(topGpu.nameZh)}</b> · ${topGpu.aiTel.activeNodes}/${topGpu.aiTel.totalNodes} 节点在线 · Rental 收入占比 ${topGpu.aiTel.rentalHedgePct}% · 期末残值 ≥${topGpu.aiTel.breakEvenResidualPct}% 时利润分成高于固定月租`,
                `Summary: <b>${esc(topGpu.nameEn)}</b> · ${topGpu.aiTel.activeNodes}/${topGpu.aiTel.totalNodes} nodes online · Rental share ${topGpu.aiTel.rentalHedgePct}%`
              )}</span>
            </div>
            <a class="v21-synth-cta" href="#gpu/${encodeURIComponent(topGpu.id)}">${t('进入算力终端 →', 'Open GPU Terminal →')}</a>
          </div>`
        : ''
    }

    <div class="v16-table-wrap">
      <div class="v16-row v16-gpu-grid v16-thead">
        <span class="col-rank">#</span>
        <button type="button" data-sort="name" class="${st.sort === 'name' ? 'is-sorted' : ''}">${t('算力项目 / 节点与电力', 'FACILITY / INFRASTRUCTURE')}${st.sort === 'name' ? (st.desc ? ' ↓' : ' ↑') : ''}</button>
        <span>${t('收益结构 / 盈亏平衡', 'STRUCTURE / BREAK-EVEN')}</span>
        <button type="button" data-sort="value" class="${st.sort === 'value' ? 'is-sorted' : ''}">${t('首期规模 / 抵押率', 'FACILITY / LTV')}${st.sort === 'value' ? (st.desc ? ' ↓' : ' ↑') : ''}</button>
        <button type="button" data-sort="aprHigh" class="${st.sort === 'aprHigh' ? 'is-sorted' : ''}">${t('历史/参考年化', 'EST. APR')}${st.sort === 'aprHigh' ? (st.desc ? ' ↓' : ' ↑') : ''}</button>
        <button type="button" data-sort="extra" class="${st.sort === 'extra' ? 'is-sorted' : ''}">${t('募集进度 / 收入结构', 'FUNDED / REVENUE')}${st.sort === 'extra' ? (st.desc ? ' ↓' : ' ↑') : ''}</button>
        <span>${t('保险与抵押保障', 'INSURANCE & LIEN')}</span>
        <span>${t('操作', 'ACTION')}</span>
      </div>
      <div id="v16GpuBody">
        ${
          filtered.length
            ? filtered
                .map((r, idx) => {
                  const tel = r.aiTel;
                  const isExp = st.expandedRowId === r.id;
                  return `
          <div class="v21-tr-group" data-row-id="${esc(r.id)}">
            <a class="v16-row v16-gpu-grid v16-tr" href="#gpu/${encodeURIComponent(r.id)}">
              <span class="col-rank num">${String(idx + 1).padStart(2, '0')}</span>
              <div class="v16-asset-cell">
                ${renderMark(r)}
                <div class="v16-asset-meta">
                  <div class="v16-title-line">
                    <b>${esc(isZh ? r.nameZh : r.nameEn)}</b>
                    <span class="v16-tier-badge ${r.listingTier === 'verified' ? 'is-verified' : 'is-bench'}">
                      ${r.listingTier === 'verified' ? t('● 实盘结构', '● Verified') : t('◐ 基准演练', '◐ Benchmark')}
                    </span>
                  </div>
                  <small><span class="dir-buy">● ${tel.activeNodes}/${tel.totalNodes} ${t('节点在线', 'Online')}</span> · ${r.powerKw} kW · ${esc(r.colocation?.site || '')}</small>
                </div>
              </div>
              <div class="v16-struct-cell">
                <b class="num">${tel.optimalMode === 'profit_share' ? t(`70% 分成 (${tel.profitShareAprPct}%)`, `70% Share (${tel.profitShareAprPct}%)`) : t(`${r.tenorMonths}期月租 (${tel.leaseAprPct}%)`, `${r.tenorMonths}m Lease`)}</b>
                <small>${t(`残值 ≥${tel.breakEvenResidualPct}% 分成占优`, `Res ≥${tel.breakEvenResidualPct}% beats lease`)}</small>
              </div>
              <div class="v16-num-cell">
                <b class="num">${fmtCompact(r.facilityUsd)}</b>
                <small>${t(`抵押率 ${r.collateralRatioPct}% · ${fmtCompact(r.equipmentValueUsd)}`, `${r.collateralRatioPct}% LTV · ${fmtCompact(r.equipmentValueUsd)}`)}</small>
              </div>
              <div class="v16-num-cell">
                <b class="num dir-buy">${pct(r.aprLow, 1)}–${pct(r.aprHigh, 1)}</b>
                <small class="num">${t('模型', 'Model')} $${tel.fairPricePer1000} (+${tel.basisBps}bps)</small>
              </div>
              <div class="v16-prog-cell">
                <div class="v16-prog-top"><b class="num">${r.filledPct}%</b><small>Inf ${tel.inferenceSharePct}% / Rent ${tel.rentalHedgePct}%</small></div>
                <div class="v16-prog-bar"><i style="width:${clamp(r.filledPct, 0, 100)}%"></i></div>
              </div>
              <div class="v16-shield-cell">
                <span class="v16-micro-tag">Loss Payee ${fmtCompact(r.insurance.propertyLimitUsd)}</span>
                <span class="v16-micro-tag">${r.gpuCount} GPU · ${r.powerKw} kW</span>
              </div>
              <div class="v16-act-cell v21-act-pair">
                <button type="button" class="v21-drawer-btn ${isExp ? 'active' : ''}" data-a="toggle-row-drawer" data-v="${esc(r.id)}">${t('详情', 'Info')}</button>
                <span class="row-cta"><span class="label">${t('交易', 'Trade')}</span> →</span>
              </div>
            </a>
            ${
              isExp
                ? `<div class="v21-row-drawer">
                    <div><small>${t('物理节点与收入构成', 'INFRASTRUCTURE & REVENUE MIX')}</small><b class="num">${tel.activeNodes}/${tel.totalNodes} 节点在线 (${tel.onlineRatioPct}%) · Rental 长约占比 ${tel.rentalHedgePct}% · 机房 ${r.powerKw} kW</b></div>
                    <div><small>${t('条款结构与保险顺位', 'TERMS & INSURANCE')}</small><b class="num dir-buy">Loss Payee ${fmtCompact(r.insurance.propertyLimitUsd)} 第一顺位 · 期末残值 ≥${tel.breakEvenResidualPct}% 时利润分成高于固定月租</b></div>
                    <a class="solid v21-drawer-go" href="#gpu/${encodeURIComponent(r.id)}">${t('进入算力终端 →', 'Open GPU Terminal →')}</a>
                  </div>`
                : ''
            }
          </div>`;
                })
                .join('')
            : `<div class="v16-empty-row">${t('没有匹配的算力借贷标的', 'No matching compute facilities')}</div>`
        }
      </div>
    </div>

    <p class="v16-footnote">
      ${t(
        'Phala B300 与 Vera Rubin NVL72 数据源自真实设备融资方案（含 30% 原值 + 70% 残值退出与 36 期月付模型）；标注「基准演练」的池子为机构期限对比样本。所有点击下单均为本页模拟。',
        'Phala B300 and Vera Rubin NVL72 reflect real equipment financing structures; Benchmark pools provide comparative institutional structures in simulation mode.'
      )}
    </p>`;
}

function renderPricingCurveSvg(asset, stressRatio, isZh) {
  const pr = computePoolPricing(asset, stressRatio);
  const maxT = Math.max(24, Math.ceil(pr.t * 1.4));
  const W = 640;
  const H = 220;
  const padL = 54;
  const padR = 24;
  const padT = 20;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const toX = (tVal) => padL + (clamp(tVal, 0, maxT) / maxT) * plotW;
  const toY = (px) => padT + (1 - (clamp(px, 500, 1000) - 500) / 500) * plotH;

  const pts = [];
  for (let i = 0; i <= 40; i += 1) {
    const tVal = (i / 40) * maxT;
    const pVal = 1000 * Math.pow(pr.q, tVal);
    pts.push(`${i === 0 ? 'M' : 'L'}${toX(tVal).toFixed(1)},${toY(pVal).toFixed(1)}`);
  }

  const curX = toX(pr.t);
  const curY = toY(pr.buyPer1000);
  const sellY = toY(pr.sellPer1000);

  return `
    <div class="v16-chart-box">
      <svg class="v16-svg-curve" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
        ${[1000, 900, 800, 700, 600, 500]
          .map((tick) => {
            const y = toY(tick).toFixed(1);
            return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="grid-line" />
              <text x="${padL - 8}" y="${Number(y) + 3}" text-anchor="end" class="axis-lbl">$${tick}</text>`;
          })
          .join('')}
        ${[0, Math.round(maxT * 0.25), Math.round(maxT * 0.5), Math.round(maxT * 0.75), maxT]
          .map((tm) => {
            const x = toX(tm).toFixed(1);
            return `<text x="${x}" y="${H - 10}" text-anchor="middle" class="axis-lbl">${tm}m</text>`;
          })
          .join('')}
        <path d="${pts.join(' ')}" class="curve-main" />
        <line x1="${curX.toFixed(1)}" y1="${padT}" x2="${curX.toFixed(1)}" y2="${H - padB}" class="crosshair-line" />
        <line x1="${padL}" y1="${curY.toFixed(1)}" x2="${curX.toFixed(1)}" y2="${curY.toFixed(1)}" class="crosshair-line" />
        <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="5" class="dot-primary" />
        <circle cx="${curX.toFixed(1)}" cy="${sellY.toFixed(1)}" r="3.5" class="dot-hollow" />
        <text x="${Math.min(W - 140, curX + 10).toFixed(1)}" y="${Math.max(padT + 14, curY - 10).toFixed(1)}" class="callout-lbl">Buy $${pr.buyPer1000} · t=${pr.t}m</text>
        <text x="${Math.min(W - 140, curX + 10).toFixed(1)}" y="${Math.min(H - padB - 6, sellY + 15).toFixed(1)}" class="callout-sub">Sell $${pr.sellPer1000}</text>
      </svg>
      <div class="v16-formula-strip">
        <div><small>${isZh ? '核心定价公式' : 'PRICING FORMULA'}</small><b class="num">P = qᵗ = ${pr.q.toFixed(3)}^${pr.t} = ${(pr.buyPer1000 / 1000).toFixed(3)}</b></div>
        <div><small>${isZh ? '未回款余额 U' : 'UNPAID POOL U'}</small><b class="num">${fmtCompact(pr.U)}</b></div>
        <div><small>${isZh ? '调整后月收 m' : 'MONTHLY REV m'}</small><b class="num">${amt(pr.m)}</b></div>
        <div><small>${isZh ? '回款周期 t = U / m' : 'PAYBACK t = U / m'}</small><b class="num">${pr.t} mo</b></div>
      </div>
    </div>`;
}

function renderCashflowDetailLeft(st, asset, embedded = false) {
  const isZh = st.lang === 'zh';
  const t = (zh, en) => (isZh ? zh : en);
  const pr = computePoolPricing(asset, st.stressRatio);
  const netReturnPct = pr.buyPer1000 > 0 ? Number((((1000 - pr.buyPer1000) / pr.buyPer1000) * 100).toFixed(1)) : 0;
  const stressPct = Math.round(st.stressRatio * 100);
  const wf = computeWaterfallScenarios(asset, st.stressRatio, Math.max(1000, Number(st.amount) || 5000));
  const paused = pr.riskState === 'AI_RISK_PAUSE';
  const size = Math.max(1000, Number(st.amount) || 5000);
  const cost = Math.round((pr.buyPer1000 * size) / 1000);
  const graph = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const x = Math.ceil(pr.t / 6) * i;
    const y = Math.round(size * Math.min(1, x / Math.max(1, pr.t)));
    return [x, y];
  });

  let canvasHtml = '';
  if (st.cashTab === 'stress') {
    const dropPct = Math.max(0, Math.round((1 - st.stressRatio) * 100));
    const bufferRemainPct = clamp(Math.round(((20 - Math.min(20, dropPct)) / 20) * 100), 0, 100);
    canvasHtml = `
      <div class="v16-stress-box">
        ${
          paused
            ? `<div class="v16-halt-banner">
                <b>■ ${t('AI 自动停盘已触发（营收偏离 ≤ -40%）', 'AI CIRCUIT BREAKER ACTIVE (REV ≤ -40%)')}</b>
                <span>${t('已冻结新增 Buy 撮合，锁定收单回款优先清偿存量份额。', 'New Buy fills frozen; collection escrow locked for existing holders.')}</span>
              </div>`
            : ''
        }
        <div class="v16-slider-head">
          <div>
            <b>${t('营收压力系数', 'Revenue Stress Ratio')}</b>
            <small>${t('拖动模拟公司月收跌涨，验证 20% 首损缓冲与 -40% 自动停盘', 'Simulate revenue shocks across 20% first-loss buffer and -40% halt')}</small>
          </div>
          <div class="v16-slider-actions">
            <b class="num v16-slider-val" id="v16StressVal">${stressPct}%</b>
            <button type="button" class="v16-mini-btn ${paused ? 'active' : ''}" data-a="demo-halt">
              ${paused ? t('重置 100% 基准', 'Reset 100%') : t('演示 -40% 自动停盘', 'Demo -40% Halt')}
            </button>
          </div>
        </div>
        <input type="range" id="v16StressSlider" min="50" max="150" step="5" value="${stressPct}" aria-label="Revenue Stress Ratio" />
        <div id="v16StressDynamic">
        <div class="v16-anchor-row">
          ${[50, 60, 80, 100, 150]
            .map(
              (v) => `<button type="button" data-a="set-stress" data-v="${v}" class="${stressPct === v ? 'active' : ''}">${v}%${v === 60 ? (isZh ? ' 停盘线' : ' Halt') : v === 80 ? (isZh ? ' 首损临界' : ' Buffer') : ''}</button>`
            )
            .join('')}
        </div>

        <div class="v16-waterfall-bar-wrap">
          <div class="v16-wf-label">
            <span>${t('80% 优先买方份额（实心保护）', '80% Senior Buyer Tranche')}</span>
            <span>${t(`20% 首损缓冲剩余 ${bufferRemainPct}%`, `20% First-Loss Remaining: ${bufferRemainPct}%`)}</span>
          </div>
          <div class="v16-wf-bar">
            <div class="wf-senior" style="width:80%"></div>
            <div class="wf-buffer" style="width:${(bufferRemainPct * 0.2).toFixed(1)}%"></div>
          </div>
        </div>

        <div class="v16-wf-table">
          <div class="v16-wf-tr is-head">
            <span>${t('假设回款缺口', 'Shortfall')}</span>
            <span>${t('Loka 20% 首损吸收', 'First-Loss Absorbed')}</span>
            <span>${t('买方最终回收', 'Buyer Payout')}</span>
            <span>${t('净损益', 'Net P&L')}</span>
          </div>
          ${wf.rows
            .map(
              (row) => `
            <div class="v16-wf-tr">
              <span class="num">-${row.dropPct}%</span>
              <span class="num">${money(row.lokaAbsorbed)}</span>
              <b class="num">${money(row.buyerPayout)}</b>
              <b class="num ${row.netWithLoka >= 0 ? 'dir-buy' : 'dir-sell'}">${row.netWithLoka >= 0 ? '+' : ''}${money(row.netWithLoka)}</b>
            </div>`
            )
            .join('')}
        </div>
        </div>
      </div>`;
  } else if (st.cashTab === 'receipts') {
    canvasHtml = `
      <div class="v16-receipts-box">
        <div class="v16-bar-chart">
          ${graph
            .map(
              ([m, y], idx) => `
            <div class="v16-bar-col ${idx === graph.length - 1 ? 'is-last' : ''}">
              <small class="num">${y >= 10000 ? fmtCompact(y) : money(y)}</small>
              <i style="height:${Math.max(4, Math.round((136 * y) / Math.max(1, size)))}px"></i>
              <span class="num">${m}m</span>
            </div>`
            )
            .join('')}
        </div>
        <div class="v16-kv-grid">
          <div class="kv"><span>${t('对应模拟面值', 'Simulated Face Value')}</span><strong class="num">${money(size)}</strong></div>
          <div class="kv"><span>${t('当前 Buy 成本', 'Estimated Buy Cost')}</span><strong class="num">${money(cost)}</strong></div>
          <div class="kv"><span>${t('到期预计净收益', 'Projected Net Gain')}</span><strong class="num dir-buy">+${money(size - cost)}</strong></div>
          <div class="kv"><span>${t('数据披露口径', 'Disclosure Basis')}</span><strong>${esc(asset.basis || 'Stripe / Bank Verified')} (${esc(asset.date || '—')})</strong></div>
        </div>
      </div>`;
  } else if (st.cashTab === 'fundamentals') {
    canvasHtml = `
      <div class="v16-receipts-box">
        <div class="v16-eyebrow" style="margin-bottom:10px;">VERIFIED FUNDAMENTALS &amp; PRICING PARAMETERS</div>
        <div class="v16-kv-grid" style="margin-top:0;border-top:0;">
          <div class="kv"><span>${t('核验月收 (MRR)', 'Verified Monthly Rev')}</span><strong class="num">${amt(asset.mrr)} (${asset.momPct >= 0 ? '+' : ''}${asset.momPct}% MoM)</strong></div>
          <div class="kv"><span>${t('流动性池未回款余额 (U)', 'Pool Liquidity Depth (U)')}</span><strong class="num">${fmtCompact(pr.U)}</strong></div>
          <div class="kv"><span>${t('回款周期 (t = U / m)', 'Payback Term (t)')}</span><strong class="num">${pr.t} mo · q = ${pr.q.toFixed(3)}</strong></div>
          <div class="kv"><span>${t('项目域名与行业类别', 'Domain & Category')}</span><strong class="num">${esc(asset.sub)} · ${esc(asset.category || 'SaaS')}</strong></div>
          <div class="kv"><span>${t('风控结构（首损 / 熔断）', 'Risk Guardrails')}</span><strong class="num">20.0% First-Loss · -40% Circuit Breaker</strong></div>
          <div class="kv"><span>${t('数据披露来源与月份', 'Disclosure Basis & Date')}</span><strong class="num">${esc(asset.basis || 'Verified')} · ${esc(asset.date || '—')}</strong></div>
        </div>
      </div>`;
  } else {
    canvasHtml = renderPricingCurveSvg(asset, st.stressRatio, isZh);
  }

  if (embedded) {
    return `
      <div class="v16-detail-left is-embedded">
        <div class="v16-subtabs" role="tablist">
          <button type="button" data-a="cash-tab" data-v="curve" class="${st.cashTab === 'curve' ? 'active' : ''}">${t('定价曲线 (P = qᵗ)', 'Pricing Curve (P = q^t)')}</button>
          <button type="button" data-a="cash-tab" data-v="stress" class="${st.cashTab === 'stress' ? 'active' : ''}">${t('20% 首损压力测试', '20% First-Loss Stress')}</button>
          <button type="button" data-a="cash-tab" data-v="receipts" class="${st.cashTab === 'receipts' ? 'active' : ''}">${t('累计回款模拟', 'Projected Receipts')}</button>
          <button type="button" data-a="cash-tab" data-v="fundamentals" class="${st.cashTab === 'fundamentals' ? 'active' : ''}">${t('基本面与账本核验', 'Fundamentals & Audit')}</button>
        </div>
        ${canvasHtml}
      </div>`;
  }

  return `
    <div class="v16-detail-left">
      <a class="v16-back" href="#cash" data-nav="cash">${ICON_BACK}<span>${t('返回现金流交易排行榜', 'Back to Cashflow Leaderboard')}</span><kbd>ESC</kbd></a>

      <div class="v16-detail-hero">
        <div class="v16-detail-title">
          ${renderMark(asset, true)}
          <div>
            <div class="v16-eyebrow">CASHFLOW TRADING &nbsp;/&nbsp; ${esc(asset.category || 'SAAS').toUpperCase()}</div>
            <h1>${esc(asset.name)}</h1>
            <small>${esc(asset.sub)} · ${esc(asset.date || '—')} · ${esc(asset.basis || 'Verified')}</small>
          </div>
        </div>
        <span class="v16-state-chip ${paused ? 'is-halt' : 'is-live'}">
          ${paused ? t('■ AI 自动停盘 (-40%)', '■ AI HALT (-40%)') : t('● 正常撮合', '● LIVE MATCHING')}
        </span>
      </div>

      <section class="v16-facts-bar is-6">
        <div><small>${t('月收入指标', 'MONTHLY REV')}</small><b class="num">${amt(asset.mrr)}</b></div>
        <div><small>${t('回款周期 t', 'PAYBACK')}</small><b class="num">${pr.t} mo</b></div>
        <div><small>BUY / $1K</small><b class="num">${quoteOf(asset) === 'none' ? '—' : px(pr.buyPer1000)}</b></div>
        <div><small>SELL / $1K</small><b class="num">${quoteOf(asset) === 'none' ? '—' : px(pr.sellPer1000)}</b></div>
        <div><small>${t('到期净收益', 'NET / APY')}</small><b class="num dir-buy">+${netReturnPct}%</b></div>
        <div><small>${t('池深度 / AGENT', 'DEPTH')}</small><b class="num">${fmtCompact(pr.U)}</b></div>
      </section>

      <div class="v16-subtabs" role="tablist">
        <button type="button" data-a="cash-tab" data-v="curve" class="${st.cashTab === 'curve' ? 'active' : ''}">${t('定价曲线 (P = qᵗ)', 'Pricing Curve (P = q^t)')}</button>
        <button type="button" data-a="cash-tab" data-v="stress" class="${st.cashTab === 'stress' ? 'active' : ''}">${t('20% 首损压力测试', '20% First-Loss Stress')}</button>
        <button type="button" data-a="cash-tab" data-v="receipts" class="${st.cashTab === 'receipts' ? 'active' : ''}">${t('累计回款模拟', 'Projected Receipts')}</button>
        <button type="button" data-a="cash-tab" data-v="fundamentals" class="${st.cashTab === 'fundamentals' ? 'active' : ''}">${t('基本面与账本核验', 'Fundamentals & Audit')}</button>
      </div>

      ${canvasHtml}
    </div>`;
}

function renderComputeDetailLeft(st, pool, embedded = false) {
  const isZh = st.lang === 'zh';
  const t = (zh, en) => (isZh ? zh : en);
  const mode = st.computeMode || pool.defaultMode || 'profit_share';
  const rawAmt = Number(st.amount);
  const size = Number.isFinite(rawAmt) && rawAmt >= 1000 ? rawAmt : 10000;
  const proj = computeGpuLoanProjection(pool, size, mode, st.residualPct);
  const rackBase = pool.rackUnitCostUsd === 7_600_000 ? 7_600_000 : pool.sampleLoanUsd || pool.facilityUsd;
  const exitBench = computeGpuExitSettlement(rackBase, st.residualPct);
  const leaseMult = Number(pool.leaseTotalMultiple || 1.2).toFixed(2);
  const trancheTotalM = (pool.loanTranches || []).reduce((s, tr) => s + (Number(tr.principalM) || 0), 0);

  const maxRev = Math.max(...(pool.monthlyRecord || []).map((m) => m.totalK), 1);
  const fg = pool.fleetGrid || { total: 8, online: 8, maintenance: 0, pending: 0 };
  const cells = [];
  for (let i = 0; i < fg.total; i += 1) {
    const kind = i < fg.online ? 'online' : i < fg.online + fg.maintenance ? 'maint' : 'pending';
    cells.push({ idx: i, kind });
  }
  const selCell = cells[clamp(st.selectedFleetCell || 0, 0, Math.max(0, cells.length - 1))] || { idx: 0, kind: 'online' };
  const cellStatusLabel = {
    online: t('在线计费中 (Inference / Rental)', 'Online Billing'),
    maint: t('例行维护窗口', 'Maintenance Window'),
    pending: t('待交付 / 机房验收排期', 'Pending Commissioning'),
  }[selCell.kind];

  return `
    <div class="v16-detail-left ${embedded ? 'is-embedded' : ''}">
      ${
        embedded
          ? ''
          : `<a class="v16-back" href="#gpu" data-nav="gpu">${ICON_BACK}<span>${t('返回数据中心 / 算力借贷排行榜', 'Back to Compute Debt Leaderboard')}</span><kbd>ESC</kbd></a>

      <div class="v16-detail-hero">
        <div class="v16-detail-title">
          ${renderMark(pool, true)}
          <div>
            <div class="v16-eyebrow">DATA CENTER / GPU DEBT &nbsp;/&nbsp; ${esc(pool.operator).toUpperCase()}</div>
            <h1>${esc(isZh ? pool.nameZh : pool.nameEn)}</h1>
            <small>${esc(pool.hardware)} · ${esc(pool.colocation?.site || '')}</small>
          </div>
        </div>
        <div class="v16-hero-badges">
          <span class="v16-tier-badge ${pool.listingTier === 'verified' ? 'is-verified' : 'is-bench'}">
            ${pool.listingTier === 'verified' ? t('● 实盘融资结构', '● Verified Structure') : t('◐ 基准演练标的', '◐ Benchmark Pool')}
          </span>
          <span class="v16-micro-tag">Loss Payee ${fmtCompact(pool.insurance.propertyLimitUsd)}</span>
        </div>
      </div>

      <section class="v16-facts-bar">
        <div><small>${t('首期融资规模', 'FACILITY SIZE')}</small><b class="num">${fmtCompact(pool.facilityUsd)}</b></div>
        <div><small>${t('抵押硬件估值', 'HARDWARE VALUE')}</small><b class="num">${fmtCompact(pool.equipmentValueUsd)}</b></div>
        <div><small>${t('历史/参考年化', 'EST. APR')}</small><b class="num dir-buy">${pct(pool.aprLow, 1)}–${pct(pool.aprHigh, 1)}</b></div>
        <div><small>${t('募集进度', 'FUNDED')}</small><b class="num">${pool.filledPct}%</b></div>
      </section>`
      }

      <!-- Module 1: Dual Financing Structure Switcher & Real-Time Calculator -->
      <section class="v16-section-card">
        <div class="v16-sec-head">
          <div>
            <div class="v16-eyebrow">MODULE 01 · ${t('融资结构切换与实时试算', 'FINANCING STRUCTURE')}</div>
            <h2>${mode === 'profit_share' ? t('抵押利润分成贷（70% 利润按季分红 + 30%/70% 残值退出）', 'Secured Profit-Share Loan (70% Quarterly + 30%/70% Exit)') : t(`固定设备融资租赁（${pool.tenorMonths} 期固定月付）`, `Fixed Equipment Lease (${pool.tenorMonths} Monthly Payments)`)}</h2>
          </div>
          <div class="v16-struct-toggle">
            <button type="button" data-a="cmode" data-v="profit_share" class="${mode === 'profit_share' ? 'active' : ''}">${t('利润分成 70%', 'Profit-Share 70%')}</button>
            <button type="button" data-a="cmode" data-v="lease" class="${mode === 'lease' ? 'active' : ''}">${t(`固定月租 ${pool.tenorMonths}期`, `Fixed Lease ${pool.tenorMonths}m`)}</button>
          </div>
        </div>

        ${
          mode === 'profit_share'
            ? `
          <div class="v16-slider-head">
            <div>
              <b>${t('到期设备残值率滑块', 'Exit Residual Market Value')}</b>
              <small>${t(`基准本金 ${fmtCompact(rackBase)} · 公式：Exit = 30% 原值保底 + 70% 期末市场残值`, `Base ${fmtCompact(rackBase)} · Exit = 30% Original Cost + 70% Exit Market Value`)}</small>
            </div>
            <b class="num v16-slider-val" id="v16ResidualVal">${st.residualPct}% → ${fmtCompact(exitBench.totalExitUsd)} (${exitBench.recoveryPct}%)</b>
          </div>
          <input type="range" id="v16ResidualSlider" min="0" max="100" step="5" value="${st.residualPct}" aria-label="Residual Value Percentage" />
          <div id="v16ResidualDynamic">
          <div class="v16-anchor-row">
            ${[25, 50, 75, 100]
              .map((pVal) => {
                const ex = computeGpuExitSettlement(rackBase, pVal);
                return `<button type="button" data-a="set-residual" data-v="${pVal}" class="${st.residualPct === pVal ? 'active' : ''}">${pVal}% → $${ex.totalExitM.toFixed(2)}M</button>`;
              })
              .join('')}
          </div>
          <div class="v16-formula-strip">
            <div><small>${t(`按 ${money(size)} 认购 · 季度分红`, `Quarterly Dist (${money(size)})`)}</small><b class="num">${money(proj.quarterlyPayoutUsd)} / Q</b></div>
            <div><small>${t('累计分红总额', 'Total Distributions')}</small><b class="num">${money(proj.totalDistributionsUsd)}</b></div>
            <div><small>${t('期末残值退出回收', 'Residual Exit Payout')}</small><b class="num">${money(proj.exitSettlementUsd)}</b></div>
            <div><small>${t('合计预计回流 / 单利年化', 'Total Return / Simple APR')}</small><b class="num dir-buy">${money(proj.totalCashbackUsd)} (${proj.estAprPct}%)</b></div>
          </div>
          </div>`
            : `
          <div class="v16-formula-strip">
            <div><small>${t('基准月付租金', 'Benchmark Monthly Lease')}</small><b class="num">${money(pool.monthlyLeasePerRackUsd)} / mo</b></div>
            <div><small>${t(`${pool.tenorMonths} 期总回款倍数`, `${pool.tenorMonths}m Return Multiple`)}</small><b class="num">${leaseMult}×${pool.hgxTwoRackMonthlyLeaseUsd ? ` · HGX ${money(pool.hgxTwoRackMonthlyLeaseUsd)}/mo` : ''}</b></div>
            <div><small>${t(`按 ${money(size)} 认购 · 每月回款`, `Monthly Payout (${money(size)})`)}</small><b class="num">${money(proj.monthlyPayoutUsd)} / mo</b></div>
            <div><small>${t('期满总回款 / 净收益', 'Total Payout / Net Gain')}</small><b class="num dir-buy">${money(proj.totalCashbackUsd)} (+${money(proj.netProfitUsd)})</b></div>
          </div>`
        }
      </section>

      <!-- Module 2: Real Commercial Revenue & Dual-Engine Complementarity -->
      <section class="v16-section-card">
        <div class="v16-sec-head">
          <div>
            <div class="v16-eyebrow">MODULE 02 · ${t('商业流水与双引擎互补实证', 'COMMERCIAL REVENUE & TRACK RECORD')}</div>
            <h2>${pool.id === 'phala-rubin-nvl72' ? t('Phala 现役 B300 运营参考流水（NVL72 预计 2027 交付）', 'Phala Active B300 Operating Reference (NVL72 2027 Delivery)') : t('Inference 推理 API + GPU Rental 整机租赁月度流水（Sep – Dec*）', 'Monthly Inference + GPU Rental Revenue (Sep – Dec*)')}</h2>
          </div>
          <div class="v16-legend">
            <span><i class="lg-solid"></i>Inference</span>
            <span><i class="lg-hatch"></i>GPU Rental</span>
          </div>
        </div>

        <div class="v16-stacked-bars">
          ${(pool.monthlyRecord || [])
            .map((m) => {
              const infH = Math.max(8, Math.round((120 * m.inferenceK) / maxRev));
              const renH = Math.max(8, Math.round((120 * m.rentalK) / maxRev));
              return `
              <div class="v16-stack-col">
                <b class="num">$${m.totalK.toFixed(1)}k</b>
                <div class="v16-stack-bar">
                  <div class="seg-rental" style="height:${renH}px" title="GPU Rental $${m.rentalK}k"></div>
                  <div class="seg-infer" style="height:${infH}px" title="Inference $${m.inferenceK}k"></div>
                </div>
                <span class="num">${esc(m.month)}</span>
                <small class="num">Inf $${m.inferenceK}k · Rent $${m.rentalK}k</small>
              </div>`;
            })
            .join('')}
        </div>
        <div class="v16-micro-note">${t('* Dec* 为当期截点暂估数据；Inference 波动期由 GPU Rental 长约整机租赁补位，对冲单引擎波动。', '* Dec* is provisional cut-off; GPU Rental offsets Inference volatility.')}</div>

        <div class="v16-proof-grid">
          ${
            pool.fiveSystemProof
              ? `<div class="v16-proof-box">
                  <small>${t('5 台原始 B300 零波动对比证据', '5 ORIGINAL B300 SYSTEMS STABILITY')}</small>
                  <div class="v16-proof-nums">
                    <div><span>Oct</span><b class="num">$${pool.fiveSystemProof.octTotalK}k</b><small>Inf $${pool.fiveSystemProof.octInferenceK}k + Rent $${pool.fiveSystemProof.octRentalK}k</small></div>
                    <div class="v16-vs">→</div>
                    <div><span>Nov</span><b class="num">$${pool.fiveSystemProof.novTotalK}k</b><small>Inf $${pool.fiveSystemProof.novInferenceK}k + Rent $${pool.fiveSystemProof.novRentalK}k</small></div>
                  </div>
                </div>`
              : ''
          }
          <div class="v16-proof-box">
            <small>${t(`分期融资案例（合计 $${trancheTotalM.toFixed(2)}M）`, `FACILITY TRANCHES (TOTAL $${trancheTotalM.toFixed(2)}M)`)}</small>
            <div class="v16-tranche-list">
              ${(pool.loanTranches || [])
                .map(
                  (tr) => `
                <div class="v16-tranche-row">
                  <span>${esc(tr.group)}</span>
                  <span class="num">$${tr.principalM.toFixed(2)}M · ${tr.days}d</span>
                  <b class="num dir-buy">${tr.aprPct.toFixed(2)}% APR</b>
                </div>`
                )
                .join('')}
            </div>
          </div>
        </div>
      </section>

      <!-- Module 3: 3-Column Fleet Matrix + Colocation + Insurance -->
      <section class="v16-infra-grid">
        <div class="v16-infra-card">
          <div class="v16-eyebrow">${t(`设备在线矩阵 (${fg.online}/${fg.total} 在线)`, `FLEET MATRIX (${fg.online}/${fg.total} ONLINE)`)}</div>
          <div class="v16-fleet-grid">
            ${cells
              .map(
                (c) => `<button type="button" data-a="fleet-cell" data-v="${c.idx}" class="v16-cell is-${c.kind} ${st.selectedFleetCell === c.idx ? 'is-sel' : ''}" title="Node #${String(c.idx + 1).padStart(2, '0')} (${c.kind})"></button>`
              )
              .join('')}
          </div>
          <div class="v16-cell-legend">
            <span><i class="lg-solid"></i>${t(`在线 ${fg.online}`, `Online ${fg.online}`)}</span>
            <span><i class="lg-hatch"></i>${t(`维护 ${fg.maintenance}`, `Maint ${fg.maintenance}`)}</span>
            <span><i class="lg-hollow"></i>${t(`待交付 ${fg.pending}`, `Pending ${fg.pending}`)}</span>
          </div>
          <div class="v16-cell-detail">Node #${String(selCell.idx + 1).padStart(2, '0')} · ${esc(cellStatusLabel)}</div>
        </div>

        <div class="v16-infra-card">
          <div class="v16-eyebrow">${t('物理机房与电力托管', 'COLOCATION & POWER')}</div>
          <div class="v16-kv-compact">
            <div><span>${t('机房节点', 'Site')}</span><b>${esc(pool.colocation.site)}</b></div>
            <div><span>${t('电力冗余', 'Power')}</span><b class="num">${esc(pool.colocation.power)}</b></div>
            <div><span>${t('机柜配置', 'Cabinets')}</span><b>${esc(pool.colocation.cabinets)}</b></div>
            <div><span>${t('散热架构', 'Cooling')}</span><b>${esc(pool.colocation.cooling)}</b></div>
          </div>
        </div>

        <div class="v16-infra-card">
          <div class="v16-eyebrow">${t('保险与第一顺位抵押', 'INSURANCE & LIEN')}</div>
          <div class="v16-kv-compact">
            <div><span>${t('财产一切险', 'Property Limit')}</span><b class="num">${fmtCompact(pool.insurance.propertyLimitUsd)}</b></div>
            <div><span>${t('营业中断险', 'Business Income')}</span><b class="num">${fmtCompact(pool.insurance.businessIncomeLimitUsd)}</b></div>
            <div><span>${t('顺位条款', 'Priority')}</span><b>Loss Payee</b></div>
          </div>
          <p class="v16-ins-note">${esc(isZh ? pool.insurance.lenderProtectionZh : pool.insurance.lenderProtectionEn)}</p>
        </div>
      </section>
    </div>`;
}

function renderTwinExecutionDock(st, item, omitZoneD = false) {
  const isZh = st.lang === 'zh';
  const t = (zh, en) => (isZh ? zh : en);
  const twin = getEffectiveTwin(st);
  const isGpu = Boolean(item.gpu);
  const isBuy = st.side === 'buy';
  const isManaged = st.execMode === 'managed';
  const mode = isGpu ? st.computeMode || item.defaultMode || 'profit_share' : st.orderType || 'market';
  const tel = isGpu ? computeGpuAiTelemetry(item, st.residualPct) : computeCashflowAiTelemetry(item, st.stressRatio);

  const pr = isGpu ? null : computePoolPricing(item, st.stressRatio);
  const paused = !isGpu && pr?.riskState === 'AI_RISK_PAUSE';
  const rawAmt = Number(st.amount);
  const soldOut = !isGpu && !isBuy && rawAmt > 0 && rawAmt === (st.positions || []).find((p) => p.key === `cash:${item.id}`)?.units;
  const validAmt = soldOut || (Number.isFinite(rawAmt) && rawAmt >= 1000 && rawAmt % 1000 === 0 && rawAmt <= 10000000);
  const size = validAmt ? rawAmt : 1000;
  const proj = isGpu ? computeGpuLoanProjection(item, size, mode, st.residualPct) : null;

  const posKey = isGpu ? `gpu:${item.id}:${mode}` : `cash:${item.id}`;
  const heldPos = (st.positions || []).find((p) => p.key === posKey);
  const heldUnits = heldPos?.units || 0;

  const payUsd = isGpu
    ? size
    : mode === 'limit'
      ? Math.round((clamp(Number(st.limitBuyPer1000) || pr.buyPer1000, 500, 995) * size) / 1000)
      : Math.round((pr.buyPer1000 * size) / 1000);
  const exitUsd = isGpu ? proj.instantSellUsd : Math.round((pr.sellPer1000 * size) / 1000);

  const riskLabels = {
    conservative: t('稳健', 'Conservative'),
    balanced: t('平衡', 'Balanced'),
    growth: t('进取', 'Growth'),
  };

  // Zone A: Twin Registration State Machine (ZERO "我的分身"!)
  const zoneAHtml = twin
    ? `
      <div class="dock-id-bar">
        <div class="dock-id-left">
          <span class="twin-live-dot"></span>
          <b class="dock-twin-name">${esc(twin.name)}</b>
          <span class="dock-risk-pill">${esc(riskLabels[twin.riskTier] || riskLabels.balanced)}</span>
        </div>
        <div class="dock-id-right">
          <span class="dock-bal num">${money(st.balanceUsd)}</span>
          <button type="button" class="dock-topup-btn" data-a="sim-topup" title="${t('增加 $25,000 模拟余额', 'Add +$25,000 simulated USD')}">+${t('加资', 'Add')}</button>
          <button type="button" class="dock-icon-btn" data-a="toggle-twin-edit" title="${t('修改 Twin 配置', 'Edit Twin')}">${ICON_GEAR}</button>
        </div>
      </div>
      ${
        st.twinEditOpen
          ? `<form class="dock-reg-box" id="v16TwinForm">
              <div class="dock-reg-head"><b>${t('更新 Twin 身份', 'Update Twin')}</b><button type="button" data-a="toggle-twin-edit">✕</button></div>
              <input id="v16TwinName" type="text" maxlength="32" value="${esc(st.twinNameDraft ?? twin.name)}" placeholder="sepera.twin" required />
              <div class="dock-risk-row">
                ${['conservative', 'balanced', 'growth']
                  .map(
                    (rk) => `<button type="button" data-a="twin-risk" data-v="${rk}" class="${(st.twinRiskDraft || twin.riskTier) === rk ? 'active' : ''}">${riskLabels[rk]}</button>`
                  )
                  .join('')}
              </div>
              <button type="submit" class="solid dock-reg-submit">${t('保存 Twin 信息', 'Save Twin')}</button>
            </form>`
          : ''
      }`
    : `
      <div class="dock-id-bar is-unreg">
        <div class="dock-id-left">
          <span class="twin-idle-dot"></span>
          <b class="dock-twin-name">${t('未注册 Twin', 'Twin Not Registered')}</b>
        </div>
        <span class="dock-sim-tag">SIM · USD</span>
      </div>
      <form class="dock-reg-box ${st.twinPromptHighlight ? 'is-highlight' : ''}" id="v16TwinForm">
        <div class="dock-reg-head">
          <b>${t('3 秒注册交易 Twin', 'Register Your Twin')}</b>
          <small>${t('注册后展示 Twin 名称并解锁托管', 'Unlock Twin identity & managed mode')}</small>
        </div>
        <button type="button" class="solid dock-reg-submit" data-a="twin-panel">${t('连接我的 LokaChat 分身', 'Connect my LokaChat Twin')}</button>
        <input id="v16TwinName" type="text" maxlength="32" value="${esc(st.twinNameDraft)}" placeholder="${t('输入 Twin 名称，如 alpha.twin', 'Enter Twin name, e.g. alpha.twin')}" autocomplete="off" required />
        <div class="dock-risk-row">
          ${['conservative', 'balanced', 'growth']
            .map(
              (rk) => `<button type="button" data-a="twin-risk" data-v="${rk}" class="${st.twinRiskDraft === rk ? 'active' : ''}">${riskLabels[rk]}</button>`
            )
            .join('')}
        </div>
        <button type="submit" class="solid dock-reg-submit">${t('注册并激活 Twin', 'Register & Activate Twin')}</button>
      </form>`;

  // Zone B: Exact "托管" next to "确认" + Structured Agent Proposal / Auto-Trade Controls (Zero Chatbox)
  const aiSig = computeAiAssetSignal(item, isZh, st.stressRatio, st.residualPct);
  const targetProp = buildAgentTradeProposal(st, item);
  const zoneBHtml = `
    <div class="dock-mode-tabs" role="tablist">
      <button type="button" data-a="exec-mode" data-v="managed" class="${isManaged ? 'active' : ''}">
        <span>${t('托管', 'Managed')}</span>
        ${!twin ? `<em class="lock-tag">${t('需注册', 'REG')}</em>` : `<em class="live-tag">AUTO</em>`}
      </button>
      <button type="button" data-a="exec-mode" data-v="confirm" class="${!isManaged ? 'active' : ''}">
        <span>${t('确认', 'Confirm')}</span>
      </button>
    </div>
    <div class="dock-ai-card" id="v17DockAiCard">
      <div class="dock-ai-head">
        <span class="v17-ai-tag is-${aiSig.tone}">✦ ${esc(twin ? twin.name : 'Twin Agent')} · AI ${aiSig.score}/100</span>
        <button type="button" class="dock-ai-fill-btn" data-a="ai-fill-size">${t('按仓位计算', 'Position Size')}</button>
      </div>
      <div class="v21-guard-checks num">
        ${
          isGpu
            ? `<span class="dir-buy">✓ Loss Payee</span>
               <span class="dir-buy">✓ ${tel.activeNodes}/${tel.totalNodes} ${t('节点在线', 'Online')}</span>
               <span class="dir-buy">✓ ${t(`抵押率 ${tel.collateralRatioPct}%`, `LTV ${tel.collateralRatioPct}%`)}</span>`
            : `<span class="dir-buy">✓ ${t('首损缓冲 20%', '20% Buffer')}</span>
               <span class="${tel.haltDistancePct <= 10 ? 'dir-sell' : 'dir-buy'}">✓ ${t(`熔断线 -40% (+${tel.haltDistancePct}%)`, `Halt -40% (+${tel.haltDistancePct}%)`)}</span>
               <span class="dir-buy">✓ ${t(`限额 ${fmtCompact(st.managedCapUsd)}`, `Cap ${fmtCompact(st.managedCapUsd)}`)}</span>`
        }
      </div>
      ${
        isManaged && twin
          ? `<div class="dock-agent-run-row">
              <button type="button" class="solid dock-agent-go" data-a="twin-auto-run">⚡ ${t('授权 Twin 提交 1 笔买单', 'Authorize 1 Twin Buy')}</button>
              <button type="button" class="dock-kill-btn" data-a="kill-managed">■ ${t('急停', 'STOP')}</button>
            </div>
            <div class="v18-dock-caps">
              <span>${t('单笔上限', 'Cap')}</span>
              <div class="v18-cap-seg">
                ${[3000, 5000, 10000]
                  .map((cap) => `<button type="button" data-a="agent-cap" data-v="${cap}" class="${st.managedCapUsd === cap ? 'active' : ''}">${fmtCompact(cap)}</button>`)
                  .join('')}
              </div>
            </div>`
          : targetProp && quoteOf(item) !== 'none' && !(paused && !isGpu)
            ? `<button type="button" class="solid dock-agent-go" data-a="approve-dock-proposal">✓ ${t(`批准 Agent Buy ${money(targetProp.faceValue)} (${targetProp.estGainLabel})`, `Approve Agent Buy ${money(targetProp.faceValue)}`)}</button>`
            : ''
      }
    </div>`;

  // Zone C: High-Weight Purchase Ticket (Buy / Sell)
  const tradable = !isGpu && item.engineListed;
  const closed = tradable && item.engine.status !== 'open';
  const noQuote = tradable && quoteOf(item) === 'none';
  const needsQuote = noQuote && !(isBuy && mode === 'limit'); // a limit order names its own price
  const blocked =
    !tradable ||
    closed ||
    needsQuote ||
    st.engineBusy ||
    !validAmt ||
    (isBuy && paused) ||
    (isBuy && payUsd > st.balanceUsd) ||
    (!isBuy && size > heldUnits);

  const actorName = twin ? twin.name : 'Agent';
  const ctaLabel = !tradable
    ? t('该标的还没接入交易引擎', 'Not on the trading engine yet')
    : closed
    ? t('这家公司已停止交易', 'Trading has stopped for this company')
    : needsQuote
    ? t('引擎暂无报价', 'No engine quote yet')
    : st.engineBusy
    ? t('正在提交…', 'Submitting…')
    : !validAmt
    ? t('请输入 $1,000 整数倍', 'Use $1,000 increments')
    : isBuy && paused
      ? t('标的已触发 -40% 自动停盘', 'Market Halted (-40%)')
      : isBuy && payUsd > st.balanceUsd
        ? t('模拟余额不足（点击顶部 +加资）', 'Insufficient balance (+Add)')
        : !isBuy && size > heldUnits
          ? t('当前标的持仓不足', 'Insufficient position')
          : st.review
            ? `${t('确认授权', 'Confirm')} ${actorName} ${isBuy ? 'Buy' : 'Sell'} ${money(isBuy ? payUsd : exitUsd)} →`
            : mode === 'limit' && !isGpu && isBuy
              ? `${t('授权限价买入', 'Authorize Limit Buy')} · ${money(payUsd)}`
              : `${t('授权', 'Authorize')} ${actorName} ${isBuy ? 'Buy' : 'Sell'} · ${money(isBuy ? payUsd : exitUsd)}`;

  const maxBuyUnits = isGpu
    ? Math.floor(st.balanceUsd / 1000) * 1000
    : pr && pr.buyPer1000 > 0
      ? Math.floor(st.balanceUsd / pr.buyPer1000) * 1000
      : 0;
  const poolDepthBase = isGpu ? Math.max(50000, Math.round(item.facilityUsd * (item.filledPct / 100))) : Math.max(50000, pr?.U || 100000);
  const rawSlipPct = Number(clamp((size / poolDepthBase) * 2.4 + 0.14, 0.14, 3.8).toFixed(2));
  const useA2a = st.useA2aRoute !== false;
  const estSlipPct = useA2a ? Number(clamp(rawSlipPct * 0.42, 0.04, 1.4).toFixed(2)) : rawSlipPct;
  const rfqSplitPct = st.execAlgo === 'dark_rfq' ? 75 : st.execAlgo === 'iceberg' ? 50 : 35;
  const bookSplitPct = 100 - rfqSplitPct;
  const a2aSavedUsd = useA2a ? Math.max(6, Math.round((size * (rawSlipPct - estSlipPct)) / 100)) : 0;
  const pctBase = isBuy ? maxBuyUnits : heldUnits;

  const zoneCHtml = `
    <div class="dock-ticket">
      <div class="dock-target-head">
        <div class="dock-target-id">
          ${renderMark(item)}
          <div>
            <b>${esc(isGpu ? (isZh ? item.nameZh : item.nameEn) : item.name)}</b>
            <small>${esc(isGpu ? (mode === 'profit_share' ? t('利润分成 70%', 'Profit-Share 70%') : t(`固定月租 ${item.tenorMonths}期`, `Fixed Lease ${item.tenorMonths}m`)) : item.sub)}</small>
          </div>
        </div>
        <div class="dock-target-px">
          <b class="num">${isGpu ? `${proj.estAprPct}%` : noQuote ? t('暂无报价', 'No quote') : px(isBuy ? pr.buyPer1000 : pr.sellPer1000)}</b>
          <small>${isGpu ? 'EST. APR' : !tradable ? t('估算价，不可交易', 'ESTIMATE') : isBuy ? 'BUY/$1K' : 'SELL/$1K'}</small>
        </div>
      </div>

      <div class="dock-section-lbl">${t('购买信息', 'ORDER TICKET')}</div>

      <div class="dock-bs-seg">
        <button type="button" data-a="side" data-v="buy" class="${isBuy ? 'is-buy-active' : ''}">Buy</button>
        <button type="button" data-a="side" data-v="sell" class="${!isBuy ? 'is-sell-active' : ''}">Sell</button>
      </div>

      ${
        isGpu
          ? `<div class="dock-sub-seg">
              <button type="button" data-a="cmode" data-v="profit_share" class="${mode === 'profit_share' ? 'active' : ''}">${t('利润分成 70%', 'Profit-Share 70%')}</button>
              <button type="button" data-a="cmode" data-v="lease" class="${mode === 'lease' ? 'active' : ''}">${t(`固定月租 ${item.tenorMonths}期`, `Fixed Lease ${item.tenorMonths}m`)}</button>
            </div>`
          : isBuy
            ? `<div class="dock-sub-seg">
                <button type="button" data-a="otype" data-v="market" class="${mode === 'market' ? 'active' : ''}">${t('市价 · 每日撮合', 'Market · Daily Auction')}</button>
                <button type="button" data-a="otype" data-v="limit" class="${mode === 'limit' ? 'active' : ''}">${t('限价委托', 'Limit Order')}</button>
              </div>`
            : ''
      }

      ${
        !isGpu && mode === 'limit' && isBuy
          ? `<div class="dock-limit-row">
              <span>${t('最高买价 (Buy / $1K ≤)', 'Highest price (Buy / $1K ≤)')}</span>
              <input id="v16LimitInput" type="number" min="500" max="995" step="5" value="${esc(st.limitDraft ?? String(st.limitBuyPer1000))}" />
            </div>`
          : ''
      }

      <div class="dock-amt-well">
        <div class="dock-amt-head">
          <span>${isGpu ? t('认购本金 (USD)', 'PRINCIPAL (USD)') : t('委托面值 (USD)', 'FACE VALUE (USD)')}</span>
          <span class="num">${t('已持', 'Held')}: ${money(heldUnits)}</span>
        </div>
        <div class="dock-amt-input-row">
          <span class="dock-cur">$</span>
          <input id="v16AmountInput" type="number" min="1000" step="1000" value="${esc(st.amountDraft ?? String(st.amount))}" />
        </div>
      </div>

      <div class="dock-quick-grid">
        ${[1000, 5000, 10000, 25000]
          .map((v) => `<button type="button" data-a="size" data-v="${v}" class="${Number(st.amount) === v ? 'active' : ''}">${fmtCompact(v)}</button>`)
          .join('')}
      </div>

      <div class="dock-pct-row" role="group" aria-label="${t('按可用余额比例填入', 'Fill by available balance percentage')}">
        ${[25, 50, 75, 100]
          .map((pVal) => {
            const targetVal = Math.max(1000, Math.floor((pctBase * pVal) / 100 / 1000) * 1000);
            const isAct = pctBase >= 1000 && Number(st.amount) === targetVal;
            return `<button type="button" data-a="size-pct" data-v="${pVal}" class="${isAct ? 'active' : ''}">${pVal}%</button>`;
          })
          .join('')}
      </div>

      ${!isGpu ? '' : `
      <div class="v21-algo-row" role="group" aria-label="${t('执行算法', 'Execution Algorithm')}">
        <button type="button" data-a="exec-algo" data-v="optimal" class="${(st.execAlgo || 'optimal') === 'optimal' ? 'active' : ''}">${t('市价优先', 'Best Ask')}</button>
        <button type="button" data-a="exec-algo" data-v="iceberg" class="${st.execAlgo === 'iceberg' ? 'active' : ''}">${t('冰山拆单', 'Iceberg')}</button>
        <button type="button" data-a="exec-algo" data-v="dark_rfq" class="${st.execAlgo === 'dark_rfq' ? 'active' : ''}">${t('RFQ 询价', 'RFQ')}</button>
      </div>

      <div class="v21-route-box">
        <div class="v21-route-head">
          <span>${t(`智能路由 SOR (${bookSplitPct}% Order Book + ${rfqSplitPct}% RFQ)`, `SOR (${bookSplitPct}% Book + ${rfqSplitPct}% RFQ)`)}</span>
          <b class="num dir-buy">${useA2a ? `${t('省', 'Save')} ${money(a2aSavedUsd)} (-${tel.rfqDiscountBps}bps)` : t('已关', 'OFF')}</b>
        </div>
        <div class="v21-route-bar"><i class="rb-book" style="width:${bookSplitPct}%"></i><i class="rb-rfq" style="width:${rfqSplitPct}%"></i></div>
      </div>`}

      <div class="dock-receipt" id="v16DockReceipt">
        <div class="kv">
          <span>${isBuy ? t('最大可买 / 可用', 'Max Buy / Avail') : t('最大可卖持仓', 'Max Sellable')}</span>
          <strong class="num">${isBuy ? `${needsQuote ? '—' : money(maxBuyUnits)} · ${money(st.balanceUsd)}` : money(heldUnits)}</strong>
        </div>
        <div class="kv">
          <span>${isGpu ? t('预估滑点 / 路由', 'Est. Slippage / Route') : t('成交方式', 'Execution')}</span>
          <strong class="num">${!isGpu ? (mode === 'limit' && isBuy ? t('每日撮合 · 不超过限价', 'Daily auction · up to your limit') : t('每日撮合 · 最多偏离报价 2%', 'Daily auction · within 2% of quote')) : useA2a ? `<em class="v21-muted-strike">${rawSlipPct}%</em> → <b class="dir-buy">${estSlipPct}%</b> · SOR` : `${estSlipPct}% · Book`}</strong>
        </div>
        ${
          !isGpu && !isBuy
            ? `<div class="kv">
                <span>${t('当前 Sell / $1K 报价', 'Current Sell / $1K')}</span>
                <strong class="num">${noQuote ? t('暂无报价', 'No quote') : px(pr.sellPer1000)}</strong>
              </div>
              <div class="kv">
                <span>${t('二级退出价差折让', 'Secondary Spread')}</span>
                <strong class="num">${noQuote ? '—' : `${item.spreadPct}%`}</strong>
              </div>
              <div class="kv">
                <span>${t('卖给底池的部分', 'Part sold to the pool')}</span>
                <strong>${t('暂扣 15%，约 45 天后到账', '15% held for about 45 days')}</strong>
              </div>${st.heldBackUsd ? `
              <div class="kv">
                <span>${t('这家公司目前暂扣', 'Held now for this company')}</span>
                <strong class="num">${money(st.heldBackUsd, 2)}</strong>
              </div>` : ''}`
            : `<div class="kv">
                <span>${isGpu ? (mode === 'profit_share' ? t('预计每季分红 (70%)', 'Est. Quarterly Dist') : t('预计每月租金', 'Monthly Lease')) : t('到期净收益', 'Projected Net Gain')}</span>
                <strong class="num dir-buy">${validAmt && !needsQuote ? (isGpu ? money(mode === 'profit_share' ? proj.quarterlyPayoutUsd : proj.monthlyPayoutUsd) : `+${money(Math.max(0, size - payUsd))}`) : '—'}</strong>
              </div>
              <div class="kv">
                <span>${isGpu ? (mode === 'profit_share' ? t(`期末残值回收 (${st.residualPct}%)`, `Exit Payout (${st.residualPct}%)`) : t(`${item.tenorMonths} 期总回款`, `${item.tenorMonths}m Total`)) : t('20% 首损零亏保护', '20% First-Loss Buffer')}</span>
                <strong class="num">${validAmt ? (isGpu ? money(mode === 'profit_share' ? proj.exitSettlementUsd : proj.totalCashbackUsd) : t('已启用', 'Active')) : '—'}</strong>
              </div>`
        }
        <div class="kv is-total">
          <span>${isBuy ? t('需支付 (USD)', 'Pay Total (USD)') : t('预计卖出回收 (USD)', 'Est. Exit Proceeds')}</span>
          <strong class="num">${validAmt && !needsQuote ? money(isBuy ? payUsd : exitUsd) : '—'}</strong>
        </div>
      </div>

      <button type="button" id="v16DockCta" class="solid dock-cta ${st.review ? (isBuy ? 'is-review-buy' : 'is-review-sell') : ''}" data-a="submit-order" ${blocked ? 'disabled' : ''}>
        ${ctaLabel}
      </button>
      ${st.notice ? `<div class="dock-notice is-${st.noticeTone}" role="status">${esc(st.notice)}</div>` : ''}
    </div>`;

  // Zone D: Permanent Segmented Ledger (持仓 | 委托 | 成交)
  const posList = st.positions || [];
  const ordList = st.openOrders || [];
  const fillList = st.fills || [];

  let ledgerBody = '';
  if (st.ledgerTab === 'orders') {
    ledgerBody = ordList.length
      ? ordList
          .map(
            (o) => `
          <div class="dock-ledger-row">
            <div>
              <b>${esc(o.assetName)}</b>
              <small class="num">${esc(o.ruleLabel || `Buy ≤ $${o.triggerPer1000}`)} · ${money(o.faceValue)}</small>
            </div>
            <button type="button" class="dock-row-btn" data-a="cancel-order" data-v="${esc(o.id)}">${t('撤单', 'Cancel')}</button>
          </div>`
          )
          .join('')
      : `<div class="dock-ledger-empty">${t('暂无委托', 'No open orders')}</div>`;
  } else if (st.ledgerTab === 'fills') {
    ledgerBody = fillList.length
      ? fillList
          .slice(0, 6)
          .map(
            (f) => `
          <div class="dock-ledger-row">
            <div>
              <b><span class="v16-side-tag ${f.side === 'buy' ? 'is-buy' : 'is-sell'}">${f.side === 'buy' ? 'Buy' : 'Sell'}</span> ${esc(f.assetName)}</b>
              <small class="num">${esc(f.ts)} · ${esc(f.priceLabel)}${f.partial ? t(' · 部分成交', ' · partial') : ''} · ${esc(f.actor)}</small>
            </div>
            <strong class="num">${money(f.notionalUsd, 2)}${f.heldUsd ? `<br><small>${heldText(f, t)}</small>` : ''}</strong>
          </div>`
          )
          .join('')
      : `<div class="dock-ledger-empty">${t('暂无模拟成交记录', 'No simulated fills yet')}</div>`;
  } else {
    ledgerBody = posList.length
      ? posList
          .map(
            (p) => `
          <div class="dock-ledger-row">
            <a href="${esc(p.href)}" class="dock-pos-link">
              <b>${esc(p.name)}</b>
              <small>${esc(p.tag)} · <span class="num">${money(p.units)}</span></small>
            </a>
            <button type="button" class="dock-row-btn is-sell" data-a="quick-sell" data-v="${esc(p.key)}">Sell</button>
          </div>`
          )
          .join('')
      : `<div class="dock-ledger-empty">${t('暂无持仓 · 完成首笔 Buy 后在此管理与一键 Sell', 'No positions yet')}</div>`;
  }

  const zoneDHtml = `
    <div class="dock-ledger">
      <div class="dock-ledger-tabs">
        <button type="button" data-a="ledger-tab" data-v="positions" class="${st.ledgerTab === 'positions' ? 'active' : ''}">${t('持仓', 'Positions')} <em>${posList.length}</em></button>
        <button type="button" data-a="ledger-tab" data-v="orders" class="${st.ledgerTab === 'orders' ? 'active' : ''}">${t('委托', 'Orders')} <em>${ordList.length}</em></button>
        <button type="button" data-a="ledger-tab" data-v="fills" class="${st.ledgerTab === 'fills' ? 'active' : ''}">${t('成交', 'Fills')} <em>${fillList.length}</em></button>
      </div>
      <div class="dock-ledger-body">${ledgerBody}</div>
    </div>`;

  return `
    <aside class="v16-dock" aria-label="Twin Execution Dock">
      ${zoneAHtml}
      ${zoneBHtml}
      ${zoneCHtml}
      ${omitZoneD ? '' : zoneDHtml}
    </aside>`;
}

function renderMcpLandingPage(st) {
  const isZh = st.lang === 'zh';
  const t = (zh, en) => (isZh ? zh : en);
  const snippet = buildV16McpSnippet(st);
  const hosts = [
    ['lokachat', isZh ? 'LokaChat 分身' : 'LokaChat Twin'],
    ['codex', 'Codex'],
    ['claude', 'Claude'],
    ['telegram', 'Telegram'],
    ['dev', isZh ? '外部开发者 SDK' : 'Developer SDK'],
  ];

  return `
    <a class="v16-back" href="#cash" data-nav="cash">${ICON_BACK}<span>${t('返回交易市场', 'Back to Markets')}</span></a>

    <div class="v16-page-head">
      <div>
        <div class="v16-eyebrow">LOKA &nbsp;/&nbsp; MODEL CONTEXT PROTOCOL PLUGIN</div>
        <h1>${t('Loka MCP 插件中心', 'Loka MCP Plugin Hub')}</h1>
        <p class="v16-mcp-lead">
          ${t(
            'MCP 是把 Loka 的「现金流交易 + 数据中心 / 算力借贷」报价、压力测试与 Buy / Sell 能力封装成的独立标准插件——直接安装进 LokaChat 分身、Codex、Claude、Telegram 或外部开发者 Agent 中调用。',
            'Loka MCP packages Cashflow Trading and Data Center / GPU Compute Debt quoting, stress-testing, and Buy/Sell execution into a standalone plugin for LokaChat Twins, Codex, Claude, Telegram, and custom developer agents.'
          )}
        </p>
      </div>
      <span class="v16-sim-pill">MCP v1 · @loka/mcp-server</span>
    </div>

    <div class="v16-mcp-grid">
      <section class="v16-section-card">
        <div class="v16-eyebrow">STEP 01 · ${t('选择宿主一键搭建', 'CHOOSE HOST & INSTALL')}</div>
        <h2>${t('复制配置即刻挂载', 'Copy Config to Mount')}</h2>
        <div class="v16-host-tabs">
          ${hosts
            .map(([id, lbl]) => `<button type="button" data-a="mcp-host" data-v="${id}" class="${st.mcpHost === id ? 'active' : ''}">${lbl}</button>`)
            .join('')}
        </div>
        <pre class="v16-code-block"><code>${esc(snippet)}</code></pre>
        <div class="v16-code-actions">
          <button type="button" class="solid" data-a="mcp-copy">${st.mcpCopied ? t('✓ 已复制配置', '✓ Copied') : t('复制安装配置', 'Copy Config')}</button>
          <span class="v16-micro-note">${t('无私钥托管 · 最小权限 Scoped Key', 'Non-custodial · Scoped Policy Key')}</span>
        </div>
      </section>

      <section class="v16-section-card">
        <div class="v16-eyebrow">STEP 02 · ${t('策略护栏配置', 'POLICY GUARDRAILS')}</div>
        <h2>${t('实时同步至插件配置', 'Live Policy Sync')}</h2>
        <div class="v16-policy-form">
          <div class="v16-policy-row">
            <span>${t('单笔交易硬上限 (USD)', 'Max Single Order (USD)')}</span>
            <div class="v16-quick-inline">
              ${[5000, 10000, 25000, 50000]
                .map((v) => `<button type="button" data-a="mcp-cap" data-v="${v}" class="${st.mcpMaxTxUsd === v ? 'active' : ''}">${fmtCompact(v)}</button>`)
                .join('')}
            </div>
          </div>
          <label class="v16-check-row">
            <input type="checkbox" data-a="mcp-toggle-cf" ${st.mcpAllowCashflow ? 'checked' : ''} />
            <span>${t('允许访问「现金流交易」池（Buy / Sell 与 P = qᵗ 报价）', 'Allow Cashflow Trading pools (Buy / Sell & P = q^t quotes)')}</span>
          </label>
          <label class="v16-check-row">
            <input type="checkbox" data-a="mcp-toggle-gpu" ${st.mcpAllowCompute ? 'checked' : ''} />
            <span>${t('允许访问「数据中心 / 算力借贷」池（利润分成与 36 期租赁）', 'Allow Data Center / GPU Compute Debt pools')}</span>
          </label>
          <label class="v16-check-row">
            <input type="checkbox" data-a="mcp-toggle-cb" ${st.mcpAutoCircuit ? 'checked' : ''} />
            <span>${t('标的触发 -40% 熔断线时自动撤单并暂停新增 Buy', 'Auto-cancel & pause Buy when -40% circuit breaker triggers')}</span>
          </label>
        </div>

        <div class="v16-mcp-sandbox-head">
          <div>
            <div class="v16-eyebrow">STEP 03 · ${t('1 键沙盒试跑', '1-CLICK SANDBOX TEST')}</div>
            <small>${t('零真实资金 · 验证 MCP 工具链报价与风控护栏', 'Zero real funds · Verify quote & guardrails trace')}</small>
          </div>
          <button type="button" class="solid" data-a="mcp-test">▶ ${t('运行沙盒试跑', 'Run Sandbox Test')}</button>
        </div>
        <pre class="v16-code-block is-terminal"><code>${esc(
          st.mcpSandboxOutput ||
            (isZh
              ? '// 点击「运行沙盒试跑」验证 list_markets → quote_pricing → simulate_compute_structure → policy_check 完整链路'
              : '// Click "Run Sandbox Test" to verify list_markets -> quote_pricing -> simulate_compute_structure -> policy_check')
        )}</code></pre>
      </section>
    </div>

    <section class="v16-section-card" style="margin-top:20px;">
      <div class="v16-eyebrow">STANDARD MCP TOOLS</div>
      <h2>${t('标准工具接口清单', 'Exposed MCP Tool Contracts')}</h2>
      <div class="v16-tools-table">
        <div class="v16-wf-tr is-head">
          <span>Tool</span>
          <span>${t('权限级别', 'Scope')}</span>
          <span>${t('核心能力', 'Capability')}</span>
          <span>${t('适用市场', 'Markets')}</span>
        </div>
        <div class="v16-wf-tr"><b class="num">list_markets</b><span>read_only</span><span>${t('拉取排行榜、核验月收、算力规模与募集进度', 'Fetch leaderboards, MRR, GPU fleet & fill status')}</span><span>Cashflow · GPU</span></div>
        <div class="v16-wf-tr"><b class="num">quote_pricing</b><span>read_only</span><span>${t('按 P = qᵗ 实时计算 Buy/$1K、Sell/$1K 与 20% 首损', 'Compute P = q^t Buy/$1K, Sell/$1K & 20% buffer')}</span><span>Cashflow</span></div>
        <div class="v16-wf-tr"><b class="num">simulate_compute_structure</b><span>read_only</span><span>${t('测算 70% 利润分成 + 30%/70% 残值退出或 36 期月租', 'Project 70% profit-share + residual exit or 36m lease')}</span><span>GPU Debt</span></div>
        <div class="v16-wf-tr"><b class="num">place_order</b><span>trade_enabled</span><span>${t('在单笔限额与 -40% 熔断护栏内执行 Buy / Sell', 'Execute Buy / Sell inside policy caps & halt guards')}</span><span>Cashflow · GPU</span></div>
      </div>
    </section>`;
}

export function renderV16App(st) {
  const isZh = st.lang === 'zh';
  const t = (zh, en) => (isZh ? zh : en);

  let mainHtml = '';
  if (st.tab === 'mcp') {
    mainHtml = renderMcpLandingPage(st);
  } else if (st.selectedId) {
    const resolved = resolveActiveAsset(st);
    if (resolved) {
      mainHtml = renderTradingTerminalPage(st, resolved);
    } else {
      mainHtml = st.tab === 'gpu' ? renderComputeLeaderboardPage(st) : renderCashflowLeaderboardPage(st);
    }
  } else if (st.tab === 'gpu') {
    mainHtml = renderComputeLeaderboardPage(st);
  } else {
    mainHtml = renderCashflowLeaderboardPage(st);
  }

  return `
    ${renderTopbar(st)}
    <main class="frame v16-main">${mainHtml}</main>
    <footer class="v16-footer">
      <div class="frame v16-footer-inner">
        <span>LOKA · ${t('现金流交易与数据中心 / 算力借贷交易所 · 当前为交互模拟环境', 'Cashflow & Data Center GPU Debt Exchange · Interactive Simulation')}</span>
        <span>${t('纯黑白双主题 · Buy / Sell 实时测算 · MCP 插件开放接入', 'Monochrome Dual-Theme · Instant Buy / Sell · Open MCP Plugin')}</span>
      </div>
    </footer>`;
}

// =========================================================================
// Browser Runtime Controller (Guarded so Node Unit Tests import cleanly)
// =========================================================================
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const root = document.querySelector('#match-root');
  if (root) {
    const savedTheme = localStorage.getItem('market.theme') === 'dark' ? 'dark' : 'light';
    const savedLang = localStorage.getItem('market.lang') === 'en' ? 'en' : 'zh';

    const state = createInitialV16State({
      theme: savedTheme,
      lang: savedLang,
      balanceUsd: 0,
    });

    const engine = createEngineClient(state);
    let sessionSeq = 0;
    let agentTimer = null;
    const twinPanel = createTwinPanel({ state, engine, reload: () => reloadEngine() });

    function pushAgentLog(stage, textZh, textEn) {
      state.agentLog.unshift({ ts: nowClock(), stage, textZh, textEn });
      if (state.agentLog.length > 24) state.agentLog.length = 24;
    }

    function stopAgentLoop() {
      if (agentTimer) {
        clearInterval(agentTimer);
        agentTimer = null;
      }
      state.agentRunning = false;
    }

    function say(text, tone = 'info') {
      state.notice = text;
      state.noticeTone = tone;
    }

    /** True when an order may be sent: signed in, Twin registered, company on the engine. */
    function readyToTrade(listed) {
      const isZh = state.lang === 'zh';
      if (state.engineBusy) return false;
      if (!listed) {
        say(isZh ? '该标的还没接入交易引擎' : 'This asset is not on the trading engine yet', 'warn');
        draw();
        return false;
      }
      if (!state.account?.user_id) {
        say(isZh ? '请先登录再交易' : 'Sign in to trade', 'warn');
        draw();
        window.LokaAccount?.open();
        return false;
      }
      if (!getEffectiveTwin(state)) {
        state.twinPromptHighlight = true;
        say(isZh ? '请先注册 Twin 再交易' : 'Register your Twin first', 'warn');
        draw(state.selectedId ? 'v16TwinName' : 'v17HomeTwinName');
        return false;
      }
      return true;
    }

    /** Runs one server action, then reloads the account so the page shows what the engine recorded. */
    async function withEngine(action, done) {
      if (state.engineBusy) return false;
      const isZh = state.lang === 'zh';
      state.engineBusy = true;
      draw();
      let ok = false;
      try {
        await action();
        ok = true;
      } catch (err) {
        say(engineMessage(err, isZh), 'warn');
      }
      try {
        await engine.refresh();
      } catch (err) {
        if (ok) say(isZh ? '已提交，但列表没有刷新成功，请刷新页面' : 'Submitted, but the lists did not refresh. Reload the page.', 'warn');
      }
      state.engineBusy = false;
      state.review = false;
      if (ok) done?.();
      draw();
      return ok;
    }

    function submitOrder({ assetId, assetName, side, face, limitPer1000 = null }) {
      const isZh = state.lang === 'zh';
      return withEngine(
        () => engine.placeOrder({ assetId, side, face, limitPer1000 }),
        () => {
          state.ledgerTab = 'orders';
          state.bottomTab = 'orders';
          say(
            isZh
              ? `✓ 已提交 ${side === 'buy' ? 'Buy' : 'Sell'} ${assetName} ${money(face)}，等待每日撮合，现在还没有成交`
              : `✓ ${side === 'buy' ? 'Buy' : 'Sell'} ${assetName} ${money(face)} submitted. It waits for the daily auction and is not filled yet.`,
            'ok'
          );
        }
      );
    }

    async function executeProposal(prop) {
      const asset = prop && buildCashflowRows(state.projects).find((p) => p.id === prop.assetId);
      if (!readyToTrade(prop?.tab === 'cash' && asset?.engineListed && quoteOf(asset) === 'engine')) return;
      if (await submitOrder({ assetId: prop.assetId, assetName: prop.assetName, side: 'buy', face: prop.faceValue })) {
        state.pendingProposal = null;
        draw();
      }
    }

    function runAgentTick(forceManualStep = false) {
      const twin = getEffectiveTwin(state);
      if (!twin) {
        stopAgentLoop();
        state.twinPromptHighlight = true;
        state.notice = state.lang === 'zh' ? '请先输入名称激活你的交易 Twin' : 'Activate your Twin first';
        state.noticeTone = 'warn';
        draw(state.selectedId ? 'v16TwinName' : 'v17HomeTwinName');
        return;
      }
      if (!forceManualStep && state.agentSessionFills >= 5) {
        stopAgentLoop();
        pushAgentLog('GUARD', `${twin.name} 已达单轮自动交易安全上限 (5 笔)，自动停泊等待复核`, `${twin.name} hit 5-trade safety cap and paused`);
        state.notice = state.lang === 'zh' ? `■ ${twin.name} 已完成本轮 5 笔自动交易并安全停泊` : `■ ${twin.name} completed 5 auto-trades safely`;
        state.noticeTone = 'info';
        draw();
        return;
      }
      const prop = buildAgentTradeProposal(state);
      if (!prop) return;
      state.agentCycleCount += 1;
      pushAgentLog(
        'A2A',
        `${twin.name} ↔ ${prop.counterparty} · 询价 ${prop.priceLabel}，${prop.reason}`,
        `${twin.name} ↔ ${prop.counterparty} · Quote ${prop.priceLabel}, ${prop.reason}`
      );
      {
        // Every order needs the user's own approval; the Twin never spends on its own.
        state.pendingProposal = prop;
        state.notice = state.lang === 'zh'
          ? `✦ ${twin.name} 发现机会：Buy ${prop.assetName}（${prop.estGainLabel}），请点击右侧「批准由 Agent 成交」`
          : `✦ ${twin.name} proposed Buy ${prop.assetName} — click Approve`;
        state.noticeTone = 'info';
        draw();
      }
    }

    function startAgentLoop() {
      const twin = getEffectiveTwin(state);
      if (!twin) {
        state.twinPromptHighlight = true;
        state.notice = state.lang === 'zh' ? '启动 Agent 自动交易前，请先 3 秒命名激活 Twin' : 'Activate your Twin first';
        state.noticeTone = 'warn';
        draw(state.selectedId ? 'v16TwinName' : 'v17HomeTwinName');
        return;
      }
      say(state.lang === 'zh' ? '自动连续交易还没接入引擎，每笔委托都需要你确认' : 'Continuous auto-trading is not connected. Each order needs your approval.', 'warn');
      draw();
    }

    function parseHash() {
      const raw = (location.hash || '').replace(/^#/, '');
      const [sec, id] = raw.split('/');
      const tab = sec === 'gpu' || sec === 'mcp' ? sec : 'cash';
      let selectedId = '';
      if (id) {
        try {
          selectedId = decodeURIComponent(id);
        } catch {
          selectedId = id;
        }
      }
      return { tab, selectedId };
    }

    function currentAsset() {
      return resolveActiveAsset(state);
    }

    function applyDocAttrs() {
      document.documentElement.dataset.theme = state.theme;
      document.documentElement.lang = state.lang === 'en' ? 'en' : 'zh-CN';
    }

    function draw(preserveInputId = null) {
      engine.syncBalance();
      applyDocAttrs();
      const activeId = preserveInputId || document.activeElement?.id;
      const selStart = document.activeElement?.selectionStart ?? null;
      root.innerHTML = renderV16App(state);
      twinPanel.update();
      if (activeId && ['v16TwinName', 'v16ManagedCmd'].includes(activeId)) {
        const el = document.getElementById(activeId);
        if (el) {
          el.focus();
          if (selStart !== null && el.type === 'text') {
            try {
              el.setSelectionRange(selStart, selStart);
            } catch {}
          }
        }
      }
    }

    function patchSelectors(selectors) {
      const tmp = document.createElement('div');
      tmp.innerHTML = renderV16App(state);
      for (const sel of selectors) {
        const next = tmp.querySelector(sel);
        const prev = root.querySelector(sel);
        if (next && prev) prev.replaceWith(next);
      }
    }

    function syncFromHash(resetView = true) {
      const prevTab = state.tab;
      const { tab, selectedId } = parseHash();
      state.tab = tab;
      state.selectedId = selectedId;
      if (prevTab !== tab) {
        state.query = '';
        state.sort = 'value';
        state.desc = true;
        state.twinEditOpen = false;
        state.selectedFleetCell = 0;
      }
      if (resetView) {
        state.review = false;
        state.notice = '';
        state.stressRatio = 1.0;
        state.cashTab = 'curve';
        state.chartMode = 'kline';
        state.tf = '1H';
        state.bottomTab = 'flow';
        state.side = 'buy';
        state.orderType = 'market';
        if (tab === 'gpu' && selectedId) {
          const pool = buildComputeRows().find((p) => p.id === selectedId);
          if (pool) state.computeMode = pool.defaultMode || 'profit_share';
          state.residualPct = 50;
          state.amount = 10000;
          state.amountDraft = '10000';
        } else if (tab === 'cash' && selectedId) {
          const asset = buildCashflowRows(state.projects).find((p) => p.id === selectedId);
          if (asset) {
            state.limitBuyPer1000 = Math.max(550, Math.round(asset.buyPer1000) - 20);
            state.limitDraft = String(state.limitBuyPer1000);
          }
          state.amount = 5000;
          state.amountDraft = '5000';
        }
        // Apply pending cross-page intent (e.g. quick-sell from Position Ledger)
        if (state.pendingIntent) {
          const pi = state.pendingIntent;
          state.pendingIntent = null;
          if (pi.side) state.side = pi.side;
          if (pi.mode && tab === 'gpu') state.computeMode = pi.mode;
          if (Number.isFinite(pi.amount) && pi.amount >= 1000) {
            state.amount = pi.amount;
            state.amountDraft = String(pi.amount);
          }
        }
      }
      draw();
      window.scrollTo(0, 0);
    }

    function executeOrder() {
      const isZh = state.lang === 'zh';
      const item = currentAsset();
      if (!item) return;
      const isGpu = Boolean(item.gpu);
      if (!readyToTrade(!isGpu && item.engineListed)) return;
      if (quoteOf(item) === 'none' && !(state.side === 'buy' && state.orderType === 'limit')) {
        say(isZh ? '引擎暂无报价，可以改用限价买入' : 'The engine has no quote yet. You can place a limit buy.', 'warn');
        draw();
        return;
      }
      if (state.stressRatio !== 1) {
        state.stressRatio = 1;
        state.review = false;
        say(isZh ? '压力测试已关闭，已恢复引擎报价，请核对后再提交' : 'Stress test turned off. Check the engine price, then submit again.', 'info');
        draw();
        return;
      }
      const isBuy = state.side === 'buy';
      const mode = isBuy ? state.orderType || 'market' : 'market';
      const rawAmt = Number(state.amount);
      const sellAll = !isBuy && rawAmt > 0 && rawAmt === state.positions.find((p) => p.key === `cash:${item.id}`)?.units;
      if (!sellAll && (!Number.isFinite(rawAmt) || rawAmt < 1000 || rawAmt % 1000 !== 0 || rawAmt > 10000000)) {
        state.notice = isZh ? '请输入 $1,000 整数倍的有效金额' : 'Enter a valid multiple of $1,000';
        state.noticeTone = 'warn';
        draw();
        return;
      }
      const size = rawAmt;
      const pr = isGpu ? null : computePoolPricing(item, state.stressRatio);
      if (!isGpu && isBuy && pr.riskState === 'AI_RISK_PAUSE') {
        state.notice = isZh ? '标的已触发 -40% 自动停盘，冻结新增 Buy' : 'Buy frozen during -40% AI circuit breaker';
        state.noticeTone = 'warn';
        draw();
        return;
      }

      let limitPer1000 = null;
      if (mode === 'limit') {
        const rawTrig = Number(state.limitBuyPer1000);
        if (!Number.isFinite(rawTrig) || rawTrig < 500 || rawTrig > 995) {
          state.notice = isZh ? '限价需在 $500–$995 之间' : 'The limit must be between $500 and $995';
          state.noticeTone = 'warn';
          draw();
          return;
        }
        limitPer1000 = Math.round(rawTrig);
      }

      if (!state.review) {
        state.review = true;
        state.notice = isZh ? '再次点击按钮，授权 Twin 提交这一笔模拟委托（不发生真实资金划转）' : 'Click again to let your Twin submit this one simulated order';
        state.noticeTone = 'info';
        draw();
        return;
      }

      submitOrder({ assetId: item.id, assetName: item.name, side: state.side, face: size, limitPer1000 });
    }

    root.addEventListener('click', (e) => {
      const btn = e.target.closest('button, a');
      if (!btn) return;

      if (btn.dataset.sort) {
        const key = btn.dataset.sort;
        state.desc = state.sort === key ? !state.desc : true;
        state.sort = key;
        draw();
        return;
      }

      const a = btn.dataset.a;
      if (!a) return;
      const v = btn.dataset.v;

      if (a === 'theme-light') {
        state.theme = 'light';
        localStorage.setItem('market.theme', 'light');
        draw();
        return;
      }
      if (a === 'theme-dark') {
        state.theme = 'dark';
        localStorage.setItem('market.theme', 'dark');
        draw();
        return;
      }
      if (a === 'lang') {
        state.lang = state.lang === 'zh' ? 'en' : 'zh';
        engine.relabel();
        localStorage.setItem('market.lang', state.lang);
        draw();
        return;
      }
      if (a === 'account') {
        window.LokaAccount?.open();
        return;
      }
      if (a === 'risk-filter') {
        state.riskFilter = v || 'all';
        draw();
        return;
      }
      if (a === 'gpu-filter') {
        state.gpuFilter = v || 'all';
        draw();
        return;
      }
      if (a === 'cash-tab') {
        state.cashTab = v || 'curve';
        draw();
        return;
      }
      if (a === 'set-tf') {
        state.tf = v || '1H';
        state.chartMode = 'kline';
        draw();
        return;
      }
      if (a === 'chart-mode') {
        state.chartMode = v === 'depth' || v === 'model' ? v : 'kline';
        draw();
        return;
      }
      if (a === 'bottom-tab') {
        state.bottomTab = ['flow', 'a2a', 'positions', 'orders', 'fills', 'asset'].includes(v) ? v : 'flow';
        draw();
        return;
      }
      if (a === 'toggle-overlay') {
        if (v === 'fair') state.chartOverlayFair = state.chartOverlayFair === false;
        if (v === 'pins') state.chartOverlayPins = state.chartOverlayPins === false;
        if (v === 'guard') state.chartOverlayGuard = state.chartOverlayGuard === false;
        draw();
        return;
      }
      if (a === 'exec-algo') {
        state.execAlgo = ['optimal', 'iceberg', 'dark_rfq'].includes(v) ? v : 'optimal';
        draw();
        return;
      }
      if (a === 'toggle-a2a-route') {
        state.useA2aRoute = state.useA2aRoute === false;
        draw();
        return;
      }
      if (a === 'quick-twin-name') {
        state.twinNameDraft = v || 'alpha.twin';
        const inp = document.getElementById('v17HomeTwinName');
        if (inp) {
          inp.value = state.twinNameDraft;
          inp.focus();
        } else {
          draw();
        }
        return;
      }
      if (a === 'toggle-row-drawer') {
        e.preventDefault();
        e.stopPropagation();
        state.expandedRowId = state.expandedRowId === v ? '' : v;
        draw();
        return;
      }
      if (a === 'copy-a2a-params') {
        const px = Number(v);
        if (state.tab === 'cash' && Number.isFinite(px)) {
          state.side = 'buy';
          state.orderType = 'limit';
          state.limitBuyPer1000 = clamp(px, 500, 995);
          state.limitDraft = String(state.limitBuyPer1000);
        }
        state.useA2aRoute = true;
        state.execAlgo = 'dark_rfq';
        state.notice = state.lang === 'zh' ? `✓ 已加载该 A2A 跟单参数（暗池优先 · 目标 $${px}）` : `✓ Loaded A2A params (Dark RFQ @ $${px})`;
        state.noticeTone = 'ok';
        draw();
        return;
      }
      if (a === 'size-pct') {
        const pctNum = clamp(Number(v) || 25, 10, 100);
        const item = currentAsset();
        if (item) {
          const isGpu = Boolean(item.gpu);
          const isBuy = state.side === 'buy';
          let baseUnits = 0;
          if (isBuy) {
            const pr = isGpu ? null : computePoolPricing(item, state.stressRatio);
            baseUnits = isGpu
              ? Math.floor(state.balanceUsd / 1000) * 1000
              : pr && pr.buyPer1000 > 0
                ? Math.floor(state.balanceUsd / pr.buyPer1000) * 1000
                : 0;
          } else {
            const mode = isGpu ? state.computeMode || item.defaultMode || 'profit_share' : state.orderType || 'market';
            const posKey = isGpu ? `gpu:${item.id}:${mode}` : `cash:${item.id}`;
            baseUnits = (state.positions || []).find((p) => p.key === posKey)?.units || 0;
          }
          const nextAmt = Math.max(1000, Math.floor(((baseUnits * pctNum) / 100) / 1000) * 1000);
          state.amount = nextAmt;
          state.amountDraft = String(nextAmt);
          state.review = false;
          draw();
        }
        return;
      }
      if (a === 'ob-tab') {
        state.obTab = v === 'trades' ? 'trades' : 'book';
        draw();
        return;
      }
      if (a === 'ob-pick') {
        const pickedPx = Number(v);
        const pickedSide = btn.dataset.side === 'sell' ? 'sell' : 'buy';
        state.side = pickedSide;
        if (state.tab === 'cash' && pickedSide === 'buy' && Number.isFinite(pickedPx)) {
          state.orderType = 'limit';
          state.limitBuyPer1000 = clamp(pickedPx, 500, 995);
          state.limitDraft = String(state.limitBuyPer1000);
        }
        state.review = false;
        state.notice = state.lang === 'zh' ? `已从盘口带入 ${pickedSide === 'buy' ? 'Buy' : 'Sell'} 报价 $${pickedPx}` : `Filled ${pickedSide} price $${pickedPx} from Order Book`;
        state.noticeTone = 'info';
        draw();
        return;
      }
      if (a === 'set-stress') {
        state.stressRatio = clamp(Number(v) / 100, 0.5, 1.5);
        state.review = false;
        draw();
        return;
      }
      if (a === 'demo-halt') {
        state.stressRatio = state.stressRatio <= 0.61 ? 1.0 : 0.6;
        state.review = false;
        draw();
        return;
      }
      if (a === 'cmode') {
        state.computeMode = v === 'lease' ? 'lease' : 'profit_share';
        state.review = false;
        draw();
        return;
      }
      if (a === 'set-residual') {
        const parsed = Number(v);
        state.residualPct = Number.isFinite(parsed) ? clamp(parsed, 0, 100) : 50;
        state.review = false;
        draw();
        return;
      }
      if (a === 'fleet-cell') {
        state.selectedFleetCell = Number(v) || 0;
        draw();
        return;
      }
      if (a === 'twin-risk') {
        state.twinRiskDraft = v || 'balanced';
        draw();
        return;
      }
      if (a === 'toggle-twin-edit') {
        state.twinEditOpen = !state.twinEditOpen;
        state.twinNameDraft = getEffectiveTwin(state)?.name || '';
        state.twinRiskDraft = getEffectiveTwin(state)?.riskTier || 'balanced';
        draw();
        return;
      }
      if (a === 'sim-topup') {
        const item = currentAsset();
        if (!readyToTrade(item && !item.gpu && item.engineListed)) return;
        withEngine(() => engine.topUp(item.id), () => say(state.lang === 'zh' ? '已补充 +$25,000 模拟余额' : 'Added +$25,000 simulated USD', 'ok'));
        return;
      }
      if (a === 'twin-panel') {
        twinPanel.open();
        return;
      }
      if (a === 'focus-twin') {
        if (state.tab === 'mcp') {
          location.hash = '#cash';
          return;
        }
        const target =
          document.getElementById('v17HomeTwinName') ||
          document.getElementById('v16TwinName') ||
          document.querySelector('.v18-agent-desk');
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          target.focus?.();
        }
        return;
      }
      if (a === 'agent-start') {
        startAgentLoop();
        return;
      }
      if (a === 'agent-pause') {
        stopAgentLoop();
        pushAgentLog('GUARD', '已手动暂停 Agent 自动交易，持仓保持不变', 'Agent trading paused manually');
        state.notice = state.lang === 'zh' ? '⏸ Agent 已暂停自动交易' : '⏸ Agent paused';
        state.noticeTone = 'info';
        draw();
        return;
      }
      if (a === 'agent-step') {
        runAgentTick(true);
        return;
      }
      if (a === 'agent-strategy') {
        state.agentStrategy = v || 'dual_engine';
        const strat = AGENT_STRATEGIES.find((s) => s.id === state.agentStrategy);
        pushAgentLog(
          'SCAN',
          `Agent 交易策略已切换为「${strat?.nameZh || state.agentStrategy}」`,
          `Switched strategy to ${strat?.nameEn || state.agentStrategy}`
        );
        draw();
        return;
      }
      if (a === 'agent-cap') {
        state.managedCapUsd = clamp(Number(v) || 5000, 1000, 25000);
        draw();
        return;
      }
      if (a === 'approve-proposal') {
        if (state.pendingProposal) executeProposal(state.pendingProposal, false);
        return;
      }
      if (a === 'skip-proposal') {
        state.pendingProposal = null;
        pushAgentLog('SCAN', '已跳过该提案，继续扫描下一个标的', 'Skipped proposal');
        draw();
        return;
      }
      if (a === 'approve-dock-proposal') {
        const item = currentAsset();
        if (item) {
          const prop = buildAgentTradeProposal(state, item);
          if (prop) executeProposal(prop, false);
        }
        return;
      }
      if (a === 'copy-agent') {
        const ag = ARENA_AGENTS.find((x) => x.id === v);
        if (ag) {
          state.agentStrategy = ag.copyTarget.assetClass === 'compute' ? 'gpu_yield' : 'cashflow_arb';
          pushAgentLog(
            'SCAN',
            `已一键复制头部 Agent「${ag.name}」策略（年化 +${ag.returnPct}%）`,
            `Copied ${ag.name} strategy (+${ag.returnPct}%)`
          );
          state.notice = state.lang === 'zh'
            ? `✓ 已加载 ${ag.name} 策略，点击「▶ 启动 Agent 自动交易」即可跟单运行`
            : `✓ Loaded ${ag.name} strategy — click Start Agent Trading`;
          state.noticeTone = 'ok';
          draw();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }
      if (a === 'twin-auto-run') {
        const cur = currentAsset();
        const prop = buildAgentTradeProposal(state, cur || null);
        if (prop) executeProposal(prop, true);
        return;
      }
      if (a === 'ai-fill-size') {
        const twin = getEffectiveTwin(state);
        const tier = twin?.riskTier || 'balanced';
        const pctMap = { conservative: 0.08, balanced: 0.14, growth: 0.22 };
        const raw = Math.round((state.balanceUsd * (pctMap[tier] || 0.14)) / 1000) * 1000;
        const opt = clamp(raw, 1000, Math.min(state.managedCapUsd, 25000));
        state.amount = opt;
        state.amountDraft = String(opt);
        state.review = false;
        state.notice = state.lang === 'zh'
          ? `✦ 已按风险档与余额自动填入最优单笔面值 ${money(opt)}`
          : `✦ Filled optimal size ${money(opt)}`;
        state.noticeTone = 'info';
        draw();
        return;
      }
      if (a === 'exec-mode') {
        if (v === 'managed' && !getEffectiveTwin(state)) {
          state.twinPromptHighlight = true;
          state.notice = state.lang === 'zh' ? '开启「托管」模式前，请先 3 秒注册 Twin 名称' : 'Register your Twin above to enable Managed mode';
          state.noticeTone = 'warn';
          draw(state.selectedId ? 'v16TwinName' : 'v17HomeTwinName');
          return;
        }
        state.execMode = v === 'managed' ? 'managed' : 'confirm';
        if (state.execMode === 'confirm') stopAgentLoop();
        state.twinPromptHighlight = false;
        draw();
        return;
      }
      if (a === 'kill-managed') {
        stopAgentLoop();
        state.pendingProposal = null;
        state.execMode = 'confirm';
        pushAgentLog('GUARD', '■ 已停止 Twin 提案，已提交的委托不受影响', '■ Twin proposals stopped; submitted orders are unchanged');
        state.notice = state.lang === 'zh'
          ? '■ 已停止 Twin 提案。已提交的委托请在委托列表里撤单'
          : '■ Twin proposals stopped. Cancel submitted orders in the order list.';
        state.noticeTone = 'warn';
        draw();
        return;
      }
      if (a === 'side') {
        state.side = v === 'sell' ? 'sell' : 'buy';
        state.review = false;
        state.notice = '';
        draw();
        return;
      }
      if (a === 'otype') {
        state.orderType = v === 'limit' ? 'limit' : 'market';
        state.review = false;
        draw();
        return;
      }
      if (a === 'size') {
        state.amount = Number(v) || 5000;
        state.amountDraft = String(state.amount);
        state.review = false;
        draw();
        return;
      }
      if (a === 'submit-order') {
        executeOrder();
        return;
      }
      if (a === 'ledger-tab') {
        state.ledgerTab = v || 'positions';
        draw();
        return;
      }
      if (a === 'cancel-order') {
        withEngine(() => engine.cancel(v), () => say(state.lang === 'zh' ? '委托已撤销' : 'Order cancelled', 'info'));
        return;
      }
      if (a === 'quick-sell') {
        const pos = state.positions.find((p) => p.key === v);
        if (pos) {
          if (location.hash !== pos.href) {
            state.pendingIntent = { side: 'sell', amount: pos.units, mode: pos.mode };
            location.hash = pos.href;
          } else {
            state.side = 'sell';
            if (pos.mode && state.tab === 'gpu') state.computeMode = pos.mode;
            state.amount = pos.units;
            state.amountDraft = String(pos.units);
            state.review = false;
            draw();
          }
        }
        return;
      }
      if (a === 'mcp-host') {
        state.mcpHost = v || 'lokachat';
        state.mcpCopied = false;
        draw();
        return;
      }
      if (a === 'mcp-cap') {
        state.mcpMaxTxUsd = Number(v) || 10000;
        state.mcpCopied = false;
        draw();
        return;
      }
      if (a === 'mcp-copy') {
        const txt = buildV16McpSnippet(state);
        if (navigator.clipboard?.writeText) {
          navigator.clipboard
            .writeText(txt)
            .then(() => {
              state.mcpCopied = true;
              draw();
            })
            .catch(() => {
              state.mcpCopied = true;
              draw();
            });
        } else {
          state.mcpCopied = true;
          draw();
        }
        return;
      }
      if (a === 'mcp-test') {
        const topCash = buildCashflowRows(state.projects)[0];
        const b300 = COMPUTE_POOLS[0];
        const exit50 = computeGpuExitSettlement(b300.sampleLoanUsd || b300.facilityUsd, 50);
        const enabledMarkets = [state.mcpAllowCashflow && 'cashflow', state.mcpAllowCompute && 'compute_debt'].filter(Boolean);
        state.mcpSandboxOutput = JSON.stringify(
          {
            status: enabledMarkets.length > 0 ? 'SANDBOX_OK' : 'POLICY_BLOCKED',
            host: state.mcpHost,
            policy: {
              max_order_usd: state.mcpMaxTxUsd,
              auto_pause_40pct: state.mcpAutoCircuit,
              markets: enabledMarkets,
            },
            steps: [
              { tool: 'list_markets', result: { cashflow_pools: state.projects.length, compute_pools: COMPUTE_POOLS.length } },
              {
                tool: 'quote_pricing',
                asset: topCash?.id || 'pingo.ai',
                result: { buy_per_1k: topCash?.buyPer1000 || 923, sell_per_1k: topCash?.sellPer1000 || 851, net_return_pct: topCash?.netReturnPct || 8.3 },
              },
              {
                tool: 'simulate_compute_structure',
                asset: b300.id,
                benchmark_loan_usd: b300.sampleLoanUsd,
                result: { mode: 'profit_share_70', exit_50pct_m: exit50.totalExitM, insured_loss_payee_usd: b300.insurance.propertyLimitUsd },
              },
              { tool: 'policy_check', result: { allowed: enabledMarkets.length > 0, reason: enabledMarkets.length ? 'OK' : 'NO_MARKET_SCOPE_ENABLED', real_funds_moved: false } },
            ],
          },
          null,
          2
        );
        draw();
      }
    });

    root.addEventListener('submit', (e) => {
      if (e.target.id === 'v16TwinForm' || e.target.id === 'v17HomeTwinForm') {
        e.preventDefault();
        const inputEl = e.target.querySelector('input');
        const rawName = (inputEl?.value || '').trim();
        const cleanName = rawName || 'sepera.twin';
        const formatted = cleanName.includes('.') ? cleanName : `${cleanName}.twin`;
        if (!state.account?.user_id) {
          say(state.lang === 'zh' ? '请先登录，Twin 会绑定到你的账号' : 'Sign in first. Your Twin belongs to your account.', 'warn');
          draw();
          window.LokaAccount?.open();
          return;
        }
        const owner = state.account.user_id;
        withEngine(async () => {
          const { twin } = await engine.saveTwin(formatted, state.twinRiskDraft || 'balanced');
          if (state.account?.user_id === owner) state.account.twin = twin;
        }, () => {
        state.twinEditOpen = false;
        state.twinPromptHighlight = false;
        state.twinNameDraft = formatted;
        // V21 Twin Awakening Cold-Start Sequence (Immediate 3-step handshake + live first proposal)
        const firstProp = buildAgentTradeProposal(state, currentAsset() || null);
        if (firstProp) {
          state.pendingProposal = firstProp;
          pushAgentLog('INIT', `${formatted} 身份已解封 · 已绑定当前账号`, `${formatted} linked to this account`);
          pushAgentLog('SCAN', `${formatted} 扫描 13 现金流池 + 4 算力池，锁定最优折价 ${firstProp.assetName}`, `${formatted} scanned 17 pools -> top arb ${firstProp.assetName}`);
          pushAgentLog('A2A', `${formatted} ⇄ ${firstProp.counterparty} · 首次询价完成（${firstProp.priceLabel}），等待一键批准`, `${formatted} ⇄ ${firstProp.counterparty} · First quote ready (${firstProp.priceLabel})`);
        }
        state.notice = state.lang === 'zh'
          ? `✓ Twin「${formatted}」已绑定到你的账号`
          : `✓ Twin "${formatted}" is linked to your account`;
        state.noticeTone = 'ok';
        });
      } else if (e.target.id === 'v17HomeAiForm') {
        e.preventDefault();
        const txt = (document.getElementById('v17HomeAiInput')?.value || '').trim();
        state.homeAiDraft = txt;
        state.homeAiResult = runTwinAiQuery(txt || '扫描 AI 评级 Top 3', state);
        state.notice = '';
        draw();
      } else if (e.target.id === 'v17DockAskForm') {
        e.preventDefault();
        const txt = (document.getElementById('v17DockAskInput')?.value || '').trim();
        const item = currentAsset();
        if (!txt || !item) return;
        const isZh = state.lang === 'zh';
        const sig = computeAiAssetSignal(item, isZh, state.stressRatio, state.residualPct);
        if (item.gpu) {
          const ps = computeGpuLoanProjection(item, 10000, 'profit_share', state.residualPct);
          const ls = computeGpuLoanProjection(item, 10000, 'lease', state.residualPct);
          state.dockAiAnswer = /租|lease|对比/i.test(txt)
            ? isZh
              ? `按 $10K 对比：利润分成 70%（${state.residualPct}% 残值）预计总回款 ${money(ps.totalCashbackUsd)}；固定月租 ${item.tenorMonths} 期每月固定 ${money(ls.monthlyPayoutUsd)}（总 ${money(ls.totalCashbackUsd)}），追求确定现金流选固定月租，看涨算力残值选利润分成。`
              : `On $10K: Profit-Share returns ${money(ps.totalCashbackUsd)} vs Fixed Lease ${money(ls.totalCashbackUsd)} (${money(ls.monthlyPayoutUsd)}/mo).`
            : isZh
              ? `${sig.thesis} 财产险 ${fmtCompact(item.insurance.propertyLimitUsd)} + 营业中断险 ${fmtCompact(item.insurance.businessIncomeLimitUsd)} 均为第一顺位赔付。`
              : `${sig.thesis} Insured ${fmtCompact(item.insurance.propertyLimitUsd)} Loss Payee.`;
        } else {
          const wf = computeWaterfallScenarios(item, state.stressRatio, Math.max(1000, Number(state.amount) || 5000));
          const r30 = wf.rows.find((x) => x.dropPct === 30) || wf.rows[0];
          state.dockAiAnswer = /跌|30|40|亏|安全|风险|首损/i.test(txt)
            ? isZh
              ? `即使回款出现 -30% 缺口，Loka 20% 首损先吸收 ${money(r30.lokaAbsorbed)}，买方最终回收 ${money(r30.buyerPayout)}（净损益 ${r30.netWithLoka >= 0 ? '+' : ''}${money(r30.netWithLoka)}）；若偏离 ≤ -40% 将触发 AI 自动熔断停盘。`
              : `Even at -30% shortfall, 20% first-loss absorbs ${money(r30.lokaAbsorbed)} -> payout ${money(r30.buyerPayout)}; <= -40% triggers AI halt.`
            : sig.thesis;
        }
        state.dockAiDraft = '';
        draw();
      } else if (e.target.id === 'v16ManagedCmdForm') {
        e.preventDefault();
        const txt = (document.getElementById('v16ManagedCmd')?.value || '').trim();
        const item = currentAsset();
        if (!txt || !item) return;

        // Parse notional amount first ($3,000 / 5k / 5000) so it never collides with 3-digit price
        let fv = 3000;
        const kMatch = txt.match(/\$?\s*(\d+(?:\.\d+)?)\s*[kK]\b/);
        const bigMatch = txt.match(/\$?\s*(\d{1,3}(?:,\d{3})+|\d{4,7})\b/);
        if (kMatch) fv = Math.round(Number(kMatch[1]) * 1000);
        else if (bigMatch) fv = Math.round(Number(bigMatch[1].replace(/,/g, '')));
        fv = Math.max(1000, Math.round(fv / 1000) * 1000);
        if (fv > state.managedCapUsd) {
          state.notice = state.lang === 'zh'
            ? `超出托管单笔上限 (${money(state.managedCapUsd)})，已按护栏拦截`
            : `Blocked: exceeds managed cap (${money(state.managedCapUsd)})`;
          state.noticeTone = 'warn';
          draw();
          return;
        }

        if (!readyToTrade(!item.gpu && item.engineListed)) return;
        let ruleLabel = '';
        let trig = 0;
        if (item.gpu) {
          const pctMatch = txt.match(/(\d{1,3})\s*%/);
          const resTrig = pctMatch ? clamp(Number(pctMatch[1]), 10, 100) : 50;
          trig = resTrig;
          ruleLabel = `Buy · Residual ≥ ${resTrig}%`;
        } else {
          const stripped = txt.replace(/\$?\s*\d{1,3}(?:,\d{3})+|\$?\s*\d{4,7}|\$?\s*\d+(?:\.\d+)?\s*[kK]\b/g, ' ');
          const pxMatch = stripped.match(/(?:<=|≤|跌到|at|@|\$)?\s*(\d{3})\b/);
          trig = pxMatch ? clamp(Number(pxMatch[1]), 500, 995) : Math.max(600, Math.round(item.buyPer1000 || 900) - 20);
          ruleLabel = `Buy ≤ $${trig}`;
        }

        state.managedCmdDraft = '';
        submitOrder({ assetId: item.id, assetName: item.name, side: 'buy', face: fv, limitPer1000: trig });
      }
    });

    root.addEventListener('input', (e) => {
      const id = e.target.id;
      if (id === 'v16Search') {
        state.query = e.target.value;
        patchSelectors([state.tab === 'gpu' ? '#v16GpuBody' : '#v16CashBody']);
      } else if (id === 'v16AmountInput') {
        state.amountDraft = e.target.value;
        const parsed = Number(e.target.value);
        state.amount = e.target.value.trim() === '' || !Number.isFinite(parsed) ? NaN : parsed;
        state.review = false;
        patchSelectors(['#v16DockReceipt', '#v16DockCta', '#v16ResidualDynamic', '#v16StressDynamic']);
      } else if (id === 'v16LimitInput') {
        state.limitDraft = e.target.value;
        const parsed = Number(e.target.value);
        state.limitBuyPer1000 = e.target.value.trim() === '' || !Number.isFinite(parsed) ? NaN : parsed;
        state.review = false;
        patchSelectors(['#v16DockReceipt', '#v16DockCta']);
      } else if (id === 'v16TwinName' || id === 'v17HomeTwinName') {
        state.twinNameDraft = e.target.value;
      } else if (id === 'v17HomeAiInput') {
        state.homeAiDraft = e.target.value;
      } else if (id === 'v17DockAskInput') {
        state.dockAiDraft = e.target.value;
      } else if (id === 'v16ManagedCmd') {
        state.managedCmdDraft = e.target.value;
      } else if (id === 'v16StressSlider') {
        state.stressRatio = clamp(Number(e.target.value) / 100, 0.5, 1.5);
        state.review = false;
        const vEl = document.getElementById('v16StressVal');
        if (vEl) vEl.textContent = `${Math.round(state.stressRatio * 100)}%`;
        patchSelectors(['#v16StressDynamic', '.v16-facts-bar', '.v16-state-chip', '#v16DockReceipt', '#v16DockCta']);
      } else if (id === 'v16ResidualSlider') {
        state.residualPct = clamp(Number(e.target.value), 0, 100);
        state.review = false;
        patchSelectors(['#v16ResidualVal', '#v16ResidualDynamic', '#v16DockReceipt', '#v16DockCta']);
      }
    });

    root.addEventListener('change', (e) => {
      const id = e.target.id;
      const a = e.target.dataset?.a;
      if (id === 'v16StressSlider' || id === 'v16ResidualSlider') {
        draw();
      } else if (a === 'mcp-toggle-cf') {
        state.mcpAllowCashflow = e.target.checked;
        draw();
      } else if (a === 'mcp-toggle-gpu') {
        state.mcpAllowCompute = e.target.checked;
        draw();
      } else if (a === 'mcp-toggle-cb') {
        state.mcpAutoCircuit = e.target.checked;
        draw();
      }
    });

    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (e.key === 'Escape') {
        if (state.twinEditOpen) {
          state.twinEditOpen = false;
          draw();
        } else if (state.review) {
          state.review = false;
          state.notice = '';
          draw();
        } else if (state.selectedId && tag !== 'INPUT' && tag !== 'TEXTAREA') {
          location.hash = `#${state.tab}`;
        }
      } else if (e.key === '/' && !state.selectedId && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) && !document.activeElement?.isContentEditable) {
        const s = document.getElementById('v16Search');
        if (s) {
          e.preventDefault();
          s.focus();
        }
      }
    });

    window.addEventListener('hashchange', () => syncFromHash(true));

    async function loadIdentity() {
      const v = ++sessionSeq;
      try {
        const r = await fetch('/api/v2/rounds/account', { cache: 'no-store' });
        if (v !== sessionSeq) return;
        const next = r.ok ? await r.json() : null;
        if (v !== sessionSeq) return;
        if (next?.user_id !== state.account?.user_id) {
          state.review = false;
          state.pendingProposal = null;
          state.notice = '';
        }
        state.account = next;
        engine.clear();
        draw();
      } catch {
        if (v !== sessionSeq) return;
        state.account = null;
        engine.clear();
        draw();
      }
      await reloadEngine();
    }

    async function reloadEngine() {
      try {
        await engine.refresh();
      } catch (err) {
        if (err?.code === 'SIGN_IN_REQUIRED') state.account = null;
        say(engineMessage(err, state.lang === 'zh'), 'warn');
      }
      draw();
    }

    async function loadDiscovery() {
      state.loading = true;
      try {
        const res = await fetch('/api/discovery');
        if (!res.ok) throw Error('discovery failed');
        const data = await res.json();
        const seen = new Set();
        const rows = (data.projects || data || []).flatMap((o, i) => {
          const p = normalizeDiscoveryProject(o, i);
          if (!p || seen.has(p.domain)) return [];
          seen.add(p.domain);
          return [{ ...p, date: o.metric_date || '—', basis: o.metric_basis || 'Verified' }];
        });
        if (rows.length > 0) {
          engine.setProjects(rows);
          state.dataSource = 'LIVE';
        }
      } catch {
        // Keep clean seed fallback already loaded
      }
      state.loading = false;
      draw();
    }

    // V22 Lightweight 2.4s Simulated Order Flow Tick (Targeted DOM Patch ONLY — zero fabricated live metrics)
    const livePoolEvents = [
      { stage: 'FILL', assetId: 'pingo.ai', textZh: '模拟成交 · Pool(Pingo) · Buy $10,000 @ $923（低于模型估值 $935 · 首损缓冲 20%）', textEn: 'Sim Fill · Pool(Pingo) · Buy $10,000 @ $923 (Model $935 · 20% Buffer)' },
      { stage: 'RISK', assetId: 'phala-b300-fleet', textZh: '风控校验 · Phala B300 · 19/32 节点在线 · Hillsboro 504kW · Loss Payee $12.5M', textEn: 'Risk Check · Phala B300 · 19/32 Nodes · Hillsboro 504kW · Loss Payee $12.5M' },
      { stage: 'RFQ', assetId: 'sembly.ai', textZh: 'RFQ 询价 · Pool(Sembly AI) · $5,000 · Buy $904 vs 模型估值 $914（10 mo 回款）', textEn: 'RFQ Quote · Pool(Sembly AI) · $5,000 · Buy $904 vs Model $914 (10m)' },
      { stage: 'QUOTE', assetId: 'moltsets.com', textZh: '定价更新 · MoltSets · P = qᵗ 测算 Buy $904 · 首损缓冲 20% · 熔断线 -40%', textEn: 'Pricing · MoltSets · P = q^t Buy $904 · 20% Buffer · -40% Circuit Breaker' },
      { stage: 'FILL', assetId: 'gojiberry.ai', textZh: '模拟成交 · Pool(Gojiberry AI) · Buy $15,000 @ $914（首损缓冲 20% 生效）', textEn: 'Sim Fill · Pool(Gojiberry AI) · Buy $15,000 @ $914 (20% Buffer)' },
      { stage: 'RFQ', assetId: 'phala-rubin-nvl72', textZh: 'RFQ 询价 · Phala NVL72 · 70% 利润分成 vs 36 期固定月租 · 残值盈亏平衡 40%', textEn: 'RFQ Quote · Phala NVL72 · 70% Profit-Share vs 36m Lease (Break-even 40%)' },
    ];
    let liveCursor = 0;

    function runLightweightTelemetryTick() {
      if (document.hidden) return;
      liveCursor = (liveCursor + 1) % livePoolEvents.length;
      const ev = livePoolEvents[liveCursor];
      const ts = nowClock();
      const isZh = state.lang === 'zh';
      const txt = isZh ? ev.textZh : ev.textEn;

      state.livePipeStep = ((state.livePipeStep || 1) % 4) + 1;
      state.networkFeed.unshift({ ts, stage: ev.stage, assetId: ev.assetId, textZh: ev.textZh, textEn: ev.textEn });
      if (state.networkFeed.length > 12) state.networkFeed.length = 12;

      const wireEl = document.getElementById('v21LiveWire');
      if (wireEl) wireEl.textContent = txt;

      // Update guest 4-step pipeline + streaming feed without full redraw
      const pipeEl = document.getElementById('v21GuestPipe');
      if (pipeEl) {
        const steps = pipeEl.querySelectorAll('.v19-pipe-step');
        steps.forEach((s, idx) => s.classList.toggle('active', idx + 1 === state.livePipeStep));
      }
      const feedEl = document.getElementById('v21GuestFeed');
      if (feedEl) {
        feedEl.innerHTML = state.networkFeed
          .slice(0, 4)
          .map(
            (row, i) => `
          <div class="v18-log-row ${i === 0 ? 'is-fresh' : ''}" data-feed-asset="${esc(row.assetId || '')}">
            <span class="num v18-log-ts">${esc(row.ts)}</span>
            <span class="v18-log-stage is-${row.stage.toLowerCase()}">${esc(row.stage)}</span>
            <span class="v18-log-txt">${esc(isZh ? row.textZh : row.textEn)}${i === 0 ? '<i class="v21-cursor"></i>' : ''}</span>
          </div>`
          )
          .join('');
      }

      // Cross-highlight matching leaderboard row
      const hitRow = root.querySelector(`[data-row-id="${ev.assetId}"]`);
      if (hitRow) {
        hitRow.classList.remove('is-a2a-ping');
        void hitRow.offsetWidth;
        hitRow.classList.add('is-a2a-ping');
      }

      // Level 2 Order Book subtle tick flash + 1-line aligned RFQ stream row
      const obRows = root.querySelectorAll('.v19-ob-row');
      if (obRows.length >= 6) {
        const pick = obRows[(liveCursor * 3) % obRows.length];
        const cls = pick.classList.contains('is-bid') ? 'is-tick-buy' : 'is-tick-sell';
        pick.classList.remove('is-tick-buy', 'is-tick-sell');
        void pick.offsetWidth;
        pick.classList.add(cls);
      }
      const detRadar = document.getElementById('v21DetailRadarStream');
      const cur = currentAsset();
      if (detRadar && cur) {
        detRadar.querySelectorAll('.v21-cursor').forEach((el) => el.remove());
        const basePx = cur.gpu ? 1000 : computePoolPricing(cur, state.stressRatio).buyPer1000;
        const delta = (liveCursor % 3) - 1;
        const poolSym = formatTradingPair(cur).split(' ')[0];
        const freshHtml = `
          <div class="v22-rfq-row is-fresh">
            <span class="num v22-rfq-ts">${esc(ts)}</span>
            <span class="v18-log-stage is-${ev.stage.toLowerCase()}">${esc(ev.stage)}</span>
            <span class="v22-rfq-pair">${liveCursor % 2 === 0 ? 'Tokyo-Yield' : 'Seoul-Arb'} → ${esc(poolSym)}</span>
            <span class="num v22-rfq-px"><b class="dir-buy">$${basePx + delta}</b> · ${fmtCompact(cur.gpu ? 15000 : 5000)}<i class="v21-cursor"></i></span>
          </div>`;
        detRadar.insertAdjacentHTML('afterbegin', freshHtml);
        while (detRadar.children.length > 6) detRadar.lastElementChild.remove();
      }
    }

    window.addEventListener('loka:session-change', loadIdentity);
    window.addEventListener('loka:auction', async (e) => {
      const waiting = new Set(state.openOrders.map((o) => o.id));
      await reloadEngine();
      const mine = state.fills.filter((f) => waiting.has(f.id));
      const done = mine.filter((f) => f.notionalUsd > 0).length;
      const isZh = state.lang === 'zh';
      if (done) state.ledgerTab = state.bottomTab = 'fills';
      say(
        mine.length
          ? isZh ? `${e.detail.day} 撮合完成：你的 ${mine.length} 笔委托里有 ${done} 笔成交` : `${e.detail.day} auction done: ${done} of your ${mine.length} orders filled`
          : isZh ? `${e.detail.day} 撮合完成，你没有等待中的委托` : `${e.detail.day} auction done. You had no waiting orders.`,
        done || !mine.length ? 'ok' : 'warn'
      );
      draw();
    });
    syncFromHash(true);
    loadIdentity().then(() => twinPanel.fromAddress());
    loadDiscovery();
    setInterval(runLightweightTelemetryTick, 2400);
  }
}
