// A separate, explicit grant for one buyer, seller, public link and time window.
// No email or upload is triggered. Only totals in cents leave the form.
const sellerRecords=(()=>{
  const api=(intro,action,fields={})=>roundApi('introductions/'+encodeURIComponent(intro)+'/'+action,{...fields,consent:true});
  const label={requested:'Waiting for the seller',shared:'Submitted to Loka Research',declined:'Seller declined',revoked:'Permission ended',expired:'Permission expired'};
  const pretty=new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
  const month=v=>pretty.format(new Date(v+'-01T00:00:00Z'));
  const period=d=>esc(month(d.period_start)+' – '+month(d.period_end));
  const button=(key,text,primary=false)=>'<button type="button" data-ledger="'+key+'" class="'+(primary?'strong':'')+'">'+text+'</button>';
  const nextMonth=(first,n)=>{
    const dt=new Date(first+'-01T00:00:00Z');dt.setUTCMonth(dt.getUTCMonth()+n);
    return dt.toISOString().slice(0,7);
  };
  const fields=[['mrr','Month-end MRR'],['subscription','Subscription payments'],['one_time','One-time sales'],['refund','Refunds'],['fee','Fees'],['received','Net payout']];
  function windows(){
    const now=new Date().toISOString().slice(0,7);
    return Array.from({length:10},(_,i)=>{
      const value=nextMonth(now,-3-i);
      return '<option value="'+value+'">'+month(value)+' – '+month(nextMonth(value,2))+'</option>';
    }).join('');
  }
  const cents=(v,signed)=>{
    if(!/^-?\d{1,11}(?:\.\d{1,2})?$/.test(v)||(!signed&&v.startsWith('-')))return null;
    const [whole,fraction='']=v.replace(/^-/,'').split('.');
    const total=Number(whole)*100+Number(fraction.padEnd(2,'0'));
    return total<=1e12?(v.startsWith('-')?-total:total):null;
  };
  function editor(d) {
    return '<form class="statement-editor"><small>USD · Month-end MRR is the monthly value of active subscriptions. Leave it blank if unknown. Enter actual payments below, with positive refunds and fees.</small>'+
      '<details class="sheet-paste"><summary>Paste three rows from a spreadsheet</summary><p>One row per month, oldest first. Include only these six USD columns, without a header. Leave unknown MRR cells empty.</p>'+
      '<small>MRR, subscription payments, one-time sales, refunds, fees, net payout</small>'+
      '<textarea aria-label="Paste numeric rows" rows="3" maxlength="500" autocomplete="off" placeholder="800&#9;730&#9;50&#9;10&#9;20&#9;750"></textarea>'+
      button('paste','Fill fields')+'<small data-paste-status role="alert"></small></details>'+
      '<div class="statement-months">'+[0,1,2].map(n=>{
        const title=esc(month(nextMonth(d.period_start,n)));
        return '<fieldset><legend>'+title+'</legend>'+fields.map(([k,l])=>
          '<label>'+l+'<input name="'+k+n+'" type="text" aria-label="'+l+' · '+title+'" inputmode="'+(k==='received'?'text':'decimal')+'" autocomplete="off" maxlength="15" '+(k==='mrr'?'placeholder="Optional"':'placeholder="0.00" required')+'></label>'
        ).join('')+'</fieldset>';
      }).join('')+'</div><small data-variance role="status"></small><label class="agree"><input type="checkbox" name="consent" required>I’m authorized to share these totals for this business. Loka Research may review them and include the checked figures in a private report for this buyer through '+esc(d.expires_on)+' UTC.</label>'+
      '<small>You can end access here. Figures already viewed can’t be recalled. No customer details or files are requested.</small>'+
      '<div class="brief-row"><button class="strong" type="submit">Submit to Loka Research</button>'+button('back','Back')+'</div></form>';
  }
  function seller(host,entry,d,refresh) {
    host.innerHTML='<div class="brief-row between"><b>Payout review</b><small>'+period(d)+'</small></div>'+
      '<p class="record-url">'+esc(d.url)+'</p>'+
      (d.status==='requested'?'<p>Does this link belong to '+esc(entry.name)+'? The buyer above requests three months of payout totals. Review the link before sharing.</p>'+
        '<div class="brief-row">'+button('edit','Enter monthly totals',true)+button('decline','Decline')+'</div>':
        '<p>'+esc(label[d.status]||'Unavailable')+'</p>'+(d.status==='shared'?'<small>Access through '+esc(d.expires_on)+' UTC</small>'+button('revoke','Revoke access'):'')
      )+'<div data-panel></div><small role="status"></small>';
    const panel=host.querySelector('[data-panel]'),msg=host.querySelector('[role=status]');
    let pending=false;
    async function post(action,fields){
      if(pending)return;
      pending=true;
      const buttons=host.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
      try{await api(entry.id,action,fields);if(host.isConnected)await refresh()}
      catch(err){msg.textContent=err.message||'Check the request and try again.'}
      finally{pending=false;buttons.forEach(b=>b.disabled=false)}
    }
    host.onclick=e=>{
      const key=e.target.closest('[data-ledger]')?.dataset.ledger;
      if(!key||pending)return;
      msg.textContent='';
      if(key==='back'){panel.replaceChildren();return}
      if(key==='edit'){
        if(panel.querySelector('form'))return;
        panel.innerHTML=editor(d);
        const form=panel.querySelector('form');
        const check=()=>{
          const gaps=[];
          for(let n=0;n<3;n++){
            const values=fields.slice(1).map(([k])=>cents(form.elements[k+n].value.trim(),k==='received'));
            if(values.includes(null))continue;
            const [payments,one,refund,fee,net]=values;
            const gap=net-(payments+one-refund-fee);
            if(gap)gaps.push(month(nextMonth(d.period_start,n))+' '+(gap<0?'−':'+')+'$'+(Math.abs(gap)/100).toFixed(2));
          }
          form.querySelector('[data-variance]').textContent=gaps.length?'Payout differences · '+gaps.join(' · ')+'. Check timing and adjustments before submitting.':'';
        };
        form.oninput=e=>{if(e.target!==form.elements.consent)form.elements.consent.checked=false;check()};
        form.querySelector('[data-ledger=paste]').onclick=()=>{
          const raw=form.querySelector('textarea'),error=form.querySelector('[data-paste-status]');
          const rows=raw.value.replace(/\r/g,'').replace(/\n+$/,'').split('\n').map(row=>row.split(row.includes('\t')?'\t':',').map(v=>v.trim()));
          if(rows.length!==3||rows.some(row=>row.length!==6||row.some((v,i)=>!(i===0&&v==='')&&cents(v,i===5)===null))){
            error.textContent='Use 3 rows of 6 plain numbers separated by tabs or commas. No currency symbols or thousands separators.';return;
          }
          rows.forEach((row,n)=>fields.forEach(([k],i)=>{form.elements[k+n].value=row[i]}));
          raw.value='';error.textContent='';form.elements.consent.checked=false;form.querySelector('details').open=false;check();
        };
        form.onsubmit=event=>{
          event.preventDefault();
          if(!form.elements.consent.checked)return;
          const months=[];
          for(let n=0;n<3;n++){
            const row={month:nextMonth(d.period_start,n)};
            for(const [k] of fields){
              const input=form.elements[k+n],value=cents(input.value.trim(),k==='received');
              if(k==='mrr'&&!input.value.trim())continue;
              if(value===null){msg.textContent='Enter a dollar amount with up to two decimal places.';input.focus();return}
              row[k]=value;
            }
            months.push(row);
          }
          post('share-records',{months});
        };
      }else if(['decline','revoke'].includes(key)){
        panel.innerHTML='<div class="consent"><p>'+(key==='decline'?'Decline this request? No totals will be shared.':'Stop access to these records and any linked report? Any previous payment record will be kept.')+'</p><div class="brief-row">'+
          button('confirm-'+key,key==='decline'?'Confirm decline':'Confirm revocation',true)+button('back','Back')+'</div></div>';
      }else if(key==='confirm-decline'||key==='confirm-revoke'){
        post(key.slice(8)+'-records');return;
      }
      panel.scrollIntoView({block:'nearest'});
    };
  }
  async function inbox(host,entries,refresh){
    if(!entries.some(m=>m.status==='accepted'))return;
    const cards=Array.from(host.querySelectorAll('article'));
    try{
      const {disclosures}=await roundApi('introductions/disclosures');
      for(const [i,entry] of entries.entries()){
        const d=disclosures.find(x=>x.intro_id===entry.id);
        if(!d||entry.status!=='accepted'||!cards[i]?.isConnected)continue;
        const slot=document.createElement('section');slot.className='seller-record';
        cards[i].append(slot);seller(slot,entry,d,refresh);
      }
    }catch{if(host.isConnected)host.insertAdjacentHTML('beforeend','<small>Could not load payout requests. Refresh to try again.</small>')}
  }
  async function buyer(box,reviews,refresh){
    const places=Array.from(box.querySelectorAll('[data-seller-request]'));
    if(!places.length)return;
    try{
      const [{matches},{disclosures}]=await Promise.all([roundApi('briefs/mine'),roundApi('introductions/disclosures')]);
      const available=matches.filter(m=>m.status==='accepted'&&m.seller_email&&!disclosures.some(d=>d.intro_id===m.id));
      for(const place of places){
        if(!place.isConnected)continue;
        const r=reviews[Number(place.dataset.sellerRequest)];
        const d=disclosures.find(x=>x.review_id===r.id);
        if(d){
          place.innerHTML='<b>Seller records · '+esc(label[d.status]||'Unavailable')+'</b><small>'+period(d)+' · Access ends '+esc(d.expires_on)+' UTC</small>'+
            (d.status==='shared'?'<small>Seller figures still need an independent check.</small>':'');
          continue;
        }
        if(!available.length)continue;
        place.innerHTML='<details><summary>Request records from a seller you met</summary>'+
          '<p>Choose the owner of this listing. Only the public URL will go to their Loka inbox. Your notes and pricing stay private.</p>'+
          '<p class="record-url">'+esc(r.url)+'</p><label>Introduced seller<select required><option value="">Select a business</option>'+
          available.map((m,i)=>'<option value="'+i+'">'+esc(m.name+' · '+m.seller_email)+'</option>').join('')+
          '</select></label><label>Reporting period<select data-range>'+windows()+'</select></label><div data-approval></div><small role="status"></small></details>';
        const select=place.querySelector('select'),prompt=place.querySelector('[data-approval]'),msg=place.querySelector('[role=status]');
        const range=place.querySelector('[data-range]');
        range.onchange=select.onchange=()=>{
          msg.textContent='';prompt.replaceChildren();if(!select.value)return;
          const m=available[Number(select.value)];
          const start=range.value;
          prompt.innerHTML='<div class="consent"><p>Ask '+esc(m.name)+' in Loka for payouts and available month-end MRR from '+month(start)+' through '+month(nextMonth(start,2))+'? They can decline. No email, payment or offer.</p>'+button('ask','Send request in Loka',true)+'</div>';
          const b=prompt.querySelector('button');
          b.onclick=async()=>{
            b.disabled=select.disabled=range.disabled=true;
            try{await api(m.id,'ask-records',{review_id:r.id,period_start:start});if(place.isConnected)await refresh()}
            catch(e){msg.textContent=e.message||'Could not submit this request. Refresh to retry.'}
            finally{b.disabled=select.disabled=range.disabled=false}
          };
        };
      }
    }catch{for(const p of places)if(p.isConnected)p.textContent='Could not load seller permissions. Refresh to try again.'}
  }
  return {buyer,inbox};
})();

