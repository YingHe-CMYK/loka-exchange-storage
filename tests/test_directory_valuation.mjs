import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import test from 'node:test';
import {directoryValuations} from '../private/directory-valuations.mjs';

const catalog = JSON.parse(readFileSync(new URL('../web/discovery.json', import.meta.url))).projects;
function detailFor(domain) {
  const file = new URL('../private/details/' + domain + '.json', import.meta.url);
  return existsSync(file) ? JSON.parse(readFileSync(file)) : {};
}
const rows = directoryValuations(catalog, detailFor, '2026-12-10');
const byDomain = new Map(rows.map(row => [row.domain, row]));

test('each catalog key maps to exactly one finite USD result without an internal model payload', () => {
  assert.equal(byDomain.size, catalog.length);
  const allowed = new Set(['domain','amount','basis','currency','asOf','observedAt','referenceLabel']);
  for (const project of catalog) {
    const row = byDomain.get(project.domain);
    assert.ok(row && Number.isSafeInteger(row.amount) && row.amount > 0, project.domain);
    assert.equal(row.currency, 'USD');
    assert.ok(row.observedAt <= row.asOf);
    assert.ok(Object.keys(row).every(key => allowed.has(key)));
  }
});

test('existing disclosed-revenue estimates retain their amounts, including Pingo', () => {
  const original = {'pingo.ai':1872000,'typingmind.com':408240,'sembly.ai':3891888,
    'rezora.io':1086336,'larkagents.com':812592,'gojiberry.ai':1975680,'patientdesk.ai':2361600,
    'screenpipe.com':2062800,'sutrix.ai':944640,'localrank.so':565565,'moltsets.com':4569061,
    'userscom.com':5171,'kolbo.ai':1416960};
  for (const [domain, amount] of Object.entries(original)) {
    assert.equal(byDomain.get(domain).amount, amount);
    assert.equal(byDomain.get(domain).basis, 'revenue');
  }
});

test('company prices, issuer operating estimates, and external references are distinct', () => {
  assert.equal(byDomain.get('sierra.ai').amount, 30_000_000_000);
  assert.equal(byDomain.get('sierra.ai').basis, 'reported-equity');
  assert.equal(byDomain.get('tavily.com').basis, 'transaction');
  assert.equal(byDomain.get('usepylon.com').basis, 'round-estimate');
  assert.equal(byDomain.get('usepylon.com').amount, 233_000_000);
  assert.equal(byDomain.get('hadrius.com').amount, 122_000_000);
  assert.equal(byDomain.get('zhipuai.cn').basis, 'public-equity');
  assert.equal(byDomain.get('syncly.app').amount, 6_300_000);
  assert.equal(byDomain.get('syncly.app').basis, 'revenue');
  assert.equal(byDomain.get('aiosmedical.notion.site').amount, 315_000_000);
  assert.equal(byDomain.get('kimi.com').referenceLabel, 'Product · sector reference');
  assert.equal(byDomain.get('whop.com').referenceLabel, 'Product · sector reference');
  assert.equal(byDomain.get('zuni.app').referenceLabel, 'Inactive · sector reference');
  assert.equal(byDomain.get('cubic.dev').referenceLabel, 'Acquired · sector reference');
});

test('an unidentified new business receives a market reference without invented financials', () => {
  const newProject = {domain:'independent-clinic.example',name:'Example',description:'Software for physicians'};
  const rows = directoryValuations([newProject], () => assert.fail('no revenue to read'), '2026-12-10');
  assert.equal(rows[0].basis, 'market-reference');
  assert.equal(rows[0].amount, 15_200_000);
  assert.equal(newProject.mrr, undefined);
  assert.throws(() => directoryValuations([newProject], detailFor, '2026-02-31'), RangeError);
});

test('backdating neither leaks an unobserved revenue disclosure nor a new company market cap', () => {
  const projects = catalog.filter(project => ['minimax.cn','syncly.app'].includes(project.domain));
  const before = directoryValuations(projects, detailFor, '2026-12-08');
  assert.ok(before.every(row => row.basis === 'market-reference'));
});
