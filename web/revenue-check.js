// Private free checks. Nothing is submitted until the buyer confirms.
async function revenueCheck(sourceTag) {
  const transfer='loka.check-draft';
  const source=['x','community','research'].includes(sourceTag)?sourceTag:'direct';
  delete app.dataset.surface;
  app.innerHTML='<section id="buyerBrief" class="acq"><nav aria-label="Buyer tools"><a href="#acquire">Businesses for sale</a><a href="#buyer-search">My searches</a></nav>'+
    '<h1>Check a revenue claim</h1>'+
    '<p>Before you make an offer, send us a public listing and one number to check. We’ll show you what we can verify for free, with the source and any gaps.</p>'+
    '<details class="check-example"><summary>See an example <span>Does the payout add up?</span></summary>'+
    '<div><b>ShotCaller · 18 Nov to 16 Dec 2026</b>'+
    '<dl><dt>Payments</dt><dd>$674</dd><dt>Refunds</dt><dd>−$15</dd><dt>Processing fees</dt><dd>−$41</dd><dt>After those deductions</dt><dd>$618</dd><dt>Net proceeds reported</dt><dd>$612</dd></dl>'+
    '<p><strong>$6 is unexplained.</strong> A payout adjustment or a different cutoff could account for it. The listing alone can’t tell us which. Before pricing the business, check the payout statement for the same dates.</p>'+
    '<a href="https://www.sideprojectors.com/project/122702/shotcaller" rel="noreferrer noopener" target="_blank">Seller’s figures on SideProjectors</a></div></details>'+
    '<section id="myChecks"></section>'+
    '<form id="checkForm"><label>Public listing link<input type="url" name="url" maxlength="2048" required placeholder="https://…" autocomplete="off" inputmode="url"></label>'+
    '<label>Which number should we check?<textarea rows="3" required maxlength="480" name="question" autocomplete="off" placeholder="The listing says $664 in MRR. Does the public data support it?"></textarea></label>'+
    '<small>Use a public HTTPS link with no tracking parameters. Leave out contact details, private files and credentials.</small>'+
    '<label class="agree"><input type="checkbox" name="consent" required>Share this link and question with Loka Research. Do not contact the seller.</label>'+
    '<div class="brief-row"><button class="strong" type="submit">Request free check</button><small>No charge or offer.</small></div><p role="status"></p></form><section id="briefLogin"></section></section>';
  window.scrollTo(0,0);
  const form=app.querySelector('#checkForm'), box=app.querySelector('#myChecks'), login=app.querySelector('#briefLogin');
  const btn=form.querySelector('button'), status=form.querySelector('[role=status]');
  const signedIn=workspacePrefix!=='loka-market-';
  btn.disabled=true;
  if(!signedIn)btn.textContent='Sign in to request a check';
  const safeLink=(href,label)=>{
    try{
      const u=new URL(href);
      if(u.protocol==='https:' && !u.username && !u.password) return '<a href="'+esc(u.href)+'" rel="noreferrer noopener nofollow" target="_blank">'+esc(label||u.hostname)+'</a>';
    }catch{}
    return '';
  };
  let submissions=[];
  let cycle=0;
  async function refresh(){
    const ticket=++cycle;
    const {reviews}=await roundApi('reviews/mine');
    if(!box.isConnected||ticket!==cycle)return;
    submissions=reviews;
    box.innerHTML=reviews.length?'<div class="brief-row between"><h2>My checks</h2><button type="button" data-reload>Refresh</button></div>'+
      reviews.map((r,i)=>'<article><div class="brief-row between"><b>'+safeLink(r.url)+'</b><small>'+(r.status==='reviewed'?'Reviewed':'Awaiting review')+'</small></div>'+
       '<p>'+esc(r.question)+'</p>'+
       (r.status==='reviewed'?'<div class="check-answer"><b>Research note</b><p>'+esc(r.answer)+'</p>'+safeLink(r.evidence_url,'Open source')+'</div>'+reviewWork.markup(r,i):'')+
       '</article>').join(''):'';
    reviewWork.bind(box,reviews,refresh);
    sellerRecords.buyer(box,reviews,refresh);
    const reload=box.querySelector('[data-reload]');
    if(reload)reload.onclick=()=>refresh().catch(e=>{status.textContent=e.message});
  }
  try{
    if(signedIn){
      const raw=sessionStorage.getItem(transfer);
      if(raw){
        sessionStorage.removeItem(transfer);
        const draft=JSON.parse(raw);
        const state=await roundApi('account');
        if(draft.expires>Date.now() && state.email?.toLowerCase()===draft.email) {
          form.elements.url.value=draft.url;
          form.elements.question.value=draft.question;
        }
      }
      await refresh();
    }
    btn.disabled=false;
  }catch(e){status.textContent=e.message;return}
  form.oninput=e=>{
    if(e.target.name!=='consent')form.elements.consent.checked=false;
    login.replaceChildren();status.textContent='';
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    if(btn.disabled || !form.elements.consent.checked)return;
    const question=form.elements.question.value.trim(),url=form.elements.url.value.trim();
    if(!question){status.textContent='Enter the claim you want checked.';return}
    if(!safeLink(url) || /[?#]/.test(url)){status.textContent='Use a public HTTPS listing URL without a query or fragment.';return}
    if(!signedIn){
      sellerLogin(login,null,{label:'Sign in to follow this review',after:'revenue-check/'+source,
        beforeReload:email=>sessionStorage.setItem(transfer,JSON.stringify({email,question,url,expires:Date.now()+120000}))});
      login.scrollIntoView({block:'nearest'});return;
    }
    btn.disabled=true;
    try{
      const submitted=await roundApi('reviews',{url,question,source,consent:true});
      const existing=submissions.some(item=>item.id===submitted.id);
      form.reset();
      await refresh();
      const note=document.createElement('p');note.role='status';
      note.textContent=existing?'You already submitted this listing. Your original question is still on file.':'Request saved. Check back here for the research note.';
      box.prepend(note);
      box.scrollIntoView({block:'start'});
    }catch(e){status.textContent=e.message}
    finally{btn.disabled=false}
  };
}

// Confirming a quote and approving a delivery are separate actions.
// Nothing here authorizes outreach, grants access to operating data or moves funds.
const reviewWork = (() => {
  const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
  const amount=n=>Number.isSafeInteger(n)?usd.format(n/100):'—';
  const nameMonth=new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
  const caption=s=>/^\d{4}-(?:0[1-9]|1[012])$/.test(s)?nameMonth.format(new Date(s+'-01T00:00:00Z')):'—';
  const period=o=>caption(o.period_start)+' – '+caption(o.period_end);
  const sandbox=()=>['localhost','127.0.0.1'].includes(location.hostname);
  function parse(o) {
    try {
      const {months}=JSON.parse(o.report);
      if(!Array.isArray(months)||months.length!==3||months[0].month!==o.period_start||months[2].month!==o.period_end)return;
      const first=new Date(o.period_start+'-01T00:00:00Z');
      for(const row of months){
        if(first.toISOString().slice(0,7)!==row.month||
           !['subscription','one_time','refund','fee','received'].every(k=>Number.isSafeInteger(row[k])))return;
        if(Object.hasOwn(row,'mrr')&&(!Number.isSafeInteger(row.mrr)||row.mrr<0||row.mrr>1e12))return;
        row.difference=row.received-(row.subscription+row.one_time-row.refund-row.fee);
        if(!Number.isSafeInteger(row.difference))return;
        first.setUTCMonth(first.getUTCMonth()+1);
      }
      return months;
    } catch {return}
  }
  function statement(months) {
    const variance=months.filter(r=>r.difference!==0);
    const fields=[['subscription','Subscriptions'],['one_time','One-time sales'],['refund','Refunds'],['fee','Fees'],['received','Net payout'],['difference','Unreconciled']];
    if(months.some(r=>Object.hasOwn(r,'mrr')))fields.unshift(['mrr','Month-end MRR']);
    const row=([key,label])=>'<tr><th scope="row">'+label+'</th>'+months.map(r=>'<td>'+amount((key==='refund'||key==='fee')&&r[key]?-r[key]:r[key])+'</td>').join('')+'</tr>';
    return '<div class="review-ledger" tabindex="0" role="region" aria-label="Payout statement"><table><thead><tr><th scope="col">USD</th>'+
      months.map(r=>'<th scope="col">'+caption(r.month)+'</th>').join('')+'</tr></thead><tbody>'+fields.map(row).join('')+
      '</tbody></table></div><p class="variance">'+(variance.length?'Unexplained payout differences · '+variance.map(r=>caption(r.month)+' '+amount(r.difference)).join(' · '):
        'The payouts match the reported charges and deductions for all three months.')+'</p>';
  }
  function action(key,label,quiet=false){
    return '<button class="'+(quiet?'':'strong')+'" type="button" data-work="'+key+'">'+label+'</button>';
  }
  function details(o) {
    if(!o)return '<h3>Check three months of payouts</h3><p>See subscriptions, one-time sales, refunds and fees matched to actual payouts. Get a quote here once authorized records are available.</p>'+
      '<div class="brief-row">'+action('request-quote','Request a quote')+'<a href="#buyer-search/new">Set acquisition criteria</a></div>';
    const price=amount(o.price_cents);
    const fee='<b class="check-price">'+price+'</b>';
    const scope='<small>'+period(o)+' · USD</small>';
    const rows=parse(o);
    switch(o.status){
      case 'requested':return '<h3>Quote requested</h3><p>Waiting for permission and redacted records. No payment is due. We won’t contact the seller automatically.</p>'+action('cancel','Cancel request',true);
      case 'quoted':return '<div class="brief-row between"><h3>Three-month payout review</h3>'+fee+'</div>'+scope+
        '<p>One report within two business days of acceptance. We’ll reconcile subscription and one-time charges with refunds, fees and payouts.</p>'+
        '<small>Quote valid through '+esc(o.expires_on)+' UTC. Pay separately after you approve the report.</small>'+
        '<div class="brief-row">'+action('accept-quote','Review quote')+action('cancel','Decline',true)+'</div>';
      case 'accepted':return '<h3>Review in progress</h3>'+scope+'<p>Agreed fee '+price+'. Your report will appear here within two business days of acceptance.</p>';
      case 'delivered':
      case 'approved':
      case 'paid':return '<div class="brief-row between"><h3>Payout review</h3><small>'+({delivered:'Ready to review',approved:'Approved',paid:'Payment recorded'})[o.status]+'</small></div>'+scope+
        (rows?statement(rows):'<p>The report is unavailable. Refresh to check access.</p>')+
        (o.status==='delivered'&&rows?'<div class="brief-row">'+action('approve','Review delivery')+'<small>Agreed fee '+price+'</small></div>':
         o.status==='approved'?'<p>Delivery approved. Fee due '+price+'. No automatic charge.</p>':
         o.status==='paid'?'<p>Payment recorded by staff · '+amount(o.received_cents)+' · '+esc(String(o.paid_at).slice(0,10))+'</p>':'');
      default:return '<h3>'+(({expired:'Access expired',cancelled:'Request cancelled',revoked:'Access withdrawn'})[o.status]||'Review unavailable')+'</h3>'+
        '<p>Your original public-source check is still available.</p>';
    }
  }
  function markup(r,index){
    return '<section class="review-work" data-review="'+index+'">'+
      (sandbox()?'<small class="trial-mark">Local preview · No real orders or charges</small>':'')+
      details(r.order)+'<div data-prompt></div><small role="status" aria-live="polite"></small>'+
      (r.order?.id?'<small style="display:block;overflow-wrap:anywhere">Order reference · '+esc(r.order.id)+'</small>':'')+'</section>'+
      (r.order?.status==='requested'?'<section class="seller-record" data-seller-request="'+index+'"></section>':'');
  }
  function bind(box,reviews,refresh){
    for(const root of box.querySelectorAll('[data-review]')){
      const review=reviews[Number(root.dataset.review)],o=review.order;
      const prompt=root.querySelector('[data-prompt]'),status=root.querySelector('[role=status]');
      const copy={
        'request-quote':['Request a price for this listing only? This is free and gives no permission to contact the seller.','Confirm request'],
        'accept-quote':['I agree to pay '+amount(o?.price_cents)+' for the '+(o?period(o):'')+' report after I approve delivery. No automatic payment.','Accept quote'],
        'approve':['I have checked the three-month report and approve delivery. The agreed fee of '+amount(o?.price_cents)+' is payable separately.','Approve delivery'],
        'cancel':['Close this request? Your free check stays available.','Close request']
      };
      let pending=false;
      root.onclick=async e=>{
        const b=e.target.closest('button');if(!b||pending)return;
        const key=b.dataset.work;
        status.textContent='';
        if(key&&Object.hasOwn(copy,key)){
          prompt.innerHTML='<div class="consent"><p>'+esc(copy[key][0])+'</p><div class="brief-row"><button type="button" class="strong" data-confirm-work="'+key+'">'+copy[key][1]+'</button><button type="button" data-back>Go back</button></div></div>';
          prompt.querySelector('[data-back]').focus({preventScroll:true});
          prompt.scrollIntoView({block:'nearest'});return;
        }
        if(b.hasAttribute('data-back')){prompt.replaceChildren();return}
        const action=b.dataset.confirmWork;
        if(!action||!Object.hasOwn(copy,action))return;
        const body={consent:true};
        if(action==='accept-quote'||action==='approve')body.version=o.version;
        if(action==='accept-quote')body.price_cents=o.price_cents;
        pending=true;
        root.querySelectorAll('button').forEach(x=>x.disabled=true);
        try{
          await roundApi('reviews/'+encodeURIComponent(review.id)+'/'+action,body);
          if(root.isConnected)await refresh();
        }catch(err){status.textContent=err.message||'Refresh your checks before trying again.'}
        finally{pending=false;root.querySelectorAll('button').forEach(x=>x.disabled=false)}
      };
    }
  }
  return {markup,bind};
})();

