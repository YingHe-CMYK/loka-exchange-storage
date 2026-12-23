import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=name=>readFileSync(new URL('../web/'+name,import.meta.url),'utf8');
const context={window:{}};
for(const name of ['project-matching.js','seller-match.js','match-memory.js'])runInNewContext(read(name),context);
const {LokaProjects:api,LokaMatchMemory:memory}=context.window;
const {projects}=JSON.parse(read('discovery.json'));
const rule=memory.mandate({mode:'slice',criteria:api.criteria('AI4Life 特拉华州，斯坦福优先，现金流连续两个月 3 倍，每份最高 3 美元')});
const before=projects.filter(p=>p.domain!=='numerionlabs.ai');
const visible=rows=>memory.candidates(rule,{projects:rows},[]);

test('A new company without a seller does not create a purchase alert',()=>{
  const first=memory.compare(null,rule,visible(before));
  assert.equal(first.unread.length,0);
  const returned=memory.compare(JSON.parse(JSON.stringify(first)),rule,visible(projects));
  assert.equal(returned.unread.length,0);
  assert.throws(()=>memory.candidates(rule,{projects},null));
  const market=api.sellerResult(rule,[],[],true);
  assert.match(market,/暂无符合条件的卖方/);
  assert.match(market,/每份 ≤ \$3.00/);
  assert.match(market,/暂时不能按份报价/);
  const unavailable=api.sellerResult(rule,[],null,true);
  assert.match(unavailable,/暂时无法读取/);
  assert.doesNotMatch(unavailable,/暂无符合条件/);
});

test('A real listing search uses the listing id, not a new company, and only alerts on qualifying terms',()=>{
  const buy=memory.mandate({mode:'buy',sector:'SaaS',cap:10000});
  const listing={id:'a',active:1,sector:'SaaS',name:'Example',asking:10001};
  const check=(previous,entries)=>memory.compare(previous,buy,memory.candidates(buy,{projects},entries));
  const first=check(null,[listing]);
  const inBudget={...listing,asking:10000};
  const ready=check(first,[inBudget]);
  assert.equal(ready.unread.join(),'a');
  assert.equal(check(ready,[inBudget,inBudget]).unread.join(),'a');
  assert.equal(check(ready,[listing]).unread.length,0);
  assert.equal(check(ready,[{...inBudget,active:0}]).unread.length,0);
  assert.equal(check({...ready,unread:[]},[inBudget]).unread.length,0);
  assert.equal(check({...first,enabled:false},[inBudget]).unread.length,0);
  assert.equal(check(null,[inBudget]).unread.length,0);
});

test('Do not notify on a rule change, disabled alert, unverified required school or a bare company name',()=>{
  const first=memory.compare(null,rule,visible(before));
  const adjusted={...rule,criteria:{...rule.criteria,limit:5}};
  assert.equal(memory.compare(first,adjusted,visible(projects)).unread.length,0);
  assert.equal(memory.compare({...first,enabled:false},rule,visible(projects)).unread.length,0);
  assert.equal(memory.compare({...first,rebase:true},rule,visible(projects)).unread.length,0);
  const strict={...rule,criteria:{...rule.criteria,requireSchool:true}};
  assert(!memory.candidates(strict,{projects},[]).some(x=>x.id==='numerionlabs.ai'));
  assert.equal(memory.mandate({mode:'buy',focus:projects[0]}),null);
  assert.equal(memory.mandate({mode:'sell',cap:50000}),null);
});

test('Only supported subscription conditions leave the UI. No raw query or company profile in the watch',()=>{
  const s=memory.mandate({mode:'slice',text:'private conversation',focus:projects[0],criteria:{...rule.criteria,notes:'private'}});
  assert(!JSON.stringify(s).includes('private'));
  assert.equal(s.criteria.limit,3);
  assert.equal(s.criteria.months,2);
});
