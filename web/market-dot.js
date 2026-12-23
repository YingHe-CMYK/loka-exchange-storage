(() => {
  const dot = document.querySelector('#lt-dot');
  const panel = document.createElement('aside');
  panel.id='marketTwin';panel.hidden=true;panel.setAttribute('aria-label','投资分身');
  document.body.append(panel);
  const data=url=>fetch(url,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('读取失败，请重试');return r.json()});
  const catalog=Promise.all([data('/lab/research-projects'),data('/discovery.json')]).then(([rated,dir])=>
    new Map([...dir.projects.map(p=>[p.domain,{id:p.domain,name:p.name,date:p.metric_date,url:p.metric_source||p.url,mrr:p.mrr}]),...rated.map(p=>[p.id,p])]));
  const me=()=>data('/lab/me');
  const route=()=>decodeURIComponent(location.hash.match(/^#company\/([^/]+)/)?.[1]||'');
  let epoch=0;
  function element(tag,text,action){
    const el=document.createElement(tag);el.textContent=text;panel.append(el);if(action)el.onclick=action;return el;
  }
  function close(){epoch++;panel.hidden=true;dot.setAttribute('aria-expanded','false');dot.focus()}
  function canvas(text){const a=element('a',text);a.href='/investor.html?resume=1'}
  async function render(){
    const token=++epoch;panel.replaceChildren();element('button','关闭',close).className='closeTwin';
    try{
      const [u,projects]=await Promise.all([me(),catalog]);if(token!==epoch)return;
      const j=u.state?.investorJourney,p=projects.get(route());
      element('h2',j?.name||'Loka Twin');
      if(!j?.name){canvas('创建我的 Twin');return}
      if(!p){element('p','打开一家公司的项目详情，我会帮你对照本轮判断。');canvas('回到投资画布');return}
      element('p',p.name);
      if(!j.criteria||!j.version){element('p','先在画布确认本轮判断，再一起看这家公司。');canvas('继续与 Twin 对话');return}
      const ask=element('button','这家公司为什么适合我？',()=>{
        ask.remove();element('p','你确认的判断：「'+j.criteria+'」');
        const match=j.matches?.find(x=>x.id===p.id);
        const why=match?.why||'现有证据还不足以确认这家公司符合你的判断。';
        const evidence=match?.evidence||(p.mrr!=null?'披露 MRR $'+Number(p.mrr).toLocaleString()+'（'+(p.date||'日期未披露')+'）':'尚无公开 MRR 数字');
        element('p',why);element('p',evidence);
        if(/^https?:\/\//.test(p.url)){const a=element('a','查看原始资料 ↗');a.href=p.url;a.target='_blank';a.rel='noopener'}
        if(j.selected?.includes(p.id)){element('p','已在本轮报告中');canvas('查看同一份报告');return}
        const add=element('button','加入本轮投研报告',async()=>{
          add.disabled=true;
          try{
            const now=await me(),s=now.state?.investorJourney;
            if(now.email!==u.email||s?.version!==j.version||s.criteria!==j.criteria||route()!==p.id)throw Error('账号、项目或筛选条件已变化，请重新打开浮窗');
            const unique=ids=>[...new Set([...ids,p.id])];
            s.ids=unique(s.ids||[]);s.selected=unique(s.selected||[]);s.draftIds=[...s.selected];
            if(!s.matches?.some(x=>x.id===p.id))s.matches=[...(s.matches||[]),{id:p.id,why,evidence}];
            const dates=s.selected.map(id=>projects.get(id)?.date);
            s.report={...(s.report?.version===s.version?s.report:{}),key:JSON.stringify([s.version,s.selected.map((id,i)=>[id,dates[i]]),...(s.savedResearch?[s.savedResearch.edition]:[])]),version:s.version,ids:[...s.selected],dates};
            s.stage='approved';s.approved=s.version;s.status='ready';s.sharePermission=null;s.receipt=null;s.exchangeEdit=crypto.randomUUID();
            s.turns.push({text:'已从交易所将 '+p.name+' 加入本轮投研报告。',mine:false});
            const res=await fetch('/lab/save',{method:'POST',headers:{'Content-Type':'application/json','X-Loka-Account':now.email},body:JSON.stringify({revision:now.revision,state:now.state})});
            if(!res.ok)throw Error('保存失败，请重新打开浮窗再试');
            localStorage.setItem('loka-report-update',s.exchangeEdit);
            if(token===epoch){add.remove();element('p','已加入本轮报告');canvas('查看同一份报告')}
          }catch(e){element('p',e.message);add.disabled=false}
        });
      });
    }catch(e){if(token===epoch)element('p',e.message)}
  }
  dot.onclick=e=>{e.preventDefault();if(!panel.hidden)return close();panel.hidden=false;window.twinTone?.('reply');dot.setAttribute('aria-expanded','true');render()};
  addEventListener('hashchange',()=>{if(!panel.hidden)render()});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)close()});
  me().then(u=>{const name=u.state?.investorJourney?.name;if(name){document.querySelector('#marketTwinName').textContent=name;dot.setAttribute('aria-label','打开 '+name+' 分身')}}).catch(()=>{});
})();
