// Sell screen
window.Screens = window.Screens || {};
Screens.sell = (function () {
  const { esc, money, num, qty: qfmt, toast, modal } = UI;

  let st = null;

  async function load() {
    const [products, types, customers, couriers, settings] = await Promise.all([
      API.select('acc_products', { select: '*', active: 'eq.true', order: 'name.asc' }),
      API.select('acc_product_types', { select: '*', order: 'sort_order.asc' }),
      API.select('acc_partners', { select: 'id,name,phone,governorate', kind: 'eq.customer', active: 'eq.true', order: 'name.asc' }),
      API.select('acc_partners', { select: 'id,name', kind: 'eq.courier', active: 'eq.true', order: 'name.asc' }),
      API.select('acc_settings', { select: '*', id: 'eq.1' })
    ]);
    st = {
      products, types, customers, couriers, settings: settings[0] || {},
      cart: [], search: '', typeId: '', customerId: '', method: 'cash', courierId: '',
      discount: 0, shipping: 0, notes: '', paid: null
    };
  }

  function attrsLine(p) {
    const t = st.types.find(x => x.id === p.type_id);
    if (!t) return '';
    return (t.attributes || []).map(a => {
      const v = p.attrs && p.attrs[a.key];
      return v ? `${a.label}: ${v}` : null;
    }).filter(Boolean).join(' · ');
  }

  function filtered() {
    const q = st.search.trim().toLowerCase();
    return st.products.filter(p => {
      if (st.typeId && p.type_id !== st.typeId) return false;
      if (!q) return true;
      const hay = (p.name + ' ' + (p.sku || '') + ' ' + JSON.stringify(p.attrs || {})).toLowerCase();
      return hay.includes(q);
    });
  }

  function totals() {
    const sub = st.cart.reduce((s, l) => s + l.qty * l.price - (l.disc || 0), 0);
    const total = sub - Number(st.discount || 0) + Number(st.shipping || 0);
    return { sub, total };
  }

  function addToCart(id) {
    const p = st.products.find(x => x.id === id);
    if (!p) return;
    const line = st.cart.find(l => l.product_id === id);
    const inCart = line ? line.qty : 0;
    if (inCart + 1 > Number(p.stock_qty)) { toast('الكمية المتاحة من ' + p.name + ' هي ' + num(p.stock_qty), 'err'); return; }
    if (line) line.qty += 1;
    else st.cart.push({ product_id: id, name: p.name, price: Number(p.sale_price), qty: 1, disc: 0, unit: p.unit, stock: Number(p.stock_qty) });
    paint();
  }

  function paint() {
    const host = document.getElementById('sellHost');
    if (!host) return;
    const list = filtered();
    const t = totals();
    host.innerHTML = `
      <div class="sell">
        <div>
          <div class="toolbar">
            <input id="q" placeholder="ابحث بالاسم أو الكود…" value="${esc(st.search)}" style="min-width:220px">
            <select id="ftype"><option value="">كل الأنواع</option>
              ${st.types.map(x => `<option value="${x.id}" ${st.typeId === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
            </select>
            <span class="small muted">${num(list.length)} منتج</span>
          </div>
          <div class="sell-grid">
            ${list.map(p => {
              const stock = Number(p.stock_qty);
              const inCart = (st.cart.find(l => l.product_id === p.id) || {}).qty || 0;
              return `<div class="pcard ${stock <= 0 ? 'out' : ''}" data-add="${p.id}">
                <div class="nm">${esc(p.name)}</div>
                <div class="at">${esc(attrsLine(p) || p.sku || '')}</div>
                <div class="row between" style="margin-top:auto">
                  <span class="pr num">${money(p.sale_price)}</span>
                  <span class="st ${stock <= 0 ? 'badge bad' : (stock <= Number(p.reorder_level) ? 'badge warn' : 'muted')}">${stock <= 0 ? 'خلص' : num(stock) + ' متاح'}</span>
                </div>
                ${inCart ? `<div class="badge ok" style="align-self:flex-start">في السلة ${num(inCart)}</div>` : ''}
              </div>`;
            }).join('') || `<div class="empty">مفيش منتجات مطابقة</div>`}
          </div>
        </div>

        <div class="card cart">
          <div class="card-head"><h3>الفاتورة</h3><span class="small muted">${num(st.cart.length)} بند</span></div>
          <div id="cartLines">
            ${st.cart.length ? st.cart.map((l, i) => `
              <div class="cart-line">
                <div>
                  <div class="nm">${esc(l.name)}</div>
                  <div class="qty">
                    <button data-dec="${i}">−</button>
                    <input data-qty="${i}" value="${l.qty}" inputmode="decimal">
                    <button data-inc="${i}">+</button>
                    <input data-price="${i}" value="${l.price}" style="width:80px" inputmode="decimal" title="السعر">
                    <button data-del="${i}" title="حذف" style="color:#b3261e">✕</button>
                  </div>
                </div>
                <div class="amt num">${money(l.qty * l.price - (l.disc || 0))}</div>
              </div>`).join('') : `<div class="empty">اضغط على منتج يضاف للسلة</div>`}
          </div>

          <div class="totals">
            <div class="r"><span>الإجمالي الفرعي</span><b class="num">${money(t.sub)}</b></div>
            <div class="r"><span>خصم</span><input id="disc" value="${st.discount || 0}" inputmode="decimal" style="width:100px;text-align:center"></div>
            <div class="r"><span>شحن</span><input id="ship" value="${st.shipping || 0}" inputmode="decimal" style="width:100px;text-align:center"></div>
            <div class="r big"><span>الإجمالي</span><b class="num">${money(t.total)}</b></div>
          </div>

          <div class="form" style="margin-top:12px">
            <label>العميل
              <div class="row" style="gap:6px">
                <select id="cust" class="grow"><option value="">بيع نقدي (بدون عميل)</option>
                  ${st.customers.map(c => `<option value="${c.id}" ${st.customerId === c.id ? 'selected' : ''}>${esc(c.name)}${c.phone ? ' — ' + esc(c.phone) : ''}</option>`).join('')}
                </select>
                <button class="btn small" id="addCust" type="button">+ جديد</button>
              </div>
            </label>
            <label>طريقة الدفع
              <select id="method">
                <option value="cash" ${st.method === 'cash' ? 'selected' : ''}>نقدي (مدفوع بالكامل)</option>
                <option value="cod" ${st.method === 'cod' ? 'selected' : ''}>كاش عند الاستلام (كورير)</option>
                <option value="credit" ${st.method === 'credit' ? 'selected' : ''}>آجل (على حساب العميل)</option>
                <option value="bank" ${st.method === 'bank' ? 'selected' : ''}>تحويل / محفظة</option>
              </select>
            </label>
            <label id="courierWrap" ${st.method === 'cod' ? '' : 'hidden'}>الكورير
              <select id="courier"><option value="">— اختار —</option>
                ${st.couriers.map(c => `<option value="${c.id}" ${st.courierId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
              </select>
            </label>
            <label>ملاحظات
              <input id="notes" value="${esc(st.notes)}" placeholder="اختياري">
            </label>
            <button class="btn primary block" id="doSale" ${st.cart.length ? '' : 'disabled'}>إصدار الفاتورة · ${money(t.total)}</button>
          </div>
        </div>
      </div>`;

    const $ = (s) => host.querySelector(s);
    $('#q').oninput = (e) => { st.search = e.target.value; paint(); const q = document.getElementById('q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); };
    $('#ftype').onchange = (e) => { st.typeId = e.target.value; paint(); };
    host.querySelectorAll('[data-add]').forEach(el => el.onclick = () => addToCart(el.dataset.add));
    host.querySelectorAll('[data-inc]').forEach(el => el.onclick = () => {
      const i = +el.dataset.inc; const l = st.cart[i];
      if (l.qty + 1 > l.stock) { toast('المتاح ' + num(l.stock), 'err'); return; }
      l.qty += 1; paint();
    });
    host.querySelectorAll('[data-dec]').forEach(el => el.onclick = () => {
      const i = +el.dataset.dec; const l = st.cart[i];
      l.qty = Math.max(1, l.qty - 1); paint();
    });
    host.querySelectorAll('[data-del]').forEach(el => el.onclick = () => { st.cart.splice(+el.dataset.del, 1); paint(); });
    host.querySelectorAll('[data-qty]').forEach(el => el.onchange = () => {
      const i = +el.dataset.qty; const v = Number(el.value) || 1;
      const l = st.cart[i];
      if (v > l.stock) { toast('المتاح ' + num(l.stock), 'err'); l.qty = l.stock; } else l.qty = Math.max(1, v);
      paint();
    });
    host.querySelectorAll('[data-price]').forEach(el => el.onchange = () => {
      const i = +el.dataset.price; st.cart[i].price = Number(el.value) || 0; paint();
    });
    $('#disc').onchange = (e) => { st.discount = Number(e.target.value) || 0; paint(); };
    $('#ship').onchange = (e) => { st.shipping = Number(e.target.value) || 0; paint(); };
    $('#cust').onchange = (e) => { st.customerId = e.target.value; };
    $('#method').onchange = (e) => { st.method = e.target.value; st.courierId = ''; paint(); };
    $('#courier').onchange = (e) => { st.courierId = e.target.value; };
    $('#notes').oninput = (e) => { st.notes = e.target.value; };
    $('#addCust').onclick = () => quickCustomer(paint);
    $('#doSale').onclick = () => submit(ctx_ref);
  }

  let ctx_ref = null;

  function quickCustomer(after) {
    const m = modal({
      title: 'عميل جديد',
      body: `<div class="form">
        <label>الاسم<input id="ncName" required></label>
        <div class="f2"><label>الموبايل<input id="ncPhone" dir="ltr"></label>
        <label>المحافظة<input id="ncGov"></label></div>
        <label>العنوان<input id="ncAddr"></label>
      </div>`,
      actions: [
        { label: 'حفظ', cls: 'primary', onClick: async (shade) => {
            const name = shade.querySelector('#ncName').value.trim();
            if (!name) { toast('اكتب الاسم', 'err'); return true; }
            const rows = await API.insert('acc_partners', {
              name, kind: 'customer',
              phone: shade.querySelector('#ncPhone').value.trim() || null,
              governorate: shade.querySelector('#ncGov').value.trim() || null,
              address: shade.querySelector('#ncAddr').value.trim() || null
            });
            st.customers.push(rows[0]);
            st.customers.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
            st.customerId = rows[0].id;
            toast('تم إضافة العميل', 'ok');
            after();
            return false;
          } },
        { label: 'إلغاء', cls: 'ghost' }
      ]
    });
  }

  async function submit() {
    if (!st.cart.length) return;
    const t = totals();
    if (t.total < 0) { toast('الإجمالي سالب، راجع الخصم', 'err'); return; }
    const btn = document.getElementById('doSale');
    btn.disabled = true; btn.textContent = 'جاري الحفظ…';
    try {
      const payload = {
        partner_id: st.customerId || null,
        items: st.cart.map(l => ({ product_id: l.product_id, qty: l.qty, price: l.price, discount: l.disc || 0 })),
        discount: Number(st.discount || 0),
        shipping: Number(st.shipping || 0),
        payment_method: st.method,
        courier_id: st.method === 'cod' ? (st.courierId || null) : null,
        notes: st.notes || null
      };
      const res = await API.rpc('acc_create_sale', { p: payload });
      toast('تم إصدار الفاتورة ' + res.number, 'ok');
      st.cart = []; st.discount = 0; st.shipping = 0; st.notes = ''; st.method = 'cash'; st.courierId = ''; st.customerId = '';
      if (ctx_ref) ctx_ref.go('invoice/' + res.id);
    } catch (e) {
      toast(e.message || 'تعذر حفظ الفاتورة', 'err');
      btn.disabled = false; btn.textContent = 'إصدار الفاتورة';
    }
  }

  async function render(view, rest, ctx) {
    ctx_ref = ctx;
    view.innerHTML = `<div id="sellHost"><div class="empty">جاري تحميل المنتجات…</div></div>`;
    await load();
    paint();
  }

  return { render, reload: load };
})();
