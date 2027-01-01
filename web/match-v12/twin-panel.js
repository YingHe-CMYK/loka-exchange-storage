// "My Twin": connect a LokaChat Twin, answer the orders it asks for, and set limits for automatic trading.
// Everything shown here comes from the server. Names and reasons are written by others, so they are only ever set as text.
import { engineMessage } from './engine-client.js';

const POLL_MS = 15_000;
const usd = (cents) => `$${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const per1000 = (e4) => `$${(e4 / 10).toLocaleString('en-US')}`;

const RESULTS = {
  connected: ['分身已连接。它现在可以看你的模拟持仓，下单前会先问你。', 'Twin connected. It can see your simulated holdings and will ask before every order.', 'ok'],
  denied: ['你没有同意授权，分身没有连接。', 'You did not allow access, so no Twin was connected.', 'warn'],
  expired: ['这次连接已过期，或登录的账号变了，请重新连接。', 'This attempt expired or your account changed. Connect again.', 'warn'],
  'in-use': ['这个分身已经连接了另一个交易所账号，请先在那个账号里断开。', 'This Twin is already connected to another exchange account. Disconnect it there first.', 'warn'],
  scopes: ['LokaChat 没有给出需要的权限，分身没有连接。', 'LokaChat did not grant the access we need, so no Twin was connected.', 'warn'],
  failed: ['没有连接成功，请稍后再试。', 'Could not connect. Try again later.', 'warn'],
};
const HOLDS = {
  company_not_allowed: ['这家公司不在自动操作的范围里', 'This company is outside your automatic limits'],
  side_not_allowed: ['自动操作没有允许这个方向', 'Your automatic limits do not allow this side'],
  over_order_limit: ['超过了单笔上限', 'Above your limit per order'],
  over_daily_limit: ['超过了今天的上限', 'Above your daily limit'],
  price_too_far: ['限价离当前报价太远', 'The limit price is too far from the current quote'],
  pool_halted: ['底池已停，需要你本人确认', 'The pool is halted, so you need to confirm this yourself'],
};
const STATUS = {
  submitting: ['正在提交', 'Submitting'], submitted: ['已提交', 'Submitted'], rejected: ['已拒绝', 'Declined'],
  expired: ['已过期', 'Expired'], cancelled: ['已取消', 'Cancelled'], failed: ['没有提交成功', 'Not submitted'],
};

const CSS = `
.twin-panel{width:min(560px,calc(100vw - 24px));max-height:calc(100dvh - 48px);padding:0;border:1px solid var(--line-default);border-radius:12px;background:var(--bg-canvas);color:var(--ink-primary);font:14px/1.6 var(--font-sans)}
.twin-panel::backdrop{background:rgba(0,0,0,.45)}
.twin-panel section{padding:16px 20px;border-top:1px solid var(--line-default)}
.twin-panel header{display:flex;justify-content:space-between;align-items:center;padding:14px 20px}
.twin-panel h2{margin:0;font-size:17px}.twin-panel h3{margin:0 0 8px;font-size:14px}.twin-panel p{margin:0 0 10px}
.twin-panel .tp-muted{color:var(--ink-muted);font-size:13px}
.twin-panel button{min-height:36px;padding:0 14px;border:1px solid var(--line-strong);border-radius:8px;background:transparent;color:inherit;font:inherit;cursor:pointer}
.twin-panel button.tp-main{background:var(--accent-solid);color:var(--accent-ink);border-color:var(--accent-solid)}
.twin-panel button:disabled{opacity:.5;cursor:default}
.twin-panel :is(button,input):focus-visible{outline:2px solid var(--ink-primary);outline-offset:2px}
.twin-panel .tp-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.twin-panel .tp-card{padding:12px 14px;margin-bottom:10px;border:1px solid var(--line-strong);border-radius:10px;overflow-wrap:anywhere}
.twin-panel .tp-card b{font-size:15px}
.twin-panel ul{margin:0;padding:0;list-style:none}.twin-panel li{display:flex;justify-content:space-between;gap:12px;padding:4px 0}
.twin-panel fieldset{margin:0 0 12px;padding:0;border:0}.twin-panel legend{padding:0;margin-bottom:4px}
.twin-panel label{display:inline-flex;align-items:center;gap:6px;margin-right:14px}
.twin-panel .tp-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:12px}
.twin-panel .tp-fields label{display:block;margin:0}
.twin-panel input[type=number]{display:block;box-sizing:border-box;width:100%;height:38px;padding:0 10px;border:1px solid var(--line-strong);border-radius:8px;background:var(--bg-canvas);color:inherit;font:inherit}
.twin-panel .tp-note{margin:0;padding:10px 20px;border-top:1px solid var(--line-default)}
.twin-panel .tp-note.is-warn{color:var(--sell)}.twin-panel .tp-note.is-ok{color:var(--buy)}
@media(max-width:860px){.v16-header .v16-top-right{flex:1 1 100%;min-width:0;flex-wrap:wrap}}`;

/** Small element helper: strings become text, never HTML. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node) node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...children.flat().filter((c) => c != null && c !== false));
  return node;
}

export function createTwinPanel({ state, engine, reload }) {
  const t = (zh, en) => (state.lang === 'zh' ? zh : en);
  const pick = (pair) => (pair ? t(pair[0], pair[1]) : '');
  document.head.append(el('style', {}, CSS));
  let dialog = null;
  let parts = null;
  let busy = false;
  let shown = ''; // which settings the form was drawn from, so a refresh does not undo what is being typed
  let known = null; // waiting requests at the last look

  const twin = () => (state.account?.user_id ? state.account.twin ?? null : null);
  const waiting = () => (twin()?.requests ?? []).filter((r) => r.status === 'pending');

  function note(text, tone = '') {
    parts.note.textContent = text;
    parts.note.className = `tp-note${tone ? ` is-${tone}` : ''}`;
    parts.note.hidden = !text;
  }

  async function act(action, done) {
    if (busy) return;
    busy = true;
    note('');
    dialog.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    let message = [done, 'ok'];
    try { await action(); } catch (err) { message = [engineMessage(err, state.lang === 'zh'), 'warn']; }
    await reload();
    busy = false;
    update(true);
    if (message[0]) note(...message);
  }

  function connection(info) {
    const c = info?.connection;
    const title = el('h3', {}, t('LokaChat 分身', 'LokaChat Twin'));
    if (!state.account?.user_id) {
      return [title, el('p', {}, t('先登录交易所，再连接分身。', 'Sign in to the exchange first, then connect your Twin.')),
        el('button', { type: 'button', className: 'tp-main', onclick: () => { dialog.close(); window.LokaAccount?.open(); } }, t('登录', 'Sign in'))];
    }
    if (!c) return [title, el('p', { className: 'tp-muted' }, t('正在读取…', 'Loading…'))];
    if (c.connected) {
      let sure = false;
      const button = el('button', { type: 'button', onclick: () => {
        if (!sure) { sure = true; button.textContent = t('确定断开？', 'Disconnect?'); return; }
        act(() => engine.twin.disconnect(), t('已断开。已经提交的委托不受影响，可以在委托列表里撤单。', 'Disconnected. Orders already submitted stay; cancel them in the order list.'));
      } }, t('断开', 'Disconnect'));
      return [title, el('p', {}, t('已连接：', 'Connected: '), el('b', {}, c.name)),
        el('p', { className: 'tp-muted' }, c.can_trade
          ? t('它能看你的模拟持仓，也能发起订单。你在这里的交易记录会同步给它。', 'It can see your simulated holdings and ask for orders. Your trading records here are shared with it.')
          : t('它能收到你的交易记录，但还没有发起订单的权限。', 'It receives your trading records, but may not ask for orders.')), button];
    }
    if (!c.available) return [title, el('p', {}, t('这里还没开通分身连接。', 'Connecting a Twin is not available here yet.'))];
    return [title,
      el('p', {}, c.broken ? t('连接已失效，可能是你在 LokaChat 里取消了授权。', 'The connection has ended. You may have removed access in LokaChat.')
        : t('连接后，分身能看你的模拟持仓和发起订单，你的交易记录也会同步给它。每一笔都会先问你。', 'Your Twin can then see your simulated holdings and ask for orders, and your trading records are shared with it. It asks you before every order.')),
      el('button', { type: 'button', className: 'tp-main', onclick: () => act(async () => { location.assign((await engine.twin.connect()).url); }, t('正在打开 LokaChat…', 'Opening LokaChat…')) },
        c.broken ? t('重新连接', 'Connect again') : t('连接分身', 'Connect my Twin'))];
  }

  function requestCard(r) {
    const buy = r.side === 'buy';
    const total = usd((r.face_cents * r.limit_e4) / 10_000);
    const left = Math.max(1, Math.round((Date.parse(r.expires_at) - Date.now()) / 3600_000));
    return el('div', { className: 'tp-card' },
      el('p', {}, el('b', {}, `${buy ? t('买入', 'Buy') : t('卖出', 'Sell')} ${r.asset_name} · ${t('面值', 'face value')} ${usd(r.face_cents)}`)),
      el('p', {}, buy ? t(`每 $1,000 最高 ${per1000(r.limit_e4)}，最多支付 ${total}`, `Up to ${per1000(r.limit_e4)} per $1,000, at most ${total} in total`)
        : t(`每 $1,000 最低 ${per1000(r.limit_e4)}，全部成交至少 ${total}`, `At least ${per1000(r.limit_e4)} per $1,000, at least ${total} if fully filled`)),
      r.reason && el('p', { className: 'tp-muted' }, t('分身的理由：', 'Your Twin says: '), r.reason),
      HOLDS[r.hold_reason] && el('p', { className: 'tp-muted' }, `${t('没有自动执行：', 'Not automatic: ')}${pick(HOLDS[r.hold_reason])}`),
      el('div', { className: 'tp-row' },
        el('button', { type: 'button', className: 'tp-main', onclick: () => act(() => engine.twin.answer(r.id, 'confirm'), t('已提交，等待每日撮合，现在还没有成交。', 'Submitted. It waits for the daily auction and is not filled yet.')) }, t('确认下单', 'Confirm order')),
        el('button', { type: 'button', onclick: () => act(() => engine.twin.answer(r.id, 'reject'), t('已拒绝，没有下单。', 'Declined. No order was placed.')) }, t('拒绝', 'Decline')),
        el('span', { className: 'tp-muted' }, t(`约 ${left} 小时后过期`, `Expires in about ${left} h`))));
  }

  function requests(info) {
    const open = waiting();
    const past = (info?.requests ?? []).filter((r) => r.status !== 'pending').slice(0, 6);
    return [el('h3', {}, t(`等你确认（${open.length}）`, `Waiting for you (${open.length})`)),
      open.length ? open.map(requestCard) : el('p', { className: 'tp-muted' }, t('分身发起的订单会出现在这里。', 'Orders your Twin asks for appear here.')),
      past.length > 0 && el('ul', { className: 'tp-muted' }, past.map((r) => el('li', {},
        el('span', {}, `${r.side === 'buy' ? t('买入', 'Buy') : t('卖出', 'Sell')} ${r.asset_name} ${usd(r.face_cents)}`),
        el('span', {}, `${r.automatic ? t('自动 · ', 'Automatic · ') : ''}${pick(STATUS[r.status])}`))))];
  }

  function settings(info) {
    const limits = info?.limits;
    const companies = state.projects.filter((p) => p.engineListed);
    const checked = (name) => [...form.querySelectorAll(`input[name=${name}]:checked`)].map((i) => i.value);
    const number = (name, label, value, max) => el('label', {}, label, el('input', { type: 'number', name, min: 1, max, step: 1, required: true, value }));
    const box = (name, value, label, on) => el('label', {}, el('input', { type: 'checkbox', name, value, checked: on }), label);
    const form = el('form', { onsubmit: (e) => {
      e.preventDefault();
      const f = new FormData(form);
      act(() => engine.twin.setMode({ mode: 'auto', order_usd: Number(f.get('order')), day_usd: Number(f.get('day')), days: Number(f.get('days')), assets: checked('asset'), sides: checked('side') }),
        t('自动操作已开启。超过限额的订单仍会先问你。', 'Automatic trading is on. Orders above your limits still ask you first.'));
    } },
    el('div', { className: 'tp-fields' },
      number('order', t('单笔上限（面值，美元）', 'Limit per order (face value, $)'), limits?.order_usd ?? 1000, 10_000_000),
      number('day', t('每天上限（面值，美元）', 'Daily limit (face value, $)'), limits?.day_usd ?? 5000, 10_000_000),
      number('days', t('几天后自动关闭', 'Turn off after (days)'), 7, 30)),
    el('fieldset', {}, el('legend', {}, t('可以交易的公司', 'Companies it may trade')), companies.map((p) => box('asset', p.domain, p.engine.name, limits?.assets.includes(p.domain) ?? false))),
    el('fieldset', {}, el('legend', {}, t('可以做的操作', 'What it may do')), box('side', 'buy', t('买入', 'Buy'), limits?.sides.includes('buy') ?? true), box('side', 'sell', t('卖出', 'Sell'), limits?.sides.includes('sell') ?? false)),
    el('div', { className: 'tp-row' }, el('button', { type: 'submit', className: limits ? '' : 'tp-main' }, limits ? t('更新限额', 'Update limits') : t('开启自动操作', 'Turn on automatic trading'))));
    return [el('h3', {}, t('下单方式', 'How orders are placed')),
      limits
        ? el('div', { className: 'tp-card' },
          el('p', {}, el('b', {}, t('自动操作已开启', 'Automatic trading is on'))),
          el('p', {}, t(`今天已用 $${limits.used_today_usd.toLocaleString('en-US')} / $${limits.day_usd.toLocaleString('en-US')}，${new Date(limits.expires_at).toLocaleDateString('zh-CN')} 自动关闭。`,
            `Used today: $${limits.used_today_usd.toLocaleString('en-US')} of $${limits.day_usd.toLocaleString('en-US')}. Turns off on ${new Date(limits.expires_at).toLocaleDateString('en-US')}.`)),
          el('button', { type: 'button', className: 'tp-main', onclick: () => act(() => engine.twin.setMode({ mode: 'confirm' }), t('已停止，之后每一笔都会先问你。', 'Stopped. Your Twin now asks before every order.')) }, t('停止自动操作', 'Stop automatic trading')))
        : el('p', {}, t('现在每一笔都要你确认。也可以让分身在下面的限额内直接下单，不用再问你。', 'Every order needs your confirmation now. You can also let your Twin place orders within these limits without asking.')),
      form];
  }

  function build() {
    parts = { title: el('h2', { id: 'twinPanelTitle' }), close: el('button', { type: 'button', onclick: () => dialog.close() }), note: el('p', { role: 'status', hidden: true }), connection: el('section'), requests: el('section'), settings: el('section') };
    dialog = el('dialog', { className: 'twin-panel', 'aria-labelledby': 'twinPanelTitle' }, el('header', {}, parts.title, parts.close), parts.note, parts.connection, parts.requests, parts.settings);
    document.body.append(dialog);
  }

  function update(force = false) {
    if (!dialog?.open || busy) return;
    const info = twin();
    parts.title.textContent = t('分身连接', 'My Twin');
    parts.close.textContent = t('关闭', 'Close');
    const key = JSON.stringify([state.lang, state.account?.user_id, info]);
    if (force || key !== parts.key) {
      parts.key = key;
      parts.connection.replaceChildren(...connection(info).flat().filter(Boolean));
      parts.requests.hidden = !info?.connection.connected && !info?.requests.length;
      parts.requests.replaceChildren(...requests(info).flat().filter(Boolean));
    }
    parts.settings.hidden = !info?.connection.can_trade;
    const basis = JSON.stringify([state.lang, state.account?.user_id, info?.limits, state.projects.filter((p) => p.engineListed).length]);
    if (force || basis !== shown) {
      shown = basis;
      parts.settings.replaceChildren(...settings(info).flat().filter(Boolean));
    }
  }

  function open() {
    if (!dialog) build();
    note('');
    if (!dialog.open) dialog.showModal();
    update(true);
  }

  /** Shows the outcome after returning from LokaChat, and opens the panel for links sent by the Twin. */
  function fromAddress() {
    const url = new URL(location.href);
    const result = url.searchParams.get('twin');
    if (!result) return;
    url.searchParams.delete('twin');
    history.replaceState(null, '', url);
    open();
    if (RESULTS[result]) note(pick(RESULTS[result]), RESULTS[result][2]);
  }

  setInterval(async () => {
    if (document.hidden || busy || !twin()?.connection.connected) return;
    await engine.twin.refresh().catch(() => {});
    const now = waiting().length;
    if (known !== null && now !== known) await reload();
    known = now;
    update();
  }, POLL_MS);

  return { open, update, fromAddress, waiting: () => waiting().length };
}
