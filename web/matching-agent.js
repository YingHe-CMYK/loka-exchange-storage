// Read-only screening. History is local to this browser and workspace. Nothing
// in a restored turn can publish a listing, contact an owner or place an order.
(() => {
  const escape = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const usd = n => '$'+Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
  const example = '我想买一家特拉华州注册的 AI4Life 公司，创始人最好来自斯坦福，现金流连续两个月增长到上月的 3 倍，每份最高出价 3 美元。';
  const money = /(?:US\$|USD\s*|\$)?\s*(\d+(?:\.\d+)?)\s*(万|千|[km]\b)?(?:\s*(?:美元|美金|USD))?/i.source;
  function amount(text,pattern) {
    const m=text.match(new RegExp(pattern,'i'));
    if (!m) return null;
    const n=Number(m[1])*({k:1000,m:1000000,'万':10000,'千':1000}[m[2]?.toLowerCase()]||1);
    return n>0 && n<=1e12 ? +n.toFixed(2) : null;
  }
  const prefix=/^\s*agent\s*1\s*[:：]\s*/i;
  function interpret(raw,prior) {
    const text=raw.normalize('NFKC').replace(/(\d),(?=\d{3}(?:\D|$))/g,'$1');
    const slice=/(?:每份|每股|分成权|按份|切片|份额|(?:\d|[一两二三四五六七八九十])\s*份(?!资料|财报|报告|合同)|\/(?:slice|unit|share)|\b(?:slices?|per (?:unit|share))\b)/i.test(text);
    const funding=/融资轮|募资轮|参投|想投|我要投资|投资一家|\b(?:invest in|investing in|open rounds?|funding rounds?)\b/i.test(text);
    const unsupported=typeof acquisitions!=='undefined' ? acquisitions.isFraction(text) :
      /股份|分红|贷款|股权|\b(?:shares?|loans?|equity|debt)\b/i.test(text);
    const sell=/想卖|要卖|卖掉|转让|出售|找买家|找个买家|\b(?:sell|selling|find a buyer|list my)\b/i.test(text);
    const buy=/收购|买下|想买|要买|找卖家|\b(?:buy|acquire|purchase|buying)\b/i.test(text);
    const mode=slice?'slice':funding&&!unsupported?'round':unsupported?'other':sell?'sell':buy?'buy':prior?.mode||'buy';
    const old=prior?.mode===mode||(prior?.mode==='match'&&['slice','buy'].includes(mode)) ? prior : null;
    const state={...old,mode,text:old?((old.text||'')+'\n'+raw).slice(-1200):raw};
    state.criteria=window.LokaProjects.criteria(text,old?.criteria);
    const sector=text.match(/\b(?:B2B SaaS|B2C SaaS|B2B|B2C|SaaS|AI4Life|Fintech|Healthcare|Education|Ecommerce|Productivity|AI)\b/i)?.[0];
    const cn=[['医疗','Healthcare'],['教育','Education'],['电商','Ecommerce'],['金融科技','Fintech'],['人工智能','AI']];
    state.sector=sector||cn.find(([k])=>text.includes(k))?.[1]||old?.sector||'';
    if(/行业不限|不限行业|所有行业|any (?:industry|category|sector)/i.test(text))state.sector='';
    const foreign=/[€£¥￥]|\b(?:CNY|RMB|EUR|GBP|CAD|AUD|HKD)\b|人民币|欧元|英镑|港币/i.test(text);
    const fallback=typeof acquisitions!=='undefined'?acquisitions.parse(text):{};
    const stated=amount(text,'(?:预算|出价|要价|卖价|售价|总价|卖到|卖到手|报价|asking(?: price)?|sell(?:ing)? for|budget|up to|under|below|less than|maximum price|price cap)\\s*(?:is|of|at|to|为|是|改成|改为|提高到|最多|最高|上限|不超过|不高于|在|≤|:|=)?\\s*'+money+'(?![\\d.]|\\s*(?:MRR|/mo))');
    const standalone=amount(text,'^(?:(?:那就|换成|提高到|改成|改为|调到|放宽到|make it|try|how about)\\s*)?'+money+'(?:以内|以下|左右)?[。.!？? ]*$');
    const recurring=amount(text,'(?:MRR|月经常性收入|月度经常性收入|月订阅收入)\\s*(?:is|of|at least|of at least|from|above|at|至少|最低|不低于|高于|达到|为|是|改成|改为|>=|≥|=|:)?\\s*'+money)
      ||amount(text,money+'\\s*(?:in |的)?(?:MRR|月经常性收入|月订阅收入)');
    if(foreign){state.currencyIssue=true;state.cap=null;state.mrr=null;return state}
    state.currencyIssue=false;
    // A ceiling on recurring revenue must never be applied to the asking price.
    state.mrrCeiling=/(?:MRR|月经常性收入|月订阅收入)\s*(?:under|below|less than|at most|不超过|不高于|低于|最多|≤|<=|<)/i.test(text);
    if(state.mrrCeiling)return state;
    const salePrice=mode==='sell'&&amount(text,'(?:\\bfor\\s+|想卖到?|卖出价)'+money);
    const budgetAfter=!recurring&&amount(text,money+'\\s*(?:的?预算|budget\\b|以内的|以下的)');
    // A per-unit offer can only populate criteria.limit, never the business budget.
    const cap=mode!=='slice'&&(stated||salePrice||budgetAfter||fallback.max_price||(!recurring&&standalone));
    if(cap){state.cap=cap;state.unlimited=false}
    if(recurring||fallback.min_mrr)state.mrr=recurring||fallback.min_mrr;
    if(/(?:不限|取消|去掉)\s*(?:MRR|月订阅收入)|(?:MRR|月订阅收入)\s*不限|no (?:minimum )?MRR/i.test(text))state.mrr=null;
    if(/预算不限|不限预算|no (?:price limit|budget limit)/i.test(text)){state.cap=null;state.unlimited=true}
    return state;
  }

  function mount(search,board,nav,projectsRequest) {
    if (!search || search.parentNode.querySelector('.match-agent'))return;
    const box=document.createElement('section');
    box.className='match-agent';
    box.setAttribute('aria-label','Matching Agent');
    box.innerHTML='<div class="ma-top"><label for="buyText"><svg aria-hidden="true" viewBox="0 0 28 28" width="26" height="26"><circle cx="14" cy="14" r="14" fill="currentColor"/><g fill="none" stroke="white" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75"><path d="M6.8 11.6h13.5l-4.2-4.2M21.2 16.4H7.7l4.2 4.2"/></g></svg><span id="maTitle">Automatic matching</span></label>'+
      '<button type="button" id="buyExample">Try an example</button><button type="button" id="matchReset" hidden>Start over</button></div>'+
      '<div class="ma-turn" hidden><div class="ma-user" dir="auto"></div><div id="buyResponse" aria-live="polite" aria-atomic="true"></div></div>'+
      '<form id="buyComposer" autocomplete="off"><textarea id="buyText" rows="1" maxlength="1200" required aria-label="Tell the matching agent what you need" placeholder="Describe the company you want to buy or sell…"></textarea>'+
      '<button id="buySend" type="submit" aria-label="Find matches" title="Find matches"><svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V4m-7 7 7-7 7 7"/></svg></button></form>';
    search.before(box);
    // Company lookup belongs with the leaderboard, not alongside the conversation.
    const add=search.querySelector('a');
    if(add)nav.append(add);
    const query=search.querySelector('input');
    query.placeholder='Search companies';
    board.querySelector('.bar').append(search);
    const $=sel=>box.querySelector(sel);
    const input=$('#buyText'),answer=$('#buyResponse'),turn=$('.ma-turn'),send=$('#buySend');
    const reset=$('#matchReset'),tryIt=$('#buyExample');
    const chinese=/^zh\b/i.test(navigator.language)||/^zh\b/i.test(document.documentElement.lang);
    if(chinese){
      tryIt.textContent='试用示例';
      input.placeholder='描述你想买入或出售的公司…';
    }
    const placeholder=input.placeholder;
    let state=null,run=0,inspection,paintMarket;
    const title=$('#maTitle');
    function heading(state,zh){
      const t=(cn,en)=>zh?cn:en;
      title.textContent=state?.mode==='sell'?t('准备出售','Listing preparation'):
        state?.mode==='round'?t('融资轮匹配','Funding round matching'):
        t('自动撮合','Automatic matching');
    }
    heading(null,chinese);
    function resize(){
      input.style.height='auto';
      input.style.height=Math.min(input.scrollHeight,144)+'px';
    }
    function clear(external=false){
      inspection?.abort();
      run++;state=null;paintMarket=null;send.disabled=false;turn.hidden=true;
      answer.replaceChildren();$('.ma-user').textContent='';
      heading(null,chinese);
      tryIt.hidden=false;reset.hidden=true;input.value='';input.placeholder=placeholder;
      if(!external)memory.startOver();else memory.paint();
      resize();if(!external)input.focus({preventScroll:true});
    }
    const memory=window.LokaMatchMemory.connect(box,{
      ask,reset:clear,replaceDirectory:d=>{projectsRequest=Promise.resolve(d)},
      rerender:(directory,rows,rule)=>{
        if(paintMarket&&!send.disabled)paintMarket(directory,rows,rule);
      },
      restore:(saved,resume=false)=>ask(saved.raw,saved.action,{saved,resume})
    });
    reset.onclick=()=>clear();
    input.oninput=resize;
    tryIt.onclick=()=>{
      input.value=chinese?'帮我找在特拉华州注册的生命科学 AI 公司，核对现金流和每份价格。':example;
      resize();input.focus();
    };
    input.onkeydown=e=>{
      if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){
        e.preventDefault();if(!send.disabled)$('#buyComposer').requestSubmit();
      }
    };
    const link=(path,title)=>'<a class="ma-path" href="#'+escape(path)+'">'+escape(title)+' <span aria-hidden="true">↗</span></a>';
    answer.addEventListener('click',event=>{
      const target=event.target.closest('[data-focus],[data-action]');
      if(!target||send.disabled||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      event.preventDefault();
      ask(target.dataset.focus||target.textContent,target.dataset.action);
    });
    async function inspect(result){
      const controller=inspection=new AbortController();
      const stop=setTimeout(()=>controller.abort(),8500);
      try{await window.LokaProjects.inspect(result,controller.signal)}
      finally{clearTimeout(stop)}
    }
    async function ask(raw,action,replay){
      // A previous version opened an off-platform draft. Recheck the same buy
      // mandate and seller inventory when an old conversation resumes.
      if(action==='inquiry'||action==='research')action='candidates';
      paintMarket=null;
      const original=raw;
      const tagged=prefix.test(raw);
      raw=raw.replace(prefix,'').trim();
      const current=++run;
      const restoring=!!replay&&!replay.resume;
      let prev=replay?replay.saved.prior:state,directory,rows,success=false;
      const api=window.LokaProjects;
      const zh=chinese||/[\u3400-\u9fff]/.test(raw)||!!prev?.zh;
      const t=(cn,en)=>zh?cn:en;
      turn.hidden=false;reset.hidden=false;tryIt.hidden=true;
      reset.textContent=t('重新开始','Start over');
      memory.message();
      $('.ma-user').textContent=action==='candidates'?t('查看撮合结果','Show matches'):raw;
      turn.classList.remove('ma-shortlist');
      input.value='';resize();input.placeholder=t('补充或修改条件…','Refine your search…');
      send.disabled=true;
      turn.scrollTop=0;
      title.textContent=t('正在核对卖方挂牌…','Checking seller listings…');
      answer.textContent='';
      let facts=[];
      function say(message,extra='',summary=true){
        if(current!==run||!box.isConnected)return;
        answer.innerHTML='<strong>'+escape(message)+'</strong>'+
          (summary&&facts.length?'<div class="ma-summary">'+escape(facts.join(' · '))+'</div>':'')+extra;
      }
      try{
        directory=await projectsRequest;
        if(current!==run||!box.isConnected)return;
        if(replay)state=prev=memory.hydrate(prev,directory);
        const direct=raw.match(/^(?:请|帮我|请帮我)?(?:联系(?:一下)?|contact\s+)(.+)$/i)?.[1].trim();
        const hits=directory&&!action?api.lookup(directory,direct||raw):[];
        success=true;
        if(hits.length>1){
          return say(t('有多家公司同名，请按域名选择。','Several companies share this name. Choose a domain.'),
            '<div class="ma-links">'+hits.map(({p})=>'<button type="button" data-focus="'+escape(p.domain)+'">'+escape(p.domain)+'</button>').join('')+'</div>',false);
        }
        const hit=hits[0];
        const goBack=/^(?:返回列表|返回搜索结果|返回搜索|重新筛选|back to results|back to search)[。.!]?$/i.test(raw);
        const newRequest=(tagged&&!hit&&!!api.criteria(raw).topic)||/^(?:我想卖|我要卖|我想买一家|我要收购|重新找|重新搜索|I (?:want|need) to (?:buy|sell)|new search\b)/i.test(raw);
        const next=action==='next'||/^(?:请|帮我|再|继续)?(?:按原条件)?(?:匹配下一家|看下一家|下一家|换一家|换一个|再找一家|换个项目|下一个|next(?: candidate| company| match)?|another one)[！!。.?？]*$/i.test(raw);
        const listed=action==='listed'||/^(?:只看(?:有报价的|在售|能买的)|只要在售|有卖家吗|有符合条件的卖家吗|匹配在售项目|listed only|only (?:show )?(?:listed|for sale))(?:的)?(?:项目|公司|份额)?[？?。.!]*$/i.test(raw);
        const candidates=action==='candidates'||/^(?:重新撮合|自动撮合|继续撮合|继续匹配|查看候选|返回候选|候选名单|返回匹配名单|按原条件匹配|按之前的条件匹配|匹配公司|帮我匹配|show candidates)[？?。.!]*$/i.test(raw);
        const related=action==='similar'||/类似公司|相似公司|类似项目|同类公司|其他公司|similar (?:companies|projects|businesses)|find similar|alternatives/i.test(raw);
        const prior=prev?.criteria||{};
        if(!action&&direct&&!hit&&!/^(?:一下|他|对方|卖家|卖方|项目方|他们|团队|公司|创始人|这家(?:公司)?|the (?:seller|founder|team|company)|them)[。！!？?]*$/i.test(direct))
          return say(t('没有找到这家公司，请输入公司全名或域名。','Company not found. Enter its full name or domain.'),'',false);
        // One inventory snapshot feeds the visible result and the saved alert.
        // A refresh updates the result without adding turns or clearing the input.
        const renderMarket=(view,kind='overview',item=null)=>{
          const initialRule=window.LokaMatchMemory.mandate(state);
          const project=state.focus;
          const itemDomain=project?.domain;
          paintMarket=(d,sales,rule)=>{
            if(!box.isConnected||current!==run)return;
            const source=d||directory;
            const canMatch=rule?.type==='offers';
            const offers=canMatch&&sales?window.LokaSellerMatch.match(source,rule,sales):[];
            const outcome=canMatch?api.sellerResult(rule,offers,sales,zh):'';
            const priorOpen=answer.querySelector('.mp-leads')?.open;
            const expanded=answer.querySelector('.mf-review')?.open;
            let content='';
            if(view==='company'){
              const target=source.projects.find(x=>x.domain===itemDomain);
              if(target){
                const refreshed=target===project?item:api.assess(target,state.criteria);
                content=api.companyView(refreshed,state.criteria,zh,kind,state,sales,false,offers);
              }else content=api.controls(zh);
            }else if(view==='listed'){
              content=canMatch?api.controls(zh):api.listedView(state.criteria,zh,sales,itemDomain);
            }else{
              const result=view==='related'&&!state.criteria?.topic?api.similar(source,project,state.criteria||{}):
                api.pool(source,state.criteria||{},state.mrr);
              const taken=new Set(offers.map(x=>x.domain).filter(Boolean));
              result.items=result.items.filter(x=>!taken.has(x.p.domain)&&(view!=='related'||x.p.domain!==itemDomain));
              if(result.c.topic||!outcome)content=api.render(result,zh,sales,canMatch);
              if(state.mode==='buy'&&state.cap&&typeof acquisitions!=='undefined')
                content+='<div class="ma-links"><button type="button" id="matchSave">'+t('核对并保存需求','Review & save search')+'</button></div>';
            }
            answer.innerHTML=outcome+content;
            if($('#matchSave'))$('#matchSave').onclick=()=>acquisitions.start(state.text,{max_price:state.cap,min_mrr:state.mrr||'',sector:state.sector});
            const leads=answer.querySelector('.mp-leads'),review=answer.querySelector('.mf-review');
            if(leads)leads.open=priorOpen??!offers.length;
            if(expanded&&review)review.open=true;
          };
          turn.classList.add('ma-shortlist');
          paintMarket(directory,rows,initialRule);
          input.placeholder=t('修改买入条件，或输入公司名…','Change criteria or enter a company…');
        };
        const loadSellers=async()=>{
          try{
            rows=await window.LokaMatchMemory.listings();
            if(!Array.isArray(rows))throw Error('Listings unavailable');
          }catch{rows=null}
          return rows;
        };
        const keepListed=prev?.listedOnly&&!next&&!hit&&!goBack&&!newRequest&&!candidates&&!related&&action!=='current';
        if((listed||keepListed)&&['match','slice','buy'].includes(prev?.mode)&&(prev.criteria?.topic||prev.mode==='slice'||prev.cap)){
          const adjusted=listed?prior:api.refine(raw,prior);
          state={...prev,listedOnly:true,criteria:adjusted,zh};
          await loadSellers();
          if(current!==run||!box.isConnected)return;
          renderMarket('listed');
          input.placeholder=t('调整单价或其他买入条件…','Change the price or other criteria…');
          return;
        }
        if(candidates&&(prior.topic||prev?.cap||prev?.unlimited)){
          await loadSellers();
          if(current!==run||!box.isConnected)return;
          state={...prev,focus:null,visited:[],listedOnly:false,zh};
          renderMarket('all');
          return;
        }
        let focused=hit?.p||(!goBack&&!newRequest&&!listed&&prev?.focus);
        let visited=prev?.visited||[];
        if(next&&prior.topic){
          const pool=api.shortlist(api.pool(directory,prior,prev.mrr));
          const skip=new Set([...visited,prev.focus?.domain].filter(Boolean));
          const chosen=replay?.saved.selected?pool.find(x=>x.p.domain===replay.saved.selected):api.nextCandidate(pool,prev.focus?.domain,visited);
          if(!chosen){
            state={...prev,focus:null,visited:[],listedOnly:false,zh};
            if(replay?.saved.selected)return say(t('上次的候选已移出当前名单。','The saved candidate is no longer available.'),api.controls(zh),false);
            return say(t('本轮候选已看完。可以调整条件，或再看一遍。','No more candidates. Edit the criteria or revisit the list.'),api.controls(zh),false);
          }
          focused=chosen.p;
          visited=[...skip];
        }
        if(focused){
          const tail=hit?hit.tail:raw;
          const unit=action==='units'||/按份买入|每份|每股|per (unit|share)|buy units/i.test(tail);
          const whole=action==='whole'||/收购整家|整购|buy the (?:whole )?business/i.test(tail);
          const mode=whole?'buy':unit?'slice':prev?.mode||'buy';
          const c=action?prior:api.refine(tail,prior);
          const changes=mode==='buy'&&!action&&/预算|总价|整购|budget|MRR|月订阅收入/i.test(tail)?interpret(tail,{...prev,mode,criteria:c}):null;
          state={...prev,mode,criteria:c,focus:focused,listedOnly:false,zh,text:prev?.text||'',whole:whole||!!prev?.whole,
            cap:mode==='slice'?null:changes?.cap||prev?.cap,mrr:changes?.mrr||prev?.mrr,
            visited:[...new Set([...(c===prior?visited:[]),focused.domain])].slice(-80)};
          if(whole)state.criteria={...c,limit:null};
          if(hit&&raw===hit.p.domain)$('.ma-user').textContent=focused.name;
          if(related){
            await loadSellers();
            if(current!==run||!box.isConnected)return;
            renderMarket('related');
            return;
          }
          const item=api.assess(focused,state.criteria);
          if((hit&&!tail)||action||next)turn.classList.add('ma-shortlist');
          input.placeholder=t('继续追问，或修改条件…','Ask more or change criteria…');
          const kind=action||c!==prior?'overview':api.question(tail);
          await Promise.all([inspect({items:[item]}),loadSellers()]);
          if(current!==run||!box.isConnected)return;
          renderMarket('company',kind,item);
          if(!action&&!hit&&!next)turn.classList.remove('ma-shortlist');
          input.placeholder=t('继续追问，或修改条件…','Ask more or change criteria…');
          return;
        }
        const s=listed&&(!prev||prev.mode==='buy'||prev.mode==='match')?{...prev,mode:'buy',unlimited:!prev?.cap}:
          interpret(goBack&&prev?.text?prev.text:raw,newRequest?null:prev);
        s.focus=null;s.zh=zh;s.visited=[];s.listedOnly=false;
        if(goBack&&prev?.criteria)s.criteria=prev.criteria;
        state=s;
        facts=[s.sector, s.cap&&t((s.mode==='sell'?'要价 ':'预算上限 ')+usd(s.cap),usd(s.cap)+(s.mode==='sell'?' asking':' max')),
          s.mrr&&('MRR '+(s.mode==='sell'?'':'≥ ')+usd(s.mrr))].filter(Boolean);
        if(s.currencyIssue)return say(t('挂牌以美元计价。请用美元告诉我金额。','Listings are priced in USD. What amount in dollars should I use?'),'',false);
        if(s.mrrCeiling)return say(t('目前只能按最低 MRR 筛选。你希望每月订阅收入至少达到多少？','Only a minimum MRR filter is available. What minimum monthly recurring revenue should I use?'),'',false);
        if(s.mode==='buy'&&!s.cap&&!s.unlimited&&(s.criteria.topic||tagged)&&!listed)s.mode='match';
        if(s.mode==='match'&&(s.cap||s.unlimited))s.mode='buy';
        if(window.LokaMatchMemory.mandate(s)?.type==='offers'||s.mode==='slice'||s.mode==='match'){
          await loadSellers();
          if(current!==run||!box.isConnected)return;
          renderMarket('all');
          return;
        }
        if(s.mode==='other'){
          return say(t('每份价格和整家公司收购价不同。你想看开放融资轮吗？','This search covers whole businesses. Would you like to see open financing rounds?'),link('cashflow-market',t('查看融资轮','Explore rounds')),false);
        }
        if(s.mode==='sell'){
          if(!s.cap)return say(t('你希望整家公司卖多少钱？','What’s your asking price for the business?'));
          if(!s.sector)return say(t('你的公司属于哪个行业？','What category is the business in?'));
          const hasDialog=typeof openStartupDialog==='function';
          say(t('发布挂牌后，买家可以向你发送咨询。','Buyers can send you inquiries after you publish a listing.'),'<div class="ma-links">'+(hasDialog?'<button type="button" id="draftSale">'+t('准备挂牌','Prepare listing')+'</button>':'')+link('sell-picker',t('选择已有项目','Choose my startup'))+'</div>');
          if(hasDialog)$('#draftSale').onclick=()=>{
            openStartupDialog();
            const f=document.querySelector('#startup-dialog form')?.elements;
            if(!f?.provider||!f.sector||!f.sale)return;
            f.provider.value='manual';f.provider.dispatchEvent(new Event('change'));
            f.sector.value=s.sector;if(s.mrr&&f.mrr)f.mrr.value=s.mrr;
            f.sale.checked=true;f.company?.focus();
          };
          return;
        }
        const rounds=s.mode==='round';
        if(!rounds&&!s.cap&&!s.unlimited){
          input.placeholder=t('例如，2 万美元','For example, $20,000');
          return say(t('你收购整家公司的预算上限是多少？','How much would you spend on the whole business?'));
        }
        rows=rounds?(await roundApi('market')).rounds:await window.LokaMatchMemory.listings();
        if(current!==run||!box.isConnected)return;
        const inventory=window.LokaMatchMemory.opportunities(rows,{type:rounds?'round':'sale'});
        const eligible=window.LokaMatchMemory.opportunities(inventory,{type:rounds?'round':'sale',sector:s.sector,cap:s.cap,mrr:s.mrr});
        eligible.sort((a,b)=>rounds?b.available-a.available:a.asking-b.asking||b.mrr-a.mrr);
        const resultTitle=eligible.length?t('找到 '+eligible.length+(rounds?' 个开放融资轮':' 个符合初筛条件的在售项目'),
          eligible.length+(rounds?' open round':' listing')+(eligible.length===1?'':'s')+' found'):
          !inventory.length?t(rounds?'目前没有开放的融资轮。':'目前还没有在售项目。',rounds?'No open financing rounds right now.':'No businesses are listed for sale right now.'):
          t('暂时没有符合条件的项目。','No listings meet these filters yet.');
        const cards=eligible.slice(0,3).map(x=>'<a class="ma-row" href="#'+(rounds?'financing/':'sale-listing/')+encodeURIComponent(x.id)+'"><span><b>'+escape(x.name)+'</b><small>'+escape(x.sector)+(Number.isFinite(x.mrr)?' · '+usd(x.mrr)+' MRR':'')+'</small></span><span>'+usd(rounds?x.available:x.asking)+'<small>'+t(rounds?'可投额度':'要价',rounds?'Available':'Asking')+'</small></span></a>').join('');
        const canSave=!rounds&&s.cap&&typeof acquisitions!=='undefined';
        if(rounds&&s.cap)facts.splice(s.sector?1:0,1);
        const note=rounds?t('显示开放额度，实际可投金额以融资条款为准。','Available allocation is shown. Check each round’s ticket limits.'):
          t('只按上面的条件初筛，其他要求仍需核实。','Only the filters above were checked. Other terms need verification.');
        say(resultTitle,cards+(eligible.length?'<small class="ma-note">'+escape(note)+'</small>':'')+
          '<div class="ma-links">'+(canSave?'<button type="button" id="matchSave">'+t('核对并保存需求','Review & save search')+'</button>':'')+
          (rounds&&inventory.length?link('cashflow-market',t('查看融资轮','Explore rounds')):'')+'</div>');
        if(canSave)$('#matchSave').onclick=()=>acquisitions.start(s.text,{max_price:s.cap,min_mrr:s.mrr||'',sector:s.sector});
      }catch{
        success=false;
        say(t('暂时无法读取项目，请稍后重试。','Project records are temporarily unavailable. Please retry.'),'<button type="button" id="matchRetry">'+t('重试','Retry')+'</button>',false);
        if(current===run&&$('#matchRetry'))$('#matchRetry').onclick=()=>{
          projectsRequest=fetch('/api/discovery',{cache:'no-store'}).then(r=>{
            if(!r.ok)throw Error('Directory unavailable');
            return r.json();
          });
          if(!replay)state=prev;ask(raw,action,replay);
        };
      }finally{
        if(current===run&&box.isConnected){
          send.disabled=false;
          heading(state,zh);
          if(success)memory.record({raw:original,action,prior:prev,state,directory,rows,restoring});
          else memory.paint();
          if(!restoring&&matchMedia('(max-width:740px)').matches)input.blur();
          if(!restoring&&(box.getBoundingClientRect().bottom>innerHeight||box.getBoundingClientRect().top<0))
            box.scrollIntoView({block:'nearest',behavior:'instant'});
        }
      }
    }
    $('#buyComposer').onsubmit=e=>{
      e.preventDefault();const text=input.value.trim();
      if(!text||send.disabled){input.focus();return}
      if(!text.replace(prefix,'').trim()){
        input.value='';input.placeholder='Enter the company or criteria…';resize();input.focus();return;
      }
      ask(text);
    };
  }
  window.LokaMatching={mount};
})();
