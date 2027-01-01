// Loka V12 A2A Privacy Exchange — Pure Quantitative Engine, Single-Source Orderbook,
// Portfolio Accounting, Twin Limit State Machine, Stress Diagnostics & v11->v12 State Migration.
// Zero DOM dependencies — directly importable in Node.js unit tests.

export const SCHEMA_VERSION = 12;
export const STORAGE_KEY_V11 = 'loka_a2a_v11_state';
export const STORAGE_KEY_V12 = 'loka_a2a_v12_state';
export const USD_SAVINGS_APY = 0.045;

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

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
  const hex1 = hashCode(String(seed) + ':a').toString(16).padStart(8, '0').slice(0, 4);
  const hex2 = hashCode(String(seed) + ':b').toString(16).padStart(8, '0').slice(0, 4);
  return `0x${hex1}…${hex2}`;
}

export function csvEscape(val) {
  let s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replaceAll('"', '""')}"`;
}

// Semantic tone keys resolved by CSS variables in both dark & light themes (>5.2:1 contrast)
export const ICON_TONES = ['emerald', 'sky', 'teal', 'amber', 'violet', 'rose', 'indigo'];

export const SEED_FALLBACK_ASSETS = [
  { domain: 'pingo.ai', name: 'Pingo', category: 'Consumer AI Language', mrr: 200000, growth: 31.5 },
  { domain: 'sembly.ai', name: 'Sembly AI', category: 'Enterprise Meeting AI', mrr: 143000, growth: 18.5 },
  { domain: 'moltsets.com', name: 'MoltSets', category: 'B2B AI Workflow SaaS', mrr: 118141, growth: 42.8 },
  { domain: 'gojiberry.ai', name: 'Gojiberry AI', category: 'AI GTM & Sales Agents', mrr: 112000, growth: 44.0 },
  { domain: 'patientdesk.ai', name: 'Patientdesk.ai', category: 'AI Clinic Voice Desk', mrr: 50000, growth: 39.0 },
  { domain: 'screenpipe.com', name: 'screenpipe', category: 'AI Memory Infrastructure', mrr: 50000, growth: 65.0 },
  { domain: 'larkagents.com', name: 'Lark', category: 'Supply Chain AI Agents', mrr: 20900, growth: 104.0 },
];

export const PREIPO_POOLS = [
  {
    id: 'preipo-databricks',
    code: 'DB',
    tone: 'rose',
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
    tone: 'indigo',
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
    tone: 'sky',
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
    tone: 'emerald',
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
    tone: 'emerald',
    nameZh: 'US AI SaaS 联合现金流大单 #01',
    nameEn: 'US AI SaaS Cashflow Vault #01',
    targetUsd: 1200000,
    filledUsd: 888000,
    agentCount: 42,
    tgAgents: 26,
    onchainAgents: 16,
    estReturnPct: '15.8%',
    returnKind: 'apr',
    estNumericPct: 15.8,
    defaultMinThreshold: 14.5,
    thresholdRange: { min: 10, max: 20, step: 0.5 },
    gasPerAgentUsd: 4.2,
    tenorZh: '12 个月 · 按月自动回款',
    tenorEn: '12m · Monthly Auto-Payout',
    blindHash: '0x7e4a…c910',
    spark: [24, 36, 48, 55, 63, 70, 74],
    negotiationRounds: [
      {
        round: 1,
        titleZh: '① 底线核验',
        titleEn: '① Mandate Floor Check',
        statusTag: 'IN_RANGE · PASS',
        buyerZh: '核验硬门槛：核验月收 > $100K、Loka 首损保护 ≥ 20%，全程隐匿我方钱包与主体。',
        buyerEn: 'Check hard floor: verified MRR > $100K, Loka first-loss ≥ 20%, buyer wallet masked.',
        sellerZh: '确认达标：仅回传 ZKP 范围证明（IN_RANGE），并校验买方 AIUSD 准备金区间 ≥ $50K。',
        sellerEn: 'Confirmed via ZKP range proof (IN_RANGE); verified buyer AIUSD reserve tier ≥ $50K.',
        zkpClaim: {
          proof_type: 'RANGE_ATTESTATION',
          verified: { mrr_floor: 'PASS (> $100K)', first_loss: '≥ 20%', reserve_tier: 'TIER_A' },
          redacted: ['legal_entity_name', 'bank_account_id', 'buyer_wallet_address'],
          commitment: '0x31ab…7e02',
        },
      },
      {
        round: 2,
        titleZh: '② 折价/年化试探',
        titleEn: '② Yield Band Discovery',
        statusTag: 'CONVERGED 15.8%',
        buyerZh: '买方分身提交隐身期望区间 15.2%–16.4% 年化（按月 10% 抽成回款）。',
        buyerEn: 'Buyer Twin proposes private target band 15.2%–16.4% APR with 10% monthly sweep.',
        sellerZh: '卖方分身底线 14.6%–15.9%，双分身零泄露求解交集，自动收敛至 15.8% 锁定价。',
        sellerEn: 'Seller Twin floor 14.6%–15.9% intersects cleanly — locked at 15.8% APR.',
        zkpClaim: {
          proof_type: 'PRIVATE_INTERSECTION',
          verified: { agreed_apr_pct: 15.8, tenor_months: 12, sweep_pct: 10 },
          redacted: ['seller_max_willing_apr', 'buyer_min_acceptable_apr'],
          commitment: '0x88cd…4f11',
        },
      },
      {
        round: 3,
        titleZh: '③ 账本与风控核验',
        titleEn: '③ Ledger & Guard Audit',
        statusTag: 'LEDGER VERIFIED',
        buyerZh: '请求只读 Stripe/银行 60 日回款摘要哈希，并确认 AI 异常自动停盘守卫在线。',
        buyerEn: 'Request read-only Stripe/bank 60d payout digest and confirm AI pause guard active.',
        sellerZh: '回款匹配率 98.4%、退款率 1.1%（低于 3% 红线），Loka 20% 首损缓冲校验通过。',
        sellerEn: '98.4% bank payout match, 1.1% refund ratio (<3% cap), Loka 20% buffer verified.',
        zkpClaim: {
          proof_type: 'CASHFLOW_DIGEST',
          verified: { payout_match_pct: 98.4, refund_rate_pct: 1.1, ai_halt_guard: 'ARMED' },
          redacted: ['stripe_account_id', 'customer_invoice_list'],
          commitment: '0x59e2…b103',
        },
      },
      {
        round: 4,
        titleZh: '④ 锁价移交机枪池',
        titleEn: '④ Lock & Hand Off to Vault',
        statusTag: 'LOCKED · HANDOFF',
        buyerZh: '签发盲态锁价承诺哈希，授权 Telegram 与链上 Agent 按 15.8% 条件自动拼单聚合。',
        buyerEn: 'Signed blind lock hash; dispatched Telegram & on-chain agents to fill at 15.8%.',
        sellerZh: '卖方锁仓确认完毕：在满额触发托管清算前，双方身份保持零泄露状态。',
        sellerEn: 'Seller escrow armed: zero identity reveal until 100% fill triggers settlement.',
        zkpClaim: {
          proof_type: 'ESCROW_HANDOFF',
          verified: { vault_target_usd: 1200000, leak_count: 0, settlement_asset: 'AIUSD' },
          redacted: ['founder_identity', 'counterparty_emails'],
          commitment: '0x7e4a…c910',
        },
      },
    ],
  },
  {
    id: 'vault-gpu-02',
    code: 'V2',
    tone: 'sky',
    nameZh: 'H200/B200 算力集群抵押大单 #02',
    nameEn: 'H200/B200 GPU Collateral Vault #02',
    targetUsd: 3500000,
    filledUsd: 2450000,
    agentCount: 68,
    tgAgents: 39,
    onchainAgents: 29,
    estReturnPct: '13.6%',
    returnKind: 'apr',
    estNumericPct: 13.6,
    defaultMinThreshold: 12.0,
    thresholdRange: { min: 9, max: 18, step: 0.5 },
    gasPerAgentUsd: 4.2,
    tenorZh: '18 个月 · 硬件优先抵押',
    tenorEn: '18m · Senior GPU Collateral',
    blindHash: '0x3b8f…2a44',
    spark: [18, 29, 39, 51, 58, 65, 70],
    negotiationRounds: [
      {
        round: 1,
        titleZh: '① 抵押底线核验',
        titleEn: '① Collateral Floor Check',
        statusTag: 'SENIOR LIEN PASS',
        buyerZh: '核验第一顺位硬件抵押覆盖率 ≥ 1.6×，隐藏买方机构身份。',
        buyerEn: 'Verify first-lien GPU collateral coverage ≥ 1.6x with buyer identity masked.',
        sellerZh: '确认 H200/B200 集群覆盖率 1.85×，回传机房托管仓单范围证明。',
        sellerEn: 'Confirmed 1.85x H200/B200 coverage via colocation custody attestation.',
        zkpClaim: {
          proof_type: 'COLLATERAL_RANGE',
          verified: { coverage_ratio: '1.85x', lien_rank: 'FIRST_SENIOR' },
          redacted: ['datacenter_operator', 'serial_numbers_raw'],
          commitment: '0x42a1…8c90',
        },
      },
      {
        round: 2,
        titleZh: '② 年化报价收敛',
        titleEn: '② APR Intersection',
        statusTag: 'CONVERGED 13.6%',
        buyerZh: '买方分身区间 13.0%–14.4%，要求 18 个月按月等额回款。',
        buyerEn: 'Buyer Twin band 13.0%–14.4% APR over 18m monthly amortization.',
        sellerZh: '卖方底线 12.8%–13.8%，双分身自动锁价 13.6% 年化。',
        sellerEn: 'Seller floor 12.8%–13.8% converges at 13.6% APR.',
        zkpClaim: {
          proof_type: 'PRIVATE_INTERSECTION',
          verified: { agreed_apr_pct: 13.6, tenor_months: 18 },
          redacted: ['treasury_cost_ceiling'],
          commitment: '0x11ef…9d20',
        },
      },
      {
        round: 3,
        titleZh: '③ 算力租约核验',
        titleEn: '③ Lease & Insurance Audit',
        statusTag: 'MERKLE PASS',
        buyerZh: '校验长期算力租约现金流与硬件序列号 Merkle Root 完整性。',
        buyerEn: 'Verify long-term compute lease cashflow and GPU serial Merkle Root.',
        sellerZh: '已核验 18 个月不可撤销企业租约及硬件全险哈希，无重复质押。',
        sellerEn: 'Verified 18m enterprise lease & hardware insurance hash; zero double-pledge.',
        zkpClaim: {
          proof_type: 'MERKLE_CUSTODY',
          verified: { double_pledge_check: 'CLEAN', insurance_active: true },
          redacted: ['enterprise_lessee_names', 'rack_physical_coords'],
          commitment: '0x70ba…31c4',
        },
      },
      {
        round: 4,
        titleZh: '④ 移交双通道聚合',
        titleEn: '④ Vault Aggregation Live',
        statusTag: 'LOCKED · HANDOFF',
        buyerZh: '盲态锁价生效，移交 TG (39) + 链上 (29) Agent 聚合 $3.5M。',
        buyerEn: 'Blind price locked; handed to 39 TG + 29 on-chain agents for $3.5M fill.',
        sellerZh: '托管合约就绪，满额自动放款并激活月度回款清分。',
        sellerEn: 'Escrow armed; auto-disburses on 100% fill.',
        zkpClaim: {
          proof_type: 'ESCROW_HANDOFF',
          verified: { vault_target_usd: 3500000, leak_count: 0 },
          redacted: ['borrower_corporate_id'],
          commitment: '0x3b8f…2a44',
        },
      },
    ],
  },
  {
    id: 'vault-preipo-03',
    code: 'V3',
    tone: 'amber',
    nameZh: '硅谷头部 Pre-IPO 隐私拼单池 #03',
    nameEn: 'Silicon Valley Pre-IPO Vault #03',
    targetUsd: 2000000,
    filledUsd: 1320000,
    agentCount: 31,
    tgAgents: 19,
    onchainAgents: 12,
    estReturnPct: '-24% 折价',
    returnKind: 'discount',
    estNumericPct: 24,
    defaultMinThreshold: 20,
    thresholdRange: { min: 12, max: 32, step: 1 },
    gasPerAgentUsd: 4.2,
    tenorZh: '票方已锁 $500K 底池 · AIUSD',
    tenorEn: '$500K Base Locked · AIUSD',
    blindHash: '0x91d2…e708',
    spark: [15, 25, 34, 44, 52, 60, 66],
    negotiationRounds: [
      {
        round: 1,
        titleZh: '① 真底池硬门禁',
        titleEn: '① ≥$500K Base Gate',
        statusTag: 'BASE POOL PASS',
        buyerZh: '强制校验票方已自掏 ≥ $500K AIUSD 锁仓，彻底过滤空气中介。',
        buyerEn: 'Enforce ≥$500K seller base pool lock to filter out fake brokers.',
        sellerZh: '已提交 $500K 锁仓哈希证明，全程隐藏原始持股方身份。',
        sellerEn: 'Submitted $500K escrow proof while masking original shareholder identity.',
        zkpClaim: {
          proof_type: 'BASE_POOL_GATE',
          verified: { seller_base_usd: 500000, min_required: 500000, pass: true },
          redacted: ['shareholder_name', 'spv_cap_table'],
          commitment: '0x6a1c…f092',
        },
      },
      {
        round: 2,
        titleZh: '② 折价区间收敛',
        titleEn: '② Discount Convergence',
        statusTag: 'CONVERGED -24%',
        buyerZh: '买方分身期望较上轮估值折价 -22% 至 -27%。',
        buyerEn: 'Buyer Twin seeks -22% to -27% discount vs last primary round.',
        sellerZh: '卖方分身可接受 -21% 至 -25%，零泄露求解收敛至 -24% 折价。',
        sellerEn: 'Seller Twin accepts -21% to -25%; converged cleanly at -24%.',
        zkpClaim: {
          proof_type: 'PRIVATE_INTERSECTION',
          verified: { agreed_discount_pct: -24, settlement_currency: 'AIUSD' },
          redacted: ['seller_floor_price'],
          commitment: '0x4d92…18ab',
        },
      },
      {
        round: 3,
        titleZh: '③ SPV 与 MM 核验',
        titleEn: '③ SPV & MM Depth Audit',
        statusTag: 'SPV + MM PASS',
        buyerZh: '核验 SPV 托管登记摘要与第三方 MM AIUSD 搬砖流动性。',
        buyerEn: 'Verify SPV custody digest and 3rd-party MM AIUSD liquidity.',
        sellerZh: 'SPV 份额无质押纠纷，3P MM 搬砖点差稳定在 18–25 bps。',
        sellerEn: 'SPV shares clean; 3P MM arbitrage spread live at 18–25 bps.',
        zkpClaim: {
          proof_type: 'SPV_CUSTODY',
          verified: { lien_free: true, mm_arb_ready: true },
          redacted: ['transfer_agent_docs'],
          commitment: '0x2f18…c401',
        },
      },
      {
        round: 4,
        titleZh: '④ 隐私拼单聚合',
        titleEn: '④ Blind Fill Active',
        statusTag: 'LOCKED · HANDOFF',
        buyerZh: '锁价移交 31 个 TG/链上 Agent 自动凑齐 $2.0M 拼单。',
        buyerEn: 'Handed off to 31 TG & on-chain agents to complete $2.0M fill.',
        sellerZh: '满额前对全体跟投者保持盲态，满额后触发托管清算。',
        sellerEn: 'Blind until 100% filled; auto-triggers escrow settlement.',
        zkpClaim: {
          proof_type: 'ESCROW_HANDOFF',
          verified: { vault_target_usd: 2000000, leak_count: 0 },
          redacted: ['seller_entity_id'],
          commitment: '0x91d2…e708',
        },
      },
    ],
  },
];

export const LOCAL_NODES = [
  {
    id: 'jp-tokyo',
    code: 'JP',
    tone: 'rose',
    nameZh: '东京本地节点 · Tokyo A2A Desk',
    nameEn: 'Tokyo Local Node · Tokyo A2A Desk',
    region: 'Tokyo / Osaka',
    fxCode: 'JPY',
    fxRate: 154,
    volumeUsd: 3800000,
    tierPct: 45,
    statusZh: '首发招募',
    statusEn: 'Launch Priority',
    spark: [1.4, 1.9, 2.3, 2.8, 3.1, 3.5, 3.8],
    businessMix: { ammPct: 42, preipoPct: 33, vaultPct: 25 },
    gasSubsidyPool: { budgetUsd: 25000, usedUsd: 11480, txCount: 3624, earlyUsersCovered: 418 },
  },
  {
    id: 'kr-seoul',
    code: 'KR',
    tone: 'indigo',
    nameZh: '首尔本地节点 · Seoul Agent Guild',
    nameEn: 'Seoul Local Node · Seoul Agent Guild',
    region: 'Seoul / Gangnam',
    fxCode: 'KRW',
    fxRate: 1380,
    volumeUsd: 4600000,
    tierPct: 50,
    statusZh: '首发招募',
    statusEn: 'Launch Priority',
    spark: [1.8, 2.4, 2.9, 3.5, 3.9, 4.3, 4.6],
    businessMix: { ammPct: 34, preipoPct: 26, vaultPct: 40 },
    gasSubsidyPool: { budgetUsd: 30000, usedUsd: 15820, txCount: 4892, earlyUsersCovered: 562 },
  },
  {
    id: 'sg-asia',
    code: 'SG',
    tone: 'emerald',
    nameZh: '新加坡节点 · SG Meridian Desk',
    nameEn: 'Singapore Node · SG Meridian Desk',
    region: 'Singapore',
    fxCode: 'SGD',
    fxRate: 1.34,
    volumeUsd: 2850000,
    tierPct: 40,
    statusZh: '运行中',
    statusEn: 'Active',
    spark: [1.5, 1.7, 2.0, 2.2, 2.4, 2.6, 2.85],
    businessMix: { ammPct: 30, preipoPct: 45, vaultPct: 25 },
    gasSubsidyPool: { budgetUsd: 18000, usedUsd: 7940, txCount: 2516, earlyUsersCovered: 294 },
  },
  {
    id: 'cn-global',
    code: 'CN',
    tone: 'teal',
    nameZh: '亚太华人节点 · Pacific Guild',
    nameEn: 'APAC Global Node · Pacific Guild',
    region: 'HK / Bay Area',
    fxCode: 'HKD',
    fxRate: 7.78,
    volumeUsd: 4120000,
    tierPct: 45,
    statusZh: '运行中',
    statusEn: 'Active',
    spark: [2.0, 2.4, 2.8, 3.2, 3.5, 3.9, 4.12],
    businessMix: { ammPct: 38, preipoPct: 34, vaultPct: 28 },
    gasSubsidyPool: { budgetUsd: 22000, usedUsd: 10910, txCount: 3408, earlyUsersCovered: 389 },
  },
];

export const ISSUER_TIERS = {
  tier1: { labelZh: '头部独角兽', labelEn: 'Tier-1 Unicorn', baseRatio: 0.25, coPoolRatio: 0.35, mmMultiple: 0.72, dailyTurnoverPct: 0.14, estSpreadBps: 14 },
  standard: { labelZh: '成长型龙头', labelEn: 'Growth Leader', baseRatio: 0.25, coPoolRatio: 0.40, mmMultiple: 0.80, dailyTurnoverPct: 0.11, estSpreadBps: 20 },
  emerging: { labelZh: '稀缺成长期', labelEn: 'Emerging Rare', baseRatio: 0.30, coPoolRatio: 0.35, mmMultiple: 0.60, dailyTurnoverPct: 0.08, estSpreadBps: 28 },
};

export function normalizeDiscoveryProject(raw, idx = 0) {
  const dom = String(raw?.domain || '').trim().toLowerCase();
  const mrr = raw?.mrr != null && Number.isFinite(Number(raw.mrr)) && Number(raw.mrr) > 0 ? Number(raw.mrr) : 0;
  if (!dom || mrr <= 0) return null;
  const seed = hashCode(dom || String(idx));
  const tone = ICON_TONES[seed % ICON_TONES.length];
  const initials = String(raw.name || dom).replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '').slice(0, 2).toUpperCase() || 'AI';
  const growth = raw.growth != null && raw.growth !== '' && Number.isFinite(Number(raw.growth)) ? Number(raw.growth) : null;
  const unpaidMonthsBase = 8 + (seed % 5);
  const gFactor = clamp((growth ?? 18) / 100, -0.15, 0.8);
  const spark = Array.from({ length: 7 }, (_, i) => {
    const prog = i / 6;
    const wave = Math.sin(seed + i * 1.15) * 0.035;
    return Math.round(mrr * (1 - gFactor * 0.32 * (1 - prog) + wave));
  });
  return {
    domain: dom,
    code: initials,
    tone,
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
 * 1. AI Native AMM Pricing (P = q^t) — safe finite clamping (fixes stressRatio=0 bug)
 */
export function computePoolPricing(company, stressRatio = 1.0) {
  // A company on the trading engine shows the engine's own prices. The formula below is for stress tests and models.
  const engine = company?.engine;
  const quoted = Boolean(engine?.ask_e4 && engine.bid_e4 && engine.months_to_repay);
  const parsedRatio = Number(stressRatio);
  const ratio = clamp(Number.isFinite(parsedRatio) ? parsedRatio : 1.0, 0.5, 1.5);
  const rawRev30d = Math.max(15000, Number(company?.mrr) || 170000);
  const rev30d = Math.round(rawRev30d * ratio);
  const m = Math.max(1000, Math.round(rev30d * 0.10));
  const U = Math.round(rawRev30d * (quoted ? engine.months_to_repay : company?.unpaidMonthsBase || 10) * 0.10);
  const t = Number((U / m).toFixed(1));
  const q = (quoted && engine.trust_e4 / 10000) || company?.q || 0.99;

  const useQuote = quoted && ratio === 1;
  const buyRate = useQuote ? engine.ask_e4 / 10000 : Math.pow(q, t);
  const rawSellRate = buyRate * buyRate;
  const sellRate = useQuote ? engine.bid_e4 / 10000 : Math.min(0.90, rawSellRate);
  const buyPer1000 = useQuote ? engine.ask_e4 / 10 : Math.round(1000 * buyRate);
  const profitPer1000 = Math.round((1000 - buyPer1000) * 10) / 10;
  const yieldPct = Number((((1000 - buyPer1000) / Math.max(1, buyPer1000)) * 100).toFixed(1));
  const sellPer1000 = useQuote ? engine.bid_e4 / 10 : Math.round(1000 * sellRate);
  const sellInstant85 = Math.round(sellPer1000 * 0.85);
  const sellHold15 = sellPer1000 - sellInstant85;

  let riskState = 'NORMAL';
  if (ratio <= 0.60) riskState = 'AI_RISK_PAUSE';
  else if (ratio <= 0.75) riskState = 'WATCH';

  const baseM = Math.max(1000, Math.round(rawRev30d * 0.10));
  const baseT = Number((U / baseM).toFixed(1));
  const baseBuyRate = Math.pow(q, baseT);
  const pauseTThreshold = Number((baseT / 0.60).toFixed(1));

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
    pauseTThreshold,
    poolDepthUsd: Math.round(U * 1.45),
  };
}

export function buyPer1000ToYieldPct(buyPer1000) {
  const px = clamp(Number(buyPer1000) || 900, 500, 999);
  return Number((((1000 - px) / px) * 100).toFixed(1));
}

export function yieldPctToBuyPer1000(yieldPct) {
  const y = clamp(Number(yieldPct) || 10, 0.1, 100);
  return clamp(Math.round(1000 / (1 + y / 100)), 500, 999);
}

/**
 * Closed-form inverse solver: what revenue stress % triggers targetPer1000?
 */
export function solveTwinTriggerStress(company, side, targetPer1000, triggerOp = 'LTE') {
  const prBase = computePoolPricing(company, 1.0);
  const q = prBase.q || 0.99;
  const targetRate = clamp(Number(targetPer1000) / 1000, 0.40, side === 'sell' ? 0.90 : 0.999);
  const lnQ = Math.log(q);
  const reqT = side === 'sell' ? Math.log(targetRate) / (2 * lnQ) : Math.log(targetRate) / lnQ;
  if (!Number.isFinite(reqT) || reqT <= 0.1) {
    return { estStressPct: null, reachable: false, isPauseBand: false, reqT: null };
  }
  const reqRatio = prBase.baseT / reqT;
  const estStressPct = triggerOp === 'LTE' ? Math.floor(reqRatio * 100) : Math.ceil(reqRatio * 100);
  return {
    estStressPct,
    reachable: estStressPct >= 50 && estStressPct <= 150,
    isPauseBand: estStressPct <= 60,
    reqT: Number(reqT.toFixed(1)),
  };
}

/**
 * Loka 20% First-Loss Waterfall Scenarios (0%, -20%, -30%, -50% + live slider row)
 */
export function computeWaterfallScenarios(company, stressRatio = 1.0, faceValue = 5000) {
  const pr = computePoolPricing(company, stressRatio);
  const F = Math.max(100, Math.round(Number(faceValue) || 5000));
  const C = Math.round(F * pr.buyRate);
  const lokaReserve = Math.round(F * 0.20);
  const noShieldBreakevenDropPct = Number(((1 - pr.buyRate) * 100).toFixed(1));
  const breakevenDropPct = Number((Math.min(1, 1 + 0.20 - pr.buyRate) * 100).toFixed(1));

  const calcRow = (dropPct, labelZh, labelEn, isCurrent = false) => {
    const d = clamp(dropPct, 0, 100) / 100;
    const grossCollected = Math.round(F * (1 - d));
    const shortfall = Math.max(0, F - grossCollected);
    const lokaAbsorbed = Math.min(shortfall, lokaReserve);
    const lokaRemaining = lokaReserve - lokaAbsorbed;
    const buyerPayout = Math.min(F, grossCollected + lokaAbsorbed);
    const netWithLoka = buyerPayout - C;
    const netWithoutLoka = grossCollected - C;
    const buyerPrincipalLoss = Math.max(0, C - buyerPayout);
    const noShieldPrincipalLoss = Math.max(0, C - grossCollected);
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
      roiWithLokaPct: Number(((netWithLoka / Math.max(1, C)) * 100).toFixed(1)),
      netWithoutLoka,
      roiWithoutLokaPct: Number(((netWithoutLoka / Math.max(1, C)) * 100).toFixed(1)),
      buyerPrincipalLoss,
      principalSavedByLoka: noShieldPrincipalLoss - buyerPrincipalLoss,
      shieldStatus: lokaAbsorbed === 0 ? 'INTACT' : lokaRemaining > 0 ? 'ABSORBING' : 'DEPLETED',
    };
  };

  const rows = [
    calcRow(0, '正常 (100%)', 'Base (100%)'),
    calcRow(20, '营收 -20%', 'Rev -20%'),
    calcRow(30, '营收 -30%', 'Rev -30%'),
    calcRow(50, '营收 -50%', 'Rev -50%'),
  ];
  const liveDropPct = Math.max(0, Math.round((1 - pr.ratio) * 100));
  const liveRow = calcRow(
    liveDropPct,
    pr.ratio >= 1 ? `当前 (${Math.round(pr.ratio * 100)}%)` : `当前 -${liveDropPct}%`,
    pr.ratio >= 1 ? `Live (${Math.round(pr.ratio * 100)}%)` : `Live -${liveDropPct}%`,
    true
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
    riskState: pr.riskState,
  };
}

/**
 * Yield Benchmark Micro-Card vs USD Savings (~4.5% APY)
 */
export function computeYieldBenchmark(company, stressRatio = 1.0, faceValue = 5000, customBuyPer1000 = null) {
  const pr = computePoolPricing(company, stressRatio);
  const F = Math.max(100, Math.round(Number(faceValue) || 5000));
  const effRate = customBuyPer1000 ? clamp(customBuyPer1000 / 1000, 0.5, 0.999) : pr.buyRate;
  // When using custom Twin Limit target price, compute the implied payback period t = ln(P)/ln(q)
  const t = customBuyPer1000
    ? Math.max(0.1, Number((Math.log(effRate) / Math.log(pr.q || 0.99)).toFixed(1)))
    : Math.max(0.1, pr.t);
  const payNow = Math.round(F * effRate);
  const lokaGain = F - payNow;
  const lokaHoldingPct = Number(((lokaGain / Math.max(1, payNow)) * 100).toFixed(1));
  const lokaApyPct = Number((((Math.pow(F / Math.max(1, payNow), 12 / t)) - 1) * 100).toFixed(1));
  const bankGain = Math.round(payNow * (Math.pow(1 + USD_SAVINGS_APY, t / 12) - 1));
  const bankHoldingPct = Number(((bankGain / Math.max(1, payNow)) * 100).toFixed(1));
  const excessGain = lokaGain - bankGain;
  const excessApyBps = Math.round((lokaApyPct - 4.5) * 100);
  const multiple = Number((lokaGain / Math.max(1, bankGain)).toFixed(1));

  return {
    face: F,
    payNow,
    t,
    lokaGain,
    lokaHoldingPct,
    lokaApyPct,
    bankGain,
    bankHoldingPct,
    excessGain,
    excessApyBps,
    multiple,
    isPauseBand: pr.riskState === 'AI_RISK_PAUSE',
  };
}

/**
 * 2. Pre-IPO Single-Source-of-Truth Orderbook (100% Depth Conserved, Zero Double-Count)
 */
export function computePreipoSnapshot(pool, otcShockBps = 0) {
  const shock = clamp(Number(otcShockBps) || 0, -90, 90);
  const effOtcRef = Number((pool.otcRefPrice * (1 + shock / 10000)).toFixed(2));
  const totalDepthUsd = pool.sellerBaseUsd + pool.exchangePoolUsd + pool.mmArbUsd;
  const midPrice = Number(((pool.buyPrice + pool.sellPrice) / 2).toFixed(2));
  const bidAskBps = Math.round(((pool.buyPrice - pool.sellPrice) / pool.otcRefPrice) * 10000);
  const otcBasisBps = Math.round(((effOtcRef - pool.buyPrice) / effOtcRef) * 10000);
  const arbTriggered = Math.abs(otcBasisBps) >= 20;
  return { ...pool, effOtcRef, midPrice, totalDepthUsd, bidAskBps, otcBasisBps, arbTriggered };
}

export function buildPreipoOrderbook(pool, otcShockBps = 0) {
  const snap = computePreipoSnapshot(pool, otcShockBps);
  const mmBid = Math.round(pool.mmArbUsd * 0.48);
  const mmAsk = pool.mmArbUsd - mmBid;
  const exBid = Math.round(pool.exchangePoolUsd * 0.52);
  const exAsk = pool.exchangePoolUsd - exBid;
  const sbBid = Math.round(pool.sellerBaseUsd * 0.55);
  const sbAsk = pool.sellerBaseUsd - sbBid;

  const mmBid1 = Math.round(mmBid * 0.42);
  const mmBid2 = mmBid - mmBid1;
  const mmAsk1 = Math.round(mmAsk * 0.42);
  const mmAsk2 = mmAsk - mmAsk1;

  const mk = (side, level, pxRaw, sizeUsd, bpsOffset, source) => {
    const price = Number(pxRaw.toFixed(2));
    return {
      side,
      level,
      price,
      sizeUsd,
      shares: Number((sizeUsd / price).toFixed(1)),
      bpsOffset,
      source,
      cumUsd: 0,
      depthPct: 0,
      isArbPulse: snap.arbTriggered && source === 'mm_arb',
    };
  };

  const asksAsc = [
    mk('ask', 1, pool.buyPrice, mmAsk1, 0, 'mm_arb'),
    mk('ask', 2, pool.buyPrice * 1.0008, mmAsk2, 8, 'mm_arb'),
    mk('ask', 3, pool.buyPrice * 1.0020, exAsk, 20, 'exchange_pool'),
    mk('ask', 4, pool.buyPrice * 1.0038, sbAsk, 38, 'seller_base'),
  ];
  const bidsDesc = [
    mk('bid', 1, pool.sellPrice, mmBid1, 0, 'mm_arb'),
    mk('bid', 2, pool.sellPrice * 0.9992, mmBid2, -8, 'mm_arb'),
    mk('bid', 3, pool.sellPrice * 0.9980, exBid, -20, 'exchange_pool'),
    mk('bid', 4, pool.sellPrice * 0.9962, sbBid, -38, 'seller_base'),
  ];

  let cumA = 0;
  asksAsc.forEach((r) => { cumA += r.sizeUsd; r.cumUsd = cumA; });
  let cumB = 0;
  bidsDesc.forEach((r) => { cumB += r.sizeUsd; r.cumUsd = cumB; });

  const maxSideCum = Math.max(cumA, cumB, 1);
  asksAsc.forEach((r) => { r.depthPct = Math.round((r.cumUsd / maxSideCum) * 100); });
  bidsDesc.forEach((r) => { r.depthPct = Math.round((r.cumUsd / maxSideCum) * 100); });

  return {
    snap,
    asksDisplay: asksAsc.slice().reverse(),
    asksAsc,
    bidsDesc,
    totalAskUsd: cumA,
    totalBidUsd: cumB,
    maxSideCum,
    invariantOk: cumA + cumB === snap.totalDepthUsd,
  };
}

export function computeIssuerListingPlan(plannedSaleUsd, tierKey = 'standard') {
  const MIN_BASE = 500_000;
  const planned = clamp(Number(plannedSaleUsd) || 2_000_000, 100_000, 20_000_000);
  const cfg = ISSUER_TIERS[tierKey] || ISSUER_TIERS.standard;
  const rawBase = Math.round((planned * cfg.baseRatio) / 10000) * 10000;
  const requiredSellerBaseUsd = Math.max(MIN_BASE, rawBase);
  const floorTriggered = rawBase < MIN_BASE;
  const lokaCoPoolUsd = Math.round((requiredSellerBaseUsd * cfg.coPoolRatio) / 10000) * 10000;
  const mmCapitalUsd = Math.round((requiredSellerBaseUsd * cfg.mmMultiple) / 10000) * 10000;
  const totalOpeningDepthUsd = requiredSellerBaseUsd + lokaCoPoolUsd + mmCapitalUsd;
  const estDailyMmArbUsd = Math.round((totalOpeningDepthUsd * cfg.dailyTurnoverPct) / 1000) * 1000;
  const minDailyArbUsd = Math.round((estDailyMmArbUsd * 0.75) / 1000) * 1000;
  const maxDailyArbUsd = Math.round((estDailyMmArbUsd * 1.25) / 1000) * 1000;
  const estClearDays = Math.max(1, Math.ceil(planned / Math.max(1, estDailyMmArbUsd)));
  return {
    plannedSaleUsd: planned,
    tierKey,
    tierLabelZh: cfg.labelZh,
    tierLabelEn: cfg.labelEn,
    minBaseUsd: MIN_BASE,
    rawBaseUsd: rawBase,
    requiredSellerBaseUsd,
    floorTriggered,
    lokaCoPoolUsd,
    mmCapitalUsd,
    totalOpeningDepthUsd,
    depthMultiple: Number((totalOpeningDepthUsd / requiredSellerBaseUsd).toFixed(2)),
    estDailyMmArbUsd,
    minDailyArbUsd,
    maxDailyArbUsd,
    estClearDays,
    estSpreadBps: cfg.estSpreadBps,
    lockDays: 90,
  };
}

/**
 * 3. Agent Vault Snapshot (fixes multi-channel overwrite & exact cap clamping)
 */
export function parseVaultReturnLabel(label) {
  const s = String(label || '').trim();
  const m = s.match(/([+-]?\d+(?:\.\d+)?)\s*%/);
  if (!m) return { kind: 'unknown', pct: 0 };
  const pct = Number(m[1]);
  if (/折价|discount/i.test(s) || pct < 0) return { kind: 'discount', pct: Math.abs(pct) };
  return { kind: 'yield', pct };
}

export function computeVaultSnapshot(vault, userContrib = null, simExtra = null) {
  const userUsd = Math.max(0, Number(userContrib?.usd || 0));
  const rawExtra = Math.max(0, Number(simExtra?.extraUsd || 0));
  const maxExtra = Math.max(0, vault.targetUsd - vault.filledUsd - userUsd);
  const extraUsd = Math.min(rawExtra, maxExtra);
  const filledUsd = Math.min(vault.targetUsd, vault.filledUsd + userUsd + extraUsd);
  const remainingUsd = Math.max(0, vault.targetUsd - filledUsd);
  const progressPct = Number(Math.min(100, (filledUsd / vault.targetUsd) * 100).toFixed(1));

  const byCh = userContrib?.byChannelUsd;
  const hasTgUser = byCh ? byCh.telegram > 0 : userUsd > 0 && userContrib?.channel === 'telegram';
  const hasOcUser = byCh ? byCh.direct > 0 : userUsd > 0 && userContrib?.channel !== 'telegram';
  const tgAgents = vault.tgAgents + Number(simExtra?.extraTgAgents || 0) + (hasTgUser ? 1 : 0);
  const onchainAgents = vault.onchainAgents + Number(simExtra?.extraOnchainAgents || 0) + (hasOcUser ? 1 : 0);

  return {
    ...vault,
    userUsd,
    extraUsd,
    filledUsd,
    remainingUsd,
    progressPct,
    tgAgents,
    onchainAgents,
    totalAgents: tgAgents + onchainAgents,
    readyToSettle: filledUsd >= vault.targetUsd,
  };
}

/**
 * 4. JP/KR Local Node 3-Line Revenue Breakdown (zero $1 rounding drift)
 */
export function computeNodeYieldBreakdown(volumeUsd, feeModel = 'blended', tierPct = 45, businessMix = null) {
  const mix = businessMix || { ammPct: 40, preipoPct: 30, vaultPct: 30 };
  const vol = clamp(Number(volumeUsd) || 5_000_000, 1_000_000, 20_000_000);
  const pct = clamp(Number(tierPct) || 45, 40, 50);

  const ammVol = Math.round(vol * (mix.ammPct / 100));
  const preipoVol = Math.round(vol * (mix.preipoPct / 100));
  const vaultVol = vol - ammVol - preipoVol;

  const rates =
    feeModel === 'debt_desk'
      ? { amm: 0.03, preipo: 0.03, vault: 0.03 }
      : feeModel === 'weighted'
        ? { amm: 0.012, preipo: 0.008, vault: 0.02 }
        : { amm: 0.012, preipo: 0.012, vault: 0.012 };

  const ammFee = Math.round(ammVol * rates.amm);
  const preipoFee = Math.round(preipoVol * rates.preipo);
  const vaultFee = Math.round(vaultVol * rates.vault);
  const monthlyFeePool = ammFee + preipoFee + vaultFee;
  const monthlyNodePayout = Math.round(monthlyFeePool * (pct / 100));

  const ammPayout = Math.round(ammFee * (pct / 100));
  const preipoPayout = Math.round(preipoFee * (pct / 100));
  const vaultPayout = monthlyNodePayout - ammPayout - preipoPayout;
  const effRate = monthlyFeePool / Math.max(1, vol);

  return {
    volumeUsd: vol,
    tierPct: pct,
    feeModel,
    feeRate: effRate,
    feeRateLabel: feeModel === 'debt_desk' ? '3.0%' : feeModel === 'weighted' ? `${(effRate * 100).toFixed(2)}%` : '1.2%',
    monthlyFeePool,
    monthlyNodePayout,
    annualNodePayout: monthlyNodePayout * 12,
    lines: [
      { key: 'amm', labelZh: 'AMM 现金流池', labelEn: 'AMM Cashflow', color: 'var(--buy-bright)', weightPct: mix.ammPct, rateLabel: `${(rates.amm * 100).toFixed(1)}%`, volumeUsd: ammVol, feePoolUsd: ammFee, payoutUsd: ammPayout },
      { key: 'preipo', labelZh: 'Pre-IPO 底池', labelEn: 'Pre-IPO Pools', color: 'var(--a2a-cyan)', weightPct: mix.preipoPct, rateLabel: `${(rates.preipo * 100).toFixed(1)}%`, volumeUsd: preipoVol, feePoolUsd: preipoFee, payoutUsd: preipoPayout },
      { key: 'vault', labelZh: 'Agent 机枪池', labelEn: 'Agent Vaults', color: 'var(--ico-violet-fg)', weightPct: mix.vaultPct, rateLabel: `${(rates.vault * 100).toFixed(1)}%`, volumeUsd: vaultVol, feePoolUsd: vaultFee, payoutUsd: vaultPayout },
    ],
  };
}

export function computeNodeTierAuto(regionCode, communitySize, monthlyVolUsd) {
  const isJpKr = String(regionCode).startsWith('JP') || String(regionCode).startsWith('KR');
  if (monthlyVolUsd >= 4_500_000 && communitySize >= 10_000) return { tierPct: 50, badgeZh: '50% 首发核心档', badgeEn: '50% Flagship Tier' };
  if (isJpKr && monthlyVolUsd >= 4_000_000 && communitySize >= 5_000) return { tierPct: 50, badgeZh: '50% 日韩优先档', badgeEn: '50% JP/KR Priority' };
  if (monthlyVolUsd >= 3_000_000 || communitySize >= 2_000) return { tierPct: 45, badgeZh: '45% 成长节点档', badgeEn: '45% Growth Tier' };
  return { tierPct: 40, badgeZh: '40% 基础节点档', badgeEn: '40% Standard Tier' };
}

/**
 * 5. Portfolio Equity Accounting & Stress Diagnostics
 * Identity: Equity = Available + ReservedOrders + PositionsMark + LockedHoldback
 */
export function computePortfolioSummary(state, projects = []) {
  const availableUsd = round2(Math.max(0, Number(state.wallet?.aiusdBalance) || 0));
  const initialCapitalUsd = Number.isFinite(state.wallet?.initialCapitalUsd) ? state.wallet.initialCapitalUsd : 50000;
  const faucetTotalUsd = Number.isFinite(state.wallet?.faucetTotalUsd) ? state.wallet.faucetTotalUsd : 0;
  const gasSavedUsd = round2(Math.max(0, Number(state.wallet?.gasRebateSavedUsd) || 0));

  const activeOpenOrders = (state.openOrders || []).filter((o) => o.status === 'OPEN' || o.status === 'PAUSED_RISK');
  const reservedOrdersUsd = activeOpenOrders.reduce(
    (sum, o) => sum + (o.side === 'buy' ? Math.max(0, Math.round(Number(o.reservedAiusd) || 0)) : 0),
    0
  );

  const lockedHolds = (state.pendingHoldbacks || []).filter((h) => h.status === 'LOCKED');
  const lockedHoldbackUsd = lockedHolds.reduce((sum, h) => sum + Math.max(0, Math.round(Number(h.amountAiusd) || 0)), 0);

  let positionsCostUsd = 0;
  let positionsMarkUsd = 0;
  let estMaturityGainUsd = 0;
  let discountExposureUsd = 0;

  for (const pos of state.positions || []) {
    const cost = Math.max(0, Math.round(Number(pos.costBasisUsd) || 0));
    positionsCostUsd += cost;
    if (pos.market === 'amm') {
      const co = projects.find((p) => p.domain === pos.assetId) || { domain: pos.assetId, mrr: 170000 };
      const pr = computePoolPricing(co, state.stressRatio);
      positionsMarkUsd += Math.round(pos.faceValue * pr.sellRate);
      estMaturityGainUsd += Math.round(pos.faceValue - cost);
    } else if (pos.market === 'preipo') {
      const pool = PREIPO_POOLS.find((x) => x.id === pos.assetId);
      const snap = pool ? computePreipoSnapshot(pool, state.preipoOtcShockBps) : null;
      positionsMarkUsd += Math.round((Number(pos.shares) || 0) * (snap ? snap.sellPrice : 90));
      if (snap) discountExposureUsd += Math.round((Number(pos.shares) || 0) * snap.effOtcRef - cost);
    } else if (pos.market === 'vault') {
      const v = AGENT_VAULTS.find((x) => x.id === pos.assetId);
      positionsMarkUsd += cost;
      if (v) {
        const parsed = parseVaultReturnLabel(v.estReturnPct);
        if (parsed.kind === 'yield') estMaturityGainUsd += Math.round(cost * (parsed.pct / 100));
        else if (parsed.kind === 'discount') {
          const d = clamp(parsed.pct / 100, 0, 0.8);
          discountExposureUsd += Math.round(cost * (1 / (1 - d) - 1));
        }
      }
    } else {
      positionsMarkUsd += cost;
    }
  }

  const equityUsd = round2(availableUsd + reservedOrdersUsd + positionsMarkUsd + lockedHoldbackUsd);
  const netContribUsd = initialCapitalUsd + faucetTotalUsd;
  return {
    equityUsd,
    equityDeltaUsd: round2(equityUsd - netContribUsd),
    netContribUsd,
    availableUsd,
    reservedOrdersUsd,
    positionsCostUsd,
    positionsMarkUsd,
    unrealizedPnlUsd: positionsMarkUsd - positionsCostUsd,
    lockedHoldbackUsd,
    lockedHoldbackCount: lockedHolds.length,
    estMaturityGainUsd,
    discountExposureUsd,
    gasSavedUsd,
    openOrdersCount: activeOpenOrders.length,
  };
}

export function diagnosePortfolioStress(state, projects = []) {
  const realPositions = state.positions || [];
  const isSample = realPositions.length === 0;
  const sampleCo = projects[0] || { domain: 'pingo.ai', name: 'Pingo', mrr: 200000, unpaidMonthsBase: 10, q: 0.99 };
  const samplePr = computePoolPricing(sampleCo, 1.0);
  const positions = isSample
    ? [{ assetKey: `amm:${sampleCo.domain}`, market: 'amm', assetId: sampleCo.domain, assetName: sampleCo.name, faceValue: 5000, shares: 0, costBasisUsd: Math.round(5000 * samplePr.buyRate) }]
    : realPositions;

  const baseCash = Number(state.wallet?.aiusdBalance || 0) +
    (state.pendingHoldbacks || []).filter((h) => h.status === 'LOCKED').reduce((s, h) => s + Number(h.amountAiusd || 0), 0);

  const scenarios = [
    { ratio: 1.0, labelZh: '100% 正常营收', labelEn: '100% Baseline' },
    { ratio: 0.7, labelZh: '70% 营收下滑', labelEn: '70% Slowdown' },
    { ratio: 0.5, labelZh: '50% 营收腰斩', labelEn: '50% Shock' },
  ].map((sc) => {
    let totalCost = 0;
    let totalSellVal = 0;
    let totalLokaAbsorbed = 0;

    for (const pos of positions) {
      const cost = Math.max(1, Math.round(Number(pos.costBasisUsd) || 0));
      totalCost += cost;
      let grossVal = cost;
      let absorbed = 0;
      if (pos.market === 'amm') {
        const co = projects.find((p) => p.domain === pos.assetId) || sampleCo;
        const pr = computePoolPricing(co, sc.ratio);
        grossVal = Math.round(pos.faceValue * pr.sellRate);
        const rawLoss = Math.max(0, cost - grossVal);
        absorbed = Math.min(rawLoss, Math.round(cost * 0.20));
      } else if (pos.market === 'preipo') {
        const pool = PREIPO_POOLS.find((x) => x.id === pos.assetId);
        grossVal = Math.round((Number(pos.shares) || 0) * (pool ? pool.sellPrice : 90) * sc.ratio);
        absorbed = 0; // Pre-IPO uses ≥$500K seller pool, not AMM 20% buffer
      } else if (pos.market === 'vault') {
        if (pos.assetId === 'vault-gpu-02') {
          grossVal = Math.round(cost * (sc.ratio === 1 ? 1 : sc.ratio === 0.7 ? 0.92 : 0.78));
          absorbed = 0;
        } else if (pos.assetId === 'vault-saas-01') {
          grossVal = Math.round(cost * sc.ratio);
          absorbed = Math.min(Math.max(0, cost - grossVal), Math.round(cost * 0.20));
        } else {
          grossVal = Math.round(cost * sc.ratio);
          absorbed = 0;
        }
      }
      totalSellVal += grossVal;
      totalLokaAbsorbed += absorbed;
    }

    const protectedVal = totalSellVal + totalLokaAbsorbed;
    const rawDrawdownPct = Number((((totalSellVal - totalCost) / Math.max(1, totalCost)) * 100).toFixed(1));
    const netDrawdownPct = Number((Math.min(0, (protectedVal - totalCost) / Math.max(1, totalCost)) * 100).toFixed(1));
    return {
      ratio: sc.ratio,
      labelZh: sc.labelZh,
      labelEn: sc.labelEn,
      totalCost,
      totalSellVal,
      totalLokaAbsorbed,
      protectedVal,
      rawDrawdownPct,
      netDrawdownPct,
      estEquity: Math.round(baseCash + protectedVal),
      riskGate: sc.ratio <= 0.60 ? 'AI_RISK_PAUSE' : sc.ratio <= 0.75 ? 'WATCH' : 'NORMAL',
    };
  });

  return { isSample, sampleName: sampleCo.name, scenarios };
}

/**
 * 6. Lossless localStorage State Migration (v11 -> v12)
 */
export function createCleanSandboxPrefs(base = {}) {
  const m = base.mandate && typeof base.mandate === 'object' ? base.mandate : {};
  return {
    schemaVersion: SCHEMA_VERSION,
    theme: base.theme === 'dark' ? 'dark' : 'light',
    lang: base.lang === 'en' ? 'en' : 'zh',
    market: ['amm', 'preipo', 'vault', 'mcp'].includes(base.market) ? base.market : 'amm',
    uiSurface: base.uiSurface === 'backstage' ? 'backstage' : 'frontstage',
    agentMode: base.agentMode === 'autopilot' ? 'autopilot' : 'copilot',
    mandate: {
      maxPerTradeUsd: Number.isFinite(Number(m.maxPerTradeUsd)) ? clamp(Number(m.maxPerTradeUsd), 1000, 50000) : 10000,
      minDiscountOrAprPct: Number.isFinite(Number(m.minDiscountOrAprPct)) ? clamp(Number(m.minDiscountOrAprPct), 5, 35) : 15,
      minPreipoBaseUsd: 500000,
      zkpRequired: m.zkpRequired !== false,
      autoPauseDrop40: m.autoPauseDrop40 !== false,
      maxAutoSessionTrades: 3,
    },
    wallet: {
      aiusdBalance: 50000,
      initialCapitalUsd: 50000,
      faucetTotalUsd: 0,
      gasRebateSavedUsd: 0,
    },
    positions: [],
    openOrders: [],
    pendingHoldbacks: [],
    orders: [],
    vaultContributions: {},
    vaultStrategies: {},
    nodeApplications: [],
  };
}

export function migrateState(raw) {
  if (!raw || typeof raw !== 'object') {
    return { state: createCleanSandboxPrefs(), migrated: false, readonlyFuture: false };
  }
  const ver = Number(raw.schemaVersion);
  if (Number.isFinite(ver) && ver > SCHEMA_VERSION) {
    return { state: createCleanSandboxPrefs(raw), migrated: false, readonlyFuture: true };
  }
  const isV11 = ver === 11 || (!Number.isFinite(ver) && (raw.wallet || Array.isArray(raw.positions)));
  if (ver !== SCHEMA_VERSION && !isV11) {
    return { state: createCleanSandboxPrefs(raw), migrated: false, readonlyFuture: false };
  }

  const out = createCleanSandboxPrefs(raw.v14SurfaceInit ? raw : { ...raw, theme: 'light', uiSurface: 'frontstage' });
  out.v14SurfaceInit = true;
  const w = raw.wallet && typeof raw.wallet === 'object' ? raw.wallet : {};
  out.wallet = {
    aiusdBalance: Number.isFinite(Number(w.aiusdBalance)) && Number(w.aiusdBalance) >= 0 ? Number(w.aiusdBalance) : 50000,
    initialCapitalUsd: Number.isFinite(Number(w.initialCapitalUsd)) && Number(w.initialCapitalUsd) > 0 ? Number(w.initialCapitalUsd) : 50000,
    faucetTotalUsd: Number.isFinite(Number(w.faucetTotalUsd)) && Number(w.faucetTotalUsd) >= 0 ? Number(w.faucetTotalUsd) : 0,
    gasRebateSavedUsd: Number.isFinite(Number(w.gasRebateSavedUsd)) && Number(w.gasRebateSavedUsd) >= 0 ? Number(w.gasRebateSavedUsd) : 0,
  };

  out.positions = (Array.isArray(raw.positions) ? raw.positions : [])
    .filter((p) => p && typeof p === 'object' && p.assetKey && p.market)
    .map((p) => {
      const faceValue = Math.max(0, Number(p.faceValue) || 0);
      const shares = Math.max(0, Number(p.shares) || 0);
      const costBasisUsd = Math.max(0, Number(p.costBasisUsd) || 0);
      return {
        ...p,
        faceValue,
        shares,
        costBasisUsd,
        entryBuyRate: Number.isFinite(Number(p.entryBuyRate)) ? Number(p.entryBuyRate) : faceValue > 0 ? costBasisUsd / faceValue : 0,
        avgEntryPrice: Number.isFinite(Number(p.avgEntryPrice)) ? Number(p.avgEntryPrice) : shares > 0 ? costBasisUsd / shares : 0,
        openedAt: Number.isFinite(Number(p.openedAt)) ? Number(p.openedAt) : Date.now(),
      };
    });

  out.pendingHoldbacks = (Array.isArray(raw.pendingHoldbacks) ? raw.pendingHoldbacks : [])
    .filter((h) => h && typeof h === 'object' && h.id)
    .map((h) => {
      const createdAt = Number.isFinite(Number(h.createdAt)) ? Number(h.createdAt) : Date.now();
      return {
        ...h,
        amountAiusd: Math.max(0, Math.round(Number(h.amountAiusd) || 0)),
        status: h.status === 'UNLOCKED' ? 'UNLOCKED' : 'LOCKED',
        createdAt,
        unlockAt: Number.isFinite(Number(h.unlockAt)) ? Number(h.unlockAt) : createdAt + 45 * 86400_000,
      };
    });

  out.openOrders = (Array.isArray(raw.openOrders) ? raw.openOrders : []).filter(
    (o) => o && typeof o === 'object' && o.id && ['OPEN', 'PAUSED_RISK', 'FILLED', 'CANCELLED'].includes(o.status)
  );

  out.orders = (Array.isArray(raw.orders) ? raw.orders : [])
    .filter((o) => o && typeof o === 'object')
    .slice(0, 100)
    .map((o, i) => ({
      id: typeof o.id === 'string' && o.id ? o.id : `ORD-LEG-${i + 1}`,
      ts: String(o.ts || '00:00:00'),
      timestampIso: typeof o.timestampIso === 'string' ? o.timestampIso : null,
      market: ['amm', 'preipo', 'vault', 'holdback'].includes(o.market) ? o.market : 'unknown',
      assetId: o.assetId ?? null,
      assetName: String(o.assetName || 'Legacy Asset'),
      side: ['buy', 'sell', 'vault', 'unlock'].includes(o.side) ? o.side : 'buy',
      orderType: o.orderType || 'MARKET',
      channel: o.channel || 'YOU',
      aiusdDelta: Number.isFinite(Number(o.aiusdDelta)) ? Number(o.aiusdDelta) : 0,
      gasSavedUsd: Number.isFinite(Number(o.gasSavedUsd)) ? Number(o.gasSavedUsd) : 0,
      zkpPrivate: o.zkpPrivate !== false,
      txHash: String(o.txHash || '0x0000…0000'),
      mode: 'DEMO_SIMULATED',
      receiptIssued: false,
    }));

  out.vaultContributions = raw.vaultContributions && typeof raw.vaultContributions === 'object' && !Array.isArray(raw.vaultContributions)
    ? raw.vaultContributions
    : {};
  out.vaultStrategies = raw.vaultStrategies && typeof raw.vaultStrategies === 'object' && !Array.isArray(raw.vaultStrategies)
    ? raw.vaultStrategies
    : {};
  out.nodeApplications = Array.isArray(raw.nodeApplications) ? raw.nodeApplications.slice(0, 10) : [];

  return { state: out, migrated: isV11, readonlyFuture: false };
}

export function buildOrdersCsv(orders) {
  const header = ['id', 'timestampIso', 'market', 'assetName', 'side', 'orderType', 'channel', 'aiusdDelta', 'gasSavedUsd', 'txHash', 'zkpPrivate', 'mode', 'receiptIssued'];
  const rows = (orders || []).map((o) => header.map((k) => csvEscape(o[k])).join(','));
  return '\uFEFF' + [header.join(','), ...rows].join('\r\n');
}

/**
 * V22 Quantitative Pricing & Risk Metrics for Verified Cashflow Pools
 * Strictly derived from verified MRR, P=q^t pricing model, 20% first-loss buffer & -40% circuit breaker
 */
export function computeCashflowAiTelemetry(company, stressRatio = 1.0) {
  const pr = computePoolPricing(company, stressRatio);
  const ratio = clamp(Number.isFinite(Number(stressRatio)) ? Number(stressRatio) : 1.0, 0.5, 1.5);
  const spark = Array.isArray(company?.spark) && company.spark.length >= 2 ? company.spark : [100, 104, 108];
  const momPct = Number((((spark[spark.length - 1] - spark[0]) / Math.max(1, spark[0])) * 100).toFixed(1));

  // Model valuation per $1K face value: P=q^t baseline adjusted by disclosed revenue growth & scale
  const modelAdj =
    pr.riskState === 'AI_RISK_PAUSE'
      ? -18
      : pr.riskState === 'WATCH'
        ? -4
        : Math.round(clamp(4 + Math.max(0, momPct) * 0.55 + ((company?.mrr || 0) >= 80000 ? 5 : 2), 3, 20));
  const fairPer1000 = Math.round(clamp(pr.buyPer1000 + modelAdj, 510, 995) * 10) / 10;
  const basisBps = pr.buyPer1000 > 0 ? Math.round(((fairPer1000 - pr.buyPer1000) / pr.buyPer1000) * 10000) : 0;
  const isArb = basisBps >= 60 && pr.riskState === 'NORMAL';

  const netRetPct = pr.buyPer1000 > 0 ? Number((((1000 - pr.buyPer1000) / pr.buyPer1000) * 100).toFixed(1)) : 0;
  const zeroLossDropPct = Number((20 + netRetPct).toFixed(1));
  const haltDistancePct = Math.max(0, Math.round((ratio - 0.6) * 100));
  const dropPct = Math.max(0, Math.round((1 - ratio) * 100));
  const bufferRemainPct = clamp(Math.round(((20 - Math.min(20, dropPct)) / 20) * 100), 0, 100);
  const spreadPct = pr.buyPer1000 > 0 ? Number((((pr.buyPer1000 - pr.sellPer1000) / pr.buyPer1000) * 100).toFixed(2)) : 0;
  const agentBuyPct = pr.riskState === 'AI_RISK_PAUSE' ? 18 : clamp(Math.round(56 + basisBps * 0.13 + (momPct > 5 ? 7 : 0)), 44, 89);
  const rfqDiscountBps = clamp(Math.round(12 + Math.max(0, basisBps) * 0.09), 10, 34);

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
    riskState: pr.riskState,
  };
}
