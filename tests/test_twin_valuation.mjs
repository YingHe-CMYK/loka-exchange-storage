import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {prepareValuation,confirmValuation} from '../web/twin-valuation.js';

const detail = JSON.parse(await readFile(new URL('../private/details/pingo.ai.json',import.meta.url),'utf8'));

test('Pingo opens with linked historic facts, gaps, and assumptions only', () => {
  const brief = prepareValuation(detail);
  assert.equal(brief.mrr,200000);
  assert.equal(brief.runRate,2400000);
  assert.equal(brief.date,'2025-07');
  assert.equal(brief.source,detail.project.metric_source);
  assert.equal(brief.low,undefined);
  assert.match(brief.questions.join(' '),/续费/);
  assert.match(brief.questions.join(' '),/自由现金流/);
});

test('confirmed FCFF and discounted scenario arithmetic, source and report snapshot', () => {
  const brief=prepareValuation(detail);
  const result=confirmValuation(brief,brief.assumptions);
  assert.deepEqual([result.low,result.base,result.high],[1600000,2400000,3200000]);
  assert.deepEqual(result.scenarios.map(s=>s.annualCashFlow),[240000,360000,480000]);
  brief.assumptions.margins[0]=2;
  assert.equal(result.assumptions.margins[0],10);
  const adjusted=confirmValuation(brief,{margins:[0,5,10],discount:20});
  assert.deepEqual([adjusted.low,adjusted.base,adjusted.high],[0,600000,1200000]);
});

test('missing provenance, missing disclosures, and invalid assumptions cannot yield a price', () => {
  for(const patch of [{mrr:null},{mrr:0},{metric_date:''},{metric_source:'javascript:void(0)'}]){
    const brief=prepareValuation({...detail,history:[],project:{...detail.project,...patch}});
    assert.equal(brief.eligible,false);
    assert.throws(()=>confirmValuation(brief,brief.assumptions));
  }
  const complete=prepareValuation(detail);
  for(const a of [{discount:0,margins:[10,15,20]},{discount:15,margins:[10,9,20]},{discount:15,margins:[-5,15,20]}]){
    assert.throws(()=>confirmValuation(complete,a));
  }
});

test('attributable operating ratios retain their separate dates and sources', () => {
  const operating=[
    {kind:'margin',month:'2026-10',total:100,amount:70,source:'https://example.org/oct'},
    {kind:'renewal',month:'2026-08',total:80,amount:60,source:'https://example.org/aug'},
    {kind:'renewal',month:'2026-11',total:0,amount:3,source:'https://example.org/invalid'}
  ];
  const brief=prepareValuation({...detail,operating});
  assert.equal(brief.evidenceSources.length,3);
  assert.match(brief.evidence.join(' '),/75%/);
  assert.match(brief.evidence.join(' '),/30%/);
  assert.match(brief.questions.join(' '),/最近一批/);
});
