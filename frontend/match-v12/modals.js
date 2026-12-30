// Loka V12 — Interactive Modals, Drawers & 90-Second Investor Pitch Walkthrough Bar
// Includes: Twin Fill Modal, Pre-IPO Proof Drawer, Issuer ≥$500K Calculator,
// Vault Settlement Receipt Modal, JP/KR Local Node Application Sandbox Drawer

import {
  ISSUER_TIERS,
  PREIPO_POOLS,
  buildPreipoOrderbook,
  computeIssuerListingPlan,
  computeNodeTierAuto,
  computeNodeYieldBreakdown,
  computePoolPricing,
  esc,
  fmtCompact,
  fmtSignedUsd,
  fmtUsd,
  shortHash,
} from './data.js';

export const WALKTHROUGH_ACTS = [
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

export function renderWalkthroughBar(state) {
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

export function renderModalHost(state, helpers) {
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
