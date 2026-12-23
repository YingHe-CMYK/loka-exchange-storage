// Requires Playwright, Chrome and the sibling loka-growth project. All three databases are isolated.
const assert = require('node:assert/strict')
const { chromium } = require(process.env.LOKA_PLAYWRIGHT || 'playwright')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { mkdtempSync, readFileSync } = require('node:fs')
const { request } = require('node:http')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { createInterface } = require('node:readline')

const root = resolve(__dirname, '..')
const dest = '/slices/'
const source = readFileSync(join(root, 'web/index.html'), 'utf8')
assert(!source.includes(dest))
assert(!source.includes('Slice market'))

// No CLI watcher, no live ports. Check the actual request *as received by* the other service.
const launch = `
import server, threading, sqlite3, os, sys, re
sys.path.insert(0,'../loka-growth')
import desk
class Inspect(desk.Local):
    def check_headers(self):
        assert not self.headers.get('Authorization')
        assert not self.headers.get('Referer')
        assert not self.headers.get('X-Loka-Account')
        assert self.headers.get('Cookie') is None or re.fullmatch('pilot=[a-f0-9]{32}', self.headers['Cookie'])
        assert '?' not in self.path
    def do_GET(self):
        self.check_headers()
        return super().do_GET()
    def do_POST(self):
        self.check_headers()
        assert self.headers.get('Origin')=='http://127.0.0.1:'+str(self.server.server_port)
        return super().do_POST()
    def end_headers(self):
        self.send_header('Set-Cookie','loka_demo=forbidden; Path=/')
        self.send_header('Access-Control-Allow-Origin','*')
        super().end_headers()
with server.ThreadingHTTPServer(('127.0.0.1',0),Inspect) as desk_server:
    desk_server.dbpath=os.environ['TEST_DB']
    db=sqlite3.connect(desk_server.dbpath)
    desk.init(db)
    db.close()
    server.SLICE_PORT=desk_server.server_port
    threading.Thread(target=desk_server.serve_forever, daemon=True).start()
    with server.ThreadingHTTPServer(('127.0.0.1',0), server.H) as app:
        print(app.server_port,flush=True)
        app.serve_forever()
`

async function run() {
  const temp = mkdtempSync(join(tmpdir(), 'exchange-nav-'))
  const child = spawn('python3', ['-B','-c',launch], {
    cwd: root,
    env: {...process.env, LOKA_INVESTOR_DB: join(temp,'investor.sqlite'), LOKA_MARKET_DB: join(temp,'market.sqlite'), TEST_DB:join(temp,'slices.sqlite')},
    stdio: ['ignore','pipe','pipe']
  })
  const stderr = []
  child.stderr.on('data',s=>stderr.push(String(s)))
  let browser
  try {
    const lines = createInterface({input:child.stdout})
    const [port] = await Promise.race([
      once(lines,'line'), once(child,'exit').then(()=>{ throw Error('Test exchange exited') })
    ])
    const origin = 'http://127.0.0.1:'+port
    function send(path, headers={}, body) {
      return new Promise((ok,fail)=>{
        const req=request({host:'127.0.0.1',port,method:body===undefined?'GET':'POST',path,headers},res=>{
          let text=''
          res.setEncoding('utf8').on('data',s=>text+=s).on('end',()=>ok({status:res.statusCode, headers:res.headers, text}))
        })
        req.on('error',fail)
        req.end(body)
      })
    }
    for (const headers of [{Host:'exchange.loka.cash'},{'X-Forwarded-Host':'exchange.loka.cash'}]) {
      const external = await send('/', headers)
      assert(external.text.includes('Buy/sell') && !external.text.includes(dest))
      assert.equal((await send(dest,headers)).status,403)
    }
    const home = await send(dest+'?src=ad', {Cookie:'loka_demo=private',Authorization:'private'})
    assert.equal(home.status,200)
    assert(home.text.includes('market.js'))
    assert.equal(home.headers['access-control-allow-origin'],undefined)
    const issued = home.headers['set-cookie']
    assert.equal(issued.length,1)
    assert.match(issued[0],/^slice_session=[0-9a-f]{32}; HttpOnly; SameSite=Strict; Path=\/slices\/;/)
    const api = dest+'api/exchange/read'
    const headers = {Origin:origin,Cookie:'loka_demo=private; '+issued[0].split(';')[0],Authorization:'private','X-Loka-Account':'private','Content-Type':'application/json'}
    assert.equal((await send(api, headers,'{}')).status,200)
    for (const path of ['../server.py','%2e%2e/server.py','//other.host/', 'native/../market.js','local.sqlite','native/private.js','api/exchange/read']) {
      assert.equal((await send(dest+path)).status,404,path)
    }
    for (const override of [{Host:'example.org'},{Cookie:'loka_demo=private'},{Cookie:'pilot='+'f'.repeat(32)},{Origin:null},{Origin:'http://127.0.0.1:4897'},{'Sec-Fetch-Site':'cross-site'},{Forwarded:'for=test'}]) {
      const opts={...headers,...override}
      if(opts.Origin===null)delete opts.Origin
      assert.equal((await send(api,opts,'{}')).status,403)
    }
    for (const path of ['read?host=localhost','../../api/settle','list','read/','trade']) {
      assert.equal((await send(dest+'api/exchange/'+path,headers,'{}')).status,404,path)
    }
    assert.equal((await send(api,{...headers,'Content-Type':'text/plain'},'{}')).status,415)
    for(const raw of ['[]','null','{"n":NaN}','{'])assert.equal((await send(api,headers,raw)).status,400)
    assert.equal((await send(api,headers,' '.repeat(24001))).status,413)
    assert.equal((await send(dest+'market.js?revision=3')).headers['content-type'],'application/javascript')
    console.log('PASS: isolated sessions, restricted origin, path, method, payload, response headers')
    browser = await chromium.launch({channel:'chrome',headless:true})
    for (const width of [1440,390]) {
      const ctx = await browser.newContext({viewport:{width,height:920},isMobile:width===390})
      await ctx.addCookies([{name:'loka_demo',value:'private',url:origin}])
      await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
      const page = await ctx.newPage()
      page.setDefaultTimeout(9000)
      for(const parent of ['.market-nav','header .navlinks']){
        await page.goto(origin+'/')
        if (parent==='header .navlinks') {
          await page.locator('.market-nav').getByRole('link',{name:'Buy/sell',exact:true}).click()
          await page.waitForURL(url=>url.hash==='#acquire')
        }
        const link=page.locator(parent).getByRole('link',{name:'Slice market',exact:true})
        await link.waitFor()
        assert.equal(await link.getAttribute('href'),dest)
        const bounds=await link.boundingBox()
        const overflow=await page.evaluate(()=>document.body.scrollWidth-innerWidth)
        console.log(width,parent,bounds,'page overflow',overflow)
        assert(bounds.x>=0 && bounds.x+bounds.width<=width+1)
        assert(overflow<=1)
        assert.equal(await link.evaluate(el=>el.previousElementSibling.getAttribute('href')),'#acquire')
        assert.equal(await link.getAttribute('target'),null)
        await link.click()
        await page.waitForURL(origin+dest)
        assert.equal(ctx.pages().length,1)
        const status=await page.evaluate(async()=>{
          const response=await fetch('api/exchange/read',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
          await response.json()
          return response.status
        })
        assert.equal(status,200)
        assert.equal((await ctx.cookies()).find(c=>c.name==='loka_demo').value,'private')
      }
      await ctx.close()
    }
    assert.equal(readFileSync(join(root,'web/index.html'),'utf8'),source)
    console.log('PASS: desktop and mobile use same tab with real test desk. Static and external-host pages unchanged.')
  } catch(e) {
    console.error(stderr.join('').slice(-1500))
    throw e
  } finally {
    if (browser)await browser.close()
    if(child.exitCode===null)child.kill()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
