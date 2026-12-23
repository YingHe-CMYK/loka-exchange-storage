import test from 'node:test';
import assert from 'node:assert/strict';
import {twinContact} from '../deploy/pages/twin-contact.mjs';
import {readFileSync} from 'node:fs';

const origin = 'https://lokachat-twin-demo.advaita-3828.chatgpt.site';
const allowed = new Set([origin]);
const records = JSON.parse(readFileSync(new URL('../web/company-contacts.json',import.meta.url)));
function lookup(domain, {originHeader=origin, status=200, method='GET'}={}) {
  const req = new Request('https://exchange.example/api/twin-contact/'+domain,{
    method,headers:{Origin:originHeader, Cookie:'private', Authorization:'private'},
  });
  function publicOnly(input,path) {
    assert.equal(new URL(input.url).pathname,path);
    assert.equal(input.headers.get('cookie'),null);
    assert.equal(input.headers.get('authorization'),null);
  }
  const bindings = {
    EXCHANGE:{fetch(input) {
      publicOnly(input,'/api/discovery/'+domain);
      return Response.json({project:{domain,name:'Company',privateNotes:'hidden'}},{status});
    }},
    ASSETS:{fetch(input) {
      publicOnly(input,'/company-contacts.json');
      return Response.json(records);
    }},
  };
  return twinContact(req,bindings,allowed);
}
test('Twin retrieves the published contact without receiving private fields',async()=>{
  const res=await lookup('pingo.ai');
  assert.equal(res.status,200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'),origin);
  const body=await res.json();
  assert.equal(body.contact.value,'founders@mypingoai.com');
  assert.equal(body.contact.kind,'email');
  assert.equal(body.contact.sourceUrl,records['pingo.ai'].source);
  assert.deepEqual(Object.keys(body).sort(),['contact','domain','name']);
});
test('unlisted, unresolved and contact-form-only companies have distinct outcomes',async()=>{
  assert.equal((await lookup('unknown.example',{status:404})).status,404);
  assert.equal((await (await lookup('coralflavor.com')).json()).contact,null);
  const form=await (await lookup('haanji.io')).json();
  assert.equal(form.contact,null);
  assert.equal(form.contactPage,records['haanji.io'].target);
  assert.equal((await (await lookup('anchorhead.ai')).json()).contact.kind,'linkedin');
  assert.equal((await (await lookup('id6608981449')).json()).contact.kind,'email');
});
test('only approved origins get cors headers; methods and IDs are bounded',async()=>{
  assert.equal((await lookup('pingo.ai',{originHeader:'https://another.example'})).headers.get('Access-Control-Allow-Origin'),null);
  assert.equal((await lookup('pingo.ai',{method:'POST'})).status,405);
  assert.equal((await lookup('pingo.ai',{method:'OPTIONS'})).status,204);
  assert.equal((await lookup('pingo.ai/foo')).status,400);
});
