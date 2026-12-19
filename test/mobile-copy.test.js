'use strict';
// 0008: 모바일 숫자 입력 점검과 한 줄 복사 요약의 실무 보강
//  - index.html 숫자 칸(원재료 표 포함): type=text + inputmode(정수 numeric, 원·소수 decimal) + autocomplete off + enterkeyhint
//  - 한 줄 요약: 거래처 제시 단가를 넣었으면 '제시 단가 ○원이면 마진 ○%(이익/손해)'까지 한 줄에 → 단가 협상 공유용
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../calc.js');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const attr = (tag, name) => { const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag); return m ? m[1] : null; };

const EX = [
  { name: '오이', price: '18,000', buyQty: '10', buyUnit: 'kg', useQty: '60', useUnit: 'kg', yieldPct: '85' },
  { name: '설탕', price: '25,000', buyQty: '15', buyUnit: 'kg', useQty: '8', useUnit: 'kg', yieldPct: '100' },
  { name: '식초', price: '12,000', buyQty: '18', buyUnit: 'L', useQty: '6', useUnit: 'L', yieldPct: '100' }
];

test('0008 숫자 칸(원재료 표 포함): type=text·inputmode·autocomplete off·enterkeyhint, type=number 없음', () => {
  const inputs = [...html.matchAll(/<input\b[^>]*>/g)].map(m => m[0]);
  const nums = inputs.filter(t => attr(t, 'data-num'));
  assert.ok(nums.length >= 14, `숫자 칸 ${nums.length}개`);
  for (const t of nums) {
    assert.equal(attr(t, 'type'), 'text', t);
    assert.equal(attr(t, 'inputmode'), attr(t, 'data-num') === 'int' ? 'numeric' : 'decimal', t);
    assert.equal(attr(t, 'autocomplete'), 'off', t);
    assert.ok(['next', 'done'].includes(attr(t, 'enterkeyhint')), t);
  }
  assert.ok(nums.some(t => /data-f="price"/.test(t)) && nums.some(t => /data-f="yieldPct"/.test(t)), '원재료 표 단가·수율 칸도 숫자 칸');
  assert.ok(!inputs.some(t => attr(t, 'type') === 'number'));
});

test('0008 oneLine: 제시 단가 이익·손해를 꼬리에, 앞부분(0001 형식)은 그대로', () => {
  const cost = { unitCost: 1946, basis: 'piece', defectPct: 2, breakdown: { material: 767, packaging: 425, overhead: 754 } };
  const t = C.priceForMargin(1946, 25, 0, 10, true);
  const head = '원가 계산(입력값 기준): 완제품 1개 원가 1,946원 (재료 767원·포장 425원·가공 754원, 불량 2% 반영) → 마진 25% 권장 납품단가 2,600원(부가세 별도, 포함 2,860원)';
  assert.equal(C.oneLine(cost, t, { feePct: 0, taxable: true }), head, '제시 단가 없으면 0001 과 같음');
  const good = C.marginForPrice(1946, 2400, 0, true);
  assert.equal(C.oneLine(cost, t, { feePct: 0, taxable: true, offer: good }), head + ' · 거래처 제시 단가 2,400원이면 마진 18.9%(완제품 1개 이익 454원)');
  const bad = C.marginForPrice(1946, 1800, 0, true);
  assert.ok(C.oneLine(cost, null, { offer: bad }).endsWith(' · 거래처 제시 단가 1,800원이면 마진 -8.1%(완제품 1개 146원 손해, 원가 미달)'));
  const box = C.oneLine({ ...cost, basis: 'box', defectPct: 0 }, null, { offer: C.marginForPrice(20000, 24000, 3, false) });
  assert.match(box, /거래처 제시 단가 24,000원이면 마진 13\.7%\(1박스 이익 3,280원\)$/);
  assert.equal(C.oneLine(cost, null, { offer: null }), C.oneLine(cost, null));
  assert.ok(!/보장|무조건|최고|확실/.test(box));
});

test('0008 실제 예시 데이터: calcCost → marginForPrice 결과로 만든 한 줄이 화면 값과 같은 기준', () => {
  const c = C.calcCost({ ingredients: EX, processYieldPct: '95', netWeight: '400', perBox: '12', pkgPerPiece: '350', boxCost: '800', batchOverhead: '150,000', defectPct: '2', basis: 'piece' });
  const o = C.marginForPrice(c.unitCost, '2,400', '0', true);
  const s = C.oneLine(c, null, { offer: o });
  assert.ok(s.includes('제시 단가 ' + C.formatWon(o.price) + '이면 마진 ' + C.formatPct(o.marginPct)));
  assert.ok(!s.includes('\n'));
});

test('0008 app.js: 제시 단가 결과를 한 줄 요약에 넘김(오류면 넘기지 않음)', () => {
  assert.match(app, /var offerOk = null;/);
  assert.match(app, /if \(!o\.error\) offerOk = o\.ok;/);
  assert.match(app, /C\.oneLine\(cost, target, \{ feePct: Number\(fee\) \|\| 0, taxable: taxable, offer: offerOk \}\)/);
  assert.match(app, /C\.oneLine\(cost, null, \{ offer: offerOk \}\)/);
});
