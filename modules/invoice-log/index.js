// modules/invoice-log/index.js - 商業級發票管理模組（護眼企業綠＋QR Code 品項明細解析）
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

// 安全解碼品名（支援 0=Big5、1=UTF-8、2=Base64）
function decodeItemName(rawName, encoding) {
    const text = String(rawName || '').trim();
    if (!text) return '';

    const isLatin1Bytes = [...text].every((c) => c.charCodeAt(0) <= 0xff);
    const hasHighByte = [...text].some((c) => c.charCodeAt(0) >= 0x80);

    // 編碼 2：Base64（先試 UTF-8，失敗再試 Big5）
    if (encoding === '2') {
        try {
            const bin = atob(text);
            const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
            try {
                return new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim();
            } catch {
                return new TextDecoder('big5').decode(bytes).trim();
            }
        } catch {
            return text;
        }
    }

    // 編碼 0：Big5（掃碼元件常將 Big5 原始位元組讀成 Latin-1 亂碼，轉回 byte 後用 Big5 解碼）
    if (encoding === '0' && isLatin1Bytes && hasHighByte) {
        try {
            const bytes = Uint8Array.from(text, (c) => c.charCodeAt(0));
            return new TextDecoder('big5').decode(bytes).trim();
        } catch {
            return text;
        }
    }

    // 編碼 1：UTF-8（若被誤讀成 Latin-1，也自動嘗試還原）
    if (encoding === '1' && isLatin1Bytes && hasHighByte) {
        try {
            const bytes = Uint8Array.from(text, (c) => c.charCodeAt(0));
            return new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim();
        } catch {
            try {
                const bytes = Uint8Array.from(text, (c) => c.charCodeAt(0));
                return new TextDecoder('big5').decode(bytes).trim();
            } catch {
                return text;
            }
        }
    }

    return text;
}

// 升級版：解析台灣電子發票左側 QR Code（含前 77 碼基本資訊＋第 78 碼後品項明細）
function parseTaiwanEInvoiceQr(raw) {
    const text = String(raw || '').trim();
    if (!text) return null;
    if (text.startsWith('**')) return { isRightQr: true };

    const qrMatch = text.match(/^([A-Z]{2})(\d{8})(\d{3})(\d{2})(\d{2})([0-9A-Za-z]{4})([0-9A-Fa-f]{8})([0-9A-Fa-f]{8})([0-9A-Za-z]{8})(\d{8})/);
    if (qrMatch) {
        const year = Number(qrMatch[3]) + 1911;
        const totalAmount = parseInt(qrMatch[8], 16);
        const items = [];
        let totalItemCount = 0;

        // 解析第 78 碼之後的消費明細（格式：:********** : 左側筆數 : 總筆數 : 編碼 : 品名 : 數量 : 單價 ...）
        if (text.length > 77) {
            let rest = text.slice(77);
            if (rest.startsWith(':')) rest = rest.slice(1);
            const parts = rest.split(':');
            // parts[0] 自行使用區, parts[1] 本次筆數, parts[2] 總筆數, parts[3] 編碼 (0=Big5, 1=UTF8, 2=Base64)
            if (parts.length >= 7) {
                totalItemCount = Number(parts[2]) || 0;
                const encoding = String(parts[3] || '1').trim();
                for (let i = 4; i + 2 < parts.length; i += 3) {
                    const name = decodeItemName(parts[i], encoding);
                    const qty = Number(parts[i + 1]);
                    const price = Number(parts[i + 2]);
                    if (name) {
                        items.push({
                            name,
                            qty: Number.isFinite(qty) && qty > 0 ? qty : 1,
                            price: Number.isFinite(price) ? price : 0
                        });
                    }
                }
            }
        }

        return {
            invoiceNo: `${qrMatch[1]}-${qrMatch[2]}`,
            date: Number.isNaN(year) ? '' : `${year}-${qrMatch[4]}-${qrMatch[5]}`,
            amount: Number.isNaN(totalAmount) ? '' : String(totalAmount),
            sellerId: qrMatch[10],
            items,
            totalItemCount: totalItemCount || items.length
        };
    }

    const barMatch = text.toUpperCase().match(/^\d{5}([A-Z]{2})(\d{8})/);
    if (barMatch) {
        return { invoiceNo: `${barMatch[1]}-${barMatch[2]}`, date: '', amount: '', sellerId: '', items: [], totalItemCount: 0 };
    }

    const fallback = text.toUpperCase().match(/([A-Z]{2})(\d{8})/);
    if (fallback) {
        return { invoiceNo: `${fallback[1]}-${fallback[2]}`, date: '', amount: '', sellerId: '', items: [], totalItemCount: 0 };
    }
    return null;
}

function formatItemsPreview(items) {
    if (!Array.isArray(items) || items.length === 0) return '';
    const head = items.slice(0, 2).map((it) => `${it.name}×${it.qty}`).join('、');
    return items.length > 2 ? `${head} 等 ${items.length} 項` : head;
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
      <div style="padding:calc(0.75rem + env(safe-area-inset-top)) 1rem 0.75rem;background:rgba(27,36,48,0.94);color:#fff;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-weight:700;font-size:0.96rem;">單獨框住「左側 QR」或條碼</span>
        <button type="button" id="qrLiveClose" style="background:rgba(255,255,255,0.18);color:#fff;border:1px solid rgba(255,255,255,0.3);border-radius:999px;padding:0.3rem 0.8rem;cursor:pointer;font-weight:600;">關閉</button>
      </div>
      <div id="qrLiveReader" style="flex:1;width:100%;overflow:hidden;"></div>
      <div id="qrLiveHint" style="padding:0.75rem 1rem calc(0.85rem + env(safe-area-inset-bottom));text-align:center;color:#fde047;font-size:0.86rem;background:rgba(27,36,48,0.94);">
        請拉近只框住左側單一 QR Code，掃描成功將自動解析品項並儲存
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
                    qrbox: (viewfinderWidth, viewfinderHeight) => {
                        const side = Math.floor(Math.min(viewfinderWidth, viewfinderHeight) * 0.72);
                        const size = Math.max(220, Math.min(side, 320));
                        return { width: size, height: size };
                    },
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
        .inv-commercial-view { background: #f4f7f6 !important; }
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
            background: #ffffff; border: 1px solid #e5ebe8; border-radius: 0.85rem;
            padding: 0.45rem 0.65rem;
        }
        .inv-period-nav-inner { display: flex; align-items: center; gap: 0.5rem; }
        .inv-period-arrow {
            width: 2rem; height: 2rem; border-radius: 0.5rem;
            border: 1px solid #e5ebe8; background: #f4f7f6; color: #334155;
            display: grid; place-items: center; cursor: pointer;
        }
        .inv-period-arrow:hover { background: #e8f3ef; color: #1f5c4e; border-color: #c5e2d8; }
        .inv-period-label { font-size: 1.05rem; font-weight: 700; color: #111827; min-width: 7.5rem; text-align: center; }
        .inv-today-btn {
            border: 1px solid #c5e2d8; background: #e8f3ef; color: #1f5c4e;
            border-radius: 0.5rem; padding: 0.3rem 0.7rem; font-size: 0.82rem; font-weight: 700; cursor: pointer;
        }
        .inv-today-btn:hover { background: #d6ebe3; }

        .inv-kpi-card {
            background: #ffffff; border: 1px solid #e5ebe8; border-radius: 0.95rem;
            padding: 1.1rem 1rem 0.95rem; text-align: center;
            box-shadow: 0 3px 10px rgba(15, 23, 42, 0.03);
        }
        .inv-kpi-card .inv-hero-val { color: #1f5c4e; }
        .inv-kpi-card .inv-draw-pill { background: #e8f3ef; color: #1f5c4e; font-weight: 700; font-size: 0.82rem; }

        .inv-panel {
            background: #ffffff; border: 1px solid #e5ebe8; border-radius: 0.95rem; overflow: hidden;
        }
        .inv-panel .inv-tabs-bar { padding: 0.15rem 1rem 0; border-bottom: 1px solid #e5ebe8; }
        .inv-panel .inv-tabs button.active { color: #1f5c4e; border-bottom-color: #1f5c4e; }
        .inv-panel .inv-list-wrap { padding-bottom: 0; }
        .inv-panel .inv-row { padding: 0.9rem 1rem; border-bottom: 1px solid #f1f5f4; }
        .inv-panel .inv-row:last-child { border-bottom: none; }
        .inv-panel .inv-row:hover { background: #f8fbfa; }
        .inv-panel .inv-avatar {
            width: 2.65rem; height: 2.65rem; border-radius: 0.75rem;
            background: #e8f3ef; border: 1px solid #c5e2d8; color: #1f5c4e;
            display: grid; place-items: center;
        }
        .inv-panel .inv-dot { display: none; }
        .inv-row-items-preview {
            margin-top: 0.25rem;
            font-size: 0.8rem;
            color: #1f5c4e;
            background: #f0f8f5;
            display: inline-block;
            max-width: 100%;
            padding: 0.12rem 0.48rem;
            border-radius: 0.35rem;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .inv-search-inline {
            display: none; background: #ffffff; border: 1px solid #e5ebe8;
            border-radius: 0.75rem; padding: 0.48rem 0.75rem;
        }
        .inv-search-inline.open { display: flex; align-items: center; gap: 0.5rem; color: #64748b; }
        .inv-search-inline input {
            flex: 1; border: none; outline: none; font-size: 0.94rem; background: transparent; color: #111827;
        }

        .inv-form-card {
            width: 100%; max-width: 680px; margin: 0.85rem auto 2rem;
            background: #ffffff; border: 1px solid #e5ebe8; border-radius: 0.95rem; overflow: hidden;
        }
        .inv-form-card .inv-action-row { background: #f4f7f6; border-bottom: 1px solid #e5ebe8; }
        .inv-form-card .inv-sub-btn {
            display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem;
            background: #ffffff; border: 1px solid #cbd5e1; color: #111827;
        }
        .inv-form-card .inv-sub-btn.primary {
            background: #e8f3ef; border-color: #c5e2d8; color: #1f5c4e;
        }
        .inv-save-top-btn {
            border: none; background: #1f5c4e; color: #ffffff;
            border-radius: 0.55rem; padding: 0.42rem 0.95rem;
            font-size: 0.88rem; font-weight: 700; cursor: pointer; font-family: inherit;
        }
        .inv-save-top-btn:hover { background: #17493d; }

        /* 詳情頁消費品項明細區塊 */
        .inv-items-section {
            padding: 0.85rem 0.875rem;
            border-bottom: 1px solid #e5ebe8;
            background: #f9fcfb;
        }
        .inv-items-head {
            display: flex; align-items: center; justify-content: space-between;
            margin-bottom: 0.55rem;
        }
        .inv-items-title { font-size: 0.92rem; font-weight: 700; color: #1f5c4e; }
        .inv-items-badge {
            font-size: 0.76rem; font-weight: 600; color: #475569;
            background: #e8f3ef; padding: 0.12rem 0.5rem; border-radius: 999px;
        }
        .inv-items-list {
            display: flex; flex-direction: column; gap: 0.4rem;
        }
        .inv-item-line {
            display: flex; align-items: center; justify-content: space-between; gap: 0.6rem;
            background: #ffffff; border: 1px solid #e5ebe8; border-radius: 0.55rem;
            padding: 0.5rem 0.65rem; font-size: 0.88rem;
        }
        .inv-item-name { flex: 1; min-width: 0; font-weight: 600; color: #111827; word-break: break-word; }
        .inv-item-meta { color: #64748b; font-size: 0.82rem; white-space: nowrap; }
        .inv-item-sub { font-weight: 700; color: #1f5c4e; min-width: 3.2rem; text-align: right; white-space: nowrap; }
        .inv-items-note { margin-top: 0.45rem; font-size: 0.76rem; color: #64748b; }

        .inv-mobile-bar {
            background: rgba(255, 255, 255, 0.96);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            border-top: 1px solid #e5ebe8;
        }
        .inv-mobile-bar .nav-item { color: #64748b; font-weight: 600; gap: 0.2rem; }
        .inv-mobile-bar .nav-item.primary { color: #1f5c4e; }

        @media (min-width: 768px) {
            .inv-mobile-only { display: none !important; }
            .inv-mobile-bar { display: none !important; }
            .inv-top-icon-btn {
                border-color: #e5ebe8; background: #f4f7f6; color: #334155; padding: 0 0.85rem;
            }
            .inv-top-icon-btn:hover { background: #e8f3ef; color: #1f5c4e; border-color: #c5e2d8; }
            .inv-top-add-desktop {
                display: inline-flex; background: #1f5c4e; border-color: #1f5c4e; color: #ffffff;
            }
            .inv-top-add-desktop:hover { background: #17493d; border-color: #17493d; color: #ffffff; }
            .inv-top-btn-label { display: inline; }
            .inv-container { padding: 1.5rem 2rem 2.5rem; gap: 1rem; }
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
          <input type="search" id="invSearchInput" placeholder="搜尋發票號碼、店家、品項或備註..." />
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
              <span>掃描並自動解析明細</span>
            </button>
            <button type="button" id="invSnapPhotoBtn" class="inv-sub-btn">
              ${iconSvg('camera', 16)}
              <span>拍發票存底</span>
            </button>
          </div>

          <div class="focus-row">
            <span style="color:#1f5c4e;display:grid;place-items:center;">${iconSvg('receipt', 22)}</span>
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

          <!-- 消費品項明細顯示區（有掃描到明細時自動顯示） -->
          <div id="invItemsSection" class="inv-items-section" style="display:none;">
            <div class="inv-items-head">
              <span class="inv-items-title">消費品項明細</span>
              <span class="inv-items-badge" id="invItemsCountBadge">0 項</span>
            </div>
            <div id="invItemsList" class="inv-items-list"></div>
            <div id="invItemsNote" class="inv-items-note" style="display:none;"></div>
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
    let currentItems = [];
    let currentTotalItemCount = 0;
    let searchQuery = '';
    let highlightId = null;
    let highlightType = '';

    function clearHighlight() {
        highlightId = null;
        highlightType = '';
    }

    function renderFormItems(items = [], totalCount = 0) {
        const sec = $('invItemsSection');
        const listEl = $('invItemsList');
        const badgeEl = $('invItemsCountBadge');
        const noteEl = $('invItemsNote');

        if (!Array.isArray(items) || items.length === 0) {
            sec.style.display = 'none';
            listEl.innerHTML = '';
            noteEl.style.display = 'none';
            return;
        }

        sec.style.display = 'block';
        badgeEl.textContent = `${items.length} 項`;
        listEl.innerHTML = items.map((it) => {
            const qty = Number(it.qty) || 1;
            const price = Number(it.price) || 0;
            const sub = Math.round(qty * price);
            return `
              <div class="inv-item-line">
                <span class="inv-item-name">${escapeHtml(it.name)}</span>
                <span class="inv-item-meta">${qty} × $${price.toLocaleString()}</span>
                <span class="inv-item-sub">$${sub.toLocaleString()}</span>
              </div>
            `;
        }).join('');

        if (totalCount > items.length) {
            noteEl.style.display = 'block';
            noteEl.textContent = `此發票共有 ${totalCount} 項，左側 QR Code 僅收錄前 ${items.length} 項。`;
        } else {
            noteEl.style.display = 'none';
        }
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
            list = all.filter((r) => {
                const itemsText = Array.isArray(r.items)
                    ? r.items.map((it) => it.name || '').join(' ').toLowerCase()
                    : '';
                return (
                    (r.invoiceNo || '').toLowerCase().includes(q) ||
                    (r.store || '').toLowerCase().includes(q) ||
                    (r.sellerId || '').toLowerCase().includes(q) ||
                    (r.memo || '').toLowerCase().includes(q) ||
                    itemsText.includes(q)
                );
            });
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
                : `<div class="empty-state">${period.title} 目前沒有發票紀錄<br>點擊「掃碼」或「新增」開始登錄</div>`;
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
            const itemsPreview = formatItemsPreview(item.items);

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
          ${itemsPreview ? `<div class="inv-row-items-preview">${escapeHtml(itemsPreview)}</div>` : ''}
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
        currentItems = rec && Array.isArray(rec.items) ? rec.items : [];
        currentTotalItemCount = rec ? (Number(rec.totalItemCount) || currentItems.length) : 0;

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

        renderFormItems(currentItems, currentTotalItemCount);

        $('invListView').classList.remove('active');
        $('invFormView').classList.add('active');
        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    function closeForm() {
        $('invFormView').classList.remove('active');
        $('invListView').classList.add('active');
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
                items: res.items || [],
                totalItemCount: res.totalItemCount || 0,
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
                items: currentItems,
                totalItemCount: currentTotalItemCount,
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

    return () => {
        window.removeEventListener('app:settings-changed', onSettingsChanged);
    };
}