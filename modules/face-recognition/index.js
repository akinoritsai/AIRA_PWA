// modules/face-recognition/index.js - 人臉辨識模組入口（三分頁外殼：辨識 / 名單 / 紀錄）
import { iconSvg } from '../../core/icons.js';
import { getModuleName } from '../../core/settings/settings.js';
import { getRecordsByModule, saveRecord, deleteRecord } from '../../core/storage.js';
import { ensureEngine, getEngineInfo } from './engine.js';
import { mountDirectory } from './directory.js';

const MODULE_ID = 'face-recognition';
const PERSON_STORE_ID = 'face-person';
const MEETING_STORE_ID = 'face-meeting';
const LOG_STORE_ID = 'face-log';
const SETTINGS_KEY = 'aira_face_settings_v1';

const DEFAULT_PREFS = {
    threshold: 0.66,      // 辨識門檻（0.60 寬鬆 / 0.66 標準 / 0.72 嚴格）
    minMargin: 0.05,      // 第一與第二名最小差距
    spoofMode: 'strict',  // 'strict' | 'standard' | 'off'
    requireBlink: false,  // 考勤模式是否強制眨眼一次
    cooldownSec: 180,     // 考勤同動作防重複冷卻（秒）
    soundEnabled: true
};

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function pad(n) {
    return String(n).padStart(2, '0');
}

function toDateStr(d = new Date()) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toTimeStr(d = new Date()) {
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function loadPrefs() {
    try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : { ...DEFAULT_PREFS };
    } catch {
        return { ...DEFAULT_PREFS };
    }
}

function savePrefs(prefs) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...DEFAULT_PREFS, ...prefs }));
}

function injectFaceStyles() {
    if (document.getElementById('frModuleStyles')) return;
    const style = document.createElement('style');
    style.id = 'frModuleStyles';
    style.textContent = `
        :root {
            --fr-bg: #f8fafc;
            --fr-card: #ffffff;
            --fr-ink: #0f172a;
            --fr-ink-soft: #475569;
            --fr-muted: #64748b;
            --fr-line: #e2e8f0;
            --fr-line-soft: #f1f5f9;
            --fr-primary: #0f766e;
            --fr-primary-hover: #0d5f59;
            --fr-primary-soft: #f0fdfa;
            --fr-blue: #2563eb;
            --fr-blue-soft: #eff6ff;
            --fr-amber: #b45309;
            --fr-amber-soft: #fffbeb;
            --fr-danger: #dc2626;
            --fr-danger-soft: #fef2f2;
        }
        .fr-root {
            width: 100%;
            max-width: 100%;
            min-height: 100dvh;
            background: var(--fr-bg);
            color: var(--fr-ink);
            display: flex;
            flex-direction: column;
            overflow-x: clip;
            box-sizing: border-box;
        }
        .fr-root *, .fr-root *::before, .fr-root *::after,
        .fr-overlay *, .fr-overlay *::before, .fr-overlay *::after,
        .fr-modal *, .fr-modal *::before, .fr-modal *::after {
            box-sizing: border-box;
        }

        .fr-header {
            position: sticky;
            top: 0;
            z-index: 30;
            background: rgba(255, 255, 255, 0.96);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            border-bottom: 1px solid var(--fr-line);
            padding: calc(0.65rem + env(safe-area-inset-top)) 1rem 0.7rem;
        }
        .fr-header-inner {
            max-width: 960px;
            margin: 0 auto;
            display: flex;
            flex-direction: column;
            gap: 0.65rem;
        }
        .fr-header-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            min-width: 0;
        }
        .fr-header-left {
            display: flex;
            align-items: center;
            gap: 0.55rem;
            min-width: 0;
        }
        .fr-title {
            font-size: 1.12rem;
            font-weight: 800;
            color: var(--fr-ink);
            letter-spacing: 0.01em;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .fr-engine-badge {
            display: inline-flex;
            align-items: center;
            gap: 0.32rem;
            padding: 0.24rem 0.6rem;
            border-radius: 999px;
            font-size: 0.74rem;
            font-weight: 700;
            background: var(--fr-line-soft);
            color: var(--fr-ink-soft);
            white-space: nowrap;
        }
        .fr-engine-badge.ready {
            background: var(--fr-primary-soft);
            color: var(--fr-primary);
            border: 1px solid #99f6e4;
        }
        .fr-engine-badge.err {
            background: var(--fr-danger-soft);
            color: var(--fr-danger);
        }

        .fr-icon-btn {
            width: 2.2rem;
            height: 2.2rem;
            border-radius: 999px;
            border: 1px solid var(--fr-line);
            background: var(--fr-card);
            color: var(--fr-ink);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            padding: 0;
        }
        .fr-icon-btn:hover { background: var(--fr-line-soft); }

        .fr-tabs {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 0.25rem;
            background: var(--fr-line-soft);
            border-radius: 0.72rem;
            padding: 0.22rem;
        }
        .fr-tab {
            border: none;
            background: transparent;
            color: var(--fr-muted);
            padding: 0.48rem 0.4rem;
            border-radius: 0.56rem;
            font-size: 0.88rem;
            font-weight: 600;
            font-family: inherit;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 0.35rem;
            cursor: pointer;
            white-space: nowrap;
        }
        .fr-tab.active {
            background: var(--fr-card);
            color: var(--fr-primary);
            font-weight: 700;
            box-shadow: 0 1px 4px rgba(15, 23, 42, 0.08);
        }

        .fr-main {
            flex: 1;
            width: 100%;
            max-width: 960px;
            margin: 0 auto;
            padding: 1rem 1rem calc(2.5rem + env(safe-area-inset-bottom));
            display: flex;
            flex-direction: column;
            gap: 1rem;
            min-width: 0;
        }
        @media (min-width: 768px) {
            .fr-header { padding: 0.85rem 2rem 0.8rem; }
            .fr-main { padding: 1.35rem 2rem 2.5rem; gap: 1.15rem; }
            .fr-mobile-only { display: none !important; }
        }

        /* AI 載入進度條橫幅 */
        .fr-loader-bar {
            background: var(--fr-card);
            border: 1px solid var(--fr-line);
            border-radius: 0.9rem;
            padding: 0.85rem 1rem;
            display: none;
            flex-direction: column;
            gap: 0.5rem;
        }
        .fr-loader-bar.show { display: flex; }
        .fr-progress-track {
            width: 100%;
            height: 0.45rem;
            border-radius: 999px;
            background: var(--fr-line-soft);
            overflow: hidden;
        }
        .fr-progress-fill {
            height: 100%;
            background: linear-gradient(90deg, #0f766e, #14b8a6);
            border-radius: 999px;
            transition: width 0.25s ease;
        }

        /* 通用按鈕、卡片、表單 */
        .fr-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 0.35rem;
            border: 1px solid var(--fr-line);
            background: var(--fr-card);
            color: var(--fr-ink);
            border-radius: 0.65rem;
            padding: 0.5rem 0.85rem;
            font-size: 0.86rem;
            font-weight: 600;
            font-family: inherit;
            cursor: pointer;
            white-space: nowrap;
            transition: background 0.14s, border-color 0.14s;
        }
        .fr-btn:hover { background: var(--fr-line-soft); }
        .fr-btn:disabled { opacity: 0.55; cursor: not-allowed; }
        .fr-btn.primary {
            background: var(--fr-primary);
            border-color: var(--fr-primary);
            color: #ffffff;
        }
        .fr-btn.primary:hover { background: var(--fr-primary-hover); }
        .fr-btn.soft {
            background: var(--fr-primary-soft);
            border-color: #99f6e4;
            color: var(--fr-primary);
        }
        .fr-btn.danger {
            background: var(--fr-danger-soft);
            border-color: #fecaca;
            color: var(--fr-danger);
        }
        .fr-btn.sm { padding: 0.36rem 0.65rem; font-size: 0.8rem; border-radius: 0.55rem; }

        .fr-card {
            background: var(--fr-card);
            border: 1px solid var(--fr-line);
            border-radius: 0.95rem;
            padding: 1rem;
            display: flex;
            flex-direction: column;
            gap: 0.75rem;
            box-shadow: 0 2px 8px rgba(15, 23, 42, 0.03);
        }
        .fr-pill {
            display: inline-flex;
            align-items: center;
            gap: 0.25rem;
            padding: 0.15rem 0.52rem;
            border-radius: 999px;
            font-size: 0.73rem;
            font-weight: 700;
            background: var(--fr-line-soft);
            color: var(--fr-ink-soft);
        }
        .fr-pill.ok { background: var(--fr-primary-soft); color: var(--fr-primary); border: 1px solid #99f6e4; }
        .fr-pill.warn { background: var(--fr-amber-soft); color: var(--fr-amber); border: 1px solid #fde68a; }
        .fr-pill.blue { background: var(--fr-blue-soft); color: var(--fr-blue); border: 1px solid #bfdbfe; }

        .fr-empty {
            background: var(--fr-card);
            border: 1px dashed #cbd5e1;
            border-radius: 1rem;
            padding: 2.3rem 1.2rem;
            text-align: center;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 0.65rem;
            color: var(--fr-muted);
        }
        .fr-empty-title { font-size: 1rem; font-weight: 700; color: var(--fr-ink); }
        .fr-empty-sub { font-size: 0.84rem; line-height: 1.55; max-width: 360px; }

        .fr-field {
            display: flex;
            flex-direction: column;
            gap: 0.3rem;
            width: 100%;
            min-width: 0;
        }
        .fr-field label { font-size: 0.8rem; font-weight: 700; color: var(--fr-ink-soft); }
        .fr-input, .fr-select {
            width: 100%;
            max-width: 100%;
            min-width: 0;
            border: 1px solid var(--fr-line);
            background: var(--fr-bg);
            color: var(--fr-ink);
            border-radius: 0.65rem;
            padding: 0.6rem 0.75rem;
            font-size: 0.94rem;
            font-family: inherit;
            outline: none;
        }
        .fr-input:focus, .fr-select:focus { background: var(--fr-card); border-color: var(--fr-primary); }
        .fr-grid-2 {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 0.65rem;
        }

        /* 全頁覆蓋層（與旅遊模組相同，不透明實色、零溢出） */
        .fr-overlay {
            position: fixed;
            inset: 0;
            z-index: 1200;
            background: var(--fr-bg);
            color: var(--fr-ink);
            display: flex;
            flex-direction: column;
            overflow: hidden;
        }
        .fr-overlay-panel {
            width: 100%;
            height: 100%;
            background: var(--fr-bg);
            color: var(--fr-ink);
            display: flex;
            flex-direction: column;
            min-width: 0;
        }
        @media (min-width: 768px) {
            .fr-overlay {
                background: rgba(15, 23, 42, 0.5);
                backdrop-filter: blur(4px);
                align-items: center;
                justify-content: center;
                padding: 1.5rem;
            }
            .fr-overlay-panel {
                width: 100%;
                max-width: 660px;
                height: auto;
                max-height: 90vh;
                border-radius: 1.1rem;
                overflow: hidden;
                box-shadow: 0 24px 60px rgba(0, 0, 0, 0.25);
            }
        }
        .fr-overlay-head {
            background: var(--fr-card);
            border-bottom: 1px solid var(--fr-line);
            padding: calc(0.75rem + env(safe-area-inset-top)) 1rem 0.75rem;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex-shrink: 0;
        }
        @media (min-width: 768px) {
            .fr-overlay-head { padding: 0.85rem 1.25rem; }
        }
        .fr-overlay-body {
            flex: 1;
            overflow-y: auto;
            overflow-x: hidden;
            padding: 1rem 1rem calc(2rem + env(safe-area-inset-bottom));
            display: flex;
            flex-direction: column;
            gap: 0.9rem;
        }

        .fr-toast {
            position: fixed;
            left: 50%;
            bottom: calc(2rem + env(safe-area-inset-bottom));
            transform: translate(-50%, 16px);
            z-index: 1500;
            background: #0f172a;
            color: #ffffff;
            padding: 0.62rem 1.1rem;
            border-radius: 999px;
            font-size: 0.85rem;
            font-weight: 600;
            box-shadow: 0 10px 26px rgba(15, 23, 42, 0.28);
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.18s, transform 0.18s;
            max-width: calc(100% - 2rem);
            text-align: center;
        }
        .fr-toast.show { opacity: 1; transform: translate(-50%, 0); }
    `;
    document.head.appendChild(style);
}

export async function mount(container, ctx = {}) {
    injectFaceStyles();
    const { openModuleSwitcher, goHome } = ctx;

    const state = {
        activeTab: 'directory',
        people: [],
        meetings: [],
        logs: [],
        prefs: loadPrefs()
    };

    let activeCleanup = null;
    let toastTimer = null;

    container.innerHTML = `
        <div class="fr-root">
            <header class="fr-header">
                <div class="fr-header-inner">
                    <div class="fr-header-row">
                        <div class="fr-header-left">
                            <button type="button" class="fr-icon-btn fr-mobile-only" id="frBackHome" title="返回總覽" aria-label="返回總覽">
                                ${iconSvg('chevronLeft', 19)}
                            </button>
                            <div class="fr-title" id="frModuleTitle">${esc(getModuleName(MODULE_ID, '人臉辨識'))}</div>
                        </div>
                        <div style="display:flex;align-items:center;gap:0.45rem;">
                            <span class="fr-engine-badge" id="frEngineBadge">
                                ${iconSvg('shield', 13)}
                                <span>AI 待命</span>
                            </span>
                            <button type="button" class="fr-icon-btn fr-mobile-only" id="frSwitchMod" title="切換模組" aria-label="切換模組">
                                ${iconSvg('grid', 17)}
                            </button>
                        </div>
                    </div>
                    <div class="fr-tabs" role="tablist" aria-label="人臉辨識功能分頁">
                        <button type="button" class="fr-tab" role="tab" data-tab="scanner">
                            ${iconSvg('scan', 16)}
                            <span>刷卡簽到</span>
                        </button>
                        <button type="button" class="fr-tab active" role="tab" data-tab="directory">
                            ${iconSvg('users', 16)}
                            <span>人員名單</span>
                        </button>
                        <button type="button" class="fr-tab" role="tab" data-tab="history">
                            ${iconSvg('list', 16)}
                            <span>出勤紀錄</span>
                        </button>
                    </div>
                </div>
            </header>

            <main class="fr-main">
                <div class="fr-loader-bar" id="frLoaderBar">
                    <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.82rem;font-weight:700;color:var(--fr-ink-soft);">
                        <span id="frLoaderText">正在載入本機 AI 模型...</span>
                        <span id="frLoaderPct" style="font-variant-numeric:tabular-nums;">0%</span>
                    </div>
                    <div class="fr-progress-track">
                        <div class="fr-progress-fill" id="frLoaderFill" style="width:0%;"></div>
                    </div>
                </div>
                <div id="frStage" style="display:flex;flex-direction:column;gap:1rem;min-width:0;"></div>
            </main>

            <div class="fr-toast" id="frToast" role="status" aria-live="polite"></div>
        </div>
    `;

    const rootEl = container.querySelector('.fr-root');
    const stageEl = rootEl.querySelector('#frStage');
    const badgeEl = rootEl.querySelector('#frEngineBadge');
    const loaderBar = rootEl.querySelector('#frLoaderBar');
    const loaderText = rootEl.querySelector('#frLoaderText');
    const loaderPct = rootEl.querySelector('#frLoaderPct');
    const loaderFill = rootEl.querySelector('#frLoaderFill');
    const toastEl = rootEl.querySelector('#frToast');

    function showToast(msg) {
        if (!toastEl) return;
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2800);
    }

    function updateEngineBadge(status, label) {
        badgeEl.className = `fr-engine-badge${status === 'ready' ? ' ready' : status === 'err' ? ' err' : ''}`;
        badgeEl.querySelector('span').textContent = label;
    }

    async function bootEngine() {
        const info = getEngineInfo();
        if (info.ready) {
            updateEngineBadge('ready', `本機 AI 就緒`);
            loaderBar.classList.remove('show');
            return true;
        }
        loaderBar.classList.add('show');
        try {
            await ensureEngine(({ percent, text }) => {
                loaderText.textContent = text;
                loaderPct.textContent = `${percent}%`;
                loaderFill.style.width = `${percent}%`;
                updateEngineBadge('loading', `載入中 ${percent}%`);
            });
            updateEngineBadge('ready', '本機 AI 就緒');
            setTimeout(() => loaderBar.classList.remove('show'), 450);
            return true;
        } catch (err) {
            console.error('Face AI engine load error:', err);
            updateEngineBadge('err', '模型載入失敗');
            loaderText.textContent = `模型載入失敗：${err?.message || err}（請確認 models/human/ 已下載且 Web.config 已允許 .bin）`;
            loaderPct.textContent = '錯誤';
            return false;
        }
    }

    async function reloadData() {
        const [people, meetings, logs] = await Promise.all([
            getRecordsByModule(PERSON_STORE_ID),
            getRecordsByModule(MEETING_STORE_ID),
            getRecordsByModule(LOG_STORE_ID)
        ]);
        state.people = people.sort((a, b) => String(a.empNo || a.name || '').localeCompare(String(b.empNo || b.name || ''), 'zh-Hant'));
        state.meetings = meetings.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
        state.logs = logs.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
        return state;
    }

    const shared = {
        getState: () => state,
        reloadData,
        bootEngine,
        showToast,
        updatePrefs: (patch) => {
            state.prefs = { ...state.prefs, ...patch };
            savePrefs(state.prefs);
            return state.prefs;
        },
        savePerson: async (person) => {
            await saveRecord(PERSON_STORE_ID, {
                ...person,
                updatedAt: new Date().toISOString()
            });
            await reloadData();
        },
        deletePerson: async (id) => {
            await deleteRecord(id);
            await reloadData();
        },
        saveMeeting: async (meeting) => {
            await saveRecord(MEETING_STORE_ID, meeting);
            await reloadData();
        },
        deleteMeeting: async (id) => {
            await deleteRecord(id);
            await reloadData();
        },
        saveFaceLog: async (log) => {
            await saveRecord(LOG_STORE_ID, log);
            await reloadData();
        },
        deleteFaceLog: async (id) => {
            await deleteRecord(id);
            await reloadData();
        },
        switchTab: (tab) => activateTab(tab),
        utils: { esc, pad, toDateStr, toTimeStr }
    };

    async function activateTab(tab) {
        state.activeTab = tab;
        rootEl.querySelectorAll('.fr-tab').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.tab === tab);
        });

        if (typeof activeCleanup === 'function') {
            try { activeCleanup(); } catch { /* ignore */ }
            activeCleanup = null;
        }
        stageEl.innerHTML = '';
        await reloadData();

        if (tab === 'directory') {
            const res = await mountDirectory(stageEl, shared);
            activeCleanup = res?.cleanup || null;
            return;
        }

        if (tab === 'scanner') {
            try {
                const mod = await import('./scanner.js');
                const res = await mod.mountScanner(stageEl, shared);
                activeCleanup = typeof res === 'function' ? res : (res?.cleanup || null);
            } catch {
                stageEl.innerHTML = `
                    <div class="fr-empty">
                        <div style="color:var(--fr-primary);">${iconSvg('scan', 32)}</div>
                        <div class="fr-empty-title">刷卡簽到（Phase 2 施工項目）</div>
                        <div class="fr-empty-sub">請先在「人員名單」建立 1～2 位測試人員特徵，接著放入 <code>scanner.js</code> 即可啟用即時刷卡與會議簽到。</div>
                        <button type="button" class="fr-btn primary" id="frGoDir">先去建立人員名單</button>
                    </div>
                `;
                stageEl.querySelector('#frGoDir')?.addEventListener('click', () => activateTab('directory'));
            }
            return;
        }

        if (tab === 'history') {
            try {
                const mod = await import('./history.js');
                const res = await mod.mountHistory(stageEl, shared);
                activeCleanup = typeof res === 'function' ? res : (res?.cleanup || null);
            } catch {
                stageEl.innerHTML = `
                    <div class="fr-empty">
                        <div style="color:var(--fr-primary);">${iconSvg('list', 32)}</div>
                        <div class="fr-empty-title">出勤與會議紀錄（Phase 3 施工項目）</div>
                        <div class="fr-empty-sub">放入 <code>history.js</code> 後即啟用每日出勤表、會議未到名單統計與 Excel CSV 匯出。</div>
                    </div>
                `;
            }
        }
    }

    rootEl.querySelector('#frBackHome').addEventListener('click', () => {
        if (typeof goHome === 'function') goHome();
    });
    rootEl.querySelector('#frSwitchMod').addEventListener('click', () => {
        if (typeof openModuleSwitcher === 'function') openModuleSwitcher();
    });
    rootEl.querySelectorAll('.fr-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
            if (btn.dataset.tab !== state.activeTab) activateTab(btn.dataset.tab);
        });
    });

    const onSettingsChanged = () => {
        const titleEl = rootEl.querySelector('#frModuleTitle');
        if (titleEl) titleEl.textContent = getModuleName(MODULE_ID, '人臉辨識');
    };
    window.addEventListener('app:settings-changed', onSettingsChanged);

    await reloadData();
    // 若已有人員資料優先切到辨識，否則先停在名單頁引導建檔
    const initialTab = state.people.length > 0 ? 'scanner' : 'directory';
    await activateTab(initialTab);
    // 背景預載自託管 AI 模型，進入辨識或建檔時零等待
    bootEngine();

    return () => {
        if (typeof activeCleanup === 'function') activeCleanup();
        window.removeEventListener('app:settings-changed', onSettingsChanged);
        clearTimeout(toastTimer);
    };
}