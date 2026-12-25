import { openCamera } from '../../core/camera.js';
import { getModuleName } from '../../core/settings.js';
import {
    getRecordsByModule,
    saveRecord,
    deleteRecord,
    deleteMultipleRecords,
    markRecordsSavedToPhone,
    getStorageStatus
} from '../../core/storage.js';

const MODULE_ID = 'travel-log';
const PLAN_MODULE_ID = 'travel-plan';
const CHECKLIST_STORAGE_KEY = 'aira_travel_checklist_v1';
const NOTIFY_PREF_KEY = 'aira_travel_notify_enabled';
const FARE_OVERRIDES_KEY = 'aira_travel_fare_overrides_v1';
const DEFAULT_PARTY_KEY = 'aira_travel_default_party_v1';
const BATCH_SIZE = 15;
const WEEKDAYS = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
const STOP_TYPES = [
    { value: 'transport', icon: '🚆', label: '去程交通', defaultCat: '交通' },
    { value: 'trailhead', icon: '🥾', label: '登山入口', defaultCat: '景點' },
    { value: 'spot', icon: '📍', label: '沿途景點', defaultCat: '景點' },
    { value: 'summit', icon: '🏔️', label: '山頂展望', defaultCat: '景點' },
    { value: 'food', icon: '🍜', label: '下山補給', defaultCat: '美食' },
    { value: 'return', icon: '🏠', label: '回程交通', defaultCat: '交通' }
];
const QUICK_TRANSPORTS = ['台鐵區間車', '台鐵區間快', '步行', '捷運', '公車', '開車'];

const DEFAULT_FARE_ROUTES = {
    '汐科站↔汐止站': { adult: null, half: null, tpassEligible: true },
    '山佳站↔汐止站': { adult: null, half: null, tpassEligible: true },
    '汐止站↔鶯歌站': { adult: null, half: null, tpassEligible: true },
    '四腳亭站↔汐止站': { adult: null, half: null, tpassEligible: true },
    '松山站↔汐止站': { adult: null, half: null, tpassEligible: true },
    '三貂嶺站↔汐止站': { adult: null, half: null, tpassEligible: true },
    '汐止站↔猴硐站': { adult: null, half: null, tpassEligible: true },
    '牡丹站↔汐止站': { adult: null, half: null, tpassEligible: true },
    '汐止站↔雙溪站': { adult: null, half: null, tpassEligible: true },
    '牡丹站↔雙溪站': { adult: null, half: null, tpassEligible: true }
};

let baseFareJson = {
    updatedAt: '',
    note: '',
    routes: JSON.parse(JSON.stringify(DEFAULT_FARE_ROUTES))
};
let fareSourceLabel = '預設空白表（尚未讀取 JSON）';

const pad = (n) => String(n).padStart(2, '0');

function toDateStr(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function toDateTimeLocal(d) {
    return `${toDateStr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function formatDayHeader(isoDate) {
    const [y, m, d] = isoDate.split('-').map(Number);
    return `${y}年${m}月${d}日 (${WEEKDAYS[new Date(y, m - 1, d).getDay()]})`;
}
function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function getStopMeta(type) {
    return STOP_TYPES.find((t) => t.value === type) || STOP_TYPES[2];
}
function isTransportStop(type) {
    return type === 'transport' || type === 'return';
}
function parseFareValue(val) {
    if (val === null || val === undefined) return '';
    if (typeof val === 'string' && val.trim() === '') return '';
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : '';
}
function normalizeNullableNum(val) {
    if (val === null || val === undefined) return null;
    if (typeof val === 'string' && val.trim() === '') return null;
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}
function formatMoney(n) {
    return `NT$ ${Number(n || 0).toLocaleString()}`;
}

// ===== 多條件車資計算：雙向路線正規化、靜態 JSON ＋ 本機覆寫層、TPASS 與全／半票拆分 =====
function normalizeStationName(raw) {
    const clean = String(raw || '')
        .replace(/[（(][^）)]*[）)]/g, '')
        .replace(/\s+/g, '')
        .replace(/(返家|出站|進站|出發|返回)$/g, '')
        .replace(/(車站|站)$/g, '')
        .trim();
    if (!clean) return '';
    return `${clean}站`;
}

function normalizeRouteKey(title) {
    const clean = String(title || '').replace(/[（(][^）)]*[）)]/g, '');
    const parts = clean.split(/→|->|↔|至/);
    if (parts.length < 2) return '';
    const a = normalizeStationName(parts[0]);
    const b = normalizeStationName(parts[parts.length - 1]);
    if (!a || !b || a === b) return '';
    return [a, b].sort((x, y) => x.localeCompare(y, 'zh-Hant')).join('↔');
}

function loadFareOverrides() {
    try {
        const raw = localStorage.getItem(FARE_OVERRIDES_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}
function saveFareOverrides(map) {
    localStorage.setItem(FARE_OVERRIDES_KEY, JSON.stringify(map || {}));
}

async function loadFareData() {
    const fallbackRoutes = JSON.parse(JSON.stringify(DEFAULT_FARE_ROUTES));
    try {
        const jsonUrl = new URL('../../data/tra-fares.json', import.meta.url).href;
        const res = await fetch(jsonUrl, { cache: 'no-cache' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const incoming = (data && data.routes && typeof data.routes === 'object') ? data.routes : {};
        const merged = { ...fallbackRoutes };
        Object.keys(incoming).forEach((k) => {
            const normKey = normalizeRouteKey(k) || k;
            const e = incoming[k] || {};
            merged[normKey] = {
                adult: normalizeNullableNum(e.adult),
                half: normalizeNullableNum(e.half),
                tpassEligible: e.tpassEligible !== false
            };
        });
        baseFareJson = {
            updatedAt: String(data?.updatedAt || ''),
            note: String(data?.note || ''),
            routes: merged
        };
        fareSourceLabel = `已載入 data/tra-fares.json${baseFareJson.updatedAt ? `（${baseFareJson.updatedAt}）` : ''}`;
    } catch {
        baseFareJson = { updatedAt: '', note: '', routes: fallbackRoutes };
        fareSourceLabel = '未找到 data/tra-fares.json（使用內建空白區間表，可於此直接填寫）';
    }
}

function getMergedFareTable() {
    const overrides = loadFareOverrides();
    const routes = {};
    Object.keys(baseFareJson.routes || {}).forEach((k) => {
        routes[k] = { ...baseFareJson.routes[k], _isOverride: false, _isCustom: false };
    });
    Object.keys(overrides).forEach((k) => {
        const e = overrides[k];
        if (!e || e._deleted) {
            delete routes[k];
            return;
        }
        const existedInBase = Boolean(baseFareJson.routes?.[k]);
        routes[k] = {
            adult: normalizeNullableNum(e.adult),
            half: normalizeNullableNum(e.half),
            tpassEligible: e.tpassEligible !== false,
            _isOverride: true,
            _isCustom: !existedInBase
        };
    });
    return { updatedAt: baseFareJson.updatedAt, routes };
}

function normalizeParty(party) {
    const p = party || {};
    const mode = p.tpassMode === 'monthly' ? 'monthly' : 'payg';
    return {
        tpassMode: mode,
        tpassCount: Math.max(0, Math.round(Number(p.tpassCount ?? 0) || 0)),
        adultCount: Math.max(0, Math.round(Number(p.adultCount ?? 1) || 0)),
        halfCount: Math.max(0, Math.round(Number(p.halfCount ?? 0) || 0))
    };
}

function loadDefaultParty() {
    try {
        const raw = localStorage.getItem(DEFAULT_PARTY_KEY);
        if (raw) return normalizeParty(JSON.parse(raw));
    } catch { /* ignore */ }
    return normalizeParty({ tpassMode: 'payg', tpassCount: 0, adultCount: 1, halfCount: 0 });
}

function saveDefaultParty(party) {
    localStorage.setItem(DEFAULT_PARTY_KEY, JSON.stringify(normalizeParty(party)));
}

function formatPartyLabel(party) {
    const p = normalizeParty(party);
    const parts = [];
    if (p.tpassCount > 0) parts.push(p.tpassMode === 'monthly' ? `TPASS月票 ${p.tpassCount}人` : `TPASS常客 ${p.tpassCount}人`);
    if (p.adultCount > 0) parts.push(`全票 ${p.adultCount}人`);
    if (p.halfCount > 0) parts.push(`半票 ${p.halfCount}人`);
    return parts.length ? parts.join(' + ') : '同行人數 0';
}

function computeStopFare(stop, fareTable, party) {
    const manual = parseFareValue(stop.fare);
    if (manual !== '') {
        return { amount: manual, source: 'manual', detail: `手動覆寫 ${formatMoney(manual)}`, routeKey: normalizeRouteKey(stop.title) };
    }

    if (!isTransportStop(stop.type)) {
        return { amount: null, source: 'none', detail: '', routeKey: '' };
    }

    const tr = String(stop.transport || '').trim();
    if (tr === '步行') {
        return { amount: 0, source: 'auto', detail: '步行 NT$ 0', routeKey: '' };
    }
    if (tr === '開車') {
        return { amount: 0, source: 'auto', detail: '自行開車 NT$ 0（油資／過路費可手動填）', routeKey: '' };
    }

    const routeKey = normalizeRouteKey(stop.title);
    if (!routeKey) {
        return { amount: null, source: 'missing', detail: '站名未含起訖格式（如「汐止站 → 鶯歌站」），請手動填寫', routeKey: '' };
    }

    const entry = fareTable?.routes?.[routeKey];
    if (!entry || entry.adult === null || entry.adult === undefined) {
        return { amount: null, source: 'missing', detail: `票價表尚未填入「${routeKey}」`, routeKey };
    }

    const adultUnit = Number(entry.adult);
    if (!Number.isFinite(adultUnit) || adultUnit < 0) {
        return { amount: null, source: 'missing', detail: `票價表「${routeKey}」金額異常`, routeKey };
    }

    const hasExactHalf = entry.half !== null && entry.half !== undefined && Number.isFinite(Number(entry.half));
    const halfUnit = hasExactHalf ? Number(entry.half) : Math.round(adultUnit * 0.5);

    const p = normalizeParty(party);
    const totalPeople = p.tpassCount + p.adultCount + p.halfCount;
    if (totalPeople === 0) {
        return { amount: 0, source: 'auto', detail: `同行人數為 0（單人全票參考 ${formatMoney(adultUnit)}）`, routeKey };
    }

    const tpassValid = Boolean(entry.tpassEligible) && p.tpassMode === 'monthly';
    const effectiveTpass = tpassValid ? p.tpassCount : 0;
    const effectiveAdult = p.adultCount + (tpassValid ? 0 : p.tpassCount);
    const total = Math.round((effectiveAdult * adultUnit) + (p.halfCount * halfUnit));

    const parts = [];
    if (effectiveTpass > 0) parts.push(`TPASS月票 ${effectiveTpass}人 $0`);
    if (effectiveAdult > 0) {
        if (p.tpassCount > 0 && !tpassValid) {
            const reason = p.tpassMode === 'payg' ? '含一般/常客卡照價計' : '非月票區改全票';
            parts.push(`全票 ${effectiveAdult}人×$${adultUnit}（${reason}）`);
        } else {
            parts.push(`全票 ${effectiveAdult}人×$${adultUnit}`);
        }
    }
    if (p.halfCount > 0) {
        parts.push(`半票 ${p.halfCount}人×$${halfUnit}${hasExactHalf ? '' : '（5折估）'}`);
    }

    return {
        amount: total,
        source: 'auto',
        detail: parts.join(' + '),
        routeKey
    };
}

function calcStopsFare(stops = [], party = null) {
    const fareTable = getMergedFareTable();
    const resolvedParty = normalizeParty(party || loadDefaultParty());
    let transport = 0;
    let other = 0;
    let hasAny = false;
    let autoCount = 0;
    let manualCount = 0;
    let missingCount = 0;

    stops.forEach((s) => {
        const res = computeStopFare(s, fareTable, resolvedParty);
        if (res.amount !== null) {
            hasAny = true;
            if (isTransportStop(s.type)) transport += res.amount;
            else other += res.amount;
            if (res.source === 'auto') autoCount++;
            if (res.source === 'manual') manualCount++;
        } else if (res.source === 'missing') {
            missingCount++;
        }
    });

    return {
        transport,
        other,
        total: transport + other,
        hasAny,
        autoCount,
        manualCount,
        missingCount,
        party: resolvedParty
    };
}

function calcPlanFare(plan) {
    return calcStopsFare(plan?.stops || [], plan?.party || loadDefaultParty());
}

function dataUrlToFile(dataUrl, filename) {
    const [meta, base64] = dataUrl.split(',');
    const mime = (meta.match(/:(.*?);/) || [])[1] || 'image/jpeg';
    const bin = atob(base64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new File([arr], filename, { type: mime });
}

function getRecordPhotos(rec) {
    if (!rec) return [];
    if (Array.isArray(rec.photos) && rec.photos.length) return rec.photos.filter(Boolean);
    if (rec.photo) return [rec.photo];
    return [];
}

function compressImageFile(file, maxDim = 1600, quality = 0.82) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const img = new Image();
            img.onload = () => {
                let { width, height } = img;
                if (width > maxDim || height > maxDim) {
                    if (width >= height) {
                        height = Math.round((height * maxDim) / width);
                        width = maxDim;
                    } else {
                        width = Math.round((width * maxDim) / height);
                        height = maxDim;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
            img.onerror = reject;
            img.src = reader.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

function extractPlaces(plans, records) {
    const placeCounts = new Map();
    const addPlace = (raw) => {
        const clean = String(raw || '').replace(/^GPS:\s*/i, '').trim();
        if (!clean || clean === '未命名紀錄' || clean === '旅遊拍照' || clean === '旅記拍照' || clean === '旅遊記事') return;
        placeCounts.set(clean, (placeCounts.get(clean) || 0) + 1);
    };

    plans.forEach((p) => {
        (p.stops || []).forEach((s) => {
            if (!isTransportStop(s.type)) {
                addPlace(s.title);
            }
        });
    });

    records.forEach((r) => {
        addPlace(r.location || r.title);
    });

    return placeCounts;
}

// 內建 2027 農曆春節《台鐵北部 7 日低山漫步企劃》資料
function getSpring2027Preset() {
    const defaultParty = loadDefaultParty();
    return [
        {
            id: 'plan_2027-02-04',
            date: '2027-02-04',
            title: '【Day 1 小年夜】汐止康誥坑溪賞櫻＋白雲步道至南港茶葉示範場',
            routeInfo: '往返約 2.5 小時 · 4.5 km · 海拔 320m',
            transportSummary: '汐止站→汐科站(北站)區間車(約3分)或步行，TPASS 適用',
            notes: '離家最近的春節暖身路線，不需長途搭車就能同時收集溪畔櫻花、茶園風光與遠眺 101 的開闊視野。',
            party: { ...defaultParty },
            stops: [
                { id: 's1_1', time: '07:45', type: 'transport', title: '汐止站 → 汐科站', transport: '台鐵區間車', trainNo: '往台北/樹林 07:45~08:15 (約10~15分一班，車程3分；或直接步行)', fare: '', note: '持 TPASS 進出站', remindBefore: 15, done: false },
                { id: 's1_2', time: '08:00', type: 'trailhead', title: '康誥坑溪賞櫻步道', transport: '步行', trainNo: '', fare: '', note: '汐科站北站出發，沿溪畔欣賞 2 月初綻放的河津櫻與山櫻花', remindBefore: 0, done: false },
                { id: 's1_3', time: '08:40', type: 'spot', title: '白雲登山步道', transport: '步行', trainNo: '', fare: '', note: '石階緩坡上行，沿途綠意盎然、林蔭舒適', remindBefore: 0, done: false },
                { id: 's1_4', time: '09:40', type: 'summit', title: '南港茶葉製造示範場', transport: '', trainNo: '', fare: '', note: '二樓木造觀景台遠眺台北 101 與汐止群山，享用飯糰與熱茶', remindBefore: 0, done: false },
                { id: 's1_5', time: '10:30', type: 'spot', title: '原路輕鬆下山', transport: '步行', trainNo: '', fare: '', note: '感受山林微風緩步折返', remindBefore: 0, done: false },
                { id: 's1_6', time: '11:30', type: 'food', title: '汐止老街 / 遠雄廣場', transport: '', trainNo: '', fare: '', note: '吃古早味米粉湯，或至遠雄廣場吃午餐後返家', remindBefore: 0, done: false },
                { id: 's1_7', time: '12:30', type: 'return', title: '汐科站 → 汐止站返家', transport: '台鐵區間車', trainNo: '回程班次密集，隨到隨搭', fare: '', note: '', remindBefore: 0, done: false }
            ]
        },
        {
            id: 'plan_2027-02-05',
            date: '2027-02-05',
            title: '【Day 2 除夕】山佳進→百年大榕樹、石灰坑山→鶯歌出',
            routeInfo: 'A進B出約 3 小時 · 7.6 km · 海拔 375m',
            transportSummary: '汐止→山佳(45分) / 鶯歌→汐止(50分)，TPASS 適用',
            notes: '經典 Sarasa 流「A進B出」路線！林間岔路較多，出發前請先存好離線軌跡（若想輕鬆下坡也可反向鶯歌上、山佳下）。',
            party: { ...defaultParty },
            stops: [
                { id: 's2_1', time: '07:30', type: 'transport', title: '汐止站 → 山佳站', transport: '台鐵區間車', trainNo: '往中壢/新竹 07:30~08:00 (約15~20分一班，車程45分)', fare: '', note: '前晚用台鐵e訂通確認確切車次', remindBefore: 20, done: false },
                { id: 's2_2', time: '08:25', type: 'spot', title: '山佳百年日式木造老車站', transport: '步行', trainNo: '', fare: '', note: '車站旁先欣賞保存完整的百年木造老車站建築', remindBefore: 0, done: false },
                { id: 's2_3', time: '08:40', type: 'trailhead', title: '山佳街登山入口', transport: '步行', trainNo: '', fare: '', note: '轉接產業道路與森林步道緩步上行，全程幾乎走在樹蔭稜線下', remindBefore: 0, done: false },
                { id: 's2_4', time: '10:00', type: 'summit', title: '百年大榕樹觀景台・石灰坑山', transport: '', trainNo: '', fare: '', note: '海拔 375m，木棧平台俯瞰大漢溪與三峽平原，吃飯糰與熱茶休息', remindBefore: 0, done: false },
                { id: 's2_5', time: '10:40', type: 'spot', title: '稜線往鶯歌石方向下山', transport: '步行', trainNo: '', fare: '', note: '體驗不走回頭路的縱走快感', remindBefore: 0, done: false },
                { id: 's2_6', time: '11:45', type: 'food', title: '鶯歌陶瓷老街', transport: '', trainNo: '', fare: '', note: '吃阿婆壽司、採買年節點心', remindBefore: 0, done: false },
                { id: 's2_7', time: '12:40', type: 'return', title: '鶯歌站 → 汐止站', transport: '台鐵區間車', trainNo: '北上區間車 約12:40 (15~20分一班，車程50分)', fare: '', note: '返家準備除夕圍爐', remindBefore: 15, done: false }
            ]
        },
        {
            id: 'plan_2027-02-06',
            date: '2027-02-06',
            title: '【Day 3 初一】鶯歌車站 O 型走春（鶯歌石＋碧龍宮＋二坑隧道）',
            routeInfo: 'O型環走約 2.5 小時 · 4.7 km · 海拔 243m',
            transportSummary: '汐止站↔鶯歌站區間車(車程約50分)，TPASS 適用',
            notes: '大年初一走春首選！結合祈福、巨岩觀景、稜線健行與古隧道探索，坡度親民且步道指標清楚。',
            party: { ...defaultParty },
            stops: [
                { id: 's3_1', time: '08:00', type: 'transport', title: '汐止站 → 鶯歌站', transport: '台鐵區間車', trainNo: '往中壢/新竹 08:00~08:30 (約15~20分一班，車程50分)', fare: '', note: '', remindBefore: 20, done: false },
                { id: 's3_2', time: '09:00', type: 'trailhead', title: '宏德宮（孫臏廟）登山口', transport: '步行', trainNo: '', fare: '', note: '鶯歌站北出口步行約 10 分鐘抵達起登', remindBefore: 0, done: false },
                { id: 's3_3', time: '09:25', type: 'spot', title: '鶯歌石觀景台', transport: '步行', trainNo: '', fare: '', note: '近距離仰望傳說巨岩，俯瞰大漢溪鐵橋與火車奔馳', remindBefore: 0, done: false },
                { id: 's3_4', time: '10:00', type: 'summit', title: '龜公山・碧龍宮祈福', transport: '', trainNo: '', fare: '', note: '沿牛灶坑山(243m)稜線漫步，初一參拜祈福並於廟前平台吃飯糰', remindBefore: 0, done: false },
                { id: 's3_5', time: '11:00', type: 'spot', title: '孫龍步道・紅磚二坑隧道', transport: '步行', trainNo: '', fare: '', note: '平緩寬敞步道，穿越古早紅磚隧道輕鬆下山', remindBefore: 0, done: false },
                { id: 's3_6', time: '11:40', type: 'food', title: '鶯歌老街', transport: '', trainNo: '', fare: '', note: '品嚐排骨飯或傳統豆花', remindBefore: 0, done: false },
                { id: 's3_7', time: '12:45', type: 'return', title: '鶯歌站 → 汐止站', transport: '台鐵區間車', trainNo: '北上區間車 約12:45 (約15~20分一班)', fare: '', note: '', remindBefore: 15, done: false }
            ]
        },
        {
            id: 'plan_2027-02-07',
            date: '2027-02-07',
            title: '【Day 4 初二】四腳亭車站環走（煤窯遺址＋砲台＋碇內尖稜線）',
            routeInfo: '環狀約 2~2.5 小時 · 4.5 km · 海拔 381m',
            transportSummary: '汐止站↔四腳亭站(須搭停小站區間車，車程22分，班距30~40分)',
            notes: '春節人潮最少、氣氛最靜謐的私房歷史低山！部分區間快不停四腳亭，下山前 15 分鐘務必先看準回程班次。',
            party: { ...defaultParty },
            stops: [
                { id: 's4_1', time: '07:50', type: 'transport', title: '汐止站 → 四腳亭站', transport: '台鐵區間車', trainNo: '往瑞芳/蘇澳/花蓮 07:50~08:25 (停靠小站，約30~40分一班，車程22分)', fare: '', note: '注意勿搭過站不停的區間快', remindBefore: 20, done: false },
                { id: 's4_2', time: '08:40', type: 'trailhead', title: '粗坑口煤窯遺址步道', transport: '步行', trainNo: '', fare: '', note: '跨過基隆河畔經三榮/粗坑口煤窯遺址起登', remindBefore: 0, done: false },
                { id: 's4_3', time: '09:30', type: 'spot', title: '四腳亭砲台遺址', transport: '步行', trainNo: '', fare: '', note: '約 200m，探索長滿青苔的百年石砌拱門、彈藥庫與高砲台', remindBefore: 0, done: false },
                { id: 's4_4', time: '10:00', type: 'summit', title: '碇內尖稜線高點展望處', transport: '', trainNo: '', fare: '', note: '最高 381m，俯瞰基隆河大轉彎與瑞芳群山，享用飯糰與熱茶', remindBefore: 0, done: false },
                { id: 's4_5', time: '11:00', type: 'spot', title: '清幽林間步道下山', transport: '步行', trainNo: '', fare: '', note: '平緩下山返回車站周邊', remindBefore: 0, done: false },
                { id: 's4_6', time: '11:40', type: 'food', title: '車站旁橋頭排骨麵', transport: '', trainNo: '', fare: '', note: '若初二公休可改於車站周邊小吃或享用自備行動糧', remindBefore: 0, done: false },
                { id: 's4_7', time: '12:25', type: 'return', title: '四腳亭站 → 汐止站', transport: '台鐵區間車', trainNo: '北上區間車 約12:25 (小站班距長，務必留意)', fare: '', note: '', remindBefore: 15, done: false }
            ]
        },
        {
            id: 'plan_2027-02-08',
            date: '2027-02-08',
            title: '【Day 5 初三】松山進→虎山溪步道、虎山峰→後山埤/南港出',
            routeInfo: '約 2~2.5 小時 · 4.0 km · 海拔 140m',
            transportSummary: '汐止→松山區間車(10分)；回程松山搭台鐵或後山埤轉南港',
            notes: '搭火車只要 10 分鐘、海拔僅 140m，卻坐擁台北市區數一數二震撼的 101 正面全景展望平台，CP 值極高。',
            party: { ...defaultParty },
            stops: [
                { id: 's5_1', time: '08:00', type: 'transport', title: '汐止站 → 松山站', transport: '台鐵區間車', trainNo: '往台北/樹林 08:00~08:30 (約10~15分一班，車程僅10分)', fare: '', note: '', remindBefore: 15, done: false },
                { id: 's5_2', time: '08:25', type: 'trailhead', title: '松山慈惠堂旁登山口', transport: '步行', trainNo: '', fare: '', note: '松山站出站步行約 15 分鐘抵達', remindBefore: 0, done: false },
                { id: 's5_3', time: '08:50', type: 'spot', title: '虎山溪石階步道', transport: '步行', trainNo: '', fare: '', note: '伴隨潺潺溪水聲、石拱橋與濃密蕨類樹蔭緩步上行', remindBefore: 0, done: false },
                { id: 's5_4', time: '09:45', type: 'summit', title: '虎山峰觀景台', transport: '', trainNo: '', fare: '', note: '海拔 140m，360 度近距離正面眺望台北 101，木棧平台吃飯糰與咖啡', remindBefore: 0, done: false },
                { id: 's5_5', time: '10:30', type: 'spot', title: '復興園・四獸山步道下山', transport: '步行', trainNo: '', fare: '', note: '往福德街方向輕鬆下山', remindBefore: 0, done: false },
                { id: 's5_6', time: '11:20', type: 'food', title: '永吉路商圈 / 松山車站美食街', transport: '', trainNo: '', fare: '', note: '享用午餐', remindBefore: 0, done: false },
                { id: 's5_7', time: '12:30', type: 'return', title: '松山站（或後山埤轉南港）→ 汐止站', transport: '台鐵區間車', trainNo: '北上區間車 約12:30 (班次密集)', fare: '', note: '', remindBefore: 15, done: false }
            ]
        },
        {
            id: 'plan_2027-02-09',
            date: '2027-02-09',
            title: '【Day 6 初四】三貂嶺進→瀑布群、柴寮古道→猴硐出',
            routeInfo: '越嶺約 3~3.5 小時 · 8.5 km · 海拔 420m',
            transportSummary: '汐止→三貂嶺(38分，須停小站) / 猴硐→汐止，TPASS 適用',
            notes: '7 天中自然景觀最富戲劇張力！若前日下大雨瀑布岩壁易濕滑，改走鋪裝步道或於合谷/枇杷洞瀑布折返；拉繩段建議戴薄手套。',
            party: { ...defaultParty },
            stops: [
                { id: 's6_1', time: '07:35', type: 'transport', title: '汐止站 → 三貂嶺站', transport: '台鐵區間車', trainNo: '往蘇澳/花蓮 07:35~08:10 (停三貂嶺，約40~60分一班，車程38分)', fare: '', note: '班距較長，務必準時搭車', remindBefore: 20, done: false },
                { id: 's6_2', time: '08:30', type: 'trailhead', title: '三貂嶺站・碩仁國小舊址起登', transport: '步行', trainNo: '', fare: '', note: '全台唯一無公路抵達的秘境小站，沿鐵道旁小徑起登', remindBefore: 0, done: false },
                { id: 's6_3', time: '09:15', type: 'spot', title: '三貂嶺瀑布群（合谷/摩天/枇杷洞）', transport: '步行', trainNo: '', fare: '', note: '岩壁拉繩段放慢腳步防滑（想縮短步程可於枇杷洞折返三貂嶺）', remindBefore: 0, done: false },
                { id: 's6_4', time: '10:30', type: 'summit', title: '越嶺鞍部・柴寮古道', transport: '', trainNo: '', fare: '', note: '海拔約 420m，清幽平緩古道，林間空地享用飯糰補充體力', remindBefore: 0, done: false },
                { id: 's6_5', time: '11:50', type: 'spot', title: '猴硐煤礦博物園區・運煤橋・貓村', transport: '步行', trainNo: '', fare: '', note: '循古道下抵猴硐，跨過歷史鐵橋並逛逛貓村', remindBefore: 0, done: false },
                { id: 's6_6', time: '12:15', type: 'food', title: '猴硐車站前礦工麵店', transport: '', trainNo: '', fare: '', note: '古早味礦工麵店吃午餐', remindBefore: 0, done: false },
                { id: 's6_7', time: '13:05', type: 'return', title: '猴硐站 → 汐止站', transport: '台鐵區間車', trainNo: '北上區間車 約13:05', fare: '', note: '下山前 15 分鐘先看準回程班次', remindBefore: 15, done: false }
            ]
        },
        {
            id: 'plan_2027-02-10',
            date: '2027-02-10',
            title: '【Day 7 初五】牡丹進→貂山古道、無緣之墓高點→雙溪出',
            routeInfo: '往返約 2.5~3 小時 · 6.5 km · 海拔 480m',
            transportSummary: '汐止→牡丹(45分，須停小站) / 搭1站至雙溪逛老街再返汐止',
            notes: '最貼近 Sarasa 風格的收心壓軸！前半段溪谷聚落似埼玉小川町，後半段草原稜線同時看山看海；高點風大務必帶防風外套。',
            party: { ...defaultParty },
            stops: [
                { id: 's7_1', time: '07:35', type: 'transport', title: '汐止站 → 牡丹站', transport: '台鐵區間車', trainNo: '往蘇澳/花蓮 07:35~08:10 (停牡丹，約40~60分一班，車程45分)', fare: '', note: '小站班距長，前晚確認確切時刻', remindBefore: 20, done: false },
                { id: 's7_2', time: '08:35', type: 'trailhead', title: '牡丹溪谷鄉間小路', transport: '步行', trainNo: '', fare: '', note: '出站沿溪谷漫步暖身，感受田園里山散步氛圍', remindBefore: 0, done: false },
                { id: 's7_3', time: '09:30', type: 'spot', title: '貂山古道・無緣之墓', transport: '步行', trainNo: '', fare: '', note: '石階緩坡上行，途經日治金山礦務所遺址與無緣之墓石碑', remindBefore: 0, done: false },
                { id: 's7_4', time: '10:20', type: 'summit', title: '古道最高點涼亭・草坡稜線', transport: '', trainNo: '', fare: '', note: '海拔 480m，遠眺基隆山、太平洋與層疊山巒，開工前最後一次山頂野餐', remindBefore: 0, done: false },
                { id: 's7_5', time: '11:30', type: 'spot', title: '原路下山返回牡丹站', transport: '步行', trainNo: '', fare: '', note: '悠閒下山準備搭一站去雙溪', remindBefore: 0, done: false },
                { id: 's7_6', time: '12:15', type: 'food', title: '雙溪老街・海山餅店', transport: '台鐵區間車', trainNo: '牡丹→雙溪(1站)', fare: '', note: '買寒天布丁蛋糕並品嚐在地小吃', remindBefore: 0, done: false },
                { id: 's7_7', time: '13:30', type: 'return', title: '雙溪站 → 汐止站', transport: '台鐵區間車', trainNo: '北上區間車 約13:30返家收心', fare: '', note: '', remindBefore: 15, done: false }
            ]
        }
    ];
}

function getDefaultChecklist() {
    return [
        { id: 'c1', group: '1. 交通票卡與數位導航', text: 'TPASS 基北北桃都會通 / 悠遊卡（確認效期與餘額）', checked: false },
        { id: 'c2', group: '1. 交通票卡與數位導航', text: '健保卡、身分證與現金零錢（約 500~1,000 元）', checked: false },
        { id: 'c3', group: '1. 交通票卡與數位導航', text: '手機與必備 App（台鐵e訂通、離線 GPX 與離線地圖）', checked: false },
        { id: 'c4', group: '1. 交通票卡與數位導航', text: '輕量行動電源與短充電線', checked: false },
        { id: 'c5', group: '2. 穿著與冬春防風防雨', text: '透氣排汗底層衣＋保暖中層（洋蔥式穿搭）', checked: false },
        { id: 'c6', group: '2. 穿著與冬春防風防雨', text: '輕量防風防潑水外套（山頂防風必備）', checked: false },
        { id: 'c7', group: '2. 穿著與冬春防風防雨', text: '抓地力佳的防滑健行鞋或越野跑鞋', checked: false },
        { id: 'c8', group: '2. 穿著與冬春防風防雨', text: '遮陽帽或保暖毛帽＋薄手套（防風 / Day6 拉繩用）', checked: false },
        { id: 'c9', group: '2. 穿著與冬春防風防雨', text: '輕便雨衣或抗風折疊傘', checked: false },
        { id: 'c10', group: '2. 穿著與冬春防風防雨', text: '小毛巾＋1 件備用乾爽排汗衣（夾鏈袋裝）', checked: false },
        { id: 'c11', group: '3. 山頂野餐與水分補給', text: '500ml 保溫瓶（熱玄米茶 / 無糖綠茶 / 黑咖啡）', checked: false },
        { id: 'c12', group: '3. 山頂野餐與水分補給', text: '600~1,000ml 常溫飲用水或運動飲料', checked: false },
        { id: 'c13', group: '3. 山頂野餐與水分補給', text: '山頂主食（自製鹽飯糰 / 傳統飯糰 / 地瓜 / 水煮蛋）', checked: false },
        { id: 'c14', group: '3. 山頂野餐與水分補給', text: '輕量行動糧（橘子、堅果、鹽糖、小包餅乾）', checked: false },
        { id: 'c15', group: '3. 山頂野餐與水分補給', text: '濕紙巾、面紙與 1 個小型密封垃圾袋（無痕山林）', checked: false },
        { id: 'c16', group: '4. 安全與舒適輔助裝備', text: '輕量折疊登山杖（1~2 支，選配）', checked: false },
        { id: 'c17', group: '4. 安全與舒適輔助裝備', text: '簡易個人急救與常備藥品（OK繃、優碘、貼布）', checked: false },
        { id: 'c18', group: '4. 安全與舒適輔助裝備', text: '小型防蚊液與護唇膏 / 防曬乳', checked: false },
        { id: 'c19', group: '4. 安全與舒適輔助裝備', text: '輕量小手電筒或頭燈（穿越二坑隧道或備用）', checked: false },
        { id: 'c20', group: '5. 出發前 10 分鐘最後確認', text: '確認前晚至當晨降雨狀況（大雨避開濕滑岩壁）', checked: false },
        { id: 'c21', group: '5. 出發前 10 分鐘最後確認', text: '確認去回程台鐵區間車確切時刻（留意小站班距）', checked: false },
        { id: 'c22', group: '5. 出發前 10 分鐘最後確認', text: '按「📤 分享」告知家人當日目標路線與預計返家時間', checked: false }
    ];
}

function loadChecklist() {
    try {
        const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length) return parsed;
        }
    } catch { /* ignore */ }
    return getDefaultChecklist();
}
function saveChecklist(items) {
    localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(items));
}

function injectPlanStyles() {
    if (document.getElementById('tlPlanScopedStyles')) return;
    const style = document.createElement('style');
    style.id = 'tlPlanScopedStyles';
    style.textContent = `
      /* 上半部三卡滑動輪播 */
      .tl-hero-wrap { padding: 0.625rem 0.75rem 0.25rem; }
      .tl-hero-carousel {
        display: flex;
        overflow-x: auto;
        scroll-snap-type: x mandatory;
        scroll-behavior: smooth;
        gap: 0.75rem;
        scrollbar-width: none;
        -ms-overflow-style: none;
      }
      .tl-hero-carousel::-webkit-scrollbar { display: none; }
      .tl-hero-card {
        flex: 0 0 100%;
        scroll-snap-align: center;
        box-sizing: border-box;
        background: #ffffff;
        border-radius: 1rem;
        padding: 0.875rem 1rem;
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
        border: 1px solid #e2e8f0;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        min-height: 12.2rem;
      }
      .tl-hero-head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
      .tl-hero-head h2 { margin: 0; font-size: 1.15rem; font-weight: 800; color: #0f172a; }
      .tl-hero-pill { background: #f1f5f9; color: #475569; font-size: 0.78rem; font-weight: 700; padding: 0.2rem 0.65rem; border-radius: 999px; }
      .tl-hero-sub { font-size: 0.82rem; color: #64748b; margin: 0.2rem 0 0.5rem; }
      .tl-hero-row { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; padding: 0.22rem 0; font-size: 0.94rem; color: #1e293b; }
      .tl-hero-row strong { font-weight: 800; color: #0f172a; text-align: right; }
      .tl-hero-row strong.accent-blue { color: #2563eb; }
      .tl-hero-row strong.accent-green { color: #15803d; }
      .tl-hero-row strong.accent-amber { color: #b45309; }

      .tl-bar-row { display: grid; grid-template-columns: 4.6rem 5.4rem 1fr; align-items: center; gap: 0.5rem; padding: 0.35rem 0; font-size: 0.9rem; }
      .tl-bar-label { font-weight: 700; color: #1e293b; }
      .tl-bar-val { font-weight: 800; text-align: right; font-variant-numeric: tabular-nums; }
      .tl-bar-track { height: 0.65rem; background: #e2e8f0; border-radius: 999px; overflow: hidden; }
      .tl-bar-fill { height: 100%; border-radius: 999px; transition: width 0.25s ease; }
      .tl-bar-fill.teal { background: linear-gradient(90deg, #10b981, #059669); }
      .tl-bar-fill.blue { background: linear-gradient(90deg, #3b82f6, #2563eb); }
      .tl-bar-fill.amber { background: linear-gradient(90deg, #f59e0b, #d97706); }

      .tl-hero-add-card { align-items: center; justify-content: center; text-align: center; cursor: pointer; gap: 0.45rem; }
      .tl-hero-add-card:active { background: #f8fafc; }
      .tl-dashed-plus { width: 3.75rem; height: 3.75rem; border-radius: 0.95rem; border: 2px dashed #6ee7b7; background: #ecfdf5; display: flex; align-items: center; justify-content: center; position: relative; }
      .tl-dashed-plus-badge { width: 1.65rem; height: 1.65rem; border-radius: 999px; background: #10b981; color: #fff; font-size: 1.25rem; font-weight: 800; display: flex; align-items: center; justify-content: center; line-height: 1; }
      .tl-hero-dots { display: flex; justify-content: center; align-items: center; gap: 0.45rem; padding: 0.45rem 0 0.25rem; }
      .tl-hero-dot { width: 0.48rem; height: 0.48rem; border-radius: 999px; border: none; padding: 0; background: #94a3b8; cursor: pointer; transition: all 0.2s ease; }
      .tl-hero-dot.active { background: #2563eb; transform: scale(1.15); }

      .date-nav { padding: 0.45rem 0.625rem; gap: 0.35rem; }
      .date-nav button { border-radius: 999px; padding: 0.35rem 0.75rem; font-weight: 700; }
      .date-nav button.active { background: #ffffff; color: #2563eb; box-shadow: 0 1px 3px rgba(0,0,0,0.12); }

      .day-header { flex-wrap: wrap; gap: 0.35rem; }
      .tl-day-pills { display: inline-flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 0.3rem; }
      .tl-day-pill-green { background: #dcfce7; color: #15803d; padding: 0.15rem 0.5rem; border-radius: 999px; font-size: 0.76rem; font-weight: 800; }
      .tl-day-pill-blue { background: #dbeafe; color: #1d4ed8; padding: 0.15rem 0.5rem; border-radius: 999px; font-size: 0.76rem; font-weight: 800; }
      .tl-day-pill-amber { background: #fef3c7; color: #b45309; padding: 0.15rem 0.5rem; border-radius: 999px; font-size: 0.76rem; font-weight: 800; font-variant-numeric: tabular-nums; }

      .storage-meter { flex-wrap: wrap; gap: 0.375rem; margin-top: 0.45rem; padding-top: 0.45rem; border-top: 1px solid #f1f5f9; }
      .cal-day { position: relative; }
      .cal-day.has-plan::before { content: ''; position: absolute; top: 0.25rem; right: 0.28rem; width: 0.375rem; height: 0.375rem; border-radius: 999px; background: #f97316; }
      .tl-next-banner { display: none; margin: 0.5rem 0.75rem 0; padding: 0.625rem 0.875rem; border-radius: 0.75rem; background: linear-gradient(135deg, #ecfdf5, #f0fdf4); border: 1px solid #86efac; color: #14532d; font-size: 0.875rem; font-weight: 700; align-items: center; justify-content: space-between; gap: 0.5rem; cursor: pointer; }
      .tl-next-banner.show { display: flex; }

      .tl-plan-card { margin: 0.5rem 0.75rem 0.75rem; background: #ffffff; border: 1px solid #cbd5e1; border-left: 4px solid #15803d; border-radius: 0.875rem; box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05); overflow: hidden; }
      .tl-plan-head { padding: 0.75rem 0.875rem; background: #f0fdf4; cursor: pointer; display: flex; align-items: flex-start; justify-content: space-between; gap: 0.5rem; }
      .tl-plan-title { font-size: 0.96rem; font-weight: 800; color: #14532d; line-height: 1.35; }
      .tl-plan-sub { font-size: 0.8rem; color: #475569; margin-top: 0.25rem; line-height: 1.4; }
      .tl-plan-badge { flex-shrink: 0; background: #dcfce7; color: #166534; font-size: 0.75rem; font-weight: 700; padding: 0.2rem 0.5rem; border-radius: 999px; }
      .tl-plan-body { padding: 0.625rem 0.75rem 0.75rem; border-top: 1px solid #e2e8f0; }
      .tl-plan-card.collapsed .tl-plan-body { display: none; }
      .tl-plan-actions { display: flex; flex-wrap: wrap; gap: 0.375rem; margin-bottom: 0.55rem; }
      .tl-plan-btn { border: 1px solid #cbd5e1; background: #f8fafc; color: #1e293b; border-radius: 0.5rem; padding: 0.35rem 0.6rem; font-size: 0.8rem; font-weight: 700; cursor: pointer; }
      .tl-plan-btn.primary { background: #15803d; border-color: #15803d; color: #fff; }
      .tl-plan-btn.blue { background: #eff6ff; border-color: #bfdbfe; color: #1d4ed8; }
      .tl-plan-btn.amber { background: #fffbeb; border-color: #fde68a; color: #b45309; }
      .tl-fare-bar { background: #fff7ed; border: 1px solid #fed7aa; color: #9a3412; border-radius: 0.5rem; padding: 0.52rem 0.65rem; font-size: 0.82rem; font-weight: 700; line-height: 1.48; font-variant-numeric: tabular-nums; }
      .tl-plan-fare-summary { margin-bottom: 0.55rem; }
      .tl-plan-note { background: #fffbeb; border: 1px solid #fde68a; color: #78350f; border-radius: 0.5rem; padding: 0.5rem 0.625rem; font-size: 0.82rem; line-height: 1.45; margin-bottom: 0.625rem; }
      .tl-stop-list { display: flex; flex-direction: column; gap: 0.5rem; }
      .tl-stop-item { display: flex; align-items: flex-start; gap: 0.5rem; padding: 0.5rem; border-radius: 0.625rem; background: #f8fafc; border: 1px solid #e2e8f0; }
      .tl-stop-item.is-done { background: #f0fdf4; border-color: #bbf7d0; }
      .tl-stop-check { flex-shrink: 0; width: 1.5rem; height: 1.5rem; border-radius: 999px; border: 2px solid #94a3b8; background: #fff; color: #fff; font-size: 0.8rem; font-weight: 800; display: flex; align-items: center; justify-content: center; cursor: pointer; margin-top: 0.1rem; }
      .tl-stop-item.is-done .tl-stop-check { background: #16a34a; border-color: #16a34a; }
      .tl-stop-main { flex: 1; min-width: 0; }
      .tl-stop-top { display: flex; align-items: center; flex-wrap: wrap; gap: 0.35rem; font-weight: 700; color: #0f172a; font-size: 0.9rem; }
      .tl-stop-time { color: #15803d; font-variant-numeric: tabular-nums; }
      .tl-stop-item.is-done .tl-stop-name { text-decoration: line-through; color: #64748b; }
      .tl-stop-pill { display: inline-block; margin-top: 0.25rem; padding: 0.15rem 0.45rem; border-radius: 0.375rem; background: #e0f2fe; color: #0369a1; font-size: 0.78rem; font-weight: 600; line-height: 1.35; }
      .tl-stop-note { font-size: 0.8rem; color: #475569; margin-top: 0.25rem; line-height: 1.4; }
      .tl-stop-tags { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-top: 0.25rem; }
      .tl-mini-tag { font-size: 0.72rem; padding: 0.1rem 0.42rem; border-radius: 999px; font-weight: 700; line-height: 1.35; }
      .tl-mini-tag.remind { background: #fef3c7; color: #92400e; }
      .tl-mini-tag.photo { background: #dbeafe; color: #1d4ed8; }
      .tl-mini-tag.fare-auto { background: #dcfce7; color: #166534; font-variant-numeric: tabular-nums; }
      .tl-mini-tag.fare-manual { background: #ffedd5; color: #c2410c; font-variant-numeric: tabular-nums; }
      .tl-stop-cam { flex-shrink: 0; border: 1px solid #bfdbfe; background: #eff6ff; color: #1d4ed8; border-radius: 0.5rem; padding: 0.35rem 0.5rem; font-size: 0.8rem; font-weight: 700; cursor: pointer; }

      /* 單站試算提示列 */
      .tl-fare-hint {
        margin-top: 0.35rem;
        padding: 0.38rem 0.55rem;
        border-radius: 0.45rem;
        font-size: 0.78rem;
        line-height: 1.4;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.35rem;
      }
      .tl-fare-hint.auto { background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534; }
      .tl-fare-hint.manual { background: #fff7ed; border: 1px solid #fed7aa; color: #9a3412; }
      .tl-fare-hint.missing { background: #f1f5f9; border: 1px solid #cbd5e1; color: #475569; }
      .tl-fare-hint.none { display: none; }
      .tl-fare-hint-btn {
        border: 1px solid currentColor;
        background: #fff;
        color: inherit;
        border-radius: 999px;
        padding: 0.12rem 0.48rem;
        font-size: 0.73rem;
        font-weight: 700;
        cursor: pointer;
      }

      /* 同行票種卡片 */
      .tl-party-box {
        background: #f0fdf4;
        border: 1px solid #bbf7d0;
        border-radius: 0.75rem;
        padding: 0.75rem;
        display: flex;
        flex-direction: column;
        gap: 0.55rem;
      }
      .tl-party-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 0.45rem;
      }
      .tl-party-grid .tl-field label { font-size: 0.78rem; }
      .tl-party-grid .tl-field input { text-align: center; padding: 0.48rem 0.35rem; }

      /* 多張照片網格與單張刪除按鈕 */
      .tl-photo-head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.5rem; }
      .tl-photo-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.55rem; }
      .tl-photo-card { position: relative; border-radius: 0.65rem; overflow: hidden; border: 1px solid #cbd5e1; background: #f8fafc; aspect-ratio: 4 / 3; }
      .tl-photo-card img { width: 100%; height: 100%; object-fit: cover; display: block; cursor: zoom-in; }
      .tl-photo-del { position: absolute; top: 0.35rem; right: 0.35rem; width: 1.75rem; height: 1.75rem; border-radius: 999px; border: 1.5px solid rgba(255, 255, 255, 0.9); background: rgba(220, 38, 38, 0.92); color: #fff; font-size: 0.85rem; font-weight: 800; display: flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 2px 5px rgba(0, 0, 0, 0.25); }
      .tl-photo-idx { position: absolute; left: 0.35rem; bottom: 0.35rem; background: rgba(15, 23, 42, 0.68); color: #fff; font-size: 0.72rem; font-weight: 700; padding: 0.1rem 0.42rem; border-radius: 999px; }
      .tl-thumb-wrap { position: relative; flex-shrink: 0; }
      .tl-thumb-badge { position: absolute; right: 0.2rem; bottom: 0.2rem; background: rgba(15, 23, 42, 0.8); color: #fff; font-size: 0.68rem; font-weight: 800; padding: 0.08rem 0.35rem; border-radius: 999px; line-height: 1.2; }

      .tl-viewer-modal { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.88); display: none; flex-direction: column; align-items: center; justify-content: center; z-index: 1300; padding: 1rem; }
      .tl-viewer-modal.open { display: flex; }
      .tl-viewer-modal img { max-width: 100%; max-height: 82vh; border-radius: 0.5rem; object-fit: contain; }

      .tl-plan-wrap { padding: 0.875rem; padding-bottom: 5rem; display: flex; flex-direction: column; gap: 0.75rem; }
      .tl-plan-toolbar { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
      .tl-plan-bigbtn { border: 1px solid #cbd5e1; background: #ffffff; color: #0f172a; border-radius: 0.75rem; padding: 0.75rem 0.625rem; font-size: 0.9rem; font-weight: 700; cursor: pointer; text-align: center; }
      .tl-plan-bigbtn.green { background: #15803d; border-color: #15803d; color: #fff; }
      .tl-plan-bigbtn.soft-green { background: #ecfdf5; border-color: #86efac; color: #166534; }
      .tl-notify-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 0.75rem; padding: 0.65rem 0.85rem; display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; font-size: 0.85rem; color: #334155; }
      .tl-plan-list-item { background: #fff; border: 1px solid #e2e8f0; border-left: 4px solid #15803d; border-radius: 0.75rem; padding: 0.75rem; }
      .tl-plan-list-date { font-size: 0.82rem; font-weight: 800; color: #15803d; margin-bottom: 0.2rem; }
      .tl-tpl-bar { display: flex; flex-wrap: wrap; gap: 0.5rem; }
      .tl-edit-section { background: #fff; border: 1px solid #e2e8f0; border-radius: 0.75rem; padding: 0.75rem; display: flex; flex-direction: column; gap: 0.625rem; overflow: hidden; }
      .tl-field { display: block; width: 100%; max-width: 100%; min-width: 0; overflow: hidden; }
      .tl-field label { display: block; font-size: 0.82rem; font-weight: 700; color: #334155; margin-bottom: 0.25rem; }
      .tl-field input, .tl-field select, .tl-field textarea {
        width: 100%;
        min-width: 0;
        max-width: 100%;
        box-sizing: border-box;
        padding: 0.55rem 0.65rem;
        border: 1px solid #cbd5e1;
        border-radius: 0.5rem;
        font-size: 0.95rem;
        line-height: 1.4;
        background: #fff;
        color: #0f172a;
      }
      .tl-field input[type="time"],
      .tl-field input[type="date"] {
        -webkit-appearance: none;
        appearance: none;
        display: flex;
        align-items: center;
        width: 100%;
        max-width: 100%;
        min-width: 0;
        height: 2.6rem;
        padding: 0 0.65rem;
        box-sizing: border-box;
        text-align: left;
      }
      .tl-field input[type="time"]::-webkit-date-and-time-value,
      .tl-field input[type="date"]::-webkit-date-and-time-value {
        text-align: left;
      }
      .tl-field textarea { min-height: 5.5rem; line-height: 1.5; resize: vertical; }
      .tl-stop-editor { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 0.75rem; padding: 0.7rem; display: flex; flex-direction: column; gap: 0.55rem; overflow: hidden; }
      .tl-stop-editor-row { display: flex; flex-direction: column; gap: 0.55rem; }
      .tl-chip-row { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-top: 0.3rem; }
      .tl-chip { border: 1px solid #cbd5e1; background: #fff; color: #334155; border-radius: 999px; padding: 0.2rem 0.55rem; font-size: 0.75rem; cursor: pointer; }
      .tl-chip:active { background: #e2e8f0; }
      .tl-stop-editor-foot { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.35rem; padding-top: 0.35rem; border-top: 1px dashed #cbd5e1; }

      /* 裝備清單與票價表共用 Bottom Sheet */
      .tl-chk-modal { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55); display: none; align-items: flex-end; justify-content: center; z-index: 1200; }
      .tl-chk-modal.open { display: flex; }
      .tl-chk-sheet { background: #fff; width: 100%; max-width: 560px; max-height: 88vh; border-radius: 1.125rem 1.125rem 0 0; display: flex; flex-direction: column; overflow: hidden; }
      .tl-chk-head { padding: 0.875rem 1rem; border-bottom: 1px solid #e2e8f0; display: flex; align-items: center; justify-content: space-between; background: #f0fdf4; gap: 0.5rem; }
      .tl-chk-body { padding: 0.75rem 1rem; overflow-y: auto; flex: 1; }
      .tl-chk-group { font-size: 0.86rem; font-weight: 800; color: #166534; margin: 0.75rem 0 0.35rem; }
      .tl-chk-item { display: flex; align-items: flex-start; gap: 0.55rem; padding: 0.45rem 0; border-bottom: 1px solid #f1f5f9; font-size: 0.9rem; cursor: pointer; }
      .tl-chk-item input { width: 1.15rem; height: 1.15rem; margin-top: 0.1rem; accent-color: #15803d; }
      .tl-chk-item.checked span { text-decoration: line-through; color: #94a3b8; }
      .tl-chk-foot { padding: 0.75rem 1rem; border-top: 1px solid #e2e8f0; display: flex; flex-wrap: wrap; gap: 0.45rem; background: #f8fafc; }

      /* 票價表編輯列 */
      .tl-ft-row {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 0.65rem;
        padding: 0.6rem;
        margin-bottom: 0.55rem;
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
      }
      .tl-ft-row.is-focus { border-color: #2563eb; background: #eff6ff; box-shadow: 0 0 0 2px rgba(37,99,235,0.15); }
      .tl-ft-row-head { display: flex; align-items: center; justify-content: space-between; gap: 0.4rem; font-size: 0.9rem; font-weight: 800; color: #0f172a; }
      .tl-ft-inputs { display: grid; grid-template-columns: 1fr 1fr; gap: 0.45rem; }
      .tl-ft-inputs input {
        width: 100%;
        box-sizing: border-box;
        padding: 0.42rem 0.5rem;
        border: 1px solid #cbd5e1;
        border-radius: 0.45rem;
        font-size: 0.9rem;
        background: #fff;
      }
      .tl-ft-label { display: block; font-size: 0.74rem; color: #475569; font-weight: 700; margin-bottom: 0.2rem; }
      .tl-ft-foot { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; font-size: 0.8rem; color: #334155; }
      .tl-ft-badge { font-size: 0.7rem; background: #dbeafe; color: #1d4ed8; padding: 0.08rem 0.4rem; border-radius: 999px; font-weight: 700; }
      @media (min-width: 768px) {
        .tl-plan-card { grid-column: 1 / -1; }
      }
    `;
    document.head.appendChild(style);
}

function buildShareText(plan) {
    const fareTable = getMergedFareTable();
    const party = normalizeParty(plan.party || loadDefaultParty());
    const fareSum = calcPlanFare(plan);
    const lines = [
        `📅 【${formatDayHeader(plan.date)} 行程報備】`,
        `⛰️ ${plan.title || '未命名行程'}`
    ];
    if (plan.routeInfo) lines.push(`📏 路線：${plan.routeInfo}`);
    if (plan.transportSummary) lines.push(`🚆 交通：${plan.transportSummary}`);
    lines.push(`👥 同行：${formatPartyLabel(party)}`);
    if (fareSum.hasAny) {
        lines.push(`💰 預估費用：車資 ${formatMoney(fareSum.transport)}｜其他 ${formatMoney(fareSum.other)}｜合計 ${formatMoney(fareSum.total)}`);
    }
    lines.push('');
    (plan.stops || []).forEach((s) => {
        const meta = getStopMeta(s.type);
        const fRes = computeStopFare(s, fareTable, party);
        const tr = [s.transport, s.trainNo].filter(Boolean).join(' · ');
        const fLabel = fRes.amount !== null
            ? `${isTransportStop(s.type) ? '車資' : '費用'} ${formatMoney(fRes.amount)}${fRes.source === 'auto' ? '(試算)' : ''}`
            : '';
        const detail = [tr, fLabel].filter(Boolean).join(' · ');
        lines.push(`${s.time || '--:--'} ${meta.icon} ${s.title}${detail ? `（${detail}）` : ''}`);
        if (s.note) lines.push(`   ↳ ${s.note}`);
    });
    if (plan.notes) {
        lines.push('');
        lines.push(`💡 備註：${plan.notes}`);
    }
    return lines.join('\n');
}

async function sharePlanText(plan) {
    const text = buildShareText(plan);
    if (navigator.share) {
        try {
            await navigator.share({ title: plan.title || '行程報備', text });
            return;
        } catch (err) {
            if (err && err.name === 'AbortError') return;
        }
    }
    try {
        await navigator.clipboard.writeText(text);
        alert('已複製今日行程文字，直接貼到 LINE 即可傳給家人！');
    } catch {
        prompt('請複製以下行程文字傳給家人：', text);
    }
}

function escapeIcsText(s) {
    return String(s || '')
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r?\n/g, '\\n');
}

function exportPlanToICS(plan) {
    const datePart = (plan.date || toDateStr(new Date())).replace(/-/g, '');
    const stops = (plan.stops || []).filter((s) => s.time);
    if (!stops.length) {
        alert('此行程尚未設定任何站點時間，請先編輯並填入時間。');
        return;
    }

    const fareTable = getMergedFareTable();
    const party = normalizeParty(plan.party || loadDefaultParty());
    const nowStamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//AIRA_PWA//TravelPlan//ZH',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH'
    ];

    stops.forEach((s, idx) => {
        const [hh, mm] = (s.time || '08:00').split(':').map((n) => pad(Number(n) || 0));
        const startMin = Number(hh) * 60 + Number(mm);
        const endMin = Math.min(startMin + 30, 23 * 60 + 59);
        const endHH = pad(Math.floor(endMin / 60));
        const endMM = pad(endMin % 60);
        const meta = getStopMeta(s.type);
        const fRes = computeStopFare(s, fareTable, party);
        const descParts = [
            plan.title ? `行程：${plan.title}` : '',
            s.transport || s.trainNo ? `交通：${[s.transport, s.trainNo].filter(Boolean).join(' ')}` : '',
            fRes.amount !== null ? `${isTransportStop(s.type) ? '車資' : '費用'}：${formatMoney(fRes.amount)}${fRes.detail ? `（${fRes.detail}）` : ''}` : '',
            s.note ? `備註：${s.note}` : ''
        ].filter(Boolean);

        lines.push('BEGIN:VEVENT');
        lines.push(`UID:${plan.id || datePart}_${idx}@aira-pwa`);
        lines.push(`DTSTAMP:${nowStamp}`);
        lines.push(`DTSTART:${datePart}T${hh}${mm}00`);
        lines.push(`DTEND:${datePart}T${endHH}${endMM}00`);
        lines.push(`SUMMARY:${escapeIcsText(`${meta.icon} ${s.title}`)}`);
        if (descParts.length) lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);
        lines.push(`LOCATION:${escapeIcsText(s.title)}`);

        const remind = Number(s.remindBefore || 0);
        if (remind > 0) {
            lines.push('BEGIN:VALARM');
            lines.push('ACTION:DISPLAY');
            lines.push(`DESCRIPTION:${escapeIcsText(`即將出發：${s.title} (${s.time})`)}`);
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
    a.download = `AIRAC行程_${plan.date}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    alert(`已產生「${plan.date}」行事曆提醒檔！\n打開下載的 .ics 檔加入手機行事曆後，即使鎖屏或在山中沒網路也會準時響鈴提醒。`);
}

function detectLocationText() {
    return new Promise((resolve) => {
        if (!navigator.geolocation) return resolve('');
        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                const { latitude, longitude } = pos.coords;
                const coordStr = `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
                if (!navigator.onLine) return resolve(`GPS: ${coordStr}`);
                try {
                    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&accept-language=zh-TW`;
                    const res = await fetch(url);
                    if (!res.ok) return resolve(`GPS: ${coordStr}`);
                    const data = await res.json();
                    const a = data.address || {};
                    const parts = [a.city || a.county, a.suburb || a.town || a.city_district, a.road || a.attraction].filter(Boolean);
                    resolve(parts.length ? parts.join(' ') : `GPS: ${coordStr}`);
                } catch {
                    resolve(`GPS: ${coordStr}`);
                }
            },
            () => resolve(''),
            { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
        );
    });
}

async function exportPhotosToDevice(items) {
    const validPhotos = [];
    items.forEach((r) => {
        if (!r) return;
        const ts = (r.timestamp || toDateTimeLocal(new Date())).replace(/[:T-]/g, '');
        getRecordPhotos(r).forEach((dataUrl, pIdx) => {
            validPhotos.push({
                dataUrl,
                filename: `AIRA_${ts}_${validPhotos.length + 1}_${pIdx + 1}.jpg`
            });
        });
    });

    if (!validPhotos.length) {
        alert('沒有可匯出的照片');
        return false;
    }

    const files = validPhotos.map((p) => dataUrlToFile(p.dataUrl, p.filename));

    if (navigator.canShare && navigator.canShare({ files })) {
        try {
            await navigator.share({ files, title: `旅遊照片 (${files.length} 張)` });
            return true;
        } catch (err) {
            if (err.name === 'AbortError') return false;
        }
    }

    for (let i = 0; i < files.length; i++) {
        const a = document.createElement('a');
        a.href = validPhotos[i].dataUrl;
        a.download = files[i].name;
        a.click();
        if (files.length > 1) await new Promise((r) => setTimeout(r, 300));
    }
    return true;
}

export async function mount(container, { openModuleSwitcher }) {
    injectPlanStyles();

    container.innerHTML = `
    <section id="tlListView" class="view active">
      <header class="topbar">
        <button class="icon-btn" id="tlMenu" title="切換功能模組">☰</button>
        <div class="topbar-title" id="tlTopbarTitle">${escapeHtml(getModuleName('travel-log', '旅遊'))}</div>
        <div class="topbar-right">
          <button class="icon-btn" id="tlSearchBtn" title="搜尋">🔍</button>
        </div>
      </header>

      <div id="tlStorageAlert" class="storage-alert">
        <span id="tlStorageAlertMsg">⚠️ 儲存空間即將用盡</span>
        <button type="button" id="tlAlertCleanBtn">立即清理</button>
      </div>

      <div id="tlBatchBar" class="batch-bar">
        <span id="tlBatchCount">已選 0 筆</span>
        <div style="display:flex;gap:0.375rem;">
          <button type="button" id="tlBatchAll" style="background:#374151;color:#fff;">全選</button>
          <button type="button" id="tlBatchSave" style="background:#2563eb;color:#fff;">存入手機</button>
          <button type="button" id="tlBatchDel" style="background:#dc2626;color:#fff;">刪除</button>
          <button type="button" id="tlBatchCancel" style="background:#6b7280;color:#fff;">完成</button>
        </div>
      </div>

      <div id="tlSearchBar" class="search-bar">
        <input type="search" id="tlSearchInput" placeholder="搜尋出旅地點、行程或隨手記事..." />
      </div>

      <!-- 上半部三張滑動卡片 -->
      <div class="tl-hero-wrap">
        <div id="tlHeroCarousel" class="tl-hero-carousel">
          <!-- 第 1 張：出旅足跡 -->
          <div class="tl-hero-card">
            <div>
              <div class="tl-hero-head">
                <h2 id="tlHeroTitle1">出旅足跡</h2>
                <span class="tl-hero-pill" id="tlMonthTag"></span>
              </div>
              <div class="tl-hero-sub" id="tlRange"></div>
              <div class="tl-hero-row"><span>出旅天數</span><strong class="accent-green" id="tlStatDays">0 天</strong></div>
              <div class="tl-hero-row"><span>造訪地點</span><strong class="accent-blue" id="tlStatPlaces">0 處</strong></div>
              <div class="tl-hero-row"><span>車資費用</span><strong class="accent-amber" id="tlStatFare">尚未填寫</strong></div>
              <div class="tl-hero-row" style="align-items:flex-start;">
                <span style="flex-shrink:0;">主要地點</span>
                <strong id="tlStatTopPlaces" style="line-height:1.35;">尚無紀錄</strong>
              </div>
            </div>
            <div class="storage-meter">
              <span id="tlStorageInfo" style="font-size:0.76rem;">本機空間偵測中...</span>
              <div style="display:flex;flex-wrap:wrap;gap:0.35rem;">
                <button type="button" id="tlOpenPlans" class="clean-link" style="color:#15803d;border-color:#86efac;background:#f0fdf4;">🗓️ 行程</button>
                <button type="button" id="tlOpenChecklist" class="clean-link">🎒 裝備</button>
                <button type="button" id="tlOpenExport" class="clean-link">📥 匯出</button>
                <button type="button" id="tlToggleBatch" class="clean-link">🧹 整理</button>
              </div>
            </div>
          </div>

          <!-- 第 2 張：出旅進度條 -->
          <div class="tl-hero-card">
            <div>
              <div class="tl-hero-head">
                <h2>出旅進度</h2>
                <span class="tl-hero-pill" id="tlProgressTag">統計</span>
              </div>
              <div class="tl-hero-sub" id="tlProgressRange"></div>
              <div class="tl-bar-row">
                <span class="tl-bar-label">預定行程</span>
                <span class="tl-bar-val" style="color:#059669;" id="tlBarPlansText">0 趟</span>
                <div class="tl-bar-track"><div class="tl-bar-fill teal" id="tlBarPlansFill" style="width:0%;"></div></div>
              </div>
              <div class="tl-bar-row">
                <span class="tl-bar-label">走訪站點</span>
                <span class="tl-bar-val" style="color:#2563eb;" id="tlBarStopsText">0 / 0 站</span>
                <div class="tl-bar-track"><div class="tl-bar-fill blue" id="tlBarStopsFill" style="width:0%;"></div></div>
              </div>
              <div class="tl-bar-row">
                <span class="tl-bar-label">行前裝備</span>
                <span class="tl-bar-val" style="color:#d97706;" id="tlBarGearText">0 / 22 項</span>
                <div class="tl-bar-track"><div class="tl-bar-fill amber" id="tlBarGearFill" style="width:0%;"></div></div>
              </div>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:0.4rem;margin-top:0.35rem;">
              <button type="button" id="tlCard2ManageBtn" class="tl-plan-btn primary">🗓️ 管理全部行程</button>
              <button type="button" id="tlCard2GearBtn" class="tl-plan-btn">🎒 檢查裝備</button>
            </div>
          </div>

          <!-- 第 3 張：新增行程預定快捷卡 -->
          <div class="tl-hero-card tl-hero-add-card" id="tlHeroQuickAddCard">
            <div class="tl-dashed-plus">
              <div class="tl-dashed-plus-badge">＋</div>
            </div>
            <div style="font-size:1.08rem;font-weight:800;color:#0f172a;">新增行程預定</div>
            <div style="font-size:0.84rem;color:#64748b;">規劃出旅地點、交通班次與多條件車資試算</div>
          </div>
        </div>

        <div class="tl-hero-dots" id="tlHeroDots">
          <button type="button" class="tl-hero-dot active" data-idx="0" aria-label="出旅足跡"></button>
          <button type="button" class="tl-hero-dot" data-idx="1" aria-label="出旅進度"></button>
          <button type="button" class="tl-hero-dot" data-idx="2" aria-label="新增行程預定"></button>
        </div>
      </div>

      <!-- 藍色控制條 -->
      <div class="date-nav">
        <button id="tlPrev" title="往前一天或一個月">◀</button>
        <button id="tlDayBtn">單日</button>
        <button id="tlAll" class="active">本月全部</button>
        <button id="tlNavPlanLink" title="行程預定管理">行程管理</button>
        <button id="tlOpenCal" title="開啟日曆選擇特定日期">📅</button>
        <button id="tlNext" title="往後一天或一個月">▶</button>
      </div>

      <div id="tlNextStopBanner" class="tl-next-banner"></div>

      <main id="tlTimeline" class="timeline"></main>

      <nav class="bottom-bar">
        <button class="nav-item" id="tlNavMenu"><span class="ico">🗂️</span><span>模組</span></button>
        <button class="nav-item" id="tlNavAll"><span class="ico">🗺️</span><span>本月</span></button>
        <button class="nav-item primary" id="tlNavAdd"><span class="ico">＋</span><span>新增</span></button>
        <button class="nav-item" id="tlNavToday"><span class="ico">📅</span><span>今天</span></button>
        <button class="nav-item" id="tlNavSearch"><span class="ico">🔍</span><span>搜尋</span></button>
      </nav>
    </section>

    <section id="tlPlanListView" class="view">
      <header class="topbar">
        <button class="icon-btn" id="tlPlanBack">←</button>
        <div class="topbar-title">行程預定管理</div>
        <button class="pill-btn" id="tlPlanAddTop">＋新增</button>
      </header>
      <div class="tl-plan-wrap">
        <div class="tl-plan-toolbar">
          <button type="button" class="tl-plan-bigbtn green" id="tlPlanNewBtn">＋ 新增單日行程</button>
          <button type="button" class="tl-plan-bigbtn soft-green" id="tlPlanLoadSpring">🌸 載入春節 7 日企劃</button>
          <button type="button" class="tl-plan-bigbtn" id="tlPlanImportBtn">📥 匯入 JSON 行程</button>
          <button type="button" class="tl-plan-bigbtn" id="tlPlanExportBtn">📤 匯出全部行程</button>
        </div>
        <button type="button" class="tl-plan-bigbtn" id="tlPlanFareTableBtn" style="background:#eff6ff;border-color:#bfdbfe;color:#1d4ed8;">🎫 管理台鐵票價表（TPASS 適用／全票／半票）</button>
        <input type="file" id="tlPlanFileInput" accept="application/json,.json" style="display:none;" />

        <div class="tl-notify-card">
          <div>
            <strong>🔔 開啟 App 前景時間提醒</strong>
            <div style="font-size:0.78rem;color:#64748b;margin-top:0.15rem;">離線／鎖屏請用單日卡片的「行事曆提醒」最穩妥</div>
          </div>
          <button type="button" id="tlToggleNotify" class="tl-plan-btn">未開啟</button>
        </div>

        <div id="tlPlanListContainer" style="display:flex;flex-direction:column;gap:0.65rem;"></div>
      </div>
    </section>

    <section id="tlPlanEditView" class="view">
      <header class="topbar">
        <button class="icon-btn" id="tlPlanEditCancel">✕</button>
        <div class="topbar-title" id="tlPlanEditTitle">新增行程預定</div>
        <button class="pill-btn" id="tlPlanEditSave">儲存</button>
      </header>
      <div class="tl-plan-wrap">
        <div class="tl-tpl-bar">
          <button type="button" class="tl-plan-btn primary" id="tlTplHike">🥾 套用低山健行 5 站範本</button>
          <button type="button" class="tl-plan-btn blue" id="tlTplDayTrip">🚃 套用輕鬆一日遊範本</button>
        </div>

        <div class="tl-edit-section">
          <div class="tl-field">
            <label for="tlPE_Date">預定日期</label>
            <input type="date" id="tlPE_Date" />
          </div>
          <div class="tl-field">
            <label for="tlPE_Title">行程標題</label>
            <input type="text" id="tlPE_Title" placeholder="例如：【Day 2 除夕】山佳→大榕樹→鶯歌" />
          </div>
          <div class="tl-field">
            <label for="tlPE_Route">路線資訊（步程 / 距離 / 海拔）</label>
            <input type="text" id="tlPE_Route" placeholder="例如：A進B出約 3 小時 · 7.6 km · 海拔 375m" />
          </div>
          <div class="tl-field">
            <label for="tlPE_Transport">主交通摘要</label>
            <input type="text" id="tlPE_Transport" placeholder="例如：台鐵區間車 (TPASS 適用)" />
          </div>
          <div class="tl-field">
            <label for="tlPE_Notes">路線亮點與行前提醒</label>
            <textarea id="tlPE_Notes" placeholder="例如：林間岔路多留意軌跡、山頂風大帶防風外套..."></textarea>
          </div>
        </div>

        <!-- 同行票種與 TPASS 計價設定 -->
        <div class="tl-party-box">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
            <strong style="font-size:0.9rem;color:#14532d;">👥 同行人數與票種計價</strong>
            <button type="button" class="tl-plan-btn blue" id="tlPE_OpenFareModal">🎫 編輯票價表</button>
          </div>
          <div class="tl-field">
            <label for="tlPE_TpassMode">TPASS 計價模式</label>
            <select id="tlPE_TpassMode">
              <option value="payg">一般刷卡／TPASS 2.0+ 常客優惠（先計單程票價）</option>
              <option value="monthly">TPASS 月票（適用區間單程計 $0）</option>
            </select>
          </div>
          <div class="tl-party-grid">
            <div class="tl-field">
              <label for="tlPE_TpassCount">TPASS 人數</label>
              <input type="number" min="0" step="1" inputmode="numeric" id="tlPE_TpassCount" />
            </div>
            <div class="tl-field">
              <label for="tlPE_AdultCount">全票人數</label>
              <input type="number" min="0" step="1" inputmode="numeric" id="tlPE_AdultCount" />
            </div>
            <div class="tl-field">
              <label for="tlPE_HalfCount">半票人數</label>
              <input type="number" min="0" step="1" inputmode="numeric" id="tlPE_HalfCount" />
            </div>
          </div>
          <div class="tl-chip-row" style="margin-top:0;">
            <button type="button" class="tl-chip party-preset" data-mode="monthly" data-tp="1" data-ad="0" data-hf="0">1人(TPASS月票)</button>
            <button type="button" class="tl-chip party-preset" data-mode="payg" data-tp="0" data-ad="1" data-hf="0">1人(全票)</button>
            <button type="button" class="tl-chip party-preset" data-mode="monthly" data-tp="1" data-ad="1" data-hf="0">2人(1月票+1全票)</button>
            <button type="button" class="tl-chip party-preset" data-mode="payg" data-tp="0" data-ad="2" data-hf="0">2人(全票)</button>
            <button type="button" class="tl-chip" id="tlPE_SaveDefaultParty" style="color:#15803d;border-color:#86efac;">★ 設為預設同行</button>
          </div>
          <div id="tlPE_PartyHint" style="font-size:0.78rem;color:#166534;line-height:1.4;"></div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;padding:0 0.25rem;">
          <strong style="font-size:0.95rem;color:#0f172a;">📍 細緻時間軸節點（留白自動查表，輸入則手動覆寫）</strong>
        </div>

        <div id="tlPE_FareSummary" class="tl-fare-bar">💰 當日車資／費用：尚未填寫</div>

        <div id="tlPE_StopsList" style="display:flex;flex-direction:column;gap:0.65rem;"></div>

        <button type="button" class="tl-plan-bigbtn soft-green" id="tlPE_AddStop">＋ 新增一個行程節點</button>
        <div id="tlPE_DeleteWrap" style="display:none;margin-top:0.5rem;">
          <button type="button" class="danger-btn" id="tlPE_Delete" style="width:100%;">刪除這一天行程</button>
        </div>
      </div>
    </section>

    <!-- 票價表管理 Modal -->
    <div id="tlFareModal" class="tl-chk-modal">
      <div class="tl-chk-sheet">
        <div class="tl-chk-head" style="background:#eff6ff;">
          <div style="min-width:0;">
            <strong style="font-size:1rem;color:#1e3a8a;">🎫 台鐵區間票價表（雙向共用）</strong>
            <div id="tlFareStatus" style="font-size:0.76rem;color:#334155;margin-top:0.15rem;line-height:1.35;"></div>
          </div>
          <button type="button" id="tlCloseFareModal" style="flex-shrink:0;border:none;background:#fff;border-radius:999px;width:2rem;height:2rem;font-size:1rem;cursor:pointer;">✕</button>
        </div>
        <div class="tl-chk-body">
          <div style="font-size:0.78rem;color:#475569;margin-bottom:0.6rem;line-height:1.45;">
            請依台鐵 e 訂通或官方公告填入單程票價。半票留白時會暫以全票 5 折四捨五入估算；按「儲存並套用」會保存在此裝置並立即重算，也可「匯出 JSON」存回 <code>data/tra-fares.json</code>。
          </div>
          <div id="tlFareList"></div>
        </div>
        <div class="tl-chk-foot">
          <button type="button" class="tl-plan-btn" id="tlFareAddRoute">＋ 新增區間</button>
          <button type="button" class="tl-plan-btn" id="tlFareExportJson">📤 匯出 JSON</button>
          <button type="button" class="tl-plan-btn amber" id="tlFareReloadJson">🔄 重讀檔案</button>
          <button type="button" class="tl-plan-btn primary" id="tlFareSaveBtn" style="margin-left:auto;">儲存並套用</button>
        </div>
      </div>
    </div>

    <div id="tlCalModal" class="cal-modal">
      <div class="cal-card">
        <div class="cal-head">
          <button type="button" class="cal-nav-btn" id="tlCalPrev">◀</button>
          <strong id="tlCalTitle">2026年12月</strong>
          <button type="button" class="cal-nav-btn" id="tlCalNext">▶</button>
        </div>
        <div class="cal-weekdays">
          <span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span>
        </div>
        <div id="tlCalGrid" class="cal-grid"></div>
        <div class="cal-foot">
          <span>🔵 有記事 · 🟠 有預定行程</span>
          <button type="button" class="cal-nav-btn" id="tlCalClose">關閉</button>
        </div>
      </div>
    </div>

    <div id="tlExportModal" class="export-modal">
      <div class="export-sheet">
        <div class="export-head">
          <h3>📥 匯出照片至手機相簿</h3>
          <button type="button" id="tlCloseExport" style="border:none;background:#f3f4f6;border-radius:999px;width:2rem;height:2rem;font-size:1rem;cursor:pointer;">✕</button>
        </div>
        <div class="export-tabs">
          <button type="button" data-scope="month" class="active">本月照片</button>
          <button type="button" data-scope="range">自訂期間</button>
          <button type="button" data-scope="all">全部照片</button>
        </div>
        <div id="tlExportRange" class="export-range">
          <label>開始日期<input type="date" id="tlExpStart" /></label>
          <label>結束日期<input type="date" id="tlExpEnd" /></label>
        </div>
        <label class="export-opt">
          <input type="checkbox" id="tlExpOnlyUnsaved" checked />
          <span>只匯出「尚未存入手機」的照片（避免重複）</span>
        </label>
        <div id="tlExpSummary" class="export-summary"></div>
        <div id="tlExpBatchList" class="export-batch-list"></div>
      </div>
    </div>

    <div id="tlChecklistModal" class="tl-chk-modal">
      <div class="tl-chk-sheet">
        <div class="tl-chk-head">
          <div>
            <strong style="font-size:1rem;color:#14532d;">🎒 單日輕裝隨身檢查清單</strong>
            <div id="tlChkProgress" style="font-size:0.8rem;color:#166534;margin-top:0.15rem;">已完成 0 / 22 項</div>
          </div>
          <button type="button" id="tlCloseChecklist" style="border:none;background:#fff;border-radius:999px;width:2rem;height:2rem;font-size:1rem;cursor:pointer;">✕</button>
        </div>
        <div id="tlChkBody" class="tl-chk-body"></div>
        <div class="tl-chk-foot">
          <button type="button" class="tl-plan-btn" id="tlChkAddItem" style="flex:1;">＋ 新增自訂裝備</button>
          <button type="button" class="tl-plan-btn amber" id="tlChkReset">🔄 全部重置</button>
        </div>
      </div>
    </div>

    <div id="tlPhotoViewerModal" class="tl-viewer-modal">
      <img id="tlViewerImg" src="" alt="檢視照片" />
      <button type="button" id="tlCloseViewer" style="margin-top:0.85rem;padding:0.45rem 1.25rem;border-radius:999px;border:1px solid #fff;background:rgba(255,255,255,0.18);color:#fff;font-size:0.95rem;font-weight:700;cursor:pointer;">關閉預覽</button>
    </div>

    <section id="tlFormView" class="view">
      <header class="topbar">
        <button class="icon-btn" id="tlCancel">✕</button>
        <div class="seg-toggle">
          <button type="button" id="tlModeNormal">一般</button>
          <button type="button" id="tlModeBox" class="active">框選</button>
        </div>
        <button class="pill-btn" id="tlSave">儲存</button>
      </header>

      <div class="form-wrap">
        <div class="focus-row">
          <span>📌</span>
          <input type="text" id="tlTitle" class="focus-input" placeholder="輸入重點標題" />
        </div>
        <div class="form-row">
          <label for="tlLocation">地點 / 景點</label>
          <div style="display:flex;gap:0.375rem;flex:1;min-width:0;">
            <input type="text" id="tlLocation" placeholder="自動偵測中或手動輸入..." style="flex:1;min-width:0;" />
            <button type="button" id="tlDetectLoc" title="重新偵測地點" style="border:1px solid var(--border);background:#f8fafc;border-radius:0.5rem;padding:0 0.625rem;cursor:pointer;">📍</button>
          </div>
        </div>
        <div class="form-row">
          <label for="tlDateTime">時間</label>
          <input type="datetime-local" id="tlDateTime" />
        </div>
        <div class="form-row">
          <label for="tlTrip">行程 / 相簿</label>
          <input type="text" id="tlTrip" placeholder="例如：2027 春節出遊" />
        </div>
        <div class="form-row">
          <label for="tlCategory">類別</label>
          <select id="tlCategory">
            <option value="景點">景點</option>
            <option value="美食">美食</option>
            <option value="交通">交通</option>
            <option value="街景">街景</option>
            <option value="工作/測試">工作/測試</option>
          </select>
        </div>
        <div class="memo-box">
          <textarea id="tlMemo" placeholder="備忘錄：記錄當下重點或心得..."></textarea>
        </div>
        <div class="photo-section">
          <div class="tl-photo-head">
            <span class="photo-section-label" id="tlPhotoCount" style="margin:0;">尚未加入照片</span>
            <button type="button" id="tlAddAlbumBtn" class="tl-plan-btn blue">🖼️ 相簿加入</button>
          </div>
          <input type="file" id="tlAlbumInput" accept="image/*" multiple style="display:none;" />
          <div id="tlPhotoEmpty" style="font-size:0.84rem;color:#64748b;padding:0.4rem 0;">可點下方「📷」連續拍照，或點「🖼️ 相簿加入」一次選多張照片；每張照片右上角皆可單獨移除。</div>
          <div id="tlPhotoGrid" class="tl-photo-grid"></div>
          <button type="button" id="tlSaveToPhone" style="display:none;margin-top:0.625rem;width:100%;padding:0.6875rem;border:1px solid #bfdbfe;background:#eff6ff;color:#1d4ed8;border-radius:0.625rem;font-size:0.9375rem;font-weight:700;cursor:pointer;">📲 存入手機相簿</button>
        </div>
        <div class="form-actions" id="tlDeleteWrap" style="display:none;">
          <button type="button" class="danger-btn" id="tlDelete">刪除此筆紀錄</button>
        </div>
      </div>

      <div class="cam-fab-bar">
        <button type="button" class="cam-fab" id="tlOpenCam" title="拍照加入">📷</button>
      </div>
    </section>
  `;

    const $ = (id) => container.querySelector(`#${id}`);
    let viewDate = new Date();
    let selectedDate = new Date();
    let calDate = new Date();
    let filterMode = 'month';
    let searchQuery = '';
    let editingId = null;
    let editingSavedToPhone = false;
    let editingPlanMeta = { planId: '', stopId: '' };
    let currentPhotos = [];
    let preferBox = true;

    let batchMode = false;
    let selectedIds = new Set();
    let currentVisibleIds = [];
    let cachedRecords = [];
    let cachedPlans = [];
    let exportScope = 'month';
    let expandedPlanDates = new Set();
    let editingPlanId = null;
    let editingPlanReturnView = 'tlListView';
    let draftParty = loadDefaultParty();
    let draftStops = [];
    let draftFareEntries = {};
    let notifiedStopKeys = new Set();

    // 上半部三卡滑動同步圓點
    const carousel = $('tlHeroCarousel');
    const dots = Array.from(container.querySelectorAll('#tlHeroDots .tl-hero-dot'));
    carousel.addEventListener('scroll', () => {
        const w = carousel.clientWidth || 1;
        const idx = Math.round(carousel.scrollLeft / w);
        dots.forEach((d, i) => d.classList.toggle('active', i === idx));
    }, { passive: true });
    dots.forEach((dot) => {
        dot.addEventListener('click', () => {
            const idx = Number(dot.dataset.idx || 0);
            carousel.scrollTo({ left: idx * carousel.clientWidth, behavior: 'smooth' });
        });
    });

    function showView(viewId) {
        ['tlListView', 'tlFormView', 'tlPlanListView', 'tlPlanEditView'].forEach((id) => {
            $(id).classList.toggle('active', id === viewId);
        });
        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    async function updateStorageUI() {
        const st = await getStorageStatus();
        const offlineTag = navigator.onLine ? '' : ' · 離線';
        if (!st.supported) {
            $('tlStorageInfo').textContent = `本機儲存${offlineTag}`;
            return;
        }
        $('tlStorageInfo').textContent = `已用 ${st.usageMB} MB (${st.percent}%)${offlineTag}`;
        const alertEl = $('tlStorageAlert');
        if (st.isLow) {
            $('tlStorageAlertMsg').textContent = `⚠️ 空間即將用盡（剩餘 ${st.freeMB} MB）`;
            alertEl.classList.add('show');
        } else {
            alertEl.classList.remove('show');
        }
    }

    function setBatchMode(enabled) {
        batchMode = enabled;
        selectedIds.clear();
        $('tlBatchBar').classList.toggle('show', batchMode);
        $('tlBatchCount').textContent = '已選 0 筆';
        refresh();
    }

    function updateNavButtons() {
        const todayStr = toDateStr(new Date());
        const selStr = toDateStr(selectedDate);
        $('tlDayBtn').textContent = selStr === todayStr ? '今天' : `${selectedDate.getMonth() + 1}/${selectedDate.getDate()}`;
        $('tlDayBtn').classList.toggle('active', filterMode === 'day');
        $('tlAll').classList.toggle('active', filterMode === 'month');
    }

    // ===== 編輯頁：同行票種與單站試算即時更新 =====
    function syncPartyInputsFromDraft() {
        const p = normalizeParty(draftParty);
        $('tlPE_TpassMode').value = p.tpassMode;
        $('tlPE_TpassCount').value = String(p.tpassCount);
        $('tlPE_AdultCount').value = String(p.adultCount);
        $('tlPE_HalfCount').value = String(p.halfCount);
        updatePartyHint();
    }

    function updatePartyHint() {
        const p = normalizeParty(draftParty);
        const hintEl = $('tlPE_PartyHint');
        if (!hintEl) return;
        const sum = p.tpassCount + p.adultCount + p.halfCount;
        if (sum === 0) {
            hintEl.textContent = '⚠️ 目前同行總人數為 0，自動試算金額會計為 $0。';
        } else if (p.tpassMode === 'monthly' && p.tpassCount === 0) {
            hintEl.textContent = '💡 目前選「月票」，但「TPASS 人數」為 0；持月票者請填入 TPASS 人數。';
        } else if (p.tpassMode === 'monthly') {
            hintEl.textContent = `目前設定：${formatPartyLabel(p)}（非月票範圍區間會自動改按全票試算）。`;
        } else {
            hintEl.textContent = `目前設定：${formatPartyLabel(p)}（TPASS 2.0+ 常客優惠屬事後回饋，單程仍先計票價）。`;
        }
    }

    function updateStopFareHint(card, s) {
        const hintEl = card.querySelector('.pe-fare-hint');
        if (!hintEl) return;
        const fareTable = getMergedFareTable();
        const res = computeStopFare(s, fareTable, draftParty);

        hintEl.className = `tl-fare-hint ${res.source}`;
        if (res.source === 'none') {
            hintEl.innerHTML = '';
            return;
        }
        if (res.source === 'manual') {
            hintEl.innerHTML = `
              <span>🟠 ${escapeHtml(res.detail)}（蓋過自動試算）</span>
              <button type="button" class="tl-fare-hint-btn pe-reset-auto">恢復自動試算</button>
            `;
            hintEl.querySelector('.pe-reset-auto').addEventListener('click', () => {
                s.fare = '';
                const fIn = card.querySelector('.pe-fare');
                if (fIn) fIn.value = '';
                updateStopFareHint(card, s);
                updateDraftFareSummary();
            });
            return;
        }
        if (res.source === 'auto') {
            hintEl.innerHTML = `<span>🟢 自動試算：<strong>${formatMoney(res.amount)}</strong>（${escapeHtml(res.detail)}）</span>`;
            return;
        }
        // missing
        if (res.routeKey) {
            hintEl.innerHTML = `
              <span>⚪ ${escapeHtml(res.detail)}</span>
              <button type="button" class="tl-fare-hint-btn pe-open-route">填入票價表</button>
            `;
            hintEl.querySelector('.pe-open-route').addEventListener('click', () => {
                openFareModal(res.routeKey);
            });
        } else {
            hintEl.innerHTML = `<span>⚪ ${escapeHtml(res.detail)}</span>`;
        }
    }

    function updateAllStopFareHints() {
        const cards = container.querySelectorAll('#tlPE_StopsList .tl-stop-editor');
        cards.forEach((card, idx) => {
            if (draftStops[idx]) updateStopFareHint(card, draftStops[idx]);
        });
        updateDraftFareSummary();
    }

    function updateDraftFareSummary() {
        const box = $('tlPE_FareSummary');
        if (!box) return;
        const f = calcStopsFare(draftStops, draftParty);
        if (!f.hasAny && f.missingCount === 0) {
            box.textContent = '💰 當日車資／費用：尚未填入金額或可試算站點';
            return;
        }
        const missNote = f.missingCount > 0 ? ` ｜ 待填票價表 ${f.missingCount} 站` : '';
        const modeNote = `（自動 ${f.autoCount} 站 / 手動 ${f.manualCount} 站）`;
        box.textContent = `💰 即時合計｜車資 ${formatMoney(f.transport)} · 其他費用 ${formatMoney(f.other)} · 合計 ${formatMoney(f.total)} ${modeNote}${missNote}`;
    }

    // ===== 票價表編輯 Modal =====
    function renderFareModalList(focusKey = '') {
        const overrides = loadFareOverrides();
        const ovCount = Object.keys(overrides).length;
        $('tlFareStatus').textContent = `${fareSourceLabel}${ovCount ? ` · 本機已調整 ${ovCount} 筆` : ''}`;

        const listEl = $('tlFareList');
        const keys = Object.keys(draftFareEntries).sort((a, b) => a.localeCompare(b, 'zh-Hant'));
        listEl.innerHTML = '';

        if (!keys.length) {
            listEl.innerHTML = '<div style="text-align:center;color:#64748b;padding:1.25rem 0;">目前沒有區間，請點下方「＋ 新增區間」。</div>';
            return;
        }

        let focusEl = null;
        keys.forEach((key) => {
            const entry = draftFareEntries[key];
            const row = document.createElement('div');
            row.className = `tl-ft-row${key === focusKey ? ' is-focus' : ''}`;
            const adultVal = entry.adult === null || entry.adult === undefined ? '' : String(entry.adult);
            const halfVal = entry.half === null || entry.half === undefined ? '' : String(entry.half);
            const badge = entry._isOverride ? '<span class="tl-ft-badge">本機已修改</span>' : '';

            row.innerHTML = `
              <div class="tl-ft-row-head">
                <span>🚆 ${escapeHtml(key)} ${badge}</span>
                <button type="button" class="tl-plan-btn ft-del" style="padding:0.15rem 0.45rem;font-size:0.75rem;color:#dc2626;border-color:#fecaca;background:#fef2f2;">移除</button>
              </div>
              <div class="tl-ft-inputs">
                <div>
                  <span class="tl-ft-label">單程全票（元）</span>
                  <input type="number" min="0" step="1" inputmode="numeric" class="ft-adult" value="${escapeHtml(adultVal)}" placeholder="輸入全票" />
                </div>
                <div>
                  <span class="tl-ft-label">單程半票（元，留白=5折估）</span>
                  <input type="number" min="0" step="1" inputmode="numeric" class="ft-half" value="${escapeHtml(halfVal)}" placeholder="留白=5折估" />
                </div>
              </div>
              <div class="tl-ft-foot">
                <label style="display:flex;align-items:center;gap:0.35rem;cursor:pointer;">
                  <input type="checkbox" class="ft-tpass" ${entry.tpassEligible ? 'checked' : ''} style="width:1rem;height:1rem;accent-color:#15803d;" />
                  <span>適用 TPASS 月票區間</span>
                </label>
              </div>
            `;

            const headTitle = row.querySelector('.tl-ft-row-head > span');
            const markModified = () => {
                entry._isOverride = true;
                if (!headTitle.querySelector('.tl-ft-badge')) {
                    headTitle.insertAdjacentHTML('beforeend', ' <span class="tl-ft-badge">本機已修改</span>');
                }
            };

            row.querySelector('.ft-adult').addEventListener('input', (e) => {
                entry.adult = normalizeNullableNum(e.target.value);
                markModified();
            });
            row.querySelector('.ft-half').addEventListener('input', (e) => {
                entry.half = normalizeNullableNum(e.target.value);
                markModified();
            });
            row.querySelector('.ft-tpass').addEventListener('change', (e) => {
                entry.tpassEligible = e.target.checked;
                markModified();
            });
            row.querySelector('.ft-del').addEventListener('click', () => {
                if (confirm(`確定要從票價表移除「${key}」嗎？`)) {
                    delete draftFareEntries[key];
                    renderFareModalList();
                }
            });

            if (key === focusKey) focusEl = row;
            listEl.appendChild(row);
        });

        if (focusEl) {
            setTimeout(() => focusEl.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
        }
    }

    function openFareModal(focusRouteKey = '') {
        const merged = getMergedFareTable();
        draftFareEntries = {};
        Object.keys(merged.routes).forEach((k) => {
            draftFareEntries[k] = {
                adult: merged.routes[k].adult,
                half: merged.routes[k].half,
                tpassEligible: merged.routes[k].tpassEligible !== false,
                _isOverride: Boolean(merged.routes[k]._isOverride)
            };
        });
        const normFocus = focusRouteKey ? (normalizeRouteKey(focusRouteKey) || focusRouteKey) : '';
        if (normFocus && !draftFareEntries[normFocus]) {
            draftFareEntries[normFocus] = { adult: null, half: null, tpassEligible: true, _isOverride: true };
        }
        renderFareModalList(normFocus);
        $('tlFareModal').classList.add('open');
    }

    function updateNextStopBannerAndNotify() {
        const banner = $('tlNextStopBanner');
        const now = new Date();
        const todayStr = toDateStr(now);
        const todayPlan = cachedPlans.find((p) => p.date === todayStr);
        if (!todayPlan || !(todayPlan.stops || []).length) {
            banner.classList.remove('show');
            return;
        }

        const nowMins = now.getHours() * 60 + now.getMinutes();
        const notifyOn = localStorage.getItem(NOTIFY_PREF_KEY) === '1';
        let upcoming = null;

        (todayPlan.stops || []).forEach((s) => {
            if (!s.time) return;
            const [hh, mm] = s.time.split(':').map(Number);
            const stopMins = hh * 60 + mm;
            const diff = stopMins - nowMins;

            if (!s.done && diff >= -10 && (!upcoming || diff < upcoming.diff)) {
                upcoming = { stop: s, diff };
            }

            const remind = Number(s.remindBefore || 0);
            const key = `${todayStr}_${s.id}`;
            if (notifyOn && !s.done && remind > 0 && diff <= remind && diff >= 0 && !notifiedStopKeys.has(key)) {
                notifiedStopKeys.add(key);
                const msg = `${s.time} ${s.title}${s.trainNo ? ` (${s.trainNo})` : ''}`;
                if ('Notification' in window && Notification.permission === 'granted') {
                    new Notification(`⏰ 行程提醒（還有 ${diff} 分鐘）`, { body: msg });
                }
            }
        });

        if (!upcoming) {
            banner.classList.remove('show');
            return;
        }

        const meta = getStopMeta(upcoming.stop.type);
        const diffText = upcoming.diff > 0
            ? `還有 ${upcoming.diff} 分鐘`
            : upcoming.diff === 0 ? '就是現在' : `已過 ${Math.abs(upcoming.diff)} 分鐘`;
        banner.innerHTML = `
          <span>⏰ 下一站 ${escapeHtml(upcoming.stop.time)} ${meta.icon} ${escapeHtml(upcoming.stop.title)}</span>
          <span style="flex-shrink:0;background:#15803d;color:#fff;padding:0.15rem 0.5rem;border-radius:999px;font-size:0.78rem;">${diffText}</span>
        `;
        banner.classList.add('show');
        banner.onclick = () => {
            selectedDate = new Date();
            viewDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
            filterMode = 'day';
            expandedPlanDates.add(todayStr);
            refresh();
        };
    }

    function buildPlanCardElement(plan, dayPhotos, defaultExpanded) {
        const isExpanded = defaultExpanded || expandedPlanDates.has(plan.date);
        const stops = plan.stops || [];
        const doneCount = stops.filter((s) => s.done).length;
        const fareTable = getMergedFareTable();
        const party = normalizeParty(plan.party || loadDefaultParty());
        const fareSum = calcPlanFare(plan);

        const missingNote = fareSum.missingCount > 0 ? ` ｜ 待填票價 ${fareSum.missingCount} 站` : '';
        const fareSummaryHtml = fareSum.hasAny
            ? `<div class="tl-fare-bar tl-plan-fare-summary">👥 ${escapeHtml(formatPartyLabel(party))}<br>💰 車資 ${formatMoney(fareSum.transport)} ｜ 其他 ${formatMoney(fareSum.other)} ｜ 合計 ${formatMoney(fareSum.total)}${missingNote}</div>`
            : `<div class="tl-fare-bar tl-plan-fare-summary">👥 ${escapeHtml(formatPartyLabel(party))}<br>💰 車資／費用：${fareSum.missingCount > 0 ? `尚有 ${fareSum.missingCount} 段待填入票價表` : '尚未填寫'}</div>`;

        const card = document.createElement('div');
        card.className = `tl-plan-card${isExpanded ? '' : ' collapsed'}`;

        const stopsHtml = stops.map((s) => {
            const meta = getStopMeta(s.type);
            const trText = [s.transport, s.trainNo].filter(Boolean).join(' · ');
            const linkedRecs = dayPhotos.filter((r) => r.stopId === s.id);
            const linkedPhotoTotal = linkedRecs.reduce((acc, r) => acc + getRecordPhotos(r).length, 0);
            const fRes = computeStopFare(s, fareTable, party);
            const fareTag = fRes.amount !== null
                ? `<span class="tl-mini-tag ${fRes.source === 'auto' ? 'fare-auto' : 'fare-manual'}" title="${escapeHtml(fRes.detail)}">💰 ${fRes.source === 'auto' ? '試算' : '手動'} ${formatMoney(fRes.amount)}</span>`
                : '';
            const remindTag = Number(s.remindBefore || 0) > 0
                ? `<span class="tl-mini-tag remind">🔔 前${s.remindBefore}分</span>` : '';
            const photoTag = linkedRecs.length > 0
                ? `<span class="tl-mini-tag photo">📸 已記 ${linkedRecs.length} 筆${linkedPhotoTotal ? ` (${linkedPhotoTotal}張)` : ''}</span>` : '';

            return `
              <div class="tl-stop-item${s.done ? ' is-done' : ''}" data-stop-id="${escapeHtml(s.id)}">
                <button type="button" class="tl-stop-check" title="打卡標記完成">${s.done ? '✓' : ''}</button>
                <div class="tl-stop-main">
                  <div class="tl-stop-top">
                    <span class="tl-stop-time">${escapeHtml(s.time || '--:--')}</span>
                    <span>${meta.icon}</span>
                    <span class="tl-stop-name">${escapeHtml(s.title || '未命名站點')}</span>
                  </div>
                  ${trText ? `<div class="tl-stop-pill">🚆 ${escapeHtml(trText)}</div>` : ''}
                  ${s.note ? `<div class="tl-stop-note">${escapeHtml(s.note)}</div>` : ''}
                  ${(fareTag || remindTag || photoTag) ? `<div class="tl-stop-tags">${fareTag}${remindTag}${photoTag}</div>` : ''}
                </div>
                <button type="button" class="tl-stop-cam" title="為這一站記事拍照">📷 記事</button>
              </div>
            `;
        }).join('');

        card.innerHTML = `
          <div class="tl-plan-head">
            <div style="min-width:0;">
              <div class="tl-plan-title">🗓️ ${escapeHtml(plan.title || '預定行程')}</div>
              <div class="tl-plan-sub">${escapeHtml([plan.routeInfo, plan.transportSummary].filter(Boolean).join(' ｜ ') || '點擊展開查看行程時間軸')}</div>
            </div>
            <span class="tl-plan-badge">${doneCount}/${stops.length} 站 ${isExpanded ? '▾' : '▸'}</span>
          </div>
          <div class="tl-plan-body">
            <div class="tl-plan-actions">
              <button type="button" class="tl-plan-btn primary" data-act="share">📤 分享行程</button>
              <button type="button" class="tl-plan-btn amber" data-act="ics">🔔 行事曆提醒</button>
              <button type="button" class="tl-plan-btn" data-act="checklist">🎒 裝備</button>
              <button type="button" class="tl-plan-btn blue" data-act="edit">✏️ 編輯</button>
            </div>
            ${fareSummaryHtml}
            ${plan.notes ? `<div class="tl-plan-note">💡 ${escapeHtml(plan.notes)}</div>` : ''}
            <div class="tl-stop-list">${stopsHtml || '<div style="color:#64748b;font-size:0.85rem;">尚未新增站點，請點「✏️ 編輯」加入。</div>'}</div>
          </div>
        `;

        card.querySelector('.tl-plan-head').addEventListener('click', () => {
            const collapsed = card.classList.toggle('collapsed');
            if (collapsed) expandedPlanDates.delete(plan.date);
            else expandedPlanDates.add(plan.date);
            card.querySelector('.tl-plan-badge').textContent = `${doneCount}/${stops.length} 站 ${collapsed ? '▸' : '▾'}`;
        });

        card.querySelector('[data-act="share"]').addEventListener('click', () => sharePlanText(plan));
        card.querySelector('[data-act="ics"]').addEventListener('click', () => exportPlanToICS(plan));
        card.querySelector('[data-act="checklist"]').addEventListener('click', openChecklistModal);
        card.querySelector('[data-act="edit"]').addEventListener('click', () => openPlanEditor(plan, 'tlListView'));

        card.querySelectorAll('.tl-stop-item').forEach((el) => {
            const sid = el.dataset.stopId;
            const stopObj = stops.find((s) => s.id === sid);
            if (!stopObj) return;

            el.querySelector('.tl-stop-check').addEventListener('click', async () => {
                stopObj.done = !stopObj.done;
                await saveRecord(PLAN_MODULE_ID, plan);
                await refresh();
            });

            el.querySelector('.tl-stop-cam').addEventListener('click', () => {
                const meta = getStopMeta(stopObj.type);
                openForm(null, {
                    title: stopObj.title,
                    location: stopObj.title,
                    trip: plan.title,
                    category: meta.defaultCat,
                    dateStr: plan.date,
                    timeStr: stopObj.time,
                    planId: plan.id,
                    stopId: stopObj.id
                });
            });
        });

        return card;
    }

    async function refresh() {
        await updateStorageUI();
        updateNavButtons();

        const [records, plans] = await Promise.all([
            getRecordsByModule(MODULE_ID),
            getRecordsByModule(PLAN_MODULE_ID)
        ]);
        records.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        plans.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
        cachedRecords = records;
        cachedPlans = plans;

        updateNextStopBannerAndNotify();

        const y = viewDate.getFullYear(), m = viewDate.getMonth();
        const monthPrefix = `${y}-${pad(m + 1)}`;
        const selStr = toDateStr(selectedDate);
        const monthRecs = records.filter((r) => (r.timestamp || '').startsWith(monthPrefix));

        const scopeRecs = filterMode === 'day'
            ? records.filter((r) => (r.timestamp || '').startsWith(selStr))
            : monthRecs;
        const scopePlans = filterMode === 'day'
            ? plans.filter((p) => p.date === selStr)
            : plans.filter((p) => (p.date || '').startsWith(monthPrefix));

        const travelDaySet = new Set([
            ...scopePlans.map((p) => p.date),
            ...scopeRecs.map((r) => (r.timestamp || '').slice(0, 10))
        ].filter(Boolean));

        const placeMap = extractPlaces(scopePlans, scopeRecs);
        const topPlaces = Array.from(placeMap.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([name]) => name);

        let scopeTransport = 0;
        let scopeOther = 0;
        let scopeTotal = 0;
        let scopeHasFare = false;
        let scopeMissing = 0;
        scopePlans.forEach((p) => {
            const f = calcPlanFare(p);
            scopeMissing += f.missingCount;
            if (f.hasAny) {
                scopeHasFare = true;
                scopeTransport += f.transport;
                scopeOther += f.other;
                scopeTotal += f.total;
            }
        });

        const rangeLabel = filterMode === 'day'
            ? formatDayHeader(selStr)
            : `${y}年${m + 1}月1日 - ${y}年${m + 1}月${new Date(y, m + 1, 0).getDate()}日`;

        // 第 1 張卡片：出旅足跡
        $('tlHeroTitle1').textContent = filterMode === 'day' ? '當日出旅足跡' : '本月出旅足跡';
        $('tlMonthTag').textContent = filterMode === 'day' ? selStr : `${y}/${pad(m + 1)}`;
        $('tlRange').textContent = rangeLabel;
        $('tlStatDays').textContent = `${travelDaySet.size} 天`;
        $('tlStatPlaces').textContent = `${placeMap.size} 處`;
        if (!scopeHasFare) {
            $('tlStatFare').textContent = scopeMissing > 0 ? `待填票價表（${scopeMissing} 站）` : '尚未填寫';
        } else if (scopeOther > 0) {
            $('tlStatFare').textContent = `車資 $${scopeTransport.toLocaleString()} · 共 $${scopeTotal.toLocaleString()}`;
        } else {
            $('tlStatFare').textContent = `${formatMoney(scopeTransport)}${scopeMissing > 0 ? `（另有${scopeMissing}站待填）` : ''}`;
        }
        $('tlStatTopPlaces').textContent = topPlaces.length ? topPlaces.join(' · ') : '尚未安排或記錄地點';

        // 第 2 張卡片：出旅進度條
        $('tlProgressTag').textContent = filterMode === 'day' ? '當日' : `${m + 1}月`;
        $('tlProgressRange').textContent = rangeLabel;
        const totalStops = scopePlans.reduce((acc, p) => acc + (p.stops || []).length, 0);
        const doneStops = scopePlans.reduce((acc, p) => acc + (p.stops || []).filter((s) => s.done).length, 0);
        const gearList = loadChecklist();
        const doneGear = gearList.filter((g) => g.checked).length;

        $('tlBarPlansText').textContent = `${scopePlans.length} 趟`;
        $('tlBarPlansFill').style.width = `${Math.min(100, scopePlans.length > 0 ? Math.max(20, scopePlans.length * 14) : 0)}%`;

        $('tlBarStopsText').textContent = `${doneStops} / ${totalStops} 站`;
        $('tlBarStopsFill').style.width = `${totalStops > 0 ? Math.round((doneStops / totalStops) * 100) : 0}%`;

        $('tlBarGearText').textContent = `${doneGear} / ${gearList.length} 項`;
        $('tlBarGearFill').style.width = `${gearList.length > 0 ? Math.round((doneGear / gearList.length) * 100) : 0}%`;

        let list = scopeRecs;
        let matchedPlans = scopePlans;

        if (searchQuery.trim()) {
            const q = searchQuery.trim().toLowerCase();
            list = records.filter((r) =>
                (r.title || '').toLowerCase().includes(q) ||
                (r.location || '').toLowerCase().includes(q) ||
                (r.trip || '').toLowerCase().includes(q) ||
                (r.memo || '').toLowerCase().includes(q)
            );
            matchedPlans = plans.filter((p) =>
                (p.title || '').toLowerCase().includes(q) ||
                (p.notes || '').toLowerCase().includes(q) ||
                (p.stops || []).some((s) =>
                    (s.title || '').toLowerCase().includes(q) ||
                    (s.note || '').toLowerCase().includes(q) ||
                    (s.trainNo || '').toLowerCase().includes(q)
                )
            );
        }

        currentVisibleIds = list.map((r) => r.id);
        const tl = $('tlTimeline');

        if (list.length === 0 && matchedPlans.length === 0) {
            const emptyMsg = filterMode === 'day' ? `${formatDayHeader(selStr)} 尚無出旅規劃或記事` : '本月尚無出旅規劃或記事';
            tl.innerHTML = `
              <div class="empty-state">
                ${emptyMsg}<br>可先安排行程或點下方「＋新增」隨處記事
                <div style="margin-top:0.85rem;">
                  <button type="button" id="tlEmptyPlanBtn" class="tl-plan-btn primary">🗓️ 規劃或匯入行程</button>
                </div>
              </div>
            `;
            const emptyBtn = tl.querySelector('#tlEmptyPlanBtn');
            if (emptyBtn) {
                emptyBtn.addEventListener('click', () => {
                    if (filterMode === 'day') openPlanEditor({ date: selStr }, 'tlListView');
                    else openPlanManager();
                });
            }
            return;
        }

        const groups = new Map();
        list.forEach((r) => {
            const day = r.timestamp.slice(0, 10);
            if (!groups.has(day)) groups.set(day, []);
            groups.get(day).push(r);
        });

        const planMap = new Map();
        matchedPlans.forEach((p) => planMap.set(p.date, p));

        const allDays = Array.from(new Set([...groups.keys(), ...planMap.keys()]));
        if (list.length === 0) allDays.sort((a, b) => a.localeCompare(b));
        else allDays.sort((a, b) => b.localeCompare(a));

        tl.innerHTML = '';
        allDays.forEach((day) => {
            const items = groups.get(day) || [];
            const plan = planMap.get(day);
            const dayPlaces = extractPlaces(plan ? [plan] : [], items);
            const dayFare = plan ? calcPlanFare(plan) : { hasAny: false, total: 0 };

            const header = document.createElement('div');
            header.className = 'day-header';
            const greenPill = plan
                ? `<span class="tl-day-pill-green">${(plan.stops || []).length} 站行程</span>`
                : `<span class="tl-day-pill-green">${items.length} 筆記事</span>`;
            const bluePill = `<span class="tl-day-pill-blue">${dayPlaces.size} 地點</span>`;
            const amberPill = dayFare.hasAny
                ? `<span class="tl-day-pill-amber">$${dayFare.total.toLocaleString()}</span>`
                : '';
            header.innerHTML = `<span>${formatDayHeader(day)}</span><span class="tl-day-pills">${greenPill}${bluePill}${amberPill}</span>`;
            tl.appendChild(header);

            if (plan) {
                const defaultExpanded = filterMode === 'day' || (allDays.length === 1);
                tl.appendChild(buildPlanCardElement(plan, items, defaultExpanded));
            }

            items.forEach((item) => {
                const row = document.createElement('div');
                row.className = 'record-item';
                const checked = selectedIds.has(item.id) ? 'checked' : '';
                const savedTag = item.savedToPhone ? `<span class="saved-badge">✓已存</span>` : '';
                const photos = getRecordPhotos(item);
                const thumbHtml = photos.length
                    ? `<div class="tl-thumb-wrap">
                         <img class="record-thumb" src="${photos[0]}" alt="縮圖" />
                         ${photos.length > 1 ? `<span class="tl-thumb-badge">${photos.length}張</span>` : ''}
                       </div>`
                    : `<div class="record-thumb">📍</div>`;

                row.innerHTML = `
          ${batchMode ? `<input type="checkbox" class="batch-check" ${checked} />` : ''}
          ${thumbHtml}
          <div class="record-body">
            <div class="record-title">${escapeHtml(item.title || item.location || '未命名記事')}${savedTag}</div>
            <div class="record-meta">${escapeHtml(item.location || '')}${item.memo ? ' · ' + escapeHtml(item.memo) : ''}</div>
          </div>
          <div class="record-right">
            <div class="record-time">${item.timestamp.slice(11, 16)}</div>
            <div class="record-cat">${escapeHtml(item.category || '')}</div>
          </div>
        `;
                row.addEventListener('click', (e) => {
                    if (batchMode) {
                        if (selectedIds.has(item.id)) selectedIds.delete(item.id);
                        else selectedIds.add(item.id);
                        const cb = row.querySelector('.batch-check');
                        if (cb && e.target !== cb) cb.checked = selectedIds.has(item.id);
                        $('tlBatchCount').textContent = `已選 ${selectedIds.size} 筆`;
                    } else {
                        openForm(item);
                    }
                });
                tl.appendChild(row);
            });
        });
    }

    // ===== 行程管理頁 =====
    function updateNotifyButtonUI() {
        const btn = $('tlToggleNotify');
        const on = localStorage.getItem(NOTIFY_PREF_KEY) === '1' && ('Notification' in window) && Notification.permission === 'granted';
        btn.textContent = on ? '✓ 已開啟' : '開啟提醒';
        btn.classList.toggle('primary', on);
    }

    function renderPlanManagerList() {
        updateNotifyButtonUI();
        const box = $('tlPlanListContainer');
        if (!cachedPlans.length) {
            box.innerHTML = `
              <div style="text-align:center;color:#64748b;padding:2rem 1rem;background:#fff;border-radius:0.75rem;border:1px dashed #cbd5e1;">
                目前還沒有預定行程<br>可點上方「🌸 載入春節 7 日企劃」一鍵建立，或「＋ 新增單日行程」
              </div>
            `;
            return;
        }

        box.innerHTML = '';
        cachedPlans.forEach((p) => {
            const stops = p.stops || [];
            const done = stops.filter((s) => s.done).length;
            const party = normalizeParty(p.party || loadDefaultParty());
            const fareSum = calcPlanFare(p);
            const fareLine = fareSum.hasAny
                ? `💰 車資 ${formatMoney(fareSum.transport)} · 其他 ${formatMoney(fareSum.other)} · 合計 ${formatMoney(fareSum.total)}${fareSum.missingCount ? `（待填${fareSum.missingCount}站）` : ''}`
                : `💰 車資／費用：${fareSum.missingCount ? `尚有 ${fareSum.missingCount} 段待填票價表` : '尚未填寫'}`;
            const item = document.createElement('div');
            item.className = 'tl-plan-list-item';
            item.innerHTML = `
              <div class="tl-plan-list-date">${formatDayHeader(p.date)} · ${done}/${stops.length} 站</div>
              <div style="font-weight:800;font-size:0.96rem;color:#0f172a;line-height:1.35;">${escapeHtml(p.title)}</div>
              ${p.routeInfo ? `<div style="font-size:0.8rem;color:#475569;margin-top:0.2rem;">${escapeHtml(p.routeInfo)}</div>` : ''}
              <div style="font-size:0.78rem;color:#166534;font-weight:700;margin-top:0.25rem;">👥 ${escapeHtml(formatPartyLabel(party))}</div>
              <div style="font-size:0.8rem;font-weight:700;color:#b45309;margin-top:0.15rem;font-variant-numeric:tabular-nums;">${fareLine}</div>
              <div style="display:flex;flex-wrap:wrap;gap:0.375rem;margin-top:0.6rem;">
                <button type="button" class="tl-plan-btn primary" data-act="goto">📅 查看當日</button>
                <button type="button" class="tl-plan-btn blue" data-act="edit">✏️ 編輯</button>
                <button type="button" class="tl-plan-btn" data-act="copy">📋 複製改期</button>
                <button type="button" class="tl-plan-btn" data-act="share">📤 分享</button>
                <button type="button" class="tl-plan-btn amber" data-act="ics">🔔 提醒</button>
              </div>
            `;
            item.querySelector('[data-act="goto"]').addEventListener('click', () => {
                const [y, m, d] = p.date.split('-').map(Number);
                selectedDate = new Date(y, m - 1, d);
                viewDate = new Date(y, m - 1, 1);
                filterMode = 'day';
                expandedPlanDates.add(p.date);
                showView('tlListView');
                refresh();
            });
            item.querySelector('[data-act="edit"]').addEventListener('click', () => openPlanEditor(p, 'tlPlanListView'));
            item.querySelector('[data-act="copy"]').addEventListener('click', async () => {
                const newDate = prompt('要將此行程複製到哪一天？（格式 YYYY-MM-DD）', toDateStr(new Date()));
                if (!newDate || !/^\d{4}-\d{2}-\d{2}$/.test(newDate.trim())) {
                    if (newDate !== null) alert('日期格式請輸入 YYYY-MM-DD，例如 2027-02-14');
                    return;
                }
                const clone = JSON.parse(JSON.stringify(p));
                clone.id = `plan_${newDate.trim()}_${Date.now()}`;
                clone.date = newDate.trim();
                clone.stops = (clone.stops || []).map((s, idx) => ({ ...s, id: `st_${Date.now()}_${idx}`, done: false }));
                await saveRecord(PLAN_MODULE_ID, clone);
                await refresh();
                renderPlanManagerList();
                alert(`已複製行程到 ${clone.date}！`);
            });
            item.querySelector('[data-act="share"]').addEventListener('click', () => sharePlanText(p));
            item.querySelector('[data-act="ics"]').addEventListener('click', () => exportPlanToICS(p));
            box.appendChild(item);
        });
    }

    function openPlanManager() {
        renderPlanManagerList();
        showView('tlPlanListView');
    }

    // ===== 行程編輯頁 =====
    function renderDraftStops() {
        const listEl = $('tlPE_StopsList');
        listEl.innerHTML = '';

        draftStops.forEach((s, idx) => {
            const card = document.createElement('div');
            card.className = 'tl-stop-editor';

            const typeOpts = STOP_TYPES.map((t) =>
                `<option value="${t.value}"${s.type === t.value ? ' selected' : ''}>${t.icon} ${t.label}</option>`
            ).join('');

            const remindOpts = [
                { v: 0, l: '不設提醒' },
                { v: 10, l: '提前 10 分鐘' },
                { v: 15, l: '提前 15 分鐘' },
                { v: 20, l: '提前 20 分鐘' },
                { v: 30, l: '提前 30 分鐘' },
                { v: 60, l: '提前 1 小時' }
            ].map((o) => `<option value="${o.v}"${Number(s.remindBefore || 0) === o.v ? ' selected' : ''}>🔔 ${o.l}</option>`).join('');

            const quickChips = QUICK_TRANSPORTS.map((t) =>
                `<button type="button" class="tl-chip tr-chip" data-tr="${t}">${t}</button>`
            ).join('');

            const fareVal = parseFareValue(s.fare);
            const fareLabel = isTransportStop(s.type) ? '車資手動覆寫（元，留白則自動試算）' : '費用 / 門票餐飲（元）';

            card.innerHTML = `
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong style="font-size:0.85rem;color:#15803d;">第 ${idx + 1} 站</strong>
                <select class="pe-remind" style="padding:0.25rem 0.45rem;border:1px solid #cbd5e1;border-radius:0.4rem;font-size:0.8rem;background:#fff;">${remindOpts}</select>
              </div>
              <div class="tl-stop-editor-row">
                <div class="tl-field">
                  <label>時間</label>
                  <input type="time" class="pe-time" value="${escapeHtml(s.time || '')}" />
                </div>
                <div class="tl-field">
                  <label>節點類型</label>
                  <select class="pe-type">${typeOpts}</select>
                </div>
              </div>
              <div class="tl-field">
                <label>地點 / 站名</label>
                <input type="text" class="pe-title" value="${escapeHtml(s.title || '')}" placeholder="例如：汐止站 → 山佳站、百年大榕樹觀景台" />
              </div>
              <div class="tl-field">
                <label>交通工具（可點下方快捷鈕）</label>
                <input type="text" class="pe-transport" value="${escapeHtml(s.transport || '')}" placeholder="選填：台鐵區間車 / 步行 / 捷運" />
                <div class="tl-chip-row">${quickChips}</div>
              </div>
              <div class="tl-field">
                <label>班次 / 車次（前晚查好可直接填）</label>
                <input type="text" class="pe-train" value="${escapeHtml(s.trainNo || '')}" placeholder="選填：例如 1137次 07:42（往中壢）" />
              </div>
              <div class="tl-field">
                <label class="pe-fare-label">${fareLabel}</label>
                <input type="number" min="0" step="1" inputmode="numeric" class="pe-fare" value="${fareVal === '' ? '' : fareVal}" placeholder="${isTransportStop(s.type) ? '留白=自動試算；輸入則手動覆寫' : '選填：輸入門票、餐點等費用'}" />
                <div class="tl-chip-row">
                  <button type="button" class="tl-chip fare-chip" data-fare="0">手動設 0</button>
                  <button type="button" class="tl-chip fare-chip" data-fare="">留白（自動試算）</button>
                </div>
                <div class="tl-fare-hint none pe-fare-hint"></div>
              </div>
              <div class="tl-field">
                <label>備註 / 補給提醒</label>
                <input type="text" class="pe-note" value="${escapeHtml(s.note || '')}" placeholder="選填：吃飯糰與熱茶、注意拉繩防滑..." />
              </div>
              <div class="tl-stop-editor-foot">
                <div style="display:flex;gap:0.35rem;">
                  <button type="button" class="tl-plan-btn" data-act="up" ${idx === 0 ? 'disabled' : ''}>▲ 上移</button>
                  <button type="button" class="tl-plan-btn" data-act="down" ${idx === draftStops.length - 1 ? 'disabled' : ''}>▼ 下移</button>
                  <button type="button" class="tl-plan-btn" data-act="insert">＋ 下方插入</button>
                </div>
                <button type="button" class="tl-plan-btn" data-act="del" style="color:#dc2626;border-color:#fecaca;background:#fef2f2;">✕ 移除</button>
              </div>
            `;

            card.querySelector('.pe-time').addEventListener('input', (e) => { s.time = e.target.value; });
            card.querySelector('.pe-type').addEventListener('change', (e) => {
                s.type = e.target.value;
                card.querySelector('.pe-fare-label').textContent = isTransportStop(s.type) ? '車資手動覆寫（元，留白則自動試算）' : '費用 / 門票餐飲（元）';
                card.querySelector('.pe-fare').placeholder = isTransportStop(s.type) ? '留白=自動試算；輸入則手動覆寫' : '選填：輸入門票、餐點等費用';
                updateStopFareHint(card, s);
                updateDraftFareSummary();
            });
            card.querySelector('.pe-title').addEventListener('input', (e) => {
                s.title = e.target.value;
                updateStopFareHint(card, s);
                updateDraftFareSummary();
            });
            const trInput = card.querySelector('.pe-transport');
            trInput.addEventListener('input', (e) => {
                s.transport = e.target.value;
                updateStopFareHint(card, s);
                updateDraftFareSummary();
            });
            card.querySelectorAll('.tr-chip').forEach((chip) => {
                chip.addEventListener('click', () => {
                    s.transport = chip.dataset.tr;
                    trInput.value = s.transport;
                    updateStopFareHint(card, s);
                    updateDraftFareSummary();
                });
            });
            card.querySelector('.pe-train').addEventListener('input', (e) => { s.trainNo = e.target.value; });

            const fareInput = card.querySelector('.pe-fare');
            fareInput.addEventListener('input', (e) => {
                s.fare = parseFareValue(e.target.value);
                updateStopFareHint(card, s);
                updateDraftFareSummary();
            });
            card.querySelectorAll('.fare-chip').forEach((chip) => {
                chip.addEventListener('click', () => {
                    s.fare = parseFareValue(chip.dataset.fare);
                    fareInput.value = s.fare === '' ? '' : String(s.fare);
                    updateStopFareHint(card, s);
                    updateDraftFareSummary();
                });
            });

            card.querySelector('.pe-note').addEventListener('input', (e) => { s.note = e.target.value; });
            card.querySelector('.pe-remind').addEventListener('change', (e) => { s.remindBefore = Number(e.target.value); });

            card.querySelector('[data-act="up"]').addEventListener('click', () => {
                if (idx > 0) {
                    [draftStops[idx - 1], draftStops[idx]] = [draftStops[idx], draftStops[idx - 1]];
                    renderDraftStops();
                }
            });
            card.querySelector('[data-act="down"]').addEventListener('click', () => {
                if (idx < draftStops.length - 1) {
                    [draftStops[idx], draftStops[idx + 1]] = [draftStops[idx + 1], draftStops[idx]];
                    renderDraftStops();
                }
            });
            card.querySelector('[data-act="insert"]').addEventListener('click', () => {
                draftStops.splice(idx + 1, 0, {
                    id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    time: s.time || '10:00',
                    type: 'spot',
                    title: '',
                    transport: '',
                    trainNo: '',
                    fare: '',
                    note: '',
                    remindBefore: 0,
                    done: false
                });
                renderDraftStops();
            });
            card.querySelector('[data-act="del"]').addEventListener('click', () => {
                draftStops.splice(idx, 1);
                renderDraftStops();
            });

            updateStopFareHint(card, s);
            listEl.appendChild(card);
        });

        updateDraftFareSummary();
    }

    function applyStopTemplate(kind) {
        if (draftStops.length && !confirm('套用範本會覆蓋目前的站點列表，確定套用嗎？')) return;
        const ts = Date.now();
        if (kind === 'hike') {
            draftStops = [
                { id: `st_${ts}_1`, time: '07:45', type: 'transport', title: '汐止站 → 起點車站', transport: '台鐵區間車', trainNo: '', fare: '', note: '持 TPASS 搭車', remindBefore: 20, done: false },
                { id: `st_${ts}_2`, time: '08:40', type: 'trailhead', title: '登山步道入口', transport: '步行', trainNo: '', fare: '', note: '', remindBefore: 0, done: false },
                { id: `st_${ts}_3`, time: '10:00', type: 'summit', title: '山頂觀景台', transport: '', trainNo: '', fare: '', note: '享用自製飯糰與熱茶', remindBefore: 0, done: false },
                { id: `st_${ts}_4`, time: '11:40', type: 'food', title: '下山老街補給', transport: '', trainNo: '', fare: '', note: '在地小吃 / 午餐', remindBefore: 0, done: false },
                { id: `st_${ts}_5`, time: '12:45', type: 'return', title: '返程車站 → 汐止站', transport: '台鐵區間車', trainNo: '', fare: '', note: '下山前 15 分鐘確認班次', remindBefore: 15, done: false }
            ];
        } else {
            draftStops = [
                { id: `st_${ts}_1`, time: '08:30', type: 'transport', title: '出發前往目的地', transport: '台鐵區間車', trainNo: '', fare: '', note: '', remindBefore: 20, done: false },
                { id: `st_${ts}_2`, time: '09:30', type: 'spot', title: '上午散步景點', transport: '步行', trainNo: '', fare: '', note: '', remindBefore: 0, done: false },
                { id: `st_${ts}_3`, time: '12:00', type: 'food', title: '在地午餐', transport: '', trainNo: '', fare: '', note: '', remindBefore: 0, done: false },
                { id: `st_${ts}_4`, time: '14:00', type: 'spot', title: '下午慢遊景點', transport: '步行', trainNo: '', fare: '', note: '', remindBefore: 0, done: false },
                { id: `st_${ts}_5`, time: '16:30', type: 'return', title: '搭車返家', transport: '台鐵區間車', trainNo: '', fare: '', note: '', remindBefore: 15, done: false }
            ];
        }
        renderDraftStops();
    }

    function openPlanEditor(plan = null, returnView = 'tlPlanListView') {
        editingPlanReturnView = returnView;
        const isExisting = Boolean(plan && plan.id);
        editingPlanId = isExisting ? plan.id : null;
        $('tlPlanEditTitle').textContent = isExisting ? '編輯行程預定' : '新增行程預定';
        $('tlPE_Date').value = (plan && plan.date) ? plan.date : toDateStr(selectedDate);
        $('tlPE_Title').value = (plan && plan.title) || '';
        $('tlPE_Route').value = (plan && plan.routeInfo) || '';
        $('tlPE_Transport').value = (plan && plan.transportSummary) || '';
        $('tlPE_Notes').value = (plan && plan.notes) || '';
        draftParty = normalizeParty((plan && plan.party) ? plan.party : loadDefaultParty());
        syncPartyInputsFromDraft();

        draftStops = (plan && Array.isArray(plan.stops))
            ? JSON.parse(JSON.stringify(plan.stops)).map((s) => ({ ...s, fare: parseFareValue(s.fare) }))
            : [];
        if (!isExisting && draftStops.length === 0) {
            applyStopTemplate('hike');
        } else {
            renderDraftStops();
        }
        $('tlPE_DeleteWrap').style.display = isExisting ? 'block' : 'none';
        showView('tlPlanEditView');
    }

    // ===== 裝備清單 Modal =====
    function renderChecklist() {
        const items = loadChecklist();
        const done = items.filter((i) => i.checked).length;
        $('tlChkProgress').textContent = `已完成 ${done} / ${items.length} 項`;

        const groups = new Map();
        items.forEach((it) => {
            if (!groups.has(it.group)) groups.set(it.group, []);
            groups.get(it.group).push(it);
        });

        const body = $('tlChkBody');
        body.innerHTML = '';
        groups.forEach((list, groupName) => {
            const h = document.createElement('div');
            h.className = 'tl-chk-group';
            h.textContent = groupName;
            body.appendChild(h);

            list.forEach((it) => {
                const label = document.createElement('label');
                label.className = `tl-chk-item${it.checked ? ' checked' : ''}`;
                label.innerHTML = `<input type="checkbox" ${it.checked ? 'checked' : ''} /><span>${escapeHtml(it.text)}</span>`;
                label.querySelector('input').addEventListener('change', (e) => {
                    it.checked = e.target.checked;
                    saveChecklist(items);
                    renderChecklist();
                    refresh();
                });
                body.appendChild(label);
            });
        });
    }

    function openChecklistModal() {
        renderChecklist();
        $('tlChecklistModal').classList.add('open');
    }

    // ===== 日曆與照片匯出 =====
    function renderCalendar() {
        const y = calDate.getFullYear(), m = calDate.getMonth();
        $('tlCalTitle').textContent = `${y}年${m + 1}月`;

        const photoDays = new Set(cachedRecords.map((r) => (r.timestamp || '').slice(0, 10)));
        const planDays = new Set(cachedPlans.map((p) => p.date));
        const todayStr = toDateStr(new Date());
        const selStr = filterMode === 'day' ? toDateStr(selectedDate) : '';
        const firstWeekday = new Date(y, m, 1).getDay();
        const daysInMonth = new Date(y, m + 1, 0).getDate();

        const grid = $('tlCalGrid');
        grid.innerHTML = '';
        for (let i = 0; i < firstWeekday; i++) {
            grid.appendChild(document.createElement('div'));
        }
        for (let d = 1; d <= daysInMonth; d++) {
            const iso = `${y}-${pad(m + 1)}-${pad(d)}`;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cal-day';
            btn.textContent = d;
            if (iso === todayStr) btn.classList.add('is-today');
            if (photoDays.has(iso)) btn.classList.add('has-photo');
            if (planDays.has(iso)) btn.classList.add('has-plan');
            if (iso === selStr) btn.classList.add('is-selected');
            btn.addEventListener('click', () => {
                selectedDate = new Date(y, m, d);
                viewDate = new Date(y, m, 1);
                filterMode = 'day';
                $('tlCalModal').classList.remove('open');
                refresh();
            });
            grid.appendChild(btn);
        }
    }

    function renderExportModal() {
        const y = viewDate.getFullYear(), m = viewDate.getMonth();
        const startStr = $('tlExpStart').value;
        const endStr = $('tlExpEnd').value;
        const onlyUnsaved = $('tlExpOnlyUnsaved').checked;

        let pool = cachedRecords.filter((r) => getRecordPhotos(r).length > 0);
        if (exportScope === 'month') {
            const monthPrefix = `${y}-${pad(m + 1)}`;
            pool = pool.filter((r) => (r.timestamp || '').startsWith(monthPrefix));
        } else if (exportScope === 'range') {
            pool = pool.filter((r) => {
                const day = (r.timestamp || '').slice(0, 10);
                return (!startStr || day >= startStr) && (!endStr || day <= endStr);
            });
        }

        const totalPhotos = pool.reduce((sum, r) => sum + getRecordPhotos(r).length, 0);
        const targetRecs = onlyUnsaved ? pool.filter((r) => !r.savedToPhone) : pool;
        const targetPhotos = targetRecs.reduce((sum, r) => sum + getRecordPhotos(r).length, 0);

        $('tlExpSummary').textContent = onlyUnsaved
            ? `此範圍共 ${totalPhotos} 張，尚有 ${targetPhotos} 張未存入手機`
            : `此範圍共可匯出 ${targetPhotos} 張照片`;

        const listEl = $('tlExpBatchList');
        listEl.innerHTML = '';

        if (targetPhotos === 0) {
            listEl.innerHTML = `<div style="text-align:center;color:#6b7280;padding:1rem 0;">目前沒有需要匯出的照片</div>`;
            return;
        }

        const batches = [];
        let curBatch = { items: [], photoCount: 0 };
        targetRecs.forEach((rec) => {
            const pCount = getRecordPhotos(rec).length;
            if (curBatch.photoCount > 0 && curBatch.photoCount + pCount > BATCH_SIZE) {
                batches.push(curBatch);
                curBatch = { items: [], photoCount: 0 };
            }
            curBatch.items.push(rec);
            curBatch.photoCount += pCount;
        });
        if (curBatch.items.length) batches.push(curBatch);

        let accPhotos = 0;
        batches.forEach((b, i) => {
            const startNum = accPhotos + 1;
            const endNum = accPhotos + b.photoCount;
            accPhotos = endNum;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'export-batch-btn';
            btn.textContent = batches.length === 1
                ? `📲 立即匯出這 ${b.photoCount} 張照片`
                : `📲 匯出第 ${i + 1} 批（第 ${startNum}～${endNum} 張）`;

            btn.addEventListener('click', async () => {
                const ok = await exportPhotosToDevice(b.items);
                if (ok) {
                    await markRecordsSavedToPhone(b.items.map((r) => r.id));
                    btn.classList.add('done');
                    btn.textContent = batches.length === 1
                        ? `✓ 已完成匯出 (${b.photoCount} 張)`
                        : `✓ 第 ${i + 1} 批已完成 (${b.photoCount} 張)`;
                    await refresh();
                }
            });
            listEl.appendChild(btn);
        });
    }

    async function autoFillLocation() {
        const locInput = $('tlLocation');
        locInput.placeholder = '正在偵測目前位置...';
        const detected = await detectLocationText();
        if (detected && !locInput.value.trim()) locInput.value = detected;
        locInput.placeholder = '例如：礁溪、台北101';
    }

    function renderFormPhotos() {
        const grid = $('tlPhotoGrid');
        const emptyHint = $('tlPhotoEmpty');
        const countEl = $('tlPhotoCount');
        const saveBtn = $('tlSaveToPhone');

        countEl.textContent = currentPhotos.length ? `已加入 ${currentPhotos.length} 張照片` : '尚未加入照片';
        emptyHint.style.display = currentPhotos.length ? 'none' : 'block';
        saveBtn.style.display = currentPhotos.length ? 'block' : 'none';
        saveBtn.textContent = editingSavedToPhone
            ? `✓ 已存入手機（點此可再次存入全部 ${currentPhotos.length} 張）`
            : `📲 存入手機相簿（共 ${currentPhotos.length} 張）`;

        grid.innerHTML = '';
        currentPhotos.forEach((src, idx) => {
            const card = document.createElement('div');
            card.className = 'tl-photo-card';
            card.innerHTML = `
              <img src="${src}" alt="照片 ${idx + 1}" />
              <span class="tl-photo-idx">#${idx + 1}</span>
              <button type="button" class="tl-photo-del" title="移除這張照片">✕</button>
            `;
            card.querySelector('img').addEventListener('click', () => {
                $('tlViewerImg').src = src;
                $('tlPhotoViewerModal').classList.add('open');
            });
            card.querySelector('.tl-photo-del').addEventListener('click', (e) => {
                e.stopPropagation();
                if (confirm(`確定要移除第 ${idx + 1} 張照片嗎？（地點與文字紀錄會保留）`)) {
                    currentPhotos.splice(idx, 1);
                    renderFormPhotos();
                }
            });
            grid.appendChild(card);
        });
    }

    function openForm(rec = null, preset = null) {
        const now = new Date();
        const todayStr = toDateStr(now);
        editingId = rec ? rec.id : null;
        editingSavedToPhone = rec ? Boolean(rec.savedToPhone) : false;
        editingPlanMeta = {
            planId: rec ? (rec.planId || '') : (preset?.planId || ''),
            stopId: rec ? (rec.stopId || '') : (preset?.stopId || '')
        };

        const activePlan = cachedPlans.find((p) => p.date === (filterMode === 'day' ? toDateStr(selectedDate) : todayStr));
        const defaultTrip = preset?.trip
            || activePlan?.title
            || localStorage.getItem('aira_last_trip')
            || `${now.getFullYear()}年${now.getMonth() + 1}月 旅遊`;

        const defaultDT = preset?.dateStr && preset.dateStr !== todayStr
            ? `${preset.dateStr}T${preset.timeStr || '09:00'}`
            : toDateTimeLocal(now);

        $('tlTitle').value = rec ? rec.title : (preset?.title || '');
        $('tlLocation').value = rec ? rec.location : (preset?.location || '');
        $('tlDateTime').value = rec ? rec.timestamp.slice(0, 16) : defaultDT;
        $('tlTrip').value = rec ? rec.trip : defaultTrip;
        $('tlCategory').value = rec ? rec.category : (preset?.category || '景點');
        $('tlMemo').value = rec ? rec.memo : '';
        currentPhotos = rec ? [...getRecordPhotos(rec)] : [];
        renderFormPhotos();
        $('tlDeleteWrap').style.display = rec ? 'flex' : 'none';
        showView('tlFormView');

        if (!rec && !preset?.location) autoFillLocation();
    }

    function closeForm() {
        showView('tlListView');
    }

    // ===== 事件綁定 =====
    $('tlMenu').addEventListener('click', openModuleSwitcher);
    $('tlNavMenu').addEventListener('click', openModuleSwitcher);
    $('tlNavAdd').addEventListener('click', () => openForm(null));
    $('tlCancel').addEventListener('click', closeForm);
    $('tlDetectLoc').addEventListener('click', () => {
        $('tlLocation').value = '';
        autoFillLocation();
    });

    $('tlCloseViewer').addEventListener('click', () => $('tlPhotoViewerModal').classList.remove('open'));
    $('tlPhotoViewerModal').addEventListener('click', (e) => {
        if (e.target.id === 'tlPhotoViewerModal') $('tlPhotoViewerModal').classList.remove('open');
    });

    $('tlOpenPlans').addEventListener('click', openPlanManager);
    $('tlNavPlanLink').addEventListener('click', openPlanManager);
    $('tlCard2ManageBtn').addEventListener('click', openPlanManager);
    $('tlCard2GearBtn').addEventListener('click', openChecklistModal);
    $('tlHeroQuickAddCard').addEventListener('click', () => openPlanEditor(null, 'tlListView'));

    $('tlPlanBack').addEventListener('click', () => { showView('tlListView'); refresh(); });
    $('tlPlanAddTop').addEventListener('click', () => openPlanEditor(null, 'tlPlanListView'));
    $('tlPlanNewBtn').addEventListener('click', () => openPlanEditor(null, 'tlPlanListView'));
    $('tlPlanEditCancel').addEventListener('click', () => showView(editingPlanReturnView));
    $('tlTplHike').addEventListener('click', () => applyStopTemplate('hike'));
    $('tlTplDayTrip').addEventListener('click', () => applyStopTemplate('daytrip'));

    // 同行人數與票種控制
    $('tlPE_TpassMode').addEventListener('change', (e) => {
        draftParty.tpassMode = e.target.value;
        updatePartyHint();
        updateAllStopFareHints();
    });
    ['tlPE_TpassCount', 'tlPE_AdultCount', 'tlPE_HalfCount'].forEach((id) => {
        $(id).addEventListener('input', () => {
            draftParty = normalizeParty({
                tpassMode: $('tlPE_TpassMode').value,
                tpassCount: $('tlPE_TpassCount').value,
                adultCount: $('tlPE_AdultCount').value,
                halfCount: $('tlPE_HalfCount').value
            });
            updatePartyHint();
            updateAllStopFareHints();
        });
    });
    container.querySelectorAll('.party-preset').forEach((btn) => {
        btn.addEventListener('click', () => {
            draftParty = normalizeParty({
                tpassMode: btn.dataset.mode,
                tpassCount: btn.dataset.tp,
                adultCount: btn.dataset.ad,
                halfCount: btn.dataset.hf
            });
            syncPartyInputsFromDraft();
            updateAllStopFareHints();
        });
    });
    $('tlPE_SaveDefaultParty').addEventListener('click', () => {
        saveDefaultParty(draftParty);
        alert(`已設為預設同行組合：\n${formatPartyLabel(draftParty)}`);
    });

    // 票價表 Modal 事件
    $('tlPlanFareTableBtn').addEventListener('click', () => openFareModal());
    $('tlPE_OpenFareModal').addEventListener('click', () => openFareModal());
    $('tlCloseFareModal').addEventListener('click', () => $('tlFareModal').classList.remove('open'));
    $('tlFareModal').addEventListener('click', (e) => {
        if (e.target.id === 'tlFareModal') $('tlFareModal').classList.remove('open');
    });
    $('tlFareAddRoute').addEventListener('click', () => {
        const from = prompt('請輸入起站名稱（例如：汐止站 或 台北）：');
        if (!from || !from.trim()) return;
        const to = prompt('請輸入訖站名稱（例如：瑞芳站 或 鶯歌）：');
        if (!to || !to.trim()) return;
        const key = normalizeRouteKey(`${from}→${to}`);
        if (!key) return alert('起訖站不能相同或為空');
        if (!draftFareEntries[key]) {
            draftFareEntries[key] = { adult: null, half: null, tpassEligible: true, _isOverride: true };
        }
        renderFareModalList(key);
    });
    $('tlFareSaveBtn').addEventListener('click', async () => {
        const overrides = {};
        // 標記被刪除的 base routes
        Object.keys(baseFareJson.routes || {}).forEach((k) => {
            if (!draftFareEntries[k]) overrides[k] = { _deleted: true };
        });
        // 儲存異動或自訂區間
        Object.keys(draftFareEntries).forEach((k) => {
            const e = draftFareEntries[k];
            const base = baseFareJson.routes?.[k];
            const isDiff = !base
                || normalizeNullableNum(e.adult) !== normalizeNullableNum(base.adult)
                || normalizeNullableNum(e.half) !== normalizeNullableNum(base.half)
                || Boolean(e.tpassEligible) !== Boolean(base.tpassEligible);
            if (isDiff || e._isOverride) {
                overrides[k] = {
                    adult: normalizeNullableNum(e.adult),
                    half: normalizeNullableNum(e.half),
                    tpassEligible: e.tpassEligible !== false
                };
            }
        });
        saveFareOverrides(overrides);
        $('tlFareModal').classList.remove('open');
        if ($('tlPlanEditView').classList.contains('active')) {
            updateAllStopFareHints();
        }
        await refresh();
        if ($('tlPlanListView').classList.contains('active')) {
            renderPlanManagerList();
        }
    });
    $('tlFareExportJson').addEventListener('click', () => {
        const routesOut = {};
        Object.keys(draftFareEntries).sort((a, b) => a.localeCompare(b, 'zh-Hant')).forEach((k) => {
            const e = draftFareEntries[k];
            routesOut[k] = {
                adult: normalizeNullableNum(e.adult),
                half: normalizeNullableNum(e.half),
                tpassEligible: e.tpassEligible !== false
            };
        });
        const payload = {
            updatedAt: toDateStr(new Date()),
            note: '請依台鐵 e 訂通或官方公告填入現行單程區間車票價（雙向共用）。half 留 null 時暫以全票 5 折四捨五入估算；非月票適用範圍請將 tpassEligible 設為 false。',
            routes: routesOut
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'tra-fares.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
    });
    $('tlFareReloadJson').addEventListener('click', async () => {
        if (!confirm('確定要清除此裝置的本機票價修改，重新讀取 data/tra-fares.json 嗎？')) return;
        saveFareOverrides({});
        await loadFareData();
        openFareModal();
        if ($('tlPlanEditView').classList.contains('active')) updateAllStopFareHints();
        await refresh();
        if ($('tlPlanListView').classList.contains('active')) renderPlanManagerList();
    });

    $('tlPE_AddStop').addEventListener('click', () => {
        const last = draftStops[draftStops.length - 1];
        draftStops.push({
            id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            time: last?.time || '10:00',
            type: 'spot',
            title: '',
            transport: '',
            trainNo: '',
            fare: '',
            note: '',
            remindBefore: 0,
            done: false
        });
        renderDraftStops();
    });

    $('tlPlanEditSave').addEventListener('click', async () => {
        const date = $('tlPE_Date').value.trim();
        const title = $('tlPE_Title').value.trim();
        if (!date) return alert('請選擇預定日期');
        if (!title) return alert('請輸入行程標題');

        const planObj = {
            id: editingPlanId || `plan_${date}_${Date.now()}`,
            date,
            title,
            routeInfo: $('tlPE_Route').value.trim(),
            transportSummary: $('tlPE_Transport').value.trim(),
            notes: $('tlPE_Notes').value.trim(),
            party: normalizeParty(draftParty),
            stops: draftStops
                .filter((s) => s.title.trim() || s.time.trim() || parseFareValue(s.fare) !== '')
                .map((s) => ({ ...s, fare: parseFareValue(s.fare) }))
        };

        await saveRecord(PLAN_MODULE_ID, planObj);
        const [y, m, d] = date.split('-').map(Number);
        selectedDate = new Date(y, m - 1, d);
        viewDate = new Date(y, m - 1, 1);
        expandedPlanDates.add(date);
        if (editingPlanReturnView === 'tlPlanListView') {
            await refresh();
            renderPlanManagerList();
            showView('tlPlanListView');
        } else {
            filterMode = 'day';
            showView('tlListView');
            await refresh();
        }
    });

    $('tlPE_Delete').addEventListener('click', async () => {
        if (editingPlanId && confirm('確定要刪除這一天的行程預定嗎？（已記錄的記事不會被刪除）')) {
            await deleteRecord(editingPlanId);
            await refresh();
            if (editingPlanReturnView === 'tlPlanListView') {
                renderPlanManagerList();
                showView('tlPlanListView');
            } else {
                showView('tlListView');
            }
        }
    });

    $('tlPlanLoadSpring').addEventListener('click', async () => {
        const preset = getSpring2027Preset();
        const exists = cachedPlans.some((p) => p.id.startsWith('plan_2027-02-'));
        const msg = exists
            ? '偵測到已有 2027 春節行程，是否重新載入並更新這 7 天企劃？（若已自訂過車次、同行人數或手動金額會被覆蓋）'
            : '確定要一鍵匯入 2027/02/04～02/10《台鐵北部 7 日低山漫步企劃》嗎？';
        if (!confirm(msg)) return;

        for (const p of preset) {
            await saveRecord(PLAN_MODULE_ID, p);
        }
        viewDate = new Date(2027, 1, 1);
        selectedDate = new Date(2027, 1, 4);
        filterMode = 'month';
        await refresh();
        renderPlanManagerList();
        alert('🎉 已成功匯入 2027 春節 7 日低山行程！\n可點「🎫 管理台鐵票價表」填入各區間單程票價，系統就會自動試算整趟車資。');
    });

    $('tlPlanExportBtn').addEventListener('click', () => {
        if (!cachedPlans.length) return alert('目前沒有可匯出的行程');
        const blob = new Blob([JSON.stringify(cachedPlans, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `AIRA_旅遊行程備份_${toDateStr(new Date())}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
    });

    $('tlPlanImportBtn').addEventListener('click', () => $('tlPlanFileInput').click());
    $('tlPlanFileInput').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            const arr = Array.isArray(parsed) ? parsed : [parsed];
            let count = 0;
            for (const p of arr) {
                if (p && p.date && p.title) {
                    await saveRecord(PLAN_MODULE_ID, {
                        ...p,
                        id: p.id || `plan_${p.date}_${Date.now()}_${count}`
                    });
                    count++;
                }
            }
            await refresh();
            renderPlanManagerList();
            alert(`已成功匯入 ${count} 天行程！`);
        } catch (err) {
            alert('JSON 格式有誤，匯入失敗：' + (err?.message || err));
        } finally {
            e.target.value = '';
        }
    });

    $('tlToggleNotify').addEventListener('click', async () => {
        if (!('Notification' in window)) {
            alert('此瀏覽器不支援網頁通知，建議直接使用行程卡片的「🔔 行事曆提醒」匯入系統行事曆！');
            return;
        }
        const currentlyOn = localStorage.getItem(NOTIFY_PREF_KEY) === '1' && Notification.permission === 'granted';
        if (currentlyOn) {
            localStorage.setItem(NOTIFY_PREF_KEY, '0');
            updateNotifyButtonUI();
            return;
        }
        const perm = await Notification.requestPermission();
        if (perm === 'granted') {
            localStorage.setItem(NOTIFY_PREF_KEY, '1');
            updateNotifyButtonUI();
            new Notification('旅遊提醒已開啟', { body: '旅途中開啟 App 時，站點時間到了會自動提醒您！' });
        } else {
            alert('通知權限未允許。可直接使用「🔔 行事曆提醒」匯入內建行事曆，離線也會準時響鈴。');
        }
    });

    $('tlOpenChecklist').addEventListener('click', openChecklistModal);
    $('tlCloseChecklist').addEventListener('click', () => $('tlChecklistModal').classList.remove('open'));
    $('tlChecklistModal').addEventListener('click', (e) => {
        if (e.target.id === 'tlChecklistModal') $('tlChecklistModal').classList.remove('open');
    });
    $('tlChkReset').addEventListener('click', () => {
        if (!confirm('確定要將所有裝備勾選狀態重置，準備下一趟行程嗎？')) return;
        const items = loadChecklist().map((i) => ({ ...i, checked: false }));
        saveChecklist(items);
        renderChecklist();
        refresh();
    });
    $('tlChkAddItem').addEventListener('click', () => {
        const txt = prompt('輸入要新增的自訂裝備項目：');
        if (!txt || !txt.trim()) return;
        const items = loadChecklist();
        items.push({ id: `c_${Date.now()}`, group: '6. 個人自訂項目', text: txt.trim(), checked: false });
        saveChecklist(items);
        renderChecklist();
        refresh();
    });

    $('tlOpenCal').addEventListener('click', () => {
        calDate = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
        renderCalendar();
        $('tlCalModal').classList.add('open');
    });
    $('tlCalPrev').addEventListener('click', () => { calDate.setMonth(calDate.getMonth() - 1); renderCalendar(); });
    $('tlCalNext').addEventListener('click', () => { calDate.setMonth(calDate.getMonth() + 1); renderCalendar(); });
    $('tlCalClose').addEventListener('click', () => $('tlCalModal').classList.remove('open'));
    $('tlCalModal').addEventListener('click', (e) => {
        if (e.target.id === 'tlCalModal') $('tlCalModal').classList.remove('open');
    });

    $('tlOpenExport').addEventListener('click', () => {
        const today = toDateStr(new Date());
        if (!$('tlExpStart').value) $('tlExpStart').value = today.slice(0, 8) + '01';
        if (!$('tlExpEnd').value) $('tlExpEnd').value = today;
        renderExportModal();
        $('tlExportModal').classList.add('open');
    });
    $('tlCloseExport').addEventListener('click', () => $('tlExportModal').classList.remove('open'));
    $('tlExportModal').addEventListener('click', (e) => {
        if (e.target.id === 'tlExportModal') $('tlExportModal').classList.remove('open');
    });
    container.querySelectorAll('.export-tabs button').forEach((btn) => {
        btn.addEventListener('click', () => {
            exportScope = btn.dataset.scope;
            container.querySelectorAll('.export-tabs button').forEach((b) => b.classList.toggle('active', b === btn));
            $('tlExportRange').classList.toggle('show', exportScope === 'range');
            renderExportModal();
        });
    });
    $('tlExpStart').addEventListener('change', renderExportModal);
    $('tlExpEnd').addEventListener('change', renderExportModal);
    $('tlExpOnlyUnsaved').addEventListener('change', renderExportModal);

    $('tlToggleBatch').addEventListener('click', () => setBatchMode(!batchMode));
    $('tlAlertCleanBtn').addEventListener('click', () => setBatchMode(true));
    $('tlBatchCancel').addEventListener('click', () => setBatchMode(false));
    $('tlBatchAll').addEventListener('click', () => {
        if (selectedIds.size === currentVisibleIds.length) selectedIds.clear();
        else currentVisibleIds.forEach((id) => selectedIds.add(id));
        $('tlBatchCount').textContent = `已選 ${selectedIds.size} 筆`;
        refresh();
    });
    $('tlBatchSave').addEventListener('click', async () => {
        if (selectedIds.size === 0) return alert('請先勾選要存入的照片紀錄');
        const targets = cachedRecords.filter((r) => selectedIds.has(r.id));
        const ok = await exportPhotosToDevice(targets);
        if (ok) {
            await markRecordsSavedToPhone(targets.map((r) => r.id));
            setBatchMode(false);
        }
    });
    $('tlBatchDel').addEventListener('click', async () => {
        if (selectedIds.size === 0) return alert('請先勾選要刪除的紀錄');
        if (confirm(`確定要刪除已勾選的 ${selectedIds.size} 筆紀錄？`)) {
            await deleteMultipleRecords([...selectedIds]);
            setBatchMode(false);
        }
    });

    $('tlModeNormal').addEventListener('click', () => {
        preferBox = false;
        $('tlModeNormal').classList.add('active');
        $('tlModeBox').classList.remove('active');
    });
    $('tlModeBox').addEventListener('click', () => {
        preferBox = true;
        $('tlModeBox').classList.add('active');
        $('tlModeNormal').classList.remove('active');
    });

    $('tlOpenCam').addEventListener('click', async () => {
        const result = await openCamera({ boxEnabled: preferBox });
        if (result) {
            currentPhotos.push(result.dataUrl);
            editingSavedToPhone = false;
            renderFormPhotos();
            if (!editingId) $('tlDateTime').value = toDateTimeLocal(result.date);
        }
    });

    $('tlAddAlbumBtn').addEventListener('click', () => $('tlAlbumInput').click());
    $('tlAlbumInput').addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        for (const f of files) {
            try {
                const compressed = await compressImageFile(f);
                currentPhotos.push(compressed);
            } catch { /* skip broken image */ }
        }
        editingSavedToPhone = false;
        renderFormPhotos();
        e.target.value = '';
    });

    $('tlSaveToPhone').addEventListener('click', async () => {
        if (!currentPhotos.length) return;
        const ok = await exportPhotosToDevice([{
            photos: currentPhotos,
            timestamp: $('tlDateTime').value || toDateTimeLocal(new Date())
        }]);
        if (ok) {
            editingSavedToPhone = true;
            renderFormPhotos();
            if (editingId) {
                await markRecordsSavedToPhone([editingId]);
                await refresh();
            }
        }
    });

    $('tlSave').addEventListener('click', async () => {
        const title = $('tlTitle').value.trim();
        const location = $('tlLocation').value.trim();
        const trip = $('tlTrip').value.trim();
        if (trip) localStorage.setItem('aira_last_trip', trip);
        try {
            await saveRecord(MODULE_ID, {
                id: editingId || `rec_${Date.now()}`,
                title: title || location || '旅遊記事',
                location,
                timestamp: $('tlDateTime').value || toDateTimeLocal(new Date()),
                trip,
                category: $('tlCategory').value,
                memo: $('tlMemo').value.trim(),
                photo: currentPhotos[0] || '',
                photos: [...currentPhotos],
                savedToPhone: editingSavedToPhone,
                planId: editingPlanMeta.planId,
                stopId: editingPlanMeta.stopId
            });
            closeForm();
            await refresh();
        } catch (err) {
            if (err && err.name === 'QuotaExceededError') {
                alert('手機儲存空間已滿，無法儲存！將為您開啟批次清理模式，請先刪除舊照片。');
                closeForm();
                setBatchMode(true);
            } else {
                alert('儲存失敗：' + (err?.message || err));
            }
        }
    });

    $('tlDelete').addEventListener('click', async () => {
        if (editingId && confirm('確定要刪除此筆紀錄？')) {
            await deleteRecord(editingId);
            closeForm();
            await refresh();
        }
    });

    $('tlPrev').addEventListener('click', () => {
        if (filterMode === 'day') {
            selectedDate.setDate(selectedDate.getDate() - 1);
            viewDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
        } else {
            viewDate.setMonth(viewDate.getMonth() - 1);
        }
        refresh();
    });
    $('tlNext').addEventListener('click', () => {
        if (filterMode === 'day') {
            selectedDate.setDate(selectedDate.getDate() + 1);
            viewDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
        } else {
            viewDate.setMonth(viewDate.getMonth() + 1);
        }
        refresh();
    });
    $('tlDayBtn').addEventListener('click', () => {
        filterMode = 'day';
        refresh();
    });
    $('tlAll').addEventListener('click', () => {
        filterMode = 'month';
        refresh();
    });
    $('tlNavToday').addEventListener('click', () => {
        selectedDate = new Date();
        viewDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
        filterMode = 'day';
        refresh();
    });
    $('tlNavAll').addEventListener('click', () => $('tlAll').click());

    const toggleSearch = () => {
        $('tlSearchBar').classList.toggle('open');
        if ($('tlSearchBar').classList.contains('open')) $('tlSearchInput').focus();
    };
    $('tlSearchBtn').addEventListener('click', toggleSearch);
    $('tlNavSearch').addEventListener('click', toggleSearch);
    $('tlSearchInput').addEventListener('input', (e) => { searchQuery = e.target.value; refresh(); });

    const onNetChange = () => updateStorageUI();
    const onSettingsChanged = () => {
        const titleEl = $('tlTopbarTitle');
        if (titleEl) titleEl.textContent = getModuleName('travel-log', '旅遊');
        
    };
    window.addEventListener('online', onNetChange);
    window.addEventListener('offline', onNetChange);
    window.addEventListener('app:settings-changed', onSettingsChanged);

    const timer = setInterval(() => {
        if (!container.isConnected) {
            clearInterval(timer);
            return;
        }
        updateNextStopBannerAndNotify();
    }, 30000);

    await loadFareData();
    await refresh();

    return () => {
        clearInterval(timer);
        window.removeEventListener('online', onNetChange);
        window.removeEventListener('offline', onNetChange);
        window.removeEventListener('app:settings-changed', onSettingsChanged);
    };
}