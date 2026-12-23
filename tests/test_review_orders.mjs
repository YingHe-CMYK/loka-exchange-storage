// In-memory accounts and ledger only. No operator, revenue, or seller data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {listingReview} from '../engine/listing-review.mjs';

const consent={consent:true};
const approve={...consent,version:1};
const accept={...approve,price_cents:13750};
const report=JSON.stringify({months:['2024-11','2024-12','2025-01'].map((month,i)=>({
  month,subscription:10000,one_time:2000,refund:800,fee:200,received:i===1?-50:11000,
}))});

function fixture(t) {
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF;');
  for(const name of ['0006_listing_review','0007_review_orders'])
    db.exec(readFileSync(new URL('../engine/'+name+'.sql',import.meta.url),'utf8'));
  const q=(sql,...args)=>({
    all:()=>({results:db.prepare(sql).all(...args)}),
    first:()=>db.prepare(sql).get(...args),
    run:()=>({meta:db.prepare(sql).run(...args)}),
  });
  const call=async (path,data,status=200,owner='buyer')=>{
    const response=await listingReview({path,method:data===undefined?'GET':'POST',
      account:owner?{id:owner}:null,key:'account:'+owner,data,q,id:randomUUID,
      reply:(body,status=200)=>({body,status}),
    });
    assert.equal(response.status,status,path+' '+JSON.stringify(response.body));
    return response.body;
  };
  const start=async(reviewed=true)=>{
    const {id}=await call('reviews',{...consent,source:'direct',url:'https://example.org/'+randomUUID(),question:'How much is recurring?'});
    if (reviewed) q("UPDATE local_listing_reviews SET status='reviewed',answer='Monthly revenue only.',evidence_url='https://example.org' WHERE id=?",id).run();
    return id;
  };
  const order=async uid=>(await call('reviews/mine')).reviews.find(r=>r.id===uid).order;
  const events=uid=>q('SELECT e.status FROM local_review_order_events e JOIN local_review_orders o ON o.id=e.order_id WHERE o.review_id=? ORDER BY e.id',uid).all().results.map(e=>e.status);
  const post=(uid,action,...rest)=>call('reviews/'+uid+'/'+action,...rest);
  const staff=(uid,query,...args)=>q('UPDATE local_review_orders SET '+query+' WHERE review_id=?',...args,uid).run();
  const quote=(uid,authority='AUTH-999',materials='RECORDS-123',price=13750,end='2025-01',expiry='2099-12-31')=>staff(uid,
    "status='quoted',version=1,price_cents=?,period_start='2024-11',period_end=?,authority_ref=?,materials_ref=?,expires_on=?,quoted_at=CURRENT_TIMESTAMP",
    price,end,authority,materials,expiry);
  const deliver=(uid,text=report)=>staff(uid,"status='delivered',report=?,delivered_at=CURRENT_TIMESTAMP",text);
  const pay=(uid,ref='BANK-321',cents=13750)=>staff(uid,"status='paid',receipt_ref=?,received_cents=?,paid_at=CURRENT_TIMESTAMP",ref,cents);
  const revoke=uid=>staff(uid,"status='revoked',ended_at=CURRENT_TIMESTAMP");
  const approved=async()=>{
    const uid=await start();
    await post(uid,'request-quote',consent);quote(uid);
    await post(uid,'accept-quote',accept);deliver(uid);
    await post(uid,'approve',approve);
    return uid;
  };
  return {db,q,order,start,call,post,events,staff,quote,deliver,pay,revoke,approved};
}

test('the free response remains private; request is free, owner-only and never contacts sellers',async t=>{
  const {start,call,post,order,events,db}=fixture(t);
  const pending=await start(false);
  await post(pending,'request-quote',consent,409);
  const uid=await start();
  assert.equal(await order(uid),undefined);
  await post(uid,'request-quote',consent,401,'');
  await post(uid,'request-quote',consent,404,'other');
  for (const body of [null,{}, {consent:1},{...consent,contact_seller:true},{...consent,authority_ref:'false'},{...consent,price_cents:99}])
    await post(uid,'request-quote',body,400);
  const first=await post(uid,'request-quote',consent);
  assert.deepEqual(first,await post(uid,'request-quote',consent));
  assert.equal(first.order.status,'requested');
  assert.equal(first.order.price_cents,null);
  assert.equal(first.order.version,0);
  assert.equal(first.order.received_cents,null);
  for (const op of ['quote','revoke','deliver','paid','pay','answer','authorize'])
    await post(uid,op,consent,404);
  assert.deepEqual((await call('reviews/mine',undefined,200,'other')).reviews,[]);
  assert.deepEqual(events(uid),['requested']);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM local_review_orders").get().n,1);
});

test('staff must verify authority, materials and dates; buyer consents to one frozen quote',async t=>{
  const {start,post,quote,order,events,deliver,pay,staff}=fixture(t);
  const uid=await start();
  await post(uid,'request-quote',consent);
  await post(uid,'accept-quote',accept,409);
  assert.throws(()=>deliver(uid));
  assert.throws(()=>pay(uid));
  for(const args of [[null],[''],['https://p.example.org'],['OK',null],['OK',''],['OK','B',0],['OK','B',75.5],
    ['OK','B',45,'2024-12'],['OK','B',45,'2025-01','2025-02-31'],['OK','B',45,'2025-01','2001-01-01']])
    assert.throws(()=>quote(uid,...args));
  quote(uid);
  assert.equal((await order(uid)).price_cents,13750);
  assert.throws(()=>staff(uid,"status='accepted',accepted_at=CURRENT_TIMESTAMP,price_cents=1"));
  assert.throws(()=>deliver(uid));
  await post(uid,'accept-quote',accept,404,'other');
  await post(uid,'accept-quote',{...accept,version:2},409);
  await post(uid,'accept-quote',{...accept,price_cents:9900},409);
  await post(uid,'accept-quote',{...accept,receipt_ref:'FAKE'},400);
  await post(uid,'accept-quote',{...accept,consent:false},400);
  await post(uid,'accept-quote',accept);
  await post(uid,'accept-quote',accept);
  assert.equal((await order(uid)).status,'accepted');
  await post(uid,'cancel',consent,409);
  await post(uid,'approve',approve,409);
  assert.deepEqual(events(uid),['requested','quoted','accepted']);
});

test('three-month report, separate approval and exact offline reconciliation; private evidence stays internal',async t=>{
  const {start,post,order,events,quote,deliver,pay,approved,call,revoke}=fixture(t);
  const uid=await start();
  await post(uid,'request-quote',consent);quote(uid);
  await post(uid,'accept-quote',accept);deliver(uid);
  const ready=await order(uid);
  assert.equal(ready.status,'delivered');
  assert.equal(ready.report,report);
  assert.throws(()=>pay(uid));
  await post(uid,'approve',approve,404,'other');
  await post(uid,'approve',{...approve,version:2},409);
  await post(uid,'approve',{...approve,paid:true},400);
  await post(uid,'approve',approve);
  await post(uid,'approve',approve);
  assert.equal((await order(uid)).received_cents,null);
  assert.throws(()=>pay(uid,'BANK-321',13749));
  assert.throws(()=>pay(uid,' '));
  pay(uid);
  const paid=await order(uid);
  assert.equal(paid.status,'paid');
  assert.equal(paid.received_cents,13750);
  assert.doesNotMatch(JSON.stringify(await call('reviews/mine')),/authority_ref|materials_ref|receipt_ref|AUTH-999|RECORDS-123|BANK-321/);
  assert.deepEqual(events(uid),['requested','quoted','accepted','delivered','approved','paid']);
  const another=await approved();
  assert.throws(()=>pay(another,'bank-321'));
  assert.equal((await order(another)).status,'approved');
  revoke(uid);
  assert.equal((await order(uid)).report,null);
  assert.equal((await order(uid)).received_cents,13750);
});

test('cancellation and revocation are terminal; malformed or over-complete reports cannot be exposed or approved',async t=>{
  const {start,post,quote,order,events,deliver,pay,revoke}=fixture(t);
  for (const withQuote of [true,false]){
    const uid=await start();
    await post(uid,'request-quote',consent);
    if(withQuote)quote(uid);
    await post(uid,'cancel',consent);
    await post(uid,'cancel',consent);
    assert.equal((await order(uid)).status,'cancelled');
    await post(uid,'request-quote',consent,409);
    assert.throws(()=>quote(uid));assert.throws(()=>pay(uid));
    assert.equal(events(uid).filter(x=>x==='cancelled').length,1);
  }
  for(const invalid of [report.replace('2025-01','2025-03'),report.replace('10000','1.1'),
    report.replace('"months":','"raw_file":"PRIVATE","months":'),'invalid JSON']){
    const uid=await start();
    await post(uid,'request-quote',consent);quote(uid);
    await post(uid,'accept-quote',accept);deliver(uid,invalid);
    assert.equal((await order(uid)).report,null);
    await post(uid,'approve',approve,409);
    revoke(uid);
    assert.equal((await order(uid)).status,'revoked');
    assert.throws(()=>pay(uid));
  }
});

test('UTC expiry takes effect on reads and writes without a scheduled job',async t=>{
  const {db,start,post,order,quote,deliver,pay,approved}=fixture(t);
  const quoted=await start(), accepted=await start(), delivered=await start();
  for (const uid of [quoted,accepted,delivered]){
    await post(uid,'request-quote',consent);quote(uid);
    if(uid!==quoted)await post(uid,'accept-quote',accept);
    if(uid===delivered)deliver(uid);
  }
  const checked=await approved();
  // Override UTC today only in this isolated fixture, after all valid orders.
  db.exec('PRAGMA trusted_schema=ON');
  db.function('date',value=>value==='now'?'2100-01-01':value);
  for (const uid of [quoted,accepted,delivered,checked]){
    const hidden=await order(uid);
    assert.equal(hidden.status,'expired');
    assert.equal(hidden.report,null);
  }
  await post(quoted,'accept-quote',accept,409);
  assert.throws(()=>deliver(accepted));
  await post(delivered,'approve',approve,409);
  assert.throws(()=>pay(checked));
});
