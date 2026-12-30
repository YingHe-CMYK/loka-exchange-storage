// Loka V11 — World-Class A2A Privacy Exchange Terminal
// Partitioned incremental DOM engine + Complete Buy/Positions/Sell/45d-Holdback Ledger + Live A2A Tape + Actionable Copilot

import {
  AGENT_VAULTS,
  LOCAL_NODES,
  PREIPO_POOLS,
  SEED_FALLBACK_ASSETS,
  clamp,
  computeNodeYield,
  computePoolPricing,
  computePreipoSnapshot,
  computeVaultSnapshot,
  esc,
  fmtCompact,
  fmtSignedUsd,
  fmtUsd,
  normalizeDiscoveryProject,
  shortHash,
} from './match-v11/data.js?v=11';
import {
  renderAmmChart,
  renderMcpAndNodeStage,
  renderPreipoChart,
  renderSparkline,
  renderVaultChart,
} from './match-v11/charts.js?v=11';
import {
  MCP_CONFIG_SNIPPET,
  buildCopilotReply,
  buildInitialTape,
  buildMcpRpcPayload,
  generateLiveTapeEvent,
  nowTimeStr,
} from './match-v11/copilot.js?v=11';

const STORAGE_KEY = 'loka_a2a_v11_state';

function loadPersisted() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.schemaVersion !== 11) return null;
    return parsed;
  } catch {
    return null;
  }
}

const persisted = loadPersisted();

const state = {
  schemaVersion: 11,
  theme: persisted?.theme === 'light' ? 'light' : 'dark',
  lang: persisted?.lang === 'en' ? 'en' : 'zh',
  market: ['amm', 'preipo', 'vault', 'mcp'].includes(persisted?.market) ? persisted.market : 'amm',
  side: 'buy',
  zkpPrivate: true,
  orderMode: 'market', // 'market' | 'twin_limit'
  vaultChannel: 'direct',
  dataSource: 'LOADING',
  signedIn: false,

  wallet: {
    aiusdBalance: Number.isFinite(persisted?.wallet?.aiusdBalance) ? persisted.wallet.aiusdBalance : 50000,
    gasRebateSavedUsd: Number.isFinite(persisted?.wallet?.gasRebateSavedUsd) ? persisted.wallet.gasRebateSavedUsd : 14.8,
  },
  positions: Array.isArray(persisted?.positions) ? persisted.positions : [],
  pendingHoldbacks: Array.isArray(persisted?.pendingHoldbacks) ? persisted.pendingHoldbacks : [],
  orders: Array.isArray(persisted?.orders) ? persisted.orders : [],
  vaultContributions: persisted?.vaultContributions && typeof persisted.vaultContributions === 'object' ? persisted.vaultContributions : {},
  vaultSimActivity: {},

  projects: [],
  boardQuery: '',
  sortBy: 'rev', // 'rev' | 'yield' | 'depth'
  selectedAmmDomain: null,
  selectedPreipoId: PREIPO_POOLS[0].id,
  selectedVaultId: AGENT_VAULTS[0].id,
  selectedNodeId: LOCAL_NODES[0].id,

  stressRatio: 1.0,
  hoverAmmT: null,
  preipoOtcShockBps: 0,
  faceValue: 5000,
  preipoQtyUsd: 5000,
  vaultAmtUsd: 10000,
  nodeVolUsd: 5000000,
  nodeFeeRateModel: 'blended',
  nodeAllocPct: 45,

  benchTab: 'copilot', // 'copilot' | 'tape' | 'portfolio'
  portfolioSubTab: 'positions', // 'positions' | 'holdbacks' | 'orders'
  tapeViewMode: 'blind', // 'blind' | 'hash'
  tapePaused: false,
  tapeEvents: [],
  tapeSeq: 1,

  mcpLogs: [],
  mcpSyncToPortfolio: true,

  messages: [],
  calcU: 200000,
  calcM: 20000,
  calcQ: 0.99,
  calcOverlayEnabled: false,
};

function savePersisted() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 11,
        theme: state.theme,
        lang: state.lang,
        market: state.market,
        wallet: state.wallet,
        positions: state.positions,
        pendingHoldbacks: state.pendingHoldbacks,
        orders: state.orders.slice(0, 60),
        vaultContributions: state.vaultContributions,
      })
    );
  } catch {
    // Ignore quota errors in private browsing
  }
}

// Helpers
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
  return LOCAL_NODES.find((n) => n.id === state.selectedNodeId) || LOCAL_NODES[0];
}

const helpers = { getSelectedAmm, getSelectedPreipo, getSelectedVault, getSelectedNode };

function syncCalcFromAmm() {
  const co = getSelectedAmm();
  if (!co) return;
  const pr = computePoolPricing(co, state.stressRatio);
  state.calcU = pr.U;
  state.calcM = pr.m;
  state.calcQ = pr.q;
}

function showToast(msg, variant = 'ok') {
  const host = document.getElementById('lkToastHost');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `lk-toast ${variant === 'warn' ? 'is-warn' : ''}`;
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function pushTapeEvent(ev) {
  state.tapeEvents.unshift(ev);
  if (state.tapeEvents.length > 36) state.tapeEvents.length = 36;
  patchTape();
  if (state.benchTab === 'tape') patchBenchBody();
}

// Apply theme immediately
function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
}

// Load real /api/discovery + session check (graceful fallback, zero 401 console errors)
async function loadMarketData() {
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
  } else {
    state.projects = SEED_FALLBACK_ASSETS.map((item, idx) => normalizeDiscoveryProject(item, idx)).filter(Boolean);
    state.dataSource = 'DEMO_SEED_FALLBACK';
  }

  state.signedIn = Boolean(acctRes.status === 'fulfilled' && acctRes.value?.user_id);
  if (!state.selectedAmmDomain && state.projects.length) {
    state.selectedAmmDomain = state.projects[0].domain;
  }
  syncCalcFromAmm();
  state.tapeEvents = buildInitialTape(state.projects, state.lang);

  // Seed initial welcome Copilot card
  if (state.messages.length === 0) {
    const isZh = state.lang === 'zh';
    state.messages.push({
      role: 'ai',
      text: isZh
        ? '欢迎进入 Loka A2A 隐私交易终端。左侧可随时切换真实核验标的，上方可拖动滑块实测 P = qᵗ 压力定价，右侧可直接 Buy / Sell 并实时追踪持仓与 45 天锁定期。输入预算或点击下方快捷指令即可调用副驾驶。'
        : 'Welcome to Loka A2A Privacy Terminal. Pick any verified market on the left, drag the live stress slider on the curve above, or execute Buy / Sell on the right with full portfolio tracking.',
    });
  }
}

/* ============================================================
 * PARTITIONED RENDERERS (ZERO FULL-PAGE TEARDOWN)
 * ============================================================ */

function mountShell() {
  const root = document.getElementById('match-root');
  if (!root) return;
  root.innerHTML = `
    <div class="lk-shell">
      <header class="lk-topbar" id="lkTopbar"></header>
      <div class="lk-tape-bar" id="lkTapeBar"></div>
      <main class="lk-terminal">
        <aside class="lk-col" id="lkWatchlistCol">
          <div class="lk-wl-head">
            <div class="lk-wl-search-wrap">
              <input id="lkSearchInput" class="lk-wl-search" type="text" autocomplete="off" />
              <span class="lk-wl-kbd">/</span>
            </div>
            <div class="lk-wl-sorts" id="lkWlSorts"></div>
          </div>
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
    </div>
    <div class="lk-toast-host" id="lkToastHost"></div>`;
}

function patchTopbar() {
  const el = document.getElementById('lkTopbar');
  if (!el) return;
  const isZh = state.lang === 'zh';
  const tabs = [
    ['amm', isZh ? 'AMM 现金流' : 'AMM Pools'],
    ['preipo', isZh ? 'Pre-IPO 底池' : 'Pre-IPO'],
    ['vault', isZh ? 'Agent 机枪池' : 'Agent Vaults'],
    ['mcp', isZh ? 'AIUSD · 节点' : 'AIUSD · MCP'],
  ];

  el.innerHTML = `
    <div class="lk-top-left">
      <a class="lk-brand" href="/" title="Loka Exchange Home">
        <span class="lk-brand-mark">L</span>
        <span>LOKA</span>
        <span class="lk-brand-badge">A2A</span>
      </a>
      <nav class="lk-nav-tabs" aria-label="Markets">
        ${tabs
          .map(
            ([id, label]) =>
              `<button type="button" class="lk-nav-tab ${state.market === id ? 'is-active' : ''}" data-lk-market="${id}">${label}</button>`
          )
          .join('')}
      </nav>
    </div>
    <div class="lk-top-right">
      <span class="lk-zkp-pill"><i class="lk-pulse-dot"></i>${isZh ? 'ZKP 隐私在线' : 'ZKP Private'}</span>
      <button type="button" class="lk-wallet-pill num" data-lk-faucet="1" title="${isZh ? '点击领取 +$25,000 演示 AIUSD' : 'Click to mint +$25,000 demo AIUSD'}">
        <span>${fmtUsd(state.wallet.aiusdBalance)} AIUSD</span>
        <span class="lk-wallet-gas">· Gas $0</span>
      </button>
      <button type="button" class="lk-icon-btn" data-lk-theme="1" title="${isZh ? '切换明暗主题' : 'Toggle theme'}">${state.theme === 'dark' ? '☀' : '☾'}</button>
      <button type="button" class="lk-icon-btn" data-lk-lang="1">${isZh ? 'EN' : '中文'}</button>
      <button type="button" class="lk-icon-btn is-primary" data-lk-signin="1">${state.signedIn ? (isZh ? '已登录' : 'Signed In') : (isZh ? '登录' : 'Sign In')}</button>
    </div>`;
}

function patchTape() {
  const el = document.getElementById('lkTapeBar');
  if (!el) return;
  const isZh = state.lang === 'zh';
  el.innerHTML = `
    <div class="lk-tape-head">
      <i class="lk-pulse-dot"></i>
      <span>LIVE A2A</span>
      <span style="color:var(--ink-muted);font-weight:600;">${isZh ? `已省 Gas ${fmtUsd(state.wallet.gasRebateSavedUsd, 2)}` : `Gas Saved ${fmtUsd(state.wallet.gasRebateSavedUsd, 2)}`}</span>
    </div>
    <div class="lk-tape-stream">
      ${state.tapeEvents
        .slice(0, 10)
        .map(
          (ev) => `
          <button type="button" class="lk-tape-chip ${ev.isUser ? 'is-user' : ''}" data-lk-tape-jump="${esc(ev.market)}|${esc(ev.targetId)}">
            <span class="lk-tape-badge">${esc(ev.channel)}</span>
            <span>${esc(isZh ? ev.summaryZh : ev.summaryEn)}</span>
          </button>`
        )
        .join('')}
    </div>
    <button type="button" class="lk-tape-ctrl" data-lk-tape-toggle="1">${state.tapePaused ? '▶ Resume' : '❚❚ Live'}</button>`;
}

function patchWatchlistHeader() {
  const input = document.getElementById('lkSearchInput');
  const sortsEl = document.getElementById('lkWlSorts');
  const isZh = state.lang === 'zh';
  if (input) {
    input.placeholder =
      state.market === 'amm'
        ? isZh
          ? '搜索已核验公司…'
          : 'Search verified pools…'
        : state.market === 'preipo'
          ? isZh
            ? '搜索 Pre-IPO 标的…'
            : 'Search Pre-IPO pools…'
          : state.market === 'vault'
            ? isZh
              ? '搜索机枪池大单…'
              : 'Search Agent vaults…'
            : isZh
              ? '搜索日韩/亚太节点…'
              : 'Search local nodes…';
  }
  if (!sortsEl) return;

  if (state.market === 'amm') {
    sortsEl.innerHTML = `
      <span class="lk-wl-count num">${state.projects.length} ${isZh ? '实时池' : 'Pools'} · ${state.dataSource === 'LIVE_DISCOVERY' ? 'Live' : 'Seed'}</span>
      <div class="lk-sort-group">
        <button type="button" class="lk-sort-btn ${state.sortBy === 'rev' ? 'is-active' : ''}" data-lk-sort="rev">${isZh ? '营收' : 'Rev'}</button>
        <button type="button" class="lk-sort-btn ${state.sortBy === 'yield' ? 'is-active' : ''}" data-lk-sort="yield">${isZh ? '收益' : 'Yield'}</button>
        <button type="button" class="lk-sort-btn ${state.sortBy === 'depth' ? 'is-active' : ''}" data-lk-sort="depth">${isZh ? '深度' : 'Depth'}</button>
      </div>`;
  } else if (state.market === 'preipo') {
    sortsEl.innerHTML = `<span class="lk-wl-count">${isZh ? '4 支三层真底池 · 强制 ≥$500K' : '4 Pools · ≥$500K Base Gate'}</span>`;
  } else if (state.market === 'vault') {
    sortsEl.innerHTML = `<span class="lk-wl-count">${isZh ? '3 支隐私拼单池 · TG & 链上' : '3 Blind Vaults · TG & On-Chain'}</span>`;
  } else {
    sortsEl.innerHTML = `<span class="lk-wl-count">${isZh ? '4 个区域节点 · 40%–50% 激励' : '4 Regional Nodes · 40%-50%'}</span>`;
  }
}

function patchWatchlistList() {
  const listEl = document.getElementById('lkWlList');
  const footEl = document.getElementById('lkWlFoot');
  if (!listEl) return;
  const isZh = state.lang === 'zh';
  const q = state.boardQuery.trim().toLowerCase();

  if (state.market === 'amm') {
    const items = state.projects
      .filter((p) => !q || `${p.name} ${p.domain} ${p.category}`.toLowerCase().includes(q))
      .map((p) => ({ p, pr: computePoolPricing(p, state.stressRatio) }));

    if (state.sortBy === 'yield') items.sort((a, b) => b.pr.yieldPct - a.pr.yieldPct);
    else if (state.sortBy === 'depth') items.sort((a, b) => b.pr.poolDepthUsd - a.pr.poolDepthUsd);
    else items.sort((a, b) => b.pr.rev30d - a.pr.rev30d);

    listEl.innerHTML = items.length
      ? items
          .map(({ p, pr }) => {
            const isSel = p.domain === state.selectedAmmDomain;
            return `
              <div class="lk-wl-row ${isSel ? 'is-selected' : ''}" data-lk-pick-amm="${esc(p.domain)}">
                <div class="lk-wl-co">
                  <span class="lk-ico-sm" style="background:${p.bg};color:${p.fg};">${esc(p.code)}</span>
                  <div style="min-width:0;">
                    <div class="lk-wl-name">${esc(p.name)}</div>
                    <div class="lk-wl-sub num">${fmtCompact(pr.rev30d)}/mo · ${pr.t}m</div>
                  </div>
                </div>
                ${renderSparkline(p.spark, (p.growth ?? 1) >= 0)}
                <div class="lk-wl-right">
                  <div class="lk-wl-px num">${fmtUsd(pr.buyPer1000)}</div>
                  <div class="lk-wl-meta num">+${pr.yieldPct}%</div>
                </div>
              </div>`;
          })
          .join('')
      : `<div class="lk-empty-box">${isZh ? '未找到匹配公司' : 'No matching assets'}</div>`;
  } else if (state.market === 'preipo') {
    const items = PREIPO_POOLS.filter((p) => !q || `${p.name} ${p.sector}`.toLowerCase().includes(q));
    listEl.innerHTML = items
      .map((p) => {
        const s = computePreipoSnapshot(p, state.preipoOtcShockBps);
        const isSel = p.id === state.selectedPreipoId;
        return `
          <div class="lk-wl-row ${isSel ? 'is-selected' : ''}" data-lk-pick-preipo="${esc(p.id)}">
            <div class="lk-wl-co">
              <span class="lk-ico-sm" style="background:${p.bg};color:${p.fg};">${esc(p.code)}</span>
              <div style="min-width:0;">
                <div class="lk-wl-name">${esc(p.name)}</div>
                <div class="lk-wl-sub num">${isZh ? '底池' : 'Base'} ${fmtCompact(s.sellerBaseUsd)} · ${s.bidAskBps}bps</div>
              </div>
            </div>
            ${renderSparkline(p.spark, true)}
            <div class="lk-wl-right">
              <div class="lk-wl-px num">$${s.buyPrice.toFixed(2)}</div>
              <div class="lk-wl-meta num">${esc(s.discountPct)}</div>
            </div>
          </div>`;
      })
      .join('');
  } else if (state.market === 'vault') {
    const items = AGENT_VAULTS.filter((v) => !q || `${v.nameZh} ${v.nameEn}`.toLowerCase().includes(q));
    listEl.innerHTML = items
      .map((v) => {
        const s = computeVaultSnapshot(v, state.vaultContributions[v.id], state.vaultSimActivity[v.id]);
        const isSel = v.id === state.selectedVaultId;
        return `
          <div class="lk-wl-row ${isSel ? 'is-selected' : ''}" data-lk-pick-vault="${esc(v.id)}">
            <div class="lk-wl-co">
              <span class="lk-ico-sm" style="background:${v.bg};color:${v.fg};">${esc(v.code)}</span>
              <div style="min-width:0;">
                <div class="lk-wl-name">${esc(isZh ? v.nameZh : v.nameEn)}</div>
                <div class="lk-wl-sub num">${fmtCompact(s.filledUsd)}/${fmtCompact(s.targetUsd)} · ${s.totalAgents} Agents</div>
              </div>
            </div>
            ${renderSparkline(v.spark, true)}
            <div class="lk-wl-right">
              <div class="lk-wl-px num">${s.progressPct}%</div>
              <div class="lk-wl-meta num">${esc(v.estReturnPct)}</div>
            </div>
          </div>`;
      })
      .join('');
  } else {
    const items = LOCAL_NODES.filter((n) => !q || `${n.nameZh} ${n.nameEn} ${n.region}`.toLowerCase().includes(q));
    listEl.innerHTML = items
      .map((n) => {
        const isSel = n.id === state.selectedNodeId;
        return `
          <div class="lk-wl-row ${isSel ? 'is-selected' : ''}" data-lk-pick-node="${esc(n.id)}">
            <div class="lk-wl-co">
              <span class="lk-ico-sm" style="background:${n.bg};color:${n.fg};">${esc(n.code)}</span>
              <div style="min-width:0;">
                <div class="lk-wl-name">${esc(isZh ? n.nameZh : n.nameEn)}</div>
                <div class="lk-wl-sub">${esc(n.region)} · ${esc(isZh ? n.statusZh : n.statusEn)}</div>
              </div>
            </div>
            ${renderSparkline(n.spark, true)}
            <div class="lk-wl-right">
              <div class="lk-wl-px num">${n.tierPct}%</div>
              <div class="lk-wl-meta num">${fmtCompact(n.volumeUsd)}</div>
            </div>
          </div>`;
      })
      .join('');
  }

  if (footEl) {
    footEl.innerHTML = `
      <span class="num">${isZh ? '24h 撮合 $4.82M' : '24h Vol $4.82M'}</span>
      <span class="num" style="color:var(--buy-bright);">● 184 Agents</span>`;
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
        <span class="lk-ico-md" style="background:${co.bg};color:${co.fg};">${esc(co.code)}</span>
        <div>
          <div class="lk-ah-name">${esc(co.name)} <span class="lk-ah-sub">· ${esc(co.category)}</span></div>
          <div class="lk-ah-badges">
            <span class="lk-tag is-buy">✓ ${isZh ? 'Stripe/银行核验' : 'Verified Rev'}</span>
            <span class="lk-tag is-a2a">🔒 ${isZh ? '隐私托管' : 'Blind Escrow'}</span>
          </div>
        </div>
      </div>
      <div class="lk-ah-kpis">
        <div class="lk-kpi"><span class="k">${isZh ? 'Buy (每 $1,000)' : 'Buy / $1,000'}</span><span class="v num is-buy">${fmtUsd(pr.buyPer1000)}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? 'Sell (每 $1,000)' : 'Sell / $1,000'}</span><span class="v num is-sell">${fmtUsd(pr.sellPer1000)}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '有效月营收' : 'Eff. 30d Rev'}</span><span class="v num ${pr.ratio < 0.8 ? 'is-warn' : ''}">${fmtCompact(pr.rev30d)}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '预计回款周期' : 'Est. Payback'}</span><span class="v num">${pr.t} ${isZh ? '个月' : 'mo'}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '到期净收益率' : 'Net Return'}</span><span class="v num is-buy">+${pr.yieldPct}%</span></div>
      </div>`;
    return;
  }

  if (state.market === 'preipo') {
    const p = computePreipoSnapshot(getSelectedPreipo(), state.preipoOtcShockBps);
    el.innerHTML = `
      <div class="lk-ah-left">
        <span class="lk-ico-md" style="background:${p.bg};color:${p.fg};">${esc(p.code)}</span>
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
        <div class="lk-kpi"><span class="k">${isZh ? '买卖点差' : 'Spread'}</span><span class="v num">${p.bidAskBps} bps</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '总池深度' : 'Total Depth'}</span><span class="v num">${fmtCompact(p.totalDepthUsd)}</span></div>
        <div class="lk-kpi"><span class="k">${isZh ? '较上轮折价' : 'Discount'}</span><span class="v num is-buy">${esc(p.discountPct)}</span></div>
      </div>`;
    return;
  }

  if (state.market === 'vault') {
    const v = computeVaultSnapshot(getSelectedVault(), state.vaultContributions[state.selectedVaultId], state.vaultSimActivity[state.selectedVaultId]);
    el.innerHTML = `
      <div class="lk-ah-left">
        <span class="lk-ico-md" style="background:${v.bg};color:${v.fg};">${esc(v.code)}</span>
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
  const calc = computeNodeYield(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct);
  el.innerHTML = `
    <div class="lk-ah-left">
      <span class="lk-ico-md" style="background:${node.bg};color:${node.fg};">${esc(node.code)}</span>
      <div>
        <div class="lk-ah-name">${esc(isZh ? node.nameZh : node.nameEn)}</div>
        <div class="lk-ah-badges">
          <span class="lk-tag is-a2a">AIUSD-MCP Open Spec</span>
          <span class="lk-tag is-buy">${isZh ? 'Gas $0.00 全额补贴' : '100% Gas Rebate'}</span>
        </div>
      </div>
    </div>
    <div class="lk-ah-kpis">
      <div class="lk-kpi"><span class="k">${isZh ? '模拟月量' : 'Est. Vol'}</span><span class="v num">${fmtCompact(calc.volumeUsd)}</span></div>
      <div class="lk-kpi"><span class="k">${isZh ? '激励档位' : 'Incentive Tier'}</span><span class="v num is-buy">${calc.tierPct}%</span></div>
      <div class="lk-kpi"><span class="k">${isZh ? '预计月收益' : 'Est. Monthly'}</span><span class="v num is-buy">${fmtUsd(calc.monthlyNodePayout)}</span></div>
      <div class="lk-kpi"><span class="k">${isZh ? '预计年化池' : 'Annualized'}</span><span class="v num">${fmtCompact(calc.annualNodePayout)}</span></div>
    </div>`;
}

function patchStage() {
  const el = document.getElementById('lkStage');
  if (!el) return;
  if (state.market === 'amm') {
    const co = getSelectedAmm();
    if (!co) return;
    el.innerHTML = renderAmmChart(co, state);
  } else if (state.market === 'preipo') {
    el.innerHTML = renderPreipoChart(getSelectedPreipo(), state);
  } else if (state.market === 'vault') {
    el.innerHTML = renderVaultChart(getSelectedVault(), state);
  } else {
    el.innerHTML = renderMcpAndNodeStage(getSelectedNode(), state);
  }
}

function patchBenchTabs() {
  const el = document.getElementById('lkBenchTabs');
  if (!el) return;
  const isZh = state.lang === 'zh';
  const posCount = state.positions.length + state.pendingHoldbacks.filter((h) => h.status === 'LOCKED').length;

  let rightSlot = '';
  if (state.benchTab === 'tape') {
    rightSlot = `
      <div class="lk-sort-group">
        <button type="button" class="lk-sort-btn ${state.tapeViewMode === 'blind' ? 'is-active' : ''}" data-lk-tapemode="blind">${isZh ? '隐私脱敏' : 'Blind View'}</button>
        <button type="button" class="lk-sort-btn ${state.tapeViewMode === 'hash' ? 'is-active' : ''}" data-lk-tapemode="hash">${isZh ? '链上哈希核验' : 'Hash Proof'}</button>
      </div>`;
  } else if (state.benchTab === 'portfolio') {
    const lockedCnt = state.pendingHoldbacks.filter((h) => h.status === 'LOCKED').length;
    rightSlot = `
      <div class="lk-sort-group">
        <button type="button" class="lk-sort-btn ${state.portfolioSubTab === 'positions' ? 'is-active' : ''}" data-lk-psub="positions">${isZh ? `持仓 (${state.positions.length})` : `Positions (${state.positions.length})`}</button>
        <button type="button" class="lk-sort-btn ${state.portfolioSubTab === 'holdbacks' ? 'is-active' : ''}" data-lk-psub="holdbacks">${isZh ? `45天锁定 (${lockedCnt})` : `45d Hold (${lockedCnt})`}</button>
        <button type="button" class="lk-sort-btn ${state.portfolioSubTab === 'orders' ? 'is-active' : ''}" data-lk-psub="orders">${isZh ? `成交 (${state.orders.length})` : `Orders (${state.orders.length})`}</button>
      </div>`;
  } else {
    rightSlot = `<span class="lk-ah-sub num">${isZh ? '演示模式 · 不伪造真实托管回执' : 'DEMO_SIMULATED · Honest Sandbox'}</span>`;
  }

  el.innerHTML = `
    <div class="lk-btab-list">
      <button type="button" class="lk-btab ${state.benchTab === 'copilot' ? 'is-active' : ''}" data-lk-btab="copilot">✦ ${isZh ? 'AI 副驾驶' : 'AI Copilot'}</button>
      <button type="button" class="lk-btab ${state.benchTab === 'tape' ? 'is-active' : ''}" data-lk-btab="tape">${isZh ? 'A2A 实时撮合流' : 'A2A Tape'}</button>
      <button type="button" class="lk-btab ${state.benchTab === 'portfolio' ? 'is-active' : ''}" data-lk-btab="portfolio">${isZh ? '我的持仓与成交' : 'Positions & Orders'} <span class="lk-cnt-pill">${posCount}</span></button>
    </div>
    <div>${rightSlot}</div>`;
}

function renderCopilotWidget(msg) {
  const isZh = state.lang === 'zh';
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
                <td style="text-align:right;"><button type="button" class="lk-mini-chip" data-lk-jump-preipo="${esc(r.id)}">${isZh ? '查看 →' : 'View →'}</button></td>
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
  const el = document.getElementById('lkBenchBody');
  if (!el) return;
  const isZh = state.lang === 'zh';

  if (state.benchTab === 'copilot') {
    const pillsByMarket = {
      amm: isZh
        ? ['$10K 最优配置', '复算 P = qᵗ 公式', '模拟营收腰斩', 'Pre-IPO 怎么防假货']
        : ['Best $10K allocation', 'Verify P = q^t formula', 'Sim -50% revenue', 'How Pre-IPO pools work'],
      preipo: isZh
        ? ['对比 SpaceX 和 Databricks 底池', 'MM 如何用 AIUSD 搬砖', '切去 Agent 大单池']
        : ['Compare SpaceX vs Databricks', 'How 3P MM arbitrage works', 'Open Agent Vaults'],
      vault: isZh
        ? ['隐私分身怎么谈价', 'Telegram Agent 怎么跟单', '演练 MCP 自动下单']
        : ['How blind twins lock price', 'How Telegram agents fill vaults', 'Demo MCP trade'],
      mcp: isZh
        ? ['日韩节点激励测算', '演示 aiusd_trade', '$10K 最优配置']
        : ['JP/KR node yield model', 'Demo aiusd_trade', 'Best $10K AMM allocation'],
    }[state.market];

    // Preserve composer if already mounted in copilot mode
    const existingFeed = document.getElementById('lkChatFeed');
    const feedHtml = state.messages
      .map((m) => {
        if (m.role === 'user') {
          return `<div class="lk-msg is-user"><div class="lk-b-user">${esc(m.text)}</div></div>`;
        }
        const actionsHtml = Array.isArray(m.actions) && m.actions.length
          ? `<div class="lk-ai-actions">${m.actions
              .map(
                (a, idx) =>
                  `<button type="button" class="lk-ai-act" data-lk-aiact="${esc(JSON.stringify(a))}" data-idx="${idx}">${esc(a.label)}</button>`
              )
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

    if (existingFeed) {
      existingFeed.innerHTML = feedHtml;
      existingFeed.scrollTop = existingFeed.scrollHeight;
      const pillBar = document.getElementById('lkCmdPills');
      if (pillBar) {
        pillBar.innerHTML = pillsByMarket
          .map((q) => `<button type="button" class="lk-cmd-pill" data-lk-ask="${esc(q)}">${esc(q)}</button>`)
          .join('');
      }
      return;
    }

    el.innerHTML = `
      <div class="lk-chat-feed" id="lkChatFeed">${feedHtml}</div>
      <div class="lk-copilot-foot">
        <div class="lk-cmd-pills" id="lkCmdPills">
          ${pillsByMarket.map((q) => `<button type="button" class="lk-cmd-pill" data-lk-ask="${esc(q)}">${esc(q)}</button>`).join('')}
        </div>
        <form class="lk-cmd-bar" id="lkCopilotForm">
          <input id="lkCopilotInput" class="lk-cmd-input" type="text" placeholder="${isZh ? '输入指令或预算（如：买 $5,000 Pingo / 2万买哪家最稳 / 复算公式）…' : 'Ask or command (e.g. Buy $5,000 Pingo / Best $20K allocation / Verify formula)…'}" />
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

  // PORTFOLIO TAB (Positions / 45d Holdbacks / Orders)
  if (state.portfolioSubTab === 'positions') {
    if (!state.positions.length) {
      el.innerHTML = `<div class="lk-empty-box">${isZh ? '暂无持仓。在右侧下单框点击 <b>Buy</b>（或在 MCP 控制台试跑 <b>aiusd_trade</b>），这里将实时追踪你的成本、即时 Sell 估值与一键平仓。' : 'No open positions yet. Execute a <b>Buy</b> on the right to see live mark-to-market valuation & 1-click Sell.'}</div>`;
      return;
    }
    el.innerHTML = `
      <div class="lk-dense-wrap">
        <table class="lk-dense-tbl">
          <thead>
            <tr>
              <th>${isZh ? '标的' : 'Asset'}</th>
              <th>${isZh ? '市场' : 'Market'}</th>
              <th class="is-r">${isZh ? '持仓面值 / 份数' : 'Size'}</th>
              <th class="is-r">${isZh ? '买入成本' : 'Cost'}</th>
              <th class="is-r">${isZh ? '当前可 Sell / 估值' : 'Mark Value'}</th>
              <th class="is-r">${isZh ? '浮动 / 预计净收益' : 'PnL / Est. Gain'}</th>
              <th class="is-r">${isZh ? '操作' : 'Action'}</th>
            </tr>
          </thead>
          <tbody>
            ${state.positions
              .map((pos) => {
                let markVal = pos.costBasisUsd;
                let pnl = 0;
                let sizeStr = fmtUsd(pos.faceValue);
                let canSell = true;
                if (pos.market === 'amm') {
                  const co = state.projects.find((p) => p.domain === pos.assetId);
                  const pr = computePoolPricing(co || { mrr: 170000 }, state.stressRatio);
                  markVal = Math.round(pos.faceValue * pr.sellRate);
                  pnl = pos.faceValue - pos.costBasisUsd; // expected maturity gain
                } else if (pos.market === 'preipo') {
                  const p = PREIPO_POOLS.find((x) => x.id === pos.assetId);
                  markVal = Math.round(pos.shares * (p ? p.sellPrice : 90));
                  pnl = markVal - pos.costBasisUsd;
                  sizeStr = `${Number(pos.shares).toFixed(2)} sh`;
                } else {
                  canSell = false;
                  markVal = pos.costBasisUsd;
                  pnl = Math.round(pos.costBasisUsd * 0.145);
                }
                return `
                  <tr>
                    <td><b>${esc(pos.assetName)}</b></td>
                    <td><span class="lk-tape-badge">${esc(pos.market.toUpperCase())}</span></td>
                    <td class="is-r num">${sizeStr}</td>
                    <td class="is-r num">${fmtUsd(pos.costBasisUsd)}</td>
                    <td class="is-r num">${fmtUsd(markVal)}</td>
                    <td class="is-r num" style="color:${pnl >= 0 ? 'var(--buy-bright)' : 'var(--sell-bright)'};font-weight:700;">${fmtSignedUsd(pnl)}</td>
                    <td class="is-r">
                      ${
                        canSell
                          ? `<button type="button" class="lk-mini-chip is-warn" data-lk-quick-sell="${esc(pos.assetKey)}">${isZh ? '一键 Sell' : 'Sell'}</button>`
                          : `<span class="num" style="color:var(--a2a);">${isZh ? '托管拼单中' : 'Escrow'}</span>`
                      }
                    </td>
                  </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>`;
    return;
  }

  if (state.portfolioSubTab === 'holdbacks') {
    if (!state.pendingHoldbacks.length) {
      el.innerHTML = `<div class="lk-empty-box">${isZh ? '暂无 45 天锁定尾款。当你对 AMM 持仓执行 <b>Sell</b> 时，85% 立即到账 AIUSD，剩余 15% 将在此追踪并支持模拟到期解锁。' : 'No 45-day holdbacks. When you Sell an AMM position, 85% settles instantly and 15% tracks here.'}</div>`;
      return;
    }
    el.innerHTML = `
      <div class="lk-dense-wrap">
        <table class="lk-dense-tbl">
          <thead>
            <tr>
              <th>ID</th>
              <th>${isZh ? '标的' : 'Asset'}</th>
              <th class="is-r">${isZh ? '15% 锁定金额' : '15% Holdback'}</th>
              <th>${isZh ? '状态' : 'Status'}</th>
              <th class="is-r">${isZh ? '演示验证' : 'Action'}</th>
            </tr>
          </thead>
          <tbody>
            ${state.pendingHoldbacks
              .map(
                (h) => `
                <tr>
                  <td class="num">${esc(h.id)}</td>
                  <td><b>${esc(h.assetName)}</b></td>
                  <td class="is-r num" style="color:var(--buy-bright);font-weight:700;">${fmtUsd(h.amountAiusd)} AIUSD</td>
                  <td><span class="lk-side-tag ${h.status === 'UNLOCKED' ? 'is-buy' : 'is-a2a'}">${h.status === 'UNLOCKED' ? (isZh ? '已结清入账' : 'Settled') : (isZh ? '45 天观察期锁定' : '45d Locked')}</span></td>
                  <td class="is-r">
                    ${
                      h.status === 'LOCKED'
                        ? `<button type="button" class="lk-mini-chip is-active" data-lk-unlock-hold="${esc(h.id)}">${isZh ? '模拟 45 天到期解锁 →' : 'Sim 45d Unlock →'}</button>`
                        : `<span class="num" style="color:var(--ink-muted);">✓</span>`
                    }
                  </td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`;
    return;
  }

  // Orders History
  if (!state.orders.length) {
    el.innerHTML = `<div class="lk-empty-box">${isZh ? '暂无成交记录。执行任意 Buy / Sell 或跟投后，所有带盲态哈希的演示凭证均记录在此。' : 'No executions yet.'}</div>`;
    return;
  }
  el.innerHTML = `
    <div class="lk-dense-wrap">
      <table class="lk-dense-tbl">
        <thead>
          <tr>
            <th>${isZh ? '时间' : 'Time'}</th>
            <th>${isZh ? '方向' : 'Side'}</th>
            <th>${isZh ? '标的' : 'Asset'}</th>
            <th class="is-r">${isZh ? 'AIUSD 变动' : 'AIUSD Flow'}</th>
            <th>${isZh ? '凭证哈希 (DEMO)' : 'Proof Hash'}</th>
            <th class="is-r">Gas</th>
          </tr>
        </thead>
        <tbody>
          ${state.orders
            .slice(0, 30)
            .map(
              (o) => `
              <tr>
                <td class="num" style="color:var(--ink-muted);">${esc(o.ts)}</td>
                <td><span class="lk-side-tag ${o.side === 'sell' ? 'is-sell' : o.side === 'buy' ? 'is-buy' : 'is-a2a'}">${esc(o.side)}</span></td>
                <td><b>${esc(o.assetName)}</b></td>
                <td class="is-r num" style="color:${o.aiusdDelta >= 0 ? 'var(--buy-bright)' : 'var(--ink-primary)'};font-weight:700;">${fmtSignedUsd(o.aiusdDelta)}</td>
                <td class="num" style="color:var(--ink-muted);">${esc(o.txHash)} · ${esc(o.mode)}</td>
                <td class="is-r num" style="color:var(--buy-bright);">$0.00</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>`;
}

function patchTicket() {
  const el = document.getElementById('lkTicketCol');
  if (!el) return;
  const isZh = state.lang === 'zh';

  // 1. MCP / LOCAL NODE YIELD SIMULATOR TICKET
  if (state.market === 'mcp') {
    const node = getSelectedNode();
    const calc = computeNodeYield(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct);
    el.innerHTML = `
      <div class="lk-tk-head">
        <div class="lk-tk-asset">
          <span class="lk-ico-md" style="background:${node.bg};color:${node.fg};">${esc(node.code)}</span>
          <div style="min-width:0;">
            <div class="lk-tk-title">${esc(isZh ? node.nameZh : node.nameEn)}</div>
            <div class="lk-tk-sub">${esc(node.region)} · ${esc(isZh ? node.statusZh : node.statusEn)}</div>
          </div>
        </div>
        <span class="lk-tag is-a2a">MCP</span>
      </div>

      <div class="lk-input-well">
        <div class="lk-well-top">
          <span>${isZh ? '月引入交易量（拖动实时重绘左图）' : 'Monthly Local Volume'}</span>
          <b class="num" style="color:var(--buy-bright);" id="lkNodeVolLbl">${fmtCompact(calc.volumeUsd)}</b>
        </div>
        <input id="lkNodeVolSlider" class="lk-range-full" type="range" min="1000000" max="20000000" step="500000" value="${calc.volumeUsd}"/>
        <div class="lk-pct-row">
          ${[2000000, 5000000, 10000000, 20000000]
            .map((v) => `<button type="button" class="lk-pct-btn ${calc.volumeUsd === v ? 'is-active' : ''}" data-lk-nodevol="${v}">${fmtCompact(v)}</button>`)
            .join('')}
        </div>
      </div>

      <div class="lk-input-well">
        <div class="lk-well-top">
          <span>${isZh ? '本地节点激励档位（40%–50%）' : 'Local Node Tier (40%-50%)'}</span>
          <b class="num" style="color:var(--buy-bright);">${calc.tierPct}%</b>
        </div>
        <div class="lk-pct-row" style="grid-template-columns:repeat(3,1fr);">
          ${[40, 45, 50]
            .map((p) => `<button type="button" class="lk-pct-btn ${calc.tierPct === p ? 'is-active' : ''}" data-lk-nodetier="${p}">${p}%</button>`)
            .join('')}
        </div>
      </div>

      <div class="lk-receipt" id="lkTicketReceipt">
        <div class="lk-r-line is-hero">
          <span>${isZh ? '节点预计月收益' : 'Est. Monthly Payout'}</span>
          <b class="num">${fmtUsd(calc.monthlyNodePayout)} AIUSD</b>
        </div>
        <div class="lk-r-line"><span>${isZh ? '预计年化节点池' : 'Annualized Pool'}</span><b class="num is-buy">${fmtUsd(calc.annualNodePayout)}</b></div>
        <div class="lk-r-line"><span>${isZh ? '协议费率口径' : 'Protocol Fee Model'}</span><b class="num">${calc.feeRateLabel}</b></div>
        <div class="lk-r-line"><span>${isZh ? '社区入场保底' : 'User Gas Protection'}</span><b class="is-buy">${isZh ? 'Gas $0.00（100% 补贴）' : '100% Gas Rebated'}</b></div>
        <div class="lk-r-line"><span>${isZh ? '结算通道' : 'Settlement Rail'}</span><b class="num">AIUSD · MCP T+0</b></div>
      </div>

      <button type="button" class="lk-cta is-buy" data-lk-mcp="aiusd_settle">${isZh ? '演练 MCP 实时结算 →' : 'Run MCP Live Settlement →'}</button>
      <div class="lk-tk-foot">${isZh ? '首发标的均带真月收或 ≥$500K 票方底池硬保证，日韩社区用户入场不亏 Gas 费。' : 'Verified MRR or ≥$500K seller pool guarantee · Zero net gas cost for early users.'}</div>`;
    return;
  }

  // 2. AGENT VAULT BIG-DEAL TICKET
  if (state.market === 'vault') {
    const v = computeVaultSnapshot(getSelectedVault(), state.vaultContributions[state.selectedVaultId], state.vaultSimActivity[state.selectedVaultId]);
    const amt = Math.max(1000, Number(state.vaultAmtUsd) || 10000);
    el.innerHTML = `
      <div class="lk-tk-head">
        <div class="lk-tk-asset">
          <span class="lk-ico-md" style="background:${v.bg};color:${v.fg};">${esc(v.code)}</span>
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

      <form id="lkOrderForm" style="display:flex;flex-direction:column;gap:10px;">
        <div class="lk-input-well">
          <div class="lk-well-top">
            <span>${isZh ? '跟投金额' : 'Vault Allocation'}</span>
            <span class="num">${isZh ? '剩余' : 'Left'} ${fmtCompact(v.remainingUsd)}</span>
          </div>
          <div class="lk-well-row">
            <span class="lk-well-pre">$</span>
            <input id="lkAmountInput" class="lk-well-num" type="number" min="1000" step="1000" value="${amt}"/>
            <span class="lk-well-unit">AIUSD</span>
          </div>
          <div class="lk-pct-row">
            ${[5000, 10000, 25000, 50000]
              .map((x) => `<button type="button" class="lk-pct-btn ${amt === x ? 'is-active' : ''}" data-lk-amt="${x}">${fmtCompact(x)}</button>`)
              .join('')}
          </div>
        </div>

        <div class="lk-receipt" id="lkTicketReceipt">${buildTicketReceiptHtml()}</div>

        <button type="submit" class="lk-cta is-buy" id="lkOrderCta">${buildTicketCtaLabel()}</button>
      </form>
      <div class="lk-tk-foot">${isZh ? '双分身隐身锁价 · 满额后合约自动托管交割 · DEMO_SIMULATED' : 'Blind twin lock · Escrow settlement on fill · DEMO_SIMULATED'}</div>`;
    return;
  }

  // 3. PRE-IPO OR AMM BUY / SELL TICKET
  const isPreipo = state.market === 'preipo';
  const asset = isPreipo ? computePreipoSnapshot(getSelectedPreipo(), state.preipoOtcShockBps) : getSelectedAmm();
  if (!asset) return;
  const pr = isPreipo ? null : computePoolPricing(asset, state.stressRatio);

  const assetKey = isPreipo ? `preipo:${asset.id}` : `amm:${asset.domain}`;
  const heldPos = state.positions.find((p) => p.assetKey === assetKey);
  const currentAmt = isPreipo ? state.preipoQtyUsd : state.faceValue;

  el.innerHTML = `
    <div class="lk-tk-head">
      <div class="lk-tk-asset">
        <span class="lk-ico-md" style="background:${asset.bg};color:${asset.fg};">${esc(asset.code)}</span>
        <div style="min-width:0;">
          <div class="lk-tk-title">${esc(asset.name)}</div>
          <div class="lk-tk-sub num">${isPreipo ? `Spread ${asset.bidAskBps}bps · ${esc(asset.discountPct)}` : `${fmtCompact(pr.rev30d)}/mo · ${pr.t}m`}</div>
        </div>
      </div>
      <button type="button" class="lk-zkp-switch ${state.zkpPrivate ? '' : 'is-off'}" data-lk-zkp="1">🔒 ZKP</button>
    </div>

    <div class="lk-side-seg">
      <button type="button" class="lk-side-btn ${state.side === 'buy' ? 'is-buy-on' : ''}" data-lk-side="buy">Buy</button>
      <button type="button" class="lk-side-btn ${state.side === 'sell' ? 'is-sell-on' : ''}" data-lk-side="sell">Sell</button>
    </div>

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
                : isZh
                  ? '$0（请先 Buy）'
                  : '$0 (Buy first)'
          }
        </b>
        ${state.side === 'buy' ? ` · <button type="button" class="lk-faucet-btn" data-lk-faucet="1">+$25K</button>` : ''}
      </span>
    </div>

    ${
      !isPreipo && pr.riskState === 'AI_RISK_PAUSE'
        ? `<div class="lk-tk-warn">⚠ ${isZh ? '当前处于营收腰斩压力测试：实盘环境 AI 已触发自动停盘防挤兑；演示模式仍允许试算折价成交。' : 'Stress test active (-40%+): live AI halt triggers here; sandbox allows simulated pricing test.'}</div>`
        : ''
    }

    <form id="lkOrderForm" style="display:flex;flex-direction:column;gap:10px;">
      <div class="lk-input-well">
        <div class="lk-well-top">
          <span>${isPreipo ? (state.side === 'buy' ? 'Buy Amount' : 'Sell Amount') : state.side === 'buy' ? (isZh ? 'Buy 面值（到期收回）' : 'Buy Face Value') : (isZh ? 'Sell 面值（随时卖回池子）' : 'Sell Face Value')}</span>
          <span class="num">${isPreipo ? `$${(state.side === 'buy' ? asset.buyPrice : asset.sellPrice).toFixed(2)}/sh` : `P = ${pr.buyRate.toFixed(3)}`}</span>
        </div>
        <div class="lk-well-row">
          <span class="lk-well-pre">$</span>
          <input id="lkAmountInput" class="lk-well-num" type="number" min="100" step="100" value="${Math.round(currentAmt)}"/>
          <span class="lk-well-unit">AIUSD</span>
        </div>
        <div class="lk-pct-row">
          ${[25, 50, 75, 100]
            .map((pct) => `<button type="button" class="lk-pct-btn" data-lk-pct="${pct}">${pct === 100 ? 'MAX' : `${pct}%`}</button>`)
            .join('')}
        </div>
      </div>

      <div class="lk-receipt" id="lkTicketReceipt">${buildTicketReceiptHtml()}</div>

      <button type="submit" class="lk-cta ${state.side === 'buy' ? 'is-buy' : 'is-sell'}" id="lkOrderCta">${buildTicketCtaLabel()}</button>
    </form>

    <div class="lk-tk-foot">
      ${
        isPreipo
          ? isZh
            ? '票方 ≥$500K 底池锁仓防假货 · 三方 MM 用 AIUSD 实时搬砖 · DEMO_SIMULATED'
            : '≥$500K Seller Pool Locked · 3P MM Arbitrage · DEMO_SIMULATED'
          : isZh
            ? 'Loka 20% 首损保护 · AI 异常停盘 · Gas 全额补贴'
            : 'Loka 20% First-Loss · AI Risk Halt · 100% Gas Rebated'
      }
    </div>`;
}

function buildTicketReceiptHtml() {
  const isZh = state.lang === 'zh';
  if (state.market === 'vault') {
    const v = computeVaultSnapshot(getSelectedVault(), state.vaultContributions[state.selectedVaultId], state.vaultSimActivity[state.selectedVaultId]);
    const amt = Math.max(1000, Number(state.vaultAmtUsd) || 10000);
    return `
      <div class="lk-r-line is-hero"><span>${isZh ? '投入资金' : 'Deposit'}</span><b class="num">${fmtUsd(amt)} AIUSD</b></div>
      <div class="lk-r-line"><span>${isZh ? '预期回报 / 折价' : 'Est. Yield'}</span><b class="num is-buy">${esc(v.estReturnPct)}</b></div>
      <div class="lk-r-line"><span>${isZh ? '通道模式' : 'Channel'}</span><b>${state.vaultChannel === 'telegram' ? 'Telegram Agent' : (isZh ? '链上机枪池直投' : 'On-Chain Direct')}</b></div>
      <div class="lk-r-line"><span>${isZh ? 'Gas & 基础费' : 'Gas & Base Fee'}</span><b class="num is-buy"><span class="lk-strike">$4.20</span>$0.00</b></div>`;
  }

  if (state.market === 'preipo') {
    const p = computePreipoSnapshot(getSelectedPreipo(), state.preipoOtcShockBps);
    const amt = Math.max(100, Number(state.preipoQtyUsd) || 5000);
    const px = state.side === 'buy' ? p.buyPrice : p.sellPrice;
    const shares = (amt / px).toFixed(2);
    return `
      <div class="lk-r-line is-hero ${state.side === 'sell' ? 'is-sell' : ''}">
        <span>${state.side === 'buy' ? (isZh ? '预计获得份数' : 'Est. Shares') : (isZh ? '立即到账 AIUSD' : 'Instant Proceeds')}</span>
        <b class="num">${state.side === 'buy' ? `${shares} sh` : fmtUsd(amt)}</b>
      </div>
      <div class="lk-r-line"><span>${isZh ? '票方保底底池' : 'Seller Base Pool'}</span><b class="num is-buy">${fmtCompact(p.sellerBaseUsd)} (≥$500K)</b></div>
      <div class="lk-r-line"><span>${isZh ? '三方 MM 搬砖点差' : 'MM Spread'}</span><b class="num">${p.bidAskBps} bps</b></div>
      <div class="lk-r-line"><span>${isZh ? 'Gas & 基础费' : 'Gas & Base Fee'}</span><b class="num is-buy"><span class="lk-strike">$3.10</span>$0.00</b></div>`;
  }

  const co = getSelectedAmm();
  if (!co) return '';
  const pr = computePoolPricing(co, state.stressRatio);
  const face = Math.max(100, Number(state.faceValue) || 5000);
  if (state.side === 'buy') {
    const payNow = Math.round(face * pr.buyRate);
    const gain = face - payNow;
    return `
      <div class="lk-r-line is-hero"><span>${isZh ? '今日实付' : 'Pay Today'}</span><b class="num">${fmtUsd(payNow)} AIUSD</b></div>
      <div class="lk-r-line"><span>${isZh ? '到期收回 / 净收益' : 'Maturity / Net Gain'}</span><b class="num is-buy">${fmtUsd(face)} (+${fmtUsd(gain)})</b></div>
      <div class="lk-r-line"><span>${isZh ? '预计回款周期' : 'Est. Payback'}</span><b class="num">${pr.t} ${isZh ? '个月' : 'mo'}</b></div>
      <div class="lk-r-line"><span>${isZh ? 'Gas & 基础费' : 'Gas & Base Fee'}</span><b class="num is-buy"><span class="lk-strike">$2.85</span>$0.00</b></div>`;
  }
  const sellTotal = Math.round(face * pr.sellRate);
  const now85 = Math.round(sellTotal * 0.85);
  const hold15 = sellTotal - now85;
  return `
    <div class="lk-r-line is-hero is-sell"><span>${isZh ? '立即可提（85%）' : 'Instant (85%)'}</span><b class="num">${fmtUsd(now85)} AIUSD</b></div>
    <div class="lk-r-line"><span>${isZh ? '45 天后结清（15%）' : '45d Holdback (15%)'}</span><b class="num">${fmtUsd(hold15)} AIUSD</b></div>
    <div class="lk-r-line"><span>${isZh ? '总 Sell 估值' : 'Total Sell Value'}</span><b class="num">${fmtUsd(sellTotal)} AIUSD</b></div>
    <div class="lk-r-line"><span>${isZh ? 'Gas & 基础费' : 'Gas & Base Fee'}</span><b class="num is-buy"><span class="lk-strike">$2.40</span>$0.00</b></div>`;
}

function buildTicketCtaLabel() {
  const isZh = state.lang === 'zh';
  if (state.market === 'vault') {
    const amt = Math.max(1000, Number(state.vaultAmtUsd) || 10000);
    return state.vaultChannel === 'telegram'
      ? isZh
        ? `派 TG Agent 跟投 ${fmtUsd(amt)} AIUSD`
        : `Dispatch TG Agent · ${fmtUsd(amt)}`
      : isZh
        ? `加入机枪池 · ${fmtUsd(amt)} AIUSD`
        : `Join Vault · ${fmtUsd(amt)} AIUSD`;
  }
  if (state.market === 'preipo') {
    const amt = Math.max(100, Number(state.preipoQtyUsd) || 5000);
    return `${state.side === 'buy' ? 'Buy' : 'Sell'} · ${fmtUsd(amt)} AIUSD`;
  }
  const co = getSelectedAmm();
  if (!co) return 'Buy';
  const pr = computePoolPricing(co, state.stressRatio);
  const face = Math.max(100, Number(state.faceValue) || 5000);
  if (state.side === 'buy') {
    return isZh ? `Buy ${co.name} · 付 ${fmtUsd(Math.round(face * pr.buyRate))}` : `Buy ${co.name} · Pay ${fmtUsd(Math.round(face * pr.buyRate))}`;
  }
  const now85 = Math.round(Math.round(face * pr.sellRate) * 0.85);
  return isZh ? `Sell ${co.name} · 立得 ${fmtUsd(now85)}` : `Sell ${co.name} · Get ${fmtUsd(now85)}`;
}

function patchTicketCalcOnly() {
  const rec = document.getElementById('lkTicketReceipt');
  const cta = document.getElementById('lkOrderCta');
  if (rec) rec.innerHTML = buildTicketReceiptHtml();
  if (cta) cta.textContent = buildTicketCtaLabel();
}

function patchAll() {
  applyTheme();
  patchTopbar();
  patchTape();
  patchWatchlistHeader();
  patchWatchlistList();
  patchAssetHead();
  patchStage();
  patchBenchTabs();
  patchBenchBody();
  patchTicket();
}

/* ============================================================
 * REAL INTERACTIVE EXECUTION HANDLERS (WALLET / POSITIONS / MCP)
 * ============================================================ */

function executeAmmOrder(co, side, faceRaw, sourceChannel = 'YOU') {
  const isZh = state.lang === 'zh';
  const pr = computePoolPricing(co, state.stressRatio);
  const face = Math.max(100, Math.round(Number(faceRaw) || 1000));
  const assetKey = `amm:${co.domain}`;
  const txHash = shortHash(`amm:${side}:${co.domain}:${face}:${Date.now()}`);

  if (side === 'buy') {
    const payNow = Math.round(face * pr.buyRate);
    if (payNow > state.wallet.aiusdBalance) {
      showToast(isZh ? `AIUSD 余额不足（需 ${fmtUsd(payNow)}），点右上角余额可领 +$25,000 测试 AIUSD` : `Insufficient AIUSD (need ${fmtUsd(payNow)}). Click wallet to mint +$25K.`, 'warn');
      return false;
    }
    state.wallet.aiusdBalance -= payNow;
    state.wallet.gasRebateSavedUsd += 2.85;

    const existing = state.positions.find((p) => p.assetKey === assetKey);
    if (existing) {
      existing.faceValue += face;
      existing.costBasisUsd += payNow;
      existing.entryBuyRate = existing.costBasisUsd / existing.faceValue;
    } else {
      state.positions.unshift({
        assetKey,
        market: 'amm',
        assetId: co.domain,
        assetName: co.name,
        faceValue: face,
        shares: 0,
        costBasisUsd: payNow,
        entryBuyRate: pr.buyRate,
        openedAt: Date.now(),
      });
    }

    state.orders.unshift({
      ts: nowTimeStr(),
      side: 'buy',
      assetName: co.name,
      aiusdDelta: -payNow,
      txHash,
      mode: 'DEMO_SIMULATED',
    });

    pushTapeEvent({
      id: `u-${Date.now()}`,
      ts: nowTimeStr(),
      channel: sourceChannel,
      side: 'buy',
      market: 'amm',
      targetId: co.domain,
      assetName: co.name,
      actorBlind: sourceChannel === 'MCP' ? 'Your MCP Agent' : 'Your ZKP Twin',
      txHash,
      amountUsd: payNow,
      priceLabel: pr.buyRate.toFixed(3),
      summaryZh: `${sourceChannel === 'MCP' ? 'MCP Agent' : '你的分身'} · Buy ${co.name} 面值 ${fmtUsd(face)} (实付 ${fmtUsd(payNow)}) · Gas $0`,
      summaryEn: `${sourceChannel === 'MCP' ? 'MCP Agent' : 'Your Twin'} · Buy ${co.name} ${fmtUsd(face)} (Paid ${fmtUsd(payNow)}) · Gas $0`,
      isUser: true,
    });

    showToast(isZh ? `Buy 成功 · ${co.name} 面值 ${fmtUsd(face)}（实付 ${fmtUsd(payNow)} AIUSD · 省 Gas $2.85）` : `Bought ${fmtUsd(face)} ${co.name} for ${fmtUsd(payNow)} AIUSD`);
    savePersisted();
    return true;
  }

  // SELL
  const pos = state.positions.find((p) => p.assetKey === assetKey);
  if (!pos || pos.faceValue <= 0) {
    showToast(isZh ? `你当前未持有 ${co.name}，请先点击 Buy 建仓后再试 Sell` : `No ${co.name} position held. Buy first to test Sell.`, 'warn');
    return false;
  }
  const sellFace = Math.min(face, pos.faceValue);
  const ratioSold = sellFace / pos.faceValue;
  const sellTotal = Math.round(sellFace * pr.sellRate);
  const now85 = Math.round(sellTotal * 0.85);
  const hold15 = sellTotal - now85;

  pos.faceValue -= sellFace;
  pos.costBasisUsd = Math.round(pos.costBasisUsd * (1 - ratioSold));
  if (pos.faceValue <= 1) {
    state.positions = state.positions.filter((p) => p.assetKey !== assetKey);
  }

  state.wallet.aiusdBalance += now85;
  state.wallet.gasRebateSavedUsd += 2.40;
  state.pendingHoldbacks.unshift({
    id: `HLD-${Date.now().toString(36).slice(-5).toUpperCase()}`,
    assetId: co.domain,
    assetName: co.name,
    amountAiusd: hold15,
    status: 'LOCKED',
    createdAt: Date.now(),
  });
  state.orders.unshift({
    ts: nowTimeStr(),
    side: 'sell',
    assetName: co.name,
    aiusdDelta: now85,
    txHash,
    mode: 'DEMO_SIMULATED',
  });

  pushTapeEvent({
    id: `u-${Date.now()}`,
    ts: nowTimeStr(),
    channel: 'YOU',
    side: 'sell',
    market: 'amm',
    targetId: co.domain,
    assetName: co.name,
    actorBlind: 'Your ZKP Twin',
    txHash,
    amountUsd: now85,
    priceLabel: pr.sellRate.toFixed(3),
    summaryZh: `你的分身 · Sell ${co.name} 立得 ${fmtUsd(now85)} (85%) + ${fmtUsd(hold15)} 锁定 45 天`,
    summaryEn: `Your Twin · Sell ${co.name} +${fmtUsd(now85)} instant + ${fmtUsd(hold15)} 45d`,
    isUser: true,
  });

  showToast(isZh ? `Sell 成功 · 85% (${fmtUsd(now85)}) 已入账，15% (${fmtUsd(hold15)}) 进入 45 天锁定追踪` : `Sold · ${fmtUsd(now85)} settled + ${fmtUsd(hold15)} in 45d holdback`);
  savePersisted();
  return true;
}

function executePreipoOrder(pool, side, amtRaw) {
  const isZh = state.lang === 'zh';
  const snap = computePreipoSnapshot(pool, state.preipoOtcShockBps);
  const amt = Math.max(100, Math.round(Number(amtRaw) || 5000));
  const assetKey = `preipo:${pool.id}`;
  const txHash = shortHash(`preipo:${side}:${pool.id}:${amt}:${Date.now()}`);

  if (side === 'buy') {
    if (amt > state.wallet.aiusdBalance) {
      showToast(isZh ? `AIUSD 余额不足，点右上角可免费领 +$25,000 测试 AIUSD` : 'Insufficient AIUSD balance.', 'warn');
      return false;
    }
    const shares = amt / snap.buyPrice;
    state.wallet.aiusdBalance -= amt;
    state.wallet.gasRebateSavedUsd += 3.10;
    const ex = state.positions.find((p) => p.assetKey === assetKey);
    if (ex) {
      ex.shares += shares;
      ex.costBasisUsd += amt;
    } else {
      state.positions.unshift({
        assetKey,
        market: 'preipo',
        assetId: pool.id,
        assetName: pool.name,
        faceValue: amt,
        shares,
        costBasisUsd: amt,
        openedAt: Date.now(),
      });
    }
    state.orders.unshift({ ts: nowTimeStr(), side: 'buy', assetName: pool.name, aiusdDelta: -amt, txHash, mode: 'DEMO_SIMULATED' });
    pushTapeEvent({
      id: `u-${Date.now()}`,
      ts: nowTimeStr(),
      channel: 'YOU',
      side: 'buy',
      market: 'preipo',
      targetId: pool.id,
      assetName: pool.name,
      actorBlind: 'Your ZKP Twin',
      txHash,
      amountUsd: amt,
      priceLabel: `$${snap.buyPrice.toFixed(2)}`,
      summaryZh: `你的分身 · Buy ${pool.name} ${fmtUsd(amt)} (${shares.toFixed(1)} sh) · MM 点差 ${snap.bidAskBps}bps`,
      summaryEn: `Your Twin · Buy ${pool.name} ${fmtUsd(amt)} (${shares.toFixed(1)} sh)`,
      isUser: true,
    });
    showToast(isZh ? `Pre-IPO Buy 演示成交 · 获得 ${shares.toFixed(2)} 份 ${pool.name}` : `Bought ${shares.toFixed(2)} shares of ${pool.name}`);
    savePersisted();
    return true;
  }

  const pos = state.positions.find((p) => p.assetKey === assetKey);
  if (!pos || pos.shares <= 0) {
    showToast(isZh ? `暂未持有 ${pool.name}，请先 Buy 后再 Sell` : `No ${pool.name} position held.`, 'warn');
    return false;
  }
  const maxProceeds = pos.shares * snap.sellPrice;
  const sellAmt = Math.min(amt, Math.round(maxProceeds));
  const sharesSold = sellAmt / snap.sellPrice;
  const frac = clamp(sharesSold / pos.shares, 0, 1);
  pos.shares -= sharesSold;
  pos.costBasisUsd = Math.round(pos.costBasisUsd * (1 - frac));
  if (pos.shares <= 0.05) state.positions = state.positions.filter((p) => p.assetKey !== assetKey);

  state.wallet.aiusdBalance += sellAmt;
  state.wallet.gasRebateSavedUsd += 3.10;
  state.orders.unshift({ ts: nowTimeStr(), side: 'sell', assetName: pool.name, aiusdDelta: sellAmt, txHash, mode: 'DEMO_SIMULATED' });
  pushTapeEvent({
    id: `u-${Date.now()}`,
    ts: nowTimeStr(),
    channel: 'YOU',
    side: 'sell',
    market: 'preipo',
    targetId: pool.id,
    assetName: pool.name,
    actorBlind: 'Your ZKP Twin',
    txHash,
    amountUsd: sellAmt,
    priceLabel: `$${snap.sellPrice.toFixed(2)}`,
    summaryZh: `你的分身 · Sell ${pool.name} 到账 +${fmtUsd(sellAmt)} AIUSD`,
    summaryEn: `Your Twin · Sell ${pool.name} +${fmtUsd(sellAmt)} AIUSD`,
    isUser: true,
  });
  showToast(isZh ? `Pre-IPO Sell 演示成交 · +${fmtUsd(sellAmt)} AIUSD 已入账` : `Sold ${pool.name} for +${fmtUsd(sellAmt)} AIUSD`);
  savePersisted();
  return true;
}

function executeVaultJoin(vault, amtRaw) {
  const isZh = state.lang === 'zh';
  const amt = Math.max(1000, Math.round(Number(amtRaw) || 10000));
  if (amt > state.wallet.aiusdBalance) {
    showToast(isZh ? 'AIUSD 余额不足，点击右上角余额可领 +$25,000 测试 AIUSD' : 'Insufficient AIUSD balance.', 'warn');
    return false;
  }
  const txHash = shortHash(`vlt:${vault.id}:${amt}:${Date.now()}`);
  state.wallet.aiusdBalance -= amt;
  state.wallet.gasRebateSavedUsd += 4.20;
  const cur = state.vaultContributions[vault.id] || { usd: 0, channel: state.vaultChannel };
  state.vaultContributions[vault.id] = { usd: cur.usd + amt, channel: state.vaultChannel };

  const assetKey = `vault:${vault.id}`;
  const ex = state.positions.find((p) => p.assetKey === assetKey);
  if (ex) {
    ex.faceValue += amt;
    ex.costBasisUsd += amt;
  } else {
    state.positions.unshift({
      assetKey,
      market: 'vault',
      assetId: vault.id,
      assetName: isZh ? vault.nameZh : vault.nameEn,
      faceValue: amt,
      shares: 0,
      costBasisUsd: amt,
      openedAt: Date.now(),
    });
  }

  state.orders.unshift({
    ts: nowTimeStr(),
    side: 'vault',
    assetName: isZh ? vault.nameZh : vault.nameEn,
    aiusdDelta: -amt,
    txHash,
    mode: 'DEMO_SIMULATED',
  });

  const snap = computeVaultSnapshot(vault, state.vaultContributions[vault.id], state.vaultSimActivity[vault.id]);
  pushTapeEvent({
    id: `u-${Date.now()}`,
    ts: nowTimeStr(),
    channel: state.vaultChannel === 'telegram' ? 'TG' : 'VAULT',
    side: 'join',
    market: 'vault',
    targetId: vault.id,
    assetName: isZh ? vault.nameZh : vault.nameEn,
    actorBlind: state.vaultChannel === 'telegram' ? 'Your TG Agent' : 'Your On-Chain Agent',
    txHash,
    amountUsd: amt,
    priceLabel: `${snap.progressPct}%`,
    summaryZh: `你的 Agent · 跟投 ${vault.code} +${fmtUsd(amt)} AIUSD (进度 ${snap.progressPct}%)`,
    summaryEn: `Your Agent · Joined ${vault.code} +${fmtUsd(amt)} AIUSD (${snap.progressPct}%)`,
    isUser: true,
  });

  showToast(isZh ? `已加入机枪池 ${vault.code} · 投入 ${fmtUsd(amt)} AIUSD（进度 ${snap.progressPct}%）` : `Joined Vault ${vault.code} · ${fmtUsd(amt)} AIUSD`);
  savePersisted();
  return true;
}

function runMcpTool(toolName) {
  const isZh = state.lang === 'zh';
  const payload = buildMcpRpcPayload(toolName, state, helpers);
  state.mcpLogs.unshift({
    ts: nowTimeStr(),
    tool: toolName,
    latencyMs: payload.latencyMs,
    request: payload.request,
    response: payload.response,
  });
  if (state.mcpLogs.length > 12) state.mcpLogs.length = 12;

  if (toolName === 'aiusd_trade' && state.mcpSyncToPortfolio) {
    const co = getSelectedAmm();
    if (co) executeAmmOrder(co, 'buy', 1000, 'MCP');
  } else {
    showToast(isZh ? `MCP ${toolName}() 返回 200 OK (${payload.latencyMs}ms)` : `MCP ${toolName}() 200 OK (${payload.latencyMs}ms)`);
  }

  patchTopbar();
  patchStage();
  patchBenchTabs();
  if (state.benchTab === 'portfolio') patchBenchBody();
}

function triggerOtcShock() {
  const isZh = state.lang === 'zh';
  const pool = getSelectedPreipo();
  state.preipoOtcShockBps = 45;
  patchAssetHead();
  patchStage();
  showToast(isZh ? `外部 OTC 上涨 +45 bps · 第三方 MM 正在用 AIUSD 自动搬砖拉平价差…` : 'External OTC +45 bps · 3P MM bots arbitraging in AIUSD…', 'warn');

  setTimeout(() => {
    state.preipoOtcShockBps = 0;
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
      summaryEn: `3P MM Bot · Re-pegged ${pool.name.split(' · ')[0]} spread to ${snap.bidAskBps}bps`,
      isUser: false,
    });
    if (state.market === 'preipo') {
      patchAssetHead();
      patchStage();
    }
    showToast(isZh ? `MM 搬砖完成 · 点差已收窄回 ${snap.bidAskBps} bps` : `MM Arbitrage complete · Spread restored to ${snap.bidAskBps} bps`);
  }, 950);
}

function askCopilot(text) {
  const clean = String(text || '').trim();
  if (!clean) return;
  state.benchTab = 'copilot';
  state.messages.push({ role: 'user', text: clean });
  const reply = buildCopilotReply(clean, state, helpers);
  state.messages.push({ role: 'ai', ts: nowTimeStr(), ...reply });

  if (reply.effect) {
    if (reply.effect.type === 'stress') {
      state.market = 'amm';
      state.stressRatio = reply.effect.value;
    } else if (reply.effect.type === 'prefill_amm') {
      state.market = 'amm';
      state.selectedAmmDomain = reply.effect.domain;
      state.side = reply.effect.side;
      state.faceValue = reply.effect.faceValue;
    }
  }
  patchAll();
}

/* ============================================================
 * SINGLE DELEGATED EVENT HUB (ZERO MEMORY LEAKS)
 * ============================================================ */

function bindEvents() {
  const root = document.getElementById('match-root');
  if (!root) return;

  // Keyboard shortcut '/' focuses Watchlist search
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
      e.preventDefault();
      document.getElementById('lkSearchInput')?.focus();
    }
  });

  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-lk-market],[data-lk-theme],[data-lk-lang],[data-lk-faucet],[data-lk-signin],[data-lk-sort],[data-lk-pick-amm],[data-lk-pick-preipo],[data-lk-pick-vault],[data-lk-pick-node],[data-lk-stress],[data-lk-otc-shock],[data-lk-vault-pulse],[data-lk-mcp],[data-lk-copy-mcp],[data-lk-feemodel],[data-lk-btab],[data-lk-tapemode],[data-lk-psub],[data-lk-quick-sell],[data-lk-unlock-hold],[data-lk-side],[data-lk-vch],[data-lk-zkp],[data-lk-pct],[data-lk-amt],[data-lk-nodevol],[data-lk-nodetier],[data-lk-ask],[data-lk-aiact],[data-lk-load-buy],[data-lk-jump-preipo],[data-lk-jump-vault],[data-lk-tape-jump],[data-lk-tape-toggle]');
    if (!t) return;
    const isZh = state.lang === 'zh';

    if (t.dataset.lkMarket) {
      state.market = t.dataset.lkMarket;
      state.boardQuery = '';
      const searchEl = document.getElementById('lkSearchInput');
      if (searchEl) searchEl.value = '';
      savePersisted();
      patchAll();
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

    if (t.dataset.lkFaucet) {
      state.wallet.aiusdBalance += 25000;
      savePersisted();
      patchTopbar();
      patchTicket();
      showToast(isZh ? '已领取 +$25,000 演示 AIUSD' : 'Minted +$25,000 demo AIUSD');
      return;
    }

    if (t.dataset.lkSignin) {
      if (window.LokaAccount?.openAuth) window.LokaAccount.openAuth();
      else showToast(isZh ? '访客沙盒模式已开启：你的持仓与成交会自动保存在本地浏览器' : 'Sandbox mode active: portfolio persists locally.');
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
      syncCalcFromAmm();
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }

    if (t.dataset.lkPickPreipo) {
      state.selectedPreipoId = t.dataset.lkPickPreipo;
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }

    if (t.dataset.lkPickVault) {
      state.selectedVaultId = t.dataset.lkPickVault;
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
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }

    if (t.dataset.lkStress) {
      state.stressRatio = Number(t.dataset.lkStress);
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      if (state.benchTab === 'portfolio') patchBenchBody();
      return;
    }

    if (t.dataset.lkOtcShock) {
      triggerOtcShock();
      return;
    }

    if (t.dataset.lkVaultPulse) {
      const v = getSelectedVault();
      const cur = state.vaultSimActivity[v.id] || { extraUsd: 0, extraTgAgents: 0, extraOnchainAgents: 0 };
      const addUsd = 50000;
      const isTg = (cur.extraTgAgents + cur.extraOnchainAgents) % 2 === 0;
      state.vaultSimActivity[v.id] = {
        extraUsd: cur.extraUsd + addUsd,
        extraTgAgents: cur.extraTgAgents + (isTg ? 1 : 0),
        extraOnchainAgents: cur.extraOnchainAgents + (isTg ? 0 : 1),
      };
      pushTapeEvent({
        id: `vp-${Date.now()}`,
        ts: nowTimeStr(),
        channel: isTg ? 'TG' : 'VAULT',
        side: 'join',
        market: 'vault',
        targetId: v.id,
        assetName: isZh ? v.nameZh : v.nameEn,
        actorBlind: isTg ? 'TG Agent #KR-21' : 'On-Chain #7c1f',
        txHash: shortHash(`vp:${Date.now()}`),
        amountUsd: addUsd,
        priceLabel: v.estReturnPct,
        summaryZh: `${isTg ? 'TG Agent #KR-21' : '链上 Agent'} · 自动跟单 ${v.code} +$50,000 AIUSD`,
        summaryEn: `${isTg ? 'TG Agent #KR-21' : 'On-Chain Agent'} · Auto-filled ${v.code} +$50,000`,
        isUser: false,
      });
      patchWatchlistList();
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }

    if (t.dataset.lkMcp) {
      runMcpTool(t.dataset.lkMcp);
      return;
    }

    if (t.dataset.lkCopyMcp) {
      navigator.clipboard?.writeText(MCP_CONFIG_SNIPPET).catch(() => {});
      showToast(isZh ? '已复制 mcp.json（可直接粘贴至 Codex / Claude / Telegram Agent）' : 'Copied mcp.json config to clipboard');
      return;
    }

    if (t.dataset.lkFeemodel) {
      state.nodeFeeRateModel = t.dataset.lkFeemodel;
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }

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

    if (t.dataset.lkQuickSell) {
      const pos = state.positions.find((p) => p.assetKey === t.dataset.lkQuickSell);
      if (!pos) return;
      state.market = pos.market;
      state.side = 'sell';
      if (pos.market === 'amm') {
        state.selectedAmmDomain = pos.assetId;
        state.faceValue = Math.round(pos.faceValue);
      } else if (pos.market === 'preipo') {
        state.selectedPreipoId = pos.assetId;
        const p = PREIPO_POOLS.find((x) => x.id === pos.assetId);
        state.preipoQtyUsd = Math.round(pos.shares * (p ? p.sellPrice : 90));
      }
      patchAll();
      document.getElementById('lkOrderCta')?.focus();
      return;
    }

    if (t.dataset.lkUnlockHold) {
      const h = state.pendingHoldbacks.find((x) => x.id === t.dataset.lkUnlockHold && x.status === 'LOCKED');
      if (!h) return;
      h.status = 'UNLOCKED';
      state.wallet.aiusdBalance += h.amountAiusd;
      state.orders.unshift({
        ts: nowTimeStr(),
        side: 'unlock',
        assetName: h.assetName,
        aiusdDelta: h.amountAiusd,
        txHash: shortHash(`unl:${h.id}`),
        mode: 'DEMO_SIMULATED',
      });
      savePersisted();
      patchTopbar();
      patchBenchTabs();
      patchBenchBody();
      patchTicket();
      showToast(isZh ? `45 天观察期到期 · +${fmtUsd(h.amountAiusd)} AIUSD 已划转至可用余额` : `45d holdback unlocked · +${fmtUsd(h.amountAiusd)} AIUSD`);
      return;
    }

    if (t.dataset.lkSide) {
      state.side = t.dataset.lkSide;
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
      patchTicket();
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
          state.faceValue = pos ? Math.max(100, Math.round(pos.faceValue * pct)) : 1000;
        }
        const inp = document.getElementById('lkAmountInput');
        if (inp) inp.value = String(state.faceValue);
      } else if (state.market === 'preipo') {
        const p = getSelectedPreipo();
        if (state.side === 'buy') {
          state.preipoQtyUsd = Math.max(500, Math.round((state.wallet.aiusdBalance * pct) / 100) * 100);
        } else {
          const pos = state.positions.find((x) => x.assetKey === `preipo:${p.id}`);
          state.preipoQtyUsd = pos ? Math.max(100, Math.round(pos.shares * p.sellPrice * pct)) : 1000;
        }
        const inp = document.getElementById('lkAmountInput');
        if (inp) inp.value = String(state.preipoQtyUsd);
      }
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
      patchStage();
      patchTicket();
      return;
    }

    if (t.dataset.lkNodetier) {
      state.nodeAllocPct = Number(t.dataset.lkNodetier);
      patchAssetHead();
      patchStage();
      patchTicket();
      return;
    }

    if (t.dataset.lkAsk) {
      askCopilot(t.dataset.lkAsk);
      return;
    }

    if (t.dataset.lkAiact) {
      try {
        const act = JSON.parse(t.dataset.lkAiact);
        if (act.type === 'market') {
          state.market = act.value;
          patchAll();
        } else if (act.type === 'stress') {
          state.market = 'amm';
          state.stressRatio = act.value;
          patchAll();
        } else if (act.type === 'otc_shock') {
          state.market = 'preipo';
          patchAll();
          triggerOtcShock();
        } else if (act.type === 'run_mcp') {
          state.market = 'mcp';
          patchAll();
          runMcpTool(act.value);
        } else if (act.type === 'prefill_amm') {
          state.market = 'amm';
          state.selectedAmmDomain = act.domain;
          state.side = act.side;
          state.faceValue = act.faceValue;
          patchAll();
          document.getElementById('lkOrderCta')?.focus();
        }
      } catch {}
      return;
    }

    if (t.dataset.lkLoadBuy) {
      const [dom, faceStr] = t.dataset.lkLoadBuy.split('|');
      state.market = 'amm';
      state.selectedAmmDomain = dom;
      state.side = 'buy';
      state.faceValue = Math.max(100, Number(faceStr) || 5000);
      patchAll();
      showToast(isZh ? `已载入右侧 Buy 下单框 · 确认后即可一键成交` : 'Loaded into Buy ticket');
      return;
    }

    if (t.dataset.lkJumpPreipo) {
      state.market = 'preipo';
      state.selectedPreipoId = t.dataset.lkJumpPreipo;
      patchAll();
      return;
    }

    if (t.dataset.lkJumpVault) {
      state.market = 'vault';
      state.selectedVaultId = t.dataset.lkJumpVault;
      patchAll();
      return;
    }

    if (t.dataset.lkTapeJump) {
      const [mkt, id] = t.dataset.lkTapeJump.split('|');
      state.market = mkt;
      if (mkt === 'amm') state.selectedAmmDomain = id;
      else if (mkt === 'preipo') state.selectedPreipoId = id;
      else if (mkt === 'vault') state.selectedVaultId = id;
      else if (mkt === 'mcp') state.selectedNodeId = id;
      patchAll();
      return;
    }

    if (t.dataset.lkTapeToggle) {
      state.tapePaused = !state.tapePaused;
      patchTape();
    }
  });

  // Smooth non-destructive input listeners (zero cursor/pointer loss!)
  root.addEventListener('input', (e) => {
    const el = e.target;
    if (el.id === 'lkSearchInput') {
      state.boardQuery = el.value;
      patchWatchlistList();
      return;
    }

    if (el.id === 'lkAmountInput') {
      const v = Math.max(100, Number(el.value) || 0);
      if (state.market === 'amm') state.faceValue = v;
      else if (state.market === 'preipo') state.preipoQtyUsd = v;
      else if (state.market === 'vault') state.vaultAmtUsd = v;
      patchTicketCalcOnly();
      return;
    }

    if (el.id === 'lkStressSlider') {
      state.stressRatio = clamp(Number(el.value) / 100, 0.5, 1.5);
      // Update label & SVG smoothly without destroying the slider itself!
      const valLbl = el.parentElement?.querySelector('.lk-stress-val');
      if (valLbl) {
        valLbl.textContent = `${Math.round(state.stressRatio * 100)}%`;
        valLbl.classList.toggle('is-warn', state.stressRatio < 0.8);
      }
      const svgWrap = document.querySelector('[data-lk-amm-svg-wrap="1"]');
      const co = getSelectedAmm();
      if (svgWrap && co) {
        const tmp = document.createElement('div');
        tmp.innerHTML = renderAmmChart(co, state);
        const newSvg = tmp.querySelector('[data-lk-amm-svg-wrap="1"]');
        if (newSvg) svgWrap.innerHTML = newSvg.innerHTML;
        const fPill = document.querySelector('.lk-formula-pill');
        const newFPill = tmp.querySelector('.lk-formula-pill');
        if (fPill && newFPill) fPill.textContent = newFPill.textContent;
      }
      patchAssetHead();
      patchWatchlistList();
      patchTicketCalcOnly();
      if (state.benchTab === 'portfolio') patchBenchBody();
      return;
    }

    if (el.id === 'lkNodeVolSlider') {
      state.nodeVolUsd = Number(el.value);
      const lbl = document.getElementById('lkNodeVolLbl');
      if (lbl) lbl.textContent = fmtCompact(state.nodeVolUsd);
      patchAssetHead();
      patchStage();
      const rec = document.getElementById('lkTicketReceipt');
      if (rec) {
        const calc = computeNodeYield(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct);
        const isZh = state.lang === 'zh';
        rec.innerHTML = `
          <div class="lk-r-line is-hero"><span>${isZh ? '节点预计月收益' : 'Est. Monthly Payout'}</span><b class="num">${fmtUsd(calc.monthlyNodePayout)} AIUSD</b></div>
          <div class="lk-r-line"><span>${isZh ? '预计年化节点池' : 'Annualized Pool'}</span><b class="num is-buy">${fmtUsd(calc.annualNodePayout)}</b></div>
          <div class="lk-r-line"><span>${isZh ? '协议费率口径' : 'Protocol Fee Model'}</span><b class="num">${calc.feeRateLabel}</b></div>
          <div class="lk-r-line"><span>${isZh ? '社区入场保底' : 'User Gas Protection'}</span><b class="is-buy">${isZh ? 'Gas $0.00（100% 补贴）' : '100% Gas Rebated'}</b></div>
          <div class="lk-r-line"><span>${isZh ? '结算通道' : 'Settlement Rail'}</span><b class="num">AIUSD · MCP T+0</b></div>`;
      }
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
      if (state.calcOverlayEnabled && state.market === 'amm') patchStage();
    }
  });

  root.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'lkMcpSyncPos') {
      state.mcpSyncToPortfolio = el.checked;
      return;
    }
    if (el.dataset.lkCalcPin) {
      state.calcOverlayEnabled = el.checked;
      if (state.market === 'amm') patchStage();
    }
  });

  // AMM Chart Crosshair Hover (lightweight, only updates SVG when t changes)
  root.addEventListener('pointermove', (e) => {
    if (state.market !== 'amm') return;
    const svg = e.target.closest('[data-lk-amm-svg-wrap="1"] svg');
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 760;
    const tVal = Math.round(clamp(((relX - 50) / (760 - 74)) * 26, 1, 25) * 2) / 2;
    if (tVal !== state.hoverAmmT) {
      state.hoverAmmT = tVal;
      const svgWrap = document.querySelector('[data-lk-amm-svg-wrap="1"]');
      const co = getSelectedAmm();
      if (svgWrap && co) {
        const tmp = document.createElement('div');
        tmp.innerHTML = renderAmmChart(co, state);
        const newSvg = tmp.querySelector('[data-lk-amm-svg-wrap="1"]');
        if (newSvg) svgWrap.innerHTML = newSvg.innerHTML;
      }
    }
  });

  root.addEventListener('pointerleave', (e) => {
    if (e.target.closest?.('[data-lk-amm-svg-wrap="1"]') && state.hoverAmmT != null) {
      state.hoverAmmT = null;
      if (state.market === 'amm') patchStage();
    }
  }, true);

  // Forms: Copilot & Execution Order Submit
  root.addEventListener('submit', (e) => {
    if (e.target.id === 'lkCopilotForm') {
      e.preventDefault();
      const inp = document.getElementById('lkCopilotInput');
      if (!inp || !inp.value.trim()) return;
      const q = inp.value.trim();
      inp.value = '';
      askCopilot(q);
      return;
    }

    if (e.target.id === 'lkOrderForm') {
      e.preventDefault();
      let ok = false;
      if (state.market === 'amm') {
        const co = getSelectedAmm();
        if (co) ok = executeAmmOrder(co, state.side, state.faceValue, 'YOU');
      } else if (state.market === 'preipo') {
        ok = executePreipoOrder(getSelectedPreipo(), state.side, state.preipoQtyUsd);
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

// Start Live A2A Tape heartbeat (auto-pauses on hidden tab or user pause)
function startLiveTapeLoop() {
  setInterval(() => {
    if (document.hidden || state.tapePaused || !state.projects.length) return;
    state.tapeSeq += 1;
    const ev = generateLiveTapeEvent(state.projects, state.tapeSeq);
    pushTapeEvent(ev);
  }, 5200);
}

async function boot() {
  applyTheme();
  mountShell();
  bindEvents();
  await loadMarketData();
  patchAll();
  startLiveTapeLoop();
}

boot();
