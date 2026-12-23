import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {Miniflare}=createRequire(require.resolve('wrangler/package.json'))('miniflare');

test('Pages proxy verifies the origin, filters private fields and keeps credentials out of the service',async t=>{
  const origin='https://exchange.loka.cash';
  const endpoint=origin+'/api/match-push';
  let forwarded=[];
  const m=new Miniflare({modules:true,host:'127.0.0.1',port:0,compatibilityDate:'2026-05-01',
    script:readFileSync(new URL('../deploy/pages/public/_worker.js',import.meta.url),'utf8'),
    serviceBindings:{ALERTS:async r=>{
      assert(!r.headers.has('Cookie'));assert(!r.headers.has('Authorization'));
      forwarded.push([r.method,await r.text()]);return Response.json({ok:true});
    }}});
  t.after(()=>m.dispose());
  const send=(method,source=origin,url=endpoint)=>m.dispatchFetch(url,{method,headers:{
    Origin:source,'Content-Type':'application/json',Cookie:'private=1',Authorization:'private'
  },body:method==='GET'?undefined:JSON.stringify({token:'token',criteria:{topic:'AI4Life',region:'Delaware',limit:3,months:2},raw:'private chat',zh:true})});
  assert.equal((await send('POST','https://example.org')).status,403);
  assert.equal((await send('GET',origin,endpoint+'?public=1')).status,404);
  assert.equal(forwarded.length,0);
  for(const method of ['GET','POST','DELETE'])assert.equal((await send(method)).status,200);
  assert.deepEqual(JSON.parse(forwarded[1][1]),{token:'token',criteria:{topic:'AI4Life',region:'Delaware'},zh:true});
  assert.deepEqual(JSON.parse(forwarded[2][1]),{token:'token'});
});
