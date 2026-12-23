// Production-refusal database connection guardrail.
// By default, ALL storage scripts, tests, and migration drills refuse any
// production, cloud, or non-isolated database target.

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const FORBIDDEN_HOST_PATTERNS = [
  /(?:^|\.)loka\.cash$/i,
  /(?:^|\.)neon\.tech$/i,
  /(?:^|\.)supabase\.(?:co|com)$/i,
  /(?:^|\.)rds\.amazonaws\.com$/i,
  /(?:^|\.)amazonaws\.com$/i,
  /(?:^|\.)cloudflare(?:storage)?\.com$/i,
  /(?:^|\.)googleapis\.com$/i,
  /(?:^|\.)azure\.com$/i,
  /(?:^|\.)railway\.app$/i,
  /(?:^|\.)render\.com$/i,
  /(?:^|\.)fly\.dev$/i,
  /(?:^|[.-])(prod|production|live)(?:[.-]|$)/i,
];
const FORBIDDEN_DB_PATTERNS = [
  /(?:^|[_-])(prod|production|live)(?:[_-]|$)/i,
  /^postgres$/i,
  /^template[01]$/i,
];
const ALLOWED_TEST_DB_PATTERN = /^[a-z][a-z0-9_]{1,50}_(test|drill|local)$/;

export class UnsafeDatabaseTargetError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UnsafeDatabaseTargetError';
    this.code = 'UNSAFE_DB_TARGET';
  }
}

export function maskConnectionString(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return '<empty>';
  try {
    const u = new URL(raw);
    const user = u.username ? `${u.username}:***@` : '';
    const port = u.port ? `:${u.port}` : '';
    return `${u.protocol}//${user}${u.hostname}${port}${u.pathname}`;
  } catch {
    return '<unparseable-db-url>';
  }
}

/**
 * Validates that a PostgreSQL connection URL targets ONLY a local, isolated
 * test or drill database. Refuses production environments and cloud hosts by default.
 *
 * @param {string} connectionString
 * @param {{ env?: Record<string, string | undefined>, allowNonLocal?: boolean }} [options]
 * @returns {{ host: string, port: number, database: string, maskedUrl: string }}
 */
export function assertSafeLocalTestDatabase(connectionString, options = {}) {
  const env = options.env ?? process.env;
  for (const key of ['NODE_ENV', 'LOKA_ENV', 'APP_ENV', 'CLOUDFLARE_ENV']) {
    const val = String(env[key] || '').trim().toLowerCase();
    if (val === 'production' || val === 'prod' || val === 'live') {
      throw new UnsafeDatabaseTargetError(
        `Refusing database connection when ${key}=${val}. Local isolated test environment required.`
      );
    }
  }

  if (typeof connectionString !== 'string' || !connectionString.trim()) {
    throw new UnsafeDatabaseTargetError(
      'Missing PostgreSQL connection string (set LOKA_PG_TEST_URL to a local *_test or *_drill database).'
    );
  }

  let parsed;
  try {
    parsed = new URL(connectionString.trim());
  } catch {
    throw new UnsafeDatabaseTargetError('Invalid PostgreSQL connection URL syntax.');
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new UnsafeDatabaseTargetError(
      `Unsupported protocol "${parsed.protocol}". Expected postgres:// or postgresql://.`
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (FORBIDDEN_HOST_PATTERNS.some((re) => re.test(host))) {
    throw new UnsafeDatabaseTargetError(
      `Refusing connection to forbidden/cloud/production host "${host}".`
    );
  }

  if (!LOCAL_HOSTS.has(host)) {
    throw new UnsafeDatabaseTargetError(
      `Refusing non-local host "${host}". Only loopback hosts (127.0.0.1 / localhost / ::1) are allowed by default.`
    );
  }

  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
  if (!database || FORBIDDEN_DB_PATTERNS.some((re) => re.test(database))) {
    throw new UnsafeDatabaseTargetError(
      `Refusing database name "${database || '<empty>'}". Must target an isolated *_test, *_drill, or *_local database.`
    );
  }

  if (!ALLOWED_TEST_DB_PATTERN.test(database)) {
    throw new UnsafeDatabaseTargetError(
      `Refusing database name "${database}". Database name must match /^[a-z][a-z0-9_]{1,50}_(test|drill|local)$/.`
    );
  }

  const port = parsed.port ? Number(parsed.port) : 5432;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new UnsafeDatabaseTargetError(`Invalid port in PostgreSQL connection URL.`);
  }

  return {
    host,
    port,
    database,
    maskedUrl: maskConnectionString(connectionString),
  };
}

export function defaultTestDatabaseUrl(env = process.env) {
  return (
    env.LOKA_PG_TEST_URL ||
    'postgresql://loka_test:loka_test_local_only@127.0.0.1:55432/loka_exchange_test'
  );
}

/**
 * Explicit opt-in validator for a dedicated cloud STAGING test database
 * (e.g. Neon Staging branch via TLS). Default local guard still refuses all
 * cloud hosts; this function ONLY allows cloud staging when ALL of the
 * following hold:
 *   1) env.LOKA_ENV === 'staging'
 *   2) env.LOKA_ALLOW_CLOUD_STAGING === '1'
 *   3) Hostname ends with an explicitly allowlisted staging suffix (e.g. '.neon.tech')
 *      and NEVER contains 'prod' / 'production' / 'live' / 'loka.cash'
 *   4) Database name matches *_staging, *_test, or *_drill (never prod/live/postgres)
 *   5) TLS is required via sslmode=require or sslmode=verify-full
 */
export function assertSafeCloudStagingDatabase(connectionString, options = {}) {
  const env = options.env ?? process.env;
  for (const key of ['NODE_ENV', 'LOKA_ENV', 'APP_ENV', 'CLOUDFLARE_ENV']) {
    const val = String(env[key] || '').trim().toLowerCase();
    if (val === 'production' || val === 'prod' || val === 'live') {
      throw new UnsafeDatabaseTargetError(
        `Refusing staging cloud connection when ${key}=${val}.`
      );
    }
  }
  if (String(env.LOKA_ENV || '').trim().toLowerCase() !== 'staging' || env.LOKA_ALLOW_CLOUD_STAGING !== '1') {
    throw new UnsafeDatabaseTargetError(
      'Cloud staging connection requires explicit LOKA_ENV=staging and LOKA_ALLOW_CLOUD_STAGING=1.'
    );
  }
  if (typeof connectionString !== 'string' || !connectionString.trim()) {
    throw new UnsafeDatabaseTargetError('Missing cloud staging PostgreSQL connection string.');
  }

  let parsed;
  try {
    parsed = new URL(connectionString.trim());
  } catch {
    throw new UnsafeDatabaseTargetError('Invalid PostgreSQL connection URL syntax.');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new UnsafeDatabaseTargetError('Expected postgres:// or postgresql:// connection URL.');
  }

  const host = parsed.hostname.toLowerCase();
  if (/(?:^|[.-])(prod|production|live)(?:[.-]|$)|(?:^|\.)loka\.cash$/i.test(host)) {
    throw new UnsafeDatabaseTargetError(`Refusing production-named host "${host}".`);
  }

  const allowedSuffixes = String(env.LOKA_STAGING_HOST_ALLOWLIST || '.neon.tech')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const hostAllowed = allowedSuffixes.some((suffix) => host.endsWith(suffix));
  if (!hostAllowed) {
    throw new UnsafeDatabaseTargetError(
      `Refusing host "${host}". Allowed staging host suffixes: ${allowedSuffixes.join(', ')}.`
    );
  }

  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
  if (!/^[a-z][a-z0-9_]{1,50}_(staging|test|drill)$/.test(database) || /(?:^|[_-])(prod|production|live)(?:[_-]|$)/i.test(database)) {
    throw new UnsafeDatabaseTargetError(
      `Refusing database name "${database || '<empty>'}". Cloud staging DB must end in _staging, _test, or _drill.`
    );
  }

  const sslMode = (parsed.searchParams.get('sslmode') || '').toLowerCase();
  if (!['require', 'verify-ca', 'verify-full'].includes(sslMode)) {
    throw new UnsafeDatabaseTargetError(
      'Cloud staging PostgreSQL URL must enforce TLS (sslmode=require, verify-ca, or verify-full).'
    );
  }

  return {
    host,
    port: parsed.port ? Number(parsed.port) : 5432,
    database,
    sslMode,
    maskedUrl: maskConnectionString(connectionString),
  };
}
