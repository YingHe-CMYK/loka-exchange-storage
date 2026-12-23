import test from 'node:test';
import assert from 'node:assert/strict';
import {twinResearch} from '../deploy/pages/twin-research.mjs';

const twin = 'https://lokachat-twin-demo.advaita-3828.chatgpt.site';
const project = {domain:'example.com', name:'Example', mrr:250, growth:0, privateNotes:'hidden'};
function lookup(id='example.com', data={project}, origin=twin) {
  const url = 'https://exchange.test/api/twin-research/'+id;
  const req = new Request(url,{headers:{Origin:origin,Cookie:'private'}});
  return twinResearch(req,{EXCHANGE:{fetch(upstream) {
    assert.equal(upstream.headers.get('Cookie'),null);
    assert.equal(new URL(upstream.url).search,'');
    return Response.json(data);
  }}},new Set([twin]));
}
test('returns disclosed observations only, preserving zero and unknown values', async()=>{
  const response = await lookup('example.com?token=x',{project,history:[
    {period:'2025-07',source:'https://example.com/disclosures',amount:250,basis:'Founder-reported MRR',email:'hidden'}
  ],operating:[],valuation:{calculation:'hidden'}});
  assert.equal(response.headers.get('Access-Control-Allow-Origin'),twin);
  const body = await response.json();
  assert.equal(body.project.growth,0);
  assert.equal(body.project.growth_period,null);
  assert.equal(body.history[0].amount,250);
  assert.deepEqual(body.operating,[]);
  assert.doesNotMatch(JSON.stringify(body),/hidden/);
});
test('does not answer for another company or allow arbitrary origins',async()=>{
  assert.equal((await lookup('invalid')).status,400);
  assert.equal((await lookup('another.com')).status,404);
  assert.equal((await lookup('example.com',{project},'https://other.test')).headers.get('Access-Control-Allow-Origin'),null);
});
