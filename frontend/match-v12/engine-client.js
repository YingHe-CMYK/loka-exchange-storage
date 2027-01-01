// Connects the exchange page to the trading engine through the exchange's own backend.
// Balances, positions, orders and fills always come from the server; none are kept in the browser.
const PRICE_ONE = 10000;
const usd = (cents) => Math.floor(cents) / 100;
const per1000 = (e4) => `$${(e4 / 10).toFixed(1).replace(/\.0$/, '')}`;

const MESSAGES = {
  SIGN_IN_REQUIRED: ['请先登录', 'Sign in first'],
  TWIN_REQUIRED: ['请先注册 Twin', 'Register your Twin first'],
  INVALID_TWIN_NAME: ['Twin 名称只能用文字、数字、空格、点、横线和下划线，最多 32 个字符', 'Use up to 32 letters, numbers, spaces, dots, hyphens or underscores'],
  INSUFFICIENT_BALANCE: ['可用余额或持仓不足（未撮合的委托也会占用额度）', 'Not enough available balance or units. Open orders also reserve them.'],
  OPPOSITE_ORDER_OPEN: ['这家公司还有反方向的委托，请先撤单', 'Cancel your open orders on the other side first'],
  MARKET_HALTED: ['这家公司已暂停交易', 'Trading is halted for this company'],
  MARKET_NOT_OPEN: ['这家公司目前不接受委托', 'This company is not accepting orders'],
  NO_PRICE: ['引擎今天没有报价，请改用限价委托', 'The engine has no price today. Use a limit order.'],
  ASSET_NOT_LISTED: ['这个标的还没接入交易引擎', 'This asset is not on the trading engine yet'],
  ORDER_CLOSED: ['这笔委托已经撮合或关闭，不能撤销', 'This order has already been matched or closed'],
  ORDER_UNCONFIRMED: ['引擎还没有确认这笔委托，请先看委托列表，不要重复提交', 'The engine has not confirmed this order yet. Check your orders before sending another.'],
  TWIN_NOT_CONNECTED: ['分身没有连接，请重新连接', 'Your Twin is not connected. Connect it again.'],
  TWIN_ALREADY_CONNECTED: ['已经连接了一个分身，请先断开', 'A Twin is already connected. Disconnect it first.'],
  TWIN_CONNECT_OFF: ['这里还没开通分身连接', 'Connecting a Twin is not available here yet'],
  REQUEST_CLOSED: ['这个请求已经处理过或过期了', 'This request was already answered or has expired'],
  INVALID_LIMITS: ['请检查限额：每天上限不能小于单笔上限，至少选一家公司和一个操作，最长 30 天', 'Check the limits: the daily limit must not be below the limit per order, choose at least one company and one action, 30 days at most'],
  TOO_MANY_REQUESTS: ['操作太频繁，请一分钟后再试', 'Too many requests. Try again in a minute.'],
  ENGINE_OFFLINE: ['交易引擎没有响应，请刷新委托列表确认后再试', 'The trading engine did not answer. Check your orders before trying again.'],
};

export function engineMessage(err, isZh) {
  const known = MESSAGES[err?.code];
  if (known) return known[isZh ? 0 : 1];
  return isZh ? '没有提交成功，请先查看委托列表，再重试' : 'That did not go through. Check your orders, then try again.';
}

async function call(path, body) {
  const response = await fetch(path, body
    ? { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : { credentials: 'same-origin', cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Request failed'), { code: data.code, answered: true });
  return data;
}

/** Attaches the engine's daily quote. data.js shows it as it is; a company without one gets no engine price. */
export function withEnginePrices(projects, markets) {
  const byId = new Map(markets.map((m) => [m.asset_id, m]));
  return projects.map((p) => {
    const m = byId.get(p.domain);
    return m ? { ...p, engineListed: true, engine: m } : { ...p, engineListed: false, engine: null };
  });
}

/** Turns the server's portfolio into the lists the page already draws. */
export function toLedger({ markets, orders }, isZh) {
  const href = (id) => `#cash/${encodeURIComponent(id)}`;
  const positions = markets.filter((m) => m.face_cents > 0).map((m) => ({
    key: `cash:${m.asset_id}`, href: href(m.asset_id), name: m.name, tag: 'Cashflow', mode: 'market',
    units: usd(m.face_cents), markUsd: m.bid_e4 ? usd((m.face_cents * m.bid_e4) / PRICE_ONE) : null,
  }));
  const openOrders = orders.filter((o) => o.status === 'open').map((o) => ({
    id: o.id, assetId: o.asset_id, assetName: o.asset_name, side: o.side, faceValue: usd(o.face_cents),
    triggerPer1000: o.limit_e4 / 10, ts: new Date(o.created_at).toLocaleTimeString(isZh ? 'zh-CN' : 'en-US', { hour12: false }),
    ruleLabel: `${o.side === 'buy' ? 'Buy ≤' : 'Sell ≥'} ${per1000(o.limit_e4)}`,
  }));
  const fills = orders.filter((o) => ['filled', 'partial', 'unfilled'].includes(o.status)).map((o) => {
    const cash = o.fills.reduce((n, f) => n + f.cash_cents, 0);
    // The pool holds back part of what it pays a seller, so less than the traded amount arrives at first.
    const held = o.side === 'sell' ? o.fills.reduce((n, f) => n + (f.holdback_cents ?? 0), 0) : 0;
    return {
      id: o.id, ts: o.run_day || '—', assetName: o.asset_name, side: o.side, href: href(o.asset_id),
      priceLabel: o.filled_cents > 0 ? per1000((cash / o.filled_cents) * PRICE_ONE) : isZh ? '未成交' : 'Unfilled',
      notionalUsd: usd(cash), heldUsd: usd(held), receivedUsd: usd(cash - held), actor: o.by_twin ? 'Twin' : isZh ? '本人' : 'You', partial: o.status === 'partial',
    };
  });
  return { positions, openOrders, fills };
}

export function createEngineClient(state) {
  let markets = [];
  let portfolio = null;
  let baseProjects = null;
  let unanswered = null; // reuse the key only when no answer arrived, so a retry cannot order twice
  let seq = 0;

  function apply() {
    baseProjects ??= state.projects;
    state.projects = withEnginePrices(baseProjects, markets);
    Object.assign(state, toLedger(portfolio ?? { markets: [], orders: [] }, state.lang === 'zh'));
    this.syncBalance();
  }

  return {
    setProjects(rows) {
      baseProjects = rows;
      apply.call(this);
    },
    /** The engine keeps simulated cash per company: show the open company's, or the total on the list page. */
    syncBalance() {
      const mine = portfolio?.markets ?? [];
      const one = state.selectedId && mine.find((m) => m.asset_id === state.selectedId);
      state.heldBackUsd = one ? usd(one.held_back_cents) : 0;
      state.balanceUsd = Math.floor(usd(one ? one.available_cash_cents : state.selectedId ? 0 : mine.reduce((n, m) => n + m.available_cash_cents, 0)));
    },
    async refresh() {
      const mine = (seq += 1);
      const signedIn = Boolean(state.account?.user_id);
      const data = await call(signedIn ? '/api/trade/portfolio' : '/api/trade/markets');
      if (mine !== seq || signedIn !== Boolean(state.account?.user_id)) return; // a newer request or account won
      markets = data.markets;
      portfolio = signedIn ? data : null;
      if (signedIn) state.account.twin = data.twin;
      apply.call(this);
    },
    /** Hide the previous account immediately, before the next one has loaded. */
    clear() {
      seq += 1;
      portfolio = null;
      unanswered = null;
      apply.call(this);
    },
    relabel() { apply.call(this); },
    async placeOrder({ assetId, side, face, limitPer1000 = null }) {
      const order = { asset_id: assetId, side, face_usd: face, limit_per_1000: limitPer1000, via: 'twin' };
      const same = JSON.stringify(order);
      const key = unanswered?.same === same ? unanswered.key : crypto.randomUUID();
      unanswered = { same, key };
      try {
        const result = await call('/api/trade/orders', { ...order, client_key: key });
        unanswered = null;
        return result.order;
      } catch (err) {
        if (err.answered && err.code !== 'ORDER_UNCONFIRMED') unanswered = null;
        throw err;
      }
    },
    cancel: (id) => call(`/api/trade/orders/${encodeURIComponent(id)}/cancel`, {}),
    saveTwin: (name, riskTier) => call('/api/trade/twin', { name, risk_tier: riskTier }),
    twin: {
      async refresh() {
        const who = state.account?.user_id;
        const { twin } = await call('/api/trade/twin');
        if (who && state.account?.user_id === who) state.account.twin = twin;
      },
      connect: () => call('/api/trade/twin/connect', {}),
      disconnect: () => call('/api/trade/twin/disconnect', {}),
      setMode: (settings) => call('/api/trade/twin/mode', settings),
      answer: (id, choice) => call(`/api/trade/proposals/${encodeURIComponent(id)}/${choice}`, {}),
    },
    topUp: (assetId) => call('/api/trade/top-up', { asset_id: assetId }),
  };
}
