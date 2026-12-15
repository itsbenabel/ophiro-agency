// Google Calendar helpers for the review call booking. Files starting with "_" are not routes.
// Env vars (Vercel):
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN  (OAuth for benabelads@gmail.com, calendar scope)
//   REVIEW_CALENDARS   calendars checked for busy times, comma separated (default: both of Ben's)
//   REVIEW_BOOK_ON     calendar the booking is written to (default: benabelads@gmail.com)
//   REVIEW_INVITE      extra attendee added to every booking (default: ben@ophiro.xyz)
//   REVIEW_TZ          timezone for working hours (default: Europe/London)
//   REVIEW_HOURS       working hours, e.g. "09:00-17:00" (default)
//   REVIEW_DAYS        days offered, 1=Mon..7=Sun, e.g. "1,2,3,4,5" (default)
//   REVIEW_NOTICE_HOURS  minimum notice (default 24), REVIEW_DAYS_AHEAD (default 21), REVIEW_BUFFER_MIN (default 15)

const env = (k, d) => (process.env[k] || d);
const CFG = () => ({
  calendars: env('REVIEW_CALENDARS', 'benabelads@gmail.com,ben@ophiro.xyz').split(',').map((s) => s.trim()).filter(Boolean),
  bookOn: env('REVIEW_BOOK_ON', 'benabelads@gmail.com'),
  invite: env('REVIEW_INVITE', 'ben@ophiro.xyz'),
  tz: env('REVIEW_TZ', 'Europe/London'),
  hours: env('REVIEW_HOURS', '09:00-17:00'),
  days: env('REVIEW_DAYS', '1,2,3,4,5').split(',').map(Number),
  notice: Number(env('REVIEW_NOTICE_HOURS', 24)),
  ahead: Number(env('REVIEW_DAYS_AHEAD', 21)),
  buffer: Number(env('REVIEW_BUFFER_MIN', 15)),
});
const SLOT_MIN = 60;
const HOLD_MIN = 35; // Stripe Checkout sessions expire after 30 minutes

const configured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_REFRESH_TOKEN);

async function token() {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error('Google token: ' + (d.error || r.status));
  return d.access_token;
}

async function gcal(method, path, body, query) {
  const t = await token();
  const qs = query ? '?' + new URLSearchParams(query) : '';
  const r = await fetch(`https://www.googleapis.com/calendar/v3/${path}${qs}`, {
    method,
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 204) return null;
  const d = await r.json();
  if (!r.ok) throw new Error('Google Calendar: ' + (d.error?.message || r.status));
  return d;
}

// Offset of a timezone from UTC at a given instant, in ms.
function tzOffset(ts, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ts;
}
// A wall-clock time in tz -> UTC ms.
function wallToUtc(y, m, d, hh, mm, tz) {
  const guess = Date.UTC(y, m, d, hh, mm);
  let ts = guess - tzOffset(guess, tz);
  ts = guess - tzOffset(ts, tz);
  return ts;
}

// Remove holds whose checkout has expired (in case Stripe's expiry event never arrived).
async function sweepHolds(c) {
  const now = Date.now();
  const list = await gcal('GET', `calendars/${encodeURIComponent(c.bookOn)}/events`, null, {
    privateExtendedProperty: 'review_hold=1', timeMin: new Date(now - 86400000).toISOString(), singleEvents: 'true', maxResults: '50',
  });
  for (const e of list.items || []) {
    const until = Number(e.extendedProperties?.private?.hold_until || 0);
    if (until && until < now) await gcal('DELETE', `calendars/${encodeURIComponent(c.bookOn)}/events/${e.id}`).catch(() => {});
  }
}

// Free 60-minute slots, as ISO strings (UTC).
async function freeSlots() {
  const c = CFG();
  await sweepHolds(c).catch((e) => console.error('sweep', e.message));
  const now = Date.now();
  const from = now + c.notice * 3600000;
  const to = now + c.ahead * 86400000;
  const fb = await gcal('POST', 'freeBusy', {
    timeMin: new Date(now).toISOString(), timeMax: new Date(to).toISOString(),
    items: c.calendars.map((id) => ({ id })),
  });
  const busy = [];
  for (const [id, v] of Object.entries(fb.calendars || {})) {
    if (v.errors?.length) console.error('freeBusy', id, JSON.stringify(v.errors));
    for (const b of v.busy || []) busy.push([Date.parse(b.start) - c.buffer * 60000, Date.parse(b.end) + c.buffer * 60000]);
  }
  const [h1, h2] = c.hours.split('-').map((s) => s.split(':').map(Number));
  const slots = [];
  const day0 = new Date(now);
  for (let i = 0; i <= c.ahead; i++) {
    const d = new Date(Date.UTC(day0.getUTCFullYear(), day0.getUTCMonth(), day0.getUTCDate() + i, 12));
    const local = new Intl.DateTimeFormat('en-GB', { timeZone: c.tz, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(d);
    const p = Object.fromEntries(local.map((x) => [x.type, x.value]));
    const dow = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1;
    if (!c.days.includes(dow)) continue;
    const y = +p.year, m = +p.month - 1, dd = +p.day;
    const end = wallToUtc(y, m, dd, h2[0], h2[1] || 0, c.tz);
    for (let s = wallToUtc(y, m, dd, h1[0], h1[1] || 0, c.tz); s + SLOT_MIN * 60000 <= end; s += SLOT_MIN * 60000) {
      const e = s + SLOT_MIN * 60000;
      if (s < from || s > to) continue;
      if (busy.some(([b1, b2]) => s < b2 && e > b1)) continue;
      const iso = new Date(s).toISOString();
      if (!slots.includes(iso)) slots.push(iso);
    }
  }
  return { slots: slots.sort(), tz: c.tz };
}

async function placeHold(startIso, sessionId) {
  const c = CFG();
  const s = Date.parse(startIso);
  return gcal('POST', `calendars/${encodeURIComponent(c.bookOn)}/events`, {
    summary: 'Hold: Google Ads review call (awaiting payment)',
    start: { dateTime: new Date(s).toISOString() }, end: { dateTime: new Date(s + SLOT_MIN * 60000).toISOString() },
    transparency: 'opaque',
    extendedProperties: { private: { review_hold: '1', hold_until: String(Date.now() + HOLD_MIN * 60000), session: sessionId } },
  });
}

async function findBySession(sessionId) {
  const c = CFG();
  const list = await gcal('GET', `calendars/${encodeURIComponent(c.bookOn)}/events`, null, {
    privateExtendedProperty: `session=${sessionId}`, timeMin: new Date(Date.now() - 2 * 86400000).toISOString(), singleEvents: 'true',
  });
  return (list.items || [])[0] || null;
}

// Turn the hold into the real booking with a Meet link, and invite the customer.
async function confirmBooking({ sessionId, startIso, name, email, notes }) {
  const c = CFG();
  const existing = await findBySession(sessionId);
  if (existing && existing.extendedProperties?.private?.review_hold !== '1') return existing; // already confirmed (webhook retry)
  const s = Date.parse(startIso);
  const body = {
    summary: `Google Ads review call: ${name || email}`,
    description: `Booked and paid through ophiro.xyz/watchman/review.\n\nName: ${name}\nEmail: ${email}\nStripe session: ${sessionId}\n\nWhat they want help with / review pack:\n${notes || '(none given)'}`,
    start: { dateTime: new Date(s).toISOString() }, end: { dateTime: new Date(s + SLOT_MIN * 60000).toISOString() },
    attendees: [{ email }, ...(c.invite ? [{ email: c.invite }] : [])],
    conferenceData: { createRequest: { requestId: sessionId.slice(-40), conferenceSolutionKey: { type: 'hangoutsMeet' } } },
    reminders: { useDefault: true },
    extendedProperties: { private: { review_booking: '1', review_hold: '0', session: sessionId } },
  };
  const path = existing
    ? `calendars/${encodeURIComponent(c.bookOn)}/events/${existing.id}`
    : `calendars/${encodeURIComponent(c.bookOn)}/events`;
  return gcal(existing ? 'PUT' : 'POST', path, body, { conferenceDataVersion: '1', sendUpdates: 'all' });
}

async function releaseHold(sessionId) {
  const c = CFG();
  const e = await findBySession(sessionId);
  if (e && e.extendedProperties?.private?.review_hold === '1') {
    await gcal('DELETE', `calendars/${encodeURIComponent(c.bookOn)}/events/${e.id}`);
  }
}

module.exports = { configured, freeSlots, placeHold, confirmBooking, releaseHold, findBySession, SLOT_MIN };
