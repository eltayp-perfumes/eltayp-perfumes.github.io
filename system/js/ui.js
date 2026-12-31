// ELTAYP accounting system — UI helpers
const UI = (function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  let CUR = 'ج.م';

  function setCurrency(c) { if (c) CUR = c; }
  function currency() { return CUR; }

  function esc(v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function num(v) {
    const n = Number(v || 0);
    return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  function money(v, withCur) {
    const s = num(v);
    return withCur === false ? s : s + ' ' + CUR;
  }
  function qty(v) {
    const n = Number(v || 0);
    return n.toLocaleString('en-US', { maximumFractionDigits: 3 });
  }
  function date(v) {
    if (!v) return '—';
    const d = typeof v === 'string' ? new Date(v.length <= 10 ? v + 'T00:00:00' : v) : v;
    if (isNaN(d)) return String(v);
    const p = (x) => String(x).padStart(2, '0');
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear();
  }
  function today() {
    const d = new Date();
    const p = (x) => String(x).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function monthStart() {
    const d = new Date();
    const p = (x) => String(x).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-01';
  }
  function daysAgo(n) {
    const d = new Date(); d.setDate(d.getDate() - n);
    const p = (x) => String(x).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function toast(msg, kind) {
    const host = $('#toasts');
    if (!host) return;
    const t = document.createElement('div');
    t.className = 'toast ' + (kind || '');
    t.textContent = msg;
    host.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; }, 2600);
    setTimeout(() => t.remove(), 3000);
  }

  function modal(opts) {
    const host = $('#modalHost');
    const shade = document.createElement('div');
    shade.className = 'modal-shade';
    const actions = (opts.actions || []).map((a, i) =>
      `<button class="btn ${a.cls || ''}" data-act="${i}">${esc(a.label)}</button>`).join('');
    shade.innerHTML = `<div class="modal" role="dialog" aria-modal="true">
      <div class="modal-head"><h3>${esc(opts.title || '')}</h3>
        <button class="iconbtn" data-close aria-label="إغلاق">✕</button></div>
      <div class="modal-body">${opts.body || ''}</div>
      ${actions ? `<div class="modal-foot">${actions}</div>` : ''}
    </div>`;
    host.appendChild(shade);
    const close = () => shade.remove();
    shade.addEventListener('click', (e) => {
      if (e.target === shade || e.target.hasAttribute('data-close')) close();
    });
    (opts.actions || []).forEach((a, i) => {
      const b = shade.querySelector(`[data-act="${i}"]`);
      if (b) b.onclick = async () => {
        const keep = a.onClick ? await a.onClick(shade) : false;
        if (!keep) close();
      };
    });
    if (opts.onMount) opts.onMount(shade);
    return { close, el: shade };
  }

  function confirmBox(title, text, okLabel, danger) {
    return new Promise((resolve) => {
      const m = modal({
        title,
        body: `<p>${esc(text || '')}</p>`,
        actions: [
          { label: okLabel || 'تأكيد', cls: danger ? 'danger' : 'primary', onClick: () => { resolve(true); } },
          { label: 'إلغاء', cls: 'ghost', onClick: () => { resolve(false); } }
        ]
      });
      m.el.addEventListener('click', (e) => { if (e.target === m.el) resolve(false); });
    });
  }

  function badgeStatus(status) {
    const map = {
      paid: ['ok', 'مدفوعة'], partial: ['warn', 'مدفوعة جزئياً'], unpaid: ['bad', 'غير مدفوعة'],
      void: ['mute', 'ملغية'], shipped: ['info', 'خرج للشحن'], delivered: ['ok', 'تم التسليم'],
      pending: ['warn', 'بانتظار الشحن'], returned: ['bad', 'مرتجع'], cancelled: ['mute', 'ملغي']
    };
    const m = map[status] || ['mute', status || '—'];
    return `<span class="badge ${m[0]}">${esc(m[1])}</span>`;
  }

  function kindLabel(kind) {
    return { sale: 'بيع', purchase: 'شراء', sale_return: 'مرتجع بيع', purchase_return: 'مرتجع شراء' }[kind] || kind;
  }
  function methodLabel(m) {
    return { cash: 'نقدي', bank: 'تحويل', wallet: 'محفظة', credit: 'آجل', cod: 'كاش عند الاستلام', courier: 'كورير' }[m] || (m || '—');
  }

  function emptyRow(cols, msg) {
    return `<tr><td colspan="${cols}"><div class="empty">${esc(msg || 'لا يوجد بيانات')}</div></td></tr>`;
  }

  // ---------- charts ----------
  function areaChart(points, opts) {
    opts = opts || {};
    const w = opts.vb || 640, h = opts.height || 180, pad = { t: 12, r: 8, b: 22, l: 8 };
    const vals = points.map(p => Number(p.value) || 0);
    const max = Math.max(1, ...vals);
    const min = Math.min(0, ...vals);
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    const x = i => pad.l + (points.length <= 1 ? iw / 2 : (i * iw) / (points.length - 1));
    const y = v => pad.t + ih - ((v - min) / (max - min || 1)) * ih;
    const line = points.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(Number(p.value) || 0).toFixed(1)).join(' ');
    const area = line + ` L${x(points.length - 1).toFixed(1)} ${pad.t + ih} L${x(0).toFixed(1)} ${pad.t + ih} Z`;
    const ticks = [0, 0.5, 1].map(f => {
      const yy = pad.t + ih - f * ih;
      return `<line class="axis" x1="${pad.l}" y1="${yy}" x2="${w - pad.r}" y2="${yy}" stroke-dasharray="3 4"/>
        <text class="axis-label" x="${pad.l + 2}" y="${yy - 4}">${num(max * f)}</text>`;
    }).join('');
    const labels = points.filter((p, i) => i % Math.ceil(points.length / 6) === 0)
      .map((p) => { const i = points.indexOf(p); return `<text class="axis-label" x="${x(i)}" y="${h - 6}" text-anchor="middle">${esc(p.label)}</text>`; }).join('');
    return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img">
      <defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1f6b62" stop-opacity=".22"/><stop offset="100%" stop-color="#1f6b62" stop-opacity="0"/>
      </linearGradient></defs>
      ${ticks}<path d="${area}" fill="url(#ag)"/><path class="line" d="${line}"/>${labels}</svg>`;
  }

  function hbars(items, opts) {
    opts = opts || {};
    const max = Math.max(1, ...items.map(i => Number(i.value) || 0));
    if (!items.length) return `<div class="empty">لا يوجد بيانات</div>`;
    return items.map((it) => {
      const pct = Math.max(2, Math.round((Number(it.value) || 0) / max * 100));
      return `<div style="margin-bottom:10px">
        <div class="row between small"><span>${esc(it.label)}</span><b class="num">${esc(it.text || num(it.value))}</b></div>
        <div style="height:8px;background:#f0efea;border-radius:99px;overflow:hidden;margin-top:4px">
          <div style="width:${pct}%;height:100%;background:${it.color || '#1f6b62'};border-radius:99px"></div>
        </div></div>`;
    }).join('');
  }

  function barsChart(points, opts) {
    opts = opts || {};
    const w = opts.vb || 640, h = opts.height || 170, pad = { t: 10, r: 8, b: 22, l: 8 };
    const pts = opts.rtl === false ? points.slice() : points.slice().reverse();
    const max = Math.max(1, ...pts.map(p => Number(p.value) || 0));
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    const bw = iw / Math.max(1, pts.length);
    const step = Math.ceil(pts.length / 7);
    return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img">
      <line class="axis" x1="${pad.l}" y1="${pad.t + ih}" x2="${w - pad.r}" y2="${pad.t + ih}"/>
      ${pts.map((p, i) => {
        const v = Number(p.value) || 0, bh = Math.max(0, (ih * v) / max);
        return `<rect class="bar" x="${(pad.l + i * bw + bw * 0.18).toFixed(1)}" y="${(pad.t + ih - bh).toFixed(1)}"
          width="${(bw * 0.64).toFixed(1)}" height="${bh.toFixed(1)}"><title>${esc(p.label)}: ${num(v)}</title></rect>`;
      }).join('')}
      ${pts.map((p, i) => (i % step === 0 ? `<text class="axis-label" x="${(pad.l + i * bw + bw / 2).toFixed(1)}" y="${h - 6}" text-anchor="middle">${esc(p.label)}</text>` : '')).join('')}
    </svg>`;
  }

  // ---------- printing ----------
  function printHTML(html) {
    const f = document.createElement('iframe');
    f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(f);
    const d = f.contentDocument;
    d.open(); d.write(html); d.close();
    setTimeout(() => {
      try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast('الطباعة اتوقفت', 'err'); }
      setTimeout(() => f.remove(), 60000);
    }, 350);
  }

  function printStyles() {
    return `<style>
      @page{size:A4;margin:14mm}
      *{box-sizing:border-box}
      body{font-family:"IBM Plex Sans Arabic",Tahoma,Arial,sans-serif;color:#22313a;direction:rtl;margin:0}
      .d-head{display:flex;justify-content:space-between;gap:20px;border-bottom:2px solid #1f6b62;padding-bottom:12px}
      .d-head h1{font-size:19px;color:#1f6b62;margin:0}
      .d-head .m{font-size:12px;color:#6b7a83;line-height:1.9;text-align:left}
      .d-head .m b{color:#22313a;font-size:14px}
      .d-parties{display:flex;gap:14px;margin:14px 0}
      .d-parties>div{flex:1;border:1px solid #e6e3da;border-radius:8px;padding:10px 12px;font-size:12px;display:grid;gap:2px;min-height:66px;align-content:start}
      .d-parties>div>*{display:block;text-align:right;margin:0;border:0;padding:0}
      .d-parties>div div{font-size:11px;color:#22313a}
      .d-parties span{color:#6b7a83;font-size:11px}
      table{width:100%;border-collapse:collapse;font-size:12px}
      th{background:#e8f1ef;color:#14504a;text-align:right;padding:7px 8px;font-size:11px}
      td{padding:7px 8px;border-bottom:1px solid #f1efe8}
      .sum{margin-top:12px;margin-inline-start:auto;width:300px;font-size:12px}
      .sum .r{display:flex;justify-content:space-between;gap:12px;padding:3px 0;white-space:nowrap}
      body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .sum .r.total{border-top:1px solid #d6d2c6;margin-top:6px;padding-top:6px;font-size:14px;font-weight:700;color:#1f6b62}
      .foot{margin-top:18px;border-top:1px dashed #d6d2c6;padding-top:8px;font-size:11px;color:#6b7a83;text-align:center}
      .stamp{border:2px solid #b3261e;color:#b3261e;padding:2px 12px;border-radius:6px;font-weight:700;display:inline-block;transform:rotate(-5deg)}
    </style>`;
  }

  return {
    $, $$, esc, num, money, qty, date, today, monthStart, daysAgo, setCurrency, currency,
    toast, modal, confirmBox, badgeStatus, kindLabel, methodLabel, emptyRow,
    areaChart, barsChart, hbars, printHTML, printStyles
  };
})();
