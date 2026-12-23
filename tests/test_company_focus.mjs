import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=name=>readFileSync(new URL('../web/'+name,import.meta.url),'utf8');
const directory=JSON.parse(read('discovery.json'));
const context={window:{},URL};
runInNewContext(read('project-matching.js'),context);
const api=context.window.LokaProjects;
const rules=api.criteria('AI4Life，特拉华州，最好来自斯坦福，经营现金流连续两个月达到上月的3倍，每份最高3美元');
const select=name=>api.lookup(directory,name)[0].p;
const project=select('Numerion Labs');

test('A single project is resolved by name or domain across the real catalog',()=>{
  assert.equal(project.domain,'numerionlabs.ai');
  assert.equal(select('numerion labs').domain,project.domain);
  assert.equal(select('https://numerionlabs.ai/').domain,project.domain);
  assert.equal(select('分析一下 Numerion Labs 的现金流').domain,project.domain);
  assert.equal(api.lookup(directory,'open rounds').length,0);
  const duplicates=api.lookup(directory,'Scout');
  assert.ok(duplicates.length>1);
  assert.equal(new Set(duplicates.map(x=>x.p.domain)).size,duplicates.length);
  assert.equal(select('Pingo').domain,'pingo.ai');
});

test('One business and its incorporation match. Missing disclosures remain unverified',()=>{
  const item=api.assess(project,rules);
  const html=api.companyView(item,rules,true,'overview',{mode:'slice',cap:3});
  assert.match(html,/2 项符合 · 3 项待核实/);
  assert.match(html,/特拉华州/);
  assert.equal(item.doc.filed,'2026-03-19');
  assert.match(html,/暂无卖方报价/);
  assert.doesNotMatch(html,/继续调研|Research further|查看公司详情|寻找类似公司|https?:|19,794,945|证券研究/);
  assert.match(html,/返回匹配名单/);
  assert.match(html,/连续 3 个月/);
  assert.match(html,/连续 2 个月达到上月的 3 倍/);
  assert.match(html,/未核实斯坦福/);
  assert.match(html,/\$3\.00/);
  assert.doesNotMatch(html,/整购预算|Tamarind Bio|PostEra|mp-more|mp-result/);
  assert.match(html,/暂时无法读取项目详情/);
  assert.match(api.companyView(item,rules,true,'cash'),/缺少连续 3 个月数据/);
  assert.match(api.companyView(item,rules,true,'school'),/未核实斯坦福背景/);
});

test('Question subjects do not silently rewrite price, education, or cash-flow targets',()=>{
  for(const [q,k] of [['创始人是斯坦福的吗？','school'],['现金流有3个月的数据吗','cash'],['出价多少','price'],['What is the price per unit?','price'],['在特拉华注册的证据呢','region']]){
    assert.equal(api.question(q),k);
    assert.deepEqual(api.refine(q,rules),rules);
  }
  assert.equal(api.refine('把每份上限改成5美元',rules).limit,5);
  assert.equal(rules.limit,3);
  assert.equal(api.refine('不考虑斯坦福',rules).school,'');
  const english=api.criteria('AI for life sciences, Delaware, preferably Stanford. Cash flow triples for two consecutive months. Up to $3 per unit');
  assert.deepEqual(english,rules);
});

test('Switching and finding peers preserve the mandate without reusing company facts',()=>{
  const peers=api.similar(directory,project,rules);
  assert.ok(peers.items.some(x=>x.p.name==='Tamarind Bio'));
  assert.ok(peers.items.every(x=>x.p.domain!==project.domain));
  const second=api.assess(select('Tamarind Bio'),rules);
  assert.ok(second.school&&second.region);
  assert.doesNotMatch(api.companyView(second,rules,true,'school'),/19,794,945|多伦多|Heifets/);
  const unrelated=api.assess(select('Pingo'),rules);
  assert.equal(unrelated.reason,undefined);
  assert.match(api.companyView(unrelated,rules,true,'overview'),/未能确认属于生命科学 AI/);
  const direct=api.companyView(api.assess(project,{}),{},false,'overview');
  assert.match(direct,/Buy units/);
  assert.match(direct,/Buy the business/);
  assert.doesNotMatch(direct,/Stanford|\$3\.00|3×/);
});


test('The shortlist only selects a company inside Matching Agent. Listed-only view excludes unquoted candidates',()=>{
  const result=api.match(directory,rules);
  const html=api.render(result,true,[]);
  assert.match(html,/3 家候选/);
  assert.deepEqual(Array.from(api.shortlist(result),x=>x.p.name),['Tamarind Bio','Numerion Labs','PostEra']);
  assert.equal((html.match(/data-focus=/g)||[]).length,3);
  assert.doesNotMatch(html,/调整条件|只看在售|查看候选/);
  assert.match(html,/data-focus="numerionlabs.ai"/);
  assert.doesNotMatch(html,/href=|调研|报告|资料|SEC ·/);
  const empty=api.listedView(rules,true,[],project);
  assert.match(empty,/\$3\.00/);
  assert.doesNotMatch(empty,/Tamarind Bio|Numerion Labs|PostEra|sale-listing/);
  assert.match(api.listedView(rules,true,null,project),/暂时无法读取/);
  assert.match(api.companyView(api.assess(project,rules),rules,true,'overview',{mode:'slice'},null),/挂牌暂不可用/);
});

test('Only actual business listings with the same domain can surface an inquiry. Unit bids never use enterprise asking prices',()=>{
  const candidate=api.assess(project,rules);
  const business={mode:'buy',cap:50000};
  const pricing={id:'test-controlled-ask',asking:30000,domain:project.domain};
  assert.equal(api.ticket(project,{mode:'slice',criteria:rules},[pricing]).offer,undefined);
  assert.equal(api.ticket(project,business,[{...pricing,domain:''}]).offer,undefined);
  assert.equal(api.ticket(project,business,[{...pricing,domain:'different.example'}]).offer,undefined);
  assert.equal(api.ticket(project,{...business,cap:20000},[pricing]).over,true);
  assert.equal(api.ticket(project,business,[pricing]).offer.id,pricing.id);
  assert.doesNotMatch(api.companyView(candidate,rules,true,'overview',{mode:'slice'},[pricing]),/sale-listing|30,000|询价/);
  assert.doesNotMatch(api.companyView(candidate,rules,true,'research',{mode:'slice'},[]),/调研|研究|Research further|19,794,945/);
});

test('An unlisted candidate stays in matching, without off-platform outreach',()=>{
  const list=api.shortlist(api.pool(directory,rules));
  const next=api.nextCandidate(list,project.domain,[]);
  assert.equal(next.p.name,'PostEra');
  const last=api.nextCandidate(list,next.p.domain,[project.domain]);
  assert.equal(last.p.name,'Tamarind Bio');
  assert.equal(api.nextCandidate(list,last.p.domain,[project.domain,next.p.domain]),undefined);
  assert.equal(api.shortlist(api.pool(directory,rules,1)).length,0);
  const html=api.companyView(api.assess(project,rules),rules,true,'overview',{mode:'slice'},[],true);
  assert.match(html,/data-action="candidates"/);
  assert.doesNotMatch(html,/inquiry|data-action="next"|LinkedIn|起草|复制|sale-listing|已发送|已成交/);
});
