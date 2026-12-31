// Products, product types, stock
window.Screens = window.Screens || {};
Screens.products = (function () {
  const { esc, money, num, qty: qfmt, date, toast, modal } = UI;

  let cache = { products: [], types: [], moves: [], tab: 'products', q: '', typeId: '' };

  async function render(view, rest, ctx) {
    if (!ctx.can('products')) { view.innerHTML = `<div class="empty">مالكش صلاحية المخزون</div>`; return; }
    cache.ctx = ctx;
    await load();
    paint(view, ctx);
  }

  async function load() {
    const [products, types, moves] = await Promise.all([
      API.select('acc_products', { select: '*', order: 'name.asc' }),
      API.select('acc_product_types', { select: '*', order: 'sort_order.asc' }),
      API.select('acc_stock_moves', { select: '*,product:acc_products(name)', order: 'created_at.desc', limit: 120 })
    ]);
    cache.products = products; cache.types = types; cache.moves = moves;
  }

  function typeName(id) { const t = cache.types.find(x => x.id === id); return t ? t.name : '—'; }

  function paint(view, ctx) {
    const t = cache.tab;
    view.innerHTML = `
      <div class="tabs">
        <button data-tab="products" class="${t === 'products' ? 'on' : ''}">المنتجات</button>
        <button data-tab="types" class="${t === 'types' ? 'on' : ''}">أنواع المنتجات</button>
        <button data-tab="moves" class="${t === 'moves' ? 'on' : ''}">حركة المخزون</button>
      </div>
      <div id="tabBody"></div>`;
    view.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { cache.tab = b.dataset.tab; paint(view, ctx); });
    const body = view.querySelector('#tabBody');
    if (t === 'products') paintProducts(body, ctx);
    else if (t === 'types') paintTypes(body, ctx);
    else paintMoves(body);
  }

  function paintProducts(body, ctx) {
    const q = cache.q.toLowerCase();
    const rows = cache.products.filter(p => {
      if (cache.typeId && p.type_id !== cache.typeId) return false;
      if (!q) return true;
      return (p.name + ' ' + (p.sku || '')).toLowerCase().includes(q);
    });
    const stockValue = rows.reduce((s, p) => s + Number(p.stock_qty) * Number(p.cost_avg), 0);
    body.innerHTML = `
      <div class="toolbar">
        <input id="pq" placeholder="ابحث…" value="${esc(cache.q)}" style="min-width:200px">
        <select id="ptype"><option value="">كل الأنواع</option>
          ${cache.types.map(x => `<option value="${x.id}" ${cache.typeId === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
        </select>
        <span class="small muted">${num(rows.length)} منتج · قيمة المخزون ${money(stockValue)}</span>
        <button class="btn primary" id="addP" style="margin-right:auto">+ منتج جديد</button>
      </div>
      <div class="table-wrap">
        <table class="t"><thead><tr>
          <th>المنتج</th><th>النوع</th><th>المواصفات</th><th>سعر البيع</th><th>التكلفة (متوسط)</th><th>المخزون</th><th>حد الطلب</th><th></th>
        </tr></thead><tbody>
        ${rows.map(p => {
          const low = Number(p.reorder_level) > 0 && Number(p.stock_qty) <= Number(p.reorder_level);
          return `<tr>
            <td><b>${esc(p.name)}</b><div class="small muted">${esc(p.sku || '')}${p.active ? '' : ' · متوقف'}</div></td>
            <td>${esc(typeName(p.type_id))}</td>
            <td class="small muted">${esc(attrText(p))}</td>
            <td class="money">${money(p.sale_price)}</td>
            <td class="money">${money(p.cost_avg)}</td>
            <td class="money"><span class="badge ${low ? 'warn' : (Number(p.stock_qty) <= 0 ? 'bad' : 'ok')}">${qfmt(p.stock_qty)} ${esc(p.unit)}</span></td>
            <td class="num">${qfmt(p.reorder_level)}</td>
            <td class="actions">
              <button class="btn small" data-adj="${p.id}">تسوية</button>
              <button class="btn small" data-edit="${p.id}">تعديل</button>
            </td></tr>`;
        }).join('') || UI.emptyRow(8, 'مفيش منتجات')}
        </tbody></table>
      </div>`;
    body.querySelector('#pq').oninput = (e) => { cache.q = e.target.value; clearTimeout(window.__pqT); window.__pqT = setTimeout(() => paintProducts(body, ctx), 300); };
    body.querySelector('#ptype').onchange = (e) => { cache.typeId = e.target.value; paintProducts(body, ctx); };
    body.querySelector('#addP').onclick = () => productForm(null, ctx, body);
    body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => productForm(cache.products.find(p => p.id === b.dataset.edit), ctx, body));
    body.querySelectorAll('[data-adj]').forEach(b => b.onclick = () => adjustForm(cache.products.find(p => p.id === b.dataset.adj), ctx, body));
  }

  function attrText(p) {
    const t = cache.types.find(x => x.id === p.type_id);
    if (!t) return '';
    return (t.attributes || []).map(a => p.attrs && p.attrs[a.key] ? a.label + ': ' + p.attrs[a.key] : null).filter(Boolean).join(' · ');
  }

  function productForm(p, ctx, body) {
    const isNew = !p;
    p = p || { attrs: {}, unit: 'قطعة', sale_price: 0, reorder_level: 0, active: true };
    const m = modal({
      title: isNew ? 'منتج جديد' : 'تعديل ' + p.name,
      body: `<div class="form">
        <div class="f2">
          <label>اسم المنتج<input id="fName" value="${esc(p.name || '')}"></label>
          <label>النوع<select id="fType"><option value="">—</option>
            ${cache.types.map(t => `<option value="${t.id}" ${p.type_id === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}
          </select></label>
        </div>
        <div id="attrBox" class="stack"></div>
        <div class="f3">
          <label>سعر البيع<input id="fPrice" value="${p.sale_price || 0}" inputmode="decimal"></label>
          <label>حد الطلب<input id="fReorder" value="${p.reorder_level || 0}" inputmode="decimal"></label>
          <label>الوحدة<input id="fUnit" value="${esc(p.unit || 'قطعة')}"></label>
        </div>
        <div class="f2">
          <label>الكود / SKU<input id="fSku" value="${esc(p.sku || '')}" dir="ltr" placeholder="اتركه فاضي ليتولد تلقائي"></label>
          <label>الباركود<input id="fBarcode" value="${esc(p.barcode || '')}" dir="ltr"></label>
        </div>
        <label>ملاحظات<input id="fNotes" value="${esc(p.notes || '')}"></label>
        <label class="inline-check"><input type="checkbox" id="fActive" ${p.active ? 'checked' : ''}> منتج نشط (يظهر في البيع)</label>
      </div>`,
      actions: [
        { label: 'حفظ', cls: 'primary', onClick: async (sh) => {
            const name = sh.querySelector('#fName').value.trim();
            if (!name) { toast('اكتب اسم المنتج', 'err'); return true; }
            const typeId = sh.querySelector('#fType').value || null;
            const attrs = {};
            sh.querySelectorAll('[data-attr]').forEach(el => { if (el.value) attrs[el.dataset.attr] = el.value; });
            let sku = sh.querySelector('#fSku').value.trim();
            if (!sku) {
              const t = cache.types.find(x => x.id === typeId);
              const pre = (t && t.numbering_prefix) || 'ITM';
              const n = cache.products.filter(x => (x.sku || '').startsWith(pre)).length + 1;
              sku = pre + '-' + String(n).padStart(3, '0');
              while (cache.products.some(x => x.sku === sku)) sku = pre + '-' + String(++n).padStart(3, '0');
            }
            const patch = {
              name, type_id: typeId, attrs, sku,
              sale_price: Number(sh.querySelector('#fPrice').value) || 0,
              reorder_level: Number(sh.querySelector('#fReorder').value) || 0,
              unit: sh.querySelector('#fUnit').value.trim() || 'قطعة',
              barcode: sh.querySelector('#fBarcode').value.trim() || null,
              notes: sh.querySelector('#fNotes').value.trim() || null,
              active: sh.querySelector('#fActive').checked
            };
            try {
              if (isNew) await API.insert('acc_products', patch);
              else await API.update('acc_products', { id: 'eq.' + p.id }, patch);
              toast('تم الحفظ', 'ok');
              await load(); paintProducts(body, ctx);
              return false;
            } catch (e) { toast(e.message, 'err'); return true; }
          } },
        { label: 'إلغاء', cls: 'ghost' }
      ]
    });
    const sh = m.el;
    function paintAttrs() {
      const t = cache.types.find(x => x.id === sh.querySelector('#fType').value);
      const box = sh.querySelector('#attrBox');
      if (!t || !(t.attributes || []).length) { box.innerHTML = ''; return; }
      box.innerHTML = `<div class="f2">${(t.attributes || []).map(a => {
        const v = (p.attrs && p.attrs[a.key]) || '';
        if (a.kind === 'select' && (a.options || []).length) {
          return `<label>${esc(a.label)}<select data-attr="${esc(a.key)}">
            <option value="">—</option>${a.options.map(o => `<option ${String(v) === String(o) ? 'selected' : ''}>${esc(o)}</option>`).join('')}
          </select></label>`;
        }
        return `<label>${esc(a.label)}<input data-attr="${esc(a.key)}" value="${esc(v)}" ${a.kind === 'number' ? 'inputmode="decimal"' : ''}></label>`;
      }).join('')}</div>`;
    }
    sh.querySelector('#fType').onchange = paintAttrs;
    paintAttrs();
  }

  function adjustForm(p, ctx, body) {
    modal({
      title: 'تسوية مخزون · ' + p.name,
      body: `<div class="form">
        <div class="notice">المخزون الحالي: <b>${qfmt(p.stock_qty)} ${esc(p.unit)}</b></div>
        <label>الكمية (± مثال: 5 إضافة، ‎-3 خصم)<input id="adjQty" value="0" inputmode="decimal"></label>
        <label>تكلفة الوحدة (لو بتضيف)<input id="adjCost" value="${Number(p.cost_avg) || 0}" inputmode="decimal"></label>
        <label>السبب<input id="adjNote" placeholder="جرد / تالف / هدية…"></label>
      </div>`,
      actions: [
        { label: 'تنفيذ', cls: 'primary', onClick: async (sh) => {
            const q = Number(sh.querySelector('#adjQty').value);
            if (!q) { toast('الكمية صفر', 'err'); return true; }
            try {
              await API.rpc('acc_adjust_stock', { p_product_id: p.id, p_qty: q, p_cost: Number(sh.querySelector('#adjCost').value) || 0, p_note: sh.querySelector('#adjNote').value || 'تسوية' });
              toast('تم تعديل المخزون', 'ok');
              await load(); paintProducts(body, ctx);
              return false;
            } catch (e) { toast(e.message, 'err'); return true; }
          } },
        { label: 'إلغاء', cls: 'ghost' }
      ]
    });
  }

  // ---------------- types ----------------
  function paintTypes(body, ctx) {
    body.innerHTML = `
      <div class="row between" style="margin-bottom:12px">
        <p class="small muted">كل نوع له خصائصه ووحدته وترقيمه. النظام مش مربوط بنوع نشاط واحد: تقدر تعمل «عطور»، «ملابس»، «مستلزمات»… وكل نوع بيظهر بحقوله في شاشة البيع.</p>
        <button class="btn primary" id="addT">+ نوع جديد</button>
      </div>
      <div class="grid g2">
        ${cache.types.map(t => `<div class="card">
          <div class="card-head"><div><h3>${esc(t.name)}</h3><span class="sub">كود ${esc(t.code)} · وحدة ${esc(t.unit)} · ترقيم ${esc(t.numbering_prefix || '—')}</span></div>
            <button class="btn small" data-et="${t.id}">تعديل</button></div>
          <div class="pill-row">${(t.attributes || []).map(a => `<span class="badge info">${esc(a.label)}${a.kind === 'select' ? ' · ' + (a.options || []).join('/') : ''}</span>`).join('') || '<span class="muted small">مفيش خصائص</span>'}</div>
          <div class="row between small muted" style="margin-top:10px">
            <span>${cache.products.filter(p => p.type_id === t.id).length} منتج في النوع ده</span>
            <span>${t.active ? 'نشط' : 'متوقف'}</span>
          </div>
        </div>`).join('')}
      </div>`;
    body.querySelectorAll('[data-et]').forEach(b => b.onclick = () => typeForm(cache.types.find(t => t.id === b.dataset.et), ctx, body));
    body.querySelector('#addT').onclick = () => typeForm(null, ctx, body);
  }

  function typeForm(t, ctx, body) {
    const isNew = !t;
    t = t || { attributes: [], unit: 'قطعة', sort_order: cache.types.length + 1 };
    let attrs = JSON.parse(JSON.stringify(t.attributes || []));
    const m = modal({
      title: isNew ? 'نوع منتج جديد' : 'تعديل النوع',
      body: `<div class="form">
        <div class="f2">
          <label>الاسم<input id="tName" value="${esc(t.name || '')}" placeholder="عطور / ملابس"></label>
          <label>الكود<input id="tCode" value="${esc(t.code || '')}" dir="ltr" placeholder="PERF"></label>
        </div>
        <div class="f2">
          <label>الوحدة الافتراضية<input id="tUnit" value="${esc(t.unit || 'قطعة')}"></label>
          <label>بادئة الترقيم<input id="tPrefix" value="${esc(t.numbering_prefix || '')}" dir="ltr" placeholder="PRF"></label>
        </div>
        <div><b class="small">خصائص النوع</b><div id="attrRows" class="stack" style="margin-top:6px"></div>
          <button class="btn small" id="addAttr" type="button" style="margin-top:8px">+ خاصية</button></div>
      </div>`,
      actions: [
        { label: 'حفظ', cls: 'primary', onClick: async (sh) => {
            const name = sh.querySelector('#tName').value.trim();
            const code = sh.querySelector('#tCode').value.trim().toUpperCase();
            if (!name || !code) { toast('الاسم والكود مطلوبين', 'err'); return true; }
            const patch = {
              name, code, unit: sh.querySelector('#tUnit').value.trim() || 'قطعة',
              numbering_prefix: sh.querySelector('#tPrefix').value.trim() || null,
              attributes: attrs.filter(a => a.key && a.label),
              sort_order: t.sort_order || cache.types.length + 1
            };
            try {
              if (isNew) await API.insert('acc_product_types', patch);
              else await API.update('acc_product_types', { id: 'eq.' + t.id }, patch);
              toast('تم الحفظ', 'ok');
              await load(); paintTypes(body, ctx);
              return false;
            } catch (e) { toast(e.message, 'err'); return true; }
          } },
        { label: 'إلغاء', cls: 'ghost' }
      ]
    });
    const sh = m.el;
    function paintAttrs() {
      const host = sh.querySelector('#attrRows');
      host.innerHTML = attrs.map((a, i) => `<div class="row" style="gap:6px;align-items:flex-end">
        <label style="width:100px">المفتاح<input data-k="${i}" value="${esc(a.key || '')}" dir="ltr" placeholder="size"></label>
        <label class="grow">الاسم الظاهر<input data-l="${i}" value="${esc(a.label || '')}" placeholder="المقاس"></label>
        <label style="width:110px">النوع<select data-kind="${i}">
          ${['text', 'select', 'number'].map(k => `<option value="${k}" ${a.kind === k ? 'selected' : ''}>${k === 'text' ? 'نص' : k === 'select' ? 'اختيار' : 'رقم'}</option>`).join('')}
        </select></label>
        <label class="grow">الاختيارات (بفاصلة)<input data-o="${i}" value="${esc((a.options || []).join(','))}" dir="ltr"></label>
        <button class="btn small" data-d="${i}" type="button">✕</button>
      </div>`).join('') || '<p class="small muted">مفيش خصائص — النوع ده هياخد اسم وسعر ومخزون بس.</p>';
      host.querySelectorAll('[data-k]').forEach(el => el.onchange = () => { attrs[+el.dataset.k].key = el.value.trim(); });
      host.querySelectorAll('[data-l]').forEach(el => el.onchange = () => { attrs[+el.dataset.l].label = el.value.trim(); });
      host.querySelectorAll('[data-kind]').forEach(el => el.onchange = () => { attrs[+el.dataset.kind].kind = el.value; });
      host.querySelectorAll('[data-o]').forEach(el => el.onchange = () => { attrs[+el.dataset.o].options = el.value.split(',').map(s => s.trim()).filter(Boolean); });
      host.querySelectorAll('[data-d]').forEach(el => el.onclick = () => { attrs.splice(+el.dataset.d, 1); paintAttrs(); });
    }
    sh.querySelector('#addAttr').onclick = () => { attrs.push({ key: '', label: '', kind: 'text', options: [] }); paintAttrs(); };
    paintAttrs();
  }

  // ---------------- moves ----------------
  function paintMoves(body) {
    body.innerHTML = `
      <div class="table-wrap">
        <table class="t"><thead><tr><th>التاريخ</th><th>المنتج</th><th>النوع</th><th>الكمية</th><th>تكلفة الوحدة</th><th>المرجع</th></tr></thead>
        <tbody>${cache.moves.map(m => `<tr>
          <td class="num">${date(m.move_date)}</td>
          <td>${esc((m.product && m.product.name) || '—')}</td>
          <td>${esc({ opening: 'افتتاحي', purchase: 'شراء', sale: 'بيع', adjust: 'تسوية', return_in: 'مرتجع داخل', return_out: 'مرتجع خارج' }[m.kind] || m.kind)}</td>
          <td class="money"><span class="badge ${Number(m.qty) >= 0 ? 'ok' : 'mute'}">${Number(m.qty) >= 0 ? '+' : ''}${qfmt(m.qty)}</span></td>
          <td class="money">${money(m.unit_cost)}</td>
          <td class="small muted">${esc(m.note || m.ref_type || '')}</td>
        </tr>`).join('') || UI.emptyRow(6, 'مفيش حركات')}</tbody></table>
      </div>`;
  }

  return { render };
})();
