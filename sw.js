const CACHE_NAME = 'AIRA-pwa-v12';
const APP_SHELL = [
    './',
    './index.html',
    './manifest.json',
    './icons/AIRA_PWA.jpeg',
    './core/config.js',
    './core/icons.js',
    './core/i18n.js',
    './core/settings.js',
    './core/auth.js',
    './core/storage.js',
    './core/camera.js',
    './core/router.js',
    './modules/travel-log/index.js',
    './modules/travel-log/commercial.js',
    './modules/invoice-log/index.js',
    './modules/module-manager/index.js',
    './modules/settings/index.js',
    './modules/invoice-log/cloud-sync.js',
    './data/tra-fares.json'
];

self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME).then((cache) =>
            Promise.all(
                APP_SHELL.map((url) =>
                    cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
                )
            )
        )
    );
    self.skipWaiting();
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', (e) => {
    if (e.request.method !== 'GET') return;
    if (!e.request.url.startsWith('http')) return;
    e.respondWith(
        fetch(e.request)
            .then((res) => {
                if (res && (res.ok || res.type === 'opaque')) {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(e.request, copy));
                }
                return res;
            })
            .catch(async () => (await caches.match(e.request)) || Response.error())
    );
});
