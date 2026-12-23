// The exchange directory owns membership, names, descriptions and profile links.
// This index adds public documents, never listings, order prices or model estimates.
(() => {
  const sec=(id,filing,formatted=true)=>'https://www.sec.gov/Archives/edgar/data/'+id+'/'+filing+'/'+(formatted?'xslFormDX01/':'')+'primary_doc.xml';
  const evidence=new Map([
    ['tamarind.bio',{
      founder:'Deniz Kavi',jurisdiction:'Delaware',filed:'2025-05-15',
      filing:sec('2068537','000206853725000001'),school:'Stanford',schoolSource:'https://www.ycombinator.com/companies/tamarind-bio',
      alumni:['Deniz Kavi','Sherry Liu']
    }],
    ['numerionlabs.ai',{
      founder:'Abraham Heifets',jurisdiction:'Delaware',filed:'2026-03-19',
      filing:sec('1736153','000123191926000263'),
      founders:['Abraham Heifets','Alex Levy','Izhar Wallach'],
      bio:'https://numerionlabs.ai/team-member/izhar-wallach-phd/',
      teamSource:'https://www.ycombinator.com/companies/numerion-labs',
      productSource:'https://numerionlabs.ai/',
      product:['用 AI 筛选小分子药物','AI discovery of small-molecule drugs']
    }],
    ['postera.ai',{
      founder:'Aaron Morris',jurisdiction:'Delaware',filed:'2022-01-14',filing:sec('1904407','000190440722000002',false)
    }],
    ['rhizomeai.com',{
      founder:'Chetan Mishra',filed:'2026-01-22',filing:sec('2101297','000210129726000001'),
      terms:'https://rhizomeai.com/termsofservice'
    }]
  ]);
  // A keyword hit is a lead. It cannot establish an official industry tag.
  const life=[
    [/\bmolecular design\b/i,'AI 分子设计','AI molecular design'],
    [/\bmedicinal chemistry\b/i,'AI 药物化学','AI medicinal chemistry'],
    [/\bdrug discovery\b/i,'AI 药物筛选','AI drug discovery'],
    [/\bdrug development\b/i,'药物开发与临床试验','Drug development and clinical trials'],
    [/\benzyme design\b/i,'AI 酶设计','AI enzyme design'],
    [/\bprecision oncology\b/i,'精准肿瘤学','Precision oncology'],
    [/\bregulatory and medical writing\b/i,'医学写作与药品申报','Regulatory and medical writing'],
    [/\bregulatory intelligence\b/i,'生命科学监管情报','Life sciences regulatory intelligence'],
    [/\bfiber photometry\b/i,'生命科学实验分析','Life sciences lab analysis'],
    [/\b(?:life sciences?|biotech|genomics|protein design|computational biology|bioinformatics)\b/i,'生命科学 AI','AI for life sciences']
  ];
  const labels=[
    [/ai\s*(?:4|for)\s*life|生命科学|生物科技|药物发现|AI\s*制药|biotech|drug discovery/i,'AI4Life'],
    [/\b(?:healthcare|medical|clinical|patient|dental)\b|医疗|诊所|牙科/i,'Healthcare'],
    [/\b(?:saas)\b/i,'SaaS'],[/\bfintech\b|金融科技/i,'Fintech'],[/电商|e-?commerce/i,'Ecommerce'],
    [/\beducation\b|教育/i,'Education'],[/\bAI\b|人工智能/i,'AI']
  ];
  const count=x=>({一:1,两:2,二:2,三:3,四:4,五:5,六:6,one:1,two:2,three:3,four:4,five:5,six:6}[x.toLowerCase()]||Number(x));
  function criteria(raw,prior={}){
    const c={...prior};
    c.topic=labels.find(([re])=>re.test(raw))?.[1]||c.topic;
    if(/只看.*(?:原标签|精确|完全匹配)|exact tag/i.test(raw))c.exact=true;
    if(/方向相关|扩大范围|放宽行业|related projects/i.test(raw))c.exact=false;
    const states=[[/特拉华|德拉瓦|delaware/i,'Delaware'],[/加州|加利福尼亚|california/i,'California'],[/纽约|new york/i,'New York'],[/德州|texas/i,'Texas']];
    const state=states.find(([key])=>key.test(raw));
    if(state)c.region=state[1];
    if(/注册地不限|不限注册地|不限制注册地|any state/i.test(raw))c.region='';
    const school=/斯坦福|stanford/i.test(raw)?'Stanford':/麻省理工|\bMIT\b/i.test(raw)?'MIT':'';
    if(school){
      c.school=school;
      c.requireSchool=/只看|只要|必须|仅限|\bonly\b|\bmust\b/i.test(raw);
    }
    if(/不限院校|不限学校|院校不限|学校不限|取消院校|不看学校|any school/i.test(raw)){
      c.school='';c.requireSchool=false;
    }
    const months=raw.match(/([一两二三四五六\d]+|\b(?:one|two|three|four|five|six))\s*(?:个?月|(?:consecutive\s+)?months?)/i);
    const multiple=raw.match(/([一两二三四五六]|\d+(?:\.\d+)?)\s*(?:倍|×|x\b)/i);
    if(months&&count(months[1])>0)c.months=count(months[1]);
    if(multiple&&count(multiple[1])>0)c.factor=count(multiple[1]);
    else if(/\btripl(?:e|es|ed|ing)\b/i.test(raw))c.factor=3;
    if(/现金流|cash[ -]?flow/i.test(raw))c.cash=true;
    if(/(?:不看|不要求|取消)现金流|现金流不限/i.test(raw))c.cash=false;
    const limit=raw.match(/(?:每份|每股|单价|上限|per (?:slice|share|unit))\s*(?:最高|最多|不超过|上限|出价|价格|限价|改成|改为|调到|降到|提高到|为|是|up to|at most|of|:|≤|\s)*(?:USD\s*|\$)?(\d+(?:\.\d{1,2})?)(?![\d.]|[万千])/i)
      ||raw.match(/\$\s*(\d+(?:\.\d{1,2})?)\s*(?:per|\/)\s*(?:slice|share|unit)/i);
    if(limit&&Number(limit[1])>0)c.limit=Number(limit[1]);
    if(/不限价格|单价不限|价格不限|no price limit/i.test(raw))c.limit=null;
    return c;
  }

  // Public project rows currently have no attributable monthly operating cash
  // series or seller-authorized unit terms. Never substitute MRR, growth, a
  // valuation, a round allocation or an acquisition asking price for either.
  function projects(directory){
    if(!Array.isArray(directory?.projects)||!directory.projects.length)throw Error('Missing directory');
    const unique=new Map();
    for(const p of directory.projects){
      if(!p?.name||!p.domain||p.sample||p.demo||p.test||p.isDemo||/^(demo|sample|test)-/i.test(p.id||''))continue;
      unique.set(p.domain,p);
    }
    if(!unique.size)throw Error('Missing directory');
    return unique;
  }
  function assess(p,c){
      const description=p.description||'',category=p.category||'';
      const exact=category.toLowerCase()===c.topic?.toLowerCase();
      let reason;
      if(c.topic==='AI4Life'){
        const hit=life.find(([re])=>re.test(description));
        if(exact||(!c.exact&&hit))reason=hit?.slice(1)||[category,category];
      }else{
        const test=labels.find(([,value])=>value===c.topic);
        if(exact||(!c.exact&&test?.[0].test(category+' '+description)))reason=[description||category,description||category];
      }
      // Recheck the identity on every new snapshot before joining a filing.
      const ref=evidence.get(p.domain);
      const doc=ref&&p.founder?.split(/,\s*/).includes(ref.founder)?ref:{};
      const region=!!c.region&&doc.jurisdiction===c.region;
      const school=!!c.school&&doc.school===c.school&&doc.alumni.every(name=>p.founder.includes(name));
      return {p,doc,reason,region,school,exact};
  }
  function match(directory,c){
    const unique=projects(directory),items=[];
    if(c.topic)for(const p of unique.values()){
      const item=assess(p,c);
      if(!item.reason||(c.region&&item.doc.jurisdiction&&!item.region)||(c.requireSchool&&!item.school))continue;
      items.push(item);
    }
    items.sort((a,b)=>Number(b.exact)-Number(a.exact)||Number(b.region)-Number(a.region)||
      Number(b.school)-Number(a.school)||Number(!!b.doc.filed)-Number(!!a.doc.filed)||
      (b.doc.filed||'').localeCompare(a.doc.filed||'')||a.p.name.localeCompare(b.p.name));
    return {items,c,total:unique.size,date:directory.lastCheck?.slice(0,10)};
  }
  // Only inspect company records after screening the directory. The query,
  // investment limit and school preference never leave this browser.
  async function inspect(result,signal) {
    const batch=result.items.slice(0,12);
    let cursor=0;
    async function check(){
      while(cursor<batch.length&&!signal.aborted){
        const item=batch[cursor++];
        try {
          const res=await fetch('/api/discovery/'+encodeURIComponent(item.p.domain),{cache:'no-store',signal});
          if(!res.ok)throw Error('Missing profile');
          const d=await res.json();
          if(d.project?.domain!==item.p.domain||!Array.isArray(d.operating)||!Array.isArray(d.rounds))throw Error('Unexpected profile');
          // Operating records currently expose renewal, concentration and margin.
          // Do not interpret these or the MRR history as net operating cash flow.
          // A financing round does not by itself give a price per saleable unit.
          item.checked=true;
          item.needsReview=d.rounds.length>0||d.operating.some(x=>!['renewal','concentration','margin'].includes(x.kind));
        } catch {
          item.checked=false;
        }
      }
    }
    await Promise.all(Array.from({length:Math.min(4,batch.length)},check));
    return result;
  }
  const esc=v=>String(v??'').replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
  const dollars=n=>'$'+Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const place=(state,zh)=>zh?({Delaware:'特拉华州',California:'加州',Texas:'得州','New York':'纽约州'})[state]||state:state;
  const campus=(c,zh)=>zh?({Stanford:'斯坦福',MIT:'麻省理工'})[c.school]:c.school;
  const action=(id,label)=>'<button type="button" data-action="'+id+'">'+esc(label)+'</button>';
  function controls(zh){
    return '<div class="mf-actions">'+action('candidates',zh?'返回匹配名单':'Back to matches')+'</div>';
  }
  function shortlist(result){
    const {items,c}=result;
    // An unknown registered office cannot satisfy an explicit location.
    return items.filter(x=>(!c.region||x.region)&&(!c.requireSchool||x.school));
  }
  function pool(directory,c,minimumMRR){
    const result=match(directory,c);
    if(minimumMRR)result.items=result.items.filter(({p})=>Number.isFinite(p.mrr)&&/MRR/i.test(p.metric_basis||'')&&p.mrr>=minimumMRR);
    return result;
  }
  function nextCandidate(items,domain,visited){
    const start=items.findIndex(x=>x.p.domain===domain)+1;
    const skip=new Set([...(visited||[]),domain]);
    return [...items.slice(start),...items.slice(0,start)].find(x=>!skip.has(x.p.domain));
  }
  function render(result,zh,inventory,withSellers=false){
    const {c}=result;
    const items=shortlist(result);
    const t=(a,b)=>zh?a:b;
    if(!c.topic)return '<strong>'+t('你想匹配哪类公司？','What kind of company are you looking for?')+'</strong>';
    if(!items.length&&withSellers)return '';
    if(!items.length)return '<strong>'+t('暂时没有能确认符合这些条件的公司。','No verified candidates for these criteria yet.')+'</strong>';
    const headline=[t(items.length+' 家候选',items.length+' '+(items.length===1?'candidate':'candidates')),c.topic,place(c.region,zh)].filter(Boolean).join(' · ');
    const availability=inventory===null?t('暂时无法读取报价','Quotes unavailable'):
      t('暂无卖方报价','No verified seller quotes');
    const gap=[c.cash&&(c.factor&&c.months?t('现金流连续'+c.months+'个月达上月'+c.factor+'倍',c.factor+'× monthly cash flow for '+c.months+' months'):t('经营现金流','Cash flow')),
       c.limit&&t('每份≤','Unit price ≤ ')+dollars(c.limit)].filter(Boolean);
    function row({p,region,school,reason},index){
      const details=[];
      const why=reason?.[zh?0:1]||p.category||'';
      if(why)details.push(why.length>66?why.slice(0,65)+'…':why);
      if(region)details.push(t(place(c.region,zh)+'注册',c.region+' incorporation'));
      if(c.school)details.push(school?t(campus(c,zh)+'背景',c.school+' background'):t('院校待核实','School unverified'));
      return '<button class="mp-result" type="button" data-focus="'+esc(p.domain)+'">'+
        '<span class="mp-order">'+String(index+1).padStart(2,'0')+'</span><span><b class="mp-name">'+esc(p.name)+'</b>'+
        '<small>'+esc(details.join(' · '))+'</small></span></button>';
    }
    if(withSellers)return '<details class="mp-leads" open><summary>'+t(items.length+' 家符合部分条件的公司',items.length+' partial '+(items.length===1?'match':'matches'))+'</summary>'+
      items.slice(0,3).map(row).join('')+
      (items.length>3?'<details class="mp-more"><summary>'+t('更多公司','More companies')+'</summary>'+items.slice(3).map((x,i)=>row(x,i+3)).join('')+'</details>':'')+'</details>';
    return '<div class="mp-head"><strong>'+esc(headline)+'</strong><small>'+availability+'</small></div>'+
      items.slice(0,3).map(row).join('')+
      (items.length>3?'<details class="mp-more"><summary>'+t('更多候选','More candidates')+'</summary>'+items.slice(3).map((x,i)=>row(x,i+3)).join('')+'</details>':'')+
      (gap.length?'<div class="mp-foot">'+esc(t('待核实　','Unverified · ')+gap.join(' · '))+'</div>':'');
  }

  // Company names resolve against the whole directory, not just the shortlist.
  // Keep the user's filters separate: "Gojiberry AI" is a name, not a new sector.
  const clean=value=>value.normalize('NFKC').toLowerCase().replace(/^https?:\/\/(?:www\.)?/,'').replace(/[\s.,!?，。！？、:："'“”‘’/]+$/gu,'').trim();
  function lookup(directory,raw){
    const query=clean(raw).replace(/^(?:请|帮我|再|也|能否|我想)?(?:分析一下|分析|查一下|看看|看一下|换成|换到|只看|查查|研究一下|介绍一下|那|换一家|tell me about |look at |check |analy[sz]e )\s*/i,'');
    const names=[],domains=[];
    for(const p of projects(directory).values()){
      const domain=clean(p.domain),name=clean(p.name);
      for(const key of new Set([domain,name])){
        if(!key||!query.startsWith(key))continue;
        const tail=query.slice(key.length);
        if(tail&&(key.length<3||
          !/^[\s,，:：]*((?:的|呢|有没有|怎么样|如何|符合|能买吗|撮合|能买|卖方|卖家|在售|创始人|现金流|注册|价格|每份|融资|估值|收入|还能|值不值|为什么|是|是否|能否|做什么)|(?:cash flow|founders?|price|shares?|revenue|status|valuation|is |does |what |how |can |why |in |with |at |per )\b)/i.test(tail)))continue;
        (key===domain?domains:names).push({p,tail:tail.trim(),length:key.length});
      }
    }
    const hits=domains.length?domains:names;
    const longest=Math.max(...hits.map(h=>h.length));
    return hits.filter(h=>h.length===longest);
  }
  function similar(directory,p,c){
    const text=p.description||'';
    const sector=life.some(([re])=>re.test(text))?'AI4Life':
      labels.find(([re,key])=>key!=='AI'&&re.test(text))?.[1];
    const next={...c,topic:sector||'AI',exact:false};
    const result=match(directory,next);
    // Broad catalog categories alone ("AI products") do not establish similarity.
    const words=s=>new Set((s.toLowerCase().match(/[a-z]{4,}/g)||[]).filter(w=>
      !/^(?:that|from|helps?|your|this|their|with|using|they|have|powered|platform|users|companies|product|more|into|tools?|data|better|team|than|only|just|time|work|based|business|tasks|other|simple|create|build|through|makes?|people|about|learn|first|provides?|every|will|across|without|software|automate|automatically|solution|technology|easily|real|using)$/.test(w)));
    const tokens=words(text);
    result.items=result.items.filter(x=>x.p.domain!==p.domain).map(x=>{
      const other=words(x.p.description||'');
      const overlap=[...tokens].filter(w=>other.has(w)).length;
      return {...x,overlap};
    }).filter(x=>sector==='AI4Life'||x.overlap>=(sector?1:2))
      .sort((a,b)=>Number(b.region)-Number(a.region)||Number(b.school)-Number(a.school)||b.overlap-a.overlap);
    result.similarTo=p.name;
    return result;
  }
  function question(raw){
    if(!raw||/^(?:呢|怎么样|如何|的情况|符合吗|是否符合|还缺什么|符合哪些条件|overview)[？?。]?$/i.test(raw))return 'overview';
    if(/创始|斯坦福|院校|学校|大学|学历|团队|founders?|education|stanford|alumni|team\b/i.test(raw))return 'school';
    if(/注册|特拉华|设立|delaware|incorporat|registered/i.test(raw))return 'region';
    if(/现金流|回款|翻倍|倍|cash\s*flow|month.?over.?month/i.test(raw))return 'cash';
    if(/每份|每股|单价|股份|股权|报价|在售|卖方|卖家|撮合|有货|能买|买到|能否买|可以买|能买吗|价格|出价|份额|多少钱|美元|[＄$]|price|ask(?:ing)? price|\bbuy\b|for sale|shares?|units?|available/i.test(raw))return 'price';
    if(/月订阅收入|mrr/i.test(raw))return 'metrics';
    if(/产品|业务|行业|做什么|做啥|干什么|生命科学|主营|ai4life|what (does|do)|product|business/i.test(raw))return 'product';
    if(/值得|匹配|适合|判断|不符合|结论|条件|为什么|why|fit|match/i.test(raw))return 'verdict';
    return 'unknown';
  }
  function refine(raw,c){
    if(!raw)return c;
    // A question about a three-month statement must not overwrite a two-month target.
    if(/每份\s*\$?\s*\d|每股\s*\$?\s*\d|\$\s*\d+(?:\.\d+)?\s*per (?:unit|share)|改为|改成|改到|换成|调到|提高到|降到|放宽|取消|不看|不限|不要求|不考虑|必须|只看|最高|最多|不超过|上限|at most|no price limit|any (school|state)|instead|change |raise |lower |only|must|up to/i.test(raw)){
      const next=criteria(raw,c);
      if(/(?:不考虑|不要求|不看|取消)(?:创始人)?(?:斯坦福|学校|院校|学历)/.test(raw)){next.school='';next.requireSchool=false}
      const amount=raw.match(/(?:单价|每份|每股|价格|出价|上限|price|limit|cap).{0,12}?(?:到|为|成|至|to)\s*\$?\s*(\d+(?:\.\d{1,2})?)(?![\d.万千])/i);
      if(amount&&Number(amount[1])>0)next.limit=Number(amount[1]);
      return Object.keys(next).some(key=>next[key]!==c[key])?next:c;
    }
    return c;
  }
  // The sale feed contains whole-business asks. A price on that feed can
  // never satisfy a per-unit mandate, even if the numeric values coincide.
  function ticket(p,filters,inventory){
    if(!Array.isArray(inventory))return {};
    const full=['buy','match'].includes(filters.mode)&&!filters.criteria?.limit;
    if(!full)return {};
    // Match identifiers only. Public names can belong to several businesses.
    const offers=inventory.filter(x=>!window.LokaSellerMatch?.isUnit(x)&&x.domain&&x.domain===p.domain&&Number.isFinite(x.asking)&&x.asking>0);
    const offer=offers.filter(x=>!filters.cap||x.asking<=filters.cap)
      .filter(x=>!filters.mrr||x.mrr>=filters.mrr)
      .sort((a,b)=>a.asking-b.asking)[0];
    return {offer,over:offers.length>0&&offers.every(x=>x.asking>filters.cap)&&!!filters.cap};
  }
  function listedView(c,zh,inventory,focus){
    const t=(cn,en)=>zh?cn:en;
    const cap=c.limit?dollars(c.limit):'';
    const title=!inventory?t('暂时无法读取在售挂牌','Listings unavailable'):
       t('暂无可撮合的份额报价','No verified unit offers');
    const message=!inventory?t('保留原条件，请稍后重试。','Your criteria are saved. Please retry.'):
      (inventory.length?t('现有 '+inventory.length+' 条整购挂牌，不提供每份单价。',inventory.length+' whole-business listings have no unit price.'):t('目前没有公开在售的挂牌。','There are no public listings right now.'))+
      (cap?t('已保留每份 '+cap+' 的买入上限。',' Your limit is '+cap+' per unit.'):'');
    return '<div class="mp-head"><strong>'+title+'</strong></div><div class="mf-answer">'+esc(message)+'</div>'+
      controls(zh);
  }
  // Only the seller inventory may produce a match. Directory hits are shown separately.
  function sellerResult(rule,eligible,inventory,zh){
    const t=(cn,en)=>zh?cn:en;
    const unit=rule.mode==='slice'||!!rule.criteria?.limit;
    const missing=!Array.isArray(inventory);
    const hasUnits=!missing&&inventory.some(x=>window.LokaSellerMatch.isUnit(x));
    const title=missing?t('暂时无法读取卖方挂牌','Sale listings unavailable'):
      eligible.length?t('找到 '+eligible.length+' 条符合条件的卖单',eligible.length+(eligible.length===1?' matching listing':' matching listings')):
      t('暂无符合条件的卖方','No matching sellers');
    const note=missing?t('本次未能核对报价。','Prices could not be checked.'):
      unit&&!hasUnits?t('平台目前只支持整家公司出售，暂时不能按份报价。','Sellers can list a whole business, but cannot yet quote a price per unit.'):
      !inventory.length?t('交易所目前没有公开在售的公司。','No businesses are currently listed for sale.'):
      !eligible.length?t('没有卖单满足全部必要条件。','No listing meets all required terms.'):'';
    const seller=x=>'<a class="ma-row" href="#sale-listing/'+encodeURIComponent(x.id)+'"><span><b>'+esc(x.name)+'</b><small>'+
      esc(unit?t(x.availableUnits+' 份可售',x.availableUnits+' units available'):x.sector)+'</small></span><span>'+
      esc(unit?dollars(x.unitPriceCents/100)+t(' / 份',' per unit'):dollars(x.asking))+
      '<small>'+t('查看卖单','View listing')+'</small></span></a>';
    return '<div class="ma-outcome"'+(missing?' data-failed':'')+'><div class="mp-head"><strong>'+esc(title)+'</strong></div>'+
      '<div class="ma-terms">'+esc(window.LokaMatchMemory.description(rule,zh))+'</div>'+
      (note?'<div class="ma-reason">'+esc(note)+'</div>':'')+
      eligible.slice(0,5).map(seller).join('')+
      (eligible.length>5?'<details class="mp-more"><summary>'+t('更多卖单','More listings')+'</summary>'+eligible.slice(5).map(seller).join('')+'</details>':'')+'</div>';
  }
  function companyView(item,c,zh,kind,filters={},inventory,more=false,matched=[]){
    const {p,doc,region,school,reason,checked}=item;
    const t=(cn,en)=>zh?cn:en;
    const title=esc(p.name);
    const unit=filters.mode==='slice'||!!c.limit;
    const cap=c.limit?dollars(c.limit):'';
    const pref=campus(c,zh);
    const {offer,over}=ticket(p,filters,inventory);
    const confirmed=matched.find(x=>x.domain===p.domain);
    const rows=[];
    const add=(id,status,label,body)=>rows.push({id,status,label,body});
    const topic=c.topic==='AI4Life'?t('生命科学 AI','AI for life sciences'):c.topic;
    const product=doc.product?.[zh?0:1]||(c.topic==='AI4Life'?reason?.[zh?0:1]:topic)||p.category;
    if(topic||kind==='product')add('product',topic?(reason?'yes':'pending'):'fact',t('业务方向','Industry'),
      topic&&!reason?t('未能确认属于'+topic,'Fit with '+topic+' unverified'):product||topic||t('行业待核实','Industry unverified'));
    if(c.region||kind==='region'){
      const actual=place(doc.jurisdiction,zh),want=place(c.region,zh);
      add('region',actual&&want?(region?'yes':'no'):actual?'fact':'pending',t('注册地','Incorporation'),
        actual?(want&&!region?t(actual+'，要求为'+want,actual+' · requested '+want):actual):
          doc.terms?t('注册信息不一致','Conflicting registration details'):
          want?t('未确认在'+want+'注册','No verified incorporation in '+want):t('注册地待核实','State unverified'));
    }
    if(pref||kind==='school'){
      const known=school||(!pref&&doc.school&&doc.alumni?.every(name=>p.founder?.includes(name)));
      add('school',school?'yes':pref?'pending':'fact',t('创始人','Founders'),
        known?t('两位创始人均就读于斯坦福','Both founders attended Stanford'):
        pref?t('未核实'+pref+'背景'+(c.requireSchool?'':'（优先项）'),pref+' background unverified'+(c.requireSchool?'':' (preferred)')):
        p.founder||t('创始人待核实','Founders unverified'));
    }
    const months=c.months?t('连续 '+(c.months+1)+' 个月',''+(c.months+1)+' consecutive months of '):t('逐月','monthly ');
    const growth=c.factor&&c.months?t('连续 '+c.months+' 个月达到上月的 '+c.factor+' 倍',c.factor+'× month over month for '+c.months+' months'):c.factor?t('达到上月的 '+c.factor+' 倍',c.factor+'× the previous month'):t('现金流增长','cash flow growth');
    if(c.cash||kind==='cash')add('cash',confirmed&&c.cash?'yes':'pending',t('经营现金流','Cash flow'),
      confirmed&&c.cash?growth:
      t('缺少'+months+'数据'+(c.factor?'，无法确认'+growth:''),'Missing '+months+'cash flow'+(c.factor?' to confirm '+growth:'')));
    if(filters.mrr||kind==='metrics'){
      const known=Number.isFinite(p.mrr)&&/MRR/i.test(p.metric_basis||'')&&p.metric_date;
      add('mrr',known?(filters.mrr?p.mrr>=filters.mrr?'yes':'no':'fact'):'pending','MRR',
        (known?dollars(p.mrr)+' · '+p.metric_date:t('未核实','Unverified'))+
        (filters.mrr?t('，最低要求 ',' · minimum ')+dollars(filters.mrr):''));
    }
    const priceText=unit?(cap?t('你的上限为每份 '+cap+'，可售数量和单价待确认','Your limit is '+cap+' per unit. Quantity and price unconfirmed.'):
      t('未确认卖方可售数量和单价','No verified units or unit price')):
      offer?t('卖方要价 ','Asking price ')+dollars(offer.asking):
      (over?t('挂牌价高于预算','Asking price exceeds budget'):t('未确认整家公司在售','No confirmed business listing'))+
      (filters.cap?t('，预算上限 ',' · budget ')+dollars(filters.cap):'');
    const noFeed=inventory===null;
    add('price',confirmed||offer?'yes':over?'no':'pending',unit?t('可售份额','Units for sale'):t('整购报价','Business price'),
      noFeed?t('暂时无法获取卖方报价','Seller quotes unavailable'):confirmed&&unit?dollars(confirmed.unitPriceCents/100)+t(' / 份',' per unit'):priceText);
    const n=status=>rows.filter(r=>r.status===status).length;
    const summary=[t(n('yes')+' 项符合',n('yes')+' met'),n('no')?t(n('no')+' 项不符合',n('no')+' unmet'):'',n('pending')?t(n('pending')+' 项待核实',n('pending')+' unverified'):''].filter(Boolean).join(' · ');
    const status=noFeed?t('挂牌暂不可用','Listings unavailable'):
      confirmed?t('有符合条件的卖单','Matching listing'):n('no')?t('不符合条件','Outside your criteria'):!offer?t('暂无卖方报价','No verified seller quote'):
      n('pending')?t('有挂牌，条件待核实','Listed · Checks pending'):t('有可询价的卖方','Seller available');
    const statuses={yes:t('符合','Met'),no:t('不符合','Unmet'),pending:t('待核实','Unverified'),fact:t('已知','Known')};
    // Keep the seller's side of the match first.
    rows.unshift(rows.pop());
    const rowHTML=rows.map(r=>'<div class="mf-row mf-'+r.status+'" data-rule="'+r.id+'"><span class="mf-status">'+statuses[r.status]+'</span><div><b>'+r.label+'</b><span>'+esc(r.body)+'</span></div></div>').join('');
    const row=id=>rows.find(r=>r.id===id)?.body;
    const detail=row(kind==='metrics'?'mrr':kind);
    const intro=kind==='price'&&cap&&!noFeed?t('你的上限是每份 '+cap+'。尚未找到卖方确认可售的份额和报价。','Your limit is '+cap+' per unit. No seller has confirmed available units and a price.'):detail;

    const standalone=filters.mode==='round'||!c.topic&&!c.region&&!c.school&&!c.cash&&!c.limit&&!filters.cap&&!filters.mrr&&!filters.unlimited&&!filters.whole&&!unit;
    const choices=standalone?
      '<div class="mf-actions">'+action('units',t('按份买入','Buy units'))+action('whole',t('收购整家公司','Buy the business'))+'</div>':
      '<div class="mf-actions mf-follow">'+
      (c.topic?action('candidates',t('返回匹配名单','Back to matches')):action('similar',t('匹配同类公司','Find similar companies')))+'</div>';
    return '<section class="mf-company" data-domain="'+esc(p.domain)+'"><div class="mp-head"><strong>'+title+'</strong><small>'+(standalone?'':status)+'</small></div>'+
      (!checked?'<div class="mf-warning">'+t('暂时无法读取项目详情，保留已有买入条件。','Profile unavailable. Your criteria are saved.')+'</div>':'')+
      (standalone||intro?'<div class="mf-answer">'+esc(intro||t('你想按份买入，还是收购整家公司？','Buy units or acquire the whole business?'))+'</div>':'')+
      (!standalone?'<div class="mf-count">'+summary+'</div>':'')+
      (!standalone&&detail?'<details class="mf-review"><summary>'+t('查看全部条件','All criteria')+'</summary>':'')+
      (!standalone?'<div class="mf-rules">'+rowHTML+'</div>':'')+(!standalone&&detail?'</details>':'')+
      choices+'</section>';
  }
  window.LokaProjects={criteria,match,inspect,render,lookup,assess,similar,question,refine,companyView,listedView,controls,ticket,shortlist,pool,nextCandidate,sellerResult};
})();
