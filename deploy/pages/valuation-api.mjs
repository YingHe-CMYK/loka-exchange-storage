import {evidence} from './disclosures.mjs';
import {directoryValuations} from '../../private/directory-valuations.mjs';

export function publicValues(projects, privateDetails) {
  const asOf = new Date().toISOString().slice(0, 10);
  const record = domain => Object.hasOwn(privateDetails, domain) ? privateDetails[domain] : undefined;
  const results = directoryValuations(projects, record, asOf);
  const valuations = results.map(({domain, amount, currency, basis, observedAt, referenceLabel}, i) => ({
    domain, amount, currency, basis, observedAt, referenceLabel, asOf,
    openAllocation: Number.isFinite(projects[i].openAllocation) ? Math.max(0, projects[i].openAllocation) : 0,
  }));
  return {asOf, valuations};
}

export async function enrichCompanyResponse(response, privateDetails) {
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return response;
  const detail = await response.clone().json();
  if (typeof detail?.project?.domain !== 'string') return response;
  const [valuation] = publicValues([detail.project], privateDetails).valuations;
  const headers = new Headers(response.headers);
  for (const key of ['Content-Length','Content-Encoding','ETag','Content-MD5']) headers.delete(key);
  return Response.json({...detail, valuation, disclosureOverview:evidence(detail.project,valuation)}, {status:response.status, headers});
}

// Reprice the upstream directory, including companies and disclosures added
// after this release. Only the public result fields leave the Pages Worker.
export async function liveValuations(request, exchange, privateDetails) {
  const directory = await exchange.fetch(new Request(new URL('/api/discovery', request.url), {
    headers: {Accept: 'application/json'},
  }));
  if (!directory.ok) return Response.json({error: 'Directory unavailable'}, {status: 503});
  const {projects} = await directory.json();
  if (!Array.isArray(projects)) return Response.json({error: 'Invalid directory'}, {status: 502});
  return Response.json(publicValues(projects, privateDetails), {headers: {'Cache-Control': 'public, max-age=60'}});
}
