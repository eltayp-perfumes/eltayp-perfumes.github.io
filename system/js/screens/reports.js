// Reports
window.Screens = window.Screens || {};
Screens.reports = (function () {
  const { esc, money, num, date, toast } = UI;

  const TABS = [
    ['pl', 'أرباح وخسائر'],
    ['daily', 'مبيعات يومية'],
    ['cashrecon', 'تحقيقات نقدية'],
    ['balance', 'الميزانية العمومية'],
    ['cash', 'التدفق النقدي'],
    ['trial', 'ميزان المراجعة'],
    ['gl', 'دفتر الأستاذ'],
    ['items', 'أرباح الأصناف'],
    ['recv', 'المستحقات']
  ];

  let st = { tab: 'pl', from: UI.monthStart(), to: UI.today(), account: '' };

  async function render(view, rest, ctx) {
    if (!ctx.can('reports')) { view.innerHTML = `<div class="empty">مالكش صلاحية التقارير</div>`; return; }
    st.ctx = ctx; st.view = view;
    view.innerHTML = `
      <div class="tabs">${TABS.map(t => `<button data-t="${t[0]}" class="${st.tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>
      <div class="toolbar">
        <input type="date" id="rfrom" value="${st.from}">
        <span class="muted small">إلى</span>
        <input type="date" id="rto" value="${st.to}">
        <button class="btn small" id="rmonth">هذا الشهر</button>
        <button class="btn small" id="ryear">هذه السنة</button>
        <button class="btn small" id="rprint" style="margin-right:auto">طباعة التقرير</button>
      </div>
      <div id="rbody"><div class="empty">جاري التحميل…</div></div>`;

    const $ = (s) => view.querySelector(s);
    view.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { st.tab = b.dataset.t; render(view, [], ctx); });
    $('#rfrom').onchange = (e) => { st.from = e.target.value; render(view, [], ctx); };
    $('#rto').onchange = (e) => { st.to = e.target.value; render(view, [], ctx); };
    $('#rmonth').onclick = () => { st.from = UI.monthStart(); st.to = UI.today(); render(view, [], ctx); };
    $('#ryear').onclick = () => { const y = new Date().getFullYear(); st.from = y + '-01-01'; st.to = UI.today(); render(view, [], ctx); };
    $('#rprint').onclick = () => printReport();
    await paintTab(view);
  }

  async function paintTab(view) {
    const body = view.querySelector('#rbody');
    try {
      if (st.tab === 'pl') return await pl(body);
      if (st.tab === 'daily') return await daily(body);
      if (st.tab === 'cashrecon') return await cashrecon(body);
      if (st.tab === 'balance') return await balance(body);
      if (st.tab === 'cash') return await cash(body);
      if (st.tab === 'trial') return await trial(body);
      if (st.tab === 'gl') return await gl(body);
      if (st.tab === 'items') return await items(body);
      if (st.tab === 'recv') return await recv(body);
    } catch (e) {
      body.innerHTML = `<div class="notice">${esc(e.message)}</div>`;
    }
  }

  let lastPrint = '';

  async function pl(body) {
    const d = await API.rpc('acc_report_pl', { p_from: st.from, p_to: st.to });
    const rows = [
      ['إيرادات المبيعات', Number(d.revenue)],
      ['إيراد الشحن', Number(d.shipping)]
    ];
    const exp = d.expenses || [];
    lastPrint = `قائمة الدخل من ${date(st.from)} إلى ${date(st.to)}`;
    body.innerHTML = `
      <div class="grid g4" style="margin-bottom:14px">
        <div class="card kpi"><span class="label">صافي الإيرادات</span><span class="value num">${money(Number(d.revenue) + Number(d.shipping))}</span></div>
        <div class="card kpi"><span class="label">تكلفة المبيعات</span><span class="value num">${money(d.cogs)}</span></div>
        <div class="card kpi"><span class="label">الربح الإجمالي</span><span class="value num">${money(d.gross)}</span></div>
        <div class="card kpi ${Number(d.net) >= 0 ? '' : 'bad'}"><span class="label">صافي الربح</span><span class="value num">${money(d.net)}</span></div>
      </div>
      <div class="card">
        <div class="card-head"><h3>قائمة الدخل</h3><span class="sub">${date(st.from)} — ${date(st.to)}</span></div>
        <table class="t"><tbody>
          ${rows.map(r => `<tr><td>${r[0]}</td><td class="money">${money(r[1])}</td></tr>`).join('')}
          <tr><td><b>إجمالي الإيرادات</b></td><td class="money"><b>${money(Number(d.revenue) + Number(d.shipping))}</b></td></tr>
          <tr><td>تكلفة المبيعات</td><td class="money">(${money(d.cogs)})</td></tr>
          <tr><td><b>الربح الإجمالي</b></td><td class="money"><b>${money(d.gross)}</b></td></tr>
          ${exp.map(e => `<tr><td class="muted">${esc(e.category)}</td><td class="money">(${money(e.amount)})</td></tr>`).join('')}
          <tr><td><b>إجمالي المصروفات</b></td><td class="money"><b>(${money(d.expenses_total)})</b></td></tr>
          <tr style="background:#faf9f5"><td><b>صافي الربح</b></td><td class="money"><b style="color:${Number(d.net) >= 0 ? '#1f6b62' : '#b3261e'}">${money(d.net)}</b></td></tr>
        </tbody></table>
      </div>`;
  }


  async function daily(body) {
    const rows = await API.rpc('acc_report_daily', { p_from: st.from, p_to: st.to });
    const t = rows.reduce((a, r) => ({ invoices: a.invoices + Number(r.invoices), qty: a.qty + Number(r.qty), sales: a.sales + Number(r.sales), cost: a.cost + Number(r.cost), profit: a.profit + Number(r.profit), collected: a.collected + Number(r.collected) }), { invoices: 0, qty: 0, sales: 0, cost: 0, profit: 0, collected: 0 });
    lastPrint = 'تقرير المبيعات اليومية';
    body.innerHTML = `
      <div class="grid g4" style="margin-bottom:14px">
        <div class="card kpi"><span class="label">عدد الفواتير</span><span class="value num">${num(t.invoices)}</span></div>
        <div class="card kpi"><span class="label">إجمالي المبيعات</span><span class="value num">${money(t.sales)}</span></div>
        <div class="card kpi"><span class="label">إجمالي الربح</span><span class="value num">${money(t.profit)}</span></div>
        <div class="card kpi info"><span class="label">المحصّل نقداً</span><span class="value num">${money(t.collected)}</span></div>
      </div>
      <div class="table-wrap"><table class="t"><thead><tr><th>اليوم</th><th>فواتير</th><th>قطع</th><th>المبيعات</th><th>التكلفة</th><th>الربح</th><th>محصّل</th></tr></thead>
      <tbody>${rows.filter(r => Number(r.invoices) || Number(r.collected)).map(r => `<tr>
        <td class="num">${date(r.sale_date)}</td><td class="num">${num(r.invoices)}</td><td class="num">${num(r.qty)}</td>
        <td class="money">${money(r.sales)}</td><td class="money">${money(r.cost)}</td>
        <td class="money"><b>${money(r.profit)}</b></td><td class="money">${money(r.collected)}</td></tr>`).join('') || UI.emptyRow(7, 'مفيش حركة في الفترة')}
      </tbody><tfoot><tr><td>الإجمالي</td><td class="num">${num(t.invoices)}</td><td class="num">${num(t.qty)}</td>
        <td class="money">${money(t.sales)}</td><td class="money">${money(t.cost)}</td><td class="money">${money(t.profit)}</td><td class="money">${money(t.collected)}</td></tr></tfoot></table></div>`;
  }

  async function cashrecon(body) {
    const d = await API.rpc('acc_report_cash_recon', { p_from: st.from, p_to: st.to });
    lastPrint = 'تحقيقات نقدية';
    const days = (d.days || []).filter(x => Number(x.cash_in) || Number(x.cash_out));
    let run = Number(d.opening);
    body.innerHTML = `
      <div class="grid g4" style="margin-bottom:14px">
        <div class="card kpi"><span class="label">رصيد أول الفترة</span><span class="value num">${money(d.opening)}</span></div>
        <div class="card kpi"><span class="label">داخل</span><span class="value num">${money(d.cash_in)}</span></div>
        <div class="card kpi warn"><span class="label">خارج</span><span class="value num">${money(d.cash_out)}</span></div>
        <div class="card kpi"><span class="label">المفروض في الخزنة</span><span class="value num">${money(d.expected)}</span></div>
      </div>
      <div class="grid g2" style="margin-bottom:14px">
        <div class="card"><div class="card-head"><h3>تحصيلات الكاش عند الاستلام</h3></div>
          <div class="row between"><span class="small">اتحصّل في الفترة</span><b class="num">${money(d.collected_cod)}</b></div>
          <div class="row between"><span class="small">لسه عند الكورير</span><b class="num">${money(d.due_cod)}</b></div>
          <p class="small muted" style="margin-top:8px">قارن الرقمين: اللي اتحصّل فعلاً مقابل اللي لسه مع الكورير.</p></div>
        <div class="card"><div class="card-head"><h3>مستحقات على العملاء (آجل)</h3></div>
          <div class="row between"><span class="small">فواتير آجلة غير محصّلة</span><b class="num">${money(d.due_customers)}</b></div>
          <p class="small muted" style="margin-top:8px">المصروفات في الفترة: ${money(d.expenses)}</p></div>
      </div>
      <div class="table-wrap"><table class="t"><thead><tr><th>اليوم</th><th>رصيد أول اليوم</th><th>داخل</th><th>خارج</th><th>رصيد آخر اليوم</th></tr></thead>
      <tbody>${days.map(x => { const open = run; run = run + Number(x.cash_in) - Number(x.cash_out);
        return `<tr><td class="num">${date(x.d)}</td><td class="money">${money(open)}</td>
          <td class="money">${money(x.cash_in)}</td><td class="money">${money(x.cash_out)}</td>
          <td class="money"><b>${money(run)}</b></td></tr>`; }).join('') || UI.emptyRow(5, 'مفيش حركة نقدية')}
      </tbody><tfoot><tr><td colspan="2">الإجمالي</td><td class="money">${money(d.cash_in)}</td><td class="money">${money(d.cash_out)}</td><td class="money">${money(d.expected)}</td></tr></tfoot></table></div>`;
  }

  async function balance(body) {
    const d = await API.rpc('acc_report_balance', { p_date: st.to });
    lastPrint = 'الميزانية العمومية حتى ' + date(st.to);
    const block = (title, arr, total) => `<div class="card">
      <div class="card-head"><h3>${title}</h3><b class="num">${money(total)}</b></div>
      <table class="t"><tbody>${(arr || []).map(x => `<tr><td>${esc(x.name)}</td><td class="money">${money(x.amount)}</td></tr>`).join('') || UI.emptyRow(2, '—')}</tbody></table></div>`;
    const diff = Number(d.assets_total) - Number(d.liabilities_total) - Number(d.equity_total);
    body.innerHTML = `
      <div class="grid g3">
        ${block('الأصول', d.assets, d.assets_total)}
        ${block('الالتزامات', d.liabilities, d.liabilities_total)}
        ${block('حقوق الملكية', d.equity, d.equity_total)}
      </div>
      <div class="notice ${Math.abs(diff) < 0.01 ? 'ok' : ''}" style="margin-top:14px">
        ${Math.abs(diff) < 0.01
          ? 'الميزانية متوازنة: الأصول = الالتزامات + حقوق الملكية ✔'
          : 'فرق في الميزانية: ' + money(diff) + ' — راجع القيود'}
      </div>
      <p class="small muted" style="margin-top:8px">صافي الربح التراكمي حتى ${date(st.to)}: <b>${money(d.net_profit_to_date)}</b></p>`;
  }

  async function cash(body) {
    const d = await API.rpc('acc_report_cashflow', { p_from: st.from, p_to: st.to });
    lastPrint = 'التدفق النقدي';
    const months = (d.months || []).map(m => ({ label: m.mon, value: Number(m.cash_in) }));
    body.innerHTML = `
      <div class="grid g3" style="margin-bottom:14px">
        <div class="card kpi"><span class="label">إجمالي الداخل</span><span class="value num">${money(d.in_total)}</span></div>
        <div class="card kpi warn"><span class="label">إجمالي الخارج</span><span class="value num">${money(d.out_total)}</span></div>
        <div class="card kpi"><span class="label">الصافي</span><span class="value num">${money(Number(d.in_total) - Number(d.out_total))}</span></div>
      </div>
      <div class="grid g2">
        <div class="card"><div class="card-head"><h3>الداخل حسب الطريقة</h3></div>
          ${UI.hbars((d.in || []).map(x => ({ label: UI.methodLabel(x.method), value: Number(x.amount), text: money(x.amount) })))}</div>
        <div class="card"><div class="card-head"><h3>الخارج حسب الطريقة</h3></div>
          ${UI.hbars((d.out || []).map(x => ({ label: x.method === 'expense' ? 'مصروفات' : UI.methodLabel(x.method), value: Number(x.amount), text: money(x.amount) })))}</div>
      </div>
      <div class="card" style="margin-top:14px"><div class="card-head"><h3>الداخل شهرياً</h3></div>${UI.areaChart(months, { height: 160 })}</div>`;
  }

  async function trial(body) {
    const rows = await API.rpc('acc_report_trial', { p_from: st.from, p_to: st.to });
    const dr = rows.reduce((s, r) => s + Number(r.debit), 0);
    const cr = rows.reduce((s, r) => s + Number(r.credit), 0);
    lastPrint = 'ميزان المراجعة';
    body.innerHTML = `
      <div class="table-wrap"><table class="t">
        <thead><tr><th>الحساب</th><th>الكود</th><th>مدين</th><th>دائن</th><th>الرصيد</th><th></th></tr></thead>
        <tbody>${rows.map(r => `<tr>
          <td>${esc(r.account_name)}</td><td class="small muted" dir="ltr">${esc(r.account_code)}</td>
          <td class="money">${money(r.debit)}</td><td class="money">${money(r.credit)}</td>
          <td class="money"><b>${money(Math.abs(Number(r.balance)))}</b> <span class="small muted">${Number(r.balance) >= 0 ? 'مدين' : 'دائن'}</span></td>
          <td class="actions"><button class="btn small" data-gl="${esc(r.account_code)}">دفتر</button></td></tr>`).join('') || UI.emptyRow(6, 'مفيش حركات')}
        </tbody>
        <tfoot><tr><td colspan="2">الإجمالي</td><td class="money">${money(dr)}</td><td class="money">${money(cr)}</td>
          <td colspan="2" class="${Math.abs(dr - cr) < 0.01 ? 'small muted' : 'small'}" style="color:${Math.abs(dr - cr) < 0.01 ? '#1f6b62' : '#b3261e'}">
          ${Math.abs(dr - cr) < 0.01 ? 'متوازن ✔' : 'غير متوازن: ' + money(dr - cr)}</td></tr></tfoot>
      </table></div>`;
    body.querySelectorAll('[data-gl]').forEach(b => b.onclick = () => { st.tab = 'gl'; st.account = b.dataset.gl; render(st.view, [], st.ctx); });
  }

  async function gl(body) {
    const accounts = await API.rpc('acc_report_trial', { p_from: st.from, p_to: st.to });
    if (!st.account && accounts.length) st.account = accounts[0].account_code;
    const rows = st.account ? await API.rpc('acc_report_gl', { p_account: st.account, p_from: st.from, p_to: st.to }) : [];
    lastPrint = 'دفتر الأستاذ';
    body.innerHTML = `
      <div class="toolbar"><select id="acct">${accounts.map(a =>
        `<option value="${esc(a.account_code)}" ${st.account === a.account_code ? 'selected' : ''}>${esc(a.account_name)} (${esc(a.account_code)})</option>`).join('')}</select></div>
      <div class="table-wrap"><table class="t"><thead><tr><th>التاريخ</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td class="num">${date(r.entry_date)}</td><td>${esc(r.memo || '')}</td>
        <td class="money">${Number(r.debit) ? money(r.debit) : '—'}</td>
        <td class="money">${Number(r.credit) ? money(r.credit) : '—'}</td>
        <td class="money"><b>${money(r.running)}</b></td></tr>`).join('') || UI.emptyRow(5, 'مفيش حركات على الحساب')}</tbody></table></div>`;
    body.querySelector('#acct').onchange = (e) => { st.account = e.target.value; gl(body); };
  }

  async function items(body) {
    const rows = await API.rpc('acc_report_items', { p_from: st.from, p_to: st.to, p_limit: 100 });
    lastPrint = 'أرباح الأصناف';
    body.innerHTML = `
      <div class="table-wrap"><table class="t"><thead><tr><th>الصنف</th><th>الكمية المبيعة</th><th>قيمة البيع</th><th>التكلفة</th><th>الربح</th><th>هامش</th></tr></thead>
      <tbody>${rows.map(r => {
        const margin = Number(r.sales) ? (Number(r.profit) / Number(r.sales) * 100) : 0;
        return `<tr><td>${esc(r.name)}</td><td class="num">${num(r.qty)}</td>
          <td class="money">${money(r.sales)}</td><td class="money">${money(r.cost)}</td>
          <td class="money"><b>${money(r.profit)}</b></td>
          <td class="money"><span class="badge ${margin >= 40 ? 'ok' : margin >= 20 ? 'warn' : 'bad'}">${margin.toFixed(0)}%</span></td></tr>`;
      }).join('') || UI.emptyRow(6, 'مفيش مبيعات في الفترة')}</tbody></table></div>`;
  }

  async function recv(body) {
    const d = await API.rpc('acc_receivables');
    lastPrint = 'المستحقات';
    body.innerHTML = `
      <div class="grid g2">
        <div class="card"><div class="card-head"><h3>مستحق على العملاء</h3>
          <b class="num">${money((d.customers || []).reduce((s, c) => s + Number(c.balance), 0))}</b></div>
          <table class="t"><thead><tr><th>العميل</th><th>المستحق</th><th>متأخر +٣٠ يوم</th><th>فواتير</th></tr></thead>
          <tbody>${(d.customers || []).map(c => `<tr><td>${esc(c.name)}</td><td class="money">${money(c.balance)}</td>
            <td class="money">${Number(c.over_30) ? `<span class="badge bad">${money(c.over_30)}</span>` : '—'}</td>
            <td class="num">${num(c.invoices)}</td></tr>`).join('') || UI.emptyRow(4, 'مفيش مستحقات')}</tbody></table>
        </div>
        <div class="card"><div class="card-head"><h3>فلوس عند الكورير</h3>
          <b class="num">${money((d.couriers || []).reduce((s, c) => s + Number(c.expected), 0))}</b></div>
          <table class="t"><thead><tr><th>الكورير</th><th>المتوقع</th><th>طلبات</th></tr></thead>
          <tbody>${(d.couriers || []).map(c => `<tr><td>${esc(c.name)}</td><td class="money">${money(c.expected)}</td><td class="num">${num(c.orders)}</td></tr>`).join() || UI.emptyRow(3, 'مفيش')}</tbody></table>
        </div>
      </div>
      <div class="grid g2" style="margin-top:14px">
        <div class="card"><div class="card-head"><h3>مستحق للموردين</h3>
          <b class="num">${money((d.suppliers || []).reduce((s, c) => s + Number(c.balance), 0))}</b></div>
          <table class="t"><thead><tr><th>المورد</th><th>المستحق</th><th>فواتير</th></tr></thead>
          <tbody>${(d.suppliers || []).map(c => `<tr><td>${esc(c.name)}</td><td class="money">${money(c.balance)}</td><td class="num">${num(c.invoices)}</td></tr>`).join('') || UI.emptyRow(3, 'مفيش')}</tbody></table>
        </div>
        <div class="card"><div class="card-head"><h3>فواتير متأخرة</h3></div>
          <table class="t"><thead><tr><th>الفاتورة</th><th>العميل</th><th>التاريخ</th><th>المتبقي</th></tr></thead>
          <tbody>${(d.overdue || []).map(o => `<tr><td><a href="#invoice/${o.id}">${esc(o.number)}</a></td>
            <td>${esc(o.partner || '')}</td><td class="num">${date(o.invoice_date)}</td>
            <td class="money">${money(o.due)}</td></tr>`).join('') || UI.emptyRow(4, 'مفيش متأخرات 👍')}</tbody></table>
        </div>
      </div>`;
  }

  function printReport() {
    const body = document.querySelector('#rbody');
    if (!body) return;
    UI.printHTML(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(lastPrint)}</title>
      ${UI.printStyles()}
      <style>.card{border:0;padding:0;box-shadow:none} .kpi .value{font-size:16px} .grid{display:block}
      .card-head{border-bottom:1px solid #e6e3da;margin-bottom:8px} .badge{border:1px solid #d6d2c6;padding:0 6px;border-radius:8px}</style>
      </head><body>
      <div class="d-head"><h1>${esc((APP.state.settings && APP.state.settings.company_name) || 'الطيب')}</h1>
        <div class="m"><b>${esc(lastPrint)}</b><br>${date(st.from)} — ${date(st.to)}</div></div>
      ${body.innerHTML}</body></html>`);
  }

  return { render };
})();
