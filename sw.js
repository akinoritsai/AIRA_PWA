const CACHE_NAME = 'AIRA-pwa-v13';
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
    './modules/account-push/index.js',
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
    const url = e.request.url;
    if (!url.startsWith('http')) return;
    // 避開 GAS 與 Google/Firebase API，確保資料與推播註冊永遠走即時網路
    if (url.includes('script.google') || url.includes('googleapis.com')) return;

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

// ===== 接收 FCM 雲端推播（背景／鎖屏／前景皆會觸發系統通知）=====
self.addEventListener('push', (e) => {
    let payload = {};
    if (e.data) {
        try {
            payload = e.data.json();
        } catch {
            payload = { notification: { body: e.data.text() } };
        }
    }

    const notif = payload.notification || {};
    const data = payload.data || {};
    const title = notif.title || data.title || 'AIRA_PWA 推播通知';
    const body = notif.body || data.body || '您有一則新的雲端通知';
    const targetUrl = data.url || (payload.fcmOptions && payload.fcmOptions.link) || './#account-push';

    e.waitUntil(
        Promise.all([
            self.registration.showNotification(title, {
                body,
                icon: './icons/AIRA_PWA.jpeg',
                badge: './icons/AIRA_PWA.jpeg',
                data: { url: targetUrl }
            }),
            self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
                clients.forEach((client) => {
                    client.postMessage({ type: 'AIRA_PUSH_RECEIVED', title, body, url: targetUrl });
                });
            })
        ])
    );
});

// ===== 點擊系統推播橫幅：喚醒 AIRA_PWA 並跳轉目標頁面 =====
self.addEventListener('notificationclick', (e) => {
    e.notification.close();
    const rawUrl = (e.notification.data && e.notification.data.url) || './#account-push';
    const targetUrl = new URL(rawUrl, self.registration.scope).href;

    e.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            for (const client of clientList) {
                if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
                    if ('navigate' in client) {
                        client.navigate(targetUrl).catch(() => { });
                    }
                    return client.focus();
                }
            }
            return self.clients.openWindow(targetUrl);
        })
    );
});