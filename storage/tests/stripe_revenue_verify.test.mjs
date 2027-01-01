import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDailyBuckets,
  computeSubscriptionMrrUsd,
  connectStripeReadOnlyRevenue,
  disconnectStripeReadOnlyRevenue,
  fetchStripeVerifiedMetrics,
  getPublicStartupProfile,
  listMyVerifiedRevenue,
  listPublicVerifiedRevenue,
  normalizeDomain,
  recordStartupProfileAction,
  recordStartupProfileView,
  syncStripeReadOnlyRevenue,
  toUsdMajor,
  validateRestrictedStripeKey,
} from '../api/stripe-revenue-verify.mjs';

const FAKE_RK_LIVE = ['rk', 'live', '51UnitFixture9876543210ABCD'].join('_');
const FAKE_RK_LIVE_2 = ['rk', 'live', '51UnitFixture1234567890ZXCV'].join('_');
const FAKE_SK_LIVE = ['sk', 'live', '1234567890abcdefghij'].join('_');
const FAKE_SK_TEST = ['sk', 'test', '1234567890abcdefghij'].join('_');
const FAKE_PK_LIVE = ['pk', 'live', '1234567890abcdefghij'].join('_');
const FAKE_RK_TEST = ['rk', 'test', '51SandboxKey1234567890WXYZ'].join('_');

test('validateRestrictedStripeKey strictly enforces read-only rk_live_* keys in production', () => {
  assert.throws(() => validateRestrictedStripeKey(''), /required/i);
  assert.throws(() => validateRestrictedStripeKey(FAKE_SK_LIVE), /secret write keys/i);
  assert.throws(() => validateRestrictedStripeKey(FAKE_SK_TEST, { allowTestMode: true }), /secret write keys/i);
  assert.throws(() => validateRestrictedStripeKey(FAKE_PK_LIVE), /Publishable keys/i);
  assert.throws(() => validateRestrictedStripeKey(FAKE_RK_TEST), /Test keys/i);
  assert.throws(() => validateRestrictedStripeKey(['rk', 'live', 'placeholder1234567890'].join('_')), /Invalid/i);

  const ok = validateRestrictedStripeKey(FAKE_RK_LIVE);
  assert.equal(ok.mode, 'live');
  assert.equal(ok.masked, 'rk_live_****ABCD');
  assert.equal(ok.fingerprint.length, 64);

  const testOk = validateRestrictedStripeKey(FAKE_RK_TEST, { allowTestMode: true });
  assert.equal(testOk.mode, 'test');
  assert.equal(testOk.masked, 'rk_test_****WXYZ');
});

test('normalizeDomain sanitizes URLs and rejects invalid domains', () => {
  assert.equal(normalizeDomain('https://www.Pingo.AI/pricing?ref=1'), 'pingo.ai');
  assert.equal(normalizeDomain('  acme-app.co.uk  '), 'acme-app.co.uk');
  assert.throws(() => normalizeDomain('not a domain'), /valid domain/i);
  assert.throws(() => normalizeDomain('localhost'), /valid domain/i);
});

test('toUsdMajor and computeSubscriptionMrrUsd handle intervals, quantities, coupons, zero-decimal JPY & FX', () => {
  // Zero-decimal JPY (10,000 JPY = ~$65)
  assert.equal(Number(toUsdMajor(10000, 'jpy').toFixed(2)), 65);
  // Standard USD cents ($49.00)
  assert.equal(toUsdMajor(4900, 'usd'), 49);

  // Annual subscription: $1,200/yr x 2 seats with 10% off = $180/mo
  const annualMrr = computeSubscriptionMrrUsd({
    items: {
      data: [
        { quantity: 2, price: { unit_amount: 120000, currency: 'usd', recurring: { interval: 'year', interval_count: 1 } } },
      ],
    },
    discount: { coupon: { percent_off: 10 } },
  });
  assert.equal(Number(annualMrr.toFixed(2)), 180);

  // Quarterly EUR subscription: €300 / 3 months = €100/mo = $109/mo
  const quarterlyEur = computeSubscriptionMrrUsd({
    items: {
      data: [
        { quantity: 1, price: { unit_amount: 30000, currency: 'eur', recurring: { interval: 'month', interval_count: 3 } } },
      ],
    },
  });
  assert.equal(Number(quarterlyEur.toFixed(2)), 109);
});

test('fetchStripeVerifiedMetrics computes live MRR, 30D revenue, MoM growth, all-time revenue & 6-month series', async () => {
  const nowMs = Date.UTC(2026, 11, 31, 12, 0, 0); // 2026-12-31T12:00:00Z
  const nowSec = Math.floor(nowMs / 1000);

  const mockFetch = async (url, init) => {
    assert.match(init.headers.Authorization, /^Bearer rk_live_/);
    if (url.includes('/v1/subscriptions')) {
      return Response.json({
        object: 'list',
        has_more: false,
        data: [
          { id: 'sub_1', items: { data: [{ quantity: 1, price: { unit_amount: 9900, currency: 'usd', recurring: { interval: 'month', interval_count: 1 } } }] } },
          { id: 'sub_2', items: { data: [{ quantity: 1, price: { unit_amount: 240000, currency: 'usd', recurring: { interval: 'year', interval_count: 1 } } }] } },
        ],
      });
    }
    if (url.includes('/v1/charges')) {
      return Response.json({
        object: 'list',
        has_more: false,
        data: [
          // Within last 30d: $500 gross - $50 refund = $450
          { id: 'ch_1', paid: true, status: 'succeeded', amount: 50000, amount_refunded: 5000, currency: 'usd', created: nowSec - 5 * 86400 },
          // Within last 30d: $150 -> total 30d = $600
          { id: 'ch_2', paid: true, status: 'succeeded', amount: 15000, amount_refunded: 0, currency: 'usd', created: nowSec - 12 * 86400 },
          // Previous 30d (40 days ago): $400 -> MoM growth = (600-400)/400 = +50.0%
          { id: 'ch_3', paid: true, status: 'succeeded', amount: 40000, amount_refunded: 0, currency: 'usd', created: nowSec - 40 * 86400 },
          // Failed charge -> ignored
          { id: 'ch_fail', paid: false, status: 'failed', amount: 999900, amount_refunded: 0, currency: 'usd', created: nowSec - 2 * 86400 },
        ],
      });
    }
    if (url.includes('/v1/account')) {
      // Simulate restricted key without /account read permission -> must succeed gracefully
      return Response.json({ error: { message: 'Missing account read permission' } }, { status: 403 });
    }
    throw new Error('Unexpected URL: ' + url);
  };

  const metrics = await fetchStripeVerifiedMetrics(FAKE_RK_LIVE, {
    fetchImpl: mockFetch,
    nowMs,
  });

  assert.equal(metrics.mrrUsd, 299); // $99 + ($2400/12 = $200)
  assert.equal(metrics.activeSubscriptions, 2);
  assert.equal(metrics.revenue30dUsd, 600);
  assert.equal(metrics.prev30dRevenueUsd, 400);
  assert.equal(metrics.momGrowthPct, 50);
  assert.equal(metrics.allTimeRevenueUsd, 1000);
  assert.equal(metrics.stripeAccountId, null);
  assert.equal(metrics.monthlySeries.length, 12);
  assert.equal(metrics.monthlySeries[11].month, '2026-12');
  assert.equal(metrics.monthlySeries[11].revenue_usd, 600);
  assert.equal(metrics.dailySeries.length, 60);
  const dailyTotal = metrics.dailySeries.reduce((s, d) => s + d.revenue_usd, 0);
  assert.equal(Number(dailyTotal.toFixed(2)), 1000);
  const last30Sum = metrics.dailySeries.slice(30).reduce((s, d) => s + d.revenue_usd, 0);
  const prev30Sum = metrics.dailySeries.slice(0, 30).reduce((s, d) => s + d.revenue_usd, 0);
  assert.equal(Number(last30Sum.toFixed(2)), 600);
  assert.equal(Number(prev30Sum.toFixed(2)), 400);
  assert.equal(buildDailyBuckets(nowMs, 60)[59].date, '2026-12-31');
});

test('Full connect -> public list -> sync -> disconnect flow encrypts key at rest and never leaks raw key', async () => {
  const store = new Map();
  const snapshots = [];
  const fakePool = {
    async query(sql, params = []) {
      const s = sql.replace(/\s+/g, ' ').trim();
      if (s.startsWith('SELECT id, owner_user_id FROM verified_revenue_connections WHERE domain = $1')) {
        const row = store.get(params[0]);
        return { rows: row ? [{ id: row.id, owner_user_id: row.owner_user_id }] : [] };
      }
      if (s.startsWith('INSERT INTO verified_revenue_connections')) {
        const row = {
          id: params[0],
          owner_user_id: params[1],
          domain: params[2],
          startup_name: params[3],
          tagline: params[4],
          category: params[5],
          founder_name: params[6],
          founder_x: params[7],
          provider: 'stripe',
          key_mode: params[8],
          key_fingerprint_sha256: params[9],
          key_masked: params[10],
          key_version: params[11],
          key_iv_hex: params[12],
          key_auth_tag_hex: params[13],
          key_ciphertext_b64: params[14],
          stripe_account_id: params[15],
          mrr_usd: params[16],
          revenue_30d_usd: params[17],
          prev_30d_revenue_usd: params[18],
          all_time_revenue_usd: params[19],
          all_time_truncated: params[20],
          mom_growth_pct: params[21],
          active_subscriptions: params[22],
          asking_price_usd: params[23],
          multiple_arr: params[24],
          monthly_series_json: JSON.parse(params[25]),
          daily_series_json: JSON.parse(params[26]),
          founded_month: params[27],
          country_code: params[28],
          country_name: params[29],
          x_followers: params[30],
          profit_margin_pct: params[31],
          status: 'verified',
          last_synced_at: new Date().toISOString(),
        };
        store.set(row.domain, row);
        return { rows: [row] };
      }
      if (s.startsWith('INSERT INTO verified_revenue_snapshots')) {
        snapshots.push(params);
        return { rows: [] };
      }
      if (s.startsWith('INSERT INTO audit_events')) {
        return { rows: [] };
      }
      if (s.includes("FROM verified_revenue_connections WHERE status = 'verified' AND key_mode = 'live'")) {
        return { rows: [...store.values()].filter((r) => r.status === 'verified' && r.key_mode === 'live') };
      }
      if (s.includes('FROM verified_revenue_connections WHERE owner_user_id = $1')) {
        return { rows: [...store.values()].filter((r) => r.owner_user_id === params[0] && r.status !== 'disconnected') };
      }
      if (s.includes("FROM verified_revenue_connections WHERE domain = $1 AND status != 'disconnected'")) {
        const row = store.get(params[0]);
        return { rows: row && row.status !== 'disconnected' ? [row] : [] };
      }
      if (s.startsWith('UPDATE verified_revenue_connections SET mrr_usd = $2')) {
        const row = [...store.values()].find((r) => r.id === params[0]);
        row.mrr_usd = params[1];
        row.revenue_30d_usd = params[2];
        row.prev_30d_revenue_usd = params[3];
        row.all_time_revenue_usd = params[4];
        row.all_time_truncated = params[5];
        row.mom_growth_pct = params[6];
        row.active_subscriptions = params[7];
        row.multiple_arr = params[8];
        row.monthly_series_json = JSON.parse(params[9]);
        row.daily_series_json = JSON.parse(params[10]);
        return { rows: [row] };
      }
      if (s.startsWith("UPDATE verified_revenue_connections SET status = 'disconnected'")) {
        const row = store.get(params[0]);
        if (!row || row.owner_user_id !== params[1]) return { rows: [] };
        row.status = 'disconnected';
        row.key_ciphertext_b64 = '';
        return { rows: [{ id: row.id, domain: row.domain }] };
      }
      throw new Error('Unhandled SQL: ' + s);
    },
  };

  let subPrice = 50000; // $500/mo first, then $800/mo on re-sync
  const mockFetch = async (url) => {
    if (url.includes('/v1/subscriptions')) {
      return Response.json({
        object: 'list',
        has_more: false,
        data: [{ id: 'sub_a', items: { data: [{ quantity: 1, price: { unit_amount: subPrice, currency: 'usd', recurring: { interval: 'month', interval_count: 1 } } }] } }],
      });
    }
    if (url.includes('/v1/charges')) {
      return Response.json({ object: 'list', has_more: false, data: [] });
    }
    return Response.json({}, { status: 403 });
  };

  const principal = { userId: 'usr_founder_1', roles: ['seller'] };
  const rawKey = FAKE_RK_LIVE_2;
  const cryptoEnv = {
    LOKA_ENV: 'production',
    LOKA_PII_MASTER_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    LOKA_PII_KEY_VERSION: 'prod-v1',
  };

  const connected = await connectStripeReadOnlyRevenue(
    fakePool,
    principal,
    {
      domain: 'https://verifydemo.ai',
      startup_name: 'VerifyDemo AI',
      category: 'AI SaaS',
      founder_name: 'Alice',
      asking_price_usd: 24000,
      api_key: rawKey,
    },
    { cryptoEnv, fetchImpl: mockFetch }
  );

  assert.equal(connected.ok, true);
  assert.equal(connected.startup.mrr, 500);
  assert.equal(connected.startup.multiple_arr, 4); // 24000 / (500*12) = 4.0x
  assert.equal(connected.key_masked, 'rk_live_****ZXCV');
  assert.ok(!JSON.stringify(connected).includes(rawKey), 'Raw key must never appear in response');

  // Verify encrypted at rest
  const stored = store.get('verifydemo.ai');
  assert.ok(stored.key_ciphertext_b64.length > 20);
  assert.ok(!stored.key_ciphertext_b64.includes(rawKey));

  // Public list returns verified startup with zero key fields
  const pub = await listPublicVerifiedRevenue(fakePool);
  assert.equal(pub.startups.length, 1);
  assert.equal(pub.startups[0].domain, 'verifydemo.ai');
  assert.ok(!JSON.stringify(pub).includes('rk_live_'));

  // Another user cannot hijack or sync the domain
  await assert.rejects(
    () => syncStripeReadOnlyRevenue(fakePool, { userId: 'usr_other' }, { domain: 'verifydemo.ai' }, { cryptoEnv, fetchImpl: mockFetch }),
    /Only the verified founder/i
  );

  // Owner re-sync decrypts key and pulls updated MRR ($800)
  subPrice = 80000;
  const synced = await syncStripeReadOnlyRevenue(fakePool, principal, { domain: 'verifydemo.ai' }, { cryptoEnv, fetchImpl: mockFetch });
  assert.equal(synced.startup.mrr, 800);
  assert.equal(snapshots.length, 2);

  // My list & disconnect
  const mine = await listMyVerifiedRevenue(fakePool, principal);
  assert.equal(mine.connections.length, 1);
  const disc = await disconnectStripeReadOnlyRevenue(fakePool, principal, { domain: 'verifydemo.ai' });
  assert.equal(disc.disconnected, true);
  assert.equal((await listPublicVerifiedRevenue(fakePool)).startups.length, 0);
});

test('Startup profile view & save/interested engagement counters persist and deduplicate cleanly', async () => {
  const metrics = new Map();
  const actions = new Map();
  const fakePool = {
    async query(sql, params = []) {
      const s = sql.replace(/\s+/g, ' ').trim();
      if (s.startsWith('INSERT INTO startup_profile_metrics (domain, view_count')) {
        const cur = metrics.get(params[0]) || { view_count: 0, interested_count: 0, save_count: 0 };
        if (s.includes('view_count = startup_profile_metrics.view_count + 1')) {
          cur.view_count += 1;
        } else {
          cur.interested_count = params[1];
          cur.save_count = params[2];
        }
        metrics.set(params[0], cur);
        return { rows: [cur] };
      }
      if (s.startsWith('SELECT 1 FROM startup_profile_interests')) {
        const k = `${params[0]}|${params[1]}|${params[2]}`;
        return { rows: actions.has(k) ? [{ ok: 1 }] : [] };
      }
      if (s.startsWith('DELETE FROM startup_profile_interests')) {
        actions.delete(`${params[0]}|${params[1]}|${params[2]}`);
        return { rows: [] };
      }
      if (s.startsWith('INSERT INTO startup_profile_interests')) {
        actions.set(`${params[0]}|${params[1]}|${params[2]}`, params[3]);
        return { rows: [] };
      }
      if (s.includes('SELECT action_type FROM startup_profile_interests')) {
        const rows = [];
        for (const k of actions.keys()) {
          if (k.startsWith(`${params[0]}|${params[1]}|`)) {
            rows.push({ action_type: k.split('|')[2] });
          }
        }
        return { rows };
      }
      if (s.includes('FROM startup_profile_interests WHERE domain = $1')) {
        let interested = 0;
        let saved = 0;
        for (const k of actions.keys()) {
          if (k.startsWith(params[0] + '|')) {
            if (k.endsWith('|interested')) interested += 1;
            if (k.endsWith('|saved')) saved += 1;
          }
        }
        return { rows: [{ interested_count: interested, save_count: saved }] };
      }
      if (s.includes('FROM verified_revenue_connections WHERE domain = $1')) return { rows: [] };
      if (s.includes('FROM startup_profile_metrics WHERE domain = $1')) {
        const cur = metrics.get(params[0]);
        return { rows: cur ? [cur] : [] };
      }
      throw new Error('Unhandled SQL: ' + s);
    },
  };

  const v1 = await recordStartupProfileView(fakePool, { domain: 'pingo.ai' });
  const v2 = await recordStartupProfileView(fakePool, { domain: 'pingo.ai' });
  assert.equal(v1.view_count, 1);
  assert.equal(v2.view_count, 2);

  const saved = await recordStartupProfileAction(fakePool, null, {
    domain: 'pingo.ai',
    action: 'saved',
    visitor_id: 'vis_browser_12345',
    toggle: true,
  });
  assert.equal(saved.active, true);
  assert.equal(saved.save_count, 1);

  const buyer = await recordStartupProfileAction(fakePool, { userId: 'usr_buyer_1' }, {
    domain: 'pingo.ai',
    action: 'interested',
    note: 'Interested in acquisition terms',
  });
  assert.equal(buyer.interested_count, 1);

  const prof = await getPublicStartupProfile(fakePool, { userId: 'usr_buyer_1' }, { domain: 'pingo.ai' });
  assert.equal(prof.engagement.view_count, 2);
  assert.equal(prof.engagement.interested_count, 1);
  assert.equal(prof.engagement.save_count, 1);
  assert.equal(prof.engagement.viewer_interested, true);

  // Toggle save off
  const unsaved = await recordStartupProfileAction(fakePool, null, {
    domain: 'pingo.ai',
    action: 'saved',
    visitor_id: 'vis_browser_12345',
    toggle: true,
  });
  assert.equal(unsaved.active, false);
  assert.equal(unsaved.save_count, 0);
});
