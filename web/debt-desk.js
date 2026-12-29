// Loka AI Cashflow Debt & Local Community Node Exchange
// Connected 4-panel institutional interactive demo.
// Calls live /api/v2/debt-desk/* endpoints with resilient DEMO_SEED_MODE fallback.
// Never uses browser storage and never fabricates settled escrow receipts.

const BUYER_CLOSING_FEE_RATIO = 0.03;
const NODE_ALLOCATION_RATIO = 0.40;
const MIN_EXTERNAL_RATIO = 0.50;

const COPY = {
  en: {
    brandTitle: 'LOKA DEBT DESK',
    backToExchange: '← exchange.loka.cash',
    demoStripLabel: 'DEMO_SEED_MODE · Internal Leadership Review',
    demoStripNotice: 'Schema-aligned preview (cashflow_assets · deals · shadow_valuations · payout_ledger). Zero settled escrow receipts fabricated.',
    tabSource: '01 · AI Sourcing',
    tabUnderwrite: '02 · Credit & Backtest',
    tabMatch: '03 · Reverse Rate Book',
    tabNodes: '04 · Community Nodes',
    tabPreIpo: 'Pre-IPO Equity (Phase 2 · Pending Broker Allocation)',
    step1Title: 'AI Sourcing & Outreach',
    step1Sub: 'Pick Tier S target & DFY card',
    step2Title: 'Credit & Backtest Pricing',
    step2Sub: '10k-group sim · <14% error',
    step3Title: 'Reverse Rate Bidding',
    step3Sub: 'Rank APR & lock escrow gate',
    step4Title: 'Local Community Nodes',
    step4Sub: 'Skin-in-game & 40% fee pool',
    // Panel 1
    p1Title: 'AI Sourcing & Twin Outreach Desk',
    p1Desc: 'Select a verified Tier S target or input any cashflow company to generate an anonymized DFY Debt Credit Preview Card and human-approved outreach.',
    rosterTitle: 'Verified Tier S Roster',
    customTitle: 'Custom Target Intake (Team Member Input)',
    operatorLabel: 'Desk Operator',
    companyLabel: 'Target Company Name',
    domainLabel: 'Company Domain',
    mrrLabel: 'Estimated Net MRR (USD)',
    regimeLabel: 'Institutional Regime',
    addCustomBtn: 'Load Custom Target & Generate Card',
    channelsTitle: 'Multi-Channel Outreach Routing & DFY Preview',
    dfyBadgeZeroDilution: '0% Equity Dilution',
    dfyBadgeZeroSellerFee: '0% Seller Fee Promo',
    dfyMaxLine: 'Pre-Qualified Max Line',
    dfyGrade: 'Credit Grade',
    dfyAprBand: 'Target APR Band',
    dfySweep: 'Monthly Sweep',
    draftLabel: '3-Sentence Outreach Draft (Editable · Human-in-the-Loop)',
    regenerateBtn: 'Regenerate DFY Card',
    approveSendBtn: 'Approve & Send (Human-in-the-Loop)',
    approvedBtn: 'Approved & Queued (Demo Guard Active)',
    nextToUnderwrite: 'Run AI Credit & Rate Quote →',
    // Panel 2
    p2Title: 'AI Credit Underwriting & Historical Backtest Pricing',
    p2Desc: 'Read-only Stripe / Bank Payout verified cashflow metrics paired with 10,000-group regime-aware multi-agent simulation.',
    metricMrr: 'Verified Net MRR',
    metricRefund: 'Refund Rate (30d)',
    metricCogs: 'LLM Compute COGS %',
    metricGrowth: '60d Growth',
    metricBankMatch: 'Bank Payout Match',
    simTitle: 'Institutional + Backtested Multi-Agent Simulation',
    backtestErrorLabel: 'Historical Backtest Error',
    simGroupsLabel: 'Simulation Convergence',
    simGroupsUnit: '10,000 Groups Converged',
    recTitle: 'Deterministic Credit Facility Recommendation',
    recMaxLine: 'Max Credit Line (USD)',
    recMultiple: 'Net MRR Coverage Multiple',
    recGrade: 'Risk Grade',
    recAprBand: 'Suggested APR Band',
    recSweepBand: 'Suggested Revenue Sweep %',
    recTenor: 'Suggested Tenor',
    recDscr: 'Target DSCR Floor',
    recSellerFee: 'Seller Fee (Launch Promo)',
    rerunQuoteBtn: 'Re-Run Underwriting Quote',
    nextToMatch: 'Proceed to Reverse Rate Orderbook →',
    // Panel 3
    p3Title: 'Reverse Rate Bidding & Matching Orderbook',
    p3Desc: 'Verified institutional buyers and Local Community Nodes compete downward on APR & settlement speed. Accepting a bid enforces NCNDA and ≥50% external buyer ratio checks.',
    orderbookTitle: 'Seller View — Live Reverse Rate Orderbook (Lowest Cost Ranked #1)',
    colRank: 'Rank',
    colBidder: 'Buyer / Local Node',
    colAmount: 'Amount (USDC)',
    colApr: 'Proposed APR',
    colCap: 'Return Cap',
    colSweep: 'Monthly Sweep',
    colTenor: 'Tenor',
    colSpeed: 'Settlement',
    colCompliance: 'Gate Status',
    colAction: 'Execution',
    acceptLockBtn: 'Accept Bid & Lock Escrow',
    acceptedLockBadge: 'ESCROW RESERVED',
    bidFormTitle: 'Submit Reverse Rate Bid (Buyer / Local Community Node)',
    nodeSelectLabel: 'Local Community Node',
    bidderNameLabel: 'Syndicate / Desk Name',
    bidAmountLabel: 'Loan Offer Amount (USDC)',
    bidAprLabel: 'Proposed APR (%)',
    bidCapLabel: 'Return Cap (Multiple, e.g. 1.25x)',
    bidSweepLabel: 'Monthly Revenue Sweep (%)',
    bidTenorLabel: 'Tenor (Months)',
    bidSpeedLabel: 'Est. Settlement (Hours)',
    bidExternalCheck: 'Verified External Buyer Capital (Counts toward ≥50% External Ratio)',
    bidNcndaCheck: '24-Month NCNDA + 180-Day Fee Tail Signed',
    submitBidBtn: 'Submit Reverse Rate Bid',
    previewAllocationLabel: 'Live 40% Post-Deal Node Fee Pool Preview',
    gateCardTitle: 'Escrow Lock Compliance Gate',
    nextToNodes: 'Inspect 40% Post-Deal Node Split →',
    // Panel 4
    p4Title: 'Local Community Node ("Skin-in-the-Game") Syndicate Dashboard',
    p4Desc: 'Regional Community Nodes co-anchor USDC risk capital and receive real-time 40% post-deal fee allocation upon verified closing.',
    kpiStake: 'Total Self-Anchored USDC Stake',
    kpiVolume: 'Community Volume Distributed',
    kpiFeePool: 'Real-Time 40% Post-Deal Fee Split',
    kpiPoints: 'Total Genesis Node Points',
    nodeTableTitle: 'Regional Community Node Syndicate Ledger',
    colNode: 'Regional Node',
    colStake: 'Self-Anchored Stake',
    colVolume: 'Local Volume Distributed',
    colFeeSplit: '40% Post-Deal Fee Split (USDC)',
    colCooling: '72h Cooling Pending',
    colPoints: 'Genesis Node Points',
    colDeals: 'Deals / External LPs',
    lockedSectionTitle: 'Pre-IPO Equity (Phase 2 · Pending Broker Allocation)',
    lockedBadge: 'PHASE 2 · LOCKED',
    lockedDesc: 'Intentionally locked for today’s leadership review so execution remains 100% focused on Stripe/Bank-verified AI Cashflow Debt and GPU Collateral Debt. Pre-IPO secondary blocks activate in Phase 2 after licensed broker-dealer / ATS allocation onboarding.',
    returnToActiveBtn: 'Return to Active Debt Desk Flow',
  },
  zh: {
    brandTitle: 'LOKA 现金流债务台',
    backToExchange: '← 返回 exchange.loka.cash',
    demoStripLabel: 'DEMO_SEED_MODE · 内部管理层评审演示',
    demoStripNotice: '字段结构直连 Postgres（cashflow_assets · deals · shadow_valuations · payout_ledger）；绝不伪造已结算托管回执。',
    tabSource: '01 · AI 寻源外联',
    tabUnderwrite: '02 · 授信与回测定价',
    tabMatch: '03 · 反向利率竞价簿',
    tabNodes: '04 · 本地社区节点',
    tabPreIpo: 'Pre-IPO 股权（二期 · 待券商额度）',
    step1Title: 'AI 寻源与双生外联',
    step1Sub: '选 Tier S 标的与 DFY 预审卡',
    step2Title: 'AI 授信与回测定价',
    step2Sub: '10,000 组仿真 · 误差 <14%',
    step3Title: '反向利率竞价撮合',
    step3Sub: '按最低资金成本排序与锁仓校验',
    step4Title: '本地社区节点联投',
    step4Sub: 'USDC 自押与 40% 成交后分配',
    // Panel 1
    p1Title: 'AI 寻源与双生外联工作台',
    p1Desc: '团队成员（如 Hannah）可直接选取已核验 Tier S 标的或录入任意目标公司，一键生成匿名 DFY 债务预审卡及三句话人工审批外联草稿。',
    rosterTitle: '已核验 Tier S 标的清单',
    customTitle: '自定义目标公司录入',
    operatorLabel: '操作人',
    companyLabel: '目标公司名称',
    domainLabel: '公司域名',
    mrrLabel: '预估月净经常性收入 Net MRR (USD)',
    regimeLabel: '机构资产类别 / 制度维度',
    addCustomBtn: '载入标的并生成 DFY 预审卡',
    channelsTitle: '多渠道外联路由与匿名 DFY 预审卡',
    dfyBadgeZeroDilution: '0% 股权稀释',
    dfyBadgeZeroSellerFee: '卖方 0% 限时费用',
    dfyMaxLine: '预授信最高额度',
    dfyGrade: '风险评级',
    dfyAprBand: '建议年化利率区间',
    dfySweep: '建议月回款划扣',
    draftLabel: '三句话外联草稿（可编辑 · 人工确认后触发）',
    regenerateBtn: '重新生成 DFY 卡片',
    approveSendBtn: '审批并发送（人工在环确认）',
    approvedBtn: '已审批入队（演示外发护栏生效）',
    nextToUnderwrite: '进入 AI 授信与回测定价 →',
    // Panel 2
    p2Title: 'AI 信用承销与历史回测定价面板',
    p2Desc: '基于 Stripe / 银行回款只读核验现金流指标，叠加 10,000 组机构制度维度多代理仿真（历史回测误差 <14%）。',
    metricMrr: '核验 Net MRR',
    metricRefund: '30 日退款率',
    metricCogs: 'LLM 算力成本占比',
    metricGrowth: '60 日营收增速',
    metricBankMatch: '银行回款匹配率',
    simTitle: '机构制度维度 + 历史回测多代理仿真卡',
    backtestErrorLabel: '历史回测误差',
    simGroupsLabel: '仿真收敛状态',
    simGroupsUnit: '10,000 组多代理仿真收敛',
    recTitle: '确定性授信方案建议',
    recMaxLine: '最高授信额度 (USD)',
    recMultiple: 'Net MRR 覆盖倍数',
    recGrade: '风险评级 (A/B/C)',
    recAprBand: '建议年化利率区间 (APR)',
    recSweepBand: '建议月现金流划扣比例',
    recTenor: '建议融资期限',
    recDscr: '目标偿债覆盖倍数 (DSCR)',
    recSellerFee: '卖方费用（上线优惠）',
    rerunQuoteBtn: '重新计算授信报价',
    nextToMatch: '进入反向利率竞价簿 →',
    // Panel 3
    p3Title: '买方反向利率竞价与撮合订单簿',
    p3Desc: '经核验机构买方与本地社区节点以更低年化利率与更快交割时效竞争出价；卖方一键接受后自动触发 NCNDA 与 ≥50% 外部买方占比合规门禁。',
    orderbookTitle: '卖方视角 — 实时反向利率竞价簿（按最低资金成本排序 #1）',
    colRank: '排名',
    colBidder: '买方 / 本地社区节点',
    colAmount: '出资金额 (USDC)',
    colApr: '报价年化 APR',
    colCap: '回报封顶倍数',
    colSweep: '月划扣比例',
    colTenor: '期限',
    colSpeed: '交割时效',
    colCompliance: '合规状态',
    colAction: '撮合操作',
    acceptLockBtn: '接受报价并锁定托管',
    acceptedLockBadge: '已登记托管锁仓',
    bidFormTitle: '提交反向利率报价（买方 / 本地社区节点）',
    nodeSelectLabel: '所属本地社区节点',
    bidderNameLabel: '出资节点 / 银团名称',
    bidAmountLabel: '出资金额 (USDC)',
    bidAprLabel: '报价年化 APR (%)',
    bidCapLabel: '回报封顶倍数（如 1.25x）',
    bidSweepLabel: '月营收划扣比例 (%)',
    bidTenorLabel: '期限（月）',
    bidSpeedLabel: '预计交割时长（小时）',
    bidExternalCheck: '经核验外部买方资金（计入 ≥50% 外部占比门禁）',
    bidNcndaCheck: '已签署 24 个月 NCNDA 与 180 天费用保护期',
    submitBidBtn: '提交反向利率报价',
    previewAllocationLabel: '实时 40% 成交后节点费用分配预览',
    gateCardTitle: '托管锁仓合规校验结果',
    nextToNodes: '查看 40% 节点实时分配看板 →',
    // Panel 4
    p4Title: '本地社区节点（Skin-in-the-Game）联投看板',
    p4Desc: '各区域社区节点先行质押自有 USDC 风险共担资金，并在交易核验交割后实时获得 40% 成交后费用分配与创世节点积分。',
    kpiStake: '节点自有 USDC 质押总额',
    kpiVolume: '本地社区分销成交规模',
    kpiFeePool: '实时 40% 成交后费用分配 (USDC)',
    kpiPoints: '创世节点总积分',
    nodeTableTitle: '区域社区节点联投台账',
    colNode: '区域节点',
    colStake: '自有 USDC 质押',
    colVolume: '本地分销交易量',
    colFeeSplit: '40% 成交后费用分配 (USDC)',
    colCooling: '72h 冷静期待释放',
    colPoints: '创世节点积分',
    colDeals: '在手项目 / 外部 LP',
    lockedSectionTitle: 'Pre-IPO 股权交易（第二阶段 · 待持牌券商额度接入）',
    lockedBadge: '第二阶段 · 已锁定',
    lockedDesc: '为确保今日管理层评审 100% 聚焦可执行现金流债务与 GPU 算力抵押债，Pre-IPO 股权模块保持锁定展示；待二期完成持牌券商 / ATS 额度接入后开放。',
    returnToActiveBtn: '返回一期债务台主流程',
  },
};

// Local resilient fallback matching backend DEMO_SEED_MODE schema verbatim
// in case the Worker API is unreachable during offline demo rehearsal.
const FALLBACK_BOOTSTRAP = {
  ok: true,
  mode: 'DEMO_SEED_MODE',
  demo_seed_mode: true,
  schema_binding: {
    connected: false,
    target_tables: ['loka_v2.cashflow_assets', 'loka_v2.deals', 'loka_v2.shadow_valuations', 'loka_v2.payout_ledger'],
    tables_detected: [],
  },
  regimes: [
    { id: 'US_B2B_SAAS', label_en: 'US B2B SaaS Subscription', label_zh: '美国 B2B SaaS 订阅制现金流', base_multiple: 5.2, apr_base_pct: 16.5, sweep_base_pct: 18, backtest_mape_pct: 11.4, backtest_cohort_size: 412, backtest_window: '2021Q1–2026Q3', simulation_groups: 10000, dscr_target: 2.15, tenor_default_months: 12 },
    { id: 'GPU_LONG_TERM_LEASE', label_en: 'GPU Long-Term Lease', label_zh: 'AI 数据中心 / GPU 长期算力租约抵押', base_multiple: 8.47, apr_base_pct: 13.0, sweep_base_pct: 22, backtest_mape_pct: 9.2, backtest_cohort_size: 168, backtest_window: '2023Q1–2026Q3', simulation_groups: 10000, dscr_target: 1.85, tenor_default_months: 18 },
    { id: 'CONSUMER_AI_SUBSCRIPTION', label_en: 'Consumer AI Subscription', label_zh: '消费级 AI 订阅现金流', base_multiple: 4.6, apr_base_pct: 18.0, sweep_base_pct: 20, backtest_mape_pct: 12.8, backtest_cohort_size: 289, backtest_window: '2022Q1–2026Q3', simulation_groups: 10000, dscr_target: 2.35, tenor_default_months: 9 },
  ],
  roster: [
    {
      asset_id: 'moltsets', code: 'LOKA-CF-MS01', tier: 'Tier S', company_name: 'MoltSets',
      anonymized_alias_en: 'US B2B AI Workflow SaaS · Cohort #MS01',
      anonymized_alias_zh: '美国 B2B AI 工作流 SaaS · 匿名编号 #MS01',
      domain: 'moltsets.com', asset_class: 'CASHFLOW_DEBT', regime: 'US_B2B_SAAS', jurisdiction: 'Delaware, US',
      net_mrr_usd: 118141, display_mrr_label: '$118k MRR', target_facility_usd: 600000,
      refund_rate_pct: 0.8, llm_cogs_pct: 18.5, growth_60d_pct: 24.6, bank_payout_match_pct: 99.1, top1_customer_share_pct: 6.2,
      payout_provider: 'Stripe + Mercury Lockbox', verified_source_note: 'Baremetrics / Stripe Live Read-Only Feed (2026-12)',
      collateral_desc_en: 'First-lien Stripe DACA revenue lockbox & recurring B2B receivables',
      collateral_desc_zh: 'Stripe DACA 现金流共管账户第一顺位质押 + B2B 订阅应收账款',
      channels: {
        gmail: { status: 'VERIFIED', handle: 'sales@moltsets.com', route: 'Direct Founder Inbox' },
        linkedin: { status: 'READY', handle: 'Co-Founder & CEO · Verified', route: 'Executive InMail' },
        x: { status: 'WARM', handle: '@moltsets', route: 'DM Sequence Ready' },
      },
    },
    {
      asset_id: 'gojiberry', code: 'LOKA-CF-GB02', tier: 'Tier S', company_name: 'Gojiberry AI',
      anonymized_alias_en: 'YC AI GTM Revenue Engine · Cohort #GB02',
      anonymized_alias_zh: 'YC 背景 AI GTM 营收引擎 · 匿名编号 #GB02',
      domain: 'gojiberry.ai', asset_class: 'CASHFLOW_DEBT', regime: 'US_B2B_SAAS', jurisdiction: 'Delaware, US',
      net_mrr_usd: 112000, display_mrr_label: '$112k MRR', target_facility_usd: 560000,
      refund_rate_pct: 1.1, llm_cogs_pct: 22.4, growth_60d_pct: 44.0, bank_payout_match_pct: 98.6, top1_customer_share_pct: 4.8,
      payout_provider: 'Stripe + Brex Treasury', verified_source_note: 'YC Launch Verified · 1,000+ Paying B2B Accounts',
      collateral_desc_en: 'Stripe DACA sweep over 1,000+ diversified B2B monthly subscribers',
      collateral_desc_zh: '1,000+ 分散式 B2B 付费客户的 Stripe DACA 现金流自动划扣',
      channels: {
        gmail: { status: 'VERIFIED', handle: 'hello@gojiberry.ai', route: 'Founder Desk' },
        linkedin: { status: 'VERIFIED', handle: 'YC Founders · Connected', route: 'Direct Thread' },
        x: { status: 'READY', handle: '@gojiberryai', route: 'Founder Handle' },
      },
    },
    {
      asset_id: 'pingo', code: 'LOKA-CF-PG03', tier: 'Tier S', company_name: 'Pingo',
      anonymized_alias_en: 'High-Retention Consumer AI Language App · Cohort #PG03',
      anonymized_alias_zh: '高留存消费级 AI 语言应用 · 匿名编号 #PG03',
      domain: 'pingo.ai', asset_class: 'CASHFLOW_DEBT', regime: 'CONSUMER_AI_SUBSCRIPTION', jurisdiction: 'Delaware, US',
      net_mrr_usd: 200000, display_mrr_label: '$200k MRR', target_facility_usd: 900000,
      refund_rate_pct: 1.9, llm_cogs_pct: 26.8, growth_60d_pct: 31.5, bank_payout_match_pct: 97.8, top1_customer_share_pct: 0.3,
      payout_provider: 'Stripe + Apple/App Store Settlement', verified_source_note: 'YC Benchmark Base $200k MRR (Public Growth Trail to $500k/mo)',
      collateral_desc_en: 'Diversified 300k+ subscriber payout stream with automated monthly sweep',
      collateral_desc_zh: '30万+ 高度分散订阅用户的平台结算回款池与月度自动划扣',
      channels: {
        gmail: { status: 'VERIFIED', handle: 'founders@mypingoai.com', route: 'Direct Founder Email' },
        linkedin: { status: 'READY', handle: 'Founding Team · Mapped', route: 'Warm Intro Path' },
        x: { status: 'WARM', handle: '@pingo_ai', route: 'Active Founder Feed' },
      },
    },
    {
      asset_id: 'helios-gpu', code: 'LOKA-DC-HG04', tier: 'Tier S · Infra', company_name: 'Helios Sovereign Compute SPV',
      anonymized_alias_en: 'AI Data Center / GPU Collateral Debt · $10M Senior Facility',
      anonymized_alias_zh: 'AI 数据中心 / GPU 算力抵押债 · $10M 优先授信池',
      domain: 'helios-dc.infra', asset_class: 'GPU_COLLATERAL_DEBT', regime: 'GPU_LONG_TERM_LEASE', jurisdiction: 'Singapore / US Delaware SPV',
      net_mrr_usd: 1180000, display_mrr_label: '$10M GPU Debt', target_facility_usd: 10000000,
      collateral_value_usd: 17240000, ltv_pct: 58.0,
      refund_rate_pct: 0.2, llm_cogs_pct: 29.0, growth_60d_pct: 14.2, bank_payout_match_pct: 99.8, top1_customer_share_pct: 22.0,
      payout_provider: 'Institutional Bank Escrow + Take-or-Pay Lease',
      verified_source_note: '256x H200/B200 Bare-Metal Cluster · 36-Month Enterprise Offtake',
      collateral_desc_en: '58% LTV senior lien on 256x H200/B200 servers + 36m take-or-pay lease escrow',
      collateral_desc_zh: '256 张 H200/B200 算力集群 58% LTV 优先抵押 + 36 个月照付不议租约托管',
      channels: {
        gmail: { status: 'VERIFIED', handle: 'treasury@helios-dc.infra', route: 'Infra CFO Desk' },
        linkedin: { status: 'VERIFIED', handle: 'Managing Director · Infra', route: 'Institutional Channel' },
        x: { status: 'STANDBY', handle: 'Private Mandate Only', route: 'Off-Public Desk' },
      },
    },
  ],
  orderbook_by_asset: {
    moltsets: [
      { bid_id: 'BID-MS-101', asset_id: 'moltsets', bidder_name: 'Meridian SG Credit Desk', node_code: 'SG_NODE', is_external_buyer: true, amount_usdc: 600000, proposed_apr_pct: 17.2, return_cap_multiple: 1.19, monthly_sweep_pct: 18.0, tenor_months: 12, settlement_hours: 18, pof_verified: true, ncnda_signed: true, status: 'OPEN' },
      { bid_id: 'BID-MS-102', asset_id: 'moltsets', bidder_name: 'Pacific Cashflow Guild', node_code: 'CN_OVERSEAS_NODE', is_external_buyer: true, amount_usdc: 550000, proposed_apr_pct: 18.4, return_cap_multiple: 1.21, monthly_sweep_pct: 19.5, tenor_months: 12, settlement_hours: 24, pof_verified: true, ncnda_signed: true, status: 'OPEN' },
      { bid_id: 'BID-MS-103', asset_id: 'moltsets', bidder_name: 'Nordic-Alps Credit Desk', node_code: 'EU_NODE', is_external_buyer: true, amount_usdc: 600000, proposed_apr_pct: 19.1, return_cap_multiple: 1.23, monthly_sweep_pct: 17.0, tenor_months: 10, settlement_hours: 36, pof_verified: true, ncnda_signed: true, status: 'OPEN' },
    ],
    gojiberry: [
      { bid_id: 'BID-GB-201', asset_id: 'gojiberry', bidder_name: 'Pacific Cashflow Guild', node_code: 'CN_OVERSEAS_NODE', is_external_buyer: true, amount_usdc: 560000, proposed_apr_pct: 17.5, return_cap_multiple: 1.20, monthly_sweep_pct: 18.5, tenor_months: 12, settlement_hours: 16, pof_verified: true, ncnda_signed: true, status: 'OPEN' },
      { bid_id: 'BID-GB-202', asset_id: 'gojiberry', bidder_name: 'Straits Credit Collective', node_code: 'SEA_NODE', is_external_buyer: true, amount_usdc: 500000, proposed_apr_pct: 18.8, return_cap_multiple: 1.22, monthly_sweep_pct: 20.0, tenor_months: 9, settlement_hours: 24, pof_verified: true, ncnda_signed: true, status: 'OPEN' },
    ],
    pingo: [
      { bid_id: 'BID-PG-301', asset_id: 'pingo', bidder_name: 'Meridian SG Credit Desk', node_code: 'SG_NODE', is_external_buyer: true, amount_usdc: 900000, proposed_apr_pct: 18.2, return_cap_multiple: 1.22, monthly_sweep_pct: 20.0, tenor_months: 10, settlement_hours: 20, pof_verified: true, ncnda_signed: true, status: 'OPEN' },
      { bid_id: 'BID-PG-302', asset_id: 'pingo', bidder_name: 'Nordic-Alps Credit Desk', node_code: 'EU_NODE', is_external_buyer: true, amount_usdc: 850000, proposed_apr_pct: 19.6, return_cap_multiple: 1.24, monthly_sweep_pct: 21.0, tenor_months: 12, settlement_hours: 30, pof_verified: true, ncnda_signed: true, status: 'OPEN' },
    ],
    'helios-gpu': [
      { bid_id: 'BID-HG-401', asset_id: 'helios-gpu', bidder_name: 'SG Sovereign Infra Syndicate', node_code: 'SG_NODE', is_external_buyer: true, amount_usdc: 6000000, proposed_apr_pct: 13.4, return_cap_multiple: 1.18, monthly_sweep_pct: 22.0, tenor_months: 18, settlement_hours: 36, pof_verified: true, ncnda_signed: true, status: 'OPEN' },
      { bid_id: 'BID-HG-402', asset_id: 'helios-gpu', bidder_name: 'Pacific Cashflow Guild + EU Co-Lead', node_code: 'CN_OVERSEAS_NODE', is_external_buyer: true, amount_usdc: 4000000, proposed_apr_pct: 14.1, return_cap_multiple: 1.20, monthly_sweep_pct: 23.0, tenor_months: 18, settlement_hours: 48, pof_verified: true, ncnda_signed: true, status: 'OPEN' },
    ],
  },
  community_nodes: [
    { node_code: 'SG_NODE', display_name_en: 'SG Node', display_name_zh: '新加坡本地节点 (SG Node)', region: 'Singapore · MAS Accredited Desk', lead_desk: 'Meridian SG Syndicate', self_anchored_stake_usdc: 450000, distributed_volume_usdc: 2850000, post_deal_fee_pool_usdc: 34200, cooling_72h_pending_usdc: 5400, genesis_node_points: 18420, active_deals: 4, external_lp_count: 19 },
    { node_code: 'SEA_NODE', display_name_en: 'SEA Node', display_name_zh: '东南亚节点 (SEA Node)', region: 'Southeast Asia · KL / BKK / JKT', lead_desk: 'Straits Credit Collective', self_anchored_stake_usdc: 280000, distributed_volume_usdc: 1640000, post_deal_fee_pool_usdc: 19680, cooling_72h_pending_usdc: 3120, genesis_node_points: 11250, active_deals: 3, external_lp_count: 14 },
    { node_code: 'CN_OVERSEAS_NODE', display_name_en: 'CN Overseas Node', display_name_zh: '海外华人节点 (CN Overseas Node)', region: 'HK / Bay Area / Global Founders', lead_desk: 'Pacific Cashflow Guild', self_anchored_stake_usdc: 620000, distributed_volume_usdc: 4120000, post_deal_fee_pool_usdc: 49440, cooling_72h_pending_usdc: 7800, genesis_node_points: 26890, active_deals: 6, external_lp_count: 31 },
    { node_code: 'EU_NODE', display_name_en: 'EU Node', display_name_zh: '欧洲节点 (EU Node)', region: 'London / Zurich / Amsterdam', lead_desk: 'Nordic-Alps Credit Desk', self_anchored_stake_usdc: 340000, distributed_volume_usdc: 2150000, post_deal_fee_pool_usdc: 25800, cooling_72h_pending_usdc: 4200, genesis_node_points: 14600, active_deals: 3, external_lp_count: 16 },
  ],
};

// ---------- Helpers ----------
function esc(v) {
  return String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fmtUsd(n) {
  const num = Number(n || 0);
  return '$' + Math.round(num).toLocaleString('en-US');
}

function fmtCompactUsd(n) {
  const num = Number(n || 0);
  if (num >= 1_000_000) return '$' + (num / 1_000_000).toFixed(2).replace(/\.00$/, '') + 'M';
  if (num >= 1_000) return '$' + Math.round(num / 1_000).toLocaleString('en-US') + 'k';
  return fmtUsd(num);
}

function rankBids(bids) {
  return [...bids].sort((a, b) => {
    if (a.proposed_apr_pct !== b.proposed_apr_pct) return a.proposed_apr_pct - b.proposed_apr_pct;
    if (a.return_cap_multiple !== b.return_cap_multiple) return a.return_cap_multiple - b.return_cap_multiple;
    return a.settlement_hours - b.settlement_hours;
  });
}

function computeLocalUnderwriting(asset, regimes) {
  const profile = regimes.find((r) => r.id === asset.regime) || regimes[0];
  const scalePts = asset.net_mrr_usd >= 500000 ? 25 : asset.net_mrr_usd >= 150000 ? 22 : asset.net_mrr_usd >= 100000 ? 19 : 14;
  const refundPts = asset.refund_rate_pct <= 1.0 ? 20 : asset.refund_rate_pct <= 2.0 ? 16 : asset.refund_rate_pct <= 3.5 ? 11 : 5;
  const marginPts = asset.llm_cogs_pct <= 20 ? 20 : asset.llm_cogs_pct <= 28 ? 16 : asset.llm_cogs_pct <= 38 ? 11 : 6;
  const growthPts = asset.growth_60d_pct >= 30 ? 20 : asset.growth_60d_pct >= 15 ? 17 : asset.growth_60d_pct >= 5 ? 13 : 7;
  const matchPts = asset.bank_payout_match_pct >= 98.5 ? 15 : asset.bank_payout_match_pct >= 96 ? 12 : 7;
  const creditScore = Math.min(98, Math.max(35, scalePts + refundPts + marginPts + growthPts + matchPts));
  const riskGrade = creditScore >= 84 ? 'A' : creditScore >= 68 ? 'B' : 'C';

  let maxLine;
  let multiple;
  if (asset.regime === 'GPU_LONG_TERM_LEASE') {
    const appraised = asset.collateral_value_usd || Math.round(asset.net_mrr_usd * 14.61);
    const ltv = riskGrade === 'A' ? 0.58 : riskGrade === 'B' ? 0.52 : 0.45;
    maxLine = asset.asset_id === 'helios-gpu' ? 10000000 : Math.round((appraised * ltv) / 50000) * 50000;
    multiple = Math.round((maxLine / Math.max(1, asset.net_mrr_usd)) * 100) / 100;
  } else {
    const rawM = profile.base_multiple + (creditScore - 78) * 0.045 - Math.max(0, asset.llm_cogs_pct - 25) * 0.035 - Math.max(0, asset.refund_rate_pct - 1.5) * 0.25;
    multiple = Math.round(Math.min(6.0, Math.max(4.0, rawM)) * 100) / 100;
    maxLine = Math.round((asset.net_mrr_usd * multiple) / 5000) * 5000;
  }

  const gradeSpread = riskGrade === 'A' ? 0 : riskGrade === 'B' ? 2.2 : 4.8;
  const aprLow = Math.round(Math.min(24, Math.max(11.5, profile.apr_base_pct + gradeSpread - 0.5)) * 10) / 10;
  const aprHigh = Math.round(Math.min(28, Math.max(14.5, aprLow + 3.5)) * 10) / 10;
  const sweepLow = Math.round(Math.min(22, Math.max(15, profile.sweep_base_pct - 2 + (riskGrade === 'C' ? 3 : 0))));
  const sweepHigh = Math.round(Math.min(25, Math.max(20, sweepLow + 6)));
  const netMargin = Math.round((100 - asset.llm_cogs_pct - asset.refund_rate_pct) * 10) / 10;
  const entropy = Math.round(Math.min(0.52, Math.max(0.14, 0.18 + (100 - creditScore) * 0.006)) * 100) / 100;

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
      net_contribution_margin_pct: netMargin,
      monthly_net_cashflow_usd: Math.round(asset.net_mrr_usd * (netMargin / 100)),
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
      p25_facility_usd: Math.round((maxLine * 0.88) / 5000) * 5000,
      median_facility_usd: maxLine,
      p75_facility_usd: Math.round((maxLine * 1.09) / 5000) * 5000,
      divergence_entropy: entropy,
      convergence_status: 'CONVERGED',
      input_snapshot_hash: 'demo-' + asset.asset_id + '-' + profile.id.toLowerCase(),
      agent_votes: [
        { agent: 'AUDITOR', label_en: 'Stripe & Bank Reconciliation Agent', label_zh: 'Stripe 与银行回款核验代理', verdict: 'PASS', implied_apr_pct: Math.round((aprLow + 0.6) * 10) / 10, note_en: `${asset.bank_payout_match_pct}% payout match; refund ratio ${asset.refund_rate_pct}% inside 3.0% ceiling.`, note_zh: `银行回款匹配率 ${asset.bank_payout_match_pct}%；退款率 ${asset.refund_rate_pct}% 低于 3.0% 红线。` },
        { agent: 'COGS_BEAR', label_en: 'LLM Compute Margin Stress Agent', label_zh: '大模型算力成本压力测试代理', verdict: asset.llm_cogs_pct <= 30 ? 'PASS' : 'STRESS', implied_apr_pct: Math.round((aprLow + 2.1) * 10) / 10, note_en: `Stress-tested +35% token/GPU cost shock; net margin retains ${Math.round((netMargin - asset.llm_cogs_pct * 0.35) * 10) / 10}%.`, note_zh: `模拟算力成本上浮 +35% 冲击后，净贡献毛利仍保持 ${Math.round((netMargin - asset.llm_cogs_pct * 0.35) * 10) / 10}%。` },
        { agent: 'COHORT', label_en: 'Retention & 60d Velocity Agent', label_zh: '留存与 60 日增速分析代理', verdict: 'PASS', implied_apr_pct: Math.round((aprLow + 0.9) * 10) / 10, note_en: `60d growth +${asset.growth_60d_pct}% sustains ${profile.dscr_target}x DSCR.`, note_zh: `60 日增速 +${asset.growth_60d_pct}% 可支撑 ${profile.dscr_target}x 偿债覆盖倍数。` },
        { agent: 'COMPS_BRIDGE', label_en: 'Institutional Credit Comps Agent', label_zh: '机构信贷可比定价代理', verdict: 'PASS', implied_apr_pct: Math.round(((aprLow + aprHigh) / 2) * 10) / 10, note_en: `Benchmarked against ${profile.backtest_cohort_size} ${profile.label_en} facilities.`, note_zh: `对标 ${profile.backtest_window} 期间 ${profile.backtest_cohort_size} 笔同类授信样本。` },
        { agent: 'ILLIQUIDITY_RISK', label_en: 'DACA Sweep & Recovery Agent', label_zh: 'DACA 划扣与回收率风控代理', verdict: 'PASS', implied_apr_pct: Math.round((aprHigh - 0.8) * 10) / 10, note_en: `${sweepLow}%–${sweepHigh}% lockbox sweep amortizes principal inside ${profile.tenor_default_months}m.`, note_zh: `${sweepLow}%–${sweepHigh}% 共管账户划扣可在 ${profile.tenor_default_months} 个月内完成本金摊还。` },
      ],
    },
    recommendation: {
      max_credit_line_usd: maxLine,
      mrr_multiple: multiple,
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

function buildLocalOutreach(asset, underwriting, channel, operator) {
  const rec = underwriting.recommendation;
  const cardId = `DFY-${asset.code}-LIVE`;
  const isGpu = asset.regime === 'GPU_LONG_TERM_LEASE';
  const draftEn = isGpu
    ? `Hi ${asset.company_name} Treasury team — Loka Exchange pre-qualified your compute cluster for a non-dilutive ${fmtUsd(rec.max_credit_line_usd)} senior GPU collateral facility (${rec.suggested_apr_band} target APR, 0% equity dilution, 0% issuer fee launch promo). Our backtested multi-agent credit engine (<14% historical error) has routed verified SG and CN Overseas syndicate liquidity to bid down your cost of capital. Reply to unlock your anonymized DFY Debt Credit Preview Card (${cardId}) and compare live reverse-rate offers in 48 hours.`
    : `Hi ${asset.company_name} team — based on your verified ${fmtUsd(asset.net_mrr_usd)}/mo recurring cashflow, Loka Exchange pre-qualified a non-dilutive ${fmtUsd(rec.max_credit_line_usd)} cashflow credit line (${rec.suggested_apr_band} APR band, ${rec.suggested_sweep_band} monthly sweep, 0% equity dilution and 0% seller fee promo). Verified institutional buyers and Local Community Nodes compete via reverse-rate bidding to lower your effective APR once Stripe read-only verification completes. Can I share your private DFY Debt Credit Preview Card (${cardId}) for a 5-minute review today?`;
  const draftZh = isGpu
    ? `${asset.company_name} 财务团队您好：基于贵司 GPU 算力集群及长期租约现金流，Loka 机构信贷台已完成初步预授信——可提供最高 ${fmtUsd(rec.max_credit_line_usd)} 零股权稀释抵押债务额度（参考年化 ${rec.suggested_apr_band}，发行方限时 0% 费用）。我们的历史回测多代理定价引擎（误差 <14%）已同步对接新加坡及海外华人社区节点流动性，通过反向竞价为您压低融资成本。如方便，回复即可解锁匿名 DFY 信贷预审卡（${cardId}）并查看实时机构报价。`
    : `${asset.company_name} 创始团队您好：结合贵司 ${fmtUsd(asset.net_mrr_usd)}/月 持续增长的订阅现金流，Loka 交易所已为您预评出最高 ${fmtUsd(rec.max_credit_line_usd)} 零股权稀释现金流债务额度（参考年化 ${rec.suggested_apr_band}，月回款划扣 ${rec.suggested_sweep_band}，卖方 0% 费用）。接入 Stripe 只读核验后，多家机构买方与本地社区节点将通过「反向利率竞价」直接竞争为您压低资金成本。是否方便发您专属匿名 DFY 信贷预审卡（${cardId}）供 5 分钟审阅？`;
  return {
    card_id: cardId,
    mode: 'DEMO_SEED_MODE',
    operator,
    selected_channel: channel,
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
    draft_en: draftEn,
    draft_zh: draftZh,
    dispatch_status: 'PENDING_HUMAN_APPROVAL',
  };
}

// ---------- App State ----------
const state = {
  lang: 'en',
  route: 'source', // 'source' | 'underwrite' | 'match' | 'nodes' | 'pre-ipo-locked'
  apiConnected: false,
  schemaBinding: FALLBACK_BOOTSTRAP.schema_binding,
  regimes: FALLBACK_BOOTSTRAP.regimes,
  roster: structuredClone(FALLBACK_BOOTSTRAP.roster),
  selectedAssetId: 'moltsets',
  operatorName: 'Hannah',
  selectedChannel: 'gmail',
  outreachByAsset: {},
  underwritingByAsset: {},
  orderbookByAsset: structuredClone(FALLBACK_BOOTSTRAP.orderbook_by_asset),
  communityNodes: structuredClone(FALLBACK_BOOTSTRAP.community_nodes),
  escrowLockByAsset: {},
  lastHighlightedNode: null,
  nodeDeltaByCode: {},
  completedSteps: { 1: false, 2: false, 3: false, 4: false },
  busyAction: null,
  toast: null,
  bidDraft: {
    node_code: 'SG_NODE',
    bidder_name: 'Meridian SG Syndicate (Live Bid)',
    amount_usdc: 600000,
    proposed_apr_pct: 16.4,
    return_cap_multiple: 1.18,
    monthly_sweep_pct: 18.0,
    tenor_months: 12,
    settlement_hours: 12,
    is_external_buyer: true,
    ncnda_signed: true,
  },
  customForm: {
    company_name: '',
    domain: '',
    net_mrr_usd: 150000,
    regime: 'US_B2B_SAAS',
  },
};

function t(key) {
  return COPY[state.lang][key] || COPY.en[key] || key;
}

function getSelectedAsset() {
  return state.roster.find((a) => a.asset_id === state.selectedAssetId) || state.roster[0];
}

function ensureAssetModels(asset) {
  if (!state.underwritingByAsset[asset.asset_id]) {
    state.underwritingByAsset[asset.asset_id] = computeLocalUnderwriting(asset, state.regimes);
  }
  if (!state.outreachByAsset[asset.asset_id]) {
    state.outreachByAsset[asset.asset_id] = buildLocalOutreach(
      asset,
      state.underwritingByAsset[asset.asset_id],
      state.selectedChannel,
      state.operatorName
    );
  }
  if (!state.orderbookByAsset[asset.asset_id]) {
    const rec = state.underwritingByAsset[asset.asset_id].recommendation;
    state.orderbookByAsset[asset.asset_id] = [
      {
        bid_id: 'BID-AUTO-01',
        asset_id: asset.asset_id,
        bidder_name: 'Meridian SG Credit Desk',
        node_code: 'SG_NODE',
        is_external_buyer: true,
        amount_usdc: rec.max_credit_line_usd,
        proposed_apr_pct: rec.suggested_apr_low_pct + 0.7,
        return_cap_multiple: 1.21,
        monthly_sweep_pct: rec.suggested_sweep_low_pct + 1,
        tenor_months: rec.suggested_tenor_months,
        settlement_hours: 20,
        pof_verified: true,
        ncnda_signed: true,
        status: 'OPEN',
      },
    ];
  }
}

function syncBidDraftToAsset(asset) {
  const uw = state.underwritingByAsset[asset.asset_id];
  const book = rankBids(state.orderbookByAsset[asset.asset_id] || []);
  const bestApr = book[0] ? book[0].proposed_apr_pct : uw.recommendation.suggested_apr_low_pct + 0.5;
  state.bidDraft.amount_usdc = asset.target_facility_usd || uw.recommendation.max_credit_line_usd;
  state.bidDraft.proposed_apr_pct = Math.max(11.0, Math.round((bestApr - 0.6) * 10) / 10);
  state.bidDraft.return_cap_multiple = Math.round((1 + (state.bidDraft.proposed_apr_pct / 100) * (uw.recommendation.suggested_tenor_months / 12) * 0.92) * 100) / 100;
  state.bidDraft.monthly_sweep_pct = uw.recommendation.suggested_sweep_low_pct;
  state.bidDraft.tenor_months = uw.recommendation.suggested_tenor_months;
}

// ---------- URL Routing ----------
function parsePath(pathname) {
  const clean = pathname.replace(/\/+$/, '') || '/debt-desk';
  const mUnderwrite = clean.match(/^\/debt-desk\/underwrite\/([^/]+)$/);
  if (mUnderwrite) return { route: 'underwrite', assetId: decodeURIComponent(mUnderwrite[1]) };
  const mMatch = clean.match(/^\/debt-desk\/match\/([^/]+)$/);
  if (mMatch) return { route: 'match', assetId: decodeURIComponent(mMatch[1]) };
  if (clean === '/debt-desk/nodes') return { route: 'nodes', assetId: null };
  if (clean === '/debt-desk/source' || clean === '/debt-desk') return { route: 'source', assetId: null };
  return { route: 'source', assetId: null };
}

function pathForRoute(route, assetId) {
  if (route === 'underwrite') return `/debt-desk/underwrite/${encodeURIComponent(assetId || state.selectedAssetId)}`;
  if (route === 'match') return `/debt-desk/match/${encodeURIComponent(assetId || state.selectedAssetId)}`;
  if (route === 'nodes') return '/debt-desk/nodes';
  if (route === 'pre-ipo-locked') return '/debt-desk/nodes';
  return '/debt-desk/source';
}

function navigate(route, assetId = null, push = true) {
  if (assetId && state.roster.some((a) => a.asset_id === assetId)) {
    state.selectedAssetId = assetId;
  }
  state.route = route;
  const asset = getSelectedAsset();
  ensureAssetModels(asset);
  if (route === 'underwrite') state.completedSteps[2] = true;
  if (route === 'nodes') state.completedSteps[4] = true;
  if (push && typeof history !== 'undefined' && location.pathname.startsWith('/debt-desk')) {
    const nextUrl = pathForRoute(route, state.selectedAssetId);
    if (location.pathname !== nextUrl) {
      history.pushState({ route, assetId: state.selectedAssetId }, '', nextUrl);
    }
  }
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// ---------- API Client ----------
async function apiCall(path, options = {}) {
  const res = await fetch(path, {
    method: options.method || 'GET',
    headers: {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

async function bootstrap() {
  try {
    const res = await apiCall('/api/v2/debt-desk/bootstrap');
    if (res.ok && res.data?.ok && Array.isArray(res.data.roster)) {
      state.apiConnected = true;
      state.schemaBinding = res.data.schema_binding || state.schemaBinding;
      state.regimes = res.data.regimes || state.regimes;
      state.roster = res.data.roster;
      state.underwritingByAsset = res.data.underwriting_by_asset || {};
      state.orderbookByAsset = res.data.orderbook_by_asset || state.orderbookByAsset;
      state.communityNodes = res.data.community_nodes || state.communityNodes;
    }
  } catch {
    state.apiConnected = false;
  }

  const parsed = parsePath(location.pathname);
  if (parsed.assetId && state.roster.some((a) => a.asset_id === parsed.assetId)) {
    state.selectedAssetId = parsed.assetId;
  }
  state.route = parsed.route;
  const asset = getSelectedAsset();
  ensureAssetModels(asset);
  syncBidDraftToAsset(asset);
  render();
}

// ---------- Actions ----------
async function handleSelectAsset(assetId) {
  state.selectedAssetId = assetId;
  const asset = getSelectedAsset();
  ensureAssetModels(asset);
  syncBidDraftToAsset(asset);
  render();
}

async function handleGenerateOutreach(assetOverride = null) {
  const asset = assetOverride || getSelectedAsset();
  state.busyAction = 'draft';
  render();
  try {
    const res = await apiCall('/api/v2/debt-desk/outreach/draft', {
      method: 'POST',
      body: { ...asset, channel: state.selectedChannel, operator: state.operatorName },
    });
    if (res.ok && res.data?.anonymized_card) {
      state.outreachByAsset[asset.asset_id] = res.data;
    } else {
      ensureAssetModels(asset);
      state.outreachByAsset[asset.asset_id] = buildLocalOutreach(asset, state.underwritingByAsset[asset.asset_id], state.selectedChannel, state.operatorName);
    }
  } catch {
    ensureAssetModels(asset);
    state.outreachByAsset[asset.asset_id] = buildLocalOutreach(asset, state.underwritingByAsset[asset.asset_id], state.selectedChannel, state.operatorName);
  }
  state.busyAction = null;
  render();
}

async function handleApproveOutreach() {
  const asset = getSelectedAsset();
  const current = state.outreachByAsset[asset.asset_id];
  state.busyAction = 'approve';
  render();
  let notice = state.lang === 'zh'
    ? 'DEMO_SEED_MODE：已记录人工审批指令，外发安全护栏生效。'
    : 'DEMO_SEED_MODE: Human-in-the-loop approval recorded. Outbound email guard active.';
  try {
    const res = await apiCall('/api/v2/debt-desk/outreach/approve', {
      method: 'POST',
      body: { ...asset, card_id: current?.card_id, channel: state.selectedChannel, operator: state.operatorName },
    });
    if (res.ok && res.data?.ok) {
      notice = state.lang === 'zh' ? res.data.notice_zh : res.data.notice_en;
    }
  } catch {
    // Keep resilient demo behavior
  }
  state.outreachByAsset[asset.asset_id] = {
    ...current,
    dispatch_status: 'APPROVED_QUEUED_DEMO',
    approved_notice: notice,
  };
  state.completedSteps[1] = true;
  state.busyAction = null;
  render();
}

async function handleCustomTargetSubmit(e) {
  e.preventDefault();
  const name = state.customForm.company_name.trim();
  if (!name) return;
  const domain = state.customForm.domain.trim() || name.toLowerCase().replace(/[^a-z0-9]/g, '') + '.ai';
  const mrr = Math.max(25000, Number(state.customForm.net_mrr_usd) || 150000);
  const id = 'custom-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20);
  const existingIdx = state.roster.findIndex((r) => r.asset_id === id);
  const regime = state.customForm.regime || 'US_B2B_SAAS';
  const customAsset = {
    asset_id: id,
    code: 'LOKA-CF-' + name.replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase() + '09',
    tier: 'Tier S · Intake',
    company_name: name,
    anonymized_alias_en: `${regime === 'GPU_LONG_TERM_LEASE' ? 'GPU Compute Facility' : 'AI Cashflow Issuer'} · Custom Mandate`,
    anonymized_alias_zh: `${regime === 'GPU_LONG_TERM_LEASE' ? 'GPU 算力抵押标的' : 'AI 现金流发行方'} · 自定义录入`,
    domain,
    asset_class: regime === 'GPU_LONG_TERM_LEASE' ? 'GPU_COLLATERAL_DEBT' : 'CASHFLOW_DEBT',
    regime,
    jurisdiction: 'Delaware, US',
    net_mrr_usd: mrr,
    display_mrr_label: fmtCompactUsd(mrr) + ' MRR',
    target_facility_usd: Math.round((mrr * 5) / 5000) * 5000,
    refund_rate_pct: 1.2,
    llm_cogs_pct: 21.5,
    growth_60d_pct: 26.0,
    bank_payout_match_pct: 98.4,
    top1_customer_share_pct: 7.5,
    payout_provider: 'Stripe + Bank Read-Only Intake',
    verified_source_note: `Entered by ${state.operatorName} · Pending Live OAuth Verification`,
    collateral_desc_en: 'First-lien Stripe DACA cashflow lockbox + recurring receivables',
    collateral_desc_zh: 'Stripe DACA 现金流共管账户第一顺位质押 + 订阅应收账款',
    channels: {
      gmail: { status: 'READY', handle: `founders@${domain}`, route: 'Direct Founder Inbox' },
      linkedin: { status: 'READY', handle: 'Founder Mapped', route: 'Executive InMail' },
      x: { status: 'READY', handle: '@' + name.toLowerCase().replace(/[^a-z0-9]/g, ''), route: 'DM Draft Ready' },
    },
  };
  if (existingIdx >= 0) state.roster[existingIdx] = customAsset;
  else state.roster.unshift(customAsset);
  state.selectedAssetId = customAsset.asset_id;
  state.underwritingByAsset[customAsset.asset_id] = computeLocalUnderwriting(customAsset, state.regimes);
  ensureAssetModels(customAsset);
  syncBidDraftToAsset(customAsset);
  await handleGenerateOutreach(customAsset);
}

async function handleSwitchRegime(newRegime) {
  const asset = getSelectedAsset();
  asset.regime = newRegime;
  await handleRunUnderwriting();
}

async function handleRunUnderwriting() {
  const asset = getSelectedAsset();
  state.busyAction = 'underwrite';
  render();
  try {
    const res = await apiCall('/api/v2/debt-desk/underwrite', {
      method: 'POST',
      body: asset,
    });
    if (res.ok && res.data?.underwriting) {
      state.underwritingByAsset[asset.asset_id] = res.data.underwriting;
    } else {
      state.underwritingByAsset[asset.asset_id] = computeLocalUnderwriting(asset, state.regimes);
    }
  } catch {
    state.underwritingByAsset[asset.asset_id] = computeLocalUnderwriting(asset, state.regimes);
  }
  state.completedSteps[2] = true;
  state.busyAction = null;
  render();
}

async function handleSubmitBid(e) {
  e.preventDefault();
  const asset = getSelectedAsset();
  state.busyAction = 'bid';
  render();
  const payload = {
    asset_id: asset.asset_id,
    ...state.bidDraft,
  };
  let createdBid;
  try {
    const res = await apiCall('/api/v2/debt-desk/bids', {
      method: 'POST',
      body: payload,
    });
    if (res.ok && res.data?.bid) {
      createdBid = res.data.bid;
    }
  } catch {
    // fallback below
  }
  if (!createdBid) {
    createdBid = {
      bid_id: 'BID-LIVE-' + Math.random().toString(36).slice(2, 6).toUpperCase(),
      asset_id: asset.asset_id,
      bidder_name: payload.bidder_name || 'Local Community Node Syndicate',
      node_code: payload.node_code,
      is_external_buyer: Boolean(payload.is_external_buyer),
      amount_usdc: Math.round(Number(payload.amount_usdc)),
      proposed_apr_pct: Math.round(Number(payload.proposed_apr_pct) * 10) / 10,
      return_cap_multiple: Math.round(Number(payload.return_cap_multiple) * 100) / 100,
      monthly_sweep_pct: Math.round(Number(payload.monthly_sweep_pct) * 10) / 10,
      tenor_months: Math.round(Number(payload.tenor_months)),
      settlement_hours: Math.round(Number(payload.settlement_hours)),
      pof_verified: true,
      ncnda_signed: Boolean(payload.ncnda_signed),
      status: 'OPEN',
    };
  }
  const existing = state.orderbookByAsset[asset.asset_id] || [];
  state.orderbookByAsset[asset.asset_id] = rankBids([...existing, createdBid]);
  state.lastHighlightedNode = createdBid.node_code;
  state.busyAction = null;
  render();
}

async function handleAcceptBid(bidId) {
  const asset = getSelectedAsset();
  const book = state.orderbookByAsset[asset.asset_id] || [];
  const bid = book.find((b) => b.bid_id === bidId);
  if (!bid) return;

  state.busyAction = 'accept-' + bidId;
  render();

  const externalRatio = bid.is_external_buyer ? 0.72 : 0.35;
  let gateResult;
  try {
    const res = await apiCall('/api/v2/debt-desk/bids/accept', {
      method: 'POST',
      body: {
        asset_id: asset.asset_id,
        bid_id: bid.bid_id,
        node_code: bid.node_code,
        amount_usdc: bid.amount_usdc,
        ncnda_signed: bid.ncnda_signed,
        is_external_buyer: bid.is_external_buyer,
        external_buyer_ratio: externalRatio,
      },
    });
    if (res.data && typeof res.data.gate_passed === 'boolean') {
      gateResult = res.data;
    }
  } catch {
    // fallback below
  }

  if (!gateResult) {
    const failed = [];
    if (!bid.ncnda_signed) failed.push('NCNDA_UNSIGNED');
    if (externalRatio < MIN_EXTERNAL_RATIO) failed.push('EXTERNAL_BUYER_RATIO_BELOW_50PCT');
    const closingFee = Math.round(bid.amount_usdc * BUYER_CLOSING_FEE_RATIO * 100) / 100;
    const nodePool = Math.round(closingFee * NODE_ALLOCATION_RATIO * 100) / 100;
    gateResult = {
      ok: failed.length === 0,
      mode: 'DEMO_SEED_MODE',
      gate_passed: failed.length === 0,
      failed_checks: failed,
      checks: {
        ncnda_24m_and_180d_fee_tail: bid.ncnda_signed,
        external_buyer_ratio: externalRatio,
        external_buyer_ratio_min: MIN_EXTERNAL_RATIO,
        external_buyer_ratio_passed: externalRatio >= MIN_EXTERNAL_RATIO,
        cooling_window_hours: 72,
      },
      reservation: failed.length === 0
        ? {
            deal_ref: 'DEAL-DEMO-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
            deal_state: 'CLOSING_ESCROW_RESERVED',
            receipt_issued: false,
            settlement_status: 'PENDING_LIVE_WIRE_AND_72H_COOLING',
            escrow_notice_en: 'DEMO_SEED_MODE: Compliance gates passed and escrow reservation logged. No settled escrow receipt is issued until real wire & 72h cooling complete.',
            escrow_notice_zh: 'DEMO_SEED_MODE：NCNDA 与 ≥50% 外部买方占比校验已通过，已登记托管锁仓意向。真实打款与 72 小时冷静期完成前绝不伪造已结算回执。',
            node_code: bid.node_code,
            amount_usdc: bid.amount_usdc,
            buyer_closing_fee_usdc: closingFee,
            post_deal_fee_pool_usdc: nodePool,
            genesis_node_points_delta: Math.round(bid.amount_usdc / 250),
          }
        : null,
    };
  }

  state.escrowLockByAsset[asset.asset_id] = { bid_id: bid.bid_id, ...gateResult };

  if (gateResult.gate_passed && gateResult.reservation) {
    // Only credit demo preview delta once per bid
    if (bid.status !== 'ESCROW_RESERVED') {
      bid.status = 'ESCROW_RESERVED';
      const node = state.communityNodes.find((n) => n.node_code === bid.node_code);
      if (node) {
        node.distributed_volume_usdc += bid.amount_usdc;
        node.post_deal_fee_pool_usdc += gateResult.reservation.post_deal_fee_pool_usdc;
        node.cooling_72h_pending_usdc += gateResult.reservation.post_deal_fee_pool_usdc;
        node.genesis_node_points += gateResult.reservation.genesis_node_points_delta;
        node.active_deals += 1;
        state.nodeDeltaByCode[node.node_code] = (state.nodeDeltaByCode[node.node_code] || 0) + gateResult.reservation.post_deal_fee_pool_usdc;
        state.lastHighlightedNode = node.node_code;
      }
    }
    state.completedSteps[3] = true;
  }

  state.busyAction = null;
  render();
}

// ---------- View Renderers ----------
function renderHeader(asset) {
  const isZh = state.lang === 'zh';
  const navTab = (id, label, locked = false) => `
    <button type="button" class="dd-nav-tab ${state.route === id ? 'is-active' : ''} ${locked ? 'is-locked' : ''}" data-nav="${id}">
      ${locked ? '<span aria-hidden="true">&#x1F512;</span>' : ''}${esc(label)}
    </button>`;

  const stepItem = (num, route, title, sub) => {
    const isCurrent = state.route === route;
    const isDone = Boolean(state.completedSteps[num]);
    return `
      <button type="button" class="dd-step-item ${isCurrent ? 'is-current' : ''} ${isDone ? 'is-done' : ''}" data-nav="${route}">
        <span class="dd-step-num">${isDone ? '✓' : num}</span>
        <span class="dd-step-meta">
          <span class="dd-step-title">${esc(title)}</span>
          <span class="dd-step-sub">${esc(sub)}</span>
        </span>
      </button>`;
  };

  return `
    <div class="dd-demo-strip">
      <div class="dd-demo-strip-left">
        <span class="dd-tag dd-tag-amber">${esc(t('demoStripLabel'))}</span>
        <span>${esc(t('demoStripNotice'))}</span>
      </div>
      <div class="dd-demo-strip-left">
        <span class="dd-tag ${state.apiConnected ? 'dd-tag-emerald' : 'dd-tag-muted'}">
          ${state.apiConnected ? 'API /api/v2/debt-desk LIVE' : 'CLIENT SEED FALLBACK'}
        </span>
        <span class="dd-tag dd-tag-muted dd-mono">${esc(asset.code)} · ${esc(asset.display_mrr_label)}</span>
      </div>
    </div>

    <header class="dd-header">
      <div class="dd-brand-group">
        <a class="dd-brand" href="/debt-desk/source" data-nav="source">
          <span class="dd-brand-mark">L</span>
          <span>${esc(t('brandTitle'))}</span>
        </a>
        <a class="dd-back-link" href="/">${esc(t('backToExchange'))}</a>
      </div>

      <nav class="dd-nav" aria-label="Debt Desk sections">
        ${navTab('source', t('tabSource'))}
        ${navTab('underwrite', t('tabUnderwrite'))}
        ${navTab('match', t('tabMatch'))}
        ${navTab('nodes', t('tabNodes'))}
        ${navTab('pre-ipo-locked', t('tabPreIpo'), true)}
      </nav>

      <div class="dd-header-controls">
        <div class="dd-lang-switch" role="group" aria-label="Language switch">
          <button type="button" class="dd-lang-btn ${!isZh ? 'is-active' : ''}" data-lang="en">EN</button>
          <button type="button" class="dd-lang-btn ${isZh ? 'is-active' : ''}" data-lang="zh">中文</button>
        </div>
      </div>
    </header>

    <section class="dd-stepper" aria-label="4-step demo workflow">
      ${stepItem(1, 'source', t('step1Title'), t('step1Sub'))}
      ${stepItem(2, 'underwrite', t('step2Title'), t('step2Sub'))}
      ${stepItem(3, 'match', t('step3Title'), t('step3Sub'))}
      ${stepItem(4, 'nodes', t('step4Title'), t('step4Sub'))}
    </section>`;
}

function renderSourcePanel(asset) {
  const isZh = state.lang === 'zh';
  const outreach = state.outreachByAsset[asset.asset_id];
  const card = outreach.anonymized_card;
  const draftText = isZh ? outreach.draft_zh : outreach.draft_en;
  const approved = outreach.dispatch_status === 'APPROVED_QUEUED_DEMO';

  const channelTile = (key, label) => {
    const ch = asset.channels?.[key] || { status: 'READY', handle: 'Mapped', route: 'Direct' };
    const statusClass = ch.status === 'VERIFIED' ? 'dd-tag-emerald' : ch.status === 'WARM' ? 'dd-tag-blue' : 'dd-tag-muted';
    return `
      <button type="button" class="dd-channel-tile ${state.selectedChannel === key ? 'is-selected' : ''}" data-channel="${key}">
        <div class="dd-channel-top">
          <span>${esc(label)}</span>
          <span class="dd-tag ${statusClass}">${esc(ch.status)}</span>
        </div>
        <div class="dd-channel-sub dd-mono">${esc(ch.handle)}</div>
        <div class="dd-channel-sub">${esc(ch.route)}</div>
      </button>`;
  };

  return `
    <div class="dd-page-head">
      <div>
        <h1 class="dd-page-title">${esc(t('p1Title'))}</h1>
        <p class="dd-page-desc">${esc(t('p1Desc'))}</p>
      </div>
      <div class="dd-actions">
        <button type="button" class="dd-btn dd-btn-primary" data-nav="underwrite">
          ${esc(t('nextToUnderwrite'))}
        </button>
      </div>
    </div>

    <div class="dd-grid-2">
      <div>
        <div class="dd-card">
          <div class="dd-card-head">
            <h2 class="dd-card-title">${esc(t('rosterTitle'))}</h2>
            <span class="dd-tag dd-tag-emerald">${state.roster.length} TARGETS</span>
          </div>
          <div class="dd-card-body">
            <div class="dd-roster-list">
              ${state.roster.map((item) => `
                <button type="button" class="dd-roster-item ${item.asset_id === asset.asset_id ? 'is-selected' : ''}" data-select-asset="${esc(item.asset_id)}">
                  <div class="dd-roster-top">
                    <span class="dd-roster-name">${esc(item.company_name)}</span>
                    <span class="dd-roster-mrr">${esc(item.display_mrr_label)}</span>
                  </div>
                  <div class="dd-roster-meta">
                    <span class="dd-mono">${esc(item.domain)} · ${esc(item.tier)}</span>
                    <span>${esc(item.regime === 'GPU_LONG_TERM_LEASE' ? (isZh ? 'GPU 抵押债' : 'GPU Collateral Debt') : (isZh ? '订阅制现金流债' : 'Cashflow Debt'))}</span>
                  </div>
                </button>`).join('')}
            </div>
          </div>
        </div>

        <div class="dd-card">
          <div class="dd-card-head">
            <h2 class="dd-card-title">${esc(t('customTitle'))}</h2>
            <span class="dd-tag dd-tag-muted">OPERATOR: ${esc(state.operatorName)}</span>
          </div>
          <div class="dd-card-body">
            <form id="custom-target-form" class="dd-form-grid">
              <div class="dd-field">
                <label class="dd-label" for="f-operator">${esc(t('operatorLabel'))}</label>
                <input id="f-operator" class="dd-input" value="${esc(state.operatorName)}" placeholder="Hannah">
              </div>
              <div class="dd-field">
                <label class="dd-label" for="f-company">${esc(t('companyLabel'))}</label>
                <input id="f-company" class="dd-input" value="${esc(state.customForm.company_name)}" placeholder="e.g. Synthesia Labs AI">
              </div>
              <div class="dd-field">
                <label class="dd-label" for="f-domain">${esc(t('domainLabel'))}</label>
                <input id="f-domain" class="dd-input dd-mono" value="${esc(state.customForm.domain)}" placeholder="synthesialabs.ai">
              </div>
              <div class="dd-field">
                <label class="dd-label" for="f-mrr">${esc(t('mrrLabel'))}</label>
                <input id="f-mrr" type="number" min="25000" step="any" class="dd-input dd-mono" value="${esc(state.customForm.net_mrr_usd)}">
              </div>
              <div class="dd-field dd-field-full">
                <label class="dd-label" for="f-regime">${esc(t('regimeLabel'))}</label>
                <select id="f-regime" class="dd-select">
                  ${state.regimes.map((r) => `<option value="${esc(r.id)}" ${state.customForm.regime === r.id ? 'selected' : ''}>${esc(isZh ? r.label_zh : r.label_en)}</option>`).join('')}
                </select>
              </div>
              <div class="dd-field dd-field-full">
                <button type="submit" class="dd-btn">${esc(t('addCustomBtn'))}</button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <div>
        <div class="dd-card">
          <div class="dd-card-head">
            <h2 class="dd-card-title">${esc(t('channelsTitle'))}</h2>
            <span class="dd-tag dd-tag-blue dd-mono">${esc(outreach.card_id)}</span>
          </div>
          <div class="dd-card-body">
            <div class="dd-channel-grid">
              ${channelTile('gmail', 'Gmail')}
              ${channelTile('linkedin', 'LinkedIn')}
              ${channelTile('x', 'X (Twitter)')}
            </div>

            <div class="dd-dfy-card">
              <div class="dd-dfy-top">
                <div>
                  <div class="dd-mono" style="font-size:11px;color:var(--emerald);">${esc(card.blind_code)} · ANONYMIZED DFY DEBT CREDIT PREVIEW</div>
                  <div style="font-size:15px;font-weight:700;margin-top:4px;">${esc(isZh ? card.headline_zh : card.headline_en)}</div>
                  <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:3px;">${esc(isZh ? card.collateral_zh : card.collateral_en)}</div>
                </div>
                <div style="display:flex;flex-direction:column;gap:5px;align-items:flex-end;">
                  <span class="dd-tag dd-tag-emerald">${esc(t('dfyBadgeZeroDilution'))}</span>
                  <span class="dd-tag dd-tag-amber">${esc(t('dfyBadgeZeroSellerFee'))}</span>
                </div>
              </div>
              <div class="dd-dfy-grid">
                <div>
                  <div class="dd-dfy-metric-label">${esc(t('dfyMaxLine'))}</div>
                  <div class="dd-dfy-metric-val" style="color:var(--emerald);">${esc(fmtUsd(card.max_credit_line_usd))}</div>
                </div>
                <div>
                  <div class="dd-dfy-metric-label">${esc(t('dfyGrade'))}</div>
                  <div class="dd-dfy-metric-val">Grade ${esc(card.risk_grade)}</div>
                </div>
                <div>
                  <div class="dd-dfy-metric-label">${esc(t('dfyAprBand'))}</div>
                  <div class="dd-dfy-metric-val">${esc(card.suggested_apr_band)}</div>
                </div>
                <div>
                  <div class="dd-dfy-metric-label">${esc(t('dfySweep'))}</div>
                  <div class="dd-dfy-metric-val">${esc(card.suggested_sweep_band)}</div>
                </div>
              </div>
            </div>

            <div class="dd-field">
              <label class="dd-label" for="outreach-draft">${esc(t('draftLabel'))}</label>
              <textarea id="outreach-draft" class="dd-textarea">${esc(draftText)}</textarea>
            </div>

            <div class="dd-actions" style="margin-top:12px;">
              <button type="button" class="dd-btn" id="btn-regenerate-draft" ${state.busyAction === 'draft' ? 'disabled' : ''}>
                ${esc(t('regenerateBtn'))}
              </button>
              <button type="button" class="dd-btn ${approved ? 'dd-btn-primary' : 'dd-btn-amber'}" id="btn-approve-send" ${state.busyAction === 'approve' ? 'disabled' : ''}>
                ${esc(approved ? t('approvedBtn') : t('approveSendBtn'))}
              </button>
              <button type="button" class="dd-btn dd-btn-primary" data-nav="underwrite">
                ${esc(t('nextToUnderwrite'))}
              </button>
            </div>

            ${approved ? `
              <div class="dd-notice dd-notice-emerald">
                <strong>${esc(state.operatorName)} · ${esc(state.selectedChannel.toUpperCase())}</strong> — ${esc(outreach.approved_notice)}
              </div>` : ''}
          </div>
        </div>
      </div>
    </div>`;
}

function renderUnderwritePanel(asset) {
  const isZh = state.lang === 'zh';
  const uw = state.underwritingByAsset[asset.asset_id];
  const m = uw.verified_metrics;
  const sim = uw.simulation;
  const rec = uw.recommendation;

  return `
    <div class="dd-page-head">
      <div>
        <h1 class="dd-page-title">${esc(t('p2Title'))} — ${esc(asset.company_name)}</h1>
        <p class="dd-page-desc">${esc(t('p2Desc'))}</p>
      </div>
      <div class="dd-actions">
        <select id="uw-asset-switcher" class="dd-select" style="width:auto;min-width:210px;" aria-label="Switch target asset">
          ${state.roster.map((r) => `<option value="${esc(r.asset_id)}" ${r.asset_id === asset.asset_id ? 'selected' : ''}>${esc(r.company_name)} (${esc(r.display_mrr_label)})</option>`).join('')}
        </select>
        <button type="button" class="dd-btn dd-btn-primary" data-nav="match">
          ${esc(t('nextToMatch'))}
        </button>
      </div>
    </div>

    <section class="dd-kpi-strip" aria-label="Verified cashflow metrics">
      <div class="dd-kpi">
        <div class="dd-kpi-label">${esc(t('metricMrr'))}</div>
        <div class="dd-kpi-value" style="color:var(--emerald);">${esc(fmtUsd(m.net_mrr_usd))}</div>
        <div class="dd-kpi-sub">${esc(m.payout_provider)}</div>
      </div>
      <div class="dd-kpi">
        <div class="dd-kpi-label">${esc(t('metricRefund'))}</div>
        <div class="dd-kpi-value">${m.refund_rate_pct.toFixed(1)}%</div>
        <div class="dd-kpi-sub">${isZh ? '风控上限 ≤ 3.0%' : 'Policy ceiling ≤ 3.0%'}</div>
      </div>
      <div class="dd-kpi">
        <div class="dd-kpi-label">${esc(t('metricCogs'))}</div>
        <div class="dd-kpi-value">${m.llm_cogs_pct.toFixed(1)}%</div>
        <div class="dd-kpi-sub">${isZh ? `净毛利 ${m.net_contribution_margin_pct}%` : `Net margin ${m.net_contribution_margin_pct}%`}</div>
      </div>
      <div class="dd-kpi">
        <div class="dd-kpi-label">${esc(t('metricGrowth'))}</div>
        <div class="dd-kpi-value" style="color:var(--emerald);">+${m.growth_60d_pct.toFixed(1)}%</div>
        <div class="dd-kpi-sub">${isZh ? '滚动 60 日净留存增速' : 'Trailing 60d verified growth'}</div>
      </div>
      <div class="dd-kpi">
        <div class="dd-kpi-label">${esc(t('metricBankMatch'))}</div>
        <div class="dd-kpi-value">${m.bank_payout_match_pct.toFixed(1)}%</div>
        <div class="dd-kpi-sub">${isZh ? '只读 API 对账通过' : 'Read-only API reconciled'}</div>
      </div>
    </section>

    <div class="dd-grid-underwrite">
      <div class="dd-card">
        <div class="dd-card-head">
          <h2 class="dd-card-title">${esc(t('simTitle'))}</h2>
          <span class="dd-tag dd-tag-emerald">${esc(t('backtestErrorLabel'))} &lt;14% (${sim.historical_backtest_error_pct}% MAPE)</span>
        </div>
        <div class="dd-card-body">
          <div class="dd-regime-tabs" role="group" aria-label="Regime selector">
            ${state.regimes.map((r) => `
              <button type="button" class="dd-regime-btn ${uw.regime === r.id ? 'is-active' : ''}" data-regime="${esc(r.id)}">
                ${esc(isZh ? r.label_zh : r.label_en)}
              </button>`).join('')}
          </div>

          <div class="dd-sim-range">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div>
                <span class="dd-tag dd-tag-blue">${esc(t('simGroupsUnit'))}</span>
                <span class="dd-tag dd-tag-muted" style="margin-left:6px;">${isZh ? `样本库 n=${sim.backtest_cohort_size} (${sim.backtest_window})` : `Cohort n=${sim.backtest_cohort_size} (${sim.backtest_window})`}</span>
              </div>
              <span class="dd-mono" style="font-size:11px;color:var(--ink-secondary);">Entropy: ${sim.divergence_entropy} · ${esc(sim.convergence_status)}</span>
            </div>

            <div class="dd-sim-bar-track" aria-label="P25 to P75 facility convergence band">
              <div class="dd-sim-bar-iqr"></div>
              <div class="dd-sim-bar-median"></div>
            </div>

            <div class="dd-sim-points">
              <span>P25: <strong>${esc(fmtUsd(sim.p25_facility_usd))}</strong></span>
              <span style="color:var(--emerald);">Median Facility: <strong>${esc(fmtUsd(sim.median_facility_usd))}</strong></span>
              <span>P75: <strong>${esc(fmtUsd(sim.p75_facility_usd))}</strong></span>
            </div>
          </div>

          <div class="dd-table-wrap">
            <table class="dd-table">
              <thead>
                <tr>
                  <th>${isZh ? '多代理风控席位' : 'Specialist Agent'}</th>
                  <th>${isZh ? '判定' : 'Verdict'}</th>
                  <th class="dd-num-right">${isZh ? '隐含年化' : 'Implied APR'}</th>
                  <th>${isZh ? '量化依据' : 'Institutional Rationale'}</th>
                </tr>
              </thead>
              <tbody>
                ${sim.agent_votes.map((v) => `
                  <tr>
                    <td>
                      <div class="dd-mono" style="font-weight:700;font-size:11.5px;">${esc(v.agent)}</div>
                      <div style="font-size:11px;color:var(--ink-secondary);">${esc(isZh ? v.label_zh : v.label_en)}</div>
                    </td>
                    <td><span class="dd-tag ${v.verdict === 'PASS' ? 'dd-tag-emerald' : 'dd-tag-amber'}">${esc(v.verdict)}</span></td>
                    <td class="dd-num-right">${v.implied_apr_pct.toFixed(1)}%</td>
                    <td style="color:var(--ink-secondary);font-size:11.5px;">${esc(isZh ? v.note_zh : v.note_en)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="dd-card">
        <div class="dd-card-head">
          <h2 class="dd-card-title">${esc(t('recTitle'))}</h2>
          <span class="dd-tag dd-tag-muted dd-mono">SHADOW_VALUATION</span>
        </div>
        <div class="dd-card-body">
          <div class="dd-rec-hero">
            <div>
              <div class="dd-kpi-label">${esc(t('recMaxLine'))}</div>
              <div class="dd-kpi-value" style="color:var(--emerald);font-size:26px;">${esc(fmtUsd(rec.max_credit_line_usd))}</div>
              <div class="dd-kpi-sub">${asset.regime === 'GPU_LONG_TERM_LEASE' ? '58.0% LTV Senior Secured Facility' : `${rec.mrr_multiple}x Verified Net MRR (4.0x–6.0x Band)`}</div>
            </div>
            <div class="dd-grade-badge grade-${esc(rec.risk_grade)}" title="Deterministic Credit Grade">
              <span>${esc(rec.risk_grade)}</span>
              <span style="font-size:10px;font-weight:600;">${rec.credit_score}/100</span>
            </div>
          </div>

          <div class="dd-kv-list">
            <div class="dd-kv-row">
              <span class="dd-kv-key">${esc(t('recAprBand'))}</span>
              <span class="dd-kv-val" style="color:var(--emerald);">${esc(rec.suggested_apr_band)}</span>
            </div>
            <div class="dd-kv-row">
              <span class="dd-kv-key">${esc(t('recSweepBand'))}</span>
              <span class="dd-kv-val">${esc(rec.suggested_sweep_band)}</span>
            </div>
            <div class="dd-kv-row">
              <span class="dd-kv-key">${esc(t('recTenor'))}</span>
              <span class="dd-kv-val">${rec.suggested_tenor_months} ${isZh ? '个月' : 'Months'}</span>
            </div>
            <div class="dd-kv-row">
              <span class="dd-kv-key">${esc(t('recDscr'))}</span>
              <span class="dd-kv-val">${rec.dscr_coverage}x</span>
            </div>
            <div class="dd-kv-row">
              <span class="dd-kv-key">${esc(t('recSellerFee'))}</span>
              <span class="dd-kv-val" style="color:var(--emerald);">0.0% ($0)</span>
            </div>
          </div>

          <div class="dd-notice dd-notice-amber" style="font-size:11.5px;">
            <span class="dd-mono">Snapshot SHA-256:</span> ${esc(String(sim.input_snapshot_hash).slice(0, 28))}…
          </div>

          <div class="dd-actions" style="margin-top:14px;">
            <button type="button" class="dd-btn" id="btn-rerun-underwrite" ${state.busyAction === 'underwrite' ? 'disabled' : ''}>
              ${esc(t('rerunQuoteBtn'))}
            </button>
            <button type="button" class="dd-btn dd-btn-primary" data-nav="match">
              ${esc(t('nextToMatch'))}
            </button>
          </div>
        </div>
      </div>
    </div>`;
}

function renderMatchPanel(asset) {
  const isZh = state.lang === 'zh';
  const book = rankBids(state.orderbookByAsset[asset.asset_id] || []);
  const lockState = state.escrowLockByAsset[asset.asset_id];
  const draftAmount = Number(state.bidDraft.amount_usdc || 0);
  const previewBuyerFee = Math.round(draftAmount * BUYER_CLOSING_FEE_RATIO * 100) / 100;
  const previewNodePool = Math.round(previewBuyerFee * NODE_ALLOCATION_RATIO * 100) / 100;

  return `
    <div class="dd-page-head">
      <div>
        <h1 class="dd-page-title">${esc(t('p3Title'))} — ${esc(asset.company_name)}</h1>
        <p class="dd-page-desc">${esc(t('p3Desc'))}</p>
      </div>
      <div class="dd-actions">
        <select id="match-asset-switcher" class="dd-select" style="width:auto;min-width:210px;" aria-label="Switch asset orderbook">
          ${state.roster.map((r) => `<option value="${esc(r.asset_id)}" ${r.asset_id === asset.asset_id ? 'selected' : ''}>${esc(r.company_name)} (${esc(r.display_mrr_label)})</option>`).join('')}
        </select>
        <button type="button" class="dd-btn dd-btn-primary" data-nav="nodes">
          ${esc(t('nextToNodes'))}
        </button>
      </div>
    </div>

    <div class="dd-grid-match">
      <div>
        <div class="dd-card">
          <div class="dd-card-head">
            <h2 class="dd-card-title">${esc(t('orderbookTitle'))}</h2>
            <span class="dd-tag dd-tag-emerald">${book.length} LIVE OFFERS</span>
          </div>
          <div class="dd-card-body" style="padding:0;">
            <div class="dd-table-wrap">
              <table class="dd-table">
                <thead>
                  <tr>
                    <th>${esc(t('colRank'))}</th>
                    <th>${esc(t('colBidder'))}</th>
                    <th class="dd-num-right">${esc(t('colAmount'))}</th>
                    <th class="dd-num-right">${esc(t('colApr'))}</th>
                    <th class="dd-num-right">${esc(t('colCap'))}</th>
                    <th class="dd-num-right">${esc(t('colSweep'))}</th>
                    <th class="dd-num-right">${esc(t('colTenor'))}</th>
                    <th class="dd-num-right">${esc(t('colSpeed'))}</th>
                    <th>${esc(t('colCompliance'))}</th>
                    <th>${esc(t('colAction'))}</th>
                  </tr>
                </thead>
                <tbody>
                  ${book.map((bid, idx) => {
                    const isBest = idx === 0;
                    const isLocked = bid.status === 'ESCROW_RESERVED';
                    return `
                      <tr class="${isBest ? 'is-best' : ''}">
                        <td>
                          <span class="dd-tag ${isBest ? 'dd-tag-emerald' : 'dd-tag-muted'}">#${idx + 1}${isBest ? ' BEST' : ''}</span>
                        </td>
                        <td>
                          <div style="font-weight:600;">${esc(bid.bidder_name)}</div>
                          <div class="dd-mono" style="font-size:10.5px;color:var(--ink-secondary);">${esc(bid.node_code.replace(/_/g, ' '))}</div>
                        </td>
                        <td class="dd-num-right">${esc(fmtUsd(bid.amount_usdc))}</td>
                        <td class="dd-num-right" style="color:${isBest ? 'var(--emerald)' : 'var(--ink-primary)'};font-weight:700;">${bid.proposed_apr_pct.toFixed(1)}%</td>
                        <td class="dd-num-right">${bid.return_cap_multiple.toFixed(2)}x</td>
                        <td class="dd-num-right">${bid.monthly_sweep_pct.toFixed(1)}%</td>
                        <td class="dd-num-right">${bid.tenor_months}m</td>
                        <td class="dd-num-right">${bid.settlement_hours}h</td>
                        <td>
                          <span class="dd-tag ${bid.ncnda_signed && bid.is_external_buyer ? 'dd-tag-emerald' : 'dd-tag-crimson'}">
                            ${bid.ncnda_signed ? 'NCNDA' : 'NO-NCNDA'} · ${bid.is_external_buyer ? 'EXT' : 'INT'}
                          </span>
                        </td>
                        <td>
                          <button type="button" class="dd-btn dd-btn-sm ${isLocked ? 'dd-btn-amber' : 'dd-btn-primary'}" data-accept-bid="${esc(bid.bid_id)}" ${state.busyAction === 'accept-' + bid.bid_id ? 'disabled' : ''}>
                            ${esc(isLocked ? t('acceptedLockBadge') : t('acceptLockBtn'))}
                          </button>
                        </td>
                      </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        ${lockState ? `
          <div class="dd-card">
            <div class="dd-card-head">
              <h2 class="dd-card-title">${esc(t('gateCardTitle'))}</h2>
              <span class="dd-tag ${lockState.gate_passed ? 'dd-tag-emerald' : 'dd-tag-crimson'}">
                ${lockState.gate_passed ? 'COMPLIANCE GATES PASSED' : 'GATE BLOCKED (422)'}
              </span>
            </div>
            <div class="dd-card-body">
              <div class="dd-kv-list">
                <div class="dd-kv-row">
                  <span class="dd-kv-key">NCNDA (24m + 180d Fee Tail)</span>
                  <span class="dd-kv-val" style="color:${lockState.checks.ncnda_24m_and_180d_fee_tail ? 'var(--emerald)' : 'var(--crimson)'};">
                    ${lockState.checks.ncnda_24m_and_180d_fee_tail ? 'VERIFIED PASS' : 'BLOCKED · UNSIGNED'}
                  </span>
                </div>
                <div class="dd-kv-row">
                  <span class="dd-kv-key">${isZh ? '外部买方资金占比 (≥50% 门槛)' : 'External Buyer Ratio (≥50% Gate)'}</span>
                  <span class="dd-kv-val" style="color:${lockState.checks.external_buyer_ratio_passed ? 'var(--emerald)' : 'var(--crimson)'};">
                    ${Math.round(lockState.checks.external_buyer_ratio * 100)}% ${lockState.checks.external_buyer_ratio_passed ? 'PASS' : 'BLOCKED (<50%)'}
                  </span>
                </div>
                ${lockState.reservation ? `
                  <div class="dd-kv-row">
                    <span class="dd-kv-key">${isZh ? '锁仓流水号 / 状态' : 'Deal Reservation / State'}</span>
                    <span class="dd-kv-val dd-mono">${esc(lockState.reservation.deal_ref)} · ${esc(lockState.reservation.deal_state)}</span>
                  </div>
                  <div class="dd-kv-row">
                    <span class="dd-kv-key">${isZh ? '节点 40% 成交后费用分配 (待 72h 冷静期)' : 'Node 40% Post-Deal Fee Allocation (72h Cooling)'}</span>
                    <span class="dd-kv-val" style="color:var(--emerald);">+${esc(fmtUsd(lockState.reservation.post_deal_fee_pool_usdc))} USDC (${esc(lockState.reservation.node_code.replace(/_/g, ' '))})</span>
                  </div>
                  <div class="dd-kv-row">
                    <span class="dd-kv-key">${isZh ? '已结算托管回执' : 'Settled Escrow Receipt Issued'}</span>
                    <span class="dd-kv-val" style="color:var(--amber);">FALSE (DEMO_SEED_MODE · PENDING WIRE)</span>
                  </div>` : ''}
              </div>
              <div class="dd-notice ${lockState.gate_passed ? 'dd-notice-emerald' : 'dd-notice-crimson'}">
                ${lockState.reservation
                  ? esc(isZh ? lockState.reservation.escrow_notice_zh : lockState.reservation.escrow_notice_en)
                  : esc(isZh ? '合规门禁拦截：必须同时满足 NCNDA 已签且外部买方资金占比 ≥50% 才可进入托管锁仓。' : 'Compliance gate blocked: Both NCNDA execution and ≥50% verified external buyer capital are mandatory before locking escrow.')}
              </div>
              ${lockState.gate_passed ? `
                <div class="dd-actions" style="margin-top:12px;">
                  <button type="button" class="dd-btn dd-btn-primary" data-nav="nodes">${esc(t('nextToNodes'))}</button>
                </div>` : ''}
            </div>
          </div>` : ''}
      </div>

      <div class="dd-card">
        <div class="dd-card-head">
          <h2 class="dd-card-title">${esc(t('bidFormTitle'))}</h2>
          <span class="dd-tag dd-tag-blue">REVERSE AUCTION</span>
        </div>
        <div class="dd-card-body">
          <form id="reverse-bid-form" class="dd-form-grid">
            <div class="dd-field dd-field-full">
              <label class="dd-label" for="bid-node">${esc(t('nodeSelectLabel'))}</label>
              <select id="bid-node" class="dd-select">
                ${state.communityNodes.map((n) => `<option value="${esc(n.node_code)}" ${state.bidDraft.node_code === n.node_code ? 'selected' : ''}>${esc(isZh ? n.display_name_zh : n.display_name_en)} — ${esc(n.lead_desk)}</option>`).join('')}
              </select>
            </div>
            <div class="dd-field dd-field-full">
              <label class="dd-label" for="bid-name">${esc(t('bidderNameLabel'))}</label>
              <input id="bid-name" class="dd-input" value="${esc(state.bidDraft.bidder_name)}">
            </div>
            <div class="dd-field">
              <label class="dd-label" for="bid-amount">${esc(t('bidAmountLabel'))}</label>
              <input id="bid-amount" type="number" min="25000" step="any" class="dd-input dd-mono" value="${esc(state.bidDraft.amount_usdc)}">
            </div>
            <div class="dd-field">
              <label class="dd-label" for="bid-apr">${esc(t('bidAprLabel'))}</label>
              <input id="bid-apr" type="number" min="5" max="45" step="any" class="dd-input dd-mono" value="${esc(state.bidDraft.proposed_apr_pct)}">
            </div>
            <div class="dd-field">
              <label class="dd-label" for="bid-cap">${esc(t('bidCapLabel'))}</label>
              <input id="bid-cap" type="number" min="1.04" max="2.0" step="any" class="dd-input dd-mono" value="${esc(state.bidDraft.return_cap_multiple)}">
            </div>
            <div class="dd-field">
              <label class="dd-label" for="bid-sweep">${esc(t('bidSweepLabel'))}</label>
              <input id="bid-sweep" type="number" min="5" max="40" step="any" class="dd-input dd-mono" value="${esc(state.bidDraft.monthly_sweep_pct)}">
            </div>
            <div class="dd-field">
              <label class="dd-label" for="bid-tenor">${esc(t('bidTenorLabel'))}</label>
              <input id="bid-tenor" type="number" min="3" max="36" step="1" class="dd-input dd-mono" value="${esc(state.bidDraft.tenor_months)}">
            </div>
            <div class="dd-field">
              <label class="dd-label" for="bid-speed">${esc(t('bidSpeedLabel'))}</label>
              <input id="bid-speed" type="number" min="4" max="168" step="1" class="dd-input dd-mono" value="${esc(state.bidDraft.settlement_hours)}">
            </div>
            <div class="dd-field dd-field-full">
              <label class="dd-check-row">
                <input id="bid-external" type="checkbox" ${state.bidDraft.is_external_buyer ? 'checked' : ''}>
                <span>${esc(t('bidExternalCheck'))}</span>
              </label>
            </div>
            <div class="dd-field dd-field-full">
              <label class="dd-check-row">
                <input id="bid-ncnda" type="checkbox" ${state.bidDraft.ncnda_signed ? 'checked' : ''}>
                <span>${esc(t('bidNcndaCheck'))}</span>
              </label>
            </div>

            <div class="dd-field dd-field-full">
              <div class="dd-notice dd-notice-emerald" style="margin-top:2px;">
                <div style="font-size:11px;color:var(--ink-secondary);">${esc(t('previewAllocationLabel'))}</div>
                <div class="dd-mono" style="font-size:15px;font-weight:700;color:var(--emerald);margin-top:3px;">
                  +${esc(fmtUsd(previewNodePool))} USDC <span style="font-size:11px;color:var(--ink-secondary);font-weight:400;">(40% × ${esc(fmtUsd(previewBuyerFee))} buyer closing fee)</span>
                </div>
              </div>
            </div>

            <div class="dd-field dd-field-full">
              <button type="submit" class="dd-btn dd-btn-primary" style="width:100%;" ${state.busyAction === 'bid' ? 'disabled' : ''}>
                ${esc(t('submitBidBtn'))}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>`;
}

function renderNodesPanel() {
  const isZh = state.lang === 'zh';
  const totals = state.communityNodes.reduce(
    (acc, n) => ({
      stake: acc.stake + n.self_anchored_stake_usdc,
      volume: acc.volume + n.distributed_volume_usdc,
      feePool: acc.feePool + n.post_deal_fee_pool_usdc,
      points: acc.points + n.genesis_node_points,
    }),
    { stake: 0, volume: 0, feePool: 0, points: 0 }
  );

  return `
    <div class="dd-page-head">
      <div>
        <h1 class="dd-page-title">${esc(t('p4Title'))}</h1>
        <p class="dd-page-desc">${esc(t('p4Desc'))}</p>
      </div>
      <div class="dd-actions">
        <span class="dd-tag dd-tag-emerald">SKIN-IN-THE-GAME CO-ANCHOR ACTIVE</span>
      </div>
    </div>

    <section class="dd-kpi-strip dd-kpi-strip-4" aria-label="Community node totals">
      <div class="dd-kpi">
        <div class="dd-kpi-label">${esc(t('kpiStake'))}</div>
        <div class="dd-kpi-value">${esc(fmtUsd(totals.stake))}</div>
        <div class="dd-kpi-sub">${isZh ? '4 大区域节点自有风险共担质押' : 'First-loss USDC co-anchor across 4 nodes'}</div>
      </div>
      <div class="dd-kpi">
        <div class="dd-kpi-label">${esc(t('kpiVolume'))}</div>
        <div class="dd-kpi-value">${esc(fmtUsd(totals.volume))}</div>
        <div class="dd-kpi-sub">${isZh ? '本地合格机构与社区买方累计分销' : 'Verified regional syndicate volume'}</div>
      </div>
      <div class="dd-kpi">
        <div class="dd-kpi-label">${esc(t('kpiFeePool'))}</div>
        <div class="dd-kpi-value" style="color:var(--emerald);">${esc(fmtUsd(totals.feePool))}</div>
        <div class="dd-kpi-sub">${isZh ? '成交交割后实时按 40% 记账分配' : '40% of verified buyer closing fee pool'}</div>
      </div>
      <div class="dd-kpi">
        <div class="dd-kpi-label">${esc(t('kpiPoints'))}</div>
        <div class="dd-kpi-value">${totals.points.toLocaleString('en-US')}</div>
        <div class="dd-kpi-sub">${isZh ? '创世节点治理与额度优先权积分' : 'Genesis allocation & priority points'}</div>
      </div>
    </section>

    <div class="dd-card">
      <div class="dd-card-head">
        <h2 class="dd-card-title">${esc(t('nodeTableTitle'))}</h2>
        <span class="dd-tag dd-tag-muted">72H POST-CLOSING COOLING GUARD</span>
      </div>
      <div class="dd-card-body" style="padding:0;">
        <div class="dd-table-wrap">
          <table class="dd-table">
            <thead>
              <tr>
                <th>${esc(t('colNode'))}</th>
                <th class="dd-num-right">${esc(t('colStake'))}</th>
                <th class="dd-num-right">${esc(t('colVolume'))}</th>
                <th class="dd-num-right">${esc(t('colFeeSplit'))}</th>
                <th class="dd-num-right">${esc(t('colCooling'))}</th>
                <th class="dd-num-right">${esc(t('colPoints'))}</th>
                <th class="dd-num-right">${esc(t('colDeals'))}</th>
              </tr>
            </thead>
            <tbody>
              ${state.communityNodes.map((n) => {
                const delta = state.nodeDeltaByCode[n.node_code] || 0;
                const isHighlight = state.lastHighlightedNode === n.node_code;
                return `
                  <tr class="${isHighlight ? 'is-best' : ''}">
                    <td>
                      <div style="font-weight:700;">
                        ${esc(isZh ? n.display_name_zh : n.display_name_en)}
                        ${delta > 0 ? `<span class="dd-tag dd-tag-emerald" style="margin-left:6px;">+${esc(fmtUsd(delta))} LIVE</span>` : ''}
                      </div>
                      <div style="font-size:11px;color:var(--ink-secondary);">${esc(n.region)} · ${esc(n.lead_desk)}</div>
                    </td>
                    <td class="dd-num-right">${esc(fmtUsd(n.self_anchored_stake_usdc))} USDC</td>
                    <td class="dd-num-right">${esc(fmtUsd(n.distributed_volume_usdc))} USDC</td>
                    <td class="dd-num-right" style="color:var(--emerald);font-weight:700;">${esc(fmtUsd(n.post_deal_fee_pool_usdc))} USDC</td>
                    <td class="dd-num-right" style="color:var(--amber);">${esc(fmtUsd(n.cooling_72h_pending_usdc))} USDC</td>
                    <td class="dd-num-right">${n.genesis_node_points.toLocaleString('en-US')} pts</td>
                    <td class="dd-num-right">${n.active_deals} / ${n.external_lp_count} LPs</td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="dd-locked-box">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <div style="font-size:14px;font-weight:700;color:var(--amber);">
          &#x1F512; ${esc(t('lockedSectionTitle'))}
        </div>
        <span class="dd-tag dd-tag-amber">${esc(t('lockedBadge'))}</span>
      </div>
      <p style="margin:8px 0 0;color:var(--ink-secondary);font-size:12.5px;max-width:860px;">
        ${esc(t('lockedDesc'))}
      </p>
    </div>`;
}

function renderLockedPreIpoPanel() {
  const isZh = state.lang === 'zh';
  return `
    <div class="dd-page-head">
      <div>
        <h1 class="dd-page-title">&#x1F512; ${esc(t('lockedSectionTitle'))}</h1>
        <p class="dd-page-desc">${esc(t('lockedDesc'))}</p>
      </div>
      <div class="dd-actions">
        <button type="button" class="dd-btn dd-btn-primary" data-nav="source">${esc(t('returnToActiveBtn'))}</button>
      </div>
    </div>

    <div class="dd-locked-box">
      <div class="dd-kv-list">
        <div class="dd-kv-row">
          <span class="dd-kv-key">${isZh ? '一期可执行范围（当前上线）' : 'Phase 1 Executable Scope (Active Today)'}</span>
          <span class="dd-kv-val" style="color:var(--emerald);">${isZh ? 'AI 现金流债务 (MRR 质押) + AI 数据中心 GPU 抵押债' : 'AI Cashflow Debt (Verified MRR) + AI Data Center / GPU Collateral Debt'}</span>
        </div>
        <div class="dd-kv-row">
          <span class="dd-kv-key">${isZh ? '二期锁定模块' : 'Phase 2 Locked Module'}</span>
          <span class="dd-kv-val" style="color:var(--amber);">${isZh ? 'Pre-IPO 股权二级份额（待持牌券商 / ATS 额度对接）' : 'Pre-IPO Secondary Equity Blocks (Pending Licensed Broker-Dealer / ATS Allocation)'}</span>
        </div>
        <div class="dd-kv-row">
          <span class="dd-kv-key">${isZh ? '合规隔离策略' : 'Regulatory Isolation Policy'}</span>
          <span class="dd-kv-val">${isZh ? '禁止在一期页面展示未获批股权认购按钮或模拟成交回执' : 'Zero unallocated equity order intake or simulated settlement receipts in Phase 1'}</span>
        </div>
      </div>
    </div>`;
}

function renderFooter() {
  const tables = state.schemaBinding?.target_tables || ['loka_v2.cashflow_assets', 'loka_v2.deals', 'loka_v2.shadow_valuations', 'loka_v2.payout_ledger'];
  return `
    <footer class="dd-schema-bar">
      <div>
        <span class="dd-mono">POSTGRES SCHEMA TARGETS:</span>
        <span class="dd-mono" style="color:var(--ink-primary);margin-left:6px;">${esc(tables.join(' · '))}</span>
      </div>
      <div class="dd-mono">
        MODE: <span style="color:var(--amber);">DEMO_SEED_MODE</span> · ESCROW RECEIPTS: <span style="color:var(--emerald);">STRICTLY NON-SIMULATED</span>
      </div>
    </footer>`;
}

function render() {
  const root = document.getElementById('debt-desk-root');
  if (!root) return;
  const asset = getSelectedAsset();
  ensureAssetModels(asset);

  let panelHtml = '';
  if (state.route === 'source') panelHtml = renderSourcePanel(asset);
  else if (state.route === 'underwrite') panelHtml = renderUnderwritePanel(asset);
  else if (state.route === 'match') panelHtml = renderMatchPanel(asset);
  else if (state.route === 'nodes') panelHtml = renderNodesPanel();
  else panelHtml = renderLockedPreIpoPanel();

  root.innerHTML = `
    ${renderHeader(asset)}
    <main class="dd-main">
      ${panelHtml}
      ${renderFooter()}
    </main>`;

  bindEvents();
}

function bindEvents() {
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      navigate(el.dataset.nav);
    });
  });

  document.querySelectorAll('[data-lang]').forEach((el) => {
    el.addEventListener('click', () => {
      state.lang = el.dataset.lang;
      render();
    });
  });

  document.querySelectorAll('[data-select-asset]').forEach((el) => {
    el.addEventListener('click', () => handleSelectAsset(el.dataset.selectAsset));
  });

  document.querySelectorAll('[data-channel]').forEach((el) => {
    el.addEventListener('click', () => {
      state.selectedChannel = el.dataset.channel;
      handleGenerateOutreach();
    });
  });

  const btnRegen = document.getElementById('btn-regenerate-draft');
  if (btnRegen) btnRegen.addEventListener('click', () => handleGenerateOutreach());

  const btnApprove = document.getElementById('btn-approve-send');
  if (btnApprove) btnApprove.addEventListener('click', () => handleApproveOutreach());

  const draftArea = document.getElementById('outreach-draft');
  if (draftArea) {
    draftArea.addEventListener('input', () => {
      const asset = getSelectedAsset();
      if (state.lang === 'zh') state.outreachByAsset[asset.asset_id].draft_zh = draftArea.value;
      else state.outreachByAsset[asset.asset_id].draft_en = draftArea.value;
    });
  }

  const customForm = document.getElementById('custom-target-form');
  if (customForm) {
    const syncCustom = () => {
      state.operatorName = document.getElementById('f-operator')?.value || 'Hannah';
      state.customForm.company_name = document.getElementById('f-company')?.value || '';
      state.customForm.domain = document.getElementById('f-domain')?.value || '';
      state.customForm.net_mrr_usd = Number(document.getElementById('f-mrr')?.value || 150000);
      state.customForm.regime = document.getElementById('f-regime')?.value || 'US_B2B_SAAS';
    };
    customForm.addEventListener('input', syncCustom);
    customForm.addEventListener('submit', (e) => {
      syncCustom();
      handleCustomTargetSubmit(e);
    });
  }

  document.querySelectorAll('[data-regime]').forEach((el) => {
    el.addEventListener('click', () => handleSwitchRegime(el.dataset.regime));
  });

  const btnRerunUw = document.getElementById('btn-rerun-underwrite');
  if (btnRerunUw) btnRerunUw.addEventListener('click', () => handleRunUnderwriting());

  const uwSwitcher = document.getElementById('uw-asset-switcher');
  if (uwSwitcher) {
    uwSwitcher.addEventListener('change', () => navigate('underwrite', uwSwitcher.value));
  }

  const matchSwitcher = document.getElementById('match-asset-switcher');
  if (matchSwitcher) {
    matchSwitcher.addEventListener('change', () => {
      state.selectedAssetId = matchSwitcher.value;
      const asset = getSelectedAsset();
      ensureAssetModels(asset);
      syncBidDraftToAsset(asset);
      navigate('match', matchSwitcher.value);
    });
  }

  const bidForm = document.getElementById('reverse-bid-form');
  if (bidForm) {
    const syncBid = (rerenderPreview = false) => {
      const nodeCode = document.getElementById('bid-node')?.value || 'SG_NODE';
      if (nodeCode !== state.bidDraft.node_code) {
        const nodeObj = state.communityNodes.find((n) => n.node_code === nodeCode);
        if (nodeObj) {
          state.bidDraft.bidder_name = `${nodeObj.lead_desk} (Live Bid)`;
        }
      }
      state.bidDraft.node_code = nodeCode;
      state.bidDraft.bidder_name = document.getElementById('bid-name')?.value || state.bidDraft.bidder_name;
      state.bidDraft.amount_usdc = Number(document.getElementById('bid-amount')?.value || 0);
      state.bidDraft.proposed_apr_pct = Number(document.getElementById('bid-apr')?.value || 16.5);
      state.bidDraft.return_cap_multiple = Number(document.getElementById('bid-cap')?.value || 1.2);
      state.bidDraft.monthly_sweep_pct = Number(document.getElementById('bid-sweep')?.value || 18);
      state.bidDraft.tenor_months = Number(document.getElementById('bid-tenor')?.value || 12);
      state.bidDraft.settlement_hours = Number(document.getElementById('bid-speed')?.value || 18);
      state.bidDraft.is_external_buyer = Boolean(document.getElementById('bid-external')?.checked);
      state.bidDraft.ncnda_signed = Boolean(document.getElementById('bid-ncnda')?.checked);
      if (rerenderPreview) render();
    };
    bidForm.addEventListener('change', () => syncBid(true));
    bidForm.addEventListener('submit', (e) => {
      syncBid(false);
      handleSubmitBid(e);
    });
  }

  document.querySelectorAll('[data-accept-bid]').forEach((el) => {
    el.addEventListener('click', () => handleAcceptBid(el.dataset.acceptBid));
  });
}

window.addEventListener('popstate', () => {
  const parsed = parsePath(location.pathname);
  if (parsed.assetId && state.roster.some((a) => a.asset_id === parsed.assetId)) {
    state.selectedAssetId = parsed.assetId;
  }
  state.route = parsed.route;
  render();
});

bootstrap();
