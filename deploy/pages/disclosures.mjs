import {pingoOverview} from './pingo-overview.mjs';
import catalog from './disclosures.json';
export const companies = Object.entries(catalog);
export function pathFor(domain) { return '/companies/'+domain.split('.')[0]; }
const liveHosts={'userscom.com':'www.userscom.com','localrank.so':'localrank.so','moltsets.com':'moltsets.baremetrics.com'};
const escape = value => String(value).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function evidence(project,valuation) {
  const domain=project?.domain;
  if (!Object.hasOwn(catalog,domain)) return '';
  let rows=catalog[domain].rows;
  if (Object.hasOwn(liveHosts,domain) && Number.isFinite(project.mrr) && project.mrr>=0 && /^\d{4}-\d{2}-\d{2}$/.test(project.metric_date) && project.metric_date>=rows[0].date) {
    let url;
    try {url=new URL(project.metric_source)} catch {}
    if(url?.protocol==='https:' && url.hostname===liveHosts[domain]){
      rows=[{source:url.href,date:project.metric_date,metrics:[[domain==='userscom.com'?'Est. MRR':'MRR','$'+project.mrr.toLocaleString('en-US',{maximumFractionDigits:2})]]}];
    }
  }
  // Preserve reviewed historical disclosures. New recurring-revenue observations
  // must have their own source, period and an explicit recurring-revenue basis.
  if (!Object.hasOwn(liveHosts,domain) && Number.isFinite(project.mrr) && project.mrr>=0 &&
      /^\d{4}-\d{2}-\d{2}$/.test(project.metric_date) && /\bMRR\b|monthly recurring revenue/i.test(project.metric_basis||'') &&
      rows.every(row=>row.source!==project.metric_source)){
    let source;
    try{source=new URL(project.metric_source)}catch{}
    if(source?.protocol==='https:' && !source.username && !source.password && project.metric_date>'2026-12-10'){
      rows=[{source:source.href,date:project.metric_date,metrics:[['MRR','$'+project.mrr.toLocaleString('en-US',{maximumFractionDigits:2})]]},...rows];
    }
  }
  const sourceLink = row => '<a href="'+escape(row.source)+'">'+escape(new URL(row.source).hostname)+'</a>';
  if(domain==="pingo.ai"){
    const citations=rows.map(row=>'<li>'+escape(row.date)+' · '+escape(row.metrics.map(([label])=>label).join(', '))+' · '+sourceLink(row)+'</li>').join('');
    return pingoOverview(rows,valuation)+'<section aria-label="Disclosure sources"><h2>Disclosure sources</h2><ul>'+citations+'</ul></section>';
  }
  const lines=rows.map((row,index)=>{
    const date=row.date.replace('Aug 2025 · July figures','2025-07').replace('Filed 2025-03-21 · December 2024 MRR','2024-12');
    const metrics=row.metrics.map(([label,value])=>'<div><dt>'+escape(label)+'</dt><dd>'+escape(value)+'</dd></div>').join('');
    const attrs=' data-source="'+escape(row.source)+'" data-disclosed="'+escape(row.date)+'"';
    if(index===0)return '<div class="ld-current"'+attrs+'><div class="ld-heading"><h2>Operating metrics</h2><time>'+escape(date)+'</time></div><dl>'+metrics+'</dl>'+sourceLink(row)+'</div>';
    return '<div class="ld-period"'+attrs+'><time>'+escape(date)+'</time><dl>'+metrics+'</dl>'+sourceLink(row)+'</div>';
  });
  const history=lines.length>1?'<details class="ld-history"><summary>Historical data <span>'+String(lines.length-1)+'</span></summary>'+lines.slice(1).join('')+'</details>':'';
  return '<section class="loka-disclosures" aria-label="Operating metrics">'+lines[0]+history+'</section>';
}
