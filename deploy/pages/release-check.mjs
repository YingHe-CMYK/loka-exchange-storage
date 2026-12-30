import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const here=dirname(fileURLToPath(import.meta.url)), out=resolve(here,'public');
const bridge='agent-conversational-bridge.js';
const digest=s=>createHash('sha256').update(s).digest('hex');
// Inspect other public files and response bodies too. Never print the offending
// payload or the private rate in CI logs.
export function checkPublicTerms(text,location){
  const fields=/\b(?:split_?(?:bps|pct)|(?:partner|referral|commission|kol)_?(?:rate|pct|bps|share|commission)|accrued_share|loka_partner_ops)\b/i;
  const label=String.raw`(?:\b(?:KOL|referrals?|commission|partners?)\b|分佣|返佣|佣金比例|渠道分成)`;
  const percent=String.raw`\d+(?:\.\d+)?\s*[%％]`;
  const terms=new RegExp(label+'[^\\n]{0,90}'+percent+'|'+percent+'\\s*'+label,'i');
  if(fields.test(text)||terms.test(text)) throw new Error('Private partner terms detected in '+location);
}
export function checkBridge(js){
  for (const flag of ['useServerV2','ENABLE_PARTNER_UI']){
    const flags=js.match(new RegExp('^\\s*const\\s+'+flag+'\\s*=.*$','gm'))||[];
    assert.equal(flags.length,1,flag+' declaration missing or duplicated');
    assert.match(flags[0],new RegExp('^\\s*const\\s+'+flag+'\\s*=\\s*true;\\s*$'),flag+' is off');
  }
  assert.doesNotMatch(js,/localStorage|sessionStorage|settle-demo|setu_receipt|SETU-DVP|simulated receipt|agent-dividends|\/agents\b/i);
  assert.doesNotMatch(js,/split_(?:pct|bps)|partner_share|accrued_share|commission|(?:KOL|referral|partner|platform)[^\n]{0,90}\d+%|loka_partner_ops|rates\.js/i,
    'Internal partner terms in the exchange bundle');
  for(const endpoint of ['matching/mandates','matching/hits','rounds/sales/publish','partners/register','partners/me'])
    assert.ok(js.includes('/api/v2/'+endpoint),endpoint+' is not connected');
}
export function verifyBundle(dir=out){
  const read=name=>readFileSync(resolve(dir,name),'utf8');
  const names=readdirSync(dir,{recursive:true});
  for(const name of names)assert.doesNotMatch(name,/(^|\/)(agents([./]|$)|agent-dividends|trade([./]|$)|prediction([./]|$)|\.env|private\/|admin\/|rates\.(?:html|css|js))|\.map$/i);
  for(const name of names){
    if(/\.(?:js|mjs|html|css|json|svg|txt|xml)$/i.test(name))checkPublicTerms(read(name),name);
  }
  const script=read(bridge);
  checkBridge(script);
  const edge=read('_worker.js');
  for(const name of [bridge,'production-account.js','production-account.css','account-sdk.js']){
    assert.ok(read(name).length>100 && edge.includes('/'+name),'Not bundled: '+name);
  }
  assert.ok(read('account-sdk.js').includes('identity:await zh.getIdentityToken()'));
  return digest(script);
}
const origin='https://exchange.loka.cash';
export async function checkBackend(get){
  const json=async path=>{
    const r=await get(path);
    assert.equal(r.status,200,path+' returned '+r.status);
    assert.match(r.headers.get('content-type')||'',/application\/json/);
    const payload=await r.json();
    checkPublicTerms(JSON.stringify(payload),path);
    return payload;
  };
  const [health,assets,partners,stripe,account]=await Promise.all([
    '/api/storage/health','/api/v2/af/assets','/api/v2/partners/leaderboard',
    '/api/v2/stripe/config','/api/v2/rounds/account'].map(json));
  assert.ok(health.ok && health.env==='production' && health.database==='loka_exchange_prod');
  assert.ok(assets.ok===true && assets.env_scope==='prod' && assets.mode==='disabled' && assets.read_only===true
    && Array.isArray(assets.agents) && Array.isArray(assets.baskets),'Not the production read-only catalog');
  assert.ok(Array.isArray(partners.leaderboard));
  for (const row of partners.leaderboard) {
    assert.ok(Object.keys(row).every(key=>['partner_code','partner_type','display_name','organization','referred_users','settled_deals'].includes(key)),'Unexpected partner disclosure');
  }
  assert.doesNotMatch(JSON.stringify(stripe),/fee_bps|fee_pct|split_bps|split_pct|commission/i);
  const awaiting=stripe.status==='awaiting_credentials' && stripe.configured===false && stripe.api_verified===false;
  const ready=stripe.status==='ready' && stripe.mode==='live' && stripe.configured===true && stripe.api_verified===true && stripe.webhook_configured===true;
  assert.ok((awaiting||ready) && stripe.payments_disabled===false && stripe.payments_enabled===true
    && stripe.checkout_enabled===false && stripe.connect_enabled===false && stripe.settlement_enabled===false
    && stripe.agent_checkout_enabled===false, 'Unexpected payment or settlement state');
  assert.equal(account.user_id,null);
  return {agents:assets.agents.length,baskets:assets.baskets.length};
}
export async function checkLive(expected,get){
  await Promise.all(['/agents','/agents/','/agents/index.html','/agent-dividends.html','/agent-dividends.js','/agent-dividends.css','/api/v2/af/portfolio'].map(async path=>{
    const r=await get(path);
    assert.equal(r.status,410,path+' still available');
  }));
  await Promise.all(['/', '/companies/pingo','/'+bridge,'/production-account.js','/account-sdk.js'].map(async path=>{
    const r=await get(path);
    assert.equal(r.status,200,path+' returned '+r.status);
    const source=await r.text();
    checkPublicTerms(source,path);
    if(path==='/'+bridge){checkBridge(source);assert.equal(digest(source),expected,'Unexpected production build')}
    else if(path.endsWith('.js'))assert.equal(digest(source),digest(readFileSync(resolve(out,path.slice(1)))),path+' mismatch');
    else{
      assert.ok(source.includes('/production-account.js?') && source.includes('/'+bridge+'?'),'Missing entry scripts');
      if(path==='/companies/pingo')assert.match(source,/Pingo/);
    }
  }));
}
const get=async path=>fetch(origin+path+'?preflight='+crypto.randomUUID(),{
  redirect:'manual',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(16000)
});
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const expected=verifyBundle();
  const mode=process.argv[2];
  assert.ok(['preflight','live'].includes(mode));
  const result=await checkBackend(get);
  if(mode==='live')await checkLive(expected,get);
  console.log(mode,'passed',expected.slice(0,12),result);
}
