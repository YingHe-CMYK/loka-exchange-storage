// Public Exchange → Twin contract. A host can cancel loka:twin-handoff and
// handle {version:1, intent, projectId}. An optional HTTPS entry receives
// the same public identifiers. Drafts and private notes stay out of the URL.
const intents = new Set(['chat', 'research', 'find-people', 'contact']);
const projectKey = /^[a-z0-9][a-z0-9.-]{0,252}$/i;
const publicTwin = 'https://lokachat-twin-demo.advaita-3828.chatgpt.site/';
const loopbackHosts = new Set(['127.0.0.1', 'localhost', '[::1]']);
export function twinEntry(entry, intent, projectId, exchangeHost) {
  if (!entry || !intents.has(intent)) return null;
  if (intent !== 'chat' && (typeof projectId !== 'string' || !projectKey.test(projectId))) return null;
  try {
    const url = new URL(entry);
    const localPreview = url.protocol === 'http:' && loopbackHosts.has(exchangeHost) && loopbackHosts.has(url.hostname);
    if ((url.protocol !== 'https:' && !localPreview) || url.username || url.password) return null;
    url.searchParams.set('action', intent);
    if (intent === 'chat') url.searchParams.delete('company');
    else url.searchParams.set('company', projectId);
    return url.href;
  } catch { return null; }
}

function publicLink(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function contactChannel(row) {
  if (!row || row.kind === 'unresolved') return null;
  if (['mail','support'].includes(row.kind)) {
    const match = /^mailto:([^\s<>?,;&"#]+@[^\s<>?,;&"#]+\.[^\s<>?,;&"#]+)$/i.exec(row.target);
    if (!match) return null;
    return {kind:'email', target:match[1], label:row.kind === 'support' ? 'Support inbox' : 'Public email'};
  }
  const target = publicLink(row.target);
  return target ? {kind:'profile', target, label:row.label || 'Public contact page'} : null;
}

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function external(label, url) {
  const link = el('a', label);
  link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
  return link;
}
function button(label, onClick, primary = false) {
  const b = el('button', label, primary ? 'xt-primary' : '');
  b.type = 'button'; b.onclick = onClick; return b;
}
async function loadProject(domain) {
  const response = await fetch('/api/discovery/' + encodeURIComponent(domain));
  if (!response.ok) throw Error();
  const data = await response.json();
  if (data.project?.domain !== domain) throw Error();
  return data.project;
}

function showPeople(domain, trigger) {
  const dialog = el('dialog', '', 'exchange-twin-window');
  const header = el('header');
  const title = el('h2', 'Find people');
  title.id = 'exchange-twin-heading'; dialog.setAttribute('aria-labelledby', title.id);
  const close = button('×', () => dialog.close()); close.setAttribute('aria-label','Close');
  header.append(title, close);
  const main = el('div', '', 'xt-body'), footer = el('footer');
  dialog.append(header, main, footer);
  document.body.append(dialog);
  const onRoute = () => dialog.close();
  window.addEventListener('hashchange', onRoute);
  dialog.addEventListener('close', () => {
    window.removeEventListener('hashchange', onRoute); dialog.remove();
    if (trigger.isConnected) trigger.focus();
  }, {once:true});
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.showModal();

  async function load() {
    main.textContent = 'Checking public company records…'; footer.replaceChildren();
    try {
      const [project, row] = await Promise.all([loadProject(domain), customElements.get('company-contact').lookup(domain)]);
      if (!dialog.open) return;
      const channel = contactChannel(row);
      main.replaceChildren();
      main.append(el('h3', project.name));
      const founderSource = publicLink(project.founder_source);
      if (project.founder) {
        const person = el('p', '', 'xt-person');
        person.append(el('small','Founder / team'), el('strong', project.founder));
        if (founderSource) person.append(external('Team source ↗', founderSource));
        main.append(person);
      }
      if (channel) {
        const record = el('p', '', 'xt-person');
        if (channel.kind === 'email') record.append(el('small', channel.label), el('strong', channel.target));
        else record.append(el('small','Public contact channel'), external(channel.label + ' ↗', channel.target));
        if (publicLink(row.source)) record.append(external('Contact source ↗', publicLink(row.source)));
        if (row.checked) record.append(el('small', 'Checked ' + row.checked));
        main.append(record);
      } else {
        main.append(el('p','No direct public contact is listed for this company.'));
        if (publicLink(project.url)) main.append(external('Visit company website ↗',publicLink(project.url)));
      }
      footer.append(button('Contact with Twin', () => {
        dialog.close();
        launch('contact',domain,trigger);
      }, true));
    } catch {
      if (!dialog.open) return;
      main.textContent = 'Could not load these company records.';
      footer.replaceChildren(button('Retry', load));
    }
  }
  load();
}

function targetFor(intent, domain) {
  const entry = document.querySelector('meta[name="loka-twin-entry"]')?.content;
  const contactEntry = document.querySelector('meta[name="loka-twin-contact-entry"]')?.content;
  if (intent === 'find-people') {
    const peopleEntry = document.querySelector('meta[name="loka-twin-people-entry"]')?.content;
    // The local Twin preview handles chat, research and contact; discovery stays on Exchange.
    const legacy = loopbackHosts.has(location.hostname) ? '' : entry;
    return twinEntry(peopleEntry || legacy, intent, domain, location.hostname);
  }
  const configured = intent === 'contact' ? contactEntry || entry : entry;
  return twinEntry(configured || publicTwin, intent, domain, location.hostname);
}

function launch(intent, domain, trigger) {
  const detail = {version:1, intent};
  if (domain) detail.projectId = domain;
  if (!window.dispatchEvent(new CustomEvent('loka:twin-handoff',{cancelable:true,detail}))) return;
  const url = targetFor(intent, domain);
  if (url) {
    location.assign(url);
  } else if (intent === 'find-people') {
    showPeople(domain,trigger);
  } else {
    let status = trigger.parentElement.querySelector('.xt-handoff-error');
    if (!status) {
      status = el('span', '', 'xt-handoff-error');
      status.setAttribute('role','status');
      trigger.parentElement.append(status);
    }
    status.textContent = 'Twin is temporarily unavailable. Please try again.';
  }
}

// A hash can change before the previous company's DOM is replaced. Only bind
// research when both the visible record and the canonical route agree.
export function visibleProject(hash, domain, name) {
  if (!domain || !projectKey.test(domain) || !name?.trim()) return null;
  const match = /^#company\/([^/?#]+)(?:\/(?:financial-health|rules))?\/?$/.exec(hash);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]) === domain ? {id:domain, name:name.trim()} : null;
  } catch { return null; }
}
function currentProject() {
  const company = document.querySelector('.company-detail');
  return visibleProject(location.hash, company?.querySelector('company-contact')?.getAttribute('domain'),
    company?.querySelector('.company-heading h1')?.textContent);
}
function bindEntry(link, intent, project) {
  link.href = targetFor(intent, project?.id) || '#';
  link.onclick = event => {
    if (intent !== 'chat' && currentProject()?.id !== project.id) {
      event.preventDefault();
      refresh();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    launch(intent, project?.id, link);
  };
}
function mark(cls) {
  const icon = el('span', '', cls);
  icon.setAttribute('aria-hidden', 'true');
  icon.append(el('i'), el('i'));
  return icon;
}
function navEntry() {
  const nav = document.querySelector('body > header > nav');
  if (!nav || nav.querySelector('.xt-nav')) return;
  const link = el('a', '', 'xt-nav');
  link.append(mark('xt-mark'), el('span', 'AI'));
  link.setAttribute('aria-label', 'AI · Open Twin');
  bindEntry(link, 'chat');
  nav.append(link);
}
function projectEntries(project) {
  if (!project) return;
  const contact = document.querySelector('.company-detail company-contact');
  const existing = contact.parentElement.querySelector(':scope > .exchange-twin-actions');
  if (existing?.dataset.project === project.id) return;
  existing?.remove();
  const bar = el('div', '', 'exchange-twin-actions');
  bar.dataset.project = project.id;
  bar.setAttribute('role','group');
  bar.setAttribute('aria-label', 'Twin project actions');
  const ask = el('a', '', 'xt-primary xt-ask');
  ask.append(mark('xt-mark'), el('span', 'Ask Twin'));
  ask.setAttribute('aria-label', 'Ask Twin about ' + project.name);
  bindEntry(ask, 'research', project);
  bar.append(ask);
  contact.after(bar);
}

let dock, launcher, hint, hintLabel, dismiss;
let lastContext;
let collapsed = false;
try { collapsed = sessionStorage.getItem('loka-twin-compact') === '1'; } catch { /* storage may be disabled */ }
function floatingEntry(project) {
  if (!dock) {
    dock = el('div', '', 'xt-dock');
    launcher = el('a', '', 'xt-launcher');
    const orb = mark('xt-orb');
    hint = el('span', '', 'xt-hint');
    hintLabel = el('strong');
    hint.append(el('small', 'Loka Twin'), hintLabel);
    launcher.append(orb, hint);
    dismiss = button('×', () => {
      collapsed = true;
      try { sessionStorage.setItem('loka-twin-compact','1'); } catch { /* retain in memory */ }
      dock.classList.add('xt-compact');
      launcher.focus({preventScroll:true});
    });
    dismiss.setAttribute('aria-label','Minimize Twin shortcut');
    dismiss.className = 'xt-dismiss';
    dock.append(launcher, dismiss);
    dock.classList.toggle('xt-compact', collapsed);
    document.body.append(dock);
  }
  const key = JSON.stringify(project);
  if (key === lastContext) return;
  lastContext = key;
  const label = project ? 'Ask about ' + project.name : 'Explore the market';
  const accessible = project ? 'Ask Twin about ' + project.name : 'Explore the exchange with Twin';
  hintLabel.textContent = label;
  launcher.setAttribute('aria-label', accessible);
  launcher.title = accessible;
  bindEntry(launcher, project ? 'research' : 'chat', project);
}
function refresh() {
  document.querySelectorAll('.xt-nav, .xt-dock, .exchange-twin-actions').forEach((node) => node.remove());
}
if (typeof document !== 'undefined') {
  const app = document.querySelector('main') || document.body;
  new MutationObserver(refresh).observe(app,{childList:true,subtree:true,attributes:true,attributeFilter:['domain']});
  window.addEventListener('hashchange', refresh);
  window.addEventListener('pageshow', refresh);
  refresh();
}
