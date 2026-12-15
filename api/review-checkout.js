// Starts payment for a review call with Ben Abel and returns an embedded Stripe Checkout client secret.
// After payment, /api/review-session reveals the private cal.com booking link.
const { stripe, siteOrigin } = require('./_stripe');

const PRICE_ID = process.env.REVIEW_PRICE_ID || 'price_1UmqgQLVL8jtG7CoPAefP1s4'; // Google Ads Review Call, $99

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (!process.env.STRIPE_PUBLISHABLE_KEY || !process.env.STRIPE_SECRET_KEY) return res.status(500).json({ error: 'Payment not configured' });
  try {
    const session = await stripe('POST', 'checkout/sessions', {
      ui_mode: 'embedded',
      mode: 'payment',
      adaptive_pricing: { enabled: true },
      line_items: [{ price: PRICE_ID, quantity: 1 }],
      metadata: { product: 'review_call' },
      payment_intent_data: { metadata: { product: 'review_call' }, description: 'Google Ads review call with Ben Abel' },
      return_url: `${siteOrigin(req)}/watchman/review?session_id={CHECKOUT_SESSION_ID}`,
    });
    return res.status(200).json({ clientSecret: session.client_secret, publishableKey: process.env.STRIPE_PUBLISHABLE_KEY });
  } catch (e) {
    console.error('review checkout', e.message);
    return res.status(502).json({ error: 'Could not start payment. Please try again.' });
  }
};
