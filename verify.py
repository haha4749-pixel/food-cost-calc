#!/usr/bin/env python3
"""식품 원가·배합비·납품단가 역산 계산기(트랙2 4호) index.html 및 정적 파일 검증 (파이썬 표준 라이브러리만).

- 필수 id 존재, id 중복 없음, 원재료 줄 <template> 안에는 id 없음(줄 복제 시 중복 방지)
- 외부 스크립트/스타일/이미지/iframe 없음(로컬 파일만), 인라인 script 없음, 인라인 이벤트 핸들러는 onsubmit 만 허용
- meta viewport / meta description / title / lang
- 광고 자리는 빈 placeholder(실제 AdSense 코드·게시자 ID·추적 코드 없음)
- 관련 도구 칸은 트랙2 허브 위젯(data-related-tools, data-current="food-cost-calc") — 정적 링크 없음
- 모바일 입력: type=number 없음, 숫자 칸(data-num)은 type=text + inputmode + enterkeyhint
- 납품단가 결과 아래 한 줄 복사 카드(요약 문장 + 복사 버튼)
- 예시 값 안내(예시 표기)·면책 문구(참고용·보장하지 않음)·과장 표현 금지
- JS 파일에 네트워크 호출(fetch/XMLHttpRequest/WebSocket/sendBeacon/외부 URL)·eval·innerHTML·저장소 사용 없음
- 저장소에 desktop.ini 없음, test/ 아래에는 *.test.js 만

사용: python verify.py   (종료 코드 0 = 통과)
"""
import json
import os
import re
import subprocess
import sys
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.abspath(__file__))

REQUIRED_IDS = [
    # ① 원재료
    "panel-ing", "ing-list", "ing-row-tpl", "btn-add-row", "btn-example", "btn-clear",
    # ② 생산·포장·가공
    "panel-batch", "basis", "py", "nw", "pcs", "pb", "pkg", "bx", "oh", "df", "out-cost",
    # ③ 납품단가
    "panel-price", "mg", "fee", "rnd", "tax", "offer", "out-price",
    # 한 줄 복사 카드·공통
    "cc-main", "line-main", "copy-main", "btn-copy", "btn-print", "toast", "page-title", "example-note",
    "ad-top", "ad-bottom", "related-tools", "disclaimer",
]
LOCAL_FILES = ["index.html", "calc.js", "app.js", "style.css", "README.md", "run_tests.py", "print-report.js", "print-report.css",
               "related-tools.js", "related-tools.css", ".gitignore", ".gitattributes",
               "privacy.html", "robots.txt", "ads.txt"]
JS_FILES = ["calc.js", "app.js", "print-report.js"]
WIDGET_JS = "related-tools.js"  # 트랙2 허브 0004 integration/related-tools.js 사본(데이터에 공개 도구 주소가 있어 https 규칙만 제외)
ROW_FIELDS = ("name", "price", "buyQty", "buyUnit", "useQty", "useUnit", "yieldPct")
VOID = ("input", "meta", "link", "br", "img")


class Collector(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tags = []          # (tag, attrs dict)
        self.text_by_id = {}
        self._stack = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.tags.append((tag, a))
        if tag not in VOID:
            self._stack.append(a.get("id"))

    def handle_endtag(self, tag):
        if tag not in VOID and self._stack:
            self._stack.pop()

    def handle_data(self, data):
        for i in self._stack:
            if i:
                self.text_by_id[i] = self.text_by_id.get(i, "") + data


def is_external(url):
    return bool(re.match(r"^\s*(https?:)?//", url or "", re.I)) or (url or "").strip().lower().startswith("data:text/javascript")


def main():
    errors = []
    checks = 0

    def check(cond, msg):
        nonlocal checks
        checks += 1
        if not cond:
            errors.append(msg)

    for f in LOCAL_FILES:
        check(os.path.isfile(os.path.join(ROOT, f)), f"파일 없음: {f}")

    with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as fh:
        html = fh.read()
    with open(os.path.join(ROOT, "app.js"), encoding="utf-8") as fh:
        app_src = fh.read()
    p = Collector()
    p.feed(html)

    ids = [a.get("id") for _, a in p.tags if a.get("id")]
    dup = sorted({i for i in ids if ids.count(i) > 1})
    check(not dup, f"id 중복: {dup}")
    for rid in REQUIRED_IDS:
        check(rid in ids, f"필수 id 없음: #{rid}")

    html_tag = next((a for t, a in p.tags if t == "html"), {})
    check(html_tag.get("lang") == "ko", "html lang=\"ko\" 아님")
    metas = [a for t, a in p.tags if t == "meta"]
    vp = next((m for m in metas if m.get("name") == "viewport"), None)
    check(vp is not None and "width=device-width" in (vp.get("content") or ""), "meta viewport(width=device-width) 없음")
    desc = next((m for m in metas if m.get("name") == "description"), None)
    check(desc is not None and 50 <= len(desc.get("content") or "") <= 160, "meta description 없음 또는 길이(50~160자) 벗어남")
    check(any(m.get("charset", "").lower() == "utf-8" for m in metas), "meta charset utf-8 없음")
    check(re.search(r"<title>[^<]{10,}</title>", html) is not None, "title 없음")

    scripts = [a for t, a in p.tags if t == "script" and a.get("type") != "application/ld+json"]  # 0009: JSON-LD 는 실행 스크립트가 아님(아래 따로 검사)
    for s in scripts:
        src = s.get("src")
        check(src is not None, "인라인 script 금지(파일로 분리)")
        check(not is_external(src), f"외부 스크립트: {src}")
        if src:
            check(os.path.isfile(os.path.join(ROOT, src)), f"스크립트 파일 없음: {src}")
    order = [s.get("src") for s in scripts]
    check(order == ["calc.js", "app.js", "print-report.js", "related-tools.js"], "스크립트 순서(calc.js → app.js → print-report.js → related-tools.js) 잘못됨")
    # 0007 1장 보고서(인쇄·PDF)·보고용 텍스트
    check(len(re.findall(r"data-print-report", html)) == 1 and 'id="report-bar"' in html, "0007: 보고서 칸(#report-bar[data-print-report]) 1개 없음")
    check('<link rel="stylesheet" href="print-report.css">' in html, "0007: print-report.css 링크 없음")
    prcss = open(os.path.join(ROOT, "print-report.css"), encoding="utf-8").read()
    check("@media print" in prcss and "@page { size: A4 portrait; margin: 12mm; }" in prcss and re.search(r"@import|url\(", prcss) is None,
          "0007: print-report.css 에 A4 1장 인쇄 규칙이 없거나 외부 리소스가 있음")
    prjs = open(os.path.join(ROOT, "print-report.js"), encoding="utf-8").read()
    check("innerHTML" not in prjs and "VERSION = '0008'" in prjs, "0007: print-report.js 는 innerHTML 없이 DOM 으로만 그림")
    # 0008 CSV(엑셀) 내려받기: UTF-8 BOM·브라우저 안 Blob·임시 주소 해제, 테스트 파일
    check(os.path.exists(os.path.join(ROOT, "test", "csv-export.test.js")) and "function toCsv(" in prjs and "'\\uFEFF'" in prjs and "revokeObjectURL" in prjs and "pr-csv" in prjs, "0008: CSV(엑셀) 내려받기(BOM·Blob·주소 해제)·test/csv-export.test.js 없음")
    check('data-print-btn="btn-print"' in html and 'id="btn-print"' in html, "0007: 기존 인쇄 버튼(#btn-print)이 1장 보고서 인쇄로 연결되지 않음")

    widget_tag = next((s for s in scripts if s.get("src") == WIDGET_JS), {})
    check("defer" in widget_tag, "related-tools.js 는 defer 로 불러야 함(app.js 다음 실행)")
    links = [a.get("href") for t, a in p.tags if t == "link"]
    check("related-tools.css" in links and "style.css" in links, "style.css / related-tools.css 링크 없음")
    for t, a in p.tags:
        for attr in ("href", "src", "action", "data", "poster"):
            if attr in a and t != "a" and not (t == "link" and a.get("rel") == "canonical"):  # canonical 은 주소 표기(공개 주소와 같은지 따로 검사)
                check(not is_external(a[attr]), f"외부 리소스: <{t} {attr}={a[attr]}>")
        if t in ("iframe", "object", "embed", "img"):
            errors.append(f"허용하지 않는 태그: <{t}>")
        for attr in a:
            if attr.startswith("on") and attr != "onsubmit":
                errors.append(f"인라인 이벤트 핸들러 금지: <{t} {attr}>")
            if attr == "onsubmit":
                check(a[attr] == "return false", f"onsubmit 은 'return false' 만 허용: {a[attr]}")

    # 광고 자리: 빈 placeholder 만, 추적 코드 없음
    ad_slots = [a for t, a in p.tags if "ad-slot" in (a.get("class") or "").split()]
    check(len(ad_slots) >= 2, "광고 placeholder(.ad-slot) 2개 이상 필요")
    for a in ad_slots:
        check(a.get("data-ad-placeholder"), f"광고 자리 data-ad-placeholder 없음: #{a.get('id')}")
    everything = (html + app_src).lower()
    for bad in ("adsbygoogle", "ca-pub-", "pagead2.googlesyndication", "googletagmanager", "gtag(", "data-ad-client",
                "google-analytics", "fbq(", "clarity.ms", "hotjar"):
        check(bad not in everything, f"실제 광고/추적 코드 흔적: {bad}")

    # 관련 도구: 허브 위젯 칸, 정적 링크 없음
    m = re.search(r'<section[^>]*id="related-tools".*?</section>', html, re.S)
    check(m is not None, "관련 도구 섹션 없음")
    if m:
        sec = m.group(0)
        check("<a " not in sec and "href" not in sec, "관련 도구 칸에 정적 링크가 있음(링크는 위젯이 공개 도구만 만듦)")
        check("data-related-tools" in sec and 'data-current="food-cost-calc"' in sec, "관련 도구 칸에 data-related-tools / data-current 없음")
        check("<ul>" in sec, "관련 도구 칸에 <ul> 없음")

    # 모바일 입력: 숫자 칸
    inputs = [a for t, a in p.tags if t == "input"]
    check(not any(a.get("type") == "number" for a in inputs), "type=number 입력칸이 남아 있음(콤마 입력·키패드 문제)")
    nums = [a for a in inputs if "data-num" in a]
    check(len(nums) == 15, f"숫자 칸(data-num) 수(정적 11 + 템플릿 4 = 15) 다름: {len(nums)}")
    for a in nums:
        name = a.get("id") or a.get("data-f")
        check(a.get("type") == "text", f"#{name}: 숫자 칸은 type=text")
        check(a.get("inputmode") in ("decimal", "numeric"), f"#{name}: inputmode 없음")
        check(a.get("enterkeyhint") in ("next", "done"), f"#{name}: enterkeyhint 없음")
        check(a.get("data-num") in ("won", "dec", "int"), f"#{name}: data-num 값")
    check(sum(1 for a in nums if a.get("enterkeyhint") == "done") >= 2, "패널 마지막 숫자 칸 enterkeyhint=done 없음")
    tpl = re.search(r'<template id="ing-row-tpl">(.*?)</template>', html, re.S)
    check(tpl is not None and ' id="' not in tpl.group(1), "원재료 줄 템플릿 없음 또는 템플릿 안에 id 있음(복제 시 중복)")
    if tpl:
        for f in ROW_FIELDS:
            check(f'data-f="{f}"' in tpl.group(1), f"원재료 줄 템플릿에 data-f={f} 없음")

    # 한 줄 복사 카드: 납품단가 결과 바로 아래
    cm = re.search(r'id="out-price"[^>]*></div>\s*<div class="copy-card" id="cc-main">\s*<p class="copy-line" id="line-main"[^>]*></p>\s*'
                   r'<button type="button" class="btn-copy-line" id="copy-main" data-copy-line="main"', html)
    check(cm is not None, "납품단가 결과 아래 한 줄 복사 카드 구조 없음")

    # 예시 표기·면책·과장 표현
    dis = p.text_by_id.get("disclaimer", "")
    check("참고용" in dis and "예시" in dis and "보장하지 않습니다" in dis, "면책 문구에 참고용·예시·보장하지 않음 안내 없음")
    check("예시" in p.text_by_id.get("example-note", ""), "예시 값 안내 없음")
    ex = re.search(r"var EXAMPLE = \[(.*?)\];", app_src, re.S)
    names = re.findall(r"name: '([^']*)'", ex.group(1)) if ex else []
    check(len(names) >= 3 and all(n.endswith("(예시)") for n in names), "예시 원재료 이름에 (예시) 표기 없음")
    for bad in ("무조건", "100% 정확", "수익 보장", "확실한 수익", "최저가 보장", "대박", "업계 최고"):
        check(bad not in html and bad not in app_src, f"과장·보장 표현: {bad}")

    # JS 네트워크 호출 등 금지
    banned = (r"\bfetch\s*\(", r"XMLHttpRequest", r"WebSocket", r"sendBeacon", r"https?://", r"\bimport\s*\(", r"\beval\s*\(", r"innerHTML",
              r"outerHTML", r"document\.write", r"localStorage", r"sessionStorage", r"document\.cookie", r"new Function", r"insertAdjacentHTML")
    for f in JS_FILES + [WIDGET_JS]:
        with open(os.path.join(ROOT, f), encoding="utf-8") as fh:
            src = fh.read()
        for pat in banned:
            if f == WIDGET_JS and pat == r"https?://":
                continue  # 위젯 데이터의 공개 도구 주소(링크 대상일 뿐 요청 아님)
            check(re.search(pat, src) is None, f"{f}: 금지 패턴 {pat}")
    with open(os.path.join(ROOT, WIDGET_JS), encoding="utf-8") as fh:
        wsrc = fh.read()
    check("BEGIN GENERATED DATA" in wsrc and '"food-cost-calc"' in wsrc and '"delivery-margin-calc"' in wsrc, "related-tools.js 가 4·5호를 포함한 허브 위젯(0004) 사본이 아님")
    check(re.search(r'"hub": \{[^}]*"url": (null|"https://[^"]+/")', wsrc) is not None, "related-tools.js: hub.url 이 빈 값이 아님(배포 때 확정)")
    for u in re.findall(r"https?://[^\s\"']+", wsrc):
        check(u.startswith("https://"), f"related-tools.js: https 아닌 주소 {u}")
    with open(os.path.join(ROOT, "style.css"), encoding="utf-8") as fh:
        css = fh.read()
    check(re.search(r"@import|url\(\s*['\"]?(https?:)?//", css) is None, "style.css 외부 리소스")

    # 공개 준비(0003): 하단 안내·privacy.html·SEO 메타·robots.txt·ads.txt. 공개 주소(위젯 데이터의 이 도구 url)가
    # 없으면 canonical·og:url·sitemap.xml·Sitemap 줄을 두지 않는다(가짜 주소 금지). 문의는 자리표시만(연락처 형식 금지).
    def meta_of(src, key):
        mm = re.search(r'<meta\s+(?:name|property)="%s"\s+content="([^"]*)"' % re.escape(key), src)
        return mm.group(1) if mm else None
    title_m = re.search(r"<title>([^<]+)</title>", html)
    check(meta_of(html, "robots") == "index,follow", "meta robots index,follow 없음")
    check(meta_of(html, "og:type") == "website" and meta_of(html, "og:site_name") == "식품 원가·배합비·납품단가 역산 계산기" and meta_of(html, "og:locale") == "ko_KR",
          "og:type·og:site_name·og:locale(ko_KR) 없음 또는 다름")
    check(title_m is not None and meta_of(html, "og:title") == title_m.group(1), "og:title 이 title 과 다름")
    check(desc is not None and meta_of(html, "og:description") == desc.get("content"), "og:description 이 description 과 다름")
    check(meta_of(html, "twitter:card") == "summary", "twitter:card summary 없음")
    with open(os.path.join(ROOT, WIDGET_JS), encoding="utf-8") as fh:
        wdm = re.search(r"var DATA = (\{.*?\n  \});", fh.read(), re.S)
    wdata = json.loads(wdm.group(1)) if wdm else {"tools": [], "hub": {}}
    me = next((t for t in wdata["tools"] if t.get("id") == "food-cost-calc"), None)
    check(me is not None, "위젯 데이터에 이 도구 없음")
    seg = next((t for t in wdata["tools"] if t.get("id") == "segeumsem"), {})
    check("food-cost-calc" in (seg.get("related") or []) and (wdata["hub"].get("url") is None or str(wdata["hub"].get("url")).startswith("https://")),
          "related-tools.js 가 허브 0005 사본이 아님(세금셈 관련 목록에 4호 없음) 또는 hub.url 이 빈 값이 아님")
    canon = re.search(r'<link rel="canonical" href="([^"]+)">', html)
    with open(os.path.join(ROOT, "robots.txt"), encoding="utf-8") as fh:
        robots_txt = fh.read()
    check(re.search(r"^User-agent: \*$", robots_txt, re.M) and re.search(r"^Allow: /$", robots_txt, re.M), "robots.txt 전체 허용 아님")
    if me is not None and me.get("url") is None:
        check(canon is None and meta_of(html, "og:url") is None, "공개 주소가 없는데 canonical·og:url 이 있음")
        check(not os.path.exists(os.path.join(ROOT, "sitemap.xml")), "공개 주소가 없는데 sitemap.xml 이 있음")
        check(re.search(r"^Sitemap:", robots_txt, re.M) is None, "공개 주소가 없는데 robots.txt 에 Sitemap 줄이 있음")
    elif me is not None:
        check(canon is not None and canon.group(1) == me["url"] and meta_of(html, "og:url") == me["url"], "canonical·og:url 이 공개 주소와 다름")
        # 0006 launch-switch 로 공개한 뒤: sitemap.xml 에 공개 주소, robots.txt 에 Sitemap 줄
        sm_path = os.path.join(ROOT, "sitemap.xml")
        sm_txt = open(sm_path, encoding="utf-8").read() if os.path.exists(sm_path) else ""
        check(("<loc>%s</loc>" % me["url"]) in sm_txt, "공개 주소가 있는데 sitemap.xml 에 그 주소가 없음")
        check(re.search(r"^Sitemap: %ssitemap\.xml$" % re.escape(me["url"]), robots_txt, re.M) is not None, "공개 주소가 있는데 robots.txt Sitemap 줄이 없거나 다름")
    with open(os.path.join(ROOT, "ads.txt"), encoding="utf-8") as fh:
        ads_lines = fh.read().split("\n")
    check(all((not l.strip()) or l.startswith("#") for l in ads_lines) and not any(re.search(r"pub-\d", l) for l in ads_lines),
          "ads.txt 는 승인 전 주석만(가짜 게시자 ID 금지)")
    fm = re.search(r'</main>\s*<footer class="site-footer[^"]*" id="site-footer">(.*?)</footer>', html, re.S)
    check(fm is not None, "</main> 바로 뒤 하단 안내(footer#site-footer) 없음")
    if fm:
        check(re.search(r'<a href="privacy\.html"[^>]*>', fm.group(1)) and re.search(r'<a href="#disclaimer"[^>]*>', fm.group(1))
              and "haha4749@gmail.com" in fm.group(1) and "https://github.com/haha4749-pixel/track2-hub/issues" in fm.group(1), "하단 안내에 개인정보처리방침·면책·문의 창구 없음")
    with open(os.path.join(ROOT, "privacy.html"), encoding="utf-8") as fh:
        priv = fh.read()
    check(re.search(r'<html lang="ko">', priv) and all(('<h2 id="pv-%d">%d. ' % (n, n)) in priv for n in range(1, 10)),
          "privacy.html: lang ko·1~9항 없음")
    check("운영자 문의 창구: haha4749@gmail.com · GitHub Issues(https://github.com/haha4749-pixel/track2-hub/issues)" in priv and "Google AdSense" in priv and "쿠키를 쓰지 않고" in priv, "privacy.html: 문의 창구·광고 도입 고지·쿠키 문구 없음")
    check(re.search(r"<script\b", priv) is None and re.search(r'(src|href)="(https?:)?//', priv) is None and "mailto:" not in priv and "tel:" not in priv, "privacy.html: 스크립트·외부 리소스 금지")
    for name, src in (("index.html", html), ("privacy.html", priv)):
        check(all(e == "haha4749@gmail.com" for e in re.findall(r"[\w.+-]+@[\w-]+\.[\w.]+", src)), f"{name}: 정한 문의 창구 외 이메일 금지")
        check(re.search(r"\b0\d{1,2}-\d{3,4}-\d{4}\b", src) is None, f"{name}: 전화번호 형식 금지")
        check(re.search(r"adsbygoogle|ca-pub-|pagead2\.googlesyndication|googletagmanager|gtag\(|data-ad-client", src, re.I) is None, f"{name}: 실제 광고/추적 코드 흔적")

    # 0009 SEO: JSON-LD(SoftwareApplication·FAQPage, 주소 없음)·화면 FAQ 와 같은 글자·format-detection·테크노트 슬롯(technotehq.com 글만, 추적 파라미터 없음)
    def _plain(s):
        import html as _h
        return re.sub(r"\s+", " ", _h.unescape(re.sub(r"<[^>]+>", "", s))).strip()
    ld_blocks = re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)
    check(len(ld_blocks) == 1 and html.index(ld_blocks[0]) < html.index("</head>"), "0009: <head> 안 JSON-LD 1개 없음")
    try:
        ld = json.loads(ld_blocks[0]) if ld_blocks else {}
    except ValueError:
        ld = {}
        errors.append("0009: JSON-LD 가 JSON 으로 읽히지 않음")
    nodes = ld.get("@graph", []) if isinstance(ld, dict) else []
    app = next((n for n in nodes if n.get("@type") == "SoftwareApplication"), {})
    faq_ld = next((n for n in nodes if n.get("@type") == "FAQPage"), {})
    check(ld.get("@context") == "https://schema.org" and app.get("name") == meta_of(html, "og:site_name") and app.get("description") == (desc.get("content") if desc else None)
          and app.get("operatingSystem") == "Web" and app.get("inLanguage") == "ko-KR" and (app.get("offers") or {}).get("price") == "0", "0009: SoftwareApplication(이름=og:site_name·설명=description·Web·ko-KR·무료) 아님")
    check(ld_blocks and re.search(r"https?://", ld_blocks[0].replace('"https://schema.org"', "")) is None, "0009: JSON-LD 에 주소가 있음(공개 주소는 launch-switch 가 canonical·og:url 로만 넣음)")
    fsec = re.search(r'<section class="faq-section" id="faq".*?</section>', html, re.S)
    faq_html = [(_plain(q), _plain(a)) for q, a in re.findall(r"<details class=\"faq-item\"><summary[^>]*>(.*?)</summary>\s*<p[^>]*>(.*?)</p></details>", fsec.group(0) if fsec else "", re.S)]
    faq_json = [(e.get("name"), (e.get("acceptedAnswer") or {}).get("text")) for e in faq_ld.get("mainEntity", [])]
    check(len(faq_html) >= 3 and faq_html == faq_json, "0009: 화면 FAQ(section#faq) 와 FAQPage JSON-LD 가 다름")
    check(meta_of(html, "format-detection") == "telephone=no", "0009: meta format-detection telephone=no 없음")
    tn = re.findall(r"<!-- BEGIN:TECHNOTE [^>]*-->(.*?)<!-- END:TECHNOTE -->", html, re.S)
    check(len(tn) == 1 and 'data-technote-slot="food-cost-calc"' in tn[0], "0009: 테크노트 슬롯(BEGIN:TECHNOTE, data-technote-slot) 1개 없음")
    tn_links = re.findall(r'<a href="([^"]+)"', tn[0]) if tn else []
    check(2 <= len(tn_links) <= 4 and all(re.fullmatch(r"https://technotehq\.com/posts/[a-z0-9-]+\.html", u) for u in tn_links) and not re.search(r"target=|utm_", tn[0] if tn else ""),
          "0009: 테크노트 링크는 https://technotehq.com/posts/<slug>.html 2~4개만(쿼리·추적·target 금지)")

    # 저장소 위생
    with open(os.path.join(ROOT, ".gitignore"), encoding="utf-8") as fh:
        check(re.search(r"^desktop\.ini$", fh.read(), re.M | re.I) is not None, ".gitignore 에 desktop.ini 없음")
    test_dir = os.path.join(ROOT, "test")
    for name in os.listdir(test_dir):
        if name.lower() == "desktop.ini":
            continue  # 작업 폴더에만 있을 수 있음(커밋 여부는 아래 git 검사)
        check(name.endswith(".test.js"), f"test/ 아래 테스트 아닌 파일: {name}")
    try:
        tracked = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
        if tracked.returncode == 0 and tracked.stdout.strip():
            files = tracked.stdout.split()
            check(not any(os.path.basename(x).lower() == "desktop.ini" for x in files), "desktop.ini 가 커밋됨")
            check(not any(x.startswith("test/") and not x.endswith(".test.js") for x in files), "test/ 아래 테스트 아닌 파일이 커밋됨")
    except FileNotFoundError:
        pass

    if errors:
        print(f"[verify.py] 실패 {len(errors)}건 / 검사 {checks}건")
        for e in errors:
            print("  - " + e)
        return 1
    print(f"[verify.py] 통과: 검사 {checks}건")
    return 0


if __name__ == "__main__":
    sys.exit(main())
