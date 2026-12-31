// Expenses
window.Screens = window.Screens || {};
Screens.expenses = (function () {
  const { esc, money, num, date, toast, modal, methodLabel } = UI;
  const CATS = ['إيجار', 'كهرباء ومياه', 'إنترنت وموبايل', 'تغليف', 'شحن', 'عمولة الكوريير', 'دعاية وإعلانات', 'مرتبات', 'مواصلات', 'صيانة', 'مصروفات عامة'];

  let cache = { rows: [], from: UI.monthStart(), to: UI.today() };

  async function render(view, rest, ctx) {
    if (!ctx.can('expenses')) { view.innerHTML = `<div class="empty">مالكش صلاحية المصروفات</div>`; return; }
    cache.ctx = ctx;
    await load();
    paint(view, ctx);
  }

  async function load() {
    cache.rows = await API.select('acc_expenses', {
      select: '*,partner:acc_partners!acc_expenses_partner_id_fkey(name)',
      order: 'exp_date.desc,created_at.desc', limit: 300,
      exp_date: 'gte.' + cache.from, and: '(exp_date.lte.' + cache.to + ')'
    });
  }

  function paint(view, ctx) {
    const total = cache.rows.reduce((s, r) => s + Number(r.amount), 0);
    const byCat = {};
    cache.rows.forEach(r => byCat[r.category] = (byCat[r.category] || 0) + Number(r.amount));
    view.innerHTML = `
      <div class="toolbar">
        <input type="date" id="efrom" value="${cache.from}">
        <span class="muted small">إلى</span>
        <input type="date" id="eto" value="${cache.to}">
        <span class="badge info">الإجمالي ${money(total)}</span>
        <button class="btn primary" id="addE" style="margin-right:auto">+ مصروف</button>
      </div>
      <div class="grid g3" style="margin-bottom:14px">
        ${Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, v]) =>
          `<div class="card tight"><span class="small muted">${esc(c)}</span><div class="num" style="font-weight:600">${money(v)}</div></div>`).join('') || ''}
      </div>
      <div class="table-wrap">
        <table class="t"><thead><tr><th>التاريخ</th><th>البند</th><th>المبلغ</th><th>الطريقة</th><th>مرتبط بـ</th><th>ملاحظة</th></tr></thead>
        <tbody>${cache.rows.map(r => `<tr>
          <td class="num">${date(r.exp_date)}</td>
          <td>${esc(r.category)}</td>
          <td class="money"><b>${money(r.amount)}</b></td>
          <td>${methodLabel(r.method)}</td>
          <td>${esc((r.partner && r.partner.name) || '—')}</td>
          <td class="small muted">${esc(r.note || '')}</td>
        </tr>`).join('') || UI.emptyRow(6, 'مفيش مصروفات في الفترة دي')}</tbody></table>
      </div>`;

    const $ = (s) => view.querySelector(s);
    $('#efrom').onchange = (e) => { cache.from = e.target.value; render(view, [], ctx); };
    $('#eto').onchange = (e) => { cache.to = e.target.value; render(view, [], ctx); };
    $('#addE').onclick = () => addForm(view, ctx);
  }

  function addForm(view, ctx) {
    modal({
      title: 'مصروف جديد',
      body: `<div class="form">
        <div class="f2">
          <label>البند<select id="eCat">${CATS.map(c => `<option>${c}</option>`).join('')}<option value="__other">أخرى…</option></select></label>
          <label>المبلغ<input id="eAmt" inputmode="decimal" placeholder="0"></label>
        </div>
        <div class="f2">
          <label>التاريخ<input type="date" id="eDate" value="${UI.today()}"></label>
          <label>الطريقة<select id="eMethod"><option value="cash">نقدي</option><option value="bank">تحويل</option><option value="wallet">محفظة</option></select></label>
        </div>
        <label id="eOtherWrap" hidden>اسم البند<input id="eOther"></label>
        <label>ملاحظة<input id="eNote"></label>
      </div>`,
      actions: [
        { label: 'حفظ', cls: 'primary', onClick: async (sh) => {
            let cat = sh.querySelector('#eCat').value;
            if (cat === '__other') cat = sh.querySelector('#eOther').value.trim() || 'مصروفات عامة';
            const amount = Number(sh.querySelector('#eAmt').value);
            if (!amount || amount <= 0) { toast('اكتب مبلغ صحيح', 'err'); return true; }
            try {
              await API.rpc('acc_create_expense', { p: {
                exp_date: sh.querySelector('#eDate').value, category: cat, amount,
                method: sh.querySelector('#eMethod').value, note: sh.querySelector('#eNote').value || null
              } });
              toast('تم تسجيل المصروف', 'ok');
              await load(); paint(view, ctx);
              return false;
            } catch (e) { toast(e.message, 'err'); return true; }
          } },
        { label: 'إلغاء', cls: 'ghost' }
      ],
      onMount: (sh) => {
        sh.querySelector('#eCat').onchange = (e) => { sh.querySelector('#eOtherWrap').hidden = e.target.value !== '__other'; };
      }
    });
  }

  return { render };
})();
