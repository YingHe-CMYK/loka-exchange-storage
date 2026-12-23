// Only submit an OAuth client to the loopback service that started the flow.
export function gmailConnection({view, call, configured, onConnected, beforeStart}){
  const section=document.createElement("section");
  section.className="gmail-connect";
  const title=document.createElement("h3"); title.textContent="Connect your Gmail";
  const note=document.createElement("p");
  note.textContent="Twin sends this test to your own address and checks this conversation for your reply.";
  section.append(title,note);
  view.panel.prepend(section);
  let configInput;
  if (!configured) {
    const details=document.createElement("details"), summary=document.createElement("summary");
    summary.textContent="Set up the local Google app"; details.open=true; details.append(summary);
    const instructions=document.createElement("p");
    instructions.textContent="In your Google Cloud project, enable Gmail API, add your test email under Audience, then create a Desktop app OAuth client. Select its downloaded JSON here.";
    const actions=document.createElement("div"); actions.className="gmail-setup-links";
    for (const [label,href] of [
      ["Enable Gmail API","https://console.cloud.google.com/flows/enableapi?apiid=gmail.googleapis.com"],
      ["Test users","https://console.cloud.google.com/auth/audience"],
      ["Create OAuth client","https://console.cloud.google.com/auth/clients/create"]
    ]) {
      const anchor=document.createElement("a");anchor.href=href;anchor.textContent=label+" ↗";anchor.target="_blank";anchor.rel="noopener noreferrer";actions.append(anchor);
    }
    const label=document.createElement("label");label.className="outreach-field";label.textContent="Google client JSON";
    configInput=document.createElement("input");configInput.type="file";configInput.accept="application/json,.json";label.append(configInput);
    details.append(instructions,actions,label); section.append(details);
  }
  const progress=document.createElement("div");section.append(progress);
  let stopWaiting=()=>{};
  const waitForGrant=()=>{
    stopWaiting();
    const stopAt=Date.now()+610000;
    let checking=false, stopped=false, timer;
    const stop=()=>{stopped=true;clearInterval(timer);window.removeEventListener("focus",check);view.dialog.removeEventListener("close",stop)};
    const check=async()=>{
      if (!progress.isConnected||stopped) {stop();return;}
      if (Date.now()>stopAt) {stop();progress.replaceChildren();connect.hidden=false;view.status.textContent="Google authorization expired. Authorize again to continue.";return;}
      if (checking) return;
      checking=true;
      try {
        const auth=await call("status");
        if(!stopped&&auth.provider==="gmail-oauth"&&auth.sender&&progress.isConnected){stop();await onConnected(auth);}
      }catch{}finally{checking=false;}
    };
    timer=setInterval(check,3000);
    window.addEventListener("focus",check); view.dialog.addEventListener("close",stop,{once:true});
    stopWaiting=stop;
  };
  const connect=view.action(section,"Authorize Gmail",async()=>{
    let clientConfig;
    if (configInput) {
      const file=configInput.files[0];
      if(!file){configInput.focus();throw Error("Select your Google Desktop app client JSON to continue.");}
      if(file.size>32768)throw Error("Choose the OAuth client JSON downloaded from Google Cloud.");
      try{clientConfig=JSON.parse(await file.text());}catch{throw Error("This file is not a valid Google OAuth client JSON.");}
    }
    await beforeStart();
    const {authorizationUrl}=await call("oauth-start",clientConfig?{clientConfig}:{});
    const url=new URL(authorizationUrl);
    if(url.origin!=="https://accounts.google.com")throw Error("Google authorization could not be started.");
    progress.replaceChildren();
    const open=document.createElement("a");open.href=url.href;open.target="_blank";open.rel="noopener noreferrer";open.textContent="Continue on Google ↗";open.className="gmail-authorize";
    const msg=document.createElement("p");msg.textContent="Approve the requested permissions in your browser, then return here. Your reviewed draft is saved.";
    progress.append(open,msg);connect.hidden=true;open.focus();
    waitForGrant();
    view.action(progress,"Check connection",async()=>{const auth=await call("status");if(auth.provider==="gmail-oauth"&&auth.sender){stopWaiting();if(progress.isConnected)await onConnected(auth);}else throw Error("Waiting for Google authorization. Complete it in your browser.");});
    view.action(progress,"Start again",()=>{stopWaiting();progress.replaceChildren();connect.hidden=false;connect.focus();});
  },true);
}

export function gmailThread({container,view,call,receipt,onReply,reauthorize,auto}){
  const box=document.createElement("section");box.className="gmail-thread";
  const heading=document.createElement("h3");heading.textContent="Gmail conversation";
  const feedback=document.createElement("p");
  feedback.className="outreach-muted"; feedback.setAttribute("role","status");
  const replies=document.createElement("div"), actions=document.createElement("div"); actions.className="gmail-thread-actions";
  const original=document.createElement("details"),summary=document.createElement("summary"),inboxBody=document.createElement("p");
  summary.textContent="Read the copy retrieved from Gmail";inboxBody.className="outreach-letter";
  original.append(summary,inboxBody);original.hidden=true;
  box.append(heading,feedback,original,replies,actions);container.append(box);
  const gmail=document.createElement("a"),query="in:anywhere rfc822msgid:"+receipt.receipt.replace(/^<|>$/g,"");
  gmail.href="https://mail.google.com/mail/u/?authuser="+encodeURIComponent(receipt.to||receipt.recipient)+"#search/"+encodeURIComponent(query);
  gmail.textContent="Open in Gmail ↗";gmail.target="_blank";gmail.rel="noopener noreferrer";actions.append(gmail);
  let data=receipt,loading=false,timer=null,canRead=true,replyVersion=null,followUp=null;
  const refresh=async(manual=false)=>{
    if(loading||!box.isConnected || (!manual&&document.hidden))return;
    loading=true;
    try{
      const result=await call("sync-replies",{id:receipt.id,domain:receipt.domain});
      if(!box.isConnected)return;
      data=result.lastReceipt||data;data.replies=result.replies||data.replies||[];
      followUp=result.followUp||null;
      canRead=true;actions.querySelector(".gmail-reconnect")?.remove();
      render();
    }catch(error){
      feedback.textContent=error.message;
      if(error.status===401||error.status===403||error.status===409){
        canRead=false;
        if(!actions.querySelector(".gmail-reconnect")){
          const btn=view.action(actions,"Reconnect Gmail",reauthorize);btn.className+=" gmail-reconnect";
        }
      }
    }finally{loading=false;}
  };
  function render(){
    feedback.textContent=(data.gmailInbox?.labelIds?.includes("INBOX")?"Original message verified in Gmail inbox. ":"Gmail accepted the outgoing message. ")+
      (data.replies?.length?"":"Reply in Gmail, then return here.");
    const inbox=data.gmailInbox;
    original.hidden=!(inbox?.labelIds?.includes("INBOX")&&typeof inbox.body==="string");
    inboxBody.textContent=original.hidden?"":inbox.body;
    const version=JSON.stringify([data.replies||[],followUp]);
    if(version===replyVersion)return;
    replyVersion=version;
    replies.replaceChildren();
    for (const reply of data.replies||[]) {
      const entry=document.createElement("article");
      const who=document.createElement("small");who.textContent="Gmail reply · "+reply.from+" · "+reply.receivedAt;
      const body=document.createElement("p");body.className="outreach-letter";body.textContent=reply.body;
      entry.append(who,body);
      const prepared=followUp?.replyId===reply.id;
      if(prepared&&followUp.state==="draft")entry.append(Object.assign(document.createElement("p"),{className:"outreach-muted",textContent:"Twin prepared a follow-up using your reply. It is ready for your review."}));
      view.action(entry,prepared?(followUp.state==="sent"?"View sent follow-up":"Review follow-up draft"):"Draft from this reply",()=>onReply(reply),true);
      replies.append(entry);
    }
  }
  render();
  view.action(actions,"Check for replies",()=>refresh(true));
  const check=()=>{if(!box.isConnected){stop();return;}if(canRead)void refresh();};
  function stop(){clearInterval(timer);window.removeEventListener("focus",check);view.dialog.removeEventListener("close",stop);}
  if(auto){timer=setInterval(check,15000);window.addEventListener("focus",check);view.dialog.addEventListener("close",stop,{once:true});void refresh();}
  return refresh;
}
