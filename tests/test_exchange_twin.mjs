import test from 'node:test';
import assert from 'node:assert/strict';
import {contactChannel, twinEntry, visibleProject} from '../web/exchange-twin.js';

test('Twin handoff contains only a public project key and supported intent', () => {
  const url = new URL(twinEntry('https://twin.example/start','find-people','pingo.ai'));
  assert.deepEqual(Object.fromEntries(url.searchParams), {action:'find-people',company:'pingo.ai'});
  for (const entry of ['', 'javascript:alert(1)', 'http://localhost:4876', 'https://user:pw@example.org']) {
    assert.equal(twinEntry(entry,'contact','pingo.ai'), null);
  }
  assert.equal(twinEntry(url.href,'send','pingo.ai'), null);
});
test('public inboxes, profiles and unlisted recipients stay distinct', () => {
  assert.deepEqual(contactChannel({kind:'mail',target:'mailto:founders@example.com'}),{kind:'email',target:'founders@example.com',label:'Public email'});
  assert.equal(contactChannel({kind:'founder',target:'https://www.linkedin.com/in/name',label:'Founder'}).kind,'profile');
  assert.equal(contactChannel({kind:'unresolved'}),null);
  assert.equal(contactChannel({kind:'mail',target:'mailto:person@example.com?bcc=someone@example.org'}),null);
  assert.equal(contactChannel({kind:'organization',target:'javascript:alert(1)'}),null);
});
test('direct contact opens the configured Twin route with the canonical project ID', () => {
  const target = new URL(twinEntry('https://twin.example/app/','contact','pingo.ai'));
  assert.equal(target.pathname, '/app/');
  assert.deepEqual([...target.searchParams], [['action','contact'], ['company','pingo.ai']]);
  for (const invalidId of ['pingo.ai?question=private', 'founders@example.org', '', null]) {
    assert.equal(twinEntry(target.href,'contact',invalidId), null);
  }
});

test('sitewide Twin opens a fresh chat; research uses only the visible project', () => {
  const entry = 'https://twin.example/app/';
  assert.equal(twinEntry(entry+'?company=old.example','chat'),entry+'?action=chat');
  assert.equal(twinEntry(entry,'research','pingo.ai'),entry+'?action=research&company=pingo.ai');
  assert.equal(twinEntry(entry,'research',''),null);
});
test('a new company route cannot reuse a previous company name or contact', () => {
  assert.deepEqual(visibleProject('#company/pingo.ai','pingo.ai',' Pingo '),{id:'pingo.ai',name:'Pingo'});
  for (const hash of ['#company/sembly.ai','#company/%','#company/pingo.ai/other','#stats','']) {
    assert.equal(visibleProject(hash,'pingo.ai','Pingo'),null);
  }
  assert.equal(visibleProject('#company/pingo.ai','pingo.ai','  '),null);
});

test('only a loopback exchange can use an HTTP loopback Twin preview', () => {
  const local = 'http://127.0.0.1:4880/';
  assert.equal(twinEntry(local,'research','pingo.ai','localhost'),local+'?action=research&company=pingo.ai');
  assert.equal(twinEntry(local,'chat',null,'exchange.example'),null);
  assert.equal(twinEntry('http://public.example','chat',null,'localhost'),null);
});
