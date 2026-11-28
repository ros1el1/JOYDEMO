const scope = new URL(self.registration.scope)
const cachePrefix = 'joliday-offline:' + scope.pathname + ':'
const cacheName = cachePrefix + 'v2'

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(async cache => {
    const response = await fetch(scope.href, { cache: 'reload' })
    if (!response.ok) throw new Error('Could not cache the Joliday home page')
    const html = await response.clone().text()
    const assets = Array.from(html.matchAll(/(?:src|href)="([^"]+)"/g), match => new URL(match[1], scope))
      .filter(url => url.origin === scope.origin && url.pathname.startsWith(scope.pathname + 'assets/'))
    await cache.addAll([...assets.map(url => url.href), new URL('manifest.webmanifest', scope).href, new URL('icon.png', scope).href])
    await cache.put(scope.href, response)
  }))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName).map(key => caches.delete(key)))))
})
self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request, { cache: 'no-cache' }).then(async response => {
      if (response.ok && url.pathname === scope.pathname) {
        const cache = await caches.open(cacheName)
        await cache.put(scope.href, response.clone()).catch(() => {})
      }
      return response
    }).catch(async () => (await caches.match(scope.href, { cacheName })) || Response.error()))
    return
  }
  if (!/^(assets|images)\//.test(url.pathname.slice(scope.pathname.length))) return
  event.respondWith(caches.match(request, { cacheName }).then(cached => cached || fetch(request).then(response => {
    if (response.ok) {
      const copy = response.clone()
      void caches.open(cacheName).then(cache => cache.put(request, copy)).catch(() => {})
    }
    return response
  })))
})
