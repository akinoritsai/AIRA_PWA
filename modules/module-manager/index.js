// modules/module-manager/index.js - 獨立模組管理（啟用開關 + 自訂顯示名稱）
import { MODULES } from '../../core/config.js';
import {
    getSettings,
    getModuleName,
    isModuleEnabled,
    setModuleEnabled,
    saveSettings
} from '../../core/settings/settings.js';
import { t } from '../../core/i18n.js';
import { iconSvg } from '../../core/icons.js';

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function injectModuleManagerStyles() {
    if (document.getElementById('mmScopedStyles')) return;
    const style = document.createElement('style');
    style.id = 'mmScopedStyles';
    style.textContent = `
        .mm-page { display: flex; flex-direction: column; min-height: 100dvh; background: #f8fafc; }
        .mm-body {
            width: 100%; max-width: 820px; margin: 0 auto;
            padding: 1rem 1rem calc(5.5rem + env(safe-area-inset-bottom));
            display: flex; flex-direction: column; gap: 1rem;
        }
        @media (min-width: 768px) {
            .mm-body { padding: 1.5rem 2rem 2.5rem; }
        }
        .mm-banner {
            background: #ffffff; border: 1px solid #e2e8f0; border-radius: 0.9rem;
            padding: 1rem 1.15rem; display: flex; align-items: center; justify-content: space-between; gap: 1rem;
        }
        .mm-banner-title { font-size: 1rem; font-weight: 700; color: #0f172a; margin-bottom: 0.2rem; }
        .mm-banner-sub { font-size: 0.84rem; color: #64748b; line-height: 1.45; }
        .mm-count-pill {
            background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe;
            font-size: 0.84rem; font-weight: 700; padding: 0.35rem 0.75rem;
            border-radius: 999px; white-space: nowrap; flex-shrink: 0;
        }
        .mm-group-title {
            font-size: 0.82rem; font-weight: 700; color: #64748b;
            letter-spacing: 0.04em; padding: 0 0.25rem; margin-bottom: -0.4rem;
        }
        .mm-list {
            background: #ffffff; border: 1px solid #e2e8f0; border-radius: 0.9rem; overflow: hidden;
        }
        .mm-item {
            padding: 0.95rem 1.1rem; border-bottom: 1px solid #f1f5f9;
            display: flex; flex-direction: column; gap: 0.65rem;
        }
        .mm-item:last-child { border-bottom: none; }
        .mm-item.is-off { background: #f8fafc; }
        .mm-item.is-off .mm-ico { opacity: 0.45; }
        .mm-item.is-off .mm-name { color: #64748b; }
        .mm-row { display: flex; align-items: center; gap: 0.85rem; }
        .mm-ico {
            width: 2.5rem; height: 2.5rem; border-radius: 0.7rem; flex-shrink: 0;
            background: #eff6ff; color: #2563eb; display: grid; place-items: center;
        }
        .mm-ico.sys { background: #f1f5f9; color: #334155; }
        .mm-info { flex: 1; min-width: 0; }
        .mm-name-line { display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; }
        .mm-name { font-size: 0.98rem; font-weight: 700; color: #0f172a; }
        .mm-status-tag {
            font-size: 0.72rem; font-weight: 600; padding: 0.1rem 0.45rem; border-radius: 999px;
        }
        .mm-status-tag.on { background: #dcfce7; color: #15803d; }
        .mm-status-tag.off { background: #e2e8f0; color: #475569; }
        .mm-status-tag.core { background: #f1f5f9; color: #475569; }
        .mm-desc { font-size: 0.82rem; color: #64748b; margin-top: 0.15rem; line-height: 1.4; }
        .mm-actions { display: flex; align-items: center; gap: 0.65rem; flex-shrink: 0; }
        .mm-rename-btn {
            border: 1px solid #e2e8f0; background: #ffffff; color: #475569;
            width: 2rem; height: 2rem; border-radius: 0.5rem;
            display: grid; place-items: center; cursor: pointer;
        }
        .mm-rename-btn:hover { background: #f8fafc; color: #0f172a; }
        /* 商業風 Toggle 開關 */
        .mm-switch { position: relative; display: inline-block; width: 2.85rem; height: 1.6rem; cursor: pointer; }
        .mm-switch input { opacity: 0; width: 0; height: 0; }
        .mm-slider {
            position: absolute; inset: 0; background: #cbd5e1; border-radius: 999px; transition: background 0.2s;
        }
        .mm-slider::before {
            content: ''; position: absolute; left: 0.2rem; top: 0.2rem;
            width: 1.2rem; height: 1.2rem; border-radius: 50%; background: #ffffff;
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.25); transition: transform 0.2s;
        }
        .mm-switch input:checked + .mm-slider { background: #2563eb; }
        .mm-switch input:checked + .mm-slider::before { transform: translateX(1.25rem); }

        .mm-rename-panel {
            display: none; padding-top: 0.6rem; border-top: 1px dashed #e2e8f0;
            align-items: center; gap: 0.5rem;
        }
        .mm-rename-panel.open { display: flex; }
        .mm-rename-input {
            flex: 1; min-width: 0; padding: 0.48rem 0.7rem; font-size: 0.9rem;
            border: 1px solid #cbd5e1; border-radius: 0.5rem; color: #0f172a; background: #fff;
        }
        .mm-btn {
            padding: 0.48rem 0.78rem; font-size: 0.84rem; font-weight: 600;
            border: 1px solid #cbd5e1; background: #f8fafc; color: #1e293b;
            border-radius: 0.5rem; cursor: pointer; white-space: nowrap;
        }
        .mm-btn.primary { background: #2563eb; border-color: #2563eb; color: #ffffff; }
        .mm-toast {
            position: fixed; bottom: 5.2rem; left: 50%; transform: translateX(-50%);
            background: #0f172a; color: #fff; padding: 0.5rem 1rem; border-radius: 999px;
            font-size: 0.85rem; opacity: 0; pointer-events: none; transition: opacity 0.2s; z-index: 120;
        }
        .mm-toast.show { opacity: 1; }
    `;
    document.head.appendChild(style);
}

export async function mount(container) {
    injectModuleManagerStyles();

    let toastTimer = null;
    let editingId = null;

    function showToast(msg) {
        const el = container.querySelector('#mmToast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
    }

    function render() {
        const st = getSettings();
        const featureMods = MODULES.filter((m) => m.category === 'feature');
        const systemMods = MODULES.filter((m) => m.category === 'system');
        const enabledCount = featureMods.filter((m) => isModuleEnabled(m)).length;

        container.innerHTML = `
            <section class="mm-page">
                <header class="aira-topbar">
                    <div class="aira-topbar-title">${esc(t('modMgr.title', '模組管理'))}</div>
                    <div class="aira-topbar-sub">${esc(t('modMgr.headerSub', '功能開關與名稱'))}</div>
                </header>

                <div class="mm-body">
                    <div class="mm-banner">
                        <div>
                            <div class="mm-banner-title">${esc(t('modMgr.bannerTitle', '自訂此裝置啟用的功能模組'))}</div>
                            <div class="mm-banner-sub">${esc(t('modMgr.bannerDesc', '停用模組僅隱藏導覽與首頁入口，不會刪除本機已儲存的紀錄資料。'))}</div>
                        </div>
                        <span class="mm-count-pill">${esc(t('modMgr.enabledCount', '已啟用 {on} / {total}', { on: enabledCount, total: featureMods.length }))}</span>
                    </div>

                    <div class="mm-group-title">${esc(t('modMgr.secFeature', '功能模組'))}</div>
                    <div class="mm-list">
                        ${featureMods.map((m) => {
            const on = isModuleEnabled(m);
            const name = getModuleName(m.id, m.name);
            const customVal = (st.moduleNames && st.moduleNames[m.id]) || '';
            const desc = t(`moduleDesc.${m.id}`, m.desc || '');
            const isEditing = editingId === m.id;
            return `
                                <div class="mm-item${on ? '' : ' is-off'}">
                                    <div class="mm-row">
                                        <div class="mm-ico">${iconSvg(m.iconKey, 20)}</div>
                                        <div class="mm-info">
                                            <div class="mm-name-line">
                                                <span class="mm-name">${esc(name)}</span>
                                                <span class="mm-status-tag ${on ? 'on' : 'off'}">${esc(on ? t('modMgr.statusOn', '啟用中') : t('modMgr.statusOff', '已停用'))}</span>
                                            </div>
                                            <div class="mm-desc">${esc(desc)}</div>
                                        </div>
                                        <div class="mm-actions">
                                            <button type="button" class="mm-rename-btn" data-edit-mod="${esc(m.id)}" title="${esc(t('modMgr.rename', '自訂名稱'))}">
                                                ${iconSvg('edit', 15)}
                                            </button>
                                            <label class="mm-switch" title="${esc(name)}">
                                                <input type="checkbox" class="mm-toggle" data-toggle-mod="${esc(m.id)}"${on ? ' checked' : ''} />
                                                <span class="mm-slider"></span>
                                            </label>
                                        </div>
                                    </div>
                                    <div class="mm-rename-panel${isEditing ? ' open' : ''}">
                                        <input type="text" class="mm-rename-input" data-name-input="${esc(m.id)}" maxlength="20"
                                               placeholder="${esc(t('settings.modules.placeholder', '留空跟隨語系'))}" value="${esc(customVal)}" />
                                        <button type="button" class="mm-btn primary" data-save-name="${esc(m.id)}">${esc(t('common.save', '儲存'))}</button>
                                        <button type="button" class="mm-btn" data-reset-name="${esc(m.id)}">${esc(t('settings.clear', '重設'))}</button>
                                    </div>
                                </div>
                            `;
        }).join('')}
                    </div>

                    <div class="mm-group-title">${esc(t('modMgr.secSystem', '系統核心'))}</div>
                    <div class="mm-list">
                        ${systemMods.map((m) => `
                            <div class="mm-item">
                                <div class="mm-row">
                                    <div class="mm-ico sys">${iconSvg(m.iconKey, 20)}</div>
                                    <div class="mm-info">
                                        <div class="mm-name-line">
                                            <span class="mm-name">${esc(getModuleName(m.id, m.name))}</span>
                                            <span class="mm-status-tag core">${esc(t('modMgr.coreBadge', '核心必備'))}</span>
                                        </div>
                                        <div class="mm-desc">${esc(t(`moduleDesc.${m.id}`, m.desc || ''))}</div>
                                    </div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
                <div id="mmToast" class="mm-toast"></div>
            </section>
        `;

        container.querySelectorAll('.mm-toggle').forEach((chk) => {
            chk.addEventListener('change', () => {
                const res = setModuleEnabled(chk.dataset.toggleMod, chk.checked);
                if (res.ok) {
                    render();
                    showToast(chk.checked ? t('modMgr.toastOn', '已啟用模組') : t('modMgr.toastOff', '已停用模組'));
                }
            });
        });

        container.querySelectorAll('[data-edit-mod]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.editMod;
                editingId = editingId === id ? null : id;
                render();
                if (editingId) {
                    const inp = container.querySelector(`[data-name-input="${editingId}"]`);
                    if (inp) inp.focus();
                }
            });
        });

        container.querySelectorAll('[data-save-name]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.saveName;
                const inp = container.querySelector(`[data-name-input="${id}"]`);
                const val = inp ? inp.value.trim() : '';
                const res = saveSettings({ moduleNames: { [id]: val } });
                if (res.ok) {
                    editingId = null;
                    render();
                    showToast(t('settings.saved', '設定已儲存'));
                }
            });
        });

        container.querySelectorAll('[data-reset-name]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.resetName;
                const res = saveSettings({ moduleNames: { [id]: '' } });
                if (res.ok) {
                    editingId = null;
                    render();
                    showToast(t('settings.saved', '設定已儲存'));
                }
            });
        });
    }

    render();
    return () => clearTimeout(toastTimer);
}