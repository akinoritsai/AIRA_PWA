// modules/notifications/index.js - 商業級通知訊息收件匣 + IndexedDB 持久化與 Badge 同步
const DB_NAME = 'AIRA_PUSH_META_DB';
const DB_VERSION = 2;
const NOTIF_STORE = 'notifications';
const KV_STORE = 'kv';

function openNotifDb() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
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

export async function getAllNotifications() {
    try {
        const db = await openNotifDb();
        const list = await new Promise((resolve, reject) => {
            const req = db.transaction(NOTIF_STORE, 'readonly').objectStore(NOTIF_STORE).getAll();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => reject(req.error);
        });
        db.close();
        return list.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
    } catch {
        return [];
    }
}

export async function getUnreadNotificationCount() {
    const list = await getAllNotifications();
    return list.filter((item) => item && !item.read).length;
}

export async function syncAppBadgeWithUnread() {
    const unread = await getUnreadNotificationCount();
    try {
        if (unread > 0 && 'setAppBadge' in navigator) {
            await navigator.setAppBadge(unread);
        } else if ('clearAppBadge' in navigator) {
            await navigator.clearAppBadge();
        }
    } catch { /* ignore */ }

    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready
            .then((reg) => {
                if (reg.active) reg.active.postMessage({ type: 'AIRA_SYNC_BADGE', count: unread });
            })
            .catch(() => { });
    }
    return unread;
}

function notifyChanged() {
    window.dispatchEvent(new CustomEvent('aira:notifications-changed'));
}

export async function markNotificationRead(id) {
    if (!id) return;
    try {
        const db = await openNotifDb();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(NOTIF_STORE, 'readwrite');
            const store = tx.objectStore(NOTIF_STORE);
            const getReq = store.get(id);
            getReq.onsuccess = () => {
                const rec = getReq.result;
                if (rec && !rec.read) {
                    rec.read = true;
                    store.put(rec);
                }
            };
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    } catch { /* ignore */ }
    await syncAppBadgeWithUnread();
    notifyChanged();
}

export async function markAllNotificationsRead() {
    try {
        const db = await openNotifDb();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(NOTIF_STORE, 'readwrite');
            const store = tx.objectStore(NOTIF_STORE);
            const req = store.getAll();
            req.onsuccess = () => {
                (req.result || []).forEach((rec) => {
                    if (rec && !rec.read) {
                        rec.read = true;
                        store.put(rec);
                    }
                });
            };
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    } catch { /* ignore */ }
    await syncAppBadgeWithUnread();
    notifyChanged();
}

export async function deleteNotification(id) {
    if (!id) return;
    try {
        const db = await openNotifDb();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(NOTIF_STORE, 'readwrite');
            tx.objectStore(NOTIF_STORE).delete(id);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    } catch { /* ignore */ }
    await syncAppBadgeWithUnread();
    notifyChanged();
}

export async function clearReadNotifications() {
    try {
        const db = await openNotifDb();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(NOTIF_STORE, 'readwrite');
            const store = tx.objectStore(NOTIF_STORE);
            const req = store.getAll();
            req.onsuccess = () => {
                (req.result || []).forEach((rec) => {
                    if (rec && rec.read) store.delete(rec.id);
                });
            };
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    } catch { /* ignore */ }
    await syncAppBadgeWithUnread();
    notifyChanged();
}

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function formatNotifTime(ts) {
    const d = new Date(Number(ts) || Date.now());
    const now = new Date();
    const diffSec = Math.floor((now - d) / 1000);
    if (diffSec < 60) return '剛剛';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分鐘前`;
    const p = (n) => String(n).padStart(2, '0');
    const hhmm = `${p(d.getHours())}:${p(d.getMinutes())}`;
    const sameDay =
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate();
    if (sameDay) return `今天 ${hhmm}`;
    return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${hhmm}`;
}

function parseTargetModule(rawUrl) {
    if (!rawUrl) return '';
    const idx = String(rawUrl).indexOf('#');
    if (idx === -1) return '';
    const mod = String(rawUrl).slice(idx + 1).trim();
    if (!mod || mod === 'notifications' || mod === 'home') return '';
    return mod;
}

const MOD_LABEL_MAP = {
    'travel-log': '旅遊',
    'invoice-log': '發票',
    'settings': '設定',
    'module-manager': '模組管理',
    'account-push': '推播設定'
};

function injectNotifStyles() {
    if (document.getElementById('airaNotifInboxStyles')) return;
    const style = document.createElement('style');
    style.id = 'airaNotifInboxStyles';
    style.textContent = `
        .ntf-page {
            display: flex; flex-direction: column; min-height: 100dvh;
            background: var(--aira-surface, #f8fafc);
        }
        .ntf-top-left { display: flex; align-items: center; gap: 0.65rem; min-width: 0; }
        .ntf-mark-all {
            border: 1px solid rgba(255, 255, 255, 0.24);
            background: rgba(255, 255, 255, 0.12);
            color: #ffffff;
            border-radius: 999px;
            padding: 0.34rem 0.78rem;
            font-size: 0.8rem; font-weight: 600;
            cursor: pointer; font-family: inherit; white-space: nowrap;
        }
        .ntf-mark-all:disabled { opacity: 0.4; cursor: default; }
        @media (min-width: 768px) {
            .ntf-top-left .aira-back-btn { display: none; }
            .ntf-mark-all {
                border-color: #bfdbfe; background: #eff6ff; color: #2563eb;
            }
        }
        .ntf-body {
            width: 100%; max-width: 860px; margin: 0 auto;
            padding: 1rem 1rem calc(3rem + env(safe-area-inset-bottom));
            display: flex; flex-direction: column; gap: 0.9rem;
            box-sizing: border-box;
        }
        @media (min-width: 768px) {
            .ntf-body { padding: 1.5rem 2rem 2.5rem; }
        }
        .ntf-perm-banner {
            display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
            background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 0.85rem;
            padding: 0.85rem 1rem; color: #1e3a8a;
        }
        .ntf-perm-text { font-size: 0.86rem; line-height: 1.45; }
        .ntf-perm-text strong { display: block; font-size: 0.92rem; margin-bottom: 0.12rem; }
        .ntf-perm-btn {
            border: none; background: #2563eb; color: #ffffff;
            border-radius: 0.6rem; padding: 0.48rem 0.85rem;
            font-size: 0.84rem; font-weight: 700; cursor: pointer;
            font-family: inherit; white-space: nowrap; flex-shrink: 0;
        }
        .ntf-toolbar {
            display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
        }
        .ntf-tabs {
            display: inline-flex; background: #e2e8f0; border-radius: 0.65rem; padding: 0.22rem;
            gap: 0.2rem;
        }
        .ntf-tab {
            border: none; background: transparent; color: #475569;
            padding: 0.38rem 0.85rem; border-radius: 0.5rem;
            font-size: 0.84rem; font-weight: 700; cursor: pointer; font-family: inherit;
        }
        .ntf-tab.active {
            background: #ffffff; color: #0f172a;
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.1);
        }
        .ntf-clear-btn {
            border: none; background: transparent; color: #64748b;
            font-size: 0.82rem; font-weight: 600; cursor: pointer; font-family: inherit;
            padding: 0.3rem 0.45rem; border-radius: 0.45rem;
        }
        .ntf-clear-btn:hover { background: #f1f5f9; color: #0f172a; }
        .ntf-list {
            display: flex; flex-direction: column; gap: 0.65rem;
        }
        .ntf-card {
            position: relative;
            background: #ffffff; border: 1px solid #e2e8f0; border-radius: 0.9rem;
            padding: 0.95rem 1rem;
            display: flex; align-items: flex-start; gap: 0.85rem;
            cursor: pointer; transition: border-color 0.14s, box-shadow 0.14s, background 0.14s;
        }
        .ntf-card:hover {
            border-color: #cbd5e1; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.04);
        }
        .ntf-card.unread {
            background: #f8fbff; border-color: #bfdbfe;
            box-shadow: inset 3px 0 0 #2563eb;
        }
        .ntf-ico {
            width: 2.4rem; height: 2.4rem; border-radius: 0.7rem; flex-shrink: 0;
            background: #f1f5f9; color: #64748b;
            display: grid; place-items: center; position: relative;
        }
        .ntf-card.unread .ntf-ico {
            background: #dbeafe; color: #2563eb;
        }
        .ntf-unread-dot {
            position: absolute; top: -2px; right: -2px;
            width: 9px; height: 9px; border-radius: 999px;
            background: #ef4444; border: 2px solid #ffffff;
        }
        .ntf-main { flex: 1; min-width: 0; }
        .ntf-head-row {
            display: flex; align-items: baseline; justify-content: space-between; gap: 0.6rem;
        }
        .ntf-title {
            font-size: 0.96rem; font-weight: 600; color: #1e293b;
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .ntf-card.unread .ntf-title { font-weight: 800; color: #0f172a; }
        .ntf-time { font-size: 0.76rem; color: #94a3b8; white-space: nowrap; flex-shrink: 0; }
        .ntf-msg {
            font-size: 0.88rem; color: #475569; line-height: 1.5;
            margin-top: 0.25rem; word-break: break-word;
        }
        .ntf-meta-row {
            margin-top: 0.45rem; display: flex; align-items: center; gap: 0.45rem;
        }
        .ntf-tag {
            font-size: 0.72rem; font-weight: 700; color: #2563eb;
            background: #eff6ff; border-radius: 999px; padding: 0.14rem 0.55rem;
        }
        .ntf-del {
            border: none; background: transparent; color: #94a3b8;
            width: 1.85rem; height: 1.85rem; border-radius: 999px;
            display: grid; place-items: center; cursor: pointer; flex-shrink: 0;
            font-size: 1.05rem; line-height: 1;
        }
        .ntf-del:hover { background: #fee2e2; color: #dc2626; }
        .ntf-empty {
            background: #ffffff; border: 1px solid #e2e8f0; border-radius: 1rem;
            padding: 3rem 1.5rem; text-align: center;
            display: flex; flex-direction: column; align-items: center; gap: 0.6rem;
        }
        .ntf-empty-ico {
            width: 3.5rem; height: 3.5rem; border-radius: 999px;
            background: #f1f5f9; color: #94a3b8; display: grid; place-items: center;
            margin-bottom: 0.25rem;
        }
        .ntf-empty-title { font-size: 1rem; font-weight: 700; color: #0f172a; }
        .ntf-empty-sub { font-size: 0.85rem; color: #64748b; max-width: 300px; line-height: 1.5; }
        .ntf-foot-note {
            text-align: center; font-size: 0.78rem; color: #94a3b8; margin-top: 0.5rem;
        }
    `;
    document.head.appendChild(style);
}

function bellCheckSvg(size = 24) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`;
}

export async function mount(root, { goHome, navigateTo }) {
    injectNotifStyles();
    let filterMode = 'all'; // 'all' | 'unread'

    root.innerHTML = `
        <section class="ntf-page">
            <header class="aira-topbar">
                <div class="ntf-top-left">
                    <button type="button" class="aira-back-btn" id="ntfBackBtn">‹ 返回</button>
                    <div class="aira-topbar-title">通知訊息</div>
                </div>
                <button type="button" class="ntf-mark-all" id="ntfMarkAllBtn" disabled>全部已讀</button>
            </header>
            <div class="ntf-body" id="ntfBody"></div>
        </section>
    `;

    root.querySelector('#ntfBackBtn').addEventListener('click', goHome);
    const markAllBtn = root.querySelector('#ntfMarkAllBtn');
    const bodyEl = root.querySelector('#ntfBody');

    markAllBtn.addEventListener('click', async () => {
        await markAllNotificationsRead();
    });

    async function renderList() {
        const all = await getAllNotifications();
        const unreadCount = all.filter((n) => !n.read).length;
        const readCount = all.length - unreadCount;
        const visible = filterMode === 'unread' ? all.filter((n) => !n.read) : all;

        markAllBtn.disabled = unreadCount === 0;

        const permSupported = typeof Notification !== 'undefined';
        const permGranted = permSupported && Notification.permission === 'granted';

        const permBannerHtml = !permGranted ? `
            <div class="ntf-perm-banner">
                <div class="ntf-perm-text">
                    <strong>${permSupported ? '此裝置尚未啟用鎖屏推播通知' : '請先將 AIRA 加入主畫面以啟用推播'}</strong>
                    啟用後即可在鎖屏狀態即時接收通知，並自動收錄至此收件匣。
                </div>
                <button type="button" class="ntf-perm-btn" id="ntfGoPushSet">前往設定</button>
            </div>
        ` : '';

        const listHtml = visible.length ? `
            <div class="ntf-list">
                ${visible.map((item) => {
            const targetMod = parseTargetModule(item.url);
            const tagLabel = targetMod && targetMod !== 'account-push'
                ? (MOD_LABEL_MAP[targetMod] || targetMod)
                : '';
            return `
                        <article class="ntf-card${item.read ? '' : ' unread'}" data-notif-id="${esc(item.id)}" data-notif-url="${esc(item.url || '')}">
                            <div class="ntf-ico">
                                ${bellCheckSvg(19)}
                                ${item.read ? '' : '<span class="ntf-unread-dot"></span>'}
                            </div>
                            <div class="ntf-main">
                                <div class="ntf-head-row">
                                    <div class="ntf-title">${esc(item.title || '系統通知')}</div>
                                    <span class="ntf-time">${esc(formatNotifTime(item.createdAt))}</span>
                                </div>
                                <div class="ntf-msg">${esc(item.body || '')}</div>
                                ${tagLabel ? `<div class="ntf-meta-row"><span class="ntf-tag">前往 ${esc(tagLabel)} ›</span></div>` : ''}
                            </div>
                            <button type="button" class="ntf-del" data-del-id="${esc(item.id)}" title="刪除此則通知" aria-label="刪除此則通知">×</button>
                        </article>
                    `;
        }).join('')}
            </div>
        ` : `
            <div class="ntf-empty">
                <div class="ntf-empty-ico">${bellCheckSvg(26)}</div>
                <div class="ntf-empty-title">${filterMode === 'unread' ? '目前沒有未讀通知' : '尚無通知訊息'}</div>
                <div class="ntf-empty-sub">收到系統提醒或雲端推播時，訊息會自動保留在這裡方便隨時查閱。</div>
            </div>
        `;

        bodyEl.innerHTML = `
            ${permBannerHtml}
            <div class="ntf-toolbar">
                <div class="ntf-tabs">
                    <button type="button" class="ntf-tab${filterMode === 'all' ? ' active' : ''}" data-filter="all">全部 (${all.length})</button>
                    <button type="button" class="ntf-tab${filterMode === 'unread' ? ' active' : ''}" data-filter="unread">未讀 (${unreadCount})</button>
                </div>
                ${readCount > 0 ? '<button type="button" class="ntf-clear-btn" id="ntfClearRead">清除已讀</button>' : ''}
            </div>
            ${listHtml}
            <div class="ntf-foot-note">如需管理裝置綁定或發送測試，請前往「設定 → 推播通知與裝置綁定」</div>
        `;

        const goSetBtn = bodyEl.querySelector('#ntfGoPushSet');
        if (goSetBtn) goSetBtn.addEventListener('click', () => navigateTo('account-push'));

        bodyEl.querySelectorAll('[data-filter]').forEach((btn) => {
            btn.addEventListener('click', () => {
                filterMode = btn.dataset.filter;
                renderList();
            });
        });

        const clearReadBtn = bodyEl.querySelector('#ntfClearRead');
        if (clearReadBtn) {
            clearReadBtn.addEventListener('click', async () => {
                await clearReadNotifications();
            });
        }

        bodyEl.querySelectorAll('[data-del-id]').forEach((btn) => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                await deleteNotification(btn.dataset.delId);
            });
        });

        bodyEl.querySelectorAll('[data-notif-id]').forEach((card) => {
            card.addEventListener('click', async () => {
                const id = card.dataset.notifId;
                const url = card.dataset.notifUrl;
                await markNotificationRead(id);
                const targetMod = parseTargetModule(url);
                if (targetMod && targetMod !== 'account-push') {
                    navigateTo(targetMod);
                }
            });
        });
    }

    const onChanged = () => renderList();
    window.addEventListener('aira:notifications-changed', onChanged);

    await renderList();
    return () => {
        window.removeEventListener('aira:notifications-changed', onChanged);
    };
}