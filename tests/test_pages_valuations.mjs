import test from 'node:test';
import assert from 'node:assert/strict';
import {liveValuations} from '../deploy/pages/valuation-api.mjs';

test('the public Worker prices the current directory without forwarding investor credentials', async () => {
  const request=new Request('https://exchange.example/api/valuations', {
    headers:{Cookie:'private-session',Authorization:'private-credential'},
  });
  const project={domain:'pingo.ai',name:'Pingo',description:'Language learning',
    mrr:200_000,metric_date:'2025-07',metric_source:'https://pingo.ai/public-revenue'};
  const projects=[project];
  const exchange={async fetch(req){
    assert.equal(new URL(req.url).pathname,'/api/discovery');
    assert.equal(req.headers.get('Cookie'),null);
    assert.equal(req.headers.get('Authorization'),null);
    return Response.json({projects});
  }};
  const first=await (await liveValuations(request,exchange,{})).json();
  assert.equal(first.valuations[0].amount,1_872_000);
  project.mrr*=2;
  projects.push({domain:'new-company.example',name:'New company',description:'Developer software'});
  const next=await (await liveValuations(request,exchange,{})).json();
  assert.equal(next.valuations.length,2);
  assert.equal(next.valuations[0].amount,2*first.valuations[0].amount);
  assert.equal(next.valuations[1].basis,'market-reference');
  assert.ok(next.valuations[1].amount>0);
  const allowed=['domain','amount','currency','basis','asOf','observedAt','referenceLabel','openAllocation'];
  assert.ok(next.valuations.every(row=>Object.keys(row).every(key=>allowed.includes(key))));
});

test('an unavailable directory is not presented as an empty valuation leaderboard', async () => {
  const req=new Request('https://exchange.example/api/valuations');
  const failed=await liveValuations(req,{fetch:()=>new Response(null,{status:503})},{});
  assert.equal(failed.status,503);
});
