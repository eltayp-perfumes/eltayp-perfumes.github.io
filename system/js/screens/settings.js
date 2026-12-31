// Settings, users & permissions, audit log
window.Screens = window.Screens || {};
Screens.settings = (function () {
  const { esc, money, num, date, toast, modal } = UI;
  const PERMS = [
    ['sales', 'البيع والفواتير'], ['purchases', 'المشتريات'], ['products', 'المنتجات والمخزون'],
    ['partners', 'العملاء والموردون'], ['expenses', 'المصروفات'], ['reports', 'التقارير'], ['settings', 'الإعدادات']
  ];
  let st = { tab: 'general' };

  async function render(view, rest, ctx) {
    if (!ctx.can('settings')) { view.innerHTML = `<div class="empty">مالكش صلاحية الإعدادات</div>`; return; }
    st.ctx = ctx; st.view = view;
    view.innerHTML = `
      <div class="tabs">
        <button data-t="general" class="${st.tab === 'general' ? 'on' : ''}">بيانات الشركة</button>
        <button data-t="users" class="${st.tab === 'users' ? 'on' : ''}">المستخدمون والصلاحيات</button>
        <button data-t="alerts" class="${st.tab === 'alerts' ? 'on' : ''}">التنبيهات</button>
        <button data-t="audit" class="${st.tab === 'audit' ? 'on' : ''}">سجل التغييرات</button>
      </div>
      <div id="sbody"></div>`;
    view.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { st.tab = b.dataset.t; render(view, [], ctx); });
    const body = view.querySelector('#sbody');
    if (st.tab === 'general') return general(body, ctx);
    if (st.tab === 'users') return users(body, ctx);
    if (st.tab === 'alerts') return alerts(body, ctx);
    return audit(body);
  }

  async function general(body, ctx) {
    const s = (await API.select('acc_settings', { select: '*', id: 'eq.1' }))[0] || {};
    body.innerHTML = `<div class="card" style="max-width:720px">
      <div class="card-head"><h3>بيانات الشركة</h3><span class="sub">بتظهر على الفواتير والتقارير</span></div>
      <div class="form">
        <div class="f2">
          <label>اسم الشركة<input id="sName" value="${esc(s.company_name || '')}"></label>
          <label>العملة<input id="sCur" value="${esc(s.currency || 'ج.م')}"></label>
        </div>
        <div class="f2">
          <label>التليفون<input id="sPhone" value="${esc(s.company_phone || '')}" dir="ltr"></label>
          <label>السجل التجاري / الضريبي<input id="sTax" value="${esc(s.tax_id || '')}" dir="ltr"></label>
        </div>
        <label>العنوان<input id="sAddr" value="${esc(s.company_address || '')}"></label>
        <label>تذييل الفاتورة<input id="sFoot" value="${esc(s.invoice_footer || '')}"></label>
        <div class="f2">
          <label>النقدية الافتتاحية<input id="sCash" value="${s.opening_cash || 0}" inputmode="decimal"></label>
          <label>تاريخ الافتتاح<input type="date" id="sOpenDate" value="${s.opening_date || UI.today()}"></label>
        </div>
        <label class="inline-check"><input type="checkbox" id="sDemo" ${s.demo_mode ? 'checked' : ''}> النظام في وضع البيانات التجريبية (يظهر شريط تنبيه)</label>
        <button class="btn primary" id="saveS">حفظ</button>
      </div>
    </div>`;
    body.querySelector('#saveS').onclick = async () => {
      const patch = {
        company_name: body.querySelector('#sName').value.trim(),
        currency: body.querySelector('#sCur').value.trim() || 'ج.م',
        company_phone: body.querySelector('#sPhone').value.trim() || null,
        tax_id: body.querySelector('#sTax').value.trim() || null,
        company_address: body.querySelector('#sAddr').value.trim() || null,
        invoice_footer: body.querySelector('#sFoot').value.trim() || null,
        opening_cash: Number(body.querySelector('#sCash').value) || 0,
        opening_date: body.querySelector('#sOpenDate').value,
        demo_mode: body.querySelector('#sDemo').checked,
        updated_at: new Date().toISOString()
      };
      try {
        await API.update('acc_settings', { id: 'eq.1' }, patch);
        await APP.loadIdentity();
        document.getElementById('companyName').textContent = patch.company_name || 'الطيب';
        document.getElementById('demoBar').hidden = !patch.demo_mode;
        UI.setCurrency(patch.currency);
        toast('تم حفظ الإعدادات', 'ok');
      } catch (e) { toast(e.message, 'err'); }
    };
  }

  async function users(body, ctx) {
    const rows = await API.select('acc_users', { select: '*', order: 'created_at.asc' });
    body.innerHTML = `
      <div class="notice" style="margin-bottom:12px">
        المالك بيشوف كل حاجة. الموظف بيشوف بس الأقسام المعلّمة له. كل حركة بتتسجل باسم اللي عملها في «سجل التغييرات».
      </div>
      <div class="table-wrap"><table class="t"><thead><tr><th>الاسم</th><th>الدور</th><th>الصلاحيات</th><th>حالة</th><th></th></tr></thead>
      <tbody>${rows.map(u => `<tr>
        <td><b>${esc(u.full_name)}</b><div class="small muted" dir="ltr">${esc(u.user_id.slice(0, 8))}…</div></td>
        <td>${u.role === 'owner' ? '<span class="badge ok">مالك</span>' : '<span class="badge info">موظف</span>'}</td>
        <td class="small">${u.role === 'owner' ? 'كل الصلاحيات' :
          PERMS.filter(p => u.permissions && u.permissions[p[0]]).map(p => `<span class="badge mute">${esc(p[1])}</span>`).join(' ') || '—'}</td>
        <td>${u.active ? '<span class="badge ok">نشط</span>' : '<span class="badge bad">موقوف</span>'}</td>
        <td class="actions">${u.role === 'owner' ? '' : `<button class="btn small" data-perm="${u.user_id}">تعديل الصلاحيات</button>`}</td>
      </tr>`).join('')}</tbody></table></div>
      <p class="small muted" style="margin-top:10px">إضافة حساب موظف جديد بتتعمل من إدارة النظام (محتاجة صلاحية إنشاء حسابات) — الحسابات الحالية: ${rows.length}.</p>`;
    body.querySelectorAll('[data-perm]').forEach(b => b.onclick = () => {
      const u = rows.find(x => x.user_id === b.dataset.perm);
      const perms = u.permissions || {};
      modal({
        title: 'صلاحيات ' + u.full_name,
        body: `<div class="form">${PERMS.map(p => `<label class="inline-check">
            <input type="checkbox" data-p="${p[0]}" ${perms[p[0]] ? 'checked' : ''}> ${p[1]}</label>`).join('')}
          <label class="inline-check"><input type="checkbox" id="uActive" ${u.active ? 'checked' : ''}> الحساب نشط</label></div>`,
        actions: [
          { label: 'حفظ', cls: 'primary', onClick: async (sh) => {
              const np = {};
              sh.querySelectorAll('[data-p]').forEach(x => np[x.dataset.p] = x.checked);
              try {
                await API.update('acc_users', { user_id: 'eq.' + u.user_id }, { permissions: np, active: sh.querySelector('#uActive').checked });
                toast('تم تحديث الصلاحيات', 'ok');
                users(body, ctx);
                return false;
              } catch (e) { toast(e.message, 'err'); return true; }
            } },
          { label: 'إلغاء', cls: 'ghost' }
        ]
      });
    });
  }

  async function alerts(body, ctx) {
    const s = (await API.select('acc_settings', { select: '*', id: 'eq.1' }))[0] || {};
    const low = await API.select('acc_products', { select: 'name,stock_qty,reorder_level,unit', active: 'eq.true', order: 'stock_qty.asc' });
    const lowList = low.filter(p => Number(p.reorder_level) > 0 && Number(p.stock_qty) <= Number(p.reorder_level));
    body.innerHTML = `<div class="grid g2">
      <div class="card">
        <div class="card-head"><h3>التنبيهات</h3></div>
        <label class="inline-check"><input type="checkbox" id="aLow" ${s.low_stock_alert ? 'checked' : ''}> فعّل التنبيهات (صنف قرب يخلص + فلوس عند العملاء)</label>
        <p class="small muted" style="margin-top:8px">لما التبديل ده يشتغل، بيظهر إشعار في الجرس فوق لكل صنف وصل لحد الطلب، ولكل عميل عليه فلوس متأخرة.</p>
        <div class="f2" style="margin-top:12px">
          <label class="inline-check"><input type="checkbox" id="aMail" ${s.email_alerts ? 'checked' : ''} disabled> إرسال تنبيهات بالإيميل</label>
          <label>إيميل التنبيهات<input id="aEmail" value="${esc(s.alert_email || '')}" dir="ltr" disabled></label>
        </div>
        <p class="notice" style="margin-top:10px">الإيميل مش متفعّل: إرسال إيميل تلقائي محتاج خدمة إرسال خارجية (خطة مدفوعة أو خدمة مجانية منفصلة). التنبيهات داخل النظام شغالة بالكامل.</p>
        <button class="btn primary" id="saveA" style="margin-top:12px">حفظ</button>
      </div>
      <div class="card">
        <div class="card-head"><h3>منتجات تحت حد الطلب</h3><span class="badge warn">${num(lowList.length)}</span></div>
        ${lowList.length ? `<ul class="list-clean">${lowList.map(p => `<li><span>${esc(p.name)}</span>
          <span class="badge ${Number(p.stock_qty) <= 0 ? 'bad' : 'warn'}">${num(p.stock_qty)} ${esc(p.unit)}</span></li>`).join('')}</ul>`
          : '<div class="empty">مفيش منتجات تحت الحد</div>'}
        <button class="btn small" id="recheck" style="margin-top:10px">إعادة الفحص</button>
      </div>
    </div>`;
    body.querySelector('#saveA').onclick = async () => {
      try {
        await API.update('acc_settings', { id: 'eq.1' }, { low_stock_alert: body.querySelector('#aLow').checked });
        toast('تم الحفظ', 'ok');
      } catch (e) { toast(e.message, 'err'); }
    };
    body.querySelector('#recheck').onclick = async () => {
      const n = await API.rpc('acc_refresh_low_stock');
      await APP.loadAlerts();
      toast(n ? `تم إنشاء ${n} تنبيه` : 'مفيش تنبيهات جديدة', 'ok');
      alerts(body, ctx);
    };
  }

  async function audit(body) {
    const rows = await API.select('acc_audit', { select: '*', order: 'ts.desc', limit: 150 });
    const label = { insert: 'إضافة', update: 'تعديل', delete: 'حذف', create: 'إنشاء', void: 'إلغاء', payment: 'دفعة', collect: 'تحصيل', adjust: 'تسوية', ship: 'شحن', return: 'مرتجع' };
    body.innerHTML = `
      <p class="small muted" style="margin-bottom:10px">كل عملية في النظام بتتسجل باسم اللي عملها ووقتها. آخر ١٥٠ حركة.</p>
      <div class="table-wrap"><table class="t"><thead><tr><th>الوقت</th><th>المستخدم</th><th>العملية</th><th>على</th><th>تفاصيل</th></tr></thead>
      <tbody>${rows.map(r => `<tr>
        <td class="small num">${date(r.ts)} ${new Date(r.ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</td>
        <td>${esc(r.user_name || '—')}</td>
        <td><span class="badge mute">${esc(label[r.action] || r.action)}</span></td>
        <td class="small muted">${esc(r.entity || '')}</td>
        <td class="small muted" style="max-width:420px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(detailsText(r.details))}</td>
      </tr>`).join('') || UI.emptyRow(5, 'مفيش حركات')}</tbody></table></div>`;
  }

  function detailsText(d) {
    if (!d || typeof d !== 'object') return '';
    const keys = ['number', 'name', 'total', 'amount', 'qty', 'note', 'reason', 'category', 'role', 'full_name', 'permissions'];
    return keys.filter(k => d[k] !== undefined && d[k] !== null)
      .map(k => k + ': ' + (typeof d[k] === 'object' ? JSON.stringify(d[k]) : d[k])).join(' · ');
  }

  return { render };
})();
