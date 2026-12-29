import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSellerOutreachCopy, buildTwinPreChat } from '../api/agent-outreach.mjs';
import { createExchangeRouter } from '../api/compat-router.mjs';
import { checkPublicTerms } from '../../deploy/pages/release-check.mjs';

test('buildSellerOutreachCopy produces compliant EN/ZH email + <=300 char LinkedIn note + founder search URL', () => {
  const draft = buildSellerOutreachCopy({
    companyName: 'Gojiberry AI',
    domain: 'gojiberry.ai',
    founderName: 'Pierre-Eliott Lallemant, Romàn Czerny',
    sector: 'Sales AI',
    mrrUsd: 112000,
    objective: 'onboard',
  });
  assert.match(draft.subject_en, /Gojiberry AI/);
  assert.match(draft.subject_zh, /Gojiberry AI/);
  assert.match(draft.body_en, /\$112,000\/mo/);
  assert.ok(draft.linkedin_note_en.length <= 300, 'LinkedIn EN note must be <=300 chars');
  assert.ok(draft.linkedin_note_zh.length <= 300, 'LinkedIn ZH note must be <=300 chars');
  assert.match(draft.linkedin_search_url, /^https:\/\/www\.linkedin\.com\/search\/results\/people\/\?keywords=/);
  // Ensure zero prohibited promises or private partner terms
  assert.doesNotMatch(draft.body_en + draft.body_zh, /guaranteed|保本|固定收益|直投/i);
  checkPublicTerms(JSON.stringify(draft), '/api/v2/agent-outreach/draft');
});

test('unauthenticated requests to /api/v2/agent-outreach/* are rejected with 401', async () => {
  const router = createExchangeRouter({ query: async () => ({ rows: [] }) });
  const r1 = await router({ method: 'GET', path: '/api/v2/agent-outreach/history' });
  assert.equal(r1.status, 401);
  const r2 = await router({ method: 'POST', path: '/api/v2/agent-outreach/draft', body: { domain: 'pingo.ai' } });
  assert.equal(r2.status, 401);
  const r3 = await router({ method: 'POST', path: '/api/v2/agent-outreach/log', body: { domain: 'pingo.ai', channel: 'gmail' } });
  assert.equal(r3.status, 401);
  const r4 = await router({ method: 'POST', path: '/api/v2/agent-outreach/prechat', body: { domain: 'pingo.ai' } });
  assert.equal(r4.status, 401);
});

test('buildTwinPreChat returns 3-turn negotiation, resolved objections, and Gmail/LinkedIn warm intros', () => {
  const pre = buildTwinPreChat({
    companyName: 'MoltSets',
    domain: 'moltsets.com',
    founderName: 'MoltSets Team',
    sector: 'B2B AI SaaS',
    mrrUsd: 118141,
    directEmail: 'sales@moltsets.com',
    lang: 'en',
  });
  assert.equal(pre.turns.length, 3);
  assert.equal(pre.objections_resolved.length, 3);
  assert.equal(pre.recommended_channel, 'gmail');
  assert.ok(pre.warm_intro_linkedin.note_en.length <= 300);
  checkPublicTerms(JSON.stringify(pre), '/api/v2/agent-outreach/prechat');
});
