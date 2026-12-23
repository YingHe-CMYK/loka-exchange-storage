const sections={
 'Discover':{'directory':'Directory','recent':'Recently added','category':'Categories','country':'Countries','tech':'Technology','channels':'Acquisition channels','special-category':'Business models','stats':'Market statistics','compete':'Compare companies','championship':'Country rankings','loc':'Revenue per line of code','domain-rating':'Domain ratings','revenue-forest':'Revenue forest','revenue-galaxy':'Revenue galaxy','onlymrr':'Revenue cards'},
 'Marketplace':{'acquire':'Businesses for sale','dashboard':'Founder dashboard','saved':'Saved companies','chat':'Deal conversations','legal-docs':'Agreement templates','fees':'Fee calculator','feed':'Founder updates','cofounders':'Find co-founders','tinder-cofounders':'Co-founder shortlist','tinder-mrr':'Company shortlist','game':'Revenue challenge'},
 'Resources':{'newsletter':'Newsletter & alerts','affiliate':'Referral program','compare':'Compare transaction routes','micro-saas-examples':'Business examples','micro-saas-ideas':'Explore ideas','about':'About Loka','faq':'Frequently asked questions','privacy':'Privacy','terms':'Terms','dashboard-dev':'API console','mcp':'MCP tools'}
};
const titles=Object.assign({},...Object.values(sections)), navTo=k=>{location.hash=k}, link=(k,label)=>'<a class="pill" href="#'+esc(k)+'">'+esc(label)+'</a>', ids=()=>rows().map((_,i)=>i);
const people=['Maya Ellis','Noah Reed','Eli Sun','Amara Ray','Theo West','Mika Rao'],countries=['US','UK','Canada'],stacks=['Python','TypeScript','Go'],channels=['Direct sales','Organic search','Partner network'];
function meta(i){return {founder:people[i]||(obj('startupHandles')[i]?'@'+obj('startupHandles')[i]:'Founder'),country:countries[i%3],tech:stacks[i%3],channels:channels[i%3],category:rows()[i][1],model:i%2?'Usage based':'Subscription',life:rows()[i][3]*(10+i%5)}}
function prefs(){return get('profile')[0]||{}}
function patch(k,v){save('profile',[{...prefs(),[k]:v}])}
function obj(k){return get(k)[0]||{}}
function setObj(k,i,v){save(k,[{...obj(k),[i]:v}])}
function toggle(k,i){let a=get(k);save(k,a.includes(i)?a.filter(v=>v!==i):a.concat(i));render()}
function opts(){return ids().map(i=>'<option value="'+i+'">'+esc(rows()[i][0])+'</option>').join('')}
function company(i){return link('project/'+i,rows()[i][0])}
function group(keys){return '<div class="tiles">'+keys.map(([k,v])=>link(k,v)).join('')+'</div>'}
function shell(title,content){app.innerHTML=link('explore','All features')+'<h1 class="pageTitle">'+esc(title)+'</h1>'+content}
function panel(s){return '<div class="panel">'+s+'</div>'}
function directory(arr=ids(),field='category'){return arr.map(i=>panel('<div class="line"><div>'+logo(i)+company(i)+'</div><b>'+fmt(rows()[i][3])+' MRR</b></div><small>'+esc(meta(i)[field]??rows()[i][1])+'</small>')).join('')||panel('No matching companies.')}
function sale(i){let overrides=obj('sale');return i>=base.length&&Object.hasOwn(overrides,i)?overrides[i]:0}
const footer='<footer>Loka</footer>';
function latestUpdates(){return get('feed').reverse()}
function updateCard(u){
 const key=u.i+'|'+u.note,comments=obj('postReplies')[key]||[],liked=!!obj('postLikes')[key];
 return panel(link('founder/'+u.i,meta(u.i).founder)+' on '+company(u.i)+'<p>'+esc(u.note)+'</p><button class="post-like" data-key="'+esc(key)+'" aria-pressed="'+liked+'">Like · '+(liked?1:0)+'</button> <details><summary>Comments · '+comments.length+'</summary>'+comments.map(c=>'<p>'+esc(c)+'</p>').join('')+'<form class="post-reply" data-key="'+esc(key)+'"><input aria-label="Comment" name="reply" required maxlength="300"><button>Post comment</button></form></details>')
}
document.addEventListener('click',e=>{const b=e.target.closest('.post-like');if(b){setObj('postLikes',b.dataset.key,!obj('postLikes')[b.dataset.key]);b.setAttribute('aria-pressed',String(!!obj('postLikes')[b.dataset.key]));b.textContent='Like · '+Number(!!obj('postLikes')[b.dataset.key])}});
document.addEventListener('submit',e=>{if(e.target.matches('.post-reply')){e.preventDefault();let k=e.target.dataset.key;setObj('postReplies',k,(obj('postReplies')[k]||[]).concat(e.target.reply.value));render()}});
function homeBottom(){
 const list=(title,pairs)=>'<div><h3>'+title+'</h3>'+pairs.map(([k,v])=>link(k,v)).join('')+'</div>';
 return '<section><h2>The database of startup revenues</h2>'+link('add-startup','Add startup')+' <a href="/llms.txt">Read llms.txt</a></section><section><h2>Browse by category</h2>'+group([...new Set(rows().map(r=>r[1]))].map(c=>['category/'+encodeURIComponent(c),c]))+'</section><section class="home-foot">'+list('Navigation',Object.entries(sections.Discover).concat(Object.entries(sections.Marketplace)))+list('Resources',Object.entries(sections.Resources).filter(([k])=>!['dashboard-dev','mcp'].includes(k)))+'<div><h3>API</h3>'+link('dashboard-dev','Documentation')+'<a href="/api/v1/startups">List startups</a><a href="/api/v1/startups/gojiberry.ai">Get startup</a><a href="/llms.txt">llms.txt</a>'+link('mcp','MCP server')+'</div>'+list('More from Loka',[['mandate','Investor mandate'],['desk','Deal desk'],['settings','Theme & settings'],['explore','All features']])+'</section>'
}
const classic=render;
render=function(){let route=location.hash.slice(1),[key,id]=route.split('/'),i=Number(id)||0;
 if(!route||key==='desk'||key==='list'||key==='project'){classic();if(key==='project'&&rows()[i]){let m=meta(i);app.querySelector('footer').insertAdjacentHTML('beforebegin',panel('<div class="line">'+link('founder/'+i,m.founder)+'<div><button id="watch">'+(get('saved').includes(i)?'Unsave':'Save company')+'</button> <button id="share">Copy profile link</button></div></div><div class="tiles">'+link('chat/'+i,'Contact founder')+link('claim/'+i,'Claim / connect revenue')+(sale(i)?link('offer/'+i,'View acquisition · '+fmt(sale(i))):'')+'</div>'));watch.onclick=()=>toggle('saved',i);share.onclick=async()=>{try{await navigator.clipboard.writeText(location.href);share.textContent='Link copied'}catch{share.textContent=location.href}}}if(!route)app.querySelector('footer').insertAdjacentHTML('beforebegin',homeBottom());return}
 if(key==='explore'){shell('Explore Loka',Object.entries(sections).map(([h,v])=>'<section><h2>'+h+'</h2>'+group(Object.entries(v))+'</section>').join(''))}
 else if(key==='championship'){let by=new Map();for(let j of ids()){let country=meta(j).country;let members=by.get(country)||[];members.push(j);by.set(country,members)}let total=members=>members.reduce((sum,j)=>sum+meta(j).life,0);let ranked=[...by].sort((a,b)=>total(b[1])-total(a[1])||a[0].localeCompare(b[0]));shell('Country rankings',panel('Ranked by combined lifetime revenue.')+ranked.filter(([c])=>!id||c===id).map(([c,members])=>panel(link('championship/'+c,c)+' · '+fmt(total(members))+' lifetime revenue · '+members.length+' companies'+directory(members.sort((a,b)=>meta(b).life-meta(a).life)))).join(''))}
 else if(['directory','recent','category','country','championship','micro-saas-examples'].includes(key)){let f=({'special-category':'model',championship:'country'})[key]||key;let grouped=['category','country','tech','channels','model'].includes(f);let a=ids(),val=id?decodeURIComponent(id):'';if(key==='recent')a.reverse();if(grouped&&val)a=a.filter(i=>meta(i)[f]===val);shell(titles[key],(grouped?group([...new Set(ids().map(i=>meta(i)[f]))].map(v=>[key+'/'+encodeURIComponent(v),v+(key==='championship'?' · '+fmt(rows().reduce((s,r,i)=>s+(meta(i).country===v?r[3]:0),0)):'')])):'')+directory(a,grouped?f:'category'))}
 else if(key==='founder'){let m=meta(i);shell(m.founder,panel('Portfolio · '+esc(m.country))+directory(ids().filter(j=>meta(j).founder===m.founder)))}
 else if(key==='loc'||key==='domain-rating'){const detail=key==='loc'?'A ranking requires published revenue and a dated line count for the same product.':'A ranking requires a dated domain score from the rating provider.';shell(titles[key],panel('<h2>No verified rankings yet</h2><p>'+detail+'</p>'+link('directory','Browse companies')))}
 else if(key==='compete'){shell(titles[key],panel('<label>First company <select id="first">'+opts()+'</select></label> <label>Second company <select id="second">'+opts()+'</select></label><div id="comparison"></div>'));second.selectedIndex=1;function cmp(){comparison.innerHTML=[+first.value,+second.value].map(i=>panel(company(i)+'<p>MRR '+fmt(rows()[i][3])+' · Growth '+rows()[i][4]+'% · Open allocation '+fmt(remaining(i))+'</p>')).join('')}first.onchange=second.onchange=cmp;cmp()}
 else if(key==='saved'){shell(titles[key],directory(get('saved'))+'<section id="savedSales"></section>');const host=app.querySelector('#savedSales'),keys=get('savedSales');if(keys.length){roundApi('sales').then(({listings})=>{host.innerHTML='<h2>Saved sale listings</h2>'+keys.map(k=>{const id=k.slice(5),r=listings.find(x=>x.id===id);return panel((r?link('sale-listing/'+id,r.name):'Listing unavailable')+' <button data-bookmark="'+esc(k)+'">Remove</button>')}).join('');host.onclick=e=>{const k=e.target.closest('[data-bookmark]')?.dataset.bookmark;if(k){save('savedSales',get('savedSales').filter(v=>v!==k));render()}}}).catch(()=>{host.textContent='Unable to load saved sale listings.'})}}
 else if(key==='dashboard'){shell(titles[key],group([['list','Open financing round'],['desk','Manage allocations'],['saved','Watchlist']])+ids().map(i=>panel(company(i)+'<p>'+ (obj('claim')[i]?'Selected revenue source · '+esc(obj('claim')[i]):'Operating profile')+'</p>'+link('claim/'+i,'Claim & connect')+link('manage/'+i,'Manage sale')+link('chat/'+i,'Messages'))).join(''))}
 else if(key==='claim'||key==='manage'){let claim=key==='claim';shell((claim?'Claim ':'Manage sale · ')+rows()[i][0],panel('<form class="form" id="edit"><label>'+(claim?'Select revenue source<select name="v"><option>Stripe</option><option>Whop</option><option>RevenueCat</option><option>Paddle</option><option>Lemon Squeezy</option></select>':'Asking price in USD (0 removes listing)<input name="v" type="number" min="0" required value="'+sale(i)+'">')+'</label><button>Save changes</button></form>'));edit.onsubmit=e=>{e.preventDefault();if(!claim&&!sale(i)&&+edit.v.value>0)setObj('listedAt',i,Date.now());setObj(claim?'claim':'sale',i,claim?edit.v.value:+edit.v.value);navTo('dashboard')}}
 else if(key==='chat'){shell(titles[key],id===undefined?directoryChats():panel(company(i)+get('messages').filter(m=>m.i===i).map(m=>'<p><b>'+esc(m.role)+'</b> · '+esc(m.text)+'</p>').join('')+'<form class="form" id="msg"><label>Reply as<select name="role"><option>Investor</option><option>Founder</option></select></label><label>Message<textarea name="body" required></textarea></label><button>Post reply</button></form>'));if(id!==undefined)msg.onsubmit=e=>{e.preventDefault();addMessage(i,msg.role.value,msg.body.value);render()}}
 else if(key==='feed'){shell(titles[key],panel('<form class="form" id="posting"><label>Company<select name="firm">'+opts()+'</select></label><label>Operating update<textarea name="note" required></textarea></label><button>Post update</button></form>')+latestUpdates().map(updateCard).join(''));posting.onsubmit=e=>{e.preventDefault();save('feed',get('feed').concat({i:+posting.firm.value,note:posting.note.value}));render()}}
 else if(key==='cofounders'){shell(titles[key],ids().slice(0,3).map(i=>panel(link('founder/'+i,meta(i).founder)+'<p>Interested in a '+['commercial','technical','operations'][i]+' partner.</p>'+link('chat/'+i,'Introduce yourself'))).join(''))}
 else if(['game','tinder-mrr','tinder-cofounders'].includes(key)){let k=Number(prefs()[key]||0)%rows().length,j=(k+1)%rows().length;let game=key==='game';shell(titles[key],panel('<h2>'+(game?'Which company earns more MRR?':key==='tinder-mrr'?esc(rows()[k][0]):esc(meta(k).founder))+'</h2><p>'+esc(rows()[k][2])+'</p><button id="left">'+(game?esc(rows()[k][0]):'Skip')+'</button> <button id="right">'+(game?esc(rows()[j][0]):'Save & continue')+'</button><p id="answer"></p>'));function vote(n){if(game){answer.textContent=(rows()[n?j:k][3]===Math.max(rows()[k][3],rows()[j][3])?'Correct. ':'Try again next time. ')+rows()[k][0]+' '+fmt(rows()[k][3])+' / '+rows()[j][0]+' '+fmt(rows()[j][3]);left.disabled=right.disabled=true;answer.append(' ',Object.assign(document.createElement('button'),{textContent:'Next pair',onclick:next}))}else{if(n&&!get('saved').includes(k))save('saved',get('saved').concat(k));next()}}function next(){patch(key,k+1);render()}left.onclick=()=>vote(0);right.onclick=()=>vote(1)}
 else if(['newsletter','login','affiliate'].includes(key)){let ref=key==='affiliate';shell(titles[key],panel(ref?'<p>Your referral link</p><input id="refLink" readonly><button id="copyRef">Copy link</button><p>Referral visits: '+Number(prefs().visits||0)+'</p>':'<form class="form" id="pref"><label>'+(key==='login'?'Display name':'Alerts email')+'<input name="v" required type="'+(key==='login'?'text':'email')+'" value="'+esc(prefs()[key]||'')+'"></label><button>Save preference</button></form><small id="result"></small>'));if(ref){refLink.value=location.origin+'/?ref=loka-market';copyRef.onclick=()=>navigator.clipboard.writeText(refLink.value).then(()=>copyRef.textContent='Copied')}else pref.onsubmit=e=>{e.preventDefault();patch(key,pref.v.value);result.textContent='Saved.'}}
 else if(key==='legal-docs'){shell(titles[key],panel('<label>Sample document <select id="template"><option>NDA</option><option>LOI</option><option>Asset purchase agreement</option><option>Allocation confirmation</option></select></label><p id="preview"></p><button id="download">Download sample</button>'));let copy=['Confidentiality: identify parties, permitted use, disclosure scope, expiry and return of materials.','Letter of intent: identify parties, proposed price, assets, diligence and exclusivity period.','Asset purchase: list transferred assets, exclusions, consideration and handover acceptance.','Allocation confirmation: identify issuer, investor, security, agreed amount and settlement instructions.'];template.onchange=()=>preview.textContent=''+copy[template.selectedIndex];template.onchange();download.onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([preview.textContent]));a.download=template.value+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}}
 else if(key==='fees'){shell(titles[key],panel('<label>Deal size in USD <input type="number" min="0" id="fee" value="100000"></label><p id="calc"></p>'));fee.oninput=()=>calc.textContent='Estimated fee at 3%: '+fmt(Math.max(0,+fee.value)*.03)+' · Split equally. Financing fees are agreed per mandate.';fee.oninput()}
 else if(key==='dashboard-dev'||key==='mcp'){let m=key==='mcp';shell(titles[key],panel('<p>Query the market directory.</p><label>Operation <select id="op">'+(m?['initialize','tools/list','discover_startups','get_marketplace_snapshot','list_startups','get_startup','render_startups']:['/api/v1/startups','/api/v1/startups/gojiberry.ai','/api/ai','/api/ai/discovery','/llms.txt']).map(x=>'<option>'+x+'</option>').join('')+'</select></label> <button id="run">Run request</button><pre id="output"></pre>'));run.onclick=async()=>{let v=op.value;try{let method=['initialize','tools/list'].includes(v)?v:'tools/call';let res=await fetch(m?'/api/mcp':v,m?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params:{name:v,arguments:{slug:'gojiberry.ai',slugs:['gojiberry.ai']}}})}:{});output.textContent=await res.text()}catch{output.textContent='Request unavailable.'}}}
 else{let copy={about:'Loka matches priced Agent rounds with investors.',faq:'How do I participate? Open a financing round, enter an amount, then review allocation and receipt in the deal desk.',terms:'Allocation requests and messages are expressions of interest. The parties agree final terms in their transaction documents.',privacy:'Workspace preferences and saved companies use browser storage.',compare:'Financing sends new capital to the issuer. An acquisition pays an existing owner for agreed business assets.','micro-saas-ideas':'Explore customer support, sales outreach or developer tooling. Select a category to study operating profiles.'};shell(titles[key]||'Explore Loka',panel(esc(copy[key]||'Choose an available feature.'))+group([['category','Browse categories'],['acquire','Acquisition market'],['desk','Allocation desk']]))}
 app.insertAdjacentHTML('beforeend',footer);window.scrollTo(0,0)
}
function directoryChats(){return ids().map(i=>panel(link('chat/'+i,rows()[i][0])+' · '+get('messages').filter(m=>m.i===i).length+' messages')).join('')}
function addMessage(i,role,text){save('messages',get('messages').concat({i,role,text}))}
if(new URLSearchParams(location.search).get('ref')==='loka-market'&&!sessionStorage.lokaReferral){patch('visits',Number(prefs().visits||0)+1);sessionStorage.lokaReferral='1'}
render();
Object.assign(sections.Resources,{'reference':'TrustMRR reference map','dashboard-dev':'API console','alerts':'Round alerts','settings':'Workspace settings','chat-pin':'Pinned note','evidence':'Evidence room'});Object.assign(titles,sections.Resources);
const standardView=render;
render=function(){let [k,arg]=location.hash.slice(1).split('/');if(['revenue-forest','revenue-galaxy'].includes(k)){let sky=k==='revenue-galaxy';shell(titles[k],'<p>Each '+(sky?'planet':'tree')+' represents one company. Size follows monthly recurring revenue.</p><div class="scene '+(sky?'sky':'wood')+'">'+ids().map((i)=>'<a href="#project/'+i+'" class="glyph"><span style="font-size:'+Math.round(18+Math.sqrt(rows()[i][3]/Math.max(...rows().map(r=>r[3])))*42)+'px">'+(sky?'●':'♠')+'</span>'+esc(rows()[i][0])+'</a>').join('')+'</div>')}
else if(k==='evidence'){
 const index=arg===undefined?null:(/^\d+$/.test(arg)?Number(arg):null);
 if(index===null||!rows()[index]){
  shell('Evidence room',panel(link('directory','Find a public company')+'<p>Open a company profile to review its dated disclosures and source links.</p>')+
   (arg===undefined?group(ids().map(j=>['evidence/'+j,rows()[j][0]])):panel('Workspace company unavailable.')));
 }else{
  const report=obj('revenueReports')[index];
  shell('Evidence room',panel(company(index)+(report?'<h2>Imported monthly summary</h2><p>Source: founder-imported CSV in this browser workspace.</p><dl>'+[['Reporting month',report.period],['Provider named in the import',report.provider],['Revenue',fmt(report.revenue)],['Monthly recurring revenue',fmt(report.mrr)]].map(([label,value])=>'<div class="source-row"><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>':'<p>No operating evidence has been imported for this company in this workspace.</p>'))+link('directory','Browse public company disclosures'));
 }
}
else if(k==='alerts'){shell('Round alerts',panel('<form class="form" id="alertform"><label>Sector<select name="sector">'+[...new Set(rows().map(r=>r[1]))].map(v=>'<option>'+esc(v)+'</option>').join('')+'</select></label><label>Minimum open allocation (USD)<input type="number" name="amount" min="0" required value="0"></label><button>Save alert</button></form>')+(prefs().alert?panel('<h2>Matching rounds</h2>'+directory(ids().filter(i=>remaining(i)>0&&remaining(i)>=prefs().alert.amount&&rows()[i][1]===prefs().alert.sector))):''));alertform.onsubmit=e=>{e.preventDefault();patch('alert',{sector:alertform.sector.value,amount:+alertform.amount.value});render()}}
else if(k==='chat-pin'){shell(titles[k],panel('<form class="form" id="pinForm"><label>Workspace note<textarea name="note" required>'+esc(prefs().pin||'')+'</textarea></label><button>Pin note</button></form>'));pinForm.onsubmit=e=>{e.preventDefault();patch('pin',pinForm.note.value);navTo('chat')}}
else if(k==='settings'){shell(titles[k],panel('Profile · '+esc(prefs().login||'Guest')+'<p>'+link('alerts','Manage alerts')+'</p><button id="theme">Toggle contrast</button>'));theme.onclick=()=>{patch('contrast',!prefs().contrast);render()}}
else if(k==='reference'){shell(titles[k],'<p>Original public entry points used for the feature inventory. These links open TrustMRR.</p>'+groupExternal())}
else{standardView();if(k==='project'){let i=Number(arg);if(rows()[i])app.insertAdjacentHTML('beforeend',link('evidence/'+i,'Open evidence room'))}if(k==='chat'&&prefs().pin)app.insertAdjacentHTML('afterbegin',panel('Pinned · '+esc(prefs().pin)));document.body.classList.toggle('contrast',!!prefs().contrast);return}
document.body.classList.toggle('contrast',!!prefs().contrast);app.insertAdjacentHTML('beforeend',footer);window.scrollTo(0,0)
};
function groupExternal(){return '<div class="tiles">'+referenceRoutes.map(([title,path])=>'<a class="pill" rel="noopener" target="_blank" href="https://trustmrr.com'+encodeURI(path)+'">'+esc(title)+'</a>').join('')+'</div>'}
const referenceRoutes=[["/", "/"], ["/about", "/about"], ["/acquire", "/acquire"], ["/login", "/login"], ["/affiliate", "/affiliate"], ["/category/ai", "/category/ai"], ["/category", "/category"], ["/championship", "/championship"], ["/channels/affiliate", "/channels/affiliate"], ["/channels", "/channels"], ["/chat/pin/login", "/chat/pin/login"], ["/chat/pin", "/chat/pin"], ["/chat", "/chat"], ["/cofounders", "/cofounders"], ["/compare/trustmrr-vs-acquire", "/compare/trustmrr-vs-acquire"], ["/compare/trustmrr-vs-empire-flippers", "/compare/trustmrr-vs-empire-flippers"], ["/compare/trustmrr-vs-flippa", "/compare/trustmrr-vs-flippa"], ["/compare/trustmrr-vs-microns", "/compare/trustmrr-vs-microns"], ["/compare", "/compare"], ["/compete/ai-designer-vs-omakase-design-57170", "/compete/ai-designer-vs-omakase-design-57170"], ["/compete", "/compete"], ["/country/AE/page/2", "/country/AE/page/2"], ["/country/US", "/country/US"], ["/login", "/login"], ["/dashboard", "/dashboard"], ["/docs/api/get-startup", "/docs/api/get-startup"], ["/docs/api/list-startups", "/docs/api/list-startups"], ["/docs/api", "/docs/api"], ["/domain-rating", "/domain-rating"], ["/faq", "/faq"], ["/feed", "/feed"], ["/fees", "/fees"], ["/founder/marclou", "/founder/marclou"], ["/game", "/game"], ["/legal-docs", "/legal-docs"], ["/llms.txt", "/llms.txt"], ["/loc", "/loc"], ["/login", "/login"], ["/mcp", "/mcp"], ["/micro-saas-examples", "/micro-saas-examples"], ["/micro-saas-ideas", "/micro-saas-ideas"], ["/newsletter/a-0-b2b-ai-startup-just-got-snapped-up-for-3-5k", "/newsletter/a-0-b2b-ai-startup-just-got-snapped-up-for-3-5k"], ["/newsletter", "/newsletter"], ["/onlymrr", "/onlymrr"], ["/privacy", "/privacy"], ["/recent", "/recent"], ["/revenue-forest", "/revenue-forest"], ["/revenue-galaxy", "/revenue-galaxy"], ["/search", "/search"], ["/special-category/advertising-platforms", "/special-category/advertising-platforms"], ["/special-category", "/special-category"], ["/startup/polifly", "/startup/polifly"], ["/startups/page/10", "/startups/page/10"], ["/startups", "/startups"], ["/stats", "/stats"], ["/tech/angular", "/tech/angular"], ["/tech", "/tech"], ["/terms", "/terms"], ["/tinder-cofounders", "/tinder-cofounders"], ["/tinder-mrr", "/tinder-mrr"], ["/why-sell-on-trustmrr", "/why-sell-on-trustmrr"]];
render();sections.Marketplace['closing']='Acquisition closing';sections.Marketplace['mandate']='Investor mandate';sections.Marketplace['partners']='Publish co-founder profile';
const expanded=render;
render=function(){let [k,arg]=location.hash.slice(1).split('/'),i=Number(arg)||0;
if(k==='closing'){let stages=['Inquiry','NDA signed','LOI accepted','Diligence complete','Agreement signed','Escrow funded','Assets transferred','Released'],items=get('messages').filter(m=>m.role==='Buyer'),firms=[...new Set(items.map(m=>m.i))];shell('Acquisition closing',firms.length?firms.map(i=>{let s=obj('closing')[i]||0;return panel(company(i)+'<p>'+stages[s]+'</p>'+link('legal-docs','View document outlines')+(s<7?' <button data-close="'+i+'">Record: '+stages[s+1]+'</button>':''))}).join(''):panel('Send an acquisition inquiry to start closing. '+link('acquire','View businesses for sale')));app.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{let i=Number(b.dataset.close);setObj('closing',i,Math.min(7,(obj('closing')[i]||0)+1));render()})}
else if(k==='mandate'){let m=prefs().mandate||{};shell('Investor mandate',panel('<form id="mand" class="form"><label>Preferred sector<select name="sector">'+[...new Set(rows().map(r=>r[1]))].map(x=>'<option '+(m.sector===x?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></label><label>Minimum ticket (USD)<input required type="number" min="1" name="min" value="'+(m.min||1000)+'"></label><label>Evidence needed before a meeting<textarea name="evidence">'+esc(m.evidence||'')+'</textarea></label><button>Confirm mandate</button></form>')+(m.sector?panel('<h2>Matching open rounds</h2>'+directory(ids().filter(i=>rows()[i][1]===m.sector&&remaining(i)>=m.min))):''));mand.onsubmit=e=>{e.preventDefault();patch('mandate',{sector:mand.sector.value,min:+mand.min.value,evidence:mand.evidence.value});render()}}
else if(k==='partners'){shell('Publish co-founder profile',panel('<form id="partner" class="form"><label>Company<select name="firm">'+opts()+'</select></label><label>Role you need<input name="role" required></label><button>Publish profile</button></form>'));partner.onsubmit=e=>{e.preventDefault();setObj('partner',partner.firm.value,partner.role.value);navTo('cofounders')}}
else{expanded();if(k==='cofounders'){app.insertAdjacentHTML('beforeend',link('partners','Publish profile')+Object.entries(obj('partner')).map(([j,role])=>panel(company(+j)+'<p>'+esc(role)+'</p>'+link('chat/'+j,'Introduce yourself'))).join(''))}if(k==='chat'&&arg)app.insertAdjacentHTML('beforeend',link('closing','Track acquisition closing'));return}
app.insertAdjacentHTML('beforeend',footer)
};render();

const beforeAddStartup=render;
render=function(){
 if(location.hash!=='#add-startup'){beforeAddStartup();return}
 shell('Add startup',panel('<form class="form" id="startupForm"><label>Startup name<input name="company" required maxlength="100"></label><label>Category<input name="sector" required maxlength="80"></label><label>What does your business do?<textarea name="description" required maxlength="350"></textarea></label><label>Monthly recurring revenue (USD)<input name="mrr" type="number" min="0" required></label><small>Founder-reported revenue</small><button class="primary">Create startup profile</button></form>'));
 const form=document.querySelector('#startupForm');form.onsubmit=e=>{e.preventDefault();const values=new FormData(form), startups=get('rounds');startups.push([values.get('company').trim(),values.get('sector').trim(),values.get('description').trim(),Number(values.get('mrr')),0,0,0]);save('rounds',startups);go(base.length+startups.length-1)};
};render();

function moneyOrDash(value){return Number.isFinite(value)?fmt(value):'—'}
function metric(label,value){return '<div><small>'+esc(label)+'</small><p><strong>'+esc(value)+'</strong></p></div>'}
function portfolioPage(i){
 const r=rows()[i], known=i<base.length, name=meta(i).founder;
 shell(name,panel('<div class="line"><b>Founder portfolio</b><button id="shareFounder">Copy profile link</button></div><div class="tiles">'+metric('Active startups','1')+metric('Lifetime revenue',moneyOrDash(known?meta(i).life:null))+metric('Combined MRR',fmt(r[3]))+'</div>')+
 '<h2>Companies</h2>'+panel(company(i)+' <small>'+esc(r[1])+'</small><p>'+esc(r[2])+'</p><div class="tiles">'+metric('Last 30 days',moneyOrDash(last30(i)))+metric('MRR',fmt(r[3]))+metric('Lifetime revenue',moneyOrDash(known?meta(i).life:null))+'</div>'+ (sale(i)?link('project/'+i,'For sale · '+fmt(sale(i))):'')+(remaining(i)>0?link('project/'+i,'View financing round'):'') )+footer);
 document.querySelector('#shareFounder').onclick=async e=>{let button=e.currentTarget;try{await navigator.clipboard.writeText(location.href);button.textContent='Link copied'}catch{button.textContent=location.href}};
}
function enrichProject(i){
 const r=rows()[i], known=i<base.length, m=meta(i), notes=latestUpdates().filter(u=>u.i===i);
 const section=app.querySelector('footer');
 section.insertAdjacentHTML('beforebegin','<section><h2>Revenue snapshot</h2>'+panel('<div class="tiles">'+metric('Revenue · last 30 days',moneyOrDash(last30(i)))+metric('Lifetime revenue',moneyOrDash(known?m.life:null))+metric('MRR growth',known?r[4]+'%':'—')+'</div><p>Revenue source · '+esc(obj('claim')[i]|| (known?'Operating profile':'Founder submission'))+'</p>')+'<h2>Startup insights</h2>'+panel('<p>'+esc(r[2])+'</p><div class="tiles">'+link('category/'+encodeURIComponent(r[1]),r[1])+'</div>')+(notes.length?'<h2>Founder updates</h2>'+notes.map(updateCard).join(''):'')+'<h2>More businesses for sale</h2>'+group(ids().filter(j=>j!==i&&sale(j)>0).map(j=>['project/'+j,rows()[j][0]+' · '+fmt(sale(j))]))+link('acquire','Browse marketplace')+'</section>');
}
function marketPage(){
 shell('Businesses for sale',panel('<div class="line">'+link('buyer-search/new','Find a business')+link('buyer-search','My searches')+link('revenue-check','Check a listing')+link('dashboard','Sell startup')+'</div>')+
   '<form id="marketFilters" class="form panel" hidden><label>Search businesses<input type="search" name="search" placeholder="Company, category or keyword"></label>'+
   '<div class="tiles"><label>Category<select name="sector"><option value="">All categories</option></select></label>'+
   '<label>Sort by<select name="order"><option value="price">Lowest asking price</option><option value="mrr">Highest MRR</option></select></label></div>'+
   '<details><summary>More filters</summary><div class="tiles"><label>Maximum asking price ($)<input name="budget" type="number" min="0" step="any"></label><label>Minimum MRR ($)<input name="mrr" type="number" min="0" step="any"></label><label><input type="checkbox" name="saved"> Saved only</label></div></details><button type="reset">Clear filters</button></form>'+
   '<div id="marketResults" aria-live="polite">Checking public listings…</div>'+footer);
 const form=document.querySelector('#marketFilters'),results=document.querySelector('#marketResults');
 let published=[];
 // Drafts and sample records exist only on this device. Never present them as seller offers.
 queueMicrotask(async()=>{
  if(!results.isConnected)return;
  try{
   const {listings}=await roundApi('sales');
   published=listings.filter(r=>r.active!==0&&r.active!==false);
   for(const sector of [...new Set(published.map(r=>r.sector))].sort())form.elements.sector.add(new Option(sector,sector));
   form.hidden=!published.length;form.style.display=published.length?'':'none';
   draw();
  }catch{results.innerHTML=panel('<p>Public listings are temporarily unavailable.</p><button data-retry>Retry</button>')}
 });
 function draw(){
  if(!published.length){results.innerHTML=panel('<h2>No businesses listed for sale</h2><p>Company profiles are available for research. Sellers can publish a listing from their dashboard.</p>'+link('new-projects','Explore companies'));return}
  const v=Object.fromEntries(new FormData(form)),saved=get('savedSales');
  const query=v.search.trim().toLowerCase();
  const matches=published.filter(r=>[r.name,r.sector,r.description].join(' ').toLowerCase().includes(query)&&
    (!v.sector||v.sector===r.sector)&&(!v.saved||saved.includes('sale:'+r.id))&&
    (!v.budget||r.asking<=+v.budget)&&(!v.mrr||r.mrr>=+v.mrr));
  matches.sort((a,b)=>(v.order==='price'?a.asking-b.asking:b.mrr-a.mrr)||a.name.localeCompare(b.name));
  results.innerHTML='<p>'+matches.length+' '+(matches.length===1?'business':'businesses')+' found</p>'+matches.map(r=>{
   const route='sale-listing/'+r.id,key='sale:'+r.id;
   return panel('<div class="line">'+link(route,r.name)+' <button data-save="'+esc(key)+'">'+(saved.includes(key)?'Unsave':'Save')+'</button></div><small>'+esc(r.sector)+'</small><p>'+esc(r.description)+'</p><div class="tiles">'+metric('Asking price',fmt(r.asking))+metric('Founder-reported MRR',moneyOrDash(r.mrr))+'</div>'+link(route,'Contact seller'))
  }).join('');
 }
 form.oninput=draw;form.onreset=()=>setTimeout(draw);form.onsubmit=e=>e.preventDefault();
 results.onclick=e=>{
  if(e.target.closest('[data-retry]'))return marketPage();
  const btn=e.target.closest('[data-save]');if(!btn)return;
  const key=btn.dataset.save,saved=get('savedSales');
  save('savedSales',saved.includes(key)?saved.filter(k=>k!==key):saved.concat(key));draw();
 };
}
const beforeSecondary=render;
render=function(){
 const [k,id]=location.hash.slice(1).split('/'),i=Number(id);
 if(k==='acquire'){marketPage();return}
 if(k==='offer'){
   const listing=obj('publicSale')[id];
   if(listing){location.replace('#sale-listing/'+listing);return}
   shell('Listing unavailable',panel('<p>This link has no public seller listing.</p>'+link('acquire','Businesses for sale')));return
 }
 if(k==='founder'&&rows()[i]){portfolioPage(i);return}
 beforeSecondary();
 if(k==='project'&&rows()[i])enrichProject(i);
};render();

function founderActions(i){return group([['project/'+i,'View startup'],['claim/'+i,'Revenue & claim'],['manage/'+i,'Sale listing'],['round/'+i,'Financing terms'],['applications/'+i,'Allocation requests']])}
function founderDesk(){
 const owned=ids().filter(i=>i>=base.length||obj('workspaceClaims')[i]);
 shell('Founder dashboard',group([['add-startup','Add startup'],['claim-picker','Claim existing startup'],['desk','Deal desk']])+'<h2>My startups</h2>'+(owned.map(i=>panel(company(i)+'<p>'+ (sale(i)?'For sale · '+fmt(sale(i)):'Off market')+' · '+fmt(remaining(i))+' open allocation · '+get('requests').filter(r=>r.i===i).length+' requests</p>'+founderActions(i))).join('')||panel('Add or claim a startup to manage its listing and financing here.'))+footer)
}
function pickStartup(title,destination){shell(title,ids().map(i=>panel(link(destination+'/'+i,rows()[i][0]))).join('')+link('add-startup','Create a startup')+footer)}
function revenueInput(i){
 const previous=obj('revenueReports')[i], sources=['Stripe','Whop','Paddle','RevenueCat','Other'];
 shell('Revenue & claim · '+rows()[i][0],panel('<p>Import a monthly USD summary into this browser workspace. Use three CSV columns: period (YYYY-MM), revenue, mrr.</p><a download="monthly-summary.csv" href="data:text/csv,period%2Crevenue%2Cmrr%0A2026-11%2C12000%2C10000">Download example CSV</a><form class="form" id="reportForm"><label>Payment provider<select name="provider">'+sources.map(x=>'<option '+(previous?.provider===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label><label>Monthly summary<input required name="file" type="file" accept=".csv,text/csv"></label><button>Import report & claim in workspace</button><p role="status"></p></form>')+(previous?panel('Latest imported period · '+esc(previous.period)+' · MRR '+fmt(previous.mrr)):'')+link('dashboard','Founder dashboard')+footer);
 const f=document.querySelector('#reportForm');f.onsubmit=async e=>{e.preventDefault();const status=f.querySelector('[role=status]');try{const text=await f.file.files[0].text(),[header,...lines]=text.trim().replace(/^\uFEFF/,'').split(/\r?\n/);if(header.trim().toLowerCase()!=='period,revenue,mrr'||!lines.length)throw Error();let periods=new Set(),parsed=lines.map(line=>{let [period,revenue,mrr,...extra]=line.trim().split(',');if(extra.length||!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||periods.has(period)||![revenue,mrr].every(v=>/^\d+(\.\d{1,2})?$/.test(v)&&Number.isSafeInteger(Math.round(Number(v)*100))))throw Error();periods.add(period);return {period,revenue:+revenue,mrr:+mrr}}).sort((a,b)=>a.period.localeCompare(b.period));const report={...parsed.at(-1),provider:f.provider.value};setObj('revenueReports',i,report);setObj('claim',i,report.provider+' · founder-imported CSV, '+report.period);setObj('workspaceClaims',i,true);navTo('dashboard')}catch{status.textContent='Check the column names, unique months and non-negative USD amounts.'}}
}
function sellerLogin(host,project,options={}){
 if(!['localhost','127.0.0.1'].includes(location.hostname)){
  host.innerHTML='<p>Sign in with a founder account to publish and manage listings.</p>';return
 }
 host.innerHTML='<h2>'+esc(options.label||'Seller sign-in')+'</h2><form class="form"><small>Local test account · Use test credentials only.</small><label>Email<input name="email" required type="email" autocomplete="username"></label><label>Password<input name="password" required type="password" autocomplete="current-password" minlength="8" maxlength="256"></label><div class="tiles"><button value="login">Sign in</button><button value="register">Create test account</button></div><p role="status"></p></form>';
 const f=host.querySelector('form');
 f.onsubmit=async e=>{
  e.preventDefault();
  if(f.dataset.busy)return;
  f.dataset.busy='1';
  try{
   const action=e.submitter?.value==='register'?'register':'login';
   const r=await fetch('/lab/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(f)))});
   if(!r.ok)throw Error((await r.json()).error||'Check your sign-in details.');
   // Keep the authenticated workspace separate from anonymous and other users’ drafts.
   if(project)sessionStorage.setItem('loka-sale-transfer',JSON.stringify({profile:project.slice(0,4),owner:f.elements.email.value.trim().toLowerCase()}));
   options.beforeReload?.(f.elements.email.value.trim().toLowerCase());
   location.replace(location.pathname+location.search+'#'+(options.after||'dashboard'));location.reload();
  }catch(err){host.querySelector('[role=status]').textContent=err.message;delete f.dataset.busy}
 }
}
function saleEditor(i){
 if(i<base.length){shell('Sample profile',panel('Sample profiles cannot be listed for sale.')+link('dashboard','Dashboard'));return}
 const r=rows()[i],old=obj('saleInfo')[i]||{},listing=obj('publicSale')[i];
 shell('Sell startup · '+r[0],panel('<div id="saleEdit"></div>')+link('dashboard','Founder dashboard')+footer);
 const host=app.querySelector('#saleEdit');
 if(workspacePrefix==='loka-market-'){sellerLogin(host,r);return}
 host.innerHTML='<form id="saleDetails" class="form"><label>Asking price (USD)<input required name="price" type="number" min="1" step="0.01" value="'+esc(sale(i)||'')+'"></label><label>Last 30 days profit margin (%)<input name="margin" type="number" step="any" max="100" required value="'+esc(old.margin??'')+'"></label><small>Your asking price, MRR and margin will be public. You decide which introductions to accept.</small><button data-publish-sale>'+(listing?'Update and publish listing':'Publish sale listing')+'</button><p role="status" data-sale-status></p></form>'+(listing?link('sale-listing/'+listing,'Manage listing and inquiries'):'');
 const form=host.querySelector('form'),btn=form.querySelector('button');
 form.onsubmit=async e=>{
  e.preventDefault();if(btn.disabled)return;btn.disabled=true;
  try{
   const key=obj('saleKey')[i]||crypto.randomUUID();
   setObj('saleKey',i,key);
   const out=await roundApi('sales/publish',{workspace_key:key,listing_id:listing,name:r[0],sector:r[1],description:r[2],mrr:r[3],asking:+form.price.value,margin:+form.margin.value});
   setObj('publicSale',i,out.id);setObj('sale',i,+form.price.value);setObj('saleInfo',i,{margin:+form.margin.value});navTo('sale-listing/'+out.id)
  }catch(err){form.querySelector('[data-sale-status]').textContent=err.message}finally{btn.disabled=false}
 }
}
async function sellerInbox(){
 const holder=document.createElement('section');holder.id='sellerInbox';app.querySelector('h1')?.after(holder);
 if(workspacePrefix==='loka-market-'){sellerLogin(holder);return}
 const transfer=sessionStorage.getItem('loka-sale-transfer');
 if(transfer){
   sessionStorage.removeItem('loka-sale-transfer');
   let profile;
   try{
    const pending=JSON.parse(transfer),state=await roundApi('account');
    if(!holder.isConnected)return;
    if(state.email?.toLowerCase()===pending.owner)profile=pending.profile
   }catch{holder.textContent='Sign in again to continue this draft.';return}
   const drafts=get('rounds');
   if(Array.isArray(profile)&&profile.length===4&&typeof profile[0]==='string'&&Number.isFinite(profile[3])){
     const i=base.length+drafts.length;
     drafts.push([...profile,0,0,0]);save('rounds',drafts);navTo('manage/'+i);return
   }
 }
 holder.innerHTML='<div class="line"><h2>Sale listings & inquiries</h2>'+link('account','Account')+'</div><div data-inbox>Loading listings…</div>';
 const inbox=holder.querySelector('[data-inbox]');
 const intro=document.createElement('section');intro.className='acq';intro.id='sellerIntros';holder.prepend(intro);
 queueMicrotask(()=>acquisitions.inbox(intro));
 try{
  const {listings}=await roundApi('sales/mine');
  if(!inbox.isConnected)return;
  inbox.innerHTML=listings.map(s=>panel('<div class="line"><strong>'+esc(s.name)+'</strong><small>'+(s.active?'Listed':'Withdrawn')+'</small></div><p>'+fmt(s.asking)+' · '+Number(s.inquiry_count)+(s.inquiry_count===1?' inquiry':' inquiries')+'</p>'+link('sale-listing/'+s.id,'Open inquiries'))).join('')||'<p>You have no sale listings.</p>';
  if(listings.length)for(const node of app.querySelectorAll('.panel')){
   if(node.textContent.startsWith('Add or claim a startup')){
    if(node.previousElementSibling?.textContent==='My startups')node.previousElementSibling.remove();
    node.remove()
   }
  }
 }catch(err){inbox.textContent=err.message}
}
function roundEditor(i){const r=rows()[i],committed=r[5]-remaining(i);shell('Financing terms · '+r[0],panel('<form class="form" id="termsForm"><label>Pre-money valuation (USD)<input required type="number" name="valuation" min="1" value="'+(r[6]||'')+'"></label><label>Total allocation for this round (USD)<input type="number" required name="allocation" min="'+Math.max(1,committed)+'" value="'+(r[5]||'')+'"></label><label>Monthly revenue share (%) · optional<input type="number" name="shareRate" min="0" max="100" step=".01" value="0"></label><small>Fixed at publication. Each monthly test batch distributes this percentage of receipts less refunds, in proportion to verified capital at batch close.</small><button>Publish financing round</button></form>')+link('dashboard','Founder dashboard')+footer);const f=document.querySelector('#termsForm');f.onsubmit=e=>{e.preventDefault();setObj('companyTerms',i,{valuation:+f.valuation.value,allocation:+f.allocation.value});go(i)}}
const beforeFounderRoutes=render;
render=function(){const [k,id]=location.hash.slice(1).split('/'),i=Number(id);
 if(k==='dashboard')return founderDesk();
 if(k==='claim-picker'||k==='sell-picker'||k==='list')return pickStartup(k==='claim-picker'?'Claim a startup':k==='list'?'Open a financing round':'Sell a startup',k==='claim-picker'?'claim':k==='list'?'round':'manage');
 if(rows()[i]&&k==='claim')return revenueInput(i);
 if(rows()[i]&&k==='manage')return saleEditor(i);
 if(rows()[i]&&k==='round')return roundEditor(i);
 if(rows()[i]&&k==='applications'){const req=get('requests');shell('Allocation requests · '+rows()[i][0],req.map((r,j)=>r.i===i?panel('<strong>'+fmt(r.amount)+'</strong> · '+esc(r.status)+'<p>'+esc(r.question||'')+'</p>'+(r.status==='Requested'?'<button onclick="advance('+j+')" '+(r.amount>remaining(i)?'disabled':'')+'>Confirm allocation</button>':r.status==='Allocated'?'<button onclick="advance('+j+')">Record receipt of funds</button>':'')): '').join('')||panel('No requests yet.'));app.insertAdjacentHTML('beforeend',founderActions(i)+footer);return}
 beforeFounderRoutes();
 if(k==='add-startup'){const f=document.querySelector('#startupForm');f.onsubmit=e=>{e.preventDefault();const v=new FormData(f),a=get('rounds');a.push([v.get('company').trim(),v.get('sector').trim(),v.get('description').trim(),+v.get('mrr'),0,0,0]);save('rounds',a);navTo('claim/'+(base.length+a.length-1))};f.insertAdjacentHTML('afterend',link('claim-picker','Claim an existing startup'))}
 if(k==='acquire'){const a=[...app.querySelectorAll('a')].find(a=>a.textContent==='Sell startup');if(a)a.href='#sell-picker'}
 if(k==='project'&&rows()[i]){const m=obj('saleInfo')[i];if(m&&sale(i))app.querySelector('h2')?.insertAdjacentHTML('afterend','<p>Founder-reported profit margin · '+esc(m.margin)+'%</p>');const report=obj('revenueReports')[i];if(report){const label=[...app.querySelectorAll('small')].find(x=>x.textContent==='Revenue · last 30 days');if(label){label.textContent='Monthly revenue · '+report.period;label.parentElement.querySelector('strong').textContent=fmt(report.revenue)}}app.querySelector('footer').insertAdjacentHTML('beforebegin',link('dashboard','Founder dashboard'))}
};render();

function formatProjectPage(i){
 const r=rows()[i], report=obj('revenueReports')[i], open=remaining(i)>0;
 const grid=app.querySelector('.grid'), operating=grid.firstElementChild, financing=grid.lastElementChild;
 const title=app.querySelector('section'), salePanel=grid.previousElementSibling;
 title.className='profile-title';
 title.insertAdjacentHTML('beforeend','<div class="profile-byline">'+link('founder/'+i,meta(i).founder)+(open?'<button type="button" id="jumpRequest">View financing terms ↓</button>':'')+'</div>');
 grid.classList.add('decision-grid');title.after(grid);
 operating.innerHTML='<h2>Operating record</h2><div class="lead-figure"><small>Monthly recurring revenue</small><strong>'+fmt(r[3])+'</strong></div><div class="figures">'+metric(report?'Revenue · '+report.period:'Revenue · last 30 days',moneyOrDash(report?.revenue??last30(i)))+metric('MRR growth',i<base.length?r[4]+'%':'—')+metric('Lifetime revenue',moneyOrDash(i<base.length?meta(i).life:null))+'</div><p class="provenance">Source · '+esc(obj('claim')[i]||(i<base.length?'Operating profile':'Founder submission'))+'</p>'+link('evidence/'+i,'Open evidence room');
 financing.classList.add('terms-board');
 if(open){const button=document.querySelector('#jumpRequest');button.onclick=()=>{financing.scrollIntoView({block:'start'});financing.querySelector('[name=amount]').focus({preventScroll:true})}}
 const snapshot=[...app.querySelectorAll('h2')].find(h=>h.textContent==='Revenue snapshot');if(snapshot){snapshot.nextElementSibling?.remove();snapshot.remove()}
 if(salePanel?.classList.contains('panel'))salePanel.classList.add('sale-summary');
}
function formatFounderForms(route,id){
 const title=app.querySelector('h1');
 if(!title)return;
 const back=app.querySelector(':scope > a[href="#explore"]');
 if(back){back.href='#dashboard';back.textContent='‹ Founder dashboard'}
 if(['claim-picker','sell-picker','list'].includes(route)){
   const choices=document.createElement('div');choices.className='startup-choices';title.after(choices);
   for(const card of app.querySelectorAll(':scope > .panel')){
     const anchor=card.querySelector('a'), row=rows()[Number(anchor.hash.split('/')[1])];
     anchor.setAttribute("aria-label",row[0]);
     anchor.insertAdjacentHTML('beforeend','<small>'+esc(row[1])+'</small>');
     choices.append(card)
   }
   return
 }
 if(route==='desk'||route==='applications'){
   const records=get('requests').filter(r=>route==='desk'||r.i===Number(id));
   const totals=['Requested','Allocated','Funded'].map(status=>records.filter(r=>r.status===status).reduce((sum,r)=>sum+r.amount,0));
   title.insertAdjacentHTML('afterend','<div class="desk-totals">'+['Pending requests','Confirmed allocation','Receipts recorded'].map((label,k)=>metric(label,fmt(totals[k]))).join('')+'</div>');
   if(route==='desk')title.insertAdjacentHTML('beforebegin',link('dashboard','Founder dashboard'));
   return
 }
 const form=app.querySelector('form');
 if(!form)return;
 const card=form.closest('.panel'), layout=document.createElement('div');
 layout.className='entry-layout';card.before(layout);layout.append(card);
 if(id!==undefined&&rows()[Number(id)]){
   const i=Number(id),r=rows()[i];
   title.textContent={claim:'Revenue & claim',round:'Financing terms',manage:'Sell startup'}[route]+' · '+r[0];
   layout.insertAdjacentHTML('beforeend','<aside class="entry-summary"><small>Company profile</small><h2>'+esc(r[0])+'</h2><p>'+esc(r[1])+'</p>'+metric('Monthly recurring revenue',fmt(r[3]))+(route==='round'?metric('Available allocation',fmt(remaining(i))):route==='manage'&&sale(i)?metric('Current asking price',fmt(sale(i))):'')+link('project/'+i,'View startup')+'</aside>')
 }else{layout.classList.add('single-form')}
}
const founderFlowView=render;
render=function(){
 const [route,id]=location.hash.slice(1).split('/');delete app.dataset.surface;
 founderFlowView();
 const forms=['add-startup','claim','claim-picker','manage','sell-picker','round','list','desk','applications'];
 if(forms.includes(route)){app.dataset.surface='forms';formatFounderForms(route,id);return}
 if(!['project','founder','acquire','dashboard'].includes(route))return;
 app.dataset.surface=route;
 if(route==='project'&&app.querySelector('.grid'))formatProjectPage(Number(id));
};render();

let roundSession,roundTimer;
async function roundApi(path,body){
 if(!roundSession)roundSession=fetch('/api/rounds/session',{method:'POST'}).then(r=>{if(!r.ok)throw Error('Unable to open this workspace.')}).catch(e=>{roundSession=null;throw e});
 await roundSession;
 const identity=['127.0.0.1','localhost'].includes(location.hostname)?{'X-Loka-Workspace':workspacePrefix}:{};
 const response=await fetch('/api/rounds/'+path,body===undefined?{cache:'no-store',headers:identity}:{method:'POST',headers:{...identity,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Please try again.');return data
}
async function salePage(id){
 shell('Sale listing','<section id="salePage">Loading listing…</section>');const host=app.querySelector('#salePage');
 try{const {item,inquiries}=await roundApi('sales/'+encodeURIComponent(id));
 host.innerHTML='<h2>'+esc(item.name)+'</h2><p>'+esc(item.sector)+' · '+esc(item.description)+'</p><div class="tiles">'+metric('Asking price',fmt(item.asking))+metric('Founder-reported MRR',fmt(item.mrr))+metric('Founder-reported margin',item.margin+'%')+'</div>'+
 (item.mine?'<h2>Buyer inquiries</h2>'+ (inquiries.map(n=>panel(esc(n.email)+'<p>'+esc(n.message)+'</p>')).join('')||'<p>No inquiries yet.</p>')+(item.active?'<button data-withdraw>Withdraw public listing</button>':'<p>Withdrawn</p>'):'<form class="form"><label>Contact email<input name="email" required type="email" maxlength="254"></label><label>Message for the seller<textarea name="message" required maxlength="2000"></textarea></label><small>This sends your email and message directly to the seller’s dashboard. For a private introduction, use <a href="#buyer-search/new">a private search</a>.</small><button>Share email and inquiry</button></form>')+'<p role="status"></p>';
 const form=host.querySelector('form'),withdraw=host.querySelector('[data-withdraw]'),status=host.querySelector('[role=status]');
 if(form)form.onsubmit=async e=>{
  e.preventDefault();const button=form.querySelector('button');if(button.disabled)return;button.disabled=true;
  try{await roundApi('sales/'+encodeURIComponent(id)+'/inquire',Object.fromEntries(new FormData(form)));status.textContent='Inquiry saved in the seller’s dashboard.';form.remove()}
  catch(err){button.disabled=false;status.textContent=err.message}
 };
 if(withdraw)withdraw.onclick=async()=>{
  withdraw.disabled=true;
  try{await roundApi('sales/'+encodeURIComponent(id)+'/withdraw',{});if(host.isConnected)salePage(id)}
  catch(err){withdraw.disabled=false;status.textContent=err.message}
 };
 host.insertAdjacentHTML('beforeend',item.mine?link('dashboard','My listings'):link('acquire','All listings'));
 }catch(err){host.textContent=err.message}
}
function roundMessage(node,error){node.textContent=error.message}
async function sharedRound(id,route){
 const host=document.createElement('section');host.className='shared-round';shell('Financing round','');app.append(host);app.dataset.surface='project';
 let previous='', previousPricing='';
 async function refresh(){
 try{const data=await roundApi(id);if(location.hash!==route||!host.isConnected)return;
 const snapshot=JSON.stringify(data);if(snapshot===previous)return;previous=snapshot;
 const {round:r,mine,requests}=data;
 const pricingVersion=JSON.stringify([r.id,r.mrr,r.valuation,r.share_bps,r.company_domain,r.is_owner,mine?.confirmed]);
 const retainedPricing=pricingVersion===previousPricing?host.querySelector('.round-pricing'):null;
 previousPricing=pricingVersion;
 app.querySelector('h1').textContent=r.name;
 host.innerHTML='<p>'+esc(r.description)+'</p><small>'+esc(r.sector)+'</small><div class="grid decision-grid">'+panel('<h2>Operating record</h2>'+metric('Monthly recurring revenue',fmt(r.mrr))+'<small>Founder-provided figures</small>')+'<div class="panel terms-board"><h2>Priced equity round</h2>'+metric('Founder’s asking price · pre-money',fmt(r.valuation))+metric('Available allocation',fmt(r.available))+
 (r.is_owner?'<label>Public project link<input style="width:100%" aria-label="Public project link" readonly id="publicRoundLink"></label><button class="primary" id="copyRoundLink">Copy project link</button>':mine?'<h2>Your allocation</h2><p>Requested '+fmt(mine.amount)+'</p><strong>'+ (mine.confirmed?'Allocated · '+fmt(mine.confirmed):'Pending founder review')+'</strong>':r.available?'<form class="form" id="sharedApply"><label>Requested amount (USD)<input type="number" name="amount" min="1" max="'+r.available+'" required></label><label>Question for the founder<input name="question" maxlength="300"></label><button class="primary">Request allocation</button></form>':'<p>This round is fully allocated.</p>')+'</div></div><p role="status"></p>'+
 (r.is_owner?'<h2>Allocation requests</h2>'+(requests.map(a=>panel('<strong>'+fmt(a.amount)+'</strong><p>'+esc(a.question)+'</p>'+(a.confirmed?'Allocated · '+fmt(a.confirmed):'<form class="form" data-confirm="'+a.id+'"><label>Allocate (USD)<input name="award" type="number" min="1" step="1" required max="'+Math.min(a.amount,r.available)+'" value="'+Math.min(a.amount,r.available)+'"></label><button '+(r.available<1?'disabled':'')+'>Confirm allocation</button></form>'))).join('')||panel('No requests yet.'))+link('dashboard','Founder dashboard'):link('desk','My deal desk'));
 host.insertAdjacentHTML('beforeend',link('portfolio','My portfolio')+link('cashflow-market','Browse cash flow market')+'<div class="panel"><h2>Round research</h2><label>View <select class="research-view"><option>Background</option><option>Financial health</option><option>Rules</option></select></label><div class="research-content"></div></div>');
 if(r.share_bps)host.querySelector('p').insertAdjacentHTML('afterend','<p><b>Monthly revenue share · '+r.share_bps/100+'%</b> of receipts less refunds, allocated by verified paid capital at batch close. USD · local test settlement.</p>');
 paymentPanel(host,id,data,refresh);
 const pricingAnchor=host.querySelector('.decision-grid');
 if(retainedPricing)pricingAnchor.after(retainedPricing);
 else import('/valuation.js').then(({mountRoundPricing})=>{if(pricingAnchor.isConnected)return mountRoundPricing(pricingAnchor,r,mine,roundApi)});
 const selector=host.querySelector('.research-view');
 selector.value=host.dataset.view||'Background';
 selector.onchange=()=>{host.dataset.view=selector.value;host.querySelector('.research-content').innerHTML=selector.value==='Background'?'<p>'+esc(r.description)+'</p><small>'+esc(r.sector)+'</small>':selector.value==='Financial health'?metric('Founder-reported MRR',fmt(r.mrr)):'<p>Priced equity · '+fmt(r.valuation)+' pre-money valuation</p><p>'+fmt(r.allocation-r.available)+' confirmed of '+fmt(r.allocation)+' offered. The founder reviews each request before allocating.</p>'};selector.onchange();
 if(r.is_owner){const toggle=document.createElement('button');toggle.textContent=r.listed?'Remove from public market':'List in public market';host.querySelector('.terms-board').append(toggle);toggle.onclick=async()=>{toggle.disabled=true;try{await roundApi(id+'/visibility',{listed:!r.listed});await refresh()}catch(e){toggle.disabled=false;roundMessage(host.querySelector('[role=status]'),e)}}}
 const status=host.querySelector('[role=status]'),input=host.querySelector('#publicRoundLink');if(input){input.value=location.href;host.querySelector('#copyRoundLink').onclick=async()=>{try{await navigator.clipboard.writeText(input.value);status.textContent='Link copied'}catch{input.select();status.textContent='Copy the selected project link.'}}}
 const f=host.querySelector('#sharedApply');if(f)f.onsubmit=async e=>{e.preventDefault();f.querySelector('button').disabled=true;try{await roundApi(id+'/apply',{amount:Number(f.amount.value),question:f.question.value});await refresh()}catch(e){roundMessage(status,e);f.querySelector('button').disabled=false}};
 host.querySelectorAll('form[data-confirm]').forEach(form=>{form.onsubmit=async event=>{
  event.preventDefault();const button=form.querySelector('button');button.disabled=true;
  try{await roundApi(id+'/confirm',{id:form.dataset.confirm,amount:form.elements.award.valueAsNumber});await refresh()}
  catch(error){roundMessage(status,error);button.disabled=false}
 }})
 }catch(e){if(host.isConnected){const s=host.querySelector('[role=status]');if(s)roundMessage(s,e);else host.textContent=e.message}}}
 await refresh();if(location.hash===route&&host.isConnected)roundTimer=setInterval(refresh,3000)
}
async function sharedDirectory(key){
 const slot=document.createElement('section');app.querySelector('h1')?.after(slot);
 try{const d=await roundApi('mine');if(!slot.isConnected)return;
 slot.innerHTML=key==='dashboard'&&d.rounds.length?'<h2>Published financing rounds</h2>'+d.rounds.map(r=>panel('<strong>'+esc(r.name)+'</strong><p>'+fmt(r.available)+' available</p>'+link('financing/'+r.id,'Review allocation requests'))).join(''):key==='desk'&&d.requests.length?'<h2>My subscriptions</h2>'+d.requests.map(r=>panel(link('financing/'+r.round_id,r.name)+'<p>Requested '+fmt(r.amount)+' · '+(r.confirmed?'Allocated '+fmt(r.confirmed):'Pending founder review')+'</p>')).join(''):'';
 if(key==='dashboard')for(const r of d.rounds.filter(x=>x.share_bps))renderShareDesk(slot,r);
 if(key==='dashboard'&&workspacePrefix!=='loka-market-'){const state=await roundApi('account');const drafts=(state.archives||[]).flatMap(a=>a.projects);if(slot.isConnected&&drafts.length)slot.insertAdjacentHTML('beforeend','<h2>Imported draft profiles</h2>'+drafts.map(r=>panel('<strong>'+esc(r.name)+'</strong><p>'+esc(r.description)+'</p>'+esc(r.sector)+' · MRR '+fmt(r.mrr))).join(''))}
 if(key==='desk'&&d.requests.length){const empty=[...app.querySelectorAll('h2')].find(h=>h.textContent==='No requests yet');empty?.parentElement.remove();app.querySelector('.desk-totals')?.remove()}
 }catch(e){roundMessage(slot,e)}
}
const discoveryDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
function discoveryCards(projects){return '<div class="table"><table><thead><tr><th>Company</th><th>Founder</th><th>MRR</th><th>MoM growth</th><th>Added</th></tr></thead><tbody>'+projects.map(p=>'<tr><td><a href="#company/'+encodeURIComponent(p.domain)+'" class="project-label">'+companyLogo(p)+'<b>'+esc(p.name)+'</b></a><br><small>'+esc(p.description)+'</small></td><td>'+esc(p.founder||'—')+'</td><td>'+(p.mrr==null?'—':fmt(p.mrr))+'</td><td>'+(p.growth==null?'—':esc(p.growth)+'%')+'</td><td>'+discoveryDate.format(new Date(p.added_at))+'</td></tr>').join('')+'</tbody></table></div><small>— No verified figure or founder on file.</small>'}
let directoryDestination='';
function renderDirectory(section, projects) {
 const saved = history.state?.directory || {};
 section.insertAdjacentHTML('beforeend', `<div class="directory-controls">
  <label>Search projects<input type="search" placeholder="Company, founder, domain or keyword"></label>
  <label>Project category<select><option value="">All categories</option></select></label>
 </div><p role="status"></p><div class="directory-quotes"></div><button type="button">Show more projects</button>`);
 const controls = section.querySelector('.directory-controls');
 const search = controls.querySelector('input'), category = controls.querySelector('select');
 const status = controls.nextElementSibling, list = status.nextElementSibling, more = list.nextElementSibling;
 for (const name of [...new Set(projects.map(p => p.category).filter(Boolean))].sort()) category.add(new Option(name, name));
 search.value = saved.query || '';
 category.value = saved.category || '';
 let limit = saved.limit || 30;
 list.addEventListener('click',event=>{
  const link=event.target.closest('a.project-label');
  if(link && event.button===0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey)directoryDestination=link.hash;
 });
 const searchable = projects.map(project => ({
  project,
  text: [project.name, project.domain, project.founder, project.category, project.description].join(' ').toLowerCase()
 }));
 function draw() {
  const terms = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = searchable.filter(({project, text}) =>
   (!category.value || project.category === category.value) && terms.every(term => text.includes(term))
  ).map(entry => entry.project);
  const visible = matches.slice(0, limit);
  status.textContent = matches.length ? `Showing ${visible.length} of ${matches.length} projects` : 'No matching projects. Try another name or category.';
  list.innerHTML = visible.length ? discoveryCards(visible) : '';
  more.hidden = visible.length === matches.length;
  history.replaceState({...history.state, directory:{query:search.value, category:category.value, limit}}, '');
 }
 search.oninput = category.onchange = () => { limit = 30; draw(); };
 more.onclick = () => { limit += 30; draw(); };
 draw();
}
async function loadDiscovery(section,full){
 section.innerHTML='<p>Loading new projects…</p>';
 try{
 const res=await fetch('/api/discovery');if(!res.ok)throw Error();
 const {projects,today,lastCheck}=await res.json();
 const recent=projects.filter(p=>discoveryDate.format(new Date(p.added_at))===today);
 section.innerHTML='<div class="line"><h2>'+(!full?'New projects':'Project directory')+'</h2>'+(!full?link('new-projects','View all '+projects.length):'')+'</div><p><strong>'+recent.length+' added today</strong> · Beijing time'+(lastCheck?' · Last checked '+new Date(lastCheck).toLocaleString('en-GB',{timeZone:'Asia/Shanghai',hour12:false}):'')+'</p>';
 if(full) renderDirectory(section, projects);
 else section.insertAdjacentHTML('beforeend',projects.slice(0,5).map(p=>'<a class="arrival" href="'+esc(p.url)+'" target="_blank" rel="noopener noreferrer"><b>'+esc(p.name)+'</b><small>'+esc(p.category)+'</small></a>').join(''));
 }catch{section.textContent='Project updates are temporarily unavailable.'}
}
async function discoveredCompany(id,route){
 const host=document.createElement('article');host.className='company-detail';app.replaceChildren(host);delete app.dataset.surface;
 if(directoryDestination===route){
  directoryDestination='';
  history.replaceState({...history.state,fromProjectDirectory:true},'');
 }
 const fromDirectory=history.state?.fromProjectDirectory;
 const back=fromDirectory?'<a class="crumb" href="#new-projects">Project directory</a>':'<a class="crumb" href="#">Markets overview</a>';
 if(fromDirectory)host.addEventListener('click',event=>{
  if(event.target.closest('a.crumb') && event.button===0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey){
   event.preventDefault();
   history.back();
  }
 });
 host.innerHTML=back+'<p>Loading company…</p>';
 try{
   const response=await fetch('/api/discovery/'+encodeURIComponent(decodeURIComponent(id||'')));
   if(!response.ok)throw Error(response.status===404?'Company not found.':'Company details are temporarily unavailable.');
   const detail=await response.json();
   const {project:p,rounds,operating=[]}=detail;
   let history=detail.history||[];
   if(p.domain==='larkagents.com'){p.mrr=null;history=[];}
   if(location.hash!==route)return;
   const external=(url,label)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+' ↗</a>';
   const usd=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(n);
   const asof=p.metric_date?.slice(0,10);
   const observation = history.findLast(point =>
     point.source === p.metric_source && point.amount === p.mrr &&
     (point.period === asof || point.period === asof?.slice(0,7)));
   const sourceName = observation?.basis || (p.metric_source?.startsWith('https://dashboard.stripe.com/') ? 'Stripe subscriptions' : 'Revenue source');
   const growth=p.growth==null?'Not disclosed':(p.growth>0?'+':'')+p.growth+'%';
   const changeClass=p.growth>0?'gain':p.growth<0?'loss':'';
   const period=(p.growth_period||'Rolling 30 days').split(' · ')[0];
   const row=(label,value)=>'<div class="source-row"><dt>'+label+'</dt><dd>'+value+'</dd></div>';
   const sources=[
     ...(p.metric_source?[row('Financial data',external(p.metric_source,sourceName)+(asof?' · '+esc(asof):''))]:[]),
     ...(p.growth_period?[row('Reported growth period',esc(p.growth_period))]:[]),
     ...(p.founder_source?[row('Founder',external(p.founder_source,'Founder source')+(p.founder_checked_at?' · Checked '+esc(p.founder_checked_at):''))]:[]),
     ...(p.location_source?[row('Operating location',external(p.location_source,p.location_label))]:[]),
     row('Project',external(p.url,'Official website')+' · Added '+discoveryDate.format(new Date(p.added_at)))
   ].join('');
   host.innerHTML=back+'<span class="project-crumb"> / '+esc(p.category)+' / '+esc(p.name)+'</span>'+
     '<header class="company-heading"><div class="project-identity">'+companyLogo(p)+'<div><small>'+esc(p.category)+'</small><h1>'+esc(p.name)+'</h1><p class="project-summary">'+esc(p.description)+'</p><p>Founder <strong>'+founderFaces(p)+esc(p.founder||'Not disclosed')+'</strong></p></div></div><div class="official-action">'+external(p.url,'Company website')+(p.x_handle?' '+external('https://x.com/'+p.x_handle,'@'+p.x_handle):'')+'</div></header>'+
     '<div class="quote-strip">'+(p.mrr!=null?'<div><small>Monthly recurring revenue · USD</small><b class="main-quote">'+usd(p.mrr)+'</b></div>':'')+
     (p.growth!=null?'<div><small>Reported growth</small><b class="change-quote '+changeClass+'">'+esc(growth)+'</b><span>'+esc(p.growth_period||'')+'</span></div>':'')+
     (asof?'<div><small>Financial data as of</small><b class="date-quote">'+esc(asof)+'</b>'+(p.metric_source?external(p.metric_source,sourceName):'')+'</div>':'')+'</div>'+
     (rounds.length?'<section class="open-rounds"><h2>Open financing rounds</h2>'+rounds.map(r=>'<p>'+esc(r.name)+' · '+usd(r.available)+' available'+(r.valuation>0?' · Pre-money valuation '+usd(r.valuation):'')+' '+link('financing/'+r.id,'Apply for allocation')+'</p>').join('')+'</section>':'<section class="open-rounds"><h2>Financing availability</h2><p>No open allocation listed on Loka.</p></section>')+
     '<section class="mrr-trend"></section><section class="source-panel"><h2>Data sources</h2><dl>'+sources+'</dl></section>';
   const toolbar=document.createElement('div');
   toolbar.className='company-toolbar';
   const contact=document.createElement('company-contact');contact.setAttribute('domain',p.domain);
   toolbar.append(contact);host.querySelector('.company-heading').after(toolbar);


   const claim=document.createElement('details');
   claim.innerHTML='<summary>Claim company &amp; sync Stripe</summary><p>Verify control of the company domain, then publish USD subscription MRR. Only aggregate figures and dates are public.</p><button type="button">Start domain verification</button><pre></pre><div hidden><button type="button">Verify TXT record</button></div><fieldset hidden><legend>Stripe revenue connection</legend><p>Create a live restricted Stripe key with read access to account details and subscriptions. Leave all write permissions disabled. The Stripe business website must match this domain. Fixed USD active and past-due subscriptions are normalized monthly. Metered usage is excluded. Growth appears once a comparable prior-month snapshot exists.</p><input type="password" autocomplete="off" aria-label="Restricted Stripe key"><button type="button">Connect &amp; publish MRR</button> <button type="button">Disconnect</button></fieldset><p role="status"></p>';
   host.querySelector('.source-panel').append(claim);
   const [start,verify,connect,disconnect]=claim.querySelectorAll('button');
   for(const [button,action] of [[start,'start'],[verify,'verify'],[connect,'connect'],[disconnect,'disconnect']]){
    button.onclick=async()=>{
     const input=claim.querySelector('input'),status=claim.querySelector('[role=status]');button.disabled=true;
     try{
      const response=await fetch('/api/stripe/'+action+'?domain='+encodeURIComponent(p.domain),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(action==='connect'?{key:input.value.trim()}:{})});
      const data=await response.json();if(!response.ok)throw Error(data.error);
      if(action==='start'){claim.querySelector('pre').textContent='Create DNS TXT record: '+data.record+'\nValue: '+data.value;verify.parentElement.hidden=false;claim.querySelector('fieldset').hidden=true;editor.hidden=true;}
      if(action==='verify'){claim.querySelector('fieldset').hidden=false;editor.hidden=false}
      status.textContent=data.message||(action==='verify'?'Domain verified.':'Check DNS after saving the record.');
      if(action==='connect')location.reload();
     }catch(error){status.textContent=error.message}finally{input.value='';button.disabled=false}
    };
   }
   const specs={
    renewal:['Customer renewal rate','Customers who renewed','Customers due for renewal'],
    concentration:['Largest customer revenue share','Largest customer revenue (USD)','Total revenue (USD)'],
    margin:['Gross margin after delivery costs','Total direct costs, including model usage and delivery labor (USD)','Total revenue (USD)']
   };
   const publicMetrics=[...(detail.publicMetrics||[])];
   for(const [kind,[label]] of Object.entries(specs)){
    const latest=operating.filter(item=>item.kind===kind && Number.isFinite(item.amount) && item.total>0 && /^https?:\/\//i.test(item.source)).sort((a,b)=>String(b.month).localeCompare(String(a.month)))[0];
    if(latest){
     const proportion=latest.amount/latest.total;
     publicMetrics.push({label,value:(kind==='margin'?1-proportion:proportion)*100,period:latest.month,source:latest.source});
    }
   }
   const section=document.createElement('section');
   section.className='operating-sheet';
   const facts=publicMetrics.filter(fact=>Number.isFinite(fact.value)&&/^https?:\/\//i.test(fact.source));
   if(facts.length){
    section.innerHTML='<div class="operating-title"><h2>Operating metrics</h2></div><dl class="public-operating-facts">'+facts.map(fact=>'<div><dt>'+esc(fact.label)+'</dt><dd><b>'+fact.value.toLocaleString('en-US',{maximumFractionDigits:2})+'%</b><small>'+esc(fact.period||'')+' '+external(fact.source,'Source')+'</small></dd></div>').join('')+'</dl>';
   }
   const editor=document.createElement('form');editor.className='form';editor.hidden=true;
   editor.innerHTML='<h3>Publish operating figures</h3><label>Metric<select name="kind">'+Object.entries(specs).map(([k,v])=>'<option value="'+k+'">'+v[0]+'</option>').join('')+'</select></label><label>Completed reporting month<input type="month" name="month" required></label><label><span></span><input type="number" name="amount" min="0" step="any" required></label><label><span></span><input type="number" name="total" min="0" step="any" required></label><label>Public evidence URL<input name="source" type="url" placeholder="https://" required></label><button>Publish founder disclosure</button><p role="status"></p>';
   const fields=editor.elements;
   fields.kind.onchange=()=>{const spec=specs[fields.kind.value];editor.querySelectorAll('label span').forEach((s,i)=>s.textContent=spec[i+1]);fields.amount.value='';fields.total.value=''};
   fields.kind.onchange();claim.append(editor);
   editor.onsubmit=async e=>{e.preventDefault();const status=editor.querySelector('[role=status]');try{
    const data=Object.fromEntries(new FormData(editor));data.amount=Number(data.amount);data.total=Number(data.total);
    const r=await fetch('/api/stripe/operating?domain='+encodeURIComponent(p.domain),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    if(!r.ok)throw Error((await r.json()).error);location.reload()
   }catch(err){status.textContent=err.message}};
   const points=history.length?history:p.mrr!=null&&asof&&p.metric_source?[{period:asof,amount:p.mrr,source:p.metric_source,basis:sourceName}]:[];
   const trend=host.querySelector('.mrr-trend');
   if(points.length)drawMrrTrend(trend,points,usd,esc); else trend.remove();
   const quotes=host.querySelector('.quote-strip');
   const pricingHost=document.createElement('div');
   pricingHost.className='overview-valuation';
   pricingHost.setAttribute('aria-live','polite');
   pricingHost.textContent='Loading valuation…';
   const labels=['Overview','Financials & sources','Funding'];
   const sections=['','financial-health','rules'];
   const tabs=document.createElement('div');tabs.className='project-sections';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Project information');
   quotes.before(tabs);
   const panels=labels.map((label,index)=>{
    const pane=document.createElement('div');pane.className='project-pane';pane.id='project-pane-'+index;pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby','project-tab-'+index);host.append(pane);
    const button=document.createElement('button');button.id='project-tab-'+index;button.textContent=label;button.setAttribute('role','tab');button.setAttribute('aria-controls',pane.id);tabs.append(button);
    button.onclick=()=>select(index,true);button.onkeydown=e=>{const next={ArrowRight:(index+1)%labels.length,ArrowLeft:(index+labels.length-1)%labels.length,Home:0,End:labels.length-1}[e.key];if(next!==undefined){e.preventDefault();select(next,true);tabs.children[next].focus()}};return pane;
   });
   function select(index,recordVisit=false){
    const section=sections[index];
    host.dataset.detailView=section||'overview';
    const target='#company/'+id+(section?'/'+section:'');
    if(location.hash!==target){
     if(recordVisit)window.history.pushState(window.history.state,'',target);
     else window.history.replaceState(window.history.state,'',target);
    }
    panels.forEach((pane,i)=>{pane.hidden=i!==index;tabs.children[i].tabIndex=i===index?0:-1;tabs.children[i].setAttribute('aria-selected',String(i===index))})}
   const disclosure=document.createElement('template');
   if(detail.disclosureOverview)disclosure.innerHTML=detail.disclosureOverview;
   const evidence = disclosure.content.firstElementChild || (p.domain === 'pingo.ai' ? document.querySelector('#pingo-evidence')?.content.firstElementChild?.cloneNode(true) : null);
   const summary=host.querySelector('.project-summary');summary.className='background-copy';panels[0].innerHTML='<h2>Company overview</h2>';panels[0].append(summary);
   if(points.length)panels[0].prepend(trend);
   panels[0].insertAdjacentHTML('beforeend','<dl>'+row('Sector',esc(p.category))+row('Founder',p.founder_source?external(p.founder_source,p.founder||'Founder profile'):esc(p.founder||'Not disclosed'))+(p.location_label?row('Location',esc(p.location_label)):'')+'</dl>');
   if(evidence?.classList.contains('pg-overview')){panels[0].querySelector(':scope > dl')?.remove();}
   if(facts.length)panels[1].append(section);
   panels[1].append(host.querySelector('.source-panel'));
   panels[2].append(host.querySelector('.open-rounds'));
   if(!rounds.length)panels[2].insertAdjacentHTML('beforeend','<p>Subscription terms will appear here when the company opens a financing round.</p>');
   panels[0].insertAdjacentHTML('beforeend','<p><a href="#valuations">Browse company valuations →</a></p>');
   async function showValuation(){
     try {
       const {loadValuations,mountExchangePricing}=await import('/exchange-pricing.js');
       const value=detail.valuation ?? (await loadValuations()).get(p.domain);
       if(!host.isConnected)return;
       mountExchangePricing(pricingHost,value);
     }catch{
       if(!host.isConnected)return;
       pricingHost.replaceChildren('Could not load this valuation. ');
       const retry=document.createElement('button');retry.textContent='Retry';retry.onclick=showValuation;pricingHost.append(retry);
     }
   }
   exchangeOverview({host,p,panels,toolbar,tabs,quotes,pricingHost,trend,points,evidence,detail,summary,external});
   showValuation();
   select(Math.max(0,sections.indexOf(route.split('/')[2]||'')));
 }catch(error){if(location.hash===route)host.innerHTML=back+'<p>'+esc(error.message)+'</p>'}
}
// Public projects share a single overview. Disclosures are rendered from the
// response for this domain; no unpublished assumptions or investor notes.
function exchangeInsight(p) {
 const specific={
 'pingo.ai':'Pingo sells language practice through an app. Monthly revenue nearly doubled between the September 2025 and April 2026 disclosures. The later figure includes no breakdown of recurring payments, so it cannot replace the earlier MRR figure.',
 'sembly.ai':'Teams use Sembly for meeting notes. Meeting volume measures usage across accounts. A team can record more meetings without buying any additional seats.',
 'patientdesk.ai':'Clinics buy phone coverage and appointment scheduling. Subscription revenue grew as the product rolled out. The clinic count alone cannot separate new locations from renewals.',
 'gojiberry.ai':'Sales teams use Gojiberry to identify prospects and book meetings. Paying customers show demand, but short prospecting campaigns can produce a spike in sales without repeat purchases.',
 'screenpipe.com':'Screenpipe reported a rise in subscription revenue over four weeks. That window captures adoption, but is too short to establish annual retention.',
 'moltsets.com':'The subscription dashboard tracks recurring billing. New subscriptions can offset cancellations, so a higher balance can coexist with customer losses.',
 'localrank.so':'Agencies use LocalRank to monitor local search results. Adding locations to an existing account can lift recurring revenue even when the number of paying agencies stays flat.',
 'userscom.com':'The public dashboard estimates recurring revenue. With a small customer base, even one new subscription or cancellation can materially change the monthly figure.',
 'rezora.io':'Rezora sells to service businesses. Customer count and monthly fees indicate adoption. The economics depend on how many calls turn into completed jobs after cancellations.',
 'typingmind.com':'TypingMind sells access to a chat interface. One-time license purchases and recurring team subscriptions generate different revenue streams. The dated MRR figure covers recurring fees only.',
 'larkagents.com':'The team disclosed a short period of growth without a clear split between one-time and recurring sales. That figure does not establish a subscription run rate.',
 'kolbo.ai':'A subscription covers several media formats. A customer producing long videos can cost more to serve than one making still images on the same plan. Subscription revenue alone does not reveal that mix.',
 'sutrix.ai':'Sutrix organizes clinical records. The recurring value to a practice depends on the review time saved after clinicians check the output. The published monthly fee base does not show how much review work remains.',
 'decagon.ai':'Eventbrite disclosed a one-year contract worth about $300,000 as a related-party transaction. Its co-founder later confirmed a renewal. One renewal does not establish a company-wide retention rate or the cost of handling each conversation.',
 'harvey.ai':'Harvey reported 98% gross revenue retention and 167% net dollar retention in Q3 2025. Expansion at existing customers more than offset lost revenue. Neither figure measures the share of customers who renewed.'
 };
 if(Object.hasOwn(specific,p.domain))return specific[p.domain];
 const areas=[
 [/dental|clinic|patient|medic|healthcare/i,'Healthcare','Completed visits and collected payments show the value to a provider. Claims that need manual review still consume staff time.'],
 [/call center|phone call|voice agent|customer support|customer service|helpdesk|contact center/i,'Customer service','The useful measure is the cost of a resolved case, including repeat contacts and handoffs to staff. Call volume alone can overstate savings.'],
 [/developers?|code review|coding|debug|github|software engineer/i,'Developer tools','Time saved on a first draft can disappear in testing and review. Repeat use on production releases is more informative than the number of generated files.'],
 [/legal|lawyer|contract review/i,'Legal software','Firm-wide rollouts can lift seat sales quickly. Retention depends on how many lawyers keep using the product after review and verification time is included.'],
 [/recruit|resume|hiring|interview/i,'Hiring','An individual job search usually ends after a hire. Employers with recurring openings have a different reason to keep paying than individual applicants.'],
 [/video|photo|image generat|animation|music generat/i,'Creative tools','Rendering and repeated edits add cost even when the customer pays a fixed fee. The number of finished assets per paid plan matters more than raw generations.'],
 [/sales|outreach|prospect|leads? generation/i,'Sales software','Booked meetings can include cancellations and poor-fit leads. Repeat purchases depend on how much business closes after outreach costs.'],
 [/seo|search engine|search rank/i,'Search visibility','Ongoing rank tracking can support subscriptions. A one-off site audit may bring in sales without creating a reason to renew.'],
 [/payment|invoice|accounting|bookkeeping/i,'Finance operations','Payment volume belongs to the customer. Only the software fee or retained transaction fee contributes to provider revenue.']
 ];
 areas.push(
 [/invoice|bookkeep|banking|accountant/i,'Accounting','Time saved on reconciliation depends on how many exceptions still need review at month end. The value repeats when the next statement arrives.'],
 [/e-?commerce|shopify|online store|retail/i,'Commerce','An increase in orders only benefits the merchant if the margin on completed sales covers returns, discounts and the subscription fee.'],
 [/course|student|education|tutor|study|language learning/i,'Education','School terms and exam dates can concentrate demand. Paid use after the course ends is a stronger sign of repeat demand than sign-ups during a term.'],
 [/document|pdf|spreadsheet|extract/i,'Documents','Recurring batches support repeat use. The cost per accepted document includes corrections and manual checks after extraction.'],
 [/meeting|calendar|scheduling|inbox/i,'Productivity','A team can process more work on the same plan. Adding paid seats and keeping them at renewal are separate sources of subscription growth.'],
 [/security|compliance|monitoring|alerts/i,'Monitoring','Recurring coverage is more valuable when alerts prompt action. False positives create review work and can reduce the incentive to renew.'],
 [/marketing|campaign|advertising|social media|content creat/i,'Marketing','More published content does not guarantee more paying customers. The commercial test is whether repeat campaigns cover production and distribution costs.'],
 [/infrastructure|api\b|\bmcp\b|database|deployment|cloud/i,'Infrastructure','Production workloads can create recurring usage. Higher volume also raises hosting costs, so usage growth alone cannot establish profitability.'],
 [/design|website|landing page/i,'Design','A launch can drive a one-time purchase. Repeat billing is more plausible when customers use the same product for ongoing updates.']
 );
 const area=areas.find(([re])=>re.test(p.description));
 return area?area[2]:'';
}
let exchangeDirectory;
async function showRelatedProjects(host,p,box){
 try{
  exchangeDirectory ||= fetch('/api/discovery').then(r=>{if(!r.ok)throw Error();return r.json()}).catch(e=>{exchangeDirectory=null;throw e});
  const {projects}=await exchangeDirectory;
  if(!host.isConnected)return;
  const terms=t=>new Set((t.toLowerCase().match(/[a-z]{4,}/g)||[]).filter(w=>!['with','from','your','that','this','their','into','using','powered','platform','tool','tools','build','help','helps','teams','more','business','businesses','agent','agents','users','create','automate','make','work','based','data','apps','real','time','first','learning','models','model','large','products','company','software','allows','across','without','every','automatically'].includes(w)));
  const keys=terms(p.description),counts=new Map();
  const candidates=projects.filter(q=>q.domain!==p.domain).map(q=>{
   const shared=[...terms(q.description||'')].filter(t=>keys.has(t));
   for(const t of shared)counts.set(t,(counts.get(t)||0)+1);
   return {q,shared};
  });
  const groups=[
   /language learning|learn (?:a |new )?languages?|language tutor|english (?:practice|speaking|tutor)|practic(?:e|ing) (?:spoken )?english|speak(?:ing)? english/i,
   /\b(?:resumes?|résumé|curriculum vitae|job applications?|cover letters?)\b/i,
   /dental|dentist/i,/customer (?:service|support)|help ?desk|support ticket/i,
   /screen (?:record|captur)|desktop (?:activity|memory)|computer (?:activity|memory)|searchable (?:ai )?memory/i,
   /meeting (?:notes|transcri|assistant)|meeting summar/i,/local seo|local search|google business profile/i,
   /clinical (?:record|documentation|note)|medical (?:records|scribe)/i,
   /lead generation|sales outreach|prospecting/i,/voice receptionist|phone receptionist|answer(?:s|ing)? (?:phone )?calls/i
  ];
  const topic=groups.find(pattern=>pattern.test(p.description));
  const ranked=candidates.map(({q,shared})=>{
   const match=topic?topic.test(q.description):shared.length>=2;
   const weight=shared.reduce((v,t)=>v+Math.log(projects.length/counts.get(t)),0);
   return {q,score:match?weight+5:0};
  }).sort((a,b)=>b.score-a.score);
  let picks=ranked.filter(r=>r.score>=4).slice(0,3);
  if(!picks.length){
   box.querySelector('h2').textContent='More in '+p.category;
   picks=ranked.filter(r=>r.q.category===p.category).slice(0,3);
   if(!picks.length){box.querySelector('h2').textContent='Recently listed';picks=ranked.slice(0,3)}
  }
  if(!picks.length)return;
  if(picks[0]?.score>=4 && !exchangeInsight(p)){
   const other=picks[0].q;
   const compare=document.createElement('p');
   compare.textContent='Closest product description: '+other.name+'. '+other.description;
   host.querySelector('.lx-note')?.prepend(compare);
   host.querySelector('.lx-note h2')?.after(compare);
  }
  for(const {q} of picks){
   const a=document.createElement('a');a.href=typeof disclosureLink==='function'&&disclosureLink(q.domain).startsWith('/')?disclosureLink(q.domain):'/#company/'+encodeURIComponent(q.domain);
   a.innerHTML=companyLogo(q)+'<span><b>'+esc(q.name)+'</b><small>'+esc(q.description)+'</small></span>';
   box.append(a);
  }
  box.hidden=false;
 }catch{box.hidden=true}
}
function exchangeOverview({host,p,panels,toolbar,tabs,quotes,pricingHost,trend,points,evidence,detail,summary,external}){
 host.classList.add('lx-profile');
 const heading=host.querySelector('.company-heading'),identity=heading.querySelector('.project-identity>div');
 identity.querySelector('p')?.remove();
 identity.append(summary);
 const grid=document.createElement('div');grid.className='lx-grid';
 const body=document.createElement('div'),side=document.createElement('div');side.className='lx-side';
 host.append(grid);grid.append(body,side);body.append(tabs,...panels);
 side.innerHTML='<section><h2>Company details</h2><dl>'+
 (p.founder?'<dt>Founding team</dt><dd>'+founderFaces(p)+esc(p.founder)+'</dd>':'')+
 (p.location_label?'<dt>Location</dt><dd>'+esc(p.location_label)+'</dd>':'')+
 '<dt>Listed on Loka</dt><dd>'+esc(p.added_at.slice(0,10))+'</dd></dl><h3>Contact</h3></section>';
 side.firstChild.append(toolbar);
 if(p.founder_source&&/^https?:\/\//i.test(p.founder_source))toolbar.querySelector('company-contact').dataset.founderSource=p.founder_source;
 const official=heading.querySelector('.official-action');side.firstChild.append(official);
 const related=document.createElement('section');related.hidden=true;related.innerHTML='<h2>Similar products</h2>';related.className='lx-related';side.append(related);
 showRelatedProjects(host,p,related);
 const main=panels[0];main.replaceChildren();quotes.remove();
 const values=document.createElement('div');values.className='lx-values';main.append(values);
 if(evidence?.classList.contains('pg-overview'))main.append(evidence);
 else{
  values.append(pricingHost);
  const metrics=evidence?.querySelector('.ld-current');
  if(metrics){
   for(const item of metrics.querySelectorAll('dl>div')){
    const time=metrics.querySelector('time')?.cloneNode(true);if(time)item.append(time);
    values.append(item);
   }
   const archive=evidence.querySelector('.ld-history');if(archive)main.append(archive);
  }else if(p.mrr!=null){const item=document.createElement('div');item.innerHTML='<dt>MRR</dt><dd>'+esc(new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(p.mrr))+'</dd><time>'+esc(p.metric_date||'')+'</time>';values.append(item)}
  if(points.length>1)main.append(trend);
 }
 const note=document.createElement('section');note.className='lx-note';
 const insight=exchangeInsight(p);
 const basis=detail.valuation?.basis;
 const status=basis==='market-reference'?'The benchmark reflects similar-stage companies. '+p.name+' has no company-specific valuation in this listing.':basis==='reported-equity'?'The reported value reflects a past financing date. It is not a current offer for shares.':'';
 note.innerHTML='<h2>Business analysis</h2>';
 if(!insight)note.querySelector('h2').textContent='Market context';
 for(const line of [insight||(!status?'The listing does not include a breakdown of revenue by customer.':''),status]){
  if(!line)continue;const para=document.createElement('p');para.textContent=line;note.append(para);
 }
 main.insertBefore(note,main.querySelector('.ld-history')||trend.parentElement===main&&trend||null);
 if(p.domain==='harvey.ai') note.insertAdjacentHTML('beforeend',external('https://www.harvey.ai/blog/harveys-momentum-in-q3','Harvey · Q3 2025'));
 if(p.domain==='decagon.ai') note.insertAdjacentHTML('beforeend',external('https://ceointerviews.ai/interview/1056474/','Eventbrite · July 2026'));
 const src=panels[1].querySelector('.source-panel dl');
 const seen=new Set([...src.querySelectorAll('a')].map(a=>a.href));
 for(const item of disclosureNodes(detail.disclosureOverview)){
  const url=item.dataset.source;if(!/^https?:\/\//i.test(url)||seen.has(url))continue;
  seen.add(url);const row=document.createElement('div');row.className='source-row';row.innerHTML='<dt>Disclosure</dt><dd>'+external(url,new URL(url).hostname)+'</dd>';src.append(row);
 }
 function disclosureNodes(markup){const temp=document.createElement('template');temp.innerHTML=markup||'';return temp.content.querySelectorAll('[data-source]')}
}

async function publicResearchPage(key,category){
 shell(titles[key],'<section id="researchResults" aria-live="polite">Loading companies…</section>');
 const host=app.querySelector('#researchResults');
 try{
  const response=await fetch('/api/discovery');if(!response.ok)throw Error();
  const {projects}=await response.json();if(!host.isConnected)return;
  const ranked=projects.filter(p=>Number.isFinite(p.mrr)).sort((a,b)=>b.mrr-a.mrr||a.name.localeCompare(b.name));
  const anchor=p=>'<a class="project-label" href="#company/'+encodeURIComponent(p.domain)+'">'+companyLogo(p)+esc(p.name)+'</a>';
  const evidenceLink=p=>p.metric_source?'<a href="'+esc(p.metric_source)+'" target="_blank" rel="noopener noreferrer">'+esc(p.metric_basis||'Revenue source')+' ↗</a>':'';
  const card=p=>panel('<div class="line">'+anchor(p)+'<strong>'+moneyOrDash(p.mrr)+'</strong></div><p>'+esc(p.category)+' · '+esc(p.founder||'Founder not disclosed')+'</p><small>'+esc(p.mrr!=null && p.metric_date?'MRR as of '+p.metric_date.slice(0,10):'No dated MRR figure')+(p.metric_source?' · '+evidenceLink(p):'')+'</small>');
  if(['tech','channels','special-category'].includes(key)){
   const evidence={
    tech:[['Rust','screenpipe.com','https://github.com/screenpipe/screenpipe','Product repository']],
    channels:[['Affiliate','gojiberry.ai','https://gojiberry.ai/affiliate-program-gojiberry','Affiliate program']],
    'special-category':[['Subscription','gojiberry.ai','https://gojiberry.ai/','Published pricing']]
   };
   const label=decodeURIComponent(category||'').toLowerCase();
   const entries=evidence[key].filter(([tag])=>!label||tag.toLowerCase()===label);
   host.innerHTML=entries.map(([tag,domain,url,source])=>{
    const project=projects.find(p=>p.domain===domain);if(!project)return '';
    return panel('<h2>'+link(key+'/'+encodeURIComponent(tag),tag)+'</h2>'+anchor(project)+'<p><a href="'+url+'" rel="noopener" target="_blank">'+source+' ↗</a> · Checked Dec 2, 2026</p>');
   }).join('')||panel('No company disclosures for this category yet.');
   return;
  }
  if(key==='country'||key==='championship'){
   const names=new Intl.DisplayNames(['en'],{type:'region'}),groups=new Map();
   for(const project of projects){if(!project.country_code||!project.location_source)continue;const code=project.country_code;if(!groups.has(code))groups.set(code,[]);groups.get(code).push(project)}
   const ranked=[...groups].sort(([a,aa],[b,bb])=>bb.length-aa.length||a.localeCompare(b));
   const value=category?decodeURIComponent(category):null;
   const selected=ranked.find(([code])=>code===value||names.of(code)===value);
   host.innerHTML='<p>Ranked by companies with a published operating location in the Loka directory.</p>'+
    (value?(selected?'<h2>'+esc(names.of(selected[0]))+'</h2>'+selected[1].map(p=>panel(anchor(p)+'<p>'+esc(p.location_label)+' · <a href="'+esc(p.location_source)+'" rel="noopener" target="_blank">Company record ↗</a></p>')).join(''):'<p>No sourced companies for this region.</p>')+link(key,'All countries'):
    ranked.map(([code,members])=>panel(link(key+'/'+code,names.of(code))+' · '+members.length+' companies')).join(''));
   return;
  }
  if(key==='onlymrr'){host.innerHTML=ranked.map(card).join('')||'No published MRR figures.';return}
  if(key==='revenue-forest'||key==='revenue-galaxy'){
   const sky=key==='revenue-galaxy',max=ranked[0]?.mrr||1;
   host.innerHTML='<p>Size reflects disclosed monthly recurring revenue in USD.</p><div class="scene '+(sky?'sky':'wood')+'">'+ranked.map(p=>'<a class="glyph" href="#company/'+encodeURIComponent(p.domain)+'"><span aria-hidden="true" style="font-size:'+Math.round(18+Math.sqrt(p.mrr/max)*42)+'px">'+(sky?'●':'♠')+'</span>'+esc(p.name)+' · '+fmt(p.mrr)+'</a>').join('')+'</div>';return;
  }
  if(key==='category'){
   const groups=[...new Set(projects.map(p=>p.category))].sort();
   const current=category?decodeURIComponent(category):'';
   host.innerHTML=group(groups.map(c=>['category/'+encodeURIComponent(c),c+' ('+projects.filter(p=>p.category===c).length+')']))+(current?'<h2>'+esc(current)+'</h2>'+projects.filter(p=>p.category===current).map(card).join(''):'');return;
  }
  if(key==='stats'){
   host.innerHTML='<div class="tiles">'+metric('Companies in the directory',String(projects.length))+metric('Companies with disclosed MRR',String(ranked.length))+metric('Companies with reported growth',String(projects.filter(p=>Number.isFinite(p.growth)).length))+'</div><h2>Disclosed monthly recurring revenue</h2>'+ranked.map(card).join('');return;
  }
  if(key==='compete'){
   const sorted=[...ranked,...projects.filter(p=>p.mrr==null).sort((a,b)=>a.name.localeCompare(b.name))];
   const options=sorted.map((p,i)=>'<option value="'+i+'">'+esc(p.name)+'</option>').join('');
   host.innerHTML='<div class="tiles">'+['First company','Second company'].map(t=>'<label>'+t+' <select>'+options+'</select></label>').join('')+'</div><div class="grid"></div>';
   const selects=[...host.querySelectorAll('select')];if(sorted.length>1)selects[1].selectedIndex=1;
   function compare(){host.querySelector('.grid').innerHTML=selects.map(el=>sorted[el.selectedIndex]).map(p=>p?panel(anchor(p)+'<p>'+esc(p.description)+'</p>'+metric('MRR',moneyOrDash(p.mrr))+metric('MoM growth',Number.isFinite(p.growth)?p.growth+'%':'Not disclosed')+metric('Disclosure date',p.metric_date?.slice(0,10)||'Not disclosed')+evidenceLink(p)):panel('Company unavailable. Select a company above.')).join('')}
   const selectedDomains=(category||'').split(',');
   if(category)selects.forEach((select,i)=>{
    select.selectedIndex=sorted.findIndex(project=>project.domain===selectedDomains[i]);
   });
   for(const select of selects)select.onchange=()=>{
    const pair=selects.map((el,i)=>encodeURIComponent(sorted[el.selectedIndex]?.domain||selectedDomains[i]||''));
    history.replaceState(history.state,'','#compete/'+pair.join(','));
    compare();
   };
   compare();return;
  }
  host.innerHTML='<label>Search directory <input type="search" placeholder="Company, founder or category"></label><p role="status"></p><div class="research-list"></div><button type="button">Show more</button>';
  const input=host.querySelector('input'),button=host.querySelector('button');let limit=50;
  function draw(){const query=input.value.trim().toLowerCase();const matches=projects.filter(p=>[p.name,p.founder,p.category].join(' ').toLowerCase().includes(query));if(key==='directory')matches.sort((a,b)=>a.name.localeCompare(b.name));host.querySelector('[role=status]').textContent=matches.length+' companies';host.querySelector('.research-list').innerHTML=matches.slice(0,limit).map(card).join('');button.hidden=matches.length<=limit}
  input.oninput=()=>{limit=50;draw()};button.onclick=()=>{limit+=50;draw()};draw();
 }catch{host.textContent='The public directory is temporarily unavailable.'}
}
function discoveryView(){shell('New projects','<section id="discoveryList"></section>'+link('cashflow-market','See open financing rounds'));loadDiscovery(app.querySelector('#discoveryList'),true);app.dataset.surface='acquire'}
const localWorkspaceView=render;
render=function(){
 clearInterval(roundTimer);const route=location.hash,[key,id]=route.slice(1).split('/');
 if(key==='account'||key==='login'){
  if(workspacePrefix!=='loka-market-')return accountView();
  location.replace('#dashboard');return
 }
 if(['tech','channels','special-category','stats','compete','directory','recent','category','country','championship','onlymrr','revenue-forest','revenue-galaxy'].includes(key)){publicResearchPage(key,id);return}
 if(key==='revenue-check'){revenueCheck(id);return}
 if(key==='buyer-search'){acquisitions.show(id);return}
 if(key==='sale-listing'){salePage(id);return}
 if(key==='company'){discoveredCompany(id,route);return}
 if(key==='new-projects'){discoveryView();return}
 if(key==='portfolio'){investorPortfolio(route);return}
 if(key==='market-overview'||key==='agent-data'||key==='yield-estimate'){marketTools(key);return}
 if(key==='valuations'){companyValuations();return}
 if(key==='cashflow-market'){cashflowMarket();return}
 if(key==='financing'){sharedRound(id,route);return}
 const published=obj('publishedRound')[id];
 if(published&&['project','applications'].includes(key)){location.replace('#financing/'+published);return}
 localWorkspaceView();
 if(key==='desk')app.querySelector('h1')?.insertAdjacentHTML('afterend',link('portfolio','My portfolio'));
 if(key==='explore')app.querySelector('h1')?.insertAdjacentHTML('afterend',group([['portfolio','Portfolio'],['market-overview','Market overview'],['agent-data','Agent data'],['yield-estimate','Yield calculator']]));
 if(['dashboard','desk'].includes(key))sharedDirectory(key);
 if(key==='dashboard')sellerInbox();
 if(key==='round'&&rows()[Number(id)]){const f=app.querySelector('#termsForm'),r=rows()[Number(id)];const message=document.createElement('p');message.setAttribute('role','status');f.append(message);
 import('/valuation.js').then(({mountPricing})=>mountPricing(f,{name:r[0],quote:f.valuation.value,onUse:value=>{f.valuation.value=value;message.textContent='Draft price updated. Review before publishing.';f.valuation.focus()}}));
 f.onsubmit=async e=>{e.preventDefault();const button=f.querySelector('button');button.disabled=true;
 try{let device=localStorage.getItem('loka-publish-device');if(!device){device=crypto.randomUUID();localStorage.setItem('loka-publish-device',device)}const result=await roundApi('publish',{roundId:obj('publishedRound')[id],client_key:workspacePrefix==='loka-market-'?'startup-'+id:device+'-'+id,name:r[0],sector:r[1],description:r[2],mrr:r[3],valuation:+f.valuation.value,allocation:+f.allocation.value,share_bps:Math.round(Number(f.shareRate.value)*100)});setObj('publishedRound',id,result.id);setObj('companyTerms',id,{valuation:+f.valuation.value,allocation:+f.allocation.value});navTo('financing/'+result.id)}catch(e){roundMessage(message,e);button.disabled=false}}}
};render();

// Market states, progress and research views adapted from Lokacash 127726a,
// standalone/cashflow-market-mar10/src/components/Market.tsx. Amounts use confirmed allocations.
function marketSections(current){
 return '<nav class="market-pricing-nav" aria-label="Cash flow market views"><a href="#cashflow-market"'+(current==='rounds'?' aria-current="page"':'')+'>Financing rounds</a><a href="#valuations"'+(current==='pricing'?' aria-current="page"':'')+'>Company valuations</a></nav>';
}
async function companyValuations(){
 shell('Company valuations',marketSections('pricing')+'<section class="pricing-directory"><div class="pricing-controls"><label>Find a company <input type="search" placeholder="Company or domain"></label><label>Sort by <select><option value="desc">Highest valuation</option><option value="asc">Lowest valuation</option><option value="name">Company name</option></select></label></div><p role="status">Loading company valuations…</p><div class="pricing-list"></div><div class="pricing-pager" hidden><button type="button">Previous</button><button type="button">Next</button></div></section>');
 app.dataset.surface='acquire';
 const directory=app.querySelector('.pricing-directory'),status=directory.querySelector('[role=status]'),list=directory.querySelector('.pricing-list');
 const input=directory.querySelector('input'),sort=directory.querySelector('select'),pager=directory.querySelector('.pricing-pager');
 const [previous,next]=pager.querySelectorAll('button');
 try{
  const [response,pricing]=await Promise.all([fetch('/api/discovery'),import('/exchange-pricing.js')]);
  if(!response.ok)throw Error();
  const [{projects},index]=await Promise.all([response.json(),pricing.loadValuations()]);
  if(!directory.isConnected)return;
  const records=projects.filter(p=>Number.isFinite(index.get(p.domain)?.amount)).map(p=>({p,value:index.get(p.domain)}));
  const size=50,saved=history.state?.lokaValuationDirectory||{};
  input.value=saved.query||'';sort.value=saved.order||'desc';
  let page=saved.page||0;
  const coverageFilter=pricing.valuationFilter(saved.scope,firstPage);
  status.before(coverageFilter.element);
  list.addEventListener('click',event=>{
    const link=event.target.closest('.pricing-list-row');
    if(link)history.replaceState({...history.state,lokaValuationDirectory:{query:input.value,order:sort.value,page,scope:coverageFilter.selected}},'');
  });
  function show(){
   const query=input.value.trim().toLowerCase(),direction=sort.value==='asc'?1:-1;
   const eligible=records.filter(({p})=>[p.domain,p.name].some(s=>s.toLowerCase().includes(query)));
   const matches=coverageFilter.filter(eligible,item=>item.value);
   matches.sort((a,b)=>(sort.value==='name'?0:direction*(a.value.amount-b.value.amount))||a.p.name.localeCompare(b.p.name)||a.p.domain.localeCompare(b.p.domain));
   page=Math.max(0,Math.min(page,Math.ceil(matches.length/size)-1));
   const start=page*size,visible=matches.slice(start,start+size);
   status.textContent=matches.length?(start+1)+'–'+(start+visible.length)+' of '+matches.length+' companies':'No companies match this search.';
   list.innerHTML=visible.length?'<div class="pricing-list-head"><span>Company</span><span>Value type</span><span>Valuation · USD</span></div>'+visible.map(({p,value})=>{
     const label=esc(pricing.valuationLabel(value)),date=esc(pricing.valuationDate(value));
     return '<a class="pricing-list-row" href="#company/'+encodeURIComponent(p.domain)+'"><span>'+companyLogo(p)+'<b>'+esc(p.name)+'</b></span><span class="directory-value-type">'+label+'</span><span><strong>'+rankRevenueUSD.format(value.amount)+'</strong><small>'+label+' · '+date+'</small><time datetime="'+date+'">'+date+'</time></span></a>';
   }).join(''):'';
   pager.hidden=matches.length<=size;previous.disabled=page===0;next.disabled=start+size>=matches.length;
  }
  function firstPage(){page=0;show();}
  function turn(delta){page+=delta;show();directory.scrollIntoView({block:'start'});}
  input.oninput=firstPage;sort.onchange=firstPage;
  previous.onclick=()=>turn(-1);next.onclick=()=>turn(1);
  show();
 }catch{status.textContent='Could not load the valuation directory.';const retry=document.createElement('button');retry.textContent='Retry';retry.onclick=companyValuations;list.append(retry)}
}
async function cashflowMarket(){
 shell('Cash flow market',marketSections('rounds')+group([['market-overview','Market overview'],['agent-data','Agent data'],['yield-estimate','Yield calculator']])+'<div class="panel"><label>Round status <select id="marketState"><option>All</option><option>Open</option><option>Fully allocated</option></select></label></div><section id="roundResults" aria-live="polite">Loading rounds…</section>');app.dataset.surface='acquire';
 const target=app.querySelector('#roundResults'),filter=app.querySelector('#marketState');
 try{const {rounds}=await roundApi('market');
 if(!rounds.length){
  filter.closest('.panel').hidden=true;
  target.innerHTML=panel('<p>No public financing rounds are listed.</p>'+link('new-projects','Explore companies'));
  return;
 }
 function draw(){const selected=rounds.filter(r=>filter.value==='All'||(r.available?'Open':'Fully allocated')===filter.value);target.innerHTML=selected.map(r=>{const confirmed=r.allocation-r.available;return panel(link('financing/'+r.id,r.name)+'<p>'+esc(r.description)+'</p><small>'+esc(r.sector)+'</small><div class="figures">'+metric('MRR',fmt(r.mrr))+metric('Pre-money asking price',r.valuation>0?fmt(r.valuation):'Not disclosed')+metric('Available',fmt(r.available))+metric('Confirmed',fmt(confirmed))+'</div><progress aria-label="Confirmed allocation" max="'+r.allocation+'" value="'+confirmed+'"></progress> '+Math.round(100*confirmed/r.allocation)+'% allocated')}).join('')||panel('<p>No '+esc(filter.value.toLowerCase())+' rounds match this filter.</p><button type="button" data-reset>Show all rounds</button>');
  const reset=target.querySelector('[data-reset]');
  if(reset)reset.onclick=()=>{filter.value='All';draw();filter.focus()};
 }
 filter.onchange=draw;draw()}catch(e){roundMessage(target,e)}
}

async function investorPortfolio(route){
 shell('Portfolio',panel('<button id="maskPortfolio">Hide amounts</button><div id="positions" aria-live="polite">Loading allocations…</div>')+link('cashflow-market','Browse financing rounds'));app.dataset.surface='forms';
 const list=document.querySelector('#positions'),mask=document.querySelector('#maskPortfolio');
 let statements=[],records=null,hidden=!!prefs().maskPortfolio;
 function draw(){
 mask.textContent=hidden?'Show amounts':'Hide amounts';if(!records)return;
 const money=n=>hidden?'••••':fmt(n), confirmed=records.filter(r=>r.confirmed>0),pending=records.filter(r=>!r.confirmed);
 const figures=r=>metric('Requested',money(r.amount))+metric('Allocated',money(r.confirmed))+metric('Received',money(r.received));
 const section=(label,items,empty)=>'<h2>'+label+'</h2>'+(items.length?items.map(r=>panel(link('financing/'+r.round_id,r.name)+'<div class="figures">'+figures(r)+'</div>')).join(''):panel(empty));
 const total=k=>records.reduce((s,r)=>s+Math.round(r[k]*100),0)/100;
 list.innerHTML='<div class="desk-totals">'+figures({amount:total('amount'),confirmed:total('confirmed'),received:total('received')})+'</div>'+section('Allocated projects',confirmed,'No confirmed allocations yet.')+section('Pending requests',pending,'No pending requests.')+sharePortfolio(statements,hidden);

 }
 mask.onclick=()=>{hidden=!hidden;patch('maskPortfolio',hidden);draw()};draw();
 async function refresh(){try{const [d,b]=await Promise.all([roundApi('mine'),roundApi('share-statements')]);if(list.isConnected&&(JSON.stringify(records)!==JSON.stringify(d.requests)||JSON.stringify(statements)!==JSON.stringify(b.items))){records=d.requests;statements=b.items;draw()}}catch(e){if(list.isConnected){records=null;roundMessage(list,e)}}}
 await refresh();if(location.hash===route&&list.isConnected)roundTimer=setInterval(refresh,3000)
}
async function marketTools(key){
 if(key==='yield-estimate'){
 shell('Yield calculator',panel('<form class="form" id="estimate"><label>Principal (USD)<input type="number" min="0" step="any" name="principal" value="1000" required></label><label>Assumed annual yield (%)<input type="number" step="any" name="rate" value="5.24" required></label><output aria-live="polite"></output></form>')+link('cashflow-market','Browse financing rounds'));const f=document.querySelector('#estimate');f.oninput=()=>{f.querySelector('output').textContent=f.checkValidity()?'Estimated annual earnings · '+fmt(Math.round(f.principal.value*f.rate.value)/100):'Enter a valid amount and rate.'};f.onsubmit=e=>e.preventDefault();f.oninput();return}
 const agent=key==='agent-data';shell(agent?'Agent data':'Market overview',panel(agent?'<p>Read publicly listed financing rounds in USD.</p><a href="/api/v1/public-rounds">GET /api/v1/public-rounds</a><p><button id="loadFeed">Run query</button></p><pre id="marketOutput"></pre>':'<div id="marketOutput" aria-live="polite">Loading public rounds…</div>')+link('cashflow-market','Browse financing rounds'));app.dataset.surface='forms';
 const output=document.querySelector('#marketOutput');async function fetchData(){try{const res=await fetch('/api/v1/public-rounds');if(!res.ok)throw Error('Unable to read public rounds.');const d=await res.json();if(agent){output.textContent=JSON.stringify(d,null,2);return}const confirmed=d.rounds.reduce((s,r)=>s+r.confirmed,0),offered=d.rounds.reduce((s,r)=>s+r.allocation,0);output.innerHTML='<h2>Public financing rounds</h2><div class="desk-totals">'+metric('Listed rounds',String(d.rounds.length))+metric('Confirmed allocations',fmt(confirmed))+metric('Available allocation',fmt(offered-confirmed))+'</div>'}catch(e){roundMessage(output,e)}}if(agent)document.querySelector('#loadFeed').onclick=fetchData;else await fetchData()
}

function paymentPanel(host,rid,data,refresh){
 const owner=data.round.is_owner,subs=owner?data.requests:[data.mine].filter(Boolean);
 const section=document.createElement('section');
 host.querySelector('.decision-grid').after(section);
 for(const sub of subs.filter(s=>s.confirmed>0)){
   const proofs=data.receipts.filter(p=>p.subscription_id===sub.id),received=proofs.reduce((s,p)=>s+(p.received_cents||0),0),left=(sub.confirmed*100-received)/100;
   const pending=proofs.some(p=>p.received_cents===null);
   const card=document.createElement('div');card.className='panel';section.append(card);
   card.innerHTML='<h2>Payment & receipts</h2><small>Allocation '+esc(sub.id.slice(0,8))+'</small><div class="figures">'+metric('Allocated',fmt(sub.confirmed))+metric('Received',fmt(received/100))+metric('Outstanding',fmt(left))+'</div>';
   function form(title,fields,button,submit){
     const f=document.createElement('form');f.className='form panel';f.innerHTML='<h3>'+title+'</h3>'+fields+'<button class="primary">'+button+'</button><p role="status"></p>';card.append(f);
     f.onsubmit=async e=>{e.preventDefault();const btn=f.querySelector('button');btn.disabled=true;try{await submit(new FormData(f));await refresh()}catch(err){f.querySelector('[role=status]').textContent=err.message;btn.disabled=false}};
   }
   if(owner&&left>0)form('Payment arrangement','<label>Payment instructions, due date and transfer reference<textarea name="instructions" required maxlength="1200">'+esc(sub.instructions)+'</textarea></label>','Save payment arrangement',v=>roundApi(rid+'/arrange',{id:sub.id,instructions:v.get('instructions')}));
   else if(!owner)card.insertAdjacentHTML('beforeend','<h3>Payment arrangement</h3><p style="white-space:pre-wrap">'+esc(sub.instructions||'Awaiting payment instructions from the founder.')+'</p>');
   if(!owner&&sub.instructions&&left>0&&!pending)form('Submit payment proof','<label>Transferred amount (USD)<input type="number" name="amount" min=".01" max="'+left+'" step=".01" required></label><label>Transfer reference<input name="reference" required maxlength="120"></label><label>Proof · PDF, PNG or JPEG, up to 256 KB<input type="file" name="proof" required accept=".pdf,.png,.jpg,.jpeg"></label>','Submit proof',async v=>{const file=v.get('proof');if(file.size>262144)throw Error('Maximum file size is 256 KB.');const content=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(Error('Could not read file.'));reader.readAsDataURL(file)});await roundApi(rid+'/proof',{reference:v.get('reference'),cents:Math.round(Number(v.get('amount'))*100),content})});
   for(const p of proofs){
     card.insertAdjacentHTML('beforeend','<p><strong>'+esc(p.reference)+'</strong> · Submitted '+fmt(p.amount_cents/100)+' · '+(p.received_cents===null?'Awaiting verification':'Receipt confirmed '+fmt(p.received_cents/100))+' · <a href="/api/rounds/'+rid+'/document/'+p.id+'" download>Download proof</a></p>');
     if(owner&&p.received_cents===null)form('Verify incoming payment','<label>Amount verified in receiving account (USD)<input type="number" step=".01" name="actual" min="0" max="'+p.amount_cents/100+'" required></label>','Confirm receipt',v=>roundApi(rid+'/receipt',{id:p.id,cents:Math.round(Number(v.get('actual'))*100)}));
   }
 }
}

async function accountView(){
 shell('Account',panel('<div id="accountBox" aria-live="polite">Loading account…</div>'));app.dataset.surface='forms';
 const box=document.querySelector('#accountBox');
 try{const state=await roundApi('account');if(!box.isConnected)return;
 if(!state.email){box.innerHTML='<form class="form"><label>Email<input name="email" type="email" autocomplete="email" required></label><label hidden>Verification code<input name="code" autocomplete="one-time-code"></label><button>Send email code</button><p role="status"></p></form>';const f=box.querySelector('form'),button=f.querySelector('button');let sent=false;
 f.onsubmit=async e=>{e.preventDefault();button.disabled=true;const status=f.querySelector('[role=status]');try{const sdk=await import('/auth-client.js');if(!sent){await sdk.send(f.email.value.trim());sent=true;f.email.readOnly=true;f.code.parentElement.hidden=false;f.code.required=true;f.code.focus();button.textContent='Sign in';status.textContent='Enter the code sent to your email.'}else{const token=await sdk.verify(f.email.value.trim(),f.code.value.trim());const response=await fetch('/auth/session',{method:'POST',headers:{Authorization:'Bearer '+token}});if(!response.ok)throw Error('Session verification failed.');location.reload()}}catch(err){status.textContent=err.message||'Email sign-in failed.'}finally{button.disabled=false}};return}
 box.innerHTML='<h2>'+esc(state.email)+'</h2>'+group([['dashboard','Founder dashboard'],['portfolio','Portfolio']])+'<button id="logoutLoka">Sign out</button>';
 box.querySelector('#logoutLoka').onclick=async()=>{const r=await fetch('/auth/signout',{method:'POST'});if(r.ok)location.reload()};
 if(state.canClaim){const area=document.createElement('div');box.append(area);
 area.innerHTML='<h3>Link this browser workspace</h3><p>Move this browser’s guest sale listings, buyer inquiries, financing rounds, subscriptions and receipt records to '+esc(state.email)+'. Continue only if these records belong to you.</p><button>Link my records</button><p role="status"></p>';
 const btn=area.querySelector('button');btn.onclick=async()=>{btn.disabled=true;try{const drafts=JSON.parse(localStorage.getItem('loka-market-rounds')||'[]'),published=JSON.parse(localStorage.getItem('loka-market-publishedRound')||'[]')[0]||{};
 const projects=drafts.flatMap((r,i)=>published[base.length+i]?[]:[{name:r[0],sector:r[1],description:r[2],mrr:r[3]}]);await roundApi('claim-account',{projects,claim_sales:true});const keys=Object.keys(localStorage).filter(k=>k.startsWith('loka-market-'));const archive=workspacePrefix+'import-'+Date.now()+'-';for(const k of keys){const v=localStorage.getItem(k),suffix=k.slice('loka-market-'.length);localStorage.setItem(archive+suffix,v);if(localStorage.getItem(workspacePrefix+suffix)===null)localStorage.setItem(workspacePrefix+suffix,v)}for(const k of keys)localStorage.removeItem(k);await accountView()}catch(e){roundMessage(area.querySelector('[role=status]'),e);btn.disabled=false}}}
 const projects=state.archives.flatMap(a=>a.projects);if(projects.length)box.insertAdjacentHTML('beforeend','<h2>Imported draft profiles</h2>'+projects.map(r=>panel('<strong>'+esc(r.name)+'</strong><p>'+esc(r.description)+'</p>'+esc(r.sector)+' · MRR '+fmt(r.mrr))).join(''))
 }catch(e){roundMessage(box,e)}
}


function openStartupDialog(){
 if(document.querySelector('#startup-dialog'))return;
 const dialog=document.createElement('dialog');
 dialog.id='startup-dialog';dialog.setAttribute('aria-labelledby','startup-title');
 dialog.innerHTML=`<form><div class="startup-head"><button type="button" aria-label="Close dialog">×</button><h2 id="startup-title">Add your startup</h2><p>Showcase your revenue on the Loka leaderboard.</p></div>
 <div class="startup-fields"><div data-entry><label>Choose your payment provider<span class="provider-select"><b aria-hidden="true">S</b><select name="provider"><option value="stripe">Stripe</option><option value="manual">Founder disclosure</option></select></span></label>
 <div data-stripe><label>1. Stripe API key<input type="password" name="key" placeholder="rk_live_..." autocomplete="off" required pattern="rk_live_[A-Za-z0-9]{12,256}"></label>
 <a class="key-help" href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noopener"><strong>Create a read-only API key ↗</strong><ol><li>Choose “Create restricted key”.</li><li>Allow read access to account details and subscriptions.</li><li>Keep write permissions off and the key active for updates.</li></ol></a></div>
 <div data-manual hidden><label>Startup name<input name="company" maxlength="100"></label><label>Category<input name="sector" maxlength="80"></label><label>Description<textarea name="description" maxlength="350"></textarea></label><label>Monthly recurring revenue (USD)<input name="mrr" type="number" min="0" step=".01"></label></div>
 <label>2. 𝕏 handle (optional)<input name="handle" placeholder="username" pattern="@?[A-Za-z0-9_]{1,15}" maxlength="16"></label><label class="toggle-line"><input type="checkbox" name="anon" role="switch">Anonymous mode <small title="Hide the submitted X handle. Existing public company records remain visible.">ⓘ</small></label>
 <aside class="profile-option"><strong>Revenue profile</strong><p>Publish dated monthly recurring revenue on your company page.</p></aside></div>
 <div data-proof hidden><label>Company domain<input name="domain" placeholder="yourcompany.com"></label><pre></pre></div><p role="status" aria-live="polite"></p></div>
 <div class="startup-foot"><label class="toggle-line"><input type="checkbox" name="sale" role="switch">List for sale</label><button type="submit">Add startup</button></div></form>`;
 document.body.append(dialog);
 const form=dialog.querySelector('form'),f=form.elements,status=form.querySelector('[role=status]'),submit=form.querySelector('[type=submit]');
 let step=0,busy=false;
 const close=()=>dialog.close();
 dialog.querySelector('[aria-label="Close dialog"]').onclick=close;
 dialog.onclose=()=>{f.key.value='';dialog.remove()};dialog.onclick=e=>{if(e.target===dialog)close()};
 function refresh(){
  const stripe=f.provider.value==='stripe';
  form.querySelector('[data-stripe]').hidden=!stripe;form.querySelector('[data-manual]').hidden=stripe;
  f.key.required=stripe;for(const name of ['company','sector','description','mrr'])f[name].required=!stripe;
  f.handle.disabled=f.anon.checked;submit.disabled=busy||!form.checkValidity();
 }
 form.oninput=refresh;f.provider.onchange=()=>{f.key.value='';refresh()};
 form.onsubmit=async e=>{e.preventDefault();busy=true;refresh();status.textContent='';
 try{
 if(f.provider.value==='manual'){const a=get('rounds'),index=base.length+a.length;a.push([f.company.value.trim(),f.sector.value.trim(),f.description.value.trim(),Number(f.mrr.value),0,0,0]);save('rounds',a);if(!f.anon.checked&&f.handle.value)setObj('startupHandles',index,f.handle.value.replace(/^@/,''));close();navTo((f.sale.checked?'manage/':'claim/')+index);return}
 if(!step){step=1;form.querySelector('[data-entry]').hidden=true;form.querySelector('[data-proof]').hidden=false;f.domain.required=true;submit.textContent='Verify company domain';f.domain.focus();return}
 const domain=new URL('https://'+f.domain.value.trim().replace(/^https?:\/\//i,'')).hostname.toLowerCase().replace(/^www\./,'');
 const action=step===1?'start':'connect';
 const r=await fetch('/api/stripe/'+action+'?domain='+encodeURIComponent(domain),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(step===1?{}:{key:f.key.value,handle:f.anon.checked?'':f.handle.value.replace(/^@/,'')})});
 const data=await r.json();if(!r.ok)throw Error(data.error);
 if(!dialog.open)return;
 if(step===1){step=2;f.domain.readOnly=true;form.querySelector('pre').textContent='DNS TXT record: '+data.record+'\nValue: '+data.value;submit.textContent='Verify & publish';return}
 close();location.hash=f.sale.checked?'sell-picker':'company/'+encodeURIComponent(domain);
 }catch(err){status.textContent=err.message}finally{busy=false;refresh()}};
 refresh();
 dialog.showModal();
}
document.addEventListener('click',e=>{if(e.target.closest('a[href="#add-startup"]')&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();openStartupDialog()}});

function shareMoney(cents){return (cents/100).toLocaleString('en-US',{style:'currency',currency:'USD'})}
function shareStatus(state){return {review:'Awaiting founder review',approved:'Approved · awaiting test receipt',test_settled:'Test receipt recorded'}[state]}
function sharePortfolio(items,hidden){
 if(!items.length)return '';
 const usd=n=>hidden?'••••':shareMoney(n);
 return '<h2>Monthly revenue distributions</h2>'+items.map(x=>panel('<h3>'+esc(x.name)+' · '+esc(x.period)+'</h3><p>'+shareStatus(x.state)+'</p>'+metric('Period receivable',usd(x.due))+metric('Received (test)',usd(x.state==='test_settled'?x.due:0)))).join('');
}
async function renderShareDesk(slot,r){
 const box=document.createElement('section');box.className='panel';slot.append(box);
 async function draw(){
 const {items}=await roundApi(r.id+'/share-months');
 box.innerHTML='<h3>'+esc(r.name)+' · Monthly distributions</h3><p>Local test ledger · '+r.share_bps/100+'% of net receipts.</p><form class="form"><label>Statement month<input type="month" required name="period"></label><label>Test customer receipt (USD)<input required name="gross" type="number" min="0" step=".01"></label><label>Test refund (USD)<input required name="refunds" type="number" min="0" step=".01" value="0"></label><button>Import test ledger</button></form><p role="status"></p>'+items.map(x=>'<section><h4>'+esc(x.period)+' · '+shareMoney(x.pool)+'</h4><p>'+shareMoney(x.gross)+' receipts · '+shareMoney(x.refunds)+' refunds · '+shareStatus(x.state)+'</p>'+(x.state==='review'?'<button data-action="share-approve"':x.state==='approved'?'<button data-action="share-settle"':'')+(x.state==='test_settled'?'':' data-period="'+x.period+'">'+(x.state==='review'?'Approve statement':'Record test payout receipt')+'</button>')+'</section>').join('');
 const f=box.querySelector('form');f.period.value=new Date().toISOString().slice(0,7);
 async function act(btn,action,values){btn.disabled=true;try{await roundApi(r.id+'/'+action,values);await draw()}catch(e){box.querySelector('[role=status]').textContent=e.message;btn.disabled=false}}
 f.onsubmit=e=>{e.preventDefault();act(f.querySelector('button'),'share-import',{period:f.period.value,gross:Math.round(f.gross.value*100),refunds:Math.round(f.refunds.value*100)})};
 box.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>act(b,b.dataset.action,{period:b.dataset.period}));
 }
 try{await draw()}catch(e){roundMessage(box,e)}
}
