// Nurse Sathi app: offline screen and phone notifications.
// Tests, notes and prices are never stored here, so students always see live data.
const CACHE = 'nursesathi-app-1';
const OFFLINE = '/offline.html';
const ICON = '/icon-192.png?v=2';
const LAST_SHOWN = '/__last-notification';
// The site registers this file as /sw.js?api=<API address>.
const API = new URL(self.location.href).searchParams.get('api') || '';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll([OFFLINE, ICON]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.mode === 'navigate') event.respondWith(fetch(request).catch(() => caches.match(OFFLINE)));
  else if (url.origin === self.location.origin && url.pathname === '/icon-192.png')
    event.respondWith(fetch(request).catch(() => caches.match(ICON)));
});

const show = (n) =>
  self.registration.showNotification(n.title, {
    body: n.message || '',
    icon: ICON,
    tag: `ns-${n.id}`,
    data: { url: n.link || '/' },
  });

// A push has no text of its own: read what is new and show it.
async function showNew() {
  let list = [];
  try {
    const res = await fetch(`${API}/api/notifications`, { cache: 'no-store' });
    if (res.ok) list = (await res.json()).notifications || [];
  } catch {
    /* no internet: the general message below is shown */
  }
  // Browsers require every push to show something.
  if (!list.length) return show({ id: 'new', title: 'Nurse Sathi', message: 'You have a new update. Tap to open.' });

  const cache = await caches.open(CACHE);
  const saved = await cache.match(LAST_SHOWN);
  const last = saved ? await saved.text() : '';
  const seenAt = list.findIndex((n) => String(n.id) === last);
  const fresh = seenAt > 0 ? list.slice(0, Math.min(seenAt, 3)) : [list[0]];
  await cache.put(LAST_SHOWN, new Response(String(list[0].id)));
  for (const n of fresh.reverse()) await show(n);
}

self.addEventListener('push', (event) => event.waitUntil(showNew()));

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin);
  event.waitUntil(
    (async () => {
      if (url.origin === self.location.origin) {
        const open = await self.clients.matchAll({ type: 'window' });
        // Never take a student away from a test that is running.
        const free = open.find((c) => !/^\/tests\/[^/]+\/start/.test(new URL(c.url).pathname));
        if (free) {
          try {
            await free.focus();
            return await free.navigate(url.href);
          } catch {
            /* fall through and open a new window */
          }
        }
      }
      return self.clients.openWindow(url.href);
    })()
  );
});
