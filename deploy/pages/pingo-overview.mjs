const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
export function pingoOverview(rows,valuation){
  const points=label=>rows.flatMap(r=>r.metrics.filter(m=>m[0]===label).map(([,value])=>({value,date:r.date.startsWith('Aug 2025')?'2025-07':r.date,source:r.source})));
  const stat=(label,value,date)=>'<div><dt>'+label+'</dt><dd>'+esc(value)+'</dd><small>'+esc(date)+'</small></div>';
  const mrr=points('MRR')[0], users=points('Users');
  const revenue=points('Monthly revenue').reverse();
  const amount=p=>Number(p.value.replace(/[^0-9.]/g,''));
  const max=Math.max(...revenue.map(amount));
  const columns=revenue.map(p=>'<div class="pg-col" data-source="'+esc(p.source)+'"><div class="pg-stick" style="height:'+Math.round(amount(p)/max*90)+'%"><b>'+esc(p.value)+'</b></div><time>'+esc(p.date)+'</time></div>').join('');
  return '<section class="loka-disclosures pg-overview" aria-label="Pingo financial overview"><dl class="pg-stats">'+
    (Number.isFinite(valuation?.amount)?stat('Estimated valuation',usd.format(valuation.amount),valuation.asOf):'')+
    stat('MRR',mrr.value,mrr.date)+stat('Users',users[0].value,users[0].date)+'</dl>'+
    '<section class="pg-history"><h2>Monthly revenue <small>USD</small></h2><div class="pg-plot">'+columns+'</div></section>'+
    (users.length>1?'<div class="pg-previous"><span>Prior user disclosure</span><time>'+esc(users[1].date)+'</time><b>'+esc(users[1].value)+'</b></div>':'')+'</section>';
}
