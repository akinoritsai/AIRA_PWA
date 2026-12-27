const CACHE_NAME = 'AIRA-pwa-v18';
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

// ===== 獨立未讀計數儲存（不與 AIRA_PWA_DB 衝突）=====
const BADGE_DB_NAME = 'AIRA_PUSH_META_DB';
const BADGE_STORE = 'kv';
const BADGE_KEY = 'unreadCount';

function openBadgeDb() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(BADGE_DB_NAME, 1);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(BADGE_STORE)) {
                db.createObjectStore(BADGE_STORE);
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function updateUnreadCount(updater) {
    try {
        const db = await openBadgeDb();
        const nextCount = await new Promise((resolve, reject) => {
            const tx = db.transaction(BADGE_STORE, 'readwrite');
            const store = tx.objectStore(BADGE_STORE);
            const getReq = store.get(BADGE_KEY);
            getReq.onsuccess = () => {
                const current = Number(getReq.result) || 0;
                const updated = Math.max(0, Number(updater(current)) || 0);
                store.put(updated, BADGE_KEY);
                tx.oncomplete = () => resolve(updated);
            };
            getReq.onerror = () => reject(getReq.error);
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
        });
        db.close();
        return nextCount;
    } catch {
        return null;
    }
}

async function applyAppBadge(count) {
    if (!self.navigator) return;
    try {
        if (count > 0 && 'setAppBadge' in self.navigator) {
            await self.navigator.setAppBadge(count);
        } else if ('clearAppBadge' in self.navigator) {
            await self.navigator.clearAppBadge();
        }
    } catch { /* ignore */ }
}

async function incrementUnreadBadge(explicitBadge) {
    const nextCount = await updateUnreadCount((cur) => {
        if (explicitBadge !== undefined && explicitBadge !== null && explicitBadge !== '') {
            return Number(explicitBadge);
        }
        return cur + 1;
    });
    await applyAppBadge(nextCount !== null ? nextCount : 1);
}

async function resetUnreadBadge() {
    await updateUnreadCount(() => 0);
    await applyAppBadge(0);
}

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

// ===== 接收前端指令：開啟 App 時將未讀紅點歸零 =====
self.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'AIRA_CLEAR_BADGE') {
        e.waitUntil(resetUnreadBadge());
    }
});

// ===== 接收 FCM 雲端推播（背景／鎖屏／前景皆會觸發系統通知與紅點計數）=====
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
    const explicitBadge = data.badge;

    e.waitUntil(
        (async () => {
            const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
            const isActiveForeground = clients.some(
                (c) => c.visibilityState === 'visible' && c.focused
            );

            const tasks = [
                self.registration.showNotification(title, {
                    body,
                    icon: './icons/AIRA_PWA.jpeg?v=2',
                    badge: './icons/AIRA_PWA.jpeg?v=2',
                    data: { url: targetUrl }
                })
            ];

            // 若 App 在背景或手機鎖屏，未讀紅點 +1；已在前景操作中則不累積紅點
            if (!isActiveForeground) {
                tasks.push(incrementUnreadBadge(explicitBadge));
            }

            clients.forEach((client) => {
                client.postMessage({ type: 'AIRA_PUSH_RECEIVED', title, body, url: targetUrl });
            });

            await Promise.all(tasks);
        })()
    );
});

// ===== 點擊系統推播橫幅：清除紅點、喚醒 AIRA_PWA 並跳轉目標頁面 =====
self.addEventListener('notificationclick', (e) => {
    e.notification.close();
    const rawUrl = (e.notification.data && e.notification.data.url) || './#account-push';
    const targetUrl = new URL(rawUrl, self.registration.scope).href;

    e.waitUntil(
        Promise.all([
            resetUnreadBadge(),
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
        ])
    );
});