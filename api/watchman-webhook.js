// Stripe webhook: on a paid Watchman checkout, emails the buyer their access link and notifies Ben.
// Stripe dashboard > Developers > Webhooks: endpoint https://ophiro.xyz/api/watchman-webhook,
// event checkout.session.completed. Put its signing secret in STRIPE_WEBHOOK_SECRET.
const crypto = require('crypto');
const { isPaidWatchman, siteOrigin } = require('./_stripe');
const gcal = require('./_gcal');

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function rawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// Stripe-Signature: t=timestamp,v1=hex[,v1=...]
function verify(payload, header, secret) {
  const sigs = [];
  let t;
  for (const p of String(header || '').split(',')) {
    const [k, v] = p.split('=');
    if (k === 't') t = v;
    if (k === 'v1') sigs.push(v);
  }
  if (!t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex');
  return sigs.some((s) => s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
}

async function send(payload) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}`);
}

// Review call: on payment, confirm the calendar booking (Google emails the invite with the Meet link) and tell Ben.
// On an expired checkout, release the hold. Needs checkout.session.expired added to the webhook's events.
async function reviewCall(event, s, res) {
  const { FROM_EMAIL, NOTIFY_EMAIL, RESEND_API_KEY } = process.env;
  try {
    if (event.type === 'checkout.session.expired') { if (gcal.configured()) await gcal.releaseHold(s.id); return res.status(200).json({ released: true }); }
    if (event.type !== 'checkout.session.completed' || s.payment_status !== 'paid') return res.status(200).json({ ignored: true });
    const email = s.customer_details?.email, name = s.metadata.name || s.customer_details?.name || '';
    let ok = false;
    if (gcal.configured()) { await gcal.confirmBooking({ sessionId: s.id, startIso: s.metadata.start, name, email, notes: s.metadata.notes }); ok = true; }
    const when = new Date(s.metadata.start).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'full', timeStyle: 'short' }) + ' UK time';
    if (RESEND_API_KEY && FROM_EMAIL && email) {
      await send({ from: FROM_EMAIL, to: [email], reply_to: NOTIFY_EMAIL || undefined, subject: 'Your Google Ads review call with Ben Abel',
        text: `Hi${name ? ' ' + name.split(' ')[0] : ''},\n\nYou're booked in for a 1-hour Google Ads review call with me, Ben Abel, on ${when}.\n\nA calendar invite with the Google Meet link is on its way from Google. If you use Watchman, send it "Prepare my review pack" before the call and reply to this email with what it gives you.\n\nNeed to move it? Just reply.\n\nBen Abel, Ophiro` });
    }
    if (RESEND_API_KEY && FROM_EMAIL && NOTIFY_EMAIL) {
      await send({ from: FROM_EMAIL, to: [NOTIFY_EMAIL], subject: `Review call booked: ${when}`,
        text: `Name: ${name}\nEmail: ${email}\nWhen: ${when}\nCalendar: ${ok ? 'booked' : 'NOT booked (Google not configured), add it manually'}\nNotes: ${s.metadata.notes || ''}\nSession: ${s.id}` });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('review webhook', e.message);
    return res.status(500).json({ error: 'Failed' }); // Stripe retries
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return res.status(500).json({ error: 'Not configured' });

  const buf = await rawBody(req);
  if (!verify(buf.toString('utf8'), req.headers['stripe-signature'], secret)) {
    return res.status(400).json({ error: 'Bad signature' });
  }

  const event = JSON.parse(buf.toString('utf8'));
  const s = event.data?.object;
  if (s?.metadata?.product === 'review_call') return reviewCall(event, s, res);
  if (event.type !== 'checkout.session.completed' || !isPaidWatchman(s)) return res.status(200).json({ ignored: true });

  const email = s.customer_details?.email;
  const name = s.customer_details?.name || '';
  const link = `${siteOrigin(req)}/watchman/thanks?session_id=${s.id}`;
  const amount = `${(s.amount_total / 100).toFixed(2)} ${String(s.currency).toUpperCase()}`;
  const { FROM_EMAIL, NOTIFY_EMAIL, RESEND_API_KEY } = process.env;

  try {
    if (RESEND_API_KEY && FROM_EMAIL && email) {
      await send({
        from: FROM_EMAIL,
        to: [email],
        reply_to: NOTIFY_EMAIL || undefined,
        subject: 'Your Watchman access',
        html: `<p>Hi${name ? ' ' + esc(name.split(' ')[0]) : ''},</p>
<p>Thanks for buying Watchman by Ophiro. Add Watchman to Grok Bot and get set up from your page here:</p>
<p><a href="${esc(link)}">${esc(link)}</a></p>
<p>Keep this email: the link is how you get back to your Watchman page.</p>
<p>Ben<br>Ophiro</p>`,
        text: `Thanks for buying Watchman by Ophiro.\n\nAdd Watchman to Grok Bot and get set up: ${link}\n\nKeep this email: the link is how you get back to your Watchman page.\n\nBen, Ophiro`,
      });
    }
    if (RESEND_API_KEY && FROM_EMAIL && NOTIFY_EMAIL) {
      await send({
        from: FROM_EMAIL,
        to: [NOTIFY_EMAIL],
        subject: `Watchman sale: ${amount}`,
        text: `New Watchman purchase\n\nEmail: ${email}\nName: ${name}\nAmount: ${amount}\nSession: ${s.id}\nMode: ${s.livemode ? 'live' : 'test'}`,
      });
    }
  } catch (e) {
    console.error('webhook email', e.message);
    return res.status(500).json({ error: 'Email failed' }); // Stripe retries
  }
  return res.status(200).json({ ok: true });
};
