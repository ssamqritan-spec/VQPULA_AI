/* AD-X application: state, rendering, navigation, commands and the local simulation. */
(() => {
  'use strict';
  const AX = window.AX, { $, $$, esc, icon } = AX;
  let S = AX.load();
  const cache = new WeakMap();
  const set = (el, html) => { if (el && cache.get(el) !== html) { cache.set(el, html); el.innerHTML = html; } };
  const now = () => new Date().toTimeString().slice(0, 5);
  const num = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : n.toLocaleString('en-US');
  const active = () => S.campaigns.find(c => c.id === S.activeId) || S.campaigns[0];
  const persist = () => AX.save(S);

  let toastTimer;
  function notify(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
  }
  function feed(who, text, level = 'info') { S.feed.unshift({ who, text, level, time: now() }); S.feed.length = Math.min(S.feed.length, 60); }
  function chat(who, text) { S.history.unshift({ who, text, time: now() }); S.history.length = Math.min(S.history.length, 100); }

  /* ---------- Commander and operating mode ---------- */
  const commander = AX.Commander($('#stage'));
  const LABEL = { idle: 'Command', listening: 'Listening', thinking: 'Thinking', searching: 'Searching', analysing: 'Analysing', executing: 'Executing', speaking: 'Speaking', error: 'Warning' };
  let modeTimers = [];
  function setMode(m) {
    commander.setMode(m); AX.wheelMode = m;
    $('#topMode').textContent = LABEL[m];
    $('#modeLabel').textContent = m === 'idle' ? 'Idle' : LABEL[m];
    $('#modeDot').className = 'dot' + (m === 'error' ? ' bad busy' : m === 'idle' ? '' : ' warn busy');
    $('#voiceWave').classList.toggle('speaking', m === 'speaking' || m === 'listening');
    renderBots(); renderStages();
    if (AX.reduced) AX.renderOnce();
  }
  const later = (ms, fn) => modeTimers.push(setTimeout(fn, ms));
  let pending = '';
  const cancel = () => { modeTimers.forEach(clearTimeout); modeTimers = []; if (pending) { $('#response').textContent = pending; pending = ''; } if ('speechSynthesis' in window) speechSynthesis.cancel(); };
  const flash = (m, ms = 3500) => { cancel(); setMode(m); later(ms, () => setMode('idle')); };

  function speak(text, done) {
    if (!('speechSynthesis' in window)) return false;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.rate = .94; u.pitch = .6;
    u.onboundary = () => commander.kick();
    u.onend = u.onerror = done;
    speechSynthesis.speak(u); return true;
  }
  function say(text, voice = S.settings.voice) {
    const p = $('#response');
    pending = text;
    setMode('speaking');
    const finish = () => setMode('idle');
    const spoken = voice && speak(text, finish);
    if (AX.reduced) { p.textContent = text; if (!spoken) later(600, finish); return; }
    let i = 0;
    p.textContent = '';
    (function type() {
      p.textContent = text.slice(0, (i += 2)); commander.kick();
      if (i < text.length) later(28, type); else if (!spoken) later(700, finish);
    })();
  }

  /* ---------- Commands ---------- */
  function interpret(raw) {
    const order = AX.parseOrder(raw), a = active();
    if (!order) return null; // not an order: ask the AI
    const simple = (mode, run) => ({ mode, run });
    switch (order.name) {
      case 'interval': return simple('executing', () => {
        const v = Math.max(1, Math.min(1440, order.value));
        a.interval = v;
        return `Interval for ${a.name} set to ${v} minute${v > 1 ? 's' : ''}.`;
      });
      case 'stop': return simple('thinking', () => { askStop(a.id); return 'Stopping is permanent for this campaign. Confirm on screen.'; });
      case 'pause': return simple('executing', () => control(a.id, 'pause'));
      case 'resume': return simple('executing', () => control(a.id, 'resume'));
      case 'find': return simple('searching', () => {
        const asked = order.text.match(/ (?:in|near) (.+?)(?: for .*)?$/)?.[1];
        const region = [...new Set(S.communities.map(x => x.region))].find(r => asked?.startsWith(r.toLowerCase()));
        const hits = S.communities.filter(x => !asked || x.region === region).sort((x, y) => y.relevance - x.relevance);
        feed('Hunter', `Searched sample directory${asked ? ' for ' + asked : ''}: ${hits.length} matches`);
        if (!hits.length) return `The sample directory has nothing${asked ? ' in ' + asked : ''}. No live web search is connected.`;
        return `Hunter found ${hits.length} sample ${hits.length === 1 ? 'community' : 'communities'}${region ? ' in ' + region : ''}. Top match: ${hits[0].name}. No live web search is connected.`;
      });
      case 'analyse': return simple('analysing', () => `Sample results: ${num(S.totals.posts)} posts logged, estimated reach ${num(S.totals.reach)}, click-through 6.8 percent.`);
      default: return simple('analysing', () => `${a.name} is ${a.status} at ${Math.floor(a.progress)} percent. ${S.campaigns.filter(x => x.status === 'running').length} campaigns running in the simulation.`);
    }
  }
  let chatId = null, queue = Promise.resolve();
  async function send(content) {
    const post = (url, body) => fetch('/api/v1/conversations' + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    const newChat = async () => {
      const r = await post('');
      if (!r.ok) throw new Error();
      return (await r.json()).id;
    };
    chatId ||= await newChat();
    let r = await post(`/${chatId}/messages`, { content });
    if (r.status === 404) { chatId = await newChat(); r = await post(`/${chatId}/messages`, { content }); } // deleted in the chat page
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || '');
    return r.text();
  }
  // One question at a time, in order.
  const askVQPULA = content => (queue = queue.catch(() => {}).then(() => send(content)));
  function order(raw) {
    const text = raw.trim();
    cancel();
    if (!text) { flash('error', 1400); return notify('Enter an instruction for Commander first.'); }
    const job = interpret(text);
    chat('You', text); render();
    const step = AX.reduced ? 50 : 1;
    setMode('thinking');
    if (job) later(900 / step, () => setMode(job.mode));
    const done = reply => { chat('Commander', reply); persist(); render(); say(reply); };
    if (!job) return void askVQPULA(text).then(done, e => done(e.message || 'VQPULA is offline. Check the server and Ollama.'));
    // Run now: a later order must never cancel an accepted one.
    const reply = job.run();
    persist(); render();
    later(1600 / step, () => done(reply));
  }

  /* ---------- Campaign control ---------- */
  function control(id, action) {
    const c = S.campaigns.find(x => x.id === id);
    if (!c) return 'No such campaign.';
    if (c.status === 'stopped' || c.status === 'completed') { const m = `${c.name} is ${c.status}. Create a new campaign to continue.`; notify(m); return m; }
    c.status = action === 'pause' ? 'paused' : action === 'stop' ? 'stopped' : 'running';
    const msg = `${c.name} ${action === 'pause' ? 'paused' : action === 'stop' ? 'stopped' : 'running'} in the simulation.`;
    feed('Campaign Manager', msg, action === 'resume' ? 'ok' : 'warn'); persist(); render(); notify(msg);
    return msg;
  }
  function modal(html) { const m = $('#modal'); $('#modalBody').innerHTML = html; if (!m.open) m.showModal(); }
  const closeBtn = '<button class="btn" data-act="close">Close</button>';
  function askStop(id) {
    const c = S.campaigns.find(x => x.id === id);
    if (c.status === 'stopped' || c.status === 'completed') return notify(`Campaign is already ${c.status}.`);
    modal(`<h3>Stop ${esc(c.name)}?</h3><p>This campaign cannot be resumed afterwards.</p><div class="actions">${closeBtn}<button class="btn primary" data-act="confirm-stop" data-id="${id}">Stop campaign</button></div>`);
  }
  function details(id) {
    const c = S.campaigns.find(x => x.id === id);
    modal(`<h3>${esc(c.name)}</h3><ul><li>Type: ${esc(c.type)}</li><li>Message: ${esc(c.message)}</li><li>Channels: ${esc(c.channels)}</li><li>Interval: ${c.interval} min</li><li>Target groups: ${c.targets}</li><li>Status: ${c.status}, ${Math.floor(c.progress)}%</li></ul><div class="actions">${closeBtn}</div>`);
  }

  /* ---------- Rendering ---------- */
  const TAG = { running: 'good', completed: 'good', paused: 'warn', scheduled: 'warn', stopped: 'bad', Delivered: 'good', Queued: 'warn', 'Held: approval': 'bad', approved: 'good', shortlisted: 'warn', rejected: 'bad', new: '' };
  const tag = v => `<span class="tag ${TAG[v] || ''}">${esc(v)}</span>`;

  function bots() {
    const running = S.campaigns.filter(c => c.status === 'running').length, m = commander.mode;
    const state = (busy, idle = 'Ready') => busy ? 'Working' : idle;
    return [
      { id: 'commander', name: 'Commander', icon: 'crown', colour: 'var(--amber)', role: 'Task coordination and decisions', state: state(m !== 'idle', 'Active'), load: 100, pos: [50, 11] },
      { id: 'manager', name: 'Campaign Manager', icon: 'clipboard', colour: '#cfd6e6', role: 'Content, access and scheduling', state: state(running > 0), load: running ? 92 : 40, pos: [82, 36] },
      { id: 'sentinel', name: 'Sentinel', icon: 'shield', colour: 'var(--green)', role: 'Monitoring and reporting', state: state(m === 'analysing', 'Active'), load: m === 'analysing' ? 99 : 93, pos: [73, 87] },
      { id: 'distributor', name: 'Distributor', icon: 'send', colour: 'var(--red-soft)', role: 'Approved destination delivery', state: state(running > 0 && S.settings.sim, 'Idle'), load: running ? 87 : 12, pos: [27, 87] },
      { id: 'hunter', name: 'Hunter', icon: 'search', colour: 'var(--blue)', role: 'Web and community discovery', state: state(m === 'searching'), load: m === 'searching' ? 100 : 95, pos: [18, 36] }
    ];
  }
  const botDot = s => `<i class="dot ${s === 'Working' ? 'warn busy' : ''}"></i>`;
  function renderBots() {
    const list = bots();
    set($('#botWheel'), `<svg class="spokes" viewBox="0 0 100 100" preserveAspectRatio="none">${list.map(b => `<line class="${b.state === 'Working' ? 'on' : ''}" x1="50" y1="53" x2="${b.pos[0]}" y2="${b.pos[1]}"/>`).join('')}</svg>
      <div class="hub">${icon('logo')}</div>` + list.map(b => `<button class="node" style="left:${b.pos[0]}%;top:${b.pos[1]}%;--c:${b.colour}" data-go="bots" title="${b.name}: ${b.state}. ${b.role}">${icon(b.icon)}<b>${b.id === 'manager' ? 'Manager' : b.name}</b><span>${b.state} ${b.load}%</span></button>`).join(''));
    $('#activeBots').textContent = `${list.filter(b => b.state !== 'Idle' && b.state !== 'Ready').length} active`;
    set($('#workforce'), list.map(b => `<li>${botDot(b.state)}<div class="grow"><b>${b.name}</b><small>${b.role}</small></div><span class="tag ${b.state === 'Working' ? 'warn' : 'good'}">${b.state}</span></li>`).join(''));
    set($('#botCards'), list.map(b => `<article class="panel"><header class="panel-head">${icon(b.icon)}<h2>${b.name}</h2><div class="head-extra">${botDot(b.state)}${b.state}</div></header><p>${b.role}</p><div class="progress-row"><div class="bar"><i style="width:${b.load}%"></i></div><b>${b.load}%</b></div></article>`).join(''));
  }
  const STAGES = ['Research', 'Analyze', 'Optimize', 'Execute', 'Report'];
  const STAGE_OF = { searching: 0, analysing: 1, thinking: 2, executing: 3, speaking: 4 };
  function renderStages() {
    const on = STAGE_OF[commander.mode];
    $$('[data-stages]').forEach(el => set(el, STAGES.map((s, i) => `<li class="${on === i ? 'on' : ''}"><i></i>${s}</li>`).join('')));
  }
  const SPARK = [[9, 1, 'var(--blue)'], [23, 2, 'var(--blue)'], [57, 3, 'var(--green)'], [81, 4, 'var(--amber)']].map(([seed, , c]) => AX.spark(AX.series(18, seed, 10, 16, 6), c));
  function renderKpis() {
    const t = S.totals;
    set($('#kpis'), [['send', 'Total campaigns', String(t.campaigns), '+12%', 'var(--blue)'], ['users', 'Communities found', num(t.communities), '+20%', 'var(--blue)'],
      ['arrow', 'Posts sent', num(t.posts), '+33%', 'var(--green)'], ['target', 'Reach estimate', num(t.reach), '+48%', 'var(--amber)']]
      .map((k, i) => `<div class="kpi" style="--c:${k[4]}"><span class="kpi-ic">${icon(k[0])}</span><div><small>${k[1]}</small><strong>${k[2]}<em>↑${k[3]}</em></strong></div>${SPARK[i]}</div>`).join(''));
  }
  const CROWD = '<svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40V22l4-3 2-9 2 9 5 4 4-6 4 5 3-12 2 1-1 11 6 3 5-7 5 6 4-4 2-12 2 1v13l6 4 5-7 5 5 4-13 2 1-1 14 6-3 5 5 4-9 2 1v10l6-4 5 3 3-8 3 7 2 6v7z"/></svg>';
  function renderActive() {
    const c = active(), done = c.status === 'stopped' || c.status === 'completed';
    const tagEl = $('#campTag'); tagEl.textContent = c.status; tagEl.className = 'tag ' + TAG[c.status];
    const box = $('#activeCampaign');
    if (!box.firstElementChild) box.innerHTML = `<div class="camp"><div class="poster"><span>AD-X CAMPAIGN</span><b></b>${CROWD}</div>
      <div class="camp-info"><h3></h3><p></p><ul><li>${icon('clock')}<span data-f="int"></span></li><li>${icon('users')}<span data-f="tar"></span></li><li>${icon('globe')}<span data-f="cha"></span></li></ul>
      <div class="progress-row"><div class="bar"><i></i></div><b></b></div></div></div><div class="camp-actions"></div>`;
    $('.poster b', box).textContent = c.name; $('h3', box).textContent = c.name; $('p', box).textContent = c.message;
    $('[data-f=int]', box).textContent = `Interval: ${c.interval} min`;
    $('[data-f=tar]', box).textContent = `Target: ${c.targets} groups`;
    $('[data-f=cha]', box).textContent = `Platforms: ${c.channels}`;
    $('.bar i', box).style.width = c.progress + '%'; $('.progress-row b', box).textContent = Math.floor(c.progress) + '%';
    const paused = c.status !== 'running';
    set($('.camp-actions', box), `<button class="btn" data-act="${paused ? 'resume' : 'pause'}" data-id="${c.id}" ${done ? 'disabled' : ''}>${icon(paused ? 'play' : 'pause')}${paused ? 'Resume' : 'Pause'}</button>
      <button class="btn danger" data-act="stop" data-id="${c.id}" ${done ? 'disabled' : ''}>${icon('stop')}Stop</button><button class="btn" data-act="details" data-id="${c.id}">${icon('chart')}Details</button>`);
  }
  const chatRow = h => `<li class="${h.who === 'Commander' ? 'cmd' : ''}">${icon(h.who === 'Commander' ? 'bot' : 'chat')}<p title="${esc(h.text)}"><b>${esc(h.who)}:</b>${esc(h.text)}</p><time>${esc(h.time)}</time></li>`;
  const empty = t => `<li><span></span><p>${t}</p></li>`;
  function renderChat() {
    set($('#chatMini'), S.history.slice(0, 8).map(chatRow).join('') || empty('No messages yet. Give Commander an order.'));
    const q = $('#historySearch').value.toLowerCase();
    set($('#chatFull'), S.history.filter(h => (h.who + h.text).toLowerCase().includes(q)).map(chatRow).join('') || empty('No messages.'));
  }
  const table = (heads, rows) => `<table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${heads.length}">No results.</td></tr>`}</tbody></table>`;
  function renderCampaigns() {
    const row = (c, full) => { const done = c.status === 'stopped' || c.status === 'completed';
      return `<tr><td><b>${esc(c.name)}</b></td><td>${esc(c.channels)}</td><td>${c.targets}</td><td><span class="bar"><i style="width:${c.progress}%"></i></span>${Math.floor(c.progress)}%</td><td>${tag(c.status)}</td><td><div class="actions">
      <button class="btn small" data-act="select" data-id="${c.id}">${c.id === S.activeId ? 'Selected' : 'Select'}</button>${full ? `<button class="btn small" data-act="${c.status === 'running' ? 'pause' : 'resume'}" data-id="${c.id}" ${done ? 'disabled' : ''}>${c.status === 'running' ? 'Pause' : 'Run'}</button><button class="btn small danger" data-act="stop" data-id="${c.id}" ${done ? 'disabled' : ''}>Stop</button>` : ''}<button class="btn small" data-act="details" data-id="${c.id}">Details</button></div></td></tr>`; };
    const heads = ['Campaign', 'Channels', 'Groups', 'Progress', 'Status', 'Actions'];
    set($('#campaignMini'), table(heads, S.campaigns.slice(0, 5).map(c => row(c))));
    set($('#campaignFull'), table(heads, S.campaigns.map(c => row(c, true))));
  }
  function renderCommunities() {
    const heads = ['Community', 'Platform', 'Region', 'Members', 'Access', 'Fit', 'Status'];
    const cells = c => `<td><b>${esc(c.name)}</b></td><td>${esc(c.platform)}</td><td>${esc(c.region)}</td><td>${num(c.members)}</td><td>${esc(c.access)}</td><td><b>${esc(c.relevance)}%</b></td><td>${tag(c.status)}</td>`;
    set($('#discovery'), table(heads, [...S.communities].sort((a, b) => b.relevance - a.relevance).slice(0, 6).map(c => `<tr>${cells(c)}</tr>`)));
    const q = $('#communitySearch').value.toLowerCase(), p = $('#communityFilter').value;
    set($('#communityFull'), table([...heads, 'Actions'], S.communities.filter(c => (!p || c.platform === p) && (c.name + c.region + c.platform).toLowerCase().includes(q)).map(c =>
      `<tr>${cells(c)}<td><div class="actions">${['shortlisted', 'approved', 'rejected'].map(v => `<button class="btn small" data-act="community" data-id="${c.id}" data-v="${v}" ${c.status === v ? 'disabled' : ''}>${{ shortlisted: 'Shortlist', approved: 'Approve', rejected: 'Reject' }[v]}</button>`).join('')}</div></td></tr>`)));
    const by = key => Object.entries(S.communities.reduce((o, c) => ((o[c[key]] = (o[c[key]] || 0) + c.members), o), {})).sort((a, b) => b[1] - a[1]);
    const bars = (list, total) => list.map(([k, v]) => `<div class="hbar"><span>${esc(k)}</span><div class="bar"><i style="width:${v / list[0][1] * 100}%"></i></div><b>${total ? Math.round(v / total * 100) + '%' : num(v)}</b></div>`).join('');
    const total = S.communities.reduce((a, c) => a + c.members, 0);
    set($('#intel'), bars(by('region').slice(0, 5)) + `<p class="note">Sample members by region. Approved destinations: <b>${S.communities.filter(c => c.status === 'approved').length}</b> · Shortlisted: <b>${S.communities.filter(c => c.status === 'shortlisted').length}</b></p>`);
    set($('#channelShare'), bars(by('platform'), total));
  }
  function renderOps() {
    const feedRow = f => `<li><i class="dot ${f.level === 'warn' ? 'warn' : ''}"></i><div class="grow"><b>${esc(f.who)}</b><small>${esc(f.text)}</small></div><time>${esc(f.time)}</time></li>`;
    set($('#feed'), S.feed.slice(0, 7).map(feedRow).join(''));
    set($('#logFull'), S.feed.map(feedRow).join(''));
    $$('[data-botfeed]').forEach(el => set(el, S.feed.slice(0, 8).map(feedRow).join('')));
    set($('#campaignBars'), S.campaigns.map(c => `<div class="hbar wide"><span>${esc(c.name)}</span><div class="bar"><i style="width:${c.progress}%"></i></div><b>${Math.floor(c.progress)}%</b></div>`).join(''));
    const n = s => S.deliveries.filter(d => d.status === s).length;
    set($('#deliverySum'), [['Delivered', 'Delivered'], ['Queued', 'Queued'], ['Held', 'Held: approval']].map(([l, k]) => `<div><b>${n(k)}</b><small>${l}</small></div>`).join(''));
    set($('#deliveries'), S.deliveries.slice(0, 5).map(d => `<li><div class="grow"><b>${esc(d.dest)}</b><small>${esc(d.time)}</small></div>${tag(d.status)}</li>`).join(''));
    const sched = s => `<li><i class="dot ${s.enabled ? '' : 'warn'}"></i><div class="grow"><b>${esc(s.name)}</b><small>${esc(s.repeat)} at ${esc(s.time)}</small></div><button class="btn small" data-act="toggle" data-id="${s.id}" aria-pressed="${s.enabled}">${s.enabled ? 'On' : 'Off'}</button></li>`;
    set($('#scheduleMini'), S.schedule.slice(0, 5).map(sched).join(''));
    set($('#scheduleFull'), S.schedule.map(sched).join(''));
    $('#alertCount').textContent = S.feed.filter(f => f.level === 'warn').length || '';
  }
  let aiOnline = false;
  function renderStatus() {
    const net = navigator.onLine, store = persist(), gl = $('#stage').dataset.renderer;
    $('#netLabel').textContent = net ? 'Online' : 'Offline'; $('#netDot').className = 'dot' + (net ? '' : ' bad');
    const row = (l, v, k = '') => `<li><i class="dot ${k}"></i>${l}<b class="${k}">${v}</b></li>`;
    $$('[data-status]').forEach(el => set(el, row('Network', net ? 'Online' : 'Offline', net ? '' : 'bad') + row('Local storage', store ? 'Ready' : 'Blocked', store ? '' : 'warn') +
      row('3D graphics', gl === 'fallback' ? 'Fallback' : 'WebGL', gl === 'fallback' ? 'warn' : '') + row('AI engine', aiOnline ? 'Ollama' : 'Not linked', aiOnline ? '' : 'warn') + row('Platform APIs', 'Not linked', 'warn')));
    $('#renderLabel').textContent = gl === 'fallback' ? '2D fallback' : '2.5D core';
  }
  let period = '7';
  function renderCharts() {
    const n = { 7: 14, 30: 30, 90: 60 }[period];
    const values = { 7: [['CTR', '6.8%', '+1.2%'], ['Engagement', '742K', '+18%'], ['Conversions', '98K', '+24%']], 30: [['CTR', '6.1%', '+0.8%'], ['Engagement', '2.9M', '+14%'], ['Conversions', '371K', '+19%']], 90: [['CTR', '5.7%', '+0.5%'], ['Engagement', '8.4M', '+11%'], ['Conversions', '1.0M', '+15%']] }[period];
    $$('[data-chart]').forEach(el => AX.lineChart(el, [{ values: AX.series(n, +period * 13, 30, 50, 28), colour: '#ff2e3f', fill: true }, { values: AX.series(n, +period * 31, 12, 24, 12), colour: '#aab0c0' }], `Sample reach and engagement, ${period} days`));
    $$('[data-perf]').forEach(el => set(el, values.map(v => `<div><small>${v[0]}</small><b>${v[1]}</b><em>↑${v[2]}</em></div>`).join('')));
    $$('[data-period]').forEach(s => (s.value = period));
  }
  function render() { renderKpis(); renderActive(); renderBots(); renderChat(); renderCampaigns(); renderCommunities(); renderOps(); renderStatus(); }

  /* ---------- Navigation ---------- */
  function go(view, push = true) {
    if (!$(`[data-page="${view}"]`)) view = 'dashboard';
    $$('[data-page]').forEach(p => (p.hidden = p.dataset.page !== view));
    $$('.nav-item').forEach(b => { const on = b.dataset.view === view; b.classList.toggle('active', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
    drawer(false);
    if (push && location.hash !== '#' + view) history.pushState(null, '', '#' + view);
    window.scrollTo(0, 0);
    if (AX.reduced) AX.renderOnce();
  }
  function drawer(open) { $('#sidebar').classList.toggle('open', open); $('.menu-btn').setAttribute('aria-expanded', open); }
  window.addEventListener('popstate', () => go(location.hash.slice(1), false));
  window.addEventListener('hashchange', () => go(location.hash.slice(1), false));

  /* ---------- Events ---------- */
  const ACT = {
    menu: () => drawer(!$('#sidebar').classList.contains('open')),
    close: () => $('#modal').close(),
    pause: id => control(id, 'pause'), resume: id => control(id, 'resume'), stop: askStop, details,
    'confirm-stop': id => { $('#modal').close(); control(id, 'stop'); },
    select: id => { S.activeId = id; persist(); render(); notify(`${active().name} is now the active campaign.`); },
    community: (id, el) => { const c = S.communities.find(x => x.id === id); c.status = el.dataset.v; feed('Sentinel', `${c.name} marked ${c.status}`); persist(); render(); },
    toggle: id => { const s = S.schedule.find(x => x.id === id); s.enabled = !s.enabled; persist(); render(); notify(`${s.name} turned ${s.enabled ? 'on' : 'off'}. Simulation only.`); },
    alerts: () => { const w = S.feed.filter(f => f.level === 'warn').slice(0, 6); modal(`<h3>Notifications</h3><ul>${w.map(f => `<li><b>${esc(f.time)} ${esc(f.who)}:</b> ${esc(f.text)}</li>`).join('') || '<li>No new system alerts.</li>'}</ul><div class="actions">${closeBtn}</div>`); },
    speak: () => { cancel(); setMode('speaking'); if (!speak($('#response').textContent, () => setMode('idle'))) { notify('Speech synthesis is not available in this browser.'); flash('speaking', 2500); } else later(20000, () => setMode('idle')); },
    mic: () => {
      const R = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!R) { flash('error', 1400); return notify('Voice input is not supported here. Type your order instead.'); }
      const r = new R(); r.lang = 'en-US'; r.interimResults = false;
      r.onresult = e => { $('#commandInput').value = e.results[0][0].transcript; $('#commandInput').focus(); };
      r.onerror = () => notify('Voice input could not start. Check microphone permission.');
      r.onend = () => setMode('idle');
      try { r.start(); cancel(); setMode('listening'); notify('Listening for your order…'); } catch (e) { notify('Voice input is busy.'); }
    },
    export: () => {
      const blob = new Blob([S.history.map(h => `${h.time} ${h.who}: ${h.text}`).join('\n')], { type: 'text/plain' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'adx-chat-history.txt'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000); notify('Chat log exported.');
    },
    clear: () => { S.history = []; persist(); render(); notify('Local chat history cleared.'); },
    reset: () => { modal(`<h3>Reset sample data?</h3><p>Your local campaigns, history and settings will be replaced.</p><div class="actions">${closeBtn}<button class="btn primary" data-act="confirm-reset">Reset</button></div>`); },
    'confirm-reset': () => { AX.clearSaved(); S = AX.seed(); $('#modal').close(); applySettings(); render(); notify('Sample data restored.'); }
  };
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act],[data-go],[data-view],[data-mode-btn]');
    if (!el) { if ($('#sidebar').classList.contains('open') && !e.target.closest('#sidebar')) drawer(false); return; }
    if (el.dataset.view) return go(el.dataset.view);
    if (el.dataset.go) return go(el.dataset.go);
    if (el.dataset.modeBtn) return flash(el.dataset.modeBtn, 5000);
    const fn = ACT[el.dataset.act]; if (fn) fn(+el.dataset.id, el);
  });
  $('.brand').addEventListener('click', e => { e.preventDefault(); go('dashboard'); });
  $('#commandForm').addEventListener('submit', e => { e.preventDefault(); const i = $('#commandInput'); order(i.value); i.value = ''; });
  $('#commandInput').addEventListener('focus', () => { if (commander.mode === 'idle') setMode('listening'); });
  $('#commandInput').addEventListener('blur', () => { if (commander.mode === 'listening') setMode('idle'); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') drawer(false);
    if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); go('dashboard'); $('#commandInput').focus(); }
  });
  $('#campaignForm').addEventListener('submit', e => {
    e.preventDefault(); const f = new FormData(e.target);
    if (!f.get('name').trim() || !f.get('message').trim()) return notify('Name and message are required.');
    const id = Math.max(...S.campaigns.map(c => c.id)) + 1;
    S.campaigns.unshift({ id, name: f.get('name').trim(), message: f.get('message').trim(), type: 'Custom', channels: f.get('channels'), interval: +f.get('interval'), targets: +f.get('targets'), progress: 0, status: 'scheduled' });
    S.activeId = id; S.totals.campaigns++; feed('Campaign Manager', `Created ${f.get('name')}`, 'ok'); persist(); render(); e.target.reset(); notify('Campaign created in the local simulation.');
  });
  $('#scheduleForm').addEventListener('submit', e => {
    e.preventDefault(); const f = new FormData(e.target);
    if (!f.get('name').trim()) return notify('Enter a task name.');
    S.schedule.push({ id: Math.max(0, ...S.schedule.map(s => s.id)) + 1, name: f.get('name').trim(), time: f.get('time'), repeat: 'Daily', enabled: true });
    persist(); render(); e.target.reset(); notify('Task added. Nothing runs without a backend.');
  });
  $('#communitySearch').addEventListener('input', renderCommunities);
  $('#communityFilter').addEventListener('change', renderCommunities);
  $('#historySearch').addEventListener('input', renderChat);
  $$('[data-period]').forEach(s => s.addEventListener('change', () => { period = s.value; renderCharts(); flash('analysing', 1800); }));

  /* ---------- Settings ---------- */
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  function applySettings() {
    const s = S.settings;
    AX.setReduced(s.motion === 'reduced' || (s.motion === 'auto' && media.matches));
    AX.fps = s.quality === 'low' ? 24 : 40;
    commander.quality = s.quality; commander.setTracking(s.tracking);
    $('#embers').hidden = s.quality === 'low';
    $('#setMotion').value = s.motion; $('#setQuality').value = s.quality;
    $('#setTracking').checked = s.tracking; $('#setVoice').checked = s.voice; $('#setSim').checked = s.sim;
  }
  [['setMotion', 'motion'], ['setQuality', 'quality'], ['setTracking', 'tracking'], ['setVoice', 'voice'], ['setSim', 'sim']].forEach(([id, key]) =>
    $('#' + id).addEventListener('change', e => { S.settings[key] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; persist(); applySettings(); render(); }));
  media.addEventListener('change', applySettings);

  /* ---------- Depth hover ---------- */
  if (window.matchMedia('(hover:hover)').matches) {
    let tilted;
    document.addEventListener('pointermove', e => {
      const p = e.target.closest && e.target.closest('.panel');
      if (tilted && tilted !== p) { tilted.style.removeProperty('--rx'); tilted.style.removeProperty('--ry'); }
      tilted = p;
      if (!p || AX.reduced || p.querySelector('input,table,select')) return;
      const r = p.getBoundingClientRect();
      p.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 2.2 + 'deg');
      p.style.setProperty('--rx', (.5 - (e.clientY - r.top) / r.height) * 2.2 + 'deg');
    }, { passive: true });
  }

  /* ---------- Clock and simulation ---------- */
  function clock() {
    const d = new Date();
    $('#clock').textContent = d.toTimeString().slice(0, 8);
    $('#date').textContent = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }
  let ticks = 0;
  setInterval(() => {
    if (document.hidden) return;
    clock();
    if (++ticks % 4 || !S.settings.sim) return;
    const running = S.campaigns.filter(c => c.status === 'running');
    if (!running.length) return;
    running.forEach(c => {
      c.progress = Math.min(100, c.progress + .4);
      if (c.progress >= 100) { c.status = 'completed'; feed('Sentinel', `${c.name} completed`, 'ok'); }
    });
    if (!(ticks % 12)) {
      const d = S.communities[Math.floor(Math.random() * S.communities.length)];
      const status = d.access === 'Public' || d.status === 'approved' ? 'Delivered' : 'Held: approval';
      S.deliveries.unshift({ time: now(), dest: d.name, status }); S.deliveries.length = Math.min(S.deliveries.length, 30);
      if (status === 'Delivered') S.totals.posts++;
      feed('Distributor', `${status === 'Delivered' ? 'Simulated delivery to' : 'Held, access not approved:'} ${d.name}`, status === 'Delivered' ? 'ok' : 'warn');
    }
    persist(); renderKpis(); renderActive(); renderCampaigns(); renderOps();
  }, 1000);
  window.addEventListener('online', renderStatus); window.addEventListener('offline', renderStatus);

  /* ---------- Boot ---------- */
  $$('[data-map]').forEach(el => (el.innerHTML = AX.worldDots()));
  $$('[data-wheel]').forEach(AX.Wheel);
  AX.embers($('#embers'));
  commander.onfallback = () => renderStatus();
  $('#integrations').innerHTML = [['Telegram', 'send', 'Approved channel delivery', 'POST /api/deliveries'], ['Meta (Facebook)', 'users', 'Page publishing', 'POST /api/deliveries'], ['WhatsApp Business', 'chat', 'Opted-in messaging', 'POST /api/deliveries'], ['Analytics source', 'chart', 'Verified performance data', 'GET /api/metrics'], ['Live events', 'pulse', 'Bot status and progress', 'WS /api/events']]
    .map(i => `<article class="panel"><header class="panel-head">${icon(i[1])}<h2>${i[0]}</h2></header><p>${i[2]}<br><code>${i[3]}</code></p><span class="tag warn">Not connected · backend needed</span></article>`).join('');
  fetch('/api/v1/health').then(r => r.json()).then(h => { aiOnline = h.ollama === true; renderStatus(); }).catch(() => {});
  applySettings(); clock(); renderCharts(); setMode('idle'); render(); go(location.hash.slice(1) || 'dashboard', false); AX.start();
})();
