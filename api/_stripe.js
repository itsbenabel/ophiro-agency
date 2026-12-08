// Shared helpers for the Watchman Stripe functions. Files starting with "_" are not exposed as routes.
// Env vars (Vercel project): STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY, STRIPE_WEBHOOK_SECRET, RESEND_API_KEY, NOTIFY_EMAIL, FROM_EMAIL

// Local prices, set independently (not currency conversions). Amounts in minor units.
const PRICES = {
  GBP: { currency: 'gbp', amount: 1700, label: '£17' },
  USD: { currency: 'usd', amount: 1700, label: '$17' },
};
const PRODUCT = 'watchman';

// Flatten nested objects into Stripe's form encoding: a[b][0][c]=v
function form(obj, prefix, out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') form(v, key, out);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(v)}`);
  }
  return out.join('&');
}

async function stripe(method, path, params) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY not set');
  const url = `https://api.stripe.com/v1/${path}`;
  const body = params ? form(params) : undefined;
  const r = await fetch(method === 'GET' && body ? `${url}?${body}` : url, {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: method === 'GET' ? undefined : body,
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error?.message || `Stripe ${r.status}`);
  return data;
}

// A session counts as a verified Watchman purchase only if Stripe says it is paid.
function isPaidWatchman(s) {
  return s && s.object === 'checkout.session' && s.payment_status === 'paid' && s.metadata?.product === PRODUCT;
}

function siteOrigin(req) {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return `https://${host}`;
}

module.exports = { PRICES, PRODUCT, stripe, isPaidWatchman, siteOrigin };
