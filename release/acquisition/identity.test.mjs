import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,scope} from './offline.mjs';

test('Sign-in defaults to off and never trusts a form value',async t=>{
 const f=await fixture({enabled:false});t.after(f.dispose);
 assert.equal((await f.call('/auth/status')).data.enabled,false);
 await f.login('buyer',{},403);
 assert.equal((await f.db.prepare('SELECT COUNT(*) as n FROM acquisition_sessions').first()).n,0);
 assert.deepEqual(f.egress,[]);
});

test('Canonical origin, two distinct signed tokens, one confirmed matching address, logout and expiry',async t=>{
 const f=await fixture();t.after(f.dispose);
 assert.equal((await f.call('/auth/status')).data.enabled,true);
 await f.login('buyer',{},403,{from:'https://unrelated.invalid'});
 await f.login('buyer',{},403,{host:'https://other.invalid',from:'https://other.invalid'});
 const a=await f.tokens('buyer');
 for(const p of [{access:{sid:null}},{identity:{sub:'did:privy:different'}},{identity:{exp:1}},{identity:{aud:'different'}},{identity:{linked_accounts:null}},{identity:{linked_accounts:[{type:'email',address:a.email}]}},{identity:{linked_accounts:[{type:'email',address:a.email,verified_at:100},{type:'email',address:'duplicate@example.test',verified_at:100}]}}])await f.login('buyer',p,401);
 await f.call('/auth/session',{body:{email:'other@example.test',identity:a.identity},authorization:a.access,expected:401});
 await f.call('/auth/session',{body:{email:a.email,identity:a.identity},authorization:a.identity,expected:401});
 const {cookie,raw,data}=await f.login('buyer');
 assert.equal(data.email,a.email);assert.match(raw,/Secure; HttpOnly; SameSite=Lax; Path=\//);
 assert.ok(!raw.includes(a.email)&&!raw.includes(a.identity));
 assert.ok((await f.call('/',{cookie})).data.includes('data-workspace="'+scope('buyer')+'"'));
 await f.call('/api/rounds/briefs/mine',{cookie,id:'seller',expected:409});
 await f.call('/api/rounds/briefs/mine',{cookie,ws:null,expected:409});
 await f.call('/auth/signout',{cookie,body:{}});
 await f.call('/api/rounds/briefs/mine',{cookie,id:'buyer',expected:409});
 const session=await f.login('buyer');
 await f.db.prepare('UPDATE acquisition_sessions SET expires_at=0').run();
 await f.call('/api/rounds/reviews/mine',{cookie:session.cookie,id:'buyer',expected:409});
 assert.deepEqual(f.egress,[]);
});

test('Two independent sign-ins recover the same private history. Only accepted introductions disclose email.',async t=>{
 const f=await fixture();t.after(f.dispose);
 const as=async id=>{
   const {cookie}=await f.login(id);
   return async(path,body,expected=200)=>(await f.call('/api/rounds/'+path,{cookie,id,body,expected})).data;
 };
 const buyer=await as('buyer'),seller=await as('seller');
 const a={workspace_key:'a',name:'Offline fixture',sector:'SaaS',description:'Small subscription app',asking:9500,mrr:400,margin:50};
 const {id}=await seller('sales/publish',a);
 const b={kind:'business',confirmed:true,email:'buyer@example.test',sector:'saas',max_price:15000,min_mrr:300,text:'Buy a whole software company'};
 const bid=(await buyer('briefs',b)).id;
 const req={consent:true,asking:a.asking,mrr:a.mrr,listing_id:id};
 const iid=(await buyer('briefs/'+bid+'/request',req)).id;
 const second=await as('seller');
 assert.equal((await second('sales/mine')).listings[0].id,id);
 assert.ok(!JSON.stringify(await second('introductions/mine')).includes('buyer@example.test'));
 await second('introductions/'+iid+'/accept',{consent:true,email:'seller@example.test'});
 const renewed=await as('buyer');
 assert.equal((await renewed('briefs/mine')).matches[0].seller_email,'seller@example.test');
 assert.equal((await seller('introductions/mine')).introductions[0].buyer_email,'buyer@example.test');
 const item=await buyer('reviews',{consent:true,url:'https://example.org/business',question:'Is this monthly revenue recurring?',source:'research'});
 assert.equal((await renewed('reviews/mine')).reviews[0].id,item.id);
 assert.equal((await seller('reviews/mine')).reviews.length,0);
 await second('sales/publish',{...a,listing_id:id,asking:12500});
 assert.ok(!JSON.stringify(await renewed('briefs/mine')).includes('seller@example.test'));
 assert.deepEqual(f.egress,[]);
});

test('Native D1 review orders bind an authorized quote, delivery and acceptance to one buyer',async t=>{
 const f=await fixture();t.after(f.dispose);
 const as=async id=>{
   const {cookie}=await f.login(id);
   return async(path,body,expected=200)=>(await f.call('/api/rounds/reviews'+path,{cookie,id,body,expected})).data;
 };
 const buyer=await as('review-buyer'),other=await as('other-buyer');
 const confirm={consent:true};
 const {id}=await buyer('',{...confirm,url:'https://example.org/native-review',source:'community',question:'What did the last three months pay out?'});
 const action='/'+id+'/';
 await buyer(action+'request-quote',confirm,409);
 await f.db.prepare("UPDATE listing_reviews SET status='reviewed',answer=?,evidence_url=? WHERE id=?").bind('Monthly sales only.','https://example.org/disclosure',id).run();
 await other(action+'request-quote',confirm,404);
 const {order}=await buyer(action+'request-quote',confirm);
 assert.equal(order.status,'requested');
 assert.equal((await buyer(action+'request-quote',confirm)).order.id,order.id);
 await buyer(action+'quote',{...confirm,authority_ref:'forged'},404);
 const fee=12735;
 const quote=f.db.prepare(`UPDATE review_orders SET status='quoted',version=1,
   price_cents=?,period_start='2024-11',period_end='2025-01',authority_ref=?,materials_ref=?,
   expires_on=date('now','+7 days'),quoted_at=CURRENT_TIMESTAMP WHERE id=?`);
 await assert.rejects(quote.bind(fee,null,'PRIV-MATERIALS',order.id).run());
 await quote.bind(fee,'PRIV-AUTH','PRIV-MATERIALS',order.id).run();
 const terms={...confirm,version:1,price_cents:fee};
 await buyer(action+'accept-quote',{...terms,price_cents:9900},409);
 await other(action+'accept-quote',terms,404);
 assert.equal((await buyer(action+'accept-quote',terms)).order.status,'accepted');
 const approval={...confirm,version:1};
 await buyer(action+'approve',approval,409);
 const report=JSON.stringify({months:['2024-11','2024-12','2025-01'].map(month=>({
   month,subscription:10000,one_time:1000,refund:500,fee:200,received:10300,
 }))});
 await buyer(action+'deliver',{...confirm,report},404);
 await f.db.prepare("UPDATE review_orders SET status='delivered',report=?,delivered_at=CURRENT_TIMESTAMP WHERE id=?").bind(report,order.id).run();
 const second=await as('review-buyer');
 const mine=async()=>(await second('/mine')).reviews[0].order;
 assert.equal((await mine()).report,report);
 assert.deepEqual((await other('/mine')).reviews,[]);
 await other(action+'approve',approval,404);
 assert.equal((await second(action+'approve',approval)).order.status,'approved');
 assert.equal((await buyer(action+'approve',approval)).order.received_cents,null);
 await buyer(action+'pay',{...confirm,received_cents:fee},404);
 await f.db.prepare("UPDATE review_orders SET status='paid',receipt_ref=?,received_cents=?,paid_at=CURRENT_TIMESTAMP WHERE id=?").bind('PRIV-RECEIPT',fee,order.id).run();
 const paid=await mine();
 assert.equal(paid.status,'paid');
 assert.equal(paid.received_cents,fee);
 assert.doesNotMatch(JSON.stringify(paid),/PRIV-|authority_ref|materials_ref|receipt_ref/);
 const history=await f.db.prepare('SELECT status FROM review_order_events WHERE order_id=? ORDER BY id').bind(order.id).all();
 assert.deepEqual(history.results.map(r=>r.status),['requested','quoted','accepted','delivered','approved','paid']);
 assert.deepEqual(f.egress,[]);
});
