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
render = function () {
  if(location.hash === '#valuations') {
    clearInterval(roundTimer);
    companyValuations();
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
if (location.hash === '#valuations' || location.hash === '#fees' || location.hash.startsWith('#company/')) render();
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
