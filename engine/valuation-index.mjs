import {readFileSync, readdirSync} from 'node:fs';
import {directoryValuations} from '../private/directory-valuations.mjs';

const directoryFile = new URL('../web/discovery.json', import.meta.url);
const detailDirectory = new URL('../private/details/', import.meta.url);

export function publicValuationIndex() {
  const asOf = new Date().toISOString().slice(0, 10);
  const {projects} = JSON.parse(readFileSync(directoryFile, 'utf8'));
  const details = new Map();
  for (const file of readdirSync(detailDirectory).filter(name => name.endsWith('.json'))) {
    const detail = JSON.parse(readFileSync(new URL(encodeURIComponent(file), detailDirectory), 'utf8'));
    details.set(detail.project.domain, detail);
  }
  const values = directoryValuations(projects, domain => details.get(domain), asOf);
  const valuations = values.map(value => {
    const {domain, amount, currency, basis, observedAt, referenceLabel} = value;
    const rounds = details.get(domain)?.rounds || [];
    const openAllocation = rounds.reduce((total, round) => total +
      (Number.isFinite(round.available) && round.available > 0 ? round.available : 0), 0);
    return {domain, amount, currency, basis, asOf: value.asOf || asOf, observedAt, referenceLabel, openAllocation};
  });
  return {asOf, valuations};
}
