import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture} from '../offline.mjs';
import {operate} from './operations.mjs';

const schema = readFileSync(new URL('./schema.sql', import.meta.url),'utf8');
const research = {id:'staff-research',role:'research'};
const finance = {id:'staff-finance',role:'finance'};
const answer = {confirm:true,id:'review1',answer:'Public records do not identify recurring charges.',
  evidence_url:'https://example.org/report'};
const quote = {confirm:true,id:'order1',price_cents:11709,authority_ref:'AUTH-01',materials_ref:'FILES-01',
  period_start:'2023-11',expires_on:'2099-01-01'};
const pay = {confirm:true,id:'order1',receipt_ref:'RECEIPT-01',received_cents:11709};
const months = ['2023-11','2023-12','2024-01'].map(month => ({
  month,subscription:12345,one_time:1201,refund:210,fee:102,received:13233,
}));

async function setup(t, install=true) {
  const f = await fixture();
  t.after(async () => { await f.dispose(); assert.deepEqual(f.egress,[]); });
  const db = f.db;
  if (install) await db.prepare(schema).run();
  const call = (action,input={},op=research) => operate(db,op,action,input);
  const sql = (text,...args) => db.prepare(text).bind(...args);
  const review = n => sql(`INSERT INTO listing_reviews(id,owner,url,question,source)
     VALUES(?,'account:private@secret.test',?,'Do these payouts match?','research')`,
     'review'+n, 'https://example.org/company'+n).run();
  const order = n => sql('INSERT INTO review_orders(id,review_id) VALUES(?,?)','order'+n,'review'+n).run();
  const accept = (id='order1') => sql(`UPDATE review_orders SET status='accepted',
    accepted_at=CURRENT_TIMESTAMP WHERE id=?`,id).run();
  const approve = (id='order1') => sql(`UPDATE review_orders SET status='approved',
    approved_at=CURRENT_TIMESTAMP WHERE id=?`,id).run();
  await review(1);
  return {db,call,sql,review,order,accept,approve};
}

test('research and finance operate on one D1 order without exposing private evidence', async t=>{
  const {call,sql,order,accept,approve} = await setup(t);
  assert.deepEqual(await call('queue',{},finance),{orders:[]});
  assert.equal((await call('queue')).reviews[0].status,'submitted');
  assert.deepEqual(await call('answer',answer),{ok:true,id:answer.id,status:'reviewed'});
  await assert.rejects(call('answer', answer), {status:409});
  await order(1);
  await call('quote',quote);
  await assert.rejects(call('deliver',{confirm:true,id:quote.id,months}), {status:409});
  await accept();
  await call('deliver',{confirm:true,id:quote.id,months});
  assert.deepEqual((await call('queue')).orders[0].report,{months});
  await assert.rejects(call('pay',pay,finance), {status:409});
  await approve();
  const queue = status => ({orders:[{id:quote.id,status,price_cents:11709}]});
  assert.deepEqual(await call('queue',{},finance),queue('approved'));
  await assert.rejects(call('pay',{...pay,received_cents:11000},finance), {status:409});
  await call('pay',pay,finance);
  assert.deepEqual(await call('queue',{},finance),queue('paid'));
  const researchQueue = await call('queue');
  assert.doesNotMatch(JSON.stringify(researchQueue),/private@|AUTH-01|FILES-01|RECEIPT-01|receipt_ref|owner/);
  const audit = await sql('SELECT action,role,operator_id,status,target_id FROM staff_operation_audit ORDER BY id').all();
  assert.deepEqual(audit.results.filter(r=>r.target_id).map(r=>r.action),['answer','quote','deliver','pay']);
  assert.equal(audit.results.find(r=>r.action==='pay').operator_id,finance.id);
  assert.doesNotMatch(JSON.stringify(audit),/public records|AUTH-01|FILES-01|RECEIPT-01/i);
});

test('roles and allowlisted fields are checked before any D1 access', async()=>{
  for (const [op,action] of [[null,'queue'],[{id:'a@private.org',role:'research'},'queue'],
    [{id:'root',role:'admin'},'queue'],[{...research,extra:true},'queue'],[finance,'deliver'],
    [finance,'quote'],[finance,'answer'],[finance,'revoke'],[research,'pay'],[research,'accept'],
    [research,'approve'],[research,'toString']]) {
    await assert.rejects(operate(null,op,action,{}), {status:403});
  }
  for (const [action,body] of [['queue',null],['queue',[]],['queue',{role:'finance'}],
    ['answer',{...answer,confirm:1}],['answer',{...answer,answer:' '}],
    ['answer',{...answer,answer:'Ask jane@example.org.'}],['answer',{...answer,answer:'token=example'}],
    ['answer',{...answer,operator:finance}],['revoke',{id:quote.id,stage:'revoked',confirm:true}],
    ...['https://a.org/file?key=secret','https://example.org/token/demo','https://localhost/',
        'https://127.0.0.1/private','https://a@b.org','https://example.org/a%40private.org',
        'https://host.local','http://example.org'].map(evidence_url=>['answer',{...answer,evidence_url}])]) {
    await assert.rejects(operate(null,research,action,body),{status:400});
  }
  for (const change of [{receipt_ref:''},{receipt_ref:' abc'},{receipt_ref:'https://private.org'},
    {received_cents:0},{received_cents:1.1},{received_cents:'4'},{received_cents:true},{received_cents:1e12+1}]) {
    await assert.rejects(operate(null,finance,'pay',{...pay,...change}),{status:400});
  }
});

test('redaction and manual-order validation keep unrelated MRR, private fields and incomplete statements out', async t=>{
  const {call,sql,order,accept} = await setup(t);
  await sql("UPDATE listing_reviews SET question='Talk to buyer@restricted.test' WHERE id='review1'").run();
  const visible = await call('queue');
  assert.equal(visible.reviews[0].question,'[redacted]');
  assert.doesNotMatch(JSON.stringify(visible),/restricted|secret|@/);
  await call('answer',answer);
  await order(1);
  for (const edit of [{authority_ref:''},{materials_ref:'files@example.org'},{price_cents:0},
    {price_cents:-1},{price_cents:1.1},{price_cents:1e12+1},{price_cents:'100'},
    {period_start:'2023-13'},{expires_on:'2027-02-29'},{authority_ref:'ref.xyz'}]) {
    await assert.rejects(call('quote',{...quote,...edit}), {status:400});
  }
  await assert.rejects(call('quote',{...quote,expires_on:'2020-01-01'}), {status:409});
  await assert.rejects(call('quote',{...quote,period_start:'2098-01'}), {status:409});
  await assert.rejects(call('quote',{...quote,seller_ref:'wrong'}), {status:409});
  await call('quote',quote);
  await accept();
  const deliver = months => call('deliver',{id:quote.id,confirm:true,months});
  for (const edit of [{mrr:0},{subscription:-1},{refund:0.01},{fee:'100'},{one_time:null},
    {received:1e12+1},{comment:'private'}, {month:'2023-10'}]) {
    await assert.rejects(deliver([{...months[0],...edit},...months.slice(1)]), {status:400});
  }
  await assert.rejects(deliver(months.slice(0,2)),{status:400});
  await deliver([{...months[0],received:-1},...months.slice(1)]);
  assert.equal((await call('queue')).orders[0].report.months[0].received,-1);
});

async function linked(t) {
  const setupResult = await setup(t);
  const {call,sql,order} = setupResult;
  await call('answer',answer);
  await order(1);
  await sql(`INSERT INTO sale_pages(id,owner,workspace_key,name,sector,description,mrr,asking,margin)
    VALUES('listing','account:seller','test','Sample','SaaS','Test',900,10000,20)`).run();
  await sql(`INSERT INTO acquisition_briefs(id,owner,kind,text,sector,max_price,min_mrr,email)
    VALUES('brief','account:private@secret.test','business','SaaS','SaaS',11000,100,'buyer@restricted.test')`).run();
  await sql(`INSERT INTO acquisition_introductions(id,brief_id,listing_id,asking,mrr,status,seller_email)
    VALUES('intro','brief','listing',10000,900,'accepted','seller@restricted.test')`).run();
  const link = await sql(`INSERT INTO seller_disclosures(id,intro_id,order_id,review_id,period_start,period_end,expires_on)
    VALUES('disclosure1','intro','order1','review1',strftime('%Y-%m','now','start of month','-3 months'),
    strftime('%Y-%m','now','start of month','-1 month'),date('now','+29 days'))
    RETURNING id,period_start,period_end,expires_on`).first();
  const d = new Date(link.period_start+'-01T00:00:00Z');
  const data = months.map((item,i)=>{
    const month=d.toISOString().slice(0,7);
    d.setUTCMonth(d.getUTCMonth()+1);
    return {...item,month,...(i===2?{mrr:0}:i===0?{mrr:95433}:{})};
  });
  const terms = {...quote,period_start:link.period_start,expires_on:link.expires_on,seller_ref:link.id};
  const share = (statement={months:data}) => sql(`UPDATE seller_disclosures SET status='shared',
    statement=?,shared_at=CURRENT_TIMESTAMP WHERE id='disclosure1'`,JSON.stringify(statement)).run();
  return {...setupResult,share,terms,data};
}

test('linked disclosure binds the scope and MRR by month, revocation blocks reports and cash recording', async t=>{
  const {call,sql,accept,approve,terms,data,share} = await linked(t);
  const read = async () => (await call('queue')).orders[0];
  assert.deepEqual((await read()).disclosure,{status:'unavailable'});
  await assert.rejects(call('quote',quote),{status:409});
  await share();
  const shared = await read();
  assert.equal(shared.disclosure.status,'shared');
  assert.equal(shared.disclosure.id,terms.seller_ref);
  assert.deepEqual(shared.disclosure.months,data);
  assert.equal(shared.report,null);
  await assert.rejects(call('quote',quote),{status:409});
  await assert.rejects(call('quote',{...terms,seller_ref:'wrong'}),{status:409});
  await assert.rejects(call('quote',{...terms,expires_on:'2099-01-01'}),{status:400});
  await assert.rejects(call('quote',{...terms,period_start:'2023-11'}),{status:400});
  await call('quote',terms);
  await accept();
  const deliver = {id:terms.id,confirm:true,seller_ref:terms.seller_ref,months:data};
  await assert.rejects(call('deliver',{...deliver,seller_ref:'wrong'}), {status:409});
  for (const mrr of [-1,1e12+1,0.1,null,'100',false]) {
    await assert.rejects(call('deliver',{...deliver,months:[{...data[0],mrr},...data.slice(1)]}),{status:400});
  }
  await assert.rejects(call('deliver',{...deliver,months:[data[0],{...data[1],mrr:901},data[2]]}),{status:400});
  const verified = [{...data[0],mrr:91234},data[1],{...data[2]}];
  delete verified[2].mrr;
  await call('deliver',{...deliver,months:verified});
  const delivered = await read();
  assert.deepEqual(delivered.disclosure.months,data);
  assert.deepEqual(delivered.report.months,verified);
  await approve();
  assert.deepEqual(await call('queue',{},finance),{orders:[{id:quote.id,status:'approved',price_cents:11709}]});
  await sql("UPDATE sale_pages SET active=0 WHERE id='listing'").run();
  const closed = await read();
  assert.equal(closed.status,'revoked');
  assert.equal(closed.report,null);
  assert.deepEqual(closed.disclosure,{status:'unavailable'});
  assert.doesNotMatch(JSON.stringify(closed),/95433|91234|disclosure1/);
  assert.deepEqual(await call('queue',{},finance),{orders:[]});
  await assert.rejects(call('pay',pay,finance),{status:409});
});

test('malformed seller data never reaches a staff response or a quote', async t=>{
  const {call,terms,share,data} = await linked(t);
  await share({months:data,detail:'private@restricted.test'});
  const result = await call('queue');
  assert.doesNotMatch(JSON.stringify(result),/restricted|95433|disclosure1/);
  assert.deepEqual(result.orders[0].disclosure,{status:'unavailable'});
  await assert.rejects(call('quote',terms),{status:409});
});

test('operator journal is mandatory and a failed audit rolls back the business mutation',async t=>{
  const {call,sql,db} = await setup(t,false);
  await assert.rejects(call('answer',answer),{status:503});
  assert.equal((await sql("SELECT status FROM listing_reviews WHERE id='review1'").first()).status,'submitted');
  await db.prepare(schema).run();
  await sql(`CREATE TRIGGER refuse_journal BEFORE INSERT ON staff_operation_audit
    BEGIN SELECT RAISE(ABORT,'private-error-never-echo'); END`).run();
  await assert.rejects(call('answer',answer),{status:503,message:'Private operations database unavailable.'});
  assert.equal((await sql("SELECT status FROM listing_reviews WHERE id='review1'").first()).status,'submitted');
});

test('competing receipt submissions record one payment, and revocation preserves its unique receipt', async t=>{
  const {call,sql,order,review,accept,approve} = await setup(t);
  for (const n of [1,2]) {
    if (n===2) await review(n);
    const id = 'order'+n;
    await call('answer',{...answer,id:'review'+n});
    await order(n);
    await call('quote',{...quote,id});
    await accept(id);
    await call('deliver',{id,confirm:true,months});
    await approve(id);
  }
  const results = await Promise.allSettled([call('pay',pay,finance),call('pay',pay,finance)]);
  assert.deepEqual(results.map(r=>r.status).sort(),['fulfilled','rejected']);
  assert.equal(results.find(r=>r.status==='rejected').reason.status,409);
  await assert.rejects(call('revoke',{id:pay.id,stage:'approved',confirm:true}),{status:409});
  await call('revoke',{id:pay.id,stage:'paid',confirm:true});
  await assert.rejects(call('pay',{...pay,id:'order2',receipt_ref:'receipt-01'},finance),{status:409});
  const proof = await sql("SELECT status,received_cents FROM review_orders WHERE id='order1'").first();
  assert.deepEqual(proof,{status:'revoked',received_cents:11709});
  assert.equal((await sql("SELECT count(*) AS n FROM staff_operation_audit WHERE action='pay'").first()).n,1);
  assert.equal((await sql("SELECT count(*) AS n FROM review_order_events WHERE status='paid'").first()).n,1);
});
