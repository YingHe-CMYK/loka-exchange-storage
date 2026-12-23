import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';

const owner='owner@example.test', other='different@example.test';
const draft={url:'https://example.com/companies/acme',question:'Is this MRR or monthly revenue?',source:'research',consent:true};
async function isolated(t) {
  const dir=mkdtempSync(join(tmpdir(),'loka-review-'));
  const filename=join(dir,'market.sqlite');
  const proc=spawn(process.execPath,[fileURLToPath(new URL('../engine/bridge.mjs',import.meta.url))],
    {env:{LOKA_MARKET_DB:filename},stdio:['pipe','pipe','inherit']});
  const closed=once(proc,'close');
  const lines=createInterface({input:proc.stdout})[Symbol.asyncIterator]();
  let db;
  t.after(async()=>{db?.close();proc.stdin.end();await closed;rmSync(dir,{recursive:true,force:true})});
  const call=async(email,path,data,status=200)=>{
    const origin='http://localhost';
    proc.stdin.write(JSON.stringify({method:data===undefined?'GET':'POST',url:origin+'/api/rounds/'+path,
      email,headers:{origin,cookie:'__Host-loka_session='+crypto.randomUUID()},body:JSON.stringify(data)})+'\n');
    const res=JSON.parse((await lines.next()).value);
    const result=JSON.parse(Buffer.from(res.body,'base64').toString());
    assert.equal(res.status,status,path+' '+JSON.stringify(result));
    return result;
  };
  await call(owner,'account');
  db=new DatabaseSync(filename);
  return {call,db};
}

test('account, consent, channel, length and public link are enforced before storage',async t=>{
  const {call,db}=await isolated(t);
  await call(null,'reviews',draft,401);
  await call(null,'reviews/mine',undefined,401);
  for (const change of [{consent:1},{consent:false},{owner:other},{source:'paid'},{source:null},
    {question:' '},{question:'a'.repeat(481)},{question:'API_KEY=anything'},{question:'https://example.com/a?token=secret'}])
    await call(owner,'reviews',{...draft,...change},400);
  for (const url of [
    'http://example.com/a','file:///not-public','https://localhost/x','https://foo.localhost/',
    'https://internal','https://dev.local/','https://host.internal','https://lan.home.arpa/',
    'https://127.0.0.1','https://[::1]/','https://127.1','https://0x7f000001','https://2130706433/',
    'https://example.com:8443/a','https://pass@example.com','https://user:pwd@example.com/',
    'https://@example.com','https://example.com\\path','https://example.com/#','https://example.com/?',
    'https://example.com/a?auth=abc','https://example.com/#token','https://example.com/a%3Fsecret',
    'https://example.com/token/not-public','https://example.com/access_token=sensitive',
    'https://example.com/%00','https://example.com/%zz','https://example.com/'+'z'.repeat(2048),
  ]) await call(owner,'reviews',{...draft,url},400);
  assert.equal(db.prepare('SELECT count(*) AS n FROM local_listing_reviews').get().n,0);
  for (const source of ['direct','x','community','research'])
    await call(owner,'reviews',{...draft,source,url:draft.url+'/'+source,question:'a'.repeat(480)});
  assert.equal((await call(owner,'reviews/mine')).reviews.length,4);
});

test('a private submission is deduplicated by account and only an internal review can supply results',async t=>{
  const {call,db}=await isolated(t);
  const {id}=await call(owner,'reviews',draft);
  assert.deepEqual(await call(owner,'reviews',{...draft,url:'HTTPS://EXAMPLE.COM:443/companies/acme/',
    question:'Second question',source:'x'}),{id});
  assert.deepEqual((await call(other,'reviews/mine')).reviews,[]);
  assert.notEqual((await call(other,'reviews',draft)).id,id);
  const [row]=(await call(owner,'reviews/mine')).reviews;
  assert.deepEqual(Object.keys(row).sort(),['answer','created_at','evidence_url','id','question','status','url']);
  assert.deepEqual([row.id,row.url,row.question,row.status,row.answer,row.evidence_url],
    [id,draft.url,draft.question,'submitted',null,null]);
  assert.equal(db.prepare('SELECT source FROM local_listing_reviews WHERE id=?').get(id).source,'research');
  const answer='The published figure is monthly sales.', evidence='https://example.com/disclosure';
  const forged={status:'reviewed',answer,evidence_url:evidence};
  await call(owner,'reviews',{...draft,...forged},400);
  await call(owner,'reviews/'+id+'/answer',forged,404);
  await call(other,'reviews/'+id,undefined,404);
  const mark=db.prepare("UPDATE local_listing_reviews SET status='reviewed',answer=?,evidence_url=?,updated_at=CURRENT_TIMESTAMP WHERE id=?");
  assert.throws(()=>mark.run(answer,null,id));
  mark.run(answer,evidence,id);
  assert.deepEqual(await call(owner,'reviews',draft),{id});
  const result=await call(owner,'reviews/mine');
  assert.deepEqual(result.reviews,[{...row,...forged}]);
  assert.equal((await call(other,'reviews/mine')).reviews[0].status,'submitted');
});
