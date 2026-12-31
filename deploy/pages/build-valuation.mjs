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
writeFileSync(resolve(out,'exchange-valuation-detail.js'),detail+'\n'+view+`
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

render = function () {
  if(location.hash === '#valuations') {
    clearInterval(roundTimer);
    companyValuations();
  } else if (location.hash === '#add-startup') {
    renderAddStartupVerifyPage();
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
