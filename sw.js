// Import Workbox dari CDN
importScripts('https://storage.googleapis.com/workbox-cdn/releases/7.0.0/workbox-sw.js');

const BASE_PATH = (() => {
  try {
    return new URL(self.registration.scope).pathname;
  } catch (_) {
    return '/';
  }
})();

const CACHE_VERSION = 'v2';
const APP_CACHE = `app-shell-${CACHE_VERSION}`;
const DATA_CACHE = `app-data-${CACHE_VERSION}`;

// Precache app shell files
const APP_SHELL_FILES = [
  BASE_PATH,
  BASE_PATH + 'index.html',
  BASE_PATH + 'manifest.webmanifest',
  BASE_PATH + 'favicon.png',
  BASE_PATH + 'images/logo.png',
];

// ===========================
// INSTALL & ACTIVATE
// ===========================
self.addEventListener('install', (event) => {
  console.log('Service Worker installing...');
  event.waitUntil(
    caches.open(APP_CACHE).then(async (cache) => {
      console.log('Caching app shell files');
      // Cache files satu per satu untuk menghindari error jika ada file yang tidak ada
      const cachePromises = APP_SHELL_FILES.map(url => {
        return cache.add(new Request(url, { cache: 'reload' })).catch(err => {
          console.warn(`Failed to cache ${url}:`, err);
          return null; // Continue even if one file fails
        });
      });
      await Promise.all(cachePromises);
      console.log('App shell files cached');
    }).catch(err => {
      console.error('Error caching app shell:', err);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  console.log('Service Worker activating...');
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((k) => k !== APP_CACHE && k !== DATA_CACHE)
          .map((k) => {
            console.log('Deleting old cache:', k);
            return caches.delete(k);
          })
      );
    })
  );
  self.clients.claim();
  console.log('Service Worker activated');
});

// ===========================
// RUNTIME CACHING dengan Workbox
// ===========================

if (workbox) {
  const { registerRoute } = workbox.routing;
  const { CacheableResponsePlugin } = workbox.cacheableResponse;
  const { NetworkFirst, CacheFirst } = workbox.strategies;

  // Cache static assets (CSS, JS, images) dengan CacheFirst
  // CacheFirst: cek cache dulu, jika tidak ada baru fetch dari network
  // Saat offline, akan otomatis menggunakan cache jika sudah pernah di-cache
  registerRoute(
    ({ request, url }) => {
      return (
        request.destination === 'style' ||
        request.destination === 'script' ||
        request.destination === 'image' ||
        request.destination === 'font'
      ) && url.origin === self.location.origin;
    },
    new CacheFirst({
      cacheName: APP_CACHE,
      plugins: [
        new CacheableResponsePlugin({
          statuses: [0, 200],
        }),
      ],
      matchOptions: {
        ignoreSearch: false,
        ignoreVary: true,
      },
      // Fallback handler jika fetch gagal dan tidak ada di cache
      fetchOptions: {
        mode: 'cors',
        credentials: 'same-origin',
      },
    })
  );

  // Cache API responses dengan NetworkFirst (prioritas network, fallback ke cache)
  registerRoute(
    ({ url }) => {
      return url.origin.includes('story-api.dicoding.dev');
    },
    new NetworkFirst({
      cacheName: DATA_CACHE,
      plugins: [
        new CacheableResponsePlugin({
          statuses: [0, 200],
        }),
      ],
      networkTimeoutSeconds: 3,
    })
  );

  // Cache navigation requests (HTML pages) dengan NetworkFirst
  registerRoute(
    ({ request }) => request.mode === 'navigate',
    new NetworkFirst({
      cacheName: APP_CACHE,
      plugins: [
        new CacheableResponsePlugin({
          statuses: [0, 200],
        }),
      ],
    })
  );
} else {
  // Fallback jika workbox tidak tersedia
  console.warn('Workbox not available, using manual caching');
}

// Handler untuk request yang tidak di-handle workbox
// Workbox akan handle sebagian besar request, tapi kita perlu fallback untuk edge cases
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Abaikan HMR dan WebSocket
  if (url.protocol.startsWith('ws') || url.pathname.includes('@vite')) return;

  // Abaikan POST, PUT, DELETE requests (tidak di-cache)
  if (event.request.method !== 'GET') {
    return;
  }

  // Workbox sudah handle sebagian besar request melalui registerRoute
  // Handler ini hanya untuk edge cases atau jika workbox tidak tersedia
});

// ===========================
// PUSH NOTIFICATION HANDLER
// ===========================
self.addEventListener('push', (event) => {
  console.log('Service worker pushing...');

  async function chainPromise() {
    let data = {};
    try {
      if (event.data) {
        // Cek apakah data adalah JSON atau text
        try {
          // Coba parse sebagai JSON (perlu await karena return Promise)
          const jsonData = await event.data.json();
          data = jsonData;
          console.log('Push data received (JSON):', data);
        } catch (jsonError) {
          // Jika bukan JSON, coba sebagai text
          console.log('Not JSON, trying as text:', jsonError.message);
          try {
            const textData = await event.data.text();
            console.log('Push data received (text):', textData);
            // Coba parse text sebagai JSON jika mungkin
            try {
              data = JSON.parse(textData);
              console.log('Parsed text as JSON:', data);
            } catch (parseError) {
              // Jika tidak bisa di-parse sebagai JSON, gunakan sebagai body
              console.warn('Push data is not JSON, using as notification body');
              data = {
                title: 'Stories Update',
                options: {
                  body: textData || 'Ada cerita baru di Stories App!',
                },
              };
            }
          } catch (textError) {
            // Jika tidak bisa dibaca sebagai text juga, gunakan default
            console.warn('Cannot read push data, using defaults:', textError.message);
            data = {
              title: 'Stories Update',
              options: {
                body: 'Ada cerita baru di Stories App!',
              },
            };
          }
        }
      } else {
        console.log('No push data, using defaults');
        data = {
          title: 'Stories Update',
          options: {
            body: 'Ada cerita baru di Stories App!',
          },
        };
      }
    } catch (error) {
      console.error('Error processing push data:', error);
      // Fallback ke default notification
      data = {
        title: 'Stories Update',
        options: {
          body: 'Ada cerita baru di Stories App!',
        },
      };
    }

    // 📣 Format payload resmi Dicoding:
    // { "title": "Story berhasil dibuat", "options": { "body": "...", "icon": "...", "data": {...} } }
    const title = data.title || 'Stories Update';
    
    // Handle format dari API Dicoding: { title, options: { body, icon, data, ... } }
    let rawOptions = {};
    if (data.options) {
      rawOptions = { ...data.options };
    } else {
      // Fallback untuk format alternatif
      rawOptions = {
        body: data.body || 'Ada cerita baru!',
        data: data.data || {},
      };
    }

    // Buat clean options - HAPUS SEMUA icon/badge untuk menghindari error loading
    const cleanOptions = {
      body: rawOptions.body || 'Ada cerita baru!',
      data: rawOptions.data || {},
      tag: 'story-notification', // Tag untuk grouping notifications
      requireInteraction: false, // Biarkan notification auto-close
      silent: false, // Pastikan notification tidak silent
      renotify: true, // Re-notify jika ada notification dengan tag yang sama
    };
    
    // Pastikan data.url ada
    if (!cleanOptions.data.url) {
      cleanOptions.data.url = new URL(BASE_PATH + '#/map', self.location.origin).href;
    }
    
    // Pastikan data.id ada jika ada di rawOptions
    if (rawOptions.data && rawOptions.data.id) {
      cleanOptions.data.id = rawOptions.data.id;
    }

    // JANGAN tambahkan icon, badge, atau actions untuk menghindari error
    // Browser akan mencoba load icon/badge meskipun file tidak ada

    console.log('Showing notification:', title, cleanOptions);
    console.log('Notification permission check - should be granted for push to work');
    
    try {
      // Show notification dengan minimal options (tanpa icon/badge/actions)
      const notification = await self.registration.showNotification(title, cleanOptions);
      console.log('Notification shown successfully:', notification);
      console.log('Notification should be visible in browser notification area');
    } catch (error) {
      console.error('Error showing notification:', error);
      console.error('Error details:', error.message, error.stack);
      
      // Last resort: coba dengan hanya body (paling minimal)
      try {
        await self.registration.showNotification(title, {
          body: cleanOptions.body,
        });
        console.log('Last resort notification shown (body only)');
      } catch (lastError) {
        console.error('All notification attempts failed:', lastError);
        console.error('This might be a permission issue. Check browser notification settings.');
      }
    }
  }

  event.waitUntil(chainPromise());
});

// ===========================
// NOTIFICATION CLICK HANDLER
// ===========================
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'close') return;

  let targetUrl = event.notification.data?.url || BASE_PATH + '#/map';
  
  // Ensure URL is absolute
  if (!targetUrl.startsWith('http')) {
    targetUrl = self.location.origin + (targetUrl.startsWith('/') ? targetUrl : '/' + targetUrl);
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Try to find and focus existing window
      for (const client of clientList) {
        const clientUrl = new URL(client.url);
        const targetUrlObj = new URL(targetUrl);
        if (clientUrl.origin === targetUrlObj.origin && 'focus' in client) {
          return client.navigate(targetUrl).then(() => client.focus());
        }
      }
      // Open new window if no existing window found
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
