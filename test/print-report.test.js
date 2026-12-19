'use strict';
// 0007 1장 보고서(인쇄·PDF)·보고용 텍스트(print-report.js) 테스트 — 외부 패키지·외부 통신 없음
// 실제 index.html 을 아주 작은 DOM 으로 읽어 print-report.js 의 collect·toText·renderSheet 를 그대로 돌린다.
// (실제 브라우저 확인은 저장소 밖 scripts\track2-print-e2e.ps1: 헤드리스 Edge 로 미리보기 글·PDF 1장 확인)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const PR = require('../print-report.js');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html');
const js = read('print-report.js');
const css = read('print-report.css');

const CFG = {
  title: '식품 원가·배합비·납품단가 역산 계산기',
  scripts: ['calc.js', 'app.js', 'print-report.js', 'related-tools.js'],
  sheetOff: false, printBtn: 'btn-print', staticResult: false,
  // app.js 가 하는 일 흉내: 템플릿(#ing-row-tpl)으로 원재료 줄 2개를 만든다
  prepare(d) {
    const raw = d.getElementById('ing-row-tpl').raw;
    const list = d.getElementById('ing-list');
    fill(list, raw + raw);
    const rows = list.children;
    const set = (r, f, v) => { const el = r.ownerDocument.all().find(e => e.getAttribute('data-f') === f && isIn(e, r)); el.value = v; };
    const isIn = (e, r) => { for (let n = e; n; n = n.parentNode) if (n === r) return true; return false; };
    [['오이', '18,000', '10', '60', '90'], ['설탕', '24,000', '15', '9', '']].forEach((v, i) => {
      set(rows[i], 'name', v[0]); set(rows[i], 'price', v[1]); set(rows[i], 'buyQty', v[2]); set(rows[i], 'useQty', v[3]); if (v[4]) set(rows[i], 'yieldPct', v[4]);
    });
  },
  headings: ['① 원재료 배합표 (1배치 기준)', '② 생산량·포장·가공비', '③ 목표 마진율별 납품단가 역산'],
  expectInputs: { '공정 수율(%, 가열·탈수·충진 손실 반영)': '95', '배치 가공비(원/배치: 인건비·수도광열·가스 등)': '150,000', '원가 기준 단위': '완제품 1개(봉·병·캔)', '부가세': '과세(10%, 가공식품 등)' },
  absentInputs: ['배치당 완제품 수량(개, 선택 — 비우면 중량으로 계산)', '거래처 제시 단가(원, 선택 — 넣으면 마진 확인)'],
  resultBox: d => d.getElementById('out-price')
};

test('원재료 배합표: 줄마다 한 행(칸 이름은 줄 안 라벨), 빈 줄은 뺀다', () => {
  const d = parse(html);
  const b = d.all().find(e => e.hasAttribute('data-print-report'));
  CFG.prepare(d);
  fill(d.getElementById('ing-list'), d.getElementById('ing-row-tpl').raw); // 빈 줄 하나 더
  const m = PR.collect(d, { scope: '.panel', results: '.result', date: '2026-12-19 10:00' });
  const tb = m.sections[0].inputs.find(i => i.type === 'table');
  assert.deepEqual(tb.head, ['원재료명', '구매가(원)', '구매량', '구매 단위', '투입량(손질 후)', '투입 단위', '손질 수율(%)']);
  assert.deepEqual(tb.rows, [['오이', '18,000', '10', 'kg', '60', 'kg', '90'], ['설탕', '24,000', '15', 'kg', '9', 'kg', '']]);
  const t = PR.toText(m);
  assert.ok(t.includes('  원재료명 | 구매가(원) | 구매량 | 구매 단위 | 투입량(손질 후) | 투입 단위 | 손질 수율(%)') && t.includes('- 오이 | 18,000 | 10 | kg | 60 | kg | 90'), t);
});

// ---- 아주 작은 HTML → DOM 트리(테스트 전용, 외부 패키지 없음). print-report.js 가 쓰는 속성·메서드만 흉내 낸다.
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'template', 'textarea', 'title']);
const AUTO_CLOSE = { p: new Set(['p', 'div', 'ul', 'ol', 'table', 'section', 'form', 'h1', 'h2', 'h3', 'h4', 'fieldset', 'details']), li: new Set(['li']), option: new Set(['option']), tr: new Set(['tr']), td: new Set(['td', 'th', 'tr']), th: new Set(['td', 'th', 'tr']) };
function decodeEnt(s) { return s.replace(/&nbsp;/g, '\u00a0').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); }
function parseAttrs(s) {
  const a = {}; const re = /([^\s=/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g; let m;
  while ((m = re.exec(s))) a[m[1].toLowerCase()] = decodeEnt(m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : '');
  return a;
}
class Text { constructor(t) { this.nodeType = 3; this.data = t; this.parentNode = null; } get textContent() { return this.data; } }
class El {
  constructor(tag, attrs, doc) {
    this.nodeType = 1; this.tagName = tag.toUpperCase(); this.attrs = attrs || {}; this.childNodes = []; this.parentNode = null; this.ownerDocument = doc;
    this._value = this.attrs.value !== undefined ? this.attrs.value : null; this._checked = 'checked' in this.attrs; this.style = {};
  }
  get children() { return this.childNodes.filter(n => n.nodeType === 1); }
  get firstChild() { return this.childNodes[0] || null; }
  get nextElementSibling() { const p = this.parentNode; if (!p) return null; const k = p.children; return k[k.indexOf(this) + 1] || null; }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  get id() { return this.attrs.id || ''; } set id(v) { this.attrs.id = v; }
  get className() { return this.attrs.class || ''; } set className(v) { this.attrs.class = v; }
  get hidden() { return 'hidden' in this.attrs; } set hidden(v) { if (v) this.attrs.hidden = ''; else delete this.attrs.hidden; }
  get disabled() { return 'disabled' in this.attrs; }
  get type() { return (this.attrs.type || (this.tagName === 'SELECT' ? 'select-one' : this.tagName === 'INPUT' ? 'text' : '')).toLowerCase(); }
  get checked() { return this._checked; } set checked(v) { this._checked = !!v; }
  get options() { return this.tagName === 'SELECT' ? all(this).filter(e => e.tagName === 'OPTION') : undefined; }
  get selectedIndex() { const o = this.options || []; const i = o.findIndex(x => 'selected' in x.attrs); return o.length ? (i >= 0 ? i : 0) : -1; }
  get value() {
    if (this.tagName === 'SELECT') { const o = this.options[this.selectedIndex]; return o ? (o.attrs.value !== undefined ? o.attrs.value : o.textContent) : ''; }
    if (this.tagName === 'TEXTAREA') return this._value !== null ? this._value : this.textContent;
    return this._value !== null ? this._value : '';
  }
  set value(v) {
    if (this.tagName === 'SELECT') { (this.options || []).forEach(o => { if ((o.attrs.value !== undefined ? o.attrs.value : o.textContent) === String(v)) o.attrs.selected = ''; else delete o.attrs.selected; }); return; }
    this._value = String(v);
  }
  get textContent() { return this.childNodes.map(n => n.textContent).join(''); }
  set textContent(t) { this.childNodes = []; if (t !== '' && t != null) this.appendChild(new Text(String(t))); }
  appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); this.childNodes.push(c); c.parentNode = this; return c; }
  removeChild(c) { const i = this.childNodes.indexOf(c); if (i >= 0) this.childNodes.splice(i, 1); c.parentNode = null; return c; }
  get classList() { const el = this; return { add(c) { if (!el.hasCls(c)) el.className = (el.className + ' ' + c).trim(); }, remove(c) { el.className = el.className.split(/\s+/).filter(x => x && x !== c).join(' '); }, contains: c => el.hasCls(c) }; }
  hasCls(c) { return (' ' + this.className + ' ').indexOf(' ' + c + ' ') >= 0; }
}
function all(root) { const out = []; (function w(n) { n.children.forEach(k => { out.push(k); w(k); }); })(root); return out; }
function parse(html) {
  const doc = { nodeType: 9, title: '' };
  const rootEl = new El('#root', {}, doc);
  const stack = [rootEl];
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>|([^<]+|<)/gi;
  let m;
  while ((m = re.exec(html))) {
    const top = stack[stack.length - 1];
    if (m[4] !== undefined) { top.appendChild(new Text(decodeEnt(m[4]))); continue; }
    if (m[1]) { const t = m[1].toLowerCase(); for (let i = stack.length - 1; i > 0; i--) if (stack[i].tagName.toLowerCase() === t) { stack.length = i; break; } continue; }
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    const ac = AUTO_CLOSE[top.tagName.toLowerCase()];
    if (ac && ac.has(tag)) stack.pop();
    const el = new El(tag, parseAttrs(m[3] || ''), doc);
    stack[stack.length - 1].appendChild(el);
    if (RAW.has(tag)) {
      const close = html.toLowerCase().indexOf('</' + tag, re.lastIndex);
      const raw = html.slice(re.lastIndex, close < 0 ? html.length : close);
      if (tag === 'textarea' || tag === 'title') el.appendChild(new Text(decodeEnt(raw)));
      if (tag === 'template') el.raw = raw;
      re.lastIndex = close < 0 ? html.length : html.indexOf('>', close) + 1;
      continue;
    }
    if (!VOID.has(tag)) stack.push(el);
  }
  const htmlEl = rootEl.children.find(e => e.tagName === 'HTML') || rootEl;
  doc.documentElement = htmlEl;
  doc.body = all(rootEl).find(e => e.tagName === 'BODY') || htmlEl;
  doc.getElementById = id => all(rootEl).find(e => e.attrs.id === id) || null;
  doc.createElement = tag => new El(tag, {}, doc);
  doc.all = () => all(rootEl);
  const t = all(rootEl).find(e => e.tagName === 'TITLE'); doc.title = t ? t.textContent : '';
  Object.defineProperty(htmlEl, 'lang', { get() { return this.attrs.lang || ''; }, set(v) { this.attrs.lang = v; } });
  return doc;
}
// 조각 HTML 을 요소 안에 넣는다(테스트에서 화면이 그린 결과를 흉내)
function fill(el, html) { const d = parse('<div id="__frag">' + html + '</div>'); const f = d.getElementById('__frag'); f.childNodes.slice().forEach(n => { n.ownerDocument = el.ownerDocument; el.appendChild(n); }); (function own(n) { (n.childNodes || []).forEach(k => { k.ownerDocument = el.ownerDocument; own(k); }); })(el); return el; }
function byText(doc, tag, text) { return doc.all().filter(e => e.tagName === tag.toUpperCase() && e.textContent.indexOf(text) >= 0); }

const bar = () => { const d = parse(html); return [d, d.all().find(e => e.hasAttribute('data-print-report'))]; };
const optsOf = b => ({ scope: b.getAttribute('data-scope') || '.panel', results: b.getAttribute('data-results') || '.result', date: '2026-12-19 10:00' });

test('index.html: 보고서 칸·CSS·스크립트 연결(app.js 다음, related-tools.js 앞)', () => {
  const [, b] = bar();
  assert.ok(b, 'data-print-report 칸 없음');
  assert.equal(b.id, 'report-bar');
  assert.equal(b.childNodes.length, 0, '칸은 비워 두고 스크립트가 채운다');
  assert.equal(b.getAttribute('data-sheet') === 'off', CFG.sheetOff);
  if (CFG.printBtn) assert.equal(b.getAttribute('data-print-btn'), CFG.printBtn);
  if (CFG.printBtn) assert.match(html, new RegExp('id="' + CFG.printBtn + '"'));
  assert.match(html, /<link rel="stylesheet" href="print-report\.css">/);
  const order = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(order, CFG.scripts);
  assert.ok(!/<script src="print-report\.js"[^>]*\b(defer|async)\b/.test(html), 'print-report.js 는 defer 없이 app.js 다음');
});

test('print-report.js: 외부 요청·저장·eval·innerHTML 없음, window.print 만 사용', () => {
  for (const pat of [/\bfetch\s*\(/, /XMLHttpRequest/, /sendBeacon/, /WebSocket/, /localStorage/, /sessionStorage/, /document\.cookie/, /\beval\s*\(/, /new Function/, /\.innerHTML\b/, /insertAdjacentHTML/, /history\.(push|replace)State/, /location\.(href|hash|search)\s*=/, /(src|href)\s*=\s*["']https?:/, /import\s*\(/]) {
    assert.doesNotMatch(js, pat, String(pat));
  }
  assert.match(js, /win\.print\(\)/);
  assert.equal(PR.VERSION, '0008'); // 0008: CSV(엑셀) 내려받기 추가(test/csv-export.test.js)
});

test('print-report.css: A4 1장 인쇄(@page)·시트만 인쇄·외부 리소스 없음', () => {
  assert.match(css, /@media print/);
  assert.match(css, /@page \{ size: A4 portrait; margin: 12mm; \}/);
  assert.match(css, /html\.pr-ready body > \*:not\(\.pr-sheet\) \{ display: none !important; \}/);
  assert.match(css, /\.report-bar \{ display: none !important; \}/);
  assert.doesNotMatch(css, /@import|url\(/);
});

test('ko/en 문구 키가 같고 비어 있지 않다', () => {
  assert.deepEqual(Object.keys(PR.TXT.en).sort(), Object.keys(PR.TXT.ko).sort());
  for (const l of ['ko', 'en']) for (const [k, v] of Object.entries(PR.TXT[l])) assert.ok(v && v.trim(), `${l}.${k}`);
});

test('선택자: 태그·.클래스·#아이디·[속성] 조합과 쉼표만, 그 밖은 오류', () => {
  assert.equal(PR.parseSel('.panel, #calc-form, [data-x], div.a.b').length, 4);
  assert.throws(() => PR.parseSel('main .panel'));
  assert.throws(() => PR.parseSel('a > b'));
});

test('기본 화면 값: 입력값을 라벨 이름 그대로 읽는다(숨긴 구역·비활성 칸 제외)', () => {
  const [d, b] = bar();
  CFG.prepare(d);
  const m = PR.collect(d, optsOf(b));
  assert.equal(m.title, CFG.title);
  assert.equal(m.lang, 'ko');
  assert.deepEqual(m.sections.map(s => s.heading), CFG.headings);
  const kv = Object.fromEntries(m.sections.flatMap(s => s.inputs.filter(i => i.type === 'kv').map(i => [i.name, i.value])));
  for (const [k, v] of Object.entries(CFG.expectInputs)) assert.equal(kv[k], v, k);
  for (const k of CFG.absentInputs) assert.ok(!(k in kv), `빠져야 할 칸: ${k}`);
});

test('결과 칸: 항목·값 짝(k/v)은 "항목: 값" 한 줄, 표는 칸을 | 로, 숨긴 줄·버튼은 뺀다', () => {
  const [d, b] = bar();
  CFG.prepare(d);
  const box = CFG.resultBox(d);
  fill(box, '<div class="card"><h3>요약</h3><div class="row"><span class="k">개당 원가</span><span class="v">1,234원</span></div>' +
    '<div class="row" hidden><span class="k">숨김</span><span class="v">0원</span></div><button type="button">복사</button>' +
    '<table><thead><tr><th>구분</th><th>금액</th></tr></thead><tbody><tr><td>합계</td><td>9,999원</td></tr></tbody></table>' +
    '<p>설명 <b>굵게</b> 끝</p></div>');
  const m = PR.collect(d, optsOf(b));
  const lines = m.sections.flatMap(s => s.results.map(r => (r.h ? '# ' : '') + r.t));
  for (const want of ['# 요약', '개당 원가: 1,234원', '# 구분 | 금액', '합계 | 9,999원', '설명 굵게 끝']) assert.ok(lines.includes(want), want + ' 없음: ' + JSON.stringify(lines));
  assert.ok(!lines.some(l => /숨김|복사/.test(l)));
});

test('텍스트 리포트: 제목·작성일·구역·참고 문구, file:// 이면 출처 주소 없음, http(s) 는 쿼리·해시 빼고', () => {
  const [d, b] = bar();
  CFG.prepare(d);
  fill(CFG.resultBox(d), '<div class="row"><span class="k">결과</span><span class="v">100원</span></div>');
  const t = PR.toText(PR.collect(d, Object.assign(optsOf(b), { location: { protocol: 'file:', pathname: '/x/index.html' } })));
  const L = t.split('\n');
  assert.equal(L[0], '■ ' + CFG.title + ' — 계산 결과 보고');
  assert.equal(L[1], '작성: 2026-12-19 10:00');
  assert.ok(L.includes('· 입력값') && L.includes('· 계산 결과') && L.includes('- 결과: 100원'));
  assert.ok(t.includes('※ 참고용 계산 결과입니다.') && t.includes('저장·전송하지 않았습니다'));
  assert.ok(!/출처:/.test(t));
  const t2 = PR.toText(PR.collect(d, Object.assign(optsOf(b), { location: { protocol: 'https:', origin: 'https://tools.example.test', pathname: '/x/', search: '?up=12.5', hash: '#t' } })));
  assert.ok(t2.endsWith('출처: https://tools.example.test/x/'), t2.slice(-80));
  assert.ok(!t2.includes('?up=') && !t2.includes('#t'));
});

test('결과가 하나도 없으면 "결과 없음" 안내 줄', () => {
  const [d, b] = bar();
  CFG.prepare(d);
  const t = PR.toText(PR.collect(d, optsOf(b)));
  if (CFG.staticResult) { assert.ok(!t.includes('(결과 없음')); return; } // 결과 칸에 고정 안내 글이 있는 화면
  assert.ok(t.includes('(결과 없음 — 값을 넣으면 채워집니다)'));
});

test('영문(html lang=en): 고정 문구가 영어', () => {
  const [d, b] = bar();
  d.documentElement.lang = 'en';
  CFG.prepare(d);
  const t = PR.toText(PR.collect(d, optsOf(b)));
  assert.ok(t.split('\n')[0].endsWith(' — Calculation report'));
  assert.ok(t.includes('Prepared: 2026-12-19 10:00') && t.includes('For reference only.'));
});

test('form 안 name="children" 같은 이름 가림이 있어도 입력값을 읽는다', () => {
  const [d, b] = bar();
  CFG.prepare(d);
  const s = d.all().filter(e => PR.matches(e, optsOf(b).scope)).find(e => !e.hidden);
  Object.defineProperty(s, 'children', { get() { return s.children0 || { nodeType: 1, tagName: 'INPUT' }; } });
  const fake = { nodeType: 1, tagName: 'INPUT' };
  Object.defineProperty(s, 'hidden', { get() { return fake; } });
  const m = PR.collect(d, optsOf(b));
  assert.ok(m.sections.length >= 1 && m.sections[0].inputs.length >= 1);
});

test('인쇄 전용 시트: 제목·구역·입력값·결과·참고 문구를 DOM 노드로 만든다(HTML 문자열 없음)', () => {
  const [d, b] = bar();
  CFG.prepare(d);
  fill(CFG.resultBox(d), '<div class="row"><span class="k">결과</span><span class="v">100원</span></div>');
  const m = PR.collect(d, optsOf(b));
  const sheet = d.createElement('section');
  PR.renderSheet(d, sheet, m);
  const all = []; (function w(n) { n.children.forEach(k => { all.push(k); w(k); }); })(sheet);
  const txt = sheet.textContent;
  assert.equal(all.find(e => e.tagName === 'H1').textContent, CFG.title);
  assert.ok(txt.includes('계산 결과 보고 · 작성 2026-12-19 10:00'));
  assert.ok(all.some(e => e.tagName === 'DT') && all.some(e => e.tagName === 'DD'));
  assert.ok(all.some(e => e.tagName === 'LI' && e.textContent === '결과: 100원'));
  assert.ok(txt.includes('※ 참고용 계산 결과입니다.'));
  // 다시 그리면 이전 내용은 지워진다
  PR.renderSheet(d, sheet, m);
  assert.equal(sheet.children.filter(e => e.className === 'pr-head').length, 1);
});

test('1장 맞춤: 시트 높이가 A4 한 장을 넘으면 비율대로 줄이고(최소 0.5), 넘지 않으면 그대로', () => {
  const mk = h => { const cls = new Set(); return { style: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, classList: { add: c => cls.add(c), remove: c => cls.delete(c) }, get offsetHeight() { return cls.has('pr-measure') ? h : 0; } }; };
  const a = mk(800); assert.equal(PR.fitOnePage(a), 1); assert.equal(a.style.zoom, '');
  const b = mk(1250); assert.equal(PR.fitOnePage(b), 0.8); assert.equal(b.style.zoom, '0.8');
  const c = mk(5000); assert.equal(PR.fitOnePage(c), 0.5);
});

test('자동 시작: 브라우저가 아니면(print 없음) 아무것도 하지 않는다', () => {
  assert.doesNotThrow(() => PR.autoStart({ document: {} }));
  assert.doesNotThrow(() => PR.autoStart(undefined));
});
