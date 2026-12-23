// Isolated, in-memory accounts and statements. No messages, files or payments.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {introductions} from '../engine/introductions.mjs';
import {listingReview} from '../engine/listing-review.mjs';

const consent={consent:true};
const ask={...consent,review_id:'R'};

function fixture(t) {
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON; PRAGMA recursive_triggers=ON;');
  for (const name of ['0003_account_claims','0004_local_sales','0005_introductions',
                      '0006_listing_review','0007_review_orders','0008_seller_disclosures']) {
    const sql=readFileSync(new URL('../engine/'+name+'.sql',import.meta.url),'utf8');
    // Also verify that the offline release runner can apply each statement.
    for(const stmt of sql.replace(/--.*$/gm,'').split(/;(?!\s*END;)/).filter(s=>s.trim())) db.exec(stmt);
  }
  const q=(sql,...args)=>({
    first:()=>db.prepare(sql).get(...args),
    all:()=>({results:db.prepare(sql).all(...args)}),
    run:()=>({meta:db.prepare(sql).run(...args)}),
  });
  const call=async(owner,path,data,status=200)=>{
    const fn=path.startsWith('reviews/')?listingReview:introductions;
    const result=await fn({path,method:data===undefined?'GET':'POST',data:data??{},key:'account:'+owner,
      account:owner?{id:owner,email:owner+'@example.org'}:null,q,id:randomUUID,
      reply:(body,status=200)=>({body,status})});
    assert.equal(result.status,status,owner+' '+path+' '+JSON.stringify(result.body));
    return result.body;
  };
  db.exec(`
    INSERT INTO local_sales(id,owner,workspace_key,name,sector,description,mrr,asking,margin)
      VALUES('S','account:seller','W','Test','Software','Service',400,9000,40),
            ('T','account:another','V','Second','Software','Service',400,9000,40);
    INSERT INTO local_briefs(id,owner,kind,text,sector,max_price,min_mrr,email)
      VALUES('B','account:buyer','business','Private buyer text','Software',10000,300,'buyer@example.org');
    INSERT INTO local_introductions(id,brief_id,listing_id,asking,mrr,status,seller_email)
      VALUES('I','B','S',9000,400,'accepted','seller@example.org'),
            ('J','B','T',9000,400,'requested',NULL);
    INSERT INTO local_listing_reviews(id,owner,url,question,source,status,answer,evidence_url)
      SELECT v.id,v.owner,'https://example.org/'||v.id,'Private question','direct','reviewed','Private answer','https://example.org/check'
      FROM (SELECT 'R' id,'account:buyer' owner UNION SELECT 'X','account:other'
            UNION SELECT 'Y','account:buyer' UNION SELECT 'Z','account:buyer') v;
    INSERT INTO local_review_orders(id,review_id) VALUES ('O','R'),('OX','X'),('OY','Y');
  `);
  const period=offset=>q("SELECT strftime('%Y-%m','now','start of month',?) month",offset+' months').first().month;
  const expiry=q("SELECT date('now','+29 days') expiry").first().expiry;
  const months=[-3,-2,-1].map((n,k)=>({month:period(n),subscription:65200,one_time:2200,refund:501,fee:300,received:k?-100:66599}));
  const post=(user,action,body,status,intro='I')=>call(user,'introductions/'+intro+'/'+action,body,status);
  const request=()=>post('buyer','ask-records',ask);
  const share=()=>post('seller','share-records',{...consent,months});
  const list=async user=>(await call(user,'introductions/disclosures')).disclosures;
  const state=()=>q('SELECT * FROM local_seller_disclosures WHERE intro_id=?','I').first();
  const active=()=>q("SELECT * FROM local_active_disclosures WHERE order_id='O'").first();
  const order=()=>q("SELECT * FROM local_review_orders WHERE id='O'").first();
  const quote=(start=period(-3),end=period(-1),expiryDate=expiry,orderId='O')=>q(
    "UPDATE local_review_orders SET status='quoted',version=1,price_cents=13750,period_start=?,period_end=?,"+
    "expires_on=?,authority_ref='AUTH',materials_ref='MATERIALS',quoted_at=CURRENT_TIMESTAMP WHERE id=?",
    start,end,expiryDate,orderId).run();
  return {db,q,call,post,request,share,list,state,active,order,quote,months,expiry,period};
}

test('only a matched buyer with an open quote request can bind one public URL to one accepted introduction',async t=>{
  const {call,post,request,list,state,months,expiry}=fixture(t);
  await call('','introductions/disclosures',undefined,401);
  for(const visitor of ['seller','another','other']) await post(visitor,'ask-records',ask,404);
  await post('buyer','ask-records',ask,409,'J');
  await post('buyer','ask-records',{...ask,review_id:'X'},404);
  await post('buyer','ask-records',{...ask,review_id:'Z'},409);
  for(const bad of [{review_id:'R'},{...ask,consent:1},{...ask,period_start:'1990-01'},{...ask,url:'https://example.org'}])
    await post('buyer','ask-records',bad,400);
  assert.equal(state(),undefined);
  const first=await request();
  assert.deepEqual(first,await request());
  assert.equal(first.status,'requested');
  await post('buyer','ask-records',{...ask,review_id:'Y'},409);
  await post('another','accept',{...consent,email:'another@example.org'},200,'J');
  await post('buyer','ask-records',ask,409,'J');
  const expected=[{id:first.id,intro_id:'I',review_id:'R',url:'https://example.org/R',status:'requested',
    period_start:months[0].month,period_end:months[2].month,expires_on:expiry}];
  for(const user of ['buyer','seller']) assert.deepEqual(JSON.parse(JSON.stringify(await list(user))),expected);
  for(const user of ['other','another']) assert.deepEqual(await list(user),[]);
});

test('seller opts in to exactly three closed months in cents, statement only visible at the desk',async t=>{
  const {post,request,share,list,active,quote,months,period,expiry}=fixture(t);
  await post('seller','share-records',{...consent,months},409);
  await request();
  assert.throws(()=>quote(),/consent/);
  for(const user of ['other','buyer','another']) for(const action of ['share-records','revoke-records','decline-records'])
    await post(user,action,action==='share-records'?{...consent,months}:consent,404);
  const change=patch=>[{...months[0],...patch},...months.slice(1)];
  for(const bad of [null,months.slice(1),[...months].reverse(),change({month:'2000-01'}),change({notes:'secret'}),
                    change({refund:1.5}),change({fee:-1}),change({received:1e12+1}),change({subscription:'100'})])
    await post('seller','share-records',{...consent,months:bad},400);
  await post('seller','share-records',{months},400);
  await post('seller','share-records',{...consent,months,order_id:'O'},400);
  assert.equal(active(),undefined);
  const first=await share();
  assert.equal(first.status,'shared');
  assert.deepEqual(first,await share());
  await post('seller','share-records',{...consent,months:change({received:0})},409);
  await post('seller','decline-records',consent,409);
  assert.deepEqual(JSON.parse(active().statement),{months});
  for(const user of ['buyer','seller']){
    const [row]=await list(user);
    assert.equal(row.status,'shared');
    assert.deepEqual(Object.keys(row).sort(),'expires_on id intro_id period_end period_start review_id status url'.split(' '));
  }
  assert.throws(()=>quote(period(-4),period(-2),expiry),/consent/);
  assert.throws(()=>quote(period(-3),period(-1),'2099-12-31'),/consent/);
  quote();
  assert.ok(active());
});

test('declining the request closes its order, while unlinked manual authorization remains available',async t=>{
  const {request,post,state,order,quote}=fixture(t);
  await request();
  await post('seller','revoke-records',consent,409);
  await post('seller','decline-records',{consent:false},400);
  const first=await post('seller','decline-records',consent);
  assert.deepEqual(first,await post('seller','decline-records',consent));
  assert.equal(state().status,'declined');
  assert.equal(order().status,'revoked');
  await post('buyer','ask-records',ask,409);
  assert.throws(()=>quote());
  quote('2025-01','2025-03','2099-12-31','OY');
  await post('buyer','ask-records',{...ask,review_id:'Y'},409);
});

for(const [event,sql] of Object.entries({
  'listing changed':"UPDATE local_sales SET asking=8000 WHERE id='S'",
  'listing withdrawn':"UPDATE local_sales SET active=0 WHERE id='S'",
  'brief withdrawn':"UPDATE local_briefs SET active=0 WHERE id='B'",
  'introduction cancelled':"UPDATE local_introductions SET status='cancelled',seller_email=NULL WHERE id='I'",
  'order cancelled':"UPDATE local_review_orders SET status='cancelled',ended_at=CURRENT_TIMESTAMP WHERE id='O'",
  'staff revoked':"UPDATE local_review_orders SET status='revoked',ended_at=CURRENT_TIMESTAMP WHERE id='O'",
})){
  test(event+' removes access and clears the stored statement',async t=>{
    const {db,request,share,list,state,order,active,quote}=fixture(t);
    await request();await share();quote();
    db.exec(sql);
    assert.equal(state().status,'revoked');
    assert.equal(state().statement,null);
    assert.equal(order().status,event==='order cancelled'?'cancelled':'revoked');
    assert.equal(active(),undefined);
    if(!/order|staff/.test(event)) assert.deepEqual(await list('seller'),[]);
  });
}

test('seller can revoke after recorded offline payment; no loss of receipt and no report remains visible',async t=>{
  const {call,post,db,q,request,share,state,order,quote,months}=fixture(t);
  await request();await share();quote();
  await call('buyer','reviews/R/accept-quote',{...consent,version:1,price_cents:13750});
  q("UPDATE local_review_orders SET status='delivered',delivered_at=CURRENT_TIMESTAMP,report=? WHERE id='O'",
    JSON.stringify({months})).run();
  await call('buyer','reviews/R/approve',{...consent,version:1});
  db.exec("UPDATE local_review_orders SET status='paid',paid_at=CURRENT_TIMESTAMP,received_cents=price_cents,receipt_ref='TEST-1' WHERE id='O'");
  await post('seller','revoke-records',{},400);
  const first=await post('seller','revoke-records',consent);
  assert.deepEqual(first,await post('seller','revoke-records',consent));
  assert.equal(order().status,'revoked');
  assert.equal(order().receipt_ref,'TEST-1');
  assert.equal(order().received_cents,13750);
  assert.equal(state().statement,null);
  const buyer=(await call('buyer','reviews/mine')).reviews.find(r=>r.id==='R');
  assert.equal(buyer.order.report,null);
  assert.equal(q("SELECT count(*) n FROM local_review_order_events WHERE order_id='O' AND status='revoked'").first().n,1);
});

test('deadline is inclusive and blocks figures and billing after expiry',async t=>{
  const {db,request,share,active,list,quote,expiry}=fixture(t);
  await request();await share();
  // Freeze date('now') on this in-memory connection only.
  db.exec('PRAGMA trusted_schema=ON');
  let day=expiry;
  db.function('date',arg=>arg==='now'?day:arg);
  assert.ok(active());
  day='2100-01-01';
  assert.equal(active(),undefined);
  assert.equal((await list('buyer'))[0].status,'expired');
  assert.throws(()=>quote());
});

test('buyer can request another completed quarter within the last twelve months; dates cannot be overwritten',async t=>{
  const {db,post,state,period,months,order}=fixture(t);
  const start=period(-12);
  for (const bad of [null,0,'',period(-13),period(-2),period(0),start.slice(0,5)+'13',start+'-01',' Jan '])
    await post('buyer','ask-records',{...ask,period_start:bad},400);
  await post('other','ask-records',{...ask,period_start:start},404);
  assert.equal(state(),undefined);
  const request={...ask,period_start:start};
  const first=await post('buyer','ask-records',request);
  assert.deepEqual(first,await post('buyer','ask-records',request));
  await post('buyer','ask-records',{...ask,period_start:period(-3)},409);
  assert.equal(state().period_start,start);
  assert.equal(state().period_end,period(-10));
  await post('seller','share-records',{...consent,months},400);
  assert.throws(()=>db.exec("UPDATE local_seller_disclosures SET period_start='2020-01'"));
  assert.equal(order().status,'requested');
});

test('MRR may be zero or omitted and is never inferred from receipts or exposed to either party',async t=>{
  const {post,list,period,months,active,quote,state}=fixture(t);
  await post('buyer','ask-records',{...ask,period_start:period(-4)});
  const rows=months.map((row,i)=>({...row,month:period(i-4)}));
  rows[0].mrr=0;
  rows[2].mrr=321000;
  for (const bad of [null,false,1.5,'0',-1,1e12+1]) {
    const invalid=[{...rows[0],mrr:bad},...rows.slice(1)];
    await post('seller','share-records',{...consent,months:invalid},400);
  }
  await post('other','share-records',{...consent,months:rows},404);
  await post('buyer','share-records',{...consent,months:rows},404);
  assert.equal(state().statement,null);
  await post('seller','share-records',{...consent,months:rows});
  const values=JSON.parse(active().statement).months;
  assert.deepEqual(values,rows);
  assert.equal(Object.hasOwn(values[1],'mrr'),false);
  for(const user of ['buyer','seller','other']) assert.doesNotMatch(JSON.stringify(await list(user)),/mrr|321000/);
  assert.throws(()=>quote(),/consent/);
  quote(period(-4),period(-2));
  await post('seller','revoke-records',consent);
  assert.equal(active(),undefined);
  assert.equal(state().statement,null);
});
