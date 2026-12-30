// Loka V15 — Pure Monochrome Black/White AI-Native Exchange UI
// Structure:
//   [1] Exchange Platform (4 clean pages): Markets (Cashflow + Data Center/GPU Debt + Extensible) | Agent Arena | AIUSD-MCP Plugin Landing | Nodes & Listing
//   [2] My Twin Side Panel (collapsible, identical capabilities packaged as AIUSD-MCP plugin)

import {
  AGENT_VAULTS,
  LOCAL_NODES,
  PREIPO_POOLS,
  computeNodeYieldBreakdown,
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
import {
  renderAmmStage,
  renderPreipoStage,
  renderVaultStage,
} from './charts.js';
import {
  ARENA_AGENTS,
  ASSET_CLASSES,
  COMPUTE_POOLS,
  buildMcpPluginConfig,
  computeGpuExitSettlement,
  computeGpuLoanProjection,
} from './compute.js';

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
export function renderV15App(state, helpers) {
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
