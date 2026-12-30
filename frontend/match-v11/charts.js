// Loka V11 Pure Native SVG Visualization Engine
// 1. Mini Watchlist Sparklines
// 2. AMM Dual Layer: Interactive P = q^t Curve + 12-Month Expected Cashflow Bars + Crosshair
// 3. Pre-IPO: 3-Layer Cumulative Liquidity Depth + Live OTC/MM Arbitrage Corridor
// 4. Agent Vaults: Radial Aggregation Ring + Privacy Agent Topology + 4-Step Track
// 5. AIUSD-MCP & Nodes: MCP Flow Topology + 40%/45%/50% Monthly Yield Curve

import {
  clamp,
  computeNodeYield,
  computePoolPricing,
  computePreipoSnapshot,
  computeVaultSnapshot,
  esc,
  fmtCompact,
  fmtUsd,
} from './data.js?v=11';

export function renderSparkline(points, positive = true) {
  const arr = Array.isArray(points) && points.length >= 2 ? points : [1, 1.02, 1.05, 1.04, 1.08];
  const min = Math.min(...arr);
  const max = Math.max(...arr);
  const span = max - min || 1;
  const w = 46;
  const h = 18;
  const coords = arr
    .map((v, i) => {
      const x = ((i / (arr.length - 1)) * (w - 4) + 2).toFixed(1);
      const y = (h - 3 - ((v - min) / span) * (h - 6)).toFixed(1);
      return `${x},${y}`;
    })
    .join(' ');
  const stroke = positive ? 'var(--buy-bright)' : 'var(--sell-bright)';
  return `<svg class="lk-spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="${coords}"/></svg>`;
}

/**
 * 1. AMM CASHFLOW DUAL-LAYER SVG (P = q^t Pricing Curve + 12-Month Cashflow Bars)
 */
export function renderAmmChart(company, state) {
  const isZh = state.lang === 'zh';
  const pr = computePoolPricing(company, state.stressRatio);
  const W = 760;
  const H = 310;

  const padL = 50;
  const padR = 24;
  const topY = 18;
  const curveBotY = 172;
  const maxT = 26;
  const minP = 0.62;
  const maxP = 1.00;

  const xOf = (t) => padL + (clamp(t, 0, maxT) / maxT) * (W - padL - padR);
  const yOf = (p) => curveBotY - ((clamp(p, minP, maxP) - minP) / (maxP - minP)) * (curveBotY - topY);

  // Generate Buy (q^t) and Sell (min(0.90, q^(2t))) curves
  const buyPts = [];
  const sellPts = [];
  for (let i = 0; i <= 52; i += 1) {
    const t = (i / 52) * maxT;
    const b = Math.pow(pr.q, t);
    const s = Math.min(0.90, b * b);
    buyPts.push([xOf(t), yOf(b)]);
    sellPts.push([xOf(t), yOf(s)]);
  }
  const toPath = (pts) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const buyLine = toPath(buyPts);
  const sellLine = toPath(sellPts);
  const spreadArea = `${buyLine} ${sellPts
    .slice()
    .reverse()
    .map((p) => `L${p[0].toFixed(1)},${p[1].toFixed(1)}`)
    .join(' ')} Z`;
  const buyFill = `${buyLine} L${xOf(maxT).toFixed(1)},${curveBotY} L${xOf(0).toFixed(1)},${curveBotY} Z`;

  const curX = xOf(pr.t);
  const curBuyY = yOf(pr.buyRate);
  const curSellY = yOf(pr.sellRate);
  const baseX = xOf(pr.baseT);
  const baseBuyY = yOf(pr.baseBuyRate);
  const isStressed = Math.abs(pr.ratio - 1.0) >= 0.02;

  // Optional custom verifier point
  let calcOverlaySvg = '';
  if (state.calcOverlayEnabled) {
    const cT = Number((Math.max(1000, state.calcU) / Math.max(500, state.calcM)).toFixed(1));
    const cP = Math.pow(clamp(state.calcQ, 0.90, 0.999), cT);
    const cx = xOf(cT);
    const cy = yOf(cP);
    calcOverlaySvg = `
      <g class="lk-svg-calc-pin">
        <polygon points="${cx},${cy - 6} ${cx + 6},${cy} ${cx},${cy + 6} ${cx - 6},${cy}" fill="#38BDF8" stroke="#07090C" stroke-width="1.5"/>
        <text x="${clamp(cx + 10, 60, W - 125)}" y="${clamp(cy - 6, 30, 165)}" fill="#38BDF8" font-size="10.5" font-weight="700" font-family="var(--font-mono)">Verify ${Math.round(cP * 1000)} (${cT}m)</text>
      </g>`;
  }

  // Hover crosshair if active
  let hoverSvg = '';
  if (state.hoverAmmT != null) {
    const ht = clamp(state.hoverAmmT, 1, maxT);
    const hx = xOf(ht);
    const hb = Math.pow(pr.q, ht);
    const hs = Math.min(0.90, hb * hb);
    const tipX = hx > W - 175 ? hx - 160 : hx + 10;
    hoverSvg = `
      <g pointer-events="none">
        <line x1="${hx.toFixed(1)}" y1="${topY}" x2="${hx.toFixed(1)}" y2="${curveBotY}" stroke="var(--line-strong)" stroke-dasharray="3 3"/>
        <circle cx="${hx.toFixed(1)}" cy="${yOf(hb).toFixed(1)}" r="4" fill="var(--buy-bright)" stroke="var(--bg-void)" stroke-width="1.5"/>
        <circle cx="${hx.toFixed(1)}" cy="${yOf(hs).toFixed(1)}" r="3.5" fill="var(--sell-bright)" stroke="var(--bg-void)" stroke-width="1.5"/>
        <rect x="${tipX.toFixed(1)}" y="${topY + 4}" width="148" height="44" rx="6" fill="var(--bg-elevated)" stroke="var(--line-strong)"/>
        <text x="${(tipX + 8).toFixed(1)}" y="${topY + 19}" fill="var(--ink-secondary)" font-size="10" font-family="var(--font-mono)">t = ${ht.toFixed(1)} ${isZh ? '个月' : 'mo'}</text>
        <text x="${(tipX + 8).toFixed(1)}" y="${topY + 36}" fill="var(--buy-bright)" font-size="11" font-weight="700" font-family="var(--font-mono)">Buy $${Math.round(hb * 1000)} · Sell $${Math.round(hs * 1000)}</text>
      </g>`;
  }

  // Bottom sub-chart: 12-Month Cashflow Payback Bars
  const barTop = 222;
  const barBot = 284;
  const barH = barBot - barTop;
  const maxBarM = Math.max(1000, Math.round(pr.rawRev30d * 1.5 * 0.10));
  const slotW = (W - padL - padR) / 12;
  const barsSvg = Array.from({ length: 12 }, (_, idx) => {
    const mo = idx + 1;
    const hPx = Math.max(4, (pr.m / maxBarM) * barH);
    const bx = padL + idx * slotW + 5;
    const bw = Math.max(8, slotW - 10);
    const by = barBot - hPx;
    const paidBack = mo > Math.ceil(pr.t);
    const fill = pr.riskState === 'AI_RISK_PAUSE'
      ? 'rgba(245,158,11,0.52)'
      : paidBack
        ? 'rgba(16,185,129,0.22)'
        : 'rgba(16,185,129,0.68)';
    return `
      <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${hPx.toFixed(1)}" rx="3" fill="${fill}"/>
      <text x="${(bx + bw / 2).toFixed(1)}" y="${barBot + 14}" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">M${mo}</text>`;
  }).join('');

  // Risk zone shading if stressed into AI_RISK_PAUSE
  const riskZoneSvg =
    pr.riskState === 'AI_RISK_PAUSE'
      ? `<rect x="${xOf(15).toFixed(1)}" y="${topY}" width="${(xOf(maxT) - xOf(15)).toFixed(1)}" height="${curveBotY - topY}" fill="rgba(245,158,11,0.09)"/>
         <text x="${(xOf(15) + 8).toFixed(1)}" y="${topY + 14}" fill="var(--warn)" font-size="10" font-weight="700">${isZh ? '⚠ AI 异常保护带 · 实盘自动停盘防挤兑' : '⚠ AI Risk Pause Band · Auto-Halt Active'}</text>`
      : '';

  const yTicks = [1.0, 0.9, 0.8, 0.7];
  const xTicks = [0, 6, 12, 18, 24];
  const statusPill =
    pr.riskState === 'AI_RISK_PAUSE'
      ? `<span class="lk-tag is-warn">⚠ ${isZh ? 'AI 异常保护触发' : 'AI Risk Pause'}</span>`
      : pr.riskState === 'WATCH'
        ? `<span class="lk-tag is-warn">${isZh ? '折价扩大 · 监控中' : 'Watch · Wider Discount'}</span>`
        : `<span class="lk-tag is-buy">● ${isZh ? 'AI 监控正常' : 'AI Watch Normal'}</span>`;

  const pctDisplay = Math.round(pr.ratio * 100);
  const labelSideX = curX > W - 190 ? curX - 156 : curX + 12;

  return `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <span class="lk-stage-title">${isZh ? 'P = qᵗ 实时定价曲线 & 12 个月回款流' : 'Live P = qᵗ Pricing Curve & 12m Cashflow'}</span>
        <span class="lk-formula-pill num">P = 0.99^${pr.t} = ${pr.buyRate.toFixed(3)}</span>
        ${statusPill}
      </div>
      <div class="lk-stress-ctrl">
        <span class="lk-stress-lbl">${isZh ? '营收压力测试' : 'Rev Stress'}</span>
        <button type="button" class="lk-mini-chip ${pctDisplay === 50 ? 'is-warn' : ''}" data-lk-stress="0.5">-50%</button>
        <input id="lkStressSlider" class="lk-range-sm" type="range" min="50" max="150" step="1" value="${pctDisplay}" aria-label="Revenue Stress Ratio"/>
        <button type="button" class="lk-mini-chip ${pctDisplay === 100 ? 'is-active' : ''}" data-lk-stress="1.0">100%</button>
        <button type="button" class="lk-mini-chip ${pctDisplay === 150 ? 'is-active' : ''}" data-lk-stress="1.5">150%</button>
        <b class="lk-stress-val num ${pctDisplay < 80 ? 'is-warn' : ''}">${pctDisplay}%</b>
      </div>
    </div>

    <div class="lk-svg-wrap" data-lk-amm-svg-wrap="1">
      <svg class="lk-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="lkBuyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#10B981" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#10B981" stop-opacity="0.01"/>
          </linearGradient>
        </defs>

        ${riskZoneSvg}

        <!-- Grid lines -->
        ${yTicks
          .map((p) => {
            const y = yOf(p);
            const isCap = p === 0.9;
            return `
              <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${isCap ? 'rgba(244,63,94,0.28)' : 'var(--line-subtle)'}" ${isCap ? 'stroke-dasharray="4 4"' : ''}/>
              <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${isCap ? 'var(--sell-bright)' : 'var(--ink-muted)'}" font-size="10" font-family="var(--font-mono)">$${Math.round(p * 1000)}</text>`;
          })
          .join('')}

        ${xTicks
          .map((t) => {
            const x = xOf(t);
            return `
              <line x1="${x.toFixed(1)}" y1="${topY}" x2="${x.toFixed(1)}" y2="${curveBotY}" stroke="var(--line-subtle)"/>
              <text x="${x.toFixed(1)}" y="${curveBotY + 14}" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">${t}m</text>`;
          })
          .join('')}

        <!-- Curves -->
        <path d="${buyFill}" fill="url(#lkBuyGrad)"/>
        <path d="${spreadArea}" fill="rgba(244,63,94,0.06)"/>
        <path d="${buyLine}" fill="none" stroke="var(--buy-bright)" stroke-width="2.2" stroke-linecap="round"/>
        <path d="${sellLine}" fill="none" stroke="var(--sell-bright)" stroke-width="1.7" stroke-dasharray="5 3.5" stroke-linecap="round"/>

        <!-- Baseline Ghost Anchor when stressed -->
        ${
          isStressed
            ? `<line x1="${baseX.toFixed(1)}" y1="${baseBuyY.toFixed(1)}" x2="${curX.toFixed(1)}" y2="${curBuyY.toFixed(1)}" stroke="var(--warn)" stroke-width="1.4" stroke-dasharray="3 3"/>
               <circle cx="${baseX.toFixed(1)}" cy="${baseBuyY.toFixed(1)}" r="4.5" fill="var(--bg-void)" stroke="var(--ink-muted)" stroke-width="1.6"/>
               <text x="${baseX.toFixed(1)}" y="${(baseBuyY - 9).toFixed(1)}" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">100% (${pr.baseT}m)</text>`
            : ''
        }

        <!-- Active Marker -->
        <line x1="${curX.toFixed(1)}" y1="${curBuyY.toFixed(1)}" x2="${curX.toFixed(1)}" y2="${curveBotY}" stroke="rgba(16,185,129,0.35)" stroke-dasharray="2 3"/>
        <circle cx="${curX.toFixed(1)}" cy="${curBuyY.toFixed(1)}" r="9" fill="rgba(16,185,129,0.18)"/>
        <circle cx="${curX.toFixed(1)}" cy="${curBuyY.toFixed(1)}" r="4.8" fill="var(--buy-bright)" stroke="var(--bg-void)" stroke-width="1.8"/>
        <circle cx="${curX.toFixed(1)}" cy="${curSellY.toFixed(1)}" r="4" fill="var(--sell-bright)" stroke="var(--bg-void)" stroke-width="1.5"/>

        <!-- Active Quote Callout -->
        <rect x="${labelSideX.toFixed(1)}" y="${clamp(curBuyY - 22, topY + 2, curveBotY - 46).toFixed(1)}" width="144" height="40" rx="6" fill="var(--bg-elevated)" stroke="var(--buy-border)"/>
        <text x="${(labelSideX + 8).toFixed(1)}" y="${(clamp(curBuyY - 22, topY + 2, curveBotY - 46) + 15).toFixed(1)}" fill="var(--buy-bright)" font-size="11" font-weight="800" font-family="var(--font-mono)">Buy ${fmtUsd(pr.buyPer1000)} (+${pr.yieldPct}%)</text>
        <text x="${(labelSideX + 8).toFixed(1)}" y="${(clamp(curBuyY - 22, topY + 2, curveBotY - 46) + 31).toFixed(1)}" fill="var(--sell-bright)" font-size="10.5" font-weight="700" font-family="var(--font-mono)">Sell ${fmtUsd(pr.sellPer1000)} · ${pr.t}m</text>

        ${calcOverlaySvg}
        ${hoverSvg}

        <!-- Sub-chart divider & label -->
        <text x="${padL}" y="${barTop - 9}" fill="var(--ink-muted)" font-size="10" font-weight="600">${isZh ? `未来 12 个月 10% 抽成回款（月均 ${fmtUsd(pr.m)} · 淡绿为回本后缓冲期）` : `12-Month 10% Revenue Sweep (${fmtUsd(pr.m)}/mo)`}</text>
        <line x1="${padL}" y1="${barBot}" x2="${W - padR}" y2="${barBot}" stroke="var(--line-default)"/>
        ${barsSvg}
      </svg>
    </div>

    <div class="lk-chart-legend">
      <span><i class="lk-ldot" style="background:var(--buy-bright)"></i>Buy = qᵗ</span>
      <span><i class="lk-ldot" style="background:var(--sell-bright)"></i>Sell = min(0.90, q²ᵗ)</span>
      <span><i class="lk-ldot" style="background:var(--a2a)"></i>${isZh ? 'Loka 前 20% 首损保护 · 85% 立即到账 + 15% 45天结清' : 'Loka 20% First-Loss · 85% Instant + 15% 45d'}</span>
    </div>`;
}

/**
 * 2. PRE-IPO 3-LAYER LIQUIDITY DEPTH + LIVE OTC/MM ARBITRAGE CORRIDOR SVG
 */
export function renderPreipoChart(pool, state) {
  const isZh = state.lang === 'zh';
  const snap = computePreipoSnapshot(pool, state.preipoOtcShockBps);
  const W = 760;
  const H = 266;

  // Left: Cumulative 3-Layer Orderbook Depth (x: 42..498, y: 28..224)
  const leftX = 42;
  const rightX = 496;
  const midX = (leftX + rightX) / 2;
  const topY = 28;
  const botY = 224;
  const depthH = botY - topY;
  const maxCum = snap.totalDepthUsd * 0.62;

  const yD = (v) => botY - clamp(v / maxCum, 0.04, 1) * (depthH - 12);
  // Bid side steps (Left of midX): MM + Exchange + Seller Base Pool (>= $500K locked)
  const b1 = snap.mmArbUsd * 0.45;
  const b2 = b1 + snap.exchangePoolUsd * 0.7;
  const b3 = b2 + snap.sellerBaseUsd * 0.55;
  const bidSteps = [
    [midX - 8, botY],
    [midX - 8, yD(b1 * 0.5)],
    [midX - 48, yD(b1 * 0.5)],
    [midX - 48, yD(b1)],
    [midX - 102, yD(b1)],
    [midX - 102, yD(b2)],
    [midX - 165, yD(b2)],
    [midX - 165, yD(b3)],
    [leftX, yD(b3)],
  ];
  const bidLine = bidSteps.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const bidArea = `${bidLine} L${leftX},${botY} Z`;

  // Ask side steps (Right of midX)
  const a1 = snap.mmArbUsd * 0.55;
  const a2 = a1 + snap.exchangePoolUsd * 0.65;
  const a3 = a2 + snap.sellerBaseUsd * 0.45;
  const askSteps = [
    [midX + 8, botY],
    [midX + 8, yD(a1 * 0.48)],
    [midX + 52, yD(a1 * 0.48)],
    [midX + 52, yD(a1)],
    [midX + 108, yD(a1)],
    [midX + 108, yD(a2)],
    [midX + 168, yD(a2)],
    [midX + 168, yD(a3)],
    [rightX, yD(a3)],
  ];
  const askLine = askSteps.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const askArea = `${askLine} L${rightX},${botY} Z`;

  // 3-layer stack bar at bottom of depth chart
  const w1 = Math.round((snap.sellerBaseUsd / snap.totalDepthUsd) * 100);
  const w2 = Math.round((snap.exchangePoolUsd / snap.totalDepthUsd) * 100);
  const w3 = Math.max(0, 100 - w1 - w2);

  // Right Panel: Live MM Arbitrage Corridor (x: 520..742)
  const basisSign = snap.otcBasisBps >= 0 ? '+' : '';
  const arbColor = snap.arbTriggered ? 'var(--warn)' : 'var(--a2a-cyan)';

  return `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <span class="lk-stage-title">${esc(snap.name)} · ${isZh ? '三层真底池深度 & MM 搬砖走廊' : '3-Layer Pool Depth & MM Arb Corridor'}</span>
        <span class="lk-tag is-buy">✓ ${isZh ? `票方底池 ${fmtCompact(snap.sellerBaseUsd)} (≥$500K)` : `Seller Base ${fmtCompact(snap.sellerBaseUsd)}`}</span>
        <span class="lk-tag is-a2a">${isZh ? '二期架构演示' : 'Phase 2 Pool Demo'}</span>
      </div>
      <div class="lk-stress-ctrl">
        <button type="button" class="lk-mini-chip ${snap.arbTriggered ? 'is-warn' : ''}" data-lk-otc-shock="1">
          ${snap.arbTriggered ? (isZh ? '⚡ MM 正在用 AIUSD 拉平价差…' : '⚡ MM Arbitraging Spread…') : (isZh ? '模拟外部 OTC +45bps 偏离' : 'Sim OTC +45bps Shock')}
        </button>
      </div>
    </div>

    <div class="lk-svg-wrap">
      <svg class="lk-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="lkBidGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#10B981" stop-opacity="0.30"/>
            <stop offset="100%" stop-color="#10B981" stop-opacity="0.03"/>
          </linearGradient>
          <linearGradient id="lkAskGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.26"/>
            <stop offset="100%" stop-color="#38BDF8" stop-opacity="0.03"/>
          </linearGradient>
        </defs>

        <!-- Depth frame -->
        <line x1="${leftX}" y1="${botY}" x2="${rightX}" y2="${botY}" stroke="var(--line-default)"/>
        <line x1="${midX}" y1="${topY}" x2="${midX}" y2="${botY}" stroke="var(--line-strong)" stroke-dasharray="3 3"/>

        <path d="${bidArea}" fill="url(#lkBidGrad)"/>
        <path d="${bidLine}" fill="none" stroke="var(--buy-bright)" stroke-width="2"/>
        <path d="${askArea}" fill="url(#lkAskGrad)"/>
        <path d="${askLine}" fill="none" stroke="var(--a2a-cyan)" stroke-width="2"/>

        <!-- Mid price pill -->
        <rect x="${midX - 52}" y="${topY - 2}" width="104" height="22" rx="5" fill="var(--bg-elevated)" stroke="var(--line-strong)"/>
        <text x="${midX}" y="${topY + 13}" text-anchor="middle" fill="var(--ink-primary)" font-size="10.5" font-weight="800" font-family="var(--font-mono)">Spread ${snap.bidAskBps} bps</text>

        <!-- Depth Axis Labels -->
        <text x="${leftX}" y="${botY + 16}" fill="var(--buy-bright)" font-size="10" font-family="var(--font-mono)">Bid · $${snap.sellPrice.toFixed(2)}</text>
        <text x="${midX}" y="${botY + 16}" text-anchor="middle" fill="var(--ink-muted)" font-size="10" font-family="var(--font-mono)">Mid $${snap.midPrice.toFixed(2)}</text>
        <text x="${rightX}" y="${botY + 16}" text-anchor="end" fill="var(--a2a-cyan)" font-size="10" font-family="var(--font-mono)">Ask · $${snap.buyPrice.toFixed(2)}</text>

        <!-- Layer Callouts on Depth -->
        <text x="${leftX + 8}" y="${topY + 16}" fill="var(--buy-bright)" font-size="10" font-weight="700">${isZh ? `总池深度 ${fmtCompact(snap.totalDepthUsd)} AIUSD` : `Total Depth ${fmtCompact(snap.totalDepthUsd)}`}</text>
        <text x="${leftX + 8}" y="${topY + 32}" fill="var(--ink-muted)" font-size="9.5">${isZh ? `票方锁仓 ${w1}% · Loka ${w2}% · 三方 MM ${w3}%` : `Seller ${w1}% · Loka ${w2}% · 3P MM ${w3}%`}</text>

        <!-- Right Box: Live MM Arbitrage Corridor -->
        <rect x="520" y="20" width="222" height="226" rx="10" fill="var(--bg-elevated)" stroke="${snap.arbTriggered ? 'var(--warn-border)' : 'var(--line-default)'}"/>
        <text x="536" y="42" fill="var(--ink-primary)" font-size="11.5" font-weight="800">${isZh ? '第三方 MM · AIUSD 搬砖天平' : '3P MM · AIUSD Arb Monitor'}</text>
        <text x="536" y="57" fill="var(--ink-muted)" font-size="9.5">${isZh ? '站内外价差超过阈值自动套利拉平' : 'Auto-tightens spread against OTC'}</text>

        <!-- Node A: Loka Pool -->
        <rect x="536" y="72" width="190" height="44" rx="7" fill="var(--bg-void)" stroke="var(--buy-border)"/>
        <text x="546" y="89" fill="var(--ink-muted)" font-size="9.5">${isZh ? 'Loka 站内 Buy 报价' : 'Loka Pool Buy'}</text>
        <text x="546" y="107" fill="var(--buy-bright)" font-size="15" font-weight="800" font-family="var(--font-mono)">$${snap.buyPrice.toFixed(2)}</text>
        <text x="716" y="105" text-anchor="end" fill="var(--ink-secondary)" font-size="9.5" font-family="var(--font-mono)">AIUSD</text>

        <!-- Animated Arbitrage Arrow -->
        <line x1="631" y1="120" x2="631" y2="156" stroke="${arbColor}" stroke-width="2" stroke-dasharray="4 4" class="lk-flow-dash"/>
        <rect x="572" y="128" width="118" height="20" rx="10" fill="var(--bg-panel)" stroke="${arbColor}"/>
        <text x="631" y="141.5" text-anchor="middle" fill="${arbColor}" font-size="10" font-weight="800" font-family="var(--font-mono)">Basis ${basisSign}${snap.otcBasisBps} bps</text>

        <!-- Node B: External OTC -->
        <rect x="536" y="160" width="190" height="44" rx="7" fill="var(--bg-void)" stroke="${snap.arbTriggered ? 'var(--warn-border)' : 'var(--line-strong)'}"/>
        <text x="546" y="177" fill="var(--ink-muted)" font-size="9.5">${isZh ? '外部场外券商参考 (OTC)' : 'External OTC Benchmark'}</text>
        <text x="546" y="195" fill="${snap.arbTriggered ? 'var(--warn)' : 'var(--ink-primary)'}" font-size="15" font-weight="800" font-family="var(--font-mono)">$${snap.effOtcRef.toFixed(2)}</text>
        <text x="716" y="193" text-anchor="end" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">${snap.discountPct}</text>

        <text x="536" y="226" fill="${snap.arbTriggered ? 'var(--warn)' : 'var(--a2a)'}" font-size="10" font-weight="700">
          ${snap.arbTriggered ? (isZh ? '⚡ 触发 AIUSD 搬砖买盘 · 0.9s 内拉平' : '⚡ AIUSD Arb Bot Active · Re-pegging') : (isZh ? '● 价差健康 · 24/7 双边流动性在线' : '● Spread Tight · 24/7 Liquidity Live')}
        </text>
      </svg>
    </div>

    <div class="lk-chart-legend">
      <span><i class="lk-ldot" style="background:var(--buy)"></i>${isZh ? `票方自带底池 ${fmtCompact(snap.sellerBaseUsd)} (≥$500K 硬锁防假货)` : `Seller Pool ${fmtCompact(snap.sellerBaseUsd)}`}</span>
      <span><i class="lk-ldot" style="background:var(--a2a)"></i>${isZh ? `Loka 底池 ${fmtCompact(snap.exchangePoolUsd)}` : `Exchange Pool ${fmtCompact(snap.exchangePoolUsd)}`}</span>
      <span><i class="lk-ldot" style="background:var(--a2a-cyan)"></i>${isZh ? `三方 MM 搬砖 ${fmtCompact(snap.mmArbUsd)}` : `3P MM Arb ${fmtCompact(snap.mmArbUsd)}`}</span>
    </div>`;
}

/**
 * 3. AGENT VAULT BIG-DEAL AGGREGATION RING + PRIVACY TOPOLOGY + 4-STEP TRACK
 */
export function renderVaultChart(vault, state) {
  const isZh = state.lang === 'zh';
  const snap = computeVaultSnapshot(
    vault,
    state.vaultContributions[vault.id],
    state.vaultSimActivity[vault.id]
  );
  const W = 760;
  const H = 266;

  const r = 74;
  const circ = 2 * Math.PI * r;
  const baseRatio = clamp(vault.filledUsd / vault.targetUsd, 0, 1);
  const userRatio = clamp(snap.userUsd / vault.targetUsd, 0, 1 - baseRatio);
  const simRatio = clamp(snap.extraUsd / vault.targetUsd, 0, 1 - baseRatio - userRatio);

  const baseDash = (baseRatio * circ).toFixed(1);
  const userDash = (userRatio * circ).toFixed(1);
  const simDash = (simRatio * circ).toFixed(1);
  const userOffset = (-baseRatio * circ).toFixed(1);
  const simOffset = (-(baseRatio + userRatio) * circ).toFixed(1);

  // Orbit nodes around Vault Core (cx=505, cy=108)
  const coreX = 505;
  const coreY = 104;
  const nodes = [
    { a: -145, d: 118, type: 'tg', label: 'TG #JP-04' },
    { a: -100, d: 92, type: 'tg', label: 'TG #KR-12' },
    { a: -50, d: 112, type: 'oc', label: '0x9a..2e' },
    { a: -8, d: 132, type: 'oc', label: 'Codex MCP' },
    { a: 32, d: 116, type: 'tg', label: 'TG #SG-09' },
    { a: 78, d: 90, type: 'oc', label: 'Vault MM' },
    { a: 135, d: 114, type: 'tg', label: 'TG #KR-03' },
    { a: 175, d: 126, type: snap.userUsd > 0 ? 'you' : 'oc', label: snap.userUsd > 0 ? (isZh ? '你的分身' : 'Your Twin') : '0x4f..8b' },
  ];
  const topoSvg = nodes
    .map((n) => {
      const rad = (n.a * Math.PI) / 180;
      const nx = coreX + Math.cos(rad) * n.d;
      const ny = coreY + Math.sin(rad) * (n.d * 0.68);
      const col = n.type === 'you' ? '#34D399' : n.type === 'tg' ? '#38BDF8' : '#14B8A6';
      return `
        <line x1="${nx.toFixed(1)}" y1="${ny.toFixed(1)}" x2="${coreX}" y2="${coreY}" stroke="${col}" stroke-opacity="0.35" stroke-width="1.4" stroke-dasharray="4 4" class="lk-flow-dash"/>
        <circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="${n.type === 'you' ? 6 : 4.5}" fill="${col}"/>
        <text x="${nx.toFixed(1)}" y="${(ny - 9).toFixed(1)}" text-anchor="middle" fill="${col}" font-size="9.5" font-weight="700" font-family="var(--font-mono)">${esc(n.label)}</text>`;
    })
    .join('');

  const steps = isZh
    ? ['① 隐身档案匹配', '② 双分身模拟锁价', `③ Agent 聚合 ${snap.progressPct}%`, snap.readyToSettle ? '④ 满额待交割 ✓' : '④ 托管自动清算']
    : ['① Secret Gist', '② Twin Price Lock', `③ Agent Fill ${snap.progressPct}%`, snap.readyToSettle ? '④ Ready to Settle ✓' : '④ Escrow Settlement'];
  const activeStep = snap.readyToSettle ? 3 : 2;

  return `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <span class="lk-stage-title">${esc(isZh ? snap.nameZh : snap.nameEn)}</span>
        <span class="lk-tag is-a2a">🔒 ${isZh ? `盲态哈希 ${snap.blindHash}` : `Blind ${snap.blindHash}`}</span>
        <span class="lk-tag is-buy">${snap.totalAgents} Agents (TG ${snap.tgAgents} · ${isZh ? '链上' : 'On-Chain'} ${snap.onchainAgents})</span>
      </div>
      <div class="lk-stress-ctrl">
        <button type="button" class="lk-mini-chip" data-lk-vault-pulse="1">${isZh ? '+ 模拟 Agent 实时跟单' : '+ Sim Agent Fill'}</button>
      </div>
    </div>

    <div class="lk-svg-wrap">
      <svg class="lk-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
        <!-- Left Radial Ring -->
        <g transform="translate(152,106)">
          <circle r="${r}" fill="none" stroke="var(--line-default)" stroke-width="14"/>
          <circle r="${r}" fill="none" stroke="#0D9488" stroke-width="14" stroke-dasharray="${baseDash} ${circ.toFixed(1)}" transform="rotate(-90)" stroke-linecap="butt"/>
          ${
            snap.userUsd > 0
              ? `<circle r="${r}" fill="none" stroke="#34D399" stroke-width="14" stroke-dasharray="${userDash} ${circ.toFixed(1)}" stroke-dashoffset="${userOffset}" transform="rotate(-90)"/>`
              : ''
          }
          ${
            snap.extraUsd > 0
              ? `<circle r="${r}" fill="none" stroke="#38BDF8" stroke-width="14" stroke-dasharray="${simDash} ${circ.toFixed(1)}" stroke-dashoffset="${simOffset}" transform="rotate(-90)"/>`
              : ''
          }
          <text y="-6" text-anchor="middle" fill="var(--ink-primary)" font-size="24" font-weight="800" font-family="var(--font-mono)">${snap.progressPct}%</text>
          <text y="14" text-anchor="middle" fill="var(--buy-bright)" font-size="11.5" font-weight="700" font-family="var(--font-mono)">${fmtCompact(snap.filledUsd)} / ${fmtCompact(snap.targetUsd)}</text>
          <text y="31" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">${isZh ? `剩余 ${fmtCompact(snap.remainingUsd)}` : `Left ${fmtCompact(snap.remainingUsd)}`}</text>
        </g>

        <!-- Right Agent Swarm Topology -->
        ${topoSvg}
        <g transform="translate(${coreX},${coreY})">
          <polygon points="0,-28 25,-14 25,14 0,28 -25,14 -25,-14" fill="var(--bg-elevated)" stroke="var(--buy-bright)" stroke-width="2"/>
          <text y="-2" text-anchor="middle" fill="var(--buy-bright)" font-size="10.5" font-weight="800">VAULT</text>
          <text y="11" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5" font-family="var(--font-mono)">${esc(snap.estReturnPct)}</text>
        </g>

        <!-- Bottom 4-Step Private Deal Track -->
        <line x1="68" y1="226" x2="692" y2="226" stroke="var(--line-default)" stroke-width="2"/>
        <line x1="68" y1="226" x2="${68 + (activeStep / 3) * 624}" y2="226" stroke="var(--buy-bright)" stroke-width="2"/>
        ${steps
          .map((lbl, idx) => {
            const sx = 68 + (idx / 3) * 624;
            const done = idx < activeStep;
            const curr = idx === activeStep;
            return `
              <circle cx="${sx}" cy="226" r="${curr ? 7 : 5}" fill="${done || curr ? 'var(--buy-bright)' : 'var(--bg-elevated)'}" stroke="${done || curr ? 'var(--buy-bright)' : 'var(--line-strong)'}" stroke-width="2"/>
              <text x="${sx}" y="249" text-anchor="middle" fill="${curr ? 'var(--buy-bright)' : done ? 'var(--ink-secondary)' : 'var(--ink-muted)'}" font-size="10.5" font-weight="${curr ? '800' : '600'}">${esc(lbl)}</text>`;
          })
          .join('')}
      </svg>
    </div>

    <div class="lk-chart-legend">
      <span><i class="lk-ldot" style="background:#0D9488"></i>${isZh ? '初始聚合资金' : 'Base Pool'}</span>
      <span><i class="lk-ldot" style="background:#38BDF8"></i>${isZh ? `Telegram Agent (${snap.tgAgents})` : `TG Agents (${snap.tgAgents})`}</span>
      <span><i class="lk-ldot" style="background:#34D399"></i>${isZh ? '你的跟投份额 · 成交前隐匿双方身份' : 'Your Allocation · Identities Masked'}</span>
    </div>`;
}

/**
 * 4. AIUSD-MCP LIVE CONSOLE + JP/KR LOCAL NODE 40%-50% YIELD CURVE
 */
export function renderMcpAndNodeStage(node, state) {
  const isZh = state.lang === 'zh';
  const calc = computeNodeYield(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct);

  // Build SVG for 40% / 45% / 50% monthly node yield across $1M..$20M
  const W = 380;
  const H = 205;
  const padL = 46;
  const padR = 16;
  const topY = 18;
  const botY = 172;
  const maxY = computeNodeYield(20_000_000, state.nodeFeeRateModel, 50).monthlyNodePayout;

  const xV = (v) => padL + ((v - 1_000_000) / 19_000_000) * (W - padL - padR);
  const yP = (p) => botY - (p / Math.max(1, maxY)) * (botY - topY);

  const lineFor = (tier) => {
    const p1 = computeNodeYield(1_000_000, state.nodeFeeRateModel, tier).monthlyNodePayout;
    const p2 = computeNodeYield(20_000_000, state.nodeFeeRateModel, tier).monthlyNodePayout;
    return `M${xV(1_000_000).toFixed(1)},${yP(p1).toFixed(1)} L${xV(20_000_000).toFixed(1)},${yP(p2).toFixed(1)}`;
  };

  const curX = xV(calc.volumeUsd);
  const curY = yP(calc.monthlyNodePayout);

  const logsHtml = state.mcpLogs.length
    ? state.mcpLogs
        .slice(0, 4)
        .map(
          (log) => `
          <div class="lk-term-entry">
            <div class="lk-term-meta">
              <span class="lk-term-fn">${esc(log.tool)}</span>
              <span class="num">${esc(log.ts)} · ${log.latencyMs}ms · <b style="color:var(--buy-bright)">200 OK</b></span>
            </div>
            <pre class="lk-term-json">${esc(JSON.stringify(log.response, null, 2))}</pre>
          </div>`
        )
        .join('')
    : `<div class="lk-term-empty">${isZh ? '点击上方任意 MCP 工具，实时查看 JSON-RPC 2.0 返回并可同步写入演示持仓。' : 'Click any MCP tool above to execute live JSON-RPC 2.0 calls.'}</div>`;

  return `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <span class="lk-stage-title">${isZh ? 'AIUSD-MCP 实时控制台 & 本地节点收益曲线' : 'AIUSD-MCP Live Console & Node Yield Curve'}</span>
        <span class="lk-tag is-a2a">${isZh ? '适配：分身 · Codex · Telegram' : 'Twin · Codex · Telegram'}</span>
      </div>
      <div class="lk-stress-ctrl">
        <label class="lk-inline-toggle">
          <input type="checkbox" id="lkMcpSyncPos" ${state.mcpSyncToPortfolio ? 'checked' : ''}/>
          <span>${isZh ? '下单同步进持仓' : 'Sync to Portfolio'}</span>
        </label>
        <button type="button" class="lk-mini-chip" data-lk-copy-mcp="1">${isZh ? '复制 mcp.json' : 'Copy mcp.json'}</button>
      </div>
    </div>

    <div class="lk-mcp-split">
      <!-- Left: Live MCP JSON-RPC Console -->
      <div class="lk-mcp-console">
        <div class="lk-mcp-btns">
          <button type="button" class="lk-mcp-btn" data-lk-mcp="aiusd_balance">aiusd_balance()</button>
          <button type="button" class="lk-mcp-btn" data-lk-mcp="aiusd_quote">aiusd_quote()</button>
          <button type="button" class="lk-mcp-btn is-hi" data-lk-mcp="aiusd_trade">aiusd_trade()</button>
          <button type="button" class="lk-mcp-btn" data-lk-mcp="aiusd_settle">aiusd_settle()</button>
        </div>
        <div class="lk-term-body" id="lkMcpTermBody">${logsHtml}</div>
      </div>

      <!-- Right: Node 40%/45%/50% Yield Curve -->
      <div class="lk-node-chart-box">
        <div class="lk-node-chart-head">
          <span>${esc(isZh ? node.nameZh : node.nameEn)}</span>
          <div class="lk-fee-switch">
            <button type="button" class="lk-mini-chip ${state.nodeFeeRateModel === 'blended' ? 'is-active' : ''}" data-lk-feemodel="blended">1.2% ${isZh ? '池费' : 'Pool'}</button>
            <button type="button" class="lk-mini-chip ${state.nodeFeeRateModel === 'debt_desk' ? 'is-active' : ''}" data-lk-feemodel="debt_desk">3.0% ${isZh ? '债台' : 'Desk'}</button>
          </div>
        </div>
        <svg class="lk-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
          ${[0.25, 0.5, 0.75, 1]
            .map((f) => {
              const y = yP(maxY * f);
              return `
                <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--line-subtle)"/>
                <text x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="9" font-family="var(--font-mono)">${fmtCompact(maxY * f)}</text>`;
            })
            .join('')}
          ${[1, 5, 10, 15, 20]
            .map((m) => `<text x="${xV(m * 1_000_000).toFixed(1)}" y="${botY + 14}" text-anchor="middle" fill="var(--ink-muted)" font-size="9" font-family="var(--font-mono)">$${m}M</text>`)
            .join('')}

          <path d="${lineFor(40)}" fill="none" stroke="var(--ink-muted)" stroke-width="${calc.tierPct === 40 ? 2.4 : 1.3}" stroke-dasharray="4 3"/>
          <path d="${lineFor(45)}" fill="none" stroke="var(--a2a)" stroke-width="${calc.tierPct === 45 ? 2.4 : 1.5}"/>
          <path d="${lineFor(50)}" fill="none" stroke="var(--buy-bright)" stroke-width="${calc.tierPct === 50 ? 2.6 : 1.6}"/>

          <line x1="${curX.toFixed(1)}" y1="${topY}" x2="${curX.toFixed(1)}" y2="${botY}" stroke="var(--buy-border)" stroke-dasharray="3 3"/>
          <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="5" fill="var(--buy-bright)" stroke="var(--bg-void)" stroke-width="1.8"/>
          <rect x="${clamp(curX - 66, padL + 2, W - 138).toFixed(1)}" y="${clamp(curY - 28, 4, botY - 34).toFixed(1)}" width="132" height="22" rx="5" fill="var(--bg-elevated)" stroke="var(--buy-border)"/>
          <text x="${clamp(curX, padL + 68, W - 72).toFixed(1)}" y="${(clamp(curY - 28, 4, botY - 34) + 14.5).toFixed(1)}" text-anchor="middle" fill="var(--buy-bright)" font-size="10.5" font-weight="800" font-family="var(--font-mono)">${fmtUsd(calc.monthlyNodePayout)}/mo (${calc.tierPct}%)</text>
        </svg>
        <div class="lk-node-chart-foot">
          <span>${isZh ? '40% / 45% / 50% 协议费激励档位' : '40% / 45% / 50% Protocol Fee Incentive'}</span>
          <b style="color:var(--buy-bright)">${isZh ? 'Gas $0.00 全额补贴' : '100% Gas Rebated'}</b>
        </div>
      </div>
    </div>`;
}
