import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeMatchReport } from '../api/twin-match.mjs';

test('serializeMatchReport strictly masks company, founder, email, and LinkedIn prior to mutual_unlocked', () => {
  const baseRow = {
    id: 'tm_test_01',
    gist_id: 'gist_01',
    candidate_domain: 'pingo.ai',
    candidate_company_name: 'Pingo',
    candidate_founder: 'Michael Xing',
    candidate_email: 'founders@mypingoai.com',
    candidate_linkedin: 'https://linkedin.com/in/pingo',
    blind_headline_zh: '高留存消费级 AI 团队',
    blind_headline_en: 'High-Retention Consumer AI Team',
    sector: 'AI SaaS',
    mrr_usd: 200000,
    growth_pct: 31,
    compatibility_score: 94,
    why_meet: [{ zh: '现金流与目标完全匹配', en: 'Strong cashflow fit' }],
    counterparty_decision: 'pending',
    user_decision: 'pending',
    status: 'report_ready',
    created_at: new Date().toISOString(),
  };

  const masked = serializeMatchReport(baseRow, []);
  const maskedJson = JSON.stringify(masked);
  assert.equal(masked.unlocked_identity, null);
  assert.equal(maskedJson.includes('Pingo'), false);
  assert.equal(maskedJson.includes('Michael Xing'), false);
  assert.equal(maskedJson.includes('founders@mypingoai.com'), false);

  const unlocked = serializeMatchReport({ ...baseRow, status: 'mutual_unlocked' }, []);
  assert.equal(unlocked.unlocked_identity.company_name, 'Pingo');
  assert.equal(unlocked.unlocked_identity.founder_name, 'Michael Xing');
  assert.equal(unlocked.unlocked_identity.has_direct_email, true);
  assert.equal(unlocked.unlocked_identity.masked_email, 'fo***@mypingoai.com');
  assert.equal(unlocked.unlocked_identity.linkedin_url, 'https://linkedin.com/in/pingo');
});
