'use strict';
// index.html ↔ app.js ↔ calc.js 연결 정합성(브라우저 없이 정적 확인)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../calc.js');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));

test('app.js FIELDS 가 모두 index.html 입력칸으로 있다', () => {
  const m = app.match(/var FIELDS = \[([\s\S]*?)\];/);
  assert.ok(m, 'FIELDS 정의 없음');
  const fields = [...m[1].matchAll(/'([a-z]+)'/g)].map(x => x[1]);
  assert.equal(fields.length, 14);
  for (const f of fields) assert.ok(ids.has(f), `index.html 에 #${f} 없음`);
});

test('app.js 가 쓰는 getElementById 대상이 index.html 에 있다', () => {
  const used = [...app.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map(m => m[1]);
  const rendered = [...app.matchAll(/render\('([a-z0-9-]+)'/g)].map(m => m[1]);
  assert.ok(used.length > 15);
  for (const id of used.concat(rendered)) assert.ok(ids.has(id), `index.html 에 #${id} 없음`);
});

test('원재료 줄 템플릿: ROW_FIELDS 칸이 모두 있고 단위 select 는 calc.js 단위만', () => {
  const tpl = html.match(/<template id="ing-row-tpl">([\s\S]*?)<\/template>/);
  assert.ok(tpl, '템플릿 없음');
  const rf = [...app.match(/var ROW_FIELDS = \[([\s\S]*?)\];/)[1].matchAll(/'([a-zA-Z]+)'/g)].map(x => x[1]);
  for (const f of rf) assert.match(tpl[1], new RegExp(`data-f="${f}"`), f);
  const units = [...tpl[1].matchAll(/<option value="([a-z]+)"/g)].map(m => m[1]);
  assert.equal(units.length, 10);
  for (const u of units) assert.ok(C.UNITS[u], u);
  assert.match(tpl[1], /data-del-row/);
  assert.ok(!/\sid="/.test(tpl[1]), '템플릿 안에는 id 를 두지 않음(줄 복제 시 중복)');
});

test('기준 단위 select 값 = calc.js BASES', () => {
  const sel = html.match(/<select id="basis">([\s\S]*?)<\/select>/)[1];
  assert.deepEqual([...sel.matchAll(/value="([a-z]+)"/g)].map(m => m[1]), C.BASES);
});

test('화면 기본값(예시)으로 계산하면 오류 없이 원가·납품단가가 나온다', () => {
  const v = id => (html.match(new RegExp(`id="${id}"[^>]*value="([^"]*)"`)) || [])[1];
  const exSrc = app.match(/var EXAMPLE = (\[[\s\S]*?\]);/)[1];
  const EXAMPLE = Function('"use strict";return ' + exSrc)(); // 테스트에서만 사용(앱 코드에는 eval 없음)
  assert.equal(EXAMPLE.length, 4);
  for (const e of EXAMPLE) assert.match(e.name, /\(예시\)$/, '예시 값은 이름에 (예시) 표기');
  const c = C.calcCost({ ingredients: EXAMPLE, processYieldPct: v('py'), netWeight: v('nw'), pieces: v('pcs'), perBox: v('pb'),
    pkgPerPiece: v('pkg'), boxCost: v('bx'), batchOverhead: v('oh'), defectPct: v('df'), basis: 'piece' });
  assert.equal(Math.round(c.unitCost), 1946);
  assert.equal(C.priceForMargin(c.unitCost, v('mg'), v('fee'), 10, true).price, 2600);
});

test('모바일 입력: 숫자 칸은 type=text + inputmode + enterkeyhint, type=number 없음', () => {
  assert.ok(!/type="number"/.test(html));
  const nums = [...html.matchAll(/<input [^>]*data-num="([a-z]+)"[^>]*>/g)];
  assert.equal(nums.length, 15); // 정적 11 + 템플릿 4
  for (const [tag] of nums) {
    assert.match(tag, /type="text"/);
    assert.match(tag, /inputmode="(decimal|numeric)"/);
    assert.match(tag, /enterkeyhint="(next|done)"/);
  }
  assert.match(html, /id="oh"[^>]*value="150,000"/);
  assert.match(app, /hasAttribute\('data-num'\) \? C\.normalizeNumInput/);
  assert.match(app, /addEventListener\('keydown', onEnter\)/);
  assert.match(app, /e\.isComposing/); // 한글 조합 중 Enter 는 건드리지 않음
  assert.match(app, /addRow\(\{\}, true\)/); // 마지막 줄 수율에서 Enter → 새 줄
  assert.match(app, /addEventListener\('focusout', onBlurNum\)/);
});

test('한 줄 복사 카드: 결과 아래 카드·버튼, 클립보드 + 폴백 + 복사됨 표시', () => {
  assert.ok(ids.has('cc-main') && ids.has('line-main') && ids.has('copy-main'));
  assert.match(html, /id="out-price"[^>]*><\/div>\s*<div class="copy-card" id="cc-main">/);
  assert.match(app, /navigator\.clipboard\.writeText\(text\)\.then\(function \(\) \{ finish\(true\); \}, fallbackOnce\)/);
  assert.match(app, /setTimeout\(fallbackOnce, 1500\)/);
  assert.match(app, /document\.execCommand\('copy'\)/);
  assert.match(app, /'복사됨'/);
  assert.match(app, /selectText\(\$\('line-main'\)\)/);
  assert.match(app, /C\.oneLine\(/);
});

test('관련 도구: 허브 위젯 칸(4호) + 위젯 데이터에 4호 포함', () => {
  const sec = html.match(/<section class="related" id="related-tools"[\s\S]*?<\/section>/)[0];
  assert.match(sec, /data-related-tools data-current="food-cost-calc"/);
  assert.ok(!/href=/.test(sec));
  assert.match(html, /<script src="related-tools\.js" defer><\/script>/);
  const W = require('../related-tools.js');
  const me = W.DATA.tools.find(t => t.id === 'food-cost-calc');
  assert.ok(me && me.no === 4 && (me.status === 'predeploy' ? me.url === null : me.status === 'live' && /^https:\/\//.test(me.url)));
  const items = W.buildItems('food-cost-calc', { lang: 'ko' }).filter(i => !i.hub); // 0006: 허브 주소가 정해지면 끝에 붙는 허브 줄 제외
  const liveHref = id => { const t = W.DATA.tools.find(x => x.id === id); return t.status === 'live' ? t.url : null; }; // 배포 전이면 null
  assert.deepEqual(items.map(i => i.id), ['import-margin-calc', 'label-quote-tools', 'segeumsem', 'delivery-margin-calc']); // 허브 0004(1~5호)
  assert.equal(items.find(i => i.id === 'delivery-margin-calc').href, liveHref('delivery-margin-calc')); // 5호 배포 전
  assert.equal(items.find(i => i.id === 'import-margin-calc').href, liveHref('import-margin-calc')); // 배포 전: 링크 없음
  assert.match(items.find(i => i.id === 'segeumsem').href, /^https:\/\//);
});

test('스크립트 순서: calc → app → related-tools(defer)', () => {
  const srcs = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(srcs, ['calc.js', 'app.js', 'print-report.js', 'related-tools.js']); // 0007: 보고서 모듈은 app.js 다음
});

test('문구: 예시 표기·참고용·보장 표현 금지', () => {
  assert.match(html, /<strong>예시<\/strong>/);
  assert.match(html, /참고용/);
  const text = html + app;
  assert.ok(!/무조건|100% 정확|확실한 수익|수익 보장|최저가 보장|대박/.test(text));
  assert.match(html, /이익을 보장하지 않습니다/);
});

test('0002 위젯 = 허브 0004 사본: 1~5호, 허브 url 빈 값, 세금셈만 공개', () => {
  const W = require('../related-tools.js');
  assert.ok(W.DATA.hub.url === null || W.DATA.hub.url.startsWith('https://')); // 0006: 공개 뒤에는 허브 주소
  assert.deepEqual(W.DATA.tools.map(t => t.no + ':' + t.id), ['1:segeumsem', '2:import-margin-calc', '3:label-quote-tools', '4:food-cost-calc', '5:delivery-margin-calc']);
  for (const t of W.DATA.tools.filter(t => t.id !== 'segeumsem')) { if (t.status === 'predeploy') assert.equal(t.url, null); else { assert.equal(t.status, 'live'); assert.match(t.url, /^https:\/\//); } }
  assert.equal(W.DATA.tools.find(t => t.id === 'segeumsem').status, 'live');
});
