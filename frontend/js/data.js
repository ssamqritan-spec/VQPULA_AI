/* SAMPLE DATA for the local simulation. Replace with API responses when a backend exists. */
(() => {
  'use strict';
  const AX = window.AX;
  const t = m => new Date(Date.now() - m * 60000).toTimeString().slice(0, 5);
  const camp = (id, name, type, message, targets, interval, channels, progress, status) =>
    ({ id, name, type, message, targets, interval, channels, progress, status });
  AX.seed = () => ({
    version: 3,
    totals: { campaigns: 28, communities: 15700, posts: 62300, reach: 7800000 },
    activeId: 1,
    campaigns: [
      camp(1, 'Westlands Christmas Concert', 'Event promotion', 'Christmas is here! Come vibe!', 247, 1, 'Telegram, FB, WhatsApp', 72, 'running'),
      camp(2, 'Holiday Market Weekend', 'Retail', 'Gifts, food and music all weekend.', 96, 15, 'Telegram, Facebook', 41, 'running'),
      camp(3, 'Founders Meetup Q1', 'Community', 'Meet builders in your city.', 58, 30, 'Telegram', 18, 'paused'),
      camp(4, 'Kilimani Food Festival', 'Event promotion', 'Taste the city this January.', 132, 20, 'WhatsApp, Facebook', 5, 'scheduled'),
      camp(5, 'Youth Tech Bootcamp', 'Education', 'Applications are open.', 74, 60, 'Telegram', 100, 'completed')
    ],
    communities: [
      ['Nairobi Events Board', 'Telegram', 'Nairobi', 18400, 'Public', 94],
      ['Westlands Nightlife Guide', 'Facebook', 'Nairobi', 12750, 'Approval needed', 91],
      ['Kenya Live Music Fans', 'Facebook', 'Kenya', 30200, 'Public', 87],
      ['City Weekend Plans', 'WhatsApp', 'Nairobi', 940, 'Invite only', 83],
      ['East Africa Festivals', 'Telegram', 'East Africa', 22100, 'Public', 76],
      ['Lagos Culture Circle', 'Telegram', 'Lagos', 15300, 'Public', 58],
      ['London Africa Socials', 'Facebook', 'London', 8600, 'Approval needed', 52],
      ['Campus Buzz Kenya', 'Telegram', 'Kenya', 11900, 'Public', 79],
      ['Kampala Night Out', 'WhatsApp', 'Kampala', 720, 'Invite only', 49]
    ].map((c, i) => ({ id: i + 1, name: c[0], platform: c[1], region: c[2], members: c[3], access: c[4], relevance: c[5], status: 'new' })),
    schedule: [
      { id: 1, name: 'Concert post rotation', time: '18:00', repeat: 'Daily', enabled: true },
      { id: 2, name: 'Community discovery sweep', time: '07:30', repeat: 'Daily', enabled: true },
      { id: 3, name: 'Delivery report', time: '21:00', repeat: 'Daily', enabled: true },
      { id: 4, name: 'Weekend market reminder', time: '10:00', repeat: 'Saturday', enabled: false }
    ],
    deliveries: [
      ['Nairobi Events Board', 'Delivered'], ['Kenya Live Music Fans', 'Delivered'], ['City Weekend Plans', 'Queued'],
      ['East Africa Festivals', 'Delivered'], ['Westlands Nightlife Guide', 'Held: approval']
    ].map((d, i) => ({ time: t(i + 1), dest: d[0], status: d[1] })),
    history: [
      ['You', 'Find 30 groups in Nairobi for the concert'], ['Commander', 'Searching now...'], ['You', 'Set interval to 1 minute'],
      ['Commander', 'Interval updated.'], ['You', 'Show me results']
    ].map((h, i) => ({ who: h[0], text: h[1], time: t(i) })),
    feed: [
      ['Hunter', 'Sample discovery sweep loaded 9 communities', 'info'], ['Campaign Manager', 'Concert queue prepared', 'info'],
      ['Sentinel', '1 destination held until access is approved', 'warn'], ['Distributor', 'Simulated delivery started', 'ok']
    ].map((f, i) => ({ who: f[0], text: f[1], level: f[2], time: t(i + 2) })),
    settings: { motion: 'auto', tracking: true, voice: false, quality: 'high', sim: true }
  });
  const KEY = 'adx-universe-x';
  /* Stored data is untrusted: rebuild it in the exact shape and types of the sample data. */
  const clean = (v, like) => {
    if (Array.isArray(like)) {
      if (!Array.isArray(v)) throw new Error('bad list');
      return v.map(x => clean(x, like[0]));
    }
    if (like && typeof like === 'object') {
      if (!v || typeof v !== 'object') throw new Error('bad record');
      return Object.fromEntries(Object.keys(like).map(k => [k, clean(v[k], like[k])]));
    }
    if (typeof like === 'number') { if (!Number.isFinite(v)) throw new Error('bad number'); return v; }
    if (typeof like === 'boolean') return v === true;
    if (typeof v !== 'string') throw new Error('bad text');
    return v;
  };
  AX.load = () => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.version === 3) {
        const ok = clean(s, AX.seed());
        if (ok.campaigns.length) return ok;
      }
    } catch (e) { /* storage blocked or damaged: start from the sample data */ }
    return AX.seed();
  };
  AX.save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; } };
  AX.clearSaved = () => { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } };
})();
