import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeMatchReport } from '../api/twin-match.mjs';
import { createExchangeRouter } from '../api/compat-router.mjs';
import { checkPublicTerms } from '../../deploy/pages/release-check.mjs';

test('serializeMatchReport strictly hides identity, email, and LinkedIn prior to mutual_unlocked', () => {
  const row = {
    id: 'tmr_1',
    blind_code: 'TWIN-01MOL',
    blind_headline_en: 'B2B AI SaaS · $118k/mo Verified Cohort',
    blind_headline_zh: 'B2B AI SaaS · $118k/月 已核验匿名标的',
    candidate_company_name: 'MoltSets',
    candidate_domain: 'moltsets.com',
    candidate_founder: 'Secret Founder Name',
    candidate_email: 'sales@moltsets.com',
    candidate_linkedin: 'https://linkedin.com/in/secret',
    candidate_sector: 'B2B AI SaaS',
    candidate_mrr_usd: 118141,
    candidate_growth_pct: 42.8,
    compatibility_score: 96,
    subscores_json: { terms: 97, stage: 95, dealbreakers: 100, timing: 92 },
    why_meet_json: [],
    complementarity_json: [],
    background_twins_screened: 36,
    background_rounds: 6,
    user_decision: 'pending',
    counterparty_decision: 'approved',
    status: 'report_ready',
    deal_room_code: 'BUI-123456',
    unlocked_at: null,
    updated_at: new Date().toISOString(),
  };

  const blind = serializeMatchReport(row);
  assert.equal(blind.unlocked_identity, null);
  assert.equal(blind.deal_room_code, null);
  const rawBlind = JSON.stringify(blind);
  assert.doesNotMatch(rawBlind, /MoltSets|sales@moltsets|Secret Founder|linkedin\.com\/in\/secret/i);
  checkPublicTerms(rawBlind, '/api/v2/twin-match/state');

  const unlocked = serializeMatchReport({ ...row, status: 'mutual_unlocked', unlocked_at: new Date().toISOString() });
  assert.equal(unlocked.deal_room_code, 'BUI-123456');
  assert.equal(unlocked.unlocked_identity.company_name, 'MoltSets');
  assert.equal(unlocked.unlocked_identity.has_direct_email, true);
  assert.doesNotMatch(JSON.stringify(unlocked), /sales@moltsets\.com/i); // email stays masked for cloud relay
});

test('all /api/v2/twin-match/* endpoints reject unauthenticated callers with 401', async () => {
  const router = createExchangeRouter({ query: async () => ({ rows: [] }) });
  for (const [method, path] of [
    ['GET', '/api/v2/twin-match/state'],
    ['POST', '/api/v2/twin-match/dispatch'],
    ['POST', '/api/v2/twin-match/tmr_1/decide'],
    ['POST', '/api/v2/twin-match/tmr_1/execute'],
  ]) {
    const res = await router({ method, path, body: {} });
    assert.equal(res.status, 401, `${method} ${path} should require auth`);
  }
});
