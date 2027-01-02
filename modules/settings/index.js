// modules/settings/index.js - 商業級分層系統設定（主目錄 + 子頁編輯）
import {
    DEFAULT_SETTINGS,
    getSettings,
    getIconUrl,
    previewFontSize,
    saveSettings,
    resetSettings,
    exportSettingsJson,
    importSettingsJson
} from '../../core/settings/settings.js';
import { t } from '../../core/i18n.js';
import { iconSvg } from '../../core/icons.js';

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function fontLabel(px) {
    if (px <= 14) return t('settings.fontSize.sm');
    if (px <= 17) return t('settings.fontSize.md');
    if (px <= 20) return t('settings.fontSize.lg');
    return t('settings.fontSize.xl');
}

function langLabel(code) {
    if (code === 'en') return 'English';
    if (code === 'ja') return '日本語';
    return '繁體中文';
}

function authLabel(mode) {
    return t(`settings.auth.${mode}`, mode);
}

function resizeToSquarePng(file, size = 192) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            try {
                const side = Math.min(img.width, img.height);
                const sx = (img.width - side) / 2;
                const sy = (img.height - side) / 2;
                const canvas = document.createElement('canvas');
                canvas.width = size;
                canvas.height = size;
                canvas.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, size, size);
                resolve(canvas.toDataURL('image/png'));
            } catch (e) {
                reject(e);
            } finally {
                URL.revokeObjectURL(url);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('IMAGE_LOAD_FAILED'));
        };
        img.src = url;
    });
}

function injectSettingsStyles() {
    if (document.getElementById('stgScopedStyles')) return;
    const style = document.createElement('style');
    style.id = 'stgScopedStyles';
    style.textContent = `
        .stg-page { display: flex; flex-direction: column; min-height: 100dvh; background: #f8fafc; }
        .stg-body {
            width: 100%; max-width: 820px; margin: 0 auto;
            padding: 1rem 1rem calc(5.5rem + env(safe-area-inset-bottom));
            display: flex; flex-direction: column; gap: 1rem;
        }
        @media (min-width: 768px) {
            .stg-body { padding: 1.5rem 2rem 2.5rem; }
        }
        .stg-group-label {
            font-size: 0.82rem; font-weight: 700; color: #64748b;
            letter-spacing: 0.04em; padding: 0 0.25rem; margin-bottom: -0.45rem;
        }
        .stg-list {
            background: #ffffff; border: 1px solid #e2e8f0; border-radius: 0.9rem; overflow: hidden;
        }
        .stg-row {
            width: 100%; border: none; border-bottom: 1px solid #f1f5f9; background: #ffffff;
            padding: 0.95rem 1.05rem; display: flex; align-items: center; gap: 0.85rem;
            cursor: pointer; text-align: left; font-family: inherit; transition: background 0.12s;
        }
        .stg-row:last-child { border-bottom: none; }
        .stg-row:hover { background: #f8fafc; }
        .stg-row-ico {
            width: 2.25rem; height: 2.25rem; border-radius: 0.6rem; flex-shrink: 0;
            background: #f1f5f9; color: #334155; display: grid; place-items: center;
        }
        .stg-row-ico.accent { background: #eff6ff; color: #2563eb; }
        .stg-row-main { flex: 1; min-width: 0; }
        .stg-row-title { font-size: 0.96rem; font-weight: 600; color: #0f172a; }
        .stg-row-sub { font-size: 0.8rem; color: #64748b; margin-top: 0.1rem; }
        .stg-row-val {
            font-size: 0.86rem; color: #64748b; max-width: 42%;
            overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        }
        .stg-row-chev { color: #94a3b8; display: flex; align-items: center; }

        .stg-card {
            background: #ffffff; border: 1px solid #e2e8f0; border-radius: 0.9rem;
            padding: 1.15rem; display: flex; flex-direction: column; gap: 0.9rem;
        }
        .stg-field { display: flex; flex-direction: column; gap: 0.4rem; }
        .stg-field label { font-size: 0.9rem; font-weight: 600; color: #334155; }
        .stg-inline { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
        .stg-input, .stg-select {
            width: 100%; padding: 0.6rem 0.75rem; font-size: 0.95rem;
            border: 1px solid #cbd5e1; border-radius: 0.6rem; background: #fff; color: #0f172a;
        }
        .stg-range { width: 100%; accent-color: #2563eb; height: 2rem; }
        .stg-preview {
            background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 0.65rem;
            padding: 0.85rem 0.95rem; line-height: 1.55; color: #0f172a;
        }
        .stg-hint { margin: 0; font-size: 0.82rem; color: #64748b; line-height: 1.5; }
        .stg-btn {
            padding: 0.55rem 0.95rem; font-size: 0.88rem; font-weight: 600;
            border: 1px solid #cbd5e1; background: #f8fafc; color: #1e293b;
            border-radius: 0.6rem; cursor: pointer; white-space: nowrap;
        }
        .stg-btn:hover { background: #f1f5f9; }
        .stg-btn-primary { background: #2563eb; border-color: #2563eb; color: #ffffff; }
        .stg-btn-primary:hover { background: #1d4ed8; }
        .stg-btn-danger { color: #b91c1c; border-color: #fecaca; background: #fef2f2; }
        .stg-icon-box {
            width: 4rem; height: 4rem; border-radius: 0.9rem; object-fit: cover; border: 1px solid #cbd5e1;
        }
        .stg-radio-item {
            width: 100%; border: 1px solid #e2e8f0; border-radius: 0.7rem; background: #fff;
            padding: 0.85rem 1rem; display: flex; align-items: center; justify-content: space-between;
            cursor: pointer; font-family: inherit; font-size: 0.96rem; font-weight: 600; color: #0f172a;
        }
        .stg-radio-item.active { border-color: #2563eb; background: #eff6ff; color: #1d4ed8; }
        .stg-toast {
            position: fixed; bottom: 5.2rem; left: 50%; transform: translateX(-50%);
            background: #0f172a; color: #fff; padding: 0.5rem 1rem; border-radius: 999px;
            font-size: 0.85rem; opacity: 0; pointer-events: none; transition: opacity 0.2s; z-index: 120;
        }
        .stg-toast.show { opacity: 1; }
    `;
    document.head.appendChild(style);
}

export async function mount(container, { navigateTo } = {}) {
    injectSettingsStyles();

    let activeSub = null; // null | 'font' | 'lang' | 'brand' | 'data' | 'advanced'
    let toastTimer = null;

    function showToast(msg) {
        const el = container.querySelector('#stgToast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
    }

    function saveFeedback(patch) {
        const res = saveSettings(patch);
        showToast(res.ok ? t('settings.saved') : `${t('settings.saveErr')}${res.error}`);
        return res;
    }

    function renderMain(st) {
        container.innerHTML = `
            <section class="stg-page">
                <header class="aira-topbar">
                    <div class="aira-topbar-title">${esc(t('settings.title'))}</div>
                    <div class="aira-topbar-sub">${esc(st.appName)}</div>
                </header>

                <div class="stg-body">
                    <div class="stg-group-label">${esc(t('settings.sec.display'))}</div>
                    <div class="stg-list">
                        <button type="button" class="stg-row" data-sub="font">
                            <div class="stg-row-ico accent">${iconSvg('type', 18)}</div>
                            <div class="stg-row-main">
                                <div class="stg-row-title">${esc(t('settings.fontSize'))}</div>
                            </div>
                            <span class="stg-row-val">${st.fontSize}px · ${esc(fontLabel(st.fontSize))}</span>
                            <span class="stg-row-chev">${iconSvg('chevronRight', 18)}</span>
                        </button>
                        <button type="button" class="stg-row" data-sub="lang">
                            <div class="stg-row-ico accent">${iconSvg('globe', 18)}</div>
                            <div class="stg-row-main">
                                <div class="stg-row-title">${esc(t('settings.language'))}</div>
                            </div>
                            <span class="stg-row-val">${esc(langLabel(st.language))}</span>
                            <span class="stg-row-chev">${iconSvg('chevronRight', 18)}</span>
                        </button>
                    </div>

                    <div class="stg-group-label">${esc(t('settings.sec.workspace', '外觀與功能'))}</div>
                    <div class="stg-list">
                        <button type="button" class="stg-row" data-sub="brand">
                            <div class="stg-row-ico">${iconSvg('sparkles', 18)}</div>
                            <div class="stg-row-main">
                                <div class="stg-row-title">${esc(t('settings.sec.branding'))}</div>
                            </div>
                            <span class="stg-row-val">${esc(st.appName)}</span>
                            <span class="stg-row-chev">${iconSvg('chevronRight', 18)}</span>
                        </button>
                        <button type="button" class="stg-row" id="stgGoModMgr">
                            <div class="stg-row-ico">${iconSvg('grid', 18)}</div>
                            <div class="stg-row-main">
                                <div class="stg-row-title">${esc(t('module.module-manager', '功能管理'))}</div>
                                <div class="stg-row-sub">${esc(t('settings.goModMgrSub', '啟用或停用功能模組、自訂名稱'))}</div>
                            </div>
                            <span class="stg-row-chev">${iconSvg('chevronRight', 18)}</span>
                        </button>
                    </div>

                    <div class="stg-group-label">${esc(t('settings.sec.system', '資料與進階'))}</div>
                    <div class="stg-list">
                        <button type="button" class="stg-row" data-sub="data">
                            <div class="stg-row-ico">${iconSvg('database', 18)}</div>
                            <div class="stg-row-main">
                                <div class="stg-row-title">${esc(t('settings.sec.data'))}</div>
                            </div>
                            <span class="stg-row-val">JSON</span>
                            <span class="stg-row-chev">${iconSvg('chevronRight', 18)}</span>
                        </button>
                        <button type="button" class="stg-row" data-sub="advanced">
                            <div class="stg-row-ico">${iconSvg('shield', 18)}</div>
                            <div class="stg-row-main">
                                <div class="stg-row-title">${esc(t('settings.sec.advanced', '安全與企業驗證'))}</div>
                            </div>
                            <span class="stg-row-val">${esc(authLabel(st.auth.mode))}</span>
                            <span class="stg-row-chev">${iconSvg('chevronRight', 18)}</span>
                        </button>
                    </div>
                </div>
                <div id="stgToast" class="stg-toast"></div>
            </section>
        `;

        container.querySelectorAll('[data-sub]').forEach((btn) => {
            btn.addEventListener('click', () => {
                activeSub = btn.dataset.sub;
                render();
            });
        });

        const goModBtn = container.querySelector('#stgGoModMgr');
        if (goModBtn) {
            goModBtn.addEventListener('click', () => {
                if (typeof navigateTo === 'function') navigateTo('module-manager');
                else location.hash = '#module-manager';
            });
        }
    }

    function renderSub(st) {
        const titles = {
            font: t('settings.fontSize'),
            lang: t('settings.language'),
            brand: t('settings.sec.branding'),
            data: t('settings.sec.data'),
            advanced: t('settings.sec.advanced', '安全與企業驗證')
        };

        let innerHtml = '';

        if (activeSub === 'font') {
            innerHtml = `
                <div class="stg-card">
                    <div class="stg-inline" style="justify-content:space-between;">
                        <label for="stgFont" style="font-weight:700;color:#0f172a;">${esc(t('settings.fontSize'))}</label>
                        <strong id="stgFontBadge" style="color:#2563eb;">${st.fontSize}px（${esc(fontLabel(st.fontSize))}）</strong>
                    </div>
                    <input id="stgFont" class="stg-range" type="range" min="14" max="24" step="1" value="${st.fontSize}" />
                    <div class="stg-preview">${esc(t('settings.fontSize.preview'))}</div>
                    <p class="stg-hint">${esc(t('settings.fontSize.hint'))}</p>
                </div>
            `;
        } else if (activeSub === 'lang') {
            const opts = [
                { code: 'zh-TW', label: '繁體中文' },
                { code: 'en', label: 'English' },
                { code: 'ja', label: '日本語' }
            ];
            innerHtml = `
                <div class="stg-card" style="gap:0.65rem;">
                    ${opts.map((o) => `
                        <button type="button" class="stg-radio-item${st.language === o.code ? ' active' : ''}" data-lang="${o.code}">
                            <span>${esc(o.label)}</span>
                            <span>${st.language === o.code ? iconSvg('check', 18) : ''}</span>
                        </button>
                    `).join('')}
                </div>
            `;
        } else if (activeSub === 'brand') {
            innerHtml = `
                <div class="stg-card">
                    <div class="stg-field">
                        <label for="stgAppName">${esc(t('settings.appName'))}</label>
                        <div class="stg-inline" style="flex-wrap:nowrap;">
                            <input id="stgAppName" class="stg-input" type="text" maxlength="32" value="${esc(st.appName)}" />
                            <button type="button" id="stgSaveName" class="stg-btn stg-btn-primary">${esc(t('common.save', '儲存'))}</button>
                        </div>
                    </div>
                    <div class="stg-field">
                        <label>${esc(t('settings.appIcon'))}</label>
                        <div class="stg-inline">
                            <img id="stgIconPreview" class="stg-icon-box" src="${esc(getIconUrl())}" alt="icon" />
                            <label class="stg-btn">
                                ${esc(t('settings.appIcon.upload'))}
                                <input id="stgIconFile" type="file" accept="image/*" style="display:none;" />
                            </label>
                            <button type="button" id="stgIconReset" class="stg-btn">${esc(t('settings.appIcon.reset'))}</button>
                        </div>
                        <p class="stg-hint">${esc(t('settings.appIcon.hint'))}</p>
                    </div>
                </div>
            `;
        } else if (activeSub === 'data') {
            innerHtml = `
                <div class="stg-card">
                    <p class="stg-hint">${esc(t('settings.dataHint', '僅備份與還原介面偏好、語系及模組開關設定，不影響已儲存的旅遊與發票資料。'))}</p>
                    <div class="stg-inline">
                        <button type="button" id="stgExport" class="stg-btn stg-btn-primary">${esc(t('settings.export'))}</button>
                        <label class="stg-btn">
                            ${esc(t('settings.import'))}
                            <input id="stgImportFile" type="file" accept="application/json" style="display:none;" />
                        </label>
                    </div>
                </div>
                <div class="stg-card">
                    <div class="stg-inline" style="justify-content:space-between;">
                        <span class="stg-hint">${esc(t('settings.resetHint', '將介面字體、語系與模組狀態還原為初始預設值。'))}</span>
                        <button type="button" id="stgResetAll" class="stg-btn stg-btn-danger">${esc(t('settings.resetAll'))}</button>
                    </div>
                </div>
            `;
        } else if (activeSub === 'advanced') {
            const showServerFields = st.auth.mode !== 'local';
            innerHtml = `
                <div class="stg-card">
                    <div class="stg-field">
                        <label for="stgAuthMode">${esc(t('settings.auth.mode'))}</label>
                        <select id="stgAuthMode" class="stg-select">
                            <option value="local"${st.auth.mode === 'local' ? ' selected' : ''}>${esc(t('settings.auth.local'))}</option>
                            <option value="hr_id"${st.auth.mode === 'hr_id' ? ' selected' : ''}>${esc(t('settings.auth.hr_id'))}</option>
                            <option value="ad"${st.auth.mode === 'ad' ? ' selected' : ''}>${esc(t('settings.auth.ad'))}</option>
                            <option value="sso"${st.auth.mode === 'sso' ? ' selected' : ''}>${esc(t('settings.auth.sso'))}</option>
                        </select>
                    </div>
                    ${showServerFields ? `
                        <div class="stg-field">
                            <label for="stgApiUrl">${esc(t('settings.auth.apiUrl'))}</label>
                            <input id="stgApiUrl" class="stg-input" type="url" placeholder="https://your-server/AIRA_PWA/api" value="${esc(st.auth.apiBaseUrl)}" />
                        </div>
                        <div class="stg-field">
                            <label for="stgGraceDays">${esc(t('settings.auth.graceDays'))}</label>
                            <input id="stgGraceDays" class="stg-input" type="number" min="0" max="90" value="${Number(st.auth.offlineGraceDays || 7)}" />
                        </div>
                    ` : ''}
                    <label class="stg-inline" style="cursor:pointer;">
                        <input id="stgPin" type="checkbox"${st.auth.enableLocalPin ? ' checked' : ''} style="width:1.15rem;height:1.15rem;accent-color:#2563eb;" />
                        <span style="font-size:0.92rem;color:#334155;">${esc(t('settings.auth.pin'))}</span>
                    </label>
                    <p class="stg-hint">${esc(t('settings.auth.note'))}</p>
                </div>
            `;
        }

        container.innerHTML = `
            <section class="stg-page">
                <header class="aira-topbar">
                    <button type="button" class="aira-back-btn" id="stgBack">
                        ${iconSvg('chevronLeft', 18)}
                        <span>${esc(t('settings.title'))}</span>
                    </button>
                    <div class="aira-topbar-title">${esc(titles[activeSub] || t('settings.title'))}</div>
                    <div style="width:3.5rem;"></div>
                </header>
                <div class="stg-body">${innerHtml}</div>
                <div id="stgToast" class="stg-toast"></div>
            </section>
        `;

        const $ = (sel) => container.querySelector(sel);
        $('#stgBack').addEventListener('click', () => {
            activeSub = null;
            render();
        });

        if (activeSub === 'font') {
            const slider = $('#stgFont');
            const badge = $('#stgFontBadge');
            slider.addEventListener('input', () => {
                const px = previewFontSize(slider.value);
                badge.textContent = `${px}px（${fontLabel(px)}）`;
            });
            slider.addEventListener('change', () => saveFeedback({ fontSize: Number(slider.value) }));
        } else if (activeSub === 'lang') {
            container.querySelectorAll('[data-lang]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    saveFeedback({ language: btn.dataset.lang });
                    render();
                });
            });
        } else if (activeSub === 'brand') {
            const saveName = () => saveFeedback({ appName: $('#stgAppName').value.trim() || DEFAULT_SETTINGS.appName });
            $('#stgSaveName').addEventListener('click', saveName);
            $('#stgAppName').addEventListener('change', saveName);
            $('#stgIconFile').addEventListener('change', async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                    const dataUrl = await resizeToSquarePng(file, 192);
                    const res = saveFeedback({ appIconDataUrl: dataUrl });
                    if (res.ok) $('#stgIconPreview').src = dataUrl;
                } catch (err) {
                    showToast(`${t('settings.saveErr')}${err.message}`);
                }
                e.target.value = '';
            });
            $('#stgIconReset').addEventListener('click', () => {
                const res = saveFeedback({ appIconDataUrl: '' });
                if (res.ok) $('#stgIconPreview').src = getIconUrl();
            });
        } else if (activeSub === 'data') {
            $('#stgExport').addEventListener('click', () => {
                const blob = new Blob([exportSettingsJson()], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'aira-pwa-settings.json';
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 4000);
            });
            $('#stgImportFile').addEventListener('change', async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const res = importSettingsJson(await file.text());
                showToast(res.ok ? t('settings.saved') : `${t('settings.saveErr')}${res.error}`);
                if (res.ok) render();
                e.target.value = '';
            });
            $('#stgResetAll').addEventListener('click', () => {
                if (!confirm(t('settings.resetConfirm'))) return;
                resetSettings();
                showToast(t('settings.saved'));
                render();
            });
        } else if (activeSub === 'advanced') {
            $('#stgAuthMode').addEventListener('change', (e) => {
                saveFeedback({ auth: { mode: e.target.value } });
                render();
            });
            const apiEl = $('#stgApiUrl');
            if (apiEl) apiEl.addEventListener('change', () => saveFeedback({ auth: { apiBaseUrl: apiEl.value.trim() } }));
            const graceEl = $('#stgGraceDays');
            if (graceEl) {
                graceEl.addEventListener('change', () => {
                    const days = Math.min(90, Math.max(0, Number(graceEl.value) || 0));
                    saveFeedback({ auth: { offlineGraceDays: days } });
                });
            }
            $('#stgPin').addEventListener('change', (e) => saveFeedback({ auth: { enableLocalPin: e.target.checked } }));
        }
    }

    function render() {
        const st = getSettings();
        if (activeSub) renderSub(st);
        else renderMain(st);
    }

    render();
    return () => clearTimeout(toastTimer);
}