import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate, receiptBasis} from '../web/valuation.js';

const round={id:'alpha',share_bps:1000};
const closed={round_id:'alpha',period:'2026-08',state:'approved',rate:1000,gross:1000000,refunds:70000,pool:93000,capital:250000,paid:100000};
test('confirmed statements provide cents-based receipts and paid-in participation',()=>{
  const basis=receiptBasis(round,[closed,{...closed,period:'2026-09',state:'review'}, {...closed,period:'2026-10',round_id:'other'}]);
  assert.deepEqual(basis,{period:'2026-08',net:9300,pool:930,stake:40});
  assert.equal(calculate('receipts',{flow:basis.net,pool:10,stake:basis.stake,months:12,growth:0,discount:0}).price,4464);
});
test('incomplete or unreconciled statements supply no price inputs',()=>{
  assert.equal(receiptBasis(round,[]),null);
  for(const changed of [{rate:500},{pool:10},{refunds:1000001},{state:'review'}])
    assert.equal(receiptBasis(round,[{...closed,...changed}]),null);
  assert.equal(receiptBasis(round,[{...closed,paid:null}]).stake,null);
});
