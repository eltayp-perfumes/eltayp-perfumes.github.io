// Invoices: list + document view + print
window.Screens = window.Screens || {};
Screens.invoices = (function () {
  const { esc, money, num, qty: qfmt, date, toast, modal, badgeStatus, kindLabel, methodLabel } = UI;

  const KINDS = [['', 'الكل'], ['sale', 'بيع'], ['purchase', 'شراء'], ['sale_return', 'مرتجع بيع']];
  const STATUS = [['', 'كل الحالات'], ['unpaid', 'غير مدفوعة'], ['partial', 'جزئي'], ['paid', 'مدفوعة'], ['void', 'ملغية']];

  async function render(view, rest, ctx) {
    if (rest && rest[0]) return renderDoc(view, rest[0], ctx);

    const f = Object.assign({ kind: '', status: '', from: UI.daysAgo(30), to: UI.today(), q: '' }, window.__invFilter || {});
    window.__invFilter = f;

    const params = {
      select: '*,partner:acc_partners!acc_invoices_partner_id_fkey(name,phone)',
      order: 'created_at.desc', limit: 200,
      invoice_date: 'gte.' + f.from,
      and: '(invoice_date.lte.' + f.to + ')'
    };
    if (f.kind) params.kind = 'eq.' + f.kind;
    if (f.status) params.status = 'eq.' + f.status;
    let rows = await API.select('acc_invoices', params);
    if (f.q) {
      const q = f.q.toLowerCase();
      rows = rows.filter(r => (r.number || '').toLowerCase().includes(q) || ((r.partner && r.partner.name) || '').toLowerCase().includes(q));
    }
    const totals = rows.reduce((a, r) => { if (r.status !== 'void') { a.total += Number(r.total); a.paid += Number(r.paid); } return a; }, { total: 0, paid: 0 });

    view.innerHTML = `
      <div class="toolbar">
        <input id="fq" placeholder="رقم الفاتورة أو اسم العميل" value="${esc(f.q)}" style="min-width:200px">
        <select id="fkind">${KINDS.map(k => `<option value="${k[0]}" ${f.kind === k[0] ? 'selected' : ''}>${k[1]}</option>`).join('')}</select>
        <select id="fstatus">${STATUS.map(k => `<option value="${k[0]}" ${f.status === k[0] ? 'selected' : ''}>${k[1]}</option>`).join('')}</select>
        <input type="date" id="ffrom" value="${f.from}"> <span class="muted small">إلى</span>
        <input type="date" id="fto" value="${f.to}">
        ${ctx.can('sales') ? `<button class="btn primary" id="newSale" style="margin-right:auto">+ بيع جديد</button>` : ''}
      </div>

      <div class="grid g3" style="margin-bottom:12px">
        <div class="card tight"><span class="small muted">عدد الفواتير</span><div class="num" style="font-size:1.2rem;font-weight:600">${num(rows.length)}</div></div>
        <div class="card tight"><span class="small muted">إجمالي القيمة</span><div class="num" style="font-size:1.2rem;font-weight:600">${money(totals.total)}</div></div>
        <div class="card tight"><span class="small muted">المحصّل</span><div class="num" style="font-size:1.2rem;font-weight:600">${money(totals.paid)}</div></div>
      </div>

      <div class="table-wrap">
        <table class="t">
          <thead><tr><th>الفاتورة</th><th>التاريخ</th><th>النوع</th><th>الطرف</th><th>الإجمالي</th><th>المدفوع</th><th>الحالة</th><th></th></tr></thead>
          <tbody>${rows.map(r => `<tr>
            <td><a href="#invoice/${r.id}"><b>${esc(r.number)}</b></a></td>
            <td class="num">${date(r.invoice_date)}</td>
            <td>${kindLabel(r.kind)}</td>
            <td>${esc((r.partner && r.partner.name) || '—')}</td>
            <td class="money">${money(r.total)}</td>
            <td class="money">${money(r.paid)}</td>
            <td>${badgeStatus(r.status)} ${r.delivery_status ? badgeStatus(r.delivery_status) : ''}</td>
            <td class="actions"><a class="btn small" href="#invoice/${r.id}">عرض</a></td>
          </tr>`).join('') || UI.emptyRow(8, 'مفيش فواتير في الفترة دي')}</tbody>
        </table>
      </div>`;

    const $ = (s) => view.querySelector(s);
    $('#fq').oninput = (e) => { f.q = e.target.value; clearTimeout(window.__invT); window.__invT = setTimeout(() => Screens.invoices.render(view, [], ctx), 350); };
    ['#fkind', '#fstatus', '#ffrom', '#fto'].forEach((sel, i) => {
      $(sel).onchange = (e) => {
        f[['kind', 'status', 'from', 'to'][i]] = e.target.value;
        Screens.invoices.render(view, [], ctx);
      };
    });
    if ($('#newSale')) $('#newSale').onclick = () => ctx.go('sell');
  }

  async function fetchDoc(id) {
    const inv = (await API.select('acc_invoices', { select: '*,partner:acc_partners!acc_invoices_partner_id_fkey(*),courier:acc_partners!acc_invoices_courier_id_fkey(name)', id: 'eq.' + id }))[0];
    if (!inv) throw new Error('الفاتورة مش موجودة');
    const items = await API.select('acc_invoice_items', { select: '*', invoice_id: 'eq.' + id });
    const payments = await API.select('acc_payments', { select: '*', invoice_id: 'eq.' + id, order: 'pay_date.asc' });
    const settings = (await API.select('acc_settings', { select: '*', id: 'eq.1' }))[0] || {};
    return { inv, items, payments, settings };
  }

  function docHTML(d, opts) {
    const { inv, items, settings } = d;
    const isSale = inv.kind === 'sale' || inv.kind === 'sale_return';
    const title = inv.kind === 'purchase' ? 'فاتورة مشتريات' : inv.kind === 'sale_return' ? 'مرتجع بيع' : 'فاتورة بيع';
    const logo = new URL('../logo.png', location.href).href;
    return `
      <div class="d-head">
        <div style="display:flex;gap:12px;align-items:center">
          <img src="${logo}" style="width:52px;height:52px;object-fit:contain" alt="">
          <div><h1>${esc(settings.company_name || 'الطيب')}</h1>
            <div style="font-size:11px;color:#6b7a83">${esc(settings.company_address || '')} ${settings.company_phone ? '· ' + esc(settings.company_phone) : ''}</div>
            ${settings.tax_id ? `<div style="font-size:11px;color:#6b7a83">س.ت / ض: ${esc(settings.tax_id)}</div>` : ''}
          </div>
        </div>
        <div class="m">
          <b>${title} · ${esc(inv.number)}</b><br>
          التاريخ: ${date(inv.invoice_date)}<br>
          ${inv.due_date ? 'الاستحقاق: ' + date(inv.due_date) + '<br>' : ''}
          ${inv.status === 'void' ? `<span class="stamp">ملغية</span>` : ''}
        </div>
      </div>
      <div class="d-parties">
        <div><span>${isSale ? 'العميل' : 'المورد'}</span><b>${esc((inv.partner && inv.partner.name) || 'بيع نقدي')}</b>
          ${inv.partner && inv.partner.phone ? `<div>${esc(inv.partner.phone)}</div>` : ''}
          ${inv.partner && inv.partner.address ? `<div>${esc(inv.partner.address)}</div>` : ''}
        </div>
        <div><span>الدفع</span><b>${esc(methodLabel(inv.payment_method))}</b>
          <div>الحالة: ${esc({ paid: 'مدفوعة', partial: 'مدفوعة جزئياً', unpaid: 'غير مدفوعة', void: 'ملغية' }[inv.status] || inv.status)}</div>
          ${inv.courier ? `<div>الكورير: ${esc(inv.courier.name)}</div>` : ''}
          ${inv.delivery_status ? `<div>التسليم: ${esc({ pending: 'بانتظار الشحن', shipped: 'خرج للشحن', delivered: 'تم التسليم', returned: 'مرتجع', cancelled: 'ملغي' }[inv.delivery_status] || inv.delivery_status)}</div>` : ''}
        </div>
      </div>
      <table>
        <thead><tr><th style="width:40px">#</th><th>الصنف</th><th style="width:60px">الكمية</th><th style="width:90px">السعر</th><th style="width:70px">خصم</th><th style="width:100px">الإجمالي</th></tr></thead>
        <tbody>${items.map((it, i) => `<tr>
          <td>${i + 1}</td>
          <td>${esc(it.description)}</td>
          <td>${qfmt(it.qty)}</td>
          <td>${num(it.unit_price)}</td>
          <td>${num(it.discount)}</td>
          <td><b>${num(it.line_total)}</b></td></tr>`).join('')}
        </tbody>
      </table>
      <div class="sum">
        <div class="r"><span>الإجمالي الفرعي</span><b>${num(inv.subtotal)} ${esc(settings.currency || '')}</b></div>
        ${Number(inv.discount) ? `<div class="r"><span>خصم</span><b>− ${num(inv.discount)}</b></div>` : ''}
        ${Number(inv.shipping) ? `<div class="r"><span>شحن</span><b>${num(inv.shipping)}</b></div>` : ''}
        <div class="r total"><span>الإجمالي</span><span>${num(inv.total)} ${esc(settings.currency || '')}</span></div>
        <div class="r"><span>المدفوع</span><b>${num(inv.paid)}</b></div>
        <div class="r"><span>المتبقي</span><b>${num(Number(inv.total) - Number(inv.paid))}</b></div>
      </div>
      ${inv.notes ? `<div style="margin-top:14px;font-size:12px"><b>ملاحظات:</b> ${esc(inv.notes)}</div>` : ''}
      <div class="foot">${esc(settings.invoice_footer || '')}</div>`;
  }

  function printInvoice(d) {
    UI.printHTML(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(d.inv.number)}</title>${UI.printStyles()}</head><body>${docHTML(d)}</body></html>`);
  }

  async function renderDoc(view, id, ctx) {
    view.innerHTML = `<div class="empty">جاري تحميل الفاتورة…</div>`;
    let d;
    try { d = await fetchDoc(id); } catch (e) { view.innerHTML = `<div class="notice">${esc(e.message)}</div>`; return; }
    const { inv, items, payments } = d;
    const canSales = ctx.can('sales');
    view.innerHTML = `
      <div class="row between" style="margin-bottom:12px">
        <a class="btn small" href="#invoices">→ كل الفواتير</a>
        <div class="btn-row">
          <button class="btn" id="printBtn">طباعة / حفظ PDF</button>
          ${canSales && inv.status !== 'void' && Number(inv.total) > Number(inv.paid) ? `<button class="btn primary" id="payBtn">تسجيل دفعة</button>` : ''}
          ${canSales && inv.kind === 'sale' && inv.status !== 'void' ? `<button class="btn" id="shipBtn">${inv.courier_id ? 'تغيير الكورير' : 'شحن مع كورير'}</button>` : ''}
          ${canSales && inv.kind === 'sale' && inv.status !== 'void' ? `<button class="btn" id="retBtn">مرتجع</button>` : ''}
          ${canSales && inv.status !== 'void' ? `<button class="btn danger" id="voidBtn">إلغاء الفاتورة</button>` : ''}
        </div>
      </div>
      <div class="doc">${docHTML(d)}</div>
      ${payments.length ? `<div class="card" style="max-width:860px;margin:14px auto">
        <div class="card-head"><h3>الدفعات</h3></div>
        <table class="t"><thead><tr><th>التاريخ</th><th>المبلغ</th><th>الطريقة</th><th>ملاحظة</th></tr></thead>
        <tbody>${payments.map(p => `<tr><td>${date(p.pay_date)}</td><td class="money">${money(p.amount)}</td><td>${methodLabel(p.method)}</td><td>${esc(p.note || '')}</td></tr>`).join('')}</tbody></table>
      </div>` : ''}
      ${Number(inv.profit) && inv.kind === 'sale' ? `<p class="center small muted" style="margin-top:12px">ربح الفاتورة: <b>${money(inv.profit)}</b> · تكلفة البضاعة: ${money(inv.cost_total)}</p>` : ''}
    `;

    const $ = (s) => view.querySelector(s);
    $('#printBtn').onclick = () => printInvoice(d);
    if ($('#payBtn')) $('#payBtn').onclick = () => payDialog(inv, () => renderDoc(view, id, ctx));
    if ($('#voidBtn')) $('#voidBtn').onclick = async () => {
      const ok = await UI.confirmBox('إلغاء الفاتورة', 'الإلغاء هيرجّع المخزون ويمسح دفعاتها. متأكد؟', 'إلغاء الفاتورة', true);
      if (!ok) return;
      try { await API.rpc('acc_void_invoice', { p_id: inv.id, p_reason: 'إلغاء يدوي' }); toast('تم إلغاء الفاتورة', 'ok'); renderDoc(view, id, ctx); }
      catch (e) { toast(e.message, 'err'); }
    };
    if ($('#shipBtn')) $('#shipBtn').onclick = async () => {
      const couriers = await API.select('acc_partners', { select: 'id,name', kind: 'eq.courier', active: 'eq.true' });
      if (!couriers.length) { toast('ضيف كورير من صفحة العملاء والموردين', 'err'); return; }
      modal({
        title: 'شحن مع كورير', body: `<label>الكورير<select id="cs">${couriers.map(c => `<option value="${c.id}" ${inv.courier_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>`,
        actions: [{ label: 'تأكيد', cls: 'primary', onClick: async (sh) => {
          await API.rpc('acc_ship_invoice', { p_invoice_id: inv.id, p_courier_id: sh.querySelector('#cs').value });
          toast('تم تسجيل الشحنة', 'ok'); renderDoc(view, id, ctx);
        } }, { label: 'إلغاء', cls: 'ghost' }]
      });
    };
    if ($('#retBtn')) $('#retBtn').onclick = async () => {
      const ok = await UI.confirmBox('مرتجع كامل', 'هيتم إنشاء فاتورة مرتجع بكل البنود ويرجع المخزون.', 'تأكيد المرتجع', true);
      if (!ok) return;
      try { const r = await API.rpc('acc_create_return', { p_invoice_id: inv.id, p_items: null, p_reason: 'مرتجع من العميل' }); toast('تم إنشاء مرتجع ' + r.number, 'ok'); renderDoc(view, id, ctx); }
      catch (e) { toast(e.message, 'err'); }
    };
  }

  function payDialog(inv, after) {
    const remaining = Number(inv.total) - Number(inv.paid);
    modal({
      title: 'تسجيل دفعة',
      body: `<div class="form">
        <div class="notice ok">المتبقي على الفاتورة: <b>${money(remaining)}</b></div>
        <label>المبلغ<input id="payAmt" value="${remaining}" inputmode="decimal"></label>
        <div class="f2">
          <label>الطريقة<select id="payMethod">
            <option value="cash">نقدي</option><option value="bank">تحويل</option>
            <option value="wallet">محفظة</option><option value="courier">تحصيل من كورير</option>
          </select></label>
          <label>التاريخ<input type="date" id="payDate" value="${UI.today()}"></label>
        </div>
        <label>ملاحظة<input id="payNote" placeholder="اختياري"></label>
      </div>`,
      actions: [
        { label: 'حفظ الدفعة', cls: 'primary', onClick: async (sh) => {
            const amount = Number(sh.querySelector('#payAmt').value);
            if (!amount || amount <= 0) { toast('اكتب مبلغ صحيح', 'err'); return true; }
            try {
              await API.rpc('acc_record_payment', { p: {
                invoice_id: inv.id, amount, direction: 'in',
                method: sh.querySelector('#payMethod').value,
                pay_date: sh.querySelector('#payDate').value,
                note: sh.querySelector('#payNote').value || null
              } });
              toast('تم تسجيل الدفعة', 'ok'); after();
              return false;
            } catch (e) { toast(e.message, 'err'); return true; }
          } },
        { label: 'إلغاء', cls: 'ghost' }
      ]
    });
  }

  return { render, printInvoice, fetchDoc, docHTML };
})();
