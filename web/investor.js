const $ = (id) => document.getElementById(id),
  root = $("app"),
  safe = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const money = (n) =>
  n == null ? "未披露" : "$" + Number(n).toLocaleString("en-US");
let all = [],
  rated = [],
  byId = new Map(),
  owner = "",
  base = {},
  revision = 0,
  queue = Promise.resolve(),
  email = "",
  testCode = "",
  authorize = null,
  stage = "home",
  mobile = "chat",
  query = "",
  active = "",
  ticket = 0,
  failReport = false,
  failShare = false;
const fresh = () => ({
  name: "",
  stage: "name",
  turns: [],
  source: "",
  excerpt: "",
  understanding: "",
  criteria: "",
  version: 0,
  ids: [],
  selected: [],
  report: null,
  status: "",
  browse: false,
});
const canvasPreview = new URLSearchParams(location.search).has("canvas");
let d = fresh();
async function api(path, data) {
  const res = await fetch(
    "/lab/" + path,
    data === undefined
      ? {}
      : {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Loka-Account": owner,
          },
          body: JSON.stringify(data),
        },
  );
  const x = await res.json();
  if (!res.ok) throw Error(x.error || "请求失败，请重试");
  return x;
}
function save() {
  if(canvasPreview)return Promise.resolve();
  const snapshot = structuredClone(d);
  queue = queue
    .catch(() => {})
    .then(async () => {
      const latest = await api("me");
      if (latest.email !== owner) throw Error("账号已变化，请刷新");
      if(latest.state?.investorJourney?.exchangeEdit !== snapshot.exchangeEdit) throw Error("交易所已更新报告，请重新打开画布");
      const r = await api("save", {
        state: { ...latest.state, investorJourney: snapshot },
        revision: latest.revision,
      });
      revision = r.revision;
    });
  queue.catch((err) => notice(err.message));
  return queue;
}
function notice(text) {
  let el = $("status");
  if (el) el.textContent = text;
}
function say(text, mine = false) {
  d.turns.push({ text, mine });
}
function btn(id, label, primary = false) {
  return (
    '<button id="' +
    id +
    '" class="' +
    (primary ? "primary" : "") +
    '">' +
    label +
    "</button>"
  );
}
function on(id, fn) {
  const e = $(id);
  if (e)
    e.onclick = async () => {
      try {
        await fn();
      } catch (err) {
        notice(err.message);
      }
    };
}
function projectLogo(p) {
  return '<span class="project-logo" aria-hidden="true">'+safe(p.name.slice(0,1))+'<img alt="" loading="lazy" src="/company-icon/'+encodeURIComponent(p.id)+'" onerror="this.remove()"></span>';
}
function marketTable(list) {
  return '<div class="table market-scroll"><table><thead><tr><th>#</th><th>Company</th><th>Founder</th><th>MRR</th><th>MoM growth</th><th>Data date</th></tr></thead><tbody>'+list.map((p,i)=>'<tr><td>'+(i+1)+'</td><td><button class="company-open" data-detail="'+safe(p.id)+'">'+projectLogo(p)+safe(p.name)+'</button></td><td>'+safe(p.founder||'—')+'</td><td>'+money(p.mrr)+'</td><td>'+safe(p.growth==null?'—':p.growth+'%')+'</td><td>'+safe(p.date||'—')+'</td></tr>').join('')+'</tbody></table></div>';
}
function home(hasTwin=false) {
  const list=[...rated].sort((a,b)=>b.mrr-a.mrr);
  const markets = [
    {name:"股权募资", title:"Equity rounds", line:"按本轮价格，认购 Agent 公司的股份。", action:"查看开放轮次", url:"/#cashflow-market"},
    {name:"业务买卖", title:"Acquisitions", line:"查看在售业务、经营记录与卖方要价。", action:"浏览在售业务", url:"/#acquire"},
    {name:"现金流融资", title:"Cash flow", line:"以经营回款为依据，为公司筹集资金。", action:"筹备中"}
  ];
  const overview = `<section class="homeOverview" id="products"><header class="folioHead"><h2>探索 Loka</h2><div class="folioSwitch" aria-label="选择交易类型">${markets.map((m,i)=>'<button type="button" data-market-choice="'+i+'" aria-pressed="'+(i===0)+'">'+m.name+'</button>').join("")}</div></header>
<div class="folioPlate"><div id="marketExhibit" class="marketExhibit"></div><div class="folioCopy" id="marketCopy" aria-live="polite"></div></div>
<div class="researchStudios">
<div class="personalStudio"><h3>投资分身</h3><div class="objectStage"><span class="orbHalo" aria-hidden="true"></span><span class="twinExhibit" id="exhibitAvatar"></span></div><button type="button" id="openHomeTwin">${hasTwin?"继续我的研究":"创建我的分身"} <span aria-hidden="true">↗</span></button></div>
<details class="dispatchStudio"><summary><h3>投研分发</h3><span class="objectStage dispatchScene" aria-hidden="true"><span class="mailBack"></span><span class="reportLeaf"><em>LP Research Brief</em><span>Patientdesk.ai</span><b>$50,000</b><small>MRR · 2026.03.21</small></span><span class="mailFront"><i>LP</i></span></span><span class="studioAction">预览公开稿 <span aria-hidden="true">↓</span></span></summary><div class="editionSource"><b>Patientdesk.ai</b><p>创始人披露月经常性收入 5 万美元。简报另列增长情景与待核实事项。</p><a href="/sample-lp.html">阅读完整简报 ↗</a></div></details>
<div class="collectiveStudio"><h3>投研组织</h3><div class="objectStage roomScene"><div class="roomOrbit" aria-hidden="true"></div><span class="roomCore">项目</span><button type="button" data-room-lens="0" aria-pressed="true">证据</button><button type="button" data-room-lens="1" aria-pressed="false">判断</button><button type="button" data-room-lens="2" aria-pressed="false">表决</button></div><a id="studioRoomLink" href="/room.html?projects=patientdesk.ai&amp;view=evidence">带项目核对披露 ↗</a></div></div></section>`;
  root.innerHTML='<div class="filmHome"><section class="filmIntro"><div class="speaker"><i></i>Loka Twin</div><h1>AI-Native <br>Cash Flow Exchange</h1><p>从 Agent 公司的经营披露开始。你的 Twin 会根据你确认的判断筛选项目，陪你核对证据、完成投研报告。</p>'+btn("start",hasTwin?"继续与 Twin 对话":"创建我的 Twin",true)+'</section><section class="filmMarket"><div class="speaker"><i></i>最新项目快照</div><div class="floatingSheet"><div class="grip" aria-hidden="true"></div><div class="sheetTrail"><a class="exchangeCrumb" href="/#cashflow-market" target="_blank" rel="noopener">Round Exchange</a> / 收入榜</div><h2>Revenue leaderboard</h2><label class="searchLine"><input type="search" id="homeSearch" aria-label="搜索公司" placeholder="搜索公司或域名"></label><div class="exchange-native" id="homeRows">'+marketTable(list)+'</div><small>演示数据 · 按披露 MRR 排序</small></div></section></div>'+overview;
  function showMarket(index) {
    const m=markets[index];
    root.querySelectorAll("[data-market-choice]").forEach((el,i)=>el.setAttribute("aria-pressed",String(i===index)));
    $("marketCopy").innerHTML='<h3 lang="en">'+m.title+'</h3><p>'+m.line+'</p>'+(m.url?'<a href="'+m.url+'">'+m.action+' <span aria-hidden="true">↗</span></a>':'<small>'+m.action+'</small>');
    const exhibit=$("marketExhibit");
    if(index===0){
      exhibit.textContent="正在读取融资轮…";
      readRoundSnapshot().then(rounds=>{
        if(!exhibit.isConnected||!root.querySelector('[data-market-choice="0"][aria-pressed="true"]'))return;
        exhibit.innerHTML='<header><b>开放融资轮</b><small>本地演示市场 · USD</small></header>'+rounds.filter(r=>r.allocation>r.confirmed).slice(0,3).map(r=>'<a href="/#financing/'+encodeURIComponent(r.id)+'"><span>'+safe(r.name)+'<small>'+safe(r.sector)+'</small></span><strong>'+money(r.allocation-r.confirmed)+'<small>可认购额度</small></strong></a>').join("");
        if(!exhibit.querySelector("a"))exhibit.insertAdjacentHTML("beforeend","<p>当前没有开放额度。</p>");
      }).catch(()=>{if(root.querySelector('[data-market-choice="0"][aria-pressed="true"]'))exhibit.textContent="融资轮暂未加载，可进入市场查看。"});
    }else if(index===1){
      exhibit.textContent="正在读取挂牌资料…";
      fetch("/api/v1/startups?onSale=true&limit=3").then(r=>{if(!r.ok)throw Error();return r.json()}).then(({data})=>{
        if(!exhibit.isConnected||!root.querySelector('[data-market-choice="1"][aria-pressed="true"]'))return;
        exhibit.innerHTML='<header><b>在售业务</b><small>挂牌样本 · USD</small></header>'+data.map(item=>'<div class="saleSample"><span><strong>'+safe(item.name)+'</strong><small>披露 MRR '+money(item.mrr/100)+'</small></span><span><strong>'+money(item.price/100)+'</strong><small>卖方要价</small></span></div>').join("");
        if(!data.length)exhibit.insertAdjacentHTML("beforeend","<p>目前没有挂牌样本。</p>");
      }).catch(()=>{if(root.querySelector('[data-market-choice="1"][aria-pressed="true"]'))exhibit.textContent="暂时读不到挂牌样本，可进入市场查看。"});
    }else{
      exhibit.innerHTML='<header><b>回款核验</b><small>规划中的交易结构</small></header><ol class="cashSteps"><li><b>经营回款</b><small>合同与收款记录</small></li><li><b>交付支出</b><small>模型调用与人工成本</small></li><li><b>偿付安排</b><small>金额、期限与顺序</small></li></ol>';
    }
  }
  root.querySelectorAll("[data-market-choice]").forEach((el,i)=>el.onclick=()=>showMarket(i));
  showMarket(0);
  const lensActions=["带项目核对披露 ↗","带项目讨论判断 ↗","带项目发起表决 ↗"];
  root.querySelectorAll("[data-room-lens]").forEach((choice,i)=>choice.onclick=()=>{
    root.querySelectorAll("[data-room-lens]").forEach((item,j)=>item.setAttribute("aria-pressed",String(i===j)));
    $("studioRoomLink").textContent=lensActions[i];
    $("studioRoomLink").href="/room.html?projects=patientdesk.ai&view="+["evidence","compare","poll"][i];
  });
  $("exhibitAvatar").append($("twin-avatar"));
  on("openHomeTwin",()=>$("start").click());
  $("homeSearch").oninput=e=>$("homeRows").innerHTML=marketTable(list.filter(p=>(p.name+" "+p.id).toLowerCase().includes(e.target.value.toLowerCase())));
  root.onclick=e=>{const b=e.target.closest("[data-detail]");if(b)detail(b.dataset.detail)};
  on("start", async () => {
    $("avatarPark").append($("twin-avatar"));
    if (owner) await resume();
    else login();
  });
}
function login() {
  root.innerHTML =
    '<section class="welcome"><small>Loka 账户</small><h2>用邮箱继续</h2><form id="auth">' +
    (email
      ? "<p>" +
        safe(email) +
        "</p>" +
        (testCode
          ? "<p>本地测试收件箱 · <b>" + safe(testCode) + "</b></p>"
          : "") +
        '<label>六位验证码<input name="code" required pattern="[0-9]{6}" autocomplete="one-time-code"></label>'
      : '<label>邮箱<input type="email" name="email" required></label>') +
    '<button class="primary">' +
    (email ? "验证并继续" : "获取验证码") +
    '</button></form><p id="status" class="error"></p>' +
    (!email
      ? "<details><summary>体验本地测试账号</summary>" +
        btn("guest", "新用户测试收件箱") +
        " " +
        btn("returning", "已有 Twin 的测试收件箱") +
        "</details>"
      : btn("back", "换个邮箱")) +
    "</section>";
  async function issue(preview, existingTwin) {
    const x = await api("email/" + (preview ? "preview" : "send"), {
      email: $("auth").elements.email.value,
      existingTwin,
    });
    email = x.email;
    testCode = x.previewCode;
    login();
  }
  on("guest", () => issue(true, false));
  on("returning", () => issue(true, true));
  on("back", () => {
    email = "";
    login();
  });
  $("auth").onsubmit = async (e) => {
    e.preventDefault();
    try {
      if (!email) return await issue(false, false);
      await api("email/verify", { email, code: e.target.elements.code.value });
      await resume();
    } catch (err) {
      notice(err.message);
    }
  };
}
async function resume() {
  const u = await api("me");
  owner = u.email;
  base = u.state || {};
  $("identity").textContent = "个人投资工作台";
  if (base.investorJourney) {
    d = Object.assign(fresh(), base.investorJourney);
    for(const [id,n] of Object.entries(d.projectNotes||{}))if(!byId.has(id))byId.set(id,{id,name:n.name,date:n.date,mrr:n.mrr,url:n.source,tags:[]});
    restoreResearchContext();
    if(internalCopy(d.understanding)){d.understanding="";d.stage="material";if(d.excerpt)d.intake=[{words:d.excerpt,name:d.source||"此前资料"}]}
    d.turns=d.turns.filter(t=>t.mine || !internalCopy(t.text));
    for(const turn of d.turns){
      if(!turn.canvasPending)continue;
      if(turn.canvasPending.msg)turn.retryCanvas=turn.canvasPending;
      delete turn.canvasPending;turn.text="上次研究未完成，可以接着生成。";
    }
    stage = "work";
    draw();
    if (d.status === "writing") build();
    if(d.stage==="matching")recommend(d.criteria);
    return;
  }
  root.innerHTML =
    '<section class="welcome"><h2>在本轮研究中使用我的 Twin</h2><p>允许 Loka 查找这个账号的 Twin。找到后，你可以逐条选择本轮可用的资料。</p>' +
    btn("access", "授权查找", true) +
    '<p id="status"></p></section>';
  on("access", async () => {
    authorize = (await api("identity/authorize", {})).twin;
    if (!authorize) {
      stage = "work";
      if (!d.turns.length) say("我们一起看项目吧。先给我起个名字，你想怎么称呼我？");
      draw();
      return;
    }
    d.name=authorize.name;
    d.stage="memoryConsent";stage="work";
    say("我是 "+d.name+"。你希望这次看项目时，用到以前的哪些判断？");
    draw();
  });
}
const aliases = {
  Healthcare: ["医疗", "healthcare"],
  Voice: ["语音", "voice"],
  Enterprise: ["企业", "enterprise"],
  Operations: ["运营", "operations"],
  Data: ["数据工具", "data"],
  Sales: ["销售", "sales"],
  Education: ["教育", "education"],
  Support: ["客服", "support"],
  Productivity: ["生产力", "productivity"],
  Media: ["媒体", "media"],
  "Developer tools": ["开发者", "developer tools"],
};
function match(c) {
  const q = c.toLowerCase().trim(),
    tags = Object.entries(aliases)
      .filter(([, words]) => words.some((w) => q.includes(w)))
      .map(([k]) => k);
  return rated.filter((p) =>
    tags.length
      ? tags.every((t) => p.tags.includes(t))
      : q && [p.name, p.id].some((n) => n.toLowerCase() === q),
  );
}
function action(id, text, kind) {
  return "<button data-" + kind + '="' + safe(id) + '">' + text + "</button>";
}
function listing() {
  const list = all.filter((p) =>
    (p.name + " " + p.id + " " + p.desc)
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    '<div class="list">' +
    '<div class="exchange-native">'+marketTable(list.slice(0,limit))+'</div>' +
    (list.length > limit ? btn("more", "再看 30 家") : "") +
    (list.length ? "" : "没有搜索结果") +
    "</div>"
  );
}
let limit = 30;
function browse() {
  return (
    "<details " +
    (d.browse ? "open" : "") +
    ' id="directory"><summary>浏览 Exchange 项目库 · ' +
    all.length +
    ' 家</summary><label>搜索公司<input id="search" value="' +
    safe(query) +
    '"></label><div id="list">' +
    listing() +
    "</div></details>"
  );
}
function detail(id) {
  const p = byId.get(id);
  const content =
    "<h2>" +
    safe(p.name) +
    "</h2><p>" +
    safe(p.desc) +
    "</p><p>披露 MRR　" +
    money(p.mrr) +
    "<br>数据日期　" +
    safe(p.date || "未披露") +
    "</p>" +
    (p.url
      ? '<p><a target="_blank" rel="noopener" href="' +
        safe(p.url) +
        '">查看原始来源 ↗</a></p>'
      : "") +
    '<p><company-contact domain="'+safe(p.id)+'"></company-contact></p><a href="/#company/' +
    encodeURIComponent(p.id) +
    '" target="_blank" rel="noopener">打开 Exchange 完整项目页及意向入口 ↗</a>';
  const surface = $("exchangeSurface");
  if (surface || $("chatPane")) {
    let panel = $("canvasCompany");
    const desk=$("chatPane").closest(".desk");
    const alongside=matchMedia("(min-width: 900px)").matches && !desk.classList.contains("split");
    const chat=$("chatPane");
    const trigger=document.activeElement;
    if (!panel) {
      panel=document.createElement("section");panel.id="canvasCompany";
      panel.returnFocus=trigger;panel.returnScroll=chat.scrollTop;
    }
    const buttons=[...chat.querySelectorAll("[data-detail]")];
    const source=buttons.find(b=>b.dataset.detail===id&&b.getClientRects().length);
    for(const b of buttons){
      if(b.dataset.detail===id)b.setAttribute("aria-current","true");
      else b.removeAttribute("aria-current");
    }
    panel.classList.toggle("evidenceRail",alongside);
    (alongside?desk:surface || $("turns")).append(panel);
    const siblings=(d.ids.includes(id)?d.ids:[...rated].sort((a,b)=>b.mrr-a.mrr).map(x=>x.id));
    const i=siblings.indexOf(id);
    panel.innerHTML = '<button type="button" aria-label="收起项目详情">收起详情 ↑</button><div class="sheetTrail"><a class="exchangeCrumb" href="/#cashflow-market" target="_blank" rel="noopener">Round Exchange</a> / 项目披露</div>'+content+
      (i>=0 && siblings.length>1?'<nav class="evidenceNav" aria-label="切换项目"><button data-prev '+(i===0?'disabled':'')+'>上一家</button><span>'+(i+1)+' / '+siblings.length+'</span><button data-next '+(i===siblings.length-1?'disabled':'')+'>下一家</button></nav>':'');
    let chart=$("canvasRevenue");
    if(!chart){chart=document.createElement("section");chart.id="canvasRevenue"}
    if(alongside && surface){surface.before(chart)}else{panel.querySelector("nav")?panel.querySelector("nav").before(chart):panel.append(chart)}
    drawMrrTrend(chart,p.history||[],money,safe);
    chart.querySelector("h2").textContent=p.name+" · 月经常性收入";
    panel.tabIndex=-1;
    panel.querySelector("button").onclick=()=>{
      chart.remove();panel.remove();for(const b of buttons)b.removeAttribute("aria-current");
      chat.scrollTop=panel.returnScroll;
      if(panel.returnFocus?.isConnected)panel.returnFocus.focus({preventScroll:true});
    };
    const prev=panel.querySelector("[data-prev]"),next=panel.querySelector("[data-next]");
    if(prev)prev.onclick=()=>detail(siblings[i-1]);
    if(next)next.onclick=()=>detail(siblings[i+1]);
    panel.focus({preventScroll:true});
    if(alongside && surface){
      const desiredTop=Math.min(innerHeight*.39,innerHeight-chart.offsetHeight-80);
      chat.scrollTop+=chart.getBoundingClientRect().top-Math.max(60,desiredTop);
      const railOffset=chart.getBoundingClientRect().top-desk.getBoundingClientRect().top-parseFloat(getComputedStyle(desk).paddingTop);
      panel.style.marginTop=Math.max(0,Math.min(railOffset,innerHeight-panel.offsetHeight-60))+"px";
    }else panel.scrollIntoView({block:"nearest"});
    return;
  }
  $("detail").querySelector("div").innerHTML=content;
  $("detail").showModal();
}
function internalCopy(value){
  return /person.s private mirror|approved excerpt|place the full observation|write one short tentative|treat the notes as evidence/i.test(value||"");
}
let visibleSources=false;
function marketRail(){
  const current=(d.researchContext||[]).map(id=>byId.get(id)).filter(Boolean);
  if(current.length){
    const disclosures=current.map(p=>'<button class="sourceFile" data-detail="'+safe(p.id)+'">'+projectLogo(p)+'<span><strong>'+safe(p.name)+'</strong><small>'+safe(p.date)+' · '+(p.history?.length||0)+' 条收入披露</small></span><em>↗</em></button>').join("");
    return '<aside id="marketRail" class="sourceFiles"><header><div><a class="railMarketLink" href="/#cashflow-market" target="_blank" rel="noopener">Round Exchange ↗</a><h2>研究资料</h2></div><span>'+current.length+' 家</span><button type="button" class="railToggle" aria-label="'+(visibleSources?'收起':'展开')+'研究资料" aria-expanded="'+visibleSources+'">'+(visibleSources?'收起':'展开')+'</button></header><div class="railBody">'+disclosures+'</div><footer>选择公司可核对日期与原始资料。</footer></aside>';
  }
  if(d.turns.some(t=>t.marketView))return "";
  const ranked=[...rated].filter(p=>p.mrr!=null).sort((a,b)=>b.mrr-a.mrr);
  return '<aside id="marketRail"><header><div><a class="railMarketLink" href="/#cashflow-market" target="_blank" rel="noopener">Round Exchange ↗</a><h2>交易所收入榜</h2></div><span>MRR · USD</span></header><div class="railBody">'+ranked.map((p,i)=>'<button type="button" data-detail="'+safe(p.id)+'"><em>'+String(i+1).padStart(2,"0")+'</em>'+projectLogo(p)+'<strong>'+safe(p.name)+'</strong><b>'+money(p.mrr)+'</b></button>').join('')+'</div><footer>按披露 MRR 排序 · 项目快照</footer></aside>';
}
async function readAttachment(file) {
  if (!file || d.stage !== "material") return;
  const progress = $("status");
  try {
    if (file.size > 100000 || !/\.(md|txt|ics|eml)$/i.test(file.name))
      throw Error("支持 TXT、MD、EML、ICS，每份最多 100 KB。");
    progress.textContent = "正在读 " + file.name + "…";
    const raw = await file.text();
    if (!progress.isConnected || d.stage !== "material") return;
    const words = /\.(ics|eml)$/i.test(file.name) ? exportPassage(file.name,raw) : raw;
    if (!words.trim()) throw Error("文件里没有可读取的文字。");
    say("已分享附件 · " + file.name, true);
    await review(words,file.name);
  } catch (error) {
    progress.textContent = "读取失败。" + error.message;
    $("file").value = "";
  }
}
async function review(text, name) {
  if (!text.trim()) throw Error("没有读到文字，请重新选择文件或直接说一段。");
  const notes=d.intake ||= [];
  const before=notes.length;
  const parts=text.split(/[。！？!?；;\n]+|(?<=\.)\s+/u).map(x=>x.trim()).filter(x=>x.length>=6);
  for(const part of parts){
    const words=part.slice(0,500);
    if(!notes.some(n=>n.words===words))notes.push({name,words});
  }
  const recent=notes.slice(-8);
  const enough=recent.length>=2 && recent.reduce((sum,n)=>sum+n.words.length,0)>=64;
  const ask=()=>{
    if(notes.length===before){say("可以接着上一个项目说，或者发一段笔记给我。");return}
    say(name==="你在对话里讲述的经历"?"这段经历已留在你的 Twin 里。":"已读 "+name+"，保留了 "+(notes.length-before)+" 段原文。");
  };
  const revision=d.intakeRevision=(d.intakeRevision||0)+1;
  if(!enough){ask();draw();await save();return}
  draw();await save();
  let result;
  try{result=await api("twin/investor-summary",{notes:recent.map(n=>n.words)})}catch{}
  if(revision!==d.intakeRevision || d.stage!=="material")return;
  const origin=recent.find(n=>result?.quote && n.words.includes(result.quote));
  if(result?.ready && origin && !internalCopy(result.summary)){
    d.source=origin.name;d.excerpt=result.quote;d.understanding=result.summary;d.stage="understand";
    say("我把你的原话和我的理解放在一起。你可以先看看收入榜，再决定是否按这个判断找项目。");
    if(!d.turns.some(t=>t.marketView)){
      d.turns.at(-1).marketView={key:crypto.randomUUID(),query:"",ids:[],mode:"list"};
    }
  }else if(result){ask()}else{say("资料已经收好，暂时没能整理成摘要。你可以继续补充。")}
  draw();await save();
}
function renewalContact(row){
  if(!row.loaded||row.metric)return "";
  return ' <button type="button" class="renewalContact" data-renewal-contact="'+safe(row.id)+'">Ask '+safe(byId.get(row.id).name)+' for renewal figures <span aria-hidden="true">↗</span></button>';
}
function renewalComparison(batch){
  const rows=batch.focus.map(id=>batch.catalog.find(r=>r.id===id)).filter(Boolean);
  const cell=(row,field)=>{
    const p=byId.get(row.id),m=row.metric;
    if(field==="公司")return '<strong id="left-'+safe(p.id)+'">'+safe(p.name)+'</strong><p><company-contact domain="'+safe(p.id)+'"></company-contact></p>';
    if(field==="客户续费")return m?safe(m.month)+' · '+m.amount+' / '+m.total+' 家续费':row.loaded?'未披露':'档案暂不可用';
    if(field==="已知收入")return safe(p.date)+' · MRR '+money(p.mrr)+' <a href="'+safe(p.url)+'" target="_blank" rel="noopener">原始披露 ↗</a>';
    if(m)return '<a href="'+safe(m.source)+'" target="_blank" rel="noopener">核对统计周期与定义 ↗</a>';
    return (p.history?.length>1?'多期 MRR 无法区分续费与新客。':'单期 MRR 无法判断客户是否继续付费。')+'需补同一批到期及再次付费的客户数。'+renewalContact(row);
  };
  return '<section id="renewalEvidence" class="exchangeWork"><small>Twin / '+(rows.length===1?'项目研究':'同口径对比')+'</small><h2>客户有没有继续付钱？</h2><div class="renewCompare">'+['公司','客户续费','已知收入','待核实'].map(field=>'<div style="--companies:'+rows.length+'"><b>'+field+'</b>'+rows.map(r=>'<span>'+cell(r,field)+'</span>').join('')+'</div>').join('')+'</div><details '+(rows.length===1?'open':'')+'><summary>选择对照项目</summary><div class="renewChoices">'+batch.catalog.filter(r=>!batch.focus.includes(r.id)).map(r=>'<button type="button" data-detail="'+safe(r.id)+'">'+safe(byId.get(r.id).name)+'</button>').join('')+'</div></details>'+(d.stage==="approved"?'':btn("approvePicks","确认继续看，生成投研报告",true))+'</section>';
}
function focusRenewalProject(id){
  const batch=d.renewalBatch;
  if(batch && !batch.catalog)batch.catalog=batch.rows;
  if(!batch?.catalog?.some(row=>row.id===id)||!["reviewPicks","approved"].includes(d.stage))return false;
  if(d.stage==="approved"){if(batch.focus?.includes(id)){focusProject(id,"right");return true}++ticket;d.version++;d.report=null;d.selected=[];d.status="";d.stage="reviewPicks";d.approved=null;d.sharePermission=null;d.autoStudyVersion=d.version;mobile="chat"}
  const previous=batch.focus||[];
  batch.focus=previous.includes(id)?previous:[...previous.slice(0,1),id];
  d.draftIds=[...batch.focus];active=id;
  draw();$("renewalEvidence")?.scrollIntoView({block:"nearest"});save();return true;
}
function renewalEvidence(){
  const batch=d.renewalBatch;
  if(!batch || !["reviewPicks","feedback","condition","matching"].includes(d.stage))return "";
  if(batch.focus?.length && d.stage==="reviewPicks")return renewalComparison(batch);
  return '<section id="renewalEvidence" class="exchangeWork"><small>Round Exchange / 经营证据</small><h2>客户有没有继续付钱？</h2><p>'+safe(batch.caption)+'</p>'+batch.rows.map(row=>{
    const p=byId.get(row.id),m=row.metric;
    return '<article class="renewalRow"><h3><button class="renewName" data-detail="'+safe(p.id)+'">'+safe(p.name)+'</button></h3><p>'+safe(row.reason || p.desc)+'</p><strong>'+
      (m?safe(m.month)+' 客户续费率 '+(100*m.amount/m.total).toFixed(1)+'%':'客户续费率 · '+(row.loaded?'档案未披露':'资料暂未读到'))+'</strong><p>'+
      (m?'到期 '+safe(m.total)+' 家，续费 '+safe(m.amount)+' 家。':'收入披露：'+safe(p.date)+'，MRR '+money(p.mrr)+'。'+((p.history||[]).length>1?'可对照 '+p.history.length+' 个收入观测点，但无法区分老客户续费和新增客户付款。':'只有一个收入观测点，无法跟踪同一批客户。')+'待核实：本期多少客户到期，其中多少再次付款。')+
      renewalContact(row)+'</p><a target="_blank" rel="noopener" href="'+safe(m?.source||p.url)+'">'+(m?'核对续费披露':'核对收入披露')+' ↗</a> · '+safe(m?.published||p.date)+' · <button type="button" data-detail="'+safe(p.id)+'">项目详情</button></article>'
  }).join("")+(d.stage==="reviewPicks"?'<div class="actions">'+btn("approvePicks","继续研究这批项目",true)+btn("declinePicks","这批不合适")+'</div>':'')+'</section>';
}
async function screenRenewal(words,revisionReason){
  const revision=++d.version;
  cancelCanvas();setResearchContext([]);d.report=null;d.approved=null;d.selected=[];d.sharePermission=null;d.status="matching";d.stage="matching";
  d.savedResearch=null;
  const previous=d.renewalBatch;
  const excluded=revisionReason?[...new Set([...(previous?.excluded||[]),...(previous?.rows||[]).map(r=>r.id)])]:[];
  d.criteria=revisionReason?d.criteria+"；"+words:words;
  d.renewalBatch={rows:[],excluded,caption:"正在核对榜单项目的经营档案…"};draw();
  try{
    const pool=await Promise.all(rated.filter(p=>!excluded.includes(p.id)).map(async p=>{
      try{const res=await fetch("/details/"+encodeURIComponent(p.id)+".json");if(!res.ok)throw Error();
        const data=await res.json();return {id:p.id,loaded:true,metric:(data.operating||[]).find(m=>m.kind==="renewal"&&m.total>0&&m.amount>=0&&m.amount<=m.total)||null}
      }catch{return {id:p.id,loaded:false,metric:null}}
    }));
    let rows=pool.sort((a,b)=>Number(!!b.metric)-Number(!!a.metric)||(byId.get(b.id).history||[]).length-(byId.get(a.id).history||[]).length);
    if(revisionReason){
      const result=await api("twin/recommend",{criteria:words,memory:"本轮关心续费。",feedback:[{excluded,reason:words}]});
      rows=result.picks.flatMap(p=>{const row=pool.find(r=>r.id===p.id);return row?[{...row,reason:p.why}]:[]});
    }
    if(revision!==d.version)return;
    if(/(?:必须|只看|一定要).{0,12}(?:披露|有|公开).{0,8}(?:续费率|续约率)/.test(d.criteria))rows=rows.filter(r=>r.metric);
    const count=pool.filter(r=>r.metric).length;
    rows=rows.slice(0,3);d.ids=rows.map(r=>r.id);d.draftIds=[...d.ids];d.matches=rows.map(r=>({id:r.id,why:r.reason||"先核对经营披露，再判断续费。",evidence:byId.get(r.id).date+" MRR "+money(byId.get(r.id).mrr)}));
    d.renewalBatch={rows,catalog:pool,excluded,caption:(revisionReason?'已按「'+words+'」重新筛选。':'优先查有续费披露的公司，其次看收入历史较完整的公司。')+'可查范围 '+pool.length+' 家，其中 '+count+' 家有可计算的客户续费率。'};
    d.stage=rows.length?"reviewPicks":"condition";d.autoStudyVersion=revision;
    say(rows.length?'我把能核对的证据和缺口放在下面。哪家值得追问？也可以告诉我这批不合适。':'按这个要求没有找到符合的公司。你想调整哪个条件？');
  }catch{if(revision!==d.version)return;d.renewalBatch=previous;d.stage=previous?"feedback":"condition";say("这次没有读完项目资料。可以再发一次刚才的条件。")}
  d.status="";draw();await save();$("renewalEvidence")?.scrollIntoView({block:"nearest"});
}
function exchangeSurface(){
  if(!["condition","matching","reviewPicks","approved","feedback"].includes(d.stage))return "";
  if(d.stage==="approved" && d.renewalBatch?.focus?.length)return renewalComparison(d.renewalBatch);
  if(d.renewalBatch && d.stage!=="approved")return renewalEvidence();
  const ranked=marketTable([...rated].sort((a,b)=>b.mrr-a.mrr));
  const showRank=["condition","matching"].includes(d.stage);
  return '<section id="exchangeSurface" class="exchangeWork"><div class="grip" aria-hidden="true"></div><div class="sheetTrail"><a class="exchangeCrumb" href="/#cashflow-market" target="_blank" rel="noopener">Round Exchange</a> / '+(d.version?'第 '+d.version+' 轮研究':'经营披露快照')+'</div>'+
    (d.turns.some(t=>t.marketView)?"":showRank?'<h3>现金流交易所 · 收入排行榜</h3><div class="exchange-native">'+ranked+'</div>':'<details><summary>查看原始收入榜</summary><div class="exchange-native">'+ranked+'</div></details>')+
    (d.stage==="feedback"?'<h3>这批项目已搁置</h3><p>'+d.ids.map(id=>safe(byId.get(id)?.name)).join(" · ")+'</p>':candidates())+browse()+'</section>';
}
function rejectBatch(){
  ++ticket;setResearchContext([]);d.stage="feedback";d.report=null;d.selected=[];d.approved=null;d.sharePermission=null;d.status="";mobile="chat";
  say("哪一点不合适？告诉我想避开什么，或者更想看到哪种生意。我会保留这轮的上下文，重新查交易所。");
  draw();$("message")?.focus();save();
}
async function routeConversation(msg){
  if(d.stage==="memoryConsent"){say("请在上面的资料里选出本次可用的判断，也可以留空，直接确认。");draw();return true}
  if(["condition","reviewPicks","approved","feedback"].includes(d.stage) && /走势|收入曲线|收入图|月收入记录|MRR history|revenue chart/i.test(msg)){
    const hits=rated.filter(project=>msg.toLowerCase().includes(project.name.toLowerCase()));
    const project=hits.length===1?hits[0]:!hits.length&&d.ids.length===1?byId.get(d.ids[0]):null;
    if(!project){say("你想看哪一家公司的收入记录？把公司名和“走势”一起告诉我。");draw();await save();return true}
    const count=project.history?.length||0;
    say(project.name+" 有 "+count+" 条注明日期的收入披露。"+(count===1?"目前只能核对这一个点。":"点图上的记录，可以查看当时的金额和出处。"));
    draw();detail(project.id);await save();return true;
  }
  if(d.stage==="name"){
    const name=msg.replace(/^(?:你叫|就叫|叫你)/,"").trim();
    if(!name || name.length>48){say("给我一个 1 到 48 个字符的名字就好。");draw();return true}
    d.name=name;d.stage="material";say("我是 "+name+"。");draw();await save();return true;
  }
  if(d.stage==="material"){await review(msg,"你在对话里讲述的经历");return true}
  if(d.stage==="understand"){
    if(/^(这句像我|像我|对|是的|确认)[。！! ]*$/.test(msg)){$("useInsight").click();return true}
    if(/这句不留|别记|不要保留/.test(msg)){$("drop").click();return true}
    if(/改成|更准确|我的意思/.test(msg)){d.understanding=msg;say("我已按你刚才的表述修正。你可以确认，也可以再改。");draw();await save();return true}
  }
  if(["matching","reviewPicks","approved"].includes(d.stage)&&/不合适|不太合适|不符合|不想看|不对口|换一批|都不行|不是我想|重新筛/.test(msg)){
    ++d.version;rejectBatch();return true;
  }
  if(d.stage==="feedback"){
    d.feedbackHistory??=[];d.feedbackHistory.push({prior:d.criteria,excluded:[...d.ids],reason:msg});
    say("我会按这条反馈重筛："+msg);
    await recommend(msg);return true;
  }
  if(d.stage==="condition"&&!/[?？]|为什么|怎么看|比较|解释/.test(msg)){await recommend(/刚才的判断/.test(msg)?d.understanding:msg);return true}
  if(d.stage==="reviewPicks" && d.sharedKey && /(?:大家|同事|投票).*(?:选中|选的|投过|结果).*(?:报告|研究)|按投票结果/.test(msg)){
    try{
      const room=await api("room/read",{key:d.sharedKey});
      const votes=new Set(Object.values(room.votes).map(v=>v.id));
      const picks=d.ids.filter(id=>votes.has(id));
      if(!picks.length)say("这轮还没有人投票。你可以自己选择想研究的公司。");
      else{d.draftIds=picks;say("已按共同评审选中 "+picks.map(id=>byId.get(id).name).join("、")+"。请确认是否把它们写进报告。")}
    }catch{say("暂时读不到评审结果。可以重试，也可以继续自己选。")}
    draw();await save();return true;
  }
  if(d.stage==="reviewPicks" && /一起评审|大家投票|共同评审|一起选|发起投票|同事.*选|vote together/i.test(msg)){
    say("我们把候选放在同一张投票板上。你可以把评审链接发给同事，只分享这批项目和大家的选择。");
    draw();await save();await root.querySelector("loka-review")?.open();return true;
  }
  if(d.stage==="reviewPicks"&&/确认这批|就这几家|生成报告|先研究这|这批可以/.test(msg)){$("approvePicks").click();return true}
  return false;
}
let guideKey="",guideRequest=0,guideResult=null;
function updateGuide(force=false){
  const host=$("twinGuide");
  const options={name:["name_twin"],material:["speak","attach","browse"],understand:["revise","use"],feedback:["scope","browse"],
    condition:["scope","browse"],reviewPicks:["inspect","compare"],approved:["compare","public_preview"]};
  const afterShare=d.stage==="approved" && d.lastDistribution?.stamp===stamp();
  const actions=afterShare?["inspect","compare"]:options[d.stage];
  if(!host||!actions||(!d.name&&d.stage!=="name")||canvasPreview||!owner){guideRequest++;guideKey="";guideResult=null;return}
  const ids=(d.researchContext?.length?d.researchContext:d.ids||[]).slice(0,3);
  const latest=(d.stage==="material"?d.intake?.at(-1)?.words:d.turns.at(-1)?.text)||"";
  const key=JSON.stringify([owner,d.stage,d.version,ids,d.intake?.length,d.stage==="approved"&&d.status==="ready",d.receipt?.key,d.stage==="approved"?latest:""]);
  if(d.turns.some(t=>t.canvasPending)||d.status==="writing")return;
  function paint(result){
    const target=$("twinGuide");if(!target||key!==guideKey)return;
    target.replaceChildren();
    if(!result)return;
    const message=document.createElement("p");
    const invitation=result.reflection?.question||result.message;
    if(!/用户姓名|latest|name_twin|用[‘“\x27]speak|作为投资人Twin|根据用户最新/.test(invitation)){message.textContent=invitation;target.append(message)}
    if(result.reflection?.question){
      for(const direction of result.reflection.directions){
        const start=document.createElement("button");start.type="button";start.textContent=direction+"…";
        start.onclick=()=>{
          const field=$("message");if(!field)return;
          field.setRangeText(direction,field.selectionStart,field.selectionEnd,"end");
          field.dispatchEvent(new Event("input"));field.focus();
        };target.append(start);
      }
    }
    for(const action of result.actions){
      if(action.key==="name_twin"){
        const form=document.createElement("form"),input=document.createElement("input"),submit=document.createElement("button");
        input.setAttribute("aria-label","Twin 的名字");input.placeholder="Twin 的名字";input.maxLength=32;input.required=true;
        submit.textContent=action.label;submit.type="submit";form.append(input,submit);
        form.onsubmit=e=>{e.preventDefault();const name=input.value.trim();if(!name)return;
          const field=$("message");field.value="叫你 "+name;field.dispatchEvent(new Event("input"));$("talk").requestSubmit()};
        target.append(form);continue;
      }
      const button=document.createElement("button");button.type="button";button.textContent=action.label;
      button.dataset.guideAction=action.key;button.onclick=()=>{
        if(key!==guideKey)return;
        if(action.key==="attach")$("file")?.click();
        else if(action.key==="use")$("useInsight")?.click();
        else if(action.key==="revise")$("edit")?.click();
        else if(action.key==="browse")directMarketCanvas("打开收入榜");
        else if(action.key==="inspect"&&ids[0])detail(ids[0]);
        else if(action.key==="compare"&&ids.length){setResearchContext(ids);generateSurface("对照这些公司的披露收入，并列出下一步需要核实的问题",ids)}
        else if(action.key==="public_preview"){mobile="report";draw();$("channel")?.scrollIntoView({block:"center"})}
        else $("message")?.focus();
      };target.append(button);
    }
  }
  if(!force&&key===guideKey){paint(guideResult);return}
  guideKey=key;guideResult=null;const ticket=++guideRequest;
  api("twin/guide",{stage:afterShare?"after_share":d.stage,latest,recent_note:d.stage==="feedback"?d.criteria:d.intake?.at(-1)?.words,criterion:d.criteria,actions,ids}).then(result=>{
    if(ticket!==guideRequest||!$("twinGuide")||d.status==="writing"||d.turns.some(t=>t.canvasPending))return;
    guideResult=result;paint(result);
    if(d.stage==="reviewPicks" && result.study && ids.length && d.autoStudyVersion!==d.version &&
       !d.turns.some(t=>t.canvasPending || t.surface?.version===d.version)){
      d.autoStudyVersion=d.version;
      const names=ids.map(id=>byId.get(id)?.name).filter(Boolean).join("、");
      generateSurface(result.study+"。请覆盖本轮候选 "+names+"，每家的已披露事实和待查事项分开呈现。",ids);
    }
  }).catch(()=>{if(ticket===guideRequest&&$("twinGuide")){
    const retry=document.createElement("button");retry.textContent="重新获取 Twin 的建议";retry.onclick=()=>updateGuide(true);$("twinGuide").replaceChildren(retry);
  }});
}
function controls() {
  if(d.stage==="memoryConsent" && authorize)return '<section id="memoryConsent" class="memoCanvas"><div class="grip"></div>'+authorize.memories.map((m,i)=>'<label><input type="checkbox" value="'+i+'"> '+safe(m.text)+'</label>').join('')+btn("use","确认本轮资料",true)+'</section>';

  if(d.stage==="feedback")return "";
  if(d.stage==="matching")return '<p role="status">Twin 正在将本轮条件与项目披露逐家对照…</p>';
  if(d.stage==="reviewPicks")return '<p>本轮筛选依据：'+safe(d.criteria)+'</p>';
  if(d.stage==="approved")return '<p>本轮研究依据：'+safe(d.criteria)+'</p>'+btn("declinePicks","重新筛选");

  if (d.stage === "name") return "";
  if (d.stage === "material" && !d.turns.some(t=>t.marketView)) return btn("browseWithTwin","一起看收入榜");
  if (d.stage === "material") return "";
  if (d.stage === "understand")
    return (
      "<small>已读取 · " +
      safe(d.source) +
      "</small><blockquote>" +
      safe(d.excerpt) +
      "</blockquote><p>" +
      safe(d.understanding) +
      '</p><div class="actions">' +
      btn("useInsight","按这个方向看项目",true) +
      btn("edit", "改一下") +
      btn("drop", "继续聊聊") +
      '</div><div id="correction"></div>'
    );
  return (
    '<p class="note">在对话中说出本轮判断后，Twin 会筛选项目，并标出所用的披露证据。</p>'

  );
}
async function recommend(criteria){
  d.renewalBatch=null;
  const revision=++d.version;
  ticket++; setResearchContext([]);d.savedResearch=null;d.criteria=criteria;d.selected=[];d.ids=[];d.report=null;d.status="matching";d.stage="matching";d.browse=false;d.approved=null;mobile="chat";draw();await save();
  try{
    const history=d.feedbackHistory||[];
    const result=await api("twin/recommend",{criteria,memory:d.understanding,feedback:history.slice(-4)});
    if(revision!==d.version)return;
    const excluded=new Set(history.flatMap(h=>h.excluded));
    d.matches=result.picks.filter(x=>rated.some(p=>p.id===x.id)&&!excluded.has(x.id));d.ids=d.matches.map(x=>x.id);d.sharedKey=null;
    d.draftIds=[...d.ids];d.stage=d.ids.length?"reviewPicks":"condition";
    say(d.ids.length?"我找到了 "+d.ids.length+" 家有公开资料支持的公司。你想研究这批项目吗？":"这轮没有找到证据足够的公司。你想放宽哪项要求？");
    if(d.ids.length)d.turns[d.turns.length-1].researchTrace=[...d.ids];
  }catch{if(revision!==d.version)return;d.stage="condition";say("这次分身筛选没有完成，可以保留本轮条件重试。")}
  d.status="";draw();await save();
}
function reason(p) {
  const note=d.projectNotes?.[p.id];if(note)return note.question+" · "+note.fact+" "+note.gap;
  if(d.savedResearch?.ids.includes(p.id))return "你在研究画布上选中了这家公司，确认将它写进本轮报告。";
  const result=d.matches?.find(x=>x.id===p.id);
  if(result)return result.why+" · 项目原文："+result.evidence;
  const rule = d.rules?.find((m) => m.tags.some((t) => p.tags.includes(t)));
  if (rule)
    return (
      "你选择了「" +
      rule.text +
      "」，该项目档案中对应的是 " +
      rule.tags.filter((t) => p.tags.includes(t)).join(" / ") +
      "。"
    );
  return (
    "本轮选择「" +
    d.criteria +
    "」，该项目的公开档案列有 " +
    p.tags.join(" / ") +
    "。"
  );
}
function researchBallot() {
  if(d.stage!=="reviewPicks")return "";
  const picked=d.draftIds || d.ids;
  return '<fieldset class="researchBallot"><legend>哪些公司放进报告？</legend>'+d.ids.map(id=>{
    const selected=picked.includes(id);
    return '<button type="button" data-ballot="'+safe(id)+'" aria-pressed="'+selected+'"><strong>'+safe(byId.get(id).name)+'</strong><span>'+(selected?'✓ 研究':'暂缓')+'</span></button>';
  }).join('')+'</fieldset>';
}
function candidates() {
  if (!d.version || d.stage === 'matching') return "";
  return (
    "<h3>本轮候选 · " +
    d.ids.length +
    "</h3><p>已检查 " +
    rated.length +
    " 家有经营披露的项目，留下 " +
    d.ids.length +
    " 家。" +
    (!d.ids.length
      ? "当前档案中没有支持这项条件的记录，可以换个条件继续。"
      : "") +
    "</p>" + researchBallot() + (d.stage==="reviewPicks"?'<loka-review></loka-review>':"") +
    d.ids
      .map((id) => {
        const p = byId.get(id);
        return (
          '<article id="left-' +
          safe(id) +
          '" class="row" data-active="' +
          (active === id) +
          '"><div class="ticker"><strong>' +
          safe(p.name) +
          "</strong><small>" +
          money(p.mrr) +
          " MRR</small></div><p>" +
          safe(d.matches?.find(match=>match.id===id)?.why || reason(p)) +
          '</p>' + (d.matches?.find(match=>match.id===id)?.evidence ? '<details class="trace"><summary>查看匹配依据</summary><blockquote>'+safe(d.matches.find(match=>match.id===id).evidence)+'</blockquote></details>' : '') + '<div class="actions">'  +
          action(id, "经营数据与证据", "detail") +
          (d.stage==="reviewPicks" ? "" : d.selected.includes(id)
            ? action(id, "定位报告", "right") + action(id, "移出对比", "remove")
            : action(id, "加入对比", "add")) +
          "</div></article>"
        );
      })
      .join("") + (d.stage==="reviewPicks"?'<div class="box"><label><input type="checkbox" id="autoOnce">报告完成后将公开摘要分享到本地模拟社交频道</label><div class="actions">'+btn("approvePicks","确认这些项目，生成报告",true)+btn("declinePicks","暂不确认，调整条件")+'</div></div>':"")
  );
}
function stamp() {
  return JSON.stringify([
    d.version,
    d.selected.map((id) => [id, byId.get(id)?.date]),
    ...(d.savedResearch?[d.savedResearch.edition]:[]),
  ]);
}
function researchPublicationCurrent(){
  const saved=d.savedResearch;
  if(!saved?.key)return true;
  const source=d.turns.find(turn=>turn.surface?.key===saved.key)?.surface;
  if(!source||source.version!==d.version)return false;
  const editing=d.turns.some(turn=>turn.canvasPending?.version===d.version &&
    saved.ids.length===turn.canvasPending.ids.length &&
    saved.ids.every(id=>turn.canvasPending.ids.includes(id)));
  return !editing && JSON.stringify(source.spec)===JSON.stringify(saved.spec);
}
function syncPublishState(){
  const publish=$("publish"),status=$("researchRevisionNotice");
  if(!publish||!status)return;
  const current=researchPublicationCurrent();
  publish.disabled=!current;status.hidden=current;
}
function publicText() {
  return d.selected
    .map((id) => {
      const p = byId.get(id);
      return (
        p.name + " · 披露 MRR " + money(p.mrr) + "（" + p.date + "） " + p.url
      );
    })
    .join("\n");
}
async function build() {
  const seq = ++ticket,
    key = stamp();
  d.status = d.selected.length ? "writing" : "empty";
  draw();
  save();
  if (!d.selected.length) return;
  let plan=null,planningFailed=false;
  if(!failReport&&!canvasPreview){
    try{plan=await api("twin/brief-plan",{ids:d.selected,criterion:d.criteria,study:d.savedResearch?.spec.title})}
    catch{planningFailed=true}
  }
  if (seq !== ticket || key !== stamp()) return;
  if (failReport || planningFailed) {
    failReport = false;
    d.status = "failed";
  } else {
    const valuations = Object.fromEntries(d.selected.filter(id => d.report?.version === d.version && d.report.valuations?.[id])
      .map(id => [id, d.report.valuations[id]]));
    d.report = {
      valuations, key,
      ids: [...d.selected],
      version: d.version,
      dates: d.selected.map((id) => byId.get(id).date),plan,
    };
    d.status = "ready";
    if(d.sharePermission===key && researchPublicationCurrent()){
      d.receipt={key,at:new Date().toISOString(),text:publicText()};d.sharePermission=null;
      say("本轮公开稿已自动送到本地模拟社交频道。下一步可以查 "+byId.get(d.selected[0]).name+" 披露收入的来源。");
    }
  }
  draw();
  save();
}
function savedStudyNotes(p){
  const study=d.savedResearch;
  if(!study?.ids.includes(p.id))return "";
  const pieces=[];
  for(const node of study.spec.nodes){
    if(node.company && node.company!==p.id)continue;
    if(node.element==="timeline"&&p.history?.length){
      pieces.push("<p><b>已收录的 MRR 披露</b></p><ul>"+p.history.map(point=>"<li>"+safe(point.period)+" · "+money(point.amount)+"</li>").join("")+"</ul>");
    }else if(node.element==="coverage"){
      const growth=p.growth==null?"未披露":p.growth+"%";
      pieces.push("<p><b>资料覆盖</b>　收入观察点 "+(p.history?.length||0)+" 条，披露月增长 "+safe(growth)+"。交付毛利与客户续费还需另核经营资料。</p>");
    }else if(node.element==="grid"||node.element==="bars"){
      const fields=node.fields.filter(field=>Object.hasOwn(canvasFields,field)&&field!=="projected");
      if(fields.length)pieces.push("<dl class='studyFacts'>"+fields.map(field=>"<dt>"+canvasFields[field]+"</dt><dd>"+safe(canvasValue(p,field,study.spec))+"</dd>").join("")+"</dl>");
    }
  }
  return pieces.join("");
}
function reportQuestion(p){
  const study=d.savedResearch;
  const item=study?.ids.includes(p.id) && study.spec.nodes.find(n=>n.element==="questions")?.prompts?.find(q=>q.id===p.id);
  return item?.ask||p.publicQuestion||"收入中有多少来自重复付费客户？";
}
function reportScenario(p){
  const spec=d.savedResearch?.ids.includes(p.id)?d.savedResearch.spec:null;
  if(spec&&!spec.nodes.some(n=>n.element==="control"||n.fields.includes("projected")))return "";
  const rate=spec?spec.rate:5,months=spec?spec.months:3;
  return "<p><b>收入情景</b>　按每月 "+rate+"% 连续复利 "+months+" 个月，期末 MRR 约 "+
    money(Math.round(p.mrr*(1+rate/100)**months))+"。推算经营现金流还需回款时间和交付成本。</p>";
}
function valuationChapter(v) {
  if (!v) return "";
  const usd = new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0});
  const list = items => "<ul>"+items.map(item=>"<li>"+safe(item)+"</li>").join("")+"</ul>";
  const sources = (v.evidenceSources || []).filter(s=>/^https?:\/\//i.test(s.url)).map(s=>
    '<a href="'+safe(s.url)+'" target="_blank" rel="noopener">'+safe(s.label || "披露来源")+' ↗</a>'+(s.date?' · '+safe(s.date):''));
  return '<div class="reportValuation"><h3>按已确认假设试算的现金流价值</h3><p><strong>'+usd.format(v.low)+' – '+usd.format(v.high)+
    '</strong> · 基准情景 '+usd.format(v.base)+'</p><p>'+safe(v.scope)+'</p>'+
    '<p><b>收入依据</b>　'+safe(v.date)+' 披露 MRR '+usd.format(v.mrr)+'，年化收入 '+usd.format(v.runRate)+'。</p>'+
    (sources.length?'<p>'+sources.join('　')+'</p>':'')+
    '<p><b>估算方法</b>　'+safe(v.method)+'</p>'+
    '<p>投资人确认的折现率 '+safe(v.assumptions.discount)+'%。</p>'+
    '<table aria-label="企业估值情景"><thead><tr><th>情景</th><th>自由现金流率</th><th>年现金流</th><th>企业价值</th></tr></thead><tbody>'+
    v.scenarios.map(r=>'<tr><th scope="row">'+safe(r.label)+'</th><td>'+safe(r.margin)+'%</td><td>'+usd.format(r.annualCashFlow)+'</td><td>'+usd.format(r.value)+'</td></tr>').join('')+'</tbody></table>'+
    '<details><summary>披露依据与待创始人核实的问题</summary>'+list(v.evidence)+list(v.questions)+'</details></div>';
}
function addValuationToReport(id,snapshot) {
  if (!snapshot || snapshot.id !== id || !byId.has(id)) throw Error("请先确认当前公司的估值假设。");
  return addAnalysisToReport(id, snapshot);
}
async function addAnalysisToReport(id, valuation) {
  if (!byId.has(id)) throw Error("当前项目未找到。");
  ++ticket;
  d.version ||= 1;
  d.criteria ||= d.projectNotes?.[id]?.question || "核实公司的经营数据";
  d.ids=[...new Set([...d.ids,id])];
  d.selected=[...new Set([...d.selected,id])];
  d.draftIds=[...d.selected];
  const previous=d.report?.version===d.version?d.report:{};
  const valuations={...previous.valuations};
  if(valuation)valuations[id]=structuredClone(valuation);
  d.report={...previous,valuations,key:stamp(),version:d.version,ids:[...d.selected],dates:d.selected.map(key=>byId.get(key)?.date)};
  d.approved=d.version;
  d.stage="approved";
  d.status="ready";
  d.sharePermission=null;
  d.receipt=null;
  d.sharedKey=null;
  active=id;
  mobile="report";
  draw();
  document.getElementById("right-"+id)?.scrollIntoView({block:"nearest"});
  await save();
}
function paper() {
  if (!d.selected.length) return "";
  if (d.status !== "ready" || d.report?.key !== stamp())
    return (
      '<h2>研究报告</h2><p role="status">' +
      (d.status === "failed"
        ? "生成失败。你可以继续对话，或按当前项目重试。"
        : "条件已更新，正在重建本轮报告…") +
      "</p>" +
      (d.status === "failed" ? btn("retry", "重试生成") : "")
    );
  return (
    "<small>私人投研草稿 · 第 "+d.version+" 轮 · Exchange 快照</small><h2>"+safe(d.report.plan?.title||"项目研究简报")+"</h2>"+
    (d.savedResearch?'<p>'+safe(d.savedResearch.spec.title)+' · '+d.savedResearch.ids.length+' 家公司</p>'+
    (d.savedResearch.key?'<button type="button" data-open-study="'+safe(d.savedResearch.key)+'">回到互动研究 ↗</button>':""):
    "<p>按本轮确认的「"+safe(d.criteria)+"」研究 "+d.selected.length+" 家公司。</p>")+
    d.report.ids
      .map((id) => {
        const p = byId.get(id);
        const chapter=d.report.plan?.chapters[id];
        const renewal=d.renewalBatch?.catalog?.find(r=>r.id===id);
        const blocks={
          source:"<p><b>已有证据</b>　"+safe(p.date)+" 披露 MRR "+money(p.mrr)+"。"+safe(p.revenueBasis||"公开披露")+
            '。<a href="'+safe(p.url)+'" target="_blank" rel="noopener">原始资料 ↗</a></p>'+savedStudyNotes(p)+(renewal?'<p><b>客户续费</b>　'+(renewal.metric?safe(renewal.metric.month)+" · "+renewal.metric.amount+" / "+renewal.metric.total+" 家续费":renewal.loaded?"经营档案未披露到期及续费客户数，无法计算续费率。":"经营档案暂不可用。")+'</p>':""),
          check:"<p><b>还要核实</b>　"+safe(chapter?.check||reportQuestion(p))+"</p>",
          boundary:"<p><b>判断边界</b>　"+safe(chapter?.boundary||"若披露包含一次性服务费，需要重新核算经常性收入。")+"</p>",
          scenario:d.report.valuations?.[id] && !d.savedResearch?.ids.includes(id)?"":reportScenario(p)
        };
        return '<section id="right-'+safe(id)+'" data-active="'+(active===id)+'">'+action(id,safe(p.name),"left")+
          "<p>"+safe(reason(p))+"</p>"+(chapter?.order||Object.keys(blocks)).map(k=>blocks[k]).join("")+valuationChapter(d.report.valuations?.[id])+"</section>";
      })
      .join("") +
    '<p><a href="/room.html?projects='+encodeURIComponent(d.selected.join(","))+'" target="_blank" rel="noopener">进入共同评审室 ↗</a></p>' +
    "<section><h3>社交公开稿</h3><p>仅列项目名称、公开披露金额、日期和来源。</p><blockquote>" +
    safe(publicText()) +
    '</blockquote><label>发布渠道<select id="channel"><option value="local">本地社交预览（模拟发布）</option><option value="x">X 草稿（由本人在 X 确认）</option></select></label><div class="actions">' +
    '<p id="researchRevisionNotice" role="status" hidden>互动研究已有修订。请核对新版并写入报告后再分享。</p>' + btn("publish", "确认分享", true) +
    btn("skip", "跳过分享") +
    "</div></section>"
  );
}
function focusProject(id, side) {
  active = id;
  mobile = side === "right" ? "report" : "chat";
  draw();
  document.getElementById(side + "-" + id)?.scrollIntoView({ block: "center" });
}
function follow(status) {
  d.lastDistribution={stamp:stamp(),status};
  say(status+"。");
  mobile = "chat";
  draw();
  save();
  $("turns")?.lastElementChild?.scrollIntoView({ block: "center" });
}
let lastCanvasStep = "";
let displayedTurns = 0;
function syncViewportHeight() {
  const viewport=window.visualViewport;
  if(viewport && viewport.scale===1)document.documentElement.style.setProperty("--canvas-height",viewport.height+"px");
}
window.visualViewport?.addEventListener("resize",syncViewportHeight);
syncViewportHeight();
function setResearchContext(ids){
  if(studyAnchor && JSON.stringify(studyAnchor.ids)!==JSON.stringify(ids))studyAnchor=null;
  d.researchContext=[...ids];
  if(owner&&!canvasPreview){
    try{sessionStorage.setItem("loka-study-focus:"+owner,JSON.stringify({version:d.version,ids}))}catch{}
  }
}
function restoreResearchContext(){
  if(!owner||canvasPreview)return;
  try{
    const focused=JSON.parse(sessionStorage.getItem("loka-study-focus:"+owner));
    if(focused?.version===d.version && Array.isArray(focused.ids))
      d.researchContext=focused.ids.filter(id=>byId.has(id)).slice(0,3);
  }catch{}
}
function syncResearchContext(){
  const anchor=activeStudyAnchor();
  const rail=$("marketRail");
  if(rail){
    const position=rail.querySelector(".railBody")?.scrollTop||0;
    rail.outerHTML=marketRail();
    const body=$("marketRail")?.querySelector(".railBody");
    if(body)body.scrollTop=position;
  }
  $("talk")?.querySelector(".researchContext")?.remove();
  if(d.researchContext?.length && $("talk")){
    const strip=document.createElement("div");strip.className="researchContext";
    const names=d.researchContext.map(id=>byId.get(id)?.name).filter(Boolean).join(" / ");
    strip.innerHTML='<span>研究中 · '+safe(names)+'</span><button type="button">结束本次对照</button>';
    strip.querySelector("button").onclick=()=>{setResearchContext([]);cancelCanvas();draw();save();$("message")?.focus()};
    if(anchor){
      const reference=document.createElement("button");
      reference.type="button";reference.className="quotedStudy";reference.textContent="↳ "+anchor.label+"　×";
      reference.setAttribute("aria-label","取消引用"+anchor.label);
      reference.onclick=()=>{studyAnchor=null;syncResearchContext();$("message").focus()};
      strip.insertBefore(reference,strip.lastElementChild);
    }
    $("talk").prepend(strip);
    $("message").placeholder="想核实什么，或希望怎样调整这份研究？";
  }
}
const entryParams=new URLSearchParams(location.search);
let pendingCompany=entryParams.get("company");
const founderQuestions={
  renewal:"最近一个完整季度有多少付费客户到期，其中多少家续费？可以分享同一批客户的统计期间、到期数和续费数吗？",
  margin:"最近一个完整季度的收入和直接交付成本各是多少？模型推理和人工交付费用是否计入毛利？",
  concentration:"最近一个完整季度，最大客户贡献了多少收入，占同期总收入多少？",
  valuation:"能否提供最近十二个月的收入和直接交付成本，以及同期的收入增长或客户留存数据？"
};
function currentFounderQuestion(id,focus,explicit){
  const last=d.turns.findLast(t=>t.companyAnalysis===id&&t.analysisQuestion)?.analysisQuestion;
  const saved=d.projectNotes?.[id]?.question;
  const prior=d.turns.findLast(t=>t.contactRequest?.id===id)?.contactRequest.question;
  return explicit||(['renewal','margin','concentration'].includes(focus)?founderQuestions[focus]:'')||
    last||d.criteria||saved||founderQuestions[focus]||prior||founderQuestions.renewal;
}
let composingContact=false;
async function contactCompany(id,{focus,question,requestTurn,restore=false}={}){
  if(composingContact)return;
  const p=byId.get(id);if(!p)return;
  composingContact=true;
  const savedRequest=restore?d.turns.findLast(t=>t.contactRequest?.id===id)?.contactRequest:null;
  const topic=savedRequest?.question||currentFounderQuestion(id,focus,question);
  setResearchContext([id]);active=id;mobile="chat";
  if(d.stage==="material"&&!d.excerpt)d.stage="condition";
  const opened=$("detail");if(opened?.open)opened.close();
  let turn;
  try{
    turn=requestTurn||(restore?d.turns.findLast(t=>t.contactRequest?.id===id):null);
    if(!turn){say("我来联系 "+p.name+" 的团队。");turn=d.turns.at(-1);turn.contactRequest={id,question:topic};}
    delete turn.contactAlternative;
    if(!turn.contactClosed)turn.text="我在核对 "+p.name+" 的公开联系方式，并准备这封邮件。";
    draw();
    const response=await fetch("/company-contacts.json");if(!response.ok)throw Error("联系方式目录暂时无法读取。");
    const channel=(await response.json())[id];
    if(!channel?.target?.startsWith("mailto:")){
      let url=channel?.target,label=channel?.label||"公开联系方式";
      if(!/^https?:\/\//i.test(url||"")){
        const r=await fetch("/api/discovery/"+encodeURIComponent(id));
        if(!r.ok)throw Error("项目官网暂时无法读取。");
        url=(await r.json()).project?.url;label="项目官网";
      }
      const hasAlternative=/^https?:\/\//i.test(url||"");
      turn.text=p.name+" 目前没有可核实的公开邮箱。"+(hasAlternative?"你可以通过下方公开渠道向团队核实「"+topic+"」。":"需要先确认团队的公开联系方式，再继续联系。");
      if(hasAlternative)turn.contactAlternative={url,label};
      draw();await save();return;
    }
    if(!turn.contactClosed)turn.text="我会围绕「"+topic+"」为 "+p.name+" 准备一封联系草稿。你可以在联系记录里继续修改。";
    draw();await save();
    const {openOutreach}=await import("/twin-outreach.js");
    const workUrl=new URL(location.href);
    workUrl.searchParams.set("company",id);workUrl.searchParams.set("action","outreach");workUrl.searchParams.delete("focus");
    history.replaceState(history.state,"",workUrl);
    await openOutreach(id,channel.target.slice(7),restore?"":topic,turn.contactRequest.recordId,false,async record=>{
      if(turn.contactRequest.recordId)return;
      turn.contactRequest.recordId=record.id;
      await save();
    });
  }catch(error){
    if(turn)turn.text=p.name+" 的联系草稿暂未就绪。"+error.message;
    draw();save().catch(()=>{});
  }finally{composingContact=false;}
}
function contactTool(turn){
  const intent=turn.contactRequest;
  if(turn.contactReceipt)return '<button type="button" data-contact-history>View contact history</button>';
  if(!intent)return "";
  if(turn.contactAlternative)return '<a href="'+safe(turn.contactAlternative.url)+'" target="_blank" rel="noopener noreferrer">'+safe(turn.contactAlternative.label)+' ↗</a>';
  return '<button type="button" data-contact-again="'+safe(intent.id)+'">'+(turn.contactClosed?'Open contact record':'Review email draft')+'</button>';
}
window.addEventListener("loka:contact-company",event=>{
  const id=event.detail?.domain;
  if(!owner||!d.name||!byId.has(id))return;
  event.preventDefault();contactCompany(id);
});
window.addEventListener("loka:outreach-sent",event=>{
  const {domain,receipt,to,subject,question}=event.detail||{};
  if(!owner||!receipt||!byId.has(domain)||d.turns.some(t=>t.contactReceipt===receipt))return;
  const prior=d.turns.findLast(t=>t.contactRequest?.id===domain&&t.contactRequest.question===question);
  if(prior){prior.text=byId.get(domain).name+" 的联系草稿已完成自发自收测试。你可以在这里查看回执或准备后续跟进。";prior.contactClosed=true}
  say("这封关于 "+byId.get(domain).name+" 的测试邮件已发送至你自己的邮箱 "+to+"，主题「"+subject+"」。");
  d.turns.at(-1).contactReceipt=receipt;draw();save();
});
let valuationUI;
let analysisRequest=0;
function showValuation(turn) {
  const node=$("turns")?.children[d.turns.indexOf(turn)]?.querySelector("[data-valuation-brief]");
  node?.scrollIntoView({block:"start"});
}
async function analyzeCompany(id,question,{entry=false}={}) {
  const p=byId.get(id);
  if(!p)return;
  const request=++analysisRequest;
  active=id;setResearchContext([id]);mobile="chat";
  let record,brief;
  try {
    const response=await fetch("/api/discovery/"+encodeURIComponent(id),{cache:"no-store"});
    if(!response.ok)throw Error();
    record=await response.json();
    brief=valuationUI.prepareValuation(record);
  } catch {
    if(request!==analysisRequest)return;
    say("这次未能读取 "+p.name+" 的经营档案。");
    d.turns.at(-1).retryCompany=id;
    draw();await save();return;
  }
  if(request!==analysisRequest||!d.researchContext?.includes(id))return;
  const latest=d.turns.findLast(t=>t.valuationBrief);
  const renewal=/续费|续约|留存|retention|renew/i.test(question);
  if(renewal){
    const index=brief.questions.findIndex(q=>/续费/.test(q));
    if(index>0)brief.questions.unshift(...brief.questions.splice(index,1));
  }
  const sameQuestion=latest?.analysisQuestion===question || (!latest?.analysisQuestion && question===d.projectNotes?.[id]?.question);
  if(entry && latest?.companyAnalysis===id && sameQuestion &&
     JSON.stringify(latest.valuationBrief)===JSON.stringify(brief)){
    draw();showValuation(latest);return;
  }
  const gap=brief.questions[0];
  if(!d.report?.ids?.includes(id)||!d.projectNotes?.[id])d.projectNotes={...d.projectNotes,[id]:{name:p.name,date:brief.date,mrr:brief.mrr,question:question||"核实 "+p.name+" 的经营现金流",fact:brief.evidence[0],gap,source:brief.source||p.url}};
  say((question?"沿用你关心的「"+question+"」。":"我们先看 "+p.name+"。")+(renewal?"续费会影响这笔收入能持续多久。":"我先查了收入出处，再看还有哪些数字需要团队确认。"));
  const turn=d.turns.at(-1);
  Object.assign(turn,{companyAnalysis:id,analysisQuestion:question,valuationBrief:brief});
  draw();showValuation(turn);await save();
}
function analysisTools(turn) {
  if(turn.retryCompany)return '<button data-retry-company="'+safe(turn.retryCompany)+'">Retry analysis</button>';
  if(!turn.companyAnalysis||!byId.has(turn.companyAnalysis))return "";
  const id=safe(turn.companyAnalysis);
  if(!turn.valuationBrief)return '<div class="actions"><button type="button" data-retry-company="'+id+'">Review valuation</button><button type="button" data-analysis-mail="'+id+'">Draft email</button><button type="button" data-analysis-report="'+id+'">Add to report</button></div>';
  const added=!!turn.valuationResult && JSON.stringify(d.report?.valuations?.[turn.companyAnalysis])===JSON.stringify(turn.valuationResult);
  return valuationUI.renderValuation(turn,added)+'<div class="actions"><button type="button" data-valuation-mail="'+id+'">Draft founder questions</button><button type="button" data-analysis-report="'+id+'">Save evidence only</button></div>';
}
async function confirmTurnValuation(turn,settings){
  const result=valuationUI.confirmValuation(turn.valuationBrief,settings);
  turn.valuationResult=result;turn.valuationSettings=result.assumptions;turn.valuationEditing=false;
  draw();
  const resultNode=$("turns").children[d.turns.indexOf(turn)]?.querySelector("[data-valuation-result]");
  resultNode?.focus({preventScroll:true});resultNode?.scrollIntoView({block:"nearest"});
  await save();
}
function wireValuationControls() {
  root.querySelectorAll("[data-retry-company]").forEach(el=>el.onclick=()=>analyzeCompany(el.dataset.retryCompany,d.criteria||""));
  for (const card of root.querySelectorAll("[data-valuation-brief]")) {
    const element=card.closest(".turn"),index=[...$("turns").children].indexOf(element),turn=d.turns[index];
    const action=(selector,fn)=>{
      const button=element.querySelector(selector);
      if(button)button.onclick=async()=>{
        button.disabled=true;
        try{await fn()}catch(error){const errorBox=element.querySelector("[data-valuation-error]");if(errorBox&&errorBox.isConnected)errorBox.textContent=error.message;else notice(error.message)}
        finally{button.disabled=false}
      };
    };
    const settings=()=>turn.valuationSettings||turn.valuationBrief.assumptions;
    function adjust(){
      delete turn.valuationResult;
      turn.valuationEditing=true;draw();
      $("turns").children[index]?.querySelector("[data-valuation-input]")?.focus();
      return save();
    }
    action("[data-valuation-edit]",adjust);action("[data-valuation-adjust]",adjust);
    for(const input of card.querySelectorAll("[data-valuation-input]")){
      input.oninput=()=>{
        const values=[...card.querySelectorAll("[data-valuation-input]")].map(field=>field.value===""?null:field.valueAsNumber);
        turn.valuationSettings={margins:values.slice(0,3),discount:values[3]};
      };
    }
    action("[data-valuation-confirm]",()=>confirmTurnValuation(turn,settings()));
    action("[data-valuation-add]",async()=>{
      if(JSON.stringify(d.report?.valuations?.[turn.companyAnalysis])===JSON.stringify(turn.valuationResult)){
        focusProject(turn.companyAnalysis,"right");return;
      }
      await addValuationToReport(turn.companyAnalysis,turn.valuationResult);
    });
    action("[data-valuation-mail]",()=>contactCompany(turn.companyAnalysis,{question:turn.analysisQuestion||turn.valuationBrief.questions.join(" ")}));
  }
}
function draw() {
  if(pendingCompany&&d.name&&!["name","memoryConsent"].includes(d.stage)){
    const id=pendingCompany;pendingCompany=null;
    if(byId.has(id))queueMicrotask(async()=>{
      const action=entryParams.get("action");
      if(!["contact","outreach"].includes(action)){await analyzeCompany(id,d.criteria||"",{entry:true});return}
      await contactCompany(id,{focus:entryParams.get("focus"),restore:action==="outreach"});
    });
  }
  const nextStep = [d.stage,d.version,d.status].join("/");
  const followStep = lastCanvasStep !== nextStep;
  lastCanvasStep = nextStep;
  const railScroll=$("marketRail")?.querySelector(".railBody")?.scrollTop||0;
  const typing=document.activeElement?.id==="message";
  const caret=typing?[$("message").selectionStart,$("message").selectionEnd]:null;
  const old = $("chatPane")?.scrollTop || 0,
    oldR = $("paper")?.scrollTop || 0,
    pending = $("message")?.value || "";
  const avatar=$("twin-avatar");$("avatarPark").append(avatar);
  const nextView=document.createElement("template");
  nextView.innerHTML =
    (d.selected.length
      ? '<nav class="mobile">' +
        btn("toChat", "对话") +
        btn("toReport", "报告") +
        "</nav>"
      : "") +
    '<div class="desk ' +
    (d.selected.length ? "split " : "") +
    (mobile === "report" ? "showReport" : "") +
    '"><div class="pane chat" id="chatPane"><div class="chatContact"><span id="avatarSlot"></span><div><small>LokaChat</small><h2>' +
    safe(d.name || "创建你的 Twin") +
    '</h2></div>' + (d.name?'<button type="button" class="exchangeJump" onclick="import(&quot;/twin-outreach.js&quot;).then(m=>m.openHistory())">联系记录</button><a class="exchangeJump" href="/#cashflow-market" target="_blank" rel="noopener" aria-label="进入交易所">Round Exchange ↗</a>':'') + '</div><div id="turns">' +
    d.turns
      .map(
        (t) =>
          '<div class="turn ' +
          (t.mine ? "mine" : "") +
          '"><small class="who">' +
          safe(t.mine ? "你" : (d.name || "Twin")) +
          "</small><div>" +
          (t.quotedLabel?'<small class="quotedTurn">↳ '+safe(t.quotedLabel)+'</small>':"") + safe(t.text) + (t.researchTrace ? '<details class="trace"><summary>已查阅 '+t.researchTrace.length+' 份项目披露</summary>'+t.researchTrace.map(id=>'<button type="button" data-detail="'+safe(id)+'">'+safe(byId.get(id)?.name||id)+'</button>').join('')+'</details>' : '') +
          analysisTools(t) + contactTool(t) + renderSurface(t) + "</div></div>",
      )
      .join("") +
    '</div><div class="box">' +
    controls() + '<aside id="twinGuide" aria-live="polite"></aside>' +
    '</div><p class="error" id="status" role="status"></p>' +
    exchangeSurface() +
    (d.name || d.stage==="name"
      ? '<form id="talk" class="composer">' + (d.stage==="material"?'<button type="button" id="attachMemo" aria-label="添加附件" title="添加附件">＋</button><input hidden id="file" type="file" accept=".txt,.md,.eml,.ics">':'') + '<label>与 ' +
        safe(d.name || "Twin") +
        ' 对话<textarea rows="1" id="message" autocomplete="off" placeholder="'+safe(d.stage==="name"?"在这里告诉我名字…":d.stage==="feedback"?"告诉 Twin，这批为什么不合适…":d.stage==="material"?"也可以直接讲一段自己的经历…":"告诉 Twin 你想看什么，或继续追问…")+'" ></textarea></label><button type="submit" aria-label="发送消息" title="发送消息"></button></form>'
      : "") +
    (d.version
      ? "<details><summary>Demo 测试工具</summary>" +
        btn("failBuild", "测试下次报告生成失败") +
        btn("failPost", "测试下次分享失败") +
        "</details>"
      : "") +
    "</div>" +
    (d.selected.length
      ? '<aside id="paper" class="pane paper"><div class="grip" aria-hidden="true"></div><div class="speaker"><i></i>最新研究版本</div>' + paper() + "</aside>"
      : "") +
    "</div>";
  if(!d.selected.length && !["matching","condition","reviewPicks","feedback"].includes(d.stage)){
    nextView.content.querySelector(".desk").insertAdjacentHTML("beforeend",marketRail());
  }
  const dock=nextView.content.querySelector("#talk");
  if(dock)nextView.content.querySelector(".desk").append(dock);
  const currentDesk=root.querySelector(".desk");
  const currentChat=$("chatPane");
  if(currentDesk && currentChat){
    const nextDesk=nextView.content.querySelector(".desk");
    const nextChat=nextDesk.querySelector("#chatPane");
    currentChat.replaceChildren(...nextChat.childNodes);
    nextChat.replaceWith(currentChat);
    currentDesk.className=nextDesk.className;
    currentDesk.replaceChildren(...nextDesk.childNodes);
    const oldNav=root.querySelector(":scope > .mobile");
    oldNav?.remove();
    const nextNav=nextView.content.querySelector(".mobile");
    if(nextNav)currentDesk.before(nextNav);
    if(d.stage!=="material")currentChat.ondrop=currentChat.ondragover=currentChat.ondragleave=null;
  }else root.replaceChildren(nextView.content);
  mountCanvasHistories(root);
  const turns=root.querySelectorAll("#turns > .turn");
  for(let i=displayedTurns;i<turns.length;i++)turns[i].classList.add("arrivingTurn");
  displayedTurns=turns.length;
  if(followStep)root.querySelector(".desk")?.classList.add("revealingStep");
  const shared=root.querySelector("loka-review");
  if(shared)shared.configure({ids:d.ids,key:d.sharedKey,onCreate:key=>{d.sharedKey=key;save()}});
  $("avatarSlot").append(avatar);window.twinTone?.("idle");
  $("chatPane").scrollTop = old;
  if (followStep) requestAnimationFrame(() => {
    if(lastCanvasStep!==nextStep || mobile==="report")return;
    const target = d.stage==="understand" ? document.querySelector("#chatPane blockquote") :
      ["reviewPicks","matching","condition","feedback"].includes(d.stage) ? $("exchangeSurface") : null;
    const context = target?.id==="exchangeSurface" ? $("turns")?.lastElementChild : null;
    if(target)(context || target).scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  });
  if ($("paper")) $("paper").scrollTop = oldR;
  syncResearchContext();
  syncPublishState();
  updateGuide();
  const railBody=$("marketRail")?.querySelector(".railBody");if(railBody)railBody.scrollTop=railScroll;
  if ($("message")) $("message").value = pending;
  const field=$("message");
  if(field){
    const send=$("talk").querySelector('button[type="submit"]');
    function updateDraft(){
      send.disabled=!field.value.trim();
      field.style.height="auto";
      field.style.height=Math.min(field.scrollHeight,112)+"px";
    }
    field.oninput=updateDraft;
    field.onkeydown=e=>{
      if(e.key==="Enter" && !e.shiftKey && !e.isComposing && e.keyCode!==229){
        e.preventDefault();if(!send.disabled)$("talk").requestSubmit();
      }
    };
    updateDraft();
    if(typing){field.focus({preventScroll:true});field.setSelectionRange(...caret)}
  }
  on("toChat", () => {
    mobile = "chat";
    draw();
  });
  on("toReport", () => {
    mobile = "report";
    draw();
  });
    on("use", () => {
      const ms = [...root.querySelectorAll("#memoryConsent :checked")].map(
        (e) => authorize.memories[e.value],
      );
      d.name = authorize.name;
      d.excerpt = ms.map((m) => m.text).join("；");
      d.source = "本人选用的 Twin 记忆";
      d.understanding = d.excerpt;
      d.stage = ms.length ? "condition" : "material";
      stage = "work";
      if (ms.length) {
        d.criteria = ms.map((m) => m.text).join("；");
        d.rules = ms;
        if(pendingCompany&&["contact","outreach"].includes(entryParams.get("action"))){draw();save()}
        else recommend(d.criteria);
      } else {
        draw();
        save();
      }
    });
  wireValuationControls();
  root.querySelectorAll("[data-analysis-mail]").forEach(b=>b.onclick=()=>contactCompany(b.dataset.analysisMail));
  root.querySelectorAll("[data-contact-again]").forEach(b=>b.onclick=()=>{
    const index=[...$("turns").children].indexOf(b.closest(".turn"));
    const turn=d.turns[index],request=turn?.contactRequest;
    if(request)contactCompany(request.id,{question:request.question,requestTurn:turn});
  });
  root.querySelectorAll("[data-contact-history]").forEach(b=>b.onclick=async()=>{await(await import("/twin-outreach.js")).openHistory()});
  root.querySelectorAll("[data-analysis-report]").forEach(button=>button.onclick=async()=>{
    try { await addAnalysisToReport(button.dataset.analysisReport); }
    catch (error) { notice(error.message); }
  });
  on("attachMemo", () => $("file").click());
  if ($("file")) {
    const canvas = $("chatPane");
    $("file").onchange = e => readAttachment(e.target.files[0]);
    canvas.ondragover = e => {
      if (!e.dataTransfer.types.includes("Files")) return;
      e.preventDefault(); canvas.classList.add("receivingFile");
    };
    canvas.ondragleave = e => {if (!canvas.contains(e.relatedTarget)) canvas.classList.remove("receivingFile")};
    canvas.ondrop = e => {
      e.preventDefault(); canvas.classList.remove("receivingFile");
      readAttachment(e.dataTransfer.files[0]);
    };
  }
  on("edit", () => {
    $("correction").innerHTML =
      '<label>用你自己的话修正<textarea id="newUnderstanding"></textarea></label>' +
      btn("correct", "保存修正");
    $("newUnderstanding").focus();
    on("correct", () => {
      const t = $("newUnderstanding").value.trim();
      if (t) {
        d.understanding = t;
        draw();
        save();
      }
    });
  });
  on("useInsight", () => {say("你确认用这条判断筛选本轮项目："+d.understanding);recommend(d.understanding)});
  on("yes", () => {
    say(
      "你确认了这段理解：" +
        d.understanding +
        " 接下来由你指定它是否用于本轮筛选。",
    );
    d.stage = "condition";d.criteria="";say("收入榜已展开。你想按什么判断挑第一批项目？直接在下面告诉我；如果刚才的判断就适用，可以说“就按刚才的判断找”。");
    draw();
    save();
  });
  on("drop", () => {
    d.source = d.excerpt = d.understanding = "";
    d.intake=[];d.intakeFollowups=0;d.stage = "material";
    draw();
    save();
  });
  on("apply",()=>{const c=$("criterion").value.trim();if(!c)return notice("请确认本轮研究依据");recommend(c)});
  root.querySelectorAll("[data-ballot]").forEach(button=>button.onclick=()=>{
    const id=button.dataset.ballot;
    const choices=new Set(d.draftIds || d.ids);
    if(choices.has(id))choices.delete(id);else choices.add(id);
    d.draftIds=d.ids.filter(item=>choices.has(item));
    const selected=choices.has(id);
    button.setAttribute("aria-pressed",String(selected));
    button.querySelector("span").textContent=selected?"✓ 研究":"暂缓";
    $("approvePicks").disabled=!choices.size;
    save();
  });
  if($("approvePicks"))$("approvePicks").disabled=!(d.draftIds || d.ids).length;
  on("browseWithTwin",async()=>{say("一起看收入榜",true);await directMarketCanvas("打开收入榜")});
  on("approvePicks",()=>{if(d.renewalBatch?.focus?.length && matchMedia("(max-width:760px)").matches)mobile="report";d.stage="approved";d.selected=[...(d.draftIds || d.ids)];d.approved=d.version;d.sharePermission=$("autoOnce")?.checked?stamp():null;say("已确认这批项目，正在起草报告。");build()});
  on("declinePicks",rejectBatch);
  on("retry", build);
  if ($("directory"))
    $("directory").ontoggle = (e) => (d.browse = e.target.open);
  function wireList() {
    on("more", () => {
      limit += 30;
      $("list").innerHTML = listing();
      wireList();
    });
  }
  if ($("search")) {
    $("search").oninput = (e) => {
      query = e.target.value;
      limit = 30;
      $("list").innerHTML = listing();
      wireList();
    };
    wireList();
  }
  root.onclick = (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    const k = t.dataset;
    if(k.openStudy){
      mobile="chat";draw();
      const panel=root.querySelector('.liveCanvas[data-key="'+CSS.escape(k.openStudy)+'"]');
      if(panel){panel.tabIndex=-1;panel.focus({preventScroll:true});panel.scrollIntoView({block:"center"})}
      return;
    }
    if(k.focusSurface){
      const panel=root.querySelector('.liveCanvas[data-key="'+CSS.escape(k.focusSurface)+'"]');
      if(panel){panel.tabIndex=-1;panel.focus({preventScroll:true});panel.scrollIntoView({block:"center"})}
      return;
    }
    if(k.undoResearch){
      const surface=d.turns.find(turn=>turn.surface?.key===k.undoResearch)?.surface;
      if(surface?.previousSpec){surface.spec=surface.previousSpec;delete surface.previousSpec;surface.revision++;draw();save()}
      return;
    }
    if (k.retryCanvas!==undefined){
      const turn=d.turns[Number(k.retryCanvas)],retry=turn?.retryCanvas;
      if(!retry||retry.version!==d.version)return;
      delete turn.retryCanvas;generateSurface(retry.msg,retry.ids,retry.focus);return;
    }
    if (k.canvasMode || k.canvasPick || k.canvasRun) { awaitMarketAction(t); return; }
    if(t.classList.contains("railToggle")){
      const open=t.getAttribute("aria-expanded")!=="true";visibleSources=open;t.setAttribute("aria-expanded",String(open));t.textContent=open?"收起":"展开";t.setAttribute("aria-label",open?"收起研究资料":"展开研究资料");
      return;
    }
    if (k.renewalContact){contactCompany(k.renewalContact,{focus:"renewal"});return}
    if (k.detail && !focusRenewalProject(k.detail)) detail(k.detail);
    if (k.left) focusProject(k.left, "left");
    if (k.right) focusProject(k.right, "right");
    if (k.remove) {
      d.selected = d.selected.filter((x) => x !== k.remove);
      build();
    }
    if (k.add && d.stage!=="reviewPicks") {
      if (d.selected.length >= 3) return notice("先移出一家公司，最多对比三家");
      d.selected.push(k.add);
      build();
    }
  };
  on("failBuild", () => {
    failReport = true;
    notice("下次生成会模拟失败");
  });
  on("failPost", () => {
    failShare = true;
    notice("下次分享会模拟失败");
  });
  on("skip", () => follow("已跳过分享"));
  on("publish", () => {
    if (d.status !== "ready" || stamp() !== d.report.key || !researchPublicationCurrent()) return;
    if (failShare) {
      failShare = false;
      follow("模拟分享失败，可以回到报告重试");
      return;
    }
    if ($("channel").value === "x") {
      const win = window.open(
        "https://twitter.com/intent/tweet?text=" +
          encodeURIComponent(publicText()),
        "_blank",
      );
      if (win) win.opener = null;
      follow(win ? "已打开 X 草稿，尚无发布回执" : "浏览器未打开 X，可以重试");
      return;
    }
    d.receipt = {
      key: stamp(),
      at: new Date().toISOString(),
      text: publicText(),
    };
    follow("本地模拟发布完成");
  });
  if ($("talk"))
    $("talk").onsubmit = async (e) => {
      e.preventDefault();
      const msg = $("message").value.trim();
      if (!msg) return;
      $("message").value = "";
      $("message").dispatchEvent(new Event("input"));
      const anchor=activeStudyAnchor();
      say(msg,true);
      const context=d.researchContext?.length===1 && d.researchContext[0];
      const wantsContact=/^(?:我想|我希望|请|麻烦|帮我|能否|可以|让\s*Twin\s*|用\s*Twin\s*|please\s+)*\s*(?:联系|发(?:一封)?邮件|写(?:一封)?邮件|起草(?:一封)?邮件|给.+(?:发|写)(?:一封)?邮件|contact\b|email\b|draft (?:an? )?email\b|reach out\b)/i.test(msg);
      if(wantsContact&&d.name&&d.stage!=="memoryConsent"){
        const text=msg.toLowerCase();
        const mentioned=all.filter(p=>[p.id,p.name].some(n=>n&&n.length>=3&&text.includes(n.toLowerCase())));
        const target=msg.match(/(?:联系|(?:contact|email|reach out to)\s+)(.+)/i)?.[1]?.trim();
        const sameCompany=!target||/^(?:他们|团队|创始人|这家|对方|一下|问|them\b|the (?:company|team|founders?)\b|about\b)/i.test(target);
        const id=mentioned.length===1?mentioned[0].id:!mentioned.length&&sameCompany?context:null;
        if(!id){
          say(mentioned.length>1?"你想先联系哪家公司？请告诉我一个项目名。":"你想联系哪家公司？可以说「联系 Pingo 问问续费」。");
          draw();await save();return;
        }
        const question=msg.match(/(?:问问|询问|问一下|问他们|了解|核实|about\s+|ask(?:ing)?\s+(?:about\s+)?)(.+)/i)?.[1]?.trim();
        const renewal=/续费|续约|留存|renew|retention/i.test(msg);
        await contactCompany(id,{question:question&&question.length>5?question:undefined,focus:renewal?"renewal":undefined});
        return;
      }
      const valuationTurn=context && d.turns.findLast(t=>t.valuationBrief?.id===context);
      if(valuationTurn && /^(?:确认(?:这组|这些|估值)?假设|按这组假设(?:估算|试算)|confirm assumptions)[。！! ]*$/i.test(msg)){
        try{await confirmTurnValuation(valuationTurn,valuationTurn.valuationSettings||valuationTurn.valuationBrief.assumptions)}
        catch(error){say(error.message);draw();await save()}
        return;
      }
      if(valuationTurn && /估值|值多少钱|valuation|what.s it worth/i.test(msg) && !/对比|比较/.test(msg)){
        say(valuationTurn.valuationResult?"估值结果和计算过程都在这份分析里。你也可以调整假设重新估算。":"我把可用的披露和缺的数据整理好了。确认假设后，就能看三种情景下的企业价值。");
        draw();showValuation(valuationTurn);await save();return;
      }
      if(context && d.projectNotes?.[context] && /续费|续约|留存|retention|renew/i.test(msg) && !/筛|换一批/.test(msg)){await analyzeCompany(context,msg);return}
      if(d.name && !["name","memoryConsent"].includes(d.stage)){
        if(d.renewalBatch?.focus?.length && d.stage==="reviewPicks" && /^(?:我)?(?:确认|想继续看|继续研究|继续看|生成报告)/.test(msg) && !/不|别|不要/.test(msg)){$("approvePicks").click();return}
        if(d.renewalBatch && d.stage==="feedback"){await screenRenewal(msg,true);return}
        if(d.renewalBatch && /不合适|换一批|不对口|不太合适/.test(msg)){++d.version;rejectBatch();return}
        if(/续费|续约|继续付钱|再次付费/.test(msg) && /关心|想看|在意|看重|只看|优先|关注/.test(msg)){await screenRenewal(msg,false);return}
        if(d.renewalBatch && !d.ids.length && d.stage==="condition"){await screenRenewal(msg,true);return}
      }
      if(anchor){
        studyAnchor=null;
        d.turns.at(-1).quotedLabel=anchor.label;
        if(await generateSurface(msg,anchor.ids,anchor))return;
      }
      if(d.name && d.stage!=="memoryConsent" && await directMarketCanvas(msg)) return;
      
      if(d.researchContext?.length && !/不合适|重新筛|确认这批|生成报告|一起评审|我想改|我更看重/.test(msg)){
        if(await generateSurface(msg,d.researchContext))return;
        if(d.researchContext.length===1){
          const company=byId.get(d.researchContext[0]);
          const reply=await api("twin/discuss",{id:company.id,words:msg,prior:[]}).catch(()=>null);
          say(reply?.answer || "这份披露还不足以回答。可以先核对 "+company.name+" 的原始资料。");
        }else say("要追问具体业务，可以点一家公司的名称查看披露；也可以告诉我，这几家公司要按什么维度对照。");
        draw();await save();return;
      }
      if(await routeConversation(msg)) return;
      if(await generateSurface(msg)) return;
      const p = byId.get(active) || byId.get(d.selected[0]);
      if (p) {
        draw();
        save();
        try {
          const reply = await api("twin/discuss", {
            id: p.id,
            words: msg,
            prior: [],
          });
          if (reply.answer) {
            say(reply.answer);
            draw();
            save();
            return;
          }
        } catch {}
      }
      say(
        p
          ? "看 " +
              p.name +
              " 时，公开记录给出 " +
              safe(p.date) +
              " 的 MRR " +
              money(p.mrr) +
              "。下一项值得查的是：" +
              (p.publicQuestion || "收入是否持续？")
          : "可以打开项目库查看公开经营资料，再确认本轮要用的条件。",
      );
      draw();
      save();
    };
}
(async () => {
  const [u, ds, dir, valuationModule] = await Promise.all([

    api("me"),
    api("research-projects"),
    fetch("discovery.json").then((r) => r.json()),
    import("/valuation-conversation.js"),
  ]);
  valuationUI=valuationModule;
  rated = ds;
  byId = new Map(ds.map((p) => [p.id, p]));
  for (const x of dir.projects) {
    if (!byId.has(x.domain))
      byId.set(x.domain, {
        id: x.domain,
        name: x.name,
        desc: x.description,
        mrr: x.mrr,
        date: x.metric_date,
        url: x.metric_source || x.url,
      });
  }
  all = [...byId.values()];
  owner = u.email || "";
  if(canvasPreview){
    d.name="Atlas";d.stage="condition";d.criteria="医疗";d.version=1;
    d.ids=match(d.criteria).map(p=>p.id);d.selected=d.ids.slice(0,3);
    const prompt="比较这两家公司的收入，并生成可调增长率的三个月预测";
    say(prompt,true);await build();await generateSurface(prompt);
    $("message").placeholder="试试：改成六个月，增长率 8%，只保留情景 MRR 和披露日期";
  }else if(pendingCompany){if(owner)await resume();else login()}else if(owner && new URLSearchParams(location.search).has("resume")){mobile="report";await resume()}else home(Boolean(owner && u.state?.investorJourney?.name));
})().catch((err) => (root.textContent = err.message));

addEventListener("storage",async e=>{
  if(e.key!=="loka-report-update"||stage!=="work")return;
  const draft=$("message")?.value||"";
  await queue.catch(()=>{});
  const u=await api("me");
  if(u.email!==owner||!u.state?.investorJourney?.exchangeEdit)return;
  ++ticket;d=Object.assign(fresh(),u.state.investorJourney);draw();
  if($("message"))$("message").value=draft;
});
