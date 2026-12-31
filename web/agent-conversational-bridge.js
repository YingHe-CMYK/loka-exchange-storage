// Authenticated exchange requests. Only server records may change a transaction's status.
(() => {
  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd = (n) =>
    '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ENABLE_PARTNER_UI = true;
  const useServerV2 = true;
  const params = new URLSearchParams(location.search);
  const ref = (params.get('ref') || '').trim().toUpperCase();
  const validRef = code => typeof code === 'string' && /^[A-Z0-9][A-Z0-9_-]{2,19}$/.test(code) && code !== 'LOKA-MARKET';
  const activePartnerRef = validRef(ref) ? ref : '';
  const invalidReply = () => new Error('The exchange did not confirm this request. Check your account before trying again.');
  const validId = id => typeof id === 'string' && /^[a-z0-9_-]{1,128}$/i.test(id);
  const live = row => row && !row.is_demo && !row.is_sandbox_agent && !row.is_sandbox_counterparty &&
    !row.allow_sandbox_demo && !row.is_sandbox_demo && !/^(demo|sample|test|sandbox)[-_]/i.test(row.id || '');
  function records(data, key) {
    if (!Array.isArray(data?.[key])) throw invalidReply();
    return data[key].filter(live);
  }
  async function v2Api(path, body) {
    if (!useServerV2 || !path.startsWith('/api/v2/')) throw invalidReply();
    const request = new AbortController();
    const timer = setTimeout(() => request.abort(), 20000);
    try {
      const response = await fetch(path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: request.signal,
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.error || data?.ok === false) {
        const message = response.status === 401 ? 'Sign in to continue with your exchange account.'
          : response.status >= 500 ? 'The exchange service is unavailable. Check your account before retrying.'
          : path.startsWith('/api/v2/partners/') ? 'Partner request unsuccessful. Check your details and try again.'
          : String(data?.error?.message || data?.error || data?.message || 'The exchange rejected this request.').slice(0, 300);
        throw Object.assign(new Error(message), { status: response.status });
      }
      if (!data || Array.isArray(data) || typeof data !== 'object' || !live(data)) throw invalidReply();
      return data;
    } catch (err) {
      if (err.name === 'AbortError' || err instanceof TypeError) throw invalidReply();
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
  function errorHtml(err) {
    return `<div class="acb-error" role="alert">${esc(err.message)}
      ${err.status === 401 ? '<button class="acb-btn primary" type="button" data-acb-signin>Sign in</button>' : ''}</div>`;
  }
  const customerTerms = item => item.kind === 'unit'
    ? `${esc(item.available_units)} units available · ${usd(item.unit_price)} each` : `Whole business · ${usd(item.asking)}`;
  const heading = (name, caption = '') => `<div class="acb-head"><strong>${esc(name)}</strong></div>${caption ? `<div class="acb-note">${esc(caption)}</div>` : ''}`;
  const label = text => esc(String(text || '').replaceAll('_', ' '));

  function parseNumberWithScale(numStr, unitStr) {
    const base = Number(String(numStr).replace(/,/g, ''));
    if (!Number.isFinite(base) || base <= 0) return null;
    const mult = { k: 1000, m: 1000000, 万: 10000, 千: 1000 }[(unitStr || '').toLowerCase()] || 1;
    const val = base * mult;
    return val > 0 && val <= 1e12 ? Number(val.toFixed(2)) : null;
  }

  function extractMoney(text, pattern) {
    const m = text.match(new RegExp(pattern, 'i'));
    if (!m) return null;
    return parseNumberWithScale(m[1], m[2]);
  }

  function detectForeignCurrency(text) {
    return /[€£¥￥]|\b(?:CNY|RMB|EUR|GBP|CAD|AUD|HKD|AI[\s_-]?USD)\b|人民币|欧元|英镑|港币|AI\s*美元/i.test(text);
  }

  function parseFounderAgeConstraint(text) {
    const under = text.match(/(?:under|below|<=|≤|不超过|小于|低于|不到)\s*(\d{2})\s*(?:yo|years?\s*old|岁)?/i);
    if (under) return { min: 18, max: Number(under[1]) };
    const exactAge = text.match(/(\d{2})\s*(?:yo\b|years?\s*old|岁(?:左右|小年轻|上下|出头|的|年轻)?)/i);
    if (exactAge) {
      const n = Number(exactAge[1]);
      if (/(?:founder|run\b|卖|出售|我是一家)/i.test(text)) return { min: n, max: n };
      return { min: Math.max(18, n - 2), max: Math.min(35, n + 9) };
    }
    if (/(?:20s|twenties|young founders?|二十多岁|20多岁|小年轻|年轻创始人)/i.test(text)) {
      return { min: 18, max: 29 };
    }
    const plainAge = text.match(/(?:founder|创始人)\s*(?:age|年龄)?\s*(?:is|为|是|:|：)?\s*(\d{2})\s*(?:yo|岁)?/i);
    if (plainAge) {
      const n = Number(plainAge[1]);
      return { min: n, max: n };
    }
    return null;
  }

  function parseExpiryDate(raw) {
    const text = raw.normalize('NFKC');
    const iso = text.match(/\b(20\d{2}-\d{2}-\d{2})(?:T(\d{2}:\d{2}:\d{2}(?:\.\d{3})?)Z)?\b/);
    if (iso) return `${iso[1]}T${iso[2] || '23:59:59'}Z`;
    const cnDate = text.match(/(20\d{2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/);
    if (cnDate) {
      return `${cnDate[1]}-${String(Number(cnDate[2])).padStart(2, '0')}-${String(Number(cnDate[3])).padStart(2, '0')}T23:59:59Z`;
    }
    const relDays = text.match(/(?:valid(?: for)?|expires? in|有效期|有效)\s*(?:为|是|:|：)?\s*(\d{1,3})\s*(?:days?|天|日)/i);
    if (relDays) return new Date(Date.now() + Number(relDays[1]) * 86400_000).toISOString().replace(/\.\d{3}Z$/, 'Z');
    const relMonths = text.match(/(?:valid(?: for)?|expires? in|有效期|有效)\s*(?:为|是|:|：)?\s*(\d{1,2})\s*(?:months?|个?月)/i);
    if (relMonths) {
      const dt = new Date();
      dt.setUTCMonth(dt.getUTCMonth() + Number(relMonths[1]));
      return dt.toISOString().replace(/\.\d{3}Z$/, 'Z');
    }
    return null;
  }

  function parseSector(text) {
    const direct = text.match(/\b(AI4Life|B2B SaaS|B2C SaaS|SaaS|Fintech|Healthcare|Education|Ecommerce|Productivity|AI)\b/i)?.[1];
    if (direct) return direct;
    const cn = [
      ['生命科学', 'AI4Life'],
      ['生物科技', 'AI4Life'],
      ['医疗', 'Healthcare'],
      ['教育', 'Education'],
      ['电商', 'Ecommerce'],
      ['金融科技', 'Fintech'],
      ['人工智能', 'AI'],
    ];
    return cn.find(([k]) => text.includes(k))?.[1] || '';
  }

  function parseRegion(text) {
    const states = [
      [/delaware|特拉华|德拉瓦/i, 'Delaware'],
      [/california|加州|加利福尼亚/i, 'California'],
      [/new york|纽约/i, 'New York'],
      [/texas|德州/i, 'Texas'],
    ];
    return states.find(([re]) => re.test(text))?.[1] || '';
  }

  function parseSchool(text) {
    if (/stanford|斯坦福/i.test(text)) return 'Stanford';
    if (/\bMIT\b|麻省理工/i.test(text)) return 'MIT';
    if (/harvard|哈佛/i.test(text)) return 'Harvard';
    return '';
  }

  function parseBuyMandate(raw, prior = {}) {
    const text = raw.normalize('NFKC').replace(/(\d),(?=\d{3}(?:\D|$))/g, '$1');
    const criteriaText = text.replace(/\b[a-z0-9][a-z0-9-]*\.(?:com|net|org|io|app|ai|dev|co|tech|bio|xyz)\b/gi,'')
      .replace(/cash[ -]?flow\s+units?/gi, 'units');
    const c = window.LokaProjects?.criteria?.(criteriaText, prior.criteria || {}) || {};
    const moneySrc = /(?:US\$|USD\s*|\$)?\s*(\d+(?:\.\d+)?)\s*(万|千|[km]\b)?(?:\s*(?:USD|dollars?|美元|美金|块钱|块))?/i.source;
    const isWhole = /whole[ -]?business|acquire\s+the\s+entire|收购整家|整购|整家公司/i.test(text);
    const isUnit =
      !isWhole &&
      (/\b(?:units?|slices?|per\s+(?:unit|slice|share))\b|每份|按份|份额|现金流份额|收入分成|切片|块钱|块/i.test(text) ||
        c.limit != null ||
        c.cash ||
        c.factor != null ||
        prior.kind === 'unit' ||
        !/budget\s*\$?\d+00000|预算\s*\d+\s*万/i.test(text));
    const kind = isUnit ? 'unit' : 'business';
    const rightTypes =
      kind === 'unit'
        ? /revenue[_ -]?share|收入分成/i.test(text)
          ? ['revenue_share_unit']
          : ['cashflow_unit', 'revenue_share_unit']
        : ['whole_business'];

    const sector = c.topic || parseSector(criteriaText) || prior.sector || '';
    const region = c.region || parseRegion(text) || prior.region || '';
    const school = c.school || parseSchool(text) || prior.school || '';
    const age = parseFounderAgeConstraint(text);
    const unitLimit =
      c.limit ??
      extractMoney(text, '(?:up\\s+to|max(?:imum)?|under|<=|≤|每份|单价|最多|最高|不超过|出价)\\s*(?:最高|最多|不超过|出价|为|是)?\\s*' + moneySrc + '\\s*(?:per\\s+unit|/unit|/份)?') ??
      prior.max_unit_price ??
      null;
    const maxPrice =
      kind === 'business'
        ? extractMoney(text, '(?:budget|up\\s+to|under|预算|出价|总价|上限)\\s*(?:of|is|为|是|不超过|最多|最高|≤|:|：)?\\s*' + moneySrc) ||
          prior.max_price ||
          null
        : null;
    const minMrr = extractMoney(text, '(?:MRR|monthly\\s+recurring\\s+revenue)\\s*(?:>=|≥|at\\s+least|over|至少|不低于)?\\s*' + moneySrc) || prior.min_mrr || null;
    const unitsMatch = text.match(/(?:buy(?:ing)?|want|acquire|at\s+least|买|要|认购)\s*(\d{1,9})\s*(?:cash\s*flow\s*)?(?:units?|slices?|份)/i);

    return {
      title: text.slice(0, 140),
      raw_query: text.slice(0, 1200),
      kind,
      domain: text.match(/\b[a-z0-9][a-z0-9-]*\.(?:com|net|org|io|app|ai|dev|co|tech|bio|xyz)\b/i)?.[0]?.toLowerCase() || prior.domain || null,
      right_types: rightTypes,
      sector,
      exact_sector: Boolean(c.exact),
      region,
      school,
      require_school: Boolean(c.requireSchool),
      max_founder_age: age?.max ?? prior.max_founder_age ?? null,
      min_founder_age: age?.min ?? prior.min_founder_age ?? null,
      desired_units: unitsMatch ? Number(unitsMatch[1]) : prior.desired_units ?? null,
      currency: 'USD',
      max_price: kind === 'business' ? maxPrice : null,
      max_unit_price: kind === 'unit' ? unitLimit : null,
      min_available_units: kind === 'unit' ? (unitsMatch ? Number(unitsMatch[1]) : prior.min_available_units ?? null) : null,
      min_mrr: minMrr,
      cashflow_required: Boolean(c.cash || c.months || c.factor || /growth|3x|3倍|cash\s*flow|现金流/i.test(criteriaText)),
      cashflow_months: c.months || (c.cash || c.factor || /3\s*[x×倍]/i.test(text) ? 2 : null),
      cashflow_factor: c.factor || (/3\s*[x×倍]/i.test(text) ? 3 : c.cash ? 1 : null),
      allow_sandbox_demo: false,
      criteria: c,
    };
  }

  function parseSellDraft(raw, prior = {}) {
    const text = raw.normalize('NFKC').replace(/(\d),(?=\d{3}(?:\D|$))/g, '$1');
    const draft = { ...prior };
    const moneySrc = /(?:US\$|USD\s*|\$)?\s*(\d+(?:\.\d+)?)\s*(万|千|[km]\b)?(?:\s*(?:USD|dollars?|美元|美金|块钱|块))?/i.source;

    const unitCue = /\b(?:units?|slices?|cashflow_unit|revenue_share_unit)\b|按份|每份|份额|现金流份额|收入分成|切片|块钱|块/i.test(text);
    const wholeCue = /whole[ -]?business|sell\s+entire\s+company|整家|整购|全部出售/i.test(text);
    if (unitCue) {
      draft.kind = 'unit';
      draft.right_type = /revenue[_ -]?share|收入分成/i.test(text) ? 'revenue_share_unit' : 'cashflow_unit';
    } else if (wholeCue) {
      draft.kind = 'business';
      draft.right_type = 'whole_business';
    }

    const domMatch = text.match(/\b([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:ai|bio|io|com|co|so|dev|app|xyz|org|net|tech))\b/i);
    if (domMatch) draft.domain = domMatch[1].toLowerCase();

    const nameMatch =
      text.match(/(?:I run|company(?:\s+name)?|list|sell(?:ing)?)\s+([A-Z][A-Za-z0-9 .&-]{1,40}?)(?=\s*[(（,，。]|$|\s+(?:in\b|AI4Life|SaaS|AI|sector))/i) ||
      text.match(/(?:叫|公司(?:名|名称)?|项目(?:名|名称)?)\s*(?:为|是|:|：)?\s*([A-Za-z0-9 .&-]{2,40}?)(?=[（(,，。\s]|$)/);
    if (nameMatch?.[1] && !/^(my company|company|cash flow|units?)$/i.test(nameMatch[1].trim())) {
      draft.name = nameMatch[1].trim();
    }

    const sector = parseSector(domMatch ? text.replace(domMatch[0], '') : text);
    if (sector) draft.sector = sector;
    const region = parseRegion(text);
    if (region) draft.jurisdiction = region;
    const school = parseSchool(text);
    if (school) draft.founder_school = school;
    const age = parseFounderAgeConstraint(text);
    if (age) {
      draft.founder_age_min = age.min;
      draft.founder_age_max = age.max;
    }

    const unitsMatch = text.match(/(?:selling|sell|list(?:ing)?|offer(?:ing)?|出售|挂牌|卖)?\s*(\d{1,9})\s*(?:cash\s*flow\s*)?(?:units?|slices?|份)/i);
    if (unitsMatch) {
      draft.available_units = Number(unitsMatch[1]);
      draft.kind = 'unit';
      draft.right_type = draft.right_type || 'cashflow_unit';
    }

    const unitPrice =
      extractMoney(text, '(?:at|price(?:d)?\\s+at|每份|单价|想卖|报价)\\s*' + moneySrc + '\\s*(?:per\\s+unit|/unit|/份)?') ||
      extractMoney(text, moneySrc + '\\s*(?:/|per)\\s*(?:unit|份)');
    if (unitPrice !== null && draft.kind !== 'business' && (draft.kind === 'unit' || unitPrice <= 1000)) {
      draft.unit_price = unitPrice;
      draft.kind = 'unit';
      draft.right_type = draft.right_type || 'cashflow_unit';
    } else if (unitPrice !== null && draft.kind === 'business') {
      draft.asking = unitPrice;
    }

    const mrr =
      extractMoney(text, '(?:MRR|月收入)\\s*(?:of|is|为|是|:|：)?\\s*' + moneySrc) ||
      extractMoney(text, moneySrc + '\\s*MRR');
    if (mrr !== null) draft.mrr = mrr;
    const marginMatch = text.match(/(?:margin|利润率)\s*(?:of|is|为|是|:|：)?\s*(-?\d+(?:\.\d+)?)\s*%?/i);
    if (marginMatch) draft.margin = Number(marginMatch[1]);

    const exp = parseExpiryDate(text);
    if (exp) draft.expires_at = exp;

    if (draft.kind === 'business') {
      const asking = extractMoney(text, '(?:business\\s+for|asking(?:\\s+price)?|整家公司售价)\\s*' + moneySrc);
      if (asking) draft.asking = asking;
    }
    return draft;
  }

  function detectIntent(raw, ctx) {
    const text = raw.normalize('NFKC').trim();
    if (/^(?:start over|reset|cancel|取消|重新开始)$/i.test(text)) return 'reset';
    if (ctx.sellDraft && /^(?:publish|confirm|confirm publish|确认发布|确认挂牌)$/i.test(text)) return 'sell_confirm';
    if (/my deals|settled deals|portfolio|certificates|我的成交|已成交|成交记录/i.test(text)) return 'status_deals';
    if (/pending|unfinished|delivery status|my notifications|alerts|未完成|提醒|通知|送达/i.test(text)) return 'status_alerts';
    if (/my listings|seller inbox|我的挂牌|买家请求/i.test(text)) return 'status_seller';

    const sellCue = /(?:I run\b|\bsell(?:ing)?\b|\blist my\b|offering\s+\d+|我是一家|我想卖|我要卖|出售|挂牌|发布卖单)/i.test(text);
    const buyCue = /(?:\bbuy(?:ing)?\b|\bacquire\b|\bpurchase\b|\blooking for\b|我想要买|我想买|我要买|收购|买入)/i.test(text);
    if (sellCue && !buyCue) return 'sell';
    if (ctx.sellDraft && !buyCue) return 'sell';
    if (buyCue) return 'buy';
    return 'buy';
  }


  function hitCard(hit, actionable = false) {
    const l = hit.listing;
    if (!live(l) || !validId(hit.id) || !validId(l.id) || !l.name || l.currency !== 'USD') return '';
    const requested = !!hit.promoted_deal_no;
    const available = l.listing_status === 'active' && (!l.expires_at || Date.parse(l.expires_at) > Date.now());
    const qualified = available && hit.match_status === 'qualified' && !requested;
    const verified = Object.entries(hit.checks || {}).filter(([,check]) => check?.status === 'met').map(([k]) => k);
    const waiting = Object.entries(hit.checks || {}).filter(([,check]) => check?.status === 'pending_verification').map(([k]) => k);
    const badge = requested ? hit.deal_status || 'request recorded' : available ? hit.match_status : 'listing inactive';
    return `<div class="acb-card"><div class="acb-card-top">
      <strong>${esc(l.name)}</strong><span class="acb-badge">${label(badge)}</span></div>
      <div class="acb-meta">${customerTerms(l)}${l.expires_at ? ' · Expires ' + esc(l.expires_at.slice(0, 10)) : ''}</div>
      ${verified.length ? `<div class="acb-note">Matches your criteria: ${label(verified.join(', '))}</div>` : ''}
      ${waiting.length ? `<div class="acb-note">Pending verification: ${label(waiting.join(', '))}</div>` : ''}
      ${requested ? `<div class="acb-note">Reference <code>${esc(hit.promoted_deal_no)}</code></div>` : ''}
      ${requested && available && hit.deal_status === 'seller_accepted' && hit.seller_email ? `<div class="acb-note">Seller: ${esc(hit.seller_email)}</div>` : ''}
      ${actionable && qualified ? `<form data-acb-request="${esc(hit.id)}">
        <label class="acb-check-row"><input type="checkbox" name="consent" required>
        <span>Request an introduction and share my account email if the seller accepts. No payment or transfer of rights.</span></label>
        <button type="submit" class="acb-btn primary">Request introduction</button></form>` : ''}
    </div>`;
  }
  async function workspace() {
    const [saved, matches] = await Promise.all([v2Api('/api/v2/matching/mandates'), v2Api('/api/v2/matching/hits')]);
    const mandates = records(saved, 'mandates');
    const hits = records(matches, 'hits').filter(h => mandates.some(m => m.id === h.mandate_id));
    const deals = hits.filter(h => h.promoted_deal_no).map(h => hitCard(h)).join('');
    const requests = mandates.map(m => `<div class="acb-card">
      <div class="acb-card-top"><strong>${esc(m.title || m.raw_query)}</strong><span class="acb-badge">${label(m.status)}</span></div>
      ${validId(m.id) ? `<div class="acb-actions"><button class="acb-btn" type="button" data-acb-view="${esc(m.id)}">View matches</button>
        ${['active','paused'].includes(m.status) ? `<button class="acb-btn" type="button" data-acb-status="${esc(m.id)}" data-next="${m.status === 'active' ? 'paused' : 'active'}">${m.status === 'active' ? 'Pause' : 'Resume'}</button>` : ''}</div>` : ''}</div>`).join('');
    return heading('Introductions', 'Payments are currently disabled. Introductions do not transfer ownership.') +
      (deals || '<div class="acb-note">No introductions requested yet.</div>') +
      heading('Saved searches') + (requests || '<div class="acb-note">No saved searches yet.</div>');
  }
  async function buyerResults(id, actionable = true) {
    const [saved, matches] = await Promise.all([
      v2Api('/api/v2/matching/mandates'), v2Api('/api/v2/matching/hits?mandate_id=' + encodeURIComponent(id))
    ]);
    const mandate = records(saved,'mandates').find(m => m.id === id);
    if (!mandate) throw invalidReply();
    const cards = records(matches,'hits').filter(h => h.mandate_id === id && (h.promoted_deal_no ||
      ['qualified', 'pending_verification'].includes(h.match_status))).map(h => hitCard(h, actionable && mandate.status === 'active')).join('');
    return heading(mandate.title || 'Your saved search', 'Search ' + mandate.status.replaceAll('_',' ') + ' · ' +
      (mandate.last_evaluated_at ? 'Last checked ' + new Date(mandate.last_evaluated_at).toLocaleString() : 'First check pending')) +
      (cards || '<div class="acb-note">No matching listings to show yet. Return to My deals to check this search.</div>') +
      `<div class="acb-actions"><button type="button" class="acb-btn" data-acb-view="${esc(id)}">Refresh matches</button></div>`;
  }

  function partnerPanel(data) {
    if (data.partner_program_enabled !== true || typeof data.enrolled !== 'boolean') {
      return heading('Partners', 'Partner applications and sharing are currently unavailable.');
    }
    const { compliance, partner, stats } = data;
    const approved = compliance?.status === 'APPROVED' && partner?.status === 'active';
    const blocked = compliance?.status === 'BLOCKED';
    if (blocked) return heading('Partners', 'This account is not eligible for the partner program.');
    if (!data.enrolled) {
      return heading('Become a partner', 'Choose your referral channel. You can share invitations once your account is active.') +
        `<form class="acb-fields" id="acbPartnerForm">
          <label>Partner type<select name="partner_type" required><option value="community">Community</option>
          <option value="kol">Creator / KOL</option><option value="tob">Platform / API</option></select></label>
          <label>Display name<input name="display_name" maxlength="100" required></label>
          <label>Organization (optional)<input name="organization" maxlength="120"></label>
          <label>Website (optional)<input type="url" name="channel_url" maxlength="250" placeholder="https://"></label>
          <button type="submit" class="acb-btn primary">Join program</button></form>`;
    }
    if (!approved) return heading('Partner account inactive', 'Invitations are unavailable for this account.');
    let content = heading('Invitation activity');
    const totals = [['Referred users', stats?.referred_users], ['Completed deals', stats?.settled_deals]];
    content += '<div class="acb-fields">' + totals.map(([name, count]) =>
      `<div class="acb-kv"><b>${name}</b><span>${Number.isSafeInteger(count) && count >= 0 ? count.toLocaleString('en-US') : 'Unavailable'}</span></div>`
    ).join('') + '</div>';
    if (compliance.can_share === true && validRef(partner.partner_code) &&
        data.invite_path === '/?ref=' + partner.partner_code) {
      const invite = new URL(data.invite_path, location.origin).href;
      content += `<div class="acb-actions"><input class="acb-invite" aria-label="Invitation link" readonly value="${esc(invite)}">
        <button type="button" class="acb-btn primary" data-acb-copy>Copy link</button></div>`;
    } else content += '<div class="acb-note">Invitations are currently disabled.</div>';
    return content;
  }


  async function sellerOverview() {
    const [mine, inbox] = await Promise.all([v2Api('/api/v2/rounds/sales/mine'), v2Api('/api/v2/rounds/introductions/mine')]);
    const listings = records(mine, 'listings').map(l => `<div class="acb-card"><div class="acb-card-top">
      <strong>${esc(l.name)}</strong><span class="acb-badge">${label(l.listing_status)}</span></div>
      <div class="acb-meta">${customerTerms(l)}</div>
      ${l.cashflow_summary ? `<div class="acb-note">Operating cash flow · ${esc(l.cashflow_summary.verified_months)} months verified · ${esc(l.cashflow_summary.pending_months)} awaiting review</div>` : ''}
      ${l.active && validId(l.id) ? `<details class="acb-disclose"><summary>Add cash flow evidence</summary>
      <form data-acb-evidence="${esc(l.id)}" class="acb-fields">
        <label>Closed month<input required type="month" name="month"></label>
        <label>Net operating cash flow (USD)<input required type="number" step=".01" name="amount"></label>
        <label>Public evidence URL<input required type="url" name="source" placeholder="https://"></label>
        <div class="acb-note">Use public evidence only. An update invalidates previous checks and may cancel open requests.</div>
        <button type="submit" class="acb-btn">Submit for verification</button></form></details>` : ''}</div>`).join('');
    const requests = records(inbox, 'introductions').map(r => `<div class="acb-card"><div class="acb-card-top">
      <strong>${esc(r.name)}</strong><span class="acb-badge">${label(r.status)}</span></div>
      <div class="acb-meta">${customerTerms(r)} · ${esc(r.deal_no)}</div>
      ${r.status === 'accepted' && r.buyer_email ? `<div class="acb-note">Buyer: ${esc(r.buyer_email)}</div>` : ''}
      ${r.status === 'requested' && validId(r.id) ? `<form class="acb-fields" data-acb-accept="${esc(r.id)}">
        <label>Your account email<input type="email" required name="email" autocomplete="email"></label>
        <label class="acb-check-row"><input type="checkbox" required name="consent"><span>Share my account email with this buyer. No payment or ownership transfer.</span></label>
        <button type="submit" class="acb-btn primary">Accept introduction</button></form>` : ''}</div>`).join('');
    return heading('Buyer requests') + (requests || '<div class="acb-note">No incoming requests.</div>') +
      heading('My listings') + (listings || '<div class="acb-note">No listings yet.</div>');
  }

  async function notifications() {
    const [ch, inbox] = await Promise.all([v2Api('/api/v2/notifications/channels'),v2Api('/api/v2/notifications?limit=20')]);
    const channels = records(ch,'channels').filter(c => c.enabled).map(c => `<div class="acb-note">${label(c.channel_type)} · ${esc(c.label)}${c.last_delivery_status ? ' · ' + label(c.last_delivery_status) : ''}</div>`).join('');
    const list = records(inbox,'notifications').map(n => `<div class="acb-card"><strong>${esc(n.title)}</strong>
      <div class="acb-meta">${label(n.channel_type)} · ${label(n.status)} · ${esc(new Date(n.created_at).toLocaleString())}</div>
      ${validId(n.mandate_id) ? `<button type="button" class="acb-btn" data-acb-view="${esc(n.mandate_id)}">View matches</button>` : ''}</div>`).join('');
    return heading('Match alerts') + (list || '<div class="acb-note">No notifications yet.</div>') +
      heading('Active channels') + (channels || '<div class="acb-note">No active channels.</div>') +
      `<form class="acb-fields" id="acbHookForm"><label>HTTPS webhook URL<input required type="url" name="url" placeholder="https://"></label>
        <button type="submit" class="acb-btn">Add webhook</button></form>`;
  }

  async function showSaved(button, actionable = true) {
    if (button.dataset.acbView) return buyerResults(button.dataset.acbView, actionable);
    const id = button.dataset.acbStatus;
    if (!validId(id) || !['active','paused'].includes(button.dataset.next)) throw invalidReply();
    await v2Api('/api/v2/matching/mandates/' + encodeURIComponent(id) + '/status', {status: button.dataset.next});
    return workspace();
  }

  function enhanceBox(mounted) {
    if (!mounted || mounted.dataset.acbEnhanced === '1' || !mounted.querySelector('#buyComposer')) return;
    // Detach the old directory matcher and its local history callbacks. No prior
    // browser session or cached response can be restored as an exchange order.
    const box = mounted.cloneNode(true);
    box.removeAttribute("aria-busy");
    box.querySelectorAll('#mmHistory,#mmAlerts,#mmPanel,#mmNotice,#mmNew,.ma-check,#sellExample').forEach(el => el.remove());
    mounted.replaceWith(box);
    box.dataset.acbEnhanced = '1';

    const form = box.querySelector('#buyComposer');
    const input = box.querySelector('#buyText');
    const answer = box.querySelector('#buyResponse');
    const turn = box.querySelector('.ma-turn');
    const userBubble = box.querySelector('.ma-user');
    const title = box.querySelector('#maTitle');
    const send = box.querySelector('#buySend');
    const tryIt = box.querySelector('#buyExample');
    const resetBtn = box.querySelector('#matchReset');
    if (!form || !input || !answer || !turn || !send) return;
    const ctx = {sellDraft: null, lastMandate: null, busy: false, template: null};
    turn.hidden = true;
    answer.replaceChildren();
    if (userBubble) userBubble.textContent = '';
    if (title) title.textContent = 'Automatic matching';
    if (resetBtn) { resetBtn.hidden = true; resetBtn.disabled = false; }
    if (tryIt) tryIt.hidden = true;
    input.placeholder = 'Describe the company you want to buy or sell…';
    send.disabled = false;
    input.onkeydown = e => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        if (!ctx.busy) form.requestSubmit();
      }
    };
    const topBar = box.querySelector('.ma-top');
    let topActions = topBar?.querySelector('.acb-top-actions');
    if (!topActions && topBar) {
      topActions = document.createElement('div');
      topActions.className = 'acb-top-actions';
      if (resetBtn) topActions.append(resetBtn);
      const dashLink = document.createElement('a');
      dashLink.className = 'acb-pill-btn acb-top-dash';
      dashLink.href = '#dashboard';
      dashLink.textContent = 'Dashboard →';
      topActions.append(dashLink);
      topBar.append(topActions);
    }

    const navStrip = document.createElement('div');
    navStrip.className = 'acb-nav-strip';
    navStrip.innerHTML = `<div class="acb-nav-pills">
      <button type="button" class="acb-pill-btn is-dark" id="acbPillBuyTpl">Buy template</button>
      ${ENABLE_PARTNER_UI && activePartnerRef ? `<button type="button" class="acb-pill-btn" id="acbUseReferral">Apply code ${esc(activePartnerRef)}</button>` : ''}
    </div>`;
    topBar.after(navStrip);
    mountHeaderAccount();
    // Inline Editable Fill-in-the-Blank Template Card (Buy & Sell) right above #buyComposer
    let tplCard = box.querySelector('#acbTemplateCard');
    if (!tplCard && navStrip) {
      tplCard = document.createElement('div');
      tplCard.id = 'acbTemplateCard';
      tplCard.className = 'acb-tpl-card';
      tplCard.hidden = true;
      navStrip.after(tplCard);
    }

    const tplState = { mode: 'buy', buyKind: 'unit', sellKind: 'unit' };

    function syncTemplateToInput() {
      if (tplCard.hidden) return;
      const g = k => (tplCard.querySelector(`[data-tpl="${k}"]`)?.value || '').trim();
      let fields = [];
      if (tplState.mode === 'buy') {
        const whole = tplState.buyKind === 'whole';
        fields = [whole ? 'I want to acquire the whole business' : 'I want to buy ' + g('units') + ' cash flow units',
          g('sector'), g('region'), g('founders') && g('founders') + ' founders',
          g('growth') && g('growth') + ' monthly operating cash flow growth',
          whole ? g('budget') && 'budget up to $' + g('budget').replace(/^\$/, '') : g('cap') && 'up to $' + g('cap').replace(/^\$/, '') + ' per unit'];
      } else {
        fields = ['I run ' + g('name') + (g('domain') ? ' (' + g('domain') + ')' : ''), g('region'), g('sector'),
          g('founder') && g('founder') + ' founder', g('mrr') && 'MRR $' + g('mrr').replace(/^\$/, ''),
          g('margin') && 'margin ' + g('margin') + '%',
          tplState.sellKind === 'whole' ? 'selling the whole business' + (g('asking') ? ' for $' + g('asking').replace(/^\$/, '') : '')
            : 'selling ' + g('units') + ' cash flow units' + (g('price') ? ' at $' + g('price').replace(/^\$/, '') + ' per unit' : ''),
          g('exp') && 'expiring ' + g('exp')];
      }
      input.value = fields.filter(Boolean).join(', ');
      ctx.template = {
        raw: input.value.trim(),
        isSeller: tplState.mode === 'sell',
        fields: Object.fromEntries([...tplCard.querySelectorAll('[data-tpl]')].map(el => [el.dataset.tpl, el.value.trim()]))
      };
      input.dispatchEvent(new Event('input'));
      input.style.height = 'auto';
      input.style.height = Math.min(260, Math.max(82, input.scrollHeight)) + 'px';
    }

    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = Math.min(260, Math.max(82, input.scrollHeight)) + 'px';
    });

    function renderTemplateCard(mode = 'buy', focusFirst = true) {
      if (!tplCard) return;
      tplState.mode = mode;
      tplCard.hidden = false;
      ctx.sellDraft = null;
      ctx.lastMandate = null;
      if (mode === 'buy') {
        const isWhole = tplState.buyKind === 'whole';
        tplCard.innerHTML = `<div class="acb-tpl-head">
            <span class="acb-tpl-title">Buy Template <span class="acb-badge is-ok">Edit your criteria below</span></span>
            <div class="acb-tpl-tools">
              <div class="acb-tpl-seg" role="group" aria-label="Buy deal type">
                <button type="button" data-tpl-buykind="unit" class="${!isWhole ? 'is-on' : ''}">Cash Flow Units</button>
                <button type="button" data-tpl-buykind="whole" class="${isWhole ? 'is-on' : ''}">Whole Company</button>
              </div>
              <button type="button" class="acb-tpl-close" data-tpl-close="1" aria-label="Close template">×</button>
            </div>
          </div>
          <div class="acb-tpl-grid">
            <label class="acb-tpl-field">
              <span class="acb-tpl-label">Industry / Sector</span>
              <input class="acb-blank" data-tpl="sector" placeholder="e.g. AI SaaS, AI4Life, Fintech" />
            </label>
            <label class="acb-tpl-field">
              <span class="acb-tpl-label">Jurisdiction / Location</span>
              <input class="acb-blank" data-tpl="region" placeholder="e.g. Delaware, California" />
            </label>
            <label class="acb-tpl-field">
              <span class="acb-tpl-label">Founder Background</span>
              <input class="acb-blank" data-tpl="founders" placeholder="e.g. 20s Stanford, YC" />
            </label>
            <label class="acb-tpl-field">
              <span class="acb-tpl-label">Monthly Cash Flow Growth</span>
              <input class="acb-blank" data-tpl="growth" placeholder="e.g. 2x, 3x" />
            </label>
            ${
              isWhole
                ? `<label class="acb-tpl-field is-wide">
                     <span class="acb-tpl-label">Max Acquisition Budget (USD)</span>
                     <input class="acb-blank" data-tpl="budget" placeholder="e.g. 500,000" />
                   </label>`
                : `<label class="acb-tpl-field">
                     <span class="acb-tpl-label">Units to Buy</span>
                     <input class="acb-blank" data-tpl="units" placeholder="e.g. 200" />
                   </label>
                   <label class="acb-tpl-field">
                     <span class="acb-tpl-label">Max Price per Unit (USD)</span>
                     <input class="acb-blank" data-tpl="cap" placeholder="e.g. 3.00" />
                   </label>`
            }
          </div>
          <div class="acb-tpl-foot">
            <span class="acb-tpl-hint">Auto-fills the input box below — you can also edit any wording directly in the box.</span>
            <div class="acb-tpl-actions">
              <button type="button" class="acb-btn" data-tpl-edit-text="1">Edit in Text Box</button>
              <button type="button" class="acb-btn primary" data-tpl-submit="1">Save &amp; find matches</button>
            </div>
          </div>`;
      } else {
        const isWhole = tplState.sellKind === 'whole';
        tplCard.innerHTML = `<div class="acb-tpl-head">
            <span class="acb-tpl-title">List your company</span>
            <div class="acb-tpl-tools">
              <div class="acb-tpl-seg" role="group" aria-label="Listing type">
                <button type="button" data-tpl-sellkind="unit" class="${!isWhole ? 'is-on' : ''}">Cash Flow Units</button>
                <button type="button" data-tpl-sellkind="whole" class="${isWhole ? 'is-on' : ''}">Whole Company</button>
              </div>
              <button type="button" class="acb-tpl-close" data-tpl-close="1" aria-label="Close template">×</button>
            </div>
          </div>
          <div class="acb-tpl-grid">
            <label class="acb-tpl-field">
              <span class="acb-tpl-label">Company Name</span>
              <input class="acb-blank" data-tpl="name" placeholder="e.g. AcmeAI" />
            </label>
            <label class="acb-tpl-field">
              <span class="acb-tpl-label">Domain</span>
              <input class="acb-blank" data-tpl="domain" placeholder="e.g. acme.ai" />
            </label>
            <label class="acb-tpl-field">
              <span class="acb-tpl-label">Sector</span>
              <input class="acb-blank" data-tpl="sector" placeholder="e.g. AI SaaS" />
            </label>
            <label class="acb-tpl-field">
              <span class="acb-tpl-label">Jurisdiction</span>
              <input class="acb-blank" data-tpl="region" placeholder="e.g. Delaware" />
            </label>
            <label class="acb-tpl-field">
              <span class="acb-tpl-label">Founder Profile</span>
              <input class="acb-blank" data-tpl="founder" placeholder="e.g. 24yo Stanford" />
            </label>
            <label class="acb-tpl-field">
              <span class="acb-tpl-label">Current MRR (USD)</span>
              <input class="acb-blank" data-tpl="mrr" placeholder="e.g. $45k" />
            </label>
            <label class="acb-tpl-field">
              <span class="acb-tpl-label">Operating margin (%)</span>
              <input class="acb-blank" data-tpl="margin" type="number" min="-100" max="100" step=".01" />
            </label>
            ${
              isWhole
                ? `<label class="acb-tpl-field is-wide">
                     <span class="acb-tpl-label">Asking Price (USD)</span>
                     <input class="acb-blank" data-tpl="asking" placeholder="e.g. 250,000" />
                   </label>`
                : `<label class="acb-tpl-field">
                     <span class="acb-tpl-label">Units for Sale</span>
                     <input class="acb-blank" data-tpl="units" placeholder="e.g. 500" />
                   </label>
                   <label class="acb-tpl-field">
                     <span class="acb-tpl-label">Price per Unit (USD)</span>
                     <input class="acb-blank" data-tpl="price" placeholder="e.g. 3.00" />
                   </label>
                   <label class="acb-tpl-field">
                     <span class="acb-tpl-label">Listing Valid Until</span>
                     <input class="acb-blank" data-tpl="exp" placeholder="YYYY-MM-DD" />
                   </label>`
            }
          </div>
          <div class="acb-tpl-foot">
            <span class="acb-tpl-hint">Check the details before publishing.</span>
            <div class="acb-tpl-actions">
              <button type="button" class="acb-btn" data-tpl-edit-text="1">Edit in Text Box</button>
              <button type="button" class="acb-btn primary" data-tpl-submit="1">Review listing</button>
            </div>
          </div>`;
      }

      tplCard.querySelectorAll('.acb-blank').forEach((el) => {
        el.addEventListener('input', syncTemplateToInput);
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            syncTemplateToInput();
            tplCard.hidden = true;
            handleSubmit(input.value.trim());
          }
        });
      });
      tplCard.querySelectorAll('[data-tpl-buykind]').forEach((btn) => {
        btn.onclick = () => {
          tplState.buyKind = btn.dataset.tplBuykind;
          renderTemplateCard('buy', true);
        };
      });
      tplCard.querySelectorAll('[data-tpl-sellkind]').forEach((btn) => {
        btn.onclick = () => {
          tplState.sellKind = btn.dataset.tplSellkind;
          renderTemplateCard('sell', true);
        };
      });
      tplCard.querySelector('[data-tpl-close]')?.addEventListener('click', () => {
        tplCard.hidden = true;
      });
      tplCard.querySelector('[data-tpl-edit-text]')?.addEventListener('click', () => {
        syncTemplateToInput();
        tplCard.hidden = true;
        input.focus();
        try { input.setSelectionRange(input.value.length, input.value.length); } catch {}
      });
      tplCard.querySelector('[data-tpl-submit]')?.addEventListener('click', () => {
        syncTemplateToInput();
        tplCard.hidden = true;
        handleSubmit(input.value.trim());
      });

      syncTemplateToInput();
      if (focusFirst) {
        const firstBlank = tplCard.querySelector('[data-tpl="sector"]') || tplCard.querySelector('.acb-blank');
        if (firstBlank) {
          firstBlank.focus({ preventScroll: true });
          try { firstBlank.select(); } catch {}
        }
      }
    }

    box.querySelector('#acbPillBuyTpl')?.addEventListener('click', () => {
      if (tplCard && !tplCard.hidden && tplState.mode === 'buy') {
        tplCard.hidden = true;
      } else {
        renderTemplateCard('buy', true);
      }
    });

    function triggerFounderListFlow() {
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      box.classList.add('acb-focus-ring');
      setTimeout(() => box.classList.remove('acb-focus-ring'), 1600);
      const titleEl = box.querySelector('#maTitle');
      if (titleEl) titleEl.textContent = 'List your company';
      renderTemplateCard('sell', true);
    }
    box._triggerFounderListFlow = triggerFounderListFlow;
    box.querySelector('#acbPillListFree')?.addEventListener('click', () => {
      if (tplCard && !tplCard.hidden && tplState.mode === 'sell') {
        tplCard.hidden = true;
      } else {
        triggerFounderListFlow();
      }
    });
    if (params.get('action') === 'list') triggerFounderListFlow();

    function showTurn(userText, html, headingText) {

      turn.hidden = false;
      turn.classList.remove('ma-shortlist');
      if (resetBtn) {
        resetBtn.hidden = false;
        resetBtn.textContent = 'Start over';
      }
      if (tryIt) tryIt.hidden = true;
      const sellTry = box.querySelector('#sellExample');
      if (sellTry) sellTry.hidden = true;
      if (userBubble) userBubble.textContent = userText;
      if (title && headingText) title.textContent = headingText;
      answer.innerHTML = html;
      turn.scrollTop = 0;
    }

    if (resetBtn) {
      resetBtn.onclick = () => {
        ctx.sellDraft = null;
        ctx.lastMandate = null;
        ctx.template = null;
        tplCard.hidden = true;

        turn.hidden = true;
        answer.innerHTML = '';
        resetBtn.hidden = true;
        if (title) title.textContent = 'Automatic matching';
        input.value = '';
        input.focus();
      };
    }



    // Every write is initiated by a visible action. A lost response is an
    // unknown outcome. Do not infer success or issue an automatic retry.
    async function run(task, prompt = '') {
      if (ctx.busy) return;
      ctx.busy = true;
      send.disabled = true;
      if (resetBtn) resetBtn.disabled = true;
      navStrip.querySelectorAll('button').forEach(b => b.disabled = true);
      box.setAttribute('aria-busy','true');
      const existing = answer.querySelector('.acb-error');
      existing?.remove();
      try {
        await task();
      } catch (error) {
        if (turn.hidden || prompt) showTurn(prompt, errorHtml(error), 'Automatic matching');
        else answer.insertAdjacentHTML('afterbegin', errorHtml(error));
        turn.scrollTop = 0;
      } finally {
        ctx.busy = false;
        send.disabled = false;
        if (resetBtn) resetBtn.disabled = false;
        navStrip.querySelectorAll('button').forEach(b => b.disabled = false);
        box.removeAttribute('aria-busy');
      }
    }
    async function panel(title, load) {
      if (tplCard) tplCard.hidden = true;
      showTurn(title, '<div class="acb-note">Loading…</div>', title);
      try { showTurn(title, await load(), title); }
      catch (err) { showTurn(title, errorHtml(err), title); }
    }
    const openView = (id, name, loader) => box.querySelector(id)?.addEventListener('click', () => run(() => panel(name,loader)));
    openView('#acbPillDeals','My deals',workspace);
    openView('#acbPillSeller','My listings',sellerOverview);
    openView('#acbPillPending','Alerts',notifications);
    const partnerView = async () => partnerPanel(await v2Api('/api/v2/partners/me'));
    if (ENABLE_PARTNER_UI) {
      openView('#acbPillPartners','Partners & invites', partnerView);
      openView('#acbUseReferral','Referral code', async () => {
        const result = await v2Api('/api/v2/partners/attribute', {partner_code: activePartnerRef});
        if (result.ok !== true || !validRef(result.partner_code)) throw invalidReply();
        box.querySelector('#acbUseReferral')?.remove();
        return heading(result.already_attributed ? 'Existing referral retained' : 'Referral recorded', result.partner_code);
      });
    }

    function reviewSeller(d, raw) {
      ctx.sellDraft = d;
      const isUnit = d.kind === 'unit';
      const missing = [];
      if (!d.name) missing.push('company name');
      if (!d.sector) missing.push('sector');
      if (!d.kind) missing.push('listing type');
      if (isUnit && !d.unit_price) missing.push('unit price');
      if (isUnit && !d.available_units) missing.push('units for sale');
      if (isUnit && !d.expires_at) missing.push('expiry date (YYYY-MM-DD)');
      if (d.kind === 'business' && !d.asking) missing.push('asking price');
      if (d.kind === 'business' && d.margin == null) missing.push('operating margin (%)');
      if (missing.length) {
        showTurn(raw, heading('Complete your listing', 'Add ' + missing.join(', ') + '.'), 'Listing draft');
        return;
      }
      d.workspace_key ||= 'chat-' + crypto.randomUUID();
      const terms = [d.domain,d.sector,d.jurisdiction,d.founder_school,d.founder_age_min && 'Founder age ' + d.founder_age_min,
        d.mrr != null && 'MRR ' + usd(d.mrr),d.margin != null && 'Margin ' + d.margin + '%'].filter(Boolean);
      showTurn(raw, heading(d.name,terms.join(' · ')) + `<div class="acb-card">
        <div class="acb-head"><strong>${customerTerms(d)}</strong></div>
        ${isUnit ? `<div class="acb-note">${label(d.right_type)} · Total ${usd(d.available_units * d.unit_price)} · Expires ${esc(d.expires_at.slice(0,10))} UTC</div>` : ''}
        <div class="acb-note">Add supporting cash flow records in My listings after publication.</div>
        <form id="acbPublish"><label class="acb-check-row"><input type="checkbox" name="consent" id="acbAuthCheck" required>
          <span>I am authorized to publish this listing and confirm these terms.</span></label>
          <button type="submit" class="acb-btn primary" data-acb-publish="1">Publish listing</button>
          <button type="button" class="acb-btn" data-acb-cancel-sell>Cancel</button></form></div>`, 'Review listing');
    }

    async function publish() {
      const d = ctx.sellDraft;
      if (!d) throw invalidReply();
      const isUnit = d.kind === 'unit';
      const payload = {
        workspace_key: d.workspace_key, kind: d.kind, right_type: isUnit ? d.right_type : 'whole_business',
        domain: d.domain || null, name: d.name, sector: d.sector, description: d.name + ' · ' + d.sector,
        mrr: d.mrr, margin: d.margin, currency: 'USD', seller_authorized: true,
        founder_age_min: d.founder_age_min, founder_age_max: d.founder_age_max,
        founder_school: d.founder_school, jurisdiction: d.jurisdiction,
        ...(isUnit ? {available_units:d.available_units, unit_price:d.unit_price, expires_at:d.expires_at} : {asking:d.asking}),
      };
      const published = await v2Api('/api/v2/rounds/sales/publish',payload);
      if (!validId(published.id)) throw invalidReply();
      ctx.sellDraft = null;
      const summary = heading('Listing published', d.name + ' · ' + published.id);
      showTurn(d.name,summary,'My listings');
      try {
        const result = await v2Api('/api/v2/matching/seller-negotiate', {listing_id: published.id, include_sandbox:false, auto_negotiate:false});
        if (result.listing_id !== published.id) throw invalidReply();
        const count = result.qualified_count;
        if (!Number.isSafeInteger(count) || count < 0) throw invalidReply();
        showTurn(d.name,summary + heading('Matching searches · ' + count,'Review incoming requests in My listings. No payment has been initiated.'),'My listings');
      } catch (err) {
        showTurn(d.name,summary + heading('Buyer search unavailable', 'The listing is saved. Do not publish it again.') + errorHtml(err),'My listings');
      }
    }

    answer.addEventListener('submit', event => {
      event.preventDefault();
      const f = event.target;
      if (ctx.busy || !f.reportValidity()) return;
      const values = new FormData(f);
      run(async () => {
        if (f.dataset.acbRequest) {
          if (values.get('consent') !== 'on') return;
          const request = await v2Api('/api/v2/matching/hits/' + encodeURIComponent(f.dataset.acbRequest) + '/promote', {consent:true});
          if (!validId(request.id) || !validId(request.deal_id) || !validId(request.deal_no)) throw invalidReply();
          showTurn('Request introduction', heading(request.idempotent ? 'Existing introduction' : 'Introduction requested', 'Reference ' + request.deal_no) +
            '<div class="acb-note">Check My deals for the seller response. Payments are disabled. No ownership has been transferred.</div>', 'My deals');
        } else if (f.dataset.acbAccept) {
          if (values.get('consent') !== 'on') return;
          const decision = await v2Api('/api/v2/rounds/introductions/' + encodeURIComponent(f.dataset.acbAccept) + '/accept',
            {consent:true,email:values.get('email').trim()});
          if (decision.ok !== true || decision.status !== 'accepted' || !validId(decision.deal_no)) throw invalidReply();
          showTurn('Accept introduction', heading('Introduction accepted', 'Reference ' + decision.deal_no + ' · No payment or transfer of rights.'),'My listings');
        } else if (f.id === 'acbPublish' && values.get('consent') === 'on') {
          await publish();
        } else if (f.dataset.acbEvidence) {
          const id = f.dataset.acbEvidence;
          const result = await v2Api('/api/v2/listings/' + encodeURIComponent(id) + '/cashflow', {
            months: [{month:values.get('month'),net_cashflow:Number(values.get('amount')),source_url:values.get('source').trim(),currency:'USD'}]
          });
          if (result.listing_id !== id || !records(result,'records').length) throw invalidReply();
          showTurn('Cash flow evidence', heading('Submitted for verification',values.get('month')),'My listings');
        } else if (f.id === 'acbPartnerForm' && ENABLE_PARTNER_UI) {
          const enrolled = await v2Api('/api/v2/partners/register',Object.fromEntries(values));
          if (enrolled.ok !== true || !enrolled.partner) throw invalidReply();
          await panel('Partners & invites', partnerView);
        } else if (f.id === 'acbHookForm') {
          const result = await v2Api('/api/v2/notifications/channels',{channel_type:'webhook',label:'Match alerts',url:values.get('url').trim()});
          if (!validId(result.channel?.id)) throw invalidReply();
          await panel('Alerts',notifications);
        }
      });
    });
    answer.addEventListener('click',event => {
      const b = event.target.closest('button');
      if (!b || ctx.busy || b.type === 'submit') return;
      if (b.hasAttribute('data-acb-cancel-sell')) return resetBtn.click();
      if (b.hasAttribute('data-acb-copy')) return run(async () => {
        const field = answer.querySelector('.acb-invite');
        if (!field || !navigator.clipboard) throw new Error('Copy the link from the field above.');
        await navigator.clipboard.writeText(field.value);
        b.textContent = 'Copied';
      });
      if (b.dataset.acbView || b.dataset.acbStatus) run(() => panel('My deals', () => showSaved(b)));
    });

    async function handleSubmit(raw) {
      if (ctx.busy || !raw) return;
      tplCard.hidden = true;
      const template = ctx.template?.raw === raw ? ctx.template : null;
      const intent = template ? (template.isSeller ? 'sell' : 'buy') : detectIntent(raw,ctx);
      if (intent === 'reset') return resetBtn.click();
      if (detectForeignCurrency(raw)) return showTurn(raw,heading('Use USD for all prices.'),'Automatic matching');
      if (intent === 'status_deals') return run(() => panel('My deals',workspace));
      if (intent === 'status_alerts') return run(() => panel('Alerts',notifications));
      if (intent === 'status_seller') return run(() => panel('My listings',sellerOverview));
      if (intent === 'sell' || intent === 'sell_confirm') {
        const draft = parseSellDraft(raw,ctx.sellDraft || {});
        if (template) {
          const fields = template.fields;
          draft.name = fields.name;
          draft.domain = fields.domain.toLowerCase() || null;
          draft.sector = fields.sector;
          draft.jurisdiction = fields.region;
          draft.mrr = fields.mrr ? extractMoney(fields.mrr.replace(/,/g,''),'^\\$?(\\d+(?:\\.\\d{1,2})?)\\s*([km])?$') : undefined;
          draft.margin = fields.margin ? Number(fields.margin) : undefined;
          const positive = key => {
            const clean = fields[key]?.replace(/,/g,'').replace(/^\$/,'');
            return /^\d+(?:\.\d{1,2})?$/.test(clean) && Number(clean) > 0 ? Number(clean) : null;
          };
          if (fields.mrr && !draft.mrr && !/^\$?0(?:\.0{1,2})?$/.test(fields.mrr)) {
            return showTurn(raw,heading('Enter MRR in USD with up to two decimal places.'),'Listing draft');
          }
          if (fields.mrr && !draft.mrr) draft.mrr = 0;
          if (tplState.sellKind === 'unit') {
            draft.kind = 'unit';
            draft.right_type = 'cashflow_unit';
            draft.available_units = Number.isSafeInteger(positive('units')) ? positive('units') : null;
            draft.unit_price = positive('price');
            draft.expires_at = parseExpiryDate(fields.exp);
          } else {
            draft.kind = 'business';
            draft.asking = positive('asking');
          }
        }
        ctx.template = null;
        input.value = '';
        return reviewSeller(draft,raw);
      }
      const parsed = parseBuyMandate(raw,ctx.lastMandate || {});
      if (template) {
        parsed.sector = template.fields.sector;
        parsed.region = template.fields.region;
      }
      if (!parsed.sector && !parsed.max_price && !parsed.max_unit_price && !parsed.region && !parsed.domain) {
        return showTurn(raw,heading('Add your buy criteria','Include an industry, a company domain or a USD price limit.'),'Automatic matching');
      }
      const {criteria, ...payload} = parsed;
      return run(async () => {
        const created = await v2Api('/api/v2/matching/mandates',payload);
        if (!validId(created.mandate?.id) || !live(created.mandate)) throw invalidReply();
        input.value = '';
        input.dispatchEvent(new Event('input'));
        ctx.lastMandate = {...created.mandate,criteria};
        ctx.sellDraft = null;
        try {
          showTurn(raw,await buyerResults(created.mandate.id),'Automatic matching');
        } catch (err) {
          showTurn(raw,heading('Search saved', 'Open My deals to refresh results. No introduction has been requested.') + errorHtml(err),'Automatic matching');
        }
      },raw);
    }
    // CRITICAL: Call preventDefault() + stopImmediatePropagation() SYNCHRONOUSLY before any async call
    // so legacy static matching-agent.js NEVER intercepts submits.
    form.addEventListener(
      'submit',
      (event) => {
        const raw = input.value.trim();
        if (!raw) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        handleSubmit(raw);
      },
      true
    );
  }

  async function mountDashboardHub() {
    if (location.hash !== '#dashboard') return;
    const appEl = document.querySelector('#app');
    if (!appEl || appEl.querySelector('#acbDashboardHub')) return;
    const heading = appEl.querySelector('h1');
    const hub = document.createElement('section');
    hub.id = 'acbDashboardHub';
    hub.innerHTML = '<div class="acb-note">Loading your exchange requests…</div>';
    if (heading) heading.after(hub);
    else appEl.prepend(hub);
    async function render(button) {
      if (hub.dataset.loading) return;
      hub.dataset.loading = '1';
      try {
        hub.innerHTML = button ? await showSaved(button, false) : await workspace();
        hub.insertAdjacentHTML('beforeend','<div class="acb-actions"><button type="button" class="acb-btn" data-acb-refresh>Refresh my deals</button></div>');
      } catch (err) {
        hub.innerHTML = errorHtml(err);
      } finally {
        delete hub.dataset.loading;
      }
    }
    hub.addEventListener('click',e => {
      const b = e.target.closest('button');
      if (!b || b.hasAttribute('data-acb-signin')) return;
      if (b.dataset.acbView || b.dataset.acbStatus) render(b);
      else if (b.hasAttribute('data-acb-refresh')) render();
    });
    await render();
  }

  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-acb-signin]');
    if (!btn) return;
    if (window.LokaAccount?.open) window.LokaAccount.open();
    else btn.closest('.acb-error').textContent = 'Sign-in is temporarily unavailable. Reload the page and try again.';
  });
  function syncHeaderAccountState(account) {
    if (!account) return;
    v2Api('/api/v2/rounds/account').then(data => {
      account.textContent = data.user_id ? 'Account' : 'Sign in';
      account.title = '';
    }).catch(err => {
      account.textContent = err.status === 401 ? 'Sign in' : 'Account';
      account.title = err.message;
    });
  }

  function mountHeaderAccount(forceRefresh = false) {
    const headerNav = document.querySelector('body > header > nav');
    if (!headerNav) return;
    if (!headerNav.querySelector('.tm-header-menu')) {
      const brand = headerNav.querySelector('.brand');
      const menu = document.createElement('div');
      menu.className = 'tm-header-menu';
      menu.innerHTML =
        '<a href="#acquire">Buyers</a>' +
        '<a href="#add-startup">Sellers</a>' +
        '<a href="/match">Match</a>' +
        '<a href="#stats">Stats</a>';
      if (brand) brand.after(menu);
      else headerNav.prepend(menu);
    }
    let account = headerNav.querySelector('#acbAccount');
    if (!account) {
      account = document.createElement('button');
      account.type = 'button';
      account.id = 'acbAccount';
      account.className = 'acb-header-signin';
      account.textContent = 'Sign in';
      account.onclick = () => {
        if (window.LokaAccount?.open) window.LokaAccount.open();
      };
      headerNav.append(account);
      syncHeaderAccountState(account);
    } else if (forceRefresh) {
      syncHeaderAccountState(account);
    }
  }

  window.addEventListener('loka:session-change', event => {
    document.querySelector('#acbDashboardHub')?.remove();
    const box = document.querySelector('#app .match-agent');
    if (box) {
      if (!event.detail?.signedIn && box.querySelector('#buyText')) box.querySelector('#buyText').value = '';
      delete box.dataset.acbEnhanced;
      box.querySelectorAll('.acb-nav-strip,#acbTemplateCard').forEach(el => el.remove());
    }
    mountHeaderAccount(true);
    scan();
  });
  function scan() {
    mountHeaderAccount();
    const box = document.querySelector('#app .match-agent');
    if (box) enhanceBox(box);
    if (location.hash === '#dashboard') mountDashboardHub();
  }
  window.addEventListener('hashchange', () => setTimeout(scan, 30));
  const observer = new MutationObserver(scan);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      observer.observe(document.body, { childList: true, subtree: true });
      scan();
    });
  } else {
    observer.observe(document.body, { childList: true, subtree: true });
    scan();
  }
})();
