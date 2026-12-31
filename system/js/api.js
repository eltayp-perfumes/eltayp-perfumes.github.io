// ELTAYP accounting system — tiny Supabase client (auth + REST + RPC), no external libs
const API = (function () {
  const cfg = window.ACC_CONFIG;
  const SKEY = 'acc_session_v1';
  let session = null;
  let refreshing = null;
  try { session = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { session = null; }

  function saveSession(s) {
    session = s;
    if (s) localStorage.setItem(SKEY, JSON.stringify(s));
    else localStorage.removeItem(SKEY);
  }

  function errText(payload, status) {
    if (!payload) return 'خطأ ' + status;
    if (typeof payload === 'string') return payload;
    return payload.message || payload.error_description || payload.msg || payload.hint || payload.details || ('خطأ ' + status);
  }

  async function request(path, opts = {}) {
    const { method = 'GET', body = null, headers = {}, auth = true, retry = true, raw = false } = opts;
    const h = { apikey: cfg.anonKey, 'Content-Type': 'application/json', ...headers };
    if (auth && session && session.access_token) h.Authorization = 'Bearer ' + session.access_token;
    const res = await fetch(cfg.url + path, { method, headers: h, body: body === null ? undefined : JSON.stringify(body) });
    if (res.status === 401 && auth && retry && session && session.refresh_token) {
      const ok = await refresh();
      if (ok) return request(path, { ...opts, retry: false });
    }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!res.ok) {
      const err = new Error(errText(data, res.status));
      err.status = res.status;
      err.payload = data;
      throw err;
    }
    if (raw) return { data, headers: res.headers };
    return data;
  }

  async function refresh() {
    if (!session || !session.refresh_token) return false;
    if (refreshing) return refreshing;
    refreshing = (async () => {
      try {
        const data = await request('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', body: { refresh_token: session.refresh_token }, auth: false
        });
        saveSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token,
          expires_at: Date.now() + (data.expires_in || 3600) * 1000,
          user: data.user || session.user
        });
        return true;
      } catch (e) {
        saveSession(null);
        return false;
      } finally { refreshing = null; }
    })();
    return refreshing;
  }

  async function login(email, password) {
    const data = await request('/auth/v1/token?grant_type=password', {
      method: 'POST', body: { email, password }, auth: false
    });
    saveSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Date.now() + (data.expires_in || 3600) * 1000,
      user: data.user
    });
    return session;
  }

  async function logout() {
    try { await request('/auth/v1/logout', { method: 'POST' }); } catch (e) {}
    saveSession(null);
  }

  function qs(params) {
    const p = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v === undefined || v === null || v === '') return;
      p.set(k, v);
    });
    const s = p.toString();
    return s ? '?' + s : '';
  }

  return {
    get session() { return session; },
    get user() { return session && session.user; },
    login, logout, refresh,
    select(table, params) { return request('/rest/v1/' + table + qs(params)); },
    async selectCount(table, params) {
      const r = await request('/rest/v1/' + table + qs(params), { headers: { Prefer: 'count=exact', Range: '0-0' }, raw: true });
      const cr = r.headers.get('content-range') || '';
      const n = parseInt(cr.split('/')[1] || '0', 10);
      return { rows: r.data, count: n };
    },
    insert(table, rows, params) {
      return request('/rest/v1/' + table + qs(params || { select: '*' }), {
        method: 'POST', body: rows, headers: { Prefer: 'return=representation' }
      });
    },
    update(table, match, patch) {
      return request('/rest/v1/' + table + qs(match), {
        method: 'PATCH', body: patch, headers: { Prefer: 'return=representation' }
      });
    },
    remove(table, match) { return request('/rest/v1/' + table + qs(match), { method: 'DELETE' }); },
    rpc(fn, args) { return request('/rest/v1/rpc/' + fn, { method: 'POST', body: args || {} }); }
  };
})();
