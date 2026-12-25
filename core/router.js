// core/router.js - 方塊主畫面啟動器 + 模組動態路由
import { MODULES } from './config.js';
import { applySettings, getModuleName, getSettings } from './settings.js';
import { t } from './i18n.js';
import { mount as mountTravelLog } from '../modules/travel-log/index.js';
import { mount as mountInvoiceLog } from '../modules/invoice-log/index.js';
import { mount as mountSettings } from '../modules/settings/index.js';

const CUSTOM_MODULES_KEY = 'aira_custom_modules_v1';
const THEME_CYCLE = ['platinum', 'sky', 'sapphire'];

// 內建模組採靜態匯入（離線啟動快）；未來新增的正式模組會自動走 dynamic import(mod.entry)
const STATIC_MOUNTS = {
    'travel-log': mountTravelLog,
    'invoice-log': mountInvoiceLog,
    'settings': mountSettings
};

const UI_TEXT = {
    'zh-TW': {
        home: '主畫面',
        homeDesc: '返回模組方塊總覽',
        add: '新增',
        hint: '點擊方塊進入 · 點「＋」擴充新模組',
        modalTitle: '擴充與管理模組',
        addQuick: '新增自訂方塊',
        nameLabel: '模組名稱',
        namePlaceholder: '例如：帳務、筆記、工時',
        iconLabel: '圖示（Emoji）',
        descLabel: '簡介（選填）',
        urlLabel: '連結網址（選填，留空則建立「規劃中」頁面）',
        urlPlaceholder: 'https://... 或 ./tools/demo.html',
        themeLabel: '方塊質感',
        themePlatinum: '白金霧銀',
        themeSky: '天藍玻璃',
        themeSapphire: '深海寶藍',
        btnAdd: '新增方塊',
        customList: '已新增的自訂方塊',
        noCustom: '尚未新增自訂方塊',
        btnRemove: '移除',
        removeConfirm: '確定要移除「{name}」方塊嗎？',
        nameRequired: '請先輸入模組名稱',
        invalidUrl: '網址請以 https://、http://、/ 或 ./ 開頭',
        devHintTitle: '正式開發新模組（寫程式版）',
        devHintBody: '1. 建立 modules/新名稱/index.js（匯出 async function mount）\n2. 在 core/config.js 的 MODULES 陣列新增一筆\n3. 加入 sw.js 的 APP_SHELL 並遞增快取版號',
        placeholderNote: '此模組目前為佔位頁面，之後完成開發時只要掛上對應的 JS 模組即可。',
        openLink: '開啟外部連結',
        backHome: '返回主畫面',
        loadErr: '無法載入模組：{id}',
        loadErrDesc: '請確認 modules 目錄與 core/config.js 中的 entry 路徑是否正確，並確認檔案已上傳。'
    },
    'en': {
        home: 'Home',
        homeDesc: 'Back to module launcher',
        add: 'Add',
        hint: 'Tap a tile to open · Tap "+" to add modules',
        modalTitle: 'Add & Manage Modules',
        addQuick: 'Add Custom Tile',
        nameLabel: 'Module Name',
        namePlaceholder: 'e.g., Notes, Finance, Tasks',
        iconLabel: 'Icon (Emoji)',
        descLabel: 'Description (optional)',
        urlLabel: 'Link URL (optional, leave blank for placeholder)',
        urlPlaceholder: 'https://... or ./tools/demo.html',
        themeLabel: 'Tile Style',
        themePlatinum: 'Platinum Silver',
        themeSky: 'Sky Glass',
        themeSapphire: 'Sapphire Glass',
        btnAdd: 'Add Tile',
        customList: 'Custom Tiles',
        noCustom: 'No custom tiles yet',
        btnRemove: 'Remove',
        removeConfirm: 'Remove the "{name}" tile?',
        nameRequired: 'Please enter a module name',
        invalidUrl: 'URL must start with https://, http://, /, or ./',
        devHintTitle: 'Plug In a Real Code Module',
        devHintBody: '1. Add modules/<id>/index.js exporting async function mount()\n2. Register one entry in core/config.js MODULES\n3. Add the path to sw.js APP_SHELL and bump cache version',
        placeholderNote: 'This module is currently a placeholder tile. Replace it once the module code is ready.',
        openLink: 'Open Link',
        backHome: 'Back to Home',
        loadErr: 'Failed to load module: {id}',
        loadErrDesc: 'Check that the file exists and matches the entry path in core/config.js.'
    },
    'ja': {
        home: 'ホーム',
        homeDesc: 'モジュール一覧に戻る',
        add: '追加',
        hint: 'タイルをタップして起動・「＋」で拡張',
        modalTitle: 'モジュールの追加と管理',
        addQuick: 'カスタムタイルを追加',
        nameLabel: 'モジュール名',
        namePlaceholder: '例：メモ、家計、タスク',
        iconLabel: 'アイコン（絵文字）',
        descLabel: '説明（任意）',
        urlLabel: 'リンク URL（任意・空欄なら準備中画面）',
        urlPlaceholder: 'https://... または ./tools/demo.html',
        themeLabel: 'タイル質感',
        themePlatinum: 'プラチナシルバー',
        themeSky: 'スカイガラス',
        themeSapphire: 'サファイアガラス',
        btnAdd: 'タイルを追加',
        customList: '追加済みのカスタムタイル',
        noCustom: 'カスタムタイルはまだありません',
        btnRemove: '削除',
        removeConfirm: '「{name}」タイルを削除しますか？',
        nameRequired: 'モジュール名を入力してください',
        invalidUrl: 'URL は https://、http://、/、./ で始めてください',
        devHintTitle: '本格モジュールを組み込む手順',
        devHintBody: '1. modules/<id>/index.js を作成（async function mount を公開）\n2. core/config.js の MODULES に 1 件追加\n3. sw.js の APP_SHELL に追加しバージョンを更新',
        placeholderNote: 'このモジュールは現在プレースホルダーです。開発後に本体の JS へ差し替えできます。',
        openLink: 'リンクを開く',
        backHome: 'ホームに戻る',
        loadErr: 'モジュールを読み込めません：{id}',
        loadErrDesc: 'core/config.js の entry パスとファイルの配置を確認してください。'
    }
};

function ui(key, vars = null) {
    const lang = getSettings().language;
    const pack = UI_TEXT[lang] || UI_TEXT['zh-TW'];
    const raw = pack[key] !== undefined ? pack[key] : (UI_TEXT['zh-TW'][key] || key);
    if (!vars) return raw;
    return String(raw).replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ''));
}

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function sanitizeUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    return /^(https?:\/\/|\/|\.\/)/i.test(s) ? s : '';
}

function loadCustomModules() {
    try {
        const raw = localStorage.getItem(CUSTOM_MODULES_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr.filter((m) => m && m.id && m.name) : [];
    } catch {
        return [];
    }
}

function saveCustomModules(list) {
    localStorage.setItem(CUSTOM_MODULES_KEY, JSON.stringify(list));
}

function getAllModules() {
    return [...MODULES, ...loadCustomModules()];
}

function injectLauncherStyles() {
    if (document.getElementById('airaLauncherStyles')) return;
    const style = document.createElement('style');
    style.id = 'airaLauncherStyles';
    style.textContent = `
        body.is-home {
            background: radial-gradient(circle at 50% 48%, #123187 0%, #07143b 48%, #020617 100%);
            background-attachment: fixed;
            min-height: 100dvh;
        }
        body.is-home .app-shell {
            background: transparent;
            box-shadow: none;
            max-width: 100%;
            width: 100%;
            min-height: 100dvh;
        }
        body.is-home #appRoot {
            width: 100%;
            flex: 1;
            display: flex;
            flex-direction: column;
        }

        .yh-home {
            min-height: 100dvh;
            width: 100%;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding:
                calc(1.75rem + env(safe-area-inset-top))
                clamp(1rem, 6vw, 2rem)
                calc(1.75rem + env(safe-area-inset-bottom));
            box-sizing: border-box;
        }

        .yh-brand-name {
            margin-bottom: clamp(1.25rem, 3.8vh, 2.2rem);
            font-size: clamp(1.15rem, 4.4vw, 1.45rem);
            font-weight: 700;
            letter-spacing: 0.1em;
            color: rgba(241, 245, 249, 0.94);
            text-shadow: 0 2px 10px rgba(0, 0, 0, 0.55);
            text-align: center;
        }

        .yh-grid {
            width: 100%;
            max-width: min(92vw, 380px);
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: clamp(0.85rem, 4.2vw, 1.25rem);
        }
        @media (min-width: 768px) {
            .yh-grid {
                max-width: 440px;
                gap: 1.35rem;
            }
        }

        .yh-tile {
            position: relative;
            box-sizing: border-box;
            width: 100%;
            aspect-ratio: 1 / 1;
            border: none;
            border-radius: clamp(1.25rem, 5.5vw, 1.75rem);
            padding: clamp(0.65rem, 3vw, 1rem);
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: clamp(0.35rem, 1.8vw, 0.65rem);
            cursor: pointer;
            overflow: hidden;
            user-select: none;
            font-family: inherit;
            -webkit-tap-highlight-color: transparent;
            transition: transform 0.14s ease, filter 0.14s ease;
        }
        .yh-tile:active {
            transform: scale(0.95);
            filter: brightness(1.06);
        }
        @media (hover: hover) {
            .yh-tile:hover {
                transform: translateY(-2px);
                filter: brightness(1.06);
            }
        }

        /* 1. 白金霧銀 */
        .yh-tile.theme-platinum {
            background: linear-gradient(145deg, #f8fafc 0%, #e5e9ef 50%, #c8cfd8 100%);
            color: #0f172a;
            border: 1px solid rgba(255, 255, 255, 0.92);
            box-shadow:
                inset 0 2px 3px rgba(255, 255, 255, 0.95),
                inset 0 -4px 10px rgba(71, 85, 105, 0.25),
                0 14px 30px rgba(2, 6, 23, 0.55);
        }

        /* 2. 透亮天藍玻璃 */
        .yh-tile.theme-sky {
            background: linear-gradient(135deg, rgba(147, 197, 253, 0.58) 0%, rgba(96, 165, 250, 0.38) 55%, rgba(59, 130, 246, 0.30) 100%);
            color: #f8fafc;
            border: 1.5px solid rgba(191, 219, 254, 0.58);
            backdrop-filter: blur(14px);
            -webkit-backdrop-filter: blur(14px);
            box-shadow:
                inset 0 2px 10px rgba(255, 255, 255, 0.45),
                inset 0 -6px 14px rgba(30, 64, 175, 0.34),
                0 14px 30px rgba(2, 6, 23, 0.55);
        }

        /* 3. 深邃寶藍玻璃 */
        .yh-tile.theme-sapphire {
            background: linear-gradient(135deg, rgba(30, 64, 175, 0.58) 0%, rgba(23, 37, 84, 0.74) 58%, rgba(15, 23, 42, 0.86) 100%);
            color: #f1f5f9;
            border: 1.5px solid rgba(147, 197, 253, 0.38);
            backdrop-filter: blur(14px);
            -webkit-backdrop-filter: blur(14px);
            box-shadow:
                inset 0 2px 8px rgba(191, 219, 254, 0.24),
                inset 0 -6px 14px rgba(2, 6, 23, 0.56),
                0 14px 30px rgba(2, 6, 23, 0.62);
        }

        .yh-tile.theme-sky::before,
        .yh-tile.theme-sapphire::before {
            content: '';
            position: absolute;
            inset: 0;
            background: linear-gradient(125deg, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0.04) 44%, transparent 45%);
            pointer-events: none;
        }

        /* 4. 拉絲香檳金「＋」 */
        .yh-tile.theme-gold {
            background:
                repeating-linear-gradient(
                    135deg,
                    rgba(255, 255, 255, 0.06) 0px,
                    rgba(255, 255, 255, 0.06) 1px,
                    rgba(120, 88, 36, 0.05) 1px,
                    rgba(120, 88, 36, 0.05) 2px
                ),
                linear-gradient(145deg, #f3e6bf 0%, #d8c28d 52%, #b79c63 100%);
            color: #4a3b1f;
            border: 1px solid rgba(254, 243, 199, 0.72);
            box-shadow:
                inset 0 2px 3px rgba(255, 251, 235, 0.78),
                inset 0 -4px 9px rgba(92, 68, 28, 0.35),
                0 14px 30px rgba(2, 6, 23, 0.58);
        }

        .yh-tile-ico {
            font-size: clamp(34px, 11vw, 52px);
            line-height: 1;
            position: relative;
            z-index: 1;
            filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.22));
        }
        .yh-tile-name {
            font-size: clamp(16px, 4.4vw, 21px);
            font-weight: 700;
            letter-spacing: 0.04em;
            line-height: 1.2;
            max-width: 100%;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            position: relative;
            z-index: 1;
        }
        .yh-tile.theme-sky .yh-tile-name,
        .yh-tile.theme-sapphire .yh-tile-name {
            text-shadow: 0 2px 8px rgba(15, 23, 42, 0.45);
        }
        .yh-plus-svg {
            width: clamp(48px, 14vw, 68px);
            height: clamp(48px, 14vw, 68px);
            position: relative;
            z-index: 1;
            filter: drop-shadow(0 1px 0 rgba(255, 251, 235, 0.65));
        }

        .yh-hint {
            margin-top: clamp(1.25rem, 4vh, 2rem);
            font-size: 0.85rem;
            color: rgba(203, 213, 225, 0.68);
            text-align: center;
            letter-spacing: 0.03em;
        }

        /* 新增模組彈窗 */
        .yh-modal-mask {
            position: fixed;
            inset: 0;
            z-index: 150;
            background: rgba(2, 6, 23, 0.68);
            backdrop-filter: blur(6px);
            -webkit-backdrop-filter: blur(6px);
            display: flex;
            align-items: flex-end;
            justify-content: center;
        }
        @media (min-width: 640px) {
            .yh-modal-mask { align-items: center; padding: 1rem; }
        }
        .yh-modal-sheet {
            width: 100%;
            max-width: 460px;
            max-height: 88dvh;
            overflow-y: auto;
            background: #0f172a;
            color: #e2e8f0;
            border: 1px solid rgba(148, 163, 184, 0.28);
            border-radius: 1.25rem 1.25rem 0 0;
            padding: 1.15rem 1.1rem calc(1.25rem + env(safe-area-inset-bottom));
            display: flex;
            flex-direction: column;
            gap: 0.85rem;
        }
        @media (min-width: 640px) {
            .yh-modal-sheet { border-radius: 1.25rem; }
        }
        .yh-modal-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 1px solid rgba(148, 163, 184, 0.2);
            padding-bottom: 0.6rem;
        }
        .yh-modal-head h3 { margin: 0; font-size: 1.05rem; }
        .yh-modal-close {
            width: 2rem;
            height: 2rem;
            border-radius: 999px;
            border: 1px solid rgba(148, 163, 184, 0.35);
            background: rgba(30, 41, 59, 0.8);
            color: #f8fafc;
            cursor: pointer;
            font-size: 1rem;
        }
        .yh-form-group { display: flex; flex-direction: column; gap: 0.3rem; }
        .yh-form-group label { font-size: 0.84rem; color: #cbd5e1; font-weight: 600; }
        .yh-input, .yh-select {
            width: 100%;
            box-sizing: border-box;
            padding: 0.55rem 0.7rem;
            border-radius: 0.6rem;
            border: 1px solid rgba(148, 163, 184, 0.35);
            background: #1e293b;
            color: #f8fafc;
            font-size: 0.95rem;
        }
        .yh-btn-primary {
            width: 100%;
            padding: 0.68rem;
            border: none;
            border-radius: 0.7rem;
            background: linear-gradient(145deg, #ecdba8 0%, #c9ab6f 100%);
            color: #2c210e;
            font-size: 0.95rem;
            font-weight: 800;
            cursor: pointer;
        }
        .yh-custom-item {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            padding: 0.5rem 0.65rem;
            background: #1e293b;
            border-radius: 0.6rem;
            border: 1px solid rgba(148, 163, 184, 0.2);
        }
        .yh-del-btn {
            border: 1px solid rgba(248, 113, 113, 0.45);
            background: rgba(127, 29, 29, 0.4);
            color: #fecaca;
            border-radius: 0.45rem;
            padding: 0.25rem 0.55rem;
            font-size: 0.78rem;
            cursor: pointer;
        }
        .yh-dev-box {
            background: rgba(30, 41, 59, 0.7);
            border: 1px dashed rgba(148, 163, 184, 0.35);
            border-radius: 0.65rem;
            padding: 0.65rem 0.75rem;
            font-size: 0.78rem;
            line-height: 1.55;
            color: #94a3b8;
            white-space: pre-line;
        }

        /* 佔位 / 錯誤頁 */
        .yh-placeholder {
            padding: 2rem 1.25rem;
            text-align: center;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 0.85rem;
        }
        .yh-placeholder-ico { font-size: 3.2rem; }
        .yh-placeholder-btn {
            padding: 0.6rem 1.2rem;
            border-radius: 999px;
            border: none;
            background: var(--blue-dark);
            color: #fff;
            font-size: 0.95rem;
            font-weight: 700;
            text-decoration: none;
            cursor: pointer;
        }
    `;
    document.head.appendChild(style);
}

const appRoot = document.getElementById('appRoot');
const drawer = document.getElementById('moduleDrawer');
const drawerTitle = document.getElementById('drawerTitle');
const moduleList = document.getElementById('moduleList');
const btnCloseDrawer = document.getElementById('btnCloseDrawer');

let currentModuleId = 'home';
let currentCleanup = null;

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

    // 抽屜最上方：回主畫面方塊頁
    const homeCard = document.createElement('div');
    homeCard.className = `mod-card${currentModuleId === 'home' ? ' active' : ''}`;
    homeCard.innerHTML = `
        <div class="mod-ico">🏠</div>
        <div>
            <div class="mod-name">${esc(ui('home'))}</div>
            <div class="mod-desc">${esc(ui('homeDesc'))}</div>
        </div>
    `;
    homeCard.addEventListener('click', () => {
        closeDrawer();
        goHome();
    });
    moduleList.appendChild(homeCard);

    getAllModules().forEach((mod) => {
        const displayName = getModuleName(mod.id, mod.name);
        const displayDesc = mod.isCustom ? (mod.desc || '') : t(`moduleDesc.${mod.id}`, mod.desc || '');
        const card = document.createElement('div');
        card.className = `mod-card${mod.id === currentModuleId ? ' active' : ''}${mod.enabled === false ? ' disabled' : ''}`;
        card.innerHTML = `
            <div class="mod-ico">${esc(mod.icon || '📦')}</div>
            <div>
                <div class="mod-name">${esc(displayName)}</div>
                <div class="mod-desc">${esc(displayDesc)}</div>
            </div>
        `;
        card.addEventListener('click', () => {
            if (mod.enabled === false) return;
            closeDrawer();
            navigateToModule(mod.id);
        });
        moduleList.appendChild(card);
    });
}

function openAddModuleModal() {
    injectLauncherStyles();
    const existing = document.getElementById('airaAddModModal');
    if (existing) existing.remove();

    const mask = document.createElement('div');
    mask.id = 'airaAddModModal';
    mask.className = 'yh-modal-mask';

    function renderModalBody() {
        const customs = loadCustomModules();
        mask.innerHTML = `
            <div class="yh-modal-sheet">
                <div class="yh-modal-head">
                    <h3>＋ ${esc(ui('modalTitle'))}</h3>
                    <button type="button" class="yh-modal-close" id="yhModClose">✕</button>
                </div>

                <div style="font-size:0.9rem;font-weight:700;color:#f3e6bf;">${esc(ui('addQuick'))}</div>
                <div class="yh-form-group">
                    <label for="yhModName">${esc(ui('nameLabel'))}</label>
                    <input id="yhModName" class="yh-input" type="text" maxlength="16" placeholder="${esc(ui('namePlaceholder'))}" />
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.6rem;">
                    <div class="yh-form-group">
                        <label for="yhModIcon">${esc(ui('iconLabel'))}</label>
                        <input id="yhModIcon" class="yh-input" type="text" maxlength="4" value="📦" />
                    </div>
                    <div class="yh-form-group">
                        <label for="yhModTheme">${esc(ui('themeLabel'))}</label>
                        <select id="yhModTheme" class="yh-select">
                            <option value="platinum">${esc(ui('themePlatinum'))}</option>
                            <option value="sky" selected>${esc(ui('themeSky'))}</option>
                            <option value="sapphire">${esc(ui('themeSapphire'))}</option>
                        </select>
                    </div>
                </div>
                <div class="yh-form-group">
                    <label for="yhModDesc">${esc(ui('descLabel'))}</label>
                    <input id="yhModDesc" class="yh-input" type="text" maxlength="40" />
                </div>
                <div class="yh-form-group">
                    <label for="yhModUrl">${esc(ui('urlLabel'))}</label>
                    <input id="yhModUrl" class="yh-input" type="text" placeholder="${esc(ui('urlPlaceholder'))}" />
                </div>
                <button type="button" class="yh-btn-primary" id="yhModAddBtn">＋ ${esc(ui('btnAdd'))}</button>

                <div style="font-size:0.86rem;font-weight:700;color:#cbd5e1;margin-top:0.25rem;">${esc(ui('customList'))}</div>
                <div style="display:flex;flex-direction:column;gap:0.4rem;">
                    ${customs.length
                ? customs.map((m) => `
                            <div class="yh-custom-item">
                                <span>${esc(m.icon || '📦')} ${esc(m.name)}</span>
                                <button type="button" class="yh-del-btn" data-del-id="${esc(m.id)}">${esc(ui('btnRemove'))}</button>
                            </div>
                        `).join('')
                : `<div style="font-size:0.82rem;color:#64748b;">${esc(ui('noCustom'))}</div>`}
                </div>

                <div class="yh-dev-box">
                    <strong style="color:#cbd5e1;">${esc(ui('devHintTitle'))}</strong>\n${esc(ui('devHintBody'))}
                </div>
            </div>
        `;

        mask.querySelector('#yhModClose').addEventListener('click', () => mask.remove());
        mask.querySelector('#yhModAddBtn').addEventListener('click', () => {
            const name = mask.querySelector('#yhModName').value.trim();
            if (!name) {
                alert(ui('nameRequired'));
                mask.querySelector('#yhModName').focus();
                return;
            }
            const rawUrl = mask.querySelector('#yhModUrl').value.trim();
            const safeUrl = sanitizeUrl(rawUrl);
            if (rawUrl && !safeUrl) {
                alert(ui('invalidUrl'));
                return;
            }
            const icon = mask.querySelector('#yhModIcon').value.trim() || '📦';
            const theme = mask.querySelector('#yhModTheme').value;
            const desc = mask.querySelector('#yhModDesc').value.trim();
            const next = [...loadCustomModules(), {
                id: `custom-${Date.now()}`,
                name,
                icon,
                desc,
                tileTheme: theme,
                url: safeUrl,
                isCustom: true,
                enabled: true
            }];
            saveCustomModules(next);
            renderHome();
            renderModuleList();
            renderModalBody();
        });

        mask.querySelectorAll('[data-del-id]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const delId = btn.dataset.delId;
                const list = loadCustomModules();
                const target = list.find((m) => m.id === delId);
                if (!target) return;
                if (!confirm(ui('removeConfirm', { name: target.name }))) return;
                saveCustomModules(list.filter((m) => m.id !== delId));
                renderHome();
                renderModuleList();
                renderModalBody();
            });
        });
    }

    mask.addEventListener('click', (e) => {
        if (e.target === mask) mask.remove();
    });
    renderModalBody();
    document.body.appendChild(mask);
}

function renderHome() {
    injectLauncherStyles();
    cleanupCurrent();
    currentModuleId = 'home';
    document.body.classList.add('is-home');

    const st = getSettings();
    const allMods = getAllModules();

    appRoot.innerHTML = `
        <main class="yh-home">
            <div class="yh-brand-name" data-app-name>${esc(st.appName)}</div>

            <section class="yh-grid" aria-label="Modules">
                ${allMods.map((mod, idx) => {
        const theme = THEME_CYCLE.includes(mod.tileTheme) ? mod.tileTheme : THEME_CYCLE[idx % THEME_CYCLE.length];
        const label = getModuleName(mod.id, mod.name);
        return `
                        <button type="button" class="yh-tile theme-${theme}" data-mod-id="${esc(mod.id)}">
                            <span class="yh-tile-ico" aria-hidden="true">${esc(mod.icon || '📦')}</span>
                            <span class="yh-tile-name">${esc(label)}</span>
                        </button>
                    `;
    }).join('')}

                <button type="button" class="yh-tile theme-gold" id="yhTileAdd" aria-label="${esc(ui('add'))}">
                    <svg class="yh-plus-svg" width="56" height="56" viewBox="0 0 64 64" fill="none" stroke="#4a3b1f" stroke-width="3.2" stroke-linecap="round" aria-hidden="true">
                        <line x1="32" y1="12" x2="32" y2="52" />
                        <line x1="12" y1="32" x2="52" y2="32" />
                    </svg>
                </button>
            </section>

            <div class="yh-hint">${esc(ui('hint'))}</div>
        </main>
    `;

    appRoot.querySelectorAll('[data-mod-id]').forEach((btn) => {
        btn.addEventListener('click', () => navigateToModule(btn.dataset.modId));
    });
    appRoot.querySelector('#yhTileAdd').addEventListener('click', openAddModuleModal);
}

function renderPlaceholderView(title, icon, message, linkUrl = '') {
    injectLauncherStyles();
    appRoot.innerHTML = `
        <section class="view active">
            <header class="topbar">
                <button type="button" class="icon-btn" id="yhPhMenu">☰</button>
                <div class="topbar-title">${esc(title)}</div>
                <button type="button" class="icon-btn" id="yhPhHome" title="${esc(ui('home'))}">🏠</button>
            </header>
            <div class="yh-placeholder">
                <div class="yh-placeholder-ico">${esc(icon || '📦')}</div>
                <div style="font-size:1.15rem;font-weight:700;">${esc(title)}</div>
                <div style="font-size:0.92rem;color:#64748b;line-height:1.55;">${esc(message)}</div>
                ${linkUrl ? `<a class="yh-placeholder-btn" href="${esc(linkUrl)}" target="_blank" rel="noopener noreferrer">${esc(ui('openLink'))}</a>` : ''}
                <button type="button" class="yh-placeholder-btn" id="yhPhBack" style="background:#334155;">${esc(ui('backHome'))}</button>
            </div>
        </section>
    `;
    appRoot.querySelector('#yhPhMenu').addEventListener('click', openDrawer);
    appRoot.querySelector('#yhPhHome').addEventListener('click', goHome);
    appRoot.querySelector('#yhPhBack').addEventListener('click', goHome);
}

async function loadModule(modId) {
    const target = getAllModules().find((m) => m.id === modId);
    if (!target) {
        renderHome();
        return;
    }

    cleanupCurrent();
    currentModuleId = target.id;
    document.body.classList.remove('is-home');
    appRoot.innerHTML = '';

    // 1. 使用者在「＋」新增的自訂方塊
    if (target.isCustom) {
        if (target.url) {
            const safe = sanitizeUrl(target.url);
            if (safe) {
                window.open(safe, '_blank', 'noopener,noreferrer');
                renderHome();
                return;
            }
        }
        renderPlaceholderView(
            target.name,
            target.icon,
            target.desc || ui('placeholderNote')
        );
        return;
    }

    // 2. 內建模組或透過 core/config.js 新增的正式 JS 模組
    try {
        let mountFn = STATIC_MOUNTS[target.id];
        if (!mountFn && target.entry) {
            const mod = await import(target.entry);
            mountFn = mod.mount;
        }
        if (typeof mountFn !== 'function') throw new Error('Missing mount() export');

        const maybeCleanup = await mountFn(appRoot, {
            openModuleSwitcher: openDrawer,
            goHome
        });
        if (typeof maybeCleanup === 'function') currentCleanup = maybeCleanup;
    } catch (err) {
        console.error('Module load error:', err);
        renderPlaceholderView(
            ui('loadErr', { id: target.id }),
            '⚠️',
            ui('loadErrDesc')
        );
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
    renderModuleList();
    if (currentModuleId === 'home') renderHome();
});

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => { });
    });
}

injectLauncherStyles();
applySettings();
syncFromHash();