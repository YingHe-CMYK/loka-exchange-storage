class LokaReview extends HTMLElement {
  configure({ids=[],key,onCreate}){
    this.key=key;this.ids=ids;this.onCreate=onCreate;
    this.actor=sessionStorage.lokaRoomActor ||= crypto.randomUUID();
    this.target="";
    this.innerHTML='<button type="button" class="openReview">一起评审这些项目</button><div role="status"></div>';
    this.querySelector('button').onclick=()=>this.open();
    if(key && !this.closest(".exchangeWork"))this.open();
  }
  async request(path,data={}){
    const r=await fetch('/lab/room/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:this.key,actor:this.actor,name:sessionStorage.reviewAlias||'投资人',...data})});
    const result=await r.json();if(!r.ok)throw Error(result.error||'连接失败');return result;
  }
  async open(){
    const start=this.querySelector('.openReview');if(start)start.disabled=true;
    try {
      if(!this.key){this.key=(await this.request('new',{projects:this.ids})).key;this.onCreate?.(this.key)}
      const projects=await (await fetch('/lab/research-projects')).json();
      const room=await this.request('read');
      if(!this.isConnected)return;
      this.innerHTML='<section class="collabSheet"><header><strong>先研究哪家公司？</strong><button type="button">复制评审链接</button></header><label>你的署名 <input maxlength="24" placeholder="投资人"></label><div class="voteScroll"><table class="voteMatrix"><caption>共同选择 · 先研究的公司</caption><thead><tr><th scope="col">参与人</th></tr></thead><tbody></tbody></table></div><small role="status"></small></section>';
      if(this.closest(".exchangeWork")){
        const back=document.createElement("button");back.type="button";back.className="returnToPicks";back.textContent="返回我的候选";
        this.append(back);back.onclick=()=>{clearInterval(this.timer);this.configure({ids:this.ids,key:this.key,onCreate:this.onCreate});this.querySelector("button").focus()};
      }
      const pane=this.closest("#chatPane");
      if(pane && matchMedia("(min-width:761px)").matches)requestAnimationFrame(()=>{
        const sheet=this.closest(".exchangeWork");
        if(sheet?.isConnected)pane.scrollTop+=sheet.getBoundingClientRect().top-innerHeight*.35;
      });
      const alias=this.querySelector('input');alias.value=sessionStorage.reviewAlias||'';alias.oninput=()=>{sessionStorage.reviewAlias=alias.value.trim()};
      const status=this.querySelector('[role=status]');
      this.querySelector('header button').onclick=async()=>{const url=new URL('review.html',location.href);url.hash=this.key;try{await navigator.clipboard.writeText(url.href);status.textContent='已复制，仅分享候选项目和共同选择。'}catch{status.textContent=url.href}};
      const head=this.querySelector("thead tr");
      const body=this.querySelector("tbody");
      const rows=new Map();
      const names=new Map(projects.map(p=>[p.id,p.name]));
      for(const id of room.ids){
        const th=document.createElement("th");th.scope="col";th.textContent=names.get(id)||id;head.append(th);
      }
      const rowFor=(actor)=>{
        if(rows.has(actor))return rows.get(actor);
        const tr=body.insertRow();const label=document.createElement("th");label.scope="row";tr.append(label);
        const cells=new Map();
        for(const id of room.ids){
          const td=tr.insertCell();const cell=document.createElement(actor===this.actor?"button":"span");
          cell.className="voteCell";td.append(cell);
          const mark=document.createElement("span");cell.append(mark);
          const pointer=document.createElement("i");cell.append(pointer);
          if(actor===this.actor){
            cell.type="button";cell.setAttribute("aria-label","优先研究 "+names.get(id));
            cell.onpointerenter=cell.onfocus=()=>{this.target=id};
            cell.onpointermove=e=>{const rect=cell.getBoundingClientRect();this.point={x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height}};
            cell.onpointerleave=cell.onblur=()=>{this.target=""};
            cell.onclick=async()=>{try{await this.request("update",{action:"vote",id});await sync()}catch(e){status.textContent=e.message}};
          }
          cells.set(id,{cell,mark,pointer});
        }
        const row={tr,label,cells};rows.set(actor,row);return row;
      };
      let syncing=false;
      const sync=async()=>{
        if(syncing||!this.isConnected)return;syncing=true;
        try{
          const [r,p]=await Promise.all([this.request("read"),this.request("presence",{target:this.target,...this.point})]);
          const peers=new Map(p.peers.map(person=>[person.actor,person]));
          const actors=new Set([this.actor,...Object.keys(r.votes),...peers.keys()]);
          for(const [key,row] of rows)if(!actors.has(key)){row.tr.remove();rows.delete(key)}
          for(const actor of actors){
            const row=rowFor(actor),vote=r.votes[actor],peer=peers.get(actor);
            row.label.textContent=actor===this.actor?"我":peer?.name||vote?.name||"投资人";
            for(const [id,{cell,mark,pointer}] of row.cells){
              const chosen=vote?.id===id;
              cell.dataset.chosen=String(chosen);
              if(actor===this.actor)cell.setAttribute("aria-pressed",String(chosen));
              mark.textContent=chosen?"优先":"—";
              pointer.hidden=peer?.target!==id;
              if(!pointer.hidden){pointer.textContent="↖ "+peer.name;pointer.style.left=(peer.x*100)+"%";pointer.style.top=(peer.y*100)+"%"}
            }
          }
        }catch(e){status.textContent=e.message}finally{syncing=false}
      };
      await sync();if(this.isConnected)this.timer=setInterval(sync,1100);
    }catch(e){if(start)start.disabled=false;this.querySelector('[role=status]').textContent=e.message}
  }
  disconnectedCallback(){clearInterval(this.timer)}
}
customElements.define('loka-review',LokaReview);
