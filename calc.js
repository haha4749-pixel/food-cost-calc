/*
 * 식품 원가·배합비·로스율·납품단가 역산 계산 모듈 (순수 함수, 외부 의존·네트워크 호출 없음)
 * 브라우저: window.FoodCost / Node: require('./calc.js')
 *
 * 계산 순서
 *  1) 원재료 줄: 1g(또는 1mL·1개)당 단가 = 구매가 ÷ (구매량 × 단위 환산)
 *               실제 구매 필요량 = 투입량(손질 후) ÷ 손질 수율
 *               원재료비 = 구매 필요량 × 1g당 단가
 *  2) 배치 투입 중량 = 중량·부피 원재료 투입량 합(mL 은 1mL = 1g 로 환산, '개' 단위는 제외)
 *     완제품 중량 = 배치 투입 중량 × 공정 수율
 *     완제품 수량 = 직접 입력 값, 없으면 ⌊완제품 중량 ÷ 1개 내용량⌋ (끝수 버림)
 *  3) 배치 총원가 = 원재료비 + 배치 가공비 + 포장·부자재비 × 수량 + 박스비 × (수량 ÷ 입수)
 *     양품 기준 원가 = 배치 총원가 ÷ (수량 × (1 − 불량률))  → 1개 / 1박스(×입수) / 1kg
 *  4) 권장 납품단가 = 원가 ÷ (1 − 목표 마진율 − 거래처 수수료율), 올림 단위로 올림
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FoodCost = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var UNITS = {
    g: { dim: 'w', f: 1, label: 'g' },
    kg: { dim: 'w', f: 1000, label: 'kg' },
    ml: { dim: 'w', f: 1, label: 'mL' },
    l: { dim: 'w', f: 1000, label: 'L' },
    ea: { dim: 'n', f: 1, label: '개' }
  };
  var BASES = ['piece', 'box', 'kg'];
  var EPS = 1e-9;

  // ------------------------------------------------------- 숫자 입력 정리
  /**
   * 사람이 입력한 숫자 문자열 → 숫자 문자열.
   * 콤마·공백·₩·원·%·전각 숫자를 정리하고, 만·억·천 단위(예: "2만5천", "1.5만원", "3억")를 숫자로 바꾼다.
   * 숫자로 읽을 수 없으면 정리된 문자열을 그대로 돌려준다(이후 parseNum 이 오류로 처리).
   */
  function normalizeNumInput(s) {
    if (s === null || s === undefined) return '';
    var out = String(s).replace(/[\uFF10-\uFF19]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFF10 + 48); })
      .replace(/\uFF0E/g, '.').replace(/\uFF0C/g, ',');
    out = out.replace(/[\s,]/g, '').replace(/^[₩￦]+/, '').replace(/(원|%|％)$/, '');
    if (/[억만천]/.test(out)) {
      var m = /^(?:(\d+(?:\.\d+)?)?억)?(?:(\d+(?:\.\d+)?)?만)?(?:(\d+(?:\.\d+)?)?천)?(\d+(?:\.\d+)?)?$/.exec(out);
      if (!m || out === '') return out;
      var total = 0;
      var parts = [[m[1], 1e8, out.indexOf('억') >= 0], [m[2], 1e4, out.indexOf('만') >= 0], [m[3], 1e3, out.indexOf('천') >= 0]];
      for (var i = 0; i < parts.length; i++) {
        if (parts[i][2]) total += (parts[i][0] === undefined ? 1 : Number(parts[i][0])) * parts[i][1];
      }
      if (m[4] !== undefined) total += Number(m[4]);
      return String(Number(total.toFixed(6)));
    }
    return out;
  }

  /** 숫자 변환. 빈칸은 def(없으면 오류), 음수·숫자 아님은 오류. */
  function parseNum(v, label, opts) {
    opts = opts || {};
    var s = typeof v === 'number' ? String(v) : normalizeNumInput(v);
    if (s === '') {
      if (opts.def !== undefined) return opts.def;
      throw new Error(label + '을(를) 입력하세요');
    }
    if (!/^\d+(\.\d+)?$|^\d*\.\d+$/.test(s)) throw new Error(label + ': 숫자가 아닙니다 (' + String(v).slice(0, 20) + ')');
    var n = Number(s);
    if (!isFinite(n)) throw new Error(label + ': 숫자가 너무 큽니다');
    if (opts.positive && !(n > 0)) throw new Error(label + '은(는) 0보다 커야 합니다');
    if (opts.max !== undefined && n > opts.max) throw new Error(label + '은(는) ' + opts.max + ' 이하여야 합니다');
    if (opts.lt !== undefined && !(n < opts.lt)) throw new Error(label + '은(는) ' + opts.lt + ' 미만이어야 합니다');
    return n;
  }

  /** "1234567.5" → "1,234,567.5". 숫자 형식이 아니면 받은 값 그대로(사용자 입력을 지우지 않음). */
  function groupDigits(s) {
    var n = normalizeNumInput(s);
    var m = /^(\d+)(\.\d*)?$/.exec(n);
    if (!m) return s === null || s === undefined ? '' : String(s);
    var int = m[1].replace(/^0+(?=\d)/, '');
    return int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (m[2] || '');
  }

  function unitOf(u, label) {
    var k = String(u || '').toLowerCase();
    if (!UNITS[k]) throw new Error(label + ': 알 수 없는 단위 (' + u + ')');
    return UNITS[k];
  }

  // ------------------------------------------------------- 원재료 줄
  /**
   * line: { name, price(구매가, 원), buyQty(구매량), buyUnit, useQty(투입량, 손질 후), useUnit, yieldPct(손질 수율 %, 빈칸 100) }
   * 이름·구매가·투입량이 모두 빈 줄은 null(건너뜀).
   */
  function calcLine(line, idx) {
    line = line || {};
    var no = (idx === undefined ? '' : (idx + 1) + '번째 ') + '원재료';
    var name = String(line.name || '').trim();
    var empty = !name && normalizeNumInput(line.price) === '' && normalizeNumInput(line.useQty) === '';
    if (empty) return null;
    var label = name ? no + '(' + name.slice(0, 20) + ')' : no;
    var price = parseNum(line.price, label + ' 구매가');
    var buyQty = parseNum(line.buyQty, label + ' 구매량', { positive: true });
    var useQty = parseNum(line.useQty, label + ' 투입량');
    var yieldPct = parseNum(line.yieldPct, label + ' 손질 수율', { def: 100, positive: true, max: 100 });
    var bu = unitOf(line.buyUnit, label + ' 구매 단위');
    var uu = unitOf(line.useUnit, label + ' 투입 단위');
    if (bu.dim !== uu.dim) throw new Error(label + ': 구매 단위(' + bu.label + ')와 투입 단위(' + uu.label + ')를 같은 종류로 맞추세요 (중량·부피끼리, 개끼리)');
    var buyBase = buyQty * bu.f;
    var pricePerBase = price / buyBase;
    var useBase = useQty * uu.f;
    var needBase = useBase / (yieldPct / 100);
    return {
      name: name || no,
      dim: uu.dim,
      pricePerBase: pricePerBase,
      useBase: useBase,
      needBase: needBase,
      lossBase: needBase - useBase,
      yieldPct: yieldPct,
      cost: needBase * pricePerBase
    };
  }

  // ------------------------------------------------------- 배치 원가
  /**
   * p: {
   *   ingredients: [line...],
   *   processYieldPct(공정 수율 %, 빈칸 100), netWeight(1개 내용량 g, 선택), pieces(배치당 완제품 수량, 선택),
   *   perBox(박스 입수, 선택), pkgPerPiece(포장·부자재비 원/개), boxCost(박스·외포장비 원/박스),
   *   batchOverhead(배치 가공비 원: 인건비·수도광열·가스 등), defectPct(불량·폐기율 %), basis('piece'|'box'|'kg')
   * }
   */
  function calcCost(p) {
    p = p || {};
    var warnings = [];
    var lines = [];
    var src = p.ingredients || [];
    for (var i = 0; i < src.length; i++) {
      var r = calcLine(src[i], i);
      if (r) lines.push(r);
    }
    if (!lines.length) throw new Error('원재료를 한 줄 이상 입력하세요');
    var materialCost = 0, batchWeightG = 0, lossG = 0;
    for (var j = 0; j < lines.length; j++) {
      materialCost += lines[j].cost;
      if (lines[j].dim === 'w') { batchWeightG += lines[j].useBase; lossG += lines[j].lossBase; }
    }
    var processYieldPct = parseNum(p.processYieldPct, '공정 수율', { def: 100, positive: true, max: 100 });
    var netWeight = parseNum(p.netWeight, '1개 내용량', { def: 0 });
    var piecesIn = parseNum(p.pieces, '배치당 완제품 수량', { def: 0 });
    var perBox = parseNum(p.perBox, '박스 입수', { def: 0 });
    var pkgPerPiece = parseNum(p.pkgPerPiece, '포장·부자재비', { def: 0 });
    var boxCost = parseNum(p.boxCost, '박스·외포장비', { def: 0 });
    var overhead = parseNum(p.batchOverhead, '배치 가공비', { def: 0 });
    var defectPct = parseNum(p.defectPct, '불량·폐기율', { def: 0, lt: 100 });
    var basis = BASES.indexOf(p.basis) >= 0 ? p.basis : 'piece';

    var outputG = batchWeightG * processYieldPct / 100;
    var pieces = 0, piecesFrom = '';
    if (piecesIn > 0) { pieces = piecesIn; piecesFrom = 'input'; }
    else if (netWeight > 0 && outputG > 0) { pieces = Math.floor(outputG / netWeight + EPS); piecesFrom = 'weight'; }
    var outputKg = pieces > 0 && netWeight > 0 ? pieces * netWeight / 1000 : outputG / 1000;
    var derivedYieldPct = piecesFrom === 'input' && netWeight > 0 && batchWeightG > 0 ? pieces * netWeight / batchWeightG * 100 : null;
    if (derivedYieldPct !== null && derivedYieldPct > 100 + 1e-6) warnings.push('수량 × 내용량이 배치 투입 중량보다 큽니다. 투입량·내용량을 확인하세요');
    if (piecesFrom === 'weight' && pieces === 0) warnings.push('완제품 중량이 1개 내용량보다 적어 수량이 0개입니다');

    var packaging = 0, boxTotal = 0;
    if (pieces > 0) {
      packaging = pkgPerPiece * pieces;
      if (boxCost > 0) {
        if (perBox > 0) boxTotal = boxCost * pieces / perBox;
        else warnings.push('박스·외포장비를 나누려면 박스 입수를 넣으세요(지금은 제외)');
      }
    } else if (pkgPerPiece > 0 || boxCost > 0) {
      warnings.push('포장·박스비는 완제품 수량을 알 때만 넣습니다(1개 내용량 또는 수량 입력 필요, 지금은 제외)');
    }
    var totalBatch = materialCost + overhead + packaging + boxTotal;
    var good = 1 - defectPct / 100;

    var perPiece = pieces > 0 ? totalBatch / (pieces * good) : null;
    var perBoxCost = perPiece !== null && perBox > 0 ? perPiece * perBox : null;
    var perKg = outputKg > 0 ? totalBatch / (outputKg * good) : null;
    var unitCost = basis === 'piece' ? perPiece : basis === 'box' ? perBoxCost : perKg;
    if (unitCost === null) {
      if (basis === 'piece') throw new Error('완제품 1개 원가를 내려면 1개 내용량(g) 또는 배치당 완제품 수량을 넣으세요');
      if (basis === 'box') throw new Error('1박스 원가를 내려면 박스 입수와, 1개 내용량 또는 배치당 완제품 수량을 넣으세요');
      throw new Error('1kg 원가를 내려면 중량·부피 단위 원재료 투입량이 있어야 합니다');
    }
    // 원가 구성(기준 단위 1개당)
    var n = basis === 'piece' ? pieces * good : basis === 'box' ? pieces * good / perBox : outputKg * good;
    for (var k = 0; k < lines.length; k++) lines[k].share = materialCost > 0 ? lines[k].cost / materialCost : 0;
    return {
      lines: lines,
      materialCost: materialCost,
      batchWeightG: batchWeightG,
      trimLossG: lossG,
      processYieldPct: processYieldPct,
      outputG: outputG,
      pieces: pieces,
      piecesFrom: piecesFrom,
      outputKg: outputKg,
      derivedYieldPct: derivedYieldPct,
      packaging: packaging,
      boxTotal: boxTotal,
      overhead: overhead,
      totalBatch: totalBatch,
      defectPct: defectPct,
      basis: basis,
      perPiece: perPiece,
      perBox: perBoxCost,
      perKg: perKg,
      unitCost: unitCost,
      breakdown: {
        material: materialCost / n,
        packaging: (packaging + boxTotal) / n,
        overhead: overhead / n
      },
      warnings: warnings
    };
  }

  // ------------------------------------------------------- 납품단가 역산
  /** 올림. 부동소수 끝수(1000.0000000001)로 한 단계 더 올라가지 않도록 소수 6자리에서 먼저 정리한다. */
  function roundUpTo(x, step) {
    var v = Number(x.toFixed(6));
    if (!step || step <= 0) return v;
    return Math.ceil(Number((v / step).toFixed(6))) * step;
  }
  function roundHalfUp(x) { return Math.floor(Number(x.toFixed(6)) + 0.5); }

  function priceRow(cost, price, feePct, taxable) {
    var fee = price * feePct / 100;
    var profit = price - cost - fee;
    return {
      price: price,
      priceVat: taxable ? price + roundHalfUp(price * 0.1) : price,
      fee: fee,
      profit: profit,
      marginPct: price > 0 ? profit / price * 100 : -Infinity,
      markupPct: cost > 0 ? (price - cost) / cost * 100 : Infinity
    };
  }

  /** 목표 마진율(판매가 기준) → 권장 납품단가(부가세 별도). */
  function priceForMargin(cost, marginPct, feePct, step, taxable) {
    cost = parseNum(cost, '원가', { positive: true });
    var m = parseNum(marginPct, '목표 마진율', { lt: 100 });
    var f = parseNum(feePct, '거래처 수수료율', { def: 0, lt: 100 });
    if (m + f >= 100) throw new Error('목표 마진율 + 수수료율이 100% 이상이면 가격을 정할 수 없습니다');
    var raw = cost / (1 - (m + f) / 100);
    var price = roundUpTo(raw, Number(step) || 0);
    var r = priceRow(cost, price, f, taxable !== false);
    r.targetMarginPct = m;
    r.rawPrice = raw;
    return r;
  }

  /** 거래처 제시 단가 → 마진율. */
  function marginForPrice(cost, price, feePct, taxable) {
    cost = parseNum(cost, '원가', { positive: true });
    var pr = parseNum(price, '제시 단가', { positive: true });
    var f = parseNum(feePct, '거래처 수수료율', { def: 0, lt: 100 });
    return priceRow(cost, pr, f, taxable !== false);
  }

  /** 목표 마진율 주변 비교표: 목표 −10, −5, 0, +5, +10 %p 중 0 초과·(100 − 수수료) 미만만. */
  function marginTable(cost, marginPct, feePct, step, taxable) {
    var m = parseNum(marginPct, '목표 마진율', { lt: 100 });
    var f = parseNum(feePct, '거래처 수수료율', { def: 0, lt: 100 });
    var out = [];
    var deltas = [-10, -5, 0, 5, 10];
    for (var i = 0; i < deltas.length; i++) {
      var mm = Number((m + deltas[i]).toFixed(6));
      if (mm <= 0 || mm + f >= 100) continue;
      var r = priceForMargin(cost, mm, f, step, taxable);
      r.isTarget = deltas[i] === 0;
      out.push(r);
    }
    return out;
  }

  // ------------------------------------------------------- 표시 형식
  function formatWon(x) {
    if (x === null || x === undefined || !isFinite(x)) return '-';
    return Math.round(x).toLocaleString('ko-KR') + '원';
  }
  /** 원 단위 소수 1자리까지(작은 단가용): 1.25 → "1.3원", 1200 → "1,200원" */
  function formatWonFine(x) {
    if (x === null || x === undefined || !isFinite(x)) return '-';
    if (Math.abs(x) >= 100) return formatWon(x);
    return (Math.round(x * 10) / 10).toLocaleString('ko-KR', { maximumFractionDigits: 1 }) + '원';
  }
  function formatPct(x, digits) {
    if (x === null || x === undefined || !isFinite(x)) return '-';
    return x.toFixed(digits === undefined ? 1 : digits) + '%';
  }
  function formatWeight(g) {
    if (!isFinite(g)) return '-';
    if (g >= 1000) return (Math.round(g / 10) / 100).toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + 'kg';
    return (Math.round(g * 10) / 10).toLocaleString('ko-KR', { maximumFractionDigits: 1 }) + 'g';
  }

  var BASIS_LABEL = { piece: '완제품 1개', box: '1박스', kg: '1kg' };

  /**
   * 결과 한 줄 요약(메신저·메모 붙여넣기용).
   * 0008: opts.offer(marginForPrice 결과)가 있으면 '거래처 제시 단가 ○원이면 마진 ○%(이익/손해)'를 붙인다 —
   *       단가 협상 때 거래처가 부른 값이 남는지 한 줄로 공유하기 위함.
   */
  function oneLine(cost, target, opts) {
    opts = opts || {};
    if (!cost) return '';
    var b = cost.breakdown;
    var s = '원가 계산(입력값 기준): ' + BASIS_LABEL[cost.basis] + ' 원가 ' + formatWon(cost.unitCost) +
      ' (재료 ' + formatWon(b.material) + '·포장 ' + formatWon(b.packaging) + '·가공 ' + formatWon(b.overhead) +
      (cost.defectPct > 0 ? ', 불량 ' + formatPct(cost.defectPct, cost.defectPct % 1 ? 1 : 0) + ' 반영' : '') + ')';
    if (target) {
      s += ' → 마진 ' + formatPct(target.targetMarginPct, target.targetMarginPct % 1 ? 1 : 0) +
        (opts.feePct > 0 ? '(수수료 ' + formatPct(opts.feePct, opts.feePct % 1 ? 1 : 0) + ' 별도)' : '') +
        ' 권장 납품단가 ' + formatWon(target.price) + '(부가세 별도' +
        (opts.taxable === false ? ', 면세' : ', 포함 ' + formatWon(target.priceVat)) + ')';
    }
    var o = opts.offer;
    if (o && isFinite(o.price) && isFinite(o.profit)) {
      s += ' · 거래처 제시 단가 ' + formatWon(o.price) + '이면 마진 ' + formatPct(o.marginPct) + '(' + BASIS_LABEL[cost.basis] + ' ' +
        (o.profit < 0 ? formatWon(-o.profit) + ' 손해, 원가 미달' : '이익 ' + formatWon(o.profit)) + ')';
    }
    return s;
  }

  return {
    UNITS: UNITS,
    BASES: BASES,
    BASIS_LABEL: BASIS_LABEL,
    normalizeNumInput: normalizeNumInput,
    parseNum: parseNum,
    groupDigits: groupDigits,
    calcLine: calcLine,
    calcCost: calcCost,
    roundUpTo: roundUpTo,
    priceForMargin: priceForMargin,
    marginForPrice: marginForPrice,
    marginTable: marginTable,
    formatWon: formatWon,
    formatWonFine: formatWonFine,
    formatPct: formatPct,
    formatWeight: formatWeight,
    oneLine: oneLine
  };
});
