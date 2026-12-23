import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const js=readFileSync(new URL('../web/buyer-brief.js',import.meta.url),'utf8');
const {isFraction,parse}=runInNewContext(js+'\nacquisitions');
test('Screening clearly separates prices, funds and cash-flow criteria',()=>{
  for(const [phrase,max,min] of [
    ['I want to acquire a B2B business with at least $500 MRR. My budget is $20,000. Canadian customers preferred.',20000,500],
    ['我想买一家企业，总价不超过2万美元，MRR至少500美元',20000,500],
    ['I want to buy a business. Budget of $15k and MRR of at least $500.',15000,500],
    ['My budget is €15,000','',''],
    ['Up to $15k MRR','',''],
    ['The seller wants $50k with a $40k loan','',''],
    ['$300 minimum daily cash flow, 3x growth','','']
  ]){
    const result=parse(phrase);
    assert.equal(result.max_price,max,phrase);
    assert.equal(result.min_mrr,min,phrase);
  }
});
test('A slice example stays outside whole-business search',()=>{
  for(const raw of ['每份最高出价3美元','I would pay $10 per share','buy 30 shares','10 slices','回款分成'])assert(isFraction(raw));
  for(const raw of ['100% of the shares','全部股份','debt free business','debt-free company'])assert(!isFraction(raw));
});
