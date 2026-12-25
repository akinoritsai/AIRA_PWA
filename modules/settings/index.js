// modules/settings/index.js - 設定頁面模組
import { MODULES } from '../../core/config.js';
import {
    DEFAULT_SETTINGS,
    getSettings,
    getIconUrl,
    previewFontSize,
    saveSettings,
    resetSettings,
    exportSettingsJson,
    importSettingsJson
} from '../../core/settings.js';
import { t } from '../../core/i18n.js';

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
        .stg-wrap { padding: 0.75rem 0.75rem 5.5rem; display: flex; flex-direction: column; gap: 0.75rem; }
        .stg-card { background: #fff; border: 1px solid var(--border); border-radius: 0.875rem; padding: 0.9rem; display: flex; flex-direction: column; gap: 0.7rem; }
        .stg-sec { margin: 0; font-size: 1rem; font-weight: 700; color: #0f172a; padding-bottom: 0.4rem; border-bottom: 1px solid #f1f5f9; }
        .stg-field { display: flex; flex-direction: column; gap: 0.35rem; }
        .stg-field label { font-size: 0.9rem; font-weight: 600; color: #334155; }
        .stg-inline { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
        .stg-input, .stg-select { width: 100%; padding: 0.55rem 0.7rem; font-size: 0.95rem; border: 1px solid #cbd5e1; border-radius: 0.55rem; background: #fff; color: #0f172a; }
        .stg-range { width: 100%; accent-color: var(--blue-dark); height: 2rem; }
        .stg-preview { background: #f8fafc; border: 1px dashed #94a3b8; border-radius: 0.55rem; padding: 0.65rem 0.75rem; line-height: 1.5; }
        .stg-hint { margin: 0; font-size: 0.8rem; color: var(--muted); line-height: 1.45; }
        .stg-btn { padding: 0.48rem 0.8rem; font-size: 0.88rem; font-weight: 600; border: 1px solid #cbd5e1; background: #f8fafc; color: #1e293b; border-radius: 0.55rem; cursor: pointer; white-space: nowrap; }
        .stg-btn-danger { color: #b91c1c; border-color: #fecaca; background: #fef2f2; }
        .stg-icon-box { width: 3.75rem; height: 3.75rem; border-radius: 0.85rem; object-fit: cover; border: 1px solid #cbd5e1; }
        .stg-toast { position: fixed; bottom: 4.75rem; left: 50%; transform: translateX(-50%); background: #0f172a; color: #fff; padding: 0.45rem 1rem; border-radius: 999px; font-size: 0.875rem; opacity: 0; pointer-events: none; transition: opacity 0.2s; z-index: 90; }
        .stg-toast.show { opacity: 1; }
    `;
    document.head.appendChild(style);
}

export async function mount(container, { openModuleSwitcher }) {
    injectSettingsStyles();

    let toastTimer = null;
    function showToast(msg) {
        const el = container.querySelector('#stgToast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
    }

    function render() {
        const st = getSettings();
        const showServerFields = st.auth.mode !== 'local';

        container.innerHTML = `
            <section class="view active">
                <header class="topbar">
                    <button type="button" class="icon-btn" id="stgMenu" title="${esc(t('nav.modules'))}">☰</button>
                    <div class="topbar-title">${esc(t('settings.title'))}</div>
                    <div style="width:2.375rem;"></div>
                </header>

                <div class="stg-wrap">
                    <section class="stg-card">
                        <h3 class="stg-sec">${esc(t('settings.sec.display'))}</h3>
                        <div class="stg-field">
                            <div class="stg-inline" style="justify-content:space-between;">
                                <label for="stgFont">${esc(t('settings.fontSize'))}</label>
                                <strong id="stgFontBadge">${st.fontSize}px（${esc(fontLabel(st.fontSize))}）</strong>
                            </div>
                            <input id="stgFont" class="stg-range" type="range" min="14" max="24" step="1" value="${st.fontSize}" />
                            <div class="stg-preview">${esc(t('settings.fontSize.preview'))}</div>
                            <p class="stg-hint">${esc(t('settings.fontSize.hint'))}</p>
                        </div>
                        <div class="stg-field">
                            <label for="stgLang">${esc(t('settings.language'))}</label>
                            <select id="stgLang" class="stg-select">
                                <option value="zh-TW"${st.language === 'zh-TW' ? ' selected' : ''}>繁體中文</option>
                                <option value="en"${st.language === 'en' ? ' selected' : ''}>English</option>
                                <option value="ja"${st.language === 'ja' ? ' selected' : ''}>日本語</option>
                            </select>
                        </div>
                    </section>

                    <section class="stg-card">
                        <h3 class="stg-sec">${esc(t('settings.sec.branding'))}</h3>
                        <div class="stg-field">
                            <label for="stgAppName">${esc(t('settings.appName'))}</label>
                            <input id="stgAppName" class="stg-input" type="text" maxlength="32" value="${esc(st.appName)}" />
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
                    </section>

                    <section class="stg-card">
                        <h3 class="stg-sec">${esc(t('settings.sec.modules'))}</h3>
                        <p class="stg-hint">${esc(t('settings.modules.hint'))}</p>
                        ${MODULES.map((m) => {
            const val = (st.moduleNames && st.moduleNames[m.id]) || '';
            const def = t(`module.${m.id}`, m.name);
            return `
                                <div class="stg-field">
                                    <label>${esc(m.icon)} ${esc(m.id)}（${esc(def)}）</label>
                                    <div class="stg-inline" style="flex-wrap:nowrap;">
                                        <input type="text" class="stg-input stg-mod-input" data-mod-id="${esc(m.id)}"
                                               maxlength="20" placeholder="${esc(t('settings.modules.placeholder'))}" value="${esc(val)}" />
                                        <button type="button" class="stg-btn stg-mod-clear" data-mod-id="${esc(m.id)}">${esc(t('settings.clear'))}</button>
                                    </div>
                                </div>
                            `;
        }).join('')}
                    </section>

                    <section class="stg-card">
                        <h3 class="stg-sec">${esc(t('settings.sec.auth'))}</h3>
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
                            <input id="stgPin" type="checkbox"${st.auth.enableLocalPin ? ' checked' : ''} style="width:1.15rem;height:1.15rem;" />
                            <span>${esc(t('settings.auth.pin'))}</span>
                        </label>
                        <p class="stg-hint">${esc(t('settings.auth.note'))}</p>
                    </section>

                    <section class="stg-card">
                        <h3 class="stg-sec">${esc(t('settings.sec.data'))}</h3>
                        <div class="stg-inline">
                            <button type="button" id="stgExport" class="stg-btn">${esc(t('settings.export'))}</button>
                            <label class="stg-btn">
                                ${esc(t('settings.import'))}
                                <input id="stgImportFile" type="file" accept="application/json" style="display:none;" />
                            </label>
                            <button type="button" id="stgResetAll" class="stg-btn stg-btn-danger">${esc(t('settings.resetAll'))}</button>
                        </div>
                    </section>
                </div>

                <nav class="bottom-bar" style="grid-template-columns:repeat(2, 1fr);">
                    <button type="button" class="nav-item" id="stgNavMenu"><span class="ico">🗂️</span><span>${esc(t('nav.modules'))}</span></button>
                    <button type="button" class="nav-item primary"><span class="ico">⚙️</span><span>${esc(t('module.settings'))}</span></button>
                </nav>
            </section>
            <div id="stgToast" class="stg-toast"></div>
        `;

        const $ = (sel) => container.querySelector(sel);
        const saveFeedback = (patch) => {
            const res = saveSettings(patch);
            showToast(res.ok ? t('settings.saved') : `${t('settings.saveErr')}${res.error}`);
            return res;
        };

        $('#stgMenu').addEventListener('click', openModuleSwitcher);
        $('#stgNavMenu').addEventListener('click', openModuleSwitcher);

        const fontSlider = $('#stgFont');
        const fontBadge = $('#stgFontBadge');
        fontSlider.addEventListener('input', () => {
            const px = previewFontSize(fontSlider.value);
            fontBadge.textContent = `${px}px（${fontLabel(px)}）`;
        });
        fontSlider.addEventListener('change', () => saveFeedback({ fontSize: Number(fontSlider.value) }));

        $('#stgLang').addEventListener('change', (e) => {
            saveFeedback({ language: e.target.value });
            render();
        });

        $('#stgAppName').addEventListener('change', (e) => {
            saveFeedback({ appName: e.target.value.trim() || DEFAULT_SETTINGS.appName });
        });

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

        container.querySelectorAll('.stg-mod-input').forEach((inp) => {
            inp.addEventListener('change', () => {
                saveFeedback({ moduleNames: { [inp.dataset.modId]: inp.value.trim() } });
            });
        });
        container.querySelectorAll('.stg-mod-clear').forEach((btn) => {
            btn.addEventListener('click', () => {
                saveFeedback({ moduleNames: { [btn.dataset.modId]: '' } });
                render();
            });
        });

        $('#stgAuthMode').addEventListener('change', (e) => {
            saveFeedback({ auth: { mode: e.target.value } });
            render();
        });
        const apiUrlEl = $('#stgApiUrl');
        if (apiUrlEl) {
            apiUrlEl.addEventListener('change', () => saveFeedback({ auth: { apiBaseUrl: apiUrlEl.value.trim() } }));
        }
        const graceEl = $('#stgGraceDays');
        if (graceEl) {
            graceEl.addEventListener('change', () => {
                const days = Math.min(90, Math.max(0, Number(graceEl.value) || 0));
                saveFeedback({ auth: { offlineGraceDays: days } });
            });
        }
        $('#stgPin').addEventListener('change', (e) => saveFeedback({ auth: { enableLocalPin: e.target.checked } }));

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
    }

    render();
    return () => clearTimeout(toastTimer);
}