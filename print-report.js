/*
 * 1장 보고서(인쇄·PDF 저장)와 보고용 텍스트 리포트, CSV(엑셀) 내려받기 — 트랙2 계산기 공용 모듈 (print-report 0008)
 *
 * - 화면의 입력값과 계산 결과를 그대로 읽어 (1) 거래처·상사 보고용 텍스트, (2) 인쇄 전용 1장 시트,
 *   (3) 품의서·원가표에 붙여 쓸 CSV(UTF-8 BOM, 엑셀에서 한글 그대로) 를 같은 내용으로 만든다(0008).
 * - CSV 는 브라우저 안에서 Blob 으로 만들어 바로 내려받는다(서버 전송·저장 없음). =,+,-,@ 로 시작하는 칸은
 *   엑셀이 수식으로 읽지 않게 앞에 ' 를 붙인다(순수 숫자 -123 같은 값만 그대로). 숫자 칸에는 단위·쉼표를 뺀 값을 따로 적는다.
 * - 계산은 하지 않는다. 각 계산기가 화면에 그린 결과를 옮겨 적기만 한다.
 * - 외부 라이브러리·외부 요청 없음. 입력값을 어디에도 저장하지 않는다(저장소·쿠키·주소 변경 없음).
 * - 출처 주소는 http(s) 로 열렸을 때만, 쿼리·해시(입력값) 없이 경로까지만 적는다.
 *
 * 붙이는 법: 페이지에 <div class="report-bar" id="report-bar" data-print-report></div> 칸을 두고
 *   이 파일을 app 스크립트 다음에 불러온다. 칸의 data-* 로 동작을 고른다.
 *     data-scope   : 보고서에 담을 구역 선택자(기본 ".panel", 숨긴 구역은 뺀다)
 *     data-results : 구역 안 결과 칸 선택자(기본 ".result")
 *     data-sheet   : "off" 면 인쇄 전용 시트를 만들지 않는다(자체 인쇄 양식이 있는 화면)
 *     data-print-btn : 이미 있는 인쇄 버튼 id(있으면 새 인쇄 버튼을 만들지 않고 그 버튼 이름만 바꾼다)
 *   선택자는 "태그", ".클래스", "#아이디", "[속성]" 과 그 조합을 쉼표로 나열하는 것만 지원한다.
 *
 * 브라우저: window.PrintReport  /  Node: require('./print-report.js') (순수 함수 테스트용)
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root) { root.PrintReport = api; api.autoStart(root); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '0008';
  var TXT = {
    ko: {
      print: '1장 보고서 인쇄·PDF 저장',
      copy: '보고용 텍스트 복사',
      preview: '보고서 미리보기(텍스트)',
      copied: '보고서 텍스트를 복사했습니다',
      copyFail: '복사가 막혔습니다. 미리보기 글을 길게 눌러 복사하세요',
      csv: 'CSV(엑셀) 내려받기',
      csvDone: 'CSV 파일을 내려받았습니다(엑셀에서 바로 열림)',
      csvFail: '이 브라우저는 파일 내려받기를 막았습니다. 보고용 텍스트 복사를 이용하세요',
      fileTag: '계산결과',
      colSection: '구역',
      colKind: '구분',
      colName: '항목',
      colValue: '값',
      colNumber: '숫자(단위·쉼표 뺌)',
      kindReport: '보고서',
      kindNote: '참고',
      reportTitle: '계산 결과 보고',
      made: '작성',
      inputs: '입력값',
      results: '계산 결과',
      yes: '예',
      no: '아니오',
      none: '선택 없음',
      empty: '(결과 없음 — 값을 넣으면 채워집니다)',
      note: '참고용 계산 결과입니다. 실제 신고·계약·납품 전에는 담당자·전문가 확인이 필요합니다.',
      privacy: '이 보고서는 브라우저 안에서만 만들었고 입력값은 저장·전송하지 않았습니다.',
      source: '출처',
      hint: '입력값과 결과를 회사·거래처 보고용 1장으로 정리합니다(인쇄 창에서 "PDF로 저장"을 고르면 파일로 남습니다). CSV(엑셀) 내려받기로 같은 내용을 품의서·원가표에 붙여 쓸 수 있습니다. 우리 회사 양식에 맞춘 계산기·보고서가 필요하면 페이지 아래 문의 안내를 이용하세요.'
    },
    en: {
      print: 'Print 1-page report / save PDF',
      copy: 'Copy report text',
      preview: 'Report preview (text)',
      copied: 'Report text copied',
      copyFail: 'Copy was blocked. Long-press the preview text to copy it',
      csv: 'Download CSV (Excel)',
      csvDone: 'CSV file downloaded (opens in Excel)',
      csvFail: 'This browser blocked the download. Use Copy report text instead',
      fileTag: 'results',
      colSection: 'Section',
      colKind: 'Type',
      colName: 'Item',
      colValue: 'Value',
      colNumber: 'Number (no unit or commas)',
      kindReport: 'Report',
      kindNote: 'Note',
      reportTitle: 'Calculation report',
      made: 'Prepared',
      inputs: 'Inputs',
      results: 'Results',
      yes: 'Yes',
      no: 'No',
      none: 'None selected',
      empty: '(No result yet — enter values to fill this in)',
      note: 'For reference only. Check with your accountant, broker or partner before filing, contracting or shipping.',
      privacy: 'This report was made inside your browser; inputs were not stored or sent anywhere.',
      source: 'Source',
      hint: 'Puts your inputs and results on one page for your boss or partner (choose "Save as PDF" in the print dialog to keep a file). Download CSV (Excel) gives the same content for your own spreadsheets. Need a calculator or report in your own company format? See the contact note at the bottom of the page.'
    }
  };

  // ------------------------------------------------------------ 작은 DOM 도우미(브라우저·테스트용 가짜 DOM 공용)
  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, TEMPLATE: 1, NOSCRIPT: 1, BUTTON: 1, SVG: 1, IFRAME: 1, OBJECT: 1, CANVAS: 1 };
  var CONTROL_TAGS = { INPUT: 1, SELECT: 1, TEXTAREA: 1 };
  var SKIP_CLASSES = ['copy-card', 'copy-row', 'actions', 'row-actions', 'examples', 'report-bar', 'pr-sheet', 'toast', 'ad-slot', 'related', 'q-errors'];
  var BLOCK_TAGS = { DIV: 1, P: 1, UL: 1, OL: 1, LI: 1, TABLE: 1, SECTION: 1, ARTICLE: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1,
    DL: 1, DT: 1, DD: 1, FORM: 1, FIELDSET: 1, HEADER: 1, FOOTER: 1, DETAILS: 1, FIGURE: 1, ASIDE: 1, NAV: 1, MAIN: 1, BLOCKQUOTE: 1, PRE: 1, HR: 1, TR: 1 };
  var HEAD_TAGS = { H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1 };

  function clean(s) { return String(s == null ? '' : s).replace(/[\s\u00a0]+/g, ' ').trim(); }
  function tagOf(el) { return el && el.tagName ? String(el.tagName).toUpperCase() : ''; }
  function attr(el, k) { return el && el.getAttribute ? el.getAttribute(k) : null; }
  function hasAttr(el, k) { return !!(el && el.hasAttribute && el.hasAttribute(k)); }
  function hasCls(el, c) { return (' ' + (attr(el, 'class') || '') + ' ').indexOf(' ' + c + ' ') >= 0; }
  // form 안에 name="children" 같은 입력칸이 있으면 form.children 이 그 입력칸을 가리킨다(이름 가림).
  // 그래서 childNodes 를 쓰고, 그것도 요소(가려진 값)면 비어 있는 것으로 본다.
  function nodes(el) {
    var c = el ? el.childNodes : null;
    if (!c || c.nodeType || typeof c.length !== 'number') return [];
    return Array.prototype.slice.call(c);
  }
  function kids(el) { return nodes(el).filter(function (n) { return n && n.nodeType === 1; }); }
  function contains(a, b) { for (var n = b; n; n = n.parentNode) if (n === a) return true; return false; }

  function isSkipped(el) {
    var t = tagOf(el);
    if (!t || SKIP_TAGS[t]) return true;
    if (el.hidden === true || hasAttr(el, 'hidden') || hasAttr(el, 'data-report-skip') || attr(el, 'aria-hidden') === 'true') return true;
    for (var i = 0; i < SKIP_CLASSES.length; i++) if (hasCls(el, SKIP_CLASSES[i])) return true;
    return false;
  }
  // el 부터 stop(포함 안 함)까지 올라가며 숨김·제외 표시가 있으면 true
  function hiddenUp(el, stop) {
    for (var n = el; n && n !== stop && n.nodeType === 1; n = n.parentNode) {
      if (n.hidden === true || hasAttr(n, 'hidden') || hasAttr(n, 'data-report-skip')) return true;
    }
    return false;
  }

  function parseSel(sel) {
    return String(sel || '').split(',').map(function (part) {
      var s = part.trim();
      var m = /^([a-zA-Z][\w-]*)?((?:#[\w-]+|\.[\w-]+|\[[\w-]+(?:="[^"]*")?\])*)$/.exec(s);
      if (!s || !m) throw new Error('지원하지 않는 선택자: ' + part);
      var c = { tag: m[1] ? m[1].toUpperCase() : '', id: '', cls: [], attrs: [] };
      (m[2].match(/#[\w-]+|\.[\w-]+|\[[\w-]+(?:="[^"]*")?\]/g) || []).forEach(function (x) {
        if (x[0] === '#') c.id = x.slice(1);
        else if (x[0] === '.') c.cls.push(x.slice(1));
        else { var am = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(x); c.attrs.push([am[1], am[2]]); }
      });
      return c;
    });
  }
  function matchOne(el, c) {
    if (c.tag && tagOf(el) !== c.tag) return false;
    if (c.id && attr(el, 'id') !== c.id) return false;
    for (var i = 0; i < c.cls.length; i++) if (!hasCls(el, c.cls[i])) return false;
    for (var j = 0; j < c.attrs.length; j++) {
      var a = c.attrs[j];
      if (!hasAttr(el, a[0])) return false;
      if (a[1] !== undefined && attr(el, a[0]) !== a[1]) return false;
    }
    return true;
  }
  function matches(el, sel) {
    var list = typeof sel === 'string' ? parseSel(sel) : sel;
    for (var i = 0; i < list.length; i++) if (matchOne(el, list[i])) return true;
    return false;
  }
  // 맞는 요소 중 가장 바깥 것만(안쪽으로 더 내려가지 않음), 문서 순서
  function findTop(root, sel) {
    var list = parseSel(sel), out = [];
    (function walk(el) {
      kids(el).forEach(function (k) {
        if (matches(k, list)) out.push(k);
        else walk(k);
      });
    })(root);
    return out;
  }
  function firstDeep(root, test) {
    var stack = kids(root);
    while (stack.length) {
      var k = stack.shift();
      if (test(k)) return k;
      stack = kids(k).concat(stack);
    }
    return null;
  }
  function textOf(el) { return clean(el && el.textContent); }

  // ------------------------------------------------------------ 입력값 읽기
  function controlIn(el) {
    return firstDeep(el, function (k) { return !!CONTROL_TAGS[tagOf(k)] && !isSkipped(k); });
  }
  function labelControl(label) {
    var f = attr(label, 'for');
    if (f) {
      var doc = label.ownerDocument;
      var c = doc && doc.getElementById ? doc.getElementById(f) : null;
      if (c) return c;
    }
    return controlIn(label);
  }
  // 라벨 글자: 입력칸·선택지·도움말·단위·배지(예시값 등)를 뺀 나머지 글자
  function nameText(n, control) {
    if (n.nodeType === 3) return n.textContent || n.data || '';
    if (n.nodeType !== 1 || n === control) return '';
    var t = tagOf(n);
    if (CONTROL_TAGS[t] || t === 'OPTION' || SKIP_TAGS[t] || hasCls(n, 'hint') || hasCls(n, 'unit') || hasCls(n, 'badge')) return '';
    return nodes(n).map(function (c) { return nameText(c, control); }).join(' ');
  }
  function labelName(label, control) { return clean(nameText(label, control)).replace(/\s*[:：]$/, ''); }

  function controlValue(c, T) {
    var t = tagOf(c), type = String(c.type || attr(c, 'type') || '').toLowerCase();
    var v;
    if (t === 'SELECT') {
      var o = c.options && c.selectedIndex >= 0 ? c.options[c.selectedIndex] : null;
      v = o ? clean(o.textContent != null ? o.textContent : o.text) : '';
    } else if (type === 'checkbox') {
      v = c.checked ? T.yes : T.no;
    } else if (type === 'radio') {
      if (!c.checked) return null;
      v = T.yes;
    } else if (type === 'hidden' || type === 'button' || type === 'submit' || type === 'reset' || type === 'file' || type === 'password' || type === 'image') {
      return null;
    } else {
      v = clean(c.value);
    }
    if (!v) return null;
    var nx = c.nextElementSibling;
    if (nx && hasCls(nx, 'unit') && t !== 'SELECT' && type !== 'checkbox' && type !== 'radio') v += ' ' + textOf(nx);
    return v;
  }

  var ROW_SEL = parseSel('[data-report-row],[data-ing-row],tr');

  function collectInputs(section, T) {
    var items = [], tables = [], chips = [];
    function tableFor(parent) {
      for (var i = 0; i < tables.length; i++) if (tables[i].parent === parent) return tables[i];
      var tb = { type: 'table', parent: parent, head: [], rows: [] };
      tables.push(tb); items.push(tb);
      return tb;
    }
    function chipFor(box) {
      for (var i = 0; i < chips.length; i++) if (chips[i].box === box) return chips[i];
      var fs = null;
      for (var n = box.parentNode; n && n !== section; n = n.parentNode) if (tagOf(n) === 'FIELDSET') { fs = n; break; }
      var lg = fs ? firstDeep(fs, function (k) { return tagOf(k) === 'LEGEND'; }) : null;
      var ch = { type: 'kv', box: box, name: lg ? textOf(lg) : '', picked: [] };
      chips.push(ch); items.push(ch);
      return ch;
    }
    function chipBox(el) {
      for (var n = el.parentNode; n && n !== section; n = n.parentNode) if (hasCls(n, 'chips')) return n;
      return null;
    }
    function rowItem(row) {
      var cells = [], names = [], typed = false; // typed: 글자를 쳐 넣는 칸에 값이 하나라도 있나(선택 칸 기본값만 있는 빈 줄은 뺀다)
      (function walk(el) {
        kids(el).forEach(function (k) {
          if (isSkipped(k)) return;
          if (CONTROL_TAGS[tagOf(k)]) {
            var v = controlValue(k, T);
            var lb = null;
            for (var n = k.parentNode; n && n !== row; n = n.parentNode) if (tagOf(n) === 'LABEL') { lb = n; break; }
            names.push(lb ? labelName(lb, k) : clean(attr(k, 'aria-label') || attr(k, 'placeholder') || ''));
            cells.push(v == null ? '' : v);
            if (v != null && tagOf(k) !== 'SELECT' && !/^(checkbox|radio)$/i.test(String(k.type || ''))) typed = true;
          } else walk(k);
        });
      })(row);
      if (!cells.length || !typed) return;
      var tb = tableFor(row.parentNode);
      if (!tb.head.length) {
        var thead = null;
        for (var n = row.parentNode; n && n !== section; n = n.parentNode) if (tagOf(n) === 'TABLE') { thead = n; break; }
        var ths = [];
        if (thead) {
          var hr = firstDeep(thead, function (k) { return tagOf(k) === 'THEAD'; });
          if (hr) ths = kids(firstDeep(hr, function (k) { return tagOf(k) === 'TR'; }) || hr).map(textOf);
        }
        tb.head = names.map(function (nm, i) { return nm || ths[i] || ''; });
      }
      tb.rows.push(cells);
    }
    (function walk(el) {
      kids(el).forEach(function (k) {
        if (isSkipped(k)) return;
        var t = tagOf(k);
        if (matches(k, ROW_SEL) && controlIn(k)) { rowItem(k); return; }
        if (t === 'LABEL') {
          if (hasCls(k, 'disabled')) return;
          var c = labelControl(k);
          if (!c || c.disabled === true || isSkipped(c) || hiddenUp(c, section)) return;
          var box = String(c.type || '').toLowerCase() === 'checkbox' ? chipBox(c) : null;
          if (box) {
            var ch = chipFor(box);
            if (c.checked) ch.picked.push(labelName(k, c));
            return;
          }
          var v = controlValue(c, T);
          var nm = labelName(k, c);
          if (v != null && nm) items.push({ type: 'kv', name: nm, value: v });
          return;
        }
        walk(k);
      });
    })(section);
    chips.forEach(function (ch) { ch.value = ch.picked.length ? ch.picked.join(', ') : T.none; delete ch.box; delete ch.picked; });
    tables.forEach(function (tb) { delete tb.parent; });
    return items.filter(function (it) { return it.type !== 'kv' || it.name; });
  }

  // ------------------------------------------------------------ 결과 읽기
  // 안에 블록 요소가 없으면 한 줄로 본다(div·p·li 자체는 블록이어도 됨)
  function isPhrasing(el) {
    var stack = kids(el);
    while (stack.length) {
      var k = stack.shift();
      if (BLOCK_TAGS[tagOf(k)]) return false;
      stack = kids(k).concat(stack);
    }
    return true;
  }
  function hasOwnText(el) {
    return nodes(el).some(function (n) { return n.nodeType === 3 && clean(n.textContent || n.data); });
  }
  function tableLines(tbl, out) {
    (function walk(el, inHead) {
      kids(el).forEach(function (k) {
        if (isSkipped(k)) return;
        var t = tagOf(k);
        if (t === 'TR') {
          var cells = kids(k).filter(function (c) { return !isSkipped(c); }).map(textOf);
          if (cells.some(function (c) { return c; })) out.push({ t: cells.join(' | '), h: inHead || cells.every(function (c, i) { return tagOf(kids(k)[i]) === 'TH'; }) });
        } else if (t === 'CAPTION') { var cp = textOf(k); if (cp) out.push({ t: cp, h: true }); }
        else walk(k, inHead || t === 'THEAD');
      });
    })(tbl, false);
  }
  function blockLines(el, out) {
    if (isSkipped(el)) return;
    var t = tagOf(el);
    if (t === 'TABLE') { tableLines(el, out); return; }
    var ks = kids(el).filter(function (k) { return !isSkipped(k); });
    var push = function (s, h) { s = clean(s); if (s && (!out.length || out[out.length - 1].t !== s)) out.push({ t: s, h: !!h }); };
    if (!ks.length) { push(textOf(el), HEAD_TAGS[t]); return; }
    if (!hasOwnText(el) && ks.length >= 2 && ks.length <= 4 && !HEAD_TAGS[t] && ks.every(function (k) { return isPhrasing(k) && !HEAD_TAGS[tagOf(k)]; })) {
      var parts = ks.map(textOf).filter(function (s) { return s; });
      push(parts.join(parts.length === 2 ? ': ' : ' · '));
      return;
    }
    if (isPhrasing(el)) { push(textOf(el), HEAD_TAGS[t]); return; }
    ks.forEach(function (k) { blockLines(k, out); });
  }

  // ------------------------------------------------------------ 모델 → 텍스트
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function sourceUrl(loc) {
    if (!loc || !/^https?:$/.test(String(loc.protocol || ''))) return '';
    return String(loc.origin || (loc.protocol + '//' + loc.host)) + String(loc.pathname || '/');
  }
  function langOf(doc) {
    var l = doc && doc.documentElement && (doc.documentElement.lang || attr(doc.documentElement, 'lang'));
    return /^en/i.test(l || '') ? 'en' : 'ko';
  }

  /**
   * 화면에서 보고서 모델을 만든다.
   * opts: { scope, results, title, date(Date|string), location, lang }
   */
  function collect(doc, opts) {
    opts = opts || {};
    var lang = opts.lang || langOf(doc);
    var T = TXT[lang] || TXT.ko;
    var body = doc.body || doc;
    var h1 = firstDeep(body, function (k) { return tagOf(k) === 'H1'; });
    var title = clean(opts.title || (h1 ? textOf(h1) : '') || doc.title || '');
    var resSel = parseSel(opts.results || '.result');
    var secs = findTop(body, opts.scope || '.panel').filter(function (s) { return !hiddenUp(s, null) && !isSkipped(s); });
    var sections = secs.map(function (s) {
      var hd = firstDeep(s, function (k) { return (tagOf(k) === 'H2') && !hiddenUp(k, s); });
      var blocks = [];
      (function walk(el) {
        kids(el).forEach(function (k) {
          if (isSkipped(k)) return;
          if (matches(k, resSel)) blocks.push(k); else walk(k);
        });
      })(s);
      var lines = [];
      blocks.forEach(function (b) { blockLines(b, lines); });
      var head = hd ? textOf(hd) : '';
      if (head) lines = lines.filter(function (ln) { return !(ln.h && ln.t === head); });
      return { heading: hd ? textOf(hd) : clean(attr(s, 'data-report-heading') || ''), inputs: collectInputs(s, T), results: lines };
    }).filter(function (s) { return s.inputs.length || s.results.length; });
    var d = opts.date instanceof Date ? fmtDate(opts.date) : (opts.date ? String(opts.date) : fmtDate(new Date()));
    return { version: VERSION, lang: lang, title: title, date: d, url: sourceUrl(opts.location), sections: sections };
  }

  function toText(model) {
    var T = TXT[model.lang] || TXT.ko;
    var L = [];
    L.push('■ ' + model.title + ' — ' + T.reportTitle);
    L.push(T.made + ': ' + model.date);
    var anyResult = false;
    model.sections.forEach(function (s) {
      L.push('');
      if (s.heading) L.push('[' + s.heading + ']');
      if (s.inputs.length) {
        L.push('· ' + T.inputs);
        s.inputs.forEach(function (it) {
          if (it.type === 'table') {
            if (it.head.some(function (h) { return h; })) L.push('  ' + it.head.join(' | '));
            it.rows.forEach(function (r) { L.push('- ' + r.join(' | ')); });
          } else L.push('- ' + it.name + ': ' + it.value);
        });
      }
      if (s.results.length) {
        anyResult = true;
        L.push('· ' + T.results);
        s.results.forEach(function (r) { L.push((r.h ? '▸ ' : '- ') + r.t); });
      }
    });
    if (!anyResult) { L.push(''); L.push(T.empty); }
    L.push('');
    L.push('※ ' + T.note);
    L.push('※ ' + T.privacy);
    if (model.url) L.push(T.source + ': ' + model.url);
    return L.join('\n');
  }

  // ------------------------------------------------------------ 모델 → CSV (0008)
  // 엑셀이 수식으로 읽는 첫 글자(= + - @ 탭 CR, 전각 포함). 순수 숫자(-123, -1.5)만 그대로 둔다.
  var FORMULA_START = /^[=+\-@\t\r\uFF1D\uFF0B\uFF0D\uFF20]/;
  var PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;
  function csvSafe(v) {
    var s = String(v == null ? '' : v).replace(/\r\n?|\n/g, ' ');
    if (FORMULA_START.test(s) && !PLAIN_NUMBER.test(s)) s = "'" + s;
    return s;
  }
  function csvCell(v) { return '"' + csvSafe(v).replace(/"/g, '""') + '"'; }
  // "25,000원", "-1,250 원", "12.5%", "₩3,000", "12.5 USD" → 숫자만("25000", "-1250", "12.5" …). 그 밖(문장·범위·날짜)은 빈칸.
  function numberOf(v) {
    var m = /^([+\-\u2212]?)\s*[₩$€£¥]?\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*([^\d\s:~\/][^\d:~\/]{0,7})?$/.exec(clean(v));
    if (!m) return '';
    var n = m[2].replace(/,/g, '') + (m[3] || '');
    n = n.replace(/^0+(?=\d)/, '');
    return (m[1] && m[1] !== '+' && !/^0(\.0+)?$/.test(n) ? '-' : '') + n;
  }
  function splitPair(t) {
    var i = t.indexOf(': ');
    return i > 0 ? [t.slice(0, i), t.slice(i + 2)] : [t, ''];
  }
  /** 모델 → CSV 행 배열(각 행은 문자열 배열). 첫 행은 머리글 */
  function toCsvRows(model) {
    var T = TXT[model.lang] || TXT.ko;
    var rows = [[T.colSection, T.colKind, T.colName, T.colValue, T.colNumber]];
    rows.push(['', T.kindReport, T.reportTitle, model.title, '']);
    rows.push(['', T.kindReport, T.made, model.date, '']);
    var anyResult = false;
    model.sections.forEach(function (s) {
      var h = s.heading || '';
      s.inputs.forEach(function (it) {
        if (it.type === 'table') {
          if (it.head.some(function (x) { return x; })) rows.push([h, T.inputs].concat(it.head));
          it.rows.forEach(function (r) { rows.push([h, T.inputs].concat(r)); });
        } else rows.push([h, T.inputs, it.name, it.value, numberOf(it.value)]);
      });
      s.results.forEach(function (r) {
        anyResult = true;
        if (r.t.indexOf(' | ') >= 0) { rows.push([h, T.results].concat(r.t.split(' | '))); return; }
        if (r.h) { rows.push([h, T.results, r.t, '', '']); return; }
        var p = splitPair(r.t);
        rows.push([h, T.results, p[0], p[1], p[1] ? numberOf(p[1]) : '']);
      });
    });
    if (!anyResult) rows.push(['', T.results, T.empty, '', '']);
    rows.push(['', T.kindNote, T.note, '', '']);
    rows.push(['', T.kindNote, T.privacy, '', '']);
    if (model.url) rows.push(['', T.kindNote, T.source, model.url, '']);
    return rows;
  }
  /** 모델 → CSV 글(UTF-8 BOM + CRLF, 모든 칸 큰따옴표). 엑셀(한국어 Windows)에서 더블클릭으로 열어도 한글이 그대로 */
  function toCsv(model) {
    return '\uFEFF' + toCsvRows(model).map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
  }
  /** 파일 이름: 제목_계산결과_YYYYMMDD-HHMM.csv (파일명에 못 쓰는 글자는 뺀다, 입력값은 넣지 않는다) */
  function csvFilename(model) {
    var T = TXT[model.lang] || TXT.ko;
    var base = clean(model.title).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, '_').slice(0, 40) || 'report';
    var d = String(model.date || '').replace(/\D/g, '');
    var stamp = d.length >= 12 ? d.slice(0, 8) + '-' + d.slice(8, 12) : (d || 'now');
    return base + '_' + T.fileTag + '_' + stamp + '.csv';
  }
  /** 브라우저 안에서 Blob → 임시 주소 → a[download] 클릭 → 주소 해제. 서버 전송·저장 없음. 성공하면 true */
  function downloadCsv(win, doc, text, name) {
    if (!win || typeof win.Blob !== 'function') return false;
    var blob = new win.Blob([text], { type: 'text/csv;charset=utf-8' });
    var nav = win.navigator;
    if (nav && typeof nav.msSaveOrOpenBlob === 'function') { nav.msSaveOrOpenBlob(blob, name); return true; }
    var U = win.URL || win.webkitURL;
    if (!U || typeof U.createObjectURL !== 'function') return false;
    var url = U.createObjectURL(blob);
    var a = doc.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', name);
    a.setAttribute('rel', 'noopener');
    a.style.display = 'none';
    doc.body.appendChild(a);
    try { a.click(); } finally { doc.body.removeChild(a); }
    setTimeout(function () { U.revokeObjectURL(url); }, 1500);
    return true;
  }

  // ------------------------------------------------------------ 모델 → 인쇄 전용 시트(DOM 노드만 만들고 HTML 문자열은 쓰지 않음)
  function renderSheet(doc, sheet, model) {
    var T = TXT[model.lang] || TXT.ko;
    function el(tag, cls, text) {
      var e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text;
      return e;
    }
    while (sheet.firstChild) sheet.removeChild(sheet.firstChild);
    var head = el('div', 'pr-head');
    head.appendChild(el('h1', 'pr-title', model.title));
    head.appendChild(el('p', 'pr-meta', T.reportTitle + ' · ' + T.made + ' ' + model.date));
    sheet.appendChild(head);
    var anyResult = false;
    model.sections.forEach(function (s) {
      var sec = el('section', 'pr-sec');
      if (s.heading) sec.appendChild(el('h2', null, s.heading));
      var cols = el('div', 'pr-cols');
      if (s.inputs.length) {
        var box = el('div', 'pr-in');
        box.appendChild(el('h3', null, T.inputs));
        var dl = null;
        s.inputs.forEach(function (it) {
          if (it.type === 'table') {
            dl = null;
            var tb = el('table', 'pr-table');
            if (it.head.some(function (h) { return h; })) {
              var hr = el('tr');
              it.head.forEach(function (h) { hr.appendChild(el('th', null, h)); });
              var th = el('thead'); th.appendChild(hr); tb.appendChild(th);
            }
            var bd = el('tbody');
            it.rows.forEach(function (r) {
              var tr = el('tr');
              r.forEach(function (c) { tr.appendChild(el('td', null, c)); });
              bd.appendChild(tr);
            });
            tb.appendChild(bd);
            box.appendChild(tb);
          } else {
            if (!dl) { dl = el('dl', 'pr-kv'); box.appendChild(dl); }
            var row = el('div', 'pr-kv-row');
            row.appendChild(el('dt', null, it.name));
            row.appendChild(el('dd', null, it.value));
            dl.appendChild(row);
          }
        });
        cols.appendChild(box);
      }
      if (s.results.length) {
        anyResult = true;
        var out = el('div', 'pr-out');
        out.appendChild(el('h3', null, T.results));
        var ul = el('ul');
        s.results.forEach(function (r) { ul.appendChild(el('li', r.h ? 'pr-h' : null, r.t)); });
        out.appendChild(ul);
        cols.appendChild(out);
      }
      sec.appendChild(cols);
      sheet.appendChild(sec);
    });
    if (!anyResult) sheet.appendChild(el('p', 'pr-empty', T.empty));
    var foot = el('div', 'pr-foot');
    foot.appendChild(el('p', null, '※ ' + T.note));
    foot.appendChild(el('p', null, '※ ' + T.privacy));
    if (model.url) foot.appendChild(el('p', null, T.source + ': ' + model.url));
    sheet.appendChild(foot);
    return sheet;
  }

  // A4 세로(여백 12mm) 한 장 높이에 맞게 줄인다. 브라우저 화면 밖에서 잰 높이 기준.
  var PAGE_PX = 1000; // 273mm ≈ 1031px(96dpi) 에서 여유를 둔 값
  function fitOnePage(sheet) {
    if (!sheet || !sheet.style) return 1;
    sheet.style.zoom = '';
    sheet.classList.add('pr-measure');
    var h = sheet.offsetHeight || 0;
    sheet.classList.remove('pr-measure');
    var z = h > PAGE_PX ? Math.max(0.5, Math.floor((PAGE_PX / h) * 100) / 100) : 1;
    if (z < 1) sheet.style.zoom = String(z);
    sheet.setAttribute('data-zoom', String(z));
    return z;
  }

  // ------------------------------------------------------------ 브라우저 연결
  function copyText(win, text, done) {
    var doc = win.document;
    function fallback() {
      var ta = doc.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      doc.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
      doc.body.removeChild(ta);
      done(ok);
    }
    var settled = false, timer = null;
    function finish(ok) { if (settled) return; settled = true; clearTimeout(timer); done(ok); }
    function fallbackOnce() { if (settled) return; settled = true; clearTimeout(timer); fallback(); }
    if (win.navigator && win.navigator.clipboard && win.isSecureContext) {
      timer = setTimeout(fallbackOnce, 1500);
      win.navigator.clipboard.writeText(text).then(function () { finish(true); }, fallbackOnce);
    } else fallback();
  }

  function start(win, doc) {
    var bar = doc.querySelector('[data-print-report]');
    if (!bar || bar.getAttribute('data-ready') === '1') return null;
    bar.setAttribute('data-ready', '1');
    var opts = {
      scope: bar.getAttribute('data-scope') || '.panel',
      results: bar.getAttribute('data-results') || '.result',
      sheet: bar.getAttribute('data-sheet') !== 'off',
      printBtn: bar.getAttribute('data-print-btn') || ''
    };
    function mk(tag, cls, type) { var e = doc.createElement(tag); if (cls) e.className = cls; if (type) e.type = type; return e; }
    var row = mk('div', 'pr-buttons');
    var pb = opts.printBtn ? doc.getElementById(opts.printBtn) : null;
    var ownPrint = null;
    if (!pb && opts.sheet) { ownPrint = mk('button', 'btn-primary pr-print', 'button'); row.appendChild(ownPrint); }
    var cb = mk('button', (ownPrint ? 'btn-ghost' : 'btn-primary') + ' pr-copy', 'button');
    row.appendChild(cb);
    var xb = mk('button', 'btn-ghost pr-csv', 'button');
    row.appendChild(xb);
    var status = mk('span', 'pr-status');
    status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    row.appendChild(status);
    bar.appendChild(row);
    var det = mk('details', 'pr-details');
    var sum = mk('summary');
    var pre = mk('pre', 'pr-preview');
    pre.id = 'pr-preview';
    det.appendChild(sum); det.appendChild(pre);
    bar.appendChild(det);
    var hint = mk('p', 'pr-hint');
    bar.appendChild(hint);

    var sheet = null;
    if (opts.sheet) {
      sheet = mk('section', 'pr-sheet');
      sheet.id = 'pr-sheet';
      sheet.setAttribute('aria-hidden', 'true');
      doc.body.appendChild(sheet);
      doc.documentElement.classList.add('pr-ready');
    }

    var lastText = '', lastModel = null;
    function T() { return TXT[langOf(doc)] || TXT.ko; }
    function refresh() {
      var t = T();
      if (ownPrint) ownPrint.textContent = t.print;
      if (pb && opts.sheet) pb.textContent = t.print;
      cb.textContent = t.copy;
      xb.textContent = t.csv;
      sum.textContent = t.preview;
      hint.textContent = t.hint;
      var model = collect(doc, { scope: opts.scope, results: opts.results, location: win.location });
      lastModel = model;
      lastText = toText(model);
      pre.textContent = lastText;
      if (sheet) { renderSheet(doc, sheet, model); fitOnePage(sheet); }
      return lastText;
    }
    var timer = null;
    function later() { clearTimeout(timer); timer = setTimeout(refresh, 250); }
    ['input', 'change', 'click'].forEach(function (ev) {
      doc.addEventListener(ev, function (e) { if (!contains(bar, e.target)) later(); });
    });
    if (typeof win.MutationObserver === 'function') {
      var mo = new win.MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) {
          var tg = list[i].target;
          if (!contains(bar, tg) && !(sheet && contains(sheet, tg))) { later(); return; }
        }
      });
      mo.observe(doc.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    }
    win.addEventListener('beforeprint', function () { clearTimeout(timer); refresh(); });
    if (ownPrint) ownPrint.addEventListener('click', function () { clearTimeout(timer); refresh(); win.print(); });
    if (pb) pb.addEventListener('click', function () { clearTimeout(timer); refresh(); }, true);
    cb.addEventListener('click', function () {
      clearTimeout(timer);
      var text = refresh();
      copyText(win, text, function (ok) {
        status.textContent = ok ? T().copied : T().copyFail;
        if (!ok) det.open = true;
        clearTimeout(cb._t);
        cb._t = setTimeout(function () { status.textContent = ''; }, ok ? 2000 : 4000);
      });
    });
    xb.addEventListener('click', function () {
      clearTimeout(timer);
      refresh();
      var ok = false;
      try { ok = downloadCsv(win, doc, toCsv(lastModel), csvFilename(lastModel)); } catch (e) { ok = false; }
      status.textContent = ok ? T().csvDone : T().csvFail;
      if (!ok) det.open = true;
      clearTimeout(xb._t);
      xb._t = setTimeout(function () { status.textContent = ''; }, ok ? 2500 : 4000);
    });
    refresh();
    setTimeout(refresh, 80);
    return { refresh: refresh, text: function () { return lastText; }, csv: function () { return lastModel ? toCsv(lastModel) : ''; } };
  }

  function autoStart(win) {
    if (!win || !win.document || typeof win.print !== 'function' || typeof win.addEventListener !== 'function') return;
    var doc = win.document;
    if (typeof doc.createElement !== 'function' || !doc.documentElement || !doc.documentElement.classList) return;
    function go() { try { win.PrintReport.instance = start(win, doc); } catch (e) { /* 보고서 칸이 실패해도 계산기는 그대로 */ } }
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', go);
    else go();
  }

  return {
    VERSION: VERSION, TXT: TXT, PAGE_PX: PAGE_PX,
    collect: collect, toText: toText, renderSheet: renderSheet, fitOnePage: fitOnePage,
    toCsv: toCsv, toCsvRows: toCsvRows, csvCell: csvCell, csvSafe: csvSafe, numberOf: numberOf, csvFilename: csvFilename, downloadCsv: downloadCsv,
    parseSel: parseSel, matches: matches, sourceUrl: sourceUrl, fmtDate: fmtDate,
    autoStart: autoStart, start: start
  };
});
