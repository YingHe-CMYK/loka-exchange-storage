import {verifyBundle} from "./release-check.mjs";
import {existsSync,unlinkSync,rmdirSync,readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const here=dirname(fileURLToPath(import.meta.url)), root=resolve(here,'../..');
const out=resolve(here,'public'), web=resolve(root,'web');
mkdirSync(out,{recursive:true});
const read = file => readFileSync(file,'utf8');
function section(source, start, end) {
  const i=source.indexOf(start), j=source.indexOf(end,i+start.length);
  if(i<0 || j<=i) throw Error('Missing Exchange component: '+start);
  return source.slice(i,j);
}

// Share the tested local leaderboard and Overview views with the original
// Exchange shell; its remaining routes and API handlers stay on EXCHANGE.
const html=read(resolve(web,'index.html')), market=read(resolve(web,'market.js'));
const ids=Object.keys(JSON.parse(read(resolve(here,"disclosures.json"))));
const board=section(html,'const rankUSD=', 'function project(i)')
  // Private buyer searches only exist on the separate acquisition worker.
  .replace('<a href="#buyer-search">My searches</a>','<a href="/match">Match</a>')
  .replace('<a class="institution-link" href="/investor.html">Institutional investing</a>','<a class="institution-link" href="/debt-desk">Debt Desk</a>');
const companyLink='const disclosureDomains=new Set('+JSON.stringify(ids)+');function disclosureLink(domain){return disclosureDomains.has(domain)?"/companies/"+domain.split(".")[0]:"#company/"+encodeURIComponent(domain)}\n';
// Keep the investor's local query out of the public example and assets.
const matchingAgent=read(resolve(web,'matching-agent.js')).replace(/^  const example = .*;$/m,
  "  const example = 'Find Delaware companies using AI for life sciences. Check cash flow and the price per unit.';");
writeFileSync(resolve(out,'exchange-valuation-board.js'),['project-matching.js','seller-match.js','match-push.js','match-memory.js'].map(f=>read(resolve(web,f))).join('\n')+'\n'+matchingAgent+'\n'+companyLink+board.replaceAll(/'#company\/'+encodeURIComponent\((project|p)\.domain\)/g,'disclosureLink($1.domain)'));
mkdirSync(resolve(out,'match-notifications'),{recursive:true});
copyFileSync(resolve(web,'match-notification-sw.js'),resolve(out,'match-notifications/sw.js'));
const detail=section(market,'async function discoveredCompany(id,route){','async function publicResearchPage')
  .split('\n').filter(line=>!line.includes("import('/project-actions.js')")).join('\n');
const view=section(market,'function marketSections(current){','async function cashflowMarket(){');
const disclosuresRaw = JSON.parse(read(resolve(here, "disclosures.json")));
const TM_PUBLIC_DISCLOSURES = {};
for (const [dom, entry] of Object.entries(disclosuresRaw)) {
  const revPts = [];
  let highlightMetric = null;
  for (const row of (entry.rows || [])) {
    const cleanDate = String(row.date || '').replace('Aug 2025 · July figures', '2025-07').replace('Filed 2025-03-21 · December 2024 MRR', '2024-12');
    for (const [lbl, val] of (row.metrics || [])) {
      if (/mrr|monthly revenue/i.test(lbl)) {
        const num = Number(String(val).replace(/[^0-9.]/g, ''));
        if (Number.isFinite(num) && num > 0) revPts.push({ date: cleanDate, label: cleanDate, revenue_usd: num, basis: lbl });
      } else if (!highlightMetric) {
        highlightMetric = val + ' ' + lbl.toLowerCase();
      }
    }
  }
  TM_PUBLIC_DISCLOSURES[dom] = { points: revPts.reverse(), highlight: highlightMetric };
}
writeFileSync(resolve(out,'exchange-valuation-detail.js'),'const TM_PUBLIC_DISCLOSURES='+JSON.stringify(TM_PUBLIC_DISCLOSURES)+';\n'+detail+'\n'+view+`
const renderUpstreamExchange = render;
function cleanHomeNonTrustMrrSections() {
  if (location.hash && location.hash !== '#') return;
  document.querySelectorAll('#app > section:not(.home-foot)').forEach((sec) => {
    const h2 = sec.querySelector('h2')?.textContent?.trim() || '';
    if (
      sec.querySelector('a[href="#feed"]') ||
      sec.querySelector('a[href="#game"]') ||
      sec.querySelector('a[href="/llms.txt"]') ||
      /^The database of startup revenues$/i.test(h2) ||
      /^Browse by category$/i.test(h2)
    ) {
      sec.remove();
    }
  });
}
function renderAddStartupVerifyPage() {
  clearInterval(roundTimer);
  const stripeCreateUrl =
    'https://dashboard.stripe.com/apikeys/create?name=Loka+Verified+Revenue&permissions[]=rak_subscription_read&permissions[]=rak_charge_read&permissions[]=rak_invoice_read';
  const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');

  app.innerHTML =
    '<div class="tm-verify-shell">' +
      '<a class="tm-back-link" href="#">← Back to leaderboard</a>' +
      '<div class="tm-verify-hero">' +
        '<span class="tm-live-pill"><span class="tm-live-dot"></span>Stripe Restricted Read-Only API · AES-256-GCM Encrypted</span>' +
        '<h1>Verify your startup revenue</h1>' +
        '<p>Connect a read-only Stripe Restricted Key (<code>rk_live_...</code>) to pull verified MRR, 30-day revenue, all-time revenue, and active subscriptions straight from Stripe — never self-reported.</p>' +
      '</div>' +
      '<div class="tm-verify-card">' +
        '<div class="tm-verify-step-bar">' +
          '<div><strong>Step 1 · Create a Read-Only Restricted Key in Stripe</strong><small>Only read permissions (Subscriptions, Charges, Invoices). Secret write keys (<code>sk_live_*</code>) are strictly rejected.</small></div>' +
          '<a class="tm-outline-btn" href="' + stripeCreateUrl + '" target="_blank" rel="noopener noreferrer">Open Stripe Key Creator ↗</a>' +
        '</div>' +
        '<div id="tmAuthBanner" class="tm-verify-auth" hidden>' +
          '<span>Sign in to your Loka account first to link and manage your verified startup.</span>' +
          '<button type="button" class="tm-sell-cta" id="tmVerifySignIn">Sign in</button>' +
        '</div>' +
        '<form id="tmStripeVerifyForm" class="tm-verify-form">' +
          '<div class="tm-form-grid">' +
            '<label><span>Startup Name *</span><input name="startup_name" required maxlength="80" placeholder="e.g. Acme AI"></label>' +
            '<label><span>Domain *</span><input name="domain" required maxlength="120" placeholder="e.g. acme.ai"></label>' +
            '<label><span>Category</span><select name="category"><option>AI products</option><option>AI agents</option><option>B2B SaaS</option><option>Developer tools</option><option>Productivity</option><option>Fintech</option><option>Media</option></select></label>' +
            '<label><span>Founder Name / @X</span><input name="founder_name" maxlength="80" placeholder="e.g. Jane Doe (@janedoe)"></label>' +
          '</div>' +
          '<label><span>One-line Description</span><input name="tagline" maxlength="220" placeholder="What does your startup do?"></label>' +
          '<div class="tm-form-grid">' +
            '<label><span>Stripe Restricted Read-Only Key (rk_live_...) *</span><input name="api_key" type="password" required autocomplete="off" spellcheck="false" placeholder="rk_live_51..."></label>' +
            '<label><span>Optional Asking Price (USD, if for sale)</span><input name="asking_price_usd" type="number" min="0" step="1000" placeholder="Leave blank if not for sale"></label>' +
          '</div>' +
          '<div class="tm-form-grid">' +
            '<label><span>Founded (Optional)</span><input name="founded_month" type="month" placeholder="2025-11"></label>' +
            '<label><span>Country (Optional)</span><select name="country_code"><option value="">Not specified</option><option value="US">🇺🇸 United States</option><option value="AE">🇦🇪 United Arab Emirates</option><option value="SG">🇸🇬 Singapore</option><option value="GB">🇬🇧 United Kingdom</option><option value="CA">🇨🇦 Canada</option><option value="JP">🇯🇵 Japan</option><option value="KR">🇰🇷 South Korea</option><option value="CN">🇨🇳 China</option><option value="HK">🇭🇰 Hong Kong</option><option value="DE">🇩🇪 Germany</option><option value="FR">🇫🇷 France</option><option value="AU">🇦🇺 Australia</option><option value="IN">🇮🇳 India</option></select></label>' +
            '<label><span>Founder X Followers (Optional)</span><input name="x_followers" type="number" min="0" step="1" placeholder="e.g. 3352"></label>' +
            '<label><span>Profit Margin % (Optional, gated)</span><input name="profit_margin_pct" type="number" min="0" max="100" step="0.1" placeholder="e.g. 68"></label>' +
          '</div>' +
          '<div class="tm-verify-foot">' +
            '<small>Your key is encrypted with AES-256-GCM at rest and never exposed in any public response. You can disconnect anytime.</small>' +
            '<button type="submit" class="tm-sell-cta" id="tmVerifySubmit">Verify &amp; Sync Revenue with Stripe →</button>' +
          '</div>' +
        '</form>' +
        '<div id="tmVerifyStatus" class="tm-verify-status" hidden></div>' +
        '<div id="tmVerifyResult" hidden></div>' +
      '</div>' +
      '<div id="tmMyVerifiedWrap" class="tm-verify-card" hidden>' +
        '<div class="tm-sec-head" style="margin-bottom:12px;"><div><h2 style="font-size:17px!important;margin:0!important;">My Stripe-verified startups</h2></div></div>' +
        '<div id="tmMyVerifiedList"></div>' +
      '</div>' +
    '</div>';

  const authBanner = document.getElementById('tmAuthBanner');
  const statusBox = document.getElementById('tmVerifyStatus');
  const resultBox = document.getElementById('tmVerifyResult');
  const myWrap = document.getElementById('tmMyVerifiedWrap');
  const myList = document.getElementById('tmMyVerifiedList');
  const form = document.getElementById('tmStripeVerifyForm');
  const submitBtn = document.getElementById('tmVerifySubmit');

  document.getElementById('tmVerifySignIn')?.addEventListener('click', () => window.LokaAccount?.open?.());

  function showStatus(msg, isError) {
    statusBox.hidden = false;
    statusBox.className = 'tm-verify-status ' + (isError ? 'is-err' : 'is-ok');
    statusBox.textContent = msg;
  }

  function renderVerifiedCard(st, keyMasked) {
    const series = Array.isArray(st.monthly_series) ? st.monthly_series : [];
    const maxV = Math.max(...series.map((s) => Number(s.revenue_usd) || 0), 1);
    const growthTxt = Number.isFinite(st.growth)
      ? '<span class="' + (st.growth >= 0 ? 'tm-up' : 'tm-down') + '">' + (st.growth >= 0 ? '↑ ' : '↓ ') + Math.abs(st.growth) + '%</span>'
      : '<span class="tm-muted">—</span>';
    resultBox.hidden = false;
    resultBox.innerHTML =
      '<div class="tm-verify-result">' +
        '<div class="tm-vr-head"><div><strong>' + esc(st.name) + '</strong> <span class="tm-stripe-pill">✓ Stripe Verified</span> <small>' + esc(st.domain) + (keyMasked ? ' · ' + esc(keyMasked) : '') + '</small></div><a class="tm-outline-btn" href="#">View on Leaderboard →</a></div>' +
        '<div class="tm-vr-grid">' +
          '<div><small>VERIFIED MRR</small><b>' + money(st.mrr) + '</b></div>' +
          '<div><small>REVENUE (30D)</small><b>' + money(st.revenue_30d) + '</b></div>' +
          '<div><small>ALL-TIME REVENUE</small><b>' + money(st.all_time_revenue) + (st.all_time_truncated ? '+' : '') + '</b></div>' +
          '<div><small>ACTIVE SUBS / MOM</small><b>' + Number(st.active_subscriptions || 0).toLocaleString('en-US') + ' · ' + growthTxt + '</b></div>' +
        '</div>' +
        (series.length
          ? '<div class="tm-bars-6m">' + series.map((b) => {
              const h = Math.max(8, Math.round(((Number(b.revenue_usd) || 0) / maxV) * 76));
              return '<div><small>' + money(b.revenue_usd) + '</small><i style="height:' + h + 'px"></i><span>' + esc(b.label || b.month) + '</span></div>';
            }).join('') + '</div>'
          : '') +
      '</div>';
  }

  async function loadMyConnections() {
    try {
      const r = await fetch('/api/v2/verified-revenue/mine', { credentials: 'same-origin', cache: 'no-store' });
      if (r.status === 401) {
        authBanner.hidden = false;
        myWrap.hidden = true;
        return;
      }
      authBanner.hidden = true;
      const d = await r.json();
      const rows = Array.isArray(d?.connections) ? d.connections : [];
      if (!rows.length) { myWrap.hidden = true; return; }
      myWrap.hidden = false;
      myList.innerHTML = rows.map((c) =>
        '<div class="tm-my-row">' +
          '<div><strong>' + esc(c.name) + '</strong> <span class="tm-stripe-pill">✓ Stripe</span><br><small>' + esc(c.domain) + ' · MRR ' + money(c.mrr) + ' · 30D ' + money(c.revenue_30d) + ' · ' + esc(c.key_masked || '') + '</small></div>' +
          '<div class="tm-my-actions"><button type="button" class="tm-outline-btn" data-tm-sync="' + esc(c.domain) + '">Sync now</button><button type="button" class="tm-outline-btn" data-tm-disc="' + esc(c.domain) + '">Disconnect</button></div>' +
        '</div>'
      ).join('');
      myList.querySelectorAll('[data-tm-sync]').forEach((btn) => {
        btn.onclick = async () => {
          btn.disabled = true; btn.textContent = 'Syncing…';
          try {
            const sr = await fetch('/api/v2/verified-revenue/stripe/sync', {
              method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ domain: btn.dataset.tmSync }),
            });
            const sd = await sr.json();
            if (!sr.ok || !sd.ok) throw new Error(sd?.error?.message || sd?.error || 'Sync failed');
            showStatus('Synced live metrics from Stripe for ' + sd.startup.domain + ' (MRR ' + money(sd.startup.mrr) + ').', false);
            renderVerifiedCard(sd.startup, sd.key_masked);
            loadMyConnections();
          } catch (e) { showStatus(e.message, true); }
          finally { btn.disabled = false; btn.textContent = 'Sync now'; }
        };
      });
      myList.querySelectorAll('[data-tm-disc]').forEach((btn) => {
        btn.onclick = async () => {
          btn.disabled = true;
          try {
            const dr = await fetch('/api/v2/verified-revenue/stripe/disconnect', {
              method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ domain: btn.dataset.tmDisc }),
            });
            const dd = await dr.json();
            if (!dr.ok || !dd.ok) throw new Error(dd?.error?.message || dd?.error || 'Disconnect failed');
            showStatus('Disconnected ' + btn.dataset.tmDisc + ' and erased encrypted API key.', false);
            loadMyConnections();
          } catch (e) { showStatus(e.message, true); btn.disabled = false; }
        };
      });
    } catch {}
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const payload = {
      startup_name: String(fd.get('startup_name') || '').trim(),
      domain: String(fd.get('domain') || '').trim(),
      category: String(fd.get('category') || 'AI products').trim(),
      founder_name: String(fd.get('founder_name') || '').trim(),
      tagline: String(fd.get('tagline') || '').trim(),
      api_key: String(fd.get('api_key') || '').trim(),
      asking_price_usd: fd.get('asking_price_usd') ? Number(fd.get('asking_price_usd')) : null,
      founded_month: String(fd.get('founded_month') || '').trim() || null,
      country_code: String(fd.get('country_code') || '').trim() || null,
      x_followers: fd.get('x_followers') ? Number(fd.get('x_followers')) : null,
      profit_margin_pct: fd.get('profit_margin_pct') ? Number(fd.get('profit_margin_pct')) : null,
    };
    submitBtn.disabled = true;
    submitBtn.textContent = 'Connecting to Stripe API…';
    statusBox.hidden = true;
    try {
      const res = await fetch('/api/v2/verified-revenue/stripe/connect', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        authBanner.hidden = false;
        showStatus('Please sign in first to verify and publish your startup.', true);
        window.LokaAccount?.open?.();
        return;
      }
      if (!res.ok || !data.ok) {
        throw new Error(data?.error?.message || data?.error || 'Stripe verification failed.');
      }
      form.querySelector('input[name="api_key"]').value = '';
      showStatus('Verified directly with Stripe API! Your startup is now live on the leaderboard.', false);
      renderVerifiedCard(data.startup, data.key_masked);
      loadMyConnections();
    } catch (err) {
      showStatus(err.message || 'Verification failed.', true);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Verify & Sync Revenue with Stripe →';
    }
  });

  loadMyConnections();
  window.scrollTo(0, 0);
}

const TM_TRADABLE_DOMAINS = new Set(['pingo.ai', 'sembly.ai', 'moltsets.com', 'gojiberry.ai']);
const TM_COUNTRY_FLAGS = {
  US: ['🇺🇸', 'United States'],
  AE: ['🇦🇪', 'United Arab Emirates'],
  SG: ['🇸🇬', 'Singapore'],
  GB: ['🇬🇧', 'United Kingdom'],
  CA: ['🇨🇦', 'Canada'],
  DE: ['🇩🇪', 'Germany'],
  FR: ['🇫🇷', 'France'],
  JP: ['🇯🇵', 'Japan'],
  KR: ['🇰🇷', 'South Korea'],
  CN: ['🇨🇳', 'China'],
  HK: ['🇭🇰', 'Hong Kong'],
  AU: ['🇦🇺', 'Australia'],
  IN: ['🇮🇳', 'India'],
  NL: ['🇳🇱', 'Netherlands'],
  IL: ['🇮🇱', 'Israel'],
  CH: ['🇨🇭', 'Switzerland'],
};
function tmGetVisitorId() {
  try {
    let v = localStorage.getItem('loka_profile_vid');
    if (!v || v.length < 8) {
      v = 'vid_' + (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : String(Math.random()).slice(2) + Date.now());
      localStorage.setItem('loka_profile_vid', v);
    }
    return v;
  } catch {
    if (!window.__lokaProfileVid) window.__lokaProfileVid = 'vid_' + String(Date.now()) + '_' + Math.random().toString(36).slice(2, 10);
    return window.__lokaProfileVid;
  }
}
function tmInferCountry(code, name, locationLabel) {
  const cc = String(code || '').toUpperCase();
  if (cc && TM_COUNTRY_FLAGS[cc]) return { flag: TM_COUNTRY_FLAGS[cc][0], label: name || TM_COUNTRY_FLAGS[cc][1] };
  const loc = String(locationLabel || name || '').trim();
  if (!loc) return { flag: '🌐', label: 'Global / Not disclosed' };
  const low = loc.toLowerCase();
  if (/united states|delaware|california|san francisco|new york|texas|austin|boston|seattle|\busa\b|\bu\.s\./i.test(low)) return { flag: '🇺🇸', label: loc };
  if (/united arab emirates|\buae\b|dubai|abu dhabi/i.test(low)) return { flag: '🇦🇪', label: loc };
  if (/singapore/i.test(low)) return { flag: '🇸🇬', label: loc };
  if (/united kingdom|\buk\b|london/i.test(low)) return { flag: '🇬🇧', label: loc };
  if (/canada|toronto|vancouver/i.test(low)) return { flag: '🇨🇦', label: loc };
  if (/japan|tokyo/i.test(low)) return { flag: '🇯🇵', label: loc };
  if (/korea|seoul/i.test(low)) return { flag: '🇰🇷', label: loc };
  if (/china|beijing|shanghai|shenzhen/i.test(low)) return { flag: '🇨🇳', label: loc };
  if (/hong kong/i.test(low)) return { flag: '🇭🇰', label: loc };
  if (/germany|berlin|munich/i.test(low)) return { flag: '🇩🇪', label: loc };
  if (/france|paris/i.test(low)) return { flag: '🇫🇷', label: loc };
  if (/australia|sydney|melbourne/i.test(low)) return { flag: '🇦🇺', label: loc };
  return { flag: '🌐', label: loc };
}
function tmFormatFoundedMonth(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return null;
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}
function tmFmtAxis(v) {
  const n = Number(v) || 0;
  if (n === 0) return '$0';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(n % 1e6 === 0 ? 0 : 1) + 'M';
  if (n >= 1000) return '$' + (n / 1000).toFixed(n >= 10000 || n % 1000 === 0 ? 0 : 1) + 'k';
  return '$' + Math.round(n);
}
function tmFmtUsd(n) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  return '$' + Math.round(Number(n)).toLocaleString('en-US');
}
function tmBuildMovingAvg(values, win) {
  return values.map((_, idx) => {
    const start = Math.max(0, idx - win + 1);
    const slice = values.slice(start, idx + 1);
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  });
}

async function renderTrustMrrCompanyDetail(rawId, route) {
  clearInterval(roundTimer);
  const domain = decodeURIComponent(String(rawId || '')).trim().toLowerCase();
  const visitorId = tmGetVisitorId();
  app.innerHTML =
    '<div class="tm-detail-shell">' +
      '<div class="tm-detail-loading">Loading verified revenue profile…</div>' +
    '</div>';
  delete app.dataset.surface;

  const [discRes, vrcRes, boardRes, pubVrcRes] = await Promise.all([
    fetch('/api/discovery/' + encodeURIComponent(domain)).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch('/api/v2/verified-revenue/startup?domain=' + encodeURIComponent(domain) + '&visitor_id=' + encodeURIComponent(visitorId), {
      credentials: 'same-origin',
      cache: 'no-store',
    }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch('/api/discovery').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch('/api/v2/verified-revenue/public', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  if (location.hash !== route) return;

  const discProject = discRes?.project || null;
  const vrcStartup = vrcRes?.startup || null;
  if (!discProject && !vrcStartup) {
    app.innerHTML =
      '<div class="tm-detail-shell">' +
        '<a class="tm-back-link" href="#">← Back to leaderboard</a>' +
        '<div class="tm-verify-card"><h2>Company not found</h2><p>No verified or public profile exists for <code>' + esc(domain) + '</code>.</p></div>' +
      '</div>';
    return;
  }

  // Merge live Stripe-verified data over public discovery metadata
  const p = {
    domain,
    name: vrcStartup?.name || discProject?.name || domain,
    description: vrcStartup?.description || discProject?.description || '',
    category: vrcStartup?.category || discProject?.category || 'AI SaaS',
    url: discProject?.url || 'https://' + domain,
    founder: vrcStartup?.founder || discProject?.founder || '',
    founder_x: vrcStartup?.founder_x || discProject?.x_handle || '',
    founder_source: discProject?.founder_source || (vrcStartup?.founder_x ? 'https://x.com/' + vrcStartup.founder_x : ''),
    x_followers: vrcStartup?.x_followers ?? null,
    founded_month: vrcStartup?.founded_month || null,
    country_code: vrcStartup?.country_code || discProject?.country_code || null,
    country_name: vrcStartup?.country_name || null,
    location_label: discProject?.location_label || '',
    location_source: discProject?.location_source || '',
    mrr: vrcStartup?.mrr ?? discProject?.mrr ?? null,
    revenue_30d: vrcStartup?.revenue_30d ?? null,
    prev_revenue_30d: vrcStartup?.prev_revenue_30d ?? null,
    all_time_revenue: vrcStartup?.all_time_revenue ?? null,
    all_time_truncated: Boolean(vrcStartup?.all_time_truncated),
    growth: vrcStartup?.growth ?? discProject?.growth ?? null,
    growth_period: discProject?.growth_period || '',
    active_subscriptions: vrcStartup?.active_subscriptions ?? null,
    asking_price: vrcStartup?.asking_price ?? null,
    multiple_arr: vrcStartup?.multiple_arr ?? null,
    has_profit_margin: Boolean(vrcStartup?.has_profit_margin),
    profit_margin_pct: vrcStartup?.profit_margin_pct ?? null,
    verified_stripe: Boolean(vrcStartup?.verified),
    metric_date: vrcStartup?.metric_date || discProject?.metric_date?.slice(0, 10) || null,
    metric_source: discProject?.metric_source || null,
    daily_series: Array.isArray(vrcStartup?.daily_series) ? vrcStartup.daily_series : [],
    monthly_series: Array.isArray(vrcStartup?.monthly_series) ? vrcStartup.monthly_series : [],
    history: Array.isArray(discRes?.history) ? discRes.history : [],
    operating: Array.isArray(discRes?.operating) ? discRes.operating : [],
    logo_url: discProject?.logo_url || '',
    founder_avatars: discProject?.founder_avatars || null,
    founder_avatar: discProject?.founder_avatar || '',
  };
  if (p.domain === 'larkagents.com' && !p.verified_stripe) {
    p.mrr = null;
    p.history = [];
  }

  // Compute real rank across combined leaderboard
  const allMap = new Map();
  for (const row of (boardRes?.projects || [])) {
    if (row?.domain) allMap.set(row.domain.toLowerCase(), Number(row.mrr) || 0);
  }
  for (const row of (pubVrcRes?.startups || [])) {
    if (row?.domain) allMap.set(row.domain.toLowerCase(), Number(row.mrr) || 0);
  }
  const rankedList = [...allMap.entries()].sort((a, b) => b[1] - a[1]);
  const rankIdx = rankedList.findIndex(([d]) => d === domain);
  const rankNumber = rankIdx >= 0 ? rankIdx + 1 : vrcStartup?.rank || null;

  const engagement = {
    view_count: Number(vrcRes?.engagement?.view_count || 0),
    interested_count: Number(vrcRes?.engagement?.interested_count || 0),
    save_count: Number(vrcRes?.engagement?.save_count || 0),
    viewer_saved: Boolean(vrcRes?.engagement?.viewer_saved),
    viewer_interested: Boolean(vrcRes?.engagement?.viewer_interested),
  };

  // Fire real page view increment in Postgres (non-blocking)
  fetch('/api/v2/verified-revenue/startup/view', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ domain }),
  })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d || !d.ok) return;
      engagement.view_count = Number(d.view_count || engagement.view_count);
      const el = document.getElementById('tmViewCountText');
      if (el) el.textContent = engagement.view_count.toLocaleString('en-US') + ' people saw this';
    })
    .catch(() => {});

  // Normalize available chart series (100% real data only)
  const daily60 = p.daily_series.length >= 60 ? p.daily_series : [];
  const last30Daily = daily60.length === 60 ? daily60.slice(30) : [];
  const prev30Daily = daily60.length === 60 ? daily60.slice(0, 30) : [];
  const monthly12 = p.monthly_series.length ? p.monthly_series : [];
  const discExtra = TM_PUBLIC_DISCLOSURES[domain] || { points: [], highlight: null };
  const rawDisclosed = [
    ...(discExtra.points || []),
    ...(p.history || [])
      .filter((pt) => Number.isFinite(Number(pt.amount)) && Number(pt.amount) > 0)
      .map((pt) => ({
        date: String(pt.period || ''),
        label: String(pt.period || '').slice(0, 10),
        revenue_usd: Number(pt.amount),
        basis: pt.basis || 'Disclosed MRR',
      })),
  ];
  const seenDates = new Set();
  const disclosedPoints = rawDisclosed
    .filter((pt) => {
      const key = pt.date.slice(0, 7) + ':' + Math.round(pt.revenue_usd);
      if (seenDates.has(key)) return false;
      seenDates.add(key);
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const hasDaily = last30Daily.length > 0;
  const hasMonthly = monthly12.length > 0;
  const defaultRange = hasDaily ? '30d' : hasMonthly ? '6m' : 'disclosed';
  const defaultMetric = hasDaily ? 'revenue' : 'mrr';

  const chartState = {
    metric: defaultMetric,
    range: defaultRange,
    comparePrev: hasDaily,
    trendView: false,
    chartStyle: 'classic',
  };

  const country = tmInferCountry(p.country_code, p.country_name, p.location_label);
  const foundedText = tmFormatFoundedMonth(p.founded_month) || 'Not disclosed';
  const isForSale = Number.isFinite(Number(p.asking_price)) && Number(p.asking_price) > 0;
  const annualized = Math.max(Number(p.mrr) || 0, Number(p.revenue_30d) || 0) * 12;
  const multiple = p.multiple_arr ?? (isForSale && annualized > 0 ? Number((p.asking_price / annualized).toFixed(1)) : null);
  const isTradable = TM_TRADABLE_DOMAINS.has(domain);

  const logoHtml = typeof companyLogo === 'function' ? companyLogo(p) : '<span class="tm-detail-mono">' + esc(p.name.slice(0, 1).toUpperCase()) + '</span>';
  const founderAvatarHtml =
    typeof founderFaces === 'function' && (p.founder_avatars || p.founder_avatar)
      ? founderFaces(p)
      : '<span class="tm-founder-dot">' + esc((p.founder || 'F').slice(0, 1).toUpperCase()) + '</span>';

  const mrrSub = p.verified_stripe
    ? Number(p.active_subscriptions || 0).toLocaleString('en-US') + ' active subscriptions'
    : discExtra.highlight
      ? esc(discExtra.highlight)
      : p.metric_date
        ? 'Verified disclosure · ' + esc(p.metric_date)
        : 'Verified operating MRR';

  const founderSub =
    p.x_followers != null
      ? Number(p.x_followers).toLocaleString('en-US') + ' followers on 𝕏'
      : p.founder_x
        ? '@' + esc(p.founder_x) + ' on 𝕏'
        : p.founder_source
          ? 'Verified public source ↗'
          : 'Founder on record';

  const allTimeDisplay =
    p.all_time_revenue != null && p.all_time_revenue > 0
      ? tmFmtUsd(p.all_time_revenue) + (p.all_time_truncated ? '+' : '')
      : 'Not disclosed';

  const rankSub = rankNumber ? 'Ranked #' + rankNumber + ' on Loka' : 'Verified startup directory';

  // Sources list for audit provenance
  const extLink = (href, txt) => '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(txt) + ' ↗</a>';
  const sourceItems = [];
  if (p.verified_stripe) sourceItems.push('<div><dt>Revenue verification</dt><dd>Stripe Read-Only Restricted API · Synced ' + esc(p.metric_date || 'today') + '</dd></div>');
  else if (p.metric_source) sourceItems.push('<div><dt>Financial disclosure</dt><dd>' + extLink(p.metric_source, new URL(p.metric_source).hostname) + (p.metric_date ? ' · ' + esc(p.metric_date) : '') + '</dd></div>');
  if (p.founder_source) sourceItems.push('<div><dt>Founder record</dt><dd>' + extLink(p.founder_source, p.founder || 'Source') + '</dd></div>');
  if (p.location_source) sourceItems.push('<div><dt>Operating location</dt><dd>' + extLink(p.location_source, p.location_label || country.label) + '</dd></div>');
  sourceItems.push('<div><dt>Official website</dt><dd>' + extLink(p.url, p.domain) + '</dd></div>');

  app.innerHTML =
    '<article class="tm-detail-shell">' +
      '<div class="tm-detail-top">' +
        '<div class="tm-detail-brand">' +
          '<a class="tm-detail-back" href="#" aria-label="Back to leaderboard">←</a>' +
          '<div class="tm-detail-logo">' + logoHtml + '</div>' +
          '<div class="tm-detail-titles">' +
            '<div class="tm-detail-name-row">' +
              '<h1>' + esc(p.name) + '</h1>' +
              (p.verified_stripe ? '<span class="tm-stripe-pill">✓ Stripe</span>' : '') +
              '<span class="tm-detail-cat">' + esc(p.category) + '</span>' +
            '</div>' +
            (p.description ? '<p class="tm-detail-desc">' + esc(p.description) + '</p>' : '') +
          '</div>' +
        '</div>' +
        '<div class="tm-detail-top-actions">' +
          '<button type="button" class="tm-detail-ghost-btn" id="tmShareBtn">↗ Share</button>' +
          '<a class="tm-detail-ghost-btn" href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer">Visit ↗</a>' +
        '</div>' +
      '</div>' +

      '<section class="tm-sale-banner' + (isForSale ? ' is-for-sale' : '') + '">' +
        '<div class="tm-sale-left">' +
          '<div class="tm-sale-headline">' +
            (isForSale
              ? 'This startup is for sale. Asking price: <strong>' + tmFmtUsd(p.asking_price) + '</strong>'
              : '<strong>' + esc(p.name) + '</strong> · ' + (p.verified_stripe ? 'Stripe-verified revenue profile' : 'Verified operating revenue profile')) +
          '</div>' +
          '<div class="tm-sale-pills">' +
            (multiple ? '<span class="tm-sale-pill">↗ ' + esc(multiple) + 'x revenue</span>' : '') +
            (isTradable ? '<span class="tm-sale-pill">⚡ Live on Match Engine</span>' : '') +
            '<span class="tm-sale-pill">👁 <span id="tmViewCountText">' + engagement.view_count.toLocaleString('en-US') + ' people saw this</span></span>' +
            '<span class="tm-sale-pill">🤝 <span id="tmInterestCountText">' + engagement.interested_count.toLocaleString('en-US') + ' ' + (engagement.interested_count === 1 ? 'buyer' : 'buyers') + ' interested</span></span>' +
          '</div>' +
        '</div>' +
        '<div class="tm-sale-actions">' +
          (isTradable
            ? '<a class="tm-banner-btn" href="/match">⇄ Trade</a>'
            : '<a class="tm-banner-btn" href="#add-startup">✓ Verify</a>') +
          '<button type="button" class="tm-banner-btn' + (engagement.viewer_saved ? ' is-saved' : '') + '" id="tmSaveBtn">' + (engagement.viewer_saved ? '♥ Saved' : '♡ Save') + '</button>' +
          '<button type="button" class="tm-contact-seller-btn" id="tmContactSellerBtn">' + (isForSale ? '✉ Contact Seller' : '✉ Contact Founder') + '</button>' +
        '</div>' +
      '</section>' +

      '<div id="tmContactDrawer" class="tm-contact-drawer" hidden>' +
        '<div class="tm-contact-drawer-head"><strong>' + (isForSale ? 'Express buyer interest & contact seller' : 'Contact founder / express interest') + '</strong><button type="button" class="tm-drawer-close" id="tmCloseDrawer">✕</button></div>' +
        '<form id="tmInterestForm" class="tm-interest-form">' +
          '<input name="note" maxlength="360" required placeholder="Share your acquisition budget, mandate, or questions for ' + esc(p.name) + '…">' +
          '<button type="submit" class="tm-contact-seller-btn" id="tmInterestSubmit">Send Interest →</button>' +
        '</form>' +
        '<div id="tmInterestStatus" class="tm-interest-status" hidden></div>' +
      '</div>' +

      '<section class="tm-kpi-4grid">' +
        '<div class="tm-kpi-card">' +
          '<div class="tm-kpi-label">All-time revenue</div>' +
          '<div class="tm-kpi-value">' + esc(allTimeDisplay) + '</div>' +
          '<div class="tm-kpi-sub">' + esc(rankSub) + '</div>' +
        '</div>' +
        '<div class="tm-kpi-card">' +
          '<div class="tm-kpi-label">MRR <span class="tm-info-dot" title="Monthly recurring revenue normalized to USD">i</span></div>' +
          '<div class="tm-kpi-value">' + (p.mrr != null ? tmFmtUsd(p.mrr) : '—') + '</div>' +
          '<div class="tm-kpi-sub">' + mrrSub + '</div>' +
        '</div>' +
        '<div class="tm-kpi-card">' +
          '<div class="tm-kpi-label">Founder</div>' +
          '<div class="tm-kpi-founder">' +
            founderAvatarHtml +
            (p.founder_source
              ? '<a href="' + esc(p.founder_source) + '" target="_blank" rel="noopener noreferrer">' + esc(p.founder || 'Not disclosed') + '</a>'
              : '<span>' + esc(p.founder || 'Not disclosed') + '</span>') +
          '</div>' +
          '<div class="tm-kpi-sub">' + founderSub + '</div>' +
        '</div>' +
        '<div class="tm-kpi-card">' +
          '<div class="tm-kpi-label">Founded</div>' +
          '<div class="tm-kpi-value tm-kpi-founded">' + esc(foundedText) + '</div>' +
          '<div class="tm-kpi-sub">' + esc(country.flag + ' ' + country.label) + '</div>' +
        '</div>' +
      '</section>' +

      '<section class="tm-chart-card">' +
        '<div class="tm-chart-head">' +
          '<div class="tm-chart-headline">' +
            '<b id="tmChartTotal">—</b>' +
            '<span id="tmChartDelta" class="tm-chart-delta"></span>' +
            '<button type="button" class="tm-margin-pill" id="tmMarginBtn">' +
              (p.profit_margin_pct != null
                ? '<span>' + esc(p.profit_margin_pct) + '% profit margin</span>'
                : p.has_profit_margin
                  ? '<span class="tm-blur-num">68%</span><span>profit margin 🔒</span>'
                  : '<span>Margin not disclosed 🔒</span>') +
            '</button>' +
          '</div>' +
          '<div class="tm-chart-controls">' +
            '<select id="tmChartMetric" class="tm-select" aria-label="Metric">' +
              '<option value="revenue"' + (chartState.metric === 'revenue' ? ' selected' : '') + '>● Revenue</option>' +
              '<option value="mrr"' + (chartState.metric === 'mrr' ? ' selected' : '') + '>● MRR</option>' +
            '</select>' +
            '<select id="tmChartRange" class="tm-select" aria-label="Time range">' +
              (hasDaily ? '<option value="30d"' + (chartState.range === '30d' ? ' selected' : '') + '>Last 30 days</option>' : '') +
              (hasMonthly ? '<option value="6m"' + (chartState.range === '6m' ? ' selected' : '') + '>Last 6 months</option>' : '') +
              (hasMonthly ? '<option value="12m"' + (chartState.range === '12m' ? ' selected' : '') + '>Last 12 months</option>' : '') +
              '<option value="disclosed"' + (chartState.range === 'disclosed' ? ' selected' : '') + '>' + (hasDaily ? 'Disclosed history' : 'All disclosed') + '</option>' +
            '</select>' +
          '</div>' +
        '</div>' +
        '<div id="tmChartStage" class="tm-chart-stage"></div>' +
        '<div id="tmChartNote" class="tm-chart-note"></div>' +
        '<div class="tm-chart-foot">' +
          '<div class="tm-chart-toggles">' +
            '<label class="tm-switch"><input type="checkbox" id="tmTogglePrev"' + (chartState.comparePrev ? ' checked' : '') + '><i></i><span>Compare previous period</span></label>' +
            '<label class="tm-switch"><input type="checkbox" id="tmToggleTrend"><i></i><span>Trend view</span></label>' +
          '</div>' +
          '<button type="button" class="tm-style-btn" id="tmStyleBtn">∿ Classic</button>' +
        '</div>' +
      '</section>' +

      '<section class="tm-provenance-card">' +
        '<div class="tm-prov-head"><h2>Verified data sources</h2><a class="tm-outline-btn" href="#add-startup">Connect / Sync Stripe →</a></div>' +
        '<dl class="tm-prov-grid">' + sourceItems.join('') + '</dl>' +
      '</section>' +
    '</article>';

  // Wire Share, Save, Margin lock & Contact Seller drawer
  const shareBtn = document.getElementById('tmShareBtn');
  if (shareBtn) {
    shareBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        shareBtn.textContent = '✓ Copied';
        setTimeout(() => { shareBtn.textContent = '↗ Share'; }, 1800);
      } catch {
        shareBtn.textContent = 'Link ready';
      }
    };
  }

  const saveBtn = document.getElementById('tmSaveBtn');
  if (saveBtn) {
    saveBtn.onclick = async () => {
      saveBtn.disabled = true;
      try {
        const r = await fetch('/api/v2/verified-revenue/startup/action', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ domain, action: 'saved', visitor_id: visitorId, toggle: true }),
        });
        const d = await r.json();
        if (r.ok && d.ok) {
          engagement.viewer_saved = Boolean(d.active);
          saveBtn.classList.toggle('is-saved', engagement.viewer_saved);
          saveBtn.textContent = engagement.viewer_saved ? '♥ Saved' : '♡ Save';
        }
      } catch {}
      saveBtn.disabled = false;
    };
  }

  const marginBtn = document.getElementById('tmMarginBtn');
  if (marginBtn && p.profit_margin_pct == null) {
    marginBtn.onclick = () => {
      if (p.has_profit_margin && window.LokaAccount?.open) {
        window.LokaAccount.open();
      } else {
        location.hash = '#add-startup';
      }
    };
  }

  const drawer = document.getElementById('tmContactDrawer');
  document.getElementById('tmContactSellerBtn')?.addEventListener('click', () => {
    drawer.hidden = !drawer.hidden;
    if (!drawer.hidden) drawer.querySelector('input')?.focus();
  });
  document.getElementById('tmCloseDrawer')?.addEventListener('click', () => {
    drawer.hidden = true;
  });

  const interestForm = document.getElementById('tmInterestForm');
  const interestStatus = document.getElementById('tmInterestStatus');
  if (interestForm) {
    interestForm.onsubmit = async (e) => {
      e.preventDefault();
      const note = String(new FormData(interestForm).get('note') || '').trim();
      const submit = document.getElementById('tmInterestSubmit');
      submit.disabled = true;
      try {
        const r = await fetch('/api/v2/verified-revenue/startup/action', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ domain, action: 'interested', visitor_id: visitorId, note }),
        });
        const d = await r.json();
        if (!r.ok || !d.ok) throw new Error(d?.error?.message || 'Unable to send interest');
        engagement.interested_count = Number(d.interested_count || engagement.interested_count + 1);
        const cntEl = document.getElementById('tmInterestCountText');
        if (cntEl) cntEl.textContent = engagement.interested_count.toLocaleString('en-US') + ' ' + (engagement.interested_count === 1 ? 'buyer' : 'buyers') + ' interested';
        interestStatus.hidden = false;
        interestStatus.className = 'tm-interest-status is-ok';
        interestStatus.textContent = 'Interest recorded for ' + p.name + '. Our deal desk & founder record have been updated.';
        interestForm.reset();
      } catch (err) {
        interestStatus.hidden = false;
        interestStatus.className = 'tm-interest-status is-err';
        interestStatus.textContent = err.message || 'Could not submit inquiry.';
      } finally {
        submit.disabled = false;
      }
    };
  }

  // Interactive Chart Renderer
  const stage = document.getElementById('tmChartStage');
  const totalEl = document.getElementById('tmChartTotal');
  const deltaEl = document.getElementById('tmChartDelta');
  const noteEl = document.getElementById('tmChartNote');
  const metricSel = document.getElementById('tmChartMetric');
  const rangeSel = document.getElementById('tmChartRange');
  const prevToggle = document.getElementById('tmTogglePrev');
  const trendToggle = document.getElementById('tmToggleTrend');
  const styleBtn = document.getElementById('tmStyleBtn');

  function getActiveSeries() {
    if (chartState.range === '30d' && last30Daily.length) {
      const cur = last30Daily.map((d) => ({ label: d.label, date: d.date, value: Number(d.revenue_usd) || 0 }));
      const prev = prev30Daily.map((d) => ({ label: d.label, date: d.date, value: Number(d.revenue_usd) || 0 }));
      const curSum = cur.reduce((s, d) => s + d.value, 0);
      const prevSum = prev.reduce((s, d) => s + d.value, 0);
      const delta = prevSum >= 1 ? Number((((curSum - prevSum) / prevSum) * 100).toFixed(1)) : p.growth;
      return {
        primary: cur,
        previous: prev,
        headlineValue: chartState.metric === 'mrr' && p.mrr != null ? p.mrr : curSum,
        deltaPct: delta,
        isDaily: true,
        note: 'Live daily revenue pulled directly from Stripe read-only API (net of refunds, UTC).',
      };
    }
    if ((chartState.range === '6m' || chartState.range === '12m') && monthly12.length) {
      const slice = chartState.range === '6m' ? monthly12.slice(-6) : monthly12;
      const cur = slice.map((m) => ({ label: m.label || m.month, date: m.month, value: Number(m.revenue_usd) || 0 }));
      const prevSlice = chartState.range === '6m' ? monthly12.slice(0, 6) : [];
      const prev = prevSlice.length === cur.length ? prevSlice.map((m) => ({ label: m.label || m.month, date: m.month, value: Number(m.revenue_usd) || 0 })) : [];
      const curSum = cur.reduce((s, d) => s + d.value, 0);
      const prevSum = prev.reduce((s, d) => s + d.value, 0);
      const delta = prevSum >= 1 ? Number((((curSum - prevSum) / prevSum) * 100).toFixed(1)) : p.growth;
      return {
        primary: cur,
        previous: prev,
        headlineValue: chartState.metric === 'mrr' && p.mrr != null ? p.mrr : curSum,
        deltaPct: delta,
        isDaily: false,
        note: 'Verified monthly Stripe revenue totals (' + slice.length + ' months).',
      };
    }
    const pts = disclosedPoints.length
      ? disclosedPoints.map((d) => ({ label: d.label, date: d.date, value: d.revenue_usd }))
      : p.mrr != null
        ? [{ label: p.metric_date || 'Latest', date: p.metric_date || 'Latest', value: Number(p.mrr) }]
        : [];
    return {
      primary: pts,
      previous: [],
      headlineValue: p.mrr != null ? Number(p.mrr) : (pts.length ? pts[pts.length - 1].value : null),
      deltaPct: p.growth,
      isDaily: false,
      note: p.verified_stripe
        ? 'Verified Stripe historical figures.'
        : 'Showing verified public disclosures. Founders can connect a read-only Stripe key to unlock live 30-day daily charts & period comparison.',
    };
  }

  function renderChart() {
    const model = getActiveSeries();
    totalEl.textContent = model.headlineValue != null ? tmFmtUsd(model.headlineValue) : '—';
    if (model.deltaPct != null && Number.isFinite(Number(model.deltaPct))) {
      const up = Number(model.deltaPct) >= 0;
      deltaEl.className = 'tm-chart-delta ' + (up ? 'is-up' : 'is-down');
      deltaEl.innerHTML = (up ? '↑ ' : '↓ ') + Math.abs(Number(model.deltaPct)) + '% <span>vs. prev period</span>';
    } else {
      deltaEl.className = 'tm-chart-delta is-muted';
      deltaEl.textContent = '';
    }
    noteEl.innerHTML = esc(model.note) + (!p.verified_stripe ? ' <a href="#add-startup">Connect Stripe →</a>' : '');

    const primary = model.primary;
    const prev = chartState.comparePrev && model.previous.length === primary.length ? model.previous : [];
    prevToggle.disabled = model.previous.length !== primary.length;

    if (!primary.length) {
      stage.innerHTML = '<div class="tm-chart-empty">No time-series revenue data disclosed yet.</div>';
      return;
    }

    const rawVals = primary.map((d) => d.value);
    const displayVals = chartState.trendView && rawVals.length >= 3 ? tmBuildMovingAvg(rawVals, Math.min(5, rawVals.length)) : rawVals;
    const prevVals = prev.map((d) => d.value);
    const maxVal = Math.max(...displayVals, ...prevVals, 10);
    const niceMax = Math.ceil((maxVal * 1.12) / 10) * 10;

    const W = 860, H = 290, padL = 54, padR = 16, padT = 18, padB = 34;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const xAt = (i, len) => padL + (len <= 1 ? plotW / 2 : (i / (len - 1)) * plotW);
    const yAt = (v) => padT + plotH - (Math.max(0, v) / niceMax) * plotH;

    // Gridlines (4 intervals = 5 ticks)
    let gridSvg = '';
    for (let t = 0; t <= 4; t++) {
      const val = (niceMax / 4) * t;
      const y = yAt(val);
      gridSvg += '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="#ececec" stroke-width="1"/>';
      gridSvg += '<text x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" class="tm-axis-txt">' + esc(tmFmtAxis(val)) + '</text>';
    }

    // X-axis labels (up to 10 evenly spaced)
    const step = Math.max(1, Math.ceil(primary.length / 9));
    let xSvg = '';
    for (let i = 0; i < primary.length; i += step) {
      xSvg += '<text x="' + xAt(i, primary.length).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle" class="tm-axis-txt">' + esc(primary[i].label) + '</text>';
    }
    if ((primary.length - 1) % step !== 0 && primary.length > 1) {
      xSvg += '<text x="' + xAt(primary.length - 1, primary.length).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="end" class="tm-axis-txt">' + esc(primary[primary.length - 1].label) + '</text>';
    }

    let seriesSvg = '';
    if (chartState.chartStyle === 'bars') {
      const bw = Math.max(6, Math.min(34, (plotW / Math.max(primary.length, 1)) * 0.62));
      for (let i = 0; i < primary.length; i++) {
        const cx = xAt(i, primary.length);
        const y = yAt(displayVals[i]);
        const h = Math.max(2, padT + plotH - y);
        if (prevVals.length) {
          const py = yAt(prevVals[i]);
          const ph = Math.max(1, padT + plotH - py);
          seriesSvg += '<rect x="' + (cx - bw * 0.5).toFixed(1) + '" y="' + py.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + ph.toFixed(1) + '" rx="3" fill="rgba(156,163,175,0.22)"/>';
        }
        seriesSvg += '<rect x="' + (cx - bw * 0.42).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (bw * 0.84).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3" fill="#4f63d2" opacity="0.88"/>';
      }
    } else {
      // Previous period dashed comparison line + light gray area
      if (prevVals.length > 1) {
        const pPts = prevVals.map((v, i) => xAt(i, prevVals.length).toFixed(1) + ',' + yAt(v).toFixed(1));
        const pArea = 'M' + xAt(0, prevVals.length).toFixed(1) + ',' + (padT + plotH) + ' L' + pPts.join(' L') + ' L' + xAt(prevVals.length - 1, prevVals.length).toFixed(1) + ',' + (padT + plotH) + ' Z';
        seriesSvg += '<path d="' + pArea + '" fill="rgba(156,163,175,0.10)"/>';
        seriesSvg += '<polyline points="' + pPts.join(' ') + '" fill="none" stroke="#9ca3af" stroke-width="1.4" stroke-dasharray="4 4"/>';
      }

      // Primary area + solid blue line (with dashed final segment for live daily series)
      if (displayVals.length === 1) {
        const cx = xAt(0, 1), cy = yAt(displayVals[0]);
        seriesSvg += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="6" fill="#4f63d2"/><text x="' + cx.toFixed(1) + '" y="' + (cy - 12).toFixed(1) + '" text-anchor="middle" class="tm-pt-lbl">' + esc(tmFmtUsd(displayVals[0])) + '</text>';
      } else {
        const pts = displayVals.map((v, i) => xAt(i, displayVals.length).toFixed(1) + ',' + yAt(v).toFixed(1));
        const areaD = 'M' + xAt(0, displayVals.length).toFixed(1) + ',' + (padT + plotH) + ' L' + pts.join(' L') + ' L' + xAt(displayVals.length - 1, displayVals.length).toFixed(1) + ',' + (padT + plotH) + ' Z';
        seriesSvg += '<path d="' + areaD + '" fill="url(#tmBlueGrad)"/>';
        if (model.isDaily && pts.length > 2) {
          seriesSvg += '<polyline points="' + pts.slice(0, -1).join(' ') + '" fill="none" stroke="#4f63d2" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
          seriesSvg += '<polyline points="' + pts.slice(-2).join(' ') + '" fill="none" stroke="#4f63d2" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round"/>';
        } else {
          seriesSvg += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#4f63d2" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
          for (let i = 0; i < displayVals.length; i++) {
            seriesSvg += '<circle cx="' + xAt(i, displayVals.length).toFixed(1) + '" cy="' + yAt(displayVals[i]).toFixed(1) + '" r="3.5" fill="#4f63d2" stroke="#ffffff" stroke-width="1.5"/>';
          }
        }
      }
    }

    // Hover hit zones
    let hitSvg = '';
    const sliceW = primary.length > 1 ? plotW / (primary.length - 1) : plotW;
    for (let i = 0; i < primary.length; i++) {
      const cx = xAt(i, primary.length);
      hitSvg += '<rect class="tm-hit" data-idx="' + i + '" x="' + Math.max(padL, cx - sliceW / 2).toFixed(1) + '" y="' + padT + '" width="' + sliceW.toFixed(1) + '" height="' + plotH + '" fill="transparent"/>';
    }

    stage.innerHTML =
      '<div class="tm-svg-wrap">' +
        '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" class="tm-chart-svg">' +
          '<defs><linearGradient id="tmBlueGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#4f63d2" stop-opacity="0.24"/><stop offset="100%" stop-color="#4f63d2" stop-opacity="0.01"/></linearGradient></defs>' +
          gridSvg + xSvg + seriesSvg +
          '<line id="tmHoverLine" x1="0" y1="' + padT + '" x2="0" y2="' + (padT + plotH) + '" stroke="#4f63d2" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>' +
          '<circle id="tmHoverDot" cx="0" cy="0" r="4.5" fill="#4f63d2" stroke="#ffffff" stroke-width="2" opacity="0"/>' +
          hitSvg +
        '</svg>' +
        '<div id="tmChartTip" class="tm-chart-tip" hidden></div>' +
      '</div>';

    const tip = document.getElementById('tmChartTip');
    const hLine = document.getElementById('tmHoverLine');
    const hDot = document.getElementById('tmHoverDot');
    stage.querySelectorAll('.tm-hit').forEach((rect) => {
      rect.addEventListener('mouseenter', () => {
        const idx = Number(rect.dataset.idx);
        const cur = primary[idx];
        const prevItem = prev[idx];
        const cx = xAt(idx, primary.length);
        const cy = yAt(displayVals[idx]);
        hLine.setAttribute('x1', cx.toFixed(1));
        hLine.setAttribute('x2', cx.toFixed(1));
        hLine.setAttribute('opacity', '0.65');
        hDot.setAttribute('cx', cx.toFixed(1));
        hDot.setAttribute('cy', cy.toFixed(1));
        hDot.setAttribute('opacity', '1');
        tip.hidden = false;
        tip.innerHTML =
          '<strong>' + esc(cur.date || cur.label) + '</strong>' +
          '<div><span class="tm-tip-dot is-cur"></span>Current: <b>' + tmFmtUsd(cur.value) + '</b></div>' +
          (prevItem ? '<div><span class="tm-tip-dot is-prev"></span>Prev (' + esc(prevItem.label) + '): <b>' + tmFmtUsd(prevItem.value) + '</b></div>' : '');
        const pctX = (cx / W) * 100;
        tip.style.left = Math.min(78, Math.max(4, pctX)) + '%';
      });
    });
    stage.addEventListener('mouseleave', () => {
      if (tip) tip.hidden = true;
      if (hLine) hLine.setAttribute('opacity', '0');
      if (hDot) hDot.setAttribute('opacity', '0');
    });
  }

  metricSel.onchange = () => { chartState.metric = metricSel.value; renderChart(); };
  rangeSel.onchange = () => { chartState.range = rangeSel.value; renderChart(); };
  prevToggle.onchange = () => { chartState.comparePrev = prevToggle.checked; renderChart(); };
  trendToggle.onchange = () => { chartState.trendView = trendToggle.checked; renderChart(); };
  styleBtn.onclick = () => {
    chartState.chartStyle = chartState.chartStyle === 'classic' ? 'bars' : 'classic';
    styleBtn.textContent = chartState.chartStyle === 'classic' ? '∿ Classic' : '▥ Bars';
    renderChart();
  };

  renderChart();
  window.scrollTo(0, 0);
}

render = function () {
  if(location.hash === '#valuations') {
    clearInterval(roundTimer);
    companyValuations();
  } else if (location.hash === '#add-startup') {
    renderAddStartupVerifyPage();
  } else if (location.hash.startsWith('#company/')) {
    const targetDomain = location.hash.slice('#company/'.length).split('/')[0];
    renderTrustMrrCompanyDetail(targetDomain, location.hash);
  } else if (location.hash === '#fees') {
    clearInterval(roundTimer);
    shell('Fee calculator', panel(
      '<p><strong>Limited-Time Launch Promo:</strong> <strong>0% Seller Fee</strong> (sellers keep 100% of sale proceeds). Standard 3% closing fee is paid by the buyer side — covering live screen verification, net cash flow audit &amp; escrow closing. Financing fees are agreed per mandate.</p>' +
      '<label>Deal size in USD <input type="number" min="0" id="fee" value="100000"></label><p id="calc"></p>'
    ));
    const feeEl = document.getElementById('fee'), calcEl = document.getElementById('calc');
    const updateFee = () => {
      const amt = Math.max(0, +feeEl.value || 0);
      calcEl.textContent = 'Seller fee (Limited-Time Promo): $0 (0%) · Buyer closing fee (3%): ' + fmt(amt * 0.03) + ' (covers live verification, net cash flow audit & escrow closing). Financing fees are agreed per mandate.';
    };
    feeEl.oninput = updateFee;
    updateFee();
    app.insertAdjacentHTML('beforeend', footer);
    window.scrollTo(0, 0);
  } else {
    renderUpstreamExchange();
    cleanHomeNonTrustMrrSections();
  }
};
if (location.hash === '#valuations' || location.hash === '#add-startup' || location.hash === '#fees' || location.hash.startsWith('#company/')) render();
else cleanHomeNonTrustMrrSections();
`);
const pageStyles=section(html,'.market-pricing-nav{','</style>');
// The upstream page has inline styles after its body and embedded fonts.
// A scoped layer of specificity lets these styles apply at first paint.
const publicStyles=[
  pageStyles,...['exchange-pricing.css','company-market-detail.css','leaderboard-valuation.css','matching-agent.css']
    .map(file=>read(resolve(web,file)))
].join('\n');
writeFileSync(resolve(out,'exchange-value-ui.css'),'html:root {\n'+publicStyles+'\n}');
for(const file of [
  'exchange-pricing.js','exchange-twin.js','exchange-twin.css','company-contacts.json',
  'agent-conversational-bridge.js','agent-conversational-bridge.css',
  'loka-plex.css','production-account.css','production-account.js',
  'debt-desk.html','debt-desk.css','debt-desk.js',
  'match.html','match.css','match.js'
])
  copyFileSync(resolve(web,file),resolve(out,file));
// Remove only retired generated files. Unexpected content stops the build.
for(const file of ['agents/index.html','agent-dividends.html','agent-dividends.css','agent-dividends.js']){
  if(existsSync(resolve(out,file)))unlinkSync(resolve(out,file));
}
if(existsSync(resolve(out,'agents')))rmdirSync(resolve(out,'agents'));
const sdk=read(resolve(web,'auth-client.js'));
const needle='zh.auth.email.loginWithCode(e,t),zh.getAccessToken()}';
if(!sdk.includes('appId:"cmmn4pr2v05400cjmn7csjfoc"') || sdk.split(needle).length!==2 || !sdk.includes('getIdentityToken()'))throw Error('Review updated sign-in SDK');
writeFileSync(resolve(out,'account-sdk.js'),sdk.replace(needle,
  'zh.auth.email.loginWithCode(e,t),{access:await zh.getAccessToken(),identity:await zh.getIdentityToken()}}'));
writeFileSync(resolve(out,'company-contact.js'),read(resolve(web,'company-contact.js'))+'\n'+read(resolve(here,'attach-company-contact.js')));

// The only output carrying the pricing model is the reserved Pages Worker
// bundle. Never copy these files as public static assets or add sourcemaps.
const detailsDir=resolve(root,'private/details');
const imports=[], records=[];
for(const [index,file] of readdirSync(detailsDir).sort().entries()) {
  if(!file.endsWith('.json'))continue;
  const id=JSON.parse(read(resolve(detailsDir,file))).project.domain;
  imports.push('import detail'+index+' from '+JSON.stringify('../../private/details/'+file)+';');
  records.push(JSON.stringify(id)+':detail'+index);
}
const entry=[...imports, "import {makeExchangeWorker} from './_worker.js';",
  'export default makeExchangeWorker({'+records.join(',')+'});'].join('\n');
const esbuild=resolve(root,'../../node_modules/.bin/esbuild');
const compiled=spawnSync(esbuild,['--bundle','--format=esm','--platform=browser','--target=es2022',
  '--minify','--sourcefile=exchange-edge.mjs','--outfile=public/_worker.js'],
  {cwd:here, input:entry, encoding:'utf8'});
if (compiled.error || compiled.status!==0) throw Error(compiled.error || compiled.stderr);

await import('./badge/build.mjs')
const badgeNames=Object.entries(JSON.parse(read(resolve(here,'disclosures.json')))).map(([id,c])=>[id,c.name])
writeFileSync(resolve(out,'company-contact.js'),read(resolve(out,'company-contact.js'))+'\n'+read(resolve(here,'badge/embed.js')).replace('__COMPANIES__',JSON.stringify(badgeNames)))

verifyBundle(out);
