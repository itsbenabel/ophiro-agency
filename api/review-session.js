// Confirms a paid review call for the booking page. Confirms the booking here too, in case the webhook is slow.
const { stripe } = require('./_stripe');
const { configured, confirmBooking } = require('./_gcal');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const id = String(req.query.session_id || '');
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return res.status(400).json({ paid: false });
  try {
    const s = await stripe('GET', `checkout/sessions/${id}`);
    if (!(s.payment_status === 'paid' && s.metadata?.product === 'review_call')) return res.status(200).json({ paid: false });
    let meet = null;
    if (configured()) {
      const e = await confirmBooking({ sessionId: s.id, startIso: s.metadata.start, name: s.metadata.name || s.customer_details?.name, email: s.customer_details?.email, notes: s.metadata.notes }).catch((x) => { console.error('confirm', x.message); return null; });
      meet = e?.hangoutLink || null;
    }
    return res.status(200).json({ paid: true, start: s.metadata.start, email: s.customer_details?.email || null, name: s.metadata.name || null, meet });
  } catch (e) {
    console.error('review session', e.message);
    return res.status(404).json({ paid: false });
  }
};
