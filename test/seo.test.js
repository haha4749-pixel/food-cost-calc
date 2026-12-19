/* 트랙2 0009 검색 노출(SEO)·JSON-LD·테크노트 실무 가이드 슬롯 테스트 (외부 패키지·외부 통신 없음, 2~5호 공용 같은 파일)
 *
 * - <head> JSON-LD 1개: SoftwareApplication(이름 = og:site_name, 설명 = description, Web·ko-KR·무료) + FAQPage, 주소 없음
 * - FAQPage 질문·답 = 화면 section#faq 글자 그대로(구글은 화면에 없는 FAQ 마크업을 허용하지 않음)
 * - 메타: title·description 길이, og:title/og:description 일치, format-detection, twitter:card 한 줄(launch-switch 삽입 자리)
 * - launch-switch 처럼 twitter:card 뒤에 canonical·og:url 을 넣어도 JSON-LD·FAQ·슬롯은 그대로(주소 의존 없음)
 * - 테크노트 슬롯: 1개, data-technote-slot = 이 도구, https://technotehq.com/posts/<slug>.html 2~4개, 쿼리·추적·target 없음
 * 실행: node --test test/   (python run_tests.py 가 함께 실행)
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
const ID = (html.match(/data-related-tools data-current="([^"]+)"/) || [])[1];
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
const plain = s => String(s).replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, k) => ENT[k]).replace(/\s+/g, ' ').trim();
const meta = (src, k) => { const m = src.match(new RegExp(`<meta\\s+(?:name|property)="${k}"\\s+content="([^"]*)"`)); return m ? m[1] : null; };
const ldBlocks = src => [...src.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => m[1]);
const visibleFaq = src => {
  const sec = (src.match(/<section class="faq-section" id="faq"[\s\S]*?<\/section>/) || [''])[0];
  return [...sec.matchAll(/<details class="faq-item"><summary[^>]*>([\s\S]*?)<\/summary>\s*<p[^>]*>([\s\S]*?)<\/p><\/details>/g)].map(m => [plain(m[1]), plain(m[2])]);
};
const TN_BEGIN = '<!-- BEGIN:TECHNOTE (트랙2 허브 technote.js 생성 — 직접 고치지 말 것) -->';
const TN_END = '<!-- END:TECHNOTE -->';
const slot = src => { const a = src.indexOf(TN_BEGIN); const b = src.indexOf(TN_END); return a >= 0 && b > a ? src.slice(a, b + TN_END.length) : null; };

/** 허브 scripts/launch-switch.mjs setHeadUrl 과 같은 방식: twitter:card 줄 바로 뒤에 canonical·og:url (같은 들여쓰기). */
function launchHead(src, url) {
  const m = src.match(/^([ \t]*)<meta name="twitter:card"[^>]*>\n/m);
  if (!m) throw new Error('twitter:card 줄 없음');
  const at = m.index + m[0].length;
  return src.slice(0, at) + `${m[1]}<link rel="canonical" href="${url}">\n${m[1]}<meta property="og:url" content="${url}">\n` + src.slice(at);
}

test('0009 도구 id 를 관련 도구 칸에서 읽음', () => {
  assert.ok(['import-margin-calc', 'label-quote-tools', 'food-cost-calc', 'delivery-margin-calc'].includes(ID), String(ID));
});

test('0009 <head> 의 JSON-LD 1개: SoftwareApplication + FAQPage, 주소 없음', () => {
  const b = ldBlocks(html);
  assert.equal(b.length, 1);
  assert.ok(html.indexOf(b[0]) < html.indexOf('</head>'), 'JSON-LD 는 <head> 안');
  const ld = JSON.parse(b[0]);
  assert.equal(ld['@context'], 'https://schema.org');
  assert.deepEqual(ld['@graph'].map(n => n['@type']), ['SoftwareApplication', 'FAQPage']);
  const app = ld['@graph'][0];
  assert.equal(app.name, meta(html, 'og:site_name'));
  assert.equal(app.description, meta(html, 'description'));
  assert.equal(app.operatingSystem, 'Web');
  assert.equal(app.inLanguage, 'ko-KR');
  assert.equal(app.isAccessibleForFree, true);
  assert.deepEqual(app.offers, { '@type': 'Offer', price: '0', priceCurrency: 'KRW' });
  assert.ok(Array.isArray(app.featureList) && app.featureList.length === 3 && app.featureList.every(s => s.length >= 8));
  assert.equal(b[0].split('"https://schema.org"').join('').match(/https?:\/\//), null, 'JSON-LD 에 주소 없음(launch-switch 는 canonical·og:url 만 바꿈)');
  assert.ok(!('url' in app) && !('aggregateRating' in app) && !('review' in app), '주소·가짜 평점 없음');
});

test('0009 FAQPage 질문·답 = 화면 자주 묻는 질문 글자 그대로', () => {
  const faq = visibleFaq(html);
  assert.ok(faq.length >= 4 && faq.length <= 6, `${faq.length}개`);
  const ld = JSON.parse(ldBlocks(html)[0])['@graph'][1];
  assert.equal(ld.inLanguage, 'ko-KR');
  assert.deepEqual(ld.mainEntity.map(q => [q['@type'], q.acceptedAnswer['@type']]), faq.map(() => ['Question', 'Answer']));
  assert.deepEqual(ld.mainEntity.map(q => [q.name, q.acceptedAnswer.text]), faq);
  for (const [q, a] of faq) { assert.ok(q.endsWith('?'), q); assert.ok(a.length >= 20 && a.length <= 200, a); }
  assert.match(html, /<section class="faq-section" id="faq" aria-labelledby="faq-h">\s*<h2 id="faq-h"[^>]*>자주 묻는 질문<\/h2>/);
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  assert.ok(main.includes('id="faq"'), 'FAQ 는 <main> 안');
});

test('0009 메타: 길이·og 일치·format-detection·twitter:card 한 줄', () => {
  const title = (html.match(/<title>([^<]+)<\/title>/) || [])[1];
  assert.ok(title.length >= 10 && title.length <= 70, `${title.length}자`);
  const desc = meta(html, 'description');
  assert.ok(desc.length >= 50 && desc.length <= 160, `${desc.length}자`);
  assert.equal(meta(html, 'og:title'), title);
  assert.equal(meta(html, 'og:description'), desc);
  assert.equal(meta(html, 'og:locale'), 'ko_KR');
  assert.equal(meta(html, 'format-detection'), 'telephone=no');
  assert.equal((html.match(/<meta name="twitter:card" content="summary">/g) || []).length, 1);
  assert.match(html, /<meta name="twitter:card" content="summary">\n(<link rel="canonical" href="https:\/\/[^"]+">\n<meta property="og:url" content="https:\/\/[^"]+">\n)?<meta name="format-detection" content="telephone=no">\n/);
});

test('0009 launch-switch 처럼 canonical·og:url 을 넣어도 JSON-LD·FAQ·슬롯은 그대로', () => {
  const base = html.includes('<link rel="canonical"') ? html.replace(/<link rel="canonical" href="[^"]+">\n<meta property="og:url" content="[^"]+">\n/, '') : html;
  const pub = launchHead(base, 'https://tools.track2-dryrun.test/' + ID + '/');
  assert.equal(meta(pub, 'og:url'), 'https://tools.track2-dryrun.test/' + ID + '/');
  assert.deepEqual(ldBlocks(pub), ldBlocks(html));
  assert.deepEqual(visibleFaq(pub), visibleFaq(html));
  assert.equal(slot(pub), slot(html));
  assert.match(pub, /<meta name="twitter:card" content="summary">\n<link rel="canonical"[^>]+>\n<meta property="og:url"[^>]+>\n<meta name="format-detection"/);
});

test('0009 테크노트 실무 가이드 슬롯: 1개·이 도구·technotehq.com 글만·추적 없음', () => {
  assert.equal(html.split(TN_BEGIN).length, 2, 'BEGIN 표지 1개');
  assert.equal(html.split(TN_END).length, 2, 'END 표지 1개');
  const s = slot(html);
  assert.match(s, new RegExp(`<section class="technote-guides" id="technote-guides" data-technote-slot="${ID}" lang="ko" aria-labelledby="technote-guides-h">`));
  assert.match(s, /<h2 id="technote-guides-h">실무 가이드 더 보기 \(테크노트\)<\/h2>/);
  const items = [...s.matchAll(/<li><a href="([^"]+)">([^<]+)<\/a> <span class="technote-why">([^<]+)<\/span><\/li>/g)];
  assert.ok(items.length >= 2 && items.length <= 4, `${items.length}개`);
  assert.equal(items.length, (s.match(/<a /g) || []).length, '모든 링크가 정해진 형식');
  for (const m of items) {
    assert.match(m[1], /^https:\/\/technotehq\.com\/posts\/[a-z0-9-]+\.html$/);
    assert.ok(m[2].length >= 10 && !m[2].includes('| 테크노트'), m[2]);
    assert.ok(m[3].length >= 8, m[3]);
  }
  assert.equal(new Set(items.map(m => m[1])).size, items.length, '같은 글 중복 없음');
  assert.ok(!/target=|utm_|[?#&]ref=|onclick|data-track|gtag|googletagmanager/i.test(s), '쿼리·추적·target 없음');
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  assert.ok(main.includes(TN_BEGIN), '슬롯은 <main> 안');
  assert.ok(html.indexOf(TN_END) < html.search(/<section class="related[^"]*" id="related-tools"/), '관련 도구 칸 앞');
  const rel = html.match(/<section class="related[^"]*" id="related-tools"[\s\S]*?<\/section>/)[0];
  assert.ok(!rel.includes('technotehq.com'), '관련 도구(허브 위젯) 칸은 그대로');
});

test('0009 스타일: FAQ·슬롯 규칙과 인쇄 시 숨김', () => {
  assert.match(css, /\.faq-section details \{/);
  assert.match(css, /\.technote-guides a \{/);
  assert.match(css, /@media print \{ \.faq-section, \.technote-guides \{ display: none !important; \} \}/);
});

test('0009 (영어 전환이 있는 도구) FAQ 문구 사전: 한국어 = 화면 기본 글자, 영어는 따로 있음', () => {
  if (!html.includes('data-i18n="faq_h"')) return; // 2호만 영어 전환
  const I = require(path.join(ROOT, 'i18n.js'));
  const faq = visibleFaq(html);
  assert.equal(I.ko.faq_h, '자주 묻는 질문');
  assert.ok(I.en.faq_h);
  faq.forEach(([q, a], i) => {
    assert.equal(I.ko[`faq_q${i + 1}`], q);
    assert.equal(I.ko[`faq_a${i + 1}`], a);
    assert.ok(I.en[`faq_q${i + 1}`] && I.en[`faq_q${i + 1}`] !== q && /\?$/.test(I.en[`faq_q${i + 1}`]));
    assert.ok(I.en[`faq_a${i + 1}`] && I.en[`faq_a${i + 1}`] !== a);
  });
});
