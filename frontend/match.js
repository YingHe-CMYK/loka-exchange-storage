// Loka V11 — World-Class A2A Privacy Exchange Terminal
// Bundled cleanly from match-v11/{data,charts,copilot,main}.js

/* === web/match-v11/data.js === */
// Loka V11 A2A Privacy Exchange — Quantitative Engine, Market Config & Safe Formatters

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

function fmtUsd(n, decimals = 0) {
  const num = Number(n);
  if (!Number.isFinite(num)) return '$0';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  return `${sign}$${abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function fmtSignedUsd(n, decimals = 0) {
  const num = Number(n);
  if (!Number.isFinite(num) || num === 0) return '$0';
  return `${num > 0 ? '+' : '-'}$${Math.abs(num).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function fmtCompact(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || num === 0) return '$0';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000).toLocaleString('en-US')}K`;
  return `${sign}$${Math.round(abs)}`;
}

function hashCode(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function shortHash(seed) {
  const hex1 = hashCode(seed + ':a').toString(16).padStart(8, '0').slice(0, 4);
  const hex2 = hashCode(seed + ':b').toString(16).padStart(8, '0').slice(0, 4);
  return `0x${hex1}…${hex2}`;
}

const ICON_PALETTE = [
  ['rgba(16,185,129,0.16)', '#34D399'],
  ['rgba(56,189,248,0.16)', '#38BDF8'],
  ['rgba(20,184,166,0.16)', '#2DD4BF'],
  ['rgba(245,158,11,0.16)', '#FBBF24'],
  ['rgba(167,139,250,0.16)', '#A78BFA'],
  ['rgba(244,63,94,0.14)', '#FB7185'],
];

// Fallback verified-style demo roster aligned with backend/api/debt-desk.mjs SEED_ROSTER
const SEED_FALLBACK_ASSETS = [
  { domain: 'pingo.ai', name: 'Pingo', category: 'Consumer AI Language', mrr: 200000, growth: 31.5 },
  { domain: 'sembly.ai', name: 'Sembly AI', category: 'Enterprise Meeting AI', mrr: 143000, growth: 18.5 },
  { domain: 'moltsets.com', name: 'MoltSets', category: 'B2B AI Workflow SaaS', mrr: 118141, growth: 42.8 },
  { domain: 'gojiberry.ai', name: 'Gojiberry AI', category: 'AI GTM & Sales Agents', mrr: 112000, growth: 44.0 },
  { domain: 'patientdesk.ai', name: 'Patientdesk.ai', category: 'AI Clinic Voice Desk', mrr: 50000, growth: 39.0 },
  { domain: 'screenpipe.com', name: 'screenpipe', category: 'AI Memory Infrastructure', mrr: 50000, growth: 65.0 },
  { domain: 'larkagents.com', name: 'Lark', category: 'Supply Chain AI Agents', mrr: 20900, growth: 104.0 },
];

// Calibrated Pre-IPO 3-Layer Pools (every bid/ask spread matches exact bps math)
const PREIPO_POOLS = [
  {
    id: 'preipo-databricks',
    code: 'DB',
    bg: 'rgba(244,63,94,0.15)',
    fg: '#FB7185',
    name: 'Databricks · Pre-IPO',
    sector: 'Enterprise Data & AI',
    sellerBaseUsd: 600000,
    exchangePoolUsd: 250000,
    mmArbUsd: 480000,
    otcRefPrice: 92.60,
    buyPrice: 92.48,
    sellPrice: 92.31,
    discountPct: '-26%',
    spark: [88.1, 89.2, 90.0, 91.1, 91.8, 92.2, 92.48],
  },
  {
    id: 'preipo-stripe',
    code: 'ST',
    bg: 'rgba(99,102,241,0.16)',
    fg: '#818CF8',
    name: 'Stripe · Secondary',
    sector: 'Global Payments Infra',
    sellerBaseUsd: 800000,
    exchangePoolUsd: 300000,
    mmArbUsd: 650000,
    otcRefPrice: 95.20,
    buyPrice: 95.14,
    sellPrice: 95.03,
    discountPct: '-22%',
    spark: [91.5, 92.0, 93.1, 93.8, 94.4, 94.9, 95.14],
  },
  {
    id: 'preipo-spacex',
    code: 'SX',
    bg: 'rgba(56,189,248,0.16)',
    fg: '#38BDF8',
    name: 'SpaceX · Allocation',
    sector: 'Aerospace & Starlink',
    sellerBaseUsd: 1000000,
    exchangePoolUsd: 350000,
    mmArbUsd: 720000,
    otcRefPrice: 118.80,
    buyPrice: 118.58,
    sellPrice: 118.32,
    discountPct: '-18%',
    spark: [108.4, 110.2, 112.5, 114.0, 115.8, 117.6, 118.58],
  },
  {
    id: 'preipo-anthropic',
    code: 'AN',
    bg: 'rgba(16,185,129,0.16)',
    fg: '#34D399',
    name: 'Anthropic · SPV Pool',
    sector: 'Frontier AI Models',
    sellerBaseUsd: 500000,
    exchangePoolUsd: 200000,
    mmArbUsd: 360000,
    otcRefPrice: 86.30,
    buyPrice: 86.11,
    sellPrice: 85.89,
    discountPct: '-25%',
    spark: [79.0, 80.6, 82.1, 83.2, 84.5, 85.4, 86.11],
  },
];

const AGENT_VAULTS = [
  {
    id: 'vault-saas-01',
    code: 'V1',
    bg: 'rgba(16,185,129,0.16)',
    fg: '#34D399',
    nameZh: 'US AI SaaS 联合现金流大单 #01',
    nameEn: 'US AI SaaS Cashflow Vault #01',
    targetUsd: 1200000,
    filledUsd: 888000,
    agentCount: 42,
    tgAgents: 26,
    onchainAgents: 16,
    estReturnPct: '15.8%',
    tenorZh: '12 个月 · 按月自动回款',
    tenorEn: '12m · Monthly Auto-Payout',
    blindHash: '0x7e4a…c910',
    spark: [24, 36, 48, 55, 63, 70, 74],
  },
  {
    id: 'vault-gpu-02',
    code: 'V2',
    bg: 'rgba(56,189,248,0.16)',
    fg: '#38BDF8',
    nameZh: 'H200/B200 算力集群抵押大单 #02',
    nameEn: 'H200/B200 GPU Collateral Vault #02',
    targetUsd: 3500000,
    filledUsd: 2450000,
    agentCount: 68,
    tgAgents: 39,
    onchainAgents: 29,
    estReturnPct: '13.6%',
    tenorZh: '18 个月 · 硬件优先抵押',
    tenorEn: '18m · Senior GPU Collateral',
    blindHash: '0x3b8f…2a44',
    spark: [18, 29, 39, 51, 58, 65, 70],
  },
  {
    id: 'vault-preipo-03',
    code: 'V3',
    bg: 'rgba(245,158,11,0.16)',
    fg: '#FBBF24',
    nameZh: '硅谷头部 Pre-IPO 隐私拼单池 #03',
    nameEn: 'Silicon Valley Pre-IPO Vault #03',
    targetUsd: 2000000,
    filledUsd: 1320000,
    agentCount: 31,
    tgAgents: 19,
    onchainAgents: 12,
    estReturnPct: '-24% 折价',
    tenorZh: '票方已锁 $500K 底池 · AIUSD',
    tenorEn: '$500K Base Locked · AIUSD',
    blindHash: '0x91d2…e708',
    spark: [15, 25, 34, 44, 52, 60, 66],
  },
];

const LOCAL_NODES = [
  {
    id: 'jp-tokyo',
    code: 'JP',
    bg: 'rgba(244,63,94,0.16)',
    fg: '#FB7185',
    nameZh: '东京本地节点 · Tokyo A2A Desk',
    nameEn: 'Tokyo Local Node · Tokyo A2A Desk',
    region: 'Tokyo / Osaka',
    volumeUsd: 3800000,
    tierPct: 45,
    statusZh: '首发招募',
    statusEn: 'Launch Priority',
    spark: [1.4, 1.9, 2.3, 2.8, 3.1, 3.5, 3.8],
  },
  {
    id: 'kr-seoul',
    code: 'KR',
    bg: 'rgba(99,102,241,0.16)',
    fg: '#818CF8',
    nameZh: '首尔本地节点 · Seoul Agent Guild',
    nameEn: 'Seoul Local Node · Seoul Agent Guild',
    region: 'Seoul / Gangnam',
    volumeUsd: 4600000,
    tierPct: 50,
    statusZh: '首发招募',
    statusEn: 'Launch Priority',
    spark: [1.8, 2.4, 2.9, 3.5, 3.9, 4.3, 4.6],
  },
  {
    id: 'sg-asia',
    code: 'SG',
    bg: 'rgba(16,185,129,0.16)',
    fg: '#34D399',
    nameZh: '新加坡节点 · SG Meridian Desk',
    nameEn: 'Singapore Node · SG Meridian Desk',
    region: 'Singapore',
    volumeUsd: 2850000,
    tierPct: 40,
    statusZh: '运行中',
    statusEn: 'Active',
    spark: [1.5, 1.7, 2.0, 2.2, 2.4, 2.6, 2.85],
  },
  {
    id: 'cn-global',
    code: 'CN',
    bg: 'rgba(20,184,166,0.16)',
    fg: '#2DD4BF',
    nameZh: '亚太华人节点 · Pacific Guild',
    nameEn: 'APAC Global Node · Pacific Guild',
    region: 'HK / Bay Area',
    volumeUsd: 4120000,
    tierPct: 45,
    statusZh: '运行中',
    statusEn: 'Active',
    spark: [2.0, 2.4, 2.8, 3.2, 3.5, 3.9, 4.12],
  },
];

function normalizeDiscoveryProject(raw, idx = 0) {
  const dom = String(raw?.domain || '').trim().toLowerCase();
  const mrr = raw?.mrr != null && Number.isFinite(Number(raw.mrr)) && Number(raw.mrr) > 0 ? Number(raw.mrr) : 0;
  if (!dom || mrr <= 0) return null;
  const seed = hashCode(dom || String(idx));
  const [bg, fg] = ICON_PALETTE[seed % ICON_PALETTE.length];
  const initials = String(raw.name || dom).replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '').slice(0, 2).toUpperCase() || 'AI';
  const growth = raw.growth != null && raw.growth !== '' && Number.isFinite(Number(raw.growth)) ? Number(raw.growth) : null;
  const unpaidMonthsBase = 8 + (seed % 5);
  // Deterministic 7-point revenue trajectory for mini sparkline
  const gFactor = clamp((growth ?? 18) / 100, -0.15, 0.8);
  const spark = Array.from({ length: 7 }, (_, i) => {
    const prog = i / 6;
    const wave = Math.sin(seed + i * 1.15) * 0.035;
    return Math.round(mrr * (1 - gFactor * 0.32 * (1 - prog) + wave));
  });
  return {
    domain: dom,
    code: initials,
    bg,
    fg,
    name: String(raw.name || dom),
    category: String(raw.category || 'AI SaaS'),
    mrr,
    growth,
    q: 0.99,
    unpaidMonthsBase,
    spark,
  };
}

/**
 * Deterministic AI Native AMM Pricing (P = q^t) with continuous stressRatio [0.50 .. 1.50]
 */
function computePoolPricing(company, stressRatio = 1.0) {
  const ratio = clamp(Number(stressRatio) || 1.0, 0.5, 1.5);
  const rawRev30d = Math.max(15000, Number(company?.mrr) || 170000);
  const rev30d = Math.round(rawRev30d * ratio);
  const m = Math.max(1000, Math.round(rev30d * 0.10));
  const U = Math.round(rawRev30d * (company?.unpaidMonthsBase || 10) * 0.10);
  const t = Number((U / m).toFixed(1));
  const q = company?.q || 0.99;

  const buyRate = Math.pow(q, t);
  const rawSellRate = buyRate * buyRate;
  const sellRate = Math.min(0.90, rawSellRate);
  const buyPer1000 = Math.round(1000 * buyRate);
  const profitPer1000 = 1000 - buyPer1000;
  const yieldPct = Number((((1000 - buyPer1000) / Math.max(1, buyPer1000)) * 100).toFixed(1));
  const sellPer1000 = Math.round(1000 * sellRate);
  const sellInstant85 = Math.round(sellPer1000 * 0.85);
  const sellHold15 = sellPer1000 - sellInstant85;

  let riskState = 'NORMAL';
  if (ratio <= 0.60) riskState = 'AI_RISK_PAUSE';
  else if (ratio <= 0.75) riskState = 'WATCH';

  // Baseline (100% revenue) for ghost anchor comparison
  const baseM = Math.max(1000, Math.round(rawRev30d * 0.10));
  const baseT = Number((U / baseM).toFixed(1));
  const baseBuyRate = Math.pow(q, baseT);

  return {
    ratio,
    rawRev30d,
    rev30d,
    m,
    U,
    t,
    q,
    buyRate,
    sellRate,
    sellCapped: rawSellRate > 0.90,
    buyPer1000,
    profitPer1000,
    yieldPct,
    sellPer1000,
    sellInstant85,
    sellHold15,
    riskState,
    baseT,
    baseBuyRate,
    poolDepthUsd: Math.round(U * 1.45),
  };
}

/**
 * Dynamically derived Pre-IPO quotes, spread bps, and OTC basis bps
 */
function computePreipoSnapshot(pool, otcShockBps = 0) {
  const shock = clamp(Number(otcShockBps) || 0, -90, 90);
  const effOtcRef = Number((pool.otcRefPrice * (1 + shock / 10000)).toFixed(2));
  const totalDepthUsd = pool.sellerBaseUsd + pool.exchangePoolUsd + pool.mmArbUsd;
  const midPrice = Number(((pool.buyPrice + pool.sellPrice) / 2).toFixed(2));
  const bidAskBps = Math.round(((pool.buyPrice - pool.sellPrice) / pool.otcRefPrice) * 10000);
  const otcBasisBps = Math.round(((effOtcRef - pool.buyPrice) / effOtcRef) * 10000);
  const arbTriggered = Math.abs(otcBasisBps) >= 20;
  return {
    ...pool,
    effOtcRef,
    midPrice,
    totalDepthUsd,
    bidAskBps,
    otcBasisBps,
    arbTriggered,
  };
}

function computeVaultSnapshot(vault, userContrib = null, simExtra = null) {
  const userUsd = Number(userContrib?.usd || 0);
  const extraUsd = Number(simExtra?.extraUsd || 0);
  const filledUsd = Math.min(vault.targetUsd, vault.filledUsd + userUsd + extraUsd);
  const remainingUsd = Math.max(0, vault.targetUsd - filledUsd);
  const progressPct = Number(Math.min(100, (filledUsd / vault.targetUsd) * 100).toFixed(1));
  const userJoined = userUsd > 0;
  const tgAgents = vault.tgAgents + Number(simExtra?.extraTgAgents || 0) + (userJoined && userContrib?.channel === 'telegram' ? 1 : 0);
  const onchainAgents = vault.onchainAgents + Number(simExtra?.extraOnchainAgents || 0) + (userJoined && userContrib?.channel !== 'telegram' ? 1 : 0);
  const totalAgents = tgAgents + onchainAgents;
  return {
    ...vault,
    userUsd,
    extraUsd,
    filledUsd,
    remainingUsd,
    progressPct,
    tgAgents,
    onchainAgents,
    totalAgents,
    readyToSettle: progressPct >= 100,
  };
}

function computeNodeYield(volumeUsd, feeModel = 'blended', tierPct = 45) {
  const vol = clamp(Number(volumeUsd) || 5_000_000, 1_000_000, 20_000_000);
  const feeRate = feeModel === 'debt_desk' ? 0.03 : 0.012;
  const pct = clamp(Number(tierPct) || 45, 40, 50);
  const monthlyFeePool = Math.round(vol * feeRate);
  const monthlyNodePayout = Math.round(monthlyFeePool * (pct / 100));
  return {
    volumeUsd: vol,
    feeRate,
    feeRateLabel: feeModel === 'debt_desk' ? '3.0%' : '1.2%',
    tierPct: pct,
    monthlyFeePool,
    monthlyNodePayout,
    annualNodePayout: monthlyNodePayout * 12,
  };
}

/* === web/match-v11/charts.js === */
// Loka V11 Pure Native SVG Visualization Engine
// 1. Mini Watchlist Sparklines
// 2. AMM Dual Layer: Interactive P = q^t Curve + 12-Month Expected Cashflow Bars + Crosshair
// 3. Pre-IPO: 3-Layer Cumulative Liquidity Depth + Live OTC/MM Arbitrage Corridor
// 4. Agent Vaults: Radial Aggregation Ring + Privacy Agent Topology + 4-Step Track
// 5. AIUSD-MCP & Nodes: MCP Flow Topology + 40%/45%/50% Monthly Yield Curve


function renderSparkline(points, positive = true) {
  const arr = Array.isArray(points) && points.length >= 2 ? points : [1, 1.02, 1.05, 1.04, 1.08];
  const min = Math.min(...arr);
  const max = Math.max(...arr);
  const span = max - min || 1;
  const w = 46;
  const h = 18;
  const coords = arr
    .map((v, i) => {
      const x = ((i / (arr.length - 1)) * (w - 4) + 2).toFixed(1);
      const y = (h - 3 - ((v - min) / span) * (h - 6)).toFixed(1);
      return `${x},${y}`;
    })
    .join(' ');
  const stroke = positive ? 'var(--buy-bright)' : 'var(--sell-bright)';
  return `<svg class="lk-spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="${coords}"/></svg>`;
}

/**
 * 1. AMM CASHFLOW DUAL-LAYER SVG (P = q^t Pricing Curve + 12-Month Cashflow Bars)
 */
function renderAmmChart(company, state) {
  const isZh = state.lang === 'zh';
  const pr = computePoolPricing(company, state.stressRatio);
  const W = 760;
  const H = 310;

  const padL = 50;
  const padR = 24;
  const topY = 18;
  const curveBotY = 172;
  const maxT = 26;
  const minP = 0.62;
  const maxP = 1.00;

  const xOf = (t) => padL + (clamp(t, 0, maxT) / maxT) * (W - padL - padR);
  const yOf = (p) => curveBotY - ((clamp(p, minP, maxP) - minP) / (maxP - minP)) * (curveBotY - topY);

  // Generate Buy (q^t) and Sell (min(0.90, q^(2t))) curves
  const buyPts = [];
  const sellPts = [];
  for (let i = 0; i <= 52; i += 1) {
    const t = (i / 52) * maxT;
    const b = Math.pow(pr.q, t);
    const s = Math.min(0.90, b * b);
    buyPts.push([xOf(t), yOf(b)]);
    sellPts.push([xOf(t), yOf(s)]);
  }
  const toPath = (pts) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const buyLine = toPath(buyPts);
  const sellLine = toPath(sellPts);
  const spreadArea = `${buyLine} ${sellPts
    .slice()
    .reverse()
    .map((p) => `L${p[0].toFixed(1)},${p[1].toFixed(1)}`)
    .join(' ')} Z`;
  const buyFill = `${buyLine} L${xOf(maxT).toFixed(1)},${curveBotY} L${xOf(0).toFixed(1)},${curveBotY} Z`;

  const curX = xOf(pr.t);
  const curBuyY = yOf(pr.buyRate);
  const curSellY = yOf(pr.sellRate);
  const baseX = xOf(pr.baseT);
  const baseBuyY = yOf(pr.baseBuyRate);
  const isStressed = Math.abs(pr.ratio - 1.0) >= 0.02;

  // Optional custom verifier point
  let calcOverlaySvg = '';
  if (state.calcOverlayEnabled) {
    const cT = Number((Math.max(1000, state.calcU) / Math.max(500, state.calcM)).toFixed(1));
    const cP = Math.pow(clamp(state.calcQ, 0.90, 0.999), cT);
    const cx = xOf(cT);
    const cy = yOf(cP);
    calcOverlaySvg = `
      <g class="lk-svg-calc-pin">
        <polygon points="${cx},${cy - 6} ${cx + 6},${cy} ${cx},${cy + 6} ${cx - 6},${cy}" fill="#38BDF8" stroke="#07090C" stroke-width="1.5"/>
        <text x="${clamp(cx + 10, 60, W - 125)}" y="${clamp(cy - 6, 30, 165)}" fill="#38BDF8" font-size="10.5" font-weight="700" font-family="var(--font-mono)">Verify ${Math.round(cP * 1000)} (${cT}m)</text>
      </g>`;
  }

  // Hover crosshair if active
  let hoverSvg = '';
  if (state.hoverAmmT != null) {
    const ht = clamp(state.hoverAmmT, 1, maxT);
    const hx = xOf(ht);
    const hb = Math.pow(pr.q, ht);
    const hs = Math.min(0.90, hb * hb);
    const tipX = hx > W - 175 ? hx - 160 : hx + 10;
    hoverSvg = `
      <g pointer-events="none">
        <line x1="${hx.toFixed(1)}" y1="${topY}" x2="${hx.toFixed(1)}" y2="${curveBotY}" stroke="var(--line-strong)" stroke-dasharray="3 3"/>
        <circle cx="${hx.toFixed(1)}" cy="${yOf(hb).toFixed(1)}" r="4" fill="var(--buy-bright)" stroke="var(--bg-void)" stroke-width="1.5"/>
        <circle cx="${hx.toFixed(1)}" cy="${yOf(hs).toFixed(1)}" r="3.5" fill="var(--sell-bright)" stroke="var(--bg-void)" stroke-width="1.5"/>
        <rect x="${tipX.toFixed(1)}" y="${topY + 4}" width="148" height="44" rx="6" fill="var(--bg-elevated)" stroke="var(--line-strong)"/>
        <text x="${(tipX + 8).toFixed(1)}" y="${topY + 19}" fill="var(--ink-secondary)" font-size="10" font-family="var(--font-mono)">t = ${ht.toFixed(1)} ${isZh ? '个月' : 'mo'}</text>
        <text x="${(tipX + 8).toFixed(1)}" y="${topY + 36}" fill="var(--buy-bright)" font-size="11" font-weight="700" font-family="var(--font-mono)">Buy $${Math.round(hb * 1000)} · Sell $${Math.round(hs * 1000)}</text>
      </g>`;
  }

  // Bottom sub-chart: 12-Month Cashflow Payback Bars
  const barTop = 222;
  const barBot = 284;
  const barH = barBot - barTop;
  const maxBarM = Math.max(1000, Math.round(pr.rawRev30d * 1.5 * 0.10));
  const slotW = (W - padL - padR) / 12;
  const barsSvg = Array.from({ length: 12 }, (_, idx) => {
    const mo = idx + 1;
    const hPx = Math.max(4, (pr.m / maxBarM) * barH);
    const bx = padL + idx * slotW + 5;
    const bw = Math.max(8, slotW - 10);
    const by = barBot - hPx;
    const paidBack = mo > Math.ceil(pr.t);
    const fill = pr.riskState === 'AI_RISK_PAUSE'
      ? 'rgba(245,158,11,0.52)'
      : paidBack
        ? 'rgba(16,185,129,0.22)'
        : 'rgba(16,185,129,0.68)';
    return `
      <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${hPx.toFixed(1)}" rx="3" fill="${fill}"/>
      <text x="${(bx + bw / 2).toFixed(1)}" y="${barBot + 14}" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">M${mo}</text>`;
  }).join('');

  // Risk zone shading if stressed into AI_RISK_PAUSE
  const riskZoneSvg =
    pr.riskState === 'AI_RISK_PAUSE'
      ? `<rect x="${xOf(15).toFixed(1)}" y="${topY}" width="${(xOf(maxT) - xOf(15)).toFixed(1)}" height="${curveBotY - topY}" fill="rgba(245,158,11,0.09)"/>
         <text x="${(xOf(15) + 8).toFixed(1)}" y="${topY + 14}" fill="var(--warn)" font-size="10" font-weight="700">${isZh ? '⚠ AI 异常保护带 · 实盘自动停盘防挤兑' : '⚠ AI Risk Pause Band · Auto-Halt Active'}</text>`
      : '';

  const yTicks = [1.0, 0.9, 0.8, 0.7];
  const xTicks = [0, 6, 12, 18, 24];
  const statusPill =
    pr.riskState === 'AI_RISK_PAUSE'
      ? `<span class="lk-tag is-warn">⚠ ${isZh ? 'AI 异常保护触发' : 'AI Risk Pause'}</span>`
      : pr.riskState === 'WATCH'
        ? `<span class="lk-tag is-warn">${isZh ? '折价扩大 · 监控中' : 'Watch · Wider Discount'}</span>`
        : `<span class="lk-tag is-buy">● ${isZh ? 'AI 监控正常' : 'AI Watch Normal'}</span>`;

  const pctDisplay = Math.round(pr.ratio * 100);
  const labelSideX = curX > W - 190 ? curX - 156 : curX + 12;

  return `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <span class="lk-stage-title">${isZh ? 'P = qᵗ 实时定价曲线 & 12 个月回款流' : 'Live P = qᵗ Pricing Curve & 12m Cashflow'}</span>
        <span class="lk-formula-pill num">P = 0.99^${pr.t} = ${pr.buyRate.toFixed(3)}</span>
        ${statusPill}
      </div>
      <div class="lk-stress-ctrl">
        <span class="lk-stress-lbl">${isZh ? '营收压力测试' : 'Rev Stress'}</span>
        <button type="button" class="lk-mini-chip ${pctDisplay === 50 ? 'is-warn' : ''}" data-lk-stress="0.5">-50%</button>
        <input id="lkStressSlider" class="lk-range-sm" type="range" min="50" max="150" step="1" value="${pctDisplay}" aria-label="Revenue Stress Ratio"/>
        <button type="button" class="lk-mini-chip ${pctDisplay === 100 ? 'is-active' : ''}" data-lk-stress="1.0">100%</button>
        <button type="button" class="lk-mini-chip ${pctDisplay === 150 ? 'is-active' : ''}" data-lk-stress="1.5">150%</button>
        <b class="lk-stress-val num ${pctDisplay < 80 ? 'is-warn' : ''}">${pctDisplay}%</b>
      </div>
    </div>

    <div class="lk-svg-wrap" data-lk-amm-svg-wrap="1">
      <svg class="lk-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="lkBuyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#10B981" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#10B981" stop-opacity="0.01"/>
          </linearGradient>
        </defs>

        ${riskZoneSvg}

        <!-- Grid lines -->
        ${yTicks
          .map((p) => {
            const y = yOf(p);
            const isCap = p === 0.9;
            return `
              <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${isCap ? 'rgba(244,63,94,0.28)' : 'var(--line-subtle)'}" ${isCap ? 'stroke-dasharray="4 4"' : ''}/>
              <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${isCap ? 'var(--sell-bright)' : 'var(--ink-muted)'}" font-size="10" font-family="var(--font-mono)">$${Math.round(p * 1000)}</text>`;
          })
          .join('')}

        ${xTicks
          .map((t) => {
            const x = xOf(t);
            return `
              <line x1="${x.toFixed(1)}" y1="${topY}" x2="${x.toFixed(1)}" y2="${curveBotY}" stroke="var(--line-subtle)"/>
              <text x="${x.toFixed(1)}" y="${curveBotY + 14}" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">${t}m</text>`;
          })
          .join('')}

        <!-- Curves -->
        <path d="${buyFill}" fill="url(#lkBuyGrad)"/>
        <path d="${spreadArea}" fill="rgba(244,63,94,0.06)"/>
        <path d="${buyLine}" fill="none" stroke="var(--buy-bright)" stroke-width="2.2" stroke-linecap="round"/>
        <path d="${sellLine}" fill="none" stroke="var(--sell-bright)" stroke-width="1.7" stroke-dasharray="5 3.5" stroke-linecap="round"/>

        <!-- Baseline Ghost Anchor when stressed -->
        ${
          isStressed
            ? `<line x1="${baseX.toFixed(1)}" y1="${baseBuyY.toFixed(1)}" x2="${curX.toFixed(1)}" y2="${curBuyY.toFixed(1)}" stroke="var(--warn)" stroke-width="1.4" stroke-dasharray="3 3"/>
               <circle cx="${baseX.toFixed(1)}" cy="${baseBuyY.toFixed(1)}" r="4.5" fill="var(--bg-void)" stroke="var(--ink-muted)" stroke-width="1.6"/>
               <text x="${baseX.toFixed(1)}" y="${(baseBuyY - 9).toFixed(1)}" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">100% (${pr.baseT}m)</text>`
            : ''
        }

        <!-- Active Marker -->
        <line x1="${curX.toFixed(1)}" y1="${curBuyY.toFixed(1)}" x2="${curX.toFixed(1)}" y2="${curveBotY}" stroke="rgba(16,185,129,0.35)" stroke-dasharray="2 3"/>
        <circle cx="${curX.toFixed(1)}" cy="${curBuyY.toFixed(1)}" r="9" fill="rgba(16,185,129,0.18)"/>
        <circle cx="${curX.toFixed(1)}" cy="${curBuyY.toFixed(1)}" r="4.8" fill="var(--buy-bright)" stroke="var(--bg-void)" stroke-width="1.8"/>
        <circle cx="${curX.toFixed(1)}" cy="${curSellY.toFixed(1)}" r="4" fill="var(--sell-bright)" stroke="var(--bg-void)" stroke-width="1.5"/>

        <!-- Active Quote Callout -->
        <rect x="${labelSideX.toFixed(1)}" y="${clamp(curBuyY - 22, topY + 2, curveBotY - 46).toFixed(1)}" width="144" height="40" rx="6" fill="var(--bg-elevated)" stroke="var(--buy-border)"/>
        <text x="${(labelSideX + 8).toFixed(1)}" y="${(clamp(curBuyY - 22, topY + 2, curveBotY - 46) + 15).toFixed(1)}" fill="var(--buy-bright)" font-size="11" font-weight="800" font-family="var(--font-mono)">Buy ${fmtUsd(pr.buyPer1000)} (+${pr.yieldPct}%)</text>
        <text x="${(labelSideX + 8).toFixed(1)}" y="${(clamp(curBuyY - 22, topY + 2, curveBotY - 46) + 31).toFixed(1)}" fill="var(--sell-bright)" font-size="10.5" font-weight="700" font-family="var(--font-mono)">Sell ${fmtUsd(pr.sellPer1000)} · ${pr.t}m</text>

        ${calcOverlaySvg}
        ${hoverSvg}

        <!-- Sub-chart divider & label -->
        <text x="${padL}" y="${barTop - 9}" fill="var(--ink-muted)" font-size="10" font-weight="600">${isZh ? `未来 12 个月 10% 抽成回款（月均 ${fmtUsd(pr.m)} · 淡绿为回本后缓冲期）` : `12-Month 10% Revenue Sweep (${fmtUsd(pr.m)}/mo)`}</text>
        <line x1="${padL}" y1="${barBot}" x2="${W - padR}" y2="${barBot}" stroke="var(--line-default)"/>
        ${barsSvg}
      </svg>
    </div>

    <div class="lk-chart-legend">
      <span><i class="lk-ldot" style="background:var(--buy-bright)"></i>Buy = qᵗ</span>
      <span><i class="lk-ldot" style="background:var(--sell-bright)"></i>Sell = min(0.90, q²ᵗ)</span>
      <span><i class="lk-ldot" style="background:var(--a2a)"></i>${isZh ? 'Loka 前 20% 首损保护 · 85% 立即到账 + 15% 45天结清' : 'Loka 20% First-Loss · 85% Instant + 15% 45d'}</span>
    </div>`;
}

/**
 * 2. PRE-IPO 3-LAYER LIQUIDITY DEPTH + LIVE OTC/MM ARBITRAGE CORRIDOR SVG
 */
function renderPreipoChart(pool, state) {
  const isZh = state.lang === 'zh';
  const snap = computePreipoSnapshot(pool, state.preipoOtcShockBps);
  const W = 760;
  const H = 266;

  // Left: Cumulative 3-Layer Orderbook Depth (x: 42..498, y: 28..224)
  const leftX = 42;
  const rightX = 496;
  const midX = (leftX + rightX) / 2;
  const topY = 28;
  const botY = 224;
  const depthH = botY - topY;
  const maxCum = snap.totalDepthUsd * 0.62;

  const yD = (v) => botY - clamp(v / maxCum, 0.04, 1) * (depthH - 12);
  // Bid side steps (Left of midX): MM + Exchange + Seller Base Pool (>= $500K locked)
  const b1 = snap.mmArbUsd * 0.45;
  const b2 = b1 + snap.exchangePoolUsd * 0.7;
  const b3 = b2 + snap.sellerBaseUsd * 0.55;
  const bidSteps = [
    [midX - 8, botY],
    [midX - 8, yD(b1 * 0.5)],
    [midX - 48, yD(b1 * 0.5)],
    [midX - 48, yD(b1)],
    [midX - 102, yD(b1)],
    [midX - 102, yD(b2)],
    [midX - 165, yD(b2)],
    [midX - 165, yD(b3)],
    [leftX, yD(b3)],
  ];
  const bidLine = bidSteps.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const bidArea = `${bidLine} L${leftX},${botY} Z`;

  // Ask side steps (Right of midX)
  const a1 = snap.mmArbUsd * 0.55;
  const a2 = a1 + snap.exchangePoolUsd * 0.65;
  const a3 = a2 + snap.sellerBaseUsd * 0.45;
  const askSteps = [
    [midX + 8, botY],
    [midX + 8, yD(a1 * 0.48)],
    [midX + 52, yD(a1 * 0.48)],
    [midX + 52, yD(a1)],
    [midX + 108, yD(a1)],
    [midX + 108, yD(a2)],
    [midX + 168, yD(a2)],
    [midX + 168, yD(a3)],
    [rightX, yD(a3)],
  ];
  const askLine = askSteps.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const askArea = `${askLine} L${rightX},${botY} Z`;

  // 3-layer stack bar at bottom of depth chart
  const w1 = Math.round((snap.sellerBaseUsd / snap.totalDepthUsd) * 100);
  const w2 = Math.round((snap.exchangePoolUsd / snap.totalDepthUsd) * 100);
  const w3 = Math.max(0, 100 - w1 - w2);

  // Right Panel: Live MM Arbitrage Corridor (x: 520..742)
  const basisSign = snap.otcBasisBps >= 0 ? '+' : '';
  const arbColor = snap.arbTriggered ? 'var(--warn)' : 'var(--a2a-cyan)';

  return `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <span class="lk-stage-title">${esc(snap.name)} · ${isZh ? '三层真底池深度 & MM 搬砖走廊' : '3-Layer Pool Depth & MM Arb Corridor'}</span>
        <span class="lk-tag is-buy">✓ ${isZh ? `票方底池 ${fmtCompact(snap.sellerBaseUsd)} (≥$500K)` : `Seller Base ${fmtCompact(snap.sellerBaseUsd)}`}</span>
        <span class="lk-tag is-a2a">${isZh ? '二期架构演示' : 'Phase 2 Pool Demo'}</span>
      </div>
      <div class="lk-stress-ctrl">
        <button type="button" class="lk-mini-chip ${snap.arbTriggered ? 'is-warn' : ''}" data-lk-otc-shock="1">
          ${snap.arbTriggered ? (isZh ? '⚡ MM 正在用 AIUSD 拉平价差…' : '⚡ MM Arbitraging Spread…') : (isZh ? '模拟外部 OTC +45bps 偏离' : 'Sim OTC +45bps Shock')}
        </button>
      </div>
    </div>

    <div class="lk-svg-wrap">
      <svg class="lk-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="lkBidGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#10B981" stop-opacity="0.30"/>
            <stop offset="100%" stop-color="#10B981" stop-opacity="0.03"/>
          </linearGradient>
          <linearGradient id="lkAskGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.26"/>
            <stop offset="100%" stop-color="#38BDF8" stop-opacity="0.03"/>
          </linearGradient>
        </defs>

        <!-- Depth frame -->
        <line x1="${leftX}" y1="${botY}" x2="${rightX}" y2="${botY}" stroke="var(--line-default)"/>
        <line x1="${midX}" y1="${topY}" x2="${midX}" y2="${botY}" stroke="var(--line-strong)" stroke-dasharray="3 3"/>

        <path d="${bidArea}" fill="url(#lkBidGrad)"/>
        <path d="${bidLine}" fill="none" stroke="var(--buy-bright)" stroke-width="2"/>
        <path d="${askArea}" fill="url(#lkAskGrad)"/>
        <path d="${askLine}" fill="none" stroke="var(--a2a-cyan)" stroke-width="2"/>

        <!-- Mid price pill -->
        <rect x="${midX - 52}" y="${topY - 2}" width="104" height="22" rx="5" fill="var(--bg-elevated)" stroke="var(--line-strong)"/>
        <text x="${midX}" y="${topY + 13}" text-anchor="middle" fill="var(--ink-primary)" font-size="10.5" font-weight="800" font-family="var(--font-mono)">Spread ${snap.bidAskBps} bps</text>

        <!-- Depth Axis Labels -->
        <text x="${leftX}" y="${botY + 16}" fill="var(--buy-bright)" font-size="10" font-family="var(--font-mono)">Bid · $${snap.sellPrice.toFixed(2)}</text>
        <text x="${midX}" y="${botY + 16}" text-anchor="middle" fill="var(--ink-muted)" font-size="10" font-family="var(--font-mono)">Mid $${snap.midPrice.toFixed(2)}</text>
        <text x="${rightX}" y="${botY + 16}" text-anchor="end" fill="var(--a2a-cyan)" font-size="10" font-family="var(--font-mono)">Ask · $${snap.buyPrice.toFixed(2)}</text>

        <!-- Layer Callouts on Depth -->
        <text x="${leftX + 8}" y="${topY + 16}" fill="var(--buy-bright)" font-size="10" font-weight="700">${isZh ? `总池深度 ${fmtCompact(snap.totalDepthUsd)} AIUSD` : `Total Depth ${fmtCompact(snap.totalDepthUsd)}`}</text>
        <text x="${leftX + 8}" y="${topY + 32}" fill="var(--ink-muted)" font-size="9.5">${isZh ? `票方锁仓 ${w1}% · Loka ${w2}% · 三方 MM ${w3}%` : `Seller ${w1}% · Loka ${w2}% · 3P MM ${w3}%`}</text>

        <!-- Right Box: Live MM Arbitrage Corridor -->
        <rect x="520" y="20" width="222" height="226" rx="10" fill="var(--bg-elevated)" stroke="${snap.arbTriggered ? 'var(--warn-border)' : 'var(--line-default)'}"/>
        <text x="536" y="42" fill="var(--ink-primary)" font-size="11.5" font-weight="800">${isZh ? '第三方 MM · AIUSD 搬砖天平' : '3P MM · AIUSD Arb Monitor'}</text>
        <text x="536" y="57" fill="var(--ink-muted)" font-size="9.5">${isZh ? '站内外价差超过阈值自动套利拉平' : 'Auto-tightens spread against OTC'}</text>

        <!-- Node A: Loka Pool -->
        <rect x="536" y="72" width="190" height="44" rx="7" fill="var(--bg-void)" stroke="var(--buy-border)"/>
        <text x="546" y="89" fill="var(--ink-muted)" font-size="9.5">${isZh ? 'Loka 站内 Buy 报价' : 'Loka Pool Buy'}</text>
        <text x="546" y="107" fill="var(--buy-bright)" font-size="15" font-weight="800" font-family="var(--font-mono)">$${snap.buyPrice.toFixed(2)}</text>
        <text x="716" y="105" text-anchor="end" fill="var(--ink-secondary)" font-size="9.5" font-family="var(--font-mono)">AIUSD</text>

        <!-- Animated Arbitrage Arrow -->
        <line x1="631" y1="120" x2="631" y2="156" stroke="${arbColor}" stroke-width="2" stroke-dasharray="4 4" class="lk-flow-dash"/>
        <rect x="572" y="128" width="118" height="20" rx="10" fill="var(--bg-panel)" stroke="${arbColor}"/>
        <text x="631" y="141.5" text-anchor="middle" fill="${arbColor}" font-size="10" font-weight="800" font-family="var(--font-mono)">Basis ${basisSign}${snap.otcBasisBps} bps</text>

        <!-- Node B: External OTC -->
        <rect x="536" y="160" width="190" height="44" rx="7" fill="var(--bg-void)" stroke="${snap.arbTriggered ? 'var(--warn-border)' : 'var(--line-strong)'}"/>
        <text x="546" y="177" fill="var(--ink-muted)" font-size="9.5">${isZh ? '外部场外券商参考 (OTC)' : 'External OTC Benchmark'}</text>
        <text x="546" y="195" fill="${snap.arbTriggered ? 'var(--warn)' : 'var(--ink-primary)'}" font-size="15" font-weight="800" font-family="var(--font-mono)">$${snap.effOtcRef.toFixed(2)}</text>
        <text x="716" y="193" text-anchor="end" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">${snap.discountPct}</text>

        <text x="536" y="226" fill="${snap.arbTriggered ? 'var(--warn)' : 'var(--a2a)'}" font-size="10" font-weight="700">
          ${snap.arbTriggered ? (isZh ? '⚡ 触发 AIUSD 搬砖买盘 · 0.9s 内拉平' : '⚡ AIUSD Arb Bot Active · Re-pegging') : (isZh ? '● 价差健康 · 24/7 双边流动性在线' : '● Spread Tight · 24/7 Liquidity Live')}
        </text>
      </svg>
    </div>

    <div class="lk-chart-legend">
      <span><i class="lk-ldot" style="background:var(--buy)"></i>${isZh ? `票方自带底池 ${fmtCompact(snap.sellerBaseUsd)} (≥$500K 硬锁防假货)` : `Seller Pool ${fmtCompact(snap.sellerBaseUsd)}`}</span>
      <span><i class="lk-ldot" style="background:var(--a2a)"></i>${isZh ? `Loka 底池 ${fmtCompact(snap.exchangePoolUsd)}` : `Exchange Pool ${fmtCompact(snap.exchangePoolUsd)}`}</span>
      <span><i class="lk-ldot" style="background:var(--a2a-cyan)"></i>${isZh ? `三方 MM 搬砖 ${fmtCompact(snap.mmArbUsd)}` : `3P MM Arb ${fmtCompact(snap.mmArbUsd)}`}</span>
    </div>`;
}

/**
 * 3. AGENT VAULT BIG-DEAL AGGREGATION RING + PRIVACY TOPOLOGY + 4-STEP TRACK
 */
function renderVaultChart(vault, state) {
  const isZh = state.lang === 'zh';
  const snap = computeVaultSnapshot(
    vault,
    state.vaultContributions[vault.id],
    state.vaultSimActivity[vault.id]
  );
  const W = 760;
  const H = 266;

  const r = 74;
  const circ = 2 * Math.PI * r;
  const baseRatio = clamp(vault.filledUsd / vault.targetUsd, 0, 1);
  const userRatio = clamp(snap.userUsd / vault.targetUsd, 0, 1 - baseRatio);
  const simRatio = clamp(snap.extraUsd / vault.targetUsd, 0, 1 - baseRatio - userRatio);

  const baseDash = (baseRatio * circ).toFixed(1);
  const userDash = (userRatio * circ).toFixed(1);
  const simDash = (simRatio * circ).toFixed(1);
  const userOffset = (-baseRatio * circ).toFixed(1);
  const simOffset = (-(baseRatio + userRatio) * circ).toFixed(1);

  // Orbit nodes around Vault Core (cx=505, cy=108)
  const coreX = 505;
  const coreY = 104;
  const nodes = [
    { a: -145, d: 118, type: 'tg', label: 'TG #JP-04' },
    { a: -100, d: 92, type: 'tg', label: 'TG #KR-12' },
    { a: -50, d: 112, type: 'oc', label: '0x9a..2e' },
    { a: -8, d: 132, type: 'oc', label: 'Codex MCP' },
    { a: 32, d: 116, type: 'tg', label: 'TG #SG-09' },
    { a: 78, d: 90, type: 'oc', label: 'Vault MM' },
    { a: 135, d: 114, type: 'tg', label: 'TG #KR-03' },
    { a: 175, d: 126, type: snap.userUsd > 0 ? 'you' : 'oc', label: snap.userUsd > 0 ? (isZh ? '你的分身' : 'Your Twin') : '0x4f..8b' },
  ];
  const topoSvg = nodes
    .map((n) => {
      const rad = (n.a * Math.PI) / 180;
      const nx = coreX + Math.cos(rad) * n.d;
      const ny = coreY + Math.sin(rad) * (n.d * 0.68);
      const col = n.type === 'you' ? '#34D399' : n.type === 'tg' ? '#38BDF8' : '#14B8A6';
      return `
        <line x1="${nx.toFixed(1)}" y1="${ny.toFixed(1)}" x2="${coreX}" y2="${coreY}" stroke="${col}" stroke-opacity="0.35" stroke-width="1.4" stroke-dasharray="4 4" class="lk-flow-dash"/>
        <circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="${n.type === 'you' ? 6 : 4.5}" fill="${col}"/>
        <text x="${nx.toFixed(1)}" y="${(ny - 9).toFixed(1)}" text-anchor="middle" fill="${col}" font-size="9.5" font-weight="700" font-family="var(--font-mono)">${esc(n.label)}</text>`;
    })
    .join('');

  const steps = isZh
    ? ['① 隐身档案匹配', '② 双分身模拟锁价', `③ Agent 聚合 ${snap.progressPct}%`, snap.readyToSettle ? '④ 满额待交割 ✓' : '④ 托管自动清算']
    : ['① Secret Gist', '② Twin Price Lock', `③ Agent Fill ${snap.progressPct}%`, snap.readyToSettle ? '④ Ready to Settle ✓' : '④ Escrow Settlement'];
  const activeStep = snap.readyToSettle ? 3 : 2;

  return `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <span class="lk-stage-title">${esc(isZh ? snap.nameZh : snap.nameEn)}</span>
        <span class="lk-tag is-a2a">🔒 ${isZh ? `盲态哈希 ${snap.blindHash}` : `Blind ${snap.blindHash}`}</span>
        <span class="lk-tag is-buy">${snap.totalAgents} Agents (TG ${snap.tgAgents} · ${isZh ? '链上' : 'On-Chain'} ${snap.onchainAgents})</span>
      </div>
      <div class="lk-stress-ctrl">
        <button type="button" class="lk-mini-chip" data-lk-vault-pulse="1">${isZh ? '+ 模拟 Agent 实时跟单' : '+ Sim Agent Fill'}</button>
      </div>
    </div>

    <div class="lk-svg-wrap">
      <svg class="lk-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
        <!-- Left Radial Ring -->
        <g transform="translate(152,106)">
          <circle r="${r}" fill="none" stroke="var(--line-default)" stroke-width="14"/>
          <circle r="${r}" fill="none" stroke="#0D9488" stroke-width="14" stroke-dasharray="${baseDash} ${circ.toFixed(1)}" transform="rotate(-90)" stroke-linecap="butt"/>
          ${
            snap.userUsd > 0
              ? `<circle r="${r}" fill="none" stroke="#34D399" stroke-width="14" stroke-dasharray="${userDash} ${circ.toFixed(1)}" stroke-dashoffset="${userOffset}" transform="rotate(-90)"/>`
              : ''
          }
          ${
            snap.extraUsd > 0
              ? `<circle r="${r}" fill="none" stroke="#38BDF8" stroke-width="14" stroke-dasharray="${simDash} ${circ.toFixed(1)}" stroke-dashoffset="${simOffset}" transform="rotate(-90)"/>`
              : ''
          }
          <text y="-6" text-anchor="middle" fill="var(--ink-primary)" font-size="24" font-weight="800" font-family="var(--font-mono)">${snap.progressPct}%</text>
          <text y="14" text-anchor="middle" fill="var(--buy-bright)" font-size="11.5" font-weight="700" font-family="var(--font-mono)">${fmtCompact(snap.filledUsd)} / ${fmtCompact(snap.targetUsd)}</text>
          <text y="31" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">${isZh ? `剩余 ${fmtCompact(snap.remainingUsd)}` : `Left ${fmtCompact(snap.remainingUsd)}`}</text>
        </g>

        <!-- Right Agent Swarm Topology -->
        ${topoSvg}
        <g transform="translate(${coreX},${coreY})">
          <polygon points="0,-28 25,-14 25,14 0,28 -25,14 -25,-14" fill="var(--bg-elevated)" stroke="var(--buy-bright)" stroke-width="2"/>
          <text y="-2" text-anchor="middle" fill="var(--buy-bright)" font-size="10.5" font-weight="800">VAULT</text>
          <text y="11" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5" font-family="var(--font-mono)">${esc(snap.estReturnPct)}</text>
        </g>

        <!-- Bottom 4-Step Private Deal Track -->
        <line x1="68" y1="226" x2="692" y2="226" stroke="var(--line-default)" stroke-width="2"/>
        <line x1="68" y1="226" x2="${68 + (activeStep / 3) * 624}" y2="226" stroke="var(--buy-bright)" stroke-width="2"/>
        ${steps
          .map((lbl, idx) => {
            const sx = 68 + (idx / 3) * 624;
            const done = idx < activeStep;
            const curr = idx === activeStep;
            return `
              <circle cx="${sx}" cy="226" r="${curr ? 7 : 5}" fill="${done || curr ? 'var(--buy-bright)' : 'var(--bg-elevated)'}" stroke="${done || curr ? 'var(--buy-bright)' : 'var(--line-strong)'}" stroke-width="2"/>
              <text x="${sx}" y="249" text-anchor="middle" fill="${curr ? 'var(--buy-bright)' : done ? 'var(--ink-secondary)' : 'var(--ink-muted)'}" font-size="10.5" font-weight="${curr ? '800' : '600'}">${esc(lbl)}</text>`;
          })
          .join('')}
      </svg>
    </div>

    <div class="lk-chart-legend">
      <span><i class="lk-ldot" style="background:#0D9488"></i>${isZh ? '初始聚合资金' : 'Base Pool'}</span>
      <span><i class="lk-ldot" style="background:#38BDF8"></i>${isZh ? `Telegram Agent (${snap.tgAgents})` : `TG Agents (${snap.tgAgents})`}</span>
      <span><i class="lk-ldot" style="background:#34D399"></i>${isZh ? '你的跟投份额 · 成交前隐匿双方身份' : 'Your Allocation · Identities Masked'}</span>
    </div>`;
}

/**
 * 4. AIUSD-MCP LIVE CONSOLE + JP/KR LOCAL NODE 40%-50% YIELD CURVE
 */
function renderMcpAndNodeStage(node, state) {
  const isZh = state.lang === 'zh';
  const calc = computeNodeYield(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct);

  // Build SVG for 40% / 45% / 50% monthly node yield across $1M..$20M
  const W = 380;
  const H = 205;
  const padL = 46;
  const padR = 16;
  const topY = 18;
  const botY = 172;
  const maxY = computeNodeYield(20_000_000, state.nodeFeeRateModel, 50).monthlyNodePayout;

  const xV = (v) => padL + ((v - 1_000_000) / 19_000_000) * (W - padL - padR);
  const yP = (p) => botY - (p / Math.max(1, maxY)) * (botY - topY);

  const lineFor = (tier) => {
    const p1 = computeNodeYield(1_000_000, state.nodeFeeRateModel, tier).monthlyNodePayout;
    const p2 = computeNodeYield(20_000_000, state.nodeFeeRateModel, tier).monthlyNodePayout;
    return `M${xV(1_000_000).toFixed(1)},${yP(p1).toFixed(1)} L${xV(20_000_000).toFixed(1)},${yP(p2).toFixed(1)}`;
  };

  const curX = xV(calc.volumeUsd);
  const curY = yP(calc.monthlyNodePayout);

  const logsHtml = state.mcpLogs.length
    ? state.mcpLogs
        .slice(0, 4)
        .map(
          (log) => `
          <div class="lk-term-entry">
            <div class="lk-term-meta">
              <span class="lk-term-fn">${esc(log.tool)}</span>
              <span class="num">${esc(log.ts)} · ${log.latencyMs}ms · <b style="color:var(--buy-bright)">200 OK</b></span>
            </div>
            <pre class="lk-term-json">${esc(JSON.stringify(log.response, null, 2))}</pre>
          </div>`
        )
        .join('')
    : `<div class="lk-term-empty">${isZh ? '点击上方任意 MCP 工具，实时查看 JSON-RPC 2.0 返回并可同步写入演示持仓。' : 'Click any MCP tool above to execute live JSON-RPC 2.0 calls.'}</div>`;

  return `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <span class="lk-stage-title">${isZh ? 'AIUSD-MCP 实时控制台 & 本地节点收益曲线' : 'AIUSD-MCP Live Console & Node Yield Curve'}</span>
        <span class="lk-tag is-a2a">${isZh ? '适配：分身 · Codex · Telegram' : 'Twin · Codex · Telegram'}</span>
      </div>
      <div class="lk-stress-ctrl">
        <label class="lk-inline-toggle">
          <input type="checkbox" id="lkMcpSyncPos" ${state.mcpSyncToPortfolio ? 'checked' : ''}/>
          <span>${isZh ? '下单同步进持仓' : 'Sync to Portfolio'}</span>
        </label>
        <button type="button" class="lk-mini-chip" data-lk-copy-mcp="1">${isZh ? '复制 mcp.json' : 'Copy mcp.json'}</button>
      </div>
    </div>

    <div class="lk-mcp-split">
      <!-- Left: Live MCP JSON-RPC Console -->
      <div class="lk-mcp-console">
        <div class="lk-mcp-btns">
          <button type="button" class="lk-mcp-btn" data-lk-mcp="aiusd_balance">aiusd_balance()</button>
          <button type="button" class="lk-mcp-btn" data-lk-mcp="aiusd_quote">aiusd_quote()</button>
          <button type="button" class="lk-mcp-btn is-hi" data-lk-mcp="aiusd_trade">aiusd_trade()</button>
          <button type="button" class="lk-mcp-btn" data-lk-mcp="aiusd_settle">aiusd_settle()</button>
        </div>
        <div class="lk-term-body" id="lkMcpTermBody">${logsHtml}</div>
      </div>

      <!-- Right: Node 40%/45%/50% Yield Curve -->
      <div class="lk-node-chart-box">
        <div class="lk-node-chart-head">
          <span>${esc(isZh ? node.nameZh : node.nameEn)}</span>
          <div class="lk-fee-switch">
            <button type="button" class="lk-mini-chip ${state.nodeFeeRateModel === 'blended' ? 'is-active' : ''}" data-lk-feemodel="blended">1.2% ${isZh ? '池费' : 'Pool'}</button>
            <button type="button" class="lk-mini-chip ${state.nodeFeeRateModel === 'debt_desk' ? 'is-active' : ''}" data-lk-feemodel="debt_desk">3.0% ${isZh ? '债台' : 'Desk'}</button>
          </div>
        </div>
        <svg class="lk-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
          ${[0.25, 0.5, 0.75, 1]
            .map((f) => {
              const y = yP(maxY * f);
              return `
                <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--line-subtle)"/>
                <text x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="9" font-family="var(--font-mono)">${fmtCompact(maxY * f)}</text>`;
            })
            .join('')}
          ${[1, 5, 10, 15, 20]
            .map((m) => `<text x="${xV(m * 1_000_000).toFixed(1)}" y="${botY + 14}" text-anchor="middle" fill="var(--ink-muted)" font-size="9" font-family="var(--font-mono)">$${m}M</text>`)
            .join('')}

          <path d="${lineFor(40)}" fill="none" stroke="var(--ink-muted)" stroke-width="${calc.tierPct === 40 ? 2.4 : 1.3}" stroke-dasharray="4 3"/>
          <path d="${lineFor(45)}" fill="none" stroke="var(--a2a)" stroke-width="${calc.tierPct === 45 ? 2.4 : 1.5}"/>
          <path d="${lineFor(50)}" fill="none" stroke="var(--buy-bright)" stroke-width="${calc.tierPct === 50 ? 2.6 : 1.6}"/>

          <line x1="${curX.toFixed(1)}" y1="${topY}" x2="${curX.toFixed(1)}" y2="${botY}" stroke="var(--buy-border)" stroke-dasharray="3 3"/>
          <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="5" fill="var(--buy-bright)" stroke="var(--bg-void)" stroke-width="1.8"/>
          <rect x="${clamp(curX - 66, padL + 2, W - 138).toFixed(1)}" y="${clamp(curY - 28, 4, botY - 34).toFixed(1)}" width="132" height="22" rx="5" fill="var(--bg-elevated)" stroke="var(--buy-border)"/>
          <text x="${clamp(curX, padL + 68, W - 72).toFixed(1)}" y="${(clamp(curY - 28, 4, botY - 34) + 14.5).toFixed(1)}" text-anchor="middle" fill="var(--buy-bright)" font-size="10.5" font-weight="800" font-family="var(--font-mono)">${fmtUsd(calc.monthlyNodePayout)}/mo (${calc.tierPct}%)</text>
        </svg>
        <div class="lk-node-chart-foot">
          <span>${isZh ? '40% / 45% / 50% 协议费激励档位' : '40% / 45% / 50% Protocol Fee Incentive'}</span>
          <b style="color:var(--buy-bright)">${isZh ? 'Gas $0.00 全额补贴' : '100% Gas Rebated'}</b>
        </div>
      </div>
    </div>`;
}

/* === web/match-v11/copilot.js === */
// Loka V11 Actionable AI Copilot, MCP JSON-RPC Simulator & Live A2A Tape Engine


const MCP_CONFIG_SNIPPET = JSON.stringify(
  {
    mcpServers: {
      'loka-aiusd': {
        command: 'npx',
        args: ['-y', '@loka/aiusd-mcp-server'],
        env: {
          LOKA_MCP_ENDPOINT: 'https://exchange.loka.cash/api/mcp',
          LOKA_AGENT_TOKEN: '<YOUR_LOKA_AGENT_TOKEN>',
          LOKA_SETTLEMENT_ASSET: 'AIUSD',
        },
      },
    },
  },
  null,
  2
);

function nowTimeStr() {
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((v) => String(v).padStart(2, '0')).join(':');
}

function buildInitialTape(projects, lang = 'zh') {
  const isZh = lang === 'zh';
  const top1 = projects[0] || { domain: 'pingo.ai', name: 'Pingo', mrr: 200000 };
  const top2 = projects[1] || { domain: 'sembly.ai', name: 'Sembly AI', mrr: 143000 };
  const pr1 = computePoolPricing(top1, 1.0);
  const pr2 = computePoolPricing(top2, 1.0);
  return [
    {
      id: 't-init-1',
      ts: nowTimeStr(),
      channel: 'TG',
      side: 'buy',
      market: 'amm',
      targetId: top1.domain,
      assetName: top1.name,
      actorBlind: 'TG Agent #KR-08',
      txHash: shortHash('init1'),
      amountUsd: 5000,
      priceLabel: `${pr1.buyRate.toFixed(3)}`,
      summaryZh: `TG Agent #KR-08 · Buy ${top1.name} $5,000 @ ${pr1.buyRate.toFixed(3)} · Gas $0`,
      summaryEn: `TG Agent #KR-08 · Buy ${top1.name} $5,000 @ ${pr1.buyRate.toFixed(3)} · Gas $0`,
      isUser: false,
    },
    {
      id: 't-init-2',
      ts: nowTimeStr(),
      channel: 'MM',
      side: 'arb',
      market: 'preipo',
      targetId: 'preipo-databricks',
      assetName: 'Databricks · Pre-IPO',
      actorBlind: '3P MM Bot #03',
      txHash: shortHash('init2'),
      amountUsd: 45000,
      priceLabel: '18 bps',
      summaryZh: '3P MM Bot · 搬砖 Databricks $45,000 (点差 18bps) · AIUSD',
      summaryEn: '3P MM Bot · Arb Databricks $45,000 (18bps) · AIUSD',
      isUser: false,
    },
    {
      id: 't-init-3',
      ts: nowTimeStr(),
      channel: 'VAULT',
      side: 'join',
      market: 'vault',
      targetId: 'vault-gpu-02',
      assetName: 'H200/B200 算力大单 #02',
      actorBlind: 'On-Chain #9a2f',
      txHash: shortHash('init3'),
      amountUsd: 25000,
      priceLabel: '70%',
      summaryZh: '链上 Agent #9a2f · 跟投算力大单 #02 +$25,000 · 盲态托管',
      summaryEn: 'On-Chain #9a2f · Joined GPU Vault #02 +$25,000 · Blind',
      isUser: false,
    },
    {
      id: 't-init-4',
      ts: nowTimeStr(),
      channel: 'MCP',
      side: 'buy',
      market: 'amm',
      targetId: top2.domain,
      assetName: top2.name,
      actorBlind: 'Codex MCP #JP-14',
      txHash: shortHash('init4'),
      amountUsd: 10000,
      priceLabel: `${pr2.buyRate.toFixed(3)}`,
      summaryZh: `Codex MCP #JP-14 · Buy ${top2.name} $10,000 @ ${pr2.buyRate.toFixed(3)} · T+0`,
      summaryEn: `Codex MCP #JP-14 · Buy ${top2.name} $10,000 @ ${pr2.buyRate.toFixed(3)} · T+0`,
      isUser: false,
    },
    {
      id: 't-init-5',
      ts: nowTimeStr(),
      channel: 'NODE',
      side: 'settle',
      market: 'mcp',
      targetId: 'jp-tokyo',
      assetName: isZh ? '东京本地节点' : 'Tokyo Local Node',
      actorBlind: 'Tokyo Node · T+0',
      txHash: shortHash('init5'),
      amountUsd: 312,
      priceLabel: '45%',
      summaryZh: '东京节点 · 协议费激励实时入账 +$312 AIUSD · Gas $0',
      summaryEn: 'Tokyo Node · Protocol Incentive Settled +$312 AIUSD',
      isUser: false,
    },
  ];
}

function generateLiveTapeEvent(projects, seq) {
  const roll = seq % 4;
  const ts = nowTimeStr();
  if (roll === 0 && projects.length) {
    const co = projects[seq % Math.min(projects.length, 6)];
    const pr = computePoolPricing(co, 1.0);
    const amt = [2000, 5000, 10000, 15000][seq % 4];
    const side = seq % 5 === 0 ? 'sell' : 'buy';
    const actor = seq % 2 === 0 ? `TG Agent #KR-${10 + (seq % 19)}` : `Codex MCP #JP-${10 + (seq % 15)}`;
    const rate = side === 'buy' ? pr.buyRate.toFixed(3) : pr.sellRate.toFixed(3);
    return {
      id: `t-live-${Date.now()}-${seq}`,
      ts,
      channel: seq % 2 === 0 ? 'TG' : 'MCP',
      side,
      market: 'amm',
      targetId: co.domain,
      assetName: co.name,
      actorBlind: actor,
      txHash: shortHash(`amm:${seq}:${Date.now()}`),
      amountUsd: amt,
      priceLabel: rate,
      summaryZh: `${actor} · ${side === 'buy' ? 'Buy' : 'Sell'} ${co.name} ${fmtUsd(amt)} @ ${rate} · Gas $0`,
      summaryEn: `${actor} · ${side === 'buy' ? 'Buy' : 'Sell'} ${co.name} ${fmtUsd(amt)} @ ${rate} · Gas $0`,
      isUser: false,
    };
  }
  if (roll === 1) {
    const p = PREIPO_POOLS[seq % PREIPO_POOLS.length];
    const snap = computePreipoSnapshot(p, 0);
    const amt = [20000, 35000, 50000][seq % 3];
    return {
      id: `t-live-${Date.now()}-${seq}`,
      ts,
      channel: 'MM',
      side: 'arb',
      market: 'preipo',
      targetId: p.id,
      assetName: p.name,
      actorBlind: `3P MM Bot #0${(seq % 5) + 1}`,
      txHash: shortHash(`mm:${seq}:${Date.now()}`),
      amountUsd: amt,
      priceLabel: `${snap.bidAskBps} bps`,
      summaryZh: `3P MM Bot · AIUSD 搬砖 ${p.name.split(' · ')[0]} ${fmtUsd(amt)} (点差 ${snap.bidAskBps}bps)`,
      summaryEn: `3P MM Bot · AIUSD Arb ${p.name.split(' · ')[0]} ${fmtUsd(amt)} (${snap.bidAskBps}bps)`,
      isUser: false,
    };
  }
  if (roll === 2) {
    const v = AGENT_VAULTS[seq % AGENT_VAULTS.length];
    const amt = [10000, 25000, 40000][seq % 3];
    const actor = seq % 2 === 0 ? `TG Agent #SG-0${(seq % 9) + 1}` : `On-Chain #${shortHash('oc' + seq).slice(2, 6)}`;
    return {
      id: `t-live-${Date.now()}-${seq}`,
      ts,
      channel: 'VAULT',
      side: 'join',
      market: 'vault',
      targetId: v.id,
      assetName: v.nameZh,
      actorBlind: actor,
      txHash: shortHash(`vlt:${seq}:${Date.now()}`),
      amountUsd: amt,
      priceLabel: v.estReturnPct,
      summaryZh: `${actor} · 机枪池跟单 ${v.code} +${fmtUsd(amt)} AIUSD · 隐私托管`,
      summaryEn: `${actor} · Vault ${v.code} +${fmtUsd(amt)} AIUSD · Blind Escrow`,
      isUser: false,
    };
  }
  const n = LOCAL_NODES[seq % LOCAL_NODES.length];
  const amt = [180, 340, 520, 890][seq % 4];
  return {
    id: `t-live-${Date.now()}-${seq}`,
    ts,
    channel: 'NODE',
    side: 'settle',
    market: 'mcp',
    targetId: n.id,
    assetName: n.nameZh,
    actorBlind: `${n.code} Local Node`,
    txHash: shortHash(`nd:${seq}:${Date.now()}`),
    amountUsd: amt,
    priceLabel: `${n.tierPct}%`,
    summaryZh: `${n.nameZh.split(' · ')[0]} · 协议费激励入账 +${fmtUsd(amt)} AIUSD · T+0`,
    summaryEn: `${n.nameEn.split(' · ')[0]} · Protocol Incentive +${fmtUsd(amt)} AIUSD · T+0`,
    isUser: false,
  };
}

/**
 * Deterministic JSON-RPC 2.0 response builder for AIUSD-MCP console
 */
function buildMcpRpcPayload(toolName, state, helpers) {
  const co = helpers.getSelectedAmm();
  const pr = co ? computePoolPricing(co, state.stressRatio) : null;
  const preipo = helpers.getSelectedPreipo();
  const preSnap = computePreipoSnapshot(preipo, state.preipoOtcShockBps);
  const node = helpers.getSelectedNode();
  const nodeCalc = computeNodeYield(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct);
  const rpcId = `req_${Date.now().toString(36).slice(-5)}`;
  const latencyMs = 14 + (Date.now() % 29);

  if (toolName === 'aiusd_balance') {
    const posValue = state.positions.reduce((acc, p) => acc + Number(p.costBasisUsd || 0), 0);
    return {
      latencyMs,
      request: { jsonrpc: '2.0', id: rpcId, method: 'tools/call', params: { name: 'aiusd_balance', arguments: { asset: 'AIUSD' } } },
      response: {
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          mode: 'DEMO_SIMULATED',
          asset: 'AIUSD',
          available_balance: Number(state.wallet.aiusdBalance.toFixed(2)),
          deployed_positions_cost: Number(posValue.toFixed(2)),
          gas_rebate_tier: '100% SUBSIDIZED ($0.00)',
          total_gas_saved_usd: Number(state.wallet.gasRebateSavedUsd.toFixed(2)),
          connected_runtimes: ['Loka Twin', 'Codex MCP', 'Telegram Bot'],
        },
      },
    };
  }

  if (toolName === 'aiusd_quote') {
    return {
      latencyMs,
      request: {
        jsonrpc: '2.0',
        id: rpcId,
        method: 'tools/call',
        params: { name: 'aiusd_quote', arguments: { amm_asset: co?.domain || 'pingo.ai', preipo_pool: preSnap.id } },
      },
      response: {
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          mode: 'DEMO_SIMULATED',
          amm_pool: co && pr
            ? {
                asset: co.name,
                formula: `0.99^${pr.t}`,
                buy_per_1000_aiusd: pr.buyPer1000,
                sell_per_1000_aiusd: pr.sellPer1000,
                risk_gate: pr.riskState,
              }
            : null,
          preipo_pool: {
            asset: preSnap.name,
            seller_base_pool_usd: preSnap.sellerBaseUsd,
            buy_price_aiusd: preSnap.buyPrice,
            sell_price_aiusd: preSnap.sellPrice,
            spread_bps: preSnap.bidAskBps,
          },
        },
      },
    };
  }

  if (toolName === 'aiusd_trade') {
    const face = 1000;
    const pay = pr ? pr.buyPer1000 : 904;
    return {
      latencyMs,
      request: {
        jsonrpc: '2.0',
        id: rpcId,
        method: 'tools/call',
        params: {
          name: 'aiusd_trade',
          arguments: { side: 'buy', market: 'amm', asset: co?.domain || 'pingo.ai', face_value_aiusd: face, privacy_zkp: true },
        },
      },
      response: {
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          mode: 'DEMO_SIMULATED',
          status: 'EXECUTED_SIMULATION',
          asset: co?.name || 'Pingo',
          side: 'BUY',
          face_value_aiusd: face,
          paid_aiusd: pay,
          net_expected_gain_aiusd: face - pay,
          gas_fee_aiusd: 0,
          privacy_proof: shortHash(`mcp:${Date.now()}`),
          synced_to_portfolio: Boolean(state.mcpSyncToPortfolio),
        },
      },
    };
  }

  // aiusd_settle
  return {
    latencyMs,
    request: {
      jsonrpc: '2.0',
      id: rpcId,
      method: 'tools/call',
      params: { name: 'aiusd_settle', arguments: { local_node_id: node.id, fee_model: state.nodeFeeRateModel } },
    },
    response: {
      jsonrpc: '2.0',
      id: rpcId,
      result: {
        mode: 'DEMO_SIMULATED',
        local_node_id: node.id,
        region: node.region,
        monthly_volume_usd: nodeCalc.volumeUsd,
        protocol_fee_rate: nodeCalc.feeRateLabel,
        node_tier_pct: nodeCalc.tierPct,
        monthly_node_incentive_aiusd: nodeCalc.monthlyNodePayout,
        user_gas_rebate: '100% ($0.00)',
        settlement_rail: 'AIUSD T+0',
      },
    },
  };
}

/**
 * Actionable AI Copilot Intent Engine (never returns useless generic FAQ walls)
 */
function buildCopilotReply(rawText, state, helpers) {
  const isZh = state.lang === 'zh';
  const text = String(rawText || '').trim();
  const lower = text.toLowerCase();

  // Extract budget number (supports "2万", "$10k", "5000", etc.)
  let budget = null;
  const wanMatch = text.match(/(\d+(?:\.\d+)?)\s*万/);
  const kMatch = text.match(/\$?\s*(\d+(?:\.\d+)?)\s*[kK]\b/);
  const numMatch = text.match(/\$?\s*(\d{3,7}(?:,\d{3})*)/);
  if (wanMatch) budget = Math.round(parseFloat(wanMatch[1]) * 10000);
  else if (kMatch) budget = Math.round(parseFloat(kMatch[1]) * 1000);
  else if (numMatch) budget = Math.round(parseFloat(numMatch[1].replace(/,/g, '')));

  // 1. Stress test trigger
  if (lower.includes('腰斩') || lower.includes('减半') || lower.includes('-50') || lower.includes('stress')) {
    return {
      text: isZh
        ? '已为你把主图营收压力滑块调至 50%（模拟公司月收腰斩）。你可以直接看到曲线上 Buy / Sell 报价自动向右下滑动，且触发了 AI 异常保护带。'
        : 'Shifted the live revenue stress slider to 50% (-50% revenue shock). Watch the P = qᵗ curve automatically re-price and trigger the AI risk pause band.',
      effect: { type: 'stress', value: 0.5 },
      actions: [
        { label: isZh ? '恢复 100% 正常营收' : 'Reset to 100% Revenue', type: 'stress', value: 1.0 },
      ],
    };
  }
  if (lower.includes('恢复') || lower.includes('正常') || lower.includes('reset')) {
    return {
      text: isZh ? '已恢复 100% 正常核验营收水平，Buy / Sell 曲线已回到基准点。' : 'Restored 100% verified baseline revenue on the live curve.',
      effect: { type: 'stress', value: 1.0 },
    };
  }

  // 2. Formula verifier (inline editable + overlay on chart)
  if (lower.includes('公式') || lower.includes('复算') || lower.includes('q^t') || lower.includes('p=') || lower.includes('formula') || lower.includes('verify')) {
    return {
      text: isZh
        ? '透明定价公式只有一行：Buy = 0.99ᵗ，Sell = min(0.90, Buy²)，其中 t = 未收总额 U ÷ 月抽成 m。改下面任意数字即可实时复算，并可把验算点直接叠加到主图曲线上：'
        : 'One transparent formula: Buy = 0.99ᵗ and Sell = min(0.90, Buy²), where t = U / m. Edit below and toggle chart overlay to verify directly on the curve:',
      widget: 'formula_calc',
    };
  }

  // 3. Direct Trade Preparation (e.g. "买 $5000 Pingo" or "Sell MoltSets")
  const matchedCompany = state.projects.find(
    (p) => lower.includes(p.name.toLowerCase()) || lower.includes(p.domain.split('.')[0])
  );
  if (matchedCompany && (lower.includes('buy') || lower.includes('sell') || lower.includes('买') || lower.includes('卖') || budget)) {
    const side = lower.includes('sell') || lower.includes('卖') ? 'sell' : 'buy';
    const face = budget ? Math.max(100, budget) : 5000;
    const pr = computePoolPricing(matchedCompany, state.stressRatio);
    const pay = Math.round(face * pr.buyRate);
    return {
      text: isZh
        ? `已为你备好 ${matchedCompany.name} 的 ${side === 'buy' ? 'Buy' : 'Sell'} 交易单（未自动扣款，确认后执行）：面值 ${fmtUsd(face)}，${side === 'buy' ? `需付 ${fmtUsd(pay)} AIUSD（到期净赚 +${fmtUsd(face - pay)}）` : `立即可提 ${fmtUsd(Math.round(face * pr.sellRate * 0.85))} AIUSD`}，Gas 费 $0。`
        : `Prepared ${side.toUpperCase()} ticket for ${matchedCompany.name} (${fmtUsd(face)} face value, Gas $0). Review and load into the execution ticket:`,
      effect: { type: 'prefill_amm', domain: matchedCompany.domain, side, faceValue: face },
      actions: [
        {
          label: isZh ? `载入右侧 ${side === 'buy' ? 'Buy' : 'Sell'} 下单框 →` : `Load ${side.toUpperCase()} Ticket →`,
          type: 'prefill_amm',
          domain: matchedCompany.domain,
          side,
          faceValue: face,
        },
      ],
    };
  }

  // 4. Pre-IPO comparison or mechanism
  if (lower.includes('pre-ipo') || lower.includes('preipo') || lower.includes('底池') || lower.includes('50万') || lower.includes('500k') || lower.includes('搬砖') || lower.includes('spacex') || lower.includes('databricks') || lower.includes('stripe')) {
    const rows = PREIPO_POOLS.map((p) => {
      const s = computePreipoSnapshot(p, state.preipoOtcShockBps);
      return {
        id: s.id,
        name: s.name,
        sellerBase: fmtCompact(s.sellerBaseUsd),
        totalDepth: fmtCompact(s.totalDepthUsd),
        buy: `$${s.buyPrice.toFixed(2)}`,
        spread: `${s.bidAskBps} bps`,
      };
    });
    return {
      text: isZh
        ? 'Pre-IPO 防假货 & 做深度靠三层真资金：① 票方先锁 ≥$50 万底池过滤空气中介；② Loka 同步配底池；③ 第三方 MM 用 AIUSD 实时搬砖拉平站内外价差（点差 12–25 bps）：'
        : 'Pre-IPO 3-layer defense: ≥$500K seller base pool + Loka co-pool + 3P MM arbitrage in AIUSD (12–25 bps live spread):',
      widget: 'preipo_compare',
      rows,
      actions: [
        { label: isZh ? '切换到 Pre-IPO 底池视图' : 'Switch to Pre-IPO Pools', type: 'market', value: 'preipo' },
        { label: isZh ? '模拟 OTC +45bps 看 MM 搬砖' : 'Sim OTC Shock +45bps', type: 'otc_shock' },
      ],
    };
  }

  // 5. Agent Vaults / Big deals / Telegram & On-chain
  if (lower.includes('机枪池') || lower.includes('大单') || lower.includes('vault') || lower.includes('telegram') || lower.includes('分身') || lower.includes('隐私')) {
    const snaps = AGENT_VAULTS.map((v) =>
      computeVaultSnapshot(v, state.vaultContributions[v.id], state.vaultSimActivity[v.id])
    );
    return {
      text: isZh
        ? '百万级非标大单无需拉群扯皮：双方 AI 分身先在隐身状态下模拟锁价，再由 Telegram + 链上 Agent 自动拼单凑齐 AIUSD 资金并合约托管交割。当前 3 个机枪池进度：'
        : 'For $1M+ private deals, AI Twins lock pricing blind, then Telegram & on-chain agents auto-fill liquidity:',
      widget: 'vault_list',
      rows: snaps.map((s) => ({
        id: s.id,
        name: isZh ? s.nameZh : s.nameEn,
        filled: `${fmtCompact(s.filledUsd)} / ${fmtCompact(s.targetUsd)} (${s.progressPct}%)`,
        agents: `${s.totalAgents} Agents`,
        yieldStr: s.estReturnPct,
      })),
      actions: [
        { label: isZh ? '切换到 Agent 机枪池' : 'Open Agent Vaults', type: 'market', value: 'vault' },
      ],
    };
  }

  // 6. AIUSD-MCP & JP/KR Local Nodes
  if (lower.includes('mcp') || lower.includes('codex') || lower.includes('节点') || lower.includes('日韩') || lower.includes('日本') || lower.includes('韩国') || lower.includes('aiusd') || lower.includes('node')) {
    const nodeCalc = computeNodeYield(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct);
    return {
      text: isZh
        ? `AIUSD 已封装为标准 MCP 工具（适配分身 / Codex / Telegram），任何 Agent 都能直接查价、下单与 T+0 清分。日韩本地节点享有 40%–50% 协议费激励，按当前 ${fmtCompact(nodeCalc.volumeUsd)} 月量（${nodeCalc.feeRateLabel} 费率 · ${nodeCalc.tierPct}% 档位）预计月收益 ${fmtUsd(nodeCalc.monthlyNodePayout)} AIUSD，且早期社区用户 Gas 费 100% 补贴（$0.00）。`
        : `AIUSD-MCP lets Twins, Codex & Telegram agents quote, trade, and settle natively. JP/KR local nodes receive 40%–50% protocol fee incentives (est. ${fmtUsd(nodeCalc.monthlyNodePayout)}/mo at ${fmtCompact(nodeCalc.volumeUsd)} volume) with $0 net Gas for users.`,
      actions: [
        { label: isZh ? '打开 MCP 控制台 & 节点收益图' : 'Open MCP & Node Console', type: 'market', value: 'mcp' },
        { label: isZh ? '立刻试跑 aiusd_trade()' : 'Run aiusd_trade() Live', type: 'run_mcp', value: 'aiusd_trade' },
      ],
    };
  }

  // 7. Default: Budget / Best AMM Allocation Recommendation (Top 3 Live Pools)
  const deployBudget = budget ? Math.max(1000, budget) : 10000;
  const ranked = state.projects
    .slice(0, 12)
    .map((co) => {
      const pr = computePoolPricing(co, state.stressRatio);
      const faceEst = Math.round(deployBudget / pr.buyRate);
      const netProfit = faceEst - deployBudget;
      return { co, pr, faceEst, netProfit };
    })
    .sort((a, b) => b.co.mrr - a.co.mrr)
    .slice(0, 3);

  return {
    text: isZh
      ? `按当前 ${Math.round(state.stressRatio * 100)}% 营收口径与 ${fmtUsd(deployBudget)} AIUSD 预算，已从真实核验池筛选出月收最稳、回款最清晰的 Top 3 标的（点击直接载入右侧 Buy 下单框）：`
      : `Top 3 verified cashflow pools for ${fmtUsd(deployBudget)} AIUSD at ${Math.round(state.stressRatio * 100)}% revenue baseline (click any row to load into Buy ticket):`,
    widget: 'amm_top3',
    budget: deployBudget,
    rows: ranked.map((r) => ({
      domain: r.co.domain,
      name: r.co.name,
      mrr: fmtCompact(r.pr.rev30d) + '/mo',
      t: `${r.pr.t}m`,
      buyPer1000: fmtUsd(r.pr.buyPer1000),
      faceEst: r.faceEst,
      netProfit: fmtUsd(r.netProfit),
    })),
  };
}

/* === web/match-v11/main.js === */
// Loka V11 — World-Class A2A Privacy Exchange Terminal
// Partitioned incremental DOM engine + Complete Buy/Positions/Sell/45d-Holdback Ledger + Live A2A Tape + Actionable Copilot


const STORAGE_KEY = 'loka_a2a_v11_state';

function loadPersisted() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.schemaVersion !== 11) return null;
    return parsed;
  } catch {
    return null;
  }
}

const persisted = loadPersisted();

const state = {
  schemaVersion: 11,
  theme: persisted?.theme === 'light' ? 'light' : 'dark',
  lang: persisted?.lang === 'en' ? 'en' : 'zh',
  market: ['amm', 'preipo', 'vault', 'mcp'].includes(persisted?.market) ? persisted.market : 'amm',
  side: 'buy',
  zkpPrivate: true,
  orderMode: 'market', // 'market' | 'twin_limit'
  vaultChannel: 'direct',
  dataSource: 'LOADING',
  signedIn: false,

  wallet: {
    aiusdBalance: Number.isFinite(persisted?.wallet?.aiusdBalance) ? persisted.wallet.aiusdBalance : 50000,
    gasRebateSavedUsd: Number.isFinite(persisted?.wallet?.gasRebateSavedUsd) ? persisted.wallet.gasRebateSavedUsd : 14.8,
  },
  positions: Array.isArray(persisted?.positions) ? persisted.positions : [],
  pendingHoldbacks: Array.isArray(persisted?.pendingHoldbacks) ? persisted.pendingHoldbacks : [],
  orders: Array.isArray(persisted?.orders) ? persisted.orders : [],
  vaultContributions: persisted?.vaultContributions && typeof persisted.vaultContributions === 'object' ? persisted.vaultContributions : {},
  vaultSimActivity: {},

  projects: [],
  boardQuery: '',
  sortBy: 'rev', // 'rev' | 'yield' | 'depth'
  selectedAmmDomain: null,
  selectedPreipoId: PREIPO_POOLS[0].id,
  selectedVaultId: AGENT_VAULTS[0].id,
  selectedNodeId: LOCAL_NODES[0].id,

  stressRatio: 1.0,
  hoverAmmT: null,
  preipoOtcShockBps: 0,
  faceValue: 5000,
  preipoQtyUsd: 5000,
  vaultAmtUsd: 10000,
  nodeVolUsd: 5000000,
  nodeFeeRateModel: 'blended',
  nodeAllocPct: 45,

  benchTab: 'copilot', // 'copilot' | 'tape' | 'portfolio'
  portfolioSubTab: 'positions', // 'positions' | 'holdbacks' | 'orders'
  tapeViewMode: 'blind', // 'blind' | 'hash'
  tapePaused: false,
  tapeEvents: [],
  tapeSeq: 1,

  mcpLogs: [],
  mcpSyncToPortfolio: true,

  messages: [],
  calcU: 200000,
  calcM: 20000,
  calcQ: 0.99,
  calcOverlayEnabled: false,
};

function savePersisted() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 11,
        theme: state.theme,
        lang: state.lang,
        market: state.market,
        wallet: state.wallet,
        positions: state.positions,
        pendingHoldbacks: state.pendingHoldbacks,
        orders: state.orders.slice(0, 60),
        vaultContributions: state.vaultContributions,
      })
    );
  } catch {
    // Ignore quota errors in private browsing
  }
}

// Helpers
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
  return LOCAL_NODES.find((n) => n.id === state.selectedNodeId) || LOCAL_NODES[0];
}

const helpers = { getSelectedAmm, getSelectedPreipo, getSelectedVault, getSelectedNode };

function syncCalcFromAmm() {
  const co = getSelectedAmm();
  if (!co) return;
  const pr = computePoolPricing(co, state.stressRatio);
  state.calcU = pr.U;
  state.calcM = pr.m;
  state.calcQ = pr.q;
}

function showToast(msg, variant = 'ok') {
  const host = document.getElementById('lkToastHost');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `lk-toast ${variant === 'warn' ? 'is-warn' : ''}`;
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function pushTapeEvent(ev) {
  state.tapeEvents.unshift(ev);
  if (state.tapeEvents.length > 36) state.tapeEvents.length = 36;
  patchTape();
  if (state.benchTab === 'tape') patchBenchBody();
}

// Apply theme immediately
function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
}

// Load real /api/discovery + session check (graceful fallback, zero 401 console errors)
async function loadMarketData() {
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
  } else {
    state.projects = SEED_FALLBACK_ASSETS.map((item, idx) => normalizeDiscoveryProject(item, idx)).filter(Boolean);
    state.dataSource = 'DEMO_SEED_FALLBACK';
  }

  state.signedIn = Boolean(acctRes.status === 'fulfilled' && acctRes.value?.user_id);
  if (!state.selectedAmmDomain && state.projects.length) {
    state.selectedAmmDomain = state.projects[0].domain;
  }
  syncCalcFromAmm();
  state.tapeEvents = buildInitialTape(state.projects, state.lang);

  // Seed initial welcome Copilot card
  if (state.messages.length === 0) {
    const isZh = state.lang === 'zh';
    state.messages.push({
      role: 'ai',
      text: isZh
        ? '欢迎进入 Loka A2A 隐私交易终端。左侧可随时切换真实核验标的，上方可拖动滑块实测 P = qᵗ 压力定价，右侧可直接 Buy / Sell 并实时追踪持仓与 45 天锁定期。输入预算或点击下方快捷指令即可调用副驾驶。'
        : 'Welcome to Loka A2A Privacy Terminal. Pick any verified market on the left, drag the live stress slider on the curve above, or execute Buy / Sell on the right with full portfolio tracking.',
    });
  }
}

/* ============================================================
 * PARTITIONED RENDERERS (ZERO FULL-PAGE TEARDOWN)
 * ============================================================ */

function mountShell() {
  const root = document.getElementById('match-root');
  if (!root) return;
  root.innerHTML = `
    <div class="lk-shell">
      <header class="lk-topbar" id="lkTopbar"></header>
      <div class="lk-tape-bar" id="lkTapeBar"></div>
      <main class="lk-terminal">
        <aside class="lk-col" id="lkWatchlistCol">
          <div class="lk-wl-head">
            <div class="lk-wl-search-wrap">
              <input id="lkSearchInput" class="lk-wl-search" type="text" autocomplete="off" />
              <span class="lk-wl-kbd">/</span>
            </div>
            <div class="lk-wl-sorts" id="lkWlSorts"></div>
          </div>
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
    </div>
    <div class="lk-toast-host" id="lkToastHost"></div>`;
}

function patchTopbar() {
  const el = document.getElementById('lkTopbar');
  if (!el) return;
  const isZh = state.lang === 'zh';
  const tabs = [
    ['amm', isZh ? 'AMM 现金流' : 'AMM Pools'],
    ['preipo', isZh ? 'Pre-IPO 底池' : 'Pre-IPO'],
    ['vault', isZh ? 'Agent 机枪池' : 'Agent Vaults'],
    ['mcp', isZh ? 'AIUSD · 节点' : 'AIUSD · MCP'],
  ];

  el.innerHTML = `
    <div class="lk-top-left">
      <a class="lk-brand" href="/" title="Loka Exchange Home">
        <span class="lk-brand-mark">L</span>
        <span>LOKA</span>
        <span class="lk-brand-badge">A2A</span>
      </a>
      <nav class="lk-nav-tabs" aria-label="Markets">
        ${tabs
          .map(
            ([id, label]) =>
              `<button type="button" class="lk-nav-tab ${state.market === id ? 'is-active' : ''}" data-lk-market="${id}">${label}</button>`
          )
          .join('')}
      </nav>
    </div>
    <div class="lk-top-right">
      <span class="lk-zkp-pill"><i class="lk-pulse-dot"></i>${isZh ? 'ZKP 隐私在线' : 'ZKP Private'}</span>
      <button type="button" class="lk-wallet-pill num" data-lk-faucet="1" title="${isZh ? '点击领取 +$25,000 演示 AIUSD' : 'Click to mint +$25,000 demo AIUSD'}">
        <span>${fmtUsd(state.wallet.aiusdBalance)} AIUSD</span>
        <span class="lk-wallet-gas">· Gas $0</span>
      </button>
      <button type="button" class="lk-icon-btn" data-lk-theme="1" title="${isZh ? '切换明暗主题' : 'Toggle theme'}">${state.theme === 'dark' ? '☀' : '☾'}</button>
      <button type="button" class="lk-icon-btn" data-lk-lang="1">${isZh ? 'EN' : '中文'}</button>
      <button type="button" class="lk-icon-btn is-primary" data-lk-signin="1">${state.signedIn ? (isZh ? '已登录' : 'Signed In') : (isZh ? '登录' : 'Sign In')}</button>
    </div>`;
}

function patchTape() {
  const el = document.getElementById('lkTapeBar');
  if (!el) return;
  const isZh = state.lang === 'zh';
  el.innerHTML = `
    <div class="lk-tape-head">
      <i class="lk-pulse-dot"></i>
      <span>LIVE A2A</span>
      <span style="color:var(--ink-muted);font-weight:600;">${isZh ? `已省 Gas ${fmtUsd(state.wallet.gasRebateSavedUsd, 2)}` : `Gas Saved ${fmtUsd(state.wallet.gasRebateSavedUsd, 2)}`}</span>
    </div>
    <div class="lk-tape-stream">
      ${state.tapeEvents
        .slice(0, 10)
        .map(
          (ev) => `
          <button type="button" class="lk-tape-chip ${ev.isUser ? 'is-user' : ''}" data-lk-tape-jump="${esc(ev.market)}|${esc(ev.targetId)}">
            <span class="lk-tape-badge">${esc(ev.channel)}</span>
            <span>${esc(isZh ? ev.summaryZh : ev.summaryEn)}</span>
          </button>`
        )
        .join('')}
    </div>
    <button type="button" class="lk-tape-ctrl" data-lk-tape-toggle="1">${state.tapePaused ? '▶ Resume' : '❚❚ Live'}</button>`;
}

function patchWatchlistHeader() {
  const input = document.getElementById('lkSearchInput');
  const sortsEl = document.getElementById('lkWlSorts');
  const isZh = state.lang === 'zh';
  if (input) {
    input.placeholder =
      state.market === 'amm'
        ? isZh
          ? '搜索已核验公司…'
          : 'Search verified pools…'
        : state.market === 'preipo'
          ? isZh
            ? '搜索 Pre-IPO 标的…'
            : 'Search Pre-IPO pools…'
          : state.market === 'vault'
            ? isZh
              ? '搜索机枪池大单…'
              : 'Search Agent vaults…'
            : isZh
              ? '搜索日韩/亚太节点…'
              : 'Search local nodes…';
  }
  if (!sortsEl) return;

  if (state.market === 'amm') {
    sortsEl.innerHTML = `
      <span class="lk-wl-count num">${state.projects.length} ${isZh ? '实时池' : 'Pools'} · ${state.dataSource === 'LIVE_DISCOVERY' ? 'Live' : 'Seed'}</span>
      <div class="lk-sort-group">
        <button type="button" class="lk-sort-btn ${state.sortBy === 'rev' ? 'is-active' : ''}" data-lk-sort="rev">${isZh ? '营收' : 'Rev'}</button>
        <button type="button" class="lk-sort-btn ${state.sortBy === 'yield' ? 'is-active' : ''}" data-lk-sort="yield">${isZh ? '收益' : 'Yield'}</button>
        <button type="button" class="lk-sort-btn ${state.sortBy === 'depth' ? 'is-active' : ''}" data-lk-sort="depth">${isZh ? '深度' : 'Depth'}</button>
      </div>`;
  } else if (state.market === 'preipo') {
    sortsEl.innerHTML = `<span class="lk-wl-count">${isZh ? '4 支三层真底池 · 强制 ≥$500K' : '4 Pools · ≥$500K Base Gate'}</span>`;
  } else if (state.market === 'vault') {
    sortsEl.innerHTML = `<span class="lk-wl-count">${isZh ? '3 支隐私拼单池 · TG & 链上' : '3 Blind Vaults · TG & On-Chain'}</span>`;
  } else {
    sortsEl.innerHTML = `<span class="lk-wl-count">${isZh ? '4 个区域节点 · 40%–50% 激励' : '4 Regional Nodes · 40%-50%'}</span>`;
  }
}

function patchWatchlistList() {
  const listEl = document.getElementById('lkWlList');
  const footEl = document.getElementById('lkWlFoot');
  if (!listEl) return;
  const isZh = state.lang === 'zh';
  const q = state.boardQuery.trim().toLowerCase();

  if (state.market === 'amm') {
    const items = state.projects
      .filter((p) => !q || `${p.name} ${p.domain} ${p.category}`.toLowerCase().includes(q))
      .map((p) => ({ p, pr: computePoolPricing(p, state.stressRatio) }));

    if (state.sortBy === 'yield') items.sort((a, b) => b.pr.yieldPct - a.pr.yieldPct);
    else if (state.sortBy === 'depth') items.sort((a, b) => b.pr.poolDepthUsd - a.pr.poolDepthUsd);
    else items.sort((a, b) => b.pr.rev30d - a.pr.rev30d);

    listEl.innerHTML = items.length
      ? items
          .map(({ p, pr }) => {
            const isSel = p.domain === state.selectedAmmDomain;
            return `
              <div class="lk-wl-row ${isSel ? 'is-selected' : ''}" data-lk-pick-amm="${esc(p.domain)}">
                <div class="lk-wl-co">
                  <span class="lk-ico-sm" style="background:${p.bg};color:${p.fg};">${esc(p.code)}</span>
                  <div style="min-width:0;">
                    <div class="lk-wl-name">${esc(p.name)}</div>
                    <div class="lk-wl-sub num">${fmtCompact(pr.rev30d)}/mo · ${pr.t}m</div>
                  </div>
                </div>
                ${renderSparkline(p.spark, (p.growth ?? 1) >= 0)}
                <div class="lk-wl-right">
                  <div class="lk-wl-px num">${fmtUsd(pr.buyPer1000)}</div>
                  <div class="lk-wl-meta num">+${pr.yieldPct}%</div>
                </div>
              </div>`;
          })
          .join('')
      : `<div class="lk-empty-box">${isZh ? '未找到匹配公司' : 'No matching assets'}</div>`;
  } else if (state.market === 'preipo') {
    const items = PREIPO_POOLS.filter((p) => !q || `${p.name} ${p.sector}`.toLowerCase().includes(q));
    listEl.innerHTML = items
      .map((p) => {
        const s = computePreipoSnapshot(p, state.preipoOtcShockBps);
        const isSel = p.id === state.selectedPreipoId;
        return `
          <div class="lk-wl-row ${isSel ? 'is-selected' : ''}" data-lk-pick-preipo="${esc(p.id)}">
            <div class="lk-wl-co">
              <span class="lk-ico-sm" style="background:${p.bg};color:${p.fg};">${esc(p.code)}</span>
              <div style="min-width:0;">
                <div class="lk-wl-name">${esc(p.name)}</div>
                <div class="lk-wl-sub num">${isZh ? '底池' : 'Base'} ${fmtCompact(s.sellerBaseUsd)} · ${s.bidAskBps}bps</div>
              </div>
            </div>
            ${renderSparkline(p.spark, true)}
            <div class="lk-wl-right">
              <div class="lk-wl-px num">$${s.buyPrice.toFixed(2)}</div>
              <div class="lk-wl-meta num">${esc(s.discountPct)}</div>
            </div>
          </div>`;
      })
      .join('');
  } else if (state.market === 'vault') {
    const items = AGENT_VAULTS.filter((v) => !q || `${v.nameZh} ${v.nameEn}`.toLowerCase().includes(q));
    listEl.innerHTML = items
      .map((v) => {
        const s = computeVaultSnapshot(v, state.vaultContributions[v.id], state.vaultSimActivity[v.id]);
        const isSel = v.id === state.selectedVaultId;
        return `
          <div class="lk-wl-row ${isSel ? 'is-selected' : ''}" data-lk-pick-vault="${esc(v.id)}">
            <div class="lk-wl-co">
              <span class="lk-ico-sm" style="background:${v.bg};color:${v.fg};">${esc(v.code)}</span>
              <div style="min-width:0;">
                <div class="lk-wl-name">${esc(isZh ? v.nameZh : v.nameEn)}</div>
                <div class="lk-wl-sub num">${fmtCompact(s.filledUsd)}/${fmtCompact(s.targetUsd)} · ${s.totalAgents} Agents</div>
              </div>
            </div>
            ${renderSparkline(v.spark, true)}
            <div class="lk-wl-right">
              <div class="lk-wl-px num">${s.progressPct}%</div>
              <div class="lk-wl-meta num">${esc(v.estReturnPct)}</div>
            </div>
          </div>`;
      })
      .join('');
  } else {
    const items = LOCAL_NODES.filter((n) => !q || `${n.nameZh} ${n.nameEn} ${n.region}`.toLowerCase().includes(q));
    listEl.innerHTML = items
      .map((n) => {
        const isSel = n.id === state.selectedNodeId;
        return `
          <div class="lk-wl-row ${isSel ? 'is-selected' : ''}" data-lk-pick-node="${esc(n.id)}">
            <div class="lk-wl-co">
              <span class="lk-ico-sm" style="background:${n.bg};color:${n.fg};">${esc(n.code)}</span>
              <div style="min-width:0;">
                <div class="lk-wl-name">${esc(isZh ? n.nameZh : n.nameEn)}</div>
                <div class="lk-wl-sub">${esc(n.region)} · ${esc(isZh ? n.statusZh : n.statusEn)}</div>
              </div>
            </div>
            ${renderSparkline(n.spark, true)}
            <div class="lk-wl-right">
              <div class="lk-wl-px num">${n.tierPct}%</div>
              <div class="lk-wl-meta num">${fmtCompact(n.volumeUsd)}</div>
            </div>
          </div>`;
      })
      .join('');
  }

  if (footEl) {
    footEl.innerHTML = `
      <span class="num">${isZh ? '24h 撮合 $4.82M' : '24h Vol $4.82M'}</span>
      <span class="num" style="color:var(--buy-bright);">● 184 Agents</span>`;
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
        <span class="lk-ico-md" style="background:${co.bg};color:${co.fg};">${esc(co.code)}</span>
        <div>
          <div class="lk-ah-name">${esc(co.name)} <span class="lk-ah-sub">· ${esc(co.category)}</span></div>
          <div class="lk-ah-badges">
            <span class="lk-tag is-buy">✓ ${isZh ? 'Stripe/银行核验' : 'Verified Rev'}</span>
            <span class="lk-tag is-a2a">🔒 ${isZh ? '隐私托管' : 'Blind Escrow'}</span>
          </div>
        </div>
      </div>
      <div class="lk-ah-kpis">
        <div class="lk-kpi"><span class="k">${isZh ? 'Buy (每 $1,000)' : 'Buy / $1,000'}</span><span class="v num is-buy">${fmtUsd(pr.buyPer1000)}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? 'Sell (每 $1,000)' : 'Sell / $1,000'}</span><span class="v num is-sell">${fmtUsd(pr.sellPer1000)}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '有效月营收' : 'Eff. 30d Rev'}</span><span class="v num ${pr.ratio < 0.8 ? 'is-warn' : ''}">${fmtCompact(pr.rev30d)}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '预计回款周期' : 'Est. Payback'}</span><span class="v num">${pr.t} ${isZh ? '个月' : 'mo'}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '到期净收益率' : 'Net Return'}</span><span class="v num is-buy">+${pr.yieldPct}%</span></div>
      </div>`;
    return;
  }

  if (state.market === 'preipo') {
    const p = computePreipoSnapshot(getSelectedPreipo(), state.preipoOtcShockBps);
    el.innerHTML = `
      <div class="lk-ah-left">
        <span class="lk-ico-md" style="background:${p.bg};color:${p.fg};">${esc(p.code)}</span>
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
        <div class="lk-kpi"><span class="k">${isZh ? '买卖点差' : 'Spread'}</span><span class="v num">${p.bidAskBps} bps</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '总池深度' : 'Total Depth'}</span><span class="v num">${fmtCompact(p.totalDepthUsd)}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '较上轮折价' : 'Discount'}</span><span class="v num is-buy">${esc(p.discountPct)}</span></div>
      </div>`;
    return;
  }

  if (state.market === 'vault') {
    const v = computeVaultSnapshot(getSelectedVault(), state.vaultContributions[state.selectedVaultId], state.vaultSimActivity[state.selectedVaultId]);
    el.innerHTML = `
      <div class="lk-ah-left">
        <span class="lk-ico-md" style="background:${v.bg};color:${v.fg};">${esc(v.code)}</span>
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
  const calc = computeNodeYield(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct);
  el.innerHTML = `
    <div class="lk-ah-left">
      <span class="lk-ico-md" style="background:${node.bg};color:${node.fg};">${esc(node.code)}</span>
      <div>
        <div class="lk-ah-name">${esc(isZh ? node.nameZh : node.nameEn)}</div>
        <div class="lk-ah-badges">
          <span class="lk-tag is-a2a">AIUSD-MCP Open Spec</span>
          <span class="lk-tag is-buy">${isZh ? 'Gas $0.00 全额补贴' : '100% Gas Rebate'}</span>
        </div>
      </div>
    </div>
    <div class="lk-ah-kpis">
      <div class="lk-kpi"><span class="k">${isZh ? '模拟月量' : 'Est. Vol'}</span><span class="v num">${fmtCompact(calc.volumeUsd)}</span></div>
      <div class="lk-kpi"><span class="k">${isZh ? '激励档位' : 'Incentive Tier'}</span><span class="v num is-buy">${calc.tierPct}%</span></div>
      <div class="lk-kpi"><span class="k">${isZh ? '预计月收益' : 'Est. Monthly'}</span><span class="v num is-buy">${fmtUsd(calc.monthlyNodePayout)}</span></div>
      <div class="lk-kpi"><span class="k">${isZh ? '预计年化池' : 'Annualized'}</span><span class="v num">${fmtCompact(calc.annualNodePayout)}</span></div>
    </div>`;
}

function patchStage() {
  const el = document.getElementById('lkStage');
  if (!el) return;
  if (state.market === 'amm') {
    const co = getSelectedAmm();
    if (!co) return;
    el.innerHTML = renderAmmChart(co, state);
  } else if (state.market === 'preipo') {
    el.innerHTML = renderPreipoChart(getSelectedPreipo(), state);
  } else if (state.market === 'vault') {
    el.innerHTML = renderVaultChart(getSelectedVault(), state);
  } else {
    el.innerHTML = renderMcpAndNodeStage(getSelectedNode(), state);
  }
}

function patchBenchTabs() {
  const el = document.getElementById('lkBenchTabs');
  if (!el) return;
  const isZh = state.lang === 'zh';
  const posCount = state.positions.length + state.pendingHoldbacks.filter((h) => h.status === 'LOCKED').length;

  let rightSlot = '';
  if (state.benchTab === 'tape') {
    rightSlot = `
      <div class="lk-sort-group">
        <button type="button" class="lk-sort-btn ${state.tapeViewMode === 'blind' ? 'is-active' : ''}" data-lk-tapemode="blind">${isZh ? '隐私脱敏' : 'Blind View'}</button>
        <button type="button" class="lk-sort-btn ${state.tapeViewMode === 'hash' ? 'is-active' : ''}" data-lk-tapemode="hash">${isZh ? '链上哈希核验' : 'Hash Proof'}</button>
      </div>`;
  } else if (state.benchTab === 'portfolio') {
    const lockedCnt = state.pendingHoldbacks.filter((h) => h.status === 'LOCKED').length;
    rightSlot = `
      <div class="lk-sort-group">
        <button type="button" class="lk-sort-btn ${state.portfolioSubTab === 'positions' ? 'is-active' : ''}" data-lk-psub="positions">${isZh ? `持仓 (${state.positions.length})` : `Positions (${state.positions.length})`}</button>
        <button type="button" class="lk-sort-btn ${state.portfolioSubTab === 'holdbacks' ? 'is-active' : ''}" data-lk-psub="holdbacks">${isZh ? `45天锁定 (${lockedCnt})` : `45d Hold (${lockedCnt})`}</button>
        <button type="button" class="lk-sort-btn ${state.portfolioSubTab === 'orders' ? 'is-active' : ''}" data-lk-psub="orders">${isZh ? `成交 (${state.orders.length})` : `Orders (${state.orders.length})`}</button>
      </div>`;
  } else {
    rightSlot = `<span class="lk-ah-sub num">${isZh ? '演示模式 · 不伪造真实托管回执' : 'DEMO_SIMULATED · Honest Sandbox'}</span>`;
  }

  el.innerHTML = `
    <div class="lk-btab-list">
      <button type="button" class="lk-btab ${state.benchTab === 'copilot' ? 'is-active' : ''}" data-lk-btab="copilot">✦ ${isZh ? 'AI 副驾驶' : 'AI Copilot'}</button>
      <button type="button" class="lk-btab ${state.benchTab === 'tape' ? 'is-active' : ''}" data-lk-btab="tape">${isZh ? 'A2A 实时撮合流' : 'A2A Tape'}</button>
      <button type="button" class="lk-btab ${state.benchTab === 'portfolio' ? 'is-active' : ''}" data-lk-btab="portfolio">${isZh ? '我的持仓与成交' : 'Positions & Orders'} <span class="lk-cnt-pill">${posCount}</span></button>
    </div>
    <div>${rightSlot}</div>`;
}

function renderCopilotWidget(msg) {
  const isZh = state.lang === 'zh';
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
                <td style="text-align:right;"><button type="button" class="lk-mini-chip" data-lk-jump-preipo="${esc(r.id)}">${isZh ? '查看 →' : 'View →'}</button></td>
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
  const el = document.getElementById('lkBenchBody');
  if (!el) return;
  const isZh = state.lang === 'zh';

  if (state.benchTab === 'copilot') {
    const pillsByMarket = {
      amm: isZh
        ? ['$10K 最优配置', '复算 P = qᵗ 公式', '模拟营收腰斩', 'Pre-IPO 怎么防假货']
        : ['Best $10K allocation', 'Verify P = q^t formula', 'Sim -50% revenue', 'How Pre-IPO pools work'],
      preipo: isZh
        ? ['对比 SpaceX 和 Databricks 底池', 'MM 如何用 AIUSD 搬砖', '切去 Agent 大单池']
        : ['Compare SpaceX vs Databricks', 'How 3P MM arbitrage works', 'Open Agent Vaults'],
      vault: isZh
        ? ['隐私分身怎么谈价', 'Telegram Agent 怎么跟单', '演练 MCP 自动下单']
        : ['How blind twins lock price', 'How Telegram agents fill vaults', 'Demo MCP trade'],
      mcp: isZh
        ? ['日韩节点激励测算', '演示 aiusd_trade', '$10K 最优配置']
        : ['JP/KR node yield model', 'Demo aiusd_trade', 'Best $10K AMM allocation'],
    }[state.market];

    // Preserve composer if already mounted in copilot mode
    const existingFeed = document.getElementById('lkChatFeed');
    const feedHtml = state.messages
      .map((m) => {
        if (m.role === 'user') {
          return `<div class="lk-msg is-user"><div class="lk-b-user">${esc(m.text)}</div></div>`;
        }
        const actionsHtml = Array.isArray(m.actions) && m.actions.length
          ? `<div class="lk-ai-actions">${m.actions
              .map(
                (a, idx) =>
                  `<button type="button" class="lk-ai-act" data-lk-aiact="${esc(JSON.stringify(a))}" data-idx="${idx}">${esc(a.label)}</button>`
              )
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

    if (existingFeed) {
      existingFeed.innerHTML = feedHtml;
      existingFeed.scrollTop = existingFeed.scrollHeight;
      const pillBar = document.getElementById('lkCmdPills');
      if (pillBar) {
        pillBar.innerHTML = pillsByMarket
          .map((q) => `<button type="button" class="lk-cmd-pill" data-lk-ask="${esc(q)}">${esc(q)}</button>`)
          .join('');
      }
      return;
    }

    el.innerHTML = `
      <div class="lk-chat-feed" id="lkChatFeed">${feedHtml}</div>
      <div class="lk-copilot-foot">
        <div class="lk-cmd-pills" id="lkCmdPills">
          ${pillsByMarket.map((q) => `<button type="button" class="lk-cmd-pill" data-lk-ask="${esc(q)}">${esc(q)}</button>`).join('')}
        </div>
        <form class="lk-cmd-bar" id="lkCopilotForm">
          <input id="lkCopilotInput" class="lk-cmd-input" type="text" placeholder="${isZh ? '输入指令或预算（如：买 $5,000 Pingo / 2万买哪家最稳 / 复算公式）…' : 'Ask or command (e.g. Buy $5,000 Pingo / Best $20K allocation / Verify formula)…'}" />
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

  // PORTFOLIO TAB (Positions / 45d Holdbacks / Orders)
  if (state.portfolioSubTab === 'positions') {
    if (!state.positions.length) {
      el.innerHTML = `<div class="lk-empty-box">${isZh ? '暂无持仓。在右侧下单框点击 <b>Buy</b>（或在 MCP 控制台试跑 <b>aiusd_trade</b>），这里将实时追踪你的成本、即时 Sell 估值与一键平仓。' : 'No open positions yet. Execute a <b>Buy</b> on the right to see live mark-to-market valuation & 1-click Sell.'}</div>`;
      return;
    }
    el.innerHTML = `
      <div class="lk-dense-wrap">
        <table class="lk-dense-tbl">
          <thead>
            <tr>
              <th>${isZh ? '标的' : 'Asset'}</th>
              <th>${isZh ? '市场' : 'Market'}</th>
              <th class="is-r">${isZh ? '持仓面值 / 份数' : 'Size'}</th>
              <th class="is-r">${isZh ? '买入成本' : 'Cost'}</th>
              <th class="is-r">${isZh ? '当前可 Sell / 估值' : 'Mark Value'}</th>
              <th class="is-r">${isZh ? '浮动 / 预计净收益' : 'PnL / Est. Gain'}</th>
              <th class="is-r">${isZh ? '操作' : 'Action'}</th>
            </tr>
          </thead>
          <tbody>
            ${state.positions
              .map((pos) => {
                let markVal = pos.costBasisUsd;
                let pnl = 0;
                let sizeStr = fmtUsd(pos.faceValue);
                let canSell = true;
                if (pos.market === 'amm') {
                  const co = state.projects.find((p) => p.domain === pos.assetId);
                  const pr = computePoolPricing(co || { mrr: 170000 }, state.stressRatio);
                  markVal = Math.round(pos.faceValue * pr.sellRate);
                  pnl = pos.faceValue - pos.costBasisUsd; // expected maturity gain
                } else if (pos.market === 'preipo') {
                  const p = PREIPO_POOLS.find((x) => x.id === pos.assetId);
                  markVal = Math.round(pos.shares * (p ? p.sellPrice : 90));
                  pnl = markVal - pos.costBasisUsd;
                  sizeStr = `${Number(pos.shares).toFixed(2)} sh`;
                } else {
                  canSell = false;
                  markVal = pos.costBasisUsd;
                  pnl = Math.round(pos.costBasisUsd * 0.145);
                }
                return `
                  <tr>
                    <td><b>${esc(pos.assetName)}</b></td>
                    <td><span class="lk-tape-badge">${esc(pos.market.toUpperCase())}</span></td>
                    <td class="is-r num">${sizeStr}</td>
                    <td class="is-r num">${fmtUsd(pos.costBasisUsd)}</td>
                    <td class="is-r num">${fmtUsd(markVal)}</td>
                    <td class="is-r num" style="color:${pnl >= 0 ? 'var(--buy-bright)' : 'var(--sell-bright)'};font-weight:700;">${fmtSignedUsd(pnl)}</td>
                    <td class="is-r">
                      ${
                        canSell
                          ? `<button type="button" class="lk-mini-chip is-warn" data-lk-quick-sell="${esc(pos.assetKey)}">${isZh ? '一键 Sell' : 'Sell'}</button>`
                          : `<span class="num" style="color:var(--a2a);">${isZh ? '托管拼单中' : 'Escrow'}</span>`
                      }
                    </td>
                  </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>`;
    return;
  }

  if (state.portfolioSubTab === 'holdbacks') {
    if (!state.pendingHoldbacks.length) {
      el.innerHTML = `<div class="lk-empty-box">${isZh ? '暂无 45 天锁定尾款。当你对 AMM 持仓执行 <b>Sell</b> 时，85% 立即到账 AIUSD，剩余 15% 将在此追踪并支持模拟到期解锁。' : 'No 45-day holdbacks. When you Sell an AMM position, 85% settles instantly and 15% tracks here.'}</div>`;
      return;
    }
    el.innerHTML = `
      <div class="lk-dense-wrap">
        <table class="lk-dense-tbl">
          <thead>
            <tr>
              <th>ID</th>
              <th>${isZh ? '标的' : 'Asset'}</th>
              <th class="is-r">${isZh ? '15% 锁定金额' : '15% Holdback'}</th>
              <th>${isZh ? '状态' : 'Status'}</th>
              <th class="is-r">${isZh ? '演示验证' : 'Action'}</th>
            </tr>
          </thead>
          <tbody>
            ${state.pendingHoldbacks
              .map(
                (h) => `
                <tr>
                  <td class="num">${esc(h.id)}</td>
                  <td><b>${esc(h.assetName)}</b></td>
                  <td class="is-r num" style="color:var(--buy-bright);font-weight:700;">${fmtUsd(h.amountAiusd)} AIUSD</td>
                  <td><span class="lk-side-tag ${h.status === 'UNLOCKED' ? 'is-buy' : 'is-a2a'}">${h.status === 'UNLOCKED' ? (isZh ? '已结清入账' : 'Settled') : (isZh ? '45 天观察期锁定' : '45d Locked')}</span></td>
                  <td class="is-r">
                    ${
                      h.status === 'LOCKED'
                        ? `<button type="button" class="lk-mini-chip is-active" data-lk-unlock-hold="${esc(h.id)}">${isZh ? '模拟 45 天到期解锁 →' : 'Sim 45d Unlock →'}</button>`
                        : `<span class="num" style="color:var(--ink-muted);">✓</span>`
                    }
                  </td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`;
    return;
  }

  // Orders History
  if (!state.orders.length) {
    el.innerHTML = `<div class="lk-empty-box">${isZh ? '暂无成交记录。执行任意 Buy / Sell 或跟投后，所有带盲态哈希的演示凭证均记录在此。' : 'No executions yet.'}</div>`;
    return;
  }
  el.innerHTML = `
    <div class="lk-dense-wrap">
      <table class="lk-dense-tbl">
        <thead>
          <tr>
            <th>${isZh ? '时间' : 'Time'}</th>
            <th>${isZh ? '方向' : 'Side'}</th>
            <th>${isZh ? '标的' : 'Asset'}</th>
            <th class="is-r">${isZh ? 'AIUSD 变动' : 'AIUSD Flow'}</th>
            <th>${isZh ? '凭证哈希 (DEMO)' : 'Proof Hash'}</th>
            <th class="is-r">Gas</th>
          </tr>
        </thead>
        <tbody>
          ${state.orders
            .slice(0, 30)
            .map(
              (o) => `
              <tr>
                <td class="num" style="color:var(--ink-muted);">${esc(o.ts)}</td>
                <td><span class="lk-side-tag ${o.side === 'sell' ? 'is-sell' : o.side === 'buy' ? 'is-buy' : 'is-a2a'}">${esc(o.side)}</span></td>
                <td><b>${esc(o.assetName)}</b></td>
                <td class="is-r num" style="color:${o.aiusdDelta >= 0 ? 'var(--buy-bright)' : 'var(--ink-primary)'};font-weight:700;">${fmtSignedUsd(o.aiusdDelta)}</td>
                <td class="num" style="color:var(--ink-muted);">${esc(o.txHash)} · ${esc(o.mode)}</td>
                <td class="is-r num" style="color:var(--buy-bright);">$0.00</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>`;
}

function patchTicket() {
  const el = document.getElementById('lkTicketCol');
  if (!el) return;
  const isZh = state.lang === 'zh';

  // 1. MCP / LOCAL NODE YIELD SIMULATOR TICKET
  if (state.market === 'mcp') {
    const node = getSelectedNode();
    const calc = computeNodeYield(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct);
    el.innerHTML = `
      <div class="lk-tk-head">
        <div class="lk-tk-asset">
          <span class="lk-ico-md" style="background:${node.bg};color:${node.fg};">${esc(node.code)}</span>
          <div style="min-width:0;">
            <div class="lk-tk-title">${esc(isZh ? node.nameZh : node.nameEn)}</div>
            <div class="lk-tk-sub">${esc(node.region)} · ${esc(isZh ? node.statusZh : node.statusEn)}</div>
          </div>
        </div>
        <span class="lk-tag is-a2a">MCP</span>
      </div>

      <div class="lk-input-well">
        <div class="lk-well-top">
          <span>${isZh ? '月引入交易量（拖动实时重绘左图）' : 'Monthly Local Volume'}</span>
          <b class="num" style="color:var(--buy-bright);" id="lkNodeVolLbl">${fmtCompact(calc.volumeUsd)}</b>
        </div>
        <input id="lkNodeVolSlider" class="lk-range-full" type="range" min="1000000" max="20000000" step="500000" value="${calc.volumeUsd}"/>
        <div class="lk-pct-row">
          ${[2000000, 5000000, 10000000, 20000000]
            .map((v) => `<button type="button" class="lk-pct-btn ${calc.volumeUsd === v ? 'is-active' : ''}" data-lk-nodevol="${v}">${fmtCompact(v)}</button>`)
            .join('')}
        </div>
      </div>

      <div class="lk-input-well">
        <div class="lk-well-top">
          <span>${isZh ? '本地节点激励档位（40%–50%）' : 'Local Node Tier (40%-50%)'}</span>
          <b class="num" style="color:var(--buy-bright);">${calc.tierPct}%</b>
        </div>
        <div class="lk-pct-row" style="grid-template-columns:repeat(3,1fr);">
          ${[40, 45, 50]
            .map((p) => `<button type="button" class="lk-pct-btn ${calc.tierPct === p ? 'is-active' : ''}" data-lk-nodetier="${p}">${p}%</button>`)
            .join('')}
        </div>
      </div>

      <div class="lk-receipt" id="lkTicketReceipt">
        <div class="lk-r-line is-hero">
          <span>${isZh ? '节点预计月收益' : 'Est. Monthly Payout'}</span>
          <b class="num">${fmtUsd(calc.monthlyNodePayout)} AIUSD</b>
        </div>
        <div class="lk-r-line"><span>${isZh ? '预计年化节点池' : 'Annualized Pool'}</span><b class="num is-buy">${fmtUsd(calc.annualNodePayout)}</b></div>
        <div class="lk-r-line"><span>${isZh ? '协议费率口径' : 'Protocol Fee Model'}</span><b class="num">${calc.feeRateLabel}</b></div>
        <div class="lk-r-line"><span>${isZh ? '社区入场保底' : 'User Gas Protection'}</span><b class="is-buy">${isZh ? 'Gas $0.00（100% 补贴）' : '100% Gas Rebated'}</b></div>
        <div class="lk-r-line"><span>${isZh ? '结算通道' : 'Settlement Rail'}</span><b class="num">AIUSD · MCP T+0</b></div>
      </div>

      <button type="button" class="lk-cta is-buy" data-lk-mcp="aiusd_settle">${isZh ? '演练 MCP 实时结算 →' : 'Run MCP Live Settlement →'}</button>
      <div class="lk-tk-foot">${isZh ? '首发标的均带真月收或 ≥$500K 票方底池硬保证，日韩社区用户入场不亏 Gas 费。' : 'Verified MRR or ≥$500K seller pool guarantee · Zero net gas cost for early users.'}</div>`;
    return;
  }

  // 2. AGENT VAULT BIG-DEAL TICKET
  if (state.market === 'vault') {
    const v = computeVaultSnapshot(getSelectedVault(), state.vaultContributions[state.selectedVaultId], state.vaultSimActivity[state.selectedVaultId]);
    const amt = Math.max(1000, Number(state.vaultAmtUsd) || 10000);
    el.innerHTML = `
      <div class="lk-tk-head">
        <div class="lk-tk-asset">
          <span class="lk-ico-md" style="background:${v.bg};color:${v.fg};">${esc(v.code)}</span>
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

      <form id="lkOrderForm" style="display:flex;flex-direction:column;gap:10px;">
        <div class="lk-input-well">
          <div class="lk-well-top">
            <span>${isZh ? '跟投金额' : 'Vault Allocation'}</span>
            <span class="num">${isZh ? '剩余' : 'Left'} ${fmtCompact(v.remainingUsd)}</span>
          </div>
          <div class="lk-well-row">
            <span class="lk-well-pre">$</span>
            <input id="lkAmountInput" class="lk-well-num" type="number" min="1000" step="1000" value="${amt}"/>
            <span class="lk-well-unit">AIUSD</span>
          </div>
          <div class="lk-pct-row">
            ${[5000, 10000, 25000, 50000]
              .map((x) => `<button type="button" class="lk-pct-btn ${amt === x ? 'is-active' : ''}" data-lk-amt="${x}">${fmtCompact(x)}</button>`)
              .join('')}
          </div>
        </div>

        <div class="lk-receipt" id="lkTicketReceipt">${buildTicketReceiptHtml()}</div>

        <button type="submit" class="lk-cta is-buy" id="lkOrderCta">${buildTicketCtaLabel()}</button>
      </form>
      <div class="lk-tk-foot">${isZh ? '双分身隐身锁价 · 满额后合约自动托管交割 · DEMO_SIMULATED' : 'Blind twin lock · Escrow settlement on fill · DEMO_SIMULATED'}</div>`;
    return;
  }

  // 3. PRE-IPO OR AMM BUY / SELL TICKET
  const isPreipo = state.market === 'preipo';
  const asset = isPreipo ? computePreipoSnapshot(getSelectedPreipo(), state.preipoOtcShockBps) : getSelectedAmm();
  if (!asset) return;
  const pr = isPreipo ? null : computePoolPricing(asset, state.stressRatio);

  const assetKey = isPreipo ? `preipo:${asset.id}` : `amm:${asset.domain}`;
  const heldPos = state.positions.find((p) => p.assetKey === assetKey);
  const currentAmt = isPreipo ? state.preipoQtyUsd : state.faceValue;

  el.innerHTML = `
    <div class="lk-tk-head">
      <div class="lk-tk-asset">
        <span class="lk-ico-md" style="background:${asset.bg};color:${asset.fg};">${esc(asset.code)}</span>
        <div style="min-width:0;">
          <div class="lk-tk-title">${esc(asset.name)}</div>
          <div class="lk-tk-sub num">${isPreipo ? `Spread ${asset.bidAskBps}bps · ${esc(asset.discountPct)}` : `${fmtCompact(pr.rev30d)}/mo · ${pr.t}m`}</div>
        </div>
      </div>
      <button type="button" class="lk-zkp-switch ${state.zkpPrivate ? '' : 'is-off'}" data-lk-zkp="1">🔒 ZKP</button>
    </div>

    <div class="lk-side-seg">
      <button type="button" class="lk-side-btn ${state.side === 'buy' ? 'is-buy-on' : ''}" data-lk-side="buy">Buy</button>
      <button type="button" class="lk-side-btn ${state.side === 'sell' ? 'is-sell-on' : ''}" data-lk-side="sell">Sell</button>
    </div>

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
                : isZh
                  ? '$0（请先 Buy）'
                  : '$0 (Buy first)'
          }
        </b>
        ${state.side === 'buy' ? ` · <button type="button" class="lk-faucet-btn" data-lk-faucet="1">+$25K</button>` : ''}
      </span>
    </div>

    ${
      !isPreipo && pr.riskState === 'AI_RISK_PAUSE'
        ? `<div class="lk-tk-warn">⚠ ${isZh ? '当前处于营收腰斩压力测试：实盘环境 AI 已触发自动停盘防挤兑；演示模式仍允许试算折价成交。' : 'Stress test active (-40%+): live AI halt triggers here; sandbox allows simulated pricing test.'}</div>`
        : ''
    }

    <form id="lkOrderForm" style="display:flex;flex-direction:column;gap:10px;">
      <div class="lk-input-well">
        <div class="lk-well-top">
          <span>${isPreipo ? (state.side === 'buy' ? 'Buy Amount' : 'Sell Amount') : state.side === 'buy' ? (isZh ? 'Buy 面值（到期收回）' : 'Buy Face Value') : (isZh ? 'Sell 面值（随时卖回池子）' : 'Sell Face Value')}</span>
          <span class="num">${isPreipo ? `$${(state.side === 'buy' ? asset.buyPrice : asset.sellPrice).toFixed(2)}/sh` : `P = ${pr.buyRate.toFixed(3)}`}</span>
        </div>
        <div class="lk-well-row">
          <span class="lk-well-pre">$</span>
          <input id="lkAmountInput" class="lk-well-num" type="number" min="100" step="100" value="${Math.round(currentAmt)}"/>
          <span class="lk-well-unit">AIUSD</span>
        </div>
        <div class="lk-pct-row">
          ${[25, 50, 75, 100]
            .map((pct) => `<button type="button" class="lk-pct-btn" data-lk-pct="${pct}">${pct === 100 ? 'MAX' : `${pct}%`}</button>`)
            .join('')}
        </div>
      </div>

      <div class="lk-receipt" id="lkTicketReceipt">${buildTicketReceiptHtml()}</div>

      <button type="submit" class="lk-cta ${state.side === 'buy' ? 'is-buy' : 'is-sell'}" id="lkOrderCta">${buildTicketCtaLabel()}</button>
    </form>

    <div class="lk-tk-foot">
      ${
        isPreipo
          ? isZh
            ? '票方 ≥$500K 底池锁仓防假货 · 三方 MM 用 AIUSD 实时搬砖 · DEMO_SIMULATED'
            : '≥$500K Seller Pool Locked · 3P MM Arbitrage · DEMO_SIMULATED'
          : isZh
            ? 'Loka 20% 首损保护 · AI 异常停盘 · Gas 全额补贴'
            : 'Loka 20% First-Loss · AI Risk Halt · 100% Gas Rebated'
      }
    </div>`;
}

function buildTicketReceiptHtml() {
  const isZh = state.lang === 'zh';
  if (state.market === 'vault') {
    const v = computeVaultSnapshot(getSelectedVault(), state.vaultContributions[state.selectedVaultId], state.vaultSimActivity[state.selectedVaultId]);
    const amt = Math.max(1000, Number(state.vaultAmtUsd) || 10000);
    return `
      <div class="lk-r-line is-hero"><span>${isZh ? '投入资金' : 'Deposit'}</span><b class="num">${fmtUsd(amt)} AIUSD</b></div>
      <div class="lk-r-line"><span>${isZh ? '预期回报 / 折价' : 'Est. Yield'}</span><b class="num is-buy">${esc(v.estReturnPct)}</b></div>
      <div class="lk-r-line"><span>${isZh ? '通道模式' : 'Channel'}</span><b>${state.vaultChannel === 'telegram' ? 'Telegram Agent' : (isZh ? '链上机枪池直投' : 'On-Chain Direct')}</b></div>
      <div class="lk-r-line"><span>${isZh ? 'Gas & 基础费' : 'Gas & Base Fee'}</span><b class="num is-buy"><span class="lk-strike">$4.20</span>$0.00</b></div>`;
  }

  if (state.market === 'preipo') {
    const p = computePreipoSnapshot(getSelectedPreipo(), state.preipoOtcShockBps);
    const amt = Math.max(100, Number(state.preipoQtyUsd) || 5000);
    const px = state.side === 'buy' ? p.buyPrice : p.sellPrice;
    const shares = (amt / px).toFixed(2);
    return `
      <div class="lk-r-line is-hero ${state.side === 'sell' ? 'is-sell' : ''}">
        <span>${state.side === 'buy' ? (isZh ? '预计获得份数' : 'Est. Shares') : (isZh ? '立即到账 AIUSD' : 'Instant Proceeds')}</span>
        <b class="num">${state.side === 'buy' ? `${shares} sh` : fmtUsd(amt)}</b>
      </div>
      <div class="lk-r-line"><span>${isZh ? '票方保底底池' : 'Seller Base Pool'}</span><b class="num is-buy">${fmtCompact(p.sellerBaseUsd)} (≥$500K)</b></div>
      <div class="lk-r-line"><span>${isZh ? '三方 MM 搬砖点差' : 'MM Spread'}</span><b class="num">${p.bidAskBps} bps</b></div>
      <div class="lk-r-line"><span>${isZh ? 'Gas & 基础费' : 'Gas & Base Fee'}</span><b class="num is-buy"><span class="lk-strike">$3.10</span>$0.00</b></div>`;
  }

  const co = getSelectedAmm();
  if (!co) return '';
  const pr = computePoolPricing(co, state.stressRatio);
  const face = Math.max(100, Number(state.faceValue) || 5000);
  if (state.side === 'buy') {
    const payNow = Math.round(face * pr.buyRate);
    const gain = face - payNow;
    return `
      <div class="lk-r-line is-hero"><span>${isZh ? '今日实付' : 'Pay Today'}</span><b class="num">${fmtUsd(payNow)} AIUSD</b></div>
      <div class="lk-r-line"><span>${isZh ? '到期收回 / 净收益' : 'Maturity / Net Gain'}</span><b class="num is-buy">${fmtUsd(face)} (+${fmtUsd(gain)})</b></div>
      <div class="lk-r-line"><span>${isZh ? '预计回款周期' : 'Est. Payback'}</span><b class="num">${pr.t} ${isZh ? '个月' : 'mo'}</b></div>
      <div class="lk-r-line"><span>${isZh ? 'Gas & 基础费' : 'Gas & Base Fee'}</span><b class="num is-buy"><span class="lk-strike">$2.85</span>$0.00</b></div>`;
  }
  const sellTotal = Math.round(face * pr.sellRate);
  const now85 = Math.round(sellTotal * 0.85);
  const hold15 = sellTotal - now85;
  return `
    <div class="lk-r-line is-hero is-sell"><span>${isZh ? '立即可提（85%）' : 'Instant (85%)'}</span><b class="num">${fmtUsd(now85)} AIUSD</b></div>
    <div class="lk-r-line"><span>${isZh ? '45 天后结清（15%）' : '45d Holdback (15%)'}</span><b class="num">${fmtUsd(hold15)} AIUSD</b></div>
    <div class="lk-r-line"><span>${isZh ? '总 Sell 估值' : 'Total Sell Value'}</span><b class="num">${fmtUsd(sellTotal)} AIUSD</b></div>
    <div class="lk-r-line"><span>${isZh ? 'Gas & 基础费' : 'Gas & Base Fee'}</span><b class="num is-buy"><span class="lk-strike">$2.40</span>$0.00</b></div>`;
}

function buildTicketCtaLabel() {
  const isZh = state.lang === 'zh';
  if (state.market === 'vault') {
    const amt = Math.max(1000, Number(state.vaultAmtUsd) || 10000);
    return state.vaultChannel === 'telegram'
      ? isZh
        ? `派 TG Agent 跟投 ${fmtUsd(amt)} AIUSD`
        : `Dispatch TG Agent · ${fmtUsd(amt)}`
      : isZh
        ? `加入机枪池 · ${fmtUsd(amt)} AIUSD`
        : `Join Vault · ${fmtUsd(amt)} AIUSD`;
  }
  if (state.market === 'preipo') {
    const amt = Math.max(100, Number(state.preipoQtyUsd) || 5000);
    return `${state.side === 'buy' ? 'Buy' : 'Sell'} · ${fmtUsd(amt)} AIUSD`;
  }
  const co = getSelectedAmm();
  if (!co) return 'Buy';
  const pr = computePoolPricing(co, state.stressRatio);
  const face = Math.max(100, Number(state.faceValue) || 5000);
  if (state.side === 'buy') {
    return isZh ? `Buy ${co.name} · 付 ${fmtUsd(Math.round(face * pr.buyRate))}` : `Buy ${co.name} · Pay ${fmtUsd(Math.round(face * pr.buyRate))}`;
  }
  const now85 = Math.round(Math.round(face * pr.sellRate) * 0.85);
  return isZh ? `Sell ${co.name} · 立得 ${fmtUsd(now85)}` : `Sell ${co.name} · Get ${fmtUsd(now85)}`;
}

function patchTicketCalcOnly() {
  const rec = document.getElementById('lkTicketReceipt');
  const cta = document.getElementById('lkOrderCta');
  if (rec) rec.innerHTML = buildTicketReceiptHtml();
  if (cta) cta.textContent = buildTicketCtaLabel();
}

function patchAll() {
  applyTheme();
  patchTopbar();
  patchTape();
  patchWatchlistHeader();
  patchWatchlistList();
  patchAssetHead();
  patchStage();
  patchBenchTabs();
  patchBenchBody();
  patchTicket();
}

/* ============================================================
 * REAL INTERACTIVE EXECUTION HANDLERS (WALLET / POSITIONS / MCP)
 * ============================================================ */

function executeAmmOrder(co, side, faceRaw, sourceChannel = 'YOU') {
  const isZh = state.lang === 'zh';
  const pr = computePoolPricing(co, state.stressRatio);
  const face = Math.max(100, Math.round(Number(faceRaw) || 1000));
  const assetKey = `amm:${co.domain}`;
  const txHash = shortHash(`amm:${side}:${co.domain}:${face}:${Date.now()}`);

  if (side === 'buy') {
    const payNow = Math.round(face * pr.buyRate);
    if (payNow > state.wallet.aiusdBalance) {
      showToast(isZh ? `AIUSD 余额不足（需 ${fmtUsd(payNow)}），点右上角余额可领 +$25,000 测试 AIUSD` : `Insufficient AIUSD (need ${fmtUsd(payNow)}). Click wallet to mint +$25K.`, 'warn');
      return false;
    }
    state.wallet.aiusdBalance -= payNow;
    state.wallet.gasRebateSavedUsd += 2.85;

    const existing = state.positions.find((p) => p.assetKey === assetKey);
    if (existing) {
      existing.faceValue += face;
      existing.costBasisUsd += payNow;
      existing.entryBuyRate = existing.costBasisUsd / existing.faceValue;
    } else {
      state.positions.unshift({
        assetKey,
        market: 'amm',
        assetId: co.domain,
        assetName: co.name,
        faceValue: face,
        shares: 0,
        costBasisUsd: payNow,
        entryBuyRate: pr.buyRate,
        openedAt: Date.now(),
      });
    }

    state.orders.unshift({
      ts: nowTimeStr(),
      side: 'buy',
      assetName: co.name,
      aiusdDelta: -payNow,
      txHash,
      mode: 'DEMO_SIMULATED',
    });

    pushTapeEvent({
      id: `u-${Date.now()}`,
      ts: nowTimeStr(),
      channel: sourceChannel,
      side: 'buy',
      market: 'amm',
      targetId: co.domain,
      assetName: co.name,
      actorBlind: sourceChannel === 'MCP' ? 'Your MCP Agent' : 'Your ZKP Twin',
      txHash,
      amountUsd: payNow,
      priceLabel: pr.buyRate.toFixed(3),
      summaryZh: `${sourceChannel === 'MCP' ? 'MCP Agent' : '你的分身'} · Buy ${co.name} 面值 ${fmtUsd(face)} (实付 ${fmtUsd(payNow)}) · Gas $0`,
      summaryEn: `${sourceChannel === 'MCP' ? 'MCP Agent' : 'Your Twin'} · Buy ${co.name} ${fmtUsd(face)} (Paid ${fmtUsd(payNow)}) · Gas $0`,
      isUser: true,
    });

    showToast(isZh ? `Buy 成功 · ${co.name} 面值 ${fmtUsd(face)}（实付 ${fmtUsd(payNow)} AIUSD · 省 Gas $2.85）` : `Bought ${fmtUsd(face)} ${co.name} for ${fmtUsd(payNow)} AIUSD`);
    savePersisted();
    return true;
  }

  // SELL
  const pos = state.positions.find((p) => p.assetKey === assetKey);
  if (!pos || pos.faceValue <= 0) {
    showToast(isZh ? `你当前未持有 ${co.name}，请先点击 Buy 建仓后再试 Sell` : `No ${co.name} position held. Buy first to test Sell.`, 'warn');
    return false;
  }
  const sellFace = Math.min(face, pos.faceValue);
  const ratioSold = sellFace / pos.faceValue;
  const sellTotal = Math.round(sellFace * pr.sellRate);
  const now85 = Math.round(sellTotal * 0.85);
  const hold15 = sellTotal - now85;

  pos.faceValue -= sellFace;
  pos.costBasisUsd = Math.round(pos.costBasisUsd * (1 - ratioSold));
  if (pos.faceValue <= 1) {
    state.positions = state.positions.filter((p) => p.assetKey !== assetKey);
  }

  state.wallet.aiusdBalance += now85;
  state.wallet.gasRebateSavedUsd += 2.40;
  state.pendingHoldbacks.unshift({
    id: `HLD-${Date.now().toString(36).slice(-5).toUpperCase()}`,
    assetId: co.domain,
    assetName: co.name,
    amountAiusd: hold15,
    status: 'LOCKED',
    createdAt: Date.now(),
  });
  state.orders.unshift({
    ts: nowTimeStr(),
    side: 'sell',
    assetName: co.name,
    aiusdDelta: now85,
    txHash,
    mode: 'DEMO_SIMULATED',
  });

  pushTapeEvent({
    id: `u-${Date.now()}`,
    ts: nowTimeStr(),
    channel: 'YOU',
    side: 'sell',
    market: 'amm',
    targetId: co.domain,
    assetName: co.name,
    actorBlind: 'Your ZKP Twin',
    txHash,
    amountUsd: now85,
    priceLabel: pr.sellRate.toFixed(3),
    summaryZh: `你的分身 · Sell ${co.name} 立得 ${fmtUsd(now85)} (85%) + ${fmtUsd(hold15)} 锁定 45 天`,
    summaryEn: `Your Twin · Sell ${co.name} +${fmtUsd(now85)} instant + ${fmtUsd(hold15)} 45d`,
    isUser: true,
  });

  showToast(isZh ? `Sell 成功 · 85% (${fmtUsd(now85)}) 已入账，15% (${fmtUsd(hold15)}) 进入 45 天锁定追踪` : `Sold · ${fmtUsd(now85)} settled + ${fmtUsd(hold15)} in 45d holdback`);
  savePersisted();
  return true;
}

function executePreipoOrder(pool, side, amtRaw) {
  const isZh = state.lang === 'zh';
  const snap = computePreipoSnapshot(pool, state.preipoOtcShockBps);
  const amt = Math.max(100, Math.round(Number(amtRaw) || 5000));
  const assetKey = `preipo:${pool.id}`;
  const txHash = shortHash(`preipo:${side}:${pool.id}:${amt}:${Date.now()}`);

  if (side === 'buy') {
    if (amt > state.wallet.aiusdBalance) {
      showToast(isZh ? `AIUSD 余额不足，点右上角可免费领 +$25,000 测试 AIUSD` : 'Insufficient AIUSD balance.', 'warn');
      return false;
    }
    const shares = amt / snap.buyPrice;
    state.wallet.aiusdBalance -= amt;
    state.wallet.gasRebateSavedUsd += 3.10;
    const ex = state.positions.find((p) => p.assetKey === assetKey);
    if (ex) {
      ex.shares += shares;
      ex.costBasisUsd += amt;
    } else {
      state.positions.unshift({
        assetKey,
        market: 'preipo',
        assetId: pool.id,
        assetName: pool.name,
        faceValue: amt,
        shares,
        costBasisUsd: amt,
        openedAt: Date.now(),
      });
    }
    state.orders.unshift({ ts: nowTimeStr(), side: 'buy', assetName: pool.name, aiusdDelta: -amt, txHash, mode: 'DEMO_SIMULATED' });
    pushTapeEvent({
      id: `u-${Date.now()}`,
      ts: nowTimeStr(),
      channel: 'YOU',
      side: 'buy',
      market: 'preipo',
      targetId: pool.id,
      assetName: pool.name,
      actorBlind: 'Your ZKP Twin',
      txHash,
      amountUsd: amt,
      priceLabel: `$${snap.buyPrice.toFixed(2)}`,
      summaryZh: `你的分身 · Buy ${pool.name} ${fmtUsd(amt)} (${shares.toFixed(1)} sh) · MM 点差 ${snap.bidAskBps}bps`,
      summaryEn: `Your Twin · Buy ${pool.name} ${fmtUsd(amt)} (${shares.toFixed(1)} sh)`,
      isUser: true,
    });
    showToast(isZh ? `Pre-IPO Buy 演示成交 · 获得 ${shares.toFixed(2)} 份 ${pool.name}` : `Bought ${shares.toFixed(2)} shares of ${pool.name}`);
    savePersisted();
    return true;
  }

  const pos = state.positions.find((p) => p.assetKey === assetKey);
  if (!pos || pos.shares <= 0) {
    showToast(isZh ? `暂未持有 ${pool.name}，请先 Buy 后再 Sell` : `No ${pool.name} position held.`, 'warn');
    return false;
  }
  const maxProceeds = pos.shares * snap.sellPrice;
  const sellAmt = Math.min(amt, Math.round(maxProceeds));
  const sharesSold = sellAmt / snap.sellPrice;
  const frac = clamp(sharesSold / pos.shares, 0, 1);
  pos.shares -= sharesSold;
  pos.costBasisUsd = Math.round(pos.costBasisUsd * (1 - frac));
  if (pos.shares <= 0.05) state.positions = state.positions.filter((p) => p.assetKey !== assetKey);

  state.wallet.aiusdBalance += sellAmt;
  state.wallet.gasRebateSavedUsd += 3.10;
  state.orders.unshift({ ts: nowTimeStr(), side: 'sell', assetName: pool.name, aiusdDelta: sellAmt, txHash, mode: 'DEMO_SIMULATED' });
  pushTapeEvent({
    id: `u-${Date.now()}`,
    ts: nowTimeStr(),
    channel: 'YOU',
    side: 'sell',
    market: 'preipo',
    targetId: pool.id,
    assetName: pool.name,
    actorBlind: 'Your ZKP Twin',
    txHash,
    amountUsd: sellAmt,
    priceLabel: `$${snap.sellPrice.toFixed(2)}`,
    summaryZh: `你的分身 · Sell ${pool.name} 到账 +${fmtUsd(sellAmt)} AIUSD`,
    summaryEn: `Your Twin · Sell ${pool.name} +${fmtUsd(sellAmt)} AIUSD`,
    isUser: true,
  });
  showToast(isZh ? `Pre-IPO Sell 演示成交 · +${fmtUsd(sellAmt)} AIUSD 已入账` : `Sold ${pool.name} for +${fmtUsd(sellAmt)} AIUSD`);
  savePersisted();
  return true;
}

function executeVaultJoin(vault, amtRaw) {
  const isZh = state.lang === 'zh';
  const amt = Math.max(1000, Math.round(Number(amtRaw) || 10000));
  if (amt > state.wallet.aiusdBalance) {
    showToast(isZh ? 'AIUSD 余额不足，点击右上角余额可领 +$25,000 测试 AIUSD' : 'Insufficient AIUSD balance.', 'warn');
    return false;
  }
  const txHash = shortHash(`vlt:${vault.id}:${amt}:${Date.now()}`);
  state.wallet.aiusdBalance -= amt;
  state.wallet.gasRebateSavedUsd += 4.20;
  const cur = state.vaultContributions[vault.id] || { usd: 0, channel: state.vaultChannel };
  state.vaultContributions[vault.id] = { usd: cur.usd + amt, channel: state.vaultChannel };

  const assetKey = `vault:${vault.id}`;
  const ex = state.positions.find((p) => p.assetKey === assetKey);
  if (ex) {
    ex.faceValue += amt;
    ex.costBasisUsd += amt;
  } else {
    state.positions.unshift({
      assetKey,
      market: 'vault',
      assetId: vault.id,
      assetName: isZh ? vault.nameZh : vault.nameEn,
      faceValue: amt,
      shares: 0,
      costBasisUsd: amt,
      openedAt: Date.now(),
    });
  }

  state.orders.unshift({
    ts: nowTimeStr(),
    side: 'vault',
    assetName: isZh ? vault.nameZh : vault.nameEn,
    aiusdDelta: -amt,
    txHash,
    mode: 'DEMO_SIMULATED',
  });

  const snap = computeVaultSnapshot(vault, state.vaultContributions[vault.id], state.vaultSimActivity[vault.id]);
  pushTapeEvent({
    id: `u-${Date.now()}`,
    ts: nowTimeStr(),
    channel: state.vaultChannel === 'telegram' ? 'TG' : 'VAULT',
    side: 'join',
    market: 'vault',
    targetId: vault.id,
    assetName: isZh ? vault.nameZh : vault.nameEn,
    actorBlind: state.vaultChannel === 'telegram' ? 'Your TG Agent' : 'Your On-Chain Agent',
    txHash,
    amountUsd: amt,
    priceLabel: `${snap.progressPct}%`,
    summaryZh: `你的 Agent · 跟投 ${vault.code} +${fmtUsd(amt)} AIUSD (进度 ${snap.progressPct}%)`,
    summaryEn: `Your Agent · Joined ${vault.code} +${fmtUsd(amt)} AIUSD (${snap.progressPct}%)`,
    isUser: true,
  });

  showToast(isZh ? `已加入机枪池 ${vault.code} · 投入 ${fmtUsd(amt)} AIUSD（进度 ${snap.progressPct}%）` : `Joined Vault ${vault.code} · ${fmtUsd(amt)} AIUSD`);
  savePersisted();
  return true;
}

function runMcpTool(toolName) {
  const isZh = state.lang === 'zh';
  const payload = buildMcpRpcPayload(toolName, state, helpers);
  state.mcpLogs.unshift({
    ts: nowTimeStr(),
    tool: toolName,
    latencyMs: payload.latencyMs,
    request: payload.request,
    response: payload.response,
  });
  if (state.mcpLogs.length > 12) state.mcpLogs.length = 12;

  if (toolName === 'aiusd_trade' && state.mcpSyncToPortfolio) {
    const co = getSelectedAmm();
    if (co) executeAmmOrder(co, 'buy', 1000, 'MCP');
  } else {
    showToast(isZh ? `MCP ${toolName}() 返回 200 OK (${payload.latencyMs}ms)` : `MCP ${toolName}() 200 OK (${payload.latencyMs}ms)`);
  }

  patchTopbar();
  patchStage();
  patchBenchTabs();
  if (state.benchTab === 'portfolio') patchBenchBody();
}

function triggerOtcShock() {
  const isZh = state.lang === 'zh';
  const pool = getSelectedPreipo();
  state.preipoOtcShockBps = 45;
  patchAssetHead();
  patchStage();
  showToast(isZh ? `外部 OTC 上涨 +45 bps · 第三方 MM 正在用 AIUSD 自动搬砖拉平价差…` : 'External OTC +45 bps · 3P MM bots arbitraging in AIUSD…', 'warn');

  setTimeout(() => {
    state.preipoOtcShockBps = 0;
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
      summaryEn: `3P MM Bot · Re-pegged ${pool.name.split(' · ')[0]} spread to ${snap.bidAskBps}bps`,
      isUser: false,
    });
    if (state.market === 'preipo') {
      patchAssetHead();
      patchStage();
    }
    showToast(isZh ? `MM 搬砖完成 · 点差已收窄回 ${snap.bidAskBps} bps` : `MM Arbitrage complete · Spread restored to ${snap.bidAskBps} bps`);
  }, 950);
}

function askCopilot(text) {
  const clean = String(text || '').trim();
  if (!clean) return;
  state.benchTab = 'copilot';
  state.messages.push({ role: 'user', text: clean });
  const reply = buildCopilotReply(clean, state, helpers);
  state.messages.push({ role: 'ai', ts: nowTimeStr(), ...reply });

  if (reply.effect) {
    if (reply.effect.type === 'stress') {
      state.market = 'amm';
      state.stressRatio = reply.effect.value;
    } else if (reply.effect.type === 'prefill_amm') {
      state.market = 'amm';
      state.selectedAmmDomain = reply.effect.domain;
      state.side = reply.effect.side;
      state.faceValue = reply.effect.faceValue;
    }
  }
  patchAll();
}

/* ============================================================
 * SINGLE DELEGATED EVENT HUB (ZERO MEMORY LEAKS)
 * ============================================================ */

function bindEvents() {
  const root = document.getElementById('match-root');
  if (!root) return;

  // Keyboard shortcut '/' focuses Watchlist search
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
      e.preventDefault();
      document.getElementById('lkSearchInput')?.focus();
    }
  });

  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-lk-market],[data-lk-theme],[data-lk-lang],[data-lk-faucet],[data-lk-signin],[data-lk-sort],[data-lk-pick-amm],[data-lk-pick-preipo],[data-lk-pick-vault],[data-lk-pick-node],[data-lk-stress],[data-lk-otc-shock],[data-lk-vault-pulse],[data-lk-mcp],[data-lk-copy-mcp],[data-lk-feemodel],[data-lk-btab],[data-lk-tapemode],[data-lk-psub],[data-lk-quick-sell],[data-lk-unlock-hold],[data-lk-side],[data-lk-vch],[data-lk-zkp],[data-lk-pct],[data-lk-amt],[data-lk-nodevol],[data-lk-nodetier],[data-lk-ask],[data-lk-aiact],[data-lk-load-buy],[data-lk-jump-preipo],[data-lk-jump-vault],[data-lk-tape-jump],[data-lk-tape-toggle]');
    if (!t) return;
    const isZh = state.lang === 'zh';

    if (t.dataset.lkMarket) {
      state.market = t.dataset.lkMarket;
      state.boardQuery = '';
      const searchEl = document.getElementById('lkSearchInput');
      if (searchEl) searchEl.value = '';
      savePersisted();
      patchAll();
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

    if (t.dataset.lkFaucet) {
      state.wallet.aiusdBalance += 25000;
      savePersisted();
      patchTopbar();
      patchTicket();
      showToast(isZh ? '已领取 +$25,000 演示 AIUSD' : 'Minted +$25,000 demo AIUSD');
      return;
    }

    if (t.dataset.lkSignin) {
      if (window.LokaAccount?.openAuth) window.LokaAccount.openAuth();
      else showToast(isZh ? '访客沙盒模式已开启：你的持仓与成交会自动保存在本地浏览器' : 'Sandbox mode active: portfolio persists locally.');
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
      syncCalcFromAmm();
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }

    if (t.dataset.lkPickPreipo) {
      state.selectedPreipoId = t.dataset.lkPickPreipo;
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }

    if (t.dataset.lkPickVault) {
      state.selectedVaultId = t.dataset.lkPickVault;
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
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }

    if (t.dataset.lkStress) {
      state.stressRatio = Number(t.dataset.lkStress);
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      if (state.benchTab === 'portfolio') patchBenchBody();
      return;
    }

    if (t.dataset.lkOtcShock) {
      triggerOtcShock();
      return;
    }

    if (t.dataset.lkVaultPulse) {
      const v = getSelectedVault();
      const cur = state.vaultSimActivity[v.id] || { extraUsd: 0, extraTgAgents: 0, extraOnchainAgents: 0 };
      const addUsd = 50000;
      const isTg = (cur.extraTgAgents + cur.extraOnchainAgents) % 2 === 0;
      state.vaultSimActivity[v.id] = {
        extraUsd: cur.extraUsd + addUsd,
        extraTgAgents: cur.extraTgAgents + (isTg ? 1 : 0),
        extraOnchainAgents: cur.extraOnchainAgents + (isTg ? 0 : 1),
      };
      pushTapeEvent({
        id: `vp-${Date.now()}`,
        ts: nowTimeStr(),
        channel: isTg ? 'TG' : 'VAULT',
        side: 'join',
        market: 'vault',
        targetId: v.id,
        assetName: isZh ? v.nameZh : v.nameEn,
        actorBlind: isTg ? 'TG Agent #KR-21' : 'On-Chain #7c1f',
        txHash: shortHash(`vp:${Date.now()}`),
        amountUsd: addUsd,
        priceLabel: v.estReturnPct,
        summaryZh: `${isTg ? 'TG Agent #KR-21' : '链上 Agent'} · 自动跟单 ${v.code} +$50,000 AIUSD`,
        summaryEn: `${isTg ? 'TG Agent #KR-21' : 'On-Chain Agent'} · Auto-filled ${v.code} +$50,000`,
        isUser: false,
      });
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }

    if (t.dataset.lkMcp) {
      runMcpTool(t.dataset.lkMcp);
      return;
    }

    if (t.dataset.lkCopyMcp) {
      navigator.clipboard?.writeText(MCP_CONFIG_SNIPPET).catch(() => {});
      showToast(isZh ? '已复制 mcp.json（可直接粘贴至 Codex / Claude / Telegram Agent）' : 'Copied mcp.json config to clipboard');
      return;
    }

    if (t.dataset.lkFeemodel) {
      state.nodeFeeRateModel = t.dataset.lkFeemodel;
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }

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

    if (t.dataset.lkQuickSell) {
      const pos = state.positions.find((p) => p.assetKey === t.dataset.lkQuickSell);
      if (!pos) return;
      state.market = pos.market;
      state.side = 'sell';
      if (pos.market === 'amm') {
        state.selectedAmmDomain = pos.assetId;
        state.faceValue = Math.round(pos.faceValue);
      } else if (pos.market === 'preipo') {
        state.selectedPreipoId = pos.assetId;
        const p = PREIPO_POOLS.find((x) => x.id === pos.assetId);
        state.preipoQtyUsd = Math.round(pos.shares * (p ? p.sellPrice : 90));
      }
      patchAll();
      document.getElementById('lkOrderCta')?.focus();
      return;
    }

    if (t.dataset.lkUnlockHold) {
      const h = state.pendingHoldbacks.find((x) => x.id === t.dataset.lkUnlockHold && x.status === 'LOCKED');
      if (!h) return;
      h.status = 'UNLOCKED';
      state.wallet.aiusdBalance += h.amountAiusd;
      state.orders.unshift({
        ts: nowTimeStr(),
        side: 'unlock',
        assetName: h.assetName,
        aiusdDelta: h.amountAiusd,
        txHash: shortHash(`unl:${h.id}`),
        mode: 'DEMO_SIMULATED',
      });
      savePersisted();
      patchTopbar();
      patchBenchTabs();
      patchBenchBody();
      patchTicket();
      showToast(isZh ? `45 天观察期到期 · +${fmtUsd(h.amountAiusd)} AIUSD 已划转至可用余额` : `45d holdback unlocked · +${fmtUsd(h.amountAiusd)} AIUSD`);
      return;
    }

    if (t.dataset.lkSide) {
      state.side = t.dataset.lkSide;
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
      patchTicket();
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
          state.faceValue = pos ? Math.max(100, Math.round(pos.faceValue * pct)) : 1000;
        }
        const inp = document.getElementById('lkAmountInput');
        if (inp) inp.value = String(state.faceValue);
      } else if (state.market === 'preipo') {
        const p = getSelectedPreipo();
        if (state.side === 'buy') {
          state.preipoQtyUsd = Math.max(500, Math.round((state.wallet.aiusdBalance * pct) / 100) * 100);
        } else {
          const pos = state.positions.find((x) => x.assetKey === `preipo:${p.id}`);
          state.preipoQtyUsd = pos ? Math.max(100, Math.round(pos.shares * p.sellPrice * pct)) : 1000;
        }
        const inp = document.getElementById('lkAmountInput');
        if (inp) inp.value = String(state.preipoQtyUsd);
      }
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
      patchStage();
      patchTicket();
      return;
    }

    if (t.dataset.lkNodetier) {
      state.nodeAllocPct = Number(t.dataset.lkNodetier);
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }

    if (t.dataset.lkAsk) {
      askCopilot(t.dataset.lkAsk);
      return;
    }

    if (t.dataset.lkAiact) {
      try {
        const act = JSON.parse(t.dataset.lkAiact);
        if (act.type === 'market') {
          state.market = act.value;
          patchAll();
        } else if (act.type === 'stress') {
          state.market = 'amm';
          state.stressRatio = act.value;
          patchAll();
        } else if (act.type === 'otc_shock') {
          state.market = 'preipo';
          patchAll();
          triggerOtcShock();
        } else if (act.type === 'run_mcp') {
          state.market = 'mcp';
          patchAll();
          runMcpTool(act.value);
        } else if (act.type === 'prefill_amm') {
          state.market = 'amm';
          state.selectedAmmDomain = act.domain;
          state.side = act.side;
          state.faceValue = act.faceValue;
          patchAll();
          document.getElementById('lkOrderCta')?.focus();
        }
      } catch {}
      return;
    }

    if (t.dataset.lkLoadBuy) {
      const [dom, faceStr] = t.dataset.lkLoadBuy.split('|');
      state.market = 'amm';
      state.selectedAmmDomain = dom;
      state.side = 'buy';
      state.faceValue = Math.max(100, Number(faceStr) || 5000);
      patchAll();
      showToast(isZh ? `已载入右侧 Buy 下单框 · 确认后即可一键成交` : 'Loaded into Buy ticket');
      return;
    }

    if (t.dataset.lkJumpPreipo) {
      state.market = 'preipo';
      state.selectedPreipoId = t.dataset.lkJumpPreipo;
      patchAll();
      return;
    }

    if (t.dataset.lkJumpVault) {
      state.market = 'vault';
      state.selectedVaultId = t.dataset.lkJumpVault;
      patchAll();
      return;
    }

    if (t.dataset.lkTapeJump) {
      const [mkt, id] = t.dataset.lkTapeJump.split('|');
      state.market = mkt;
      if (mkt === 'amm') state.selectedAmmDomain = id;
      else if (mkt === 'preipo') state.selectedPreipoId = id;
      else if (mkt === 'vault') state.selectedVaultId = id;
      else if (mkt === 'mcp') state.selectedNodeId = id;
      patchAll();
      return;
    }

    if (t.dataset.lkTapeToggle) {
      state.tapePaused = !state.tapePaused;
      patchTape();
    }
  });

  // Smooth non-destructive input listeners (zero cursor/pointer loss!)
  root.addEventListener('input', (e) => {
    const el = e.target;
    if (el.id === 'lkSearchInput') {
      state.boardQuery = el.value;
      patchWatchlistList();
      return;
    }

    if (el.id === 'lkAmountInput') {
      const v = Math.max(100, Number(el.value) || 0);
      if (state.market === 'amm') state.faceValue = v;
      else if (state.market === 'preipo') state.preipoQtyUsd = v;
      else if (state.market === 'vault') state.vaultAmtUsd = v;
      patchTicketCalcOnly();
      return;
    }

    if (el.id === 'lkStressSlider') {
      state.stressRatio = clamp(Number(el.value) / 100, 0.5, 1.5);
      // Update label & SVG smoothly without destroying the slider itself!
      const valLbl = el.parentElement?.querySelector('.lk-stress-val');
      if (valLbl) {
        valLbl.textContent = `${Math.round(state.stressRatio * 100)}%`;
        valLbl.classList.toggle('is-warn', state.stressRatio < 0.8);
      }
      const svgWrap = document.querySelector('[data-lk-amm-svg-wrap="1"]');
      const co = getSelectedAmm();
      if (svgWrap && co) {
        const tmp = document.createElement('div');
        tmp.innerHTML = renderAmmChart(co, state);
        const newSvg = tmp.querySelector('[data-lk-amm-svg-wrap="1"]');
        if (newSvg) svgWrap.innerHTML = newSvg.innerHTML;
        const fPill = document.querySelector('.lk-formula-pill');
        const newFPill = tmp.querySelector('.lk-formula-pill');
        if (fPill && newFPill) fPill.textContent = newFPill.textContent;
      }
      patchAssetHead();
      patchWatchlistList();
      patchTicketCalcOnly();
      if (state.benchTab === 'portfolio') patchBenchBody();
      return;
    }

    if (el.id === 'lkNodeVolSlider') {
      state.nodeVolUsd = Number(el.value);
      const lbl = document.getElementById('lkNodeVolLbl');
      if (lbl) lbl.textContent = fmtCompact(state.nodeVolUsd);
      patchAssetHead();
      patchStage();
      const rec = document.getElementById('lkTicketReceipt');
      if (rec) {
        const calc = computeNodeYield(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct);
        const isZh = state.lang === 'zh';
        rec.innerHTML = `
          <div class="lk-r-line is-hero"><span>${isZh ? '节点预计月收益' : 'Est. Monthly Payout'}</span><b class="num">${fmtUsd(calc.monthlyNodePayout)} AIUSD</b></div>
          <div class="lk-r-line"><span>${isZh ? '预计年化节点池' : 'Annualized Pool'}</span><b class="num is-buy">${fmtUsd(calc.annualNodePayout)}</b></div>
          <div class="lk-r-line"><span>${isZh ? '协议费率口径' : 'Protocol Fee Model'}</span><b class="num">${calc.feeRateLabel}</b></div>
          <div class="lk-r-line"><span>${isZh ? '社区入场保底' : 'User Gas Protection'}</span><b class="is-buy">${isZh ? 'Gas $0.00（100% 补贴）' : '100% Gas Rebated'}</b></div>
          <div class="lk-r-line"><span>${isZh ? '结算通道' : 'Settlement Rail'}</span><b class="num">AIUSD · MCP T+0</b></div>`;
      }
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
      if (state.calcOverlayEnabled && state.market === 'amm') patchStage();
    }
  });

  root.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'lkMcpSyncPos') {
      state.mcpSyncToPortfolio = el.checked;
      return;
    }
    if (el.dataset.lkCalcPin) {
      state.calcOverlayEnabled = el.checked;
      if (state.market === 'amm') patchStage();
    }
  });

  // AMM Chart Crosshair Hover (lightweight, only updates SVG when t changes)
  root.addEventListener('pointermove', (e) => {
    if (state.market !== 'amm') return;
    const svg = e.target.closest('[data-lk-amm-svg-wrap="1"] svg');
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 760;
    const tVal = Math.round(clamp(((relX - 50) / (760 - 74)) * 26, 1, 25) * 2) / 2;
    if (tVal !== state.hoverAmmT) {
      state.hoverAmmT = tVal;
      const svgWrap = document.querySelector('[data-lk-amm-svg-wrap="1"]');
      const co = getSelectedAmm();
      if (svgWrap && co) {
        const tmp = document.createElement('div');
        tmp.innerHTML = renderAmmChart(co, state);
        const newSvg = tmp.querySelector('[data-lk-amm-svg-wrap="1"]');
        if (newSvg) svgWrap.innerHTML = newSvg.innerHTML;
      }
    }
  });

  root.addEventListener('pointerleave', (e) => {
    if (e.target.closest?.('[data-lk-amm-svg-wrap="1"]') && state.hoverAmmT != null) {
      state.hoverAmmT = null;
      if (state.market === 'amm') patchStage();
    }
  }, true);

  // Forms: Copilot & Execution Order Submit
  root.addEventListener('submit', (e) => {
    if (e.target.id === 'lkCopilotForm') {
      e.preventDefault();
      const inp = document.getElementById('lkCopilotInput');
      if (!inp || !inp.value.trim()) return;
      const q = inp.value.trim();
      inp.value = '';
      askCopilot(q);
      return;
    }

    if (e.target.id === 'lkOrderForm') {
      e.preventDefault();
      let ok = false;
      if (state.market === 'amm') {
        const co = getSelectedAmm();
        if (co) ok = executeAmmOrder(co, state.side, state.faceValue, 'YOU');
      } else if (state.market === 'preipo') {
        ok = executePreipoOrder(getSelectedPreipo(), state.side, state.preipoQtyUsd);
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

// Start Live A2A Tape heartbeat (auto-pauses on hidden tab or user pause)
function startLiveTapeLoop() {
  setInterval(() => {
    if (document.hidden || state.tapePaused || !state.projects.length) return;
    state.tapeSeq += 1;
    const ev = generateLiveTapeEvent(state.projects, state.tapeSeq);
    pushTapeEvent(ev);
  }, 5200);
}

async function boot() {
  applyTheme();
  mountShell();
  bindEvents();
  await loadMarketData();
  patchAll();
  startLiveTapeLoop();
}

boot();
