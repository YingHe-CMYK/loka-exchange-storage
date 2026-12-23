export async function mountActions(host,p,operating){
  const root=document.createElement('section');
  root.className='project-tools';
  root.innerHTML='<div class="project-commands"><button class="add"><span aria-hidden="true">＋</span> Add to report</button></div><div class="project-answer" hidden></div><div role="status"></div>';
  host.after(root);
  const find=s=>root.querySelector(s),answer=find('.project-answer'),status=find('[role=status]');
  const enterTwin=()=>location.assign("/investor.html?company="+encodeURIComponent(p.domain));
  const me=async()=>await (await fetch('/lab/me',{cache:'no-store'})).json();
  const user=await me();
  let question=user.state?.investorJourney?.criteria||'',note;
  function show(){
    answer.hidden=false;answer.replaceChildren();
    const form=document.createElement('form'),input=document.createElement('input'),submit=document.createElement('button');
    input.placeholder='What would you like to know?';input.setAttribute('aria-label','Research question');input.value=question;input.required=true;input.maxLength=500;
    submit.textContent='View evidence';form.append(input,submit);answer.append(form);
    form.onsubmit=e=>{e.preventDefault();question=input.value.trim();if(question)show()};
    if(!question){input.focus();return}
    const renewal=/续费|续约|留存|retention|renew/i.test(question);
    const metric=operating.find(x=>x.kind==='renewal'&&x.total>0);
    const fact=p.mrr!=null?(p.metric_date||'Date undisclosed')+' · '+p.name+' reported MRR of $'+p.mrr.toLocaleString('en-US')+'.':'No MRR figure is available.';
    const gap=renewal?(metric?metric.month+' customers due for renewal: '+metric.total+'; renewals: '+metric.amount+'. Compare with other periods.':'Renewal rate is unknown. The number of customers due to renew and the number who renewed are missing.'):'The revenue disclosure leaves this question open. Ask the team for supporting figures.';
    note={question,fact,gap,source:p.metric_source||p.url,metricSource:renewal&&metric?metric.source:null,name:p.name,date:p.metric_date,mrr:p.mrr};
    for(const [label,text] of [['Disclosed',fact],['Open question',gap]]){
      const row=document.createElement('p'),b=document.createElement('b');b.textContent=label;row.append(b,document.createTextNode(text));answer.append(row);
    }
    const source=document.createElement('a');source.href=note.source;source.target='_blank';source.rel='noopener';source.textContent='Revenue source ↗';answer.append(source);
    if(note.metricSource){const link=source.cloneNode();link.href=note.metricSource;link.textContent=' Renewal source ↗';answer.append(link)}
  }

  find('.add').onclick=async e=>{
    const btn=e.currentTarget;if(!question){enterTwin();return}show();btn.disabled=true;
    try{
      const now=await me();
      if(!now.email||!now.state?.investorJourney){status.replaceChildren();const a=document.createElement('a');a.href='/investor.html';a.textContent='Sign in and create your Twin to save this research';status.append(a);return}
      if(now.email!==user.email)throw Error('Account changed. Refresh this page.');
      const j=now.state.investorJourney,ds=await (await fetch('/lab/research-projects')).json();
      j.projectNotes={...j.projectNotes,[p.domain]:note};j.version ||=1;j.criteria ||=question;
      j.selected=[...new Set([...(j.selected||[]),p.domain])];j.ids=[...new Set([...(j.ids||[]),p.domain])];j.draftIds=[...j.selected];
      const dates=j.selected.map(id=>ds.find(x=>x.id===id)?.date??j.projectNotes[id]?.date);
      j.report={...(j.report?.version===j.version?j.report:{}),version:j.version,ids:j.selected,dates,key:JSON.stringify([j.version,j.selected.map((id,i)=>[id,dates[i]]),...(j.savedResearch?[j.savedResearch.edition]:[])])};
      j.status='ready';j.stage='approved';j.approved=j.version;j.receipt=null;j.sharePermission=null;j.sharedKey=null;j.exchangeEdit=crypto.randomUUID();
      const res=await fetch('/lab/save',{method:'POST',headers:{'Content-Type':'application/json','X-Loka-Account':now.email},body:JSON.stringify({revision:now.revision,state:now.state})});
      if(!res.ok)throw Error('Could not save. Try again.');
      localStorage.setItem('loka-report-update',j.exchangeEdit);
      const a=document.createElement('a');a.href='/investor.html?resume=1';a.textContent='Saved · Open report →';status.replaceChildren(a);
    }catch(err){status.textContent=err.message}finally{btn.disabled=false}
  };

}
