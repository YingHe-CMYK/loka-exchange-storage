// Production exchange account. The exchange owns the session cookie. Provider
// credentials stay inside the verification call and never become page state.
(() => {
  'use strict';
  // Other tabs must clear private views on account changes. The notification
  // carries no credentials and never replaces the server's session check.
  let channel;
  try { channel = new BroadcastChannel('loka-exchange-session'); } catch {}
  function change(signedIn, broadcast = true) {
    if (broadcast) channel?.postMessage({signedIn});
    window.dispatchEvent(new CustomEvent('loka:session-change', {detail:{signedIn}}));
  }
  if (channel) channel.onmessage = event => {
    document.getElementById('loka-account')?.close();
    change(event.data?.signedIn === true,false);
  };
  let nextSend = 0;

  async function exchange(path, body, access) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch('/api/v2/' + path, {
        method: body === undefined ? 'GET' : 'POST',
        credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: controller.signal,
        headers: {Accept:'application/json', ...(body === undefined ? {} : {'Content-Type':'application/json'}),
          ...(access ? {Authorization:'Bearer ' + access} : {})},
        ...(body === undefined ? {} : {body:JSON.stringify(body)})
      });
      if (path === 'rounds/account' && response.status === 401) return {user_id:null};
      const result = await response.json().catch(() => null);
      if (!response.ok || !result || typeof result !== 'object' || result.error || result.ok === false) {
        throw Object.assign(new Error('Account request failed'), {status:response.status});
      }
      return result;
    } finally { clearTimeout(timeout); }
  }

  function open() {
    if (document.getElementById('loka-account')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'loka-account';
    dialog.setAttribute('aria-labelledby','loka-account-title');
    dialog.innerHTML = '<div class="la-head"><img src="/loka-logo.svg" alt="Loka" width="84" height="25">' +
      '<button type="button" class="la-close" aria-label="Close account dialog"><svg viewBox="0 0 20 20" aria-hidden="true" width="20" height="20"><path d="m4 4 12 12M4 16 16 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div>' +
      '<h2 id="loka-account-title">Your account</h2><p class="la-intro">Checking your session…</p>' +
      '<form><label class="la-email" hidden>Email address<input name="email" type="email" maxlength="254" autocomplete="email" placeholder="you@company.com" required disabled></label>' +
      '<label class="la-code" hidden>Verification code<input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required disabled></label>' +
      '<div role="status" class="la-message" aria-live="polite"></div><button class="la-primary" type="submit" hidden></button></form>' +
      '<div class="la-tools" hidden><button type="button" class="la-change">Change email</button><button type="button" class="la-resend">Resend code</button></div>';
    document.body.append(dialog);
    const get = selector => dialog.querySelector(selector);
    const title = get('h2'), intro = get('.la-intro'), form = get('form'), submit = get('.la-primary');
    const email = form.elements.email, code = form.elements.code;
    const tools = get('.la-tools'), resend = get('.la-resend'), edit = get('.la-change');
    const message = get('.la-message'), close = get('.la-close');
    let step = 'loading', busy = false, changingSession = false, resendClock;
    const notice = (text, error = true) => {
      message.classList.toggle('is-error',error);
      message.textContent = text;
    };
    function clock() {
      const wait = Math.max(0,Math.ceil((nextSend - Date.now()) / 1000));
      resend.disabled = busy || !!wait;
      resend.textContent = wait ? 'Resend in ' + wait + 's' : 'Resend code';
      if (!wait) clearInterval(resendClock);
    }
    function update() {
      submit.disabled = busy;
      form.setAttribute('aria-busy',String(busy));
      edit.disabled = busy;
      code.disabled = step !== 'code' || busy;
      email.disabled = step !== 'email' || busy;
      close.disabled = changingSession;
      submit.textContent = busy ? 'Please wait…' :
        ({email:'Send code',code:'Sign in',account:'Sign out',retry:'Try again'})[step] || '';
      clock();
    }
    function render(next, who = '') {
      step = next;
      busy = false;
      changingSession = false;
      notice('');
      title.textContent = ({email:'Sign in to the exchange',code:'Check your email',account:'Your account',retry:'Account unavailable'})[step];
      intro.textContent = ({email:'Use your email to manage saved searches, listings and introductions.',
        code:'Enter the 6-digit code sent to ' + email.value.trim() + '.',
        account:who, retry:'We couldn’t confirm your session. Try again before continuing.'})[step];
      get('.la-email').hidden = step !== 'email';
      get('.la-code').hidden = tools.hidden = step !== 'code';
      submit.hidden = false;
      code.value = '';
      update();
      if (step === 'email') email.focus();
      else if (step === 'code') code.focus();
      else close.focus();
    }
    async function check() {
      busy = true;
      update();
      try {
        const data = await exchange('rounds/account');
        if (!dialog.open) return;
        if (data.user_id && typeof data.email === 'string' && data.email) render('account',data.email);
        else if (data.user_id === null && !data.email) render('email');
        else render('retry');
      } catch { if (dialog.open) render('retry'); }
    }
    async function request(kind) {
      if (busy || !dialog.open) return;
      if (kind === 'retry') return check();
      const address = email.value.trim();
      if (kind === 'email' && Date.now() < nextSend) {
        notice('Please wait ' + Math.ceil((nextSend - Date.now()) / 1000) + ' seconds before requesting another code.');
        return;
      }
      busy = true;
      notice('');
      changingSession = kind === 'account';
      update();
      let phase = kind;
      try {
        if (kind === 'account') {
          const out = await exchange('auth/signout',{});
          if (out.ok !== true) throw new Error();
          dialog.close();
          change(false);
          return;
        }
        const sdk = await import('/account-sdk.js');
        if (!dialog.open) return;
        if (kind === 'email') {
          const sent = await sdk.send(address);
          if (sent === false || sent?.error || sent?.ok === false) throw new Error();
          nextSend = Date.now() + 30000;
          if (!dialog.open) return;
          clearInterval(resendClock);
          resendClock = setInterval(clock,1000);
          render('code');
          return;
        }
        const result = await sdk.verify(address,code.value.trim());
        if (!dialog.open) return;
        phase = 'session';
        code.value = '';
        if (typeof result?.identity !== 'string' || !result.identity.trim() ||
            typeof result.access !== 'string' || !result.access.trim()) throw new Error();
        changingSession = true;
        update();
        const session = await exchange('auth/session',{identity:result.identity,email:address},result.access);
        if (session.ok !== true || typeof session.email !== 'string' ||
            session.email.toLowerCase() !== address.toLowerCase()) throw new Error();
        dialog.close();
        change(true);
      } catch (err) {
        if (!dialog.open) return;
        if (err?.status === 429) notice('Too many attempts. Wait a minute before trying again.');
        else if (phase === 'session' && err?.status === 403) notice('This account needs an identity review. Contact the exchange before signing in again.');
        else if (phase === 'email') notice('We couldn’t send a code. Check your email address and try again.');
        else if (phase === 'account') notice('Sign-out wasn’t confirmed. Try again before leaving this device.');
        else if (phase === 'session') notice('Sign-in wasn’t confirmed. Reopen your account to check your session or request a new code.');
        else notice('The code is incorrect or has expired. Try the latest code or request a new one.');
        code.value = '';
      } finally {
        if (dialog.open) {
          changingSession = busy = false;
          update();
          if (step === 'code') code.focus();
        }
      }
    }
    form.addEventListener('submit',event => {
      event.preventDefault();
      if (step !== 'loading' && form.reportValidity()) request(step);
    });
    edit.onclick = () => { if (!busy) render('email'); };
    resend.onclick = () => request('email');
    close.onclick = () => dialog.close();
    dialog.addEventListener('cancel',event => { if (changingSession) event.preventDefault(); });
    dialog.addEventListener('close',() => {
      clearInterval(resendClock);
      code.value = email.value = '';
      dialog.remove();
    },{once:true});
    dialog.showModal();
    check();
  }
  window.LokaAccount = Object.freeze({open});
})();
