// Starts payment for a review call: checks the slot is still free, holds it on Ben's calendar,
// and returns an embedded Stripe Checkout client secret.
const { stripe, siteOrigin } = require('./_stripe');
const { configured, freeSlots, placeHold } = require('./_gcal');

const PRICE_ID = process.env.REVIEW_PRICE_ID || 'price_1UmqgQLVL8jtG7CoPAefP1s4'; // Google Ads Review Call, $99
const clean = (v, n) => String(v ?? '').replace(/[\r<>]/g, ' ').trim().slice(0, n);

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const start = clean(b.start, 40), name = clean(b.name, 100), email = clean(b.email, 200), notes = clean(b.notes, 450);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name) return res.status(400).json({ error: 'Please add your name and email.' });
  if (!configured() || !process.env.STRIPE_PUBLISHABLE_KEY) return res.status(500).json({ error: 'Booking not configured' });

  try {
    const { slots } = await freeSlots();
    if (!slots.includes(start)) return res.status(409).json({ error: 'Sorry, that time has just gone. Please pick another.' });
    const session = await stripe('POST', 'checkout/sessions', {
      ui_mode: 'embedded',
      mode: 'payment',
      adaptive_pricing: { enabled: true },
      line_items: [{ price: PRICE_ID, quantity: 1 }],
      customer_email: email,
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
      metadata: { product: 'review_call', start, name, notes },
      payment_intent_data: { metadata: { product: 'review_call', start }, description: `Google Ads review call with Ben Abel, ${start}` },
      return_url: `${siteOrigin(req)}/watchman/review?session_id={CHECKOUT_SESSION_ID}`,
    });
    await placeHold(start, session.id);
    return res.status(200).json({ clientSecret: session.client_secret, publishableKey: process.env.STRIPE_PUBLISHABLE_KEY });
  } catch (e) {
    console.error('review checkout', e.message);
    return res.status(502).json({ error: 'Could not start payment. Please try again.' });
  }
};
