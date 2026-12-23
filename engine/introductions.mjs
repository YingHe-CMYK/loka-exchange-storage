// Local, account-to-account introductions. No e-mail delivery or deal execution.
const dollars = v => Number.isFinite(v) && v >= 0 && v <= 1e12 && Math.round(v*100)/100 === v;
const contact = (v, account) => typeof v === 'string' && v.trim().length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) &&
  v.trim().toLowerCase() === account.email.trim().toLowerCase();

function incompatible(text) {
  // Keep whole-company acquisitions (including a 100% equity purchase) and
  // operating descriptions such as "debt-free SaaS" distinct from financing.
  const s = text.normalize('NFKC').toLowerCase()
    .replace(/(?:全部|所有|100\s*%)(?:的)?\s*(?:股份|股权|股票)/g,'')
    .replace(/\b(?:all|100\s*%)\s+(?:of\s+)?(?:the\s+)?(?:shares|equity|stock)\b/g,'')
    .replace(/\bdebt[ -]free\b/g,'')
    .replace(/\b(?:loans?|lending|debt|stock|equity)\s+(?:management|tracking|analytics|software|platform|saas)\b/g,'');
  const slices = /每股|每份|按份|每片|切片|回款分成|收入分成|分红权|收益权|\b(?:per[ -](?:share|slice|unit)|(?:revenue|income|cash[ -]?flow)[ -]shar(?:e|ing))\b|\/\s*(?:share|slice|unit)\b/;
  const financing = /认购|增资|买债|债权|放贷|借款|借贷|贷款|债务融资|股权融资|\b(?:debt financ(?:e|ing)|(?:provide|make|seek|offer|buy|want|need)\s+(?:a\s+)?(?:loans?|debt)|lend(?:ing)? money)\b|^(?:debt|loans?|lending)\b/;
  const equity = /少数股|部分股|入股|参股|老股|(?:购买?|买|收购|持有|投资|只要)\s*(?:\d+(?:\.\d+)?\s*%?\s*(?:的)?)?(?:股权|股份|股票)|\b(?:fractional ownership|minority (?:stake|interest)|equity stake|(?:buy|purchase|acquire|want)\s+(?:a\s+)?(?:stake|slices?|shares|stock|equity|bonds?|debt)|\d+\s+(?:shares|slices))\b/;
  const partial = /(?:^|[^\d.])\d{1,2}(?:\.\d+)?\s*%\s*(?:的?\s*(?:股权|股份)|(?:equity|stake|ownership|interest|of (?:a|the) (?:business|company))\b)/;
  return [slices,financing,equity,partial].some(pattern=>pattern.test(s));
}

// The seller only submits monthly totals. Rebuild each row so neither arbitrary
// notes nor account details can enter the statement, even on a repeated POST.
function sellerStatement(months,start) {
  if (!Array.isArray(months) || months.length!==3) return null;
  const amounts=['subscription','one_time','refund','fee','received'];
  const period=new Date(start+'-01T00:00:00Z');
  const rows=[];
  for (const row of months) {
    // Recurring revenue at month end is optional, independent of receipts.
    // Missing MRR remains absent. A null or empty field is not a zero.
    const fields=row && Object.hasOwn(row,'mrr')?[...amounts,'mrr']:amounts;
    if (!row || Object.keys(row).length!==fields.length+1 || row.month!==period.toISOString().slice(0,7) ||
        !fields.every(k=>Number.isSafeInteger(row[k]) && Math.abs(row[k])<=1e12 &&
          (k==='received' || row[k]>=0))) return null;
    rows.push({month:row.month,...Object.fromEntries(fields.map(k=>[k,row[k]]))});
    period.setUTCMonth(period.getUTCMonth()+1);
  }
  return JSON.stringify({months:rows});
}

async function disclosureAction({uid,action,key,data,q,id,reply,fail,missing,stale}) {
  const ask=action==='ask-records', share=action==='share-records';
  const fields=ask?['consent','review_id','period_start']:share?['consent','months']:['consent'];
  if (data.consent!==true || Object.keys(data).some(k=>!fields.includes(k)) ||
      (ask && (typeof data.review_id!=='string' || !data.review_id.trim())))
    return fail('Review the public listing and confirm this action.');
  const pair=await q(
    'SELECT i.status,b.owner AS buyer,s.seller FROM local_introductions i' +
    ' JOIN local_briefs b ON b.id=i.brief_id JOIN local_business_sales s ON s.id=i.listing_id WHERE i.id=?',uid,
  ).first();
  if (!pair || pair.buyer===pair.seller || key!==(ask?pair.buyer:pair.seller)) return missing();
  if (pair.status!=='accepted') return stale();

  if (ask) {
    const dates=await q(
      "SELECT strftime('%Y-%m','now','start of month','-12 months') AS earliest," +
      " strftime('%Y-%m','now','start of month','-3 months') AS latest" +
      ' FROM local_listing_reviews WHERE id=? AND owner=?',data.review_id,key,
    ).first();
    if (!dates) return missing();
    const explicit=Object.hasOwn(data,'period_start');
    const start=explicit?data.period_start:dates.latest;
    if (typeof start!=='string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(start) ||
        start<dates.earliest || start>dates.latest)
      return fail('Choose three completed calendar months within the last twelve months.');
    const args=[uid,key,data.review_id];
    const created=await q(
      'INSERT INTO local_seller_disclosures(id,intro_id,order_id,review_id,period_start,period_end,expires_on)' +
      " SELECT ?,p.intro_id,o.id,r.id,?,strftime('%Y-%m',?||'-01','+2 months'),date('now','+29 days')" +
      ' FROM local_record_pairs p JOIN local_listing_reviews r ON r.owner=p.buyer' +
      ' JOIN local_review_orders o ON o.review_id=r.id' +
      " WHERE p.intro_id=? AND p.buyer=? AND r.id=? AND r.status='reviewed' AND o.status='requested'" +
      ' ON CONFLICT DO NOTHING RETURNING id,status',id(),start,start,...args,
    ).first();
    const row=created || await q(
      'SELECT d.id,d.status FROM local_seller_disclosures d JOIN local_record_pairs p USING(intro_id)' +
      " WHERE p.intro_id=? AND p.buyer=? AND d.review_id=? AND d.status='requested' AND d.expires_on>=date('now')" +
      " AND (? IS NULL OR d.period_start=?)",...args,explicit?start:null,start,
    ).first();
    return row ? reply(row) : stale();
  }

  const current=await q(
    'SELECT d.id,d.period_start FROM local_seller_disclosures d JOIN local_record_pairs p USING(intro_id)' +
    ' WHERE p.intro_id=? AND p.seller=?',uid,key,
  ).first();
  if (!current) return stale();
  const statement=share?sellerStatement(data.months,current.period_start):null;
  if (share && !statement) return fail('Use the three requested calendar months and whole USD cents.');
  const status=share?'shared':action==='decline-records'?'declined':'revoked';
  const from=status==='revoked'?'shared':'requested';
  const scope=' WHERE id=? AND intro_id=? AND EXISTS (SELECT 1 FROM local_record_pairs WHERE intro_id=? AND seller=?)' +
    (share?" AND expires_on>=date('now')":'');
  const scopeArgs=[current.id,uid,uid,key];
  const changed=await q(
    'UPDATE local_seller_disclosures SET status=?,statement=?,' +
    (share?'shared_at':'ended_at')+'=CURRENT_TIMESTAMP'+scope+' AND status=? RETURNING id,status',
    status,statement,...scopeArgs,from,
  ).first();
  const row=changed || await q(
    'SELECT id,status FROM local_seller_disclosures'+scope+' AND status=? AND statement IS ?',
    ...scopeArgs,status,statement,
  ).first();
  return row ? reply(row) : stale();
}

export async function introductions({path, method, data, key, account, q, reply, id}) {
  const post = method === 'POST';
  const fail = (message, code=400) => reply({error:message}, code);
  const missing = () => fail('Record unavailable.',404);
  const stale = () => fail('Terms or consent changed. Refresh before continuing.',409);
  if (!account) return fail('Sign in to manage acquisition requests.',401);
  if (!post && method !== 'GET') return fail('Method not allowed.',405);
  if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('Invalid request.');

  if (path==='briefs' && post) {
    if (Object.keys(data).some(k=>!['text','sector','max_price','min_mrr','kind','confirmed','email'].includes(k)))
      return fail('Only sector, total price and minimum MRR are searchable. Review any additional conditions separately.');
    if (data.kind!=='business' || data.confirmed!==true)
      return fail('Confirm the three search filters for a whole-business acquisition.');
    if (typeof data.text!=='string' || !data.text.trim() || data.text.trim().length>1200 ||
        typeof data.sector!=='string' || data.sector.trim().length>150 ||
        !dollars(data.max_price) || !data.max_price || !dollars(data.min_mrr))
      return fail('Check your description, sector and USD amounts.');
    if (!contact(data.email,account)) return fail('Use your signed-in account email.');
    if (incompatible(data.text)) return fail('Only whole-business acquisitions are supported here.');
    const args = [key,data.sector.trim(),data.max_price,data.min_mrr,data.text.trim()];
    const saved = await q(
      "INSERT INTO local_briefs(id,kind,email,owner,sector,max_price,min_mrr,text) VALUES(?,'business',?,?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING id",
      id(),account.email,...args,
    ).first();
    const row = saved || await q(
      'SELECT id FROM local_briefs WHERE active=1 AND owner=? AND sector=? COLLATE NOCASE AND max_price=? AND min_mrr=? AND text=?',...args,
    ).first();
    return row ? reply(row) : stale();
  }

  if (path==='briefs/mine' && !post) {
    const {results:briefs} = await q(
      'SELECT id,kind,text,sector,max_price,min_mrr,email,active,created_at,withdrawn_at FROM local_briefs WHERE owner=? ORDER BY active DESC,rowid DESC', key,
    ).all();
    const {results:matches} = await q(
      "SELECT c.brief_id,c.listing_id,c.name,c.sector,c.mrr,c.asking,i.id,COALESCE(i.status,'eligible') AS status," +
      " CASE WHEN i.status='accepted' AND i.asking=c.asking AND i.mrr=c.mrr THEN i.seller_email END AS seller_email" +
      " FROM local_business_candidates c LEFT JOIN local_introductions i USING(brief_id,listing_id)" +
      " WHERE c.buyer=? ORDER BY c.brief_id,c.asking,c.mrr DESC,c.listing_id",key,
    ).all();
    for (const row of matches) {
      if (row.id==null) delete row.id;
      if (row.seller_email==null) delete row.seller_email;
    }
    return reply({briefs,matches});
  }

  if (path==='introductions/mine' && !post) {
    const {results:rows} = await q(
      "SELECT i.id,i.listing_id,s.name,s.sector,i.asking,i.mrr,i.status,i.created_at,i.updated_at," +
      " CASE WHEN i.status='accepted' AND b.active=1 AND s.active=1 AND s.asking=i.asking AND s.mrr=i.mrr THEN b.email END AS buyer_email" +
      " FROM local_introductions i JOIN local_business_sales s ON s.id=i.listing_id JOIN local_briefs b ON b.id=i.brief_id" +
      " WHERE s.seller=? AND b.owner<>s.seller ORDER BY i.rowid DESC",key,
    ).all();
    for (const row of rows) if (row.buyer_email==null) delete row.buyer_email;
    return reply({introductions:rows});
  }

  if (path==='introductions/disclosures' && !post) {
    const {results:disclosures}=await q(
      'SELECT d.id,d.intro_id,d.review_id,r.url,' +
      " CASE WHEN d.status IN ('requested','shared') AND (d.expires_on<date('now') OR o.expires_on<date('now'))" +
      " THEN 'expired' ELSE d.status END AS status,d.period_start,d.period_end,d.expires_on" +
      ' FROM local_seller_disclosures d JOIN local_record_pairs p USING(intro_id)' +
      " JOIN local_listing_reviews r ON r.id=d.review_id AND r.owner=p.buyer AND r.status='reviewed'" +
      ' JOIN local_review_orders o ON o.id=d.order_id AND o.review_id=r.id' +
      ' WHERE p.buyer=? OR p.seller=? ORDER BY d.rowid DESC',key,key,
    ).all();
    return reply({disclosures});
  }

  const parts = path.split('/');
  if (!post || parts.length!==3) return missing();
  const [resource, uid, action] = parts;
  if (resource==='introductions' && ['ask-records','share-records','decline-records','revoke-records'].includes(action))
    return disclosureAction({uid,action,key,data,q,id,reply,fail,missing,stale});
  if (resource==='briefs') {
    const brief = await q('SELECT active FROM local_briefs WHERE id=? AND owner=?',uid,key).first();
    if (!brief) return missing();
    if (action==='withdraw') {
      await q('UPDATE local_briefs SET active=0,withdrawn_at=CURRENT_TIMESTAMP WHERE id=? AND owner=? AND active=1',uid,key).run();
      return reply({ok:true});
    }
    if (action!=='request') return missing();
    if (data.consent!==true || typeof data.listing_id!=='string' || !data.listing_id ||
        !Number.isFinite(data.asking) || !Number.isFinite(data.mrr))
      return fail('Review the listing and confirm your introduction request.');
    if (!brief.active) return stale();
    const args=[uid,key,data.listing_id,data.asking,data.mrr];
    // Evaluate eligibility, identity and the reviewed terms in the write itself.
    const created=await q(
      'INSERT INTO local_introductions(id,brief_id,listing_id,asking,mrr)' +
      ' SELECT ?,brief_id,listing_id,asking,mrr FROM local_business_candidates' +
      ' WHERE brief_id=? AND buyer=? AND listing_id=? AND asking=? AND mrr=?' +
      ' ON CONFLICT(brief_id,listing_id) DO NOTHING RETURNING id',id(),...args,
    ).first();
    if (created) return reply(created);
    const retry = await q(
      'SELECT i.id FROM local_introductions i JOIN local_business_candidates c USING(brief_id,listing_id)' +
      ' WHERE c.brief_id=? AND c.buyer=? AND c.listing_id=? AND c.asking=? AND c.mrr=?' +
      " AND i.asking=c.asking AND i.mrr=c.mrr AND i.status IN ('requested','accepted')",...args,
    ).first();
    return retry ? reply(retry) : stale();
  }

  if (resource!=='introductions' || !['accept','decline','cancel'].includes(action)) return missing();
  const record=await q(
    'SELECT i.status,b.owner AS buyer,s.seller FROM local_introductions i' +
    ' JOIN local_briefs b ON b.id=i.brief_id JOIN local_business_sales s ON s.id=i.listing_id WHERE i.id=?',uid,
  ).first();
  if (!record || (key!==record.seller && !(action==='cancel' && key===record.buyer))) return missing();
  if (action==='accept' && (data.consent!==true || !contact(data.email,account)))
    return fail('Confirm the introduction with your signed-in account email.');
  const status={accept:'accepted',decline:'declined',cancel:'cancelled'}[action];
  if (record.status===status) return reply({ok:true,status});
  if (record.status!=='requested' && !(record.status==='accepted' && action==='cancel')) return stale();
  const changed=await q(
    'UPDATE local_introductions AS i SET status=?,seller_email=?,updated_at=CURRENT_TIMESTAMP' +
    ' WHERE i.id=? AND i.status=? AND EXISTS (SELECT 1 FROM local_business_candidates c' +
    ' WHERE c.brief_id=i.brief_id AND c.listing_id=i.listing_id AND c.asking=i.asking AND c.mrr=i.mrr' +
    ' AND c.seller=? AND c.buyer=?)',status,action==='accept'?account.email:null,uid,
    record.status,record.seller,record.buyer,
  ).run();
  return changed.meta.changes ? reply({ok:true,status}) : stale();
}
