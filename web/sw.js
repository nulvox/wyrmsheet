// Self-unregistering service worker to evict any stale localhost:8080 PWA cache (e.g. 5etools sw.js)
self.addEventListener("install", function () {
    self.skipWaiting();
});

self.addEventListener("activate", function (event) {
    event.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (k) { return caches.delete(k); }));
        }).then(function () {
            return self.registration.unregister();
        }).then(function () {
            return self.clients.matchAll({ type: "window" });
        }).then(function (clients) {
            clients.forEach(function (client) {
                if (client.url && "navigate" in client) {
                    client.navigate(client.url);
                }
            });
        })
    );
});
