;(()=>{
 const slugs=new Map(__COMPANIES__)
 function mount(){
  const el=document.querySelector('.company-detail .official-action')
  if(!el||el.querySelector('.loka-embed'))return
  const domain=el.closest('article')?.querySelector('company-contact')?.getAttribute('domain')||location.hash.slice(9)
  if(!slugs.has(domain))return
  const slug=domain.split('.')[0],name=slugs.get(domain)
  const trigger=document.createElement('button')
  trigger.className='loka-embed';trigger.type='button';trigger.textContent='Claim as founder'
  trigger.style.cssText='font:600 13px Arial;border:1px solid #d8dfe1;border-radius:9px;background:white;color:#203335;padding:9px 12px;cursor:pointer;white-space:nowrap'
  el.append(trigger)
  const endpoint='/api/research-claim?domain='+encodeURIComponent(domain)
  async function request(method='GET'){
   const res=await fetch(endpoint,{method,cache:'no-store'})
   if(!res.ok)throw Error('Verification unavailable. Please try again.')
   return res.json()
  }
  function label(ok){trigger.textContent=ok?'Share research card':'Claim as founder'}
  label(false)
  request().then(data=>label(data.verified===true)).catch(()=>label(false))
  trigger.onclick=()=>{
   const host=document.createElement('div'),root=host.attachShadow({mode:'open'})
   document.body.append(host)
   root.innerHTML=`<style>
   *{box-sizing:border-box}dialog{margin:auto;width:min(496px,calc(100vw - 28px));max-height:94dvh;overflow:auto;border:none;border-radius:22px;padding:28px;color:#15191e;background:white;font:14px/1.5 Arial,sans-serif;box-shadow:0 24px 90px #0b16232e}dialog::backdrop{background:#101a2959;backdrop-filter:blur(4px)}
   header,nav,.pair{display:flex;align-items:center;gap:10px}header{font-weight:bold;font-size:16px}header img{height:36px;width:36px;border:1px solid #e5e9ed;border-radius:11px;padding:4px}header small{font-weight:400}small,p{color:#606a76}small{font-size:12px}h2{font-size:25px;letter-spacing:-.85px;margin:23px 0 4px;line-height:1.22}p{margin:7px 0 19px}button{font:600 14px Arial;color:inherit;background:white;border:1px solid #dce1e6;border-radius:11px;padding:0 14px;min-height:44px;cursor:pointer}button:hover{filter:brightness(.94)}button:disabled{opacity:.6;cursor:wait}button.primary{background:#191d23;color:white;border:0;width:100%;min-height:48px}header button{margin-left:auto;font:24px Arial;border:none;padding:0;width:36px;min-height:36px;color:#525a62;background:#f5f6f7;border-radius:50%}
   section{background:#f6f7f9;border:1px solid #ebeef1;padding:15px 17px;border-radius:14px;margin:17px 0}
   .pair{justify-content:space-between}.pair+.pair{border-top:1px solid #e0e5eb;margin-top:10px;padding-top:10px}.pair button{border:0;background:none;padding:0 3px;color:#354357;font-size:13px}code{display:block;font:13px/1.45 monospace;overflow-wrap:anywhere;margin-top:4px}footer{margin-top:18px}aside{font-size:13px;color:#77521c;padding:12px 14px;background:#fff6e6;border-radius:10px;margin:14px 0}nav{justify-content:space-between}nav span{background:#f1f3f5;border-radius:10px;padding:3px}nav button{font-size:12px;min-height:32px;background:none;border:0;color:#616a76;border-radius:8px}nav button[aria-pressed=true]{color:#191d22;background:white;box-shadow:0 1px 4px #12213520}
   figure{margin:12px 0;display:grid;place-items:center;height:174px;background:radial-gradient(#dfe3e7 .8px,transparent 1px) 0 0/13px 13px,#f7f8fa;border-radius:14px}figure.dark{background:radial-gradient(#293536 .8px,transparent 1px) 0 0/13px 13px,#0d171b}figure img{display:block;max-width:100%;filter:drop-shadow(0 5px 8px #0b233210)}
   .actions{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:20px}.tick{margin:28px auto 0;border:6px solid #e5f5f1;border-radius:50%;background:#105b50;color:white;width:66px;height:66px;display:grid;place-items:center;font-size:28px}.success{text-align:center}textarea{width:100%;border:1px solid #ddd;border-radius:10px;padding:10px}summary{cursor:pointer;color:#55616e;font-size:13px;margin:15px 0 8px}
   @media(max-width:500px){dialog{padding:20px}h2{font-size:22px}.actions button{padding:0 5px;font-size:13px}section{padding:12px}figure{height:150px}}
   </style><dialog aria-labelledby="heading"><header><img alt=""><span></span><small></small><button aria-label="Close">×</button></header><main></main></dialog>`
   const $=s=>root.querySelector(s),dlg=$('dialog'),main=$('main')
   const logo=el.closest('article').querySelector('.project-identity img')
   if(logo){const icon=$('header img');icon.onerror=()=>icon.remove();icon.src=logo.src}else $('header img').remove()
   $('header span').textContent=name;$('header small').textContent=domain
   $('header button').onclick=()=>dlg.close();dlg.onclose=()=>{host.remove();trigger.focus()}
   function page(title,html){
    main.innerHTML='<h2 id="heading" tabindex="-1">'+title+'</h2>'+html
    if(dlg.open)$('h2').focus({preventScroll:true})
    dlg.scrollTop=0
   }
   async function copy(btn,value){
    try{await navigator.clipboard.writeText(value);const old=btn.textContent;btn.textContent='Copied';setTimeout(()=>btn.textContent=old,1800)}
    catch{const field=document.createElement('textarea');field.value=value;main.append(field);field.select()}
   }
   function intro(){
    page('Claim '+name,'<p>Verify control of '+domain+' to share your company’s research badge.</p><section><b>1　Add a DNS record</b><p>Use your domain provider or ask your website administrator.</p><b>2　Confirm access</b><div>We’ll check the record and unlock sharing.</div></section><small>This checks domain access only. It does not verify personal identity or revenue.</small><footer><button class="primary">Get TXT record</button></footer>')
    $('.primary').onclick=init
   }
   async function init(){
    const b=$('.primary');b.disabled=true;b.textContent='Preparing record…'
    try{
     const data=await request('POST')
     if(!data.value||!data.record)throw Error()
     page('Verify your domain','<p>Add this TXT record to the DNS settings for <b>'+domain+'</b>. Leave TTL at its default.</p><section></section><small>Keep the record in place. Access lasts up to 30 days in this browser.</small><div role="status"></div><footer><button class="primary">Verify domain</button></footer>')
     for(const [key,value] of [['Host','_loka-research'],['Value',data.value]]){
      const row=document.createElement('div');row.className='pair'
      row.innerHTML='<div><small>'+key+'</small><code></code></div><button aria-label="Copy '+key+'">Copy</button>'
      row.querySelector('code').textContent=value
      const cp=row.querySelector('button');cp.onclick=()=>copy(cp,value);$('section').append(row)
     }
     $('.primary').onclick=check
    }catch{b.disabled=false;b.textContent='Retry · Get TXT record'}
   }
   async function check(){
    const b=$('.primary'),status=$('[role=status]')
    b.disabled=true;b.textContent='Checking DNS…';status.textContent=''
    try{
     if((await request()).verified!==true){status.innerHTML='<aside><b>TXT record not found yet</b><br>Check the host and value. DNS updates can take time. Try again in a few minutes.</aside>';return}
     label(true);page('Domain verified','<p>You can now share the research badge for '+name+'. Revenue remains labeled as publicly disclosed.</p><button class="primary">Share research card</button>')
     main.className='success';main.insertAdjacentHTML('afterbegin','<div class="tick">✓</div>')
     $('.primary').onclick=open
    }catch{status.innerHTML='<aside>DNS lookup unavailable. Please try again.</aside>'}
    finally{b.disabled=false;b.textContent='Check again'}
   }
   async function open(){
    main.className=''
    page('Checking access…','')
    try{
     if((await request()).verified!==true){label(false);intro();return}
     label(true);share()
    }catch{page('Unable to check access','<p>Check your connection and try again.</p><button class="primary">Retry</button>');$('.primary').onclick=open}
   }
   function share(){
    page('Share research card','<p>Share the company profile or embed this badge on your website.</p><nav><b>Preview</b><span><button>Light</button><button>Dark</button></span></nav><figure><a target="_blank" rel="noopener"><img></a></figure><small>Public disclosure · Revenue not independently verified</small><div class="actions"><button>Copy profile link</button><button class="primary">Copy embed code</button></div><details><summary>View embed code</summary><textarea readonly rows="5" aria-label="Embed code"></textarea></details>')
    const [light,dark,link,embed]=main.querySelectorAll('button'),url='https://exchange.loka.cash/companies/'+slug
    $('a').href=url;$('figure img').alt=name+' · Loka Research · Public disclosure'
    function select(d){
     light.setAttribute('aria-pressed',!d);dark.setAttribute('aria-pressed',d)
     $('figure').classList.toggle('dark',d)
     $('figure img').src='/badges/'+slug+(d?'-dark.svg':'-light.svg')
     const clone=$('a').cloneNode(true),img=clone.firstChild
     img.src='https://exchange.loka.cash'+img.getAttribute('src');img.style.cssText='width:272px;max-width:100%;height:auto'
     $('textarea').value=clone.outerHTML
    }
    light.onclick=()=>select(false);dark.onclick=()=>select(true)
    link.onclick=()=>copy(link,url);embed.onclick=()=>copy(embed,$('textarea').value)
    select(false)
   }
   dlg.showModal();open()
  }
 }
 new MutationObserver(mount).observe(document.body,{childList:true,subtree:true});mount()
})()
;(()=>{const style=document.createElement('style');style.textContent='@media(max-width:760px){.company-detail .company-heading:has(.loka-embed){display:flex!important;flex-direction:column!important;align-items:flex-start!important;gap:12px!important}.company-detail .official-action:has(.loka-embed){display:flex!important;gap:12px;align-items:center;flex-wrap:wrap;position:static!important}}';document.head.append(style)})()
