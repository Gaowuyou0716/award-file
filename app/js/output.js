/* =========================================================
   输出：简历条目 / 打印清单 / 申报 CSV
   ========================================================= */
(function () {
  'use strict';

  const CAT     = { award: '竞赛奖项', cert: '资格证书', honor: '荣誉证书' };
  const LEVEL_W = { '国家级': 4, '省级': 3, '市级': 2, '校级': 1 };
  const RANK_W  = { '特等奖': 5, '一等奖': 4, '二等奖': 3, '三等奖': 2, '优秀奖': 1 };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  function fmtDate(d) { return String(d || '').replace('-', '.'); }

  function dateNum(d) {
    const n = Number(String(d || '').replace(/[^0-9]/g, ''));
    return isNaN(n) ? 0 : n;
  }

  /* 简历排序：级别 > 等次 > 时间 */
  function sorted(list) {
    return (list || []).slice().sort((a, b) =>
      (LEVEL_W[b.level] || 0) - (LEVEL_W[a.level] || 0) ||
      (RANK_W[b.rank] || 0) - (RANK_W[a.rank] || 0) ||
      dateNum(b.date) - dateNum(a.date)
    );
  }

  /* 单条简历文本 */
  function line(r, style) {
    const lv = [r.level, r.rank || r.medal].filter(Boolean).join('·');
    let s = (fmtDate(r.date) || '—') + '　' + (r.name || '');
    if (lv) s += '　' + lv;
    if (style === 'detail' && r.desc) s += '\n　　' + r.desc;
    return s;
  }

  function resumeText(list, style) {
    const arr = sorted(list);
    if (!arr.length) return '';
    return arr.map(r => line(r, style)).join('\n');
  }

  /* 申报表 CSV（带 BOM，Excel 打开不乱码） */
  const HEAD = ['名称', '时间', '级别', '类型', '竞赛', '奖项等次', '奖牌等级', '详情'];

  function csv(list) {
    const rows = sorted(list).map(r => [
      r.name || '',
      fmtDate(r.date),
      r.level || '',
      CAT[r.category] || '',
      r.contest || '',
      r.rank || '',
      r.medal || '',
      r.desc || ''
    ]);
    const cell = v => {
      const s = String(v == null ? '' : v);
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return '\uFEFF' + [HEAD].concat(rows).map(r => r.map(cell).join(',')).join('\r\n');
  }

  /* 打印清单 HTML */
  function printDoc(list, profile) {
    const p = profile || {};
    const now = new Date();
    const dateStr = `${now.getFullYear()} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日`;
    const sub = [p.school, p.major].filter(Boolean).map(esc).join(' · ');

    let html = `<h1>${esc(p.name || '成果清单')}</h1>`;
    html += `<div class="pmeta">${sub ? sub + ' · ' : ''}共 ${(list || []).length} 项 · ${dateStr}</div>`;

    [['award', '竞赛奖项'], ['cert', '职业资格证书'], ['honor', '荣誉证书']].forEach(([cat, label]) => {
      const arr = sorted((list || []).filter(r => r.category === cat));
      if (!arr.length) return;
      html += `<h2>${label}（${arr.length}）</h2>`;
      arr.forEach(r => {
        const lv = [r.level, r.rank || r.medal].filter(Boolean).join(' · ');
        html += `<div class="prow">
          <span class="pdate">${esc(fmtDate(r.date) || '—')}</span>
          <span>${esc(r.name)}${r.contest ? '　' + esc(r.contest) : ''}${r.desc ? `<br><span style="color:#777">${esc(r.desc)}</span>` : ''}</span>
          <span class="plv">${esc(lv)}</span>
        </div>`;
      });
    });

    return html;
  }

  window.AF = window.AF || {};
  window.AF.output = { sorted, resumeText, csv, printDoc, fmtDate, line };
})();
