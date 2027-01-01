// modules/travel-log/timeline.js - 【足跡】摘要卡、雜誌感時間軸、大圖檢視、原生相機記事表單
import { iconSvg } from '../../core/icons.js';
import { openMediaPicker, savePhotosToDevice } from '../../core/media/media.js';

const BATCH_SIZE = 15;
const LOG_CATEGORIES = ['景點', '美食', '交通', '住宿', '散步', '其他'];

function detectLocationText() {
    return new Promise((resolve) => {
        if (!navigator.geolocation) return resolve('');
        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                const { latitude, longitude } = pos.coords;
                const coordStr = `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
                if (!navigator.onLine) return resolve(`GPS ${coordStr}`);
                try {
                    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&accept-language=zh-TW`;
                    const res = await fetch(url);
                    if (!res.ok) return resolve(`GPS ${coordStr}`);
                    const data = await res.json();
                    const a = data.address || {};
                    const parts = [a.city || a.county, a.suburb || a.town || a.city_district, a.road || a.attraction].filter(Boolean);
                    resolve(parts.length ? parts.join(' ') : `GPS ${coordStr}`);
                } catch {
                    resolve(`GPS ${coordStr}`);
                }
            },
            () => resolve(''),
            { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
        );
    });
}

export async function mountTimeline(stageEl, shared, opts = {}) {
    const {
        getState,
        reloadData,
        getStorageStatus,
        showToast,
        saveLog,
        deleteLog,
        deleteLogs,
        markLogsSaved,
        switchTab,
        COST_CATEGORIES,
        utils
    } = shared;
    const {
        pad,
        esc,
        toDateStr,
        toDateTimeLocal,
        formatDayHeader,
        formatMoney,
        parseNonNegInt,
        getRecordPhotos,
        calcPlanCosts
    } = utils;

    let filterMode = opts.filterMode || 'month'; // 'month' | 'day'
    let selectedDate = opts.date ? new Date(`${opts.date}T00:00:00`) : new Date();
    let viewDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
    let searchOpen = false;
    let searchQuery = '';
    let batchMode = false;
    let selectedIds = new Set();
    let currentVisibleIds = [];

    // 表單與彈窗引用（掛載於 stageEl 內，切換分頁時會自動清除）
    let activeModalEl = null;

    stageEl.innerHTML = `
        <div id="tlLowStorage" class="tl-alert-bar">
            <span id="tlLowStorageMsg">本機空間即將用盡</span>
            <button type="button" class="tl-btn danger sm" id="tlLowCleanBtn">整理照片</button>
        </div>

        <section class="tl-summary-card" aria-label="足跡摘要">
            <div class="tl-summary-top">
                <div class="tl-summary-heading" id="tlSumTitle">本月足跡摘要</div>
                <div class="tl-summary-period" id="tlSumPeriod"></div>
            </div>
            <div class="tl-kpi-row">
                <div class="tl-kpi-box">
                    <div class="tl-kpi-label">出旅天數</div>
                    <div class="tl-kpi-val accent" id="tlKpiDays">0 天</div>
                </div>
                <div class="tl-kpi-box">
                    <div class="tl-kpi-label">造訪地點</div>
                    <div class="tl-kpi-val" id="tlKpiPlaces">0 處</div>
                </div>
                <div class="tl-kpi-box">
                    <div class="tl-kpi-label">總花費</div>
                    <div class="tl-kpi-val amber" id="tlKpiCost">NT$ 0</div>
                </div>
            </div>
            <div class="tl-summary-foot">
                <span class="tl-storage-note" id="tlStorageNote">
                    ${iconSvg('database', 14)}
                    <span>計算空間中...</span>
                </span>
                <div class="tl-summary-btns">
                    <button type="button" class="tl-btn sm" id="tlBtnOrganize">
                        ${iconSvg('layers', 14)}
                        <span>整理</span>
                    </button>
                    <button type="button" class="tl-btn soft sm" id="tlBtnExportPhotos">
                        ${iconSvg('download', 14)}
                        <span>匯出照片</span>
                    </button>
                </div>
            </div>
        </section>

        <div class="tl-filter-bar">
            <div class="tl-scope-pills" role="group" aria-label="時間範圍">
                <button type="button" class="tl-scope-pill active" data-scope="month">本月</button>
                <button type="button" class="tl-scope-pill" data-scope="day">單日</button>
            </div>
            <div class="tl-date-stepper">
                <button type="button" class="tl-step-btn" id="tlStepPrev" aria-label="上一個區間">${iconSvg('chevronLeft', 16)}</button>
                <button type="button" class="tl-step-label" id="tlOpenCalBtn" title="選擇日期">
                    ${iconSvg('calendar', 14)}
                    <span id="tlStepLabelText"></span>
                </button>
                <button type="button" class="tl-step-btn" id="tlStepNext" aria-label="下一個區間">${iconSvg('chevronRight', 16)}</button>
            </div>
            <button type="button" class="tl-icon-btn" id="tlToggleSearch" title="搜尋足跡" aria-label="搜尋足跡">
                ${iconSvg('search', 16)}
            </button>
        </div>

        <div class="tl-search-box" id="tlSearchBox">
            ${iconSvg('search', 16)}
            <input type="search" id="tlSearchInput" placeholder="搜尋地點、標題、旅程或心得..." />
            <button type="button" class="tl-step-btn" id="tlClearSearch" aria-label="清除搜尋">${iconSvg('x', 15)}</button>
        </div>

        <div class="tl-batch-bar" id="tlBatchBar">
            <span id="tlBatchInfo">已選 0 筆</span>
            <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                <button type="button" class="tl-btn sm" id="tlBatchAll">全選</button>
                <button type="button" class="tl-btn soft sm" id="tlBatchSave">存相簿</button>
                <button type="button" class="tl-btn danger sm" id="tlBatchDel">刪除</button>
                <button type="button" class="tl-btn sm" id="tlBatchDone">完成</button>
            </div>
        </div>

        <div id="tlFeedHost" style="display:flex;flex-direction:column;gap:1.15rem;"></div>

        <button type="button" class="tl-fab" id="tlFabAdd" aria-label="新增記事">
            ${iconSvg('plus', 18)}
            <span>記一筆</span>
        </button>
    `;

    const $ = (id) => stageEl.querySelector(`#${id}`);

    function closeActiveModal() {
        if (activeModalEl) {
            activeModalEl.remove();
            activeModalEl = null;
        }
    }

    async function refreshStorageNote() {
        const st = await getStorageStatus();
        const offlineText = navigator.onLine ? '' : ' · 離線模式';
        const noteSpan = $('tlStorageNote')?.querySelector('span');
        if (noteSpan) {
            noteSpan.textContent = st.supported
                ? `本機已用 ${st.usageMB} MB（${st.percent}%）${offlineText}`
                : `本機儲存${offlineText}`;
        }
        const alertBar = $('tlLowStorage');
        if (alertBar) {
            alertBar.classList.toggle('show', Boolean(st.isLow));
            if (st.isLow) {
                $('tlLowStorageMsg').textContent = `儲存空間即將用盡（剩餘 ${st.freeMB} MB），建議先匯出並清理舊照片`;
            }
        }
    }

    function setBatchMode(on) {
        batchMode = on;
        selectedIds.clear();
        $('tlBatchBar').classList.toggle('show', batchMode);
        $('tlBatchInfo').textContent = '已選 0 筆';
        renderTimeline();
    }

    function collectPlaces(plans, recs) {
        const set = new Set();
        const add = (raw) => {
            const clean = String(raw || '').replace(/^GPS\s*:?\s*/i, '').trim();
            if (!clean || clean === '旅遊記事' || clean === '未命名記事') return;
            set.add(clean);
        };
        plans.forEach((p) => {
            (p.stops || []).forEach((s) => {
                if (s.type !== 'transport') add(s.title);
            });
        });
        recs.forEach((r) => add(r.location || r.title));
        return set;
    }

    function renderTimeline() {
        const { records, plans } = getState();
        const y = viewDate.getFullYear();
        const m = viewDate.getMonth();
        const monthPrefix = `${y}-${pad(m + 1)}`;
        const selStr = toDateStr(selectedDate);

        // 更新控制條狀態
        stageEl.querySelectorAll('.tl-scope-pill').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.scope === filterMode);
        });
        $('tlStepLabelText').textContent = filterMode === 'day'
            ? `${selectedDate.getMonth() + 1}/${selectedDate.getDate()}`
            : `${y}/${pad(m + 1)}`;

        const scopeRecs = filterMode === 'day'
            ? records.filter((r) => r.date === selStr)
            : records.filter((r) => r.date.startsWith(monthPrefix));
        const scopePlans = filterMode === 'day'
            ? plans.filter((p) => p.date === selStr)
            : plans.filter((p) => p.date.startsWith(monthPrefix));

        // 摘要統計
        const daySet = new Set([
            ...scopeRecs.map((r) => r.date),
            ...scopePlans.map((p) => p.date)
        ].filter(Boolean));
        const placeSet = collectPlaces(scopePlans, scopeRecs);

        let totalCost = 0;
        scopeRecs.forEach((r) => {
            const amt = parseNonNegInt(r.amount);
            if (amt !== '') totalCost += amt;
        });
        scopePlans.forEach((p) => {
            totalCost += calcPlanCosts(p).total;
        });

        $('tlSumTitle').textContent = filterMode === 'day' ? '當日足跡摘要' : '本月足跡摘要';
        $('tlSumPeriod').textContent = filterMode === 'day'
            ? formatDayHeader(selStr)
            : `${y} 年 ${m + 1} 月`;
        $('tlKpiDays').textContent = `${daySet.size} 天`;
        $('tlKpiPlaces').textContent = `${placeSet.size} 處`;
        $('tlKpiCost').textContent = formatMoney(totalCost);

        // 搜尋過濾
        let visibleRecs = scopeRecs;
        let visiblePlans = scopePlans;
        const q = searchQuery.trim().toLowerCase();
        if (q) {
            visibleRecs = records.filter((r) =>
                r.title.toLowerCase().includes(q)
                || r.location.toLowerCase().includes(q)
                || r.trip.toLowerCase().includes(q)
                || r.memo.toLowerCase().includes(q)
            );
            visiblePlans = plans.filter((p) =>
                p.title.toLowerCase().includes(q)
                || p.notes.toLowerCase().includes(q)
                || (p.stops || []).some((s) => s.title.toLowerCase().includes(q) || s.note.toLowerCase().includes(q))
            );
        }

        currentVisibleIds = visibleRecs.map((r) => r.id);
        const host = $('tlFeedHost');
        host.innerHTML = '';

        if (!visibleRecs.length && !visiblePlans.length) {
            host.innerHTML = `
                <div class="tl-empty">
                    <div style="color:var(--tl-accent);">${iconSvg('camera', 30)}</div>
                    <div class="tl-empty-title">${q ? '找不到符合的旅途記憶' : '這段期間尚無足跡紀錄'}</div>
                    <div class="tl-empty-sub">${q ? '試試其他關鍵字，或清除搜尋條件。' : '按下右下角「記一筆」用原生相機留住光影，或切換到「行程」規劃下一趟散步。'}</div>
                    ${q ? '' : `<button type="button" class="tl-btn primary" id="tlEmptyAdd">${iconSvg('plus', 15)}<span>新增第一筆記事</span></button>`}
                </div>
            `;
            const emptyBtn = host.querySelector('#tlEmptyAdd');
            if (emptyBtn) emptyBtn.addEventListener('click', () => openForm(null));
            return;
        }

        const recByDay = new Map();
        visibleRecs.forEach((r) => {
            if (!recByDay.has(r.date)) recByDay.set(r.date, []);
            recByDay.get(r.date).push(r);
        });
        const planByDay = new Map();
        visiblePlans.forEach((p) => {
            if (!planByDay.has(p.date)) planByDay.set(p.date, []);
            planByDay.get(p.date).push(p);
        });

        const days = Array.from(new Set([...recByDay.keys(), ...planByDay.keys()]));
        if (visibleRecs.length === 0) days.sort((a, b) => a.localeCompare(b));
        else days.sort((a, b) => b.localeCompare(a));

        days.forEach((day) => {
            const dayRecs = recByDay.get(day) || [];
            const dayPlans = planByDay.get(day) || [];

            const sec = document.createElement('section');
            sec.className = 'tl-day-section';

            const metaParts = [];
            if (dayRecs.length) metaParts.push(`${dayRecs.length} 筆記事`);
            if (dayPlans.length) metaParts.push(`${dayPlans.length} 趟行程`);

            sec.innerHTML = `
                <div class="tl-day-head">
                    <div class="tl-day-title">${esc(formatDayHeader(day))}</div>
                    <div class="tl-day-meta">${esc(metaParts.join(' · '))}</div>
                </div>
            `;

            // 若當日有預定行程，顯示精簡連動條（點選直接切換至行程分頁）
            dayPlans.forEach((plan) => {
                const cost = calcPlanCosts(plan);
                const doneCount = (plan.stops || []).filter((s) => s.done).length;
                const strip = document.createElement('div');
                strip.className = 'tl-linked-plan';
                strip.innerHTML = `
                    <div class="tl-linked-plan-main">
                        <span style="color:var(--tl-accent);flex-shrink:0;">${iconSvg('calendar', 18)}</span>
                        <div class="tl-linked-plan-text">
                            <div class="tl-linked-plan-title">${esc(plan.title)}</div>
                            <div class="tl-linked-plan-sub">${doneCount}/${(plan.stops || []).length} 站${cost.hasAny ? ` · ${formatMoney(cost.total)}` : ''}</div>
                        </div>
                    </div>
                    <span style="color:var(--tl-accent);flex-shrink:0;">${iconSvg('chevronRight', 17)}</span>
                `;
                strip.addEventListener('click', () => switchTab('trips', { focusPlanId: plan.id }));
                sec.appendChild(strip);
            });

            if (dayRecs.length) {
                const grid = document.createElement('div');
                grid.className = 'tl-feed-grid';

                dayRecs.forEach((rec) => {
                    const photos = getRecordPhotos(rec);
                    const amt = parseNonNegInt(rec.amount);
                    const timeText = (rec.timestamp || '').slice(11, 16) || '--:--';
                    const card = document.createElement('article');
                    card.className = 'tl-entry-card';

                    card.innerHTML = `
                        ${batchMode ? `<input type="checkbox" class="tl-batch-checkbox" ${selectedIds.has(rec.id) ? 'checked' : ''} aria-label="選取記事" />` : ''}
                        ${photos.length ? `
                            <div class="tl-entry-media" data-open-lightbox="1">
                                <img src="${photos[0]}" alt="${esc(rec.title || '旅途照片')}" loading="lazy" />
                                ${photos.length > 1 ? `<span class="tl-photo-count-pill">${iconSvg('image', 12)}<span>${photos.length}</span></span>` : ''}
                            </div>
                        ` : ''}
                        <div class="tl-entry-body">
                            <div class="tl-entry-meta-top">
                                <div class="tl-pill-row">
                                    <span class="tl-pill">${esc(rec.category || '景點')}</span>
                                    ${amt !== '' && amt > 0 ? `<span class="tl-pill cost">${formatMoney(amt)}</span>` : ''}
                                    ${rec.savedToPhone ? `<span class="tl-pill saved">${iconSvg('check', 11)}<span>已存</span></span>` : ''}
                                </div>
                                <span style="font-variant-numeric:tabular-nums;font-weight:600;">${esc(timeText)}</span>
                            </div>
                            <div class="tl-entry-title">${esc(rec.title || rec.location || '未命名記事')}</div>
                            ${rec.location ? `<div class="tl-entry-loc">${iconSvg('pin', 13)}<span>${esc(rec.location)}</span></div>` : ''}
                            ${rec.memo ? `<div class="tl-entry-memo">${esc(rec.memo)}</div>` : ''}
                        </div>
                    `;

                    const mediaEl = card.querySelector('[data-open-lightbox]');
                    if (mediaEl) {
                        mediaEl.addEventListener('click', (e) => {
                            if (batchMode) return;
                            e.stopPropagation();
                            openLightbox(photos, 0, rec.title || rec.location || rec.date);
                        });
                    }

                    card.addEventListener('click', (e) => {
                        if (batchMode) {
                            const cb = card.querySelector('.tl-batch-checkbox');
                            if (e.target !== cb) {
                                if (selectedIds.has(rec.id)) selectedIds.delete(rec.id);
                                else selectedIds.add(rec.id);
                                if (cb) cb.checked = selectedIds.has(rec.id);
                            } else {
                                if (cb.checked) selectedIds.add(rec.id);
                                else selectedIds.delete(rec.id);
                            }
                            $('tlBatchInfo').textContent = `已選 ${selectedIds.size} 筆`;
                        } else {
                            openForm(rec);
                        }
                    });

                    grid.appendChild(card);
                });

                sec.appendChild(grid);
            }

            host.appendChild(sec);
        });
    }

    // ===== 大圖檢視 Lightbox =====
    function openLightbox(photos, startIdx = 0, caption = '') {
        if (!photos.length) return;
        closeActiveModal();
        let idx = Math.max(0, Math.min(startIdx, photos.length - 1));

        const box = document.createElement('div');
        box.className = 'tl-lightbox';
        box.innerHTML = `
            <div class="tl-lightbox-top">
                <span id="tlLbCount" style="font-size:0.86rem;font-weight:600;color:#d6d3d1;"></span>
                <button type="button" class="tl-icon-btn" id="tlLbClose" style="background:rgba(255,255,255,0.12);border-color:rgba(255,255,255,0.22);color:#fff;" aria-label="關閉">
                    ${iconSvg('x', 18)}
                </button>
            </div>
            <div class="tl-lightbox-stage">
                <img id="tlLbImg" src="" alt="檢視大圖" />
                ${photos.length > 1 ? `
                    <button type="button" class="tl-lightbox-nav prev" id="tlLbPrev" aria-label="上一張">${iconSvg('chevronLeft', 20)}</button>
                    <button type="button" class="tl-lightbox-nav next" id="tlLbNext" aria-label="下一張">${iconSvg('chevronRight', 20)}</button>
                ` : ''}
            </div>
            <div class="tl-lightbox-foot">
                <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(caption)}</span>
                <button type="button" class="tl-btn sm" id="tlLbSave" style="background:rgba(255,255,255,0.14);border-color:rgba(255,255,255,0.28);color:#fff;">
                    ${iconSvg('download', 14)}
                    <span>存入相簿</span>
                </button>
            </div>
        `;

        const sync = () => {
            box.querySelector('#tlLbImg').src = photos[idx];
            box.querySelector('#tlLbCount').textContent = `${idx + 1} / ${photos.length}`;
        };

        box.querySelector('#tlLbClose').addEventListener('click', closeActiveModal);
        if (photos.length > 1) {
            box.querySelector('#tlLbPrev').addEventListener('click', () => {
                idx = (idx - 1 + photos.length) % photos.length;
                sync();
            });
            box.querySelector('#tlLbNext').addEventListener('click', () => {
                idx = (idx + 1) % photos.length;
                sync();
            });
        }
        box.querySelector('#tlLbSave').addEventListener('click', async () => {
            const ok = await savePhotosToDevice([{
                dataUrl: photos[idx],
                filename: `AIRA_Photo_${Date.now()}.jpg`
            }]);
            if (ok) showToast('已觸發存入相簿');
        });

        sync();
        document.body.appendChild(box);
        activeModalEl = box;
    }

    // ===== 日曆挑選 Modal =====
    function openCalendarModal() {
        closeActiveModal();
        let calDate = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
        const { records, plans } = getState();
        const logDays = new Set(records.map((r) => r.date));
        const planDays = new Set(plans.map((p) => p.date));
        const todayStr = toDateStr(new Date());

        const mask = document.createElement('div');
        mask.className = 'tl-modal-mask';
        mask.innerHTML = `
            <div class="tl-modal-card" role="dialog" aria-modal="true" aria-label="選擇日期">
                <div class="tl-modal-head">
                    <button type="button" class="tl-icon-btn" id="tlCalPrev" aria-label="上個月">${iconSvg('chevronLeft', 16)}</button>
                    <div class="tl-modal-title" id="tlCalTitle"></div>
                    <button type="button" class="tl-icon-btn" id="tlCalNext" aria-label="下個月">${iconSvg('chevronRight', 16)}</button>
                </div>
                <div class="tl-modal-body">
                    <div class="tl-cal-grid">
                        <span class="tl-cal-wk">日</span><span class="tl-cal-wk">一</span><span class="tl-cal-wk">二</span>
                        <span class="tl-cal-wk">三</span><span class="tl-cal-wk">四</span><span class="tl-cal-wk">五</span><span class="tl-cal-wk">六</span>
                    </div>
                    <div class="tl-cal-grid" id="tlCalGrid"></div>
                    <div style="display:flex;align-items:center;justify-content:space-between;font-size:0.78rem;color:var(--tl-muted);padding-top:0.35rem;border-top:1px solid var(--tl-line-soft);">
                        <div style="display:flex;align-items:center;gap:0.75rem;">
                            <span style="display:inline-flex;align-items:center;gap:0.3rem;"><i class="tl-cal-dot log" style="display:inline-block;"></i>有記事</span>
                            <span style="display:inline-flex;align-items:center;gap:0.3rem;"><i class="tl-cal-dot plan" style="display:inline-block;"></i>有行程</span>
                        </div>
                        <button type="button" class="tl-btn sm" id="tlCalToday">跳至今天</button>
                    </div>
                </div>
            </div>
        `;

        const renderCal = () => {
            const y = calDate.getFullYear();
            const m = calDate.getMonth();
            mask.querySelector('#tlCalTitle').textContent = `${y} 年 ${m + 1} 月`;
            const firstWd = new Date(y, m, 1).getDay();
            const totalDays = new Date(y, m + 1, 0).getDate();
            const selStr = filterMode === 'day' ? toDateStr(selectedDate) : '';
            const grid = mask.querySelector('#tlCalGrid');
            grid.innerHTML = '';

            for (let i = 0; i < firstWd; i++) grid.appendChild(document.createElement('div'));
            for (let d = 1; d <= totalDays; d++) {
                const iso = `${y}-${pad(m + 1)}-${pad(d)}`;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'tl-cal-day';
                if (iso === todayStr) btn.classList.add('today');
                if (iso === selStr) btn.classList.add('selected');
                const dots = [];
                if (logDays.has(iso)) dots.push('<span class="tl-cal-dot log"></span>');
                if (planDays.has(iso)) dots.push('<span class="tl-cal-dot plan"></span>');
                btn.innerHTML = `<span>${d}</span><span class="tl-cal-dots">${dots.join('')}</span>`;
                btn.addEventListener('click', () => {
                    selectedDate = new Date(y, m, d);
                    viewDate = new Date(y, m, 1);
                    filterMode = 'day';
                    closeActiveModal();
                    renderTimeline();
                });
                grid.appendChild(btn);
            }
        };

        mask.addEventListener('click', (e) => { if (e.target === mask) closeActiveModal(); });
        mask.querySelector('#tlCalPrev').addEventListener('click', () => { calDate.setMonth(calDate.getMonth() - 1); renderCal(); });
        mask.querySelector('#tlCalNext').addEventListener('click', () => { calDate.setMonth(calDate.getMonth() + 1); renderCal(); });
        mask.querySelector('#tlCalToday').addEventListener('click', () => {
            selectedDate = new Date();
            viewDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
            filterMode = 'day';
            closeActiveModal();
            renderTimeline();
        });

        renderCal();
        document.body.appendChild(mask);
        activeModalEl = mask;
    }

    // ===== 匯出照片至相簿 Modal =====
    function openExportModal() {
        closeActiveModal();
        let exportScope = 'month';
        const today = toDateStr(new Date());

        const mask = document.createElement('div');
        mask.className = 'tl-modal-mask';
        mask.innerHTML = `
            <div class="tl-modal-card" role="dialog" aria-modal="true" aria-label="匯出照片">
                <div class="tl-modal-head">
                    <div class="tl-modal-title">匯出照片至手機相簿</div>
                    <button type="button" class="tl-icon-btn" id="tlExpClose" aria-label="關閉">${iconSvg('x', 16)}</button>
                </div>
                <div class="tl-modal-body">
                    <div class="tl-tabs" style="grid-template-columns:repeat(3,1fr);">
                        <button type="button" class="tl-tab active" data-escope="month">本月</button>
                        <button type="button" class="tl-tab" data-escope="range">自訂期間</button>
                        <button type="button" class="tl-tab" data-escope="all">全部</button>
                    </div>
                    <div id="tlExpRangeRow" class="tl-field-grid-2" style="display:none;">
                        <div class="tl-field">
                            <label for="tlExpStart">開始日期</label>
                            <input type="date" id="tlExpStart" class="tl-input" value="${today.slice(0, 8)}01" />
                        </div>
                        <div class="tl-field">
                            <label for="tlExpEnd">結束日期</label>
                            <input type="date" id="tlExpEnd" class="tl-input" value="${today}" />
                        </div>
                    </div>
                    <label style="display:flex;align-items:center;gap:0.5rem;font-size:0.86rem;color:var(--tl-ink-soft);background:var(--tl-paper);padding:0.65rem 0.75rem;border-radius:0.65rem;cursor:pointer;">
                        <input type="checkbox" id="tlExpOnlyUnsaved" checked style="width:1.1rem;height:1.1rem;accent-color:var(--tl-accent);" />
                        <span>僅匯出尚未存入手機的照片（避免重複）</span>
                    </label>
                    <div id="tlExpSummary" style="font-size:0.86rem;font-weight:700;color:var(--tl-ink);"></div>
                    <div id="tlExpList" style="display:flex;flex-direction:column;gap:0.5rem;"></div>
                </div>
            </div>
        `;

        const renderExport = () => {
            const { records } = getState();
            const y = viewDate.getFullYear();
            const m = viewDate.getMonth();
            const startStr = mask.querySelector('#tlExpStart').value;
            const endStr = mask.querySelector('#tlExpEnd').value;
            const onlyUnsaved = mask.querySelector('#tlExpOnlyUnsaved').checked;

            let pool = records.filter((r) => getRecordPhotos(r).length > 0);
            if (exportScope === 'month') {
                const prefix = `${y}-${pad(m + 1)}`;
                pool = pool.filter((r) => r.date.startsWith(prefix));
            } else if (exportScope === 'range') {
                pool = pool.filter((r) => (!startStr || r.date >= startStr) && (!endStr || r.date <= endStr));
            }

            const totalPhotos = pool.reduce((s, r) => s + getRecordPhotos(r).length, 0);
            const targets = onlyUnsaved ? pool.filter((r) => !r.savedToPhone) : pool;
            const targetPhotos = targets.reduce((s, r) => s + getRecordPhotos(r).length, 0);

            mask.querySelector('#tlExpSummary').textContent = onlyUnsaved
                ? `此範圍共 ${totalPhotos} 張，尚有 ${targetPhotos} 張未存入手機`
                : `此範圍共可匯出 ${targetPhotos} 張照片`;

            const listEl = mask.querySelector('#tlExpList');
            listEl.innerHTML = '';
            if (targetPhotos === 0) {
                listEl.innerHTML = '<div style="text-align:center;color:var(--tl-muted);font-size:0.85rem;padding:0.9rem 0;">目前沒有待匯出的照片</div>';
                return;
            }

            const batches = [];
            let cur = { recs: [], count: 0 };
            targets.forEach((r) => {
                const c = getRecordPhotos(r).length;
                if (cur.count > 0 && cur.count + c > BATCH_SIZE) {
                    batches.push(cur);
                    cur = { recs: [], count: 0 };
                }
                cur.recs.push(r);
                cur.count += c;
            });
            if (cur.recs.length) batches.push(cur);

            let offset = 0;
            batches.forEach((b, idx) => {
                const from = offset + 1;
                const to = offset + b.count;
                offset = to;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'tl-btn primary';
                btn.style.width = '100%';
                btn.style.padding = '0.7rem';
                btn.innerHTML = `${iconSvg('download', 15)}<span>${batches.length === 1 ? `立即匯出 ${b.count} 張照片` : `匯出第 ${idx + 1} 批（第 ${from}～${to} 張）`}</span>`;
                btn.addEventListener('click', async () => {
                    const items = [];
                    b.recs.forEach((r) => {
                        const ts = (r.timestamp || '').replace(/[:T-]/g, '');
                        getRecordPhotos(r).forEach((dataUrl, pIdx) => {
                            items.push({ dataUrl, filename: `AIRA_${ts}_${items.length + 1}_${pIdx + 1}.jpg` });
                        });
                    });
                    const ok = await savePhotosToDevice(items, { shareTitle: `旅遊照片（${items.length} 張）` });
                    if (ok) {
                        await markLogsSaved(b.recs.map((r) => r.id));
                        btn.className = 'tl-btn soft';
                        btn.innerHTML = `${iconSvg('check', 15)}<span>已完成匯出（${b.count} 張）</span>`;
                        renderTimeline();
                    }
                });
                listEl.appendChild(btn);
            });
        };

        mask.addEventListener('click', (e) => { if (e.target === mask) closeActiveModal(); });
        mask.querySelector('#tlExpClose').addEventListener('click', closeActiveModal);
        mask.querySelectorAll('[data-escope]').forEach((btn) => {
            btn.addEventListener('click', () => {
                exportScope = btn.dataset.escope;
                mask.querySelectorAll('[data-escope]').forEach((b) => b.classList.toggle('active', b === btn));
                mask.querySelector('#tlExpRangeRow').style.display = exportScope === 'range' ? 'grid' : 'none';
                renderExport();
            });
        });
        mask.querySelector('#tlExpStart').addEventListener('change', renderExport);
        mask.querySelector('#tlExpEnd').addEventListener('change', renderExport);
        mask.querySelector('#tlExpOnlyUnsaved').addEventListener('change', renderExport);

        renderExport();
        document.body.appendChild(mask);
        activeModalEl = mask;
    }

    // ===== 記事新增／編輯表單（原生相機 + 多圖壓縮 + 零橫向溢出）=====
    function openForm(existingRec = null, preset = null) {
        closeActiveModal();
        const now = new Date();
        const todayStr = toDateStr(now);
        const { plans } = getState();

        const isEdit = Boolean(existingRec);
        let photos = isEdit ? [...getRecordPhotos(existingRec)] : [];
        let savedToPhone = isEdit ? Boolean(existingRec.savedToPhone) : false;

        const activePlan = plans.find((p) => p.date === (filterMode === 'day' ? toDateStr(selectedDate) : todayStr));
        const defaultTrip = preset?.trip
            || activePlan?.title
            || localStorage.getItem('aira_last_trip')
            || `${now.getFullYear()} 年 ${now.getMonth() + 1} 月散步`;

        const defaultDt = preset?.dateStr && preset.dateStr !== todayStr
            ? `${preset.dateStr}T${preset.timeStr || '09:00'}`
            : toDateTimeLocal(now);

        const initialCategory = isEdit ? (existingRec.category || '景點') : (preset?.category || '景點');
        const initialCostCat = isEdit ? (existingRec.costCategory || '其他') : (preset?.costCategory || '其他');

        const overlay = document.createElement('div');
        overlay.className = 'tl-overlay';
        overlay.innerHTML = `
            <div class="tl-overlay-panel" role="dialog" aria-modal="true" aria-label="${isEdit ? '編輯記事' : '新增記事'}">
                <div class="tl-overlay-head">
                    <button type="button" class="tl-icon-btn" id="tlFormClose" aria-label="取消">${iconSvg('x', 18)}</button>
                    <div class="tl-overlay-title">${isEdit ? '編輯隨手記事' : '新增隨手記事'}</div>
                    <button type="button" class="tl-btn primary sm" id="tlFormSave">儲存</button>
                </div>
                <div class="tl-overlay-body">
                    <div class="tl-form-card">
                        <div class="tl-field">
                            <label for="tlF_Title">標題</label>
                            <input type="text" id="tlF_Title" class="tl-input hero-title" placeholder="寫下此刻風景或重點..." value="${esc(isEdit ? existingRec.title : (preset?.title || ''))}" />
                        </div>
                        <div class="tl-field">
                            <label for="tlF_Location">地點 / 景點</label>
                            <div class="tl-input-row">
                                <input type="text" id="tlF_Location" class="tl-input" placeholder="輸入地點或點右側定位" value="${esc(isEdit ? existingRec.location : (preset?.location || ''))}" />
                                <button type="button" class="tl-btn" id="tlF_Geo" title="偵測目前位置" aria-label="偵測目前位置">${iconSvg('pin', 16)}</button>
                            </div>
                        </div>
                        <div class="tl-field-grid-2 stack-xs">
                            <div class="tl-field">
                                <label for="tlF_DateTime">時間</label>
                                <input type="datetime-local" id="tlF_DateTime" class="tl-input" value="${esc(isEdit ? existingRec.timestamp.slice(0, 16) : defaultDt)}" />
                            </div>
                            <div class="tl-field">
                                <label for="tlF_Category">記事分類</label>
                                <select id="tlF_Category" class="tl-select">
                                    ${LOG_CATEGORIES.map((c) => `<option value="${c}"${c === initialCategory ? ' selected' : ''}>${c}</option>`).join('')}
                                </select>
                            </div>
                        </div>
                        <div class="tl-field">
                            <label for="tlF_Trip">所屬旅程 / 主題</label>
                            <input type="text" id="tlF_Trip" class="tl-input" placeholder="例如：2027 春節北部低山" value="${esc(isEdit ? existingRec.trip : defaultTrip)}" />
                        </div>
                    </div>

                    <div class="tl-form-card">
                        <div class="tl-field-grid-2">
                            <div class="tl-field">
                                <label for="tlF_Amount">單筆花費（選填）</label>
                                <input type="number" min="0" step="1" inputmode="numeric" id="tlF_Amount" class="tl-input" placeholder="NT$" value="${isEdit && existingRec.amount !== '' ? esc(existingRec.amount) : ''}" />
                            </div>
                            <div class="tl-field">
                                <label for="tlF_CostCat">費用類別</label>
                                <select id="tlF_CostCat" class="tl-select">
                                    ${COST_CATEGORIES.map((c) => `<option value="${c}"${c === initialCostCat ? ' selected' : ''}>${c}</option>`).join('')}
                                </select>
                            </div>
                        </div>
                        <div class="tl-field">
                            <label for="tlF_Memo">旅途筆記</label>
                            <textarea id="tlF_Memo" class="tl-textarea" placeholder="記下當下的光線、氣味、餐點味道或小發現...">${esc(isEdit ? existingRec.memo : '')}</textarea>
                        </div>
                    </div>

                    <div class="tl-form-card">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
                            <span style="font-size:0.84rem;font-weight:700;color:var(--tl-ink-soft);" id="tlF_PhotoLabel">照片（0 張）</span>
                            <button type="button" class="tl-btn soft sm" id="tlF_SaveAlbum" style="display:none;">
                                ${iconSvg('download', 14)}
                                <span>存入手機相簿</span>
                            </button>
                        </div>
                        <button type="button" class="tl-photo-drop" id="tlF_PickMedia">
                            ${iconSvg('camera', 19)}
                            <span>原生相機拍照或從相簿多選</span>
                        </button>
                        <div id="tlF_PhotoGrid" class="tl-photo-grid"></div>
                    </div>

                    ${isEdit ? `
                        <button type="button" class="tl-btn danger" id="tlF_Delete" style="width:100%;padding:0.72rem;">
                            ${iconSvg('trash', 15)}
                            <span>刪除此筆記事</span>
                        </button>
                    ` : ''}
                </div>
            </div>
        `;

        const renderPhotos = () => {
            const grid = overlay.querySelector('#tlF_PhotoGrid');
            const label = overlay.querySelector('#tlF_PhotoLabel');
            const saveBtn = overlay.querySelector('#tlF_SaveAlbum');

            label.textContent = photos.length ? `照片（${photos.length} 張 · 已自動最佳化）` : '照片（尚未加入）';
            saveBtn.style.display = photos.length ? 'inline-flex' : 'none';
            saveBtn.querySelector('span').textContent = savedToPhone ? '已存相簿（可重存）' : '存入手機相簿';

            grid.innerHTML = '';
            photos.forEach((src, idx) => {
                const cell = document.createElement('div');
                cell.className = 'tl-photo-thumb';
                cell.innerHTML = `
                    <img src="${src}" alt="照片 ${idx + 1}" />
                    <button type="button" class="tl-photo-rm" title="移除這張照片" aria-label="移除這張照片">${iconSvg('x', 13)}</button>
                `;
                cell.querySelector('img').addEventListener('click', () => {
                    // 暫時以獨立大圖檢視（不關掉表單）
                    const previewBox = document.createElement('div');
                    previewBox.className = 'tl-lightbox';
                    previewBox.innerHTML = `
                        <div class="tl-lightbox-top">
                            <span style="font-size:0.86rem;color:#d6d3d1;">${idx + 1} / ${photos.length}</span>
                            <button type="button" class="tl-icon-btn" style="background:rgba(255,255,255,0.14);border-color:rgba(255,255,255,0.25);color:#fff;">${iconSvg('x', 18)}</button>
                        </div>
                        <div class="tl-lightbox-stage"><img src="${src}" alt="預覽" /></div>
                    `;
                    previewBox.querySelector('button').addEventListener('click', () => previewBox.remove());
                    previewBox.addEventListener('click', (ev) => { if (ev.target === previewBox) previewBox.remove(); });
                    document.body.appendChild(previewBox);
                });
                cell.querySelector('.tl-photo-rm').addEventListener('click', (e) => {
                    e.stopPropagation();
                    photos.splice(idx, 1);
                    renderPhotos();
                });
                grid.appendChild(cell);
            });
        };

        const fillGeo = async () => {
            const locIn = overlay.querySelector('#tlF_Location');
            locIn.placeholder = '正在取得定位...';
            const txt = await detectLocationText();
            if (txt && !locIn.value.trim()) locIn.value = txt;
            locIn.placeholder = '輸入地點或點右側定位';
        };

        overlay.querySelector('#tlFormClose').addEventListener('click', closeActiveModal);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) closeActiveModal(); });

        overlay.querySelector('#tlF_Geo').addEventListener('click', () => {
            overlay.querySelector('#tlF_Location').value = '';
            fillGeo();
        });

        overlay.querySelector('#tlF_PickMedia').addEventListener('click', async () => {
            const res = await openMediaPicker({ multiple: true, maxDim: 1600, quality: 0.82, title: '新增旅途照片' });
            if (res && res.photos && res.photos.length) {
                photos.push(...res.photos);
                savedToPhone = false;
                renderPhotos();
                showToast(`已加入 ${res.photos.length} 張照片`);
            }
        });

        overlay.querySelector('#tlF_SaveAlbum').addEventListener('click', async () => {
            if (!photos.length) return;
            const dt = (overlay.querySelector('#tlF_DateTime').value || toDateTimeLocal(new Date())).replace(/[:T-]/g, '');
            const ok = await savePhotosToDevice(
                photos.map((dataUrl, i) => ({ dataUrl, filename: `AIRA_${dt}_${i + 1}.jpg` })),
                { shareTitle: `旅途照片（${photos.length} 張）` }
            );
            if (ok) {
                savedToPhone = true;
                renderPhotos();
                if (isEdit) {
                    await markLogsSaved([existingRec.id]);
                    renderTimeline();
                }
                showToast('已匯出至手機相簿');
            }
        });

        overlay.querySelector('#tlFormSave').addEventListener('click', async () => {
            const title = overlay.querySelector('#tlF_Title').value.trim();
            const location = overlay.querySelector('#tlF_Location').value.trim();
            const trip = overlay.querySelector('#tlF_Trip').value.trim();
            const timestamp = overlay.querySelector('#tlF_DateTime').value || toDateTimeLocal(new Date());
            const amount = parseNonNegInt(overlay.querySelector('#tlF_Amount').value);
            const costCategory = overlay.querySelector('#tlF_CostCat').value;

            if (trip) localStorage.setItem('aira_last_trip', trip);

            try {
                await saveLog({
                    ...(isEdit ? existingRec : {}),
                    id: isEdit ? existingRec.id : `rec_${Date.now()}`,
                    title: title || location || '旅遊記事',
                    location,
                    timestamp,
                    date: timestamp.slice(0, 10),
                    trip,
                    category: overlay.querySelector('#tlF_Category').value,
                    amount,
                    costCategory,
                    memo: overlay.querySelector('#tlF_Memo').value.trim(),
                    photo: photos[0] || '',
                    photos: [...photos],
                    savedToPhone,
                    planId: isEdit ? (existingRec.planId || '') : (preset?.planId || ''),
                    stopId: isEdit ? (existingRec.stopId || '') : (preset?.stopId || '')
                });
                closeActiveModal();
                renderTimeline();
                await refreshStorageNote();
                showToast(isEdit ? '已更新記事' : '已儲存記事');
            } catch (err) {
                if (err && err.name === 'QuotaExceededError') {
                    closeActiveModal();
                    showToast('儲存空間已滿，請先整理舊照片');
                    setBatchMode(true);
                } else {
                    alert('儲存失敗：' + (err?.message || err));
                }
            }
        });

        const delBtn = overlay.querySelector('#tlF_Delete');
        if (delBtn) {
            delBtn.addEventListener('click', async () => {
                if (!confirm('確定要刪除此筆記事嗎？')) return;
                await deleteLog(existingRec.id);
                closeActiveModal();
                renderTimeline();
                await refreshStorageNote();
                showToast('已刪除記事');
            });
        }

        renderPhotos();
        document.body.appendChild(overlay);
        activeModalEl = overlay;

        if (!isEdit && !preset?.location) fillGeo();
    }

    // ===== 事件綁定 =====
    stageEl.querySelectorAll('.tl-scope-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
            filterMode = btn.dataset.scope;
            renderTimeline();
        });
    });

    $('tlStepPrev').addEventListener('click', () => {
        if (filterMode === 'day') {
            selectedDate.setDate(selectedDate.getDate() - 1);
            viewDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
        } else {
            viewDate.setMonth(viewDate.getMonth() - 1);
        }
        renderTimeline();
    });
    $('tlStepNext').addEventListener('click', () => {
        if (filterMode === 'day') {
            selectedDate.setDate(selectedDate.getDate() + 1);
            viewDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
        } else {
            viewDate.setMonth(viewDate.getMonth() + 1);
        }
        renderTimeline();
    });
    $('tlOpenCalBtn').addEventListener('click', openCalendarModal);

    $('tlToggleSearch').addEventListener('click', () => {
        searchOpen = !searchOpen;
        $('tlSearchBox').classList.toggle('open', searchOpen);
        if (searchOpen) $('tlSearchInput').focus();
        else if (searchQuery) {
            searchQuery = '';
            $('tlSearchInput').value = '';
            renderTimeline();
        }
    });
    $('tlSearchInput').addEventListener('input', (e) => {
        searchQuery = e.target.value;
        renderTimeline();
    });
    $('tlClearSearch').addEventListener('click', () => {
        searchQuery = '';
        $('tlSearchInput').value = '';
        searchOpen = false;
        $('tlSearchBox').classList.remove('open');
        renderTimeline();
    });

    $('tlBtnExportPhotos').addEventListener('click', openExportModal);
    $('tlBtnOrganize').addEventListener('click', () => setBatchMode(!batchMode));
    $('tlLowCleanBtn').addEventListener('click', () => setBatchMode(true));
    $('tlBatchDone').addEventListener('click', () => setBatchMode(false));
    $('tlBatchAll').addEventListener('click', () => {
        if (selectedIds.size === currentVisibleIds.length) selectedIds.clear();
        else currentVisibleIds.forEach((id) => selectedIds.add(id));
        $('tlBatchInfo').textContent = `已選 ${selectedIds.size} 筆`;
        renderTimeline();
    });
    $('tlBatchSave').addEventListener('click', async () => {
        if (!selectedIds.size) return showToast('請先勾選記事');
        const targets = getState().records.filter((r) => selectedIds.has(r.id));
        const items = [];
        targets.forEach((r) => {
            const ts = (r.timestamp || '').replace(/[:T-]/g, '');
            getRecordPhotos(r).forEach((dataUrl, i) => {
                items.push({ dataUrl, filename: `AIRA_${ts}_${items.length + 1}_${i + 1}.jpg` });
            });
        });
        if (!items.length) return showToast('勾選的記事中沒有照片');
        const ok = await savePhotosToDevice(items, { shareTitle: `旅遊照片（${items.length} 張）` });
        if (ok) {
            await markLogsSaved(targets.map((r) => r.id));
            setBatchMode(false);
            showToast(`已匯出 ${items.length} 張照片`);
        }
    });
    $('tlBatchDel').addEventListener('click', async () => {
        if (!selectedIds.size) return showToast('請先勾選要刪除的記事');
        if (!confirm(`確定要刪除已勾選的 ${selectedIds.size} 筆記事嗎？`)) return;
        await deleteLogs([...selectedIds]);
        setBatchMode(false);
        await refreshStorageNote();
        showToast('已完成清理');
    });

    $('tlFabAdd').addEventListener('click', () => openForm(null));

    const onNetChange = () => refreshStorageNote();
    window.addEventListener('online', onNetChange);
    window.addEventListener('offline', onNetChange);

    renderTimeline();
    await refreshStorageNote();

    return {
        openForm,
        cleanup: () => {
            closeActiveModal();
            window.removeEventListener('online', onNetChange);
            window.removeEventListener('offline', onNetChange);
        }
    };
}
