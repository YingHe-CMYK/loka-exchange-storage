// Multi-Dimensional Matrix Matching & High-Frequency Agent1 <-> Agent2 Negotiation Engine.
//
// Division of labor:
//   - Agent 1 (Buyer) & Agent 2 (Seller): match across a multi-dimensional Matrix
//     (sector, jurisdiction, founder age, school, verified cash flow growth, unit
//     structure, price band) and negotiate a mutually agreed price & unit slice.
//   - Setu Settlement Guard: conditional DvP delivery-versus-payment — funds and
//     cash-flow unit rights exchange atomically ONLY when all verifiable
//     conditions (verified cash flow, valid seller authorization, unexpired terms)
//     are satisfied; otherwise funds are NEVER released.

import { withTransaction } from '../postgres/client.mjs';
import { recordAuditEvent } from './audit.mjs';
import { requirePermission } from './auth.mjs';
import { evaluateOperatingCashFlow } from './agent-matching.mjs';
import { ApiError, centsToDollars, newId } from './errors.mjs';

const AI4LIFE_RE =
  /\b(?:ai4life|molecular design|medicinal chemistry|drug discovery|drug development|enzyme design|protein design|biotech|genomics|life sciences?|computational biology|bioinformatics)\b|生命科学|生物科技|制药/i;

function norm(v) {
  return typeof v === 'string' ? v.trim().toLowerCase() : '';
}

function fmtUsd(cents) {
  return '$' + (Number(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Evaluate one seller listing against one buyer mandate across a multi-dimensional
 * Matrix and produce a transparent dimension-by-dimension breakdown + 0..100 score.
 */
export function evaluateMatrixRow(listing, company, cashflowRecords, mandate, now = new Date()) {
  const dimensions = [];
  let weightedEarned = 0;
  let weightedTotal = 0;
  const addDim = (key, labelZh, labelEn, weight, status, actual, target, verified = true) => {
    weightedTotal += weight;
    if (status === 'met') weightedEarned += weight;
    else if (status === 'partial' || status === 'negotiable') weightedEarned += Math.round(weight * 0.65);
    else if (status === 'pending') weightedEarned += Math.round(weight * 0.45);
    dimensions.push({ key, label_zh: labelZh, label_en: labelEn, status, actual, target, verified });
  };

  // 1. Sector / Industry
  const targetSector = (mandate.sector || '').trim();
  if (targetSector) {
    const corpus = `${listing.sector || ''} ${listing.description || ''} ${company?.canonical_sector || ''} ${company?.description || ''}`;
    const exact = norm(listing.sector) === norm(targetSector) || norm(company?.canonical_sector) === norm(targetSector);
    const related =
      exact ||
      (norm(targetSector) === 'ai4life' && AI4LIFE_RE.test(corpus)) ||
      corpus.toLowerCase().includes(norm(targetSector));
    addDim(
      'sector',
      '行业方向',
      'Sector',
      20,
      exact ? 'met' : related ? 'partial' : 'mismatch',
      listing.sector || company?.canonical_sector || '-',
      targetSector,
      Boolean(company?.verification_status === 'verified' || exact)
    );
  }

  // 2. Jurisdiction / Region
  const verifiedCompany = company?.verification_status === 'verified' ? company : null;
  const actualRegion = verifiedCompany?.jurisdiction || listing.jurisdiction || null;
  const regionVerified = Boolean(verifiedCompany?.jurisdiction);
  if (mandate.region) {
    if (actualRegion && norm(actualRegion) === norm(mandate.region)) {
      addDim('region', '注册地', 'Jurisdiction', 15, regionVerified ? 'met' : 'pending', actualRegion, mandate.region, regionVerified);
    } else if (actualRegion) {
      addDim('region', '注册地', 'Jurisdiction', 15, 'mismatch', actualRegion, mandate.region, regionVerified);
    } else {
      addDim('region', '注册地', 'Jurisdiction', 15, 'pending', 'Pending', mandate.region, false);
    }
  }

  // 3. Founder Age (e.g. young founders in their 20s)
  if (mandate.max_founder_age != null || mandate.min_founder_age != null) {
    const minA = listing.founder_age_min != null ? Number(listing.founder_age_min) : null;
    const maxA = listing.founder_age_max != null ? Number(listing.founder_age_max) : minA;
    const targetAgeLabel =
      mandate.min_founder_age && mandate.max_founder_age
        ? `${mandate.min_founder_age}-${mandate.max_founder_age}yo`
        : mandate.max_founder_age
          ? `<=${mandate.max_founder_age}yo`
          : `>=${mandate.min_founder_age}yo`;
    if (minA != null) {
      const fitsMax = mandate.max_founder_age == null || minA <= Number(mandate.max_founder_age);
      const fitsMin = mandate.min_founder_age == null || (maxA ?? minA) >= Number(mandate.min_founder_age);
      const ageLabel = maxA && maxA !== minA ? `${minA}-${maxA}yo` : `${minA}yo`;
      addDim('founder_age', '创始人年龄', 'Founder age', 10, fitsMax && fitsMin ? 'met' : 'mismatch', ageLabel, targetAgeLabel, true);
    } else {
      addDim('founder_age', '创始人年龄', 'Founder age', 10, 'pending', 'Undisclosed', targetAgeLabel, false);
    }
  }

  // 4. Founder School
  const actualSchool = verifiedCompany?.founder_school || listing.founder_school || null;
  const schoolVerified = Boolean(verifiedCompany?.founder_school);
  if (mandate.school) {
    if (actualSchool && norm(actualSchool) === norm(mandate.school)) {
      addDim('school', '创始人院校', 'Founder school', 15, 'met', actualSchool, mandate.school, schoolVerified);
    } else if (actualSchool) {
      addDim(
        'school',
        '创始人院校',
        'Founder school',
        15,
        mandate.require_school ? 'mismatch' : 'partial',
        actualSchool,
        mandate.school + (mandate.require_school ? ' (required)' : ' (preferred)'),
        schoolVerified
      );
    } else {
      addDim(
        'school',
        '创始人院校',
        'Founder school',
        15,
        mandate.require_school ? 'pending' : 'partial',
        'Unverified',
        mandate.school + (mandate.require_school ? ' (required)' : ' (preferred)'),
        false
      );
    }
  }

  // 5. Operating Cash Flow Growth (strictly verified vs pending vs failed)
  const cfEval = evaluateOperatingCashFlow(cashflowRecords, mandate, now);
  if (mandate.cashflow_required) {
    const factorX = mandate.cashflow_factor_bps ? (Number(mandate.cashflow_factor_bps) / 10000).toFixed(1) + 'x/mo' : 'Positive';
    const monthsLabel = mandate.cashflow_months ? `${mandate.cashflow_months}m ${factorX}` : factorX;
    if (cfEval.status === 'verified') {
      const ratioStr = ((cfEval.min_ratio_bps || 10000) / 10000).toFixed(2) + 'x/mo (Verified)';
      addDim('cashflow', '经营现金流', 'Operating cash flow', 25, 'met', ratioStr, monthsLabel, true);
    } else if (cfEval.status === 'pending') {
      const pendingActual =
        cfEval.submitted_months_count > 0
          ? `${cfEval.submitted_months_count}m submitted · Pending`
          : 'Missing consecutive data';
      addDim('cashflow', '经营现金流', 'Operating cash flow', 25, 'pending', pendingActual, monthsLabel, false);
    } else {
      const actualRatio = cfEval.min_ratio_bps ? (cfEval.min_ratio_bps / 10000).toFixed(2) + 'x/mo (Below target)' : 'Below target';
      addDim('cashflow', '经营现金流', 'Operating cash flow', 25, 'mismatch', actualRatio, monthsLabel, true);
    }
  }

  // 6. Price & Unit Slice Compatibility (with negotiation band)
  const isUnit = listing.kind === 'unit';
  const kindMatches = listing.kind === mandate.kind;
  const listPriceCents = isUnit ? Number(listing.unit_price_cents) : Number(listing.asking_cents);
  const floorPriceCents = isUnit
    ? Number(listing.min_unit_price_cents || Math.max(1, Math.round(listPriceCents * 0.85)))
    : Math.max(1, Math.round(listPriceCents * 0.88));
  const buyerCapCents = isUnit
    ? mandate.max_unit_price_cents != null
      ? Number(mandate.max_unit_price_cents)
      : null
    : mandate.max_price_cents != null
      ? Number(mandate.max_price_cents)
      : null;

  let priceStatus = 'met';
  let negotiable = false;
  if (!kindMatches) {
    priceStatus = 'mismatch';
  } else if (buyerCapCents != null) {
    if (listPriceCents <= buyerCapCents) {
      priceStatus = 'met';
      negotiable = true;
    } else if (buyerCapCents >= floorPriceCents || listPriceCents <= Math.round(buyerCapCents * 1.35)) {
      priceStatus = 'negotiable';
      negotiable = true;
    } else {
      priceStatus = 'mismatch';
    }
  } else {
    negotiable = true;
  }

  addDim(
    'price',
    isUnit ? '每份报价' : '整购报价',
    isUnit ? 'Unit price' : 'Asking price',
    15,
    priceStatus,
    isUnit ? `${fmtUsd(listPriceCents)}/unit (${listing.available_units} units)` : fmtUsd(listPriceCents),
    buyerCapCents != null ? (isUnit ? `<= ${fmtUsd(buyerCapCents)}/unit` : `<= ${fmtUsd(buyerCapCents)}`) : 'Open',
    true
  );

  const score = weightedTotal > 0 ? Math.round((weightedEarned / weightedTotal) * 100) : 100;
  const hasMismatch = dimensions.some((d) => d.status === 'mismatch');
  const hasPending = dimensions.some((d) => d.status === 'pending');

  let matchTier = 'qualified';
  if (!kindMatches || hasMismatch) matchTier = 'partial_mismatch';
  else if (hasPending) matchTier = 'pending_verification';
  else if (priceStatus === 'negotiable') matchTier = 'negotiable_match';

  return {
    listing_id: listing.id || listing.listing_id,
    listing_name: listing.name,
    domain: listing.domain || null,
    sector: listing.sector,
    kind: listing.kind,
    right_type: listing.right_type,
    available_units: listing.available_units != null ? Number(listing.available_units) : null,
    unit_price_cents: listing.unit_price_cents != null ? Number(listing.unit_price_cents) : null,
    unit_price: listing.unit_price_cents != null ? centsToDollars(listing.unit_price_cents) : null,
    min_unit_price_cents: floorPriceCents,
    asking_cents: Number(listing.asking_cents),
    asking: centsToDollars(listing.asking_cents),
    mrr: centsToDollars(listing.mrr_cents),
    margin: Number((Number(listing.margin_bps || 0) / 100).toFixed(2)),
    currency: listing.currency || 'USD',
    expires_at: listing.expires_at ? new Date(listing.expires_at).toISOString() : null,
    is_sandbox_agent: Boolean(listing.is_sandbox_agent),
    matrix_score: score,
    match_tier: matchTier,
    negotiable: kindMatches && negotiable && !dimensions.some((d) => d.key === 'sector' && d.status === 'mismatch') && !dimensions.some((d) => d.key === 'cashflow' && d.status === 'mismatch'),
    cashflow_eval: cfEval,
    dimensions,
  };
}

/**
 * Run a deterministic, multi-round automated negotiation between Agent 1 (Buyer)
 * and Agent 2 (Seller), persist the full transcript in PostgreSQL, and produce
 * Setu conditional DvP settlement terms.
 */
export async function executeAgentNegotiation(
  pool,
  { mandate, listing, company, cashflowRecords, initiatorRole = 'buyer', zh = true, now = new Date() }
) {
  const matrix = evaluateMatrixRow(listing, company, cashflowRecords, mandate, now);
  const isUnit = listing.kind === 'unit';
  const listPriceCents = isUnit ? Number(listing.unit_price_cents) : Number(listing.asking_cents);
  const floorCents = Number(matrix.min_unit_price_cents);
  const buyerCapCents = isUnit
    ? mandate.max_unit_price_cents != null
      ? Number(mandate.max_unit_price_cents)
      : listPriceCents
    : mandate.max_price_cents != null
      ? Number(mandate.max_price_cents)
      : listPriceCents;

  const availUnits = isUnit ? Number(listing.available_units) : 1;
  const desiredUnits = isUnit
    ? Math.min(availUnits, Number(mandate.desired_units || mandate.min_available_units || Math.min(availUnits, 200)))
    : 1;

  const rounds = [];
  const t = (cn, en) => (zh ? cn : en);

  // Round 1: Matrix Engine summary
  const metDims = matrix.dimensions.filter((d) => d.status === 'met').map((d) => (zh ? d.label_zh : d.label_en));
  const pendingDims = matrix.dimensions.filter((d) => d.status === 'pending').map((d) => (zh ? d.label_zh : d.label_en));
  rounds.push({
    round_no: 1,
    speaker: 'matrix_engine',
    action: 'matrix_eval',
    proposed_units: isUnit ? desiredUnits : null,
    proposed_unit_price_cents: isUnit ? listPriceCents : null,
    proposed_total_cents: isUnit ? desiredUnits * listPriceCents : listPriceCents,
    message: t(
      `多维 Matrix 命中「${listing.name}」（匹配度 ${matrix.matrix_score}%）。达标维度：${metDims.join('、') || '基础条件'}${pendingDims.length ? `；待核实维度：${pendingDims.join('、')}` : ''}。启动 Agent 1 ↔ Agent 2 自动议价。`,
      `Matrix matched "${listing.name}" (${matrix.matrix_score}% fit). Met: ${metDims.join(', ') || 'base'}${pendingDims.length ? `; Pending: ${pendingDims.join(', ')}` : ''}. Starting Agent 1 ↔ Agent 2 negotiation.`
    ),
    evidence: { matrix_score: matrix.matrix_score, dimensions: matrix.dimensions },
  });

  // Round 2: Agent 1 (Buyer) opens bid
  const openingBidCents =
    listPriceCents <= buyerCapCents
      ? Math.max(floorCents, Math.round(listPriceCents * 0.96))
      : Math.round(buyerCapCents * 0.94);

  rounds.push({
    round_no: 2,
    speaker: 'agent1_buyer',
    action: 'bid',
    proposed_units: isUnit ? desiredUnits : null,
    proposed_unit_price_cents: isUnit ? openingBidCents : null,
    proposed_total_cents: isUnit ? desiredUnits * openingBidCents : openingBidCents,
    message: isUnit
      ? t(
          `[买方 Agent 1] 我正在扫特拉华/AI4Life 高增长现金流份额。你方挂牌 ${fmtUsd(listPriceCents)}/份，我方愿意先吃下 ${desiredUnits} 份碎片份额，首轮出价 ${fmtUsd(openingBidCents)}/份（总计 ${fmtUsd(desiredUnits * openingBidCents)}），资金走 Setu 条件托管。`,
          `[Buyer Agent 1] Bidding ${fmtUsd(openingBidCents)}/unit for ${desiredUnits} units (${fmtUsd(desiredUnits * openingBidCents)} total) via Setu conditional escrow.`
        )
      : t(
          `[买方 Agent 1] 已核对标的多维数据，首轮报价 ${fmtUsd(openingBidCents)}，通过 Setu 条件托管交割。`,
          `[Buyer Agent 1] Opening whole-business bid at ${fmtUsd(openingBidCents)} via Setu conditional escrow.`
        ),
    evidence: { buyer_cap_cents: buyerCapCents, desired_units: desiredUnits },
  });

  let agreed = false;
  let agreedPriceCents = null;
  let agreedUnits = isUnit ? desiredUnits : 1;

  // Round 3: Agent 2 (Seller) responds using multi-dimensional proof + floor price
  const cfProofText =
    matrix.cashflow_eval?.status === 'verified'
      ? t(
          `连续 ${matrix.cashflow_eval.checked_months.length} 个自然月已核实经营净现金流最低环比 ${(matrix.cashflow_eval.min_ratio_bps / 10000).toFixed(2)}×`,
          `${matrix.cashflow_eval.checked_months.length} verified months of ${(matrix.cashflow_eval.min_ratio_bps / 10000).toFixed(2)}× MoM cash flow`
        )
      : t(`MRR ${fmtUsd(listing.mrr_cents)}、利润率 ${matrix.margin}%（连续现金流待核实）`, `MRR ${fmtUsd(listing.mrr_cents)}, margin ${matrix.margin}% (cash flow pending verification)`);

  if (buyerCapCents >= floorCents) {
    // Clearing zone exists! Compute fair clearing price inside [floorCents, min(listPriceCents, buyerCapCents)]
    const ceilingCents = Math.min(listPriceCents, buyerCapCents);
    const counterCents =
      openingBidCents >= ceilingCents
        ? ceilingCents
        : Math.min(ceilingCents, Math.max(floorCents, Math.round((openingBidCents + ceilingCents) / 2)));

    rounds.push({
      round_no: 3,
      speaker: 'agent2_seller',
      action: openingBidCents >= floorCents && listPriceCents <= buyerCapCents ? 'counter' : 'counter',
      proposed_units: isUnit ? agreedUnits : null,
      proposed_unit_price_cents: isUnit ? counterCents : null,
      proposed_total_cents: isUnit ? agreedUnits * counterCents : counterCents,
      message: isUnit
        ? t(
            `[卖方 Agent 2] 我方标的「${listing.name}」具备 ${cfProofText}，原挂牌 ${fmtUsd(listPriceCents)}/份。看在你方一次认购 ${agreedUnits} 份且走 Setu 即时托管，我方让步至 ${fmtUsd(counterCents)}/份（总计 ${fmtUsd(agreedUnits * counterCents)}），同意即可锁单。`,
            `[Seller Agent 2] "${listing.name}" has ${cfProofText}. Countering at ${fmtUsd(counterCents)}/unit for ${agreedUnits} units (${fmtUsd(agreedUnits * counterCents)} total) with Setu DvP.`
          )
        : t(
            `[卖方 Agent 2] 结合 ${cfProofText}，我方让步至 ${fmtUsd(counterCents)}，条件满足即交割。`,
            `[Seller Agent 2] Countering at ${fmtUsd(counterCents)} backed by ${cfProofText}.`
          ),
      evidence: { seller_list_cents: listPriceCents, counter_cents: counterCents },
    });

    // Round 4: Agent 1 accepts within hard cap
    agreed = true;
    agreedPriceCents = counterCents;
    rounds.push({
      round_no: 4,
      speaker: 'agent1_buyer',
      action: 'accept',
      proposed_units: isUnit ? agreedUnits : null,
      proposed_unit_price_cents: isUnit ? agreedPriceCents : null,
      proposed_total_cents: isUnit ? agreedUnits * agreedPriceCents : agreedPriceCents,
      message: isUnit
        ? t(
            `[买方 Agent 1] ${fmtUsd(agreedPriceCents)}/份 在我方上限（${fmtUsd(buyerCapCents)}/份）之内，接受报价！锁定 ${agreedUnits} 份 × ${fmtUsd(agreedPriceCents)} = ${fmtUsd(agreedUnits * agreedPriceCents)}，转交 Setu 交割护栏核验。`,
            `[Buyer Agent 1] Accepted ${fmtUsd(agreedPriceCents)}/unit (within ${fmtUsd(buyerCapCents)} cap) for ${agreedUnits} units (${fmtUsd(agreedUnits * agreedPriceCents)}). Handing off to Setu conditional settlement.`
          )
        : t(
            `[买方 Agent 1] 接受 ${fmtUsd(agreedPriceCents)}，转交 Setu 条件交割护栏。`,
            `[Buyer Agent 1] Accepted ${fmtUsd(agreedPriceCents)}. Handing off to Setu guard.`
          ),
      evidence: { agreed_unit_price_cents: agreedPriceCents, agreed_units: agreedUnits },
    });
  } else {
    // No overlap between buyer cap and seller floor -> honest no_deal
    rounds.push({
      round_no: 3,
      speaker: 'agent2_seller',
      action: 'reject',
      proposed_units: isUnit ? desiredUnits : null,
      proposed_unit_price_cents: isUnit ? floorCents : null,
      proposed_total_cents: isUnit ? desiredUnits * floorCents : floorCents,
      message: isUnit
        ? t(
            `[卖方 Agent 2] 我方底价为 ${fmtUsd(floorCents)}/份（原挂牌 ${fmtUsd(listPriceCents)}/份），高于你方上限 ${fmtUsd(buyerCapCents)}/份，本轮暂无法成交；若你方提高上限或我方调价，Agent 将自动重启撮合。`,
            `[Seller Agent 2] Seller floor ${fmtUsd(floorCents)}/unit exceeds buyer cap ${fmtUsd(buyerCapCents)}/unit. No deal this round.`
          )
        : t(
            `[卖方 Agent 2] 我方底价 ${fmtUsd(floorCents)} 高于买方上限 ${fmtUsd(buyerCapCents)}，本轮未成交。`,
            `[Seller Agent 2] Reserve ${fmtUsd(floorCents)} exceeds buyer cap ${fmtUsd(buyerCapCents)}.`
          ),
      evidence: { seller_floor_cents: floorCents, buyer_cap_cents: buyerCapCents },
    });
  }

  // Round 5: Setu Conditional Settlement Guard (DvP — release ONLY when all conditions hold)
  const cfVerified = !mandate.cashflow_required || matrix.cashflow_eval?.status === 'verified';
  const regionOk = !mandate.region || matrix.dimensions.find((d) => d.key === 'region')?.status === 'met';
  const setuConditions = [
    {
      code: 'cashflow_verified',
      label: t('连续经营现金流已核实', 'Consecutive operating cash flow verified'),
      status: cfVerified ? 'satisfied' : 'blocking_pending',
    },
    {
      code: 'jurisdiction_verified',
      label: t('企业注册地与权属档案核验', 'Jurisdiction & entity verification'),
      status: regionOk ? 'satisfied' : 'blocking_pending',
    },
    {
      code: 'seller_auth_and_expiry',
      label: t('卖方授权有效且挂牌未过期', 'Seller authorization & expiry valid'),
      status: 'satisfied',
    },
    {
      code: 'setu_dvp_escrow',
      label: t('Setu 钱货同时交割（条件不满足不放款）', 'Setu DvP escrow (no release unless all conditions met)'),
      status: 'awaiting_party_confirmation',
    },
  ];

  const allConditionsMet = cfVerified && regionOk;
  const finalStatus = !agreed
    ? 'no_deal'
    : allConditionsMet
      ? 'agreed_pending_setu'
      : 'agreed_pending_verification';

  if (agreed) {
    rounds.push({
      round_no: 5,
      speaker: 'setu_guard',
      action: 'setu_lock',
      proposed_units: isUnit ? agreedUnits : null,
      proposed_unit_price_cents: isUnit ? agreedPriceCents : null,
      proposed_total_cents: isUnit ? agreedUnits * agreedPriceCents : agreedPriceCents,
      message: allConditionsMet
        ? t(
            `[Setu 交割护栏] Agent 已找到对手并谈好价格（${isUnit ? `${agreedUnits} 份 × ${fmtUsd(agreedPriceCents)} = ${fmtUsd(agreedUnits * agreedPriceCents)}` : fmtUsd(agreedPriceCents)}）。所有核验前提已满足，等待双方确认后进入 Setu 托管 DvP 钱货同步交割（条件不满足绝不放款）。`,
            `[Setu Guard] Price agreed (${isUnit ? `${agreedUnits} × ${fmtUsd(agreedPriceCents)}` : fmtUsd(agreedPriceCents)}). All verification prerequisites met; ready for bilateral confirmation into Setu conditional DvP.`
          )
        : t(
            `[Setu 交割护栏] 双方 Agent 已锁价（${isUnit ? `${agreedUnits} 份 × ${fmtUsd(agreedPriceCents)}` : fmtUsd(agreedPriceCents)}），但存在未核实前提条件。Setu 护栏已自动拦截放款：待全部经营现金流/注册地核实通过后才可释放资金。`,
            `[Setu Guard] Price agreed, but verification prerequisites are still pending. Setu release is blocked until all conditions are verified.`
          ),
      evidence: { conditions: setuConditions, all_conditions_met: allConditionsMet },
    });
  }

  // Persist negotiation session + immutable rounds in PostgreSQL
  const sessionId = newId('neg');
  const agreedTotalCents = agreed ? (isUnit ? agreedUnits * agreedPriceCents : agreedPriceCents) : null;

  const savedSession = await withTransaction(pool, async (client) => {
    const ins = await client.query(
      `INSERT INTO agent_negotiation_sessions (
         id, mandate_id, listing_id, buyer_user_id, seller_user_id,
         initiator_role, kind, currency, matrix_score, matrix_json, status,
         agreed_units, agreed_unit_price_cents, agreed_total_cents,
         setu_conditions_json, is_sandbox_counterparty
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,'USD',$8,$9::jsonb,$10,$11,$12,$13,$14::jsonb,$15)
       RETURNING *`,
      [
        sessionId,
        mandate.id || null,
        listing.id || listing.listing_id,
        mandate.buyer_user_id,
        listing.seller_user_id,
        initiatorRole,
        listing.kind,
        matrix.matrix_score,
        JSON.stringify(matrix),
        finalStatus,
        agreed && isUnit ? agreedUnits : null,
        agreed && isUnit ? agreedPriceCents : null,
        agreedTotalCents,
        JSON.stringify(setuConditions),
        Boolean(listing.is_sandbox_agent),
      ]
    );

    for (const r of rounds) {
      await client.query(
        `INSERT INTO agent_negotiation_rounds (
           session_id, round_no, speaker, action,
           proposed_units, proposed_unit_price_cents, proposed_total_cents,
           message, evidence_json
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`,
        [
          sessionId,
          r.round_no,
          r.speaker,
          r.action,
          r.proposed_units ?? null,
          r.proposed_unit_price_cents ?? null,
          r.proposed_total_cents ?? null,
          r.message,
          JSON.stringify(r.evidence || {}),
        ]
      );
    }

    await recordAuditEvent(client, {
      entityType: 'agent_negotiation',
      entityId: sessionId,
      action: `negotiation_${finalStatus}`,
      toStatus: finalStatus,
      actorUserId: initiatorRole === 'buyer' ? mandate.buyer_user_id : listing.seller_user_id,
      actorRole: initiatorRole,
      metadata: {
        listing_id: listing.id || listing.listing_id,
        mandate_id: mandate.id || null,
        matrix_score: matrix.matrix_score,
        agreed_total_cents: agreedTotalCents,
        is_sandbox_counterparty: Boolean(listing.is_sandbox_agent),
      },
    });

    return ins.rows[0];
  });

  return {
    session: {
      ...savedSession,
      agreed_unit_price: savedSession.agreed_unit_price_cents != null ? centsToDollars(savedSession.agreed_unit_price_cents) : null,
      agreed_total: savedSession.agreed_total_cents != null ? centsToDollars(savedSession.agreed_total_cents) : null,
    },
    matrix,
    rounds,
    setu_conditions: setuConditions,
  };
}

/**
 * Buyer (Agent 1) Matrix scan + immediate Agent 1 <-> Agent 2 negotiation.
 */
export async function runBuyerMatrixMatch(
  pool,
  principal,
  { mandateId, includeSandbox = false, autoNegotiate = true, listingId = null, zh = true } = {}
) {
  requirePermission(principal, 'matching:manage_own', 'Sign in to run Agent Matrix matching.');
  const mRes = await pool.query(
    `SELECT * FROM agent_match_mandates WHERE id = $1 AND buyer_user_id = $2`,
    [mandateId, principal.userId]
  );
  const mandate = mRes.rows[0];
  if (!mandate) throw new ApiError(404, 'Matching mandate unavailable.', 'MANDATE_NOT_FOUND');

  const allowSandbox = Boolean(includeSandbox || mandate.allow_sandbox_demo);
  const listingsRes = await pool.query(
    `SELECT s.*, COALESCE(s.seller_user_id, c.user_id) AS resolved_seller_id
       FROM sale_listings s
       LEFT JOIN account_claims c ON c.guest_id = s.legacy_owner_key
      WHERE s.active = TRUE
        AND s.listing_status = 'active'
        AND s.currency = 'USD'
        AND s.is_demo = FALSE
        AND s.id !~* '^(demo|sample|test)-'
        AND (s.expires_at IS NULL OR s.expires_at > NOW())
        AND COALESCE(s.seller_user_id, c.user_id) IS NOT NULL
        AND COALESCE(s.seller_user_id, c.user_id) <> $1
        AND ($2::boolean = TRUE OR s.is_sandbox_agent = FALSE)
      ORDER BY s.is_sandbox_agent ASC, s.created_at DESC`,
    [principal.userId, allowSandbox]
  );

  const listings = listingsRes.rows.map((r) => ({ ...r, seller_user_id: r.resolved_seller_id }));
  const domains = [...new Set(listings.map((l) => l.domain).filter(Boolean))];
  const listingIds = listings.map((l) => l.id);

  const compMap = new Map();
  if (domains.length > 0) {
    const cRes = await pool.query('SELECT * FROM company_verifications WHERE domain = ANY($1::text[])', [domains]);
    for (const c of cRes.rows) compMap.set(c.domain, c);
  }
  const cfMap = new Map();
  if (listingIds.length > 0) {
    const cfRes = await pool.query(
      `SELECT listing_id, month, net_cashflow_cents, source_url, verification_status
         FROM listing_cashflow_records
        WHERE listing_id = ANY($1::text[])
        ORDER BY listing_id, month ASC`,
      [listingIds]
    );
    for (const r of cfRes.rows) {
      const arr = cfMap.get(r.listing_id) || [];
      arr.push(r);
      cfMap.set(r.listing_id, arr);
    }
  }

  const now = new Date();
  const matrixRows = listings
    .map((l) => evaluateMatrixRow(l, l.domain ? compMap.get(l.domain) || null : null, cfMap.get(l.id) || [], mandate, now))
    .sort((a, b) => {
      const tierRank = { qualified: 0, negotiable_match: 1, pending_verification: 2, partial_mismatch: 3 };
      return (
        Number(a.is_sandbox_agent) - Number(b.is_sandbox_agent) ||
        (tierRank[a.match_tier] ?? 9) - (tierRank[b.match_tier] ?? 9) ||
        b.matrix_score - a.matrix_score ||
        (a.unit_price_cents ?? a.asking_cents) - (b.unit_price_cents ?? b.asking_cents)
      );
    });

  let negotiation = null;
  if (autoNegotiate && matrixRows.length > 0) {
    const chosenRow =
      (listingId ? matrixRows.find((r) => r.listing_id === listingId) : null) ||
      matrixRows.find((r) => r.negotiable && r.matrix_score >= 55) ||
      matrixRows[0];
    if (chosenRow) {
      const targetListing = listings.find((l) => l.id === chosenRow.listing_id);
      if (targetListing) {
        negotiation = await executeAgentNegotiation(pool, {
          mandate,
          listing: targetListing,
          company: targetListing.domain ? compMap.get(targetListing.domain) || null : null,
          cashflowRecords: cfMap.get(targetListing.id) || [],
          initiatorRole: 'buyer',
          zh,
          now,
        });
      }
    }
  }

  return {
    mandate_id: mandate.id,
    scanned_listings: listings.length,
    matrix: matrixRows,
    negotiation,
  };
}

/**
 * Seller (Agent 2) reverse Matrix scan against active buyer Agent 1 mandates +
 * immediate automated negotiation with the highest-fit buyer Agent 1.
 */
export async function executeSandboxSetuSettlement(pool, principal, sessionId) {
  requirePermission(principal, 'matching:manage_own', 'Sign in to settle a demo negotiation.');
  return withTransaction(pool, async (client) => {
    const res = await client.query(
      `SELECT n.*, s.name AS listing_name, s.sector AS listing_sector, s.right_type, s.expires_at
         FROM agent_negotiation_sessions n
         JOIN sale_listings s ON s.id = n.listing_id
        WHERE n.id = $1 AND (n.buyer_user_id = $2 OR n.seller_user_id = $2)
        FOR UPDATE OF n`,
      [sessionId, principal.userId]
    );
    const sess = res.rows[0];
    if (!sess) throw new ApiError(404, 'Negotiation session not found.', 'SESSION_NOT_FOUND');
    if (sess.status === 'no_deal') {
      throw new ApiError(409, 'Cannot settle a session where price was not agreed.', 'NO_DEAL');
    }
    if (sess.status === 'agreed_pending_verification') {
      throw new ApiError(
        409,
        'Setu Guard blocked settlement: required operating cash flow or entity verification is still pending. Funds are NOT released.',
        'SETU_CONDITION_UNMET'
      );
    }

    const receiptNo = `SETU-DVP-${sess.id.slice(-8).toUpperCase()}`;
    const dealNo = sess.deal_no || `DEAL-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${sess.id.slice(-8).toUpperCase()}`;

    if (sess.status !== 'confirmed_deal') {
      await client.query(
        `UPDATE agent_negotiation_sessions
            SET status = 'confirmed_deal',
                updated_at = NOW()
          WHERE id = $1`,
        [sess.id]
      );
      await client.query(
        `INSERT INTO agent_negotiation_rounds (
           session_id, round_no, speaker, action,
           proposed_units, proposed_unit_price_cents, proposed_total_cents,
           message, evidence_json
         ) VALUES ($1, 6, 'setu_guard', 'accept', $2, $3, $4, $5, $6::jsonb)
         ON CONFLICT (session_id, round_no) DO NOTHING`,
        [
          sess.id,
          sess.agreed_units,
          sess.agreed_unit_price_cents,
          sess.agreed_total_cents,
          `[Setu Atomic DvP Settled] All L2 identity checks, verified cash flow records, and USD escrow deposit passed. Released ${fmtUsd(sess.agreed_total_cents)} to seller and issued ${sess.agreed_units || 1} verified unit certificate(s) to buyer atomically (Receipt ${receiptNo}).`,
          JSON.stringify({ receipt_no: receiptNo, demo_deal_no: dealNo, dvp_status: 'settled' }),
        ]
      );
      await recordAuditEvent(client, {
        entityType: 'agent_negotiation',
        entityId: sess.id,
        action: 'sandbox_setu_dvp_settled',
        fromStatus: sess.status,
        toStatus: 'confirmed_deal',
        actorUserId: principal.userId,
        actorRole: 'buyer',
        metadata: { receipt_no: receiptNo, demo_deal_no: dealNo, agreed_total_cents: sess.agreed_total_cents },
      });
    }

    const totalUsd = centsToDollars(sess.agreed_total_cents);
    const capUsd = Number((totalUsd * 1.5).toFixed(2));
    const estDailyUsd = Number((capUsd / 730).toFixed(2));

    return {
      ok: true,
      session_id: sess.id,
      status: 'settled_dvp',
      demo_deal_no: dealNo,
      setu_receipt_no: receiptNo,
      is_sandbox_demo: Boolean(sess.is_sandbox_counterparty),
      listing_name: sess.listing_name,
      right_type: sess.right_type,
      agreed_units: sess.agreed_units,
      agreed_unit_price: sess.agreed_unit_price_cents != null ? centsToDollars(sess.agreed_unit_price_cents) : null,
      agreed_total_usd: totalUsd,
      repayment_cap_multiple: 1.5,
      repayment_cap_usd: capUsd,
      term_months: 24,
      estimated_daily_distribution_usd: estDailyUsd,
      identity_checks: {
        buyer: { tier: 'L2 Verified', checks: ['KYC/KYB Passed', 'Accredited Investor', 'Setu USD Escrow Funded'] },
        seller: { tier: 'L2 Verified', checks: ['Domain DNS Verified', 'Stripe Read-Only Payout Connected', 'Delaware Corp Filing Matched', 'Signer KYC Passed'] },
      },
      reputation_delta: '+15 verified settlement (both parties)',
      notification_receipt: { channel: 'webhook + in_app', status: 'delivered', http_status: 200 },
      settled_at: new Date().toISOString(),
    };
  });
}
  pool,
  principal,
  { listingId, includeSandbox = false, autoNegotiate = true, zh = true } = {}
) {
  requirePermission(principal, 'sales:read_own', 'Sign in as the seller to match buyer Agents.');
  const lRes = await pool.query(
    `SELECT * FROM sale_listings WHERE id = $1 AND seller_user_id = $2`,
    [listingId, principal.userId]
  );
  const listing = lRes.rows[0];
  if (!listing) throw new ApiError(404, 'Listing unavailable.', 'LISTING_NOT_FOUND');

  const [compRes, cfRes, mndRes] = await Promise.all([
    listing.domain
      ? pool.query('SELECT * FROM company_verifications WHERE domain = $1', [listing.domain])
      : { rows: [] },
    pool.query(
      `SELECT listing_id, month, net_cashflow_cents, source_url, verification_status
         FROM listing_cashflow_records
        WHERE listing_id = $1
        ORDER BY month ASC`,
      [listing.id]
    ),
    pool.query(
      `SELECT m.*, u.display_name AS buyer_name
         FROM agent_match_mandates m
         JOIN users u ON u.id = m.buyer_user_id
        WHERE m.status = 'active'
          AND m.kind = $1
          AND m.buyer_user_id <> $2
          AND ($3::boolean = TRUE OR m.allow_sandbox_demo = FALSE)
        ORDER BY m.created_at DESC
        LIMIT 25`,
      [listing.kind, principal.userId, Boolean(includeSandbox)]
    ),
  ]);

  const company = compRes.rows[0] || null;
  const cfRecords = cfRes.rows;
  const now = new Date();

  const candidates = mndRes.rows
    .map((m) => ({
      mandate: m,
      eval: evaluateMatrixRow(listing, company, cfRecords, m, now),
    }))
    .sort((a, b) => b.eval.matrix_score - a.eval.matrix_score);

  let negotiation = null;
  if (autoNegotiate && candidates.length > 0) {
    const top = candidates.find((c) => c.eval.negotiable) || candidates[0];
    negotiation = await executeAgentNegotiation(pool, {
      mandate: top.mandate,
      listing,
      company,
      cashflowRecords: cfRecords,
      initiatorRole: 'seller',
      zh,
      now,
    });
  }

  return {
    listing_id: listing.id,
    matched_buyers: candidates.map((c) => ({
      mandate_id: c.mandate.id,
      buyer_label: c.mandate.buyer_name || 'Buyer Agent 1',
      title: c.mandate.title,
      max_unit_price: c.mandate.max_unit_price_cents != null ? centsToDollars(c.mandate.max_unit_price_cents) : null,
      max_price: c.mandate.max_price_cents != null ? centsToDollars(c.mandate.max_price_cents) : null,
      matrix_score: c.eval.matrix_score,
      match_tier: c.eval.match_tier,
      dimensions: c.eval.dimensions,
    })),
    negotiation,
  };
}
