import {deps} from './candidate.mjs';
// Browser -> in-memory candidate Worker -> D1. Only provider OTP, unrelated
// directory/round APIs and Pages assets are stubbed. All internet access blocked.
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,origin,scope} from './offline.mjs';
const {chromium}=deps(process.env.LOKA_PLAYWRIGHT);
const preview=name=>new URL('../../../loka-growth/preview/'+name+'.png',import.meta.url);
const asset=name=>readFileSync(new URL('../../deploy/pages/public/'+name,import.meta.url),'utf8');

test('Buyer checks a public listing, returns in a new browser and requests a mutual introduction', {timeout:55000}, async t=>{
 const f=await fixture({client:true});t.after(f.dispose);
 const errors=[];
 const browser=await chromium.launch({headless:true,args:['--host-resolver-rules=MAP * ~NOTFOUND']});t.after(()=>browser.close());
 const owner=await f.login('owner');
 const listing=await f.call('/api/rounds/sales/publish',{id:'owner',cookie:owner.cookie,body:{workspace_key:'0',name:'Sample Subscriber App',mrr:650,asking:14000,margin:45,sector:'SaaS',description:'Local test only'}});
 const pageFor=async (id,width,cookie)=>{
  const c=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width,height:900}});
  if(cookie)await c.addCookies([{name:'__Host-loka_identity',value:cookie.split('=')[1],url:origin,secure:true,httpOnly:true}]);
  const p=await c.newPage();p.setDefaultTimeout(5500);
  p.on('pageerror',e=>errors.push(e.message.slice(0,100)));
  await c.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname;
   if(url.origin!==origin){errors.push('external blocked');return route.abort()}
   if(path==='/loka-logo.svg'||path==='/loka-symbol.svg'){
     const icon=await f.mf.dispatchFetch(req.url());
     return route.fulfill({contentType:'image/svg+xml',body:await icon.text()});
   }
   if(req.resourceType()==='image')return route.fulfill({status:204});
   const js=body=>route.fulfill({contentType:'application/javascript',body});
   if(path==='/auth-client.js'){
     const {access,identity}=await f.tokens(id);
     return js('export async function send(){} export async function verify(){return '+JSON.stringify({access,identity})+'}');
   }
   if(/^\/exchange-(valuation-board|valuation-detail|pricing)\.js$/.test(path))return js(asset(path.slice(1)));
   if(path==='/api/discovery')return route.fulfill({json:{projects:[{domain:'pingo.ai',name:'Pingo',category:'AI',mrr:1000,metric_date:'2025-04-01',founder:'Example'}]}});
   if(path==='/api/valuations')return route.fulfill({json:{valuations:[]}});
   if(path==='/api/v1/public-rounds'||/^\/api\/rounds\/(active|mine|list|market|portfolio|dashboard)$/.test(path))return route.fulfill({json:{rounds:[],subscriptions:[]}});
   if(!['/','/market.js','/auth/status','/auth/session','/auth/signout'].includes(path)&&!path.startsWith('/api/rounds/')){
     errors.push('unknown path '+path);return route.abort();
   }
   const headers=await req.allHeaders();
   const r=await f.mf.dispatchFetch(req.url(),{method:req.method(),headers,body:req.postData()||undefined});
   if(!r.ok)errors.push(path+' '+r.status);
   let body=await r.text();
   if(path==='/')body=body.replace('<script src="/market.js?v=acquisition-v1"></script>','<script src="/exchange-valuation-board.js"></script><script src="/market.js?v=acquisition-v1"></script><script src="/exchange-valuation-detail.js"></script>');
   const out=Object.fromEntries(r.headers);delete out['content-length'];delete out['content-encoding'];
   await route.fulfill({status:r.status,headers:out,body});
  });return p;
 };
 const page=await pageFor('buyer',390);
 const visit=(p,hash)=>p.goto(origin+'/#'+hash);
 const submit='#checkForm button:enabled';
 const shot=async (p,name)=>{
   await p.evaluate(()=>window.scrollTo(0,0));
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await p.screenshot({path:decodeURIComponent(preview(name).pathname),fullPage:true});
 };
 try{
  await visit(page,'revenue-check/research');
  await page.locator(submit).waitFor();
  await page.locator('.check-example summary').click();
  await shot(page,'candidate-sample');
  await page.fill('#checkForm [name=url]','https://example.org/sample');
  await page.fill('#checkForm textarea','What portion is recurring?');
  await page.check('#checkForm [name=consent]');await page.click(submit);
  await page.fill('#briefLogin input[type=email]','buyer@example.test');await page.click('#briefLogin button');
  await page.fill('#briefLogin [name=code]','000000');
  await Promise.all([page.waitForEvent('load'),page.click('#briefLogin button')]);
  await page.locator(submit).waitFor();
  assert.equal(await page.locator('html').getAttribute('data-workspace'),scope('buyer'));
  assert.equal(await page.locator('#checkForm textarea').inputValue(),'What portion is recurring?');
  assert.equal(await page.locator('#checkForm [name=consent]').isChecked(),false);
  await page.check('#checkForm [name=consent]');await page.click(submit);
  await page.getByText('Awaiting review').waitFor();
  const row=await f.db.prepare('SELECT id,source FROM listing_reviews').first();assert.equal(row.source,'research');
  await f.db.prepare("UPDATE listing_reviews SET status='reviewed',answer=?,evidence_url=? WHERE id=?").bind('Offline example. One-time charges are listed separately.','https://example.org/report',row.id).run();
  const second=await pageFor('buyer',1280,(await f.login('buyer')).cookie);
  await visit(second,'revenue-check');await second.getByText('Research note',{exact:true}).waitFor();
  await second.goto(origin+'/');
  await second.fill('#buyText','Buy a SaaS business under $20k with at least $500 MRR');
  await second.click('#buySend');
  await second.locator('#buyResponse .ma-row').getByText('Sample Subscriber App').waitFor();
  assert.equal(new URL(second.url()).hash,'');
  await second.click('#matchSave');
  await second.check('#briefForm [name=confirmed]');await second.click('#briefForm button');
  await second.locator('[data-do=request]').click();
  await second.locator('[data-do=confirm-request]').click();
  await second.locator('[data-do=cancel]').waitFor();
  const seller=await pageFor('owner',1280,owner.cookie);
  await visit(seller,'dashboard');
  await seller.locator('[data-do=accept]').waitFor();
  assert.ok(!(await seller.locator('body').innerText()).includes('buyer@example.test'));
  await seller.locator('[data-do=accept]').click();
  await seller.locator('[data-do=confirm-accept]').click();
  await seller.getByText('buyer@example.test',{exact:true}).first().waitFor();
  await second.reload();await second.getByText('owner@example.test',{exact:true}).first().waitFor();
  await shot(second,'candidate-intro');
  assert.ok(listing.data.id);assert.deepEqual(f.egress,[]);
  assert.deepEqual(errors,[]);
 }catch(error){console.error(errors.slice(0,8));throw error}
});
