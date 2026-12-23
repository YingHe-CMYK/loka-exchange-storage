// Seamless Conversational Matrix Matching & Agent1 <-> Agent2 Negotiation Bridge.
//
// Division of labor:
//   - Agent 1 (Buyer) & Agent 2 (Seller): high-frequency multi-dimensional Matrix
//     matching + automated multi-round negotiation ("find counterparty, agree price").
//   - Setu Settlement Guard: conditional DvP ("money & asset settle together;
//     if any verifiable condition fails, funds are NEVER released").
(() => {
  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd = (n) => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

  const BUY_EXAMPLE_ZH =
    '我想要买一个 20岁小年轻点的 斯坦福出来的 现金流增长率是3x 每个月的 ai4life 的 特拉华公司，每份最高出价 3 美元。';
  const SELL_EXAMPLE_ZH =
    '我是一家特拉华注册的 AI4Life 公司，叫 HelixBio（helixbio.ai），创始人 24 岁斯坦福，每月现金流 1000 3000 9000，按现金流份额卖 500 份，每份我想卖 3 块钱，有效期到 2099-01-01。';
  const BUY_EXAMPLE_EN =
    'I want to buy cash flow units in a Delaware AI4Life company with young 20s Stanford founders, 3x monthly cash flow growth, up to $3 per unit.';
  const SELL_EXAMPLE_EN =
    'I run HelixBio (helixbio.ai) in Delaware, AI4Life sector, 24yo Stanford founder, selling 500 cashflow units at $3 per unit, expiring 2099-01-01, $45k MRR.';

  let sessionPromise = null;
  let apiCapabilities = null;

  async function ensureSession() {
    if (!sessionPromise) {
      sessionPromise = fetch('/api/rounds/session', { method: 'POST', credentials: 'same-origin' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
    }
    return sessionPromise;
  }

  async function v2Api(path, body) {
    await ensureSession();
    const res = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  async function detectBackend() {
    if (apiCapabilities !== null) return apiCapabilities;
    try {
      await ensureSession();
      const res = await fetch('/api/v2/matching/mandates', { credentials: 'same-origin', cache: 'no-store' });
      apiCapabilities = res.ok;
    } catch {
      apiCapabilities = false;
    }
    return apiCapabilities;
  }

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
    // Handles "20岁小年轻点的", "25岁以下", "20s", "under 28", "young founder"
    const under = text.match(/(?:不超过|小于|低于|不到|≤|<=|under|below)\s*(\d{2})\s*(?:岁|years?\s*old)?/i);
    if (under) return { min: 18, max: Number(under[1]) };
    const exactAge = text.match(/(\d{2})\s*岁(?:左右|小年轻|上下|出头|的|年轻)/);
    if (exactAge) {
      const n = Number(exactAge[1]);
      return { min: Math.max(18, n - 2), max: Math.min(35, n + 9) };
    }
    if (/(?:20s|二十多岁|20多岁|小年轻|年轻创始人|young founders?)/i.test(text)) {
      return { min: 18, max: 29 };
    }
    const plainAge = text.match(/(?:创始人|founder)\s*(?:年龄)?\s*(?:为|是|:|：)?\s*(\d{2})\s*(?:岁|yo)?/i);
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
    const relDays = text.match(/(?:有效期|有效|持续|valid(?: for)?|expires? in)\s*(?:为|是|:|：)?\s*(\d{1,3})\s*(?:天|日|days?)/i);
    if (relDays) return new Date(Date.now() + Number(relDays[1]) * 86400_000).toISOString().replace(/\.\d{3}Z$/, 'Z');
    const relMonths = text.match(/(?:有效期|有效|valid(?: for)?|expires? in)\s*(?:为|是|:|：)?\s*(\d{1,2})\s*(?:个?月|months?)/i);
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
      [/特拉华|德拉瓦|delaware/i, 'Delaware'],
      [/加州|加利福尼亚|california/i, 'California'],
      [/纽约|new york/i, 'New York'],
      [/德州|texas/i, 'Texas'],
    ];
    return states.find(([re]) => re.test(text))?.[1] || '';
  }

  function parseSchool(text) {
    if (/斯坦福|stanford/i.test(text)) return 'Stanford';
    if (/麻省理工|\bMIT\b/i.test(text)) return 'MIT';
    if (/哈佛|harvard/i.test(text)) return 'Harvard';
    return '';
  }

  function parseCashflowEntries(raw) {
    const text = raw.normalize('NFKC');
    const entries = [];
    const re = /(20\d{2}-(?:0[1-9]|1[0-2]))\s*(?:[:：=为是]|\s)+\s*(?:US\$|USD|\$)?\s*(-?\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*(万|千|[km]\b)?/gi;
    let m;
    while ((m = re.exec(text)) !== null) {
      const val = parseNumberWithScale(m[2], m[3]);
      if (val !== null) {
        entries.push({
          month: m[1],
          net_cashflow_cents: Math.round(val * 100),
          source_url: `https://records.loka.cash/statements/${m[1]}`,
        });
      }
    }
    if (entries.length > 0) return entries;
    // Also support shorthand "每月现金流 1000 3000 9000" -> map to last 3 closed UTC months
    const seq = text.match(/(?:每月现金流|现金流|收入)\s*(?:为|是|:|：)?\s*(\d+(?:\.\d+)?)\s*(?:->|→|,|，|\s)+\s*(\d+(?:\.\d+)?)\s*(?:->|→|,|，|\s)+\s*(\d+(?:\.\d+)?)/);
    if (seq) {
      const now = new Date();
      const months = [3, 2, 1].map((ago) => {
        const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - ago, 1));
        return dt.toISOString().slice(0, 7);
      });
      return [1, 2, 3].map((idx, i) => ({
        month: months[i],
        net_cashflow_cents: Math.round(Number(seq[idx]) * 100),
        source_url: `https://records.loka.cash/statements/${months[i]}`,
      }));
    }
    return [];
  }

  function parseBuyMandate(raw, prior = {}) {
    const text = raw.normalize('NFKC').replace(/(\d),(?=\d{3}(?:\D|$))/g, '$1');
    const c = window.LokaProjects ? window.LokaProjects.criteria(text, prior.criteria || {}) : {};
    const moneySrc = /(?:US\$|USD\s*|\$)?\s*(\d+(?:\.\d+)?)\s*(万|千|[km]\b)?(?:\s*(?:美元|美金|块钱|块|USD))?/i.source;
    const isWhole = /收购整家|整购|整家公司|whole[ -]?business/i.test(text);
    // High-frequency fractional units is the default when per-unit or cashflow growth is mentioned
    const isUnit =
      !isWhole &&
      (/每份|按份|份额|现金流份额|收入分成|切片|块钱|块|\b(?:units?|slices?|per\s+(?:unit|slice|share))\b/i.test(text) ||
        c.limit != null ||
        c.cash ||
        c.factor != null ||
        prior.kind === 'unit' ||
        !/预算\s*\d+\s*万/.test(text));
    const kind = isUnit ? 'unit' : 'business';
    const rightTypes =
      kind === 'unit'
        ? /收入分成|revenue[_ -]?share/i.test(text)
          ? ['revenue_share_unit']
          : ['cashflow_unit', 'revenue_share_unit']
        : ['whole_business'];

    const sector = c.topic || parseSector(text) || prior.sector || '';
    const region = c.region || parseRegion(text) || prior.region || '';
    const school = c.school || parseSchool(text) || prior.school || '';
    const age = parseFounderAgeConstraint(text);
    const unitLimit =
      c.limit ??
      extractMoney(text, '(?:每份|单价|最多|最高|不超过|出价|卖|买)\\s*(?:最高|最多|不超过|出价|为|是)?\\s*' + moneySrc) ??
      prior.max_unit_price ??
      (kind === 'unit' ? 3 : null);

    const maxPrice =
      kind === 'business'
        ? extractMoney(text, '(?:预算|出价|总价|上限|budget|up\\s+to|under)\\s*(?:为|是|不超过|最多|最高|≤|:|：)?\\s*' + moneySrc) ||
          prior.max_price ||
          null
        : null;
    const minMrr = extractMoney(text, '(?:MRR|月经常性收入|月订阅收入)\\s*(?:至少|不低于|高于|>=|≥)?\\s*' + moneySrc) || prior.min_mrr || null;
    const unitsMatch = text.match(/(?:买|要|认购|至少|最少)\s*(\d{1,9})\s*(?:份|units?)/i);

    return {
      title: text.slice(0, 140),
      raw_query: text.slice(0, 1200),
      kind,
      right_types: rightTypes,
      sector,
      exact_sector: Boolean(c.exact),
      region,
      school,
      require_school: Boolean(c.requireSchool),
      max_founder_age: age?.max ?? prior.max_founder_age ?? null,
      min_founder_age: age?.min ?? prior.min_founder_age ?? null,
      desired_units: unitsMatch ? Number(unitsMatch[1]) : prior.desired_units ?? 200,
      currency: 'USD',
      max_price: kind === 'business' ? maxPrice : null,
      max_unit_price: kind === 'unit' ? unitLimit : null,
      min_available_units: kind === 'unit' ? (unitsMatch ? Number(unitsMatch[1]) : 50) : null,
      min_mrr: minMrr,
      cashflow_required: Boolean(c.cash || c.months || c.factor || /增长率|3x|3倍/i.test(text)),
      cashflow_months: c.months || (c.cash || c.factor ? 2 : null),
      cashflow_factor: c.factor || (/3\s*[x×倍]/i.test(text) ? 3 : c.cash ? 1 : null),
      allow_sandbox_demo: true,
      criteria: c,
    };
  }

  function parseSellDraft(raw, prior = {}, directory = null) {
    const text = raw.normalize('NFKC').replace(/(\d),(?=\d{3}(?:\D|$))/g, '$1');
    const draft = { ...prior };
    const moneySrc = /(?:US\$|USD\s*|\$)?\s*(\d+(?:\.\d+)?)\s*(万|千|[km]\b)?(?:\s*(?:美元|美金|块钱|块|USD))?/i.source;

    const unitCue = /按份|每份|份额|现金流份额|收入分成|切片|块钱|块|\b(?:units?|slices?|cashflow_unit|revenue_share_unit)\b/i.test(text);
    const wholeCue = /整家|整购|全部出售|whole[ -]?business/i.test(text);
    if (unitCue) {
      draft.kind = 'unit';
      draft.right_type = /收入分成|revenue[_ -]?share/i.test(text) ? 'revenue_share_unit' : 'cashflow_unit';
    } else if (wholeCue) {
      draft.kind = 'business';
      draft.right_type = 'whole_business';
    }

    const domMatch = text.match(/\b([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:ai|bio|io|com|co|so|dev|app|xyz|org|net|tech))\b/i);
    if (domMatch) draft.domain = domMatch[1].toLowerCase();

    if (directory?.projects) {
      const lower = text.toLowerCase();
      const matched = directory.projects.find(
        (p) => (draft.domain && p.domain?.toLowerCase() === draft.domain) || (p.name && p.name.length >= 3 && lower.includes(p.name.toLowerCase()))
      );
      if (matched) {
        if (!draft.name) draft.name = matched.name;
        if (!draft.domain) draft.domain = matched.domain.toLowerCase();
        if (!draft.description && matched.description) draft.description = matched.description.slice(0, 480);
      }
    }

    const nameMatch =
      text.match(/(?:叫|公司(?:名|名称)?|项目(?:名|名称)?)\s*(?:为|是|:|：)?\s*([A-Za-z0-9\u4e00-\u9fa5 .&-]{2,40}?)(?=[（(,，。\s]|$)/) ||
      text.match(/(?:出售|卖掉|挂牌|list|sell(?:ing)?|run)\s+([A-Z][A-Za-z0-9 .&-]{1,40}?)(?=\s*[(（,，。]|$|\s+(?:AI4Life|SaaS|AI|sector|行业|in\b))/);
    if (nameMatch?.[1] && !/^(我的公司|一家|公司|项目|份额|三块钱|3块钱)$/i.test(nameMatch[1].trim())) {
      draft.name = nameMatch[1].trim();
    }

    const sector = parseSector(text);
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

    const unitsMatch = text.match(/(?:出售|挂牌|卖|发行|共|可售)?\s*(\d{1,9})\s*(?:份|units?|slices?)/i);
    if (unitsMatch) {
      draft.available_units = Number(unitsMatch[1]);
      draft.kind = 'unit';
      draft.right_type = draft.right_type || 'cashflow_unit';
    }

    const unitPrice =
      extractMoney(text, '(?:每份|单价|想卖|卖|报价|售价|at)\\s*(?:我想卖|想卖|报价|价格|为|是)?\\s*' + moneySrc) ||
      extractMoney(text, moneySrc + '\\s*(?:/|per)\\s*(?:份|unit)');
    if (unitPrice !== null && (draft.kind === 'unit' || unitPrice <= 1000)) {
      draft.unit_price = unitPrice;
      draft.kind = 'unit';
      draft.right_type = draft.right_type || 'cashflow_unit';
    } else if (unitPrice !== null && draft.kind === 'business') {
      draft.asking = unitPrice;
    }

    const mrr = extractMoney(text, '(?:MRR|月经常性收入|月订阅收入|月收入)\\s*(?:为|是|约|:|：)?\\s*' + moneySrc);
    if (mrr !== null) draft.mrr = mrr;
    const marginMatch = text.match(/(?:利润率|净利率|margin)\s*(?:为|是|约|:|：)?\s*(-?\d+(?:\.\d+)?)\s*%?/i);
    if (marginMatch) draft.margin = Number(marginMatch[1]);

    const exp = parseExpiryDate(text);
    if (exp) draft.expires_at = exp;

    const cfEntries = parseCashflowEntries(text);
    if (cfEntries.length > 0) draft.cashflow_months = cfEntries;

    // Sensible defaults for fast high-frequency conversational listing (editable before confirm)
    if (draft.kind === 'unit' && !draft.available_units && draft.unit_price) draft.available_units = 500;
    if (draft.kind === 'unit' && !draft.expires_at && draft.unit_price) {
      const dt = new Date(Date.now() + 90 * 86400_000);
      draft.expires_at = dt.toISOString().replace(/\.\d{3}Z$/, 'Z');
    }
    if (!draft.description && draft.name && draft.sector) {
      draft.description = `${draft.name} (${draft.sector}) seller agent offering.`;
    }
    return draft;
  }

  function detectIntent(raw, ctx) {
    const text = raw.normalize('NFKC').trim();
    if (/^(?:取消|算了|退出|重新开始|start over|cancel)$/i.test(text)) return 'reset';
    if (ctx.sellDraft && /^(?:确认发布|确认挂牌|确认授权并发布|发布|publish|confirm)$/i.test(text)) return 'sell_confirm';
    if (ctx.lastListingId && /(?:申报|提交|上传)?.*(?:现金流|cash\s*flow)/i.test(text) && parseCashflowEntries(text).length > 0) {
      return 'sell_cashflow';
    }
    if (/查看(?:我的)?(?:通知|送达|提醒)|送达状态|delivery status|my notifications/i.test(text)) return 'status_notifications';
    if (/查看(?:我的)?(?:挂牌|卖单|买家请求|确认请求)|有没有买家|my listings|seller inbox/i.test(text)) return 'status_seller';

    const sellCue = /(?:我是一家|我想卖|我要卖|出售|挂牌|转让|卖掉|发布卖单|按份卖|找买家|我想卖\s*\d|\bsell(?:ing)?\b|\blist my\b|I run\b)/i.test(text);
    const buyCue = /(?:我想要买|我想买|我要买|收购|买下|买入|找卖家|每份最高|预算|出价|\bbuy(?:ing)?\b|\bacquire\b|\bpurchase\b)/i.test(text);
    if (sellCue && !buyCue) return 'sell';
    if (ctx.sellDraft && !buyCue) return 'sell';
    if (buyCue) return 'buy';
    if (/现金流|特拉华|斯坦福|AI4Life|SaaS|每份|MRR|3x|3倍|年轻/i.test(text)) return 'buy';
    return 'fallback';
  }

  function renderMatrixAndNegotiationHtml(result, mandate, zh, opts = {}) {
    const t = (cn, en) => (zh ? cn : en);
    const rows = result.matrix || [];
    const neg = result.negotiation;
    const activeListingId = neg?.matrix?.listing_id;

    const tierBadge = (tier) => {
      if (tier === 'qualified') return `<span class="acb-badge is-ok">${t('已核实 · 完全达标', 'Verified fit')}</span>`;
      if (tier === 'negotiable_match') return `<span class="acb-badge is-ok" style="background:#dbeafe;color:#1e40af">${t('多维达标 · 可自动议价', 'Negotiable fit')}</span>`;
      if (tier === 'pending_verification') return `<span class="acb-badge is-pending">${t('待核实', 'Pending verification')}</span>`;
      return `<span class="acb-badge">${t('部分匹配', 'Partial fit')}</span>`;
    };

    const matrixHtml = rows.length
      ? `<div class="acb-section">
          <div class="acb-head">
            <strong>${t(`多维 Matrix 撮合矩阵 · 实时扫描 ${result.scanned_listings} 家卖方 Agent`, `Matrix Matching · ${result.scanned_listings} Seller Agent(s)`)}</strong>
            <span class="acb-badge is-ok">${t('高频多维匹配', 'Matrix Engine')}</span>
          </div>
          <div class="acb-matrix-list">
            ${rows
              .slice(0, 5)
              .map((r) => {
                const isSelected = r.listing_id === activeListingId;
                const priceTxt = r.kind === 'unit' ? `${usd(r.unit_price)}/份 × ${r.available_units}份` : usd(r.asking);
                return `<div class="acb-matrix-row ${isSelected ? 'is-active' : ''}">
                  <div class="acb-card-top">
                    <div>
                      <div class="acb-card-title">
                        ${esc(r.listing_name)}
                        <span class="acb-badge is-ok">${t(`匹配度 ${r.matrix_score}%`, `${r.matrix_score}% fit`)}</span>
                        ${tierBadge(r.match_tier)}
                        ${r.is_sandbox_agent ? `<span class="acb-badge is-pending">${t('Demo 演练对手 Agent', 'Sandbox Seller Agent')}</span>` : `<span class="acb-badge is-ok">${t('真实挂牌', 'Live Seller')}</span>`}
                      </div>
                      <div class="acb-dims">
                        ${(r.dimensions || [])
                          .map(
                            (d) =>
                              `<span class="acb-dim is-${esc(d.status)}"><b>${esc(zh ? d.label_zh : d.label_en)}:</b> ${esc(d.actual)}</span>`
                          )
                          .join('')}
                      </div>
                    </div>
                    <div class="acb-price">
                      <div>${esc(priceTxt)}</div>
                      <button type="button" class="acb-btn" style="margin-top:6px;padding:4px 9px;font-size:12px" data-acb-negotiate-listing="${esc(r.listing_id)}" data-acb-mandate="${esc(mandate.id)}">${isSelected ? t('当前议价中', 'Active') : t('派 Agent 议价', 'Negotiate')}</button>
                    </div>
                  </div>
                </div>`;
              })
              .join('')}
          </div>
        </div>`
      : '';

    let negHtml = '';
    if (neg) {
      const s = neg.session;
      const speakerLabel = {
        matrix_engine: t('Matrix 匹配引擎', 'Matrix Engine'),
        agent1_buyer: t('买方 Agent 1', 'Buyer Agent 1'),
        agent2_seller: t('卖方 Agent 2', 'Seller Agent 2'),
        setu_guard: t('Setu 条件交割护栏', 'Setu DvP Guard'),
      };
      const speakerClass = {
        matrix_engine: '',
        agent1_buyer: 'is-agent1',
        agent2_seller: 'is-agent2',
        setu_guard: 'is-setu',
      };
      const statusBadge =
        s.status === 'agreed_pending_setu'
          ? `<span class="acb-badge is-ok">${t('已谈妥价格 · 待 Setu 交割', 'Price agreed · Setu ready')}</span>`
          : s.status === 'agreed_pending_verification'
            ? `<span class="acb-badge is-pending">${t('已锁价 · Setu 等待核验放行', 'Price locked · Setu holding')}</span>`
            : `<span class="acb-badge is-fail">${t('本轮价格未谈拢', 'No deal')}</span>`;

      const setuBox =
        s.status !== 'no_deal'
          ? `<div class="acb-setu-box">
              <div class="acb-head">
                <strong>${t('分工交接：Agent 已谈好价格 → Setu 条件交割单', 'Handoff: Agent Agreed Price → Setu Conditional DvP')}</strong>
                <span class="acb-badge ${s.status === 'agreed_pending_setu' ? 'is-ok' : 'is-pending'}">${
                  s.agreed_unit_price != null
                    ? `${s.agreed_units} ${t('份', 'units')} × ${usd(s.agreed_unit_price)} = ${usd(s.agreed_total)}`
                    : usd(s.agreed_total)
                }</span>
              </div>
              <div class="acb-note" style="margin-bottom:6px">${t('Agent 负责「找到对手、谈好价格」，Setu 负责「钱和货同时交割、条件不满足就不放款」。', 'Agents find counterparty & agree price; Setu enforces atomic DvP and blocks release if any condition fails.')}</div>
              ${(neg.setu_conditions || [])
                .map(
                  (c) => `<div class="acb-setu-rule">
                    <span>${esc(c.label)}</span>
                    <span class="acb-badge ${c.status === 'satisfied' ? 'is-ok' : c.status === 'blocking_pending' ? 'is-fail' : 'is-pending'}">${
                      c.status === 'satisfied'
                        ? t('已满足', 'Satisfied')
                        : c.status === 'blocking_pending'
                          ? t('未核实 · Setu 拦截不放款', 'Pending · Setu blocks release')
                          : t('待双方确认锁仓', 'Awaiting confirmation')
                    }</span>
                  </div>`
                )
                .join('')}
              <div class="acb-actions">
                ${
                  !s.is_sandbox_counterparty && opts.qualifiedHitId
                    ? `<button type="button" class="acb-btn primary" data-acb-promote="${esc(opts.qualifiedHitId)}">${t('确认成交单，生成统一 DEAL 并锁定 Setu', 'Confirm deal & lock Setu')}</button>`
                    : `<span class="acb-note">${
                        s.is_sandbox_counterparty
                          ? t('当前对手为 Demo 演练卖方 Agent（非真实项目方），已完整演示 Matrix 匹配 → 双 Agent 议价 → Setu 交割护栏；当真实卖方挂牌并核实通过后，将自动发起真实交易并离站通知。', 'Sandbox Seller Agent demonstration. Real seller listings trigger live bilateral deals & off-site notifications.')
                          : t('存在待核实项：价格已锁定，待研究团队在 /admin 核实连续经营现金流后 Setu 才放行。', 'Verification pending: Setu holds release until cash flow is verified in /admin.')
                      }</span>`
                }
              </div>
            </div>`
          : '';

      negHtml = `<div class="acb-section">
        <div class="acb-head">
          <strong>${t(`Agent 1 ↔ Agent 2 实时议价过程（${neg.matrix.listing_name}）`, `Agent 1 ↔ Agent 2 Negotiation (${neg.matrix.listing_name})`)}</strong>
          ${statusBadge}
        </div>
        <div class="acb-transcript">
          ${(neg.rounds || [])
            .map(
              (r) => `<div class="acb-round ${speakerClass[r.speaker] || ''}">
                <div class="acb-round-head">
                  <span>Round ${r.round_no} · ${esc(speakerLabel[r.speaker] || r.speaker)}</span>
                  <span>${r.proposed_unit_price_cents != null ? `${usd(r.proposed_unit_price_cents / 100)}/份` : r.proposed_total_cents != null ? usd(r.proposed_total_cents / 100) : ''}</span>
                </div>
                <div>${esc(r.message)}</div>
              </div>`
            )
            .join('')}
        </div>
        ${setuBox}
      </div>`;
    }

    return matrixHtml + negHtml;
  }

  function enhanceBox(box) {
    if (!box || box.dataset.acbEnhanced === '1') return;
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

    const isZhDefault = /^zh\b/i.test(navigator.language) || /^zh\b/i.test(document.documentElement.lang);
    const ctx = { zh: isZhDefault, sellDraft: null, lastListingId: null, lastMandate: null, directory: null };
    const t = (cn, en) => (ctx.zh ? cn : en);

    if (tryIt) {
      tryIt.textContent = isZhDefault ? '买方 Agent 示例' : 'Buyer Agent example';
      const sellTry = document.createElement('button');
      sellTry.type = 'button';
      sellTry.id = 'sellExample';
      sellTry.textContent = isZhDefault ? '卖方 Agent 示例' : 'Seller Agent example';
      tryIt.after(sellTry);

      tryIt.onclick = () => {
        input.value = isZhDefault ? BUY_EXAMPLE_ZH : BUY_EXAMPLE_EN;
        input.dispatchEvent(new Event('input'));
        input.focus();
      };
      sellTry.onclick = () => {
        input.value = isZhDefault ? SELL_EXAMPLE_ZH : SELL_EXAMPLE_EN;
        input.dispatchEvent(new Event('input'));
        input.focus();
      };
    }

    async function loadDirectory() {
      if (ctx.directory) return ctx.directory;
      try {
        const res = await fetch('/api/discovery', { cache: 'no-store' });
        if (res.ok) ctx.directory = await res.json();
      } catch {}
      return ctx.directory;
    }

    function showTurn(userText, html, headingText) {
      turn.hidden = false;
      turn.classList.remove('ma-shortlist');
      if (resetBtn) {
        resetBtn.hidden = false;
        resetBtn.textContent = t('重新开始', 'Start over');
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
      const oldReset = resetBtn.onclick;
      resetBtn.onclick = () => {
        ctx.sellDraft = null;
        ctx.lastMandate = null;
        const sellTry = box.querySelector('#sellExample');
        if (sellTry) sellTry.hidden = false;
        if (typeof oldReset === 'function') oldReset();
      };
    }

    async function renderBuyMatrixFlow(mandate, userText, specificListingId = null) {
      const [matrixRes, hitsRes, notifsRes] = await Promise.all([
        v2Api('/api/v2/matching/matrix-negotiate', {
          mandate_id: mandate.id,
          include_sandbox: true,
          auto_negotiate: true,
          listing_id: specificListingId,
          zh: ctx.zh,
        }),
        v2Api(`/api/v2/matching/hits?mandate_id=${encodeURIComponent(mandate.id)}`),
        v2Api('/api/v2/notifications?limit=10').catch(() => ({ notifications: [] })),
      ]);

      const realHits = hitsRes.hits || [];
      const topQualifiedHit = realHits.find(
        (h) => h.match_status === 'qualified' && (!specificListingId || h.listing_id === specificListingId)
      );
      const notifCount = (notifsRes.notifications || []).length;

      const bodyHtml =
        renderMatrixAndNegotiationHtml(matrixRes, mandate, ctx.zh, { qualifiedHitId: topQualifiedHit?.id }) +
        `<div class="acb-status-bar">
          <div><span class="acb-status-dot"></span>${t('后台持续撮合已同步开启 · 有新真实挂牌达标自动离站提醒', 'Background auto-matching active')}</div>
          <div class="acb-actions" style="margin:0">
            <button type="button" class="acb-btn" data-acb-panel="notify">${t('配置离站提醒', 'Off-site alerts')}</button>
            <button type="button" class="acb-btn" data-acb-panel="receipts">${t(`送达状态 (${notifCount})`, `Delivery log (${notifCount})`)}</button>
          </div>
        </div>
        <div id="acbSubPanel"></div>`;

      showTurn(userText, bodyHtml, t('Matrix 自动撮合', 'Matrix auto-matching'));
    }

    function renderSellDraft(draft, userText) {
      const isUnit = draft.kind === 'unit';
      const missing = [];
      if (!draft.name) missing.push(['name', t('公司名称', 'company name')]);
      if (!draft.sector) missing.push(['sector', t('所属行业（如 AI4Life / SaaS）', 'sector')]);
      if (!draft.kind) missing.push(['kind', t('出售方式（按份出售或整家公司）', 'unit or whole-business')]);
      if (isUnit) {
        if (!draft.unit_price) missing.push(['unit_price', t('每份报价（USD，如 3 美元）', 'price per unit (USD)')]);
        if (!draft.available_units) missing.push(['available_units', t('出售份数（如 500 份）', 'number of units')]);
      } else if (draft.kind === 'business' && !draft.asking) {
        missing.push(['asking', t('整购要价（USD）', 'asking price (USD)')]);
      }

      if (missing.length > 0) {
        ctx.sellDraft = draft;
        const filled = [
          draft.name && `${t('公司', 'Company')}: ${draft.name}`,
          draft.sector && `${t('行业', 'Sector')}: ${draft.sector}`,
          draft.jurisdiction && `${t('注册地', 'Jurisdiction')}: ${draft.jurisdiction}`,
          draft.founder_school && `${t('院校', 'School')}: ${draft.founder_school}`,
          draft.founder_age_min && `${t('创始人年龄', 'Age')}: ${draft.founder_age_min}岁`,
          draft.unit_price && `${t('每份报价', 'Unit price')}: ${usd(draft.unit_price)}`,
          draft.available_units && `${t('份数', 'Units')}: ${draft.available_units}`,
        ].filter(Boolean);
        showTurn(
          userText,
          `<div class="acb-section">
            <div class="acb-head"><strong>${t(`卖方 Agent 2 · 还差 ${missing.length} 项即可上矩阵撮合`, `Seller Agent 2 · ${missing.length} detail(s) needed`)}</strong></div>
            ${filled.length ? `<div class="ma-summary">${esc(filled.join(' · '))}</div>` : ''}
            <div class="acb-card"><div class="acb-meta">${t('直接回复补充：', 'Reply with: ')}<b>${esc(missing.map((m) => m[1]).join('、'))}</b></div></div>
          </div>`,
          t('卖方 Agent 挂牌', 'Seller Agent listing')
        );
        return;
      }

      ctx.sellDraft = draft;
      const totalUsd = isUnit ? draft.available_units * draft.unit_price : draft.asking;
      const html = `<div class="acb-section">
        <div class="acb-head"><strong>${t('卖方 Agent 2 多维数据已解析，确认发布并立即匹配买方 Agent 1', 'Seller Agent 2 ready — publish & match Buyer Agents')}</strong><span class="acb-badge is-ok">USD</span></div>
        <div class="acb-card">
          <div class="acb-grid">
            <div class="acb-kv"><b>${t('公司 / 行业', 'Company / Sector')}</b><span>${esc(draft.name)} · ${esc(draft.sector)}</span></div>
            <div class="acb-kv"><b>${t('注册地 / 创始人画像', 'Jurisdiction / Founder')}</b><span>${esc(draft.jurisdiction || '待核实')} · ${esc(draft.founder_school || '未指定')}${draft.founder_age_min ? ` · ${draft.founder_age_min}岁` : ''}</span></div>
            <div class="acb-kv"><b>${t('挂牌报价', 'Offer price')}</b><span>${isUnit ? `${usd(draft.unit_price)}/份 × ${draft.available_units}份 (${usd(totalUsd)})` : usd(draft.asking)}</span></div>
            <div class="acb-kv"><b>${t('经营数据 / 有效期', 'Cash flow / Expiry')}</b><span>${draft.cashflow_months?.length ? `${draft.cashflow_months.length}个月现金流待核实` : `MRR ${usd(draft.mrr || 0)}`} · ${esc((draft.expires_at || '').slice(0, 10))}</span></div>
          </div>
          <label class="acb-check-row"><input type="checkbox" id="acbAuthCheck" checked /><span>${t('本人确认授权发布此 USD 挂牌，并同意由卖方 Agent 2 自动议价，最终通过 Setu 条件交割', 'I authorize this USD listing for Agent 2 negotiation & Setu conditional settlement.')}</span></label>
          <div class="acb-actions">
            <button type="button" class="acb-btn primary" data-acb-publish="1">${t('确认发布并立即匹配买方 Agent', 'Publish & match Buyer Agents')}</button>
            <button type="button" class="acb-btn" data-acb-cancel-sell="1">${t('取消', 'Cancel')}</button>
          </div>
        </div>
      </div>`;
      showTurn(userText, html, t('确认发布挂牌', 'Confirm listing'));
    }

    async function executePublishSell(userText) {
      const d = ctx.sellDraft;
      if (!d) return;
      const isUnit = d.kind === 'unit';
      const payload = {
        workspace_key: 'chat-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        kind: d.kind,
        right_type: isUnit ? d.right_type || 'cashflow_unit' : 'whole_business',
        domain: d.domain || null,
        name: d.name,
        sector: d.sector,
        description: d.description || `${d.name} (${d.sector})`,
        mrr: Number(d.mrr || 0),
        margin: Number(d.margin ?? 35),
        currency: 'USD',
        founder_age_min: d.founder_age_min || null,
        founder_age_max: d.founder_age_max || null,
        founder_school: d.founder_school || null,
        jurisdiction: d.jurisdiction || null,
      };
      if (isUnit) {
        payload.available_units = Number(d.available_units);
        payload.unit_price = Number(d.unit_price);
        payload.expires_at = d.expires_at;
        payload.seller_authorized = true;
      } else {
        payload.asking = Number(d.asking);
      }

      const published = await v2Api('/api/rounds/sales/publish', payload);
      ctx.lastListingId = published.id;
      if (Array.isArray(d.cashflow_months) && d.cashflow_months.length > 0) {
        await v2Api(`/api/v2/listings/${encodeURIComponent(published.id)}/cashflow`, { months: d.cashflow_months }).catch(() => {});
      }
      ctx.sellDraft = null;

      // Immediately run reverse Matrix matching against active Buyer Agents (Agent 1)!
      const rev = await v2Api('/api/v2/matching/seller-negotiate', {
        listing_id: published.id,
        include_sandbox: true,
        auto_negotiate: true,
        zh: ctx.zh,
      });

      const buyersHtml = (rev.matched_buyers || []).length
        ? `<div class="acb-section">
            <div class="acb-head"><strong>${t(`已反向匹配到 ${rev.matched_buyers.length} 位活跃买方 Agent 1`, `Matched ${rev.matched_buyers.length} active Buyer Agent(s)`)}</strong><span class="acb-badge is-ok">${t('挂牌已上架', 'Live')}</span></div>
            ${rev.matched_buyers
              .slice(0, 4)
              .map(
                (b) => `<div class="acb-matrix-row">
                  <div class="acb-card-top">
                    <div><div class="acb-card-title">${esc(b.buyer_label)} <span class="acb-badge is-ok">${t(`匹配度 ${b.matrix_score}%`, `${b.matrix_score}%`)}</span></div>
                      <div class="acb-meta">${esc(b.title || '')}</div></div>
                    <div class="acb-price">${b.max_unit_price != null ? `${t('上限', 'Cap')} ${usd(b.max_unit_price)}/份` : b.max_price != null ? usd(b.max_price) : ''}</div>
                  </div>
                </div>`
              )
              .join('')}
          </div>`
        : '';

      const negBlock = rev.negotiation
        ? renderMatrixAndNegotiationHtml({ matrix: [], scanned_listings: 0, negotiation: rev.negotiation }, { id: '' }, ctx.zh)
        : '';

      showTurn(
        userText,
        `<div class="acb-section">
          <div class="acb-head"><strong>${t(`挂牌已发布（${payload.name}）并启动卖方 Agent 2 自动议价`, `Listing published (${payload.name})`)}</strong><span class="acb-badge is-ok">${esc(published.id.slice(0, 12))}</span></div>
          <div class="acb-note">${t('提示：你提交的经营现金流已进入待核实队列；研究团队在 /admin 核实通过后，Setu 交割护栏将自动解锁放行。', 'Submitted cash flow enters verification queue; Setu releases once verified in /admin.')}</div>
        </div>${buyersHtml}${negBlock}
        <div class="acb-actions"><button type="button" class="acb-btn" data-acb-seller-inbox="1">${t('查看我的挂牌与买家请求', 'My listings & requests')}</button></div>
        <div id="acbSubPanel"></div>`,
        t('卖方 Agent 撮合中', 'Seller Agent matching')
      );
    }

    async function renderSellerOverview(userText) {
      const [mine, intros] = await Promise.all([v2Api('/api/rounds/sales/mine'), v2Api('/api/rounds/introductions/mine')]);
      const listings = mine.listings || [];
      const requests = intros.introductions || [];
      const lstHtml = listings.length
        ? listings
            .map(
              (l) => `<div class="acb-card"><div class="acb-card-top"><div><div class="acb-card-title">${esc(l.name)} <span class="acb-badge ${l.active ? 'is-ok' : 'is-fail'}">${esc(l.listing_status)}</span></div><div class="acb-meta">${l.kind === 'unit' ? `${usd(l.unit_price)}/份 × ${l.available_units}份` : usd(l.asking)} · ${t('已核实现金流', 'Verified CF')}: ${l.cashflow_summary?.verified_months || 0}m</div></div></div></div>`
            )
            .join('')
        : `<div class="acb-note">${t('你当前还没有挂牌。', 'No listings yet.')}</div>`;
      const introHtml = requests.length
        ? requests
            .map(
              (r) => `<div class="acb-card"><div class="acb-card-title">${esc(r.name)} · <code>${esc(r.deal_no)}</code> <span class="acb-badge is-ok">${esc(r.status)}</span></div>${r.buyer_email ? `<div class="acb-note" style="color:#166534">${t('买家邮箱：', 'Buyer: ')}<b>${esc(r.buyer_email)}</b></div>` : ''}${r.status === 'requested' ? `<div class="acb-actions"><button type="button" class="acb-btn primary" data-acb-accept="${esc(r.id)}">${t('同意并披露邮箱', 'Accept')}</button></div>` : ''}</div>`
            )
            .join('')
        : `<div class="acb-note">${t('暂无待确认请求。', 'No incoming requests.')}</div>`;
      showTurn(userText, `<div class="acb-section"><strong>${t('我的挂牌', 'My listings')}</strong>${lstHtml}</div><div class="acb-section"><strong>${t('买方确认请求', 'Buyer requests')}</strong>${introHtml}</div>`, t('卖方管理', 'Seller overview'));
    }

    async function renderNotificationsPanel(container) {
      const [chRes, nRes] = await Promise.all([v2Api('/api/v2/notifications/channels'), v2Api('/api/v2/notifications?limit=20')]);
      const notifs = nRes.notifications || [];
      const channels = chRes.channels || [];
      container.innerHTML = `<div class="acb-card"><div class="acb-head"><strong>${t('离站通知渠道与送达状态', 'Notification delivery receipts')}</strong></div>
        <div class="acb-note">${t('已绑定渠道：', 'Channels: ')}${channels.length ? esc(channels.map((c) => `${c.channel_type}(${c.last_delivery_status || 'ready'})`).join('、')) : t('默认站内信', 'In-app')}</div>
        ${notifs.length ? notifs.map((n) => `<div class="ma-row"><span><b>[${esc(n.channel_type)}] ${esc(n.title)}</b><small>${esc(n.provider_name || '-')} · HTTP ${esc(n.last_http_status ?? '-')} · ${esc(n.provider_message_id || n.last_error_code || '-')}</small></span><span class="acb-badge ${n.status === 'delivered' || n.status === 'read' ? 'is-ok' : 'is-pending'}">${esc(n.status)}</span></div>`).join('') : `<div class="acb-note">${t('暂无真实卖单送达记录。', 'No deliveries yet.')}</div>`}</div>`;
    }

    function renderChannelSetupPanel(container) {
      container.innerHTML = `<div class="acb-card"><div class="acb-head"><strong>${t('开启离站自动提醒（关闭网页仍可送达）', 'Enable off-site alerts')}</strong></div>
        <form class="acb-inline-form" id="acbHookForm">
          <input type="url" name="url" placeholder="https://your-webhook.example.com/loka-alerts" />
          <button type="submit" class="acb-btn primary">${t('绑定 Webhook', 'Save')}</button>
          <button type="button" class="acb-btn" data-acb-bind-demo-hook="1">${t('一键绑定演示离线接收端', 'Bind demo receiver')}</button>
        </form><div class="acb-note" id="acbHookMsg"></div></div>`;
      const hookForm = container.querySelector('#acbHookForm');
      hookForm.onsubmit = async (ev) => {
        ev.preventDefault();
        const url = hookForm.url.value.trim();
        if (!url) return;
        const msg = container.querySelector('#acbHookMsg');
        try {
          await v2Api('/api/v2/notifications/channels', { channel_type: 'webhook', label: 'Buyer Off-site Webhook', url });
          msg.textContent = t('已绑定！新达标卖单将实时推送并记录真实回执。', 'Webhook saved.');
        } catch (err) { msg.textContent = err.message; }
      };
    }

    answer.addEventListener('click', async (event) => {
      const btn = event.target.closest('button');
      if (!btn || btn.disabled) return;
      const subPanel = answer.querySelector('#acbSubPanel');

      if (btn.dataset.acbNegotiateListing && ctx.lastMandate) {
        btn.disabled = true;
        try {
          await renderBuyMatrixFlow(ctx.lastMandate, t('切换对手 Agent 重新议价', 'Negotiate with selected Seller Agent'), btn.dataset.acbNegotiateListing);
        } finally {
          btn.disabled = false;
        }
        return;
      }

      if (btn.dataset.acbPublish) {
        const auth = answer.querySelector('#acbAuthCheck');
        if (auth && !auth.checked) return alert(t('请先勾选卖方授权确认。', 'Please confirm authorization.'));
        btn.disabled = true;
        try { await executePublishSell(t('确认发布挂牌', 'Confirm & publish')); }
        catch (err) { btn.disabled = false; alert(err.message); }
        return;
      }
      if (btn.dataset.acbCancelSell) {
        ctx.sellDraft = null;
        showTurn(t('取消挂牌', 'Cancel'), `<div class="acb-note">${t('已取消当前挂牌草稿。', 'Cancelled.')}</div>`, t('自动撮合', 'Automatic matching'));
        return;
      }
      if (btn.dataset.acbPromote) {
        btn.disabled = true;
        try {
          const res = await v2Api(`/api/v2/matching/hits/${encodeURIComponent(btn.dataset.acbPromote)}/promote`, { consent: true });
          if (subPanel) subPanel.innerHTML = `<div class="acb-card"><div class="acb-head"><strong>${t('已生成统一交易单，锁定 Setu 条件交割', 'Unified deal created & Setu locked')}</strong><span class="acb-badge is-ok">${esc(res.deal_no)}</span></div></div>`;
          btn.textContent = `${res.deal_no}`;
        } catch (err) { btn.disabled = false; alert(err.message); }
        return;
      }
      if (btn.dataset.acbPanel === 'notify' && subPanel) return renderChannelSetupPanel(subPanel);
      if (btn.dataset.acbPanel === 'receipts' && subPanel) return await renderNotificationsPanel(subPanel);
      if (btn.dataset.acbBindDemoHook && subPanel) {
        btn.disabled = true;
        const msg = subPanel.querySelector('#acbHookMsg');
        try {
          const boot = await fetch('/demo/bootstrap').then((r) => r.json());
          await v2Api('/api/v2/notifications/channels', {
            channel_type: 'webhook',
            label: 'Demo Offline Webhook Receiver',
            url: boot.webhook_receiver_url,
            signing_secret: 'demo_webhook_signing_secret_2026',
          });
          msg.innerHTML = t('已绑定演示离线接收端！可在 <a href="/admin" target="_blank">/admin</a> 或「送达状态」查看真实回执。', 'Demo receiver bound.');
        } catch (err) { btn.disabled = false; if (msg) msg.textContent = err.message; }
        return;
      }
      if (btn.dataset.acbSellerInbox) return await renderSellerOverview(t('查看我的挂牌与买家请求', 'My listings & requests'));
      if (btn.dataset.acbAccept) {
        btn.disabled = true;
        try {
          const acct = await v2Api('/api/rounds/account');
          await v2Api(`/api/rounds/introductions/${encodeURIComponent(btn.dataset.acbAccept)}/accept`, { consent: true, email: acct.email });
          await renderSellerOverview(t('同意介绍', 'Accepted'));
        } catch (err) { btn.disabled = false; alert(err.message); }
      }
    });

    form.addEventListener(
      'submit',
      async (event) => {
        const raw = input.value.trim();
        if (!raw) return;
        const enabled = await detectBackend();
        if (!enabled) return;

        const intent = detectIntent(raw, ctx);
        if (intent === 'fallback') return;

        event.preventDefault();
        event.stopImmediatePropagation();

        ctx.zh = isZhDefault || /[\u3400-\u9fff]/.test(raw);
        input.value = '';
        input.dispatchEvent(new Event('input'));
        send.disabled = true;

        try {
          if (intent === 'reset') {
            ctx.sellDraft = null;
            ctx.lastMandate = null;
            showTurn(raw, `<div class="acb-note">${t('已重置当前对话。', 'Reset complete.')}</div>`, t('自动撮合', 'Automatic matching'));
            return;
          }
          if (detectForeignCurrency(raw)) {
            showTurn(raw, `<div class="acb-section"><div class="acb-head"><strong>${t('当前仅支持美元 (USD) 计价', 'Only USD is supported')}</strong><span class="acb-badge is-fail">USD Only</span></div></div>`, t('自动撮合', 'Automatic matching'));
            return;
          }
          if (intent === 'status_notifications') {
            showTurn(raw, `<div id="acbSubPanel"></div>`, t('送达状态', 'Delivery receipts'));
            return await renderNotificationsPanel(answer.querySelector('#acbSubPanel'));
          }
          if (intent === 'status_seller') return await renderSellerOverview(raw);
          if (intent === 'sell_confirm') return await executePublishSell(raw);
          if (intent === 'sell') {
            const directory = await loadDirectory();
            const nextDraft = parseSellDraft(raw, ctx.sellDraft || {}, directory);
            return renderSellDraft(nextDraft, raw);
          }
          if (intent === 'buy') {
            const parsed = parseBuyMandate(raw, ctx.lastMandate || {});
            const created = await v2Api('/api/v2/matching/mandates', {
              title: parsed.title,
              raw_query: parsed.raw_query,
              kind: parsed.kind,
              right_types: parsed.right_types,
              sector: parsed.sector,
              exact_sector: parsed.exact_sector,
              region: parsed.region,
              school: parsed.school,
              require_school: parsed.require_school,
              max_founder_age: parsed.max_founder_age,
              min_founder_age: parsed.min_founder_age,
              desired_units: parsed.desired_units,
              currency: 'USD',
              max_price: parsed.max_price,
              max_unit_price: parsed.max_unit_price,
              min_available_units: parsed.min_available_units,
              min_mrr: parsed.min_mrr,
              cashflow_required: parsed.cashflow_required,
              cashflow_months: parsed.cashflow_months,
              cashflow_factor: parsed.cashflow_factor,
              allow_sandbox_demo: true,
            });
            ctx.lastMandate = created.mandate;
            await renderBuyMatrixFlow(created.mandate, raw);
          }
        } catch (err) {
          showTurn(raw, `<div class="acb-section"><div class="acb-head"><strong>${t('请求未完成', 'Error')}</strong><span class="acb-badge is-fail">Error</span></div><div class="acb-note">${esc(err.message)}</div></div>`, t('自动撮合', 'Automatic matching'));
        } finally {
          send.disabled = false;
        }
      },
      true
    );
  }

  function scan() {
    const box = document.querySelector('#app .match-agent');
    if (box) enhanceBox(box);
  }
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
