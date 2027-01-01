// Forwards /api/trade/* to the trading gateway. The gateway reads the exchange cookie to ask who is signed in.
export async function tradeProxy(request, env, publicOrigin) {
  const url = new URL(request.url);
  const error = (status, code) => Response.json({ error: code, code }, { status, headers: { 'Cache-Control': 'no-store' } });
  if (url.origin !== publicOrigin) return error(404, 'NOT_FOUND');
  if (!['GET', 'POST'].includes(request.method)) return error(405, 'METHOD_NOT_ALLOWED');
  if (!env.TRADE_GATEWAY_URL || !env.TRADE_EDGE_KEY) return error(503, 'ENGINE_OFFLINE');
  const headers = new Headers({ 'X-Loka-Edge-Key': env.TRADE_EDGE_KEY });
  for (const name of ['Cookie', 'Origin', 'Content-Type', 'Authorization', 'X-Loka-Grant']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  try {
    const answer = await fetch(new URL(url.pathname + url.search, env.TRADE_GATEWAY_URL), {
      method: request.method, headers, body: request.method === 'POST' ? await request.arrayBuffer() : undefined,
      redirect: 'manual', signal: AbortSignal.timeout(60_000),
    });
    const out = new Headers({ 'Cache-Control': 'private, no-store' });
    for (const name of ['Content-Type', 'Location']) if (answer.headers.get(name)) out.set(name, answer.headers.get(name));
    return new Response(answer.body, { status: answer.status, headers: out });
  } catch { return error(503, 'ENGINE_OFFLINE'); }
}
