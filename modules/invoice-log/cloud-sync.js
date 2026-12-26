// modules/invoice-log/cloud-sync.js - AIRA_PWA 發票模組 Gmail / GAS 雲端一鍵同步
import { getRecordsByModule, saveRecord } from '../../core/storage.js';

const MODULE_ID = 'invoice-log';
const CFG_KEY = 'aira_inv_cloud_sync_cfg';
const SELLER_MAP_KEY = 'aira_seller_map';

const CLOUD_SVG = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>`;

function getConfig() {
    try {
        return JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
    } catch {
        return {};
    }
}

function saveConfig(cfg) {
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
}

function normalizeNo(raw) {
    const clean = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const m = clean.match(/([A-Z]{2})(\d{8})/);
    return m ? `${m[1]}-${m[2]}` : clean;
}

function getSellerMap() {
    try { return JSON.parse(localStorage.getItem(SELLER_MAP_KEY) || '{}'); } catch { return {}; }
}

function saveSellerName(sellerId, storeName) {
    if (!sellerId || !storeName || storeName.startsWith('統編：')) return;
    const map = getSellerMap();
    map[sellerId] = storeName;
    localStorage.setItem(SELLER_MAP_KEY, JSON.stringify(map));
}

export function mountCloudSync(container, { onSynced } = {}) {
    const topActions = container.querySelector('.inv-top-actions');
    if (!topActions || container.querySelector('#invTopCloudSync')) return;

    // 1. 在頂部列「匯入 CSV」左邊加入「雲端同步」按鈕
    const syncBtn = document.createElement('button');
    syncBtn.type = 'button';
    syncBtn.id = 'invTopCloudSync';
    syncBtn.className = 'inv-top-icon-btn';
    syncBtn.title = 'Gmail 雲端同步';
    syncBtn.innerHTML = `${CLOUD_SVG}<span class="inv-top-btn-label">雲端同步</span>`;
    topActions.insertBefore(syncBtn, topActions.firstChild);

    // 2. 建立設定與同步彈窗
    const modal = document.createElement('div');
    modal.id = 'invCloudModal';
    modal.className = 'inv-csv-modal';
    modal.innerHTML = `
      <div class="inv-csv-sheet">
        <div class="inv-csv-head">
          <h3>Gmail 電子發票雲端同步</h3>
          <button type="button" class="inv-csv-close" id="invCloudClose" title="關閉">✕</button>
        </div>
        <div class="inv-csv-body">
          <div class="inv-csv-step">
            <div class="inv-csv-step-title">Apps Script 同步網址（Web App URL）</div>
            <input type="url" id="invCloudUrl" placeholder="https://script.google.com/macros/s/.../exec"
              style="width:100%;box-sizing:border-box;padding:0.55rem 0.65rem;border:1px solid #cbd5e1;border-radius:0.5rem;font-size:0.86rem;" />
          </div>
          <div class="inv-csv-step">
            <div class="inv-csv-step-title">安全密碼（API_TOKEN）與天數</div>
            <div style="display:flex;gap:0.5rem;">
              <input type="password" id="invCloudToken" placeholder="輸入你的 API_TOKEN"
                style="flex:1;min-width:0;padding:0.55rem 0.65rem;border:1px solid #cbd5e1;border-radius:0.5rem;font-size:0.86rem;" />
              <input type="number" id="invCloudDays" min="1" max="180" value="60" title="抓取天數"
                style="width:4.5rem;padding:0.55rem 0.5rem;border:1px solid #cbd5e1;border-radius:0.5rem;font-size:0.86rem;text-align:center;" />
            </div>
            <div id="invCloudLast" class="inv-csv-step-desc">尚未同步過</div>
          </div>
          <button type="button" class="inv-csv-btn primary" id="invCloudRunBtn">
            ${CLOUD_SVG}
            <span>立即從 Gmail 同步發票</span>
          </button>
        </div>
      </div>
    `;
    container.appendChild(modal);

    const urlInput = modal.querySelector('#invCloudUrl');
    const tokenInput = modal.querySelector('#invCloudToken');
    const daysInput = modal.querySelector('#invCloudDays');
    const lastEl = modal.querySelector('#invCloudLast');
    const runBtn = modal.querySelector('#invCloudRunBtn');

    function openModal() {
        const cfg = getConfig();
        urlInput.value = cfg.url || '';
        tokenInput.value = cfg.token || '';
        daysInput.value = cfg.days || 60;
        lastEl.textContent = cfg.lastSync ? `上次同步：${cfg.lastSync}` : '尚未同步過（設定會儲存在本機）';
        modal.classList.add('open');
    }

    syncBtn.addEventListener('click', openModal);
    modal.querySelector('#invCloudClose').addEventListener('click', () => modal.classList.remove('open'));
    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.remove('open');
    });

    runBtn.addEventListener('click', async () => {
        const url = urlInput.value.trim();
        const token = tokenInput.value.trim();
        const days = Math.min(Math.max(Number(daysInput.value) || 60, 1), 180);

        if (!url || !token) {
            alert('請先填入 Apps Script 網址與 API_TOKEN');
            return;
        }

        saveConfig({ ...getConfig(), url, token, days });
        runBtn.disabled = true;
        const oldHtml = runBtn.innerHTML;
        runBtn.textContent = '正在讀取 Gmail 發票...';

        try {
            const sep = url.includes('?') ? '&' : '?';
            const reqUrl = `${url}${sep}token=${encodeURIComponent(token)}&days=${days}`;
            const res = await fetch(reqUrl, { method: 'GET', redirect: 'follow' });
            const data = await res.json();

            if (!data.ok) {
                throw new Error(data.error || '同步失敗');
            }

            const existing = await getRecordsByModule(MODULE_ID);
            const existingSet = new Set(existing.map((r) => normalizeNo(r.invoiceNo || '')));
            const sellerMap = getSellerMap();

            let added = 0;
            let skipped = 0;
            const baseTs = Date.now();

            for (let i = 0; i < (data.items || []).length; i++) {
                const it = data.items[i];
                const no = normalizeNo(it.invoiceNo);
                if (!/^[A-Z]{2}-\d{8}$/.test(no)) continue;
                if (existingSet.has(no)) {
                    skipped++;
                    continue;
                }
                existingSet.add(no);

                const sellerId = String(it.sellerId || '').replace(/\D/g, '').slice(0, 8);
                const storeVal = it.store || (sellerId ? (sellerMap[sellerId] || `統編：${sellerId}`) : '');
                if (sellerId && it.store) saveSellerName(sellerId, it.store);

                const dateVal = it.date || new Date().toISOString().slice(0, 10);
                await saveRecord(MODULE_ID, {
                    id: `inv_g_${baseTs}_${i}`,
                    invoiceNo: no,
                    invType: '電子發票',
                    date: dateVal,
                    amount: it.amount ? String(it.amount) : '',
                    store: storeVal,
                    sellerId,
                    memo: it.memo || 'Gmail 自動同步',
                    photo: '',
                    timestamp: `${dateVal}T00:00`,
                    updatedAt: new Date().toISOString()
                });
                added++;
            }

            const nowStr = new Date().toLocaleString('zh-TW', { hour12: false });
            saveConfig({ url, token, days, lastSync: nowStr });
            modal.classList.remove('open');

            if (typeof onSynced === 'function') await onSynced();
            alert(`Gmail 同步完成！\n・新增發票：${added} 筆\n・略過重複：${skipped} 筆`);
        } catch (err) {
            alert('同步失敗：' + (err?.message || err));
        } finally {
            runBtn.disabled = false;
            runBtn.innerHTML = oldHtml;
        }
    });
}