// Dashboard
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
    const s = ctx.state.settings || {};
    const cur = UI.currency();
    const series = (d.series || []).map(p => ({ label: date(p.d).slice(0, 5), value: Number(p.sales || 0) }));
    const profits = (d.series || []).map(p => ({ label: date(p.d).slice(0, 5), value: Number(p.profit || 0) }));
    const low = await API.select('acc_products', {
      select: 'id,name,stock_qty,reorder_level,unit', active: 'eq.true', order: 'stock_qty.asc', limit: 6
    }).catch(() => []);
    const lowFiltered = low.filter(p => Number(p.reorder_level) > 0 && Number(p.stock_qty) <= Number(p.reorder_level));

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
        ${kpi('مستحق على العملاء', money(d.receivable_customers), 'فواتير آجلة وغير محصلة', Number(d.receivable_customers) > 0 ? 'warn' : '', 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 15h-2v-1.2c-1.3-.2-2.2-1-2.3-2.2h2c.1.5.6.8 1.3.8.7 0 1.1-.3 1.1-.7 0-.5-.4-.6-1.5-.9-1.5-.3-2.7-.8-2.7-2.3 0-1.2.9-2 2.1-2.2V6h2v1.3c1.2.2 2 1 2.1 2.1h-2c-.1-.4-.5-.7-1.1-.7-.6 0-1 .3-1 .7 0 .4.4.5 1.5.8 1.6.3 2.7.8 2.7 2.4 0 1.2-.9 2-2.2 2.3V17Z')}
        ${kpi('مستحق عند الكورير', money(d.receivable_couriers), 'كاش عند الاستلام لم يُحصّل', Number(d.receivable_couriers) > 0 ? 'warn' : '', 'M3 5h11v9H3V5Zm12 3h4l3 4v2h-2a2.5 2.5 0 0 1-5 0h-3V8h3Z')}
        ${kpi('مستحق للموردين', money(d.payable_suppliers), 'فواتير شراء غير مسددة', Number(d.payable_suppliers) > 0 ? 'bad' : '', 'M4 4h16v16H4V4Zm2 4v2h12V8H6Zm0 4v2h12v-2H6Zm0 4v2h8v-2H6Z')}
        ${kpi('قيمة المخزون', money(d.stock_value), num(d.products_count) + ' منتج · ' + num(d.low_stock_count) + ' تحت حد الطلب', 'info', 'M12 2 3 6.5v11L12 22l9-4.5v-11L12 2Z')}
      </div>

      <div class="grid g2" style="margin-bottom:14px">
        <div class="card">
          <div class="card-head"><div><h3>المبيعات آخر ٣٠ يوم</h3><span class="sub">إجمالي الفواتير اليومية</span></div>
            <b class="num">${money(series.reduce((a, b) => a + b.value, 0))}</b></div>
          ${UI.areaChart(series, { height: 190 })}
        </div>
        <div class="card">
          <div class="card-head"><div><h3>الربح آخر ٣٠ يوم</h3><span class="sub">الربح بعد تكلفة البضاعة</span></div>
            <b class="num">${money(profits.reduce((a, b) => a + b.value, 0))}</b></div>
          ${UI.areaChart(profits, { height: 190 })}
        </div>
      </div>

      <div class="grid g3" style="margin-bottom:14px">
        <div class="card">
          <div class="card-head"><h3>المصروفات (الشهر)</h3><b class="num small">${money(d.month_expenses)}</b></div>
          ${UI.hbars((d.expenses_by_category || []).map(x => ({ label: x.category, value: Number(x.amount), text: money(x.amount) })), {})}
        </div>
        <div class="card">
          <div class="card-head"><h3>المخزون حسب النوع</h3><span class="sub">بالتكلفة</span></div>
          ${UI.hbars((d.stock_by_type || []).map(x => ({ label: x.name + ' · ' + num(x.qty) + ' قطعة', value: Number(x.value), text: money(x.value) })), {})}
        </div>
        <div class="card">
          <div class="card-head"><h3>الأكثر مبيعاً (الشهر)</h3></div>
          ${(d.top_products || []).length ? `<ul class="list-clean">${d.top_products.map(p =>
            `<li><span>${esc(p.name)}</span><b class="num">${num(p.qty)} · ${money(p.amount)}</b></li>`).join('')}</ul>`
            : `<div class="empty">لسه مفيش مبيعات الشهر ده</div>`}
        </div>
      </div>

      <div class="grid g2">
        <div class="card">
          <div class="card-head"><h3>آخر الفواتير</h3><a class="small" href="#invoices">كل الفواتير</a></div>
          <div class="table-wrap" style="border:0">
            <table class="t"><thead><tr><th>الفاتورة</th><th>النوع</th><th>العميل</th><th>الإجمالي</th><th>الحالة</th></tr></thead>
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
          <div class="card-head"><h3>تنبيهات المخزون</h3><a class="small" href="#products">المخزون</a></div>
          ${lowFiltered.length ? `<ul class="list-clean">${lowFiltered.map(p => `<li>
              <span>${esc(p.name)}</span>
              <span class="badge ${Number(p.stock_qty) <= 0 ? 'bad' : 'warn'}">${num(p.stock_qty)} ${esc(p.unit)} · حد ${num(p.reorder_level)}</span>
            </li>`).join('')}</ul>` : `<div class="empty">كل المنتجات فوق حد الطلب 👍</div>`}
          <p class="small muted" style="margin-top:10px">التنبيهات دي بتظهر كمان في جرس فوق، وبتبني على حد الطلب اللي بتحدده لكل منتج.</p>
        </div>
      </div>`;

    const q = (id, hash) => { const b = view.querySelector(id); if (b) b.onclick = () => ctx.go(hash); };
    q('#qSell', 'sell'); q('#qBuy', 'purchases'); q('#qExp', 'expenses');
  }

  return { render };
})();
