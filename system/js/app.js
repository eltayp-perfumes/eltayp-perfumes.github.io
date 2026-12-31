// ELTAYP accounting system — shell, auth, router
window.Screens = window.Screens || {};

const APP = (function () {
  const { $, esc, toast } = UI;

  const state = {
    me: null,       // acc_users row of the signed-in user
    settings: null, // acc_settings row
    route: '',
    notifications: []
  };

  const ICONS = {
    dash: 'M3 13h8V3H3v10Zm10 8h8V11h-8v10ZM3 21h8v-6H3v6ZM13 9h8V3h-8v6Z',
    cart: 'M7 4h-2l-1 2H2v2h2l3.6 7.6-1.3 2.4A2 2 0 0 0 8 21h11v-2H8.4l1-2H17a2 2 0 0 0 1.8-1.1L22 8H6.4L5.4 6H7V4Zm2 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm9 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
    doc: 'M6 2h8l6 6v14H6V2Zm8 1.5V9h5.5L14 3.5Z',
    box: 'M12 2 3 6.5v11L12 22l9-4.5v-11L12 2Zm0 2.2 6.6 3.3L12 10.8 5.4 7.5 12 4.2Z',
    users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20c0-3.3 3.1-6 7-6s7 2.7 7 6H2Zm15 0c0-2.2-1-4.2-2.6-5.4 4 .2 7.6 2.6 7.6 5.4h-5Z',
    truck: 'M3 5h11v9H3V5Zm12 3h4l3 4v2h-2a2.5 2.5 0 0 1-5 0h-3V8h3Zm1.5 8.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM5.5 18a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z',
    cash: 'M2 6h20v12H2V6Zm10 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
    chart: 'M4 20h16v2H2V2h2v18Zm3-3V9h3v8H7Zm5 0V5h3v12h-3Zm5 0v-6h3v6h-3Z',
    gear: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm9 4a8.9 8.9 0 0 0-.1-1.3l2-1.5-2-3.4-2.3 1a9 9 0 0 0-2.2-1.3L16 3H8l-.4 2.5a9 9 0 0 0-2.2 1.3l-2.3-1-2 3.4 2 1.5A8.9 8.9 0 0 0 3 12c0 .4 0 .9.1 1.3l-2 1.5 2 3.4 2.3-1a9 9 0 0 0 2.2 1.3L8 21h8l.4-2.5a9 9 0 0 0 2.2-1.3l2.3 1 2-3.4-2-1.5c.1-.4.1-.9.1-1.3Z',
    list: 'M3 5h18v2H3V5Zm0 6h18v2H3v-2Zm0 6h12v2H3v-2Z'
  };
  const icon = (k) => `<svg viewBox="0 0 24 24"><path fill="currentColor" d="${ICONS[k] || ICONS.list}"/></svg>`;

  const NAV = [
    { key: 'dashboard', title: 'لوحة التحكم', icon: 'dash' },
    { key: 'sell', title: 'بيع جديد', icon: 'cart', perm: 'sales' },
    { key: 'invoices', title: 'الفواتير', icon: 'doc', perm: 'sales' },
    { key: 'purchases', title: 'المشتريات', icon: 'list', perm: 'purchases' },
    { key: 'products', title: 'المنتجات والمخزون', icon: 'box', perm: 'products' },
    { key: 'partners', title: 'العملاء والموردون', icon: 'users', perm: 'partners' },
    { key: 'couriers', title: 'الكورير والتحصيل', icon: 'truck', perm: 'sales' },
    { key: 'expenses', title: 'المصروفات', icon: 'cash', perm: 'expenses' },
    { key: 'reports', title: 'التقارير', icon: 'chart', perm: 'reports' },
    { key: 'settings', title: 'الإعدادات', icon: 'gear', perm: 'settings' }
  ];

  function can(perm) {
    if (!state.me) return false;
    if (state.me.role === 'owner') return true;
    if (!perm) return true;
    return !!(state.me.permissions && state.me.permissions[perm]);
  }

  function go(hash) {
    if (location.hash === '#' + hash) render();
    else location.hash = '#' + hash;
  }

  // ---------------- auth ----------------
  async function start() {
    UI.setCurrency('ج.م');
    if (!API.session) return showLogin();
    try {
      await loadIdentity();
      showApp();
    } catch (e) {
      API.logout();
      showLogin(e.message);
    }
  }

  async function loadIdentity() {
    const uid = API.user && API.user.id;
    if (!uid) throw new Error('مش مسجل دخول');
    const rows = await API.select('acc_users', { select: '*', user_id: 'eq.' + uid });
    if (!rows.length) throw new Error('الحساب ده مش متسجل في النظام. اطلب من المالك يضيفك.');
    if (!rows[0].active) throw new Error('الحساب متوقف');
    state.me = rows[0];
    const s = await API.select('acc_settings', { select: '*', id: 'eq.1' });
    state.settings = s[0] || {};
    UI.setCurrency(state.settings.currency || 'ج.م');
  }

  function showLogin(err) {
    $('#boot').hidden = true;
    $('#app').hidden = true;
    $('#login').hidden = false;
    $('#loginerr').textContent = err || '';
    const f = $('#loginform');
    if (f.dataset.wired) return;
    f.dataset.wired = '1';
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const btn = $('#loginbtn');
      btn.disabled = true; btn.textContent = 'جاري الدخول…';
      $('#loginerr').textContent = '';
      try {
        await API.login(f.email.value.trim(), f.password.value);
        await loadIdentity();
        $('#login').hidden = true;
        showApp();
      } catch (e) {
        $('#loginerr').textContent = e.status === 400 || e.status === 401
          ? 'الإيميل أو كلمة السر غلط' : (e.message || 'تعذر الدخول');
      } finally { btn.disabled = false; btn.textContent = 'دخول'; }
    });
  }

  function showApp() {
    $('#boot').hidden = true;
    $('#login').hidden = true;
    $('#app').hidden = false;
    $('#companyName').textContent = state.settings.company_name || 'الطيب';
    $('#demoBar').hidden = !state.settings.demo_mode;
    $('#whoami').innerHTML = `<b>${esc(state.me.full_name)}</b>${state.me.role === 'owner' ? 'مالك' : 'موظف'}`;
    renderNav();
    wireShell();
    if (!location.hash) location.hash = '#dashboard';
    render();
    API.rpc('acc_refresh_low_stock').then(loadAlerts).catch(() => {});
  }

  function renderNav() {
    const cur = (location.hash || '#dashboard').replace('#', '').split('/')[0];
    $('#nav').innerHTML = NAV.filter(n => can(n.perm)).map(n =>
      `<a href="#${n.key}" class="${cur === n.key ? 'on' : ''}">${icon(n.icon)}<span>${esc(n.title)}</span></a>`
    ).join('');
  }

  function wireShell() {
    if (window.__shellWired) return;
    window.__shellWired = 1;
    $('#logoutBtn').onclick = async () => {
      await API.logout();
      location.reload();
    };
    $('#menuBtn').onclick = () => {
      $('#side').classList.toggle('open');
      $('#drawerShade').hidden = !$('#side').classList.contains('open');
    };
    $('#drawerShade').onclick = () => {
      $('#side').classList.remove('open');
      $('#drawerShade').hidden = true;
    };
    $('#alertBtn').onclick = showAlerts;
    window.addEventListener('hashchange', render);
  }

  async function loadAlerts() {
    try {
      state.notifications = await API.select('acc_notifications',
        { select: '*', is_read: 'eq.false', order: 'ts.desc', limit: 30 });
      $('#alertDot').hidden = state.notifications.length === 0;
    } catch (e) { /* ignore */ }
  }

  function showAlerts() {
    const items = state.notifications;
    const body = items.length ? `<ul class="list-clean">${items.map(n =>
      `<li><div><b>${esc(n.title)}</b><div class="small muted">${esc(n.body || '')}</div>
        <div class="small muted">${UI.date(n.ts)}</div></div></li>`).join('')}</ul>`
      : `<div class="empty">مفيش تنبيهات جديدة</div>`;
    UI.modal({
      title: 'التنبيهات',
      body,
      actions: [
        { label: 'تحديث الفحص', onClick: async () => { await API.rpc('acc_refresh_low_stock'); await loadAlerts(); showAlerts(); return true; } },
        { label: 'تحديد الكل كمقروء', cls: 'primary', onClick: async () => {
            if (items.length) await API.update('acc_notifications', { is_read: 'eq.false' }, { is_read: true });
            await loadAlerts();
          } },
        { label: 'إغلاق', cls: 'ghost' }
      ]
    });
  }

  // ---------------- router ----------------
  async function render() {
    if (!state.me) return;
    const hash = (location.hash || '#dashboard').replace('#', '');
    const [key, ...rest] = hash.split('/');
    state.route = key;
    renderNav();
    $('#side').classList.remove('open');
    $('#drawerShade').hidden = true;
    const nav = NAV.find(n => n.key === key) || NAV[0];
    $('#pageTitle').textContent = key === 'invoice' ? 'فاتورة' : key === 'courier' ? 'كشف كورير' : nav.title;
    const view = $('#view');
    view.innerHTML = `<div class="empty">جاري التحميل…</div>`;
    const screen = Screens[key] || (key === 'invoice' ? Screens.invoices : key === 'courier' ? Screens.couriers : null);
    if (!screen) { view.innerHTML = `<div class="empty">الصفحة غير موجودة</div>`; return; }
    if (nav.perm && !can(nav.perm)) {
      view.innerHTML = `<div class="empty">مالكش صلاحية الوصول للصفحة دي</div>`;
      return;
    }
    try {
      await screen.render(view, rest, { can, state, go });
    } catch (e) {
      console.error(e);
      view.innerHTML = `<div class="notice">حصل خطأ في تحميل الصفحة: ${esc(e.message || e)}</div>`;
    }
  }

  return { start, state, can, go, render, loadIdentity, showLogin, loadAlerts };
})();

document.addEventListener('DOMContentLoaded', () => APP.start());
