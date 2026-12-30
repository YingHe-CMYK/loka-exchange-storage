// Loka V12 Context-Aware AI Copilot, Multi-Client MCP Generator,
// Parameterized JSON-RPC 2.0 Simulator & Live A2A Execution Tape

import {
  AGENT_VAULTS,
  LOCAL_NODES,
  PREIPO_POOLS,
  buildPreipoOrderbook,
  computeNodeYieldBreakdown,
  computePoolPricing,
  computePortfolioSummary,
  computePreipoSnapshot,
  computeVaultSnapshot,
  diagnosePortfolioStress,
  fmtCompact,
  fmtUsd,
  shortHash,
} from './data.js';

export function nowTimeStr() {
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((v) => String(v).padStart(2, '0')).join(':');
}

export function getMcpClientSnippet(clientKey, nodeId = 'jp-tokyo', ammDomain = 'pingo.ai') {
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

export async function handleQuote(ctx, asset = '${ammDomain}') {
  return ctx.reply(JSON.stringify(await mcp.call('aiusd_quote', { asset, local_node_id: '${nodeId}' }), null, 2));
}`;
  }
  return `curl -X POST "https://exchange.loka.cash/api/mcp" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer <YOUR_LOKA_AGENT_TOKEN>" \\
  -d '{"jsonrpc":"2.0","id":"req_01","method":"tools/call","params":{"name":"aiusd_quote","arguments":{"market":"amm","asset":"${ammDomain}","amount_usd":5000,"local_node_id":"${nodeId}"}}}'`;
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
 * Parameterized JSON-RPC 2.0 Payload Builder (honestly reflects execution success or -32001 error)
 */
export function buildMcpRpcPayload(toolName, state, helpers, execOutcome = null) {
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
export function parseTwinLimitIntent(rawText, projects) {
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
export function buildCopilotReply(rawText, state, helpers) {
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
