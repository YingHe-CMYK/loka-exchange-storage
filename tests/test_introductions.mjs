import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';

// Run all migrations and the production request handlers against one in-memory
// SQLite database per test, with no HTTP listener or external communications.
function client(t) {
  const proc=spawn(process.execPath,[fileURLToPath(new URL('../engine/bridge.mjs',import.meta.url))],
    {env:{LOKA_MARKET_DB:':memory:'},stdio:['pipe','pipe','inherit']});
  const closed=once(proc,'close');
  const lines=createInterface({input:proc.stdout})[Symbol.asyncIterator]();
  t.after(async()=>{proc.stdin.end();await closed});
  return async(email,path,data,status=200)=>{
    const origin='http://localhost';
    proc.stdin.write(JSON.stringify({method:data===undefined?'GET':'POST',url:origin+'/api/rounds/'+path,
      email,headers:{origin,cookie:'__Host-loka_session='+crypto.randomUUID()},body:JSON.stringify(data)})+'\n');
    const response=JSON.parse((await lines.next()).value);
    const result=JSON.parse(Buffer.from(response.body,'base64').toString());
    assert.equal(response.status,status,path+' '+JSON.stringify(result));
    return result;
  };
}
const buyer='buyer@example.test',seller='seller@example.test',other='other@example.test';
const offer={workspace_key:'1',name:'Acme',sector:' SaaS ',description:'Test',asking:8000,mrr:300,margin:30};
const brief={kind:'business',text:'Private search for an entire company',confirmed:true,sector:'SAAS',
  max_price:8000,min_mrr:300,email:buyer};
const accept={email:seller,consent:true};
const optin=listing_id=>({listing_id,consent:true,asking:offer.asking,mrr:offer.mrr});
async function pair(call) {
  const {id:listing}=await call(seller,'sales/publish',offer);
  const {id}=await call(buyer,'briefs',brief);
  return {listing,id,path:'briefs/'+id+'/request',body:optin(listing)};
}

test('private brief creation requires a signed-in owner, explicit confirmation and whole-company terms',async t=>{
  const call=client(t);
  await call(null,'briefs',brief,401);
  await call(null,'briefs/mine',undefined,401);
  await call(null,'introductions/mine',undefined,401);
  for (const change of [{kind:'equity'},{confirmed:1},{email:other},{text:' '},{max_price:0},{jurisdiction:'Delaware'},
      {max_price:3.333},{min_mrr:-1},{max_price:'8000'},{sector:'a'.repeat(151)},{text:'q'.repeat(1201)}])
    await call(buyer,'briefs',{...brief,...change},400);
  for (const text of ['I want a minority stake','I can pay $3 per share','买特拉华 AI4Life，每份最高3美元',
      'I want to buy debt','收购30%股权','I want 30% ownership','按收入分成','I offer a loan',
      'I want 10% of a business','债务融资','每股最高2美元','I want a loan','debt only'])
    await call(buyer,'briefs',{...brief,text},400);
  assert.deepEqual((await call(buyer,'briefs/mine')).briefs,[]);
  for (const text of ['I want 100% of a debt-free business','Buy all shares of a small business',
      '买下这家公司的全部股权','I want a software company with a 30% margin','Buy debt management software'])
    await call(buyer,'briefs',{...brief,text,email:buyer.toUpperCase()});
  assert.deepEqual((await call(other,'briefs/mine')).briefs,[]);
});

test('candidate filter is exact on sector, inclusive on price and MRR, and does not opt anyone in',async t=>{
  const call=client(t),{listing,id,path,body}=await pair(call);
  assert.equal((await call(buyer,'briefs',brief)).id,id);
  const self=await call(buyer,'sales/publish',offer);
  const wrong=[];
  for (const change of [{sector:'SaaS services'},{asking:8000.01},{mrr:299.99}])
    wrong.push(await call(seller,'sales/publish',{...offer,...change,workspace_key:crypto.randomUUID()}));
  const {matches}=await call(buyer,'briefs/mine');
  assert.deepEqual(matches.map(row=>[row.listing_id,row.status]),[[listing,'eligible']]);
  assert.ok(!('seller_email' in matches[0]));
  for (const row of [self,...wrong]) await call(buyer,path,optin(row.id),409);
  await call(buyer,path,{...body,consent:false},400);
  await call(buyer,path,{...body,mrr:400},409);
  await call(buyer,path,{...body,asking:9000},409);
  await call(other,path,body,404);
  assert.deepEqual((await call(seller,'introductions/mine')).introductions,[]);
  const wildcard=await call(other,'briefs',{...brief,email:other,sector:''});
  assert.equal((await call(other,'briefs/mine')).matches.filter(m=>m.brief_id===wildcard.id).length,3);
});

test('only mutual consent reveals contact emails, privately and once per pair',async t=>{
  const call=client(t),{listing,id,path,body}=await pair(call);
  const req=await call(buyer,path,body);
  assert.deepEqual(await call(buyer,path,body),req);
  const intro='introductions/'+req.id;
  const buyerRows=async()=> (await call(buyer,'briefs/mine')).matches;
  const sellerRows=async()=> (await call(seller,'introductions/mine')).introductions;
  const [pending]=await sellerRows();
  assert.equal(pending.status,'requested');
  assert.equal(pending.listing_id,listing);
  for (const key of ['text','email','owner','buyer_email','buyer','max_price','min_mrr','brief_id'])
    assert.ok(!(key in pending));
  assert.ok(!('seller_email' in (await buyerRows())[0]));
  assert.equal((await sellerRows()).length,1);
  await call(buyer,intro+'/accept',{email:buyer,consent:true},404);
  await call(seller,intro+'/accept',{email:seller},400);
  await call(seller,intro+'/accept',{email:other,consent:true},400);
  await call(other,intro+'/cancel',{},404);
  await call(other,'briefs/'+id+'/withdraw',{},404);
  await call(seller,intro+'/accept',accept);
  await call(seller,intro+'/accept',accept);
  assert.equal((await buyerRows())[0].seller_email,seller);
  assert.equal((await sellerRows())[0].buyer_email,buyer);
  assert.deepEqual((await call(other,'introductions/mine')).introductions,[]);
  assert.ok(!JSON.stringify(await call(other,'sales/'+listing)).includes(buyer));
  await call(seller,intro+'/decline',{},409);
  await call(buyer,intro+'/cancel',{});
  await call(buyer,intro+'/cancel',{});
  assert.ok(!('buyer_email' in (await sellerRows())[0]));
  assert.ok(!('seller_email' in (await buyerRows())[0]));
  await call(buyer,path,body,409);
  await call(seller,intro+'/accept',accept,409);
});

test('declined requests and pending requests invalidated by a price edit cannot be accepted',async t=>{
  const call=client(t),{listing,path,body}=await pair(call);
  const first=await call(buyer,path,body);
  await call(seller,'introductions/'+first.id+'/decline',{});
  await call(seller,'introductions/'+first.id+'/accept',accept,409);
  const next=await call(other,'briefs',{...brief,email:other});
  const second=await call(other,'briefs/'+next.id+'/request',body);
  await call(seller,'sales/publish',{...offer,listing_id:listing,asking:7900});
  await call(seller,'introductions/'+second.id+'/accept',accept,409);
  const states=(await call(seller,'introductions/mine')).introductions.map(v=>v.status);
  assert.deepEqual(states,['cancelled','declined']);
});

for (const action of ['withdraw sale','withdraw brief','change MRR','change description','seller cancels']) {
  test('contact access remains revoked after '+action,async t=>{
    const call=client(t),{listing,id,path,body}=await pair(call);
    const intro='introductions/'+(await call(buyer,path,body)).id;
    await call(seller,intro+'/accept',accept);
    if (action==='withdraw sale') await call(seller,'sales/'+listing+'/withdraw',{});
    if (action==='withdraw brief') await call(buyer,'briefs/'+id+'/withdraw',{});
    if (action==='seller cancels') await call(seller,intro+'/cancel',{});
    if (action.startsWith('change')) {
      const change=action==='change MRR'?{mrr:302}:{description:'A different scope'};
      await call(seller,'sales/publish',{...offer,listing_id:listing,...change});
    }
    await call(seller,'sales/publish',{...offer,listing_id:listing});
    const [row]=(await call(seller,'introductions/mine')).introductions;
    assert.equal(row.status,'cancelled');
    assert.ok(!('buyer_email' in row));
    const {matches}=await call(buyer,'briefs/mine');
    assert.ok(!matches.some(m=>'seller_email' in m));
    if (action==='withdraw brief') assert.equal(matches.length,0);
    await call(seller,intro+'/accept',accept,409);
  });
}
