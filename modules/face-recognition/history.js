// modules/face-recognition/history.js - 【出勤紀錄】每日上下班明細、會議已到/遲到/未到清冊、防偽稽核檢視與 Excel CSV 匯出
import { iconSvg } from '../../core/icons.js';

function injectHistoryStyles() {
    if (document.getElementById('frHistoryStyles')) return;
    const style = document.createElement('style');
    style.id = 'frHistoryStyles';
    style.textContent = `
        .fr-hist-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex-wrap: wrap;
        }
        .fr-hist-seg {
            display: inline-flex;
            background: var(--fr-card);
            border: 1px solid var(--fr-line);
            border-radius: 0.72rem;
            padding: 0.2rem;
            gap: 0.2rem;
        }
        .fr-hist-seg-btn {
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
        .fr-hist-seg-btn.active {
            background: var(--fr-primary);
            color: #ffffff;
        }

        .fr-filter-card {
            background: var(--fr-card);
            border: 1px solid var(--fr-line);
            border-radius: 0.95rem;
            padding: 0.85rem 0.95rem;
            display: flex;
            flex-direction: column;
            gap: 0.65rem;
        }
        .fr-filter-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex-wrap: wrap;
        }
        .fr-scope-group {
            display: inline-flex;
            background: var(--fr-line-soft);
            border-radius: 999px;
            padding: 0.16rem;
            gap: 0.12rem;
        }
        .fr-scope-btn {
            border: none;
            background: transparent;
            color: var(--fr-muted);
            padding: 0.3rem 0.7rem;
            border-radius: 999px;
            font-size: 0.8rem;
            font-weight: 700;
            font-family: inherit;
            cursor: pointer;
        }
        .fr-scope-btn.active {
            background: var(--fr-card);
            color: var(--fr-primary);
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
        }
        .fr-stepper-bar {
            display: inline-flex;
            align-items: center;
            gap: 0.2rem;
            background: var(--fr-bg);
            border: 1px solid var(--fr-line);
            border-radius: 999px;
            padding: 0.14rem 0.25rem;
        }
        .fr-step-ico {
            border: none;
            background: transparent;
            color: var(--fr-ink-soft);
            width: 1.8rem;
            height: 1.8rem;
            border-radius: 999px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
        }
        .fr-step-ico:hover { background: var(--fr-line-soft); }
        .fr-step-date {
            border: none;
            background: transparent;
            color: var(--fr-ink);
            font-size: 0.84rem;
            font-weight: 700;
            font-family: inherit;
            padding: 0.18rem 0.4rem;
            outline: none;
            font-variant-numeric: tabular-nums;
        }

        /* 數據 KPI 卡片 */
        .fr-kpi-grid {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 0.6rem;
        }
        .fr-kpi-grid.cols-4 {
            grid-template-columns: repeat(4, minmax(0, 1fr));
        }
        @media (max-width: 440px) {
            .fr-kpi-grid.cols-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        .fr-kpi {
            background: var(--fr-card);
            border: 1px solid var(--fr-line);
            border-radius: 0.85rem;
            padding: 0.72rem 0.8rem;
            min-width: 0;
        }
        .fr-kpi-lbl {
            font-size: 0.74rem;
            color: var(--fr-muted);
            font-weight: 600;
            margin-bottom: 0.18rem;
        }
        .fr-kpi-val {
            font-size: 1.18rem;
            font-weight: 800;
            color: var(--fr-ink);
            font-variant-numeric: tabular-nums;
        }
        .fr-kpi-val.ok { color: var(--fr-primary); }
        .fr-kpi-val.warn { color: var(--fr-amber); }
        .fr-kpi-val.danger { color: var(--fr-danger); }

        /* 每日摘要表（首末筆刷卡） */
        .fr-summary-list {
            display: flex;
            flex-direction: column;
            gap: 0.45rem;
        }
        .fr-summary-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.6rem;
            padding: 0.58rem 0.72rem;
            background: var(--fr-bg);
            border: 1px solid var(--fr-line-soft);
            border-radius: 0.7rem;
            flex-wrap: wrap;
        }
        .fr-summary-times {
            display: flex;
            align-items: center;
            gap: 0.4rem;
            flex-wrap: wrap;
            font-size: 0.8rem;
            font-variant-numeric: tabular-nums;
        }

        /* 紀錄時間軸分組 */
        .fr-day-group {
            display: flex;
            flex-direction: column;
            gap: 0.55rem;
        }
        .fr-day-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 0.15rem 0.15rem 0.35rem;
            border-bottom: 1px solid var(--fr-line);
            font-size: 0.86rem;
            font-weight: 800;
            color: var(--fr-ink-soft);
            font-variant-numeric: tabular-nums;
        }
        .fr-log-card {
            background: var(--fr-card);
            border: 1px solid var(--fr-line);
            border-radius: 0.85rem;
            padding: 0.72rem 0.85rem;
            display: flex;
            align-items: center;
            gap: 0.75rem;
            cursor: pointer;
            transition: border-color 0.14s, box-shadow 0.14s;
        }
        .fr-log-card:hover {
            border-color: #99f6e4;
            box-shadow: 0 3px 10px rgba(15, 118, 110, 0.06);
        }
        .fr-log-snap {
            width: 2.85rem;
            height: 2.85rem;
            border-radius: 0.7rem;
            object-fit: cover;
            background: var(--fr-line-soft);
            border: 1px solid var(--fr-line);
            flex-shrink: 0;
            display: grid;
            place-items: center;
            color: var(--fr-muted);
        }
        .fr-log-body { flex: 1; min-width: 0; }
        .fr-log-top {
            display: flex;
            align-items: center;
            gap: 0.38rem;
            flex-wrap: wrap;
        }
        .fr-log-name {
            font-size: 0.94rem;
            font-weight: 800;
            color: var(--fr-ink);
        }
        .fr-log-sub {
            font-size: 0.77rem;
            color: var(--fr-muted);
            margin-top: 0.15rem;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .fr-log-right {
            text-align: right;
            flex-shrink: 0;
        }
        .fr-log-time {
            font-size: 0.92rem;
            font-weight: 800;
            color: var(--fr-ink);
            font-variant-numeric: tabular-nums;
        }
        .fr-log-score {
            font-size: 0.73rem;
            color: var(--fr-primary);
            font-weight: 700;
            margin-top: 0.12rem;
            font-variant-numeric: tabular-nums;
        }

        /* 會議名單狀態篩選列 */
        .fr-roster-tabs {
            display: flex;
            gap: 0.35rem;
            flex-wrap: wrap;
        }
        .fr-roster-tab {
            border: 1px solid var(--fr-line);
            background: var(--fr-card);
            color: var(--fr-ink-soft);
            border-radius: 999px;
            padding: 0.32rem 0.72rem;
            font-size: 0.8rem;
            font-weight: 700;
            font-family: inherit;
            cursor: pointer;
        }
        .fr-roster-tab.active {
            background: var(--fr-primary);
            border-color: var(--fr-primary);
            color: #ffffff;
        }
        .fr-pill.danger {
            background: var(--fr-danger-soft);
            color: var(--fr-danger);
            border: 1px solid #fecaca;
        }

        /* 詳情稽核彈窗 */
        .fr-detail-snap {
            width: 100%;
            max-width: 240px;
            aspect-ratio: 1 / 1;
            border-radius: 0.95rem;
            object-fit: cover;
            border: 1px solid var(--fr-line);
            margin: 0 auto;
            display: block;
            background: var(--fr-line-soft);
        }
        .fr-kv-list {
            display: flex;
            flex-direction: column;
            gap: 0.45rem;
        }
        .fr-kv-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.75rem;
            padding: 0.42rem 0;
            border-bottom: 1px solid var(--fr-line-soft);
            font-size: 0.86rem;
        }
        .fr-kv-row:last-child { border-bottom: none; }
        .fr-kv-key { color: var(--fr-muted); font-weight: 600; flex-shrink: 0; }
        .fr-kv-val { color: var(--fr-ink); font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; }
    `;
    document.head.appendChild(style);
}

function csvCell(v) {
    const str = String(v ?? '');
    if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

function downloadCsv(filename, headers, rows) {
    const lines = [
        headers.map(csvCell).join(','),
        ...rows.map((r) => r.map(csvCell).join(','))
    ];
    // 加上 UTF-8 BOM (\uFEFF)，確保 Windows Excel 直接點開繁體中文零亂碼
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function formatDateHeading(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return isoDate || '';
    const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
    const wk = ['日', '一', '二', '三', '四', '五', '六'][new Date(y, m - 1, d).getDay()];
    return `${y}/${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}（週${wk}）`;
}

export async function mountHistory(stageEl, shared) {
    injectHistoryStyles();

    const { getState, showToast, deleteFaceLog, deleteMeeting, switchTab, utils } = shared;
    const { esc, pad, toDateStr } = utils;

    const todayStr = toDateStr(new Date());
    let viewMode = 'attendance';       // 'attendance' | 'meeting'
    let attScope = 'day';              // 'day' | 'month' | 'all'
    let selectedDate = todayStr;
    let selectedMonth = todayStr.slice(0, 7);
    let actionFilter = 'all';
    let searchQuery = '';
    let selectedMeetingId = getState().meetings[0]?.id || '';
    let rosterFilter = 'all';          // 'all' | 'ontime' | 'late' | 'absent'
    let activeOverlay = null;

    stageEl.innerHTML = `
        <div class="fr-hist-top">
            <div class="fr-hist-seg" role="tablist" aria-label="紀錄檢視模式">
                <button type="button" class="fr-hist-seg-btn active" data-hmode="attendance">
                    ${iconSvg('clock', 15)}
                    <span>上下班出勤</span>
                </button>
                <button type="button" class="fr-hist-seg-btn" data-hmode="meeting">
                    ${iconSvg('calendar', 15)}
                    <span>會議簽到清冊</span>
                </button>
            </div>
            <button type="button" class="fr-btn soft sm" id="frHistExportCsv">
                ${iconSvg('download', 14)}
                <span>匯出 Excel CSV</span>
            </button>
        </div>

        <div id="frHistHost" style="display:flex;flex-direction:column;gap:0.9rem;min-width:0;"></div>
    `;

    const $ = (id) => stageEl.querySelector(`#${id}`);

    function closeOverlay() {
        if (activeOverlay) {
            activeOverlay.remove();
            activeOverlay = null;
        }
    }

    // ===== 單筆辨識紀錄稽核詳情彈窗 =====
    function openLogDetailModal(log) {
        closeOverlay();
        const overlay = document.createElement('div');
        overlay.className = 'fr-overlay';
        const spoofLabel = log.livenessPassed
            ? `已通過（真實度 ${Math.round((log.realScore || 0) * 100)}% / 活體 ${Math.round((log.liveScore || 0) * 100)}%）`
            : '停用防偽';

        overlay.innerHTML = `
            <div class="fr-overlay-panel" role="dialog" aria-modal="true" aria-label="紀錄稽核詳情">
                <div class="fr-overlay-head">
                    <button type="button" class="fr-icon-btn" id="frLD_Close" aria-label="關閉">${iconSvg('x', 18)}</button>
                    <strong style="font-size:1rem;">辨識稽核明細</strong>
                    <button type="button" class="fr-btn danger sm" id="frLD_Del">${iconSvg('trash', 14)}<span>刪除</span></button>
                </div>
                <div class="fr-overlay-body">
                    <div class="fr-card">
                        ${log.snapshot
                ? `<img class="fr-detail-snap" src="${log.snapshot}" alt="${esc(log.personName)}" />`
                : `<div class="fr-detail-snap" style="display:grid;place-items:center;color:var(--fr-muted);">${iconSvg('userCheck', 44)}</div>`}
                        <div class="fr-kv-list">
                            <div class="fr-kv-row"><span class="fr-kv-key">人員姓名</span><span class="fr-kv-val">${esc(log.personName)}</span></div>
                            <div class="fr-kv-row"><span class="fr-kv-key">工號 / 部門</span><span class="fr-kv-val">${esc([log.empNo || '—', log.dept || '—'].join(' / '))}</span></div>
                            <div class="fr-kv-row"><span class="fr-kv-key">紀錄類型</span><span class="fr-kv-val">${log.mode === 'meeting' ? `會議簽到 · ${esc(log.action)}` : `考勤刷卡 · ${esc(log.action)}`}</span></div>
                            ${log.meetingTitle ? `<div class="fr-kv-row"><span class="fr-kv-key">會議場次</span><span class="fr-kv-val">${esc(log.meetingTitle)}</span></div>` : ''}
                            <div class="fr-kv-row"><span class="fr-kv-key">日期與時間</span><span class="fr-kv-val">${esc(log.date)} ${esc(log.time || (log.timestamp || '').slice(11, 19))}</span></div>
                            <div class="fr-kv-row"><span class="fr-kv-key">特徵相似度</span><span class="fr-kv-val" style="color:var(--fr-primary);">${Math.round((log.similarity || 0) * 100)}%</span></div>
                            <div class="fr-kv-row"><span class="fr-kv-key">防翻拍檢核</span><span class="fr-kv-val">${esc(spoofLabel)}</span></div>
                            <div class="fr-kv-row"><span class="fr-kv-key">眨眼活體確認</span><span class="fr-kv-val">${log.blinkVerified ? '已驗證通過' : '未啟用'}</span></div>
                        </div>
                    </div>
                </div>
            </div>
        `;

        overlay.querySelector('#frLD_Close').addEventListener('click', closeOverlay);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) closeOverlay(); });
        overlay.querySelector('#frLD_Del').addEventListener('click', async () => {
            if (!confirm(`確定要刪除「${log.personName} ${log.date} ${log.time || ''}」這筆紀錄嗎？`)) return;
            await deleteFaceLog(log.id);
            closeOverlay();
            renderCurrentView();
            showToast('已刪除該筆紀錄');
        });

        document.body.appendChild(overlay);
        activeOverlay = overlay;
    }

    // ===== 過濾上下班出勤紀錄 =====
    function getFilteredAttendanceLogs() {
        const { logs } = getState();
        const q = searchQuery.trim().toLowerCase();
        return logs.filter((l) => {
            if (l.mode !== 'attendance') return false;
            if (attScope === 'day' && l.date !== selectedDate) return false;
            if (attScope === 'month' && !String(l.date || '').startsWith(selectedMonth)) return false;
            if (actionFilter !== 'all' && l.action !== actionFilter) return false;
            if (q) {
                const hay = `${l.personName || ''} ${l.empNo || ''} ${l.dept || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }

    // ===== 計算會議已到／遲到／未到清冊 =====
    function buildMeetingRoster(meeting) {
        const { people, logs } = getState();
        if (!meeting) return { rows: [], ontime: 0, late: 0, absent: 0, walkin: 0, expectedCount: 0 };

        const meetLogs = logs.filter((l) => l.mode === 'meeting' && l.meetingId === meeting.id);
        const logByPerson = new Map();
        meetLogs.forEach((l) => {
            if (!logByPerson.has(l.personId)) logByPerson.set(l.personId, l);
        });

        const peopleMap = new Map(people.map((p) => [p.id, p]));
        const expectedIds = Array.isArray(meeting.expectedPersonIds) ? meeting.expectedPersonIds : [];
        const expectedSet = new Set(expectedIds);

        const rows = [];
        let ontime = 0, late = 0, absent = 0, walkin = 0;

        // 1. 應到名單
        expectedIds.forEach((pid) => {
            const p = peopleMap.get(pid);
            const log = logByPerson.get(pid) || null;
            let status = '未到';
            let statusKey = 'absent';
            if (log) {
                if (log.action === '遲到') {
                    status = '遲到';
                    statusKey = 'late';
                    late++;
                } else {
                    status = '準時';
                    statusKey = 'ontime';
                    ontime++;
                }
            } else {
                absent++;
            }

            rows.push({
                personId: pid,
                name: log?.personName || p?.name || '已刪除人員',
                empNo: log?.empNo || p?.empNo || '',
                dept: log?.dept || p?.dept || '',
                avatar: log?.snapshot || p?.avatar || p?.samples?.[0]?.avatar || '',
                status,
                statusKey,
                isExpected: true,
                log
            });
        });

        // 2. 不在應到名單但有簽到的臨時出席者
        meetLogs.forEach((l) => {
            if (expectedSet.has(l.personId)) return;
            const p = peopleMap.get(l.personId);
            const isLate = l.action === '遲到';
            if (isLate) late++;
            else ontime++;
            walkin++;

            rows.push({
                personId: l.personId,
                name: l.personName || p?.name || '未命名',
                empNo: l.empNo || p?.empNo || '',
                dept: l.dept || p?.dept || '',
                avatar: l.snapshot || p?.avatar || '',
                status: isLate ? '遲到（臨時）' : '準時（臨時）',
                statusKey: isLate ? 'late' : 'ontime',
                isExpected: false,
                log: l
            });
        });

        // 排序：遲到 -> 未到 -> 準時（或依工號）
        const order = { absent: 0, late: 1, ontime: 2 };
        rows.sort((a, b) => {
            if (order[a.statusKey] !== order[b.statusKey]) return order[a.statusKey] - order[b.statusKey];
            return String(a.empNo || a.name).localeCompare(String(b.empNo || b.name), 'zh-Hant');
        });

        return { rows, ontime, late, absent, walkin, expectedCount: expectedIds.length };
    }

    // ===== 渲染【上下班出勤】視圖 =====
    function renderAttendanceView() {
        const host = $('frHistHost');
        const list = getFilteredAttendanceLogs();
        const uniquePeople = new Set(list.map((l) => l.personId));
        const inCount = list.filter((l) => l.action === '上班').length;
        const outCount = list.filter((l) => l.action === '下班').length;

        const pickerHtml = attScope === 'day'
            ? `
                <div class="fr-stepper-bar">
                    <button type="button" class="fr-step-ico" id="frAttPrev" aria-label="前一天">${iconSvg('chevronLeft', 15)}</button>
                    <input type="date" class="fr-step-date" id="frAttDate" value="${esc(selectedDate)}" />
                    <button type="button" class="fr-step-ico" id="frAttNext" aria-label="後一天">${iconSvg('chevronRight', 15)}</button>
                </div>
            `
            : attScope === 'month'
                ? `
                    <div class="fr-stepper-bar">
                        <button type="button" class="fr-step-ico" id="frAttPrev" aria-label="上個月">${iconSvg('chevronLeft', 15)}</button>
                        <input type="month" class="fr-step-date" id="frAttMonth" value="${esc(selectedMonth)}" />
                        <button type="button" class="fr-step-ico" id="frAttNext" aria-label="下個月">${iconSvg('chevronRight', 15)}</button>
                    </div>
                `
                : `<span class="fr-pill">顯示全部歷史出勤</span>`;

        // 單日檢視時額外產生「個人今日首末筆刷卡彙總」
        let dailySummaryHtml = '';
        if (attScope === 'day' && list.length) {
            const byPerson = new Map();
            // 按時間正序整理
            [...list].reverse().forEach((l) => {
                if (!byPerson.has(l.personId)) {
                    byPerson.set(l.personId, {
                        name: l.personName,
                        empNo: l.empNo,
                        dept: l.dept,
                        firstIn: '',
                        lastOut: '',
                        count: 0
                    });
                }
                const rec = byPerson.get(l.personId);
                const t = (l.time || (l.timestamp || '').slice(11, 19)).slice(0, 5);
                rec.count++;
                if (l.action === '上班' && !rec.firstIn) rec.firstIn = t;
                if (l.action === '下班') rec.lastOut = t;
            });

            dailySummaryHtml = `
                <section class="fr-card">
                    <div style="display:flex;align-items:center;justify-content:space-between;">
                        <strong style="font-size:0.9rem;">當日人員上下班彙總</strong>
                        <span style="font-size:0.76rem;color:var(--fr-muted);">共 ${byPerson.size} 人</span>
                    </div>
                    <div class="fr-summary-list">
                        ${Array.from(byPerson.values()).map((r) => `
                            <div class="fr-summary-row">
                                <div>
                                    <strong style="font-size:0.88rem;color:var(--fr-ink);">${esc(r.name)}</strong>
                                    <span style="font-size:0.76rem;color:var(--fr-muted);margin-left:0.35rem;">${esc([r.empNo, r.dept].filter(Boolean).join(' · '))}</span>
                                </div>
                                <div class="fr-summary-times">
                                    <span class="fr-pill ${r.firstIn ? 'ok' : ''}">上班 ${r.firstIn || '--:--'}</span>
                                    <span class="fr-pill ${r.lastOut ? 'blue' : ''}">下班 ${r.lastOut || '--:--'}</span>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </section>
            `;
        }

        host.innerHTML = `
            <div class="fr-filter-card">
                <div class="fr-filter-row">
                    <div class="fr-scope-group">
                        <button type="button" class="fr-scope-btn${attScope === 'day' ? ' active' : ''}" data-ascope="day">單日</button>
                        <button type="button" class="fr-scope-btn${attScope === 'month' ? ' active' : ''}" data-ascope="month">本月</button>
                        <button type="button" class="fr-scope-btn${attScope === 'all' ? ' active' : ''}" data-ascope="all">全部</button>
                    </div>
                    ${pickerHtml}
                </div>
                <div class="fr-grid-2">
                    <input type="search" id="frAttSearch" class="fr-input" placeholder="搜尋姓名、工號、部門..." value="${esc(searchQuery)}" />
                    <select id="frAttAction" class="fr-select">
                        <option value="all"${actionFilter === 'all' ? ' selected' : ''}>全部動作</option>
                        <option value="上班"${actionFilter === '上班' ? ' selected' : ''}>僅看上班</option>
                        <option value="下班"${actionFilter === '下班' ? ' selected' : ''}>僅看下班</option>
                        <option value="外出"${actionFilter === '外出' ? ' selected' : ''}>僅看外出</option>
                        <option value="返回"${actionFilter === '返回' ? ' selected' : ''}>僅看返回</option>
                    </select>
                </div>
            </div>

            <div class="fr-kpi-grid">
                <div class="fr-kpi">
                    <div class="fr-kpi-lbl">出勤人數</div>
                    <div class="fr-kpi-val ok">${uniquePeople.size} 人</div>
                </div>
                <div class="fr-kpi">
                    <div class="fr-kpi-lbl">上班 / 下班</div>
                    <div class="fr-kpi-val">${inCount} / ${outCount}</div>
                </div>
                <div class="fr-kpi">
                    <div class="fr-kpi-lbl">總刷卡筆數</div>
                    <div class="fr-kpi-val">${list.length} 筆</div>
                </div>
            </div>

            ${dailySummaryHtml}

            <div id="frAttTimeline" style="display:flex;flex-direction:column;gap:0.9rem;"></div>
        `;

        // 綁定篩選控制
        host.querySelectorAll('[data-ascope]').forEach((btn) => {
            btn.addEventListener('click', () => {
                attScope = btn.dataset.ascope;
                renderAttendanceView();
            });
        });

        host.querySelector('#frAttDate')?.addEventListener('change', (e) => {
            if (e.target.value) {
                selectedDate = e.target.value;
                renderAttendanceView();
            }
        });
        host.querySelector('#frAttMonth')?.addEventListener('change', (e) => {
            if (e.target.value) {
                selectedMonth = e.target.value;
                renderAttendanceView();
            }
        });

        const stepDate = (delta) => {
            if (attScope === 'day') {
                const [y, m, d] = selectedDate.split('-').map(Number);
                const dt = new Date(y, m - 1, d + delta);
                selectedDate = toDateStr(dt);
            } else if (attScope === 'month') {
                const [y, m] = selectedMonth.split('-').map(Number);
                const dt = new Date(y, m - 1 + delta, 1);
                selectedMonth = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}`;
            }
            renderAttendanceView();
        };
        host.querySelector('#frAttPrev')?.addEventListener('click', () => stepDate(-1));
        host.querySelector('#frAttNext')?.addEventListener('click', () => stepDate(1));

        const searchIn = host.querySelector('#frAttSearch');
        searchIn.addEventListener('input', (e) => {
            searchQuery = e.target.value;
            renderAttendanceListOnly();
        });
        host.querySelector('#frAttAction').addEventListener('change', (e) => {
            actionFilter = e.target.value;
            renderAttendanceView();
        });

        renderAttendanceListOnly();
    }

    function renderAttendanceListOnly() {
        const tl = stageEl.querySelector('#frAttTimeline');
        if (!tl) return;
        const list = getFilteredAttendanceLogs();

        if (!list.length) {
            tl.innerHTML = `
                <div class="fr-empty">
                    <div style="color:var(--fr-muted);">${iconSvg('clock', 30)}</div>
                    <div class="fr-empty-title">此範圍尚無上下班刷卡紀錄</div>
                    <div class="fr-empty-sub">切換日期範圍，或前往「刷卡簽到」進行人臉打卡測試。</div>
                    <button type="button" class="fr-btn primary sm" id="frHistGoScan">${iconSvg('scan', 14)}<span>前往刷卡簽到</span></button>
                </div>
            `;
            tl.querySelector('#frHistGoScan')?.addEventListener('click', () => switchTab('scanner'));
            return;
        }

        const byDay = new Map();
        list.forEach((l) => {
            const d = l.date || '未知日期';
            if (!byDay.has(d)) byDay.set(d, []);
            byDay.get(d).push(l);
        });

        tl.innerHTML = '';
        Array.from(byDay.entries()).forEach(([day, items]) => {
            const grp = document.createElement('div');
            grp.className = 'fr-day-group';
            grp.innerHTML = `
                <div class="fr-day-head">
                    <span>${esc(formatDateHeading(day))}</span>
                    <span>${items.length} 筆</span>
                </div>
            `;

            items.forEach((l) => {
                const badgeCls = l.action === '下班' ? 'blue' : (l.action === '外出' ? 'warn' : 'ok');
                const card = document.createElement('div');
                card.className = 'fr-log-card';
                card.innerHTML = `
                    ${l.snapshot
                        ? `<img class="fr-log-snap" src="${l.snapshot}" alt="${esc(l.personName)}" />`
                        : `<div class="fr-log-snap">${iconSvg('userCheck', 18)}</div>`}
                    <div class="fr-log-body">
                        <div class="fr-log-top">
                            <span class="fr-log-name">${esc(l.personName)}</span>
                            <span class="fr-pill ${badgeCls}">${esc(l.action)}</span>
                            ${l.livenessPassed ? `<span class="fr-pill ok">${iconSvg('shield', 11)}<span>防偽</span></span>` : ''}
                        </div>
                        <div class="fr-log-sub">${esc([l.empNo, l.dept, l.blinkVerified ? '眨眼通過' : ''].filter(Boolean).join(' · ') || '人臉核驗紀錄')}</div>
                    </div>
                    <div class="fr-log-right">
                        <div class="fr-log-time">${esc(l.time || (l.timestamp || '').slice(11, 19))}</div>
                        <div class="fr-log-score">${Math.round((l.similarity || 0) * 100)}%</div>
                    </div>
                `;
                card.addEventListener('click', () => openLogDetailModal(l));
                grp.appendChild(card);
            });

            tl.appendChild(grp);
        });
    }

    // ===== 渲染【會議簽到清冊】視圖 =====
    function renderMeetingView() {
        const host = $('frHistHost');
        const { meetings } = getState();

        if (!meetings.length) {
            host.innerHTML = `
                <div class="fr-empty">
                    <div style="color:var(--fr-primary);">${iconSvg('calendar', 32)}</div>
                    <div class="fr-empty-title">尚未建立任何會議場次</div>
                    <div class="fr-empty-sub">前往「刷卡簽到 → 會議簽到」建立場次後，此處會自動統計已到、遲到與未到人員並支援匯出出席清冊。</div>
                    <button type="button" class="fr-btn primary sm" id="frHistGoMeet">${iconSvg('scan', 14)}<span>前往建立會議</span></button>
                </div>
            `;
            host.querySelector('#frHistGoMeet')?.addEventListener('click', () => switchTab('scanner'));
            return;
        }

        if (!meetings.some((m) => m.id === selectedMeetingId)) {
            selectedMeetingId = meetings[0].id;
        }
        const curMeeting = meetings.find((m) => m.id === selectedMeetingId);
        const roster = buildMeetingRoster(curMeeting);
        const arrivedTotal = roster.ontime + roster.late;
        const rate = roster.expectedCount > 0
            ? Math.round(((roster.expectedCount - roster.absent) / roster.expectedCount) * 100)
            : (arrivedTotal > 0 ? 100 : 0);

        const visibleRows = roster.rows.filter((r) => rosterFilter === 'all' || r.statusKey === rosterFilter);

        host.innerHTML = `
            <div class="fr-filter-card">
                <div style="display:flex;align-items:center;gap:0.5rem;">
                    <select id="frHM_Select" class="fr-select" style="flex:1;">
                        ${meetings.map((m) => `
                            <option value="${esc(m.id)}"${m.id === selectedMeetingId ? ' selected' : ''}>${esc(m.date)} ${esc(m.startTime || '')}｜${esc(m.title)}</option>
                        `).join('')}
                    </select>
                    <button type="button" class="fr-btn danger sm" id="frHM_DelMeet" title="刪除此會議場次" aria-label="刪除此會議場次">
                        ${iconSvg('trash', 14)}
                    </button>
                </div>
                <div>
                    <div style="display:flex;justify-content:space-between;font-size:0.78rem;font-weight:700;color:var(--fr-ink-soft);margin-bottom:0.28rem;">
                        <span>${esc(curMeeting.date)} ${esc(curMeeting.startTime || '')} 開始</span>
                        <span style="color:var(--fr-primary);">出席率 ${rate}%</span>
                    </div>
                    <div class="fr-progress-track">
                        <div class="fr-progress-fill" style="width:${rate}%;"></div>
                    </div>
                </div>
            </div>

            <div class="fr-kpi-grid cols-4">
                <div class="fr-kpi">
                    <div class="fr-kpi-lbl">應到人數</div>
                    <div class="fr-kpi-val">${roster.expectedCount || '開放'}</div>
                </div>
                <div class="fr-kpi">
                    <div class="fr-kpi-lbl">準時簽到</div>
                    <div class="fr-kpi-val ok">${roster.ontime}</div>
                </div>
                <div class="fr-kpi">
                    <div class="fr-kpi-lbl">遲到</div>
                    <div class="fr-kpi-val warn">${roster.late}</div>
                </div>
                <div class="fr-kpi">
                    <div class="fr-kpi-lbl">尚未簽到</div>
                    <div class="fr-kpi-val danger">${roster.absent}</div>
                </div>
            </div>

            <div class="fr-roster-tabs">
                <button type="button" class="fr-roster-tab${rosterFilter === 'all' ? ' active' : ''}" data-rf="all">全部 (${roster.rows.length})</button>
                <button type="button" class="fr-roster-tab${rosterFilter === 'ontime' ? ' active' : ''}" data-rf="ontime">準時 (${roster.ontime})</button>
                <button type="button" class="fr-roster-tab${rosterFilter === 'late' ? ' active' : ''}" data-rf="late">遲到 (${roster.late})</button>
                <button type="button" class="fr-roster-tab${rosterFilter === 'absent' ? ' active' : ''}" data-rf="absent">未到 (${roster.absent})</button>
            </div>

            <div id="frHM_RosterList" style="display:flex;flex-direction:column;gap:0.55rem;"></div>
        `;

        host.querySelector('#frHM_Select').addEventListener('change', (e) => {
            selectedMeetingId = e.target.value;
            rosterFilter = 'all';
            renderMeetingView();
        });

        host.querySelector('#frHM_DelMeet').addEventListener('click', async () => {
            if (!confirm(`確定要刪除會議「${curMeeting.title}」嗎？（已簽到的原始日誌可於匯出後再清理）`)) return;
            await deleteMeeting(curMeeting.id);
            selectedMeetingId = getState().meetings[0]?.id || '';
            renderMeetingView();
            showToast('已刪除會議場次');
        });

        host.querySelectorAll('[data-rf]').forEach((btn) => {
            btn.addEventListener('click', () => {
                rosterFilter = btn.dataset.rf;
                renderMeetingView();
            });
        });

        const listWrap = host.querySelector('#frHM_RosterList');
        if (!visibleRows.length) {
            listWrap.innerHTML = `<div style="text-align:center;color:var(--fr-muted);font-size:0.86rem;padding:1.5rem 0;">此分類目前沒有人員。</div>`;
            return;
        }

        visibleRows.forEach((r) => {
            const pillCls = r.statusKey === 'ontime' ? 'ok' : (r.statusKey === 'late' ? 'warn' : 'danger');
            const card = document.createElement('div');
            card.className = 'fr-log-card';
            if (!r.log) card.style.cursor = 'default';

            card.innerHTML = `
                ${r.avatar
                    ? `<img class="fr-log-snap" src="${r.avatar}" alt="${esc(r.name)}" />`
                    : `<div class="fr-log-snap">${iconSvg('userCheck', 18)}</div>`}
                <div class="fr-log-body">
                    <div class="fr-log-top">
                        <span class="fr-log-name">${esc(r.name)}</span>
                        <span class="fr-pill ${pillCls}">${esc(r.status)}</span>
                    </div>
                    <div class="fr-log-sub">${esc([r.empNo, r.dept].filter(Boolean).join(' · ') || '名單人員')}</div>
                </div>
                <div class="fr-log-right">
                    <div class="fr-log-time">${r.log ? esc(r.log.time || (r.log.timestamp || '').slice(11, 19)) : '—'}</div>
                    <div class="fr-log-score" style="color:${r.log ? 'var(--fr-primary)' : 'var(--fr-muted)'};">
                        ${r.log ? `${Math.round((r.log.similarity || 0) * 100)}%` : '未簽到'}
                    </div>
                </div>
            `;

            if (r.log) {
                card.addEventListener('click', () => openLogDetailModal(r.log));
            }
            listWrap.appendChild(card);
        });
    }

    // ===== 匯出 Excel 相容 CSV =====
    function handleExportCsv() {
        if (viewMode === 'attendance') {
            const list = getFilteredAttendanceLogs();
            if (!list.length) return showToast('目前篩選範圍沒有可匯出的刷卡紀錄');
            const scopeTag = attScope === 'day' ? selectedDate : (attScope === 'month' ? selectedMonth : '全部');
            const headers = ['日期', '時間', '工號', '姓名', '部門', '動作', '相似度(%)', '防偽核驗', '真實度(%)', '活體分數(%)', '眨眼確認'];
            const rows = list.map((l) => [
                l.date || '',
                l.time || (l.timestamp || '').slice(11, 19),
                l.empNo || '',
                l.personName || '',
                l.dept || '',
                l.action || '',
                Math.round((l.similarity || 0) * 100),
                l.livenessPassed ? '通過' : '未啟用',
                Math.round((l.realScore || 0) * 100),
                Math.round((l.liveScore || 0) * 100),
                l.blinkVerified ? '是' : '否'
            ]);
            downloadCsv(`AIRA_考勤出勤明細_${scopeTag}.csv`, headers, rows);
            showToast(`已匯出 ${rows.length} 筆考勤 CSV 報表`);
            return;
        }

        const curMeeting = getState().meetings.find((m) => m.id === selectedMeetingId);
        if (!curMeeting) return showToast('目前沒有可匯出的會議場次');
        const roster = buildMeetingRoster(curMeeting);
        if (!roster.rows.length) return showToast('此會議尚無名單或簽到紀錄');

        const headers = ['會議名稱', '會議日期', '開始時間', '工號', '姓名', '部門', '出席狀態', '簽到時間', '相似度(%)', '防偽核驗'];
        const rows = roster.rows.map((r) => [
            curMeeting.title,
            curMeeting.date,
            curMeeting.startTime || '',
            r.empNo,
            r.name,
            r.dept,
            r.status,
            r.log ? (r.log.time || (r.log.timestamp || '').slice(11, 19)) : '',
            r.log ? Math.round((r.log.similarity || 0) * 100) : '',
            r.log ? (r.log.livenessPassed ? '通過' : '未啟用') : ''
        ]);
        const safeTitle = String(curMeeting.title || '會議').replace(/[\\/:*?"<>|]/g, '_');
        downloadCsv(`AIRA_會議出席清冊_${curMeeting.date}_${safeTitle}.csv`, headers, rows);
        showToast(`已匯出「${curMeeting.title}」出席清冊 CSV`);
    }

    function renderCurrentView() {
        if (viewMode === 'attendance') renderAttendanceView();
        else renderMeetingView();
    }

    // ===== 事件綁定 =====
    stageEl.querySelectorAll('[data-hmode]').forEach((btn) => {
        btn.addEventListener('click', () => {
            viewMode = btn.dataset.hmode;
            stageEl.querySelectorAll('[data-hmode]').forEach((b) => b.classList.toggle('active', b === btn));
            renderCurrentView();
        });
    });

    $('frHistExportCsv').addEventListener('click', handleExportCsv);

    renderCurrentView();

    return {
        cleanup: () => {
            closeOverlay();
        }
    };
}