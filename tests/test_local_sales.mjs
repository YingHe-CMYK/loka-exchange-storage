import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';

// Exercise the actual bridge, all migrations and the same account/guest routing
// as server.py. No live server, network, user profile or existing SQLite file.
async function isolated(t) {
  const folder=mkdtempSync(join(tmpdir(),'loka-sales-'));
  const filename=join(folder,'market.sqlite');
  const bridge=spawn(process.execPath,[fileURLToPath(new URL('../engine/bridge.mjs',import.meta.url))],
    {env:{LOKA_MARKET_DB:filename},stdio:['pipe','pipe','inherit']});
  const closed=once(bridge,'close');
  const lines=createInterface({input:bridge.stdout})[Symbol.asyncIterator]();
  let db;
  t.after(async()=>{db?.close();bridge.stdin.end();await closed;rmSync(folder,{recursive:true,force:true})});
  const call=async (email,path,data,status=200,guest)=>{
    const origin='http://localhost';
    const headers={origin,...(guest?{cookie:'__Host-loka_session='+guest}:{})};
    bridge.stdin.write(JSON.stringify({method:data===undefined?'GET':'POST',url:origin+'/api/rounds/'+path,
      email,headers,body:JSON.stringify(data)})+'\n');
    const res=JSON.parse((await lines.next()).value);
    const result=JSON.parse(Buffer.from(res.body,'base64').toString());
    assert.equal(res.status,status,path+' '+JSON.stringify(result));
    return result;
  };
  await call('seller@example.test','account');
  db=new DatabaseSync(filename);
  return {call,db};
}
const seller='seller@example.test', buyer='buyer@example.test', guest=crypto.randomUUID();
const business={workspace_key:'3',name:'Alpha',sector:'SaaS',description:'Test only',asking:6000,mrr:350,margin:50};
const note={email:buyer,message:'Available?'};

test('published sales and inquiries follow the signed-in seller across sessions',async t=>{
  const {call}=await isolated(t);
  await call(null,'sales/publish',business,401,guest);
  await call(null,'sales/mine',undefined,401,guest);
  const {id}=await call(seller,'sales/publish',business);
  assert.equal((await call(seller,'sales/publish',business)).id,id);
  await call(seller,'sales/publish',{...business,name:'Other'},409);
  await call(buyer,'sales/publish',{...business,listing_id:id},404);
  await call(seller,'sales/publish',{...business,listing_id:id,name:'Other'},409);
  await call(seller,'sales/publish',{...business,listing_id:id,asking:5900});
  await call(buyer,'sales/'+id+'/inquire',note);
  await call(buyer,'sales/'+id+'/withdraw',{},403);
  assert.deepEqual((await call(buyer,'sales/mine')).listings,[]);
  assert.deepEqual((await call(buyer,'sales/'+id)).inquiries,[]);
  const [visible]=(await call(buyer,'sales')).listings;
  assert.equal(visible.asking,5900);
  assert.ok(!('inquiry_count' in visible || 'owner' in visible));
  const [owned]=(await call(seller,'sales/mine',undefined,200,crypto.randomUUID())).listings;
  assert.deepEqual([owned.id,owned.active,owned.inquiry_count],[id,1,1]);
  await call(seller,'sales/'+id+'/withdraw',{});
  await call(seller,'sales/publish',business,409);
  await call(buyer,'sales/'+id,undefined,404);
  assert.equal((await call(seller,'sales/mine')).listings[0].active,0);
  assert.deepEqual((await call(seller,'sales/'+id)).inquiries,[note]);
});

test('legacy guest links require confirmation, keep colliding workspace keys separate and preserve messages',async t=>{
  const {call,db}=await isolated(t);
  const {id}=await call(seller,'sales/publish',business);
  const seed=db.prepare("INSERT INTO local_sales (id,owner,workspace_key,name,sector,description,asking,mrr,margin) VALUES(?,?,'3',?,'SaaS','Guest listing',800,80,30)");
  seed.run('old',guest,'Beta');
  await call(buyer,'sales/old/inquire',note);
  assert.equal((await call(seller,'sales/mine',undefined,200,guest)).listings.length,1);
  await call(seller,'claim-account',{projects:[]},409,guest);
  const claim={projects:[],claim_sales:true};
  await call(seller,'claim-account',claim,200,guest);
  await call(buyer,'claim-account',claim,403,guest);
  await call(null,'sales/old',undefined,401,guest);
  const {listings}=await call(seller,'sales/mine');
  assert.deepEqual(listings.map(r=>[r.id,r.inquiry_count]),[['old',1],[id,0]]);
  assert.deepEqual((await call(seller,'sales/old')).inquiries,[note]);
  // Historical claims from before sales migration are recoverable without a cookie.
  const previous=crypto.randomUUID();
  seed.run('older',previous,'Gamma');
  db.prepare("INSERT INTO account_claims(guest,account,drafts) VALUES(?,?,'[]')").run(previous,'account:'+seller);
  await call(buyer,'sales/older/withdraw',{},403);
  await call(seller,'sales/older/withdraw',{});
  assert.equal((await call(seller,'sales/mine')).listings.find(r=>r.id==='older').active,0);
});
