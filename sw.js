// Offline support: cache every app file on install, serve from cache first.
// Bump VERSION whenever any file changes so phones pick up the update.
const VERSION = 'pn-v1';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/main.js', 'js/ui.js', 'js/music.js', 'js/audio.js', 'js/pitch.js', 'js/practice.js', 'js/pitchview.js', 'js/store.js',
  'data/ragas.json', 'data/talas.json', 'data/theory.json', 'data/curriculum.json', 'data/catalog.json',
  'data/lessons/sarali.json', 'data/lessons/janta.json', 'data/songs/index.json', 'data/songs/sri-gananatha.json',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first (so updates pushed to GitHub show up), cache as the offline fallback.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      const res = await fetch(e.request, { signal: ctrl.signal, cache: 'no-cache' });
      clearTimeout(timer);
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
      return res;
    } catch (_) {
      return (await caches.match(e.request, { ignoreSearch: true })) || (await caches.match('index.html'));
    }
  })());
});
