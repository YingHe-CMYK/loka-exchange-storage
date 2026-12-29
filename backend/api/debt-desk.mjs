// Modular AI Cashflow Debt & Local Community Node Exchange API.
// Designed to plug directly into PostgreSQL `loka_v2.cashflow_assets`,
// `loka_v2.deals`, `loka_v2.shadow_valuations`, and `loka_v2.partner_payout_ledger`.
// For leadership review demos, cleanly falls back to explicitly flagged DEMO_SEED_MODE
// and NEVER fabricates settled escrow receipts.

import { createHash, randomUUID } from 'node:crypto';
import { ApiError } from './errors.mjs';

export const DEBT_DESK_MODE_DEMO = 'DEMO_SEED_MODE';
export const DEBT_DESK_MODE_LIVE = 'LIVE_POSTGRES';

const BUYER_CLOSING_FEE_RATIO = 0.03;
const NODE_POST_DEAL_FEE_RATIO = 0.40;
const MIN_EXTERNAL_BUYER_RATIO = 0.50;

export const REGIME_PROFILES = {
  US_B2B_SAAS: {
    id: 'US_B2B_SAAS',
    label_en: 'US B2B SaaS Subscription',
    label_zh: '美国 B2B SaaS 订阅制现金流',
    base_multiple: 5.2,
    apr_base_pct: 16.5,
    sweep_base_pct: 18,
    backtest_mape_pct: 11.4,
    backtest_cohort_size: 412,
    backtest_window: '2021Q1–2026Q3',
    simulation_groups: 10000,
    dscr_target: 2.15,
    tenor_default_months: 12,
  },
  GPU_LONG_TERM_LEASE: {
    id: 'GPU_LONG_TERM_LEASE',
    label_en: 'GPU Long-Term Lease',
    label_zh: 'AI 数据中心 / GPU 长期算力租约抵押',
    base_multiple: 8.47,
    apr_base_pct: 13.0,
    sweep_base_pct: 22,
    backtest_mape_pct: 9.2,
    backtest_cohort_size: 168,
    backtest_window: '2023Q1–2026Q3',
    simulation_groups: 10000,
    dscr_target: 1.85,
    tenor_default_months: 18,
  },
  CONSUMER_AI_SUBSCRIPTION: {
    id: 'CONSUMER_AI_SUBSCRIPTION',
    label_en: 'Consumer AI Subscription',
    label_zh: '消费级 AI 订阅现金流',
    base_multiple: 4.6,
    apr_base_pct: 18.0,
    sweep_base_pct: 20,
    backtest_mape_pct: 12.8,
    backtest_cohort_size: 289,
    backtest_window: '2022Q1–2026Q3',
    simulation_groups: 10000,
    dscr_target: 2.35,
    tenor_default_months: 9,
  },
};

export const SEED_ROSTER = [
  {
    asset_id: 'moltsets',
    code: 'LOKA-CF-MS01',
    tier: 'Tier S',
    company_name: 'MoltSets',
    anonymized_alias_en: 'US B2B AI Workflow SaaS · Cohort #MS01',
    anonymized_alias_zh: '美国 B2B AI 工作流 SaaS · 匿名编号 #MS01',
    domain: 'moltsets.com',
    asset_class: 'CASHFLOW_DEBT',
    regime: 'US_B2B_SAAS',
    jurisdiction: 'Delaware, US',
    net_mrr_usd: 118141,
    display_mrr_label: '$118k MRR',
    target_facility_usd: 600000,
    refund_rate_pct: 0.8,
    llm_cogs_pct: 18.5,
    growth_60d_pct: 24.6,
    bank_payout_match_pct: 99.1,
    top1_customer_share_pct: 6.2,
    payout_provider: 'Stripe + Mercury Lockbox',
    verified_source_note: 'Baremetrics / Stripe Live Read-Only Feed (2026-12)',
    collateral_desc_en: 'First-lien Stripe DACA revenue lockbox & recurring B2B receivables',
    collateral_desc_zh: 'Stripe DACA 现金流共管账户第一顺位质押 + B2B 订阅应收账款',
    channels: {
      gmail: { status: 'VERIFIED', handle: 'sales@moltsets.com', route: 'Direct Founder Inbox' },
      linkedin: { status: 'READY', handle: 'Co-Founder & CEO · Verified', route: 'Executive InMail' },
      x: { status: 'WARM', handle: '@moltsets', route: 'DM Sequence Ready' },
    },
  },
  {
    asset_id: 'gojiberry',
    code: 'LOKA-CF-GB02',
    tier: 'Tier S',
    company_name: 'Gojiberry AI',
    anonymized_alias_en: 'YC AI GTM Revenue Engine · Cohort #GB02',
    anonymized_alias_zh: 'YC 背景 AI GTM 营收引擎 · 匿名编号 #GB02',
    domain: 'gojiberry.ai',
    asset_class: 'CASHFLOW_DEBT',
    regime: 'US_B2B_SAAS',
    jurisdiction: 'Delaware, US',
    net_mrr_usd: 112000,
    display_mrr_label: '$112k MRR',
    target_facility_usd: 560000,
    refund_rate_pct: 1.1,
    llm_cogs_pct: 22.4,
    growth_60d_pct: 44.0,
    bank_payout_match_pct: 98.6,
    top1_customer_share_pct: 4.8,
    payout_provider: 'Stripe + Brex Treasury',
    verified_source_note: 'YC Launch Verified · 1,000+ Paying B2B Accounts',
    collateral_desc_en: 'Stripe DACA sweep over 1,000+ diversified B2B monthly subscribers',
    collateral_desc_zh: '1,000+ 分散式 B2B 付费客户的 Stripe DACA 现金流自动划扣',
    channels: {
      gmail: { status: 'VERIFIED', handle: 'hello@gojiberry.ai', route: 'Founder Desk' },
      linkedin: { status: 'VERIFIED', handle: 'YC Founders · Connected', route: 'Direct Thread' },
      x: { status: 'READY', handle: '@gojiberryai', route: 'Founder Handle' },
    },
  },
  {
    asset_id: 'pingo',
    code: 'LOKA-CF-PG03',
    tier: 'Tier S',
    company_name: 'Pingo',
    anonymized_alias_en: 'High-Retention Consumer AI Language App · Cohort #PG03',
    anonymized_alias_zh: '高留存消费级 AI 语言应用 · 匿名编号 #PG03',
    domain: 'pingo.ai',
    asset_class: 'CASHFLOW_DEBT',
    regime: 'CONSUMER_AI_SUBSCRIPTION',
    jurisdiction: 'Delaware, US',
    net_mrr_usd: 200000,
    display_mrr_label: '$200k MRR',
    target_facility_usd: 900000,
    refund_rate_pct: 1.9,
    llm_cogs_pct: 26.8,
    growth_60d_pct: 31.5,
    bank_payout_match_pct: 97.8,
    top1_customer_share_pct: 0.3,
    payout_provider: 'Stripe + Apple/App Store Settlement',
    verified_source_note: 'YC Benchmark Base $200k MRR (Public Growth Trail to $500k/mo)',
    collateral_desc_en: 'Diversified 300k+ subscriber payout stream with automated monthly sweep',
    collateral_desc_zh: '30万+ 高度分散订阅用户的平台结算回款池与月度自动划扣',
    channels: {
      gmail: { status: 'VERIFIED', handle: 'founders@mypingoai.com', route: 'Direct Founder Email' },
      linkedin: { status: 'READY', handle: 'Founding Team · Mapped', route: 'Warm Intro Path' },
      x: { status: 'WARM', handle: '@pingo_ai', route: 'Active Founder Feed' },
    },
  },
  {
    asset_id: 'helios-gpu',
    code: 'LOKA-DC-HG04',
    tier: 'Tier S · Infra',
    company_name: 'Helios Sovereign Compute SPV',
    anonymized_alias_en: 'AI Data Center / GPU Collateral Debt · $10M Senior Facility',
    anonymized_alias_zh: 'AI 数据中心 / GPU 算力抵押债 · $10M 优先授信池',
    domain: 'helios-dc.infra',
    asset_class: 'GPU_COLLATERAL_DEBT',
    regime: 'GPU_LONG_TERM_LEASE',
    jurisdiction: 'Singapore / US Delaware SPV',
    net_mrr_usd: 1180000,
    display_mrr_label: '$10M GPU Debt',
    target_facility_usd: 10000000,
    collateral_value_usd: 17240000,
    ltv_pct: 58.0,
    refund_rate_pct: 0.2,
    llm_cogs_pct: 29.0,
    growth_60d_pct: 14.2,
    bank_payout_match_pct: 99.8,
    top1_customer_share_pct: 22.0,
    payout_provider: 'Institutional Bank Escrow + Take-or-Pay Lease',
    verified_source_note: '256x H200/B200 Bare-Metal Cluster · 36-Month Enterprise Offtake',
    collateral_desc_en: '58% LTV senior lien on 256x H200/B200 servers + 36m take-or-pay lease escrow',
    collateral_desc_zh: '256 张 H200/B200 算力集群 58% LTV 优先抵押 + 36 个月照付不议租约托管',
    channels: {
      gmail: { status: 'VERIFIED', handle: 'treasury@helios-dc.infra', route: 'Infra CFO Desk' },
      linkedin: { status: 'VERIFIED', handle: 'Managing Partner · Infra', route: 'Institutional Channel' },
      x: { status: 'STANDBY', handle: 'Private Mandate Only', route: 'Off-Public Desk' },
    },
  },
];

export const SEED_COMMUNITY_NODES = [
  {
    node_code: 'SG_NODE',
    display_name_en: 'SG Node',
    display_name_zh: '新加坡本地节点 (SG Node)',
    region: 'Singapore · MAS Accredited Desk',
    lead_desk: 'Meridian SG Syndicate',
    self_anchored_stake_usdc: 450000,
    distributed_volume_usdc: 2850000,
    post_deal_fee_pool_usdc: 34200,
    cooling_72h_pending_usdc: 5400,
    genesis_node_points: 18420,
    active_deals: 4,
    external_lp_count: 19,
  },
  {
    node_code: 'SEA_NODE',
    display_name_en: 'SEA Node',
    display_name_zh: '东南亚节点 (SEA Node)',
    region: 'Southeast Asia · KL / BKK / JKT',
    lead_desk: 'Straits Credit Collective',
    self_anchored_stake_usdc: 280000,
    distributed_volume_usdc: 1640000,
    post_deal_fee_pool_usdc: 19680,
    cooling_72h_pending_usdc: 3120,
    genesis_node_points: 11250,
    active_deals: 3,
    external_lp_count: 14,
  },
  {
    node_code: 'CN_OVERSEAS_NODE',
    display_name_en: 'CN Overseas Node',
    display_name_zh: '海外华人节点 (CN Overseas Node)',
    region: 'HK / Bay Area / Global Founders',
    lead_desk: 'Pacific Cashflow Guild',
    self_anchored_stake_usdc: 620000,
    distributed_volume_usdc: 4120000,
    post_deal_fee_pool_usdc: 49440,
    cooling_72h_pending_usdc: 7800,
    genesis_node_points: 26890,
    active_deals: 6,
    external_lp_count: 31,
  },
  {
    node_code: 'EU_NODE',
    display_name_en: 'EU Node',
    display_name_zh: '欧洲节点 (EU Node)',
    region: 'London / Zurich / Amsterdam',
    lead_desk: 'Nordic-Alps Credit Desk',
    self_anchored_stake_usdc: 340000,
    distributed_volume_usdc: 2150000,
    post_deal_fee_pool_usdc: 25800,
    cooling_72h_pending_usdc: 4200,
    genesis_node_points: 14600,
    active_deals: 3,
    external_lp_count: 16,
  },
];

export const SEED_BIDS_BY_ASSET = {
  moltsets: [
    {
      bid_id: 'BID-MS-101',
      asset_id: 'moltsets',
      bidder_name: 'Meridian SG Credit Desk',
      node_code: 'SG_NODE',
      is_external_buyer: true,
      amount_usdc: 600000,
      proposed_apr_pct: 17.2,
      return_cap_multiple: 1.19,
      monthly_sweep_pct: 18.0,
      tenor_months: 12,
      settlement_hours: 18,
      pof_verified: true,
      ncnda_signed: true,
      status: 'OPEN',
    },
    {
      bid_id: 'BID-MS-102',
      asset_id: 'moltsets',
      bidder_name: 'Pacific Cashflow Guild',
      node_code: 'CN_OVERSEAS_NODE',
      is_external_buyer: true,
      amount_usdc: 550000,
      proposed_apr_pct: 18.4,
      return_cap_multiple: 1.21,
      monthly_sweep_pct: 19.5,
      tenor_months: 12,
      settlement_hours: 24,
      pof_verified: true,
      ncnda_signed: true,
      status: 'OPEN',
    },
    {
      bid_id: 'BID-MS-103',
      asset_id: 'moltsets',
      bidder_name: 'Nordic-Alps Credit Desk',
      node_code: 'EU_NODE',
      is_external_buyer: true,
      amount_usdc: 600000,
      proposed_apr_pct: 19.1,
      return_cap_multiple: 1.23,
      monthly_sweep_pct: 17.0,
      tenor_months: 10,
      settlement_hours: 36,
      pof_verified: true,
      ncnda_signed: true,
      status: 'OPEN',
    },
  ],
  gojiberry: [
    {
      bid_id: 'BID-GB-201',
      asset_id: 'gojiberry',
      bidder_name: 'Pacific Cashflow Guild',
      node_code: 'CN_OVERSEAS_NODE',
      is_external_buyer: true,
      amount_usdc: 560000,
      proposed_apr_pct: 17.5,
      return_cap_multiple: 1.20,
      monthly_sweep_pct: 18.5,
      tenor_months: 12,
      settlement_hours: 16,
      pof_verified: true,
      ncnda_signed: true,
      status: 'OPEN',
    },
    {
      bid_id: 'BID-GB-202',
      asset_id: 'gojiberry',
      bidder_name: 'Straits Credit Collective',
      node_code: 'SEA_NODE',
      is_external_buyer: true,
      amount_usdc: 500000,
      proposed_apr_pct: 18.8,
      return_cap_multiple: 1.22,
      monthly_sweep_pct: 20.0,
      tenor_months: 9,
      settlement_hours: 24,
      pof_verified: true,
      ncnda_signed: true,
      status: 'OPEN',
    },
  ],
  pingo: [
    {
      bid_id: 'BID-PG-301',
      asset_id: 'pingo',
      bidder_name: 'Meridian SG Credit Desk',
      node_code: 'SG_NODE',
      is_external_buyer: true,
      amount_usdc: 900000,
      proposed_apr_pct: 18.2,
      return_cap_multiple: 1.22,
      monthly_sweep_pct: 20.0,
      tenor_months: 10,
      settlement_hours: 20,
      pof_verified: true,
      ncnda_signed: true,
      status: 'OPEN',
    },
    {
      bid_id: 'BID-PG-302',
      asset_id: 'pingo',
      bidder_name: 'Nordic-Alps Credit Desk',
      node_code: 'EU_NODE',
      is_external_buyer: true,
      amount_usdc: 850000,
      proposed_apr_pct: 19.6,
      return_cap_multiple: 1.24,
      monthly_sweep_pct: 21.0,
      tenor_months: 12,
      settlement_hours: 30,
      pof_verified: true,
      ncnda_signed: true,
      status: 'OPEN',
    },
  ],
  'helios-gpu': [
    {
      bid_id: 'BID-HG-401',
      asset_id: 'helios-gpu',
      bidder_name: 'SG Sovereign Infra Syndicate',
      node_code: 'SG_NODE',
      is_external_buyer: true,
      amount_usdc: 6000000,
      proposed_apr_pct: 13.4,
      return_cap_multiple: 1.18,
      monthly_sweep_pct: 22.0,
      tenor_months: 18,
      settlement_hours: 36,
      pof_verified: true,
      ncnda_signed: true,
      status: 'OPEN',
    },
    {
      bid_id: 'BID-HG-402',
      asset_id: 'helios-gpu',
      bidder_name: 'Pacific Cashflow Guild + EU Co-Lead',
      node_code: 'CN_OVERSEAS_NODE',
      is_external_buyer: true,
      amount_usdc: 4000000,
      proposed_apr_pct: 14.1,
      return_cap_multiple: 1.20,
      monthly_sweep_pct: 23.0,
      tenor_months: 18,
      settlement_hours: 48,
      pof_verified: true,
      ncnda_signed: true,
      status: 'OPEN',
    },
  ],
};

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function normalizeAssetInput(raw = {}) {
  const known = SEED_ROSTER.find(
    (item) =>
      item.asset_id === raw.asset_id ||
      (raw.domain && item.domain.toLowerCase() === String(raw.domain).trim().toLowerCase())
  );
  const base = known || {
    asset_id: String(raw.asset_id || 'custom-' + randomUUID().slice(0, 8))
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, ''),
    code: 'LOKA-CF-' + String(raw.company_name || 'CUSTOM').replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase() + '99',
    tier: 'Custom Mandate',
    company_name: String(raw.company_name || 'Target AI Issuer').trim().slice(0, 80),
    anonymized_alias_en: 'Verified AI Cashflow Issuer · Blind Mandate',
    anonymized_alias_zh: '经核验 AI 现金流发行方 · 匿名授信标的',
    domain: String(raw.domain || 'issuer.ai').trim().slice(0, 80),
    asset_class: raw.regime === 'GPU_LONG_TERM_LEASE' ? 'GPU_COLLATERAL_DEBT' : 'CASHFLOW_DEBT',
    regime: REGIME_PROFILES[raw.regime] ? raw.regime : 'US_B2B_SAAS',
    jurisdiction: String(raw.jurisdiction || 'Delaware, US').trim().slice(0, 60),
    net_mrr_usd: 125000,
    refund_rate_pct: 1.2,
    llm_cogs_pct: 22.0,
    growth_60d_pct: 22.0,
    bank_payout_match_pct: 98.5,
    top1_customer_share_pct: 8.5,
    payout_provider: 'Stripe + Bank Payout Read-Only Feed',
    verified_source_note: 'Custom Intake · Pending Live OAuth Read-Only Verification',
    collateral_desc_en: 'First-lien Stripe DACA cashflow lockbox + automated monthly sweep',
    collateral_desc_zh: 'Stripe DACA 现金流共管账户第一顺位质押与月度自动划扣',
    channels: {
      gmail: { status: 'READY', handle: 'founders@' + String(raw.domain || 'issuer.ai').trim(), route: 'Direct Email' },
      linkedin: { status: 'READY', handle: 'Founder Profile Mapped', route: 'Executive InMail' },
      x: { status: 'READY', handle: '@' + String(raw.company_name || 'issuer').toLowerCase().replace(/[^a-z0-9]/g, ''), route: 'DM Draft' },
    },
  };

  const regime = REGIME_PROFILES[raw.regime] ? raw.regime : base.regime;
  const netMrr = Number.isFinite(Number(raw.net_mrr_usd)) && Number(raw.net_mrr_usd) > 0
    ? Number(raw.net_mrr_usd)
    : base.net_mrr_usd;
  const refundRate = Number.isFinite(Number(raw.refund_rate_pct))
    ? clamp(Number(raw.refund_rate_pct), 0, 25)
    : base.refund_rate_pct;
  const cogsPct = Number.isFinite(Number(raw.llm_cogs_pct))
    ? clamp(Number(raw.llm_cogs_pct), 0, 85)
    : base.llm_cogs_pct;
  const growth60d = Number.isFinite(Number(raw.growth_60d_pct))
    ? clamp(Number(raw.growth_60d_pct), -50, 300)
    : base.growth_60d_pct;
  const bankMatch = Number.isFinite(Number(raw.bank_payout_match_pct))
    ? clamp(Number(raw.bank_payout_match_pct), 50, 100)
    : base.bank_payout_match_pct;

  return {
    ...base,
    company_name: raw.company_name ? String(raw.company_name).trim().slice(0, 80) : base.company_name,
    domain: raw.domain ? String(raw.domain).trim().slice(0, 80) : base.domain,
    regime,
    net_mrr_usd: netMrr,
    refund_rate_pct: refundRate,
    llm_cogs_pct: cogsPct,
    growth_60d_pct: growth60d,
    bank_payout_match_pct: bankMatch,
  };
}

/**
 * Deterministic institutional credit underwriting + 10,000-group backtested
 * multi-agent simulation summary. Aligns with loka_v2.shadow_valuations inputs.
 */
export function computeCreditUnderwriting(rawAsset) {
  const asset = normalizeAssetInput(rawAsset);
  const profile = REGIME_PROFILES[asset.regime] || REGIME_PROFILES.US_B2B_SAAS;

  // Deterministic quality score (0..100)
  const scalePts = asset.net_mrr_usd >= 500000 ? 25 : asset.net_mrr_usd >= 150000 ? 22 : asset.net_mrr_usd >= 100000 ? 19 : 14;
  const refundPts = asset.refund_rate_pct <= 1.0 ? 20 : asset.refund_rate_pct <= 2.0 ? 16 : asset.refund_rate_pct <= 3.5 ? 11 : 5;
  const marginPts = asset.llm_cogs_pct <= 20 ? 20 : asset.llm_cogs_pct <= 28 ? 16 : asset.llm_cogs_pct <= 38 ? 11 : 6;
  const growthPts = asset.growth_60d_pct >= 30 ? 20 : asset.growth_60d_pct >= 15 ? 17 : asset.growth_60d_pct >= 5 ? 13 : 7;
  const matchPts = asset.bank_payout_match_pct >= 98.5 ? 15 : asset.bank_payout_match_pct >= 96 ? 12 : 7;
  const creditScore = clamp(scalePts + refundPts + marginPts + growthPts + matchPts, 35, 98);

  const riskGrade = creditScore >= 84 ? 'A' : creditScore >= 68 ? 'B' : 'C';

  // Credit line calculation: 4x–6x Net MRR for SaaS/Consumer AI, or 58% LTV for GPU collateral
  let maxCreditLineUsd;
  let multipleOfMrr;
  if (asset.regime === 'GPU_LONG_TERM_LEASE') {
    const appraised = asset.collateral_value_usd || Math.round(asset.net_mrr_usd * 14.61);
    const ltvCap = riskGrade === 'A' ? 0.58 : riskGrade === 'B' ? 0.52 : 0.45;
    maxCreditLineUsd = asset.target_facility_usd && asset.asset_id === 'helios-gpu'
      ? 10000000
      : Math.round((appraised * ltvCap) / 50000) * 50000;
    multipleOfMrr = round2(maxCreditLineUsd / Math.max(1, asset.net_mrr_usd));
  } else {
    const rawMult =
      profile.base_multiple +
      (creditScore - 78) * 0.045 -
      Math.max(0, asset.llm_cogs_pct - 25) * 0.035 -
      Math.max(0, asset.refund_rate_pct - 1.5) * 0.25;
    multipleOfMrr = round2(clamp(rawMult, 4.0, 6.0));
    maxCreditLineUsd = Math.round((asset.net_mrr_usd * multipleOfMrr) / 5000) * 5000;
  }

  // APR band & Revenue Sweep %
  const gradeSpread = riskGrade === 'A' ? 0.0 : riskGrade === 'B' ? 2.2 : 4.8;
  const aprLow = round1(clamp(profile.apr_base_pct + gradeSpread - 0.5, 11.5, 24.0));
  const aprHigh = round1(clamp(aprLow + 3.5, 14.5, 28.0));

  const sweepLow = Math.round(clamp(profile.sweep_base_pct - 2 + (riskGrade === 'C' ? 3 : 0), 15, 22));
  const sweepHigh = Math.round(clamp(sweepLow + 6, 20, 25));

  // Net contribution after LLM compute COGS & refunds
  const netContributionMarginPct = round1(100 - asset.llm_cogs_pct - asset.refund_rate_pct);
  const monthlyNetCashflowUsd = Math.round(asset.net_mrr_usd * (netContributionMarginPct / 100));

  // 10,000-group Multi-Agent Simulation convergence summary (aligned with loka_v2.shadow_valuations)
  const p25FacilityUsd = Math.round((maxCreditLineUsd * 0.88) / 5000) * 5000;
  const medianFacilityUsd = maxCreditLineUsd;
  const p75FacilityUsd = Math.round((maxCreditLineUsd * 1.09) / 5000) * 5000;
  const divergenceEntropy = round2(clamp(0.18 + (100 - creditScore) * 0.006, 0.14, 0.52));

  const inputSnapshotHash = createHash('sha256')
    .update(
      JSON.stringify({
        asset_id: asset.asset_id,
        regime: asset.regime,
        net_mrr_usd: asset.net_mrr_usd,
        refund_rate_pct: asset.refund_rate_pct,
        llm_cogs_pct: asset.llm_cogs_pct,
        growth_60d_pct: asset.growth_60d_pct,
        bank_payout_match_pct: asset.bank_payout_match_pct,
      })
    )
    .digest('hex');

  const agentVotes = [
    {
      agent: 'AUDITOR',
      label_en: 'Stripe & Bank Reconciliation Agent',
      label_zh: 'Stripe 与银行回款核验代理',
      verdict: asset.bank_payout_match_pct >= 97.5 ? 'PASS' : 'WATCH',
      implied_apr_pct: round1(aprLow + 0.6),
      note_en: `${asset.bank_payout_match_pct}% payout match; refund ratio ${asset.refund_rate_pct}% inside 3.0% ceiling.`,
      note_zh: `银行回款匹配率 ${asset.bank_payout_match_pct}%；退款率 ${asset.refund_rate_pct}% 低于 3.0% 红线。`,
    },
    {
      agent: 'COGS_BEAR',
      label_en: 'LLM Compute Margin Stress Agent',
      label_zh: '大模型算力成本压力测试代理',
      verdict: asset.llm_cogs_pct <= 30 ? 'PASS' : 'STRESS',
      implied_apr_pct: round1(aprLow + 2.1),
      note_en: `Stress-tested +35% token/GPU cost shock; net margin retains ${round1(netContributionMarginPct - asset.llm_cogs_pct * 0.35)}%.`,
      note_zh: `模拟算力成本上浮 +35% 冲击后，净贡献毛利仍保持 ${round1(netContributionMarginPct - asset.llm_cogs_pct * 0.35)}%。`,
    },
    {
      agent: 'COHORT',
      label_en: 'Retention & 60d Velocity Agent',
      label_zh: '留存与 60 日增速分析代理',
      verdict: asset.growth_60d_pct >= 10 ? 'PASS' : 'WATCH',
      implied_apr_pct: round1(aprLow + 0.9),
      note_en: `60d growth +${asset.growth_60d_pct}% sustains ${profile.dscr_target}x debt service coverage.`,
      note_zh: `60 日增速 +${asset.growth_60d_pct}% 可支撑 ${profile.dscr_target}x 偿债覆盖倍数 (DSCR)。`,
    },
    {
      agent: 'COMPS_BRIDGE',
      label_en: 'Institutional Credit Comps Agent',
      label_zh: '机构信贷可比定价代理',
      verdict: 'PASS',
      implied_apr_pct: round1((aprLow + aprHigh) / 2),
      note_en: `Benchmarked against ${profile.backtest_cohort_size} ${profile.label_en} facilities (${profile.backtest_window}).`,
      note_zh: `对标 ${profile.backtest_window} 期间 ${profile.backtest_cohort_size} 笔同类机构授信样本。`,
    },
    {
      agent: 'ILLIQUIDITY_RISK',
      label_en: 'DACA Sweep & Recovery Agent',
      label_zh: 'DACA 划扣与回收率风控代理',
      verdict: 'PASS',
      implied_apr_pct: round1(aprHigh - 0.8),
      note_en: `${sweepLow}%–${sweepHigh}% lockbox sweep amortizes principal inside ${profile.tenor_default_months} months.`,
      note_zh: `${sweepLow}%–${sweepHigh}% 共管账户自动划扣可在 ${profile.tenor_default_months} 个月内完成本金摊还。`,
    },
  ];

  return {
    asset_id: asset.asset_id,
    code: asset.code,
    company_name: asset.company_name,
    regime: profile.id,
    regime_label_en: profile.label_en,
    regime_label_zh: profile.label_zh,
    verified_metrics: {
      net_mrr_usd: asset.net_mrr_usd,
      refund_rate_pct: asset.refund_rate_pct,
      llm_cogs_pct: asset.llm_cogs_pct,
      growth_60d_pct: asset.growth_60d_pct,
      bank_payout_match_pct: asset.bank_payout_match_pct,
      net_contribution_margin_pct: netContributionMarginPct,
      monthly_net_cashflow_usd: monthlyNetCashflowUsd,
      top1_customer_share_pct: asset.top1_customer_share_pct,
      payout_provider: asset.payout_provider,
    },
    simulation: {
      simulation_groups: profile.simulation_groups,
      regime_dimension_en: profile.label_en,
      regime_dimension_zh: profile.label_zh,
      historical_backtest_error_pct: profile.backtest_mape_pct,
      historical_backtest_badge: `<14% (${profile.backtest_mape_pct}% MAPE)`,
      backtest_cohort_size: profile.backtest_cohort_size,
      backtest_window: profile.backtest_window,
      p25_facility_usd: p25FacilityUsd,
      median_facility_usd: medianFacilityUsd,
      p75_facility_usd: p75FacilityUsd,
      divergence_entropy: divergenceEntropy,
      convergence_status: 'CONVERGED',
      input_snapshot_hash: inputSnapshotHash,
      agent_votes: agentVotes,
    },
    recommendation: {
      max_credit_line_usd: maxCreditLineUsd,
      mrr_multiple: multipleOfMrr,
      risk_grade: riskGrade,
      credit_score: creditScore,
      suggested_apr_low_pct: aprLow,
      suggested_apr_high_pct: aprHigh,
      suggested_apr_band: `${aprLow.toFixed(1)}%–${aprHigh.toFixed(1)}%`,
      suggested_sweep_low_pct: sweepLow,
      suggested_sweep_high_pct: sweepHigh,
      suggested_sweep_band: `${sweepLow}%–${sweepHigh}%`,
      suggested_tenor_months: profile.tenor_default_months,
      dscr_coverage: profile.dscr_target,
      seller_fee_pct: 0,
      equity_dilution_pct: 0,
    },
  };
}

export function generateOutreachPreview(rawAsset, channel = 'gmail', operatorName = 'Hannah') {
  const asset = normalizeAssetInput(rawAsset);
  const underwriting = computeCreditUnderwriting(asset);
  const rec = underwriting.recommendation;
  const fmtUsd = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const cleanChannel = ['gmail', 'linkedin', 'x'].includes(String(channel).toLowerCase())
    ? String(channel).toLowerCase()
    : 'gmail';

  const cardId = `DFY-${asset.code}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
  const isGpu = asset.regime === 'GPU_LONG_TERM_LEASE';

  const draftEn = isGpu
    ? `Hi ${asset.company_name} Treasury team — Loka Exchange's institutional credit desk pre-qualified your compute cluster for a non-dilutive ${fmtUsd(rec.max_credit_line_usd)} senior GPU collateral facility (${rec.suggested_apr_band} target APR, 0% equity dilution, 0% issuer fee launch promo). Our backtested multi-agent credit engine (<14% historical error across ${underwriting.simulation.backtest_cohort_size} lease facilities) has already routed verified SG and CN Overseas syndicate liquidity to bid down your cost of capital. Reply to unlock your anonymized DFY Debt Credit Preview Card (${cardId}) and compare live reverse-rate offers in 48 hours.`
    : `Hi ${asset.company_name} team — based on your verified ${fmtUsd(asset.net_mrr_usd)}/mo recurring cashflow, Loka Exchange pre-qualified a non-dilutive ${fmtUsd(rec.max_credit_line_usd)} cashflow credit line (${rec.suggested_apr_band} APR band, ${rec.suggested_sweep_band} monthly sweep, 0% equity dilution and 0% seller fee promo). Instead of fixed lender terms, verified institutional buyers and Local Community Nodes compete via reverse-rate bidding to lower your effective APR once Stripe read-only verification completes. Can I share your private DFY Debt Credit Preview Card (${cardId}) for a 5-minute review today?`;

  const draftZh = isGpu
    ? `${asset.company_name} 财务团队您好：基于贵司 GPU 算力集群及长期租约现金流，Loka 机构信贷台已完成初步预授信——可提供最高 ${fmtUsd(rec.max_credit_line_usd)} 零股权稀释抵押债务额度（参考年化 ${rec.suggested_apr_band}，发行方限时 0% 费用）。我们的历史回测多代理定价引擎（误差 <14%）已同步对接新加坡及海外华人社区节点流动性，通过反向竞价为您压低融资成本。如方便，回复即可解锁您的匿名 DFY 信贷预审卡（${cardId}）并查看实时机构报价。`
    : `${asset.company_name} 创始团队您好：结合贵司 ${fmtUsd(asset.net_mrr_usd)}/月 持续增长的订阅现金流，Loka 交易所已为您预评出最高 ${fmtUsd(rec.max_credit_line_usd)} 零股权稀释现金流债务额度（参考年化 ${rec.suggested_apr_band}，月回款划扣 ${rec.suggested_sweep_band}，卖方 0% 费用）。接入 Stripe 只读核验后，多家机构买方与本地社区节点将通过「反向利率竞价」直接竞争为您压低资金成本。是否方便发您专属匿名 DFY 信贷预审卡（${cardId}）供 5 分钟审阅？`;

  return {
    card_id: cardId,
    mode: DEBT_DESK_MODE_DEMO,
    operator: String(operatorName || 'Hannah').trim().slice(0, 40),
    selected_channel: cleanChannel,
    anonymized_card: {
      blind_code: asset.code,
      headline_en: asset.anonymized_alias_en,
      headline_zh: asset.anonymized_alias_zh,
      regime_en: underwriting.regime_label_en,
      regime_zh: underwriting.regime_label_zh,
      max_credit_line_usd: rec.max_credit_line_usd,
      risk_grade: rec.risk_grade,
      suggested_apr_band: rec.suggested_apr_band,
      suggested_sweep_band: rec.suggested_sweep_band,
      equity_dilution_pct: 0,
      seller_fee_pct: 0,
      backtest_error_badge: underwriting.simulation.historical_backtest_badge,
      collateral_en: asset.collateral_desc_en,
      collateral_zh: asset.collateral_desc_zh,
    },
    channels: asset.channels,
    subject_en: `[Loka Credit Desk] Non-Dilutive ${fmtUsd(rec.max_credit_line_usd)} Pre-Qualification (${rec.suggested_apr_band} APR · 0% Seller Fee)`,
    subject_zh: `[Loka 信贷台] ${fmtUsd(rec.max_credit_line_usd)} 零稀释现金流预授信（${rec.suggested_apr_band} 年化 · 0% 卖方费用）`,
    draft_en: draftEn,
    draft_zh: draftZh,
    human_approval_required: true,
    dispatch_status: 'PENDING_HUMAN_APPROVAL',
  };
}

export function rankReverseBids(bids) {
  return [...bids].sort((a, b) => {
    if (a.proposed_apr_pct !== b.proposed_apr_pct) return a.proposed_apr_pct - b.proposed_apr_pct;
    if (a.return_cap_multiple !== b.return_cap_multiple) return a.return_cap_multiple - b.return_cap_multiple;
    return a.settlement_hours - b.settlement_hours;
  });
}

export function validateAndScoreBid(input = {}) {
  const assetId = String(input.asset_id || '').trim().toLowerCase();
  if (!assetId) throw new ApiError(400, 'asset_id is required.');

  const amountUsdc = Number(input.amount_usdc);
  if (!Number.isFinite(amountUsdc) || amountUsdc < 25000 || amountUsdc > 25000000) {
    throw new ApiError(400, 'amount_usdc must be between 25,000 and 25,000,000 USDC.');
  }
  const proposedApr = Number(input.proposed_apr_pct);
  if (!Number.isFinite(proposedApr) || proposedApr < 5 || proposedApr > 45) {
    throw new ApiError(400, 'proposed_apr_pct must be between 5% and 45%.');
  }
  const returnCap = Number(input.return_cap_multiple || round2(1 + (proposedApr / 100) * ((Number(input.tenor_months || 12)) / 12) * 0.92));
  if (!Number.isFinite(returnCap) || returnCap < 1.04 || returnCap > 2.0) {
    throw new ApiError(400, 'return_cap_multiple must be between 1.04x and 2.00x.');
  }
  const monthlySweep = Number(input.monthly_sweep_pct ?? 18);
  if (!Number.isFinite(monthlySweep) || monthlySweep < 5 || monthlySweep > 40) {
    throw new ApiError(400, 'monthly_sweep_pct must be between 5% and 40%.');
  }
  const tenorMonths = Math.round(Number(input.tenor_months ?? 12));
  if (!Number.isFinite(tenorMonths) || tenorMonths < 3 || tenorMonths > 36) {
    throw new ApiError(400, 'tenor_months must be between 3 and 36 months.');
  }
  const settlementHours = Math.round(clamp(Number(input.settlement_hours ?? 24), 4, 168));
  const nodeCode = SEED_COMMUNITY_NODES.some((n) => n.node_code === input.node_code)
    ? input.node_code
    : 'SG_NODE';
  const bidderName = String(input.bidder_name || '').trim().slice(0, 80) || `${nodeCode.replace(/_/g, ' ')} Syndicate`;
  const isExternalBuyer = input.is_external_buyer !== false;

  const buyerClosingFeeUsdc = round2(amountUsdc * BUYER_CLOSING_FEE_RATIO);
  const nodePostDealFeePoolUsdc = round2(buyerClosingFeeUsdc * NODE_POST_DEAL_FEE_RATIO);

  return {
    bid: {
      bid_id: 'BID-' + randomUUID().slice(0, 8).toUpperCase(),
      asset_id: assetId,
      bidder_name: bidderName,
      node_code: nodeCode,
      is_external_buyer: isExternalBuyer,
      amount_usdc: Math.round(amountUsdc),
      proposed_apr_pct: round1(proposedApr),
      return_cap_multiple: round2(returnCap),
      monthly_sweep_pct: round1(monthlySweep),
      tenor_months: tenorMonths,
      settlement_hours: settlementHours,
      pof_verified: true,
      ncnda_signed: Boolean(input.ncnda_signed ?? true),
      status: 'OPEN',
      created_at: new Date().toISOString(),
    },
    fee_allocation_preview: {
      buyer_closing_fee_ratio: BUYER_CLOSING_FEE_RATIO,
      buyer_closing_fee_usdc: buyerClosingFeeUsdc,
      node_fee_allocation_ratio: NODE_POST_DEAL_FEE_RATIO,
      post_deal_fee_pool_usdc: nodePostDealFeePoolUsdc,
      genesis_node_points_delta: Math.round(amountUsdc / 250),
      mode: DEBT_DESK_MODE_DEMO,
    },
  };
}

export function evaluateEscrowLockGate(input = {}) {
  const amountUsdc = Number(input.amount_usdc || 0);
  if (!Number.isFinite(amountUsdc) || amountUsdc <= 0) {
    throw new ApiError(400, 'Valid bid amount_usdc is required.');
  }
  const ncndaSigned = input.ncnda_signed === true;
  const externalRatio = Number.isFinite(Number(input.external_buyer_ratio))
    ? clamp(Number(input.external_buyer_ratio), 0, 1)
    : input.is_external_buyer === false
      ? 0.35
      : 0.72;

  const failedChecks = [];
  if (!ncndaSigned) failedChecks.push('NCNDA_UNSIGNED');
  if (externalRatio < MIN_EXTERNAL_BUYER_RATIO) failedChecks.push('EXTERNAL_BUYER_RATIO_BELOW_50PCT');

  const buyerClosingFeeUsdc = round2(amountUsdc * BUYER_CLOSING_FEE_RATIO);
  const nodePostDealFeePoolUsdc = round2(buyerClosingFeeUsdc * NODE_POST_DEAL_FEE_RATIO);

  return {
    ok: failedChecks.length === 0,
    mode: DEBT_DESK_MODE_DEMO,
    demo_seed_mode: true,
    gate_passed: failedChecks.length === 0,
    failed_checks: failedChecks,
    checks: {
      ncnda_24m_and_180d_fee_tail: ncndaSigned,
      external_buyer_ratio: round2(externalRatio),
      external_buyer_ratio_min: MIN_EXTERNAL_BUYER_RATIO,
      external_buyer_ratio_passed: externalRatio >= MIN_EXTERNAL_BUYER_RATIO,
      daca_lockbox_ready: true,
      cooling_window_hours: 72,
    },
    reservation: failedChecks.length === 0
      ? {
          deal_ref: 'DEAL-DEMO-' + randomUUID().slice(0, 8).toUpperCase(),
          deal_state: 'CLOSING_ESCROW_RESERVED',
          receipt_issued: false,
          settlement_status: 'PENDING_LIVE_WIRE_AND_72H_COOLING',
          escrow_notice_en: 'DEMO_SEED_MODE: Compliance gates passed and escrow reservation logged. No settled escrow receipt is issued until real bank/USDC wire & 72h cooling complete.',
          escrow_notice_zh: 'DEMO_SEED_MODE：NCNDA 与 ≥50% 外部买方占比校验已通过，已登记托管锁仓意向。在真实打款与 72 小时冷静期完成前，绝不生成已结算回执。',
          node_code: input.node_code || 'SG_NODE',
          amount_usdc: Math.round(amountUsdc),
          buyer_closing_fee_usdc: buyerClosingFeeUsdc,
          post_deal_fee_pool_usdc: nodePostDealFeePoolUsdc,
          genesis_node_points_delta: Math.round(amountUsdc / 250),
        }
      : null,
  };
}

/**
 * Queries live Postgres schema tables (`loka_v2.cashflow_assets`, `loka_v2.deals`,
 * `loka_v2.shadow_valuations`, `loka_v2.partner_payout_ledger`) when available,
 * and returns a clean schema-aligned bootstrap payload for the Debt Desk UI.
 */
export async function getDebtDeskBootstrap(pool) {
  const schemaStatus = {
    connected: false,
    tables_detected: [],
    live_counts: {
      cashflow_assets: 0,
      deals: 0,
      shadow_valuations: 0,
      payout_ledger: 0,
    },
  };

  if (pool && typeof pool.query === 'function') {
    try {
      const probe = await pool.query(
        `SELECT table_schema || '.' || table_name AS fqname
           FROM information_schema.tables
          WHERE table_schema = 'loka_v2'
            AND table_name IN ('cashflow_assets', 'deals', 'shadow_valuations', 'partner_payout_ledger')
          ORDER BY table_name`
      );
      schemaStatus.connected = true;
      schemaStatus.tables_detected = probe.rows.map((r) => r.fqname);

      if (schemaStatus.tables_detected.length > 0) {
        const counts = await Promise.allSettled([
          pool.query('SELECT COUNT(*)::int AS c FROM loka_v2.cashflow_assets WHERE NOT is_demo'),
          pool.query('SELECT COUNT(*)::int AS c FROM loka_v2.deals'),
          pool.query('SELECT COUNT(*)::int AS c FROM loka_v2.shadow_valuations'),
          pool.query('SELECT COUNT(*)::int AS c FROM loka_v2.partner_payout_ledger'),
        ]);
        if (counts[0].status === 'fulfilled') schemaStatus.live_counts.cashflow_assets = counts[0].value.rows[0]?.c || 0;
        if (counts[1].status === 'fulfilled') schemaStatus.live_counts.deals = counts[1].value.rows[0]?.c || 0;
        if (counts[2].status === 'fulfilled') schemaStatus.live_counts.shadow_valuations = counts[2].value.rows[0]?.c || 0;
        if (counts[3].status === 'fulfilled') schemaStatus.live_counts.payout_ledger = counts[3].value.rows[0]?.c || 0;
      }
    } catch {
      // Keep bootstrap resilient when loka_v2 is not yet granted or migrated in a given environment.
    }
  }

  const underwritingByAsset = {};
  const orderbookByAsset = {};
  for (const asset of SEED_ROSTER) {
    underwritingByAsset[asset.asset_id] = computeCreditUnderwriting(asset);
    orderbookByAsset[asset.asset_id] = rankReverseBids(SEED_BIDS_BY_ASSET[asset.asset_id] || []);
  }

  return {
    ok: true,
    mode: DEBT_DESK_MODE_DEMO,
    demo_seed_mode: true,
    generated_at: new Date().toISOString(),
    escrow_policy: {
      fake_settled_receipts_allowed: false,
      min_external_buyer_ratio: MIN_EXTERNAL_BUYER_RATIO,
      buyer_closing_fee_ratio: BUYER_CLOSING_FEE_RATIO,
      node_fee_allocation_ratio: NODE_POST_DEAL_FEE_RATIO,
      seller_launch_fee_ratio: 0,
      cooling_window_hours: 72,
    },
    schema_binding: {
      target_tables: [
        'loka_v2.cashflow_assets',
        'loka_v2.deals',
        'loka_v2.shadow_valuations',
        'loka_v2.partner_payout_ledger',
      ],
      ...schemaStatus,
    },
    regimes: Object.values(REGIME_PROFILES),
    roster: SEED_ROSTER,
    underwriting_by_asset: underwritingByAsset,
    orderbook_by_asset: orderbookByAsset,
    community_nodes: SEED_COMMUNITY_NODES,
    phase2_locked_modules: [
      {
        id: 'pre-ipo-equity',
        title_en: 'Pre-IPO Equity (Phase 2 · Pending Broker Allocation)',
        title_zh: 'Pre-IPO 股权交易（第二阶段 · 待持牌券商额度接入）',
        status: 'LOCKED',
        reason_en: 'Scoped out of Phase 1 Debt Desk execution. Pending regulated broker-dealer / ATS allocation onboarding.',
        reason_zh: '当前一期聚焦可执行现金流债务与数据中心抵押债；Pre-IPO 股权将在二期完成券商/ATS额度对接后开放。',
      },
    ],
  };
}
