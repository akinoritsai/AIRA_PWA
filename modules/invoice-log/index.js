import { openCamera } from '../../core/camera.js';
import { getModuleName } from '../../core/settings.js';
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
      <div style="padding:0.75rem 1rem;background:rgba(0,0,0,0.85);color:#fff;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-weight:700;font-size:1rem;">單獨框住「左側 QR」或條碼</span>
        <button type="button" id="qrLiveClose" style="background:rgba(255,255,255,0.2);color:#fff;border:1px solid rgba(255,255,255,0.4);border-radius:999px;padding:0.3rem 0.75rem;cursor:pointer;">關閉</button>
      </div>
      <div id="qrLiveReader" style="flex:1;width:100%;overflow:hidden;"></div>
      <div id="qrLiveHint" style="padding:0.75rem;text-align:center;color:#fde047;font-size:0.875rem;background:rgba(0,0,0,0.85);">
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
                        hintEl.textContent = '⚠️ 掃到右側 QR 了，請往左移一點只框住左側 QR';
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

export async function mount(container, { openModuleSwitcher }) {
    container.innerHTML = `
    <section id="invListView" class="view active inv-theme">
      <header class="inv-topbar">
        <button class="inv-circle-btn" id="invMenu" title="切換功能模組">☰</button>
        <div class="inv-topbar-title" id="invTopbarTitle">${escapeHtml(getModuleName('invoice-log', '發票'))}</div>
        <div class="inv-pill-group">
          <button type="button" id="invTopScan" title="掃描發票">📷</button>
          <button type="button" id="invSearchBtn" title="搜尋發票">🔍</button>
        </div>
      </header>

      <div id="invSearchBar" class="search-bar">
        <input type="search" id="invSearchInput" placeholder="搜尋發票號碼、店家、統編或備註..." />
      </div>

      <div class="inv-period-nav">
        <button type="button" id="invPrevPeriod" title="上一期">‹</button>
        <div class="inv-period-title" id="invPeriodTitle"></div>
        <button type="button" id="invNextPeriod" title="下一期">›</button>
      </div>

      <div class="inv-hero-card">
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

      <div class="inv-tabs-bar">
        <div class="inv-tabs">
          <button type="button" data-filter="all" class="active">全部</button>
          <button type="button" data-filter="電子發票">電子發票</button>
          <button type="button" data-filter="傳統發票">紙本發票</button>
        </div>
        <span class="inv-storage-mini" id="invStorageInfo"></span>
      </div>

      <main id="invList" class="inv-list-wrap"></main>

      <nav class="bottom-bar">
        <button class="nav-item" id="invNavMenu"><span class="ico">🗂️</span><span>模組</span></button>
        <button class="nav-item" id="invNavList"><span class="ico">🧾</span><span>本期</span></button>
        <button class="nav-item primary" id="invNavAdd"><span class="ico">＋</span><span>新增</span></button>
        <button class="nav-item" id="invNavScan"><span class="ico">📷</span><span>掃碼</span></button>
        <button class="nav-item" id="invNavSearch"><span class="ico">🔍</span><span>搜尋</span></button>
      </nav>
    </section>

    <section id="invFormView" class="view">
      <header class="topbar">
        <button class="icon-btn" id="invCancel">✕</button>
        <div class="topbar-title">發票號碼登錄</div>
        <button class="pill-btn" id="invSave">儲存</button>
      </header>

      <div class="form-wrap">
        <div class="inv-action-row">
          <button type="button" id="invScanQrBtn" class="inv-sub-btn">🔍 掃描並直接儲存</button>
          <button type="button" id="invSnapPhotoBtn" class="inv-sub-btn">📷 拍發票存底</button>
        </div>

        <div class="focus-row">
          <span>🧾</span>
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
                : `<div class="empty-state">${period.title} 目前沒有發票紀錄<br>點擊下方「＋新增」或「📷 掃碼」開始登錄</div>`;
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
                    ? `<img class="inv-avatar" src="${item.photo}" alt="發票" />`
                    : `<div class="inv-avatar">🏪</div>`}
          <span class="inv-dot"></span>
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

    $('invMenu').addEventListener('click', openModuleSwitcher);
    $('invNavMenu').addEventListener('click', openModuleSwitcher);
    $('invNavList').addEventListener('click', () => {
        clearHighlight();
        const today = new Date();
        viewYear = today.getFullYear();
        viewPeriodIdx = Math.floor(today.getMonth() / 2);
        $('invSearchBar').classList.remove('open');
        searchQuery = '';
        $('invSearchInput').value = '';
        refresh();
    });
    $('invNavAdd').addEventListener('click', () => openForm(null));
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