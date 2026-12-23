// Offline build step. Only the deployed, canonical exchange may opt into login.
// Never fall back to an address from a form, guest cookie, or account label.
function privateIdentity() {
  const name='__Host-loka_identity';
  const clear=name+'=; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=0';
  const seconds=()=>Math.floor(Date.now()/1000);
  const enabled=(req,env)=>env?.LOKA_ACQUISITIONS_SIGN_IN==='privy-email' &&
    new URL(req.url).origin==='https://exchange.loka.cash';
  const reply=(data,status=200,cookie)=>Response.json(data,{status,headers:{
    'Cache-Control':'private, no-store',
    ...(cookie?{'Set-Cookie':cookie}:{})
  }});
  const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
  const read=async req=>{
    const value=req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-loka_identity=([\da-f-]{36})(?:;|$)/)?.[1];
    return value?digest(value):null;
  };
  const check=async token=>{
    if(typeof token!=='string'||!token.length||token.length>16384)return null;
    const {payload:p}=await jwtVerify(token,keys,{
      issuer:'privy.io',audience:PRIVY_APP,algorithms:['ES256'],requiredClaims:['sub','exp','iat']
    });
    if(!/^did:privy:[a-z0-9_-]{1,128}$/i.test(p.sub)||p.iat>seconds()+15||!Number.isInteger(p.exp))return null;
    return p;
  };
  async function verified(req){
    const value=req.headers.get('Authorization')?.match(/^Bearer ([^\s]+)$/)?.[1];
    const input=await req.json();
    const access=await check(value);
    if(!access||typeof access.sid!=='string'||!access.sid||'linked_accounts' in access)return null;
    const identity=await check(input.identity);
    if(!identity||identity.sub!==access.sub||identity.sid && identity.sid!==access.sid)return null;
    const linked=typeof identity.linked_accounts==='string'?JSON.parse(identity.linked_accounts):identity.linked_accounts;
    if(!Array.isArray(linked))return null;
    const emails=new Set();
    for(const a of linked){
      if(a?.type!=='email'||typeof a.address!=='string')continue;
      const at=a.latest_verified_at??a.verified_at??a.verifiedAt;
      if(!Number.isFinite(at)||at<=0||at>seconds()+15)continue;
      const email=a.address.trim().toLowerCase();
      if(email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))emails.add(email);
    }
    if(emails.size!==1||typeof input.email!=='string'||!emails.has(input.email.trim().toLowerCase()))return null;
    const exp=Math.min(access.exp,identity.exp,seconds()+3600);
    return exp>seconds()?{id:access.sub,email:[...emails][0],exp}:null;
  }
  async function account(req,env) {
    if(!enabled(req,env))return null;
    const hash=await read(req);
    if(!hash)return null;
    return env.DB.prepare('SELECT account_id AS id, email, expires_at AS exp FROM acquisition_sessions WHERE session_hash=? AND expires_at>?').bind(hash,seconds()).first();
  }
  async function route(req,env,path){
    if(path==='/auth/status'&&req.method==='GET')return reply({enabled:enabled(req,env)});
    if(req.method!=='POST'||req.headers.get('Origin')!==new URL(req.url).origin)return reply({error:'Forbidden'},403);
    if(path==='/auth/signout'){
      const hash=await read(req);
      if(hash&&enabled(req,env))await env.DB.prepare('DELETE FROM acquisition_sessions WHERE session_hash=?').bind(hash).run();
      return reply({ok:true},200,clear);
    }
    if(path!=='/auth/session'||!enabled(req,env))return reply({error:'Email sign-in is paused.'},403);
    const who=await verified(req).catch(()=>null);
    if(!who)return reply({error:'Unable to confirm this account and its verified email. Sign in again.'},401);
    const raw=crypto.randomUUID();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM acquisition_sessions WHERE expires_at<=? OR session_hash=?').bind(seconds(),await read(req)),
      env.DB.prepare('INSERT INTO acquisition_sessions(session_hash,account_id,email,expires_at) VALUES(?,?,?,?)').bind(await digest(raw),who.id,who.email,who.exp)
    ]);
    return reply({ok:true,email:who.email},200,name+'='+raw+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age='+Math.max(0,who.exp-seconds()));
  }
  return {account,route};
}

function unique(source,needle,next){
  const i=source.indexOf(needle);
  if(i<0||source.lastIndexOf(needle)!==i)throw Error('Identity integration point moved '+needle.slice(0,50));
  return source.slice(0,i)+next+source.slice(i+needle.length);
}
function block(source,start,end,next){
  const i=source.indexOf(start),j=source.indexOf(end,i);
  if(i<0||j<i)throw Error('Unknown session layout');
  return unique(source,source.slice(i,j),next+'\n');
}
export function buildIdentity({code,migration}){
  code=unique(code,'zh.auth.email.loginWithCode(e,t),zh.getAccessToken()}','zh.auth.email.loginWithCode(e,t),{access:await zh.getAccessToken(),identity:await zh.getIdentityToken()}}');
  code=block(code,"if(path==='/auth/session')return Response.json(","if(path==='/api/v1/public-rounds'",
    "if(['/auth/session','/auth/signout','/auth/status'].includes(path))return privateLogin.route(request,env,path);");
  code=block(code,'async function authenticated(token){','async function sharedApi(req,db,path){',
    'const privateLogin=('+String(privateIdentity)+')();');
  code=unique(code,'await siteAccount(request)','await privateLogin.account(request,env)');
  code=unique(code,'sharedApi(request,env.DB,path.slice(12))','sharedApi(request,env.DB,path.slice(12),env)');
  code=unique(code,'async function sharedApi(req,db,path){','async function sharedApi(req,db,path,env){');
  code=unique(code,'const account=await siteAccount(req), key=account?\'account:\'+account.id:guest;',[
    "const account=await privateLogin.account(req,env), key=account?'account:'+account.id:guest;",
    " const ws=req.headers.get('X-Loka-Workspace');",
    " const expected=account?'loka-user-'+encodeURIComponent(account.id)+'-':'loka-market-';",
    " if(ws!==expected && (ws!==null || (account && /^(sales|briefs|reviews|introductions|claim-account)(\\/|$)/.test(path))))return reply({error:'Account changed. Reload to continue.'},409);"
  ].join('\n'));
  return {code,migration:migration+'\n'+
    'CREATE TABLE IF NOT EXISTS acquisition_sessions (session_hash TEXT PRIMARY KEY,account_id TEXT NOT NULL,email TEXT NOT NULL,expires_at INTEGER NOT NULL);\n'+
    'CREATE INDEX IF NOT EXISTS acquisition_session_expiry ON acquisition_sessions(expires_at);\n'};
}
