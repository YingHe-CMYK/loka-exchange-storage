import {shareAction} from "./share.mjs";
import {localSales} from './sales.mjs';
import {introductions} from './introductions.mjs';
import {listingReview} from './listing-review.mjs';
const seed=[
 ['Relayfield','Customer support',84000,14,350000],['Ledgerfern','Finance',62500,9,200000],['Patchline','Developer tools',47800,22,150000],['Callgrove','Sales',32100,7,0],['Draftwell','Legal',21900,12,0],['Stackrook','Developer tools',14200,5,0]];
const records=seed.map(([name,category,mrr,growth,allocation],i)=>({slug:name.toLowerCase(),name,category:category.toLowerCase().replaceAll(' ','-'),mrr:mrr*100,revenue:[88700,60100,49100,31400,24500,13500][i]*100,growth:growth/100,onSale:[3,4].includes(i),price:([3,4].includes(i)?[425000,280000][i-3]:0)*100,teamSize:i%2?'1':'2-5',fundingStatus:i<3?'vc-funded':'bootstrapped',country:['US','UK','CA'][i%3],xHandle:['maya','noah','eli','amara','theo','mika'][i],availableAllocation:allocation*100}));
const json=(x,status=200)=>Response.json(x,{status});
function listing(p){let a=records.filter(r=>['category','xHandle','teamSize','fundingStatus','onSale'].every(k=>p[k]==null||String(r[k])===String(p[k]))&&['Revenue','Mrr','Growth','Price'].every(k=>{let v=r[k.toLowerCase()];return (p['min'+k]==null||v>=Number(p['min'+k]))&&(p['max'+k]==null||v<=Number(p['max'+k]))}));let [field,dir]=(p.sort||(String(p.onSale)==='true'?'best-deal':'mrr-desc')).split('-');function val(r){return field==='multiple'||field==='best'?r.price/(12*r.revenue):field==='listed'?records.indexOf(r):field==='allocation'?r.availableAllocation:r[field]||0}a.sort((x,y)=>(val(x)-val(y))*(dir==='asc'||field==='best'?1:-1)||x.name.localeCompare(y.name));let page=Math.max(1,Math.floor(+p.page||1)),limit=Math.min(10,Math.max(1,Math.floor(+p.limit||10)));return {data:a.slice((page-1)*limit,page*limit),meta:{total:a.length,page,limit,currency:'USD cents'}}}
function tool(name,args){switch(name){case 'discover_startups':return {recent:records.slice().reverse(),fastestGrowing:listing({sort:'growth-desc'}).data};case 'get_marketplace_snapshot':return {recentListings:records.filter(x=>x.onSale).reverse(),bestDeals:listing({onSale:true,sort:'multiple-asc'}).data};case 'list_startups':return listing(args);case 'get_startup':return records.find(r=>r.slug===args.slug);case 'render_startups':return {cards:records.filter(r=>(args.slugs||[]).includes(r.slug)).map(r=>({title:r.name,mrr:r.mrr,href:'/#project/'+records.indexOf(r)}))}}}
const names=['discover_startups','get_marketplace_snapshot','list_startups','get_startup','render_startups'];
export default {async fetch(request,env){let u=new URL(request.url),path=u.pathname,p=Object.fromEntries(u.searchParams);
if(path==='/api/v1/public-rounds'&&request.method==='GET'){
 const {results}=await env.DB.prepare('SELECT r.id,r.name,r.sector,r.mrr,r.allocation,COALESCE(SUM(s.confirmed),0) AS confirmed FROM shared_rounds r LEFT JOIN subscriptions s ON s.round_id=r.id WHERE r.listed=1 AND r.owner<>? GROUP BY r.id ORDER BY r.rowid DESC').bind('demo-issuer').all();
 return Response.json({currency:'USD',rounds:results},{headers:{'Cache-Control':'no-store'}});
}
if(path.startsWith('/api/rounds/'))return sharedApi(request,env.DB,path.slice(12));
if(path==='/'){
 const account=siteAccount(request), scope=account?'loka-user-'+encodeURIComponent(account.id)+'-':'loka-market-';
 const html=HTML.replace('data-workspace="guest"','data-workspace="'+scope.replace(/[^A-Za-z0-9_%.-]/g,c=>'%'+c.charCodeAt(0).toString(16))+'"');
 return new Response(html,{headers:{'Content-Type':'text/html;charset=UTF-8','Cache-Control':'private, no-store'}})
}
if(path==='/market.js')return new Response(SCRIPT,{headers:{'Content-Type':'application/javascript'}});
if(path==='/llms.txt')return new Response('Loka market API. GET /api/v1/startups (USD cents), GET /api/v1/startups/{slug}, GET /api/ai/discovery, GET /api/ai. POST /api/mcp or /api/mcp/discovery.');
if(path==='/api/v1/startups')return json(listing(p));
if(path.startsWith('/api/v1/startups/')){let item=tool('get_startup',{slug:path.split('/').pop()});return item?json({data:item}):json({error:'Unknown startup'},404)}
if(['/api/ai','/api/ai/discovery'].includes(path))return json(tool(path.endsWith('discovery')?names[0]:names[1],{}));
if(['/api/mcp','/api/mcp/discovery'].includes(path)){if(request.method!=='POST')return json({error:'POST JSON-RPC requests'},405);let q;try{q=await request.json()}catch{return json({error:'Invalid JSON'},400)}if(!q||typeof q!=='object')return json({error:'Invalid request'},400);let allowed=path.endsWith('discovery')?names.slice(0,2):names,reply=x=>json({jsonrpc:'2.0',id:q.id,...x});if(q.method?.startsWith('notifications/'))return new Response(null,{status:202});if(q.method==='initialize')return reply({result:{protocolVersion:'2025-03-26',serverInfo:{name:'loka-market',version:'1.0'},capabilities:{tools:{}}}});if(q.method==='ping')return reply({result:{}});if(q.method==='tools/list')return reply({result:{tools:allowed.map(name=>({name,description:'Read Loka market data: '+name,inputSchema:{type:'object',properties:name==='get_startup'?{slug:{type:'string'}}:name==='render_startups'?{slugs:{type:'array',items:{type:'string'}}}:{},additionalProperties:true}}))}});if(q.method==='tools/call'&&allowed.includes(q.params?.name)){let value=tool(q.params.name,q.params.arguments||{});return reply({result:{content:[{type:'text',text:JSON.stringify(value??'Unknown startup')}],isError:value===undefined}})}return reply({error:{code:-32601,message:'Unknown method or tool'}})}
return json({error:'Not found'},404)}};

function siteAccount(req){
 const id=req.headers.get('oai-authenticated-user-id'), email=req.headers.get('oai-authenticated-user-email');
 return id&&email?{id,email}:null
}
async function sharedApi(req,db,path){
 const reply=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store',...headers}});
 const post=req.method==='POST', id=()=>crypto.randomUUID(), money=v=>Number.isSafeInteger(v)&&v>0&&v<=1e12;
 if(post&&req.headers.get('Origin')!==new URL(req.url).origin)return reply({error:'Origin mismatch'},403);
 const guest=req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-loka_session=([\da-f-]{36})(?:;|$)/)?.[1];
 const account=siteAccount(req), key=account?'account:'+account.id:guest;
 if(path==='session'&&post)return reply({ok:true},200,key?{}:{'Set-Cookie':'__Host-loka_session='+id()+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000'});
 if(!key)return reply({error:'Allow first-party cookies to continue.'},401);
 const q=(sql,...v)=>db.prepare(sql).bind(...v);
 const avail="allocation-COALESCE((SELECT SUM(confirmed) FROM subscriptions WHERE round_id=shared_rounds.id),0)";
 const fields='share_bps,listed,id,name,sector,description,mrr,valuation,allocation,'+avail+' AS available';
 try{
 let data={};if(post){try{data=await req.json()}catch{return reply({error:'Invalid request'},400)}}
 if(!account&&guest&&await q('SELECT 1 FROM account_claims WHERE guest=?',guest).first())return reply({error:'This workspace has been linked. Reload to open a fresh guest workspace.'},401,{'Set-Cookie':'__Host-loka_session=; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'});
 if(/^(briefs|introductions)(\/|$)/.test(path))return await introductions({path,method:req.method,data,key,account,q,reply,id});
 if(/^reviews(\/|$)/.test(path))return await listingReview({path,method:req.method,data,key,account,q,reply,id});
 if(path==='account'&&!post){
   const archives=account?(await q('SELECT drafts,claimed_at FROM account_claims WHERE account=? ORDER BY claimed_at DESC',key).all()).results:[];
   return reply({email:account?.email||null,canClaim:!!(account&&guest),archives:archives.map(a=>({at:a.claimed_at,projects:JSON.parse(a.drafts)}))})
 }
 if(path==='claim-account'&&post){
   if(!account||!guest)return reply({error:'Sign in from the original browser to link its records.'},403);
   const drafts=data.projects;
   if(!Array.isArray(drafts)||drafts.length>1000||drafts.some(p=>typeof p?.name!=='string'||p.name.length>150||typeof p.sector!=='string'||p.sector.length>150||typeof p.description!=='string'||p.description.length>500||!Number.isFinite(p.mrr)||p.mrr<0))return reply({error:'Invalid draft profiles.'},400);
   const clear={'Set-Cookie':'__Host-loka_session=; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'};
   const prior=await q('SELECT account FROM account_claims WHERE guest=?',guest).first();
   if(prior)return prior.account===key?reply({ok:true},200,clear):reply({error:'Workspace already linked.'},403);
   // A browser can contain sales from the guest-publishing version. Claim
   // only the current cookie's workspace, never an owner supplied in JSON.
   const hasSales=await q('SELECT 1 FROM local_sales WHERE owner=? LIMIT 1',guest).first();
   if(hasSales&&data.claim_sales!==true)return reply({error:'Confirm that the guest sale listings and inquiries belong to you before linking.'},409);
   try{await db.batch([
     q('INSERT INTO account_claims(guest,account,drafts) VALUES(?,?,?)',guest,key,JSON.stringify(drafts.map(({name,sector,description,mrr})=>({name,sector,description,mrr})))),
     // Old keys were per-browser row numbers. Namespace migrated keys by the
     // existing permanent listing ID, leaving inquiries and original links intact.
     ...(hasSales?[q("UPDATE local_sales SET owner=?,workspace_key='legacy:'||id WHERE owner=?",key,guest)]:[]),
     q("UPDATE shared_rounds SET owner=?,client_key=?||':'||client_key WHERE owner=?",key,guest,guest),
     q('UPDATE subscriptions SET investor=? WHERE investor=?',key,guest)
   ])}catch{return reply({error:'Could not link this workspace. Existing records were preserved. Check for conflicting subscriptions or sale listings.'},409)}
   return reply({ok:true},200,clear)
 }
 if(path==='sales'||path.startsWith('sales/'))return await localSales({path,post,data,key,account,q,reply,id});
 if(path==='publish'&&post){
   if(!['name','sector','description','client_key'].every(k=>typeof data[k]==='string'&&data[k].trim()&&data[k].length<=500)||!money(data.valuation)||!money(data.allocation)||!(data.mrr===0||money(data.mrr)))return reply({error:'Check company details and round amounts.'},400);
   const existing=data.roundId?await q('SELECT client_key FROM shared_rounds WHERE id=? AND owner=?',String(data.roundId),key).first():null;
   if(data.roundId&&!existing)return reply({error:'Round access denied'},403);
   const rate=data.share_bps??0;if(!Number.isInteger(rate)||rate<0||rate>10000)return reply({error:'Invalid share percentage.'},400);
   const r=await q('INSERT INTO shared_rounds(id,owner,client_key,name,sector,description,mrr,valuation,allocation,share_bps) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner,client_key) DO UPDATE SET valuation=excluded.valuation,allocation=excluded.allocation,mrr=excluded.mrr WHERE excluded.allocation>=shared_rounds.allocation-('+avail+') RETURNING id',id(),key,existing?.client_key||data.client_key,data.name,data.sector,data.description,data.mrr,data.valuation,data.allocation,rate).first();
   return r?reply(r):reply({error:'Allocation is below already confirmed funds.'},409)
 }
 if(path==='market'&&!post)return reply({rounds:(await q('SELECT '+fields+' FROM shared_rounds WHERE listed=1 AND owner<>? ORDER BY rowid DESC','demo-issuer').all()).results});
 if(path==='share-statements'&&!post)return reply({items:(await q('SELECT m.*,r.name,l.capital AS paid,l.due FROM share_lines l JOIN share_months m USING(round_id,period) JOIN shared_rounds r ON r.id=l.round_id JOIN subscriptions s ON s.id=l.sub WHERE s.investor=? ORDER BY period DESC',key).all()).results});
 if(path==='mine'&&!post){return reply({rounds:(await q('SELECT '+fields+' FROM shared_rounds WHERE owner=? ORDER BY rowid DESC',key).all()).results,requests:(await q('SELECT s.round_id,s.amount,s.confirmed,COALESCE((SELECT SUM(received_cents) FROM payment_receipts WHERE subscription_id=s.id),0)/100.0 AS received,r.name FROM subscriptions s JOIN shared_rounds r ON s.round_id=r.id WHERE s.investor=? ORDER BY s.rowid DESC',key).all()).results})}
 const [rid,action]=path.split('/');
 const round=await q('SELECT '+fields+',owner=? AS is_owner FROM shared_rounds WHERE id=?',key,rid).first();if(!round)return reply({error:'Round not found'},404);
 if(['share-import','share-approve','share-settle'].includes(action)&&post)return await shareAction({action,round,rid,data,q,db,reply});
 if(action==='share-months'&&!post&&round.is_owner)return reply({items:(await q('SELECT * FROM share_months WHERE round_id=? ORDER BY period DESC',rid).all()).results});
 const subFields='id,amount,question,confirmed,instructions';
 if(!action&&!post){
   const requests=round.is_owner?(await q('SELECT '+subFields+' FROM subscriptions WHERE round_id=? ORDER BY rowid DESC',rid).all()).results:[];
   const mine=await q('SELECT '+subFields+' FROM subscriptions WHERE round_id=? AND investor=?',rid,key).first();
   const receipts=(await q('SELECT p.id,p.subscription_id,p.amount_cents,p.received_cents,p.reference,p.instructions,p.submitted_at,p.reviewed_at FROM payment_receipts p JOIN subscriptions s ON s.id=p.subscription_id WHERE s.round_id=? AND (?=1 OR s.investor=?) ORDER BY p.rowid DESC',rid,round.is_owner,key).all()).results;
   return reply({round,requests,mine,receipts})
 }
 if(action==='arrange'&&post&&round.is_owner){
   const instructions=String(data.instructions||'').trim();
   if(!instructions||instructions.length>1200)return reply({error:'Enter payment instructions (up to 1,200 characters).'},400);
   const r=await q('UPDATE subscriptions SET instructions=? WHERE id=? AND round_id=? AND confirmed>0',instructions,String(data.id),rid).run();
   return r.meta.changes?reply({ok:true}):reply({error:'Allocation required.'},409)
 }
 if(action==='proof'&&post&&!round.is_owner){
   const amount=data.cents,reference=String(data.reference||'').trim(),content=data.content;
   if(!Number.isSafeInteger(amount)||amount<1||!reference||reference.length>120||typeof content!=='string'||content.length>350000||!content.length||!/^[A-Za-z0-9+/]+={0,2}$/.test(content))return reply({error:'Check amount, reference and file (maximum 256 KB).'},400);
   let raw;try{raw=atob(content)}catch{return reply({error:'Invalid file'},400)}
   const type=raw.startsWith('%PDF-')?'application/pdf':raw.startsWith('\x89PNG\r\n\x1a\n')?'image/png':raw.startsWith('\xff\xd8\xff')?'image/jpeg':null;
   if(raw.length>262144||!type)return reply({error:'Choose a PDF, PNG or JPEG up to 256 KB.'},400);
   const r=await q("INSERT OR IGNORE INTO payment_receipts(id,subscription_id,amount_cents,reference,instructions,file_type,content) SELECT ?,id,?,?,instructions,?,? FROM subscriptions WHERE round_id=? AND investor=? AND instructions<>'' AND confirmed*100-COALESCE((SELECT SUM(received_cents) FROM payment_receipts WHERE subscription_id=subscriptions.id),0)>=?",id(),amount,reference,type,content,rid,key,amount).run();
   return r.meta.changes?reply({ok:true}):reply({error:'Refresh to check the remaining amount or pending proof.'},409)
 }
 if(action==='document'&&!post){
   const file=await q('SELECT p.content,p.file_type FROM payment_receipts p JOIN subscriptions s ON s.id=p.subscription_id WHERE p.id=? AND s.round_id=? AND (?=1 OR s.investor=?)',path.split('/')[2]||'',rid,round.is_owner,key).first();
   if(!file)return reply({error:'File unavailable'},404);
   const ext={'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg'}[file.file_type];
   return new Response(Uint8Array.from(atob(file.content),c=>c.charCodeAt(0)),{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="payment-proof.'+ext+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
 }
 if(action==='receipt'&&post&&round.is_owner){
   if(!Number.isSafeInteger(data.cents)||data.cents<0)return reply({error:'Enter the amount verified in the receiving account.'},400);
   const r=await q('UPDATE payment_receipts SET received_cents=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND received_cents IS NULL AND amount_cents>=? AND subscription_id IN(SELECT id FROM subscriptions WHERE round_id=?)',data.cents,String(data.id),data.cents,rid).run();
   return r.meta.changes?reply({ok:true}):reply({error:'Proof already reviewed or amount exceeds the submission.'},409)
 }
 if(action==='visibility'&&post&&round.is_owner&&typeof data.listed==='boolean'){await q('UPDATE shared_rounds SET listed=? WHERE id=? AND owner=?',Number(data.listed),rid,key).run();return reply({ok:true})}
 if(action==='apply'&&post&&!round.is_owner){
 if(!money(data.amount)||typeof data.question!=='string'||data.question.length>300)return reply({error:'Check your requested amount or question.'},400);
 const result=await q('INSERT INTO subscriptions(id,round_id,investor,amount,question) SELECT ?,id,?,?,? FROM shared_rounds WHERE id=? AND '+avail+'>=? ON CONFLICT(round_id,investor) DO NOTHING',id(),key,data.amount,data.question,rid,data.amount).run();
 return result.meta.changes?reply({ok:true}):reply({error:'Already submitted or insufficient remaining allocation. Refresh the round.'},409)}
 if(action==='confirm'&&post&&round.is_owner){
 const award=data.amount;
 if(!money(award))return reply({error:'Enter a positive whole-dollar allocation.'},400);
 const result=await q('UPDATE subscriptions SET confirmed=? WHERE id=? AND round_id=? AND confirmed=0 AND amount>=? AND ?<=(SELECT '+avail+' FROM shared_rounds WHERE id=?)',award,String(data.id),rid,award,award,rid).run();
 return result.meta.changes?reply({ok:true}):reply({error:'Already confirmed or insufficient allocation.'},409)}
 return reply({error:'Action unavailable'},403)
 }catch{return reply({error:'Shared records are temporarily unavailable.'},503)}
}
