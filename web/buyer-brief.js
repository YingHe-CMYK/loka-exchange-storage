// Buy/sell account views. A private search never sends a request on its own.
const acquisitions = (() => {
  const transfer = 'loka.private-acquisition';
  let pending = null;
  const isGuest = () => workspacePrefix === 'loka-market-';
  const route = (key, label) => '<a href="#' + esc(key) + '">' + esc(label) + '</a>';
  const action = (command, label, style = '') =>
    '<button type="button" data-do="' + command + '" class="' + style + '">' + label + '</button>';
  const error = (box, e) => { box.textContent = e.message || 'Could not load your account. Please try again.' };
  const isFraction = raw => {
    const intent=raw.normalize('NFKC').replace(/(?:全部|所有|100\s*%)(?:的)?\s*(?:股份|股权|股票)|\b(?:all|100\s*%)\s+(?:of\s+)?(?:the\s+)?(?:shares|equity|stock)\b|\bdebt[ -]free\b/gi,'');
    return /每份|每股|回款分成|分红权|股权融资|贷款|放贷|按份|认购|股份|借贷|\b(?:slices?|shares?|loans?|lending|debt|fundrais\w*|revenue[- ]shar\w*|equity stake|minority stake)\b|(?:\/|per\s+)(?:unit|share|slice)/i.test(intent);
  };
  function parse(text) {
    const s = text.replace(/(\d),(?=\d{3}\b)/g,'$1').replace(/，/g,',');
    const amount = /(?:USD\s*|\$\s*)?(\d+(?:\.\d+)?)\s*(k\b|m\b|万)?/i.source;
    function get(pattern) {
      const found = s.match(pattern);
      if (!found) return '';
      const n = (+found[1]) * ({k:1000,m:1000000,'万':10000}[found[2]?.toLowerCase()] || 1);
      return n > 0 && n <= 1e12 ? Number(n.toFixed(2)) : '';
    }
    // Only phrases with an explicit role can suggest a dollar amount. Buyer always reviews.
    const re = pattern => new RegExp(pattern, 'i');
    const cap = /(?:[€£¥￥]|\b(?:CNY|RMB|EUR|GBP|CAD|AUD|HKD)\b|人民币|欧元|英镑|港币)/i.test(s)
      ? '' : get(re('(?:budget(?: of)?|spend up to|under|up to|max(?:imum)? price|at most|no more than|预算|收购价|总价|出价上限)\\s*(?:is|≤|:|=|为|最多|最高|上限|不超过|在)?\\s*' + amount + '(?!\\d|\\.\\d|[km]\\b|\\s*(?:MRR|per month|/mo|[-–—]|to\\b|至|到))')) ||
      get(re(amount+'\\s*(?:USD\\s*)?(?:budget|maximum total|总预算|美元以内)'));
    const min = get(re('(?:MRR|月经常性收入)\\s*(?:of at least|from|>=|≥|at least|above|最低|至少|不低于)\\s*'+amount)) ||
      get(re('(?:minimum|min\\.?|at least|至少)\\s*'+amount+'\\s*(?:in |的)?MRR\\b'));
    return {text, max_price:cap, min_mrr:min, sector:s.match(/\b(B2B SaaS|B2C SaaS|B2B|B2C|SaaS|Fintech|Healthcare|Education|Ecommerce|Productivity)\b/i)?.[1] || ''};
  }
  function start(text,filters) {
    if (isFraction(text)) return false;
    pending = filters ? {...filters,text} : parse(text);
    location.hash = 'buyer-search/new';
    return true;
  }
  function resetTransfer() {
    let data;
    try {
      data = JSON.parse(sessionStorage.getItem(transfer) || 'null');
      sessionStorage.removeItem(transfer);
    } catch { return null }
    return data && data.expires > Date.now() ? data : null;
  }
  function prepareLogin(host, value) {
    sellerLogin(host, null, {label:'Sign in to save your search',after:'buyer-search/new',
      beforeReload:email => sessionStorage.setItem(transfer,JSON.stringify({email,value,expires:Date.now()+120000}))});
    host.scrollIntoView({block:'nearest'});
  }
  async function searchableListings() {
    const [market, own] = await Promise.all([
      roundApi('sales'), isGuest() ? {listings:[]} : roundApi('sales/mine')
    ]);
    const excluded = new Set(own.listings.map(item => item.id));
    return market.listings.filter(item => !item.mine && !excluded.has(item.id));
  }
  function newBrief(host, email, listings) {
    const draft = pending || parse('');
    pending = null;
    host.innerHTML = '<h1>What would you buy?</h1><p>Search businesses for sale. Only you can see your notes and budget.</p>'+
      '<form id="briefForm"><label>Your acquisition criteria<textarea autocomplete="off" name="text" maxlength="1200" rows="3" placeholder="I want to buy a B2B business for up to $20,000 with at least $500 MRR." required>'+esc(draft.text)+'</textarea></label>'+
      '<div class="brief-fields"><label>Maximum price (USD)<input type="number" name="max_price" min="0.01" max="1000000000000" step="0.01" inputmode="decimal" required placeholder="Total budget"></label>'+
      '<label>Minimum MRR (USD)<input type="number" name="min_mrr" min="0" max="1000000000000" step="0.01" inputmode="decimal" placeholder="No minimum"></label>'+
      '<label>Category<input name="sector" list="availableSectors" maxlength="150" placeholder="Any category"></label></div>'+
      '<datalist id="availableSectors">'+[...new Set(listings.map(l=>l.sector))].sort().map(s=>'<option value="'+esc(s)+'">').join('')+'</datalist>'+
      '<div id="briefPreview" aria-live="polite"></div><label class="agree"><input type="checkbox" name="confirmed" required>Use only these three filters. I’ll check any other requirements before requesting an introduction.</label>'+
      '<div class="brief-row"><button type="submit" class="strong">'+(email?'Save private search':'Sign in to save')+'</button>'+
      '<small>No messages will be sent.</small></div><p role="status"></p></form><section id="briefLogin"></section>';
    const f = host.querySelector('form'), preview=host.querySelector('#briefPreview'),login=host.querySelector('#briefLogin');
    for (const k of ['max_price','min_mrr','sector']) f.elements[k].value = draft[k] ?? '';
    function extract() {
      const v = Object.fromEntries(new FormData(f));
      return {text:v.text.trim(),max_price:+v.max_price,min_mrr:+v.min_mrr,sector:v.sector.trim()};
    }
    function update() {
      const v=extract();
      const matches=listings.filter(l=>l.asking<=v.max_price && l.mrr>=v.min_mrr && (!v.sector || l.sector.trim().toLowerCase()===v.sector.toLowerCase()));
      const unsupported=isFraction(v.text);
      f.querySelector('[type=submit]').disabled=unsupported;
      if(unsupported)preview.textContent='This search covers whole businesses only. Remove share, debt or revenue-share terms to continue.';
      else if (!v.max_price) preview.textContent='Set your budget to check current asking prices.';
      else preview.innerHTML=matches.length?'<b>'+matches.length+(matches.length===1?' listing':' listings')+' within these filters</b><p>'+matches.slice(0,3).map(l=>route('sale-listing/'+l.id,l.name)+' · '+fmt(l.asking)).join(' &nbsp; ')+'</p><small>Seller-reported data. Your own listings are excluded when you save.</small>':
        '<b>No listings fit yet</b><p>Save your search to see new listings the next time you visit.</p>';
    }
    f.oninput=e=>{
      if (e.target.name==='confirmed') return;
      if(e.target.name==='text'){
        const values=parse(e.target.value);
        for(const k of ['max_price','min_mrr','sector']) f.elements[k].value=values[k];
      }
      f.elements.confirmed.checked=false;login.replaceChildren();update();
    };
    update();
    f.onsubmit=async e=>{
      e.preventDefault();
      const v=extract(), btn=f.querySelector('[type=submit]'), status=f.querySelector('[role=status]');
      if (!v.text || isFraction(v.text) || !f.elements.confirmed.checked || btn.disabled) return;
      if (!email) return prepareLogin(login,v);
      btn.disabled=true;
      try {
        await roundApi('briefs',{...v,kind:'business',confirmed:true,email});
        if(host.isConnected)location.hash='buyer-search';
      } catch(e) {error(status,e);btn.disabled=false}
    };
  }
  const label = {eligible:'Within filters',requested:'Awaiting seller',accepted:'Both agreed',cancelled:'Closed',declined:'Declined'};
  function matchRow(m, isSeller) {
    const contact = isSeller ? m.buyer_email : m.seller_email;
    const controls = m.status==='eligible'?action('request','Request introduction','strong'):
      m.status==='requested' && isSeller? action('accept','Review request','strong')+action('decline','Decline'):
      ['accepted','requested'].includes(m.status)?action('cancel',m.status==='accepted'?'End sharing':'Cancel request'):'';
    return '<article class="brief-match"><div class="brief-row between"><h3>'+route('sale-listing/'+m.listing_id,m.name)+'</h3><small>'+esc(label[m.status]||m.status)+'</small></div>'+
      '<div class="brief-row facts"><span>Asking <b>'+fmt(m.asking)+'</b></span><span>MRR <b>'+fmt(m.mrr)+'</b></span></div>'+
      (contact && m.status==='accepted'?'<p class="contact">'+(isSeller?'Buyer':'Seller')+' email <b>'+esc(contact)+'</b></p><small>No email has been sent. Contact details are self-reported.</small>':'')+
      '<div class="brief-row">'+(m.status==='accepted'&&!isSeller?route('revenue-check','Check revenue'):'')+controls+'</div><div data-notice></div></article>';
  }
  function events(root, entry, email, seller, reload) {
    root.onclick = async e=>{
      const btn=e.target.closest('button[data-do]');
      if(!btn || btn.disabled) return;
      const verb=btn.dataset.do;
      const notice=root.querySelector('[data-notice]');
      if(verb==='back'){notice.replaceChildren();return}
      if (!verb.startsWith('confirm-')){
        const message={
          request:'Ask the seller of '+entry.name+' for an introduction at the displayed terms. If they agree, you’ll see each other’s account email. Your search notes and budget stay private.',
          accept:'Accept the introduction for '+entry.name+' and share your account email with this buyer. You’ll also see theirs.',
          decline:'Decline this request without sharing any contact details?',
          cancel:'Close this introduction? Contact details already seen can’t be recalled.',
          withdraw:'Close this search and cancel its introductions? Previously viewed contact details can’t be recalled.'
        }[verb];
        notice.innerHTML='<div class="consent"><p>'+esc(message)+'</p>'+
          (['request','accept'].includes(verb)?'<small>Your account email · '+esc(email)+'</small>':'')+
          '<div class="brief-row">'+action('confirm-'+verb,({request:'Agree and request',accept:'Agree and share',cancel:'End request',decline:'Confirm decline',withdraw:'Close search'})[verb],'strong')+action('back','Go back')+'</div></div>';
        notice.scrollIntoView({block:'nearest'});return;
      }
      const operation=verb.slice(8);
      const path = operation==='request'?'briefs/'+entry.brief_id+'/request':operation==='withdraw'?'briefs/'+entry.id+'/withdraw':'introductions/'+entry.id+'/'+operation;
      const payload = operation==='request'?{listing_id:entry.listing_id,consent:true,asking:entry.asking,mrr:entry.mrr}:operation==='accept'?{email,consent:true}:{};
      btn.disabled=true;
      try{await roundApi(path,payload);if(root.isConnected)reload()}
      catch(e){error(notice,e)}
    };
  }
  function saved(host, email, {briefs, matches}) {
    const active=briefs.filter(b=>b.active);
    host.innerHTML='<h1>My searches</h1>'+
      '<p>Only the seller you choose can receive a request. Your email stays private until both of you agree.</p>'+
      '<div class="brief-row between"><small>Whole businesses · USD</small>'+action('refresh','Refresh listings')+'</div>'+
      (active.length?'':'<p>You have no open searches. '+route('buyer-search/new','Set a budget and find a business')+'</p>');
    host.querySelector('[data-do=refresh]').onclick=()=>show();
    for(const b of active){
      const items=matches.filter(m=>m.brief_id===b.id);
      const section=document.createElement('section');
      section.className='brief-group';
      section.innerHTML='<h2>'+esc(b.sector||'All categories')+' · up to '+fmt(b.max_price)+'</h2><p>'+esc(b.text)+'</p><small>'+(b.min_mrr?'Minimum MRR '+fmt(b.min_mrr):'Any MRR')+' · Check other criteria before requesting an introduction.</small>'+
        (items.length?items.map(m=>matchRow(m,false)).join(''):'<p>No listings fit yet. Check back when new businesses are listed.</p>')+
        '<div class="close-search">'+action('withdraw','Close search')+'<div data-notice></div></div>';
      for(const [i,node] of [...section.querySelectorAll('article')].entries())events(node,items[i],email,false,()=>show());
      events(section.querySelector('.close-search'),b,email,false,()=>show());
      host.append(section);
    }
  }
  async function show(id) {
    delete app.dataset.surface;
    app.innerHTML='<section class="acq" id="buyerBrief"><nav aria-label="Acquisitions">'+route('acquire','Businesses for sale')+route(id==='new'?'buyer-search':'buyer-search/new',id==='new'?'My searches':'New search')+route('revenue-check','Check a listing')+'</nav><div data-content>Loading…</div></section>';
    window.scrollTo(0,0);
    const host=app.querySelector('[data-content]');
    try{
      if (id!=='new' && isGuest()) return sellerLogin(host,null,{label:'Sign in to see your searches',after:'buyer-search'});
      const account=await roundApi('account');
      if(!host.isConnected)return;
      if(id!=='new'){
        const data=await roundApi('briefs/mine');
        if(host.isConnected)saved(host,account.email,data);
        return;
      }
      const received=resetTransfer();
      if(received && account.email?.toLowerCase()===received.email)pending=received.value;
      const listings=await searchableListings();
      if(host.isConnected)newBrief(host,account.email,listings);
    }catch(e){error(host,e)}
  }
  async function inbox(host) {
    if(!host.isConnected)return;
    try{
      const [{introductions}, account]=await Promise.all([roundApi('introductions/mine'),roundApi('account')]);
      if(!host.isConnected)return;
      const rows=introductions.filter(m=>['requested','accepted'].includes(m.status));
      host.innerHTML='<div class="brief-row between"><h2>Introductions</h2>'+action('refresh','Refresh')+'</div>'+
        (rows.length?rows.map(m=>matchRow(m,true)).join(''):'<small>No open introduction requests.</small>');
      const refresh=()=>inbox(host);
      host.querySelector('[data-do=refresh]').onclick=refresh;
      for(const [i,node] of [...host.querySelectorAll('article')].entries())events(node,rows[i],account.email,true,refresh);
      await sellerRecords.inbox(host,rows,refresh);
    }catch(e){error(host,e)}
  }
  return {show,inbox,start,isFraction,parse,searchableListings};
})();
