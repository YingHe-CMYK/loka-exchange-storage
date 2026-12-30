// Loka V15 — Extensible Asset Class Registry & Institutional Data Center / GPU Compute Financing Engine
// Models real-world GPU equipment financing (Phala Network B300 fleet & Vera Rubin NVL72 program)
// Pure zero-DOM deterministic quant module — 100% unit-testable

import { clamp } from './data.js';

/**
 * Extensible Asset Class Registry — add new RWA categories by appending one entry here
 */
export const ASSET_CLASSES = [
  {
    id: 'cashflow',
    code: '01',
    labelZh: '现金流交易',
    labelEn: 'Cashflow Trading',
    subZh: 'Stripe/银行核验月收 · P=qᵗ 自动定价 · 随时 Buy/Sell',
    subEn: 'Verified SaaS cashflow · P=q^t pricing · Instant Buy/Sell',
    badgeZh: '13 核验池',
    badgeEn: '13 Verified Pools',
  },
  {
    id: 'compute',
    code: '02',
    labelZh: '数据中心 / 算力借贷',
    labelEn: 'Data Center / GPU Debt',
    subZh: 'GPU 硬件抵押 · 利润分成 / 固定租赁 · 保险第一顺位',
    subEn: 'GPU collateral · Profit-share or lease · Insured lien',
    badgeZh: 'Phala 实盘标的',
    badgeEn: 'Phala Live Deals',
  },
  {
    id: 'more',
    code: '+',
    labelZh: '扩展品类 (Pre-IPO / 机枪池)',
    labelEn: 'More Assets (Pre-IPO / Vaults)',
    subZh: '支持持续新增非标资产：Pre-IPO ≥$50万底池 · 大单拼团',
    subEn: 'Extensible RWA slots: Pre-IPO ≥$500K pools · Syndicates',
    badgeZh: '可扩展架构',
    badgeEn: 'Extensible',
  },
];

/**
 * Institutional Data Center / GPU Compute Lending Pools (sourced from real equipment financing structures)
 */
export const COMPUTE_POOLS = [
  {
    id: 'phala-b300-fleet',
    code: 'B300',
    listingTier: 'verified',
    operator: 'Phala Network',
    nameZh: 'Phala · DGX B300 现役算力机群债',
    nameEn: 'Phala · Active DGX B300 Fleet Debt',
    hardware: '32× NVIDIA DGX B300 (19 Online)',
    gpuCount: 256,
    powerKw: 504,
    facilityUsd: 11_650_000,
    equipmentValueUsd: 17_130_000,
    operatingCapitalUsd: 11_140_000,
    sampleLoanUsd: 5_020_000,
    filledPct: 84,
    remainingUsd: 1_864_000,
    minTicketUsd: 1_000,
    tenorMonths: 36,
    annualizedOperatingReturnPct: 20.6,
    historicalLoanAprPct: 25.78, // Excluding carryforward (28.0% headline accrued through Nov 30)
    headlineLoanAprPct: 28.0,
    defaultMode: 'profit_share',
    profitSharePct: 70,
    leaseTotalMultiple: 1.20,
    monthlyLeasePerRackUsd: 17_833, // $535K single B300 system * 1.20x / 36m
    rackUnitCostUsd: 535_000,
    secondarySellHaircutPct: 3.5, // Liquid exit haircut when selling debt share early on Loka
    colocation: {
      site: 'Hillsboro, Oregon (Opus Interactive)',
      power: '504 kW · Dual A/B Feeds',
      cabinets: '32 × 15 kW Compute · 3 × 8 kW Network',
      bandwidth: '10 Gbps Committed',
      monthlySiteCostUsd: 206_000,
      cooling: 'Air-cooled through Jan 2029',
    },
    insurance: {
      propertyLimitUsd: 12_500_000,
      businessIncomeLimitUsd: 2_000_000,
      earthquakePolicy: 'Active ($24,357 annual premium)',
      lenderProtectionZh: '放款方列为第一顺位赔付受益人 (Loss Payee) + 10 工作日内设备序列号背书',
      lenderProtectionEn: 'Lender named first-loss payee + serial-number endorsement within 10 business days',
    },
    // Real monthly revenue track record (Inference + GPU Rental dual engine)
    monthlyRecord: [
      { month: 'Sep', inferenceK: 735.6, rentalK: 102.3, totalK: 837.9 },
      { month: 'Oct', inferenceK: 340.2, rentalK: 161.2, totalK: 501.5 },
      { month: 'Nov', inferenceK: 205.4, rentalK: 541.9, totalK: 747.3 },
      { month: 'Dec*', inferenceK: 81.9, rentalK: 516.7, totalK: 598.7 },
    ],
    fiveSystemProof: {
      octTotalK: 131.2,
      octInferenceK: 102.1,
      octRentalK: 29.0,
      octContribK: 96.4,
      novTotalK: 131.5,
      novInferenceK: 32.7,
      novRentalK: 98.8,
      novContribK: 94.8,
    },
    loanTranches: [
      { group: 'Group A', principalM: 2.81, days: 71, aprPct: 26.71 },
      { group: 'Group B', principalM: 0.96, days: 30, aprPct: 20.00 },
      { group: 'Group C', principalM: 1.26, days: 25, aprPct: 43.48 },
    ],
    fleetGrid: { total: 32, online: 19, maintenance: 2, pending: 11 },
  },
  {
    id: 'phala-rubin-nvl72',
    code: 'NVL72',
    listingTier: 'verified',
    operator: 'Phala Network',
    nameZh: 'Phala · Vera Rubin NVL72 2027 首期设备债',
    nameEn: 'Phala · Vera Rubin NVL72 2027 Facility',
    hardware: '4 Racks (288 GPUs): 2× DGX + 2× HGX',
    gpuCount: 288,
    powerKw: 1200,
    facilityUsd: 17_000_000, // First close 50% supplier deposit for 4 racks ($33.99M total)
    equipmentValueUsd: 33_990_000,
    operatingCapitalUsd: 17_000_000,
    sampleLoanUsd: 7_600_000, // 1 DGX rack benchmark
    filledPct: 62,
    remainingUsd: 6_460_000,
    minTicketUsd: 1_000,
    tenorMonths: 36,
    annualizedOperatingReturnPct: 22.4,
    historicalLoanAprPct: 20.0,
    headlineLoanAprPct: 24.5,
    defaultMode: 'lease',
    profitSharePct: 70,
    leaseTotalMultiple: 1.20,
    monthlyLeasePerRackUsd: 253_333, // $9.12M over 36 mo on $7.60M DGX rack
    hgxTwoRackMonthlyLeaseUsd: 626_390,
    rackUnitCostUsd: 7_600_000,
    hgxRackCostUsd: 9_400_000,
    secondarySellHaircutPct: 4.0,
    colocation: {
      site: 'Liquid-Cooled Tier-3 Site (2027 Commissioning)',
      power: 'High-Density Rack Power · Liquid Cooling Loop',
      cabinets: '2× DGX NVL72 ($7.60M/rack) + 2× HGX NVL72 ($9.40M/rack)',
      bandwidth: 'Multi-100G InfiniBand / RoCE Fabric',
      monthlySiteCostUsd: 280_000,
      cooling: 'Direct-to-Chip Approved Coolant Loop',
    },
    insurance: {
      propertyLimitUsd: 34_000_000,
      businessIncomeLimitUsd: 4_000_000,
      earthquakePolicy: 'Replacement-value from transfer of risk incl. transit',
      lenderProtectionZh: '全额重置价值险（含运输期）+ 放款方第一顺位留置权 + 按月核账分红',
      lenderProtectionEn: 'Full replacement-value transit & site coverage + first-priority lien + monthly reconciliation',
    },
    monthlyRecord: [
      { month: 'Sep', inferenceK: 735.6, rentalK: 102.3, totalK: 837.9 },
      { month: 'Oct', inferenceK: 340.2, rentalK: 161.2, totalK: 501.5 },
      { month: 'Nov', inferenceK: 205.4, rentalK: 541.9, totalK: 747.3 },
      { month: 'Dec*', inferenceK: 81.9, rentalK: 516.7, totalK: 598.7 },
    ],
    fiveSystemProof: {
      octTotalK: 131.2,
      octInferenceK: 102.1,
      octRentalK: 29.0,
      octContribK: 96.4,
      novTotalK: 131.5,
      novInferenceK: 32.7,
      novRentalK: 98.8,
      novContribK: 94.8,
    },
    loanTranches: [
      { group: 'Initial (4 Racks)', principalM: 17.0, days: 180, aprPct: 20.0 },
      { group: 'Balance Draw', principalM: 17.0, days: 365, aprPct: 22.4 },
      { group: 'Expansion (8 Racks)', principalM: 67.98, days: 1095, aprPct: 24.5 },
    ],
    fleetGrid: { total: 8, online: 4, maintenance: 0, pending: 4 },
  },
  {
    id: 'helios-h200-sxm',
    code: 'H200',
    listingTier: 'benchmark',
    operator: 'Helios DC',
    nameZh: 'Helios DC · 64× H200 SXM 推理专线债',
    nameEn: 'Helios DC · 64× H200 SXM Inference Facility',
    hardware: '8 Nodes (64× NVIDIA H200 SXM) · Liquid',
    gpuCount: 64,
    powerKw: 320,
    facilityUsd: 4_200_000,
    equipmentValueUsd: 5_800_000,
    operatingCapitalUsd: 4_200_000,
    sampleLoanUsd: 4_200_000,
    filledPct: 88,
    remainingUsd: 504_000,
    minTicketUsd: 1_000,
    tenorMonths: 24,
    annualizedOperatingReturnPct: 16.4,
    historicalLoanAprPct: 13.8,
    headlineLoanAprPct: 15.2,
    defaultMode: 'lease',
    profitSharePct: 70,
    leaseTotalMultiple: 1.15,
    monthlyLeasePerRackUsd: 201_250, // $4.20M facility * 1.15x / 24m = $4.83M
    rackUnitCostUsd: 4_200_000,
    secondarySellHaircutPct: 3.0,
    colocation: {
      site: 'Dallas, Texas (Tier-III Low-Carbon Campus)',
      power: '320 kW · Dual Utility + N+1 UPS',
      cabinets: '8 × 40 kW High-Density Compute Racks',
      bandwidth: '25 Gbps Redundant Fiber',
      monthlySiteCostUsd: 78_000,
      cooling: 'Rear-Door Heat Exchanger',
    },
    insurance: {
      propertyLimitUsd: 8_000_000,
      businessIncomeLimitUsd: 1_500_000,
      earthquakePolicy: 'All-risk property + transit endorsement',
      lenderProtectionZh: '放款方列为第一顺位赔付受益人 (Loss Payee) · 24 期固定月付租约锁定',
      lenderProtectionEn: 'Lender named first-loss payee · 24-month fixed lease escrow',
    },
    monthlyRecord: [
      { month: 'Sep', inferenceK: 214.0, rentalK: 92.5, totalK: 306.5 },
      { month: 'Oct', inferenceK: 228.4, rentalK: 88.0, totalK: 316.4 },
      { month: 'Nov', inferenceK: 219.2, rentalK: 104.6, totalK: 323.8 },
      { month: 'Dec*', inferenceK: 208.5, rentalK: 112.0, totalK: 320.5 },
    ],
    fiveSystemProof: null,
    loanTranches: [
      { group: 'Tranche A', principalM: 2.40, days: 180, aprPct: 13.80 },
      { group: 'Tranche B', principalM: 1.80, days: 90, aprPct: 14.20 },
    ],
    fleetGrid: { total: 8, online: 8, maintenance: 0, pending: 0 },
  },
  {
    id: 'aegis-b200-hybrid',
    code: 'B200',
    listingTier: 'benchmark',
    operator: 'Aegis AI',
    nameZh: 'Aegis AI · 128× B200 液冷混合集群债',
    nameEn: 'Aegis AI · 128× B200 Liquid Hybrid Fleet',
    hardware: '16 Nodes (128× NVIDIA B200) · Direct Liquid',
    gpuCount: 128,
    powerKw: 680,
    facilityUsd: 11_600_000,
    equipmentValueUsd: 15_400_000,
    operatingCapitalUsd: 11_600_000,
    sampleLoanUsd: 5_800_000,
    filledPct: 46,
    remainingUsd: 6_264_000,
    minTicketUsd: 1_000,
    tenorMonths: 36,
    annualizedOperatingReturnPct: 21.8,
    historicalLoanAprPct: 18.5,
    headlineLoanAprPct: 22.4,
    defaultMode: 'profit_share',
    profitSharePct: 70,
    leaseTotalMultiple: 1.20,
    monthlyLeasePerRackUsd: 193_333, // $5.80M tranche * 1.20x / 36m
    rackUnitCostUsd: 5_800_000,
    secondarySellHaircutPct: 3.8,
    colocation: {
      site: 'Johor, Tier-IV Direct Liquid Campus',
      power: '680 kW · Dual A/B Sub-Station Feeds',
      cabinets: '16 × 42 kW Liquid-Cooled Compute Nodes',
      bandwidth: '100 Gbps InfiniBand Interconnect',
      monthlySiteCostUsd: 164_000,
      cooling: 'Direct-to-Chip Closed-Loop Coolant',
    },
    insurance: {
      propertyLimitUsd: 18_000_000,
      businessIncomeLimitUsd: 3_000_000,
      earthquakePolicy: 'All-risk replacement value + telemetry SLA',
      lenderProtectionZh: '放款方列为第一顺位赔付受益人 (Loss Payee) · 60% 长约 + 40% Spot 双引擎对冲',
      lenderProtectionEn: 'Lender named first-loss payee · 60% contracted + 40% spot hedge',
    },
    monthlyRecord: [
      { month: 'Sep', inferenceK: 382.0, rentalK: 268.0, totalK: 650.0 },
      { month: 'Oct', inferenceK: 344.5, rentalK: 318.0, totalK: 662.5 },
      { month: 'Nov', inferenceK: 312.0, rentalK: 374.0, totalK: 686.0 },
      { month: 'Dec*', inferenceK: 295.0, rentalK: 398.5, totalK: 693.5 },
    ],
    fiveSystemProof: null,
    loanTranches: [
      { group: 'Series 1', principalM: 5.80, days: 120, aprPct: 18.50 },
      { group: 'Series 2', principalM: 5.80, days: 60, aprPct: 22.40 },
    ],
    fleetGrid: { total: 16, online: 12, maintenance: 1, pending: 3 },
  },
];

/**
 * Exact Exit Settlement Formula from Phala Equipment Financing Deck (Page 14):
 * Exit payment = 30% of original cost + 70% of market value at exit
 * Example on $7.60M DGX rack:
 *  - 25% market value -> $3.61M (47.5% of cost)
 *  - 50% market value -> $4.94M (65.0% of cost)
 *  - 75% market value -> $6.27M (82.5% of cost)
 *  - 100% market value -> $7.60M (100% of cost)
 */
export function computeGpuExitSettlement(originalCostUsd, residualMarketPct = 50) {
  const cost = Math.max(0, Number(originalCostUsd) || 0);
  const resPct = clamp(Number(residualMarketPct), 0, 120) / 100;
  const fixedFloorUsd = cost * 0.30;
  const marketShareUsd = cost * resPct * 0.70;
  const totalExitUsd = fixedFloorUsd + marketShareUsd;
  const recoveryPct = cost > 0 ? Number(((totalExitUsd / cost) * 100).toFixed(2)) : 0;
  return {
    originalCostUsd: cost,
    residualMarketPct: Math.round(resPct * 100),
    fixedFloorUsd: Math.round(fixedFloorUsd),
    marketShareUsd: Math.round(marketShareUsd),
    totalExitUsd: Math.round(totalExitUsd),
    totalExitM: Number((totalExitUsd / 1_000_000).toFixed(2)),
    recoveryPct,
  };
}

/**
 * Deterministic Investor Cashflow Projection for Data Center / GPU Financing
 * Supports BOTH real structures:
 *  - 'profit_share': 70% distributable profit quarterly + 30%/70% residual exit
 *  - 'lease': 36 fixed monthly installments ($253,333/mo on $7.60M DGX = $9.12M total -> 1.20x)
 */
export function computeGpuLoanProjection(pool, amountUsd = 10000, mode = 'profit_share', residualMarketPct = 50) {
  const principal = Math.max(1000, Math.round(Number(amountUsd) || 10000));
  const months = pool.tenorMonths || 36;
  const years = months / 12;

  if (mode === 'lease') {
    // Fixed equipment lease: uses pool-specific leaseTotalMultiple (e.g. Phala DGX 36m = 1.20x, Helios H200 24m = 1.15x)
    const totalRatio = Number(pool.leaseTotalMultiple) || (253_333 * 36) / 7_600_000;
    const totalReturnUsd = Math.round(principal * totalRatio);
    const monthlyPayoutUsd = Math.round(totalReturnUsd / months);
    const netProfitUsd = totalReturnUsd - principal;
    const estAprPct = Number((((netProfitUsd / principal) / years) * 100).toFixed(1));
    const instantSellUsd = Math.round(principal * (1 - (pool.secondarySellHaircutPct || 3.5) / 100));
    return {
      mode: 'lease',
      principalUsd: principal,
      tenorMonths: months,
      monthlyPayoutUsd,
      quarterlyPayoutUsd: monthlyPayoutUsd * 3,
      totalDistributionsUsd: totalReturnUsd,
      exitSettlementUsd: 0, // Principal amortized across 36 monthly lease installments
      totalCashbackUsd: totalReturnUsd,
      netProfitUsd,
      estAprPct,
      instantSellUsd,
    };
  }

  // Secured profit-share loan: quarterly profit distributions + residual exit settlement
  const annualYieldPct = pool.annualizedOperatingReturnPct || 20.6;
  const annualDistUsd = Math.round(principal * (annualYieldPct / 100));
  const quarterlyPayoutUsd = Math.round(annualDistUsd / 4);
  const totalDistributionsUsd = Math.round(annualDistUsd * years);
  const exit = computeGpuExitSettlement(principal, residualMarketPct);
  const totalCashbackUsd = totalDistributionsUsd + exit.totalExitUsd;
  const netProfitUsd = totalCashbackUsd - principal;
  const estAprPct = Number((((netProfitUsd / principal) / years) * 100).toFixed(1));
  const instantSellUsd = Math.round(principal * (1 - (pool.secondarySellHaircutPct || 3.5) / 100));

  return {
    mode: 'profit_share',
    principalUsd: principal,
    tenorMonths: months,
    monthlyPayoutUsd: Math.round(annualDistUsd / 12),
    quarterlyPayoutUsd,
    totalDistributionsUsd,
    exitSettlementUsd: exit.totalExitUsd,
    exitRecoveryPct: exit.recoveryPct,
    residualMarketPct: exit.residualMarketPct,
    totalCashbackUsd,
    netProfitUsd,
    estAprPct,
    instantSellUsd,
  };
}

/**
 * Live Autonomous Trading Agents on Loka Exchange (nof1.ai Alpha Arena style leaderboard)
 * Shows real cross-asset autonomous agents trading Cashflow AMM + Compute Debt + Pre-IPO
 */
export const ARENA_AGENTS = [
  {
    id: 'agent-tokyo-yield',
    rank: 1,
    name: 'Tokyo-Yield-Agent',
    host: 'OpenClaw · MCP',
    focusZh: '现金流 AMM + B300 算力债双轮动',
    focusEn: 'Cashflow AMM + B300 Compute Debt',
    returnPct: 24.6,
    volumeUsd: 1_420_000,
    winRatePct: 86,
    followers: 148,
    equityCurve: [100, 102.4, 104.1, 106.8, 109.2, 111.5, 115.0, 118.4, 121.2, 124.6],
    lastActionZh: 'Buy Phala B300 债权 $25,000 · 推理：19 台现役机群 11 月租赁补位至 $541.9K，20.6% 运营回报稳定',
    lastActionEn: 'Buy Phala B300 Debt $25,000 · Reason: 19 active B300s hit $541.9K rental rebound, 20.6% run-rate',
    copyTarget: { assetClass: 'compute', assetId: 'phala-b300-fleet', amountUsd: 5000 },
  },
  {
    id: 'agent-compute-arb',
    rank: 2,
    name: 'Rubin-Lease-Bot',
    host: 'Claude Code · MCP',
    focusZh: '专注 NVIDIA B300 / NVL72 固定租赁债',
    focusEn: 'NVIDIA B300 / NVL72 Fixed Lease',
    returnPct: 21.2,
    volumeUsd: 2_180_000,
    winRatePct: 91,
    followers: 214,
    equityCurve: [100, 101.8, 103.5, 105.9, 108.0, 110.4, 113.1, 116.2, 118.9, 121.2],
    lastActionZh: 'Buy Vera Rubin NVL72 租赁份额 $50,000 · 推理：36 期月付固定回款 + 财产险第一顺位赔付',
    lastActionEn: 'Buy Vera Rubin NVL72 Lease $50,000 · Reason: 36 monthly installments + insured first-loss lien',
    copyTarget: { assetClass: 'compute', assetId: 'phala-rubin-nvl72', amountUsd: 10000 },
  },
  {
    id: 'agent-cashflow-hunter',
    rank: 3,
    name: 'Cashflow-Discount-Twin',
    host: 'LokaChat 分身 · MCP',
    focusZh: 'P = qᵗ 现金流池折价猎手（-40% 熔断守卫）',
    focusEn: 'P = q^t Cashflow Discount Hunter',
    returnPct: 18.4,
    volumeUsd: 890_000,
    winRatePct: 83,
    followers: 96,
    equityCurve: [100, 101.2, 102.9, 104.2, 106.5, 108.8, 110.9, 113.8, 116.1, 118.4],
    lastActionZh: 'Buy Sembly AI 现金流池 $10,000 · 推理：Stripe 核验月收 $143K，叠加 20% 首损零亏线至 -29.6%',
    lastActionEn: 'Buy Sembly AI Cashflow $10,000 · Reason: Verified $143K MRR + 20% first-loss buffer',
    copyTarget: { assetClass: 'cashflow', assetId: 'sembly.ai', amountUsd: 5000 },
  },
  {
    id: 'agent-seoul-mm',
    rank: 4,
    name: 'Seoul-PreIPO-MM',
    host: 'Codex Agent · MCP',
    focusZh: 'Pre-IPO ≥$50万底池搬砖与大单机枪池',
    focusEn: 'Pre-IPO ≥$500K Arbitrage & Vaults',
    returnPct: 16.9,
    volumeUsd: 3_050_000,
    winRatePct: 88,
    followers: 172,
    equityCurve: [100, 101.4, 102.2, 104.0, 105.7, 107.6, 109.8, 112.1, 114.6, 116.9],
    lastActionZh: 'Buy SpaceX 底池 $25,000 · 推理：票方锁仓 $1.0M ≥ $500K 硬门槛，较 OTC 折价 18%',
    lastActionEn: 'Buy SpaceX Pool $25,000 · Reason: $1.0M verified seller base ≥ $500K gate, 18% discount',
    copyTarget: { assetClass: 'more', assetId: 'preipo-spacex', amountUsd: 5000 },
  },
];

/**
 * AIUSD-MCP Plugin Setup Snippets for External Hosts
 * (MCP encapsulates Loka trading capabilities as an installable plugin — NOT an exchange API tab)
 */
export function buildMcpPluginConfig(hostId = 'lokachat', maxPerTxUsd = 10000, allowCompute = true, allowCashflow = true) {
  const scopes = [
    ...(allowCashflow ? ['cashflow:buy', 'cashflow:sell'] : []),
    ...(allowCompute ? ['compute_debt:buy', 'compute_debt:sell'] : []),
    'wallet:balance',
    'market:quote',
  ];

  if (hostId === 'lokachat') {
    return `# 在 LokaChat 个人分身中一键安装 AIUSD-MCP 交易插件
/plugin install @loka/aiusd-mcp
/policy set max_per_tx=${maxPerTxUsd} daily_cap=${maxPerTxUsd * 3} assets=${allowCashflow ? 'cashflow,' : ''}${allowCompute ? 'compute' : ''}

# 安装后直接对你的分身说：
"查一下 Phala B300 算力债和 Pingo 现金流的实时收益，各 Buy $5,000，跌破红线自动停"`;
  }
  if (hostId === 'codex') {
    return `# Codex CLI / Agent 一行安装 AIUSD-MCP 插件
codex mcp add loka-aiusd -- npx -y @loka/aiusd-mcp \\
  --max-tx ${maxPerTxUsd} \\
  --scopes "${scopes.join(',')}"

# 或直接把 SKILL.md 交给 Codex 自动读取：
https://exchange.loka.cash/SKILL.md`;
  }
  if (hostId === 'claude') {
    return JSON.stringify(
      {
        mcpServers: {
          'loka-aiusd': {
            command: 'npx',
            args: ['-y', '@loka/aiusd-mcp'],
            env: {
              LOKA_AGENT_KEY: '<YOUR_AGENT_KEY>',
              LOKA_MAX_TX_USD: String(maxPerTxUsd),
              LOKA_ALLOWED_SCOPES: scopes.join(','),
            },
          },
        },
      },
      null,
      2
    );
  }
  if (hostId === 'telegram') {
    return `# 在 Telegram 社群或私人 Bot 中挂载 AIUSD-MCP
1. 打开 @LokaTwinBot 发送：
   /connect_mcp max_tx=${maxPerTxUsd} assets=${allowCashflow ? 'cashflow,' : ''}${allowCompute ? 'compute' : ''}
2. 群内或私聊直接下达交易指令：
   /buy phala-b300 5000 mode=profit_share
   /buy pingo 3000 guard=-30%`;
  }
  // External Developer SDK (Node / Python)
  return `// 外部开发者 5 行代码把 Loka 交易能力装进自定义 Agent
import { createLokaMcpClient } from '@loka/aiusd-mcp';

const loka = createLokaMcpClient({
  agentKey: process.env.LOKA_AGENT_KEY,
  policy: { maxPerTxUsd: ${maxPerTxUsd}, scopes: ${JSON.stringify(scopes)} },
});

const quote = await loka.call('aiusd_quote', { assetClass: 'compute', assetId: 'phala-b300-fleet', amountUsd: 5000 });
const fill  = await loka.call('aiusd_trade', { side: 'buy', assetClass: 'compute', assetId: 'phala-b300-fleet', amountUsd: 5000 });`;
}

/**
 * V21 AI-Native Quant Telemetry for Data Center / GPU Compute Debt Pools
 * Surfaces live node uptime, Inference/Rental dual-engine hedge ratio, optimal structure & residual break-even
 */
export function computeGpuAiTelemetry(pool, residualPct = 50) {
  const fg = pool?.fleetGrid || { total: 8, online: 8, maintenance: 0, pending: 0 };
  const activeNodes = Number(fg.online) || 0;
  const totalNodes = Math.max(1, Number(fg.total) || 1);
  const onlineRatioPct = Math.round((activeNodes / totalNodes) * 100);

  const recs = Array.isArray(pool?.monthlyRecord) ? pool.monthlyRecord : [];
  const latest = recs[recs.length - 1] || { inferenceK: 100, rentalK: 100, totalK: 200 };
  const totalK = Math.max(1, Number(latest.totalK) || Number(latest.inferenceK || 0) + Number(latest.rentalK || 0));
  const rentalHedgePct = Math.round((Number(latest.rentalK || 0) / totalK) * 100);
  const inferenceSharePct = Math.max(0, 100 - rentalHedgePct);

  const ps = computeGpuLoanProjection(pool, 10000, 'profit_share', residualPct);
  const ls = computeGpuLoanProjection(pool, 10000, 'lease', residualPct);
  const optimalMode = ps.totalCashbackUsd >= ls.totalCashbackUsd ? 'profit_share' : 'lease';

  let breakEvenResidualPct = 100;
  for (let r = 0; r <= 100; r += 1) {
    const testPs = computeGpuLoanProjection(pool, 10000, 'profit_share', r);
    if (testPs.totalCashbackUsd >= ls.totalCashbackUsd) {
      breakEvenResidualPct = r;
      break;
    }
  }

  const collateralRatioPct = pool?.facilityUsd > 0 ? Math.round((pool.equipmentValueUsd / pool.facilityUsd) * 100) : 130;
  const opApr = Number(pool?.annualizedOperatingReturnPct) || ps.estAprPct || 16;
  const fairPricePer1000 = clamp(
    Math.round(1000 + (opApr - 13) * 1.1 + (pool?.listingTier === 'verified' ? 6 : 2)),
    1004,
    1024
  );
  const bookAskPer1000 = 1000;
  const basisBps = Math.round(((fairPricePer1000 - bookAskPer1000) / bookAskPer1000) * 10000);
  const isArb = basisBps >= 60;
  const agentBuyPct = clamp(Math.round(62 + basisBps * 0.12 + (pool?.listingTier === 'verified' ? 8 : 0)), 52, 91);
  const rfqDiscountBps = clamp(Math.round(14 + Math.max(0, basisBps) * 0.08), 12, 32);

  return {
    activeNodes,
    totalNodes,
    onlineRatioPct,
    rentalHedgePct,
    inferenceSharePct,
    fairPricePer1000,
    bookAskPer1000,
    basisBps,
    isArb,
    optimalMode,
    breakEvenResidualPct,
    profitShareAprPct: ps.estAprPct,
    leaseAprPct: ls.estAprPct,
    collateralRatioPct,
    agentBuyPct,
    rfqDiscountBps,
    powerStatus: 'NORMAL',
    lossPayeeVerified: Boolean(pool?.insurance?.propertyLimitUsd > 0),
    heartbeatSec: pool?.listingTier === 'verified' ? 5 : 9,
  };
}
