// Customers & suppliers
window.Screens = window.Screens || {};
Screens.partners = (function () {
  const { esc, money, num, date, toast, modal, badgeStatus, kindLabel } = UI;

  let cache = { rows: [], kind: 'customer', q: '' };

  async function render(view, rest, ctx) {
    if (!ctx.can('partners')) { view.innerHTML = `<div class="empty">مالكش صلاحية</div>`; return; }
    cache.ctx = ctx;
    await load();
    paint(view, ctx);
  }

  async function load() {
    cache.rows = await API.select('acc_partners', { select: '*', order: 'name.asc' });
  }

  function paint(view, ctx) {
    const q = cache.q.toLowerCase();
    const rows = cache.rows.filter(r => r.kind === cache.kind && (!q || (r.name + ' ' + (r.phone || '')).toLowerCase().includes(q)));
    view.innerHTML = `
      <div class="tabs">
        <button data-k="customer" class="${cache.kind === 'customer' ? 'on' : ''}">العملاء</button>
        <button data-k="supplier" class="${cache.kind === 'supplier' ? 'on' : ''}">الموردون</button>
      </div>
      <div class="toolbar">
        <input id="sq" placeholder="ابحث بالاسم أو الموبايل…" value="${esc(cache.q)}" style="min-width:220px">
        <span class="small muted">${num(rows.length)}</span>
        <button class="btn primary" id="addBtn" style="margin-right:auto">+ ${cache.kind === 'customer' ? 'عميل' : 'مورد'} جديد</button>
      </div>
      <div class="table-wrap">
        <table class="t"><thead><tr><th>الاسم</th><th>الموبايل</th><th>المحافظة</th><th>العنوان</th><th>الرصيد</th><th></th></tr></thead>
        <tbody id="pbody">${rows.map(r => `<tr>
          <td><b>${esc(r.name)}</b>${r.active ? '' : '<div class="small muted">متوقف</div>'}</td>
          <td dir="ltr" class="num">${esc(r.phone || '—')}</td>
          <td>${esc(r.governorate || '—')}</td>
          <td class="small muted">${esc(r.address || '—')}</td>
          <td class="money" data-bal="${r.id}">…</td>
          <td class="actions">
            <button class="btn small" data-st="${r.id}">كشف حساب</button>
            <button class="btn small" data-ed="${r.id}">تعديل</button>
          </td></tr>`).join('') || UI.emptyRow(6, 'مفيش بيانات')}</tbody></table>
      </div>`;

    const $ = (s) => view.querySelector(s);
    view.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { cache.kind = b.dataset.k; paint(view, ctx); });
    $('#sq').oninput = (e) => { cache.q = e.target.value; clearTimeout(window.__sqT); window.__sqT = setTimeout(() => paint(view, ctx), 300); };
    $('#addBtn').onclick = () => form(null, ctx, view);
    view.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => form(cache.rows.find(r => r.id === b.dataset.ed), ctx, view));
    view.querySelectorAll('[data-st]').forEach(b => b.onclick = () => statement(b.dataset.st));

    // balances
    (async () => {
      try {
        const rec = await API.rpc('acc_receivables');
        const map = {};
        (rec.customers || []).forEach(c => map[c.id] = Number(c.balance));
        (rec.suppliers || []).forEach(s => map[s.id] = -Number(s.balance));
        view.querySelectorAll('[data-bal]').forEach(td => {
          const v = map[td.dataset.bal] || 0;
          td.innerHTML = v === 0 ? '<span class="muted">0</span>'
            : `<b style="color:${v > 0 ? '#b3261e' : '#1f6b62'}">${money(Math.abs(v))}</b><div class="small muted">${v > 0 ? 'مستحق عليه' : 'له عندنا'}</div>`;
        });
      } catch (e) { /* ignore */ }
    })();
  }

  function form(p, ctx, view) {
    const isNew = !p;
    p = p || { kind: cache.kind, active: true, opening_balance: 0 };
    modal({
      title: (isNew ? 'إضافة ' : 'تعديل ') + (p.kind === 'customer' ? 'عميل' : p.kind === 'supplier' ? 'مورد' : 'كوريير'),
      body: `<div class="form">
        <label>الاسم<input id="pName" value="${esc(p.name || '')}"></label>
        <div class="f2">
          <label>الموبايل<input id="pPhone" value="${esc(p.phone || '')}" dir="ltr"></label>
          <label>المحافظة<input id="pGov" value="${esc(p.governorate || '')}"></label>
        </div>
        <label>العنوان<input id="pAddr" value="${esc(p.address || '')}"></label>
        <div class="f2">
          <label>رصيد افتتاحي<input id="pOpen" value="${p.opening_balance || 0}" inputmode="decimal"></label>
          <label>تاريخ الرصيد<input type="date" id="pOpenDate" value="${p.opening_date || UI.today()}"></label>
        </div>
        <label>ملاحظات<input id="pNotes" value="${esc(p.notes || '')}"></label>
        <label class="inline-check"><input type="checkbox" id="pActive" ${p.active ? 'checked' : ''}> نشط</label>
      </div>`,
      actions: [
        { label: 'حفظ', cls: 'primary', onClick: async (sh) => {
            const name = sh.querySelector('#pName').value.trim();
            if (!name) { toast('اكتب الاسم', 'err'); return true; }
            const patch = {
              name, kind: p.kind,
              phone: sh.querySelector('#pPhone').value.trim() || null,
              governorate: sh.querySelector('#pGov').value.trim() || null,
              address: sh.querySelector('#pAddr').value.trim() || null,
              opening_balance: Number(sh.querySelector('#pOpen').value) || 0,
              opening_date: sh.querySelector('#pOpenDate').value,
              notes: sh.querySelector('#pNotes').value.trim() || null,
              active: sh.querySelector('#pActive').checked
            };
            try {
              if (isNew) await API.insert('acc_partners', patch);
              else await API.update('acc_partners', { id: 'eq.' + p.id }, patch);
              toast('تم الحفظ', 'ok');
              await load(); paint(view, ctx);
              return false;
            } catch (e) { toast(e.message, 'err'); return true; }
          } },
        { label: 'إلغاء', cls: 'ghost' }
      ]
    });
  }

  async function statement(id) {
    const d = await API.rpc('acc_partner_statement', { p_partner_id: id });
    const p = d.partner || {};
    const rows = [];
    (d.invoices || []).forEach(i => rows.push({ d: i.date, t: 'invoice', label: kindLabel(i.kind) + ' ' + i.number, dr: i.kind === 'purchase' ? 0 : Number(i.total), cr: i.kind === 'purchase' ? Number(i.total) : 0 }));
    (d.payments || []).forEach(x => rows.push({ d: x.date, t: 'payment', label: (x.direction === 'in' ? 'دفعة من العميل' : 'سداد للمورد') + (x.note ? ' · ' + x.note : ''), dr: x.direction === 'out' ? Number(x.amount) : 0, cr: x.direction === 'in' ? Number(x.amount) : 0 }));
    rows.sort((a, b) => (a.d > b.d ? 1 : -1));
    let bal = Number(p.opening_balance || 0);
    const body = `<div class="stack">
      <div class="notice ok">${esc(p.name)} · ${esc(p.phone || '')}<br>الرصيد الافتتاحي: ${money(p.opening_balance)}</div>
      <div class="table-wrap"><table class="t"><thead><tr><th>التاريخ</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead>
      <tbody>${rows.map(r => { bal += r.dr - r.cr; return `<tr><td class="num">${date(r.d)}</td><td>${esc(r.label)}</td>
        <td class="money">${r.dr ? money(r.dr) : '—'}</td><td class="money">${r.cr ? money(r.cr) : '—'}</td>
        <td class="money"><b>${money(bal)}</b></td></tr>`; }).join('') || UI.emptyRow(5, 'مفيش حركات')}
      </tbody></table></div>
    </div>`;
    modal({ title: 'كشف حساب', body, actions: [{ label: 'طباعة', onClick: () => {
      UI.printHTML(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">${UI.printStyles()}</head><body>
        <div class="d-head"><h1>كشف حساب — ${esc(p.name)}</h1><div class="m">${date(UI.today())}</div></div>
        <table><thead><tr><th>التاريخ</th><th>البيان</th><th>مدين</th><th>دائن</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td>${date(r.d)}</td><td>${esc(r.label)}</td><td>${r.dr ? num(r.dr) : ''}</td><td>${r.cr ? num(r.cr) : ''}</td></tr>`).join('')}
        </tbody></table><div class="sum"><div class="r total"><span>الرصيد</span><span>${num(bal)}</span></div></div>
      </body></html>`);
      return true;
    } }, { label: 'إغلاق', cls: 'ghost' }] });
  }

  return { render };
})();
