// Loka V13 — AI-Native Agent-to-Agent (A2A) Privacy Exchange
// Bundled cleanly from match-v12/{data,copilot,swarm,charts,arena,modals,main}.js

/* === web/match-v12/data.js === */
// Loka V12 A2A Privacy Exchange — Pure Quantitative Engine, Single-Source Orderbook,
// Portfolio Accounting, Twin Limit State Machine, Stress Diagnostics & v11->v12 State Migration.
// Zero DOM dependencies — directly importable in Node.js unit tests.

const SCHEMA_VERSION = 12;
const STORAGE_KEY_V11 = 'loka_a2a_v11_state';
const STORAGE_KEY_V12 = 'loka_a2a_v12_state';
const USD_SAVINGS_APY = 0.045;

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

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
  const hex1 = hashCode(String(seed) + ':a').toString(16).padStart(8, '0').slice(0, 4);
  const hex2 = hashCode(String(seed) + ':b').toString(16).padStart(8, '0').slice(0, 4);
  return `0x${hex1}…${hex2}`;
}

function csvEscape(val) {
  let s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replaceAll('"', '""')}"`;
}

// Semantic tone keys resolved by CSS variables in both dark & light themes (>5.2:1 contrast)
const ICON_TONES = ['emerald', 'sky', 'teal', 'amber', 'violet', 'rose', 'indigo'];

const SEED_FALLBACK_ASSETS = [
  { domain: 'pingo.ai', name: 'Pingo', category: 'Consumer AI Language', mrr: 200000, growth: 31.5 },
  { domain: 'sembly.ai', name: 'Sembly AI', category: 'Enterprise Meeting AI', mrr: 143000, growth: 18.5 },
  { domain: 'moltsets.com', name: 'MoltSets', category: 'B2B AI Workflow SaaS', mrr: 118141, growth: 42.8 },
  { domain: 'gojiberry.ai', name: 'Gojiberry AI', category: 'AI GTM & Sales Agents', mrr: 112000, growth: 44.0 },
  { domain: 'patientdesk.ai', name: 'Patientdesk.ai', category: 'AI Clinic Voice Desk', mrr: 50000, growth: 39.0 },
  { domain: 'screenpipe.com', name: 'screenpipe', category: 'AI Memory Infrastructure', mrr: 50000, growth: 65.0 },
  { domain: 'larkagents.com', name: 'Lark', category: 'Supply Chain AI Agents', mrr: 20900, growth: 104.0 },
];

const PREIPO_POOLS = [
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

const AGENT_VAULTS = [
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

const LOCAL_NODES = [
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

const ISSUER_TIERS = {
  tier1: { labelZh: '头部独角兽', labelEn: 'Tier-1 Unicorn', baseRatio: 0.25, coPoolRatio: 0.35, mmMultiple: 0.72, dailyTurnoverPct: 0.14, estSpreadBps: 14 },
  standard: { labelZh: '成长型龙头', labelEn: 'Growth Leader', baseRatio: 0.25, coPoolRatio: 0.40, mmMultiple: 0.80, dailyTurnoverPct: 0.11, estSpreadBps: 20 },
  emerging: { labelZh: '稀缺成长期', labelEn: 'Emerging Rare', baseRatio: 0.30, coPoolRatio: 0.35, mmMultiple: 0.60, dailyTurnoverPct: 0.08, estSpreadBps: 28 },
};

function normalizeDiscoveryProject(raw, idx = 0) {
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
function computePoolPricing(company, stressRatio = 1.0) {
  const parsedRatio = Number(stressRatio);
  const ratio = clamp(Number.isFinite(parsedRatio) ? parsedRatio : 1.0, 0.5, 1.5);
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

  const baseM = Math.max(1000, Math.round(rawRev30d * 0.10));
  const baseT = Number((U / baseM).toFixed(1));
  const baseBuyRate = Math.pow(q, baseT);
  const pauseTThreshold = Number((baseT / 0.60).toFixed(1));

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
    pauseTThreshold,
    poolDepthUsd: Math.round(U * 1.45),
  };
}

function buyPer1000ToYieldPct(buyPer1000) {
  const px = clamp(Number(buyPer1000) || 900, 500, 999);
  return Number((((1000 - px) / px) * 100).toFixed(1));
}

function yieldPctToBuyPer1000(yieldPct) {
  const y = clamp(Number(yieldPct) || 10, 0.1, 100);
  return clamp(Math.round(1000 / (1 + y / 100)), 500, 999);
}

/**
 * Closed-form inverse solver: what revenue stress % triggers targetPer1000?
 */
function solveTwinTriggerStress(company, side, targetPer1000, triggerOp = 'LTE') {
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
function computeWaterfallScenarios(company, stressRatio = 1.0, faceValue = 5000) {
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
function computeYieldBenchmark(company, stressRatio = 1.0, faceValue = 5000, customBuyPer1000 = null) {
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
function computePreipoSnapshot(pool, otcShockBps = 0) {
  const shock = clamp(Number(otcShockBps) || 0, -90, 90);
  const effOtcRef = Number((pool.otcRefPrice * (1 + shock / 10000)).toFixed(2));
  const totalDepthUsd = pool.sellerBaseUsd + pool.exchangePoolUsd + pool.mmArbUsd;
  const midPrice = Number(((pool.buyPrice + pool.sellPrice) / 2).toFixed(2));
  const bidAskBps = Math.round(((pool.buyPrice - pool.sellPrice) / pool.otcRefPrice) * 10000);
  const otcBasisBps = Math.round(((effOtcRef - pool.buyPrice) / effOtcRef) * 10000);
  const arbTriggered = Math.abs(otcBasisBps) >= 20;
  return { ...pool, effOtcRef, midPrice, totalDepthUsd, bidAskBps, otcBasisBps, arbTriggered };
}

function buildPreipoOrderbook(pool, otcShockBps = 0) {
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

function computeIssuerListingPlan(plannedSaleUsd, tierKey = 'standard') {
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
function parseVaultReturnLabel(label) {
  const s = String(label || '').trim();
  const m = s.match(/([+-]?\d+(?:\.\d+)?)\s*%/);
  if (!m) return { kind: 'unknown', pct: 0 };
  const pct = Number(m[1]);
  if (/折价|discount/i.test(s) || pct < 0) return { kind: 'discount', pct: Math.abs(pct) };
  return { kind: 'yield', pct };
}

function computeVaultSnapshot(vault, userContrib = null, simExtra = null) {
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
function computeNodeYieldBreakdown(volumeUsd, feeModel = 'blended', tierPct = 45, businessMix = null) {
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

function computeNodeTierAuto(regionCode, communitySize, monthlyVolUsd) {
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
function computePortfolioSummary(state, projects = []) {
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

function diagnosePortfolioStress(state, projects = []) {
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
function createCleanSandboxPrefs(base = {}) {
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

function migrateState(raw) {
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

function buildOrdersCsv(orders) {
  const header = ['id', 'timestampIso', 'market', 'assetName', 'side', 'orderType', 'channel', 'aiusdDelta', 'gasSavedUsd', 'txHash', 'zkpPrivate', 'mode', 'receiptIssued'];
  const rows = (orders || []).map((o) => header.map((k) => csvEscape(o[k])).join(','));
  return '\uFEFF' + [header.join(','), ...rows].join('\r\n');
}

/* === web/match-v12/copilot.js === */
// Loka V12 Context-Aware AI Copilot, Multi-Client MCP Generator,
// Parameterized JSON-RPC 2.0 Simulator & Live A2A Execution Tape


function nowTimeStr() {
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((v) => String(v).padStart(2, '0')).join(':');
}

function getMcpClientSnippet(clientKey, nodeId = 'jp-tokyo', ammDomain = 'pingo.ai') {
  if (clientKey === 'codex') {
    return `[mcp_servers.loka_aiusd]
command = "npx"
args = ["-y", "@loka/aiusd-mcp-server"]

[mcp_servers.loka_aiusd.env]
LOKA_MCP_ENDPOINT = "https://exchange.loka.cash/api/mcp"
LOKA_AGENT_TOKEN = "<YOUR_LOKA_AGENT_TOKEN>"
LOKA_SETTLEMENT_ASSET = "AIUSD"
LOKA_LOCAL_NODE = "${nodeId}"
LOKA_PRIVACY_ZKP = "true"`;
  }
  if (clientKey === 'claude') {
    return JSON.stringify(
      {
        mcpServers: {
          'loka-aiusd': {
            command: 'npx',
            args: ['-y', '@loka/aiusd-mcp-server'],
            env: {
              LOKA_MCP_ENDPOINT: 'https://exchange.loka.cash/api/mcp',
              LOKA_AGENT_TOKEN: '<YOUR_LOKA_AGENT_TOKEN>',
              LOKA_SETTLEMENT_ASSET: 'AIUSD',
              LOKA_LOCAL_NODE: nodeId,
              LOKA_PRIVACY_ZKP: 'true',
            },
          },
        },
      },
      null,
      2
    );
  }
  if (clientKey === 'telegram') {
    return `import { createLokaMcpClient } from '@loka/aiusd-mcp-server/client';

const mcp = createLokaMcpClient({
  endpoint: 'https://exchange.loka.cash/api/mcp',
  agentToken: process.env.LOKA_AGENT_TOKEN, // <YOUR_LOKA_AGENT_TOKEN>
  localNode: '${nodeId}',
  settlementAsset: 'AIUSD',
  privacyZkp: true,
});

async function handleQuote(ctx, asset = '${ammDomain}') {
  return ctx.reply(JSON.stringify(await mcp.call('aiusd_quote', { asset, local_node_id: '${nodeId}' }), null, 2));
}`;
  }
  return `curl -X POST "https://exchange.loka.cash/api/mcp" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer <YOUR_LOKA_AGENT_TOKEN>" \\
  -d '{"jsonrpc":"2.0","id":"req_01","method":"tools/call","params":{"name":"aiusd_quote","arguments":{"market":"amm","asset":"${ammDomain}","amount_usd":5000,"local_node_id":"${nodeId}"}}}'`;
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
 * Parameterized JSON-RPC 2.0 Payload Builder (honestly reflects execution success or -32001 error)
 */
function buildMcpRpcPayload(toolName, state, helpers, execOutcome = null) {
  const draft = state.mcpDraft?.[toolName] || {};
  const rpcId = `req_${Date.now().toString(36).slice(-5)}`;
  const latencyMs = 14 + (Date.now() % 28);
  const summary = computePortfolioSummary(state, state.projects);
  const node = helpers.getNodeById ? helpers.getNodeById(draft.localNodeId || state.selectedNodeId) : helpers.getSelectedNode();

  if (toolName === 'aiusd_balance') {
    return {
      ok: true,
      latencyMs,
      request: { jsonrpc: '2.0', id: rpcId, method: 'tools/call', params: { name: 'aiusd_balance', arguments: { asset: draft.asset || 'AIUSD', local_node_id: node.id } } },
      response: {
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          mode: 'DEMO_SIMULATED',
          asset: draft.asset || 'AIUSD',
          equity_aiusd: summary.equityUsd,
          available_balance: summary.availableUsd,
          reserved_open_orders: summary.reservedOrdersUsd,
          positions_mark_value: summary.positionsMarkUsd,
          locked_45d_holdbacks: summary.lockedHoldbackUsd,
          gas_rebate_tier: '100% SUBSIDIZED ($0.00)',
          total_gas_saved_usd: summary.gasSavedUsd,
          local_node_id: node.id,
        },
      },
    };
  }

  if (toolName === 'aiusd_quote') {
    const mkt = draft.market || 'amm';
    const amt = Math.max(100, Number(draft.amountUsd) || 5000);
    if (mkt === 'preipo') {
      const p = PREIPO_POOLS.find((x) => x.id === draft.assetId) || helpers.getSelectedPreipo();
      const ob = buildPreipoOrderbook(p, state.preipoOtcShockBps);
      return {
        ok: true,
        latencyMs,
        request: { jsonrpc: '2.0', id: rpcId, method: 'tools/call', params: { name: 'aiusd_quote', arguments: { market: 'preipo', asset: p.id, amount_usd: amt, local_node_id: node.id } } },
        response: {
          jsonrpc: '2.0',
          id: rpcId,
          result: {
            mode: 'DEMO_SIMULATED',
            asset: p.name,
            seller_base_pool_usd: ob.snap.sellerBaseUsd,
            total_depth_usd: ob.snap.totalDepthUsd,
            buy_price_aiusd: ob.snap.buyPrice,
            sell_price_aiusd: ob.snap.sellPrice,
            spread_bps: ob.snap.bidAskBps,
            est_shares: Number((amt / ob.snap.buyPrice).toFixed(2)),
          },
        },
      };
    }
    const co = state.projects.find((x) => x.domain === draft.assetId) || helpers.getSelectedAmm();
    const pr = computePoolPricing(co, state.stressRatio);
    return {
      ok: true,
      latencyMs,
      request: { jsonrpc: '2.0', id: rpcId, method: 'tools/call', params: { name: 'aiusd_quote', arguments: { market: 'amm', asset: co?.domain || 'pingo.ai', amount_usd: amt, local_node_id: node.id } } },
      response: {
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          mode: 'DEMO_SIMULATED',
          asset: co?.name || 'Pingo',
          formula: `${pr.q}^${pr.t}`,
          buy_per_1000_aiusd: pr.buyPer1000,
          sell_per_1000_aiusd: pr.sellPer1000,
          pay_for_face_aiusd: Math.round(amt * pr.buyRate),
          risk_gate: pr.riskState,
        },
      },
    };
  }

  if (toolName === 'aiusd_trade') {
    const side = draft.side === 'sell' ? 'sell' : 'buy';
    const mkt = draft.market === 'preipo' ? 'preipo' : 'amm';
    const amt = Math.max(100, Number(draft.amountUsd) || 1000);
    const req = {
      jsonrpc: '2.0',
      id: rpcId,
      method: 'tools/call',
      params: { name: 'aiusd_trade', arguments: { side, market: mkt, asset: draft.assetId || 'pingo.ai', amount_usd: amt, local_node_id: node.id, privacy_zkp: draft.privacyZkp !== false } },
    };

    if (execOutcome && execOutcome.ok === false) {
      return {
        ok: false,
        latencyMs,
        request: req,
        response: {
          jsonrpc: '2.0',
          id: rpcId,
          error: {
            code: execOutcome.code || -32001,
            message: execOutcome.reason || 'TRADE_REJECTED',
            hint: execOutcome.hint || 'Check AIUSD balance or held position before retrying.',
          },
        },
      };
    }

    return {
      ok: true,
      latencyMs,
      request: req,
      response: {
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          mode: 'DEMO_SIMULATED',
          receipt_issued: false,
          status: 'EXECUTED_SIMULATION',
          side: side.toUpperCase(),
          market: mkt.toUpperCase(),
          asset: execOutcome?.assetName || draft.assetId || 'Pingo',
          amount_usd: amt,
          gas_fee_aiusd: 0,
          local_node_id: node.id,
          privacy_proof: execOutcome?.txHash || shortHash(`mcp:${Date.now()}`),
          synced_to_portfolio: Boolean(execOutcome?.synced),
        },
      },
    };
  }

  // aiusd_settle
  const calc = computeNodeYieldBreakdown(
    draft.volumeUsd || state.nodeVolUsd,
    draft.feeModel || state.nodeFeeRateModel,
    draft.tierPct || state.nodeAllocPct,
    node.businessMix
  );
  return {
    ok: true,
    latencyMs,
    request: {
      jsonrpc: '2.0',
      id: rpcId,
      method: 'tools/call',
      params: { name: 'aiusd_settle', arguments: { local_node_id: node.id, monthly_volume_usd: calc.volumeUsd, fee_model: calc.feeModel, tier_pct: calc.tierPct } },
    },
    response: {
      jsonrpc: '2.0',
      id: rpcId,
      result: {
        mode: 'DEMO_SIMULATED',
        receipt_issued: false,
        local_node_id: node.id,
        region: node.region,
        monthly_volume_usd: calc.volumeUsd,
        protocol_fee_rate: calc.feeRateLabel,
        node_tier_pct: calc.tierPct,
        monthly_node_incentive_aiusd: calc.monthlyNodePayout,
        breakdown_by_line: Object.fromEntries(calc.lines.map((l) => [l.key, l.payoutUsd])),
        user_gas_rebate: '100% ($0.00 · Protocol Treasury Funded)',
        settlement_rail: 'AIUSD T+0',
      },
    },
  };
}

/**
 * Dual-slot Natural Language Twin Limit Parser
 * e.g. "Pingo 跌到 $880 自动买 $3,000" -> { domain: 'pingo.ai', side: 'buy', triggerPer1000: 880, faceValue: 3000 }
 */
function parseTwinLimitIntent(rawText, projects) {
  const text = String(rawText || '').trim();
  const lower = text.toLowerCase();
  const hasTrigger = /(跌到|跌至|低于|触及|降到|涨到|涨至|高于|回升到|<=|>=|\b(?:below|under|above|reach|at)\b)/i.test(text);
  const hasOrderCue = /(自动买|自动卖|挂单|限价|分身单|分身|买|卖|buy|sell|limit)/i.test(text);
  if (!hasTrigger || !hasOrderCue) return null;

  const matched = [...(projects || [])]
    .sort((a, b) => b.name.length - a.name.length)
    .find((p) => lower.includes(p.domain) || lower.includes(p.name.toLowerCase()) || lower.includes(p.domain.split('.')[0]));
  if (!matched) return null;

  const trigRe = /(跌到|跌至|低于|触及|降到|涨到|涨至|高于|回升到|<=|>=|\b(?:below|under|above|reach|at)\b)\s*\$?\s*(\d+(?:\.\d+)?)\s*(块|美元|aiusd|usd)?/i;
  const tm = text.match(trigRe);
  if (!tm) return null;
  let triggerPer1000 = Number(tm[2]);
  if (triggerPer1000 > 0 && triggerPer1000 <= 1.0) triggerPer1000 = Math.round(triggerPer1000 * 1000);
  else triggerPer1000 = Math.round(triggerPer1000);

  const side =
    /(涨到|涨至|高于|回升到|>=|\babove\b|自动卖|卖出|卖|\bsell\b)/i.test(text) && !/(自动买|买入|\bbuy\b)/i.test(text)
      ? 'sell'
      : 'buy';

  const rest = text.replace(tm[0], ' ');
  let faceValue = 5000;
  const wanM = rest.match(/(\d+(?:\.\d+)?)\s*万/);
  const kM = rest.match(/\$?\s*(\d+(?:\.\d+)?)\s*[kK]\b/);
  const numM = rest.match(/\$?\s*(\d{1,3}(?:,\d{3})+|\d{3,7})/);
  if (wanM) faceValue = Math.round(parseFloat(wanM[1]) * 10000);
  else if (kM) faceValue = Math.round(parseFloat(kM[1]) * 1000);
  else if (numM) faceValue = Math.round(parseFloat(numM[1].replace(/,/g, '')));

  return {
    domain: matched.domain,
    assetName: matched.name,
    side,
    triggerPer1000,
    faceValue: Math.max(100, faceValue),
  };
}

/**
 * 10-Priority Context-Aware AI Copilot Router
 */
function buildCopilotReply(rawText, state, helpers) {
  const isZh = state.lang === 'zh';
  const text = String(rawText || '').trim();
  const lower = text.toLowerCase();

  // P1: Clear chat
  if (/^(清空对话|重置对话|clear chat|\/clear)$/i.test(text) || lower.includes('清空对话')) {
    return {
      text: isZh ? '已清空历史会话。你可以随时输入预算、挂分身限价单、诊断持仓抗压，或启动 90 秒路演模式。' : 'Conversation cleared. Ask for allocation ideas, stress diagnostics, Twin limit orders, or start the 90s Pitch Walkthrough.',
      effect: { type: 'clear_chat' },
    };
  }

  // P2: Theme toggle
  if (/(切亮色|亮色模式|白色主题|light mode)/i.test(text)) {
    return {
      text: isZh ? '已为你切换至「冷静石板亮色模式」，全站 SVG 图表与图标已按 WCAG AA 对比度自动重绘。' : 'Switched to Crisp Slate Light theme with WCAG AA re-calibrated charts.',
      effect: { type: 'set_theme', value: 'light' },
    };
  }
  if (/(切暗色|暗黑模式|深色模式|dark mode)/i.test(text)) {
    return {
      text: isZh ? '已切换回「曜石暗黑终端」模式。' : 'Switched back to Obsidian Dark terminal.',
      effect: { type: 'set_theme', value: 'dark' },
    };
  }

  // P3: Guided Pitch Walkthrough / Demo Script
  if (/(投资人演示|节点演示|路演|演示剧本|investor demo|node demo|walkthrough)/i.test(text)) {
    return {
      text: isZh
        ? '已准备好两套 90 秒一键演示剧本：可直接启动底部悬浮路演播放器，或分步点击下面动作实时演示给投资人 / 日韩节点老板：'
        : 'Ready for a 90-second live pitch — launch the floating Walkthrough Player or trigger individual demo steps below:',
      actions: [
        { label: isZh ? '▶ 启动 90 秒 4 幕自动路演' : '▶ Launch 90s 4-Act Pitch', type: 'start_walkthrough' },
        { label: isZh ? '打开票方 ≥$500K 上柜测算' : 'Open Issuer ≥$500K Calc', type: 'open_issuer' },
        { label: isZh ? '打开日韩节点申请沙盒' : 'Open JP/KR Node Sandbox', type: 'open_node_drawer' },
      ],
    };
  }

  // P4: Portfolio Stress Diagnostics (MUST run BEFORE generic stress!)
  if (/(诊断|抗压|回撤|我的持仓|组合风险|portfolio|drawdown|diagnos)/i.test(text)) {
    const diag = diagnosePortfolioStress(state, state.projects);
    return {
      text: diag.isSample
        ? isZh
          ? `当前账户为空仓，以下按示例持仓（${diag.sampleName} 面值 $5,000）测算 100% / 70% / 50% 三档营收压力下、叠加 Loka 20% 首损缓冲后的抗压表现：`
          : `No open positions yet — showing sample stress test on $5,000 ${diag.sampleName} across 100% / 70% / 50% revenue scenarios:`
        : isZh
          ? `已读取你的真实沙盒持仓（${state.positions.length} 笔），完成 100% / 70% / 50% 三档营收压力诊断（注：20% 首损仅针对预设风险池额度，Pre-IPO 二期依赖票方 ≥$500K 底池）：`
          : `Stress-tested your ${state.positions.length} open position(s) across 100% / 70% / 50% revenue scenarios:`,
      widget: 'portfolio_stress_diag',
      diag,
      actions: [
        { label: isZh ? '主图切 20% 首损瀑布视图' : 'Open 20% Waterfall Chart', type: 'amm_view', value: 'waterfall' },
        { label: isZh ? '主图模拟 -50% 营收压力' : 'Test -50% Stress Live', type: 'stress', value: 0.5 },
        { label: isZh ? '恢复 100% 营收' : 'Reset to 100%', type: 'stress', value: 1.0 },
      ],
    };
  }

  // P5: Dual-Slot Natural Language Twin Limit Order
  const twinIntent = parseTwinLimitIntent(text, state.projects);
  if (twinIntent) {
    return {
      text: isZh
        ? `已解析分身限价单（未自动扣款）：${twinIntent.assetName} · ${twinIntent.side === 'buy' ? 'Buy' : 'Sell'} 面值 ${fmtUsd(twinIntent.faceValue)}，目标触发价 ${twinIntent.side === 'buy' ? '≤' : '≥'} $${twinIntent.triggerPer1000}。你可以直接一键部署，或载入右侧面板微调：`
        : `Parsed Twin Limit order (not yet placed): ${twinIntent.assetName} · ${twinIntent.side.toUpperCase()} ${fmtUsd(twinIntent.faceValue)} at ${twinIntent.side === 'buy' ? '≤' : '≥'} $${twinIntent.triggerPer1000}:`,
      effect: { type: 'prefill_twin_limit', ...twinIntent },
      actions: [
        {
          label: isZh ? `确认部署分身挂单 (${twinIntent.side === 'buy' ? 'Buy' : 'Sell'} $${twinIntent.triggerPer1000})` : `Confirm Twin Order ($${twinIntent.triggerPer1000})`,
          type: 'create_twin_limit',
          ...twinIntent,
        },
        { label: isZh ? '仅载入右侧限价面板 →' : 'Load into Ticket →', type: 'prefill_twin_limit', ...twinIntent },
      ],
    };
  }

  // P6: Stress Slider Trigger
  if (lower.includes('腰斩') || lower.includes('减半') || lower.includes('-50') || lower.includes('stress')) {
    return {
      text: isZh
        ? '已把主图营收压力滑块调至 50%（模拟公司月收腰斩）。曲线上的 Buy/Sell 定价点已自动滑移，并点亮 AI 异常保护带。'
        : 'Shifted revenue stress slider to 50% (-50% shock). Watch P = qᵗ re-price and activate the AI pause band.',
      effect: { type: 'stress', value: 0.5 },
      actions: [
        { label: isZh ? '看 20% 首损瀑布图' : 'View 20% Waterfall', type: 'amm_view', value: 'waterfall' },
        { label: isZh ? '恢复 100% 正常营收' : 'Reset to 100%', type: 'stress', value: 1.0 },
      ],
    };
  }
  if (lower.includes('恢复') || lower.includes('正常') || lower.includes('reset')) {
    return {
      text: isZh ? '已恢复 100% 正常核验营收水平。' : 'Restored 100% baseline revenue.',
      effect: { type: 'stress', value: 1.0 },
    };
  }

  // P7: Formula Verifier
  if (lower.includes('公式') || lower.includes('复算') || lower.includes('q^t') || lower.includes('p=') || lower.includes('formula') || lower.includes('verify')) {
    return {
      text: isZh
        ? '透明定价公式只有一行：Buy = 0.99ᵗ，Sell = min(0.90, Buy²)，其中 t = 未收总额 U ÷ 月抽成 m。改下面任意数字即可实时复算，并可把验算点直接叠加到主图曲线上：'
        : 'One transparent formula: Buy = 0.99ᵗ, Sell = min(0.90, Buy²), where t = U / m. Edit below and pin directly on the curve:',
      widget: 'formula_calc',
    };
  }

  // P8: Direct Market Trade Preparation
  let budget = null;
  const wanMatch = text.match(/(\d+(?:\.\d+)?)\s*万/);
  const kMatch = text.match(/\$?\s*(\d+(?:\.\d+)?)\s*[kK]\b/);
  const numMatch = text.match(/\$?\s*(\d{1,3}(?:,\d{3})+|\d{3,7})/);
  if (wanMatch) budget = Math.round(parseFloat(wanMatch[1]) * 10000);
  else if (kMatch) budget = Math.round(parseFloat(kMatch[1]) * 1000);
  else if (numMatch) budget = Math.round(parseFloat(numMatch[1].replace(/,/g, '')));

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
        ? `已备好 ${matchedCompany.name} 的 ${side === 'buy' ? 'Buy' : 'Sell'} 市价单（面值 ${fmtUsd(face)}，${side === 'buy' ? `实付 ${fmtUsd(pay)} AIUSD，预计到期净赚 +${fmtUsd(face - pay)}` : `85% 立即可提 ${fmtUsd(Math.round(face * pr.sellRate * 0.85))} AIUSD`}，Gas $0）：`
        : `Prepared ${side.toUpperCase()} ticket for ${matchedCompany.name} (${fmtUsd(face)} face value, Gas $0):`,
      effect: { type: 'prefill_amm', domain: matchedCompany.domain, side, faceValue: face },
      actions: [
        { label: isZh ? `载入右侧 ${side === 'buy' ? 'Buy' : 'Sell'} 下单框 →` : `Load ${side.toUpperCase()} Ticket →`, type: 'prefill_amm', domain: matchedCompany.domain, side, faceValue: face },
      ],
    };
  }

  // P9: Pre-IPO / Vault / MCP & Nodes
  if (/(pre-ipo|preipo|底池|50万|500k|搬砖|spacex|databricks|stripe|上柜)/i.test(text)) {
    const rows = PREIPO_POOLS.map((p) => {
      const s = computePreipoSnapshot(p, state.preipoOtcShockBps);
      return { id: s.id, name: s.name, sellerBase: fmtCompact(s.sellerBaseUsd), totalDepth: fmtCompact(s.totalDepthUsd), buy: `$${s.buyPrice.toFixed(2)}`, spread: `${s.bidAskBps} bps` };
    });
    return {
      text: isZh
        ? 'Pre-IPO 防假货 & 做深度靠三层真资金：① 票方先锁 ≥$50 万底池过滤空气中介；② Loka 同步配底池；③ 第三方 MM 用 AIUSD 搬砖把点差压在 12–25 bps（盘口每档均可点击直接下单）：'
        : 'Pre-IPO 3-layer defense: ≥$500K seller base + Loka co-pool + 3P MM arbitrage in AIUSD (12–25 bps):',
      widget: 'preipo_compare',
      rows,
      actions: [
        { label: isZh ? '切换到 Pre-IPO 盘口视图' : 'Open Pre-IPO Orderbook', type: 'market', value: 'preipo' },
        { label: isZh ? '打开票方上柜测算器' : 'Open Issuer Calculator', type: 'open_issuer' },
      ],
    };
  }

  if (/(机枪池|大单|vault|telegram|分身|隐私|谈判)/i.test(text)) {
    const snaps = AGENT_VAULTS.map((v) => computeVaultSnapshot(v, state.vaultContributions[v.id], state.vaultSimActivity[v.id]));
    return {
      text: isZh
        ? '百万级非标大单由双方 AI 分身在隐身状态下 4 轮锁价（泄露字段为 0），再由 Telegram + 链上 Agent 自动聚合资金交割。可立即点击回放双分身隐私谈判实况：'
        : 'AI Twins lock $1M+ private terms across 4 zero-leak rounds, then Telegram & on-chain agents auto-fill:',
      widget: 'vault_list',
      rows: snaps.map((s) => ({ id: s.id, name: isZh ? s.nameZh : s.nameEn, filled: `${fmtCompact(s.filledUsd)} / ${fmtCompact(s.targetUsd)} (${s.progressPct}%)`, agents: `${s.totalAgents} Agents`, yieldStr: s.estReturnPct })),
      actions: [
        { label: isZh ? '▶ 回放双分身隐私谈判实况' : '▶ Play Blind Twin Replay', type: 'vault_replay' },
      ],
    };
  }

  if (/(mcp|codex|claude|节点|日韩|日本|韩国|aiusd|node)/i.test(text)) {
    const node = helpers.getSelectedNode();
    const calc = computeNodeYieldBreakdown(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct, node.businessMix);
    return {
      text: isZh
        ? `AIUSD-MCP 支持 Codex / Claude Desktop / Telegram Bot 一键接入。当前节点（${node.region}）按 ${fmtCompact(calc.volumeUsd)} 月量与 ${calc.tierPct}% 激励档位，预计月收益 ${fmtUsd(calc.monthlyNodePayout)} AIUSD（AMM ${fmtUsd(calc.lines[0].payoutUsd)} + Pre-IPO ${fmtUsd(calc.lines[1].payoutUsd)} + 机枪池 ${fmtUsd(calc.lines[2].payoutUsd)}），社区用户 Gas $0.00 由协议金库全额补贴。`
        : `AIUSD-MCP plugs into Codex, Claude & Telegram. Est. monthly node incentive: ${fmtUsd(calc.monthlyNodePayout)} AIUSD (${calc.tierPct}% tier) with 100% treasury-funded Gas rebates.`,
      actions: [
        { label: isZh ? '打开 MCP 调试 & 4 平台代码' : 'Open MCP Console & Snippets', type: 'market', value: 'mcp' },
        { label: isZh ? '申请成为本地节点（演练）' : 'Apply as Local Node (Sandbox)', type: 'open_node_drawer' },
      ],
    };
  }

  // P10: Default Top-3 Allocation Recommendation
  const deployBudget = budget ? Math.max(1000, budget) : 10000;
  const ranked = state.projects
    .slice(0, 12)
    .map((co) => {
      const pr = computePoolPricing(co, state.stressRatio);
      const faceEst = Math.round(deployBudget / pr.buyRate);
      return { co, pr, faceEst, netProfit: faceEst - deployBudget };
    })
    .sort((a, b) => b.co.mrr - a.co.mrr)
    .slice(0, 3);

  return {
    text: isZh
      ? `按当前 ${Math.round(state.stressRatio * 100)}% 营收口径与 ${fmtUsd(deployBudget)} AIUSD 预算，已从核验营收池筛选出 Top 3 标的（点击直接载入右侧 Buy 下单框）：`
      : `Top 3 verified pools for ${fmtUsd(deployBudget)} AIUSD at ${Math.round(state.stressRatio * 100)}% revenue baseline:`,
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

/* === web/match-v12/swarm.js === */
// Loka V13 — AI-Native Multi-Agent Swarm Engine, Mandate Guardrails & MCP Bus
// Zero DOM dependencies — 100% deterministic & unit-testable


const MIN_PREIPO_BASE_USD = 500_000;

const DEFAULT_MANDATE = Object.freeze({
  maxPerTradeUsd: 10_000,
  minDiscountOrAprPct: 15,
  minPreipoBaseUsd: MIN_PREIPO_BASE_USD,
  zkpRequired: true,
  autoPauseDrop40: true,
  maxAutoSessionTrades: 3,
});

const SWARM_PRESETS = [
  {
    id: 'amm_diversify',
    icon: '✦',
    tone: 'emerald',
    labelZh: '分散 Buy 年化 >18% · $10K',
    labelEn: 'Diversify $10K >18% APR',
    promptZh: '用 $10,000 分散 Buy 年化 >18% 的现金流池，分身自动守卫 -30% 止损',
    promptEn: 'Allocate $10,000 across >18% APR cashflow pools with automatic -30% twin guard',
  },
  {
    id: 'preipo_blind',
    icon: '🛡',
    tone: 'violet',
    labelZh: 'SpaceX 盲谈 $25K · 底池≥$50万',
    labelEn: 'Blind Bid SpaceX $25K (≥$500K)',
    promptZh: '派分身去和 SpaceX 票方 Agent 盲谈 $25,000 额度，底池不满 $50 万直接拒单',
    promptEn: 'Send my twin to blind-negotiate $25,000 SpaceX Pre-IPO, reject if seller base < $500K',
  },
  {
    id: 'autopilot_scan',
    icon: '⚡',
    tone: 'neural',
    labelZh: 'Auto-Pilot 全市场折价 >15%',
    labelEn: 'Auto-Pilot Scan >15% Discount',
    promptZh: '开启自动驾驶模式：扫描全市场折价 >15% 自动 Buy',
    promptEn: 'Enable Auto-Pilot: scan all markets for >15% discount and auto Buy',
  },
  {
    id: 'stress_guard',
    icon: '▽',
    tone: 'amber',
    labelZh: '演练 -50% 营收冲击与 AI 停盘',
    labelEn: 'Simulate -50% Shock & AI Halt',
    promptZh: '演练营收 -50% 压力冲击，验证 AI 自动停盘与 20% 首损保护',
    promptEn: 'Simulate -50% revenue shock to verify AI risk pause & 20% first-loss shield',
  },
];

function extractDollarAmount(text, fallback = 10000) {
  // Strip base-pool floor clauses (e.g., "底池不满 $50 万" / "< $500K") before extracting order budget
  const cleaned = String(text || '').replace(/(?:底池|base\s*pool|seller\s*base)[^\d$]{0,8}\$?\s*\d+(?:\.\d+)?\s*(?:万|[kKmM])?/gi, '');
  const usdMatches = [...cleaned.matchAll(/\$\s*(\d{1,3}(?:,\d{3})+|\d{3,7})/g)]
    .map((m) => Number(m[1].replace(/,/g, '')))
    .filter((n) => Number.isFinite(n) && n >= 500 && n !== 500000);
  if (usdMatches.length > 0) return usdMatches[0];
  const kMatch = cleaned.match(/\$?\s*(\d+(?:\.\d+)?)\s*[kK]\b/);
  if (kMatch && Number(kMatch[1]) !== 500) return Math.round(Number(kMatch[1]) * 1000);
  const wanMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*万/);
  if (wanMatch && Number(wanMatch[1]) !== 50) return Math.round(Number(wanMatch[1]) * 10000);
  return fallback;
}

function extractPercent(text, regex, fallback) {
  const m = String(text || '').match(regex);
  if (!m) return fallback;
  const v = Number(m[1]);
  return Number.isFinite(v) ? v : fallback;
}

function parseSwarmIntent(rawText, projects = []) {
  const text = String(rawText || '').trim();
  const q = text.toLowerCase();

  // 1. Auto-Pilot scan intent
  if (/自动驾驶|auto[- ]?pilot|全自动|自动扫描|scan all markets/i.test(text)) {
    const minDiscountPct = extractPercent(text, /(?:折价|discount|年化|apr|yield)[^\d]{0,8}(\d+(?:\.\d+)?)\s*%/i, 15);
    return {
      intentType: 'AUTOPILOT_DISCOUNT_SCAN',
      rawIntent: text,
      budgetUsd: extractDollarAmount(text, 5000),
      minDiscountPct,
      minAprPct: minDiscountPct,
      stopLossPct: -30,
      minSellerBaseUsd: MIN_PREIPO_BASE_USD,
      targetMarket: 'amm',
      targetAssetId: null,
      requireAutoPilot: true,
    };
  }

  // 2. Stress shock & AI halt simulation
  if (/压力|冲击|停盘|熔断|首损|shock|waterfall|halt|first-?loss/i.test(text) && /-?\s*50\s*%|腰斩|演练|simulate|verify/i.test(text)) {
    return {
      intentType: 'STRESS_HEDGE',
      rawIntent: text,
      budgetUsd: 5000,
      shockRatio: 0.5,
      targetMarket: 'amm',
      targetAssetId: projects[0]?.domain || 'pingo.ai',
      requireAutoPilot: false,
    };
  }

  // 3. Pre-IPO blind negotiation intent
  const matchedPreipo = PREIPO_POOLS.find(
    (p) => q.includes(p.name.toLowerCase()) || q.includes(p.code.toLowerCase()) || q.includes(p.id.replace('preipo-', ''))
  );
  if (matchedPreipo || /pre-?ipo|票方|底池|50\s*万|500k|盲谈|blind[- ]?negotiate/i.test(text)) {
    const pool = matchedPreipo || PREIPO_POOLS[0];
    const budgetUsd = extractDollarAmount(text, 25000);
    const forceLowBaseTest = /测试拒单|不足\s*50|低于\s*50|38\s*万|380k|fail\s*base|reject\s*test/i.test(text);
    return {
      intentType: 'PREIPO_BLIND_NEGOTIATE',
      rawIntent: text,
      budgetUsd,
      minSellerBaseUsd: MIN_PREIPO_BASE_USD,
      forceLowBaseTest,
      targetMarket: 'preipo',
      targetAssetId: pool.id,
      requireAutoPilot: false,
    };
  }

  // 4. Vault syndicate intent
  if (/机枪池|拼团|跟投|telegram|vault|syndicate/i.test(text)) {
    const vault = AGENT_VAULTS.find((v) => q.includes(v.code.toLowerCase())) || AGENT_VAULTS[0];
    return {
      intentType: 'VAULT_SYNDICATE',
      rawIntent: text,
      budgetUsd: extractDollarAmount(text, 10000),
      targetMarket: 'vault',
      targetAssetId: vault.id,
      requireAutoPilot: false,
    };
  }

  // 5. Local Node / MCP intent
  if (/节点|日韩|tokyo|seoul|mcp|codex|claude/i.test(text)) {
    const node = /seoul|首尔|韩国|kr/i.test(text) ? LOCAL_NODES[1] : LOCAL_NODES[0];
    return {
      intentType: 'NODE_MCP_SYNC',
      rawIntent: text,
      budgetUsd: 0,
      targetMarket: 'mcp',
      targetAssetId: node.id,
      requireAutoPilot: false,
    };
  }

  // 6. Default: AMM Diversify & Guard (or single-asset AMM buy/sell)
  const budgetUsd = extractDollarAmount(text, 10000);
  const minAprPct = extractPercent(text, /(?:年化|apr|收益|yield|折价|discount)[^\d]{0,8}(\d+(?:\.\d+)?)\s*%/i, 18);
  const stopLossVal = extractPercent(text, /(?:-|跌破|止损|guard|stop)[^\d]{0,6}(\d+(?:\.\d+)?)\s*%/i, 30);
  const specificProject = (projects || []).find(
    (p) => q.includes(p.name.toLowerCase()) || q.includes(p.domain.split('.')[0].toLowerCase())
  );
  return {
    intentType: 'AMM_DIVERSIFY_GUARD',
    rawIntent: text,
    budgetUsd,
    minAprPct,
    stopLossPct: -Math.abs(stopLossVal),
    specificDomain: specificProject ? specificProject.domain : null,
    targetMarket: 'amm',
    targetAssetId: specificProject ? specificProject.domain : projects[0]?.domain || 'pingo.ai',
    requireAutoPilot: false,
  };
}

function validateMandateGuardrails(mandate, candidate) {
  const m = { ...DEFAULT_MANDATE, ...(mandate || {}) };
  const amountUsd = Math.max(0, Number(candidate.amountUsd) || 0);
  const violations = [];

  if (candidate.market === 'preipo') {
    const sellerBase = Number(candidate.sellerBaseUsd);
    if (Number.isFinite(sellerBase) && sellerBase < MIN_PREIPO_BASE_USD) {
      violations.push({
        code: -32010,
        key: 'BASE_POOL_FLOOR_VIOLATION',
        msgZh: `票方底池 ${fmtCompact(sellerBase)} 低于 Loka 硬门槛 $500K，Risk Sentinel 已自动拒单`,
        msgEn: `Seller base pool ${fmtCompact(sellerBase)} is below Loka $500K hard floor — auto-rejected`,
      });
    }
  }

  if (m.autoPauseDrop40 && candidate.riskState === 'AI_RISK_PAUSE') {
    violations.push({
      code: -32012,
      key: 'AI_RISK_PAUSE_HALT',
      msgZh: '触发 AI 异常熔断（营收跌破 -40%），新开 Buy 已被保护暂停',
      msgEn: 'AI Risk Pause active (revenue below -40%); new Buy orders halted',
    });
  }

  if (amountUsd > m.maxPerTradeUsd && !candidate.bypassPerTradeCap) {
    violations.push({
      code: -32011,
      key: 'MANDATE_CAP_EXCEEDED',
      msgZh: `单笔金额 ${fmtUsd(amountUsd)} 超出分身护栏上限 ${fmtUsd(m.maxPerTradeUsd)}（可在右舱调高）`,
      msgEn: `Order size ${fmtUsd(amountUsd)} exceeds Mandate cap ${fmtUsd(m.maxPerTradeUsd)}`,
    });
  }

  if (Number.isFinite(candidate.availableAiusd) && amountUsd > candidate.availableAiusd) {
    violations.push({
      code: -32002,
      key: 'INSUFFICIENT_AIUSD',
      msgZh: `可用 AIUSD (${fmtUsd(candidate.availableAiusd)}) 不足，请点顶栏 +领币`,
      msgEn: `Insufficient AIUSD (${fmtUsd(candidate.availableAiusd)}). Click +Mint in topbar.`,
    });
  }

  if (Number.isFinite(candidate.yieldOrDiscountPct) && candidate.enforceMinYield && candidate.yieldOrDiscountPct < m.minDiscountOrAprPct) {
    violations.push({
      code: -32013,
      key: 'YIELD_BELOW_MANDATE',
      msgZh: `当前回报/折价 ${candidate.yieldOrDiscountPct.toFixed(1)}% 低于护栏门槛 ${m.minDiscountOrAprPct}%`,
      msgEn: `Return/discount ${candidate.yieldOrDiscountPct.toFixed(1)}% is below mandate floor ${m.minDiscountOrAprPct}%`,
    });
  }

  return {
    ok: violations.length === 0,
    violations,
    primaryViolation: violations[0] || null,
  };
}

function computeAgentMatchScore(item, market, state) {
  if (market === 'amm') {
    const pr = computePoolPricing(item, state.stressRatio);
    const yieldScore = Math.min(44, pr.yieldPct * 2.8);
    const revScore = Math.min(42, Math.log10(Math.max(10000, pr.rev30d)) * 7.8);
    const riskPenalty = pr.riskState === 'AI_RISK_PAUSE' ? -45 : pr.riskState === 'WATCH' ? -14 : 14;
    const score = Math.max(28, Math.min(99, Math.round(yieldScore + revScore + riskPenalty)));
    const agentStatus =
      pr.riskState === 'AI_RISK_PAUSE' ? 'Paused' : pr.yieldPct >= 10.5 ? 'Arb' : 'Quote';
    const latencyMs = 16 + ((item.domain.length * 7) % 28);
    return {
      score,
      agentStatus,
      latencyMs,
      agentTag: `${item.code}-Pool-Agent`,
      actionHintZh: pr.riskState === 'AI_RISK_PAUSE' ? 'AI 停盘护卫' : pr.yieldPct >= 19 ? '高折价 Buy' : '实时报价',
      actionHintEn: pr.riskState === 'AI_RISK_PAUSE' ? 'AI Halt' : pr.yieldPct >= 19 ? 'High Yield' : 'Live Quote',
    };
  }
  if (market === 'preipo') {
    const s = computePreipoSnapshot(item, state.preipoOtcShockBps);
    const effBase = state.preipoBaseOverrides?.[item.id] ?? s.sellerBaseUsd;
    const baseOk = effBase >= MIN_PREIPO_BASE_USD;
    const score = baseOk ? Math.min(98, 76 + Math.round(s.totalDepthUsd / 140000)) : 22;
    return {
      score,
      agentStatus: baseOk ? 'Arb' : 'Paused',
      latencyMs: 14 + ((item.id.length * 5) % 19),
      agentTag: `${item.code}-Issuer-Agent`,
      actionHintZh: baseOk ? '3P MM 压点差' : '底池<$50万拒单',
      actionHintEn: baseOk ? '3P MM Arb' : 'Base <$500K',
    };
  }
  if (market === 'vault') {
    const s = computeVaultSnapshot(item, state.vaultContributions?.[item.id], state.vaultSimActivity?.[item.id]);
    const score = Math.min(97, 70 + Math.round(s.progressPct * 0.28));
    return {
      score,
      agentStatus: s.progressPct >= 95 ? 'Arb' : 'Vault',
      latencyMs: 22 + ((item.id.length * 3) % 16),
      agentTag: `TG-${s.totalAgents}A-Syndicate`,
      actionHintZh: s.readyToSettle ? '满额待结算' : '双分身拼单中',
      actionHintEn: s.readyToSettle ? 'Ready Settle' : 'Blind Pooling',
    };
  }
  // mcp / local node
  const score = Math.min(96, 72 + Math.round(item.tierPct * 0.45));
  return {
    score,
    agentStatus: 'Quote',
    latencyMs: 18,
    agentTag: `${item.code}-Node-Router`,
    actionHintZh: `${item.tierPct}% 激励在线`,
    actionHintEn: `${item.tierPct}% Active`,
  };
}

function buildSwarmPlan(rawText, state, helpers) {
  const isZh = state.lang === 'zh';
  const parsed = parseSwarmIntent(rawText, state.projects);
  const swarmId = `SWM-${shortHash(`${rawText}:${Date.now()}`).slice(2, 6).toUpperCase()}`;
  const mandate = { ...DEFAULT_MANDATE, ...(state.mandate || {}) };

  const baseAgents = [
    { role: 'MY_TWIN', label: 'My-Twin #0x7e4a', status: 'DONE', latencyMs: 18 },
    { role: 'ORACLE', label: 'Pricing-Oracle-Agent', status: 'DONE', latencyMs: 26 },
    { role: 'SENTINEL', label: 'Risk-Sentinel-Agent', status: 'DONE', latencyMs: 21 },
    { role: 'SETTLER', label: 'AIUSD-MCP-Settler', status: 'READY', latencyMs: 14 },
  ];

  // 1. Pre-IPO Blind Negotiation
  if (parsed.intentType === 'PREIPO_BLIND_NEGOTIATE') {
    const pool = PREIPO_POOLS.find((p) => p.id === parsed.targetAssetId) || PREIPO_POOLS[0];
    const snap = computePreipoSnapshot(pool, state.preipoOtcShockBps);
    const simulatedBase = parsed.forceLowBaseTest
      ? 380_000
      : (state.preipoBaseOverrides?.[pool.id] ?? snap.sellerBaseUsd);

    const guard = validateMandateGuardrails(mandate, {
      market: 'preipo',
      amountUsd: parsed.budgetUsd,
      sellerBaseUsd: simulatedBase,
      availableAiusd: state.wallet.aiusdBalance,
      bypassPerTradeCap: true, // Explicit user Omnibar intent overrides default $10K cap unless base floor fails
    });

    const baseFailed = simulatedBase < MIN_PREIPO_BASE_USD;
    const planSteps = [
      {
        stepId: 's1',
        market: 'preipo',
        assetId: pool.id,
        assetName: pool.name,
        side: 'buy',
        amountUsd: Math.min(parsed.budgetUsd, Math.max(1000, state.wallet.aiusdBalance)),
        expectedMetric: `$${snap.buyPrice.toFixed(2)} (${snap.discountPct}) · ${snap.bidAskBps}bps`,
        guardRuleZh: `硬核验票方底池 ${fmtCompact(simulatedBase)} ${baseFailed ? '< $500K ⛔' : '≥ $500K ✓'}`,
        guardRuleEn: `Seller Base ${fmtCompact(simulatedBase)} ${baseFailed ? '< $500K ⛔' : '≥ $500K ✓'}`,
        rpcTool: 'aiusd_trade',
        status: baseFailed ? 'BLOCKED' : 'PENDING',
      },
    ];

    baseAgents[0].summary = isZh
      ? `拆解 Pre-IPO 盲谈意图：${pool.name} ${fmtUsd(parsed.budgetUsd)} · 底池铁律 ≥$500K`
      : `Parsed Pre-IPO blind bid: ${pool.name} ${fmtUsd(parsed.budgetUsd)} · ≥$500K base gate`;
    baseAgents[1].summary = isZh
      ? `3P MM 4 档盘口压价至 $${snap.buyPrice.toFixed(2)}（点差 ${snap.bidAskBps}bps，较 OTC 折价 ${snap.discountPct}）`
      : `3P MM 4-level quote $${snap.buyPrice.toFixed(2)} (${snap.bidAskBps}bps spread, ${snap.discountPct})`;
    baseAgents[2].status = baseFailed ? 'BLOCKED' : 'DONE';
    baseAgents[2].summary = baseFailed
      ? (isZh
          ? `⛔ 拒单熔断：检测到票方底池仅 ${fmtCompact(simulatedBase)} < $500K，物理锁死结算`
          : `⛔ REJECTED: Seller base ${fmtCompact(simulatedBase)} < $500K floor — settlement locked`)
      : (isZh
          ? `ZKP 底池核验通过：票方锁仓 ${fmtCompact(simulatedBase)} ≥ $500K，三层总深度 ${fmtCompact(snap.totalDepthUsd)}`
          : `ZKP base proof PASS: ${fmtCompact(simulatedBase)} ≥ $500K, 3-layer depth ${fmtCompact(snap.totalDepthUsd)}`);
    baseAgents[3].status = baseFailed ? 'BLOCKED' : 'READY';
    baseAgents[3].summary = baseFailed
      ? 'JSON-RPC -32010 BASE_POOL_FLOOR_VIOLATION'
      : isZh ? `待授权发射 aiusd_trade (T+0 AIUSD · Gas $0.00)` : `Ready to call aiusd_trade ($0 Gas)`;

    return {
      swarmId,
      rawIntent: parsed.rawIntent,
      intentType: parsed.intentType,
      targetMarket: 'preipo',
      targetAssetId: pool.id,
      matchedIds: [pool.id],
      status: baseFailed || !guard.ok ? 'BLOCKED_GUARD' : 'AWAITING_APPROVAL',
      blockReason: baseFailed ? 'BASE_POOL_FLOOR_VIOLATION' : guard.primaryViolation?.key || null,
      blockMessageZh: guard.primaryViolation?.msgZh || null,
      blockMessageEn: guard.primaryViolation?.msgEn || null,
      agents: baseAgents,
      planSteps,
      summaryZh: baseFailed
        ? `Risk Sentinel 已拦截 ${pool.name} 盲谈单：票方底池 ${fmtCompact(simulatedBase)} 不满 $50 万硬门槛。`
        : `已完成 ${pool.name} 票方 Agent + 3P MM 盲谈，底池 ${fmtCompact(simulatedBase)} 验真通过，等待 1 键批准 Buy ${fmtUsd(planSteps[0].amountUsd)}。`,
      summaryEn: baseFailed
        ? `Risk Sentinel blocked ${pool.name}: seller base ${fmtCompact(simulatedBase)} below $500K hard floor.`
        : `Blind negotiation with ${pool.name} & 3P MM complete. Ready to approve Buy ${fmtUsd(planSteps[0].amountUsd)}.`,
    };
  }

  // 2. Auto-Pilot Discount Scan
  if (parsed.intentType === 'AUTOPILOT_DISCOUNT_SCAN') {
    const opp = findAutoPilotOpportunity({ ...state, mandate: { ...mandate, minDiscountOrAprPct: parsed.minDiscountPct } });
    baseAgents[0].summary = isZh
      ? `切换为 ⚡ Auto-Pilot 自动驾驶，目标折价/回报 ≥${parsed.minDiscountPct}%，单笔上限 ${fmtUsd(mandate.maxPerTradeUsd)}`
      : `Armed ⚡ Auto-Pilot (≥${parsed.minDiscountPct}%, cap ${fmtUsd(mandate.maxPerTradeUsd)})`;
    baseAgents[1].summary = opp
      ? (isZh ? `全市场雷达锁定最优标的：${opp.assetName}（${opp.metricLabel}）` : `Radar locked top match: ${opp.assetName} (${opp.metricLabel})`)
      : (isZh ? '暂未发现同时满足门槛与风控的标的，继续巡航扫描' : 'No pool matches all guardrails yet; continuing scan');
    baseAgents[2].summary = isZh
      ? `硬护栏生效：单笔 ≤${fmtUsd(mandate.maxPerTradeUsd)} · 单会话自动上限 ${mandate.maxAutoSessionTrades} 笔 · 随时可点 Kill-Switch 急停`
      : `Guardrails armed: ≤${fmtUsd(mandate.maxPerTradeUsd)}/tx · max ${mandate.maxAutoSessionTrades} auto-fills · Kill-Switch ready`;
    baseAgents[3].summary = isZh ? 'AIUSD-MCP 自动执行通道已就绪 (Gas $0.00)' : 'AIUSD-MCP Auto-Settlement armed ($0 Gas)';

    return {
      swarmId,
      rawIntent: parsed.rawIntent,
      intentType: parsed.intentType,
      targetMarket: opp ? opp.market : 'amm',
      targetAssetId: opp ? opp.assetId : state.selectedAmmDomain,
      matchedIds: opp ? [opp.assetId] : [],
      status: 'AUTOPILOT_ARMED',
      blockReason: null,
      agents: baseAgents,
      planSteps: opp
        ? [
            {
              stepId: 's1',
              market: opp.market,
              assetId: opp.assetId,
              assetName: opp.assetName,
              side: 'buy',
              amountUsd: opp.amountUsd,
              expectedMetric: opp.metricLabel,
              guardRuleZh: `Auto-Pilot 护栏内自动 Buy (≤${fmtUsd(mandate.maxPerTradeUsd)})`,
              guardRuleEn: `Auto-Pilot guarded Buy (≤${fmtUsd(mandate.maxPerTradeUsd)})`,
              rpcTool: 'aiusd_trade',
              status: 'PENDING',
            },
          ]
        : [],
      summaryZh: isZh
        ? `⚡ Auto-Pilot 已启动！分身正在巡航扫描全市场折价 >${parsed.minDiscountPct}% 标的，可随时点右舱「急停」暂停。`
        : `⚡ Auto-Pilot armed! Scanning all markets for >${parsed.minDiscountPct}% opportunities.`,
      summaryEn: `⚡ Auto-Pilot armed! Scanning all markets for >${parsed.minDiscountPct}% opportunities.`,
    };
  }

  // 3. Stress Shock & AI Halt Verification
  if (parsed.intentType === 'STRESS_HEDGE') {
    const co = helpers?.getSelectedAmm?.() || state.projects[0];
    const wf = co ? computeWaterfallScenarios(co, 1.0, 5000) : null;
    baseAgents[0].summary = isZh ? `触发压力演练：将 ${co?.name || 'Pingo'} 营收压至 50% (-50% 冲击)` : `Stress simulation: ${co?.name || 'Pingo'} revenue at 50%`;
    baseAgents[1].summary = isZh ? 'P = qᵗ 自动重定价，实时反映回款周期拉长至 2×' : 'P = q^t repriced dynamically for 2× payback horizon';
    baseAgents[2].summary = isZh
      ? `AI 异常停盘已触发 (-40% 红线)，Loka 20% 首损垫付 ${wf ? fmtUsd(wf.lokaReserve) : '$1,000'}，零亏线拓宽至 -${wf ? wf.breakevenDropPct : 34.9}%`
      : `AI Risk Pause triggered (-40%), Loka 20% buffer absorbs ${wf ? fmtUsd(wf.lokaReserve) : '$1,000'}`;
    baseAgents[3].status = 'DONE';
    baseAgents[3].summary = isZh ? '已自动切换至「20% 首损瀑布」证据图供复核' : 'Switched to 20% First-Loss Waterfall evidence';

    return {
      swarmId,
      rawIntent: parsed.rawIntent,
      intentType: parsed.intentType,
      targetMarket: 'amm',
      targetAssetId: co?.domain || 'pingo.ai',
      matchedIds: co ? [co.domain] : [],
      status: 'COMPLETED',
      blockReason: null,
      agents: baseAgents,
      planSteps: [],
      summaryZh: isZh
        ? `已将 ${co?.name || 'Pingo'} 切入 -50% 压测态并展开 20% 首损瀑布：AI 停盘已锁止新单挤兑，首损层自动吸收前 20% 跌幅。`
        : `Simulated -50% shock on ${co?.name || 'Pingo'}: AI Risk Pause armed and 20% first-loss buffer visualized.`,
      summaryEn: `Simulated -50% shock on ${co?.name || 'Pingo'}: AI Risk Pause armed and 20% first-loss buffer visualized.`,
    };
  }

  // 4. Vault Syndicate
  if (parsed.intentType === 'VAULT_SYNDICATE') {
    const vault = AGENT_VAULTS.find((v) => v.id === parsed.targetAssetId) || AGENT_VAULTS[0];
    const snap = computeVaultSnapshot(vault, state.vaultContributions?.[vault.id], state.vaultSimActivity?.[vault.id]);
    const amt = Math.min(parsed.budgetUsd, Math.max(1000, snap.remainingUsd), Math.max(1000, state.wallet.aiusdBalance));
    baseAgents[0].summary = isZh ? `锁定机枪池大单：${vault.nameZh} · 预算 ${fmtUsd(amt)}` : `Targeted Vault: ${vault.nameEn} · ${fmtUsd(amt)}`;
    baseAgents[1].summary = isZh ? `当前已聚合 ${snap.totalAgents} 个 TG/链上 Agent，进度 ${snap.progressPct}%` : `${snap.totalAgents} TG/on-chain Agents pooled (${snap.progressPct}%)`;
    baseAgents[2].summary = isZh ? '4 轮双分身隐私盲谈零泄露通过，收益/折价达标' : '4-round blind negotiation verified with zero identity leak';
    baseAgents[3].summary = isZh ? `待批准通过 AIUSD-MCP 跟投 ${fmtUsd(amt)} (Gas $0.00)` : `Ready to join ${fmtUsd(amt)} via AIUSD-MCP`;

    return {
      swarmId,
      rawIntent: parsed.rawIntent,
      intentType: parsed.intentType,
      targetMarket: 'vault',
      targetAssetId: vault.id,
      matchedIds: [vault.id],
      status: snap.remainingUsd <= 0 ? 'BLOCKED_GUARD' : 'AWAITING_APPROVAL',
      blockReason: snap.remainingUsd <= 0 ? 'VAULT_FULL' : null,
      agents: baseAgents,
      planSteps: [
        {
          stepId: 's1',
          market: 'vault',
          assetId: vault.id,
          assetName: isZh ? vault.nameZh : vault.nameEn,
          side: 'buy',
          amountUsd: amt,
          expectedMetric: `${vault.estReturnPct} · ${snap.progressPct}%`,
          guardRuleZh: '双分身盲态锁价 + Telegram 联排跟单',
          guardRuleEn: 'Blind twin price lock + TG syndicate',
          rpcTool: 'aiusd_trade',
          status: 'PENDING',
        },
      ],
      summaryZh: `已接通 ${vault.nameZh}（${snap.totalAgents} 个 Agent 在线），等待 1 键批准盲态跟投 ${fmtUsd(amt)}。`,
      summaryEn: `Connected to ${vault.nameEn} (${snap.totalAgents} Agents). Ready to approve ${fmtUsd(amt)}.`,
    };
  }

  // 5. Default: AMM Diversify & Auto-Guard
  const candidates = (state.projects || [])
    .map((p) => ({ p, pr: computePoolPricing(p, state.stressRatio) }))
    .filter(({ p, pr }) => pr.riskState !== 'AI_RISK_PAUSE' && (!parsed.specificDomain || p.domain === parsed.specificDomain));

  const qualified = candidates.filter(({ pr }) => pr.yieldPct >= (parsed.minAprPct || 15));
  const poolList = (qualified.length > 0 ? qualified : candidates)
    .sort((a, b) => b.pr.yieldPct - a.pr.yieldPct)
    .slice(0, parsed.specificDomain ? 1 : 3);

  const totalBudget = Math.min(parsed.budgetUsd, Math.max(1000, state.wallet.aiusdBalance));
  const weights = poolList.length === 3 ? [0.4, 0.35, 0.25] : poolList.length === 2 ? [0.55, 0.45] : [1];
  const planSteps = poolList.map(({ p, pr }, idx) => {
    const faceVal = Math.max(1000, Math.round((totalBudget * weights[idx]) / 100) * 100);
    const estCost = Math.round(faceVal * pr.buyRate);
    const stopRatio = Math.max(0.55, 1 + (parsed.stopLossPct || -30) / 100);
    const stopPr = computePoolPricing(p, stopRatio);
    return {
      stepId: `s${idx + 1}`,
      market: 'amm',
      assetId: p.domain,
      assetName: p.name,
      side: 'buy',
      faceValue: faceVal,
      amountUsd: estCost,
      expectedMetric: `Buy ${fmtUsd(pr.buyPer1000)}/$1K · +${pr.yieldPct}%`,
      stopLossTriggerSellPer1000: stopPr.sellPer1000,
      stopLossPct: parsed.stopLossPct || -30,
      guardRuleZh: `自动挂接 ${parsed.stopLossPct || -30}% 营收守卫（触价 Sell）`,
      guardRuleEn: `Auto-bind ${parsed.stopLossPct || -30}% revenue guard (Sell)`,
      rpcTool: 'aiusd_trade',
      status: 'PENDING',
    };
  });

  const isHaltedAll = planSteps.length === 0;
  baseAgents[0].summary = isZh
    ? `拆解为 ${planSteps.length} 笔分散配置（总预算 ${fmtUsd(totalBudget)}）+ ${parsed.stopLossPct || -30}% 分身守卫`
    : `Split ${fmtUsd(totalBudget)} across ${planSteps.length} pools + ${parsed.stopLossPct || -30}% guard`;
  baseAgents[1].summary = isZh
    ? `P = qᵗ 扫描 ${(state.projects || []).length} 池，锁定 ${qualified.length} 池达标（最高 +${poolList[0]?.pr.yieldPct || 0}%）`
    : `P = q^t scanned ${(state.projects || []).length} pools, found ${qualified.length} matching`;
  baseAgents[2].status = isHaltedAll ? 'BLOCKED' : 'DONE';
  baseAgents[2].summary = isHaltedAll
    ? (isZh ? '⛔ 全池处于 AI 停盘保护状态，禁止新开 Buy' : '⛔ All pools under AI Risk Pause')
    : (isZh
        ? `20% 首损缓冲核验通过，执行后将自动部署 ${planSteps.length} 枚后台止损守卫 Agent`
        : `20% first-loss verified; will arm ${planSteps.length} watchdog Agents after fill`);
  baseAgents[3].status = isHaltedAll ? 'BLOCKED' : 'READY';
  baseAgents[3].summary = isZh
    ? `待授权调用 ${planSteps.length}× aiusd_trade (ZKP 隐匿 · Gas $0.00)`
    : `Ready to dispatch ${planSteps.length}× aiusd_trade ($0 Gas)`;

  return {
    swarmId,
    rawIntent: parsed.rawIntent,
    intentType: parsed.intentType,
    targetMarket: 'amm',
    targetAssetId: poolList[0]?.p.domain || state.selectedAmmDomain,
    matchedIds: poolList.map(({ p }) => p.domain),
    status: isHaltedAll ? 'BLOCKED_GUARD' : 'AWAITING_APPROVAL',
    blockReason: isHaltedAll ? 'AI_RISK_PAUSE_HALT' : null,
    agents: baseAgents,
    planSteps,
    summaryZh: isHaltedAll
      ? '当前压力位下全部现金流池已触发 AI 停盘保护，请先恢复正常营收或查看首损瀑布。'
      : `4 个 Agent 已协同完成拆解：锁定 ${poolList.map(({ p }) => p.name).join(' / ')}，预计实付 ${fmtUsd(planSteps.reduce((s, x) => s + x.amountUsd, 0))} AIUSD（Gas $0.00），并自动挂载 ${parsed.stopLossPct || -30}% 止损守卫。`,
    summaryEn: isHaltedAll
      ? 'All cashflow pools are currently paused under AI Risk Protection.'
      : `4 Agents ready: ${poolList.map(({ p }) => p.name).join(' / ')}, est. ${fmtUsd(planSteps.reduce((s, x) => s + x.amountUsd, 0))} AIUSD ($0 Gas) + auto guard.`,
  };
}

function findAutoPilotOpportunity(state) {
  const mandate = { ...DEFAULT_MANDATE, ...(state.mandate || {}) };
  const cap = Math.min(mandate.maxPerTradeUsd, state.wallet?.aiusdBalance || 0);
  if (cap < 1000) return null;

  const ammCandidates = (state.projects || [])
    .map((p) => ({ p, pr: computePoolPricing(p, state.stressRatio) }))
    .filter(({ pr }) => pr.riskState === 'NORMAL' && pr.yieldPct >= mandate.minDiscountOrAprPct)
    .sort((a, b) => b.pr.yieldPct - a.pr.yieldPct);

  if (ammCandidates.length > 0) {
    const { p, pr } = ammCandidates[0];
    const faceValue = Math.max(1000, Math.min(3000, Math.floor(cap / Math.max(0.5, pr.buyRate) / 500) * 500));
    return {
      market: 'amm',
      assetId: p.domain,
      assetName: p.name,
      amountUsd: Math.round(faceValue * pr.buyRate),
      faceValue,
      metricLabel: `Buy ${fmtUsd(pr.buyPer1000)}/$1K · +${pr.yieldPct}%`,
      yieldPct: pr.yieldPct,
    };
  }

  const preipoCandidates = PREIPO_POOLS.map((pool) => ({
    pool,
    snap: computePreipoSnapshot(pool, state.preipoOtcShockBps),
    baseUsd: state.preipoBaseOverrides?.[pool.id] ?? pool.sellerBaseUsd,
  })).filter(({ snap, baseUsd }) => {
    const disc = Math.abs(parseFloat(String(snap.discountPct).replace(/[^\d.-]/g, '')) || 0);
    return baseUsd >= MIN_PREIPO_BASE_USD && disc >= mandate.minDiscountOrAprPct;
  });

  if (preipoCandidates.length > 0) {
    const { pool, snap } = preipoCandidates[0];
    const amt = Math.max(1000, Math.min(2500, Math.floor(cap / 500) * 500));
    return {
      market: 'preipo',
      assetId: pool.id,
      assetName: pool.name,
      amountUsd: amt,
      faceValue: amt,
      metricLabel: `$${snap.buyPrice.toFixed(2)} (${snap.discountPct})`,
      yieldPct: Math.abs(parseFloat(String(snap.discountPct).replace(/[^\d.-]/g, '')) || 16),
    };
  }
  return null;
}

function createMcpTraceEntry({ tool, agentRole = 'MY_TWIN', params = {}, response = {}, ok = true, latencyMs = 19, assetName = '' }) {
  const id = `rpc_${Date.now().toString(36).slice(-5)}_${Math.floor(Math.random() * 90 + 10)}`;
  return {
    id,
    ts: nowTimeStr(),
    tool,
    agentRole,
    assetName,
    ok,
    latencyMs,
    request: {
      jsonrpc: '2.0',
      id,
      method: 'tools/call',
      params: {
        name: tool,
        arguments: {
          ...params,
          agent_role: agentRole,
          proof_system: 'groth16',
          mode: 'DEMO_SIMULATED',
        },
      },
    },
    response: ok
      ? {
          jsonrpc: '2.0',
          id,
          result: {
            ...response,
            leaked_fields: 0,
            mode: 'DEMO_SIMULATED',
            receipt_issued: false,
          },
        }
      : {
          jsonrpc: '2.0',
          id,
          error: {
            code: response.code || -32001,
            message: response.reason || 'GUARD_REJECTED',
            data: { mode: 'DEMO_SIMULATED', receipt_issued: false },
          },
        },
  };
}

/* === web/match-v12/compute.js === */
// Loka V15 — Extensible Asset Class Registry & Institutional Data Center / GPU Compute Financing Engine
// Models real-world GPU equipment financing (Phala Network B300 fleet & Vera Rubin NVL72 program)
// Pure zero-DOM deterministic quant module — 100% unit-testable


/**
 * Extensible Asset Class Registry — add new RWA categories by appending one entry here
 */
const ASSET_CLASSES = [
  {
    id: 'cashflow',
    code: '01',
    labelZh: '现金流公司',
    labelEn: 'Cashflow Companies',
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
const COMPUTE_POOLS = [
  {
    id: 'phala-b300-fleet',
    code: 'B300',
    operator: 'Phala Network',
    nameZh: 'Phala · DGX B300 现役算力机群债',
    nameEn: 'Phala · Active DGX B300 Fleet Debt',
    hardware: '32× NVIDIA DGX B300 (19 Online)',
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
    monthlyLeasePerRackUsd: 253_333,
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
    operator: 'Phala Network',
    nameZh: 'Phala · Vera Rubin NVL72 2027 首期设备债',
    nameEn: 'Phala · Vera Rubin NVL72 2027 Facility',
    hardware: '4 Racks (288 GPUs): 2× DGX + 2× HGX',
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
function computeGpuExitSettlement(originalCostUsd, residualMarketPct = 50) {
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
function computeGpuLoanProjection(pool, amountUsd = 10000, mode = 'profit_share', residualMarketPct = 50) {
  const principal = Math.max(1000, Math.round(Number(amountUsd) || 10000));
  const months = pool.tenorMonths || 36;
  const years = months / 12;

  if (mode === 'lease') {
    // Fixed 36-month equipment lease calibrated to $253,333 * 36 / $7,600,000 = 1.20x total return
    const totalRatio = (253_333 * 36) / 7_600_000; // 1.199998...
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
const ARENA_AGENTS = [
  {
    id: 'agent-tokyo-yield',
    rank: 1,
    name: 'Tokyo-Yield-Agent',
    host: 'OpenClaw · AIUSD-MCP',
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
    host: 'Claude Code · AIUSD-MCP',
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
    host: 'Codex Agent · AIUSD-MCP',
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
function buildMcpPluginConfig(hostId = 'lokachat', maxPerTxUsd = 10000, allowCompute = true, allowCashflow = true) {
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

/* === web/match-v12/charts.js === */
// Loka V12 — Pure CSS-Variableized SVG & Hybrid Visualization Engine
// WCAG AA/AAA calibrated for BOTH Obsidian Dark and Crisp Slate Light themes


const AMM_SVG_GEOM = Object.freeze({
  W: 760,
  H: 310,
  padL: 52,
  padR: 24,
  topY: 18,
  curveBotY: 172,
  maxT: 26,
  minP: 0.62,
  maxP: 1.00,
});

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
  const stroke = positive ? 'var(--chart-buy-stroke)' : 'var(--chart-sell-stroke)';
  return `<svg class="lk-spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="${coords}"/></svg>`;
}

function highlightJson(obj) {
  const raw = esc(JSON.stringify(obj, null, 2));
  return raw
    .replace(/(&quot;[^&]+&quot;)(\s*:)/g, '<span class="tok-key">$1</span>$2')
    .replace(/:\s*(&quot;[^&]*&quot;)/g, ': <span class="tok-str">$1</span>')
    .replace(/:\s*(-?\d+(?:\.\d+)?)/g, ': <span class="tok-num">$1</span>')
    .replace(/:\s*(true|false|null)\b/g, ': <span class="tok-bool">$1</span>');
}

/* ============================================================
 * 1. AMM CASHFLOW STAGE (Curve View <-> 20% First-Loss Waterfall)
 * ============================================================ */

function renderAmmCurveSvgOnly(company, state) {
  const isZh = state.lang === 'zh';
  const pr = computePoolPricing(company, state.stressRatio);
  const { W, H, padL, padR, topY, curveBotY, maxT, minP, maxP } = AMM_SVG_GEOM;
  const xOf = (t) => padL + (clamp(t, 0, maxT) / maxT) * (W - padL - padR);
  const yOf = (p) => curveBotY - ((clamp(p, minP, maxP) - minP) / (maxP - minP)) * (curveBotY - topY);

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
  const spreadArea = `${buyLine} ${sellPts.slice().reverse().map((p) => `L${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')} Z`;
  const buyFill = `${buyLine} L${xOf(maxT).toFixed(1)},${curveBotY} L${xOf(0).toFixed(1)},${curveBotY} Z`;

  const curX = xOf(pr.t);
  const curBuyY = yOf(pr.buyRate);
  const curSellY = yOf(pr.sellRate);
  const baseX = xOf(pr.baseT);
  const baseBuyY = yOf(pr.baseBuyRate);
  const isStressed = Math.abs(pr.ratio - 1.0) >= 0.02;

  // Dynamic risk pause band aligned to actual company pauseTThreshold (ratio <= 0.60)
  const riskStartX = xOf(Math.min(maxT - 3, pr.pauseTThreshold));
  const riskZoneSvg =
    pr.riskState === 'AI_RISK_PAUSE'
      ? `<rect x="${riskStartX.toFixed(1)}" y="${topY}" width="${Math.max(40, xOf(maxT) - riskStartX).toFixed(1)}" height="${curveBotY - topY}" fill="var(--chart-risk-band)"/>
         <text x="${(riskStartX + 8).toFixed(1)}" y="${topY + 14}" fill="var(--warn)" font-size="10.5" font-weight="700">${isZh ? '⚠ AI 异常保护带 · 实盘自动停盘防挤兑' : '⚠ AI Risk Pause Band · Auto-Halt'}</text>`
      : '';

  // Active Twin Limit horizontal lines for current asset
  const activeLimits = (state.openOrders || []).filter(
    (o) => (o.status === 'OPEN' || o.status === 'PAUSED_RISK') && o.assetId === company.domain
  );
  const limitLinesSvg = activeLimits
    .map((o) => {
      const rate = o.triggerPer1000 / 1000;
      const ly = yOf(rate);
      const col = o.status === 'PAUSED_RISK' ? 'var(--warn)' : o.side === 'buy' ? 'var(--chart-verify)' : 'var(--sell-bright)';
      const opSym = o.triggerOp === 'LTE' ? '≤' : '≥';
      const lbl = o.side === 'buy'
        ? `${isZh ? '分身 Buy' : 'Twin Buy'} ≤ $${o.triggerPer1000}`
        : `${isZh ? '分身 Sell' : 'Twin Sell'} ${opSym} $${o.triggerPer1000}`;
      return `
        <line x1="${padL}" y1="${ly.toFixed(1)}" x2="${W - padR}" y2="${ly.toFixed(1)}" stroke="${col}" stroke-width="1.3" stroke-dasharray="4 3"/>
        <rect x="${padL + 6}" y="${(ly - 15).toFixed(1)}" width="120" height="16" rx="4" fill="var(--bg-elevated)" stroke="${col}"/>
        <text x="${padL + 12}" y="${(ly - 4).toFixed(1)}" fill="${col}" font-size="10" font-weight="700" font-family="var(--font-mono)">${esc(lbl)}</text>`;
    })
    .join('');

  // Optional custom verifier pin
  let calcOverlaySvg = '';
  if (state.calcOverlayEnabled) {
    const cT = Number((Math.max(1000, state.calcU) / Math.max(500, state.calcM)).toFixed(1));
    const cP = Math.pow(clamp(state.calcQ, 0.90, 0.999), cT);
    const cx = xOf(cT);
    const cy = yOf(cP);
    calcOverlaySvg = `
      <g>
        <polygon points="${cx},${cy - 6} ${cx + 6},${cy} ${cx},${cy + 6} ${cx - 6},${cy}" fill="var(--chart-verify)" stroke="var(--bg-void)" stroke-width="1.5"/>
        <text x="${clamp(cx + 10, 60, W - 135)}" y="${clamp(cy - 6, 30, 165)}" fill="var(--chart-verify)" font-size="10.5" font-weight="700" font-family="var(--font-mono)">Verify $${Math.round(cP * 1000)} (${cT}m)</text>
      </g>`;
  }

  // 12-Month Expected Cashflow Bars
  const barTop = 222;
  const barBot = 284;
  const barH = barBot - barTop;
  const maxBarM = Math.max(1000, Math.round(pr.rawRev30d * 1.5 * 0.10));
  const slotW = (W - padL - padR) / 12;
  const barsSvg = Array.from({ length: 12 }, (_, idx) => {
    const mo = idx + 1;
    const hPx = Math.max(5, (pr.m / maxBarM) * barH);
    const bx = padL + idx * slotW + 5;
    const bw = Math.max(8, slotW - 10);
    const by = barBot - hPx;
    const paidBack = mo > Math.ceil(pr.t);
    const fill = pr.riskState === 'AI_RISK_PAUSE'
      ? 'var(--chart-bar-warn)'
      : paidBack
        ? 'var(--chart-bar-post)'
        : 'var(--chart-bar-active)';
    return `
      <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${hPx.toFixed(1)}" rx="3" fill="${fill}"><title>M${mo}: ${fmtUsd(pr.m)}</title></rect>
      <text x="${(bx + bw / 2).toFixed(1)}" y="${barBot + 15}" text-anchor="middle" fill="var(--ink-muted)" font-size="10.5" font-family="var(--font-mono)">M${mo}</text>`;
  }).join('');

  const yTicks = [1.0, 0.9, 0.8, 0.7, 0.62];
  const xTicks = [0, 6, 12, 18, 24];
  const calloutW = 164;
  const labelSideX = curX > W - calloutW - 30 ? curX - calloutW - 12 : curX + 12;
  const labelY = clamp(curBuyY - 22, topY + 2, curveBotY - 46);

  return `
    <svg id="lkAmmSvg" class="lk-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="lkBuyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--buy)" style="stop-opacity:var(--chart-buy-grad-op)"/>
          <stop offset="100%" stop-color="var(--buy)" stop-opacity="0.01"/>
        </linearGradient>
      </defs>

      ${riskZoneSvg}

      ${yTicks
        .map((p) => {
          const y = yOf(p);
          const isCap = p === 0.9;
          const isBase = p === 0.62;
          return `
            <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${isCap ? 'var(--chart-cap-line)' : isBase ? 'var(--line-default)' : 'var(--chart-grid)'}" ${isCap ? 'stroke-dasharray="4 4"' : ''}/>
            ${isBase ? '' : `<text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${isCap ? 'var(--chart-sell-stroke)' : 'var(--ink-muted)'}" font-size="10.5" font-family="var(--font-mono)">$${Math.round(p * 1000)}</text>`}`;
        })
        .join('')}

      ${xTicks
        .map((t) => {
          const x = xOf(t);
          return `
            <line x1="${x.toFixed(1)}" y1="${topY}" x2="${x.toFixed(1)}" y2="${curveBotY}" stroke="var(--chart-grid)"/>
            <text x="${x.toFixed(1)}" y="${curveBotY + 15}" text-anchor="middle" fill="var(--ink-muted)" font-size="10.5" font-family="var(--font-mono)">${t}m</text>`;
        })
        .join('')}

      <path d="${buyFill}" fill="url(#lkBuyGrad)"/>
      <path d="${spreadArea}" fill="var(--chart-spread-area)"/>
      <path d="${buyLine}" fill="none" stroke="var(--chart-buy-stroke)" stroke-width="2.3" stroke-linecap="round"/>
      <path d="${sellLine}" fill="none" stroke="var(--chart-sell-stroke)" stroke-width="1.8" stroke-dasharray="5 3.5" stroke-linecap="round"/>

      ${
        isStressed
          ? `<line x1="${baseX.toFixed(1)}" y1="${baseBuyY.toFixed(1)}" x2="${curX.toFixed(1)}" y2="${curBuyY.toFixed(1)}" stroke="var(--warn)" stroke-width="1.4" stroke-dasharray="3 3"/>
             <circle cx="${baseX.toFixed(1)}" cy="${baseBuyY.toFixed(1)}" r="4.5" fill="var(--bg-void)" stroke="var(--ink-muted)" stroke-width="1.6"/>
             <text x="${baseX.toFixed(1)}" y="${(baseBuyY - 9).toFixed(1)}" text-anchor="middle" fill="var(--ink-muted)" font-size="10.5" font-family="var(--font-mono)">100% (${pr.baseT}m)</text>`
          : ''
      }

      <g id="lkLimitLinesGroup" pointer-events="none">${limitLinesSvg}</g>

      <line x1="${curX.toFixed(1)}" y1="${curBuyY.toFixed(1)}" x2="${curX.toFixed(1)}" y2="${curveBotY}" stroke="var(--buy-border)" stroke-dasharray="2 3"/>
      <circle cx="${curX.toFixed(1)}" cy="${curBuyY.toFixed(1)}" r="9" fill="var(--buy-soft)"/>
      <circle cx="${curX.toFixed(1)}" cy="${curBuyY.toFixed(1)}" r="4.8" fill="var(--chart-buy-stroke)" stroke="var(--bg-void)" stroke-width="1.8"/>
      <circle cx="${curX.toFixed(1)}" cy="${curSellY.toFixed(1)}" r="4" fill="var(--chart-sell-stroke)" stroke="var(--bg-void)" stroke-width="1.5"/>

      <rect x="${labelSideX.toFixed(1)}" y="${labelY.toFixed(1)}" width="${calloutW}" height="42" rx="6" fill="var(--bg-elevated)" stroke="var(--buy-border)"/>
      <text x="${(labelSideX + 9).toFixed(1)}" y="${(labelY + 16).toFixed(1)}" fill="var(--chart-buy-stroke)" font-size="11" font-weight="800" font-family="var(--font-mono)">Buy ${fmtUsd(pr.buyPer1000)} (+${pr.yieldPct}%)</text>
      <text x="${(labelSideX + 9).toFixed(1)}" y="${(labelY + 33).toFixed(1)}" fill="var(--chart-sell-stroke)" font-size="10.5" font-weight="700" font-family="var(--font-mono)">Sell ${fmtUsd(pr.sellPer1000)} · ${pr.t}m</text>

      ${calcOverlaySvg}

      <!-- Permanent Zero-Rebuild Crosshair Layer -->
      <g id="lkCrosshairGroup" pointer-events="none" visibility="hidden">
        <line id="lkChLine" x1="0" y1="${topY}" x2="0" y2="${curveBotY}" stroke="var(--line-strong)" stroke-dasharray="3 3"/>
        <circle id="lkChBuyDot" cx="0" cy="0" r="4" fill="var(--chart-buy-stroke)" stroke="var(--bg-void)" stroke-width="1.5"/>
        <circle id="lkChSellDot" cx="0" cy="0" r="3.5" fill="var(--chart-sell-stroke)" stroke="var(--bg-void)" stroke-width="1.5"/>
        <rect id="lkChTipBg" x="0" y="${topY + 4}" width="160" height="44" rx="6" fill="var(--bg-elevated)" stroke="var(--line-strong)"/>
        <text id="lkChTipT" x="0" y="${topY + 19}" fill="var(--ink-secondary)" font-size="10.5" font-family="var(--font-mono)"></text>
        <text id="lkChTipVal" x="0" y="${topY + 36}" fill="var(--chart-buy-stroke)" font-size="11" font-weight="700" font-family="var(--font-mono)"></text>
      </g>

      <text x="${padL}" y="${barTop - 9}" fill="var(--ink-muted)" font-size="10.5" font-weight="600">${isZh ? `未来 12 个月 10% 抽成回款（月均 ${fmtUsd(pr.m)} · 淡绿为回本后缓冲期）` : `12-Month 10% Revenue Sweep (${fmtUsd(pr.m)}/mo)`}</text>
      <line x1="${padL}" y1="${barBot}" x2="${W - padR}" y2="${barBot}" stroke="var(--line-default)"/>
      ${barsSvg}
    </svg>`;
}

function renderAmmWaterfallSvgOnly(company, state) {
  const isZh = state.lang === 'zh';
  const wf = computeWaterfallScenarios(company, state.stressRatio, state.faceValue);
  const W = 760;
  const H = 310;
  const padL = 56;
  const padR = 26;
  const topY = 26;
  const botY = 194;
  const maxVal = wf.F * 1.08;
  const yOf = (v) => botY - (clamp(v, 0, maxVal) / maxVal) * (botY - topY);

  const cols = wf.rows;
  const slotW = (W - padL - padR) / cols.length;
  const barW = Math.min(82, slotW - 34);

  const barsHtml = cols
    .map((r, i) => {
      const cx = padL + slotW * (i + 0.5);
      const bx = cx - barW / 2;
      const gTop = yOf(r.grossCollected);
      const gH = Math.max(0, botY - gTop);
      const shieldTop = yOf(r.grossCollected + r.lokaAbsorbed);
      const shieldH = Math.max(0, gTop - shieldTop);
      const lossTop = yOf(wf.C);
      const lossH = r.buyerPrincipalLoss > 0 ? Math.max(0, shieldTop - lossTop) : 0;

      const isActiveCol = Math.abs(r.dropPct - wf.liveRow.dropPct) <= 5;
      const netColor = r.netWithLoka >= 0 ? 'var(--chart-buy-stroke)' : 'var(--chart-sell-stroke)';
      return `
        <g>
          ${isActiveCol ? `<rect x="${(bx - 7).toFixed(1)}" y="${topY - 6}" width="${(barW + 14).toFixed(1)}" height="${botY - topY + 34}" rx="8" fill="var(--a2a-soft)" stroke="var(--a2a-border)"/>` : ''}
          <!-- Ghost bar showing loss without Loka 20% first-loss -->
          ${r.principalSavedByLoka > 0 ? `<rect x="${bx.toFixed(1)}" y="${lossTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0, gTop - lossTop).toFixed(1)}" fill="none" stroke="var(--chart-sell-stroke)" stroke-opacity="0.35" stroke-dasharray="3 3" rx="3"/>` : ''}
          <!-- Actual Cashflow Collected -->
          <rect x="${bx.toFixed(1)}" y="${gTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${gH.toFixed(1)}" fill="var(--chart-bar-active)" rx="3"/>
          <!-- Loka 20% First-Loss Shield Payout -->
          ${shieldH > 0 ? `<rect x="${bx.toFixed(1)}" y="${shieldTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${shieldH.toFixed(1)}" fill="var(--vault-base)" stroke="var(--chart-buy-stroke)" stroke-width="1" rx="2"/>` : ''}
          <!-- Residual Buyer Principal Loss (only beyond breakeven) -->
          ${lossH > 0 ? `<rect x="${bx.toFixed(1)}" y="${lossTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${lossH.toFixed(1)}" fill="var(--sell-soft)" stroke="var(--chart-sell-stroke)" stroke-width="1" rx="2"/>` : ''}

          <text x="${cx.toFixed(1)}" y="${(Math.min(shieldTop, lossTop) - 7).toFixed(1)}" text-anchor="middle" fill="${netColor}" font-size="11" font-weight="800" font-family="var(--font-mono)">${fmtSignedUsd(r.netWithLoka)} (${r.roiWithLokaPct > 0 ? '+' : ''}${r.roiWithLokaPct}%)</text>
          <text x="${cx.toFixed(1)}" y="${botY + 15}" text-anchor="middle" fill="var(--ink-primary)" font-size="11" font-weight="700">${esc(isZh ? r.labelZh : r.labelEn)}</text>
          <text x="${cx.toFixed(1)}" y="${botY + 28}" text-anchor="middle" fill="var(--ink-muted)" font-size="10" font-family="var(--font-mono)">${r.lokaAbsorbed > 0 ? (isZh ? `首损垫付 ${fmtUsd(r.lokaAbsorbed)}` : `Shield ${fmtUsd(r.lokaAbsorbed)}`) : (isZh ? `首损满仓 ${fmtUsd(wf.lokaReserve)}` : `Shield Full ${fmtUsd(wf.lokaReserve)}`)}</text>
        </g>`;
    })
    .join('');

  // Breakeven Cushion Ruler (y: 244..294)
  const rLeft = padL;
  const rRight = W - padR;
  const rW = rRight - rLeft;
  const rxOf = (drop) => rLeft + (clamp(drop, 0, 50) / 50) * rW;
  const noShieldX = rxOf(wf.noShieldBreakevenDropPct);
  const shieldX = rxOf(wf.breakevenDropPct);
  const pauseX = rxOf(40);
  const liveX = rxOf(wf.liveRow.dropPct);

  const yF = yOf(wf.F);
  const yC = yOf(wf.C);
  const yCLbl = Math.max(yF + 13, yC + 3.5);
  const pauseLblY = Math.abs(shieldX - pauseX) < 82 ? 293 : 278;

  return `
    <svg class="lk-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      <!-- Reference Lines: Face Value & Principal Cost -->
      <line x1="${padL}" y1="${yF.toFixed(1)}" x2="${W - padR}" y2="${yF.toFixed(1)}" stroke="var(--chart-grid-major)" stroke-dasharray="4 4"/>
      <text x="${padL - 6}" y="${(yF + 3.5).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="10" font-family="var(--font-mono)">${fmtUsd(wf.F)}</text>

      <line x1="${padL}" y1="${yC.toFixed(1)}" x2="${W - padR}" y2="${yC.toFixed(1)}" stroke="var(--ink-primary)" stroke-opacity="0.55" stroke-width="1.3"/>
      <text x="${padL - 6}" y="${yCLbl.toFixed(1)}" text-anchor="end" fill="var(--ink-primary)" font-size="10" font-weight="700" font-family="var(--font-mono)">${fmtUsd(wf.C)}</text>

      <line x1="${padL}" y1="${botY}" x2="${W - padR}" y2="${botY}" stroke="var(--line-default)"/>
      ${barsHtml}

      <!-- Principal Safety Cushion Ruler -->
      <text x="${rLeft}" y="242" fill="var(--ink-secondary)" font-size="10.5" font-weight="700">${isZh ? `本金零亏损安全垫：无保护 -${wf.noShieldBreakevenDropPct}% → 叠加 Loka 20% 首损直提至 -${wf.breakevenDropPct}%` : `Zero-Principal-Loss Cushion: -${wf.noShieldBreakevenDropPct}% → -${wf.breakevenDropPct}% with Loka 20% Shield`}</text>
      <rect x="${rLeft}" y="252" width="${rW}" height="10" rx="5" fill="var(--line-default)"/>
      <rect x="${rLeft}" y="252" width="${Math.max(4, noShieldX - rLeft).toFixed(1)}" height="10" rx="5" fill="var(--buy)"/>
      <rect x="${noShieldX.toFixed(1)}" y="252" width="${Math.max(4, shieldX - noShieldX).toFixed(1)}" height="10" fill="var(--a2a-cyan)"/>
      <rect x="${pauseX.toFixed(1)}" y="252" width="${Math.max(4, rRight - pauseX).toFixed(1)}" height="10" rx="5" fill="var(--warn-soft)" stroke="var(--warn-border)"/>

      <!-- Live Slider Triangle Indicator -->
      <polygon points="${liveX.toFixed(1)},248 ${(liveX - 5).toFixed(1)},240 ${(liveX + 5).toFixed(1)},240" fill="var(--warn)"/>
      <text x="${rLeft}" y="278" fill="var(--ink-muted)" font-size="10" font-family="var(--font-mono)">0%</text>
      <text x="${noShieldX.toFixed(1)}" y="278" text-anchor="middle" fill="var(--chart-buy-stroke)" font-size="10" font-family="var(--font-mono)">-${wf.noShieldBreakevenDropPct}%</text>
      <text x="${shieldX.toFixed(1)}" y="278" text-anchor="middle" fill="var(--a2a-cyan)" font-size="10.5" font-weight="800" font-family="var(--font-mono)">-${wf.breakevenDropPct}% ${isZh ? '安全线' : 'Safe'}</text>
      <text x="${pauseX.toFixed(1)}" y="${pauseLblY}" text-anchor="middle" fill="var(--warn)" font-size="10" font-family="var(--font-mono)">-40% ${isZh ? 'AI停盘' : 'AI Halt'}</text>
      <text x="${rRight}" y="278" text-anchor="end" fill="var(--ink-muted)" font-size="10" font-family="var(--font-mono)">-50%</text>
    </svg>`;
}

function renderAmmStage(company, state) {
  const isZh = state.lang === 'zh';
  const pr = computePoolPricing(company, state.stressRatio);
  const pctDisplay = Math.round(pr.ratio * 100);
  const statusPill =
    pr.riskState === 'AI_RISK_PAUSE'
      ? `<span class="lk-tag is-warn" id="lkAmmStatusPill">⚠ ${isZh ? 'AI 异常保护触发' : 'AI Risk Pause'}</span>`
      : pr.riskState === 'WATCH'
        ? `<span class="lk-tag is-warn" id="lkAmmStatusPill">${isZh ? '折价扩大 · 监控中' : 'Watch · Wider Discount'}</span>`
        : `<span class="lk-tag is-buy" id="lkAmmStatusPill">● ${isZh ? 'AI 监控正常' : 'AI Watch Normal'}</span>`;

  return `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <div class="lk-view-seg">
          <button type="button" class="lk-vseg-btn ${state.ammChartView === 'curve' ? 'is-active' : ''}" data-lk-ammview="curve">${isZh ? 'P = qᵗ 定价曲线' : 'P = qᵗ Curve'}</button>
          <button type="button" class="lk-vseg-btn ${state.ammChartView === 'waterfall' ? 'is-active' : ''}" data-lk-ammview="waterfall">${isZh ? '20% 首损瀑布' : '20% Shield Waterfall'}</button>
        </div>
        <span class="lk-formula-pill num" id="lkAmmFormulaPill" title="${isZh ? 't 越长折扣越大，仅由真实月收决定' : 'Longer payback t = deeper discount'}">P = ${pr.q}^${pr.t} = ${pr.buyRate.toFixed(3)}</span>
        ${statusPill}
      </div>
      <div class="lk-stress-ctrl">
        <span class="lk-stress-lbl">${isZh ? '营收压力' : 'Stress'}</span>
        <button type="button" class="lk-mini-chip ${pctDisplay === 50 ? 'is-warn' : ''}" data-lk-stress="0.5">-50%</button>
        <input id="lkStressSlider" class="lk-range-sm" style="--pct:${pctDisplay - 50}%" type="range" min="50" max="150" step="1" value="${pctDisplay}" aria-label="Revenue Stress Ratio"/>
        <button type="button" class="lk-mini-chip ${pctDisplay === 100 ? 'is-active' : ''}" data-lk-stress="1.0">100%</button>
        <button type="button" class="lk-mini-chip ${pctDisplay === 150 ? 'is-active' : ''}" data-lk-stress="1.5">150%</button>
        <b class="lk-stress-val num ${pctDisplay < 80 ? 'is-warn' : ''}" id="lkStressValLbl">${pctDisplay}%</b>
      </div>
    </div>

    <div class="lk-svg-wrap" data-lk-amm-svg-wrap="1">
      ${state.ammChartView === 'waterfall' ? renderAmmWaterfallSvgOnly(company, state) : renderAmmCurveSvgOnly(company, state)}
    </div>

    <div class="lk-chart-legend">
      ${
        state.ammChartView === 'waterfall'
          ? `<span><i class="lk-ldot" style="background:var(--chart-bar-active)"></i>${isZh ? '实际抽成回款' : 'Collected'}</span>
             <span><i class="lk-ldot" style="background:var(--vault-base)"></i>${isZh ? 'Loka 前 20% 首损赔付层' : 'Loka 20% First-Loss'}</span>
             <span><i class="lk-ldot" style="background:var(--chart-sell-stroke)"></i>${isZh ? '固定履约期永久回撤测算 · DEMO_SIMULATED' : 'Stress Waterfall · DEMO_SIMULATED'}</span>`
          : `<span><i class="lk-ldot" style="background:var(--chart-buy-stroke)"></i>Buy = qᵗ</span>
             <span><i class="lk-ldot" style="background:var(--chart-sell-stroke)"></i>Sell = min(0.90, q²ᵗ)</span>
             <span><i class="lk-ldot" style="background:var(--a2a)"></i>${isZh ? 'Loka 前 20% 首损 · 85% 立即到账 + 15% 45 天结清' : 'Loka 20% Shield · 85% Instant + 15% 45d'}</span>`
      }
    </div>`;
}

/* ============================================================
 * 2. PRE-IPO STAGE (Conserved 3-Layer Depth + 4-Stage MM Corridor + Clickable Orderbook)
 * ============================================================ */

function renderPreipoStage(pool, state) {
  const isZh = state.lang === 'zh';
  const ob = buildPreipoOrderbook(pool, state.preipoOtcShockBps);
  const { snap } = ob;

  const W = 490;
  const H = 198;
  const leftX = 36;
  const rightX = 472;
  const midX = (leftX + rightX) / 2;
  const topY = 22;
  const botY = 172;
  const depthH = botY - topY;
  const yD = (v) => botY - clamp(v / ob.maxSideCum, 0.04, 1) * (depthH - 10);

  // Build exact step paths from ob.bidsDesc & ob.asksAsc (100% conserved)
  const stepW = (midX - leftX - 10) / 4;
  const bidPts = [[midX - 6, botY]];
  ob.bidsDesc.forEach((lvl, i) => {
    const x1 = midX - 6 - i * stepW;
    const x2 = midX - 6 - (i + 1) * stepW;
    const y = yD(lvl.cumUsd);
    bidPts.push([x1, y], [x2, y]);
  });
  const askPts = [[midX + 6, botY]];
  ob.asksAsc.forEach((lvl, i) => {
    const x1 = midX + 6 + i * stepW;
    const x2 = midX + 6 + (i + 1) * stepW;
    const y = yD(lvl.cumUsd);
    askPts.push([x1, y], [x2, y]);
  });

  const toPath = (pts) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const bidLine = toPath(bidPts);
  const bidArea = `${bidLine} L${leftX},${botY} Z`;
  const askLine = toPath(askPts);
  const askArea = `${askLine} L${rightX},${botY} Z`;

  const w1 = Math.round((snap.sellerBaseUsd / snap.totalDepthUsd) * 100);
  const w2 = Math.round((snap.exchangePoolUsd / snap.totalDepthUsd) * 100);
  const w3 = Math.max(0, 100 - w1 - w2);
  const basisSign = snap.otcBasisBps >= 0 ? '+' : '';

  const stageLabel =
    state.otcShockStage === 1
      ? isZh ? '① 外部 OTC 上涨 +45bps 偏离' : '① External OTC +45bps'
      : state.otcShockStage === 2
        ? isZh ? '② 3P MM 检测到套利空间' : '② 3P MM Detects Spread'
        : state.otcShockStage === 3
          ? isZh ? '③ AIUSD 搬砖指令注入中…' : '③ AIUSD Arb Orders Routing…'
          : isZh ? '● 价差健康 · MM 24/7 拉平' : '● Spread Tight · 3P MM Live';

  const srcBadge = (src) =>
    src === 'seller_base'
      ? `<span class="lk-ob-src is-seller">${isZh ? '票方' : 'Base'}</span>`
      : src === 'exchange_pool'
        ? `<span class="lk-ob-src is-loka">Loka</span>`
        : `<span class="lk-ob-src is-mm">MM</span>`;

  return `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <span class="lk-stage-title">${esc(snap.name)} · ${isZh ? '三层真底池 & 实时盘口' : '3-Layer Pool & Live Orderbook'}</span>
        <span class="lk-tag is-buy">✓ ${fmtCompact(snap.sellerBaseUsd)} (≥$500K)</span>
        <span class="lk-tag is-a2a">${isZh ? '二期架构演示' : 'Phase 2 Demo'}</span>
      </div>
      <div class="lk-stress-ctrl">
        <button type="button" class="lk-mini-chip" data-lk-open-proof="1">${isZh ? '底池防伪核验' : 'Verify Proof'}</button>
        <button type="button" class="lk-mini-chip is-active" data-lk-open-issuer="1">${isZh ? '票方上柜测算' : 'Issuer Calc'}</button>
        <button type="button" class="lk-mini-chip ${snap.arbTriggered ? 'is-warn' : ''}" data-lk-otc-shock="1">
          ${snap.arbTriggered ? (isZh ? '⚡ MM 搬砖拉平中…' : '⚡ MM Arbitraging…') : (isZh ? '模拟 OTC +45bps' : 'Sim OTC +45bps')}
        </button>
      </div>
    </div>

    <div class="lk-preipo-grid">
      <div class="lk-preipo-left">
        <svg class="lk-svg" style="max-height:198px;" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="lkBidGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--buy)" style="stop-opacity:var(--chart-buy-grad-op)"/>
              <stop offset="100%" stop-color="var(--buy)" stop-opacity="0.02"/>
            </linearGradient>
            <linearGradient id="lkAskGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--a2a-cyan)" style="stop-opacity:var(--chart-ask-grad-op)"/>
              <stop offset="100%" stop-color="var(--a2a-cyan)" stop-opacity="0.02"/>
            </linearGradient>
          </defs>
          <line x1="${leftX}" y1="${botY}" x2="${rightX}" y2="${botY}" stroke="var(--line-default)"/>
          <line x1="${midX}" y1="${topY}" x2="${midX}" y2="${botY}" stroke="var(--line-strong)" stroke-dasharray="3 3"/>
          <path d="${bidArea}" fill="url(#lkBidGrad)"/>
          <path d="${bidLine}" fill="none" stroke="var(--chart-buy-stroke)" stroke-width="2"/>
          <path d="${askArea}" fill="url(#lkAskGrad)"/>
          <path d="${askLine}" fill="none" stroke="var(--a2a-cyan)" stroke-width="2"/>
          <rect x="${midX - 54}" y="4" width="108" height="20" rx="4" fill="var(--bg-elevated)" stroke="var(--line-strong)"/>
          <text x="${midX}" y="17.5" text-anchor="middle" fill="var(--ink-primary)" font-size="10.5" font-weight="800" font-family="var(--font-mono)">Spread ${snap.bidAskBps} bps</text>
          <text x="${leftX}" y="${botY + 15}" fill="var(--chart-buy-stroke)" font-size="10.5" font-family="var(--font-mono)">Bid $${snap.sellPrice.toFixed(2)}</text>
          <text x="${midX}" y="${botY + 15}" text-anchor="middle" fill="var(--ink-muted)" font-size="10.5" font-family="var(--font-mono)">Mid $${snap.midPrice.toFixed(2)}</text>
          <text x="${rightX}" y="${botY + 15}" text-anchor="end" fill="var(--a2a-cyan)" font-size="10.5" font-family="var(--font-mono)">Ask $${snap.buyPrice.toFixed(2)}</text>
        </svg>

        <!-- 3-Layer Pool Proportion Bar (100% conserved) -->
        <div class="lk-layer-bar" title="${isZh ? `票方 ${w1}% · Loka ${w2}% · 三方 MM ${w3}%` : `Seller ${w1}% · Loka ${w2}% · MM ${w3}%`}">
          <span style="width:${w1}%;background:var(--buy);"></span>
          <span style="width:${w2}%;background:var(--a2a);"></span>
          <span style="width:${w3}%;background:var(--a2a-cyan);"></span>
        </div>

        <!-- Live OTC / MM Arbitrage Strip (HTML for razor-sharp clarity) -->
        <div class="lk-arb-strip ${snap.arbTriggered ? 'is-warn' : ''}">
          <div><span class="k">Loka Buy</span> <b class="num" style="color:var(--buy-bright);">$${snap.buyPrice.toFixed(2)}</b></div>
          <div class="lk-arb-mid num">Basis ${basisSign}${snap.otcBasisBps} bps · ${esc(stageLabel)}</div>
          <div><span class="k">OTC Ref</span> <b class="num" style="color:${snap.arbTriggered ? 'var(--warn)' : 'var(--ink-primary)'};">$${snap.effOtcRef.toFixed(2)}</b></div>
        </div>
      </div>

      <!-- Right: Clickable 4-Level Bid/Ask Orderbook Ladder -->
      <div class="lk-ob-card">
        <div class="lk-ob-head">
          <span>${isZh ? '价格 (AIUSD)' : 'Price'}</span>
          <span>${isZh ? '深度' : 'Size'}</span>
          <span>${isZh ? '来源' : 'Layer'}</span>
        </div>
        <div class="lk-ob-rows">
          ${ob.asksDisplay
            .map(
              (r) => `
              <button type="button" class="lk-ob-row is-ask ${r.isArbPulse ? 'is-pulse' : ''}" data-lk-ob-pick="ask|${r.level}|${r.price}|${r.source}|${r.sizeUsd}" title="${isZh ? '点击带入右侧 Buy 下单框' : 'Click to fill Buy ticket'}">
                <span class="lk-ob-bar" style="width:${r.depthPct}%;"></span>
                <span class="num lk-ob-px">$${r.price.toFixed(2)}</span>
                <span class="num lk-ob-sz">${fmtCompact(r.sizeUsd)}</span>
                ${srcBadge(r.source)}
              </button>`
            )
            .join('')}
          <div class="lk-ob-mid num">
            <span>Mid $${snap.midPrice.toFixed(2)}</span>
            <span style="color:var(--buy-bright);">${snap.bidAskBps} bps</span>
          </div>
          ${ob.bidsDesc
            .map(
              (r) => `
              <button type="button" class="lk-ob-row is-bid ${r.isArbPulse ? 'is-pulse' : ''}" data-lk-ob-pick="bid|${r.level}|${r.price}|${r.source}|${r.sizeUsd}" title="${isZh ? '点击带入右侧 Sell 下单框' : 'Click to fill Sell ticket'}">
                <span class="lk-ob-bar" style="width:${r.depthPct}%;"></span>
                <span class="num lk-ob-px">$${r.price.toFixed(2)}</span>
                <span class="num lk-ob-sz">${fmtCompact(r.sizeUsd)}</span>
                ${srcBadge(r.source)}
              </button>`
            )
            .join('')}
        </div>
      </div>
    </div>

    <div class="lk-chart-legend">
      <span><i class="lk-ldot" style="background:var(--buy)"></i>${isZh ? `票方底池 ${fmtCompact(snap.sellerBaseUsd)} (${w1}%)` : `Seller Base ${fmtCompact(snap.sellerBaseUsd)}`}</span>
      <span><i class="lk-ldot" style="background:var(--a2a)"></i>${isZh ? `Loka 底池 ${fmtCompact(snap.exchangePoolUsd)} (${w2}%)` : `Loka Pool ${fmtCompact(snap.exchangePoolUsd)}`}</span>
      <span><i class="lk-ldot" style="background:var(--a2a-cyan)"></i>${isZh ? `三方 MM ${fmtCompact(snap.mmArbUsd)} (${w3}%) · 点击右侧盘口直接填单` : `3P MM ${fmtCompact(snap.mmArbUsd)} · Click orderbook to trade`}</span>
    </div>`;
}

/* ============================================================
 * 3. AGENT VAULT STAGE (Topology <-> 4-Round Blind Twin Negotiation Replay)
 * ============================================================ */

function renderVaultStage(vault, state) {
  const isZh = state.lang === 'zh';
  const snap = computeVaultSnapshot(vault, state.vaultContributions[vault.id], state.vaultSimActivity[vault.id]);
  const isReplay = state.vaultStageMode === 'replay';

  const headerHtml = `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <div class="lk-view-seg">
          <button type="button" class="lk-vseg-btn ${!isReplay ? 'is-active' : ''}" data-lk-vmode="topology">${isZh ? '聚合拓扑图' : 'Vault Topology'}</button>
          <button type="button" class="lk-vseg-btn ${isReplay ? 'is-active' : ''}" data-lk-vmode="replay">▶ ${isZh ? '双分身隐私谈判实况' : 'Blind Twin Replay'}</button>
        </div>
        <span class="lk-tag is-a2a">🔒 ${esc(snap.blindHash)}</span>
        <span class="lk-tag is-buy">${snap.totalAgents} Agents</span>
      </div>
      <div class="lk-stress-ctrl">
        ${
          snap.readyToSettle
            ? `<button type="button" class="lk-mini-chip is-active" data-lk-vault-receipt="${esc(vault.id)}">${isZh ? '查看交割清算单 ✓' : 'View Settlement ✓'}</button>`
            : `<button type="button" class="lk-mini-chip" data-lk-vault-pulse="1">${isZh ? '+ Agent 跟单' : '+ Sim Fill'}</button>
               <button type="button" class="lk-mini-chip is-active" data-lk-vault-drill="1">${isZh ? '演练满额交割' : 'Sim 100% Close'}</button>`
        }
      </div>
    </div>`;

  if (isReplay) {
    const rounds = vault.negotiationRounds || [];
    const curIdx = clamp(state.vaultReplay.roundIdx, 0, Math.max(0, rounds.length - 1));
    const visibleRounds = rounds.slice(0, curIdx + 1);
    return `
      ${headerHtml}
      <div class="lk-replay-box">
        <div class="lk-replay-head">
          <div class="lk-replay-steps">
            ${rounds
              .map(
                (r, idx) =>
                  `<button type="button" class="lk-rstep ${idx === curIdx ? 'is-active' : idx < curIdx ? 'is-done' : ''}" data-lk-replay-jump="${idx}">${esc(isZh ? r.titleZh : r.titleEn)}</button>`
              )
              .join('')}
          </div>
          <span class="lk-tag is-buy num">${isZh ? '泄露字段: 0 · ZKP 盲态' : 'Leaked Fields: 0 · ZKP Blind'}</span>
        </div>

        <div class="lk-replay-stream" id="lkReplayStream">
          ${visibleRounds
            .map((r) => {
              const expanded = state.vaultReplay.expandedClaimRound === r.round;
              return `
                <div class="lk-rr-card">
                  <div class="lk-rr-top">
                    <b>${esc(isZh ? r.titleZh : r.titleEn)}</b>
                    <span class="lk-tag is-a2a num">${esc(r.statusTag)}</span>
                    <button type="button" class="lk-mini-chip" data-lk-replay-claim="${r.round}">${expanded ? (isZh ? '收起 ZKP 载荷' : 'Hide ZKP') : (isZh ? '查看脱敏载荷' : 'ZKP Payload')}</button>
                  </div>
                  <div class="lk-rr-cols">
                    <div class="lk-rr-msg is-buyer">
                      <span class="lk-rr-who">${isZh ? '买方分身（隐身档案）' : 'Buyer Twin (Blind)'}</span>
                      <p>${esc(isZh ? r.buyerZh : r.buyerEn)}</p>
                    </div>
                    <div class="lk-rr-msg is-seller">
                      <span class="lk-rr-who">${isZh ? '卖方分身（隐身档案）' : 'Seller Twin (Blind)'}</span>
                      <p>${esc(isZh ? r.sellerZh : r.sellerEn)}</p>
                    </div>
                  </div>
                  ${
                    expanded
                      ? `<pre class="lk-term-json lk-rr-json">${highlightJson({ ...r.zkpClaim, redacted: r.zkpClaim.redacted.map((f) => `${f}: [REDACTED_BY_ZKP]`) })}</pre>`
                      : ''
                  }
                </div>`;
            })
            .join('')}
        </div>

        <div class="lk-replay-ctrl">
          <div class="lk-sort-group">
            <button type="button" class="lk-mini-chip" data-lk-replay-ctrl="prev">◀ ${isZh ? '上一轮' : 'Prev'}</button>
            <button type="button" class="lk-mini-chip is-active" data-lk-replay-ctrl="toggle">${state.vaultReplay.playing ? (isZh ? '❚❚ 暂停' : '❚❚ Pause') : (isZh ? '▶ 播放' : '▶ Play')}</button>
            <button type="button" class="lk-mini-chip" data-lk-replay-ctrl="next">${isZh ? '下一轮' : 'Next'} ▶</button>
            <button type="button" class="lk-mini-chip" data-lk-replay-ctrl="restart">↺ ${isZh ? '重播' : 'Replay'}</button>
            <button type="button" class="lk-mini-chip" data-lk-replay-speed="1">${state.vaultReplay.speed}x</button>
          </div>
          <button type="button" class="lk-mini-chip ${curIdx === rounds.length - 1 ? 'is-active' : ''}" data-lk-vmode="topology">${isZh ? '进入聚合池视图 →' : 'View Aggregation →'}</button>
        </div>
      </div>`;
  }

  // Default: Radial Aggregation Ring + Privacy Topology + HTML 4-step Track
  const r = 68;
  const circ = 2 * Math.PI * r;
  const baseRatio = clamp(vault.filledUsd / vault.targetUsd, 0, 1);
  const userRatio = clamp(snap.userUsd / vault.targetUsd, 0, 1 - baseRatio);
  const simRatio = clamp(snap.extraUsd / vault.targetUsd, 0, 1 - baseRatio - userRatio);

  const coreX = 500;
  const coreY = 98;
  const nodes = [
    { a: -145, d: 112, type: 'tg', label: 'TG #JP-04' },
    { a: -98, d: 86, type: 'tg', label: 'TG #KR-12' },
    { a: -48, d: 108, type: 'oc', label: '0x9a..2e' },
    { a: -6, d: 126, type: 'oc', label: 'Codex MCP' },
    { a: 34, d: 110, type: 'tg', label: 'TG #SG-09' },
    { a: 80, d: 84, type: 'oc', label: 'Vault MM' },
    { a: 136, d: 108, type: 'tg', label: 'TG #KR-03' },
    { a: 176, d: 120, type: snap.userUsd > 0 ? 'you' : 'oc', label: snap.userUsd > 0 ? (isZh ? '你的分身' : 'Your Twin') : '0x4f..8b' },
  ];
  const topoSvg = nodes
    .map((n) => {
      const rad = (n.a * Math.PI) / 180;
      const nx = coreX + Math.cos(rad) * n.d;
      const ny = coreY + Math.sin(rad) * (n.d * 0.64);
      const col = n.type === 'you' ? 'var(--vault-user)' : n.type === 'tg' ? 'var(--vault-tg)' : 'var(--vault-oc)';
      return `
        <line x1="${nx.toFixed(1)}" y1="${ny.toFixed(1)}" x2="${coreX}" y2="${coreY}" stroke="${col}" stroke-opacity="0.38" stroke-width="1.5" stroke-dasharray="4 4" class="lk-flow-dash"/>
        <circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="${n.type === 'you' ? 6 : 4.5}" fill="${col}"/>
        <text x="${nx.toFixed(1)}" y="${(ny - 9).toFixed(1)}" text-anchor="middle" fill="${col}" font-size="10.5" font-weight="700" font-family="var(--font-mono)">${esc(n.label)}</text>`;
    })
    .join('');

  const steps = isZh
    ? ['① 隐身档案匹配', '② 双分身模拟锁价', `③ Agent 聚合 ${snap.progressPct}%`, snap.readyToSettle ? '④ 满额已清算(演练) ✓' : '④ 托管自动清算']
    : ['① Secret Gist', '② Twin Lock', `③ Agent Fill ${snap.progressPct}%`, snap.readyToSettle ? '④ Settled (Demo) ✓' : '④ Escrow Close'];
  const activeStep = snap.readyToSettle ? 3 : 2;

  return `
    ${headerHtml}
    <div class="lk-svg-wrap">
      <svg class="lk-svg" style="max-height:206px;" viewBox="0 0 760 202" preserveAspectRatio="xMidYMid meet">
        <g transform="translate(152,100)">
          <circle r="${r}" fill="none" stroke="var(--line-default)" stroke-width="14"/>
          <circle r="${r}" fill="none" stroke="var(--vault-base)" stroke-width="14" stroke-dasharray="${(baseRatio * circ).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90)"/>
          ${snap.userUsd > 0 ? `<circle r="${r}" fill="none" stroke="var(--vault-user)" stroke-width="14" stroke-dasharray="${(userRatio * circ).toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-baseRatio * circ).toFixed(1)}" transform="rotate(-90)"/>` : ''}
          ${snap.extraUsd > 0 ? `<circle r="${r}" fill="none" stroke="var(--vault-tg)" stroke-width="14" stroke-dasharray="${(simRatio * circ).toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-(baseRatio + userRatio) * circ).toFixed(1)}" transform="rotate(-90)"/>` : ''}
          <text y="-6" text-anchor="middle" fill="var(--ink-primary)" font-size="24" font-weight="800" font-family="var(--font-mono)">${snap.progressPct}%</text>
          <text y="14" text-anchor="middle" fill="var(--chart-buy-stroke)" font-size="11.5" font-weight="700" font-family="var(--font-mono)">${fmtCompact(snap.filledUsd)} / ${fmtCompact(snap.targetUsd)}</text>
          <text y="31" text-anchor="middle" fill="var(--ink-muted)" font-size="10.5">${isZh ? `剩余 ${fmtCompact(snap.remainingUsd)}` : `Left ${fmtCompact(snap.remainingUsd)}`}</text>
        </g>

        ${topoSvg}
        <g transform="translate(${coreX},${coreY})">
          <polygon points="0,-28 25,-14 25,14 0,28 -25,14 -25,-14" fill="var(--bg-elevated)" stroke="var(--chart-buy-stroke)" stroke-width="2"/>
          <text y="-2" text-anchor="middle" fill="var(--chart-buy-stroke)" font-size="11" font-weight="800">VAULT</text>
          <text y="12" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">${esc(snap.estReturnPct)}</text>
        </g>
      </svg>
    </div>

    <!-- Pure HTML 4-Step Track (crisp at all viewport widths) -->
    <ol class="lk-step-track">
      ${steps
        .map(
          (lbl, idx) =>
            `<li class="lk-step-item ${idx < activeStep ? 'is-done' : idx === activeStep ? 'is-curr' : ''}"><span>${esc(lbl)}</span></li>`
        )
        .join('')}
    </ol>

    <div class="lk-chart-legend">
      <span><i class="lk-ldot" style="background:var(--vault-base)"></i>${isZh ? '初始聚合池' : 'Base Pool'}</span>
      <span><i class="lk-ldot" style="background:var(--vault-tg)"></i>TG Agent (${snap.tgAgents})</span>
      <span><i class="lk-ldot" style="background:var(--vault-user)"></i>${isZh ? '你的跟投 · 满额前零身份泄露' : 'Your Fill · Zero Pre-Close Leak'}</span>
    </div>`;
}

/* ============================================================
 * 4. AIUSD-MCP LIVE CONSOLE + JP/KR NODE 3-LINE ANALYTICS & GAS POOL
 * ============================================================ */

function renderNodeAnalyticsOnly(node, state) {
  const isZh = state.lang === 'zh';
  const calc = computeNodeYieldBreakdown(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct, node.businessMix);

  const W = 380;
  const H = 148;
  const padL = 44;
  const padR = 38;
  const topY = 14;
  const botY = 122;
  const maxY = computeNodeYieldBreakdown(20_000_000, state.nodeFeeRateModel, 50, node.businessMix).monthlyNodePayout;
  const xV = (v) => padL + ((v - 1_000_000) / 19_000_000) * (W - padL - padR);
  const yP = (p) => botY - (p / Math.max(1, maxY)) * (botY - topY);

  const lineFor = (tier) => {
    const p1 = computeNodeYieldBreakdown(1_000_000, state.nodeFeeRateModel, tier, node.businessMix).monthlyNodePayout;
    const p2 = computeNodeYieldBreakdown(20_000_000, state.nodeFeeRateModel, tier, node.businessMix).monthlyNodePayout;
    return { d: `M${xV(1_000_000).toFixed(1)},${yP(p1).toFixed(1)} L${xV(20_000_000).toFixed(1)},${yP(p2).toFixed(1)}`, endY: yP(p2) };
  };
  const l40 = lineFor(40);
  const l45 = lineFor(45);
  const l50 = lineFor(50);
  const curX = xV(calc.volumeUsd);
  const curY = yP(calc.monthlyNodePayout);
  const tipY = curY < 38 ? curY + 10 : curY - 26;

  // Live Gas Subsidy Pool (with real increments from user trades/MCP calls)
  const delta = state.nodeGasDeltas[node.id] || { extraUsedUsd: 0, extraTxCount: 0 };
  const gPool = node.gasSubsidyPool || { budgetUsd: 20000, usedUsd: 8000, txCount: 2400, earlyUsersCovered: 300 };
  const usedUsd = gPool.usedUsd + delta.extraUsedUsd;
  const txCnt = gPool.txCount + delta.extraTxCount;
  const usedPct = clamp(Math.round((usedUsd / Math.max(1, gPool.budgetUsd)) * 100), 2, 100);

  return `
    <div class="lk-node-chart-head">
      <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(isZh ? node.nameZh : node.nameEn)}</span>
      <div class="lk-fee-switch">
        <button type="button" class="lk-mini-chip ${state.nodeFeeRateModel === 'blended' ? 'is-active' : ''}" data-lk-feemodel="blended">1.2%</button>
        <button type="button" class="lk-mini-chip ${state.nodeFeeRateModel === 'debt_desk' ? 'is-active' : ''}" data-lk-feemodel="debt_desk">3.0%</button>
        <button type="button" class="lk-mini-chip ${state.nodeFeeRateModel === 'weighted' ? 'is-active' : ''}" data-lk-feemodel="weighted">${isZh ? '三线' : 'Mix'}</button>
      </div>
    </div>

    <svg class="lk-svg" style="max-height:142px;" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      ${[0.25, 0.5, 0.75, 1]
        .map((f) => {
          const y = yP(maxY * f);
          return `
            <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--chart-grid)"/>
            <text x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">${fmtCompact(maxY * f)}</text>`;
        })
        .join('')}
      ${[1, 5, 10, 15, 20]
        .map((m) => `<text x="${xV(m * 1_000_000).toFixed(1)}" y="${botY + 14}" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">$${m}M</text>`)
        .join('')}

      <path d="${l40.d}" fill="none" stroke="var(--ink-muted)" stroke-width="${calc.tierPct === 40 ? 2.4 : 1.3}" stroke-dasharray="4 3"/>
      <text x="${W - padR + 5}" y="${(l40.endY + 3).toFixed(1)}" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">40%</text>
      <path d="${l45.d}" fill="none" stroke="var(--a2a)" stroke-width="${calc.tierPct === 45 ? 2.4 : 1.5}"/>
      <text x="${W - padR + 5}" y="${(l45.endY + 3).toFixed(1)}" fill="var(--a2a)" font-size="9.5" font-family="var(--font-mono)">45%</text>
      <path d="${l50.d}" fill="none" stroke="var(--chart-buy-stroke)" stroke-width="${calc.tierPct === 50 ? 2.6 : 1.6}"/>
      <text x="${W - padR + 5}" y="${(l50.endY + 3).toFixed(1)}" fill="var(--chart-buy-stroke)" font-size="9.5" font-weight="700" font-family="var(--font-mono)">50%</text>

      <line x1="${curX.toFixed(1)}" y1="${topY}" x2="${curX.toFixed(1)}" y2="${botY}" stroke="var(--buy-border)" stroke-dasharray="3 3"/>
      <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="4.8" fill="var(--chart-buy-stroke)" stroke="var(--bg-void)" stroke-width="1.8"/>
      <rect x="${clamp(curX - 66, padL + 2, W - padR - 134).toFixed(1)}" y="${tipY.toFixed(1)}" width="132" height="20" rx="4" fill="var(--bg-elevated)" stroke="var(--buy-border)"/>
      <text x="${clamp(curX, padL + 68, W - padR - 68).toFixed(1)}" y="${(tipY + 13.5).toFixed(1)}" text-anchor="middle" fill="var(--chart-buy-stroke)" font-size="10.5" font-weight="800" font-family="var(--font-mono)">${fmtUsd(calc.monthlyNodePayout)}/mo (${calc.tierPct}%)</text>
    </svg>

    <!-- 3-Line Business Revenue Contribution Breakdown -->
    <div class="lk-layer-bar" style="margin:2px 0;">
      ${calc.lines.map((l) => `<span style="width:${l.weightPct}%;background:${l.color};"></span>`).join('')}
    </div>
    <div class="lk-node-lines">
      ${calc.lines
        .map(
          (l) => `
          <div class="lk-nline-card">
            <div class="lk-nline-k"><i class="lk-ldot" style="background:${l.color};margin-right:3px;"></i>${esc(isZh ? l.labelZh : l.labelEn)}</div>
            <div class="lk-nline-v num">${fmtUsd(l.payoutUsd)} <small>${l.weightPct}%</small></div>
          </div>`
        )
        .join('')}
    </div>

    <!-- Early-User Gas Subsidy Pool (Treasury Funded, Zero Deduction from Node) -->
    <div class="lk-gas-pool">
      <div class="lk-gas-top">
        <span>${isZh ? '早期用户 Gas 补贴池（协议金库承担，不扣节点激励）' : 'Early-User Gas Pool (Treasury Funded)'}</span>
        <b class="num" style="color:var(--buy-bright);">${fmtUsd(usedUsd)} / ${fmtUsd(gPool.budgetUsd)} · ${txCnt.toLocaleString()} tx</b>
      </div>
      <div class="lk-gas-track"><span style="width:${usedPct}%;"></span></div>
    </div>`;
}

function renderMcpStage(node, state, allNodes) {
  const isZh = state.lang === 'zh';
  const activeTool = state.mcpActiveTool || 'aiusd_trade';
  const draft = state.mcpDraft[activeTool] || {};
  const isSnippets = state.mcpConsoleTab === 'snippets';
  const selectedAmm = state.projects[0]?.domain || 'pingo.ai';

  // Parameter Editor Controls per Tool
  let paramBarHtml = '';
  if (activeTool === 'aiusd_balance') {
    paramBarHtml = `
      <select class="lk-mcp-in" data-lk-mcp-arg="asset">
        <option value="AIUSD" ${draft.asset === 'AIUSD' ? 'selected' : ''}>AIUSD</option>
        <option value="ALL" ${draft.asset === 'ALL' ? 'selected' : ''}>ALL</option>
      </select>
      <select class="lk-mcp-in" data-lk-mcp-arg="localNodeId">
        ${allNodes.map((n) => `<option value="${esc(n.id)}" ${draft.localNodeId === n.id ? 'selected' : ''}>${esc(n.code)} · ${esc(n.region)}</option>`).join('')}
      </select>`;
  } else if (activeTool === 'aiusd_quote' || activeTool === 'aiusd_trade') {
    const mkt = draft.market || 'amm';
    const assets = mkt === 'preipo'
      ? PREIPO_POOLS.map((p) => ({ id: p.id, label: p.name }))
      : state.projects.slice(0, 10).map((p) => ({ id: p.domain, label: p.name }));
    paramBarHtml = `
      ${
        activeTool === 'aiusd_trade'
          ? `<select class="lk-mcp-in" data-lk-mcp-arg="side">
               <option value="buy" ${draft.side !== 'sell' ? 'selected' : ''}>Buy</option>
               <option value="sell" ${draft.side === 'sell' ? 'selected' : ''}>Sell</option>
             </select>`
          : ''
      }
      <select class="lk-mcp-in" data-lk-mcp-arg="market">
        <option value="amm" ${mkt === 'amm' ? 'selected' : ''}>AMM</option>
        <option value="preipo" ${mkt === 'preipo' ? 'selected' : ''}>Pre-IPO</option>
      </select>
      <select class="lk-mcp-in" data-lk-mcp-arg="assetId">
        ${assets.map((a) => `<option value="${esc(a.id)}" ${draft.assetId === a.id ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}
      </select>
      <input class="lk-mcp-in num" style="width:74px;" type="number" step="500" min="100" data-lk-mcp-arg="amountUsd" value="${Number(draft.amountUsd) || 1000}" aria-label="Amount USD"/>`;
  } else {
    paramBarHtml = `
      <select class="lk-mcp-in" data-lk-mcp-arg="localNodeId">
        ${allNodes.map((n) => `<option value="${esc(n.id)}" ${draft.localNodeId === n.id ? 'selected' : ''}>${esc(n.code)} · ${esc(n.region)}</option>`).join('')}
      </select>
      <select class="lk-mcp-in" data-lk-mcp-arg="tierPct">
        ${[40, 45, 50].map((p) => `<option value="${p}" ${Number(draft.tierPct || state.nodeAllocPct) === p ? 'selected' : ''}>${p}%</option>`).join('')}
      </select>`;
  }

  const logsHtml = state.mcpLogs.length
    ? state.mcpLogs
        .slice(0, 5)
        .map(
          (log) => `
          <div class="lk-term-entry">
            <div class="lk-term-meta">
              <span class="lk-term-fn">${esc(log.tool)}</span>
              <span class="num">${esc(log.ts)} · ${log.latencyMs}ms · <b style="color:${log.ok ? 'var(--buy-bright)' : 'var(--warn)'}">${log.ok ? '200 OK' : 'RPC -32001'}</b></span>
            </div>
            <pre class="lk-term-json">${highlightJson(state.mcpLogViewMode === 'request' ? log.request : log.response)}</pre>
          </div>`
        )
        .join('')
    : `<div class="lk-term-empty">${isZh ? '修改上方参数后点击「▶ 执行调用」，实时查看 JSON-RPC 2.0 响应；勾选「下单同步进持仓」可亲眼看 Agent 自动买入进账本。' : 'Edit params above and click Run to execute live JSON-RPC 2.0 tool calls.'}</div>`;

  const snippetText = getMcpClientSnippet(state.mcpSnippetClient, node.id, selectedAmm);

  return `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <span class="lk-stage-title">${isZh ? 'AIUSD-MCP 开发者控制台 & 节点收益分析' : 'AIUSD-MCP Console & Local Node Analytics'}</span>
        <span class="lk-tag is-a2a">${isZh ? 'Codex · Claude · Telegram' : 'Codex · Claude · Telegram'}</span>
      </div>
      <div class="lk-stress-ctrl">
        <label class="lk-inline-toggle">
          <input type="checkbox" id="lkMcpSyncPos" ${state.mcpSyncToPortfolio ? 'checked' : ''}/>
          <span>${isZh ? '下单同步进持仓' : 'Sync to Portfolio'}</span>
        </label>
        <button type="button" class="lk-mini-chip is-active" data-lk-node-apply="1">${isZh ? '申请本地节点 →' : 'Apply Node →'}</button>
      </div>
    </div>

    <div class="lk-mcp-split">
      <!-- Left: Editable MCP Console / 4-Client Config Snippets -->
      <div class="lk-mcp-console">
        <div class="lk-mcp-toprow">
          <div class="lk-view-seg">
            <button type="button" class="lk-vseg-btn ${!isSnippets ? 'is-active' : ''}" data-lk-mcp-tab="debug">${isZh ? '实时调试' : 'Live RPC'}</button>
            <button type="button" class="lk-vseg-btn ${isSnippets ? 'is-active' : ''}" data-lk-mcp-tab="snippets">${isZh ? '接入代码 (4 端)' : '4-Client Config'}</button>
          </div>
          ${
            !isSnippets
              ? `<div class="lk-sort-group">
                   <button type="button" class="lk-sort-btn ${state.mcpLogViewMode === 'response' ? 'is-active' : ''}" data-lk-mcp-logmode="response">Res</button>
                   <button type="button" class="lk-sort-btn ${state.mcpLogViewMode === 'request' ? 'is-active' : ''}" data-lk-mcp-logmode="request">Req</button>
                 </div>`
              : `<button type="button" class="lk-mini-chip is-active" data-lk-mcp-copy-snippet="1">${isZh ? '复制配置' : 'Copy'}</button>`
          }
        </div>

        ${
          !isSnippets
            ? `
              <div class="lk-mcp-tools-row">
                ${['aiusd_balance', 'aiusd_quote', 'aiusd_trade', 'aiusd_settle']
                  .map(
                    (fn) =>
                      `<button type="button" class="lk-mcp-tabbtn ${activeTool === fn ? 'is-active' : ''}" data-lk-mcp-select="${fn}">${fn.replace('aiusd_', '')}</button>`
                  )
                  .join('')}
              </div>
              <div class="lk-mcp-params">
                ${paramBarHtml}
                <button type="button" class="lk-mcp-run" data-lk-mcp-exec="1">▶ ${isZh ? '执行' : 'Run'}</button>
              </div>
              <div class="lk-term-body" id="lkMcpTermBody">${logsHtml}</div>`
            : `
              <div class="lk-mcp-tools-row">
                ${[
                  ['codex', 'Codex'],
                  ['claude', 'Claude'],
                  ['telegram', 'Telegram'],
                  ['generic', 'curl'],
                ]
                  .map(
                    ([k, lbl]) =>
                      `<button type="button" class="lk-mcp-tabbtn ${state.mcpSnippetClient === k ? 'is-active' : ''}" data-lk-mcp-client="${k}">${lbl}</button>`
                  )
                  .join('')}
              </div>
              <div class="lk-term-body" style="max-height:192px;">
                <pre class="lk-term-json">${esc(snippetText)}</pre>
              </div>`
        }
      </div>

      <!-- Right: Node Analytics (updated in-place without disturbing MCP console!) -->
      <div class="lk-node-chart-box" data-lk-node-analytics="1">
        ${renderNodeAnalyticsOnly(node, state)}
      </div>
    </div>`;
}

/* === web/match-v12/arena.js === */
// Loka V13 — AI-Native Omnibar, Live A2A Topology Arena & MCP Telemetry Rail
// Hybrid SVG (wires/packets/rings) + HTML (crisp typography/interactive badges)


function highlightArenaJson(obj) {
  const raw = typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2);
  return esc(raw).replace(
    /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g,
    (match) => {
      if (/^"/.test(match)) {
        if (/:$/.test(match)) return `<span class="lk-tok-k">${match}</span>`;
        if (/REDACTED_BY_ZKP|GROTH16|PASS|NORMAL|OK/.test(match)) return `<span class="lk-tok-zkp">${match}</span>`;
        return `<span class="lk-tok-s">${match}</span>`;
      }
      if (/true|false/.test(match)) return `<span class="lk-tok-b">${match}</span>`;
      return `<span class="lk-tok-n">${match}</span>`;
    }
  );
}

/**
 * Build a live 4-round A2A negotiation session for ANY of the 4 markets
 */
function buildArenaSession(state, helpers) {
  const isZh = state.lang === 'zh';
  const now = nowTimeStr();

  if (state.market === 'amm') {
    const co = helpers.getSelectedAmm();
    if (!co) return null;
    const pr = computePoolPricing(co, state.stressRatio);
    const wf = computeWaterfallScenarios(co, state.stressRatio, state.faceValue || 5000);
    const a2aQuote = Math.max(500, pr.buyPer1000 - 8);
    const saveUsd = Math.round(((pr.buyPer1000 - a2aQuote) / 1000) * (state.faceValue || 5000));
    const isHalted = pr.riskState === 'AI_RISK_PAUSE';
    const commitHash = shortHash(`amm:${co.domain}:${pr.buyPer1000}:${state.faceValue}`);

    return {
      sessionId: `A2A-AMM-${co.code}`,
      market: 'amm',
      assetName: co.name,
      commitHash,
      blocked: isHalted,
      bestQuoteLabel: `${fmtUsd(a2aQuote)} / $1K`,
      savingsLabelZh: isHalted ? 'AI 停盘护卫中' : `较曲线再省 ${fmtUsd(saveUsd)}`,
      savingsLabelEn: isHalted ? 'AI Halt Active' : `Save ${fmtUsd(saveUsd)} vs Curve`,
      counterparties: [
        { key: 'ISSUER', name: `${co.name} Pool`, tone: 'emerald', metric: `ASK $${pr.buyPer1000} · 24ms`, active: true },
        { key: 'ORACLE', name: 'Stripe Oracle', tone: 'neural', metric: `MRR ${fmtCompact(pr.rev30d)} · 19ms`, active: true },
        { key: 'SENTINEL', name: 'Risk Sentinel', tone: isHalted ? 'rose' : 'amber', metric: isHalted ? 'HALT -40% · 12ms' : `FL 20% OK · 15ms`, active: true },
        { key: 'MM', name: '3P-MM Bot', tone: 'violet', metric: `BID $${a2aQuote} · 14ms`, active: !isHalted },
      ],
      rounds: [
        {
          round: 1,
          phaseZh: '01 报价核验中',
          phaseEn: '01 Quote Verify',
          agentKey: 'ORACLE',
          role: 'ORACLE',
          badge: 'VERIFIED',
          badgeTone: 'neural',
          latencyMs: 19,
          ts: now,
          textZh: `Stripe Oracle 核验 ${co.name} 有效月营收 ${fmtCompact(pr.rev30d)}，复算 P = ${pr.q}^${pr.t} = ${pr.buyRate.toFixed(3)}`,
          textEn: `Stripe Oracle verified ${co.name} MRR ${fmtCompact(pr.rev30d)}, P = ${pr.q}^${pr.t} = ${pr.buyRate.toFixed(3)}`,
          evidenceView: 'curve',
          evidenceLabelZh: '看 P=qᵗ 曲线',
          evidenceLabelEn: 'View Curve',
          rpcPayload: {
            jsonrpc: '2.0',
            method: 'tools/call',
            params: { name: 'aiusd_quote', arguments: { market: 'amm', asset_id: co.domain, formula: `${pr.q}^${pr.t}`, buyer_identity: '[REDACTED_BY_ZKP]' } },
            result: { buy_per_1000: pr.buyPer1000, verified_mrr_usd: pr.rev30d, risk_gate: pr.riskState, mode: 'DEMO_SIMULATED' },
          },
        },
        {
          round: 2,
          phaseZh: '02 盲谈博弈中',
          phaseEn: '02 Blind RFQ',
          agentKey: 'MM',
          role: '3P-MM',
          badge: 'ZKP_SEALED',
          badgeTone: 'violet',
          latencyMs: 14,
          ts: now,
          textZh: `My-Twin 发起 Groth16 匿名询价 ${fmtUsd(state.faceValue || 5000)}；3P MM 匿名压价至 ${fmtUsd(a2aQuote)}/$1K（未泄露底价与钱包）`,
          textEn: `My-Twin sent Groth16 blind RFQ ${fmtUsd(state.faceValue || 5000)}; 3P MM quoted ${fmtUsd(a2aQuote)}/$1K (zero leak)`,
          evidenceView: 'curve',
          evidenceLabelZh: '复核报价点',
          evidenceLabelEn: 'Verify Quote',
          rpcPayload: {
            jsonrpc: '2.0',
            method: 'a2a.negotiate.rfq',
            params: { commitment: commitHash, face_value_usd: state.faceValue || 5000, wallet_address: '[REDACTED_BY_ZKP]', max_slippage_bps: 80 },
            result: { sealed: true, mm_counter_per_1k: a2aQuote, savings_usd: saveUsd, leaked_fields: 0 },
          },
        },
        {
          round: 3,
          phaseZh: '03 首损与风控校验',
          phaseEn: '03 Risk & Shield',
          agentKey: 'SENTINEL',
          role: 'SENTINEL',
          badge: isHalted ? 'GUARD_BLOCKED' : 'RISK_OK',
          badgeTone: isHalted ? 'rose' : 'amber',
          latencyMs: 15,
          ts: now,
          textZh: isHalted
            ? `⛔ 营收跌破 -40% 保护红线，AI Risk Sentinel 已触发停盘锁止新开 Buy（Loka 20% 首损缓冲 ${fmtUsd(wf.lokaReserve)} 生效）`
            : `AI Risk Sentinel 放行：Loka 前 20% 首损缓冲 ${fmtUsd(wf.lokaReserve)} 到位，零亏抗跌线拓宽至 -${wf.breakevenDropPct}%`,
          textEn: isHalted
            ? `⛔ Revenue breached -40% halt gate; Risk Sentinel locked new Buy orders (20% buffer ${fmtUsd(wf.lokaReserve)} active)`
            : `Risk Sentinel PASS: Loka 20% first-loss buffer ${fmtUsd(wf.lokaReserve)} extends breakeven drop to -${wf.breakevenDropPct}%`,
          evidenceView: 'waterfall',
          evidenceLabelZh: '看 20% 首损瀑布',
          evidenceLabelEn: 'View Waterfall',
          rpcPayload: {
            jsonrpc: '2.0',
            method: 'sentinel.risk.attest',
            params: { asset_id: co.domain, stress_ratio: pr.ratio, first_loss_pct: 20 },
            result: { gate: pr.riskState, loka_reserve_usd: wf.lokaReserve, breakeven_drop_pct: wf.breakevenDropPct },
          },
        },
        {
          round: 4,
          phaseZh: '04 AIUSD-MCP 原子结算',
          phaseEn: '04 MCP Settle',
          agentKey: 'ISSUER',
          role: 'AIUSD-MCP',
          badge: isHalted ? 'PAUSED' : 'READY_T0',
          badgeTone: isHalted ? 'rose' : 'emerald',
          latencyMs: 18,
          ts: now,
          textZh: isHalted
            ? 'MCP 结算通道已冻结新开买单，仅允许提前 Sell 或查看首损保护。'
            : `双分身双向确认完成！AIUSD-MCP 原子交割就绪（Gas $0.00 · 净年化 +${pr.yieldPct}% · 点击右侧 1 键执行）`,
          textEn: isHalted
            ? 'MCP Buy settlement frozen under AI Risk Pause; Sell/hedge remains available.'
            : `Dual-twin match locked! AIUSD-MCP T+0 settlement ready ($0 Gas · +${pr.yieldPct}% return).`,
          evidenceView: 'curve',
          evidenceLabelZh: '切至定价图',
          evidenceLabelEn: 'Pricing Curve',
          rpcPayload: {
            jsonrpc: '2.0',
            method: 'tools/call',
            params: { name: 'aiusd_trade', arguments: { side: state.side, market: 'amm', asset_id: co.domain, amount_usd: state.faceValue || 5000, privacy_zkp: true } },
            result: { status: isHalted ? 'BLOCKED_RISK_PAUSE' : 'READY_FOR_EXECUTION', gas_fee_aiusd: 0, receipt_issued: false, mode: 'DEMO_SIMULATED' },
          },
        },
      ],
    };
  }

  if (state.market === 'preipo') {
    const pool = helpers.getSelectedPreipo();
    const s = computePreipoSnapshot(pool, state.preipoOtcShockBps);
    const effBase = state.preipoBaseOverrides?.[pool.id] ?? s.sellerBaseUsd;
    const baseBlocked = effBase < MIN_PREIPO_BASE_USD;
    const commitHash = shortHash(`preipo:${pool.id}:${s.buyPrice}:${effBase}`);

    return {
      sessionId: `A2A-PRE-${pool.code}`,
      market: 'preipo',
      assetName: pool.name,
      commitHash,
      blocked: baseBlocked,
      bestQuoteLabel: `$${s.buyPrice.toFixed(2)} (${s.discountPct})`,
      savingsLabelZh: baseBlocked ? `底池 ${fmtCompact(effBase)} < $50万 拒单` : `点差 ${s.bidAskBps}bps · ≥$50万验真`,
      savingsLabelEn: baseBlocked ? `Base ${fmtCompact(effBase)} < $500K` : `${s.bidAskBps}bps · ≥$500K Verified`,
      counterparties: [
        { key: 'ISSUER', name: `${pool.name} Issuer`, tone: baseBlocked ? 'rose' : 'emerald', metric: `BASE ${fmtCompact(effBase)} · 22ms`, active: true },
        { key: 'ORACLE', name: 'OTC Oracle', tone: 'neural', metric: `OTC $${s.effOtcRef.toFixed(1)} · 18ms`, active: true },
        { key: 'SENTINEL', name: 'Base Sentinel', tone: baseBlocked ? 'rose' : 'amber', metric: baseBlocked ? 'REJECT <500K' : '≥$500K PASS', active: true },
        { key: 'MM', name: '3P-MM Bot #03', tone: 'violet', metric: `SPREAD ${s.bidAskBps}bps`, active: !baseBlocked },
      ],
      rounds: [
        {
          round: 1,
          phaseZh: '01 硬底池核验',
          phaseEn: '01 Base Pool Gate',
          agentKey: 'SENTINEL',
          role: 'SENTINEL',
          badge: baseBlocked ? 'GUARD_BLOCKED' : 'VERIFIED',
          badgeTone: baseBlocked ? 'rose' : 'emerald',
          latencyMs: 16,
          ts: now,
          textZh: baseBlocked
            ? `⛔ 硬门槛拦截！${pool.name} 票方模拟底池仅 ${fmtCompact(effBase)} < $500K，Risk Sentinel 物理拒绝空气中介额度`
            : `ZKP 底池铁律核验通过：${pool.name} 票方真金白银自锁 ${fmtCompact(effBase)} ≥ $500K（过滤 99% 假额度）`,
          textEn: baseBlocked
            ? `⛔ Hard Floor Violation! ${pool.name} seller base ${fmtCompact(effBase)} < $500K — auto-rejected`
            : `ZKP base gate PASS: ${pool.name} issuer locked ${fmtCompact(effBase)} ≥ $500K on-chain`,
          evidenceView: 'evidence',
          evidenceLabelZh: '看三层底池',
          evidenceLabelEn: '3-Layer Depth',
          rpcPayload: {
            jsonrpc: '2.0',
            method: 'sentinel.preipo.verify_base_pool',
            params: { pool_id: pool.id, min_required_usd: MIN_PREIPO_BASE_USD },
            result: baseBlocked
              ? { code: -32010, error: 'BASE_POOL_FLOOR_VIOLATION', seller_base_usd: effBase }
              : { pass: true, seller_base_usd: effBase, total_depth_usd: s.totalDepthUsd },
          },
        },
        {
          round: 2,
          phaseZh: '02 3P MM 压点差',
          phaseEn: '02 3P MM Bid',
          agentKey: 'MM',
          role: '3P-MM',
          badge: 'ZKP_SEALED',
          badgeTone: 'violet',
          latencyMs: 14,
          ts: now,
          textZh: `3P MM 用 AIUSD 在站内外搬砖对齐 4 档守恒盘口：Buy $${s.buyPrice.toFixed(2)} / Sell $${s.sellPrice.toFixed(2)}（点差 ${s.bidAskBps}bps）`,
          textEn: `3P MM aligned 4-level conserved book via AIUSD arb: Buy $${s.buyPrice.toFixed(2)} (${s.bidAskBps}bps)`,
          evidenceView: 'evidence',
          evidenceLabelZh: '看 4 档实时盘口',
          evidenceLabelEn: '4-Level Book',
          rpcPayload: {
            jsonrpc: '2.0',
            method: 'a2a.mm.quote_book',
            params: { pool_id: pool.id, otc_ref_usd: s.effOtcRef, buyer_id: '[REDACTED_BY_ZKP]' },
            result: { buy_price: s.buyPrice, sell_price: s.sellPrice, bid_ask_bps: s.bidAskBps, depth_conserved: true },
          },
        },
        {
          round: 3,
          phaseZh: '03 双盲隐私锁量',
          phaseEn: '03 Blind Lock',
          agentKey: 'ISSUER',
          role: 'ISSUER',
          badge: 'ZKP_SEALED',
          badgeTone: 'violet',
          latencyMs: 22,
          ts: now,
          textZh: `票方 Agent 与 My-Twin 完成 ZKP 双盲锁额 ${fmtUsd(state.preipoQtyUsd || 5000)}，成交前买卖双方身份与持仓完全隐匿`,
          textEn: `Issuer Agent & My-Twin sealed blind allocation ${fmtUsd(state.preipoQtyUsd || 5000)} with zero counterparty leak`,
          evidenceView: 'evidence',
          evidenceLabelZh: '验底池结构',
          evidenceLabelEn: 'Verify Pool',
          rpcPayload: {
            jsonrpc: '2.0',
            method: 'a2a.preipo.blind_commit',
            params: { commitment: commitHash, amount_usd: state.preipoQtyUsd || 5000, seller_entity: '[REDACTED_BY_ZKP]', buyer_wallet: '[REDACTED_BY_ZKP]' },
            result: { sealed: true, leaked_fields: 0 },
          },
        },
        {
          round: 4,
          phaseZh: '04 AIUSD-MCP T+0 交割',
          phaseEn: '04 MCP T+0 Settle',
          agentKey: 'ORACLE',
          role: 'AIUSD-MCP',
          badge: baseBlocked ? 'GUARD_BLOCKED' : 'READY_T0',
          badgeTone: baseBlocked ? 'rose' : 'emerald',
          latencyMs: 17,
          ts: now,
          textZh: baseBlocked
            ? '⛔ 结算已阻断（JSON-RPC -32010）。请点击上方「恢复 ≥$50万真实底池」即可重新放行。'
            : `T+0 AIUSD-MCP 原子结算就绪：较站外 OTC ($${s.effOtcRef.toFixed(1)}) 折价 ${s.discountPct}，Gas $0.00。`,
          textEn: baseBlocked
            ? '⛔ Settlement blocked (JSON-RPC -32010). Restore ≥$500K base pool to proceed.'
            : `T+0 AIUSD-MCP settlement ready: ${s.discountPct} vs OTC ($${s.effOtcRef.toFixed(1)}), $0 Gas.`,
          evidenceView: 'evidence',
          evidenceLabelZh: '切至盘口深度',
          evidenceLabelEn: 'Orderbook',
          rpcPayload: {
            jsonrpc: '2.0',
            method: 'tools/call',
            params: { name: 'aiusd_trade', arguments: { side: state.side, market: 'preipo', asset_id: pool.id, amount_usd: state.preipoQtyUsd || 5000 } },
            result: { status: baseBlocked ? 'REJECTED_BASE_FLOOR' : 'READY_T0', gas_fee_aiusd: 0, receipt_issued: false },
          },
        },
      ],
    };
  }

  if (state.market === 'vault') {
    const v = helpers.getSelectedVault();
    const s = computeVaultSnapshot(v, state.vaultContributions[v.id], state.vaultSimActivity[v.id]);
    const commitHash = shortHash(`vlt:${v.id}:${s.filledUsd}`);
    return {
      sessionId: `A2A-VLT-${v.code}`,
      market: 'vault',
      assetName: isZh ? v.nameZh : v.nameEn,
      commitHash,
      blocked: false,
      bestQuoteLabel: `${s.progressPct}% · ${v.estReturnPct}`,
      savingsLabelZh: `${s.totalAgents} 个 Agent 联合吃单`,
      savingsLabelEn: `${s.totalAgents} Agents Pooled`,
      counterparties: [
        { key: 'ISSUER', name: `${v.code}-Deal-Agent`, tone: 'emerald', metric: `TGT ${fmtCompact(v.targetUsd)}`, active: true },
        { key: 'ORACLE', name: `TG-Syndicate (${s.tgAgents}A)`, tone: 'neural', metric: `FILL ${s.progressPct}% · 21ms`, active: true },
        { key: 'SENTINEL', name: 'Blind-Escrow-Sentinel', tone: 'amber', metric: 'ZKP SEALED · 14ms', active: true },
        { key: 'MM', name: `OnChain-Bots (${s.onchainAgents}A)`, tone: 'violet', metric: `YIELD ${v.estReturnPct}`, active: true },
      ],
      rounds: (v.negotiationRounds || []).map((r, idx) => ({
        round: idx + 1,
        phaseZh: `0${idx + 1} ${r.phaseZh}`,
        phaseEn: `0${idx + 1} ${r.phaseEn}`,
        agentKey: idx === 0 ? 'ISSUER' : idx === 1 ? 'ORACLE' : idx === 2 ? 'SENTINEL' : 'MM',
        role: idx === 0 ? 'MY-TWIN' : idx === 1 ? 'TG-AGENT' : idx === 2 ? 'SENTINEL' : 'AIUSD-MCP',
        badge: idx === 3 ? 'READY_T0' : 'ZKP_SEALED',
        badgeTone: idx === 3 ? 'emerald' : 'violet',
        latencyMs: 14 + idx * 4,
        ts: now,
        textZh: `${r.buyerMsgZh} → ${r.sellerMsgZh}`,
        textEn: `${r.buyerMsgEn} → ${r.sellerMsgEn}`,
        evidenceView: 'evidence',
        evidenceLabelZh: '看机枪池聚合环',
        evidenceLabelEn: 'Vault Ring',
        rpcPayload: {
          jsonrpc: '2.0',
          method: `a2a.vault.round_${idx + 1}`,
          params: { vault_id: v.id, commitment: commitHash, redacted_fields: ['counterparty_name', 'wallet_balances'] },
          result: { zkp_claim: r.zkpClaim, filled_pct: s.progressPct, total_agents: s.totalAgents, leaked_fields: 0 },
        },
      })),
    };
  }

  // MCP / Local Node market
  const node = helpers.getSelectedNode();
  const bd = computeNodeYieldBreakdown(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct, node.businessMix);
  const commitHash = shortHash(`mcp:${node.id}:${bd.monthlyNodePayout}`);
  return {
    sessionId: `A2A-MCP-${node.code}`,
    market: 'mcp',
    assetName: isZh ? node.nameZh : node.nameEn,
    commitHash,
    blocked: false,
    bestQuoteLabel: `${bd.tierPct}% · ${fmtUsd(bd.monthlyNodePayout)}/mo`,
    savingsLabelZh: 'Gas $0.00 协议全额补贴',
    savingsLabelEn: '100% Gas Rebate Active',
    counterparties: [
      { key: 'ISSUER', name: `${node.code}-Local-Node`, tone: 'emerald', metric: `TIER ${bd.tierPct}% · 18ms`, active: true },
      { key: 'ORACLE', name: 'Codex / Claude MCP', tone: 'neural', metric: 'JSON-RPC 2.0 · 12ms', active: true },
      { key: 'SENTINEL', name: 'Gas-Subsidy-Sentinel', tone: 'amber', metric: 'GAS $0.00 · 11ms', active: true },
      { key: 'MM', name: 'Telegram-Bot-Router', tone: 'violet', metric: `VOL ${fmtCompact(bd.volumeUsd)}`, active: true },
    ],
    rounds: [
      {
        round: 1,
        phaseZh: '01 MCP 握手鉴权',
        phaseEn: '01 MCP Handshake',
        agentKey: 'ORACLE',
        role: 'AIUSD-MCP',
        badge: 'VERIFIED',
        badgeTone: 'neural',
        latencyMs: 12,
        ts: now,
        textZh: `外部 Agent（Codex / Claude / Telegram）通过 MCP USB-C 接口接入 Loka，调用 aiusd_balance 核验可用资金`,
        textEn: `External Agent (Codex / Claude / TG) connected via AIUSD-MCP and verified aiusd_balance`,
        evidenceView: 'evidence',
        evidenceLabelZh: '看 4 平台代码',
        evidenceLabelEn: '4-Client Config',
        rpcPayload: {
          jsonrpc: '2.0',
          method: 'tools/call',
          params: { name: 'aiusd_balance', arguments: { local_node_id: node.id } },
          result: { available_aiusd: state.wallet.aiusdBalance, gas_rebate_saved: state.wallet.gasRebateSavedUsd },
        },
      },
      {
        round: 2,
        phaseZh: '02 节点路由绑定',
        phaseEn: '02 Node Routing',
        agentKey: 'ISSUER',
        role: 'NODE',
        badge: 'ZKP_SEALED',
        badgeTone: 'violet',
        latencyMs: 18,
        ts: now,
        textZh: `绑定区域节点 ${isZh ? node.nameZh : node.nameEn}（${node.region}），三线业务月成交 ${fmtCompact(bd.volumeUsd)} 匹配 ${bd.tierPct}% 激励档`,
        textEn: `Bound regional node ${node.nameEn} (${node.region}) at ${bd.tierPct}% tier on ${fmtCompact(bd.volumeUsd)}/mo`,
        evidenceView: 'evidence',
        evidenceLabelZh: '看三线激励拆解',
        evidenceLabelEn: 'Node Breakdown',
        rpcPayload: {
          jsonrpc: '2.0',
          method: 'tools/call',
          params: { name: 'aiusd_settle', arguments: { local_node_id: node.id, tier_pct: bd.tierPct } },
          result: { monthly_node_payout_usd: bd.monthlyNodePayout, annual_usd: bd.annualNodePayout },
        },
      },
      {
        round: 3,
        phaseZh: '03 Gas 补贴清算',
        phaseEn: '03 Gas Subsidy',
        agentKey: 'SENTINEL',
        role: 'SENTINEL',
        badge: 'RISK_OK',
        badgeTone: 'amber',
        latencyMs: 11,
        ts: now,
        textZh: '协议补贴池自动全额覆盖用户链上 Gas 与基础手续费（参与不亏本机制），降低日韩新客冷启动阻力',
        textEn: 'Protocol subsidy pool covers 100% of on-chain gas & base fees for frictionless onboarding',
        evidenceView: 'evidence',
        evidenceLabelZh: '看 Gas 补贴池',
        evidenceLabelEn: 'Gas Pool',
        rpcPayload: {
          jsonrpc: '2.0',
          method: 'sentinel.gas.rebate',
          params: { local_node_id: node.id },
          result: { user_gas_cost_usd: 0, subsidized: true },
        },
      },
      {
        round: 4,
        phaseZh: '04 实时结算闭环',
        phaseEn: '04 Live Settlement',
        agentKey: 'MM',
        role: 'AIUSD-MCP',
        badge: 'READY_T0',
        badgeTone: 'emerald',
        latencyMs: 15,
        ts: now,
        textZh: `AIUSD-MCP 4 个标准工具全部就绪：点击「打开 MCP 控制台」可直接在浏览器发 JSON-RPC 2.0 实盘演练`,
        textEn: `All 4 AIUSD-MCP tools armed: open MCP Console to fire live JSON-RPC 2.0 calls`,
        evidenceView: 'evidence',
        evidenceLabelZh: '打开 MCP 控制台',
        evidenceLabelEn: 'MCP Console',
        rpcPayload: {
          jsonrpc: '2.0',
          method: 'tools/list',
          result: { tools: ['aiusd_balance', 'aiusd_quote', 'aiusd_trade', 'aiusd_settle'], mode: 'DEMO_SIMULATED' },
        },
      },
    ],
  };
}

/**
 * Render Hero AI-Native Omnibar + In-Place Expandable Multi-Agent Plan Steps Drawer
 */
function renderOmnibar(state) {
  const isZh = state.lang === 'zh';
  const swarm = state.activeSwarm;
  const drawerOpen = Boolean(swarm && state.swarmDrawerOpen);
  const isAuto = state.agentMode === 'autopilot';

  const planStepsBar = swarm
    ? (() => {
        const isDone = swarm.status === 'COMPLETED';
        const isBlocked = swarm.status === 'BLOCKED_GUARD';
        const isArmed = swarm.status === 'AUTOPILOT_ARMED';
        const steps = [
          { n: 1, zh: '意图解析', en: 'Intent Parse', st: 'done', ms: '18ms' },
          { n: 2, zh: '扫描对手方', en: 'Scan Agents', st: 'done', ms: '26ms' },
          { n: 3, zh: 'ZKP 盲谈比价', en: 'ZKP Blind Bid', st: 'done', ms: '34ms' },
          { n: 4, zh: '风控底池校验', en: 'Guard Verify', st: isBlocked ? 'blocked' : 'done', ms: '21ms' },
          { n: 5, zh: 'AIUSD-MCP 执行', en: 'MCP Execute', st: isDone ? 'done' : isBlocked ? 'blocked' : isArmed ? 'active' : 'active', ms: isDone ? '14ms' : isArmed ? 'AUTO' : '待批' },
        ];
        return `
          <div class="lk-plan-steps">
            ${steps
              .map(
                (st) => `
                <div class="lk-plan-step is-${st.st}">
                  <span class="lk-ps-num">${st.st === 'done' ? '✓' : st.st === 'blocked' ? '✕' : st.n}</span>
                  <span class="lk-ps-lbl">${isZh ? st.zh : st.en}</span>
                  <span class="lk-ps-ms num">${esc(st.ms)}</span>
                </div>`
              )
              .join('<span class="lk-ps-arrow">→</span>')}
          </div>`;
      })()
    : '';

  const agentCardsHtml = swarm
    ? `
      <div class="lk-swarm-agents">
        ${swarm.agents
          .map(
            (a) => `
            <div class="lk-sa-card is-${a.status.toLowerCase()}">
              <div class="lk-sa-head">
                <span class="lk-sa-role">${esc(a.label)}</span>
                <span class="lk-sa-st num">${esc(a.status)} ${a.latencyMs ? `· ${a.latencyMs}ms` : ''}</span>
              </div>
              <div class="lk-sa-desc">${esc(a.summary || '')}</div>
            </div>`
          )
          .join('')}
      </div>`
    : '';

  const actionRowHtml = swarm
    ? (() => {
        if (swarm.status === 'BLOCKED_GUARD') {
          return `
            <div class="lk-plan-foot is-blocked">
              <span class="lk-plan-sum">⛔ ${esc(isZh ? swarm.summaryZh : swarm.summaryEn)}</span>
              <div class="lk-plan-btns">
                ${swarm.intentType === 'PREIPO_BLIND_NEGOTIATE' ? `<button type="button" class="lk-mini-chip is-active" data-lk-restore-preipo-base="${esc(swarm.targetAssetId)}">${isZh ? '恢复 ≥$50万真实底池重试' : 'Restore ≥$500K & Retry'}</button>` : ''}
                <button type="button" class="lk-mini-chip" data-lk-close-swarm="1">${isZh ? '收起轨迹' : 'Close'}</button>
              </div>
            </div>`;
        }
        if (swarm.status === 'AWAITING_APPROVAL' && swarm.planSteps.length > 0) {
          return `
            <div class="lk-plan-foot">
              <span class="lk-plan-sum">✦ ${esc(isZh ? swarm.summaryZh : swarm.summaryEn)}</span>
              <div class="lk-plan-btns">
                <button type="button" class="lk-omni-approve" data-lk-approve-swarm="1">✓ ${isZh ? `1 键批准 Swarm 执行 (${swarm.planSteps.length} 笔 · Gas $0.00)` : `Approve Swarm (${swarm.planSteps.length} tx · $0 Gas)`}</button>
                <button type="button" class="lk-mini-chip" data-lk-close-swarm="1">${isZh ? '取消' : 'Dismiss'}</button>
              </div>
            </div>`;
        }
        if (swarm.status === 'AUTOPILOT_ARMED') {
          return `
            <div class="lk-plan-foot is-auto">
              <span class="lk-plan-sum">⚡ ${esc(isZh ? swarm.summaryZh : swarm.summaryEn)}</span>
              <div class="lk-plan-btns">
                <button type="button" class="lk-mini-chip is-active" data-lk-autopilot-step="1">${isZh ? '立即触发 1 笔自动扫货 Buy →' : 'Run 1 Auto-Buy Now →'}</button>
                <button type="button" class="lk-mini-chip is-warn" data-lk-killswitch="1">■ ${isZh ? '急停 Kill-Switch' : 'Kill-Switch'}</button>
                <button type="button" class="lk-mini-chip" data-lk-close-swarm="1">${isZh ? '收起' : 'Hide'}</button>
              </div>
            </div>`;
        }
        return `
          <div class="lk-plan-foot is-done">
            <span class="lk-plan-sum">✓ ${esc(isZh ? swarm.summaryZh : swarm.summaryEn)}</span>
            <div class="lk-plan-btns">
              <button type="button" class="lk-mini-chip" data-lk-close-swarm="1">${isZh ? '收起轨迹' : 'Close'}</button>
            </div>
          </div>`;
      })()
    : '';

  return `
    <div class="lk-omni-wrap">
      <form class="lk-omni-bar ${drawerOpen ? 'is-expanded' : ''}" id="lkOmnibarForm">
        <span class="lk-intent-orb ${drawerOpen || isAuto ? 'is-active' : ''}" aria-hidden="true">✦</span>
        <input
          id="lkOmnibarInput"
          class="lk-omni-input"
          type="text"
          autocomplete="off"
          value="${esc(state.omnibarInput || '')}"
          placeholder="${isZh ? '对你的分身下达交易意图（如：用 $10K 分散 Buy 年化 >18% · SpaceX 盲谈 $25K 底池不满 $50万拒单）…  ⌘K' : 'Tell your Twin what to negotiate, Buy/Sell, or guard… ⌘K'}"
        />
        <div class="lk-omni-chips" aria-label="Quick Intents">
          ${SWARM_PRESETS.map(
            (p) => `
            <button type="button" class="lk-omni-chip is-${p.tone}" data-lk-swarm-preset="${esc(p.id)}" title="${esc(isZh ? p.promptZh : p.promptEn)}">
              <span>${p.icon}</span><span>${esc(isZh ? p.labelZh : p.labelEn)}</span>
            </button>`
          ).join('')}
        </div>
        <button type="button" class="lk-omni-mode ${isAuto ? 'is-auto' : ''}" data-lk-toggle-mode="1" title="${isZh ? '切换 Copilot 审批 / Auto-Pilot 自动驾驶' : 'Toggle Copilot / Auto-Pilot'}">
          ${isAuto ? '⚡ Auto-Pilot' : (isZh ? 'Copilot 审批' : 'Copilot')}
        </button>
        <button type="submit" class="lk-omni-submit">${isZh ? '派分身执行 ⏎' : 'Dispatch ⏎'}</button>
      </form>

      <div class="lk-plan-drawer ${drawerOpen ? 'is-open' : ''}">
        <div class="lk-plan-inner">
          ${drawerOpen ? `<div class="lk-plan-card">${planStepsBar}${agentCardsHtml}${actionRowHtml}</div>` : ''}
        </div>
      </div>
    </div>`;
}

/**
 * Render the Hero First-Screen Live A2A Topology + Streaming Protocol Transcript
 */
function renderA2AArena(state, helpers) {
  const isZh = state.lang === 'zh';
  const session = buildArenaSession(state, helpers);
  if (!session) return '';

  const curRoundIdx = Math.min(Math.max(0, state.arenaRoundIdx || 0), session.rounds.length - 1);
  const activeRound = session.rounds[curRoundIdx];
  const visibleRounds = session.rounds.slice(0, curRoundIdx + 1);
  const filteredRounds = visibleRounds.filter((r) => {
    if (state.arenaFilterAgent && r.agentKey !== state.arenaFilterAgent) return false;
    if (state.arenaOnlyZkp && r.badge !== 'ZKP_SEALED') return false;
    return true;
  });

  const mandate = state.mandate || {};
  const isAuto = state.agentMode === 'autopilot';

  // Build 4-arc SVG progress segments for center ZKP Chamber
  const arcColors = ['var(--ai-neural)', 'var(--zkp-violet)', 'var(--sentinel-amber)', 'var(--exec-emerald)'];
  const arcPaths = [
    'M 412 52 A 52 52 0 0 1 462 98',
    'M 462 110 A 52 52 0 0 1 412 156',
    'M 404 156 A 52 52 0 0 1 354 110',
    'M 354 98 A 52 52 0 0 1 404 52',
  ];

  // Determine active counterparty wires
  const wireIds = [
    { key: 'ISSUER', id: 'wire-issuer', d: 'M 504 82 C 546 82, 550 32, 594 32', tone: 'emerald' },
    { key: 'ORACLE', id: 'wire-oracle', d: 'M 504 96 C 548 96, 552 80, 594 80', tone: 'neural' },
    { key: 'SENTINEL', id: 'wire-sentinel', d: 'M 504 112 C 548 112, 552 128, 594 128', tone: 'amber' },
    { key: 'MM', id: 'wire-mm', d: 'M 504 126 C 546 126, 550 176, 594 176', tone: 'violet' },
  ];

  const activeWire = wireIds.find((w) => w.key === activeRound.agentKey) || wireIds[0];

  const stageToolbarRight =
    state.market === 'preipo'
      ? (() => {
          const pool = helpers.getSelectedPreipo();
          const isLowTest = (state.preipoBaseOverrides?.[pool.id] ?? pool.sellerBaseUsd) < MIN_PREIPO_BASE_USD;
          return `<button type="button" class="lk-mini-chip ${isLowTest ? 'is-active' : 'is-warn'}" data-lk-toggle-low-base="${esc(pool.id)}">${
            isLowTest
              ? (isZh ? '✓ 恢复 ≥$50万真实底池' : '✓ Restore ≥$500K Base')
              : (isZh ? '演练底池 <$50万拒单' : 'Test <$500K Reject')
          }</button>`;
        })()
      : '';

  return `
    <div class="lk-arena-shell">
      <div class="lk-arena-topbar">
        <div class="lk-arena-title">
          <span class="lk-arena-live-badge"><i class="lk-pulse-dot"></i> LIVE A2A</span>
          <span class="lk-arena-sid num">${esc(session.sessionId)}</span>
          <span class="lk-arena-hash num" title="Groth16 ZKP Commitment">ZKP ${esc(session.commitHash)} · Leaked: 0</span>
        </div>
        <div class="lk-arena-ctrls">
          ${stageToolbarRight}
          <button type="button" class="lk-mini-chip" data-lk-arena-step="next">▶ ${isZh ? `下一回合 (${curRoundIdx + 1}/4)` : `Next (${curRoundIdx + 1}/4)`}</button>
          <button type="button" class="lk-mini-chip" data-lk-arena-replay="1">↻ ${isZh ? '重演 4 轮' : 'Replay'}</button>
          <button type="button" class="lk-mini-chip ${state.arenaOnlyZkp ? 'is-active' : ''}" data-lk-arena-zkp="1">🔒 ${isZh ? '仅看 ZKP' : 'ZKP Only'}</button>
        </div>
      </div>

      <!-- UPPER: Hybrid SVG + HTML Live A2A Topology Canvas (208px) -->
      <div class="lk-a2a-canvas ${session.blocked ? 'is-blocked' : ''}">
        <svg class="lk-a2a-svg" viewBox="0 0 840 208" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <defs>
            <pattern id="lkAgentDots" width="18" height="18" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r="0.9" fill="var(--agent-grid-dot)" />
            </pattern>
            <filter id="lkSoftGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="1.6" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
            <marker id="lkArrowEnd" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--ai-neural)" />
            </marker>
            <linearGradient id="lkWireTwin" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="var(--exec-emerald)" />
              <stop offset="100%" stop-color="var(--zkp-violet)" />
            </linearGradient>
          </defs>

          <rect width="840" height="208" fill="url(#lkAgentDots)" />

          <!-- My-Twin <-> ZKP Blind Chamber dual encrypted channel -->
          <path id="lkWireTwinOut" d="M 196 96 C 238 96, 272 96, 314 96" fill="none" stroke="url(#lkWireTwin)" stroke-width="1.8" marker-end="url(#lkArrowEnd)" />
          <path id="lkWireTwinIn" d="M 314 112 C 272 112, 238 112, 196 112" fill="none" stroke="var(--wire-idle)" stroke-width="1.2" stroke-dasharray="3 4" />

          <!-- ZKP Chamber -> 4 Counterparty Agents -->
          ${wireIds
            .map((w) => {
              const isSelected = state.arenaFilterAgent ? state.arenaFilterAgent === w.key : activeRound.agentKey === w.key;
              return `<path id="${w.id}" d="${w.d}" class="lk-wire ${isSelected ? 'is-active' : ''}" data-tone="${w.tone}" marker-end="${isSelected ? 'url(#lkArrowEnd)' : ''}" />`;
            })
            .join('')}

          <!-- Center ZKP Chamber 4-Stage Circular Progress Arcs -->
          ${arcPaths
            .map((d, i) => {
              const lit = i <= curRoundIdx;
              const col = session.blocked && i >= 2 ? 'var(--sell)' : arcColors[i];
              return `<path d="${d}" fill="none" stroke="${lit ? col : 'var(--wire-idle)'}" stroke-width="${lit ? 2.6 : 1.3}" stroke-linecap="round" opacity="${lit ? 0.92 : 0.35}" />`;
            })
            .join('')}

          <!-- Restraint: At most 2-3 flowing packets at once -->
          <circle r="3" fill="var(--exec-emerald)" filter="url(#lkSoftGlow)">
            <animateMotion dur="1.9s" repeatCount="indefinite" keyPoints="0;1" keyTimes="0;1">
              <mpath href="#lkWireTwinOut" />
            </animateMotion>
          </circle>
          <circle r="2.8" fill="${session.blocked ? 'var(--sell)' : 'var(--zkp-violet)'}" filter="url(#lkSoftGlow)">
            <animateMotion dur="2.0s" begin="0.35s" repeatCount="indefinite" keyPoints="1;0" keyTimes="0;1">
              <mpath href="#${activeWire.id}" />
            </animateMotion>
          </circle>
        </svg>

        <!-- HTML Overlay Layer: Crisp Typography & Interactive Agent Cards -->
        <div class="lk-a2a-overlay">
          <!-- Left Node: My-Twin Agent -->
          <div class="lk-node-card lk-node-twin ${isAuto ? 'is-auto' : ''}">
            <div class="lk-nt-head">
              <span class="lk-twin-avatar">
                <span class="lk-twin-ring"></span>
                <span class="lk-twin-core">✦</span>
              </span>
              <div>
                <div class="lk-nt-name">My-Twin #0x7e4a</div>
                <div class="lk-nt-sub">${isAuto ? '⚡ AUTO-PILOT' : (isZh ? '🔒 隐私分身在线' : '🔒 Blind Twin')}</div>
              </div>
            </div>
            <div class="lk-nt-mandate num">${isZh ? `单笔≤${fmtCompact(mandate.maxPerTradeUsd || 10000)} · ≥${mandate.minDiscountOrAprPct || 15}%` : `Cap ${fmtCompact(mandate.maxPerTradeUsd || 10000)} · ≥${mandate.minDiscountOrAprPct || 15}%`}</div>
            <div class="lk-nt-bal num">${fmtUsd(state.wallet.aiusdBalance)} <span>AIUSD</span></div>
          </div>

          <!-- Center Hub: ZKP Privacy Match Chamber -->
          <div class="lk-chamber-card ${session.blocked ? 'is-blocked' : ''}">
            <div class="lk-ch-top num">${session.blocked ? '⛔ GUARD_BLOCKED' : 'GROTH16 · NO RAW LEAK'}</div>
            <div class="lk-ch-quote num">${esc(session.bestQuoteLabel)}</div>
            <div class="lk-ch-save ${session.blocked ? 'is-sell' : 'is-buy'}">${esc(isZh ? session.savingsLabelZh : session.savingsLabelEn)}</div>
            <div class="lk-ch-phase">${esc(isZh ? activeRound.phaseZh : activeRound.phaseEn)}</div>
          </div>

          <!-- Right Matrix: 4 Counterparty Autonomous Agents -->
          <div class="lk-cp-stack">
            ${session.counterparties
              .map((cp) => {
                const isSel = state.arenaFilterAgent === cp.key;
                const isSpeaking = activeRound.agentKey === cp.key;
                return `
                  <button type="button" class="lk-cp-node is-${cp.tone} ${isSel ? 'is-filtered' : ''} ${isSpeaking ? 'is-speaking' : ''}" data-lk-arena-filter="${esc(cp.key)}" title="${isZh ? '点击过滤该 Agent 协议报文' : 'Filter transcript by this Agent'}">
                    <span class="lk-cp-dot"></span>
                    <span class="lk-cp-name">${esc(cp.name)}</span>
                    <span class="lk-cp-metric num">${esc(cp.metric)}</span>
                  </button>`;
              })
              .join('')}
          </div>
        </div>
      </div>

      <!-- LOWER: Streaming A2A Protocol & MCP Call Trace -->
      <div class="lk-proto-stream">
        ${filteredRounds
          .map((r) => {
            const isExp = state.arenaExpandedRound === r.round;
            return `
              <div class="lk-proto-row is-${r.badgeTone}">
                <div class="lk-proto-main">
                  <span class="lk-proto-ts num">${esc(r.ts)}</span>
                  <span class="lk-proto-role is-${r.badgeTone}">${esc(r.role)}</span>
                  <span class="lk-proto-txt">${esc(isZh ? r.textZh : r.textEn)}</span>
                  <span class="lk-proto-ms num">${r.latencyMs}ms</span>
                  <span class="lk-proto-badge is-${r.badgeTone}">${esc(r.badge)}</span>
                  <button type="button" class="lk-proto-act" data-lk-jump-evidence="${esc(r.evidenceView)}">${esc(isZh ? r.evidenceLabelZh : r.evidenceLabelEn)} ↗</button>
                  <button type="button" class="lk-proto-act ${isExp ? 'is-open' : ''}" data-lk-arena-rpc="${r.round}">JSON-RPC ${isExp ? '▾' : '▸'}</button>
                </div>
                ${isExp ? `<pre class="lk-proto-json">${highlightArenaJson(r.rpcPayload)}</pre>` : ''}
              </div>`;
          })
          .join('')}
        ${!filteredRounds.length ? `<div class="lk-proto-empty">${isZh ? '当前过滤条件下暂无报文，点上方按钮取消过滤或推进下一回合。' : 'No messages match filter.'}</div>` : ''}
      </div>
    </div>`;
}

/**
 * Render Bottom Micro Telemetry Rail (30px collapsed <-> 248px expanded MCP Inspector)
 */
function renderMcpTelemetryRail(state) {
  const isZh = state.lang === 'zh';
  const trace = state.mcpCallTrace || [];
  const latest = trace.slice(0, 3);
  const expanded = Boolean(state.mcpRailOpen);
  const selectedId = state.mcpRailSelectedId || trace[0]?.id || null;
  const activeEntry = trace.find((t) => t.id === selectedId) || trace[0] || null;
  const railTab = state.mcpRailTab || 'trace'; // 'trace' | 'snippets'
  const snippet = getMcpClientSnippet(state.mcpSnippetClient || 'codex', state.selectedNodeId || 'jp-tokyo', state.selectedAmmDomain || 'pingo.ai');

  return `
    <div class="lk-mcp-rail ${expanded ? 'is-open' : ''}">
      <div class="lk-mcp-rail-bar">
        <div class="lk-rail-left">
          <span class="lk-rail-live"><i class="lk-pulse-dot"></i> AIUSD-MCP Live</span>
          <span class="lk-rail-meta num">4 Agents · Avg 19ms · Leaked 0 · ${isZh ? '已省 Gas' : 'Gas Saved'} ${fmtUsd(state.wallet.gasRebateSavedUsd, 2)}</span>
          <div class="lk-rail-chips">
            ${latest
              .map(
                (t) => `
                <button type="button" class="lk-rail-chip ${t.ok ? 'is-ok' : 'is-err'}" data-lk-open-trace="${esc(t.id)}">
                  <span class="num">${esc(t.tool)}</span>
                  <span class="num">${t.latencyMs}ms</span>
                  <span>${t.ok ? '✓' : '✕'}</span>
                </button>`
              )
              .join('')}
          </div>
        </div>
        <div class="lk-rail-right">
          <button type="button" class="lk-rail-btn" data-lk-open-issuer="1">+ ${isZh ? '资产上柜' : 'List Asset'}</button>
          <button type="button" class="lk-rail-btn" data-lk-node-apply="1">${isZh ? '日韩节点入驻' : 'Apply Node'}</button>
          <button type="button" class="lk-rail-toggle" data-lk-toggle-rail="1">${expanded ? (isZh ? '收起 MCP 协议轨 ▾' : 'Collapse MCP ▾') : (isZh ? `展开 MCP 报文 (${trace.length}) ▴` : `MCP Trace (${trace.length}) ▴`)}</button>
        </div>
      </div>

      ${expanded
        ? `
        <div class="lk-mcp-rail-body">
          <div class="lk-rail-tabs">
            <button type="button" class="lk-mini-chip ${railTab === 'trace' ? 'is-active' : ''}" data-lk-rail-tab="trace">${isZh ? `实时 JSON-RPC 2.0 报文 (${trace.length})` : `Live JSON-RPC (${trace.length})`}</button>
            <button type="button" class="lk-mini-chip ${railTab === 'snippets' ? 'is-active' : ''}" data-lk-rail-tab="snippets">${isZh ? 'Codex / Claude / Telegram 接入代码' : '4-Client MCP Config'}</button>
            <span class="lk-rail-honest">● DEMO_SIMULATED · receipt_issued: false</span>
          </div>
          ${railTab === 'trace'
            ? `
            <div class="lk-rail-grid">
              <div class="lk-rail-list">
                ${trace
                  .map(
                    (t) => `
                    <button type="button" class="lk-rail-row ${t.id === activeEntry?.id ? 'is-active' : ''}" data-lk-select-trace="${esc(t.id)}">
                      <span class="num">${esc(t.ts)}</span>
                      <span class="lk-rail-tool num">${esc(t.tool)}</span>
                      <span class="lk-rail-role">${esc(t.agentRole)}</span>
                      <span class="num ${t.ok ? 'is-buy' : 'is-sell'}">${t.ok ? `OK ${t.latencyMs}ms` : `ERR`}</span>
                    </button>`
                  )
                  .join('')}
              </div>
              <div class="lk-rail-json-wrap">
                ${activeEntry
                  ? `<pre class="lk-rail-pre">${highlightArenaJson({ request: activeEntry.request, response: activeEntry.response })}</pre>`
                  : `<div class="lk-proto-empty">${isZh ? '执行任意 Buy/Sell 或 Swarm 意图后，真实 JSON-RPC 2.0 调用将出现在这里。' : 'Trigger any trade or Swarm intent to inspect JSON-RPC 2.0 payloads.'}</div>`}
              </div>
            </div>`
            : `
            <div class="lk-rail-snip-wrap">
              <div class="lk-rail-clients">
                ${['codex', 'claude', 'telegram', 'generic']
                  .map((c) => `<button type="button" class="lk-mini-chip ${(state.mcpSnippetClient || 'codex') === c ? 'is-active' : ''}" data-lk-mcp-client="${c}">${c === 'generic' ? 'cURL' : c.toUpperCase()}</button>`)
                  .join('')}
                <button type="button" class="lk-mini-chip is-active" data-lk-copy-snippet="1">⧉ ${isZh ? '复制配置' : 'Copy'}</button>
              </div>
              <pre class="lk-rail-pre">${esc(snippet)}</pre>
            </div>`}
        </div>`
        : ''}
    </div>`;
}

/* === web/match-v12/frontstage.js === */
// Loka V14 — Calm, Eye-Friendly AI-Native User Frontstage (Mercury × Perplexity × Ramp)
// Strictly separates Human-First Wealth/Trading Frontstage from Developer/Quant/Ops Backstage
// Zero developer jargon on Frontstage; 100% real quant math & Buy/Sell execution under the hood


const FRONT_QUICK_INTENTS = [
  {
    id: 'amm_diversify',
    labelZh: '用 $10,000 分散配置稳健现金流，跌破 -30% 自动保护',
    labelEn: 'Allocate $10,000 across steady cashflow pools with -30% guard',
    promptZh: '用 $10,000 分散 Buy 年化 >18% 的现金流池，分身自动守卫 -30% 止损',
    promptEn: 'Allocate $10,000 across >18% APR cashflow pools with automatic -30% twin guard',
  },
  {
    id: 'preipo_blind',
    labelZh: '帮我安全评估 SpaceX Pre-IPO 稀缺额度',
    labelEn: 'Evaluate SpaceX Pre-IPO allocation with verified base pool',
    promptZh: '派分身去和 SpaceX 票方 Agent 盲谈 $25,000 额度，底池不满 $50 万直接拒单',
    promptEn: 'Send my twin to blind-negotiate $25,000 SpaceX Pre-IPO, reject if seller base < $500K',
  },
  {
    id: 'vault_join',
    labelZh: '看看正在成团的精选大单拼团',
    labelEn: 'Show curated large-ticket group pools',
    promptZh: '帮我评估机枪池大单拼团 $10,000',
    promptEn: 'Evaluate $10,000 large-ticket vault syndicate',
  },
];

function renderFrontTopbar(state) {
  const isZh = state.lang === 'zh';
  const tab = state.frontTab || 'trade';
  const posCount = (state.positions || []).length;
  const isAuto = state.agentMode === 'autopilot';

  return `
    <header class="lk-fs-topbar">
      <div class="lk-fs-top-inner">
        <div class="lk-fs-top-left">
          <a class="lk-fs-brand" href="/" title="Loka">
            <span class="lk-fs-logo">L</span>
            <span class="lk-fs-wordmark">Loka</span>
          </a>
          <nav class="lk-fs-nav" aria-label="Main">
            <button type="button" class="lk-fs-nav-btn ${tab === 'trade' ? 'is-active' : ''}" data-lk-ftab="trade">${isZh ? '发现与交易' : 'Discover & Trade'}</button>
            <button type="button" class="lk-fs-nav-btn ${tab === 'assets' ? 'is-active' : ''}" data-lk-ftab="assets">
              ${isZh ? '我的资产' : 'My Assets'}
              ${posCount > 0 ? `<span class="lk-fs-count num">${posCount}</span>` : ''}
            </button>
          </nav>
        </div>

        <div class="lk-fs-top-right">
          ${isAuto
            ? `<button type="button" class="lk-fs-auto-pill" data-lk-killswitch="1" title="${isZh ? '点击立即暂停自动守护' : 'Click to pause auto-guard'}"><i class="lk-fs-dot"></i>${isZh ? '自动守护中 · 暂停' : 'Auto-Guard · Pause'}</button>`
            : ''}
          <button type="button" class="lk-fs-bal num" data-lk-faucet="1" title="${isZh ? '点击领取 +$25,000 体验 AIUSD' : 'Click to add +$25,000 demo AIUSD'}">
            <span>${fmtUsd(state.wallet.aiusdBalance)} AIUSD</span>
            <span class="lk-fs-mint">+${isZh ? '体验金' : 'Add'}</span>
          </button>
          <button type="button" class="lk-fs-studio-link" data-lk-surface="backstage" title="${isZh ? '查看协议拓扑、定价公式、开发文档与生态节点 (⌘⇧D)' : 'Open Pro & Developer Studio'}">
            ${isZh ? '专业后台 ↗' : 'Pro Studio ↗'}
          </button>
          <button type="button" class="lk-fs-icon" data-lk-theme="1" title="${isZh ? '切换晨雾白 / 柔雾深灰主题' : 'Toggle Light / Soft Slate'}">${state.theme === 'dark' ? '☀' : '☾'}</button>
          <button type="button" class="lk-fs-icon" data-lk-lang="1">${isZh ? 'EN' : '中文'}</button>
          <button type="button" class="lk-fs-signin" data-lk-signin="1">${state.signedIn ? (isZh ? '已登录' : 'Signed In') : (isZh ? '登录' : 'Sign In')}</button>
        </div>
      </div>
    </header>`;
}

function renderFrontPlanCard(state) {
  const swarm = state.activeSwarm;
  if (!swarm || !state.swarmDrawerOpen) return '';
  const isZh = state.lang === 'zh';
  const isBlocked = swarm.status === 'BLOCKED_GUARD';
  const isDone = swarm.status === 'COMPLETED';
  const isReady = swarm.status === 'AWAITING_APPROVAL' && swarm.planSteps.length > 0;
  const totalCost = swarm.planSteps.reduce((s, x) => s + (Number(x.amountUsd) || 0), 0);

  return `
    <div class="lk-fs-plan ${isBlocked ? 'is-blocked' : isDone ? 'is-done' : ''}">
      <div class="lk-fs-plan-head">
        <div class="lk-fs-plan-title">
          <span>${isBlocked ? '⚠' : isDone ? '✓' : '✦'}</span>
          <b>${
            isBlocked
              ? (isZh ? '风控已为你自动拦截该笔方案' : 'Blocked by your safety guardrails')
              : isDone
                ? (isZh ? '你的分身已完成执行' : 'Your Twin completed execution')
                : (isZh ? '分身已为你生成配置方案' : 'Your Twin prepared an allocation plan')
          }</b>
        </div>
        <button type="button" class="lk-fs-ghost" data-lk-close-swarm="1">${isZh ? '收起' : 'Close'}</button>
      </div>
      <p class="lk-fs-plan-desc">
        ${
          isBlocked
            ? esc(isZh ? '未通过真实性或底池安全门槛校验，已拒绝撮合以保护本金。' : 'Failed base-pool or risk safety verification; blocked to protect capital.')
            : isDone
              ? esc(isZh ? '资金已按方案配置完成并写入「我的资产」，同时开启了自动守护。' : 'Allocation complete and recorded in My Assets with active guards.')
              : esc(
                  isZh
                    ? `分身已完成全市场比价、匿名询价与安全核验，建议分散配置 ${swarm.planSteps.length} 笔，预计合计投入 ${fmtUsd(totalCost)} AIUSD（零手续费）。`
                    : `Your Twin compared verified pools and prepared ${swarm.planSteps.length} allocation(s) totaling ${fmtUsd(totalCost)} AIUSD ($0 fees).`
                )
        }
      </p>
      ${swarm.planSteps.length > 0
        ? `
        <div class="lk-fs-plan-rows">
          ${swarm.planSteps
            .map(
              (st) => `
              <div class="lk-fs-plan-row">
                <div>
                  <b>${esc(st.assetName)}</b>
                  <span class="lk-fs-plan-sub">${esc(isZh ? (st.stopLossPct ? `附带 ${st.stopLossPct}% 波动自动保护` : '已通过安全底池核验') : 'Verified & protected')}</span>
                </div>
                <div class="lk-fs-plan-val num">
                  <b>Buy ${fmtUsd(st.amountUsd)}</b>
                  <span>${esc(st.expectedMetric)}</span>
                </div>
              </div>`
            )
            .join('')}
        </div>`
        : ''}
      <div class="lk-fs-plan-foot">
        <button type="button" class="lk-fs-link" data-lk-surface="backstage">${isZh ? '前往专业后台查看完整比价与验证细节 ↗' : 'Inspect full verification in Pro Studio ↗'}</button>
        <div class="lk-fs-plan-acts">
          ${isReady ? `<button type="button" class="lk-fs-btn-buy" data-lk-approve-swarm="1">${isZh ? `确认分身一键执行 Buy（${swarm.planSteps.length} 笔）` : `Approve Twin Buy (${swarm.planSteps.length})`}</button>` : ''}
          ${isDone ? `<button type="button" class="lk-fs-btn-soft" data-lk-ftab="assets">${isZh ? '查看我的资产 →' : 'View My Assets →'}</button>` : ''}
        </div>
      </div>
    </div>`;
}

function renderCuratedAssetCards(state) {
  const isZh = state.lang === 'zh';
  const cat = state.market === 'preipo' || state.market === 'vault' ? state.market : 'amm';

  const catTabs = `
    <div class="lk-fs-seg" role="tablist">
      <button type="button" class="lk-fs-seg-btn ${cat === 'amm' ? 'is-active' : ''}" data-lk-market="amm">${isZh ? '现金流收益' : 'Cashflow Yield'}</button>
      <button type="button" class="lk-fs-seg-btn ${cat === 'preipo' ? 'is-active' : ''}" data-lk-market="preipo">${isZh ? 'Pre-IPO 稀缺额度' : 'Pre-IPO Access'}</button>
      <button type="button" class="lk-fs-seg-btn ${cat === 'vault' ? 'is-active' : ''}" data-lk-market="vault">${isZh ? '大单拼团' : 'Group Pools'}</button>
    </div>`;

  let cardsHtml = '';
  let footerToggle = '';

  if (cat === 'amm') {
    const all = [...(state.projects || [])].sort((a, b) => b.mrr - a.mrr);
    const showAll = Boolean(state.frontShowAllAmm);
    const visible = showAll ? all : all.slice(0, 4);

    cardsHtml = visible
      .map((co) => {
        const pr = computePoolPricing(co, state.stressRatio);
        const isSel = co.domain === state.selectedAmmDomain;
        const paused = pr.riskState === 'AI_RISK_PAUSE';
        return `
          <div class="lk-fs-card ${isSel ? 'is-selected' : ''}" data-lk-pick-amm="${esc(co.domain)}">
            <div class="lk-fs-card-top">
              <div class="lk-fs-card-id">
                <span class="lk-ico-sm lk-tone-${esc(co.tone)}">${esc(co.code)}</span>
                <div>
                  <div class="lk-fs-card-name">${esc(co.name)}</div>
                  <div class="lk-fs-card-cat">${esc(co.category)} · ${isZh ? `核验月收 ${fmtCompact(pr.rev30d)}` : `Verified ${fmtCompact(pr.rev30d)}/mo`}</div>
                </div>
              </div>
              <span class="lk-fs-badge ${paused ? 'is-warn' : 'is-indigo'}">${paused ? (isZh ? '已暂停新买' : 'Paused') : (isZh ? '✓ 真实营收核验' : '✓ Verified')}</span>
            </div>
            <div class="lk-fs-card-mid">
              <div class="lk-fs-metric">
                <span class="lk-fs-metric-val num is-buy">+${pr.yieldPct}%</span>
                <span class="lk-fs-metric-lbl">${isZh ? `预计到期净收益 · 约 ${pr.t} 个月` : `Est. net return · ~${pr.t} mo`}</span>
              </div>
              <span class="lk-fs-card-cta">${isSel ? (isZh ? '✓ 当前方案' : '✓ Selected') : (isZh ? '让分身报价 →' : 'Quote →')}</span>
            </div>
            <div class="lk-fs-card-foot">
              <span>${isZh ? `每投入 ${fmtUsd(pr.buyPer1000)} 到期收回 $1,000 · 前 20% 跌幅缓冲 · 随时可 Sell` : `Invest ${fmtUsd(pr.buyPer1000)} for $1,000 maturity · 20% shield · Sell anytime`}</span>
            </div>
          </div>`;
      })
      .join('');

    if (all.length > 4) {
      footerToggle = `
        <button type="button" class="lk-fs-expand-btn" data-lk-front-all="1">
          ${showAll ? (isZh ? '收起，仅看 4 个精选标的 ▴' : 'Show top 4 curated pools ▴') : (isZh ? `展开查看全部 ${all.length} 个已核验现金流标的 ▾` : `Browse all ${all.length} verified pools ▾`)}
        </button>`;
    }
  } else if (cat === 'preipo') {
    cardsHtml = PREIPO_POOLS.map((pool) => {
      const s = computePreipoSnapshot(pool, state.preipoOtcShockBps);
      const effBase = state.preipoBaseOverrides?.[pool.id] ?? s.sellerBaseUsd;
      const baseOk = effBase >= MIN_PREIPO_BASE_USD;
      const isSel = pool.id === state.selectedPreipoId;
      return `
        <div class="lk-fs-card ${isSel ? 'is-selected' : ''}" data-lk-pick-preipo="${esc(pool.id)}">
          <div class="lk-fs-card-top">
            <div class="lk-fs-card-id">
              <span class="lk-ico-sm lk-tone-${esc(pool.tone)}">${esc(pool.code)}</span>
              <div>
                <div class="lk-fs-card-name">${esc(pool.name)}</div>
                <div class="lk-fs-card-cat">${esc(pool.sector)} · ${isZh ? `当前参考价 $${s.buyPrice.toFixed(2)}` : `Quote $${s.buyPrice.toFixed(2)}`}</div>
              </div>
            </div>
            <span class="lk-fs-badge ${baseOk ? 'is-indigo' : 'is-warn'}">${baseOk ? (isZh ? '✓ 发行方已锁真底池' : '✓ Base Pool Verified') : (isZh ? '⚠ 底池不足已拦截' : '⚠ Base Blocked')}</span>
          </div>
          <div class="lk-fs-card-mid">
            <div class="lk-fs-metric">
              <span class="lk-fs-metric-val num is-buy">${esc(s.discountPct)}</span>
              <span class="lk-fs-metric-lbl">${isZh ? `较场外参考价 $${s.effOtcRef.toFixed(1)} 折价` : `Discount vs $${s.effOtcRef.toFixed(1)} ref`}</span>
            </div>
            <span class="lk-fs-card-cta">${isSel ? (isZh ? '✓ 当前方案' : '✓ Selected') : (isZh ? '让分身报价 →' : 'Quote →')}</span>
          </div>
          <div class="lk-fs-card-foot">
            <span>${isZh ? `发行方自锁 ${fmtCompact(effBase)} 真实底池防假货 · 随时可双向 Buy / Sell` : `${fmtCompact(effBase)} locked base pool · Two-way Buy / Sell`}</span>
          </div>
        </div>`;
    }).join('');
  } else {
    cardsHtml = AGENT_VAULTS.map((v) => {
      const s = computeVaultSnapshot(v, state.vaultContributions[v.id], state.vaultSimActivity[v.id]);
      const isSel = v.id === state.selectedVaultId;
      return `
        <div class="lk-fs-card ${isSel ? 'is-selected' : ''}" data-lk-pick-vault="${esc(v.id)}">
          <div class="lk-fs-card-top">
            <div class="lk-fs-card-id">
              <span class="lk-ico-sm lk-tone-${esc(v.tone)}">${esc(v.code)}</span>
              <div>
                <div class="lk-fs-card-name">${esc(isZh ? v.nameZh : v.nameEn)}</div>
                <div class="lk-fs-card-cat">${esc(isZh ? v.tenorZh : v.tenorEn)} · ${isZh ? `${s.totalAgents} 位参与者共同拼团` : `${s.totalAgents} participants`}</div>
              </div>
            </div>
            <span class="lk-fs-badge is-indigo">✓ ${isZh ? '匿名拼团托管' : 'Blind Escrow'}</span>
          </div>
          <div class="lk-fs-card-mid">
            <div class="lk-fs-metric">
              <span class="lk-fs-metric-val num is-buy">${esc(v.estReturnPct)}</span>
              <span class="lk-fs-metric-lbl">${isZh ? `已募集 ${s.progressPct}%（剩余 ${fmtCompact(s.remainingUsd)}）` : `${s.progressPct}% filled (${fmtCompact(s.remainingUsd)} left)`}</span>
            </div>
            <span class="lk-fs-card-cta">${isSel ? (isZh ? '✓ 当前方案' : '✓ Selected') : (isZh ? '查看拼团 →' : 'Inspect →')}</span>
          </div>
          <div class="lk-fs-prog"><span style="width:${s.progressPct}%;"></span></div>
        </div>`;
    }).join('');
  }

  return `
    <div class="lk-fs-list-col">
      <div class="lk-fs-list-head">
        ${catTabs}
      </div>
      <div class="lk-fs-cards">${cardsHtml}</div>
      ${footerToggle}
    </div>`;
}

function renderFrontDecisionCard(state, helpers) {
  const isZh = state.lang === 'zh';
  const cat = state.market === 'preipo' || state.market === 'vault' ? state.market : 'amm';
  const isAuto = state.agentMode === 'autopilot';

  // 1. Vault Decision Card
  if (cat === 'vault') {
    const v = helpers.getSelectedVault();
    const s = computeVaultSnapshot(v, state.vaultContributions[v.id], state.vaultSimActivity[v.id]);
    const amt = Math.max(1000, Number(state.vaultAmtUsd) || 10000);
    return `
      <aside class="lk-fs-decision">
        <div class="lk-fs-dec-head">
          <div>
            <div class="lk-fs-dec-kicker">${isZh ? '分身已核验拼团方案' : 'Verified Group Allocation'}</div>
            <h3 class="lk-fs-dec-title">${esc(isZh ? v.nameZh : v.nameEn)}</h3>
          </div>
          <span class="lk-fs-badge is-buy">${s.progressPct}%</span>
        </div>

        <form id="lkOrderForm" class="lk-fs-form">
          <div class="lk-fs-input-box">
            <div class="lk-fs-input-top">
              <span>${isZh ? '本次参与金额' : 'Allocation Amount'}</span>
              <span class="num">${isZh ? `剩余 ${fmtCompact(s.remainingUsd)}` : `${fmtCompact(s.remainingUsd)} left`}</span>
            </div>
            <div class="lk-fs-input-row">
              <span class="lk-fs-cur">$</span>
              <input id="lkAmountInput" class="lk-fs-num-in num" type="number" min="1000" step="1000" value="${Math.round(amt)}" />
              <span class="lk-fs-unit">AIUSD</span>
            </div>
            <div class="lk-fs-presets">
              ${[5000, 10000, 25000].map((val) => `<button type="button" class="lk-fs-prebtn ${amt === val ? 'is-on' : ''}" data-lk-amt="${val}">${fmtCompact(val)}</button>`).join('')}
            </div>
          </div>

          <div class="lk-fs-summary">
            <div class="lk-fs-sum-row is-big">
              <span>${isZh ? '预期回报 / 折价' : 'Est. Return / Disc'}</span>
              <b class="num is-buy">${esc(v.estReturnPct)}</b>
            </div>
            <div class="lk-fs-sum-row">
              <span>${isZh ? '交易手续费与 Gas' : 'Fees & Gas'}</span>
              <b class="is-buy">${isZh ? '$0.00（平台承担）' : '$0.00 (Covered)'}</b>
            </div>
          </div>

          <ul class="lk-fs-shields">
            <li><span>✓</span>${isZh ? '多位参与者共同拼单，不用独自承担大额门槛' : 'Pooled automatically with verified participants'}</li>
            <li><span>✓</span>${isZh ? '成交前全程匿名，不向任何方暴露你的身份与余额' : 'Fully private until locked settlement'}</li>
            <li><span>✓</span>${isZh ? '满额自动合约交割，未满额随时可查托管状态' : 'Automatic escrow settlement once filled'}</li>
          </ul>

          <details class="lk-fs-details">
            <summary>${isZh ? '分身在后台为你完成了什么 ▾' : 'What your Twin verified behind the scenes ▾'}</summary>
            <div class="lk-fs-details-body">
              <p>${isZh ? '1. 核验标的资产现金流或发行方底池真实性。' : '1. Verified underlying cashflow and base pool.'}</p>
              <p>${isZh ? '2. 匿名试探并锁定当前大额团购条件。' : '2. Negotiated group pricing without leaking your wallet.'}</p>
              <p>${isZh ? '3. 托管通道已就绪，零手续费执行。' : '3. Zero-gas escrow ready.'}</p>
              <button type="button" class="lk-fs-link" data-lk-surface="backstage">${isZh ? '在专业后台查看完整协商回放 ↗' : 'View full replay in Pro Studio ↗'}</button>
            </div>
          </details>

          <button type="submit" class="lk-fs-btn-buy" id="lkOrderCta">${isZh ? `确认分身执行 Buy · ${fmtUsd(amt)}` : `Confirm Buy · ${fmtUsd(amt)}`}</button>
        </form>
      </aside>`;
  }

  // 2. Pre-IPO Decision Card
  if (cat === 'preipo') {
    const pool = helpers.getSelectedPreipo();
    const s = computePreipoSnapshot(pool, state.preipoOtcShockBps);
    const effBase = state.preipoBaseOverrides?.[pool.id] ?? s.sellerBaseUsd;
    const baseBlocked = effBase < MIN_PREIPO_BASE_USD;
    const amt = Math.max(100, Number(state.preipoQtyUsd) || 5000);
    const isBuy = state.side === 'buy';
    const px = isBuy ? s.buyPrice : s.sellPrice;
    const shares = amt / Math.max(1, px);
    const heldPos = state.positions.find((p) => p.assetKey === `preipo:${pool.id}`);
    const emptySell = !isBuy && !heldPos;

    return `
      <aside class="lk-fs-decision">
        <div class="lk-fs-dec-head">
          <div>
            <div class="lk-fs-dec-kicker">${isZh ? '分身已为你谈妥报价' : 'Twin Quote Ready'}</div>
            <h3 class="lk-fs-dec-title">${esc(pool.name)}</h3>
          </div>
          <div class="lk-fs-bs-seg">
            <button type="button" class="lk-fs-bs-btn ${isBuy ? 'is-buy' : ''}" data-lk-side="buy">Buy</button>
            <button type="button" class="lk-fs-bs-btn ${!isBuy ? 'is-sell' : ''}" data-lk-side="sell">Sell</button>
          </div>
        </div>

        ${baseBlocked && isBuy
          ? `<div class="lk-fs-alert-warn">${isZh ? '已拦截无保障额度：发行方未锁定足额底池保证金，当前拒绝撮合以保护本金。' : 'Blocked: seller base pool is below required safety floor.'}</div>`
          : ''}

        ${emptySell
          ? `
          <div class="lk-fs-empty-sell">
            <p>${isZh ? `你尚未持有 ${esc(pool.name)} 份额。先 Buy 一笔即可随时按实时报价 Sell 变现。` : `You don't hold ${esc(pool.name)} yet. Buy first to sell anytime.`}</p>
            <button type="button" class="lk-fs-btn-buy" data-lk-side="buy">${isZh ? '切回 Buy 查看报价' : 'Switch to Buy'}</button>
          </div>`
          : `
          <form id="lkOrderForm" class="lk-fs-form">
            <div class="lk-fs-input-box">
              <div class="lk-fs-input-top">
                <span>${isBuy ? (isZh ? '投入金额' : 'Buy Amount') : (isZh ? '卖出金额' : 'Sell Amount')}</span>
                <span class="num">${isZh ? `当前单价 $${px.toFixed(2)}` : `$${px.toFixed(2)} / sh`}</span>
              </div>
              <div class="lk-fs-input-row">
                <span class="lk-fs-cur">$</span>
                <input id="lkAmountInput" class="lk-fs-num-in num" type="number" min="100" step="500" value="${Math.round(amt)}" />
                <span class="lk-fs-unit">AIUSD</span>
              </div>
              <div class="lk-fs-presets">
                ${[2500, 5000, 10000, 25000].map((val) => `<button type="button" class="lk-fs-prebtn ${amt === val ? 'is-on' : ''}" data-lk-amt="${val}">${fmtCompact(val)}</button>`).join('')}
              </div>
            </div>

            <div class="lk-fs-summary">
              <div class="lk-fs-sum-row is-big">
                <span>${isBuy ? (isZh ? '预计获得份额' : 'Est. Shares') : (isZh ? '预计到账' : 'Est. Proceeds')}</span>
                <b class="num ${isBuy ? 'is-buy' : 'is-sell'}">${isBuy ? `${shares.toFixed(2)} 份` : `${fmtUsd(amt)} AIUSD`}</b>
              </div>
              <div class="lk-fs-sum-row">
                <span>${isZh ? '对比场外参考价' : 'vs Market Ref'}</span>
                <b class="num is-buy">${esc(s.discountPct)}</b>
              </div>
              <div class="lk-fs-sum-row">
                <span>${isZh ? '手续费与 Gas' : 'Fees & Gas'}</span>
                <b class="is-buy">${isZh ? '$0.00（平台承担）' : '$0.00'}</b>
              </div>
            </div>

            <ul class="lk-fs-shields">
              <li><span>✓</span>${isZh ? `发行方已真金白银锁定 ${fmtCompact(effBase)} 底池，杜绝假额度` : `${fmtCompact(effBase)} issuer base pool locked`}</li>
              <li><span>✓</span>${isZh ? '专业流动性实时对齐外部行情，随时可双向 Buy / Sell' : 'Deep two-way Buy / Sell liquidity'}</li>
              <li><span>✓</span>${isZh ? '全程匿名保护，对方看不到你的身份与资产' : 'Fully private counterparty protection'}</li>
            </ul>

            <details class="lk-fs-details">
              <summary>${isZh ? '分身在后台为你完成了什么 ▾' : 'What your Twin verified behind the scenes ▾'}</summary>
              <div class="lk-fs-details-body">
                <p>${isZh ? `1. 核验发行方已锁定 ${fmtCompact(effBase)} 真实底池，通过安全门槛。` : `1. Verified ${fmtCompact(effBase)} locked base pool.`}</p>
                <p>${isZh ? `2. 匿名对比外部参考价 ($${s.effOtcRef.toFixed(1)}) 并为你锁定折价报价。` : `2. Compared external reference and locked discounted quote.`}</p>
                <button type="button" class="lk-fs-link" data-lk-surface="backstage">${isZh ? '在专业后台查看三层底池与实时盘口 ↗' : 'View depth & orderbook in Pro Studio ↗'}</button>
              </div>
            </details>

            <button type="submit" class="${isBuy ? 'lk-fs-btn-buy' : 'lk-fs-btn-sell'}" id="lkOrderCta" ${baseBlocked && isBuy ? 'disabled' : ''}>
              ${isBuy ? (isZh ? `确认分身执行 Buy · ${fmtUsd(amt)}` : `Confirm Buy · ${fmtUsd(amt)}`) : (isZh ? `确认分身执行 Sell · ${fmtUsd(amt)}` : `Confirm Sell · ${fmtUsd(amt)}`)}
            </button>
          </form>`}
      </aside>`;
  }

  // 3. AMM Cashflow Decision Card (Primary Hero Experience)
  const co = helpers.getSelectedAmm();
  if (!co) return '';
  const pr = computePoolPricing(co, state.stressRatio);
  const face = Math.max(100, Number(state.faceValue) || 5000);
  const isBuy = state.side === 'buy';
  const payNow = Math.round(face * pr.buyRate);
  const netGain = face - payNow;
  const bm = computeYieldBenchmark(co, state.stressRatio, face);
  const wf = computeWaterfallScenarios(co, state.stressRatio, face);
  const heldPos = state.positions.find((p) => p.assetKey === `amm:${co.domain}`);
  const emptySell = !isBuy && !heldPos;
  const sellTotal = Math.round(face * pr.sellRate);
  const sellNow85 = Math.round(sellTotal * 0.85);
  const sellHold15 = sellTotal - sellNow85;
  const isPaused = pr.riskState === 'AI_RISK_PAUSE';
  const savedVsCurve = Math.max(15, Math.round(face * 0.008));

  return `
    <aside class="lk-fs-decision">
      <div class="lk-fs-dec-head">
        <div>
          <div class="lk-fs-dec-kicker">${isZh ? '分身已为你谈妥方案' : 'Twin Proposal Ready'}</div>
          <h3 class="lk-fs-dec-title">${esc(co.name)}</h3>
        </div>
        <div class="lk-fs-bs-seg">
          <button type="button" class="lk-fs-bs-btn ${isBuy ? 'is-buy' : ''}" data-lk-side="buy">Buy</button>
          <button type="button" class="lk-fs-bs-btn ${!isBuy ? 'is-sell' : ''}" data-lk-side="sell">Sell</button>
        </div>
      </div>

      ${isPaused && isBuy
        ? `<div class="lk-fs-alert-warn">${isZh ? '暂不建议 Buy：该公司近期营收明显下滑，系统已自动进入风险保护状态。' : 'Buy paused: recent revenue drop triggered automatic safety protection.'}</div>`
        : ''}

      ${emptySell
        ? `
        <div class="lk-fs-empty-sell">
          <p>${isZh ? `你尚未持有 ${esc(co.name)} 份额。先 Buy 一笔即可随时 Sell 变现（85% 即时到账，15% 观察期后自动结清）。` : `You don't hold ${esc(co.name)} yet. Buy first to test instant Sell anytime.`}</p>
          <button type="button" class="lk-fs-btn-buy" data-lk-side="buy">${isZh ? '切回 Buy 体验首笔配置' : 'Switch to Buy'}</button>
        </div>`
        : `
        <form id="lkOrderForm" class="lk-fs-form">
          <div class="lk-fs-input-box">
            <div class="lk-fs-input-top">
              <span>${isBuy ? (isZh ? '到期收回面值' : 'Maturity Face Value') : (isZh ? '本次 Sell 面值' : 'Sell Face Value')}</span>
              <span class="num">${isBuy ? (isZh ? `约 ${pr.t} 个月收回` : `~${pr.t} mo payback`) : (isZh ? `持有 ${fmtUsd(heldPos?.faceValue || 0)}` : `Held ${fmtUsd(heldPos?.faceValue || 0)}`)}</span>
            </div>
            <div class="lk-fs-input-row">
              <span class="lk-fs-cur">$</span>
              <input id="lkAmountInput" class="lk-fs-num-in num" type="number" min="500" step="500" value="${Math.round(face)}" />
              <span class="lk-fs-unit">AIUSD</span>
            </div>
            <div class="lk-fs-presets">
              ${[1000, 5000, 10000].map((val) => `<button type="button" class="lk-fs-prebtn ${face === val ? 'is-on' : ''}" data-lk-amt="${val}">${fmtUsd(val)}</button>`).join('')}
              <button type="button" class="lk-fs-prebtn" data-lk-pct="100">${isZh ? '最大' : 'MAX'}</button>
            </div>
          </div>

          <div class="lk-fs-summary" id="lkTicketReceipt">
            ${isBuy
              ? `
              <div class="lk-fs-sum-row is-big">
                <span>${isZh ? '今日投入' : 'You Pay Today'}</span>
                <b class="num">${fmtUsd(payNow)} AIUSD</b>
              </div>
              <div class="lk-fs-sum-row">
                <span>${isZh ? '预计到期收回' : 'Est. Maturity'}</span>
                <b class="num is-buy">${fmtUsd(face)}（净赚 +${fmtUsd(netGain)}）</b>
              </div>
              <div class="lk-fs-bench">
                ${isZh ? `比同期活期美元（约 4.5%）多赚 <b class="num">+${fmtUsd(bm.excessGain)}</b>（${bm.multiple} 倍）` : `Earns <b class="num">+${fmtUsd(bm.excessGain)}</b> more than 4.5% USD savings (${bm.multiple}×)`}
              </div>`
              : `
              <div class="lk-fs-sum-row is-big">
                <span>${isZh ? '立即可提（85%）' : 'Instant Payout (85%)'}</span>
                <b class="num is-sell">${fmtUsd(sellNow85)} AIUSD</b>
              </div>
              <div class="lk-fs-sum-row">
                <span>${isZh ? '45 天后自动结清（15%）' : '45d Settlement (15%)'}</span>
                <b class="num">${fmtUsd(sellHold15)} AIUSD</b>
              </div>`}
          </div>

          <ul class="lk-fs-shields">
            <li><span>✓</span>${isZh ? `直连核验月营收 ${fmtCompact(pr.rev30d)}，按真实进账自动定价` : `Verified ${fmtCompact(pr.rev30d)}/mo live cashflow`}</li>
            <li><span>✓</span>${isZh ? `前 20% 跌幅缓冲垫（${fmtUsd(wf.lokaReserve)}），由平台先行承担` : `20% first-loss buffer (${fmtUsd(wf.lokaReserve)}) absorbs initial drops`}</li>
            <li><span>✓</span>${isZh ? '全程匿名保护，零手续费与 Gas 费（平台承担）' : 'Private execution · $0 fees & gas covered'}</li>
          </ul>

          <details class="lk-fs-details">
            <summary>${isZh ? `分身在后台已替你完成 · 预计多省约 ${fmtUsd(savedVsCurve)} ▾` : `What your Twin did behind the scenes · Saved ~${fmtUsd(savedVsCurve)} ▾`}</summary>
            <div class="lk-fs-details-body">
              <p>${isZh ? `1. 已核验 ${co.name} 最新月度收款账本，确认营收稳定且未触发异常提醒。` : `1. Verified ${co.name} revenue ledger and normal risk state.`}</p>
              <p>${isZh ? `2. 已匿名对比流动性池报价，锁定每 $1,000 面值仅需 ${fmtUsd(pr.buyPer1000)}。` : `2. Locked best blind quote at ${fmtUsd(pr.buyPer1000)} per $1,000.`}</p>
              <p>${isZh ? `3. 20% 首损缓冲已就位，营收跌幅在 -${wf.breakevenDropPct}% 以内本金零亏损。` : `3. 20% buffer protects principal down to -${wf.breakevenDropPct}% drop.`}</p>
              <button type="button" class="lk-fs-link" data-lk-surface="backstage">${isZh ? '在专业后台查看定价曲线与压力测试 ↗' : 'Inspect curve & stress test in Pro Studio ↗'}</button>
            </div>
          </details>

          <label class="lk-fs-guard-row">
            <input type="checkbox" ${isAuto ? 'checked' : ''} data-lk-front-auto="1" />
            <span>${isZh ? `开启自动守护（护栏内自动择机执行，每次最多 ${state.mandate?.maxAutoSessionTrades || 3} 笔）` : 'Enable Auto-Guard (up to 3 guarded fills)'}</span>
          </label>

          <button type="submit" class="${isBuy ? 'lk-fs-btn-buy' : 'lk-fs-btn-sell'}" id="lkOrderCta">
            ${isBuy ? (isZh ? `确认分身执行 Buy · ${fmtUsd(payNow)}` : `Confirm Buy · ${fmtUsd(payNow)}`) : (isZh ? `确认分身执行 Sell · 立得 ${fmtUsd(sellNow85)}` : `Confirm Sell · ${fmtUsd(sellNow85)}`)}
          </button>
        </form>`}
    </aside>`;
}

function renderFrontAssetsView(state) {
  const isZh = state.lang === 'zh';
  const sum = computePortfolioSummary(state, state.projects);
  const activeGuards = (state.openOrders || []).filter((o) => o.status === 'OPEN' || o.status === 'PAUSED_RISK');
  const locked = (state.pendingHoldbacks || []).filter((h) => h.status === 'LOCKED');
  const isAuto = state.agentMode === 'autopilot';

  return `
    <div class="lk-fs-assets">
      <div class="lk-fs-kpis">
        <div class="lk-fs-kpi">
          <span>${isZh ? '总资产净值' : 'Total Portfolio Value'}</span>
          <b class="num">${fmtUsd(sum.equityUsd)}</b>
        </div>
        <div class="lk-fs-kpi">
          <span>${isZh ? '可用 AIUSD' : 'Available AIUSD'}</span>
          <b class="num">${fmtUsd(sum.availableUsd)}</b>
        </div>
        <div class="lk-fs-kpi">
          <span>${isZh ? '预计到期净赚' : 'Est. Net Maturity Gain'}</span>
          <b class="num is-buy">${fmtSignedUsd(sum.estMaturityGainUsd)}</b>
        </div>
      </div>

      <div class="lk-fs-guardian-card ${isAuto ? 'is-auto' : ''}">
        <div>
          <div class="lk-fs-gc-title">${isAuto ? (isZh ? '自动守护运行中' : 'Auto-Guard Active') : (isZh ? '我的交易分身守护状态' : 'Twin Guardian Status')}</div>
          <div class="lk-fs-gc-sub">
            ${isZh
              ? `当前有 ${activeGuards.length} 项条件守卫在线 · 单笔上限 ${fmtUsd(state.mandate?.maxPerTradeUsd || 10000)} · 营收大幅下滑自动暂停新 Buy`
              : `${activeGuards.length} active watchdogs · Cap ${fmtUsd(state.mandate?.maxPerTradeUsd || 10000)} · Auto-pause on sharp revenue drop`}
          </div>
        </div>
        <div class="lk-fs-gc-acts">
          ${isAuto
            ? `<button type="button" class="lk-fs-btn-sell-soft" data-lk-killswitch="1">${isZh ? '立即暂停分身' : 'Pause Twin Now'}</button>`
            : `<button type="button" class="lk-fs-btn-soft" data-lk-toggle-mode="1">${isZh ? '开启自动守护' : 'Enable Auto-Guard'}</button>`}
        </div>
      </div>

      <div class="lk-fs-section-head">
        <h3>${isZh ? `我的持仓（${state.positions.length}）` : `Positions (${state.positions.length})`}</h3>
        <div class="lk-fs-sec-acts">
          <button type="button" class="lk-fs-ghost" data-lk-export="csv">${isZh ? '导出账单' : 'Export CSV'}</button>
          <button type="button" class="lk-fs-ghost" data-lk-reset-sandbox="1">${state.resetArmed ? (isZh ? '再次点击确认重置' : 'Confirm Reset') : (isZh ? '重置体验数据' : 'Reset Demo')}</button>
        </div>
      </div>

      ${state.positions.length === 0
        ? `
        <div class="lk-fs-empty">
          <p>${isZh ? '还没有持仓记录。去挑选一个经过核验的资产，让分身帮你完成首笔配置吧。' : 'No open positions yet. Pick a verified asset to place your first Buy.'}</p>
          <button type="button" class="lk-fs-btn-buy" data-lk-ftab="trade">${isZh ? '前往发现与交易 →' : 'Discover Assets →'}</button>
        </div>`
        : `
        <div class="lk-fs-pos-list">
          ${state.positions
            .map((pos) => {
              let markVal = pos.costBasisUsd;
              let gain = 0;
              let canSell = true;
              if (pos.market === 'amm') {
                const co = state.projects.find((p) => p.domain === pos.assetId);
                const pr = computePoolPricing(co || { mrr: 170000 }, state.stressRatio);
                markVal = Math.round(pos.faceValue * pr.sellRate);
                gain = pos.faceValue - pos.costBasisUsd;
              } else if (pos.market === 'preipo') {
                const p = PREIPO_POOLS.find((x) => x.id === pos.assetId);
                markVal = Math.round(pos.shares * (p ? p.sellPrice : 90));
                gain = p ? Math.round(pos.shares * p.otcRefPrice - pos.costBasisUsd) : 0;
              } else {
                canSell = false;
              }
              return `
                <div class="lk-fs-pos-card">
                  <div>
                    <div class="lk-fs-pos-name">${esc(pos.assetName)}</div>
                    <div class="lk-fs-pos-meta num">${isZh ? `投入成本 ${fmtUsd(pos.costBasisUsd)} · 此刻可 Sell ${fmtUsd(markVal)}` : `Cost ${fmtUsd(pos.costBasisUsd)} · Instant Sell ${fmtUsd(markVal)}`}</div>
                  </div>
                  <div class="lk-fs-pos-right">
                    <div class="lk-fs-pos-gain num is-buy">${fmtSignedUsd(gain)}</div>
                    ${canSell
                      ? `<button type="button" class="lk-fs-btn-sell-soft" data-lk-front-sell="${esc(pos.assetKey)}">${isZh ? '一键 Sell' : 'Sell'}</button>`
                      : `<span class="lk-fs-badge is-indigo">${isZh ? '拼团托管中' : 'In Escrow'}</span>`}
                  </div>
                </div>`;
            })
            .join('')}
        </div>`}

      ${activeGuards.length > 0
        ? `
        <details class="lk-fs-details is-wide" open>
          <summary>${isZh ? `正在值守的分身条件单（${activeGuards.length}） ▾` : `Active Twin Guards (${activeGuards.length}) ▾`}</summary>
          <div class="lk-fs-details-body">
            ${activeGuards
              .map(
                (o) => `
                <div class="lk-fs-sub-row">
                  <span><b>${esc(o.assetName)}</b> · ${o.side === 'buy' ? 'Buy' : 'Sell'} ${fmtUsd(o.faceValue)} · ${isZh ? `触价 ${fmtUsd(o.triggerPer1000)} 自动执行` : `Trigger $${o.triggerPer1000}`}</span>
                  <button type="button" class="lk-fs-ghost" data-lk-cancel-order="${esc(o.id)}">${isZh ? '撤销' : 'Cancel'}</button>
                </div>`
              )
              .join('')}
          </div>
        </details>`
        : ''}

      ${locked.length > 0
        ? `
        <details class="lk-fs-details is-wide">
          <summary>${isZh ? `待释放锁定款项 · 45 天观察期（${locked.length} 笔 · ${fmtUsd(sum.lockedHoldbackUsd)}） ▾` : `Pending 45d Settlements (${locked.length}) ▾`}</summary>
          <div class="lk-fs-details-body">
            ${locked
              .map(
                (h) => `
                <div class="lk-fs-sub-row">
                  <span><b>${esc(h.assetName)}</b> · <b class="num">${fmtUsd(h.amountAiusd)} AIUSD</b></span>
                  <button type="button" class="lk-fs-ghost" data-lk-unlock-hold="${esc(h.id)}">${isZh ? '提前演练释放' : 'Simulate Unlock'}</button>
                </div>`
              )
              .join('')}
          </div>
        </details>`
        : ''}

      ${state.orders.length > 0
        ? `
        <details class="lk-fs-details is-wide">
          <summary>${isZh ? `历史成交记录（${state.orders.length} 笔） ▾` : `Order History (${state.orders.length}) ▾`}</summary>
          <div class="lk-fs-details-body">
            ${state.orders
              .slice(0, 12)
              .map(
                (o) => `
                <div class="lk-fs-sub-row num">
                  <span>${esc(o.ts)} · <b>${esc(o.assetName)}</b> · ${esc(o.side.toUpperCase())}</span>
                  <span class="${o.aiusdDelta >= 0 ? 'is-buy' : ''}">${fmtSignedUsd(o.aiusdDelta)} AIUSD</span>
                </div>`
              )
              .join('')}
          </div>
        </details>`
        : ''}
    </div>`;
}

/**
 * Top-level Frontstage Renderer
 */
function renderFrontstage(state, helpers) {
  const isZh = state.lang === 'zh';
  const tab = state.frontTab || 'trade';

  const mainHtml =
    tab === 'assets'
      ? renderFrontAssetsView(state)
      : `
        <section class="lk-fs-hero">
          <h1 class="lk-fs-h1">${isZh ? '今天想让你的交易分身帮你配置什么？' : 'What would you like your Twin to configure today?'}</h1>
          <p class="lk-fs-sub">${isZh ? '说出预算与目标，分身在后台完成比价、匿名洽谈与风险核验，只给你清晰结论。' : 'State your goal. Your Twin handles blind negotiation, pricing & safety checks behind the scenes.'}</p>

          <form class="lk-fs-omni" id="lkOmnibarForm">
            <span class="lk-fs-orb" aria-hidden="true">✦</span>
            <input
              id="lkOmnibarInput"
              class="lk-fs-omni-in"
              type="text"
              autocomplete="off"
              value="${esc(state.omnibarInput || '')}"
              placeholder="${isZh ? '说说你的目标，比如：用 $10,000 找稳健月度收益，或看看折价额度…' : 'Describe your goal, e.g. Allocate $10,000 across steady yield pools…'}"
            />
            <button type="submit" class="lk-fs-omni-btn">${isZh ? '生成方案' : 'Plan'}</button>
          </form>

          <div class="lk-fs-prompts">
            ${FRONT_QUICK_INTENTS.map(
              (p) => `<button type="button" class="lk-fs-prompt-chip" data-lk-front-preset="${esc(p.id)}">${esc(isZh ? p.labelZh : p.labelEn)}</button>`
            ).join('')}
          </div>

          ${renderFrontPlanCard(state)}
        </section>

        <section class="lk-fs-grid">
          ${renderCuratedAssetCards(state)}
          ${renderFrontDecisionCard(state, helpers)}
        </section>`;

  return `
    <div class="lk-fs-shell">
      ${renderFrontTopbar(state)}
      <main class="lk-fs-main">
        ${mainHtml}
      </main>
      <footer class="lk-fs-footer">
        <span>${isZh ? '交互体验环境：当前使用模拟 AIUSD 演示，不会动用真实资金。' : 'Interactive demo environment using simulated AIUSD. No real funds are moved.'}</span>
        <button type="button" class="lk-fs-link" data-lk-surface="backstage">${isZh ? '投资者 · 开发者 · 节点专业后台 ↗' : 'Investors · Developers · Node Pro Studio ↗'}</button>
      </footer>
    </div>`;
}

/* === web/match-v12/v15-ui.js === */
// Loka V15 — Pure Monochrome Black/White AI-Native Exchange UI
// Structure:
//   [1] Exchange Platform (4 clean pages): Markets (Cashflow + Data Center/GPU Debt + Extensible) | Agent Arena | AIUSD-MCP Plugin Landing | Nodes & Listing
//   [2] My Twin Side Panel (collapsible, identical capabilities packaged as AIUSD-MCP plugin)


function renderV15Topbar(state) {
  const isZh = state.lang === 'zh';
  const page = state.v15Page || 'markets';
  const navItems = [
    ['markets', isZh ? '交易市场' : 'Markets'],
    ['arena', isZh ? 'Agent 实盘' : 'Agent Arena'],
    ['plugin', isZh ? 'AIUSD-MCP 插件' : 'AIUSD-MCP Plugin'],
    ['ecosystem', isZh ? '节点与上柜' : 'Nodes & Listing'],
  ];

  return `
    <header class="lk15-topbar">
      <div class="lk15-top-inner">
        <div class="lk15-top-left">
          <a class="lk15-brand" href="/" title="Loka Exchange">
            <span class="lk15-mark">L</span>
            <span class="lk15-word">LOKA</span>
          </a>
          <nav class="lk15-nav" aria-label="Primary">
            ${navItems
              .map(
                ([id, lbl]) => `
                <button type="button" class="lk15-nav-btn ${page === id ? 'is-active' : ''}" data-lk15-page="${id}">${lbl}</button>`
              )
              .join('')}
          </nav>
        </div>

        <div class="lk15-top-right">
          <button type="button" class="lk15-bal num" data-lk-faucet="1" title="${isZh ? '点击领取 +$25,000 体验 AIUSD' : 'Click to mint +$25,000 demo AIUSD'}">
            <span>${fmtUsd(state.wallet.aiusdBalance)} AIUSD</span>
            <span class="lk15-bal-add">+${isZh ? '领币' : 'Mint'}</span>
          </button>
          <button type="button" class="lk15-bw-btn" data-lk-theme="1" title="${isZh ? '一键切换白底 / 黑底主题' : 'Toggle White / Black Theme'}">
            <span class="lk15-bw-dot"></span>
            <span>${state.theme === 'dark' ? (isZh ? '黑 · 切白' : 'Black') : (isZh ? '白 · 切黑' : 'White')}</span>
          </button>
          <button type="button" class="lk15-btn-ghost" data-lk-lang="1">${isZh ? 'EN' : '中文'}</button>
          <button type="button" class="lk15-btn-solid" data-lk-signin="1">${state.signedIn ? (isZh ? '已登录' : 'Signed In') : (isZh ? '登录' : 'Sign In')}</button>
        </div>
      </div>
    </header>`;
}

/**
 * PAGE 1B: Data Center / GPU Compute Lending View (Inspired by Phala Vera Rubin NVL72 / B300 Deck)
 */
function renderComputeMarket(state) {
  const isZh = state.lang === 'zh';
  const pool = COMPUTE_POOLS.find((p) => p.id === state.selectedComputeId) || COMPUTE_POOLS[0];
  const mode = state.computeMode || pool.defaultMode || 'profit_share';
  const resPct = Number.isFinite(Number(state.computeResidualPct)) ? Number(state.computeResidualPct) : 50;
  const rackExit = computeGpuExitSettlement(pool.rackUnitCostUsd, resPct);
  const maxMonthK = Math.max(...pool.monthlyRecord.map((r) => r.totalK), 1);

  const fleetCells = Array.from({ length: pool.fleetGrid.total }, (_, idx) => {
    const cls =
      idx < pool.fleetGrid.online
        ? 'is-online'
        : idx < pool.fleetGrid.online + pool.fleetGrid.maintenance
          ? 'is-maint'
          : 'is-pending';
    return `<span class="lk15-rack-cell ${cls}" title="System #${idx + 1}"></span>`;
  }).join('');

  return `
    <div class="lk15-compute">
      <!-- Pool Selector Cards -->
      <div class="lk15-pool-grid">
        ${COMPUTE_POOLS.map((p) => {
          const isSel = p.id === pool.id;
          return `
            <button type="button" class="lk15-pool-card ${isSel ? 'is-selected' : ''}" data-lk15-compute="${esc(p.id)}">
              <div class="lk15-pc-top">
                <span class="lk15-tag-mono">${esc(p.code)}</span>
                <span class="lk15-pc-op">${esc(p.operator)}</span>
                <span class="lk15-pc-fill num">${p.filledPct}% ${isZh ? '已认购' : 'Filled'}</span>
              </div>
              <div class="lk15-pc-name">${esc(isZh ? p.nameZh : p.nameEn)}</div>
              <div class="lk15-pc-hw">${esc(p.hardware)}</div>
              <div class="lk15-pc-kpis">
                <div>
                  <span>${isZh ? '首期规模' : 'Facility'}</span>
                  <b class="num">${fmtCompact(p.facilityUsd)}</b>
                </div>
                <div>
                  <span>${isZh ? '历史年化回报' : 'Operating / Loan APR'}</span>
                  <b class="num is-buy">${p.annualizedOperatingReturnPct}% – ${p.historicalLoanAprPct}%</b>
                </div>
                <div>
                  <span>${isZh ? '期限' : 'Tenor'}</span>
                  <b class="num">${p.tenorMonths} ${isZh ? '个月' : 'mo'}</b>
                </div>
              </div>
            </button>`;
        }).join('')}
      </div>

      <!-- Institutional Transparency Panel (Phala Editorial Style) -->
      <div class="lk15-panel">
        <div class="lk15-panel-head">
          <div>
            <div class="lk15-kicker">${esc(pool.operator)} · ${esc(pool.hardware)}</div>
            <h2 class="lk15-h2">${esc(isZh ? pool.nameZh : pool.nameEn)}</h2>
          </div>
          <div class="lk15-mode-tabs">
            <button type="button" class="lk15-pill-btn ${mode === 'profit_share' ? 'is-active' : ''}" data-lk15-cmode="profit_share">${isZh ? '抵押利润分成贷 (70%)' : 'Profit-Share Loan (70%)'}</button>
            <button type="button" class="lk15-pill-btn ${mode === 'lease' ? 'is-active' : ''}" data-lk15-cmode="lease">${isZh ? '固定设备租赁 (36期)' : 'Equipment Lease (36m)'}</button>
          </div>
        </div>

        <!-- Structure Comparison / Interactive Exit Calculator -->
        ${mode === 'profit_share'
          ? `
          <div class="lk15-struct-box">
            <div class="lk15-struct-left">
              <div class="lk15-kicker">${isZh ? '融资结构 A · 抵押利润分成贷（3 年期）' : 'Structure A · Secured Profit-Share Loan (3 Yr)'}</div>
              <div class="lk15-big-stat num">70% <span>${isZh ? '可分配净利润按季分红' : 'distributable profit quarterly'}</span></div>
              <p class="lk15-desc">${isZh ? '期满不按死板固定票息，而是按设备市场残值结算本金退出：退出金额 = 30% 设备原值保底 + 70% 市场残值。拖动滑块实时验算单机架退出回收：' : 'Quarterly profit distributions + final exit tied to hardware market value: Exit = 30% original cost floor + 70% market value.'}</p>
              <div class="lk15-slider-row">
                <span>${isZh ? '假设 3 年后设备市场残值率' : 'Assumed Exit Market Value'}</span>
                <b class="num">${resPct}%</b>
              </div>
              <input type="range" class="lk15-range" min="25" max="100" step="5" value="${resPct}" data-lk15-residual="1" />
              <div class="lk15-preset-row">
                ${[25, 50, 75, 100].map((v) => `<button type="button" class="lk15-mini-btn ${resPct === v ? 'is-active' : ''}" data-lk15-resbtn="${v}">${v}%</button>`).join('')}
              </div>
            </div>
            <div class="lk15-struct-right">
              <div class="lk15-kicker">${isZh ? `单机架退出测算（基准 ${fmtCompact(pool.rackUnitCostUsd)}）` : `Per-Rack Exit Settlement (${fmtCompact(pool.rackUnitCostUsd)})`}</div>
              <div class="lk15-exit-val num">${fmtCompact(rackExit.totalExitUsd)} <span>(${rackExit.recoveryPct}%)</span></div>
              <div class="lk15-exit-bar">
                <span class="lk15-eb-floor" style="width:${Math.min(100, (rackExit.fixedFloorUsd / Math.max(1, pool.rackUnitCostUsd)) * 100).toFixed(1)}%;" title="30% Original Cost Floor"></span>
                <span class="lk15-eb-mkt" style="width:${Math.min(70, (rackExit.marketShareUsd / Math.max(1, pool.rackUnitCostUsd)) * 100).toFixed(1)}%;" title="70% Market Value"></span>
              </div>
              <div class="lk15-exit-legend num">
                <span>■ 30% ${isZh ? '原值保底' : 'Cost Floor'}: ${fmtCompact(rackExit.fixedFloorUsd)}</span>
                <span>■ 70% ${isZh ? '市场残值' : 'Market Share'}: ${fmtCompact(rackExit.marketShareUsd)}</span>
              </div>
            </div>
          </div>`
          : `
          <div class="lk15-struct-box">
            <div class="lk15-struct-left">
              <div class="lk15-kicker">${isZh ? '融资结构 B · 固定设备融资租赁（36 期月付）' : 'Structure B · Fixed Equipment Lease (36 Months)'}</div>
              <div class="lk15-big-stat num">$253,333 <span>${isZh ? '/ 月（单台 DGX 机架固定月租）' : '/ mo per DGX rack'}</span></div>
              <p class="lk15-desc">${isZh ? '运营方按月预付 36 期固定租金，单台 DGX 机架总回款 $9.12M（对比采购价 $7.60M 固定 1.20× 回报）；双机架 HGX 方案为 $626,390/月。' : '36 monthly advance installments totaling $9.12M per $7.60M DGX rack (1.20x fixed return); two-rack HGX lease at $626,390/mo.'}</p>
            </div>
            <div class="lk15-struct-right">
              <div class="lk15-kv-list num">
                <div><span>${isZh ? 'DGX 单机架采购价' : 'DGX Rack Quote'}</span><b>$7.60M</b></div>
                <div><span>${isZh ? 'HGX 单机架采购价' : 'HGX Rack Quote'}</span><b>$9.40M</b></div>
                <div><span>${isZh ? '36 期总回款 (DGX)' : '36-Mo Lease Total'}</span><b class="is-buy">$9.12M (1.20×)</b></div>
                <div><span>${isZh ? 'Loka 拆份起投' : 'Loka Fractional Min'}</span><b>$1,000 AIUSD</b></div>
              </div>
            </div>
          </div>`}

        <!-- Commercial Track Record (Dual Engine: Inference + GPU Rental) & Fleet Grid -->
        <div class="lk15-two-col">
          <div class="lk15-subcard">
            <div class="lk15-sub-head">
              <b>${isZh ? '真实商业流水：推理 API + 算力租赁双引擎互补' : 'Commercial Record: Inference + GPU Rental'}</b>
              <span class="num">20.6% ${isZh ? '机群年化回报' : 'Operating Return'}</span>
            </div>
            <div class="lk15-bars">
              ${pool.monthlyRecord
                .map((r) => {
                  const infW = (r.inferenceK / maxMonthK) * 100;
                  const renW = (r.rentalK / maxMonthK) * 100;
                  return `
                    <div class="lk15-bar-row">
                      <span class="lk15-bar-m num">${esc(r.month)}</span>
                      <div class="lk15-bar-track">
                        <span class="lk15-bar-inf" style="width:${infW.toFixed(1)}%;" title="Inference $${r.inferenceK}k"></span>
                        <span class="lk15-bar-ren" style="width:${renW.toFixed(1)}%;" title="GPU Rental $${r.rentalK}k"></span>
                      </div>
                      <b class="lk15-bar-tot num">$${r.totalK.toFixed(1)}k</b>
                    </div>`;
                })
                .join('')}
            </div>
            <div class="lk15-bar-foot">
              <span>■ ${isZh ? '模型推理 (Inference)' : 'Inference'}</span>
              <span class="is-buy">■ ${isZh ? '算力租赁 (GPU Rental)' : 'GPU Rental'}</span>
              <span class="num">${isZh ? '同 5 台 B300：10月 $131.2k vs 11月 $131.5k' : '5 B300s: Oct $131.2k vs Nov $131.5k'}</span>
            </div>
          </div>

          <div class="lk15-subcard">
            <div class="lk15-sub-head">
              <b>${isZh ? '物理机房托管、设备机群与保险保障' : 'Colocation, Fleet & Insurance'}</b>
              <span class="num">${pool.fleetGrid.online}/${pool.fleetGrid.total} Online</span>
            </div>
            <div class="lk15-rack-grid">${fleetCells}</div>
            <div class="lk15-kv-list num" style="margin-top:10px;">
              <div><span>${isZh ? '托管机房与电力' : 'Colocation & Power'}</span><b>${esc(pool.colocation.power)}</b></div>
              <div><span>${isZh ? '设备财产险上限' : 'Property Insurance'}</span><b>${fmtCompact(pool.insurance.propertyLimitUsd)}</b></div>
              <div><span>${isZh ? '营业中断险' : 'Business Income'}</span><b>${fmtCompact(pool.insurance.businessIncomeLimitUsd)}</b></div>
              <div><span>${isZh ? '历史债权案例实测' : 'Loan Case APR'}</span><b class="is-buy">${pool.historicalLoanAprPct}% (${pool.headlineLoanAprPct}% ${isZh ? '含结转' : 'headline'})</b></div>
            </div>
            <div class="lk15-ins-note">✓ ${esc(isZh ? pool.insurance.lenderProtectionZh : pool.insurance.lenderProtectionEn)}</div>
          </div>
        </div>
      </div>
    </div>`;
}

/**
 * PAGE 1: Exchange Markets (Cashflow Companies + Data Center/GPU Debt + Extensible Slot)
 */
function renderMarketsPage(state, helpers) {
  const isZh = state.lang === 'zh';
  const cls = state.assetClass || 'cashflow';

  const classSelector = `
    <div class="lk15-class-bar">
      ${ASSET_CLASSES.map(
        (c) => `
        <button type="button" class="lk15-class-tab ${cls === c.id ? 'is-active' : ''}" data-lk15-class="${c.id}">
          <span class="lk15-ct-code num">${esc(c.code)}</span>
          <span class="lk15-ct-body">
            <b>${esc(isZh ? c.labelZh : c.labelEn)}</b>
            <small>${esc(isZh ? c.badgeZh : c.badgeEn)}</small>
          </span>
        </button>`
      ).join('')}
    </div>`;

  let bodyHtml = '';

  if (cls === 'compute') {
    bodyHtml = renderComputeMarket(state);
  } else if (cls === 'more') {
    const sub = state.moreSubMarket === 'vault' ? 'vault' : 'preipo';
    bodyHtml = `
      <div class="lk15-more-wrap">
        <div class="lk15-sub-switch">
          <button type="button" class="lk15-pill-btn ${sub === 'preipo' ? 'is-active' : ''}" data-lk15-more="preipo">${isZh ? 'Pre-IPO 三层底池 (≥$50万硬门槛)' : 'Pre-IPO Pools (≥$500K Base)'}</button>
          <button type="button" class="lk15-pill-btn ${sub === 'vault' ? 'is-active' : ''}" data-lk15-more="vault">${isZh ? '大单 Agent 机枪池 (TG & 链上拼团)' : 'Agent Syndicates (TG & On-Chain)'}</button>
          <button type="button" class="lk15-btn-ghost" style="margin-left:auto;" data-lk-open-issuer="1">+ ${isZh ? '新增资产品类 / 申请上柜' : '+ List New Asset Class'}</button>
        </div>

        ${sub === 'preipo'
          ? `
          <div class="lk15-strip-list">
            ${PREIPO_POOLS.map((p) => {
              const s = computePreipoSnapshot(p, state.preipoOtcShockBps);
              return `
                <button type="button" class="lk15-strip-item ${p.id === state.selectedPreipoId ? 'is-active' : ''}" data-lk-pick-preipo="${esc(p.id)}">
                  <b>${esc(p.name)}</b>
                  <span class="num">Buy $${s.buyPrice.toFixed(2)}</span>
                  <span class="num is-buy">${esc(s.discountPct)}</span>
                </button>`;
            }).join('')}
          </div>
          <div class="lk15-panel">${renderPreipoStage(helpers.getSelectedPreipo(), state)}</div>`
          : `
          <div class="lk15-strip-list">
            ${AGENT_VAULTS.map((v) => {
              const s = computeVaultSnapshot(v, state.vaultContributions[v.id], state.vaultSimActivity[v.id]);
              return `
                <button type="button" class="lk15-strip-item ${v.id === state.selectedVaultId ? 'is-active' : ''}" data-lk-pick-vault="${esc(v.id)}">
                  <b>${esc(isZh ? v.nameZh : v.nameEn)}</b>
                  <span class="num">${s.progressPct}%</span>
                  <span class="num is-buy">${esc(v.estReturnPct)}</span>
                </button>`;
            }).join('')}
          </div>
          <div class="lk15-panel">${renderVaultStage(helpers.getSelectedVault(), state)}</div>`}
      </div>`;
  } else {
    // 01 Cashflow Companies (Clean list strip + P=q^t Curve / 20% First-Loss Waterfall)
    const co = helpers.getSelectedAmm();
    const pr = co ? computePoolPricing(co, state.stressRatio) : null;
    const all = [...(state.projects || [])].sort((a, b) => b.mrr - a.mrr);
    const listItems = state.cashflowShowAll ? all : all.slice(0, 6);

    bodyHtml = `
      <div class="lk15-cashflow">
        <div class="lk15-cf-table-wrap">
          <table class="lk15-tbl">
            <thead>
              <tr>
                <th>${isZh ? '已核验现金流公司' : 'Verified Cashflow Pool'}</th>
                <th class="is-r">${isZh ? '核验月收' : 'Verified MRR'}</th>
                <th class="is-r">${isZh ? '回款周期' : 'Payback'}</th>
                <th class="is-r">Buy / $1K</th>
                <th class="is-r">Sell / $1K</th>
                <th class="is-r">${isZh ? '到期净收益' : 'Net Return'}</th>
              </tr>
            </thead>
            <tbody>
              ${listItems
                .map((item) => {
                  const p = computePoolPricing(item, state.stressRatio);
                  const sel = co && item.domain === co.domain;
                  return `
                    <tr class="${sel ? 'is-selected' : ''}" data-lk-pick-amm="${esc(item.domain)}">
                      <td><b>${esc(item.name)}</b> <span class="lk15-muted">${esc(item.category)}</span></td>
                      <td class="is-r num">${fmtCompact(p.rev30d)}</td>
                      <td class="is-r num">${p.t}m</td>
                      <td class="is-r num is-buy"><b>${fmtUsd(p.buyPer1000)}</b></td>
                      <td class="is-r num is-sell">${fmtUsd(p.sellPer1000)}</td>
                      <td class="is-r num is-buy">+${p.yieldPct}%</td>
                    </tr>`;
                })
                .join('')}
            </tbody>
          </table>
          ${all.length > 6
            ? `<button type="button" class="lk15-more-rows" data-lk15-cfall="1">${state.cashflowShowAll ? (isZh ? '收起列表 ▴' : 'Show Top 6 ▴') : (isZh ? `查看全部 ${all.length} 家已核验现金流公司 ▾` : `Show all ${all.length} companies ▾`)}</button>`
            : ''}
        </div>

        ${co && pr
          ? `<div class="lk15-panel">${renderAmmStage(co, state)}</div>`
          : ''}
      </div>`;
  }

  return `${classSelector}${bodyHtml}`;
}

/**
 * PAGE 2: Agent Arena (nof1.ai Monochrome Live Leaderboard & Copy-Trading)
 */
function renderArenaPage(state) {
  const isZh = state.lang === 'zh';
  const W = 760;
  const H = 200;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const minV = 98;
  const maxV = 128;

  const toX = (i, len) => padL + (i / Math.max(1, len - 1)) * plotW;
  const toY = (v) => padT + ((maxV - v) / (maxV - minV)) * plotH;

  const strokes = ['var(--buy)', 'var(--ink-primary)', 'var(--ink-secondary)', 'var(--ink-muted)'];
  const paths = ARENA_AGENTS.map((ag, idx) => {
    const d = ag.equityCurve.map((v, i) => `${i === 0 ? 'M' : 'L'} ${toX(i, ag.equityCurve.length).toFixed(1)} ${toY(v).toFixed(1)}`).join(' ');
    const lastX = toX(ag.equityCurve.length - 1, ag.equityCurve.length).toFixed(1);
    const lastY = toY(ag.equityCurve[ag.equityCurve.length - 1]).toFixed(1);
    return `
      <path d="${d}" fill="none" stroke="${strokes[idx]}" stroke-width="${idx === 0 ? 2.4 : 1.5}" stroke-dasharray="${idx === 3 ? '4 3' : ''}" />
      <circle cx="${lastX}" cy="${lastY}" r="${idx === 0 ? 4 : 3}" fill="${strokes[idx]}" />`;
  }).join('');

  return `
    <div class="lk15-arena">
      <div class="lk15-panel">
        <div class="lk15-panel-head">
          <div>
            <div class="lk15-kicker">${isZh ? 'LIVE AGENT PERFORMANCE · 跨品类真实收益曲线' : 'LIVE AGENT PERFORMANCE · CROSS-ASSET EQUITY'}</div>
            <h2 class="lk15-h2">${isZh ? '全网 AI Agent 实盘竞技榜（现金流 + 算力债 + Pre-IPO）' : 'Autonomous Trading Agents Leaderboard'}</h2>
          </div>
          <button type="button" class="lk15-btn-solid" data-lk15-page="plugin">${isZh ? '+ 接入我的外部 Agent (MCP)' : '+ Connect My Agent (MCP)'}</button>
        </div>

        <svg class="lk15-arena-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
          ${[100, 110, 120]
            .map((v) => {
              const y = toY(v).toFixed(1);
              return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--line-default)" stroke-dasharray="3 3" /><text x="${padL - 8}" y="${Number(y) + 3}" text-anchor="end" font-size="10" fill="var(--ink-muted)" font-family="var(--font-mono)">+${v - 100}%</text>`;
            })
            .join('')}
          ${paths}
        </svg>

        <table class="lk15-tbl" style="margin-top:12px;">
          <thead>
            <tr>
              <th>#</th>
              <th>Agent</th>
              <th>${isZh ? '运行宿主' : 'Host'}</th>
              <th>${isZh ? '主攻资产策略' : 'Strategy'}</th>
              <th class="is-r">${isZh ? '累计收益' : 'Return'}</th>
              <th class="is-r">${isZh ? '成交额' : 'Volume'}</th>
              <th class="is-r">${isZh ? '操作' : 'Action'}</th>
            </tr>
          </thead>
          <tbody>
            ${ARENA_AGENTS.map(
              (ag) => `
              <tr>
                <td class="num"><b>0${ag.rank}</b></td>
                <td><b>${esc(ag.name)}</b></td>
                <td><span class="lk15-tag-mono">${esc(ag.host)}</span></td>
                <td class="lk15-muted">${esc(isZh ? ag.focusZh : ag.focusEn)}</td>
                <td class="is-r num is-buy"><b>+${ag.returnPct}%</b></td>
                <td class="is-r num">${fmtCompact(ag.volumeUsd)}</td>
                <td class="is-r"><button type="button" class="lk15-btn-solid-sm" data-lk15-copy-agent="${esc(ag.id)}">${isZh ? '一键跟单 Buy' : 'Copy Buy'}</button></td>
              </tr>`
            ).join('')}
          </tbody>
        </table>
      </div>

      <div class="lk15-panel">
        <div class="lk15-kicker" style="margin-bottom:10px;">${isZh ? '最新实盘成交与 Agent 决策推理' : 'Latest Live Fills & Agent Reasoning'}</div>
        <div class="lk15-feed">
          ${ARENA_AGENTS.map(
            (ag) => `
            <div class="lk15-feed-row">
              <div class="lk15-feed-head">
                <b>${esc(ag.name)}</b>
                <span class="lk15-tag-mono">${esc(ag.host)}</span>
                <span class="num is-buy" style="margin-left:auto;">+${ag.returnPct}%</span>
              </div>
              <p>${esc(isZh ? ag.lastActionZh : ag.lastActionEn)}</p>
            </div>`
          ).join('')}
        </div>
      </div>
    </div>`;
}

/**
 * PAGE 3: AIUSD-MCP Plugin Landing & Direct Setup Page
 * (Clear standalone landing page explaining how MCP encapsulates Loka trading for external Agents)
 */
function renderMcpPluginLandingPage(state) {
  const isZh = state.lang === 'zh';
  const host = state.pluginHost || 'lokachat';
  const maxTx = state.mandate?.maxPerTradeUsd || 10000;
  const allowCf = state.pluginAllowCashflow !== false;
  const allowComp = state.pluginAllowCompute !== false;
  const snippet = buildMcpPluginConfig(host, maxTx, allowComp, allowCf);
  const lastTest = state.pluginLastTest || null;

  const hosts = [
    ['lokachat', isZh ? 'LokaChat 分身' : 'LokaChat Twin'],
    ['codex', 'Codex'],
    ['claude', 'Claude'],
    ['telegram', 'Telegram Bot'],
    ['dev', isZh ? '外部开发者 SDK' : 'Developer SDK'],
  ];

  return `
    <div class="lk15-plugin">
      <!-- Editorial Hero -->
      <section class="lk15-plugin-hero">
        <div class="lk15-kicker">AIUSD-MCP PLUGIN · AGENT TRADING PACKAGE</div>
        <h1 class="lk15-hero-h1">${isZh ? '把 Loka 的全部交易能力，封装成一个可随处安装的 MCP 插件。' : 'Loka trading capabilities, packaged as a portable AIUSD-MCP plugin.'}</h1>
        <p class="lk15-hero-sub">${isZh ? 'AIUSD-MCP 不是交易所附属的调试接口，而是一个独立的金融能力插件包。一次搭建，即可装入你的 LokaChat 个人分身、Codex、Claude、Telegram Bot 或任何外部开发者的自研 Agent 中，在设定好的硬风控护栏内直接交易现金流公司与数据中心算力借贷。' : 'Install once into LokaChat Twin, Codex, Claude, Telegram, or custom developer agents to quote, Buy/Sell verified cashflow & GPU compute debt within deterministic guardrails.'}</p>
        <div class="lk15-cap-grid">
          <div class="lk15-cap-card">
            <span class="lk15-tag-mono">01 · aiusd_balance</span>
            <b>${isZh ? '查询资金与在途收益' : 'Balance & Accrued Yield'}</b>
            <p>${isZh ? '实时读取 Agent 专属 AIUSD 可用余额、现金流回款与算力季度分红。' : 'Inspect available AIUSD, cashflow payouts & quarterly compute distributions.'}</p>
          </div>
          <div class="lk15-cap-card">
            <span class="lk15-tag-mono">02 · aiusd_quote</span>
            <b>${isZh ? '跨品类实时报价与核验' : 'Live Cross-Asset Quotes'}</b>
            <p>${isZh ? '拉取现金流 P=qᵗ 报价、Phala B300/NVL72 算力借贷条款与抵押保险状态。' : 'Fetch verified cashflow P=q^t quotes, GPU debt terms & collateral status.'}</p>
          </div>
          <div class="lk15-cap-card">
            <span class="lk15-tag-mono">03 · aiusd_trade</span>
            <b>${isZh ? '硬护栏内自动 Buy / Sell' : 'Guarded Buy / Sell Execution'}</b>
            <p>${isZh ? '所有单笔上限、资产白名单与异常停盘均在插件外硬执行，零 Gas 补贴。' : 'Deterministic spend caps, asset allowlists & $0 gas settlement.'}</p>
          </div>
          <div class="lk15-cap-card">
            <span class="lk15-tag-mono">04 · aiusd_settle</span>
            <b>${isZh ? '收益清算与节点激励分账' : 'Automated Settlement'}</b>
            <p>${isZh ? '到期本息、设备租赁月付及本地节点 40%–50% 协议激励自动清算到账。' : 'Automated maturity, lease payouts & regional node settlement.'}</p>
          </div>
        </div>
      </section>

      <!-- Interactive 3-Step Plugin Builder -->
      <section class="lk15-panel">
        <div class="lk15-panel-head">
          <div>
            <div class="lk15-kicker">${isZh ? '3 步直接搭建并安装到你的 Agent' : '3-Step Direct Plugin Setup'}</div>
            <h2 class="lk15-h2">${isZh ? '生成你的专属 AIUSD-MCP 插件配置' : 'Configure & Install AIUSD-MCP'}</h2>
          </div>
          <button type="button" class="lk15-btn-solid" data-lk15-copy-plugin="1">⧉ ${isZh ? '复制安装配置' : 'Copy Setup'}</button>
        </div>

        <div class="lk15-builder-grid">
          <div class="lk15-builder-ctrl">
            <div class="lk15-step-lbl">Step 1 · ${isZh ? '选择你要装入的外部宿主' : 'Select Host Environment'}</div>
            <div class="lk15-host-tabs">
              ${hosts.map(([id, lbl]) => `<button type="button" class="lk15-pill-btn ${host === id ? 'is-active' : ''}" data-lk15-host="${id}">${lbl}</button>`).join('')}
            </div>

            <div class="lk15-step-lbl" style="margin-top:16px;">Step 2 · ${isZh ? '设定确定性风控护栏（写入插件策略）' : 'Set Deterministic Guardrails'}</div>
            <div class="lk15-slider-row">
              <span>${isZh ? '单笔交易上限' : 'Max Per Trade'}</span>
              <b class="num">${fmtUsd(maxTx)}</b>
            </div>
            <input type="range" class="lk15-range" min="1000" max="50000" step="1000" value="${maxTx}" data-lk-mandate-slider="maxPerTradeUsd" />
            <div class="lk15-check-row">
              <label><input type="checkbox" ${allowCf ? 'checked' : ''} data-lk15-scope="cashflow" /> ${isZh ? '允许交易：现金流公司' : 'Allow Cashflow'}</label>
              <label><input type="checkbox" ${allowComp ? 'checked' : ''} data-lk15-scope="compute" /> ${isZh ? '允许交易：数据中心 / 算力借贷' : 'Allow GPU Compute Debt'}</label>
            </div>

            <div class="lk15-step-lbl" style="margin-top:16px;">Step 3 · ${isZh ? '立刻模拟外部 Agent 试跑 1 笔成交' : 'Run 1 Live Sandbox Plugin Call'}</div>
            <button type="button" class="lk15-btn-buy-full" data-lk15-test-plugin="1">▶ ${isZh ? '模拟外部 Agent 调用插件 Buy $5,000 Phala B300' : 'Simulate External Agent Buy $5,000 Phala B300'}</button>
            ${lastTest
              ? `<div class="lk15-test-res num">✓ ${esc(lastTest.ts)} · ${esc(lastTest.summary)}</div>`
              : ''}
          </div>

          <div class="lk15-builder-code">
            <div class="lk15-code-head">
              <span class="num">${esc(host.toUpperCase())} · AIUSD-MCP Setup</span>
              <span class="num">SKILL.md Ready</span>
            </div>
            <pre class="lk15-pre">${esc(snippet)}</pre>
          </div>
        </div>
      </section>
    </div>`;
}

/**
 * PAGE 4: Ecosystem — Regional Nodes (JP/KR 40%-50% + $0 Gas) & Asset Listing
 */
function renderEcosystemPage(state, helpers) {
  const isZh = state.lang === 'zh';
  const node = helpers.getSelectedNode();
  const calc = computeNodeYieldBreakdown(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct, node.businessMix);

  return `
    <div class="lk15-eco">
      <div class="lk15-eco-grid">
        <div class="lk15-panel">
          <div class="lk15-panel-head">
            <div>
              <div class="lk15-kicker">REGIONAL NODES · 40%–50% PROTOCOL INCENTIVE</div>
              <h2 class="lk15-h2">${isZh ? '日韩 / 亚太本地社区节点收益测算' : 'JP / KR Local Node Yield Simulator'}</h2>
            </div>
            <button type="button" class="lk15-btn-solid" data-lk-node-apply="1">${isZh ? '申请成为节点 →' : 'Apply as Node →'}</button>
          </div>

          <div class="lk15-host-tabs" style="margin-bottom:14px;">
            ${LOCAL_NODES.map((n) => `<button type="button" class="lk15-pill-btn ${n.id === node.id ? 'is-active' : ''}" data-lk-pick-node="${esc(n.id)}">${esc(isZh ? n.nameZh : n.nameEn)}</button>`).join('')}
          </div>

          <div class="lk15-slider-row">
            <span>${isZh ? '月引入交易量（现金流 + 算力债 + Pre-IPO）' : 'Monthly Local Volume'}</span>
            <b class="num">${fmtCompact(calc.volumeUsd)}</b>
          </div>
          <input id="lkNodeVolSlider" type="range" class="lk15-range" min="1000000" max="20000000" step="500000" value="${calc.volumeUsd}" />

          <div class="lk15-preset-row" style="margin:10px 0 16px;">
            ${[40, 45, 50].map((p) => `<button type="button" class="lk15-mini-btn ${calc.tierPct === p ? 'is-active' : ''}" data-lk-nodetier="${p}">${p}% ${isZh ? '激励档' : 'Tier'}</button>`).join('')}
          </div>

          <div class="lk15-kv-list num">
            <div><span>${isZh ? '节点预计月激励' : 'Est. Monthly Pool'}</span><b class="is-buy">${fmtUsd(calc.monthlyNodePayout)} AIUSD</b></div>
            <div><span>${isZh ? '预计年化节点激励池' : 'Annualized'}</span><b>${fmtUsd(calc.annualNodePayout)} AIUSD</b></div>
            <div><span>${isZh ? '社区用户 Gas 与基础费补贴' : 'User Gas Subsidy'}</span><b class="is-buy">$0.00 (${isZh ? '协议金库独立出资' : 'Treasury Covered'})</b></div>
          </div>
        </div>

        <div class="lk15-panel">
          <div class="lk15-panel-head">
            <div>
              <div class="lk15-kicker">ASSET ISSUERS · EXTENSIBLE RWA LISTING</div>
              <h2 class="lk15-h2">${isZh ? '资产方上柜与多品类扩展' : 'Issuer Listing & Asset Classes'}</h2>
            </div>
            <button type="button" class="lk15-btn-ghost" data-lk-wt="start">▶ ${isZh ? '90s 投资人路演' : '90s Pitch'}</button>
          </div>
          <p class="lk15-desc">${isZh ? 'Loka 支持持续扩展标准化非标生息资产：除首发的「AI 现金流公司」与「数据中心/GPU 算力设备借贷」外，同步支持 Pre-IPO 票方（≥$50万硬底池）及其他可核验 RWA 资产上柜。' : 'Extensible architecture for verified SaaS cashflow, Data Center / GPU equipment financing, and ≥$500K Pre-IPO pools.'}</p>
          <div class="lk15-list-cards">
            <div class="lk15-list-card">
              <b>01 · ${isZh ? '现金流公司上柜' : 'Cashflow Pool Listing'}</b>
              <p>${isZh ? '只读接入 Stripe / 银行账本，零股权稀释快速融资，P=qᵗ 自动定价。' : 'Read-only Stripe/bank verification, zero dilution.'}</p>
            </div>
            <div class="lk15-list-card">
              <b>02 · ${isZh ? '数据中心 / 算力借贷上柜' : 'GPU / Data Center Debt Listing'}</b>
              <p>${isZh ? '支持 DGX/HGX 机架抵押利润分成贷（70%）或 36 期固定设备融资租赁，接入机房电费与财产险核验。' : 'Profit-share loan or 36-mo equipment lease with insured collateral.'}</p>
            </div>
            <div class="lk15-list-card">
              <b>03 · ${isZh ? 'Pre-IPO 与自定义 RWA 扩展' : 'Pre-IPO & Custom RWA'}</b>
              <p>${isZh ? '发行方自锁 ≥$50 万真实底池，引入第三方做市商以 AIUSD 搬砖保持深度。' : '≥$500K locked seller base + 3P MM AIUSD liquidity.'}</p>
            </div>
          </div>
          <button type="button" class="lk15-btn-solid" style="width:100%;margin-top:14px;" data-lk-open-issuer="1">${isZh ? '打开资产上柜额度与底池测算器 →' : 'Open Issuer Listing Calculator →'}</button>
        </div>
      </div>
    </div>`;
}

/**
 * RIGHT PANEL [2]: My Twin Execution & Guardrails Panel (Same capabilities as AIUSD-MCP Plugin)
 */
function renderMyTwinSidePanel(state, helpers) {
  const isZh = state.lang === 'zh';
  const collapsed = Boolean(state.twinCollapsed);
  if (collapsed) {
    return `
      <aside class="lk15-twin-collapsed">
        <button type="button" class="lk15-btn-solid" data-lk15-toggle-twin="1">◂ ${isZh ? '展开我的分身' : 'Open Twin'}</button>
      </aside>`;
  }

  const cls = state.assetClass || 'cashflow';
  const isAuto = state.agentMode === 'autopilot';
  const isBuy = state.side === 'buy';
  const dailyUsed = Math.min(30000, state.orders.reduce((s, o) => s + Math.abs(Number(o.aiusdDelta) || 0), 0));
  const dailyCap = (state.mandate?.maxPerTradeUsd || 10000) * 3;
  const dailyPct = Math.min(100, Math.round((dailyUsed / Math.max(1, dailyCap)) * 100));

  let ticketHtml = '';

  if (cls === 'compute') {
    const pool = COMPUTE_POOLS.find((p) => p.id === state.selectedComputeId) || COMPUTE_POOLS[0];
    const mode = state.computeMode || pool.defaultMode || 'profit_share';
    const resPct = Number.isFinite(Number(state.computeResidualPct)) ? Number(state.computeResidualPct) : 50;
    const amt = Math.max(1000, Number(state.computeAmtUsd) || 10000);
    const proj = computeGpuLoanProjection(pool, amt, mode, resPct);
    const heldPos = state.positions.find((p) => p.assetKey === `compute:${pool.id}`);

    ticketHtml = `
      <div class="lk15-tk-target">
        <span class="lk15-tag-mono">${esc(pool.code)}</span>
        <b>${esc(isZh ? pool.nameZh : pool.nameEn)}</b>
      </div>
      <div class="lk15-bs-row">
        <button type="button" class="lk15-bs-btn ${isBuy ? 'is-buy' : ''}" data-lk-side="buy">Buy ${isZh ? '债权份额' : 'Debt'}</button>
        <button type="button" class="lk15-bs-btn ${!isBuy ? 'is-sell' : ''}" data-lk-side="sell">Sell ${isZh ? '转让退出' : 'Exit'}</button>
      </div>
      <div class="lk15-bs-row" style="margin-top:-4px;">
        <button type="button" class="lk15-sub-btn ${mode === 'profit_share' ? 'is-active' : ''}" data-lk15-cmode="profit_share">${isZh ? '利润分成 70%' : 'Profit-Share'}</button>
        <button type="button" class="lk15-sub-btn ${mode === 'lease' ? 'is-active' : ''}" data-lk15-cmode="lease">${isZh ? '固定月租 36期' : 'Fixed Lease'}</button>
      </div>
      ${!isBuy && !heldPos
        ? `<div class="lk15-empty-note">${isZh ? `暂未持有 ${pool.code} 算力债权份额，先 Buy 认购后可随时在二级市场 Sell 转让。` : `No ${pool.code} position held yet.`}</div>`
        : `
        <form id="lk15ComputeForm" class="lk15-form">
          <div class="lk15-in-box">
            <div class="lk15-in-top">
              <span>${isBuy ? (isZh ? '认购本金 (AIUSD)' : 'Principal (AIUSD)') : (isZh ? `转让本金 (持有 ${fmtUsd(heldPos?.costBasisUsd || 0)})` : 'Sell Principal')}</span>
              <span class="num">${isZh ? `起投 $1,000` : 'Min $1,000'}</span>
            </div>
            <div class="lk15-in-row">
              <span>$</span>
              <input id="lk15ComputeInput" class="num" type="number" min="1000" step="1000" value="${Math.round(amt)}" />
              <span class="lk15-unit">AIUSD</span>
            </div>
            <div class="lk15-preset-row">
              ${[5000, 10000, 25000].map((v) => `<button type="button" class="lk15-mini-btn ${amt === v ? 'is-active' : ''}" data-lk15-camt="${v}">${fmtCompact(v)}</button>`).join('')}
            </div>
          </div>

          <div class="lk15-receipt num">
            ${isBuy
              ? `
              <div class="is-hero"><span>${mode === 'lease' ? (isZh ? '预计每月固定回款' : 'Monthly Lease') : (isZh ? '预计每季利润分红' : 'Quarterly Dist.')}</span><b class="is-buy">${fmtUsd(mode === 'lease' ? proj.monthlyPayoutUsd : proj.quarterlyPayoutUsd)}</b></div>
              ${mode === 'profit_share' ? `<div><span>${isZh ? `到期残值退出 (${resPct}%残值)` : `Exit (${resPct}% res)`}</span><b>${fmtUsd(proj.exitSettlementUsd)}</b></div>` : ''}
              <div><span>${isZh ? '36 个月合计预计收回' : '36-Mo Total Cash'}</span><b>${fmtUsd(proj.totalCashbackUsd)} (+${fmtUsd(proj.netProfitUsd)})</b></div>
              <div><span>${isZh ? '折算预计年化' : 'Est. APR'}</span><b class="is-buy">${proj.estAprPct}%</b></div>
              <div><span>Gas & ${isZh ? '手续费' : 'Fees'}</span><b class="is-buy">$0.00</b></div>`
              : `
              <div class="is-hero"><span>${isZh ? '即时二级转让到账' : 'Instant Exit'}</span><b class="is-sell">${fmtUsd(proj.instantSellUsd)} AIUSD</b></div>
              <div><span>${isZh ? '流动性折让' : 'Liquidity Spread'}</span><b>-${pool.secondarySellHaircutPct}%</b></div>`}
          </div>

          <button type="submit" class="${isBuy ? 'lk15-btn-buy-full' : 'lk15-btn-sell-full'}">
            ${isBuy ? (isZh ? `确认 Buy ${pool.code} · ${fmtUsd(amt)}` : `Buy ${pool.code} · ${fmtUsd(amt)}`) : (isZh ? `确认 Sell ${pool.code} · 立得 ${fmtUsd(proj.instantSellUsd)}` : `Sell ${pool.code}`)}
          </button>
        </form>`}`;
  } else if (cls === 'more') {
    const sub = state.moreSubMarket === 'vault' ? 'vault' : 'preipo';
    if (sub === 'preipo') {
      const pool = helpers.getSelectedPreipo();
      const s = computePreipoSnapshot(pool, state.preipoOtcShockBps);
      const amt = Math.max(100, Number(state.preipoQtyUsd) || 5000);
      ticketHtml = `
        <div class="lk15-tk-target"><span class="lk15-tag-mono">PRE-IPO</span><b>${esc(pool.name)}</b></div>
        <div class="lk15-bs-row">
          <button type="button" class="lk15-bs-btn ${isBuy ? 'is-buy' : ''}" data-lk-side="buy">Buy</button>
          <button type="button" class="lk15-bs-btn ${!isBuy ? 'is-sell' : ''}" data-lk-side="sell">Sell</button>
        </div>
        <form id="lkOrderForm" class="lk15-form">
          <div class="lk15-in-box">
            <div class="lk15-in-top"><span>${isBuy ? 'Buy Amount' : 'Sell Amount'}</span><span class="num">$${(isBuy ? s.buyPrice : s.sellPrice).toFixed(2)}</span></div>
            <div class="lk15-in-row"><span>$</span><input id="lkAmountInput" class="num" type="number" min="100" step="500" value="${Math.round(amt)}" /><span class="lk15-unit">AIUSD</span></div>
          </div>
          <div class="lk15-receipt num">
            <div class="is-hero"><span>${isZh ? '较场外参考价' : 'Discount'}</span><b class="is-buy">${esc(s.discountPct)}</b></div>
            <div><span>${isZh ? '票方硬底池' : 'Seller Base'}</span><b>${fmtCompact(s.sellerBaseUsd)} (≥$500K)</b></div>
            <div><span>Gas</span><b class="is-buy">$0.00</b></div>
          </div>
          <button type="submit" class="${isBuy ? 'lk15-btn-buy-full' : 'lk15-btn-sell-full'}" id="lkOrderCta">${isBuy ? `Buy ${pool.name} · ${fmtUsd(amt)}` : `Sell ${pool.name} · ${fmtUsd(amt)}`}</button>
        </form>`;
    } else {
      const v = helpers.getSelectedVault();
      const s = computeVaultSnapshot(v, state.vaultContributions[v.id], state.vaultSimActivity[v.id]);
      const amt = Math.max(1000, Number(state.vaultAmtUsd) || 10000);
      ticketHtml = `
        <div class="lk15-tk-target"><span class="lk15-tag-mono">VAULT</span><b>${esc(isZh ? v.nameZh : v.nameEn)}</b></div>
        <form id="lkOrderForm" class="lk15-form">
          <div class="lk15-in-box">
            <div class="lk15-in-top"><span>${isZh ? '跟投金额' : 'Vault Amount'}</span><span class="num">${s.progressPct}% ${isZh ? '已满' : 'filled'}</span></div>
            <div class="lk15-in-row"><span>$</span><input id="lkAmountInput" class="num" type="number" min="1000" step="1000" value="${Math.round(amt)}" /><span class="lk15-unit">AIUSD</span></div>
          </div>
          <div class="lk15-receipt num">
            <div class="is-hero"><span>${isZh ? '预期回报' : 'Est. Return'}</span><b class="is-buy">${esc(v.estReturnPct)}</b></div>
            <div><span>Gas</span><b class="is-buy">$0.00</b></div>
          </div>
          <button type="submit" class="lk15-btn-buy-full" id="lkOrderCta">${isZh ? `Buy 跟投机枪池 · ${fmtUsd(amt)}` : `Join Vault · ${fmtUsd(amt)}`}</button>
        </form>`;
    }
  } else {
    // 01 Cashflow Company Buy/Sell Ticket
    const co = helpers.getSelectedAmm();
    if (co) {
      const pr = computePoolPricing(co, state.stressRatio);
      const face = Math.max(100, Number(state.faceValue) || 5000);
      const payNow = Math.round(face * pr.buyRate);
      const gain = face - payNow;
      const bm = computeYieldBenchmark(co, state.stressRatio, face);
      const sellNow85 = Math.round(Math.round(face * pr.sellRate) * 0.85);
      const heldPos = state.positions.find((p) => p.assetKey === `amm:${co.domain}`);

      ticketHtml = `
        <div class="lk15-tk-target">
          <span class="lk15-tag-mono">AMM</span>
          <b>${esc(co.name)}</b>
          <span class="num lk15-muted" style="margin-left:auto;">${fmtCompact(pr.rev30d)}/mo · ${pr.t}m</span>
        </div>
        <div class="lk15-bs-row">
          <button type="button" class="lk15-bs-btn ${isBuy ? 'is-buy' : ''}" data-lk-side="buy">Buy</button>
          <button type="button" class="lk15-bs-btn ${!isBuy ? 'is-sell' : ''}" data-lk-side="sell">Sell</button>
        </div>
        ${!isBuy && !heldPos
          ? `<div class="lk15-empty-note">${isZh ? `暂未持有 ${co.name} 份额，先 Buy 建仓后随时可 Sell 变现（85% 即时 + 15% 45 天结清）。` : `No ${co.name} position held yet.`}</div>`
          : `
          <form id="lkOrderForm" class="lk15-form">
            <div class="lk15-in-box">
              <div class="lk15-in-top">
                <span>${isBuy ? (isZh ? 'Buy 到期面值' : 'Buy Face Value') : (isZh ? `Sell 面值 (持有 ${fmtUsd(heldPos?.faceValue || 0)})` : 'Sell Face')}</span>
                <span class="num">Buy $${pr.buyPer1000} / $1K</span>
              </div>
              <div class="lk15-in-row">
                <span>$</span>
                <input id="lkAmountInput" class="num" type="number" min="500" step="500" value="${Math.round(face)}" />
                <span class="lk15-unit">AIUSD</span>
              </div>
              <div class="lk15-preset-row">
                ${[1000, 5000, 10000].map((v) => `<button type="button" class="lk15-mini-btn ${face === v ? 'is-active' : ''}" data-lk-amt="${v}">${fmtUsd(v)}</button>`).join('')}
              </div>
            </div>
            <div class="lk15-receipt num">
              ${isBuy
                ? `
                <div class="is-hero"><span>${isZh ? '今日实付' : 'Pay Today'}</span><b>${fmtUsd(payNow)} AIUSD</b></div>
                <div><span>${isZh ? '到期收回 / 净赚' : 'Maturity / Net'}</span><b class="is-buy">${fmtUsd(face)} (+${fmtUsd(gain)})</b></div>
                <div><span>${isZh ? '对比 4.5% 活期美元' : 'vs 4.5% USD'}</span><b class="is-buy">${bm.multiple}× (+${fmtUsd(bm.excessGain)})</b></div>
                <div><span>${isZh ? '首损保护 & Gas' : 'Shield & Gas'}</span><b class="is-buy">20% · $0.00</b></div>`
                : `
                <div class="is-hero"><span>${isZh ? '立即可提 (85%)' : 'Instant (85%)'}</span><b class="is-sell">${fmtUsd(sellNow85)} AIUSD</b></div>
                <div><span>${isZh ? '45 天观察期结清 (15%)' : '45d Holdback'}</span><b>${fmtUsd(Math.round(face * pr.sellRate) - sellNow85)} AIUSD</b></div>`}
            </div>
            <button type="submit" class="${isBuy ? 'lk15-btn-buy-full' : 'lk15-btn-sell-full'}" id="lkOrderCta">
              ${isBuy ? (isZh ? `确认 Buy ${co.name} · ${fmtUsd(payNow)}` : `Buy ${co.name} · ${fmtUsd(payNow)}`) : (isZh ? `确认 Sell ${co.name} · 立得 ${fmtUsd(sellNow85)}` : `Sell ${co.name}`)}
            </button>
          </form>`}`;
    }
  }

  const sum = computePortfolioSummary(state, state.projects);
  const computePositionsMark = state.positions
    .filter((p) => p.market === 'compute')
    .reduce((s, p) => s + (Number(p.costBasisUsd) || 0), 0);
  const totalEquity = sum.equityUsd + (sum.positionsMarkUsd === 0 ? 0 : 0); // already included in computePortfolioSummary fallback

  return `
    <aside class="lk15-twin-col">
      <!-- Twin Header & Policy Bar (Same capability as AIUSD-MCP Plugin) -->
      <div class="lk15-twin-head">
        <div>
          <div class="lk15-th-title">
            <b>${isZh ? '我的分身' : 'My Twin'}</b>
            <span class="lk15-tag-mono">MCP</span>
          </div>
          <button type="button" class="lk15-link-sm" data-lk15-page="plugin">${isZh ? '同款能力装入 LokaChat / Codex / TG →' : 'Install as MCP Plugin →'}</button>
        </div>
        <button type="button" class="lk15-icon-sm" data-lk15-toggle-twin="1" title="${isZh ? '收起右侧分身面板' : 'Collapse Twin Panel'}">▸</button>
      </div>

      <!-- Mode & Policy Guardrail Strip -->
      <div class="lk15-policy-box">
        <div class="lk15-policy-top">
          <div class="lk15-seg-sm">
            <button type="button" class="${!isAuto ? 'is-active' : ''}" data-lk-set-mode="copilot">${isZh ? '人工确认' : 'Manual'}</button>
            <button type="button" class="${isAuto ? 'is-active' : ''}" data-lk-set-mode="autopilot">${isZh ? '分身托管' : 'Auto'}</button>
          </div>
          ${isAuto ? `<button type="button" class="lk15-kill-btn" data-lk-killswitch="1">■ ${isZh ? '急停' : 'Stop'}</button>` : `<span class="num lk15-muted">${isZh ? `单笔≤${fmtCompact(state.mandate?.maxPerTradeUsd || 10000)}` : `Cap ${fmtCompact(state.mandate?.maxPerTradeUsd || 10000)}`}</span>`}
        </div>
        <div class="lk15-budget-bar">
          <span style="width:${dailyPct}%;"></span>
        </div>
        <div class="lk15-budget-lbl num">
          <span>${isZh ? '今日已用额度' : 'Daily Policy Spend'}</span>
          <span>${fmtCompact(dailyUsed)} / ${fmtCompact(dailyCap)}</span>
        </div>
      </div>

      <!-- Natural-Language Quick Command to Twin -->
      <form id="lk15TwinCmdForm" class="lk15-cmd-row">
        <input id="lk15TwinCmdIn" type="text" autocomplete="off" placeholder="${isZh ? '对分身说话：买 $5K Phala 算力债 / 买 Pingo…' : 'Command Twin: Buy $5K Phala B300…'}" />
        <button type="submit">${isZh ? '发指令' : 'Go'}</button>
      </form>

      <!-- Direct Execution Ticket -->
      <div class="lk15-ticket-body">${ticketHtml}</div>

      <!-- Compact Portfolio & Positions Drawer -->
      <details class="lk15-port-drawer" ${state.positions.length > 0 ? 'open' : ''}>
        <summary>
          <span>${isZh ? `我的持仓 (${state.positions.length})` : `Positions (${state.positions.length})`}</span>
          <b class="num">${fmtUsd(totalEquity)}</b>
        </summary>
        <div class="lk15-port-body">
          ${state.positions.length === 0
            ? `<div class="lk15-muted" style="font-size:12px;">${isZh ? '暂无持仓。可在上方直接 Buy 现金流或 Phala 算力债权。' : 'No positions yet.'}</div>`
            : state.positions
                .map(
                  (pos) => `
                  <div class="lk15-pos-row">
                    <div>
                      <b>${esc(pos.assetName)}</b>
                      <small class="num">${esc(pos.market.toUpperCase())} · ${fmtUsd(pos.costBasisUsd)}</small>
                    </div>
                    <button type="button" class="lk15-mini-btn" data-lk15-pos-sell="${esc(pos.assetKey)}">Sell</button>
                  </div>`
                )
                .join('')}
          <div class="lk15-port-foot">
            <button type="button" class="lk15-link-sm" data-lk-export="csv">CSV</button>
            <button type="button" class="lk15-link-sm" data-lk-reset-sandbox="1">${state.resetArmed ? (isZh ? '确认重置?' : 'Confirm?') : (isZh ? '重置体验' : 'Reset')}</button>
          </div>
        </div>
      </details>
    </aside>`;
}

/**
 * Top-Level V15 Renderer
 */
function renderV15App(state, helpers) {
  const isZh = state.lang === 'zh';
  const page = state.v15Page || 'markets';
  const showTwinRail = page === 'markets' || page === 'arena';

  let pageHtml = '';
  if (page === 'arena') pageHtml = renderArenaPage(state);
  else if (page === 'plugin') pageHtml = renderMcpPluginLandingPage(state);
  else if (page === 'ecosystem') pageHtml = renderEcosystemPage(state, helpers);
  else pageHtml = renderMarketsPage(state, helpers);

  return `
    <div class="lk15-shell">
      ${renderV15Topbar(state)}
      <div class="lk15-workspace ${showTwinRail ? (state.twinCollapsed ? 'is-twin-collapsed' : 'has-twin') : 'is-single'}">
        <main class="lk15-main">${pageHtml}</main>
        ${showTwinRail ? renderMyTwinSidePanel(state, helpers) : ''}
      </div>
      <footer class="lk15-footer">
        <span>${isZh ? 'Loka · AI 现金流与算力资产交易所 · 当前为交互演示环境（模拟 AIUSD，无真实资金划转）' : 'Loka · Cashflow & Compute Asset Exchange · Interactive Demo Sandbox (Simulated AIUSD)'}</span>
        <span>${isZh ? '核心资产品类：现金流公司 · 数据中心 / GPU 算力借贷 · 可扩展 RWA 架构' : 'Cashflow · Data Center / GPU Compute Debt · Extensible RWA'}</span>
      </footer>
    </div>`;
}

/* === web/match-v12/modals.js === */
// Loka V12 — Interactive Modals, Drawers & 90-Second Investor Pitch Walkthrough Bar
// Includes: Twin Fill Modal, Pre-IPO Proof Drawer, Issuer ≥$500K Calculator,
// Vault Settlement Receipt Modal, JP/KR Local Node Application Sandbox Drawer


const WALKTHROUGH_ACTS = [
  {
    act: 1,
    market: 'amm',
    titleZh: '① AMM 自动定价 + 20% 首损防挤兑',
    titleEn: '① Revenue AMM + 20% First-Loss Shield',
    scriptZh: '「不用人工撮合，一行公式 P = qᵗ 随公司真实营收自动调价；滑块拉到 -50% 营收腰斩时，AI 自动点亮停盘保护带，叠加 Loka 前 20% 首损缓冲，买方安全垫从 -9.6% 直提至 -29.6%。」',
    scriptEn: '“Zero manual haggling: P = qᵗ auto-prices on real Stripe/bank revenue. Under a -50% shock, AI risk halt triggers while Loka’s 20% first-loss shield expands the zero-loss cushion to -29.6%.”',
  },
  {
    act: 2,
    market: 'preipo',
    titleZh: '② Pre-IPO 三层真底池 & MM 搬砖',
    titleEn: '② Pre-IPO ≥$500K Base Pool & 3P MM Arb',
    scriptZh: '「杜绝空气中介：任何 Pre-IPO 上柜必须由票方先锁 ≥$50 万底池 + 平台配池 + 第三方 MM 用 AIUSD 实时搬砖把点差压在 18bps；外部 OTC 一偏离，MM 秒级拉平价差。」',
    scriptEn: '“Eliminates fake brokers: sellers lock ≥$500K base liquidity + Loka co-pool + 3rd-party MMs arbitrage OTC spreads in AIUSD to keep spreads at 12–25 bps.”',
  },
  {
    act: 3,
    market: 'vault',
    titleZh: '③ 百万级非标大单 · 双分身隐私洽谈 + 机枪池',
    titleEn: '③ $1M+ Deals · Blind Twin Negotiation + Vaults',
    scriptZh: '「大额非标单无需拉群扯皮：双方 AI 分身先在 ZKP 隐身状态下 4 轮锁价（0 字段泄露），再由 Telegram 与链上 Agent 自动拼单凑齐资金、满额合约交割。」',
    scriptEn: '“For $1M+ deals, AI Twins lock terms privately across 4 zero-leak ZKP rounds before Telegram & on-chain agents auto-aggregate liquidity.”',
  },
  {
    act: 4,
    market: 'mcp',
    titleZh: '④ AIUSD-MCP 全网接入 & 日韩节点飞轮',
    titleEn: '④ AIUSD-MCP Protocol & JP/KR Local Nodes',
    scriptZh: '「把 AIUSD 封装成标准 MCP 插口，Codex / Claude / Telegram Agent 原生就能查价下单；日韩本地节点拿 40%–50% 协议费激励，早期用户 Gas 费由协议金库 100% 补贴不亏本。」',
    scriptEn: '“AIUSD packaged as standard MCP tools for Codex, Claude & Telegram; JP/KR local nodes earn 40%–50% protocol fee incentives with 100% treasury-subsidized Gas.”',
  },
];

function renderWalkthroughBar(state) {
  if (!state.walkthrough.active) return '';
  const isZh = state.lang === 'zh';
  const idx = state.walkthrough.actIdx;
  const cur = WALKTHROUGH_ACTS[idx] || WALKTHROUGH_ACTS[0];
  return `
    <div class="lk-wt-bar" role="region" aria-label="90s Pitch Walkthrough">
      <div class="lk-wt-top">
        <div class="lk-wt-title">
          <span class="lk-tag is-buy num">PITCH ${idx + 1}/4</span>
          <b>${esc(isZh ? cur.titleZh : cur.titleEn)}</b>
        </div>
        <div class="lk-wt-ctrls">
          <button type="button" class="lk-mini-chip" data-lk-wt="prev" ${idx === 0 ? 'disabled' : ''}>◀ ${isZh ? '上一幕' : 'Prev'}</button>
          <button type="button" class="lk-mini-chip is-active" data-lk-wt="next">${idx === 3 ? (isZh ? '完成路演 ✓' : 'Finish ✓') : (isZh ? '下一幕 ▶' : 'Next ▶')}</button>
          <button type="button" class="lk-mini-chip" data-lk-wt="reset">↺ ${isZh ? '重置沙盒' : 'Reset'}</button>
          <button type="button" class="lk-mini-chip" data-lk-wt="close">✕</button>
        </div>
      </div>
      <p class="lk-wt-script">${esc(isZh ? cur.scriptZh : cur.scriptEn)}</p>
    </div>`;
}

function renderModalHost(state, helpers) {
  const modal = state.activeModal;
  if (!modal) return '';
  const isZh = state.lang === 'zh';

  // 1. TWIN AUTO-LIMIT FILL CELEBRATION MODAL
  if (modal.type === 'twin_fill') {
    const fills = modal.fills || [];
    return `
      <div class="lk-modal-backdrop">
        <div class="lk-modal-card" role="dialog" aria-modal="true">
          <div class="lk-modal-head">
            <div>
              <span class="lk-tag is-buy">A2A TWIN AUTO-FILLED · DEMO_SIMULATED</span>
              <h3>${isZh ? '分身自动撮合已触价成交' : 'Twin Auto-Limit Order Filled'}</h3>
            </div>
            <button type="button" class="lk-icon-btn" data-lk-modal-close="1">✕</button>
          </div>
          <div class="lk-modal-body">
            ${fills
              .map(
                (f) => `
                <div class="lk-receipt">
                  <div class="lk-r-line is-hero">
                    <span>${esc(f.assetName)} · ${f.side.toUpperCase()}</span>
                    <b class="num">${fmtUsd(f.faceValue)} ${isZh ? '面值' : 'Face'}</b>
                  </div>
                  <div class="lk-r-line"><span>${isZh ? '目标价 → 实际成交价' : 'Target → Fill Price'}</span><b class="num is-buy">$${f.triggerPer1000} → $${f.filledPer1000}</b></div>
                  ${f.priceImprovementUsd > 0 ? `<div class="lk-r-line"><span>${isZh ? '更优价自动退回余额' : 'Price Improvement Refund'}</span><b class="num is-buy">+${fmtUsd(f.priceImprovementUsd)} AIUSD</b></div>` : ''}
                  <div class="lk-r-line"><span>${isZh ? '触发压力条件' : 'Trigger Stress'}</span><b class="num">${f.triggerStressPct}%</b></div>
                  <div class="lk-r-line"><span>${isZh ? '盲态哈希 (DEMO)' : 'Blind Proof'}</span><b class="num">${esc(f.txHash)} · Gas $0.00</b></div>
                </div>`
              )
              .join('')}
          </div>
          <div class="lk-modal-foot">
            <button type="button" class="lk-icon-btn" data-lk-modal-close="1">${isZh ? '继续交易' : 'Continue'}</button>
            <button type="button" class="lk-cta is-buy" style="height:36px;width:auto;padding:0 18px;" data-lk-modal-goto="positions">${isZh ? '查看我的持仓 →' : 'View Positions →'}</button>
          </div>
        </div>
      </div>`;
  }

  // 2. PRE-IPO 3-LAYER AUTHENTICITY PROOF DRAWER
  if (modal.type === 'preipo_proof') {
    const pool = PREIPO_POOLS.find((p) => p.id === modal.poolId) || helpers.getSelectedPreipo();
    const ob = buildPreipoOrderbook(pool, state.preipoOtcShockBps);
    const { snap } = ob;
    const checks = [
      { ok: pool.sellerBaseUsd >= 500000, lblZh: `票方底池 ≥ $500,000（实锁 ${fmtCompact(pool.sellerBaseUsd)}）`, lblEn: `Seller Base ≥ $500K (${fmtCompact(pool.sellerBaseUsd)})` },
      { ok: ob.invariantOk, lblZh: `盘口双边金额守恒（${fmtCompact(ob.totalBidUsd)} + ${fmtCompact(ob.totalAskUsd)} = ${fmtCompact(snap.totalDepthUsd)}）`, lblEn: `Orderbook Depth Conserved (${fmtCompact(snap.totalDepthUsd)})` },
      { ok: pool.exchangePoolUsd / pool.sellerBaseUsd >= 0.35, lblZh: `Loka 同步配池 ≥ 35%（当前 ${Math.round((pool.exchangePoolUsd / pool.sellerBaseUsd) * 100)}%）`, lblEn: `Loka Co-Pool ≥ 35%` },
      { ok: snap.bidAskBps <= 30, lblZh: `MM 搬砖点差 ≤ 30 bps（当前 ${snap.bidAskBps} bps）`, lblEn: `MM Spread ≤ 30 bps (${snap.bidAskBps} bps)` },
    ];
    return `
      <div class="lk-modal-backdrop is-drawer">
        <div class="lk-drawer-card" role="dialog" aria-modal="true">
          <div class="lk-modal-head">
            <div>
              <span class="lk-tag is-a2a">DEMO_SIMULATED · ${isZh ? '三层底池防伪核验' : '3-Layer Pool Audit'}</span>
              <h3>${esc(pool.name)}</h3>
            </div>
            <button type="button" class="lk-icon-btn" data-lk-modal-close="1">✕</button>
          </div>
          <div class="lk-modal-body">
            <div class="lk-check-list">
              ${checks.map((c) => `<div class="lk-check-row"><span class="lk-tag ${c.ok ? 'is-buy' : 'is-warn'}">${c.ok ? '✓ PASS' : '⚠ CHECK'}</span><span>${esc(isZh ? c.lblZh : c.lblEn)}</span></div>`).join('')}
            </div>

            <div class="lk-receipt">
              <div class="lk-r-line is-hero"><span>${isZh ? '第 1 层 · 票方自带底池' : 'Layer 1 · Seller Base Pool'}</span><b class="num">${fmtUsd(pool.sellerBaseUsd)}</b></div>
              <div class="lk-r-line"><span>${isZh ? '锁仓哈希 (示例)' : 'Escrow Hash (Demo)'}</span><b class="num">${shortHash('escrow:' + pool.id)}</b></div>
              <div class="lk-r-line"><span>${isZh ? '防假货机制' : 'Anti-Fraud Gate'}</span><b>${isZh ? '90 天禁撤，违约优先赔付买方' : '90d locked, first-loss on breach'}</b></div>
            </div>

            <div class="lk-receipt">
              <div class="lk-r-line is-hero"><span>${isZh ? '第 2 层 · Loka 同步配池' : 'Layer 2 · Loka Co-Pool'}</span><b class="num" style="color:var(--a2a);">${fmtUsd(pool.exchangePoolUsd)}</b></div>
              <div class="lk-r-line"><span>${isZh ? '配池哈希 (示例)' : 'Co-Pool Hash (Demo)'}</span><b class="num">${shortHash('loka:' + pool.id)}</b></div>
              <div class="lk-r-line"><span>${isZh ? '核心作用' : 'Role'}</span><b>${isZh ? '承接大额吃单波动，提供初始深度' : 'Absorbs large-order impact'}</b></div>
            </div>

            <div class="lk-receipt">
              <div class="lk-r-line is-hero"><span>${isZh ? '第 3 层 · 三方 MM AIUSD 池' : 'Layer 3 · 3P MM AIUSD Pool'}</span><b class="num" style="color:var(--a2a-cyan);">${fmtUsd(pool.mmArbUsd)}</b></div>
              <div class="lk-r-line"><span>${isZh ? '自动搬砖触发线' : 'Arb Trigger'}</span><b class="num">±20 bps · ~0.9s</b></div>
              <div class="lk-r-line"><span>${isZh ? '当前站内外点差' : 'Live Spread'}</span><b class="num is-buy">${snap.bidAskBps} bps</b></div>
            </div>
          </div>
          <div class="lk-modal-foot">
            <button type="button" class="lk-icon-btn" data-lk-modal-close="1">${isZh ? '关闭' : 'Close'}</button>
            <button type="button" class="lk-cta is-buy" style="height:36px;width:auto;padding:0 16px;" data-lk-open-issuer="1">${isZh ? '我是票方 · 打开上柜测算 →' : 'Issuer Listing Calc →'}</button>
          </div>
        </div>
      </div>`;
  }

  // 3. ISSUER LISTING GATE CALCULATOR MODAL (Pre-IPO >=$500K + AMM Cashflow)
  if (modal.type === 'issuer_calc') {
    const tab = state.issuerCalc.tab || 'preipo';
    const plan = computeIssuerListingPlan(state.issuerCalc.plannedSaleUsd, state.issuerCalc.tierKey);
    const ammMrr = Math.max(15000, Number(state.issuerCalc.ammMrrUsd) || 120000);
    const ammRaise = Math.max(20000, Number(state.issuerCalc.ammRaiseUsd) || 120000);
    const ammPr = computePoolPricing({ mrr: ammMrr, unpaidMonthsBase: ammRaise / (ammMrr * 0.10), q: 0.99 }, 1.0);
    const ammNetProceeds = Math.round(ammRaise * ammPr.buyRate);

    return `
      <div class="lk-modal-backdrop">
        <div class="lk-modal-card" role="dialog" aria-modal="true">
          <div class="lk-modal-head">
            <div>
              <span class="lk-tag is-a2a">DEMO_SIMULATED · ${isZh ? '资产上柜准入测算器' : 'Asset Listing Calculator'}</span>
              <h3>${isZh ? '卖方 / 票方上柜底池测算' : 'Seller & Pre-IPO Listing Gate'}</h3>
            </div>
            <button type="button" class="lk-icon-btn" data-lk-modal-close="1">✕</button>
          </div>
          <div class="lk-modal-body">
            <div class="lk-side-seg">
              <button type="button" class="lk-side-btn ${tab === 'preipo' ? 'is-buy-on' : ''}" data-lk-issuer-tab="preipo">${isZh ? 'Pre-IPO 额度上柜 (≥$500K 底池)' : 'Pre-IPO (≥$500K Pool)'}</button>
              <button type="button" class="lk-side-btn ${tab === 'amm' ? 'is-a2a-on' : ''}" data-lk-issuer-tab="amm">${isZh ? 'AI 公司现金流 AMM 上柜' : 'AI Cashflow AMM'}</button>
            </div>

            ${
              tab === 'preipo'
                ? `
                  <div class="lk-input-well">
                    <div class="lk-well-top">
                      <span>${isZh ? '计划出货总额' : 'Planned Allocation Size'}</span>
                      <b class="num" style="color:var(--buy-bright);" id="lkIssuerAmtLbl">${fmtUsd(plan.plannedSaleUsd)}</b>
                    </div>
                    <input id="lkIssuerAmtSlider" class="lk-range-full" style="--pct:${Math.round(((plan.plannedSaleUsd - 500000) / 9500000) * 100)}%" type="range" min="500000" max="10000000" step="500000" value="${plan.plannedSaleUsd}"/>
                    <div class="lk-pct-row">
                      ${[1000000, 2000000, 4000000, 5000000].map((v) => `<button type="button" class="lk-pct-btn ${plan.plannedSaleUsd === v ? 'is-active' : ''}" data-lk-issuer-amt="${v}">${fmtCompact(v)}</button>`).join('')}
                    </div>
                  </div>
                  <div class="lk-pct-row" style="grid-template-columns:repeat(3,1fr);">
                    ${Object.entries(ISSUER_TIERS)
                      .map(([k, cfg]) => `<button type="button" class="lk-pct-btn ${plan.tierKey === k ? 'is-active' : ''}" data-lk-issuer-tier="${k}">${esc(isZh ? cfg.labelZh : cfg.labelEn)}</button>`)
                      .join('')}
                  </div>
                  <div id="lkIssuerResult">
                    <div class="lk-receipt">
                      <div class="lk-r-line is-hero">
                        <span>${isZh ? '须锁定票方硬底池 (AIUSD)' : 'Required Seller Base Pool'}</span>
                        <b class="num">${fmtUsd(plan.requiredSellerBaseUsd)}</b>
                      </div>
                      ${plan.floorTriggered ? `<div class="lk-tk-warn" style="margin:2px 0;">${isZh ? '✓ 已触发最低 $500,000 硬底线保护（空气中介无法绕过锁仓准入）' : '✓ Enforced $500,000 minimum hard floor'}</div>` : ''}
                      <div class="lk-r-line"><span>${isZh ? 'Loka 同步配池' : 'Loka Co-Pool'}</span><b class="num" style="color:var(--a2a);">${fmtUsd(plan.lokaCoPoolUsd)}</b></div>
                      <div class="lk-r-line"><span>${isZh ? '三方 MM AIUSD 搬砖流动性' : '3P MM AIUSD Liquidity'}</span><b class="num" style="color:var(--a2a-cyan);">${fmtUsd(plan.mmCapitalUsd)}</b></div>
                      <div class="lk-r-line"><span>${isZh ? '开盘总池深度' : 'Opening Total Depth'}</span><b class="num is-buy">${fmtUsd(plan.totalOpeningDepthUsd)} (${plan.depthMultiple}×)</b></div>
                      <div class="lk-r-line"><span>${isZh ? '预期日均 MM 搬砖量 / 消化周期' : 'Est. Daily MM Arb / Clear'}</span><b class="num">${fmtCompact(plan.minDailyArbUsd)}–${fmtCompact(plan.maxDailyArbUsd)} · ~${plan.estClearDays}d</b></div>
                    </div>
                  </div>
                  <p class="lk-tk-foot">${isZh ? '锁定的底池资金（AIUSD）并非平台收费，而是您本人在盘口内的自有做市底仓，90 天无违约交割期满后按结算净值归还。' : 'Locked base pool is your own market-making capital (not a fee), returned after 90d settlement.'}</p>`
                : `
                  <div class="lk-calc-inline" style="grid-template-columns:1fr 1fr;">
                    <div class="lk-calc-f"><label>${isZh ? '近 30 天核验月营收 ($)' : 'Verified 30d Revenue ($)'}</label><input id="lkIssuerMrrIn" type="number" step="10000" min="15000" value="${ammMrr}"/></div>
                    <div class="lk-calc-f"><label>${isZh ? '拟出让未来回款面值 U ($)' : 'Face Value U ($)'}</label><input id="lkIssuerRaiseIn" type="number" step="10000" min="20000" value="${ammRaise}"/></div>
                  </div>
                  <div class="lk-receipt" id="lkIssuerAmmRes">
                    <div class="lk-r-line is-hero"><span>${isZh ? '立即可得现金（零股权稀释）' : 'Instant Cash (0% Dilution)'}</span><b class="num">${fmtUsd(ammNetProceeds)} AIUSD</b></div>
                    <div class="lk-r-line"><span>${isZh ? '预计回款周期 (10% 月抽成)' : 'Est. Payback (10% Sweep)'}</span><b class="num">${ammPr.t} ${isZh ? '个月' : 'mo'}</b></div>
                    <div class="lk-r-line"><span>${isZh ? '隐含折价率 (P = 0.99ᵗ)' : 'Implied Rate'}</span><b class="num">${ammPr.buyRate.toFixed(3)}</b></div>
                    <div class="lk-r-line"><span>${isZh ? '发行方限时费用' : 'Issuer Launch Fee'}</span><b class="is-buy">0% ($0)</b></div>
                  </div>`
            }
          </div>
          <div class="lk-modal-foot">
            <button type="button" class="lk-icon-btn" data-lk-modal-close="1">${isZh ? '关闭' : 'Close'}</button>
            <button type="button" class="lk-cta is-buy" style="height:36px;width:auto;padding:0 16px;" data-lk-issuer-submit="1">${isZh ? '生成上柜预审回执 (DEMO) →' : 'Generate Pre-Review Card →'}</button>
          </div>
        </div>
      </div>`;
  }

  // 4. VAULT FULL-FILL ESCROW SETTLEMENT MODAL (Honest DEMO_SIMULATED)
  if (modal.type === 'vault_settlement') {
    const rec = modal.receipt;
    if (!rec) return '';
    return `
      <div class="lk-modal-backdrop">
        <div class="lk-modal-card" role="dialog" aria-modal="true">
          <div class="lk-modal-head">
            <div>
              <span class="lk-tag is-buy">DEMO_SIMULATED · ${isZh ? '模拟托管交割清算单' : 'Simulated Escrow Settlement'}</span>
              <h3>${esc(isZh ? rec.vaultNameZh : rec.vaultNameEn)}</h3>
            </div>
            <button type="button" class="lk-icon-btn" data-lk-modal-close="1">✕</button>
          </div>
          <div class="lk-modal-body">
            <div class="lk-receipt">
              <div class="lk-r-line is-hero"><span>${isZh ? '满额聚合清算总额 (100%)' : 'Total Filled & Settled (100%)'}</span><b class="num">${fmtUsd(rec.targetUsd)} AIUSD</b></div>
              <div class="lk-r-line"><span>${isZh ? '初始底盘 Agent 资金' : 'Base Pool Agents'}</span><b class="num">${fmtUsd(rec.basePoolUsd)} (${rec.baseAgents} Agents)</b></div>
              <div class="lk-r-line"><span>${isZh ? 'TG / 链上实时跟单补齐' : 'TG & On-Chain Auto-Fill'}</span><b class="num">${fmtUsd(rec.simFillUsd)} (${rec.simAgents} Agents)</b></div>
              <div class="lk-r-line"><span>${isZh ? '你的跟投份额' : 'Your Allocation'}</span><b class="num is-buy">${fmtUsd(rec.userUsd)} AIUSD</b></div>
              <div class="lk-r-line"><span>${isZh ? '池级 Gas 补贴返还汇总' : 'Total Pool Gas Rebated'}</span><b class="num is-buy">${fmtUsd(rec.totalGasRebatedUsd, 2)} · ${isZh ? '用户净付 $0.00' : 'User Paid $0.00'}</b></div>
            </div>

            <div class="lk-check-list">
              <div class="lk-check-row"><span class="lk-tag is-buy">✓ ZERO LEAK</span><span>${isZh ? '1–4 轮谈判全程隐匿公司与买方实体（泄露字段: 0）' : 'Zero identity leak across rounds 1–4'}</span></div>
              <div class="lk-check-row"><span class="lk-tag is-a2a">✓ ESCROW</span><span>${isZh ? `交割承诺哈希 ${rec.escrowHash} · 纯前端演练（receipt_issued: false）` : `Commit ${rec.escrowHash} · Sandbox Simulation`}</span></div>
            </div>
          </div>
          <div class="lk-modal-foot">
            <button type="button" class="lk-icon-btn" data-lk-vault-reset="${esc(rec.vaultId)}">↺ ${isZh ? '重置此池演练' : 'Reset Pool'}</button>
            <button type="button" class="lk-icon-btn" data-lk-copy-receipt="${esc(rec.vaultId)}">${isZh ? '复制 JSON' : 'Copy JSON'}</button>
            <button type="button" class="lk-cta is-buy" style="height:36px;width:auto;padding:0 16px;" data-lk-modal-goto="positions">${isZh ? '查看持仓 →' : 'Positions →'}</button>
          </div>
        </div>
      </div>`;
  }

  // 5. JP/KR LOCAL NODE APPLICATION SANDBOX DRAWER
  if (modal.type === 'node_apply') {
    const d = state.nodeAppDraft;
    const autoTier = computeNodeTierAuto(d.regionCode, d.communitySize, d.expectedMonthlyVolUsd);
    const mixMap = {
      balanced: { ammPct: 40, preipoPct: 30, vaultPct: 30 },
      vault_heavy: { ammPct: 25, preipoPct: 25, vaultPct: 50 },
      preipo_heavy: { ammPct: 25, preipoPct: 50, vaultPct: 25 },
      amm_heavy: { ammPct: 55, preipoPct: 25, vaultPct: 20 },
    };
    const mix = mixMap[d.mixPreset] || mixMap.balanced;
    const preview = computeNodeYieldBreakdown(d.expectedMonthlyVolUsd, 'blended', autoTier.tierPct, mix);
    const created = state.activeNodeAppId ? state.nodeApplications.find((a) => a.applicationId === state.activeNodeAppId) : null;

    return `
      <div class="lk-modal-backdrop is-drawer">
        <div class="lk-drawer-card" role="dialog" aria-modal="true">
          <div class="lk-modal-head">
            <div>
              <span class="lk-tag is-buy">DEMO_SIMULATED · ${isZh ? '日韩/亚太节点接入沙盒' : 'Local Node Sandbox'}</span>
              <h3>${isZh ? '申请成为 Loka 本地社区节点' : 'Apply as Loka Local Node'}</h3>
            </div>
            <button type="button" class="lk-icon-btn" data-lk-modal-close="1">✕</button>
          </div>

          <div class="lk-modal-body">
            ${
              created
                ? `
                  <div class="lk-receipt">
                    <div class="lk-r-line is-hero"><span>${esc(created.nodeName)}</span><b class="num">${created.tierPct}% ${isZh ? '激励档' : 'Tier'}</b></div>
                    <div class="lk-r-line"><span>${isZh ? '申请编号 / 区域' : 'App ID / Region'}</span><b class="num">${esc(created.applicationId)} · ${esc(created.regionCode)}</b></div>
                    <div class="lk-r-line"><span>${isZh ? '脱敏测试令牌占位' : 'Sandbox Token'}</span><b class="num">${esc(created.sandboxTokenMask)}</b></div>
                    <div class="lk-r-line"><span>${isZh ? '预计月节点激励池' : 'Est. Monthly Pool'}</span><b class="num is-buy">${fmtUsd(created.monthlyPayoutUsd)} AIUSD</b></div>
                    <div class="lk-r-line"><span>${isZh ? '配发早期 Gas 补贴池' : 'Launch Gas Pool'}</span><b class="num is-buy">${fmtUsd(created.launchGasPoolUsd)} (协议金库出资)</b></div>
                  </div>
                  <div class="lk-check-list">
                    <div class="lk-check-row"><span class="lk-tag is-buy">① 完成</span><span>${isZh ? '沙盒参数与自动激励档位已核验' : 'Sandbox tier verified'}</span></div>
                    <div class="lk-check-row"><span class="lk-tag is-buy">② 完成</span><span>${isZh ? '专属测算卡已生成并可挂载到工作台左侧列表' : 'Ready to mount in Watchlist'}</span></div>
                    <div class="lk-check-row"><span class="lk-tag is-a2a">③ 待对接</span><span>${isZh ? '本地演练数据未外发，正式开通需人工商务签约' : 'Local demo only; formal onboarding offline'}</span></div>
                  </div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="lk-cta is-buy" style="height:38px;flex:1;" data-lk-nodeapp-mount="${esc(created.applicationId)}">${isZh ? '挂载到工作台预览 →' : 'Mount in Terminal →'}</button>
                    <button type="button" class="lk-icon-btn" style="height:38px;" data-lk-nodeapp-reset="1">${isZh ? '新建测算' : 'New'}</button>
                  </div>`
                : `
                  <form id="lkNodeApplyForm" style="display:flex;flex-direction:column;gap:10px;">
                    <div class="lk-calc-f">
                      <label>${isZh ? '节点 / 社群名称' : 'Node / Guild Name'}</label>
                      <input type="text" data-lk-nodeapp-in="nodeName" value="${esc(d.nodeName)}" placeholder="${isZh ? '例如：Osaka AI Builder Guild' : 'e.g. Osaka AI Builder Guild'}" required/>
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                      <div class="lk-calc-f">
                        <label>${isZh ? '目标区域' : 'Target Region'}</label>
                        <select class="lk-mcp-in" style="height:32px;" data-lk-nodeapp-in="regionCode">
                          ${['JP-Tokyo', 'JP-Osaka', 'KR-Seoul', 'KR-Busan', 'SG', 'APAC-Other'].map((r) => `<option value="${r}" ${d.regionCode === r ? 'selected' : ''}>${r}</option>`).join('')}
                        </select>
                      </div>
                      <div class="lk-calc-f">
                        <label>${isZh ? '活跃社群人数' : 'Active Community'}</label>
                        <input type="number" min="100" step="500" data-lk-nodeapp-in="communitySize" value="${d.communitySize}"/>
                      </div>
                    </div>
                    <div class="lk-input-well">
                      <div class="lk-well-top">
                        <span>${isZh ? '预计月引入交易量' : 'Est. Monthly Volume'}</span>
                        <b class="num" style="color:var(--buy-bright);" id="lkNodeAppVolLbl">${fmtCompact(d.expectedMonthlyVolUsd)}</b>
                      </div>
                      <input type="range" class="lk-range-full" style="--pct:${Math.round(((d.expectedMonthlyVolUsd - 1000000) / 19000000) * 100)}%" min="1000000" max="20000000" step="500000" data-lk-nodeapp-in="expectedMonthlyVolUsd" value="${d.expectedMonthlyVolUsd}"/>
                    </div>
                    <div class="lk-pct-row" style="grid-template-columns:repeat(2,1fr);">
                      ${[
                        ['balanced', isZh ? '均衡 40/30/30' : 'Balanced'],
                        ['vault_heavy', isZh ? '机枪池 25/25/50' : 'Vault Heavy'],
                        ['preipo_heavy', isZh ? 'Pre-IPO 25/50/25' : 'Pre-IPO Heavy'],
                        ['amm_heavy', isZh ? 'AMM 55/25/20' : 'AMM Heavy'],
                      ]
                        .map(([k, lbl]) => `<button type="button" class="lk-pct-btn ${d.mixPreset === k ? 'is-active' : ''}" data-lk-nodeapp-mix="${k}">${lbl}</button>`)
                        .join('')}
                    </div>
                    <div class="lk-receipt" id="lkNodeAppPreview">
                      <div class="lk-r-line is-hero"><span>${esc(isZh ? autoTier.badgeZh : autoTier.badgeEn)}</span><b class="num">${fmtUsd(preview.monthlyNodePayout)}/mo</b></div>
                      <div class="lk-r-line"><span>${isZh ? '预计年化节点激励池' : 'Annualized Pool'}</span><b class="num is-buy">${fmtUsd(preview.annualNodePayout)} AIUSD</b></div>
                      <div class="lk-r-line"><span>${isZh ? '社区早期 Gas 补贴' : 'User Gas Cost'}</span><b class="is-buy">$0.00 (协议金库全额补贴)</b></div>
                    </div>
                    <button type="submit" class="lk-cta is-buy">${isZh ? '生成专属节点沙盒测算卡 →' : 'Create Sandbox Node Card →'}</button>
                  </form>`
            }
          </div>
        </div>
      </div>`;
  }

  return '';
}

/* === web/match-v12/main.js === */
// Loka V12 — World-Class A2A Privacy Exchange Terminal Main Engine
// Partitioned incremental DOM, Zero-Rebuild SVG Crosshair, Lossless v11->v12 Migration,
// Twin Auto-Limit State Machine, 4-Persona Journeys & 90s Guided Pitch Player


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
