// modules/invoice-log/index.js - 商業級發票管理模組（含財政部 CSV 快捷匯入與 Gmail 雲端同步）
import { mountCloudSync } from './cloud-sync.js';
import { openCamera } from '../../core/media/camera.js';
import { getModuleName } from '../../core/settings/settings.js';
import { iconSvg } from '../../core/icons.js';
import {
    getRecordsByModule,
    saveRecord,
    deleteRecord,
    getStorageStatus
} from '../../core/storage.js';

const MODULE_ID = 'invoice-log';
const SELLER_MAP_KEY = 'aira_seller_map';
const MOF_PORTAL_URL = 'https://www.einvoice.nat.gov.tw/';
const pad = (n) => String(n).padStart(2, '0');

function toDateStr(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toDateTimeLocal(d) {
    return `${toDateStr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c]));
}

function normalizeInvoiceNo(raw) {
    const clean = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const match = clean.match(/([A-Z]{2})(\d{8})/);
    return match ? `${match[1]}-${match[2]}` : clean;
}

function isValidInvoiceNo(val) {
    return /^[A-Z]{2}-\d{8}$/.test(normalizeInvoiceNo(val));
}

function normalizeDateString(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    // YYYYMMDD (例如 20261225)
    let m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    // YYYY/MM/DD、YYYY-MM-DD 或 YYYY年MM月DD日
    m = s.match(/^(\d{4})\s*[\/\-年]\s*(\d{1,2})\s*[\/\-月]\s*(\d{1,2})/);
    if (m) return `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`;
    // 民國年 YYY/MM/DD、YYY-MM-DD 或 YYY年MM月DD日 (例如 115/12/25)
    m = s.match(/^(\d{2,3})\s*[\/\-年]\s*(\d{1,2})\s*[\/\-月]\s*(\d{1,2})/);
    if (m) return `${Number(m[1]) + 1911}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`;
    // 民國年 7 碼 YYYMMDD (例如 1151225)
    m = s.match(/^(\d{3})(\d{2})(\d{2})$/);
    if (m) return `${Number(m[1]) + 1911}-${m[2]}-${m[3]}`;
    return '';
}

function parseAmountNumber(raw) {
    const clean = String(raw || '').replace(/[,$\s元]/g, '');
    if (!clean) return '';
    const num = Number(clean);
    return Number.isFinite(num) ? String(Math.round(num)) : '';
}

async function decodeCsvFile(file) {
    const buf = await file.arrayBuffer();
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^\uFEFF/, '');
    } catch {
        try {
            return new TextDecoder('big5').decode(buf);
        } catch {
            return new TextDecoder('utf-8').decode(buf).replace(/^\uFEFF/, '');
        }
    }
}

function parseCsvLine(line) {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inQuotes) {
            if (ch === '"' && line[i + 1] === '"') {
                cur += '"';
                i++;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                cur += ch;
            }
        } else if (ch === '"') {
            inQuotes = true;
        } else if (ch === ',') {
            out.push(cur.trim());
            cur = '';
        } else {
            cur += ch;
        }
    }
    out.push(cur.trim());
    return out;
}

// 解析財政部電子發票匯出檔（同時相容 M|... 直線格式 與 標準逗號 CSV）
function parseMofCsvText(text) {
    const lines = String(text || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

    const parsed = [];
    let skippedVoid = 0;

    // 1. 財政部載具查詢「M|...」直線分隔格式
    const mLines = lines.filter((l) => /^M\|/i.test(l));
    if (mLines.length > 0) {
        for (const line of mLines) {
            const cols = line.split('|').map((c) => c.trim());
            // M|載具名稱|載具號碼|發票日期|商店統編|商店店名|發票號碼|總金額|發票狀態
            const status = cols[8] || '';
            if (/作廢|void/i.test(status)) {
                skippedVoid++;
                continue;
            }
            const invoiceNo = normalizeInvoiceNo(cols[6] || '');
            if (!isValidInvoiceNo(invoiceNo)) continue;
            parsed.push({
                invoiceNo,
                date: normalizeDateString(cols[3] || ''),
                sellerId: (cols[4] || '').replace(/\D/g, '').slice(0, 8),
                store: cols[5] || '',
                amount: parseAmountNumber(cols[7] || ''),
                memo: cols[1] ? `載具：${cols[1]}` : ''
            });
        }
        return { rows: parsed, skippedVoid };
    }

    // 2. 標準逗號分隔 CSV（自動比對標題列）
    let headerIdx = -1;
    let colMap = { no: -1, date: -1, amount: -1, store: -1, sellerId: -1, status: -1, carrier: -1 };

    for (let i = 0; i < Math.min(lines.length, 10); i++) {
        const cols = parseCsvLine(lines[i]);
        const findCol = (re) => cols.findIndex((c) => re.test(c));
        const noIdx = findCol(/發票號碼|號碼|invoice/i);
        if (noIdx >= 0) {
            headerIdx = i;
            colMap = {
                no: noIdx,
                date: findCol(/發票日期|開立日期|日期|date/i),
                amount: findCol(/總金額|金額|amount|total/i),
                store: findCol(/商店店名|賣方名稱|商店名稱|店家|store/i),
                sellerId: findCol(/商店統編|賣方統編|統編|seller/i),
                status: findCol(/發票狀態|狀態|status/i),
                carrier: findCol(/載具名稱|載具/i)
            };
            break;
        }
    }

    const startRow = headerIdx >= 0 ? headerIdx + 1 : 0;
    for (let i = startRow; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        if (cols.length < 2) continue;

        if (colMap.status >= 0 && /作廢|void/i.test(cols[colMap.status] || '')) {
            skippedVoid++;
            continue;
        }

        let rawNo = colMap.no >= 0 ? (cols[colMap.no] || '') : '';
        if (!isValidInvoiceNo(rawNo)) {
            rawNo = cols.find((c) => isValidInvoiceNo(c)) || '';
        }
        const invoiceNo = normalizeInvoiceNo(rawNo);
        if (!isValidInvoiceNo(invoiceNo)) continue;

        let dateStr = colMap.date >= 0 ? normalizeDateString(cols[colMap.date] || '') : '';
        if (!dateStr) {
            for (const c of cols) {
                const d = normalizeDateString(c);
                if (d) { dateStr = d; break; }
            }
        }

        const sellerId = colMap.sellerId >= 0 ? (cols[colMap.sellerId] || '').replace(/\D/g, '').slice(0, 8) : '';
        const store = colMap.store >= 0 ? (cols[colMap.store] || '') : '';
        const amount = colMap.amount >= 0 ? parseAmountNumber(cols[colMap.amount] || '') : '';
        const carrier = colMap.carrier >= 0 ? (cols[colMap.carrier] || '') : '';

        parsed.push({
            invoiceNo,
            date: dateStr,
            sellerId,
            store,
            amount,
            memo: carrier ? `載具：${carrier}` : ''
        });
    }

    return { rows: parsed, skippedVoid };
}

function getSellerMap() {
    try {
        return JSON.parse(localStorage.getItem(SELLER_MAP_KEY) || '{}');
    } catch {
        return {};
    }
}

function saveSellerName(sellerId, storeName) {
    if (!sellerId || !storeName || storeName.startsWith('統編：')) return;
    const map = getSellerMap();
    map[sellerId] = storeName;
    localStorage.setItem(SELLER_MAP_KEY, JSON.stringify(map));
}

function getPeriodInfo(year, periodIdx) {
    const rocYear = year - 1911;
    const startMonth = periodIdx * 2 + 1;
    const endMonth = startMonth + 1;
    const title = `${rocYear}年${pad(startMonth)}-${pad(endMonth)}月`;
    const drawYear = endMonth === 12 ? year + 1 : year;
    const drawMonth = endMonth === 12 ? 1 : endMonth + 1;
    const drawDate = `${drawYear}/${pad(drawMonth)}/25`;
    return { title, startMonth, endMonth, drawDate };
}

async function ensureHtml5Qr() {
    if (window.Html5Qrcode) return window.Html5Qrcode;
    await new Promise((resolve, reject) => {
        const existing = document.querySelector('script[data-h5qr="1"]');
        if (existing) {
            existing.addEventListener('load', () => resolve(), { once: true });
            existing.addEventListener('error', () => reject(new Error('load failed')), { once: true });
            return;
        }
        const s = document.createElement('script');
        s.src = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';
        s.async = true;
        s.dataset.h5qr = '1';
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('load failed'));
        document.head.appendChild(s);
    });
    return window.Html5Qrcode;
}

function parseTaiwanEInvoiceQr(raw) {
    const text = String(raw || '').trim();
    if (!text) return null;
    if (text.startsWith('**')) return { isRightQr: true };

    const qrMatch = text.match(/^([A-Z]{2})(\d{8})(\d{3})(\d{2})(\d{2})([0-9A-Za-z]{4})([0-9A-Fa-f]{8})([0-9A-Fa-f]{8})([0-9A-Za-z]{8})(\d{8})/);
    if (qrMatch) {
        const year = Number(qrMatch[3]) + 1911;
        const totalAmount = parseInt(qrMatch[8], 16);
        return {
            invoiceNo: `${qrMatch[1]}-${qrMatch[2]}`,
            date: Number.isNaN(year) ? '' : `${year}-${qrMatch[4]}-${qrMatch[5]}`,
            amount: Number.isNaN(totalAmount) ? '' : String(totalAmount),
            sellerId: qrMatch[10]
        };
    }

    const barMatch = text.toUpperCase().match(/^\d{5}([A-Z]{2})(\d{8})/);
    if (barMatch) {
        return { invoiceNo: `${barMatch[1]}-${barMatch[2]}`, date: '', amount: '', sellerId: '' };
    }

    const fallback = text.toUpperCase().match(/([A-Z]{2})(\d{8})/);
    if (fallback) {
        return { invoiceNo: `${fallback[1]}-${fallback[2]}`, date: '', amount: '', sellerId: '' };
    }
    return null;
}

function openLiveQrScanner() {
    return new Promise(async (resolve) => {
        let Html5Qrcode;
        try {
            Html5Qrcode = await ensureHtml5Qr();
        } catch {
            alert('無法載入掃碼元件（請確認網路連線正常）');
            return resolve(null);
        }

        const mask = document.createElement('div');
        mask.style.cssText = 'position:fixed;inset:0;background:#000;z-index:120;display:flex;flex-direction:column;max-width:min(100%, 720px);margin:0 auto;';
        mask.innerHTML = `
      <div style="padding:calc(0.75rem + env(safe-area-inset-top)) 1rem 0.75rem;background:rgba(11,18,33,0.92);color:#fff;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-weight:700;font-size:0.96rem;">單獨框住「左側 QR」或條碼</span>
        <button type="button" id="qrLiveClose" style="background:rgba(255,255,255,0.18);color:#fff;border:1px solid rgba(255,255,255,0.3);border-radius:999px;padding:0.3rem 0.8rem;cursor:pointer;font-weight:600;">關閉</button>
      </div>
      <div id="qrLiveReader" style="flex:1;width:100%;overflow:hidden;"></div>
      <div id="qrLiveHint" style="padding:0.75rem 1rem calc(0.85rem + env(safe-area-inset-bottom));text-align:center;color:#fde047;font-size:0.86rem;background:rgba(11,18,33,0.92);">
        請拉近只框住左側單一 QR Code，掃描成功將自動儲存
      </div>
    `;
        document.body.appendChild(mask);

        const hintEl = mask.querySelector('#qrLiveHint');
        const formats = window.Html5QrcodeSupportedFormats
            ? [
                window.Html5QrcodeSupportedFormats.QR_CODE,
                window.Html5QrcodeSupportedFormats.CODE_39
            ]
            : undefined;
        const qr = new Html5Qrcode('qrLiveReader', formats ? { formatsToSupport: formats } : undefined);
        let closed = false;

        async function closeScanner(result) {
            if (closed) return;
            closed = true;
            try {
                if (qr.isScanning) await qr.stop();
                qr.clear();
            } catch { /* ignore */ }
            mask.remove();
            resolve(result);
        }

        mask.querySelector('#qrLiveClose').addEventListener('click', () => closeScanner(null));

        try {
            await qr.start(
                { facingMode: 'environment' },
                {
                    fps: 12,
                    qrbox: { width: 180, height: 180 },
                    videoConstraints: {
                        facingMode: 'environment',
                        width: { ideal: 1920 },
                        height: { ideal: 1080 }
                    }
                },
                (decodedText) => {
                    const parsed = parseTaiwanEInvoiceQr(decodedText);
                    if (!parsed) return;
                    if (parsed.isRightQr) {
                        hintEl.textContent = '掃到右側 QR 了，請往左移一點只框住左側 QR';
                        return;
                    }
                    closeScanner(parsed);
                },
                () => { }
            );
            if (closed) {
                try {
                    if (qr.isScanning) await qr.stop();
                    qr.clear();
                } catch { /* ignore */ }
            }
        } catch {
            if (!closed) {
                alert('無法開啟鏡頭掃碼，請確認瀏覽器已允許相機權限。');
                closeScanner(null);
            }
        }
    });
}

function injectInvoiceCommercialStyles() {
    if (document.getElementById('invCommercialStyles')) return;
    const style = document.createElement('style');
    style.id = 'invCommercialStyles';
    style.textContent = `
        .inv-commercial-view { background: #f8fafc !important; }
        .inv-top-actions { display: flex; align-items: center; gap: 0.45rem; }
        .inv-top-icon-btn {
            height: 2.2rem; min-width: 2.2rem; padding: 0 0.55rem;
            border-radius: 0.55rem; border: 1px solid rgba(255,255,255,0.22);
            background: rgba(255,255,255,0.12); color: #ffffff;
            display: inline-flex; align-items: center; justify-content: center; gap: 0.35rem;
            font-size: 0.84rem; font-weight: 600; cursor: pointer; font-family: inherit;
        }
        .inv-top-add-desktop { display: none; }
        .inv-top-btn-label { display: none; }

        .inv-container {
            width: 100%; max-width: 960px; margin: 0 auto;
            padding: 0.75rem 1rem calc(5.5rem + env(safe-area-inset-bottom));
            display: flex; flex-direction: column; gap: 0.85rem;
        }
        .inv-period-bar {
            display: flex; align-items: center; justify-content: space-between;
            background: #ffffff; border: 1px solid #e2e8f0; border-radius: 0.85rem;
            padding: 0.45rem 0.65rem;
        }
        .inv-period-nav-inner { display: flex; align-items: center; gap: 0.5rem; }
        .inv-period-arrow {
            width: 2rem; height: 2rem; border-radius: 0.5rem;
            border: 1px solid #e2e8f0; background: #f8fafc; color: #334155;
            display: grid; place-items: center; cursor: pointer;
        }
        .inv-period-arrow:hover { background: #f1f5f9; }
        .inv-period-label { font-size: 1.05rem; font-weight: 700; color: #0f172a; min-width: 7.5rem; text-align: center; }
        .inv-today-btn {
            border: 1px solid #cbd5e1; background: #f8fafc; color: #334155;
            border-radius: 0.5rem; padding: 0.3rem 0.65rem; font-size: 0.8rem; font-weight: 600; cursor: pointer;
        }
        .inv-today-btn:hover { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }

        .inv-kpi-card {
            background: #ffffff; border: 1px solid #e2e8f0; border-radius: 0.9rem;
            padding: 1.05rem 1rem 0.95rem; text-align: center;
            box-shadow: 0 2px 8px rgba(15, 23, 42, 0.03);
        }
        .inv-kpi-card .inv-hero-val { color: #2563eb; }
        .inv-kpi-card .inv-draw-pill { background: #f1f5f9; color: #475569; font-weight: 600; font-size: 0.82rem; }

        .inv-panel {
            background: #ffffff; border: 1px solid #e2e8f0; border-radius: 0.9rem; overflow: hidden;
        }
        .inv-panel .inv-tabs-bar { padding: 0.15rem 1rem 0; border-bottom: 1px solid #e2e8f0; }
        .inv-panel .inv-tabs button.active { color: #2563eb; border-bottom-color: #2563eb; }
        .inv-panel .inv-list-wrap { padding-bottom: 0; }
        .inv-panel .inv-row { padding: 0.85rem 1rem; border-bottom: 1px solid #f1f5f9; }
        .inv-panel .inv-row:last-child { border-bottom: none; }
        .inv-panel .inv-row:hover { background: #f8fafc; }
        .inv-panel .inv-avatar {
            width: 2.65rem; height: 2.65rem; border-radius: 0.7rem;
            background: #eff6ff; border: 1px solid #dbeafe; color: #2563eb;
            display: grid; place-items: center;
        }
        .inv-panel .inv-dot { display: none; }

        .inv-search-inline {
            display: none; background: #ffffff; border: 1px solid #e2e8f0;
            border-radius: 0.75rem; padding: 0.45rem 0.75rem;
        }
        .inv-search-inline.open { display: flex; align-items: center; gap: 0.5rem; color: #64748b; }
        .inv-search-inline input {
            flex: 1; border: none; outline: none; font-size: 0.94rem; background: transparent; color: #0f172a;
        }

        .inv-form-card {
            width: 100%; max-width: 680px; margin: 0.85rem auto 2rem;
            background: #ffffff; border: 1px solid #e2e8f0; border-radius: 0.9rem; overflow: hidden;
        }
        .inv-form-card .inv-action-row { background: #f8fafc; border-bottom: 1px solid #e2e8f0; }
        .inv-form-card .inv-sub-btn {
            display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem;
            background: #ffffff; border: 1px solid #cbd5e1; color: #0f172a;
        }
        .inv-form-card .inv-sub-btn.primary {
            background: #eff6ff; border-color: #bfdbfe; color: #1d4ed8;
        }
        .inv-save-top-btn {
            border: none; background: #2563eb; color: #ffffff;
            border-radius: 0.55rem; padding: 0.42rem 0.95rem;
            font-size: 0.88rem; font-weight: 700; cursor: pointer; font-family: inherit;
        }
        .inv-mobile-bar {
            background: rgba(255, 255, 255, 0.96);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            border-top: 1px solid #e2e8f0;
        }
        .inv-mobile-bar .nav-item { color: #64748b; font-weight: 600; gap: 0.2rem; }
        .inv-mobile-bar .nav-item.primary { color: #2563eb; }

        /* 財政部 CSV 匯入引導彈窗 */
        .inv-csv-modal {
            position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55);
            display: none; align-items: flex-end; justify-content: center; z-index: 130;
        }
        .inv-csv-modal.open { display: flex; }
        .inv-csv-sheet {
            width: 100%; max-width: 460px; background: #ffffff;
            border-radius: 1.1rem 1.1rem 0 0; overflow: hidden;
            box-shadow: 0 18px 40px rgba(15, 23, 42, 0.25);
        }
        .inv-csv-head {
            padding: 0.95rem 1.1rem; border-bottom: 1px solid #e2e8f0;
            display: flex; align-items: center; justify-content: space-between;
        }
        .inv-csv-head h3 { margin: 0; font-size: 1.02rem; font-weight: 700; color: #0f172a; }
        .inv-csv-close {
            border: none; background: #f1f5f9; color: #475569; width: 2rem; height: 2rem;
            border-radius: 999px; display: grid; place-items: center; cursor: pointer;
        }
        .inv-csv-body {
            padding: 1rem 1.1rem calc(1.25rem + env(safe-area-inset-bottom));
            display: flex; flex-direction: column; gap: 0.85rem;
        }
        .inv-csv-step {
            background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 0.75rem;
            padding: 0.8rem 0.9rem; display: flex; flex-direction: column; gap: 0.55rem;
        }
        .inv-csv-step-title { font-size: 0.88rem; font-weight: 700; color: #0f172a; }
        .inv-csv-step-desc { font-size: 0.8rem; color: #64748b; line-height: 1.45; }
        .inv-csv-btn {
            width: 100%; border: 1px solid #cbd5e1; background: #ffffff; color: #0f172a;
            border-radius: 0.6rem; padding: 0.65rem 0.9rem; font-size: 0.9rem; font-weight: 700;
            display: inline-flex; align-items: center; justify-content: center; gap: 0.45rem;
            cursor: pointer; text-decoration: none; box-sizing: border-box; font-family: inherit;
        }
        .inv-csv-btn.primary { background: #2563eb; border-color: #2563eb; color: #ffffff; }
        .inv-csv-btn.primary:hover { background: #1d4ed8; }

        @media (min-width: 768px) {
            .inv-mobile-only { display: none !important; }
            .inv-mobile-bar { display: none !important; }
            .inv-top-icon-btn {
                border-color: #e2e8f0; background: #f8fafc; color: #334155; padding: 0 0.8rem;
            }
            .inv-top-icon-btn:hover { background: #f1f5f9; color: #0f172a; }
            .inv-top-add-desktop {
                display: inline-flex; background: #2563eb; border-color: #2563eb; color: #ffffff;
            }
            .inv-top-add-desktop:hover { background: #1d4ed8; color: #ffffff; }
            .inv-top-btn-label { display: inline; }
            .inv-container { padding: 1.5rem 2rem 2.5rem; gap: 1rem; }
            .inv-csv-modal { align-items: center; padding: 1rem; }
            .inv-csv-sheet { border-radius: 1rem; }
            .inv-csv-body { padding-bottom: 1.25rem; }
        }
    `;
    document.head.appendChild(style);
}

export async function mount(container, { openModuleSwitcher, goHome }) {
    injectInvoiceCommercialStyles();

    const safeGoHome = () => {
        if (typeof goHome === 'function') goHome();
        else location.hash = '#home';
    };

    container.innerHTML = `
    <section id="invListView" class="view active inv-commercial-view">
      <header class="aira-topbar">
        <div style="display:flex;align-items:center;gap:0.6rem;">
          <button type="button" class="aira-back-btn inv-mobile-only" id="invBackHome" title="返回總覽">
            ${iconSvg('chevronLeft', 18)}
            <span>總覽</span>
          </button>
          <div class="aira-topbar-title" id="invTopbarTitle">${escapeHtml(getModuleName('invoice-log', '發票'))}</div>
        </div>
        <div class="inv-top-actions">
          <button type="button" class="inv-top-icon-btn" id="invTopImport" title="匯入財政部 CSV">
            ${iconSvg('download', 17)}
            <span class="inv-top-btn-label">匯入 CSV</span>
          </button>
          <button type="button" class="inv-top-icon-btn" id="invTopScan" title="掃碼">
            ${iconSvg('scan', 17)}
            <span class="inv-top-btn-label">掃碼</span>
          </button>
          <button type="button" class="inv-top-icon-btn" id="invSearchBtn" title="搜尋">
            ${iconSvg('search', 17)}
            <span class="inv-top-btn-label">搜尋</span>
          </button>
          <button type="button" class="inv-top-icon-btn inv-top-add-desktop" id="invTopAdd" title="新增">
            ${iconSvg('plus', 17)}
            <span class="inv-top-btn-label">新增</span>
          </button>
        </div>
      </header>

      <div class="inv-container">
        <div id="invSearchBar" class="inv-search-inline">
          ${iconSvg('search', 17)}
          <input type="search" id="invSearchInput" placeholder="搜尋發票號碼、店家、統編或備註..." />
        </div>

        <div class="inv-period-bar">
          <div class="inv-period-nav-inner">
            <button type="button" class="inv-period-arrow" id="invPrevPeriod" title="上一期">${iconSvg('chevronLeft', 18)}</button>
            <div class="inv-period-label" id="invPeriodTitle"></div>
            <button type="button" class="inv-period-arrow" id="invNextPeriod" title="下一期">${iconSvg('chevronRight', 18)}</button>
          </div>
          <button type="button" class="inv-today-btn" id="invTodayPeriod">本期</button>
        </div>

        <div class="inv-kpi-card">
          <div class="inv-hero-grid">
            <div>
              <div class="inv-hero-label">總發票</div>
              <div class="inv-hero-val"><span id="invTotalCount">0</span><small>張</small></div>
            </div>
            <div>
              <div class="inv-hero-label">總金額</div>
              <div class="inv-hero-val"><span id="invTotalAmount">$0</span><small>元</small></div>
            </div>
          </div>
          <div class="inv-draw-pill" id="invDrawDate">開獎日 -</div>
        </div>

        <div class="inv-panel">
          <div class="inv-tabs-bar">
            <div class="inv-tabs">
              <button type="button" data-filter="all" class="active">全部</button>
              <button type="button" data-filter="電子發票">電子發票</button>
              <button type="button" data-filter="傳統發票">紙本發票</button>
            </div>
            <span class="inv-storage-mini" id="invStorageInfo"></span>
          </div>
          <main id="invList" class="inv-list-wrap"></main>
        </div>
      </div>

      <nav class="bottom-bar inv-mobile-bar">
        <button type="button" class="nav-item" id="invNavMenu">${iconSvg('grid', 20)}<span>模組</span></button>
        <button type="button" class="nav-item" id="invNavList">${iconSvg('receipt', 20)}<span>本期</span></button>
        <button type="button" class="nav-item primary" id="invNavAdd">${iconSvg('plus', 22)}<span>新增</span></button>
        <button type="button" class="nav-item" id="invNavScan">${iconSvg('scan', 20)}<span>掃碼</span></button>
        <button type="button" class="nav-item" id="invNavSearch">${iconSvg('search', 20)}<span>搜尋</span></button>
      </nav>
    </section>

    <div id="invCsvModal" class="inv-csv-modal">
      <div class="inv-csv-sheet">
        <div class="inv-csv-head">
          <h3>財政部電子發票 CSV 快捷匯入</h3>
          <button type="button" class="inv-csv-close" id="invCsvClose" title="關閉">${iconSvg('x', 18)}</button>
        </div>
        <div class="inv-csv-body">
          <div class="inv-csv-step">
            <div class="inv-csv-step-title">步驟 1：從財政部平台匯出載具 CSV</div>
            <div class="inv-csv-step-desc">登入後進入「載具消費發票查詢」選好日期並匯出 CSV（iPhone Safari 下載後會存在「檔案 → 下載項目」）。</div>
            <a class="inv-csv-btn" href="${MOF_PORTAL_URL}" target="_blank" rel="noopener noreferrer">
              <span>前往財政部電子發票平台</span>
              ${iconSvg('arrowUpRight', 16)}
            </a>
          </div>
          <div class="inv-csv-step">
            <div class="inv-csv-step-title">步驟 2：選取 CSV 直接匯入本機</div>
            <div class="inv-csv-step-desc">自動支援 Big5 / UTF-8 編碼與 M| / 逗號格式，重複發票與作廢發票會自動略過。</div>
            <button type="button" class="inv-csv-btn primary" id="invCsvPickBtn">
              ${iconSvg('download', 17)}
              <span>選擇 CSV 檔案並匯入</span>
            </button>
            <input type="file" id="invCsvFileInput" accept=".csv,.txt,text/csv,text/plain" style="display:none;" />
          </div>
        </div>
      </div>
    </div>

    <section id="invFormView" class="view inv-commercial-view">
      <header class="aira-topbar">
        <button type="button" class="aira-back-btn" id="invCancel">
          ${iconSvg('x', 17)}
          <span>關閉</span>
        </button>
        <div class="aira-topbar-title">發票號碼登錄</div>
        <button type="button" class="inv-save-top-btn" id="invSave">儲存</button>
      </header>

      <div style="padding:0 0.75rem;">
        <div class="inv-form-card">
          <div class="inv-action-row">
            <button type="button" id="invScanQrBtn" class="inv-sub-btn primary">
              ${iconSvg('scan', 16)}
              <span>掃描並直接儲存</span>
            </button>
            <button type="button" id="invSnapPhotoBtn" class="inv-sub-btn">
              ${iconSvg('camera', 16)}
              <span>拍發票存底</span>
            </button>
          </div>

          <div class="focus-row">
            <span style="color:#2563eb;display:grid;place-items:center;">${iconSvg('receipt', 22)}</span>
            <input type="text" id="invNumber" class="focus-input inv-input-upper" maxlength="11" placeholder="輸入發票號碼 (例 AB12345678)" />
          </div>

          <div class="form-row">
            <label for="invType">發票種類</label>
            <select id="invType">
              <option value="電子發票">電子發票</option>
              <option value="傳統發票">傳統發票</option>
            </select>
          </div>

          <div class="form-row">
            <label for="invDate">開立日期</label>
            <input type="date" id="invDate" />
          </div>

          <div class="form-row">
            <label for="invAmount">金額（選填）</label>
            <input type="number" id="invAmount" inputmode="numeric" placeholder="例如：250" />
          </div>

          <div class="form-row">
            <label for="invStore">店家 / 備忘</label>
            <input type="text" id="invStore" placeholder="例如：7-ELEVEN 汐止店" />
          </div>

          <div class="memo-box">
            <textarea id="invMemo" placeholder="備註：品項、用途或報帳說明..."></textarea>
          </div>

          <div class="photo-section">
            <div class="photo-section-label">發票照片預覽（選填）</div>
            <img id="invPhotoPreview" class="photo-preview" alt="發票預覽" />
          </div>

          <div class="form-actions" id="invDeleteWrap" style="display:none;">
            <button type="button" class="danger-btn" id="invDelete">刪除此筆發票</button>
          </div>
        </div>
      </div>
    </section>
  `;

    const $ = (id) => container.querySelector(`#${id}`);
    const now = new Date();
    let viewYear = now.getFullYear();
    let viewPeriodIdx = Math.floor(now.getMonth() / 2);
    let typeFilter = 'all';
    let editingId = null;
    let currentSellerId = '';
    let currentPhoto = '';
    let searchQuery = '';
    let highlightId = null;
    let highlightType = '';

    function clearHighlight() {
        highlightId = null;
        highlightType = '';
    }

    async function findDuplicateInvoice(invoiceNo, excludeId = null) {
        const target = normalizeInvoiceNo(invoiceNo);
        if (!target) return null;
        const all = await getRecordsByModule(MODULE_ID);
        return all.find((r) => normalizeInvoiceNo(r.invoiceNo) === target && r.id !== excludeId) || null;
    }

    function jumpToDatePeriod(dateStr) {
        const parts = String(dateStr || '').slice(0, 10).split('-').map(Number);
        if (parts.length >= 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
            viewYear = parts[0];
            viewPeriodIdx = Math.floor((parts[1] - 1) / 2);
        }
    }

    function setFilterTab(filterVal) {
        typeFilter = filterVal;
        container.querySelectorAll('.inv-tabs button').forEach((b) => {
            b.classList.toggle('active', b.dataset.filter === filterVal);
        });
    }

    async function updateStorageUI() {
        const st = await getStorageStatus();
        $('invStorageInfo').textContent = st.supported ? `${st.usageMB} MB` : '';
    }

    async function refresh() {
        await updateStorageUI();
        const period = getPeriodInfo(viewYear, viewPeriodIdx);
        $('invPeriodTitle').textContent = period.title;
        $('invDrawDate').textContent = `開獎日 ${period.drawDate}`;

        const all = await getRecordsByModule(MODULE_ID);
        all.sort((a, b) => new Date(b.date || b.updatedAt || 0) - new Date(a.date || a.updatedAt || 0));

        let list = all;
        if (searchQuery.trim()) {
            const q = searchQuery.trim().toLowerCase();
            list = all.filter((r) =>
                (r.invoiceNo || '').toLowerCase().includes(q) ||
                (r.store || '').toLowerCase().includes(q) ||
                (r.sellerId || '').toLowerCase().includes(q) ||
                (r.memo || '').toLowerCase().includes(q)
            );
        } else {
            list = all.filter((r) => {
                const d = (r.date || '').slice(0, 10).split('-').map(Number);
                if (d.length < 2) return false;
                return d[0] === viewYear && d[1] >= period.startMonth && d[1] <= period.endMonth;
            });
        }

        const totalAmt = list.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
        $('invTotalCount').textContent = list.length.toLocaleString();
        $('invTotalAmount').textContent = `$${totalAmt.toLocaleString()}`;

        if (typeFilter !== 'all') {
            list = list.filter((r) => (r.invType || '電子發票') === typeFilter);
        }

        const listEl = $('invList');
        if (list.length === 0) {
            listEl.innerHTML = searchQuery.trim()
                ? `<div class="empty-state">找不到符合條件的發票紀錄</div>`
                : `<div class="empty-state">${period.title} 目前沒有發票紀錄<br>點擊「匯入 CSV」、「新增」或「掃碼」開始登錄</div>`;
            return;
        }

        listEl.innerHTML = '';
        let highlightedRow = null;

        list.forEach((item) => {
            const row = document.createElement('div');
            row.className = 'inv-row';
            if (item.id === highlightId) {
                row.classList.add(highlightType === 'duplicate' ? 'is-duplicate' : 'is-just-saved');
                highlightedRow = row;
            }
            const formattedNo = normalizeInvoiceNo(item.invoiceNo || '') || '未填號碼';
            const storeTitle = item.store || (item.sellerId ? `統編：${item.sellerId}` : (item.invType || '未填店家'));
            const dateSlash = (item.date || '').slice(0, 10).replace(/-/g, '/');
            const amtNum = Number(item.amount);
            const amtText = amtNum ? amtNum.toLocaleString() : '-';
            const isPaper = item.invType === '傳統發票';

            row.innerHTML = `
        <div class="inv-avatar-wrap">
          ${item.photo
                    ? `<img class="inv-avatar" src="${item.photo}" alt="發票" style="object-fit:cover;" />`
                    : `<div class="inv-avatar">${iconSvg(isPaper ? 'receipt' : 'store', 19)}</div>`}
        </div>
        <div class="inv-row-body">
          <div class="inv-row-store">${escapeHtml(storeTitle)}</div>
          <div class="inv-row-date">${escapeHtml(dateSlash)}</div>
          <div class="inv-row-no">
            ${escapeHtml(formattedNo)}${isPaper ? '<span class="inv-paper-tag">紙本</span>' : ''}
          </div>
        </div>
        <div class="inv-row-amt">${escapeHtml(amtText)}</div>
      `;
            row.addEventListener('click', () => openForm(item));
            listEl.appendChild(row);
        });

        if (highlightedRow) {
            highlightedRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }

    function openForm(rec = null) {
        editingId = rec ? rec.id : null;
        currentSellerId = rec ? (rec.sellerId || '') : '';
        $('invNumber').value = rec ? normalizeInvoiceNo(rec.invoiceNo || '') : '';
        $('invType').value = rec ? (rec.invType || '電子發票') : '電子發票';
        $('invDate').value = rec && rec.date ? rec.date.slice(0, 10) : toDateStr(new Date());
        $('invAmount').value = rec && rec.amount ? rec.amount : '';
        $('invStore').value = rec ? (rec.store || '') : '';
        $('invMemo').value = rec ? (rec.memo || '') : '';
        currentPhoto = rec ? (rec.photo || '') : '';
        $('invPhotoPreview').src = currentPhoto;
        $('invPhotoPreview').style.display = currentPhoto ? 'block' : 'none';
        $('invDeleteWrap').style.display = rec ? 'flex' : 'none';

        $('invListView').classList.remove('active');
        $('invFormView').classList.add('active');
        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    function closeForm() {
        $('invFormView').classList.remove('active');
        $('invListView').classList.add('active');
    }

    async function handleCsvImportFile(file) {
        if (!file) return;
        try {
            const text = await decodeCsvFile(file);
            const { rows, skippedVoid } = parseMofCsvText(text);
            if (!rows.length) {
                alert('檔案中找不到有效的發票號碼，請確認選擇的是財政部電子發票匯出的 CSV 檔。');
                return;
            }

            const existing = await getRecordsByModule(MODULE_ID);
            const existingMap = new Map(existing.map((r) => [normalizeInvoiceNo(r.invoiceNo || ''), r]));
            const sellerMap = getSellerMap();

            let added = 0;
            let updated = 0;
            let skippedDup = 0;
            let latestDate = '';
            const baseTs = Date.now();

            for (let i = 0; i < rows.length; i++) {
                const row = rows[i];
                const dateVal = row.date || toDateStr(new Date());
                if (dateVal > latestDate) latestDate = dateVal;

                const storeVal = row.store || (row.sellerId ? (sellerMap[row.sellerId] || `統編：${row.sellerId}`) : '');
                if (row.sellerId && row.store) saveSellerName(row.sellerId, row.store);

                const oldRec = existingMap.get(row.invoiceNo);
                if (oldRec) {
                    const needFixStore = (!oldRec.store || oldRec.store.startsWith('統編：')) && storeVal;
                    const needFixDate = row.date && oldRec.date !== row.date;
                    const needFixAmt = !oldRec.amount && row.amount;
                    if (needFixStore || needFixDate || needFixAmt) {
                        await saveRecord(MODULE_ID, {
                            ...oldRec,
                            date: row.date || oldRec.date,
                            store: needFixStore ? storeVal : oldRec.store,
                            amount: needFixAmt ? row.amount : oldRec.amount,
                            sellerId: oldRec.sellerId || row.sellerId,
                            updatedAt: new Date().toISOString()
                        });
                        updated++;
                    } else {
                        skippedDup++;
                    }
                    continue;
                }

                const newRec = {
                    id: `inv_${baseTs}_${i}`,
                    invoiceNo: row.invoiceNo,
                    invType: '電子發票',
                    date: dateVal,
                    amount: row.amount,
                    store: storeVal,
                    sellerId: row.sellerId,
                    memo: row.memo,
                    photo: '',
                    timestamp: `${dateVal}T00:00`,
                    updatedAt: new Date().toISOString()
                };
                existingMap.set(row.invoiceNo, newRec);
                await saveRecord(MODULE_ID, newRec);
                added++;
            }

            $('invCsvModal').classList.remove('open');
            if (latestDate) jumpToDatePeriod(latestDate);
            setFilterTab('all');
            await refresh();

            const summary = [
                `匯入完成！`,
                `・成功新增：${added} 筆`,
                `・自動校正：${updated} 筆`,
                `・略過重複：${skippedDup} 筆`
            ];
            if (skippedVoid > 0) summary.push(`・略過作廢：${skippedVoid} 筆`);
            alert(summary.join('\n'));
        } catch (err) {
            alert('匯入失敗：' + (err?.message || err));
        }
    }

    async function quickScanAndSave() {
        const res = await openLiveQrScanner();
        if (!res) return;

        const formattedNo = normalizeInvoiceNo(res.invoiceNo);
        const dup = await findDuplicateInvoice(formattedNo);
        if (dup) {
            alert(`發票 ${formattedNo} 已儲存過，不會重複存檔。`);
            highlightId = dup.id;
            highlightType = 'duplicate';
            jumpToDatePeriod(dup.date);
            if (typeFilter === '傳統發票') setFilterTab('all');
            closeForm();
            await refresh();
            return;
        }

        const dateVal = res.date || toDateStr(new Date());
        const sellerId = res.sellerId || '';
        const sellerMap = getSellerMap();
        const storeVal = sellerId ? (sellerMap[sellerId] || `統編：${sellerId}`) : '';
        const newId = `inv_${Date.now()}`;

        try {
            await saveRecord(MODULE_ID, {
                id: newId,
                invoiceNo: formattedNo,
                invType: '電子發票',
                date: dateVal,
                amount: res.amount || '',
                store: storeVal,
                sellerId,
                memo: '',
                photo: '',
                timestamp: toDateTimeLocal(new Date()),
                updatedAt: new Date().toISOString()
            });
            highlightId = newId;
            highlightType = 'saved';
            jumpToDatePeriod(dateVal);
            if (typeFilter === '傳統發票') setFilterTab('all');
            closeForm();
            await refresh();
        } catch (err) {
            alert('自動儲存失敗：' + (err?.message || err));
        }
    }

    $('invNumber').addEventListener('input', (e) => {
        const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
        e.target.value = clean.length > 2 ? `${clean.slice(0, 2)}-${clean.slice(2)}` : clean;
    });

    $('invTopImport').addEventListener('click', () => $('invCsvModal').classList.add('open'));
    $('invCsvClose').addEventListener('click', () => $('invCsvModal').classList.remove('open'));
    $('invCsvModal').addEventListener('click', (e) => {
        if (e.target.id === 'invCsvModal') $('invCsvModal').classList.remove('open');
    });
    $('invCsvPickBtn').addEventListener('click', () => $('invCsvFileInput').click());
    $('invCsvFileInput').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        await handleCsvImportFile(file);
        e.target.value = '';
    });

    $('invScanQrBtn').addEventListener('click', quickScanAndSave);
    $('invTopScan').addEventListener('click', quickScanAndSave);
    $('invNavScan').addEventListener('click', quickScanAndSave);

    $('invSnapPhotoBtn').addEventListener('click', async () => {
        const camRes = await openCamera({ boxEnabled: true });
        if (camRes && camRes.dataUrl) {
            currentPhoto = camRes.dataUrl;
            $('invPhotoPreview').src = currentPhoto;
            $('invPhotoPreview').style.display = 'block';
        }
    });

    $('invSave').addEventListener('click', async () => {
        const formattedNo = normalizeInvoiceNo($('invNumber').value);
        if (!formattedNo) {
            alert('請先輸入發票號碼（例如 AB-12345678）');
            $('invNumber').focus();
            return;
        }
        if (!isValidInvoiceNo(formattedNo)) {
            const ok = confirm(`「${formattedNo}」不是標準 2碼英文 + 8碼數字格式，仍要儲存嗎？`);
            if (!ok) return;
        }

        const dup = await findDuplicateInvoice(formattedNo, editingId);
        if (dup) {
            alert(`發票 ${formattedNo} 已儲存過，不會重複存檔。`);
            highlightId = dup.id;
            highlightType = 'duplicate';
            jumpToDatePeriod(dup.date);
            closeForm();
            await refresh();
            return;
        }

        const storeVal = $('invStore').value.trim();
        saveSellerName(currentSellerId, storeVal);

        const dateVal = $('invDate').value || toDateStr(new Date());
        const savedId = editingId || `inv_${Date.now()}`;
        try {
            await saveRecord(MODULE_ID, {
                id: savedId,
                invoiceNo: formattedNo,
                invType: $('invType').value,
                date: dateVal,
                amount: $('invAmount').value.trim(),
                store: storeVal,
                sellerId: currentSellerId,
                memo: $('invMemo').value.trim(),
                photo: currentPhoto,
                timestamp: toDateTimeLocal(new Date()),
                updatedAt: new Date().toISOString()
            });
            highlightId = savedId;
            highlightType = 'saved';
            jumpToDatePeriod(dateVal);
            closeForm();
            await refresh();
        } catch (err) {
            alert('儲存失敗：' + (err?.message || err));
        }
    });

    $('invDelete').addEventListener('click', async () => {
        if (editingId && confirm('確定要刪除此筆發票紀錄？')) {
            await deleteRecord(editingId);
            if (highlightId === editingId) clearHighlight();
            closeForm();
            await refresh();
        }
    });

    $('invPrevPeriod').addEventListener('click', () => {
        clearHighlight();
        viewPeriodIdx--;
        if (viewPeriodIdx < 0) { viewPeriodIdx = 5; viewYear--; }
        refresh();
    });
    $('invNextPeriod').addEventListener('click', () => {
        clearHighlight();
        viewPeriodIdx++;
        if (viewPeriodIdx > 5) { viewPeriodIdx = 0; viewYear++; }
        refresh();
    });

    container.querySelectorAll('.inv-tabs button').forEach((btn) => {
        btn.addEventListener('click', () => {
            clearHighlight();
            setFilterTab(btn.dataset.filter);
            refresh();
        });
    });

    const resetToCurrentPeriod = () => {
        clearHighlight();
        const today = new Date();
        viewYear = today.getFullYear();
        viewPeriodIdx = Math.floor(today.getMonth() / 2);
        $('invSearchBar').classList.remove('open');
        searchQuery = '';
        $('invSearchInput').value = '';
        refresh();
    };

    $('invBackHome').addEventListener('click', safeGoHome);
    $('invNavMenu').addEventListener('click', openModuleSwitcher);
    $('invNavList').addEventListener('click', resetToCurrentPeriod);
    $('invTodayPeriod').addEventListener('click', resetToCurrentPeriod);
    $('invNavAdd').addEventListener('click', () => openForm(null));
    $('invTopAdd').addEventListener('click', () => openForm(null));
    $('invCancel').addEventListener('click', closeForm);

    const toggleSearch = () => {
        $('invSearchBar').classList.toggle('open');
        if ($('invSearchBar').classList.contains('open')) $('invSearchInput').focus();
    };
    $('invSearchBtn').addEventListener('click', toggleSearch);
    $('invNavSearch').addEventListener('click', toggleSearch);
    $('invSearchInput').addEventListener('input', (e) => {
        clearHighlight();
        searchQuery = e.target.value;
        refresh();
    });

    const onSettingsChanged = () => {
        const titleEl = $('invTopbarTitle');
        if (titleEl) titleEl.textContent = getModuleName('invoice-log', '發票');
    };
    window.addEventListener('app:settings-changed', onSettingsChanged);

    await refresh();
    mountCloudSync(container, { onSynced: refresh });

    return () => {
        window.removeEventListener('app:settings-changed', onSettingsChanged);
    };
}