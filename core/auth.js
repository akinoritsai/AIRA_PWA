// core/auth.js - 統一驗證介面（local 個人離線 / hr_id 人事代號 / ad 網域帳號 / sso 預留）
import { getSettings } from './settings.js';

const SESSION_KEY = 'aira_pwa_auth_session_v1';

function getSession() {
    try {
        const raw = localStorage.getItem(SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

export function getAuthStatus() {
    const cfg = getSettings().auth;
    if (cfg.mode === 'local') {
        return { status: 'offline-local', mode: 'local', user: { id: 'local', displayName: 'Local User' } };
    }
    const s = getSession();
    if (!s || !s.token) return { status: 'unauthenticated', mode: cfg.mode, user: null };

    const now = Date.now();
    if (navigator.onLine && now < s.expiresAt) {
        return { status: 'authenticated', mode: s.mode, user: s.user };
    }
    if (!navigator.onLine && now < s.offlineUntil) {
        return { status: 'offline-grace', mode: s.mode, user: s.user };
    }
    return { status: 'expired', mode: s.mode, user: s.user };
}

export async function login({ account, password }) {
    const cfg = getSettings().auth;
    if (cfg.mode === 'local') {
        return { ok: true, mode: 'local', user: { id: 'local', displayName: 'Local User' } };
    }
    if (cfg.mode === 'sso') return { ok: false, error: 'SSO_NOT_IMPLEMENTED' };
    if (!cfg.apiBaseUrl) return { ok: false, error: 'API_URL_MISSING' };
    if (!navigator.onLine) return { ok: false, error: 'OFFLINE_CANNOT_LOGIN' };

    const endpoint = `${cfg.apiBaseUrl.replace(/\/+$/, '')}/auth/login`;
    const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: cfg.mode, account, password }) // 密碼僅經 HTTPS 單次傳送，不存本機
    });
    if (!resp.ok) return { ok: false, error: 'LOGIN_FAILED', status: resp.status };

    const data = await resp.json();
    const graceDays = Math.max(0, Number(cfg.offlineGraceDays) || 0);
    const expiresAt = new Date(data.expiresAt).getTime();
    const session = {
        mode: cfg.mode,
        token: data.token,
        user: data.user,
        expiresAt,
        offlineUntil: Math.min(expiresAt, Date.now() + graceDays * 86400000)
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return { ok: true, mode: cfg.mode, user: data.user };
}

export function logout() {
    localStorage.removeItem(SESSION_KEY);
}

export function getToken() {
    return getSession()?.token || null;
}

// 未來部署企業 IIS 時啟動呼叫：由後端決定是否強制登入，覆寫前端設定
export async function fetchServerPolicy(apiBaseUrl) {
    if (!apiBaseUrl || !navigator.onLine) return null;
    const resp = await fetch(`${apiBaseUrl.replace(/\/+$/, '')}/config/public`, { credentials: 'include' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return resp.json();
}