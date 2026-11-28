const cacheName = 'joliday-offline-v1'
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(async cache => {
    const response = await fetch('/')
    if (!response.ok) return
    const html = await response.clone().text()
    await cache.put('/', response)
    const assets = Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), match => match[1])
    await cache.addAll([...assets, '/manifest.webmanifest', '/icon.png'])
  }))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('joliday-offline-') && key !== cacheName).map(key => caches.delete(key)))))
})
self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match('/')) || Response.error()))
    return
  }
  if (!/^\/(assets|images)\//.test(new URL(request.url).pathname)) return
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok) {
      const copy = response.clone()
      void caches.open(cacheName).then(cache => cache.put(request, copy)).catch(() => {})
    }
    return response
  })))
})
