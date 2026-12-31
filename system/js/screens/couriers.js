// Couriers & COD collection
window.Screens = window.Screens || {};
Screens.couriers = (function () {
  const { esc, money, num, date, toast, modal, badgeStatus } = UI;

  async function render(view, rest, ctx) {
    if (!ctx.can('sales')) { view.innerHTML = `<div class="empty">مالكش صلاحية</div>`; return; }
    if (rest && rest[0]) return detail(view, rest[0], ctx);

    const [couriers, rec] = await Promise.all([
      API.select('acc_partners', { select: '*', kind: 'eq.courier', order: 'name.asc' }),
      API.rpc('acc_receivables')
    ]);
    const map = {};
    (rec.couriers || []).forEach(c => map[c.id] = c);
    view.innerHTML = `
      <div class="notice" style="margin-bottom:14px">
        فلوس الكاش عند الاستلام بتتحصّل من الكورير بعد التسليم. الشاشة دي بتوريك المتوقع عند كل كورير، اللي اتحصّل فعلاً، والعمولة المخصومة.
      </div>
      <div class="grid g2">
        ${couriers.map(c => {
          const r = map[c.id] || { expected: 0, orders: 0 };
          return `<div class="card">
            <div class="card-head"><div><h3>${esc(c.name)}</h3><span class="sub">${esc(c.phone || '')}</span></div>
              <span class="badge ${Number(r.expected) > 0 ? 'warn' : 'ok'}">متوقع ${money(r.expected)}</span></div>
            <div class="row between small"><span>طلبات مفتوحة</span><b class="num">${num(r.orders)}</b></div>
            <div class="btn-row" style="margin-top:12px">
              <button class="btn primary small" data-collect="${c.id}">تحصيل</button>
              <a class="btn small" href="#courier/${c.id}">كشف الحساب</a>
            </div>
          </div>`;
        }).join('') || `<div class="empty">ضيف كورير من صفحة العملاء والموردين</div>`}
      </div>`;

    view.querySelectorAll('[data-collect]').forEach(b => b.onclick = () => collectForm(b.dataset.collect, view, ctx));
  }

  async function detail(view, id, ctx) {
    const d = await API.rpc('acc_courier_statement', { p_courier_id: id });
    const c = d.courier || {};
    const orders = (d.orders || []).filter(o => o.status !== 'void');
    const open = orders.filter(o => Number(o.total) - Number(o.paid) > 0.001);
    view.innerHTML = `
      <div class="row between" style="margin-bottom:12px">
        <a class="btn small" href="#couriers">→ كل الكورير</a>
        <button class="btn primary" id="collectBtn">تحصيل دفعة</button>
      </div>
      <div class="grid g4" style="margin-bottom:14px">
        <div class="card tight"><span class="small muted">متوقع</span><div class="num" style="font-weight:600">${money(d.expected)}</div></div>
        <div class="card tight"><span class="small muted">اتحصّل</span><div class="num" style="font-weight:600">${money(d.received)}</div></div>
        <div class="card tight"><span class="small muted">عمولات</span><div class="num" style="font-weight:600">${money(d.fees)}</div></div>
        <div class="card tight"><span class="small muted">المتبقي عند الكورير</span><div class="num" style="font-weight:600;color:#b3261e">${money(Number(d.expected) - Number(d.received))}</div></div>
      </div>
      <div class="card" style="margin-bottom:14px">
        <div class="card-head"><h3>الطلبات</h3><span class="small muted">${num(open.length)} طلب مفتوح</span></div>
        <div class="table-wrap"><table class="t"><thead><tr><th>الفاتورة</th><th>التاريخ</th><th>العميل</th><th>الإجمالي</th><th>المحصّل</th><th>التسليم</th></tr></thead>
        <tbody>${orders.map(o => `<tr>
          <td><a href="#invoice/${o.id}">${esc(o.number)}</a></td>
          <td class="num">${date(o.date)}</td>
          <td>${esc(o.customer || '—')}</td>
          <td class="money">${money(o.total)}</td>
          <td class="money">${money(o.paid)}</td>
          <td>${badgeStatus(o.delivery_status)}</td></tr>`).join('') || UI.emptyRow(6, 'مفيش طلبات')}</tbody></table></div>
      </div>
      <div class="card">
        <div class="card-head"><h3>التحصيلات</h3></div>
        <table class="t"><thead><tr><th>التاريخ</th><th>المبلغ</th><th>ملاحظة</th></tr></thead>
        <tbody>${(d.collections || []).map(p => `<tr><td class="num">${date(p.date)}</td><td class="money">${money(p.amount)}</td><td class="small muted">${esc(p.note || '')}</td></tr>`).join('') || UI.emptyRow(3, 'مفيش تحصيلات')}</tbody></table>
      </div>`;
    view.querySelector('#collectBtn').onclick = () => collectForm(id, view, ctx);
  }

  async function collectForm(courierId, view, ctx) {
    const d = await API.rpc('acc_courier_statement', { p_courier_id: courierId });
    const open = (d.orders || []).filter(o => o.status !== 'void' && Number(o.total) - Number(o.paid) > 0.001
      && ['pending', 'shipped', 'delivered'].includes(o.delivery_status));
    if (!open.length) { toast('مفيش طلبات مستحقة على الكورير ده', 'ok'); return; }
    const expected = open.reduce((s, o) => s + Number(o.total) - Number(o.paid), 0);
    modal({
      title: 'تحصيل من ' + (d.courier ? d.courier.name : 'الكورير'),
      body: `<div class="form">
        <div class="notice">المتوقع: <b>${money(expected)}</b> من ${open.length} طلب</div>
        <div class="table-wrap" style="max-height:260px"><table class="t"><thead><tr>
          <th><input type="checkbox" id="all" checked></th><th>الفاتورة</th><th>العميل</th><th>المتبقي</th></tr></thead>
          <tbody>${open.map(o => `<tr><td><input type="checkbox" class="pick" value="${o.id}" checked></td>
            <td>${esc(o.number)}</td><td>${esc(o.customer || '')}</td>
            <td class="money">${money(Number(o.total) - Number(o.paid))}</td></tr>`).join('')}</tbody></table></div>
        <div class="f2">
          <label>المبلغ المستلم<input id="cRecv" value="${expected}" inputmode="decimal"></label>
          <label>عمولة الكورير<input id="cFees" value="0" inputmode="decimal"></label>
        </div>
        <div class="f2">
          <label>التاريخ<input type="date" id="cDate" value="${UI.today()}"></label>
          <label>ملاحظة<input id="cNote"></label>
        </div>
        <p class="small muted">العمولة بتتسجل مصروف على الكورير، والمبلغ المستلم بيتوزع على الفواتير المختارة.</p>
      </div>`,
      actions: [
        { label: 'تأكيد التحصيل', cls: 'primary', onClick: async (sh) => {
            const ids = Array.from(sh.querySelectorAll('.pick:checked')).map(x => x.value);
            if (!ids.length) { toast('اختار فاتورة واحدة على الأقل', 'err'); return true; }
            try {
              const res = await API.rpc('acc_courier_collect', { p: {
                courier_id: courierId, invoice_ids: ids,
                received: Number(sh.querySelector('#cRecv').value) || 0,
                fees: Number(sh.querySelector('#cFees').value) || 0,
                pay_date: sh.querySelector('#cDate').value,
                note: sh.querySelector('#cNote').value || null
              } });
              toast(`تم التحصيل: ${money(res.received)} على ${res.invoices} فاتورة`, 'ok');
              if (Number(res.unapplied) > 0) toast('متبقي غير مخصص: ' + money(res.unapplied));
              Screens.couriers.render(view, [], ctx);
              return false;
            } catch (e) { toast(e.message, 'err'); return true; }
          } },
        { label: 'إلغاء', cls: 'ghost' }
      ],
      onMount: (sh) => {
        sh.querySelector('#all').onchange = (e) => sh.querySelectorAll('.pick').forEach(x => x.checked = e.target.checked);
      }
    });
  }

  return { render };
})();
