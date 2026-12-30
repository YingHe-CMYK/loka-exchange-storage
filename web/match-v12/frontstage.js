// Loka V14 — Calm, Eye-Friendly AI-Native User Frontstage (Mercury × Perplexity × Ramp)
// Strictly separates Human-First Wealth/Trading Frontstage from Developer/Quant/Ops Backstage
// Zero developer jargon on Frontstage; 100% real quant math & Buy/Sell execution under the hood

import {
  AGENT_VAULTS,
  PREIPO_POOLS,
  computePoolPricing,
  computePortfolioSummary,
  computePreipoSnapshot,
  computeVaultSnapshot,
  computeWaterfallScenarios,
  computeYieldBenchmark,
  esc,
  fmtCompact,
  fmtSignedUsd,
  fmtUsd,
} from './data.js';
import { MIN_PREIPO_BASE_USD } from './swarm.js';

export const FRONT_QUICK_INTENTS = [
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
export function renderFrontstage(state, helpers) {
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
