// core/router.js - 商業級響應式外殼 + 通知訊息收件匣 + 設定頁推播入口 + QR 分享
import { MODULES } from './config.js';
import {
    applySettings,
    getModuleName,
    getSettings,
    getIconUrl,
    isModuleEnabled,
    getEnabledFeatureModules
} from './settings.js';
import { t } from './i18n.js';
import { iconSvg } from './icons.js';
import { mount as mountTravelLog } from '../modules/travel-log/index.js';
import { enhanceTravelLogUI } from '../modules/travel-log/commercial.js';
import { mount as mountInvoiceLog } from '../modules/invoice-log/index.js';
import { mount as mountModuleManager } from '../modules/module-manager/index.js';
import { mount as mountSettings } from '../modules/settings/index.js';
import { mount as mountAccountPush } from '../modules/account-push/index.js';
import {
    mount as mountNotifications,
    getUnreadNotificationCount,
    syncAppBadgeWithUnread
} from '../modules/notifications/index.js';

const STATIC_MOUNTS = {
    'travel-log': mountTravelLog,
    'invoice-log': mountInvoiceLog,
    'module-manager': mountModuleManager,
    'settings': mountSettings,
    'account-push': mountAccountPush,
    'notifications': mountNotifications
};

const NOTIFICATIONS_MOD = {
    id: 'notifications',
    name: '通知訊息',
    desc: '查看所有收到的系統提醒與未讀通知',
    category: 'system'
};

// 推播裝置綁定屬於「設定」下的子頁面，不列於側邊欄或業務模組
const ACCOUNT_PUSH_SUBPAGE = {
    id: 'account-push',
    name: '推播通知與裝置綁定',
    category: 'settings-sub'
};

// 本機 localhost 開發預覽時，QR Code 自動對應的正式公開網址
const PUBLIC_PWA_URL = 'https://akinoritsai.github.io/AIRA_PWA/';

const SHELL_NAV_VIEWS = new Set(['home', 'module-manager', 'settings']);

function bellSvg(size = 18) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`;
}

function qrSvg(size = 18) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M20 14h1v3"/><path d="M14 20h3v1"/><path d="M20 20h1v1"/></svg>`;
}

function renderModIcon(mod, size = 18) {
    return mod.id === NOTIFICATIONS_MOD.id ? bellSvg(size) : iconSvg(mod.iconKey, size);
}

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function formatToday() {
    const d = new Date();
    const lang = getSettings().language;
    const p = (n) => String(n).padStart(2, '0');
    if (lang === 'en') {
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', weekday: 'short' });
    }
    const wk = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
    return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} (${wk})`;
}

// 直接唯讀查詢 AIRA_PWA_DB 取得真實儀表板數據（相容現有 storage 結構）
async function readDashboardStats() {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const stats = {
        travelTotal: 0,
        travelMonth: 0,
        travelLatest: '',
        invoiceTotal: 0,
        invoiceMonthCount: 0,
        invoiceMonthAmount: 0,
        storageText: ''
    };

    try {
        const all = await new Promise((resolve) => {
            const req = indexedDB.open('AIRA_PWA_DB', 1);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains('records')) {
                    db.createObjectStore('records', { keyPath: 'id' });
                }
            };
            req.onsuccess = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains('records')) {
                    db.close();
                    return resolve([]);
                }
                const getReq = db.transaction('records', 'readonly').objectStore('records').getAll();
                getReq.onsuccess = () => { db.close(); resolve(getReq.result || []); };
                getReq.onerror = () => { db.close(); resolve([]); };
            };
            req.onerror = () => resolve([]);
        });

        const travelRecs = all.filter((r) => r && r.moduleId === 'travel-log');
        const invRecs = all.filter((r) => r && r.moduleId === 'invoice-log');

        const getDateStr = (r) => String(r.date || r.issueDate || r.createdAt || r.timestamp || '');

        stats.travelTotal = travelRecs.length;
        stats.travelMonth = travelRecs.filter((r) => getDateStr(r).startsWith(ym)).length;
        if (travelRecs.length) {
            const sorted = [...travelRecs].sort((a, b) => getDateStr(b).localeCompare(getDateStr(a)));
            const top = sorted[0];
            stats.travelLatest = top.title || top.location || top.place || '';
        }

        stats.invoiceTotal = invRecs.length;
        const monthInv = invRecs.filter((r) => getDateStr(r).startsWith(ym));
        stats.invoiceMonthCount = monthInv.length;
        stats.invoiceMonthAmount = monthInv.reduce((sum, r) => sum + (Number(r.amount ?? r.total ?? 0) || 0), 0);
    } catch { /* ignore */ }

    try {
        if (navigator.storage && navigator.storage.estimate) {
            const { usage = 0 } = await navigator.storage.estimate();
            stats.storageText = `${(usage / (1024 * 1024)).toFixed(1)} MB`;
        }
    } catch { /* ignore */ }

    return stats;
}

function injectShellStyles() {
    if (document.getElementById('airaCommercialShellStyles')) return;
    const style = document.createElement('style');
    style.id = 'airaCommercialShellStyles';
    style.textContent = `
        :root {
            --aira-sidebar-w: 248px;
            --aira-navy-950: #0b1221;
            --aira-navy-900: #111c33;
            --aira-navy-800: #1b2b4b;
            --aira-cyan: #22d3ee;
            --aira-primary: #2563eb;
            --aira-surface: #f8fafc;
            --aira-border: #e2e8f0;
        }

        html, body {
            background: var(--aira-navy-950);
            margin: 0;
        }
        body { display: block; }

        .app-shell {
            width: 100% !important;
            max-width: 100% !important;
            min-height: 100dvh;
            background: var(--aira-surface);
            box-shadow: none !important;
            display: flex;
            flex-direction: column;
        }

        .aira-sidebar {
            display: flex;
            flex-direction: column;
            position: fixed;
            top: 0; left: 0; bottom: 0;
            width: var(--aira-sidebar-w);
            background: #ffffff;
            color: #334155;
            border-right: 1px solid var(--aira-border);
            z-index: 45;
            padding: 1.15rem 0.85rem;
            gap: 1.25rem;
        }
        #appRoot { flex: 1; display: flex; flex-direction: column; min-width: 0; }

        /* 商業頂部列（自動相容 iOS 透明狀態列安全區） */
        .aira-topbar {
            background: linear-gradient(180deg, var(--aira-navy-950) 0%, var(--aira-navy-900) 100%);
            color: #ffffff;
            padding: calc(0.75rem + env(safe-area-inset-top)) 1rem 0.78rem;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.75rem;
            position: sticky;
            top: 0;
            z-index: 25;
            border-bottom: 1px solid rgba(148, 163, 184, 0.14);
        }
        .aira-topbar-title { font-size: 1.08rem; font-weight: 700; letter-spacing: 0.02em; }
        .aira-topbar-sub { font-size: 0.8rem; color: #94a3b8; white-space: nowrap; }
        .aira-back-btn {
            border: none; background: rgba(255, 255, 255, 0.12); color: #ffffff;
            border-radius: 999px; padding: 0.35rem 0.75rem 0.35rem 0.5rem;
            font-size: 0.86rem; font-weight: 600; cursor: pointer;
            display: inline-flex; align-items: center; gap: 0.25rem;
            font-family: inherit; white-space: nowrap;
        }

        /* 手機底部導覽列 */
        .aira-mobile-nav {
            display: none;
            position: fixed;
            left: 0; right: 0; bottom: 0;
            background: rgba(255, 255, 255, 0.96);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            border-top: 1px solid var(--aira-border);
            padding: 0.4rem 0.25rem calc(0.45rem + env(safe-area-inset-bottom));
            z-index: 40;
            justify-content: space-around;
            align-items: center;
        }
        body.has-shell-nav .aira-mobile-nav { display: flex; }

        .aira-mnav-btn {
            flex: 1; border: none; background: transparent; color: #64748b;
            display: flex; flex-direction: column; align-items: center; gap: 0.2rem;
            font-size: 0.72rem; font-weight: 600; cursor: pointer; padding: 0.15rem 0;
            font-family: inherit;
        }
        .aira-mnav-btn.active { color: var(--aira-primary); }

        /* 電腦／平板寬螢幕：固定左側商業側邊欄 */
        @media (min-width: 768px) {
            html, body { background: var(--aira-surface); }
            .app-shell { flex-direction: row; }
            .aira-sidebar {
                display: flex;
                flex-direction: column;
                position: fixed;
                top: 0; left: 0; bottom: 0;
                width: var(--aira-sidebar-w);
                background: #ffffff;
                color: #334155;
                border-right: 1px solid var(--aira-border);
                z-index: 45;
                padding: 1.15rem 0.85rem;
                gap: 1.25rem;
            }
            .aira-workspace {
                margin-left: var(--aira-sidebar-w);
                width: calc(100% - var(--aira-sidebar-w));
            }
            .aira-mobile-nav,
            body.has-shell-nav .aira-mobile-nav { display: none !important; }

            .aira-topbar {
                background: #ffffff;
                color: #0f172a;
                padding: 0.95rem 2rem;
                border-bottom: 1px solid var(--aira-border);
            }
            .aira-topbar-sub { color: #64748b; }
            .aira-back-btn { background: #f1f5f9; color: #0f172a; }

            .aira-workspace .bottom-bar,
            .aira-workspace .cam-fab-bar {
                left: var(--aira-sidebar-w);
                right: 0;
                width: auto;
                max-width: none;
            }
        }

        .aira-sb-brand {
            display: flex; align-items: center; gap: 0.65rem;
            padding: 0.25rem 0.35rem 0.75rem;
            border-bottom: 1px solid #f1f5f9;
        }
        .aira-sb-logo {
            width: 2.3rem; height: 2.3rem; border-radius: 0.6rem;
            object-fit: cover; border: 1px solid #e2e8f0; flex-shrink: 0;
            box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06);
        }
        .aira-sb-brand-text { flex: 1; min-width: 0; }
        .aira-sb-name {
            font-size: 1rem; font-weight: 800; color: #0f172a; letter-spacing: 0.02em;
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .aira-sb-tag { font-size: 0.72rem; color: #94a3b8; }
        .aira-sb-qr-btn {
            width: 2rem; height: 2rem; flex-shrink: 0;
            border-radius: 0.5rem;
            border: 1px solid #e2e8f0;
            background: #f8fafc;
            color: #475569;
            display: grid; place-items: center;
            cursor: pointer; transition: background 0.14s, color 0.14s, border-color 0.14s;
        }
        .aira-sb-qr-btn:hover {
            background: #eff6ff;
            border-color: #bfdbfe;
            color: var(--aira-primary);
        }
        .aira-sb-sec { display: flex; flex-direction: column; gap: 0.25rem; }
        .aira-sb-label {
            font-size: 0.72rem; font-weight: 700; color: #94a3b8;
            text-transform: uppercase; letter-spacing: 0.06em; padding: 0 0.65rem 0.25rem;
        }
        .aira-sb-item {
            width: 100%; border: none; background: transparent; color: #475569;
            border-radius: 0.6rem; padding: 0.62rem 0.75rem;
            display: flex; align-items: center; gap: 0.7rem;
            font-size: 0.92rem; font-weight: 600; cursor: pointer;
            font-family: inherit; text-align: left; transition: background 0.14s, color 0.14s;
        }
        .aira-sb-item:hover { background: #f1f5f9; color: #0f172a; }
        .aira-sb-item.active {
            background: #eff6ff; color: var(--aira-primary);
            box-shadow: inset 3px 0 0 var(--aira-primary);
        }
        .aira-sb-badge {
            margin-left: auto;
            min-width: 1.25rem; height: 1.25rem; padding: 0 0.36rem;
            border-radius: 999px; background: #ef4444; color: #ffffff;
            font-size: 0.72rem; font-weight: 800;
            display: none; align-items: center; justify-content: center;
        }
        .aira-sb-badge.show { display: inline-flex; }
        .aira-sb-spacer { flex: 1; }
        .aira-sb-footer {
            border-top: 1px solid #f1f5f9;
            padding-top: 0.85rem; display: flex; flex-direction: column; gap: 0.25rem;
        }

        /* 商業首頁儀表板 */
        .dash-page { display: flex; flex-direction: column; min-height: 100dvh; background: var(--aira-surface); }
        .dash-hero {
            background: linear-gradient(180deg, var(--aira-navy-950) 0%, var(--aira-navy-800) 100%);
            color: #ffffff;
            padding: calc(0.9rem + env(safe-area-inset-top)) 1.1rem 2.75rem;
        }
        .dash-hero-top {
            max-width: 960px; margin: 0 auto;
            display: flex; align-items: center; justify-content: space-between; gap: 0.65rem;
        }
        .dash-brand-row { display: flex; align-items: center; gap: 0.65rem; min-width: 0; }
        .dash-brand-img {
            width: 2.15rem; height: 2.15rem; border-radius: 0.55rem; object-fit: cover;
            border: 1px solid rgba(255, 255, 255, 0.22); flex-shrink: 0;
        }
        .dash-title { font-size: 1.15rem; font-weight: 700; letter-spacing: 0.03em; }
        .dash-date { font-size: 0.8rem; color: #94a3b8; margin-top: 0.1rem; }
        .dash-hero-actions { display: flex; align-items: center; gap: 0.5rem; flex-shrink: 0; }
        .dash-storage-pill {
            font-size: 0.76rem; color: #cbd5e1; background: rgba(255, 255, 255, 0.1);
            border: 1px solid rgba(255, 255, 255, 0.16); border-radius: 999px;
            padding: 0.28rem 0.65rem; white-space: nowrap;
        }
        /* 手機端右上角純白圖示圓鈕（QR + 通知鈴鐺） */
        .dash-ico-btn {
            position: relative;
            width: 2.35rem; height: 2.35rem;
            border-radius: 999px;
            border: 1px solid rgba(255, 255, 255, 0.24);
            background: rgba(255, 255, 255, 0.12);
            color: #ffffff;
            display: inline-grid; place-items: center;
            cursor: pointer; padding: 0;
            transition: background 0.14s, border-color 0.14s;
        }
        .dash-ico-btn:hover, .dash-ico-btn:active {
            background: rgba(255, 255, 255, 0.24);
            border-color: rgba(255, 255, 255, 0.38);
        }
        .dash-bell-badge {
            position: absolute; top: -3px; right: -3px;
            min-width: 1.12rem; height: 1.12rem; padding: 0 0.28rem;
            border-radius: 999px; background: #ef4444; color: #ffffff;
            border: 2px solid var(--aira-navy-950);
            font-size: 0.66rem; font-weight: 800; line-height: 1;
            display: none; align-items: center; justify-content: center;
            box-sizing: border-box;
        }
        .dash-bell-badge.show { display: inline-flex; }
        @media (max-width: 520px) {
            .dash-storage-pill { display: none; }
        }
        @media (min-width: 768px) {
            .dash-hero {
                background: #ffffff; color: #0f172a;
                border-bottom: 1px solid var(--aira-border);
                padding: 1.25rem 2rem;
            }
            .dash-brand-img { display: none; }
            .dash-date { color: #64748b; }
            .dash-storage-pill { color: #475569; background: #f1f5f9; border-color: #e2e8f0; }
            .dash-ico-btn { display: none; }
        }

        .dash-body {
            width: 100%; max-width: 960px; margin: -1.75rem auto 0;
            padding: 0 1rem calc(5.5rem + env(safe-area-inset-bottom));
            display: flex; flex-direction: column; gap: 1.25rem;
        }
        @media (min-width: 768px) {
            .dash-body { margin-top: 0; padding: 1.5rem 2rem 2.5rem; }
        }

        .dash-kpi-grid {
            display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem;
        }
        .dash-kpi {
            background: #ffffff; border: 1px solid var(--aira-border); border-radius: 0.9rem;
            padding: 0.95rem 1rem; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.04);
            display: flex; flex-direction: column; gap: 0.25rem;
            cursor: pointer; text-align: left; font-family: inherit;
        }
        .dash-kpi:hover { border-color: #bfdbfe; }
        .dash-kpi-head {
            display: flex; align-items: center; justify-content: space-between;
            font-size: 0.8rem; font-weight: 600; color: #64748b;
        }
        .dash-kpi-val { font-size: 1.35rem; font-weight: 800; color: #0f172a; letter-spacing: -0.01em; }
        .dash-kpi-sub {
            font-size: 0.78rem; color: #64748b;
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }

        .dash-sec-head {
            display: flex; align-items: center; justify-content: space-between;
            padding: 0 0.15rem;
        }
        .dash-sec-title { font-size: 0.92rem; font-weight: 700; color: #0f172a; }
        .dash-sec-link {
            border: none; background: transparent; color: var(--aira-primary);
            font-size: 0.84rem; font-weight: 600; cursor: pointer; font-family: inherit;
        }

        .dash-mod-grid {
            display: grid; grid-template-columns: 1fr; gap: 0.75rem;
        }
        @media (min-width: 640px) {
            .dash-mod-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        .dash-mod-card {
            background: #ffffff; border: 1px solid var(--aira-border); border-radius: 0.9rem;
            padding: 1.05rem 1.1rem; display: flex; align-items: center; gap: 0.9rem;
            cursor: pointer; text-align: left; font-family: inherit;
            transition: border-color 0.14s, transform 0.14s, box-shadow 0.14s;
        }
        .dash-mod-card:hover {
            border-color: #93c5fd; box-shadow: 0 6px 16px rgba(37, 99, 235, 0.08); transform: translateY(-1px);
        }
        .dash-mod-ico {
            width: 2.75rem; height: 2.75rem; border-radius: 0.75rem; flex-shrink: 0;
            background: #eff6ff; color: var(--aira-primary); display: grid; place-items: center;
        }
        .dash-mod-body { flex: 1; min-width: 0; }
        .dash-mod-name { font-size: 1rem; font-weight: 700; color: #0f172a; }
        .dash-mod-desc { font-size: 0.82rem; color: #64748b; margin-top: 0.15rem; line-height: 1.4; }
        .dash-mod-arrow { color: #94a3b8; flex-shrink: 0; }

        .dash-empty {
            background: #ffffff; border: 1px dashed #cbd5e1; border-radius: 0.9rem;
            padding: 2rem 1.25rem; text-align: center;
            display: flex; flex-direction: column; align-items: center; gap: 0.75rem;
        }
        .dash-empty-btn {
            border: none; background: var(--aira-primary); color: #fff;
            padding: 0.55rem 1.1rem; border-radius: 0.6rem; font-size: 0.9rem; font-weight: 600; cursor: pointer;
        }

        /* 抽屜樣式 */
        .drawer-sheet { border-radius: 1.1rem 1.1rem 0 0; }
        .mod-card { border-color: #e2e8f0; border-radius: 0.75rem; padding: 0.8rem 0.9rem; }
        .mod-card .mod-ico {
            width: 2.25rem; height: 2.25rem; border-radius: 0.6rem;
            background: #f1f5f9; color: #2563eb; display: grid; place-items: center; flex-shrink: 0;
        }

        /* 嵌入於「設定」頁內的推播通知管理入口卡片 */
        .aira-set-push-wrap {
            width: 100%; box-sizing: border-box; margin-bottom: 0.85rem;
        }
        .aira-set-push-wrap.standalone {
            max-width: 960px; margin: 0.9rem auto 0; padding: 0 1rem;
        }
        @media (min-width: 768px) {
            .aira-set-push-wrap.standalone { padding: 0 2rem; }
        }
        .aira-set-push-card {
            width: 100%; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 0.9rem;
            padding: 0.95rem 1.05rem;
            display: flex; align-items: center; gap: 0.85rem;
            cursor: pointer; text-align: left; font-family: inherit;
            box-shadow: 0 2px 8px rgba(15, 23, 42, 0.03);
            transition: border-color 0.14s, box-shadow 0.14s;
        }
        .aira-set-push-card:hover {
            border-color: #93c5fd; box-shadow: 0 6px 14px rgba(37, 99, 235, 0.07);
        }
        .aira-set-push-ico {
            width: 2.55rem; height: 2.55rem; border-radius: 0.72rem; flex-shrink: 0;
            background: #eff6ff; color: var(--aira-primary); display: grid; place-items: center;
        }
        .aira-set-push-body { flex: 1; min-width: 0; }
        .aira-set-push-row { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
        .aira-set-push-title { font-size: 0.96rem; font-weight: 700; color: #0f172a; }
        .aira-set-push-pill {
            font-size: 0.72rem; font-weight: 700; padding: 0.12rem 0.5rem; border-radius: 999px;
        }
        .aira-set-push-pill.ok { background: #dcfce7; color: #166534; }
        .aira-set-push-pill.warn { background: #fef3c7; color: #92400e; }
        .aira-set-push-pill.off { background: #f1f5f9; color: #475569; }
        .aira-set-push-desc { font-size: 0.8rem; color: #64748b; margin-top: 0.2rem; line-height: 1.4; }
        .aira-set-push-arrow { color: #94a3b8; font-size: 1.15rem; font-weight: 700; flex-shrink: 0; }

        /* 前景即時推播 Toast 橫幅 */
        .aira-push-toast {
            position: fixed;
            top: calc(0.75rem + env(safe-area-inset-top));
            left: 50%; transform: translate(-50%, -140%);
            width: calc(100% - 1.5rem); max-width: 420px;
            background: rgba(15, 23, 42, 0.94);
            backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            color: #ffffff;
            border: 1px solid rgba(148, 163, 184, 0.24);
            border-radius: 0.95rem;
            padding: 0.8rem 0.95rem;
            box-shadow: 0 14px 32px rgba(15, 23, 42, 0.32);
            display: flex; align-items: center; gap: 0.75rem;
            z-index: 95; cursor: pointer; opacity: 0;
            transition: transform 0.26s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.22s;
        }
        .aira-push-toast.show { transform: translate(-50%, 0); opacity: 1; }
        .aira-push-toast-ico {
            width: 2.15rem; height: 2.15rem; border-radius: 0.65rem; flex-shrink: 0;
            background: rgba(37, 99, 235, 0.28); color: #93c5fd;
            display: grid; place-items: center;
        }
        .aira-push-toast-body { flex: 1; min-width: 0; }
        .aira-push-toast-title {
            font-size: 0.88rem; font-weight: 700; color: #ffffff;
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .aira-push-toast-msg {
            font-size: 0.8rem; color: #cbd5e1; margin-top: 0.12rem;
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .aira-push-toast-cta {
            font-size: 0.76rem; font-weight: 700; color: #93c5fd; flex-shrink: 0;
        }

        /* 網址與 QR Code 分享彈窗 */
        .aira-qr-backdrop {
            position: fixed; inset: 0; z-index: 90;
            background: rgba(11, 18, 33, 0.62);
            backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);
            display: none; align-items: center; justify-content: center;
            padding: 1rem;
        }
        .aira-qr-backdrop.open { display: flex; }
        .aira-qr-dialog {
            width: 100%; max-width: 380px;
            background: #ffffff; color: #0f172a;
            border-radius: 1.1rem; padding: 1.15rem 1.15rem 1.2rem;
            box-shadow: 0 20px 45px rgba(15, 23, 42, 0.28);
            display: flex; flex-direction: column; gap: 0.85rem;
        }
        .aira-qr-head {
            display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
        }
        .aira-qr-title {
            display: flex; align-items: center; gap: 0.45rem;
            font-size: 1.04rem; font-weight: 800; color: #0f172a;
        }
        .aira-qr-close {
            width: 2rem; height: 2rem; border: none; border-radius: 999px;
            background: #f1f5f9; color: #475569; font-size: 1.2rem; line-height: 1;
            cursor: pointer; display: grid; place-items: center;
        }
        .aira-qr-tabs {
            display: grid; grid-template-columns: 1fr 1fr; gap: 0.35rem;
            background: #f1f5f9; padding: 0.25rem; border-radius: 0.65rem;
        }
        .aira-qr-tab {
            border: none; background: transparent; color: #475569;
            padding: 0.42rem 0.5rem; border-radius: 0.5rem;
            font-size: 0.84rem; font-weight: 700; cursor: pointer; font-family: inherit;
        }
        .aira-qr-tab.active {
            background: #ffffff; color: var(--aira-primary);
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.1);
        }
        .aira-qr-box {
            display: flex; align-items: center; justify-content: center;
            min-height: 224px; padding: 0.65rem;
            background: #ffffff; border: 1px solid #e2e8f0; border-radius: 0.85rem;
        }
        .aira-qr-box canvas, .aira-qr-box img {
            display: block; max-width: 212px; height: auto; border-radius: 0.35rem;
        }
        .aira-qr-loading { font-size: 0.84rem; color: #64748b; text-align: center; padding: 0 0.5rem; }
        .aira-qr-url {
            width: 100%; box-sizing: border-box;
            background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 0.6rem;
            padding: 0.6rem 0.72rem; font-size: 0.82rem; color: #0f172a;
            font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
            word-break: break-all; line-height: 1.4; user-select: all;
        }
        .aira-qr-actions { display: flex; gap: 0.55rem; }
        .aira-qr-act {
            flex: 1; border: none; border-radius: 0.65rem; padding: 0.65rem 0.85rem;
            font-size: 0.9rem; font-weight: 700; cursor: pointer; font-family: inherit;
        }
        .aira-qr-act.primary { background: var(--aira-primary); color: #ffffff; }
        .aira-qr-act.copied { background: #16a34a; color: #ffffff; }
        .aira-qr-act.secondary { background: #0f172a; color: #ffffff; }
        .aira-qr-hint {
            font-size: 0.78rem; color: #64748b; line-height: 1.45;
            background: #f8fafc; border-radius: 0.55rem; padding: 0.55rem 0.7rem;
        }
        .aira-qr-hint.warn { background: #fffbeb; color: #92400e; border: 1px solid #fde68a; }
    `;
    document.head.appendChild(style);
}

const appShell = document.querySelector('.app-shell');
const appRoot = document.getElementById('appRoot');
const drawer = document.getElementById('moduleDrawer');
const drawerTitle = document.getElementById('drawerTitle');
const moduleList = document.getElementById('moduleList');
const btnCloseDrawer = document.getElementById('btnCloseDrawer');

let sidebarEl = null;
let mobileNavEl = null;
let shareModalEl = null;
let toastEl = null;
let toastTimer = null;
let currentModuleId = 'home';
let currentCleanup = null;

// ===== 前景即時推播 Toast 橫幅 =====
function showForegroundPushToast({ title, body }) {
    if (!toastEl) {
        toastEl = document.createElement('div');
        toastEl.className = 'aira-push-toast';
        toastEl.addEventListener('click', () => {
            toastEl.classList.remove('show');
            navigateToModule(NOTIFICATIONS_MOD.id);
        });
        document.body.appendChild(toastEl);
    }
    toastEl.innerHTML = `
        <div class="aira-push-toast-ico">${bellSvg(18)}</div>
        <div class="aira-push-toast-body">
            <div class="aira-push-toast-title">${esc(title || '新通知訊息')}</div>
            <div class="aira-push-toast-msg">${esc(body || '')}</div>
        </div>
        <span class="aira-push-toast-cta">查看 ›</span>
    `;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        if (toastEl) toastEl.classList.remove('show');
    }, 4500);
}

// ===== 同步所有未讀徽章（手機鈴鐺 + PC 側邊欄 + OS App 圖示紅點）=====
async function refreshUnreadIndicators() {
    const count = await getUnreadNotificationCount();
    const label = count > 99 ? '99+' : String(count);

    const sbBadge = document.getElementById('airaSbNotifBadge');
    if (sbBadge) {
        sbBadge.textContent = label;
        sbBadge.classList.toggle('show', count > 0);
    }

    const bellBadge = document.getElementById('dashBellBadge');
    if (bellBadge) {
        bellBadge.textContent = label;
        bellBadge.classList.toggle('show', count > 0);
    }

    await syncAppBadgeWithUnread();
}

// ===== 將「推播通知與裝置綁定」專業入口卡片嵌入於「設定」頁 =====
function enhanceSettingsPushEntry(rootEl) {
    if (!rootEl || rootEl.querySelector('#airaSettingsPushEntry')) return;

    const permSupported = typeof Notification !== 'undefined';
    let pillClass = 'off';
    let pillText = '未啟用';
    if (!permSupported) {
        pillClass = 'warn';
        pillText = '需加入主畫面';
    } else if (Notification.permission === 'granted') {
        pillClass = 'ok';
        pillText = '已啟用推播';
    } else if (Notification.permission === 'denied') {
        pillClass = 'warn';
        pillText = '已封鎖';
    }

    const wrap = document.createElement('div');
    wrap.id = 'airaSettingsPushEntry';
    wrap.className = 'aira-set-push-wrap';
    wrap.innerHTML = `
        <button type="button" class="aira-set-push-card">
            <div class="aira-set-push-ico">${bellSvg(20)}</div>
            <div class="aira-set-push-body">
                <div class="aira-set-push-row">
                    <span class="aira-set-push-title">推播通知與裝置綁定</span>
                    <span class="aira-set-push-pill ${pillClass}">${pillText}</span>
                </div>
                <div class="aira-set-push-desc">管理鎖屏推播授權、本機帳號綁定與雲端推播測試</div>
            </div>
            <span class="aira-set-push-arrow">›</span>
        </button>
    `;
    wrap.querySelector('button').addEventListener('click', () => {
        navigateToModule(ACCOUNT_PUSH_SUBPAGE.id);
    });

    const preferredContainer = rootEl.querySelector('.dash-body, .settings-body, .form-wrap, main');
    if (preferredContainer) {
        preferredContainer.insertBefore(wrap, preferredContainer.firstChild);
        return;
    }

    wrap.classList.add('standalone');
    const header = rootEl.querySelector('header, .aira-topbar, .topbar');
    if (header && header.parentNode) {
        header.parentNode.insertBefore(wrap, header.nextSibling);
    } else {
        rootEl.insertBefore(wrap, rootEl.firstChild);
    }
}

// ===== 網址顯示、一鍵複製與 QR Code 彈窗 =====
function getShareUrls() {
    const host = location.hostname;
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '';
    const baseUrl = isLocal ? PUBLIC_PWA_URL : `${location.origin}${location.pathname}`;
    const hash = location.hash && location.hash !== '#home' ? location.hash : '';
    const currentUrl = hash ? `${baseUrl}${hash}` : baseUrl;
    return { isLocal, baseUrl, currentUrl, hasSubHash: Boolean(hash) };
}

async function copyTextToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
}

let qrLibPromise = null;
function loadQrLib() {
    if (!qrLibPromise) {
        qrLibPromise = import('https://cdn.jsdelivr.net/npm/qrcode@1.5.4/+esm')
            .then((mod) => mod.default || mod)
            .catch(() => null);
    }
    return qrLibPromise;
}

async function renderQrInto(boxEl, url) {
    boxEl.innerHTML = '<div class="aira-qr-loading">產生 QR Code 中...</div>';
    const QRCode = await loadQrLib();
    if (QRCode && typeof QRCode.toCanvas === 'function') {
        try {
            const canvas = document.createElement('canvas');
            await QRCode.toCanvas(canvas, url, {
                width: 212,
                margin: 2,
                color: { dark: '#0f172a', light: '#ffffff' }
            });
            boxEl.innerHTML = '';
            boxEl.appendChild(canvas);
            return;
        } catch { /* fallback to image API */ }
    }

    const img = document.createElement('img');
    img.alt = 'AIRA_PWA QR Code';
    img.width = 212;
    img.height = 212;
    img.src = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data=${encodeURIComponent(url)}`;
    img.onerror = () => {
        boxEl.innerHTML = '<div class="aira-qr-loading">目前處於離線狀態，無法產生圖片，請先直接複製下方網址。</div>';
    };
    boxEl.innerHTML = '';
    boxEl.appendChild(img);
}

function ensureShareModal() {
    if (shareModalEl) return shareModalEl;

    shareModalEl = document.createElement('div');
    shareModalEl.id = 'airaShareModal';
    shareModalEl.className = 'aira-qr-backdrop';
    shareModalEl.innerHTML = `
        <div class="aira-qr-dialog" role="dialog" aria-modal="true" aria-label="網址與 QR Code">
            <div class="aira-qr-head">
                <div class="aira-qr-title">${qrSvg(19)}<span>網址與 QR Code</span></div>
                <button type="button" class="aira-qr-close" id="airaQrCloseBtn" aria-label="關閉">×</button>
            </div>
            <div class="aira-qr-tabs" id="airaQrTabs">
                <button type="button" class="aira-qr-tab active" data-qr-mode="home">App 首頁網址</button>
                <button type="button" class="aira-qr-tab" data-qr-mode="current">目前頁面連結</button>
            </div>
            <div class="aira-qr-box" id="airaQrBox"></div>
            <div class="aira-qr-url" id="airaQrUrl" title="點選可全選網址"></div>
            <div class="aira-qr-actions">
                <button type="button" class="aira-qr-act primary" id="airaQrCopyBtn">一鍵複製網址</button>
                ${typeof navigator.share === 'function' ? '<button type="button" class="aira-qr-act secondary" id="airaQrNativeShare">系統分享</button>' : ''}
            </div>
            <div class="aira-qr-hint" id="airaQrHint"></div>
        </div>
    `;
    document.body.appendChild(shareModalEl);

    const close = () => shareModalEl.classList.remove('open');
    shareModalEl.querySelector('#airaQrCloseBtn').addEventListener('click', close);
    shareModalEl.addEventListener('click', (e) => {
        if (e.target === shareModalEl) close();
    });
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && shareModalEl.classList.contains('open')) close();
    });

    return shareModalEl;
}

function openShareModal() {
    const modal = ensureShareModal();
    const { isLocal, baseUrl, currentUrl, hasSubHash } = getShareUrls();
    const st = getSettings();

    const tabsEl = modal.querySelector('#airaQrTabs');
    const boxEl = modal.querySelector('#airaQrBox');
    const urlEl = modal.querySelector('#airaQrUrl');
    const copyBtn = modal.querySelector('#airaQrCopyBtn');
    const nativeBtn = modal.querySelector('#airaQrNativeShare');
    const hintEl = modal.querySelector('#airaQrHint');

    let activeUrl = hasSubHash ? currentUrl : baseUrl;
    let activeMode = hasSubHash ? 'current' : 'home';

    tabsEl.style.display = hasSubHash ? 'grid' : 'none';

    if (isLocal) {
        hintEl.className = 'aira-qr-hint warn';
        hintEl.textContent = '目前為本機開發預覽，已自動切換為正式雲端網址，方便手機直接掃碼開啟。';
    } else {
        hintEl.className = 'aira-qr-hint';
        hintEl.textContent = '手機掃碼開啟後，點 Safari「分享 → 加入主畫面」即可安裝到桌面並接收鎖屏推播。';
    }

    const applyMode = (mode) => {
        activeMode = mode;
        activeUrl = mode === 'current' ? currentUrl : baseUrl;
        urlEl.textContent = activeUrl;
        tabsEl.querySelectorAll('.aira-qr-tab').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.qrMode === activeMode);
        });
        copyBtn.classList.remove('copied');
        copyBtn.textContent = '一鍵複製網址';
        renderQrInto(boxEl, activeUrl);
    };

    tabsEl.querySelectorAll('.aira-qr-tab').forEach((btn) => {
        btn.onclick = () => applyMode(btn.dataset.qrMode);
    });

    copyBtn.onclick = async () => {
        try {
            await copyTextToClipboard(activeUrl);
            copyBtn.classList.add('copied');
            copyBtn.textContent = '已複製網址 ✓';
            setTimeout(() => {
                copyBtn.classList.remove('copied');
                copyBtn.textContent = '一鍵複製網址';
            }, 2000);
        } catch {
            alert('複製失敗，請長按上方網址手動複製。');
        }
    };

    if (nativeBtn) {
        nativeBtn.onclick = () => {
            navigator.share({
                title: st.appName || 'AIRA_PWA',
                text: `開啟 ${st.appName || 'AIRA_PWA'}`,
                url: activeUrl
            }).catch(() => { });
        };
    }

    modal.classList.add('open');
    applyMode(activeMode);
}

function ensureShellDOM() {
    if (sidebarEl) return;

    sidebarEl = document.createElement('aside');
    sidebarEl.id = 'airaSidebar';
    sidebarEl.className = 'aira-sidebar';

    const workspace = document.createElement('div');
    workspace.className = 'aira-workspace';
    appShell.insertBefore(sidebarEl, appRoot);
    workspace.appendChild(appRoot);
    appShell.appendChild(workspace);

    mobileNavEl = document.createElement('nav');
    mobileNavEl.id = 'airaMobileNav';
    mobileNavEl.className = 'aira-mobile-nav';
    document.body.appendChild(mobileNavEl);
}

function getSystemModsForShell() {
    const base = MODULES.filter((m) => m.category === 'system');
    return base.some((m) => m.id === NOTIFICATIONS_MOD.id) ? base : [NOTIFICATIONS_MOD, ...base];
}

function renderShellChrome() {
    ensureShellDOM();
    const st = getSettings();
    const featureMods = getEnabledFeatureModules();
    const systemMods = getSystemModsForShell();
    // 進入「推播通知與裝置綁定」子頁時，側邊欄高亮父層「設定」
    const activeNavId = currentModuleId === ACCOUNT_PUSH_SUBPAGE.id ? 'settings' : currentModuleId;

    sidebarEl.innerHTML = `
        <div class="aira-sb-brand">
            <img class="aira-sb-logo" data-app-icon src="${esc(getIconUrl())}" alt="logo" />
            <div class="aira-sb-brand-text">
                <div class="aira-sb-name" data-app-name>${esc(st.appName)}</div>
                <div class="aira-sb-tag">Personal Workspace</div>
            </div>
            <button type="button" class="aira-sb-qr-btn" id="airaSbShareQr" title="網址與 QR Code" aria-label="網址與 QR Code">
                ${qrSvg(16)}
            </button>
        </div>

        <div class="aira-sb-sec">
            <div class="aira-sb-label">${esc(t('nav.workspace', '工作區'))}</div>
            <button type="button" class="aira-sb-item${activeNavId === 'home' ? ' active' : ''}" data-nav="home">
                ${iconSvg('home', 18)}
                <span>${esc(t('nav.home', '總覽'))}</span>
            </button>
            ${featureMods.map((m) => `
                <button type="button" class="aira-sb-item${activeNavId === m.id ? ' active' : ''}" data-nav="${esc(m.id)}">
                    ${renderModIcon(m, 18)}
                    <span>${esc(getModuleName(m.id, m.name))}</span>
                </button>
            `).join('')}
        </div>

        <div class="aira-sb-spacer"></div>

        <div class="aira-sb-footer">
            <div class="aira-sb-label">${esc(t('nav.system', '系統'))}</div>
            ${systemMods.map((m) => `
                <button type="button" class="aira-sb-item${activeNavId === m.id ? ' active' : ''}" data-nav="${esc(m.id)}">
                    ${renderModIcon(m, 18)}
                    <span>${esc(getModuleName(m.id, m.name))}</span>
                    ${m.id === NOTIFICATIONS_MOD.id ? '<span class="aira-sb-badge" id="airaSbNotifBadge"></span>' : ''}
                </button>
            `).join('')}
        </div>
    `;

    sidebarEl.querySelectorAll('[data-nav]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.nav;
            if (target === 'home') goHome();
            else navigateToModule(target);
        });
    });

    const sbQrBtn = sidebarEl.querySelector('#airaSbShareQr');
    if (sbQrBtn) sbQrBtn.addEventListener('click', openShareModal);

    const mobileItems = [
        { id: 'home', iconKey: 'home', label: t('nav.home', '總覽') },
        ...featureMods.slice(0, 2).map((m) => ({
            id: m.id,
            iconKey: m.iconKey,
            label: getModuleName(m.id, m.name)
        })),
        { id: 'module-manager', iconKey: 'grid', label: getModuleName('module-manager', '模組') },
        { id: 'settings', iconKey: 'sliders', label: getModuleName('settings', '設定') }
    ];

    mobileNavEl.innerHTML = mobileItems.map((it) => `
        <button type="button" class="aira-mnav-btn${activeNavId === it.id ? ' active' : ''}" data-nav="${esc(it.id)}">
            ${iconSvg(it.iconKey, 20)}
            <span>${esc(it.label)}</span>
        </button>
    `).join('');

    mobileNavEl.querySelectorAll('[data-nav]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.nav;
            if (target === 'home') goHome();
            else navigateToModule(target);
        });
    });

    document.body.classList.toggle('has-shell-nav', SHELL_NAV_VIEWS.has(currentModuleId));
    refreshUnreadIndicators();
}

function openDrawer() {
    renderModuleList();
    drawer.classList.add('open');
}

function closeDrawer() {
    drawer.classList.remove('open');
}

function cleanupCurrent() {
    if (typeof currentCleanup === 'function') {
        try { currentCleanup(); } catch { /* ignore */ }
        currentCleanup = null;
    }
}

function renderModuleList() {
    if (drawerTitle) {
        drawerTitle.textContent = t('drawer.title', '切換 {appName} 功能模組', {
            appName: getSettings().appName
        });
    }
    moduleList.innerHTML = '';

    const items = [
        { id: 'home', iconKey: 'home', name: t('nav.home', '總覽'), desc: t('nav.homeDesc', '返回儀表板首頁') },
        ...getEnabledFeatureModules().map((m) => ({
            id: m.id,
            iconKey: m.iconKey,
            name: getModuleName(m.id, m.name),
            desc: t(`moduleDesc.${m.id}`, m.desc || '')
        })),
        ...getSystemModsForShell().map((m) => ({
            id: m.id,
            iconKey: m.iconKey,
            name: getModuleName(m.id, m.name),
            desc: t(`moduleDesc.${m.id}`, m.desc || '')
        }))
    ];

    items.forEach((it) => {
        const card = document.createElement('div');
        card.className = `mod-card${it.id === currentModuleId ? ' active' : ''}`;
        card.innerHTML = `
            <div class="mod-ico">${renderModIcon(it, 18)}</div>
            <div>
                <div class="mod-name">${esc(it.name)}</div>
                <div class="mod-desc">${esc(it.desc)}</div>
            </div>
        `;
        card.addEventListener('click', () => {
            closeDrawer();
            if (it.id === 'home') goHome();
            else navigateToModule(it.id);
        });
        moduleList.appendChild(card);
    });

    const qrCard = document.createElement('div');
    qrCard.className = 'mod-card';
    qrCard.innerHTML = `
        <div class="mod-ico">${qrSvg(18)}</div>
        <div>
            <div class="mod-name">網址與 QR Code</div>
            <div class="mod-desc">查看連結、一鍵複製或給手機掃碼開啟</div>
        </div>
    `;
    qrCard.addEventListener('click', () => {
        closeDrawer();
        openShareModal();
    });
    moduleList.appendChild(qrCard);
}

async function renderHome() {
    cleanupCurrent();
    currentModuleId = 'home';
    renderShellChrome();

    const st = getSettings();
    const homeCards = getEnabledFeatureModules();
    const stats = await readDashboardStats();
    if (currentModuleId !== 'home') return;

    const kpiCards = [];
    if (isModuleEnabled('invoice-log')) {
        kpiCards.push(`
            <button type="button" class="dash-kpi" data-open-mod="invoice-log">
                <div class="dash-kpi-head">
                    <span>${esc(t('dash.kpiInvoice', '本月發票'))}</span>
                    ${iconSvg('receipt', 16)}
                </div>
                <div class="dash-kpi-val">$${stats.invoiceMonthAmount.toLocaleString()}</div>
                <div class="dash-kpi-sub">${esc(t('dash.kpiInvoiceSub', '本月 {m} 張 · 累計 {all} 張', { m: stats.invoiceMonthCount, all: stats.invoiceTotal }))}</div>
            </button>
        `);
    }
    if (isModuleEnabled('travel-log')) {
        kpiCards.push(`
            <button type="button" class="dash-kpi" data-open-mod="travel-log">
                <div class="dash-kpi-head">
                    <span>${esc(t('dash.kpiTravel', '出旅足跡'))}</span>
                    ${iconSvg('map', 16)}
                </div>
                <div class="dash-kpi-val">${stats.travelTotal}</div>
                <div class="dash-kpi-sub">${esc(stats.travelLatest || t('dash.kpiTravelSub', '本月 {m} 筆紀錄', { m: stats.travelMonth }))}</div>
            </button>
        `);
    }

    appRoot.innerHTML = `
        <section class="dash-page">
            <header class="dash-hero">
                <div class="dash-hero-top">
                    <div class="dash-brand-row">
                        <img class="dash-brand-img" data-app-icon src="${esc(getIconUrl())}" alt="logo" />
                        <div>
                            <div class="dash-title" data-app-name>${esc(st.appName)}</div>
                            <div class="dash-date">${esc(formatToday())}</div>
                        </div>
                    </div>
                    <div class="dash-hero-actions">
                        ${stats.storageText ? `<span class="dash-storage-pill">${esc(t('dash.localStorage', '本機空間'))} ${esc(stats.storageText)}</span>` : ''}
                        <button type="button" class="dash-ico-btn" id="dashShareQrBtn" title="網址與 QR Code" aria-label="網址與 QR Code">
                            ${qrSvg(18)}
                        </button>
                        <button type="button" class="dash-ico-btn" id="dashNotifBtn" title="通知訊息" aria-label="通知訊息">
                            ${bellSvg(18)}
                            <span class="dash-bell-badge" id="dashBellBadge"></span>
                        </button>
                    </div>
                </div>
            </header>

            <div class="dash-body">
                ${kpiCards.length ? `<div class="dash-kpi-grid">${kpiCards.join('')}</div>` : ''}

                <div class="dash-sec-head">
                    <span class="dash-sec-title">${esc(t('dash.modulesTitle', '已啟用模組'))}</span>
                    <button type="button" class="dash-sec-link" id="dashManageMods">${esc(t('dash.manageMods', '管理模組'))}</button>
                </div>

                ${homeCards.length ? `
                    <div class="dash-mod-grid">
                        ${homeCards.map((m) => `
                            <button type="button" class="dash-mod-card" data-open-mod="${esc(m.id)}">
                                <div class="dash-mod-ico">${renderModIcon(m, 22)}</div>
                                <div class="dash-mod-body">
                                    <div class="dash-mod-name">${esc(getModuleName(m.id, m.name))}</div>
                                    <div class="dash-mod-desc">${esc(t(`moduleDesc.${m.id}`, m.desc || ''))}</div>
                                </div>
                                <span class="dash-mod-arrow">${iconSvg('arrowUpRight', 18)}</span>
                            </button>
                        `).join('')}
                    </div>
                ` : `
                    <div class="dash-empty">
                        <div style="color:#64748b;">${iconSvg('grid', 32)}</div>
                        <div style="font-weight:700;color:#0f172a;">${esc(t('dash.emptyTitle', '目前尚未啟用任何功能模組'))}</div>
                        <div style="font-size:0.85rem;color:#64748b;">${esc(t('dash.emptySub', '可隨時前往模組管理開啟需要的個人工具。'))}</div>
                        <button type="button" class="dash-empty-btn" id="dashEmptyBtn">${esc(t('dash.goManage', '前往模組管理'))}</button>
                    </div>
                `}
            </div>
        </section>
    `;

    appRoot.querySelectorAll('[data-open-mod]').forEach((el) => {
        el.addEventListener('click', () => navigateToModule(el.dataset.openMod));
    });
    const shareQrBtn = appRoot.querySelector('#dashShareQrBtn');
    if (shareQrBtn) shareQrBtn.addEventListener('click', openShareModal);
    const notifBtn = appRoot.querySelector('#dashNotifBtn');
    if (notifBtn) notifBtn.addEventListener('click', () => navigateToModule(NOTIFICATIONS_MOD.id));
    const manageBtn = appRoot.querySelector('#dashManageMods');
    if (manageBtn) manageBtn.addEventListener('click', () => navigateToModule('module-manager'));
    const emptyBtn = appRoot.querySelector('#dashEmptyBtn');
    if (emptyBtn) emptyBtn.addEventListener('click', () => navigateToModule('module-manager'));

    refreshUnreadIndicators();
}

async function loadModule(modId) {
    let target = MODULES.find((m) => m.id === modId);
    if (!target && modId === NOTIFICATIONS_MOD.id) target = NOTIFICATIONS_MOD;
    if (!target && modId === ACCOUNT_PUSH_SUBPAGE.id) target = ACCOUNT_PUSH_SUBPAGE;

    const isBuiltinSystem =
        target && (target.id === NOTIFICATIONS_MOD.id || target.id === ACCOUNT_PUSH_SUBPAGE.id);
    if (!target || (!isBuiltinSystem && !isModuleEnabled(target))) {
        goHome();
        return;
    }

    cleanupCurrent();
    currentModuleId = target.id;
    renderShellChrome();
    appRoot.innerHTML = '';

    try {
        let mountFn = STATIC_MOUNTS[target.id];
        if (!mountFn && target.entry) {
            const mod = await import(target.entry);
            mountFn = mod.mount;
        }
        if (typeof mountFn !== 'function') throw new Error('Missing mount() export');

        const maybeCleanup = await mountFn(appRoot, {
            openModuleSwitcher: openDrawer,
            goHome: target.id === ACCOUNT_PUSH_SUBPAGE.id ? () => navigateToModule('settings') : goHome,
            navigateTo: navigateToModule
        });

        if (target.id === 'settings') {
            enhanceSettingsPushEntry(appRoot);
        }

        const extraCleanup = target.id === 'travel-log'
            ? enhanceTravelLogUI(appRoot, { goHome })
            : null;

        currentCleanup = () => {
            if (typeof maybeCleanup === 'function') maybeCleanup();
            if (typeof extraCleanup === 'function') extraCleanup();
        };
    } catch (err) {
        console.error('Module load error:', err);
        appRoot.innerHTML = `
            <section class="dash-page">
                <header class="aira-topbar">
                    <div class="aira-topbar-title">${esc(target.id)}</div>
                </header>
                <div class="dash-body" style="margin-top:1.5rem;">
                    <div class="dash-empty">
                        <div style="color:#dc2626;">${iconSvg('alert', 32)}</div>
                        <div style="font-weight:700;color:#0f172a;">${esc(t('err.loadMod', '無法載入模組'))}：${esc(target.id)}</div>
                        <button type="button" class="dash-empty-btn" id="errBackHome">${esc(t('nav.home', '總覽'))}</button>
                    </div>
                </div>
            </section>
        `;
        const btn = appRoot.querySelector('#errBackHome');
        if (btn) btn.addEventListener('click', goHome);
    }
}

function goHome() {
    if (location.hash && location.hash !== '#home') {
        location.hash = '#home';
    } else {
        renderHome();
    }
}

function navigateToModule(modId) {
    if (location.hash !== `#${modId}`) {
        location.hash = `#${modId}`;
    } else {
        loadModule(modId);
    }
}

function syncFromHash() {
    const raw = (location.hash || '').replace(/^#/, '').trim();
    if (!raw || raw === 'home') {
        renderHome();
    } else {
        loadModule(raw);
    }
}

btnCloseDrawer.addEventListener('click', closeDrawer);
drawer.addEventListener('click', (e) => {
    if (e.target === drawer) closeDrawer();
});
window.addEventListener('hashchange', syncFromHash);
window.addEventListener('app:settings-changed', () => {
    renderShellChrome();
    renderModuleList();
    if (currentModuleId === 'home') renderHome();
});
window.addEventListener('aira:notifications-changed', refreshUnreadIndicators);

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => { });
        refreshUnreadIndicators();
    });
    navigator.serviceWorker.addEventListener('message', (e) => {
        if (!e.data) return;
        if (e.data.type === 'AIRA_PUSH_RECEIVED') {
            refreshUnreadIndicators();
            window.dispatchEvent(new CustomEvent('aira:notifications-changed'));
            if (document.visibilityState === 'visible' && currentModuleId !== NOTIFICATIONS_MOD.id) {
                showForegroundPushToast(e.data);
            }
        } else if (e.data.type === 'AIRA_NOTIF_UPDATED') {
            refreshUnreadIndicators();
            window.dispatchEvent(new CustomEvent('aira:notifications-changed'));
        }
    });
}

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
        refreshUnreadIndicators();
        window.dispatchEvent(new CustomEvent('aira:notifications-changed'));
    }
});
window.addEventListener('focus', refreshUnreadIndicators);

injectShellStyles();
applySettings();
syncFromHash();