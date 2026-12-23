// Off-site & In-App Match Notification Channels and Auditable Delivery Engine.
//
// Core guarantees:
// 1. Every notification delivery attempt is persisted in append-only
//    notification_delivery_attempts with real provider name, HTTP status,
//    provider receipt ID, duration, and error details.
// 2. Never fake delivery: if an external transport (email/web_push) is not
//    configured with real credentials/adapter, record a truthful permanent error
//    ('PROVIDER_NOT_CONFIGURED') instead of claiming 'delivered'.
// 3. Deduplication via SHA-256 dedupe_key prevents duplicate spam across repeat
//    background sweeps.
// 4. External channels never receive private buyer raw_query notes.

import { createHmac } from 'node:crypto';
import dns from 'node:dns/promises';
import { isIP } from 'node:net';
import { withTransaction } from '../postgres/client.mjs';
import { recordAuditEvent } from './audit.mjs';
import { hasStaffRole, requireAuth, requirePermission } from './auth.mjs';
import { ApiError, matchesAccountEmail, newId, sha256Hex } from './errors.mjs';

const PUSH_AUTHORITIES = new Map([
  ['fcm.googleapis.com', /^\/(?:fcm\/send|wp)\/[\w:%-]+$/],
  ['updates.push.services.mozilla.com', /^\/wpush\/v[12]\/[\w=-]+$/],
  ['web.push.apple.com', /^\/[\w-]+$/],
]);

function isBlockedIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // Link-local / Cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // Private 172.16.0.0/12
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
  if (a === 192 && b === 168) return true; // Private 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmark
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function expandIpv6(raw) {
  const clean = raw.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  // Convert trailing dotted-quad IPv4 (e.g. ::ffff:169.254.169.254) into two 16-bit hex groups
  const ipv4Tail = clean.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  let normalized = clean;
  if (ipv4Tail) {
    const octets = ipv4Tail[2].split('.').map(Number);
    if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    normalized = `${ipv4Tail[1]}${hi}:${lo}`;
  }
  const halves = normalized.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  if (halves.length === 1 && left.length !== 8) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 0) return null;
  const full = [...left, ...Array(missing).fill('0'), ...right];
  if (full.length !== 8) return null;
  const nums = full.map((g) => parseInt(g, 16));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 0xffff)) return null;
  return nums;
}

export function isBlockedIpAddress(rawHost) {
  const bare = String(rawHost || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!bare) return true;
  if (bare === 'localhost' || bare.endsWith('.localhost') || bare.endsWith('.local') || bare.endsWith('.internal')) {
    return true;
  }
  const ipVer = isIP(bare);
  if (ipVer === 4) return isBlockedIpv4(bare);
  if (ipVer === 6) {
    const g = expandIpv6(bare);
    if (!g) return true;
    const isAllZero = g.every((x) => x === 0);
    const isLoopback = g.slice(0, 7).every((x) => x === 0) && g[7] === 1;
    if (isAllZero || isLoopback) return true;
    // IPv4-mapped (::ffff:0:0/96) or IPv4-compatible (::/96)
    const isMappedV4 = g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0);
    if (isMappedV4) {
      const v4 = `${(g[6] >> 8) & 0xff}.${g[6] & 0xff}.${(g[7] >> 8) & 0xff}.${g[7] & 0xff}`;
      return isBlockedIpv4(v4);
    }
    // NAT64 well-known prefix 64:ff9b::/96
    if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
      const v4 = `${(g[6] >> 8) & 0xff}.${g[6] & 0xff}.${(g[7] >> 8) & 0xff}.${g[7] & 0xff}`;
      return isBlockedIpv4(v4);
    }
    if ((g[0] & 0xfe00) === 0xfc00) return true; // Unique local fc00::/7
    if ((g[0] & 0xffc0) === 0xfe80) return true; // Link-local fe80::/10
    if ((g[0] & 0xff00) === 0xff00) return true; // Multicast ff00::/8
    if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // Documentation
    return false;
  }
  return false;
}

function validateWebhookUrl(raw, { allowLocalWebhook = false } = {}) {
  if (typeof raw !== 'string' || raw.trim().length < 10 || raw.trim().length > 2048) {
    throw new ApiError(400, 'Webhook URL must be a valid URL up to 2048 characters.', 'INVALID_WEBHOOK_URL');
  }
  let url;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new ApiError(400, 'Invalid webhook URL syntax.', 'INVALID_WEBHOOK_URL');
  }
  if (url.username || url.password || url.hash) {
    throw new ApiError(400, 'Webhook URL cannot contain credentials or fragments.', 'INVALID_WEBHOOK_URL');
  }
  const host = url.hostname.toLowerCase();
  const bare = host.replace(/^\[|\]$/g, '');
  const isLoopback = bare === '127.0.0.1' || bare === 'localhost' || bare === '::1';
  if (allowLocalWebhook && isLoopback) {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new ApiError(400, 'Local test webhook URL must use http:// or https://.', 'INVALID_WEBHOOK_URL');
    }
    return url.href;
  }
  if (url.protocol !== 'https:') {
    throw new ApiError(400, 'Webhook URL must use HTTPS.', 'INVALID_WEBHOOK_URL');
  }
  if (isBlockedIpAddress(bare)) {
    throw new ApiError(400, 'Webhook URL cannot target private, loopback, or reserved networks.', 'BLOCKED_WEBHOOK_HOST');
  }
  return url.href;
}

function validateWebPushSubscription(sub) {
  if (!sub || typeof sub !== 'object') {
    throw new ApiError(400, 'Web Push channel requires a valid browser PushSubscription.', 'INVALID_WEB_PUSH');
  }
  const { endpoint, keys, expirationTime = null } = sub;
  if (
    typeof endpoint !== 'string' ||
    endpoint.length > 2048 ||
    !/^[\w-]{87}$/.test(keys?.p256dh || '') ||
    !/^[\w-]{22}$/.test(keys?.auth || '') ||
    (expirationTime !== null && (!Number.isSafeInteger(expirationTime) || expirationTime <= Date.now()))
  ) {
    throw new ApiError(400, 'Invalid Web Push subscription keys or endpoint.', 'INVALID_WEB_PUSH');
  }
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    throw new ApiError(400, 'Invalid Web Push endpoint URL.', 'INVALID_WEB_PUSH');
  }
  if (url.protocol !== 'https:' || url.port || url.hash || url.username || url.password || url.href !== endpoint) {
    throw new ApiError(400, 'Web Push endpoint must be canonical HTTPS.', 'INVALID_WEB_PUSH');
  }
  const isWindows =
    /^[a-z0-9-]+\.notify\.windows\.com$/.test(url.hostname) &&
    /^\/w\/?$/.test(url.pathname) &&
    url.searchParams.has('channeluri');
  if (!isWindows && (url.search || !PUSH_AUTHORITIES.get(url.hostname)?.test(url.pathname))) {
    throw new ApiError(400, 'Unsupported Web Push service authority.', 'UNSUPPORTED_PUSH_AUTHORITY');
  }
  return {
    endpoint,
    expirationTime,
    keys: { p256dh: keys.p256dh, auth: keys.auth },
  };
}

// ---------------------------------------------------------------------------
// Channel Management
// ---------------------------------------------------------------------------

export async function ensureInAppChannelInTx(client, userId) {
  const res = await client.query(
    `INSERT INTO notification_channels (
       id, user_id, channel_type, label, target_address, config_json, enabled, verified
     ) VALUES ($1,$2,'in_app','In-app inbox','in_app','{}'::jsonb,TRUE,TRUE)
     ON CONFLICT (user_id, channel_type, target_address) DO UPDATE
       SET updated_at = notification_channels.updated_at
     RETURNING *`,
    [newId('chn'), userId]
  );
  return res.rows[0];
}

export async function registerNotificationChannel(pool, principal, data, options = {}) {
  requirePermission(principal, 'notifications:manage_own', 'Sign in to configure notification channels.');
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new ApiError(400, 'Invalid notification channel payload.', 'INVALID_CHANNEL');
  }

  const channelType = String(data.channel_type || '').trim().toLowerCase();
  if (!['in_app', 'webhook', 'web_push', 'email'].includes(channelType)) {
    throw new ApiError(400, 'channel_type must be in_app, webhook, web_push, or email.', 'INVALID_CHANNEL_TYPE');
  }

  const label = String(data.label || channelType).trim().slice(0, 120);
  let targetAddress = '';
  let config = {};
  let verified = false;

  if (channelType === 'in_app') {
    targetAddress = 'in_app';
    verified = true;
  } else if (channelType === 'email') {
    // Only allow the user's own verified signed-in account email (never arbitrary third parties).
    const email = String(data.email || data.target_address || principal.email || '').trim();
    if (!matchesAccountEmail(email, principal.email)) {
      throw new ApiError(400, 'Email notifications can only be sent to your signed-in account email.', 'INVALID_CHANNEL_EMAIL');
    }
    targetAddress = principal.email.toLowerCase();
    verified = true;
  } else if (channelType === 'webhook') {
    const allowLocalWebhook = Boolean(options.allowLocalWebhook || process.env.LOKA_ALLOW_LOCAL_WEBHOOK === '1');
    targetAddress = validateWebhookUrl(data.url || data.target_address, { allowLocalWebhook });
    if (data.signing_secret !== undefined && data.signing_secret !== null && data.signing_secret !== '') {
      if (typeof data.signing_secret !== 'string' || data.signing_secret.length < 16 || data.signing_secret.length > 256) {
        throw new ApiError(400, 'signing_secret must be 16-256 characters.', 'INVALID_SIGNING_SECRET');
      }
      config = { signing_secret: data.signing_secret };
    }
    verified = true;
  } else if (channelType === 'web_push') {
    const sub = validateWebPushSubscription(data.subscription);
    targetAddress = sub.endpoint;
    config = { subscription: sub };
    verified = true;
  }

  return withTransaction(pool, async (client) => {
    const channelId = newId('chn');
    const res = await client.query(
      `INSERT INTO notification_channels (
         id, user_id, channel_type, label, target_address, config_json, enabled, verified
       ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,TRUE,$7)
       ON CONFLICT (user_id, channel_type, target_address) DO UPDATE SET
         label = EXCLUDED.label,
         config_json = EXCLUDED.config_json,
         enabled = TRUE,
         verified = EXCLUDED.verified,
         updated_at = NOW()
       RETURNING id, user_id, channel_type, label, target_address, enabled, verified,
                 last_delivery_status, last_delivered_at, created_at, updated_at`,
      [channelId, principal.userId, channelType, label, targetAddress, JSON.stringify(config), verified]
    );

    await recordAuditEvent(client, {
      entityType: 'notification_channel',
      entityId: res.rows[0].id,
      action: 'channel_registered',
      toStatus: 'enabled',
      actorUserId: principal.userId,
      actorRole: 'buyer',
      metadata: { channel_type: channelType, label },
    });

    return { channel: res.rows[0] };
  });
}

export async function listMyNotificationChannels(pool, principal) {
  requirePermission(principal, 'notifications:manage_own', 'Sign in to view notification channels.');
  const { rows } = await pool.query(
    `SELECT id, channel_type, label, target_address, enabled, verified,
            last_delivery_status, last_delivered_at, created_at, updated_at
       FROM notification_channels
      WHERE user_id = $1
      ORDER BY enabled DESC, created_at DESC`,
    [principal.userId]
  );
  return { channels: rows };
}

export async function disableNotificationChannel(pool, principal, channelId) {
  requirePermission(principal, 'notifications:manage_own', 'Sign in to manage notification channels.');
  return withTransaction(pool, async (client) => {
    const res = await client.query(
      `UPDATE notification_channels
          SET enabled = FALSE, updated_at = NOW()
        WHERE id = $1 AND user_id = $2
        RETURNING id, channel_type, enabled`,
      [channelId, principal.userId]
    );
    if (res.rowCount === 0) throw new ApiError(404, 'Notification channel not found.', 'CHANNEL_NOT_FOUND');

    await recordAuditEvent(client, {
      entityType: 'notification_channel',
      entityId: channelId,
      action: 'channel_disabled',
      fromStatus: 'enabled',
      toStatus: 'disabled',
      actorUserId: principal.userId,
      actorRole: 'buyer',
    });

    return { ok: true, channel: res.rows[0] };
  });
}

// ---------------------------------------------------------------------------
// Notification Queueing (Idempotent & Privacy-Safe)
// ---------------------------------------------------------------------------

export async function enqueueMatchNotificationInTx(
  client,
  { hit, mandate, listing, channel, notificationKind = 'qualified_match' }
) {
  const dedupeKey = sha256Hex({
    hit_id: hit.id,
    channel_id: channel.id,
    notification_kind: notificationKind,
    terms_digest: hit.listing_terms_digest,
  });

  const isUnit = listing.kind === 'unit';
  const priceLabel = isUnit
    ? `$${(Number(listing.unit_price_cents) / 100).toFixed(2)}/unit (${listing.available_units} units)`
    : `$${(Number(listing.asking_cents) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

  const title =
    notificationKind === 'qualified_match'
      ? 'Loka Exchange · Verified matching seller listing'
      : 'Loka Exchange · New listing pending verification';

  // Privacy rule: external channels never include private buyer raw_query text.
  const body =
    notificationKind === 'qualified_match'
      ? `Matched active USD ${listing.right_type} listing "${listing.name}" (${priceLabel}). Review terms and confirm inside Loka Exchange.`
      : `Active listing "${listing.name}" (${priceLabel}) matches price/type filters but requires verification: ${(hit.pending_reasons || []).join(', ')}.`;

  const payload = {
    event: notificationKind,
    hit_id: hit.id,
    mandate_id: mandate.id,
    listing_id: listing.listing_id || listing.id,
    listing_name: listing.name,
    kind: listing.kind,
    right_type: listing.right_type,
    currency: 'USD',
    ...(isUnit
      ? {
          unit_price_cents: Number(listing.unit_price_cents),
          available_units: Number(listing.available_units),
          expires_at: listing.expires_at ? new Date(listing.expires_at).toISOString() : null,
        }
      : {
          asking_cents: Number(listing.asking_cents),
        }),
    match_status: hit.match_status,
    pending_reasons: hit.pending_reasons || [],
    review_path: `/#sale-listing/${encodeURIComponent(listing.listing_id || listing.id)}`,
  };

  const notifId = newId('ntf');
  const inserted = await client.query(
    `INSERT INTO match_notifications (
       id, hit_id, mandate_id, listing_id, recipient_user_id, channel_id, channel_type,
       dedupe_key, notification_kind, title, body, payload_json, status
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,'queued')
     ON CONFLICT (dedupe_key) DO NOTHING
     RETURNING id, channel_type, status`,
    [
      notifId,
      hit.id,
      mandate.id,
      listing.listing_id || listing.id,
      mandate.buyer_user_id,
      channel.id,
      channel.channel_type,
      dedupeKey,
      notificationKind,
      title,
      body,
      JSON.stringify(payload),
    ]
  );

  return inserted.rows[0] || null;
}

// ---------------------------------------------------------------------------
// Real Delivery Dispatcher (Auditable Receipts & Exponential Backoff)
// ---------------------------------------------------------------------------

async function deliverWebhook(notif, channel, { fetchImpl = fetch, timeoutMs = 6000, allowLocalWebhook = false } = {}) {
  // Re-validate webhook destination & defend against DNS rebinding into private IPs
  try {
    const parsed = new URL(channel.target_address);
    const bare = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    const isLoopback = bare === '127.0.0.1' || bare === 'localhost' || bare === '::1';
    if (!(allowLocalWebhook && isLoopback)) {
      if (parsed.protocol !== 'https:' || isBlockedIpAddress(bare)) {
        return {
          outcome: 'permanent_error',
          provider_name: 'https_webhook',
          http_status: null,
          error_code: 'BLOCKED_WEBHOOK_HOST',
          error_message: 'Webhook destination targets a blocked or private host.',
        };
      }
      if (!isIP(bare) && typeof dns?.lookup === 'function') {
        const resolved = await dns.lookup(bare, { all: true }).catch(() => null);
        if (Array.isArray(resolved) && resolved.some((r) => isBlockedIpAddress(r.address))) {
          return {
            outcome: 'permanent_error',
            provider_name: 'https_webhook',
            http_status: null,
            error_code: 'DNS_REBINDING_BLOCKED',
            error_message: 'Webhook hostname resolved to a private or reserved IP address.',
          };
        }
      }
    }
  } catch {
    return {
      outcome: 'permanent_error',
      provider_name: 'https_webhook',
      http_status: null,
      error_code: 'INVALID_WEBHOOK_URL',
      error_message: 'Malformed webhook URL.',
    };
  }

  const payloadStr = JSON.stringify({
    notification_id: notif.id,
    dedupe_key: notif.dedupe_key,
    kind: notif.notification_kind,
    title: notif.title,
    body: notif.body,
    data: notif.payload_json,
    sent_at: new Date().toISOString(),
  });

  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'User-Agent': 'LokaExchange-MatchingAgent/1.0',
    'X-Loka-Notification-Id': notif.id,
    'X-Loka-Dedupe-Key': notif.dedupe_key,
  };
  const secret = channel.config_json?.signing_secret;
  if (typeof secret === 'string' && secret.length > 0) {
    headers['X-Loka-Signature'] = 'sha256=' + createHmac('sha256', secret).update(payloadStr).digest('hex');
  }

  try {
    const res = await fetchImpl(channel.target_address, {
      method: 'POST',
      headers,
      body: payloadStr,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });

    let receiptId = res.headers?.get?.('x-request-id') || res.headers?.get?.('x-message-id') || null;
    if (!receiptId) {
      try {
        const text = await res.text();
        if (text && text.length < 4096) {
          const parsed = JSON.parse(text);
          if (typeof parsed?.message_id === 'string') receiptId = parsed.message_id;
          else if (typeof parsed?.id === 'string') receiptId = parsed.id;
        }
      } catch {
        // Non-JSON response is fine as long as status is 2xx.
      }
    }

    if (res.status >= 200 && res.status < 300) {
      return {
        outcome: 'delivered',
        provider_name: 'https_webhook',
        http_status: res.status,
        provider_message_id: receiptId || `http_${res.status}_${notif.id}`,
      };
    }
    if ([408, 425, 429].includes(res.status) || res.status >= 500) {
      return {
        outcome: 'retryable_error',
        provider_name: 'https_webhook',
        http_status: res.status,
        error_code: `HTTP_${res.status}`,
        error_message: `Webhook returned retryable HTTP ${res.status}`,
      };
    }
    return {
      outcome: 'permanent_error',
      provider_name: 'https_webhook',
      http_status: res.status,
      error_code: `HTTP_${res.status}`,
      error_message: `Webhook rejected delivery with HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      outcome: 'retryable_error',
      provider_name: 'https_webhook',
      http_status: null,
      error_code: err?.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK_ERROR',
      error_message: String(err?.message || 'Webhook delivery error').slice(0, 400),
    };
  }
}

async function deliverViaTransport(notif, channel, transports = {}, fetchImpl = fetch, allowLocalWebhook = false) {
  if (channel.channel_type === 'in_app') {
    return {
      outcome: 'delivered',
      provider_name: 'loka_in_app',
      http_status: 200,
      provider_message_id: `inapp_${notif.id}`,
    };
  }

  if (channel.channel_type === 'webhook') {
    if (typeof transports.webhook === 'function') {
      return transports.webhook(notif, channel);
    }
    return deliverWebhook(notif, channel, { fetchImpl, allowLocalWebhook });
  }

  if (channel.channel_type === 'web_push') {
    if (typeof transports.webPush === 'function') {
      return transports.webPush(notif, channel);
    }
    return {
      outcome: 'permanent_error',
      provider_name: 'web_push_unconfigured',
      http_status: null,
      error_code: 'PROVIDER_NOT_CONFIGURED',
      error_message: 'Web Push VAPID transport is not configured in this environment.',
    };
  }

  if (channel.channel_type === 'email') {
    if (typeof transports.email === 'function') {
      return transports.email(notif, channel);
    }
    return {
      outcome: 'permanent_error',
      provider_name: 'email_unconfigured',
      http_status: null,
      error_code: 'PROVIDER_NOT_CONFIGURED',
      error_message: 'Email SMTP/API transport is not configured in this environment.',
    };
  }

  return {
    outcome: 'permanent_error',
    provider_name: 'unknown',
    http_status: null,
    error_code: 'UNKNOWN_CHANNEL_TYPE',
    error_message: `Unsupported channel_type ${channel.channel_type}`,
  };
}

export async function dispatchPendingNotifications(
  pool,
  {
    limit = 50,
    transports = {},
    fetchImpl = fetch,
    now = new Date(),
    allowLocalWebhook = process.env.LOKA_ALLOW_LOCAL_WEBHOOK === '1',
  } = {}
) {
  const nowIso = new Date(now).toISOString();
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);

  // Atomically recover stuck 'sending' rows (>5 min old) and claim due rows via
  // FOR UPDATE SKIP LOCKED so concurrent runners never double-deliver.
  const claimedRows = await withTransaction(pool, async (client) => {
    await client.query(
      `UPDATE match_notifications
          SET status = 'retrying', next_retry_at = $1::timestamptz, updated_at = NOW()
        WHERE status = 'sending'
          AND updated_at < ($1::timestamptz - INTERVAL '5 minutes')`,
      [nowIso]
    );

    const res = await client.query(
      `WITH claimed AS (
         SELECT n.id
           FROM match_notifications n
          WHERE n.status IN ('queued', 'retrying')
            AND (n.next_retry_at IS NULL OR n.next_retry_at <= $1::timestamptz)
          ORDER BY n.created_at ASC
          LIMIT $2
          FOR UPDATE SKIP LOCKED
       )
       UPDATE match_notifications m
          SET status = 'sending', updated_at = NOW()
         FROM claimed
        WHERE m.id = claimed.id
        RETURNING m.*`,
      [nowIso, safeLimit]
    );

    if (res.rowCount === 0) return [];
    const chIds = [...new Set(res.rows.map((r) => r.channel_id))];
    const chRes = await client.query(
      `SELECT id, target_address, config_json, enabled AS channel_enabled, verified AS channel_verified
         FROM notification_channels
        WHERE id = ANY($1::text[])`,
      [chIds]
    );
    const chMap = new Map(chRes.rows.map((c) => [c.id, c]));
    return res.rows.map((r) => {
      const ch = chMap.get(r.channel_id);
      return {
        ...r,
        target_address: ch?.target_address,
        config_json: ch?.config_json,
        channel_enabled: ch?.channel_enabled,
        channel_verified: ch?.channel_verified,
      };
    });
  });

  let delivered = 0;
  let retrying = 0;
  let failed = 0;
  let suppressed = 0;

  for (const row of claimedRows) {
    const attemptNo = Number(row.attempt_count) + 1;
    const startedMs = Date.now();

    let result;
    if (!row.channel_enabled || !row.channel_verified) {
      result = {
        outcome: 'suppressed',
        provider_name: 'channel_disabled',
        http_status: null,
        error_code: 'CHANNEL_DISABLED',
        error_message: 'Notification channel was disabled or unverified before delivery.',
      };
    } else {
      const channel = {
        id: row.channel_id,
        channel_type: row.channel_type,
        target_address: row.target_address,
        config_json: row.config_json || {},
      };
      result = await deliverViaTransport(row, channel, transports, fetchImpl, allowLocalWebhook);
    }

    const durationMs = Math.max(0, Date.now() - startedMs);
    let nextStatus;
    let nextRetryAt = null;

    if (result.outcome === 'delivered') {
      nextStatus = 'delivered';
      delivered += 1;
    } else if (result.outcome === 'suppressed') {
      nextStatus = 'suppressed';
      suppressed += 1;
    } else if (result.outcome === 'retryable_error' && attemptNo < Number(row.max_attempts)) {
      nextStatus = 'retrying';
      // Exponential backoff: 60s, 180s, 540s, 1620s, capped at 3600s
      const delaySec = Math.min(3600, 60 * Math.pow(3, attemptNo - 1));
      nextRetryAt = new Date(new Date(now).getTime() + delaySec * 1000).toISOString();
      retrying += 1;
    } else {
      nextStatus = 'failed';
      failed += 1;
    }

    await withTransaction(pool, async (client) => {
      await client.query(
        `INSERT INTO notification_delivery_attempts (
           notification_id, attempt_no, channel_type, provider_name, outcome,
           http_status, provider_message_id, error_code, error_message, duration_ms
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          row.id,
          attemptNo,
          row.channel_type,
          String(result.provider_name || row.channel_type).slice(0, 80),
          result.outcome,
          result.http_status ?? null,
          result.provider_message_id ?? null,
          result.error_code ?? null,
          result.error_message ? String(result.error_message).slice(0, 500) : null,
          durationMs,
        ]
      );

      await client.query(
        `UPDATE match_notifications
            SET status = $1,
                attempt_count = $2,
                provider_name = $3,
                provider_message_id = COALESCE($4, provider_message_id),
                last_http_status = $5,
                last_error_code = $6,
                last_error_message = $7,
                next_retry_at = $8,
                delivered_at = CASE WHEN $1 = 'delivered' THEN NOW() ELSE delivered_at END,
                updated_at = NOW()
          WHERE id = $9`,
        [
          nextStatus,
          attemptNo,
          String(result.provider_name || row.channel_type).slice(0, 80),
          result.provider_message_id ?? null,
          result.http_status ?? null,
          result.error_code ?? null,
          result.error_message ? String(result.error_message).slice(0, 500) : null,
          nextRetryAt,
          row.id,
        ]
      );

      await client.query(
        `UPDATE notification_channels
            SET last_delivery_status = $1,
                last_delivered_at = CASE WHEN $1 = 'delivered' THEN NOW() ELSE last_delivered_at END,
                updated_at = NOW()
          WHERE id = $2`,
        [nextStatus, row.channel_id]
      );
    });
  }

  return {
    processed: claimedRows.length,
    delivered,
    retrying,
    failed,
    suppressed,
  };
}

// ---------------------------------------------------------------------------
// Query Auditable Notification Delivery Status & Mark Read
// ---------------------------------------------------------------------------

export async function listMyNotifications(pool, principal, { status = null, mandateId = null, limit = 50 } = {}) {
  requirePermission(principal, 'notifications:manage_own', 'Sign in to inspect your match notifications.');
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const params = [principal.userId];
  const where = ['n.recipient_user_id = $1'];
  if (status) {
    params.push(status);
    where.push(`n.status = $${params.length}`);
  }
  if (mandateId) {
    params.push(mandateId);
    where.push(`n.mandate_id = $${params.length}`);
  }
  params.push(safeLimit);

  const { rows } = await pool.query(
    `SELECT n.*, c.label AS channel_label, c.target_address
       FROM match_notifications n
       JOIN notification_channels c ON c.id = n.channel_id
      WHERE ${where.join(' AND ')}
      ORDER BY n.created_at DESC
      LIMIT $${params.length}`,
    params
  );

  const ids = rows.map((r) => r.id);
  const attemptsByNotif = new Map();
  if (ids.length > 0) {
    const attRes = await pool.query(
      `SELECT notification_id, attempt_no, channel_type, provider_name, outcome,
              http_status, provider_message_id, error_code, error_message, duration_ms, attempted_at
         FROM notification_delivery_attempts
        WHERE notification_id = ANY($1::text[])
        ORDER BY notification_id, attempt_no ASC`,
      [ids]
    );
    for (const a of attRes.rows) {
      const list = attemptsByNotif.get(a.notification_id) || [];
      list.push(a);
      attemptsByNotif.set(a.notification_id, list);
    }
  }

  return {
    notifications: rows.map((r) => ({
      id: r.id,
      hit_id: r.hit_id,
      mandate_id: r.mandate_id,
      listing_id: r.listing_id,
      channel_id: r.channel_id,
      channel_type: r.channel_type,
      channel_label: r.channel_label,
      target_address: r.channel_type === 'web_push' ? '<web_push_endpoint>' : r.target_address,
      notification_kind: r.notification_kind,
      title: r.title,
      body: r.body,
      payload: r.payload_json,
      status: r.status,
      attempt_count: Number(r.attempt_count),
      max_attempts: Number(r.max_attempts),
      provider_name: r.provider_name,
      provider_message_id: r.provider_message_id,
      last_http_status: r.last_http_status,
      last_error_code: r.last_error_code,
      last_error_message: r.last_error_message,
      next_retry_at: r.next_retry_at,
      delivered_at: r.delivered_at,
      read_at: r.read_at,
      created_at: r.created_at,
      attempts: attemptsByNotif.get(r.id) || [],
    })),
  };
}

export async function markNotificationRead(pool, principal, notificationId) {
  requireAuth(principal, 'Sign in to mark notifications as read.');
  const res = await pool.query(
    `UPDATE match_notifications
        SET status = CASE WHEN status = 'delivered' THEN 'read' ELSE status END,
            read_at = COALESCE(read_at, NOW()),
            updated_at = NOW()
      WHERE id = $1 AND recipient_user_id = $2
      RETURNING id, status, read_at`,
    [notificationId, principal.userId]
  );
  if (res.rowCount === 0) throw new ApiError(404, 'Notification not found.', 'NOTIFICATION_NOT_FOUND');
  return { notification: res.rows[0] };
}

export async function listRecentNotificationAudit(pool, principal, { limit = 50 } = {}) {
  requirePermission(principal, 'audit:read_staff', 'Staff audit permission required.');
  if (!hasStaffRole(principal)) throw new ApiError(403, 'Forbidden.');
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const { rows } = await pool.query(
    `SELECT n.id, n.hit_id, n.mandate_id, n.listing_id, n.recipient_user_id,
            n.channel_type, n.notification_kind, n.status, n.attempt_count,
            n.provider_name, n.provider_message_id, n.last_http_status,
            n.last_error_code, n.delivered_at, n.created_at
       FROM match_notifications n
      ORDER BY n.created_at DESC
      LIMIT $1`,
    [safeLimit]
  );
  return { notifications: rows };
}
