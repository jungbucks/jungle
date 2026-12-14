const CACHE = 'jungle-v103';

const ASSETS = [
  './',
  './assets/style.css',
  './assets/fonts/PretendardVariable.woff2',
  './assets/app.js',
  './assets/boot.js',
  './assets/theme-init.js',
  './assets/state.js',
  './assets/utils.js',
  './assets/data.js',
  './assets/simulator.js',
  './assets/chasi.js',
  './assets/evalplan.js',
  './assets/lessonplan.js',
  './assets/rubric.js',
  './assets/regexam.js',
  './assets/gradecalc.js',
  './assets/stdpicker.js',
  './assets/codevar.js',
  './assets/aiidea.js',
  './assets/gemini.js',
  './assets/textbook.js',
  './assets/appstore.js',
  './assets/resources.js',
  './assets/overview.js',
  './assets/achv.js',
  './assets/home.js',
  './assets/collect.js',
  './assets/backup.js',
  './assets/searchfx.js',
  './images/jungle.png',
  './images/hero-jungle.svg',
  './images/icon.svg',
  './images/icon-192.png',
  './images/icon-512.png',
  './images/icon-maskable-192.png',
  './images/icon-maskable-512.png',
  './images/apps/markdown.png',
  './images/apps/py_visual.png',
  './images/apps/data-science.png',
  './images/apps/sort-lab.png',
  './images/apps/sw-life.png',
  './images/apps/cipher.png',
  './images/apps/teacher-pay.png',
  './assets/affective.js',
  './assets/planctx.js',
  './std-map/',
  './std-map/index.html',
  './std-map/map.css',
  './std-map/stars.js',
  './std-map/galaxy.js',
  './std-map/map.js',
  './std-map/lib/d3.v7.min.js',
  './std-map/data/graph-data.js',
];

// ── install: 개별 캐싱 (파일 하나가 404여도 나머지는 캐시) ──
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const results = await Promise.allSettled(
      // cache:'reload' → HTTP 캐시 무시하고 서버에서 새로 받음
      // 정적 셸과 동일한 주소로 CSS를 보관한다. 구 SW도 새 주소에는 이전 스타일을 반환할 수 없다.
      ASSETS.map(url => cache.add(new Request(url.endsWith('.css') ? url + '?v=' + CACHE : url, { cache: 'reload' })))
    );
    results.forEach((r, i) => {
      if (r.status === 'rejected') console.warn('[SW] 프리캐시 실패(무시하고 진행):', ASSETS[i]);
    });
  })());
  self.skipWaiting();
});

// ── activate: 옛 버전 캐시 정리 ──
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => /^jungle-v\d+$/.test(k) && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

// ── fetch: 자원 유형별 전략 ──
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 외부(CDN 폰트 등)는 통과

  // HTML과 모듈은 함께 재검증한다. 새 HTML에 구버전 JS가 섞이면 버튼 동작이 달라진다.
  if (req.mode === 'navigate' || /\.(?:js|mjs)$/.test(url.pathname)) {
    e.respondWith(networkFirst(req));
    return;
  }

  // 버전별 CSS·이미지·폰트는 주소가 같은 경우에만 캐시를 쓴다.
  e.respondWith(cacheFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req, { cache: 'no-cache' });
    if (res && res.status === 200) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const cached = await cache.match(req);
    return cached || (req.mode === 'navigate' && await cache.match('./')) || Response.error();
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;
  try {
    const res = await fetch(req);
    if (res && res.status === 200) cache.put(req, res.clone());
    return res;
  } catch (err) {
    return cached || Response.error();
  }
}
