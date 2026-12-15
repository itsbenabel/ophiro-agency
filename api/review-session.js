// Verifies a paid review call and only then returns the private cal.com booking link.
// Env: REVIEW_CAL_URL  e.g. https://cal.com/benabel/google-ads-review (a hidden cal.com event)
const { stripe } = require('./_stripe');

function bookingLink(s) {
  const base = process.env.REVIEW_CAL_URL || 'https://cal.com/ben-abel-x1uqrg/fv';
  if (!base) return null;
  const u = new URL(base);
  if (s.customer_details?.name) u.searchParams.set('name', s.customer_details.name);
  if (s.customer_details?.email) u.searchParams.set('email', s.customer_details.email);
  u.searchParams.set('metadata[stripe_session]', s.id);
  return u.toString();
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const id = String(req.query.session_id || '');
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return res.status(400).json({ paid: false });
  try {
    const s = await stripe('GET', `checkout/sessions/${id}`);
    if (!(s.payment_status === 'paid' && s.metadata?.product === 'review_call')) return res.status(200).json({ paid: false });
    return res.status(200).json({ paid: true, email: s.customer_details?.email || null, name: s.customer_details?.name || null, bookUrl: bookingLink(s) });
  } catch (e) {
    console.error('review session', e.message);
    return res.status(404).json({ paid: false });
  }
};
module.exports.bookingLink = bookingLink;
