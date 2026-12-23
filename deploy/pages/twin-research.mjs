// Twin can read the same public disclosures as a visitor on the project page.
// The exchange account, underwriting model and financing records stay out of this response.
const validId = /^(?=.{1,253}$)(?:id\d{8,12}|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)$/;
const projectFields = ['domain','name','category','description','url','founder','founder_source',
  'mrr','growth','metric_date','metric_source','metric_basis','growth_period'];
const historyFields = ['period','amount','source','basis'];
const operatingFields = ['kind','month','amount','total','source'];

function publicFields(record, fields) {
  return Object.fromEntries(fields.map(key => {
    const value = record[key];
    return [key, typeof value === 'string' || Number.isFinite(value) ? value : null];
  }));
}

function publicRows(rows, fields) {
  return Array.isArray(rows) ? rows.filter(row => row && typeof row === 'object')
    .map(row => publicFields(row, fields)) : [];
}

export async function twinResearch(request, env, allowedOrigins) {
  const url = new URL(request.url);
  const id = url.pathname.slice('/api/twin-research/'.length).toLowerCase();
  const headers = new Headers({Vary:'Origin'});
  const origin = request.headers.get('Origin');
  if (allowedOrigins.has(origin)) headers.set('Access-Control-Allow-Origin', origin);
  const json = (body, status) => Response.json(body, {status, headers});
  if (request.method === 'OPTIONS') {
    headers.set('Access-Control-Allow-Methods','GET, OPTIONS');
    return new Response(null, {status:204, headers});
  }
  if (request.method !== 'GET') {
    headers.set('Allow','GET, OPTIONS');
    return json({error:'Use GET to read company disclosures'}, 405);
  }
  if (!validId.test(id)) return json({error:'Invalid project ID'}, 400);
  try {
    const upstream = await env.EXCHANGE.fetch(new Request(new URL('/api/discovery/'+id, url),
      {headers:{Accept:'application/json'}}));
    if (upstream.status === 404) return json({error:'Project not found'}, 404);
    if (!upstream.ok) return json({error:'Disclosures unavailable'}, 503);
    const {project, history, operating} = await upstream.json();
    if (project?.domain !== id || !project.name) return json({error:'Project not found'}, 404);
    headers.set('Cache-Control', 'public, max-age=60');
    return json({project:publicFields(project, projectFields), history:publicRows(history, historyFields),
      operating:publicRows(operating, operatingFields)}, 200);
  } catch {
    return json({error:'Disclosures unavailable'}, 503);
  }
}
