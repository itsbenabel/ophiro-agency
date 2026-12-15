// Free review call slots for the booking page.
const { configured, freeSlots } = require('./_gcal');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!configured()) return res.status(200).json({ configured: false, slots: [] });
  try {
    const { slots, tz } = await freeSlots();
    return res.status(200).json({ configured: true, slots, tz });
  } catch (e) {
    console.error('slots', e.message);
    return res.status(502).json({ configured: true, error: 'Could not load times', slots: [] });
  }
};
