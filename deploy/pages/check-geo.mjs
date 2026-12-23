import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({
  load(url, context, next) {
    if (url.endsWith('.json')) return next(url, { ...context, importAttributes: {type:'json'} });
    return next(url, context);
  }
});
const { companies, pathFor, evidence } = await import('./disclosures.mjs');
const { makeExchangeWorker } = await import('./_worker.js');
const origin = 'https://exchange.loka.cash';
const worker = makeExchangeWorker({});
const sitemap = await worker.fetch(new Request(origin+'/sitemap.xml'), {});
const urls = [...(await sitemap.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]);
const expected = [origin+'/', ...companies.map(([domain]) => origin+pathFor(domain))];
assert.deepEqual(urls, expected);
assert.equal(new Set(urls).size, urls.length);
for (const [domain, company] of companies) {
  const html = evidence({domain});
  for (const row of company.rows) {
    assert.equal(new URL(row.source).protocol, 'https:');
    assert.ok(html.includes('href="'+row.source.replaceAll('&','&amp;')+'"'), domain+' missing source link');
  }
}
console.log(companies.length+' company disclosures and '+urls.length+' sitemap entries passed');
