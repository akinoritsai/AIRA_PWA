const DB_NAME = 'AIRA_PWA_DB';
const STORE_NAME = 'records';
let dbPromise = null;

function getDB() {
    if (!dbPromise) {
        dbPromise = new Promise((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                }
            };
            req.onsuccess = (e) => resolve(e.target.result);
            req.onerror = (e) => reject(e.target.error);
        });
    }
    return dbPromise;
}

export async function getRecordsByModule(moduleId) {
    const db = await getDB();
    return new Promise((resolve, reject) => {
        const req = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
        req.onsuccess = () => resolve((req.result || []).filter((r) => r.moduleId === moduleId));
        req.onerror = () => reject(req.error);
    });
}

export async function saveRecord(moduleId, record) {
    const db = await getDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put({
            syncStatus: 'local',
            savedToPhone: false,
            ...record,
            moduleId
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

export async function deleteRecord(id) {
    const db = await getDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

export async function deleteMultipleRecords(ids = []) {
    if (!ids.length) return;
    const db = await getDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        ids.forEach((id) => store.delete(id));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

// 標記多筆紀錄為「已存入手機相簿」，避免重複匯出
export async function markRecordsSavedToPhone(ids = []) {
    if (!ids.length) return;
    const db = await getDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        ids.forEach((id) => {
            const req = store.get(id);
            req.onsuccess = () => {
                if (req.result) {
                    store.put({
                        ...req.result,
                        savedToPhone: true,
                        savedToPhoneAt: new Date().toISOString()
                    });
                }
            };
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

export async function getStorageStatus() {
    if (!navigator.storage || !navigator.storage.estimate) {
        return { supported: false, usageMB: 0, quotaMB: 0, freeMB: 0, percent: 0, isLow: false };
    }
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    const usageMB = +(usage / (1024 * 1024)).toFixed(1);
    const quotaMB = +(quota / (1024 * 1024)).toFixed(1);
    const freeMB = +(quotaMB - usageMB).toFixed(1);
    const percent = quota > 0 ? +((usage / quota) * 100).toFixed(1) : 0;
    const isLow = percent >= 80 || (quotaMB > 0 && freeMB < 50);

    return { supported: true, usageMB, quotaMB, freeMB, percent, isLow };
}

// 【預留功能】未來對接 ASP.NET Web API 上傳未同步資料
export async function uploadPendingRecords(moduleId, apiUrl) {
    const all = await getRecordsByModule(moduleId);
    const pending = all.filter((r) => r.syncStatus !== 'synced');
    if (!pending.length) return { uploaded: 0 };
    return { uploaded: 0, pendingCount: pending.length };
}