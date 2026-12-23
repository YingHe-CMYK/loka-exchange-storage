// All worker inputs stay in memory. Pass --browser to run headless checks,
// with network disabled and every request fulfilled by an isolated fixture.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {Script} from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildClient} from './build.mjs';
import {buildServer} from '../server/build.mjs';
const map=JSON.parse(readFileSync(process.env.LOKA_WORKER_MAP||'/private/tmp/loka-worker-check.E0kUsmj1/worker1.js','utf8'));
const source=map.sourcesContent[map.sources.indexOf('dist/server/index.js')];
const adapted=buildClient(source);
const html=JSON.parse(adapted.split('\n')[2].slice(11,-1));
const js=JSON.parse(adapted.split('\n')[3].slice(13,-1));

test('business client composes in either order, preserves other scripts and hooks, uses no lab routes',()=>{
  assert.ok(buildClient(buildServer(source).code)===buildServer(adapted).code);
  assert.ok(source.slice(source.indexOf('const AUTH_CLIENT='))===adapted.slice(adapted.indexOf('const AUTH_CLIENT=')));
  assert.ok(html.includes('<script src="/market.js?v=acquisition-v1">'));
  new Script(js);
  assert.ok(js.includes("import('/auth-client.js')") && js.includes("fetch('/auth/status'"));
  assert.ok(!/\/lab\/|Create test account|425000:i===|href="\/api\/rounds\//.test(js));
  assert.ok(js.includes('claim_sales:true') && js.includes('sales/mine') && js.includes('briefs/mine'));
  assert.equal(js.split('\n').filter(line=>/^(?:};)?render\(\);/.test(line)).length,1);
  assert.equal((js.match(/\/api\/rounds\//g)||[]).length,3);
  assert.throws(()=>buildClient(adapted),/changed/);
});

const fixtureOrigin='https://fixture.invalid';
const guest='loka-market-',signed='loka-user-did%3Aprivy%3Auser-';
const email='user@example.org';
const item={id:'seller-one',name:'Sample seller',sector:'SaaS',active:1,description:'Subscriptions',mrr:700,margin:40,asking:18000};
const example={domain:'pingo.ai',name:'Pingo',category:'AI',mrr:1000,metric_date:'2025-04-01',founder:'Founder'};
const root=path=>readFileSync(new URL('../../../'+path,import.meta.url),'utf8');

test('browser handles Pages override, paused and explicit OTP, private drafts and current workspace', {skip:!process.argv.includes('--browser')},async t=>{
  const require=createRequire(import.meta.url);
  let chromium;
  try{({chromium}=require('playwright'))}
  catch{({chromium}=require(process.env.HOME+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
  const browser=await chromium.launch({headless:true,args:['--host-resolver-rules=MAP * ~NOTFOUND']});
  t.after(()=>browser.close());
  const context=await browser.newContext({offline:true,serviceWorkers:'block'});
  const page=await context.newPage();
  page.setDefaultTimeout(4000);
  const errors=[],calls=[],seen=[];
  page.on('pageerror',e=>errors.push(String(e.message).slice(0,200)));
  let allow=false,account=false,linked=false;
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    if(url.origin!==fixtureOrigin){errors.push('Unexpected request origin');return route.abort()}
    const json=body=>route.fulfill({json:body});
    const script=body=>route.fulfill({contentType:'application/javascript',body});
    if(path==='/')return route.fulfill({contentType:'text/html',body:html
      .replace('data-workspace="guest"','data-workspace="'+(account?signed:guest)+'"')
      .replace('<script src="/market.js?v=acquisition-v1"></script>',
        '<script src="/exchange-valuation-board.js"></script><script src="/market.js?v=acquisition-v1"></script><script src="/exchange-valuation-detail.js"></script>')});
    if(path==='/market.js')return script(js);
    if(['/exchange-valuation-board.js','/exchange-valuation-detail.js'].includes(path))return script(root('deploy/pages/public'+path));
    if(path==='/exchange-pricing.js')return script(root('web/exchange-pricing.js'));
    if(path==='/api/discovery')return json({projects:[example]});
    if(path==='/api/valuations')return json({valuations:[{domain:example.domain,amount:32000,basis:'revenue',asOf:'2025-04-01'}]});
    if(path==='/auth/status')return json({enabled:allow});
    if(path==='/auth-client.js'){
      seen.push('sdk');
      return script("export async function send(email){window.mockSent=email}export async function verify(email,code){if(code!=='123456')throw Error();return {access:'access-fixture',identity:'id-fixture'}}");
    }
    if(path==='/auth/session'){
      const data=req.postDataJSON();
      if(!allow||req.headers().authorization!=='Bearer access-fixture'||data.identity!=='id-fixture'||data.email!==email)errors.push('Wrong sign-in proof');
      seen.push('session');account=true;return json({ok:true,email});
    }
    if(path.startsWith('/api/rounds/')){
      const key=path.slice(12),value=req.headers()['x-loka-workspace'];
      if(value!==(account?signed:guest))errors.push('Wrong workspace for '+key);
      calls.push(key);
      if(key==='account')return json({email:account?email:null,archives:[],canClaim:account&&!linked});
      if(key==='claim-account'){linked=req.postDataJSON().claim_sales===true;return json({ok:linked})}
      if(key==='sales')return json({listings:[item]});
      if(key==='sales/seller-one')return json({item,inquiries:[]});
      if(key==='sales/seller-one/inquire')return json({ok:true});
      if(key==='market'||key==='mine')return json({rounds:[],subscriptions:[]});
      if(key==='briefs/mine')return json({briefs:[],matches:[]});
      if(key==='sales/mine')return json({listings:[]});
      if(key==='reviews/mine')return json({reviews:[]});
      if(key==='introductions/mine')return json({introductions:[]});
      if(key==='session')return json({ok:true});
      errors.push('Unexpected API '+key);return route.abort();
    }
    if(req.resourceType()==='image')return route.fulfill({status:204});
    errors.push('Unhandled resource '+path);return route.abort();
  });
  try{
    await page.goto(fixtureOrigin);
    await page.locator('#publicInventory [href="#sale-listing/seller-one"]').waitFor();
    await page.locator('#body .rank-valuation a').waitFor();
    assert.equal(await page.locator('#body .name').first().getAttribute('href'),'/companies/pingo');
    await page.locator('.market-tabs [data-rank=allocation]').click();
    assert.equal(await page.locator('#body [href^="#project/"]').count(),0);
    await page.locator('#buyText').fill('Buy 30 shares');
    await page.locator('#buySend').click();
    assert.match(await page.locator('#buyResponse').innerText(),/whole businesses/);
    await page.goto(fixtureOrigin+'/#offer/3');
    await page.locator('#marketResults a[href="#sale-listing/seller-one"]').first().waitFor();
    assert.equal(new URL(page.url()).hash,'#acquire');
    await page.locator('#marketResults a[href="#sale-listing/seller-one"]').first().click();
    await page.locator('#salePage input').fill(email);
    await page.locator('#salePage textarea').fill('Could you share details?');
    await page.locator('#salePage button').click();
    await page.getByText('Inquiry saved',{exact:false}).waitFor();
    await page.goto(fixtureOrigin+'/#dashboard');
    await page.getByText('Email sign-in is paused.',{exact:false}).waitFor();
    assert.deepEqual(seen,[]);
    allow=true;
    await page.goto(fixtureOrigin+'/');
    await page.setViewportSize({width:390,height:844});
    await page.locator('#buyText').fill('Buy a SaaS business under $20k with at least $500 MRR');
    assert.ok(await page.locator('.match-agent').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    await page.locator('#buySend').click();
    await page.locator('#buyResponse .ma-row').getByText('Sample seller').waitFor();
    assert.equal(new URL(page.url()).hash,'');
    await page.locator('#matchSave').click();
    await page.locator('#briefForm [name=confirmed]').check();
    await page.locator('#briefForm button').click();
    await page.locator('#briefLogin input[name=email]').fill(email);
    assert.deepEqual(seen,[]);
    await page.locator('#briefLogin button').click();
    await page.locator('#briefLogin [name=code]').fill('123456');
    assert.deepEqual(seen,['sdk']);
    assert.equal(await page.evaluate(()=>window.mockSent),email);
    await Promise.all([page.waitForEvent('load'),page.locator('#briefLogin button').click()]);
    await page.locator('#briefForm textarea').waitFor();
    assert.deepEqual(seen,['sdk','session']);
    assert.equal(await page.locator('html').getAttribute('data-workspace'),signed);
    assert.equal(await page.locator('#briefForm [name=max_price]').inputValue(),'20000');
    assert.equal(await page.locator('#briefForm [name=min_mrr]').inputValue(),'500');
    assert.equal(await page.locator('#briefForm [name=confirmed]').isChecked(),false);
    assert.ok(!calls.includes('briefs')&&!calls.includes('claim-account'));
    await page.goto(fixtureOrigin+'/#account');
    await page.getByText('Link my records').click();
    await page.getByText('Link my records').waitFor({state:'detached'});
    assert.ok(linked);
    await page.goto(fixtureOrigin+'/#revenue-check/research');
    await page.locator('#checkForm button:enabled').waitFor();
    assert.ok(calls.includes('reviews/mine'));
    assert.deepEqual(errors,[]);
  }catch(e){if(errors.length)throw Error(errors.join(' · '));throw e}
});
