import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {evaluateMarketValuation} from '../private/market-valuation.mjs';

const start='2024-01-01',end='2024-12-31',publishedOn='2025-01-15';
const base={start,end,publishedOn,source:'https://example.org/test-financials'};
const financials={...base,currency:'USD',unit:'dollars',revenue:100,directCosts:40,includesModelCosts:true,includesDeliveryLabor:true};
const growth={...base,kind:'revenueGrowthYoY',unit:'percent',value:25};
const renewal={...base,kind:'nrr',unit:'percent',value:105};
function transaction(id,multiple,extra={}){
  return {id:'test-'+id,name:'Test '+id,targetDomain:id+'.example',source:'https://example.org/test-deal/'+id,
    publishedOn:'2025-02-20',closedOn:'2025-02-18',businessType:'test subscription model',
    armLength:true,transactionType:'controlAcquisition',status:'closed',enterpriseValue:multiple*60,basis:'enterpriseValue',unit:'dollars',currency:'USD',
    financials:{...financials},metrics:[{...growth},{...renewal}],...extra};
}
function subject(){
  return {project:{domain:'subject.example'},valuationEvidence:{asOf:'2025-03-20',businessType:'test subscription model',financials:{...financials},metrics:[{...growth},{...renewal}]},
    comparables:[transaction('a',2),transaction('b',4),transaction('c',8)]};
}
test('three independent gross profit multiples yield observed range with linked evidence, including even median',()=>{
  const d=subject();let r=evaluateMarketValuation(d);
  assert.deepEqual([r.low,r.base,r.high],[120,240,480]);
  assert.deepEqual(r.multiples,{low:2,base:4,high:8});
  assert.equal(r.matched.length,3);
  assert.equal(r.margin.value,60);
  assert.equal(r.matched[0].matchedMetrics.length,2);
  assert.ok(r.sources.find(s=>s.url.endsWith('/b')));
  d.comparables.push(transaction('d',6));r=evaluateMarketValuation(d);
  assert.equal(r.base,300);
  d.valuationEvidence.financials.directCosts=45;
  assert.equal(evaluateMarketValuation(d).base,275);
});
test('changing growth, then changing renewal changes which transaction cohort qualifies',()=>{
  const d=subject();
  for(const [i,m] of [10,12,14].entries())d.comparables.push(transaction('fast'+i,m,{metrics:[{...growth,value:90},{...renewal}]}));
  assert.equal(evaluateMarketValuation(d).base,240);
  d.valuationEvidence.metrics[0].value=85;
  assert.equal(evaluateMarketValuation(d).base,720);
  d.valuationEvidence.metrics[1].value=145;
  assert.equal(evaluateMarketValuation(d).base,null);
  assert.equal(evaluateMarketValuation(d).matched.length,0);
});
test('no price from insufficient, duplicate, stale, mismatched or uncompleted evidence',()=>{
  const cases=[
    d=>d.comparables.pop(),
    d=>{d.comparables[2].id=d.comparables[0].id},
    d=>{d.comparables[0].dealGroup=d.comparables[2].id},
    d=>{d.comparables[0].targetDomain=d.comparables[2].targetDomain},
    d=>{d.comparables[0].targetDomain='WWW.SUBJECT.EXAMPLE.'},
    d=>{d.comparables[0].armLength=false},
    d=>{d.comparables[0].status='announced'},
    d=>{d.comparables[0].transactionType='minorityFunding'},
    d=>{d.comparables[0].basis='equityValue'},
    d=>{d.comparables[0].currency='EUR'},
    d=>{d.comparables[0].financials.unit='thousands'},
    d=>{d.comparables[0].financials.revenue=1000},
    d=>{d.comparables[0].financials.directCosts=80},
    d=>{d.comparables[0].financials.includesDeliveryLabor=false},
    d=>{d.comparables[0].businessType='unrelated model'},
    d=>{d.comparables[0].source=''},
    d=>{d.comparables[0].publishedOn='2025-05-01'},
    d=>{d.comparables[0].closedOn='2025-01-01'},
    d=>{d.comparables[0].closedOn='2020-02-18'},
    d=>{d.valuationEvidence.financials.publishedOn='2025-03-21'},
    d=>{d.valuationEvidence.financials.directCosts=140},
    d=>{d.valuationEvidence.financials.start='2024-05-01'},
    d=>{d.valuationEvidence.financials.source='javascript:fake'},
    d=>{d.valuationEvidence.asOf='2025-11-01'},
    d=>{d.valuationEvidence.metrics=[{...growth,end:'2024-10-31',start:'2023-11-01'}]},
    d=>{d.valuationEvidence.metrics=[{...growth,unit:'decimal'}]},
    d=>{d.valuationEvidence.metrics=[{...growth,kind:'growth30days'},{...renewal,kind:'customerRenewal'}];d.comparables.forEach(t=>t.metrics=[{...renewal}]);}
  ];
  for(const edit of cases){
    const d=subject();edit(d);
    const r=evaluateMarketValuation(d);
    assert.equal(r.base,null,edit.toString());
    assert.ok(r.gaps.length,edit.toString());
  }
});
test('one comparable annual growth metric can be enough; an absent annual cohort is never backfilled with monthly values',()=>{
  const d=subject();d.valuationEvidence.metrics=[growth];
  assert.equal(evaluateMarketValuation(d).base,240);
  const m={month:'2025-02',published:'2025-03-07T00:00:00Z',source:base.source,total:20,amount:15};
  d.operating=[{...m,kind:'renewal'},{...m,kind:'margin'}];d.valuationEvidence.metrics=[];
  const r=evaluateMarketValuation(d);
  assert.equal(r.renewal.value,75);assert.equal(r.renewal.kind,'monthlyRenewal');assert.equal(r.base,null);
  d.valuationEvidence.financials=undefined;
  assert.equal(evaluateMarketValuation(d).margin.value,25);
});
test('each sourced Exchange MRR receives a dated industry estimate; no company is assigned a fictitious deal',async()=>{
  const dir=new URL('../private/details/',import.meta.url);
  const bases = {
    'gojiberry.ai':1975680, 'kolbo.ai':1416960, 'larkagents.com':812592, 'localrank.so':565565,
    'moltsets.com':4569061, 'patientdesk.ai':2361600, 'pingo.ai':1872000, 'rezora.io':1086336,
    'screenpipe.com':2062800, 'sembly.ai':3891888, 'sutrix.ai':944640, 'typingmind.com':408240, 'userscom.com':5171
  };
  const seen=new Set();
  for(const filename of (await readdir(dir)).filter(n=>n.endsWith('.json'))){
    const d=JSON.parse(await readFile(new URL(filename,dir),'utf8'));
    if(!Object.hasOwn(bases,d.project.domain))continue;
    d.valuationEvidence={...d.valuationEvidence,asOf:'2026-12-09'};
    const r=evaluateMarketValuation(d), info=r.sector;
    assert.equal(r.mode,'sector',filename);
    assert.equal(r.base,bases[d.project.domain],filename);
    assert.deepEqual(r.matched,[]);
    assert.ok(r.gaps.length);
    assert.ok(r.low<r.base&&r.base<r.high);
    assert.equal(info.revenue,d.project.mrr*12);
    assert.equal(info.revenueSource,d.project.metric_source);
    assert.equal(info.revenueDate,d.project.metric_date);
    assert.ok(info.sourceDate && info.reason && info.sample && info.statistic);
    assert.ok(r.sources.some(row=>row.url===info.source));
    if(d.project.domain==='pingo.ai'){
      assert.deepEqual([r.low,r.high],[780000,2964000]);
      assert.equal(info.rawMultiple,1.3);
      assert.deepEqual(info.retained,{low:0.25,base:0.60,high:0.95});
      assert.ok(info.ageMonths>12);
    }
    seen.add(d.project.domain);
  }
  assert.equal(seen.size,13);
});
test('broad software benchmark is available only with eligible dated USD monthly recurring revenue',()=>{
  const p={domain:'new-company.example',category:'Enterprise software',description:'',mrr:1000,
    metric_source:'https://example.org/company-disclosure',metric_date:'2026-12-03',metric_currency:'USD'};
  const assess=(overrides={},asOf='2026-12-09')=>evaluateMarketValuation({project:{...p,...overrides},valuationEvidence:{asOf}});
  const r=assess();
  assert.equal(r.mode,'sector');
  assert.equal(r.sector.fallback,true);
  assert.equal(r.sector.rawMultiple,4.92);
  assert.deepEqual(r.sector.retained,{low:0.35,base:0.60,high:0.85});
  assert.equal(r.base,35424);
  for (const change of [{mrr:NaN},{mrr:0},{mrr:-1},{mrr:Number.MAX_VALUE},
    {metric_currency:'EUR'},{currency:'JPY'},{metric_date:'2026-13'},{metric_date:'2026-12-15'},
    {metric_source:''},{metric_source:'javascript:void(0)'},{category:'Freight shipping'},{domain:''}]){
    assert.equal(assess(change).mode,'unavailable',JSON.stringify(change));
  }
  assert.equal(assess({},'2026-12-08').mode,'unavailable');
  assert.equal(assess({domain:'WWW.PINGO.AI.',metric_date:'2025-07'}).sector.rawMultiple,1.3);
});
test('eligible completed transactions take precedence over the public-sector model',()=>{
  const d=subject();
  Object.assign(d.project,{domain:'pingo.ai',metric_date:'2025-03-01',metric_source:base.source,mrr:1234});
  const r=evaluateMarketValuation(d);
  assert.equal(r.mode,'acquisition');
  assert.equal(r.sector,null);
  assert.deepEqual([r.low,r.base,r.high],[120,240,480]);
});
test('rolling 30-day NRR appears with a date and source but cannot satisfy an annual matching gate',()=>{
  const d=subject();d.valuationEvidence.metrics=[];
  const m={kind:'nrr30d',value:105.2,unit:'percent',source:base.source,start:'2025-01-31',end:'2025-03-01',publishedOn:'2025-03-01',observedOn:'2025-03-12'};
  d.valuationEvidence.contextMetrics=[m];
  const r=evaluateMarketValuation(d);
  assert.equal(r.renewal.value,105.2);assert.equal(r.renewal.kind,'nrr30d');assert.equal(r.renewal.source,base.source);assert.equal(r.base,null);
  d.valuationEvidence.contextMetrics=[{...m,start:'2025-02-01'}];assert.equal(evaluateMarketValuation(d).renewal,null);
  d.valuationEvidence.contextMetrics=[{...m,observedOn:'2025-03-21'}];assert.equal(evaluateMarketValuation(d).renewal,null);
});
