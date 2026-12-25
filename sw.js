/*
 * 범이의 역사 탐험대 — 오프라인으로 쓰기 (서비스 워커)
 *
 *  - 처음 열 때 화면에 꼭 필요한 파일(offline-files.json의 core)을 저장해 둬요.
 *  - 그 뒤로 한 번이라도 본 글·사진은 저장해 두었다가 인터넷이 없을 때 꺼내 보여 줘요.
 *  - 글·스크립트: 저장해 둔 것을 먼저 보여 주고 뒤에서 새 것을 받아 다음에 열 때 반영해요.
 *  - 사진: 저장해 둔 것이 있으면 그대로 써요(내용이 바뀌지 않으니까요).
 *  - 유튜브처럼 다른 곳의 것은 건드리지 않아요. 영상은 인터넷이 있어야 볼 수 있어요.
 * 저장소 이름(SHELL·IMG·EXT)은 js/offline.js와 같아야 해요.
 */
const SHELL = 'beomi-shell-v1';
const IMG = 'beomi-img-v1';
const EXT = 'beomi-ext-v1';
const KEEP = [SHELL, IMG, EXT];
const EXT_MAX = 400;
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const PHOTO_HOSTS = ['upload.wikimedia.org', 'commons.wikimedia.org'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    let core = ['./', 'index.html'];
    try {
      const res = await fetch('offline-files.json', { cache: 'no-cache' });
      if (res.ok) core = core.concat((await res.json()).core || []);
    } catch (e) { /* 목록을 못 받아도 쓰는 동안 하나씩 저장돼요 */ }
    await Promise.all([...new Set(core)].map(url =>
      fetch(url, { cache: 'no-cache' }).then(res => { if (res.ok) return cache.put(url, res); }).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith('beomi-') && !KEEP.includes(n)).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

const isImage = url => /\.(jpe?g|png|gif|webp|svg)$/i.test(url.pathname);

async function put(cacheName, request, response) {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response);
    if (cacheName === EXT) {
      const keys = await cache.keys();
      if (keys.length > EXT_MAX) await Promise.all(keys.slice(0, keys.length - EXT_MAX).map(k => cache.delete(k)));
    }
  } catch (e) { /* 저장 공간이 모자라면 그냥 넘어가요 */ }
}

// 저장해 둔 것이 있으면 그것을, 없으면 받아서 저장해요
async function cacheFirst(request, cacheName) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) put(cacheName, request, res.clone());
  return res;
}

// 저장해 둔 것을 먼저 주고, 뒤에서 새 것을 받아 바꿔 둬요
async function staleWhileRevalidate(event, request, cacheName) {
  const hit = await caches.match(request);
  const fresh = fetch(request).then(res => {
    if (res.ok) return put(cacheName, request, res.clone()).then(() => res);
    return res;
  });
  if (hit) {
    event.waitUntil(fresh.catch(() => {}));
    return hit;
  }
  try {
    return await fresh;
  } catch (e) {
    if (request.mode === 'navigate') {
      const page = (await caches.match('./')) || (await caches.match('index.html'));
      if (page) return page;
    }
    throw e;
  }
}

// 위키미디어 공용 사진: 내용을 읽을 수 있는 응답으로 받아 저장해요 (안 되면 그대로 받아 와요)
async function photo(request) {
  const hit = await caches.match(request.url);
  if (hit) return hit;
  try {
    const res = await fetch(request.url, { mode: 'cors', credentials: 'omit' });
    if (res.ok) put(EXT, request.url, res.clone());
    return res;
  } catch (e) {
    return fetch(request);
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    if (url.pathname.endsWith('/sw.js') || url.pathname.endsWith('/offline-files.json')) return;
    event.respondWith(isImage(url) ? cacheFirst(request, IMG) : staleWhileRevalidate(event, request, SHELL));
    return;
  }
  if (FONT_HOSTS.includes(url.hostname)) { event.respondWith(staleWhileRevalidate(event, request, EXT)); return; }
  if (PHOTO_HOSTS.includes(url.hostname) && request.destination === 'image') { event.respondWith(photo(request)); }
});
