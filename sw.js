// Version sans Claude : garde le site en mémoire pour qu'il s'ouvre même sans réseau.
// Réseau d'abord (pour avoir toujours la dernière version), copie en mémoire si pas de réseau.
const CACHE = 'aurora-v2'
const SHELL = ['./', './index.html', './style.css', './js/app.js', './js/logic.js', './js/store.js', './js/sync.js', './js/ics.js', './js/lenis.min.js', './manifest.webmanifest', './icons/icon-192.png']
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())) })
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())) })
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  const same = url.origin === self.location.origin, fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)
  if (!same && !fonts) return
  e.respondWith(fetch(req).then((res) => {
    if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)) }
    return res
  }).catch(() => caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))))
})
