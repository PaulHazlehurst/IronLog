/* ============================================================
   SERVICE WORKER
   ------------------------------------------------------------
   Network-first: whenever you're online, you always get the
   latest deployed files (important since this app changes
   often) — the cache is only a fallback for when you're offline
   or on a bad gym-basement connection. Bump CACHE_VERSION any
   time you want to force every device to drop old cached files.
   ============================================================ */

const CACHE_VERSION = 'iron-log-v27';
// Drawings, the food list and the barcode reader never change under the same name, so
// they're kept for good once downloaded and aren't tied to CACHE_VERSION.
const KEPT = 'iron-log-kept';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/storage.js',
  './js/exercises.js',
  './js/sync.js',
  './js/cloud-config.js',
  './js/cloud.js',
  './js/reminders.js',
  './js/login.js',
  './js/progression.js',
  './js/recovery.js',
  './js/standards.js',
  './js/scheduler.js',
  './js/charts.js',
  './js/bodymap.js',
  './js/planreview.js',
  './js/ai.js',
  './js/barbell.js',
  './js/body.js',
  './js/food.js',
  './js/steps.js',
  './js/cycle.js',
  './js/lifts.js',
  './js/ranks.js',
  './js/goals.js',
  './js/superset.js',
  './js/hurt.js',
  './js/week.js',
  './js/routines.js',
  './js/rewards.js',
  './js/guides.js',
  './js/app.js',
  './js/picker.js',
  './js/logger.js',
  './fonts/bebas-neue.woff2',
  './fonts/barlow-400.woff2',
  './fonts/barlow-500.woff2',
  './fonts/barlow-600.woff2',
  './fonts/barlow-700.woff2',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((n) => n !== CACHE_VERSION && n !== KEPT).map((n) => caches.delete(n)))
    ).then(() => self.clients.claim())
  );
});

// Reminders, sent by supabase/functions/reminders. iPhones drop an app's
// permission if a push arrives and nothing is shown, so something always is.
self.addEventListener('push', (event) => {
  let note = {};
  try { note = event.data.json(); } catch (e) { /* show the default */ }
  event.waitUntil(self.registration.showNotification(note.title || 'Iron Log', {
    body: note.body || '', icon: './icons/icon-192.png', badge: './icons/icon-192.png', tag: 'workout-reminder', renotify: true
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('./index.html');
    })
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // Anything sent to Supabase carries this header. It's private, and live.
  if (event.request.headers.has('apikey')) return;
  // Never cache/intercept calls to Google Gemini, Open Food Facts or the GitHub API —
  // those must always hit the network live.
  if (event.request.url.includes('generativelanguage.googleapis.com') ||
      event.request.url.includes('openfoodfacts.org') ||
      event.request.url.includes('api.github.com')) return;

  if (new URL(event.request.url).pathname.match(/\/(guides|vendor|data)\/[^/]+$/)) {
    event.respondWith(caches.open(KEPT).then((cache) => cache.match(event.request).then((kept) => kept ||
      fetch(event.request).then((res) => {
        if (res.ok) cache.put(event.request, res.clone());
        return res;
      }))));
    return;
  }

  event.respondWith(
    fetch(event.request, { cache: 'no-store' })
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy));
        return res;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});
