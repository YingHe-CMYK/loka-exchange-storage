// ../web/match-v12/data.js
var esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), clamp = (n, min, max) => Math.min(max, Math.max(min, n));
function fmtUsd(n, decimals = 0) {
  let num = Number(n);
  if (!Number.isFinite(num)) return "$0";
  let sign = num < 0 ? "-" : "", abs = Math.abs(num);
  return `${sign}$${abs.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })}`;
}
function fmtCompact(n) {
  let num = Number(n);
  if (!Number.isFinite(num) || num === 0) return "$0";
  let sign = num < 0 ? "-" : "", abs = Math.abs(num);
  return abs >= 1e6 ? `${sign}$${(abs / 1e6).toFixed(2).replace(/\.?0+$/, "")}M` : abs >= 1e3 ? `${sign}$${Math.round(abs / 1e3).toLocaleString("en-US")}K` : `${sign}$${Math.round(abs)}`;
}
function hashCode(str) {
  let h = 2166136261, s = String(str || "");
  for (let i = 0; i < s.length; i += 1)
    h ^= s.charCodeAt(i), h = Math.imul(h, 16777619);
  return Math.abs(h >>> 0);
}
var ICON_TONES = ["emerald", "sky", "teal", "amber", "violet", "rose", "indigo"], SEED_FALLBACK_ASSETS = [
  { domain: "pingo.ai", name: "Pingo", category: "Consumer AI Language", mrr: 2e5, growth: 31.5 },
  { domain: "sembly.ai", name: "Sembly AI", category: "Enterprise Meeting AI", mrr: 143e3, growth: 18.5 },
  { domain: "moltsets.com", name: "MoltSets", category: "B2B AI Workflow SaaS", mrr: 118141, growth: 42.8 },
  { domain: "gojiberry.ai", name: "Gojiberry AI", category: "AI GTM & Sales Agents", mrr: 112e3, growth: 44 },
  { domain: "patientdesk.ai", name: "Patientdesk.ai", category: "AI Clinic Voice Desk", mrr: 5e4, growth: 39 },
  { domain: "screenpipe.com", name: "screenpipe", category: "AI Memory Infrastructure", mrr: 5e4, growth: 65 },
  { domain: "larkagents.com", name: "Lark", category: "Supply Chain AI Agents", mrr: 20900, growth: 104 }
];
function normalizeDiscoveryProject(raw, idx = 0) {
  let dom = String(raw?.domain || "").trim().toLowerCase(), mrr = raw?.mrr != null && Number.isFinite(Number(raw.mrr)) && Number(raw.mrr) > 0 ? Number(raw.mrr) : 0;
  if (!dom || mrr <= 0) return null;
  let seed = hashCode(dom || String(idx)), tone = ICON_TONES[seed % ICON_TONES.length], initials = String(raw.name || dom).replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, "").slice(0, 2).toUpperCase() || "AI", growth = raw.growth != null && raw.growth !== "" && Number.isFinite(Number(raw.growth)) ? Number(raw.growth) : null, unpaidMonthsBase = 8 + seed % 5, gFactor = clamp((growth ?? 18) / 100, -0.15, 0.8), spark = Array.from({ length: 7 }, (_, i) => {
    let prog = i / 6, wave = Math.sin(seed + i * 1.15) * 0.035;
    return Math.round(mrr * (1 - gFactor * 0.32 * (1 - prog) + wave));
  });
  return {
    domain: dom,
    code: initials,
    tone,
    name: String(raw.name || dom),
    category: String(raw.category || "AI SaaS"),
    mrr,
    growth,
    q: 0.99,
    unpaidMonthsBase,
    spark
  };
}
function computePoolPricing(company, stressRatio = 1) {
  let engine = company?.engine, quoted = !!(engine?.ask_e4 && engine.bid_e4 && engine.months_to_repay), parsedRatio = Number(stressRatio), ratio = clamp(Number.isFinite(parsedRatio) ? parsedRatio : 1, 0.5, 1.5), rawRev30d = Math.max(15e3, Number(company?.mrr) || 17e4), rev30d = Math.round(rawRev30d * ratio), m = Math.max(1e3, Math.round(rev30d * 0.1)), U = Math.round(rawRev30d * (quoted ? engine.months_to_repay : company?.unpaidMonthsBase || 10) * 0.1), t = Number((U / m).toFixed(1)), q = quoted && engine.trust_e4 / 1e4 || company?.q || 0.99, useQuote = quoted && ratio === 1, buyRate = useQuote ? engine.ask_e4 / 1e4 : Math.pow(q, t), rawSellRate = buyRate * buyRate, sellRate = useQuote ? engine.bid_e4 / 1e4 : Math.min(0.9, rawSellRate), buyPer1000 = useQuote ? engine.ask_e4 / 10 : Math.round(1e3 * buyRate), profitPer1000 = Math.round((1e3 - buyPer1000) * 10) / 10, yieldPct = Number(((1e3 - buyPer1000) / Math.max(1, buyPer1000) * 100).toFixed(1)), sellPer1000 = useQuote ? engine.bid_e4 / 10 : Math.round(1e3 * sellRate), sellInstant85 = Math.round(sellPer1000 * 0.85), sellHold15 = sellPer1000 - sellInstant85, riskState = "NORMAL";
  ratio <= 0.6 ? riskState = "AI_RISK_PAUSE" : ratio <= 0.75 && (riskState = "WATCH");
  let baseM = Math.max(1e3, Math.round(rawRev30d * 0.1)), baseT = Number((U / baseM).toFixed(1)), baseBuyRate = Math.pow(q, baseT), pauseTThreshold = Number((baseT / 0.6).toFixed(1));
  return {
    quoted,
    ratio,
    rawRev30d,
    rev30d,
    m,
    U,
    t,
    q,
    buyRate,
    sellRate,
    sellCapped: rawSellRate > 0.9,
    buyPer1000,
    profitPer1000,
    yieldPct,
    sellPer1000,
    sellInstant85,
    sellHold15,
    riskState,
    baseT,
    baseBuyRate,
    pauseTThreshold,
    poolDepthUsd: Math.round(U * 1.45)
  };
}
function computeWaterfallScenarios(company, stressRatio = 1, faceValue = 5e3) {
  let pr = computePoolPricing(company, stressRatio), F = Math.max(100, Math.round(Number(faceValue) || 5e3)), C = Math.round(F * pr.buyRate), lokaReserve = Math.round(F * 0.2), noShieldBreakevenDropPct = Number(((1 - pr.buyRate) * 100).toFixed(1)), breakevenDropPct = Number((Math.min(1, 1 + 0.2 - pr.buyRate) * 100).toFixed(1)), calcRow = (dropPct, labelZh, labelEn, isCurrent = !1) => {
    let d = clamp(dropPct, 0, 100) / 100, grossCollected = Math.round(F * (1 - d)), shortfall = Math.max(0, F - grossCollected), lokaAbsorbed = Math.min(shortfall, lokaReserve), lokaRemaining = lokaReserve - lokaAbsorbed, buyerPayout = Math.min(F, grossCollected + lokaAbsorbed), netWithLoka = buyerPayout - C, netWithoutLoka = grossCollected - C, buyerPrincipalLoss = Math.max(0, C - buyerPayout), noShieldPrincipalLoss = Math.max(0, C - grossCollected);
    return {
      dropPct,
      labelZh,
      labelEn,
      isCurrent,
      grossCollected,
      shortfall,
      lokaAbsorbed,
      lokaRemaining,
      buyerPayout,
      netWithLoka,
      roiWithLokaPct: Number((netWithLoka / Math.max(1, C) * 100).toFixed(1)),
      netWithoutLoka,
      roiWithoutLokaPct: Number((netWithoutLoka / Math.max(1, C) * 100).toFixed(1)),
      buyerPrincipalLoss,
      principalSavedByLoka: noShieldPrincipalLoss - buyerPrincipalLoss,
      shieldStatus: lokaAbsorbed === 0 ? "INTACT" : lokaRemaining > 0 ? "ABSORBING" : "DEPLETED"
    };
  }, rows = [
    calcRow(0, "\u6B63\u5E38 (100%)", "Base (100%)"),
    calcRow(20, "\u8425\u6536 -20%", "Rev -20%"),
    calcRow(30, "\u8425\u6536 -30%", "Rev -30%"),
    calcRow(50, "\u8425\u6536 -50%", "Rev -50%")
  ], liveDropPct = Math.max(0, Math.round((1 - pr.ratio) * 100)), liveRow = calcRow(
    liveDropPct,
    pr.ratio >= 1 ? `\u5F53\u524D (${Math.round(pr.ratio * 100)}%)` : `\u5F53\u524D -${liveDropPct}%`,
    pr.ratio >= 1 ? `Live (${Math.round(pr.ratio * 100)}%)` : `Live -${liveDropPct}%`,
    !0
  );
  return {
    F,
    C,
    buyRate: pr.buyRate,
    t: pr.t,
    lokaReserve,
    noShieldBreakevenDropPct,
    breakevenDropPct,
    rows,
    liveRow,
    riskState: pr.riskState
  };
}
function computeCashflowAiTelemetry(company, stressRatio = 1) {
  let pr = computePoolPricing(company, stressRatio), ratio = clamp(Number.isFinite(Number(stressRatio)) ? Number(stressRatio) : 1, 0.5, 1.5), spark = Array.isArray(company?.spark) && company.spark.length >= 2 ? company.spark : [100, 104, 108], momPct = Number(((spark[spark.length - 1] - spark[0]) / Math.max(1, spark[0]) * 100).toFixed(1)), modelAdj = pr.riskState === "AI_RISK_PAUSE" ? -18 : pr.riskState === "WATCH" ? -4 : Math.round(clamp(4 + Math.max(0, momPct) * 0.55 + ((company?.mrr || 0) >= 8e4 ? 5 : 2), 3, 20)), fairPer1000 = Math.round(clamp(pr.buyPer1000 + modelAdj, 510, 995) * 10) / 10, basisBps = pr.buyPer1000 > 0 ? Math.round((fairPer1000 - pr.buyPer1000) / pr.buyPer1000 * 1e4) : 0, isArb = basisBps >= 60 && pr.riskState === "NORMAL", netRetPct = pr.buyPer1000 > 0 ? Number(((1e3 - pr.buyPer1000) / pr.buyPer1000 * 100).toFixed(1)) : 0, zeroLossDropPct = Number((20 + netRetPct).toFixed(1)), haltDistancePct = Math.max(0, Math.round((ratio - 0.6) * 100)), dropPct = Math.max(0, Math.round((1 - ratio) * 100)), bufferRemainPct = clamp(Math.round((20 - Math.min(20, dropPct)) / 20 * 100), 0, 100), spreadPct = pr.buyPer1000 > 0 ? Number(((pr.buyPer1000 - pr.sellPer1000) / pr.buyPer1000 * 100).toFixed(2)) : 0, agentBuyPct = pr.riskState === "AI_RISK_PAUSE" ? 18 : clamp(Math.round(56 + basisBps * 0.13 + (momPct > 5 ? 7 : 0)), 44, 89), rfqDiscountBps = clamp(Math.round(12 + Math.max(0, basisBps) * 0.09), 10, 34);
  return {
    fairPer1000,
    bookAskPer1000: pr.buyPer1000,
    bookBidPer1000: pr.sellPer1000,
    basisBps,
    isArb,
    zeroLossDropPct,
    haltDistancePct,
    bufferRemainPct,
    spreadPct,
    momPct,
    agentBuyPct,
    rfqDiscountBps,
    riskState: pr.riskState
  };
}

// ../web/match-v12/compute.js
var COMPUTE_POOLS = [
  {
    id: "phala-b300-fleet",
    code: "B300",
    listingTier: "verified",
    operator: "Phala Network",
    nameZh: "Phala \xB7 DGX B300 \u73B0\u5F79\u7B97\u529B\u673A\u7FA4\u503A",
    nameEn: "Phala \xB7 Active DGX B300 Fleet Debt",
    hardware: "32\xD7 NVIDIA DGX B300 (19 Online)",
    gpuCount: 256,
    powerKw: 504,
    facilityUsd: 1165e4,
    equipmentValueUsd: 1713e4,
    operatingCapitalUsd: 1114e4,
    sampleLoanUsd: 502e4,
    filledPct: 84,
    remainingUsd: 1864e3,
    minTicketUsd: 1e3,
    tenorMonths: 36,
    annualizedOperatingReturnPct: 20.6,
    historicalLoanAprPct: 25.78,
    // Excluding carryforward (28.0% headline accrued through Nov 30)
    headlineLoanAprPct: 28,
    defaultMode: "profit_share",
    profitSharePct: 70,
    leaseTotalMultiple: 1.2,
    monthlyLeasePerRackUsd: 17833,
    // $535K single B300 system * 1.20x / 36m
    rackUnitCostUsd: 535e3,
    secondarySellHaircutPct: 3.5,
    // Liquid exit haircut when selling debt share early on Loka
    colocation: {
      site: "Hillsboro, Oregon (Opus Interactive)",
      power: "504 kW \xB7 Dual A/B Feeds",
      cabinets: "32 \xD7 15 kW Compute \xB7 3 \xD7 8 kW Network",
      bandwidth: "10 Gbps Committed",
      monthlySiteCostUsd: 206e3,
      cooling: "Air-cooled through Jan 2029"
    },
    insurance: {
      propertyLimitUsd: 125e5,
      businessIncomeLimitUsd: 2e6,
      earthquakePolicy: "Active ($24,357 annual premium)",
      lenderProtectionZh: "\u653E\u6B3E\u65B9\u5217\u4E3A\u7B2C\u4E00\u987A\u4F4D\u8D54\u4ED8\u53D7\u76CA\u4EBA (Loss Payee) + 10 \u5DE5\u4F5C\u65E5\u5185\u8BBE\u5907\u5E8F\u5217\u53F7\u80CC\u4E66",
      lenderProtectionEn: "Lender named first-loss payee + serial-number endorsement within 10 business days"
    },
    // Real monthly revenue track record (Inference + GPU Rental dual engine)
    monthlyRecord: [
      { month: "Sep", inferenceK: 735.6, rentalK: 102.3, totalK: 837.9 },
      { month: "Oct", inferenceK: 340.2, rentalK: 161.2, totalK: 501.5 },
      { month: "Nov", inferenceK: 205.4, rentalK: 541.9, totalK: 747.3 },
      { month: "Dec*", inferenceK: 81.9, rentalK: 516.7, totalK: 598.7 }
    ],
    fiveSystemProof: {
      octTotalK: 131.2,
      octInferenceK: 102.1,
      octRentalK: 29,
      octContribK: 96.4,
      novTotalK: 131.5,
      novInferenceK: 32.7,
      novRentalK: 98.8,
      novContribK: 94.8
    },
    loanTranches: [
      { group: "Group A", principalM: 2.81, days: 71, aprPct: 26.71 },
      { group: "Group B", principalM: 0.96, days: 30, aprPct: 20 },
      { group: "Group C", principalM: 1.26, days: 25, aprPct: 43.48 }
    ],
    fleetGrid: { total: 32, online: 19, maintenance: 2, pending: 11 }
  },
  {
    id: "phala-rubin-nvl72",
    code: "NVL72",
    listingTier: "verified",
    operator: "Phala Network",
    nameZh: "Phala \xB7 Vera Rubin NVL72 2027 \u9996\u671F\u8BBE\u5907\u503A",
    nameEn: "Phala \xB7 Vera Rubin NVL72 2027 Facility",
    hardware: "4 Racks (288 GPUs): 2\xD7 DGX + 2\xD7 HGX",
    gpuCount: 288,
    powerKw: 1200,
    facilityUsd: 17e6,
    // First close 50% supplier deposit for 4 racks ($33.99M total)
    equipmentValueUsd: 3399e4,
    operatingCapitalUsd: 17e6,
    sampleLoanUsd: 76e5,
    // 1 DGX rack benchmark
    filledPct: 62,
    remainingUsd: 646e4,
    minTicketUsd: 1e3,
    tenorMonths: 36,
    annualizedOperatingReturnPct: 22.4,
    historicalLoanAprPct: 20,
    headlineLoanAprPct: 24.5,
    defaultMode: "lease",
    profitSharePct: 70,
    leaseTotalMultiple: 1.2,
    monthlyLeasePerRackUsd: 253333,
    // $9.12M over 36 mo on $7.60M DGX rack
    hgxTwoRackMonthlyLeaseUsd: 626390,
    rackUnitCostUsd: 76e5,
    hgxRackCostUsd: 94e5,
    secondarySellHaircutPct: 4,
    colocation: {
      site: "Liquid-Cooled Tier-3 Site (2027 Commissioning)",
      power: "High-Density Rack Power \xB7 Liquid Cooling Loop",
      cabinets: "2\xD7 DGX NVL72 ($7.60M/rack) + 2\xD7 HGX NVL72 ($9.40M/rack)",
      bandwidth: "Multi-100G InfiniBand / RoCE Fabric",
      monthlySiteCostUsd: 28e4,
      cooling: "Direct-to-Chip Approved Coolant Loop"
    },
    insurance: {
      propertyLimitUsd: 34e6,
      businessIncomeLimitUsd: 4e6,
      earthquakePolicy: "Replacement-value from transfer of risk incl. transit",
      lenderProtectionZh: "\u5168\u989D\u91CD\u7F6E\u4EF7\u503C\u9669\uFF08\u542B\u8FD0\u8F93\u671F\uFF09+ \u653E\u6B3E\u65B9\u7B2C\u4E00\u987A\u4F4D\u7559\u7F6E\u6743 + \u6309\u6708\u6838\u8D26\u5206\u7EA2",
      lenderProtectionEn: "Full replacement-value transit & site coverage + first-priority lien + monthly reconciliation"
    },
    monthlyRecord: [
      { month: "Sep", inferenceK: 735.6, rentalK: 102.3, totalK: 837.9 },
      { month: "Oct", inferenceK: 340.2, rentalK: 161.2, totalK: 501.5 },
      { month: "Nov", inferenceK: 205.4, rentalK: 541.9, totalK: 747.3 },
      { month: "Dec*", inferenceK: 81.9, rentalK: 516.7, totalK: 598.7 }
    ],
    fiveSystemProof: {
      octTotalK: 131.2,
      octInferenceK: 102.1,
      octRentalK: 29,
      octContribK: 96.4,
      novTotalK: 131.5,
      novInferenceK: 32.7,
      novRentalK: 98.8,
      novContribK: 94.8
    },
    loanTranches: [
      { group: "Initial (4 Racks)", principalM: 17, days: 180, aprPct: 20 },
      { group: "Balance Draw", principalM: 17, days: 365, aprPct: 22.4 },
      { group: "Expansion (8 Racks)", principalM: 67.98, days: 1095, aprPct: 24.5 }
    ],
    fleetGrid: { total: 8, online: 4, maintenance: 0, pending: 4 }
  },
  {
    id: "helios-h200-sxm",
    code: "H200",
    listingTier: "benchmark",
    operator: "Helios DC",
    nameZh: "Helios DC \xB7 64\xD7 H200 SXM \u63A8\u7406\u4E13\u7EBF\u503A",
    nameEn: "Helios DC \xB7 64\xD7 H200 SXM Inference Facility",
    hardware: "8 Nodes (64\xD7 NVIDIA H200 SXM) \xB7 Liquid",
    gpuCount: 64,
    powerKw: 320,
    facilityUsd: 42e5,
    equipmentValueUsd: 58e5,
    operatingCapitalUsd: 42e5,
    sampleLoanUsd: 42e5,
    filledPct: 88,
    remainingUsd: 504e3,
    minTicketUsd: 1e3,
    tenorMonths: 24,
    annualizedOperatingReturnPct: 16.4,
    historicalLoanAprPct: 13.8,
    headlineLoanAprPct: 15.2,
    defaultMode: "lease",
    profitSharePct: 70,
    leaseTotalMultiple: 1.15,
    monthlyLeasePerRackUsd: 201250,
    // $4.20M facility * 1.15x / 24m = $4.83M
    rackUnitCostUsd: 42e5,
    secondarySellHaircutPct: 3,
    colocation: {
      site: "Dallas, Texas (Tier-III Low-Carbon Campus)",
      power: "320 kW \xB7 Dual Utility + N+1 UPS",
      cabinets: "8 \xD7 40 kW High-Density Compute Racks",
      bandwidth: "25 Gbps Redundant Fiber",
      monthlySiteCostUsd: 78e3,
      cooling: "Rear-Door Heat Exchanger"
    },
    insurance: {
      propertyLimitUsd: 8e6,
      businessIncomeLimitUsd: 15e5,
      earthquakePolicy: "All-risk property + transit endorsement",
      lenderProtectionZh: "\u653E\u6B3E\u65B9\u5217\u4E3A\u7B2C\u4E00\u987A\u4F4D\u8D54\u4ED8\u53D7\u76CA\u4EBA (Loss Payee) \xB7 24 \u671F\u56FA\u5B9A\u6708\u4ED8\u79DF\u7EA6\u9501\u5B9A",
      lenderProtectionEn: "Lender named first-loss payee \xB7 24-month fixed lease escrow"
    },
    monthlyRecord: [
      { month: "Sep", inferenceK: 214, rentalK: 92.5, totalK: 306.5 },
      { month: "Oct", inferenceK: 228.4, rentalK: 88, totalK: 316.4 },
      { month: "Nov", inferenceK: 219.2, rentalK: 104.6, totalK: 323.8 },
      { month: "Dec*", inferenceK: 208.5, rentalK: 112, totalK: 320.5 }
    ],
    fiveSystemProof: null,
    loanTranches: [
      { group: "Tranche A", principalM: 2.4, days: 180, aprPct: 13.8 },
      { group: "Tranche B", principalM: 1.8, days: 90, aprPct: 14.2 }
    ],
    fleetGrid: { total: 8, online: 8, maintenance: 0, pending: 0 }
  },
  {
    id: "aegis-b200-hybrid",
    code: "B200",
    listingTier: "benchmark",
    operator: "Aegis AI",
    nameZh: "Aegis AI \xB7 128\xD7 B200 \u6DB2\u51B7\u6DF7\u5408\u96C6\u7FA4\u503A",
    nameEn: "Aegis AI \xB7 128\xD7 B200 Liquid Hybrid Fleet",
    hardware: "16 Nodes (128\xD7 NVIDIA B200) \xB7 Direct Liquid",
    gpuCount: 128,
    powerKw: 680,
    facilityUsd: 116e5,
    equipmentValueUsd: 154e5,
    operatingCapitalUsd: 116e5,
    sampleLoanUsd: 58e5,
    filledPct: 46,
    remainingUsd: 6264e3,
    minTicketUsd: 1e3,
    tenorMonths: 36,
    annualizedOperatingReturnPct: 21.8,
    historicalLoanAprPct: 18.5,
    headlineLoanAprPct: 22.4,
    defaultMode: "profit_share",
    profitSharePct: 70,
    leaseTotalMultiple: 1.2,
    monthlyLeasePerRackUsd: 193333,
    // $5.80M tranche * 1.20x / 36m
    rackUnitCostUsd: 58e5,
    secondarySellHaircutPct: 3.8,
    colocation: {
      site: "Johor, Tier-IV Direct Liquid Campus",
      power: "680 kW \xB7 Dual A/B Sub-Station Feeds",
      cabinets: "16 \xD7 42 kW Liquid-Cooled Compute Nodes",
      bandwidth: "100 Gbps InfiniBand Interconnect",
      monthlySiteCostUsd: 164e3,
      cooling: "Direct-to-Chip Closed-Loop Coolant"
    },
    insurance: {
      propertyLimitUsd: 18e6,
      businessIncomeLimitUsd: 3e6,
      earthquakePolicy: "All-risk replacement value + telemetry SLA",
      lenderProtectionZh: "\u653E\u6B3E\u65B9\u5217\u4E3A\u7B2C\u4E00\u987A\u4F4D\u8D54\u4ED8\u53D7\u76CA\u4EBA (Loss Payee) \xB7 60% \u957F\u7EA6 + 40% Spot \u53CC\u5F15\u64CE\u5BF9\u51B2",
      lenderProtectionEn: "Lender named first-loss payee \xB7 60% contracted + 40% spot hedge"
    },
    monthlyRecord: [
      { month: "Sep", inferenceK: 382, rentalK: 268, totalK: 650 },
      { month: "Oct", inferenceK: 344.5, rentalK: 318, totalK: 662.5 },
      { month: "Nov", inferenceK: 312, rentalK: 374, totalK: 686 },
      { month: "Dec*", inferenceK: 295, rentalK: 398.5, totalK: 693.5 }
    ],
    fiveSystemProof: null,
    loanTranches: [
      { group: "Series 1", principalM: 5.8, days: 120, aprPct: 18.5 },
      { group: "Series 2", principalM: 5.8, days: 60, aprPct: 22.4 }
    ],
    fleetGrid: { total: 16, online: 12, maintenance: 1, pending: 3 }
  }
];
function computeGpuExitSettlement(originalCostUsd, residualMarketPct = 50) {
  let cost = Math.max(0, Number(originalCostUsd) || 0), resPct = clamp(Number(residualMarketPct), 0, 120) / 100, fixedFloorUsd = cost * 0.3, marketShareUsd = cost * resPct * 0.7, totalExitUsd = fixedFloorUsd + marketShareUsd, recoveryPct = cost > 0 ? Number((totalExitUsd / cost * 100).toFixed(2)) : 0;
  return {
    originalCostUsd: cost,
    residualMarketPct: Math.round(resPct * 100),
    fixedFloorUsd: Math.round(fixedFloorUsd),
    marketShareUsd: Math.round(marketShareUsd),
    totalExitUsd: Math.round(totalExitUsd),
    totalExitM: Number((totalExitUsd / 1e6).toFixed(2)),
    recoveryPct
  };
}
function computeGpuLoanProjection(pool, amountUsd = 1e4, mode = "profit_share", residualMarketPct = 50) {
  let principal = Math.max(1e3, Math.round(Number(amountUsd) || 1e4)), months = pool.tenorMonths || 36, years = months / 12;
  if (mode === "lease") {
    let totalRatio = Number(pool.leaseTotalMultiple) || 1.1999984210526315, totalReturnUsd = Math.round(principal * totalRatio), monthlyPayoutUsd = Math.round(totalReturnUsd / months), netProfitUsd2 = totalReturnUsd - principal, estAprPct2 = Number((netProfitUsd2 / principal / years * 100).toFixed(1)), instantSellUsd2 = Math.round(principal * (1 - (pool.secondarySellHaircutPct || 3.5) / 100));
    return {
      mode: "lease",
      principalUsd: principal,
      tenorMonths: months,
      monthlyPayoutUsd,
      quarterlyPayoutUsd: monthlyPayoutUsd * 3,
      totalDistributionsUsd: totalReturnUsd,
      exitSettlementUsd: 0,
      // Principal amortized across 36 monthly lease installments
      totalCashbackUsd: totalReturnUsd,
      netProfitUsd: netProfitUsd2,
      estAprPct: estAprPct2,
      instantSellUsd: instantSellUsd2
    };
  }
  let annualYieldPct = pool.annualizedOperatingReturnPct || 20.6, annualDistUsd = Math.round(principal * (annualYieldPct / 100)), quarterlyPayoutUsd = Math.round(annualDistUsd / 4), totalDistributionsUsd = Math.round(annualDistUsd * years), exit = computeGpuExitSettlement(principal, residualMarketPct), totalCashbackUsd = totalDistributionsUsd + exit.totalExitUsd, netProfitUsd = totalCashbackUsd - principal, estAprPct = Number((netProfitUsd / principal / years * 100).toFixed(1)), instantSellUsd = Math.round(principal * (1 - (pool.secondarySellHaircutPct || 3.5) / 100));
  return {
    mode: "profit_share",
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
    instantSellUsd
  };
}
var ARENA_AGENTS = [
  {
    id: "agent-tokyo-yield",
    rank: 1,
    name: "Tokyo-Yield-Agent",
    host: "OpenClaw \xB7 MCP",
    focusZh: "\u73B0\u91D1\u6D41 AMM + B300 \u7B97\u529B\u503A\u53CC\u8F6E\u52A8",
    focusEn: "Cashflow AMM + B300 Compute Debt",
    returnPct: 24.6,
    volumeUsd: 142e4,
    winRatePct: 86,
    followers: 148,
    equityCurve: [100, 102.4, 104.1, 106.8, 109.2, 111.5, 115, 118.4, 121.2, 124.6],
    lastActionZh: "Buy Phala B300 \u503A\u6743 $25,000 \xB7 \u63A8\u7406\uFF1A19 \u53F0\u73B0\u5F79\u673A\u7FA4 11 \u6708\u79DF\u8D41\u8865\u4F4D\u81F3 $541.9K\uFF0C20.6% \u8FD0\u8425\u56DE\u62A5\u7A33\u5B9A",
    lastActionEn: "Buy Phala B300 Debt $25,000 \xB7 Reason: 19 active B300s hit $541.9K rental rebound, 20.6% run-rate",
    copyTarget: { assetClass: "compute", assetId: "phala-b300-fleet", amountUsd: 5e3 }
  },
  {
    id: "agent-compute-arb",
    rank: 2,
    name: "Rubin-Lease-Bot",
    host: "Claude Code \xB7 MCP",
    focusZh: "\u4E13\u6CE8 NVIDIA B300 / NVL72 \u56FA\u5B9A\u79DF\u8D41\u503A",
    focusEn: "NVIDIA B300 / NVL72 Fixed Lease",
    returnPct: 21.2,
    volumeUsd: 218e4,
    winRatePct: 91,
    followers: 214,
    equityCurve: [100, 101.8, 103.5, 105.9, 108, 110.4, 113.1, 116.2, 118.9, 121.2],
    lastActionZh: "Buy Vera Rubin NVL72 \u79DF\u8D41\u4EFD\u989D $50,000 \xB7 \u63A8\u7406\uFF1A36 \u671F\u6708\u4ED8\u56FA\u5B9A\u56DE\u6B3E + \u8D22\u4EA7\u9669\u7B2C\u4E00\u987A\u4F4D\u8D54\u4ED8",
    lastActionEn: "Buy Vera Rubin NVL72 Lease $50,000 \xB7 Reason: 36 monthly installments + insured first-loss lien",
    copyTarget: { assetClass: "compute", assetId: "phala-rubin-nvl72", amountUsd: 1e4 }
  },
  {
    id: "agent-cashflow-hunter",
    rank: 3,
    name: "Cashflow-Discount-Twin",
    host: "LokaChat \u5206\u8EAB \xB7 MCP",
    focusZh: "P = q\u1D57 \u73B0\u91D1\u6D41\u6C60\u6298\u4EF7\u730E\u624B\uFF08-40% \u7194\u65AD\u5B88\u536B\uFF09",
    focusEn: "P = q^t Cashflow Discount Hunter",
    returnPct: 18.4,
    volumeUsd: 89e4,
    winRatePct: 83,
    followers: 96,
    equityCurve: [100, 101.2, 102.9, 104.2, 106.5, 108.8, 110.9, 113.8, 116.1, 118.4],
    lastActionZh: "Buy Sembly AI \u73B0\u91D1\u6D41\u6C60 $10,000 \xB7 \u63A8\u7406\uFF1AStripe \u6838\u9A8C\u6708\u6536 $143K\uFF0C\u53E0\u52A0 20% \u9996\u635F\u96F6\u4E8F\u7EBF\u81F3 -29.6%",
    lastActionEn: "Buy Sembly AI Cashflow $10,000 \xB7 Reason: Verified $143K MRR + 20% first-loss buffer",
    copyTarget: { assetClass: "cashflow", assetId: "sembly.ai", amountUsd: 5e3 }
  },
  {
    id: "agent-seoul-mm",
    rank: 4,
    name: "Seoul-PreIPO-MM",
    host: "Codex Agent \xB7 MCP",
    focusZh: "Pre-IPO \u2265$50\u4E07\u5E95\u6C60\u642C\u7816\u4E0E\u5927\u5355\u673A\u67AA\u6C60",
    focusEn: "Pre-IPO \u2265$500K Arbitrage & Vaults",
    returnPct: 16.9,
    volumeUsd: 305e4,
    winRatePct: 88,
    followers: 172,
    equityCurve: [100, 101.4, 102.2, 104, 105.7, 107.6, 109.8, 112.1, 114.6, 116.9],
    lastActionZh: "Buy SpaceX \u5E95\u6C60 $25,000 \xB7 \u63A8\u7406\uFF1A\u7968\u65B9\u9501\u4ED3 $1.0M \u2265 $500K \u786C\u95E8\u69DB\uFF0C\u8F83 OTC \u6298\u4EF7 18%",
    lastActionEn: "Buy SpaceX Pool $25,000 \xB7 Reason: $1.0M verified seller base \u2265 $500K gate, 18% discount",
    copyTarget: { assetClass: "more", assetId: "preipo-spacex", amountUsd: 5e3 }
  }
];
function computeGpuAiTelemetry(pool, residualPct = 50) {
  let fg = pool?.fleetGrid || { total: 8, online: 8, maintenance: 0, pending: 0 }, activeNodes = Number(fg.online) || 0, totalNodes = Math.max(1, Number(fg.total) || 1), onlineRatioPct = Math.round(activeNodes / totalNodes * 100), recs = Array.isArray(pool?.monthlyRecord) ? pool.monthlyRecord : [], latest = recs[recs.length - 1] || { inferenceK: 100, rentalK: 100, totalK: 200 }, totalK = Math.max(1, Number(latest.totalK) || Number(latest.inferenceK || 0) + Number(latest.rentalK || 0)), rentalHedgePct = Math.round(Number(latest.rentalK || 0) / totalK * 100), inferenceSharePct = Math.max(0, 100 - rentalHedgePct), ps = computeGpuLoanProjection(pool, 1e4, "profit_share", residualPct), ls = computeGpuLoanProjection(pool, 1e4, "lease", residualPct), optimalMode = ps.totalCashbackUsd >= ls.totalCashbackUsd ? "profit_share" : "lease", breakEvenResidualPct = 100;
  for (let r = 0; r <= 100; r += 1)
    if (computeGpuLoanProjection(pool, 1e4, "profit_share", r).totalCashbackUsd >= ls.totalCashbackUsd) {
      breakEvenResidualPct = r;
      break;
    }
  let collateralRatioPct = pool?.facilityUsd > 0 ? Math.round(pool.equipmentValueUsd / pool.facilityUsd * 100) : 130, opApr = Number(pool?.annualizedOperatingReturnPct) || ps.estAprPct || 16, fairPricePer1000 = clamp(
    Math.round(1e3 + (opApr - 13) * 1.1 + (pool?.listingTier === "verified" ? 6 : 2)),
    1004,
    1024
  ), bookAskPer1000 = 1e3, basisBps = Math.round((fairPricePer1000 - bookAskPer1000) / bookAskPer1000 * 1e4), isArb = basisBps >= 60, agentBuyPct = clamp(Math.round(62 + basisBps * 0.12 + (pool?.listingTier === "verified" ? 8 : 0)), 52, 91), rfqDiscountBps = clamp(Math.round(14 + Math.max(0, basisBps) * 0.08), 12, 32);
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
    lossPayeeVerified: pool?.insurance?.propertyLimitUsd > 0
  };
}

// ../web/match-v12/engine-client.js
var usd = (cents) => Math.floor(cents) / 100, per1000 = (e4) => `$${(e4 / 10).toFixed(1).replace(/\.0$/, "")}`, MESSAGES = {
  SIGN_IN_REQUIRED: ["\u8BF7\u5148\u767B\u5F55", "Sign in first"],
  TWIN_REQUIRED: ["\u8BF7\u5148\u6CE8\u518C Twin", "Register your Twin first"],
  INVALID_TWIN_NAME: ["Twin \u540D\u79F0\u53EA\u80FD\u7528\u6587\u5B57\u3001\u6570\u5B57\u3001\u7A7A\u683C\u3001\u70B9\u3001\u6A2A\u7EBF\u548C\u4E0B\u5212\u7EBF\uFF0C\u6700\u591A 32 \u4E2A\u5B57\u7B26", "Use up to 32 letters, numbers, spaces, dots, hyphens or underscores"],
  INSUFFICIENT_BALANCE: ["\u53EF\u7528\u4F59\u989D\u6216\u6301\u4ED3\u4E0D\u8DB3\uFF08\u672A\u64AE\u5408\u7684\u59D4\u6258\u4E5F\u4F1A\u5360\u7528\u989D\u5EA6\uFF09", "Not enough available balance or units. Open orders also reserve them."],
  OPPOSITE_ORDER_OPEN: ["\u8FD9\u5BB6\u516C\u53F8\u8FD8\u6709\u53CD\u65B9\u5411\u7684\u59D4\u6258\uFF0C\u8BF7\u5148\u64A4\u5355", "Cancel your open orders on the other side first"],
  MARKET_HALTED: ["\u8FD9\u5BB6\u516C\u53F8\u5DF2\u6682\u505C\u4EA4\u6613", "Trading is halted for this company"],
  MARKET_NOT_OPEN: ["\u8FD9\u5BB6\u516C\u53F8\u76EE\u524D\u4E0D\u63A5\u53D7\u59D4\u6258", "This company is not accepting orders"],
  NO_PRICE: ["\u5F15\u64CE\u4ECA\u5929\u6CA1\u6709\u62A5\u4EF7\uFF0C\u8BF7\u6539\u7528\u9650\u4EF7\u59D4\u6258", "The engine has no price today. Use a limit order."],
  ASSET_NOT_LISTED: ["\u8FD9\u4E2A\u6807\u7684\u8FD8\u6CA1\u63A5\u5165\u4EA4\u6613\u5F15\u64CE", "This asset is not on the trading engine yet"],
  ORDER_CLOSED: ["\u8FD9\u7B14\u59D4\u6258\u5DF2\u7ECF\u64AE\u5408\u6216\u5173\u95ED\uFF0C\u4E0D\u80FD\u64A4\u9500", "This order has already been matched or closed"],
  ORDER_UNCONFIRMED: ["\u5F15\u64CE\u8FD8\u6CA1\u6709\u786E\u8BA4\u8FD9\u7B14\u59D4\u6258\uFF0C\u8BF7\u5148\u770B\u59D4\u6258\u5217\u8868\uFF0C\u4E0D\u8981\u91CD\u590D\u63D0\u4EA4", "The engine has not confirmed this order yet. Check your orders before sending another."],
  TWIN_NOT_CONNECTED: ["\u5206\u8EAB\u6CA1\u6709\u8FDE\u63A5\uFF0C\u8BF7\u91CD\u65B0\u8FDE\u63A5", "Your Twin is not connected. Connect it again."],
  TWIN_ALREADY_CONNECTED: ["\u5DF2\u7ECF\u8FDE\u63A5\u4E86\u4E00\u4E2A\u5206\u8EAB\uFF0C\u8BF7\u5148\u65AD\u5F00", "A Twin is already connected. Disconnect it first."],
  TWIN_CONNECT_OFF: ["\u8FD9\u91CC\u8FD8\u6CA1\u5F00\u901A\u5206\u8EAB\u8FDE\u63A5", "Connecting a Twin is not available here yet"],
  REQUEST_CLOSED: ["\u8FD9\u4E2A\u8BF7\u6C42\u5DF2\u7ECF\u5904\u7406\u8FC7\u6216\u8FC7\u671F\u4E86", "This request was already answered or has expired"],
  INVALID_LIMITS: ["\u8BF7\u68C0\u67E5\u9650\u989D\uFF1A\u6BCF\u5929\u4E0A\u9650\u4E0D\u80FD\u5C0F\u4E8E\u5355\u7B14\u4E0A\u9650\uFF0C\u81F3\u5C11\u9009\u4E00\u5BB6\u516C\u53F8\u548C\u4E00\u4E2A\u64CD\u4F5C\uFF0C\u6700\u957F 30 \u5929", "Check the limits: the daily limit must not be below the limit per order, choose at least one company and one action, 30 days at most"],
  TOO_MANY_REQUESTS: ["\u64CD\u4F5C\u592A\u9891\u7E41\uFF0C\u8BF7\u4E00\u5206\u949F\u540E\u518D\u8BD5", "Too many requests. Try again in a minute."],
  ENGINE_OFFLINE: ["\u4EA4\u6613\u5F15\u64CE\u6CA1\u6709\u54CD\u5E94\uFF0C\u8BF7\u5237\u65B0\u59D4\u6258\u5217\u8868\u786E\u8BA4\u540E\u518D\u8BD5", "The trading engine did not answer. Check your orders before trying again."]
};
function engineMessage(err, isZh) {
  let known = MESSAGES[err?.code];
  return known ? known[isZh ? 0 : 1] : isZh ? "\u6CA1\u6709\u63D0\u4EA4\u6210\u529F\uFF0C\u8BF7\u5148\u67E5\u770B\u59D4\u6258\u5217\u8868\uFF0C\u518D\u91CD\u8BD5" : "That did not go through. Check your orders, then try again.";
}
async function call(path, body) {
  let response = await fetch(path, body ? { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { credentials: "same-origin", cache: "no-store" }), data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || "Request failed"), { code: data.code, answered: !0 });
  return data;
}
function withEnginePrices(projects, markets) {
  let byId = new Map(markets.map((m) => [m.asset_id, m]));
  return projects.map((p) => {
    let m = byId.get(p.domain);
    return m ? { ...p, engineListed: !0, engine: m } : { ...p, engineListed: !1, engine: null };
  });
}
function toLedger({ markets, orders }, isZh) {
  let href = (id) => `#cash/${encodeURIComponent(id)}`, positions = markets.filter((m) => m.face_cents > 0).map((m) => ({
    key: `cash:${m.asset_id}`,
    href: href(m.asset_id),
    name: m.name,
    tag: "Cashflow",
    mode: "market",
    units: usd(m.face_cents),
    markUsd: m.bid_e4 ? usd(m.face_cents * m.bid_e4 / 1e4) : null
  })), openOrders = orders.filter((o) => o.status === "open").map((o) => ({
    id: o.id,
    assetId: o.asset_id,
    assetName: o.asset_name,
    side: o.side,
    faceValue: usd(o.face_cents),
    triggerPer1000: o.limit_e4 / 10,
    ts: new Date(o.created_at).toLocaleTimeString(isZh ? "zh-CN" : "en-US", { hour12: !1 }),
    ruleLabel: `${o.side === "buy" ? "Buy \u2264" : "Sell \u2265"} ${per1000(o.limit_e4)}`
  })), fills = orders.filter((o) => ["filled", "partial", "unfilled"].includes(o.status)).map((o) => {
    let cash = o.fills.reduce((n, f) => n + f.cash_cents, 0), held = o.side === "sell" ? o.fills.reduce((n, f) => n + (f.holdback_cents ?? 0), 0) : 0;
    return {
      id: o.id,
      ts: o.run_day || "\u2014",
      assetName: o.asset_name,
      side: o.side,
      href: href(o.asset_id),
      priceLabel: o.filled_cents > 0 ? per1000(cash / o.filled_cents * 1e4) : isZh ? "\u672A\u6210\u4EA4" : "Unfilled",
      notionalUsd: usd(cash),
      heldUsd: usd(held),
      receivedUsd: usd(cash - held),
      actor: o.by_twin ? "Twin" : isZh ? "\u672C\u4EBA" : "You",
      partial: o.status === "partial"
    };
  });
  return { positions, openOrders, fills };
}
function createEngineClient(state) {
  let markets = [], portfolio = null, baseProjects = null, unanswered = null, seq = 0;
  function apply() {
    baseProjects ??= state.projects, state.projects = withEnginePrices(baseProjects, markets), Object.assign(state, toLedger(portfolio ?? { markets: [], orders: [] }, state.lang === "zh")), this.syncBalance();
  }
  return {
    setProjects(rows) {
      baseProjects = rows, apply.call(this);
    },
    /** The engine keeps simulated cash per company: show the open company's, or the total on the list page. */
    syncBalance() {
      let mine = portfolio?.markets ?? [], one = state.selectedId && mine.find((m) => m.asset_id === state.selectedId);
      state.heldBackUsd = one ? usd(one.held_back_cents) : 0, state.balanceUsd = Math.floor(usd(one ? one.available_cash_cents : state.selectedId ? 0 : mine.reduce((n, m) => n + m.available_cash_cents, 0)));
    },
    async refresh() {
      let mine = seq += 1, signedIn = !!state.account?.user_id, data = await call(signedIn ? "/api/trade/portfolio" : "/api/trade/markets");
      mine !== seq || signedIn !== !!state.account?.user_id || (markets = data.markets, portfolio = signedIn ? data : null, signedIn && (state.account.twin = data.twin), apply.call(this));
    },
    /** Hide the previous account immediately, before the next one has loaded. */
    clear() {
      seq += 1, portfolio = null, unanswered = null, apply.call(this);
    },
    relabel() {
      apply.call(this);
    },
    async placeOrder({ assetId, side, face, limitPer1000 = null }) {
      let order = { asset_id: assetId, side, face_usd: face, limit_per_1000: limitPer1000, via: "twin" }, same = JSON.stringify(order), key = unanswered?.same === same ? unanswered.key : crypto.randomUUID();
      unanswered = { same, key };
      try {
        let result = await call("/api/trade/orders", { ...order, client_key: key });
        return unanswered = null, result.order;
      } catch (err) {
        throw err.answered && err.code !== "ORDER_UNCONFIRMED" && (unanswered = null), err;
      }
    },
    cancel: (id) => call(`/api/trade/orders/${encodeURIComponent(id)}/cancel`, {}),
    saveTwin: (name, riskTier) => call("/api/trade/twin", { name, risk_tier: riskTier }),
    twin: {
      async refresh() {
        let who = state.account?.user_id, { twin } = await call("/api/trade/twin");
        who && state.account?.user_id === who && (state.account.twin = twin);
      },
      connect: () => call("/api/trade/twin/connect", {}),
      disconnect: () => call("/api/trade/twin/disconnect", {}),
      setMode: (settings) => call("/api/trade/twin/mode", settings),
      answer: (id, choice) => call(`/api/trade/proposals/${encodeURIComponent(id)}/${choice}`, {})
    },
    topUp: (assetId) => call("/api/trade/top-up", { asset_id: assetId })
  };
}

// ../web/match-v12/twin-panel.js
var POLL_MS = 15e3, usd2 = (cents) => `$${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`, per10002 = (e4) => `$${(e4 / 10).toLocaleString("en-US")}`, RESULTS = {
  connected: ["\u5206\u8EAB\u5DF2\u8FDE\u63A5\u3002\u5B83\u73B0\u5728\u53EF\u4EE5\u770B\u4F60\u7684\u6A21\u62DF\u6301\u4ED3\uFF0C\u4E0B\u5355\u524D\u4F1A\u5148\u95EE\u4F60\u3002", "Twin connected. It can see your simulated holdings and will ask before every order.", "ok"],
  denied: ["\u4F60\u6CA1\u6709\u540C\u610F\u6388\u6743\uFF0C\u5206\u8EAB\u6CA1\u6709\u8FDE\u63A5\u3002", "You did not allow access, so no Twin was connected.", "warn"],
  expired: ["\u8FD9\u6B21\u8FDE\u63A5\u5DF2\u8FC7\u671F\uFF0C\u6216\u767B\u5F55\u7684\u8D26\u53F7\u53D8\u4E86\uFF0C\u8BF7\u91CD\u65B0\u8FDE\u63A5\u3002", "This attempt expired or your account changed. Connect again.", "warn"],
  "in-use": ["\u8FD9\u4E2A\u5206\u8EAB\u5DF2\u7ECF\u8FDE\u63A5\u4E86\u53E6\u4E00\u4E2A\u4EA4\u6613\u6240\u8D26\u53F7\uFF0C\u8BF7\u5148\u5728\u90A3\u4E2A\u8D26\u53F7\u91CC\u65AD\u5F00\u3002", "This Twin is already connected to another exchange account. Disconnect it there first.", "warn"],
  scopes: ["LokaChat \u6CA1\u6709\u7ED9\u51FA\u9700\u8981\u7684\u6743\u9650\uFF0C\u5206\u8EAB\u6CA1\u6709\u8FDE\u63A5\u3002", "LokaChat did not grant the access we need, so no Twin was connected.", "warn"],
  failed: ["\u6CA1\u6709\u8FDE\u63A5\u6210\u529F\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002", "Could not connect. Try again later.", "warn"]
}, HOLDS = {
  company_not_allowed: ["\u8FD9\u5BB6\u516C\u53F8\u4E0D\u5728\u81EA\u52A8\u64CD\u4F5C\u7684\u8303\u56F4\u91CC", "This company is outside your automatic limits"],
  side_not_allowed: ["\u81EA\u52A8\u64CD\u4F5C\u6CA1\u6709\u5141\u8BB8\u8FD9\u4E2A\u65B9\u5411", "Your automatic limits do not allow this side"],
  over_order_limit: ["\u8D85\u8FC7\u4E86\u5355\u7B14\u4E0A\u9650", "Above your limit per order"],
  over_daily_limit: ["\u8D85\u8FC7\u4E86\u4ECA\u5929\u7684\u4E0A\u9650", "Above your daily limit"],
  price_too_far: ["\u9650\u4EF7\u79BB\u5F53\u524D\u62A5\u4EF7\u592A\u8FDC", "The limit price is too far from the current quote"],
  pool_halted: ["\u5E95\u6C60\u5DF2\u505C\uFF0C\u9700\u8981\u4F60\u672C\u4EBA\u786E\u8BA4", "The pool is halted, so you need to confirm this yourself"]
}, STATUS = {
  submitting: ["\u6B63\u5728\u63D0\u4EA4", "Submitting"],
  submitted: ["\u5DF2\u63D0\u4EA4", "Submitted"],
  rejected: ["\u5DF2\u62D2\u7EDD", "Declined"],
  expired: ["\u5DF2\u8FC7\u671F", "Expired"],
  cancelled: ["\u5DF2\u53D6\u6D88", "Cancelled"],
  failed: ["\u6CA1\u6709\u63D0\u4EA4\u6210\u529F", "Not submitted"]
}, CSS = `
.twin-panel{width:min(560px,calc(100vw - 24px));max-height:calc(100dvh - 48px);padding:0;border:1px solid var(--line-default);border-radius:12px;background:var(--bg-canvas);color:var(--ink-primary);font:14px/1.6 var(--font-sans)}
.twin-panel::backdrop{background:rgba(0,0,0,.45)}
.twin-panel section{padding:16px 20px;border-top:1px solid var(--line-default)}
.twin-panel header{display:flex;justify-content:space-between;align-items:center;padding:14px 20px}
.twin-panel h2{margin:0;font-size:17px}.twin-panel h3{margin:0 0 8px;font-size:14px}.twin-panel p{margin:0 0 10px}
.twin-panel .tp-muted{color:var(--ink-muted);font-size:13px}
.twin-panel button{min-height:36px;padding:0 14px;border:1px solid var(--line-strong);border-radius:8px;background:transparent;color:inherit;font:inherit;cursor:pointer}
.twin-panel button.tp-main{background:var(--accent-solid);color:var(--accent-ink);border-color:var(--accent-solid)}
.twin-panel button:disabled{opacity:.5;cursor:default}
.twin-panel :is(button,input):focus-visible{outline:2px solid var(--ink-primary);outline-offset:2px}
.twin-panel .tp-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.twin-panel .tp-card{padding:12px 14px;margin-bottom:10px;border:1px solid var(--line-strong);border-radius:10px;overflow-wrap:anywhere}
.twin-panel .tp-card b{font-size:15px}
.twin-panel ul{margin:0;padding:0;list-style:none}.twin-panel li{display:flex;justify-content:space-between;gap:12px;padding:4px 0}
.twin-panel fieldset{margin:0 0 12px;padding:0;border:0}.twin-panel legend{padding:0;margin-bottom:4px}
.twin-panel label{display:inline-flex;align-items:center;gap:6px;margin-right:14px}
.twin-panel .tp-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:12px}
.twin-panel .tp-fields label{display:block;margin:0}
.twin-panel input[type=number]{display:block;box-sizing:border-box;width:100%;height:38px;padding:0 10px;border:1px solid var(--line-strong);border-radius:8px;background:var(--bg-canvas);color:inherit;font:inherit}
.twin-panel .tp-note{margin:0;padding:10px 20px;border-top:1px solid var(--line-default)}
.twin-panel .tp-note.is-warn{color:var(--sell)}.twin-panel .tp-note.is-ok{color:var(--buy)}
@media(max-width:860px){.v16-header .v16-top-right{flex:1 1 100%;min-width:0;flex-wrap:wrap}}`;
function el(tag, props = {}, ...children) {
  let node = document.createElement(tag);
  for (let [k, v] of Object.entries(props))
    k.startsWith("on") ? node.addEventListener(k.slice(2), v) : k in node ? node[k] = v : node.setAttribute(k, v);
  return node.append(...children.flat().filter((c) => c != null && c !== !1)), node;
}
function createTwinPanel({ state, engine, reload }) {
  let t = (zh, en) => state.lang === "zh" ? zh : en, pick = (pair) => pair ? t(pair[0], pair[1]) : "";
  document.head.append(el("style", {}, CSS));
  let dialog = null, parts = null, busy = !1, shown = "", known = null, twin = () => state.account?.user_id ? state.account.twin ?? null : null, waiting = () => (twin()?.requests ?? []).filter((r) => r.status === "pending");
  function note(text, tone = "") {
    parts.note.textContent = text, parts.note.className = `tp-note${tone ? ` is-${tone}` : ""}`, parts.note.hidden = !text;
  }
  async function act(action, done) {
    if (busy) return;
    busy = !0, note(""), dialog.querySelectorAll("button").forEach((b) => {
      b.disabled = !0;
    });
    let message = [done, "ok"];
    try {
      await action();
    } catch (err) {
      message = [engineMessage(err, state.lang === "zh"), "warn"];
    }
    await reload(), busy = !1, update(!0), message[0] && note(...message);
  }
  function connection(info) {
    let c = info?.connection, title = el("h3", {}, t("LokaChat \u5206\u8EAB", "LokaChat Twin"));
    if (!state.account?.user_id)
      return [
        title,
        el("p", {}, t("\u5148\u767B\u5F55\u4EA4\u6613\u6240\uFF0C\u518D\u8FDE\u63A5\u5206\u8EAB\u3002", "Sign in to the exchange first, then connect your Twin.")),
        el("button", { type: "button", className: "tp-main", onclick: () => {
          dialog.close(), window.LokaAccount?.open();
        } }, t("\u767B\u5F55", "Sign in"))
      ];
    if (!c) return [title, el("p", { className: "tp-muted" }, t("\u6B63\u5728\u8BFB\u53D6\u2026", "Loading\u2026"))];
    if (c.connected) {
      let sure = !1, button = el("button", { type: "button", onclick: () => {
        if (!sure) {
          sure = !0, button.textContent = t("\u786E\u5B9A\u65AD\u5F00\uFF1F", "Disconnect?");
          return;
        }
        act(() => engine.twin.disconnect(), t("\u5DF2\u65AD\u5F00\u3002\u5DF2\u7ECF\u63D0\u4EA4\u7684\u59D4\u6258\u4E0D\u53D7\u5F71\u54CD\uFF0C\u53EF\u4EE5\u5728\u59D4\u6258\u5217\u8868\u91CC\u64A4\u5355\u3002", "Disconnected. Orders already submitted stay; cancel them in the order list."));
      } }, t("\u65AD\u5F00", "Disconnect"));
      return [
        title,
        el("p", {}, t("\u5DF2\u8FDE\u63A5\uFF1A", "Connected: "), el("b", {}, c.name)),
        el("p", { className: "tp-muted" }, c.can_trade ? t("\u5B83\u80FD\u770B\u4F60\u7684\u6A21\u62DF\u6301\u4ED3\uFF0C\u4E5F\u80FD\u53D1\u8D77\u8BA2\u5355\u3002\u4F60\u5728\u8FD9\u91CC\u7684\u4EA4\u6613\u8BB0\u5F55\u4F1A\u540C\u6B65\u7ED9\u5B83\u3002", "It can see your simulated holdings and ask for orders. Your trading records here are shared with it.") : t("\u5B83\u80FD\u6536\u5230\u4F60\u7684\u4EA4\u6613\u8BB0\u5F55\uFF0C\u4F46\u8FD8\u6CA1\u6709\u53D1\u8D77\u8BA2\u5355\u7684\u6743\u9650\u3002", "It receives your trading records, but may not ask for orders.")),
        button
      ];
    }
    return c.available ? [
      title,
      el("p", {}, c.broken ? t("\u8FDE\u63A5\u5DF2\u5931\u6548\uFF0C\u53EF\u80FD\u662F\u4F60\u5728 LokaChat \u91CC\u53D6\u6D88\u4E86\u6388\u6743\u3002", "The connection has ended. You may have removed access in LokaChat.") : t("\u8FDE\u63A5\u540E\uFF0C\u5206\u8EAB\u80FD\u770B\u4F60\u7684\u6A21\u62DF\u6301\u4ED3\u548C\u53D1\u8D77\u8BA2\u5355\uFF0C\u4F60\u7684\u4EA4\u6613\u8BB0\u5F55\u4E5F\u4F1A\u540C\u6B65\u7ED9\u5B83\u3002\u6BCF\u4E00\u7B14\u90FD\u4F1A\u5148\u95EE\u4F60\u3002", "Your Twin can then see your simulated holdings and ask for orders, and your trading records are shared with it. It asks you before every order.")),
      el(
        "button",
        { type: "button", className: "tp-main", onclick: () => act(async () => {
          location.assign((await engine.twin.connect()).url);
        }, t("\u6B63\u5728\u6253\u5F00 LokaChat\u2026", "Opening LokaChat\u2026")) },
        c.broken ? t("\u91CD\u65B0\u8FDE\u63A5", "Connect again") : t("\u8FDE\u63A5\u5206\u8EAB", "Connect my Twin")
      )
    ] : [title, el("p", {}, t("\u8FD9\u91CC\u8FD8\u6CA1\u5F00\u901A\u5206\u8EAB\u8FDE\u63A5\u3002", "Connecting a Twin is not available here yet."))];
  }
  function requestCard(r) {
    let buy = r.side === "buy", total = usd2(r.face_cents * r.limit_e4 / 1e4), left = Math.max(1, Math.round((Date.parse(r.expires_at) - Date.now()) / 36e5));
    return el(
      "div",
      { className: "tp-card" },
      el("p", {}, el("b", {}, `${buy ? t("\u4E70\u5165", "Buy") : t("\u5356\u51FA", "Sell")} ${r.asset_name} \xB7 ${t("\u9762\u503C", "face value")} ${usd2(r.face_cents)}`)),
      el("p", {}, buy ? t(`\u6BCF $1,000 \u6700\u9AD8 ${per10002(r.limit_e4)}\uFF0C\u6700\u591A\u652F\u4ED8 ${total}`, `Up to ${per10002(r.limit_e4)} per $1,000, at most ${total} in total`) : t(`\u6BCF $1,000 \u6700\u4F4E ${per10002(r.limit_e4)}\uFF0C\u5168\u90E8\u6210\u4EA4\u81F3\u5C11 ${total}`, `At least ${per10002(r.limit_e4)} per $1,000, at least ${total} if fully filled`)),
      r.reason && el("p", { className: "tp-muted" }, t("\u5206\u8EAB\u7684\u7406\u7531\uFF1A", "Your Twin says: "), r.reason),
      HOLDS[r.hold_reason] && el("p", { className: "tp-muted" }, `${t("\u6CA1\u6709\u81EA\u52A8\u6267\u884C\uFF1A", "Not automatic: ")}${pick(HOLDS[r.hold_reason])}`),
      el(
        "div",
        { className: "tp-row" },
        el("button", { type: "button", className: "tp-main", onclick: () => act(() => engine.twin.answer(r.id, "confirm"), t("\u5DF2\u63D0\u4EA4\uFF0C\u7B49\u5F85\u6BCF\u65E5\u64AE\u5408\uFF0C\u73B0\u5728\u8FD8\u6CA1\u6709\u6210\u4EA4\u3002", "Submitted. It waits for the daily auction and is not filled yet.")) }, t("\u786E\u8BA4\u4E0B\u5355", "Confirm order")),
        el("button", { type: "button", onclick: () => act(() => engine.twin.answer(r.id, "reject"), t("\u5DF2\u62D2\u7EDD\uFF0C\u6CA1\u6709\u4E0B\u5355\u3002", "Declined. No order was placed.")) }, t("\u62D2\u7EDD", "Decline")),
        el("span", { className: "tp-muted" }, t(`\u7EA6 ${left} \u5C0F\u65F6\u540E\u8FC7\u671F`, `Expires in about ${left} h`))
      )
    );
  }
  function requests(info) {
    let open2 = waiting(), past = (info?.requests ?? []).filter((r) => r.status !== "pending").slice(0, 6);
    return [
      el("h3", {}, t(`\u7B49\u4F60\u786E\u8BA4\uFF08${open2.length}\uFF09`, `Waiting for you (${open2.length})`)),
      open2.length ? open2.map(requestCard) : el("p", { className: "tp-muted" }, t("\u5206\u8EAB\u53D1\u8D77\u7684\u8BA2\u5355\u4F1A\u51FA\u73B0\u5728\u8FD9\u91CC\u3002", "Orders your Twin asks for appear here.")),
      past.length > 0 && el("ul", { className: "tp-muted" }, past.map((r) => el(
        "li",
        {},
        el("span", {}, `${r.side === "buy" ? t("\u4E70\u5165", "Buy") : t("\u5356\u51FA", "Sell")} ${r.asset_name} ${usd2(r.face_cents)}`),
        el("span", {}, `${r.automatic ? t("\u81EA\u52A8 \xB7 ", "Automatic \xB7 ") : ""}${pick(STATUS[r.status])}`)
      )))
    ];
  }
  function settings(info) {
    let limits = info?.limits, companies = state.projects.filter((p) => p.engineListed), checked = (name) => [...form.querySelectorAll(`input[name=${name}]:checked`)].map((i) => i.value), number = (name, label, value, max) => el("label", {}, label, el("input", { type: "number", name, min: 1, max, step: 1, required: !0, value })), box = (name, value, label, on) => el("label", {}, el("input", { type: "checkbox", name, value, checked: on }), label), form = el(
      "form",
      { onsubmit: (e) => {
        e.preventDefault();
        let f = new FormData(form);
        act(
          () => engine.twin.setMode({ mode: "auto", order_usd: Number(f.get("order")), day_usd: Number(f.get("day")), days: Number(f.get("days")), assets: checked("asset"), sides: checked("side") }),
          t("\u81EA\u52A8\u64CD\u4F5C\u5DF2\u5F00\u542F\u3002\u8D85\u8FC7\u9650\u989D\u7684\u8BA2\u5355\u4ECD\u4F1A\u5148\u95EE\u4F60\u3002", "Automatic trading is on. Orders above your limits still ask you first.")
        );
      } },
      el(
        "div",
        { className: "tp-fields" },
        number("order", t("\u5355\u7B14\u4E0A\u9650\uFF08\u9762\u503C\uFF0C\u7F8E\u5143\uFF09", "Limit per order (face value, $)"), limits?.order_usd ?? 1e3, 1e7),
        number("day", t("\u6BCF\u5929\u4E0A\u9650\uFF08\u9762\u503C\uFF0C\u7F8E\u5143\uFF09", "Daily limit (face value, $)"), limits?.day_usd ?? 5e3, 1e7),
        number("days", t("\u51E0\u5929\u540E\u81EA\u52A8\u5173\u95ED", "Turn off after (days)"), 7, 30)
      ),
      el("fieldset", {}, el("legend", {}, t("\u53EF\u4EE5\u4EA4\u6613\u7684\u516C\u53F8", "Companies it may trade")), companies.map((p) => box("asset", p.domain, p.engine.name, limits?.assets.includes(p.domain) ?? !1))),
      el("fieldset", {}, el("legend", {}, t("\u53EF\u4EE5\u505A\u7684\u64CD\u4F5C", "What it may do")), box("side", "buy", t("\u4E70\u5165", "Buy"), limits?.sides.includes("buy") ?? !0), box("side", "sell", t("\u5356\u51FA", "Sell"), limits?.sides.includes("sell") ?? !1)),
      el("div", { className: "tp-row" }, el("button", { type: "submit", className: limits ? "" : "tp-main" }, limits ? t("\u66F4\u65B0\u9650\u989D", "Update limits") : t("\u5F00\u542F\u81EA\u52A8\u64CD\u4F5C", "Turn on automatic trading")))
    );
    return [
      el("h3", {}, t("\u4E0B\u5355\u65B9\u5F0F", "How orders are placed")),
      limits ? el(
        "div",
        { className: "tp-card" },
        el("p", {}, el("b", {}, t("\u81EA\u52A8\u64CD\u4F5C\u5DF2\u5F00\u542F", "Automatic trading is on"))),
        el("p", {}, t(
          `\u4ECA\u5929\u5DF2\u7528 $${limits.used_today_usd.toLocaleString("en-US")} / $${limits.day_usd.toLocaleString("en-US")}\uFF0C${new Date(limits.expires_at).toLocaleDateString("zh-CN")} \u81EA\u52A8\u5173\u95ED\u3002`,
          `Used today: $${limits.used_today_usd.toLocaleString("en-US")} of $${limits.day_usd.toLocaleString("en-US")}. Turns off on ${new Date(limits.expires_at).toLocaleDateString("en-US")}.`
        )),
        el("button", { type: "button", className: "tp-main", onclick: () => act(() => engine.twin.setMode({ mode: "confirm" }), t("\u5DF2\u505C\u6B62\uFF0C\u4E4B\u540E\u6BCF\u4E00\u7B14\u90FD\u4F1A\u5148\u95EE\u4F60\u3002", "Stopped. Your Twin now asks before every order.")) }, t("\u505C\u6B62\u81EA\u52A8\u64CD\u4F5C", "Stop automatic trading"))
      ) : el("p", {}, t("\u73B0\u5728\u6BCF\u4E00\u7B14\u90FD\u8981\u4F60\u786E\u8BA4\u3002\u4E5F\u53EF\u4EE5\u8BA9\u5206\u8EAB\u5728\u4E0B\u9762\u7684\u9650\u989D\u5185\u76F4\u63A5\u4E0B\u5355\uFF0C\u4E0D\u7528\u518D\u95EE\u4F60\u3002", "Every order needs your confirmation now. You can also let your Twin place orders within these limits without asking.")),
      form
    ];
  }
  function build() {
    parts = { title: el("h2", { id: "twinPanelTitle" }), close: el("button", { type: "button", onclick: () => dialog.close() }), note: el("p", { role: "status", hidden: !0 }), connection: el("section"), requests: el("section"), settings: el("section") }, dialog = el("dialog", { className: "twin-panel", "aria-labelledby": "twinPanelTitle" }, el("header", {}, parts.title, parts.close), parts.note, parts.connection, parts.requests, parts.settings), document.body.append(dialog);
  }
  function update(force = !1) {
    if (!dialog?.open || busy) return;
    let info = twin();
    parts.title.textContent = t("\u5206\u8EAB\u8FDE\u63A5", "My Twin"), parts.close.textContent = t("\u5173\u95ED", "Close");
    let key = JSON.stringify([state.lang, state.account?.user_id, info]);
    (force || key !== parts.key) && (parts.key = key, parts.connection.replaceChildren(...connection(info).flat().filter(Boolean)), parts.requests.hidden = !info?.connection.connected && !info?.requests.length, parts.requests.replaceChildren(...requests(info).flat().filter(Boolean))), parts.settings.hidden = !info?.connection.can_trade;
    let basis = JSON.stringify([state.lang, state.account?.user_id, info?.limits, state.projects.filter((p) => p.engineListed).length]);
    (force || basis !== shown) && (shown = basis, parts.settings.replaceChildren(...settings(info).flat().filter(Boolean)));
  }
  function open() {
    dialog || build(), note(""), dialog.open || dialog.showModal(), update(!0);
  }
  function fromAddress() {
    let url = new URL(location.href), result = url.searchParams.get("twin");
    result && (url.searchParams.delete("twin"), history.replaceState(null, "", url), open(), RESULTS[result] && note(pick(RESULTS[result]), RESULTS[result][2]));
  }
  return setInterval(async () => {
    if (document.hidden || busy || !twin()?.connection.connected) return;
    await engine.twin.refresh().catch(() => {
    });
    let now = waiting().length;
    known !== null && now !== known && await reload(), known = now, update();
  }, POLL_MS), { open, update, fromAddress, waiting: () => waiting().length };
}

// ../web/match-v12/markets.js
var money = fmtUsd, px = (n) => `$${Number(n).toFixed(1).replace(/\.0$/, "")}`, heldText = (f, t) => t(`\u6210\u4EA4\u65F6\u5230\u8D26 ${money(f.receivedUsd, 2)}\uFF0C\u6682\u6263 ${money(f.heldUsd, 2)}`, `Received at the time ${money(f.receivedUsd, 2)}, held ${money(f.heldUsd, 2)}`), quoteOf = (item) => item.gpu || computePoolPricing(item, 1).quoted ? "engine" : item.engineListed ? "none" : "model", amt = (n) => money(n, Number.isInteger(Number(n)) ? 0 : 2), pct = (n, d = 1) => `${Number(n || 0).toFixed(d)}%`, ICON_BACK = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5m6-6-6 6 6 6"/></svg>', ICON_SEARCH = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>', ICON_SUN = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/></svg>', ICON_MOON = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>', ICON_GEAR = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/></svg>';
function nowClock() {
  let d = /* @__PURE__ */ new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((x) => String(x).padStart(2, "0")).join(":");
}
function createInitialV16State(overrides = {}) {
  return {
    tab: "cash",
    // 'cash' | 'gpu' | 'mcp'
    selectedId: "",
    theme: "light",
    // 'light' | 'dark'
    lang: "zh",
    // 'zh' | 'en'
    loading: !1,
    account: null,
    twinProfile: null,
    // { name: 'sepera.twin', riskTier: 'balanced', registeredAt }
    twinEditOpen: !1,
    twinNameDraft: "",
    twinRiskDraft: "balanced",
    // 'conservative' | 'balanced' | 'growth'
    twinPromptHighlight: !1,
    pendingIntent: null,
    // Market data
    projects: SEED_FALLBACK_ASSETS.map((o, i) => normalizeDiscoveryProject(o, i)).filter(Boolean).map((p) => ({ ...p, date: "2026-12", basis: "Stripe / Bank Verified" })),
    dataSource: "SEED",
    query: "",
    riskFilter: "all",
    // 'all' | 'NORMAL' | 'WATCH'
    gpuFilter: "all",
    // 'all' | 'verified' | 'benchmark'
    sort: "value",
    desc: !0,
    // Detail analytics & Binance-grade AI-Native trading terminal state
    cashTab: "curve",
    // 'curve' | 'stress' | 'receipts' | 'fundamentals'
    chartMode: "kline",
    // 'kline' | 'depth' | 'model'
    chartOverlayFair: !0,
    chartOverlayPins: !0,
    chartOverlayGuard: !0,
    tf: "1H",
    // '15m' | '1H' | '4H' | '1D' | '1W'
    obTab: "book",
    // 'book' | 'trades'
    bottomTab: "flow",
    // 'flow' | 'a2a' | 'positions' | 'orders' | 'fills' | 'asset'
    execAlgo: "optimal",
    // 'optimal' | 'iceberg' | 'dark_rfq'
    useA2aRoute: !0,
    expandedRowId: "",
    stressRatio: 1,
    // 0.50 .. 1.50
    computeMode: "profit_share",
    // 'profit_share' | 'lease'
    residualPct: 50,
    // 0 .. 100
    selectedFleetCell: 0,
    liveActiveAgents: 312,
    liveLatencyMs: 112,
    liveFillsPerMin: 48,
    livePipeStep: 2,
    networkFeed: [
      {
        ts: "17:58:42",
        stage: "FILL",
        assetId: "sembly.ai",
        textZh: "\u6A21\u62DF\u6210\u4EA4 \xB7 Pool(Sembly AI) \xB7 Buy $10,000 @ $904\uFF08\u4F4E\u4E8E\u6A21\u578B\u4F30\u503C $914 \xB7 \u9996\u635F\u7F13\u51B2 20%\uFF09",
        textEn: "Sim Fill \xB7 Pool(Sembly AI) \xB7 Buy $10,000 @ $904 (Model $914 \xB7 20% Buffer)"
      },
      {
        ts: "17:58:39",
        stage: "RISK",
        assetId: "phala-b300-fleet",
        textZh: "\u98CE\u63A7\u6821\u9A8C \xB7 Phala B300 \xB7 19/32 \u8282\u70B9\u5728\u7EBF \xB7 Hillsboro 504kW \xB7 Loss Payee $12.5M",
        textEn: "Risk Check \xB7 Phala B300 \xB7 19/32 Nodes \xB7 Hillsboro 504kW \xB7 Loss Payee $12.5M"
      },
      {
        ts: "17:58:35",
        stage: "RFQ",
        assetId: "pingo.ai",
        textZh: "RFQ \u8BE2\u4EF7 \xB7 Pool(Pingo) \xB7 $15,000 \xB7 Buy $923 vs \u6A21\u578B\u4F30\u503C $935\uFF08\u56DE\u6B3E\u5468\u671F 8 mo\uFF09",
        textEn: "RFQ Quote \xB7 Pool(Pingo) \xB7 $15,000 \xB7 Buy $923 vs Model $935 (8m Payback)"
      },
      {
        ts: "17:58:31",
        stage: "QUOTE",
        assetId: "moltsets.com",
        textZh: "\u5B9A\u4EF7\u66F4\u65B0 \xB7 MoltSets \xB7 P = q\u1D57 \u6D4B\u7B97 Buy $904 \xB7 20% \u9996\u635F\u7F13\u51B2 + -40% \u7194\u65AD\u7EBF",
        textEn: "Pricing \xB7 MoltSets \xB7 P = q^t Buy $904 \xB7 20% First-Loss + -40% Circuit Breaker"
      }
    ],
    // Right 380px Execution Dock state
    execMode: "confirm",
    // 'managed' (托管) | 'confirm' (确认)
    managedCapUsd: 1e4,
    managedCircuitBreaker: !0,
    managedCmdDraft: "",
    side: "buy",
    // 'buy' | 'sell'
    orderType: "market",
    // 'market' | 'limit'
    limitBuyPer1000: 880,
    limitDraft: "880",
    amount: 5e3,
    amountDraft: "5000",
    review: !1,
    notice: "",
    noticeTone: "info",
    // 'info' | 'warn' | 'ok'
    // Portfolio & Ledger (Zone D)
    balanceUsd: 5e4,
    ledgerTab: "positions",
    // 'positions' | 'orders' | 'fills'
    positions: [],
    openOrders: [],
    fills: [],
    // MCP Standalone Landing state
    mcpHost: "lokachat",
    // 'lokachat' | 'codex' | 'claude' | 'telegram' | 'dev'
    mcpMaxTxUsd: 1e4,
    mcpAllowCashflow: !0,
    mcpAllowCompute: !0,
    mcpAutoCircuit: !0,
    mcpCopied: !1,
    mcpSandboxOutput: null,
    // V18 Autonomous Agent Trading Engine state (Zero chatboxes)
    agentStrategy: "dual_engine",
    // 'cashflow_arb' | 'gpu_yield' | 'dual_engine'
    agentRunning: !1,
    agentCycleCount: 0,
    agentSessionFills: 0,
    pendingProposal: null,
    // { id, tab, assetId, assetName, counterparty, side, faceValue, payUsd, estGainLabel, reason, mode }
    agentLog: [
      {
        ts: "17:24:10",
        stage: "SCAN",
        textZh: "Agent \u5F15\u64CE\u5C31\u7EEA \xB7 \u5DF2\u63A5\u5165 13 \u4E2A\u6838\u9A8C\u73B0\u91D1\u6D41\u6C60 + 4 \u4E2A\u7B97\u529B\u501F\u8D37\u6C60\u5B9E\u65F6\u62A5\u4EF7",
        textEn: "Agent engine ready \xB7 Connected to 13 cashflow + 4 GPU debt pools"
      },
      {
        ts: "17:24:18",
        stage: "A2A",
        textZh: "Tokyo-Yield-Agent \u2194 Pool-Agent(phala-b300) \xB7 \u6838\u9A8C Loss Payee $12.5M \u751F\u6548",
        textEn: "Tokyo-Yield-Agent \u2194 Pool-Agent(phala-b300) \xB7 Loss Payee $12.5M verified"
      },
      {
        ts: "17:24:25",
        stage: "BUY",
        textZh: "Cashflow-Discount-Twin \u81EA\u52A8\u6210\u4EA4 Buy Sembly AI \xB7 $4,520\uFF0820% \u9996\u635F\u96F6\u4E8F\u4FDD\u62A4\uFF09",
        textEn: "Cashflow-Discount-Twin filled Buy Sembly AI \xB7 $4,520 (20% first-loss active)"
      }
    ],
    ...overrides
  };
}
function getEffectiveTwin(st) {
  if (st.twinProfile && typeof st.twinProfile.name == "string" && st.twinProfile.name.trim())
    return {
      name: st.twinProfile.name.trim(),
      riskTier: st.twinProfile.riskTier || "balanced",
      source: "local"
    };
  let apiTwin = st.account?.twin;
  return st.account?.user_id && apiTwin?.registered === !0 && typeof apiTwin.name == "string" && apiTwin.name.trim() ? {
    name: apiTwin.name.trim(),
    riskTier: apiTwin.riskTier || "balanced",
    source: "account"
  } : null;
}
function resolveActiveAsset(st) {
  if (!st.selectedId) return null;
  let target = String(st.selectedId).toLowerCase();
  if (st.tab === "gpu")
    return buildComputeRows().find((p) => String(p.id).toLowerCase() === target) || null;
  let found = buildCashflowRows(st.projects).find((p) => String(p.id).toLowerCase() === target);
  if (found) return found;
  let fallback = SEED_FALLBACK_ASSETS.map((o, i) => normalizeDiscoveryProject(o, i)).filter(Boolean);
  return buildCashflowRows(fallback).find((p) => String(p.id).toLowerCase() === target) || null;
}
var seqCounter = 1;
function makeId(prefix) {
  return seqCounter += 1, `${prefix}-${Date.now().toString(36).slice(-4).toUpperCase()}${String(seqCounter).padStart(2, "0")}`;
}
function buildV16McpSnippet(st) {
  let maxTx = Math.max(1e3, Number(st.mcpMaxTxUsd) || 1e4), scopes = [
    ...st.mcpAllowCashflow ? ["cashflow:buy", "cashflow:sell"] : [],
    ...st.mcpAllowCompute ? ["compute_debt:buy", "compute_debt:sell"] : [],
    "markets:read",
    "pricing:quote"
  ], circuitFlag = st.mcpAutoCircuit ? "auto_pause_40pct=true" : "auto_pause_40pct=false";
  return st.mcpHost === "lokachat" ? `# \u5728 LokaChat \u5206\u8EAB\u4E2D\u4E00\u952E\u5B89\u88C5 Loka MCP \u4EA4\u6613\u63D2\u4EF6
/plugin install @loka/mcp-server
/policy set max_order_usd=${maxTx} ${circuitFlag} scopes=${scopes.join(",")}

# \u88C5\u597D\u540E\u76F4\u63A5\u5BF9\u5206\u8EAB\u4E0B\u8FBE\u4EA4\u6613\u6307\u4EE4\uFF1A
"\u67E5\u770B Phala B300 \u7B97\u529B\u503A\u4E0E Pingo \u73B0\u91D1\u6D41\u5B9E\u65F6\u62A5\u4EF7\uFF0C\u5404 Buy $5,000\uFF0C\u89E6\u53D1 -40% \u81EA\u52A8\u505C\u76D8"` : st.mcpHost === "codex" ? `# Codex CLI \u4E00\u884C\u6CE8\u518C Loka MCP \u63D2\u4EF6
codex mcp add loka-exchange -- npx -y @loka/mcp-server \\
  --max-order-usd ${maxTx} \\
  --scopes "${scopes.join(",")}" \\
  --circuit-breaker ${st.mcpAutoCircuit ? "on" : "off"}` : st.mcpHost === "claude" ? JSON.stringify(
    {
      mcpServers: {
        "loka-exchange": {
          command: "npx",
          args: ["-y", "@loka/mcp-server"],
          env: {
            LOKA_API_KEY: "<YOUR_SCOPED_KEY>",
            LOKA_MAX_ORDER_USD: String(maxTx),
            LOKA_SCOPES: scopes.join(","),
            LOKA_AUTO_PAUSE_40PCT: String(!!st.mcpAutoCircuit)
          }
        }
      }
    },
    null,
    2
  ) : st.mcpHost === "telegram" ? `# \u5728 Telegram Bot \u4E2D\u6302\u8F7D Loka MCP
1. \u5411 @LokaTwinBot \u53D1\u9001\u914D\u5BF9\u6307\u4EE4\uFF1A
   /bind_mcp max_order=${maxTx} ${circuitFlag}
2. \u7FA4\u804A\u6216\u79C1\u804A\u76F4\u63A5\u6267\u884C\uFF1A
   /quote phala-b300-fleet
   /buy pingo.ai 5000 limit=880` : `// \u5916\u90E8\u5F00\u53D1\u8005 Agent \u63A5\u5165 Loka MCP SDK
import { createLokaMcpClient } from '@loka/mcp-server';

const loka = createLokaMcpClient({
  apiKey: process.env.LOKA_API_KEY,
  policy: {
    maxOrderUsd: ${maxTx},
    autoCircuitBreaker: ${!!st.mcpAutoCircuit},
    scopes: ${JSON.stringify(scopes)},
  },
});

const quote = await loka.call('quote_pricing', { market: 'cashflow', assetId: 'pingo.ai', side: 'Buy', amountUsd: 5000 });
const gpu   = await loka.call('simulate_compute_structure', { assetId: 'phala-b300-fleet', mode: 'profit_share', residualPct: 50 });`;
}
function computeAiAssetSignal(item, isZh = !0, stressRatio = 1, residualPct = 50) {
  if (item.gpu) {
    let covRatio = item.facilityUsd > 0 ? item.equipmentValueUsd / item.facilityUsd : 1.2, isVerified = item.listingTier === "verified", proj = computeGpuLoanProjection(item, 1e4, item.defaultMode || "profit_share", residualPct), score2 = clamp(
      Math.round(80 + (isVerified ? 9 : 2) + Math.min(5, covRatio * 2.5) + (item.aprHigh >= 20 ? 3 : 1)),
      76,
      97
    ), badge2 = isVerified ? isZh ? `AI ${score2} \xB7 \u5B9E\u76D8\u4F18\u5148` : `AI ${score2} \xB7 Verified Top` : isZh ? `AI ${score2} \xB7 \u57FA\u51C6\u5BF9\u6BD4` : `AI ${score2} \xB7 Benchmark`, thesis2 = isZh ? `${item.operator} ${item.hardware}\uFF0C\u8D22\u4EA7\u9669 Loss Payee ${fmtCompact(item.insurance?.propertyLimitUsd || 0)} \u7B2C\u4E00\u987A\u4F4D\u4FDD\u969C\uFF1B\u5F53\u524D\u6A21\u5F0F\u6309 $10K \u6D4B\u7B97\u603B\u56DE\u6B3E ${money(proj.totalCashbackUsd)}\uFF08\u5355\u5229\u5E74\u5316 ${proj.estAprPct}%\uFF09\u3002` : `${item.operator} ${item.hardware} with ${fmtCompact(item.insurance?.propertyLimitUsd || 0)} Loss Payee lien; $10K projects ${money(proj.totalCashbackUsd)} total return (${proj.estAprPct}% simple APR).`;
    return { score: score2, badge: badge2, thesis: thesis2, tone: isVerified ? "buy" : "neutral" };
  }
  let pr = computePoolPricing(item, stressRatio), netRet = pr.buyPer1000 > 0 ? Number(((1e3 - pr.buyPer1000) / pr.buyPer1000 * 100).toFixed(1)) : 0, zeroLossDrop = (20 + netRet).toFixed(1), paused = pr.riskState === "AI_RISK_PAUSE", mrrBonus = item.mrr >= 1e5 ? 10 : item.mrr >= 4e4 ? 6 : 2, termBonus = pr.t <= 10 ? 5 : 2, score = paused ? 48 : clamp(Math.round(76 + mrrBonus + termBonus + Math.min(5, netRet * 0.35)), 72, 96), badge = paused ? isZh ? `AI ${score} \xB7 \u7194\u65AD\u505C\u76D8` : `AI ${score} \xB7 Halted` : score >= 90 ? isZh ? `AI ${score} \xB7 \u5EFA\u8BAE Buy` : `AI ${score} \xB7 Buy Signal` : isZh ? `AI ${score} \xB7 \u9996\u635F\u7A33\u5065` : `AI ${score} \xB7 Buffered`, thesis = paused ? isZh ? "\u8425\u6536\u8DCC\u7834 -40% \u9608\u503C\uFF0CTwin AI \u5DF2\u81EA\u52A8\u89E6\u53D1\u7194\u65AD\u505C\u76D8\u5E76\u51BB\u7ED3\u65B0\u589E Buy\uFF0C\u4F18\u5148\u4FDD\u62A4\u5B58\u91CF\u56DE\u6B3E\u3002" : "Revenue breached -40% circuit breaker; Twin AI froze new Buy fills to protect existing holders." : isZh ? `\u6708\u6536 ${amt(item.mrr)} \xB7 ${pr.t}m \u56DE\u6B3E\uFF0C\u5F53\u524D Buy $${pr.buyPer1000}\uFF08\u51C0\u8D5A +${netRet}%\uFF09\uFF1B\u53E0\u52A0 20% \u9996\u635F\u540E\u56DE\u6B3E\u7F3A\u53E3\u8FBE -${zeroLossDrop}% \u4ECD\u4E0D\u4E8F\u672C\u91D1\u3002` : `MRR ${amt(item.mrr)} over ${pr.t}m at Buy $${pr.buyPer1000} (+${netRet}%); 20% first-loss buffer protects principal down to -${zeroLossDrop}%.`;
  return { score, badge, thesis, tone: paused ? "sell" : score >= 90 ? "buy" : "neutral" };
}
function runTwinAiQuery(rawText, st) {
  let isZh = st.lang === "zh", q = String(rawText || "").trim(), qLow = q.toLowerCase(), cashRows = buildCashflowRows(st.projects).map((r) => ({ ...r, ai: computeAiAssetSignal(r, isZh) })).sort((a, b) => b.ai.score - a.ai.score), gpuRows = buildComputeRows().map((r) => ({ ...r, ai: computeAiAssetSignal(r, isZh) })).sort((a, b) => b.ai.score - a.ai.score), twinName = getEffectiveTwin(st)?.name || "Twin AI";
  if (/phala|b300|nvl72|利润|租赁|算力|gpu|lease/i.test(qLow) && !/组合|配置|分散|alloc/i.test(qLow)) {
    let b300 = gpuRows.find((p) => p.id === "phala-b300-fleet") || gpuRows[0], nvl = gpuRows.find((p) => p.id === "phala-rubin-nvl72") || gpuRows[1] || b300, ps50 = computeGpuLoanProjection(b300, 1e4, "profit_share", 50), lease = computeGpuLoanProjection(nvl, 1e4, "lease", 50);
    return {
      kind: "compare_gpu",
      title: isZh ? `${twinName} \u7814\u5224 \xB7 Phala \u5229\u6DA6\u5206\u6210 70% vs 36\u671F\u56FA\u5B9A\u79DF\u8D41` : `${twinName} \xB7 Phala Profit-Share vs 36m Lease`,
      summary: isZh ? `\u6309 $10,000 \u672C\u91D1\u6D4B\u7B97\uFF1APhala B300 \u5229\u6DA6\u5206\u6210\uFF0850% \u6B8B\u503C\uFF09\u9884\u8BA1\u6BCF\u5B63\u5206\u7EA2 ${money(ps50.quarterlyPayoutUsd)} + \u9000\u51FA\u56DE\u6536 ${money(ps50.exitSettlementUsd)} = \u5408\u8BA1 ${money(ps50.totalCashbackUsd)}\uFF1BVera Rubin NVL72 36 \u671F\u79DF\u8D41\u6BCF\u6708\u56FA\u5B9A\u56DE\u6B3E ${money(lease.monthlyPayoutUsd)}\uFF0C\u5408\u8BA1 ${money(lease.totalCashbackUsd)}\uFF081.20\xD7\uFF0C\u6CE2\u52A8\u6700\u4F4E\uFF09\u3002` : `On $10,000: B300 Profit-Share (50% residual) totals ${money(ps50.totalCashbackUsd)} (${money(ps50.quarterlyPayoutUsd)}/Q); NVL72 36m Lease pays fixed ${money(lease.monthlyPayoutUsd)}/mo totaling ${money(lease.totalCashbackUsd)} (1.20x).`,
      items: [
        {
          label: isZh ? "Phala \xB7 DGX B300\uFF0870% \u5229\u6DA6\u5206\u6210\uFF09" : "Phala \xB7 DGX B300 (70% Profit-Share)",
          meta: isZh ? `AI ${b300.ai.score} \xB7 \u5B63\u5206 ${money(ps50.quarterlyPayoutUsd)} \xB7 \u6B8B\u503C\u9000\u51FA ${money(ps50.exitSettlementUsd)}` : `AI ${b300.ai.score} \xB7 ${money(ps50.quarterlyPayoutUsd)}/Q`,
          href: `#gpu/${encodeURIComponent(b300.id)}`
        },
        {
          label: isZh ? "Phala \xB7 Vera Rubin NVL72\uFF0836\u671F\u79DF\u8D41\uFF09" : "Phala \xB7 Vera Rubin NVL72 (36m Lease)",
          meta: isZh ? `AI ${nvl.ai.score} \xB7 \u6708\u4ED8 ${money(lease.monthlyPayoutUsd)} \xB7 Loss Payee $34M` : `AI ${nvl.ai.score} \xB7 ${money(lease.monthlyPayoutUsd)}/mo`,
          href: `#gpu/${encodeURIComponent(nvl.id)}`
        }
      ],
      execPlan: [
        { tab: "gpu", id: b300.id, name: b300.code, amount: 5e3, mode: "profit_share" },
        { tab: "gpu", id: nvl.id, name: nvl.code, amount: 5e3, mode: "lease" }
      ]
    };
  }
  if (/压力|40%|风险|预警|首损|熔断|stress|risk/i.test(qLow)) {
    let top3 = cashRows.slice(0, 3);
    return {
      kind: "stress_scan",
      title: isZh ? `${twinName} \u5168\u76D8\u98CE\u63A7\u626B\u63CF \xB7 -40% \u8425\u6536\u538B\u529B\u4E0E 20% \u9996\u635F\u9A8C\u7B97` : `${twinName} Risk Scan \xB7 -40% Shock & 20% First-Loss`,
      summary: isZh ? `\u5DF2\u5BF9\u5168\u90E8 ${cashRows.length} \u4E2A\u73B0\u91D1\u6D41\u6C60\u6267\u884C -20% / -40% \u538B\u529B\u9A8C\u7B97\uFF1A20% \u7F3A\u53E3\u5185\u6240\u6709\u6C60\u5747\u7531\u9996\u635F\u7F13\u51B2 100% \u5438\u6536\uFF08\u4E70\u65B9\u672C\u91D1\u96F6\u635F\uFF09\uFF1B\u5F53\u6708\u6536\u504F\u79BB \u2264 -40% \u65F6\uFF0CAI \u81EA\u52A8\u7194\u65AD\u51BB\u7ED3\u65B0\u589E Buy\u3002\u4EE5\u4E0B 3 \u4E2A\u6807\u7684\u6297\u8DCC\u5B89\u5168\u8FB9\u9645\u6700\u9AD8\uFF1A` : `Stress-tested all ${cashRows.length} cashflow pools: 20% first-loss fully absorbs up to -20% shortfall; <= -40% triggers AI circuit breaker. Top resilient pools:`,
      items: top3.map((r) => ({
        label: `${r.name} (${r.sub})`,
        meta: isZh ? `\u6708\u6536 ${amt(r.mrr)} \xB7 \u96F6\u4E8F\u5BB9\u9519 -${(20 + r.netReturnPct).toFixed(1)}% \xB7 Buy $${r.buyPer1000}` : `MRR ${amt(r.mrr)} \xB7 Zero-loss down to -${(20 + r.netReturnPct).toFixed(1)}%`,
        href: `#cash/${encodeURIComponent(r.id)}`
      })),
      execPlan: top3.slice(0, 1).map((r) => ({ tab: "cash", id: r.id, name: r.name, amount: 5e3 }))
    };
  }
  if (/配置|组合|分散|买|buy|10000|10,000|1万|5000|alloc/i.test(qLow)) {
    let kMatch = q.match(/\$?\s*(\d+(?:\.\d+)?)\s*[kK]\b/), bigMatch = q.match(/\$?\s*(\d{1,3}(?:,\d{3})+|\d{4,7})\b/), budget = 1e4;
    kMatch ? budget = Math.round(Number(kMatch[1]) * 1e3) : bigMatch && (budget = Math.round(Number(bigMatch[1].replace(/,/g, "")))), budget = clamp(Math.round(budget / 1e3) * 1e3, 2e3, 25e3);
    let cashAmt = Math.max(1e3, Math.floor(budget / 2e3) * 1e3), gpuAmt = Math.max(1e3, budget - cashAmt), bestCash = cashRows[0], bestGpu = gpuRows[0];
    return {
      kind: "allocate",
      title: isZh ? `${twinName} \u8DE8\u54C1\u7C7B\u7EC4\u5408\u5EFA\u8BAE \xB7 ${money(budget)}\uFF08\u73B0\u91D1\u6D41 + \u7B97\u529B\u503A\uFF09` : `${twinName} Cross-Asset Plan \xB7 ${money(budget)}`,
      summary: isZh ? `\u6309\u98CE\u9669\u6536\u76CA\u6BD4\u6700\u4F18\u5206\u914D ${money(budget)}\uFF1A50% \u4E70\u5165\u9AD8\u6708\u6536\u73B0\u91D1\u6D41\u6C60 ${bestCash.name}\uFF08Buy $${bestCash.buyPer1000} \xB7 20% \u9996\u635F\u4FDD\u62A4\uFF09\uFF0C50% \u914D\u7F6E\u5B9E\u76D8\u7B97\u529B\u503A ${bestGpu.code}\uFF08Loss Payee \u4FDD\u9669\u7B2C\u4E00\u987A\u4F4D\uFF09\u3002\u70B9\u51FB\u4E0B\u65B9\u6309\u94AE\u53EF\u7531 Twin \u4E00\u952E\u6A21\u62DF\u6210\u4EA4\u3002` : `Optimal ${money(budget)} split: 50% ${bestCash.name} cashflow (20% first-loss) + 50% ${bestGpu.code} insured GPU debt. Click below for 1-click Twin execution.`,
      items: [
        {
          label: `Buy ${bestCash.name} \xB7 ${money(cashAmt)}`,
          meta: isZh ? `${bestCash.ai.badge} \xB7 \u6708\u6536 ${amt(bestCash.mrr)} \xB7 \u51C0\u8D5A +${bestCash.netReturnPct}%` : `${bestCash.ai.badge} \xB7 +${bestCash.netReturnPct}%`,
          href: `#cash/${encodeURIComponent(bestCash.id)}`
        },
        {
          label: `Buy ${bestGpu.nameZh} \xB7 ${money(gpuAmt)}`,
          meta: isZh ? `${bestGpu.ai.badge} \xB7 \u5E74\u5316 ${pct(bestGpu.aprLow, 1)}\u2013${pct(bestGpu.aprHigh, 1)}` : `${bestGpu.ai.badge}`,
          href: `#gpu/${encodeURIComponent(bestGpu.id)}`
        }
      ],
      execPlan: [
        { tab: "cash", id: bestCash.id, name: bestCash.name, amount: cashAmt },
        { tab: "gpu", id: bestGpu.id, name: bestGpu.code, amount: gpuAmt, mode: bestGpu.defaultMode || "profit_share" }
      ]
    };
  }
  let picks = [cashRows[0], cashRows[1], gpuRows[0]].filter(Boolean);
  return {
    kind: "top_scan",
    title: isZh ? `${twinName} \u5168\u5E02\u573A\u626B\u63CF \xB7 AI \u7EFC\u5408\u8BC4\u5206 Top 3 \u6807\u7684` : `${twinName} Market Scan \xB7 Top 3 AI-Rated Pools`,
    summary: isZh ? `\u5DF2\u5B9E\u65F6\u6838\u9A8C ${cashRows.length} \u4E2A\u73B0\u91D1\u6D41\u6C60\u4E0E ${gpuRows.length} \u4E2A\u7B97\u529B\u501F\u8D37\u6C60\uFF0C\u6309\u300C\u6708\u6536\u8986\u76D6\u5EA6 + \u9996\u635F\u5B89\u5168\u8FB9\u9645 + \u62B5\u62BC\u4FDD\u9669\u987A\u4F4D\u300D\u7B5B\u51FA\u5F53\u524D\u6700\u9AD8\u6027\u4EF7\u6BD4 Top 3\uFF1A` : `Scanned ${cashRows.length} cashflow pools and ${gpuRows.length} compute debt facilities by revenue coverage, first-loss safety, and insured lien:`,
    items: picks.map((p) => ({
      label: p.gpu ? isZh ? p.nameZh : p.nameEn : `${p.name} (${p.sub})`,
      meta: p.gpu ? `${p.ai.badge} \xB7 ${pct(p.aprLow, 1)}\u2013${pct(p.aprHigh, 1)} \xB7 Loss Payee ${fmtCompact(p.insurance.propertyLimitUsd)}` : `${p.ai.badge} \xB7 Buy $${p.buyPer1000} \xB7 +${p.netReturnPct}%`,
      href: `#${p.gpu ? "gpu" : "cash"}/${encodeURIComponent(p.id)}`
    })),
    execPlan: [
      { tab: "cash", id: cashRows[0].id, name: cashRows[0].name, amount: 5e3 }
    ]
  };
}
var AGENT_STRATEGIES = [
  {
    id: "cashflow_arb",
    nameZh: "\u73B0\u91D1\u6D41\u6298\u4EF7\u5957\u5229",
    nameEn: "Cashflow Discount Arb",
    descZh: "\u81EA\u52A8\u626B\u63CF\u6708\u6536 \u2265$40K \xB7 \u51C0\u8D5A \u22659% \u81EA\u52A8 Buy \xB7 20% \u9996\u635F\u5B88\u62A4",
    descEn: "Auto-Buy verified MRR \u2265$40K pools with \u22659% net return"
  },
  {
    id: "gpu_yield",
    nameZh: "\u7B97\u529B\u503A\u6536\u76CA\u6536\u5272",
    nameEn: "GPU Debt Yield Hunter",
    descZh: "\u81EA\u52A8\u914D\u7F6E Phala B300 \u5229\u6DA6\u5206\u6210 70% & NVL72 36\u671F\u79DF\u8D41",
    descEn: "Allocate across Phala B300 70% profit-share & NVL72 36m lease"
  },
  {
    id: "dual_engine",
    nameZh: "\u8DE8\u54C1\u7C7B\u53CC\u5F15\u64CE\u8F6E\u52A8",
    nameEn: "Cross-Asset Dual Engine",
    descZh: "50% \u73B0\u91D1\u6D41 + 50% \u7B97\u529B\u503A\u81EA\u52A8\u5747\u8861 \xB7 -40% \u81EA\u52A8\u7194\u65AD\u505C\u76D8",
    descEn: "Auto-rebalance 50% Cashflow + 50% Insured GPU Debt"
  }
];
function buildAgentTradeProposal(st, specificItem = null) {
  let isZh = st.lang === "zh", cashRows = buildCashflowRows(st.projects).map((r) => ({ ...r, ai: computeAiAssetSignal(r, isZh) })).sort((a, b) => b.ai.score - a.ai.score), gpuRows = buildComputeRows().map((r) => ({ ...r, ai: computeAiAssetSignal(r, isZh) })).sort((a, b) => b.ai.score - a.ai.score), target = specificItem, listed = cashRows.filter((r) => quoteOf(r) === "engine");
  if (!target && listed.length)
    target = listed[(st.agentCycleCount || 0) % listed.length];
  else if (!target) {
    let idx = st.agentCycleCount || 0;
    st.agentStrategy === "cashflow_arb" ? target = cashRows[idx % Math.max(1, Math.min(4, cashRows.length))] : st.agentStrategy === "gpu_yield" ? target = gpuRows[idx % Math.max(1, Math.min(2, gpuRows.length))] : target = idx % 2 === 0 ? cashRows[Math.floor(idx / 2) % Math.max(1, Math.min(4, cashRows.length))] : gpuRows[Math.floor(idx / 2) % Math.max(1, Math.min(2, gpuRows.length))];
  }
  if (!target) return null;
  let isGpu = !!target.gpu, cap = Math.max(1e3, Math.min(Number(st.managedCapUsd) || 5e3, 1e4)), faceValue = Math.min(cap, st.balanceUsd >= cap ? cap : Math.max(1e3, Math.floor(st.balanceUsd / 1e3) * 1e3));
  if (isGpu) {
    let mode = target.defaultMode || "profit_share", proj = computeGpuLoanProjection(target, faceValue, mode, st.residualPct || 50), sig2 = computeAiAssetSignal(target, isZh, 1, st.residualPct || 50);
    return {
      id: makeId("PROP"),
      tab: "gpu",
      assetId: target.id,
      assetName: isZh ? target.nameZh : target.nameEn,
      code: target.code,
      counterparty: `Pool-Agent(${target.code.toLowerCase()})`,
      side: "buy",
      faceValue,
      payUsd: faceValue,
      mode,
      score: sig2.score,
      priceLabel: `${proj.estAprPct}% APR`,
      estGainLabel: isZh ? `\u9884\u8BA1\u603B\u56DE\u6B3E ${money(proj.totalCashbackUsd)}` : `Proj. ${money(proj.totalCashbackUsd)}`,
      reason: isZh ? `AI ${sig2.score} \u5206 \xB7 Loss Payee ${fmtCompact(target.insurance.propertyLimitUsd)} \u6838\u9A8C\u901A\u8FC7 \xB7 ${mode === "profit_share" ? "70% \u5229\u6DA6\u5206\u6210" : `${target.tenorMonths}\u671F\u56FA\u5B9A\u6708\u79DF`}` : `AI ${sig2.score} \xB7 Loss Payee ${fmtCompact(target.insurance.propertyLimitUsd)} verified`
    };
  }
  let pr = computePoolPricing(target, st.stressRatio || 1), payUsd = Math.round(pr.buyPer1000 * faceValue / 1e3), netGain = Math.max(0, faceValue - payUsd), sig = computeAiAssetSignal(target, isZh, st.stressRatio || 1);
  return {
    id: makeId("PROP"),
    tab: "cash",
    assetId: target.id,
    assetName: target.name,
    code: target.code || target.name,
    counterparty: `Pool-Agent(${target.id})`,
    side: "buy",
    faceValue,
    payUsd,
    mode: "market",
    score: sig.score,
    priceLabel: `$${pr.buyPer1000}`,
    estGainLabel: isZh ? `\u5230\u671F\u51C0\u8D5A +${money(netGain)}` : `Net +${money(netGain)}`,
    reason: isZh ? `AI ${sig.score} \u5206 \xB7 \u6708\u6536 ${amt(target.mrr)} \xB7 Buy $${pr.buyPer1000} \xB7 20% \u9996\u635F\u5B89\u5168` : `AI ${sig.score} \xB7 MRR ${amt(target.mrr)} \xB7 Buy $${pr.buyPer1000} \xB7 20% buffer`
  };
}
function formatTradingPair(item) {
  return item?.gpu ? `${String(item.code || "GPU").toUpperCase()} / USD` : `${(String(item?.name || item?.domain || "ASSET").replace(/\.[a-z]+$/i, "").replace(/[^a-zA-Z0-9\s]/g, " ").trim().split(/\s+/)[0] || item?.code || "LOKA").slice(0, 9).toUpperCase()} / USD`;
}
function renderEqualizer(isBuy = !0) {
  return `<span class="v21-eq ${isBuy ? "is-buy" : ""}" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>`;
}
function renderAgentIdenticon(hexStr = "A9F2", running = !1) {
  let seed = parseInt(String(hexStr).replace(/[^0-9A-F]/gi, ""), 16) || 43506, rects = [];
  for (let y = 0; y < 5; y += 1)
    for (let x = 0; x < 3; x += 1)
      (seed >> (y * 3 + x) % 16 & 1 || x === 2 && y === 2) && (rects.push(`<rect x="${x * 4 + 2}" y="${y * 4 + 2}" width="3.2" height="3.2" fill="currentColor"/>`), x < 2 && rects.push(`<rect x="${(4 - x) * 4 + 2}" y="${y * 4 + 2}" width="3.2" height="3.2" fill="currentColor"/>`));
  return `<span class="v21-identicon ${running ? "is-running" : ""}" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24">${rects.join("")}</svg></span>`;
}
function renderA2APulseStrip(st) {
  let isZh = st.lang === "zh", t = (zh, en) => isZh ? zh : en, cashRows = buildCashflowRows(st.projects), totalMrr = cashRows.reduce((s, r) => s + (r.value || 0), 0), totalGpuEquip = COMPUTE_POOLS.reduce((s, p) => s + (p.equipmentValueUsd || 0), 0), arbCount = cashRows.filter((r) => r.aiTel?.isArb).length, liveEvent = (st.networkFeed || [])[0] || (st.agentLog || [])[0], liveTxt = liveEvent ? isZh ? liveEvent.textZh : liveEvent.textEn : "";
  return `
    <div class="v19-pulse-strip" aria-label="AI-Native A2A Network Status">
      <div class="frame v19-pulse-inner">
        <span class="v19-pulse-tag">${renderEqualizer(!0)}<span>A2A NETWORK LIVE</span></span>
        <span class="v19-pulse-item">${t("\u53EF\u4EA4\u6613\u6C60", "POOLS")} <b class="num">${cashRows.length} ${t("\u73B0\u91D1\u6D41", "Cashflow")} \xB7 ${COMPUTE_POOLS.length} ${t("\u7B97\u529B\u503A", "GPU")}</b></span>
        <span class="v19-pulse-item">${t("\u6838\u9A8C\u6708\u6536\u603B\u989D", "TOTAL MRR")} <b class="num">${fmtCompact(totalMrr)}</b></span>
        <span class="v19-pulse-item">${t("\u786C\u4EF6\u62B5\u62BC\u603B\u503C", "GPU COLLATERAL")} <b class="num">${fmtCompact(totalGpuEquip)}</b></span>
        <button type="button" class="v21-pulse-arb-btn" data-a="risk-filter" data-v="ARB">${t(`\u6298\u4EF7\u6C60 ${arbCount} (P < \u4F30\u503C)`, `${arbCount} Discounted Pools`)}</button>
        <span class="v19-pulse-latest" id="v21LiveWire">${esc(liveTxt)}</span>
      </div>
    </div>`;
}
function renderMarketCategoryTabs(st) {
  let isZh = st.lang === "zh", t = (zh, en) => isZh ? zh : en, cashCount = (st.projects || []).length, gpuCount = COMPUTE_POOLS.length;
  return `
    <div class="v19-cat-bar" role="tablist" aria-label="Asset Categories">
      <div class="v19-cat-tabs">
        <a href="#cash" data-nav="cash" class="v19-cat-tab ${st.tab === "cash" ? "active" : ""}">
          <span>${t("\u73B0\u91D1\u6D41\u4EA4\u6613", "Cashflow Trading")}</span>
          <em class="num">${cashCount}</em>
        </a>
        <a href="#gpu" data-nav="gpu" class="v19-cat-tab ${st.tab === "gpu" ? "active" : ""}">
          <span>${t("\u6570\u636E\u4E2D\u5FC3 / \u7B97\u529B\u501F\u8D37", "Data Center / GPU Debt")}</span>
          <em class="num">${gpuCount}</em>
        </a>
      </div>
      <div class="v19-cat-meta">
        <span class="v16-status-pill"><i class="live-dot"></i>${st.tab === "gpu" ? t("\u786C\u4EF6\u62B5\u62BC \xB7 70%\u5229\u6DA6\u5206\u6210 / 36\u671F\u79DF\u8D41 \xB7 Loss Payee", "GPU Collateral \xB7 Profit-Share / Lease \xB7 Loss Payee") : t("Stripe / \u516C\u5F00\u9762\u677F\u6838\u9A8C \xB7 P = q\u1D57 \u5B9E\u65F6\u5B9A\u4EF7 \xB7 20% \u9996\u635F", "Verified Cashflow \xB7 P = q^t Pricing \xB7 20% First-Loss")}</span>
        <span class="v16-sim-pill">${t("\u6A21\u62DF\u4EA4\u6613 \xB7 USD", "SIMULATION \xB7 USD")}</span>
      </div>
    </div>`;
}
function renderHomeTwinCommandBar(st) {
  let isZh = st.lang === "zh", t = (zh, en) => isZh ? zh : en, twin = getEffectiveTwin(st), isManaged = st.execMode === "managed", riskLabels = {
    conservative: t("\u7A33\u5065", "Conservative"),
    balanced: t("\u5E73\u8861", "Balanced"),
    growth: t("\u8FDB\u53D6", "Growth")
  }, cashRows = buildCashflowRows(st.projects), topArb = cashRows.slice().sort((a, b) => (b.aiTel?.basisBps || 0) - (a.aiTel?.basisBps || 0))[0];
  if (!twin) {
    let guestStep = (st.livePipeStep || 2) % 4 + 1, riskHint = {
      conservative: t("\u5355\u7B14\u9650\u989D $3K \xB7 \u4F18\u5148\u9AD8\u9996\u635F\u7F13\u51B2\u6807\u7684 \xB7 -40% \u81EA\u52A8\u7194\u65AD", "Cap $3K \xB7 High buffer priority \xB7 -40% halt"),
      balanced: t("\u5355\u7B14\u9650\u989D $5K \xB7 20% \u9996\u635F\u7F13\u51B2 + Loss Payee \u4F18\u5148 \xB7 -40% \u7194\u65AD", "Cap $5K \xB7 20% buffer + Loss Payee \xB7 -40% halt"),
      growth: t("\u5355\u7B14\u9650\u989D $10K \xB7 \u6298\u4EF7\u73B0\u91D1\u6D41 + 70% \u7B97\u529B\u5229\u6DA6\u5206\u6210 \xB7 -40% \u7194\u65AD", "Cap $10K \xB7 Discounted cashflow + 70% GPU share")
    }[st.twinRiskDraft || "balanced"];
    return `
      <section class="v21-glass-stage" aria-label="Live A2A Floor and Locked Personal Agent Vault">
        <!-- Left 58%: Public Live A2A Order Flow Preview -->
        <div class="v21-theater-bay">
          <div class="v21-theater-head">
            <div class="v21-theater-title">
              ${renderEqualizer(!0)}
              <span class="v21-kicker">LIVE A2A EXCHANGE FLOOR</span>
              <span class="v21-spectator-pill">${t("\u53EA\u8BFB\u9884\u89C8 \xB7 \u6A21\u62DF\u64AE\u5408", "READ-ONLY \xB7 SIMULATION")}</span>
            </div>
            <div class="v21-theater-metrics num">
              <span>${t("\u63A5\u5165\u6C60\u6570", "POOLS")} <b>${cashRows.length + COMPUTE_POOLS.length}</b></span>
              <span>${t("\u98CE\u63A7\u89C4\u5219", "RISK")} <b class="dir-buy">-40% / 20%</b></span>
            </div>
          </div>

          <div class="v19-pipeline v21-guest-pipe" id="v21GuestPipe" aria-label="Live A2A Pipeline">
            ${[
      [1, t("01 \u5E02\u573A\u626B\u63CF", "01 MARKET SCAN")],
      [2, t("02 RFQ \u8BE2\u4EF7", "02 RFQ QUOTE")],
      [3, t("03 \u98CE\u63A7\u6821\u9A8C", "03 RISK CHECK")],
      [4, t("04 \u8BA2\u5355\u64AE\u5408", "04 ORDER MATCH")]
    ].map(([n, lbl]) => `<span class="v19-pipe-step ${guestStep === n ? "active" : ""}">${lbl}</span>`).join('<i class="v19-pipe-arr">\u2192</i>')}
          </div>

          <div class="v21-theater-feed" id="v21GuestFeed">
            ${(st.networkFeed || []).slice(0, 4).map(
      (ev, i) => `
              <div class="v18-log-row ${i === 0 ? "is-fresh" : ""}" data-feed-asset="${esc(ev.assetId || "")}">
                <span class="num v18-log-ts">${esc(ev.ts)}</span>
                <span class="v18-log-stage is-${ev.stage.toLowerCase()}">${esc(ev.stage)}</span>
                <span class="v18-log-txt">${esc(isZh ? ev.textZh : ev.textEn)}${i === 0 ? '<i class="v21-cursor"></i>' : ""}</span>
              </div>`
    ).join("")}
          </div>

          ${topArb ? `<div class="v21-shadow-radar">
                  <span>${t(
      `\u5B9A\u4EF7\u504F\u79BB\u63D0\u793A\uFF1A<b>${esc(topArb.name)}</b> \u5F53\u524D Buy $${topArb.buyPer1000}\uFF0C\u4F4E\u4E8E\u6A21\u578B\u4F30\u503C $${topArb.aiTel.fairPer1000}\uFF08<b class="dir-buy">+${topArb.aiTel.basisBps} bps</b>\uFF09\xB7 \u6CE8\u518C Twin \u540E\u53EF\u542F\u7528\u81EA\u52A8\u4EA4\u6613`,
      `Pricing Spread: <b>${esc(topArb.name)}</b> Buy $${topArb.buyPer1000} vs Model $${topArb.aiTel.fairPer1000} (<b class="dir-buy">+${topArb.aiTel.basisBps} bps</b>) \xB7 Register Twin to execute`
    )}</span>
                </div>` : ""}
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
              <span class="v19-lock-pill">\u25A0 LOCKED \xB7 \u672A\u5F00\u653E</span>
              <span class="v21-vault-sub">${t("\u6CE8\u518C\u540E\u89E3\u9501\u4EA4\u6613\u6743\u9650", "Register to Unlock")}</span>
            </div>
            <h2>${t("\u6CE8\u518C Twin \u540E\u89E3\u9501\u4F60\u7684\u81EA\u4E3B\u4EA4\u6613 Agent", "Register Your Twin to Unlock Autonomous Agent Trading")}</h2>
            <form class="v21-vault-form" id="v17HomeTwinForm">
              <div class="v21-name-row">
                <input id="v17HomeTwinName" type="text" maxlength="32" value="${esc(st.twinNameDraft)}" placeholder="${t("\u4E3A\u4F60\u7684\u4EA4\u6613 Agent \u547D\u540D\uFF08\u5982 sepera.twin\uFF09", "Name your Agent (e.g. sepera.twin)")}" autocomplete="off" required />
                <div class="v21-quick-names">
                  <button type="button" data-a="quick-twin-name" data-v="alpha.twin">alpha.twin</button>
                  <button type="button" data-a="quick-twin-name" data-v="yield.twin">yield.twin</button>
                </div>
              </div>
              <div class="v21-vault-risk-row">
                <div class="v19-lock-risks">
                  ${["conservative", "balanced", "growth"].map(
      (rk) => `<button type="button" data-a="twin-risk" data-v="${rk}" class="${st.twinRiskDraft === rk ? "active" : ""}">${riskLabels[rk]}</button>`
    ).join("")}
                </div>
                <button type="submit" class="solid v19-unlock-btn">${t("\u89E3\u9501\u4EA4\u6613 Agent \u2192", "Unlock Agent \u2192")}</button>
              </div>
              <div class="v21-risk-hint">${esc(riskHint)} \xB7 ${t("\u521D\u59CB $50,000 \u6A21\u62DF\u4F59\u989D", "$50K SIM USD")}</div>
            </form>
            ${st.notice && !st.selectedId ? `<div class="dock-notice is-${st.noticeTone}" style="margin-top:8px;" role="status">${esc(st.notice)}</div>` : ""}
          </div>
        </div>
      </section>`;
  }
  let posValue = (st.positions || []).reduce((s, p) => s + (Number(p.units) || 0), 0), estFloatingGain = Math.round(posValue * 0.094), prop = st.pendingProposal, activeStage = st.agentRunning ? st.agentCycleCount % 4 + 1 : prop ? 2 : 1, agentHex = Array.from(twin.name).reduce((h, c) => h * 31 + c.charCodeAt(0) & 65535, 43506).toString(16).toUpperCase().padStart(4, "0"), activeStrat = AGENT_STRATEGIES.find((s) => s.id === st.agentStrategy) || AGENT_STRATEGIES[2];
  return `
    <section class="v18-agent-desk v21-console-shell ${st.agentRunning ? "is-running" : ""}" aria-label="Autonomous Agent Trading Desk">
      <!-- Left: Living Twin Agent Persona, Pipeline & Structured Mandate Compiler -->
      <div class="v18-agent-left">
        <div class="v18-desk-top">
          <div class="v18-desk-id">
            ${renderAgentIdenticon(agentHex, st.agentRunning)}
            <div class="v19-agent-ident">
              <div class="v19-agent-title-row">
                <b>${esc(twin.name)}</b>
                <span class="v19-agent-id num">AGENT #0x${agentHex}</span>
                <span class="v19-agent-state ${st.agentRunning ? "is-run" : ""}">
                  ${renderEqualizer(st.agentRunning)}
                  ${st.agentRunning ? t(`\u81EA\u52A8\u8FD0\u884C\u4E2D \xB7 \u7B2C ${st.agentCycleCount} \u8F6E`, `RUNNING \xB7 CYCLE ${st.agentCycleCount}`) : t("\u5728\u7EBF\u5F85\u547D \xB7 \u5DF2\u63A5\u7BA1", "ONLINE \xB7 ARMED")}
                </span>
              </div>
              <small>${t(`\u98CE\u9669\u6863\u4F4D\uFF1A${riskLabels[twin.riskTier] || "\u5E73\u8861"} \xB7 24/7 \u76EF\u76D8 13 \u73B0\u91D1\u6D41\u8D26\u672C + 4 \u7B97\u529B\u6C60\u9065\u6D4B`, `${riskLabels[twin.riskTier] || "Balanced"} \xB7 Monitoring 13 Cashflow + 4 GPU Pools`)}</small>
            </div>
          </div>
          <div class="v18-desk-controls">
            <div class="v17-mode-pill" role="tablist">
              <button type="button" data-a="exec-mode" data-v="managed" class="${isManaged ? "active" : ""}">${t("\u6258\u7BA1", "Managed")}</button>
              <button type="button" data-a="exec-mode" data-v="confirm" class="${isManaged ? "" : "active"}">${t("\u786E\u8BA4", "Confirm")}</button>
            </div>
            ${st.agentRunning ? `<button type="button" class="v18-ctrl-btn" data-a="agent-pause">\u23F8 ${t("\u6682\u505C", "Pause")}</button>
                   <button type="button" class="dock-kill-btn" data-a="kill-managed">\u25A0 ${t("\u6025\u505C", "STOP")}</button>` : `<button type="button" class="solid v18-start-btn" data-a="agent-start">\u25B6 ${t("\u542F\u52A8 Agent \u81EA\u52A8\u4EA4\u6613", "Start Agent")}</button>`}
          </div>
        </div>

        <div class="v19-pipeline" aria-label="Agent Decision Pipeline">
          ${[
    [1, t("01 \u626B\u63CF\u5168\u5E02\u573A", "01 SCAN POOLS")],
    [2, t("02 A2A \u5BF9\u624B\u8BE2\u4EF7", "02 A2A QUOTE")],
    [3, t("03 \u62A4\u680F/\u9996\u635F\u6838\u9A8C", "03 GUARD CHECK")],
    [4, t("04 \u81EA\u52A8 Buy/Sell", "04 SETTLE FILL")]
  ].map(([n, lbl]) => `<span class="v19-pipe-step ${activeStage === n ? st.agentRunning ? "active is-scanning" : "active" : ""}">${lbl}</span>`).join('<i class="v19-pipe-arr">\u2192</i>')}
        </div>

        <!-- Execution Strategy Bar (Zero Chatbox) -->
        <div class="v21-mandate-bar">
          <span class="v21-mandate-lbl">${t("\u6267\u884C\u7B56\u7565", "STRATEGY")}</span>
          <div class="v21-mandate-chips">
            ${AGENT_STRATEGIES.map(
    (s) => `<button type="button" class="v21-m-chip ${st.agentStrategy === s.id ? "active" : ""}" data-a="agent-strategy" data-v="${s.id}">${esc(isZh ? s.nameZh : s.nameEn)}</button>`
  ).join("")}
          </div>
          <span class="v21-mandate-sep">|</span>
          <div class="v18-cap-seg">
            ${[3e3, 5e3, 1e4].map((cap) => `<button type="button" data-a="agent-cap" data-v="${cap}" class="${st.managedCapUsd === cap ? "active" : ""}">${t("\u9650\u989D", "Cap")} ${fmtCompact(cap)}</button>`).join("")}
          </div>
        </div>

        <div class="v18-guard-bar">
          <div class="v21-mandate-summary">${esc(isZh ? activeStrat.descZh : activeStrat.descEn)} \xB7 ${t("20% \u9996\u635F\u7F13\u51B2 / Loss Payee + -40% \u7194\u65AD\u7EBF", "20% First-Loss / Loss Payee + -40% Circuit Breaker")}</div>
          <div class="v18-telemetry">
            <span>${t("\u53EF\u7528", "AVAIL")} <b class="num">${money(st.balanceUsd)}</b></span>
            <span>${t("\u6301\u4ED3", "HELD")} <b class="num">${money(posValue)}</b></span>
            <span>${t("\u9884\u8BA1\u6536\u76CA", "EST. GAIN")} <b class="num dir-buy">+${money(estFloatingGain)}</b></span>
          </div>
        </div>
        ${st.notice && !st.selectedId ? `<div class="dock-notice is-${st.noticeTone}" style="margin-top:8px;" role="status">${esc(st.notice)}</div>` : ""}
      </div>

      <!-- Right: Live Agent Order Queue & Pending Execution Instructions -->
      <div class="v18-agent-right">
        <div class="v18-stream-head">
          <div>
            <span class="v16-eyebrow">${renderEqualizer(!0)} AGENT EXECUTION QUEUE</span>
            <b>${t("\u5B9E\u65F6\u8BA2\u5355\u6D41\u4E0E\u5F85\u786E\u8BA4\u6307\u4EE4", "Live Order Flow & Pending Orders")}</b>
          </div>
          <button type="button" class="v18-scan-btn" data-a="agent-step">\u26A1 ${t("\u7ACB\u5373\u626B\u63CF 1 \u8F6E", "Scan Now")}</button>
        </div>

        ${prop ? `<div class="v18-prop-box">
                <div class="v18-prop-top">
                  <span class="v16-side-tag is-buy">Buy</span>
                  <b>${esc(twin.name)} \u2194 ${esc(prop.counterparty)} \xB7 ${esc(prop.assetName)}</b>
                  <span class="num dir-buy">${esc(prop.estGainLabel)}</span>
                </div>
                <div class="v21-prop-diff num">
                  <span>${t("\u9884\u8BA1\u4F59\u989D", "Est. Bal")}: ${money(st.balanceUsd)} \u2192 <b>${money(Math.max(0, st.balanceUsd - prop.payUsd))}</b></span>
                  <span>${t("\u8DEF\u7531", "Route")}: <b>SOR (Book + RFQ)</b></span>
                  <span>\u2713 ${t("\u98CE\u63A7\u6821\u9A8C\u901A\u8FC7", "RISK PASS")}</span>
                </div>
                <small>${esc(prop.reason)}</small>
                <div class="v18-prop-actions">
                  <button type="button" class="solid v18-prop-ok" data-a="approve-proposal">\u2713 ${t(`\u6279\u51C6\u7531 Agent \u6210\u4EA4 (${money(prop.payUsd)})`, `Approve Agent Buy (${money(prop.payUsd)})`)}</button>
                  <button type="button" class="v18-prop-skip" data-a="skip-proposal">${t("\u8DF3\u8FC7", "Skip")}</button>
                </div>
              </div>` : ""}

        <div class="v18-log-list">
          ${(st.agentLog || []).slice(0, prop ? 3 : 5).map(
    (ev, i) => `
            <div class="v18-log-row ${i === 0 ? "is-fresh" : ""}">
              <span class="num v18-log-ts">${esc(ev.ts)}</span>
              <span class="v18-log-stage is-${ev.stage.toLowerCase()}">${esc(ev.stage)}</span>
              <span class="v18-log-txt">${esc(isZh ? ev.textZh : ev.textEn)}${i === 0 ? '<i class="v21-cursor"></i>' : ""}</span>
            </div>`
  ).join("")}
        </div>
      </div>
    </section>`;
}
function buildCashflowRows(projects) {
  return (projects || []).map((p, idx) => {
    let q = computePoolPricing(p, 1), aiTel = computeCashflowAiTelemetry(p, 1), netReturnPct = q.buyPer1000 > 0 ? Number(((1e3 - q.buyPer1000) / q.buyPer1000 * 100).toFixed(1)) : 0, spreadPct = q.buyPer1000 > 0 ? Number(((q.buyPer1000 - q.sellPer1000) / q.buyPer1000 * 100).toFixed(2)) : 0, apyPct = q.t > 0 ? Number((netReturnPct / q.t * 12).toFixed(1)) : netReturnPct, spark = Array.isArray(p.spark) && p.spark.length >= 2 ? p.spark : [100, 104, 108], momPct = Number(((spark[spark.length - 1] - spark[0]) / Math.max(1, spark[0]) * 100).toFixed(1)), activeAgents = 8 + (idx * 7 + Math.round(p.mrr / 12e3)) % 28;
    return {
      ...p,
      id: p.domain,
      gpu: !1,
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
      aiTel
    };
  });
}
function buildComputeRows() {
  return COMPUTE_POOLS.map((p, idx) => ({
    ...p,
    gpu: !0,
    name: p.nameZh,
    nameEn: p.nameEn,
    sub: p.hardware,
    value: p.facilityUsd,
    term: p.tenorMonths,
    price: p.equipmentValueUsd,
    extra: p.filledPct,
    collateralRatioPct: p.facilityUsd > 0 ? Math.round(p.equipmentValueUsd / p.facilityUsd * 100) : 130,
    activeAgents: 14 + idx * 9,
    aprLow: Math.min(p.historicalLoanAprPct, p.annualizedOperatingReturnPct),
    aprHigh: Math.max(p.headlineLoanAprPct || p.historicalLoanAprPct, p.annualizedOperatingReturnPct),
    aiTel: computeGpuAiTelemetry(p, 50)
  }));
}
function buildAssetOrderBook(item, stressRatio = 1) {
  if (!!item.gpu) {
    let tel2 = item.aiTel || computeGpuAiTelemetry(item, 50), mid = 1e3, baseDepth = Math.round((item.remainingUsd || item.facilityUsd * 0.25) / 24), askTags2 = ["PL", "PL", "MM", "MM", "PL", "MM", "TW", "PL", "MM", "PL"], bidTags2 = ["TW", "MM", "TW", "TW", "MM", "TW", "MM", "TW", "MM", "TW"], asks2 = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((lvl, idx) => {
      let px2 = mid + lvl * 2, sz = Math.max(12e3, Math.round(baseDepth * (0.45 + lvl * 0.18) / 1e3) * 1e3);
      return { price: px2, sizeUsd: sz, label: `$${px2}`, agentTag: askTags2[idx % askTags2.length], isArb: px2 < tel2.fairPricePer1000 };
    }), bids2 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((lvl, idx) => {
      let px2 = Math.round(mid * (1 - (item.secondarySellHaircutPct || 3.5) / 100) - (lvl - 1) * 2), sz = Math.max(1e4, Math.round(baseDepth * (0.55 + lvl * 0.17) / 1e3) * 1e3);
      return { price: px2, sizeUsd: sz, label: `$${px2}`, agentTag: bidTags2[idx % bidTags2.length], isArb: !1 };
    }), cumA2 = 0;
    for (let i = asks2.length - 1; i >= 0; i -= 1)
      cumA2 += asks2[i].sizeUsd, asks2[i].cumUsd = cumA2;
    let cumB2 = 0;
    for (let i = 0; i < bids2.length; i += 1)
      cumB2 += bids2[i].sizeUsd, bids2[i].cumUsd = cumB2;
    let maxCum2 = Math.max(cumA2, cumB2, 1), buyPct2 = Math.round(cumB2 / (cumA2 + cumB2) * 100);
    return {
      asks: asks2,
      bids: bids2,
      maxCum: maxCum2,
      midLabel: "$1,000.00",
      spreadLabel: `${item.secondarySellHaircutPct || 3.5}%`,
      buyPct: buyPct2,
      totalDepthUsd: cumA2 + cumB2,
      fairPrice: tel2.fairPricePer1000,
      basisBps: tel2.basisBps,
      rfqDiscountBps: tel2.rfqDiscountBps
    };
  }
  let pr = computePoolPricing(item, stressRatio), tel = computeCashflowAiTelemetry(item, stressRatio), baseUnit = Math.max(6e3, Math.round(pr.U / 32 / 1e3) * 1e3), askTags = ["MM", "PL", "MM", "PL", "MM", "PL", "MM", "PL", "PL", "PL"], bidTags = ["TW", "TW", "MM", "TW", "TW", "MM", "TW", "MM", "TW", "MM"], asks = [9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map((lvl, idx) => {
    let px2 = Math.round((pr.buyPer1000 + lvl * 2) * 10) / 10, sz = Math.round(baseUnit * (0.48 + (lvl + 1) * 0.16) / 1e3) * 1e3;
    return { price: px2, sizeUsd: sz, label: `$${px2}`, agentTag: askTags[idx % askTags.length], isArb: px2 < tel.fairPer1000 && pr.riskState === "NORMAL" };
  }), bids = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((lvl, idx) => {
    let px2 = Math.round(Math.max(500, pr.sellPer1000 - lvl * 2) * 10) / 10, sz = Math.round(baseUnit * (0.58 + (lvl + 1) * 0.17) / 1e3) * 1e3;
    return { price: px2, sizeUsd: sz, label: `$${px2}`, agentTag: bidTags[idx % bidTags.length], isArb: !1 };
  }), cumA = 0;
  for (let i = asks.length - 1; i >= 0; i -= 1)
    cumA += asks[i].sizeUsd, asks[i].cumUsd = cumA;
  let cumB = 0;
  for (let i = 0; i < bids.length; i += 1)
    cumB += bids[i].sizeUsd, bids[i].cumUsd = cumB;
  let maxCum = Math.max(cumA, cumB, 1), buyPct = Math.round(cumB / (cumA + cumB) * 100), spreadPct = pr.buyPer1000 > 0 ? ((pr.buyPer1000 - pr.sellPer1000) / pr.buyPer1000 * 100).toFixed(2) : "0.00";
  return {
    asks,
    bids,
    maxCum,
    midLabel: quoteOf(item) === "none" ? "\u2014" : `$${pr.buyPer1000.toFixed(2)}`,
    spreadLabel: `${spreadPct}%`,
    buyPct,
    totalDepthUsd: cumA + cumB,
    fairPrice: tel.fairPer1000,
    basisBps: tel.basisBps,
    rfqDiscountBps: tel.rfqDiscountBps
  };
}
function generateOhlcvSeries(item, tf = "1H", stressRatio = 1) {
  let isGpu = !!item.gpu, pr = isGpu ? null : computePoolPricing(item, stressRatio), lastClose = isGpu ? 1e3 : pr.buyPer1000, seed = Array.from(String(item.id || "loka") + tf).reduce((h, c) => h * 31 + c.charCodeAt(0) >>> 0, 1337), volScale = { "15m": 0.45, "1H": 0.85, "4H": 1.35, "1D": 2.1, "1W": 3.2 }[tf] || 1, baseVol = isGpu ? Math.round(item.facilityUsd * 4e-3 / 1e3) * 1e3 : Math.max(4e3, Math.round(item.mrr * 0.08 / 1e3) * 1e3), count = 32, rawCloses = [], cursor = lastClose, s = seed, rand = () => (s = Math.imul(s, 1664525) + 1013904223 >>> 0, s / 4294967296);
  for (let i = 0; i < count; i += 1) {
    rawCloses.unshift(cursor);
    let drift = (rand() - 0.52) * 8 * volScale;
    cursor = clamp(Math.round((cursor - drift) * 10) / 10, isGpu ? 930 : 540, isGpu ? 1045 : 992);
  }
  let candles = rawCloses.map((close, idx) => {
    let open = idx === 0 ? Math.round((close - 2.4) * 10) / 10 : rawCloses[idx - 1], spread = Math.max(1.5, Math.round((1.8 + rand() * 5.2 * volScale) * 10) / 10), high = Math.round((Math.max(open, close) + spread * 0.65) * 10) / 10, low = Math.round((Math.min(open, close) - spread * 0.55) * 10) / 10, volUsd = Math.round(baseVol * (0.45 + rand() * 1.45));
    return { idx, open, high, low, close, volUsd, up: close >= open };
  }), ma7 = candles.map((_, i) => {
    let start = Math.max(0, i - 6), slice = candles.slice(start, i + 1);
    return Number((slice.reduce((acc, c) => acc + c.close, 0) / slice.length).toFixed(1));
  }), ma25 = candles.map((_, i) => {
    let start = Math.max(0, i - 24), slice = candles.slice(start, i + 1);
    return Number((slice.reduce((acc, c) => acc + c.close, 0) / slice.length).toFixed(1));
  });
  return { candles, ma7, ma25 };
}
function computeTraderTicker(item, st) {
  let isGpu = !!item.gpu, pr = isGpu ? null : computePoolPricing(item, st.stressRatio), aiTel = isGpu ? computeGpuAiTelemetry(item, st.residualPct) : computeCashflowAiTelemetry(item, st.stressRatio), series = generateOhlcvSeries(item, st.tf || "1H", st.stressRatio), last = series.candles[series.candles.length - 1], ref24 = series.candles[Math.max(0, series.candles.length - 12)], high24h = Math.max(...series.candles.slice(-16).map((c) => c.high)), low24h = Math.min(...series.candles.slice(-16).map((c) => c.low)), changePct = ref24.close > 0 ? Number(((last.close - ref24.close) / ref24.close * 100).toFixed(2)) : 0, vol24hUsd = isGpu ? Math.round(item.facilityUsd * 0.064) : item.vol24h || Math.round(item.mrr * 1.45), trades24h = isGpu ? 86 + (item.activeAgents || 18) * 3 : 64 + (item.activeAgents || 18) * 4, pair = formatTradingPair(item), fairPrice = isGpu ? aiTel.fairPricePer1000 : aiTel.fairPer1000, markPrice = Number(fairPrice.toFixed(2)), openInterestUsd = isGpu ? Math.round(item.facilityUsd * (item.filledPct / 100)) : pr.U, impliedApy = isGpu ? `${pct(item.aprLow, 1)}\u2013${pct(item.aprHigh, 1)}` : `+${item.apyPct || 12.5}% APY`, buyShare = clamp((aiTel.agentBuyPct || 58) / 100, 0.35, 0.85), largeBuy = Math.round(vol24hUsd * 0.44 * buyShare), largeSell = Math.round(vol24hUsd * 0.44 * (1 - buyShare)), medBuy = Math.round(vol24hUsd * 0.34 * (buyShare + 0.02)), medSell = Math.round(vol24hUsd * 0.34 * (1 - buyShare - 0.02)), smallBuy = Math.round(vol24hUsd * 0.22 * 0.54), smallSell = Math.round(vol24hUsd * 0.22 * 0.46), slippageRows = [5e3, 1e4, 25e3, 5e4].map((sz) => {
    let ratio = sz / Math.max(5e4, openInterestUsd), slipPct = Number(clamp(ratio * 2.4 + 0.14, 0.14, 3.8).toFixed(2)), a2aSlipPct = Number(clamp(slipPct * 0.42, 0.04, 1.4).toFixed(2)), savedUsd = Math.max(4, Math.round(sz * (slipPct - a2aSlipPct) / 100));
    return {
      sizeUsd: sz,
      slipPct,
      a2aSlipPct,
      savedUsd,
      estExecPx: Number((last.close * (1 + a2aSlipPct / 100)).toFixed(2))
    };
  }), basePx = last.close, poolSym = formatTradingPair(item).split(" ")[0], a2aTape = [
    { ts: "17:58:42", initiator: "Tokyo-Yield", counter: poolSym, stage: "FILL", initPx: basePx + 4, fillPx: basePx - 2, savedBps: aiTel.rfqDiscountBps + 6, notionalUsd: isGpu ? 25e3 : 1e4 },
    { ts: "17:58:29", initiator: "Seoul-Arb", counter: "MM-04", stage: "RFQ", initPx: basePx + 3, fillPx: basePx - 1, savedBps: aiTel.rfqDiscountBps, notionalUsd: isGpu ? 15e3 : 5e3 },
    { ts: "17:58:11", initiator: "Rubin-Lease", counter: poolSym, stage: "FILL", initPx: basePx + 6, fillPx: basePx, savedBps: aiTel.rfqDiscountBps + 11, notionalUsd: isGpu ? 5e4 : 15e3 },
    { ts: "17:57:54", initiator: "Yield-Twin", counter: "RFQ-Desk", stage: "RFQ", initPx: basePx + 2, fillPx: basePx - 3, savedBps: aiTel.rfqDiscountBps + 9, notionalUsd: isGpu ? 1e4 : 8e3 },
    { ts: "17:57:32", initiator: "Quant-Bot-02", counter: poolSym, stage: "FILL", initPx: basePx + 3, fillPx: basePx, savedBps: aiTel.rfqDiscountBps + 4, notionalUsd: isGpu ? 2e4 : 6e3 },
    { ts: "17:57:10", initiator: "Market-Maker", counter: "OrderBook", stage: "QUOTE", initPx: basePx + 1, fillPx: basePx, savedBps: aiTel.rfqDiscountBps, notionalUsd: isGpu ? 12e3 : 5e3 }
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
        { tierZh: "\u5927\u5355 (\u2265$25K)", tierEn: "Large (\u2265$25K)", buy: largeBuy, sell: largeSell, net: largeBuy - largeSell },
        { tierZh: "\u4E2D\u5355 ($5K\u2013$25K)", tierEn: "Medium ($5K\u2013$25K)", buy: medBuy, sell: medSell, net: medBuy - medSell },
        { tierZh: "\u5C0F\u5355 (<$5K)", tierEn: "Small (<$5K)", buy: smallBuy, sell: smallSell, net: smallBuy - smallSell }
      ],
      totalNet: largeBuy + medBuy + smallBuy - (largeSell + medSell + smallSell)
    },
    slippageRows
  };
}
function renderCandlestickSvg(series, isZh, opts = {}) {
  let { candles, ma7, ma25 } = series, W = 720, H = 318, padL = 14, padR = 70, padT = 18, priceH = 208, volTop = 238, volH = 56, plotW = W - padL - padR, fairPx = Number(opts.fairPrice) || candles[candles.length - 1].close, showFair = opts.showFair !== !1, showPins = opts.showPins !== !1, showGuard = opts.showGuard !== !1, isGpu = !!opts.isGpu, triggerPx = Number(opts.openOrderTriggerPx) || 0, allLows = candles.map((c) => c.low), allHighs = candles.map((c) => c.high);
  showFair && (allHighs.push(fairPx + 4), allLows.push(fairPx - 4)), triggerPx > 0 && (allHighs.push(triggerPx + 2), allLows.push(triggerPx - 2));
  let minPx = Math.min(...allLows) - 4, maxPx = Math.max(...allHighs) + 4, pxSpan = Math.max(1, maxPx - minPx), maxVol = Math.max(...candles.map((c) => c.volUsd), 1), stepX = plotW / candles.length, barW = Math.max(5, Math.floor(stepX * 0.6)), toX = (i) => padL + i * stepX + stepX / 2, toY = (px2) => padT + (1 - (px2 - minPx) / pxSpan) * priceH, last = candles[candles.length - 1], lastY = toY(last.close), fairY = clamp(toY(fairPx), padT + 8, padT + priceH - 8), fairTopY = clamp(toY(fairPx + 4), padT, padT + priceH), fairBotY = clamp(toY(fairPx - 4), padT, padT + priceH), guardY = padT + priceH - 6, gridTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => maxPx - f * pxSpan), ma7Path = ma7.map((v, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(" "), ma25Path = ma25.map((v, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(" "), realUserFills = Array.isArray(opts.userFills) ? opts.userFills : [], pins = showPins ? realUserFills.slice(0, 3).map((f, i) => ({
    idx: Math.max(2, candles.length - 1 - i * 3),
    kind: f.side === "sell" ? "sell" : "buy",
    lbl: f.side === "sell" ? "SELL" : "BUY"
  })) : [];
  return `
    <div class="v20-ohlc-bar num">
      <span>O <b>$${last.open.toFixed(1)}</b></span>
      <span>H <b class="dir-buy">$${last.high.toFixed(1)}</b></span>
      <span>L <b class="dir-sell">$${last.low.toFixed(1)}</b></span>
      <span>C <b class="${last.up ? "dir-buy" : "dir-sell"}">$${last.close.toFixed(1)}</b></span>
      <span class="v20-ma7">MA(7) $${ma7[ma7.length - 1]}</span>
      <span class="v20-ma25">MA(25) $${ma25[ma25.length - 1]}</span>
      <span class="v21-ohlc-fair">${isZh ? "\u6A21\u578B\u4F30\u503C" : "MODEL"} <b class="dir-buy">$${fairPx.toFixed(0)} (${opts.basisBps >= 0 ? "+" : ""}${opts.basisBps || 0}bps)</b></span>
      <span>${isZh ? "\u91CF" : "Vol"} <b>${fmtCompact(last.volUsd)}</b></span>
    </div>
    <svg class="v20-kline-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      ${gridTicks.map((tk) => {
    let y = toY(tk).toFixed(1);
    return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="grid-line" />
            <text x="${W - padR + 6}" y="${Number(y) + 3}" class="axis-lbl">$${tk.toFixed(0)}</text>`;
  }).join("")}

      ${showFair ? `<rect x="${padL}" y="${fairTopY.toFixed(1)}" width="${plotW}" height="${Math.max(4, fairBotY - fairTopY).toFixed(1)}" class="v21-fair-band" />
             <line x1="${padL}" y1="${fairY.toFixed(1)}" x2="${W - padR}" y2="${fairY.toFixed(1)}" class="v21-fair-line" />
             <rect x="${W - padR + 2}" y="${(fairY - 8).toFixed(1)}" width="66" height="16" rx="2" class="v21-fair-tag" />
             <text x="${W - padR + 35}" y="${(fairY + 3).toFixed(1)}" text-anchor="middle" class="v21-fair-txt">MODEL $${fairPx.toFixed(0)}</text>
             ${(opts.basisBps || 0) >= 60 ? `<text x="${padL + 6}" y="${Math.max(padT + 11, fairY - 5).toFixed(1)}" class="v21-zone-lbl">MODEL VALUATION BAND (${isGpu ? "GPU YIELD" : "P=q^t"}) \xB7 +${opts.basisBps}bps</text>` : ""}` : ""}

      ${showGuard ? `<line x1="${padL}" y1="${guardY.toFixed(1)}" x2="${W - padR}" y2="${guardY.toFixed(1)}" class="v21-guard-line" />
             <text x="${padL + 6}" y="${(guardY - 4).toFixed(1)}" class="v21-guard-txt">${isGpu ? "LOSS PAYEE COLLATERAL FLOOR \xB7 FIRST LIEN" : `CIRCUIT BREAKER (-40% MRR HALT) \xB7 MARGIN +${opts.haltDistPct ?? 40}%`}</text>` : ""}

      ${triggerPx > 0 ? `<line x1="${padL}" y1="${clamp(toY(triggerPx), padT, padT + priceH).toFixed(1)}" x2="${W - padR}" y2="${clamp(toY(triggerPx), padT, padT + priceH).toFixed(1)}" class="v21-trigger-line" />
             <text x="${padL + 6}" y="${(clamp(toY(triggerPx), padT + 12, padT + priceH) - 4).toFixed(1)}" class="v21-trigger-txt">TWIN AUTO BUY TRIGGER @ $${triggerPx}</text>` : ""}

      <line x1="${padL}" y1="${volTop - 6}" x2="${W - padR}" y2="${volTop - 6}" class="vol-sep" />
      <path d="${ma25Path}" class="ma25-line" />
      <path d="${ma7Path}" class="ma7-line" />
      ${candles.map((c, i) => {
    let cx = toX(i), yH = toY(c.high), yL = toY(c.low), yO = toY(c.open), yC = toY(c.close), bodyTop = Math.min(yO, yC), bodyH = Math.max(2, Math.abs(yC - yO)), vh = Math.max(3, c.volUsd / maxVol * volH), cls = c.up ? "is-up" : "is-down";
    return `
            <line x1="${cx.toFixed(1)}" y1="${yH.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${yL.toFixed(1)}" class="candle-wick ${cls}" />
            <rect x="${(cx - barW / 2).toFixed(1)}" y="${bodyTop.toFixed(1)}" width="${barW}" height="${bodyH.toFixed(1)}" class="candle-body ${cls}" />
            <rect x="${(cx - barW / 2).toFixed(1)}" y="${(volTop + volH - vh).toFixed(1)}" width="${barW}" height="${vh.toFixed(1)}" class="vol-bar ${cls}" />`;
  }).join("")}

      ${pins.map((p) => {
    let c = candles[p.idx];
    if (!c) return "";
    let cx = toX(p.idx);
    if (p.kind === "buy") {
      let py2 = Math.min(padT + priceH - 4, toY(c.low) + 10);
      return `<polygon points="${cx.toFixed(1)},${(py2 - 6).toFixed(1)} ${(cx - 4.5).toFixed(1)},${(py2 + 2).toFixed(1)} ${(cx + 4.5).toFixed(1)},${(py2 + 2).toFixed(1)}" class="v21-pin-buy" />
              <text x="${cx.toFixed(1)}" y="${(py2 + 11).toFixed(1)}" text-anchor="middle" class="v21-pin-lbl is-buy">${p.lbl}</text>`;
    }
    if (p.kind === "sell") {
      let py2 = Math.max(padT + 10, toY(c.high) - 10);
      return `<polygon points="${cx.toFixed(1)},${(py2 + 6).toFixed(1)} ${(cx - 4.5).toFixed(1)},${(py2 - 2).toFixed(1)} ${(cx + 4.5).toFixed(1)},${(py2 - 2).toFixed(1)}" class="v21-pin-sell" />
              <text x="${cx.toFixed(1)}" y="${(py2 - 5).toFixed(1)}" text-anchor="middle" class="v21-pin-lbl is-sell">${p.lbl}</text>`;
    }
    let py = Math.max(padT + 12, toY(c.high) - 9);
    return `<polygon points="${cx.toFixed(1)},${(py - 4.5).toFixed(1)} ${(cx + 4.5).toFixed(1)},${py.toFixed(1)} ${cx.toFixed(1)},${(py + 4.5).toFixed(1)} ${(cx - 4.5).toFixed(1)},${py.toFixed(1)}" class="v21-pin-rfq" />
            <text x="${cx.toFixed(1)}" y="${(py - 7).toFixed(1)}" text-anchor="middle" class="v21-pin-lbl">\u25C7${p.lbl}</text>`;
  }).join("")}

      <line x1="${padL}" y1="${lastY.toFixed(1)}" x2="${W - padR}" y2="${lastY.toFixed(1)}" class="last-px-line" />
      <rect x="${W - padR + 2}" y="${(lastY - 9).toFixed(1)}" width="66" height="18" rx="2" class="last-px-tag" />
      <text x="${W - padR + 35}" y="${(lastY + 3.5).toFixed(1)}" text-anchor="middle" class="last-px-txt">$${last.close.toFixed(0)}</text>
    </svg>`;
}
function renderDepthChartSvg(item, stressRatio) {
  let ob = buildAssetOrderBook(item, stressRatio), W = 720, H = 290, padL = 44, padR = 20, padT = 20, padB = 34, plotW = W - padL - padR, plotH = H - padT - padB, midX = padL + plotW / 2, bidsAsc = ob.bids.slice().reverse(), asksAsc = ob.asks.slice().reverse(), maxCum = Math.max(ob.maxCum, 1), toY = (v) => padT + (1 - v / maxCum) * plotH, bidPts = bidsAsc.map((b, i) => `${(padL + i / Math.max(1, bidsAsc.length - 1) * (plotW / 2 - 10)).toFixed(1)},${toY(b.cumUsd).toFixed(1)}`), bidArea = `M${padL},${padT + plotH} L${bidPts.join(" L")} L${(midX - 10).toFixed(1)},${padT + plotH} Z`, bidLine = `M${bidPts.join(" L")}`, askPts = asksAsc.map((a, i) => `${(midX + 10 + i / Math.max(1, asksAsc.length - 1) * (plotW / 2 - 10)).toFixed(1)},${toY(a.cumUsd).toFixed(1)}`), askArea = `M${(midX + 10).toFixed(1)},${padT + plotH} L${askPts.join(" L")} L${(W - padR).toFixed(1)},${padT + plotH} Z`, askLine = `M${askPts.join(" L")}`;
  return `
    <svg class="v20-kline-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      ${[0, 0.5, 1].map((f) => {
    let y = (padT + (1 - f) * plotH).toFixed(1);
    return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="grid-line" />
            <text x="${padL - 6}" y="${Number(y) + 3}" text-anchor="end" class="axis-lbl">${fmtCompact(maxCum * f)}</text>`;
  }).join("")}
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
  let isZh = st.lang === "zh", t = (zh, en) => isZh ? zh : en, isGpu = !!item.gpu, pr = isGpu ? null : computePoolPricing(item, st.stressRatio), paused = !isGpu && pr?.riskState === "AI_RISK_PAUSE", isUp = tk.changePct >= 0, tel = tk.aiTel;
  return `
    <div class="v20-ticker-wrap">
      <div class="v20-ticker-top">
        <a class="v16-back" style="margin:0;" href="#${isGpu ? "gpu" : "cash"}" data-nav="${isGpu ? "gpu" : "cash"}">${ICON_BACK}<span>${isGpu ? t("\u8FD4\u56DE\u7B97\u529B\u501F\u8D37\u699C", "Compute Board") : t("\u8FD4\u56DE\u73B0\u91D1\u6D41\u699C", "Cashflow Board")}</span><kbd>ESC</kbd></a>
        <div class="v20-pair-meta">
          <span class="v16-micro-tag">${isGpu ? t(`${tel.activeNodes}/${tel.totalNodes} \u8282\u70B9\u5728\u7EBF \xB7 ${item.powerKw}kW \xB7 Loss Payee ${fmtCompact(item.insurance.propertyLimitUsd)}`, `${tel.activeNodes}/${tel.totalNodes} Nodes \xB7 ${item.powerKw}kW \xB7 Loss Payee`) : `${esc(item.basis || "Verified")} \xB7 ${esc(item.date || "\u2014")} \xB7 ${t("20% \u9996\u635F\u7F13\u51B2", "20% First-Loss")}`}</span>
          <span class="v16-micro-tag">${t("\u6A21\u62DF\u64AE\u5408\u73AF\u5883", "SIMULATION")}</span>
          ${quoteOf(item) === "engine" ? "" : `<span class="v16-micro-tag">${quoteOf(item) === "none" ? t("\u5F15\u64CE\u6682\u65E0\u62A5\u4EF7\uFF0C\u56FE\u8868\u548C\u76D8\u53E3\u662F\u6F14\u793A\u6570\u636E", "No engine quote; chart and book are illustrative") : t("\u4F30\u7B97\u4EF7\uFF0C\u4E0D\u53EF\u4EA4\u6613", "Estimate, not tradable")}</span>`}
          ${item.engine?.pool_halted ? `<span class="v16-state-chip is-halt">${t("\u5E95\u6C60\u5DF2\u505C\uFF0C\u7528\u6237\u4E4B\u95F4\u4ECD\u53EF\u4EA4\u6613", "Pool halted; users can still trade with each other")}</span>` : ""}
          <span class="v16-state-chip ${paused ? "is-halt" : "is-live"}">${paused ? t("\u25A0 \u7194\u65AD\u505C\u76D8", "\u25A0 HALTED") : t("\u25CF \u6B63\u5E38\u4EA4\u6613", "\u25CF ACTIVE")}</span>
        </div>
      </div>

      <div class="v20-ticker-bar">
        <div class="v20-ticker-pair">
          ${renderMark(item, !0)}
          <div>
            <div class="v20-pair-name">
              <h1>${esc(tk.pair)}</h1>
              <small>${esc(isGpu ? isZh ? item.nameZh : item.nameEn : item.name)}</small>
            </div>
          </div>
          <div class="v20-last-price">
            <b class="num ${isUp ? "dir-buy" : "dir-sell"}">${quoteOf(item) === "none" ? t("\u6682\u65E0\u62A5\u4EF7", "No quote") : `$${tk.lastPrice.toFixed(2)}`}</b>
            <small class="num ${isUp ? "dir-buy" : "dir-sell"}">${isUp ? "+" : ""}${tk.changePct}% (24H)</small>
          </div>
        </div>

        <div class="v20-ticker-stats">
          <div><small>${t("\u6807\u8BB0 / \u6A21\u578B\u4F30\u503C", "MARK / MODEL")}</small><b class="num dir-buy">$${tk.markPrice.toFixed(2)} <em>(${tk.basisBps >= 0 ? "+" : ""}${tk.basisBps}bps)</em></b></div>
          <div><small>${t("24H \u6700\u9AD8", "24H HIGH")}</small><b class="num">$${tk.high24h.toFixed(1)}</b></div>
          <div><small>${t("24H \u6700\u4F4E", "24H LOW")}</small><b class="num">$${tk.low24h.toFixed(1)}</b></div>
          <div><small>${t("24H \u6210\u4EA4\u989D (USD)", "24H VOLUME")}</small><b class="num">${fmtCompact(tk.vol24hUsd)}</b></div>
          <div><small>${t("\u9690\u542B\u5E74\u5316 (APY)", "IMPLIED APY")}</small><b class="num dir-buy">${esc(tk.impliedApy)}</b></div>
          <div><small>${t("\u672A\u5E73\u4ED3 / \u6C60\u6DF1\u5EA6", "OPEN INTEREST")}</small><b class="num">${fmtCompact(tk.openInterestUsd)}</b></div>
          <div>
            <small>${isGpu ? t("\u6536\u5165\u7ED3\u6784 / \u62B5\u62BC\u7387", "REVENUE / LTV") : t("\u9996\u635F\u7F13\u51B2 / \u7194\u65AD\u7EBF", "BUFFER / HALT")}</small>
            <b class="num ${!isGpu && tel.haltDistancePct <= 10 ? "dir-sell" : "dir-buy"}">${isGpu ? `Rent ${tel.rentalHedgePct}% \xB7 ${tel.collateralRatioPct}% LTV` : `20% \u9996\u635F \xB7 \u8DDD-40% +${tel.haltDistancePct}%`}</b>
          </div>
        </div>
      </div>
    </div>`;
}
function renderBinanceBottomWorkbench(st, item, tk) {
  let isZh = st.lang === "zh", t = (zh, en) => isZh ? zh : en, isGpu = !!item.gpu, bTab = st.bottomTab || "flow", posList = st.positions || [], ordList = st.openOrders || [], fillList = st.fills || [], bodyHtml = "";
  return bTab === "a2a" ? bodyHtml = `
      <div class="v20-wb-table">
        <div class="v20-wb-tr is-head">
          <span>${t("\u65F6\u95F4", "TIME")}</span>
          <span>${t("\u4E70\u65B9 AGENT", "BUYER AGENT")}</span>
          <span>${t("\u6D41\u52A8\u6027\u6C60", "LIQUIDITY POOL")}</span>
          <span>${t("\u6267\u884C\u72B6\u6001", "STATUS")}</span>
          <span>${t("\u521D\u59CB\u62A5\u4EF7 \u2192 \u6210\u4EA4\u4EF7", "QUOTE \u2192 FILL")}</span>
          <span>${t("\u4EF7\u683C\u6539\u5584", "IMPROVEMENT")}</span>
          <span>${t("\u64CD\u4F5C", "ACTION")}</span>
        </div>
        ${(tk.a2aTape || []).map(
    (row) => `
          <div class="v20-wb-tr">
            <span class="num">${esc(row.ts)}</span>
            <b>${esc(row.initiator)}</b>
            <span class="num">${esc(row.counter)}</span>
            <span class="v18-log-stage is-${row.stage.toLowerCase()}">${esc(row.stage)}</span>
            <span class="num">$${row.initPx.toFixed(0)} \u2192 <b class="dir-buy">$${row.fillPx.toFixed(0)}</b> (${fmtCompact(row.notionalUsd)})</span>
            <b class="num dir-buy">-${row.savedBps} bps</b>
            <button type="button" class="dock-row-btn" data-a="copy-a2a-params" data-v="${Math.round(row.fillPx)}">${t("\u5E26\u5165\u62A5\u4EF7", "Apply")}</button>
          </div>`
  ).join("")}
      </div>` : bTab === "positions" ? bodyHtml = posList.length ? `<div class="v20-wb-table">
          <div class="v20-wb-tr is-head">
            <span>${t("\u6807\u7684 / \u6A21\u5F0F", "CONTRACT")}</span>
            <span>${t("\u65B9\u5411", "SIDE")}</span>
            <span>${t("\u6301\u4ED3\u9762\u503C", "SIZE")}</span>
            <span>${t("\u6807\u8BB0\u4F30\u503C", "MARK VALUE")}</span>
            <span>${t("\u672A\u5B9E\u73B0\u76C8\u4E8F (PnL)", "UNREALIZED PNL")}</span>
            <span>${t("\u98CE\u63A7\u72B6\u6001", "RISK SHIELD")}</span>
            <span>${t("\u64CD\u4F5C", "ACTION")}</span>
          </div>
          ${posList.map((p) => `
                <div class="v20-wb-tr">
                  <b>${esc(p.name)} <small>${esc(p.tag)}</small></b>
                  <span class="v16-side-tag is-buy">Buy LONG</span>
                  <span class="num">${money(p.units)}</span>
                  <span class="num">${p.markUsd == null ? "\u2014" : money(p.markUsd)}</span>
                  <span class="num">\u2014</span>
                  <span class="dir-buy">${p.key.startsWith("gpu:") ? "Loss Payee \u7B2C\u4E00\u987A\u4F4D" : "20% \u9996\u635F / -40% \u7194\u65AD"}</span>
                  <button type="button" class="dock-row-btn is-sell" data-a="quick-sell" data-v="${esc(p.key)}">${t("\u5E73\u4ED3 Sell", "Close Sell")}</button>
                </div>`).join("")}
        </div>` : `<div class="v20-wb-empty">${t("\u5F53\u524D\u65E0\u6301\u4ED3 \u2014 \u53EF\u901A\u8FC7\u53F3\u4FA7\u4EA4\u6613\u9762\u677F\u4E0B\u5355\u5EFA\u4ED3", "No open positions")}</div>` : bTab === "orders" ? bodyHtml = ordList.length ? `<div class="v20-wb-table">
          <div class="v20-wb-tr is-head">
            <span>${t("\u65F6\u95F4", "TIME")}</span>
            <span>${t("\u6807\u7684", "PAIR")}</span>
            <span>${t("\u89E6\u53D1\u6761\u4EF6", "TRIGGER")}</span>
            <span>${t("\u59D4\u6258\u91D1\u989D", "AMOUNT")}</span>
            <span>${t("\u72B6\u6001", "STATUS")}</span>
            <span>${t("\u8DEF\u7531", "ROUTE")}</span>
            <span>${t("\u64CD\u4F5C", "ACTION")}</span>
          </div>
          ${ordList.map(
    (o) => `
            <div class="v20-wb-tr">
              <span class="num">${esc(o.ts)}</span>
              <b>${esc(o.assetName)}</b>
              <span class="num">${esc(o.ruleLabel || `Buy \u2264 $${o.triggerPer1000}`)}</span>
              <span class="num">${money(o.faceValue)}</span>
              <span class="dir-buy">${t("\u7B49\u5F85\u6BCF\u65E5\u64AE\u5408", "WAITING FOR AUCTION")}</span>
              <span class="num">${t("\u6BCF\u65E5\u64AE\u5408", "Daily auction")}</span>
              <button type="button" class="dock-row-btn" data-a="cancel-order" data-v="${esc(o.id)}">${t("\u64A4\u5355", "Cancel")}</button>
            </div>`
  ).join("")}
        </div>` : `<div class="v20-wb-empty">${t("\u5F53\u524D\u65E0\u6302\u5355\u59D4\u6258 \u2014 \u70B9\u51FB\u76D8\u53E3\u4EF7\u683C\u6863\u4F4D\u5373\u53EF\u53D1\u8D77\u9650\u4EF7\u59D4\u6258", "No open orders")}</div>` : bTab === "fills" ? bodyHtml = fillList.length ? `<div class="v20-wb-table">
          <div class="v20-wb-tr is-head">
            <span>${t("\u6210\u4EA4\u65F6\u95F4", "TIME")}</span>
            <span>${t("\u6807\u7684", "ASSET")}</span>
            <span>${t("\u65B9\u5411", "SIDE")}</span>
            <span>${t("\u6210\u4EA4\u4EF7", "PRICE")}</span>
            <span>${t("\u6210\u4EA4\u989D", "NOTIONAL")}</span>
            <span>${t("\u8DEF\u7531", "ROUTE")}</span>
            <span>${t("\u6267\u884C\u8D26\u6237", "EXECUTOR")}</span>
          </div>
          ${fillList.map(
    (f) => `
            <div class="v20-wb-tr">
              <span class="num">${esc(f.ts)}</span>
              <b>${esc(f.assetName)}</b>
              <span class="v16-side-tag ${f.side === "buy" ? "is-buy" : "is-sell"}">${f.side === "buy" ? "Buy" : "Sell"}</span>
              <span class="num">${esc(f.priceLabel)}</span>
              <b class="num">${money(f.notionalUsd, 2)}${f.heldUsd ? `<br><small>${heldText(f, t)}</small>` : ""}</b>
              <span class="v16-micro-tag">${t("\u6BCF\u65E5\u64AE\u5408", "AUCTION")}</span>
              <span>${esc(f.actor)}</span>
            </div>`
  ).join("")}
        </div>` : `<div class="v20-wb-empty">${t("\u6682\u65E0\u5386\u53F2\u6210\u4EA4\u8BB0\u5F55", "No trade history yet")}</div>` : bTab === "asset" ? bodyHtml = isGpu ? renderComputeDetailLeft(st, item, !0) : renderCashflowDetailLeft(st, item, !0) : bodyHtml = `
      <div class="v20-flow-grid">
        <div class="v20-flow-card">
          <div class="v20-flow-head">
            <b>${t("24H \u8D44\u91D1\u6D41\u5411\uFF08\u5927\u5355 / \u4E2D\u5355 / \u5C0F\u5355\uFF09", "24H Money Flow (Large / Medium / Small)")}</b>
            <span class="num ${tk.flow.totalNet >= 0 ? "dir-buy" : "dir-sell"}">${t("\u51C0\u6D41\u5165", "Net Inflow")} ${tk.flow.totalNet >= 0 ? "+" : ""}${fmtCompact(tk.flow.totalNet)}</span>
          </div>
          <div class="v20-flow-table">
            <div class="v20-flow-tr is-head">
              <span>${t("\u8BA2\u5355\u89C4\u6A21", "ORDER TIER")}</span>
              <span>${t("\u4E3B\u52A8\u4E70\u5165", "BUY INFLOW")}</span>
              <span>${t("\u4E3B\u52A8\u5356\u51FA", "SELL OUTFLOW")}</span>
              <span>${t("\u51C0\u6D41\u5165", "NET FLOW")}</span>
            </div>
            ${tk.flow.rows.map(
    (r) => `
              <div class="v20-flow-tr">
                <b>${esc(isZh ? r.tierZh : r.tierEn)}</b>
                <span class="num dir-buy">${fmtCompact(r.buy)}</span>
                <span class="num dir-sell">${fmtCompact(r.sell)}</span>
                <b class="num ${r.net >= 0 ? "dir-buy" : "dir-sell"}">${r.net >= 0 ? "+" : ""}${fmtCompact(r.net)}</b>
              </div>`
  ).join("")}
          </div>
        </div>

        <div class="v20-flow-card">
          <div class="v20-flow-head">
            <b>${t("\u8BA2\u5355\u51B2\u51FB\u6210\u672C\u4E0E\u6ED1\u70B9\u4F30\u7B97\uFF08Order Book vs RFQ\uFF09", "Market Impact & Slippage Estimate (Order Book vs RFQ)")}</b>
            <span class="num">${t("\u6C60\u6DF1\u5EA6", "Pool Depth")} ${fmtCompact(tk.openInterestUsd)}</span>
          </div>
          <div class="v20-flow-table">
            <div class="v20-flow-tr is-head">
              <span>${t("\u6A21\u62DF\u4E0B\u5355\u89C4\u6A21", "ORDER SIZE")}</span>
              <span>${t("Order Book \u6ED1\u70B9", "BOOK SLIP")}</span>
              <span>${t("RFQ \u8DEF\u7531\u6ED1\u70B9", "RFQ SLIP")}</span>
              <span>${t("\u9884\u8BA1\u8282\u7701", "EST. SAVED")}</span>
            </div>
            ${tk.slippageRows.map(
    (s) => `
              <div class="v20-flow-tr">
                <b class="num">${money(s.sizeUsd)}</b>
                <span class="num v21-muted-strike">${s.slipPct}%</span>
                <b class="num dir-buy">${s.a2aSlipPct}%</b>
                <b class="num dir-buy">${t("\u7701", "Save")} ${money(s.savedUsd)}</b>
              </div>`
  ).join("")}
          </div>
        </div>
      </div>`, `
    <section class="v20-workbench" aria-label="Trading Workbench">
      <div class="v20-wb-tabs" role="tablist">
        <button type="button" data-a="bottom-tab" data-v="flow" class="${bTab === "flow" ? "active" : ""}">${t("\u8D44\u91D1\u6D41\u4E0E\u6ED1\u70B9", "Money Flow & Slippage")}</button>
        <button type="button" data-a="bottom-tab" data-v="a2a" class="${bTab === "a2a" ? "active" : ""}">${t("RFQ \u8BE2\u4EF7\u8BB0\u5F55", "RFQ Quotes")} <em>${(tk.a2aTape || []).length}</em></button>
        <button type="button" data-a="bottom-tab" data-v="positions" class="${bTab === "positions" ? "active" : ""}">${t("\u5F53\u524D\u6301\u4ED3", "Positions")} <em>${posList.length}</em></button>
        <button type="button" data-a="bottom-tab" data-v="orders" class="${bTab === "orders" ? "active" : ""}">${t("\u5F53\u524D\u59D4\u6258", "Open Orders")} <em>${ordList.length}</em></button>
        <button type="button" data-a="bottom-tab" data-v="fills" class="${bTab === "fills" ? "active" : ""}">${t("\u5386\u53F2\u6210\u4EA4", "Trade History")} <em>${fillList.length}</em></button>
        <button type="button" data-a="bottom-tab" data-v="asset" class="${bTab === "asset" ? "active" : ""}">${t("\u8D44\u4EA7\u6863\u6848\u4E0E\u98CE\u63A7\u8BC1\u660E", "Asset Info & Risk Proof")}</button>
      </div>
      <div class="v20-wb-body">${bodyHtml}</div>
    </section>`;
}
function renderTradingTerminalPage(st, item) {
  let isZh = st.lang === "zh", t = (zh, en) => isZh ? zh : en, isGpu = !!item.gpu, tk = computeTraderTicker(item, st), tel = tk.aiTel, cMode = st.chartMode || "kline", activeOrder = (st.openOrders || []).find((o) => o.assetId === item.id && Number(o.triggerPer1000) > 0), assetUserFills = (st.fills || []).filter((f) => f.href === `#${isGpu ? "gpu" : "cash"}/${encodeURIComponent(item.id)}`), chartInner = "";
  cMode === "depth" ? chartInner = renderDepthChartSvg(item, st.stressRatio) : cMode === "model" ? chartInner = isGpu ? renderComputeDetailLeft(st, item, !0) : renderCashflowDetailLeft(st, item, !0) : chartInner = renderCandlestickSvg(tk.series, isZh, {
    fairPrice: tk.fairPrice,
    basisBps: tk.basisBps,
    showFair: st.chartOverlayFair !== !1,
    showPins: st.chartOverlayPins !== !1,
    showGuard: st.chartOverlayGuard !== !1,
    isGpu,
    haltDistPct: isGpu ? 100 : tel.haltDistancePct,
    openOrderTriggerPx: activeOrder ? activeOrder.triggerPer1000 : 0,
    userFills: assetUserFills
  });
  let factorBars = isGpu ? [
    { lbl: t("\u6A21\u578B\u6298\u4EF7\u7A7A\u95F4", "Model Basis"), val: `${tk.basisBps >= 0 ? "+" : ""}${tk.basisBps} bps`, w: clamp(45 + tk.basisBps * 0.25, 20, 96), tone: tk.basisBps >= 60 ? "buy" : "" },
    { lbl: t("\u957F\u7EA6\u79DF\u8D41\u5360\u6BD4 (Rental)", "Rental Revenue Share"), val: `${tel.rentalHedgePct}%`, w: clamp(tel.rentalHedgePct, 15, 100), tone: "buy" },
    { lbl: t("\u8282\u70B9\u5728\u7EBF\u7387 (Online)", "Node Uptime"), val: `${tel.activeNodes}/${tel.totalNodes} (${tel.onlineRatioPct}%)`, w: clamp(tel.onlineRatioPct, 20, 100), tone: "" },
    { lbl: t("\u4E70\u5356\u76D8\u6BD4\u4F8B (Buy/Sell)", "Bid / Ask Ratio"), val: `Buy ${tel.agentBuyPct}%`, w: tel.agentBuyPct, tone: "buy" }
  ] : [
    { lbl: t("\u6A21\u578B\u6298\u4EF7\u7A7A\u95F4 (P=q\u1D57)", "Model Basis (P=q^t)"), val: `${tk.basisBps >= 0 ? "+" : ""}${tk.basisBps} bps`, w: clamp(40 + tk.basisBps * 0.3, 18, 96), tone: tk.basisBps >= 60 ? "buy" : "" },
    { lbl: t("\u9996\u635F\u4FDD\u62A4\u7F13\u51B2", "First-Loss Buffer"), val: `20% (${t("\u4FDD\u672C\u7EBF", "Floor")} -${tel.zeroLossDropPct}%)`, w: clamp(tel.bufferRemainPct, 10, 100), tone: "buy" },
    { lbl: t("\u7194\u65AD\u5B89\u5168\u4F59\u91CF (\u8DDD -40%)", "Circuit Breaker Margin"), val: `+${tel.haltDistancePct}%`, w: clamp(tel.haltDistancePct * 2.2, 8, 100), tone: tel.haltDistancePct <= 10 ? "sell" : "" },
    { lbl: t("\u4E70\u5356\u76D8\u6BD4\u4F8B (Buy/Sell)", "Bid / Ask Ratio"), val: `Buy ${tel.agentBuyPct}%`, w: tel.agentBuyPct, tone: "buy" }
  ], miniFacts = isGpu ? [
    [t("\u9996\u671F\u878D\u8D44\u89C4\u6A21", "FACILITY"), fmtCompact(item.facilityUsd)],
    [t("\u786C\u4EF6\u62B5\u62BC\u4F30\u503C", "COLLATERAL"), `${fmtCompact(item.equipmentValueUsd)} (${tel.collateralRatioPct}%)`],
    [t("\u673A\u623F\u7535\u529B\u6258\u7BA1", "POWER"), `${item.powerKw} kW`],
    [t("\u8D22\u4EA7\u9669\u4FDD\u989D", "INSURANCE"), `Loss Payee ${fmtCompact(item.insurance.propertyLimitUsd)}`]
  ] : [
    [t("\u6838\u9A8C\u6708\u6536 (MRR)", "MONTHLY REV"), amt(item.mrr)],
    [t("\u56DE\u6B3E\u5468\u671F (t)", "PAYBACK"), `${computePoolPricing(item, st.stressRatio).t} mo`],
    [t("\u6D41\u52A8\u6027\u6C60\u6DF1\u5EA6", "POOL DEPTH"), fmtCompact(tk.openInterestUsd)],
    [t("\u62AB\u9732\u6708\u4EFD", "DISCLOSED"), item.date || "2026-12"]
  ], stressPct = Math.round((st.stressRatio || 1) * 100), poolSym = tk.pair.split(" ")[0];
  return `
    ${renderBinanceTickerBar(st, item, tk)}
    <div class="v21-detail-3col">
      <div class="v21-left-stack">
        <section class="v20-chart-stage" aria-label="Primary Trading Chart">
          <div class="v20-chart-toolbar">
            <div class="v20-tf-group">
              ${["15m", "1H", "4H", "1D", "1W"].map((tf) => `<button type="button" data-a="set-tf" data-v="${tf}" class="${(st.tf || "1H") === tf && cMode === "kline" ? "active" : ""}">${tf}</button>`).join("")}
              <span class="v21-tb-sep">|</span>
              <button type="button" data-a="toggle-overlay" data-v="fair" class="v21-ov-btn ${st.chartOverlayFair !== !1 ? "active" : ""}">${t("\u6A21\u578B\u4F30\u503C", "Model")}</button>
              <button type="button" data-a="toggle-overlay" data-v="pins" class="v21-ov-btn ${st.chartOverlayPins !== !1 ? "active" : ""}">${t("\u6210\u4EA4\u6807\u8BB0", "Fills")}</button>
              <button type="button" data-a="toggle-overlay" data-v="guard" class="v21-ov-btn ${st.chartOverlayGuard !== !1 ? "active" : ""}">${t("\u7194\u65AD\u7EBF", "Halt")}</button>
            </div>
            <div class="v20-mode-group">
              ${isGpu ? `<div class="v21-mini-sim">
                      <span>${t("\u6B8B\u503C", "Res")}:</span>
                      ${[25, 50, 75].map((rv) => `<button type="button" data-a="set-residual" data-v="${rv}" class="${st.residualPct === rv ? "active" : ""}">${rv}%</button>`).join("")}
                    </div>` : `<div class="v21-mini-sim">
                      <span>${t("\u538B\u6D4B", "Stress")}:</span>
                      ${[100, 80, 60].map((sv) => `<button type="button" data-a="set-stress" data-v="${sv}" class="${stressPct === sv ? "active" : ""}">${sv === 100 ? "100%" : sv === 80 ? "-20%" : "-40%"}</button>`).join("")}
                    </div>`}
              <button type="button" data-a="chart-mode" data-v="kline" class="${cMode === "kline" ? "active" : ""}">${t("K\u7EBF\u56FE", "Candles")}</button>
              <button type="button" data-a="chart-mode" data-v="depth" class="${cMode === "depth" ? "active" : ""}">${t("\u6DF1\u5EA6\u56FE", "Depth")}</button>
              <button type="button" data-a="chart-mode" data-v="model" class="${cMode === "model" ? "active" : ""}">${isGpu ? t("\u6536\u76CA/\u6B8B\u503C\u6A21\u578B", "Yield Model") : t("P=q\u1D57 / \u538B\u6D4B\u6A21\u578B", "P=q^t / Stress")}</button>
            </div>
          </div>
          <div class="v20-chart-canvas">${chartInner}</div>
        </section>

        <!-- Lower-Left: Real RFQ Quote Stream + Compact Quantitative Risk & Fundamental Deck (ZERO stretched gaps!) -->
        <section class="v21-agent-radar" aria-label="RFQ Order Flow and Quantitative Metrics">
          <div class="v21-radar-stream">
            <div class="v21-radar-head">
              <span>${renderEqualizer(!0)} ${t("\u5B9E\u65F6 RFQ \u8BE2\u4EF7\u4E0E\u6210\u4EA4\u6D41", "LIVE RFQ & ORDER FLOW")}</span>
              <span class="num">Pool(${esc(poolSym)})</span>
            </div>
            <div class="v22-rfq-list" id="v21DetailRadarStream">
              ${(tk.a2aTape || []).slice(0, 6).map(
    (r, idx) => `
                <div class="v22-rfq-row ${idx === 0 ? "is-fresh" : ""}">
                  <span class="num v22-rfq-ts">${esc(r.ts)}</span>
                  <span class="v18-log-stage is-${r.stage.toLowerCase()}">${esc(r.stage)}</span>
                  <span class="v22-rfq-pair">${esc(r.initiator)} \u2192 ${esc(r.counter)}</span>
                  <span class="num v22-rfq-px"><b class="dir-buy">$${r.fillPx.toFixed(0)}</b> \xB7 ${fmtCompact(r.notionalUsd)}${idx === 0 ? '<i class="v21-cursor"></i>' : ""}</span>
                </div>`
  ).join("")}
            </div>
          </div>

          <div class="v21-radar-metrics">
            <div class="v21-radar-head">
              <span>${t("\u5B9A\u91CF\u5B9A\u4EF7\u4E0E\u98CE\u63A7\u6307\u6807", "QUANTITATIVE & RISK METRICS")}</span>
              <span class="dir-buy num">${isGpu ? tel.optimalMode === "profit_share" ? t("70% \u5206\u6210\u5360\u4F18", "70% Share") : t("\u56FA\u5B9A\u6708\u79DF\u5360\u4F18", "Fixed Lease") : "P = q\u1D57"}</span>
            </div>
            <div class="v22-factor-stack">
              ${factorBars.map(
    (fb) => `
                <div class="v21-factor-row">
                  <div class="v21-factor-lbl">
                    <span>${esc(fb.lbl)}</span>
                    <b class="num ${fb.tone === "buy" ? "dir-buy" : fb.tone === "sell" ? "dir-sell" : ""}">${esc(fb.val)}</b>
                  </div>
                  <div class="v21-factor-track"><div class="v21-factor-fill ${fb.tone ? `is-${fb.tone}` : ""}" style="width:${fb.w}%"></div></div>
                </div>`
  ).join("")}
            </div>
            <div class="v22-fact-mini-grid">
              ${miniFacts.map(([k, v]) => `<div><small>${esc(k)}</small><b class="num">${esc(v)}</b></div>`).join("")}
            </div>
          </div>
        </section>
      </div>

      ${renderOrderBookColumn(st, item)}
      ${renderTwinExecutionDock(st, item, !0)}
    </div>
    ${renderBinanceBottomWorkbench(st, item, tk)}`;
}
function renderOrderBookColumn(st, item) {
  let isZh = st.lang === "zh", t = (zh, en) => isZh ? zh : en, ob = buildAssetOrderBook(item, st.stressRatio), isGpu = !!item.gpu, assetFills = [
    ...(st.fills || []).filter((f) => f.href === `#${isGpu ? "gpu" : "cash"}/${encodeURIComponent(item.id)}`),
    { ts: "17:58:42", side: "buy", priceLabel: ob.asks[ob.asks.length - 1].label, notionalUsd: isGpu ? 25e3 : 1e4, actor: "Tokyo-Yield \u2192 PL", route: "A2A" },
    { ts: "17:58:18", side: "buy", priceLabel: ob.asks[ob.asks.length - 1].label, notionalUsd: isGpu ? 15e3 : 5e3, actor: "Cashflow-Twin \u2192 PL", route: "A2A" },
    { ts: "17:57:54", side: "sell", priceLabel: ob.bids[0].label, notionalUsd: isGpu ? 1e4 : 4e3, actor: "Pool-MM-04", route: "BOOK" },
    { ts: "17:57:31", side: "buy", priceLabel: ob.asks[ob.asks.length - 2].label, notionalUsd: isGpu ? 5e4 : 15e3, actor: "Rubin-Bot \u2192 PL", route: "A2A" },
    { ts: "17:56:49", side: "buy", priceLabel: ob.asks[ob.asks.length - 1].label, notionalUsd: isGpu ? 1e4 : 8e3, actor: "Seoul-Arb \u2192 Dark", route: "RFQ" }
  ].slice(0, 8);
  return `
    <section class="v19-ob-panel" aria-label="A2A Agent Order Book and Recent Trades">
      <div class="v19-ob-tabs">
        <button type="button" data-a="ob-tab" data-v="book" class="${st.obTab !== "trades" ? "active" : ""}">${t("\u76D8\u53E3\u6DF1\u5EA6", "Order Book")}</button>
        <button type="button" data-a="ob-tab" data-v="trades" class="${st.obTab === "trades" ? "active" : ""}">${t("\u6700\u65B0\u6210\u4EA4", "Trades")}</button>
      </div>

      ${st.obTab === "trades" ? `<div class="v19-ob-head"><span>${t("\u65F6\u95F4", "TIME")}</span><span>${t("\u4EF7\u683C", "PRICE")}</span><span>${t("\u6210\u4EA4\u989D", "SIZE")}</span></div>
             <div class="v19-ob-trades">
               ${assetFills.map(
    (f) => `
                 <div class="v19-ob-tr">
                   <span class="num v19-ob-ts">${esc(f.ts)}</span>
                   <b class="num ${f.side === "buy" ? "dir-buy" : "dir-sell"}">${esc(f.priceLabel)}</b>
                   <span class="num">${fmtCompact(f.notionalUsd)}</span>
                   <small class="v19-ob-actor"><em class="v21-ob-agent-flag">${esc(f.route || "A2A")}</em> ${esc(f.actor)}</small>
                 </div>`
  ).join("")}
             </div>` : `<div class="v19-ob-head"><span>${t("\u4EF7\u683C / AGENT", "PRICE / AGENT")}</span><span>${t("\u6302\u5355\u989D", "SIZE")}</span><span>${t("\u7D2F\u8BA1", "TOTAL")}</span></div>
             <div class="v19-ob-side is-asks" id="v21ObAsks">
               ${ob.asks.map((lv) => {
    let wPct = Math.max(8, Math.round(lv.cumUsd / ob.maxCum * 100));
    return `
                     <button type="button" class="v19-ob-row is-ask ${lv.isArb ? "is-arb-row" : ""}" data-a="ob-pick" data-v="${lv.price}" data-side="buy" title="${t("\u70B9\u51FB\u5E26\u5165\u62A5\u4EF7\u5E76\u5207\u6362\u667A\u80FD\u8DEF\u7531", "Click to fill price & SOR route")}">
                       <i class="ob-bar is-ask" style="width:${wPct}%"></i>
                       <b class="num dir-sell">${esc(lv.label)}<em class="v21-ob-agent-flag">${lv.agentTag}</em>${lv.isArb ? `<em class="v21-arb-flag">${t("\u6298\u4EF7", "DISC")}</em>` : ""}</b>
                       <span class="num">${fmtCompact(lv.sizeUsd)}</span>
                       <span class="num v19-ob-cum">${fmtCompact(lv.cumUsd)}</span>
                     </button>`;
  }).join("")}
             </div>

             <div class="v19-ob-mid v21-ob-mid-stack">
               <div class="v21-ob-mid-top">
                 <b class="num">${esc(ob.midLabel)}</b>
                 <span class="num">${t("\u6A21\u578B", "Model")} <b class="dir-buy">$${ob.fairPrice}</b> \xB7 ${esc(ob.spreadLabel)}</span>
               </div>
               <button type="button" class="v21-rfq-strip" data-a="toggle-a2a-route">
                 <span>${t(`RFQ \u8BE2\u4EF7\u8DEF\u7531\u9884\u8BA1\u7701 -${ob.rfqDiscountBps} bps`, `RFQ Routing Est. -${ob.rfqDiscountBps} bps`)}</span>
                 <em>${st.useA2aRoute !== !1 ? "ON" : "OFF"}</em>
               </button>
             </div>

             <div class="v19-ob-side is-bids" id="v21ObBids">
               ${ob.bids.map((lv) => {
    let wPct = Math.max(8, Math.round(lv.cumUsd / ob.maxCum * 100));
    return `
                     <button type="button" class="v19-ob-row is-bid" data-a="ob-pick" data-v="${lv.price}" data-side="sell" title="${t("\u70B9\u51FB\u5E26\u5165\u62A5\u4EF7", "Click to fill price")}">
                       <i class="ob-bar is-bid" style="width:${wPct}%"></i>
                       <b class="num dir-buy">${esc(lv.label)}<em class="v21-ob-agent-flag">${lv.agentTag}</em></b>
                       <span class="num">${fmtCompact(lv.sizeUsd)}</span>
                       <span class="num v19-ob-cum">${fmtCompact(lv.cumUsd)}</span>
                     </button>`;
  }).join("")}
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
                 <div><span>${t("\u76D8\u53E3\u603B\u6DF1\u5EA6", "Book Depth")}</span><b class="num">${fmtCompact(ob.totalDepthUsd)}</b></div>
                 <div><span>${t("\u6302\u5355\u6765\u6E90", "Liquidity")}</span><b class="num">PL / MM / TW</b></div>
                 <div><span>${t("24H \u6210\u4EA4\u989D", "24H Vol")}</span><b class="num">${fmtCompact(isGpu ? Math.round(item.facilityUsd * 0.06) : item.vol24h || item.mrr * 1.45)}</b></div>
               </div>
             </div>`}
    </section>`;
}
function renderSparklineSvg(values, w = 96, h = 24) {
  let arr = Array.isArray(values) && values.length >= 2 ? values : [100, 102, 101, 104, 106, 108, 110], min = Math.min(...arr), max = Math.max(...arr), span = Math.max(1e-4, max - min), padY = 3, pts = arr.map((v, i) => {
    let x = i / (arr.length - 1) * (w - 6) + 2, y = h - padY - (v - min) / span * (h - padY * 2);
    return [x, y];
  }), d = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" "), [lx, ly] = pts[pts.length - 1], isUp = arr[arr.length - 1] >= arr[0];
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">
    <path class="spark-line" d="${d}" />
    <circle class="${isUp ? "dot-up" : "dot-down"}" cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="2.2" />
  </svg>`;
}
function renderMark(item, large = !1) {
  let code = item.gpu ? item.code.slice(0, 4) : (item.code || item.name || "LK").slice(0, 2).toUpperCase();
  return `<span class="mark ${large ? "is-lg" : ""}">${esc(code)}</span>`;
}
function renderTopbar(st) {
  let isZh = st.lang === "zh", t = (zh, en) => isZh ? zh : en, isDark = st.theme === "dark", twin = getEffectiveTwin(st), twinRequests = (st.account?.twin?.requests || []).filter((r) => r.status === "pending").length;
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
          <button type="button" class="v17-top-twin ${twin ? "is-live" : ""}" data-a="focus-twin" title="${t("\u5B9A\u4F4D\u5230\u4F60\u7684\u4EA4\u6613 Agent", "Focus Your Trading Agent")}">
            <i class="${twin ? "twin-live-dot" : "twin-idle-dot-dark"}"></i>
            <span>${twin ? esc(twin.name) : t("\u672A\u6CE8\u518C Agent", "Agent Locked")}</span>
            ${twin && st.agentRunning ? "<em>LIVE</em>" : twin && st.execMode === "managed" ? "<em>AUTO</em>" : ""}
          </button>
          <button type="button" class="v16-ghost-btn" data-a="twin-panel">${t("\u5206\u8EAB\u8FDE\u63A5", "My Twin")}${twinRequests ? ` (${twinRequests})` : ""}</button>
          <a href="#mcp" data-nav="mcp" class="v16-mcp-link ${st.tab === "mcp" ? "active" : ""}" title="${t("Loka MCP \u72EC\u7ACB\u4EA4\u6613\u63D2\u4EF6\u4E2D\u5FC3", "Loka MCP Plugin Hub")}">
            <span class="mcp-glyph">&gt;_</span>
            <span>MCP</span>
          </a>
          <div class="theme-toggle" role="group" aria-label="${t("\u9ED1\u767D\u4E3B\u9898\u5207\u6362", "Monochrome Theme Toggle")}">
            <button type="button" data-a="theme-light" aria-pressed="${!isDark}">${ICON_SUN}<span>${t("\u767D", "W")}</span></button>
            <button type="button" data-a="theme-dark" aria-pressed="${isDark}">${ICON_MOON}<span>${t("\u9ED1", "B")}</span></button>
          </div>
          <button type="button" class="v16-ghost-btn" data-a="lang">${isZh ? "EN" : "\u4E2D\u6587"}</button>
          <button type="button" class="solid v16-signin-btn" data-a="account">
            ${st.account?.user_id ? t("\u8D26\u6237", "Account") : t("\u767B\u5F55", "Sign In")}
          </button>
        </div>
      </div>
    </header>
    ${renderA2APulseStrip(st)}`;
}
function renderCashflowLeaderboardPage(st) {
  let isZh = st.lang === "zh", t = (zh, en) => isZh ? zh : en, allRows = buildCashflowRows(st.projects), mrrList = allRows.map((r) => r.value).sort((a, b) => b - a), totalMrr = mrrList.reduce((s, v) => s + v, 0), medianMrr = mrrList.length ? (mrrList[Math.floor(mrrList.length / 2)] + mrrList[Math.floor((mrrList.length - 1) / 2)]) / 2 : 0, avgReturn = allRows.length ? allRows.reduce((s, r) => s + r.netReturnPct, 0) / allRows.length : 0, avgApy = allRows.length ? allRows.reduce((s, r) => s + r.apyPct, 0) / allRows.length : 0, totalDepth = allRows.reduce((s, r) => s + (r.poolDepthUsd || 0), 0), totalVol24h = allRows.reduce((s, r) => s + r.vol24h, 0), totalAgents = allRows.reduce((s, r) => s + (r.activeAgents || 0), 0), qText = st.query.trim().toLowerCase(), filtered = allRows.filter((r) => st.riskFilter === "ARB" && !r.aiTel?.isArb || st.riskFilter === "SAFE" && (r.aiTel?.zeroLossDropPct || 0) < 28 || st.riskFilter === "HIGH_MRR" && r.value < 5e4 || st.riskFilter === "HIGH_YIELD" && r.netReturnPct < 10 ? !1 : qText ? `${r.name} ${r.sub} ${r.category || ""}`.toLowerCase().includes(qText) : !0).sort((a, b) => {
    let dir = st.desc ? -1 : 1, av = a[st.sort], bv = b[st.sort];
    return typeof av == "number" && typeof bv == "number" ? dir * (av - bv) : dir * String(av || "").localeCompare(String(bv || ""));
  }), topFiltered = filtered[0] || allRows[0], arbTotal = allRows.filter((r) => r.aiTel?.isArb).length, cols = [
    ["name", t("\u6807\u7684 / \u62AB\u9732\u6765\u6E90", "ASSET / SOURCE")],
    [null, t("30D \u8D8B\u52BF", "30D TREND")],
    ["value", t("\u6838\u9A8C\u6708\u6536 / MOM", "MONTHLY REV")],
    ["poolDepthUsd", t("\u9996\u635F\u7F13\u51B2 / \u7194\u65AD", "BUFFER / HALT")],
    ["buyPer1000", t("BUY / \u6A21\u578B\u4F30\u503C", "BUY / MODEL")],
    ["sellPer1000", "SELL / $1K"],
    ["netReturnPct", t("\u51C0\u6536\u76CA / APY", "NET / APY")],
    ["vol24h", t("\u4E70\u5356\u6BD4 / 24H", "RATIO / 24H")],
    [null, t("\u64CD\u4F5C", "ACTION")]
  ], twinRows = ARENA_AGENTS.filter((a) => a.copyTarget.assetClass !== "more").slice(0, 4), tapeRows = [
    ...(st.fills || []).slice(0, 4).map((f) => ({
      ts: f.ts,
      asset: f.assetName,
      side: f.side,
      price: f.priceLabel,
      notional: money(f.notionalUsd),
      href: f.href
    })),
    { ts: "16:18:42", asset: "Pingo", side: "buy", price: "$923", notional: "$10,000", href: "#cash/pingo.ai" },
    { ts: "16:17:19", asset: "Sembly AI", side: "buy", price: "$904", notional: "$5,000", href: "#cash/sembly.ai" },
    { ts: "16:15:04", asset: "MoltSets", side: "sell", price: "$818", notional: "$4,090", href: "#cash/moltsets.com" },
    { ts: "16:12:51", asset: "Gojiberry AI", side: "buy", price: "$914", notional: "$15,000", href: "#cash/gojiberry.ai" }
  ].slice(0, 5);
  return `
    ${renderHomeTwinCommandBar(st)}
    ${renderMarketCategoryTabs(st)}

    <section class="v16-kpi-strip is-5" aria-label="Market Summary">
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t("\u6838\u9A8C\u73B0\u91D1\u6D41\u6C60", "VERIFIED POOLS")}</span><em>01</em></div>
        <b class="num">${allRows.length}</b>
        <small>${t("P = q\u1D57 \u81EA\u52A8\u5B9A\u4EF7 \xB7 20% \u9996\u635F\u7F13\u51B2", "P = q^t \xB7 20% first-loss")}</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t("\u6838\u9A8C\u6708\u6536\u603B\u989D (MRR)", "AGGREGATE MRR")}</span><em>02</em></div>
        <b class="num">${fmtCompact(totalMrr)}</b>
        <small>${t(`\u4E2D\u4F4D\u6570 ${amt(medianMrr)}`, `Median ${amt(medianMrr)}`)}</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t("\u603B\u6D41\u52A8\u6027\u6C60\u6DF1\u5EA6", "TOTAL POOL DEPTH")}</span><em>03</em></div>
        <b class="num">${fmtCompact(totalDepth)}</b>
        <small>${t("\u652F\u6301 Order Book + AMM \u53CC\u8F68\u64AE\u5408", "Order Book + AMM liquidity")}</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t("\u5E73\u5747\u51C0\u6536\u76CA / APY", "AVG NET / APY")}</span><em>04</em></div>
        <b class="num">+${pct(avgReturn, 1)}</b>
        <small>${t(`\u7B49\u6548\u5E74\u5316\u7EA6 ${pct(avgApy, 1)} APY`, `Implied ${pct(avgApy, 1)} APY`)}</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t("24H \u6A21\u62DF\u6210\u4EA4\u989D", "24H SIM VOLUME")}</span><em>05</em></div>
        <b class="num">${fmtCompact(totalVol24h)}</b>
        <small>${t("\u652F\u6301 Order Book + RFQ \u667A\u80FD\u8DEF\u7531", "Order Book + RFQ smart routing")}</small>
      </div>
    </section>

    <div class="v16-toolbar">
      <div class="v16-filter-pills">
        <button type="button" data-a="risk-filter" data-v="all" class="${st.riskFilter === "all" ? "active" : ""}">${t(`\u5168\u90E8 (${allRows.length})`, `All (${allRows.length})`)}</button>
        <button type="button" data-a="risk-filter" data-v="ARB" class="${st.riskFilter === "ARB" ? "active" : ""}">${t(`\u6298\u4EF7\u6C60 P < \u4F30\u503C (${arbTotal})`, `Discounted (${arbTotal})`)}</button>
        <button type="button" data-a="risk-filter" data-v="SAFE" class="${st.riskFilter === "SAFE" ? "active" : ""}">${t("\u9AD8\u9996\u635F\u7F13\u51B2 \u226528%", "Buffer \u226528%")}</button>
        <button type="button" data-a="risk-filter" data-v="HIGH_MRR" class="${st.riskFilter === "HIGH_MRR" ? "active" : ""}">${t("\u9AD8\u6708\u6536 \u2265$50K", "MRR \u2265$50K")}</button>
        <button type="button" data-a="risk-filter" data-v="HIGH_YIELD" class="${st.riskFilter === "HIGH_YIELD" ? "active" : ""}">${t("\u9AD8\u51C0\u6536\u76CA \u226510%", "Net \u226510%")}</button>
      </div>
      <label class="v16-search">
        ${ICON_SEARCH}
        <input id="v16Search" type="text" value="${esc(st.query)}" placeholder="${t("\u641C\u7D22\u9879\u76EE\u540D\u79F0\u6216\u57DF\u540D (/)", "Search asset or domain (/)")}" autocomplete="off" />
      </label>
    </div>

    ${topFiltered ? `<div class="v21-synth-bar">
            <div class="v21-synth-left">
              ${renderEqualizer(!0)}
              <span>${t(
    `\u7B5B\u9009\u6458\u8981\uFF1A\u5171 <b>${filtered.length}</b> \u4E2A\u6838\u9A8C\u6C60 \xB7 \u9996\u9009 <b>${esc(topFiltered.name)}</b>\uFF08\u6A21\u578B\u4F30\u503C $${topFiltered.aiTel.fairPer1000} \xB7 \u6298\u4EF7 <b class="dir-buy">+${topFiltered.aiTel.basisBps}bps</b> \xB7 \u9996\u635F\u7F13\u51B2 20%\uFF09`,
    `Summary: <b>${filtered.length}</b> verified pools \xB7 Top <b>${esc(topFiltered.name)}</b> (Model $${topFiltered.aiTel.fairPer1000} \xB7 <b class="dir-buy">+${topFiltered.aiTel.basisBps}bps</b>)`
  )}</span>
            </div>
            <a class="v21-synth-cta" href="#cash/${encodeURIComponent(topFiltered.id)}">${t("\u8FDB\u5165\u7EC8\u7AEF\u4EA4\u6613 \u2192", "Open Terminal \u2192")}</a>
          </div>` : ""}

    <div class="v16-table-wrap">
      <div class="v16-row v16-cash-grid v16-thead">
        <span class="col-rank">#</span>
        ${cols.map(
    ([id, label]) => id ? `<button type="button" data-sort="${id}" class="${st.sort === id ? "is-sorted" : ""}">${label}${st.sort === id ? st.desc ? " \u2193" : " \u2191" : ""}</button>` : `<span>${label}</span>`
  ).join("")}
      </div>
      <div id="v16CashBody">
        ${filtered.length ? filtered.map((r, idx) => {
    let tel = r.aiTel, isExp = st.expandedRowId === r.id, blocksOn = r.activeAgents >= 26 ? 3 : r.activeAgents >= 16 ? 2 : 1;
    return `
          <div class="v21-tr-group" data-row-id="${esc(r.id)}">
            <a class="v16-row v16-cash-grid v16-tr" href="#cash/${encodeURIComponent(r.id)}">
              <span class="col-rank num">${String(idx + 1).padStart(2, "0")}</span>
              <div class="v16-asset-cell">
                ${renderMark(r)}
                <div class="v16-asset-meta">
                  <div class="v16-title-line">
                    <b>${esc(r.name)}</b>
                    <span class="v21-hb-tag">${esc(r.basis || "Verified")} \xB7 ${esc(r.date || "\u2014")}</span>
                  </div>
                  <small>${esc(r.sub)} \xB7 ${r.term}mo \xB7 ${fmtCompact(r.poolDepthUsd)} ${t("\u6C60\u6DF1", "Depth")}</small>
                </div>
              </div>
              <div class="v16-spark-cell">${renderSparklineSvg(r.spark)}</div>
              <div class="v16-num-cell">
                <b class="num">${amt(r.value)}</b>
                <small class="${r.momPct >= 0 ? "dir-buy" : "dir-sell"}">${r.momPct >= 0 ? "\u25B2 +" : "\u25BC "}${r.momPct}% MoM</small>
              </div>
              <div class="v16-num-cell">
                <b class="num">${t("\u9996\u635F 20%", "20% Buffer")}</b>
                <small class="dir-buy">${t("\u7194\u65AD -40%", "Halt -40%")}</small>
              </div>
              <div class="v16-num-cell">
                <b class="num">${quoteOf(r) === "none" ? t("\u6682\u65E0\u62A5\u4EF7", "No quote") : px(r.buyPer1000)}</b>
                <small class="num ${tel.isArb ? "dir-buy" : ""}">${quoteOf(r) === "model" ? t("\u4F30\u7B97\u4EF7\uFF0C\u4E0D\u53EF\u4EA4\u6613 \xB7 ", "Estimate, not tradable \xB7 ") : ""}${t("\u6A21\u578B", "Model")} $${tel.fairPer1000} (${tel.basisBps >= 0 ? "+" : ""}${tel.basisBps}bps)</small>
              </div>
              <div class="v16-num-cell">
                <span class="num">${quoteOf(r) === "none" ? t("\u6682\u65E0\u62A5\u4EF7", "No quote") : px(r.sellPer1000)}</span>
                <small>${t(`\u4EF7\u5DEE ${r.spreadPct}%`, `${r.spreadPct}% spd`)}</small>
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
                <button type="button" class="v21-drawer-btn ${isExp ? "active" : ""}" data-a="toggle-row-drawer" data-v="${esc(r.id)}">${t("\u8BE6\u60C5", "Info")}</button>
                <span class="row-cta"><span class="label">${t("\u4EA4\u6613", "Trade")}</span> \u2192</span>
              </div>
            </a>
            ${isExp ? `<div class="v21-row-drawer">
                    <div><small>${t("P=q\u1D57 \u5B9A\u4EF7\u6A21\u578B\u62C6\u89E3", "P=q^t PRICING FORMULA")}</small><b class="num">P = ${r.q.toFixed(3)}^${r.term} \u2192 Buy $${r.buyPer1000} \xB7 ${t("\u6A21\u578B\u4F30\u503C", "Model")} $${tel.fairPer1000} \xB7 ${esc(r.basis || "Verified")} (${esc(r.date || "\u2014")})</b></div>
                    <div><small>${t("\u98CE\u63A7\u62A4\u76FE\u4E0E\u8DEF\u7531", "RISK & EXECUTION")}</small><b class="num dir-buy">20% ${t("\u9996\u635F\u7F13\u51B2\uFF08\u4FDD\u672C\u7EBF", "First-Loss (Floor")} -${tel.zeroLossDropPct}%\uFF09\xB7 -40% ${t("\u7194\u65AD\u7EBF \xB7 RFQ \u8DEF\u7531\u4F30\u7B97\u7701", "Halt \xB7 RFQ est.")} -${tel.rfqDiscountBps} bps</b></div>
                    <a class="solid v21-drawer-go" href="#cash/${encodeURIComponent(r.id)}">${t("\u8FDB\u5165\u7EC8\u7AEF Buy / Sell \u2192", "Open Terminal \u2192")}</a>
                  </div>` : ""}
          </div>`;
  }).join("") : `<div class="v16-empty-row">${t("\u6CA1\u6709\u5339\u914D\u7684\u73B0\u91D1\u6D41\u6807\u7684", "No matching cashflow assets")}</div>`}
      </div>
    </div>

    <section class="v16-lower-deck">
      <div class="v16-deck-panel">
        <div class="v16-deck-head">
          <h2>${t("Twin \u5B9E\u76D8\u6536\u76CA\u6392\u884C\u699C", "Top Performing Twins")}</h2>
          <span class="v16-deck-sub">${t("\u4E00\u952E\u590D\u5236\u5934\u90E8 Agent \u4EA4\u6613\u7B56\u7565\u5230\u4F60\u7684 Twin", "1-click copy top Agent strategy")}</span>
        </div>
        <div class="v16-mini-table">
          ${twinRows.map(
    (ag, i) => `
            <div class="v16-mini-row">
              <span class="col-rank num">0${i + 1}</span>
              <a class="v16-mini-id" href="#${ag.copyTarget.assetClass === "compute" ? "gpu" : "cash"}/${encodeURIComponent(ag.copyTarget.assetId)}">
                <b>${esc(ag.name)}</b>
                <small>${esc(isZh ? ag.focusZh : ag.focusEn)}</small>
              </a>
              <div class="v16-mini-spark">${renderSparklineSvg(ag.equityCurve, 72, 20)}</div>
              <div class="v16-mini-stat">
                <b class="num dir-buy">+${ag.returnPct}%</b>
                <small>${t(`\u80DC\u7387 ${ag.winRatePct}%`, `${ag.winRatePct}% win`)}</small>
              </div>
              <button type="button" class="v18-copy-btn" data-a="copy-agent" data-v="${esc(ag.id)}">${t("\u590D\u5236\u7B56\u7565", "Copy")}</button>
            </div>`
  ).join("")}
        </div>
      </div>

      <div class="v16-deck-panel">
        <div class="v16-deck-head">
          <h2>${t("\u8FD1\u671F\u6A21\u62DF\u6210\u4EA4\u6D41", "Recent Simulated Fills")}</h2>
          <span class="v16-deck-sub">${t("\u5B9E\u65F6 Buy / Sell \u52A8\u6001", "Live Buy / Sell tape")}</span>
        </div>
        <div class="v16-mini-table">
          ${tapeRows.map(
    (f) => `
            <a class="v16-tape-row" href="${esc(f.href)}">
              <span class="num v16-tape-ts">${esc(f.ts)}</span>
              <b class="v16-tape-name">${esc(f.asset)}</b>
              <span class="v16-side-tag ${f.side === "buy" ? "is-buy" : "is-sell"}">${f.side === "buy" ? "Buy" : "Sell"}</span>
              <span class="num v16-tape-px">${esc(f.price)}</span>
              <b class="num v16-tape-amt">${esc(f.notional)}</b>
            </a>`
  ).join("")}
        </div>
      </div>
    </section>

    <p class="v16-footnote">
      ${t(
    "\u5404\u9879\u76EE\u62AB\u9732\u6708\u4EFD\u4E0E\u53E3\u5F84\u4E0D\u540C\u3002Buy / Sell \u4EF7\u683C\u6309\u6BCF $1,000 \u5230\u671F\u9762\u503C\u901A\u8FC7 P = q\u1D57 \u6A21\u62DF\u6D4B\u7B97\uFF0C\u5F53\u524D\u4E3A\u4EA4\u4E92\u6F14\u7EC3\u73AF\u5883\uFF0C\u4E0D\u53D1\u751F\u771F\u5B9E\u8D44\u91D1\u5212\u8F6C\u3002",
    "Disclosure dates vary across projects. Buy / Sell quotes per $1,000 face value are model-derived (P = q^t) in simulation mode."
  )}
    </p>`;
}
function renderComputeLeaderboardPage(st) {
  let isZh = st.lang === "zh", t = (zh, en) => isZh ? zh : en, allRows = buildComputeRows(), totalFacility = allRows.reduce((s, r) => s + r.facilityUsd, 0), totalEquip = allRows.reduce((s, r) => s + r.equipmentValueUsd, 0), totalInsured = allRows.reduce((s, r) => s + (r.insurance?.propertyLimitUsd || 0), 0), totalKw = allRows.reduce((s, r) => s + (r.powerKw || 0), 0), totalGpus = allRows.reduce((s, r) => s + (r.gpuCount || 0), 0), avgCollateralRatio = totalFacility > 0 ? Math.round(totalEquip / totalFacility * 100) : 150, qText = st.query.trim().toLowerCase(), filtered = allRows.filter((r) => st.gpuFilter === "verified" && r.listingTier !== "verified" || st.gpuFilter === "ps_opt" && r.aiTel?.optimalMode !== "profit_share" || st.gpuFilter === "benchmark" && r.listingTier !== "benchmark" ? !1 : qText ? `${r.nameZh} ${r.nameEn} ${r.operator} ${r.hardware} ${r.code}`.toLowerCase().includes(qText) : !0).sort((a, b) => {
    let dir = st.desc ? -1 : 1, key = st.sort === "name" && !isZh ? "nameEn" : st.sort, av = a[key] ?? a.value, bv = b[key] ?? b.value;
    return typeof av == "number" && typeof bv == "number" ? dir * (av - bv) : dir * String(av).localeCompare(String(bv));
  }), topGpu = filtered[0] || allRows[0];
  return `
    ${renderHomeTwinCommandBar(st)}
    ${renderMarketCategoryTabs(st)}

    <section class="v16-kpi-strip is-5" aria-label="Compute Debt Summary">
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t("\u603B\u878D\u8D44\u89C4\u6A21", "TOTAL FACILITIES")}</span><em>01</em></div>
        <b class="num">${fmtCompact(totalFacility)}</b>
        <small>${t(`${allRows.length} \u4E2A\u7B97\u529B\u503A\u6C60\uFF08\u542B Phala \u5B9E\u76D8\u7ED3\u6784\uFF09`, `${allRows.length} GPU facilities`)}</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t("\u62B5\u62BC\u786C\u4EF6\u603B\u503C / \u62B5\u62BC\u7387", "COLLATERAL / LTV")}</span><em>02</em></div>
        <b class="num">${fmtCompact(totalEquip)}</b>
        <small>${t(`\u52A0\u6743\u786C\u4EF6\u62B5\u62BC\u7387 ${avgCollateralRatio}%`, `Weighted coverage ${avgCollateralRatio}%`)}</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t("\u7EB3\u7BA1 NVIDIA GPU", "MANAGED GPUS")}</span><em>03</em></div>
        <b class="num">${totalGpus} ${t("\u5361", "GPUs")}</b>
        <small>B300 \xB7 Vera Rubin NVL72 \xB7 B200 \xB7 H200</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t("\u8D22\u4EA7\u9669\u603B\u4FDD\u989D", "INSURED COVERAGE")}</span><em>04</em></div>
        <b class="num">${fmtCompact(totalInsured)}</b>
        <small>${t("Loss Payee \u7B2C\u4E00\u987A\u4F4D\u8D54\u6B3E\u53D7\u507F\u4EBA", "First-loss payee lien")}</small>
      </div>
      <div class="v16-kpi">
        <div class="v16-kpi-top"><span>${t("\u673A\u623F\u6258\u7BA1\u603B\u7535\u529B", "COLOCATION POWER")}</span><em>05</em></div>
        <b class="num">${(totalKw / 1e3).toFixed(2)} MW</b>
        <small>${t("Hillsboro 504 kW \u7B49 Tier-III/IV \u56ED\u533A", "Tier-III/IV dual-feed campuses")}</small>
      </div>
    </section>

    <div class="v16-toolbar">
      <div class="v16-filter-pills">
        <button type="button" data-a="gpu-filter" data-v="all" class="${st.gpuFilter === "all" ? "active" : ""}">${t(`\u5168\u90E8 (${allRows.length})`, `All (${allRows.length})`)}</button>
        <button type="button" data-a="gpu-filter" data-v="verified" class="${st.gpuFilter === "verified" ? "active" : ""}">\u25CF ${t("\u5B9E\u76D8\u7ED3\u6784 (Phala)", "Verified (Phala)")}</button>
        <button type="button" data-a="gpu-filter" data-v="ps_opt" class="${st.gpuFilter === "ps_opt" ? "active" : ""}">${t("\u5229\u6DA6\u5206\u6210\u5360\u4F18", "Profit-Share Optimal")}</button>
        <button type="button" data-a="gpu-filter" data-v="benchmark" class="${st.gpuFilter === "benchmark" ? "active" : ""}">\u25D0 ${t("\u57FA\u51C6\u6F14\u7EC3", "Benchmark")}</button>
      </div>
      <label class="v16-search">
        ${ICON_SEARCH}
        <input id="v16Search" type="text" value="${esc(st.query)}" placeholder="${t("\u641C\u7D22\u8FD0\u8425\u5546 / GPU \u578B\u53F7", "Search operator or GPU model")}" autocomplete="off" />
      </label>
    </div>

    ${topGpu ? `<div class="v21-synth-bar">
            <div class="v21-synth-left">
              ${renderEqualizer(!0)}
              <span>${t(
    `\u7B97\u529B\u6C60\u6458\u8981\uFF1A<b>${esc(topGpu.nameZh)}</b> \xB7 ${topGpu.aiTel.activeNodes}/${topGpu.aiTel.totalNodes} \u8282\u70B9\u5728\u7EBF \xB7 Rental \u6536\u5165\u5360\u6BD4 ${topGpu.aiTel.rentalHedgePct}% \xB7 \u671F\u672B\u6B8B\u503C \u2265${topGpu.aiTel.breakEvenResidualPct}% \u65F6\u5229\u6DA6\u5206\u6210\u9AD8\u4E8E\u56FA\u5B9A\u6708\u79DF`,
    `Summary: <b>${esc(topGpu.nameEn)}</b> \xB7 ${topGpu.aiTel.activeNodes}/${topGpu.aiTel.totalNodes} nodes online \xB7 Rental share ${topGpu.aiTel.rentalHedgePct}%`
  )}</span>
            </div>
            <a class="v21-synth-cta" href="#gpu/${encodeURIComponent(topGpu.id)}">${t("\u8FDB\u5165\u7B97\u529B\u7EC8\u7AEF \u2192", "Open GPU Terminal \u2192")}</a>
          </div>` : ""}

    <div class="v16-table-wrap">
      <div class="v16-row v16-gpu-grid v16-thead">
        <span class="col-rank">#</span>
        <button type="button" data-sort="name" class="${st.sort === "name" ? "is-sorted" : ""}">${t("\u7B97\u529B\u9879\u76EE / \u8282\u70B9\u4E0E\u7535\u529B", "FACILITY / INFRASTRUCTURE")}${st.sort === "name" ? st.desc ? " \u2193" : " \u2191" : ""}</button>
        <span>${t("\u6536\u76CA\u7ED3\u6784 / \u76C8\u4E8F\u5E73\u8861", "STRUCTURE / BREAK-EVEN")}</span>
        <button type="button" data-sort="value" class="${st.sort === "value" ? "is-sorted" : ""}">${t("\u9996\u671F\u89C4\u6A21 / \u62B5\u62BC\u7387", "FACILITY / LTV")}${st.sort === "value" ? st.desc ? " \u2193" : " \u2191" : ""}</button>
        <button type="button" data-sort="aprHigh" class="${st.sort === "aprHigh" ? "is-sorted" : ""}">${t("\u5386\u53F2/\u53C2\u8003\u5E74\u5316", "EST. APR")}${st.sort === "aprHigh" ? st.desc ? " \u2193" : " \u2191" : ""}</button>
        <button type="button" data-sort="extra" class="${st.sort === "extra" ? "is-sorted" : ""}">${t("\u52DF\u96C6\u8FDB\u5EA6 / \u6536\u5165\u7ED3\u6784", "FUNDED / REVENUE")}${st.sort === "extra" ? st.desc ? " \u2193" : " \u2191" : ""}</button>
        <span>${t("\u4FDD\u9669\u4E0E\u62B5\u62BC\u4FDD\u969C", "INSURANCE & LIEN")}</span>
        <span>${t("\u64CD\u4F5C", "ACTION")}</span>
      </div>
      <div id="v16GpuBody">
        ${filtered.length ? filtered.map((r, idx) => {
    let tel = r.aiTel, isExp = st.expandedRowId === r.id;
    return `
          <div class="v21-tr-group" data-row-id="${esc(r.id)}">
            <a class="v16-row v16-gpu-grid v16-tr" href="#gpu/${encodeURIComponent(r.id)}">
              <span class="col-rank num">${String(idx + 1).padStart(2, "0")}</span>
              <div class="v16-asset-cell">
                ${renderMark(r)}
                <div class="v16-asset-meta">
                  <div class="v16-title-line">
                    <b>${esc(isZh ? r.nameZh : r.nameEn)}</b>
                    <span class="v16-tier-badge ${r.listingTier === "verified" ? "is-verified" : "is-bench"}">
                      ${r.listingTier === "verified" ? t("\u25CF \u5B9E\u76D8\u7ED3\u6784", "\u25CF Verified") : t("\u25D0 \u57FA\u51C6\u6F14\u7EC3", "\u25D0 Benchmark")}
                    </span>
                  </div>
                  <small><span class="dir-buy">\u25CF ${tel.activeNodes}/${tel.totalNodes} ${t("\u8282\u70B9\u5728\u7EBF", "Online")}</span> \xB7 ${r.powerKw} kW \xB7 ${esc(r.colocation?.site || "")}</small>
                </div>
              </div>
              <div class="v16-struct-cell">
                <b class="num">${tel.optimalMode === "profit_share" ? t(`70% \u5206\u6210 (${tel.profitShareAprPct}%)`, `70% Share (${tel.profitShareAprPct}%)`) : t(`${r.tenorMonths}\u671F\u6708\u79DF (${tel.leaseAprPct}%)`, `${r.tenorMonths}m Lease`)}</b>
                <small>${t(`\u6B8B\u503C \u2265${tel.breakEvenResidualPct}% \u5206\u6210\u5360\u4F18`, `Res \u2265${tel.breakEvenResidualPct}% beats lease`)}</small>
              </div>
              <div class="v16-num-cell">
                <b class="num">${fmtCompact(r.facilityUsd)}</b>
                <small>${t(`\u62B5\u62BC\u7387 ${r.collateralRatioPct}% \xB7 ${fmtCompact(r.equipmentValueUsd)}`, `${r.collateralRatioPct}% LTV \xB7 ${fmtCompact(r.equipmentValueUsd)}`)}</small>
              </div>
              <div class="v16-num-cell">
                <b class="num dir-buy">${pct(r.aprLow, 1)}\u2013${pct(r.aprHigh, 1)}</b>
                <small class="num">${t("\u6A21\u578B", "Model")} $${tel.fairPricePer1000} (+${tel.basisBps}bps)</small>
              </div>
              <div class="v16-prog-cell">
                <div class="v16-prog-top"><b class="num">${r.filledPct}%</b><small>Inf ${tel.inferenceSharePct}% / Rent ${tel.rentalHedgePct}%</small></div>
                <div class="v16-prog-bar"><i style="width:${clamp(r.filledPct, 0, 100)}%"></i></div>
              </div>
              <div class="v16-shield-cell">
                <span class="v16-micro-tag">Loss Payee ${fmtCompact(r.insurance.propertyLimitUsd)}</span>
                <span class="v16-micro-tag">${r.gpuCount} GPU \xB7 ${r.powerKw} kW</span>
              </div>
              <div class="v16-act-cell v21-act-pair">
                <button type="button" class="v21-drawer-btn ${isExp ? "active" : ""}" data-a="toggle-row-drawer" data-v="${esc(r.id)}">${t("\u8BE6\u60C5", "Info")}</button>
                <span class="row-cta"><span class="label">${t("\u4EA4\u6613", "Trade")}</span> \u2192</span>
              </div>
            </a>
            ${isExp ? `<div class="v21-row-drawer">
                    <div><small>${t("\u7269\u7406\u8282\u70B9\u4E0E\u6536\u5165\u6784\u6210", "INFRASTRUCTURE & REVENUE MIX")}</small><b class="num">${tel.activeNodes}/${tel.totalNodes} \u8282\u70B9\u5728\u7EBF (${tel.onlineRatioPct}%) \xB7 Rental \u957F\u7EA6\u5360\u6BD4 ${tel.rentalHedgePct}% \xB7 \u673A\u623F ${r.powerKw} kW</b></div>
                    <div><small>${t("\u6761\u6B3E\u7ED3\u6784\u4E0E\u4FDD\u9669\u987A\u4F4D", "TERMS & INSURANCE")}</small><b class="num dir-buy">Loss Payee ${fmtCompact(r.insurance.propertyLimitUsd)} \u7B2C\u4E00\u987A\u4F4D \xB7 \u671F\u672B\u6B8B\u503C \u2265${tel.breakEvenResidualPct}% \u65F6\u5229\u6DA6\u5206\u6210\u9AD8\u4E8E\u56FA\u5B9A\u6708\u79DF</b></div>
                    <a class="solid v21-drawer-go" href="#gpu/${encodeURIComponent(r.id)}">${t("\u8FDB\u5165\u7B97\u529B\u7EC8\u7AEF \u2192", "Open GPU Terminal \u2192")}</a>
                  </div>` : ""}
          </div>`;
  }).join("") : `<div class="v16-empty-row">${t("\u6CA1\u6709\u5339\u914D\u7684\u7B97\u529B\u501F\u8D37\u6807\u7684", "No matching compute facilities")}</div>`}
      </div>
    </div>

    <p class="v16-footnote">
      ${t(
    "Phala B300 \u4E0E Vera Rubin NVL72 \u6570\u636E\u6E90\u81EA\u771F\u5B9E\u8BBE\u5907\u878D\u8D44\u65B9\u6848\uFF08\u542B 30% \u539F\u503C + 70% \u6B8B\u503C\u9000\u51FA\u4E0E 36 \u671F\u6708\u4ED8\u6A21\u578B\uFF09\uFF1B\u6807\u6CE8\u300C\u57FA\u51C6\u6F14\u7EC3\u300D\u7684\u6C60\u5B50\u4E3A\u673A\u6784\u671F\u9650\u5BF9\u6BD4\u6837\u672C\u3002\u6240\u6709\u70B9\u51FB\u4E0B\u5355\u5747\u4E3A\u672C\u9875\u6A21\u62DF\u3002",
    "Phala B300 and Vera Rubin NVL72 reflect real equipment financing structures; Benchmark pools provide comparative institutional structures in simulation mode."
  )}
    </p>`;
}
function renderPricingCurveSvg(asset, stressRatio, isZh) {
  let pr = computePoolPricing(asset, stressRatio), maxT = Math.max(24, Math.ceil(pr.t * 1.4)), W = 640, H = 220, padL = 54, padR = 24, padT = 20, padB = 34, plotW = W - padL - padR, plotH = H - padT - padB, toX = (tVal) => padL + clamp(tVal, 0, maxT) / maxT * plotW, toY = (px2) => padT + (1 - (clamp(px2, 500, 1e3) - 500) / 500) * plotH, pts = [];
  for (let i = 0; i <= 40; i += 1) {
    let tVal = i / 40 * maxT, pVal = 1e3 * Math.pow(pr.q, tVal);
    pts.push(`${i === 0 ? "M" : "L"}${toX(tVal).toFixed(1)},${toY(pVal).toFixed(1)}`);
  }
  let curX = toX(pr.t), curY = toY(pr.buyPer1000), sellY = toY(pr.sellPer1000);
  return `
    <div class="v16-chart-box">
      <svg class="v16-svg-curve" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
        ${[1e3, 900, 800, 700, 600, 500].map((tick) => {
    let y = toY(tick).toFixed(1);
    return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="grid-line" />
              <text x="${padL - 8}" y="${Number(y) + 3}" text-anchor="end" class="axis-lbl">$${tick}</text>`;
  }).join("")}
        ${[0, Math.round(maxT * 0.25), Math.round(maxT * 0.5), Math.round(maxT * 0.75), maxT].map((tm) => `<text x="${toX(tm).toFixed(1)}" y="${H - 10}" text-anchor="middle" class="axis-lbl">${tm}m</text>`).join("")}
        <path d="${pts.join(" ")}" class="curve-main" />
        <line x1="${curX.toFixed(1)}" y1="${padT}" x2="${curX.toFixed(1)}" y2="${H - padB}" class="crosshair-line" />
        <line x1="${padL}" y1="${curY.toFixed(1)}" x2="${curX.toFixed(1)}" y2="${curY.toFixed(1)}" class="crosshair-line" />
        <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="5" class="dot-primary" />
        <circle cx="${curX.toFixed(1)}" cy="${sellY.toFixed(1)}" r="3.5" class="dot-hollow" />
        <text x="${Math.min(W - 140, curX + 10).toFixed(1)}" y="${Math.max(padT + 14, curY - 10).toFixed(1)}" class="callout-lbl">Buy $${pr.buyPer1000} \xB7 t=${pr.t}m</text>
        <text x="${Math.min(W - 140, curX + 10).toFixed(1)}" y="${Math.min(H - padB - 6, sellY + 15).toFixed(1)}" class="callout-sub">Sell $${pr.sellPer1000}</text>
      </svg>
      <div class="v16-formula-strip">
        <div><small>${isZh ? "\u6838\u5FC3\u5B9A\u4EF7\u516C\u5F0F" : "PRICING FORMULA"}</small><b class="num">P = q\u1D57 = ${pr.q.toFixed(3)}^${pr.t} = ${(pr.buyPer1000 / 1e3).toFixed(3)}</b></div>
        <div><small>${isZh ? "\u672A\u56DE\u6B3E\u4F59\u989D U" : "UNPAID POOL U"}</small><b class="num">${fmtCompact(pr.U)}</b></div>
        <div><small>${isZh ? "\u8C03\u6574\u540E\u6708\u6536 m" : "MONTHLY REV m"}</small><b class="num">${amt(pr.m)}</b></div>
        <div><small>${isZh ? "\u56DE\u6B3E\u5468\u671F t = U / m" : "PAYBACK t = U / m"}</small><b class="num">${pr.t} mo</b></div>
      </div>
    </div>`;
}
function renderCashflowDetailLeft(st, asset, embedded = !1) {
  let isZh = st.lang === "zh", t = (zh, en) => isZh ? zh : en, pr = computePoolPricing(asset, st.stressRatio), netReturnPct = pr.buyPer1000 > 0 ? Number(((1e3 - pr.buyPer1000) / pr.buyPer1000 * 100).toFixed(1)) : 0, stressPct = Math.round(st.stressRatio * 100), wf = computeWaterfallScenarios(asset, st.stressRatio, Math.max(1e3, Number(st.amount) || 5e3)), paused = pr.riskState === "AI_RISK_PAUSE", size = Math.max(1e3, Number(st.amount) || 5e3), cost = Math.round(pr.buyPer1000 * size / 1e3), graph = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    let x = Math.ceil(pr.t / 6) * i, y = Math.round(size * Math.min(1, x / Math.max(1, pr.t)));
    return [x, y];
  }), canvasHtml = "";
  if (st.cashTab === "stress") {
    let dropPct = Math.max(0, Math.round((1 - st.stressRatio) * 100)), bufferRemainPct = clamp(Math.round((20 - Math.min(20, dropPct)) / 20 * 100), 0, 100);
    canvasHtml = `
      <div class="v16-stress-box">
        ${paused ? `<div class="v16-halt-banner">
                <b>\u25A0 ${t("AI \u81EA\u52A8\u505C\u76D8\u5DF2\u89E6\u53D1\uFF08\u8425\u6536\u504F\u79BB \u2264 -40%\uFF09", "AI CIRCUIT BREAKER ACTIVE (REV \u2264 -40%)")}</b>
                <span>${t("\u5DF2\u51BB\u7ED3\u65B0\u589E Buy \u64AE\u5408\uFF0C\u9501\u5B9A\u6536\u5355\u56DE\u6B3E\u4F18\u5148\u6E05\u507F\u5B58\u91CF\u4EFD\u989D\u3002", "New Buy fills frozen; collection escrow locked for existing holders.")}</span>
              </div>` : ""}
        <div class="v16-slider-head">
          <div>
            <b>${t("\u8425\u6536\u538B\u529B\u7CFB\u6570", "Revenue Stress Ratio")}</b>
            <small>${t("\u62D6\u52A8\u6A21\u62DF\u516C\u53F8\u6708\u6536\u8DCC\u6DA8\uFF0C\u9A8C\u8BC1 20% \u9996\u635F\u7F13\u51B2\u4E0E -40% \u81EA\u52A8\u505C\u76D8", "Simulate revenue shocks across 20% first-loss buffer and -40% halt")}</small>
          </div>
          <div class="v16-slider-actions">
            <b class="num v16-slider-val" id="v16StressVal">${stressPct}%</b>
            <button type="button" class="v16-mini-btn ${paused ? "active" : ""}" data-a="demo-halt">
              ${paused ? t("\u91CD\u7F6E 100% \u57FA\u51C6", "Reset 100%") : t("\u6F14\u793A -40% \u81EA\u52A8\u505C\u76D8", "Demo -40% Halt")}
            </button>
          </div>
        </div>
        <input type="range" id="v16StressSlider" min="50" max="150" step="5" value="${stressPct}" aria-label="Revenue Stress Ratio" />
        <div id="v16StressDynamic">
        <div class="v16-anchor-row">
          ${[50, 60, 80, 100, 150].map(
      (v) => `<button type="button" data-a="set-stress" data-v="${v}" class="${stressPct === v ? "active" : ""}">${v}%${v === 60 ? isZh ? " \u505C\u76D8\u7EBF" : " Halt" : v === 80 ? isZh ? " \u9996\u635F\u4E34\u754C" : " Buffer" : ""}</button>`
    ).join("")}
        </div>

        <div class="v16-waterfall-bar-wrap">
          <div class="v16-wf-label">
            <span>${t("80% \u4F18\u5148\u4E70\u65B9\u4EFD\u989D\uFF08\u5B9E\u5FC3\u4FDD\u62A4\uFF09", "80% Senior Buyer Tranche")}</span>
            <span>${t(`20% \u9996\u635F\u7F13\u51B2\u5269\u4F59 ${bufferRemainPct}%`, `20% First-Loss Remaining: ${bufferRemainPct}%`)}</span>
          </div>
          <div class="v16-wf-bar">
            <div class="wf-senior" style="width:80%"></div>
            <div class="wf-buffer" style="width:${(bufferRemainPct * 0.2).toFixed(1)}%"></div>
          </div>
        </div>

        <div class="v16-wf-table">
          <div class="v16-wf-tr is-head">
            <span>${t("\u5047\u8BBE\u56DE\u6B3E\u7F3A\u53E3", "Shortfall")}</span>
            <span>${t("Loka 20% \u9996\u635F\u5438\u6536", "First-Loss Absorbed")}</span>
            <span>${t("\u4E70\u65B9\u6700\u7EC8\u56DE\u6536", "Buyer Payout")}</span>
            <span>${t("\u51C0\u635F\u76CA", "Net P&L")}</span>
          </div>
          ${wf.rows.map(
      (row) => `
            <div class="v16-wf-tr">
              <span class="num">-${row.dropPct}%</span>
              <span class="num">${money(row.lokaAbsorbed)}</span>
              <b class="num">${money(row.buyerPayout)}</b>
              <b class="num ${row.netWithLoka >= 0 ? "dir-buy" : "dir-sell"}">${row.netWithLoka >= 0 ? "+" : ""}${money(row.netWithLoka)}</b>
            </div>`
    ).join("")}
        </div>
        </div>
      </div>`;
  } else st.cashTab === "receipts" ? canvasHtml = `
      <div class="v16-receipts-box">
        <div class="v16-bar-chart">
          ${graph.map(
    ([m, y], idx) => `
            <div class="v16-bar-col ${idx === graph.length - 1 ? "is-last" : ""}">
              <small class="num">${y >= 1e4 ? fmtCompact(y) : money(y)}</small>
              <i style="height:${Math.max(4, Math.round(136 * y / Math.max(1, size)))}px"></i>
              <span class="num">${m}m</span>
            </div>`
  ).join("")}
        </div>
        <div class="v16-kv-grid">
          <div class="kv"><span>${t("\u5BF9\u5E94\u6A21\u62DF\u9762\u503C", "Simulated Face Value")}</span><strong class="num">${money(size)}</strong></div>
          <div class="kv"><span>${t("\u5F53\u524D Buy \u6210\u672C", "Estimated Buy Cost")}</span><strong class="num">${money(cost)}</strong></div>
          <div class="kv"><span>${t("\u5230\u671F\u9884\u8BA1\u51C0\u6536\u76CA", "Projected Net Gain")}</span><strong class="num dir-buy">+${money(size - cost)}</strong></div>
          <div class="kv"><span>${t("\u6570\u636E\u62AB\u9732\u53E3\u5F84", "Disclosure Basis")}</span><strong>${esc(asset.basis || "Stripe / Bank Verified")} (${esc(asset.date || "\u2014")})</strong></div>
        </div>
      </div>` : st.cashTab === "fundamentals" ? canvasHtml = `
      <div class="v16-receipts-box">
        <div class="v16-eyebrow" style="margin-bottom:10px;">VERIFIED FUNDAMENTALS &amp; PRICING PARAMETERS</div>
        <div class="v16-kv-grid" style="margin-top:0;border-top:0;">
          <div class="kv"><span>${t("\u6838\u9A8C\u6708\u6536 (MRR)", "Verified Monthly Rev")}</span><strong class="num">${amt(asset.mrr)} (${asset.momPct >= 0 ? "+" : ""}${asset.momPct}% MoM)</strong></div>
          <div class="kv"><span>${t("\u6D41\u52A8\u6027\u6C60\u672A\u56DE\u6B3E\u4F59\u989D (U)", "Pool Liquidity Depth (U)")}</span><strong class="num">${fmtCompact(pr.U)}</strong></div>
          <div class="kv"><span>${t("\u56DE\u6B3E\u5468\u671F (t = U / m)", "Payback Term (t)")}</span><strong class="num">${pr.t} mo \xB7 q = ${pr.q.toFixed(3)}</strong></div>
          <div class="kv"><span>${t("\u9879\u76EE\u57DF\u540D\u4E0E\u884C\u4E1A\u7C7B\u522B", "Domain & Category")}</span><strong class="num">${esc(asset.sub)} \xB7 ${esc(asset.category || "SaaS")}</strong></div>
          <div class="kv"><span>${t("\u98CE\u63A7\u7ED3\u6784\uFF08\u9996\u635F / \u7194\u65AD\uFF09", "Risk Guardrails")}</span><strong class="num">20.0% First-Loss \xB7 -40% Circuit Breaker</strong></div>
          <div class="kv"><span>${t("\u6570\u636E\u62AB\u9732\u6765\u6E90\u4E0E\u6708\u4EFD", "Disclosure Basis & Date")}</span><strong class="num">${esc(asset.basis || "Verified")} \xB7 ${esc(asset.date || "\u2014")}</strong></div>
        </div>
      </div>` : canvasHtml = renderPricingCurveSvg(asset, st.stressRatio, isZh);
  return embedded ? `
      <div class="v16-detail-left is-embedded">
        <div class="v16-subtabs" role="tablist">
          <button type="button" data-a="cash-tab" data-v="curve" class="${st.cashTab === "curve" ? "active" : ""}">${t("\u5B9A\u4EF7\u66F2\u7EBF (P = q\u1D57)", "Pricing Curve (P = q^t)")}</button>
          <button type="button" data-a="cash-tab" data-v="stress" class="${st.cashTab === "stress" ? "active" : ""}">${t("20% \u9996\u635F\u538B\u529B\u6D4B\u8BD5", "20% First-Loss Stress")}</button>
          <button type="button" data-a="cash-tab" data-v="receipts" class="${st.cashTab === "receipts" ? "active" : ""}">${t("\u7D2F\u8BA1\u56DE\u6B3E\u6A21\u62DF", "Projected Receipts")}</button>
          <button type="button" data-a="cash-tab" data-v="fundamentals" class="${st.cashTab === "fundamentals" ? "active" : ""}">${t("\u57FA\u672C\u9762\u4E0E\u8D26\u672C\u6838\u9A8C", "Fundamentals & Audit")}</button>
        </div>
        ${canvasHtml}
      </div>` : `
    <div class="v16-detail-left">
      <a class="v16-back" href="#cash" data-nav="cash">${ICON_BACK}<span>${t("\u8FD4\u56DE\u73B0\u91D1\u6D41\u4EA4\u6613\u6392\u884C\u699C", "Back to Cashflow Leaderboard")}</span><kbd>ESC</kbd></a>

      <div class="v16-detail-hero">
        <div class="v16-detail-title">
          ${renderMark(asset, !0)}
          <div>
            <div class="v16-eyebrow">CASHFLOW TRADING &nbsp;/&nbsp; ${esc(asset.category || "SAAS").toUpperCase()}</div>
            <h1>${esc(asset.name)}</h1>
            <small>${esc(asset.sub)} \xB7 ${esc(asset.date || "\u2014")} \xB7 ${esc(asset.basis || "Verified")}</small>
          </div>
        </div>
        <span class="v16-state-chip ${paused ? "is-halt" : "is-live"}">
          ${paused ? t("\u25A0 AI \u81EA\u52A8\u505C\u76D8 (-40%)", "\u25A0 AI HALT (-40%)") : t("\u25CF \u6B63\u5E38\u64AE\u5408", "\u25CF LIVE MATCHING")}
        </span>
      </div>

      <section class="v16-facts-bar is-6">
        <div><small>${t("\u6708\u6536\u5165\u6307\u6807", "MONTHLY REV")}</small><b class="num">${amt(asset.mrr)}</b></div>
        <div><small>${t("\u56DE\u6B3E\u5468\u671F t", "PAYBACK")}</small><b class="num">${pr.t} mo</b></div>
        <div><small>BUY / $1K</small><b class="num">${quoteOf(asset) === "none" ? "\u2014" : px(pr.buyPer1000)}</b></div>
        <div><small>SELL / $1K</small><b class="num">${quoteOf(asset) === "none" ? "\u2014" : px(pr.sellPer1000)}</b></div>
        <div><small>${t("\u5230\u671F\u51C0\u6536\u76CA", "NET / APY")}</small><b class="num dir-buy">+${netReturnPct}%</b></div>
        <div><small>${t("\u6C60\u6DF1\u5EA6 / AGENT", "DEPTH")}</small><b class="num">${fmtCompact(pr.U)}</b></div>
      </section>

      <div class="v16-subtabs" role="tablist">
        <button type="button" data-a="cash-tab" data-v="curve" class="${st.cashTab === "curve" ? "active" : ""}">${t("\u5B9A\u4EF7\u66F2\u7EBF (P = q\u1D57)", "Pricing Curve (P = q^t)")}</button>
        <button type="button" data-a="cash-tab" data-v="stress" class="${st.cashTab === "stress" ? "active" : ""}">${t("20% \u9996\u635F\u538B\u529B\u6D4B\u8BD5", "20% First-Loss Stress")}</button>
        <button type="button" data-a="cash-tab" data-v="receipts" class="${st.cashTab === "receipts" ? "active" : ""}">${t("\u7D2F\u8BA1\u56DE\u6B3E\u6A21\u62DF", "Projected Receipts")}</button>
        <button type="button" data-a="cash-tab" data-v="fundamentals" class="${st.cashTab === "fundamentals" ? "active" : ""}">${t("\u57FA\u672C\u9762\u4E0E\u8D26\u672C\u6838\u9A8C", "Fundamentals & Audit")}</button>
      </div>

      ${canvasHtml}
    </div>`;
}
function renderComputeDetailLeft(st, pool, embedded = !1) {
  let isZh = st.lang === "zh", t = (zh, en) => isZh ? zh : en, mode = st.computeMode || pool.defaultMode || "profit_share", rawAmt = Number(st.amount), size = Number.isFinite(rawAmt) && rawAmt >= 1e3 ? rawAmt : 1e4, proj = computeGpuLoanProjection(pool, size, mode, st.residualPct), rackBase = pool.rackUnitCostUsd === 76e5 ? 76e5 : pool.sampleLoanUsd || pool.facilityUsd, exitBench = computeGpuExitSettlement(rackBase, st.residualPct), leaseMult = Number(pool.leaseTotalMultiple || 1.2).toFixed(2), trancheTotalM = (pool.loanTranches || []).reduce((s, tr) => s + (Number(tr.principalM) || 0), 0), maxRev = Math.max(...(pool.monthlyRecord || []).map((m) => m.totalK), 1), fg = pool.fleetGrid || { total: 8, online: 8, maintenance: 0, pending: 0 }, cells = [];
  for (let i = 0; i < fg.total; i += 1) {
    let kind = i < fg.online ? "online" : i < fg.online + fg.maintenance ? "maint" : "pending";
    cells.push({ idx: i, kind });
  }
  let selCell = cells[clamp(st.selectedFleetCell || 0, 0, Math.max(0, cells.length - 1))] || { idx: 0, kind: "online" }, cellStatusLabel = {
    online: t("\u5728\u7EBF\u8BA1\u8D39\u4E2D (Inference / Rental)", "Online Billing"),
    maint: t("\u4F8B\u884C\u7EF4\u62A4\u7A97\u53E3", "Maintenance Window"),
    pending: t("\u5F85\u4EA4\u4ED8 / \u673A\u623F\u9A8C\u6536\u6392\u671F", "Pending Commissioning")
  }[selCell.kind];
  return `
    <div class="v16-detail-left ${embedded ? "is-embedded" : ""}">
      ${embedded ? "" : `<a class="v16-back" href="#gpu" data-nav="gpu">${ICON_BACK}<span>${t("\u8FD4\u56DE\u6570\u636E\u4E2D\u5FC3 / \u7B97\u529B\u501F\u8D37\u6392\u884C\u699C", "Back to Compute Debt Leaderboard")}</span><kbd>ESC</kbd></a>

      <div class="v16-detail-hero">
        <div class="v16-detail-title">
          ${renderMark(pool, !0)}
          <div>
            <div class="v16-eyebrow">DATA CENTER / GPU DEBT &nbsp;/&nbsp; ${esc(pool.operator).toUpperCase()}</div>
            <h1>${esc(isZh ? pool.nameZh : pool.nameEn)}</h1>
            <small>${esc(pool.hardware)} \xB7 ${esc(pool.colocation?.site || "")}</small>
          </div>
        </div>
        <div class="v16-hero-badges">
          <span class="v16-tier-badge ${pool.listingTier === "verified" ? "is-verified" : "is-bench"}">
            ${pool.listingTier === "verified" ? t("\u25CF \u5B9E\u76D8\u878D\u8D44\u7ED3\u6784", "\u25CF Verified Structure") : t("\u25D0 \u57FA\u51C6\u6F14\u7EC3\u6807\u7684", "\u25D0 Benchmark Pool")}
          </span>
          <span class="v16-micro-tag">Loss Payee ${fmtCompact(pool.insurance.propertyLimitUsd)}</span>
        </div>
      </div>

      <section class="v16-facts-bar">
        <div><small>${t("\u9996\u671F\u878D\u8D44\u89C4\u6A21", "FACILITY SIZE")}</small><b class="num">${fmtCompact(pool.facilityUsd)}</b></div>
        <div><small>${t("\u62B5\u62BC\u786C\u4EF6\u4F30\u503C", "HARDWARE VALUE")}</small><b class="num">${fmtCompact(pool.equipmentValueUsd)}</b></div>
        <div><small>${t("\u5386\u53F2/\u53C2\u8003\u5E74\u5316", "EST. APR")}</small><b class="num dir-buy">${pct(pool.aprLow, 1)}\u2013${pct(pool.aprHigh, 1)}</b></div>
        <div><small>${t("\u52DF\u96C6\u8FDB\u5EA6", "FUNDED")}</small><b class="num">${pool.filledPct}%</b></div>
      </section>`}

      <!-- Module 1: Dual Financing Structure Switcher & Real-Time Calculator -->
      <section class="v16-section-card">
        <div class="v16-sec-head">
          <div>
            <div class="v16-eyebrow">MODULE 01 \xB7 ${t("\u878D\u8D44\u7ED3\u6784\u5207\u6362\u4E0E\u5B9E\u65F6\u8BD5\u7B97", "FINANCING STRUCTURE")}</div>
            <h2>${mode === "profit_share" ? t("\u62B5\u62BC\u5229\u6DA6\u5206\u6210\u8D37\uFF0870% \u5229\u6DA6\u6309\u5B63\u5206\u7EA2 + 30%/70% \u6B8B\u503C\u9000\u51FA\uFF09", "Secured Profit-Share Loan (70% Quarterly + 30%/70% Exit)") : t(`\u56FA\u5B9A\u8BBE\u5907\u878D\u8D44\u79DF\u8D41\uFF08${pool.tenorMonths} \u671F\u56FA\u5B9A\u6708\u4ED8\uFF09`, `Fixed Equipment Lease (${pool.tenorMonths} Monthly Payments)`)}</h2>
          </div>
          <div class="v16-struct-toggle">
            <button type="button" data-a="cmode" data-v="profit_share" class="${mode === "profit_share" ? "active" : ""}">${t("\u5229\u6DA6\u5206\u6210 70%", "Profit-Share 70%")}</button>
            <button type="button" data-a="cmode" data-v="lease" class="${mode === "lease" ? "active" : ""}">${t(`\u56FA\u5B9A\u6708\u79DF ${pool.tenorMonths}\u671F`, `Fixed Lease ${pool.tenorMonths}m`)}</button>
          </div>
        </div>

        ${mode === "profit_share" ? `
          <div class="v16-slider-head">
            <div>
              <b>${t("\u5230\u671F\u8BBE\u5907\u6B8B\u503C\u7387\u6ED1\u5757", "Exit Residual Market Value")}</b>
              <small>${t(`\u57FA\u51C6\u672C\u91D1 ${fmtCompact(rackBase)} \xB7 \u516C\u5F0F\uFF1AExit = 30% \u539F\u503C\u4FDD\u5E95 + 70% \u671F\u672B\u5E02\u573A\u6B8B\u503C`, `Base ${fmtCompact(rackBase)} \xB7 Exit = 30% Original Cost + 70% Exit Market Value`)}</small>
            </div>
            <b class="num v16-slider-val" id="v16ResidualVal">${st.residualPct}% \u2192 ${fmtCompact(exitBench.totalExitUsd)} (${exitBench.recoveryPct}%)</b>
          </div>
          <input type="range" id="v16ResidualSlider" min="0" max="100" step="5" value="${st.residualPct}" aria-label="Residual Value Percentage" />
          <div id="v16ResidualDynamic">
          <div class="v16-anchor-row">
            ${[25, 50, 75, 100].map((pVal) => {
    let ex = computeGpuExitSettlement(rackBase, pVal);
    return `<button type="button" data-a="set-residual" data-v="${pVal}" class="${st.residualPct === pVal ? "active" : ""}">${pVal}% \u2192 $${ex.totalExitM.toFixed(2)}M</button>`;
  }).join("")}
          </div>
          <div class="v16-formula-strip">
            <div><small>${t(`\u6309 ${money(size)} \u8BA4\u8D2D \xB7 \u5B63\u5EA6\u5206\u7EA2`, `Quarterly Dist (${money(size)})`)}</small><b class="num">${money(proj.quarterlyPayoutUsd)} / Q</b></div>
            <div><small>${t("\u7D2F\u8BA1\u5206\u7EA2\u603B\u989D", "Total Distributions")}</small><b class="num">${money(proj.totalDistributionsUsd)}</b></div>
            <div><small>${t("\u671F\u672B\u6B8B\u503C\u9000\u51FA\u56DE\u6536", "Residual Exit Payout")}</small><b class="num">${money(proj.exitSettlementUsd)}</b></div>
            <div><small>${t("\u5408\u8BA1\u9884\u8BA1\u56DE\u6D41 / \u5355\u5229\u5E74\u5316", "Total Return / Simple APR")}</small><b class="num dir-buy">${money(proj.totalCashbackUsd)} (${proj.estAprPct}%)</b></div>
          </div>
          </div>` : `
          <div class="v16-formula-strip">
            <div><small>${t("\u57FA\u51C6\u6708\u4ED8\u79DF\u91D1", "Benchmark Monthly Lease")}</small><b class="num">${money(pool.monthlyLeasePerRackUsd)} / mo</b></div>
            <div><small>${t(`${pool.tenorMonths} \u671F\u603B\u56DE\u6B3E\u500D\u6570`, `${pool.tenorMonths}m Return Multiple`)}</small><b class="num">${leaseMult}\xD7${pool.hgxTwoRackMonthlyLeaseUsd ? ` \xB7 HGX ${money(pool.hgxTwoRackMonthlyLeaseUsd)}/mo` : ""}</b></div>
            <div><small>${t(`\u6309 ${money(size)} \u8BA4\u8D2D \xB7 \u6BCF\u6708\u56DE\u6B3E`, `Monthly Payout (${money(size)})`)}</small><b class="num">${money(proj.monthlyPayoutUsd)} / mo</b></div>
            <div><small>${t("\u671F\u6EE1\u603B\u56DE\u6B3E / \u51C0\u6536\u76CA", "Total Payout / Net Gain")}</small><b class="num dir-buy">${money(proj.totalCashbackUsd)} (+${money(proj.netProfitUsd)})</b></div>
          </div>`}
      </section>

      <!-- Module 2: Real Commercial Revenue & Dual-Engine Complementarity -->
      <section class="v16-section-card">
        <div class="v16-sec-head">
          <div>
            <div class="v16-eyebrow">MODULE 02 \xB7 ${t("\u5546\u4E1A\u6D41\u6C34\u4E0E\u53CC\u5F15\u64CE\u4E92\u8865\u5B9E\u8BC1", "COMMERCIAL REVENUE & TRACK RECORD")}</div>
            <h2>${pool.id === "phala-rubin-nvl72" ? t("Phala \u73B0\u5F79 B300 \u8FD0\u8425\u53C2\u8003\u6D41\u6C34\uFF08NVL72 \u9884\u8BA1 2027 \u4EA4\u4ED8\uFF09", "Phala Active B300 Operating Reference (NVL72 2027 Delivery)") : t("Inference \u63A8\u7406 API + GPU Rental \u6574\u673A\u79DF\u8D41\u6708\u5EA6\u6D41\u6C34\uFF08Sep \u2013 Dec*\uFF09", "Monthly Inference + GPU Rental Revenue (Sep \u2013 Dec*)")}</h2>
          </div>
          <div class="v16-legend">
            <span><i class="lg-solid"></i>Inference</span>
            <span><i class="lg-hatch"></i>GPU Rental</span>
          </div>
        </div>

        <div class="v16-stacked-bars">
          ${(pool.monthlyRecord || []).map((m) => {
    let infH = Math.max(8, Math.round(120 * m.inferenceK / maxRev)), renH = Math.max(8, Math.round(120 * m.rentalK / maxRev));
    return `
              <div class="v16-stack-col">
                <b class="num">$${m.totalK.toFixed(1)}k</b>
                <div class="v16-stack-bar">
                  <div class="seg-rental" style="height:${renH}px" title="GPU Rental $${m.rentalK}k"></div>
                  <div class="seg-infer" style="height:${infH}px" title="Inference $${m.inferenceK}k"></div>
                </div>
                <span class="num">${esc(m.month)}</span>
                <small class="num">Inf $${m.inferenceK}k \xB7 Rent $${m.rentalK}k</small>
              </div>`;
  }).join("")}
        </div>
        <div class="v16-micro-note">${t("* Dec* \u4E3A\u5F53\u671F\u622A\u70B9\u6682\u4F30\u6570\u636E\uFF1BInference \u6CE2\u52A8\u671F\u7531 GPU Rental \u957F\u7EA6\u6574\u673A\u79DF\u8D41\u8865\u4F4D\uFF0C\u5BF9\u51B2\u5355\u5F15\u64CE\u6CE2\u52A8\u3002", "* Dec* is provisional cut-off; GPU Rental offsets Inference volatility.")}</div>

        <div class="v16-proof-grid">
          ${pool.fiveSystemProof ? `<div class="v16-proof-box">
                  <small>${t("5 \u53F0\u539F\u59CB B300 \u96F6\u6CE2\u52A8\u5BF9\u6BD4\u8BC1\u636E", "5 ORIGINAL B300 SYSTEMS STABILITY")}</small>
                  <div class="v16-proof-nums">
                    <div><span>Oct</span><b class="num">$${pool.fiveSystemProof.octTotalK}k</b><small>Inf $${pool.fiveSystemProof.octInferenceK}k + Rent $${pool.fiveSystemProof.octRentalK}k</small></div>
                    <div class="v16-vs">\u2192</div>
                    <div><span>Nov</span><b class="num">$${pool.fiveSystemProof.novTotalK}k</b><small>Inf $${pool.fiveSystemProof.novInferenceK}k + Rent $${pool.fiveSystemProof.novRentalK}k</small></div>
                  </div>
                </div>` : ""}
          <div class="v16-proof-box">
            <small>${t(`\u5206\u671F\u878D\u8D44\u6848\u4F8B\uFF08\u5408\u8BA1 $${trancheTotalM.toFixed(2)}M\uFF09`, `FACILITY TRANCHES (TOTAL $${trancheTotalM.toFixed(2)}M)`)}</small>
            <div class="v16-tranche-list">
              ${(pool.loanTranches || []).map(
    (tr) => `
                <div class="v16-tranche-row">
                  <span>${esc(tr.group)}</span>
                  <span class="num">$${tr.principalM.toFixed(2)}M \xB7 ${tr.days}d</span>
                  <b class="num dir-buy">${tr.aprPct.toFixed(2)}% APR</b>
                </div>`
  ).join("")}
            </div>
          </div>
        </div>
      </section>

      <!-- Module 3: 3-Column Fleet Matrix + Colocation + Insurance -->
      <section class="v16-infra-grid">
        <div class="v16-infra-card">
          <div class="v16-eyebrow">${t(`\u8BBE\u5907\u5728\u7EBF\u77E9\u9635 (${fg.online}/${fg.total} \u5728\u7EBF)`, `FLEET MATRIX (${fg.online}/${fg.total} ONLINE)`)}</div>
          <div class="v16-fleet-grid">
            ${cells.map(
    (c) => `<button type="button" data-a="fleet-cell" data-v="${c.idx}" class="v16-cell is-${c.kind} ${st.selectedFleetCell === c.idx ? "is-sel" : ""}" title="Node #${String(c.idx + 1).padStart(2, "0")} (${c.kind})"></button>`
  ).join("")}
          </div>
          <div class="v16-cell-legend">
            <span><i class="lg-solid"></i>${t(`\u5728\u7EBF ${fg.online}`, `Online ${fg.online}`)}</span>
            <span><i class="lg-hatch"></i>${t(`\u7EF4\u62A4 ${fg.maintenance}`, `Maint ${fg.maintenance}`)}</span>
            <span><i class="lg-hollow"></i>${t(`\u5F85\u4EA4\u4ED8 ${fg.pending}`, `Pending ${fg.pending}`)}</span>
          </div>
          <div class="v16-cell-detail">Node #${String(selCell.idx + 1).padStart(2, "0")} \xB7 ${esc(cellStatusLabel)}</div>
        </div>

        <div class="v16-infra-card">
          <div class="v16-eyebrow">${t("\u7269\u7406\u673A\u623F\u4E0E\u7535\u529B\u6258\u7BA1", "COLOCATION & POWER")}</div>
          <div class="v16-kv-compact">
            <div><span>${t("\u673A\u623F\u8282\u70B9", "Site")}</span><b>${esc(pool.colocation.site)}</b></div>
            <div><span>${t("\u7535\u529B\u5197\u4F59", "Power")}</span><b class="num">${esc(pool.colocation.power)}</b></div>
            <div><span>${t("\u673A\u67DC\u914D\u7F6E", "Cabinets")}</span><b>${esc(pool.colocation.cabinets)}</b></div>
            <div><span>${t("\u6563\u70ED\u67B6\u6784", "Cooling")}</span><b>${esc(pool.colocation.cooling)}</b></div>
          </div>
        </div>

        <div class="v16-infra-card">
          <div class="v16-eyebrow">${t("\u4FDD\u9669\u4E0E\u7B2C\u4E00\u987A\u4F4D\u62B5\u62BC", "INSURANCE & LIEN")}</div>
          <div class="v16-kv-compact">
            <div><span>${t("\u8D22\u4EA7\u4E00\u5207\u9669", "Property Limit")}</span><b class="num">${fmtCompact(pool.insurance.propertyLimitUsd)}</b></div>
            <div><span>${t("\u8425\u4E1A\u4E2D\u65AD\u9669", "Business Income")}</span><b class="num">${fmtCompact(pool.insurance.businessIncomeLimitUsd)}</b></div>
            <div><span>${t("\u987A\u4F4D\u6761\u6B3E", "Priority")}</span><b>Loss Payee</b></div>
          </div>
          <p class="v16-ins-note">${esc(isZh ? pool.insurance.lenderProtectionZh : pool.insurance.lenderProtectionEn)}</p>
        </div>
      </section>
    </div>`;
}
function renderTwinExecutionDock(st, item, omitZoneD = !1) {
  let isZh = st.lang === "zh", t = (zh, en) => isZh ? zh : en, twin = getEffectiveTwin(st), isGpu = !!item.gpu, isBuy = st.side === "buy", isManaged = st.execMode === "managed", mode = isGpu ? st.computeMode || item.defaultMode || "profit_share" : st.orderType || "market", tel = isGpu ? computeGpuAiTelemetry(item, st.residualPct) : computeCashflowAiTelemetry(item, st.stressRatio), pr = isGpu ? null : computePoolPricing(item, st.stressRatio), paused = !isGpu && pr?.riskState === "AI_RISK_PAUSE", rawAmt = Number(st.amount), validAmt = !isGpu && !isBuy && rawAmt > 0 && rawAmt === (st.positions || []).find((p) => p.key === `cash:${item.id}`)?.units || Number.isFinite(rawAmt) && rawAmt >= 1e3 && rawAmt % 1e3 === 0 && rawAmt <= 1e7, size = validAmt ? rawAmt : 1e3, proj = isGpu ? computeGpuLoanProjection(item, size, mode, st.residualPct) : null, posKey = isGpu ? `gpu:${item.id}:${mode}` : `cash:${item.id}`, heldUnits = (st.positions || []).find((p) => p.key === posKey)?.units || 0, payUsd = isGpu ? size : Math.round(mode === "limit" ? clamp(Number(st.limitBuyPer1000) || pr.buyPer1000, 500, 995) * size / 1e3 : pr.buyPer1000 * size / 1e3), exitUsd = isGpu ? proj.instantSellUsd : Math.round(pr.sellPer1000 * size / 1e3), riskLabels = {
    conservative: t("\u7A33\u5065", "Conservative"),
    balanced: t("\u5E73\u8861", "Balanced"),
    growth: t("\u8FDB\u53D6", "Growth")
  }, zoneAHtml = twin ? `
      <div class="dock-id-bar">
        <div class="dock-id-left">
          <span class="twin-live-dot"></span>
          <b class="dock-twin-name">${esc(twin.name)}</b>
          <span class="dock-risk-pill">${esc(riskLabels[twin.riskTier] || riskLabels.balanced)}</span>
        </div>
        <div class="dock-id-right">
          <span class="dock-bal num">${money(st.balanceUsd)}</span>
          <button type="button" class="dock-topup-btn" data-a="sim-topup" title="${t("\u589E\u52A0 $25,000 \u6A21\u62DF\u4F59\u989D", "Add +$25,000 simulated USD")}">+${t("\u52A0\u8D44", "Add")}</button>
          <button type="button" class="dock-icon-btn" data-a="toggle-twin-edit" title="${t("\u4FEE\u6539 Twin \u914D\u7F6E", "Edit Twin")}">${ICON_GEAR}</button>
        </div>
      </div>
      ${st.twinEditOpen ? `<form class="dock-reg-box" id="v16TwinForm">
              <div class="dock-reg-head"><b>${t("\u66F4\u65B0 Twin \u8EAB\u4EFD", "Update Twin")}</b><button type="button" data-a="toggle-twin-edit">\u2715</button></div>
              <input id="v16TwinName" type="text" maxlength="32" value="${esc(st.twinNameDraft ?? twin.name)}" placeholder="sepera.twin" required />
              <div class="dock-risk-row">
                ${["conservative", "balanced", "growth"].map(
    (rk) => `<button type="button" data-a="twin-risk" data-v="${rk}" class="${(st.twinRiskDraft || twin.riskTier) === rk ? "active" : ""}">${riskLabels[rk]}</button>`
  ).join("")}
              </div>
              <button type="submit" class="solid dock-reg-submit">${t("\u4FDD\u5B58 Twin \u4FE1\u606F", "Save Twin")}</button>
            </form>` : ""}` : `
      <div class="dock-id-bar is-unreg">
        <div class="dock-id-left">
          <span class="twin-idle-dot"></span>
          <b class="dock-twin-name">${t("\u672A\u6CE8\u518C Twin", "Twin Not Registered")}</b>
        </div>
        <span class="dock-sim-tag">SIM \xB7 USD</span>
      </div>
      <form class="dock-reg-box ${st.twinPromptHighlight ? "is-highlight" : ""}" id="v16TwinForm">
        <div class="dock-reg-head">
          <b>${t("3 \u79D2\u6CE8\u518C\u4EA4\u6613 Twin", "Register Your Twin")}</b>
          <small>${t("\u6CE8\u518C\u540E\u5C55\u793A Twin \u540D\u79F0\u5E76\u89E3\u9501\u6258\u7BA1", "Unlock Twin identity & managed mode")}</small>
        </div>
        <button type="button" class="solid dock-reg-submit" data-a="twin-panel">${t("\u8FDE\u63A5\u6211\u7684 LokaChat \u5206\u8EAB", "Connect my LokaChat Twin")}</button>
        <input id="v16TwinName" type="text" maxlength="32" value="${esc(st.twinNameDraft)}" placeholder="${t("\u8F93\u5165 Twin \u540D\u79F0\uFF0C\u5982 alpha.twin", "Enter Twin name, e.g. alpha.twin")}" autocomplete="off" required />
        <div class="dock-risk-row">
          ${["conservative", "balanced", "growth"].map(
    (rk) => `<button type="button" data-a="twin-risk" data-v="${rk}" class="${st.twinRiskDraft === rk ? "active" : ""}">${riskLabels[rk]}</button>`
  ).join("")}
        </div>
        <button type="submit" class="solid dock-reg-submit">${t("\u6CE8\u518C\u5E76\u6FC0\u6D3B Twin", "Register & Activate Twin")}</button>
      </form>`, aiSig = computeAiAssetSignal(item, isZh, st.stressRatio, st.residualPct), targetProp = buildAgentTradeProposal(st, item), zoneBHtml = `
    <div class="dock-mode-tabs" role="tablist">
      <button type="button" data-a="exec-mode" data-v="managed" class="${isManaged ? "active" : ""}">
        <span>${t("\u6258\u7BA1", "Managed")}</span>
        ${twin ? '<em class="live-tag">AUTO</em>' : `<em class="lock-tag">${t("\u9700\u6CE8\u518C", "REG")}</em>`}
      </button>
      <button type="button" data-a="exec-mode" data-v="confirm" class="${isManaged ? "" : "active"}">
        <span>${t("\u786E\u8BA4", "Confirm")}</span>
      </button>
    </div>
    <div class="dock-ai-card" id="v17DockAiCard">
      <div class="dock-ai-head">
        <span class="v17-ai-tag is-${aiSig.tone}">\u2726 ${esc(twin ? twin.name : "Twin Agent")} \xB7 AI ${aiSig.score}/100</span>
        <button type="button" class="dock-ai-fill-btn" data-a="ai-fill-size">${t("\u6309\u4ED3\u4F4D\u8BA1\u7B97", "Position Size")}</button>
      </div>
      <div class="v21-guard-checks num">
        ${isGpu ? `<span class="dir-buy">\u2713 Loss Payee</span>
               <span class="dir-buy">\u2713 ${tel.activeNodes}/${tel.totalNodes} ${t("\u8282\u70B9\u5728\u7EBF", "Online")}</span>
               <span class="dir-buy">\u2713 ${t(`\u62B5\u62BC\u7387 ${tel.collateralRatioPct}%`, `LTV ${tel.collateralRatioPct}%`)}</span>` : `<span class="dir-buy">\u2713 ${t("\u9996\u635F\u7F13\u51B2 20%", "20% Buffer")}</span>
               <span class="${tel.haltDistancePct <= 10 ? "dir-sell" : "dir-buy"}">\u2713 ${t(`\u7194\u65AD\u7EBF -40% (+${tel.haltDistancePct}%)`, `Halt -40% (+${tel.haltDistancePct}%)`)}</span>
               <span class="dir-buy">\u2713 ${t(`\u9650\u989D ${fmtCompact(st.managedCapUsd)}`, `Cap ${fmtCompact(st.managedCapUsd)}`)}</span>`}
      </div>
      ${isManaged && twin ? `<div class="dock-agent-run-row">
              <button type="button" class="solid dock-agent-go" data-a="twin-auto-run">\u26A1 ${t("\u6388\u6743 Twin \u63D0\u4EA4 1 \u7B14\u4E70\u5355", "Authorize 1 Twin Buy")}</button>
              <button type="button" class="dock-kill-btn" data-a="kill-managed">\u25A0 ${t("\u6025\u505C", "STOP")}</button>
            </div>
            <div class="v18-dock-caps">
              <span>${t("\u5355\u7B14\u4E0A\u9650", "Cap")}</span>
              <div class="v18-cap-seg">
                ${[3e3, 5e3, 1e4].map((cap) => `<button type="button" data-a="agent-cap" data-v="${cap}" class="${st.managedCapUsd === cap ? "active" : ""}">${fmtCompact(cap)}</button>`).join("")}
              </div>
            </div>` : targetProp && quoteOf(item) !== "none" && !(paused && !isGpu) ? `<button type="button" class="solid dock-agent-go" data-a="approve-dock-proposal">\u2713 ${t(`\u6279\u51C6 Agent Buy ${money(targetProp.faceValue)} (${targetProp.estGainLabel})`, `Approve Agent Buy ${money(targetProp.faceValue)}`)}</button>` : ""}
    </div>`, tradable = !isGpu && item.engineListed, closed = tradable && item.engine.status !== "open", noQuote = tradable && quoteOf(item) === "none", needsQuote = noQuote && !(isBuy && mode === "limit"), blocked = !tradable || closed || needsQuote || st.engineBusy || !validAmt || isBuy && paused || isBuy && payUsd > st.balanceUsd || !isBuy && size > heldUnits, actorName = twin ? twin.name : "Agent", ctaLabel = tradable ? closed ? t("\u8FD9\u5BB6\u516C\u53F8\u5DF2\u505C\u6B62\u4EA4\u6613", "Trading has stopped for this company") : needsQuote ? t("\u5F15\u64CE\u6682\u65E0\u62A5\u4EF7", "No engine quote yet") : st.engineBusy ? t("\u6B63\u5728\u63D0\u4EA4\u2026", "Submitting\u2026") : validAmt ? isBuy && paused ? t("\u6807\u7684\u5DF2\u89E6\u53D1 -40% \u81EA\u52A8\u505C\u76D8", "Market Halted (-40%)") : isBuy && payUsd > st.balanceUsd ? t("\u6A21\u62DF\u4F59\u989D\u4E0D\u8DB3\uFF08\u70B9\u51FB\u9876\u90E8 +\u52A0\u8D44\uFF09", "Insufficient balance (+Add)") : !isBuy && size > heldUnits ? t("\u5F53\u524D\u6807\u7684\u6301\u4ED3\u4E0D\u8DB3", "Insufficient position") : st.review ? `${t("\u786E\u8BA4\u6388\u6743", "Confirm")} ${actorName} ${isBuy ? "Buy" : "Sell"} ${money(isBuy ? payUsd : exitUsd)} \u2192` : mode === "limit" && !isGpu && isBuy ? `${t("\u6388\u6743\u9650\u4EF7\u4E70\u5165", "Authorize Limit Buy")} \xB7 ${money(payUsd)}` : `${t("\u6388\u6743", "Authorize")} ${actorName} ${isBuy ? "Buy" : "Sell"} \xB7 ${money(isBuy ? payUsd : exitUsd)}` : t("\u8BF7\u8F93\u5165 $1,000 \u6574\u6570\u500D", "Use $1,000 increments") : t("\u8BE5\u6807\u7684\u8FD8\u6CA1\u63A5\u5165\u4EA4\u6613\u5F15\u64CE", "Not on the trading engine yet"), maxBuyUnits = isGpu ? Math.floor(st.balanceUsd / 1e3) * 1e3 : pr && pr.buyPer1000 > 0 ? Math.floor(st.balanceUsd / pr.buyPer1000) * 1e3 : 0, poolDepthBase = isGpu ? Math.max(5e4, Math.round(item.facilityUsd * (item.filledPct / 100))) : Math.max(5e4, pr?.U || 1e5), rawSlipPct = Number(clamp(size / poolDepthBase * 2.4 + 0.14, 0.14, 3.8).toFixed(2)), useA2a = st.useA2aRoute !== !1, estSlipPct = useA2a ? Number(clamp(rawSlipPct * 0.42, 0.04, 1.4).toFixed(2)) : rawSlipPct, rfqSplitPct = st.execAlgo === "dark_rfq" ? 75 : st.execAlgo === "iceberg" ? 50 : 35, bookSplitPct = 100 - rfqSplitPct, a2aSavedUsd = useA2a ? Math.max(6, Math.round(size * (rawSlipPct - estSlipPct) / 100)) : 0, pctBase = isBuy ? maxBuyUnits : heldUnits, zoneCHtml = `
    <div class="dock-ticket">
      <div class="dock-target-head">
        <div class="dock-target-id">
          ${renderMark(item)}
          <div>
            <b>${esc(isGpu ? isZh ? item.nameZh : item.nameEn : item.name)}</b>
            <small>${esc(isGpu ? mode === "profit_share" ? t("\u5229\u6DA6\u5206\u6210 70%", "Profit-Share 70%") : t(`\u56FA\u5B9A\u6708\u79DF ${item.tenorMonths}\u671F`, `Fixed Lease ${item.tenorMonths}m`) : item.sub)}</small>
          </div>
        </div>
        <div class="dock-target-px">
          <b class="num">${isGpu ? `${proj.estAprPct}%` : noQuote ? t("\u6682\u65E0\u62A5\u4EF7", "No quote") : px(isBuy ? pr.buyPer1000 : pr.sellPer1000)}</b>
          <small>${isGpu ? "EST. APR" : tradable ? isBuy ? "BUY/$1K" : "SELL/$1K" : t("\u4F30\u7B97\u4EF7\uFF0C\u4E0D\u53EF\u4EA4\u6613", "ESTIMATE")}</small>
        </div>
      </div>

      <div class="dock-section-lbl">${t("\u8D2D\u4E70\u4FE1\u606F", "ORDER TICKET")}</div>

      <div class="dock-bs-seg">
        <button type="button" data-a="side" data-v="buy" class="${isBuy ? "is-buy-active" : ""}">Buy</button>
        <button type="button" data-a="side" data-v="sell" class="${isBuy ? "" : "is-sell-active"}">Sell</button>
      </div>

      ${isGpu ? `<div class="dock-sub-seg">
              <button type="button" data-a="cmode" data-v="profit_share" class="${mode === "profit_share" ? "active" : ""}">${t("\u5229\u6DA6\u5206\u6210 70%", "Profit-Share 70%")}</button>
              <button type="button" data-a="cmode" data-v="lease" class="${mode === "lease" ? "active" : ""}">${t(`\u56FA\u5B9A\u6708\u79DF ${item.tenorMonths}\u671F`, `Fixed Lease ${item.tenorMonths}m`)}</button>
            </div>` : isBuy ? `<div class="dock-sub-seg">
                <button type="button" data-a="otype" data-v="market" class="${mode === "market" ? "active" : ""}">${t("\u5E02\u4EF7 \xB7 \u6BCF\u65E5\u64AE\u5408", "Market \xB7 Daily Auction")}</button>
                <button type="button" data-a="otype" data-v="limit" class="${mode === "limit" ? "active" : ""}">${t("\u9650\u4EF7\u59D4\u6258", "Limit Order")}</button>
              </div>` : ""}

      ${!isGpu && mode === "limit" && isBuy ? `<div class="dock-limit-row">
              <span>${t("\u6700\u9AD8\u4E70\u4EF7 (Buy / $1K \u2264)", "Highest price (Buy / $1K \u2264)")}</span>
              <input id="v16LimitInput" type="number" min="500" max="995" step="5" value="${esc(st.limitDraft ?? String(st.limitBuyPer1000))}" />
            </div>` : ""}

      <div class="dock-amt-well">
        <div class="dock-amt-head">
          <span>${isGpu ? t("\u8BA4\u8D2D\u672C\u91D1 (USD)", "PRINCIPAL (USD)") : t("\u59D4\u6258\u9762\u503C (USD)", "FACE VALUE (USD)")}</span>
          <span class="num">${t("\u5DF2\u6301", "Held")}: ${money(heldUnits)}</span>
        </div>
        <div class="dock-amt-input-row">
          <span class="dock-cur">$</span>
          <input id="v16AmountInput" type="number" min="1000" step="1000" value="${esc(st.amountDraft ?? String(st.amount))}" />
        </div>
      </div>

      <div class="dock-quick-grid">
        ${[1e3, 5e3, 1e4, 25e3].map((v) => `<button type="button" data-a="size" data-v="${v}" class="${Number(st.amount) === v ? "active" : ""}">${fmtCompact(v)}</button>`).join("")}
      </div>

      <div class="dock-pct-row" role="group" aria-label="${t("\u6309\u53EF\u7528\u4F59\u989D\u6BD4\u4F8B\u586B\u5165", "Fill by available balance percentage")}">
        ${[25, 50, 75, 100].map((pVal) => {
    let targetVal = Math.max(1e3, Math.floor(pctBase * pVal / 100 / 1e3) * 1e3), isAct = pctBase >= 1e3 && Number(st.amount) === targetVal;
    return `<button type="button" data-a="size-pct" data-v="${pVal}" class="${isAct ? "active" : ""}">${pVal}%</button>`;
  }).join("")}
      </div>

      ${isGpu ? `
      <div class="v21-algo-row" role="group" aria-label="${t("\u6267\u884C\u7B97\u6CD5", "Execution Algorithm")}">
        <button type="button" data-a="exec-algo" data-v="optimal" class="${(st.execAlgo || "optimal") === "optimal" ? "active" : ""}">${t("\u5E02\u4EF7\u4F18\u5148", "Best Ask")}</button>
        <button type="button" data-a="exec-algo" data-v="iceberg" class="${st.execAlgo === "iceberg" ? "active" : ""}">${t("\u51B0\u5C71\u62C6\u5355", "Iceberg")}</button>
        <button type="button" data-a="exec-algo" data-v="dark_rfq" class="${st.execAlgo === "dark_rfq" ? "active" : ""}">${t("RFQ \u8BE2\u4EF7", "RFQ")}</button>
      </div>

      <div class="v21-route-box">
        <div class="v21-route-head">
          <span>${t(`\u667A\u80FD\u8DEF\u7531 SOR (${bookSplitPct}% Order Book + ${rfqSplitPct}% RFQ)`, `SOR (${bookSplitPct}% Book + ${rfqSplitPct}% RFQ)`)}</span>
          <b class="num dir-buy">${useA2a ? `${t("\u7701", "Save")} ${money(a2aSavedUsd)} (-${tel.rfqDiscountBps}bps)` : t("\u5DF2\u5173", "OFF")}</b>
        </div>
        <div class="v21-route-bar"><i class="rb-book" style="width:${bookSplitPct}%"></i><i class="rb-rfq" style="width:${rfqSplitPct}%"></i></div>
      </div>` : ""}

      <div class="dock-receipt" id="v16DockReceipt">
        <div class="kv">
          <span>${isBuy ? t("\u6700\u5927\u53EF\u4E70 / \u53EF\u7528", "Max Buy / Avail") : t("\u6700\u5927\u53EF\u5356\u6301\u4ED3", "Max Sellable")}</span>
          <strong class="num">${isBuy ? `${needsQuote ? "\u2014" : money(maxBuyUnits)} \xB7 ${money(st.balanceUsd)}` : money(heldUnits)}</strong>
        </div>
        <div class="kv">
          <span>${isGpu ? t("\u9884\u4F30\u6ED1\u70B9 / \u8DEF\u7531", "Est. Slippage / Route") : t("\u6210\u4EA4\u65B9\u5F0F", "Execution")}</span>
          <strong class="num">${isGpu ? useA2a ? `<em class="v21-muted-strike">${rawSlipPct}%</em> \u2192 <b class="dir-buy">${estSlipPct}%</b> \xB7 SOR` : `${estSlipPct}% \xB7 Book` : mode === "limit" && isBuy ? t("\u6BCF\u65E5\u64AE\u5408 \xB7 \u4E0D\u8D85\u8FC7\u9650\u4EF7", "Daily auction \xB7 up to your limit") : t("\u6BCF\u65E5\u64AE\u5408 \xB7 \u6700\u591A\u504F\u79BB\u62A5\u4EF7 2%", "Daily auction \xB7 within 2% of quote")}</strong>
        </div>
        ${!isGpu && !isBuy ? `<div class="kv">
                <span>${t("\u5F53\u524D Sell / $1K \u62A5\u4EF7", "Current Sell / $1K")}</span>
                <strong class="num">${noQuote ? t("\u6682\u65E0\u62A5\u4EF7", "No quote") : px(pr.sellPer1000)}</strong>
              </div>
              <div class="kv">
                <span>${t("\u4E8C\u7EA7\u9000\u51FA\u4EF7\u5DEE\u6298\u8BA9", "Secondary Spread")}</span>
                <strong class="num">${noQuote ? "\u2014" : `${item.spreadPct}%`}</strong>
              </div>
              <div class="kv">
                <span>${t("\u5356\u7ED9\u5E95\u6C60\u7684\u90E8\u5206", "Part sold to the pool")}</span>
                <strong>${t("\u6682\u6263 15%\uFF0C\u7EA6 45 \u5929\u540E\u5230\u8D26", "15% held for about 45 days")}</strong>
              </div>${st.heldBackUsd ? `
              <div class="kv">
                <span>${t("\u8FD9\u5BB6\u516C\u53F8\u76EE\u524D\u6682\u6263", "Held now for this company")}</span>
                <strong class="num">${money(st.heldBackUsd, 2)}</strong>
              </div>` : ""}` : `<div class="kv">
                <span>${isGpu ? mode === "profit_share" ? t("\u9884\u8BA1\u6BCF\u5B63\u5206\u7EA2 (70%)", "Est. Quarterly Dist") : t("\u9884\u8BA1\u6BCF\u6708\u79DF\u91D1", "Monthly Lease") : t("\u5230\u671F\u51C0\u6536\u76CA", "Projected Net Gain")}</span>
                <strong class="num dir-buy">${validAmt && !needsQuote ? isGpu ? money(mode === "profit_share" ? proj.quarterlyPayoutUsd : proj.monthlyPayoutUsd) : `+${money(Math.max(0, size - payUsd))}` : "\u2014"}</strong>
              </div>
              <div class="kv">
                <span>${isGpu ? mode === "profit_share" ? t(`\u671F\u672B\u6B8B\u503C\u56DE\u6536 (${st.residualPct}%)`, `Exit Payout (${st.residualPct}%)`) : t(`${item.tenorMonths} \u671F\u603B\u56DE\u6B3E`, `${item.tenorMonths}m Total`) : t("20% \u9996\u635F\u96F6\u4E8F\u4FDD\u62A4", "20% First-Loss Buffer")}</span>
                <strong class="num">${validAmt ? isGpu ? money(mode === "profit_share" ? proj.exitSettlementUsd : proj.totalCashbackUsd) : t("\u5DF2\u542F\u7528", "Active") : "\u2014"}</strong>
              </div>`}
        <div class="kv is-total">
          <span>${isBuy ? t("\u9700\u652F\u4ED8 (USD)", "Pay Total (USD)") : t("\u9884\u8BA1\u5356\u51FA\u56DE\u6536 (USD)", "Est. Exit Proceeds")}</span>
          <strong class="num">${validAmt && !needsQuote ? money(isBuy ? payUsd : exitUsd) : "\u2014"}</strong>
        </div>
      </div>

      <button type="button" id="v16DockCta" class="solid dock-cta ${st.review ? isBuy ? "is-review-buy" : "is-review-sell" : ""}" data-a="submit-order" ${blocked ? "disabled" : ""}>
        ${ctaLabel}
      </button>
      ${st.notice ? `<div class="dock-notice is-${st.noticeTone}" role="status">${esc(st.notice)}</div>` : ""}
    </div>`, posList = st.positions || [], ordList = st.openOrders || [], fillList = st.fills || [], ledgerBody = "";
  st.ledgerTab === "orders" ? ledgerBody = ordList.length ? ordList.map(
    (o) => `
          <div class="dock-ledger-row">
            <div>
              <b>${esc(o.assetName)}</b>
              <small class="num">${esc(o.ruleLabel || `Buy \u2264 $${o.triggerPer1000}`)} \xB7 ${money(o.faceValue)}</small>
            </div>
            <button type="button" class="dock-row-btn" data-a="cancel-order" data-v="${esc(o.id)}">${t("\u64A4\u5355", "Cancel")}</button>
          </div>`
  ).join("") : `<div class="dock-ledger-empty">${t("\u6682\u65E0\u59D4\u6258", "No open orders")}</div>` : st.ledgerTab === "fills" ? ledgerBody = fillList.length ? fillList.slice(0, 6).map(
    (f) => `
          <div class="dock-ledger-row">
            <div>
              <b><span class="v16-side-tag ${f.side === "buy" ? "is-buy" : "is-sell"}">${f.side === "buy" ? "Buy" : "Sell"}</span> ${esc(f.assetName)}</b>
              <small class="num">${esc(f.ts)} \xB7 ${esc(f.priceLabel)}${f.partial ? t(" \xB7 \u90E8\u5206\u6210\u4EA4", " \xB7 partial") : ""} \xB7 ${esc(f.actor)}</small>
            </div>
            <strong class="num">${money(f.notionalUsd, 2)}${f.heldUsd ? `<br><small>${heldText(f, t)}</small>` : ""}</strong>
          </div>`
  ).join("") : `<div class="dock-ledger-empty">${t("\u6682\u65E0\u6A21\u62DF\u6210\u4EA4\u8BB0\u5F55", "No simulated fills yet")}</div>` : ledgerBody = posList.length ? posList.map(
    (p) => `
          <div class="dock-ledger-row">
            <a href="${esc(p.href)}" class="dock-pos-link">
              <b>${esc(p.name)}</b>
              <small>${esc(p.tag)} \xB7 <span class="num">${money(p.units)}</span></small>
            </a>
            <button type="button" class="dock-row-btn is-sell" data-a="quick-sell" data-v="${esc(p.key)}">Sell</button>
          </div>`
  ).join("") : `<div class="dock-ledger-empty">${t("\u6682\u65E0\u6301\u4ED3 \xB7 \u5B8C\u6210\u9996\u7B14 Buy \u540E\u5728\u6B64\u7BA1\u7406\u4E0E\u4E00\u952E Sell", "No positions yet")}</div>`;
  let zoneDHtml = `
    <div class="dock-ledger">
      <div class="dock-ledger-tabs">
        <button type="button" data-a="ledger-tab" data-v="positions" class="${st.ledgerTab === "positions" ? "active" : ""}">${t("\u6301\u4ED3", "Positions")} <em>${posList.length}</em></button>
        <button type="button" data-a="ledger-tab" data-v="orders" class="${st.ledgerTab === "orders" ? "active" : ""}">${t("\u59D4\u6258", "Orders")} <em>${ordList.length}</em></button>
        <button type="button" data-a="ledger-tab" data-v="fills" class="${st.ledgerTab === "fills" ? "active" : ""}">${t("\u6210\u4EA4", "Fills")} <em>${fillList.length}</em></button>
      </div>
      <div class="dock-ledger-body">${ledgerBody}</div>
    </div>`;
  return `
    <aside class="v16-dock" aria-label="Twin Execution Dock">
      ${zoneAHtml}
      ${zoneBHtml}
      ${zoneCHtml}
      ${omitZoneD ? "" : zoneDHtml}
    </aside>`;
}
function renderMcpLandingPage(st) {
  let isZh = st.lang === "zh", t = (zh, en) => isZh ? zh : en, snippet = buildV16McpSnippet(st), hosts = [
    ["lokachat", isZh ? "LokaChat \u5206\u8EAB" : "LokaChat Twin"],
    ["codex", "Codex"],
    ["claude", "Claude"],
    ["telegram", "Telegram"],
    ["dev", isZh ? "\u5916\u90E8\u5F00\u53D1\u8005 SDK" : "Developer SDK"]
  ];
  return `
    <a class="v16-back" href="#cash" data-nav="cash">${ICON_BACK}<span>${t("\u8FD4\u56DE\u4EA4\u6613\u5E02\u573A", "Back to Markets")}</span></a>

    <div class="v16-page-head">
      <div>
        <div class="v16-eyebrow">LOKA &nbsp;/&nbsp; MODEL CONTEXT PROTOCOL PLUGIN</div>
        <h1>${t("Loka MCP \u63D2\u4EF6\u4E2D\u5FC3", "Loka MCP Plugin Hub")}</h1>
        <p class="v16-mcp-lead">
          ${t(
    "MCP \u662F\u628A Loka \u7684\u300C\u73B0\u91D1\u6D41\u4EA4\u6613 + \u6570\u636E\u4E2D\u5FC3 / \u7B97\u529B\u501F\u8D37\u300D\u62A5\u4EF7\u3001\u538B\u529B\u6D4B\u8BD5\u4E0E Buy / Sell \u80FD\u529B\u5C01\u88C5\u6210\u7684\u72EC\u7ACB\u6807\u51C6\u63D2\u4EF6\u2014\u2014\u76F4\u63A5\u5B89\u88C5\u8FDB LokaChat \u5206\u8EAB\u3001Codex\u3001Claude\u3001Telegram \u6216\u5916\u90E8\u5F00\u53D1\u8005 Agent \u4E2D\u8C03\u7528\u3002",
    "Loka MCP packages Cashflow Trading and Data Center / GPU Compute Debt quoting, stress-testing, and Buy/Sell execution into a standalone plugin for LokaChat Twins, Codex, Claude, Telegram, and custom developer agents."
  )}
        </p>
      </div>
      <span class="v16-sim-pill">MCP v1 \xB7 @loka/mcp-server</span>
    </div>

    <div class="v16-mcp-grid">
      <section class="v16-section-card">
        <div class="v16-eyebrow">STEP 01 \xB7 ${t("\u9009\u62E9\u5BBF\u4E3B\u4E00\u952E\u642D\u5EFA", "CHOOSE HOST & INSTALL")}</div>
        <h2>${t("\u590D\u5236\u914D\u7F6E\u5373\u523B\u6302\u8F7D", "Copy Config to Mount")}</h2>
        <div class="v16-host-tabs">
          ${hosts.map(([id, lbl]) => `<button type="button" data-a="mcp-host" data-v="${id}" class="${st.mcpHost === id ? "active" : ""}">${lbl}</button>`).join("")}
        </div>
        <pre class="v16-code-block"><code>${esc(snippet)}</code></pre>
        <div class="v16-code-actions">
          <button type="button" class="solid" data-a="mcp-copy">${st.mcpCopied ? t("\u2713 \u5DF2\u590D\u5236\u914D\u7F6E", "\u2713 Copied") : t("\u590D\u5236\u5B89\u88C5\u914D\u7F6E", "Copy Config")}</button>
          <span class="v16-micro-note">${t("\u65E0\u79C1\u94A5\u6258\u7BA1 \xB7 \u6700\u5C0F\u6743\u9650 Scoped Key", "Non-custodial \xB7 Scoped Policy Key")}</span>
        </div>
      </section>

      <section class="v16-section-card">
        <div class="v16-eyebrow">STEP 02 \xB7 ${t("\u7B56\u7565\u62A4\u680F\u914D\u7F6E", "POLICY GUARDRAILS")}</div>
        <h2>${t("\u5B9E\u65F6\u540C\u6B65\u81F3\u63D2\u4EF6\u914D\u7F6E", "Live Policy Sync")}</h2>
        <div class="v16-policy-form">
          <div class="v16-policy-row">
            <span>${t("\u5355\u7B14\u4EA4\u6613\u786C\u4E0A\u9650 (USD)", "Max Single Order (USD)")}</span>
            <div class="v16-quick-inline">
              ${[5e3, 1e4, 25e3, 5e4].map((v) => `<button type="button" data-a="mcp-cap" data-v="${v}" class="${st.mcpMaxTxUsd === v ? "active" : ""}">${fmtCompact(v)}</button>`).join("")}
            </div>
          </div>
          <label class="v16-check-row">
            <input type="checkbox" data-a="mcp-toggle-cf" ${st.mcpAllowCashflow ? "checked" : ""} />
            <span>${t("\u5141\u8BB8\u8BBF\u95EE\u300C\u73B0\u91D1\u6D41\u4EA4\u6613\u300D\u6C60\uFF08Buy / Sell \u4E0E P = q\u1D57 \u62A5\u4EF7\uFF09", "Allow Cashflow Trading pools (Buy / Sell & P = q^t quotes)")}</span>
          </label>
          <label class="v16-check-row">
            <input type="checkbox" data-a="mcp-toggle-gpu" ${st.mcpAllowCompute ? "checked" : ""} />
            <span>${t("\u5141\u8BB8\u8BBF\u95EE\u300C\u6570\u636E\u4E2D\u5FC3 / \u7B97\u529B\u501F\u8D37\u300D\u6C60\uFF08\u5229\u6DA6\u5206\u6210\u4E0E 36 \u671F\u79DF\u8D41\uFF09", "Allow Data Center / GPU Compute Debt pools")}</span>
          </label>
          <label class="v16-check-row">
            <input type="checkbox" data-a="mcp-toggle-cb" ${st.mcpAutoCircuit ? "checked" : ""} />
            <span>${t("\u6807\u7684\u89E6\u53D1 -40% \u7194\u65AD\u7EBF\u65F6\u81EA\u52A8\u64A4\u5355\u5E76\u6682\u505C\u65B0\u589E Buy", "Auto-cancel & pause Buy when -40% circuit breaker triggers")}</span>
          </label>
        </div>

        <div class="v16-mcp-sandbox-head">
          <div>
            <div class="v16-eyebrow">STEP 03 \xB7 ${t("1 \u952E\u6C99\u76D2\u8BD5\u8DD1", "1-CLICK SANDBOX TEST")}</div>
            <small>${t("\u96F6\u771F\u5B9E\u8D44\u91D1 \xB7 \u9A8C\u8BC1 MCP \u5DE5\u5177\u94FE\u62A5\u4EF7\u4E0E\u98CE\u63A7\u62A4\u680F", "Zero real funds \xB7 Verify quote & guardrails trace")}</small>
          </div>
          <button type="button" class="solid" data-a="mcp-test">\u25B6 ${t("\u8FD0\u884C\u6C99\u76D2\u8BD5\u8DD1", "Run Sandbox Test")}</button>
        </div>
        <pre class="v16-code-block is-terminal"><code>${esc(
    st.mcpSandboxOutput || (isZh ? "// \u70B9\u51FB\u300C\u8FD0\u884C\u6C99\u76D2\u8BD5\u8DD1\u300D\u9A8C\u8BC1 list_markets \u2192 quote_pricing \u2192 simulate_compute_structure \u2192 policy_check \u5B8C\u6574\u94FE\u8DEF" : '// Click "Run Sandbox Test" to verify list_markets -> quote_pricing -> simulate_compute_structure -> policy_check')
  )}</code></pre>
      </section>
    </div>

    <section class="v16-section-card" style="margin-top:20px;">
      <div class="v16-eyebrow">STANDARD MCP TOOLS</div>
      <h2>${t("\u6807\u51C6\u5DE5\u5177\u63A5\u53E3\u6E05\u5355", "Exposed MCP Tool Contracts")}</h2>
      <div class="v16-tools-table">
        <div class="v16-wf-tr is-head">
          <span>Tool</span>
          <span>${t("\u6743\u9650\u7EA7\u522B", "Scope")}</span>
          <span>${t("\u6838\u5FC3\u80FD\u529B", "Capability")}</span>
          <span>${t("\u9002\u7528\u5E02\u573A", "Markets")}</span>
        </div>
        <div class="v16-wf-tr"><b class="num">list_markets</b><span>read_only</span><span>${t("\u62C9\u53D6\u6392\u884C\u699C\u3001\u6838\u9A8C\u6708\u6536\u3001\u7B97\u529B\u89C4\u6A21\u4E0E\u52DF\u96C6\u8FDB\u5EA6", "Fetch leaderboards, MRR, GPU fleet & fill status")}</span><span>Cashflow \xB7 GPU</span></div>
        <div class="v16-wf-tr"><b class="num">quote_pricing</b><span>read_only</span><span>${t("\u6309 P = q\u1D57 \u5B9E\u65F6\u8BA1\u7B97 Buy/$1K\u3001Sell/$1K \u4E0E 20% \u9996\u635F", "Compute P = q^t Buy/$1K, Sell/$1K & 20% buffer")}</span><span>Cashflow</span></div>
        <div class="v16-wf-tr"><b class="num">simulate_compute_structure</b><span>read_only</span><span>${t("\u6D4B\u7B97 70% \u5229\u6DA6\u5206\u6210 + 30%/70% \u6B8B\u503C\u9000\u51FA\u6216 36 \u671F\u6708\u79DF", "Project 70% profit-share + residual exit or 36m lease")}</span><span>GPU Debt</span></div>
        <div class="v16-wf-tr"><b class="num">place_order</b><span>trade_enabled</span><span>${t("\u5728\u5355\u7B14\u9650\u989D\u4E0E -40% \u7194\u65AD\u62A4\u680F\u5185\u6267\u884C Buy / Sell", "Execute Buy / Sell inside policy caps & halt guards")}</span><span>Cashflow \xB7 GPU</span></div>
      </div>
    </section>`;
}
function renderV16App(st) {
  let isZh = st.lang === "zh", t = (zh, en) => isZh ? zh : en, mainHtml = "";
  if (st.tab === "mcp")
    mainHtml = renderMcpLandingPage(st);
  else if (st.selectedId) {
    let resolved = resolveActiveAsset(st);
    resolved ? mainHtml = renderTradingTerminalPage(st, resolved) : mainHtml = st.tab === "gpu" ? renderComputeLeaderboardPage(st) : renderCashflowLeaderboardPage(st);
  } else st.tab === "gpu" ? mainHtml = renderComputeLeaderboardPage(st) : mainHtml = renderCashflowLeaderboardPage(st);
  return `
    ${renderTopbar(st)}
    <main class="frame v16-main">${mainHtml}</main>
    <footer class="v16-footer">
      <div class="frame v16-footer-inner">
        <span>LOKA \xB7 ${t("\u73B0\u91D1\u6D41\u4EA4\u6613\u4E0E\u6570\u636E\u4E2D\u5FC3 / \u7B97\u529B\u501F\u8D37\u4EA4\u6613\u6240 \xB7 \u5F53\u524D\u4E3A\u4EA4\u4E92\u6A21\u62DF\u73AF\u5883", "Cashflow & Data Center GPU Debt Exchange \xB7 Interactive Simulation")}</span>
        <span>${t("\u7EAF\u9ED1\u767D\u53CC\u4E3B\u9898 \xB7 Buy / Sell \u5B9E\u65F6\u6D4B\u7B97 \xB7 MCP \u63D2\u4EF6\u5F00\u653E\u63A5\u5165", "Monochrome Dual-Theme \xB7 Instant Buy / Sell \xB7 Open MCP Plugin")}</span>
      </div>
    </footer>`;
}
if (typeof window < "u" && typeof document < "u") {
  let root = document.querySelector("#match-root");
  if (root) {
    let pushAgentLog = function(stage, textZh, textEn) {
      state.agentLog.unshift({ ts: nowClock(), stage, textZh, textEn }), state.agentLog.length > 24 && (state.agentLog.length = 24);
    }, stopAgentLoop = function() {
      agentTimer && (clearInterval(agentTimer), agentTimer = null), state.agentRunning = !1;
    }, say = function(text, tone = "info") {
      state.notice = text, state.noticeTone = tone;
    }, readyToTrade = function(listed) {
      let isZh = state.lang === "zh";
      return state.engineBusy ? !1 : listed ? state.account?.user_id ? getEffectiveTwin(state) ? !0 : (state.twinPromptHighlight = !0, say(isZh ? "\u8BF7\u5148\u6CE8\u518C Twin \u518D\u4EA4\u6613" : "Register your Twin first", "warn"), draw(state.selectedId ? "v16TwinName" : "v17HomeTwinName"), !1) : (say(isZh ? "\u8BF7\u5148\u767B\u5F55\u518D\u4EA4\u6613" : "Sign in to trade", "warn"), draw(), window.LokaAccount?.open(), !1) : (say(isZh ? "\u8BE5\u6807\u7684\u8FD8\u6CA1\u63A5\u5165\u4EA4\u6613\u5F15\u64CE" : "This asset is not on the trading engine yet", "warn"), draw(), !1);
    }, submitOrder = function({ assetId, assetName, side, face, limitPer1000 = null }) {
      let isZh = state.lang === "zh";
      return withEngine(
        () => engine.placeOrder({ assetId, side, face, limitPer1000 }),
        () => {
          state.ledgerTab = "orders", state.bottomTab = "orders", say(
            isZh ? `\u2713 \u5DF2\u63D0\u4EA4 ${side === "buy" ? "Buy" : "Sell"} ${assetName} ${money(face)}\uFF0C\u7B49\u5F85\u6BCF\u65E5\u64AE\u5408\uFF0C\u73B0\u5728\u8FD8\u6CA1\u6709\u6210\u4EA4` : `\u2713 ${side === "buy" ? "Buy" : "Sell"} ${assetName} ${money(face)} submitted. It waits for the daily auction and is not filled yet.`,
            "ok"
          );
        }
      );
    }, runAgentTick = function(forceManualStep = !1) {
      let twin = getEffectiveTwin(state);
      if (!twin) {
        stopAgentLoop(), state.twinPromptHighlight = !0, state.notice = state.lang === "zh" ? "\u8BF7\u5148\u8F93\u5165\u540D\u79F0\u6FC0\u6D3B\u4F60\u7684\u4EA4\u6613 Twin" : "Activate your Twin first", state.noticeTone = "warn", draw(state.selectedId ? "v16TwinName" : "v17HomeTwinName");
        return;
      }
      if (!forceManualStep && state.agentSessionFills >= 5) {
        stopAgentLoop(), pushAgentLog("GUARD", `${twin.name} \u5DF2\u8FBE\u5355\u8F6E\u81EA\u52A8\u4EA4\u6613\u5B89\u5168\u4E0A\u9650 (5 \u7B14)\uFF0C\u81EA\u52A8\u505C\u6CCA\u7B49\u5F85\u590D\u6838`, `${twin.name} hit 5-trade safety cap and paused`), state.notice = state.lang === "zh" ? `\u25A0 ${twin.name} \u5DF2\u5B8C\u6210\u672C\u8F6E 5 \u7B14\u81EA\u52A8\u4EA4\u6613\u5E76\u5B89\u5168\u505C\u6CCA` : `\u25A0 ${twin.name} completed 5 auto-trades safely`, state.noticeTone = "info", draw();
        return;
      }
      let prop = buildAgentTradeProposal(state);
      prop && (state.agentCycleCount += 1, pushAgentLog(
        "A2A",
        `${twin.name} \u2194 ${prop.counterparty} \xB7 \u8BE2\u4EF7 ${prop.priceLabel}\uFF0C${prop.reason}`,
        `${twin.name} \u2194 ${prop.counterparty} \xB7 Quote ${prop.priceLabel}, ${prop.reason}`
      ), state.pendingProposal = prop, state.notice = state.lang === "zh" ? `\u2726 ${twin.name} \u53D1\u73B0\u673A\u4F1A\uFF1ABuy ${prop.assetName}\uFF08${prop.estGainLabel}\uFF09\uFF0C\u8BF7\u70B9\u51FB\u53F3\u4FA7\u300C\u6279\u51C6\u7531 Agent \u6210\u4EA4\u300D` : `\u2726 ${twin.name} proposed Buy ${prop.assetName} \u2014 click Approve`, state.noticeTone = "info", draw());
    }, startAgentLoop = function() {
      if (!getEffectiveTwin(state)) {
        state.twinPromptHighlight = !0, state.notice = state.lang === "zh" ? "\u542F\u52A8 Agent \u81EA\u52A8\u4EA4\u6613\u524D\uFF0C\u8BF7\u5148 3 \u79D2\u547D\u540D\u6FC0\u6D3B Twin" : "Activate your Twin first", state.noticeTone = "warn", draw(state.selectedId ? "v16TwinName" : "v17HomeTwinName");
        return;
      }
      say(state.lang === "zh" ? "\u81EA\u52A8\u8FDE\u7EED\u4EA4\u6613\u8FD8\u6CA1\u63A5\u5165\u5F15\u64CE\uFF0C\u6BCF\u7B14\u59D4\u6258\u90FD\u9700\u8981\u4F60\u786E\u8BA4" : "Continuous auto-trading is not connected. Each order needs your approval.", "warn"), draw();
    }, parseHash = function() {
      let raw = (location.hash || "").replace(/^#/, ""), [sec, id] = raw.split("/"), tab = sec === "gpu" || sec === "mcp" ? sec : "cash", selectedId = "";
      if (id)
        try {
          selectedId = decodeURIComponent(id);
        } catch {
          selectedId = id;
        }
      return { tab, selectedId };
    }, currentAsset = function() {
      return resolveActiveAsset(state);
    }, applyDocAttrs = function() {
      document.documentElement.dataset.theme = state.theme, document.documentElement.lang = state.lang === "en" ? "en" : "zh-CN";
    }, draw = function(preserveInputId = null) {
      engine.syncBalance(), applyDocAttrs();
      let activeId = preserveInputId || document.activeElement?.id, selStart = document.activeElement?.selectionStart ?? null;
      if (root.innerHTML = renderV16App(state), twinPanel.update(), activeId && ["v16TwinName", "v16ManagedCmd"].includes(activeId)) {
        let el2 = document.getElementById(activeId);
        if (el2 && (el2.focus(), selStart !== null && el2.type === "text"))
          try {
            el2.setSelectionRange(selStart, selStart);
          } catch {
          }
      }
    }, patchSelectors = function(selectors) {
      let tmp = document.createElement("div");
      tmp.innerHTML = renderV16App(state);
      for (let sel of selectors) {
        let next = tmp.querySelector(sel), prev = root.querySelector(sel);
        next && prev && prev.replaceWith(next);
      }
    }, syncFromHash = function(resetView = !0) {
      let prevTab = state.tab, { tab, selectedId } = parseHash();
      if (state.tab = tab, state.selectedId = selectedId, prevTab !== tab && (state.query = "", state.sort = "value", state.desc = !0, state.twinEditOpen = !1, state.selectedFleetCell = 0), resetView) {
        if (state.review = !1, state.notice = "", state.stressRatio = 1, state.cashTab = "curve", state.chartMode = "kline", state.tf = "1H", state.bottomTab = "flow", state.side = "buy", state.orderType = "market", tab === "gpu" && selectedId) {
          let pool = buildComputeRows().find((p) => p.id === selectedId);
          pool && (state.computeMode = pool.defaultMode || "profit_share"), state.residualPct = 50, state.amount = 1e4, state.amountDraft = "10000";
        } else if (tab === "cash" && selectedId) {
          let asset = buildCashflowRows(state.projects).find((p) => p.id === selectedId);
          asset && (state.limitBuyPer1000 = Math.max(550, Math.round(asset.buyPer1000) - 20), state.limitDraft = String(state.limitBuyPer1000)), state.amount = 5e3, state.amountDraft = "5000";
        }
        if (state.pendingIntent) {
          let pi = state.pendingIntent;
          state.pendingIntent = null, pi.side && (state.side = pi.side), pi.mode && tab === "gpu" && (state.computeMode = pi.mode), Number.isFinite(pi.amount) && pi.amount >= 1e3 && (state.amount = pi.amount, state.amountDraft = String(pi.amount));
        }
      }
      draw(), window.scrollTo(0, 0);
    }, executeOrder = function() {
      let isZh = state.lang === "zh", item = currentAsset();
      if (!item) return;
      let isGpu = !!item.gpu;
      if (!readyToTrade(!isGpu && item.engineListed)) return;
      if (quoteOf(item) === "none" && !(state.side === "buy" && state.orderType === "limit")) {
        say(isZh ? "\u5F15\u64CE\u6682\u65E0\u62A5\u4EF7\uFF0C\u53EF\u4EE5\u6539\u7528\u9650\u4EF7\u4E70\u5165" : "The engine has no quote yet. You can place a limit buy.", "warn"), draw();
        return;
      }
      if (state.stressRatio !== 1) {
        state.stressRatio = 1, state.review = !1, say(isZh ? "\u538B\u529B\u6D4B\u8BD5\u5DF2\u5173\u95ED\uFF0C\u5DF2\u6062\u590D\u5F15\u64CE\u62A5\u4EF7\uFF0C\u8BF7\u6838\u5BF9\u540E\u518D\u63D0\u4EA4" : "Stress test turned off. Check the engine price, then submit again.", "info"), draw();
        return;
      }
      let isBuy = state.side === "buy", mode = isBuy && state.orderType || "market", rawAmt = Number(state.amount);
      if (!(!isBuy && rawAmt > 0 && rawAmt === state.positions.find((p) => p.key === `cash:${item.id}`)?.units) && (!Number.isFinite(rawAmt) || rawAmt < 1e3 || rawAmt % 1e3 !== 0 || rawAmt > 1e7)) {
        state.notice = isZh ? "\u8BF7\u8F93\u5165 $1,000 \u6574\u6570\u500D\u7684\u6709\u6548\u91D1\u989D" : "Enter a valid multiple of $1,000", state.noticeTone = "warn", draw();
        return;
      }
      let size = rawAmt, pr = isGpu ? null : computePoolPricing(item, state.stressRatio);
      if (!isGpu && isBuy && pr.riskState === "AI_RISK_PAUSE") {
        state.notice = isZh ? "\u6807\u7684\u5DF2\u89E6\u53D1 -40% \u81EA\u52A8\u505C\u76D8\uFF0C\u51BB\u7ED3\u65B0\u589E Buy" : "Buy frozen during -40% AI circuit breaker", state.noticeTone = "warn", draw();
        return;
      }
      let limitPer1000 = null;
      if (mode === "limit") {
        let rawTrig = Number(state.limitBuyPer1000);
        if (!Number.isFinite(rawTrig) || rawTrig < 500 || rawTrig > 995) {
          state.notice = isZh ? "\u9650\u4EF7\u9700\u5728 $500\u2013$995 \u4E4B\u95F4" : "The limit must be between $500 and $995", state.noticeTone = "warn", draw();
          return;
        }
        limitPer1000 = Math.round(rawTrig);
      }
      if (!state.review) {
        state.review = !0, state.notice = isZh ? "\u518D\u6B21\u70B9\u51FB\u6309\u94AE\uFF0C\u6388\u6743 Twin \u63D0\u4EA4\u8FD9\u4E00\u7B14\u6A21\u62DF\u59D4\u6258\uFF08\u4E0D\u53D1\u751F\u771F\u5B9E\u8D44\u91D1\u5212\u8F6C\uFF09" : "Click again to let your Twin submit this one simulated order", state.noticeTone = "info", draw();
        return;
      }
      submitOrder({ assetId: item.id, assetName: item.name, side: state.side, face: size, limitPer1000 });
    }, runLightweightTelemetryTick = function() {
      if (document.hidden) return;
      liveCursor = (liveCursor + 1) % livePoolEvents.length;
      let ev = livePoolEvents[liveCursor], ts = nowClock(), isZh = state.lang === "zh", txt = isZh ? ev.textZh : ev.textEn;
      state.livePipeStep = (state.livePipeStep || 1) % 4 + 1, state.networkFeed.unshift({ ts, stage: ev.stage, assetId: ev.assetId, textZh: ev.textZh, textEn: ev.textEn }), state.networkFeed.length > 12 && (state.networkFeed.length = 12);
      let wireEl = document.getElementById("v21LiveWire");
      wireEl && (wireEl.textContent = txt);
      let pipeEl = document.getElementById("v21GuestPipe");
      pipeEl && pipeEl.querySelectorAll(".v19-pipe-step").forEach((s, idx) => s.classList.toggle("active", idx + 1 === state.livePipeStep));
      let feedEl = document.getElementById("v21GuestFeed");
      feedEl && (feedEl.innerHTML = state.networkFeed.slice(0, 4).map(
        (row, i) => `
          <div class="v18-log-row ${i === 0 ? "is-fresh" : ""}" data-feed-asset="${esc(row.assetId || "")}">
            <span class="num v18-log-ts">${esc(row.ts)}</span>
            <span class="v18-log-stage is-${row.stage.toLowerCase()}">${esc(row.stage)}</span>
            <span class="v18-log-txt">${esc(isZh ? row.textZh : row.textEn)}${i === 0 ? '<i class="v21-cursor"></i>' : ""}</span>
          </div>`
      ).join(""));
      let hitRow = root.querySelector(`[data-row-id="${ev.assetId}"]`);
      hitRow && (hitRow.classList.remove("is-a2a-ping"), hitRow.offsetWidth, hitRow.classList.add("is-a2a-ping"));
      let obRows = root.querySelectorAll(".v19-ob-row");
      if (obRows.length >= 6) {
        let pick = obRows[liveCursor * 3 % obRows.length], cls = pick.classList.contains("is-bid") ? "is-tick-buy" : "is-tick-sell";
        pick.classList.remove("is-tick-buy", "is-tick-sell"), pick.offsetWidth, pick.classList.add(cls);
      }
      let detRadar = document.getElementById("v21DetailRadarStream"), cur = currentAsset();
      if (detRadar && cur) {
        detRadar.querySelectorAll(".v21-cursor").forEach((el2) => el2.remove());
        let basePx = cur.gpu ? 1e3 : computePoolPricing(cur, state.stressRatio).buyPer1000, delta = liveCursor % 3 - 1, poolSym = formatTradingPair(cur).split(" ")[0], freshHtml = `
          <div class="v22-rfq-row is-fresh">
            <span class="num v22-rfq-ts">${esc(ts)}</span>
            <span class="v18-log-stage is-${ev.stage.toLowerCase()}">${esc(ev.stage)}</span>
            <span class="v22-rfq-pair">${liveCursor % 2 === 0 ? "Tokyo-Yield" : "Seoul-Arb"} \u2192 ${esc(poolSym)}</span>
            <span class="num v22-rfq-px"><b class="dir-buy">$${basePx + delta}</b> \xB7 ${fmtCompact(cur.gpu ? 15e3 : 5e3)}<i class="v21-cursor"></i></span>
          </div>`;
        for (detRadar.insertAdjacentHTML("afterbegin", freshHtml); detRadar.children.length > 6; ) detRadar.lastElementChild.remove();
      }
    }, savedTheme = localStorage.getItem("market.theme") === "dark" ? "dark" : "light", savedLang = localStorage.getItem("market.lang") === "en" ? "en" : "zh", state = createInitialV16State({
      theme: savedTheme,
      lang: savedLang,
      balanceUsd: 0
    }), engine = createEngineClient(state), sessionSeq = 0, agentTimer = null, twinPanel = createTwinPanel({ state, engine, reload: () => reloadEngine() });
    async function withEngine(action, done) {
      if (state.engineBusy) return !1;
      let isZh = state.lang === "zh";
      state.engineBusy = !0, draw();
      let ok = !1;
      try {
        await action(), ok = !0;
      } catch (err) {
        say(engineMessage(err, isZh), "warn");
      }
      try {
        await engine.refresh();
      } catch {
        ok && say(isZh ? "\u5DF2\u63D0\u4EA4\uFF0C\u4F46\u5217\u8868\u6CA1\u6709\u5237\u65B0\u6210\u529F\uFF0C\u8BF7\u5237\u65B0\u9875\u9762" : "Submitted, but the lists did not refresh. Reload the page.", "warn");
      }
      return state.engineBusy = !1, state.review = !1, ok && done?.(), draw(), ok;
    }
    async function executeProposal(prop) {
      let asset = prop && buildCashflowRows(state.projects).find((p) => p.id === prop.assetId);
      readyToTrade(prop?.tab === "cash" && asset?.engineListed && quoteOf(asset) === "engine") && await submitOrder({ assetId: prop.assetId, assetName: prop.assetName, side: "buy", face: prop.faceValue }) && (state.pendingProposal = null, draw());
    }
    root.addEventListener("click", (e) => {
      let btn = e.target.closest("button, a");
      if (!btn) return;
      if (btn.dataset.sort) {
        let key = btn.dataset.sort;
        state.desc = state.sort === key ? !state.desc : !0, state.sort = key, draw();
        return;
      }
      let a = btn.dataset.a;
      if (!a) return;
      let v = btn.dataset.v;
      if (a === "theme-light") {
        state.theme = "light", localStorage.setItem("market.theme", "light"), draw();
        return;
      }
      if (a === "theme-dark") {
        state.theme = "dark", localStorage.setItem("market.theme", "dark"), draw();
        return;
      }
      if (a === "lang") {
        state.lang = state.lang === "zh" ? "en" : "zh", engine.relabel(), localStorage.setItem("market.lang", state.lang), draw();
        return;
      }
      if (a === "account") {
        window.LokaAccount?.open();
        return;
      }
      if (a === "risk-filter") {
        state.riskFilter = v || "all", draw();
        return;
      }
      if (a === "gpu-filter") {
        state.gpuFilter = v || "all", draw();
        return;
      }
      if (a === "cash-tab") {
        state.cashTab = v || "curve", draw();
        return;
      }
      if (a === "set-tf") {
        state.tf = v || "1H", state.chartMode = "kline", draw();
        return;
      }
      if (a === "chart-mode") {
        state.chartMode = v === "depth" || v === "model" ? v : "kline", draw();
        return;
      }
      if (a === "bottom-tab") {
        state.bottomTab = ["flow", "a2a", "positions", "orders", "fills", "asset"].includes(v) ? v : "flow", draw();
        return;
      }
      if (a === "toggle-overlay") {
        v === "fair" && (state.chartOverlayFair = state.chartOverlayFair === !1), v === "pins" && (state.chartOverlayPins = state.chartOverlayPins === !1), v === "guard" && (state.chartOverlayGuard = state.chartOverlayGuard === !1), draw();
        return;
      }
      if (a === "exec-algo") {
        state.execAlgo = ["optimal", "iceberg", "dark_rfq"].includes(v) ? v : "optimal", draw();
        return;
      }
      if (a === "toggle-a2a-route") {
        state.useA2aRoute = state.useA2aRoute === !1, draw();
        return;
      }
      if (a === "quick-twin-name") {
        state.twinNameDraft = v || "alpha.twin";
        let inp = document.getElementById("v17HomeTwinName");
        inp ? (inp.value = state.twinNameDraft, inp.focus()) : draw();
        return;
      }
      if (a === "toggle-row-drawer") {
        e.preventDefault(), e.stopPropagation(), state.expandedRowId = state.expandedRowId === v ? "" : v, draw();
        return;
      }
      if (a === "copy-a2a-params") {
        let px2 = Number(v);
        state.tab === "cash" && Number.isFinite(px2) && (state.side = "buy", state.orderType = "limit", state.limitBuyPer1000 = clamp(px2, 500, 995), state.limitDraft = String(state.limitBuyPer1000)), state.useA2aRoute = !0, state.execAlgo = "dark_rfq", state.notice = state.lang === "zh" ? `\u2713 \u5DF2\u52A0\u8F7D\u8BE5 A2A \u8DDF\u5355\u53C2\u6570\uFF08\u6697\u6C60\u4F18\u5148 \xB7 \u76EE\u6807 $${px2}\uFF09` : `\u2713 Loaded A2A params (Dark RFQ @ $${px2})`, state.noticeTone = "ok", draw();
        return;
      }
      if (a === "size-pct") {
        let pctNum = clamp(Number(v) || 25, 10, 100), item = currentAsset();
        if (item) {
          let isGpu = !!item.gpu, isBuy = state.side === "buy", baseUnits = 0;
          if (isBuy) {
            let pr = isGpu ? null : computePoolPricing(item, state.stressRatio);
            baseUnits = isGpu ? Math.floor(state.balanceUsd / 1e3) * 1e3 : pr && pr.buyPer1000 > 0 ? Math.floor(state.balanceUsd / pr.buyPer1000) * 1e3 : 0;
          } else {
            let mode = isGpu ? state.computeMode || item.defaultMode || "profit_share" : state.orderType || "market", posKey = isGpu ? `gpu:${item.id}:${mode}` : `cash:${item.id}`;
            baseUnits = (state.positions || []).find((p) => p.key === posKey)?.units || 0;
          }
          let nextAmt = Math.max(1e3, Math.floor(baseUnits * pctNum / 100 / 1e3) * 1e3);
          state.amount = nextAmt, state.amountDraft = String(nextAmt), state.review = !1, draw();
        }
        return;
      }
      if (a === "ob-tab") {
        state.obTab = v === "trades" ? "trades" : "book", draw();
        return;
      }
      if (a === "ob-pick") {
        let pickedPx = Number(v), pickedSide = btn.dataset.side === "sell" ? "sell" : "buy";
        state.side = pickedSide, state.tab === "cash" && pickedSide === "buy" && Number.isFinite(pickedPx) && (state.orderType = "limit", state.limitBuyPer1000 = clamp(pickedPx, 500, 995), state.limitDraft = String(state.limitBuyPer1000)), state.review = !1, state.notice = state.lang === "zh" ? `\u5DF2\u4ECE\u76D8\u53E3\u5E26\u5165 ${pickedSide === "buy" ? "Buy" : "Sell"} \u62A5\u4EF7 $${pickedPx}` : `Filled ${pickedSide} price $${pickedPx} from Order Book`, state.noticeTone = "info", draw();
        return;
      }
      if (a === "set-stress") {
        state.stressRatio = clamp(Number(v) / 100, 0.5, 1.5), state.review = !1, draw();
        return;
      }
      if (a === "demo-halt") {
        state.stressRatio = state.stressRatio <= 0.61 ? 1 : 0.6, state.review = !1, draw();
        return;
      }
      if (a === "cmode") {
        state.computeMode = v === "lease" ? "lease" : "profit_share", state.review = !1, draw();
        return;
      }
      if (a === "set-residual") {
        let parsed = Number(v);
        state.residualPct = Number.isFinite(parsed) ? clamp(parsed, 0, 100) : 50, state.review = !1, draw();
        return;
      }
      if (a === "fleet-cell") {
        state.selectedFleetCell = Number(v) || 0, draw();
        return;
      }
      if (a === "twin-risk") {
        state.twinRiskDraft = v || "balanced", draw();
        return;
      }
      if (a === "toggle-twin-edit") {
        state.twinEditOpen = !state.twinEditOpen, state.twinNameDraft = getEffectiveTwin(state)?.name || "", state.twinRiskDraft = getEffectiveTwin(state)?.riskTier || "balanced", draw();
        return;
      }
      if (a === "sim-topup") {
        let item = currentAsset();
        if (!readyToTrade(item && !item.gpu && item.engineListed)) return;
        withEngine(() => engine.topUp(item.id), () => say(state.lang === "zh" ? "\u5DF2\u8865\u5145 +$25,000 \u6A21\u62DF\u4F59\u989D" : "Added +$25,000 simulated USD", "ok"));
        return;
      }
      if (a === "twin-panel") {
        twinPanel.open();
        return;
      }
      if (a === "focus-twin") {
        if (state.tab === "mcp") {
          location.hash = "#cash";
          return;
        }
        let target = document.getElementById("v17HomeTwinName") || document.getElementById("v16TwinName") || document.querySelector(".v18-agent-desk");
        target && (target.scrollIntoView({ behavior: "smooth", block: "center" }), target.focus?.());
        return;
      }
      if (a === "agent-start") {
        startAgentLoop();
        return;
      }
      if (a === "agent-pause") {
        stopAgentLoop(), pushAgentLog("GUARD", "\u5DF2\u624B\u52A8\u6682\u505C Agent \u81EA\u52A8\u4EA4\u6613\uFF0C\u6301\u4ED3\u4FDD\u6301\u4E0D\u53D8", "Agent trading paused manually"), state.notice = state.lang === "zh" ? "\u23F8 Agent \u5DF2\u6682\u505C\u81EA\u52A8\u4EA4\u6613" : "\u23F8 Agent paused", state.noticeTone = "info", draw();
        return;
      }
      if (a === "agent-step") {
        runAgentTick(!0);
        return;
      }
      if (a === "agent-strategy") {
        state.agentStrategy = v || "dual_engine";
        let strat = AGENT_STRATEGIES.find((s) => s.id === state.agentStrategy);
        pushAgentLog(
          "SCAN",
          `Agent \u4EA4\u6613\u7B56\u7565\u5DF2\u5207\u6362\u4E3A\u300C${strat?.nameZh || state.agentStrategy}\u300D`,
          `Switched strategy to ${strat?.nameEn || state.agentStrategy}`
        ), draw();
        return;
      }
      if (a === "agent-cap") {
        state.managedCapUsd = clamp(Number(v) || 5e3, 1e3, 25e3), draw();
        return;
      }
      if (a === "approve-proposal") {
        state.pendingProposal && executeProposal(state.pendingProposal, !1);
        return;
      }
      if (a === "skip-proposal") {
        state.pendingProposal = null, pushAgentLog("SCAN", "\u5DF2\u8DF3\u8FC7\u8BE5\u63D0\u6848\uFF0C\u7EE7\u7EED\u626B\u63CF\u4E0B\u4E00\u4E2A\u6807\u7684", "Skipped proposal"), draw();
        return;
      }
      if (a === "approve-dock-proposal") {
        let item = currentAsset();
        if (item) {
          let prop = buildAgentTradeProposal(state, item);
          prop && executeProposal(prop, !1);
        }
        return;
      }
      if (a === "copy-agent") {
        let ag = ARENA_AGENTS.find((x) => x.id === v);
        ag && (state.agentStrategy = ag.copyTarget.assetClass === "compute" ? "gpu_yield" : "cashflow_arb", pushAgentLog(
          "SCAN",
          `\u5DF2\u4E00\u952E\u590D\u5236\u5934\u90E8 Agent\u300C${ag.name}\u300D\u7B56\u7565\uFF08\u5E74\u5316 +${ag.returnPct}%\uFF09`,
          `Copied ${ag.name} strategy (+${ag.returnPct}%)`
        ), state.notice = state.lang === "zh" ? `\u2713 \u5DF2\u52A0\u8F7D ${ag.name} \u7B56\u7565\uFF0C\u70B9\u51FB\u300C\u25B6 \u542F\u52A8 Agent \u81EA\u52A8\u4EA4\u6613\u300D\u5373\u53EF\u8DDF\u5355\u8FD0\u884C` : `\u2713 Loaded ${ag.name} strategy \u2014 click Start Agent Trading`, state.noticeTone = "ok", draw(), window.scrollTo({ top: 0, behavior: "smooth" }));
        return;
      }
      if (a === "twin-auto-run") {
        let cur = currentAsset(), prop = buildAgentTradeProposal(state, cur || null);
        prop && executeProposal(prop, !0);
        return;
      }
      if (a === "ai-fill-size") {
        let tier = getEffectiveTwin(state)?.riskTier || "balanced", pctMap = { conservative: 0.08, balanced: 0.14, growth: 0.22 }, raw = Math.round(state.balanceUsd * (pctMap[tier] || 0.14) / 1e3) * 1e3, opt = clamp(raw, 1e3, Math.min(state.managedCapUsd, 25e3));
        state.amount = opt, state.amountDraft = String(opt), state.review = !1, state.notice = state.lang === "zh" ? `\u2726 \u5DF2\u6309\u98CE\u9669\u6863\u4E0E\u4F59\u989D\u81EA\u52A8\u586B\u5165\u6700\u4F18\u5355\u7B14\u9762\u503C ${money(opt)}` : `\u2726 Filled optimal size ${money(opt)}`, state.noticeTone = "info", draw();
        return;
      }
      if (a === "exec-mode") {
        if (v === "managed" && !getEffectiveTwin(state)) {
          state.twinPromptHighlight = !0, state.notice = state.lang === "zh" ? "\u5F00\u542F\u300C\u6258\u7BA1\u300D\u6A21\u5F0F\u524D\uFF0C\u8BF7\u5148 3 \u79D2\u6CE8\u518C Twin \u540D\u79F0" : "Register your Twin above to enable Managed mode", state.noticeTone = "warn", draw(state.selectedId ? "v16TwinName" : "v17HomeTwinName");
          return;
        }
        state.execMode = v === "managed" ? "managed" : "confirm", state.execMode === "confirm" && stopAgentLoop(), state.twinPromptHighlight = !1, draw();
        return;
      }
      if (a === "kill-managed") {
        stopAgentLoop(), state.pendingProposal = null, state.execMode = "confirm", pushAgentLog("GUARD", "\u25A0 \u5DF2\u505C\u6B62 Twin \u63D0\u6848\uFF0C\u5DF2\u63D0\u4EA4\u7684\u59D4\u6258\u4E0D\u53D7\u5F71\u54CD", "\u25A0 Twin proposals stopped; submitted orders are unchanged"), state.notice = state.lang === "zh" ? "\u25A0 \u5DF2\u505C\u6B62 Twin \u63D0\u6848\u3002\u5DF2\u63D0\u4EA4\u7684\u59D4\u6258\u8BF7\u5728\u59D4\u6258\u5217\u8868\u91CC\u64A4\u5355" : "\u25A0 Twin proposals stopped. Cancel submitted orders in the order list.", state.noticeTone = "warn", draw();
        return;
      }
      if (a === "side") {
        state.side = v === "sell" ? "sell" : "buy", state.review = !1, state.notice = "", draw();
        return;
      }
      if (a === "otype") {
        state.orderType = v === "limit" ? "limit" : "market", state.review = !1, draw();
        return;
      }
      if (a === "size") {
        state.amount = Number(v) || 5e3, state.amountDraft = String(state.amount), state.review = !1, draw();
        return;
      }
      if (a === "submit-order") {
        executeOrder();
        return;
      }
      if (a === "ledger-tab") {
        state.ledgerTab = v || "positions", draw();
        return;
      }
      if (a === "cancel-order") {
        withEngine(() => engine.cancel(v), () => say(state.lang === "zh" ? "\u59D4\u6258\u5DF2\u64A4\u9500" : "Order cancelled", "info"));
        return;
      }
      if (a === "quick-sell") {
        let pos = state.positions.find((p) => p.key === v);
        pos && (location.hash !== pos.href ? (state.pendingIntent = { side: "sell", amount: pos.units, mode: pos.mode }, location.hash = pos.href) : (state.side = "sell", pos.mode && state.tab === "gpu" && (state.computeMode = pos.mode), state.amount = pos.units, state.amountDraft = String(pos.units), state.review = !1, draw()));
        return;
      }
      if (a === "mcp-host") {
        state.mcpHost = v || "lokachat", state.mcpCopied = !1, draw();
        return;
      }
      if (a === "mcp-cap") {
        state.mcpMaxTxUsd = Number(v) || 1e4, state.mcpCopied = !1, draw();
        return;
      }
      if (a === "mcp-copy") {
        let txt = buildV16McpSnippet(state);
        navigator.clipboard?.writeText ? navigator.clipboard.writeText(txt).then(() => {
          state.mcpCopied = !0, draw();
        }).catch(() => {
          state.mcpCopied = !0, draw();
        }) : (state.mcpCopied = !0, draw());
        return;
      }
      if (a === "mcp-test") {
        let topCash = buildCashflowRows(state.projects)[0], b300 = COMPUTE_POOLS[0], exit50 = computeGpuExitSettlement(b300.sampleLoanUsd || b300.facilityUsd, 50), enabledMarkets = [state.mcpAllowCashflow && "cashflow", state.mcpAllowCompute && "compute_debt"].filter(Boolean);
        state.mcpSandboxOutput = JSON.stringify(
          {
            status: enabledMarkets.length > 0 ? "SANDBOX_OK" : "POLICY_BLOCKED",
            host: state.mcpHost,
            policy: {
              max_order_usd: state.mcpMaxTxUsd,
              auto_pause_40pct: state.mcpAutoCircuit,
              markets: enabledMarkets
            },
            steps: [
              { tool: "list_markets", result: { cashflow_pools: state.projects.length, compute_pools: COMPUTE_POOLS.length } },
              {
                tool: "quote_pricing",
                asset: topCash?.id || "pingo.ai",
                result: { buy_per_1k: topCash?.buyPer1000 || 923, sell_per_1k: topCash?.sellPer1000 || 851, net_return_pct: topCash?.netReturnPct || 8.3 }
              },
              {
                tool: "simulate_compute_structure",
                asset: b300.id,
                benchmark_loan_usd: b300.sampleLoanUsd,
                result: { mode: "profit_share_70", exit_50pct_m: exit50.totalExitM, insured_loss_payee_usd: b300.insurance.propertyLimitUsd }
              },
              { tool: "policy_check", result: { allowed: enabledMarkets.length > 0, reason: enabledMarkets.length ? "OK" : "NO_MARKET_SCOPE_ENABLED", real_funds_moved: !1 } }
            ]
          },
          null,
          2
        ), draw();
      }
    }), root.addEventListener("submit", (e) => {
      if (e.target.id === "v16TwinForm" || e.target.id === "v17HomeTwinForm") {
        e.preventDefault();
        let cleanName = (e.target.querySelector("input")?.value || "").trim() || "sepera.twin", formatted = cleanName.includes(".") ? cleanName : `${cleanName}.twin`;
        if (!state.account?.user_id) {
          say(state.lang === "zh" ? "\u8BF7\u5148\u767B\u5F55\uFF0CTwin \u4F1A\u7ED1\u5B9A\u5230\u4F60\u7684\u8D26\u53F7" : "Sign in first. Your Twin belongs to your account.", "warn"), draw(), window.LokaAccount?.open();
          return;
        }
        let owner = state.account.user_id;
        withEngine(async () => {
          let { twin } = await engine.saveTwin(formatted, state.twinRiskDraft || "balanced");
          state.account?.user_id === owner && (state.account.twin = twin);
        }, () => {
          state.twinEditOpen = !1, state.twinPromptHighlight = !1, state.twinNameDraft = formatted;
          let firstProp = buildAgentTradeProposal(state, currentAsset() || null);
          firstProp && (state.pendingProposal = firstProp, pushAgentLog("INIT", `${formatted} \u8EAB\u4EFD\u5DF2\u89E3\u5C01 \xB7 \u5DF2\u7ED1\u5B9A\u5F53\u524D\u8D26\u53F7`, `${formatted} linked to this account`), pushAgentLog("SCAN", `${formatted} \u626B\u63CF 13 \u73B0\u91D1\u6D41\u6C60 + 4 \u7B97\u529B\u6C60\uFF0C\u9501\u5B9A\u6700\u4F18\u6298\u4EF7 ${firstProp.assetName}`, `${formatted} scanned 17 pools -> top arb ${firstProp.assetName}`), pushAgentLog("A2A", `${formatted} \u21C4 ${firstProp.counterparty} \xB7 \u9996\u6B21\u8BE2\u4EF7\u5B8C\u6210\uFF08${firstProp.priceLabel}\uFF09\uFF0C\u7B49\u5F85\u4E00\u952E\u6279\u51C6`, `${formatted} \u21C4 ${firstProp.counterparty} \xB7 First quote ready (${firstProp.priceLabel})`)), state.notice = state.lang === "zh" ? `\u2713 Twin\u300C${formatted}\u300D\u5DF2\u7ED1\u5B9A\u5230\u4F60\u7684\u8D26\u53F7` : `\u2713 Twin "${formatted}" is linked to your account`, state.noticeTone = "ok";
        });
      } else if (e.target.id === "v17HomeAiForm") {
        e.preventDefault();
        let txt = (document.getElementById("v17HomeAiInput")?.value || "").trim();
        state.homeAiDraft = txt, state.homeAiResult = runTwinAiQuery(txt || "\u626B\u63CF AI \u8BC4\u7EA7 Top 3", state), state.notice = "", draw();
      } else if (e.target.id === "v17DockAskForm") {
        e.preventDefault();
        let txt = (document.getElementById("v17DockAskInput")?.value || "").trim(), item = currentAsset();
        if (!txt || !item) return;
        let isZh = state.lang === "zh", sig = computeAiAssetSignal(item, isZh, state.stressRatio, state.residualPct);
        if (item.gpu) {
          let ps = computeGpuLoanProjection(item, 1e4, "profit_share", state.residualPct), ls = computeGpuLoanProjection(item, 1e4, "lease", state.residualPct);
          state.dockAiAnswer = /租|lease|对比/i.test(txt) ? isZh ? `\u6309 $10K \u5BF9\u6BD4\uFF1A\u5229\u6DA6\u5206\u6210 70%\uFF08${state.residualPct}% \u6B8B\u503C\uFF09\u9884\u8BA1\u603B\u56DE\u6B3E ${money(ps.totalCashbackUsd)}\uFF1B\u56FA\u5B9A\u6708\u79DF ${item.tenorMonths} \u671F\u6BCF\u6708\u56FA\u5B9A ${money(ls.monthlyPayoutUsd)}\uFF08\u603B ${money(ls.totalCashbackUsd)}\uFF09\uFF0C\u8FFD\u6C42\u786E\u5B9A\u73B0\u91D1\u6D41\u9009\u56FA\u5B9A\u6708\u79DF\uFF0C\u770B\u6DA8\u7B97\u529B\u6B8B\u503C\u9009\u5229\u6DA6\u5206\u6210\u3002` : `On $10K: Profit-Share returns ${money(ps.totalCashbackUsd)} vs Fixed Lease ${money(ls.totalCashbackUsd)} (${money(ls.monthlyPayoutUsd)}/mo).` : isZh ? `${sig.thesis} \u8D22\u4EA7\u9669 ${fmtCompact(item.insurance.propertyLimitUsd)} + \u8425\u4E1A\u4E2D\u65AD\u9669 ${fmtCompact(item.insurance.businessIncomeLimitUsd)} \u5747\u4E3A\u7B2C\u4E00\u987A\u4F4D\u8D54\u4ED8\u3002` : `${sig.thesis} Insured ${fmtCompact(item.insurance.propertyLimitUsd)} Loss Payee.`;
        } else {
          let wf = computeWaterfallScenarios(item, state.stressRatio, Math.max(1e3, Number(state.amount) || 5e3)), r30 = wf.rows.find((x) => x.dropPct === 30) || wf.rows[0];
          state.dockAiAnswer = /跌|30|40|亏|安全|风险|首损/i.test(txt) ? isZh ? `\u5373\u4F7F\u56DE\u6B3E\u51FA\u73B0 -30% \u7F3A\u53E3\uFF0CLoka 20% \u9996\u635F\u5148\u5438\u6536 ${money(r30.lokaAbsorbed)}\uFF0C\u4E70\u65B9\u6700\u7EC8\u56DE\u6536 ${money(r30.buyerPayout)}\uFF08\u51C0\u635F\u76CA ${r30.netWithLoka >= 0 ? "+" : ""}${money(r30.netWithLoka)}\uFF09\uFF1B\u82E5\u504F\u79BB \u2264 -40% \u5C06\u89E6\u53D1 AI \u81EA\u52A8\u7194\u65AD\u505C\u76D8\u3002` : `Even at -30% shortfall, 20% first-loss absorbs ${money(r30.lokaAbsorbed)} -> payout ${money(r30.buyerPayout)}; <= -40% triggers AI halt.` : sig.thesis;
        }
        state.dockAiDraft = "", draw();
      } else if (e.target.id === "v16ManagedCmdForm") {
        e.preventDefault();
        let txt = (document.getElementById("v16ManagedCmd")?.value || "").trim(), item = currentAsset();
        if (!txt || !item) return;
        let fv = 3e3, kMatch = txt.match(/\$?\s*(\d+(?:\.\d+)?)\s*[kK]\b/), bigMatch = txt.match(/\$?\s*(\d{1,3}(?:,\d{3})+|\d{4,7})\b/);
        if (kMatch ? fv = Math.round(Number(kMatch[1]) * 1e3) : bigMatch && (fv = Math.round(Number(bigMatch[1].replace(/,/g, "")))), fv = Math.max(1e3, Math.round(fv / 1e3) * 1e3), fv > state.managedCapUsd) {
          state.notice = state.lang === "zh" ? `\u8D85\u51FA\u6258\u7BA1\u5355\u7B14\u4E0A\u9650 (${money(state.managedCapUsd)})\uFF0C\u5DF2\u6309\u62A4\u680F\u62E6\u622A` : `Blocked: exceeds managed cap (${money(state.managedCapUsd)})`, state.noticeTone = "warn", draw();
          return;
        }
        if (!readyToTrade(!item.gpu && item.engineListed)) return;
        let ruleLabel = "", trig = 0;
        if (item.gpu) {
          let pctMatch = txt.match(/(\d{1,3})\s*%/), resTrig = pctMatch ? clamp(Number(pctMatch[1]), 10, 100) : 50;
          trig = resTrig, ruleLabel = `Buy \xB7 Residual \u2265 ${resTrig}%`;
        } else {
          let pxMatch = txt.replace(/\$?\s*\d{1,3}(?:,\d{3})+|\$?\s*\d{4,7}|\$?\s*\d+(?:\.\d+)?\s*[kK]\b/g, " ").match(/(?:<=|≤|跌到|at|@|\$)?\s*(\d{3})\b/);
          trig = pxMatch ? clamp(Number(pxMatch[1]), 500, 995) : Math.max(600, Math.round(item.buyPer1000 || 900) - 20), ruleLabel = `Buy \u2264 $${trig}`;
        }
        state.managedCmdDraft = "", submitOrder({ assetId: item.id, assetName: item.name, side: "buy", face: fv, limitPer1000: trig });
      }
    }), root.addEventListener("input", (e) => {
      let id = e.target.id;
      if (id === "v16Search")
        state.query = e.target.value, patchSelectors([state.tab === "gpu" ? "#v16GpuBody" : "#v16CashBody"]);
      else if (id === "v16AmountInput") {
        state.amountDraft = e.target.value;
        let parsed = Number(e.target.value);
        state.amount = e.target.value.trim() === "" || !Number.isFinite(parsed) ? NaN : parsed, state.review = !1, patchSelectors(["#v16DockReceipt", "#v16DockCta", "#v16ResidualDynamic", "#v16StressDynamic"]);
      } else if (id === "v16LimitInput") {
        state.limitDraft = e.target.value;
        let parsed = Number(e.target.value);
        state.limitBuyPer1000 = e.target.value.trim() === "" || !Number.isFinite(parsed) ? NaN : parsed, state.review = !1, patchSelectors(["#v16DockReceipt", "#v16DockCta"]);
      } else if (id === "v16TwinName" || id === "v17HomeTwinName")
        state.twinNameDraft = e.target.value;
      else if (id === "v17HomeAiInput")
        state.homeAiDraft = e.target.value;
      else if (id === "v17DockAskInput")
        state.dockAiDraft = e.target.value;
      else if (id === "v16ManagedCmd")
        state.managedCmdDraft = e.target.value;
      else if (id === "v16StressSlider") {
        state.stressRatio = clamp(Number(e.target.value) / 100, 0.5, 1.5), state.review = !1;
        let vEl = document.getElementById("v16StressVal");
        vEl && (vEl.textContent = `${Math.round(state.stressRatio * 100)}%`), patchSelectors(["#v16StressDynamic", ".v16-facts-bar", ".v16-state-chip", "#v16DockReceipt", "#v16DockCta"]);
      } else id === "v16ResidualSlider" && (state.residualPct = clamp(Number(e.target.value), 0, 100), state.review = !1, patchSelectors(["#v16ResidualVal", "#v16ResidualDynamic", "#v16DockReceipt", "#v16DockCta"]));
    }), root.addEventListener("change", (e) => {
      let id = e.target.id, a = e.target.dataset?.a;
      id === "v16StressSlider" || id === "v16ResidualSlider" ? draw() : a === "mcp-toggle-cf" ? (state.mcpAllowCashflow = e.target.checked, draw()) : a === "mcp-toggle-gpu" ? (state.mcpAllowCompute = e.target.checked, draw()) : a === "mcp-toggle-cb" && (state.mcpAutoCircuit = e.target.checked, draw());
    }), window.addEventListener("keydown", (e) => {
      let tag = document.activeElement?.tagName;
      if (e.key === "Escape")
        state.twinEditOpen ? (state.twinEditOpen = !1, draw()) : state.review ? (state.review = !1, state.notice = "", draw()) : state.selectedId && tag !== "INPUT" && tag !== "TEXTAREA" && (location.hash = `#${state.tab}`);
      else if (e.key === "/" && !state.selectedId && !["INPUT", "TEXTAREA", "SELECT"].includes(tag) && !document.activeElement?.isContentEditable) {
        let s = document.getElementById("v16Search");
        s && (e.preventDefault(), s.focus());
      }
    }), window.addEventListener("hashchange", () => syncFromHash(!0));
    async function loadIdentity() {
      let v = ++sessionSeq;
      try {
        let r = await fetch("/api/v2/rounds/account", { cache: "no-store" });
        if (v !== sessionSeq) return;
        let next = r.ok ? await r.json() : null;
        if (v !== sessionSeq) return;
        next?.user_id !== state.account?.user_id && (state.review = !1, state.pendingProposal = null, state.notice = ""), state.account = next, engine.clear(), draw();
      } catch {
        if (v !== sessionSeq) return;
        state.account = null, engine.clear(), draw();
      }
      await reloadEngine();
    }
    async function reloadEngine() {
      try {
        await engine.refresh();
      } catch (err) {
        err?.code === "SIGN_IN_REQUIRED" && (state.account = null), say(engineMessage(err, state.lang === "zh"), "warn");
      }
      draw();
    }
    async function loadDiscovery() {
      state.loading = !0;
      try {
        let res = await fetch("/api/discovery");
        if (!res.ok) throw Error("discovery failed");
        let data = await res.json(), seen = /* @__PURE__ */ new Set(), rows = (data.projects || data || []).flatMap((o, i) => {
          let p = normalizeDiscoveryProject(o, i);
          return !p || seen.has(p.domain) ? [] : (seen.add(p.domain), [{ ...p, date: o.metric_date || "\u2014", basis: o.metric_basis || "Verified" }]);
        });
        rows.length > 0 && (engine.setProjects(rows), state.dataSource = "LIVE");
      } catch {
      }
      state.loading = !1, draw();
    }
    let livePoolEvents = [
      { stage: "FILL", assetId: "pingo.ai", textZh: "\u6A21\u62DF\u6210\u4EA4 \xB7 Pool(Pingo) \xB7 Buy $10,000 @ $923\uFF08\u4F4E\u4E8E\u6A21\u578B\u4F30\u503C $935 \xB7 \u9996\u635F\u7F13\u51B2 20%\uFF09", textEn: "Sim Fill \xB7 Pool(Pingo) \xB7 Buy $10,000 @ $923 (Model $935 \xB7 20% Buffer)" },
      { stage: "RISK", assetId: "phala-b300-fleet", textZh: "\u98CE\u63A7\u6821\u9A8C \xB7 Phala B300 \xB7 19/32 \u8282\u70B9\u5728\u7EBF \xB7 Hillsboro 504kW \xB7 Loss Payee $12.5M", textEn: "Risk Check \xB7 Phala B300 \xB7 19/32 Nodes \xB7 Hillsboro 504kW \xB7 Loss Payee $12.5M" },
      { stage: "RFQ", assetId: "sembly.ai", textZh: "RFQ \u8BE2\u4EF7 \xB7 Pool(Sembly AI) \xB7 $5,000 \xB7 Buy $904 vs \u6A21\u578B\u4F30\u503C $914\uFF0810 mo \u56DE\u6B3E\uFF09", textEn: "RFQ Quote \xB7 Pool(Sembly AI) \xB7 $5,000 \xB7 Buy $904 vs Model $914 (10m)" },
      { stage: "QUOTE", assetId: "moltsets.com", textZh: "\u5B9A\u4EF7\u66F4\u65B0 \xB7 MoltSets \xB7 P = q\u1D57 \u6D4B\u7B97 Buy $904 \xB7 \u9996\u635F\u7F13\u51B2 20% \xB7 \u7194\u65AD\u7EBF -40%", textEn: "Pricing \xB7 MoltSets \xB7 P = q^t Buy $904 \xB7 20% Buffer \xB7 -40% Circuit Breaker" },
      { stage: "FILL", assetId: "gojiberry.ai", textZh: "\u6A21\u62DF\u6210\u4EA4 \xB7 Pool(Gojiberry AI) \xB7 Buy $15,000 @ $914\uFF08\u9996\u635F\u7F13\u51B2 20% \u751F\u6548\uFF09", textEn: "Sim Fill \xB7 Pool(Gojiberry AI) \xB7 Buy $15,000 @ $914 (20% Buffer)" },
      { stage: "RFQ", assetId: "phala-rubin-nvl72", textZh: "RFQ \u8BE2\u4EF7 \xB7 Phala NVL72 \xB7 70% \u5229\u6DA6\u5206\u6210 vs 36 \u671F\u56FA\u5B9A\u6708\u79DF \xB7 \u6B8B\u503C\u76C8\u4E8F\u5E73\u8861 40%", textEn: "RFQ Quote \xB7 Phala NVL72 \xB7 70% Profit-Share vs 36m Lease (Break-even 40%)" }
    ], liveCursor = 0;
    window.addEventListener("loka:session-change", loadIdentity), window.addEventListener("loka:auction", async (e) => {
      let waiting = new Set(state.openOrders.map((o) => o.id));
      await reloadEngine();
      let mine = state.fills.filter((f) => waiting.has(f.id)), done = mine.filter((f) => f.notionalUsd > 0).length, isZh = state.lang === "zh";
      done && (state.ledgerTab = state.bottomTab = "fills"), say(
        mine.length ? isZh ? `${e.detail.day} \u64AE\u5408\u5B8C\u6210\uFF1A\u4F60\u7684 ${mine.length} \u7B14\u59D4\u6258\u91CC\u6709 ${done} \u7B14\u6210\u4EA4` : `${e.detail.day} auction done: ${done} of your ${mine.length} orders filled` : isZh ? `${e.detail.day} \u64AE\u5408\u5B8C\u6210\uFF0C\u4F60\u6CA1\u6709\u7B49\u5F85\u4E2D\u7684\u59D4\u6258` : `${e.detail.day} auction done. You had no waiting orders.`,
        done || !mine.length ? "ok" : "warn"
      ), draw();
    }), syncFromHash(!0), loadIdentity().then(() => twinPanel.fromAddress()), loadDiscovery(), setInterval(runLightweightTelemetryTick, 2400);
  }
}
export {
  AGENT_STRATEGIES,
  buildAgentTradeProposal,
  buildAssetOrderBook,
  buildCashflowRows,
  buildComputeRows,
  buildV16McpSnippet,
  computeAiAssetSignal,
  computeTraderTicker,
  createInitialV16State,
  generateOhlcvSeries,
  renderV16App,
  resolveActiveAsset,
  runTwinAiQuery
};
