import assert from 'node:assert/strict'
import {access} from './access.mjs'
const run=(method,cookie='',domain='pingo.ai',mock)=>access(new Request('https://exchange.loka.cash/api/research-claim',{method,headers:{cookie,origin:'https://exchange.loka.cash'}}),domain,mock)
const r=await run('POST'),cookie=r.headers.get('Set-Cookie').split(';')[0],{value,record}=await r.json()
const mock=async()=>Response.json({Status:0,Answer:[{name:record+'.',type:16,data:'"'+value+'"'}]})
for(const [c,d,ok] of [[cookie,'pingo.ai',true],['','pingo.ai',false],[cookie,'sembly.ai',false],[cookie.split('=')[0]+'='+value.slice(-64),'pingo.ai',false]])assert.equal((await (await run('GET',c,d,mock)).json()).verified,ok)
assert.equal((await run('GET',cookie,'pingo.ai',async()=>{throw Error()})).status,503)
