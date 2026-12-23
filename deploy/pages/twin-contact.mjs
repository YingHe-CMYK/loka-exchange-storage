const prefix = '/api/twin-contact/';
const domainPattern = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

function publicUrl(value) {
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url;
  } catch {}
  return null;
}

function contactRecord(row) {
  if (!row) return {contact:null};
  const sourceUrl = publicUrl(row.source)?.href;
  const attributes = {sourceUrl, checked:row.checked};
  if (row.kind === 'mail' || row.kind === 'support') {
    const match = /^mailto:([^\s<>?,;&"#]+@[^\s<>?,;&"#]+\.[^\s<>?,;&"#]+)$/i.exec(row.target);
    if (match) return {contact:{kind:'email', value:match[1], label:row.kind === 'support' ? 'Support inbox' : 'Company email', ...attributes}};
  }
  const profile = publicUrl(row.target);
  if (!profile) return {contact:null};
  const host = profile.hostname.toLowerCase();
  const kind = /(^|\.)linkedin\.com$/.test(host) ? 'linkedin' : /(^|\.)(x|twitter)\.com$/.test(host) ? 'x' : null;
  if (kind) return {contact:{kind, value:profile.href, label:row.label, ...attributes}};
  return {contact:null, contactPage:profile.href};
}

// Only public listing fields may cross from the Exchange to a visitor's Twin.
export async function twinContact(request, env, allowedOrigins) {
  const origin = request.headers.get('Origin');
  const headers = new Headers({Vary:'Origin'});
  if (allowedOrigins.has(origin)) headers.set('Access-Control-Allow-Origin',origin);
  const json = (body,status) => Response.json(body,{status,headers});
  if (request.method === 'OPTIONS') {
    headers.set('Access-Control-Allow-Methods','GET, OPTIONS');
    return new Response(null,{status:204,headers});
  }
  if (request.method !== 'GET') {
    headers.set('Allow','GET, OPTIONS');
    return json({error:'Use GET to look up a project contact'},405);
  }
  const url = new URL(request.url);
  const domain = url.pathname.slice(prefix.length).toLowerCase();
  if (!domainPattern.test(domain) && !/^id\d{8,12}$/.test(domain)) return json({error:'Invalid project ID'},400);
  const read = path => new Request(new URL(path,url),{headers:{Accept:'application/json'}});
  try {
    const detail = await env.EXCHANGE.fetch(read('/api/discovery/'+domain));
    if (detail.status === 404) return json({error:'Project not found'},404);
    if (!detail.ok) return json({error:'Project lookup unavailable'},503);
    const {project} = await detail.json();
    if (project?.domain !== domain || !project.name) return json({error:'Project not found'},404);
    const response = await env.ASSETS.fetch(read('/company-contacts.json'));
    if (!response.ok) return json({error:'Contact directory unavailable'},503);
    const rows = await response.json();
    const row = Object.hasOwn(rows,domain) ? rows[domain] : null;
    headers.set('Cache-Control','public, max-age=60');
    return json({domain, name:project.name, ...contactRecord(row)},200);
  } catch {
    return json({error:'Contact lookup unavailable'},503);
  }
}
