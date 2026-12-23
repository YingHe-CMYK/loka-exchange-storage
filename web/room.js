const el=id=>document.getElementById(id),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let key=location.hash.slice(1),room=null,projects={},busy=false;
const actor=sessionStorage.lokaRoomActor||(sessionStorage.lokaRoomActor=crypto.randomUUID());
async function api(action,data={}){const r=await fetch("/lab/room/"+action,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({key,actor,name:el("name").value,...data})});const result=await r.json();if(!r.ok)throw Error(result.error);return result}
const fieldLabels={mrr:"披露 MRR",growth:"披露环比",date:"披露日期",founder:"创始人"};
function value(p,f){if(p[f]==null)return "未披露";if(f==="mrr")return "$"+Number(p.mrr).toLocaleString("en-US");if(f==="growth")return p.growth+"%";return esc(p[f])}
function paint(r){if(room&&r.rev<=room.rev)return;room=r;
el("log").innerHTML=r.messages.map(m=>'<small>'+esc(m.name)+'</small><p>'+esc(m.text)+'</p>').join("");el("log").scrollTop=el("log").scrollHeight;
const ids=r.ids.filter(id=>projects[id]),savedInputs=[...el("board").querySelectorAll("input")].map(e=>e.value);
let sections=r.views.map(v=>{
if(v==="compare"&&ids.length)return '<article><h3>经营对照</h3><div style="overflow:auto"><table><thead><tr><th>公司</th>'+r.fields.map(f=>'<th>'+fieldLabels[f]+'</th>').join("")+'</tr></thead><tbody>'+ids.map(id=>'<tr><td>'+esc(projects[id].name)+'</td>'+r.fields.map(f=>'<td>'+value(projects[id],f)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div></article>';
if(v==="poll"&&ids.length)return '<article><h3>先约见谁</h3>'+ids.map(id=>'<div class="pick"><div><strong>'+esc(projects[id].name)+'</strong><br><small>'+esc(Object.values(r.votes).filter(v=>v.id===id).map(v=>v.name).join("、")||"尚无人选择")+'</small></div><button data-id="'+esc(id)+'">'+(r.votes[actor]?.id===id?"已选择":"我想先见")+'</button></div>').join("")+'</article>';
if(v==="evidence"&&ids.length)return '<article><h3>原始披露</h3>'+ids.map(id=>'<p class="source"><a href="'+esc(projects[id].url)+'" target="_blank" rel="noopener">'+esc(projects[id].name)+' ↗</a> · '+esc(projects[id].date)+'</p>').join("")+'</article>';return ""}).join("");
for(const [label,slot] of Object.entries(r.slots||{})){
sections+='<article><h3>'+esc(label)+'</h3>'+slot.choices.map(choice=>'<div class="pick"><button data-slot="'+esc(label)+'" data-choice="'+esc(choice)+'">'+esc(choice)+'</button><small>'+esc(Object.values(slot.responses).filter(x=>x.choice===choice).map(x=>x.name).join("、"))+'</small></div>').join("")+'</article>';
}
if(r.questions.length)sections+='<article><h3>需要弄清楚的事</h3>'+r.questions.map((q,i)=>'<p>'+esc(q)+'</p>'+r.answered.filter(a=>a.q===q).map(a=>'<blockquote>'+esc(a.by)+' · '+esc(a.text)+'</blockquote>').join("")+'<form data-q="'+i+'"><input required maxlength="600" aria-label="核查记录" placeholder="添加核查记录"><button>记录</button></form>').join("")+'</article>';
el("board").className="liveCanvas";el("board").innerHTML='<small>本轮共同决策 · '+r.rev+'</small><h2>'+esc(r.topic||"正在讨论什么？")+'</h2>'+(sections||'<p class="muted">讨论出现具体公司和待决定的问题后，共用的研究视图会在这里展开。</p>');el("board").querySelectorAll("input").forEach((e,i)=>e.value=savedInputs[i]||"")}
async function act(data){if(busy)return;busy=true;el("state").textContent=data.action==="say"?"正在从讨论中更新决策页…":"正在保存…";try{paint(await api("update",data));if(data.action==="say")el("words").value="";el("state").textContent="已同步到这个房间。"}catch(e){el("state").textContent=e.message}finally{busy=false}}
el("send").onsubmit=e=>{e.preventDefault();act({action:"say",text:el("words").value})};el("example").onclick=e=>act({action:"say",text:e.target.textContent});el("invite").onclick=async()=>{try{await navigator.clipboard.writeText(location.href);el("state").textContent="协作链接已复制。"}catch{el("state").textContent=location.href}};
document.onclick=e=>{if(e.target.matches("button[data-tab]"))document.querySelector("main").dataset.tab=e.target.dataset.tab;if(e.target.dataset.slot)act({action:"choose",slot:e.target.dataset.slot,choice:e.target.dataset.choice});if(e.target.dataset.id)act({action:"vote",id:e.target.dataset.id})};el("board").onsubmit=e=>{e.preventDefault();act({action:"answer",question:room.questions[+e.target.dataset.q],text:e.target.querySelector("input").value})};
(async()=>{projects=Object.fromEntries((await(await fetch("/lab/research-projects")).json()).map(p=>[p.id,p]));if(!key){const ids=(new URLSearchParams(location.search).get("projects")||"").split(",").filter(id=>projects[id]);if(ids.length){
  const chosen=ids.map(id=>projects[id].name).join(" 和 ");
  const mode=new URLSearchParams(location.search).get("view");
  const topics={evidence:"一起核对 "+chosen+" 的原始披露，先看来源和日期。",compare:"一起讨论 "+chosen+" 的经营收入和待核实问题。",poll:"我们想对 "+chosen+" 是否值得继续研究发起表决。"};
  el("words").value=topics[mode]||"我想一起研究 "+chosen+"，先看看这些公司的收入。";
}key=(await api("new")).key;history.replaceState(null,"","#"+key)}paint(await api("read"));setInterval(async()=>{try{paint(await api("read"))}catch{}},1500)})().catch(e=>el("state").textContent=e.message);
