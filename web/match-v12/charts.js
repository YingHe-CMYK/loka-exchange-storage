// Loka V12 — Pure CSS-Variableized SVG & Hybrid Visualization Engine
// WCAG AA/AAA calibrated for BOTH Obsidian Dark and Crisp Slate Light themes

import {
  PREIPO_POOLS,
  buildPreipoOrderbook,
  clamp,
  computeNodeYieldBreakdown,
  computePoolPricing,
  computeVaultSnapshot,
  computeWaterfallScenarios,
  esc,
  fmtCompact,
  fmtSignedUsd,
  fmtUsd,
} from './data.js';
import { getMcpClientSnippet } from './copilot.js';

export const AMM_SVG_GEOM = Object.freeze({
  W: 760,
  H: 310,
  padL: 52,
  padR: 24,
  topY: 18,
  curveBotY: 172,
  maxT: 26,
  minP: 0.62,
  maxP: 1.00,
});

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
  const stroke = positive ? 'var(--chart-buy-stroke)' : 'var(--chart-sell-stroke)';
  return `<svg class="lk-spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="${coords}"/></svg>`;
}

export function highlightJson(obj) {
  const raw = esc(JSON.stringify(obj, null, 2));
  return raw
    .replace(/(&quot;[^&]+&quot;)(\s*:)/g, '<span class="tok-key">$1</span>$2')
    .replace(/:\s*(&quot;[^&]*&quot;)/g, ': <span class="tok-str">$1</span>')
    .replace(/:\s*(-?\d+(?:\.\d+)?)/g, ': <span class="tok-num">$1</span>')
    .replace(/:\s*(true|false|null)\b/g, ': <span class="tok-bool">$1</span>');
}

/* ============================================================
 * 1. AMM CASHFLOW STAGE (Curve View <-> 20% First-Loss Waterfall)
 * ============================================================ */

export function renderAmmCurveSvgOnly(company, state) {
  const isZh = state.lang === 'zh';
  const pr = computePoolPricing(company, state.stressRatio);
  const { W, H, padL, padR, topY, curveBotY, maxT, minP, maxP } = AMM_SVG_GEOM;
  const xOf = (t) => padL + (clamp(t, 0, maxT) / maxT) * (W - padL - padR);
  const yOf = (p) => curveBotY - ((clamp(p, minP, maxP) - minP) / (maxP - minP)) * (curveBotY - topY);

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
  const spreadArea = `${buyLine} ${sellPts.slice().reverse().map((p) => `L${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')} Z`;
  const buyFill = `${buyLine} L${xOf(maxT).toFixed(1)},${curveBotY} L${xOf(0).toFixed(1)},${curveBotY} Z`;

  const curX = xOf(pr.t);
  const curBuyY = yOf(pr.buyRate);
  const curSellY = yOf(pr.sellRate);
  const baseX = xOf(pr.baseT);
  const baseBuyY = yOf(pr.baseBuyRate);
  const isStressed = Math.abs(pr.ratio - 1.0) >= 0.02;

  // Dynamic risk pause band aligned to actual company pauseTThreshold (ratio <= 0.60)
  const riskStartX = xOf(Math.min(maxT - 3, pr.pauseTThreshold));
  const riskZoneSvg =
    pr.riskState === 'AI_RISK_PAUSE'
      ? `<rect x="${riskStartX.toFixed(1)}" y="${topY}" width="${Math.max(40, xOf(maxT) - riskStartX).toFixed(1)}" height="${curveBotY - topY}" fill="var(--chart-risk-band)"/>
         <text x="${(riskStartX + 8).toFixed(1)}" y="${topY + 14}" fill="var(--warn)" font-size="10.5" font-weight="700">${isZh ? '⚠ AI 异常保护带 · 实盘自动停盘防挤兑' : '⚠ AI Risk Pause Band · Auto-Halt'}</text>`
      : '';

  // Active Twin Limit horizontal lines for current asset
  const activeLimits = (state.openOrders || []).filter(
    (o) => (o.status === 'OPEN' || o.status === 'PAUSED_RISK') && o.assetId === company.domain
  );
  const limitLinesSvg = activeLimits
    .map((o) => {
      const rate = o.triggerPer1000 / 1000;
      const ly = yOf(rate);
      const col = o.status === 'PAUSED_RISK' ? 'var(--warn)' : o.side === 'buy' ? 'var(--chart-verify)' : 'var(--sell-bright)';
      const opSym = o.triggerOp === 'LTE' ? '≤' : '≥';
      const lbl = o.side === 'buy'
        ? `${isZh ? '分身 Buy' : 'Twin Buy'} ≤ $${o.triggerPer1000}`
        : `${isZh ? '分身 Sell' : 'Twin Sell'} ${opSym} $${o.triggerPer1000}`;
      return `
        <line x1="${padL}" y1="${ly.toFixed(1)}" x2="${W - padR}" y2="${ly.toFixed(1)}" stroke="${col}" stroke-width="1.3" stroke-dasharray="4 3"/>
        <rect x="${padL + 6}" y="${(ly - 15).toFixed(1)}" width="120" height="16" rx="4" fill="var(--bg-elevated)" stroke="${col}"/>
        <text x="${padL + 12}" y="${(ly - 4).toFixed(1)}" fill="${col}" font-size="10" font-weight="700" font-family="var(--font-mono)">${esc(lbl)}</text>`;
    })
    .join('');

  // Optional custom verifier pin
  let calcOverlaySvg = '';
  if (state.calcOverlayEnabled) {
    const cT = Number((Math.max(1000, state.calcU) / Math.max(500, state.calcM)).toFixed(1));
    const cP = Math.pow(clamp(state.calcQ, 0.90, 0.999), cT);
    const cx = xOf(cT);
    const cy = yOf(cP);
    calcOverlaySvg = `
      <g>
        <polygon points="${cx},${cy - 6} ${cx + 6},${cy} ${cx},${cy + 6} ${cx - 6},${cy}" fill="var(--chart-verify)" stroke="var(--bg-void)" stroke-width="1.5"/>
        <text x="${clamp(cx + 10, 60, W - 135)}" y="${clamp(cy - 6, 30, 165)}" fill="var(--chart-verify)" font-size="10.5" font-weight="700" font-family="var(--font-mono)">Verify $${Math.round(cP * 1000)} (${cT}m)</text>
      </g>`;
  }

  // 12-Month Expected Cashflow Bars
  const barTop = 222;
  const barBot = 284;
  const barH = barBot - barTop;
  const maxBarM = Math.max(1000, Math.round(pr.rawRev30d * 1.5 * 0.10));
  const slotW = (W - padL - padR) / 12;
  const barsSvg = Array.from({ length: 12 }, (_, idx) => {
    const mo = idx + 1;
    const hPx = Math.max(5, (pr.m / maxBarM) * barH);
    const bx = padL + idx * slotW + 5;
    const bw = Math.max(8, slotW - 10);
    const by = barBot - hPx;
    const paidBack = mo > Math.ceil(pr.t);
    const fill = pr.riskState === 'AI_RISK_PAUSE'
      ? 'var(--chart-bar-warn)'
      : paidBack
        ? 'var(--chart-bar-post)'
        : 'var(--chart-bar-active)';
    return `
      <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${hPx.toFixed(1)}" rx="3" fill="${fill}"><title>M${mo}: ${fmtUsd(pr.m)}</title></rect>
      <text x="${(bx + bw / 2).toFixed(1)}" y="${barBot + 15}" text-anchor="middle" fill="var(--ink-muted)" font-size="10.5" font-family="var(--font-mono)">M${mo}</text>`;
  }).join('');

  const yTicks = [1.0, 0.9, 0.8, 0.7, 0.62];
  const xTicks = [0, 6, 12, 18, 24];
  const calloutW = 164;
  const labelSideX = curX > W - calloutW - 30 ? curX - calloutW - 12 : curX + 12;
  const labelY = clamp(curBuyY - 22, topY + 2, curveBotY - 46);

  return `
    <svg id="lkAmmSvg" class="lk-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="lkBuyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--buy)" style="stop-opacity:var(--chart-buy-grad-op)"/>
          <stop offset="100%" stop-color="var(--buy)" stop-opacity="0.01"/>
        </linearGradient>
      </defs>

      ${riskZoneSvg}

      ${yTicks
        .map((p) => {
          const y = yOf(p);
          const isCap = p === 0.9;
          const isBase = p === 0.62;
          return `
            <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${isCap ? 'var(--chart-cap-line)' : isBase ? 'var(--line-default)' : 'var(--chart-grid)'}" ${isCap ? 'stroke-dasharray="4 4"' : ''}/>
            ${isBase ? '' : `<text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${isCap ? 'var(--chart-sell-stroke)' : 'var(--ink-muted)'}" font-size="10.5" font-family="var(--font-mono)">$${Math.round(p * 1000)}</text>`}`;
        })
        .join('')}

      ${xTicks
        .map((t) => {
          const x = xOf(t);
          return `
            <line x1="${x.toFixed(1)}" y1="${topY}" x2="${x.toFixed(1)}" y2="${curveBotY}" stroke="var(--chart-grid)"/>
            <text x="${x.toFixed(1)}" y="${curveBotY + 15}" text-anchor="middle" fill="var(--ink-muted)" font-size="10.5" font-family="var(--font-mono)">${t}m</text>`;
        })
        .join('')}

      <path d="${buyFill}" fill="url(#lkBuyGrad)"/>
      <path d="${spreadArea}" fill="var(--chart-spread-area)"/>
      <path d="${buyLine}" fill="none" stroke="var(--chart-buy-stroke)" stroke-width="2.3" stroke-linecap="round"/>
      <path d="${sellLine}" fill="none" stroke="var(--chart-sell-stroke)" stroke-width="1.8" stroke-dasharray="5 3.5" stroke-linecap="round"/>

      ${
        isStressed
          ? `<line x1="${baseX.toFixed(1)}" y1="${baseBuyY.toFixed(1)}" x2="${curX.toFixed(1)}" y2="${curBuyY.toFixed(1)}" stroke="var(--warn)" stroke-width="1.4" stroke-dasharray="3 3"/>
             <circle cx="${baseX.toFixed(1)}" cy="${baseBuyY.toFixed(1)}" r="4.5" fill="var(--bg-void)" stroke="var(--ink-muted)" stroke-width="1.6"/>
             <text x="${baseX.toFixed(1)}" y="${(baseBuyY - 9).toFixed(1)}" text-anchor="middle" fill="var(--ink-muted)" font-size="10.5" font-family="var(--font-mono)">100% (${pr.baseT}m)</text>`
          : ''
      }

      <g id="lkLimitLinesGroup" pointer-events="none">${limitLinesSvg}</g>

      <line x1="${curX.toFixed(1)}" y1="${curBuyY.toFixed(1)}" x2="${curX.toFixed(1)}" y2="${curveBotY}" stroke="var(--buy-border)" stroke-dasharray="2 3"/>
      <circle cx="${curX.toFixed(1)}" cy="${curBuyY.toFixed(1)}" r="9" fill="var(--buy-soft)"/>
      <circle cx="${curX.toFixed(1)}" cy="${curBuyY.toFixed(1)}" r="4.8" fill="var(--chart-buy-stroke)" stroke="var(--bg-void)" stroke-width="1.8"/>
      <circle cx="${curX.toFixed(1)}" cy="${curSellY.toFixed(1)}" r="4" fill="var(--chart-sell-stroke)" stroke="var(--bg-void)" stroke-width="1.5"/>

      <rect x="${labelSideX.toFixed(1)}" y="${labelY.toFixed(1)}" width="${calloutW}" height="42" rx="6" fill="var(--bg-elevated)" stroke="var(--buy-border)"/>
      <text x="${(labelSideX + 9).toFixed(1)}" y="${(labelY + 16).toFixed(1)}" fill="var(--chart-buy-stroke)" font-size="11" font-weight="800" font-family="var(--font-mono)">Buy ${fmtUsd(pr.buyPer1000)} (+${pr.yieldPct}%)</text>
      <text x="${(labelSideX + 9).toFixed(1)}" y="${(labelY + 33).toFixed(1)}" fill="var(--chart-sell-stroke)" font-size="10.5" font-weight="700" font-family="var(--font-mono)">Sell ${fmtUsd(pr.sellPer1000)} · ${pr.t}m</text>

      ${calcOverlaySvg}

      <!-- Permanent Zero-Rebuild Crosshair Layer -->
      <g id="lkCrosshairGroup" pointer-events="none" visibility="hidden">
        <line id="lkChLine" x1="0" y1="${topY}" x2="0" y2="${curveBotY}" stroke="var(--line-strong)" stroke-dasharray="3 3"/>
        <circle id="lkChBuyDot" cx="0" cy="0" r="4" fill="var(--chart-buy-stroke)" stroke="var(--bg-void)" stroke-width="1.5"/>
        <circle id="lkChSellDot" cx="0" cy="0" r="3.5" fill="var(--chart-sell-stroke)" stroke="var(--bg-void)" stroke-width="1.5"/>
        <rect id="lkChTipBg" x="0" y="${topY + 4}" width="160" height="44" rx="6" fill="var(--bg-elevated)" stroke="var(--line-strong)"/>
        <text id="lkChTipT" x="0" y="${topY + 19}" fill="var(--ink-secondary)" font-size="10.5" font-family="var(--font-mono)"></text>
        <text id="lkChTipVal" x="0" y="${topY + 36}" fill="var(--chart-buy-stroke)" font-size="11" font-weight="700" font-family="var(--font-mono)"></text>
      </g>

      <text x="${padL}" y="${barTop - 9}" fill="var(--ink-muted)" font-size="10.5" font-weight="600">${isZh ? `未来 12 个月 10% 抽成回款（月均 ${fmtUsd(pr.m)} · 淡绿为回本后缓冲期）` : `12-Month 10% Revenue Sweep (${fmtUsd(pr.m)}/mo)`}</text>
      <line x1="${padL}" y1="${barBot}" x2="${W - padR}" y2="${barBot}" stroke="var(--line-default)"/>
      ${barsSvg}
    </svg>`;
}

export function renderAmmWaterfallSvgOnly(company, state) {
  const isZh = state.lang === 'zh';
  const wf = computeWaterfallScenarios(company, state.stressRatio, state.faceValue);
  const W = 760;
  const H = 310;
  const padL = 56;
  const padR = 26;
  const topY = 26;
  const botY = 194;
  const maxVal = wf.F * 1.08;
  const yOf = (v) => botY - (clamp(v, 0, maxVal) / maxVal) * (botY - topY);

  const cols = wf.rows;
  const slotW = (W - padL - padR) / cols.length;
  const barW = Math.min(82, slotW - 34);

  const barsHtml = cols
    .map((r, i) => {
      const cx = padL + slotW * (i + 0.5);
      const bx = cx - barW / 2;
      const gTop = yOf(r.grossCollected);
      const gH = Math.max(0, botY - gTop);
      const shieldTop = yOf(r.grossCollected + r.lokaAbsorbed);
      const shieldH = Math.max(0, gTop - shieldTop);
      const lossTop = yOf(wf.C);
      const lossH = r.buyerPrincipalLoss > 0 ? Math.max(0, shieldTop - lossTop) : 0;

      const isActiveCol = Math.abs(r.dropPct - wf.liveRow.dropPct) <= 5;
      const netColor = r.netWithLoka >= 0 ? 'var(--chart-buy-stroke)' : 'var(--chart-sell-stroke)';
      return `
        <g>
          ${isActiveCol ? `<rect x="${(bx - 7).toFixed(1)}" y="${topY - 6}" width="${(barW + 14).toFixed(1)}" height="${botY - topY + 34}" rx="8" fill="var(--a2a-soft)" stroke="var(--a2a-border)"/>` : ''}
          <!-- Ghost bar showing loss without Loka 20% first-loss -->
          ${r.principalSavedByLoka > 0 ? `<rect x="${bx.toFixed(1)}" y="${lossTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0, gTop - lossTop).toFixed(1)}" fill="none" stroke="var(--chart-sell-stroke)" stroke-opacity="0.35" stroke-dasharray="3 3" rx="3"/>` : ''}
          <!-- Actual Cashflow Collected -->
          <rect x="${bx.toFixed(1)}" y="${gTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${gH.toFixed(1)}" fill="var(--chart-bar-active)" rx="3"/>
          <!-- Loka 20% First-Loss Shield Payout -->
          ${shieldH > 0 ? `<rect x="${bx.toFixed(1)}" y="${shieldTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${shieldH.toFixed(1)}" fill="var(--vault-base)" stroke="var(--chart-buy-stroke)" stroke-width="1" rx="2"/>` : ''}
          <!-- Residual Buyer Principal Loss (only beyond breakeven) -->
          ${lossH > 0 ? `<rect x="${bx.toFixed(1)}" y="${lossTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${lossH.toFixed(1)}" fill="var(--sell-soft)" stroke="var(--chart-sell-stroke)" stroke-width="1" rx="2"/>` : ''}

          <text x="${cx.toFixed(1)}" y="${(Math.min(shieldTop, lossTop) - 7).toFixed(1)}" text-anchor="middle" fill="${netColor}" font-size="11" font-weight="800" font-family="var(--font-mono)">${fmtSignedUsd(r.netWithLoka)} (${r.roiWithLokaPct > 0 ? '+' : ''}${r.roiWithLokaPct}%)</text>
          <text x="${cx.toFixed(1)}" y="${botY + 15}" text-anchor="middle" fill="var(--ink-primary)" font-size="11" font-weight="700">${esc(isZh ? r.labelZh : r.labelEn)}</text>
          <text x="${cx.toFixed(1)}" y="${botY + 28}" text-anchor="middle" fill="var(--ink-muted)" font-size="10" font-family="var(--font-mono)">${r.lokaAbsorbed > 0 ? (isZh ? `首损垫付 ${fmtUsd(r.lokaAbsorbed)}` : `Shield ${fmtUsd(r.lokaAbsorbed)}`) : (isZh ? `首损满仓 ${fmtUsd(wf.lokaReserve)}` : `Shield Full ${fmtUsd(wf.lokaReserve)}`)}</text>
        </g>`;
    })
    .join('');

  // Breakeven Cushion Ruler (y: 244..294)
  const rLeft = padL;
  const rRight = W - padR;
  const rW = rRight - rLeft;
  const rxOf = (drop) => rLeft + (clamp(drop, 0, 50) / 50) * rW;
  const noShieldX = rxOf(wf.noShieldBreakevenDropPct);
  const shieldX = rxOf(wf.breakevenDropPct);
  const pauseX = rxOf(40);
  const liveX = rxOf(wf.liveRow.dropPct);

  const yF = yOf(wf.F);
  const yC = yOf(wf.C);
  const yCLbl = Math.max(yF + 13, yC + 3.5);
  const pauseLblY = Math.abs(shieldX - pauseX) < 82 ? 293 : 278;

  return `
    <svg class="lk-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      <!-- Reference Lines: Face Value & Principal Cost -->
      <line x1="${padL}" y1="${yF.toFixed(1)}" x2="${W - padR}" y2="${yF.toFixed(1)}" stroke="var(--chart-grid-major)" stroke-dasharray="4 4"/>
      <text x="${padL - 6}" y="${(yF + 3.5).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="10" font-family="var(--font-mono)">${fmtUsd(wf.F)}</text>

      <line x1="${padL}" y1="${yC.toFixed(1)}" x2="${W - padR}" y2="${yC.toFixed(1)}" stroke="var(--ink-primary)" stroke-opacity="0.55" stroke-width="1.3"/>
      <text x="${padL - 6}" y="${yCLbl.toFixed(1)}" text-anchor="end" fill="var(--ink-primary)" font-size="10" font-weight="700" font-family="var(--font-mono)">${fmtUsd(wf.C)}</text>

      <line x1="${padL}" y1="${botY}" x2="${W - padR}" y2="${botY}" stroke="var(--line-default)"/>
      ${barsHtml}

      <!-- Principal Safety Cushion Ruler -->
      <text x="${rLeft}" y="242" fill="var(--ink-secondary)" font-size="10.5" font-weight="700">${isZh ? `本金零亏损安全垫：无保护 -${wf.noShieldBreakevenDropPct}% → 叠加 Loka 20% 首损直提至 -${wf.breakevenDropPct}%` : `Zero-Principal-Loss Cushion: -${wf.noShieldBreakevenDropPct}% → -${wf.breakevenDropPct}% with Loka 20% Shield`}</text>
      <rect x="${rLeft}" y="252" width="${rW}" height="10" rx="5" fill="var(--line-default)"/>
      <rect x="${rLeft}" y="252" width="${Math.max(4, noShieldX - rLeft).toFixed(1)}" height="10" rx="5" fill="var(--buy)"/>
      <rect x="${noShieldX.toFixed(1)}" y="252" width="${Math.max(4, shieldX - noShieldX).toFixed(1)}" height="10" fill="var(--a2a-cyan)"/>
      <rect x="${pauseX.toFixed(1)}" y="252" width="${Math.max(4, rRight - pauseX).toFixed(1)}" height="10" rx="5" fill="var(--warn-soft)" stroke="var(--warn-border)"/>

      <!-- Live Slider Triangle Indicator -->
      <polygon points="${liveX.toFixed(1)},248 ${(liveX - 5).toFixed(1)},240 ${(liveX + 5).toFixed(1)},240" fill="var(--warn)"/>
      <text x="${rLeft}" y="278" fill="var(--ink-muted)" font-size="10" font-family="var(--font-mono)">0%</text>
      <text x="${noShieldX.toFixed(1)}" y="278" text-anchor="middle" fill="var(--chart-buy-stroke)" font-size="10" font-family="var(--font-mono)">-${wf.noShieldBreakevenDropPct}%</text>
      <text x="${shieldX.toFixed(1)}" y="278" text-anchor="middle" fill="var(--a2a-cyan)" font-size="10.5" font-weight="800" font-family="var(--font-mono)">-${wf.breakevenDropPct}% ${isZh ? '安全线' : 'Safe'}</text>
      <text x="${pauseX.toFixed(1)}" y="${pauseLblY}" text-anchor="middle" fill="var(--warn)" font-size="10" font-family="var(--font-mono)">-40% ${isZh ? 'AI停盘' : 'AI Halt'}</text>
      <text x="${rRight}" y="278" text-anchor="end" fill="var(--ink-muted)" font-size="10" font-family="var(--font-mono)">-50%</text>
    </svg>`;
}

export function renderAmmStage(company, state) {
  const isZh = state.lang === 'zh';
  const pr = computePoolPricing(company, state.stressRatio);
  const pctDisplay = Math.round(pr.ratio * 100);
  const statusPill =
    pr.riskState === 'AI_RISK_PAUSE'
      ? `<span class="lk-tag is-warn" id="lkAmmStatusPill">⚠ ${isZh ? 'AI 异常保护触发' : 'AI Risk Pause'}</span>`
      : pr.riskState === 'WATCH'
        ? `<span class="lk-tag is-warn" id="lkAmmStatusPill">${isZh ? '折价扩大 · 监控中' : 'Watch · Wider Discount'}</span>`
        : `<span class="lk-tag is-buy" id="lkAmmStatusPill">● ${isZh ? 'AI 监控正常' : 'AI Watch Normal'}</span>`;

  return `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <div class="lk-view-seg">
          <button type="button" class="lk-vseg-btn ${state.ammChartView === 'curve' ? 'is-active' : ''}" data-lk-ammview="curve">${isZh ? 'P = qᵗ 定价曲线' : 'P = qᵗ Curve'}</button>
          <button type="button" class="lk-vseg-btn ${state.ammChartView === 'waterfall' ? 'is-active' : ''}" data-lk-ammview="waterfall">${isZh ? '20% 首损瀑布' : '20% Shield Waterfall'}</button>
        </div>
        <span class="lk-formula-pill num" id="lkAmmFormulaPill" title="${isZh ? 't 越长折扣越大，仅由真实月收决定' : 'Longer payback t = deeper discount'}">P = ${pr.q}^${pr.t} = ${pr.buyRate.toFixed(3)}</span>
        ${statusPill}
      </div>
      <div class="lk-stress-ctrl">
        <span class="lk-stress-lbl">${isZh ? '营收压力' : 'Stress'}</span>
        <button type="button" class="lk-mini-chip ${pctDisplay === 50 ? 'is-warn' : ''}" data-lk-stress="0.5">-50%</button>
        <input id="lkStressSlider" class="lk-range-sm" style="--pct:${pctDisplay - 50}%" type="range" min="50" max="150" step="1" value="${pctDisplay}" aria-label="Revenue Stress Ratio"/>
        <button type="button" class="lk-mini-chip ${pctDisplay === 100 ? 'is-active' : ''}" data-lk-stress="1.0">100%</button>
        <button type="button" class="lk-mini-chip ${pctDisplay === 150 ? 'is-active' : ''}" data-lk-stress="1.5">150%</button>
        <b class="lk-stress-val num ${pctDisplay < 80 ? 'is-warn' : ''}" id="lkStressValLbl">${pctDisplay}%</b>
      </div>
    </div>

    <div class="lk-svg-wrap" data-lk-amm-svg-wrap="1">
      ${state.ammChartView === 'waterfall' ? renderAmmWaterfallSvgOnly(company, state) : renderAmmCurveSvgOnly(company, state)}
    </div>

    <div class="lk-chart-legend">
      ${
        state.ammChartView === 'waterfall'
          ? `<span><i class="lk-ldot" style="background:var(--chart-bar-active)"></i>${isZh ? '实际抽成回款' : 'Collected'}</span>
             <span><i class="lk-ldot" style="background:var(--vault-base)"></i>${isZh ? 'Loka 前 20% 首损赔付层' : 'Loka 20% First-Loss'}</span>
             <span><i class="lk-ldot" style="background:var(--chart-sell-stroke)"></i>${isZh ? '固定履约期永久回撤测算 · DEMO_SIMULATED' : 'Stress Waterfall · DEMO_SIMULATED'}</span>`
          : `<span><i class="lk-ldot" style="background:var(--chart-buy-stroke)"></i>Buy = qᵗ</span>
             <span><i class="lk-ldot" style="background:var(--chart-sell-stroke)"></i>Sell = min(0.90, q²ᵗ)</span>
             <span><i class="lk-ldot" style="background:var(--a2a)"></i>${isZh ? 'Loka 前 20% 首损 · 85% 立即到账 + 15% 45 天结清' : 'Loka 20% Shield · 85% Instant + 15% 45d'}</span>`
      }
    </div>`;
}

/* ============================================================
 * 2. PRE-IPO STAGE (Conserved 3-Layer Depth + 4-Stage MM Corridor + Clickable Orderbook)
 * ============================================================ */

export function renderPreipoStage(pool, state) {
  const isZh = state.lang === 'zh';
  const ob = buildPreipoOrderbook(pool, state.preipoOtcShockBps);
  const { snap } = ob;

  const W = 490;
  const H = 198;
  const leftX = 36;
  const rightX = 472;
  const midX = (leftX + rightX) / 2;
  const topY = 22;
  const botY = 172;
  const depthH = botY - topY;
  const yD = (v) => botY - clamp(v / ob.maxSideCum, 0.04, 1) * (depthH - 10);

  // Build exact step paths from ob.bidsDesc & ob.asksAsc (100% conserved)
  const stepW = (midX - leftX - 10) / 4;
  const bidPts = [[midX - 6, botY]];
  ob.bidsDesc.forEach((lvl, i) => {
    const x1 = midX - 6 - i * stepW;
    const x2 = midX - 6 - (i + 1) * stepW;
    const y = yD(lvl.cumUsd);
    bidPts.push([x1, y], [x2, y]);
  });
  const askPts = [[midX + 6, botY]];
  ob.asksAsc.forEach((lvl, i) => {
    const x1 = midX + 6 + i * stepW;
    const x2 = midX + 6 + (i + 1) * stepW;
    const y = yD(lvl.cumUsd);
    askPts.push([x1, y], [x2, y]);
  });

  const toPath = (pts) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const bidLine = toPath(bidPts);
  const bidArea = `${bidLine} L${leftX},${botY} Z`;
  const askLine = toPath(askPts);
  const askArea = `${askLine} L${rightX},${botY} Z`;

  const w1 = Math.round((snap.sellerBaseUsd / snap.totalDepthUsd) * 100);
  const w2 = Math.round((snap.exchangePoolUsd / snap.totalDepthUsd) * 100);
  const w3 = Math.max(0, 100 - w1 - w2);
  const basisSign = snap.otcBasisBps >= 0 ? '+' : '';

  const stageLabel =
    state.otcShockStage === 1
      ? isZh ? '① 外部 OTC 上涨 +45bps 偏离' : '① External OTC +45bps'
      : state.otcShockStage === 2
        ? isZh ? '② 3P MM 检测到套利空间' : '② 3P MM Detects Spread'
        : state.otcShockStage === 3
          ? isZh ? '③ AIUSD 搬砖指令注入中…' : '③ AIUSD Arb Orders Routing…'
          : isZh ? '● 价差健康 · MM 24/7 拉平' : '● Spread Tight · 3P MM Live';

  const srcBadge = (src) =>
    src === 'seller_base'
      ? `<span class="lk-ob-src is-seller">${isZh ? '票方' : 'Base'}</span>`
      : src === 'exchange_pool'
        ? `<span class="lk-ob-src is-loka">Loka</span>`
        : `<span class="lk-ob-src is-mm">MM</span>`;

  return `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <span class="lk-stage-title">${esc(snap.name)} · ${isZh ? '三层真底池 & 实时盘口' : '3-Layer Pool & Live Orderbook'}</span>
        <span class="lk-tag is-buy">✓ ${fmtCompact(snap.sellerBaseUsd)} (≥$500K)</span>
        <span class="lk-tag is-a2a">${isZh ? '二期架构演示' : 'Phase 2 Demo'}</span>
      </div>
      <div class="lk-stress-ctrl">
        <button type="button" class="lk-mini-chip" data-lk-open-proof="1">${isZh ? '底池防伪核验' : 'Verify Proof'}</button>
        <button type="button" class="lk-mini-chip is-active" data-lk-open-issuer="1">${isZh ? '票方上柜测算' : 'Issuer Calc'}</button>
        <button type="button" class="lk-mini-chip ${snap.arbTriggered ? 'is-warn' : ''}" data-lk-otc-shock="1">
          ${snap.arbTriggered ? (isZh ? '⚡ MM 搬砖拉平中…' : '⚡ MM Arbitraging…') : (isZh ? '模拟 OTC +45bps' : 'Sim OTC +45bps')}
        </button>
      </div>
    </div>

    <div class="lk-preipo-grid">
      <div class="lk-preipo-left">
        <svg class="lk-svg" style="max-height:198px;" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="lkBidGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--buy)" style="stop-opacity:var(--chart-buy-grad-op)"/>
              <stop offset="100%" stop-color="var(--buy)" stop-opacity="0.02"/>
            </linearGradient>
            <linearGradient id="lkAskGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--a2a-cyan)" style="stop-opacity:var(--chart-ask-grad-op)"/>
              <stop offset="100%" stop-color="var(--a2a-cyan)" stop-opacity="0.02"/>
            </linearGradient>
          </defs>
          <line x1="${leftX}" y1="${botY}" x2="${rightX}" y2="${botY}" stroke="var(--line-default)"/>
          <line x1="${midX}" y1="${topY}" x2="${midX}" y2="${botY}" stroke="var(--line-strong)" stroke-dasharray="3 3"/>
          <path d="${bidArea}" fill="url(#lkBidGrad)"/>
          <path d="${bidLine}" fill="none" stroke="var(--chart-buy-stroke)" stroke-width="2"/>
          <path d="${askArea}" fill="url(#lkAskGrad)"/>
          <path d="${askLine}" fill="none" stroke="var(--a2a-cyan)" stroke-width="2"/>
          <rect x="${midX - 54}" y="4" width="108" height="20" rx="4" fill="var(--bg-elevated)" stroke="var(--line-strong)"/>
          <text x="${midX}" y="17.5" text-anchor="middle" fill="var(--ink-primary)" font-size="10.5" font-weight="800" font-family="var(--font-mono)">Spread ${snap.bidAskBps} bps</text>
          <text x="${leftX}" y="${botY + 15}" fill="var(--chart-buy-stroke)" font-size="10.5" font-family="var(--font-mono)">Bid $${snap.sellPrice.toFixed(2)}</text>
          <text x="${midX}" y="${botY + 15}" text-anchor="middle" fill="var(--ink-muted)" font-size="10.5" font-family="var(--font-mono)">Mid $${snap.midPrice.toFixed(2)}</text>
          <text x="${rightX}" y="${botY + 15}" text-anchor="end" fill="var(--a2a-cyan)" font-size="10.5" font-family="var(--font-mono)">Ask $${snap.buyPrice.toFixed(2)}</text>
        </svg>

        <!-- 3-Layer Pool Proportion Bar (100% conserved) -->
        <div class="lk-layer-bar" title="${isZh ? `票方 ${w1}% · Loka ${w2}% · 三方 MM ${w3}%` : `Seller ${w1}% · Loka ${w2}% · MM ${w3}%`}">
          <span style="width:${w1}%;background:var(--buy);"></span>
          <span style="width:${w2}%;background:var(--a2a);"></span>
          <span style="width:${w3}%;background:var(--a2a-cyan);"></span>
        </div>

        <!-- Live OTC / MM Arbitrage Strip (HTML for razor-sharp clarity) -->
        <div class="lk-arb-strip ${snap.arbTriggered ? 'is-warn' : ''}">
          <div><span class="k">Loka Buy</span> <b class="num" style="color:var(--buy-bright);">$${snap.buyPrice.toFixed(2)}</b></div>
          <div class="lk-arb-mid num">Basis ${basisSign}${snap.otcBasisBps} bps · ${esc(stageLabel)}</div>
          <div><span class="k">OTC Ref</span> <b class="num" style="color:${snap.arbTriggered ? 'var(--warn)' : 'var(--ink-primary)'};">$${snap.effOtcRef.toFixed(2)}</b></div>
        </div>
      </div>

      <!-- Right: Clickable 4-Level Bid/Ask Orderbook Ladder -->
      <div class="lk-ob-card">
        <div class="lk-ob-head">
          <span>${isZh ? '价格 (AIUSD)' : 'Price'}</span>
          <span>${isZh ? '深度' : 'Size'}</span>
          <span>${isZh ? '来源' : 'Layer'}</span>
        </div>
        <div class="lk-ob-rows">
          ${ob.asksDisplay
            .map(
              (r) => `
              <button type="button" class="lk-ob-row is-ask ${r.isArbPulse ? 'is-pulse' : ''}" data-lk-ob-pick="ask|${r.level}|${r.price}|${r.source}|${r.sizeUsd}" title="${isZh ? '点击带入右侧 Buy 下单框' : 'Click to fill Buy ticket'}">
                <span class="lk-ob-bar" style="width:${r.depthPct}%;"></span>
                <span class="num lk-ob-px">$${r.price.toFixed(2)}</span>
                <span class="num lk-ob-sz">${fmtCompact(r.sizeUsd)}</span>
                ${srcBadge(r.source)}
              </button>`
            )
            .join('')}
          <div class="lk-ob-mid num">
            <span>Mid $${snap.midPrice.toFixed(2)}</span>
            <span style="color:var(--buy-bright);">${snap.bidAskBps} bps</span>
          </div>
          ${ob.bidsDesc
            .map(
              (r) => `
              <button type="button" class="lk-ob-row is-bid ${r.isArbPulse ? 'is-pulse' : ''}" data-lk-ob-pick="bid|${r.level}|${r.price}|${r.source}|${r.sizeUsd}" title="${isZh ? '点击带入右侧 Sell 下单框' : 'Click to fill Sell ticket'}">
                <span class="lk-ob-bar" style="width:${r.depthPct}%;"></span>
                <span class="num lk-ob-px">$${r.price.toFixed(2)}</span>
                <span class="num lk-ob-sz">${fmtCompact(r.sizeUsd)}</span>
                ${srcBadge(r.source)}
              </button>`
            )
            .join('')}
        </div>
      </div>
    </div>

    <div class="lk-chart-legend">
      <span><i class="lk-ldot" style="background:var(--buy)"></i>${isZh ? `票方底池 ${fmtCompact(snap.sellerBaseUsd)} (${w1}%)` : `Seller Base ${fmtCompact(snap.sellerBaseUsd)}`}</span>
      <span><i class="lk-ldot" style="background:var(--a2a)"></i>${isZh ? `Loka 底池 ${fmtCompact(snap.exchangePoolUsd)} (${w2}%)` : `Loka Pool ${fmtCompact(snap.exchangePoolUsd)}`}</span>
      <span><i class="lk-ldot" style="background:var(--a2a-cyan)"></i>${isZh ? `三方 MM ${fmtCompact(snap.mmArbUsd)} (${w3}%) · 点击右侧盘口直接填单` : `3P MM ${fmtCompact(snap.mmArbUsd)} · Click orderbook to trade`}</span>
    </div>`;
}

/* ============================================================
 * 3. AGENT VAULT STAGE (Topology <-> 4-Round Blind Twin Negotiation Replay)
 * ============================================================ */

export function renderVaultStage(vault, state) {
  const isZh = state.lang === 'zh';
  const snap = computeVaultSnapshot(vault, state.vaultContributions[vault.id], state.vaultSimActivity[vault.id]);
  const isReplay = state.vaultStageMode === 'replay';

  const headerHtml = `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <div class="lk-view-seg">
          <button type="button" class="lk-vseg-btn ${!isReplay ? 'is-active' : ''}" data-lk-vmode="topology">${isZh ? '聚合拓扑图' : 'Vault Topology'}</button>
          <button type="button" class="lk-vseg-btn ${isReplay ? 'is-active' : ''}" data-lk-vmode="replay">▶ ${isZh ? '双分身隐私谈判实况' : 'Blind Twin Replay'}</button>
        </div>
        <span class="lk-tag is-a2a">🔒 ${esc(snap.blindHash)}</span>
        <span class="lk-tag is-buy">${snap.totalAgents} Agents</span>
      </div>
      <div class="lk-stress-ctrl">
        ${
          snap.readyToSettle
            ? `<button type="button" class="lk-mini-chip is-active" data-lk-vault-receipt="${esc(vault.id)}">${isZh ? '查看交割清算单 ✓' : 'View Settlement ✓'}</button>`
            : `<button type="button" class="lk-mini-chip" data-lk-vault-pulse="1">${isZh ? '+ Agent 跟单' : '+ Sim Fill'}</button>
               <button type="button" class="lk-mini-chip is-active" data-lk-vault-drill="1">${isZh ? '演练满额交割' : 'Sim 100% Close'}</button>`
        }
      </div>
    </div>`;

  if (isReplay) {
    const rounds = vault.negotiationRounds || [];
    const curIdx = clamp(state.vaultReplay.roundIdx, 0, Math.max(0, rounds.length - 1));
    const visibleRounds = rounds.slice(0, curIdx + 1);
    return `
      ${headerHtml}
      <div class="lk-replay-box">
        <div class="lk-replay-head">
          <div class="lk-replay-steps">
            ${rounds
              .map(
                (r, idx) =>
                  `<button type="button" class="lk-rstep ${idx === curIdx ? 'is-active' : idx < curIdx ? 'is-done' : ''}" data-lk-replay-jump="${idx}">${esc(isZh ? r.titleZh : r.titleEn)}</button>`
              )
              .join('')}
          </div>
          <span class="lk-tag is-buy num">${isZh ? '泄露字段: 0 · ZKP 盲态' : 'Leaked Fields: 0 · ZKP Blind'}</span>
        </div>

        <div class="lk-replay-stream" id="lkReplayStream">
          ${visibleRounds
            .map((r) => {
              const expanded = state.vaultReplay.expandedClaimRound === r.round;
              return `
                <div class="lk-rr-card">
                  <div class="lk-rr-top">
                    <b>${esc(isZh ? r.titleZh : r.titleEn)}</b>
                    <span class="lk-tag is-a2a num">${esc(r.statusTag)}</span>
                    <button type="button" class="lk-mini-chip" data-lk-replay-claim="${r.round}">${expanded ? (isZh ? '收起 ZKP 载荷' : 'Hide ZKP') : (isZh ? '查看脱敏载荷' : 'ZKP Payload')}</button>
                  </div>
                  <div class="lk-rr-cols">
                    <div class="lk-rr-msg is-buyer">
                      <span class="lk-rr-who">${isZh ? '买方分身（隐身档案）' : 'Buyer Twin (Blind)'}</span>
                      <p>${esc(isZh ? r.buyerZh : r.buyerEn)}</p>
                    </div>
                    <div class="lk-rr-msg is-seller">
                      <span class="lk-rr-who">${isZh ? '卖方分身（隐身档案）' : 'Seller Twin (Blind)'}</span>
                      <p>${esc(isZh ? r.sellerZh : r.sellerEn)}</p>
                    </div>
                  </div>
                  ${
                    expanded
                      ? `<pre class="lk-term-json lk-rr-json">${highlightJson({ ...r.zkpClaim, redacted: r.zkpClaim.redacted.map((f) => `${f}: [REDACTED_BY_ZKP]`) })}</pre>`
                      : ''
                  }
                </div>`;
            })
            .join('')}
        </div>

        <div class="lk-replay-ctrl">
          <div class="lk-sort-group">
            <button type="button" class="lk-mini-chip" data-lk-replay-ctrl="prev">◀ ${isZh ? '上一轮' : 'Prev'}</button>
            <button type="button" class="lk-mini-chip is-active" data-lk-replay-ctrl="toggle">${state.vaultReplay.playing ? (isZh ? '❚❚ 暂停' : '❚❚ Pause') : (isZh ? '▶ 播放' : '▶ Play')}</button>
            <button type="button" class="lk-mini-chip" data-lk-replay-ctrl="next">${isZh ? '下一轮' : 'Next'} ▶</button>
            <button type="button" class="lk-mini-chip" data-lk-replay-ctrl="restart">↺ ${isZh ? '重播' : 'Replay'}</button>
            <button type="button" class="lk-mini-chip" data-lk-replay-speed="1">${state.vaultReplay.speed}x</button>
          </div>
          <button type="button" class="lk-mini-chip ${curIdx === rounds.length - 1 ? 'is-active' : ''}" data-lk-vmode="topology">${isZh ? '进入聚合池视图 →' : 'View Aggregation →'}</button>
        </div>
      </div>`;
  }

  // Default: Radial Aggregation Ring + Privacy Topology + HTML 4-step Track
  const r = 68;
  const circ = 2 * Math.PI * r;
  const baseRatio = clamp(vault.filledUsd / vault.targetUsd, 0, 1);
  const userRatio = clamp(snap.userUsd / vault.targetUsd, 0, 1 - baseRatio);
  const simRatio = clamp(snap.extraUsd / vault.targetUsd, 0, 1 - baseRatio - userRatio);

  const coreX = 500;
  const coreY = 98;
  const nodes = [
    { a: -145, d: 112, type: 'tg', label: 'TG #JP-04' },
    { a: -98, d: 86, type: 'tg', label: 'TG #KR-12' },
    { a: -48, d: 108, type: 'oc', label: '0x9a..2e' },
    { a: -6, d: 126, type: 'oc', label: 'Codex MCP' },
    { a: 34, d: 110, type: 'tg', label: 'TG #SG-09' },
    { a: 80, d: 84, type: 'oc', label: 'Vault MM' },
    { a: 136, d: 108, type: 'tg', label: 'TG #KR-03' },
    { a: 176, d: 120, type: snap.userUsd > 0 ? 'you' : 'oc', label: snap.userUsd > 0 ? (isZh ? '你的分身' : 'Your Twin') : '0x4f..8b' },
  ];
  const topoSvg = nodes
    .map((n) => {
      const rad = (n.a * Math.PI) / 180;
      const nx = coreX + Math.cos(rad) * n.d;
      const ny = coreY + Math.sin(rad) * (n.d * 0.64);
      const col = n.type === 'you' ? 'var(--vault-user)' : n.type === 'tg' ? 'var(--vault-tg)' : 'var(--vault-oc)';
      return `
        <line x1="${nx.toFixed(1)}" y1="${ny.toFixed(1)}" x2="${coreX}" y2="${coreY}" stroke="${col}" stroke-opacity="0.38" stroke-width="1.5" stroke-dasharray="4 4" class="lk-flow-dash"/>
        <circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="${n.type === 'you' ? 6 : 4.5}" fill="${col}"/>
        <text x="${nx.toFixed(1)}" y="${(ny - 9).toFixed(1)}" text-anchor="middle" fill="${col}" font-size="10.5" font-weight="700" font-family="var(--font-mono)">${esc(n.label)}</text>`;
    })
    .join('');

  const steps = isZh
    ? ['① 隐身档案匹配', '② 双分身模拟锁价', `③ Agent 聚合 ${snap.progressPct}%`, snap.readyToSettle ? '④ 满额已清算(演练) ✓' : '④ 托管自动清算']
    : ['① Secret Gist', '② Twin Lock', `③ Agent Fill ${snap.progressPct}%`, snap.readyToSettle ? '④ Settled (Demo) ✓' : '④ Escrow Close'];
  const activeStep = snap.readyToSettle ? 3 : 2;

  return `
    ${headerHtml}
    <div class="lk-svg-wrap">
      <svg class="lk-svg" style="max-height:206px;" viewBox="0 0 760 202" preserveAspectRatio="xMidYMid meet">
        <g transform="translate(152,100)">
          <circle r="${r}" fill="none" stroke="var(--line-default)" stroke-width="14"/>
          <circle r="${r}" fill="none" stroke="var(--vault-base)" stroke-width="14" stroke-dasharray="${(baseRatio * circ).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90)"/>
          ${snap.userUsd > 0 ? `<circle r="${r}" fill="none" stroke="var(--vault-user)" stroke-width="14" stroke-dasharray="${(userRatio * circ).toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-baseRatio * circ).toFixed(1)}" transform="rotate(-90)"/>` : ''}
          ${snap.extraUsd > 0 ? `<circle r="${r}" fill="none" stroke="var(--vault-tg)" stroke-width="14" stroke-dasharray="${(simRatio * circ).toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-(baseRatio + userRatio) * circ).toFixed(1)}" transform="rotate(-90)"/>` : ''}
          <text y="-6" text-anchor="middle" fill="var(--ink-primary)" font-size="24" font-weight="800" font-family="var(--font-mono)">${snap.progressPct}%</text>
          <text y="14" text-anchor="middle" fill="var(--chart-buy-stroke)" font-size="11.5" font-weight="700" font-family="var(--font-mono)">${fmtCompact(snap.filledUsd)} / ${fmtCompact(snap.targetUsd)}</text>
          <text y="31" text-anchor="middle" fill="var(--ink-muted)" font-size="10.5">${isZh ? `剩余 ${fmtCompact(snap.remainingUsd)}` : `Left ${fmtCompact(snap.remainingUsd)}`}</text>
        </g>

        ${topoSvg}
        <g transform="translate(${coreX},${coreY})">
          <polygon points="0,-28 25,-14 25,14 0,28 -25,14 -25,-14" fill="var(--bg-elevated)" stroke="var(--chart-buy-stroke)" stroke-width="2"/>
          <text y="-2" text-anchor="middle" fill="var(--chart-buy-stroke)" font-size="11" font-weight="800">VAULT</text>
          <text y="12" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">${esc(snap.estReturnPct)}</text>
        </g>
      </svg>
    </div>

    <!-- Pure HTML 4-Step Track (crisp at all viewport widths) -->
    <ol class="lk-step-track">
      ${steps
        .map(
          (lbl, idx) =>
            `<li class="lk-step-item ${idx < activeStep ? 'is-done' : idx === activeStep ? 'is-curr' : ''}"><span>${esc(lbl)}</span></li>`
        )
        .join('')}
    </ol>

    <div class="lk-chart-legend">
      <span><i class="lk-ldot" style="background:var(--vault-base)"></i>${isZh ? '初始聚合池' : 'Base Pool'}</span>
      <span><i class="lk-ldot" style="background:var(--vault-tg)"></i>TG Agent (${snap.tgAgents})</span>
      <span><i class="lk-ldot" style="background:var(--vault-user)"></i>${isZh ? '你的跟投 · 满额前零身份泄露' : 'Your Fill · Zero Pre-Close Leak'}</span>
    </div>`;
}

/* ============================================================
 * 4. AIUSD-MCP LIVE CONSOLE + JP/KR NODE 3-LINE ANALYTICS & GAS POOL
 * ============================================================ */

export function renderNodeAnalyticsOnly(node, state) {
  const isZh = state.lang === 'zh';
  const calc = computeNodeYieldBreakdown(state.nodeVolUsd, state.nodeFeeRateModel, state.nodeAllocPct, node.businessMix);

  const W = 380;
  const H = 148;
  const padL = 44;
  const padR = 38;
  const topY = 14;
  const botY = 122;
  const maxY = computeNodeYieldBreakdown(20_000_000, state.nodeFeeRateModel, 50, node.businessMix).monthlyNodePayout;
  const xV = (v) => padL + ((v - 1_000_000) / 19_000_000) * (W - padL - padR);
  const yP = (p) => botY - (p / Math.max(1, maxY)) * (botY - topY);

  const lineFor = (tier) => {
    const p1 = computeNodeYieldBreakdown(1_000_000, state.nodeFeeRateModel, tier, node.businessMix).monthlyNodePayout;
    const p2 = computeNodeYieldBreakdown(20_000_000, state.nodeFeeRateModel, tier, node.businessMix).monthlyNodePayout;
    return { d: `M${xV(1_000_000).toFixed(1)},${yP(p1).toFixed(1)} L${xV(20_000_000).toFixed(1)},${yP(p2).toFixed(1)}`, endY: yP(p2) };
  };
  const l40 = lineFor(40);
  const l45 = lineFor(45);
  const l50 = lineFor(50);
  const curX = xV(calc.volumeUsd);
  const curY = yP(calc.monthlyNodePayout);
  const tipY = curY < 38 ? curY + 10 : curY - 26;

  // Live Gas Subsidy Pool (with real increments from user trades/MCP calls)
  const delta = state.nodeGasDeltas[node.id] || { extraUsedUsd: 0, extraTxCount: 0 };
  const gPool = node.gasSubsidyPool || { budgetUsd: 20000, usedUsd: 8000, txCount: 2400, earlyUsersCovered: 300 };
  const usedUsd = gPool.usedUsd + delta.extraUsedUsd;
  const txCnt = gPool.txCount + delta.extraTxCount;
  const usedPct = clamp(Math.round((usedUsd / Math.max(1, gPool.budgetUsd)) * 100), 2, 100);

  return `
    <div class="lk-node-chart-head">
      <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(isZh ? node.nameZh : node.nameEn)}</span>
      <div class="lk-fee-switch">
        <button type="button" class="lk-mini-chip ${state.nodeFeeRateModel === 'blended' ? 'is-active' : ''}" data-lk-feemodel="blended">1.2%</button>
        <button type="button" class="lk-mini-chip ${state.nodeFeeRateModel === 'debt_desk' ? 'is-active' : ''}" data-lk-feemodel="debt_desk">3.0%</button>
        <button type="button" class="lk-mini-chip ${state.nodeFeeRateModel === 'weighted' ? 'is-active' : ''}" data-lk-feemodel="weighted">${isZh ? '三线' : 'Mix'}</button>
      </div>
    </div>

    <svg class="lk-svg" style="max-height:142px;" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      ${[0.25, 0.5, 0.75, 1]
        .map((f) => {
          const y = yP(maxY * f);
          return `
            <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--chart-grid)"/>
            <text x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">${fmtCompact(maxY * f)}</text>`;
        })
        .join('')}
      ${[1, 5, 10, 15, 20]
        .map((m) => `<text x="${xV(m * 1_000_000).toFixed(1)}" y="${botY + 14}" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">$${m}M</text>`)
        .join('')}

      <path d="${l40.d}" fill="none" stroke="var(--ink-muted)" stroke-width="${calc.tierPct === 40 ? 2.4 : 1.3}" stroke-dasharray="4 3"/>
      <text x="${W - padR + 5}" y="${(l40.endY + 3).toFixed(1)}" fill="var(--ink-muted)" font-size="9.5" font-family="var(--font-mono)">40%</text>
      <path d="${l45.d}" fill="none" stroke="var(--a2a)" stroke-width="${calc.tierPct === 45 ? 2.4 : 1.5}"/>
      <text x="${W - padR + 5}" y="${(l45.endY + 3).toFixed(1)}" fill="var(--a2a)" font-size="9.5" font-family="var(--font-mono)">45%</text>
      <path d="${l50.d}" fill="none" stroke="var(--chart-buy-stroke)" stroke-width="${calc.tierPct === 50 ? 2.6 : 1.6}"/>
      <text x="${W - padR + 5}" y="${(l50.endY + 3).toFixed(1)}" fill="var(--chart-buy-stroke)" font-size="9.5" font-weight="700" font-family="var(--font-mono)">50%</text>

      <line x1="${curX.toFixed(1)}" y1="${topY}" x2="${curX.toFixed(1)}" y2="${botY}" stroke="var(--buy-border)" stroke-dasharray="3 3"/>
      <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="4.8" fill="var(--chart-buy-stroke)" stroke="var(--bg-void)" stroke-width="1.8"/>
      <rect x="${clamp(curX - 66, padL + 2, W - padR - 134).toFixed(1)}" y="${tipY.toFixed(1)}" width="132" height="20" rx="4" fill="var(--bg-elevated)" stroke="var(--buy-border)"/>
      <text x="${clamp(curX, padL + 68, W - padR - 68).toFixed(1)}" y="${(tipY + 13.5).toFixed(1)}" text-anchor="middle" fill="var(--chart-buy-stroke)" font-size="10.5" font-weight="800" font-family="var(--font-mono)">${fmtUsd(calc.monthlyNodePayout)}/mo (${calc.tierPct}%)</text>
    </svg>

    <!-- 3-Line Business Revenue Contribution Breakdown -->
    <div class="lk-layer-bar" style="margin:2px 0;">
      ${calc.lines.map((l) => `<span style="width:${l.weightPct}%;background:${l.color};"></span>`).join('')}
    </div>
    <div class="lk-node-lines">
      ${calc.lines
        .map(
          (l) => `
          <div class="lk-nline-card">
            <div class="lk-nline-k"><i class="lk-ldot" style="background:${l.color};margin-right:3px;"></i>${esc(isZh ? l.labelZh : l.labelEn)}</div>
            <div class="lk-nline-v num">${fmtUsd(l.payoutUsd)} <small>${l.weightPct}%</small></div>
          </div>`
        )
        .join('')}
    </div>

    <!-- Early-User Gas Subsidy Pool (Treasury Funded, Zero Deduction from Node) -->
    <div class="lk-gas-pool">
      <div class="lk-gas-top">
        <span>${isZh ? '早期用户 Gas 补贴池（协议金库承担，不扣节点激励）' : 'Early-User Gas Pool (Treasury Funded)'}</span>
        <b class="num" style="color:var(--buy-bright);">${fmtUsd(usedUsd)} / ${fmtUsd(gPool.budgetUsd)} · ${txCnt.toLocaleString()} tx</b>
      </div>
      <div class="lk-gas-track"><span style="width:${usedPct}%;"></span></div>
    </div>`;
}

export function renderMcpStage(node, state, allNodes) {
  const isZh = state.lang === 'zh';
  const activeTool = state.mcpActiveTool || 'aiusd_trade';
  const draft = state.mcpDraft[activeTool] || {};
  const isSnippets = state.mcpConsoleTab === 'snippets';
  const selectedAmm = state.projects[0]?.domain || 'pingo.ai';

  // Parameter Editor Controls per Tool
  let paramBarHtml = '';
  if (activeTool === 'aiusd_balance') {
    paramBarHtml = `
      <select class="lk-mcp-in" data-lk-mcp-arg="asset">
        <option value="AIUSD" ${draft.asset === 'AIUSD' ? 'selected' : ''}>AIUSD</option>
        <option value="ALL" ${draft.asset === 'ALL' ? 'selected' : ''}>ALL</option>
      </select>
      <select class="lk-mcp-in" data-lk-mcp-arg="localNodeId">
        ${allNodes.map((n) => `<option value="${esc(n.id)}" ${draft.localNodeId === n.id ? 'selected' : ''}>${esc(n.code)} · ${esc(n.region)}</option>`).join('')}
      </select>`;
  } else if (activeTool === 'aiusd_quote' || activeTool === 'aiusd_trade') {
    const mkt = draft.market || 'amm';
    const assets = mkt === 'preipo'
      ? PREIPO_POOLS.map((p) => ({ id: p.id, label: p.name }))
      : state.projects.slice(0, 10).map((p) => ({ id: p.domain, label: p.name }));
    paramBarHtml = `
      ${
        activeTool === 'aiusd_trade'
          ? `<select class="lk-mcp-in" data-lk-mcp-arg="side">
               <option value="buy" ${draft.side !== 'sell' ? 'selected' : ''}>Buy</option>
               <option value="sell" ${draft.side === 'sell' ? 'selected' : ''}>Sell</option>
             </select>`
          : ''
      }
      <select class="lk-mcp-in" data-lk-mcp-arg="market">
        <option value="amm" ${mkt === 'amm' ? 'selected' : ''}>AMM</option>
        <option value="preipo" ${mkt === 'preipo' ? 'selected' : ''}>Pre-IPO</option>
      </select>
      <select class="lk-mcp-in" data-lk-mcp-arg="assetId">
        ${assets.map((a) => `<option value="${esc(a.id)}" ${draft.assetId === a.id ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}
      </select>
      <input class="lk-mcp-in num" style="width:74px;" type="number" step="500" min="100" data-lk-mcp-arg="amountUsd" value="${Number(draft.amountUsd) || 1000}" aria-label="Amount USD"/>`;
  } else {
    paramBarHtml = `
      <select class="lk-mcp-in" data-lk-mcp-arg="localNodeId">
        ${allNodes.map((n) => `<option value="${esc(n.id)}" ${draft.localNodeId === n.id ? 'selected' : ''}>${esc(n.code)} · ${esc(n.region)}</option>`).join('')}
      </select>
      <select class="lk-mcp-in" data-lk-mcp-arg="tierPct">
        ${[40, 45, 50].map((p) => `<option value="${p}" ${Number(draft.tierPct || state.nodeAllocPct) === p ? 'selected' : ''}>${p}%</option>`).join('')}
      </select>`;
  }

  const logsHtml = state.mcpLogs.length
    ? state.mcpLogs
        .slice(0, 5)
        .map(
          (log) => `
          <div class="lk-term-entry">
            <div class="lk-term-meta">
              <span class="lk-term-fn">${esc(log.tool)}</span>
              <span class="num">${esc(log.ts)} · ${log.latencyMs}ms · <b style="color:${log.ok ? 'var(--buy-bright)' : 'var(--warn)'}">${log.ok ? '200 OK' : 'RPC -32001'}</b></span>
            </div>
            <pre class="lk-term-json">${highlightJson(state.mcpLogViewMode === 'request' ? log.request : log.response)}</pre>
          </div>`
        )
        .join('')
    : `<div class="lk-term-empty">${isZh ? '修改上方参数后点击「▶ 执行调用」，实时查看 JSON-RPC 2.0 响应；勾选「下单同步进持仓」可亲眼看 Agent 自动买入进账本。' : 'Edit params above and click Run to execute live JSON-RPC 2.0 tool calls.'}</div>`;

  const snippetText = getMcpClientSnippet(state.mcpSnippetClient, node.id, selectedAmm);

  return `
    <div class="lk-stage-bar">
      <div class="lk-stage-left">
        <span class="lk-stage-title">${isZh ? 'AIUSD-MCP 开发者控制台 & 节点收益分析' : 'AIUSD-MCP Console & Local Node Analytics'}</span>
        <span class="lk-tag is-a2a">${isZh ? 'Codex · Claude · Telegram' : 'Codex · Claude · Telegram'}</span>
      </div>
      <div class="lk-stress-ctrl">
        <label class="lk-inline-toggle">
          <input type="checkbox" id="lkMcpSyncPos" ${state.mcpSyncToPortfolio ? 'checked' : ''}/>
          <span>${isZh ? '下单同步进持仓' : 'Sync to Portfolio'}</span>
        </label>
        <button type="button" class="lk-mini-chip is-active" data-lk-node-apply="1">${isZh ? '申请本地节点 →' : 'Apply Node →'}</button>
      </div>
    </div>

    <div class="lk-mcp-split">
      <!-- Left: Editable MCP Console / 4-Client Config Snippets -->
      <div class="lk-mcp-console">
        <div class="lk-mcp-toprow">
          <div class="lk-view-seg">
            <button type="button" class="lk-vseg-btn ${!isSnippets ? 'is-active' : ''}" data-lk-mcp-tab="debug">${isZh ? '实时调试' : 'Live RPC'}</button>
            <button type="button" class="lk-vseg-btn ${isSnippets ? 'is-active' : ''}" data-lk-mcp-tab="snippets">${isZh ? '接入代码 (4 端)' : '4-Client Config'}</button>
          </div>
          ${
            !isSnippets
              ? `<div class="lk-sort-group">
                   <button type="button" class="lk-sort-btn ${state.mcpLogViewMode === 'response' ? 'is-active' : ''}" data-lk-mcp-logmode="response">Res</button>
                   <button type="button" class="lk-sort-btn ${state.mcpLogViewMode === 'request' ? 'is-active' : ''}" data-lk-mcp-logmode="request">Req</button>
                 </div>`
              : `<button type="button" class="lk-mini-chip is-active" data-lk-mcp-copy-snippet="1">${isZh ? '复制配置' : 'Copy'}</button>`
          }
        </div>

        ${
          !isSnippets
            ? `
              <div class="lk-mcp-tools-row">
                ${['aiusd_balance', 'aiusd_quote', 'aiusd_trade', 'aiusd_settle']
                  .map(
                    (fn) =>
                      `<button type="button" class="lk-mcp-tabbtn ${activeTool === fn ? 'is-active' : ''}" data-lk-mcp-select="${fn}">${fn.replace('aiusd_', '')}</button>`
                  )
                  .join('')}
              </div>
              <div class="lk-mcp-params">
                ${paramBarHtml}
                <button type="button" class="lk-mcp-run" data-lk-mcp-exec="1">▶ ${isZh ? '执行' : 'Run'}</button>
              </div>
              <div class="lk-term-body" id="lkMcpTermBody">${logsHtml}</div>`
            : `
              <div class="lk-mcp-tools-row">
                ${[
                  ['codex', 'Codex'],
                  ['claude', 'Claude'],
                  ['telegram', 'Telegram'],
                  ['generic', 'curl'],
                ]
                  .map(
                    ([k, lbl]) =>
                      `<button type="button" class="lk-mcp-tabbtn ${state.mcpSnippetClient === k ? 'is-active' : ''}" data-lk-mcp-client="${k}">${lbl}</button>`
                  )
                  .join('')}
              </div>
              <div class="lk-term-body" style="max-height:192px;">
                <pre class="lk-term-json">${esc(snippetText)}</pre>
              </div>`
        }
      </div>

      <!-- Right: Node Analytics (updated in-place without disturbing MCP console!) -->
      <div class="lk-node-chart-box" data-lk-node-analytics="1">
        ${renderNodeAnalyticsOnly(node, state)}
      </div>
    </div>`;
}
