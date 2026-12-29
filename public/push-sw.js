/*
 * Push half of the service worker, pulled into the generated sw.js by
 * `workbox.importScripts` in vite.config.ts. Messages come from
 * functions/src/shared/notifications/push.ts through Firebase Cloud Messaging,
 * which delivers them as plain push events, so no Firebase SDK is needed here.
 */

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data.json().data || {}
  } catch {
    // Fall through: iPhones cancel the subscription if a push shows nothing.
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'NourishOS', {
      body: data.body || '',
      icon: '/pwa-192.png',
      tag: data.tag,
      data: { url: data.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = event.notification.data?.url || '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      const open = windows.find((client) => client.focused) || windows[0]
      if (!open) return self.clients.openWindow(url)
      // App.tsx changes page inside the running app, which is faster than a reload.
      open.postMessage({ type: 'OPEN_URL', url })
      return open.focus()
    }),
  )
})
