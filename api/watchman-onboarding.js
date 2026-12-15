// Receives the optional Watchman personalisation questionnaire and emails it to Ben.
// Only accepted for a verified, paid Watchman checkout session.
const { stripe, isPaidWatchman } = require('./_stripe');

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clip = (v, n = 1000) => String(v ?? '').slice(0, n);
const list = (v) => (Array.isArray(v) ? v : v ? [v] : []).map((x) => clip(x, 100)).slice(0, 20);

const FIELDS = [
  ['website', 'Business website'],
  ['business_type', 'Business type'],
  ['spend', 'Monthly Google Ads spend'],
  ['objective', 'Primary objective'],
  ['target', 'Target cost per lead / CPA / ROAS'],
  ['budget', 'Monthly budget cap'],
  ['brand_terms', 'Brand terms'],
  ['competitors', 'Competitor searches'],
  ['management', 'Who manages the account'],
  ['checks', 'Checks wanted'],
  ['frequency', 'Report frequency'],
  ['delivery', 'Where reports should go'],
  ['accounts', 'Number of Google Ads accounts'],
  ['notes', 'Anything else'],
  ['consent_marketing', 'OK to receive Ophiro emails'],
  ['consent_review', 'Wants a professional review offer'],
];

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const id = String(b.session_id || '');
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return res.status(400).json({ error: 'Missing purchase reference' });

  let s;
  try { s = await stripe('GET', `checkout/sessions/${id}`); } catch (e) { return res.status(403).json({ error: 'Purchase not found' }); }
  if (!isPaidWatchman(s)) return res.status(403).json({ error: 'Purchase not confirmed' });

  const { RESEND_API_KEY, NOTIFY_EMAIL, FROM_EMAIL } = process.env;
  if (!RESEND_API_KEY || !NOTIFY_EMAIL || !FROM_EMAIL) {
    console.error('onboarding: Resend env vars missing');
    return res.status(500).json({ error: 'Not configured' });
  }

  const d = {
    website: clip(b.website, 300), business_type: clip(b.business_type, 100), spend: clip(b.spend, 100),
    objective: clip(b.objective, 100), target: clip(b.target, 200), management: clip(b.management, 100),
    budget: clip(b.budget, 100), brand_terms: clip(b.brand_terms, 300), competitors: clip(b.competitors, 100),
    checks: list(b.checks).join(', '), frequency: clip(b.frequency, 100), delivery: clip(b.delivery, 200),
    accounts: clip(b.accounts, 50), notes: clip(b.notes, 2000),
    consent_marketing: b.consent_marketing ? 'Yes' : 'No', consent_review: b.consent_review ? 'Yes' : 'No',
  };
  const email = s.customer_details?.email || '';
  const name = s.customer_details?.name || '';
  const rows = [['Name', name], ['Email', email], ...FIELDS.map(([k, label]) => [label, d[k] || '(not answered)'])];

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: FROM_EMAIL,
      to: [NOTIFY_EMAIL],
      reply_to: email || undefined,
      subject: `Watchman onboarding: ${d.website || email || name}${s.livemode ? '' : ' (test)'}`,
      html: rows.map(([k, v]) => `<p><strong>${esc(k)}</strong><br>${esc(v).replace(/\n/g, '<br>')}</p>`).join('') + `<p style="color:#888">Session ${esc(s.id)}</p>`,
      text: rows.map(([k, v]) => `${k}\n${v}`).join('\n\n') + `\n\nSession ${s.id}`,
    }),
  });
  if (!r.ok) return res.status(502).json({ error: 'Could not send' });
  return res.status(200).json({ ok: true });
};
