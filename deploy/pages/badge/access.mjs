// A private browser nonce proves possession of the public DNS challenge's preimage.
export async function access(req,domain,query=fetch){
 const name='__Host-loka-claim-'+domain
 const headers={'Cache-Control':'private, no-store','Vary':'Cookie'}
 const send=(data,status=200)=>Response.json(data,{status,headers})
 const start=req.method==='POST'
 if(start&&req.headers.get('Origin')!==new URL(req.url).origin)return send({},403)
 if(!start&&req.method!=='GET')return send({},405)
 let secret=req.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.split('=')[1]
 if(!/^[a-f0-9]{64}$/.test(secret||'')){
  if(!start)return send({verified:false})
  secret=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('')
  headers['Set-Cookie']=name+'='+secret+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000'
 }
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(domain+':'+secret))
 const value='loka-claim='+Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
 const record='_loka-research.'+domain
 if(start)return send({record,value})
 try{
  const r=await query('https://cloudflare-dns.com/dns-query?type=TXT&name='+encodeURIComponent(record),{headers:{accept:'application/dns-json'},signal:AbortSignal.timeout(7000)})
  if(!r.ok)throw Error()
  const data=await r.json()
  if(![0,3].includes(data.Status))throw Error()
  return send({verified:!!data.Answer?.some(a=>a.type===16&&a.name.toLowerCase().replace(/\.$/,'')===record&&a.data==='"'+value+'"')})
 }catch{return send({verified:false},503)}
}
