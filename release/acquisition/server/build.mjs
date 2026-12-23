// Offline only. Input is sourcesContent for dist/server/index.js, never a bundle
// or map. The caller owns both returned strings. This module does not write,
// provision, deploy, or run anything against a database.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const apiHash = '9a9445137715a842360345bc90b1a094e0a4c0cda3ea50f93faa809ab985c03d';
const engine = file => readFileSync(new URL('../../../engine/'+file, import.meta.url),'utf8');

function exact(source, needle, replacement) {
  const idx = source.indexOf(needle);
  if (idx<0 || idx!==source.lastIndexOf(needle)) throw new Error('Service adapter anchor changed: '+needle.slice(0,48));
  return source.slice(0,idx)+replacement+source.slice(idx+needle.length);
}

function native(source) {
  return source.replaceAll('local_sales','sale_pages')
    .replaceAll('local_inquiries','sale_inquiries')
    .replaceAll('local_listing_reviews','listing_reviews')
    .replaceAll('local_review_orders','review_orders')
    .replaceAll('local_review_order_events','review_order_events')
    .replaceAll('local_seller_disclosures','seller_disclosures')
    .replace(/\blocal_/g,'acquisition_');
}

function handler(file, name) {
  const module = native(engine(file));
  const fn = 'async function '+name+'(';
  const packed = exact(module,'export '+fn,fn);
  if (/^\s*(?:import|export)\b/m.test(packed)) throw new Error('Unexpected dependency in '+file);
  return packed;
}

// Keep the demo's listing-id editing / conflict protection in one place.
// Adapt only the native schema and the existing six-field direct inquiry contract.
function salesHandler() {
  let sales=handler('sales.mjs','localSales');
  sales=exact(sales,'margin,active,created_at','margin,active');
  sales=exact(sales,'!Number.isFinite(data.asking)','!Number.isSafeInteger(data.asking) || data.asking > 1e12');
  sales=exact(sales,'SELECT email,message FROM sale_inquiries WHERE listing=? ORDER BY rowid DESC',
    'SELECT email,message,created FROM sale_inquiries WHERE listing=? ORDER BY created DESC');
  const cut=sales.indexOf('    const email = String(data.email');
  const end=sales.indexOf('  return reply({ error: "Action unavailable."',cut);
  if(cut<0 || end<0) throw new Error('Direct inquiry handler changed');
  sales=sales.slice(0,cut)+`
    if(typeof data.email!=='string' || data.email.length>254 ||
       !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(data.email) ||
       typeof data.message!=='string' || !data.message.trim() || data.message.length>2000 || data.consent===false)
      return reply({error:'Enter an email and inquiry.'},400);
    // A direct, user-submitted message is separate from private introductions.
    // Recheck availability in the write. A retry updates the same buyer row.
    const result=await q(
      "INSERT INTO sale_inquiries(id,listing,buyer,email,message,created) "+
      "SELECT ?,id,?,?,?,? FROM sale_pages WHERE id=? AND active=1 AND NOT "+mine+
      " ON CONFLICT(listing,buyer) DO UPDATE SET email=excluded.email,message=excluded.message,created=excluded.created",
      id(),key,data.email.trim(),data.message.trim(),new Date().toISOString(),uid,key,key,
    ).run();
    return result.meta.changes ? reply({ok:true}) : reply({error:'Listing unavailable.'},409);
  }
`+sales.slice(end);
  return sales;
}

function dispatcher() {
  return `
const acquisitionRoutes=(()=>{
${salesHandler()}
${handler('introductions.mjs','introductions')}
${handler('listing-review.mjs','listingReview')}
  return async ctx=>{
    const {path,method,account,reply,data}=ctx;
    if(method!=='GET' && method!=='POST') return reply({error:'Method not allowed.'},405);
    if(!data || typeof data!=='object' || Array.isArray(data))return reply({error:'Invalid request.'},400);
    if(path==='sales'||path.startsWith('sales/')){
      if(!/^(sales|sales\\/[^/]+(?:\\/(?:inquire|withdraw))?)$/.test(path) ||
          (path==='sales' && method!=='GET'))return reply({error:'Listing unavailable.'},404);
      return localSales(ctx);
    }
    if(path==='reviews'||path.startsWith('reviews/'))return listingReview(ctx);
    // The current identity provider may supply a display label instead of an
    // email. Never use a form value as a substitute. Still allow revocation.
    if(account && !contact(account.email,account) &&
       !(method==='POST' && /\\/(?:withdraw|decline|cancel|decline-records|revoke-records)$/.test(path)))
      return reply({error:'An account email is required for introductions.'},403);
    return introductions(ctx);
  };
})();
`;
}

/**
 * @param {string} source Recovered worker module, optionally with adjusted UI.
 * @returns {{code:string, migration:string}} Module source and one-time additive
 * SQLite migration. Requires existing sale_pages, sale_inquiries, account_claims,
 * shared_rounds and subscriptions. Neither string is executed or persisted.
 */
export function buildServer(source) {
  if (typeof source!=='string')throw new TypeError('Expected dist/server/index.js source');
  const offset=source.indexOf('\nasync function sharedApi(req,db,path){')+1;
  const prefix=source.slice(0,offset);
  let api=source.slice(offset);
  if(!offset || createHash('sha256').update(api).digest('hex')!==apiHash ||
    !prefix.includes("if(path==='/auth/session')return Response.json({error:'Email sign-in is paused.'},{status:403});"))
    throw new Error('Unrecognized worker or authentication state. Inspect the new source before adapting it.');
  const start=api.indexOf(' const saleFields=');
  const stop=api.indexOf(" if(path==='account'&&!post){",start);
  if(start<0 || stop<=start)throw new Error('Missing sales route');
  api=api.slice(0,start)+`
 if(/^(sales|briefs|introductions|reviews)(?:\\/|$)/.test(path)||path==='claim-account'){
   if(account&&(typeof account.id!=='string'||!account.id.trim()))return reply({error:'Sign in again.'},401);
   if(path!=='claim-account')return await acquisitionRoutes({path,method:req.method,post,data,key,account,q,reply,id});
 }
`+api.slice(stop);
  const batch='   try{await db.batch([';
  api=exact(api,batch,`   const guestSale=await q('SELECT 1 FROM sale_pages WHERE owner=? LIMIT 1',guest).first();
   if(guestSale&&data.claim_sales!==true)return reply({error:'Confirm linking the sale listings from this browser.'},409);
`+batch);
  const move='     q("UPDATE shared_rounds SET owner=';
  api=exact(api,move,`     ...(guestSale?[q("UPDATE sale_pages SET owner=?,workspace_key='legacy:'||id WHERE owner=?",key,guest)]:[]),
`+move);
  const migration=native(['0005_introductions.sql','0006_listing_review.sql','0007_review_orders.sql',
    '0008_seller_disclosures.sql'].map(engine).join('\n'));
  return {code:prefix+api+dispatcher(),migration};
}
