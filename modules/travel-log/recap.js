// modules/travel-log/recap.js - 【回顧】多日勾選、雙版面雜誌預覽、序言自動生成、AI素材複製、Canvas 高解析直式長圖匯出
import { iconSvg } from '../../core/icons.js';
import { savePhotosToDevice } from '../../core/media/media.js';

const THEMES = {
    sanpo: {
        id: 'sanpo',
        name: '日系散步誌',
        enTag: 'SANPO JOURNAL',
        desc: '溫潤紙張底色、深松綠點綴與襯線排版',
        bg: '#f6f2e9',
        cardBg: '#fdfbf7',
        ink: '#24211e',
        inkSoft: '#57524b',
        muted: '#857d72',
        accent: '#2a5c4e',
        accentSoft: '#e8f0ec',
        line: '#dfd8ca',
        serif: '"Noto Serif TC", "Songti TC", "PMingLiU", Georgia, serif',
        sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft JhengHei", sans-serif'
    },
    gallery: {
        id: 'gallery',
        name: '極簡攝影集',
        enTag: 'MINIMAL ARCHIVE',
        desc: '純白展館留白、俐落黑線與高對比影像焦點',
        bg: '#ffffff',
        cardBg: '#fafafa',
        ink: '#121212',
        inkSoft: '#404040',
        muted: '#737373',
        accent: '#18181b',
        accentSoft: '#f4f4f5',
        line: '#e4e4e7',
        serif: '"Noto Serif TC", "Songti TC", Georgia, serif',
        sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft JhengHei", sans-serif'
    }
};

function injectRecapStyles() {
    if (document.getElementById('tlRecapStyles')) return;
    const style = document.createElement('style');
    style.id = 'tlRecapStyles';
    style.textContent = `
        .tl-recap-wrap {
            display: flex;
            flex-direction: column;
            gap: 1rem;
            min-width: 0;
        }
        .tl-recap-panel {
            background: var(--tl-card);
            border: 1px solid var(--tl-line);
            border-radius: 1rem;
            padding: 1rem;
            display: flex;
            flex-direction: column;
            gap: 0.8rem;
            box-shadow: 0 2px 10px rgba(28, 25, 23, 0.03);
        }
        .tl-recap-sec-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex-wrap: wrap;
        }
        .tl-recap-sec-title {
            font-family: var(--tl-serif);
            font-size: 0.98rem;
            font-weight: 700;
            color: var(--tl-ink);
            display: inline-flex;
            align-items: center;
            gap: 0.4rem;
        }

        /* 日期勾選列表 */
        .tl-day-pick-list {
            display: grid;
            grid-template-columns: 1fr;
            gap: 0.45rem;
            max-height: 15.5rem;
            overflow-y: auto;
            padding-right: 0.15rem;
        }
        @media (min-width: 680px) {
            .tl-day-pick-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        .tl-day-pick {
            display: flex;
            align-items: flex-start;
            gap: 0.55rem;
            padding: 0.62rem 0.72rem;
            border: 1px solid var(--tl-line);
            border-radius: 0.75rem;
            background: var(--tl-paper);
            cursor: pointer;
            transition: border-color 0.14s, background 0.14s;
            min-width: 0;
        }
        .tl-day-pick.checked {
            background: var(--tl-accent-soft);
            border-color: var(--tl-accent);
        }
        .tl-day-pick input {
            width: 1.08rem;
            height: 1.08rem;
            margin-top: 0.12rem;
            accent-color: var(--tl-accent);
            flex-shrink: 0;
        }
        .tl-day-pick-body {
            flex: 1;
            min-width: 0;
        }
        .tl-day-pick-date {
            font-size: 0.78rem;
            font-weight: 700;
            color: var(--tl-accent);
            font-variant-numeric: tabular-nums;
        }
        .tl-day-pick-name {
            font-size: 0.86rem;
            font-weight: 600;
            color: var(--tl-ink);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            margin-top: 0.1rem;
        }
        .tl-day-pick-meta {
            font-size: 0.74rem;
            color: var(--tl-muted);
            margin-top: 0.12rem;
        }

        /* 氛圍切換 */
        .tl-theme-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 0.6rem;
        }
        .tl-theme-opt {
            border: 1px solid var(--tl-line);
            background: var(--tl-paper);
            border-radius: 0.8rem;
            padding: 0.72rem 0.8rem;
            text-align: left;
            font-family: inherit;
            cursor: pointer;
            display: flex;
            flex-direction: column;
            gap: 0.25rem;
            transition: border-color 0.15s, background 0.15s;
        }
        .tl-theme-opt.active {
            border-color: var(--tl-accent);
            background: var(--tl-accent-soft);
            box-shadow: 0 0 0 1px var(--tl-accent);
        }
        .tl-theme-name {
            font-family: var(--tl-serif);
            font-size: 0.92rem;
            font-weight: 700;
            color: var(--tl-ink);
        }
        .tl-theme-desc {
            font-size: 0.75rem;
            color: var(--tl-muted);
            line-height: 1.4;
        }

        /* 封面圖挑選橫列 */
        .tl-cover-strip {
            display: flex;
            gap: 0.45rem;
            overflow-x: auto;
            padding-bottom: 0.2rem;
        }
        .tl-cover-thumb {
            width: 4.2rem;
            height: 3.15rem;
            border-radius: 0.5rem;
            overflow: hidden;
            border: 2px solid transparent;
            flex-shrink: 0;
            cursor: pointer;
            padding: 0;
            background: var(--tl-paper);
        }
        .tl-cover-thumb.active {
            border-color: var(--tl-accent);
            box-shadow: 0 0 0 2px rgba(42, 92, 78, 0.2);
        }
        .tl-cover-thumb img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
        }

        /* 操作工具列 */
        .tl-recap-bar {
            display: flex;
            flex-wrap: wrap;
            gap: 0.5rem;
        }
        .tl-recap-bar .tl-btn {
            flex: 1 1 11rem;
            padding: 0.68rem 0.9rem;
        }

        /* 雜誌預覽卡片（即時反映雙版面氛圍） */
        .tl-mag {
            border-radius: 1.05rem;
            overflow: hidden;
            border: 1px solid var(--tl-line);
            box-shadow: 0 10px 30px rgba(28, 25, 23, 0.08);
            transition: background 0.2s, color 0.2s;
        }
        .tl-mag.theme-sanpo {
            background: #f6f2e9;
            color: #24211e;
            --mg-card: #fdfbf7;
            --mg-ink: #24211e;
            --mg-soft: #57524b;
            --mg-muted: #857d72;
            --mg-accent: #2a5c4e;
            --mg-accent-soft: #e8f0ec;
            --mg-line: #dfd8ca;
        }
        .tl-mag.theme-gallery {
            background: #ffffff;
            color: #121212;
            --mg-card: #fafafa;
            --mg-ink: #121212;
            --mg-soft: #404040;
            --mg-muted: #737373;
            --mg-accent: #18181b;
            --mg-accent-soft: #f4f4f5;
            --mg-line: #e4e4e7;
        }

        .tl-mag-hero {
            position: relative;
            width: 100%;
            min-height: 15.5rem;
            display: flex;
            flex-direction: column;
            justify-content: flex-end;
            overflow: hidden;
        }
        .tl-mag.theme-gallery .tl-mag-hero.has-photo {
            padding: 1.25rem 1.25rem 0;
            min-height: auto;
        }
        .tl-mag-hero-img {
            width: 100%;
            aspect-ratio: 16 / 10;
            object-fit: cover;
            display: block;
        }
        .tl-mag.theme-sanpo .tl-mag-hero.has-photo .tl-mag-hero-img {
            position: absolute;
            inset: 0;
            height: 100%;
            aspect-ratio: auto;
        }
        .tl-mag.theme-sanpo .tl-mag-hero-scrim {
            position: absolute;
            inset: 0;
            background: linear-gradient(180deg, rgba(20, 24, 22, 0.08) 0%, rgba(20, 24, 22, 0.72) 100%);
        }
        .tl-mag-hero-content {
            position: relative;
            z-index: 2;
            padding: 1.5rem 1.35rem 1.35rem;
            display: flex;
            flex-direction: column;
            gap: 0.35rem;
        }
        .tl-mag.theme-sanpo .tl-mag-hero.has-photo .tl-mag-hero-content {
            color: #ffffff;
        }
        .tl-mag.theme-gallery .tl-mag-hero-content {
            padding: 1.15rem 1.25rem 1.1rem;
            border-bottom: 1px solid var(--mg-line);
        }
        .tl-mag-hero:not(.has-photo) {
            min-height: 11.5rem;
            background: var(--mg-accent-soft);
            border-bottom: 1px solid var(--mg-line);
        }
        .tl-mag-kicker {
            font-size: 0.7rem;
            font-weight: 700;
            letter-spacing: 0.16em;
            text-transform: uppercase;
            opacity: 0.85;
        }
        .tl-mag-title {
            font-family: var(--tl-serif);
            font-size: 1.5rem;
            font-weight: 700;
            line-height: 1.32;
            letter-spacing: 0.03em;
            word-break: break-word;
        }
        .tl-mag-date {
            font-size: 0.82rem;
            opacity: 0.88;
            font-variant-numeric: tabular-nums;
            letter-spacing: 0.04em;
        }

        .tl-mag-body {
            padding: 1.25rem 1.25rem 1.5rem;
            display: flex;
            flex-direction: column;
            gap: 1.25rem;
        }
        .tl-mag-stats {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 0.5rem;
            padding: 0.85rem 0.5rem;
            border-top: 1px solid var(--mg-line);
            border-bottom: 1px solid var(--mg-line);
            text-align: center;
        }
        @media (max-width: 420px) {
            .tl-mag-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.65rem; }
        }
        .tl-mag-stat-val {
            font-family: var(--tl-serif);
            font-size: 1.05rem;
            font-weight: 700;
            color: var(--mg-ink);
            font-variant-numeric: tabular-nums;
        }
        .tl-mag-stat-lbl {
            font-size: 0.72rem;
            color: var(--mg-muted);
            margin-top: 0.15rem;
        }

        .tl-mag-preface {
            border-left: 3px solid var(--mg-accent);
            padding: 0.15rem 0 0.15rem 0.95rem;
            font-family: var(--tl-serif);
            font-size: 0.95rem;
            line-height: 1.75;
            color: var(--mg-soft);
        }

        .tl-mag-sec-label {
            font-size: 0.72rem;
            font-weight: 700;
            letter-spacing: 0.14em;
            color: var(--mg-muted);
            text-transform: uppercase;
            margin-bottom: 0.45rem;
        }
        .tl-mag-route {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 0.35rem;
            font-size: 0.84rem;
            color: var(--mg-ink);
        }
        .tl-mag-route-node {
            background: var(--mg-card);
            border: 1px solid var(--mg-line);
            border-radius: 999px;
            padding: 0.2rem 0.65rem;
            font-weight: 600;
        }
        .tl-mag-route-sep {
            color: var(--mg-muted);
            display: inline-flex;
        }

        /* 每日亮點 */
        .tl-mag-day {
            display: flex;
            flex-direction: column;
            gap: 0.7rem;
            padding-top: 1rem;
            border-top: 1px solid var(--mg-line);
        }
        .tl-mag-day-head {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 0.5rem;
            flex-wrap: wrap;
        }
        .tl-mag-day-num {
            font-size: 0.72rem;
            font-weight: 800;
            letter-spacing: 0.14em;
            color: var(--mg-accent);
        }
        .tl-mag-day-title {
            font-family: var(--tl-serif);
            font-size: 1.08rem;
            font-weight: 700;
            color: var(--mg-ink);
            line-height: 1.38;
        }
        .tl-mag-photo-pair {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 0.5rem;
        }
        .tl-mag-photo-pair.single {
            grid-template-columns: 1fr;
        }
        .tl-mag-photo-pair img {
            width: 100%;
            aspect-ratio: 4 / 3;
            object-fit: cover;
            border-radius: 0.45rem;
            display: block;
            border: 1px solid var(--mg-line);
        }
        .tl-mag-photo-pair.single img {
            aspect-ratio: 16 / 10;
        }
        .tl-mag-day-notes {
            display: flex;
            flex-direction: column;
            gap: 0.45rem;
        }
        .tl-mag-note-item {
            background: var(--mg-card);
            border: 1px solid var(--mg-line);
            border-radius: 0.65rem;
            padding: 0.65rem 0.8rem;
        }
        .tl-mag-note-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.4rem;
            font-size: 0.86rem;
            font-weight: 700;
            color: var(--mg-ink);
        }
        .tl-mag-note-time {
            font-size: 0.76rem;
            font-weight: 600;
            color: var(--mg-muted);
            font-variant-numeric: tabular-nums;
        }
        .tl-mag-note-text {
            font-size: 0.83rem;
            color: var(--mg-soft);
            line-height: 1.55;
            margin-top: 0.25rem;
        }
        .tl-mag-colophon {
            padding-top: 0.9rem;
            border-top: 1px solid var(--mg-line);
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 0.72rem;
            color: var(--mg-muted);
            letter-spacing: 0.08em;
        }
    `;
    document.head.appendChild(style);
}

// ===== Canvas 繪製輔助工具 =====
function loadImageEl(src) {
    return new Promise((resolve) => {
        if (!src) return resolve(null);
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

function wrapCanvasLines(ctx, text, maxWidth, maxLines = 99) {
    const clean = String(text || '').replace(/\r/g, '');
    if (!clean.trim()) return [];
    const paragraphs = clean.split('\n');
    const result = [];

    for (const para of paragraphs) {
        if (!para.trim()) {
            if (result.length && result.length < maxLines) result.push('');
            continue;
        }
        let line = '';
        for (const ch of para) {
            const test = line + ch;
            if (ctx.measureText(test).width > maxWidth && line) {
                result.push(line);
                line = ch;
                if (result.length >= maxLines) break;
            } else {
                line = test;
            }
        }
        if (line && result.length < maxLines) result.push(line);
        if (result.length >= maxLines) break;
    }

    if (result.length === maxLines && paragraphs.join('').length > result.join('').length) {
        const last = result[maxLines - 1];
        result[maxLines - 1] = last.length > 2 ? `${last.slice(0, -1)}…` : last;
    }
    return result;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

function drawImageCover(ctx, img, x, y, w, h, radius = 0) {
    if (!img) return;
    ctx.save();
    if (radius > 0) {
        drawRoundedRect(ctx, x, y, w, h, radius);
        ctx.clip();
    } else {
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
    }
    const imgRatio = img.width / img.height;
    const boxRatio = w / h;
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    if (imgRatio > boxRatio) {
        sw = img.height * boxRatio;
        sx = (img.width - sw) / 2;
    } else {
        sh = img.width / boxRatio;
        sy = (img.height - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    ctx.restore();
}

export async function mountRecap(stageEl, shared) {
    injectRecapStyles();

    const { getState, showToast, utils } = shared;
    const { esc, formatDayHeader, formatMoney, parseNonNegInt, getRecordPhotos, calcPlanCosts, toDateStr } = utils;

    const { records, plans } = getState();

    // 依日期彙整所有可勾選的天數（合併行程與隨手記事）
    const dayMap = new Map();
    const ensureDay = (iso) => {
        if (!dayMap.has(iso)) {
            dayMap.set(iso, { date: iso, plans: [], logs: [], photos: [] });
        }
        return dayMap.get(iso);
    };

    plans.forEach((p) => {
        if (p && p.date) ensureDay(p.date).plans.push(p);
    });
    records.forEach((r) => {
        if (!r || !r.date) return;
        const entry = ensureDay(r.date);
        entry.logs.push(r);
        getRecordPhotos(r).forEach((src) => entry.photos.push({ src, title: r.title || r.location || r.date }));
    });

    const allDays = Array.from(dayMap.values()).sort((a, b) => b.date.localeCompare(a.date));

    // 狀態：預設自動勾選最近最多 5 天，讓使用者一進來就有即時預覽
    let selectedDates = new Set(allDays.slice(0, Math.min(5, allDays.length)).map((d) => d.date));
    let themeKey = 'sanpo';
    let customTitle = '';
    let customPreface = '';
    let selectedCoverSrc = '';

    if (!allDays.length) {
        stageEl.innerHTML = `
            <div class="tl-empty">
                <div style="color:var(--tl-accent);">${iconSvg('bookOpen', 34)}</div>
                <div class="tl-empty-title">還沒有可編排的旅途記憶</div>
                <div class="tl-empty-sub">先在「足跡」記下幾張照片，或在「行程」建立一趟散步路線，就能一鍵生成雜誌風回顧與長圖。</div>
            </div>
        `;
        return { cleanup: () => { } };
    }

    stageEl.innerHTML = `
        <div class="tl-recap-wrap">
            <!-- 1. 勾選日期與版面氛圍 -->
            <section class="tl-recap-panel">
                <div class="tl-recap-sec-head">
                    <div class="tl-recap-sec-title">
                        ${iconSvg('calendar', 17)}
                        <span>步驟一：勾選要收錄的日子（<span id="tlRcCount">0</span> 天）</span>
                    </div>
                    <div style="display:flex;gap:0.35rem;">
                        <button type="button" class="tl-btn sm" id="tlRcSelectAll">全選</button>
                        <button type="button" class="tl-btn sm" id="tlRcSelectClear">清除</button>
                    </div>
                </div>
                <div id="tlRcDayList" class="tl-day-pick-list"></div>
            </section>

            <section class="tl-recap-panel">
                <div class="tl-recap-sec-head">
                    <div class="tl-recap-sec-title">
                        ${iconSvg('sparkles', 17)}
                        <span>步驟二：選擇雜誌氛圍與封面</span>
                    </div>
                </div>
                <div class="tl-theme-grid">
                    ${Object.values(THEMES).map((th) => `
                        <button type="button" class="tl-theme-opt${th.id === themeKey ? ' active' : ''}" data-rc-theme="${th.id}">
                            <div class="tl-theme-name">${esc(th.name)}</div>
                            <div class="tl-theme-desc">${esc(th.desc)}</div>
                        </button>
                    `).join('')}
                </div>
                <div class="tl-field">
                    <label for="tlRcTitleIn">自訂封面標題（留白自動生成）</label>
                    <input type="text" id="tlRcTitleIn" class="tl-input" placeholder="例如：冬末春初・北部小站散步誌" />
                </div>
                <div class="tl-field" id="tlRcCoverWrap" style="display:none;">
                    <label>精選封面照片（點擊切換）</label>
                    <div id="tlRcCoverStrip" class="tl-cover-strip"></div>
                </div>
            </section>

            <!-- 2. 匯出與 AI 潤飾操作列 -->
            <div class="tl-recap-bar">
                <button type="button" class="tl-btn primary" id="tlRcExportPng">
                    ${iconSvg('download', 16)}
                    <span>匯出高解析雜誌長圖（PNG）</span>
                </button>
                <button type="button" class="tl-btn soft" id="tlRcCopyAi">
                    ${iconSvg('copy', 16)}
                    <span>複製 AI 遊記素材</span>
                </button>
            </div>

            <!-- 3. 即時雜誌預覽 -->
            <div id="tlRcPreviewHost"></div>
        </div>
    `;

    const $ = (id) => stageEl.querySelector(`#${id}`);

    // ===== 資料彙整引擎 =====
    function buildRecapModel() {
        const picked = allDays
            .filter((d) => selectedDates.has(d.date))
            .sort((a, b) => a.date.localeCompare(b.date)); // 回顧按時間正序排列

        const allPhotos = [];
        const routeNodes = [];
        const seenNodes = new Set();
        let totalCost = 0;

        const addRouteNode = (raw) => {
            const clean = String(raw || '').replace(/^GPS\s*:?\s*/i, '').trim();
            if (!clean || clean === '旅遊記事' || clean === '未命名記事') return;
            if (!seenNodes.has(clean)) {
                seenNodes.add(clean);
                routeNodes.push(clean);
            }
        };

        const daySummaries = picked.map((day, idx) => {
            const dayLogs = [...day.logs].sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)));
            let dayCost = 0;

            day.plans.forEach((p) => {
                dayCost += calcPlanCosts(p).total;
                (p.stops || []).forEach((s) => {
                    if (s.type !== 'transport') addRouteNode(s.title);
                });
            });
            dayLogs.forEach((r) => {
                const amt = parseNonNegInt(r.amount);
                if (amt !== '') dayCost += amt;
                addRouteNode(r.location || r.title);
            });
            totalCost += dayCost;

            const dayPhotos = [];
            dayLogs.forEach((r) => {
                getRecordPhotos(r).forEach((src) => {
                    const item = { src, title: r.title || r.location || day.date };
                    dayPhotos.push(item);
                    allPhotos.push(item);
                });
            });

            const headline = day.plans[0]?.title
                || dayLogs[0]?.trip
                || dayLogs[0]?.title
                || `${day.date} 旅途筆記`;

            const entries = [];
            dayLogs.forEach((r) => {
                entries.push({
                    time: (r.timestamp || '').slice(11, 16),
                    title: r.title || r.location || '隨手記事',
                    sub: r.location && r.location !== r.title ? r.location : '',
                    text: r.memo || ''
                });
            });
            if (!entries.length && day.plans.length) {
                (day.plans[0].stops || []).slice(0, 5).forEach((s) => {
                    entries.push({
                        time: s.time || '',
                        title: s.title || '行程站點',
                        sub: s.type === 'transport' ? [s.transport, s.trainNo].filter(Boolean).join(' ') : '',
                        text: s.note || ''
                    });
                });
            }

            return {
                dayIndex: idx + 1,
                date: day.date,
                dateLabel: formatDayHeader(day.date),
                headline,
                routeInfo: day.plans[0]?.routeInfo || '',
                photos: dayPhotos,
                entries,
                dayCost
            };
        });

        // 自動標題
        let autoTitle = '旅途手帳回顧';
        if (picked.length === 1) {
            autoTitle = daySummaries[0].headline;
        } else if (picked.length > 1) {
            const firstTrip = picked[0].logs[0]?.trip || picked[0].plans[0]?.title || '';
            autoTitle = firstTrip && firstTrip.length <= 18
                ? `${firstTrip}・${picked.length} 日行記`
                : `${picked[0].date.slice(0, 7).replace('-', ' 年 ')} 月・${picked.length} 日散步誌`;
        }

        const title = customTitle.trim() || autoTitle;
        const dateRange = picked.length === 0
            ? ''
            : picked.length === 1
                ? formatDayHeader(picked[0].date)
                : `${picked[0].date.replace(/-/g, '.')} — ${picked[picked.length - 1].date.replace(/-/g, '.')}`;

        // 依資料自動組成有溫度序言
        const spotSample = routeNodes.slice(0, 3).join('、');
        let autoPreface = '';
        if (picked.length) {
            if (themeKey === 'sanpo') {
                autoPreface = `這是一段跨越 ${picked.length} 天的慢步紀錄。${spotSample ? `從${spotSample}一路走過，` : ''}把沿途的光線、步調與微小風景收進頁裡`
                    + `${allPhotos.length ? `，一共定格了 ${allPhotos.length} 張寫真` : ''}。`
                    + `${totalCost > 0 ? `整趟花費 ${formatMoney(totalCost)}，` : ''}不趕路，只把值得回味的片刻好好保存。`;
            } else {
                autoPreface = `${dateRange}，共計 ${picked.length} 日、${routeNodes.length} 處座標與 ${allPhotos.length} 幀影像紀實。`
                    + `${spotSample ? `足跡串聯${spotSample}等地，` : ''}以極簡篇幅封存這段旅程最純粹的輪廓與現場記憶。`;
            }
        }

        // 確保封面圖仍有效
        if (selectedCoverSrc && !allPhotos.some((p) => p.src === selectedCoverSrc)) {
            selectedCoverSrc = '';
        }
        const coverSrc = selectedCoverSrc || (allPhotos[0]?.src || '');

        return {
            pickedCount: picked.length,
            title,
            dateRange,
            preface: customPreface.trim() || autoPreface,
            coverSrc,
            allPhotos,
            routeNodes,
            totalCost,
            daySummaries
        };
    }

    // ===== 渲染日期勾選清單 =====
    function renderDayPicker() {
        $('tlRcCount').textContent = String(selectedDates.size);
        const listEl = $('tlRcDayList');
        listEl.innerHTML = '';

        allDays.forEach((d) => {
            const isChecked = selectedDates.has(d.date);
            const title = d.plans[0]?.title || d.logs[0]?.title || d.logs[0]?.location || '旅途記事';
            const metaParts = [];
            if (d.plans.length) metaParts.push(`${d.plans.length} 行程`);
            if (d.logs.length) metaParts.push(`${d.logs.length} 記事`);
            if (d.photos.length) metaParts.push(`${d.photos.length} 照片`);

            const label = document.createElement('label');
            label.className = `tl-day-pick${isChecked ? ' checked' : ''}`;
            label.innerHTML = `
                <input type="checkbox" ${isChecked ? 'checked' : ''} />
                <div class="tl-day-pick-body">
                    <div class="tl-day-pick-date">${esc(d.date)}</div>
                    <div class="tl-day-pick-name">${esc(title)}</div>
                    <div class="tl-day-pick-meta">${esc(metaParts.join(' · ') || '無詳細資料')}</div>
                </div>
            `;
            label.querySelector('input').addEventListener('change', (e) => {
                if (e.target.checked) selectedDates.add(d.date);
                else selectedDates.delete(d.date);
                renderDayPicker();
                renderPreview();
            });
            listEl.appendChild(label);
        });
    }

    // ===== 渲染雜誌即時預覽 =====
    function renderPreview() {
        const model = buildRecapModel();
        const theme = THEMES[themeKey] || THEMES.sanpo;
        const host = $('tlRcPreviewHost');

        // 封面挑選條
        const coverWrap = $('tlRcCoverWrap');
        const coverStrip = $('tlRcCoverStrip');
        if (model.allPhotos.length > 1) {
            coverWrap.style.display = 'flex';
            coverStrip.innerHTML = '';
            model.allPhotos.slice(0, 20).forEach((p, i) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `tl-cover-thumb${p.src === model.coverSrc ? ' active' : ''}`;
                btn.title = `設為封面 #${i + 1}`;
                btn.innerHTML = `<img src="${p.src}" alt="候選封面 ${i + 1}" />`;
                btn.addEventListener('click', () => {
                    selectedCoverSrc = p.src;
                    renderPreview();
                });
                coverStrip.appendChild(btn);
            });
        } else {
            coverWrap.style.display = 'none';
        }

        if (!model.pickedCount) {
            host.innerHTML = `
                <div class="tl-empty">
                    <div style="color:var(--tl-muted);">${iconSvg('bookOpen', 28)}</div>
                    <div class="tl-empty-title">請至少勾選一天以生成回顧</div>
                    <div class="tl-empty-sub">勾選上方 1 至多天行程與記事，即可即時預覽雜誌版面並匯出長圖。</div>
                </div>
            `;
            return;
        }

        const routeHtml = model.routeNodes.length
            ? `
                <div>
                    <div class="tl-mag-sec-label">ROUTE · 路線串聯</div>
                    <div class="tl-mag-route">
                        ${model.routeNodes.slice(0, 12).map((node, i) => `
                            ${i > 0 ? `<span class="tl-mag-route-sep">${iconSvg('chevronRight', 13)}</span>` : ''}
                            <span class="tl-mag-route-node">${esc(node)}</span>
                        `).join('')}
                        ${model.routeNodes.length > 12 ? `<span style="font-size:0.78rem;color:var(--mg-muted);">…共 ${model.routeNodes.length} 處</span>` : ''}
                    </div>
                </div>
            `
            : '';

        const daysHtml = model.daySummaries.map((d) => {
            const showPhotos = d.photos.slice(0, 2);
            const photosBlock = showPhotos.length
                ? `
                    <div class="tl-mag-photo-pair${showPhotos.length === 1 ? ' single' : ''}">
                        ${showPhotos.map((p, i) => `<img src="${p.src}" alt="${esc(p.title)} ${i + 1}" loading="lazy" />`).join('')}
                    </div>
                `
                : '';

            const notesBlock = d.entries.length
                ? `
                    <div class="tl-mag-day-notes">
                        ${d.entries.slice(0, 4).map((en) => `
                            <div class="tl-mag-note-item">
                                <div class="tl-mag-note-head">
                                    <span>${esc(en.title)}</span>
                                    ${en.time ? `<span class="tl-mag-note-time">${esc(en.time)}</span>` : ''}
                                </div>
                                ${en.sub ? `<div style="font-size:0.75rem;color:var(--mg-muted);margin-top:0.12rem;">${esc(en.sub)}</div>` : ''}
                                ${en.text ? `<div class="tl-mag-note-text">${esc(en.text)}</div>` : ''}
                            </div>
                        `).join('')}
                    </div>
                `
                : '';

            return `
                <div class="tl-mag-day">
                    <div class="tl-mag-day-head">
                        <span class="tl-mag-day-num">DAY ${String(d.dayIndex).padStart(2, '0')}</span>
                        <span style="font-size:0.78rem;color:var(--mg-muted);">${esc(d.dateLabel)}</span>
                    </div>
                    <div class="tl-mag-day-title">${esc(d.headline)}</div>
                    ${d.routeInfo ? `<div style="font-size:0.8rem;color:var(--mg-muted);">${esc(d.routeInfo)}</div>` : ''}
                    ${photosBlock}
                    ${notesBlock}
                </div>
            `;
        }).join('');

        host.innerHTML = `
            <article class="tl-mag theme-${theme.id}">
                <div class="tl-mag-hero${model.coverSrc ? ' has-photo' : ''}">
                    ${model.coverSrc ? `<img class="tl-mag-hero-img" src="${model.coverSrc}" alt="封面圖" />` : ''}
                    ${model.coverSrc && theme.id === 'sanpo' ? '<div class="tl-mag-hero-scrim"></div>' : ''}
                    <div class="tl-mag-hero-content">
                        <div class="tl-mag-kicker">AIRA TRAVEL JOURNAL · ${esc(theme.enTag)}</div>
                        <div class="tl-mag-title">${esc(model.title)}</div>
                        <div class="tl-mag-date">${esc(model.dateRange)}</div>
                    </div>
                </div>

                <div class="tl-mag-body">
                    <div class="tl-mag-stats">
                        <div>
                            <div class="tl-mag-stat-val">${model.pickedCount} 天</div>
                            <div class="tl-mag-stat-lbl">旅程天數</div>
                        </div>
                        <div>
                            <div class="tl-mag-stat-val">${model.routeNodes.length} 處</div>
                            <div class="tl-mag-stat-lbl">造訪座標</div>
                        </div>
                        <div>
                            <div class="tl-mag-stat-val">${model.allPhotos.length} 張</div>
                            <div class="tl-mag-stat-lbl">精選寫真</div>
                        </div>
                        <div>
                            <div class="tl-mag-stat-val">${model.totalCost > 0 ? `$${model.totalCost.toLocaleString()}` : '—'}</div>
                            <div class="tl-mag-stat-lbl">累計花費</div>
                        </div>
                    </div>

                    <div class="tl-mag-preface">${esc(model.preface)}</div>

                    ${routeHtml}
                    ${daysHtml}

                    <div class="tl-mag-colophon">
                        <span>AIRA TRAVEL JOURNAL</span>
                        <span>${esc(theme.name)} · ${toDateStr(new Date())}</span>
                    </div>
                </div>
            </article>
        `;
    }

    // ===== 複製 AI 遊記素材 =====
    async function copyAiMaterial() {
        const model = buildRecapModel();
        if (!model.pickedCount) return showToast('請先勾選至少一天再複製素材');

        const theme = THEMES[themeKey] || THEMES.sanpo;
        const lines = [
            `請依據以下真實旅行資料，以「${theme.name}」的細膩筆調，幫我潤飾成一篇適合發布於部落格／IG／LINE 的圖文遊記（保留真實時間、地點與感受，不要虛構未出現的細節）：`,
            '',
            `【標題】${model.title}`,
            `【日期】${model.dateRange}（共 ${model.pickedCount} 天）`,
            `【關鍵數據】造訪 ${model.routeNodes.length} 處 · 照片 ${model.allPhotos.length} 張 · 總花費 ${formatMoney(model.totalCost)}`,
            model.routeNodes.length ? `【路線串聯】${model.routeNodes.join(' → ')}` : '',
            '',
            '【每日紀實】'
        ].filter((v) => v !== null);

        model.daySummaries.forEach((d) => {
            lines.push(`\nDay ${d.dayIndex}（${d.dateLabel}）｜${d.headline}`);
            if (d.routeInfo) lines.push(`路線資訊：${d.routeInfo}`);
            d.entries.forEach((en) => {
                const head = [en.time, en.title, en.sub ? `(${en.sub})` : ''].filter(Boolean).join(' ');
                lines.push(`- ${head}${en.text ? `：${en.text}` : ''}`);
            });
        });

        const payload = lines.join('\n');
        try {
            await navigator.clipboard.writeText(payload);
            showToast('已複製 AI 遊記素材與提示詞');
        } catch {
            prompt('請複製以下 AI 遊記素材：', payload);
        }
    }

    // ===== Canvas 繪製高解析直式雜誌長圖（PNG）=====
    async function exportMagazinePng() {
        const model = buildRecapModel();
        if (!model.pickedCount) return showToast('請先勾選至少一天再匯出長圖');

        const btn = $('tlRcExportPng');
        const originalHtml = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = `${iconSvg('sparkles', 16)}<span>正在繪製高解析長圖...</span>`;

        try {
            const theme = THEMES[themeKey] || THEMES.sanpo;
            const W = 1080;
            const PAD = 68;
            const INNER = W - PAD * 2;
            const MAX_CANVAS_H = 12800; // 安全控制在 iOS Safari 記憶體上限內

            // 預先載入封面與每日精選圖片（每日最多 2 張）
            const coverImg = await loadImageEl(model.coverSrc);
            const dayAssets = [];
            for (const d of model.daySummaries) {
                const imgs = [];
                for (const p of d.photos.slice(0, 2)) {
                    const loaded = await loadImageEl(p.src);
                    if (loaded) imgs.push(loaded);
                }
                dayAssets.push({ day: d, imgs });
            }

            // 測量專用臨時 Canvas
            const mCanvas = document.createElement('canvas');
            const mCtx = mCanvas.getContext('2d');

            // 計算各區塊精確高度
            const coverHeight = coverImg
                ? (theme.id === 'sanpo' ? 760 : 760)
                : 400;

            mCtx.font = `700 52px ${theme.serif}`;
            const titleLines = wrapCanvasLines(mCtx, model.title, INNER - (theme.id === 'sanpo' && coverImg ? 16 : 0), 3);

            mCtx.font = `400 28px ${theme.serif}`;
            const prefaceLines = wrapCanvasLines(mCtx, model.preface, INNER - 34, 8);

            const routeText = model.routeNodes.slice(0, 12).join('  →  ')
                + (model.routeNodes.length > 12 ? `  …共 ${model.routeNodes.length} 處` : '');
            mCtx.font = `600 24px ${theme.sans}`;
            const routeLines = routeText ? wrapCanvasLines(mCtx, routeText, INNER, 4) : [];

            let totalH = 0;
            if (theme.id === 'gallery' && coverImg) {
                totalH += PAD + 620 + 44 + 34 + titleLines.length * 68 + 44 + 48;
            } else {
                totalH += coverHeight;
            }

            // 數據列 + 序言 + 路線
            totalH += 56 + 136 + 54;
            totalH += Math.max(80, prefaceLines.length * 46) + 56;
            if (routeLines.length) {
                totalH += 36 + routeLines.length * 38 + 54;
            }

            // 每日區塊測量（超出安全高度上限時停止追加並加上總結提示）
            const measuredDays = [];
            let omittedDays = 0;
            for (const asset of dayAssets) {
                const { day, imgs } = asset;
                let blockH = 52; // 上分隔線 + DAY 標籤列

                mCtx.font = `700 34px ${theme.serif}`;
                const dTitleLines = wrapCanvasLines(mCtx, day.headline, INNER, 2);
                blockH += dTitleLines.length * 48 + 18;

                if (day.routeInfo) blockH += 34;

                let photoBlockH = 0;
                if (imgs.length === 1) photoBlockH = 540;
                else if (imgs.length >= 2) photoBlockH = 360;
                if (photoBlockH) blockH += photoBlockH + 28;

                const entryLayouts = [];
                for (const en of day.entries.slice(0, 4)) {
                    mCtx.font = `700 25px ${theme.sans}`;
                    const headStr = [en.time, en.title].filter(Boolean).join('  ');
                    const hLines = wrapCanvasLines(mCtx, headStr, INNER - 48, 2);
                    mCtx.font = `400 23px ${theme.sans}`;
                    const bodyStr = [en.sub, en.text].filter(Boolean).join(' · ');
                    const bLines = bodyStr ? wrapCanvasLines(mCtx, bodyStr, INNER - 48, 4) : [];
                    const cardH = 38 + hLines.length * 34 + (bLines.length ? 10 + bLines.length * 34 : 0) + 18;
                    entryLayouts.push({ hLines, bLines, cardH });
                    blockH += cardH + 16;
                }
                blockH += 36;

                if (totalH + blockH + 170 > MAX_CANVAS_H) {
                    omittedDays++;
                    continue;
                }
                totalH += blockH;
                measuredDays.push({ day, imgs, dTitleLines, photoBlockH, entryLayouts, blockH });
            }

            if (omittedDays > 0) totalH += 72;
            totalH += 130; // 頁尾落款

            // ===== 正式繪製 =====
            const canvas = document.createElement('canvas');
            canvas.width = W;
            canvas.height = Math.ceil(totalH);
            const ctx = canvas.getContext('2d');

            // 滿版底色
            ctx.fillStyle = theme.bg;
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            let y = 0;

            // 1. 封面區塊
            if (theme.id === 'gallery' && coverImg) {
                drawImageCover(ctx, coverImg, PAD, PAD, INNER, 620, 12);
                y = PAD + 620 + 44;

                ctx.fillStyle = theme.muted;
                ctx.font = `700 20px ${theme.sans}`;
                ctx.fillText(`AIRA TRAVEL JOURNAL  ·  ${theme.enTag}`, PAD, y);
                y += 42;

                ctx.fillStyle = theme.ink;
                ctx.font = `700 52px ${theme.serif}`;
                titleLines.forEach((ln) => {
                    ctx.fillText(ln, PAD, y);
                    y += 68;
                });

                ctx.fillStyle = theme.muted;
                ctx.font = `600 24px ${theme.sans}`;
                ctx.fillText(model.dateRange, PAD, y + 8);
                y += 46;

                ctx.strokeStyle = theme.line;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(PAD, y);
                ctx.lineTo(W - PAD, y);
                ctx.stroke();
            } else if (coverImg) {
                drawImageCover(ctx, coverImg, 0, 0, W, coverHeight, 0);
                const grad = ctx.createLinearGradient(0, coverHeight * 0.25, 0, coverHeight);
                grad.addColorStop(0, 'rgba(18, 22, 20, 0.05)');
                grad.addColorStop(1, 'rgba(18, 22, 20, 0.80)');
                ctx.fillStyle = grad;
                ctx.fillRect(0, 0, W, coverHeight);

                const textBlockH = 38 + titleLines.length * 68 + 42;
                let ty = coverHeight - 54 - textBlockH + 26;

                ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
                ctx.font = `700 20px ${theme.sans}`;
                ctx.fillText(`AIRA TRAVEL JOURNAL  ·  ${theme.enTag}`, PAD, ty);
                ty += 48;

                ctx.fillStyle = '#ffffff';
                ctx.font = `700 52px ${theme.serif}`;
                titleLines.forEach((ln) => {
                    ctx.fillText(ln, PAD, ty);
                    ty += 68;
                });

                ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
                ctx.font = `600 24px ${theme.sans}`;
                ctx.fillText(model.dateRange, PAD, ty + 6);
                y = coverHeight;
            } else {
                // 無圖片時的純排版雜誌封面
                ctx.fillStyle = theme.accentSoft;
                ctx.fillRect(0, 0, W, coverHeight);
                let ty = 110;
                ctx.fillStyle = theme.accent;
                ctx.font = `700 20px ${theme.sans}`;
                ctx.fillText(`AIRA TRAVEL JOURNAL  ·  ${theme.enTag}`, PAD, ty);
                ty += 56;

                ctx.fillStyle = theme.ink;
                ctx.font = `700 52px ${theme.serif}`;
                titleLines.forEach((ln) => {
                    ctx.fillText(ln, PAD, ty);
                    ty += 68;
                });

                ctx.fillStyle = theme.muted;
                ctx.font = `600 24px ${theme.sans}`;
                ctx.fillText(model.dateRange, PAD, ty + 14);
                y = coverHeight;
            }

            // 2. 關鍵數據列
            y += 56;
            ctx.strokeStyle = theme.line;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(PAD, y);
            ctx.lineTo(W - PAD, y);
            ctx.moveTo(PAD, y + 136);
            ctx.lineTo(W - PAD, y + 136);
            ctx.stroke();

            const statItems = [
                { val: `${model.pickedCount} 天`, lbl: '旅程天數' },
                { val: `${model.routeNodes.length} 處`, lbl: '造訪座標' },
                { val: `${model.allPhotos.length} 張`, lbl: '精選寫真' },
                { val: model.totalCost > 0 ? `$${model.totalCost.toLocaleString()}` : '—', lbl: '累計花費' }
            ];
            const colW = INNER / 4;
            ctx.textAlign = 'center';
            statItems.forEach((st, i) => {
                const cx = PAD + colW * i + colW / 2;
                ctx.fillStyle = theme.ink;
                ctx.font = `700 34px ${theme.serif}`;
                ctx.fillText(st.val, cx, y + 62);
                ctx.fillStyle = theme.muted;
                ctx.font = `600 20px ${theme.sans}`;
                ctx.fillText(st.lbl, cx, y + 104);
            });
            ctx.textAlign = 'left';
            y += 136 + 54;

            // 3. 有溫度序言
            const prefH = Math.max(60, prefaceLines.length * 46);
            ctx.fillStyle = theme.accent;
            ctx.fillRect(PAD, y - 24, 6, prefH);
            ctx.fillStyle = theme.inkSoft;
            ctx.font = `400 28px ${theme.serif}`;
            prefaceLines.forEach((ln, i) => {
                ctx.fillText(ln, PAD + 32, y + i * 46 + 8);
            });
            y += prefH + 56;

            // 4. 路線串聯
            if (routeLines.length) {
                ctx.fillStyle = theme.muted;
                ctx.font = `700 20px ${theme.sans}`;
                ctx.fillText('ROUTE  ·  路線串聯', PAD, y);
                y += 38;
                ctx.fillStyle = theme.ink;
                ctx.font = `600 24px ${theme.sans}`;
                routeLines.forEach((ln) => {
                    ctx.fillText(ln, PAD, y);
                    y += 38;
                });
                y += 36;
            }

            // 5. 每日亮點寫真
            measuredDays.forEach(({ day, imgs, dTitleLines, photoBlockH, entryLayouts }) => {
                ctx.strokeStyle = theme.line;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(PAD, y);
                ctx.lineTo(W - PAD, y);
                ctx.stroke();
                y += 44;

                ctx.fillStyle = theme.accent;
                ctx.font = `800 22px ${theme.sans}`;
                ctx.fillText(`DAY ${String(day.dayIndex).padStart(2, '0')}`, PAD, y);

                ctx.fillStyle = theme.muted;
                ctx.font = `600 22px ${theme.sans}`;
                ctx.textAlign = 'right';
                ctx.fillText(day.dateLabel, W - PAD, y);
                ctx.textAlign = 'left';
                y += 46;

                ctx.fillStyle = theme.ink;
                ctx.font = `700 34px ${theme.serif}`;
                dTitleLines.forEach((ln) => {
                    ctx.fillText(ln, PAD, y);
                    y += 48;
                });

                if (day.routeInfo) {
                    ctx.fillStyle = theme.muted;
                    ctx.font = `500 22px ${theme.sans}`;
                    ctx.fillText(day.routeInfo, PAD, y);
                    y += 34;
                } else {
                    y += 8;
                }

                if (imgs.length === 1) {
                    drawImageCover(ctx, imgs[0], PAD, y, INNER, photoBlockH, 14);
                    y += photoBlockH + 28;
                } else if (imgs.length >= 2) {
                    const gap = 18;
                    const halfW = (INNER - gap) / 2;
                    drawImageCover(ctx, imgs[0], PAD, y, halfW, photoBlockH, 12);
                    drawImageCover(ctx, imgs[1], PAD + halfW + gap, y, halfW, photoBlockH, 12);
                    y += photoBlockH + 28;
                }

                entryLayouts.forEach(({ hLines, bLines, cardH }) => {
                    drawRoundedRect(ctx, PAD, y, INNER, cardH, 14);
                    ctx.fillStyle = theme.cardBg;
                    ctx.fill();
                    ctx.strokeStyle = theme.line;
                    ctx.lineWidth = 1.5;
                    ctx.stroke();

                    let ey = y + 36;
                    ctx.fillStyle = theme.ink;
                    ctx.font = `700 25px ${theme.sans}`;
                    hLines.forEach((ln) => {
                        ctx.fillText(ln, PAD + 24, ey);
                        ey += 34;
                    });
                    if (bLines.length) {
                        ey += 6;
                        ctx.fillStyle = theme.inkSoft;
                        ctx.font = `400 23px ${theme.sans}`;
                        bLines.forEach((ln) => {
                            ctx.fillText(ln, PAD + 24, ey);
                            ey += 34;
                        });
                    }
                    y += cardH + 16;
                });

                y += 28;
            });

            if (omittedDays > 0) {
                ctx.fillStyle = theme.muted;
                ctx.font = `600 22px ${theme.sans}`;
                ctx.textAlign = 'center';
                ctx.fillText(`— 另有 ${omittedDays} 日完整圖文收錄於 AIRA 旅遊手帳 —`, W / 2, y + 26);
                ctx.textAlign = 'left';
                y += 68;
            }

            // 6. 頁尾落款
            ctx.strokeStyle = theme.line;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(PAD, y + 16);
            ctx.lineTo(W - PAD, y + 16);
            ctx.stroke();

            ctx.fillStyle = theme.muted;
            ctx.font = `700 20px ${theme.sans}`;
            ctx.fillText('AIRA TRAVEL JOURNAL', PAD, y + 66);
            ctx.textAlign = 'right';
            ctx.fillText(`${theme.name}  ·  ${toDateStr(new Date())}`, W - PAD, y + 66);
            ctx.textAlign = 'left';

            const dataUrl = canvas.toDataURL('image/png');
            const ok = await savePhotosToDevice(
                [{ dataUrl, filename: `AIRA_旅程回顧_${toDateStr(new Date())}.png` }],
                { shareTitle: model.title }
            );
            if (ok) showToast('已匯出高解析雜誌長圖（PNG）');
        } catch (err) {
            console.error('Export recap PNG failed:', err);
            alert('長圖匯出失敗：' + (err?.message || err));
        } finally {
            btn.disabled = false;
            btn.innerHTML = originalHtml;
        }
    }

    // ===== 事件綁定 =====
    $('tlRcSelectAll').addEventListener('click', () => {
        selectedDates = new Set(allDays.map((d) => d.date));
        renderDayPicker();
        renderPreview();
    });
    $('tlRcSelectClear').addEventListener('click', () => {
        selectedDates.clear();
        renderDayPicker();
        renderPreview();
    });

    stageEl.querySelectorAll('[data-rc-theme]').forEach((btn) => {
        btn.addEventListener('click', () => {
            themeKey = btn.dataset.rcTheme;
            stageEl.querySelectorAll('[data-rc-theme]').forEach((b) => {
                b.classList.toggle('active', b === btn);
            });
            renderPreview();
        });
    });

    $('tlRcTitleIn').addEventListener('input', (e) => {
        customTitle = e.target.value;
        renderPreview();
    });

    $('tlRcExportPng').addEventListener('click', exportMagazinePng);
    $('tlRcCopyAi').addEventListener('click', copyAiMaterial);

    renderDayPicker();
    renderPreview();

    return {
        cleanup: () => { }
    };
}
