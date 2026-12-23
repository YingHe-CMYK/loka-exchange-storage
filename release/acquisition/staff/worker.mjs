// Independent private Worker. Never bind this script or its UI to the public
// exchange. Cloudflare Access authenticates people, the private roster grants roles.
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { operate } from './operations.mjs';
import { renderQueue } from './ui.mjs';

const messages={
  400:'请核对日期、数字、资料编号及确认选项。资料来源只接受无查询参数的公开 HTTPS 网址。',
  403:'当前身份或来源无权执行此操作。',404:'找不到该入口。',
  409:'订单状态、授权或收款记录已变化。请重新打开工作台核对。',413:'提交的内容过长。',
  503:'内部服务尚未就绪，请稍后重试。'
};
function deny(status){throw new Failure(status)}
class Failure extends Error {constructor(status){super();this.status=status}}
const headers={'cache-control':'private, no-store','referrer-policy':'same-origin','x-robots-tag':'noindex, nofollow, noarchive',
  'content-type':'text/html; charset=utf-8','x-content-type-options':'nosniff','x-frame-options':'DENY',
  'content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
let jwks,issuer;
async function authenticate(req,env){
  if(!/^[a-z0-9][a-z0-9-]{0,62}$/.test(env.STAFF_TEAM||'') ||
      !/^[0-9a-f]{64}$/.test(env.STAFF_AUDIENCE||''))deny(503);
  const token=req.headers.get('cf-access-jwt-assertion');
  if(!token||token.length>16000)deny(403);
  const iss='https://'+env.STAFF_TEAM+'.cloudflareaccess.com';
  if(issuer!==iss){
    jwks=createRemoteJWKSet(new URL('/cdn-cgi/access/certs',iss));
    issuer=iss;
  }
  let p;
  try{
    const v=await jwtVerify(token,jwks,{issuer:iss,audience:env.STAFF_AUDIENCE,algorithms:['RS256'],
      requiredClaims:['sub','iat','exp','type']});
    p=v.payload;
  }catch{deny(403)}
  if(p.type!=='app'||typeof p.sub!=='string'||!p.sub||p.common_name||!Number.isFinite(p.iat)||
    p.iat>Math.floor(Date.now()/1000)+30||p.exp<=p.iat)deny(403);
  let team;
  try{team=JSON.parse(env.STAFF_OPERATORS)}catch{deny(503)}
  const ids=new Set(),subjects=new Set();
  if(!Array.isArray(team)||!team.length)deny(503);
  for(const op of team){
    if(!op||typeof op.sub!=='string'||!/^[a-zA-Z0-9_-]{10,128}$/.test(op.sub)||
       typeof op.id!=='string'||!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(op.id)||
       !['research','finance'].includes(op.role)||ids.has(op.id)||subjects.has(op.sub))deny(503);
    ids.add(op.id);subjects.add(op.sub);
  }
  const account=team.find(x=>x.sub===p.sub);
  if(!account)deny(403);
  return {id:account.id,role:account.role};
}

function money(raw,signed=false){
  if(!(signed?/^-?\d{1,11}(?:\.\d{1,2})?$/:/^\d{1,11}(?:\.\d{1,2})?$/).test(raw))deny(400);
  const [d,f='']=raw.replace('-','').split('.');
  return (Number(d)*100+Number(f.padEnd(2,'0')))*(raw.startsWith('-')?-1:1);
}

async function readForm(req,action){
  if(!/^application\/x-www-form-urlencoded(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get('content-type')||''))deny(400);
  const limit=64000;
  if(+req.headers.get('content-length')>limit)deny(413);
  const reader=req.body?.getReader();
  if(!reader)deny(400);
  let size=0,raw='';
  const decoder=new TextDecoder();
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.length;
    if(size>limit){await reader.cancel();deny(413)}
    raw+=decoder.decode(value,{stream:true});
  }
  const form=new URLSearchParams(raw+decoder.decode());
  function take(k){
    const fields=form.getAll(k);
    if(fields.length!==1)deny(400);
    form.delete(k);
    return fields[0];
  }
  const body={id:take('id'),confirm:take('confirm')==='yes'};
  if(action==='answer'){body.answer=take('answer');body.evidence_url=take('evidence_url')}
  if(action==='pay'){body.receipt_ref=take('receipt_ref');body.received_cents=money(take('received_usd'))}
  if(action==='revoke')body.stage=take('stage');
  if(action==='quote'||action==='deliver'){
    if(form.has('seller_ref'))body.seller_ref=take('seller_ref');
    if(action==='quote'){
      for(const k of ['period_start','expires_on','authority_ref','materials_ref'])body[k]=take(k);
      body.price_cents=money(take('price_usd'));
    }else{
      body.months=[0,1,2].map(i=>{
        const m={month:take('month_'+i)};
        for(const k of ['subscription','one_time','refund','fee','received'])m[k]=money(take(k+'_'+i),k==='received');
        if(form.has('mrr_'+i)){
          const value=take('mrr_'+i);
          if(value!=='')m.mrr=money(value);
        }
        return m;
      });
    }
  }
  if(form.toString())deny(400);
  return body;
}

export default {
 async fetch(request,env){
  try{
    const url=new URL(request.url);
    if(url.protocol!=='https:'||url.origin!==env.STAFF_ORIGIN||url.hostname==='exchange.loka.cash'||
        url.hostname.endsWith('.pages.dev')||url.hostname.endsWith('.workers.dev'))deny(403);
    const post=request.method==='POST';
    if(url.search||!(post? /^\/(answer|quote|deliver|revoke|pay)$/.test(url.pathname) :
        request.method==='GET'&&url.pathname==='/'))deny(404);
    const site=request.headers.get('sec-fetch-site');
    if(post&&(request.headers.get('origin')!==url.origin||(site&&site!=='same-origin')))deny(403);
    const operator=await authenticate(request,env);
    if(!post){
      const queue=await operate(env.DB,operator,'queue',{});
      return new Response(renderQueue(operator,queue),{headers});
    }
    const action=url.pathname.slice(1);
    await operate(env.DB,operator,action,await readForm(request,action));
    return new Response(null,{status:303,headers:{...headers,location:'/'}});
  }catch(e){
    const status=Object.hasOwn(messages,e?.status)?Number(e.status):503;
    return new Response('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Loka · 操作未完成</title><main style="max-width:540px;margin:12vh auto;padding:24px;font:16px/1.7 system-ui"><b>操作未完成</b><p>'+messages[status]+'</p><a href="/">返回工作台</a></main></html>',{status,headers});
  }
 }
};
