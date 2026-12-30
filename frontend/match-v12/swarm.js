// Loka V13 — AI-Native Multi-Agent Swarm Engine, Mandate Guardrails & MCP Bus
// Zero DOM dependencies — 100% deterministic & unit-testable

import {
  AGENT_VAULTS,
  LOCAL_NODES,
  PREIPO_POOLS,
  computeNodeYieldBreakdown,
  computePoolPricing,
  computePreipoSnapshot,
  computeVaultSnapshot,
  computeWaterfallScenarios,
  fmtCompact,
  fmtUsd,
  shortHash,
} from './data.js';
import { nowTimeStr } from './copilot.js';

export const MIN_PREIPO_BASE_USD = 500_000;

export const DEFAULT_MANDATE = Object.freeze({
  maxPerTradeUsd: 10_000,
  minDiscountOrAprPct: 15,
  minPreipoBaseUsd: MIN_PREIPO_BASE_USD,
  zkpRequired: true,
  autoPauseDrop40: true,
  maxAutoSessionTrades: 3,
});

export const SWARM_PRESETS = [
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

export function parseSwarmIntent(rawText, projects = []) {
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

export function validateMandateGuardrails(mandate, candidate) {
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

export function computeAgentMatchScore(item, market, state) {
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

export function buildSwarmPlan(rawText, state, helpers) {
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

export function findAutoPilotOpportunity(state) {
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

export function createMcpTraceEntry({ tool, agentRole = 'MY_TWIN', params = {}, response = {}, ok = true, latencyMs = 19, assetName = '' }) {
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
