'use strict';
// calc.js 단위 테스트 (손계산 기대값)
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../calc.js');

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);

const EX = [
  { name: '오이', price: '18,000', buyQty: '10', buyUnit: 'kg', useQty: '60', useUnit: 'kg', yieldPct: '90' },
  { name: '식초', price: '21,000', buyQty: '18', buyUnit: 'l', useQty: '15', useUnit: 'l', yieldPct: '' },
  { name: '설탕', price: '24,000', buyQty: '15', buyUnit: 'kg', useQty: '9', useUnit: 'kg' },
  { name: '소금', price: '9,000', buyQty: '20', buyUnit: 'kg', useQty: '1.5', useUnit: 'kg' }
];
const BASE = { ingredients: EX, processYieldPct: '95', netWeight: '400', perBox: '12', pkgPerPiece: '350', boxCost: '800', batchOverhead: '150,000', defectPct: '2', basis: 'piece' };

test('숫자 입력 정리: 콤마·원·%·전각·만/억/천', () => {
  const cases = {
    '25,000원': '25000', ' 1 234 ': '1234', '₩3,000': '3000', '12.5%': '12.5', '１２３': '123', '１２．５': '12.5',
    '2만5천': '25000', '1.5만': '15000', '1.5만원': '15000', '만원': '10000', '3억': '300000000', '1억2000만': '120000000',
    '천': '1000', '5천500': '5500', '1.1만': '11000', '0.3만': '3000', '': ''
  };
  for (const [k, v] of Object.entries(cases)) assert.equal(C.normalizeNumInput(k), v, k);
  assert.equal(C.normalizeNumInput('1억2천만'), '1억2천만'); // 읽을 수 없는 순서는 그대로 두고 parseNum 이 오류 처리
  assert.throws(() => C.parseNum('1억2천만', '구매가'), /숫자가 아닙니다/);
  assert.equal(C.normalizeNumInput(null), '');
});

test('parseNum: 빈칸 기본값, 음수·문자·범위 오류', () => {
  assert.equal(C.parseNum('', 'x', { def: 100 }), 100);
  assert.throws(() => C.parseNum('', '구매가'), /입력하세요/);
  assert.throws(() => C.parseNum('-5', '구매가'), /숫자가 아닙니다/);
  assert.throws(() => C.parseNum('abc', '구매가'), /숫자가 아닙니다/);
  assert.throws(() => C.parseNum('0', '구매량', { positive: true }), /0보다 커야/);
  assert.throws(() => C.parseNum('101', '수율', { max: 100 }), /100 이하/);
  assert.throws(() => C.parseNum('100', '불량률', { lt: 100 }), /100 미만/);
  assert.equal(C.parseNum('.5', 'x'), 0.5);
  assert.equal(C.parseNum(7, 'x'), 7);
});

test('groupDigits', () => {
  assert.equal(C.groupDigits('1234567.5'), '1,234,567.5');
  assert.equal(C.groupDigits('2만5천'), '25,000');
  assert.equal(C.groupDigits('007'), '7');
  assert.equal(C.groupDigits('abc'), 'abc');
  assert.equal(C.groupDigits(''), '');
});

test('원재료 줄: 단가 환산·손질 수율 반영 구매 필요량', () => {
  const r = C.calcLine(EX[0], 0);
  near(r.pricePerBase, 1.8);          // 18,000원 / 10,000g
  near(r.useBase, 60000);
  near(r.needBase, 60000 / 0.9);     // 66,666.7g
  near(r.cost, 120000);
  near(r.lossBase, 60000 / 0.9 - 60000);
  const g = C.calcLine({ name: 'g단위', price: '5000', buyQty: '500', buyUnit: 'g', useQty: '0.2', useUnit: 'kg', yieldPct: '80' });
  near(g.cost, 200 / 0.8 * 10);       // 10원/g × 250g = 2,500원
  const ea = C.calcLine({ name: '병', price: '30,000', buyQty: '100', buyUnit: 'ea', useQty: '3', useUnit: 'ea' });
  assert.equal(ea.dim, 'n');
  near(ea.cost, 900);
  assert.equal(C.calcLine({ name: '', price: '', useQty: '' }), null);
});

test('원재료 줄 오류: 단위 종류 불일치·구매량 0·수율 0/100 초과', () => {
  assert.throws(() => C.calcLine({ name: 'a', price: '1', buyQty: '1', buyUnit: 'kg', useQty: '1', useUnit: 'ea' }, 0), /같은 종류/);
  assert.throws(() => C.calcLine({ name: 'a', price: '1', buyQty: '0', buyUnit: 'kg', useQty: '1', useUnit: 'kg' }, 0), /0보다 커야/);
  assert.throws(() => C.calcLine({ name: 'a', price: '1', buyQty: '1', buyUnit: 'kg', useQty: '1', useUnit: 'kg', yieldPct: '0' }, 0), /0보다 커야/);
  assert.throws(() => C.calcLine({ name: 'a', price: '1', buyQty: '1', buyUnit: 'kg', useQty: '1', useUnit: 'kg', yieldPct: '120' }, 0), /100 이하/);
  assert.throws(() => C.calcLine({ name: 'a', price: '1', buyQty: '1', buyUnit: 'lb', useQty: '1', useUnit: 'kg' }, 0), /알 수 없는 단위/);
  assert.throws(() => C.calcLine({ name: '', price: '1', buyQty: '1', buyUnit: 'kg', useQty: '', useUnit: 'kg' }, 2), /3번째 원재료 투입량/);
});

test('예시 배치: 손계산 원가(개·박스·kg)', () => {
  const c = C.calcCost(BASE);
  near(c.materialCost, 120000 + 17500 + 14400 + 675);           // 152,575
  near(c.batchWeightG, 85500);
  near(c.outputG, 81225);
  assert.equal(c.pieces, 203);                                    // ⌊81,225 / 400⌋
  assert.equal(c.piecesFrom, 'weight');
  near(c.packaging, 350 * 203);
  near(c.boxTotal, 800 * 203 / 12);
  near(c.totalBatch, 152575 + 150000 + 71050 + 800 * 203 / 12);
  near(c.perPiece, c.totalBatch / (203 * 0.98));
  assert.equal(Math.round(c.perPiece), 1946);
  near(c.perBox, c.perPiece * 12);
  near(c.perKg, c.totalBatch / (203 * 0.4 * 0.98));
  near(c.breakdown.material + c.breakdown.packaging + c.breakdown.overhead, c.unitCost);
  near(c.lines.reduce((s, l) => s + l.share, 0), 1);
  assert.deepEqual(c.warnings, []);
});

test('기준 단위 전환: box·kg 은 같은 배치에서 일관', () => {
  const p = C.calcCost(BASE), b = C.calcCost({ ...BASE, basis: 'box' }), k = C.calcCost({ ...BASE, basis: 'kg' });
  near(b.unitCost, p.perPiece * 12);
  near(k.unitCost, p.perKg);
  near(b.breakdown.material, p.breakdown.material * 12);
  near(k.breakdown.overhead * 0.4, p.breakdown.overhead);
});

test('수량 직접 입력: 실제 공정 수율 역산, 초과 경고', () => {
  const c = C.calcCost({ ...BASE, pieces: '200' });
  assert.equal(c.pieces, 200);
  assert.equal(c.piecesFrom, 'input');
  near(c.derivedYieldPct, 200 * 400 / 85500 * 100);
  const over = C.calcCost({ ...BASE, pieces: '300' });
  assert.ok(over.warnings.some(w => /투입 중량보다 큽니다/.test(w)));
});

test('내용량·수량 없이 kg 기준: 포장비는 경고 후 제외', () => {
  const c = C.calcCost({ ...BASE, netWeight: '', basis: 'kg' });
  assert.equal(c.pieces, 0);
  near(c.perKg, (152575 + 150000) / (81.225 * 0.98));
  assert.equal(c.packaging, 0);
  assert.ok(c.warnings.some(w => /포장·박스비/.test(w)));
  assert.throws(() => C.calcCost({ ...BASE, netWeight: '' }), /1개 내용량\(g\) 또는 배치당 완제품 수량/);
  assert.throws(() => C.calcCost({ ...BASE, perBox: '', basis: 'box' }), /박스 입수/);
});

test('박스비가 있는데 입수가 없으면 경고 후 제외', () => {
  const c = C.calcCost({ ...BASE, perBox: '' });
  assert.equal(c.boxTotal, 0);
  assert.ok(c.warnings.some(w => /박스 입수/.test(w)));
});

test('개 단위 원재료는 배치 중량에서 빠지고 원가에는 들어감', () => {
  const c = C.calcCost({ ...BASE, ingredients: EX.concat([{ name: '스티커', price: '10,000', buyQty: '1000', buyUnit: 'ea', useQty: '203', useUnit: 'ea' }]) });
  near(c.batchWeightG, 85500);
  near(c.materialCost, 152575 + 2030);
});

test('원재료 없음·전부 빈 줄은 오류', () => {
  assert.throws(() => C.calcCost({ ingredients: [] }), /한 줄 이상/);
  assert.throws(() => C.calcCost({ ingredients: [{}, { name: ' ' }] }), /한 줄 이상/);
  assert.throws(() => C.calcCost({ ...BASE, defectPct: '100' }), /불량·폐기율은\(는\) 100 미만/);
});

test('납품단가 역산: 마진·수수료·올림·부가세', () => {
  const r = C.priceForMargin(1946.106, 25, 0, 10, true);
  near(r.rawPrice, 1946.106 / 0.75);
  assert.equal(r.price, 2600);
  assert.equal(r.priceVat, 2860);
  const f = C.priceForMargin(1000, 20, 10, 0, true);
  near(f.price, 1000 / 0.7);
  near(f.marginPct, 20);
  near(f.fee, f.price * 0.1);
  assert.equal(C.priceForMargin(1000, 20, 0, 100, false).price, 1300);
  assert.equal(C.priceForMargin(1000, 20, 0, 100, false).priceVat, 1300); // 면세
  assert.equal(C.priceForMargin(750, 25, 0, 10, true).price, 1000);        // 정확히 나눠떨어지면 한 단계 더 올리지 않음
  assert.equal(C.priceForMargin(700, 30, 0, 1, true).price, 1000);
  assert.equal(C.priceForMargin(1001, 0, 0, 1, true).priceVat, 1101);      // 100.1 → 반올림 100
  assert.throws(() => C.priceForMargin(1000, 90, 10, 10), /100% 이상/);
  assert.throws(() => C.priceForMargin(0, 20, 0, 10), /0보다 커야/);
});

test('제시 단가 → 마진, 손실 표시', () => {
  const r = C.marginForPrice(1946, '2,500', 5, true);
  near(r.profit, 2500 - 1946 - 125);
  near(r.marginPct, (2500 - 1946 - 125) / 2500 * 100);
  near(r.markupPct, (2500 - 1946) / 1946 * 100);
  assert.equal(r.priceVat, 2750);
  assert.ok(C.marginForPrice(1946, 1800, 0).profit < 0);
});

test('마진 비교표: 목표 ±5·±10%p, 범위 밖 제외', () => {
  const t = C.marginTable(1000, 25, 0, 10, true);
  assert.deepEqual(t.map(r => r.targetMarginPct), [15, 20, 25, 30, 35]);
  assert.equal(t.filter(r => r.isTarget).length, 1);
  assert.deepEqual(C.marginTable(1000, 8, 0, 10).map(r => r.targetMarginPct), [3, 8, 13, 18]);
  assert.deepEqual(C.marginTable(1000, 85, 5, 10).map(r => r.targetMarginPct), [75, 80, 85, 90]);
});

test('표시 형식', () => {
  assert.equal(C.formatWon(1946.106), '1,946원');
  assert.equal(C.formatWon(null), '-');
  assert.equal(C.formatWonFine(1.85), '1.9원');
  assert.equal(C.formatWonFine(1800), '1,800원');
  assert.equal(C.formatPct(25.149), '25.1%');
  assert.equal(C.formatWeight(81225), '81.23kg');
  assert.equal(C.formatWeight(400), '400g');
});

test('한 줄 요약: 기준·원가·구성·마진·납품단가·부가세 표기, 과장 표현 없음', () => {
  const c = C.calcCost(BASE);
  const t = C.priceForMargin(c.unitCost, 25, 0, 10, true);
  const s = C.oneLine(c, t, { feePct: 0, taxable: true });
  assert.equal(s, '원가 계산(입력값 기준): 완제품 1개 원가 1,946원 (재료 767원·포장 425원·가공 754원, 불량 2% 반영) → 마진 25% 권장 납품단가 2,600원(부가세 별도, 포함 2,860원)');
  const s2 = C.oneLine(C.calcCost({ ...BASE, basis: 'box', defectPct: '0' }), C.priceForMargin(1000, 12.5, 3, 10, false), { feePct: 3, taxable: false });
  assert.match(s2, /^원가 계산\(입력값 기준\): 1박스 원가 /);
  assert.match(s2, /마진 12\.5%\(수수료 3% 별도\) 권장 납품단가 [\d,]+원\(부가세 별도, 면세\)$/);
  assert.ok(!/불량/.test(s2));
  assert.equal(C.oneLine(null), '');
  assert.ok(!/보장|무조건|최고|확실/.test(s + s2));
});
