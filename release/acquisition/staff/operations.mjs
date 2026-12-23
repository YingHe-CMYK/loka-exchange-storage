// Private D1 adapter. The caller authenticates the operator outside the exchange.
// No route registration, network requests, uploads, payment calls or notifications.
class OperationError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function fail(status, message) { throw new OperationError(status, message); }
function invalid() { fail(400, 'Check the operation fields and confirm the action.'); }
function conflict() { fail(409, 'Status, consent or receipt changed. Refresh the queue.'); }

const permissions = {
  research: ['queue', 'answer', 'quote', 'deliver', 'revoke'],
  finance: ['queue', 'pay'],
};
const amounts = ['subscription', 'one_time', 'refund', 'fee', 'received'];
const max = 1e12;
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(x));
const identifier = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_:-]{0,127}$/.test(value);
const reference = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,119}$/.test(value);
const cents = value => Number.isSafeInteger(value) && value >= 0 && value <= max;
function exact(value, keys) {
  return record(value) && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
}

// Normalize syntax only. A public URL never triggers a request from this service.
const sensitive = /@|[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]|\bbearer\s+\S+|\b(?:access[-_]?token|refresh[-_]?token|api[-_]?key|token|password|signature|secret)\s*[:=]|https?:\/\/\S*[?#]/i;
function source(raw) {
  if (typeof raw !== 'string' || raw.length > 2048 || !/^https:\/\/[a-z0-9.-]+(?::443)?(?:\/[^?#]*)?$/i.test(raw) ||
      /[\s\\\x00-\x1f\x7f]|%(?:25|2f|5c)/i.test(raw)) return null;
  try {
    const {hostname, pathname} = new URL(raw);
    if (hostname.length > 253 || !/\.[a-z]{2,63}$/i.test(hostname) ||
        /\.(?:internal|local|localhost|test|example|invalid|lan|home|onion|localdomain|arpa|private|corp|intranet)$/i.test(hostname) ||
        !hostname.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part))) return null;
    const path = decodeURIComponent(pathname);
    if (sensitive.test(path) || /[?#\\\x00-\x1f\x7f]|%[a-f0-9]{2}/i.test(path) ||
        /(?:^|[\/;])(?:token|auth|oauth|api[-_]?key|private[-_]?key|magic[-_]?link|(?:access|refresh)[-_]?token|secret|session|password|signature|x-amz-signature)(?:[\/:=;]|$)/i.test(path)) return null;
    return raw;
  } catch { return null; }
}

function period(start) {
  if (typeof start !== 'string' || !/^(?!0000)\d{4}-(?:0[1-9]|1[012])$/.test(start)) invalid();
  const d = new Date(start + '-01T00:00:00Z');
  return [0, 1, 2].map(() => {
    if (d.getUTCFullYear() > 9999) invalid();
    const value = d.toISOString().slice(0, 7);
    d.setUTCMonth(d.getUTCMonth() + 1);
    return value;
  });
}
function calendarDay(value) {
  if (typeof value !== 'string' || !/^(?!0000)\d{4}-\d\d-\d\d$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// Rebuild an allowlisted result, with MRR independent of the five cash amounts.
// Undefined sellerMonths is reserved for parsing the seller's own statement.
function checkedMonths(input, start, sellerMonths) {
  if (!Array.isArray(input) || input.length !== 3) invalid();
  return period(start).map((month, i) => {
    const item = input[i];
    const mrr = record(item) && Object.hasOwn(item, 'mrr');
    if (!exact(item, ['month', ...amounts, ...(mrr ? ['mrr'] : [])]) || item.month !== month) invalid();
    const out = {month};
    for (const key of amounts) {
      const n = item[key];
      if (!cents(key === 'received' && typeof n === 'number' ? Math.abs(n) : n)) invalid();
      out[key] = n;
    }
    if (mrr) {
      if (!cents(item.mrr) || (sellerMonths !== undefined &&
          (!sellerMonths[i] || sellerMonths[i].month !== month || !Object.hasOwn(sellerMonths[i], 'mrr')))) invalid();
      out.mrr = item.mrr;
    }
    return out;
  });
}
function parseReport(raw, start, sellerMonths) {
  try {
    const object = JSON.parse(raw);
    if (!exact(object, ['months'])) return null;
    return {months: checkedMonths(object.months, start, sellerMonths)};
  } catch { return null; }
}

// Only the shared authorization view may project seller numbers. A link without
// a live view row must block both the report and the old manual-evidence path.
const ordersSQL = `
 SELECT o.id,o.review_id,o.version,o.price_cents,o.period_start,o.period_end,o.expires_on,
   CASE WHEN o.status IN ('quoted','accepted','delivered','approved') AND o.expires_on<date('now')
     THEN 'expired' ELSE o.status END AS status,
   CASE WHEN o.status IN ('delivered','approved','paid') AND o.expires_on>=date('now')
     AND (d.order_id IS NULL OR a.id IS NOT NULL) THEN o.report END AS report,
   d.order_id IS NOT NULL AS linked, a.id AS seller_ref, a.period_start AS seller_start,
   a.period_end AS seller_end, a.expires_on AS seller_expiry, a.statement
 FROM review_orders o
 LEFT JOIN seller_disclosures d ON d.order_id=o.id
 LEFT JOIN acquisition_active_disclosures a ON a.order_id=o.id AND a.id=d.id`;

function projection(row) {
  const {id,review_id,status,version,price_cents,period_start,period_end,expires_on} = row;
  let disclosure = null;
  if (row.linked) {
    disclosure = {status: 'unavailable'};
    const data = row.seller_ref && parseReport(row.statement, row.seller_start);
    if (data && identifier(row.seller_ref) && data.months[2].month === row.seller_end) {
      disclosure = {status:'shared', id:row.seller_ref, period_start:row.seller_start,
        period_end:row.seller_end, expires_on:row.seller_expiry, months:data.months};
    }
  }
  const report = row.report && disclosure?.status !== 'unavailable'
    ? parseReport(row.report, period_start, disclosure?.months ?? []) : null;
  return {id,review_id,status,version,price_cents,period_start,period_end,expires_on,disclosure,report};
}

const allowedForFinance = `
  expires_on>=date('now') AND
  (NOT EXISTS (SELECT 1 FROM seller_disclosures d WHERE d.order_id=review_orders.id)
   OR EXISTS (SELECT 1 FROM acquisition_active_disclosures a WHERE a.order_id=review_orders.id))`;

function journal(db, operator, action, id, status) {
  // A zero-row (stale) write must abort the entire batch. The audit column
  // is NOT NULL, so a missing mutation can never produce a successful audit.
  const result = action === 'queue' ? '?' : 'CASE WHEN changes()=1 THEN ? END';
  return db.prepare(`INSERT INTO staff_operation_audit(operator_id,role,action,target_id,status)
    VALUES (?,?,?,?,${result})`).bind(operator.id, operator.role, action, id, status);
}

async function queue(db, operator) {
  const audit = journal(db, operator, 'queue', null, 'viewed');
  if (operator.role === 'finance') {
    const [orders] = await db.batch([db.prepare(`SELECT id,status,price_cents FROM review_orders
      WHERE status='paid' OR (status='approved' AND ${allowedForFinance})
      ORDER BY status='approved' DESC,approved_at,id`), audit]);
    return {orders:orders.results};
  }
  const [reviews, orders] = await db.batch([
    db.prepare(`SELECT id,status,url,question,source,created_at,answer,evidence_url FROM listing_reviews
       ORDER BY status='submitted' DESC,created_at,id`),
    db.prepare(ordersSQL + ' ORDER BY o.requested_at,o.id'), audit,
  ]);
  const clean = text => typeof text === 'string' && sensitive.test(text) ? '[redacted]' : text;
  return {reviews:reviews.results.map(row => ({
    id:row.id, status:row.status, url:source(row.url), question:clean(row.question),
    source:row.source, created_at:row.created_at, answer:clean(row.answer), evidence_url:source(row.evidence_url),
  })), orders:orders.results.map(projection)};
}

async function write(db, operator, action, input, status, sql, ...args) {
  const [mutation] = await db.batch([
    db.prepare(sql + ' RETURNING id,status').bind(...args),
    journal(db, operator, action, input.id, status),
  ]);
  if (mutation.results.length !== 1 || mutation.results[0].id !== input.id ||
      mutation.results[0].status !== status) conflict();
  return {ok:true, id:input.id, status};
}

const fields = {
  queue: [],
  answer: ['answer', 'evidence_url'],
  quote: ['authority_ref','materials_ref','expires_on','period_start','price_cents'],
  deliver: ['months'],
  revoke: ['stage'],
  pay: ['receipt_ref','received_cents'],
};

async function run(db, operator, action, input) {
  if (!exact(operator, ['id', 'role']) || !identifier(operator.id) ||
      !['research','finance'].includes(operator.role) || !permissions[operator.role].includes(action))
    fail(403, 'Operator is not authorized for this action.');
  if (action === 'queue') {
    if (!exact(input, [])) invalid();
    return queue(db, operator);
  }
  if (!record(input)) invalid();
  const seller = (action === 'quote' || action === 'deliver') && Object.hasOwn(input,'seller_ref');
  if (!exact(input, ['id','confirm',...fields[action],...(seller ? ['seller_ref'] : [])]) ||
      !identifier(input.id) || input.confirm !== true || (seller && !identifier(input.seller_ref))) invalid();

  const save = (status, sql, ...params) => write(db, operator, action, input, status, sql, ...params);
  const {id} = input;
  if (action === 'answer') {
    if (typeof input.answer !== 'string' || !input.answer.trim() || input.answer.length > 4000 ||
        sensitive.test(input.answer) || !source(input.evidence_url)) invalid();
    return save('reviewed', `UPDATE listing_reviews SET status='reviewed', answer=?, evidence_url=?,
      updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='submitted'`, input.answer.trim(), input.evidence_url, id);
  }
  if (action === 'pay') {
    if (!reference(input.receipt_ref) || !cents(input.received_cents) || !input.received_cents) invalid();
    return save('paid', `UPDATE review_orders SET status='paid',receipt_ref=?,received_cents=?,paid_at=CURRENT_TIMESTAMP
      WHERE id=? AND status='approved' AND price_cents=? AND ${allowedForFinance}`,
      input.receipt_ref, input.received_cents, id, input.received_cents);
  }
  if (action === 'revoke') {
    if (!['requested','quoted','accepted','delivered','approved','paid'].includes(input.stage)) invalid();
    return save('revoked', `UPDATE review_orders SET status='revoked',ended_at=CURRENT_TIMESTAMP
      WHERE id=? AND status=?`, id, input.stage);
  }

  const row = await db.prepare(ordersSQL + ' WHERE o.id=?').bind(id).first();
  if (!row) conflict();
  const order = projection(row);
  const grant = order.disclosure;
  if (grant?.status === 'unavailable' || grant?.id !== input.seller_ref) conflict();
  // Recheck the exact link in the mutation, including links made after the read.
  // The shared SQL triggers also pin the order terms and consent period.
  const link = grant
    ? 'EXISTS (SELECT 1 FROM acquisition_active_disclosures a WHERE a.order_id=review_orders.id AND a.id=?)'
    : 'NOT EXISTS (SELECT 1 FROM seller_disclosures d WHERE d.order_id=review_orders.id)';
  const params = grant ? [grant.id] : [];
  if (action === 'quote') {
    if (order.status !== 'requested') conflict();
    const end = period(input.period_start)[2];
    if (!reference(input.authority_ref) || !reference(input.materials_ref) ||
        !calendarDay(input.expires_on) || !cents(input.price_cents) || !input.price_cents) invalid();
    if (grant && (grant.period_start !== input.period_start || grant.expires_on < input.expires_on)) invalid();
    return save('quoted', `UPDATE review_orders SET status='quoted',version=1,authority_ref=?,materials_ref=?,
       expires_on=?,period_start=?,period_end=?,price_cents=?,quoted_at=CURRENT_TIMESTAMP
       WHERE id=? AND status='requested' AND ?>=date('now') AND ?<strftime('%Y-%m','now') AND ${link}`,
       input.authority_ref,input.materials_ref,input.expires_on,input.period_start,end,input.price_cents,
       id,input.expires_on,end,...params);
  }
  if (order.status !== 'accepted') conflict();
  const months = checkedMonths(input.months, order.period_start, grant?.months ?? []);
  if (months[2].month !== order.period_end) conflict();
  return save('delivered', `UPDATE review_orders SET status='delivered',report=?,delivered_at=CURRENT_TIMESTAMP
    WHERE id=? AND status='accepted' AND expires_on>=date('now') AND period_start=? AND period_end=? AND ${link}`,
    JSON.stringify({months}),id,order.period_start,order.period_end,...params);
}

export async function operate(db, operator, action, input) {
  try {
    return await run(db, operator, action, input);
  } catch (err) {
    if (err instanceof OperationError) throw err;
    if (/constraint failed|consent is missing|terms or state changed/i.test(String(err?.message))) conflict();
    fail(503, 'Private operations database unavailable.');
  }
}
