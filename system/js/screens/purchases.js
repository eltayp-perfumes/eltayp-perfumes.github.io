// Purchases
window.Screens = window.Screens || {};
Screens.purchases = (function () {
  const { esc, money, num, date, toast, modal, badgeStatus, kindLabel } = UI;

  async function render(view, rest, ctx) {
    if (!ctx.can('purchases')) { view.innerHTML = `<div class="empty">مالكش صلاحية المشتريات</div>`; return; }
    const [rows, suppliers, products] = await Promise.all([
      API.select('acc_invoices', { select: '*,partner:acc_partners!acc_invoices_partner_id_fkey(name)', kind: 'eq.purchase', order: 'created_at.desc', limit: 100 }),
      API.select('acc_partners', { select: 'id,name', kind: 'eq.supplier', active: 'eq.true', order: 'name.asc' }),
      API.select('acc_products', { select: 'id,name,sku,cost_avg,stock_qty,unit', active: 'eq.true', order: 'name.asc' })
    ]);
    const total = rows.filter(r => r.status !== 'void').reduce((s, r) => s + Number(r.total), 0);
    const unpaid = rows.filter(r => r.status !== 'void').reduce((s, r) => s + (Number(r.total) - Number(r.paid)), 0);

    view.innerHTML = `
      <div class="row between" style="margin-bottom:14px">
        <div class="row">
          <div class="card tight"><span class="small muted">إجمالي المشتريات</span><div class="num" style="font-weight:600">${money(total)}</div></div>
          <div class="card tight"><span class="small muted">مستحق للموردين</span><div class="num" style="font-weight:600">${money(unpaid)}</div></div>
        </div>
        <button class="btn primary" id="newPurchase">+ فاتورة شراء</button>
      </div>

      <div class="table-wrap">
        <table class="t"><thead><tr><th>الفاتورة</th><th>التاريخ</th><th>المورد</th><th>الإجمالي</th><th>المدفوع</th><th>الحالة</th><th></th></tr></thead>
        <tbody>${rows.map(r => `<tr>
          <td><a href="#invoice/${r.id}"><b>${esc(r.number)}</b></a></td>
          <td class="num">${date(r.invoice_date)}</td>
          <td>${esc((r.partner && r.partner.name) || '—')}</td>
          <td class="money">${money(r.total)}</td>
          <td class="money">${money(r.paid)}</td>
          <td>${badgeStatus(r.status)}</td>
          <td class="actions"><a class="btn small" href="#invoice/${r.id}">عرض</a></td>
        </tr>`).join('') || UI.emptyRow(7, 'مفيش فواتير شراء بعد')}</tbody></table>
      </div>`;

    view.querySelector('#newPurchase').onclick = () => openForm(suppliers, products, view, ctx);
  }

  function openForm(suppliers, products, view, ctx) {
    let lines = [{ product_id: '', qty: 1, price: 0 }];
    const m = modal({
      title: 'فاتورة شراء جديدة',
      body: `<div class="form">
        <div class="f2">
          <label>المورد<select id="sup"><option value="">— اختار —</option>${suppliers.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label>
          <label>التاريخ<input type="date" id="pdate" value="${UI.today()}"></label>
        </div>
        <div id="lines" class="stack"></div>
        <button class="btn small" id="addLine" type="button">+ بند</button>
        <div class="f2">
          <label>خصم<input id="pdisc" value="0" inputmode="decimal"></label>
          <label>مدفوع الآن<input id="ppaid" value="0" inputmode="decimal"></label>
        </div>
        <label>ملاحظات<input id="pnotes"></label>
        <div class="notice" id="pTotal">الإجمالي: 0</div>
      </div>`,
      actions: [
        { label: 'حفظ الفاتورة', cls: 'primary', onClick: async (sh) => {
            const items = lines.filter(l => l.product_id && Number(l.qty) > 0)
              .map(l => ({ product_id: l.product_id, qty: Number(l.qty), price: Number(l.price) }));
            if (!items.length) { toast('ضيف بند واحد على الأقل', 'err'); return true; }
            try {
              const res = await API.rpc('acc_create_purchase', { p: {
                partner_id: sh.querySelector('#sup').value || null,
                invoice_date: sh.querySelector('#pdate').value,
                items,
                discount: Number(sh.querySelector('#pdisc').value) || 0,
                paid: Number(sh.querySelector('#ppaid').value) || 0,
                payment_method: Number(sh.querySelector('#ppaid').value) > 0 ? 'cash' : 'credit',
                notes: sh.querySelector('#pnotes').value || null
              } });
              toast('تم تسجيل فاتورة الشراء ' + res.number, 'ok');
              ctx.go('invoice/' + res.id);
              return false;
            } catch (e) { toast(e.message, 'err'); return true; }
          } },
        { label: 'إلغاء', cls: 'ghost' }
      ]
    });

    const sh = m.el;
    const linesHost = sh.querySelector('#lines');
    function paintLines() {
      linesHost.innerHTML = lines.map((l, i) => `<div class="row" style="gap:6px;align-items:flex-end">
        <label class="grow">الصنف<select data-p="${i}"><option value="">—</option>
          ${products.map(p => `<option value="${p.id}" ${l.product_id === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
        </select></label>
        <label style="width:90px">الكمية<input data-q="${i}" value="${l.qty}" inputmode="decimal"></label>
        <label style="width:100px">سعر الشراء<input data-pr="${i}" value="${l.price}" inputmode="decimal"></label>
        <button class="btn small" data-del="${i}" type="button">✕</button>
      </div>`).join('');
      linesHost.querySelectorAll('[data-p]').forEach(el => el.onchange = () => {
        const i = +el.dataset.p; lines[i].product_id = el.value;
        const p = products.find(x => x.id === el.value);
        if (p && !Number(lines[i].price)) lines[i].price = Number(p.cost_avg) || 0;
        paintLines();
      });
      linesHost.querySelectorAll('[data-q]').forEach(el => el.onchange = () => { lines[+el.dataset.q].qty = Number(el.value) || 0; paintTotal(); });
      linesHost.querySelectorAll('[data-pr]').forEach(el => el.onchange = () => { lines[+el.dataset.pr].price = Number(el.value) || 0; paintTotal(); });
      linesHost.querySelectorAll('[data-del]').forEach(el => el.onclick = () => { lines.splice(+el.dataset.del, 1); if (!lines.length) lines.push({ product_id: '', qty: 1, price: 0 }); paintLines(); });
      paintTotal();
    }
    function paintTotal() {
      const sub = lines.reduce((s, l) => s + Number(l.qty) * Number(l.price), 0);
      const disc = Number(sh.querySelector('#pdisc').value) || 0;
      sh.querySelector('#pTotal').textContent = 'الإجمالي: ' + money(sub - disc);
    }
    sh.querySelector('#addLine').onclick = () => { lines.push({ product_id: '', qty: 1, price: 0 }); paintLines(); };
    sh.querySelector('#pdisc').oninput = paintTotal;
    paintLines();
  }

  return { render };
})();
