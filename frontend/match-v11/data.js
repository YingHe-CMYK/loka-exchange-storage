// Loka V11 A2A Privacy Exchange — Quantitative Engine, Market Config & Safe Formatters

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export function fmtUsd(n, decimals = 0) {
  const num = Number(n);
  if (!Number.isFinite(num)) return '$0';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  return `${sign}$${abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function fmtSignedUsd(n, decimals = 0) {
  const num = Number(n);
  if (!Number.isFinite(num) || num === 0) return '$0';
  return `${num > 0 ? '+' : '-'}$${Math.abs(num).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function fmtCompact(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || num === 0) return '$0';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000).toLocaleString('en-US')}K`;
  return `${sign}$${Math.round(abs)}`;
}

export function hashCode(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

export function shortHash(seed) {
  const hex1 = hashCode(seed + ':a').toString(16).padStart(8, '0').slice(0, 4);
  const hex2 = hashCode(seed + ':b').toString(16).padStart(8, '0').slice(0, 4);
  return `0x${hex1}…${hex2}`;
}

export const ICON_PALETTE = [
  ['rgba(16,185,129,0.16)', '#34D399'],
  ['rgba(56,189,248,0.16)', '#38BDF8'],
  ['rgba(20,184,166,0.16)', '#2DD4BF'],
  ['rgba(245,158,11,0.16)', '#FBBF24'],
  ['rgba(167,139,250,0.16)', '#A78BFA'],
  ['rgba(244,63,94,0.14)', '#FB7185'],
];

// Fallback verified-style demo roster aligned with backend/api/debt-desk.mjs SEED_ROSTER
export const SEED_FALLBACK_ASSETS = [
  { domain: 'pingo.ai', name: 'Pingo', category: 'Consumer AI Language', mrr: 200000, growth: 31.5 },
  { domain: 'sembly.ai', name: 'Sembly AI', category: 'Enterprise Meeting AI', mrr: 143000, growth: 18.5 },
  { domain: 'moltsets.com', name: 'MoltSets', category: 'B2B AI Workflow SaaS', mrr: 118141, growth: 42.8 },
  { domain: 'gojiberry.ai', name: 'Gojiberry AI', category: 'AI GTM & Sales Agents', mrr: 112000, growth: 44.0 },
  { domain: 'patientdesk.ai', name: 'Patientdesk.ai', category: 'AI Clinic Voice Desk', mrr: 50000, growth: 39.0 },
  { domain: 'screenpipe.com', name: 'screenpipe', category: 'AI Memory Infrastructure', mrr: 50000, growth: 65.0 },
  { domain: 'larkagents.com', name: 'Lark', category: 'Supply Chain AI Agents', mrr: 20900, growth: 104.0 },
];

// Calibrated Pre-IPO 3-Layer Pools (every bid/ask spread matches exact bps math)
export const PREIPO_POOLS = [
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

export const AGENT_VAULTS = [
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

export const LOCAL_NODES = [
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

export function normalizeDiscoveryProject(raw, idx = 0) {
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
export function computePoolPricing(company, stressRatio = 1.0) {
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
export function computePreipoSnapshot(pool, otcShockBps = 0) {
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

export function computeVaultSnapshot(vault, userContrib = null, simExtra = null) {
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

export function computeNodeYield(volumeUsd, feeModel = 'blended', tierPct = 45) {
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
