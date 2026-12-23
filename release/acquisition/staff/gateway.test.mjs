import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {deps} from '../candidate.mjs';
import {fixture} from '../offline.mjs';
const {build}=deps('esbuild');
const {SignJWT,generateKeyPair,exportJWK}=deps('jose');
const origin='https://operations.example.test';
const issuer='https://offline-check.cloudflareaccess.com';
const aud='5'.repeat(64);
const subjects=['offline-analyst','offline-cashier'];
const staff=subjects.map((sub,i)=>({sub,id:'staff-'+i,role:['research','finance'][i]}));
async function setup(t,roster=staff){
  const {outputFiles}=await build({entryPoints:[fileURLToPath(new URL('./worker.mjs',import.meta.url))],
    platform:'browser',format:'esm',target:'es2022',bundle:true,write:false,alias:{jose:deps.resolve('jose')}});
  const unexpected=[],keys=await generateKeyPair('RS256');
  const jwk={...await exportJWK(keys.publicKey),kid:'offline',alg:'RS256',use:'sig'};
  const f=await fixture({staff:{script:outputFiles[0].text,routes:['operations.example.test/*','staff-alias.example.test/*'],
    bindings:{STAFF_TEAM:'offline-check',STAFF_AUDIENCE:aud,STAFF_ORIGIN:origin,STAFF_OPERATORS:JSON.stringify(roster)},
    outboundService:async req=>{
      if(req.url===issuer+'/cdn-cgi/access/certs')return Response.json({keys:[jwk]});
      unexpected.push(new URL(req.url).origin);
      return new Response('',{status:403});
    }}});
  t.after(async()=>{await f.dispose();assert.deepEqual([...f.egress,...unexpected],[])});
  await f.db.prepare(readFileSync(new URL('./schema.sql',import.meta.url),'utf8')).run();

  const now=Math.floor(Date.now()/1000);
  const sign=async(sub,extra={})=>new SignJWT({iss:issuer,aud,sub,iat:now,exp:now+300,type:'app',...extra})
    .setProtectedHeader({alg:'RS256',kid:'offline'}).sign(keys.privateKey);
  const [research,finance]=await Promise.all(subjects.map(sub=>sign(sub)));
  async function send(token,path='/',form=null,headers={},host=origin){
    const init={method:form===null?'GET':'POST',redirect:'manual',headers:{
      ...(token?{'Cf-Access-Jwt-Assertion':token}:{}),
      ...(form!==null?{'content-type':'application/x-www-form-urlencoded',origin}:{}),...headers}};
    if(form!==null)init.body=typeof form==='string'?form:new URLSearchParams(form).toString();
    const res=await f.mf.dispatchFetch(host+path,init);
    const html=await res.text();
    assert.match(res.headers.get('cache-control')||'',/no-store/,path+' '+res.status+' '+html.slice(0,160));
    assert.match(res.headers.get('content-security-policy')||'',/frame-ancestors 'none'/);
    return {html,headers:Object.fromEntries(res.headers),status:res.status};
  }
  const actor=async id=>{
    const {cookie}=await f.login(id);
    return async(path,body,expected=200)=>(await f.call('/api/rounds/'+path,{cookie,id,body,expected})).data;
  };
  return {actor,sign,send,research,finance,f};
}

test('The isolated staff Worker checks application, principal, role, origin and exact form fields',async t=>{
  const {sign,send,research,finance}=await setup(t);
  for(const token of ['',await sign('unknown-principal'),await sign(subjects[0],{aud:'wrong'}),
    await sign(subjects[0],{iss:'https://other.example.org'}),await sign(subjects[0],{common_name:'machine'}),
    await sign(subjects[0],{type:'org'}),await sign(subjects[0],{exp:1})]){
    assert.equal((await send(token,'/',null,{'cf-access-authenticated-user-email':'owner@example.test'})).status,403);
  }
  assert.equal((await send(research,'/',null,{},'https://staff-alias.example.test')).status,403);
  assert.equal((await send(research)).status,200);
  const form={id:'one',receipt_ref:'ref',received_usd:'87.30',confirm:'yes'};
  assert.equal((await send(research,'/pay',form)).status,403);
  assert.equal((await send(finance,'/pay',form,{origin:'https://exchange.loka.cash'})).status,403);
  assert.equal((await send(finance,'/pay',form,{'sec-fetch-site':'cross-site'})).status,403);
  for (const fields of [{role:'finance'},{id:''},{confirm:'no'},{received_usd:'1.003'},{received_usd:'1e3'}]){
    assert.equal((await send(finance,'/pay',{...form,...fields})).status,400);
  }
  assert.equal((await send(finance,'/pay',new URLSearchParams(form)+'&confirm=yes')).status,400);
  assert.equal((await send(finance,'/pay','a'.repeat(64001))).status,413);
  assert.equal((await send(research,'/?role=finance')).status,404);
});

test('Duplicate identity assignments fail closed even with a valid login',async t=>{
  const {research,send}=await setup(t,[staff[0],{...staff[1],sub:subjects[0]}]);
  assert.equal((await send(research)).status,503);
});

test('Four principals, two workers, one database. Only authenticated app actions advance the service order.',{timeout:55000},async t=>{
  const {actor,send,research,finance,f}=await setup(t);
  const buyer=await actor('buyer'),seller=await actor('seller');
  const listing={workspace_key:'a',name:'Offline testing tools',sector:'SaaS',description:'A small software company for the offline test',asking:9500,mrr:400,margin:50};
  const sale=await seller('sales/publish',listing);
  const bid=await buyer('briefs',{kind:'business',confirmed:true,email:'buyer@example.test',sector:'saas',max_price:15000,min_mrr:300,text:'Buy a whole software company'});
  const consent={consent:true};
  const intro=await buyer('briefs/'+bid.id+'/request',{...consent,asking:listing.asking,mrr:listing.mrr,listing_id:sale.id});
  const link='introductions/'+intro.id+'/';
  await seller(link+'accept',{...consent,email:'seller@example.test'});
  const review=await buyer('reviews',{...consent,url:'https://example.org/business',question:'Do subscription collections match monthly payouts?',source:'research'});
  const path='reviews/'+review.id+'/';
  const browser=await deps(process.env.LOKA_PLAYWRIGHT).chromium.launch({headless:true,args:['--host-resolver-rules=MAP * ~NOTFOUND']});
  t.after(()=>browser.close());
  const events=[];
  async function staffPage(token,width=1160){
    const c=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width,height:890}});
    const page=await c.newPage();page.setDefaultTimeout(4500);
    await c.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin||url.pathname==='/favicon.ico')return route.abort();
      const data=req.method()==='POST'?req.postData():null;
      const h=await req.allHeaders();
      const resp=await send(token,url.pathname,data,data===null?{}:{
        'content-type':h['content-type']||'',origin:h.origin||'','sec-fetch-site':h['sec-fetch-site']||'same-origin'});
      if(data!==null)events.push([url.pathname,resp.status]);
      // Playwright routes only intercept the first request of a redirect chain.
      // Check the actual POST response and follow its local 303 inside the interceptor.
      if(resp.status===303){
        assert.equal(resp.headers.location,'/');
        const next=await send(token,resp.headers.location);
        assert.equal(next.status,200);
        return route.fulfill({status:200,headers:next.headers,body:next.html});
      }
      await route.fulfill({status:resp.status,headers:resp.headers,body:resp.html});
    });
    await page.goto(origin+'/');
    return page;
  }
  async function shot(page,name){
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'viewport '+name);
    const path=fileURLToPath(new URL('../../../../loka-growth/preview/'+name+'.png',import.meta.url));
    await page.screenshot({path,fullPage:true});
  }
  async function submit(page,action,values){
    const form=page.locator('form[action="/'+action+'"]');
    for(const [k,val] of Object.entries(values))await form.locator('[name="'+k+'"]').fill(val);
    await form.locator('[name="confirm"]').check();
    await Promise.all([page.waitForEvent('domcontentloaded'),form.locator('button').click()]);
    assert.deepEqual(events.at(-1),['/'+action,303]);
    assert.equal(page.url(),origin+'/'+action);
    await page.goto(origin+'/');
  }
  const r=await staffPage(research);
  await submit(r,'answer',{answer:'The public figure covers total sales. It does not identify recurring payments.',evidence_url:'https://example.org/public'});
  const {order}=await buyer(path+'request-quote',consent);
  const grant=await buyer(link+'ask-records',{...consent,review_id:review.id});
  const disclosure=(await seller('introductions/disclosures')).disclosures[0];
  assert.equal(disclosure.id,grant.id);
  assert.doesNotMatch((await send(research)).html,/action="\/quote"/);
  const start=new Date(disclosure.period_start+'-01T00:00:00Z');
  const months=[0,1,2].map(i=>{
    const month=start.toISOString().slice(0,7);start.setUTCMonth(start.getUTCMonth()+1);
    return {month,subscription:40123+i*1000,one_time:3540,refund:500,fee:1090,received:42073+i*1000,...(i===1?{}:{mrr:39916+i*1000})};
  });
  await seller(link+'share-records',{...consent,months});
  await r.reload();
  await shot(r,'staff-research');
  assert.ok(await r.locator('.seller-statement').count());
  await submit(r,'quote',{price_usd:'99.00',authority_ref:'AUTH-TEST',materials_ref:'EVIDENCE-TEST'});
  const orderOf=async()=>(await buyer('reviews/mine')).reviews[0].order;
  assert.equal((await orderOf()).price_cents,9900);
  assert.doesNotMatch(JSON.stringify(await orderOf()),/AUTH-TEST|EVIDENCE-TEST/);
  await buyer(path+'accept-quote',{...consent,price_cents:9900,version:1});
  await r.reload();
  const fields={};
  months.forEach((m,i)=>{
    for(const [k,v] of Object.entries(m))if(k!=='month')fields[k+'_'+i]=((v-(k==='received'&&i===1?1:0))/100).toFixed(2);
  });
  await shot(r,'staff-delivery');
  const mobile=await staffPage(research,390);
  await shot(mobile,'staff-delivery-mobile');
  await submit(r,'deliver',fields);
  const result=await orderOf();
  assert.equal(result.status,'delivered');
  assert.equal(JSON.parse(result.report).months[1].received,months[1].received-1);
  assert.equal(JSON.parse(result.report).months[1].mrr,undefined);
  const pay={id:order.id,received_usd:'99.00',receipt_ref:'TEST-ONLY',confirm:'yes'};
  assert.equal((await send(finance,'/pay',pay)).status,409);
  await buyer(path+'approve',{...consent,version:1});
  assert.equal((await orderOf()).received_cents,null);
  const cash=await staffPage(finance);
  await shot(cash,'staff-finance');
  assert.doesNotMatch(await cash.content(),/example\.org|401\.23|@example|AUTH-TEST|EVIDENCE-TEST|subscription collections/);
  assert.equal((await send(finance,'/pay',{...pay,received_usd:'98.99'})).status,409);
  await submit(cash,'pay',{received_usd:pay.received_usd,receipt_ref:pay.receipt_ref});
  assert.equal((await orderOf()).received_cents,9900);
  assert.equal((await send(finance,'/pay',pay)).status,409);
  await seller(link+'revoke-records',consent);
  const after=await orderOf();
  assert.equal(after.received_cents,9900);
  assert.ok(!after.report);
  await r.reload();
  assert.doesNotMatch(await r.content(),/401\.23|AUTH-TEST|EVIDENCE-TEST|TEST-ONLY/);
  const log=await f.db.prepare('SELECT role,action FROM staff_operation_audit WHERE target_id IS NOT NULL ORDER BY id').all();
  assert.deepEqual(log.results.map(x=>x.role+'/'+x.action),['research/answer','research/quote','research/deliver','finance/pay']);
  assert.deepEqual(events.map(e=>e[0]),['/answer','/quote','/deliver','/pay']);
});
