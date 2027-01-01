// modules/travel-log/index.js - 商業精品手帳風旅遊模組入口（三分頁外殼 + 舊資料無損正規化 + 共用樣式）
import { iconSvg } from '../../core/icons.js';
import { getModuleName } from '../../core/settings/settings.js';
import {
    getRecordsByModule,
    saveRecord,
    deleteRecord,
    deleteMultipleRecords,
    markRecordsSavedToPhone,
    getStorageStatus
} from '../../core/storage.js';
import { mountTimeline } from './timeline.js';

const MODULE_ID = 'travel-log';
const PLAN_MODULE_ID = 'travel-plan';
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

const STOP_TYPES = [
    { value: 'transport', label: '交通', icon: 'train', defaultCostCat: '交通', defaultLogCat: '交通' },
    { value: 'spot', label: '景點', icon: 'mountain', defaultCostCat: '門票', defaultLogCat: '景點' },
    { value: 'food', label: '美食', icon: 'utensils', defaultCostCat: '餐飲', defaultLogCat: '美食' },
    { value: 'stay', label: '住宿', icon: 'bed', defaultCostCat: '其他', defaultLogCat: '住宿' },
    { value: 'free', label: '自由活動', icon: 'compass', defaultCostCat: '其他', defaultLogCat: '散步' }
];

const COST_CATEGORIES = ['交通', '餐飲', '門票', '其他'];

const pad = (n) => String(n).padStart(2, '0');

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function toDateStr(d = new Date()) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toDateTimeLocal(d = new Date()) {
    return `${toDateStr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDayHeader(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return isoDate || '';
    const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
    const wk = WEEKDAYS[new Date(y, m - 1, d).getDay()];
    return `${y} 年 ${m} 月 ${d} 日 · 週${wk}`;
}

function formatMoney(n) {
    const val = Math.round(Number(n) || 0);
    return `NT$ ${val.toLocaleString()}`;
}

function parseNonNegInt(val) {
    if (val === null || val === undefined) return '';
    if (typeof val === 'string' && val.trim() === '') return '';
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : '';
}

function getRecordPhotos(rec) {
    if (!rec) return [];
    if (Array.isArray(rec.photos) && rec.photos.length) return rec.photos.filter(Boolean);
    if (rec.photo) return [rec.photo];
    if (rec.image) return [rec.image];
    return [];
}

function getStopMeta(type) {
    return STOP_TYPES.find((t) => t.value === type) || STOP_TYPES[1];
}

// 向下相容舊版 6 種站點類型 -> 新版 5 種站點類型
function mapLegacyStopType(rawType) {
    if (rawType === 'transport' || rawType === 'return') return 'transport';
    if (rawType === 'food') return 'food';
    if (rawType === 'stay') return 'stay';
    if (rawType === 'free') return 'free';
    return 'spot';
}

function defaultCostCategoryForLog(cat) {
    if (cat === '交通') return '交通';
    if (cat === '美食') return '餐飲';
    if (cat === '景點') return '門票';
    return '其他';
}

// 讀取時無損正規化（保留 ...raw 所有未知舊欄位）
function normalizeLog(raw) {
    if (!raw) return null;
    const photos = getRecordPhotos(raw);
    const ts = String(raw.timestamp || (raw.date ? `${raw.date}T09:00` : toDateTimeLocal(new Date())));
    const date = ts.slice(0, 10);
    const amount = parseNonNegInt(raw.amount ?? raw.cost ?? raw.expense?.amount);
    const category = raw.category || '景點';
    const costCategory = COST_CATEGORIES.includes(raw.costCategory)
        ? raw.costCategory
        : (COST_CATEGORIES.includes(raw.expense?.category) ? raw.expense.category : defaultCostCategoryForLog(category));

    return {
        ...raw,
        id: raw.id || `rec_${Date.now()}`,
        title: String(raw.title || '').trim(),
        location: String(raw.location || raw.place || '').trim(),
        timestamp: ts,
        date,
        trip: String(raw.trip || '').trim(),
        category,
        memo: String(raw.memo ?? raw.content ?? raw.note ?? ''),
        photos,
        photo: photos[0] || '',
        amount,
        costCategory,
        savedToPhone: Boolean(raw.savedToPhone),
        planId: raw.planId || '',
        stopId: raw.stopId || ''
    };
}

function normalizeStop(rawStop, idx = 0) {
    const type = mapLegacyStopType(rawStop?.type);
    const meta = getStopMeta(type);
    const legacyFare = parseNonNegInt(rawStop?.fare);
    const est = parseNonNegInt(rawStop?.estimatedCost);
    const act = parseNonNegInt(rawStop?.actualCost);
    const costCategory = COST_CATEGORIES.includes(rawStop?.costCategory)
        ? rawStop.costCategory
        : meta.defaultCostCat;

    return {
        ...rawStop,
        id: rawStop?.id || `st_${Date.now()}_${idx}`,
        time: String(rawStop?.time || ''),
        type,
        title: String(rawStop?.title || ''),
        transport: String(rawStop?.transport || ''),
        trainNo: String(rawStop?.trainNo || ''),
        estimatedCost: est !== '' ? est : legacyFare,
        actualCost: act,
        costCategory,
        note: String(rawStop?.note || ''),
        remindBefore: Number(rawStop?.remindBefore || 0),
        done: Boolean(rawStop?.done)
    };
}

function normalizePlan(raw) {
    if (!raw) return null;
    let travelers = parseNonNegInt(raw.travelers);
    if (!travelers || travelers < 1) {
        if (raw.party && typeof raw.party === 'object') {
            const pSum = (Number(raw.party.tpassCount) || 0)
                + (Number(raw.party.adultCount) || 0)
                + (Number(raw.party.halfCount) || 0);
            travelers = pSum >= 1 ? pSum : 1;
        } else {
            travelers = 1;
        }
    }

    let checklist = null;
    if (raw.checklist && typeof raw.checklist === 'object') {
        checklist = {
            enabled: Boolean(raw.checklist.enabled),
            packName: String(raw.checklist.packName || ''),
            items: Array.isArray(raw.checklist.items) ? raw.checklist.items : []
        };
    }

    return {
        ...raw,
        id: raw.id || `plan_${raw.date || toDateStr()}_${Date.now()}`,
        date: String(raw.date || toDateStr()),
        title: String(raw.title || '未命名行程'),
        routeInfo: String(raw.routeInfo || ''),
        notes: String(raw.notes || ''),
        travelers,
        checklist,
        stops: Array.isArray(raw.stops) ? raw.stops.map((s, i) => normalizeStop(s, i)) : []
    };
}

function calcPlanCosts(plan) {
    const travelers = Math.max(1, Number(plan?.travelers) || 1);
    const byCategory = { '交通': 0, '餐飲': 0, '門票': 0, '其他': 0 };
    let total = 0;
    let estimatedTotal = 0;
    let actualTotal = 0;
    let hasAny = false;

    (plan?.stops || []).forEach((s) => {
        const act = parseNonNegInt(s.actualCost);
        const est = parseNonNegInt(s.estimatedCost);
        const eff = act !== '' ? act : est;
        if (est !== '') estimatedTotal += est;
        if (act !== '') actualTotal += act;
        if (eff !== '') {
            hasAny = true;
            total += eff;
            const cat = COST_CATEGORIES.includes(s.costCategory) ? s.costCategory : '其他';
            byCategory[cat] += eff;
        }
    });

    return {
        total,
        estimatedTotal,
        actualTotal,
        travelers,
        perPerson: Math.round(total / travelers),
        byCategory,
        hasAny
    };
}

function injectTravelStyles() {
    if (document.getElementById('tlBoutiqueStyles')) return;
    const style = document.createElement('style');
    style.id = 'tlBoutiqueStyles';
    style.textContent = `
:root {
            --tl-paper: #f7f6f2;
            --tl-card: #ffffff;
            --tl-ink: #1c1917;
            --tl-ink-soft: #57534e;
            --tl-muted: #78716c;
            --tl-line: #e7e4dc;
            --tl-line-soft: #f0ede6;
            --tl-accent: #2a5c4e;
            --tl-accent-hover: #214a3e;
            --tl-accent-soft: #edf4f1;
            --tl-amber: #9a6b2f;
            --tl-amber-soft: #faf3e6;
            --tl-danger: #b91c1c;
            --tl-danger-soft: #fef2f2;
            --tl-serif: "Noto Serif TC", "Songti TC", "PMingLiU", Georgia, serif;
        }
        .tl-root {
            width: 100%;
            max-width: 100%;
            min-height: 100dvh;
            background: var(--tl-paper);
            color: var(--tl-ink);
            overflow-x: clip;
            display: flex;
            flex-direction: column;
            box-sizing: border-box;
        }
        .tl-root *, .tl-root *::before, .tl-root *::after,
        .tl-overlay *, .tl-overlay *::before, .tl-overlay *::after,
        .tl-modal-mask *, .tl-modal-mask *::before, .tl-modal-mask *::after,
        .tl-lightbox *, .tl-lightbox *::before, .tl-lightbox *::after {
            box-sizing: border-box;
        }

        /* 頂部標題與三分頁切換 */
        .tl-header {
            position: sticky;
            top: 0;
            z-index: 30;
            background: rgba(255, 255, 255, 0.94);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            border-bottom: 1px solid var(--tl-line);
            padding: calc(0.65rem + env(safe-area-inset-top)) 1rem 0.7rem;
        }
        .tl-header-inner {
            max-width: 920px;
            margin: 0 auto;
            display: flex;
            flex-direction: column;
            gap: 0.65rem;
        }
        .tl-header-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            min-width: 0;
        }
        .tl-header-left {
            display: flex;
            align-items: center;
            gap: 0.55rem;
            min-width: 0;
        }
        .tl-icon-btn {
            width: 2.2rem;
            height: 2.2rem;
            border-radius: 999px;
            border: 1px solid var(--tl-line);
            background: var(--tl-card);
            color: var(--tl-ink);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            padding: 0;
            transition: background 0.14s, border-color 0.14s;
        }
        .tl-icon-btn:hover { background: var(--tl-paper); border-color: #d6d2c7; }
        .tl-brand-title {
            font-family: var(--tl-serif);
            font-size: 1.18rem;
            font-weight: 700;
            letter-spacing: 0.04em;
            color: var(--tl-ink);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .tl-header-actions {
            display: flex;
            align-items: center;
            gap: 0.45rem;
            flex-shrink: 0;
        }
        .tl-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 0.35rem;
            border: 1px solid var(--tl-line);
            background: var(--tl-card);
            color: var(--tl-ink);
            border-radius: 0.65rem;
            padding: 0.48rem 0.8rem;
            font-size: 0.85rem;
            font-weight: 600;
            font-family: inherit;
            cursor: pointer;
            white-space: nowrap;
            transition: background 0.14s, border-color 0.14s, color 0.14s;
        }
        .tl-btn:hover { background: var(--tl-paper); }
        .tl-btn.primary {
            background: var(--tl-accent);
            border-color: var(--tl-accent);
            color: #ffffff;
        }
        .tl-btn.primary:hover { background: var(--tl-accent-hover); }
        .tl-btn.soft {
            background: var(--tl-accent-soft);
            border-color: #cde0d8;
            color: var(--tl-accent);
        }
        .tl-btn.danger {
            background: var(--tl-danger-soft);
            border-color: #fecaca;
            color: var(--tl-danger);
        }
        .tl-btn.sm {
            padding: 0.36rem 0.62rem;
            font-size: 0.8rem;
            border-radius: 0.55rem;
        }

        /* 三分頁分段頁籤 */
        .tl-tabs {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 0.25rem;
            background: var(--tl-paper);
            border: 1px solid var(--tl-line);
            border-radius: 0.75rem;
            padding: 0.22rem;
        }
        .tl-tab {
            border: none;
            background: transparent;
            color: var(--tl-muted);
            padding: 0.48rem 0.4rem;
            border-radius: 0.56rem;
            font-size: 0.88rem;
            font-weight: 600;
            font-family: inherit;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 0.35rem;
            cursor: pointer;
            transition: background 0.16s, color 0.16s, box-shadow 0.16s;
            white-space: nowrap;
        }
        .tl-tab.active {
            background: var(--tl-card);
            color: var(--tl-accent);
            font-weight: 700;
            box-shadow: 0 1px 4px rgba(28, 25, 23, 0.08);
        }

        /* 主容器 */
        .tl-main {
            flex: 1;
            width: 100%;
            max-width: 920px;
            margin: 0 auto;
            padding: 1rem 1rem calc(5.5rem + env(safe-area-inset-bottom));
            display: flex;
            flex-direction: column;
            gap: 1rem;
            min-width: 0;
        }
        @media (min-width: 768px) {
            .tl-header { padding: 0.85rem 2rem 0.8rem; }
            .tl-main { padding: 1.35rem 2rem 3rem; gap: 1.2rem; }
            .tl-mobile-only { display: none !important; }
        }

        /* 精煉摘要卡 */
        .tl-summary-card {
            background: var(--tl-card);
            border: 1px solid var(--tl-line);
            border-radius: 1rem;
            padding: 1.05rem 1.1rem;
            box-shadow: 0 2px 10px rgba(28, 25, 23, 0.035);
            display: flex;
            flex-direction: column;
            gap: 0.9rem;
        }
        .tl-summary-top {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 0.5rem;
            flex-wrap: wrap;
        }
        .tl-summary-heading {
            font-family: var(--tl-serif);
            font-size: 1.05rem;
            font-weight: 700;
            color: var(--tl-ink);
        }
        .tl-summary-period {
            font-size: 0.8rem;
            color: var(--tl-muted);
            font-variant-numeric: tabular-nums;
        }
        .tl-kpi-row {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 0.65rem;
        }
        .tl-kpi-box {
            background: var(--tl-paper);
            border: 1px solid var(--tl-line-soft);
            border-radius: 0.75rem;
            padding: 0.68rem 0.72rem;
            min-width: 0;
        }
        .tl-kpi-label {
            font-size: 0.74rem;
            color: var(--tl-muted);
            margin-bottom: 0.22rem;
            white-space: nowrap;
        }
        .tl-kpi-val {
            font-size: 1.08rem;
            font-weight: 800;
            color: var(--tl-ink);
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .tl-kpi-val.accent { color: var(--tl-accent); }
        .tl-kpi-val.amber { color: var(--tl-amber); }
        .tl-summary-foot {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex-wrap: wrap;
            padding-top: 0.75rem;
            border-top: 1px solid var(--tl-line-soft);
        }
        .tl-storage-note {
            font-size: 0.76rem;
            color: var(--tl-muted);
            display: inline-flex;
            align-items: center;
            gap: 0.35rem;
        }
        .tl-summary-btns {
            display: flex;
            align-items: center;
            gap: 0.45rem;
        }

        /* 篩選與搜尋列 */
        .tl-filter-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex-wrap: wrap;
        }
        .tl-scope-pills {
            display: inline-flex;
            background: var(--tl-card);
            border: 1px solid var(--tl-line);
            border-radius: 999px;
            padding: 0.18rem;
        }
        .tl-scope-pill {
            border: none;
            background: transparent;
            color: var(--tl-muted);
            padding: 0.32rem 0.78rem;
            border-radius: 999px;
            font-size: 0.82rem;
            font-weight: 600;
            font-family: inherit;
            cursor: pointer;
        }
        .tl-scope-pill.active {
            background: var(--tl-accent);
            color: #ffffff;
        }
        .tl-date-stepper {
            display: inline-flex;
            align-items: center;
            gap: 0.25rem;
            background: var(--tl-card);
            border: 1px solid var(--tl-line);
            border-radius: 999px;
            padding: 0.16rem 0.25rem;
        }
        .tl-step-btn {
            border: none;
            background: transparent;
            color: var(--tl-ink-soft);
            width: 1.85rem;
            height: 1.85rem;
            border-radius: 999px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
        }
        .tl-step-btn:hover { background: var(--tl-paper); }
        .tl-step-label {
            border: none;
            background: transparent;
            color: var(--tl-ink);
            font-size: 0.84rem;
            font-weight: 700;
            font-family: inherit;
            padding: 0.25rem 0.5rem;
            border-radius: 999px;
            display: inline-flex;
            align-items: center;
            gap: 0.3rem;
            cursor: pointer;
            font-variant-numeric: tabular-nums;
        }
        .tl-step-label:hover { background: var(--tl-paper); }

        .tl-search-box {
            display: none;
            align-items: center;
            gap: 0.5rem;
            background: var(--tl-card);
            border: 1px solid var(--tl-line);
            border-radius: 0.75rem;
            padding: 0.45rem 0.75rem;
        }
        .tl-search-box.open { display: flex; }
        .tl-search-box input {
            flex: 1;
            min-width: 0;
            border: none;
            outline: none;
            background: transparent;
            font-size: 0.92rem;
            font-family: inherit;
            color: var(--tl-ink);
        }

        /* 警示條與批次列 */
        .tl-alert-bar {
            display: none;
            align-items: center;
            justify-content: space-between;
            gap: 0.6rem;
            background: var(--tl-danger-soft);
            border: 1px solid #fecaca;
            color: var(--tl-danger);
            border-radius: 0.8rem;
            padding: 0.65rem 0.85rem;
            font-size: 0.84rem;
            font-weight: 600;
        }
        .tl-alert-bar.show { display: flex; }
        .tl-batch-bar {
            display: none;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex-wrap: wrap;
            background: #1c1917;
            color: #faf9f6;
            border-radius: 0.85rem;
            padding: 0.65rem 0.85rem;
            font-size: 0.84rem;
            font-weight: 600;
        }
        .tl-batch-bar.show { display: flex; }

        /* 雜誌感日期分組與時間軸卡片 */
        .tl-day-section {
            display: flex;
            flex-direction: column;
            gap: 0.75rem;
        }
        .tl-day-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            padding: 0.25rem 0.1rem;
            border-bottom: 1px solid var(--tl-line);
        }
        .tl-day-title {
            font-family: var(--tl-serif);
            font-size: 0.98rem;
            font-weight: 700;
            color: var(--tl-ink);
            letter-spacing: 0.03em;
        }
        .tl-day-meta {
            font-size: 0.76rem;
            color: var(--tl-muted);
            font-weight: 600;
        }

        .tl-linked-plan {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.65rem;
            background: var(--tl-accent-soft);
            border: 1px solid #d2e4dc;
            border-radius: 0.8rem;
            padding: 0.65rem 0.85rem;
            cursor: pointer;
            transition: border-color 0.14s;
        }
        .tl-linked-plan:hover { border-color: var(--tl-accent); }
        .tl-linked-plan-main {
            display: flex;
            align-items: center;
            gap: 0.55rem;
            min-width: 0;
        }
        .tl-linked-plan-text {
            min-width: 0;
        }
        .tl-linked-plan-title {
            font-size: 0.88rem;
            font-weight: 700;
            color: var(--tl-accent);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .tl-linked-plan-sub {
            font-size: 0.76rem;
            color: #4b6b61;
            margin-top: 0.12rem;
        }

        .tl-feed-grid {
            display: grid;
            grid-template-columns: 1fr;
            gap: 0.85rem;
        }
        @media (min-width: 700px) {
            .tl-feed-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }

        .tl-entry-card {
            background: var(--tl-card);
            border: 1px solid var(--tl-line);
            border-radius: 0.95rem;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            box-shadow: 0 2px 8px rgba(28, 25, 23, 0.03);
            transition: border-color 0.15s, box-shadow 0.15s;
            cursor: pointer;
            position: relative;
        }
        .tl-entry-card:hover {
            border-color: #cfc9bc;
            box-shadow: 0 6px 18px rgba(28, 25, 23, 0.06);
        }
        .tl-entry-media {
            position: relative;
            width: 100%;
            aspect-ratio: 16 / 10;
            background: #efede8;
            overflow: hidden;
        }
        .tl-entry-media img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
            transition: transform 0.3s ease;
        }
        .tl-entry-card:hover .tl-entry-media img { transform: scale(1.02); }
        .tl-photo-count-pill {
            position: absolute;
            right: 0.6rem;
            bottom: 0.6rem;
            background: rgba(28, 25, 23, 0.74);
            color: #ffffff;
            font-size: 0.72rem;
            font-weight: 700;
            padding: 0.2rem 0.52rem;
            border-radius: 999px;
            display: inline-flex;
            align-items: center;
            gap: 0.25rem;
            backdrop-filter: blur(4px);
        }
        .tl-entry-body {
            padding: 0.9rem 1rem;
            display: flex;
            flex-direction: column;
            gap: 0.42rem;
            flex: 1;
            min-width: 0;
        }
        .tl-entry-meta-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.4rem;
            font-size: 0.76rem;
            color: var(--tl-muted);
        }
        .tl-pill-row {
            display: inline-flex;
            align-items: center;
            gap: 0.35rem;
            flex-wrap: wrap;
        }
        .tl-pill {
            display: inline-flex;
            align-items: center;
            gap: 0.22rem;
            padding: 0.14rem 0.5rem;
            border-radius: 999px;
            font-size: 0.72rem;
            font-weight: 600;
            background: var(--tl-paper);
            color: var(--tl-ink-soft);
            border: 1px solid var(--tl-line-soft);
        }
        .tl-pill.saved {
            background: var(--tl-accent-soft);
            color: var(--tl-accent);
            border-color: #d0e3db;
        }
        .tl-pill.cost {
            background: var(--tl-amber-soft);
            color: var(--tl-amber);
            border-color: #eedbb9;
            font-variant-numeric: tabular-nums;
        }
        .tl-entry-title {
            font-family: var(--tl-serif);
            font-size: 1.04rem;
            font-weight: 700;
            color: var(--tl-ink);
            line-height: 1.38;
            word-break: break-word;
        }
        .tl-entry-loc {
            display: flex;
            align-items: center;
            gap: 0.3rem;
            font-size: 0.8rem;
            color: var(--tl-muted);
            min-width: 0;
        }
        .tl-entry-loc span {
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .tl-entry-memo {
            font-size: 0.86rem;
            color: var(--tl-ink-soft);
            line-height: 1.55;
            display: -webkit-box;
            -webkit-line-clamp: 3;
            -webkit-box-orient: vertical;
            overflow: hidden;
            word-break: break-word;
        }
        .tl-batch-checkbox {
            position: absolute;
            top: 0.65rem;
            left: 0.65rem;
            z-index: 4;
            width: 1.45rem;
            height: 1.45rem;
            accent-color: var(--tl-accent);
            cursor: pointer;
        }

        /* 空狀態 */
        .tl-empty {
            background: var(--tl-card);
            border: 1px dashed #d6d2c7;
            border-radius: 1rem;
            padding: 2.5rem 1.25rem;
            text-align: center;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 0.65rem;
            color: var(--tl-muted);
        }
        .tl-empty-title {
            font-family: var(--tl-serif);
            font-size: 1.02rem;
            font-weight: 700;
            color: var(--tl-ink);
        }
        .tl-empty-sub {
            font-size: 0.85rem;
            line-height: 1.55;
            max-width: 320px;
        }

        /* 浮動新增按鈕（僅足跡頁顯示） */
        .tl-fab {
            position: fixed;
            right: 1.15rem;
            bottom: calc(1.25rem + env(safe-area-inset-bottom));
            z-index: 35;
            height: 3.1rem;
            padding: 0 1.15rem;
            border-radius: 999px;
            border: none;
            background: var(--tl-accent);
            color: #ffffff;
            font-size: 0.92rem;
            font-weight: 700;
            font-family: inherit;
            display: inline-flex;
            align-items: center;
            gap: 0.42rem;
            box-shadow: 0 10px 26px rgba(42, 92, 78, 0.34);
            cursor: pointer;
            transition: transform 0.14s, background 0.14s;
        }
        .tl-fab:hover { background: var(--tl-accent-hover); transform: translateY(-1px); }

/* 記事與行程表單覆蓋層（嚴格零橫向溢出） */
        .tl-overlay {
            position: fixed;
            inset: 0;
            z-index: 1200;
            background: var(--tl-paper);
            color: var(--tl-ink);
            display: flex;
            flex-direction: column;
            overflow: hidden;
        }
        .tl-overlay-panel {
            width: 100%;
            height: 100%;
            background: var(--tl-paper);
            color: var(--tl-ink);
            display: flex;
            flex-direction: column;
            min-width: 0;
        }
        @media (min-width: 768px) {
            .tl-overlay {
                background: rgba(28, 25, 23, 0.45);
                backdrop-filter: blur(4px);
                align-items: center;
                justify-content: center;
                padding: 1.5rem;
            }
            .tl-overlay-panel {
                width: 100%;
                max-width: 640px;
                height: auto;
                max-height: 90vh;
                border-radius: 1.1rem;
                overflow: hidden;
                box-shadow: 0 24px 60px rgba(0, 0, 0, 0.24);
            }
        }
        .tl-overlay-panel {
            width: 100%;
            height: 100%;
            background: var(--tl-paper);
            display: flex;
            flex-direction: column;
            min-width: 0;
        }
        .tl-overlay-head {
            background: var(--tl-card);
            border-bottom: 1px solid var(--tl-line);
            padding: calc(0.75rem + env(safe-area-inset-top)) 1rem 0.75rem;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex-shrink: 0;
        }
        @media (min-width: 768px) {
            .tl-overlay-head { padding: 0.85rem 1.25rem; }
        }
        .tl-overlay-title {
            font-family: var(--tl-serif);
            font-size: 1.04rem;
            font-weight: 700;
            color: var(--tl-ink);
        }
        .tl-overlay-body {
            flex: 1;
            overflow-y: auto;
            overflow-x: hidden;
            padding: 1rem 1rem calc(2rem + env(safe-area-inset-bottom));
            display: flex;
            flex-direction: column;
            gap: 0.9rem;
            min-width: 0;
        }

        /* 精品表單區塊（徹底防手機溢出） */
        .tl-form-card {
            background: var(--tl-card);
            border: 1px solid var(--tl-line);
            border-radius: 0.95rem;
            padding: 0.95rem;
            display: flex;
            flex-direction: column;
            gap: 0.8rem;
            width: 100%;
            max-width: 100%;
            min-width: 0;
            overflow: hidden;
        }
        .tl-field {
            display: flex;
            flex-direction: column;
            gap: 0.32rem;
            width: 100%;
            max-width: 100%;
            min-width: 0;
        }
        .tl-field label {
            font-size: 0.8rem;
            font-weight: 700;
            color: var(--tl-ink-soft);
        }
        .tl-input, .tl-select, .tl-textarea {
            width: 100%;
            max-width: 100%;
            min-width: 0;
            border: 1px solid var(--tl-line);
            background: var(--tl-paper);
            color: var(--tl-ink);
            border-radius: 0.65rem;
            padding: 0.62rem 0.78rem;
            font-size: 0.95rem;
            font-family: inherit;
            line-height: 1.4;
            outline: none;
            transition: border-color 0.14s, background 0.14s;
        }
        .tl-input:focus, .tl-select:focus, .tl-textarea:focus {
            background: var(--tl-card);
            border-color: var(--tl-accent);
        }
        .tl-input.hero-title {
            font-family: var(--tl-serif);
            font-size: 1.15rem;
            font-weight: 700;
            padding: 0.72rem 0.85rem;
        }
        .tl-input[type="datetime-local"],
        .tl-input[type="date"],
        .tl-input[type="time"] {
            -webkit-appearance: none;
            appearance: none;
            display: flex;
            align-items: center;
            width: 100%;
            max-width: 100%;
            min-width: 0;
            min-height: 2.75rem;
            text-align: left;
        }
        .tl-textarea {
            min-height: 6rem;
            resize: vertical;
        }
        .tl-field-grid-2 {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 0.65rem;
            width: 100%;
            min-width: 0;
        }
        @media (max-width: 400px) {
            .tl-field-grid-2.stack-xs {
                grid-template-columns: 1fr;
            }
        }
        .tl-input-row {
            display: flex;
            align-items: stretch;
            gap: 0.45rem;
            width: 100%;
            min-width: 0;
        }
        .tl-input-row .tl-input { flex: 1; min-width: 0; }

        /* 表單內多圖網格 */
        .tl-photo-drop {
            width: 100%;
            border: 1.5px dashed #c7c1b4;
            background: var(--tl-paper);
            color: var(--tl-accent);
            border-radius: 0.85rem;
            padding: 0.95rem;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 0.5rem;
            font-size: 0.92rem;
            font-weight: 700;
            font-family: inherit;
            cursor: pointer;
            transition: border-color 0.14s, background 0.14s;
        }
        .tl-photo-drop:hover {
            border-color: var(--tl-accent);
            background: var(--tl-accent-soft);
        }
        .tl-photo-grid {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 0.55rem;
        }
        .tl-photo-thumb {
            position: relative;
            aspect-ratio: 1 / 1;
            border-radius: 0.65rem;
            overflow: hidden;
            border: 1px solid var(--tl-line);
            background: #e7e5e0;
        }
        .tl-photo-thumb img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
            cursor: zoom-in;
        }
        .tl-photo-rm {
            position: absolute;
            top: 0.3rem;
            right: 0.3rem;
            width: 1.65rem;
            height: 1.65rem;
            border-radius: 999px;
            border: none;
            background: rgba(28, 25, 23, 0.78);
            color: #ffffff;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            padding: 0;
        }

        /* 通用彈窗（日曆、匯出、大圖 Lightbox） */
        .tl-modal-mask {
            position: fixed;
            inset: 0;
            z-index: 1300;
            background: rgba(28, 25, 23, 0.55);
            backdrop-filter: blur(4px);
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 1rem;
        }
        .tl-modal-card {
            width: 100%;
            max-width: 440px;
            max-height: 86vh;
            background: var(--tl-card);
            border-radius: 1.05rem;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            box-shadow: 0 20px 50px rgba(0, 0, 0, 0.25);
        }
        .tl-modal-head {
            padding: 0.9rem 1rem;
            border-bottom: 1px solid var(--tl-line);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
        }
        .tl-modal-title {
            font-family: var(--tl-serif);
            font-size: 1rem;
            font-weight: 700;
            color: var(--tl-ink);
        }
        .tl-modal-body {
            padding: 1rem;
            overflow-y: auto;
            display: flex;
            flex-direction: column;
            gap: 0.8rem;
        }

        /* 日曆格 */
        .tl-cal-grid {
            display: grid;
            grid-template-columns: repeat(7, 1fr);
            gap: 0.25rem;
            text-align: center;
        }
        .tl-cal-wk {
            font-size: 0.76rem;
            font-weight: 700;
            color: var(--tl-muted);
            padding: 0.25rem 0;
        }
        .tl-cal-day {
            height: 2.55rem;
            border: 1px solid transparent;
            border-radius: 0.6rem;
            background: transparent;
            color: var(--tl-ink);
            font-size: 0.88rem;
            font-family: inherit;
            cursor: pointer;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 0.14rem;
        }
        .tl-cal-day:hover { background: var(--tl-paper); }
        .tl-cal-day.today { border-color: var(--tl-accent); font-weight: 700; color: var(--tl-accent); }
        .tl-cal-day.selected { background: var(--tl-accent); color: #ffffff; font-weight: 700; }
        .tl-cal-dots { display: flex; gap: 0.2rem; height: 0.32rem; }
        .tl-cal-dot { width: 0.32rem; height: 0.32rem; border-radius: 999px; }
        .tl-cal-dot.log { background: var(--tl-accent); }
        .tl-cal-dot.plan { background: var(--tl-amber); }
        .tl-cal-day.selected .tl-cal-dot { background: #ffffff; }

        /* 大圖 Lightbox */
        .tl-lightbox {
            position: fixed;
            inset: 0;
            z-index: 1450;
            background: rgba(12, 10, 9, 0.94);
            color: #ffffff;
            display: flex;
            flex-direction: column;
        }
        .tl-lightbox-top {
            padding: calc(0.75rem + env(safe-area-inset-top)) 1rem 0.75rem;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
        }
        .tl-lightbox-stage {
            flex: 1;
            min-height: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            position: relative;
            padding: 0.5rem 1rem;
        }
        .tl-lightbox-stage img {
            max-width: 100%;
            max-height: 100%;
            object-fit: contain;
            border-radius: 0.45rem;
        }
        .tl-lightbox-nav {
            position: absolute;
            top: 50%;
            transform: translateY(-50%);
            width: 2.5rem;
            height: 2.5rem;
            border-radius: 999px;
            border: 1px solid rgba(255, 255, 255, 0.25);
            background: rgba(28, 25, 23, 0.65);
            color: #ffffff;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
        }
        .tl-lightbox-nav.prev { left: 0.75rem; }
        .tl-lightbox-nav.next { right: 0.75rem; }
        .tl-lightbox-foot {
            padding: 0.75rem 1rem calc(1rem + env(safe-area-inset-bottom));
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.75rem;
            font-size: 0.86rem;
            color: #d6d3d1;
        }

        /* Toast 提示 */
        .tl-toast {
            position: fixed;
            left: 50%;
            bottom: calc(5rem + env(safe-area-inset-bottom));
            transform: translate(-50%, 16px);
            z-index: 1500;
            background: #1c1917;
            color: #faf9f6;
            padding: 0.62rem 1.05rem;
            border-radius: 999px;
            font-size: 0.86rem;
            font-weight: 600;
            box-shadow: 0 10px 28px rgba(0, 0, 0, 0.25);
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.18s, transform 0.18s;
            max-width: calc(100% - 2rem);
            text-align: center;
        }
        .tl-toast.show { opacity: 1; transform: translate(-50%, 0); }
    `;
    document.head.appendChild(style);
}

export async function mount(container, ctx = {}) {
    injectTravelStyles();

    const { openModuleSwitcher, goHome } = ctx;
    const state = {
        activeTab: 'timeline',
        records: [],
        plans: []
    };

    let activeViewCleanup = null;
    let timelineApi = null;
    let toastTimer = null;

    container.innerHTML = `
        <div class="tl-root">
            <header class="tl-header">
                <div class="tl-header-inner">
                    <div class="tl-header-row">
                        <div class="tl-header-left">
                            <button type="button" class="tl-icon-btn tl-mobile-only" id="tlBackHome" title="返回總覽" aria-label="返回總覽">
                                ${iconSvg('chevronLeft', 19)}
                            </button>
                            <div class="tl-brand-title" id="tlModuleTitle">${esc(getModuleName(MODULE_ID, '旅遊手帳'))}</div>
                        </div>
                        <div class="tl-header-actions" id="tlHeaderActions">
                            <button type="button" class="tl-icon-btn tl-mobile-only" id="tlSwitchMod" title="切換模組" aria-label="切換模組">
                                ${iconSvg('grid', 17)}
                            </button>
                        </div>
                    </div>
                    <div class="tl-tabs" role="tablist" aria-label="旅遊功能分頁">
                        <button type="button" class="tl-tab active" role="tab" data-tab="timeline">
                            ${iconSvg('map', 16)}
                            <span>足跡</span>
                        </button>
                        <button type="button" class="tl-tab" role="tab" data-tab="trips">
                            ${iconSvg('calendar', 16)}
                            <span>行程</span>
                        </button>
                        <button type="button" class="tl-tab" role="tab" data-tab="recap">
                            ${iconSvg('bookOpen', 16)}
                            <span>回顧</span>
                        </button>
                    </div>
                </div>
            </header>
            <main class="tl-main" id="tlTabStage"></main>
            <div class="tl-toast" id="tlToast" role="status" aria-live="polite"></div>
        </div>
    `;

    const rootEl = container.querySelector('.tl-root');
    const stageEl = rootEl.querySelector('#tlTabStage');
    const toastEl = rootEl.querySelector('#tlToast');

    function showToast(msg) {
        if (!toastEl) return;
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
    }

    async function reloadData() {
        const [rawLogs, rawPlans] = await Promise.all([
            getRecordsByModule(MODULE_ID),
            getRecordsByModule(PLAN_MODULE_ID)
        ]);
        state.records = rawLogs
            .map(normalizeLog)
            .filter(Boolean)
            .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
        state.plans = rawPlans
            .map(normalizePlan)
            .filter(Boolean)
            .sort((a, b) => String(a.date).localeCompare(String(b.date)));
        return state;
    }

    const shared = {
        MODULE_ID,
        PLAN_MODULE_ID,
        STOP_TYPES,
        COST_CATEGORIES,
        getState: () => state,
        reloadData,
        getStorageStatus,
        showToast,
        saveLog: async (rec) => {
            const norm = normalizeLog(rec);
            await saveRecord(MODULE_ID, norm);
            await reloadData();
            return norm;
        },
        deleteLog: async (id) => {
            await deleteRecord(id);
            await reloadData();
        },
        deleteLogs: async (ids) => {
            await deleteMultipleRecords(ids);
            await reloadData();
        },
        markLogsSaved: async (ids) => {
            await markRecordsSavedToPhone(ids);
            await reloadData();
        },
        savePlan: async (plan) => {
            const norm = normalizePlan(plan);
            await saveRecord(PLAN_MODULE_ID, norm);
            await reloadData();
            return norm;
        },
        deletePlan: async (id) => {
            await deleteRecord(id);
            await reloadData();
        },
        switchTab: (tab, opts = {}) => activateTab(tab, opts),
        openQuickLog: async (preset = null) => {
            if (state.activeTab !== 'timeline') {
                await activateTab('timeline', { skipInitialOpen: true });
            }
            if (timelineApi && typeof timelineApi.openForm === 'function') {
                timelineApi.openForm(null, preset);
            }
        },
        utils: {
            pad,
            esc,
            toDateStr,
            toDateTimeLocal,
            formatDayHeader,
            formatMoney,
            parseNonNegInt,
            getRecordPhotos,
            getStopMeta,
            normalizeLog,
            normalizePlan,
            normalizeStop,
            calcPlanCosts
        }
    };

    async function activateTab(tab, opts = {}) {
        state.activeTab = tab;
        rootEl.querySelectorAll('.tl-tab').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.tab === tab);
        });

        if (typeof activeViewCleanup === 'function') {
            try { activeViewCleanup(); } catch { /* ignore */ }
            activeViewCleanup = null;
        }
        timelineApi = null;
        stageEl.innerHTML = '';

        await reloadData();

        if (tab === 'timeline') {
            const res = await mountTimeline(stageEl, shared, opts);
            timelineApi = res || null;
            activeViewCleanup = res?.cleanup || null;
            return;
        }

        if (tab === 'trips') {
            try {
                const mod = await import('./trips.js');
                const res = await mod.mountTrips(stageEl, shared, opts);
                activeViewCleanup = typeof res === 'function' ? res : (res?.cleanup || null);
            } catch (err) {
                console.info('Trips view not mounted yet:', err);
                stageEl.innerHTML = `
                    <div class="tl-empty">
                        <div style="color:var(--tl-accent);">${iconSvg('calendar', 32)}</div>
                        <div class="tl-empty-title">行程規劃（Phase 2 施工項目）</div>
                        <div class="tl-empty-sub">放入 <code>trips.js</code> 與 <code>templates.js</code> 後即自動啟用摺疊站點、通用旅費均攤與行程內裝備清單。</div>
                    </div>
                `;
            }
            return;
        }

        if (tab === 'recap') {
            try {
                const mod = await import('./recap.js');
                const res = await mod.mountRecap(stageEl, shared, opts);
                activeViewCleanup = typeof res === 'function' ? res : (res?.cleanup || null);
            } catch (err) {
                console.info('Recap view not mounted yet:', err);
                stageEl.innerHTML = `
                    <div class="tl-empty">
                        <div style="color:var(--tl-accent);">${iconSvg('bookOpen', 32)}</div>
                        <div class="tl-empty-title">雜誌風旅程回顧（Phase 3 施工項目）</div>
                        <div class="tl-empty-sub">放入 <code>recap.js</code> 後即自動啟用多日勾選排版與 Canvas 高解析直式長圖匯出。</div>
                    </div>
                `;
            }
        }
    }

    rootEl.querySelector('#tlBackHome').addEventListener('click', () => {
        if (typeof goHome === 'function') goHome();
    });
    rootEl.querySelector('#tlSwitchMod').addEventListener('click', () => {
        if (typeof openModuleSwitcher === 'function') openModuleSwitcher();
    });
    rootEl.querySelectorAll('.tl-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
            if (btn.dataset.tab !== state.activeTab) activateTab(btn.dataset.tab);
        });
    });

    const onSettingsChanged = () => {
        const titleEl = rootEl.querySelector('#tlModuleTitle');
        if (titleEl) titleEl.textContent = getModuleName(MODULE_ID, '旅遊手帳');
    };
    window.addEventListener('app:settings-changed', onSettingsChanged);

    await activateTab('timeline');

    return () => {
        if (typeof activeViewCleanup === 'function') activeViewCleanup();
        window.removeEventListener('app:settings-changed', onSettingsChanged);
        clearTimeout(toastTimer);
    };
}