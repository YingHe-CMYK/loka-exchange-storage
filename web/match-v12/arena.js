// Loka V13 — AI-Native Omnibar, Live A2A Topology Arena & MCP Telemetry Rail
// Hybrid SVG (wires/packets/rings) + HTML (crisp typography/interactive badges)

import {
  AGENT_VAULTS,
  LOCAL_NODES,
  PREIPO_POOLS,
  computeNodeYieldBreakdown,
  computePoolPricing,
  computePreipoSnapshot,
  computeVaultSnapshot,
  computeWaterfallScenarios,
  esc,
  fmtCompact,
  fmtUsd,
  shortHash,
} from './data.js';
import { getMcpClientSnippet, nowTimeStr } from './copilot.js';
import { MIN_PREIPO_BASE_USD, SWARM_PRESETS } from './swarm.js';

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
export function buildArenaSession(state, helpers) {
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
export function renderOmnibar(state) {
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
export function renderA2AArena(state, helpers) {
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
export function renderMcpTelemetryRail(state) {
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
