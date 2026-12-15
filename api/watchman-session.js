// Verifies a Checkout Session server-side for the thank-you page. Returns only what the page needs.
const { stripe, isPaidWatchman } = require('./_stripe');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const id = String(req.query.session_id || '');
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return res.status(400).json({ paid: false });

  try {
    const s = await stripe('GET', `checkout/sessions/${id}`);
    if (!isPaidWatchman(s)) return res.status(200).json({ paid: false, status: s.status });
    return res.status(200).json({
      paid: true,
      email: s.customer_details?.email || null,
      name: s.customer_details?.name || null,
      amount: typeof s.amount_total === 'number' ? s.amount_total / 100 : null,
      currency: s.currency ? s.currency.toUpperCase() : null,
    });
  } catch (e) {
    console.error('session', e.message);
    return res.status(404).json({ paid: false });
  }
};
