// Only /api/rounds/sales supplies offers. Project records may corroborate
// criteria, but a directory entry is never a sale, even with the same name.
(() => {
  const key = value => typeof value==='string' ? value.trim().toLowerCase() : '';
  const positive = value => Number.isSafeInteger(value) && value>0;
  const eligible = row => row?.id && key(row.name) && !row.mine &&
    (row.active===true || row.active===1) && (!row.listing_status || row.listing_status==='active') &&
    !row.demo && !row.sample && !row.test && !row.isDemo && !row.is_demo &&
    !/^(demo|sample|test)-/i.test(row.id);
  // Segregate incomplete per-unit rows too. Never treat their asking amount as
  // a whole-company price, even if the required unit attestation is absent.
  function isUnit(row){
    return !!row && (/^(unit|slice|share)s?$/i.test(row.kind) ||
      Object.hasOwn(row,'unitPriceCents') || Object.hasOwn(row,'availableUnits'));
  }
  function unitTerms(row,limit,now){
    if(row.kind!=='unit' || (row.right_type!=null && !['cashflow_unit','revenue_share_unit'].includes(row.right_type)) ||
      row.authorization!==true || row.currency!=='USD' ||
      !positive(row.unitPriceCents) || !positive(row.availableUnits) ||
      typeof row.expiresAt!=='string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(row.expiresAt))return false;
    const expiry=Date.parse(row.expiresAt);
    if(!(expiry>now) || new Date(expiry).toISOString()!==row.expiresAt.replace(/:(\d{2})Z$/,':$1.000Z'))return false;
    if(limit==null)return true;
    const cents=Math.round(limit*100);
    return positive(cents) && cents/100===limit && row.unitPriceCents<=cents;
  }
  // Future seller feed: verified net operating cash flow, in USD cents.
  // Use all of the latest requested month-to-month comparisons. Missing or
  // non-positive bases cannot prove a multiplier. Never annualize MRR.
  function cashPass(series,c,now){
    if(!c.cash)return true;
    const count=c.months??(c.factor==null?0:1);
    if(!Array.isArray(series) || !Number.isSafeInteger(count) || count<0 || series.length<=count)return false;
    const byMonth=new Map();
    const current=new Date(now).toISOString().slice(0,7);
    for(const point of series){
      if(typeof point?.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(point.month)||point.month>=current)return false;
      const [year,month]=point.month.split('-').map(Number);
      const index=year*12+month;
      if(byMonth.has(index))return false;
      byMonth.set(index,point);
    }
    const factor=c.factor??1;
    if(!Number.isFinite(factor)||factor<=0||!/^[0-9]+(?:\.[0-9]+)?$/.test(String(factor)))return false;
    const [whole,fraction='']=String(factor).split('.');
    const numerator=BigInt(whole+fraction),denominator=10n**BigInt(fraction.length);
    const end=Math.max(...byMonth.keys());
    for(let i=end-count;i<=end;i++){
      const point=byMonth.get(i);
      if(point?.verified!==true || !positive(point.netCents) || typeof point.source!=='string' ||
         !/^https:\/\/[^/\s?#]+/i.test(point.source))return false;
      if(i>end-count && BigInt(point.netCents)*denominator<BigInt(byMonth.get(i-1).netCents)*numerator)return false;
    }
    return true;
  }
  function match(directory,rule,rows){
    if(!Array.isArray(rows))throw Error('Missing sale listings');
    if(!['slice','buy','match'].includes(rule?.mode))return [];
    const c=rule.criteria||{};
    const unit=rule.mode==='slice'||c.limit!=null;
    const now=Date.now();
    const known=new Map();
    for(const p of directory?.projects||[]){
      if(!key(p.domain)||!key(p.name)||p.sample||p.demo||p.test||p.isDemo||/^(demo|sample|test)-/i.test(p.id))continue;
      const domain=key(p.domain);
      known.set(domain,known.has(domain)?null:p);
    }
    const ranked=[];
    for(const row of rows){
      if(!eligible(row) || isUnit(row)!==unit)continue;
      if(rule.domain && key(rule.domain)!==key(row.domain))continue;
      const project=known.get(key(row.domain));
      if((unit||rule.domain) && !project)continue;
      if(unit){
        if(!unitTerms(row,c.limit,now))continue;
      }else{
        if((row.kind!=null && row.kind!=='business') || (row.currency!=null && row.currency!=='USD') ||
           !Number.isFinite(row.asking)||row.asking<=0||(rule.cap!=null&&!(row.asking<=rule.cap)))continue;
      }
      if(rule.mrr!=null&&(!Number.isFinite(row.mrr)||row.mrr<rule.mrr))continue;
      const checks=project&&window.LokaProjects.assess(project,c);
      if(c.region&&!checks?.region || c.requireSchool&&!checks?.school)continue;
      if(c.topic && (project?!checks.reason:key(row.sector)!==key(c.topic)))continue;
      if(rule.sector&&(!c.topic||/^B2[BC]/i.test(rule.sector))&&key(row.sector)!==key(rule.sector))continue;
      if(!cashPass(row.operatingCashFlow,c,now))continue;
      ranked.push({row,preferred:!!checks?.school,price:unit?row.unitPriceCents:row.asking});
    }
    return ranked.sort((a,b)=>Number(b.preferred)-Number(a.preferred)||a.price-b.price).map(x=>x.row);
  }
  window.LokaSellerMatch={match,isUnit};
})();
