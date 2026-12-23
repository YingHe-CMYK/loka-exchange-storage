// Validate syntax only. This endpoint never resolves, fetches or previews a URL.
const sources = new Set(['direct','x','community','research']);
const nonpublic = /\.(?:localhost|local|localdomain|lan|home|internal|intranet|private|corp|arpa|test|example|invalid|onion)$/i;
const credentials = /(?:\bbearer\s+\S+|\b(?:access[_-]?token|refresh[_-]?token|api[_-]?key|token|password|signature|x-amz-signature)\s*[:=]\s*\S+)/i;

function publicListing(value) {
  if (typeof value!=='string') return null;
  const raw=value.trim();
  // Inspect the original authority as URL() normalizes away empty userinfo,
  // empty queries, explicit default ports and several malformed separators.
  if (raw.length>2048 || !/^https:\/\/[a-z0-9.-]+(?::443)?(?:\/[^?#]*)?$/i.test(raw) ||
      /[\s\\\u0000-\u001f\u007f]|%(?:25|2f|5c)/i.test(raw)) return null;
  try {
    const parsed=new URL(raw);
    const host=parsed.hostname;
    const labels=host.split('.');
    if (host.length>253 || labels.length<2 || nonpublic.test(host) ||
        !/^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/i.test(labels.at(-1)) ||
        !labels.every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))) return null;
    const path=decodeURIComponent(parsed.pathname);
    if (/[?#\\\u0000-\u001f\u007f]/.test(path) || credentials.test(path) ||
        /\/(?:access[_-]?token|token|auth|oauth|magic[-_]?link|password|session|private[-_]?key)\//i.test(path)) return null;
    // Canonicalize an optional trailing slash, host case and the default port.
    parsed.pathname=parsed.pathname.replace(/\/+$/,'');
    return parsed.href.length<=2048 ? parsed.href : null;
  } catch { return null; }
}

// Only three months of payout amounts and optional month-end MRR.
// An invalid or over-complete report cannot be approved.
function buyerReport({period_start,report}) {
  if (!report) return null;
  try {
    const data=JSON.parse(report);
    if (Object.keys(data).length!==1 || !Array.isArray(data.months) || data.months.length!==3) return null;
    const amounts=['subscription','one_time','refund','fee','received'];
    const period=new Date(period_start+'-01T00:00:00Z');
    for (const row of data.months) {
      if (!row || Object.keys(row).length!==(Object.hasOwn(row,'mrr')?7:6) ||
          row.month!==period.toISOString().slice(0,7)) return null;
      if (Object.hasOwn(row,'mrr') && (!Number.isSafeInteger(row.mrr)||row.mrr<0||row.mrr>1e12))return null;
      if (!amounts.every(k=>Number.isSafeInteger(row[k]) && Math.abs(row[k])<=1e12 && (k==='received'||row[k]>=0))) return null;
      period.setUTCMonth(period.getUTCMonth()+1);
    }
    return JSON.stringify(data);
  } catch {return null}
}

// Project only buyer-visible fields. The raw authority, material and receipt
// references are never selected. Expiry is UTC, inclusive of the last day.
// No writes are made when a buyer opens their account.
async function ownedReviews(q,key,uid=null) {
  const {results}=await q(`
    SELECT r.id,r.url,r.question,r.status,r.answer,r.evidence_url,r.created_at,
      o.id AS order_id, o.version,o.price_cents,o.period_start,o.period_end,o.expires_on,
      o.requested_at,o.quoted_at,o.accepted_at,o.delivered_at,o.approved_at,o.paid_at,o.ended_at,o.received_cents,
      CASE WHEN o.status IN ('quoted','accepted','delivered','approved') AND o.expires_on<date('now')
           THEN 'expired' ELSE o.status END AS order_status,
      CASE WHEN o.status IN ('delivered','approved','paid') AND o.expires_on>=date('now')
           THEN o.report END AS report
    FROM local_listing_reviews r LEFT JOIN local_review_orders o ON o.review_id=r.id
    WHERE r.owner=? ${uid===null?'':'AND r.id=?'} ORDER BY r.rowid DESC`,
    key,...(uid===null?[]:[uid]),
  ).all();
  return results.map(({id,url,question,status,answer,evidence_url,created_at,order_id,order_status,...fields})=>{
    const review={id,url,question,status,answer,evidence_url,created_at};
    if (order_id) review.order={id:order_id,status:order_status,...fields,report:buyerReport(fields)};
    return review;
  });
}

async function buyerOrder({key,data,q,id,reply},uid,action) {
  const requested=action==='request-quote',accept=action==='accept-quote',approve=action==='approve';
  const allowed=accept?['consent','version','price_cents']:approve?['consent','version']:['consent'];
  if (!data || typeof data!=='object' || Array.isArray(data) || data.consent!==true ||
      Object.keys(data).some(k=>!allowed.includes(k)) ||
      ((accept||approve) && (!Number.isSafeInteger(data.version)||data.version<=0)) ||
      (accept && (!Number.isSafeInteger(data.price_cents)||data.price_cents<=0||data.price_cents>1e12)))
    return reply({error:'Review the terms and confirm this action.'},400);
  const [review]=await ownedReviews(q,key,uid);
  if(!review)return reply({error:'Review unavailable.'},404);
  const conflict=()=>reply({error:'Review status or terms changed. Refresh before continuing.'},409);
  if(review.status!=='reviewed')return conflict();
  if(requested){
    await q(`INSERT INTO local_review_orders(id,review_id)
      SELECT ?,id FROM local_listing_reviews WHERE id=? AND owner=? AND status='reviewed'
      ON CONFLICT(review_id) DO NOTHING`,id(),uid,key).run();
  }else{
    const order=review.order;
    if(!order)return conflict();
    if(accept && (data.version!==order.version||data.price_cents!==order.price_cents))return conflict();
    if(approve && (data.version!==order.version||!order.report))return conflict();
    // Apply the state, owner, quote and expiry checks inside each write too.
    const mine=`review_id IN (SELECT id FROM local_listing_reviews WHERE id=? AND owner=? AND status='reviewed')`;
    if(accept){
      await q(`UPDATE local_review_orders SET status='accepted',accepted_at=CURRENT_TIMESTAMP
        WHERE ${mine} AND status='quoted' AND expires_on>=date('now') AND version=? AND price_cents=?`,
        uid,key,data.version,data.price_cents).run();
    }else if(approve){
      await q(`UPDATE local_review_orders SET status='approved',approved_at=CURRENT_TIMESTAMP
        WHERE ${mine} AND status='delivered' AND expires_on>=date('now') AND version=?`,
        uid,key,data.version).run();
    }else{
      await q(`UPDATE local_review_orders SET status='cancelled',ended_at=CURRENT_TIMESTAMP
        WHERE ${mine} AND (status='requested' OR (status='quoted' AND expires_on>=date('now')))`,uid,key).run();
    }
  }
  const [fresh]=await ownedReviews(q,key,uid);
  const order=fresh?.order;
  // Retries never re-open a closed order or turn a quote into a payment.
  if(!order || ['revoked','expired'].includes(order.status))return conflict();
  if(action==='cancel')return order.status==='cancelled'?reply({order}):conflict();
  if(order.status==='cancelled'||(accept&&!order.accepted_at)||(approve&&!order.approved_at))return conflict();
  return reply({order});
}

export async function listingReview({path, method, account, key, data, q, id, reply}) {
  if (!account) return reply({error:'Sign in to request or view your reviews.'},401);
  if (path==='reviews/mine' && method==='GET') return reply({reviews:await ownedReviews(q,key)});
  const order=path.match(/^reviews\/([^/]+)\/(request-quote|accept-quote|approve|cancel)$/);
  if (order && method==='POST') return buyerOrder({key,data,q,id,reply},order[1],order[2]);
  if (path!=='reviews' || method!=='POST') return reply({error:'Review action unavailable.'},404);
  if (!data || typeof data!=='object' || data.consent!==true || !sources.has(data.source) ||
      Object.keys(data).some(k=>!['url','question','source','consent'].includes(k)))
    return reply({error:'Confirm your review request and source.'},400);
  const url=publicListing(data.url);
  if (!url) return reply({error:'Use a public HTTPS listing link without login details, query parameters or fragments.'},400);
  const question=typeof data.question==='string' ? data.question.trim() : '';
  if (!question || question.length>480 || /\u0000/.test(question) || credentials.test(question) ||
      /https?:\/\/\S*(?:[?#@])/i.test(question))
    return reply({error:'Enter a question of up to 480 characters without private links or credentials.'},400);
  const saved=await q(
    'INSERT INTO local_listing_reviews(id,owner,url,question,source) VALUES(?,?,?,?,?) ON CONFLICT(owner,url) DO NOTHING RETURNING id',
    id(),key,url,question,data.source,
  ).first();
  // A retry cannot replace the original question, attribution or staff answer.
  return reply(saved || await q('SELECT id FROM local_listing_reviews WHERE owner=? AND url=?',key,url).first());
}
