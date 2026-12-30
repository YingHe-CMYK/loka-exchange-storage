// Loka V11 Actionable AI Copilot, MCP JSON-RPC Simulator & Live A2A Tape Engine

import {
  AGENT_VAULTS,
  LOCAL_NODES,
  PREIPO_POOLS,
  computeNodeYield,
  computePoolPricing,
  computePreipoSnapshot,
  computeVaultSnapshot,
  fmtCompact,
  fmtUsd,
  shortHash,
} from './data.js?v=11';

export const MCP_CONFIG_SNIPPET = JSON.stringify(
  {
    mcpServers: {
      'loka-aiusd': {
        command: 'npx',
        args: ['-y', '@loka/aiusd-mcp-server'],
        env: {
          LOKA_MCP_ENDPOINT: 'https://exchange.loka.cash/api/mcp',
          LOKA_AGENT_TOKEN: '<YOUR_LOKA_AGENT_TOKEN>',
          LOKA_SETTLEMENT_ASSET: 'AIUSD',
        },
      },
    },
  },
  null,
  2
);

export function nowTimeStr() {
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((v) => String(v).padStart(2, '0')).join(':');
}

export function buildInitialTape(projects, lang = 'zh') {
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

export function generateLiveTapeEvent(projects, seq) {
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
 * Deterministic JSON-RPC 2.0 response builder for AIUSD-MCP console
 */
export function buildMcpRpcPayload(toolName, state, helpers) {
  const co = helpers.getSelectedAmm();
  const pr = co ? computePoolPricing(co, state.stressRatio) : null;
  const preipo = helpers.getSelectedPreipo();
  const preSnap = computePreipoSnapshot(preipo, state.preipoOtcShockBps);
  const node = helpers.getSelectedNode();
  const nodeCalc = computeNodeYield(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct);
  const rpcId = `req_${Date.now().toString(36).slice(-5)}`;
  const latencyMs = 14 + (Date.now() % 29);

  if (toolName === 'aiusd_balance') {
    const posValue = state.positions.reduce((acc, p) => acc + Number(p.costBasisUsd || 0), 0);
    return {
      latencyMs,
      request: { jsonrpc: '2.0', id: rpcId, method: 'tools/call', params: { name: 'aiusd_balance', arguments: { asset: 'AIUSD' } } },
      response: {
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          mode: 'DEMO_SIMULATED',
          asset: 'AIUSD',
          available_balance: Number(state.wallet.aiusdBalance.toFixed(2)),
          deployed_positions_cost: Number(posValue.toFixed(2)),
          gas_rebate_tier: '100% SUBSIDIZED ($0.00)',
          total_gas_saved_usd: Number(state.wallet.gasRebateSavedUsd.toFixed(2)),
          connected_runtimes: ['Loka Twin', 'Codex MCP', 'Telegram Bot'],
        },
      },
    };
  }

  if (toolName === 'aiusd_quote') {
    return {
      latencyMs,
      request: {
        jsonrpc: '2.0',
        id: rpcId,
        method: 'tools/call',
        params: { name: 'aiusd_quote', arguments: { amm_asset: co?.domain || 'pingo.ai', preipo_pool: preSnap.id } },
      },
      response: {
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          mode: 'DEMO_SIMULATED',
          amm_pool: co && pr
            ? {
                asset: co.name,
                formula: `0.99^${pr.t}`,
                buy_per_1000_aiusd: pr.buyPer1000,
                sell_per_1000_aiusd: pr.sellPer1000,
                risk_gate: pr.riskState,
              }
            : null,
          preipo_pool: {
            asset: preSnap.name,
            seller_base_pool_usd: preSnap.sellerBaseUsd,
            buy_price_aiusd: preSnap.buyPrice,
            sell_price_aiusd: preSnap.sellPrice,
            spread_bps: preSnap.bidAskBps,
          },
        },
      },
    };
  }

  if (toolName === 'aiusd_trade') {
    const face = 1000;
    const pay = pr ? pr.buyPer1000 : 904;
    return {
      latencyMs,
      request: {
        jsonrpc: '2.0',
        id: rpcId,
        method: 'tools/call',
        params: {
          name: 'aiusd_trade',
          arguments: { side: 'buy', market: 'amm', asset: co?.domain || 'pingo.ai', face_value_aiusd: face, privacy_zkp: true },
        },
      },
      response: {
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          mode: 'DEMO_SIMULATED',
          status: 'EXECUTED_SIMULATION',
          asset: co?.name || 'Pingo',
          side: 'BUY',
          face_value_aiusd: face,
          paid_aiusd: pay,
          net_expected_gain_aiusd: face - pay,
          gas_fee_aiusd: 0,
          privacy_proof: shortHash(`mcp:${Date.now()}`),
          synced_to_portfolio: Boolean(state.mcpSyncToPortfolio),
        },
      },
    };
  }

  // aiusd_settle
  return {
    latencyMs,
    request: {
      jsonrpc: '2.0',
      id: rpcId,
      method: 'tools/call',
      params: { name: 'aiusd_settle', arguments: { local_node_id: node.id, fee_model: state.nodeFeeRateModel } },
    },
    response: {
      jsonrpc: '2.0',
      id: rpcId,
      result: {
        mode: 'DEMO_SIMULATED',
        local_node_id: node.id,
        region: node.region,
        monthly_volume_usd: nodeCalc.volumeUsd,
        protocol_fee_rate: nodeCalc.feeRateLabel,
        node_tier_pct: nodeCalc.tierPct,
        monthly_node_incentive_aiusd: nodeCalc.monthlyNodePayout,
        user_gas_rebate: '100% ($0.00)',
        settlement_rail: 'AIUSD T+0',
      },
    },
  };
}

/**
 * Actionable AI Copilot Intent Engine (never returns useless generic FAQ walls)
 */
export function buildCopilotReply(rawText, state, helpers) {
  const isZh = state.lang === 'zh';
  const text = String(rawText || '').trim();
  const lower = text.toLowerCase();

  // Extract budget number (supports "2万", "$10k", "5000", etc.)
  let budget = null;
  const wanMatch = text.match(/(\d+(?:\.\d+)?)\s*万/);
  const kMatch = text.match(/\$?\s*(\d+(?:\.\d+)?)\s*[kK]\b/);
  const numMatch = text.match(/\$?\s*(\d{3,7}(?:,\d{3})*)/);
  if (wanMatch) budget = Math.round(parseFloat(wanMatch[1]) * 10000);
  else if (kMatch) budget = Math.round(parseFloat(kMatch[1]) * 1000);
  else if (numMatch) budget = Math.round(parseFloat(numMatch[1].replace(/,/g, '')));

  // 1. Stress test trigger
  if (lower.includes('腰斩') || lower.includes('减半') || lower.includes('-50') || lower.includes('stress')) {
    return {
      text: isZh
        ? '已为你把主图营收压力滑块调至 50%（模拟公司月收腰斩）。你可以直接看到曲线上 Buy / Sell 报价自动向右下滑动，且触发了 AI 异常保护带。'
        : 'Shifted the live revenue stress slider to 50% (-50% revenue shock). Watch the P = qᵗ curve automatically re-price and trigger the AI risk pause band.',
      effect: { type: 'stress', value: 0.5 },
      actions: [
        { label: isZh ? '恢复 100% 正常营收' : 'Reset to 100% Revenue', type: 'stress', value: 1.0 },
      ],
    };
  }
  if (lower.includes('恢复') || lower.includes('正常') || lower.includes('reset')) {
    return {
      text: isZh ? '已恢复 100% 正常核验营收水平，Buy / Sell 曲线已回到基准点。' : 'Restored 100% verified baseline revenue on the live curve.',
      effect: { type: 'stress', value: 1.0 },
    };
  }

  // 2. Formula verifier (inline editable + overlay on chart)
  if (lower.includes('公式') || lower.includes('复算') || lower.includes('q^t') || lower.includes('p=') || lower.includes('formula') || lower.includes('verify')) {
    return {
      text: isZh
        ? '透明定价公式只有一行：Buy = 0.99ᵗ，Sell = min(0.90, Buy²)，其中 t = 未收总额 U ÷ 月抽成 m。改下面任意数字即可实时复算，并可把验算点直接叠加到主图曲线上：'
        : 'One transparent formula: Buy = 0.99ᵗ and Sell = min(0.90, Buy²), where t = U / m. Edit below and toggle chart overlay to verify directly on the curve:',
      widget: 'formula_calc',
    };
  }

  // 3. Direct Trade Preparation (e.g. "买 $5000 Pingo" or "Sell MoltSets")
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
        ? `已为你备好 ${matchedCompany.name} 的 ${side === 'buy' ? 'Buy' : 'Sell'} 交易单（未自动扣款，确认后执行）：面值 ${fmtUsd(face)}，${side === 'buy' ? `需付 ${fmtUsd(pay)} AIUSD（到期净赚 +${fmtUsd(face - pay)}）` : `立即可提 ${fmtUsd(Math.round(face * pr.sellRate * 0.85))} AIUSD`}，Gas 费 $0。`
        : `Prepared ${side.toUpperCase()} ticket for ${matchedCompany.name} (${fmtUsd(face)} face value, Gas $0). Review and load into the execution ticket:`,
      effect: { type: 'prefill_amm', domain: matchedCompany.domain, side, faceValue: face },
      actions: [
        {
          label: isZh ? `载入右侧 ${side === 'buy' ? 'Buy' : 'Sell'} 下单框 →` : `Load ${side.toUpperCase()} Ticket →`,
          type: 'prefill_amm',
          domain: matchedCompany.domain,
          side,
          faceValue: face,
        },
      ],
    };
  }

  // 4. Pre-IPO comparison or mechanism
  if (lower.includes('pre-ipo') || lower.includes('preipo') || lower.includes('底池') || lower.includes('50万') || lower.includes('500k') || lower.includes('搬砖') || lower.includes('spacex') || lower.includes('databricks') || lower.includes('stripe')) {
    const rows = PREIPO_POOLS.map((p) => {
      const s = computePreipoSnapshot(p, state.preipoOtcShockBps);
      return {
        id: s.id,
        name: s.name,
        sellerBase: fmtCompact(s.sellerBaseUsd),
        totalDepth: fmtCompact(s.totalDepthUsd),
        buy: `$${s.buyPrice.toFixed(2)}`,
        spread: `${s.bidAskBps} bps`,
      };
    });
    return {
      text: isZh
        ? 'Pre-IPO 防假货 & 做深度靠三层真资金：① 票方先锁 ≥$50 万底池过滤空气中介；② Loka 同步配底池；③ 第三方 MM 用 AIUSD 实时搬砖拉平站内外价差（点差 12–25 bps）：'
        : 'Pre-IPO 3-layer defense: ≥$500K seller base pool + Loka co-pool + 3P MM arbitrage in AIUSD (12–25 bps live spread):',
      widget: 'preipo_compare',
      rows,
      actions: [
        { label: isZh ? '切换到 Pre-IPO 底池视图' : 'Switch to Pre-IPO Pools', type: 'market', value: 'preipo' },
        { label: isZh ? '模拟 OTC +45bps 看 MM 搬砖' : 'Sim OTC Shock +45bps', type: 'otc_shock' },
      ],
    };
  }

  // 5. Agent Vaults / Big deals / Telegram & On-chain
  if (lower.includes('机枪池') || lower.includes('大单') || lower.includes('vault') || lower.includes('telegram') || lower.includes('分身') || lower.includes('隐私')) {
    const snaps = AGENT_VAULTS.map((v) =>
      computeVaultSnapshot(v, state.vaultContributions[v.id], state.vaultSimActivity[v.id])
    );
    return {
      text: isZh
        ? '百万级非标大单无需拉群扯皮：双方 AI 分身先在隐身状态下模拟锁价，再由 Telegram + 链上 Agent 自动拼单凑齐 AIUSD 资金并合约托管交割。当前 3 个机枪池进度：'
        : 'For $1M+ private deals, AI Twins lock pricing blind, then Telegram & on-chain agents auto-fill liquidity:',
      widget: 'vault_list',
      rows: snaps.map((s) => ({
        id: s.id,
        name: isZh ? s.nameZh : s.nameEn,
        filled: `${fmtCompact(s.filledUsd)} / ${fmtCompact(s.targetUsd)} (${s.progressPct}%)`,
        agents: `${s.totalAgents} Agents`,
        yieldStr: s.estReturnPct,
      })),
      actions: [
        { label: isZh ? '切换到 Agent 机枪池' : 'Open Agent Vaults', type: 'market', value: 'vault' },
      ],
    };
  }

  // 6. AIUSD-MCP & JP/KR Local Nodes
  if (lower.includes('mcp') || lower.includes('codex') || lower.includes('节点') || lower.includes('日韩') || lower.includes('日本') || lower.includes('韩国') || lower.includes('aiusd') || lower.includes('node')) {
    const nodeCalc = computeNodeYield(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct);
    return {
      text: isZh
        ? `AIUSD 已封装为标准 MCP 工具（适配分身 / Codex / Telegram），任何 Agent 都能直接查价、下单与 T+0 清分。日韩本地节点享有 40%–50% 协议费激励，按当前 ${fmtCompact(nodeCalc.volumeUsd)} 月量（${nodeCalc.feeRateLabel} 费率 · ${nodeCalc.tierPct}% 档位）预计月收益 ${fmtUsd(nodeCalc.monthlyNodePayout)} AIUSD，且早期社区用户 Gas 费 100% 补贴（$0.00）。`
        : `AIUSD-MCP lets Twins, Codex & Telegram agents quote, trade, and settle natively. JP/KR local nodes receive 40%–50% protocol fee incentives (est. ${fmtUsd(nodeCalc.monthlyNodePayout)}/mo at ${fmtCompact(nodeCalc.volumeUsd)} volume) with $0 net Gas for users.`,
      actions: [
        { label: isZh ? '打开 MCP 控制台 & 节点收益图' : 'Open MCP & Node Console', type: 'market', value: 'mcp' },
        { label: isZh ? '立刻试跑 aiusd_trade()' : 'Run aiusd_trade() Live', type: 'run_mcp', value: 'aiusd_trade' },
      ],
    };
  }

  // 7. Default: Budget / Best AMM Allocation Recommendation (Top 3 Live Pools)
  const deployBudget = budget ? Math.max(1000, budget) : 10000;
  const ranked = state.projects
    .slice(0, 12)
    .map((co) => {
      const pr = computePoolPricing(co, state.stressRatio);
      const faceEst = Math.round(deployBudget / pr.buyRate);
      const netProfit = faceEst - deployBudget;
      return { co, pr, faceEst, netProfit };
    })
    .sort((a, b) => b.co.mrr - a.co.mrr)
    .slice(0, 3);

  return {
    text: isZh
      ? `按当前 ${Math.round(state.stressRatio * 100)}% 营收口径与 ${fmtUsd(deployBudget)} AIUSD 预算，已从真实核验池筛选出月收最稳、回款最清晰的 Top 3 标的（点击直接载入右侧 Buy 下单框）：`
      : `Top 3 verified cashflow pools for ${fmtUsd(deployBudget)} AIUSD at ${Math.round(state.stressRatio * 100)}% revenue baseline (click any row to load into Buy ticket):`,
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
