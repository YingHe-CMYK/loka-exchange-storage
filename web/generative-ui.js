// Each conversation turn owns its generated component tree and scenario inputs.
function renderSurface(turn) {
  if(turn.roundBook)return roundBookHTML(turn.roundBook);
  if(turn.marketView)return turn === d.turns.findLast(t=>t.marketView) ? marketViewHTML(turn.marketView) : "";
  if(turn.nextSurface)return '<button type="button" class="jumpToStudy" data-focus-surface="'+safe(turn.nextSurface)+'">查看当前版本 ↓</button>';
  if(turn.canvasPending){
    const pending=turn.canvasPending, sources=(pending.ids||[]).map(id=>byId.get(id)?.name).filter(Boolean);
    return '<div class="formingStudy" data-draft-key="'+safe(pending.key)+'"><div class="formingHead"><span class="canvasWorking" role="status">正在编排研究视图</span><button type="button" data-stop-study="'+safe(pending.key)+'">停止生成</button></div><small>'+safe(sources.join(" / "))+'</small><div class="formingBlocks"></div></div>';
  }
  if(turn.retryCanvas && turn.retryCanvas.version===d.version)return '<button type="button" data-retry-canvas="'+d.turns.indexOf(turn)+'">重试这次研究</button>';
  const surface = turn.surface;
  if (!surface) return "";
  if(surface.spec)return renderCanvas(surface);
  const companies = surface.ids.map((id) => byId.get(id)).filter(Boolean);
  return (
    '<div class="gen-surface">' +
    surface.blocks
      .map((block) => {
        if (block === "compare")
          return (
            '<section><h3>经营收入对照</h3><div class="exchange-native">' +
            marketTable(companies) +
            "</div></section>"
          );
        if (block === "evidence")
          return (
            "<section><h3>核对数据来源</h3>" +
            companies
              .map(
                (p) =>
                  '<div class="row"><b>' +
                  safe(p.name) +
                  "</b> · " +
                  safe(p.date) +
                  "<p>" +
                  safe(p.revenueBasis || "公开披露") +
                  '　<a target="_blank" rel="noopener" href="' +
                  safe(p.url) +
                  '">查看原始资料 ↗</a></p></div>',
              )
              .join("") +
            "</section>"
          );
        if (block === "scenario")
          return (
            "<section><h3>三个月后的月经常性收入</h3><label>假设每月增长 <output>" +
            surface.rate +
            '%</output><input type="range" min="-20" max="30" value="' +
            surface.rate +
            '" data-rate="' +
            safe(surface.key) +
            '"></label><div data-projection>' +
            projection(companies, surface.rate) +
            "</div><small>按披露 MRR 连续复利三个月。拖动可修改假设，金额为情景估算。</small></section>"
          );
        return "";
      })
      .join("") +
    "</div>"
  );
}
function mountCanvasHistories(scope) {
  scope.querySelectorAll("[data-history-id]").forEach(host=>{
    const p=byId.get(host.dataset.historyId);
    if(p)drawMrrTrend(host,p.history||[],money,safe);
  });
}
function projection(companies, rate) {
  return companies
    .map(
      (p) =>
        '<div class="ticker"><span>' +
        safe(p.name) +
        "</span><b>" +
        money(p.mrr * (1 + rate / 100) ** 3) +
        "</b></div>",
    )
    .join("");
}
document.addEventListener("input", (e) => {
  if (!e.target.matches("[data-rate]")) return;
  const x = d.turns.find(
    (t) => t.surface?.key === e.target.dataset.rate,
  )?.surface;
  if (!x) return;
  x.rate = Number(e.target.value);
  const panel = e.target.closest("section");
  panel.querySelector("output").textContent = x.rate + "%";
  panel.querySelector("[data-projection]").innerHTML = projection(
    x.ids.map((id) => byId.get(id)),
    x.rate,
  );
});
document.addEventListener("change", (e) => {
  if (e.target.matches("[data-rate]")) save();
});
const canvasFields={mrr:"披露 MRR",growth:"披露月增长",date:"披露日期",founder:"创始人",projected:"情景 MRR"};
function canvasValue(p,field,spec){
 if(field==="projected")return money(Math.round(p.mrr*(1+spec.rate/100)**spec.months));
 if(field==="growth")return p.growth==null?"未披露":p.growth+"%";
 return field==="mrr"?money(p.mrr):p[field]||"未披露";
}
let studyAnchor=null;
function studyAnchorButton(kind,title){
  return '<button type="button" class="askBlock" data-anchor-kind="'+safe(kind)+'" aria-label="引用'+safe(title)+'继续提问"><span aria-hidden="true">↳</span> 追问</button>';
}
function activeStudyAnchor(){
  if(!studyAnchor)return null;
  const surface=d.turns.find(t=>t.surface?.key===studyAnchor.key)?.surface;
  if(!surface||surface.revision!==studyAnchor.revision||surface.version!==d.version){
    studyAnchor=null;
    return null;
  }
  return studyAnchor;
}
function selectStudyAnchor(el){
  const key=el.closest(".liveCanvas")?.dataset.key;
  const surface=d.turns.find(t=>t.surface?.key===key)?.surface;
  if(!surface||surface.version!==d.version)return;
  const kind=el.dataset.anchorKind,atCursor=kind==="cursor";
  const bound=el.closest(".researchBlock")?.dataset.company;
  const node=surface.spec.nodes.find(n=>n.element===kind && (!bound||n.company===bound));
  if(!node&&!atCursor)return;
  const spec=surface.spec;
  const month=Math.min(spec.months,Math.max(0,surface.period??spec.months));
  const label=atCursor?(month?"情景 · 第 "+month+" 个月":"披露起点"):(node.title||spec.title);
  studyAnchor={key,revision:surface.revision,kind,label,ids:node?.company?[node.company]:[...spec.ids]};
  if(atCursor)Object.assign(studyAnchor,{month,rate:spec.rate});
  setResearchContext(spec.ids);
  syncResearchContext();
  $("message")?.focus({preventScroll:true});
}
document.addEventListener("click",e=>{
  const trigger=e.target.closest("[data-anchor-kind]");
  if(trigger)selectStudyAnchor(trigger);
});
function pinStudyControls(surface){
  if(surface.key.startsWith("draft-")||surface.version!==d.version)return "";
  const ids=surface.spec.ids;
  if(d.stage==="reviewPicks" && ids.length===d.draftIds?.length && ids.every(id=>d.draftIds.includes(id))){
    return '<div class="studyDecision"><button type="button" data-study-choice="accept">研究这 '+ids.length+' 家，起草报告</button><button type="button" data-study-choice="revise">这批不合适</button></div>';
  }
  const merged=[...new Set([...d.selected,...ids])];
  const fingerprint=studyFingerprint(surface);
  const saved=d.savedResearch?.fingerprint===fingerprint && ids.every(id=>d.selected.includes(id));
  if(saved)return '<small class="savedStudy">已写入本轮私人投研稿</small>';
  if(merged.length>3)return '<small>本轮报告最多比较三家，请先在报告中调整项目。</small>';
  const names=ids.map(id=>byId.get(id)?.name||id).join("、");
  return '<details class="pinStudy"><summary>写入私人投研稿</summary><p>'+safe(names)+' 的披露和本版研究将加入本轮报告。</p><button type="button" data-pin-study="'+safe(surface.key)+'">确认写入</button></details>';
}
function studyFingerprint(surface){
  return JSON.stringify([surface.version,surface.key,surface.revision,surface.spec,surface.spec.ids.map(id=>byId.get(id)?.date)]);
}
async function pinStudy(key){
  const surface=d.turns.find(t=>t.surface?.key===key)?.surface;
  if(!surface||surface.version!==d.version)return;
  const ids=surface.spec.ids.filter(id=>byId.has(id));
  const merged=[...new Set([...d.selected,...ids])];
  if(!ids.length||merged.length>3)return;
  const starting=!d.selected.length && !d.criteria;
  if(!d.version){
    d.version=1;surface.version=1;
    setResearchContext(d.researchContext||ids);
  }
  const edition=crypto.randomUUID();
  d.savedResearch={edition,key:surface.key,ids:[...ids],spec:structuredClone(surface.spec),fingerprint:studyFingerprint(surface)};
  if(starting)d.criteria="从收入榜手选项目，对照经营披露";
  d.ids=[...new Set([...d.ids,...merged])];d.selected=merged;d.draftIds=[...merged];
  d.sharePermission=null;d.receipt=null;d.stage="approved";d.approved=d.version;
  say("已将你确认的研究写入私人投研稿。");
  mobile=matchMedia("(max-width:760px)").matches?"report":"chat";
  await build();
}
document.addEventListener("click",e=>{
  const choice=e.target.closest("[data-study-choice]");
  if(choice && d.stage==="reviewPicks"){
    if(choice.dataset.studyChoice==="revise")$("declinePicks")?.click();
    else {
      const key=choice.closest(".liveCanvas")?.dataset.key;
      if(key)pinStudy(key);
    }
    return;
  }
  const button=e.target.closest("[data-pin-study]");
  if(button)pinStudy(button.dataset.pinStudy);
});
function comparisonBars(companies,fields,spec){
  return fields.filter(field=>["mrr","growth","projected"].includes(field)).map(field=>{
    const values=companies.map(p=>field==="projected"?p.mrr*(1+spec.rate/100)**spec.months:p[field]);
    const numeric=values.filter(Number.isFinite);
    if(!numeric.length)return "<p>"+canvasFields[field]+"：这些项目尚无可比较的数据。</p>";
    const min=Math.min(0,...numeric),max=Math.max(0,...numeric),span=max-min||1;
    const baseline=-min/span*100;
    const rows=companies.map((p,index)=>{
      const value=values[index];
      const endpoint=Number.isFinite(value)?(value-min)/span*100:baseline;
      const position=Math.min(baseline,endpoint),width=Math.abs(endpoint-baseline);
      const bar='<span class="plotMeasure" aria-hidden="true" style="--zero:'+baseline+'%"><i style="left:'+position+'%;width:'+width+'%"></i></span>';
      return '<div class="plotRow"><button type="button" class="plotName" data-detail="'+safe(p.id)+'">'+safe(p.name)+'</button>'+bar+'<b>'+safe(canvasValue(p,field,spec))+'</b></div>';
    }).join("");
    return '<small>'+canvasFields[field]+'</small>'+rows;
  }).join("");
}
function researchWorksheet(company, controls) {
 const inputs = controls.map(field => {
   const key = JSON.stringify([company.id, field.type, field.label]);
   const value = d.privateResearchInputs?.[key];
   const attrs = ' data-research-input="' + safe(key) + '"';
   let input;
   if (field.type === "toggle") input = '<input type="checkbox"' + attrs + (value === true ? ' checked' : '') + '>';
   if (field.type === "note") input = '<textarea rows="2" maxlength="1200"' + attrs + '>' + safe(value || '') + '</textarea>';
   if (field.type === "choice") input = '<select' + attrs + '><option value="">请选择</option>' + field.options.map(o => '<option' + (value === o ? ' selected' : '') + '>' + safe(o) + '</option>').join("") + '</select>';
   return '<label>' + safe(field.label) + input + '</label>';
 }).join("");
 return '<fieldset class="researchWorksheet"><legend>' + safe(company.name) + '</legend>' + inputs + '</fieldset>';
}
document.addEventListener("input", event => {
 const field = event.target;
 if (!field.dataset.researchInput) return;
 (d.privateResearchInputs ||= {})[field.dataset.researchInput] = field.type === "checkbox" ? field.checked : field.value;
});
document.addEventListener("change", event => {
 if (event.target.dataset.researchInput) save();
});
function renderCanvas(surface){
 const spec=surface.spec, companies=spec.ids.map(id=>byId.get(id)).filter(Boolean);
 const scopedCompanies=companies;
 const content=spec.nodes.map(node=>{
  const companies=node.company?scopedCompanies.filter(p=>p.id===node.company):scopedCompanies;
  if(!companies.length)return "";
  const fields=node.fields.filter(f=>Object.hasOwn(canvasFields,f));
  let body="";
  if(node.element==="workbench")body=companies.map(p=>researchWorksheet(p,node.controls||[])).join("");
  if(node.element==="grid")body='<div class="canvasScroll"><table><thead><tr><th>公司</th>'+fields.map(f=>'<th>'+canvasFields[f]+'</th>').join("")+'</tr></thead><tbody>'+companies.map(p=>'<tr><th>'+safe(p.name)+'</th>'+fields.map(f=>'<td>'+safe(canvasValue(p,f,spec))+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
  if(node.element==="references")body=companies.map(p=>'<p>'+safe(p.name)+' · '+safe(p.date)+'　<a target="_blank" rel="noopener" href="'+safe(p.url)+'">查看披露 ↗</a></p>').join("");
  if(node.element==="bars")body=comparisonBars(companies,fields,spec);
  if(node.element==="coverage")body=companies.map(p=>{
    const history=p.history||[];
    return '<article class="coverageItem"><strong>'+safe(p.name)+'</strong><dl><dt>收入披露</dt><dd>'+history.length+' 条</dd><dt>月环比</dt><dd>'+safe(canvasValue(p,"growth",spec))+'</dd><dt>交付毛利与续费</dt><dd>需另核经营资料</dd></dl></article>';
  }).join("");
  if(node.element==="questions")body=companies.map(p=>'<details class="researchQuestion"><summary>'+safe(p.name)+' · 尽调问题</summary><p>'+safe(node.prompts?.find(q=>q.id===p.id)?.ask||p.publicQuestion||"哪些证据能说明收入可以持续？")+'</p><a href="/room.html?projects='+encodeURIComponent(p.id)+'" target="_blank" rel="noopener">带到共同评审室 ↗</a></details>').join("");
  if(node.element==="timeline")body=companies.map(p=>'<div class="researchHistory"><b>'+safe(p.name)+'</b><div data-history-id="'+safe(p.id)+'"></div></div>').join("");
  if(node.element==="control")body='<label>假设月增长 <output>'+spec.rate+'%</output><input aria-label="假设月增长" data-canvas-rate="'+safe(surface.key)+'" type="range" step="any" min="'+Math.min(-50,spec.rate)+'" max="'+Math.max(100,spec.rate)+'" value="'+spec.rate+'"></label>';
  return body?'<section class="researchBlock" data-company="'+safe(node.company||"")+'" data-lane="'+(["left","right"].includes(node.lane)?node.lane:"full")+'" data-block="'+safe(node.element)+'"><header class="blockHeading"><h3>'+safe(node.title)+'</h3>'+studyAnchorButton(node.element,node.title)+'</header>'+body+'</section>':"";
 }).join("");
 return '<div class="gen-surface liveCanvas" data-key="'+safe(surface.key)+'"><small>互动研究 · 修订 '+surface.revision+'</small><h2>'+safe(spec.title)+'</h2>'+(spec.nodes.some(n=>n.element==="control")?scenarioPath(companies,spec,surface.period):"")+content+(spec.nodes.some(n=>n.element==="control"||n.fields.includes("projected"))?'<small>情景假设：连续 '+spec.months+' 个月按 '+spec.rate+'% 复利，仅计算 MRR。</small>':'')+(surface.previousSpec?'<button type="button" data-undo-research="'+safe(surface.key)+'">恢复上一版</button>':'')+pinStudyControls(surface)+'</div>';
}
document.addEventListener("input",e=>{
 const key=e.target.dataset.canvasRate;if(!key)return;
 const surface=d.turns.find(t=>t.surface?.key===key)?.surface;if(!surface)return;
 surface.spec.rate=Math.round(Number(e.target.value)*100)/100;
 const holder=e.target.closest(".liveCanvas"),temp=document.createElement("div");temp.innerHTML=renderCanvas(surface);
 const updated=temp.firstElementChild;
 syncPublishState();
 [...holder.children].forEach((child,i)=>{if(child.contains(e.target)){child.querySelector("output").textContent=surface.spec.rate+"%"}else{const replacement=updated.children[i].cloneNode(true);child.replaceWith(replacement);mountCanvasHistories(replacement)}});
});
document.addEventListener("change",e=>{if(e.target.dataset.canvasRate)save()});
function scenarioPath(companies, spec, cursor) {
  const steps = Math.max(1, Math.min(36, spec.months));
  const period = Math.min(steps, Math.max(0, cursor ?? steps));
  const width = 440, height = 102, pad = 6;
  const projected = (p,m) => p.mrr * (1 + spec.rate / 100) ** m;
  const peak = Math.max(1,...companies.map(p=>Math.max(p.mrr,projected(p,steps))));
  const x = m => pad + (width-2*pad)*m/steps;
  const y = value => height-pad-(height-2*pad)*value/peak;
  const label = period===0?"披露起点":"第 "+period+" 个月";
  const paths = companies.map((p,index)=>{
    const points=Array.from({length:steps+1},(_,m)=>x(m).toFixed(1)+","+y(projected(p,m)).toFixed(1)).join(" ");
    return '<polyline points="'+points+'" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="'+["none","6 3","2 3"][index%3]+'"/>';
  }).join("");
  const marks=companies.map(p=>'<circle cx="'+x(period)+'" cy="'+y(projected(p,period))+'" r="3.4" fill="white" stroke="currentColor"/>').join("");
  const legend=companies.map((p,i)=>'<li><i class="pathStyle'+i+'" aria-hidden="true"></i>'+safe(p.name)+' <b>'+money(Math.round(projected(p,period)))+'</b></li>').join("");
  return '<figure class="scenarioPath"><figcaption>MRR 情景路径 · 假设推算</figcaption><svg tabindex="0" role="slider" aria-label="查看推演月份" aria-valuemin="0" aria-valuemax="'+steps+'" aria-valuenow="'+period+'" aria-valuetext="'+label+'" viewBox="0 0 '+width+' '+height+'"><line x1="'+x(period)+'" x2="'+x(period)+'" y1="0" y2="'+height+'" stroke="#a4afa8" stroke-dasharray="2 3"/>'+paths+marks+'</svg><div><small>披露起点</small><small>第 '+steps+' 个月</small></div><p class="periodReadout">当前读取 · '+label+'</p><ul>'+legend+'</ul>'+studyAnchorButton('cursor','图中月份')+'</figure>';
}
function pickScenarioMonth(svg,month) {
  const host=svg.closest(".liveCanvas");
  const surface=d.turns.find(t=>t.surface?.key===host.dataset.key)?.surface;
  if(!surface)return;
  surface.period=Math.max(0,Math.min(surface.spec.months,month));
  const tpl=document.createElement("template");
  tpl.innerHTML=scenarioPath(surface.spec.ids.map(id=>byId.get(id)).filter(Boolean),surface.spec,surface.period);
  const figure=svg.closest("figure"),updated=tpl.content.firstElementChild,newSvg=updated.querySelector("svg");
  svg.replaceChildren(...newSvg.childNodes);
  svg.setAttribute("aria-valuenow",String(surface.period));
  svg.setAttribute("aria-valuetext",newSvg.getAttribute("aria-valuetext"));
  figure.querySelector(".periodReadout").textContent=updated.querySelector(".periodReadout").textContent;
  figure.querySelector("ul").replaceChildren(...updated.querySelector("ul").childNodes);
}
document.addEventListener("pointerdown",e=>{
  const svg=e.target.closest(".scenarioPath svg");
  if(!svg)return;
  const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  pickScenarioMonth(svg,Math.round((point.x-6)/428*Number(svg.getAttribute("aria-valuemax"))));
  save();
});
document.addEventListener("keydown",e=>{
  const svg=e.target.closest(".scenarioPath svg");
  if(!svg||!["ArrowRight","ArrowLeft","Home","End"].includes(e.key))return;
  e.preventDefault();
  const here=Number(svg.getAttribute("aria-valuenow")),last=Number(svg.getAttribute("aria-valuemax"));
  pickScenarioMonth(svg,({ArrowRight:here+1,ArrowLeft:here-1,Home:0,End:last})[e.key]);save();
});
function researchRequestText(text){
  return /比较|对照|来源|证据|情景|假设|收入|MRR|预测|增长|表格|图|创始人|日期|缺口|披露|尽调|对比|图表|forecast|compare|evidence|chart|table|revenue/i.test(text);
}
let canvasStream=null;
function cancelCanvas(){
  ++canvasRequest;
  canvasStream?.abort();
  canvasStream=null;
}
document.addEventListener("click",e=>{
  const button=e.target.closest("[data-stop-study]");
  if(!button)return;
  const turn=d.turns.find(t=>t.canvasPending?.key===button.dataset.stopStudy);
  if(!turn||turn.canvasPending.key!==currentDraftKey)return;
  turn.stoppedByUser=true;cancelCanvas();$("message")?.focus();
});
let currentDraftKey=null;
async function requestLayout(input,onPartial,signal){
  const path=canvasPreview?"preview-canvas":"twin/canvas";
  const response=await fetch("/lab/"+path,{
    method:"POST",signal,
    headers:{"Content-Type":"application/json","Accept":"application/x-ndjson","X-Loka-Account":owner},
    body:JSON.stringify(input)
  });
  if(!response.ok)throw Error("研究请求失败");
  if(!response.headers.get("Content-Type")?.includes("application/x-ndjson"))return response.json();
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let buffer="",complete=null;
  try{
    while(true){
      const {value,done}=await reader.read();
      buffer+=decoder.decode(value,{stream:!done});
      const lines=buffer.split("\n");buffer=lines.pop();
      for(const line of lines){
        if(!line.trim())continue;
        const event=JSON.parse(line);
        if(event.event==="layout")onPartial(event.data);
        if(event.event==="complete")complete=event.data;
        if(event.event==="error")throw Error(event.data.message);
      }
      if(done)break;
    }
  }finally{reader.releaseLock()}
  if(!complete)throw Error("研究结果未接收完整");
  return complete;
}
let canvasRequest=0;
async function generateSurface(msg, projectIds=d.selected,focus=null){
 cancelCanvas();
 const request=canvasRequest,version=d.version,ids=[...projectIds],controller=new AbortController();canvasStream=controller;
 const prior=[...d.turns].reverse().find(t=>t.surface?.spec && t.surface.version===version &&
   (!ids.length || ids.length===t.surface.spec.ids.length && ids.every(id=>t.surface.spec.ids.includes(id))));
 const expected=JSON.stringify(projectIds), usesSelection=projectIds===d.selected;
 const draftKey=crypto.randomUUID();currentDraftKey=draftKey;
 const turn={text:"正在整理这次研究…",canvasPending:{key:draftKey,msg,ids,version,focus}};d.turns.push(turn);draw();
 let spec;
 try{
   spec=await requestLayout({words:msg,ids,previous:prior?.surface.spec||null,focus,criterion:d.criteria||""},part=>{
     if(request!==canvasRequest||version!==d.version)return;
     const live=root.querySelector('[data-draft-key="'+draftKey+'"] .formingBlocks');
     if(!live||!part.nodes?.length)return;
     const surface={key:"draft-"+draftKey,revision:(prior?.surface.revision||0)+1,spec:part};
     const tpl=document.createElement("template");
     tpl.innerHTML=renderCanvas(surface);
     const rendered=tpl.content.firstElementChild;
     rendered.classList.replace("liveCanvas","formingCanvas");rendered.inert=true;
     live.replaceChildren(rendered);
     mountCanvasHistories(live);
   },controller.signal);
 }
 catch{
   delete turn.canvasPending;
   if(turn.stoppedByUser){
     delete turn.stoppedByUser;
     turn.text="已停止生成，可以继续对话或重新生成这份研究。";
     turn.retryCanvas={msg,ids,version,focus};draw();await save();return true;
   }
   if(request!==canvasRequest||version!==d.version){turn.text="已切换研究范围。";draw();await save();return true}
   turn.text="研究视图暂时未能生成。你的比较项目和上一版研究都已保留。";
   turn.retryCanvas={msg,ids,version,focus};draw();await save();return true;
 }
 delete turn.canvasPending;
 if(request!==canvasRequest||version!==d.version||(usesSelection && expected!==JSON.stringify(d.selected))){turn.text="已按较新的请求继续。";draw();await save();return true}
 if(ids.length && !/(?:只看|只留|单看|只研究|仅看)第[一二三123]家/.test(msg) && !rated.some(p=>msg.toLowerCase().includes(p.name.toLowerCase())))spec.ids=ids.filter(id=>rated.some(p=>p.id===id)).slice(0,3);
 if(!spec.nodes?.length||!spec.ids?.length){
   if(spec.message){turn.text=spec.message;draw();await save();return true}
   if(researchRequestText(msg)){
     turn.text="还不能确定要怎样展示这次研究。你想核对原始披露，还是比较项目收入？";
     draw();await save();return true;
   }
   const index=d.turns.indexOf(turn);if(index>=0)d.turns.splice(index,1);draw();return false;
 }
 const only=msg.match(/(?:只保留|只显示|only show)([^。！？]*)/i);
 if(only && /表格|表|table/i.test(only[1])){
   const columns=[["projected",/情景\s*MRR|预测收入|projected/i],["mrr",/披露\s*MRR|当前收入|current MRR/i],["date",/日期|date/i],["founder",/创始人|founder/i],["growth",/环比|披露月增长|MoM/i]]
     .map(([field,pattern])=>({field,position:only[1].search(pattern)})).filter(x=>x.position>=0).sort((a,b)=>a.position-b.position).map(x=>x.field);
   const grid=spec.nodes.find(n=>n.element==="grid");
   if(columns.length)spec.nodes=[{element:"grid",title:grid?.title||"项目比较",fields:columns}];
 }
 const surface=prior?.surface||{key:crypto.randomUUID(),revision:0,version};
 if(prior)surface.previousSpec=structuredClone(surface.spec);
 surface.spec=spec;surface.revision++;
 if(ids.length && spec.ids.length<ids.length)setResearchContext(spec.ids);
 if(prior){delete prior.surface;prior.text="研究视图已更新。";prior.nextSurface=surface.key}
 turn.text=prior?"已按你的追问更新。":"这份视图可以直接调整。";turn.surface=surface;draw();await save();
 document.querySelector('[data-key="'+surface.key+'"]')?.scrollIntoView({block:"nearest"});return true;
}

async function readRoundSnapshot() {
  const response=await fetch("/api/v1/public-rounds",{cache:"no-store"});
  if(!response.ok)throw Error("融资轮列表暂时未能读取");
  const result=await response.json();
  return result.rounds.map(r=>({...r,available:Math.max(0,r.allocation-r.confirmed)}));
}
function roundBookHTML(book){
  const shown=book.rows.filter(r=>!book.openOnly||r.available>0);
  const rows=shown.map(r=>'<a href="/#financing/'+encodeURIComponent(r.id)+'" target="_blank" rel="noopener"><span>'+safe(r.name)+'<small>'+safe(r.sector)+'</small></span><b>'+money(r.available)+'<small>可认购额度</small></b></a>').join("");
  return '<section class="roundBook" data-book="'+safe(book.key)+'"><header><h3>融资轮交易列表</h3><a class="bookAll" href="/#cashflow-market" target="_blank" rel="noopener">进入市场 ↗</a></header><div class="bookControls"><label><input type="checkbox" data-open-rounds '+(book.openOnly?"checked":"")+'> 仅看有额度</label><button type="button" data-refresh-book>刷新额度</button></div>'+rows+(rows?'':'<p>当前没有符合条件的融资轮。</p>')+'<footer>本地市场快照 · '+safe(new Date(book.at).toLocaleString("zh-CN",{hour12:false}))+'</footer></section>';
}
async function showRoundBook(){
  cancelCanvas();
  const turn={text:"正在读取交易所的融资轮。"};d.turns.push(turn);draw();
  try{turn.roundBook={key:crypto.randomUUID(),rows:await readRoundSnapshot(),openOnly:true,at:Date.now()};turn.text="按当前可认购额度查看本轮条款。"}
  catch{turn.text="暂时读不到额度。你可以重新询问，或直接打开交易列表。"}
  draw();await save();$("turns")?.lastElementChild?.scrollIntoView({block:"nearest"});
}
document.addEventListener("change",e=>{
  if(!e.target.matches("[data-open-rounds]"))return;
  const host=e.target.closest(".roundBook"),book=d.turns.find(t=>t.roundBook?.key===host.dataset.book)?.roundBook;
  if(!book)return;
  book.openOnly=e.target.checked;host.outerHTML=roundBookHTML(book);save();
});
document.addEventListener("click",async e=>{
  if(!e.target.closest("[data-refresh-book]"))return;
  const host=e.target.closest(".roundBook"),book=d.turns.find(t=>t.roundBook?.key===host.dataset.book)?.roundBook;
  if(!book)return;
  e.target.disabled=true;
  try{book.rows=await readRoundSnapshot();book.at=Date.now();draw();await save()}
  catch{e.target.disabled=false;notice("刷新失败，保留上次读取的额度。")}
});
// Browsing is independent of confirmed investment criteria and report membership.
function sortedMarketProjects(view){
  const field=view.order||"mrr";
  const known=[...rated].filter(project=>project.mrr!=null);
  known.sort((a,b)=>{
    if(field==="date")return (b.date||"").localeCompare(a.date||"")||b.mrr-a.mrr;
    if(field==="growth")return (b.growth??-Infinity)-(a.growth??-Infinity)||b.mrr-a.mrr;
    return b.mrr-a.mrr||a.name.localeCompare(b.name);
  });
  const query=view.query.trim().toLocaleLowerCase();
  return known.filter(project=>[project.name,project.id,...project.tags].join(" ").toLocaleLowerCase().includes(query));
}
function marketList(view){
  const projects=sortedMarketProjects(view);
  const rows=projects.map(p=>{
    const picked=view.ids.includes(p.id);
    const company='<button type="button" class="mvCompany" data-detail="'+safe(p.id)+'">'+projectLogo(p)+'<span>'+safe(p.name)+'<small>'+safe(p.date||"日期未披露")+'</small></span></button>';
    const choice='<button type="button" aria-label="对比 '+safe(p.name)+'" data-canvas-pick="'+safe(p.id)+'" aria-pressed="'+picked+'">'+(picked?'已选':'对比')+'</button>';
    return '<div class="mvRow">'+company+'<b>'+money(p.mrr)+'</b><span class="mvGrowth">'+safe(canvasValue(p,"growth",{}))+'</span>'+choice+'</div>';
  }).join("");
  return '<div class="mvList">'+(rows||'<p role="status">没有找到相关公司</p>')+'</div>';
}
function marketViewHTML(v){
  const chosen=v.ids.map(id=>byId.get(id)).filter(Boolean);
  const sorts=[["mrr","MRR"],["growth","月增长"],["date","披露日期"]];
  const order='<label class="mvOrder">排序 <select aria-label="收入榜排序" data-order-market>'+sorts.map(([value,label])=>'<option value="'+value+'" '+(value===(v.order||"mrr")?'selected':'')+'>'+label+' ↓</option>').join("")+'</select></label>';
  const peak=Math.max(1,...chosen.map(p=>p.mrr||0));
  const compare=chosen.map(p=>'<article><div class="mvIdentity">'+projectLogo(p)+'<button data-detail="'+safe(p.id)+'">'+safe(p.name)+'</button></div><strong>'+money(p.mrr)+'</strong><div class="mvMeasure"><i style="width:'+Math.max(0,100*p.mrr/peak)+'%"></i></div><small>披露 MRR · '+safe(p.date)+'</small><p>'+((p.history||[]).length>1?'收录 '+p.history.length+' 条收入披露，可在详情中查看。':'收录一个收入观察点，尚不能据此判断连续增长。')+'</p><a target="_blank" rel="noopener" href="'+safe(p.url)+'">核对原始披露 ↗</a></article>').join("");
  return '<section class="marketView" data-market-view="'+safe(v.key)+'"><header><h3>'+(v.mode==="list"?'浏览收入榜':'对照经营披露')+'</h3><small>Exchange 项目快照</small></header>'+(v.mode==="list"?'<input type="search" aria-label="在研究画布搜索公司" placeholder="搜索公司、域名或标签" value="'+safe(v.query)+'"><div class="mvListTools">'+order+'<span>MRR · USD</span><span>月增长</span></div>'+marketList(v)+'<button data-canvas-mode="compare" '+(chosen.length?'':'disabled')+'>查看对照 · '+chosen.length+'</button>':'<div class="mvCompare">'+compare+'</div><button data-canvas-mode="list">调整项目</button> <button data-canvas-run="evidence">查证据缺口</button> <button data-canvas-run="scenario">推演收入情景</button>')+'</section>';
}
function marketTurn(el){return d.turns.find(t=>t.marketView?.key===el.closest("[data-market-view]")?.dataset.marketView)}
function refreshMarket(el,v){
  const host=el.closest("[data-market-view]");
  const scroll=host.querySelector(".mvList")?.scrollTop||0;
  const template=document.createElement("template");template.innerHTML=marketViewHTML(v);
  const next=template.content.firstElementChild;host.replaceWith(next);
  const list=next.querySelector(".mvList");if(list)list.scrollTop=scroll;
}
function repaintMarketRows(input){
  const view=marketTurn(input).marketView;
  const holder=input.closest(".marketView").querySelector(".mvList");
  const template=document.createElement("template");template.innerHTML=marketList(view);
  holder.replaceWith(template.content);
}
document.addEventListener("input",e=>{
 if(!e.target.matches(".marketView input"))return;
 const v=marketTurn(e.target).marketView;v.query=e.target.value;
 repaintMarketRows(e.target);
});
document.addEventListener("change",e=>{
  if(!e.target.matches("[data-order-market]"))return;
  const view=marketTurn(e.target).marketView;view.order=e.target.value;
  repaintMarketRows(e.target);save();
});
async function awaitMarketAction(el){
 const v=marketTurn(el)?.marketView;if(!v)return;
 cancelCanvas();
 if(el.dataset.canvasRun){
   const prompt=el.dataset.canvasRun==="evidence"?"只留原始披露和证据缺口。哪些是真有数据的？":"比较所选公司的收入，并生成可调整增长率的三个月预测";
   setResearchContext(v.ids);say(prompt,true);await generateSurface(prompt,v.ids);return;
 }
 if(el.dataset.canvasPick){const id=el.dataset.canvasPick;if(!v.ids.includes(id)&&v.ids.length>=3){notice("一次最多对比三家公司");return}v.ids=v.ids.includes(id)?v.ids.filter(x=>x!==id):[...v.ids,id]}
 else {v.mode=el.dataset.canvasMode;setResearchContext(v.mode==="compare"?v.ids:[])}
 const selector=el.dataset.canvasPick?'[data-canvas-pick="'+CSS.escape(el.dataset.canvasPick)+'"]':'[data-canvas-mode]';const key=v.key;refreshMarket(el,v);syncResearchContext();document.querySelector('[data-market-view="'+CSS.escape(key)+'"] '+selector)?.focus({preventScroll:true});await save();
}
async function directMarketCanvas(msg){
 const mark = msg.match(/(?:只看|只留|只研究|比较)我(?:已)?(?:标记|选择)(?:为|了|的)?[“「‘"]?([^”」’"的，。！？]{1,16})(?:[”」’"]|的项目|的公司)/);
 if(mark){
   const target = mark[1].trim();
   const ids = new Set();
   for(const [key,value] of Object.entries(d.privateResearchInputs || {})){
     const [id,type] = JSON.parse(key);
     if(type==="choice" && value===target && byId.has(id)) ids.add(id);
   }
   if(!ids.size){say("目前没有项目被你标记为“"+target+"”。可以回到研究画布修改选择。");draw();await save();return true}
   const scope=[...ids].slice(0,3);
   setResearchContext(scope);
   return await generateSurface("对照这些项目的已披露收入、日期和原始来源。",scope);
 }

 if(/交易列表|融资轮列表|哪些.*(?:正在融资|可以认购|还有额度)|(?:查看|打开|看看).*融资轮|open (?:funding )?rounds/i.test(msg)){
   await showRoundBook();return true;
 }
 const names=rated.filter(p=>msg.toLowerCase().includes(p.name.toLowerCase())).map(p=>p.id);
 const previousTurn=d.turns.findLast(t=>t.marketView);
 const prior=previousTurn?.marketView;
 const sorting=msg.match(/按(?:照)?(MRR|收入|月增长|增长率|月环比|披露日期|披露时间)(?:从高到低|降序|倒序|排序|排)/i);
 if(sorting){
   const order=/日期|时间/.test(sorting[1])?"date":/增长|环比/.test(sorting[1])?"growth":"mrr";
   const view=prior||{key:crypto.randomUUID(),ids:[],query:""};
   view.order=order;view.mode="list";
   say("已按"+({date:"最近披露时间",growth:"披露月增长率",mrr:"披露 MRR"})[order]+"重新排列收入榜。");
   if(!prior)d.turns.at(-1).marketView=view;
   draw();root.querySelector('[data-market-view="'+CSS.escape(view.key)+'"]')?.scrollIntoView({block:"nearest"});await save();return true;
 }
 if(names.length>3){
   say("先选最多三家公司放在一起比较。");d.turns.at(-1).marketView={key:crypto.randomUUID(),query:"",ids:[],mode:"list"};
   draw();await save();return true;
 }
 const researchAsk=/工作区|核查单|备注|勾选|画|对照表|按月|可视化|情景|推演|原始披露|核对来源|缺口|历史数据|尽调问题|假设|forecast|chart|timeline|evidence/i;
 if(names.length && researchAsk.test(msg)){
   setResearchContext(names.slice(0,3));
   return await generateSurface(msg,d.researchContext);
 }
 if(d.researchContext?.length && prior?.ids.length && /(?:推演|预测|如果每月|假设.*增长|情景|只看来源|对照来源|按.*画图)/.test(msg)){
   if(/(?:资料|笔记).*(?:我曾|我认为)/.test(msg))return false;
   return await generateSurface(msg,names.length?names:d.researchContext);
 }
 const search=msg.match(/^(?:搜索|查找|搜一下)\s*(.+)$/);
 const compare=/对比|比较/.test(msg);
 if(!search&&!/打开.*(?:榜|项目库)|看看.*收入榜|浏览.*项目/.test(msg)&&!(compare&&(names.length||prior?.ids.length)))return false;
 const ids=names.length?names:prior?.ids||[];
 say(compare?'把选中的公司放在一起，先对照同一口径的收入和披露日期。':'可以在这里查公司，也可以选几家一起比较。');
 cancelCanvas();setResearchContext(compare?ids:[]);
 if(previousTurn)delete previousTurn.marketView;
 d.turns.at(-1).marketView={key:prior?.key||crypto.randomUUID(),query:search?.[1]?.trim()??prior?.query??"",order:prior?.order||"mrr",ids,mode:compare&&ids.length?"compare":"list"};
 draw();document.querySelector("#turns .turn:last-child .marketView")?.scrollIntoView({block:"nearest"});await save();return true;
}
