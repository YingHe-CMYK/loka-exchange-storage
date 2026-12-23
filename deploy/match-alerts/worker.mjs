import {buildPushPayload} from '@block65/webcrypto-web-push';

const HOUR=3600_000;
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=status=>reply({ok:false},status);
const acceptedTopics=['AI4Life','Healthcare','SaaS','Fintech','Ecommerce','Education','AI'];
const pushAuthorities=new Map([
  ['fcm.googleapis.com',/^\/(?:fcm\/send|wp)\/[\w:%-]+$/],
  ['updates.push.services.mozilla.com',/^\/wpush\/v[12]\/[\w=-]+$/],
  ['web.push.apple.com',/^\/[\w-]+$/],
]);

function subscriptionData(input){
  const {endpoint,keys,expirationTime=null}=input||{};
  if(typeof endpoint!=='string'||endpoint.length>2048||
    !/^[\w-]{87}$/.test(keys?.p256dh)||!/^[\w-]{22}$/.test(keys?.auth)||
    (expirationTime!==null&&(!Number.isSafeInteger(expirationTime)||expirationTime<=Date.now())))throw Error();
  const url=new URL(endpoint);
  if(url.protocol!=='https:'||url.port||url.hash||url.username||url.password||url.href!==endpoint)throw Error();
  const windows=/^[a-z0-9-]+\.notify\.windows\.com$/.test(url.hostname)&&/^\/w\/?$/.test(url.pathname)&&url.searchParams.has('channeluri');
  if(!windows&&(url.search||!pushAuthorities.get(url.hostname)?.test(url.pathname)))throw Error();
  return {endpoint,expirationTime,keys:{p256dh:keys.p256dh,auth:keys.auth}};
}

// Retain only filters supported by actual directory evidence. No budget,
// cash-flow target, founder names or free-text query is stored here.
function filters(c){
  if(!acceptedTopics.includes(c?.topic)||![undefined,'','Delaware','California','New York','Texas'].includes(c.region)||
     ![undefined,'','Stanford','MIT'].includes(c.school)||(c.requireSchool&&!c.school))throw Error();
  return JSON.stringify({topic:c.topic,exact:!!c.exact,region:c.region||'',school:c.requireSchool?c.school:'',requireSchool:!!c.requireSchool});
}

async function directory(env){
  const response=await env.EXCHANGE.fetch('https://exchange.loka.cash/api/discovery',{headers:{Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error();
  const {projects}=await response.json();
  if(!Array.isArray(projects)||!projects.length)throw Error();
  const rows=projects.filter(p=>p?.domain&&p.name&&!p.sample&&!p.demo&&!p.test&&!p.isDemo&&!/^(demo|test|sample)-/i.test(p.id||''));
  if(!rows.length)throw Error();
  return rows;
}

async function vapidPair(){
  const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const raw=await crypto.subtle.exportKey('raw',keys.publicKey);
  const publicKey=btoa(String.fromCharCode(...new Uint8Array(raw))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const privateKey=(await crypto.subtle.exportKey('jwk',keys.privateKey)).d;
  return {subject:'https://exchange.loka.cash/',publicKey,privateKey};
}

export default {
  async fetch(request,env){
    if(new URL(request.url).pathname!=='/api/match-push')return fail(404);
    try{
      const stub=env.WATCHES.get(env.WATCHES.idFromName('directory'));
      return await stub.fetch(request);
    }catch{return fail(503)}
  }
};

export class MatchAlerts {
  constructor(ctx,env){
    this.env=env;
    this.storage=ctx.storage;
    this.sql=ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS known (domain TEXT PRIMARY KEY)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS watches (id BLOB PRIMARY KEY, endpoint TEXT UNIQUE, sub TEXT NOT NULL, rule TEXT NOT NULL, zh INTEGER NOT NULL, baseline INTEGER NOT NULL, retry INTEGER DEFAULT 0, expires INTEGER NOT NULL)');
    // Single persisted key pair shared by this private service, never returned
    // in full and never embedded in the Pages build or environment.
    ctx.blockConcurrencyWhile(async()=>{
      this.keys=await this.storage.get('keys');
      if(!this.keys){
        this.keys=await vapidPair();
        await this.storage.put('keys',this.keys);
      }
    });
  }
  first(sql,...args){return this.sql.exec(sql,...args).toArray()[0]}
  index(rows){
    const names=rows.map(p=>p.domain.toLowerCase());
    for(let i=0;i<names.length;i+=600)
      this.sql.exec('INSERT OR IGNORE INTO known(domain) SELECT value FROM json_each(?)',JSON.stringify(names.slice(i,i+600)));
    return this.first('SELECT MAX(rowid) AS current FROM known').current;
  }
  async fetch(request){
    const verb=request.method;
    if(verb==='GET')return reply({publicKey:this.keys.publicKey});
    if(!['POST','DELETE'].includes(verb))return fail(405);
    if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return fail(415);
    let id,sub,rule,zh;
    try{
      const text=await request.text();
      if(text.length>5000)return fail(413);
      const input=JSON.parse(text);
      if(typeof input?.token!=='string'||!/^[0-9a-f]{64}$/.test(input.token))return fail(400);
      id=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input.token));
      if(verb==='POST'){
        sub=subscriptionData(input.subscription);
        rule=filters(input.criteria);
        zh=Number(input.zh===true);
        // Preflight VAPID and the browser's key material locally. Never send a
        // confirmation or sample notification at registration.
        await buildPushPayload({data:'validate'},sub,this.keys);
      }
    }catch{return fail(400)}
    if(verb==='DELETE'){
      this.sql.exec('DELETE FROM watches WHERE id=?',id);
      if(!this.first('SELECT 1 FROM watches LIMIT 1'))await this.storage.deleteAlarm();
      return reply({ok:true});
    }
    const rows=await directory(this.env);
    if(this.first('SELECT 1 FROM watches WHERE endpoint=? AND id<>?',sub.endpoint,id))return fail(409);
    const current=this.index(rows);
    const expires=Math.min(sub.expirationTime??Infinity,Date.now()+90*24*HOUR);
    this.sql.exec('INSERT INTO watches(id,endpoint,sub,rule,zh,baseline,expires) VALUES(?,?,?,?,?,?,?) '+
      'ON CONFLICT(id) DO UPDATE SET endpoint=excluded.endpoint,sub=excluded.sub,zh=excluded.zh,expires=excluded.expires, '+
      'baseline=CASE WHEN rule=excluded.rule THEN baseline ELSE excluded.baseline END,rule=excluded.rule',
      id,sub.endpoint,JSON.stringify(sub),rule,zh,current,expires);
    if(!await this.storage.getAlarm())await this.storage.setAlarm(Date.now()+HOUR);
    return reply({ok:true});
  }

  async alarm(){
    const now=Date.now();
    this.sql.exec('DELETE FROM watches WHERE expires<=?',now);
    if(!this.first('SELECT 1 FROM watches LIMIT 1'))return;
    // Schedule first, so transient directory outages preserve the baseline
    // and never disable future checks.
    await this.storage.setAlarm(now+HOUR);
    const rows=await directory(this.env);
    const current=this.index(rows);
    const pending=this.sql.exec('SELECT * FROM watches WHERE baseline<? AND retry<=? LIMIT 16',current,now).toArray();
    if(!pending.length)return;
    const since=Math.min(...pending.map(w=>w.baseline));
    const seq=new Map(this.sql.exec('SELECT rowid,domain FROM known WHERE rowid>?',since).toArray().map(r=>[r.domain,r.rowid]));
    for(const watch of pending){
      const {id,rule,baseline,sub,zh}=watch;
      const projects=rows.filter(p=>seq.get(p.domain.toLowerCase())>baseline);
      const n=projects.length?window.LokaProjects.match({projects},JSON.parse(rule)).items.length:0;
      if(n){
        // A match is only a lead. Avoid exposing search terms or company names
        // in a notification that can be seen on the lock screen.
        const data={
          title:zh?'Loka · 新增相关项目':'Loka · New projects to review',
          body:zh?'新增 '+n+' 家方向相关的公司，交易条件待核实。':
            n+' new '+(n===1?'company':'companies')+' to review. Purchase terms are unverified.',
          tag:'loka-matches',url:'/'
        };
        try{
          const subscription=subscriptionData(JSON.parse(sub));
          const payload=await buildPushPayload({data,options:{ttl:86400,topic:'loka-matches'}},subscription,this.keys);
          // A concurrent cancellation or edit invalidates the entire dispatch.
          if(!this.first('SELECT 1 FROM watches WHERE id=? AND rule=? AND sub=? AND baseline=?',id,rule,sub,baseline))continue;
          const response=await fetch(subscription.endpoint,{...payload,redirect:'manual',signal:AbortSignal.timeout(6000)});
          if([404,410].includes(response.status)){
            this.sql.exec('DELETE FROM watches WHERE id=? AND sub=?',id,sub);
            continue;
          }
          if(!response.ok)throw Error();
        }catch{
          this.sql.exec('UPDATE watches SET retry=? WHERE id=? AND rule=? AND sub=?',now+HOUR,id,rule,sub);
          continue;
        }
      }
      this.sql.exec('UPDATE watches SET baseline=?,retry=0 WHERE id=? AND rule=? AND sub=? AND baseline=?',current,id,rule,sub,baseline);
    }
    if(!this.first('SELECT 1 FROM watches LIMIT 1'))await this.storage.deleteAlarm();
    else if(this.first('SELECT 1 FROM watches WHERE baseline<? AND retry<=?',current,now))
      await this.storage.setAlarm(Date.now()+60000);
  }
}

