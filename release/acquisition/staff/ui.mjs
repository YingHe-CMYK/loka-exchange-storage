// Server-rendered, script-free forms. Only render the operator's role-specific projection.
const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
const text = value => /@/.test(value ?? '') || value === '[redacted]' ? '已隐藏私人信息' : esc(value);
const usd = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const money = n => Number.isSafeInteger(n) ? usd.format(n/100) : '—';
const hidden = (name,value) => `<input type="hidden" name="${name}" value="${esc(value)}">`;
const cash = [
  ['subscription','订阅收入'], ['one_time','一次性收入'], ['refund','退款'],
  ['fee','手续费'], ['received','实际到账'],
];
const validAmount = (value,signed=false) =>
  Number.isSafeInteger(value) && Math.abs(value) <= 1e12 && (signed || value >= 0);
const hasMrr = item => !!item && Object.hasOwn(item,'mrr') && validAmount(item.mrr);
const inDate = (end,today) => typeof end === 'string' && /^\d{4}-\d\d-\d\d$/.test(end) && end >= today;
const stages = new Map([
  ['requested','待报价'], ['quoted','等待买家确认报价'], ['accepted','待交付'],
  ['delivered','等待买家验收'], ['approved','等待财务核销'], ['paid','已登记实收'],
  ['expired','授权已过期'], ['cancelled','买家已取消'], ['revoked','授权已撤回'],
]);
const closed = new Set(['cancelled','revoked','expired']);

function period(start) {
  if (typeof start !== 'string' || !/^\d{4}-(0[1-9]|1[012])$/.test(start)) return [];
  const [y,m] = start.split('-').map(Number);
  return [0,1,2].map(i => {
    const n = y*12+m-1+i;
    return String(Math.floor(n/12)).padStart(4,'0')+'-'+String(n%12+1).padStart(2,'0');
  });
}
function complete(months,start,end) {
  const dates = period(start);
  return dates.length===3 && dates[2]===end && Array.isArray(months) && months.length===3 &&
    dates.every((date,i) => months[i]?.month === date &&
      cash.every(([key]) => validAmount(months[i][key],key==='received')) &&
      (!Object.hasOwn(months[i],'mrr') || hasMrr(months[i])));
}

function form(action,id,content,confirmation,button) {
  return `<form action="/${action}" method="post" autocomplete="off">
    ${hidden('id',id)}${content}
    <label class="consent"><input type="checkbox" name="confirm" value="yes" required>
      <span>${confirmation}</span></label>
    <button type="submit">${button}</button></form>`;
}
function ref(name,label) {
  return `<label>${label}<input name="${name}" type="text" required maxlength="120"
    pattern="[a-zA-Z0-9][a-zA-Z0-9_\\-]{0,119}" title="请用英文字母或数字开头，只填字母、数字、连字符或下划线"></label>`;
}
function dollars(name,{signed=false,optional=false}={}) {
  return `<input type="text" name="${name}" maxlength="15" ${signed?'':'inputmode="decimal"'}
    pattern="${signed?'-?':''}[0-9]{1,11}([.][0-9]{1,2})?" title="请输入美元金额，最多两位小数"
    ${optional?'placeholder="可留空"':'required'}>`;
}
function revoke(order) {
  return `<details class="revoke"><summary>撤回本单授权</summary>
    ${form('revoke',order.id,hidden('stage',order.status),
      '确认终止本单并关闭资料和报告访问。已登记的实收记录会保留，此操作不会退款。','确认撤回授权')}</details>`;
}

function context(review) {
  if (!review) return '';
  return `<h2>${text(review.question)}</h2>
    ${review.url?`<p class="source" dir="auto">${text(review.url)}</p>`:'<p>公开链接不可用，请先核对来源。</p>'}
    ${review.status==='reviewed'?`<details class="answer"><summary>查看公开资料核对答复</summary>
    <p class="preserve">${text(review.answer)}</p><p class="source">${text(review.evidence_url)}</p></details>`:''}`;
}
function freeReview(review) {
  const waiting = review.status==='submitted';
  return `<article data-review-id="${esc(review.id)}"><aside>
    <strong class="${waiting?'next':''}">${waiting?'待答复':'已答复'}</strong>
    <small>公开资料核对</small><small>${esc(review.created_at?.slice(0,10))}</small></aside>
    <div>${context(review)}
    ${waiting?form('answer',review.id,`<label>给买家的答复
      <textarea name="answer" maxlength="4000" rows="4" required
        placeholder="列出能确认的数字、日期、来源与仍待核实的差异"></textarea></label>
      <label>公开证据链接<input type="url" name="evidence_url" placeholder="https://" required maxlength="2048" pattern="https://.+"></label>
      <p>仅使用公开资料，请去掉查询参数和私人联系方式。</p>`,
      '已复核答复和证据。提交后买家可在原账号查看，答复不能修改。','提交核对答复'):''}</div></article>`;
}

function statement(months,grant,source=false) {
  const entries = months.map((m,i)=>{
    const difference = m.received-(m.subscription+m.one_time-m.refund-m.fee);
    const rows = cash.map(([key,label])=>`<dt>${label}</dt><dd>${money(m[key])}</dd>`).join('');
    const mrr = hasMrr(grant?.months?.[i]) && hasMrr(m)
      ? `<dt class="line">月末 MRR</dt><dd class="line">${money(m.mrr)}</dd>` : '';
    return `<section><h4>${esc(m.month)}</h4><dl>${rows}<dt>未对账差额</dt>
      <dd class="${difference?'gap':''}">${money(difference)}</dd>${mrr}</dl></section>`;
  }).join('');
  return `<section class="${source?'seller-statement':'report'}">
    <h3>${source?'卖家自报，需核对':'已交付的核对结果'} <small>USD</small></h3>
    <div class="months">${entries}</div></section>`;
}
function quote(order,grant,today) {
  const terms = grant ? `value="${esc(grant.period_start)}" readonly` : 'required';
  const expiry = grant ? `max="${esc(grant.expires_on)}" value="${esc(grant.expires_on)}"` : '';
  return form('quote',order.id,`
    ${grant?hidden('seller_ref',grant.id):''}
    <h3>核实授权与报价</h3>
    <p>核对项目、获授权的接收方、财期与材料原件。仅登记内部凭证编号，请勿填写银行账号或联系方式。</p>
    <div class="fields">${ref('authority_ref','授权证明编号')}${ref('materials_ref','材料核验编号')}
    <label>连续三个完整月份的首月<input type="month" name="period_start" ${terms}></label>
    <label>授权截止日（含当天，UTC）<input type="date" name="expires_on" min="${today}" ${expiry} required></label>
    <label>三个月服务费（美元）${dollars('price_usd')}</label></div>`,
  '已独立核对卖家授权及三个月凭证。提交后价格锁定，买家书面同意后才能交付。','提交报价');
}
function deliver(order,grant) {
  const groups = period(order.period_start).map((month,i)=>{
    const item = grant?.months?.[i];
    const rows = hasMrr(item) ? [...cash,['mrr','月末 MRR']] : cash;
    const inputs = rows.map(([key,label])=>`<label class="entry${key==='mrr'?' line':''}">
      <span>${label}</span>${item?`<span class="declared">${money(item[key])}</span>`:''}
      ${dollars(key+'_'+i,{signed:key==='received',optional:key==='mrr'})}</label>`).join('');
    return `<fieldset class="${item?'compare':''}"><legend>${esc(month)} <small>USD</small></legend>
      ${hidden('month_'+i,month)}<div class="entry sub"><span>项目</span>${item?'<span>卖家自报</span>':''}<span>独立核对金额</span></div>
      ${inputs}</fieldset>`;
  }).join('');
  const mrr = grant?.months.some(hasMrr) ? '月末 MRR 单独复核，无法核实时请留空，不计入到账。' : '';
  return form('deliver',order.id,`${grant?hidden('seller_ref',grant.id):''}
    <div class="${grant?'seller-statement':'manual'}"><h3>填写独立核对结果</h3>
    <p>${grant?'卖家自报，需核对。':''}依据脱敏凭证填写美元金额。缺少凭证时暂停交付，不用零代替。实际到账可为负。${mrr}</p>
    ${groups}</div><p>未对账差额按实际到账减去扣除退款、手续费后的订阅与一次性收入计算。</p>`,
    '已核对三个财月的数据及接收方，仅交付脱敏汇总。买家验收后才可登记服务费。','交付核对报告');
}

// The authorization view in operations.mjs is authoritative. Refuse stale or
// inconsistent snapshots here too, including after the shorter quote expires.
function orderItem(order,review,today) {
  const {id,status,disclosure:g} = order;
  const live = !closed.has(status) && (status==='requested' || inDate(order.expires_on,today));
  const shared = live && g?.status==='shared' && g.id && inDate(g.expires_on,today) &&
    complete(g.months,g.period_start,g.period_end) && (status==='requested' ||
      (order.period_start===g.period_start && order.period_end===g.period_end && order.expires_on<=g.expires_on));
  const grant = shared ? g : null;
  const allowed = live && (g===null || shared);
  const active = allowed && (status==='requested' || status==='accepted');
  const label = (!allowed && ['requested','accepted'].includes(status)) ? '等待有效授权' : stages.get(status);
  const facts = order.price_cents ?
    `<b>${money(order.price_cents)}</b><small>核对期 ${esc(order.period_start)} 至 ${esc(order.period_end)}</small>
     <small>授权至 ${esc(order.expires_on)} UTC</small>` : '';
  let body = '';
  if (grant) {
    body += `<p class="grant">站内授权编号 <span data-disclosure-ref>${esc(grant.id)}</span>，有效至 ${esc(grant.expires_on)} UTC。</p>`;
    if (status!=='accepted') body += statement(grant.months,grant,true);
  }
  if (allowed && ['delivered','approved','paid'].includes(status) &&
      complete(order.report?.months,order.period_start,order.period_end)) {
    body += statement(order.report.months,grant);
  }
  if (active) body += status==='requested' ? quote(order,grant,today) : deliver(order,grant);
  else if (status==='expired' || (!live && !closed.has(status))) body += '<p>授权已到期，资料和报告已停止展示。</p>';
  else if (!allowed && !closed.has(status)) body += '<p>暂无有效的卖家资料，请先核对引荐和授权状态。</p>';
  if (!closed.has(status)) body += revoke(order);
  return {active,html:`<article data-order-id="${esc(id)}" data-status="${esc(status)}"><aside>
    <strong class="${active?'next':''}">${esc(label)}</strong><small>订单 ${esc(id)}</small>${facts}</aside>
    <div>${context(review)}${body}</div></article>`};
}
function payment(order) {
  const due = order.status==='approved';
  return `<article data-order-id="${esc(order.id)}" data-status="${esc(order.status)}">
    <aside><strong class="${due?'next':''}">${due?'待核销':'已登记实收'}</strong><small>订单 ${esc(order.id)}</small></aside>
    <div><h2>${due?'应收服务费':'已核销服务费'}　${money(order.price_cents)}</h2>
    ${due?form('pay',order.id,`<div class="fields">${ref('receipt_ref','实收凭证编号')}
      <label>实收金额（美元）${dollars('received_usd')}</label></div>`,
      '已核对独立到账凭证、订单号和实收金额。登记仅用于人工核销，不会向买家扣款。','登记实收'):''}</div></article>`;
}

const styles = `
:root{--ink:#182535;--muted:#546476;--rule:#dde4e9;--green:#006857;--paper:#f4f7f8;color-scheme:light}
*{box-sizing:border-box}
body{margin:0;color:var(--ink);background:#fff;font:15px/1.62 "Helvetica Neue","PingFang SC","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
header,main{width:min(1020px,100%);margin:auto;padding:0 clamp(16px,4vw,40px)}
header{display:flex;align-items:center;gap:14px;min-height:70px}
header b{font-size:24px;letter-spacing:-1.2px}
header span{padding-left:14px;border-left:1px solid var(--rule);font-size:14px;color:var(--muted)}
header a{color:var(--green);margin-left:auto;text-underline-offset:4px;font-size:14px;min-height:44px;display:flex;align-items:center}
main{padding-bottom:80px}
.intro{border-top:1px solid var(--rule);padding:32px 0 23px}
h1,h2,h3,h4,p,dl{margin:0}h1{font-size:clamp(28px,4vw,36px);line-height:1.35;letter-spacing:-.6px}
h2{font-size:19px;font-weight:600;line-height:1.5}h3{font-size:16px;margin-top:20px}h4{font-size:15px}
p,small,.sub,summary{color:var(--muted);font-size:14px}p{margin-top:8px;max-width:75ch}
small{font-size:13px;font-weight:400}h3 small,legend small{margin-left:5px}
article{display:grid;grid-template-columns:minmax(152px,20%) minmax(0,1fr);gap:clamp(20px,4vw,44px);padding:28px 0;border-top:1px solid var(--rule)}
aside{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0}
aside small{max-width:100%}aside b{margin-top:12px;font-size:21px}aside strong{font-size:15px}
.next{color:var(--green)}.source{font-size:13px;margin-top:4px}.preserve{white-space:pre-wrap}
details{margin-top:8px}summary{cursor:pointer;padding:7px 0;width:fit-content}
details.revoke{margin-top:16px}details.revoke[open] summary,.gap{color:#9b3427}.revoke button{background:#9b3427}
details.history{margin:0;border-top:1px solid var(--rule)}.history>summary{padding:18px 0;font-size:15px;font-weight:600;color:var(--ink)}
.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 18px;margin-top:16px}
label{display:block;min-width:0;font-size:14px;font-weight:600}form>label{margin-top:18px}
input,textarea,button{border:1px solid #b9c6ce;border-radius:7px;background:white;color:var(--ink);font:inherit;min-width:0}
input:not([type=checkbox]),textarea{display:block;width:100%;padding:10px 11px;margin-top:5px;font-size:16px;line-height:1.45;font-weight:400}
input[type=hidden]{display:none!important}textarea{resize:vertical;min-height:110px}input[readonly]{background:var(--paper);color:var(--muted)}
input[type=checkbox]{appearance:auto;accent-color:var(--green);flex:none;width:18px;height:18px;margin:2px 0}
.consent{display:flex;align-items:flex-start;gap:10px;font-weight:400;margin:18px 0 14px}
button{padding:10px 20px;min-height:44px;color:white;background:var(--green);border:0;font-size:15px;font-weight:600;cursor:pointer}
button:hover{filter:brightness(.9)}:focus-visible{outline:3px solid #4484b6;outline-offset:3px}
.grant{color:#705317;margin-top:16px}.seller-statement h3{color:#795411}
.months{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(196px,100%),1fr));gap:18px;margin-top:9px}
.months section{border-top:2px solid var(--rule);padding-top:9px;min-width:0}
dl{display:grid;grid-template-columns:auto 1fr;gap:5px 8px;font-size:14px;margin-top:8px}
dt{color:var(--muted)}dd{margin:0;text-align:right}.gap{font-weight:600}
.line{border-top:1px dashed #c7d0d8;padding-top:7px}
fieldset{min-width:0;padding:0;margin:22px 0;border:0}legend{font-weight:600;padding:0}
.entry{display:grid;grid-template-columns:minmax(70px,1fr) minmax(106px,1.2fr);align-items:center;gap:10px;text-align:right;margin:7px 0}
.compare .entry{grid-template-columns:minmax(68px,1fr) minmax(62px,1fr) minmax(94px,1.2fr)}
.entry span:first-child{text-align:left}.entry .declared{color:var(--muted);font-weight:400}
.entry input[type=text]{margin:0;text-align:right}.sub{padding-bottom:6px;border-bottom:1px solid var(--rule);font-size:13px}
.empty{padding:28px 0;border-top:1px solid var(--rule);margin:0}
@media(max-width:740px){
  article{grid-template-columns:minmax(0,1fr);gap:14px;padding:22px 0}
  aside{display:block}aside small{display:block}aside b{display:block;margin:5px 0 0;font-size:17px}
  .fields{grid-template-columns:minmax(0,1fr)}
  .intro{padding:25px 0 20px}header{min-height:60px;gap:10px}header span{padding-left:10px}
  .entry{gap:6px;font-size:13px}.entry input[type=text]{padding-inline:7px}
  .entry input::placeholder{font-size:13px}.consent{font-size:14px}button{width:100%}
  .months{grid-template-columns:minmax(0,1fr)}h2{font-size:18px}
}`;

export function renderQueue(operator,queue) {
  if (!['research','finance'].includes(operator?.role)) throw new TypeError('Missing staff role.');
  const finance = operator.role==='finance';
  const title = finance ? '服务费核销' : '收入核对';
  const pending = [], rest = [], history = [];
  if (finance) {
    for (const order of queue.orders) {
      if (order.status==='approved') pending.push(payment(order));
      if (order.status==='paid') rest.push(payment(order));
    }
  } else {
    const today = new Date().toISOString().slice(0,10);
    const reviews = new Map(queue.reviews.map(item=>[item.id,item]));
    const ordered = [...queue.orders].sort((a,b)=>Number(b.status==='accepted')-Number(a.status==='accepted'));
    for (const order of ordered) {
      const review = reviews.get(order.review_id);
      if (!stages.has(order.status) || !review || review.status!=='reviewed') continue;
      reviews.delete(order.review_id);
      const item = orderItem(order,review,today);
      if (item.active) pending.push(item.html);
      else if (closed.has(order.status)) history.push(item.html);
      else rest.push(item.html);
    }
    for (const review of reviews.values()) {
      if (review.status==='submitted') pending.push(freeReview(review));
      if (review.status==='reviewed') history.push(freeReview(review));
    }
  }
  const lead = finance
    ? `待核销 ${pending.length} 单，已登记 ${rest.length} 单。仅对照到账凭证人工登记，不会发起扣款或验证银行流水。`
    : `待处理 ${pending.length} 项。仅登记授权范围内的脱敏汇总，请勿上传原件或填写私人联系方式。`;
  const archive = history.length ? `<details class="history"><summary>已答复与已关闭记录（${history.length}）</summary>${history.join('')}</details>` : '';
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="same-origin">
  <meta name="format-detection" content="telephone=no,email=no,address=no">
  <title>${title} · Loka</title><style>${styles}</style></head>
  <body><header><b>Loka</b><span lang="en">${finance?'Finance desk':'Research desk'}</span><a href="/">刷新队列</a></header>
  <main><div class="intro"><h1>${title}</h1><p>${lead}</p></div>
  ${pending.join('')}${rest.join('')}${pending.length+rest.length===0?
    '<p class="empty">'+(finance?'买家验收后，待核销的服务费会出现在这里。':'收到新的核对请求后，刷新队列即可查看。')+'</p>':''}
  ${archive}</main></body></html>`;
}
