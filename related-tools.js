/*
 * 관련 도구 위젯 (트랙2 허브) — 각 도구 하단 "관련 도구" 칸에 다른 도구를 연결한다.
 * 외부 의존·네트워크 호출 없음. 데이터는 허브의 tools.js 에서 scripts/build.mjs 가 생성한다.
 *
 * 사용법(자세한 내용은 integration/README.md):
 *   <section class="related" id="related-tools" data-related-tools data-current="import-margin-calc">
 *     <h2>관련 도구</h2><ul></ul>
 *   </section>
 *   <script src="related-tools.js" defer></script>
 *
 * - 배포 전 도구는 링크 없이 '배포 전'으로만 표시한다(가짜 주소를 만들지 않는다).
 * - 배포 주소는 tools.js 의 url 또는 페이지의 window.RELATED_TOOLS_CONFIG = { urls: { id: 'https://...' }, hubUrl: '...' }
 *   로 넣는다. https:// 절대 주소나 상대 경로만 받는다(javascript:, data:, // 등은 무시).
 * - 언어 전환이 있는 도구는 <html lang> 을 바꾼 뒤 RelatedTools.refresh() 를 부른다.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.RelatedTools = api;
    api.autoInit();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* BEGIN GENERATED DATA (scripts/build.mjs 가 tools.js 로 다시 만든다 — 직접 고치지 말 것) */
  var DATA = {
    "hub": {
      "name": "실무 계산 도구 모음",
      "nameEn": "Practical calculator hub",
      "url": "https://haha4749-pixel.github.io/track2-hub/"
    },
    "tools": [
      {
        "id": "segeumsem",
        "no": 1,
        "name": "세금셈",
        "nameEn": "Segeumsem (Korean tax calculators)",
        "tagline": "개인사업자·프리랜서 세금 계산기",
        "taglineEn": "Tax calculators for sole proprietors and freelancers",
        "status": "live",
        "url": "https://haha4749-pixel.github.io/segeumsem/",
        "related": [
          "import-margin-calc",
          "label-quote-tools",
          "delivery-margin-calc",
          "food-cost-calc"
        ]
      },
      {
        "id": "import-margin-calc",
        "no": 2,
        "name": "수입 원가·마진·소비기한 계산기",
        "nameEn": "Import cost, margin and shelf-life calculator",
        "tagline": "랜딩코스트·마진율·잔존율을 한 화면에서",
        "taglineEn": "Landed cost, margin and remaining shelf life in one page",
        "status": "live",
        "url": "https://haha4749-pixel.github.io/import-margin-calc/",
        "related": [
          "label-quote-tools",
          "segeumsem",
          "food-cost-calc"
        ]
      },
      {
        "id": "label-quote-tools",
        "no": 3,
        "name": "식품 표시사항 점검·납품 견적표 생성기",
        "nameEn": "Food label checker and B2B quote generator",
        "tagline": "표시 누락 체크와 B2B 견적표를 한 번에",
        "taglineEn": "Label omission check and printable B2B quotes",
        "status": "live",
        "url": "https://haha4749-pixel.github.io/label-quote-tools/",
        "related": [
          "import-margin-calc",
          "segeumsem",
          "food-cost-calc"
        ]
      },
      {
        "id": "food-cost-calc",
        "no": 4,
        "name": "식품 원가·배합비·납품단가 역산 계산기",
        "nameEn": "Food cost, recipe and wholesale price calculator",
        "tagline": "원재료 로스율까지 넣고 개당 원가·납품단가를 한 번에",
        "taglineEn": "Unit cost with trim and process loss, then a target-margin wholesale price",
        "status": "live",
        "url": "https://haha4749-pixel.github.io/food-cost-calc/",
        "related": [
          "import-margin-calc",
          "label-quote-tools",
          "segeumsem",
          "delivery-margin-calc"
        ]
      },
      {
        "id": "delivery-margin-calc",
        "no": 5,
        "name": "배달앱 수수료 실수령 마진 계산기",
        "nameEn": "Delivery app fee and real take-home margin calculator",
        "tagline": "배달앱·카드수수료·부가세까지 빼고 1건에 남는 돈",
        "taglineEn": "Per-order profit after delivery app fees, card fees and VAT",
        "status": "live",
        "url": "https://haha4749-pixel.github.io/delivery-margin-calc/",
        "related": [
          "food-cost-calc",
          "segeumsem",
          "import-margin-calc"
        ]
      }
    ]
  };
  /* END GENERATED DATA */

  var TEXT = {
    ko: { predeploy: '배포 전', hub: '도구 모음 전체 보기', none: '연결할 도구가 아직 없습니다.' },
    en: { predeploy: 'coming soon', hub: 'See all tools', none: 'No related tools yet.' }
  };


  /** https:// 절대 주소 또는 상대 경로만 허용. 나머지는 null. */
  function safeUrl(u) {
    if (typeof u !== 'string') return null;
    var s = u.trim();
    if (!s || s.length > 2048) return null;
    if (/[\s<>"']/.test(s)) return null;
    if (/^https:\/\/[^\/?#]+/i.test(s)) return s;
    if (/^\/\//.test(s)) return null; // 프로토콜 상대 주소 거부
    if (/^[a-z][a-z0-9+.\-]*:/i.test(s)) return null; // javascript:, data:, http: 등
    return s; // ./a, ../a, /a, a/b, ?q, #h
  }

  function pickLang(lang) {
    return /^en/i.test(String(lang || '')) ? 'en' : 'ko';
  }

  function findTool(id, data) {
    var list = (data || DATA).tools;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /**
   * 현재 도구를 뺀 관련 도구 목록을 만든다.
   * 순서: 현재 도구의 related 순서 → 나머지 도구 번호순. 마지막에 허브(주소가 있을 때만).
   */
  function buildItems(currentId, opts, data) {
    opts = opts || {};
    data = data || DATA;
    var lang = pickLang(opts.lang);
    var urls = opts.urls || {};
    var cur = findTool(currentId, data);
    var order = [];
    if (cur && cur.related) {
      for (var i = 0; i < cur.related.length; i++) {
        if (cur.related[i] !== currentId && order.indexOf(cur.related[i]) < 0 && findTool(cur.related[i], data)) order.push(cur.related[i]);
      }
    }
    var rest = data.tools.slice().sort(function (a, b) { return a.no - b.no; });
    for (var j = 0; j < rest.length; j++) {
      if (rest[j].id !== currentId && order.indexOf(rest[j].id) < 0) order.push(rest[j].id);
    }
    var items = [];
    for (var k = 0; k < order.length; k++) {
      var t = findTool(order[k], data);
      var override = safeUrl(urls[t.id]);
      var href = override || (t.status === 'live' ? safeUrl(t.url) : null);
      items.push({
        id: t.id,
        name: lang === 'en' ? (t.nameEn || t.name) : t.name,
        desc: lang === 'en' ? (t.taglineEn || t.tagline) : t.tagline,
        href: href,
        live: !!href
      });
    }
    var hubHref = safeUrl(opts.hubUrl) || safeUrl(data.hub && data.hub.url);
    if (hubHref) {
      items.push({ id: 'hub', name: TEXT[lang].hub, desc: '', href: hubHref, live: true, hub: true });
    }
    return items;
  }

  /** 항목 → <li> 노드 배열. HTML 문자열을 끼워 넣지 않고 textContent 로만 넣는다. */
  function buildNodes(doc, items, lang) {
    var L = TEXT[pickLang(lang)];
    var nodes = [];
    function el(tag, cls, text) {
      var n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    }
    if (!items.length) {
      nodes.push(el('li', 'related-item', L.none));
      return nodes;
    }
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var li = el('li', 'related-item');
      li.setAttribute('data-related-id', it.id);
      if (it.href) {
        var a = el('a', 'related-link', it.name);
        a.setAttribute('href', it.href);
        li.appendChild(a);
      } else {
        li.appendChild(el('span', 'related-name', it.name));
        li.appendChild(doc.createTextNode(' '));
        li.appendChild(el('span', 'related-badge', L.predeploy));
      }
      if (it.desc) {
        li.appendChild(doc.createTextNode(' '));
        li.appendChild(el('span', 'related-desc', '— ' + it.desc));
      }
      nodes.push(li);
    }
    return nodes;
  }

  /**
   * el: data-related-tools 가 붙은 칸. 안의 첫 <ul> 내용을 바꾼다(없으면 만든다).
   * 속성: data-current(필수, 현재 도구 id), data-hub-url(선택), data-hide-predeploy(선택: 배포 전 도구 숨김,
   * 남는 항목이 없으면 칸 전체를 hidden 처리).
   */
  function mount(el, opts) {
    if (!el) return null;
    opts = opts || {};
    var doc = el.ownerDocument;
    var current = opts.current || el.getAttribute('data-current') || '';
    var lang = opts.lang || (doc && doc.documentElement && doc.documentElement.lang) || 'ko';
    var hubUrl = opts.hubUrl || el.getAttribute('data-hub-url') || null;
    var hidePre = opts.hidePredeploy != null ? !!opts.hidePredeploy : el.hasAttribute('data-hide-predeploy');
    var items = buildItems(current, { urls: opts.urls, hubUrl: hubUrl, lang: lang });
    if (hidePre) items = items.filter(function (it) { return it.live; });
    var ul = el.querySelector('ul');
    if (!ul) { ul = doc.createElement('ul'); el.appendChild(ul); }
    while (ul.firstChild) ul.removeChild(ul.firstChild);
    var nodes = buildNodes(doc, items, lang);
    for (var i = 0; i < nodes.length; i++) ul.appendChild(nodes[i]);
    el.hidden = hidePre && items.length === 0;
    el.setAttribute('data-related-mounted', String(items.length));
    return items;
  }

  function configFromWindow() {
    var w = typeof window !== 'undefined' ? window : null;
    var c = (w && w.RELATED_TOOLS_CONFIG) || {};
    return { urls: c.urls || {}, hubUrl: c.hubUrl || null };
  }

  function refresh() {
    if (typeof document === 'undefined') return 0;
    var cfg = configFromWindow();
    var nodes = document.querySelectorAll('[data-related-tools]');
    for (var i = 0; i < nodes.length; i++) mount(nodes[i], { urls: cfg.urls, hubUrl: cfg.hubUrl || nodes[i].getAttribute('data-hub-url') });
    return nodes.length;
  }

  function autoInit() {
    if (typeof document === 'undefined') return;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh);
    else refresh();
  }

  return {
    DATA: DATA,
    safeUrl: safeUrl,
    buildItems: buildItems,
    buildNodes: buildNodes,
    mount: mount,
    refresh: refresh,
    autoInit: autoInit,
    pickLang: pickLang
  };
});
