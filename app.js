/* 화면 연결부. 계산은 모두 calc.js(FoodCost)에 있다. 네트워크 호출·저장소 사용 없음. */
(function () {
  'use strict';
  var C = window.FoodCost;
  // 계산 방법을 보여 주는 예시 값(실제 거래 단가 아님)
  var EXAMPLE = [
    { name: '오이(예시)', price: '18,000', buyQty: '10', buyUnit: 'kg', useQty: '60', useUnit: 'kg', yieldPct: '90' },
    { name: '양조식초(예시)', price: '21,000', buyQty: '18', buyUnit: 'l', useQty: '15', useUnit: 'l', yieldPct: '' },
    { name: '설탕(예시)', price: '24,000', buyQty: '15', buyUnit: 'kg', useQty: '9', useUnit: 'kg', yieldPct: '' },
    { name: '정제소금(예시)', price: '9,000', buyQty: '20', buyUnit: 'kg', useQty: '1.5', useUnit: 'kg', yieldPct: '' }
  ];
  var FIELDS = ['basis', 'py', 'nw', 'pcs', 'pb', 'pkg', 'bx', 'oh', 'df', 'mg', 'fee', 'rnd', 'tax', 'offer'];
  var ROW_FIELDS = ['name', 'price', 'buyQty', 'buyUnit', 'useQty', 'useUnit', 'yieldPct'];
  var lastText = { cost: '', price: '' };
  var lastLine = '';

  function $(id) { return document.getElementById(id); }
  function val(id) {
    var el = $(id);
    return el.hasAttribute('data-num') ? C.normalizeNumInput(el.value) : el.value;
  }

  // ---------------------------------------------------------- 원재료 줄
  function addRow(data, focus) {
    var tpl = $('ing-row-tpl');
    var node = tpl.content.firstElementChild.cloneNode(true);
    data = data || {};
    ROW_FIELDS.forEach(function (f) {
      var el = node.querySelector('[data-f="' + f + '"]');
      if (data[f] !== undefined && data[f] !== '') el.value = data[f];
    });
    $('ing-list').appendChild(node);
    if (focus) node.querySelector('[data-f="name"]').focus();
    return node;
  }
  function rows() { return Array.prototype.slice.call(document.querySelectorAll('[data-ing-row]')); }
  function readRows() {
    return rows().map(function (r) {
      var o = {};
      ROW_FIELDS.forEach(function (f) { o[f] = r.querySelector('[data-f="' + f + '"]').value; });
      return o;
    });
  }
  function setRows(list) {
    var box = $('ing-list');
    while (box.firstChild) box.removeChild(box.firstChild);
    (list.length ? list : [{}]).forEach(function (d) { addRow(d); });
  }

  // ---------------------------------------------------------- 결과 렌더
  function render(boxId, sections) {
    var box = $(boxId);
    box.textContent = '';
    var lines = [];
    sections.forEach(function (sec) {
      var card = document.createElement('div');
      card.className = 'card' + (sec.error ? ' card-error' : '') + (sec.warn ? ' card-warn' : '');
      if (sec.title) {
        var h = document.createElement('h3');
        h.textContent = sec.title;
        card.appendChild(h);
        lines.push('[' + sec.title + ']');
      }
      if (sec.error) {
        var pe = document.createElement('p');
        pe.textContent = '확인 필요: ' + sec.error;
        card.appendChild(pe);
        lines.push(pe.textContent);
      }
      (sec.notes || []).forEach(function (n) {
        var pn = document.createElement('p');
        pn.className = 'warn';
        pn.textContent = '⚠ ' + n;
        card.appendChild(pn);
        lines.push(pn.textContent);
      });
      (sec.rows || []).forEach(function (r) {
        var row = document.createElement('div');
        row.className = 'row' + (r.strong ? ' strong' : '') + (r.cls ? ' ' + r.cls : '');
        var k = document.createElement('span'); k.className = 'k'; k.textContent = r.k;
        var v = document.createElement('span'); v.className = 'v'; v.textContent = r.v;
        row.appendChild(k); row.appendChild(v);
        card.appendChild(row);
        lines.push(r.k + ': ' + r.v);
      });
      box.appendChild(card);
    });
    return lines.join('\n');
  }

  function tryCalc(fn) {
    try { return { ok: fn() }; } catch (e) { return { error: e.message }; }
  }

  function calcCostView() {
    var r = tryCalc(function () {
      return C.calcCost({
        ingredients: readRows(), processYieldPct: val('py'), netWeight: val('nw'), pieces: val('pcs'), perBox: val('pb'),
        pkgPerPiece: val('pkg'), boxCost: val('bx'), batchOverhead: val('oh'), defectPct: val('df'), basis: val('basis')
      });
    });
    if (r.error) {
      lastText.cost = render('out-cost', [{ title: '원가 계산', error: r.error }]);
      return null;
    }
    var x = r.ok, W = C.formatWon, P = C.formatPct, G = C.formatWeight;
    var ingRows = x.lines.map(function (l) {
      var per = l.dim === 'w' ? C.formatWonFine(l.pricePerBase * 1000) + '/kg' : C.formatWonFine(l.pricePerBase) + '/개';
      var need = l.dim === 'w' ? G(l.needBase) : (Math.round(l.needBase * 100) / 100).toLocaleString('ko-KR') + '개';
      return { k: l.name, v: W(l.cost) + ' (' + P(l.share * 100) + ' · 구매 필요 ' + need + ' · ' + per + ')' };
    });
    ingRows.push({ k: '원재료비 합계', v: W(x.materialCost), strong: true });
    var batchRows = [
      { k: '배치 투입 중량(손질 후)', v: G(x.batchWeightG) },
      { k: '손질 로스(버려지는 양)', v: G(x.trimLossG) },
      { k: '완제품 중량(공정 수율 ' + P(x.processYieldPct) + ')', v: G(x.outputG) },
      { k: '완제품 수량', v: x.pieces > 0 ? x.pieces.toLocaleString('ko-KR') + '개' + (x.piecesFrom === 'weight' ? ' (중량 ÷ 내용량, 끝수 버림)' : ' (직접 입력)') : '-' }
    ];
    if (x.derivedYieldPct !== null) batchRows.push({ k: '실제 공정 수율(수량 × 내용량 ÷ 투입 중량)', v: P(x.derivedYieldPct) });
    batchRows.push({ k: '포장·부자재비(배치)', v: W(x.packaging) });
    batchRows.push({ k: '박스·외포장비(배치)', v: W(x.boxTotal) });
    batchRows.push({ k: '배치 가공비', v: W(x.overhead) });
    batchRows.push({ k: '배치 총원가', v: W(x.totalBatch), strong: true });
    var unitRows = [
      { k: C.BASIS_LABEL[x.basis] + ' 원가(양품 기준)', v: W(x.unitCost), strong: true },
      { k: '└ 재료', v: W(x.breakdown.material) },
      { k: '└ 포장·박스', v: W(x.breakdown.packaging) },
      { k: '└ 가공', v: W(x.breakdown.overhead) }
    ];
    if (x.defectPct > 0) unitRows.push({ k: '불량·폐기율 반영', v: P(x.defectPct) });
    if (x.basis !== 'piece' && x.perPiece !== null) unitRows.push({ k: '참고: 1개 원가', v: W(x.perPiece) });
    if (x.basis !== 'box' && x.perBox !== null) unitRows.push({ k: '참고: 1박스 원가', v: W(x.perBox) });
    if (x.basis !== 'kg' && x.perKg !== null) unitRows.push({ k: '참고: 1kg 원가', v: W(x.perKg) });
    lastText.cost = render('out-cost', [
      { title: C.BASIS_LABEL[x.basis] + ' 원가', rows: unitRows, notes: x.warnings },
      { title: '원재료별 원가(비중 · 로스 반영 구매 필요량 · 단가)', rows: ingRows },
      { title: '배치 생산량·부대비', rows: batchRows }
    ]);
    return x;
  }

  function calcPriceView(cost) {
    if (!cost) {
      lastText.price = render('out-price', [{ title: '납품단가 역산', error: '위 원가 계산을 먼저 맞춰 주세요' }]);
      showLine('');
      return;
    }
    var fee = val('fee'), step = Number(val('rnd')) || 0, taxable = val('tax') !== 'exempt';
    var W = C.formatWon, P = C.formatPct;
    var secs = [];
    var target = null;
    var t = tryCalc(function () { return C.marginTable(cost.unitCost, val('mg'), fee, step, taxable); });
    if (t.error) secs.push({ title: '목표 마진율별 권장 납품단가', error: t.error });
    else {
      var rowsOut = t.ok.map(function (r) {
        if (r.isTarget) target = r;
        return {
          k: '마진 ' + P(r.targetMarginPct, r.targetMarginPct % 1 ? 1 : 0) + (r.isTarget ? ' (목표)' : ''),
          v: W(r.price) + (taxable ? ' · 부가세 포함 ' + W(r.priceVat) : ' · 면세') + ' · 이익 ' + W(r.profit),
          strong: r.isTarget,
          cls: 'mrow'
        };
      });
      secs.push({ title: C.BASIS_LABEL[cost.basis] + ' 권장 납품단가(부가세 별도)', rows: rowsOut });
    }
    var offerOk = null; // 0008: 한 줄 요약에도 제시 단가 결과를 넣는다
    if (val('offer') !== '') {
      var o = tryCalc(function () { return C.marginForPrice(cost.unitCost, val('offer'), fee, taxable); });
      if (!o.error) offerOk = o.ok;
      if (o.error) secs.push({ title: '거래처 제시 단가 확인', error: o.error });
      else {
        var neg = o.ok.profit < 0;
        secs.push({ title: '거래처 제시 단가 확인', rows: [
          { k: '제시 단가', v: W(o.ok.price) + (taxable ? ' (부가세 포함 ' + W(o.ok.priceVat) + ')' : ' (면세)') },
          { k: '수수료', v: W(o.ok.fee) },
          { k: '이익(' + C.BASIS_LABEL[cost.basis] + ')', v: W(o.ok.profit), cls: neg ? 'neg' : 'pos' },
          { k: '마진율', v: P(o.ok.marginPct), strong: true, cls: neg ? 'neg' : '' },
          { k: '마크업(원가 대비)', v: P(o.ok.markupPct) }
        ], notes: neg ? ['제시 단가가 원가(수수료 포함)보다 낮습니다'] : [] });
      }
    }
    lastText.price = render('out-price', secs);
    showLine(target ? C.oneLine(cost, target, { feePct: Number(fee) || 0, taxable: taxable, offer: offerOk }) : C.oneLine(cost, null, { offer: offerOk }));
  }

  function recalc() { calcPriceView(calcCostView()); }

  // ---------------------------------------------------------- 복사
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('show'); }, 1800);
  }

  function copyText(text, done) {
    done = done || function (ok) { toast(ok ? '복사했습니다' : '복사하지 못했습니다. 길게 눌러 복사하세요'); };
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      done(ok);
    }
    // 권한 창·백그라운드 탭에서 writeText 가 끝나지 않는 경우가 있어 1.5초 안에 답이 없으면 폴백으로 넘긴다
    var settled = false;
    function finish(ok) { if (settled) return; settled = true; clearTimeout(timer); done(ok); }
    function fallbackOnce() { if (settled) return; settled = true; clearTimeout(timer); fallback(); }
    var timer = null;
    if (navigator.clipboard && window.isSecureContext) {
      timer = setTimeout(fallbackOnce, 1500);
      navigator.clipboard.writeText(text).then(function () { finish(true); }, fallbackOnce);
    } else fallback();
  }

  function showLine(text) {
    lastLine = text || '';
    var p = $('line-main'), b = $('copy-main');
    p.textContent = text || '원가를 계산하면 여기에 한 줄 요약이 나옵니다';
    p.classList.toggle('is-empty', !text);
    b.disabled = !text;
  }

  function selectText(node) { // 복사가 막힌 브라우저: 길게 눌러 복사할 수 있게 문장을 선택해 둔다
    try {
      var range = document.createRange();
      range.selectNodeContents(node);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (e) { /* 무시 */ }
  }

  function copyLine() {
    var b = $('copy-main');
    if (!lastLine) return;
    copyText(lastLine, function (ok) {
      if (!ok) { selectText($('line-main')); toast('복사하지 못했습니다. 선택된 문장을 길게 눌러 복사하세요'); return; }
      b.textContent = '복사됨';
      b.classList.add('copied');
      toast('복사했습니다');
      clearTimeout(b._t);
      b._t = setTimeout(function () { b.textContent = '한 줄 복사'; b.classList.remove('copied'); }, 2000);
    });
  }

  // ---------------------------------------------------------- 모바일 입력 편의
  // Enter(키패드의 '다음') → 다음 입력칸. 마지막 원재료 줄의 수율 칸이면 새 줄을 만들고,
  // enterkeyhint=done 칸이면 키패드를 닫고 결과(복사 카드)로 이동
  function focusables() {
    return Array.prototype.filter.call(document.querySelectorAll('main input, main select'), function (el) {
      return !el.disabled && el.type !== 'checkbox' && el.offsetParent !== null;
    });
  }
  function onEnter(e) {
    if (e.key !== 'Enter' || e.isComposing) return;
    var el = e.target;
    if (!el || el.tagName !== 'INPUT') return;
    e.preventDefault();
    var row = el.closest('[data-ing-row]');
    var all = rows();
    if (row && el.getAttribute('data-f') === 'yieldPct' && row === all[all.length - 1]) {
      addRow({}, true);
      return;
    }
    var list = focusables();
    var i = list.indexOf(el);
    if (el.getAttribute('enterkeyhint') !== 'done' && i >= 0 && i < list.length - 1) list[i + 1].focus();
    else {
      el.blur();
      var card = el.id === 'df' ? $('out-cost') : $('cc-main');
      if (card && card.scrollIntoView) card.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }
  // 원 단위 칸은 입력을 마치면 천단위 콤마로 보기 좋게 바꾼다(2만5천 → 25,000, 계산값은 같음)
  function onBlurNum(e) {
    var el = e.target;
    if (!el || el.getAttribute('data-num') !== 'won') return;
    var g = C.groupDigits(el.value);
    if (g !== el.value) el.value = g;
  }

  // ---------------------------------------------------------- 초기화
  function init() {
    setRows(EXAMPLE);
    Array.prototype.forEach.call(document.querySelectorAll('[data-num="won"]'), function (el) { el.value = C.groupDigits(el.value); });
    FIELDS.forEach(function (f) {
      $(f).addEventListener('input', recalc);
      $(f).addEventListener('change', recalc);
    });
    var list = $('ing-list');
    list.addEventListener('input', recalc);
    list.addEventListener('change', function (e) {
      // 구매 단위를 바꿨는데 투입 단위가 다른 종류(중량·부피 ↔ 개)면 투입 단위를 같이 맞춘다
      var el = e.target;
      if (el && el.getAttribute('data-f') === 'buyUnit') {
        var uu = el.closest('[data-ing-row]').querySelector('[data-f="useUnit"]');
        if (C.UNITS[el.value] && C.UNITS[uu.value] && C.UNITS[el.value].dim !== C.UNITS[uu.value].dim) uu.value = el.value;
      }
      recalc();
    });
    list.addEventListener('click', function (e) {
      var b = e.target.closest('[data-del-row]');
      if (!b) return;
      var r = b.closest('[data-ing-row]');
      if (rows().length > 1) r.parentNode.removeChild(r);
      else setRows([{}]);
      recalc();
    });
    $('btn-add-row').addEventListener('click', function () { addRow({}, true); });
    $('btn-example').addEventListener('click', function () { setRows(EXAMPLE); recalc(); toast('예시 값을 넣었습니다'); });
    $('btn-clear').addEventListener('click', function () { setRows([{}]); recalc(); });
    $('copy-main').addEventListener('click', copyLine);
    document.addEventListener('keydown', onEnter);
    document.addEventListener('focusout', onBlurNum);
    $('btn-copy').addEventListener('click', function () {
      copyText($('page-title').textContent + '\n' + lastText.cost + '\n' + lastText.price + (lastLine ? '\n' + lastLine : ''));
    });
    $('btn-print').addEventListener('click', function () { window.print(); });
    recalc();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
