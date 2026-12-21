'use strict';
// 공개 준비(0003): 하단 안내(개인정보처리방침·면책·문의 자리표시)·privacy.html·OG/robots 메타·robots.txt·ads.txt,
// 공개 주소가 정해지기 전(위젯 데이터의 이 도구 url = null)에는 canonical·og:url·sitemap.xml 을 두지 않는다.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SELF = 'food-cost-calc';
const NAME = '식품 원가·배합비·납품단가 역산 계산기';
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = rd('index.html');
const privacy = rd('privacy.html');
const meta = (src, n) => (src.match(new RegExp(`<meta\\s+(?:name|property)="${n}"\\s+content="([^"]*)"`)) || [])[1];
const W = require('../related-tools.js');
const me = W.DATA.tools.find(t => t.id === SELF);

test('위젯 = 허브 0005 사본: 세금셈 관련 목록에 4호, 허브 url null, 이 도구 배포 전', () => {
  assert.deepEqual(W.DATA.tools.find(t => t.id === 'segeumsem').related, ['import-margin-calc', 'label-quote-tools', 'delivery-margin-calc', 'food-cost-calc']);
  // 0006: 배포 전이면 이 도구 url null, launch-switch 로 공개하면 live + https 주소. 허브 url 은 null 또는 https
  if (me.status === 'predeploy') assert.equal(me.url, null);
  else { assert.equal(me.status, 'live'); assert.match(me.url, /^https:\/\/[^/]+\/(.*\/)?$/); }
  assert.ok(W.DATA.hub.url === null || /^https:\/\/[^/]+\/(.*\/)?$/.test(W.DATA.hub.url));
});

test('SEO 메타: robots·OG·트위터 카드, og:title/description = title/description', () => {
  assert.equal(meta(html, 'robots'), 'index,follow');
  assert.equal(meta(html, 'og:type'), 'website');
  assert.equal(meta(html, 'og:site_name'), NAME);
  assert.equal(meta(html, 'og:locale'), 'ko_KR');
  assert.equal(meta(html, 'twitter:card'), 'summary');
  assert.equal(meta(html, 'og:title'), html.match(/<title>([^<]+)<\/title>/)[1]);
  assert.equal(meta(html, 'og:description'), meta(html, 'description'));
});

test('공개 주소 규칙: url null 이면 canonical·og:url·sitemap.xml·Sitemap 줄 없음(있으면 url 과 일치)', () => {
  const canon = (html.match(/<link rel="canonical" href="([^"]+)">/) || [])[1];
  const robots = rd('robots.txt');
  assert.match(robots, /^User-agent: \*\nAllow: \/\n/);
  if (me.url === null) {
    assert.equal(canon, undefined);
    assert.equal(meta(html, 'og:url'), undefined);
    assert.ok(!fs.existsSync(path.join(root, 'sitemap.xml')));
    assert.ok(!/^Sitemap:/m.test(robots));
  } else {
    assert.equal(canon, me.url);
    assert.equal(meta(html, 'og:url'), me.url);
    assert.match(rd('sitemap.xml'), new RegExp(`<loc>${me.url.replace(/[.?]/g, '\\$&')}</loc>`));
    assert.match(robots, new RegExp(`^Sitemap: ${me.url.replace(/[.?]/g, '\\$&')}sitemap\\.xml$`, 'm'));
  }
  assert.ok(rd('ads.txt').split('\n').every(l => !l.trim() || l.startsWith('#')), 'ads.txt 는 승인 전 주석만');
  assert.ok(!/pub-\d/.test(rd('ads.txt')));
});

test('하단 안내: </main> 바로 뒤, 개인정보처리방침·면책(#disclaimer)·문의 자리표시', () => {
  const m = html.match(/<\/main>\s*<footer class="site-footer[^"]*" id="site-footer">[\s\S]*?<\/footer>/);
  assert.ok(m, 'main 바로 뒤 footer 없음');
  const foot = m[0];
  assert.match(foot, /<a href="privacy\.html"[^>]*>개인정보처리방침<\/a>/);
  assert.match(foot, /<a href="#disclaimer"[^>]*>면책 안내<\/a>/);
  assert.match(foot, /footer-contact[^>]*>문의: haha4749@gmail\.com · GitHub Issues: https:\/\/github\.com\/haha4749-pixel\/track2-hub\/issues</);
  assert.match(html, /id="disclaimer"/);
  for (const src of [html, privacy]) {
    assert.deepEqual([...src.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)].map(m => m[0]).filter(e => e !== 'haha4749@gmail.com'), [], '정한 문의 창구 외 이메일 금지');
    assert.ok(!/\b0\d{1,2}-\d{3,4}-\d{4}\b/.test(src), '전화번호 형식 금지');
    assert.ok(!/adsbygoogle|ca-pub-|pagead2\.googlesyndication|googletagmanager|gtag\(|data-ad-client/.test(src), '광고·추적 코드 금지');
  }
});

test('privacy.html: 9개 항목·수집 없음·쿠키 없음·광고 도입 전 개정·문의 자리표시·외부 리소스 없음', () => {
  assert.match(privacy, /<html lang="ko">/);
  assert.equal(privacy.match(/<title>([^<]+)<\/title>/)[1], `개인정보처리방침 | ${NAME}`);
  const d = meta(privacy, 'description');
  assert.ok(d && d.length >= 50 && d.length <= 160, `description 길이 ${d && d.length}`);
  for (let n = 1; n <= 9; n++) assert.ok(privacy.includes(`<h2 id="pv-${n}">${n}. `), `${n}항 없음`);
  assert.match(privacy, /없습니다\. 이 도구는 회원가입/);
  assert.match(privacy, /서버로 전송하거나 데이터베이스에 저장하지 않습니다/);
  assert.match(privacy, /쿠키를 쓰지 않고/);
  assert.match(privacy, /Google AdSense/);
  assert.match(privacy, /도입 전에 이 방침에 제3자 이름·쿠키 사용 목적/);
  assert.match(privacy, /<p>운영자 문의 창구: haha4749@gmail\.com · GitHub Issues\(https:\/\/github\.com\/haha4749-pixel\/track2-hub\/issues\)/);
  assert.ok(privacy.includes(`<a href="./">← ${NAME}</a>`));
  assert.match(privacy, /<a href="\.\/#disclaimer">면책 안내<\/a>/);
  assert.ok(!/<script\b/.test(privacy), 'privacy.html 에 스크립트 없음');
  assert.ok(!/(src|href)="(https?:)?\/\//.test(privacy), 'privacy.html 외부 리소스·링크 없음');
  assert.match(privacy, /<link rel="stylesheet" href="style\.css">/);
});
