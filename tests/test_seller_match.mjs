import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=name=>readFileSync(new URL('../web/'+name,import.meta.url),'utf8');
const directory=JSON.parse(read('discovery.json'));
const context={window:{}};
for(const file of ['project-matching.js','seller-match.js'])runInNewContext(read(file),context);
const {match,isUnit}=context.window.LokaSellerMatch;
const criteria=context.window.LokaProjects.criteria('特拉华州 AI4Life，斯坦福优先，连续两个月经营现金流达到上月的3倍，每份最高3美元');
const request={type:'offers',mode:'slice',criteria};
const standard={type:'offers',mode:'buy',sector:'AI4Life',cap:3000,mrr:500};
const business={id:'business-id',name:'Numerion Labs',active:1,sector:'AI4Life',asking:3000,mrr:500};
const point=(month,netCents)=>({month,netCents,verified:true,source:'https://example.test/statement'});
// Synthetic offer terms in this isolated test only. No production offers are created.
const series=[point('2024-12',100),point('2025-01',300),point('2025-02',900)];
const unit={id:'unit-id',name:'Numerion Labs',domain:'numerionlabs.ai',kind:'unit',active:true,
  unitPriceCents:300,availableUnits:10,authorization:true,currency:'USD',
  expiresAt:'2099-01-01T00:00:00Z',operatingCashFlow:series};
const pick=(rows,rule=request)=>match(directory,rule,rows);

test('Companies are not sellers. Only live original listings can match a business brief',()=>{
  assert.equal(pick([]).length,0);
  assert.equal(pick(directory.projects).length,0);
  assert.throws(()=>pick(null));
  assert.equal(pick([business],standard)[0],business);
  for(const delta of [{asking:3001},{asking:0},{mrr:499},{sector:'AI'},{mine:true},{active:0},{test:true},{id:'demo-1'}]){
    assert.equal(pick([{...business,...delta}],standard).length,0);
  }
  for(const criteria of [{region:'Delaware'},{requireSchool:true,school:'Stanford'},{cash:true}]){
    assert.equal(pick([business],{...standard,criteria}).length,0);
  }
  assert.equal(pick([business],{...standard,domain:'numerionlabs.ai'}).length,0);
  assert.equal(pick([{...business,domain:'numerionlabs.ai'}],{...standard,domain:'numerionlabs.ai'}).length,1);
});

test('No crossover between whole-company asks and authorized, current unit offers',()=>{
  assert.equal(pick([{...business,asking:3,domain:unit.domain,operatingCashFlow:series}]).length,0);
  assert.equal(pick([{...business,...unit}],standard).length,0);
  assert(isUnit({availableUnits:2}));
  assert(!isUnit(business));
  assert.equal(pick([unit])[0],unit);
  for(const delta of [{domain:undefined},{domain:'unknown.example'},{kind:undefined},{authorization:false},
      {authorization:'true'},{currency:'EUR'},{availableUnits:0},{availableUnits:1.5},{active:false},
      {expiresAt:'2000-01-01T00:00:00Z'},{expiresAt:'2099-02-30T00:00:00Z'},{expiresAt:null},
      {unitPriceCents:301},{unitPriceCents:0},{unitPriceCents:2.99},{unitPriceCents:undefined,asking:1}]){
    assert.equal(pick([{...unit,...delta}]).length,0,JSON.stringify(delta));
  }
});

test('Consecutive, verified net cash flow must meet every leg, without rounding or revenue substitution',()=>{
  const [a,b,c]=series;
  for(const bad of [undefined,[],[a,b],[a,b,b,c],[a,c,point('2025-03',3000)],
     [a,b,{...c,verified:false}],[a,b,{...c,source:''}],[a,b,{...c,month:'2025-13'}],
     [a,b,{...c,netCents:899}],[{...a,netCents:0},b,c],[a,{...b,netCents:-1},c]]){
    assert.equal(pick([{...unit,operatingCashFlow:bad,mrr:5000,growth:3}]).length,0);
  }
  assert.equal(pick([{...unit,operatingCashFlow:[b,a,c]}]).length,1);
  const decimal={...request,criteria:{...criteria,factor:1.1}};
  const exact=[point('2024-12',100),point('2025-01',110),point('2025-02',121)];
  assert.equal(pick([{...unit,operatingCashFlow:exact}],decimal).length,1);
});

test('Founder school is a preference unless explicitly required. A domain filter cannot drift to another firm',()=>{
  const other={...unit,id:'second-listing',domain:'tamarind.bio',name:'Tamarind Bio'};
  assert.deepEqual(Array.from(pick([unit,other]),x=>x.id),[other.id,unit.id]);
  const strict={...request,criteria:{...criteria,requireSchool:true}};
  assert.deepEqual(Array.from(pick([unit,other],strict),x=>x.id),[other.id]);
  assert.deepEqual(Array.from(pick([unit,other],{...request,domain:unit.domain}),x=>x.id),[unit.id]);
});
