// Tests exercise the extracted business handlers only. No worker top-level
// execution, real JWTs, credential files, network, or persistent database.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { spawnSync } from 'node:child_process';
import { buildServer } from './build.mjs';

const mapFile=process.env.LOKA_WORKER_MAP || '/private/tmp/loka-worker-check.E0kUsmj1/worker1.js';
const map=JSON.parse(readFileSync(mapFile,'utf8'));
const original=map.sourcesContent[map.sources.indexOf('dist/server/index.js')];
const {code,migration}=buildServer(original);
const offset=original.indexOf('async function sharedApi(');
const seller={id:'user-A',email:'alice@example.org'};
const buyer={id:'user-B',email:'bob@example.org'};
const stranger={id:'user-C',email:'cat@example.org'};
const listing={workspace_key:'0',name:'Ledger',sector:'SaaS',description:'Subscription service',asking:9500,mrr:400,margin:50};
const brief={kind:'business',confirmed:true,email:buyer.email,sector:'saas',max_price:15000,min_mrr:300,text:'Buy an entire software company'};
const review={url:'https://example.com/business',source:'community',consent:true,question:'Is revenue recurring?'};

function fixture(t) {
  const sql=new DatabaseSync(':memory:');
  t.after(()=>sql.close());
  sql.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE account_claims(guest TEXT PRIMARY KEY,account TEXT NOT NULL,drafts TEXT NOT NULL,claimed_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE shared_rounds(owner TEXT,client_key TEXT,UNIQUE(owner,client_key));
    CREATE TABLE subscriptions(investor TEXT);
    CREATE TABLE sale_pages(id TEXT PRIMARY KEY,owner TEXT,workspace_key TEXT,name TEXT,sector TEXT,description TEXT,mrr REAL,asking REAL,margin REAL,active INTEGER DEFAULT 1,UNIQUE(owner,workspace_key));
    CREATE TABLE sale_inquiries(id TEXT PRIMARY KEY,listing TEXT,buyer TEXT,email TEXT,message TEXT,created TEXT,UNIQUE(listing,buyer));
  `);
  const seed=(id,owner,slot='0')=>{
    sql.prepare('INSERT INTO sale_pages VALUES (?,?,?, ?,?,?,?,?,?,1)').run(id,owner,slot,'Legacy '+id,'SaaS','Old business',500,9000,65);
    sql.prepare('INSERT INTO sale_inquiries VALUES (?,?,?,?,?,?)').run(randomUUID(),id,'legacy-buyer','previous@example.org','Original inquiry','2025-01-03');
  };
  const db={
    prepare:query=>({bind:(...args)=>({
      first:()=>sql.prepare(query).get(...args) || null,
      all:()=>({results:sql.prepare(query).all(...args)}),
      run:()=>({meta:sql.prepare(query).run(...args)}),
    })}),
    batch:statements=>{
      sql.exec('BEGIN');
      try {const result=statements.map(s=>s.run());sql.exec('COMMIT');return result;}
      catch(err) {sql.exec('ROLLBACK');throw err;}
    },
  };
  const auth=new WeakMap();
  const api=runInNewContext(code.slice(offset)+'\nsharedApi',{
    siteAccount:async request=>auth.get(request),URL,Response,crypto:{randomUUID},
  },{timeout:1000});
  async function call(account,path,data,status=200,guest=null) {
    const origin='https://fixture.invalid';
    const req=new Request(origin+'/api/rounds/'+path,{
      method:data===undefined?'GET':'POST',body:JSON.stringify(data),
      headers:{Origin:origin,...(guest?{Cookie:'__Host-loka_session='+guest}:{})},
    });
    auth.set(req,account);
    const response=await api(req,db,path);
    const payload=await response.json();
    assert.equal(response.status,status,path+' '+(payload.error||''));
    assert.equal(response.headers.get('Cache-Control'),'private, no-store');
    return payload;
  }
  return {sql,seed,call,install:()=>sql.exec(migration)};
}

test('worker preamble and paused login unchanged, fail on drift, JS syntax checked without execution',()=>{
  assert.ok(code.slice(0,offset)===original.slice(0,offset));
  assert.ok(code.includes("return Response.json({error:'Email sign-in is paused.'},{status:403})"));
  assert.throws(()=>buildServer(original+' '),/Unrecognized worker/);
  assert.throws(()=>buildServer(original.replace('Email sign-in is paused.','changed')),/Unrecognized worker/);
  assert.doesNotMatch(migration,/\blocal_|\b(?:DROP|DELETE|ALTER)\b/i);
  assert.ok(!/\blocal_(sales|inquiries|briefs|introductions|listing_reviews)/.test(code.slice(offset)));
  const syntax=spawnSync(process.execPath,['--input-type=module','--check'],{input:code,stdio:['pipe','ignore','ignore']});
  assert.equal(syntax.status,0);
});

test('preserve native sales and inquiries across devices, guest cannot publish or silently replace another listing',async t=>{
  const {sql,seed,call,install}=fixture(t);
  seed('previous','account:'+seller.id,'old');
  install();
  const guest=randomUUID();
  await call(null,'sales/publish',listing,401,guest);
  await call(null,'sales/mine',undefined,401,guest);
  assert.equal((await call(seller,'sales/mine')).listings[0].inquiry_count,1);
  assert.deepEqual((await call(seller,'sales/previous')).inquiries,[{email:'previous@example.org',message:'Original inquiry',created:'2025-01-03'}]);
  const {id}=await call(seller,'sales/publish',listing);
  assert.equal((await call(seller,'sales/publish',listing)).id,id);
  await call(seller,'sales/publish',{...listing,name:'Unrelated'},409);
  await call(seller,'sales/publish',{...listing,workspace_key:'legacy:x'},400);
  await call(seller,'sales/publish',{...listing,asking:500.01},400);
  await call(buyer,'sales/publish',{...listing,listing_id:id},404);
  await call(seller,'sales/'+id+'/inquire',{email:seller.email,message:'Self'},403);
  const inquiry={email:'public@example.org',message:'Please reply'};
  await call(null,'sales/'+id+'/inquire',{...inquiry,consent:false},400,guest);
  await call(null,'sales/'+id+'/inquire',inquiry,200,guest);
  await call(null,'sales/'+id+'/inquire',{...inquiry,message:'Updated'},200,guest);
  const data=await call({...seller},'sales/'+id,undefined,200,randomUUID());
  assert.equal(data.inquiries.length,1);
  assert.equal(data.inquiries[0].message,'Updated');
  assert.ok(Date.parse(data.inquiries[0].created)>0);
  assert.equal(sql.prepare('SELECT buyer FROM sale_inquiries WHERE listing=?').get(id).buyer,guest);
  assert.deepEqual((await call(buyer,'sales/'+id)).inquiries,[]);
  assert.deepEqual((await call(stranger,'sales/mine')).listings,[]);
  await call(stranger,'sales/'+id+'/withdraw',{},403);
  await call(seller,'sales/'+id+'/withdraw',{});
  await call(null,'sales/'+id+'/inquire',inquiry,404,guest);
  await call(seller,'sales/publish',listing,409);
  assert.equal((await call(seller,'sales/mine')).listings.find(row=>row.id===id).active,0);
  assert.equal((await call(null,'sales',undefined,200,guest)).listings.length,1);
});

test('legacy claim requires guest cookie + confirmation, preserves old IDs and records, cannot be repeated by another account',async t=>{
  const {sql,seed,call,install}=fixture(t);
  const guest=randomUUID();
  seed('guestlisting',guest);
  seed('existing','account:'+seller.id);
  sql.prepare("INSERT INTO shared_rounds VALUES(?,'key')").run(guest);
  sql.prepare('INSERT INTO subscriptions VALUES(?)').run(guest);
  install();
  assert.equal((await call(null,'sales/guestlisting',undefined,200,guest)).inquiries.length,1);
  await call(null,'sales/publish',{...listing,listing_id:'guestlisting'},401,guest);
  const form={projects:[],claim_sales:true};
  await call(seller,'claim-account',form,403);
  await call(seller,'claim-account',{projects:[]},409,guest);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM account_claims').get().n,0);
  await call(seller,'claim-account',form,200,guest);
  await call(seller,'claim-account',form,200,guest);
  await call(stranger,'claim-account',form,403,guest);
  await call(null,'sales/guestlisting',undefined,401,guest);
  const owned=(await call(seller,'sales/mine')).listings;
  assert.equal(owned.length,2);
  assert.ok(owned.every(row=>row.inquiry_count===1));
  assert.equal(sql.prepare('SELECT owner FROM shared_rounds').get().owner,'account:'+seller.id);
  assert.equal(sql.prepare('SELECT investor FROM subscriptions').get().investor,'account:'+seller.id);
  assert.equal(sql.prepare("SELECT workspace_key FROM sale_pages WHERE id='guestlisting'").get().workspace_key,'legacy:guestlisting');
  assert.equal((await call(seller,'sales/guestlisting')).inquiries[0].message,'Original inquiry');
});

test('collisions roll back sale and round merge, prior account links retain original permissions',async t=>{
  const {sql,seed,call,install}=fixture(t);
  const guest=randomUUID(), old=randomUUID();
  seed('collision',guest);
  seed('other','account:'+seller.id,'legacy:collision');
  seed('historical',old);
  sql.prepare("INSERT INTO account_claims(guest,account,drafts) VALUES(?,?,'[]')").run(old,'account:'+seller.id);
  install();
  await call(seller,'claim-account',{projects:[],claim_sales:true},409,guest);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM account_claims WHERE guest=?').get(guest).n,0);
  assert.equal(sql.prepare("SELECT owner FROM sale_pages WHERE id='collision'").get().owner,guest);
  assert.equal((await call(seller,'sales/historical')).inquiries.length,1);
  assert.equal((await call(stranger,'sales/historical')).inquiries.length,0);
  await call(null,'sales/historical',undefined,401,old);
  await call(seller,'sales/historical/withdraw',{});
  await call(buyer,'sales/historical',undefined,404);
});

test('private intros require actual account email, explicit mutual consent, fresh terms, and revoke on edit',async t=>{
  const {sql,seed,call,install}=fixture(t);
  seed('no-account',randomUUID());
  install();
  const {id}=await call(seller,'sales/publish',listing);
  const anonymous={...buyer,email:'Loka account · 12345678'};
  await call(anonymous,'briefs',brief,403);
  await call({...buyer,email:null},'briefs',brief,403);
  await call({id:'',email:buyer.email},'briefs',brief,401);
  await call(null,'briefs',brief,401,randomUUID());
  await call(buyer,'briefs',{...brief,email:stranger.email},400);
  const bid=(await call(buyer,'briefs',brief)).id;
  const matches=(await call(buyer,'briefs/mine')).matches;
  assert.deepEqual(matches.map(row=>row.listing_id),[id]);
  const req={listing_id:id,consent:true,asking:listing.asking,mrr:listing.mrr};
  await call(buyer,'briefs/'+bid+'/request',{...req,asking:1},409);
  await call(stranger,'briefs/'+bid+'/request',req,404);
  const iid=(await call(buyer,'briefs/'+bid+'/request',req)).id;
  const pending=(await call(seller,'introductions/mine')).introductions[0];
  for(const field of ['buyer_email','text','max_price','buyer','owner'])assert.ok(!(field in pending));
  const accept={email:seller.email,consent:true};
  await call({...seller,email:null},'introductions/'+iid+'/accept',accept,403);
  await call(stranger,'introductions/'+iid+'/accept',accept,404);
  await call(seller,'introductions/'+iid+'/accept',accept);
  assert.equal((await call(seller,'introductions/mine')).introductions[0].buyer_email,buyer.email);
  assert.equal((await call(buyer,'briefs/mine')).matches[0].seller_email,seller.email);
  await call(anonymous,'briefs/mine',undefined,403);
  await call(seller,'sales/publish',{...listing,listing_id:id,description:'Changed details'});
  assert.equal((await call(buyer,'briefs/mine')).matches[0].status,'cancelled');
  assert.ok(!('buyer_email' in (await call(seller,'introductions/mine')).introductions[0]));
  assert.equal(sql.prepare('SELECT seller_email FROM acquisition_introductions').get().seller_email,null);
  await call(anonymous,'briefs/'+bid+'/withdraw',{});
});

test('free private reviews have no public answer write path or contact exposure',async t=>{
  const {sql,call,install}=fixture(t);
  install();
  await call(null,'reviews',review,401,randomUUID());
  await call(buyer,'reviews',{...review,url:'https://example.org/listing?token=test'},400);
  const {id}=await call(buyer,'reviews',review);
  assert.equal((await call(buyer,'reviews',review)).id,id);
  await call(buyer,'reviews/'+id+'/answer',{answer:'unauthorized'},404);
  assert.deepEqual((await call(stranger,'reviews/mine')).reviews,[]);
  const row=(await call(buyer,'reviews/mine')).reviews[0];
  assert.equal(row.status,'submitted');
  assert.ok(!('owner' in row) && !('source' in row));
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM listing_reviews').get().n,1);
});
