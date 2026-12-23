const dollars = new Intl.NumberFormat('en-US', {style:'currency',currency:'USD',maximumFractionDigits:2});
const fields = {
  equity: [
    ['flow','Annual free cash flow to the firm ($)',100000],
    ['growth','Annual cash flow growth (%)',5],
    ['discount','Annual required return (%)',15],
    ['terminal','Long-run growth after year five (%)',2],
    ['cash','Excess cash ($)',0], ['debt','Debt ($)',0]
  ],
  receipts: [
    ['flow','Monthly eligible receipts after refunds ($)',50000],
    ['pool','Receipts shared with the round (%)',10],
    ['stake','Investor share of paid-in round capital (%)',20],
    ['months','Months of distributions to price',12],
    ['growth','Annual receipts growth (%)',0],
    ['discount','Annual required return (%)',12]
  ]
};
export function calculate(mode,v){
  if(fields[mode].some(([key])=>!Number.isFinite(v[key])))throw Error('Enter every assumption to calculate a price.');
  if(v.discount<0 || v.growth<=-100)throw Error('Use a non-negative required return and growth above −100%.');
  const rate=v.discount/100, growth=v.growth/100;
  if(mode==='equity'){
    if(v.terminal>=v.discount || v.terminal<=-100 || v.cash<0 || v.debt<0 || v.flow<=0)
      throw Error('Use positive normalized cash flow, non-negative cash and debt, and long-run growth above −100% and below the required return.');
    let operating=0;
    for(let year=1;year<=5;year++)operating+=v.flow*((1+growth)/(1+rate))**year;
    const terminal=v.flow*((1+growth)/(1+rate))**5*(1+v.terminal/100)/(rate-v.terminal/100);
    return {price:operating+terminal+v.cash-v.debt,detail:'Five years of discounted cash flow '+dollars.format(operating)+' + discounted terminal value '+dollars.format(terminal)+' + excess cash − debt.'};
  }
  if(!Number.isInteger(v.months)||v.months<1||v.months>600||v.flow<0||[v.pool,v.stake].some(x=>x<0||x>100))
    throw Error('Use 1–600 whole months, non-negative receipts and shares between 0 and 100%.');
  const first=v.flow*v.pool*v.stake/10000;
  let price=0;
  for(let m=1;m<=v.months;m++)price+=first*(1+growth)**((m-1)/12)/(1+rate)**(m/12);
  return {price, detail:'First month '+dollars.format(v.flow)+' × '+v.pool+'% × '+v.stake+'% = '+dollars.format(first)+'. Discounted at each month end. No payments beyond the selected horizon are included.'};
}
// Only a founder-confirmed, closed statement can anchor a receipts estimate.
// Subscription transfers into the round are investor capital, not customer receipts.
export function receiptBasis(round, items) {
  const item = items.filter(s => s.round_id === round.id && ['approved','test_settled'].includes(s.state))
    .sort((a,b) => b.period.localeCompare(a.period))[0];
  if (!item || !/^\d{4}-(0[1-9]|1[0-2])$/.test(item.period) ||
      ![item.gross,item.refunds,item.rate,item.pool].every(n => Number.isSafeInteger(n) && n >= 0) ||
      item.refunds > item.gross || item.rate !== round.share_bps || item.rate <= 0 ||
      item.pool !== Math.round((item.gross-item.refunds)*item.rate/10000)) return null;
  const stake = Number.isSafeInteger(item.paid) && Number.isSafeInteger(item.capital) &&
    item.capital > 0 && item.paid > 0 && item.paid <= item.capital ? item.paid/item.capital*100 : null;
  return {period:item.period, net:(item.gross-item.refunds)/100, pool:item.pool/100, stake};
}

export async function mountRoundPricing(anchor, round, mine, read) {
  const holder=document.createElement('div');
  holder.className='round-pricing';
  anchor.after(holder);
  const research=document.createElement('section');
  research.className='panel';
  const title=document.createElement('h2');
  title.textContent='Round disclosures';
  research.append(title);
  holder.append(research);
  const line=text=>{const p=document.createElement('p');p.textContent=text;research.append(p);return p};
  // Only an issuer-linked domain can identify an external company profile.
  if(round.company_domain){
    const a=document.createElement('a');
    a.href='#company/'+encodeURIComponent(round.company_domain);a.textContent='Review the linked company disclosures →';research.append(a);
  }
  let basis=null;
  if(round.share_bps>0){
    line('The round assigns '+round.share_bps/100+'% of eligible customer receipts after refunds to the investor pool.');
    try{
      if(round.is_owner || mine?.confirmed){
        const {items}=await read(round.is_owner?round.id+'/share-months':'share-statements');
        basis=receiptBasis(round,items);
      }
      if(basis){
        line('Local test statement, '+basis.period+' · Net receipts '+dollars.format(basis.net)+' · Investor pool '+dollars.format(basis.pool)+'.');
        if(basis.stake!=null)line('Your paid-in share for that month was '+Number(basis.stake.toFixed(2))+'%. Future allocations can change.');
      }
    }catch{line('Statement unavailable. Reopen this round to retry.');}
  }
  mountPricing(research,{name:round.name,quote:round.valuation,share:round.share_bps/100,basis,roundOnly:true});
  if(!round.company_domain && !round.share_bps)research.remove();
  return holder;
}
export function mountPricing(anchor,{quote,share,onUse,name,basis,roundOnly=false,heading='Valuation & pricing'}={}){
  const panel=document.createElement('details');
  panel.className='panel loka-pricing';
  panel.innerHTML='<summary><strong>Valuation &amp; pricing</strong></summary><p class="pricing-context"></p><label>Value to estimate <select><option value="equity">Company equity · pre-money</option><option value="receipts">Investor revenue-share rights</option></select></label><p class="pricing-guide"></p><div class="pricing-fields"></div><button type="button" class="sample">Try sample assumptions</button> <button type="button" class="clear">Reset</button><div class="pricing-result" aria-live="polite"></div>';
  panel.querySelector('summary strong').textContent=heading;
  anchor.after(panel);
  panel.querySelector('.pricing-context').textContent=(name?name+' · ':'')+'Private scenario in USD. Edit assumptions to test a price.';
  const select=panel.querySelector('select'), grid=panel.querySelector('.pricing-fields'),out=panel.querySelector('.pricing-result');
  if(roundOnly && !(share>0))select.querySelector('[value="receipts"]').remove();
  if(roundOnly && share>0)select.value='receipts';
  const receiptsBase=share>0?{pool:share}:{};
  if(basis){receiptsBase.flow=basis.net;if(basis.stake!=null)receiptsBase.stake=basis.stake}
  const drafts={equity:{}, receipts:{...receiptsBase}};
  function update(){
    const mode=select.value,values={};
    for(const input of grid.querySelectorAll('input')){drafts[mode][input.name]=input.value;values[input.name]=input.valueAsNumber}
    out.replaceChildren();
    try{
      const {price}=calculate(mode,values);
      if(!Number.isFinite(price))throw Error('These assumptions exceed the calculation range.');
      const title=document.createElement('strong');
      title.textContent=(mode==='equity'?'Implied equity value':'Present value of distributions')+' · '+dollars.format(price);
      out.append(title);
      if(mode==='equity'&&Number(quote)>0){const comparison=document.createElement('p');comparison.textContent='Round asking price '+dollars.format(quote)+' · Scenario minus asking price '+dollars.format(price-quote);out.append(comparison)}
      if(mode==='equity'&&onUse&&price>=1){const use=document.createElement('button');use.type='button';use.textContent='Use as draft pre-money price';use.onclick=()=>onUse(Math.round(price));out.append(use)}
    }catch(error){out.textContent=error.message}
  }
  function draw(){
    const mode=select.value;
    panel.querySelector('.pricing-guide').textContent=mode==='equity'?'Start with annual cash generated after operating taxes, capital spending and working-capital needs, before financing. MRR alone cannot establish this figure.':'Use customer cash collected after refunds. The payout horizon and investor share are scenario assumptions; check the agreement before using this price.';
    if(mode==='receipts' && basis)panel.querySelector('.pricing-guide').textContent+=' Starting receipts use the '+basis.period+' local test statement. Changes below are private scenarios.';
    grid.replaceChildren();
    for(const [key,label] of fields[mode]){
      const wrapper=document.createElement('label'),input=document.createElement('input');
      input.type='number';input.step='any';input.name=key;input.value=drafts[mode][key]??'';input.oninput=update;wrapper.append(label,input);grid.append(wrapper);
    }
    update();
  }
  select.onchange=draw;
  panel.querySelector('.sample').onclick=()=>{drafts[select.value]=Object.fromEntries(fields[select.value].map(([k,,sample])=>[k,k==='pool'&&share>0?share:sample]));if(select.value==='receipts')Object.assign(drafts.receipts,receiptsBase);draw()};
  panel.querySelector('.clear').onclick=()=>{drafts[select.value]=select.value==='receipts'?{...receiptsBase}:{};draw()};
  draw();
}
