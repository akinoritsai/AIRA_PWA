// modules/account-push/index.js - 帳號管理 + Firebase FCM 雲端推播中心

// ===== 請填入記事本裡的 3 組公開設定（私密金鑰留在 GAS，切勿放這裡）=====
const PUSH_CONFIG = {
    gasUrl: 'https://script.google.com/macros/s/AKfycbwZ7LQedr3upMlq6z3T_mnKSMmifTu8TN1JP70EmXD0sIytL4Cr8OpgR0I4_K_lS4-E/exec',
    apiToken: 'aira-push-2026', // 需與 GAS 裡的 API_TOKEN 一致
    vapidKey: 'BLOIQnUUwE7b57XE3G8jS6TzRJEb_Q44No0KS4o7Y5Zka3A42ubYe6YVOaeGQ2G_g5BCDPSaU3qXKcXFPgvVsK4',
    firebaseConfig: {
        apiKey: "AIzaSyCauo5g1iNQqkEuPRfWLUaqWmPeC0_TU1U",
        authDomain: "aira-pwa-push.firebaseapp.com",
        projectId: "aira-pwa-push",
        storageBucket: "aira-pwa-push.firebasestorage.app",
        messagingSenderId: "341712861258",
        appId: "1:341712861258:web:aed3c3f306165ccd644eb3"
    }
};

const STORAGE_KEY = 'aira_push_binding_v1';
const FB_SDK_VER = '10.14.1';
let cachedMessaging = null;

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function isConfigReady() {
    return (
        PUSH_CONFIG.gasUrl.startsWith('https://script.google.com/') &&
        !PUSH_CONFIG.vapidKey.includes('貼上') &&
        !PUSH_CONFIG.firebaseConfig.apiKey.includes('貼上')
    );
}

function getBinding() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch {
        return null;
    }
}

function saveBinding(obj) {
    if (obj) localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    else localStorage.removeItem(STORAGE_KEY);
}

function detectDeviceInfo() {
    const ua = navigator.userAgent || '';
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const isAndroid = /Android/i.test(ua);
    const defaultLabel = isIOS ? 'iPhone (PWA)' : (isAndroid ? 'Android 手機' : 'Windows / 電腦瀏覽器');
    const hasNotification = typeof Notification !== 'undefined';
    const hasPush = 'serviceWorker' in navigator && 'PushManager' in window;
    return { isIOS, isStandalone, defaultLabel, hasNotification, hasPush };
}

async function callApi(action, payload = {}) {
    const res = await fetch(PUSH_CONFIG.gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
            token: PUSH_CONFIG.apiToken,
            action,
            ...payload
        })
    });
    const text = await res.text();
    let data;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error('GAS 回傳非 JSON 格式，請確認部署網址與權限是否為「所有人」');
    }
    if (!data.ok) throw new Error(data.error || '後端回傳失敗');
    return data;
}

async function getFirebaseMessaging() {
    if (cachedMessaging) return cachedMessaging;
    const [{ initializeApp, getApps }, { getMessaging }] = await Promise.all([
        import(`https://www.gstatic.com/firebasejs/${FB_SDK_VER}/firebase-app.js`),
        import(`https://www.gstatic.com/firebasejs/${FB_SDK_VER}/firebase-messaging.js`)
    ]);
    const app = getApps().length ? getApps()[0] : initializeApp(PUSH_CONFIG.firebaseConfig);
    cachedMessaging = getMessaging(app);
    return cachedMessaging;
}

async function requestFcmToken() {
    const [{ getToken }, messaging, reg] = await Promise.all([
        import(`https://www.gstatic.com/firebasejs/${FB_SDK_VER}/firebase-messaging.js`),
        getFirebaseMessaging(),
        navigator.serviceWorker.ready
    ]);
    const fcmToken = await getToken(messaging, {
        vapidKey: PUSH_CONFIG.vapidKey,
        serviceWorkerRegistration: reg
    });
    if (!fcmToken) throw new Error('未能取得推播 Token，請確認網站通知未被封鎖');
    return fcmToken;
}

function injectStyles() {
    if (document.getElementById('airaAccountPushStyles')) return;
    const style = document.createElement('style');
    style.id = 'airaAccountPushStyles';
    style.textContent = `
        .ap-page { display: flex; flex-direction: column; min-height: 100dvh; background: #f8fafc; }
        .ap-body {
            width: 100%; max-width: 820px; margin: 0 auto;
            padding: 1rem 1rem calc(2.5rem + env(safe-area-inset-bottom));
            display: flex; flex-direction: column; gap: 1rem;
        }
        .ap-card {
            background: #ffffff; border: 1px solid #e2e8f0; border-radius: 0.9rem;
            padding: 1.05rem 1.1rem; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.03);
            display: flex; flex-direction: column; gap: 0.8rem;
        }
        .ap-card-head {
            display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
        }
        .ap-card-title { font-size: 1rem; font-weight: 700; color: #0f172a; }
        .ap-badge {
            font-size: 0.76rem; font-weight: 700; padding: 0.22rem 0.65rem;
            border-radius: 999px; white-space: nowrap;
        }
        .ap-badge.ok { background: #dcfce7; color: #166534; }
        .ap-badge.warn { background: #fef3c7; color: #92400e; }
        .ap-badge.err { background: #fee2e2; color: #991b1b; }

        .ap-alert {
            background: #fffbeb; border: 1px solid #fcd34d; color: #92400e;
            border-radius: 0.7rem; padding: 0.75rem 0.9rem; font-size: 0.88rem; line-height: 1.5;
        }
        .ap-alert.err { background: #fef2f2; border-color: #fca5a5; color: #991b1b; }

        .ap-grid { display: grid; grid-template-columns: 1fr; gap: 0.7rem; }
        @media (min-width: 600px) { .ap-grid.two { grid-template-columns: 1fr 1fr; } }

        .ap-field { display: flex; flex-direction: column; gap: 0.3rem; }
        .ap-label { font-size: 0.84rem; font-weight: 600; color: #334155; }
        .ap-input, .ap-select {
            width: 100%; box-sizing: border-box;
            border: 1px solid #cbd5e1; border-radius: 0.6rem;
            padding: 0.62rem 0.75rem; font-size: 0.95rem; font-family: inherit;
            background: #ffffff; color: #0f172a;
        }
        .ap-input:focus, .ap-select:focus { outline: 2px solid #93c5fd; border-color: #2563eb; }

        .ap-btn-row { display: flex; flex-wrap: wrap; gap: 0.55rem; }
        .ap-btn {
            border: none; border-radius: 0.65rem; padding: 0.65rem 1rem;
            font-size: 0.92rem; font-weight: 700; cursor: pointer; font-family: inherit;
            display: inline-flex; align-items: center; justify-content: center; gap: 0.35rem;
            flex: 1; min-width: 140px;
        }
        .ap-btn:disabled { opacity: 0.55; cursor: not-allowed; }
        .ap-btn.primary { background: #2563eb; color: #ffffff; }
        .ap-btn.dark { background: #0f172a; color: #ffffff; }
        .ap-btn.ghost { background: #f1f5f9; color: #334155; }
        .ap-btn.danger { background: #fee2e2; color: #b91c1c; flex: 0 0 auto; min-width: auto; padding: 0.4rem 0.7rem; font-size: 0.82rem; }

        .ap-acc-list { display: flex; flex-direction: column; gap: 0.5rem; }
        .ap-acc-item {
            border: 1px solid #e2e8f0; border-radius: 0.7rem; padding: 0.72rem 0.85rem;
            display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
            background: #f8fafc;
        }
        .ap-acc-main { min-width: 0; }
        .ap-acc-name { font-size: 0.94rem; font-weight: 700; color: #0f172a; }
        .ap-acc-meta { font-size: 0.8rem; color: #64748b; margin-top: 0.15rem; word-break: break-all; }

        .ap-log {
            background: #0f172a; color: #e2e8f0; border-radius: 0.7rem;
            padding: 0.75rem 0.85rem; font-size: 0.82rem; line-height: 1.55;
            font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
            max-height: 170px; overflow-y: auto; white-space: pre-wrap;
        }
    `;
    document.head.appendChild(style);
}

export async function mount(root, ctx = {}) {
    injectStyles();
    const env = detectDeviceInfo();
    let accounts = [];
    const logs = [];

    function addLog(msg) {
        const now = new Date();
        const ts = now.toTimeString().slice(0, 8);
        logs.unshift(`[${ts}] ${msg}`);
        if (logs.length > 20) logs.pop();
        const box = root.querySelector('#apLogBox');
        if (box) box.textContent = logs.join('\n');
    }

    const configMissing = !isConfigReady();
    const iosNotInstalled = env.isIOS && !env.isStandalone;

    root.innerHTML = `
        <section class="ap-page">
            <header class="aira-topbar">
                <button type="button" class="aira-back-btn" id="apBackBtn">‹ 返回總覽</button>
                <div class="aira-topbar-title">帳號與推播中心</div>
                <span class="aira-topbar-sub">FCM 雲端版</span>
            </header>

            <div class="ap-body">
                ${configMissing ? `
                    <div class="ap-alert err">
                        尚未填入推播設定：請打開 <b>modules/account-push/index.js</b>，把記事本裡的 GAS 網址、vapidKey 與 firebaseConfig 貼進最上方 PUSH_CONFIG 後重新部署。
                    </div>
                ` : ''}

                ${iosNotInstalled ? `
                    <div class="ap-alert">
                        偵測到 iPhone 一般 Safari 瀏覽器：Apple 規定必須先點下方「分享 → 加入主畫面」，並從<b>桌面圖示</b>開啟 AIRA_PWA 才能授權鎖屏推播。
                    </div>
                ` : ''}

                <!-- 1. 本機裝置推播綁定 -->
                <div class="ap-card">
                    <div class="ap-card-head">
                        <div class="ap-card-title">1. 本機推播訂閱與綁定</div>
                        <span class="ap-badge warn" id="apStatusBadge">檢查中...</span>
                    </div>

                    <div class="ap-grid two">
                        <label class="ap-field">
                            <span class="ap-label">這台裝置要綁定的帳號</span>
                            <select class="ap-select" id="apBindUser"></select>
                        </label>
                        <label class="ap-field">
                            <span class="ap-label">裝置名稱（方便辨識）</span>
                            <input class="ap-input" id="apDeviceLabel" value="${esc(env.defaultLabel)}" maxlength="40" />
                        </label>
                    </div>

                    <div class="ap-btn-row">
                        <button type="button" class="ap-btn primary" id="apBtnSubscribe">開啟推播並綁定此裝置</button>
                        <button type="button" class="ap-btn ghost" id="apBtnUnsubscribe">解除此裝置綁定</button>
                    </div>
                </div>

                <!-- 2. 發送即時推播 / 延遲鎖屏展示 -->
                <div class="ap-card">
                    <div class="ap-card-head">
                        <div class="ap-card-title">2. 發送推播測試</div>
                        <span class="ap-badge ok">24H 雲端直發</span>
                    </div>

                    <div class="ap-grid two">
                        <label class="ap-field">
                            <span class="ap-label">接收推播的目標帳號</span>
                            <select class="ap-select" id="apTargetUser"></select>
                        </label>
                        <label class="ap-field">
                            <span class="ap-label">推播標題</span>
                            <input class="ap-input" id="apPushTitle" value="AIRA_PWA 即時通知" maxlength="60" />
                        </label>
                    </div>

                    <label class="ap-field">
                        <span class="ap-label">推播內容</span>
                        <input class="ap-input" id="apPushBody" value="這是從雲端送達的真實推播訊息，點擊即可喚醒系統！" maxlength="160" />
                    </label>

                    <div class="ap-btn-row">
                        <button type="button" class="ap-btn primary" id="apBtnSendNow">立即發送推播</button>
                        <button type="button" class="ap-btn dark" id="apBtnSendDelay">延遲 5 秒推播（單機鎖屏展示）</button>
                    </div>
                </div>

                <!-- 3. 雲端帳號管理 -->
                <div class="ap-card">
                    <div class="ap-card-head">
                        <div class="ap-card-title">3. 帳號清單（同步 Google 試算表）</div>
                        <button type="button" class="ap-btn ghost" id="apBtnReload" style="flex:0 0 auto;min-width:auto;padding:0.35rem 0.75rem;font-size:0.82rem;">重新整理</button>
                    </div>

                    <div class="ap-acc-list" id="apAccList">
                        <div style="font-size:0.88rem;color:#64748b;">載入帳號中...</div>
                    </div>

                    <div style="border-top:1px solid #e2e8f0;padding-top:0.8rem;display:flex;flex-direction:column;gap:0.65rem;">
                        <div class="ap-label">新增測試帳號</div>
                        <div class="ap-grid two">
                            <input class="ap-input" id="apNewId" placeholder="帳號代碼（例：vip01）" />
                            <input class="ap-input" id="apNewName" placeholder="顯示名稱（例：王經理）" />
                        </div>
                        <div class="ap-btn-row">
                            <select class="ap-select" id="apNewRole" style="flex:1;min-width:140px;">
                                <option value="customer">customer（客戶）</option>
                                <option value="employee">employee（員工）</option>
                                <option value="admin">admin（管理員）</option>
                            </select>
                            <button type="button" class="ap-btn primary" id="apBtnAddAcc">新增帳號</button>
                        </div>
                    </div>
                </div>

                <!-- 4. 即時狀態紀錄 -->
                <div class="ap-card">
                    <div class="ap-card-title">操作與推播紀錄</div>
                    <div class="ap-log" id="apLogBox">系統待命中...</div>
                </div>
            </div>
        </section>
    `;

    const backBtn = root.querySelector('#apBackBtn');
    const statusBadge = root.querySelector('#apStatusBadge');
    const bindSelect = root.querySelector('#apBindUser');
    const targetSelect = root.querySelector('#apTargetUser');
    const deviceInput = root.querySelector('#apDeviceLabel');
    const btnSub = root.querySelector('#apBtnSubscribe');
    const btnUnsub = root.querySelector('#apBtnUnsubscribe');
    const btnSendNow = root.querySelector('#apBtnSendNow');
    const btnSendDelay = root.querySelector('#apBtnSendDelay');
    const btnReload = root.querySelector('#apBtnReload');
    const btnAddAcc = root.querySelector('#apBtnAddAcc');
    const accListEl = root.querySelector('#apAccList');

    backBtn.addEventListener('click', () => {
        if (ctx.goHome) ctx.goHome();
        else location.hash = '#home';
    });

    function refreshStatusBadge() {
        const binding = getBinding();
        if (!env.hasNotification || !env.hasPush) {
            statusBadge.className = 'ap-badge err';
            statusBadge.textContent = env.isIOS ? '需加入主畫面' : '瀏覽器不支援';
            return;
        }
        const perm = Notification.permission;
        if (perm === 'denied') {
            statusBadge.className = 'ap-badge err';
            statusBadge.textContent = '通知權限已封鎖';
        } else if (perm === 'granted' && binding && binding.userId) {
            statusBadge.className = 'ap-badge ok';
            statusBadge.textContent = `已綁定：${binding.userId}`;
        } else {
            statusBadge.className = 'ap-badge warn';
            statusBadge.textContent = '尚未綁定裝置';
        }
    }

    function renderAccounts() {
        const binding = getBinding();
        const prevBind = bindSelect.value || (binding && binding.userId) || '';
        const prevTarget = targetSelect.value || (binding && binding.userId) || '';

        const optionsHtml = accounts.map((a) =>
            `<option value="${esc(a.id)}">${esc(a.name)}（${esc(a.id)}｜已綁 ${a.deviceCount} 台）</option>`
        ).join('');

        bindSelect.innerHTML = optionsHtml || '<option value="">尚無帳號</option>';
        targetSelect.innerHTML = optionsHtml || '<option value="">尚無帳號</option>';

        if (prevBind && accounts.some((a) => a.id === prevBind)) bindSelect.value = prevBind;
        if (prevTarget && accounts.some((a) => a.id === prevTarget)) targetSelect.value = prevTarget;

        if (!accounts.length) {
            accListEl.innerHTML = '<div style="font-size:0.88rem;color:#64748b;">目前沒有帳號資料。</div>';
            return;
        }

        accListEl.innerHTML = accounts.map((a) => {
            const devText = a.devices && a.devices.length
                ? a.devices.map((d) => d.label).join('、')
                : '尚未綁定任何裝置';
            return `
                <div class="ap-acc-item">
                    <div class="ap-acc-main">
                        <div class="ap-acc-name">${esc(a.name)} <span style="font-weight:500;color:#64748b;font-size:0.82rem;">(${esc(a.id)} / ${esc(a.role)})</span></div>
                        <div class="ap-acc-meta">已綁定 ${a.deviceCount} 台：${esc(devText)}</div>
                    </div>
                    <button type="button" class="ap-btn danger" data-del-acc="${esc(a.id)}">刪除</button>
                </div>
            `;
        }).join('');

        accListEl.querySelectorAll('[data-del-acc]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const id = btn.dataset.delAcc;
                if (!confirm(`確定刪除帳號「${id}」與其綁定裝置？`)) return;
                try {
                    await callApi('deleteAccount', { id });
                    const cur = getBinding();
                    if (cur && cur.userId === id) saveBinding(null);
                    addLog(`已刪除帳號：${id}`);
                    await loadAccounts();
                } catch (err) {
                    addLog(`刪除失敗：${err.message}`);
                }
            });
        });
    }

    async function loadAccounts() {
        if (configMissing) {
            accListEl.innerHTML = '<div style="font-size:0.88rem;color:#b91c1c;">請先完成 PUSH_CONFIG 設定。</div>';
            return;
        }
        try {
            const data = await callApi('listAccounts');
            accounts = data.accounts || [];
            renderAccounts();
            refreshStatusBadge();
            addLog(`已同步帳號清單（共 ${accounts.length} 筆）`);
        } catch (err) {
            accListEl.innerHTML = `<div style="font-size:0.88rem;color:#b91c1c;">連線失敗：${esc(err.message)}</div>`;
            addLog(`同步失敗：${err.message}`);
        }
    }

    // 綁定此裝置（注意：Notification.requestPermission 必須放在點擊後第一個 await，iOS Safari 才會跳出詢問框）
    btnSub.addEventListener('click', async () => {
        if (configMissing) return alert('請先在 index.js 填入 PUSH_CONFIG');
        if (!env.hasNotification || !env.hasPush) {
            return alert(env.isIOS ? '請先將 AIRA_PWA 加入主畫面，再從桌面圖示開啟。' : '此瀏覽器不支援 Web Push。');
        }
        const userId = bindSelect.value;
        if (!userId) return alert('請先選擇要綁定的帳號');

        btnSub.disabled = true;
        try {
            const perm = await Notification.requestPermission();
            if (perm !== 'granted') {
                throw new Error('使用者未允許通知權限（狀態：' + perm + '）');
            }
            addLog('已取得通知授權，正在向 Firebase 註冊裝置...');
            const fcmToken = await requestFcmToken();
            const deviceLabel = deviceInput.value.trim() || env.defaultLabel;
            await callApi('subscribe', { userId, fcmToken, deviceLabel });
            saveBinding({ userId, fcmToken, deviceLabel });
            refreshStatusBadge();
            addLog(`綁定成功！裝置「${deviceLabel}」已綁定至 ${userId}`);
            await loadAccounts();
        } catch (err) {
            addLog(`綁定失敗：${err.message}`);
            alert('綁定失敗：' + err.message);
        } finally {
            btnSub.disabled = false;
        }
    });

    btnUnsub.addEventListener('click', async () => {
        const binding = getBinding();
        if (!binding || !binding.fcmToken) {
            saveBinding(null);
            refreshStatusBadge();
            return addLog('此裝置目前沒有綁定紀錄');
        }
        btnUnsub.disabled = true;
        try {
            await callApi('unsubscribe', { fcmToken: binding.fcmToken });
            saveBinding(null);
            refreshStatusBadge();
            addLog('已解除此裝置的推播綁定');
            await loadAccounts();
        } catch (err) {
            addLog(`解除失敗：${err.message}`);
        } finally {
            btnUnsub.disabled = false;
        }
    });

    async function doSendPush(delayMs) {
        if (configMissing) return alert('請先在 index.js 填入 PUSH_CONFIG');
        const userId = targetSelect.value;
        if (!userId) return alert('請選擇接收推播的目標帳號');
        const title = root.querySelector('#apPushTitle').value.trim() || 'AIRA_PWA 通知';
        const body = root.querySelector('#apPushBody').value.trim() || '測試推播成功！';

        btnSendNow.disabled = true;
        btnSendDelay.disabled = true;
        try {
            if (delayMs > 0) {
                addLog(`已送出延遲 ${delayMs / 1000} 秒推播請求給 ${userId} —— 請現在立刻把手機鎖屏！`);
            } else {
                addLog(`正在發送即時推播給 ${userId}...`);
            }
            const res = await callApi('sendPush', {
                userId,
                title,
                body,
                delayMs,
                url: './#account-push'
            });
            addLog(`發送完成：成功 ${res.sent} 台、失敗 ${res.failed} 台${res.removed ? `（已自動清理 ${res.removed} 筆失效裝置）` : ''}`);
            if (res.removed) await loadAccounts();
        } catch (err) {
            addLog(`發送失敗：${err.message}`);
            alert('發送失敗：' + err.message);
        } finally {
            btnSendNow.disabled = false;
            btnSendDelay.disabled = false;
        }
    }

    btnSendNow.addEventListener('click', () => doSendPush(0));
    btnSendDelay.addEventListener('click', () => doSendPush(5000));
    btnReload.addEventListener('click', loadAccounts);

    btnAddAcc.addEventListener('click', async () => {
        const id = root.querySelector('#apNewId').value.trim();
        const name = root.querySelector('#apNewName').value.trim();
        const role = root.querySelector('#apNewRole').value;
        if (!id || !name) return alert('帳號代碼與顯示名稱不可空白');
        btnAddAcc.disabled = true;
        try {
            await callApi('addAccount', { id, name, role });
            root.querySelector('#apNewId').value = '';
            root.querySelector('#apNewName').value = '';
            addLog(`已新增帳號：${name} (${id})`);
            await loadAccounts();
        } catch (err) {
            addLog(`新增失敗：${err.message}`);
            alert('新增失敗：' + err.message);
        } finally {
            btnAddAcc.disabled = false;
        }
    });

    const onSwMessage = (event) => {
        const d = event.data;
        if (d && d.type === 'AIRA_PUSH_RECEIVED') {
            addLog(`收到推播：${d.title} — ${d.body}`);
        }
    };
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    const saved = getBinding();
    if (saved && saved.deviceLabel) deviceInput.value = saved.deviceLabel;
    refreshStatusBadge();
    await loadAccounts();

    return () => {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.removeEventListener('message', onSwMessage);
        }
    };
}