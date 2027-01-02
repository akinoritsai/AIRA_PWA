// core/router.js - 商業級響應式外殼（護眼企業綠＋懸浮膠囊底欄突出中鈕＋全畫面動態天氣背景與冷暖互動＋新版本提示）
import { MODULES } from './config.js';
import {
    applySettings,
    getModuleName,
    getSettings,
    getIconUrl,
    isModuleEnabled,
    getEnabledFeatureModules
} from './settings/settings.js';
import { t } from './i18n.js';
import { iconSvg } from './icons.js';
import { mount as mountTravelLog } from '../modules/travel-log/index.js';
import { mount as mountInvoiceLog } from '../modules/invoice-log/index.js';
import { mount as mountModuleManager } from '../modules/module-manager/index.js';
import { mount as mountSettings } from '../modules/settings/index.js';
import { mount as mountAccountPush } from '../modules/account-push/index.js';
import {
    mount as mountNotifications,
    getUnreadNotificationCount,
    syncAppBadgeWithUnread
} from '../modules/notifications/index.js';
import { mount as mountFaceRecognition } from '../modules/face-recognition/index.js';

const STATIC_MOUNTS = {
    'travel-log': mountTravelLog,
    'invoice-log': mountInvoiceLog,
    'face-recognition': mountFaceRecognition,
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

function scanFaceSvg(size = 22) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="10" r="3"/><path d="M8 17a4 4 0 0 1 8 0"/></svg>`;
}

function shieldCheckSvg(size = 20) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`;
}

function chevronRightSvg(size = 18) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`;
}

function renderModIcon(mod, size = 18) {
    return mod.id === NOTIFICATIONS_MOD.id ? bellSvg(size) : iconSvg(mod.iconKey, size);
}

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function getGreetingText() {
    const h = new Date().getHours();
    if (h < 11) return '早安';
    if (h < 18) return '午安';
    return '晚安';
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
            --aira-sidebar-w: 252px;
            --aira-navy-950: #1b2430;
            --aira-navy-900: #25303f;
            --aira-navy-800: #2f3d4e;
            --aira-primary: #1f5c4e;
            --aira-primary-hover: #17493d;
            --aira-primary-soft: #e8f3ef;
            --aira-primary-border: #c5e2d8;
            --aira-surface: #f4f7f6;
            --aira-border: #e5ebe8;
            --aira-text: #111827;
            --aira-muted: #64748b;
        }

        html, body {
            background: var(--aira-navy-950);
            margin: 0;
        }
        body { display: block; color: var(--aira-text); }

        .app-shell {
            width: 100% !important;
            max-width: 100% !important;
            min-height: 100dvh;
            background: var(--aira-surface);
            box-shadow: none !important;
            display: flex;
            flex-direction: column;
        }

        /* 手機端預設隱藏側邊欄 */
        .aira-sidebar { display: none; }
        .aira-workspace {
            flex: 1;
            min-width: 0;
            min-height: 100dvh;
            display: flex;
            flex-direction: column;
            background: var(--aira-surface);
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
            border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        }
        .aira-topbar-title { font-size: 1.08rem; font-weight: 700; letter-spacing: 0.02em; }
        .aira-topbar-sub { font-size: 0.8rem; color: #cbd5e1; white-space: nowrap; }
        .aira-back-btn {
            border: none; background: rgba(255, 255, 255, 0.14); color: #ffffff;
            border-radius: 999px; padding: 0.35rem 0.75rem 0.35rem 0.5rem;
            font-size: 0.86rem; font-weight: 600; cursor: pointer;
            display: inline-flex; align-items: center; gap: 0.25rem;
            font-family: inherit; white-space: nowrap;
        }

        /* 懸浮膠囊手機底部導覽列（含悠遊付風格中間突出主按鈕） */
        .aira-mobile-nav {
            display: none;
            position: fixed;
            left: 0.75rem;
            right: 0.75rem;
            bottom: calc(0.65rem + env(safe-area-inset-bottom));
            background: rgba(255, 255, 255, 0.96);
            backdrop-filter: blur(14px);
            -webkit-backdrop-filter: blur(14px);
            border: 1px solid rgba(229, 235, 232, 0.95);
            border-radius: 1.75rem;
            padding: 0.35rem 0.35rem;
            box-shadow: 0 10px 28px rgba(15, 23, 42, 0.14);
            z-index: 40;
            grid-template-columns: repeat(5, 1fr);
            align-items: center;
        }
        body.has-shell-nav .aira-mobile-nav { display: grid; }

        .aira-mnav-btn {
            border: none;
            background: transparent;
            color: #64748b;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 0.18rem;
            font-size: 0.74rem;
            font-weight: 700;
            cursor: pointer;
            padding: 0.36rem 0.15rem;
            border-radius: 1.25rem;
            font-family: inherit;
            transition: background 0.16s, color 0.16s;
        }
        .aira-mnav-btn.active {
            background: var(--aira-primary-soft);
            color: var(--aira-primary);
        }

        /* 中間突出主操作按鈕（刷卡簽到） */
        .aira-mnav-center-wrap {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            position: relative;
        }
        .aira-mnav-fab {
            width: 3.35rem;
            height: 3.35rem;
            margin-top: -1.35rem;
            border-radius: 1.05rem;
            border: 3px solid #ffffff;
            background: linear-gradient(145deg, #277261 0%, var(--aira-primary) 100%);
            color: #ffffff;
            display: grid;
            place-items: center;
            cursor: pointer;
            box-shadow: 0 8px 18px rgba(31, 92, 78, 0.34);
            transition: transform 0.14s, box-shadow 0.14s;
        }
        .aira-mnav-fab:active {
            transform: scale(0.95);
            box-shadow: 0 4px 10px rgba(31, 92, 78, 0.28);
        }
        .aira-mnav-fab-label {
            margin-top: 0.16rem;
            font-size: 0.72rem;
            font-weight: 800;
            color: var(--aira-primary);
        }

        /* 電腦／平板寬螢幕：固定左側明亮商務白側邊欄 */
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
            width: 2.35rem; height: 2.35rem; border-radius: 0.65rem;
            object-fit: cover; border: 1px solid var(--aira-border); flex-shrink: 0;
            box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06);
        }
        .aira-sb-brand-text { flex: 1; min-width: 0; }
        .aira-sb-name {
            font-size: 1rem; font-weight: 800; color: #0f172a; letter-spacing: 0.02em;
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .aira-sb-tag { font-size: 0.72rem; color: #64748b; }
        .aira-sb-qr-btn {
            width: 2rem; height: 2rem; flex-shrink: 0;
            border-radius: 0.55rem;
            border: 1px solid var(--aira-border);
            background: #f8fafc;
            color: #475569;
            display: grid; place-items: center;
            cursor: pointer; transition: background 0.14s, color 0.14s, border-color 0.14s;
        }
        .aira-sb-qr-btn:hover {
            background: var(--aira-primary-soft);
            border-color: var(--aira-primary-border);
            color: var(--aira-primary);
        }
        .aira-sb-sec { display: flex; flex-direction: column; gap: 0.25rem; }
        .aira-sb-label {
            font-size: 0.72rem; font-weight: 700; color: #94a3b8;
            text-transform: uppercase; letter-spacing: 0.06em; padding: 0 0.65rem 0.25rem;
        }
        .aira-sb-item {
            width: 100%; border: none; background: transparent; color: #475569;
            border-radius: 0.65rem; padding: 0.65rem 0.75rem;
            display: flex; align-items: center; gap: 0.7rem;
            font-size: 0.94rem; font-weight: 600; cursor: pointer;
            font-family: inherit; text-align: left; transition: background 0.14s, color 0.14s;
        }
        .aira-sb-item:hover { background: #f4f7f6; color: #0f172a; }
        .aira-sb-item.active {
            background: var(--aira-primary-soft);
            color: var(--aira-primary);
            box-shadow: inset 3px 0 0 var(--aira-primary);
        }
        .aira-sb-badge {
            margin-left: auto;
            min-width: 1.25rem; height: 1.25rem; padding: 0 0.36rem;
            border-radius: 999px; background: #dc2626; color: #ffffff;
            font-size: 0.72rem; font-weight: 800;
            display: none; align-items: center; justify-content: center;
        }
        .aira-sb-badge.show { display: inline-flex; }
        .aira-sb-spacer { flex: 1; }
        .aira-sb-footer {
            border-top: 1px solid #f1f5f9;
            padding-top: 0.85rem; display: flex; flex-direction: column; gap: 0.25rem;
        }

        /* ===== 商業級首頁儀表板與全畫面動態天氣背景 ===== */
        .dash-page {
            display: flex;
            flex-direction: column;
            min-height: 100dvh;
            background: var(--aira-surface);
            transition: background 0.6s ease;
        }
        .dash-page[data-wx-theme="sunny"]  { background: linear-gradient(180deg, #fde68a 0%, #fef3c7 34%, #f8fafc 100%); }
        .dash-page[data-wx-theme="clear"]  { background: linear-gradient(180deg, #bae6fd 0%, #e0f2fe 34%, #f4f7f6 100%); }
        .dash-page[data-wx-theme="cloudy"] { background: linear-gradient(180deg, #cbd5e1 0%, #e2e8f0 36%, #f4f7f6 100%); }
        .dash-page[data-wx-theme="rain"]   { background: linear-gradient(180deg, #94a3b8 0%, #cbd5e1 38%, #e2e8f0 100%); }
        .dash-page[data-wx-theme="cold"]   { background: linear-gradient(180deg, #bfdbfe 0%, #dbeafe 36%, #f1f5f9 100%); }
        .dash-page[data-wx-theme="night"]  { background: linear-gradient(180deg, #1e293b 0%, #334155 48%, #475569 100%); }

        /* 夜晚模式提亮背景上的文字，維持高對比護眼 */
        .dash-page[data-wx-theme="night"] .dash-greet-title,
        .dash-page[data-wx-theme="night"] .dash-sec-title {
            color: #f8fafc;
        }
        .dash-page[data-wx-theme="night"] .dash-greet-sub {
            color: #cbd5e1;
        }
        .dash-page[data-wx-theme="night"] .dash-sec-link {
            color: #6ee7b7;
        }

        /* 今日全天天氣毛玻璃卡片 */
        .aira-wx-card {
            padding: 0.9rem 1rem;
            border-radius: 1.15rem;
            background: rgba(255, 255, 255, 0.78);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            border: 1px solid rgba(255, 255, 255, 0.65);
            box-shadow: 0 4px 16px rgba(15, 23, 42, 0.06);
            color: #0f172a;
        }
        .dash-page[data-wx-theme="night"] .aira-wx-card {
            background: rgba(15, 23, 42, 0.56);
            border-color: rgba(255, 255, 255, 0.14);
            color: #f8fafc;
        }
        .aira-wx-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.6rem;
        }
        .aira-wx-now {
            display: flex;
            align-items: center;
            gap: 0.6rem;
        }
        .aira-wx-ico { font-size: 2.15rem; line-height: 1; }
        .aira-wx-temp { font-size: 1.75rem; font-weight: 800; letter-spacing: -0.02em; line-height: 1.1; }
        .aira-wx-meta { font-size: 0.82rem; opacity: 0.84; margin-top: 0.18rem; font-weight: 600; }
        .aira-wx-loc {
            font-size: 0.78rem;
            font-weight: 700;
            opacity: 0.82;
            text-align: right;
            cursor: pointer;
            padding: 0.25rem 0.35rem;
            border-radius: 0.5rem;
        }
        .aira-wx-loc:active { opacity: 0.55; }
        .aira-wx-hours {
            margin-top: 0.75rem;
            padding-top: 0.65rem;
            border-top: 1px solid rgba(148, 163, 184, 0.28);
            display: flex;
            gap: 0.4rem;
            overflow-x: auto;
            -webkit-overflow-scrolling: touch;
            scrollbar-width: none;
        }
        .aira-wx-hours::-webkit-scrollbar { display: none; }
        .aira-wx-hr {
            flex: 0 0 auto;
            min-width: 3.45rem;
            padding: 0.42rem 0.35rem;
            border-radius: 0.7rem;
            text-align: center;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 0.18rem;
            font-size: 0.75rem;
            font-weight: 600;
        }
        .aira-wx-hr.now {
            background: rgba(31, 92, 78, 0.16);
            color: #134e4a;
            font-weight: 800;
        }
        .dash-page[data-wx-theme="night"] .aira-wx-hr.now {
            background: rgba(255, 255, 255, 0.18);
            color: #ffffff;
        }
        .aira-wx-hr-ico { font-size: 1.2rem; line-height: 1.1; }
        .aira-wx-hr-t { font-size: 0.86rem; font-weight: 800; }
        .aira-wx-hr-rain { font-size: 0.7rem; color: #2563eb; font-weight: 700; min-height: 0.95rem; }
        .dash-page[data-wx-theme="night"] .aira-wx-hr-rain { color: #7dd3fc; }

        /* 冷生火 / 熱冰水 互動小氛圍條 */
        .aira-wx-comfort {
            margin-top: 0.65rem;
            padding: 0.52rem 0.78rem;
            border-radius: 0.75rem;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.55rem;
            font-size: 0.84rem;
            font-weight: 700;
            cursor: pointer;
            user-select: none;
            transition: transform 0.14s;
        }
        .aira-wx-comfort:active { transform: scale(0.98); }
        .aira-wx-comfort.fire {
            background: linear-gradient(90deg, rgba(251, 146, 60, 0.22) 0%, rgba(239, 68, 68, 0.14) 100%);
            border: 1px solid rgba(249, 115, 22, 0.35);
            color: #9a3412;
        }
        .dash-page[data-wx-theme="night"] .aira-wx-comfort.fire {
            background: linear-gradient(90deg, rgba(251, 146, 60, 0.28) 0%, rgba(239, 68, 68, 0.2) 100%);
            color: #fed7aa;
        }
        .aira-wx-comfort.ice {
            background: linear-gradient(90deg, rgba(56, 189, 248, 0.22) 0%, rgba(14, 165, 233, 0.12) 100%);
            border: 1px solid rgba(14, 165, 233, 0.35);
            color: #075985;
        }
        .dash-page[data-wx-theme="night"] .aira-wx-comfort.ice {
            background: linear-gradient(90deg, rgba(56, 189, 248, 0.26) 0%, rgba(14, 165, 233, 0.18) 100%);
            color: #bae6fd;
        }
        .aira-wx-comfort.mild {
            background: rgba(31, 92, 78, 0.1);
            border: 1px solid rgba(31, 92, 78, 0.2);
            color: #1f5c4e;
        }
        .dash-page[data-wx-theme="night"] .aira-wx-comfort.mild {
            background: rgba(110, 231, 183, 0.14);
            color: #a7f3d0;
        }
        .aira-wx-comfort-left { display: flex; align-items: center; gap: 0.48rem; }
        .aira-wx-comfort-ico { font-size: 1.35rem; line-height: 1; display: inline-block; }
        .aira-wx-comfort.fire .aira-wx-comfort-ico { animation: airaFireFlicker 1.1s ease-in-out infinite alternate; }
        .aira-wx-comfort.ice .aira-wx-comfort-ico  { animation: airaIceBob 2s ease-in-out infinite; }
        .aira-wx-comfort-act { font-size: 0.74rem; opacity: 0.8; white-space: nowrap; }

        @keyframes airaFireFlicker {
            0%   { transform: scale(1) rotate(-3deg); filter: drop-shadow(0 0 4px rgba(249, 115, 22, 0.75)); }
            100% { transform: scale(1.16) rotate(3deg); filter: drop-shadow(0 0 10px rgba(239, 68, 68, 0.9)); }
        }
        @keyframes airaIceBob {
            0%, 100% { transform: translateY(0); filter: drop-shadow(0 0 4px rgba(56, 189, 248, 0.55)); }
            50%      { transform: translateY(-3px); filter: drop-shadow(0 0 8px rgba(14, 165, 233, 0.8)); }
        }

        .dash-hero {
            background: linear-gradient(180deg, var(--aira-navy-950) 0%, var(--aira-navy-900) 100%);
            color: #ffffff;
            padding: calc(0.85rem + env(safe-area-inset-top)) 1.1rem 1rem;
            position: sticky;
            top: 0;
            z-index: 20;
        }
        .dash-hero-top {
            max-width: 960px; margin: 0 auto;
            display: flex; align-items: center; justify-content: space-between; gap: 0.65rem;
        }
        .dash-brand-row { display: flex; align-items: center; gap: 0.7rem; min-width: 0; }
        .dash-brand-img {
            width: 2.35rem; height: 2.35rem; border-radius: 0.65rem; object-fit: cover;
            border: 1px solid rgba(255, 255, 255, 0.22); flex-shrink: 0;
            background: #ffffff;
        }
        .dash-title { font-size: 1.15rem; font-weight: 800; letter-spacing: 0.02em; }
        .dash-date { font-size: 0.82rem; color: #cbd5e1; margin-top: 0.1rem; }
        .dash-hero-actions { display: flex; align-items: center; gap: 0.5rem; flex-shrink: 0; }
        .dash-storage-pill {
            font-size: 0.76rem; color: #e2e8f0; background: rgba(255, 255, 255, 0.12);
            border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 999px;
            padding: 0.28rem 0.68rem; white-space: nowrap;
        }
        .dash-ico-btn {
            position: relative;
            width: 2.4rem; height: 2.4rem;
            border-radius: 999px;
            border: 1px solid rgba(255, 255, 255, 0.22);
            background: rgba(255, 255, 255, 0.12);
            color: #ffffff;
            display: inline-grid; place-items: center;
            cursor: pointer; padding: 0;
            transition: background 0.14s, border-color 0.14s;
        }
        .dash-ico-btn:hover, .dash-ico-btn:active {
            background: rgba(255, 255, 255, 0.24);
        }
        .dash-bell-badge {
            position: absolute; top: -3px; right: -3px;
            min-width: 1.14rem; height: 1.14rem; padding: 0 0.28rem;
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
                padding: 1.15rem 2rem;
            }
            .dash-brand-img { display: none; }
            .dash-date { color: #64748b; }
            .dash-storage-pill { color: var(--aira-primary); background: var(--aira-primary-soft); border-color: var(--aira-primary-border); }
            .dash-ico-btn { display: none; }
        }

        .dash-body {
            width: 100%;
            max-width: 960px;
            margin: 0 auto;
            padding: 1.15rem 1rem calc(6.75rem + env(safe-area-inset-bottom));
            display: flex;
            flex-direction: column;
            gap: 1.15rem;
        }
        @media (min-width: 768px) {
            .dash-body { padding: 1.5rem 2rem 2.5rem; }
        }

        /* 問候語區 */
        .dash-greet { padding: 0 0.15rem; }
        .dash-greet-title {
            font-size: 1.55rem;
            font-weight: 800;
            color: #111827;
            letter-spacing: -0.01em;
            line-height: 1.25;
        }
        .dash-greet-sub {
            margin-top: 0.3rem;
            font-size: 0.92rem;
            color: #64748b;
            font-weight: 500;
        }

        /* 4 顆高頻快捷鍵白色浮動卡 */
        .dash-quick-card {
            background: rgba(255, 255, 255, 0.94);
            border: 1px solid rgba(229, 235, 232, 0.9);
            border-radius: 1.25rem;
            padding: 1rem 0.65rem;
            box-shadow: 0 4px 14px rgba(15, 23, 42, 0.05);
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 0.35rem;
        }
        .dash-quick-btn {
            border: none;
            background: transparent;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 0.5rem;
            cursor: pointer;
            padding: 0.35rem 0.2rem;
            border-radius: 0.85rem;
            font-family: inherit;
            transition: background 0.14s, transform 0.12s;
        }
        .dash-quick-btn:hover { background: #f4f7f6; }
        .dash-quick-btn:active { transform: scale(0.96); }
        .dash-quick-ico {
            width: 3.1rem;
            height: 3.1rem;
            border-radius: 1rem;
            display: grid;
            place-items: center;
            background: var(--aira-primary-soft);
            color: var(--aira-primary);
        }
        .dash-quick-ico.amber { background: #fef3c7; color: #b45309; }
        .dash-quick-ico.blue  { background: #e0f2fe; color: #0369a1; }
        .dash-quick-ico.slate { background: #f1f5f9; color: #334155; }
        .dash-quick-label {
            font-size: 0.84rem;
            font-weight: 700;
            color: #1f2937;
            white-space: nowrap;
        }

        /* 區塊標題 */
        .dash-sec-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 0 0.15rem;
        }
        .dash-sec-title {
            font-size: 1.12rem;
            font-weight: 800;
            color: #111827;
        }
        .dash-sec-link {
            border: none;
            background: transparent;
            color: var(--aira-primary);
            font-size: 0.92rem;
            font-weight: 700;
            cursor: pointer;
            font-family: inherit;
        }

        /* 「今天」橫向大字體高對比狀態卡 */
        .dash-kpi-stack {
            display: flex;
            flex-direction: column;
            gap: 0.7rem;
        }
        @media (min-width: 768px) {
            .dash-kpi-stack {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 0.85rem;
            }
        }
        .dash-kpi-row {
            width: 100%;
            background: rgba(255, 255, 255, 0.94);
            border: 1px solid rgba(229, 235, 232, 0.9);
            border-radius: 1.1rem;
            padding: 1.05rem 1.15rem;
            box-shadow: 0 3px 10px rgba(15, 23, 42, 0.04);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.85rem;
            cursor: pointer;
            text-align: left;
            font-family: inherit;
            transition: border-color 0.14s, transform 0.12s;
        }
        .dash-kpi-row:hover { border-color: var(--aira-primary-border); transform: translateY(-1px); }
        .dash-kpi-row.highlight {
            background: #fff6f6;
            border-color: #fecaca;
        }
        .dash-kpi-left { min-width: 0; flex: 1; }
        .dash-kpi-title {
            font-size: 1.05rem;
            font-weight: 800;
            color: #111827;
        }
        .dash-kpi-sub {
            margin-top: 0.25rem;
            font-size: 0.86rem;
            color: #64748b;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .dash-kpi-right {
            display: flex;
            align-items: center;
            gap: 0.35rem;
            flex-shrink: 0;
        }
        .dash-kpi-val {
            font-size: 1.45rem;
            font-weight: 800;
            color: var(--aira-primary);
            letter-spacing: -0.02em;
        }
        .dash-kpi-row.highlight .dash-kpi-val { color: #b91c1c; }
        .dash-kpi-arrow { color: #94a3b8; display: inline-flex; }

        /* 2x2 雙欄業務功能方塊（手機也保持雙欄） */
        .dash-mod-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 0.75rem;
        }
        @media (min-width: 768px) {
            .dash-mod-grid {
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 0.85rem;
            }
        }
        .dash-mod-card {
            background: rgba(255, 255, 255, 0.94);
            border: 1px solid rgba(229, 235, 232, 0.9);
            border-radius: 1.1rem;
            padding: 0.95rem 0.85rem;
            display: flex;
            align-items: center;
            gap: 0.72rem;
            cursor: pointer;
            text-align: left;
            font-family: inherit;
            box-shadow: 0 3px 10px rgba(15, 23, 42, 0.04);
            transition: border-color 0.14s, transform 0.12s, box-shadow 0.14s;
        }
        .dash-mod-card:hover {
            border-color: var(--aira-primary-border);
            box-shadow: 0 6px 16px rgba(31, 92, 78, 0.08);
            transform: translateY(-1px);
        }
        .dash-mod-ico {
            width: 2.65rem;
            height: 2.65rem;
            border-radius: 0.85rem;
            flex-shrink: 0;
            background: var(--aira-primary-soft);
            color: var(--aira-primary);
            display: grid;
            place-items: center;
        }
        .dash-mod-body { flex: 1; min-width: 0; }
        .dash-mod-name {
            font-size: 1rem;
            font-weight: 800;
            color: #111827;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .dash-mod-desc {
            font-size: 0.8rem;
            color: #64748b;
            margin-top: 0.2rem;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        /* 底部裝置與本機 AI 狀態卡 */
        .dash-status-card {
            background: rgba(255, 255, 255, 0.94);
            border: 1px solid rgba(229, 235, 232, 0.9);
            border-radius: 1.15rem;
            padding: 1.05rem 1.1rem;
            display: flex;
            align-items: center;
            gap: 0.85rem;
            box-shadow: 0 3px 10px rgba(15, 23, 42, 0.04);
        }
        .dash-status-ico {
            width: 2.7rem;
            height: 2.7rem;
            border-radius: 0.9rem;
            flex-shrink: 0;
            background: var(--aira-primary-soft);
            color: var(--aira-primary);
            display: grid;
            place-items: center;
        }
        .dash-status-body { flex: 1; min-width: 0; }
        .dash-status-title {
            font-size: 0.98rem;
            font-weight: 800;
            color: #111827;
        }
        .dash-status-desc {
            font-size: 0.82rem;
            color: #64748b;
            margin-top: 0.2rem;
            line-height: 1.45;
        }
        .dash-status-btn {
            border: none;
            background: transparent;
            color: var(--aira-primary);
            font-size: 0.88rem;
            font-weight: 800;
            cursor: pointer;
            white-space: nowrap;
            padding: 0.35rem 0.25rem;
            font-family: inherit;
        }

        .dash-empty {
            background: #ffffff; border: 1px dashed #cbd5e1; border-radius: 1rem;
            padding: 2rem 1.25rem; text-align: center;
            display: flex; flex-direction: column; align-items: center; gap: 0.75rem;
        }
        .dash-empty-btn {
            border: none; background: var(--aira-primary); color: #fff;
            padding: 0.6rem 1.2rem; border-radius: 0.65rem; font-size: 0.92rem; font-weight: 700; cursor: pointer;
        }

        /* 抽屜樣式 */
        .drawer-sheet { border-radius: 1.25rem 1.25rem 0 0; }
        .mod-card { border-color: var(--aira-border); border-radius: 0.85rem; padding: 0.85rem 0.95rem; }
        .mod-card.active { border-color: var(--aira-primary); background: var(--aira-primary-soft); }
        .mod-card .mod-ico {
            width: 2.35rem; height: 2.35rem; border-radius: 0.65rem;
            background: var(--aira-primary-soft); color: var(--aira-primary); display: grid; place-items: center; flex-shrink: 0;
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
            width: 100%; background: #ffffff; border: 1px solid var(--aira-border); border-radius: 0.95rem;
            padding: 0.95rem 1.05rem;
            display: flex; align-items: center; gap: 0.85rem;
            cursor: pointer; text-align: left; font-family: inherit;
            box-shadow: 0 2px 8px rgba(15, 23, 42, 0.03);
            transition: border-color 0.14s, box-shadow 0.14s;
        }
        .aira-set-push-card:hover {
            border-color: var(--aira-primary-border); box-shadow: 0 6px 14px rgba(31, 92, 78, 0.08);
        }
        .aira-set-push-ico {
            width: 2.55rem; height: 2.55rem; border-radius: 0.75rem; flex-shrink: 0;
            background: var(--aira-primary-soft); color: var(--aira-primary); display: grid; place-items: center;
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
            background: rgba(27, 36, 48, 0.95);
            backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            color: #ffffff;
            border: 1px solid rgba(255, 255, 255, 0.14);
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
            background: rgba(31, 92, 78, 0.45); color: #a7f3d0;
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
            font-size: 0.76rem; font-weight: 700; color: #6ee7b7; flex-shrink: 0;
        }

        /* 網址與 QR Code 分享彈窗 */
        .aira-qr-backdrop {
            position: fixed; inset: 0; z-index: 90;
            background: rgba(15, 23, 42, 0.62);
            backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);
            display: none; align-items: center; justify-content: center;
            padding: 1rem;
        }
        .aira-qr-backdrop.open { display: flex; }
        .aira-qr-dialog {
            width: 100%; max-width: 380px;
            background: #ffffff; color: #0f172a;
            border-radius: 1.15rem; padding: 1.15rem 1.15rem 1.2rem;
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
        .aira-qr-act.secondary { background: #1b2430; color: #ffffff; }
        .aira-qr-hint {
            font-size: 0.78rem; color: #64748b; line-height: 1.45;
            background: #f8fafc; border-radius: 0.55rem; padding: 0.55rem 0.7rem;
        }
        .aira-qr-hint.warn { background: #fffbeb; color: #92400e; border: 1px solid #fde68a; }

        /* 首次進入首頁「一鍵開啟推播」提示窗 */
        .aira-push-prompt-mask {
            position: fixed; inset: 0; z-index: 92;
            background: rgba(15, 23, 42, 0.55);
            backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);
            display: none; align-items: center; justify-content: center;
            padding: 1rem;
        }
        .aira-push-prompt-mask.open { display: flex; }
        .aira-push-prompt-card {
            width: 100%; max-width: 340px;
            background: #ffffff; color: #0f172a;
            border-radius: 1.2rem; padding: 1.4rem 1.25rem 1.2rem;
            box-shadow: 0 20px 45px rgba(15, 23, 42, 0.25);
            text-align: center;
        }
        .aira-push-prompt-ico {
            width: 3.4rem; height: 3.4rem; margin: 0 auto 0.85rem;
            border-radius: 1rem; background: var(--aira-primary-soft); color: var(--aira-primary);
            display: grid; place-items: center;
        }
        .aira-push-prompt-title { font-size: 1.12rem; font-weight: 800; color: #111827; }
        .aira-push-prompt-desc {
            margin-top: 0.45rem; font-size: 0.88rem; color: #64748b; line-height: 1.5;
        }
        .aira-push-prompt-actions {
            margin-top: 1.15rem; display: flex; flex-direction: column; gap: 0.5rem;
        }
        .aira-push-prompt-allow {
            width: 100%; border: none; border-radius: 0.75rem; padding: 0.75rem;
            background: var(--aira-primary); color: #ffffff;
            font-size: 0.96rem; font-weight: 700; cursor: pointer; font-family: inherit;
        }
        .aira-push-prompt-later {
            width: 100%; border: none; border-radius: 0.75rem; padding: 0.6rem;
            background: transparent; color: #64748b;
            font-size: 0.88rem; font-weight: 600; cursor: pointer; font-family: inherit;
        }

        /* 新版本一鍵更新提示橫幅 */
        .aira-update-banner {
            position: fixed;
            top: calc(0.75rem + env(safe-area-inset-top));
            left: 50%;
            transform: translate(-50%, -150%);
            width: calc(100% - 1.5rem);
            max-width: 420px;
            background: #1b2430;
            color: #ffffff;
            border: 1px solid rgba(110, 231, 183, 0.35);
            border-radius: 0.95rem;
            padding: 0.72rem 0.85rem;
            box-shadow: 0 14px 32px rgba(15, 23, 42, 0.35);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.65rem;
            z-index: 98;
            opacity: 0;
            pointer-events: none;
            transition: transform 0.28s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.22s;
        }
        .aira-update-banner.show {
            transform: translate(-50%, 0);
            opacity: 1;
            pointer-events: auto;
        }
        .aira-update-text {
            font-size: 0.86rem;
            font-weight: 700;
            line-height: 1.35;
        }
        .aira-update-actions {
            display: flex;
            align-items: center;
            gap: 0.4rem;
            flex-shrink: 0;
        }
        .aira-update-btn {
            border: none;
            background: #1f5c4e;
            color: #ffffff;
            border-radius: 0.55rem;
            padding: 0.42rem 0.78rem;
            font-size: 0.82rem;
            font-weight: 700;
            cursor: pointer;
            font-family: inherit;
            white-space: nowrap;
        }
        .aira-update-btn:hover { background: #277261; }
        .aira-update-close {
            border: none;
            background: rgba(255, 255, 255, 0.14);
            color: #cbd5e1;
            width: 1.8rem;
            height: 1.8rem;
            border-radius: 999px;
            font-size: 1rem;
            cursor: pointer;
            display: grid;
            place-items: center;
        }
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

// ===== 同步所有未讀徽章（手機鈴鐺 + PC 側邊欄 + 首頁狀態卡 + OS App 圖示紅點）=====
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

    const kpiNotifVal = document.getElementById('dashKpiNotifVal');
    if (kpiNotifVal) {
        kpiNotifVal.textContent = String(count);
        const row = kpiNotifVal.closest('.dash-kpi-row');
        if (row) row.classList.toggle('highlight', count > 0);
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

    // 手機懸浮膠囊底部導覽列：首頁 | 旅遊 | [中間突出：刷卡] | 發票 | 設定
    const centerModId = isModuleEnabled('face-recognition') ? 'face-recognition' : 'module-manager';
    const centerLabel = isModuleEnabled('face-recognition') ? '刷卡' : '功能';
    const leftSlot = isModuleEnabled('travel-log')
        ? { id: 'travel-log', iconKey: 'map', label: getModuleName('travel-log', '旅遊') }
        : { id: 'module-manager', iconKey: 'grid', label: getModuleName('module-manager', '功能') };
    const rightSlot = isModuleEnabled('invoice-log')
        ? { id: 'invoice-log', iconKey: 'receipt', label: getModuleName('invoice-log', '發票') }
        : { id: 'notifications', iconKey: 'bell', label: '通知' };

    mobileNavEl.innerHTML = `
        <button type="button" class="aira-mnav-btn${activeNavId === 'home' ? ' active' : ''}" data-nav="home">
            ${iconSvg('home', 20)}
            <span>${esc(t('nav.home', '首頁'))}</span>
        </button>
        <button type="button" class="aira-mnav-btn${activeNavId === leftSlot.id ? ' active' : ''}" data-nav="${esc(leftSlot.id)}">
            ${iconSvg(leftSlot.iconKey, 20)}
            <span>${esc(leftSlot.label)}</span>
        </button>
        <div class="aira-mnav-center-wrap">
            <button type="button" class="aira-mnav-fab" data-nav="${esc(centerModId)}" aria-label="${esc(centerLabel)}">
                ${scanFaceSvg(24)}
            </button>
            <span class="aira-mnav-fab-label">${esc(centerLabel)}</span>
        </div>
        <button type="button" class="aira-mnav-btn${activeNavId === rightSlot.id ? ' active' : ''}" data-nav="${esc(rightSlot.id)}">
            ${rightSlot.id === 'notifications' ? bellSvg(20) : iconSvg(rightSlot.iconKey, 20)}
            <span>${esc(rightSlot.label)}</span>
        </button>
        <button type="button" class="aira-mnav-btn${activeNavId === 'settings' ? ' active' : ''}" data-nav="settings">
            ${iconSvg('sliders', 20)}
            <span>${esc(getModuleName('settings', '設定'))}</span>
        </button>
    `;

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
        drawerTitle.textContent = t('drawer.title', '切換 {appName} 功能', {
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

// ===== 首次進首頁一鍵開啟推播 ＋ 已授權背景靜默同步 =====
const PUSH_PROMPT_DISMISS_KEY = 'aira_push_prompt_later_at';
let pushPromptCheckedThisSession = false;

async function silentSyncPushSubscription() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
            window.dispatchEvent(new CustomEvent('aira:push-subscription-ready', { detail: sub }));
        }
    } catch { /* ignore */ }
}

function showOneTapPushPrompt() {
    let mask = document.getElementById('airaPushPromptMask');
    if (!mask) {
        mask = document.createElement('div');
        mask.id = 'airaPushPromptMask';
        mask.className = 'aira-push-prompt-mask';
        mask.innerHTML = `
            <div class="aira-push-prompt-card" role="dialog" aria-modal="true" aria-label="開啟推播通知">
                <div class="aira-push-prompt-ico">${bellSvg(26)}</div>
                <div class="aira-push-prompt-title">開啟即時推播通知</div>
                <div class="aira-push-prompt-desc">啟用後可在鎖定畫面即時收到系統提醒與重要訊息，隨時可至「設定」調整。</div>
                <div class="aira-push-prompt-actions">
                    <button type="button" class="aira-push-prompt-allow" id="airaPushPromptAllow">立即開啟</button>
                    <button type="button" class="aira-push-prompt-later" id="airaPushPromptLater">稍後再說</button>
                </div>
            </div>
        `;
        document.body.appendChild(mask);

        const close = () => mask.classList.remove('open');

        mask.querySelector('#airaPushPromptLater').addEventListener('click', () => {
            localStorage.setItem(PUSH_PROMPT_DISMISS_KEY, String(Date.now()));
            close();
        });

        mask.querySelector('#airaPushPromptAllow').addEventListener('click', () => {
            Notification.requestPermission().then(async (perm) => {
                close();
                if (perm === 'granted') {
                    await silentSyncPushSubscription();
                    showForegroundPushToast({
                        title: '推播通知已啟用',
                        body: '之後登入將自動保持連線，不再重複詢問。'
                    });
                    if (currentModuleId === 'home') renderHome();
                } else if (perm === 'denied') {
                    localStorage.setItem(PUSH_PROMPT_DISMISS_KEY, String(Date.now()));
                }
            }).catch(() => close());
        });
    }
    mask.classList.add('open');
}

function maybePromptPushOnHome() {
    if (pushPromptCheckedThisSession) return;
    pushPromptCheckedThisSession = true;

    if (typeof Notification === 'undefined') return;

    if (Notification.permission === 'granted') {
        silentSyncPushSubscription();
        return;
    }

    if (Notification.permission !== 'default') return;

    const lastDismiss = Number(localStorage.getItem(PUSH_PROMPT_DISMISS_KEY) || 0);
    if (Date.now() - lastDismiss < 7 * 24 * 60 * 60 * 1000) return;

    setTimeout(() => {
        if (currentModuleId === 'home') showOneTapPushPrompt();
    }, 600);
}

// ===== 首頁全天天氣變化（每 2 小時）＋ 依天氣變換整頁底色 ＋ 冷生火／熱冰水 =====
const WX_CACHE_KEY = 'aira_home_weather_v1';
const WX_CACHE_TTL = 30 * 60 * 1000; // 30 分鐘快取

function decodeWmoWeather(code, isDay = 1) {
    if (code === 0) return { label: isDay ? '晴朗' : '晴夜', icon: isDay ? '☀️' : '🌙', kind: 'clear' };
    if (code <= 2) return { label: '晴時多雲', icon: isDay ? '⛅' : '☁️', kind: 'clear' };
    if (code === 3) return { label: '陰天多雲', icon: '☁️', kind: 'cloudy' };
    if (code === 45 || code === 48) return { label: '有霧', icon: '🌫️', kind: 'cloudy' };
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { label: '有雨', icon: '🌧️', kind: 'rain' };
    if (code >= 71 && code <= 77) return { label: '降雪', icon: '❄️', kind: 'cold' };
    if (code >= 95) return { label: '雷陣雨', icon: '⛈️', kind: 'rain' };
    return { label: '多雲', icon: '⛅', kind: 'cloudy' };
}

function pickWeatherTheme(code, temp, isDay) {
    if (!isDay) return 'night';
    const info = decodeWmoWeather(code, isDay);
    if (info.kind === 'rain') return 'rain';
    if (temp <= 16) return 'cold';
    if (info.kind === 'clear' && temp >= 25) return 'sunny';
    if (info.kind === 'clear') return 'clear';
    return 'cloudy';
}

function getQuickCoords() {
    return new Promise((resolve) => {
        const fallback = { lat: 25.067, lon: 121.662, label: '汐止區' };
        if (!navigator.geolocation) return resolve(fallback);
        navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude, label: '目前位置' }),
            () => resolve(fallback),
            { enableHighAccuracy: false, timeout: 3500, maximumAge: 600000 }
        );
    });
}

async function fetchTodayWeather(force = false) {
    try {
        const cached = JSON.parse(localStorage.getItem(WX_CACHE_KEY) || 'null');
        if (!force && cached && Date.now() - cached.savedAt < WX_CACHE_TTL) {
            return cached.data;
        }
    } catch { /* ignore */ }

    const { lat, lon, label } = await getQuickCoords();
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}`
        + `&current=temperature_2m,apparent_temperature,weather_code,is_day`
        + `&hourly=temperature_2m,weather_code,precipitation_probability`
        + `&timezone=Asia%2FTaipei&forecast_days=1`;

    const res = await fetch(url);
    if (!res.ok) throw new Error('weather fetch failed');
    const json = await res.json();
    const data = { label, current: json.current, hourly: json.hourly };
    localStorage.setItem(WX_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }));
    return data;
}

async function initHomeWeather(force = false) {
    const card = document.getElementById('airaHomeWeatherCard');
    if (!card) return;
    const bgHost = card.closest('.dash-page');

    if (force) {
        card.innerHTML = `<div style="font-size:0.84rem;opacity:0.75;">正在更新今日天氣...</div>`;
    }

    try {
        const wx = await fetchTodayWeather(force);
        if (currentModuleId !== 'home' || !document.getElementById('airaHomeWeatherCard')) return;

        const cur = wx.current;
        const temp = Math.round(cur.temperature_2m);
        const feels = Math.round(cur.apparent_temperature);
        const info = decodeWmoWeather(cur.weather_code, cur.is_day);
        const theme = pickWeatherTheme(cur.weather_code, temp, cur.is_day);

        if (bgHost) bgHost.dataset.wxTheme = theme;

        const nowHour = new Date().getHours();
        const nowSlot = Math.floor(nowHour / 2) * 2;
        const times = wx.hourly?.time || [];
        const temps = wx.hourly?.temperature_2m || [];
        const codes = wx.hourly?.weather_code || [];
        const rains = wx.hourly?.precipitation_probability || [];

        const validTemps = temps.filter((v) => typeof v === 'number');
        const minT = validTemps.length ? Math.round(Math.min(...validTemps)) : temp;
        const maxT = validTemps.length ? Math.round(Math.max(...validTemps)) : temp;

        // 每 2 個小時顯示一格（00, 02, 04 ... 22）
        const hourItems = times.map((tStr, i) => {
            const hr = Number(String(tStr).slice(11, 13));
            if (hr % 2 !== 0) return '';
            const isHrDay = hr >= 6 && hr < 18 ? 1 : 0;
            const hInfo = decodeWmoWeather(codes[i], isHrDay);
            const hTemp = Math.round(temps[i]);
            const rainProb = Math.max(Number(rains[i] || 0), Number(rains[i + 1] || 0));
            const isNow = hr === nowSlot;
            return `
                <div class="aira-wx-hr${isNow ? ' now' : ''}" data-wx-hr="${hr}">
                    <span>${isNow ? '現在' : `${String(hr).padStart(2, '0')}時`}</span>
                    <span class="aira-wx-hr-ico">${hInfo.icon}</span>
                    <span class="aira-wx-hr-t">${hTemp}°</span>
                    <span class="aira-wx-hr-rain">${rainProb > 0 ? `💧${rainProb}%` : ''}</span>
                </div>
            `;
        }).join('');

        // 依體感／氣溫自動決定：冷就生火、熱就給冰水
        let comfort = { cls: 'mild', ico: '🍃', msg: '氣溫舒適，適合出門散步', act: '' };
        if (feels <= 18 || temp <= 18) {
            comfort = { cls: 'fire', ico: '🔥', msg: '天氣偏冷，已為你生起暖爐火', act: '點此添柴' };
        } else if (feels >= 28 || temp >= 27) {
            comfort = { cls: 'ice', ico: '🧊', msg: '天氣炎熱，來杯透心涼冰水', act: '再加冰塊' };
        }

        card.innerHTML = `
            <div class="aira-wx-top">
                <div class="aira-wx-now">
                    <span class="aira-wx-ico">${info.icon}</span>
                    <div>
                        <div class="aira-wx-temp">${temp}°C</div>
                        <div class="aira-wx-meta">${esc(info.label)} · 體感 ${feels}°C · ${minT}°~${maxT}°</div>
                    </div>
                </div>
                <div class="aira-wx-loc" id="airaWxRefresh" title="點擊重新整理天氣">
                    <div>${esc(wx.label)}</div>
                    <div>點此更新 ↻</div>
                </div>
            </div>
            <div class="aira-wx-comfort ${comfort.cls}" id="airaWxComfort">
                <div class="aira-wx-comfort-left">
                    <span class="aira-wx-comfort-ico">${comfort.ico}</span>
                    <span id="airaWxComfortMsg">${esc(comfort.msg)}</span>
                </div>
                ${comfort.act ? `<span class="aira-wx-comfort-act">${esc(comfort.act)}</span>` : ''}
            </div>
            <div class="aira-wx-hours" id="airaWxHours">${hourItems}</div>
        `;

        const nowEl = card.querySelector('.aira-wx-hr.now');
        if (nowEl) nowEl.scrollIntoView({ behavior: 'instant', inline: 'center', block: 'nearest' });

        card.querySelector('#airaWxRefresh')?.addEventListener('click', () => initHomeWeather(true));

        // 點擊營火或冰水的小互動回饋
        const comfortEl = card.querySelector('#airaWxComfort');
        if (comfortEl && (comfort.cls === 'fire' || comfort.cls === 'ice')) {
            let clicks = 0;
            comfortEl.addEventListener('click', () => {
                clicks++;
                const msgEl = card.querySelector('#airaWxComfortMsg');
                if (comfort.cls === 'fire') {
                    msgEl.textContent = `已添柴第 ${clicks} 次，火更旺了 🔥`;
                } else {
                    msgEl.textContent = `已多加 ${clicks} 顆冰塊，透心涼 🧊`;
                }
            });
        }
    } catch {
        if (document.getElementById('airaHomeWeatherCard')) {
            card.innerHTML = `<div style="font-size:0.84rem;opacity:0.75;">暫時無法取得天氣資訊（離線或網路異常）</div>`;
        }
    }
}

async function renderHome() {
    cleanupCurrent();
    currentModuleId = 'home';
    renderShellChrome();

    const st = getSettings();
    const homeCards = getEnabledFeatureModules();
    const [stats, unreadCount] = await Promise.all([
        readDashboardStats(),
        getUnreadNotificationCount()
    ]);
    if (currentModuleId !== 'home') return;

    const kpiRows = [];
    if (isModuleEnabled('invoice-log')) {
        kpiRows.push(`
            <button type="button" class="dash-kpi-row" data-open-mod="invoice-log">
                <div class="dash-kpi-left">
                    <div class="dash-kpi-title">${esc(t('dash.kpiInvoice', '本月發票累計'))}</div>
                    <div class="dash-kpi-sub">${esc(t('dash.kpiInvoiceSub', '本月 {m} 張 · 累計 {all} 張', { m: stats.invoiceMonthCount, all: stats.invoiceTotal }))}</div>
                </div>
                <div class="dash-kpi-right">
                    <span class="dash-kpi-val">$${stats.invoiceMonthAmount.toLocaleString()}</span>
                    <span class="dash-kpi-arrow">${chevronRightSvg(18)}</span>
                </div>
            </button>
        `);
    }
    if (isModuleEnabled('travel-log')) {
        kpiRows.push(`
            <button type="button" class="dash-kpi-row" data-open-mod="travel-log">
                <div class="dash-kpi-left">
                    <div class="dash-kpi-title">${esc(t('dash.kpiTravel', '出旅足跡紀錄'))}</div>
                    <div class="dash-kpi-sub">${esc(stats.travelLatest || t('dash.kpiTravelSub', '本月 {m} 筆紀錄', { m: stats.travelMonth }))}</div>
                </div>
                <div class="dash-kpi-right">
                    <span class="dash-kpi-val">${stats.travelTotal}</span>
                    <span class="dash-kpi-arrow">${chevronRightSvg(18)}</span>
                </div>
            </button>
        `);
    }
    kpiRows.push(`
        <button type="button" class="dash-kpi-row${unreadCount > 0 ? ' highlight' : ''}" data-open-mod="notifications">
            <div class="dash-kpi-left">
                <div class="dash-kpi-title">未讀站內通知</div>
                <div class="dash-kpi-sub">推播與系統提醒訊息</div>
            </div>
            <div class="dash-kpi-right">
                <span class="dash-kpi-val" id="dashKpiNotifVal">${unreadCount}</span>
                <span class="dash-kpi-arrow">${chevronRightSvg(18)}</span>
            </div>
        </button>
    `);

    const pushOk = typeof Notification !== 'undefined' && Notification.permission === 'granted';
    const statusDesc = `本機空間 ${stats.storageText || '0.0 MB'} · ${pushOk ? '鎖屏推播已啟用' : '離線快取與本機 AI 就緒'}`;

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
                <!-- 問候語區 -->
                <div class="dash-greet">
                    <div class="dash-greet-title">${esc(getGreetingText())}，${esc(st.appName || 'AIRA')}</div>
                    <div class="dash-greet-sub">個人行動助理 · 離線可用</div>
                </div>

                <!-- 今日全天天氣變化卡（並同步驅動整頁背景色） -->
                <div id="airaHomeWeatherCard" class="aira-wx-card">載入今日天氣中...</div>

                <!-- 4 顆高頻快捷鍵白色浮動卡 -->
                <div class="dash-quick-card">
                    <button type="button" class="dash-quick-btn" data-open-mod="${isModuleEnabled('face-recognition') ? 'face-recognition' : 'module-manager'}">
                        <span class="dash-quick-ico">${scanFaceSvg(22)}</span>
                        <span class="dash-quick-label">刷卡簽到</span>
                    </button>
                    <button type="button" class="dash-quick-btn" data-open-mod="${isModuleEnabled('travel-log') ? 'travel-log' : 'module-manager'}">
                        <span class="dash-quick-ico blue">${iconSvg('map', 22)}</span>
                        <span class="dash-quick-label">旅遊足跡</span>
                    </button>
                    <button type="button" class="dash-quick-btn" data-open-mod="${isModuleEnabled('invoice-log') ? 'invoice-log' : 'module-manager'}">
                        <span class="dash-quick-ico amber">${iconSvg('receipt', 22)}</span>
                        <span class="dash-quick-label">掃描發票</span>
                    </button>
                    <button type="button" class="dash-quick-btn" id="dashQuickQrBtn">
                        <span class="dash-quick-ico slate">${qrSvg(22)}</span>
                        <span class="dash-quick-label">手機 QR</span>
                    </button>
                </div>

                <!-- 今天即時狀態 -->
                <div class="dash-sec-head">
                    <span class="dash-sec-title">今天</span>
                    <button type="button" class="dash-sec-link" id="dashRefreshBtn">重新整理</button>
                </div>
                <div class="dash-kpi-stack">${kpiRows.join('')}</div>

                <!-- 業務功能 2x2 雙欄方塊 -->
                <div class="dash-sec-head">
                    <span class="dash-sec-title">${esc(t('dash.modulesTitle', '業務功能'))}</span>
                    <button type="button" class="dash-sec-link" id="dashManageMods">${esc(t('dash.manageMods', '功能管理'))}</button>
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
                            </button>
                        `).join('')}
                    </div>
                ` : `
                    <div class="dash-empty">
                        <div style="color:#64748b;">${iconSvg('grid', 32)}</div>
                        <div style="font-weight:700;color:#0f172a;">${esc(t('dash.emptyTitle', '目前尚未啟用任何功能'))}</div>
                        <div style="font-size:0.85rem;color:#64748b;">${esc(t('dash.emptySub', '可隨時前往功能管理開啟需要的個人工具。'))}</div>
                        <button type="button" class="dash-empty-btn" id="dashEmptyBtn">${esc(t('dash.goManage', '前往功能管理'))}</button>
                    </div>
                `}

                <!-- 裝置與系統狀態卡 -->
                <div class="dash-status-card">
                    <div class="dash-status-ico">${shieldCheckSvg(22)}</div>
                    <div class="dash-status-body">
                        <div class="dash-status-title">此裝置運作與安全狀態良好</div>
                        <div class="dash-status-desc">${esc(statusDesc)}</div>
                    </div>
                    <button type="button" class="dash-status-btn" data-open-mod="settings">檢視設定</button>
                </div>
            </div>
        </section>
    `;

    appRoot.querySelectorAll('[data-open-mod]').forEach((el) => {
        el.addEventListener('click', () => navigateToModule(el.dataset.openMod));
    });
    const shareQrBtn = appRoot.querySelector('#dashShareQrBtn');
    if (shareQrBtn) shareQrBtn.addEventListener('click', openShareModal);
    const quickQrBtn = appRoot.querySelector('#dashQuickQrBtn');
    if (quickQrBtn) quickQrBtn.addEventListener('click', openShareModal);
    const notifBtn = appRoot.querySelector('#dashNotifBtn');
    if (notifBtn) notifBtn.addEventListener('click', () => navigateToModule(NOTIFICATIONS_MOD.id));
    const refreshBtn = appRoot.querySelector('#dashRefreshBtn');
    if (refreshBtn) refreshBtn.addEventListener('click', () => renderHome());
    const manageBtn = appRoot.querySelector('#dashManageMods');
    if (manageBtn) manageBtn.addEventListener('click', () => navigateToModule('module-manager'));
    const emptyBtn = appRoot.querySelector('#dashEmptyBtn');
    if (emptyBtn) emptyBtn.addEventListener('click', () => navigateToModule('module-manager'));

    refreshUnreadIndicators();
    maybePromptPushOnHome();
    initHomeWeather();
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

        currentCleanup = () => {
            if (typeof maybeCleanup === 'function') maybeCleanup();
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

// ===== Service Worker 註冊、新版本自動偵測與一鍵更新橫幅 =====
let swRegistration = null;
let updateBannerShown = false;

function showUpdateBanner() {
    if (updateBannerShown) return;
    updateBannerShown = true;

    let banner = document.getElementById('airaUpdateBanner');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'airaUpdateBanner';
        banner.className = 'aira-update-banner';
        banner.setAttribute('role', 'status');
        banner.innerHTML = `
            <div class="aira-update-text">發現 AIRA 新版本，點一下立即套用</div>
            <div class="aira-update-actions">
                <button type="button" class="aira-update-btn" id="airaUpdateNowBtn">立即更新</button>
                <button type="button" class="aira-update-close" id="airaUpdateCloseBtn" aria-label="稍後">×</button>
            </div>
        `;
        document.body.appendChild(banner);

        banner.querySelector('#airaUpdateNowBtn').addEventListener('click', () => {
            location.reload();
        });
        banner.querySelector('#airaUpdateCloseBtn').addEventListener('click', () => {
            banner.classList.remove('show');
        });
    }
    requestAnimationFrame(() => banner.classList.add('show'));
}

if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);

    const registerSw = () => {
        navigator.serviceWorker.register('./serviceworker.js', { updateViaCache: 'none' })
            .then((reg) => {
                swRegistration = reg;
                if (reg.waiting && hadController) showUpdateBanner();
                reg.update().catch(() => { });
            })
            .catch(() => { });
        refreshUnreadIndicators();
    };

    if (document.readyState === 'complete') registerSw();
    else window.addEventListener('load', registerSw);

    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController) showUpdateBanner();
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
        if (swRegistration) swRegistration.update().catch(() => { });
    }
});
window.addEventListener('focus', refreshUnreadIndicators);

injectShellStyles();
applySettings();
syncFromHash();