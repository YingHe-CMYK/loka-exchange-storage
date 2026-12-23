// Serve the Twin checkout alongside the Exchange demo at http://127.0.0.1:4876.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {dirname, extname, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeExchangeWorker} from '../deploy/pages/_worker.js';

const demo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(demo, '../../sites/lokachat-twin-demo/dist');
const upstream = 'http://127.0.0.1:4876';
const port = 4880;
const allowedHosts = new Set(['localhost:' + port, '127.0.0.1:' + port]);
const allowedPaths = /^\/api\/(?:discovery|twin-(?:research|contact)\/[a-z0-9.-]+)$/i;
const mime = {'.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.json':'application/json', '.svg':'image/svg+xml',
  '.png':'image/png', '.webp':'image/webp', '.woff2':'font/woff2', '.wasm':'application/wasm'};

const edge = makeExchangeWorker({});
const localBinding = {fetch(request) {
  const path = new URL(request.url).pathname;
  return fetch(upstream + path, {headers:{Accept:'application/json'}, signal:AbortSignal.timeout(10000)});
}};

const server = createServer(async (request, response) => {
  try {
    if (!allowedHosts.has(request.headers.host) || !['GET','HEAD'].includes(request.method)) {
      response.writeHead(403).end(); return;
    }
    const url = new URL(request.url, 'http://127.0.0.1:' + port);
    if (url.pathname.startsWith('/api/')) {
      if (!allowedPaths.test(url.pathname)) {response.writeHead(404).end(); return}
      const result = await edge.fetch(new Request(url, {headers:{Accept:'application/json'}}), {
        EXCHANGE:localBinding, ASSETS:localBinding
      });
      response.writeHead(result.status, {'Content-Type':result.headers.get('Content-Type') || 'application/json',
        'Cache-Control':'no-store'});
      response.end(request.method === 'HEAD' ? undefined : Buffer.from(await result.arrayBuffer())); return;
    }
    const file = resolve(dist, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(dist + sep)) {response.writeHead(404).end(); return}
    const bytes = await readFile(file);
    response.writeHead(200, {'Content-Type':mime[extname(file)] || 'application/octet-stream',
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    response.end(request.method === 'HEAD' ? undefined : bytes);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 503).end();
  }
});
server.listen(port, '127.0.0.1', () => console.log('Twin preview: http://127.0.0.1:' + port));
