// Integration fixture. All worker egress is intercepted, including Privy.
// There are no real accounts, verification codes, messages, or live databases.
import {candidate,compile,deps} from './candidate.mjs';

import assert from 'node:assert/strict';
const {Miniflare,convertV4MiniflareOptions}=deps('miniflare');
const {SignJWT,generateKeyPair,exportJWK}=deps('jose');
export const origin='https://exchange.loka.cash';
export const scope=id=>id?'loka-user-'+encodeURIComponent('did:privy:'+id)+'-':'loka-market-';
export async function fixture({enabled=true,client=false,staff=null}={}){
  const input=await candidate(process.env.LOKA_WORKER_MAP,{client});
  const script=await compile(input);
  const app=input.code.match(/\nconst PRIVY_APP='([^']+)'/)[1];
  const keys=await generateKeyPair('ES256');
  const jwk={...await exportJWK(keys.publicKey),kid:'offline',use:'sig',alg:'ES256'};
  const egress=[];
  const main={modules:true,script,compatibilityDate:'2025-06-01',d1Databases:{DB:'test-only'},
    bindings:enabled?{LOKA_ACQUISITIONS_SIGN_IN:'privy-email'}:{},
    outboundService:async req=>{
      if(req.url!=='https://auth.privy.io/api/v1/apps/'+app+'/jwks.json'){
        egress.push(new URL(req.url).pathname);
        return new Response('Offline only',{status:403});
      }
      return Response.json({keys:[jwk]});
    }
  };
  const options=staff?{workers:[{...main,name:'exchange'},{...staff,modules:true,name:'staff',
    compatibilityDate:main.compatibilityDate,d1Databases:main.d1Databases}]}:main;
  const mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,...options}));
  const db=await mf.getD1Database('DB',staff?'exchange':undefined);
  const ddl=[
    'CREATE TABLE account_claims(guest TEXT PRIMARY KEY,account TEXT NOT NULL,drafts TEXT NOT NULL,claimed_at TEXT DEFAULT CURRENT_TIMESTAMP)',
    'CREATE TABLE shared_rounds(owner TEXT, client_key TEXT, UNIQUE(owner,client_key))',
    'CREATE TABLE subscriptions(investor TEXT)',
    'CREATE TABLE sale_pages(id TEXT PRIMARY KEY,owner TEXT,workspace_key TEXT,name TEXT,sector TEXT,description TEXT,mrr REAL,asking REAL,margin REAL,active INTEGER DEFAULT 1,UNIQUE(owner,workspace_key))',
    'CREATE TABLE sale_inquiries(id TEXT PRIMARY KEY,listing TEXT,buyer TEXT,email TEXT,message TEXT,created TEXT,UNIQUE(listing,buyer))'
  ];
  const statements=input.migration.replace(/--.*$/gm,'').split(/;(?!\s*END;)/).map(s=>s.trim()).filter(Boolean);
  try{await db.batch([...ddl,...statements].map(s=>db.prepare(s)))}catch(e){await mf.dispose();throw e}
  const tokens=async (id,edit={})=>{
    const now=Math.floor(Date.now()/1000),email=id+'@example.test';
    const sign=claims=>new SignJWT({sub:'did:privy:'+id,iss:'privy.io',aud:app,iat:now,exp:now+120,...claims})
      .setProtectedHeader({alg:'ES256',kid:'offline'}).sign(keys.privateKey);
    const access=await sign({sid:'fixture-'+id,...edit.access});
    const identity=await sign({linked_accounts:JSON.stringify([{type:'email',address:email,verified_at:now-60}]),...edit.identity});
    return {access,identity,email};
  };
  async function call(path,{cookie='',body,authorization,from=origin,host=origin,id,expected=200,ws=scope(id)}={}){
    const response=await mf.dispatchFetch(host+path,{method:body?'POST':'GET',headers:{
      Origin:from,Cookie:cookie,'Content-Type':'application/json',
      ...(ws?{'X-Loka-Workspace':ws}:{}),...(authorization?{Authorization:'Bearer '+authorization}:{})
    },body:body?JSON.stringify(body):undefined});
    const data=response.headers.get('Content-Type')?.includes('json')?await response.json():await response.text();
    assert.equal(response.status,expected,path+' '+response.status+' '+String(data?.error||'').slice(0,90));
    const raw=response.headers.get('Set-Cookie')||'';
    return {cookie:raw.split(/;(?!\s*END;)/)[0],raw,data};
  }
  async function login(id,edit={},expected=200,options={}){
    const {access,identity,email}=await tokens(id,edit);
    return call('/auth/session',{body:{identity,email},authorization:access,expected,...options});
  }
  return {mf,db,login,call,tokens,egress,dispose:()=>mf.dispose()};
}
