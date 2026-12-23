// A closed test batch contains one settled receipt and one refund, in USD cents.
export async function shareAction({action,round,rid,data,q,db,reply}){
 if(!round.is_owner||!round.share_bps)return reply({error:'Revenue-share round owner required.'},403);
 const period=data.period;
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||period>new Date().toISOString().slice(0,7))return reply({error:'Choose a current or past month.'},400);
 if(action==='share-import'){
   const {gross,refunds}=data;
   if(![gross,refunds].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1e10)||refunds>gross)return reply({error:'Check receipt and refund amounts.'},400);
   const prior=await q('SELECT gross,refunds FROM share_months WHERE round_id=? AND period=?',rid,period).first();
   if(prior)return prior.gross===gross&&prior.refunds===refunds?reply({ok:true}):reply({error:'This month already has a closed test batch.'},409);
   const rows=(await q("SELECT s.id,SUM(p.received_cents) AS paid FROM subscriptions s JOIN payment_receipts p ON p.subscription_id=s.id WHERE s.round_id=? AND strftime('%Y-%m',p.reviewed_at)<=? GROUP BY s.id HAVING paid>0 ORDER BY s.id",rid,period).all()).results;
   if(!rows.length)return reply({error:'No verified subscription payment for this period.'},409);
   const capital=rows.reduce((n,r)=>n+r.paid,0),pool=Math.round((gross-refunds)*round.share_bps/10000);
   for(const r of rows){const numerator=BigInt(pool)*BigInt(r.paid);r.due=Number(numerator/BigInt(capital));r.remainder=Number(numerator%BigInt(capital))}
   rows.sort((a,b)=>b.remainder-a.remainder);
   const extra=pool-rows.reduce((n,r)=>n+r.due,0);
   await db.batch([q('INSERT INTO share_months(round_id,period,rate,gross,refunds,pool,capital) VALUES(?,?,?,?,?,?,?)',rid,period,round.share_bps,gross,refunds,pool,capital),...rows.map((r,i)=>q('INSERT INTO share_lines VALUES(?,?,?,?,?)',rid,period,r.id,r.paid,r.due+Number(i<extra)))]);
 }else{
   const [before,after]=action==='share-approve'?['review','approved']:['approved','test_settled'];
   const update=await q('UPDATE share_months SET state=? WHERE round_id=? AND period=? AND state=?',after,rid,period,before).run();
   if(!update.meta.changes)return reply({error:'Refresh to check the current statement status.'},409);
 }
 return reply({ok:true});
}
