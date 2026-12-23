import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const {Miniflare}=createRequire(require.resolve('wrangler/package.json'))('miniflare');
const fixture=JSON.parse(readFileSync('../../web/discovery.json','utf8'));
const projects=fixture.projects;
const withoutNumerion=projects.filter(p=>p.domain!=='numerionlabs.ai');
assert.equal(withoutNumerion.length,projects.length-1);

async function device(){
  const client=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  const p256dh=Buffer.from(await crypto.subtle.exportKey('raw',client.publicKey)).toString('base64url');
  const auth=Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');
  return {
    token:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex'),
    subscription:{endpoint:'https://fcm.googleapis.com/fcm/send/offline-only',keys:{auth,p256dh}},
    criteria:{topic:'AI4Life',region:'Delaware',school:'Stanford',requireSchool:false},zh:true
  };
}

test('Private Worker: real snapshot replay, device permissions and deduplicated alerts',async t=>{
  let catalog=withoutNumerion;
  const outbound=[];
  let status=201;
  const mf=new Miniflare({
    compatibilityDate:'2026-05-01',port:0,host:'127.0.0.1',
    modules:[
      {type:'ESModule',path:'test-entry.mjs',contents:[
        'import {MatchAlerts} from "./worker.js";',
        'export {default} from "./worker.js";',
        'export class OfflineAlerts extends MatchAlerts {',
        '  async fetch(req){',
        '    if(req.method==="PATCH"){await this.alarm();return Response.json({ok:true})}',
        '    if(req.method==="HEAD")return new Response(null,{headers:{"test-alarm":String(!!await this.storage.getAlarm())}});',
        '    return super.fetch(req);',
        '  }',
        '}'
      ].join('\n')},
      {type:'ESModule',path:'worker.js',contents:readFileSync('dist/worker.js','utf8')}
    ],
    durableObjects:{WATCHES:{className:'OfflineAlerts',useSQLite:true}},
    serviceBindings:{EXCHANGE:async req=>{
      assert.equal(req.url,'https://exchange.loka.cash/api/discovery');
      assert(!req.headers.get('cookie'));
      return catalog?Response.json({projects:catalog}):new Response('',{status:500});
    }},
    // No internet traffic. All provider requests are captured in this isolate.
    outboundService:async req=>{
      outbound.push({url:req.url,method:req.method,headers:req.headers,size:(await req.arrayBuffer()).byteLength});
      return new Response(null,{status});
    }
  });
  t.after(()=>mf.dispose());
  const call=(method,body)=>mf.dispatchFetch('https://exchange.loka.cash/api/match-push',{
    method,headers:{'content-type':'application/json'},body:body&&JSON.stringify(body)
  });
  const check=async(verb,body,expected=200)=>assert.equal((await call(verb,body)).status,expected);
  const hasAlarm=async()=>(await call('HEAD')).headers.get('test-alarm')==='true';
  const key=await (await call('GET')).json();
  assert.deepEqual(Object.keys(key),['publicKey']);
  assert.equal(key.publicKey.length,87);
  assert.equal(await hasAlarm(),false);
  const input=await device();
  for(const address of ['https://example.org/blocked','https://fcm.googleapis.com.attacker.org/fcm/send/id','http://fcm.googleapis.com/fcm/send/id',
     'https://fcm.googleapis.com/not-a-push','https://fcm.googleapis.com:9443/fcm/send/id','https://localhost:8080/']) {
    await check('POST',{...input,subscription:{...input.subscription,endpoint:address}},400);
  }
  await check('POST',{...input,token:'invalid'},400);
  await check('POST',{...input,criteria:{topic:'private text'}},400);
  await check('POST',input);
  await check('POST',{...input,token:'a'.repeat(64)},409);
  const stricter=await device();
  stricter.subscription.endpoint+='-strict';
  stricter.criteria.requireSchool=true;
  await check('POST',stricter);
  assert.equal(await hasAlarm(),true);
  await check('PATCH');
  assert.equal(outbound.length,0);
  catalog=null;
  await check('PATCH',undefined,503);
  assert.equal(await hasAlarm(),true);
  catalog=[...projects].reverse();
  await check('POST',input); // re-opening must not swallow a pending alert
  await check('PATCH');
  assert.equal(outbound.length,1);
  const push=outbound[0];
  assert.equal(push.url,input.subscription.endpoint);
  assert.equal(push.method,'POST');
  assert.equal(push.headers.get('content-encoding'),'aes128gcm');
  assert(push.headers.get('authorization').endsWith('k='+key.publicKey));
  assert.equal(push.size,4096);
  catalog=withoutNumerion;
  await check('PATCH');
  catalog=projects;
  await check('PATCH');
  assert.equal(outbound.length,1);
  await check('DELETE',{token:input.token});
  await check('DELETE',{token:input.token});
  assert.equal(await hasAlarm(),true);
  await check('DELETE',{token:stricter.token});
  assert.equal(await hasAlarm(),false);
  await check('PATCH');
  assert.equal(await hasAlarm(),false);
  assert.equal(outbound.length,1);
});

