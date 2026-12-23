import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { buildServer } from './server/build.mjs';
import { buildIdentity } from './identity.mjs';

export const deps=createRequire(new URL('../../../../sites/loka-chat-pages/live-service/package.json',import.meta.url));
export const sourceHash='9fe42280b9d958e66e363222a9c2cba01c81abbd243637387c699ce3529e45e5';
export async function candidate(file,{client=true}={}){
  if(!file||!existsSync(file))throw Error('Supply the reviewed source map via LOKA_WORKER_MAP');
  const map=JSON.parse(readFileSync(file,'utf8'));
  const get=name=>map.sourcesContent[map.sources.indexOf('dist/server/'+name)];
  const source=get('index.js');
  if(!source||createHash('sha256').update(source).digest('hex')!==sourceHash)
    throw Error('Re-review the deployed version before adapting a new build.');
  const result=buildIdentity(buildServer(source));
  if(client)result.code=(await import('./client/build.mjs')).buildClient(result.code);
  if(result.code.includes("email:'Loka account · '")||result.code.includes('window.LOKA_TEST_'))throw Error('Unusable account data');
  return {...result,get};
}
export async function compile(input){
  // No artifacts on disk. Production dependencies are resolved locally only.
  const {build}=deps('esbuild');
  const out=await build({stdin:{contents:input.code,sourcefile:'candidate.js',resolveDir:new URL('../../../../sites/loka-chat-pages/live-service/',import.meta.url).pathname.replaceAll('%20',' ')},
    bundle:true,platform:'browser',target:'es2022',format:'esm',write:false,
    logLevel:'silent',plugins:[{name:'recovered-siblings',setup(build){
      build.onResolve({filter:/^\.\/(stripe|open-metrics|discovery)\.mjs$/},args=>({namespace:'loka',path:args.path.slice(2)}));
      build.onLoad({filter:/.*/,namespace:'loka'},args=>({contents:input.get(args.path),loader:'js'}));
    }}]});
  return out.outputFiles[0].text;
}
