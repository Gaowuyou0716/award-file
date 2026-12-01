/* =========================================================
   图表：纯手写 SVG / DOM，无第三方依赖
   颜色全部走 CSS 变量，自动跟随深色模式
   ========================================================= */
(function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  /* ---------- 折线 / 面积图 ---------- */
  function trend(el, points) {
    if (!el) return;
    if (!points || !points.length) { el.innerHTML = ''; return; }

    const W = 640, H = 190;
    const P = { l: 30, r: 18, t: 20, b: 26 };
    const max = Math.max(1, ...points.map(p => p.value));
    const iw = W - P.l - P.r, ih = H - P.t - P.b;

    const X = i => P.l + (points.length === 1 ? iw / 2 : (i * iw) / (points.length - 1));
    const Y = v => P.t + ih - (v / max) * ih;

    const coords = points.map((p, i) => [X(i), Y(p.value)]);
    const line = 'M' + coords.map(c => c[0].toFixed(1) + ',' + c[1].toFixed(1)).join(' L');
    const area = `M${coords[0][0].toFixed(1)},${(P.t + ih).toFixed(1)} L` +
                 coords.map(c => c[0].toFixed(1) + ',' + c[1].toFixed(1)).join(' L') +
                 ` L${coords[coords.length - 1][0].toFixed(1)},${(P.t + ih).toFixed(1)} Z`;

    let grid = '';
    for (let g = 0; g <= 2; g++) {
      const gy = (P.t + ih * (g / 2)).toFixed(1);
      grid += `<line class="ch-gridline" x1="${P.l}" y1="${gy}" x2="${W - P.r}" y2="${gy}"/>`;
    }

    const dots = coords.map(c =>
      `<circle class="ch-dot" cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="3"/>`).join('');
    const vals = points.map((p, i) =>
      `<text class="ch-val" x="${X(i).toFixed(1)}" y="${(Y(p.value) - 10).toFixed(1)}" text-anchor="middle">${p.value}</text>`).join('');
    const labels = points.map((p, i) =>
      `<text class="ch-axis" x="${X(i).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(p.label)}</text>`).join('');

    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      ${grid}
      <path class="ch-area" d="${area}"/>
      <path class="ch-line" d="${line}"/>
      ${dots}${vals}${labels}
    </svg>`;
  }

  /* ---------- 环形图 ---------- */
  function donut(el, parts) {
    if (!el) return;
    const list = (parts || []).filter(p => p.value > 0);
    const total = list.reduce((s, p) => s + p.value, 0);
    if (!total) { el.innerHTML = ''; return; }

    const R = 62, C = 2 * Math.PI * R, cx = 96, cy = 96, size = 192;
    let off = 0, segs = '';

    list.forEach(p => {
      const len = (p.value / total) * C;
      segs += `<circle class="ch-seg" cx="${cx}" cy="${cy}" r="${R}"
        stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}"
        stroke-dashoffset="${(-off).toFixed(2)}"
        style="stroke:${p.color}"
        transform="rotate(-90 ${cx} ${cy})"/>`;
      off += len;
    });

    const legend = (parts || []).map(p =>
      `<span><i style="background:${p.color}"></i>${esc(p.label)} ${p.value}</span>`).join('');

    el.innerHTML = `<svg viewBox="0 0 ${size} ${size}" style="width:192px;margin:0 auto;display:block">
        <circle class="ch-ring-bg" cx="${cx}" cy="${cy}" r="${R}"/>
        ${segs}
        <text class="ch-cnum" x="${cx}" y="${cy + 4}">${total}</text>
        <text class="ch-clb" x="${cx}" y="${cy + 23}">总记录</text>
      </svg>
      <div class="ch-legend">${legend}</div>`;
  }

  /* ---------- 横向条形图 ---------- */
  function hbars(el, items) {
    if (!el) return;
    const list = items || [];
    if (!list.length) { el.innerHTML = '<p class="hint" style="color:var(--faint);font-size:12px">暂无数据</p>'; return; }
    const max = Math.max(1, ...list.map(i => i.value));

    el.innerHTML = '<div class="hbars">' + list.map(i => `
      <div class="hbar ${i.cls || ''}">
        <div class="lab" title="${esc(i.label)}">${esc(i.label)}</div>
        <div class="track"><div class="fill" style="width:${Math.max((i.value / max) * 100, 2).toFixed(1)}%"></div></div>
        <div class="val">${i.value}</div>
      </div>`).join('') + '</div>';
  }

  /* ---------- 年 × 月热力 ---------- */
  function heat(el, years, get) {
    if (!el) return;
    if (!years.length) { el.innerHTML = ''; return; }

    let max = 1;
    years.forEach(y => { for (let m = 1; m <= 12; m++) max = Math.max(max, get(y, m)); });

    let html = '<table><thead><tr><th class="y"></th>';
    for (let m = 1; m <= 12; m++) html += `<th>${m}</th>`;
    html += '</tr></thead><tbody>';

    years.forEach(y => {
      html += `<tr><th class="y">${y}</th>`;
      for (let m = 1; m <= 12; m++) {
        const v = get(y, m);
        const op = v ? (0.14 + 0.86 * (v / max)) : 0;
        html += `<td title="${y} 年 ${m} 月：${v} 条"><i style="opacity:${op.toFixed(2)}"></i></td>`;
      }
      html += '</tr>';
    });
    html += '</tbody></table>';
    el.innerHTML = html;
  }

  window.AF = window.AF || {};
  window.AF.charts = { trend, donut, hbars, heat };
})();
