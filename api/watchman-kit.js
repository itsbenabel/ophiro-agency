// Returns the Watchman agent instructions as a Markdown download, for verified paid purchases only.
// GET ?session_id=...            -> standard kit (defaults)
// POST { session_id, answers }    -> kit plus the buyer's settings message
// POST { session_id, answers, format: 'settings' } -> just the settings message, as JSON
const { stripe, isPaidWatchman } = require('./_stripe');
const { build, settingsMessage } = require('./_kit/build');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  let id, answers = {}, format = '';
  if (req.method === 'GET') {
    id = String(req.query.session_id || '');
  } else if (req.method === 'POST') {
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    id = String(b.session_id || '');
    answers = b.answers && typeof b.answers === 'object' ? b.answers : {};
    format = String(b.format || '');
  } else {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return res.status(400).json({ error: 'Missing purchase reference' });

  try {
    const s = await stripe('GET', `checkout/sessions/${id}`);
    if (!isPaidWatchman(s)) return res.status(403).json({ error: 'Purchase not confirmed' });
  } catch (e) {
    return res.status(403).json({ error: 'Purchase not found' });
  }

  if (format === 'settings') return res.status(200).json({ settings: settingsMessage(answers) });
  const { filename, markdown } = build(answers);
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(200).send(markdown);
};
