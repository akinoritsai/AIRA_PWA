// modules/face-recognition/scanner.js - 【刷卡簽到】上下班考勤 / 會議簽到雙模式、四層防誤判、即時追蹤框與提示音效
import { iconSvg } from '../../core/icons.js';
import {
    detectFace,
    cropFaceThumbnail,
    matchAgainstDirectory,
    checkAntiSpoof,
    createConsensusTracker
} from './engine.js';

const ATTENDANCE_ACTIONS = ['上班', '下班', '外出', '返回'];

const SENSITIVITY_PRESETS = [
    { label: '嚴格 (72%)', threshold: 0.72, minMargin: 0.06 },
    { label: '標準 (66%)', threshold: 0.66, minMargin: 0.05 },
    { label: '寬鬆 (60%)', threshold: 0.60, minMargin: 0.04 }
];

function injectScannerStyles() {
    if (document.getElementById('frScannerStyles')) return;
    const style = document.createElement('style');
    style.id = 'frScannerStyles';
    style.textContent = `
        .fr-mode-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex-wrap: wrap;
        }
        .fr-mode-seg {
            display: inline-flex;
            background: var(--fr-card);
            border: 1px solid var(--fr-line);
            border-radius: 0.72rem;
            padding: 0.2rem;
            gap: 0.2rem;
        }
        .fr-mode-btn {
            border: none;
            background: transparent;
            color: var(--fr-muted);
            padding: 0.44rem 0.85rem;
            border-radius: 0.56rem;
            font-size: 0.86rem;
            font-weight: 700;
            font-family: inherit;
            display: inline-flex;
            align-items: center;
            gap: 0.35rem;
            cursor: pointer;
            white-space: nowrap;
        }
        .fr-mode-btn.active {
            background: var(--fr-primary);
            color: #ffffff;
        }

        /* 考勤動作標籤列與會議控制卡 */
        .fr-action-pills {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 0.45rem;
        }
        .fr-action-pill {
            border: 1px solid var(--fr-line);
            background: var(--fr-card);
            color: var(--fr-ink-soft);
            border-radius: 0.68rem;
            padding: 0.55rem 0.4rem;
            font-size: 0.88rem;
            font-weight: 700;
            font-family: inherit;
            cursor: pointer;
            transition: all 0.14s;
        }
        .fr-action-pill.active {
            background: var(--fr-primary-soft);
            border-color: var(--fr-primary);
            color: var(--fr-primary);
            box-shadow: 0 0 0 1px var(--fr-primary);
        }

        .fr-meeting-bar {
            display: flex;
            flex-direction: column;
            gap: 0.65rem;
        }
        .fr-meeting-row {
            display: flex;
            align-items: center;
            gap: 0.5rem;
            min-width: 0;
        }
        .fr-meeting-row .fr-select { flex: 1; min-width: 0; }
        .fr-meter-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 0.8rem;
            font-weight: 700;
            color: var(--fr-ink-soft);
            margin-bottom: 0.3rem;
        }

        /* 辨識鏡頭主視窗 */
        .fr-stage-card {
            background: var(--fr-card);
            border: 1px solid var(--fr-line);
            border-radius: 1rem;
            overflow: hidden;
            box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);
        }
        .fr-viewport {
            position: relative;
            width: 100%;
            aspect-ratio: 4 / 3;
            max-height: 460px;
            background: #0b1221;
            overflow: hidden;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        @media (max-width: 540px) {
            .fr-viewport { aspect-ratio: 3 / 4; max-height: 480px; }
        }
        .fr-viewport video,
        .fr-viewport canvas.fr-hud-canvas {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
        }
        .fr-viewport.mirror video { transform: scaleX(-1); }
        .fr-viewport canvas.fr-hud-canvas { pointer-events: none; z-index: 2; }

        .fr-standby {
            position: relative;
            z-index: 3;
            color: #cbd5e1;
            text-align: center;
            padding: 1.5rem;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 0.65rem;
        }
        .fr-standby-ico {
            width: 3.5rem;
            height: 3.5rem;
            border-radius: 1rem;
            background: rgba(255, 255, 255, 0.08);
            border: 1px solid rgba(255, 255, 255, 0.14);
            color: #5eead4;
            display: grid;
            place-items: center;
        }

        /* 鏡頭上方時鐘與狀態提示 */
        .fr-hud-top {
            position: absolute;
            top: 0.65rem;
            left: 0.7rem;
            right: 0.7rem;
            z-index: 4;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            pointer-events: none;
        }
        .fr-hud-chip {
            background: rgba(15, 23, 42, 0.74);
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            color: #f8fafc;
            border: 1px solid rgba(255, 255, 255, 0.14);
            border-radius: 999px;
            padding: 0.28rem 0.68rem;
            font-size: 0.78rem;
            font-weight: 700;
            font-variant-numeric: tabular-nums;
            display: inline-flex;
            align-items: center;
            gap: 0.32rem;
        }
        .fr-hud-chip.live-dot::before {
            content: '';
            width: 0.45rem;
            height: 0.45rem;
            border-radius: 999px;
            background: #2dd4bf;
            display: inline-block;
        }

        .fr-hud-bottom {
            position: absolute;
            left: 0.7rem;
            right: 0.7rem;
            bottom: 0.7rem;
            z-index: 4;
            background: rgba(15, 23, 42, 0.82);
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            color: #ffffff;
            border: 1px solid rgba(255, 255, 255, 0.12);
            border-radius: 0.75rem;
            padding: 0.58rem 0.85rem;
            font-size: 0.85rem;
            font-weight: 600;
            text-align: center;
            transition: background 0.18s;
        }
        .fr-hud-bottom.ok { background: rgba(15, 118, 110, 0.92); }
        .fr-hud-bottom.warn { background: rgba(180, 83, 9, 0.92); }
        .fr-hud-bottom.info { background: rgba(37, 99, 235, 0.92); }

        .fr-cam-controls {
            padding: 0.85rem 1rem;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.55rem;
            flex-wrap: wrap;
            border-top: 1px solid var(--fr-line-soft);
        }

        /* 核驗成功結果卡 */
        .fr-result-card {
            display: none;
            background: var(--fr-primary-soft);
            border: 1.5px solid #5eead4;
            border-radius: 0.95rem;
            padding: 0.9rem 1rem;
            align-items: center;
            gap: 0.85rem;
            animation: frPopIn 0.2s ease-out;
        }
        .fr-result-card.show { display: flex; }
        .fr-result-card.is-dup {
            background: var(--fr-blue-soft);
            border-color: #93c5fd;
        }
        @keyframes frPopIn {
            from { opacity: 0; transform: translateY(-6px); }
            to { opacity: 1; transform: translateY(0); }
        }
        .fr-result-avatar {
            width: 3.3rem;
            height: 3.3rem;
            border-radius: 0.8rem;
            object-fit: cover;
            border: 2px solid #ffffff;
            box-shadow: 0 2px 8px rgba(15, 23, 42, 0.1);
            flex-shrink: 0;
            background: #e2e8f0;
        }

        /* 近期簽到快覽 */
        .fr-recent-row {
            display: flex;
            align-items: center;
            gap: 0.7rem;
            padding: 0.55rem 0;
            border-bottom: 1px solid var(--fr-line-soft);
        }
        .fr-recent-row:last-child { border-bottom: none; padding-bottom: 0; }
        .fr-recent-thumb {
            width: 2.35rem;
            height: 2.35rem;
            border-radius: 0.6rem;
            object-fit: cover;
            background: var(--fr-line-soft);
            border: 1px solid var(--fr-line);
            flex-shrink: 0;
        }

        /* 設定摺疊與會議人員勾選 */
        .fr-setting-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.75rem;
            padding: 0.45rem 0;
            border-bottom: 1px solid var(--fr-line-soft);
            font-size: 0.86rem;
        }
        .fr-setting-row:last-child { border-bottom: none; }
        .fr-attendee-list {
            max-height: 12.5rem;
            overflow-y: auto;
            border: 1px solid var(--fr-line);
            border-radius: 0.65rem;
            padding: 0.35rem 0.55rem;
            background: var(--fr-bg);
            display: flex;
            flex-direction: column;
            gap: 0.25rem;
        }
        .fr-attendee-opt {
            display: flex;
            align-items: center;
            gap: 0.5rem;
            padding: 0.35rem 0.25rem;
            font-size: 0.86rem;
            cursor: pointer;
        }
        .fr-attendee-opt input {
            width: 1.05rem;
            height: 1.05rem;
            accent-color: var(--fr-primary);
        }
    `;
    document.head.appendChild(style);
}

// ===== Web Audio API 零外部檔提示音效 =====
let audioCtx = null;
function unlockAudio() {
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtx) audioCtx = new Ctx();
        if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch { /* ignore */ }
}

function playTone(type = 'success') {
    try {
        if (!audioCtx) unlockAudio();
        if (!audioCtx) return;
        const now = audioCtx.currentTime;
        const notes = type === 'success'
            ? [{ f: 880, t: 0, d: 0.1 }, { f: 1174.66, t: 0.11, d: 0.18 }]
            : [{ f: 440, t: 0, d: 0.12 }];

        notes.forEach((n) => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(n.f, now + n.t);
            gain.gain.setValueAtTime(0.001, now + n.t);
            gain.gain.exponentialRampToValueAtTime(0.16, now + n.t + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(now + n.t);
            osc.stop(now + n.t + n.d + 0.02);
        });
    } catch { /* ignore */ }
}

function drawCornerBox(ctx, x, y, w, h, color, label) {
    const corner = Math.max(16, Math.min(34, Math.min(w, h) * 0.22));
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';

    ctx.beginPath();
    // 左上
    ctx.moveTo(x, y + corner); ctx.lineTo(x, y); ctx.lineTo(x + corner, y);
    // 右上
    ctx.moveTo(x + w - corner, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + corner);
    // 右下
    ctx.moveTo(x + w, y + h - corner); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - corner, y + h);
    // 左下
    ctx.moveTo(x + corner, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - corner);
    ctx.stroke();

    if (label) {
        ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft JhengHei", sans-serif';
        const padX = 10;
        const textW = ctx.measureText(label).width;
        const boxW = textW + padX * 2;
        const boxH = 30;
        const ly = Math.max(8, y - boxH - 8);
        const lx = Math.max(8, Math.min(ctx.canvas.width - boxW - 8, x));

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(lx, ly, boxW, boxH, 8) : ctx.rect(lx, ly, boxW, boxH);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, lx + padX, ly + boxH / 2 + 1);
    }
    ctx.restore();
}

export async function mountScanner(stageEl, shared) {
    injectScannerStyles();

    const {
        getState,
        bootEngine,
        showToast,
        updatePrefs,
        saveMeeting,
        saveFaceLog,
        switchTab,
        utils
    } = shared;
    const { esc, toDateStr, toTimeStr } = utils;

    const state = getState();
    let mode = 'attendance'; // 'attendance' | 'meeting'
    let action = new Date().getHours() < 12 ? '上班' : '下班';
    let selectedMeetingId = state.meetings[0]?.id || '';
    let facingMode = 'user';
    let running = false;
    let stream = null;
    let loopTimer = 0;
    let pauseUntil = 0;
    let pendingBlink = null;
    let activeModal = null;
    let resultHideTimer = 0;

    const consensus = createConsensusTracker(3);

    if (!state.people.length) {
        stageEl.innerHTML = `
            <div class="fr-empty">
                <div style="color:var(--fr-primary);">${iconSvg('users', 34)}</div>
                <div class="fr-empty-title">尚無人員特徵名單</div>
                <div class="fr-empty-sub">開始刷卡或會議簽到前，請先到「人員名單」建立至少 1 位人員的 3 組角度特徵。</div>
                <button type="button" class="fr-btn primary" id="frScGoDir">
                    ${iconSvg('plus', 15)}
                    <span>前往人員名單建檔</span>
                </button>
            </div>
        `;
        stageEl.querySelector('#frScGoDir')?.addEventListener('click', () => switchTab('directory'));
        return { cleanup: () => { } };
    }

    stageEl.innerHTML = `
        <div class="fr-mode-bar">
            <div class="fr-mode-seg" role="tablist" aria-label="簽到模式">
                <button type="button" class="fr-mode-btn active" data-sc-mode="attendance">
                    ${iconSvg('clock', 15)}
                    <span>上下班刷卡</span>
                </button>
                <button type="button" class="fr-mode-btn" data-sc-mode="meeting">
                    ${iconSvg('calendar', 15)}
                    <span>會議簽到</span>
                </button>
            </div>
            <button type="button" class="fr-btn sm" id="frScOpenPrefs">
                ${iconSvg('sliders', 14)}
                <span>辨識參數</span>
            </button>
        </div>

        <!-- 考勤動作列 -->
        <div id="frScAttWrap" class="fr-action-pills">
            ${ATTENDANCE_ACTIONS.map((a) => `
                <button type="button" class="fr-action-pill${a === action ? ' active' : ''}" data-sc-act="${a}">${a}</button>
            `).join('')}
        </div>

        <!-- 會議場次選擇與出席進度 -->
        <div id="frScMeetWrap" class="fr-card fr-meeting-bar" style="display:none;">
            <div class="fr-meeting-row">
                <select id="frScMeetSelect" class="fr-select"></select>
                <button type="button" class="fr-btn soft sm" id="frScNewMeet">
                    ${iconSvg('plus', 14)}
                    <span>新增會議</span>
                </button>
            </div>
            <div id="frScMeetProgress" style="display:none;">
                <div class="fr-meter-head">
                    <span id="frScMeetMeta"></span>
                    <span id="frScMeetRatio" style="color:var(--fr-primary);font-variant-numeric:tabular-nums;"></span>
                </div>
                <div class="fr-progress-track">
                    <div class="fr-progress-fill" id="frScMeetFill" style="width:0%;"></div>
                </div>
            </div>
        </div>

        <!-- 最新簽到核驗結果卡 -->
        <div id="frScResultCard" class="fr-result-card" role="status" aria-live="polite"></div>

        <!-- 鏡頭掃描主卡 -->
        <section class="fr-stage-card">
            <div class="fr-viewport mirror" id="frScViewport">
                <video id="frScVideo" playsinline muted autoplay></video>
                <canvas id="frScCanvas" class="fr-hud-canvas"></canvas>

                <div class="fr-hud-top">
                    <span class="fr-hud-chip" id="frScLiveChip">待機中</span>
                    <span class="fr-hud-chip" id="frScClock">--:--:--</span>
                </div>

                <div class="fr-standby" id="frScStandby">
                    <div class="fr-standby-ico">${iconSvg('scan', 28)}</div>
                    <div style="font-size:0.96rem;font-weight:700;color:#ffffff;">點擊下方「開始辨識」啟動鏡頭</div>
                    <div style="font-size:0.78rem;color:#94a3b8;max-width:260px;line-height:1.5;">採連續 3 幀共識比對與本機防翻拍檢核，影像不離開裝置。</div>
                </div>

                <div class="fr-hud-bottom" id="frScHudMsg" style="display:none;">準備就緒，請面向鏡頭</div>
            </div>

            <div class="fr-cam-controls">
                <div style="display:flex;gap:0.45rem;flex-wrap:wrap;flex:1;">
                    <button type="button" class="fr-btn primary" id="frScToggleCam" style="flex:1;min-width:130px;">
                        ${iconSvg('camera', 16)}
                        <span>開始辨識</span>
                    </button>
                    <button type="button" class="fr-btn" id="frScFlipCam" title="切換前後鏡頭">
                        ${iconSvg('sparkles', 15)}
                        <span>切換鏡頭</span>
                    </button>
                </div>
                <span class="fr-pill" id="frScRuleHint"></span>
            </div>
        </section>

        <!-- 即時近期紀錄快覽 -->
        <section class="fr-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
                <strong style="font-size:0.92rem;" id="frScRecentTitle">今日最近刷卡紀錄</strong>
                <button type="button" class="fr-btn sm" id="frScGoHistory">
                    <span>全部紀錄</span>
                    ${iconSvg('chevronRight', 14)}
                </button>
            </div>
            <div id="frScRecentList"></div>
        </section>
    `;

    const $ = (id) => stageEl.querySelector(`#${id}`);

    function closeModal() {
        if (activeModal) {
            activeModal.remove();
            activeModal = null;
        }
    }

    function updateClock() {
        const el = $('frScClock');
        if (el) el.textContent = toTimeStr(new Date());
    }
    updateClock();
    const clockInterval = setInterval(updateClock, 1000);

    function setHud(text, tone = '') {
        const el = $('frScHudMsg');
        if (!el) return;
        el.style.display = 'block';
        el.className = `fr-hud-bottom${tone ? ` ${tone}` : ''}`;
        el.textContent = text;
    }

    function updateRuleHint() {
        const { prefs } = getState();
        const pct = Math.round((prefs.threshold || 0.66) * 100);
        const spoofText = mode === 'meeting'
            ? (prefs.spoofMode === 'off' ? '防偽關閉' : '快速防偽')
            : (prefs.spoofMode === 'strict' ? '嚴格防偽' : prefs.spoofMode === 'standard' ? '標準防偽' : '防偽關閉');
        const blinkText = (mode === 'attendance' && prefs.requireBlink) ? ' · 須眨眼' : '';
        $('frScRuleHint').textContent = `門檻 ${pct}% · ${spoofText}${blinkText}`;
    }

    function renderMeetingControls() {
        const { meetings, logs } = getState();
        const sel = $('frScMeetSelect');
        if (!meetings.length) {
            selectedMeetingId = '';
            sel.innerHTML = '<option value="">尚未建立會議場次，請點右側新增</option>';
            $('frScMeetProgress').style.display = 'none';
            return;
        }

        if (!meetings.some((m) => m.id === selectedMeetingId)) {
            selectedMeetingId = meetings[0].id;
        }
        sel.innerHTML = meetings.map((m) =>
            `<option value="${esc(m.id)}"${m.id === selectedMeetingId ? ' selected' : ''}>${esc(m.date)} ${esc(m.startTime || '')}｜${esc(m.title)}</option>`
        ).join('');

        const cur = meetings.find((m) => m.id === selectedMeetingId);
        if (!cur) return;

        const meetLogs = logs.filter((l) => l.mode === 'meeting' && l.meetingId === cur.id);
        const signedSet = new Set(meetLogs.map((l) => l.personId));
        const expected = Array.isArray(cur.expectedPersonIds) ? cur.expectedPersonIds : [];

        $('frScMeetProgress').style.display = 'block';
        if (expected.length > 0) {
            const matchedExpected = expected.filter((id) => signedSet.has(id)).length;
            const pct = Math.round((matchedExpected / expected.length) * 100);
            $('frScMeetMeta').textContent = `開始時間 ${cur.date} ${cur.startTime || '--:--'}（應到 ${expected.length} 人）`;
            $('frScMeetRatio').textContent = `已簽到 ${matchedExpected} / ${expected.length} 人 (${pct}%)`;
            $('frScMeetFill').style.width = `${pct}%`;
        } else {
            $('frScMeetMeta').textContent = `開放式簽到 · ${cur.date} ${cur.startTime || '--:--'}`;
            $('frScMeetRatio').textContent = `累計已簽到 ${signedSet.size} 人`;
            $('frScMeetFill').style.width = signedSet.size > 0 ? '100%' : '0%';
        }
    }

    function renderRecentLogs() {
        const { logs } = getState();
        const today = toDateStr(new Date());
        let list = [];
        if (mode === 'meeting') {
            $('frScRecentTitle').textContent = '本場會議最新簽到';
            list = selectedMeetingId
                ? logs.filter((l) => l.mode === 'meeting' && l.meetingId === selectedMeetingId)
                : [];
        } else {
            $('frScRecentTitle').textContent = '今日最近刷卡紀錄';
            list = logs.filter((l) => l.mode === 'attendance' && l.date === today);
        }

        const host = $('frScRecentList');
        if (!list.length) {
            host.innerHTML = `<div style="font-size:0.83rem;color:var(--fr-muted);padding:0.5rem 0;">${mode === 'meeting' ? '本場會議尚無人簽到。' : '今日尚無刷卡紀錄。'}</div>`;
            return;
        }

        host.innerHTML = list.slice(0, 5).map((l) => {
            const badgeCls = l.action === '遲到' ? 'warn' : (l.action === '下班' ? 'blue' : 'ok');
            return `
                <div class="fr-recent-row">
                    ${l.snapshot
                    ? `<img class="fr-recent-thumb" src="${l.snapshot}" alt="${esc(l.personName)}" />`
                    : `<div class="fr-recent-thumb" style="display:grid;place-items:center;color:var(--fr-muted);">${iconSvg('userCheck', 16)}</div>`}
                    <div style="flex:1;min-width:0;">
                        <div style="font-size:0.9rem;font-weight:700;color:var(--fr-ink);display:flex;align-items:center;gap:0.35rem;flex-wrap:wrap;">
                            <span>${esc(l.personName)}</span>
                            <span class="fr-pill ${badgeCls}">${esc(l.action)}</span>
                        </div>
                        <div style="font-size:0.76rem;color:var(--fr-muted);margin-top:0.1rem;">
                            ${esc([l.empNo, l.dept, `相似度 ${Math.round((l.similarity || 0) * 100)}%`].filter(Boolean).join(' · '))}
                        </div>
                    </div>
                    <div style="font-size:0.84rem;font-weight:700;color:var(--fr-ink-soft);font-variant-numeric:tabular-nums;">
                        ${esc(l.time || (l.timestamp || '').slice(11, 19))}
                    </div>
                </div>
            `;
        }).join('');
    }

    function showResultBanner({ person, tagText, subText, snapshot, isDuplicate = false }) {
        const card = $('frScResultCard');
        if (!card) return;
        const avatar = snapshot || person.avatar || person.samples?.[0]?.avatar || '';
        card.className = `fr-result-card show${isDuplicate ? ' is-dup' : ''}`;
        card.innerHTML = `
            ${avatar ? `<img class="fr-result-avatar" src="${avatar}" alt="${esc(person.name)}" />` : ''}
            <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">
                    <strong style="font-size:1.02rem;color:var(--fr-ink);">${esc(person.name)}</strong>
                    <span class="fr-pill ${isDuplicate ? 'blue' : 'ok'}">${esc(tagText)}</span>
                </div>
                <div style="font-size:0.8rem;color:var(--fr-ink-soft);margin-top:0.2rem;">${esc(subText)}</div>
            </div>
            <span style="color:${isDuplicate ? 'var(--fr-blue)' : 'var(--fr-primary)'};flex-shrink:0;">
                ${iconSvg('checkCircle', 24)}
            </span>
        `;
        clearTimeout(resultHideTimer);
        resultHideTimer = setTimeout(() => {
            if (card) card.classList.remove('show');
        }, 5500);
    }

    // ===== 寫入簽到紀錄（含防重複冷卻 / 會議單次檢查）=====
    async function commitRecognition({ person, avgScore, real, live, blinkVerified, video, faceBox }) {
        const { logs, meetings, prefs } = getState();
        const now = new Date();
        const today = toDateStr(now);
        const nowTime = toTimeStr(now);
        const snapshot = cropFaceThumbnail(video, faceBox, 160, 0.76);

        if (mode === 'meeting') {
            const curMeet = meetings.find((m) => m.id === selectedMeetingId);
            if (!curMeet) {
                setHud('請先建立或選擇會議場次', 'warn');
                return;
            }
            const already = logs.find((l) => l.mode === 'meeting' && l.meetingId === curMeet.id && l.personId === person.id);
            if (already) {
                if (prefs.soundEnabled) playTone('info');
                setHud(`${person.name} 已完成本場會議簽到（${already.time || ''}）`, 'info');
                showResultBanner({
                    person,
                    tagText: '已簽到',
                    subText: `本場會議已於 ${already.time || ''} 完成簽到，不重複紀錄`,
                    snapshot,
                    isDuplicate: true
                });
                pauseUntil = Date.now() + 2000;
                return;
            }

            // 判斷準時 / 遲到
            let meetStatus = '準時';
            if (curMeet.date && curMeet.startTime) {
                const startDt = new Date(`${curMeet.date}T${curMeet.startTime}:00`);
                if (!Number.isNaN(startDt.getTime()) && now.getTime() > startDt.getTime() + 60000) {
                    meetStatus = '遲到';
                }
            }

            await saveFaceLog({
                id: `fl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                mode: 'meeting',
                action: meetStatus,
                meetingId: curMeet.id,
                meetingTitle: curMeet.title,
                personId: person.id,
                personName: person.name,
                empNo: person.empNo || '',
                dept: person.dept || '',
                similarity: +avgScore.toFixed(4),
                realScore: +real.toFixed(3),
                liveScore: +live.toFixed(3),
                livenessPassed: prefs.spoofMode !== 'off',
                blinkVerified: Boolean(blinkVerified),
                snapshot,
                timestamp: now.toISOString(),
                date: today,
                time: nowTime
            });

            if (prefs.soundEnabled) playTone('success');
            setHud(`會議簽到成功：${person.name}（${meetStatus}）`, 'ok');
            showResultBanner({
                person,
                tagText: `會議 ${meetStatus}`,
                subText: `${curMeet.title} · ${nowTime} · 相似度 ${Math.round(avgScore * 100)}%`,
                snapshot,
                isDuplicate: false
            });
            renderMeetingControls();
            renderRecentLogs();
            pauseUntil = Date.now() + 2000;
            return;
        }

        // 上下班刷卡模式：檢查冷卻時間
        const cooldownMs = Math.max(10, Number(prefs.cooldownSec || 180)) * 1000;
        const recentSame = logs.find((l) =>
            l.mode === 'attendance'
            && l.personId === person.id
            && l.action === action
            && l.timestamp
            && (now.getTime() - new Date(l.timestamp).getTime()) < cooldownMs
        );

        if (recentSame) {
            const leftSec = Math.max(1, Math.ceil((cooldownMs - (now.getTime() - new Date(recentSame.timestamp).getTime())) / 1000));
            if (prefs.soundEnabled) playTone('info');
            setHud(`${person.name} 剛已完成「${action}」刷卡（冷卻剩 ${leftSec} 秒）`, 'info');
            showResultBanner({
                person,
                tagText: `重複${action}略過`,
                subText: `已於 ${recentSame.time || ''} 刷卡，冷卻時間剩餘 ${leftSec} 秒`,
                snapshot,
                isDuplicate: true
            });
            pauseUntil = Date.now() + 2200;
            return;
        }

        await saveFaceLog({
            id: `fl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            mode: 'attendance',
            action,
            meetingId: '',
            meetingTitle: '',
            personId: person.id,
            personName: person.name,
            empNo: person.empNo || '',
            dept: person.dept || '',
            similarity: +avgScore.toFixed(4),
            realScore: +real.toFixed(3),
            liveScore: +live.toFixed(3),
            livenessPassed: prefs.spoofMode !== 'off',
            blinkVerified: Boolean(blinkVerified),
            snapshot,
            timestamp: now.toISOString(),
            date: today,
            time: nowTime
        });

        if (prefs.soundEnabled) playTone('success');
        setHud(`刷卡成功：${person.name}（${action} ${nowTime}）`, 'ok');
        showResultBanner({
            person,
            tagText: `${action}成功`,
            subText: `${[person.empNo, person.dept].filter(Boolean).join(' · ')} · ${nowTime} · 相似度 ${Math.round(avgScore * 100)}%`,
            snapshot,
            isDuplicate: false
        });
        renderRecentLogs();
        pauseUntil = Date.now() + 2400;
    }

    // ===== 鏡頭控制與即時辨識迴圈 =====
    function stopCamera() {
        running = false;
        clearTimeout(loopTimer);
        consensus.reset();
        pendingBlink = null;

        if (stream) {
            stream.getTracks().forEach((t) => t.stop());
            stream = null;
        }
        const video = $('frScVideo');
        if (video) video.srcObject = null;

        const canvas = $('frScCanvas');
        if (canvas) {
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }

        const standby = $('frScStandby');
        if (standby) standby.style.display = 'flex';
        const hud = $('frScHudMsg');
        if (hud) hud.style.display = 'none';
        const chip = $('frScLiveChip');
        if (chip) {
            chip.className = 'fr-hud-chip';
            chip.textContent = '待機中';
        }
        const toggleBtn = $('frScToggleCam');
        if (toggleBtn) {
            toggleBtn.className = 'fr-btn primary';
            toggleBtn.innerHTML = `${iconSvg('camera', 16)}<span>開始辨識</span>`;
        }
    }

    async function startCamera() {
        if (mode === 'meeting' && !selectedMeetingId) {
            showToast('請先建立一場會議再開始簽到');
            openNewMeetingModal();
            return;
        }

        unlockAudio();
        stopCamera();

        const standby = $('frScStandby');
        const chip = $('frScLiveChip');
        const toggleBtn = $('frScToggleCam');
        const viewport = $('frScViewport');
        const video = $('frScVideo');
        const canvas = $('frScCanvas');

        standby.style.display = 'none';
        setHud('正在確認本機 AI 引擎與鏡頭...');

        const ok = await bootEngine();
        if (!ok) {
            stopCamera();
            return;
        }

        viewport.classList.toggle('mirror', facingMode === 'user');
        try {
            stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode, width: { ideal: 720 }, height: { ideal: 540 } },
                audio: false
            });
            video.srcObject = stream;
            await video.play();
        } catch (err) {
            stopCamera();
            alert(`無法開啟鏡頭：${err?.message || err}`);
            return;
        }

        running = true;
        chip.className = 'fr-hud-chip live-dot';
        chip.textContent = mode === 'meeting' ? '會議掃描中' : `刷卡掃描中 · ${action}`;
        toggleBtn.className = 'fr-btn danger';
        toggleBtn.innerHTML = `${iconSvg('x', 16)}<span>停止鏡頭</span>`;
        setHud('請面向鏡頭，保持臉部清晰');

        const scanLoop = async () => {
            if (!running) return;
            if (video.readyState >= 2) {
                try {
                    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
                        canvas.width = video.videoWidth || 640;
                        canvas.height = video.videoHeight || 480;
                    }
                    const ctx = canvas.getContext('2d');
                    ctx.clearRect(0, 0, canvas.width, canvas.height);

                    const det = await detectFace(video, { strictPose: mode === 'attendance' });
                    const { people, prefs } = getState();
                    const nowTs = Date.now();

                    if (nowTs < pauseUntil) {
                        if (det.primary) {
                            const [bx, by, bw, bh] = det.primary.box;
                            const drawX = facingMode === 'user' ? (canvas.width - bx - bw) : bx;
                            drawCornerBox(ctx, drawX, by, bw, bh, '#14b8a6', '');
                        }
                        loopTimer = setTimeout(scanLoop, 140);
                        return;
                    }

                    if (!det.primary) {
                        consensus.reset();
                        pendingBlink = null;
                        setHud('請將臉部移入畫面中央');
                        loopTimer = setTimeout(scanLoop, 140);
                        return;
                    }

                    const [bx, by, bw, bh] = det.primary.box;
                    const drawX = facingMode === 'user' ? (canvas.width - bx - bw) : bx;

                    // 1. 若處於「等待眨眼」階段
                    if (pendingBlink) {
                        if (nowTs > pendingBlink.expiresAt) {
                            pendingBlink = null;
                            consensus.reset();
                            setHud('眨眼確認逾時，請重新正視鏡頭', 'warn');
                        } else if (det.blinked) {
                            const target = pendingBlink;
                            pendingBlink = null;
                            consensus.reset();
                            drawCornerBox(ctx, drawX, by, bw, bh, '#14b8a6', `${target.person.name} · 活體通過`);
                            await commitRecognition({
                                ...target,
                                blinkVerified: true,
                                video,
                                faceBox: det.primary.box
                            });
                        } else {
                            drawCornerBox(ctx, drawX, by, bw, bh, '#2563eb', `${pendingBlink.person.name} · 請眨眼`);
                            setHud(`已辨識為 ${pendingBlink.person.name}，請自然眨眼一次完成刷卡`, 'info');
                        }
                        loopTimer = setTimeout(scanLoop, 100);
                        return;
                    }

                    // 2. 影像品質閘門
                    if (!det.quality.ok) {
                        consensus.reset();
                        drawCornerBox(ctx, drawX, by, bw, bh, '#f59e0b', '');
                        setHud(det.quality.reason, 'warn');
                        loopTimer = setTimeout(scanLoop, 130);
                        return;
                    }

                    // 3. 防翻拍與活體檢核
                    const effectiveSpoofMode = mode === 'meeting'
                        ? (prefs.spoofMode === 'off' ? 'off' : 'standard')
                        : prefs.spoofMode;
                    const spoof = checkAntiSpoof(det.primary, { mode: effectiveSpoofMode });
                    if (!spoof.ok) {
                        consensus.reset();
                        drawCornerBox(ctx, drawX, by, bw, bh, '#ef4444', '防偽未通過');
                        setHud(`${spoof.reason}（真實度 ${Math.round(spoof.real * 100)}%）`, 'warn');
                        loopTimer = setTimeout(scanLoop, 140);
                        return;
                    }

                    // 4. 多樣本比對 + 差距檢查
                    const match = matchAgainstDirectory(det.primary.embedding, people, {
                        threshold: Number(prefs.threshold || 0.66),
                        minMargin: Number(prefs.minMargin || 0.05)
                    });

                    if (!match.matched || !match.person) {
                        consensus.reset();
                        drawCornerBox(ctx, drawX, by, bw, bh, '#ef4444', '未辨識人員');
                        setHud(match.reason || '未找到相符人員，請調整光線或角度');
                        loopTimer = setTimeout(scanLoop, 130);
                        return;
                    }

                    // 5. 連續 3 幀共識鎖定
                    const prog = consensus.push(match.person.id, match.score);
                    const pct = Math.round(match.score * 100);
                    drawCornerBox(ctx, drawX, by, bw, bh, '#14b8a6', `${match.person.name} ${pct}% (${prog.streak}/${prog.required})`);

                    if (!prog.confirmed) {
                        setHud(`核驗中：${match.person.name}（${prog.streak}/${prog.required}），請保持穩定`);
                    } else if (mode === 'attendance' && prefs.requireBlink) {
                        pendingBlink = {
                            person: match.person,
                            avgScore: prog.avgScore,
                            real: spoof.real,
                            live: spoof.live,
                            expiresAt: nowTs + 6000
                        };
                        setHud(`已辨識為 ${match.person.name}，請自然眨眼一次完成刷卡`, 'info');
                    } else {
                        consensus.reset();
                        await commitRecognition({
                            person: match.person,
                            avgScore: prog.avgScore,
                            real: spoof.real,
                            live: spoof.live,
                            blinkVerified: false,
                            video,
                            faceBox: det.primary.box
                        });
                    }
                } catch (err) {
                    console.warn('Scan frame warning:', err);
                }
            }
            if (running) loopTimer = setTimeout(scanLoop, 110);
        };

        scanLoop();
    }

    // ===== 新增會議場次彈窗 =====
    function openNewMeetingModal() {
        closeModal();
        const { people } = getState();
        const now = new Date();
        const defaultTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

        const overlay = document.createElement('div');
        overlay.className = 'fr-overlay';
        overlay.innerHTML = `
            <div class="fr-overlay-panel" role="dialog" aria-modal="true" aria-label="新增會議場次">
                <div class="fr-overlay-head">
                    <button type="button" class="fr-icon-btn" id="frNM_Close" aria-label="取消">${iconSvg('x', 18)}</button>
                    <strong style="font-size:1rem;">新增會議簽到場次</strong>
                    <button type="button" class="fr-btn primary sm" id="frNM_Save">建立</button>
                </div>
                <div class="fr-overlay-body">
                    <div class="fr-card">
                        <div class="fr-field">
                            <label for="frNM_Title">會議名稱（必填）</label>
                            <input type="text" id="frNM_Title" class="fr-input" placeholder="例如：週一專案進度例會" />
                        </div>
                        <div class="fr-grid-2">
                            <div class="fr-field">
                                <label for="frNM_Date">日期</label>
                                <input type="date" id="frNM_Date" class="fr-input" value="${toDateStr(now)}" />
                            </div>
                            <div class="fr-field">
                                <label for="frNM_Time">開始時間（逾 1 分鐘記遲到）</label>
                                <input type="time" id="frNM_Time" class="fr-input" value="${defaultTime}" />
                            </div>
                        </div>
                    </div>

                    <div class="fr-card">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
                            <strong style="font-size:0.9rem;">應到人員名單（可全不選作開放簽到）</strong>
                            <button type="button" class="fr-btn sm" id="frNM_All">全選</button>
                        </div>
                        <div class="fr-attendee-list">
                            ${people.map((p) => `
                                <label class="fr-attendee-opt">
                                    <input type="checkbox" value="${esc(p.id)}" checked />
                                    <span>${esc(p.name)}${p.empNo ? ` (${esc(p.empNo)})` : ''}${p.dept ? ` · ${esc(p.dept)}` : ''}</span>
                                </label>
                            `).join('')}
                        </div>
                    </div>
                </div>
            </div>
        `;

        overlay.querySelector('#frNM_Close').addEventListener('click', closeModal);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });

        let allChecked = true;
        overlay.querySelector('#frNM_All').addEventListener('click', (e) => {
            allChecked = !allChecked;
            overlay.querySelectorAll('.fr-attendee-opt input').forEach((cb) => { cb.checked = allChecked; });
            e.target.textContent = allChecked ? '全取消' : '全選';
        });

        overlay.querySelector('#frNM_Save').addEventListener('click', async () => {
            const title = overlay.querySelector('#frNM_Title').value.trim();
            if (!title) return showToast('請輸入會議名稱');
            const expectedPersonIds = Array.from(overlay.querySelectorAll('.fr-attendee-opt input:checked')).map((cb) => cb.value);
            const meeting = {
                id: `fm_${Date.now()}`,
                title,
                date: overlay.querySelector('#frNM_Date').value || toDateStr(now),
                startTime: overlay.querySelector('#frNM_Time').value || defaultTime,
                expectedPersonIds,
                createdAt: new Date().toISOString()
            };
            await saveMeeting(meeting);
            selectedMeetingId = meeting.id;
            closeModal();
            renderMeetingControls();
            renderRecentLogs();
            showToast(`已建立會議「${title}」`);
        });

        document.body.appendChild(overlay);
        activeModal = overlay;
    }

    // ===== 辨識參數與防偽設定彈窗 =====
    function openPrefsModal() {
        closeModal();
        const { prefs } = getState();
        const overlay = document.createElement('div');
        overlay.className = 'fr-overlay';
        overlay.innerHTML = `
            <div class="fr-overlay-panel" role="dialog" aria-modal="true" aria-label="辨識參數設定">
                <div class="fr-overlay-head">
                    <button type="button" class="fr-icon-btn" id="frPR_Close" aria-label="關閉">${iconSvg('x', 18)}</button>
                    <strong style="font-size:1rem;">辨識靈敏度與防偽設定</strong>
                    <button type="button" class="fr-btn primary sm" id="frPR_Save">套用</button>
                </div>
                <div class="fr-overlay-body">
                    <div class="fr-card">
                        <div class="fr-field">
                            <label for="frPR_Sens">比對嚴格度（門檻越高越不易誤認）</label>
                            <select id="frPR_Sens" class="fr-select">
                                ${SENSITIVITY_PRESETS.map((p) => `
                                    <option value="${p.threshold}" data-margin="${p.minMargin}"${Math.abs((prefs.threshold || 0.66) - p.threshold) < 0.01 ? ' selected' : ''}>${p.label}</option>
                                `).join('')}
                            </select>
                        </div>

                        <div class="fr-field">
                            <label for="frPR_Spoof">防翻拍與活體等級（考勤刷卡）</label>
                            <select id="frPR_Spoof" class="fr-select">
                                <option value="strict"${prefs.spoofMode === 'strict' ? ' selected' : ''}>嚴格（Anti-Spoof + 活體分數，防照片／螢幕代打卡）</option>
                                <option value="standard"${prefs.spoofMode === 'standard' ? ' selected' : ''}>標準（平衡光線容忍度與防翻拍）</option>
                                <option value="off"${prefs.spoofMode === 'off' ? ' selected' : ''}>關閉防偽（僅在逆光或測試環境使用）</option>
                            </select>
                        </div>

                        <div class="fr-field">
                            <label for="frPR_Cooldown">同動作防重複刷卡冷卻時間</label>
                            <select id="frPR_Cooldown" class="fr-select">
                                <option value="60"${Number(prefs.cooldownSec) === 60 ? ' selected' : ''}>60 秒（1 分鐘）</option>
                                <option value="180"${Number(prefs.cooldownSec) === 180 ? ' selected' : ''}>180 秒（3 分鐘，建議）</option>
                                <option value="300"${Number(prefs.cooldownSec) === 300 ? ' selected' : ''}>300 秒（5 分鐘）</option>
                            </select>
                        </div>

                        <label class="fr-setting-row" style="cursor:pointer;">
                            <div>
                                <div style="font-weight:700;color:var(--fr-ink);">上下班刷卡要求眨眼活體確認</div>
                                <div style="font-size:0.76rem;color:var(--fr-muted);">辨識出人員後需自然眨眼一次才完成打卡</div>
                            </div>
                            <input type="checkbox" id="frPR_Blink" ${prefs.requireBlink ? 'checked' : ''} style="width:1.15rem;height:1.15rem;accent-color:var(--fr-primary);" />
                        </label>

                        <label class="fr-setting-row" style="cursor:pointer;">
                            <div>
                                <div style="font-weight:700;color:var(--fr-ink);">簽到提示音效</div>
                                <div style="font-size:0.76rem;color:var(--fr-muted);">核驗成功時發出清脆提示音</div>
                            </div>
                            <input type="checkbox" id="frPR_Sound" ${prefs.soundEnabled !== false ? 'checked' : ''} style="width:1.15rem;height:1.15rem;accent-color:var(--fr-primary);" />
                        </label>
                    </div>
                </div>
            </div>
        `;

        overlay.querySelector('#frPR_Close').addEventListener('click', closeModal);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });
        overlay.querySelector('#frPR_Save').addEventListener('click', () => {
            const sensSel = overlay.querySelector('#frPR_Sens');
            const chosenOpt = sensSel.options[sensSel.selectedIndex];
            updatePrefs({
                threshold: Number(sensSel.value),
                minMargin: Number(chosenOpt?.dataset.margin || 0.05),
                spoofMode: overlay.querySelector('#frPR_Spoof').value,
                cooldownSec: Number(overlay.querySelector('#frPR_Cooldown').value),
                requireBlink: overlay.querySelector('#frPR_Blink').checked,
                soundEnabled: overlay.querySelector('#frPR_Sound').checked
            });
            updateRuleHint();
            closeModal();
            showToast('已更新辨識與防偽參數');
        });

        document.body.appendChild(overlay);
        activeModal = overlay;
    }

    // ===== 事件綁定 =====
    stageEl.querySelectorAll('[data-sc-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
            mode = btn.dataset.scMode;
            stageEl.querySelectorAll('[data-sc-mode]').forEach((b) => b.classList.toggle('active', b === btn));
            $('frScAttWrap').style.display = mode === 'attendance' ? 'grid' : 'none';
            $('frScMeetWrap').style.display = mode === 'meeting' ? 'flex' : 'none';
            consensus.reset();
            pendingBlink = null;
            if (running) {
                $('frScLiveChip').textContent = mode === 'meeting' ? '會議掃描中' : `刷卡掃描中 · ${action}`;
            }
            updateRuleHint();
            renderMeetingControls();
            renderRecentLogs();
        });
    });

    stageEl.querySelectorAll('[data-sc-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
            action = btn.dataset.scAct;
            stageEl.querySelectorAll('[data-sc-act]').forEach((b) => b.classList.toggle('active', b === btn));
            if (running && mode === 'attendance') {
                $('frScLiveChip').textContent = `刷卡掃描中 · ${action}`;
            }
        });
    });

    $('frScMeetSelect').addEventListener('change', (e) => {
        selectedMeetingId = e.target.value;
        renderMeetingControls();
        renderRecentLogs();
    });
    $('frScNewMeet').addEventListener('click', openNewMeetingModal);
    $('frScOpenPrefs').addEventListener('click', openPrefsModal);

    $('frScToggleCam').addEventListener('click', () => {
        if (running) stopCamera();
        else startCamera();
    });

    $('frScFlipCam').addEventListener('click', () => {
        facingMode = facingMode === 'user' ? 'environment' : 'user';
        if (running) startCamera();
        else $('frScViewport').classList.toggle('mirror', facingMode === 'user');
    });

    $('frScGoHistory').addEventListener('click', () => switchTab('history'));

    const onVisibility = () => {
        if (document.hidden && running) stopCamera();
    };
    document.addEventListener('visibilitychange', onVisibility);

    updateRuleHint();
    renderMeetingControls();
    renderRecentLogs();

    return {
        cleanup: () => {
            stopCamera();
            closeModal();
            clearInterval(clockInterval);
            clearTimeout(resultHideTimer);
            document.removeEventListener('visibilitychange', onVisibility);
        }
    };
}