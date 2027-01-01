import {access} from './badge/access.mjs';
import {companies,pathFor,evidence} from './disclosures.mjs';
import {enrichCompanyResponse, liveValuations, publicValues} from './valuation-api.mjs';
import {twinContact} from './twin-contact.mjs';
import {twinResearch} from './twin-research.mjs';
import {tradeProxy} from './trade-proxy.mjs';

const publicOrigin = 'https://exchange.loka.cash';
const twinOrigins = new Set([
  "https://lokachat-twin-demo.advaita-3828.chatgpt.site",
  "https://yinghe-cmyk.github.io"
]);
const releaseAssets = new Set([
  '/match-notifications/sw.js',
  '/company-contact.js', '/company-contacts.json', '/exchange-twin.js', '/exchange-twin.css',
  '/exchange-pricing.js', '/exchange-value-ui.css', '/exchange-valuation-board.js',
  '/exchange-valuation-detail.js',
  '/agent-conversational-bridge.css', '/agent-conversational-bridge.js',
  '/loka-plex.css', '/production-account.css', '/production-account.js', '/account-sdk.js',
  '/debt-desk.html', '/debt-desk.css', '/debt-desk.js',
  '/match.html', '/match.css', '/match.js',
]);

// Only forward an explicit browser subscription. Exchange cookies, account
// credentials and the private Matching Agent conversation stay out of this service.
export async function matchPush(request,env){
  const url=new URL(request.url);
  const error=status=>Response.json({ok:false},{status,headers:{'Cache-Control':'no-store'}});
  if(url.origin!==publicOrigin||url.search)return error(404);
  const method=request.method;
  if(!['GET','POST','DELETE'].includes(method))return error(405);
  let body;
  if(method!=='GET'){
    if(request.headers.get('origin')!==publicOrigin)return error(403);
    if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return error(415);
    if(Number(request.headers.get('content-length'))>5000)return error(413);
    if(!request.body)return error(400);
    try{
      const reader=request.body.getReader(),bytes=new Uint8Array(5000);
      let offset=0;
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        if(offset+value.byteLength>bytes.length){await reader.cancel();return error(413)}
        bytes.set(value,offset);offset+=value.byteLength;
      }
      const {token,subscription:input,criteria,zh}=JSON.parse(new TextDecoder().decode(bytes.subarray(0,offset)));
      const subscription=input?{endpoint:input.endpoint,expirationTime:input.expirationTime,
        keys:{auth:input.keys?.auth,p256dh:input.keys?.p256dh}}:undefined;
      const {topic,region,school,exact,requireSchool}=criteria||{};
      body=JSON.stringify(method==='DELETE'?{token}:{token,subscription,criteria:{topic,region,school,exact,requireSchool},zh:zh===true});
    }catch{return error(400)}
  }
  try{
    return await env.ALERTS.fetch(new Request(publicOrigin+'/api/match-push',{
      method,body,headers:{'Content-Type':'application/json'},redirect:'manual'
    }));
  }catch{return error(503)}
}

function twinMeta(entry) {
  if (!entry) return '';
  try {
    const url = new URL(entry);
    if (url.protocol !== 'https:' || url.username || url.password) return '';
    const escaped = url.href.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    return '<meta name="loka-twin-entry" content="' + escaped + '">';
  } catch { return ''; }
}

export function makeExchangeWorker(privateDetails) {
  return { async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    let normalized;
    try{normalized=decodeURIComponent(path).replace(/\\/g,'/').replace(/\/{2,}/g,'/').toLowerCase()}
    catch{return new Response(null,{status:400})}
    const retired=()=>new Response(null,{status:410,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
    if(/^\/(?:agents|agent-dividends)(?:[./;]|$)/.test(normalized))return retired();
    if(normalized.startsWith('/api/v2/af/') && (path!=='/api/v2/af/assets'||request.method!=='GET') ||
        normalized.endsWith('/settle-demo'))return retired();
    if(path==='/api/match-push')return matchPush(request,env);
    if(path.startsWith('/api/trade/'))return tradeProxy(request,env,publicOrigin);
    if(path==='/api/storage/health'){
      if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
      if(env.STORAGE_DISABLED==='1'||!env.STORAGE)return Response.json({ok:false,error:'Storage service disabled or unbound'},{status:503,headers:{'Cache-Control':'no-store'}});
      return env.STORAGE.fetch(new Request('https://storage.internal/health'));
    }
    if(path.startsWith('/api/v2/')){
      if(!['GET','POST'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
      if(request.method==='POST' && (url.origin!==publicOrigin || (path!=='/api/v2/stripe/webhook'&&request.headers.get('origin')!==publicOrigin)))
        return Response.json({error:'Origin mismatch'},{status:403,headers:{'Cache-Control':'no-store'}});
      if(env.STORAGE_DISABLED==='1'||!env.STORAGE)return Response.json({error:'Storage service temporarily disabled'},{status:503,headers:{'Cache-Control':'no-store'}});
      return env.STORAGE.fetch(request);
    }
    const listed=companies.find(([domain])=>pathFor(domain)===path);
    if(path==='/api/research-claim'){const domain=url.searchParams.get('domain');return companies.some(([id])=>id===domain)?access(request,domain):new Response(null,{status:404})}
    if(path==='/sitemap.xml')return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['/',...companies.map(([domain])=>pathFor(domain))].map(p=>'<url><loc>'+publicOrigin+p+'</loc></url>').join('')+'</urlset>',{headers:{'content-type':'application/xml; charset=utf-8'}});
    if (path.startsWith('/api/twin-contact/')) return twinContact(request, env, twinOrigins);
    if (path.startsWith('/api/twin-research/')) return twinResearch(request, env, twinOrigins);
    if(path==='/match'||path==='/match/'){
      if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
      const page=await env.ASSETS.fetch(new Request(new URL('/match.html',url),{method:request.method}));
      const headers=new Headers(page.headers);
      headers.set('Content-Type','text/html; charset=utf-8');
      headers.set('Cache-Control','no-cache, must-revalidate');
      headers.set('X-Content-Type-Options','nosniff');
      headers.set('X-Robots-Tag','noindex, nofollow');
      return new Response(page.body,{status:page.status,headers});
    }
    if(path==='/debt-desk'||path==='/debt-desk/'||path==='/debt-desk/source'||path==='/debt-desk/nodes'||/^\/debt-desk\/(?:underwrite|match)\/[^/]+$/.test(path)){
      if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
      const page=await env.ASSETS.fetch(new Request(new URL('/debt-desk.html',url),{method:request.method}));
      const headers=new Headers(page.headers);
      headers.set('Content-Type','text/html; charset=utf-8');
      headers.set('Cache-Control','no-cache, must-revalidate');
      headers.set('X-Content-Type-Options','nosniff');
      headers.set('X-Robots-Tag','noindex, nofollow');
      return new Response(page.body,{status:page.status,headers});
    }
    if(releaseAssets.has(path)){
      const original=await env.ASSETS.fetch(request);
      const headers=new Headers(original.headers);
      headers.set('Cache-Control','no-cache, must-revalidate');
      headers.set('X-Content-Type-Options','nosniff');
      return new Response(original.body,{status:original.status,headers});
    }
    if(path.startsWith('/badges/'))return env.ASSETS.fetch(request);
    if (path === '/api/valuations') {
      if (request.method !== 'GET') return new Response(null, {status:405, headers:{Allow:'GET'}});
      try {
        return await liveValuations(request, env.EXCHANGE, privateDetails);
      } catch { return Response.json({error:'Valuations unavailable'}, {status:503}); }
    }
    const origin = request.headers.get("Origin");
    if (request.method === "GET" && path === "/api/discovery" && twinOrigins.has(origin)) {
      const publicRequest = new Request(new URL(path, url), {headers:{Accept:"application/json"}});
      const response = await env.EXCHANGE.fetch(publicRequest);
      const headers = new Headers(response.headers);
      headers.set("Access-Control-Allow-Origin", origin);
      headers.append("Vary", "Origin");
      headers.delete("Set-Cookie");
      return new Response(response.body, {status:response.status, statusText:response.statusText, headers});
    }
    const response = await env.EXCHANGE.fetch(listed ? new Request(new URL("/",url),request) : request);
    if (request.method === 'GET' && /^\/api\/discovery\/[^/]+$/.test(path)) {
      try { return await enrichCompanyResponse(response, privateDetails); }
      catch { return response; }
    }
    if (request.method !== 'GET' || (!listed && !['/','/index.html'].includes(path)) || !response.headers.get('content-type')?.includes('text/html')) return response;
    const rewriter=new HTMLRewriter();
    if(listed){
      const [domain,company]=listed;
      let project={domain};
      {
        try{const data=await env.EXCHANGE.fetch(new URL('/api/discovery/'+domain,url));if(data.ok)project=(await data.json()).project}catch{}
      }
      rewriter.on('main#app',{element(el){el.setInnerContent('<article class="company-detail"><a href="/">Round Exchange</a><h1>'+company.name+'</h1>'+evidence(project,domain==='pingo.ai' && project.name ? publicValues([project],privateDetails).valuations[0] : null)+'</article>',{html:true})}});
      rewriter.on('title',{element(el){el.setInnerContent(domain === 'pingo.ai' ? 'Pingo AI Language Learning — Valuation Estimate | Loka Exchange' : company.name+' | Loka Exchange');el.after('<link rel="canonical" href="'+publicOrigin+path+'"><script>if(!location.hash)history.replaceState(null,"","#company/'+domain+'")</script>',{html:true})}});
    }else{
      rewriter.on('main#app',{element(el){el.prepend('<noscript>'+companies.map(([domain,c])=>'<p><a href="'+pathFor(domain)+'">'+c.name+'</a></p>').join('')+'</noscript>',{html:true})}});
    }
    return rewriter
      .on('title', {element(title) {
        title.after(twinMeta(env.LOKA_TWIN_ENTRY) +
          '<script>try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&k.startsWith("loka:matching:v1:"))localStorage.removeItem(k);}}catch{}</script>' +
          '<link rel="stylesheet" href="/exchange-value-ui.css"><link rel="stylesheet" href="/exchange-twin.css">' +
          '<link rel="modulepreload" href="/exchange-pricing.js">' +
          '<script defer src="/company-contact.js"></script><script type="module" src="/exchange-twin.js?v=live5"></script>' +
          '<link rel="stylesheet" href="/production-account.css?v=hotfix1"><script defer src="/production-account.js?v=hotfix1"></script>' +
          '<script defer src="/agent-conversational-bridge.js?v=live14"></script>',
          {html:true});
      }})
      .on('html', {element(html) {
        html.append('<link rel="stylesheet" href="/agent-conversational-bridge.css?v=live14">', {html:true});
      }})
      .on('script[src^="/market.js"]', {element(script) {
        script.before('<script src="/exchange-valuation-board.js?v=live14"></script>', {html:true});
        script.after('<script src="/exchange-valuation-detail.js?v=live14"></script>', {html:true});
      }})
      .transform(response);
  }};
}
