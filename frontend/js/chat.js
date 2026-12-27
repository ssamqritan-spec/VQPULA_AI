const $ = id => document.getElementById(id);
const API = '/api/v1';
let current = null, chats = [], busy = false;

async function api(path, options) {
  const r = await fetch(API + path, options);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || 'Request failed');
  return r;
}
const json = async (path, options) => (await api(path, options)).json();

function bubble(role, text) {
  const el = document.createElement('div');
  el.className = 'msg ' + role;
  el.textContent = text;
  $('log').append(el);
  el.scrollIntoView({ block: 'end' });
  return el;
}
function drawList() {
  const q = $('search').value.toLowerCase();
  $('list').replaceChildren(...chats.filter(c => c.title.toLowerCase().includes(q)).map(c => {
    const b = document.createElement('button');
    b.textContent = c.title;
    if (c.id === current) b.setAttribute('aria-current', 'true');
    b.onclick = () => open(c.id).catch(fail);
    return b;
  }));
}
async function refresh() { chats = await json('/conversations'); drawList(); }
async function open(id) {
  if (busy) return;
  const messages = id ? await json(`/conversations/${id}/messages`) : [];
  current = id;
  $('log').replaceChildren();
  messages.forEach(m => bubble(m.role, m.content));
  if (!$('log').children.length) bubble('assistant', 'Commander ready. What are we working on?');
  drawList();
}
$('form').onsubmit = async e => {
  e.preventDefault();
  const content = $('input').value.trim();
  if (!content || busy) return;
  busy = true; $('send').disabled = true; $('input').value = '';
  let out;
  try {
    if (!current) current = (await json('/conversations', { method: 'POST' })).id;
    bubble('user', content);
    out = bubble('assistant', 'Thinking…');
    const r = await api(`/conversations/${current}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content }) });
    const reader = r.body.getReader(), decoder = new TextDecoder();
    let text = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      out.textContent = text += decoder.decode(value, { stream: true });
      out.scrollIntoView({ block: 'end' });
    }
  } catch (err) {
    (out || bubble('assistant', '')).textContent = err.message;
    if (out) out.classList.add('error');
    $('input').value = content;
  }
  busy = false; $('send').disabled = false;
  await refresh().catch(() => {});
};
$('input').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('form').requestSubmit(); } };
const fail = err => { bubble('assistant', err.message).classList.add('error'); refresh().catch(() => {}); };
$('new').onclick = () => open(null).catch(fail);
$('search').oninput = drawList;
$('del').onclick = async () => {
  if (busy || !current || !confirm('Delete this chat permanently?')) return;
  try {
    await api(`/conversations/${current}`, { method: 'DELETE' });
    await refresh(); await open(chats[0]?.id || null);
  } catch (err) { fail(err); }
};
(async () => {
  try {
    const h = await json('/health');
    $('status').textContent = h.ollama ? `Ollama online, model ${h.model}` : 'Ollama offline';
    await refresh(); await open(chats[0]?.id || null);
  } catch { $('status').textContent = 'Backend offline. Start the server and reload.'; }
})();
