/* =========================================================
   一句话录入解析器
   "蓝桥杯 省一 2025.4"  ->  { contest:蓝桥杯, level:省级, rank:一等奖, date:2025-04 }
   原则：只做猜测，结果必须由用户确认后才入库
   ========================================================= */
(function () {
  'use strict';

  /* 竞赛白名单：命中即归一成标准名 */
  const CONTESTS = [
    ['ICPC',      /\bICPC\b|国际大学生程序设计竞赛|ACM[\s-]*ICPC/i],
    ['CCPC',      /\bCCPC\b|中国大学生程序设计竞赛/i],
    ['蓝桥杯',     /蓝桥杯|LANQIAO|lanqiao/i],
    ['天梯赛',     /天梯赛|\bGPLT\b/i],
    ['数学建模',   /数学建模|数模|美赛|\bMCM\b|\bICM\b/i],
    ['挑战杯',     /挑战杯/i],
    ['互联网+',    /互联网\s*\+|互联网加|互联网\+/],
    ['大创',       /大创|大学生创新创业/],
    ['睿抗',       /睿抗|ROBOCOM|robocom/i],
    ['百度之星',   /百度之星/i],
    ['传智杯',     /传智杯/i],
    ['码蹄杯',     /码蹄杯|MATIJI|matiji/i],
    ['CSP',       /\bCSP\b|CCF[\s-]*CSP/i],
    ['PAT',       /\bPAT\b/i],
    ['外研社',     /外研社|国才杯/i],
    ['全国大学生数学竞赛', /全国大学生数学竞赛/]
  ];

  /* 级别：先判国家级，避免"国家"被"省"规则抢走 */
  const LEVELS = [
    ['国家级', /国家级|国赛|国一|国二|国三|全国|国家/],
    ['省级',   /省级|省赛|省一|省二|省三|省部级|全省/],
    ['市级',   /市级|市赛|全市/],
    ['校级',   /校级|校赛|全校/]
  ];

  /* 等次：只看"等次"词，金银铜交给奖牌 */
  const RANKS = [
    ['特等奖', /特等奖|特等/],
    ['一等奖', /一等奖|一等|省一|国一|市一|校一/],
    ['二等奖', /二等奖|二等|省二|国二|市二|校二/],
    ['三等奖', /三等奖|三等|省三|国三|市三|校三/],
    ['优秀奖', /优秀奖|优胜奖/]
  ];

  const MEDALS = [
    ['金奖', /金牌|金奖/],
    ['银奖', /银牌|银奖/],
    ['铜奖', /铜牌|铜奖/]
  ];

  const CERT_RE  = /证书|资格|认证|等级考试|四级|六级|\bCET[-\s]?\d|普通话|计算机[一二三]级|教师资格|雅思|托福|\bIELTS\b|\bTOEFL\b/i;
  const HONOR_RE = /奖学金|优秀|标兵|三好|先进|荣誉|称号|干部|五四|劳模/;

  /* 名称里的口语缩写，展开成人话
     注意 (?!等)：避免把「校一等奖学金」误改成「校赛一等奖等奖学金」 */
  const EXPAND = [
    [/省一(?!等)/g, '省赛一等奖'], [/省二(?!等)/g, '省赛二等奖'], [/省三(?!等)/g, '省赛三等奖'],
    [/国一(?!等)/g, '国赛一等奖'], [/国二(?!等)/g, '国赛二等奖'], [/国三(?!等)/g, '国赛三等奖'],
    [/市一(?!等)/g, '市赛一等奖'], [/校一(?!等)/g, '校赛一等奖']
  ];

  /* 竞赛的默认级别：只在没写级别时兜底 */
  const CONTEST_LEVEL = {
    'ICPC': '国家级', 'CCPC': '国家级', '挑战杯': '国家级', '数学建模': '国家级',
    '互联网+': '国家级', '大创': '国家级', '百度之星': '国家级', '睿抗': '国家级',
    '码蹄杯': '国家级', 'CSP': '国家级', 'PAT': '国家级', '外研社': '国家级',
    '全国大学生数学竞赛': '国家级', '天梯赛': '省级', '蓝桥杯': '省级'
  };

  function halfWidth(s) {
    return String(s || '')
      .replace(/[\uFF01-\uFF5E]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
      .replace(/\u3000/g, ' ');
  }

  function norm(s) {
    return halfWidth(s).replace(/\s+/g, ' ').trim();
  }

  function extractDate(text) {
    let m = text.match(/(20\d{2})\s*[.\-\/年]\s*(\d{1,2})(?!\d)/);
    if (m) {
      const mo = parseInt(m[2], 10);
      if (mo >= 1 && mo <= 12) {
        return { date: m[1] + '-' + String(mo).padStart(2, '0'), hit: m[0] };
      }
    }
    m = text.match(/(20\d{2})(0[1-9]|1[0-2])(?!\d)/);
    if (m) return { date: m[1] + '-' + m[2], hit: m[0] };

    m = text.match(/(20\d{2})\s*年?/);
    if (m) return { date: m[1], hit: m[0] };

    return { date: '', hit: '' };
  }

  function pick(rules, text) {
    for (const [value, re] of rules) {
      const m = text.match(re);
      if (m) return { value, hit: m[0] };
    }
    return { value: '', hit: '' };
  }

  function expandName(s) {
    let out = s;
    EXPAND.forEach(([re, to]) => { out = out.replace(re, to); });
    return out.replace(/\s+/g, ' ').trim();
  }

  /**
   * 解析一句话
   * @returns {{name,category,level,contest,rank,medal,date,matched:string[],raw:string,ok:boolean}}
   */
  function parse(raw) {
    const text = norm(raw);
    const out = {
      name: '', category: 'award', level: '', contest: '',
      rank: '', medal: '', date: '', matched: [], raw: text, ok: false
    };
    if (!text) return out;

    /* 时间 */
    const d = extractDate(text);
    out.date = d.date;
    if (d.date) out.matched.push('时间：' + d.date.replace('-', '.'));

    /* 竞赛 */
    const c = pick(CONTESTS, text);
    out.contest = c.value;
    if (c.value) out.matched.push('竞赛：' + c.value);

    /* 级别 */
    const l = pick(LEVELS, text);
    out.level = l.value;
    if (l.value) out.matched.push('级别：' + l.value);

    /* 等次 / 奖牌 */
    const r = pick(RANKS, text);
    out.rank = r.value;
    if (r.value) out.matched.push('等次：' + r.value);

    const md = pick(MEDALS, text);
    out.medal = md.value;
    if (md.value) out.matched.push('奖牌：' + md.value);

    /* 类型 */
    if (CERT_RE.test(text))       out.category = 'cert';
    else if (HONOR_RE.test(text)) out.category = 'honor';
    else                          out.category = 'award';
    out.matched.push('类型：' + ({ award: '竞赛奖项', cert: '资格证书', honor: '荣誉证书' })[out.category]);

    /* 级别兜底：先看竞赛默认级别，再按类型兜底 */
    if (!out.level) {
      out.level = (out.category === 'award' && CONTEST_LEVEL[out.contest])
        ? CONTEST_LEVEL[out.contest]
        : out.category === 'cert' ? '国家级'
        : '校级';
    }

    /* 名称：去掉时间后的原文；太短就用「竞赛 + 等次」拼一个 */
    let name = text;
    if (d.hit) name = name.replace(d.hit, ' ');
    name = expandName(name).replace(/^[\s,，、·]+|[\s,，、·]+$/g, '');

    if (name.length < 2) {
      name = [out.contest, out.rank || out.medal].filter(Boolean).join(' ');
    }
    out.name = name || text;
    out.ok = true;

    return out;
  }

  window.AF = window.AF || {};
  window.AF.parse = parse;
  window.AF.CONTEST_NAMES = CONTESTS.map(x => x[0]);
})();
