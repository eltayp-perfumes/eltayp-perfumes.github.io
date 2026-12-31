// Dashboard — five-card shape: sales, profit, stock, expenses, receivables
window.Screens = window.Screens || {};
Screens.dashboard = (function () {
  const { esc, money, num, date, badgeStatus, kindLabel } = UI;

  function kpi(label, value, foot, cls, iconPath) {
    return `<div class="card kpi ${cls || ''}">
      <div class="chip"><svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="${iconPath}"/></svg></div>
      <span class="label">${esc(label)}</span>
      <span class="value num">${value}</span>
      ${foot ? `<span class="foot">${foot}</span>` : ''}
    </div>`;
  }

  async function render(view, rest, ctx) {
    const d = await API.rpc('acc_dashboard');
    const rec = await API.rpc('acc_receivables').catch(() => ({ customers: [], couriers: [], overdue: [] }));
    const series = (d.series || []).map(p => ({ label: date(p.d).slice(0, 5), value: Number(p.sales || 0) }));
    const profits = (d.series || []).map(p => ({ label: date(p.d).slice(0, 5), value: Number(p.profit || 0) }));
    const low = await API.select('acc_products', {
      select: 'id,name,stock_qty,reorder_level,unit', active: 'eq.true', order: 'stock_qty.asc', limit: 8
    }).catch(() => []);
    const lowFiltered = low.filter(p => Number(p.reorder_level) > 0 && Number(p.stock_qty) <= Number(p.reorder_level));
    const custDue = Number(d.receivable_customers), courDue = Number(d.receivable_couriers);

    view.innerHTML = `
      <div class="row between" style="margin-bottom:14px">
        <p class="muted small">أهلاً ${esc(ctx.state.me.full_name)} — النهاردة ${date(UI.today())}</p>
        <div class="btn-row">
          ${ctx.can('sales') ? `<button class="btn primary" id="qSell">+ بيع جديد</button>` : ''}
          ${ctx.can('purchases') ? `<button class="btn" id="qBuy">+ فاتورة شراء</button>` : ''}
          ${ctx.can('expenses') ? `<button class="btn" id="qExp">+ مصروف</button>` : ''}
        </div>
      </div>

      <div class="grid g4" style="margin-bottom:14px">
        ${kpi('مبيعات النهاردة', money(d.today_sales), num(d.today_count) + ' فاتورة', '', 'M3 3h18v18H3V3Zm2 2v14h14V5H5Zm2 9h3v3H7v-3Zm5 0h5v3h-5v-3Zm-5-5h10v3H7V9Z')}
        ${kpi('مبيعات الشهر', money(d.month_sales), 'من أول الشهر', 'info', 'M4 20h16v2H2V2h2v18Zm3-3V9h3v8H7Zm5 0V5h3v12h-3Zm5 0v-6h3v6h-3Z')}
        ${kpi('أرباح الشهر', money(d.month_profit), 'بعد تكلفة البضاعة', '', 'M12 2 2 7l10 5 10-5-10-5Zm0 13L2 10v7l10 5 10-5v-7l-10 5Z')}
        ${kpi('النقدية', money(d.cash), 'خزنة + تحصيلات − مصروفات', '', 'M2 6h20v12H2V6Zm10 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z')}
      </div>

      <div class="grid g2" style="margin-bottom:14px">
        <div class="card">
          <div class="card-head"><div><h3>المبيعات</h3><span class="sub">آخر ٣٠ يوم</span></div>
            <b class="num">${money(series.reduce((a, b) => a + b.value, 0))}</b></div>
          ${UI.barsChart(series, { height: 180 })}
        </div>
        <div class="card">
          <div class="card-head"><div><h3>الأرباح</h3><span class="sub">آخر ٣٠ يوم — بعد تكلفة البضاعة</span></div>
            <b class="num">${money(profits.reduce((a, b) => a + b.value, 0))}</b></div>
          ${UI.areaChart(profits, { height: 180 })}
        </div>
      </div>

      <div class="grid g3" style="margin-bottom:14px">
        <div class="card">
          <div class="card-head"><div><h3>المخزون</h3><span class="sub">القيمة بالتكلفة</span></div>
            <b class="num">${money(d.stock_value)}</b></div>
          ${UI.barsChart((d.stock_by_type || []).map(x => ({ label: x.name, value: Number(x.value) })), { height: 150 })}
          <ul class="list-clean" style="margin-top:8px">${(d.stock_by_type || []).map(x =>
            `<li><span>${esc(x.name)}</span><b class="num">${money(x.value)}</b></li>`).join('')}</ul>
        </div>
        <div class="card">
          <div class="card-head"><div><h3>المصروفات</h3><span class="sub">الشهر الحالي</span></div>
            <b class="num">${money(d.month_expenses)}</b></div>
          ${UI.barsChart((d.expenses_by_category || []).slice(0, 6).map(x => ({ label: x.category, value: Number(x.amount) })), { height: 150 })}
          <ul class="list-clean" style="margin-top:8px">${(d.expenses_by_category || []).slice(0, 4).map(x =>
            `<li><span>${esc(x.category)}</span><b class="num">${money(x.amount)}</b></li>`).join('') || '<li class="muted small">مفيش مصروفات الشهر ده</li>'}</ul>
        </div>
        <div class="card">
          <div class="card-head"><div><h3>ليك عند العملاء</h3><span class="sub">مستحقات خارجية</span></div>
            <b class="num">${money(custDue + courDue)}</b></div>
          <div class="grid" style="gap:8px">
            <div class="row between"><span class="small">على العملاء (آجل)</span><b class="num">${money(custDue)}</b></div>
            <div class="row between"><span class="small">عند الكورير (كاش عند الاستلام)</span><b class="num">${money(courDue)}</b></div>
          </div>
          <ul class="list-clean" style="margin-top:10px">
            ${(rec.customers || []).slice(0, 3).map(c => `<li><span>${esc(c.name)}</span><b class="num">${money(c.balance)}</b></li>`).join('')}
            ${(rec.couriers || []).slice(0, 2).map(c => `<li><span>${esc(c.name)} <span class="small muted">كورير</span></span><b class="num">${money(c.expected)}</b></li>`).join('')}
            ${(!(rec.customers || []).length && !(rec.couriers || []).length) ? '<li class="muted small">مفيش مستحقات — كل حاجة محصّلة</li>' : ''}
          </ul>
          <a class="small" href="#reports">تقرير المستحقات →</a>
        </div>
      </div>

      <div class="grid g2">
        <div class="card">
          <div class="card-head"><h3>آخر الفواتير</h3><a class="small" href="#invoices">كل الفواتير</a></div>
          <div class="table-wrap" style="border:0">
            <table class="t"><thead><tr><th>الفاتورة</th><th>النوع</th><th>الطرف</th><th>الإجمالي</th><th>الحالة</th></tr></thead>
            <tbody>${(d.recent || []).map(i => `<tr>
              <td><a href="#invoice/${i.id}">${esc(i.number)}</a><div class="small muted">${date(i.invoice_date)}</div></td>
              <td>${kindLabel(i.kind)}</td>
              <td>${esc(i.partner || '—')}</td>
              <td class="money">${money(i.total)}</td>
              <td>${badgeStatus(i.status)}</td></tr>`).join('') || UI.emptyRow(5, 'مفيش فواتير بعد')}
            </tbody></table>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h3>إشعارات المخزون</h3><a class="small" href="#products">المخزون</a></div>
          ${lowFiltered.length ? `<ul class="list-clean">${lowFiltered.map(p => `<li>
              <span>${esc(p.name)}</span>
              <span class="badge ${Number(p.stock_qty) <= 0 ? 'bad' : 'warn'}">${num(p.stock_qty)} ${esc(p.unit)} · حد ${num(p.reorder_level)}</span>
            </li>`).join('')}</ul>` : `<div class="empty">كل المنتجات فوق حد الطلب 👍</div>`}
        </div>
      </div>`;

    const q = (id, hash) => { const b = view.querySelector(id); if (b) b.onclick = () => ctx.go(hash); };
    q('#qSell', 'sell'); q('#qBuy', 'purchases'); q('#qExp', 'expenses');
  }

  return { render };
})();
