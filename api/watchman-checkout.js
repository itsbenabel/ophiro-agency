// Creates a Stripe embedded Checkout Session for Watchman and returns its client secret.
const { PRICES, PRODUCT, stripe, siteOrigin } = require('./_stripe');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const publishableKey = process.env.STRIPE_PUBLISHABLE_KEY;
  if (!publishableKey || !process.env.STRIPE_SECRET_KEY) return res.status(500).json({ error: 'Checkout not configured' });
  const price = PRICES[String(body.currency || '').toUpperCase()] || PRICES.GBP;

  try {
    const session = await stripe('POST', 'checkout/sessions', {
      ui_mode: 'embedded',
      mode: 'payment',
      adaptive_pricing: { enabled: false },
      line_items: [{
        quantity: 1,
        price_data: {
          currency: price.currency,
          unit_amount: price.amount,
          product_data: {
            name: 'Watchman by Ophiro',
            description: 'Google Ads monitoring kit for Grok Bot. One-time purchase.',
          },
        },
      }],
      metadata: { product: PRODUCT },
      payment_intent_data: { metadata: { product: PRODUCT } },
      return_url: `${siteOrigin(req)}/watchman/thanks?session_id={CHECKOUT_SESSION_ID}`,
    });
    return res.status(200).json({ clientSecret: session.client_secret, publishableKey });
  } catch (e) {
    console.error('checkout', e.message);
    return res.status(502).json({ error: 'Could not start checkout' });
  }
};
