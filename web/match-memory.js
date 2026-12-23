// Keep private prompts, notes and answers in this browser. Stored markup is
// never replayed. The last answer is rebuilt from the current public records.
(() => {
  const MAX_TURNS=80;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num=x=>Number.isFinite(x)&&x>0&&x<=1e12?x:null;
  const text=(x,n=1200)=>typeof x==='string'?x.slice(0,n):'';
  const oneOf=(v,list)=>list.includes(v)?v:'';
  function filters(c={}){
    return {
      topic:oneOf(c.topic,['AI4Life','Healthcare','SaaS','Fintech','Ecommerce','Education','AI']),
      region:oneOf(c.region,['California','Delaware','Texas','New York']),
      school:oneOf(c.school,['Stanford','MIT']),requireSchool:!!c.requireSchool,exact:!!c.exact,
      cash:typeof c.cash==='boolean'?c.cash:undefined,months:num(c.months),factor:num(c.factor),limit:num(c.limit)
    };
  }
  function snapshot(s){
    if(!s)return null;
    return {mode:oneOf(s.mode,['buy','slice','round','sell','other','match']),criteria:filters(s.criteria),
      sector:text(s.sector,60),cap:num(s.cap),mrr:num(s.mrr),zh:!!s.zh,text:text(s.text),
      domain:text(s.focus?.domain||s.domain,255),visited:Array.isArray(s.visited)?s.visited.slice(-80).map(d=>text(d,255)):[],whole:!!s.whole,listedOnly:!!s.listedOnly,unlimited:!!s.unlimited,currencyIssue:!!s.currencyIssue,mrrCeiling:!!s.mrrCeiling};
  }
  function mandate(state){
    const s=snapshot(state);
    if(!s||s.currencyIssue||s.mrrCeiling)return null;
    if(s.mode==='slice'||s.mode==='match'||(s.mode==='buy'&&(s.cap||s.unlimited||s.criteria.region||s.criteria.cash||s.criteria.requireSchool||s.domain&&s.whole))){
      if(!s.criteria.topic&&!s.domain&&!s.cap&&!s.criteria.limit&&!s.criteria.region&&!s.unlimited)return null;
      return {type:'offers',mode:s.mode,criteria:s.criteria,sector:s.sector,cap:s.mode==='slice'?null:s.cap,mrr:s.mrr,
        domain:s.criteria.topic?'':s.domain};
    }
    if(s.mode==='round')return {type:'round',sector:s.sector,mrr:s.mrr,cap:null};
    return null;
  }
  function opportunities(rows,rule){
    const round=rule.type==='round';
    if(!Array.isArray(rows))throw Error('Missing inventory');
    return rows.filter(x=>isPublicOpportunity(x)&&!x.mine&&(round||!window.LokaSellerMatch.isUnit(x))&&
      (round?x.available>0:Number.isFinite(x.asking)&&x.asking>0&&(!rule.cap||x.asking<=rule.cap))&&
      (!rule.sector||x.sector?.trim().toLowerCase()===rule.sector.toLowerCase())&&(!rule.mrr||x.mrr>=rule.mrr));
  }
  async function listings(){
    if(typeof acquisitions!=='undefined')return acquisitions.searchableListings();
    const data=await roundApi('sales');
    if(document.documentElement.dataset.workspace==='loka-market-')return data.listings;
    const own=await roundApi('sales/mine');
    const mine=new Set(own.listings.map(x=>x.id));
    return data.listings.filter(x=>!mine.has(x.id));
  }
  function candidates(rule,directory,rows){
    if(rule.type==='offers'){
      return window.LokaSellerMatch.match(directory,rule,rows).map(x=>({id:String(x.id),name:x.name}));
    }
    return opportunities(rows,rule).map(x=>({id:String(x.id),name:x.name}));
  }
  // The first successful snapshot is silent. IDs survive a reorder, temporary
  // disappearance or read receipt. A different mandate starts a new baseline.
  function compare(old,rule,items){
    const same=old&&!old.rebase&&JSON.stringify(old.rule)===JSON.stringify(rule);
    const seen=new Set(same?old.seen:[]);
    const pending=new Set(same?old.unread:[]);
    const unread=[];
    for(const {id} of items){
      if(same&&old.enabled&&(pending.has(id)||!seen.has(id)))unread.push(id);
      seen.add(id);
    }
    return {rule,seen:[...seen],unread:[...new Set(unread)],enabled:old?.enabled!==false,checked:Date.now()};
  }
  function description(rule,zh){
    const c=rule.criteria||{},t=(cn,en)=>zh?cn:en;
    const region=zh?({Delaware:'特拉华州',California:'加州',Texas:'得州','New York':'纽约州'})[c.region]:c.region;
    const school=zh?({Stanford:'斯坦福',MIT:'麻省理工'})[c.school]:c.school;
    const mode=rule.mode==='slice'?t('按份买入','Buy units'):rule.type==='round'?t('融资轮','Open rounds'):t('整购','Acquisition');
    return [mode,rule.domain||rule.sector&&/^B2[BC]/i.test(rule.sector)&&rule.sector||c.topic||rule.sector,region,
      school&&school+(c.requireSchool?t('必需',' required'):t('优先',' preferred')),
      c.cash&&(c.factor&&c.months?t('现金流连续 '+c.months+' 个月达到上月的 '+c.factor+' 倍',c.factor+'× cash flow for '+c.months+' months'):t('经营现金流','Cash flow')),
      c.limit&&t('每份 ≤ $'+c.limit.toFixed(2),'≤ $'+c.limit.toFixed(2)+' per unit'),rule.cap&&t('预算 ≤ $','Budget ≤ $')+rule.cap,
      rule.mrr&&'MRR ≥ $'+rule.mrr].filter(Boolean).join(' · ');
  }

  function connect(box,{ask,restore,replaceDirectory,rerender,reset}){
    const scope=document.documentElement.dataset.workspace||'loka-market-';
    const key='loka:matching:v1:'+scope;
    const $=q=>box.querySelector(q);
    const resetButton=$('#matchReset');
    resetButton.insertAdjacentHTML('beforebegin','<button type="button" id="mmHistory" aria-expanded="false" hidden></button><button type="button" id="mmAlerts" aria-expanded="false" hidden></button>');
    $('.ma-top').insertAdjacentHTML('afterend','<div id="mmNotice" role="status" hidden></div><div id="mmPanel" hidden></div><div id="mmNew" aria-live="polite" hidden></div>');
    const history=$('#mmHistory'),alerts=$('#mmAlerts'),panel=$('#mmPanel'),notice=$('#mmNotice'),fresh=$('#mmNew');
    let open='',items=[],pending=false,revision=0,latestCheck=0;
    const check=document.createElement('div');
    check.className='ma-check';check.hidden=true;
    $('#buyResponse').after(check);
    const t=(cn,en)=>data.zh?cn:en;
    const empty=()=>({turns:[],active:false,watch:null,zh:false});
    // Older replies also captured button captions. Keep the conversation, not stale controls.
    const cleanAnswer=answer=>text(answer,6000).replace(/(?:查看公司详情|View company)\s*(?:继续调研|Research further)\s*(?:寻找类似公司|Find similar)\s*$/i,'').trim();
    function read(){
      try{
        const stored=JSON.parse(localStorage.getItem(key));
        if(!stored||!Array.isArray(stored.turns))return empty();
        const turns=stored.turns.filter(x=>x&&text(x.raw)).slice(-MAX_TURNS).map(x=>({...x,answer:cleanAnswer(x.answer),
          q:['research','inquiry'].includes(x.action)?(stored.zh?'查看撮合结果':'Show match'):x.q,
          ...(x.action==='inquiry'?{answer:x.selected||''}:{})}));
        const w=stored.watch;
        return {turns,active:!!stored.active&&!!turns.length,zh:!!stored.zh,
          watch:w?.rule&&Array.isArray(w.seen)&&Array.isArray(w.unread)&&['offers','sale','round','directory'].includes(w.rule.type)?w:null};
      }catch{return empty()}
    }
    let data=read();
    const push=window.LokaMatchPush?.connect(key,t,message);
    function message(msg=''){notice.hidden=!msg;notice.textContent=msg}
    function write(){
      try{
        if(data.turns.length)localStorage.setItem(key,JSON.stringify(data));else localStorage.removeItem(key);
        
      }catch{
        
        message(t('此浏览器无法保存对话。请允许网站存储。','Could not save this conversation. Allow site storage to keep it.'));
      }
    }
    function paint(){
      const w=data.watch;
      check.hidden=!w||w.rule.type!=='offers'||!w.checked||!$('.ma-outcome')||!!$('.ma-outcome[data-failed]');
      if(!check.hidden){
        const time=new Date(w.checked).toLocaleTimeString(data.zh?'zh-CN':'en-GB',{hour:'2-digit',minute:'2-digit',hour12:false});
        check.textContent=t(time+' 已核对挂牌', 'Listings checked at '+time)+
          (w.enabled?t(' · 浏览时每 15 分钟及返回时复查',' · Every 15 minutes while visible and on return'):t(' · 自动检查已暂停',' · Paused'));
      }
      history.hidden=!data.turns.length;
      history.textContent=t('历史','History')+' · '+data.turns.length;
      history.setAttribute('aria-expanded',String(open==='history'));
      alerts.hidden=!w;
      alerts.toggleAttribute('data-off',!w?.enabled);
      alerts.setAttribute('aria-expanded',String(open==='alerts'));
      alerts.textContent=w?.enabled?t('自动检查已开启','Auto-check on'):t('已暂停','Paused');
      if((history.hidden&&open==='history')||(!w&&open==='alerts'))open='';
      panel.hidden=!open;
      const names=new Map(items.map(x=>[x.id,x.name]));
      const unread=w?.enabled?w.unread.filter(id=>names.has(id)):[];
      fresh.hidden=!unread.length;
      if(unread.length){
        const title=w.rule.type==='round'?t('个新增相关融资轮','new matching rounds'):t('条新增匹配卖单','new matching listings');
        fresh.innerHTML='<div><b>'+unread.length+' '+title+'</b><button type="button" data-mm="read">'+t('全部已读','Mark all read')+'</button></div><div class="mm-leads">'+unread.map(id=>
          '<a data-open-listing="'+esc(id)+'" href="#'+(w.rule.type==='round'?'financing/':'sale-listing/')+encodeURIComponent(id)+'">'+esc(names.get(id))+'</a>').join('')+'</div>';
      }else fresh.replaceChildren();
      if(!open){panel.replaceChildren();return}
      const summary=w?'<div class="mm-rule">'+esc(description(w.rule,data.zh))+'</div>':'';
      const caption='<div class="mm-panel-head"><b>'+(open==='history'?t('过往对话','Past conversations'):t('跟踪这条需求','Track this search'))+'</b><button type="button" data-mm="close">'+t('收起','Close')+'</button></div>';
      if(open==='history'){
        panel.innerHTML=caption+summary+'<div class="mm-turns">'+data.turns.map((turn,i)=>
          '<details><summary><span>'+esc(text(turn.q||turn.raw).replace(/^\s*agent\s*1\s*[:：]\s*/i,''))+'</span><time>'+esc(new Date(turn.at).toLocaleString(data.zh?'zh-CN':'en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}))+'</time></summary>'+
          '<div class="mm-old">'+esc(turn.answer)+'</div><button type="button" data-resume="'+i+'">'+t('从这里继续','Continue here')+'</button></details>').reverse().join('')+'</div>'+
          '<div class="mm-bottom"><small>'+t('本浏览器 · 最近 '+MAX_TURNS+' 轮','This browser · last '+MAX_TURNS+' turns')+'</small><button type="button" data-mm="erase">'+t('清除记录','Clear history')+'</button></div>';
      }else{
        const time=w.checked?new Date(w.checked).toLocaleString(data.zh?'zh-CN':'en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):t('尚未完成','Pending');
        panel.innerHTML=caption+summary+
          '<div class="mm-bottom"><div>'+t('页面打开时每 15 分钟核对，回来时再查一次。','Checks every 15 minutes while visible and when you return.')+'<small>'+t('上次检查 ','Last checked ')+esc(time)+'</small></div><button type="button" data-mm="toggle">'+(w.enabled?t('暂停检查','Pause checks'):t('恢复检查','Resume checks'))+'</button></div>'+
          (w.enabled&&w.rule.type==='offers'&&w.rule.criteria?.topic&&push?push.html(w.rule):'');
      }
    }

    function update(rule,directory,rows){
      items=candidates(rule,directory,rows);
      data.watch=compare(data.watch,rule,items);
      latestCheck=Date.now();
    }
    async function refresh(force=false){
      const w=data.watch;
      if(!box.isConnected||!w?.enabled||pending||(!force&&Date.now()-latestCheck<60000))return;
      pending=true;
      const savedRevision=revision;
      try{
        let d,rows;
        if(w.rule.type==='offers'){
          const response=await fetch('/api/discovery',{cache:'no-store'});
          if(!response.ok)throw Error('Directory unavailable');
          rows=await listings();
          d=await response.json();
          if(!Array.isArray(d.projects)||!d.projects.length)throw Error('Empty snapshot');
        }else rows=w.rule.type==='sale'?await listings():(await roundApi('market')).rounds;
        if(!box.isConnected||revision!==savedRevision||data.watch!==w)return;
        if(d)replaceDirectory(d);
        if($('#buySend').disabled)return;
        update(w.rule,d,rows);
        message();
        rerender?.(d,rows,w.rule);
        write();paint();
      }catch{
        if(revision===savedRevision&&data.watch===w&&!$('#buySend').disabled){
          rerender?.(null,null,w.rule);
          items=[];paint();
          message(t('这次检查未完成，下次自动重试。','Check unavailable. Will retry automatically.'));
        }
      }finally{pending=false}
    }
    function record({raw,action,prior,state,directory,rows,restoring}){
      const rule=mandate(state);
      const old=data.watch;
      const same=rule&&old&&JSON.stringify(rule)===JSON.stringify(old.rule);
      revision++;
      if(!restoring){
        const response=$('#buyResponse');
        const controls=[...response.querySelectorAll('.mf-actions')];
        const resultText=controls.reduce((s,el)=>s.replace(el.innerText,''),response.innerText);
        data.turns.push({at:Date.now(),raw,action,prior:snapshot(prior),selected:state?.focus?.domain,
          q:$('.ma-user').textContent,
          answer:resultText.trim().replace(/\n{3,}/g,'\n\n').slice(0,6000)});
        data.turns=data.turns.slice(-MAX_TURNS);
      }
      data.active=true;data.zh=!!state?.zh||/[\u3400-\u9fff]/.test(raw);
      if(!rule){
        data.watch=null;items=[];
      }else if(Array.isArray(rows)){
        update(rule,directory,rows);
      }else if(!same){
        data.watch={rule,seen:[],unread:[],enabled:old?.enabled!==false,rebase:true,checked:0};
        items=[];
      }else items=[];
      if(!restoring||data.watch?.checked!==old?.checked)write();
      if(!restoring)open='';
      paint();
      // Previously enabled, opt-in directory notifications remain a separate
      // channel. The private price and cash-flow checks run in this browser.
      if(push?.subscribed()&&(!same||push.due()))push.sync(data.watch,data.zh);
    }
    function hydrate(prior,directory){
      const s=snapshot(prior);
      if(s?.domain){
        const p=window.LokaProjects.lookup(directory,s.domain).find(x=>x.p.domain===s.domain);
        if(!p)throw Error('Saved company missing');
        s.focus=p.p;
        delete s.domain;
      }
      return s;
    }
    function startOver(){
      revision++;data.active=false;data.watch=null;items=[];open='';
      push?.stop();message();write();paint();
    }
    function saved(){
      const last=data.active&&data.turns.at(-1);
      if(last)restore(last);
      else paint();
    }
    history.onclick=()=>{open=open==='history'?'':'history';paint()};
    alerts.onclick=()=>{open=open==='alerts'?'':'alerts';paint()};
    box.addEventListener('click',async event=>{
      const target=event.target.closest('[data-mm],[data-lead],[data-resume],[data-open-listing]');
      if(!target||$('#buySend').disabled)return;
      const {mm,lead,resume,openListing}=target.dataset;
      if(lead||openListing||mm==='read'){
        if(!data.watch)return;
        data.watch.unread=mm==='read'?[]:data.watch.unread.filter(x=>x!==(lead||openListing));
        revision++;write();paint();
        if(lead)ask(lead);
        return;
      }
      if(resume!=null){
        const turn=data.turns[Number(resume)];
        if(turn){open='';paint();restore(turn,true)}
        return;
      }
      if(mm==='erase'){
        if(!window.confirm(t('清除本浏览器中的撮合对话、买入需求和提醒？','Clear the saved conversations, search and alerts in this browser?')))return;
        data=empty();reset();return;
      }
      if(mm==='close'){open='';paint();return}
      if(mm==='toggle'&&data.watch){
        const w=data.watch;
        revision++;w.enabled=!w.enabled;w.unread=[];
        if(!w.enabled)push?.stop();
        else{w.seen=[];w.rebase=true}
        write();paint();
        if(w.enabled)await refresh(true);
      }
      if(mm==='push'&&data.watch?.enabled&&push){
        target.disabled=true;
        await push.toggle(data.watch.rule,data.zh);
        paint();
      }
    });
    const abort=new AbortController();
    const options={signal:abort.signal};
    let timer;
    function onVisible(){
      if(!document.hidden)refresh(true);
    }
    function dispose(){
      if(box.isConnected)return;
      clearInterval(timer);abort.abort();observer.disconnect();
    }
    const observer=new MutationObserver(dispose);
    queueMicrotask(()=>{
      if(!box.isConnected)return;
      observer.observe(document.getElementById('app'),{childList:true});
      timer=setInterval(()=>{if(!document.hidden)refresh()},15*60*1000);
      document.addEventListener('visibilitychange',onVisible,options);
      window.addEventListener('online',onVisible,options);
      navigator.serviceWorker?.addEventListener('message',e=>{
        if(e.data?.type==='refresh-matching')refresh(true);
      },options);
      window.addEventListener('pageshow',e=>{if(e.persisted)onVisible()},options);
      window.addEventListener('storage',e=>{
        if(e.key!==key&&e.key!==null)return;
        const incoming=read();
        const changed=incoming.turns.at(-1)?.at!==data.turns.at(-1)?.at||incoming.active!==data.active;
        data=incoming;revision++;
        if(changed&&!$('#buyText').value){
          if(data.active)saved();else reset(true);
        }else paint();
      },options);
      saved();
    });
    return {record,hydrate,startOver,message,paint};
  }
  window.LokaMatchMemory={connect,mandate,candidates,compare,opportunities,listings,description};
})();
