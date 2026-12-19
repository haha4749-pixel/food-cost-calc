'use strict';
// 0009: 트랙2 0010 감사 협의 ①·② 반영
//  ① 화면 이름 통일: 허브 카드·관련 도구 위젯·JSON-LD·og:site_name·테크노트 track2.json 이 모두 '식품 원가·배합비·납품단가 역산 계산기' 인데
//     도착 화면 h1·title 만 '식품 원가·배합비·로스율 계산기' 였음 → h1 = 이름, title = 이름 + ' | 로스율·수율 반영'(검색어 '로스율' 유지)
//  ② 휴대폰 터치 영역: 원재료 줄 '삭제' 버튼 40px → 44px 이상
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html');
const NAME = '식품 원가·배합비·납품단가 역산 계산기';
const meta = (h, k) => { const m = new RegExp('<meta (?:name|property)="' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '" content="([^"]*)">').exec(h); return m ? m[1] : null; };

// style.css 규칙을 선택자·본문으로 펼침(@media 안 규칙 포함, 주석 제거)
const css = read('style.css').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [];
css.replace(/([^{}]+)\{([^{}]*)\}/g, (m, sel, body) => { rules.push({ sels: sel.trim().split(',').map(s => s.trim().replace(/\s+/g, ' ')), body }); return m; });
const px = body => { const m = /(?:^|;)\s*min-height\s*:\s*([\d.]+)px/.exec(body); return m ? Number(m[1]) : null; };
// 선택자 끝 요소가 cls 인 규칙들의 min-height(px) 목록
const minHeights = test => rules.filter(r => r.sels.some(test)).map(r => [r.sels.join(', '), px(r.body)]).filter(x => x[1] !== null);

test('0009 이름 통일: h1 = 허브·위젯·JSON-LD·og:site_name 과 같은 이름', () => {
  assert.equal((html.match(/<h1 id="page-title">([^<]+)<\/h1>/) || [])[1], NAME);
  assert.equal(meta(html, 'og:site_name'), NAME);
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld['@graph'].find(x => x['@type'] === 'SoftwareApplication').name, NAME);
  const rel = read('related-tools.js');
  assert.ok(rel.includes('"name": "' + NAME + '"'), '관련 도구 위젯 데이터(허브 사본)의 4호 이름');
});

test('0009 이름 통일: title 은 이름으로 시작, og:title = title, 옛 이름(로스율 계산기) 없음', () => {
  const title = (html.match(/<title>([^<]+)<\/title>/) || [])[1];
  assert.ok(title.startsWith(NAME + ' | '), title);
  assert.ok(title.includes('로스율'), '검색어 로스율 유지');
  assert.ok(title.length >= 10 && title.length <= 70, title.length + '자');
  // 트랙2 0012(0011 협의 ③): 모바일 검색 결과에서 잘리지 않게 30자 이내 — '이름 | 로스율 반영'(꼬리 '·수율' 뺌, 수율은 설명·FAQ 에 그대로)
  assert.ok(title.length <= 30, title.length + '자(30자 넘음): ' + title);
  assert.equal(title, NAME + ' | 로스율 반영');
  assert.equal(meta(html, 'og:title'), title);
  for (const f of ['index.html', 'privacy.html', 'README.md', 'app.js'])
    assert.ok(!read(f).includes('로스율 계산기'), f + ' 에 옛 이름');
  assert.ok(read('README.md').split('\n')[0].includes(NAME), 'README 첫 줄');
});

test('0009 터치 영역: 원재료 줄 삭제 버튼(.btn-del)은 모든 화면 폭에서 min-height 44px 이상', () => {
  assert.match(html, /<button type="button" class="btn-del" data-del-row[^>]*>삭제<\/button>/);
  const hs = minHeights(s => /\.btn-del$/.test(s));
  assert.ok(hs.length >= 1, '삭제 버튼 min-height 규칙 없음');
  for (const [sel, h] of hs) assert.ok(h >= 44, sel + ' min-height ' + h + 'px');
});

test('0009 터치 영역: 탭 스타일(.tab)도 44px(지금 화면엔 없지만 2·3호와 같은 규칙)', () => {
  for (const [sel, h] of minHeights(s => /(^|\s)\.tab$/.test(s))) assert.ok(h >= 44, sel + ' ' + h + 'px');
});
