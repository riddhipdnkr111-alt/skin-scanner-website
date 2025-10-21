const CACHE_NAME = 'ai-skin-scanner-v1';
// The app shell consists of the essential files to get the app running.
const urlsToCache = [
  '/',
  '/index.html',
  '/index.tsx',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('Opened cache');
        // Cache the main assets and the Tailwind CSS file for offline styling.
        return cache.addAll([...urlsToCache, 'https://cdn.tailwindcss.com']);
      })
  );
});

self.addEventListener('fetch', event => {
    // Use a "cache, falling back to network, and update cache" strategy.
    event.respondWith(
        caches.match(event.request)
            .then(response => {
                // If we have a cached response, return it.
                if (response) {
                    return response;
                }

                // If not, fetch from the network.
                return fetch(event.request).then(
                    networkResponse => {
                        // If the fetch is successful, clone it and store it in the cache.
                        if (networkResponse && networkResponse.status === 200) {
                            // We only cache safe GET requests, not API calls or other methods.
                            if (event.request.method === 'GET' && event.request.url.startsWith('http')) {
                                const responseToCache = networkResponse.clone();
                                caches.open(CACHE_NAME)
                                    .then(cache => {
                                        cache.put(event.request, responseToCache);
                                    });
                            }
                        }
                        // Return the original network response.
                        return networkResponse;
                    }
                ).catch(error => {
                    console.error('Fetch failed:', error);
                    // You could optionally return a fallback offline page here.
                });
            })
    );
});


self.addEventListener('activate', event => {
  const cacheWhitelist = [CACHE_NAME];
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheWhitelist.indexOf(cacheName) === -1) {
            console.log('Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
});
