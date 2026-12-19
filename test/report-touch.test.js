'use strict';
// 트랙2 0013(0012 협의 ①): 1장 보고서 미리보기 열기(.report-bar .pr-details summary) 휴대폰 터치 영역 22px → 44px 이상
//  공용 print-report.css(세금셈·2~5호 5개 사본 동일) — 위아래 여백 10px, box-sizing: border-box 로 여백 포함 44px
//  (실제 브라우저 실측은 저장소 밖 scripts\track2-mobile-e2e.mjs --touch44-0013: 390px CDP 로 높이를 잰다)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const rulesOf = text => { const rules = []; text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/([^{}]+)\{([^{}]*)\}/g, (m, sel, body) => { rules.push({ sels: sel.trim().split(',').map(s => s.trim().replace(/\s+/g, ' ')), body }); return m; }); return rules; };
const decl = (body, prop) => { const m = new RegExp('(?:^|;)\\s*' + prop + '\\s*:\\s*([^;]+)').exec(body); return m ? m[1].trim() : null; };
const pxOf = v => (v && /^[\d.]+px$/.test(v) ? Number(v.slice(0, -2)) : null);

const prRules = rulesOf(read('print-report.css'));

test('0013 보고서 미리보기는 print-report.js 가 details.pr-details + summary 로 그린다(이 규칙이 필요한 이유)', () => {
  const js = read('print-report.js');
  assert.match(js, /mk\('details', 'pr-details'\)/);
  assert.match(js, /mk\('summary'\)/);
});

test('0013 보고서 미리보기 summary min-height 44px 이상, 다른 규칙이 44px 아래로 덮어쓰지 않음', () => {
  const rs = prRules.filter(r => r.sels.some(s => /\.pr-details summary$/.test(s)) && decl(r.body, 'min-height'));
  assert.ok(rs.length >= 1, '.pr-details summary min-height 규칙 없음');
  for (const r of rs) assert.ok(pxOf(decl(r.body, 'min-height')) >= 44, r.sels.join(', ') + ' min-height ' + decl(r.body, 'min-height'));
});

test('0013 보고서 미리보기 summary: 여백 포함 44px(box-sizing: border-box, 위아래 10px)', () => {
  const r = prRules.find(x => x.sels.includes('.report-bar .pr-details summary'));
  assert.ok(r, '.report-bar .pr-details summary 규칙 없음');
  assert.equal(decl(r.body, 'box-sizing'), 'border-box');
  assert.equal(decl(r.body, 'padding'), '10px 0');
});

test('0013 인쇄 때 보고서 칸은 그대로 숨김(1장 시트만 인쇄)', () => {
  const css = read('print-report.css');
  assert.match(css, /\.report-bar \{ display: none !important; \}/);
  assert.doesNotMatch(css, /@import|url\(/);
});
