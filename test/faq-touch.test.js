'use strict';
// 트랙2 0012(0011 협의 ②): 자주 묻는 질문 제목(.faq-section summary) 휴대폰 터치 영역 24px → 44px 이상
//  위아래 여백(10px)을 details 에서 summary 로 옮겨 닫힌 상자 높이는 그대로 두고 누르는 영역만 넓힘
//  (실제 브라우저 실측은 저장소 밖 scripts\track2-mobile-e2e.mjs --touch44-0012: 390px CDP 로 제목 높이를 잰다)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html');

// style.css 규칙을 선택자·본문으로 펼침(@media 안 규칙 포함, 주석 제거)
const css = read('style.css').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [];
css.replace(/([^{}]+)\{([^{}]*)\}/g, (m, sel, body) => { rules.push({ sels: sel.trim().split(',').map(s => s.trim().replace(/\s+/g, ' ')), body }); return m; });
const decl = (body, prop) => { const m = new RegExp('(?:^|;)\\s*' + prop + '\\s*:\\s*([^;]+)').exec(body); return m ? m[1].trim() : null; };
const pxOf = v => (v && /^[\d.]+px$/.test(v) ? Number(v.slice(0, -2)) : null);

test('0012 자주 묻는 질문: details.faq-item 5개, 모두 summary 로 시작', () => {
  const items = [...html.matchAll(/<details class="faq-item">\s*<summary\b/g)];
  assert.equal(items.length, 5);
});

test('0012 FAQ 제목(.faq-section summary) min-height 44px 이상, 다른 규칙이 44px 아래로 덮어쓰지 않음(box-sizing: border-box 라 여백 포함)', () => {
  const rs = rules.filter(r => r.sels.some(s => /^\.faq-section( details)? summary$/.test(s)) && decl(r.body, 'min-height'));
  assert.ok(rs.length >= 1, 'FAQ 제목 min-height 규칙 없음');
  for (const r of rs) assert.ok(pxOf(decl(r.body, 'min-height')) >= 44, r.sels.join(', ') + ' min-height ' + decl(r.body, 'min-height'));
  assert.ok(rules.some(r => r.sels.includes('*') && decl(r.body, 'box-sizing') === 'border-box'), '* { box-sizing: border-box } 없음');
});

test('0012 닫힌 상자 높이 그대로: 위아래 여백은 summary(10px), details 는 좌우만', () => {
  const d = rules.find(r => r.sels.includes('.faq-section details') && decl(r.body, 'padding'));
  assert.ok(d, '.faq-section details padding 규칙 없음');
  assert.equal(decl(d.body, 'padding'), '0 12px');
  const s = rules.find(r => r.sels.includes('.faq-section summary'));
  assert.equal(decl(s.body, 'padding'), '10px 0');
  const p = rules.find(r => r.sels.includes('.faq-section details p'));
  assert.equal(decl(p.body, 'margin'), '0 0 10px', '펼친 답변 아래 여백');
});

test('0012 인쇄 때 FAQ 는 그대로 숨김', () => {
  assert.match(css, /@media print \{ \.faq-section, \.technote-guides \{ display: none !important; \} \}/);
});
