// core/router.js - 商業級響應式外殼（電腦側邊欄 / 手機底欄）+ 儀表板首頁 + 動態路由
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

const STATIC_MOUNTS = {
    'travel-log': mountTravelLog,
    'invoice-log': mountInvoiceLog,
    'module-manager': mountModuleManager,
    'settings': mountSettings,
    'account-push': mountAccountPush
};

const ACCOUNT_PUSH_MOD = {
    id: 'account-push',
    name: '推播中心',
    desc: '帳號管理、裝置綁定與雲端鎖屏推播',
    category: 'system'
};

const SHELL_NAV_VIEWS = new Set(['home', 'module-manager', 'settings']);

function bellSvg(size = 18) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`;
}

function renderModIcon(mod, size = 18) {
    return mod.id === ACCOUNT_PUSH_MOD.id ? bellSvg(size) : iconSvg(mod.iconKey, size);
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

        /* 手機底部導覽列（僅於總覽 / 模組管理 / 設定顯示，不與功能模組底欄重疊） */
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
                background: linear-gradient(180deg, var(--aira-navy-950) 0%, var(--aira-navy-900) 100%);
                color: #e2e8f0;
                border-right: 1px solid rgba(148, 163, 184, 0.14);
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
            display: flex; align-items: center; gap: 0.7rem;
            padding: 0.25rem 0.45rem 0.65rem;
            border-bottom: 1px solid rgba(148, 163, 184, 0.15);
        }
        .aira-sb-logo {
            width: 2.25rem; height: 2.25rem; border-radius: 0.55rem;
            object-fit: cover; border: 1px solid rgba(255, 255, 255, 0.2); flex-shrink: 0;
        }
        .aira-sb-name { font-size: 1rem; font-weight: 700; color: #ffffff; letter-spacing: 0.03em; }
        .aira-sb-tag { font-size: 0.72rem; color: #64748b; }
        .aira-sb-sec { display: flex; flex-direction: column; gap: 0.25rem; }
        .aira-sb-label {
            font-size: 0.72rem; font-weight: 700; color: #64748b;
            text-transform: uppercase; letter-spacing: 0.06em; padding: 0 0.65rem 0.25rem;
        }
        .aira-sb-item {
            width: 100%; border: none; background: transparent; color: #cbd5e1;
            border-radius: 0.6rem; padding: 0.62rem 0.75rem;
            display: flex; align-items: center; gap: 0.7rem;
            font-size: 0.92rem; font-weight: 600; cursor: pointer;
            font-family: inherit; text-align: left; transition: background 0.14s, color 0.14s;
        }
        .aira-sb-item:hover { background: rgba(255, 255, 255, 0.07); color: #ffffff; }
        .aira-sb-item.active {
            background: rgba(37, 99, 235, 0.24); color: #ffffff;
            box-shadow: inset 3px 0 0 var(--aira-cyan);
        }
        .aira-sb-spacer { flex: 1; }
        .aira-sb-footer {
            border-top: 1px solid rgba(148, 163, 184, 0.15);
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
            display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
        }
        .dash-brand-row { display: flex; align-items: center; gap: 0.65rem; }
        .dash-brand-img {
            width: 2.15rem; height: 2.15rem; border-radius: 0.55rem; object-fit: cover;
            border: 1px solid rgba(255, 255, 255, 0.22);
        }
        .dash-title { font-size: 1.15rem; font-weight: 700; letter-spacing: 0.03em; }
        .dash-date { font-size: 0.8rem; color: #94a3b8; margin-top: 0.1rem; }
        .dash-storage-pill {
            font-size: 0.76rem; color: #cbd5e1; background: rgba(255, 255, 255, 0.1);
            border: 1px solid rgba(255, 255, 255, 0.16); border-radius: 999px;
            padding: 0.28rem 0.7rem; white-space: nowrap;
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

        /* 抽屜樣式升級為無 Emoji 商業清單 */
        .drawer-sheet { border-radius: 1.1rem 1.1rem 0 0; }
        .mod-card { border-color: #e2e8f0; border-radius: 0.75rem; padding: 0.8rem 0.9rem; }
        .mod-card .mod-ico {
            width: 2.25rem; height: 2.25rem; border-radius: 0.6rem;
            background: #f1f5f9; color: #2563eb; display: grid; place-items: center; flex-shrink: 0;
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
let currentModuleId = 'home';
let currentCleanup = null;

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

function getSystemModsWithPush() {
    const base = MODULES.filter((m) => m.category === 'system');
    return base.some((m) => m.id === ACCOUNT_PUSH_MOD.id) ? base : [ACCOUNT_PUSH_MOD, ...base];
}

function renderShellChrome() {
    ensureShellDOM();
    const st = getSettings();
    const featureMods = getEnabledFeatureModules();
    const systemMods = getSystemModsWithPush();

    sidebarEl.innerHTML = `
        <div class="aira-sb-brand">
            <img class="aira-sb-logo" data-app-icon src="${esc(getIconUrl())}" alt="logo" />
            <div>
                <div class="aira-sb-name" data-app-name>${esc(st.appName)}</div>
                <div class="aira-sb-tag">Personal Workspace</div>
            </div>
        </div>

        <div class="aira-sb-sec">
            <div class="aira-sb-label">${esc(t('nav.workspace', '工作區'))}</div>
            <button type="button" class="aira-sb-item${currentModuleId === 'home' ? ' active' : ''}" data-nav="home">
                ${iconSvg('home', 18)}
                <span>${esc(t('nav.home', '總覽'))}</span>
            </button>
            ${featureMods.map((m) => `
                <button type="button" class="aira-sb-item${currentModuleId === m.id ? ' active' : ''}" data-nav="${esc(m.id)}">
                    ${renderModIcon(m, 18)}
                    <span>${esc(getModuleName(m.id, m.name))}</span>
                </button>
            `).join('')}
        </div>

        <div class="aira-sb-spacer"></div>

        <div class="aira-sb-footer">
            <div class="aira-sb-label">${esc(t('nav.system', '系統'))}</div>
            ${systemMods.map((m) => `
                <button type="button" class="aira-sb-item${currentModuleId === m.id ? ' active' : ''}" data-nav="${esc(m.id)}">
                    ${renderModIcon(m, 18)}
                    <span>${esc(getModuleName(m.id, m.name))}</span>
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
        <button type="button" class="aira-mnav-btn${currentModuleId === it.id ? ' active' : ''}" data-nav="${esc(it.id)}">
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
        ...getSystemModsWithPush().map((m) => ({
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
}

async function renderHome() {
    cleanupCurrent();
    currentModuleId = 'home';
    renderShellChrome();

    const st = getSettings();
    const enabledFeatures = getEnabledFeatureModules();
    const homeCards = enabledFeatures.some((m) => m.id === ACCOUNT_PUSH_MOD.id)
        ? enabledFeatures
        : [...enabledFeatures, ACCOUNT_PUSH_MOD];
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
                    ${stats.storageText ? `<span class="dash-storage-pill">${esc(t('dash.localStorage', '本機空間'))} ${esc(stats.storageText)}</span>` : ''}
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
    const manageBtn = appRoot.querySelector('#dashManageMods');
    if (manageBtn) manageBtn.addEventListener('click', () => navigateToModule('module-manager'));
    const emptyBtn = appRoot.querySelector('#dashEmptyBtn');
    if (emptyBtn) emptyBtn.addEventListener('click', () => navigateToModule('module-manager'));
}

async function loadModule(modId) {
    let target = MODULES.find((m) => m.id === modId);
    if (!target && modId === ACCOUNT_PUSH_MOD.id) {
        target = ACCOUNT_PUSH_MOD;
    }
    if (!target || (target.id !== ACCOUNT_PUSH_MOD.id && !isModuleEnabled(target))) {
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
            goHome,
            navigateTo: navigateToModule
        });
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

// ===== 清除主畫面 App 圖示未讀紅點（開啟或切回前景時自動歸零）=====
function clearUnreadBadge() {
    if ('clearAppBadge' in navigator) {
        navigator.clearAppBadge().catch(() => { });
    }
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready
            .then((reg) => {
                if (reg.active) reg.active.postMessage({ type: 'AIRA_CLEAR_BADGE' });
            })
            .catch(() => { });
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

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => { });
        if (document.visibilityState === 'visible') clearUnreadBadge();
    });
    navigator.serviceWorker.addEventListener('message', (e) => {
        if (e.data && e.data.type === 'AIRA_PUSH_RECEIVED' && document.visibilityState === 'visible') {
            clearUnreadBadge();
        }
    });
}

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') clearUnreadBadge();
});
window.addEventListener('focus', clearUnreadBadge);

injectShellStyles();
applySettings();
syncFromHash();