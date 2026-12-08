import crypto from 'node:crypto';

/**
 * Subscription billing for Heart Quest.
 *
 * Uses the Stripe REST API directly over fetch (no SDK dependency) and verifies
 * webhook signatures with HMAC-SHA256. Nothing here fakes a payment: when the
 * Stripe keys are missing, `configured` is false and no checkout can be started.
 */

export const PLAN = {
  id: 'heartquest-monthly',
  label: 'Heart Quest Unlimited',
  priceCents: 1299,
  priceLabel: '$12.99',
  currency: 'USD',
  interval: 'month',
  trialDays: 7,
};

const API_BASE = 'https://api.stripe.com/v1';
const PRICE_CACHE_MS = 60_000;
let priceCheck = { at: 0, ok: false, message: '' };

const env = (name) => String(process.env[name] || '').trim();

export function billingConfig() {
  const secretKey = env('STRIPE_SECRET_KEY');
  const priceId = env('STRIPE_PRICE_ID');
  const webhookSecret = env('STRIPE_WEBHOOK_SECRET');
  return {
    secretKey,
    priceId,
    webhookSecret,
    configured: Boolean(secretKey && priceId),
    webhookReady: Boolean(webhookSecret),
  };
}

function billingError(message, code, status = 503) {
  return Object.assign(new Error(message), { code, status });
}

/** Stripe expects nested params as form fields: a[b][0][c]=value */
function encodeForm(params) {
  const usp = new URLSearchParams();
  const walk = (value, key) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) {
      value.forEach((item, i) => walk(item, `${key}[${i}]`));
      return;
    }
    if (typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) walk(v, key ? `${key}[${k}]` : k);
      return;
    }
    usp.append(key, String(value));
  };
  for (const [k, v] of Object.entries(params)) walk(v, k);
  return usp.toString();
}

async function stripeRequest(method, pathname, { body, idempotencyKey } = {}) {
  const cfg = billingConfig();
  if (!cfg.secretKey) throw billingError('Payments are not connected yet.', 'billing_unconfigured', 503);

  const headers = {
    Authorization: `Bearer ${cfg.secretKey}`,
    'Content-Type': 'application/x-www-form-urlencoded',
  };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  const res = await fetch(`${API_BASE}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : encodeForm(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = data?.error?.message || `Stripe request failed (${res.status})`;
    throw Object.assign(billingError(message, 'stripe_error', 502), { stripeCode: data?.error?.code || null });
  }
  return data;
}

/* ------------------------------------------------------------- membership */

export function defaultMembership() {
  return {
    plan: PLAN.id,
    status: 'trialing',
    trialEndsAt: Date.now() + PLAN.trialDays * 86_400_000,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    updatedAt: Date.now(),
  };
}

export function ensureMembership(player) {
  if (!player.membership) player.membership = defaultMembership();
  return player.membership;
}

const ACTIVE_STATUSES = new Set(['active', 'past_due']);

export function membershipState(player) {
  const cfg = billingConfig();
  const m = ensureMembership(player);
  const now = Date.now();

  const trialMsLeft = m.status === 'trialing' ? Math.max(0, (m.trialEndsAt || 0) - now) : 0;
  const trialExpired = m.status === 'trialing' && trialMsLeft === 0;
  const paid =
    ACTIVE_STATUSES.has(m.status) && (!m.currentPeriodEnd || m.currentPeriodEnd > now);
  const entitled = paid || (m.status === 'trialing' && !trialExpired);

  return {
    plan: { ...PLAN },
    status: trialExpired ? 'trial_expired' : m.status,
    entitled,
    // The paywall only blocks play once payments are actually connected, so a
    // deployment without Stripe keys stays usable instead of dead-ending users.
    enforced: cfg.configured,
    configured: cfg.configured,
    webhookReady: cfg.webhookReady,
    trialEndsAt: m.trialEndsAt || null,
    trialDaysLeft: trialMsLeft ? Math.ceil(trialMsLeft / 86_400_000) : 0,
    trialMsLeft,
    currentPeriodEnd: m.currentPeriodEnd || null,
    cancelAtPeriodEnd: Boolean(m.cancelAtPeriodEnd),
    canManage: Boolean(cfg.configured && m.stripeCustomerId),
    priceLabel: PLAN.priceLabel,
    priceCents: PLAN.priceCents,
    interval: PLAN.interval,
  };
}

export function requiresSubscription(player) {
  if (player?.demo) return false;
  const cfg = billingConfig();
  if (!cfg.configured) return false;
  return !membershipState(player).entitled;
}

export function applySubscriptionToPlayer(player, sub) {
  const m = ensureMembership(player);
  const item = sub.items?.data?.[0];
  const periodEndSeconds = sub.current_period_end || item?.current_period_end || null;
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id || null;

  m.plan = PLAN.id;
  m.status = String(sub.status || 'incomplete');
  m.stripeSubscriptionId = sub.id || m.stripeSubscriptionId;
  if (customerId) m.stripeCustomerId = customerId;
  m.currentPeriodEnd = periodEndSeconds ? periodEndSeconds * 1000 : m.currentPeriodEnd;
  m.cancelAtPeriodEnd = Boolean(sub.cancel_at_period_end);
  if (sub.status === 'trialing' && sub.trial_end) m.trialEndsAt = sub.trial_end * 1000;
  m.updatedAt = Date.now();
  return m;
}

/* ------------------------------------------------------------------ price */

/** Refuse to sell if the configured Stripe price is not $12.99/month. */
async function assertPriceMatchesPlan() {
  const cfg = billingConfig();
  if (priceCheck.ok && Date.now() - priceCheck.at < PRICE_CACHE_MS) return;

  const price = await stripeRequest('GET', `/prices/${encodeURIComponent(cfg.priceId)}`);
  const amount = price.unit_amount;
  const interval = price.recurring?.interval;
  if (amount !== PLAN.priceCents || interval !== PLAN.interval) {
    priceCheck = {
      at: Date.now(),
      ok: false,
      message: `Configured Stripe price is ${amount ?? '?'} ${price.currency || ''} / ${interval || 'one-off'}, but this app sells ${PLAN.priceLabel}/${PLAN.interval}.`,
    };
    throw billingError(priceCheck.message, 'price_mismatch', 500);
  }
  priceCheck = { at: Date.now(), ok: true, message: '' };
}

/* --------------------------------------------------------------- checkout */

function originFrom(req) {
  const configured = env('APP_ORIGIN');
  if (configured) return configured.replace(/\/$/, '');
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.get?.('host') || 'localhost:3000';
  return `${String(proto).split(',')[0]}://${String(host).split(',')[0]}`;
}

export async function createCheckoutSession(player, req) {
  const cfg = billingConfig();
  if (!cfg.configured) {
    throw billingError(
      'Subscriptions are not live yet: Stripe keys are missing on the server.',
      'billing_unconfigured',
      503,
    );
  }
  await assertPriceMatchesPlan();

  const m = ensureMembership(player);
  const base = originFrom(req);
  const session = await stripeRequest('POST', '/checkout/sessions', {
    body: {
      mode: 'subscription',
      line_items: [{ price: cfg.priceId, quantity: 1 }],
      success_url: `${base}/?billing=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/?billing=cancel`,
      client_reference_id: player.id,
      customer: m.stripeCustomerId || undefined,
      allow_promotion_codes: 'true',
      metadata: { playerId: player.id, plan: PLAN.id },
      subscription_data: { metadata: { playerId: player.id, plan: PLAN.id } },
    },
    idempotencyKey: `checkout-${player.id}-${Math.floor(Date.now() / 60_000)}`,
  });
  return { url: session.url, id: session.id };
}

export async function createPortalSession(player, req) {
  const m = ensureMembership(player);
  if (!m.stripeCustomerId) {
    throw billingError('No billing account yet — subscribe first.', 'no_customer', 400);
  }
  const base = originFrom(req);
  const session = await stripeRequest('POST', '/billing_portal/sessions', {
    body: { customer: m.stripeCustomerId, return_url: `${base}/?billing=portal` },
  });
  return { url: session.url };
}

/** Re-read entitlement from Stripe (used right after checkout returns). */
export async function refreshFromStripe(player, sessionId) {
  const m = ensureMembership(player);

  // Most reliable path: the checkout session id returned in success_url.
  if (sessionId) {
    const session = await stripeRequest('GET', `/checkout/sessions/${encodeURIComponent(sessionId)}`);
    if (session.client_reference_id && session.client_reference_id !== player.id) {
      throw billingError('That checkout session belongs to another account.', 'wrong_session', 403);
    }
    if (typeof session.customer === 'string') m.stripeCustomerId = session.customer;
    const subscriptionId =
      typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
    if (subscriptionId) m.stripeSubscriptionId = subscriptionId;
    m.updatedAt = Date.now();
  }

  let subscriptionId = m.stripeSubscriptionId;
  if (!subscriptionId && m.stripeCustomerId) {
    const list = await stripeRequest(
      'GET',
      `/subscriptions?customer=${encodeURIComponent(m.stripeCustomerId)}&status=all&limit=1`,
    );
    subscriptionId = list?.data?.[0]?.id || null;
  }
  if (!subscriptionId) return null;

  const sub = await stripeRequest('GET', `/subscriptions/${encodeURIComponent(subscriptionId)}`);
  applySubscriptionToPlayer(player, sub);
  return sub;
}

/* ---------------------------------------------------------------- webhook */

export function verifyWebhookSignature(rawBody, signatureHeader) {
  const cfg = billingConfig();
  if (!cfg.webhookSecret) return { ok: false, reason: 'webhook_unconfigured' };

  const header = String(signatureHeader || '');
  if (!header) return { ok: false, reason: 'missing_signature' };

  const parts = {};
  for (const chunk of header.split(',')) {
    const [k, v] = chunk.split('=');
    if (!k || !v) continue;
    (parts[k] ||= []).push(v);
  }

  const timestamp = Number(parts.t?.[0]);
  if (!Number.isFinite(timestamp) || timestamp <= 0) return { ok: false, reason: 'bad_timestamp' };
  if (Math.abs(Date.now() / 1000 - timestamp) > 300) return { ok: false, reason: 'timestamp_out_of_tolerance' };

  const expected = crypto
    .createHmac('sha256', cfg.webhookSecret)
    .update(`${timestamp}.${rawBody}`)
    .digest();

  const matches = (parts.v1 || []).some((sig) => {
    try {
      const provided = Buffer.from(sig, 'hex');
      return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
    } catch {
      return false;
    }
  });

  return matches ? { ok: true } : { ok: false, reason: 'bad_signature' };
}

export const WEBHOOK_EVENTS = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.payment_failed',
];
