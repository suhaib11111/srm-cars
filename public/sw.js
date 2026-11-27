// SRM CARS – service worker: shows notifications on the phone even when the app is closed.
// No caching on purpose (the app always loads fresh from the web).
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { body: e.data ? e.data.text() : '' } }
  const scope = self.registration.scope
  e.waitUntil(self.registration.showNotification(d.title || 'SRM CARS', {
    body: d.body || '',
    icon: scope + 'icon-192.png',
    badge: scope + 'badge-96.png',
    tag: d.tag || 'srm-cars',      // a newer reminder for the same rental replaces the older one
    renotify: !!d.tag,
    dir: d.dir || 'auto',
    lang: d.lang || '',
    data: { url: new URL(d.url || 'notifications', scope).href },
  }))
})

// Tapping the notification opens the app on the right screen (or focuses it if it is already open)
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = (e.notification.data && e.notification.data.url) || self.registration.scope
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const w of wins) {
      if (w.url.startsWith(self.registration.scope) && 'focus' in w) {
        await w.focus()
        if ('navigate' in w) { try { await w.navigate(url) } catch { /* not controlled yet */ } }
        return
      }
    }
    await self.clients.openWindow(url)
  })())
})
