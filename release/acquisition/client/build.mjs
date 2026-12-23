// Transform only the two browser literals in the supplied worker source.
// The recovered module and its source map never need to be written to disk.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const web=path=>read('../../../web/'+path);
function block(source,from,to){
  const i=source.indexOf(from),j=source.indexOf(to,i+from.length);
  if(i<0||j<i)throw Error('Unexpected Exchange component: '+from.slice(0,50));
  return source.slice(i,j);
}
function replace(source,needle,value){
  const i=source.indexOf(needle);
  if(i<0 || i!==source.lastIndexOf(needle))throw Error('Unexpected client anchor: '+needle.slice(0,55));
  return source.slice(0,i)+value+source.slice(i+needle.length);
}
function change(source,from,to,value){
  return replace(source,block(source,from,to),value);
}

function currentHome(){
  // Pages injects an older board before /market.js. Use a private lexical
  // scope to avoid redeclaring its formatters. Keep its public disclosure URLs.
  let board=block(web('index.html'),'const rankUSD=','function project(i)');
  board=replace(board,'<a class="institution-link" href="/investor.html">Institutional investing</a>',
    '<a href="#revenue-check">Check a listing</a>');
  board=board.replaceAll(/'#company\/'\+encodeURIComponent\((project|p)\.domain\)/g,'companyPath($1.domain)');
  return `
home=(()=>{
  const companyPath=domain=>typeof disclosureLink==='function'?disclosureLink(domain):'#company/'+encodeURIComponent(domain);
  ${board}
  return home;
})();
`;
}

function adaptMarket(script){
  const local=web('market.js');
  const graft=(from,to)=>{script=change(script,from,to,block(local,from,to))};
  // The old app calls render between layers of route handlers. Wait for every
  // handler to exist to avoid stale content, duplicate writes and premature API calls.
  script=script.replace(/^(};)?render\(\);/gm,(_,prefix)=>prefix||'');
  graft('function sale(i){','const footer=');
  graft('function latestUpdates(){','function updateCard(');
  graft('function homeBottom(){','const classic=render;');
  script=change(script," else if(key==='acquire'){"," else if(key==='dashboard'){",'');
  graft('function marketPage(){','const beforeSecondary=render;');
  script=change(script," if(k==='offer'&&rows()[i]){",'\n};','');
  script=replace(script," if(k==='acquire'){marketPage();return}",`
 if(k==='offer'){history.replaceState(null,'','#acquire');marketPage();return}
 if(k==='acquire'){marketPage();return}`);
  graft('function founderActions(i){','function pickStartup(');
  script=replace(script,'shell(title,ids().map(i=>panel(link(destination+',
    "shell(title,ids().filter(i=>destination!=='manage'||i>=base.length).map(i=>panel(link(destination+");
  script=change(script,'function saleEditor(i){','function roundEditor(i){',
    block(local,'function saleEditor(i){','function roundEditor(i){')
    .replace('if(state.email?.toLowerCase()===pending.owner)','if(pending.expires>Date.now() && state.email?.toLowerCase()===pending.owner)')
    .replace('name="price" type="number" min="1" step="0.01"','name="price" type="number" min="1" step="1" max="1000000000000"'));
  // The server binds reads and writes to the workspace embedded in this page.
  graft('async function roundApi(path,body){','function roundMessage(');
  script=replace(script," if(!roundSession)roundSession=fetch('/api/rounds/session',{method:'POST'})",
    " const identity={'X-Loka-Workspace':workspacePrefix};\n if(!roundSession)roundSession=fetch('/api/rounds/session',{method:'POST',headers:identity})");
  script=replace(script," const identity=['127.0.0.1','localhost'].includes(location.hostname)?{'X-Loka-Workspace':workspacePrefix}:{};",'');
  script=replace(script, `<a href="/api/rounds/'+rid+'/document/'+p.id+'" download>Download proof</a></p>');`,
    `<button type="button">Download proof</button></p>');
     const download=card.lastElementChild.querySelector('button');
     download.onclick=()=>protectedProof(download,rid,p.id);`);
  script=change(script," if(key==='account'||key==='login'){"," if(['tech','channels',",
    " if(key==='account'||key==='login')return accountView();\n if(key==='buyer-search')return acquisitions.show(id);\n if(key==='revenue-check')return revenueCheck(id);\n");
  const dashboard=" if(['dashboard','desk'].includes(key))sharedDirectory(key);";
  script=replace(script,dashboard,dashboard+"\n if(key==='dashboard')sellerInbox();");
  let account=block(local,'async function accountView(){','function openStartupDialog(){');
  account=change(account,' if(!state.email){',' box.innerHTML=\'<h2>\'+esc(state.email)',
    " if(!state.email)return sellerLogin(box,null,{label:'Sign in',after:'account'});\n");
  script=change(script,'async function accountView(){','function drawMrrTrend(',account);
  // Keep access to real inquiries and to the explicit, opt-in workspace link.
  script=replace(script,"esc(n.email)+'<p>'+esc(n.message)",`esc(n.email)+(n.created?' · '+esc(n.created.slice(0,10)):'')+'<p>'+esc(n.message)`);
  return script;
}

/** buildClient(source: string): string. Compatible with buildServer before
 * or after this step. Input is sourcesContent for dist/server/index.js. */
export function buildClient(source){
  const head=block(source,'\nconst HTML=','\nconst AUTH_CLIENT=');
  const lines=head.trim().split('\n');
  if(lines.length!==2 || !lines[1].startsWith('const SCRIPT='))throw Error('Unexpected Exchange browser literals');
  let html=JSON.parse(lines[0].slice('const HTML='.length,-1));
  const script=JSON.parse(lines[1].slice('const SCRIPT='.length,-1));
  if(createHash('sha256').update(script).digest('hex')!=='0f13c4742b58b614f863e9fbde228c6bd7b32df952be4416a8ee418b0112b5c2')
    throw Error('Exchange browser script changed; inspect before updating.');
  html=replace(html,'/market.js?v=market-empty-view','/market.js?v=acquisition-v1');
  // Remove the upstream placeholder board; the bundled replacement is installed
  // before first render even if Pages cannot load its optional board script.
  html=change(html,'function recentListings(','function founderFaces(','');
  html=change(html,'function home(){','function project(i)','function home(){}\n');
  html+='\n<style>\n'+web('buyer-brief.css')+'\n'+web('matching-agent.css')+'\n'+read('style.css')+'\n</style>';
  const client=[
    web('seller-records.js'),web('buyer-brief.js'),web('project-matching.js'),web('match-memory.js'),web('matching-agent.js'),web('revenue-check.js'),read('session.js'),
    adaptMarket(script),currentHome(),'render();',
  ].join('\n');
  if(client.includes('/lab/')||client.includes('Create test account')||client.includes('425000:i==='))throw Error('Non-public handler detected');
  return replace(source,head,'\nconst HTML='+JSON.stringify(html)+';\nconst SCRIPT='+JSON.stringify(client)+';');
}
