// Loka Agent-to-Agent (A2A) Privacy Exchange UI (V10)
// Unified 4-pillar experience from the A2A Exchange Blueprint:
//   1. AMM Cashflow Pools (P = q^t instant Buy / Sell, live /api/discovery companies)
//   2. Pre-IPO Liquidity Pools (Seller >=$500K base pool + Exchange pool + 3rd-party MM arbitrage in AIUSD)
//   3. On-Chain & Telegram Agent Vaults (Privacy twin simulation + auto-aggregated big-deal execution)
//   4. AIUSD-MCP & JP/KR Local Nodes (MCP tools for Twin / Codex / Telegram + Gas rebate + 40%-50% fee pool)

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const fmtUsd = (n) => {
  const num = Number(n);
  if (!Number.isFinite(num) || num <= 0) return '$0';
  return '$' + Math.round(num).toLocaleString('en-US');
};

const fmtCompact = (n) => {
  const num = Number(n);
  if (!Number.isFinite(num) || num <= 0) return '$0';
  if (num >= 1_000_000) return '$' + (num / 1_000_000).toFixed(2).replace(/\.?0+$/, '') + 'M';
  if (num >= 1_000) return '$' + Math.round(num / 1_000).toLocaleString('en-US') + 'K';
  return '$' + Math.round(num);
};

const ICON_PALETTE = [
  ['#e6f4f1', '#096b60'],
  ['#eef2ff', '#3730a3'],
  ['#e0f2fe', '#0369a1'],
  ['#fef3c7', '#92400e'],
  ['#ede9fe', '#5b21b6'],
  ['#ecfdf5', '#065f46'],
];

const PREIPO_POOLS = [
  {
    id: 'preipo-databricks',
    code: 'DB',
    bg: '#fef2f2',
    fg: '#b91c1c',
    name: 'Databricks · Pre-IPO SPV',
    sector: 'Enterprise Data & AI',
    sellerBaseUsd: 600000,
    exchangePoolUsd: 250000,
    mmArbUsd: 480000,
    buyPrice: 92.4,
    sellPrice: 90.8,
    otcRefPrice: 92.6,
    discountPct: '-26%',
    mmSpreadBps: '18 bps',
    statusZh: '票方 $600K 底池已锁定 · MM 搬砖在线',
    statusEn: '$600K Seller Pool Locked · MM Live',
  },
  {
    id: 'preipo-stripe',
    code: 'ST',
    bg: '#eef2ff',
    fg: '#4338ca',
    name: 'Stripe · Secondary Pool',
    sector: 'Global Payments Infra',
    sellerBaseUsd: 800000,
    exchangePoolUsd: 300000,
    mmArbUsd: 650000,
    buyPrice: 95.1,
    sellPrice: 93.9,
    otcRefPrice: 95.2,
    discountPct: '-22%',
    mmSpreadBps: '12 bps',
    statusZh: '票方 $800K 底池已锁定 · MM 搬砖在线',
    statusEn: '$800K Seller Pool Locked · MM Live',
  },
  {
    id: 'preipo-spacex',
    code: 'SX',
    bg: '#e0f2fe',
    fg: '#0369a1',
    name: 'SpaceX · Allocation Pool',
    sector: 'Aerospace & Starlink',
    sellerBaseUsd: 1000000,
    exchangePoolUsd: 350000,
    mmArbUsd: 720000,
    buyPrice: 118.5,
    sellPrice: 116.2,
    otcRefPrice: 118.8,
    discountPct: '-18%',
    mmSpreadBps: '22 bps',
    statusZh: '票方 $1.0M 底池已锁定 · AIUSD 结算',
    statusEn: '$1.0M Seller Pool Locked · AIUSD',
  },
  {
    id: 'preipo-anthropic',
    code: 'AN',
    bg: '#ecfdf5',
    fg: '#065f46',
    name: 'Anthropic · SPV Pool',
    sector: 'Frontier AI Models',
    sellerBaseUsd: 500000,
    exchangePoolUsd: 200000,
    mmArbUsd: 360000,
    buyPrice: 86.0,
    sellPrice: 84.1,
    otcRefPrice: 86.3,
    discountPct: '-25%',
    mmSpreadBps: '25 bps',
    statusZh: '满足 $500K 最低底池门槛 · 审核就绪',
    statusEn: 'Meets $500K Min Base Pool · Ready',
  },
];

const AGENT_VAULTS = [
  {
    id: 'vault-saas-01',
    code: 'V1',
    bg: '#e6f4f1',
    fg: '#096b60',
    name: 'US AI SaaS 联合现金流大单 #01',
    nameEn: 'US AI SaaS Cashflow Syndicate #01',
    targetUsd: 1200000,
    filledUsd: 888000,
    agentCount: 42,
    tgAgents: 26,
    onchainAgents: 16,
    estReturnPct: '15.8%',
    tenorZh: '12 个月 · 按月自动回款',
    tenorEn: '12m · Monthly Auto-Payout',
    privacyZh: '双分身已完成底价模拟 · 双方身份加密保护',
    privacyEn: 'Twin Simulation Complete · Identities Masked',
  },
  {
    id: 'vault-gpu-02',
    code: 'V2',
    bg: '#eef2ff',
    fg: '#3730a3',
    name: 'H200/B200 算力集群抵押大单 #02',
    nameEn: 'H200/B200 GPU Collateral Vault #02',
    targetUsd: 3500000,
    filledUsd: 2450000,
    agentCount: 68,
    tgAgents: 39,
    onchainAgents: 29,
    estReturnPct: '13.6%',
    tenorZh: '18 个月 · UCC-1 硬件抵押',
    tenorEn: '18m · First-Lien GPU Collateral',
    privacyZh: '双分身已完成租约核验 · 隐私托管交割',
    privacyEn: 'Lease Verified by Twins · Private Escrow',
  },
  {
    id: 'vault-preipo-03',
    code: 'V3',
    bg: '#fef3c7',
    fg: '#92400e',
    name: '硅谷头部 Pre-IPO 隐私拼单池 #03',
    nameEn: 'Silicon Valley Pre-IPO Private Vault #03',
    targetUsd: 2000000,
    filledUsd: 1320000,
    agentCount: 31,
    tgAgents: 19,
    onchainAgents: 12,
    estReturnPct: '折价 24%',
    tenorZh: '票方已押 $500K 底池 · AIUSD 结算',
    tenorEn: '$500K Seller Pool Locked · AIUSD',
    privacyZh: '卖方底牌全程保密 · 满额即合约自动清算',
    privacyEn: 'Seller Blind Until Close · Auto-Settlement',
  },
];

const LOCAL_NODES = [
  {
    id: 'jp-tokyo',
    code: 'JP',
    bg: '#fef2f2',
    fg: '#b91c1c',
    nameZh: '日本东京节点 · Tokyo A2A Desk',
    nameEn: 'Japan Tokyo Node · Tokyo A2A Desk',
    region: 'Tokyo / Osaka',
    volumeUsd: 3800000,
    feeShareBand: '45%',
    gasRebateZh: '100% Gas & 基础费保底返还',
    gasRebateEn: '100% Gas & Base Fee Rebate',
    statusZh: '首发重点招募中',
    statusEn: 'Launch Priority',
  },
  {
    id: 'kr-seoul',
    code: 'KR',
    bg: '#eef2ff',
    fg: '#3730a3',
    nameZh: '韩国首尔节点 · Seoul Agent Guild',
    nameEn: 'Korea Seoul Node · Seoul Agent Guild',
    region: 'Seoul / Gangnam',
    volumeUsd: 4600000,
    feeShareBand: '50%',
    gasRebateZh: '100% Gas & 基础费保底返还',
    gasRebateEn: '100% Gas & Base Fee Rebate',
    statusZh: '首发重点招募中',
    statusEn: 'Launch Priority',
  },
  {
    id: 'sg-asia',
    code: 'SG',
    bg: '#e6f4f1',
    fg: '#096b60',
    nameZh: '新加坡节点 · SG Meridian Syndicate',
    nameEn: 'Singapore Node · SG Meridian Syndicate',
    region: 'Singapore',
    volumeUsd: 2850000,
    feeShareBand: '40%',
    gasRebateZh: '100% Gas & 基础费保底返还',
    gasRebateEn: '100% Gas & Base Fee Rebate',
    statusZh: '已运行',
    statusEn: 'Active',
  },
  {
    id: 'cn-global',
    code: 'CN',
    bg: '#ecfdf5',
    fg: '#065f46',
    nameZh: '海外华人节点 · Pacific Cashflow Guild',
    nameEn: 'Overseas CN Node · Pacific Guild',
    region: 'HK / Bay Area',
    volumeUsd: 4120000,
    feeShareBand: '45%',
    gasRebateZh: '100% Gas & 基础费保底返还',
    gasRebateEn: '100% Gas & Base Fee Rebate',
    statusZh: '已运行',
    statusEn: 'Active',
  },
];

const state = {
  lang: 'zh',
  market: 'amm', // 'amm' | 'preipo' | 'vault' | 'mcp'
  side: 'buy', // 'buy' | 'sell'
  vaultChannel: 'direct', // 'direct' | 'telegram'
  revenueHalved: false,
  faceValue: 1000,
  preipoQtyUsd: 5000,
  vaultAmtUsd: 10000,
  nodeVolUsd: 5000000,
  nodeShareRate: 45,
  aiusdBalance: 25000,
  boardQuery: '',
  projects: [],
  selectedAmmDomain: null,
  selectedPreipoId: PREIPO_POOLS[0].id,
  selectedVaultId: AGENT_VAULTS[0].id,
  selectedNodeId: LOCAL_NODES[0].id,
  vaultExtraFill: {},
  signedIn: false,
  orders: [],
  messages: [],
  input: '',
  busy: false,
  calcU: 170000,
  calcM: 17000,
  calcQ: 0.99,
};

function hashCode(str) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function computePoolPricing(company, halved = false) {
  const rawRev30d = Math.max(15000, Number(company?.mrr) || 170000);
  const rev30d = halved ? Math.round(rawRev30d * 0.5) : rawRev30d;
  const m = Math.max(1000, Math.round(rev30d * 0.10));
  const U = Math.round(rawRev30d * (company?.unpaidMonthsBase || 10) * 0.10);
  const t = Number((U / m).toFixed(1));
  const q = company?.q || 0.99;
  const buyRate = Math.pow(q, t);
  const sellRate = Math.min(0.90, buyRate * buyRate);
  return {
    rawRev30d,
    rev30d,
    m,
    U,
    t,
    q,
    buyRate,
    sellRate,
    buyPer1000: Math.round(1000 * buyRate),
    profitPer1000: Math.round(1000 - 1000 * buyRate),
    sellPer1000: Math.round(1000 * sellRate),
    sellInstant85: Math.round(1000 * sellRate * 0.85),
    sellHold15: Math.round(1000 * sellRate) - Math.round(1000 * sellRate * 0.85),
    buyZhe: (buyRate * 10).toFixed(2),
    sellZhe: (sellRate * 10).toFixed(2),
  };
}

async function apiV2(path, body) {
  const res = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    credentials: 'same-origin',
    cache: 'no-store',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

async function loadData() {
  try {
    const [dRes, acctRes] = await Promise.all([
      fetch('/api/discovery', { headers: { Accept: 'application/json' } }),
      apiV2('/api/v2/rounds/account'),
    ]);
    const disc = dRes.ok ? await dRes.json() : { projects: [] };
    const raw = Array.isArray(disc?.projects) ? disc.projects : Array.isArray(disc) ? disc : [];
    const seen = new Set();
    const list = [];
    raw.forEach((p, idx) => {
      const dom = String(p?.domain || '').trim().toLowerCase();
      const mrr = p.mrr != null && Number.isFinite(Number(p.mrr)) && Number(p.mrr) > 0 ? Number(p.mrr) : 0;
      if (!dom || seen.has(dom) || mrr <= 0) return;
      seen.add(dom);
      const seed = hashCode(dom || String(idx));
      const [bg, fg] = ICON_PALETTE[seed % ICON_PALETTE.length];
      const initials = String(p.name || dom).replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '').slice(0, 2).toUpperCase() || 'AI';
      const growth = p.growth != null && p.growth !== '' && Number.isFinite(Number(p.growth)) ? Number(p.growth) : null;
      const unpaidMonthsBase = 8 + (seed % 5);
      list.push({
        domain: dom,
        code: initials,
        bg,
        fg,
        name: String(p.name || dom),
        category: String(p.category || 'AI SaaS'),
        mrr,
        growth,
        q: 0.99,
        unpaidMonthsBase,
      });
    });
    list.sort((a, b) => b.mrr - a.mrr);
    state.projects = list;
    state.signedIn = Boolean(acctRes.ok && acctRes.data?.user_id);
    if (!state.selectedAmmDomain && list.length) {
      state.selectedAmmDomain = list[0].domain;
      syncCalcFromSelected();
    }
  } catch {
    state.projects = [];
  }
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
  return LOCAL_NODES.find((n) => n.id === state.selectedNodeId) || LOCAL_NODES[0];
}

function syncCalcFromSelected() {
  const co = getSelectedAmm();
  if (!co) return;
  const pr = computePoolPricing(co, state.revenueHalved);
  state.calcU = pr.U;
  state.calcM = pr.m;
  state.calcQ = pr.q;
}

function scrollChatBottom() {
  requestAnimationFrame(() => {
    const el = document.getElementById('lkChatStream');
    if (el) el.scrollTop = el.scrollHeight;
  });
}

// ---------- INTERACTIVE ACTIONS ----------

function runMcpDemoTool(toolName) {
  const isZh = state.lang === 'zh';
  const co = getSelectedAmm();
  const pr = co ? computePoolPricing(co, state.revenueHalved) : null;
  let payload = {};
  let summary = '';

  if (toolName === 'aiusd_balance') {
    payload = {
      tool: 'aiusd_balance',
      wallet: 'agent://loka-twin-0x9f2a',
      available_aiusd: state.aiusdBalance,
      gas_rebate_credit_aiusd: 150,
      platforms_connected: ['Loka Twin', 'Codex CLI', 'Telegram Bot'],
    };
    summary = isZh
      ? '已通过 MCP 查询你的 Agent 账户余额：当前可用 **' + fmtUsd(state.aiusdBalance) + ' AIUSD**，Gas 费保底返还额度已激活。'
      : 'Queried agent wallet via MCP: **' + fmtUsd(state.aiusdBalance) + ' AIUSD** available with 100% Gas rebate active.';
  } else if (toolName === 'aiusd_quote') {
    payload = {
      tool: 'aiusd_quote',
      asset: co?.name || 'Pingo',
      formula: 'P = q^t',
      t_months: pr?.t || 9,
      buy_per_1000_aiusd: pr?.buyPer1000 || 914,
      sell_per_1000_aiusd: pr?.sellPer1000 || 835,
      ai_pause_flag: false,
    };
    summary = isZh
      ? `已通过 MCP 拉取 **${co?.name || 'Pingo'}** 实时报价：Buy **${fmtUsd(pr?.buyPer1000 || 914)} AIUSD** / $1,000，Sell **${fmtUsd(pr?.sellPer1000 || 835)} AIUSD**。`
      : `Fetched live quote via MCP for **${co?.name || 'Pingo'}**: Buy **${fmtUsd(pr?.buyPer1000 || 914)} AIUSD**, Sell **${fmtUsd(pr?.sellPer1000 || 835)} AIUSD**.`;
  } else if (toolName === 'aiusd_trade') {
    payload = {
      tool: 'aiusd_trade',
      channel: 'Telegram / Codex MCP',
      side: 'BUY',
      pool: co?.name || 'Pingo',
      pay_aiusd: pr?.buyPer1000 || 914,
      receive_face_usd: 1000,
      gas_fee_aiusd: 0,
      status: 'AUTO_MATCHED_DEMO',
    };
    summary = isZh
      ? '演示成功！你的分身 / Codex / Telegram Agent 通过一条 MCP 指令即可自动完成 AIUSD 下单，且 Gas 与基础手续费由平台补贴保底。'
      : 'Demo executed! Any Twin, Codex, or Telegram Agent can submit an AIUSD trade via a single MCP tool call with $0 net gas fee.';
  } else {
    payload = {
      tool: 'aiusd_settle',
      node: getSelectedNode().id,
      protocol_fee_share_pct: state.nodeShareRate,
      settlement_currency: 'AIUSD',
      gas_rebate_applied: true,
      mode: 'T+0_AUTO_SPLIT',
    };
    summary = isZh
      ? `结算演示完成：成交协议费按 **${state.nodeShareRate}%** 实时清分给本地节点，全部以 AIUSD 自动结算。`
      : `Settlement demo complete: **${state.nodeShareRate}%** protocol fee routed in AIUSD to the local node.`;
  }

  state.messages.push({
    id: 'm-mcp-' + Date.now(),
    role: 'ai',
    text: summary,
    jsonBlock: JSON.stringify(payload, null, 2),
  });
  render();
  scrollChatBottom();
}

function submitCurrentOrder() {
  const isZh = state.lang === 'zh';

  if (state.market === 'amm') {
    const co = getSelectedAmm();
    if (!co) return;
    const pr = computePoolPricing(co, state.revenueHalved);
    const face = Math.max(100, Number(state.faceValue) || 1000);
    const payNow = Math.round(face * pr.buyRate);
    const sellTotal = Math.round(face * pr.sellRate);
    const sellNow = Math.round(sellTotal * 0.85);
    const sellHold = sellTotal - sellNow;

    if (state.side === 'buy') {
      state.aiusdBalance = Math.max(0, state.aiusdBalance - payNow);
    } else {
      state.aiusdBalance += sellNow;
    }

    const ord = {
      id: 'AMM-' + Date.now().toString().slice(-5),
      title: `${co.name} (${state.side.toUpperCase()})`,
      detail: state.side === 'buy'
        ? (isZh ? `付 ${fmtUsd(payNow)} AIUSD → 收回 ${fmtUsd(face)}（Gas 补贴 $0）` : `Paid ${fmtUsd(payNow)} AIUSD → Receive ${fmtUsd(face)}`)
        : (isZh ? `立即到账 ${fmtUsd(sellNow)} AIUSD + 45 天结清 ${fmtUsd(sellHold)}` : `${fmtUsd(sellNow)} AIUSD now + ${fmtUsd(sellHold)} in 45d`),
    };
    state.orders.unshift(ord);
    state.messages.push({
      id: 'm-amm-' + Date.now(),
      role: 'ai',
      text: state.side === 'buy'
        ? (isZh ? `Buy 成交（Demo 模拟）。已用 **${fmtUsd(payNow)} AIUSD** 买入 **${co.name}** ${fmtUsd(face)} 现金流份额，本次 Gas 与基础手续费由平台补贴返还。` : `Buy filled (Demo). Paid **${fmtUsd(payNow)} AIUSD** for ${fmtUsd(face)} of **${co.name}** with $0 net gas fee.`)
        : (isZh ? `Sell 成交（Demo 模拟）。**${fmtUsd(sellNow)} AIUSD**（85%）立即到账，剩余 **${fmtUsd(sellHold)} AIUSD** 满 45 天自动结清。` : `Sell filled (Demo). **${fmtUsd(sellNow)} AIUSD** instant + ${fmtUsd(sellHold)} in 45 days.`),
      receipt: ord,
    });
  } else if (state.market === 'preipo') {
    const p = getSelectedPreipo();
    const amt = Math.max(500, Number(state.preipoQtyUsd) || 5000);
    const unitPx = state.side === 'buy' ? p.buyPrice : p.sellPrice;
    const shares = (amt / unitPx).toFixed(2);
    if (state.side === 'buy') state.aiusdBalance = Math.max(0, state.aiusdBalance - amt);
    else state.aiusdBalance += amt;

    const ord = {
      id: 'IPO-' + Date.now().toString().slice(-5),
      title: `${p.name} (${state.side.toUpperCase()})`,
      detail: `${shares} shares @ $${unitPx} · ${fmtUsd(amt)} AIUSD · MM 搬砖自动对齐`,
    };
    state.orders.unshift(ord);
    state.messages.push({
      id: 'm-ipo-' + Date.now(),
      role: 'ai',
      text: isZh
        ? `${state.side === 'buy' ? 'Buy' : 'Sell'} 已按三层底池实时价格成交（Demo 模拟）：**${shares} 份 ${p.name}**（单价 $${unitPx} AIUSD，点差仅 ${p.mmSpreadBps}，Gas 补贴全免）。`
        : `${state.side.toUpperCase()} filled (Demo): **${shares} shares of ${p.name}** at $${unitPx} AIUSD (${p.mmSpreadBps} spread, $0 gas).`,
      receipt: ord,
    });
  } else if (state.market === 'vault') {
    const v = getSelectedVault();
    const amt = Math.max(1000, Number(state.vaultAmtUsd) || 10000);
    state.vaultExtraFill[v.id] = (state.vaultExtraFill[v.id] || 0) + amt;
    state.aiusdBalance = Math.max(0, state.aiusdBalance - amt);
    const chLabel = state.vaultChannel === 'telegram' ? 'Telegram Agent 自动跟单' : '链上机枪池直投';
    const ord = {
      id: 'VLT-' + Date.now().toString().slice(-5),
      title: `${v.name}`,
      detail: `${fmtUsd(amt)} AIUSD · ${chLabel} · 隐私托管中`,
    };
    state.orders.unshift(ord);
    state.messages.push({
      id: 'm-vlt-' + Date.now(),
      role: 'ai',
      text: isZh
        ? `已通过 **${chLabel}** 加入 **${v.name}**（投入 **${fmtUsd(amt)} AIUSD**）。你的身份全程保密，待机枪池拼满目标规模后由智能合约自动交割，Gas 费由平台保底补贴。`
        : `Joined **${v.name}** with **${fmtUsd(amt)} AIUSD** via ${state.vaultChannel}. Identity stays private until smart-contract settlement.`,
      receipt: ord,
    });
  }

  render();
  scrollChatBottom();
}

function handleAsk(raw) {
  const text = String(raw || '').trim();
  if (!text) return;
  const isZh = state.lang === 'zh';
  state.input = '';
  state.messages.push({ id: 'u-' + Date.now(), role: 'user', text });

  if (/mcp|codex|telegram|ellie|aiusd/i.test(text)) {
    runMcpDemoTool('aiusd_trade');
    return;
  }

  if (/怎么算|公式|复算|p\s*=\s*q|formula|verify/i.test(text)) {
    syncCalcFromSelected();
    state.messages.push({
      id: 'm-calc-' + Date.now(),
      role: 'ai',
      text: isZh
        ? '核心公式：**P = qᵗ**（Buy = 0.99 的等待月数次方，Sell = Buy²）。直接修改下面三个数字现场复算：'
        : 'Core formula: **P = qᵗ** (Buy = 0.99^t, Sell = Buy²). Edit U, m, q below to verify:',
      showCalculator: true,
    });
    render();
    scrollChatBottom();
    return;
  }

  if (/日韩|节点|东京|首尔|赚钱|40%|50%|gas|node|japan|korea/i.test(text)) {
    state.market = 'mcp';
    state.messages.push({
      id: 'm-node-' + Date.now(),
      role: 'ai',
      text: isZh
        ? '已为你切到 **AIUSD · MCP 与日韩本地节点** 视图。日韩节点愿意进场的核心就三条：\n1. **进场不亏本**：早期用户和节点消耗的链上 Gas 与基础手续费由平台补贴保底；\n2. **推广赚大钱**：协议实收手续费的 **40%–50%** 以 AIUSD 实时分给本地节点；\n3. **首发有硬保证**：首发项目要么有真月收，要么票方自带 ≥$50 万底池，绝不砸节点招牌。'
        : 'Switched to **AIUSD · MCP & Regional Nodes**: 100% Gas rebate for early users, **40%–50%** live protocol fee allocation in AIUSD, and strict launch guarantees.',
    });
    render();
    scrollChatBottom();
    return;
  }

  if (/pre-?ipo|底池|50万|500k|做市|搬砖/i.test(text)) {
    state.market = 'preipo';
    state.messages.push({
      id: 'm-ipoq-' + Date.now(),
      role: 'ai',
      text: isZh
        ? '已切换至 **Pre-IPO 三层底池**：每个上线标的都强制由票方先拿出 **≥$500K 底池** + Loka 跟投底池 + 第三方做市商用 **AIUSD** 实时搬砖对齐场外价格，彻底杜绝空气额度和无流动性问题。'
        : 'Switched to **Pre-IPO Pools**: every listing requires a ≥$500K seller base pool + Loka co-pool + 3rd-party MM arbitrage in AIUSD.',
    });
    render();
    scrollChatBottom();
    return;
  }

  if (/大单|机枪池|隐私|分身|vault|privacy/i.test(text)) {
    state.market = 'vault';
    state.messages.push({
      id: 'm-vltq-' + Date.now(),
      role: 'ai',
      text: isZh
        ? '已切换至 **链上 Agent 机枪池**：大额非标单先由买卖双方的 AI 分身在隐私环境下模拟谈判、锁定底价，再由 Telegram 和链上 Agent 自动聚合资金一键跟投。'
        : 'Switched to **On-Chain Agent Vaults**: private twin simulation locks deal terms, then Telegram & on-chain agents aggregate liquidity automatically.',
    });
    render();
    scrollChatBottom();
    return;
  }

  // Default: Budget concrete math across live discovery companies
  const mWan = text.match(/(\d+(?:\.\d+)?)\s*万/);
  const mNum = text.match(/\$?\s*(\d{3,7})\b/);
  const budget = mWan ? Number(mWan[1]) * 10000 : mNum ? Number(mNum[1]) : 10000;
  const top3 = state.projects.slice(0, 3).map((item) => {
    const p = computePoolPricing(item, state.revenueHalved);
    const face = Math.round(budget / p.buyRate);
    return { item, p, budget, face, profit: face - budget };
  });

  state.messages.push({
    id: 'm-rec-' + Date.now(),
    role: 'ai',
    text: isZh
      ? `以投入 **${fmtUsd(budget)} AIUSD** 为例，当前营收前三的 AMM 现金流池具体收益如下（全额 Gas 补贴保底）：`
      : `For **${fmtUsd(budget)} AIUSD**, here are the top 3 live revenue AMM pools (with 100% Gas rebate):`,
    picks: top3,
  });
  render();
  scrollChatBottom();
}

// ---------- RENDER HELPERS ----------

function renderCalculator() {
  const isZh = state.lang === 'zh';
  const U = Math.max(1000, Number(state.calcU) || 170000);
  const m = Math.max(100, Number(state.calcM) || 17000);
  const q = Math.min(0.99, Math.max(0.85, Number(state.calcQ) || 0.99));
  const t = Number((U / m).toFixed(1));
  const buy = Math.pow(q, t);
  const sell = Math.min(0.90, buy * buy);

  return `
    <div class="lk-calc-box">
      <div class="lk-calc-inputs">
        <div class="lk-field"><label>${isZh ? '未付余额 U ($)' : 'Unpaid U'}</label><input id="lkCalcU" type="number" step="10000" value="${U}" /></div>
        <div class="lk-field"><label>${isZh ? '月回款 m ($)' : 'Monthly m'}</label><input id="lkCalcM" type="number" step="1000" value="${m}" /></div>
        <div class="lk-field"><label>${isZh ? '信用系数 q' : 'Trust q'}</label><input id="lkCalcQ" type="number" step="0.01" min="0.85" max="0.99" value="${q}" /></div>
      </div>
      <div class="num" style="font-size:12.5px;display:flex;flex-wrap:wrap;gap:14px;">
        <span>t = <b>${t} ${isZh ? '个月' : 'mo'}</b></span>
        <span style="color:var(--accent);"><b>Buy qᵗ = $${Math.round(buy * 1000)}</b> / $1,000</span>
        <span><b>Sell (qᵗ)² = $${Math.round(sell * 1000)}</b> / $1,000</span>
      </div>
    </div>`;
}

function renderMessage(msg) {
  const isZh = state.lang === 'zh';
  if (msg.role === 'user') {
    return `<div class="lk-msg is-user"><div class="lk-bubble-user">${esc(msg.text)}</div></div>`;
  }

  let extra = '';
  if (msg.showCalculator) extra += renderCalculator();
  if (msg.jsonBlock) extra += `<pre class="lk-json-pre">${esc(msg.jsonBlock)}</pre>`;

  if (Array.isArray(msg.picks) && msg.picks.length) {
    extra += `<div class="lk-mini-list">
      ${msg.picks.map(({ item, p, budget, face, profit }) => `
        <div class="lk-mini-item">
          <div>
            <div style="font-weight:800;font-size:13px;">${esc(item.name)} <span class="num" style="color:var(--muted);font-weight:600;">· ${fmtUsd(p.rev30d)}/mo</span></div>
            <div class="num" style="font-size:12px;color:var(--ink-2);">付 ${fmtUsd(budget)} → 约 ${p.t} 个月收回 ${fmtUsd(face)}（+${fmtUsd(profit)}）</div>
          </div>
          <button type="button" class="lk-btn-sm is-primary" data-lk-pick-amm="${esc(item.domain)}" data-face="${face}">${isZh ? '载入 Buy →' : 'Load Buy →'}</button>
        </div>`).join('')}
    </div>`;
  }

  if (msg.receipt) {
    extra += `<div class="lk-mini-list"><div class="lk-mini-item is-ok"><div class="num" style="font-size:12px;"><b>✓ ${esc(msg.receipt.title)}</b> · ${esc(msg.receipt.detail)}</div></div></div>`;
  }

  const formatted = esc(msg.text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  return `
    <div class="lk-msg is-ai">
      <div class="lk-bubble-ai">
        <div class="lk-ai-head">✦ Loka A2A Agent</div>
        <p class="lk-ai-text">${formatted}</p>
        ${extra}
      </div>
    </div>`;
}

function renderLeftContextBox() {
  const isZh = state.lang === 'zh';

  if (state.market === 'preipo') {
    const p = getSelectedPreipo();
    const total = p.sellerBaseUsd + p.exchangePoolUsd + p.mmArbUsd;
    const w1 = Math.round((p.sellerBaseUsd / total) * 100);
    const w2 = Math.round((p.exchangePoolUsd / total) * 100);
    const w3 = Math.max(5, 100 - w1 - w2);
    return `
      <div class="lk-box">
        <div class="lk-box-head">
          <h2>${esc(p.name)} · ${isZh ? '三层底池实时深度' : '3-Layer Liquidity Pool'}</h2>
          <span class="lk-badge">${isZh ? `总深度 ${fmtCompact(total)} AIUSD` : `Depth ${fmtCompact(total)} AIUSD`}</span>
        </div>
        <div class="lk-stack-bar">
          <div class="lk-sb-1" style="width:${w1}%"></div>
          <div class="lk-sb-2" style="width:${w2}%"></div>
          <div class="lk-sb-3" style="width:${w3}%"></div>
        </div>
        <div class="lk-legend num">
          <span><i class="lk-dot" style="background:#096b60"></i>${isZh ? '票方自带底池' : 'Seller Pool'} ${fmtCompact(p.sellerBaseUsd)} (≥$500K)</span>
          <span><i class="lk-dot" style="background:#14b8a6"></i>${isZh ? 'Loka 跟投底池' : 'Exchange Pool'} ${fmtCompact(p.exchangePoolUsd)}</span>
          <span><i class="lk-dot" style="background:#0f172a"></i>${isZh ? '三方 MM 搬砖 (AIUSD)' : '3P MM Arbitrage'} ${fmtCompact(p.mmArbUsd)}</span>
        </div>
        <div class="lk-tri">
          <div class="lk-tile"><div class="k">Buy 报价</div><div class="v num accent">$${p.buyPrice}</div><div class="s num">${isZh ? `较上轮 ${p.discountPct}` : `${p.discountPct} vs last round`}</div></div>
          <div class="lk-tile"><div class="k">Sell 报价</div><div class="v num">$${p.sellPrice}</div><div class="s num">${isZh ? `场外参考 $${p.otcRefPrice}` : `OTC Ref $${p.otcRefPrice}`}</div></div>
          <div class="lk-tile"><div class="k">${isZh ? 'MM 搬砖点差' : 'MM Arb Spread'}</div><div class="v num">${p.mmSpreadBps}</div><div class="s">${isZh ? 'AIUSD 自动拉平价差' : 'Auto-pegged in AIUSD'}</div></div>
        </div>
        <div class="lk-box-foot">${isZh ? '硬准入：票方必须自掏 ≥$50 万做底池过滤假货；第三方做市商用 AIUSD 搬砖提供全天候买卖深度。' : 'Hard gate: Sellers must stake ≥$500K base pool; 3rd-party MMs arbitrage price spreads in AIUSD 24/7.'}</div>
      </div>`;
  }

  if (state.market === 'vault') {
    const v = getSelectedVault();
    const curFillUsd = Math.min(v.targetUsd, v.filledUsd + (state.vaultExtraFill[v.id] || 0));
    const pct = Math.min(100, Math.round((curFillUsd / v.targetUsd) * 100));
    return `
      <div class="lk-box">
        <div class="lk-box-head">
          <h2>${esc(isZh ? v.name : v.nameEn)}</h2>
          <span class="lk-badge">${isZh ? `已拼成 ${pct}% · ${v.agentCount} 个 Agent` : `${pct}% Filled · ${v.agentCount} Agents`}</span>
        </div>
        <div class="lk-stack-bar">
          <div class="lk-sb-1" style="width:${pct}%"></div>
        </div>
        <div class="lk-tri">
          <div class="lk-tile"><div class="k">${isZh ? '① 分身隐私谈判' : '① Twin Simulation'}</div><div class="v accent" style="font-size:15px;">${isZh ? '已完成锁价' : 'Price Locked'}</div><div class="s">${isZh ? '成交前隐藏双方身份' : 'Zero identity leak'}</div></div>
          <div class="lk-tile"><div class="k">${isZh ? '② 机枪池聚合' : '② Agent Vault'}</div><div class="v num">${fmtCompact(curFillUsd)}</div><div class="s num">TG ${v.tgAgents} · ${isZh ? '链上' : 'On-chain'} ${v.onchainAgents}</div></div>
          <div class="lk-tile"><div class="k">${isZh ? '③ 预期年化/折价' : '③ Target Yield'}</div><div class="v num accent">${esc(v.estReturnPct)}</div><div class="s">${esc(isZh ? v.tenorZh : v.tenorEn)}</div></div>
        </div>
        <div class="lk-box-foot">${esc(isZh ? v.privacyZh : v.privacyEn)} · ${isZh ? '大单无需人工拉群扯皮，Telegram 与链上 Agent 自动跟单凑齐资金后合约交割。' : 'No manual chatroom friction — Telegram & on-chain agents auto-aggregate funds and settle via escrow.'}</div>
      </div>`;
  }

  if (state.market === 'mcp') {
    return `
      <div class="lk-box">
        <div class="lk-box-head">
          <h2>${isZh ? 'AIUSD-MCP 工具接口（点击试跑）' : 'AIUSD-MCP Tool Suite (Click to Test)'}</h2>
          <span class="lk-badge">${isZh ? '适配：分身 · Codex · Telegram' : 'Twin · Codex · Telegram'}</span>
        </div>
        <div class="lk-mcp-grid">
          <button type="button" class="lk-mcp-tool" data-lk-mcp="aiusd_balance">
            <div class="lk-mcp-code">aiusd_balance()</div>
            <div class="lk-mcp-desc">${isZh ? '查 Agent 的 AIUSD 余额与 Gas 补贴额度' : 'Query AIUSD balance & Gas rebate'}</div>
          </button>
          <button type="button" class="lk-mcp-tool" data-lk-mcp="aiusd_quote">
            <div class="lk-mcp-code">aiusd_quote(asset)</div>
            <div class="lk-mcp-desc">${isZh ? '实时获取 AMM 与 Pre-IPO 的 Buy/Sell 报价' : 'Live Buy/Sell quotes across pools'}</div>
          </button>
          <button type="button" class="lk-mcp-tool" data-lk-mcp="aiusd_trade">
            <div class="lk-mcp-code">aiusd_trade(side, amt)</div>
            <div class="lk-mcp-desc">${isZh ? '限额内自动执行 Buy/Sell 或跟投机枪池' : 'Auto-execute Buy/Sell or join vault'}</div>
          </button>
          <button type="button" class="lk-mcp-tool" data-lk-mcp="aiusd_settle">
            <div class="lk-mcp-code">aiusd_settle(node)</div>
            <div class="lk-mcp-desc">${isZh ? '成交后 40%-50% 协议费实时清分给本地节点' : 'Real-time 40%-50% fee split to nodes'}</div>
          </button>
        </div>
        <div class="lk-box-foot">${isZh ? '当前 AIUSD 已完成核心账本 50%，对外先开放路线图与 MCP 接口规范（对接 Ellie 封装后即可接入全网 Agent 生态）。' : 'AIUSD core ledger is 50% complete — roadmap & MCP spec ready to plug into Twins, Codex & Telegram.'}</div>
      </div>`;
  }

  // DEFAULT: AMM CASHFLOW POOL
  const co = getSelectedAmm();
  const pr = co ? computePoolPricing(co, state.revenueHalved) : null;
  if (!co || !pr) return '';
  return `
    <div class="lk-box ${state.revenueHalved ? 'is-shock' : ''}">
      <div class="lk-box-head">
        <h2>${esc(co.name)} · ${isZh ? '每 $1,000 份额实时报价' : 'Live Quote per $1,000'}</h2>
        <span class="lk-badge ${state.revenueHalved ? 'is-amber' : ''}">${state.revenueHalved ? (isZh ? '已模拟收入减半 · 自动调价' : '-50% Rev · Auto-Repriced') : (isZh ? 'AI 监控正常' : 'AI Watch: Normal')}</span>
      </div>
      <div class="lk-tri">
        <div class="lk-tile"><div class="k">${isZh ? '预计回款周期' : 'Est. Payback'}</div><div class="v num ${state.revenueHalved ? 'amber' : ''}">${pr.t} ${isZh ? '个月' : 'mo'}</div><div class="s num">${isZh ? `月营收 ${fmtUsd(pr.rev30d)} · 10%` : `30d ${fmtUsd(pr.rev30d)} · 10%`}</div></div>
        <div class="lk-tile"><div class="k">Buy 报价</div><div class="v num accent">${fmtUsd(pr.buyPer1000)}</div><div class="s num">${isZh ? `${pr.buyZhe} 折 · 净收益 +$${pr.profitPer1000}` : `Net +$${pr.profitPer1000}`}</div></div>
        <div class="lk-tile"><div class="k">Sell 报价</div><div class="v num">${fmtUsd(pr.sellPer1000)}</div><div class="s num">${isZh ? `立即可提 $${pr.sellInstant85} · 45天 $${pr.sellHold15}` : `$${pr.sellInstant85} now · $${pr.sellHold15} 45d`}</div></div>
      </div>
      <div class="lk-box-foot">${isZh ? `<strong>公式定价：</strong><span class="num">P = 0.99^${pr.t} = ${pr.buyRate.toFixed(3)}</span>，仅看公司真实进账。Loka 承担前 20% 首损，Gas 与基础手续费由平台补贴返还。` : `<strong>Formula:</strong> <span class="num">P = 0.99^${pr.t} = ${pr.buyRate.toFixed(3)}</span>. Loka takes first 20% loss; Gas & base fees rebated.`}</div>
    </div>`;
}

function renderRightTicket() {
  const isZh = state.lang === 'zh';

  // 1. AIUSD · MCP & JP/KR LOCAL NODE SIMULATOR
  if (state.market === 'mcp') {
    const node = getSelectedNode();
    const monthlyFeePool = Math.round(state.nodeVolUsd * 0.012); // 1.2% blended exchange fee
    const nodeMonthlyEarn = Math.round(monthlyFeePool * (state.nodeShareRate / 100));
    return `
      <aside class="lk-card lk-ticket">
        <div class="lk-ticket-co">
          <div class="lk-co-left">
            <span class="lk-ico" style="background:${node.bg};color:${node.fg};">${esc(node.code)}</span>
            <div style="min-width:0;">
              <div class="lk-co-title">${esc(isZh ? node.nameZh : node.nameEn)}</div>
              <div class="lk-co-meta">${esc(node.region)} · ${esc(isZh ? node.statusZh : node.statusEn)}</div>
            </div>
          </div>
          <span class="lk-badge">AIUSD</span>
        </div>

        <div class="lk-amt-box">
          <div class="lk-amt-lbl">
            <span>${isZh ? '模拟节点月引入交易量' : 'Est. Monthly Local Volume'}</span>
            <b class="num" style="color:var(--accent);">${fmtCompact(state.nodeVolUsd)}</b>
          </div>
          <input id="lkNodeVolSlider" class="lk-slider" type="range" min="1000000" max="20000000" step="1000000" value="${state.nodeVolUsd}" />
          <div class="lk-amt-lbl" style="margin-top:6px;">
            <span>${isZh ? '本地节点激励档位（40%–50%）' : 'Local Node Fee Share (40%-50%)'}</span>
            <b class="num" style="color:var(--accent);">${state.nodeShareRate}%</b>
          </div>
          <input id="lkNodeShareSlider" class="lk-slider" type="range" min="40" max="50" step="5" value="${state.nodeShareRate}" />
        </div>

        <div class="lk-receipt">
          <div class="lk-r-row is-big">
            <span>${isZh ? '节点预计月收益' : 'Est. Monthly Node Payout'}</span>
            <b class="num">${fmtUsd(nodeMonthlyEarn)} AIUSD</b>
          </div>
          <div class="lk-r-row"><span>${isZh ? '社区入场保底机制' : 'User Entry Protection'}</span><b class="green">${isZh ? 'Gas & 手续费 100% 返还' : '100% Gas & Fee Rebate'}</b></div>
          <div class="lk-r-row"><span>${isZh ? '首发资产硬保证' : 'Launch Asset Standard'}</span><b>${isZh ? '真月收 / ≥$500K 票方底池' : 'Verified MRR / ≥$500K Pool'}</b></div>
          <div class="lk-r-row"><span>${isZh ? '结算方式' : 'Settlement'}</span><b class="num">AIUSD · MCP T+0</b></div>
        </div>

        <button type="button" class="lk-cta" data-lk-mcp="aiusd_settle">
          ${isZh ? '演练 MCP 节点实时清分 →' : 'Simulate MCP Node Settlement →'}
        </button>

        <div class="lk-safety-note">
          ${isZh ? '给日韩本地节点的核心承诺：早期用户参与不亏 Gas 费，节点实拿 40%–50% 协议费分成。' : 'Zero net gas cost for early users · 40%–50% live AIUSD protocol fee share for JP/KR nodes.'}
        </div>
      </aside>`;
  }

  // 2. AGENT VAULT BIG-DEAL TICKET
  if (state.market === 'vault') {
    const v = getSelectedVault();
    const amt = Math.max(1000, Number(state.vaultAmtUsd) || 10000);
    const curFill = Math.min(v.targetUsd, v.filledUsd + (state.vaultExtraFill[v.id] || 0));
    const rem = Math.max(0, v.targetUsd - curFill);
    return `
      <aside class="lk-card lk-ticket">
        <div class="lk-ticket-co">
          <div class="lk-co-left">
            <span class="lk-ico" style="background:${v.bg};color:${v.fg};">${esc(v.code)}</span>
            <div style="min-width:0;">
              <div class="lk-co-title">${esc(isZh ? v.name : v.nameEn)}</div>
              <div class="lk-co-meta">${esc(isZh ? v.tenorZh : v.tenorEn)}</div>
            </div>
          </div>
          <span class="lk-badge">${isZh ? '隐私托管' : 'Private'}</span>
        </div>

        <div class="lk-seg" role="group">
          <button type="button" class="lk-seg-btn ${state.vaultChannel === 'direct' ? 'is-active' : ''}" data-lk-vch="direct">${isZh ? '链上机枪池直投' : 'On-Chain Vault'}</button>
          <button type="button" class="lk-seg-btn ${state.vaultChannel === 'telegram' ? 'is-active' : ''}" data-lk-vch="telegram">${isZh ? 'Telegram Agent 跟单' : 'Telegram Agent'}</button>
        </div>

        <form id="lkOrderForm" style="display:flex;flex-direction:column;gap:12px;">
          <div class="lk-amt-box">
            <div class="lk-amt-lbl">
              <span>${isZh ? '跟投金额（吃大单份额）' : 'Vault Allocation'}</span>
              <span class="num">${isZh ? '剩余' : 'Left'} ${fmtCompact(rem)}</span>
            </div>
            <div class="lk-amt-row">
              <span class="lk-amt-prefix">$</span>
              <input id="lkVaultInput" class="lk-amt-input" type="number" step="1000" min="1000" value="${amt}" />
              <span class="lk-amt-unit">AIUSD</span>
            </div>
            <div class="lk-chips">
              ${[5000, 10000, 50000, 100000].map((val) => `<button type="button" class="lk-chip ${amt === val ? 'is-active' : ''}" data-lk-vamt="${val}">${fmtCompact(val)}</button>`).join('')}
            </div>
          </div>

          <div class="lk-receipt">
            <div class="lk-r-row is-big"><span>${isZh ? '投入资金' : 'Deposit'}</span><b class="num">${fmtUsd(amt)} AIUSD</b></div>
            <div class="lk-r-row"><span>${isZh ? '预期回报 / 折价' : 'Target Return'}</span><b class="num green">${esc(v.estReturnPct)}</b></div>
            <div class="lk-r-row"><span>${isZh ? 'Gas 与基础手续费' : 'Gas & Base Fee'}</span><b class="green">${isZh ? '$0（平台保底补贴）' : '$0 (Rebated)'}</b></div>
            <div class="lk-r-row"><span>${isZh ? '隐私保护' : 'Privacy'}</span><b>${isZh ? '成交前隐藏买卖双方身份' : 'Masked until escrow close'}</b></div>
          </div>

          <button type="submit" class="lk-cta">
            ${state.vaultChannel === 'telegram'
              ? (isZh ? `派 Telegram Agent 跟投 ${fmtUsd(amt)} AIUSD` : `Dispatch Telegram Agent · ${fmtUsd(amt)}`)
              : (isZh ? `加入机枪池 · 投入 ${fmtUsd(amt)} AIUSD` : `Join Vault · ${fmtUsd(amt)} AIUSD`)}
          </button>
        </form>
      </aside>`;
  }

  // 3. PRE-IPO BUY / SELL TICKET
  if (state.market === 'preipo') {
    const p = getSelectedPreipo();
    const amt = Math.max(500, Number(state.preipoQtyUsd) || 5000);
    const px = state.side === 'buy' ? p.buyPrice : p.sellPrice;
    const shares = (amt / px).toFixed(2);
    return `
      <aside class="lk-card lk-ticket">
        <div class="lk-ticket-co">
          <div class="lk-co-left">
            <span class="lk-ico" style="background:${p.bg};color:${p.fg};">${esc(p.code)}</span>
            <div style="min-width:0;">
              <div class="lk-co-title">${esc(p.name)}</div>
              <div class="lk-co-meta">${esc(isZh ? p.statusZh : p.statusEn)}</div>
            </div>
          </div>
          <span class="lk-badge">AIUSD</span>
        </div>

        <div class="lk-seg" role="group">
          <button type="button" class="lk-seg-btn ${state.side === 'buy' ? 'is-active' : ''}" data-lk-side="buy">Buy</button>
          <button type="button" class="lk-seg-btn ${state.side === 'sell' ? 'is-active' : ''}" data-lk-side="sell">Sell</button>
        </div>

        <form id="lkOrderForm" style="display:flex;flex-direction:column;gap:12px;">
          <div class="lk-amt-box">
            <div class="lk-amt-lbl">
              <span>${state.side === 'buy' ? (isZh ? 'Buy 金额 (AIUSD)' : 'Buy Amount (AIUSD)') : (isZh ? 'Sell 金额 (AIUSD)' : 'Sell Amount (AIUSD)')}</span>
              <span class="num">$${px} / share</span>
            </div>
            <div class="lk-amt-row">
              <span class="lk-amt-prefix">$</span>
              <input id="lkPreipoInput" class="lk-amt-input" type="number" step="500" min="500" value="${amt}" />
              <span class="lk-amt-unit">AIUSD</span>
            </div>
            <div class="lk-chips">
              ${[1000, 5000, 20000, 50000].map((val) => `<button type="button" class="lk-chip ${amt === val ? 'is-active' : ''}" data-lk-pamt="${val}">${fmtCompact(val)}</button>`).join('')}
            </div>
          </div>

          <div class="lk-receipt">
            <div class="lk-r-row is-big">
              <span>${state.side === 'buy' ? (isZh ? '预计获得份数' : 'Est. Shares') : (isZh ? '预计到账 AIUSD' : 'Est. Proceeds')}</span>
              <b class="num">${state.side === 'buy' ? `${shares} 份` : `${fmtUsd(amt)}`}</b>
            </div>
            <div class="lk-r-row"><span>${isZh ? '票方保底底池' : 'Seller Base Pool'}</span><b class="num green">${fmtCompact(p.sellerBaseUsd)} (≥$500K)</b></div>
            <div class="lk-r-row"><span>${isZh ? '三方 MM 搬砖点差' : 'MM Spread'}</span><b class="num">${p.mmSpreadBps}</b></div>
            <div class="lk-r-row"><span>${isZh ? 'Gas & 基础手续费' : 'Gas & Fee'}</span><b class="green">${isZh ? '$0（平台保底返还）' : '$0 Rebated'}</b></div>
          </div>

          <button type="submit" class="lk-cta">
            ${state.side === 'buy'
              ? `Buy · ${fmtUsd(amt)} AIUSD`
              : `Sell · ${fmtUsd(amt)} AIUSD`}
          </button>
        </form>
      </aside>`;
  }

  // 4. AMM CASHFLOW BUY / SELL TICKET
  const co = getSelectedAmm();
  const pr = co ? computePoolPricing(co, state.revenueHalved) : null;
  if (!co || !pr) return `<aside class="lk-card lk-ticket"><div style="color:var(--muted);">Loading…</div></aside>`;
  const face = Math.max(100, Number(state.faceValue) || 1000);
  const payNow = Math.round(face * pr.buyRate);
  const profit = face - payNow;
  const sellTotal = Math.round(face * pr.sellRate);
  const sellNow = Math.round(sellTotal * 0.85);
  const sellHold = sellTotal - sellNow;

  return `
    <aside class="lk-card lk-ticket">
      <div class="lk-ticket-co">
        <div class="lk-co-left">
          <span class="lk-ico" style="background:${co.bg};color:${co.fg};">${esc(co.code)}</span>
          <div style="min-width:0;">
            <div class="lk-co-title">${esc(co.name)}</div>
            <div class="lk-co-meta num">${isZh ? `近 30 天营收 ${fmtUsd(pr.rev30d)}` : `30d Rev ${fmtUsd(pr.rev30d)}`}</div>
          </div>
        </div>
        <span class="lk-badge">AIUSD</span>
      </div>

      <div class="lk-seg" role="group">
        <button type="button" class="lk-seg-btn ${state.side === 'buy' ? 'is-active' : ''}" data-lk-side="buy">Buy</button>
        <button type="button" class="lk-seg-btn ${state.side === 'sell' ? 'is-active' : ''}" data-lk-side="sell">Sell</button>
      </div>

      <form id="lkOrderForm" style="display:flex;flex-direction:column;gap:12px;">
        <div class="lk-amt-box">
          <div class="lk-amt-lbl">
            <span>${state.side === 'buy' ? (isZh ? 'Buy 面值（到期收回）' : 'Buy Face Value') : (isZh ? 'Sell 面值（未到期余额）' : 'Sell Face Value')}</span>
            <span class="num">${isZh ? `约 ${pr.t} 个月` : `~${pr.t}m`}</span>
          </div>
          <div class="lk-amt-row">
            <span class="lk-amt-prefix">$</span>
            <input id="lkFaceInput" class="lk-amt-input" type="number" step="100" min="100" value="${face}" />
            <span class="lk-amt-unit">AIUSD</span>
          </div>
          <div class="lk-chips">
            ${[1000, 5000, 10000, 50000].map((v) => `<button type="button" class="lk-chip ${face === v ? 'is-active' : ''}" data-lk-face-btn="${v}">$${v.toLocaleString('en-US')}</button>`).join('')}
          </div>
        </div>

        ${state.side === 'buy' ? `
          <div class="lk-receipt">
            <div class="lk-r-row is-big"><span>${isZh ? '应付金额' : 'Pay Today'}</span><b class="num">${fmtUsd(payNow)} AIUSD</b></div>
            <div class="lk-r-row"><span>${isZh ? '到期收回 / 净收益' : 'Payout / Net Gain'}</span><b class="num green">${fmtUsd(face)} (+${fmtUsd(profit)})</b></div>
            <div class="lk-r-row"><span>${isZh ? 'Gas & 基础手续费' : 'Gas & Fee'}</span><b class="green">${isZh ? '$0（平台保底返还）' : '$0 Rebated'}</b></div>
          </div>
          <button type="submit" class="lk-cta">${isZh ? `Buy · 支付 ${fmtUsd(payNow)} AIUSD` : `Buy · Pay ${fmtUsd(payNow)} AIUSD`}</button>
        ` : `
          <div class="lk-receipt">
            <div class="lk-r-row is-big"><span>${isZh ? '立即到账（85%）' : 'Instant (85%)'}</span><b class="num">${fmtUsd(sellNow)} AIUSD</b></div>
            <div class="lk-r-row"><span>${isZh ? '45 天后结清（15%）' : 'After 45 Days (15%)'}</span><b class="num">${fmtUsd(sellHold)} AIUSD</b></div>
            <div class="lk-r-row"><span>${isZh ? 'Gas & 基础手续费' : 'Gas & Fee'}</span><b class="green">${isZh ? '$0（平台保底返还）' : '$0 Rebated'}</b></div>
          </div>
          <button type="submit" class="lk-cta">${isZh ? `Sell · 立即到账 ${fmtUsd(sellNow)} AIUSD` : `Sell · Receive ${fmtUsd(sellNow)}`}</button>
        `}

        <div class="lk-safety-note">
          ${isZh ? 'Loka 20% 首损保护 · AI 异常自动停盘 · ' : 'Loka 20% first-loss · AI pause · '}
          <button type="button" class="lk-ghost" style="padding:0;text-decoration:underline;" data-lk-ask="${isZh ? '价格怎么算的？我要自己复算一遍' : 'Verify formula'}">${isZh ? '复算公式' : 'Verify math'}</button>
        </div>
      </form>
    </aside>`;
}

function renderBottomTable() {
  const isZh = state.lang === 'zh';

  if (state.market === 'preipo') {
    return `
      <section class="lk-card lk-board">
        <div class="lk-board-head">
          <div>
            <h2>${isZh ? 'Pre-IPO 三层真底池列表' : 'Pre-IPO 3-Layer Liquidity Pools'}</h2>
            <div class="lk-board-sub">${isZh ? '每支标的强制满足票方 ≥$500K 底池 + Loka 底池 + 第三方 MM 用 AIUSD 搬砖' : 'Every listing requires ≥$500K seller base pool + Loka co-pool + 3P MM arbitrage in AIUSD'}</div>
          </div>
        </div>
        <div class="lk-table-wrap">
          <table class="lk-table">
            <thead>
              <tr>
                <th>${isZh ? 'Pre-IPO 标的' : 'Asset'}</th>
                <th>${isZh ? '票方底池 (≥$500K)' : 'Seller Pool'}</th>
                <th>${isZh ? '总池深度 (含 MM)' : 'Total Depth'}</th>
                <th>Buy</th>
                <th>Sell</th>
                <th>${isZh ? '操作' : 'Action'}</th>
              </tr>
            </thead>
            <tbody>
              ${PREIPO_POOLS.map((p, idx) => {
                const isSel = p.id === state.selectedPreipoId;
                const tot = p.sellerBaseUsd + p.exchangePoolUsd + p.mmArbUsd;
                return `
                  <tr class="lk-row ${isSel ? 'is-selected' : ''}" data-lk-preipo="${esc(p.id)}">
                    <td>
                      <div class="lk-row-co">
                        <span class="lk-rank num">${idx + 1}</span>
                        <span class="lk-ico-sm" style="background:${p.bg};color:${p.fg};">${esc(p.code)}</span>
                        <div><div class="lk-row-name">${esc(p.name)}</div><div class="lk-row-sub">${esc(p.sector)} · ${esc(p.discountPct)}</div></div>
                      </div>
                    </td>
                    <td class="num" style="font-weight:800;color:var(--accent);">${fmtCompact(p.sellerBaseUsd)}</td>
                    <td class="num" style="font-weight:700;">${fmtCompact(tot)}</td>
                    <td class="num lk-row-price">$${p.buyPrice}</td>
                    <td class="num" style="font-weight:700;">$${p.sellPrice}</td>
                    <td><button type="button" class="lk-row-btn">${isSel ? (isZh ? '当前选中' : 'Selected') : (isZh ? '进入交易 →' : 'Trade →')}</button></td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>`;
  }

  if (state.market === 'vault') {
    return `
      <section class="lk-card lk-board">
        <div class="lk-board-head">
          <div>
            <h2>${isZh ? '链上 & Telegram Agent 机枪池（大单聚合）' : 'On-Chain & Telegram Agent Big-Deal Vaults'}</h2>
            <div class="lk-board-sub">${isZh ? 'AI 分身先隐私谈妥大单条款，再由链上与 Telegram Agent 自动聚合 AIUSD 资金吃单' : 'Private twin negotiation followed by automated Telegram & on-chain agent liquidity aggregation'}</div>
          </div>
        </div>
        <div class="lk-table-wrap">
          <table class="lk-table">
            <thead>
              <tr>
                <th>${isZh ? '机枪池大单' : 'Vault'}</th>
                <th>${isZh ? '目标规模' : 'Target Size'}</th>
                <th>${isZh ? '已聚合进度' : 'Filled'}</th>
                <th>${isZh ? '跟投 Agent 数' : 'Active Agents'}</th>
                <th>${isZh ? '预期回报' : 'Est. Yield'}</th>
                <th>${isZh ? '操作' : 'Action'}</th>
              </tr>
            </thead>
            <tbody>
              ${AGENT_VAULTS.map((v, idx) => {
                const isSel = v.id === state.selectedVaultId;
                const cur = Math.min(v.targetUsd, v.filledUsd + (state.vaultExtraFill[v.id] || 0));
                const pct = Math.round((cur / v.targetUsd) * 100);
                return `
                  <tr class="lk-row ${isSel ? 'is-selected' : ''}" data-lk-vault="${esc(v.id)}">
                    <td>
                      <div class="lk-row-co">
                        <span class="lk-rank num">${idx + 1}</span>
                        <span class="lk-ico-sm" style="background:${v.bg};color:${v.fg};">${esc(v.code)}</span>
                        <div><div class="lk-row-name">${esc(isZh ? v.name : v.nameEn)}</div><div class="lk-row-sub">${esc(isZh ? v.tenorZh : v.tenorEn)}</div></div>
                      </div>
                    </td>
                    <td class="num" style="font-weight:700;">${fmtCompact(v.targetUsd)}</td>
                    <td class="num" style="font-weight:800;color:var(--accent);">${fmtCompact(cur)} (${pct}%)</td>
                    <td class="num">${v.agentCount} (TG ${v.tgAgents} / 链上 ${v.onchainAgents})</td>
                    <td class="num lk-row-price">${esc(v.estReturnPct)}</td>
                    <td><button type="button" class="lk-row-btn">${isSel ? (isZh ? '当前选中' : 'Selected') : (isZh ? '跟投大单 →' : 'Join →')}</button></td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>`;
  }

  if (state.market === 'mcp') {
    return `
      <section class="lk-card lk-board">
        <div class="lk-board-head">
          <div>
            <h2>${isZh ? '日韩及亚太本地节点网络（Gas 保底 + 40%–50% 生态收益池）' : 'JP / KR & APAC Local Node Network'}</h2>
            <div class="lk-board-sub">${isZh ? '有 Demo 即启动日韩节点冷启动：首发项目有硬保证，社区入场不亏 Gas 与手续费' : 'Launching with Japan & Korea local nodes — guaranteed launch assets, 100% Gas rebate & 40%–50% fee pool'}</div>
          </div>
        </div>
        <div class="lk-table-wrap">
          <table class="lk-table">
            <thead>
              <tr>
                <th>${isZh ? '本地节点' : 'Local Node'}</th>
                <th>${isZh ? '节点生态池规模' : 'Node Volume'}</th>
                <th>${isZh ? '协议费激励' : 'Fee Share'}</th>
                <th>${isZh ? '用户入场保底' : 'Entry Guarantee'}</th>
                <th>${isZh ? '状态' : 'Status'}</th>
                <th>${isZh ? '操作' : 'Action'}</th>
              </tr>
            </thead>
            <tbody>
              ${LOCAL_NODES.map((n, idx) => {
                const isSel = n.id === state.selectedNodeId;
                return `
                  <tr class="lk-row ${isSel ? 'is-selected' : ''}" data-lk-node="${esc(n.id)}">
                    <td>
                      <div class="lk-row-co">
                        <span class="lk-rank num">${idx + 1}</span>
                        <span class="lk-ico-sm" style="background:${n.bg};color:${n.fg};">${esc(n.code)}</span>
                        <div><div class="lk-row-name">${esc(isZh ? n.nameZh : n.nameEn)}</div><div class="lk-row-sub">${esc(n.region)}</div></div>
                      </div>
                    </td>
                    <td class="num" style="font-weight:700;">${fmtCompact(n.volumeUsd)}</td>
                    <td class="num lk-row-price">${esc(n.feeShareBand)}</td>
                    <td style="font-size:12px;font-weight:600;color:var(--accent-bright);">${esc(isZh ? n.gasRebateZh : n.gasRebateEn)}</td>
                    <td style="font-size:12px;color:var(--ink-2);">${esc(isZh ? n.statusZh : n.statusEn)}</td>
                    <td><button type="button" class="lk-row-btn">${isSel ? (isZh ? '正在测算 ↑' : 'Active ↑') : (isZh ? '测算收益 →' : 'Model →')}</button></td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>`;
  }

  // AMM CASHFLOW LIVE LEADERBOARD
  const q = state.boardQuery.trim().toLowerCase();
  const filtered = state.projects.filter((p) => !q || `${p.name} ${p.domain} ${p.category}`.toLowerCase().includes(q));

  return `
    <section class="lk-card lk-board">
      <div class="lk-board-head">
        <div>
          <h2>${isZh ? '已核验营收 AMM 池排行榜' : 'Verified Revenue AMM Leaderboard'}</h2>
          <div class="lk-board-sub">${isZh ? `${filtered.length} 家真实月收公司 · 点击任意一行切换上方 Buy / Sell 实时报价` : `${filtered.length} verified companies · Click any row to load live Buy / Sell quote`}</div>
        </div>
        <input id="lkSearch" class="lk-search" value="${esc(state.boardQuery)}" placeholder="${isZh ? '搜索公司名称…' : 'Search companies…'}" />
      </div>
      <div class="lk-table-wrap">
        <table class="lk-table">
          <thead>
            <tr>
              <th>${isZh ? '公司' : 'Company'}</th>
              <th>${isZh ? '近 30 天营收' : '30d Revenue'}</th>
              <th>${isZh ? '预计周期' : 'Est. Payback'}</th>
              <th>${isZh ? 'Buy（每 $1,000）' : 'Buy (per $1,000)'}</th>
              <th>${isZh ? 'Sell（每 $1,000）' : 'Sell (per $1,000)'}</th>
              <th>${isZh ? '操作' : 'Action'}</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map((item, idx) => {
              const p = computePoolPricing(item, state.revenueHalved);
              const isSel = item.domain === state.selectedAmmDomain;
              return `
                <tr class="lk-row ${isSel ? 'is-selected' : ''}" data-lk-amm="${esc(item.domain)}">
                  <td>
                    <div class="lk-row-co">
                      <span class="lk-rank num">${idx + 1}</span>
                      <span class="lk-ico-sm" style="background:${item.bg};color:${item.fg};">${esc(item.code)}</span>
                      <div><div class="lk-row-name">${esc(item.name)}</div><div class="lk-row-sub">${esc(item.category)} · ${isZh ? '正常回款' : 'Active'}</div></div>
                    </div>
                  </td>
                  <td class="num" style="font-weight:700;">
                    ${fmtUsd(p.rev30d)}
                    ${item.growth != null ? `<span class="lk-row-profit">+${item.growth}%</span>` : ''}
                  </td>
                  <td class="num" style="font-weight:700;">${p.t} ${isZh ? '个月' : 'mo'}</td>
                  <td class="num"><span class="lk-row-price">${fmtUsd(p.buyPer1000)}</span><span class="lk-row-profit">+${fmtUsd(p.profitPer1000)}</span></td>
                  <td class="num" style="font-weight:700;color:var(--ink-2);">${fmtUsd(p.sellPer1000)}</td>
                  <td><button type="button" class="lk-row-btn">${isSel ? (isZh ? '当前选中' : 'Selected') : (isZh ? '选择报价 →' : 'Select →')}</button></td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>`;
}

function renderHero() {
  const isZh = state.lang === 'zh';
  const copy = {
    amm: {
      h1: isZh ? 'A2A 隐私自动撮合交易所 · 按真实营收实时 Buy / Sell' : 'A2A Privacy Exchange · Live Revenue-Priced Buy / Sell',
      p: isZh
        ? '小单走 <strong>P = qᵗ</strong> 自动定价池秒成交，大单走链上 Agent 机枪池。<strong>Loka 20% 首损托底</strong>，早期社区交互 <strong>Gas 与基础手续费全额补贴保底</strong>。'
        : 'Instant <strong>P = qᵗ</strong> AMM pools for small/mid orders; on-chain Agent vaults for large deals. <strong>20% Loka first-loss</strong> & <strong>100% Gas rebate</strong>.',
      right: `<button type="button" class="lk-shock-btn ${state.revenueHalved ? 'is-on' : ''}" data-lk-shock="1">${state.revenueHalved ? (isZh ? '✓ 已模拟收入减半 · 恢复' : '✓ -50% Simulated · Reset') : (isZh ? '模拟收入减半' : 'Simulate -50% Rev')}</button>`,
    },
    preipo: {
      h1: isZh ? 'Pre-IPO 三层真底池 · 票方自带 ≥$500K + AIUSD 做市搬砖' : 'Pre-IPO 3-Layer Pools · ≥$500K Seller Base + AIUSD Arbitrage',
      p: isZh
        ? '拒绝空气中介：每支 Pre-IPO 上柜须由票方先出 <strong>≥$50 万底池</strong> + 交易所底池 + 第三方做市商用 <strong>AIUSD</strong> 自动拉平站内外价差。'
        : 'Zero fake allocations: every Pre-IPO pool requires <strong>≥$500K seller base</strong> + exchange pool + 3rd-party MM arbitrage in <strong>AIUSD</strong>.',
      right: `<span class="lk-badge">${isZh ? '第三方 MM 搬砖在线 · 点差 12–25 bps' : '3P MM Arbitrage Live · 12–25 bps'}</span>`,
    },
    vault: {
      h1: isZh ? '链上 & Telegram Agent 机枪池 · 隐私洽谈 + 自动拼单吃大票' : 'On-Chain & Telegram Agent Vaults · Private Big-Deal Aggregation',
      p: isZh
        ? '面对百万级非标大单，由双方 <strong>AI 分身在隐私环境下先模拟谈妥底价</strong>，再由 Telegram 与链上 Agent 自动聚合资金一键交割。'
        : 'For $1M+ private deals, <strong>AI Twins negotiate & lock pricing privately</strong>, then Telegram & on-chain agents aggregate liquidity automatically.',
      right: `<span class="lk-badge">${isZh ? '隐私交易 · 成交前隐藏双方身份' : 'Privacy On · Masked Until Close'}</span>`,
    },
    mcp: {
      h1: isZh ? 'AIUSD-MCP & 日韩本地节点 · 打通分身、Codex 与 Telegram' : 'AIUSD-MCP & JP/KR Nodes · Connecting Twins, Codex & Telegram',
      p: isZh
        ? '将 AIUSD 封装为标准 <strong>MCP</strong> 工具，让全网 AI Agent 原生拥有查价、下单与结算能力；同步开放日韩节点 <strong>40%–50% 协议费分成</strong> 与 <strong>Gas 保底</strong>。'
        : 'AIUSD packaged as standard <strong>MCP</strong> tools for any Agent — powering <strong>40%–50%</strong> JP/KR local node fee sharing and 100% Gas rebates.',
      right: `<span class="lk-badge is-slate">${isZh ? 'AIUSD 路线图 v0.5 · 对接 Ellie' : 'AIUSD Roadmap v0.5 · MCP Spec'}</span>`,
    },
  }[state.market];

  return `
    <section class="lk-hero">
      <div>
        <h1>${copy.h1}</h1>
        <p>${copy.p}</p>
      </div>
      <div class="lk-hero-right">${copy.right}</div>
    </section>`;
}

function render() {
  const root = document.getElementById('match-root');
  if (!root) return;
  const isZh = state.lang === 'zh';

  const promptsByMarket = {
    amm: isZh
      ? ['投 $10,000 买哪家收益最稳？', '价格怎么算的？我要自己复算一遍', '看看 Pre-IPO 的 $50 万底池和做市搬砖机制']
      : ['Best pool for $10,000 AIUSD?', 'Verify the P = q^t formula myself', 'How do Pre-IPO $500K base pools work?'],
    preipo: isZh
      ? ['为什么要求票方自带至少 $50 万底池？', '第三方 MM 怎么用 AIUSD 在中间搬砖？', '切到链上 Agent 机枪池看大单怎么拼']
      : ['Why require a ≥$500K seller base pool?', 'How do 3P MMs arbitrage with AIUSD?', 'Switch to Agent Vaults for large deals'],
    vault: isZh
      ? ['Telegram 和链上 Agent 怎么自动跟进吃大单？', '隐私分身洽谈怎么保证不泄露买卖双方底牌？', '演示用 AIUSD-MCP 让 Agent 自动下单']
      : ['How do Telegram & on-chain agents fill big deals?', 'How does private twin matching protect identities?', 'Demo an AIUSD-MCP automated trade'],
    mcp: isZh
      ? ['日韩本地节点和社区为什么一定会进来赚钱？', '演示 Codex / Telegram 通过 MCP 调用 AIUSD 下单', '投 $10,000 买现金流 AMM 池能赚多少？']
      : ['Why will Japan & Korea local nodes join?', 'Demo an AIUSD-MCP trade from Codex / Telegram', 'Calculate return on $10,000 in AMM pools'],
  }[state.market];

  root.innerHTML = `
    <div class="lk-app">
      <div class="lk-nav-wrap">
        <header class="lk-nav">
          <div class="lk-nav-left">
            <a class="lk-brand" href="/"><span class="lk-brand-mark">L</span><span>LOKA</span></a>
            <span class="lk-brand-tag">A2A Exchange</span>
            <a class="lk-back" href="/">${isZh ? '← 返回主站' : '← Home'}</a>
          </div>

          <nav class="lk-market-tabs" role="tablist">
            <button type="button" class="lk-market-tab ${state.market === 'amm' ? 'is-active' : ''}" data-lk-mkt="amm">${isZh ? 'AMM 现金流池' : 'AMM Pools'}</button>
            <button type="button" class="lk-market-tab ${state.market === 'preipo' ? 'is-active' : ''}" data-lk-mkt="preipo">${isZh ? 'Pre-IPO 底池' : 'Pre-IPO Pools'}</button>
            <button type="button" class="lk-market-tab ${state.market === 'vault' ? 'is-active' : ''}" data-lk-mkt="vault">${isZh ? 'Agent 机枪池' : 'Agent Vaults'}</button>
            <button type="button" class="lk-market-tab ${state.market === 'mcp' ? 'is-active' : ''}" data-lk-mkt="mcp">${isZh ? 'AIUSD · MCP / 节点' : 'AIUSD · MCP'}</button>
          </nav>

          <div class="lk-nav-right">
            <button type="button" class="lk-aiusd-pill num" data-lk-mkt="mcp">
              <span>${fmtUsd(state.aiusdBalance)} AIUSD</span>
              <span style="font-size:10.5px;opacity:0.85;">· Gas $0</span>
            </button>
            <button type="button" class="lk-pill" data-lk-lang="1">${isZh ? 'EN' : '中文'}</button>
            <button type="button" class="lk-pill ${state.signedIn ? '' : 'is-dark'}" data-lk-signin="1">${state.signedIn ? (isZh ? '我的账号' : 'Account') : (isZh ? '登录' : 'Sign in')}</button>
          </div>
        </header>
      </div>

      <main class="lk-container">
        ${renderHero()}

        <section class="lk-grid">
          <div class="lk-card lk-chat-card">
            <div class="lk-chat-head">
              <span class="lk-chat-title"><span class="lk-status-dot"></span> ${isZh ? 'Loka A2A 分身助手 · 透明拆解与对话' : 'Loka A2A Agent · Live Breakdown & Chat'}</span>
              ${state.messages.length ? `<button type="button" class="lk-ghost" data-lk-clear="1">${isZh ? '返回概览' : 'Overview'}</button>` : ''}
            </div>

            <div class="lk-chat-stream" id="lkChatStream">
              ${state.messages.length === 0 ? `
                ${renderLeftContextBox()}
                <div class="lk-q-list">
                  <div class="lk-q-label">${isZh ? '点击直接向 A2A 分身提问或演练' : 'Ask or test the A2A Agent'}</div>
                  ${promptsByMarket.map((q) => `<button type="button" class="lk-q-btn" data-lk-ask="${esc(q)}"><span>${esc(q)}</span><span style="color:var(--accent);">→</span></button>`).join('')}
                </div>
              ` : ''}

              ${state.messages.map(renderMessage).join('')}
            </div>

            <div class="lk-composer-wrap">
              <form id="lkChatForm" class="lk-composer-box">
                <textarea id="lkInput" class="lk-input" rows="1" placeholder="${isZh ? '直接问 AI：投 5 万怎么买、Pre-IPO 底池机制、MCP 怎么接 Codex/Telegram，或日韩节点收益…' : 'Ask AI about pools, $500K Pre-IPO pools, AIUSD-MCP, or JP/KR local node yields…'}">${esc(state.input)}</textarea>
                <button type="submit" class="lk-send" aria-label="Send">↑</button>
              </form>
            </div>
          </div>

          ${renderRightTicket()}
        </section>

        ${renderBottomTable()}
      </main>
    </div>`;

  bind();
}

function bind() {
  document.querySelectorAll('[data-lk-lang]').forEach((b) => {
    b.onclick = () => { state.lang = state.lang === 'zh' ? 'en' : 'zh'; render(); };
  });

  document.querySelectorAll('[data-lk-signin]').forEach((b) => {
    b.onclick = () => { if (window.LokaAccount?.open) window.LokaAccount.open(); };
  });

  document.querySelectorAll('[data-lk-mkt]').forEach((b) => {
    b.onclick = () => { state.market = b.dataset.lkMkt; state.messages = []; render(); };
  });

  document.querySelectorAll('[data-lk-side]').forEach((b) => {
    b.onclick = () => { state.side = b.dataset.lkSide; render(); };
  });

  document.querySelectorAll('[data-lk-vch]').forEach((b) => {
    b.onclick = () => { state.vaultChannel = b.dataset.lkVch; render(); };
  });

  document.querySelectorAll('[data-lk-shock]').forEach((b) => {
    b.onclick = () => { state.revenueHalved = !state.revenueHalved; syncCalcFromSelected(); render(); };
  });

  document.querySelectorAll('[data-lk-clear]').forEach((b) => {
    b.onclick = () => { state.messages = []; render(); };
  });

  document.querySelectorAll('[data-lk-ask]').forEach((b) => {
    b.onclick = () => handleAsk(b.dataset.lkAsk);
  });

  document.querySelectorAll('[data-lk-mcp]').forEach((b) => {
    b.onclick = () => runMcpDemoTool(b.dataset.lkMcp);
  });

  document.querySelectorAll('[data-lk-amm]').forEach((el) => {
    el.onclick = () => {
      state.selectedAmmDomain = el.dataset.lkAmm;
      syncCalcFromSelected();
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  });

  document.querySelectorAll('[data-lk-pick-amm]').forEach((b) => {
    b.onclick = () => {
      state.market = 'amm';
      state.side = 'buy';
      state.selectedAmmDomain = b.dataset.lkPickAmm;
      if (b.dataset.face) state.faceValue = Number(b.dataset.face);
      syncCalcFromSelected();
      render();
    };
  });

  document.querySelectorAll('[data-lk-preipo]').forEach((el) => {
    el.onclick = () => { state.selectedPreipoId = el.dataset.lkPreipo; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  });

  document.querySelectorAll('[data-lk-vault]').forEach((el) => {
    el.onclick = () => { state.selectedVaultId = el.dataset.lkVault; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  });

  document.querySelectorAll('[data-lk-node]').forEach((el) => {
    el.onclick = () => { state.selectedNodeId = el.dataset.lkNode; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  });

  document.querySelectorAll('[data-lk-face-btn]').forEach((b) => {
    b.onclick = () => { state.faceValue = Number(b.dataset.lkFaceBtn); render(); };
  });
  document.querySelectorAll('[data-lk-pamt]').forEach((b) => {
    b.onclick = () => { state.preipoQtyUsd = Number(b.dataset.lkPamt); render(); };
  });
  document.querySelectorAll('[data-lk-vamt]').forEach((b) => {
    b.onclick = () => { state.vaultAmtUsd = Number(b.dataset.lkVamt); render(); };
  });

  const faceEl = document.getElementById('lkFaceInput');
  if (faceEl) faceEl.onchange = () => { state.faceValue = Math.max(100, Number(faceEl.value) || 1000); render(); };

  const preipoEl = document.getElementById('lkPreipoInput');
  if (preipoEl) preipoEl.onchange = () => { state.preipoQtyUsd = Math.max(500, Number(preipoEl.value) || 5000); render(); };

  const vaultEl = document.getElementById('lkVaultInput');
  if (vaultEl) vaultEl.onchange = () => { state.vaultAmtUsd = Math.max(1000, Number(vaultEl.value) || 10000); render(); };

  const orderForm = document.getElementById('lkOrderForm');
  if (orderForm) {
    orderForm.onsubmit = (e) => {
      e.preventDefault();
      if (faceEl) state.faceValue = Math.max(100, Number(faceEl.value) || 1000);
      if (preipoEl) state.preipoQtyUsd = Math.max(500, Number(preipoEl.value) || 5000);
      if (vaultEl) state.vaultAmtUsd = Math.max(1000, Number(vaultEl.value) || 10000);
      submitCurrentOrder();
    };
  }

  const volSlider = document.getElementById('lkNodeVolSlider');
  if (volSlider) volSlider.oninput = () => { state.nodeVolUsd = Number(volSlider.value); render(); };

  const shareSlider = document.getElementById('lkNodeShareSlider');
  if (shareSlider) shareSlider.oninput = () => { state.nodeShareRate = Number(shareSlider.value); render(); };

  const calcU = document.getElementById('lkCalcU');
  const calcM = document.getElementById('lkCalcM');
  const calcQ = document.getElementById('lkCalcQ');
  if (calcU) calcU.onchange = () => { state.calcU = Math.max(1000, Number(calcU.value) || 170000); render(); };
  if (calcM) calcM.onchange = () => { state.calcM = Math.max(100, Number(calcM.value) || 17000); render(); };
  if (calcQ) calcQ.onchange = () => { state.calcQ = Math.min(0.99, Math.max(0.85, Number(calcQ.value) || 0.99)); render(); };

  const searchEl = document.getElementById('lkSearch');
  if (searchEl) {
    searchEl.oninput = () => {
      state.boardQuery = searchEl.value;
      const pos = searchEl.selectionStart;
      render();
      const next = document.getElementById('lkSearch');
      if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch {} }
    };
  }

  const inputEl = document.getElementById('lkInput');
  const chatForm = document.getElementById('lkChatForm');
  if (inputEl && chatForm) {
    inputEl.oninput = () => {
      state.input = inputEl.value;
      inputEl.style.height = 'auto';
      inputEl.style.height = Math.min(96, Math.max(24, inputEl.scrollHeight)) + 'px';
    };
    inputEl.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        handleAsk(inputEl.value);
      }
    };
    chatForm.onsubmit = (e) => {
      e.preventDefault();
      handleAsk(inputEl.value);
    };
  }
}

window.addEventListener('loka:session-change', () => {
  loadData().then(render);
});

loadData().then(render);
