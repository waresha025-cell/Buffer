/* Buffer Multi-Scheduler — vanilla dashboard.
 * Talks to the Fastify backend; sends the admin key on every API call. */

const LS_KEY = 'bms_admin_key';
const LS_BASE = 'bms_api_base';

const state = {
  key: localStorage.getItem(LS_KEY) || '',
  base: localStorage.getItem(LS_BASE) || '',
  channels: [],
};

/* ---------------- API ---------------- */
async function api(path, { method = 'GET', body } = {}, key = state.key) {
  const headers = { 'x-admin-key': key };
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(state.base + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let data = null;
  const text = await res.text();
  if (text) {
    try { data = JSON.parse(text); } catch { data = { error: text }; }
  }

  if (res.status === 401) {
    const err = new Error('Unauthorized — wrong admin key.');
    err.status = 401;
    throw err;
  }
  if (!res.ok) {
    const err = new Error((data && (data.error || data.message)) || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/* ---------------- Helpers ---------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function toLocalInput(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

let toastSeq = 0;
function toast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  const id = ++toastSeq;
  el.dataset.id = id;
  $('#toasts').appendChild(el);
  setTimeout(() => {
    const node = $(`#toasts .toast[data-id="${id}"]`);
    if (node) node.remove();
  }, 4000);
}

function setConn(ok) {
  const dot = $('#conn-status');
  dot.classList.toggle('ok', ok);
  dot.classList.toggle('bad', !ok);
  dot.title = ok ? 'connected' : 'disconnected';
}

/* ---------------- Auth ---------------- */
function showLogin(message) {
  $('#app').classList.add('hidden');
  $('#login').classList.remove('hidden');
  $('#login-base').value = state.base;
  $('#login-key').value = '';
  const errEl = $('#login-error');
  if (message) { errEl.textContent = message; errEl.classList.remove('hidden'); }
  else errEl.classList.add('hidden');
}

function enterApp() {
  $('#login').classList.add('hidden');
  $('#app').classList.remove('hidden');
  setConn(true);
  refreshAll();
}

function logout() {
  localStorage.removeItem(LS_KEY);
  state.key = '';
  setConn(false);
  showLogin();
}

async function attemptLogin(base, key) {
  // Validate by hitting a protected endpoint with the candidate key.
  state.base = base;
  await api('/accounts', {}, key); // throws on 401 / network error
  state.key = key;
  localStorage.setItem(LS_KEY, key);
  localStorage.setItem(LS_BASE, base);
}

/* ---------------- Accounts ---------------- */
async function loadAccounts() {
  const wrap = $('#accounts-table');
  wrap.innerHTML = '<p class="empty">Loading…</p>';
  try {
    const accounts = await api('/accounts');
    if (!accounts.length) { wrap.innerHTML = '<p class="empty">No accounts yet. Add one to get started.</p>'; return; }
    wrap.innerHTML = `
      <table>
        <thead><tr><th>ID</th><th>Label</th><th>Org ID</th><th>Status</th><th>Added</th><th></th></tr></thead>
        <tbody>
          ${accounts.map((a) => `
            <tr>
              <td>${a.id}</td>
              <td>${escapeHtml(a.label)}</td>
              <td><code>${escapeHtml(a.organizationId)}</code></td>
              <td><span class="badge ${escapeHtml(a.status)}">${escapeHtml(a.status)}</span></td>
              <td>${fmtDate(a.createdAt)}</td>
              <td><button class="btn ghost small" data-sync="${a.id}">Sync channels</button></td>
            </tr>`).join('')}
        </tbody>
      </table>`;
  } catch (e) {
    handleApiError(e);
    wrap.innerHTML = '<p class="empty">Could not load accounts.</p>';
  }
}

async function addAccount(form) {
  const payload = {
    label: form.label.value.trim(),
    organizationId: form.organizationId.value.trim(),
    accessToken: form.accessToken.value.trim(),
  };
  const btn = form.querySelector('button[type="submit"]');
  btn.disabled = true;
  try {
    await api('/accounts', { method: 'POST', body: payload });
    toast(`Account "${payload.label}" added.`, 'success');
    form.reset();
    loadAccounts();
  } catch (e) {
    handleApiError(e);
  } finally {
    btn.disabled = false;
  }
}

async function syncChannels(accountId, btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Syncing…'; }
  try {
    const channels = await api(`/channels/sync/${accountId}`, { method: 'POST' });
    toast(`Synced ${channels.length} channel(s).`, 'success');
    if (currentView === 'channels') loadChannels();
  } catch (e) {
    handleApiError(e);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Sync channels'; }
  }
}

/* ---------------- Channels ---------------- */
async function loadChannels() {
  const wrap = $('#channels-table');
  wrap.innerHTML = '<p class="empty">Loading…</p>';
  try {
    const channels = await api('/channels');
    state.channels = channels;
    populateChannelSelect();
    if (!channels.length) { wrap.innerHTML = '<p class="empty">No channels. Add an account, then click “Sync channels”.</p>'; return; }
    wrap.innerHTML = `
      <table>
        <thead><tr><th>Channel</th><th>Service</th><th>Account</th><th>Buffer ID</th></tr></thead>
        <tbody>
          ${channels.map((c) => `
            <tr>
              <td>${escapeHtml(c.displayName)}</td>
              <td><span class="badge service">${escapeHtml(c.service)}</span></td>
              <td>${escapeHtml(c.account?.label ?? '—')}</td>
              <td><code>${escapeHtml(c.bufferChanId)}</code></td>
            </tr>`).join('')}
        </tbody>
      </table>`;
  } catch (e) {
    handleApiError(e);
    wrap.innerHTML = '<p class="empty">Could not load channels.</p>';
  }
}

function populateChannelSelect() {
  const sel = $('#compose-channel');
  if (!state.channels.length) {
    sel.innerHTML = '<option value="" disabled selected>No channels — sync an account first</option>';
    return;
  }
  sel.innerHTML = state.channels.map((c) =>
    `<option value="${c.id}">${escapeHtml(c.service)} · ${escapeHtml(c.displayName)} — ${escapeHtml(c.account?.label ?? '')}</option>`
  ).join('');
}

/* ---------------- Compose ---------------- */
async function schedulePost(form) {
  const channelId = Number(form.channelId.value);
  const content = form.content.value.trim();
  const localDue = form.dueAt.value;
  if (!channelId) { toast('Pick a channel first.', 'error'); return; }
  if (!localDue) { toast('Pick a date & time.', 'error'); return; }

  const dueAt = new Date(localDue).toISOString();
  const btn = form.querySelector('button[type="submit"]');
  btn.disabled = true;
  try {
    const result = await api('/schedule', { method: 'POST', body: { channelId, content, dueAt } });
    if (result.ok) {
      toast('Post scheduled ✔', 'success');
      form.reset();
      $('#char-now').textContent = '0';
    } else {
      toast(`Buffer rejected it: ${result.error || 'unknown error'}`, 'error');
    }
  } catch (e) {
    handleApiError(e);
  } finally {
    btn.disabled = false;
  }
}

/* ---------------- Queue ---------------- */
async function loadQueue() {
  const wrap = $('#queue-table');
  wrap.innerHTML = '<p class="empty">Loading…</p>';
  try {
    const posts = await api('/queue');
    const filter = $('#queue-filter').value;
    const rows = filter ? posts.filter((p) => p.status === filter) : posts;
    if (!rows.length) { wrap.innerHTML = '<p class="empty">Nothing in the queue.</p>'; return; }
    wrap.innerHTML = `
      <table>
        <thead><tr><th>Due</th><th>Channel</th><th>Account</th><th>Content</th><th>Status</th></tr></thead>
        <tbody>
          ${rows.map((p) => `
            <tr>
              <td>${fmtDate(p.dueAt)}</td>
              <td>${escapeHtml(p.channel?.service ?? '')} · ${escapeHtml(p.channel?.displayName ?? '—')}</td>
              <td>${escapeHtml(p.channel?.account?.label ?? '—')}</td>
              <td class="cell-content">${escapeHtml(p.content)}${p.errorMessage ? `<br><span class="error-text">${escapeHtml(p.errorMessage)}</span>` : ''}</td>
              <td><span class="badge ${escapeHtml(p.status)}">${escapeHtml(p.status)}</span></td>
            </tr>`).join('')}
        </tbody>
      </table>`;
  } catch (e) {
    handleApiError(e);
    wrap.innerHTML = '<p class="empty">Could not load the queue.</p>';
  }
}

/* ---------------- Shared error handling ---------------- */
function handleApiError(e) {
  if (e.status === 401) {
    toast('Session expired — please sign in again.', 'error');
    logout();
    return;
  }
  if (e.message === 'Failed to fetch') {
    setConn(false);
    toast('Cannot reach the server. Check the API base URL.', 'error');
    return;
  }
  toast(e.message || 'Something went wrong.', 'error');
}

/* ---------------- View switching ---------------- */
let currentView = 'accounts';
function switchView(view) {
  currentView = view;
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === view));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${view}`));
  if (view === 'accounts') loadAccounts();
  if (view === 'channels') loadChannels();
  if (view === 'queue') loadQueue();
  if (view === 'compose' && !state.channels.length) loadChannels();
}

function refreshAll() {
  loadAccounts();
  loadChannels();
}

/* ---------------- Wire up events ---------------- */
function bindEvents() {
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const base = $('#login-base').value.trim().replace(/\/$/, '');
    const key = $('#login-key').value;
    const btn = $('#login-btn');
    btn.disabled = true; btn.textContent = 'Checking…';
    try {
      await attemptLogin(base, key);
      enterApp();
    } catch (err) {
      showLogin(err.status === 401 ? 'Wrong admin key.' : (err.message || 'Could not connect.'));
    } finally {
      btn.disabled = false; btn.textContent = 'Unlock';
    }
  });

  $('#logout-btn').addEventListener('click', logout);

  $$('.tab').forEach((t) => t.addEventListener('click', () => switchView(t.dataset.view)));

  // Event delegation for dynamically rendered buttons + refresh buttons.
  document.addEventListener('click', (e) => {
    const sync = e.target.closest('[data-sync]');
    if (sync) { syncChannels(Number(sync.dataset.sync), sync); return; }
    const refresh = e.target.closest('[data-refresh]');
    if (refresh) {
      const what = refresh.dataset.refresh;
      if (what === 'accounts') loadAccounts();
      if (what === 'channels') loadChannels();
      if (what === 'queue') loadQueue();
      return;
    }
    const quick = e.target.closest('[data-quick]');
    if (quick) {
      const mins = Number(quick.dataset.quick);
      $('#compose-due').value = toLocalInput(new Date(Date.now() + mins * 60000));
    }
  });

  $('#account-form').addEventListener('submit', (e) => { e.preventDefault(); addAccount(e.target); });
  $('#compose-form').addEventListener('submit', (e) => { e.preventDefault(); schedulePost(e.target); });
  $('#queue-filter').addEventListener('change', loadQueue);
  $('#compose-content').addEventListener('input', (e) => { $('#char-now').textContent = e.target.value.length; });
}

/* ---------------- Boot ---------------- */
async function boot() {
  bindEvents();
  // Default the compose time to one hour from now.
  $('#compose-due').value = toLocalInput(new Date(Date.now() + 60 * 60000));

  if (!state.key) { showLogin(); return; }
  try {
    await api('/accounts'); // validate stored key
    enterApp();
  } catch (e) {
    if (e.status === 401) showLogin('Saved key is invalid — please sign in.');
    else { showLogin(); toast('Could not reach the server.', 'error'); }
  }
}

boot();
