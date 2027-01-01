// core/settings/settings.js - 統一設定中心（字體滑桿 / 語系 / 模組開關與改名 / 品牌識別 / 驗證預留）
import { MODULES } from '../config.js';
import { setLanguage, t } from '../i18n.js';

export const SETTINGS_STORAGE_KEY = 'aira_pwa_settings_v1';
const LEGACY_STORAGE_KEYS = ['AIRA_PWA_settings_v1', 'yhc_pwa_settings_v1'];
const DEFAULT_ICON = './icons/AIRA_PWA.jpeg?v=2';

export const DEFAULT_SETTINGS = {
    appName: 'AIRA_PWA',
    appIconDataUrl: '',
    fontSize: 16,         // 14 ~ 24 px
    language: 'zh-TW',    // 'zh-TW' | 'en' | 'ja'
    moduleNames: {
        'travel-log': '',
        'invoice-log': '',
        'module-manager': '',
        'settings': ''
    },
    // 未出現的模組 id 會自動跟隨 core/config.js 的 defaultEnabled
    enabledModules: {},
    auth: {
        mode: 'local',    // 'local' | 'hr_id' | 'ad' | 'sso'
        apiBaseUrl: '',
        offlineGraceDays: 7,
        enableLocalPin: false
    }
};

function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
}

function deepMerge(base, patch) {
    const out = clone(base);
    if (!patch || typeof patch !== 'object') return out;
    Object.keys(patch).forEach((k) => {
        if (
            patch[k] !== null &&
            typeof patch[k] === 'object' &&
            !Array.isArray(patch[k]) &&
            out[k] !== null &&
            typeof out[k] === 'object'
        ) {
            out[k] = deepMerge(out[k], patch[k]);
        } else {
            out[k] = patch[k];
        }
    });
    return out;
}

function load() {
    try {
        const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (raw) return deepMerge(DEFAULT_SETTINGS, JSON.parse(raw));
        for (const key of LEGACY_STORAGE_KEYS) {
            const legacyRaw = localStorage.getItem(key);
            if (legacyRaw) return deepMerge(DEFAULT_SETTINGS, JSON.parse(legacyRaw));
        }
        const legacyFontIdx = Number(localStorage.getItem('aira_font_idx'));
        if (legacyFontIdx === 1) return deepMerge(DEFAULT_SETTINGS, { fontSize: 18 });
        if (legacyFontIdx === 2) return deepMerge(DEFAULT_SETTINGS, { fontSize: 20 });
    } catch { /* ignore */ }
    return clone(DEFAULT_SETTINGS);
}

let state = load();
setLanguage(state.language);

function clampFont(px) {
    return Math.min(24, Math.max(14, Math.round(Number(px) || 16)));
}

function upsertLink(rel, href) {
    let el = document.querySelector(`link[rel="${rel}"]`);
    if (!el) {
        el = document.createElement('link');
        el.rel = rel;
        document.head.appendChild(el);
    }
    el.href = href;
}

export function previewFontSize(px) {
    const size = clampFont(px);
    document.documentElement.style.setProperty('--app-font-size', `${size}px`);
    document.documentElement.style.fontSize = `${size}px`;
    return size;
}

export function getSettings() {
    return clone(state);
}

export function getIconUrl() {
    return state.appIconDataUrl || DEFAULT_ICON;
}

export function getModuleName(moduleId, fallback = moduleId) {
    const custom = state.moduleNames && state.moduleNames[moduleId];
    if (custom && custom.trim()) return custom.trim();
    return t(`module.${moduleId}`, fallback);
}

export function isModuleEnabled(modOrId) {
    const mod = typeof modOrId === 'string'
        ? MODULES.find((m) => m.id === modOrId)
        : modOrId;
    if (!mod) return false;
    if (mod.canDisable === false || mod.category === 'system') return true;
    const saved = state.enabledModules && state.enabledModules[mod.id];
    if (typeof saved === 'boolean') return saved;
    return mod.defaultEnabled !== false;
}

export function getEnabledFeatureModules() {
    return MODULES.filter((m) => m.category === 'feature' && isModuleEnabled(m));
}

export function setModuleEnabled(moduleId, enabled) {
    const mod = MODULES.find((m) => m.id === moduleId);
    if (!mod || mod.canDisable === false || mod.category === 'system') {
        return { ok: false, error: 'CORE_MODULE_LOCKED' };
    }
    return saveSettings({ enabledModules: { [moduleId]: Boolean(enabled) } });
}

export function applySettings() {
    previewFontSize(state.fontSize);
    setLanguage(state.language);
    document.documentElement.lang = state.language === 'zh-TW' ? 'zh-Hant' : state.language;

    const appName = (state.appName || DEFAULT_SETTINGS.appName).trim() || DEFAULT_SETTINGS.appName;
    const icon = getIconUrl();

    document.title = appName;
    const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (appleTitle) appleTitle.setAttribute('content', appName);

    upsertLink('icon', icon);
    upsertLink('apple-touch-icon', icon);

    document.querySelectorAll('[data-app-name]').forEach((el) => { el.textContent = appName; });
    document.querySelectorAll('[data-app-icon]').forEach((el) => { el.src = icon; });
}

function persistAndEmit(nextState) {
    nextState.fontSize = clampFont(nextState.fontSize);
    try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(nextState));
        state = nextState;
        applySettings();
        window.dispatchEvent(new CustomEvent('app:settings-changed', { detail: clone(state) }));
        return { ok: true };
    } catch (err) {
        return { ok: false, error: err?.name || 'SAVE_FAILED' };
    }
}

export function saveSettings(patch) {
    return persistAndEmit(deepMerge(state, patch));
}

export function resetSettings() {
    return persistAndEmit(clone(DEFAULT_SETTINGS));
}

export function exportSettingsJson() {
    return JSON.stringify(state, null, 2);
}

export function importSettingsJson(rawJson) {
    try {
        const parsed = JSON.parse(rawJson);
        return persistAndEmit(deepMerge(DEFAULT_SETTINGS, parsed));
    } catch {
        return { ok: false, error: 'INVALID_JSON' };
    }
}