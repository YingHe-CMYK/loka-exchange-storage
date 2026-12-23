function drawMrrTrend(section,points,usd,esc){
 section.innerHTML='<div class="trend-head"><h2>MRR history</h2><div class="trend-ranges" aria-label="Chart range"></div></div>';
 if(!points.length){section.insertAdjacentHTML('beforeend','<p>No dated MRR figures to plot.</p>');return}
 const monthly=points.every(p=>p.period.length===7);
 const stamp=p=>Date.parse(p.period+(p.period.length===7?'-01':'')+'T00:00:00Z');
 const ranges=monthly?[['3M',3],['6M',6],['All',0]]:[['7D',7],['30D',30],['90D',90],['All',0]];
 const plot=document.createElement('div'),info=document.createElement('div');
 plot.className='trend-plot';info.className='trend-readout';section.append(plot,info);
 const controls=section.querySelector('.trend-ranges');
 function show(n){
   for(const btn of controls.children)btn.setAttribute('aria-pressed',String(Number(btn.value)===n));
   const now=new Date(),cut=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),monthly?1:now.getUTCDate()));
   if(monthly)cut.setUTCMonth(cut.getUTCMonth()-n+1);else cut.setUTCDate(cut.getUTCDate()-n+1);
   const rows=points.filter(p=>!n||stamp(p)>=cut.getTime());
   if(!rows.length){
    plot.textContent='No disclosures in this range.';
    const latest=points.at(-1);
    const reveal=document.createElement('button');
    reveal.type='button';
    reveal.textContent='View last disclosure · '+latest.period;
    reveal.onclick=()=>{show(0);plot.querySelector('svg')?.focus()};
    info.replaceChildren(reveal);
    return;
   }
   const times=rows.map(stamp),values=rows.map(p=>p.amount),lo=Math.min(...values),hi=Math.max(...values),w=Math.max(280,section.clientWidth),left=66,right=w-18;
   const x=i=>rows.length===1?(left+right)/2:left+(right-left)*(times[i]-times[0])/(times.at(-1)-times[0]);
   const y=i=>hi===lo?88:152-128*(values[i]-lo)/(hi-lo);
   const coord=i=>x(i)+','+y(i);
   const grid=(hi===lo?[lo]:[hi,(lo+hi)/2,lo]).map(v=>{const gy=hi===lo?88:152-128*(v-lo)/(hi-lo);return '<line x1="'+left+'" x2="'+right+'" y1="'+gy+'" y2="'+gy+'" stroke="#eaecef"/><text x="0" y="'+(gy+4)+'">'+usd(v)+'</text>'}).join('');
   // Connect only consecutive observations in a daily or monthly dashboard series.
   const segments=rows.slice(1).map((p,k)=>{const prev=rows[k];const next=new Date(times[k]);if(monthly)next.setUTCMonth(next.getUTCMonth()+1);else next.setUTCDate(next.getUTCDate()+1);return p.basis===prev.basis&&p.basis!=='Founder disclosure'&&next.getTime()===times[k+1]?'<path d="M'+coord(k)+' L'+coord(k+1)+'" stroke="#bc8b00" stroke-width="2" fill="none"/>':''}).join('');
   plot.innerHTML='<svg tabindex="0" role="group" aria-label="MRR chart. Use left and right arrow keys to inspect observations." viewBox="0 0 '+w+' 190">'+grid+segments+rows.map((p,i)=>'<circle cx="'+x(i)+'" cy="'+y(i)+'" r="'+(rows.length<4?5:3)+'" fill="#a77a00"/>').join('')+'<circle class="selected-dot" r="6" fill="#fcd535" stroke="#181a20" stroke-width="2"/><text x="'+left+'" y="182">'+esc(rows[0].period)+'</text>'+(rows.length>1?'<text text-anchor="end" x="'+right+'" y="182">'+esc(rows.at(-1).period)+'</text>':'')+'</svg>';
   const svg=plot.firstChild,dot=svg.querySelector('.selected-dot');let index=rows.length-1;
   function select(i){index=i;const p=rows[i];dot.setAttribute('cx',x(i));dot.setAttribute('cy',y(i));info.innerHTML='<strong>'+esc(p.period)+' · '+usd(p.amount)+'</strong> <a href="'+esc(p.source)+'" target="_blank" rel="noopener noreferrer">'+esc(p.basis)+' ↗</a>'}
   svg.onpointerdown=e=>{const rect=svg.getBoundingClientRect(),px=(e.clientX-rect.left)*w/rect.width;select(rows.reduce((best,_,i)=>Math.abs(x(i)-px)<Math.abs(x(best)-px)?i:best,0))};
   svg.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();select(Math.max(0,Math.min(rows.length-1,index+(e.key==='ArrowLeft'?-1:1))))}};
   select(index);
 }
 for(const [name,n] of ranges){const btn=document.createElement('button');btn.textContent=name;btn.value=n;btn.onclick=()=>show(n);controls.append(btn)}
 show(0);
}
