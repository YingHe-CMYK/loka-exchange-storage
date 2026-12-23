// Loaded only through buildClient. Availability is read-only. Loading the
// page never loads the provider SDK or starts a verification challenge.
const loginPaused='Email sign-in is paused. Publishing and private introductions are unavailable. You can still browse listings and send a direct inquiry.';
async function canSignIn(){
  try {
    const response=await fetch('/auth/status',{cache:'no-store'});
    return response.ok && (await response.json()).enabled===true;
  } catch { return false }
}

async function sellerLogin(host,project,options={}){
  host.innerHTML='<h2>'+esc(options.label||'Seller sign-in')+'</h2><p role="status">Checking sign-in availability…</p>';
  const message=host.querySelector('[role=status]');
  if(!await canSignIn()){message.textContent=loginPaused;return}
  if(!message.isConnected)return;
  message.textContent='';
  const form=document.createElement('form');form.className='form';
  form.innerHTML='<label>Email<input name="email" type="email" maxlength="254" autocomplete="email" required></label>'+
    '<label hidden>Verification code<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="12"></label>'+
    '<button type="submit" class="strong">Send email code</button>';
  message.before(form);
  const {email,code}=form.elements;
  const btn=form.querySelector('button');
  let sentTo='';
  form.onsubmit=async event=>{
    event.preventDefault();
    if(btn.disabled || !form.isConnected)return;
    btn.disabled=true;message.textContent='';
    try {
      if(!await canSignIn()){form.remove();message.textContent=loginPaused;return}
      if(!form.isConnected)return;
      const sdk=await import('/auth-client.js');
      if(!form.isConnected)return;
      if(!sentTo){
        const address=email.value.trim().toLowerCase();
        email.readOnly=true;
        await sdk.send(address);
        sentTo=address;
        code.parentElement.hidden=false;code.required=true;code.focus();
        message.textContent='Enter the code sent to your email.';
        btn.textContent='Sign in';
        return;
      }
      const proof=await sdk.verify(sentTo,code.value.trim());
      if(!form.isConnected)return;
      if(typeof proof?.access!=='string'||!proof.access||typeof proof.identity!=='string'||!proof.identity)
        throw Error('Missing identity proof');
      const response=await fetch('/auth/session',{
        method:'POST',headers:{Authorization:'Bearer '+proof.access,'Content-Type':'application/json'},
        body:JSON.stringify({identity:proof.identity,email:sentTo}),
      });
      if(!response.ok)throw Error('Sign-in rejected');
      const result=await response.json();
      if(result.ok!==true||typeof result.email!=='string'||result.email.toLowerCase()!==sentTo)
        throw Error('Incorrect account');
      // Carry the unsaved draft across a full reload only. The receiving
      // workspace checks the signed-in email and expiry before showing it.
      try{
        if(project)sessionStorage.setItem('loka-sale-transfer',JSON.stringify({
          profile:project.slice(0,4),owner:sentTo,expires:Date.now()+120000,
        }));
        options.beforeReload?.(sentTo);
      }catch{/* The account can still open if session storage is blocked. */}
      history.replaceState(null,'',location.pathname+location.search+'#'+(options.after||'dashboard'));
      location.reload();
    }catch{
      email.readOnly=!!sentTo;
      message.textContent=sentTo?'Could not verify your sign-in. Check the code or reload to request a new one.':'Could not send a code. Check your email and try again.';
    }finally{btn.disabled=false}
  };
}

async function protectedProof(button,round,receipt){
  if(button.disabled)return;
  button.disabled=true;
  try{
    const response=await fetch('/api/rounds/'+encodeURIComponent(round)+'/document/'+encodeURIComponent(receipt),
      {cache:'no-store',headers:{'X-Loka-Workspace':workspacePrefix}});
    if(!response.ok)throw Error('Unavailable');
    const url=URL.createObjectURL(await response.blob());
    const link=document.createElement('a');
    link.href=url;
    link.download=response.headers.get('Content-Disposition')?.match(/filename="?([\w.-]+)/i)?.[1]||'proof';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch{button.textContent='Retry proof download'}
  finally{button.disabled=false}
}
