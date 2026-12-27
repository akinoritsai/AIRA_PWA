// modules/travel-log/trips.js - 【行程】彈性摺疊站點、動態欄位、通用旅費均攤、行程內裝備、範本靈感庫、JSON/.ics/分享
import { iconSvg } from '../../core/icons.js';
import { TRIP_TEMPLATES, GEAR_PACKS } from './templates.js';

const QUICK_TRANSPORTS = ['台鐵', '捷運', '高鐵', '公車', '步行', '開車'];

const STOP_NOTE_PLACEHOLDERS = {
    transport: '例如：第 2 月台上車、預留轉乘 10 分鐘...',
    spot: '例如：拍照角度、步道特色、開放時間...',
    food: '例如：必點招牌菜、訂位編號、公休日...',
    stay: '例如：15:00 入住、寄放行李、訂房代號...',
    free: '例如：隨興散步、採買伴手禮或彈性備案...'
};

function injectTripsStyles() {
    if (document.getElementById('tlTripsStyles')) return;
    const style = document.createElement('style');
    style.id = 'tlTripsStyles';
    style.textContent = `
        .tl-trips-toolbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex-wrap: wrap;
        }
        .tl-trips-actions {
            display: flex;
            align-items: center;
            gap: 0.45rem;
            flex-wrap: wrap;
        }
        .tl-trip-list {
            display: flex;
            flex-direction: column;
            gap: 0.9rem;
        }
        .tl-trip-card {
            background: var(--tl-card);
            border: 1px solid var(--tl-line);
            border-radius: 1rem;
            overflow: hidden;
            box-shadow: 0 2px 10px rgba(28, 25, 23, 0.035);
            transition: border-color 0.16s, box-shadow 0.16s;
        }
        .tl-trip-card.is-focus {
            border-color: var(--tl-accent);
            box-shadow: 0 0 0 2px rgba(42, 92, 78, 0.14);
        }
        .tl-trip-head {
            padding: 1rem 1.05rem;
            cursor: pointer;
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 0.75rem;
            background: var(--tl-card);
            transition: background 0.14s;
        }
        .tl-trip-head:hover { background: #fbfaf7; }
        .tl-trip-head-main {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 0.3rem;
        }
        .tl-trip-date {
            font-size: 0.78rem;
            font-weight: 700;
            color: var(--tl-accent);
            letter-spacing: 0.03em;
            display: inline-flex;
            align-items: center;
            gap: 0.35rem;
        }
        .tl-trip-title {
            font-family: var(--tl-serif);
            font-size: 1.06rem;
            font-weight: 700;
            color: var(--tl-ink);
            line-height: 1.38;
            word-break: break-word;
        }
        .tl-trip-sub {
            font-size: 0.8rem;
            color: var(--tl-muted);
            line-height: 1.45;
        }
        .tl-trip-badges {
            display: flex;
            flex-wrap: wrap;
            gap: 0.35rem;
            margin-top: 0.2rem;
        }
        .tl-trip-chev {
            color: var(--tl-muted);
            flex-shrink: 0;
            margin-top: 0.2rem;
            transition: transform 0.18s;
        }
        .tl-trip-card.expanded .tl-trip-chev { transform: rotate(180deg); }

        .tl-trip-body {
            display: none;
            border-top: 1px solid var(--tl-line-soft);
            padding: 0.9rem 1.05rem 1.05rem;
            background: #fcfbf9;
            flex-direction: column;
            gap: 0.85rem;
        }
        .tl-trip-card.expanded .tl-trip-body { display: flex; }

        .tl-trip-action-row {
            display: flex;
            flex-wrap: wrap;
            gap: 0.4rem;
        }

        .tl-cost-strip {
            background: var(--tl-card);
            border: 1px solid var(--tl-line);
            border-radius: 0.8rem;
            padding: 0.72rem 0.85rem;
            display: flex;
            flex-direction: column;
            gap: 0.45rem;
        }
        .tl-cost-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex-wrap: wrap;
            font-size: 0.86rem;
        }
        .tl-cost-total {
            font-weight: 800;
            color: var(--tl-amber);
            font-variant-numeric: tabular-nums;
        }
        .tl-cost-split {
            font-size: 0.8rem;
            color: var(--tl-ink-soft);
            font-weight: 600;
            font-variant-numeric: tabular-nums;
        }
        .tl-cost-cats {
            display: flex;
            flex-wrap: wrap;
            gap: 0.35rem;
        }

        .tl-trip-note {
            background: var(--tl-amber-soft);
            border: 1px solid #eedbb9;
            color: #6b4b1e;
            border-radius: 0.75rem;
            padding: 0.65rem 0.8rem;
            font-size: 0.83rem;
            line-height: 1.55;
        }

        /* 卡片內時間軸站點列表 */
        .tl-stop-timeline {
            display: flex;
            flex-direction: column;
            gap: 0.55rem;
        }
        .tl-stop-card {
            display: flex;
            align-items: flex-start;
            gap: 0.65rem;
            background: var(--tl-card);
            border: 1px solid var(--tl-line);
            border-radius: 0.8rem;
            padding: 0.7rem 0.78rem;
        }
        .tl-stop-card.is-done {
            background: var(--tl-accent-soft);
            border-color: #cde0d8;
        }
        .tl-stop-check {
            border: none;
            background: transparent;
            color: var(--tl-muted);
            padding: 0.1rem;
            cursor: pointer;
            flex-shrink: 0;
            display: inline-flex;
            align-items: center;
            justify-content: center;
        }
        .tl-stop-card.is-done .tl-stop-check { color: var(--tl-accent); }
        .tl-stop-content {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 0.25rem;
        }
        .tl-stop-head-line {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 0.38rem;
            font-size: 0.92rem;
            font-weight: 700;
            color: var(--tl-ink);
        }
        .tl-stop-time {
            font-size: 0.82rem;
            font-weight: 700;
            color: var(--tl-accent);
            font-variant-numeric: tabular-nums;
        }
        .tl-stop-card.is-done .tl-stop-name {
            text-decoration: line-through;
            color: var(--tl-muted);
        }
        .tl-stop-transport-pill {
            display: inline-flex;
            align-items: center;
            gap: 0.3rem;
            align-self: flex-start;
            background: #eff6ff;
            border: 1px solid #dbeafe;
            color: #1e40af;
            border-radius: 0.45rem;
            padding: 0.18rem 0.5rem;
            font-size: 0.77rem;
            font-weight: 600;
        }
        .tl-stop-desc {
            font-size: 0.81rem;
            color: var(--tl-ink-soft);
            line-height: 1.48;
            word-break: break-word;
        }
        .tl-stop-tags {
            display: flex;
            flex-wrap: wrap;
            gap: 0.3rem;
            margin-top: 0.1rem;
        }

        /* 編輯器：摺疊單行站點卡片 */
        .tl-ed-stop {
            background: var(--tl-card);
            border: 1px solid var(--tl-line);
            border-radius: 0.85rem;
            overflow: hidden;
            width: 100%;
            max-width: 100%;
            min-width: 0;
        }
        .tl-ed-stop.open {
            border-color: var(--tl-accent);
            box-shadow: 0 4px 14px rgba(42, 92, 78, 0.08);
        }
        .tl-ed-stop-row {
            display: flex;
            align-items: center;
            gap: 0.5rem;
            padding: 0.72rem 0.8rem;
            cursor: pointer;
            background: var(--tl-card);
            min-width: 0;
        }
        .tl-ed-stop-row:hover { background: var(--tl-paper); }
        .tl-ed-stop-idx {
            width: 1.5rem;
            height: 1.5rem;
            border-radius: 999px;
            background: var(--tl-paper);
            border: 1px solid var(--tl-line);
            color: var(--tl-muted);
            font-size: 0.74rem;
            font-weight: 700;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }
        .tl-ed-stop.open .tl-ed-stop-idx {
            background: var(--tl-accent);
            border-color: var(--tl-accent);
            color: #ffffff;
        }
        .tl-ed-stop-summary {
            flex: 1;
            min-width: 0;
            display: flex;
            align-items: center;
            gap: 0.42rem;
            overflow: hidden;
        }
        .tl-ed-stop-time {
            font-size: 0.8rem;
            font-weight: 700;
            color: var(--tl-accent);
            font-variant-numeric: tabular-nums;
            flex-shrink: 0;
        }
        .tl-ed-stop-title {
            font-size: 0.9rem;
            font-weight: 600;
            color: var(--tl-ink);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .tl-ed-stop-title.empty { color: var(--tl-muted); font-style: italic; }
        .tl-ed-stop-body {
            display: none;
            border-top: 1px solid var(--tl-line-soft);
            padding: 0.85rem;
            background: #fcfbf9;
            flex-direction: column;
            gap: 0.72rem;
        }
        .tl-ed-stop.open .tl-ed-stop-body { display: flex; }

        .tl-type-bar {
            display: grid;
            grid-template-columns: repeat(5, minmax(0, 1fr));
            gap: 0.3rem;
        }
        .tl-type-opt {
            border: 1px solid var(--tl-line);
            background: var(--tl-card);
            color: var(--tl-ink-soft);
            border-radius: 0.6rem;
            padding: 0.45rem 0.2rem;
            font-size: 0.74rem;
            font-weight: 600;
            font-family: inherit;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 0.2rem;
            cursor: pointer;
        }
        .tl-type-opt.active {
            background: var(--tl-accent-soft);
            border-color: var(--tl-accent);
            color: var(--tl-accent);
            font-weight: 700;
        }
        .tl-chip-row {
            display: flex;
            flex-wrap: wrap;
            gap: 0.32rem;
        }
        .tl-chip {
            border: 1px solid var(--tl-line);
            background: var(--tl-card);
            color: var(--tl-ink-soft);
            border-radius: 999px;
            padding: 0.22rem 0.6rem;
            font-size: 0.76rem;
            font-weight: 600;
            font-family: inherit;
            cursor: pointer;
        }
        .tl-chip:hover { border-color: var(--tl-accent); color: var(--tl-accent); }
        .tl-ed-stop-foot {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.4rem;
            flex-wrap: wrap;
            padding-top: 0.6rem;
            border-top: 1px dashed var(--tl-line);
        }

        /* 同行人數步進器 */
        .tl-stepper {
            display: inline-flex;
            align-items: center;
            border: 1px solid var(--tl-line);
            border-radius: 0.65rem;
            background: var(--tl-paper);
            overflow: hidden;
            height: 2.75rem;
        }
        .tl-stepper button {
            width: 2.4rem;
            height: 100%;
            border: none;
            background: transparent;
            color: var(--tl-ink);
            font-size: 1.05rem;
            font-weight: 700;
            cursor: pointer;
        }
        .tl-stepper button:hover { background: var(--tl-line-soft); }
        .tl-stepper input {
            width: 3rem;
            border: none;
            background: transparent;
            text-align: center;
            font-size: 0.95rem;
            font-weight: 700;
            color: var(--tl-ink);
            outline: none;
            font-variant-numeric: tabular-nums;
        }

        /* 範本靈感卡片與裝備項目 */
        .tl-tpl-card {
            background: var(--tl-paper);
            border: 1px solid var(--tl-line);
            border-radius: 0.9rem;
            padding: 0.9rem;
            display: flex;
            flex-direction: column;
            gap: 0.55rem;
        }
        .tl-tpl-head {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 0.6rem;
        }
        .tl-tpl-ico {
            width: 2.35rem;
            height: 2.35rem;
            border-radius: 0.7rem;
            background: var(--tl-accent-soft);
            color: var(--tl-accent);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }
        .tl-gear-item {
            display: flex;
            align-items: center;
            gap: 0.55rem;
            padding: 0.5rem 0.25rem;
            border-bottom: 1px solid var(--tl-line-soft);
            font-size: 0.88rem;
        }
        .tl-gear-item label {
            flex: 1;
            min-width: 0;
            display: flex;
            align-items: center;
            gap: 0.55rem;
            cursor: pointer;
        }
        .tl-gear-item input[type="checkbox"] {
            width: 1.1rem;
            height: 1.1rem;
            accent-color: var(--tl-accent);
            flex-shrink: 0;
        }
        .tl-gear-item.checked span {
            text-decoration: line-through;
            color: var(--tl-muted);
        }
    `;
    document.head.appendChild(style);
}

function escapeIcsText(s) {
    return String(s || '')
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r?\n/g, '\\n');
}

export async function mountTrips(stageEl, shared, opts = {}) {
    injectTripsStyles();

    const {
        STOP_TYPES,
        COST_CATEGORIES,
        getState,
        showToast,
        savePlan,
        deletePlan,
        openQuickLog,
        utils
    } = shared;
    const {
        pad,
        esc,
        toDateStr,
        formatDayHeader,
        formatMoney,
        parseNonNegInt,
        getRecordPhotos,
        getStopMeta,
        normalizePlan,
        calcPlanCosts
    } = utils;

    let expandedPlanIds = new Set();
    let activeOverlayEl = null;

    if (opts.focusPlanId) {
        expandedPlanIds.add(opts.focusPlanId);
    }

    stageEl.innerHTML = `
        <div class="tl-trips-toolbar">
            <div class="tl-trips-actions">
                <button type="button" class="tl-btn primary" id="tlTripNew">
                    ${iconSvg('plus', 16)}
                    <span>新增行程</span>
                </button>
                <button type="button" class="tl-btn soft" id="tlTripTemplates">
                    ${iconSvg('sparkles', 15)}
                    <span>範本靈感庫</span>
                </button>
            </div>
            <div class="tl-trips-actions">
                <button type="button" class="tl-btn sm" id="tlTripImport">
                    ${iconSvg('upload', 14)}
                    <span>匯入 JSON</span>
                </button>
                <button type="button" class="tl-btn sm" id="tlTripExport">
                    ${iconSvg('download', 14)}
                    <span>匯出 JSON</span>
                </button>
                <input type="file" id="tlTripFileInput" accept="application/json,.json" style="display:none;" />
            </div>
        </div>
        <div id="tlTripListHost" class="tl-trip-list"></div>
    `;

    const $ = (id) => stageEl.querySelector(`#${id}`);

    function closeOverlay() {
        if (activeOverlayEl) {
            activeOverlayEl.remove();
            activeOverlayEl = null;
        }
    }

    // ===== 文字分享與 .ics 行事曆匯出 =====
    function buildShareText(plan) {
        const cost = calcPlanCosts(plan);
        const lines = [
            `【${formatDayHeader(plan.date)}】`,
            `${plan.title || '未命名行程'}`
        ];
        if (plan.routeInfo) lines.push(`路線：${plan.routeInfo}`);
        lines.push(`同行人數：${cost.travelers} 人`);
        if (cost.hasAny) {
            lines.push(`旅費預估／實支：總計 ${formatMoney(cost.total)}${cost.travelers > 1 ? `（每人均攤 ${formatMoney(cost.perPerson)}）` : ''}`);
        }
        if ((plan.stops || []).length) {
            lines.push('');
            plan.stops.forEach((s) => {
                const meta = getStopMeta(s.type);
                const tr = s.type === 'transport' ? [s.transport, s.trainNo].filter(Boolean).join(' · ') : '';
                const act = parseNonNegInt(s.actualCost);
                const est = parseNonNegInt(s.estimatedCost);
                const eff = act !== '' ? act : est;
                const costTxt = eff !== '' ? `${s.costCategory} ${formatMoney(eff)}` : '';
                const extra = [tr, costTxt].filter(Boolean).join('｜');
                lines.push(`${s.time || '--:--'} [${meta.label}] ${s.title || '未命名站點'}${extra ? `（${extra}）` : ''}`);
                if (s.note) lines.push(`   備註：${s.note}`);
            });
        }
        if (plan.notes) {
            lines.push('');
            lines.push(`行前筆記：${plan.notes}`);
        }
        return lines.join('\n');
    }

    async function sharePlanText(plan) {
        const text = buildShareText(plan);
        if (navigator.share) {
            try {
                await navigator.share({ title: plan.title || '旅遊行程', text });
                return;
            } catch (err) {
                if (err && err.name === 'AbortError') return;
            }
        }
        try {
            await navigator.clipboard.writeText(text);
            showToast('已複製行程文字，可直接貼上分享');
        } catch {
            prompt('請複製以下行程文字：', text);
        }
    }

    function exportPlanToICS(plan) {
        const datePart = (plan.date || toDateStr()).replace(/-/g, '');
        const timedStops = (plan.stops || []).filter((s) => s.time);
        if (!timedStops.length) {
            showToast('此行程尚未設定站點時間，請先編輯並填入時間');
            return;
        }
        const nowStamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
        const lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//AIRA_PWA//TravelTrips//ZH',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH'
        ];

        timedStops.forEach((s, idx) => {
            const [hh, mm] = (s.time || '08:00').split(':').map((n) => pad(Number(n) || 0));
            const startMin = Number(hh) * 60 + Number(mm);
            const endMin = Math.min(startMin + 45, 23 * 60 + 59);
            const endHH = pad(Math.floor(endMin / 60));
            const endMM = pad(endMin % 60);
            const meta = getStopMeta(s.type);
            const descParts = [
                plan.title ? `行程：${plan.title}` : '',
                s.type === 'transport' && (s.transport || s.trainNo) ? `交通：${[s.transport, s.trainNo].filter(Boolean).join(' ')}` : '',
                s.note ? `備註：${s.note}` : ''
            ].filter(Boolean);

            lines.push('BEGIN:VEVENT');
            lines.push(`UID:${plan.id || datePart}_${idx}@aira-pwa`);
            lines.push(`DTSTAMP:${nowStamp}`);
            lines.push(`DTSTART:${datePart}T${hh}${mm}00`);
            lines.push(`DTEND:${datePart}T${endHH}${endMM}00`);
            lines.push(`SUMMARY:${escapeIcsText(`[${meta.label}] ${s.title || '行程站點'}`)}`);
            if (descParts.length) lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);
            lines.push(`LOCATION:${escapeIcsText(s.title || '')}`);

            const remind = Number(s.remindBefore || 0);
            if (remind > 0) {
                lines.push('BEGIN:VALARM');
                lines.push('ACTION:DISPLAY');
                lines.push(`DESCRIPTION:${escapeIcsText(`行程提醒：${s.title} (${s.time})`)}`);
                lines.push(`TRIGGER:-PT${remind}M`);
                lines.push('END:VALARM');
            }
            lines.push('END:VEVENT');
        });

        lines.push('END:VCALENDAR');
        const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `AIRA行程_${plan.date}.ics`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        showToast(`已匯出 ${plan.date} 行事曆檔（.ics）`);
    }

    // ===== 行程內選配裝備清單獨立彈窗 =====
    function openPlanChecklistModal(plan) {
        closeOverlay();
        let draftChecklist = plan.checklist && plan.checklist.enabled
            ? JSON.parse(JSON.stringify(plan.checklist))
            : { enabled: false, packName: '', items: [] };

        const mask = document.createElement('div');
        mask.className = 'tl-modal-mask';
        mask.innerHTML = `
            <div class="tl-modal-card" role="dialog" aria-modal="true" aria-label="行程裝備清單">
                <div class="tl-modal-head">
                    <div style="min-width:0;">
                        <div class="tl-modal-title">行程專屬裝備清單</div>
                        <div style="font-size:0.76rem;color:var(--tl-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(plan.title)}</div>
                    </div>
                    <button type="button" class="tl-icon-btn" id="tlGearClose" aria-label="關閉">${iconSvg('x', 16)}</button>
                </div>
                <div class="tl-modal-body" id="tlGearBody"></div>
            </div>
        `;

        const persist = async () => {
            plan.checklist = draftChecklist.enabled ? JSON.parse(JSON.stringify(draftChecklist)) : null;
            await savePlan(plan);
            renderTripsList();
        };

        const renderBody = () => {
            const body = mask.querySelector('#tlGearBody');
            if (!draftChecklist.enabled) {
                body.innerHTML = `
                    <div style="text-align:center;padding:1rem 0.5rem;display:flex;flex-direction:column;align-items:center;gap:0.75rem;">
                        <div style="color:var(--tl-accent);">${iconSvg('backpack', 30)}</div>
                        <div style="font-family:var(--tl-serif);font-size:1rem;font-weight:700;">這趟行程尚未開啟裝備清單</div>
                        <div style="font-size:0.83rem;color:var(--tl-muted);line-height:1.5;">並非每趟行程都需要裝備；若有需要，可直接套用情境裝備包或建立自訂清單。</div>
                        <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:0.45rem;margin-top:0.25rem;">
                            ${GEAR_PACKS.map((pk) => `
                                <button type="button" class="tl-btn soft sm" data-apply-pack="${pk.id}">
                                    ${iconSvg(pk.icon, 14)}
                                    <span>套用「${esc(pk.name)}」</span>
                                </button>
                            `).join('')}
                            <button type="button" class="tl-btn sm" id="tlGearEnableEmpty">
                                ${iconSvg('plus', 14)}
                                <span>建立空白清單</span>
                            </button>
                        </div>
                    </div>
                `;
                body.querySelectorAll('[data-apply-pack]').forEach((btn) => {
                    btn.addEventListener('click', async () => {
                        const pack = GEAR_PACKS.find((p) => p.id === btn.dataset.applyPack);
                        if (!pack) return;
                        draftChecklist = {
                            enabled: true,
                            packName: pack.name,
                            items: pack.items.map((text, i) => ({ id: `g_${Date.now()}_${i}`, text, checked: false }))
                        };
                        await persist();
                        renderBody();
                        showToast(`已套用「${pack.name}」裝備包`);
                    });
                });
                body.querySelector('#tlGearEnableEmpty').addEventListener('click', async () => {
                    draftChecklist = { enabled: true, packName: '自訂', items: [] };
                    await persist();
                    renderBody();
                });
                return;
            }

            const items = draftChecklist.items || [];
            const done = items.filter((it) => it.checked).length;

            body.innerHTML = `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
                    <span class="tl-pill saved">${iconSvg('backpack', 12)}<span>已完成 ${done} / ${items.length} 項</span></span>
                    <div style="display:flex;gap:0.35rem;">
                        <button type="button" class="tl-btn sm" id="tlGearReset">重置勾選</button>
                        <button type="button" class="tl-btn danger sm" id="tlGearDisable">停用清單</button>
                    </div>
                </div>
                <div style="display:flex;flex-direction:column;gap:0.35rem;">
                    <span style="font-size:0.76rem;color:var(--tl-muted);font-weight:700;">一鍵加入情境裝備包</span>
                    <div class="tl-chip-row">
                        ${GEAR_PACKS.map((pk) => `
                            <button type="button" class="tl-chip" data-merge-pack="${pk.id}">+ ${esc(pk.name)}</button>
                        `).join('')}
                    </div>
                </div>
                <div class="tl-input-row">
                    <input type="text" id="tlGearNewInput" class="tl-input" placeholder="輸入自訂裝備項目..." />
                    <button type="button" class="tl-btn primary sm" id="tlGearAddBtn">加入</button>
                </div>
                <div id="tlGearItemsWrap">
                    ${items.length ? '' : '<div style="text-align:center;color:var(--tl-muted);font-size:0.84rem;padding:1rem 0;">清單尚無項目，可點上方情境包加入或自行新增。</div>'}
                </div>
            `;

            const wrap = body.querySelector('#tlGearItemsWrap');
            items.forEach((it, idx) => {
                const row = document.createElement('div');
                row.className = `tl-gear-item${it.checked ? ' checked' : ''}`;
                row.innerHTML = `
                    <label>
                        <input type="checkbox" ${it.checked ? 'checked' : ''} />
                        <span>${esc(it.text)}</span>
                    </label>
                    <button type="button" class="tl-step-btn" title="刪除項目" aria-label="刪除項目">${iconSvg('x', 14)}</button>
                `;
                row.querySelector('input').addEventListener('change', async (e) => {
                    it.checked = e.target.checked;
                    await persist();
                    renderBody();
                });
                row.querySelector('button').addEventListener('click', async () => {
                    items.splice(idx, 1);
                    await persist();
                    renderBody();
                });
                wrap.appendChild(row);
            });

            body.querySelectorAll('[data-merge-pack]').forEach((btn) => {
                btn.addEventListener('click', async () => {
                    const pack = GEAR_PACKS.find((p) => p.id === btn.dataset.mergePack);
                    if (!pack) return;
                    const existed = new Set(items.map((x) => x.text));
                    let added = 0;
                    pack.items.forEach((text, i) => {
                        if (!existed.has(text)) {
                            items.push({ id: `g_${Date.now()}_${i}`, text, checked: false });
                            added++;
                        }
                    });
                    await persist();
                    renderBody();
                    showToast(added ? `已加入「${pack.name}」${added} 項裝備` : `「${pack.name}」項目皆已在清單中`);
                });
            });

            const addCustom = async () => {
                const inp = body.querySelector('#tlGearNewInput');
                const txt = inp.value.trim();
                if (!txt) return;
                items.push({ id: `g_${Date.now()}`, text: txt, checked: false });
                inp.value = '';
                await persist();
                renderBody();
            };
            body.querySelector('#tlGearAddBtn').addEventListener('click', addCustom);
            body.querySelector('#tlGearNewInput').addEventListener('keydown', (e) => {
                if (e.key === 'Enter') { e.preventDefault(); addCustom(); }
            });

            body.querySelector('#tlGearReset').addEventListener('click', async () => {
                items.forEach((it) => { it.checked = false; });
                await persist();
                renderBody();
                showToast('已重置裝備勾選狀態');
            });
            body.querySelector('#tlGearDisable').addEventListener('click', async () => {
                if (!confirm('確定要停用並移除這趟行程的裝備清單嗎？')) return;
                draftChecklist = { enabled: false, packName: '', items: [] };
                await persist();
                renderBody();
                showToast('已停用此趟裝備清單');
            });
        };

        mask.addEventListener('click', (e) => { if (e.target === mask) closeOverlay(); });
        mask.querySelector('#tlGearClose').addEventListener('click', closeOverlay);

        renderBody();
        document.body.appendChild(mask);
        activeOverlayEl = mask;
    }

    // ===== 範本靈感庫抽屜 =====
    function openTemplateDrawer() {
        closeOverlay();
        const todayStr = toDateStr(new Date());
        const mask = document.createElement('div');
        mask.className = 'tl-modal-mask';
        mask.innerHTML = `
            <div class="tl-modal-card" style="max-width:500px;" role="dialog" aria-modal="true" aria-label="範本靈感庫">
                <div class="tl-modal-head">
                    <div>
                        <div class="tl-modal-title">範本靈感庫</div>
                        <div style="font-size:0.76rem;color:var(--tl-muted);">挑選靈感快速起步，匯入後皆可自由刪改站點</div>
                    </div>
                    <button type="button" class="tl-icon-btn" id="tlTplClose" aria-label="關閉">${iconSvg('x', 16)}</button>
                </div>
                <div class="tl-modal-body">
                    <div class="tl-field">
                        <label for="tlTplDate">單日範本預設套用日期</label>
                        <input type="date" id="tlTplDate" class="tl-input" value="${todayStr}" />
                    </div>
                    ${TRIP_TEMPLATES.map((tpl) => `
                        <div class="tl-tpl-card">
                            <div class="tl-tpl-head">
                                <div style="display:flex;gap:0.65rem;min-width:0;">
                                    <div class="tl-tpl-ico">${iconSvg(tpl.icon, 20)}</div>
                                    <div style="min-width:0;">
                                        <div style="font-family:var(--tl-serif);font-weight:700;font-size:0.96rem;color:var(--tl-ink);">${esc(tpl.name)}</div>
                                        <div style="font-size:0.75rem;color:var(--tl-accent);font-weight:700;margin-top:0.12rem;">${esc(tpl.tag)}</div>
                                    </div>
                                </div>
                                <button type="button" class="tl-btn primary sm" data-import-tpl="${tpl.id}">套用</button>
                            </div>
                            <div style="font-size:0.82rem;color:var(--tl-ink-soft);line-height:1.5;">${esc(tpl.subtitle)}</div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;

        mask.addEventListener('click', (e) => { if (e.target === mask) closeOverlay(); });
        mask.querySelector('#tlTplClose').addEventListener('click', closeOverlay);
        mask.querySelectorAll('[data-import-tpl]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const tpl = TRIP_TEMPLATES.find((t) => t.id === btn.dataset.importTpl);
                if (!tpl) return;
                const targetDate = mask.querySelector('#tlTplDate').value || todayStr;
                const plansToSave = tpl.buildPlans(targetDate);

                if (tpl.daysCount > 1) {
                    const existed = getState().plans.some((p) => plansToSave.some((np) => np.id === p.id));
                    const msg = existed
                        ? `將匯入「${tpl.name}」（共 ${plansToSave.length} 天），已有同日期範本行程會更新，確定嗎？`
                        : `確定要一次匯入「${tpl.name}」（共 ${plansToSave.length} 天）嗎？`;
                    if (!confirm(msg)) return;
                }

                for (const p of plansToSave) {
                    await savePlan(p);
                }
                expandedPlanIds.add(plansToSave[0].id);
                closeOverlay();
                renderTripsList(plansToSave[0].id);
                showToast(`已建立「${tpl.name}」（${plansToSave.length} 天）`);
            });
        });

        document.body.appendChild(mask);
        activeOverlayEl = mask;
    }

    // ===== 彈性行程編輯器（預設 0 站、單行摺疊卡片、動態欄位、通用旅費與行程內裝備）=====
    function openPlanEditor(existingPlan = null) {
        closeOverlay();
        const isEdit = Boolean(existingPlan && existingPlan.id);
        const draft = isEdit
            ? JSON.parse(JSON.stringify(existingPlan))
            : normalizePlan({
                id: '',
                date: toDateStr(new Date()),
                title: '',
                routeInfo: '',
                notes: '',
                travelers: 1,
                checklist: null,
                stops: []
            });

        let expandedStopId = null;

        const overlay = document.createElement('div');
        overlay.className = 'tl-overlay';
        overlay.innerHTML = `
            <div class="tl-overlay-panel" role="dialog" aria-modal="true" aria-label="${isEdit ? '編輯行程' : '新增行程'}">
                <div class="tl-overlay-head">
                    <button type="button" class="tl-icon-btn" id="tlPE_Close" aria-label="取消">${iconSvg('x', 18)}</button>
                    <div class="tl-overlay-title">${isEdit ? '編輯行程' : '新增單日行程'}</div>
                    <button type="button" class="tl-btn primary sm" id="tlPE_Save">儲存</button>
                </div>
                <div class="tl-overlay-body">
                    <div class="tl-form-card">
                        <div class="tl-field">
                            <label for="tlPE_Title">行程標題</label>
                            <input type="text" id="tlPE_Title" class="tl-input hero-title" placeholder="例如：週末低山散步、京都嵐山一日" value="${esc(draft.title)}" />
                        </div>
                        <div class="tl-field-grid-2">
                            <div class="tl-field">
                                <label for="tlPE_Date">日期</label>
                                <input type="date" id="tlPE_Date" class="tl-input" value="${esc(draft.date)}" />
                            </div>
                            <div class="tl-field">
                                <label>同行人數</label>
                                <div class="tl-stepper">
                                    <button type="button" id="tlPE_TravMinus" aria-label="減少人數">-</button>
                                    <input type="number" min="1" max="99" step="1" inputmode="numeric" id="tlPE_Travelers" value="${draft.travelers}" />
                                    <button type="button" id="tlPE_TravPlus" aria-label="增加人數">+</button>
                                </div>
                            </div>
                        </div>
                        <div class="tl-field">
                            <label for="tlPE_Route">路線或主題摘要（選填）</label>
                            <input type="text" id="tlPE_Route" class="tl-input" placeholder="例如：往返 2.5 小時 · 4.5 km、或市區地鐵漫遊" value="${esc(draft.routeInfo)}" />
                        </div>
                        <div class="tl-field">
                            <label for="tlPE_Notes">行前筆記（選填）</label>
                            <textarea id="tlPE_Notes" class="tl-textarea" style="min-height:4.2rem;" placeholder="天氣提醒、預約時間或路線亮點...">${esc(draft.notes)}</textarea>
                        </div>
                    </div>

                    <div id="tlPE_CostBar" class="tl-cost-strip"></div>

                    <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
                        <strong style="font-family:var(--tl-serif);font-size:0.98rem;color:var(--tl-ink);">行程站點（<span id="tlPE_StopCount">0</span> 站）</strong>
                        <span style="font-size:0.76rem;color:var(--tl-muted);">點擊單行即可展開編輯</span>
                    </div>

                    <div id="tlPE_StopList" style="display:flex;flex-direction:column;gap:0.55rem;"></div>

                    <button type="button" class="tl-photo-drop" id="tlPE_AddStop">
                        ${iconSvg('plus', 18)}
                        <span>新增一個站點</span>
                    </button>

                    <!-- 行程內選配裝備清單（預設關閉） -->
                    <div class="tl-form-card" id="tlPE_ChecklistBox"></div>

                    ${isEdit ? `
                        <button type="button" class="tl-btn danger" id="tlPE_Delete" style="width:100%;padding:0.72rem;">
                            ${iconSvg('trash', 15)}
                            <span>刪除此趟行程</span>
                        </button>
                    ` : ''}
                </div>
            </div>
        `;

        const updateCostBar = () => {
            const c = calcPlanCosts(draft);
            const bar = overlay.querySelector('#tlPE_CostBar');
            const catPills = COST_CATEGORIES
                .filter((k) => c.byCategory[k] > 0)
                .map((k) => `<span class="tl-pill">${k} ${formatMoney(c.byCategory[k])}</span>`)
                .join('');

            bar.innerHTML = `
                <div class="tl-cost-top">
                    <span style="display:inline-flex;align-items:center;gap:0.35rem;font-weight:700;color:var(--tl-ink-soft);">
                        ${iconSvg('wallet', 15)}
                        <span>通用旅費試算</span>
                    </span>
                    <span class="tl-cost-total">${formatMoney(c.total)}</span>
                </div>
                <div class="tl-cost-top" style="font-size:0.8rem;color:var(--tl-muted);">
                    <span>同行 ${c.travelers} 人</span>
                    <span class="tl-cost-split">每人均攤 ${formatMoney(c.perPerson)}</span>
                </div>
                ${catPills ? `<div class="tl-cost-cats">${catPills}</div>` : ''}
            `;
        };

        const renderEditorChecklist = () => {
            const box = overlay.querySelector('#tlPE_ChecklistBox');
            const enabled = Boolean(draft.checklist && draft.checklist.enabled);
            if (!enabled) {
                box.innerHTML = `
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:0.65rem;flex-wrap:wrap;">
                        <div style="display:flex;align-items:center;gap:0.55rem;min-width:0;">
                            <span style="color:var(--tl-muted);">${iconSvg('backpack', 18)}</span>
                            <div>
                                <div style="font-size:0.88rem;font-weight:700;color:var(--tl-ink);">行前裝備清單（選配）</div>
                                <div style="font-size:0.76rem;color:var(--tl-muted);">預設關閉，有需要時再開啟並套用情境包</div>
                            </div>
                        </div>
                        <button type="button" class="tl-btn soft sm" id="tlPE_EnableGear">開啟裝備清單</button>
                    </div>
                `;
                box.querySelector('#tlPE_EnableGear').addEventListener('click', () => {
                    draft.checklist = { enabled: true, packName: '', items: [] };
                    renderEditorChecklist();
                });
                return;
            }

            const items = draft.checklist.items || [];
            box.innerHTML = `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
                    <span style="display:inline-flex;align-items:center;gap:0.4rem;font-size:0.9rem;font-weight:700;color:var(--tl-accent);">
                        ${iconSvg('backpack', 17)}
                        <span>行前裝備清單（${items.length} 項）</span>
                    </span>
                    <button type="button" class="tl-btn sm" id="tlPE_DisableGear">關閉此清單</button>
                </div>
                <div class="tl-chip-row">
                    ${GEAR_PACKS.map((pk) => `<button type="button" class="tl-chip" data-ed-pack="${pk.id}">+ ${esc(pk.name)}</button>`).join('')}
                </div>
                <div class="tl-input-row">
                    <input type="text" id="tlPE_GearInput" class="tl-input" placeholder="新增自訂裝備項目..." />
                    <button type="button" class="tl-btn primary sm" id="tlPE_GearAdd">加入</button>
                </div>
                <div id="tlPE_GearList">
                    ${items.length ? '' : '<div style="font-size:0.8rem;color:var(--tl-muted);">點上方情境裝備包可一鍵帶入項目。</div>'}
                </div>
            `;

            const listWrap = box.querySelector('#tlPE_GearList');
            items.forEach((it, idx) => {
                const row = document.createElement('div');
                row.className = `tl-gear-item${it.checked ? ' checked' : ''}`;
                row.innerHTML = `
                    <label>
                        <input type="checkbox" ${it.checked ? 'checked' : ''} />
                        <span>${esc(it.text)}</span>
                    </label>
                    <button type="button" class="tl-step-btn" aria-label="刪除">${iconSvg('x', 14)}</button>
                `;
                row.querySelector('input').addEventListener('change', (e) => {
                    it.checked = e.target.checked;
                    row.classList.toggle('checked', it.checked);
                });
                row.querySelector('button').addEventListener('click', () => {
                    items.splice(idx, 1);
                    renderEditorChecklist();
                });
                listWrap.appendChild(row);
            });

            box.querySelectorAll('[data-ed-pack]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const pk = GEAR_PACKS.find((p) => p.id === btn.dataset.edPack);
                    if (!pk) return;
                    const existed = new Set(items.map((x) => x.text));
                    pk.items.forEach((text, i) => {
                        if (!existed.has(text)) items.push({ id: `g_${Date.now()}_${i}`, text, checked: false });
                    });
                    renderEditorChecklist();
                });
            });

            const addGear = () => {
                const inp = box.querySelector('#tlPE_GearInput');
                const txt = inp.value.trim();
                if (!txt) return;
                items.push({ id: `g_${Date.now()}`, text: txt, checked: false });
                inp.value = '';
                renderEditorChecklist();
            };
            box.querySelector('#tlPE_GearAdd').addEventListener('click', addGear);
            box.querySelector('#tlPE_GearInput').addEventListener('keydown', (e) => {
                if (e.key === 'Enter') { e.preventDefault(); addGear(); }
            });
            box.querySelector('#tlPE_DisableGear').addEventListener('click', () => {
                draft.checklist = null;
                renderEditorChecklist();
            });
        };

        const makeNewStop = (prevStop = null) => ({
            id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            time: prevStop?.time || '',
            type: 'spot',
            title: '',
            transport: '',
            trainNo: '',
            estimatedCost: '',
            actualCost: '',
            costCategory: '門票',
            note: '',
            remindBefore: 0,
            done: false
        });

        const renderStops = () => {
            overlay.querySelector('#tlPE_StopCount').textContent = String(draft.stops.length);
            const listEl = overlay.querySelector('#tlPE_StopList');
            listEl.innerHTML = '';

            if (!draft.stops.length) {
                listEl.innerHTML = `
                    <div style="background:var(--tl-card);border:1px dashed #d6d2c7;border-radius:0.85rem;padding:1.15rem;text-align:center;font-size:0.84rem;color:var(--tl-muted);">
                        目前尚未加入站點，點下方「新增一個站點」自由建立。
                    </div>
                `;
                updateCostBar();
                return;
            }

            draft.stops.forEach((s, idx) => {
                const isOpen = expandedStopId === s.id;
                const meta = getStopMeta(s.type);
                const act = parseNonNegInt(s.actualCost);
                const est = parseNonNegInt(s.estimatedCost);
                const eff = act !== '' ? act : est;

                const card = document.createElement('div');
                card.className = `tl-ed-stop${isOpen ? ' open' : ''}`;

                const headerHtml = `
                    <div class="tl-ed-stop-row" data-toggle-stop="${s.id}">
                        <span class="tl-ed-stop-idx">${idx + 1}</span>
                        <div class="tl-ed-stop-summary">
                            <span class="tl-ed-stop-time">${esc(s.time || '--:--')}</span>
                            <span style="color:var(--tl-ink-soft);display:inline-flex;flex-shrink:0;">${iconSvg(meta.icon, 15)}</span>
                            <span class="tl-ed-stop-title${s.title ? '' : ' empty'}">${esc(s.title || `未命名${meta.label}`)}</span>
                        </div>
                        ${eff !== '' ? `<span class="tl-pill cost" style="flex-shrink:0;">$${eff.toLocaleString()}</span>` : ''}
                        <span style="color:var(--tl-muted);display:inline-flex;flex-shrink:0;">${iconSvg(isOpen ? 'chevronUp' : 'chevronDown', 16)}</span>
                    </div>
                `;

                const remindOpts = [
                    { v: 0, l: '不提醒' },
                    { v: 10, l: '前 10 分' },
                    { v: 15, l: '前 15 分' },
                    { v: 30, l: '前 30 分' },
                    { v: 60, l: '前 1 小時' }
                ].map((o) => `<option value="${o.v}"${Number(s.remindBefore || 0) === o.v ? ' selected' : ''}>${o.l}</option>`).join('');

                const bodyHtml = isOpen ? `
                    <div class="tl-ed-stop-body">
                        <div class="tl-field">
                            <label>站點類型（依類型動態調整欄位）</label>
                            <div class="tl-type-bar">
                                ${STOP_TYPES.map((t) => `
                                    <button type="button" class="tl-type-opt${s.type === t.value ? ' active' : ''}" data-set-type="${t.value}">
                                        ${iconSvg(t.icon, 16)}
                                        <span>${t.label}</span>
                                    </button>
                                `).join('')}
                            </div>
                        </div>

                        <div class="tl-field-grid-2">
                            <div class="tl-field">
                                <label>時間</label>
                                <input type="time" class="tl-input st-time" value="${esc(s.time)}" />
                            </div>
                            <div class="tl-field">
                                <label>行事曆提前提醒</label>
                                <select class="tl-select st-remind">${remindOpts}</select>
                            </div>
                        </div>

                        <div class="tl-field">
                            <label>${s.type === 'transport' ? '起訖站點或路線' : '地點 / 站點名稱'}</label>
                            <input type="text" class="tl-input st-title" value="${esc(s.title)}" placeholder="${s.type === 'transport' ? '例如：汐止站 → 鶯歌站' : '輸入地點名稱...'}" />
                        </div>

                        ${s.type === 'transport' ? `
                            <div class="tl-field">
                                <label>交通工具</label>
                                <input type="text" class="tl-input st-transport" value="${esc(s.transport)}" placeholder="例如：台鐵區間車、捷運、公車" />
                                <div class="tl-chip-row" style="margin-top:0.25rem;">
                                    ${QUICK_TRANSPORTS.map((tr) => `<button type="button" class="tl-chip st-tr-chip" data-tr="${tr}">${tr}</button>`).join('')}
                                </div>
                            </div>
                            <div class="tl-field">
                                <label>車次 / 班次（選填）</label>
                                <input type="text" class="tl-input st-train" value="${esc(s.trainNo)}" placeholder="例如：1137 次、往中壢方向" />
                            </div>
                        ` : ''}

                        <div class="tl-field-grid-2">
                            <div class="tl-field">
                                <label>預估金額（NT$）</label>
                                <input type="number" min="0" step="1" inputmode="numeric" class="tl-input st-est" value="${est === '' ? '' : est}" placeholder="選填" />
                            </div>
                            <div class="tl-field">
                                <label>實際金額（NT$）</label>
                                <input type="number" min="0" step="1" inputmode="numeric" class="tl-input st-act" value="${act === '' ? '' : act}" placeholder="實支優先採計" />
                            </div>
                        </div>

                        <div class="tl-field">
                            <label>費用類別</label>
                            <select class="tl-select st-costcat">
                                ${COST_CATEGORIES.map((c) => `<option value="${c}"${s.costCategory === c ? ' selected' : ''}>${c}</option>`).join('')}
                            </select>
                        </div>

                        <div class="tl-field">
                            <label>備註</label>
                            <input type="text" class="tl-input st-note" value="${esc(s.note)}" placeholder="${esc(STOP_NOTE_PLACEHOLDERS[s.type] || '選填備註...')}" />
                        </div>

                        <div class="tl-ed-stop-foot">
                            <div style="display:flex;gap:0.3rem;flex-wrap:wrap;">
                                <button type="button" class="tl-btn sm" data-stop-act="up" ${idx === 0 ? 'disabled' : ''}>${iconSvg('arrowUp', 13)}<span>上移</span></button>
                                <button type="button" class="tl-btn sm" data-stop-act="down" ${idx === draft.stops.length - 1 ? 'disabled' : ''}>${iconSvg('arrowDown', 13)}<span>下移</span></button>
                                <button type="button" class="tl-btn sm" data-stop-act="insert">${iconSvg('plus', 13)}<span>下方插入</span></button>
                            </div>
                            <button type="button" class="tl-btn danger sm" data-stop-act="del">${iconSvg('trash', 13)}<span>移除</span></button>
                        </div>
                    </div>
                ` : '';

                card.innerHTML = headerHtml + bodyHtml;

                card.querySelector('[data-toggle-stop]').addEventListener('click', () => {
                    expandedStopId = isOpen ? null : s.id;
                    renderStops();
                });

                if (isOpen) {
                    const syncHeaderPreview = () => {
                        const tEl = card.querySelector('.tl-ed-stop-time');
                        const nEl = card.querySelector('.tl-ed-stop-title');
                        if (tEl) tEl.textContent = s.time || '--:--';
                        if (nEl) {
                            nEl.textContent = s.title || `未命名${getStopMeta(s.type).label}`;
                            nEl.classList.toggle('empty', !s.title);
                        }
                        updateCostBar();
                    };

                    card.querySelectorAll('[data-set-type]').forEach((btn) => {
                        btn.addEventListener('click', () => {
                            const nextType = btn.dataset.setType;
                            const nextMeta = getStopMeta(nextType);
                            s.type = nextType;
                            if (parseNonNegInt(s.estimatedCost) === '' && parseNonNegInt(s.actualCost) === '') {
                                s.costCategory = nextMeta.defaultCostCat;
                            }
                            renderStops();
                        });
                    });

                    card.querySelector('.st-time').addEventListener('input', (e) => {
                        s.time = e.target.value;
                        syncHeaderPreview();
                    });
                    card.querySelector('.st-remind').addEventListener('change', (e) => {
                        s.remindBefore = Number(e.target.value);
                    });
                    card.querySelector('.st-title').addEventListener('input', (e) => {
                        s.title = e.target.value;
                        syncHeaderPreview();
                    });

                    const trIn = card.querySelector('.st-transport');
                    if (trIn) {
                        trIn.addEventListener('input', (e) => { s.transport = e.target.value; });
                        card.querySelectorAll('.st-tr-chip').forEach((chip) => {
                            chip.addEventListener('click', () => {
                                s.transport = chip.dataset.tr;
                                trIn.value = s.transport;
                            });
                        });
                    }
                    const trainIn = card.querySelector('.st-train');
                    if (trainIn) trainIn.addEventListener('input', (e) => { s.trainNo = e.target.value; });

                    card.querySelector('.st-est').addEventListener('input', (e) => {
                        s.estimatedCost = parseNonNegInt(e.target.value);
                        updateCostBar();
                    });
                    card.querySelector('.st-act').addEventListener('input', (e) => {
                        s.actualCost = parseNonNegInt(e.target.value);
                        updateCostBar();
                    });
                    card.querySelector('.st-costcat').addEventListener('change', (e) => {
                        s.costCategory = e.target.value;
                        updateCostBar();
                    });
                    card.querySelector('.st-note').addEventListener('input', (e) => {
                        s.note = e.target.value;
                    });

                    card.querySelector('[data-stop-act="up"]').addEventListener('click', () => {
                        if (idx > 0) {
                            [draft.stops[idx - 1], draft.stops[idx]] = [draft.stops[idx], draft.stops[idx - 1]];
                            renderStops();
                        }
                    });
                    card.querySelector('[data-stop-act="down"]').addEventListener('click', () => {
                        if (idx < draft.stops.length - 1) {
                            [draft.stops[idx], draft.stops[idx + 1]] = [draft.stops[idx + 1], draft.stops[idx]];
                            renderStops();
                        }
                    });
                    card.querySelector('[data-stop-act="insert"]').addEventListener('click', () => {
                        const created = makeNewStop(s);
                        draft.stops.splice(idx + 1, 0, created);
                        expandedStopId = created.id;
                        renderStops();
                    });
                    card.querySelector('[data-stop-act="del"]').addEventListener('click', () => {
                        draft.stops.splice(idx, 1);
                        expandedStopId = null;
                        renderStops();
                    });
                }

                listEl.appendChild(card);
            });

            updateCostBar();
        };

        // 頂部表單綁定
        overlay.querySelector('#tlPE_Close').addEventListener('click', closeOverlay);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) closeOverlay(); });

        const travInput = overlay.querySelector('#tlPE_Travelers');
        const setTravelers = (n) => {
            draft.travelers = Math.max(1, Math.min(99, Math.round(Number(n) || 1)));
            travInput.value = String(draft.travelers);
            updateCostBar();
        };
        overlay.querySelector('#tlPE_TravMinus').addEventListener('click', () => setTravelers(draft.travelers - 1));
        overlay.querySelector('#tlPE_TravPlus').addEventListener('click', () => setTravelers(draft.travelers + 1));
        travInput.addEventListener('input', () => {
            const v = Number(travInput.value);
            if (Number.isFinite(v) && v >= 1) {
                draft.travelers = Math.min(99, Math.round(v));
                updateCostBar();
            }
        });

        overlay.querySelector('#tlPE_AddStop').addEventListener('click', () => {
            const created = makeNewStop(draft.stops[draft.stops.length - 1]);
            draft.stops.push(created);
            expandedStopId = created.id;
            renderStops();
        });

        overlay.querySelector('#tlPE_Save').addEventListener('click', async () => {
            const date = overlay.querySelector('#tlPE_Date').value.trim();
            const title = overlay.querySelector('#tlPE_Title').value.trim();
            if (!date) return showToast('請選擇行程日期');
            if (!title) return showToast('請輸入行程標題');

            const cleanedStops = draft.stops.filter((s) =>
                s.title.trim() || s.time.trim() || parseNonNegInt(s.estimatedCost) !== '' || parseNonNegInt(s.actualCost) !== ''
            );

            const saved = await savePlan({
                ...draft,
                id: isEdit ? draft.id : `plan_${date}_${Date.now()}`,
                date,
                title,
                routeInfo: overlay.querySelector('#tlPE_Route').value.trim(),
                notes: overlay.querySelector('#tlPE_Notes').value.trim(),
                travelers: Math.max(1, Number(draft.travelers) || 1),
                stops: cleanedStops
            });

            expandedPlanIds.add(saved.id);
            closeOverlay();
            renderTripsList(saved.id);
            showToast(isEdit ? '已更新行程' : '已新增行程');
        });

        const delBtn = overlay.querySelector('#tlPE_Delete');
        if (delBtn) {
            delBtn.addEventListener('click', async () => {
                if (!confirm('確定要刪除這趟行程嗎？（已拍下的足跡記事會保留）')) return;
                await deletePlan(draft.id);
                expandedPlanIds.delete(draft.id);
                closeOverlay();
                renderTripsList();
                showToast('已刪除行程');
            });
        }

        renderStops();
        renderEditorChecklist();
        document.body.appendChild(overlay);
        activeOverlayEl = overlay;
    }

    // ===== 渲染行程卡片清單 =====
    function renderTripsList(focusId = '') {
        const { plans, records } = getState();
        const host = $('tlTripListHost');
        host.innerHTML = '';

        if (!plans.length) {
            host.innerHTML = `
                <div class="tl-empty">
                    <div style="color:var(--tl-accent);">${iconSvg('calendar', 32)}</div>
                    <div class="tl-empty-title">尚未建立任何行程</div>
                    <div class="tl-empty-sub">你可以從空白單日行程自由規劃，或打開「範本靈感庫」挑選低山散步與城市美食提案。</div>
                    <div style="display:flex;gap:0.5rem;flex-wrap:wrap;justify-content:center;margin-top:0.25rem;">
                        <button type="button" class="tl-btn primary" id="tlEmptyNewTrip">${iconSvg('plus', 15)}<span>空白建立</span></button>
                        <button type="button" class="tl-btn soft" id="tlEmptyOpenTpl">${iconSvg('sparkles', 15)}<span>開啟範本靈感庫</span></button>
                    </div>
                </div>
            `;
            host.querySelector('#tlEmptyNewTrip').addEventListener('click', () => openPlanEditor(null));
            host.querySelector('#tlEmptyOpenTpl').addEventListener('click', openTemplateDrawer);
            return;
        }

        let focusEl = null;

        plans.forEach((plan) => {
            const stops = plan.stops || [];
            const doneCount = stops.filter((s) => s.done).length;
            const cost = calcPlanCosts(plan);
            const hasChecklist = Boolean(plan.checklist && plan.checklist.enabled);
            const gearItems = hasChecklist ? (plan.checklist.items || []) : [];
            const gearDone = gearItems.filter((g) => g.checked).length;
            const isExpanded = expandedPlanIds.has(plan.id);
            const dayLogs = records.filter((r) => r.date === plan.date);

            const card = document.createElement('article');
            card.className = `tl-trip-card${isExpanded ? ' expanded' : ''}${focusId === plan.id ? ' is-focus' : ''}`;

            const catPills = COST_CATEGORIES
                .filter((k) => cost.byCategory[k] > 0)
                .map((k) => `<span class="tl-pill">${k} ${formatMoney(cost.byCategory[k])}</span>`)
                .join('');

            const stopsHtml = stops.length
                ? stops.map((s) => {
                    const meta = getStopMeta(s.type);
                    const trText = s.type === 'transport' ? [s.transport, s.trainNo].filter(Boolean).join(' · ') : '';
                    const act = parseNonNegInt(s.actualCost);
                    const est = parseNonNegInt(s.estimatedCost);
                    const eff = act !== '' ? act : est;
                    const linkedLogs = dayLogs.filter((r) => r.stopId === s.id);
                    const linkedPhotoCount = linkedLogs.reduce((acc, r) => acc + getRecordPhotos(r).length, 0);

                    return `
                        <div class="tl-stop-card${s.done ? ' is-done' : ''}" data-stop-id="${esc(s.id)}">
                            <button type="button" class="tl-stop-check" title="標記完成" aria-label="標記完成">
                                ${iconSvg(s.done ? 'checkCircle' : 'circle', 20)}
                            </button>
                            <div class="tl-stop-content">
                                <div class="tl-stop-head-line">
                                    <span class="tl-stop-time">${esc(s.time || '--:--')}</span>
                                    <span style="color:var(--tl-muted);display:inline-flex;">${iconSvg(meta.icon, 15)}</span>
                                    <span class="tl-stop-name">${esc(s.title || `未命名${meta.label}`)}</span>
                                </div>
                                ${trText ? `<div class="tl-stop-transport-pill">${iconSvg('train', 13)}<span>${esc(trText)}</span></div>` : ''}
                                ${s.note ? `<div class="tl-stop-desc">${esc(s.note)}</div>` : ''}
                                <div class="tl-stop-tags">
                                    ${eff !== '' ? `<span class="tl-pill cost">${s.costCategory} ${formatMoney(eff)}${act !== '' ? '（實支）' : '（估）'}</span>` : ''}
                                    ${Number(s.remindBefore || 0) > 0 ? `<span class="tl-pill">${iconSvg('clock', 11)}<span>前 ${s.remindBefore} 分提醒</span></span>` : ''}
                                    ${linkedLogs.length ? `<span class="tl-pill saved">${iconSvg('image', 11)}<span>已記 ${linkedLogs.length} 筆${linkedPhotoCount ? ` · ${linkedPhotoCount} 張` : ''}</span></span>` : ''}
                                </div>
                            </div>
                            <button type="button" class="tl-btn soft sm" data-stop-log="${esc(s.id)}" title="為此站新增足跡記事">
                                ${iconSvg('camera', 14)}
                                <span>記事</span>
                            </button>
                        </div>
                    `;
                }).join('')
                : `<div style="font-size:0.84rem;color:var(--tl-muted);padding:0.5rem 0;">尚未加入站點，點上方「編輯」自由新增。</div>`;

            card.innerHTML = `
                <div class="tl-trip-head">
                    <div class="tl-trip-head-main">
                        <div class="tl-trip-date">
                            ${iconSvg('calendar', 14)}
                            <span>${esc(formatDayHeader(plan.date))}</span>
                        </div>
                        <div class="tl-trip-title">${esc(plan.title)}</div>
                        ${plan.routeInfo ? `<div class="tl-trip-sub">${esc(plan.routeInfo)}</div>` : ''}
                        <div class="tl-trip-badges">
                            <span class="tl-pill">${doneCount} / ${stops.length} 站</span>
                            <span class="tl-pill">${iconSvg('users', 11)}<span>${cost.travelers} 人</span></span>
                            ${cost.hasAny ? `<span class="tl-pill cost">${formatMoney(cost.total)}${cost.travelers > 1 ? ` · 均攤 ${formatMoney(cost.perPerson)}` : ''}</span>` : ''}
                            ${hasChecklist ? `<span class="tl-pill saved">${iconSvg('backpack', 11)}<span>裝備 ${gearDone}/${gearItems.length}</span></span>` : ''}
                        </div>
                    </div>
                    <span class="tl-trip-chev">${iconSvg('chevronDown', 18)}</span>
                </div>

                <div class="tl-trip-body">
                    <div class="tl-trip-action-row">
                        <button type="button" class="tl-btn soft sm" data-act="edit">${iconSvg('edit', 14)}<span>編輯</span></button>
                        <button type="button" class="tl-btn sm" data-act="gear">${iconSvg('backpack', 14)}<span>${hasChecklist ? `裝備 (${gearDone}/${gearItems.length})` : '加入裝備'}</span></button>
                        <button type="button" class="tl-btn sm" data-act="share">${iconSvg('share', 14)}<span>文字分享</span></button>
                        <button type="button" class="tl-btn sm" data-act="ics">${iconSvg('clock', 14)}<span>行事曆 .ics</span></button>
                        <button type="button" class="tl-btn sm" data-act="copy">${iconSvg('copy', 14)}<span>複製改期</span></button>
                    </div>

                    ${cost.hasAny ? `
                        <div class="tl-cost-strip">
                            <div class="tl-cost-top">
                                <span style="display:inline-flex;align-items:center;gap:0.35rem;font-weight:700;color:var(--tl-ink-soft);">
                                    ${iconSvg('wallet', 15)}
                                    <span>總花費</span>
                                </span>
                                <span class="tl-cost-total">${formatMoney(cost.total)}</span>
                            </div>
                            <div class="tl-cost-top">
                                <span style="font-size:0.78rem;color:var(--tl-muted);">同行 ${cost.travelers} 人</span>
                                <span class="tl-cost-split">每人均攤 ${formatMoney(cost.perPerson)}</span>
                            </div>
                            ${catPills ? `<div class="tl-cost-cats">${catPills}</div>` : ''}
                        </div>
                    ` : ''}

                    ${plan.notes ? `<div class="tl-trip-note">${esc(plan.notes)}</div>` : ''}

                    <div class="tl-stop-timeline">${stopsHtml}</div>
                </div>
            `;

            card.querySelector('.tl-trip-head').addEventListener('click', () => {
                if (expandedPlanIds.has(plan.id)) expandedPlanIds.delete(plan.id);
                else expandedPlanIds.add(plan.id);
                card.classList.toggle('expanded', expandedPlanIds.has(plan.id));
            });

            card.querySelector('[data-act="edit"]').addEventListener('click', () => openPlanEditor(plan));
            card.querySelector('[data-act="gear"]').addEventListener('click', () => openPlanChecklistModal(plan));
            card.querySelector('[data-act="share"]').addEventListener('click', () => sharePlanText(plan));
            card.querySelector('[data-act="ics"]').addEventListener('click', () => exportPlanToICS(plan));
            card.querySelector('[data-act="copy"]').addEventListener('click', async () => {
                const newDate = prompt('請輸入複製後的新日期（格式 YYYY-MM-DD）：', toDateStr(new Date()));
                if (newDate === null) return;
                const trimmed = newDate.trim();
                if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
                    showToast('日期格式請輸入 YYYY-MM-DD');
                    return;
                }
                const clone = JSON.parse(JSON.stringify(plan));
                clone.id = `plan_${trimmed}_${Date.now()}`;
                clone.date = trimmed;
                clone.stops = (clone.stops || []).map((s, i) => ({ ...s, id: `st_${Date.now()}_${i}`, done: false }));
                if (clone.checklist && Array.isArray(clone.checklist.items)) {
                    clone.checklist.items = clone.checklist.items.map((it) => ({ ...it, checked: false }));
                }
                const saved = await savePlan(clone);
                expandedPlanIds.add(saved.id);
                renderTripsList(saved.id);
                showToast(`已複製行程至 ${trimmed}`);
            });

            card.querySelectorAll('.tl-stop-card').forEach((rowEl) => {
                const sid = rowEl.dataset.stopId;
                const stopObj = stops.find((s) => s.id === sid);
                if (!stopObj) return;

                rowEl.querySelector('.tl-stop-check').addEventListener('click', async () => {
                    stopObj.done = !stopObj.done;
                    await savePlan(plan);
                    renderTripsList();
                });

                rowEl.querySelector('[data-stop-log]').addEventListener('click', () => {
                    const meta = getStopMeta(stopObj.type);
                    openQuickLog({
                        title: stopObj.title,
                        location: stopObj.title,
                        trip: plan.title,
                        category: meta.defaultLogCat,
                        costCategory: stopObj.costCategory || meta.defaultCostCat,
                        dateStr: plan.date,
                        timeStr: stopObj.time,
                        planId: plan.id,
                        stopId: stopObj.id
                    });
                });
            });

            if (focusId && plan.id === focusId) focusEl = card;
            host.appendChild(card);
        });

        if (focusEl) {
            setTimeout(() => focusEl.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
        }
    }

    // ===== 工具列事件綁定 =====
    $('tlTripNew').addEventListener('click', () => openPlanEditor(null));
    $('tlTripTemplates').addEventListener('click', openTemplateDrawer);

    $('tlTripExport').addEventListener('click', () => {
        const { plans } = getState();
        if (!plans.length) return showToast('目前沒有可匯出的行程');
        const blob = new Blob([JSON.stringify(plans, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `AIRA_行程備份_${toDateStr(new Date())}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        showToast(`已匯出 ${plans.length} 趟行程 JSON`);
    });

    $('tlTripImport').addEventListener('click', () => $('tlTripFileInput').click());
    $('tlTripFileInput').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            const arr = Array.isArray(parsed) ? parsed : [parsed];
            let count = 0;
            let firstId = '';
            for (const raw of arr) {
                if (raw && raw.date && raw.title) {
                    const saved = await savePlan({
                        ...raw,
                        id: raw.id || `plan_${raw.date}_${Date.now()}_${count}`
                    });
                    if (!firstId) firstId = saved.id;
                    count++;
                }
            }
            if (!count) {
                showToast('檔案中未找到有效的行程資料（需包含 date 與 title）');
            } else {
                expandedPlanIds.add(firstId);
                renderTripsList(firstId);
                showToast(`已成功匯入 ${count} 趟行程`);
            }
        } catch (err) {
            alert('JSON 格式有誤，匯入失敗：' + (err?.message || err));
        } finally {
            e.target.value = '';
        }
    });

    renderTripsList(opts.focusPlanId || '');

    return {
        cleanup: () => {
            closeOverlay();
        }
    };
}
