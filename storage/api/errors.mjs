import { createHash, randomBytes, randomUUID } from 'node:crypto';

export class ApiError extends Error {
  constructor(status, message, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function sha256Hex(value) {
  const input = typeof value === 'string' ? value : JSON.stringify(value ?? null);
  return createHash('sha256').update(input).digest('hex');
}

export function canonicalJson(obj) {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return '[' + obj.map(canonicalJson).join(',') + ']';
  const keys = Object.keys(obj).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k])).join(',') + '}';
}

export function termsDigest(terms) {
  return sha256Hex(canonicalJson(terms));
}

export function newId(prefix = '') {
  return prefix ? `${prefix}_${randomUUID()}` : randomUUID();
}

export function generateDealNo(date = new Date()) {
  const ymd = date.toISOString().slice(0, 10).replaceAll('-', '');
  const suffix = randomBytes(4).toString('hex').toUpperCase();
  return `DEAL-${ymd}-${suffix}`;
}

export function deterministicMigrationDealNo(seedKey) {
  const hash = sha256Hex(`loka-mig-deal:${seedKey}`).slice(0, 12).toUpperCase();
  return `DEAL-MIG-${hash}`;
}

/**
 * AI USD is explicitly NOT integrated. Reject any non-USD currency or AI USD token.
 */
export function assertUsdOnly(currency) {
  if (currency === undefined || currency === null || currency === '') return 'USD';
  const normalized = String(currency).trim().toUpperCase();
  if (normalized !== 'USD') {
    throw new ApiError(
      400,
      'Only USD is currently supported. AI USD and other currencies are not enabled.',
      'UNSUPPORTED_CURRENCY'
    );
  }
  return 'USD';
}

export function dollarsToCents(value, { allowZero = false } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (value < 0 || (!allowZero && value === 0) || value > 1e12) return null;
  const rounded = Math.round(value * 100);
  if (Math.abs(rounded / 100 - value) > 1e-9) return null;
  return rounded;
}

export function centsToDollars(cents) {
  return Number((Number(cents) / 100).toFixed(2));
}

export function validEmail(value) {
  return typeof value === 'string' && value.trim().length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function matchesAccountEmail(value, accountEmail) {
  return validEmail(value) && validEmail(accountEmail) && value.trim().toLowerCase() === accountEmail.trim().toLowerCase();
}

/**
 * Mirrors engine/introductions.mjs incompatible() to keep whole-company
 * acquisitions distinct from fractional slices, equity stakes, debt, and AI USD.
 */
export function isIncompatibleBriefText(text) {
  const s = String(text || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/(?:全部|所有|100\s*%)(?:的)?\s*(?:股份|股权|股票)/g, '')
    .replace(/\b(?:all|100\s*%)\s+(?:of\s+)?(?:the\s+)?(?:shares|equity|stock)\b/g, '')
    .replace(/\bdebt[ -]free\b/g, '')
    .replace(/\b(?:loans?|lending|debt|stock|equity)\s+(?:management|tracking|analytics|software|platform|saas)\b/g, '');
  const slices = /每股|每份|按份|每片|切片|回款分成|收入分成|分红权|收益权|\b(?:per[ -](?:share|slice|unit)|(?:revenue|income|cash[ -]?flow)[ -]shar(?:e|ing))\b|\/\s*(?:share|slice|unit)\b/;
  const financing = /认购|增资|买债|债权|放贷|借款|借贷|贷款|债务融资|股权融资|\b(?:debt financ(?:e|ing)|(?:provide|make|seek|offer|buy|want|need)\s+(?:a\s+)?(?:loans?|debt)|lend(?:ing)? money)\b|^(?:debt|loans?|lending)\b/;
  const equity = /少数股|部分股|入股|参股|老股|(?:购买?|买|收购|持有|投资|只要)\s*(?:\d+(?:\.\d+)?\s*%?\s*(?:的)?)?(?:股权|股份|股票)|\b(?:fractional ownership|minority (?:stake|interest)|equity stake|(?:buy|purchase|acquire|want)\s+(?:a\s+)?(?:stake|slices?|shares|stock|equity|bonds?|debt)|\d+\s+(?:shares|slices))\b/;
  const partial = /(?:^|[^\d.])\d{1,2}(?:\.\d+)?\s*%\s*(?:的?\s*(?:股权|股份)|(?:equity|stake|ownership|interest|of (?:a|the) (?:business|company))\b)/;
  const aiUsd = /\bai[\s_-]?usd\b/i;
  return [slices, financing, equity, partial, aiUsd].some((pattern) => pattern.test(s));
}

/**
 * Mirrors engine/introductions.mjs sellerStatement() for three closed months in USD cents.
 */
export function validateSellerStatement(months, start) {
  if (!Array.isArray(months) || months.length !== 3) return null;
  if (typeof start !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(start)) return null;
  const amounts = ['subscription', 'one_time', 'refund', 'fee', 'received'];
  const period = new Date(`${start}-01T00:00:00Z`);
  const rows = [];
  for (const row of months) {
    const fields = row && Object.hasOwn(row, 'mrr') ? [...amounts, 'mrr'] : amounts;
    if (
      !row ||
      typeof row !== 'object' ||
      Object.keys(row).length !== fields.length + 1 ||
      row.month !== period.toISOString().slice(0, 7) ||
      !fields.every(
        (k) =>
          Number.isSafeInteger(row[k]) &&
          Math.abs(row[k]) <= 1e12 &&
          (k === 'received' || row[k] >= 0)
      )
    ) {
      return null;
    }
    rows.push({
      month: row.month,
      ...Object.fromEntries(fields.map((k) => [k, row[k]])),
    });
    period.setUTCMonth(period.getUTCMonth() + 1);
  }
  return { months: rows };
}

export function addMonths(ym, delta) {
  const dt = new Date(`${ym}-01T00:00:00Z`);
  dt.setUTCMonth(dt.getUTCMonth() + delta);
  return dt.toISOString().slice(0, 7);
}
