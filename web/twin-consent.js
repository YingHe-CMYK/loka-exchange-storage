let availableTwin = null;
function consentHome(el) {
  el.innerHTML = '<section class="panel stack"><h1>Connect your Twin</h1><p>Allow Loka to look for your Twin under your signed-in account. You choose which investment judgments to use.</p><button class="primary" id="authorizeTwin">Authorize & find my Twin</button><p role="status"></p></section>';
  el.querySelector("button").onclick=async e=>{
    e.target.disabled=true;
    try {
      const result=await api("identity/authorize",{});
      availableTwin=result.twin;
      s.twinAccess=availableTwin?"select":"create";
      await persist();render();
      if(!availableTwin) sh();
    } catch(err){el.querySelector("[role=status]").textContent=err.message;e.target.disabled=false;}
  };
}
async function selectHome(el){
  if (!availableTwin) {
    el.innerHTML="<p>Loading your judgments…</p>";
    availableTwin=(await api("identity/authorize",{})).twin;
    if(!availableTwin){s.twinAccess="create";await persist();render();sh();return;}
  }
  const twin=availableTwin;
  el.innerHTML='<section class="panel stack"><h1>'+esc(twin.name)+'</h1><p>Select the judgments to use for this shortlist.</p><form class="stack">'+twin.memories.map((m,i)=>'<label class="inlineCheck"><input type="checkbox" value="'+i+'"> '+esc(m.text)+'</label>').join("")+'<button class="primary" disabled>Recommend projects</button></form></section>';
  const f=el.querySelector("form"),button=f.querySelector("button");
  f.onchange=()=>button.disabled=!f.querySelector(":checked");
  f.onsubmit=async e=>{
    e.preventDefault();button.disabled=true;
    const selected=[...f.querySelectorAll(":checked")].map(x=>twin.memories[Number(x.value)]);
    s.twinName=twin.name;
    s.judgments=selected;
    s.profile={...s.profile,name:twin.name,focus:selected.map(x=>x.text).join("\n"),proof:s.profile?.proof||"",avoid:s.profile?.avoid||[],tags:[...new Set(selected.flatMap(x=>x.tags))],confirmedAt:new Date().toISOString()};
    s.assume??={g:0,band:5,c:40,f:10000,w:0};s.notes??=[];s.thread??=[];s.intents??=[];
    s.twinAccess="ready";await persist();generate();render();hide();requestBrief();
  };
}
