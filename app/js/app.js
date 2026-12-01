/* =========================================================
   获奖档案 · 主逻辑
   记录增删改查 / 一句话录入 / 概览 / 统计 / 输出 / 设置
   ========================================================= */
(function () {
  'use strict';

  const db     = window.AF.db;
  const parse  = window.AF.parse;
  const charts = window.AF.charts;
  const out    = window.AF.output;

  const CAT_LABEL   = { award: '竞赛', cert: '证书', honor: '荣誉' };
  const CAT_FULL    = { award: '竞赛奖项', cert: '资格证书', honor: '荣誉证书' };
  const LEVEL_CLASS = { '国家级': 'guo', '省级': 'sheng', '市级': 'shi', '校级': 'xiao' };
  const LEVEL_ORDER = ['国家级', '省级', '市级', '校级'];
  const CAT_ORDER   = ['award', 'cert', 'honor'];
  const VIEW_TITLE  = { overview: '概览', records: '记录', stats: '统计', output: '输出', settings: '设置' };
  const THEME_KEY   = 'af.theme';
  const VERSION     = 'v0.2';

  const state = {
    records: [],
    view: 'overview',
    filter: { cat: '', level: '', year: '', q: '' },
    editId: null,
    resumeStyle: 'compact'
  };

  /* ---------------- 工具 ---------------- */
  const $  = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }
  const uid = () => 'rec_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const yearOf = d => (String(d || '').match(/^(\d{4})/) || [])[1] || '';
  const fmtDate = d => String(d || '').replace('-', '.');
  const nowYear = () => String(new Date().getFullYear());

  function normDate(v) {
    v = String(v || '').trim().replace(/[年月\/]/g, '.').replace(/日/g, '');
    if (!v) return '';
    const m = v.match(/(\d{4})\s*[.\-]?\s*(\d{1,2})?/);
    if (!m) return '';
    const y = m[1];
    let mo = m[2] ? parseInt(m[2], 10) : 0;
    if (!(mo >= 1 && mo <= 12)) mo = 0;
    return mo ? y + '-' + String(mo).padStart(2, '0') : y;
  }

  function byDateDesc(a, b) {
    const da = a.date || '', db_ = b.date || '';
    if (!da && !db_) return (b.updatedAt || 0) - (a.updatedAt || 0);
    if (!da) return 1;
    if (!db_) return -1;
    if (da === db_) return (b.updatedAt || 0) - (a.updatedAt || 0);
    return da < db_ ? 1 : -1;
  }

  function getProfile() {
    try { return JSON.parse(localStorage.getItem('af.profile') || '{}') || {}; }
    catch (e) { return {}; }
  }

  /* ---------------- Toast ---------------- */
  let toastTimer = null;
  function toast(msg, ms, action) {
    const el = $('#toast');
    el.innerHTML = '';
    const span = document.createElement('span');
    span.textContent = msg;
    el.appendChild(span);
    if (action) {
      const btn = document.createElement('button');
      btn.className = 'tbtn';
      btn.textContent = action.label;
      btn.onclick = () => { el.classList.remove('show'); action.fn(); };
      el.appendChild(btn);
    }
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms || 2200);
  }

  /* ---------------- 主题 ---------------- */
  let themePref = 'auto';

  function resolveTheme(pref) {
    if (pref === 'dark') return 'dark';
    if (pref === 'light') return 'light';
    return (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }

  function applyTheme(pref) {
    themePref = pref;
    const resolved = resolveTheme(pref);
    document.documentElement.setAttribute('data-theme', resolved);
    const btn = $('#btnTheme');
    if (btn) btn.textContent = resolved === 'dark' ? '☀' : '☾';
    $$('#themeSeg button').forEach(b => b.classList.toggle('on', b.dataset.theme === pref));
    try { localStorage.setItem(THEME_KEY, pref); } catch (e) {}
  }

  function initTheme() {
    let pref = 'auto';
    try { pref = localStorage.getItem(THEME_KEY) || 'auto'; } catch (e) {}
    applyTheme(pref);
    if (window.matchMedia) {
      const mq = matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => { if (themePref === 'auto') applyTheme('auto'); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  }

  /* ---------------- 问候 + 励志句 ---------------- */
  const QUOTES = [
    '日拱一卒，功不唐捐。',
    '怕什么真理无穷，进一寸有一寸的欢喜。',
    '不是因为看到希望才坚持，而是坚持了才看到希望。',
    '所有的一鸣惊人，其实都是厚积薄发。',
    '记录不是为了证明过去，是为了看见自己在往前走。',
    '慢慢来，比较快。',
    '做难而正确的事。',
    '成绩会过期，能力不会。',
    '你现在写下的每一行记录，都是未来简历上的一行字。',
    '不怕慢，就怕站。',
    '熬过无人问津的日子，才配得上诗和远方。',
    '把每一次失败也记下来，它是档案里最诚实的一页。',
    '别人看到的是奖状，你记得的是那些改到凌晨的代码。',
    '今天多写一道题，明年少说一句「早知道」。'
  ];

  let quoteOffset = 0;

  function renderQuote() {
    const now = new Date();
    const seed = now.getFullYear() * 372 + (now.getMonth() + 1) * 31 + now.getDate();
    $('#quote').textContent = QUOTES[Math.abs(seed + quoteOffset) % QUOTES.length];
  }

  function renderHero() {
    const p = getProfile();
    const now = new Date();
    const h = now.getHours();
    const g = h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 13 ? '中午好' : h < 18 ? '下午好' : '晚上好';
    const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()];

    const greet = $('#greet');
    greet.textContent = g + (p.name ? '，' + p.name : '');
    const span = document.createElement('span');
    span.textContent = `${now.getMonth() + 1} 月 ${now.getDate()} 日 · 周${week}`;
    greet.appendChild(span);

    renderQuote();
  }

  /* ---------------- 资料 / 导航 ---------------- */
  function renderProfile() {
    const p = getProfile();
    const bits = [p.name, p.school, p.major].filter(Boolean);
    $('#pageSub').textContent = bits.length ? bits.join(' · ') : '个人获奖与证书档案';
    $('#avatar').textContent = (p.name || '我').trim().slice(0, 1);
    $('#setName').value = p.name || '';
    $('#setSchool').value = p.school || '';
    $('#setMajor').value = p.major || '';
    renderHero();
  }

  function renderNav() {
    $('#navCount').textContent = state.records.length;
  }

  /* ---------------- 概览 ---------------- */
  function renderStats() {
    const all = state.records;
    const year = nowYear();
    const todo = all.filter(r => !r.contest).length;
    $('#statTotal').textContent = all.length;
    $('#statNational').textContent = all.filter(r => r.level === '国家级').length;
    $('#statYear').textContent = all.filter(r => yearOf(r.date) === year).length;
    $('#statTodo').innerHTML = todo + '<em>条</em>';
  }

  function renderMatrix() {
    let html = '';
    const colTotals = {};
    LEVEL_ORDER.forEach(lv => { colTotals[lv] = 0; });
    let grand = 0;

    CAT_ORDER.forEach(cat => {
      const list = state.records.filter(r => r.category === cat);
      let rowTotal = 0;
      const tds = LEVEL_ORDER.map(lv => {
        const n = list.filter(r => r.level === lv).length;
        rowTotal += n;
        colTotals[lv] += n;
        return `<td class="${n === 0 ? 'zero' : ''}">${n}</td>`;
      }).join('');
      grand += rowTotal;
      html += `<tr><td>${CAT_FULL[cat]}</td>${tds}</tr>`;
    });

    $('#matrixBody').innerHTML = html;
    $('#matrixFoot').innerHTML =
      `<tr><td>合计</td>${LEVEL_ORDER.map(lv => `<td>${colTotals[lv]}</td>`).join('')}</tr>`;
    $('#matrixHint').textContent = '共 ' + grand + ' 条';
  }

  function renderBars() {
    const counts = new Map();
    state.records.forEach(r => {
      const y = yearOf(r.date);
      if (y) counts.set(y, (counts.get(y) || 0) + 1);
    });
    if (!counts.size) {
      $('#barsBox').innerHTML = '';
      $('#barsHint').textContent = '—';
      return;
    }
    let years = [...counts.keys()].sort();
    if (years.length > 7) years = years.slice(-7);
    const max = Math.max(...years.map(y => counts.get(y) || 0), 1);
    $('#barsBox').innerHTML = years.map(y => {
      const n = counts.get(y) || 0;
      return `<div class="bar"><div class="num">${n}</div>` +
             `<div class="col" style="height:${Math.max(Math.round((n / max) * 100), 4)}%"></div>` +
             `<div class="lb">${y.slice(2)}</div></div>`;
    }).join('');
    $('#barsHint').textContent = years[0] + ' — ' + years[years.length - 1];
  }

  function renderTimeline() {
    const box = $('#timelineBox');
    if (!state.records.length) { box.innerHTML = ''; $('#tlHint').textContent = ''; return; }

    const groups = new Map();
    state.records.slice().sort(byDateDesc).forEach(r => {
      const y = yearOf(r.date) || '未知';
      if (!groups.has(y)) groups.set(y, []);
      groups.get(y).push(r);
    });

    const years = [...groups.keys()].sort((a, b) => (a === '未知' ? 1 : b === '未知' ? -1 : b - a));
    let html = '';
    let shown = 0;

    years.forEach(y => {
      if (shown >= 5) return;
      const list = groups.get(y);
      html += `<div class="tl-head"><b>${esc(y)}${y === '未知' ? '' : ' 年'}</b>` +
              `<span class="sum">${list.length} 条</span><div class="rule"></div></div>`;
      list.slice(0, 5).forEach(r => {
        const label = [r.level, r.rank || r.medal].filter(Boolean).join(' · ') || CAT_LABEL[r.category] || '';
        const showContest = r.contest && String(r.name || '').indexOf(r.contest) === -1;
        html += `<div class="tl-row" data-id="${r.id}">` +
                  `<div class="m">${esc(fmtDate(r.date) || '—')}</div>` +
                  `<div class="t">${esc(r.name)}${showContest ? '<i>' + esc(r.contest) + '</i>' : ''}</div>` +
                  `<div class="chipwrap"><span class="chip ${LEVEL_CLASS[r.level] || 'cat'}">${esc(label)}</span></div>` +
                `</div>`;
      });
      shown++;
    });

    box.innerHTML = html;
    $('#tlHint').textContent = state.records.length + ' 条成果';
  }

  function renderOnboard() {
    const empty = state.records.length === 0;
    $('#onboard').hidden = !empty;
    $('#ovCols').hidden = empty;
    $('#ovTl').hidden = empty;
  }

  /* ---------------- 记录 ---------------- */
  function visibleRecords() {
    const { cat, level, year, q } = state.filter;
    const qq = q.trim().toLowerCase();
    return state.records.filter(r => {
      if (cat && r.category !== cat) return false;
      if (level && r.level !== level) return false;
      if (year && yearOf(r.date) !== year) return false;
      if (qq) {
        const hay = [r.name, r.contest, r.desc, r.level, r.rank, (r.tags || []).join(' ')]
          .filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(qq)) return false;
      }
      return true;
    }).sort(byDateDesc);
  }

  function renderRecords() {
    const list = visibleRecords();
    const table = $('#recTableBody').closest('table');

    $('#recTableBody').innerHTML = list.map(r => {
      const label = [r.level, r.rank || r.medal].filter(Boolean).join(' · ');
      return `<tr data-id="${r.id}" class="${r.attachment ? 'has-att' : ''}">
        <td><div class="nm">${esc(r.name)}${r.desc ? `<small>${esc(r.desc)}</small>` : ''}</div></td>
        <td><span class="chip cat">${CAT_LABEL[r.category] || '其他'}</span></td>
        <td><span class="chip ${LEVEL_CLASS[r.level] || 'cat'}">${esc(label || '—')}</span></td>
        <td>${esc(r.contest || '—')}</td>
        <td class="num">${esc(fmtDate(r.date) || '—')}</td>
        <td>
          <div class="acts">
            ${r.attachment ? '<button class="mini-btn" data-act="view" title="查看证书原图">查看原图</button>' : ''}
            <button class="icon-btn" data-act="edit" title="编辑">✎</button>
            <button class="icon-btn del" data-act="del" title="删除">✕</button>
          </div>
        </td>
      </tr>`;
    }).join('');

    $('#recCount').textContent = list.length + ' 条';
    $('#recEmpty').hidden = list.length > 0;
    table.hidden = list.length === 0;

    const years = [...new Set(state.records.map(r => yearOf(r.date)).filter(Boolean))].sort().reverse();
    const cur = state.filter.year;
    $('#filterYear').innerHTML = '<option value="">全部年份</option>' +
      years.map(y => `<option value="${y}"${y === cur ? ' selected' : ''}>${y} 年</option>`).join('');

    $$('#filterCat .fchip').forEach(b => b.classList.toggle('on', b.dataset.cat === state.filter.cat));
    $$('#filterLevel .fchip').forEach(b => b.classList.toggle('on', b.dataset.level === state.filter.level));
  }

  /* ---------------- 统计页 ---------------- */
  function renderStatsPage() {
    const rs = state.records;
    const empty = rs.length === 0;

    $('#stAward').textContent = rs.filter(r => r.category === 'award').length;
    $('#stCert').textContent  = rs.filter(r => r.category === 'cert').length;
    $('#stHonor').textContent = rs.filter(r => r.category === 'honor').length;

    const yearsSet = new Set(rs.map(r => yearOf(r.date)).filter(Boolean));
    $('#stYears').innerHTML = yearsSet.size + '<em>年</em>';

    $('#statsEmpty').hidden = !empty;
    const body = $('#statsBody');
    if (body) body.hidden = empty;
    if (empty) return;

    /* 年度趋势 */
    const years = [...yearsSet].sort();
    const pts = years.map(y => ({ label: y.slice(2), value: rs.filter(r => yearOf(r.date) === y).length }));
    charts.trend($('#chTrend'), pts);
    $('#trendHint').textContent = years.length ? years[0] + ' — ' + years[years.length - 1] : '';

    /* 类型占比 */
    const parts = [
      { label: '竞赛', value: rs.filter(r => r.category === 'award').length, color: 'var(--guo)' },
      { label: '证书', value: rs.filter(r => r.category === 'cert').length,  color: 'var(--shi)' },
      { label: '荣誉', value: rs.filter(r => r.category === 'honor').length, color: 'var(--xiao)' }
    ];
    charts.donut($('#chDonut'), parts);
    $('#donutHint').textContent = rs.length + ' 条';

    /* 级别分布 */
    charts.hbars($('#hbLevel'), LEVEL_ORDER.map(lv => ({
      label: lv, value: rs.filter(r => r.level === lv).length, cls: 'lv-' + LEVEL_CLASS[lv]
    })));

    /* 竞赛分布 top 6 */
    const map = new Map();
    rs.forEach(r => {
      if (r.category !== 'award') return;
      const k = r.contest || '未填写';
      map.set(k, (map.get(k) || 0) + 1);
    });
    const top = [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
      .map(([label, value]) => ({ label, value }));
    charts.hbars($('#hbContest'), top);
    $('#hbContestHint').textContent = map.size ? '共 ' + map.size + ' 个竞赛' : '';

    /* 年 × 月 */
    charts.heat($('#heatBox'), [...yearsSet].sort().reverse(), (y, m) => {
      const key = y + '-' + String(m).padStart(2, '0');
      return rs.filter(r => r.date === key).length;
    });
  }

  /* ---------------- 输出页 ---------------- */
  function renderOutputPage() {
    const rs = state.records;
    const empty = rs.length === 0;
    $('#outEmpty').hidden = !empty;
    const body = $('#outBody');
    if (body) body.hidden = empty;

    $('#resumeCount').textContent = rs.length ? rs.length + ' 条' : '';

    const list = out.sorted(rs).slice(0, 50);
    $('#resumePrev').innerHTML = list.length
      ? list.map(r => {
          const lv = [r.level, r.rank || r.medal].filter(Boolean).join('·');
          return `<div class="ln">
            <span class="d">${esc(fmtDate(r.date) || '—')}</span>
            <span class="t">${esc(r.name)}</span>
            <span class="c">${esc(lv)}</span>
          </div>` + (state.resumeStyle === 'detail' && r.desc
            ? `<div class="ln"><span class="d"></span><span class="desc">${esc(r.desc)}</span></div>` : '');
        }).join('')
      : '<p class="hint" style="color:var(--faint);font-size:12px;padding:8px 0">还没有记录</p>';

    $('#csvHint').textContent = rs.length ? `将导出 ${rs.length} 条记录` : '暂无记录';
  }

  function renderSettings() {
    $('#setCount').textContent = state.records.length + ' 条记录';
    $('#aboutVer').textContent = VERSION + ' · ' + (db.storageMode() === 'idb' ? 'IndexedDB' : 'localStorage');
  }

  function renderAll() {
    renderNav();
    renderStats();
    renderMatrix();
    renderBars();
    renderTimeline();
    renderOnboard();
    renderRecords();
    renderStatsPage();
    renderOutputPage();
    renderSettings();
  }

  /* ---------------- 弹层 ---------------- */
  const dlg = $('#dlgEdit');

  function fillContestList() {
    const set = new Set(window.AF.CONTEST_NAMES || []);
    state.records.forEach(r => { if (r.contest) set.add(r.contest); });
    $('#contestList').innerHTML = [...set].map(c => `<option value="${esc(c)}">`).join('');
  }

  function fillForm(src) {
    src = src || {};
    $('#fName').value    = src.name || '';
    $('#fCat').value     = src.category || 'award';
    $('#fLevel').value   = src.level || '校级';
    $('#fContest').value = src.contest || '';
    $('#fRank').value    = src.rank || '';
    $('#fMedal').value   = src.medal || '';
    $('#fDate').value    = fmtDate(src.date) || '';
    $('#fDesc').value    = src.desc || '';
    $('#fTags').value    = (src.tags || []).join(', ');
  }

  function showHint(prefill) {
    const hint = $('#dlgHint');
    if (prefill && prefill.matched && prefill.matched.length) {
      hint.hidden = false;
      hint.textContent = '已解析 → ' + prefill.matched.join(' · ') + '（可直接改）';
    } else {
      hint.hidden = true;
      hint.textContent = '';
    }
  }

  /* ---------- 证书原图：新增/编辑时上传，点「查看原图」才显示 ---------- */
  const attState = { pending: null, remove: false };

  function setAttachmentUI(rec) {
    attState.pending = null;
    attState.remove = false;

    const has = !!(rec && rec.attachment);
    $('#btnAttachClear').hidden = !has;
    $('#btnAttachView').hidden = !has;
    $('#btnAttach').textContent = has ? '更换图片' : '上传图片';
    $('#attName').textContent = has ? (rec.attachment.name || '已上传') : '未上传';
  }

  const dlgView = $('#dlgView');
  let viewUrl = null;

  function releaseViewUrl() {
    if (viewUrl) { URL.revokeObjectURL(viewUrl); viewUrl = null; }
  }

  function showViewer(blob, title, meta, filename) {
    releaseViewUrl();
    viewUrl = URL.createObjectURL(blob);

    const img = $('#viewImg');
    const err = $('#viewErr');
    err.hidden = true;
    img.hidden = false;
    img.onload = () => { err.hidden = true; img.hidden = false; };
    img.onerror = () => {
      img.hidden = true;
      err.hidden = false;
      $('#viewErrText').textContent = '这张图片浏览器打不开' + (filename ? '：' + filename : '');
    };
    img.src = viewUrl;
    img.dataset.filename = filename || '证书原件';

    $('#viewTitle').textContent = title || '证书原件';
    $('#viewMeta').textContent = meta || '';
    dlgView.showModal();
  }

  async function openRecordViewer(rec) {
    if (!rec || !rec.attachment) { toast('这条记录没有上传原图'); return; }

    let blob = null;
    try { blob = await db.getFile(rec.id); } catch (e) { console.error(e); }
    if (!blob) { toast('原件丢失了，可能清过浏览器数据'); return; }

    const meta = [
      rec.attachment.name,
      (blob.size / 1024 / 1024).toFixed(2) + ' MB',
      fmtDate(rec.date)
    ].filter(Boolean).join(' · ');

    showViewer(blob, rec.name, meta, rec.attachment.name);
  }

  function openPendingViewer() {
    const f = attState.pending;
    showViewer(f, '证书原图（未保存）', f.name + ' · ' + (f.size / 1024 / 1024).toFixed(2) + ' MB', f.name);
  }

  function closeViewer() {
    if (dlgView.open) dlgView.close();
    $('#viewImg').removeAttribute('src');
    $('#viewErr').hidden = true;
    $('#viewImg').hidden = false;
    releaseViewUrl();
  }

  function downloadOriginal() {
    if (!viewUrl) return;
    const a = document.createElement('a');
    a.href = viewUrl;
    a.download = $('#viewImg').dataset.filename || '证书原件';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function openEditor(rec, prefill) {
    state.editId = rec ? rec.id : null;
    $('#dlgTitle').textContent = rec ? '编辑记录' : '新增记录';
    $('#btnDeleteInDlg').hidden = !rec;

    fillForm(rec || prefill || {});
    setAttachmentUI(rec);
    showHint(prefill);
    fillContestList();
    if (dlg.open) dlg.close();
    dlg.showModal();
    setTimeout(() => { $('#fName').focus(); $('#fName').select(); }, 30);
  }

  function closeEditor() {
    state.editId = null;
    dlg.close();
  }

  async function saveRecord() {
    const name = $('#fName').value.trim();
    if (!name) {
      toast('名称不能为空');
      $('#fName').focus();
      return;
    }

    const tags = $('#fTags').value.split(/[,，\s]+/).map(s => s.trim()).filter(Boolean);
    const base = {
      name,
      category:  $('#fCat').value,
      level:     $('#fLevel').value,
      contest:   $('#fContest').value.trim(),
      rank:      $('#fRank').value,
      medal:     $('#fMedal').value,
      date:      normDate($('#fDate').value),
      desc:      $('#fDesc').value.trim(),
      tags,
      updatedAt: Date.now()
    };

    const isEdit = !!state.editId;
    let rec;
    if (state.editId) {
      const old = state.records.find(r => r.id === state.editId) || {};
      rec = Object.assign({}, old, base);
      state.records = state.records.map(r => (r.id === rec.id ? rec : r));
    } else {
      rec = Object.assign({ id: uid(), createdAt: Date.now() }, base);
      state.records.push(rec);
    }

    try {
      if (attState.pending) {
        await db.putFile(rec.id, attState.pending);
        rec.attachment = {
          name: attState.pending.name,
          type: attState.pending.type,
          size: attState.pending.size
        };
      } else if (attState.remove && rec.attachment) {
        await db.deleteFile(rec.id);
        rec.attachment = null;
      }
      await db.put(rec);
    } catch (e) {
      console.error(e);
      toast(/quota/i.test(String(e && e.name)) ? '存储空间不足，换张更小的图片试试' : '保存失败，请重试');
      return;
    }

    closeEditor();
    renderAll();
    $('#captureInput').value = '';
    toast(isEdit ? '已更新' : '已保存');
  }

  async function removeRecord(id) {
    const rec = state.records.find(r => r.id === id);
    if (!rec) return;

    /* 撤销时要把原件一起还回来，所以先拿到内存里 */
    let blob = null;
    if (rec.attachment) {
      try { blob = await db.getFile(rec.id); } catch (e) {}
    }

    state.records = state.records.filter(r => r.id !== id);
    try { await db.remove(id); } catch (e) { console.error(e); }
    renderAll();
    toast('已删除「' + rec.name + '」', 6000, {
      label: '撤销',
      fn: async () => {
        state.records.push(rec);
        await db.put(rec);
        if (blob) { try { await db.putFile(rec.id, blob); } catch (e) {} }
        renderAll();
        toast('已恢复');
      }
    });
  }

  /* ---------------- 导入导出 ---------------- */
  function download(text, filename, type) {
    const blob = new Blob([text], { type: type || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  function stamp() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  }

  function exportJson() {
    const payload = {
      app: 'award-file', version: 1,
      exportedAt: new Date().toISOString(),
      records: state.records
    };
    download(JSON.stringify(payload, null, 2), `获奖档案-备份-${stamp()}.json`, 'application/json');
    toast('已导出 ' + state.records.length + ' 条记录（不含原件图片）', 3200);
  }

  async function importJson(file) {
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch (e) {
      toast('文件不是有效的 JSON');
      return;
    }
    const list = Array.isArray(data) ? data : data.records;
    if (!Array.isArray(list)) { toast('文件里没有找到记录'); return; }

    const cleaned = list.map(x => ({
      id: x.id || uid(),
      name: String(x.name || '未命名').slice(0, 200),
      category: ['award', 'cert', 'honor'].includes(x.category) ? x.category : 'award',
      level: LEVEL_ORDER.includes(x.level) ? x.level : '校级',
      contest: x.contest || '',
      rank: x.rank || '',
      medal: x.medal || '',
      date: normDate(x.date || ''),
      desc: x.desc || '',
      tags: Array.isArray(x.tags) ? x.tags : [],
      createdAt: x.createdAt || Date.now(),
      updatedAt: Date.now()
    }));

    await db.bulkPut(cleaned);
    const map = new Map(state.records.map(r => [r.id, r]));
    cleaned.forEach(r => map.set(r.id, r));
    state.records = [...map.values()];
    renderAll();
    toast('已导入 ' + cleaned.length + ' 条（按 id 合并）');
  }

  function exportCsv() {
    if (!state.records.length) { toast('还没有记录'); return; }
    download(out.csv(state.records), `获奖档案-申报表-${stamp()}.csv`, 'text/csv;charset=utf-8');
    toast('已导出 CSV');
  }

  async function copyResume() {
    if (!state.records.length) { toast('还没有记录'); return; }
    const text = out.resumeText(state.records, state.resumeStyle);
    try {
      await navigator.clipboard.writeText(text);
      toast('简历条目已复制');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast('简历条目已复制'); }
      catch (e2) { toast('复制失败，请手动选择'); }
      ta.remove();
    }
  }

  function printDoc() {
    if (!state.records.length) { toast('还没有记录'); return; }
    $('#printArea').innerHTML = out.printDoc(state.records, getProfile());
    setTimeout(() => window.print(), 60);
  }

  async function clearAll() {
    if (!confirm('确定清空全部记录吗？建议先导出备份，此操作不可撤销。')) return;
    await db.clear();
    state.records = [];
    renderAll();
    toast('已清空');
  }

  /* ---------------- 路由 ---------------- */
  function setView(v) {
    if (!VIEW_TITLE[v]) v = 'overview';
    state.view = v;
    $$('.view').forEach(s => { s.hidden = s.id !== 'view-' + v; });
    $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.view === v));
    $('#pageTitle').textContent = VIEW_TITLE[v];
    if (v === 'stats') renderStatsPage();
    if (v === 'output') renderOutputPage();
    window.scrollTo({ top: 0 });
  }

  function route() {
    const v = (location.hash || '#/overview').replace(/^#\/?/, '') || 'overview';
    setView(v);
  }

  /* ---------------- 事件 ---------------- */
  function bind() {
    $('#nav').addEventListener('click', e => {
      const a = e.target.closest('a[data-view]');
      if (!a) return;
      location.hash = '#/' + a.dataset.view;
    });
    window.addEventListener('hashchange', route);

    $('#btnNew').addEventListener('click', () => openEditor(null));
    $('#btnEmptyNew').addEventListener('click', () => openEditor(null));
    $('#obNew').addEventListener('click', () => openEditor(null));
    $('#btnOutNew').addEventListener('click', () => openEditor(null));

    $('#btnTheme').addEventListener('click', () => {
      applyTheme(resolveTheme(themePref) === 'dark' ? 'light' : 'dark');
    });
    $('#themeSeg').addEventListener('click', e => {
      const b = e.target.closest('button[data-theme]');
      if (b) applyTheme(b.dataset.theme);
    });

    $('#quoteNext').addEventListener('click', () => { quoteOffset++; renderQuote(); });

    $('#captureForm').addEventListener('submit', e => {
      e.preventDefault();
      const raw = $('#captureInput').value.trim();
      if (!raw) { openEditor(null); return; }
      const r = parse(raw);
      if (!r.ok) { toast('没看懂，换成表单录入吧'); openEditor(null); return; }
      openEditor(null, r);
    });

    $('#filterCat').addEventListener('click', e => {
      const b = e.target.closest('.fchip'); if (!b) return;
      state.filter.cat = b.dataset.cat;
      renderRecords();
    });
    $('#filterLevel').addEventListener('click', e => {
      const b = e.target.closest('.fchip'); if (!b) return;
      state.filter.level = b.dataset.level;
      renderRecords();
    });
    $('#filterYear').addEventListener('change', e => {
      state.filter.year = e.target.value;
      renderRecords();
    });
    $('#recSearch').addEventListener('input', e => {
      state.filter.q = e.target.value;
      renderRecords();
    });

    $('#recTableBody').addEventListener('click', e => {
      const btn = e.target.closest('button[data-act]');
      const tr = e.target.closest('tr[data-id]');
      if (!tr) return;
      const id = tr.dataset.id;
      if (!btn) {
        const rec = state.records.find(r => r.id === id);
        if (rec) openEditor(rec);
        return;
      }
      if (btn.dataset.act === 'edit') {
        const rec = state.records.find(r => r.id === id);
        if (rec) openEditor(rec);
      } else if (btn.dataset.act === 'view') {
        const rec = state.records.find(r => r.id === id);
        if (rec) openRecordViewer(rec);
      } else if (btn.dataset.act === 'del') {
        removeRecord(id);
      }
    });

    $('#timelineBox').addEventListener('click', e => {
      const row = e.target.closest('.tl-row[data-id]');
      if (!row) return;
      const rec = state.records.find(r => r.id === row.dataset.id);
      if (rec) openEditor(rec);
    });

    $('#btnCancelRecord').addEventListener('click', closeEditor);
    $('#btnCancelRecord2').addEventListener('click', closeEditor);
    $('#btnSaveRecord').addEventListener('click', saveRecord);

    /* 证书原图 */
    $('#btnAttach').addEventListener('click', () => $('#attFile').click());
    $('#attFile').addEventListener('change', e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      if (!/^image\//.test(f.type)) { toast('请选择图片文件（jpg / png 等）'); return; }
      if (f.size > 12 * 1024 * 1024) { toast('图片超过 12MB，请压缩后再上传'); return; }

      attState.pending = f;
      attState.remove = false;
      $('#attName').textContent = f.name + ' · ' + (f.size / 1024 / 1024).toFixed(1) + ' MB';
      $('#btnAttach').textContent = '更换图片';
      $('#btnAttachClear').hidden = false;
      $('#btnAttachView').hidden = false;
    });
    $('#btnAttachView').addEventListener('click', () => {
      if (attState.pending) { openPendingViewer(); return; }
      const rec = state.editId ? state.records.find(r => r.id === state.editId) : null;
      if (rec && rec.attachment) { openRecordViewer(rec); return; }
      toast('还没有上传原图');
    });
    $('#btnAttachClear').addEventListener('click', () => {
      attState.pending = null;
      attState.remove = true;
      $('#attName').textContent = '保存后移除';
      $('#btnAttach').textContent = '上传图片';
      $('#btnAttachClear').hidden = true;
      $('#btnAttachView').hidden = true;
    });

    $('#btnViewClose').addEventListener('click', closeViewer);
    $('#btnViewClose2').addEventListener('click', closeViewer);
    $('#btnViewDownload').addEventListener('click', downloadOriginal);
    dlgView.addEventListener('close', () => { releaseViewUrl(); $('#viewImg').removeAttribute('src'); });
    $('#btnDeleteInDlg').addEventListener('click', async () => {
      const id = state.editId;
      if (!id) return;
      closeEditor();
      await removeRecord(id);
    });
    $('#dlgForm').addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
        e.preventDefault();
        saveRecord();
      }
    });

    ['setName', 'setSchool', 'setMajor'].forEach(id => {
      $('#' + id).addEventListener('input', () => {
        const p = getProfile();
        p[id.replace('set', '').toLowerCase()] = $('#' + id).value.trim();
        localStorage.setItem('af.profile', JSON.stringify(p));
        renderProfile();
      });
    });

    $('#btnExportJson').addEventListener('click', exportJson);
    $('#btnImportJson').addEventListener('click', () => $('#importFile').click());
    $('#importFile').addEventListener('change', async e => {
      const f = e.target.files[0];
      if (!f) return;
      await importJson(f);
      e.target.value = '';
    });
    $('#btnClearAll').addEventListener('click', clearAll);

    $('#resumeStyle').addEventListener('click', e => {
      const b = e.target.closest('button[data-style]');
      if (!b) return;
      state.resumeStyle = b.dataset.style;
      $$('#resumeStyle button').forEach(x => x.classList.toggle('on', x === b));
      renderOutputPage();
    });
    $('#btnCopyResume').addEventListener('click', copyResume);
    $('#btnPrint').addEventListener('click', printDoc);
    $('#btnCsv').addEventListener('click', exportCsv);

    document.addEventListener('keydown', e => {
      if (dlg.open) return;
      const t = e.target;
      if (t && t.tagName && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'n' || e.key === 'N') { e.preventDefault(); openEditor(null); }
      if (e.key === '/') {
        e.preventDefault();
        location.hash = '#/records';
        setTimeout(() => $('#recSearch').focus(), 60);
      }
    });
  }

  /* ---------------- 启动 ---------------- */
  async function boot() {
    initTheme();

    try {
      await db.init();
      state.records = await db.all();
    } catch (e) {
      console.error('读取数据失败', e);
      state.records = [];
    }

    bind();
    route();
    renderAll();
    renderProfile();

    if (!db.storageOk()) {
      $('#railMeta').textContent = '存储不可用 · 仅本次有效';
      toast('当前环境不允许本地存储，数据将无法保存。请用 Chrome / Edge 打开本文件。', 8000);
    } else if (db.storageMode() === 'ls') {
      $('#railMeta').textContent = '兼容存储 · 建议定期导出';
    }
  }

  boot();
})();
