import {mkdirSync, readFileSync, copyFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
mkdirSync('dist', {recursive:true});
// Wrap the existing browser matcher in a module-local scope.
const source = [
  'const window={};',
  readFileSync('../../web/project-matching.js','utf8'),
  readFileSync('worker.mjs','utf8')
].join('\n');
execFileSync('../../../../node_modules/.bin/esbuild',['--bundle','--format=esm','--platform=browser','--target=es2022',
  '--minify','--sourcefile=match-alerts.mjs','--outfile=dist/worker.js'],{input:source});
copyFileSync('wrangler.jsonc','dist/wrangler.jsonc');
