const labels = new Map([
  ['revenue', 'Operating estimate'],
  ['round-estimate', 'Financing-based estimate'],
  ['market-reference', 'Market reference'],
  ['reported-equity', 'Reported equity value'],
  ['public-equity', 'Market capitalization'],
  ['transaction', 'Reported transaction value'],
]);

export function valuationLabel(value) {
  if (['market-reference', 'reported-equity', 'public-equity', 'transaction'].includes(value.basis) && value.referenceLabel) return value.referenceLabel;
  return labels.get(value.basis) || 'Market reference';
}

export function valuationDate(value) {
  if (['reported-equity','public-equity','transaction','round-estimate','market-reference'].includes(value.basis)) {
    return value.observedAt || value.asOf;
  }
  return value.asOf;
}

export function valuationFilter(initial, onChange) {
  const group = document.createElement('div');
  group.className = 'valuation-filter';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Valuation coverage');
  const options = {all:'All', company:'Company-specific', reference:'Market reference'};
  let selected = Object.hasOwn(options, initial) ? initial : 'all';
  const controls = new Map();
  for (const [key, label] of Object.entries(options)) {
    const button = document.createElement('button');
    const count = document.createElement('span');
    button.type = 'button';
    button.append(label, ' ', count);
    button.onclick = () => {
      if (selected !== key) { selected = key; onChange(); }
    };
    controls.set(key, {button, count});
    group.append(button);
  }
  return {
    element:group,
    get selected() { return selected; },
    filter(records, valueOf) {
      const counts = {all:records.length, company:0, reference:0};
      const result = records.filter(record => {
        const basis = valueOf(record).basis;
        const key = labels.has(basis) && basis !== 'market-reference' ? 'company' : 'reference';
        counts[key]++;
        return selected === 'all' || selected === key;
      });
      for (const [key, {button, count}] of controls) {
        count.textContent = counts[key].toLocaleString('en-US');
        button.setAttribute('aria-pressed', String(selected === key));
      }
      return result;
    },
  };
}

let cached;
let fetchedAt = 0;
export function loadValuations() {
  if (!cached || Date.now() - fetchedAt > 300000) {
    fetchedAt = Date.now();
    cached = fetch('/api/valuations', {cache: 'no-cache'})
      .then(async response => {
        if (!response.ok) throw Error('Could not load valuations.');
        const data = await response.json();
        if (!Array.isArray(data.valuations)) throw Error('Invalid valuation list.');
        return new Map(data.valuations.map(value => [value.domain, {
          ...value, asOf: value.asOf || data.asOf,
        }]));
      }).catch(error => { cached = null; throw error; });
  }
  return cached;
}

const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0,
});

export function mountExchangePricing(host, value) {
  const section = document.createElement('section');
  section.className = 'x-pricing';
  const title = document.createElement('h2');
  title.textContent = value?.basis==='market-reference' ? 'Market benchmark' : valuationLabel(value||{});
  section.append(title);
  if (value && Number.isFinite(value.amount)) {
    const amount = document.createElement('strong');
    amount.className = 'xp-value';
    amount.textContent = dollars.format(value.amount);
    const meta = document.createElement('p');
    meta.className = 'xp-meta';
    const date = document.createElement('time');
    date.dateTime = valuationDate(value);
    date.textContent = valuationDate(value);
    meta.append(value.basis==='market-reference' && value.referenceLabel ? value.referenceLabel+' · ' : '', date);
    section.append(amount, meta);
  } else {
    section.append('A valuation has not been published for this company.');
  }
  host.replaceChildren(section);
}
