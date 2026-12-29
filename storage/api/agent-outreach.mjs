// Authenticated Exchange Agent Seller Sourcing & Outreach API.
// Lets any signed-in Exchange member match verified sellers, compose compliant
// bilingual Gmail & LinkedIn outreach drafts, log outreach activity to Postgres,
// and check recent 14-day domain collision status before contacting a seller.

import { recordAuditEvent } from './audit.mjs';
import { requireAuth } from './auth.mjs';
import { ApiError, newId } from './errors.mjs';

const VALID_CHANNELS = new Set(['gmail', 'email', 'linkedin', 'x']);
const VALID_STATUSES = new Set(['drafted', 'email_sent', 'linkedin_contacted', 'replied', 'onboarded', 'opted_out']);

function cleanDomain(raw) {
  const v = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0];
  if (!v || v.length > 253 || !/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(v)) {
    throw new ApiError(400, 'Enter a valid seller company domain.', 'INVALID_DOMAIN');
  }
  return v;
}

function cleanText(val, maxLen = 500) {
  return String(val ?? '').trim().slice(0, maxLen);
}

/**
 * Generates compliant bilingual email + LinkedIn outreach copy (<=300 chars for LinkedIn connect)
 * aligned strictly with exchange.loka.cash public terms (no principal-investing claims,
 * no guaranteed returns, no off-policy fee promises).
 */
export function buildSellerOutreachCopy({
  companyName,
  domain,
  founderName = '',
  sector = '',
  mrrUsd = null,
  senderName = '',
  senderCompany = '',
  objective = 'onboard',
}) {
  const name = cleanText(companyName, 100) || domain;
  const founderFirst = cleanText(founderName, 80).split(/[,&/]| and /i)[0].trim();
  const greetingEn = founderFirst ? `Hi ${founderFirst},` : `Hi ${name} team,`;
  const greetingZh = founderFirst ? `${founderFirst} 您好，` : `${name} 团队您好，`;
  const mrrNum = Number(mrrUsd);
  const mrrLabel = Number.isFinite(mrrNum) && mrrNum > 0
    ? `$${Math.round(mrrNum).toLocaleString('en-US')}/mo`
    : null;
  const senderSigEn = [cleanText(senderName, 60), cleanText(senderCompany, 80)].filter(Boolean).join(' · ') || 'Verified Member · Loka Exchange';
  const senderSigZh = [cleanText(senderName, 60), cleanText(senderCompany, 80)].filter(Boolean).join(' · ') || 'Loka 交易所认证成员';

  const isAcquire = objective === 'acquire';
  const subjectEn = isAcquire
    ? `Cash-flow acquisition / financing inquiry for ${name} via Loka Exchange`
    : `Invitation to list ${name} on Loka Cash Flow Exchange`;
  const subjectZh = isAcquire
    ? `关于 ${name} 的现金流撮合与合作咨询（Loka 交易所）`
    : `邀请 ${name} 入驻 Loka 现金流交易所对接合格买方`;

  const tractionEn = mrrLabel
    ? `We noticed ${name}'s verified revenue traction (${mrrLabel}${sector ? ` in ${sector}` : ''}) on the Loka directory.`
    : `We came across ${name}${sector ? ` (${sector})` : ''} on the Loka Cash Flow Exchange directory.`;
  const tractionZh = mrrLabel
    ? `在 Loka 现金流交易所名录中关注到 ${name}（${sector ? `${sector} · ` : ''}月流水约 ${mrrLabel}），经营数据非常扎实。`
    : `在 Loka 现金流交易所名录中关注到 ${name}${sector ? `（${sector}）` : ''}，业务方向与我们的买方需求高度匹配。`;

  const bodyEn = isAcquire
    ? `${greetingEn}\n\n${tractionEn}\n\nWe are actively reviewing verified cash-flow businesses and non-dilutive revenue-share opportunities on Loka Exchange (https://exchange.loka.cash). If you are open to a confidential buyer introduction — either for a cash-flow slice or a full sale — you can claim your profile and review incoming interest directly on the exchange. Standard terms and closing fees follow the published exchange schedule; all details remain confidential pending mutual consent.\n\nWould you be open to a quick 10-minute intro this week?\n\nBest,\n${senderSigEn}`
    : `${greetingEn}\n\n${tractionEn}\n\nLoka Cash Flow Exchange (https://exchange.loka.cash) connects verified revenue-generating companies with qualified institutional and individual buyers for non-dilutive cash-flow financing or full acquisitions. Listing is self-serve with read-only revenue verification, and introductions only proceed after your explicit approval.\n\nHappy to share matched buyer criteria for ${name} if you'd like to explore onboarding.\n\nBest,\n${senderSigEn}`;

  const bodyZh = isAcquire
    ? `${greetingZh}\n\n${tractionZh}\n\n我们正在 Loka 现金流交易所（https://exchange.loka.cash）重点对接具备真实核验现金流的优质项目（支持非稀释现金流融资或整盘收购）。如贵司有意向了解买方报价与撮合流程，可直接登录交易所认领项目并查看匹配需求；全部沟通均在双方确认后才开放联系方式，并严格遵循交易所公开协议与费率标准。\n\n请问本周是否方便安排 10 分钟简短沟通？\n\n此致\n${senderSigZh}`
    : `${greetingZh}\n\n${tractionZh}\n\nLoka 现金流交易所（https://exchange.loka.cash）帮助拥有稳定现金流的科技/AI 公司直接对接合格买方（支持非稀释现金流融资或整盘退出）。项目入驻采用只读营收核验，且仅在贵司明确同意后才会向买方开放联系方式。\n\n如您有兴趣了解当前与 ${name} 匹配的买方画像，回复即可为您同步对接清单。\n\n此致\n${senderSigZh}`;

  // LinkedIn connection notes must stay strictly <= 300 characters.
  const linkedinNoteEn = `${greetingEn} Saw ${name}${mrrLabel ? ` (${mrrLabel})` : ''} on Loka Cash Flow Exchange. We're connecting verified revenue founders with qualified buyers for non-dilutive cash-flow financing or acquisition intros (mutual-consent only). Open to connecting?`.slice(0, 295);
  const linkedinNoteZh = `${greetingZh}在 Loka 现金流交易所关注到 ${name}${mrrLabel ? `（${mrrLabel}）` : ''}。目前平台有匹配的合格买方关注该赛道（支持非稀释现金流融资或整盘对接，双向确认后才交换信息），希望能加个好友交流。`.slice(0, 295);

  const searchTerms = [founderFirst, name, 'Founder OR CEO'].filter(Boolean).join(' ');
  const linkedinSearchUrl = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(searchTerms)}`;

  return {
    domain,
    company_name: name,
    founder_name: cleanText(founderName, 120),
    subject_en: subjectEn,
    subject_zh: subjectZh,
    body_en: bodyEn,
    body_zh: bodyZh,
    linkedin_note_en: linkedinNoteEn,
    linkedin_note_zh: linkedinNoteZh,
    linkedin_search_url: linkedinSearchUrl,
  };
}

/**
 * Generates a LokaChat-style 100x Swarm expansion plan (parallel platform queries
 * across Email, LinkedIn X-Ray, X/Twitter, and Verified Graph) + 3-turn
 * Twin ↔ Seller Pre-Chat transcript, objections resolved, and warm intro drafts.
 */
export function buildTwinPreChat({
  companyName,
  domain,
  founderName = '',
  sector = '',
  mrrUsd = null,
  directEmail = '',
  directLinkedin = '',
  directX = '',
  senderName = '',
  query = '',
  lang = 'en',
}) {
  const copy = buildSellerOutreachCopy({
    companyName,
    domain,
    founderName,
    sector,
    mrrUsd,
    senderName,
    objective: /buy|acquire|买|收购/i.test(query) ? 'acquire' : 'onboard',
  });
  const isZh = lang === 'zh' || /[\u4e00-\u9fff]/.test(query);
  const name = copy.company_name;
  const founder = copy.founder_name || `${name} Founder`;
  const first = founder.split(/[,&/]| and /i)[0].trim();
  const mrrNum = Number(mrrUsd);
  const mrrText = Number.isFinite(mrrNum) && mrrNum > 0 ? `$${Math.round(mrrNum).toLocaleString('en-US')}/mo` : 'verified recurring revenue';
  const myTwin = senderName ? `${cleanText(senderName, 40)}'s Exchange Twin` : 'Loka Exchange Twin';
  const targetTwin = `${first}'s Twin (${name})`;

  const recommendedChannel = directEmail ? 'gmail' : directLinkedin ? 'linkedin' : directX ? 'x' : 'linkedin';

  const turns = isZh
    ? [
        {
          round: 1,
          speaker: 'my_twin',
          speaker_name: myTwin,
          role: '买方 / 入驻撮合分身',
          message: `你好 ${first} 的分身：我们关注到 ${name}${sector ? `（${sector}）` : ''} 具备扎实经营流水（${mrrText}）。希望确认贵司是否开放「非稀释现金流融资」或「买方定向引荐」，全部流程在双方明确同意后才交换联系方式。`,
        },
        {
          round: 2,
          speaker: 'target_twin',
          speaker_name: targetTwin,
          role: '卖家项目方分身',
          message: `收到。${name} 核心关注三点：1）不愿公开泄露客户明细；2）不想被低质量中介打扰；3）优先看已核验资金实力或能快速推进的买方。`,
        },
        {
          round: 3,
          speaker: 'my_twin',
          speaker_name: myTwin,
          role: '买方 / 入驻撮合分身',
          message: `完全契合：Loka 交易所支持脱敏展示与只读营收核验，买方需先提交明确条件并经贵司手动批准后才开放邮箱，无任何强制排他或隐藏费用。已为你准备好可直接发送的暖启动邮件与领英短消息。`,
        },
      ]
    : [
        {
          round: 1,
          speaker: 'my_twin',
          speaker_name: myTwin,
          role: 'Exchange Sourcing Twin',
          message: `Hi ${first}'s Twin — we spotted ${name}${sector ? ` (${sector})` : ''} with strong operating traction (${mrrText}). Checking if the team is open to confidential non-dilutive cash-flow financing or qualified buyer introductions on Loka Exchange.`,
        },
        {
          round: 2,
          speaker: 'target_twin',
          speaker_name: targetTwin,
          role: 'Seller Founder Twin',
          message: `Open to hearing concrete interest as long as: (1) customer details stay private until mutual consent, (2) buyers are pre-qualified, and (3) there is zero equity dilution unless we choose a full sale.`,
        },
        {
          round: 3,
          speaker: 'my_twin',
          speaker_name: myTwin,
          role: 'Exchange Sourcing Twin',
          message: `Aligned on all three — Loka uses read-only revenue verification, keeps contact details gated until your explicit approval, and follows published exchange terms. Ready to hand off a concise warm intro via ${recommendedChannel.toUpperCase()}.`,
        },
      ];

  const objectionsResolved = isZh
    ? ['隐私保护：双方确认前隐藏联系方式', '只读核验：无需移交账号控制权', '合规透明：遵循主站公开协议与费率']
    : ['Privacy gated until mutual consent', 'Read-only revenue check (zero custody)', 'Published exchange terms · zero lock-in'];

  const xDmEn = `Hi ${first} — our Exchange Twin pre-matched ${name}${mrrNum > 0 ? ` (${mrrText})` : ''} with qualified buyers on Loka Exchange (non-dilutive cash-flow or full exit, mutual consent only). Open to a quick 2-min overview?`.slice(0, 275);
  const xDmZh = `${first} 你好，Loka 交易所分身已为 ${name} 预匹配到关注该赛道的合格买方（非稀释现金流或整盘均可，双向确认后才交换信息），方便发您 1 分钟概览吗？`.slice(0, 275);

  return {
    domain: copy.domain,
    company_name: name,
    founder_name: founder,
    recommended_channel: recommendedChannel,
    synergy_summary: isZh
      ? `分身预沟通完成（3 轮）：已对齐隐私门禁、只读核验与非稀释条款，建议优先通过 ${recommendedChannel.toUpperCase()} 发起暖启动。`
      : `Twin pre-chat aligned (3 turns): privacy gate, read-only verification & non-dilutive terms cleared. Recommended warm reach: ${recommendedChannel.toUpperCase()}.`,
    turns,
    objections_resolved: objectionsResolved,
    warm_intro_email: {
      subject_en: copy.subject_en,
      subject_zh: copy.subject_zh,
      body_en: copy.body_en,
      body_zh: copy.body_zh,
    },
    warm_intro_linkedin: {
      note_en: copy.linkedin_note_en,
      note_zh: copy.linkedin_note_zh,
      profile_url: directLinkedin || copy.linkedin_search_url,
      is_direct_profile: Boolean(directLinkedin),
    },
    warm_intro_x: {
      dm_en: xDmEn,
      dm_zh: xDmZh,
      profile_url: directX || `https://x.com/search?q=${encodeURIComponent(`${first} ${name}`)}&f=user`,
    },
  };
}

/**
 * Lists the signed-in member's own outreach records AND returns anonymized
 * 14-day domain collision metadata so team members do not double-email the same seller.
 */
export async function listAgentOutreach(pool, principal, { limit = 60 } = {}) {
  requireAuth(principal);
  const capped = Math.min(200, Math.max(1, Number(limit) || 60));

  const [mineRes, recentDomainsRes] = await Promise.all([
    pool.query(
      `SELECT id, domain, company_name, founder_name, channel, target_address,
              subject, status, note, created_at, updated_at
         FROM agent_seller_outreach
        WHERE user_id = $1
        ORDER BY updated_at DESC
        LIMIT $2`,
      [principal.userId, capped]
    ),
    pool.query(
      `SELECT lower(domain) AS domain,
              MAX(updated_at) AS last_contacted_at,
              COUNT(*)::int AS touch_count,
              BOOL_OR(user_id = $1) AS touched_by_me,
              ARRAY_AGG(DISTINCT channel) AS channels
         FROM agent_seller_outreach
        WHERE updated_at >= NOW() - INTERVAL '14 days'
          AND status <> 'drafted'
        GROUP BY lower(domain)`,
      [principal.userId]
    ),
  ]);

  const recentByDomain = {};
  for (const row of recentDomainsRes.rows) {
    recentByDomain[row.domain] = {
      last_contacted_at: row.last_contacted_at,
      touch_count: row.touch_count,
      touched_by_me: row.touched_by_me,
      channels: row.channels || [],
    };
  }

  return {
    ok: true,
    records: mineRes.rows,
    recent_by_domain: recentByDomain,
  };
}

/**
 * Logs a seller outreach action (Gmail compose / Email / LinkedIn / X) for the
 * authenticated user, with collision check summary and immutable audit trail.
 */
export async function recordAgentOutreach(pool, principal, body = {}) {
  requireAuth(principal);
  const domain = cleanDomain(body.domain);
  const companyName = cleanText(body.company_name || domain, 120);
  const founderName = cleanText(body.founder_name || '', 120);
  const channel = String(body.channel || 'gmail').trim().toLowerCase();
  if (!VALID_CHANNELS.has(channel)) {
    throw new ApiError(400, 'Invalid outreach channel. Use gmail, email, linkedin, or x.', 'INVALID_CHANNEL');
  }
  const defaultStatus = channel === 'linkedin' ? 'linkedin_contacted' : 'email_sent';
  const status = VALID_STATUSES.has(String(body.status || '').trim().toLowerCase())
    ? String(body.status).trim().toLowerCase()
    : defaultStatus;
  const targetAddress = cleanText(body.target_address || '', 260);
  const subject = cleanText(body.subject || '', 220);
  const messagePreview = cleanText(body.message_preview || '', 600);
  const note = cleanText(body.note || '', 300);

  // Check if another member already reached out in the past 14 days (non-blocking warning returned)
  const collisionRes = await pool.query(
    `SELECT COUNT(*)::int AS other_touches, MAX(updated_at) AS last_touch
       FROM agent_seller_outreach
      WHERE lower(domain) = $1
        AND user_id <> $2
        AND status <> 'drafted'
        AND updated_at >= NOW() - INTERVAL '14 days'`,
    [domain, principal.userId]
  );

  const id = newId('out');
  const { rows } = await pool.query(
    `INSERT INTO agent_seller_outreach
       (id, user_id, domain, company_name, founder_name, channel, target_address, subject, message_preview, status, note)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id, domain, company_name, founder_name, channel, target_address, subject, status, note, created_at, updated_at`,
    [id, principal.userId, domain, companyName, founderName, channel, targetAddress, subject, messagePreview, status, note]
  );

  await recordAuditEvent(pool, {
    entityType: 'agent_seller_outreach',
    entityId: id,
    action: 'seller_outreach_logged',
    toStatus: status,
    actorUserId: principal.userId,
    actorRole: 'member',
    metadata: { domain, channel, status },
  });

  const collision = collisionRes.rows[0];
  return {
    ok: true,
    record: rows[0],
    collision_warning: collision && collision.other_touches > 0
      ? {
          other_touches_14d: collision.other_touches,
          last_touch_at: collision.last_touch,
        }
      : null,
  };
}

/**
 * Updates status/note of an outreach record owned by the authenticated user.
 */
export async function updateAgentOutreachStatus(pool, principal, outreachId, body = {}) {
  requireAuth(principal);
  const id = String(outreachId || '').trim();
  if (!id || id.length > 100) throw new ApiError(400, 'Invalid outreach ID.', 'INVALID_ID');
  const status = String(body.status || '').trim().toLowerCase();
  if (!VALID_STATUSES.has(status)) {
    throw new ApiError(400, 'Invalid status.', 'INVALID_STATUS');
  }
  const note = body.note != null ? cleanText(body.note, 300) : null;

  const { rows } = await pool.query(
    `UPDATE agent_seller_outreach
        SET status = $3,
            note = COALESCE($4, note),
            updated_at = NOW()
      WHERE id = $1 AND user_id = $2
      RETURNING id, domain, company_name, founder_name, channel, target_address, subject, status, note, created_at, updated_at`,
    [id, principal.userId, status, note]
  );
  if (!rows[0]) {
    throw new ApiError(404, 'Outreach record not found.', 'NOT_FOUND');
  }

  await recordAuditEvent(pool, {
    entityType: 'agent_seller_outreach',
    entityId: id,
    action: 'seller_outreach_status_updated',
    toStatus: status,
    actorUserId: principal.userId,
    actorRole: 'member',
    metadata: { domain: rows[0].domain, status },
  });

  return { ok: true, record: rows[0] };
}
