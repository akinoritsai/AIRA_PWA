// serviceworker.js - AIRA_PWA 離線快取 + FCM 推播通知收件匣
const CACHE_NAME = 'AIRA-pwa-v65';
const APP_SHELL = [
    './',
    './index.html',
    './manifest.json',
    './icons/AIRA_PWA.jpeg',
    './core/config.js',
    './core/icons.js',
    './core/i18n.js',
    './core/settings/settings.js',
    './core/auth.js',
    './core/storage.js',
    './core/media/camera.js',
    './core/media/media.js',
    './core/router.js',
    './modules/travel-log/index.js',
    './modules/travel-log/timeline.js',
    './modules/travel-log/trips.js',
    './modules/travel-log/recap.js',
    './modules/travel-log/templates.js',
    './modules/invoice-log/index.js',
    './modules/face-recognition/index.js',
    './modules/face-recognition/engine.js',
    './modules/face-recognition/directory.js',
    './modules/face-recognition/scanner.js',
    './modules/face-recognition/history.js',
    './modules/module-manager/index.js',
    './modules/settings/index.js',
    './modules/account-push/index.js',
    './modules/notifications/index.js'
];

// ===== 通知收件匣與未讀紅點資料庫（AIRA_PUSH_META_DB v2）=====
const META_DB_NAME = 'AIRA_PUSH_META_DB';
const META_DB_VERSION = 2;
const KV_STORE = 'kv';
const NOTIF_STORE = 'notifications';
const MAX_STORED_NOTIFS = 200;

function openMetaDb() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(META_DB_NAME, META_DB_VERSION);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(KV_STORE)) {
                db.createObjectStore(KV_STORE);
            }
            if (!db.objectStoreNames.contains(NOTIF_STORE)) {
                db.createObjectStore(NOTIF_STORE, { keyPath: 'id' });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function applyAppBadge(count) {
    if (!self.navigator) return;
    const num = Math.max(0, Number(count) || 0);
    try {
        if (num > 0 && 'setAppBadge' in self.navigator) {
            await self.navigator.setAppBadge(num);
        } else if ('clearAppBadge' in self.navigator) {
            await self.navigator.clearAppBadge();
        }
    } catch { /* ignore */ }
}

async function saveNotificationAndCount({ title, body, url, category }) {
    const id = `n_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const record = {
        id,
        title,
        body,
        url,
        category: category || 'system',
        createdAt: Date.now(),
        read: false
    };

    try {
        const db = await openMetaDb();
        const unreadCount = await new Promise((resolve, reject) => {
            const tx = db.transaction(NOTIF_STORE, 'readwrite');
            const store = tx.objectStore(NOTIF_STORE);
            store.put(record);
            const allReq = store.getAll();
            allReq.onsuccess = () => {
                const all = (allReq.result || []).sort(
                    (a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)
                );
                if (all.length > MAX_STORED_NOTIFS) {
                    all.slice(MAX_STORED_NOTIFS).forEach((old) => store.delete(old.id));
                }
                const unread = all.slice(0, MAX_STORED_NOTIFS).filter((n) => n && !n.read).length;
                tx.oncomplete = () => resolve(unread);
            };
            allReq.onerror = () => reject(allReq.error);
            tx.onerror = () => reject(tx.error);
        });
        db.close();
        return { record, unreadCount };
    } catch {
        return { record, unreadCount: 1 };
    }
}

async function markNotificationReadInDb(notifId) {
    try {
        const db = await openMetaDb();
        const unreadCount = await new Promise((resolve, reject) => {
            const tx = db.transaction(NOTIF_STORE, 'readwrite');
            const store = tx.objectStore(NOTIF_STORE);
            const allReq = store.getAll();
            allReq.onsuccess = () => {
                const all = allReq.result || [];
                let unread = 0;
                all.forEach((rec) => {
                    if (!rec) return;
                    if (notifId && rec.id === notifId && !rec.read) {
                        rec.read = true;
                        store.put(rec);
                    }
                    if (!rec.read) unread++;
                });
                tx.oncomplete = () => resolve(unread);
            };
            allReq.onerror = () => reject(allReq.error);
            tx.onerror = () => reject(tx.error);
        });
        db.close();
        await applyAppBadge(unreadCount);
        return unreadCount;
    } catch {
        return 0;
    }
}

async function syncBadgeFromDb(explicitCount) {
    if (explicitCount !== undefined && explicitCount !== null) {
        await applyAppBadge(explicitCount);
        return;
    }
    try {
        const db = await openMetaDb();
        const unreadCount = await new Promise((resolve, reject) => {
            const req = db.transaction(NOTIF_STORE, 'readonly').objectStore(NOTIF_STORE).getAll();
            req.onsuccess = () => resolve((req.result || []).filter((n) => n && !n.read).length);
            req.onerror = () => reject(req.error);
        });
        db.close();
        await applyAppBadge(unreadCount);
    } catch { /* ignore */ }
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
    if (url.includes('script.google') || url.includes('googleapis.com')) return;

    // 1. AI 模型：快取優先
    if (url.includes('/models/human/')) {
        e.respondWith(
            caches.match(e.request).then((cached) => {
                if (cached) return cached;
                return fetch(e.request).then((res) => {
                    if (res && res.ok) {
                        const copy = res.clone();
                        caches.open('AIRA-ai-models-v1').then((cache) => cache.put(e.request, copy));
                    }
                    return res;
                });
            })
        );
        return;
    }

    // 2. 圖示檔：每次連網自動向伺服器確認是否有更新（免改 ?v= 版號），離線才讀快取
    if (url.includes('/icons/')) {
        e.respondWith(
            fetch(e.request, { cache: 'no-cache' })
                .then((res) => {
                    if (res && res.ok) {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(e.request, copy));
                    }
                    return res;
                })
                .catch(async () => (await caches.match(e.request)) || Response.error())
        );
        return;
    }

    // 3. 其他資源：網路優先，離線讀快取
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

// ===== 接收前端指令同步未讀紅點 =====
self.addEventListener('message', (e) => {
    if (!e.data) return;
    if (e.data.type === 'AIRA_SYNC_BADGE') {
        e.waitUntil(syncBadgeFromDb(e.data.count));
    } else if (e.data.type === 'AIRA_CLEAR_BADGE') {
        e.waitUntil(applyAppBadge(0));
    }
});

// ===== 接收 FCM 雲端推播：寫入收件匣、跳系統通知、更新桌面未讀數 =====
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
    const title = notif.title || data.title || 'AIRA 系統通知';
    const body = notif.body || data.body || '您有一則新的通知訊息';
    const rawUrl = data.url || (payload.fcmOptions && payload.fcmOptions.link) || '';
    const targetUrl = !rawUrl || rawUrl.endsWith('#account-push') ? './#notifications' : rawUrl;
    const explicitBadge = data.badge;

    e.waitUntil(
        (async () => {
            const { record, unreadCount } = await saveNotificationAndCount({
                title,
                body,
                url: targetUrl,
                category: data.category || 'system'
            });

            const badgeVal =
                explicitBadge !== undefined && explicitBadge !== null && explicitBadge !== ''
                    ? Number(explicitBadge)
                    : unreadCount;

            const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });

            await Promise.all([
                self.registration.showNotification(title, {
                    body,
                    tag: record.id,
                    icon: './icons/AIRA_PWA.jpeg',
                    badge: './icons/AIRA_PWA.jpeg',
                    data: { url: targetUrl, notifId: record.id }
                }),
                applyAppBadge(badgeVal)
            ]);

            clients.forEach((client) => {
                client.postMessage({
                    type: 'AIRA_PUSH_RECEIVED',
                    id: record.id,
                    title,
                    body,
                    url: targetUrl,
                    createdAt: record.createdAt,
                    unreadCount: badgeVal
                });
            });
        })()
    );
});

// ===== 點擊系統推播橫幅：標記該則已讀、同步紅點並喚醒目標頁 =====
self.addEventListener('notificationclick', (e) => {
    e.notification.close();
    const nData = e.notification.data || {};
    const rawUrl = nData.url || './#notifications';
    const targetUrl = new URL(rawUrl, self.registration.scope).href;

    e.waitUntil(
        (async () => {
            await markNotificationReadInDb(nData.notifId);
            const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
            clientList.forEach((c) => c.postMessage({ type: 'AIRA_NOTIF_UPDATED' }));

            for (const client of clientList) {
                if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
                    if ('navigate' in client) {
                        client.navigate(targetUrl).catch(() => { });
                    }
                    return client.focus();
                }
            }
            return self.clients.openWindow(targetUrl);
        })()
    );
});
