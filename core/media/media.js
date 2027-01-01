// core/media.js - 全站共用原生媒體引擎（iOS 動作選單、原生相機／多選相簿、等比壓縮、存入手機相簿）
import { iconSvg } from '../icons.js';

function injectMediaStyles() {
    if (document.getElementById('airaCoreMediaStyles')) return;
    const style = document.createElement('style');
    style.id = 'airaCoreMediaStyles';
    style.textContent = `
        .aira-sheet-mask {
            position: fixed;
            inset: 0;
            z-index: 1400;
            background: rgba(15, 23, 42, 0.48);
            backdrop-filter: blur(4px);
            -webkit-backdrop-filter: blur(4px);
            display: flex;
            align-items: flex-end;
            justify-content: center;
            padding: 0.75rem 0.75rem calc(0.85rem + env(safe-area-inset-bottom));
            box-sizing: border-box;
            animation: airaMediaFadeIn 0.16s ease-out;
        }
        .aira-sheet-mask *, .aira-sheet-mask *::before, .aira-sheet-mask *::after {
            box-sizing: border-box;
        }
        @keyframes airaMediaFadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
        }
        .aira-sheet-wrap {
            width: 100%;
            max-width: 420px;
            display: flex;
            flex-direction: column;
            gap: 0.55rem;
            animation: airaMediaSlideUp 0.2s cubic-bezier(0.2, 0.85, 0.25, 1);
        }
        @keyframes airaMediaSlideUp {
            from { transform: translateY(20px); opacity: 0.6; }
            to { transform: translateY(0); opacity: 1; }
        }
        .aira-sheet-group {
            background: rgba(255, 255, 255, 0.96);
            backdrop-filter: blur(18px);
            -webkit-backdrop-filter: blur(18px);
            border-radius: 0.95rem;
            overflow: hidden;
            box-shadow: 0 14px 36px rgba(15, 23, 42, 0.18);
        }
        .aira-sheet-header {
            padding: 0.72rem 1rem;
            text-align: center;
            font-size: 0.78rem;
            font-weight: 600;
            color: #78716c;
            border-bottom: 1px solid rgba(28, 25, 23, 0.08);
            letter-spacing: 0.02em;
        }
        .aira-sheet-btn {
            width: 100%;
            border: none;
            background: transparent;
            color: #1c1917;
            padding: 0.95rem 1rem;
            font-size: 1rem;
            font-weight: 600;
            font-family: inherit;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 0.55rem;
            cursor: pointer;
            transition: background 0.12s;
        }
        .aira-sheet-btn + .aira-sheet-btn {
            border-top: 1px solid rgba(28, 25, 23, 0.08);
        }
        .aira-sheet-btn:active {
            background: rgba(28, 25, 23, 0.06);
        }
        .aira-sheet-btn.primary {
            color: #2a5c4e;
        }
        .aira-sheet-btn.cancel {
            font-weight: 700;
            color: #57534e;
        }
        .aira-media-busy {
            position: fixed;
            inset: 0;
            z-index: 1450;
            background: rgba(15, 23, 42, 0.45);
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 1rem;
        }
        .aira-media-busy-box {
            background: #ffffff;
            color: #1c1917;
            padding: 0.95rem 1.35rem;
            border-radius: 0.85rem;
            font-size: 0.92rem;
            font-weight: 600;
            box-shadow: 0 12px 30px rgba(0, 0, 0, 0.18);
        }
    `;
    document.head.appendChild(style);
}

/**
 * 將圖片檔案等比壓縮為 JPEG DataURL（預設長邊 1600px、品質 0.82）
 */
export function compressImageFile(file, { maxDim = 1600, quality = 0.82 } = {}) {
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
                canvas.width = Math.max(1, width);
                canvas.height = Math.max(1, height);
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
            img.onerror = () => reject(new Error('無法讀取圖片內容'));
            img.src = reader.result;
        };
        reader.onerror = () => reject(new Error('檔案讀取失敗'));
        reader.readAsDataURL(file);
    });
}

export function dataUrlToFile(dataUrl, filename) {
    const [meta, base64] = String(dataUrl || '').split(',');
    const mime = (meta?.match(/:(.*?);/) || [])[1] || 'image/jpeg';
    const bin = atob(base64 || '');
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new File([arr], filename, { type: mime });
}

/**
 * 彈出 iOS 質感動作選單：原生相機拍照 / 從相簿多選 / 取消
 * 回傳 Promise<{ photos: string[], cancelled: boolean }>
 */
export function openMediaPicker({
    multiple = true,
    maxDim = 1600,
    quality = 0.82,
    title = '選擇影像來源'
} = {}) {
    injectMediaStyles();

    return new Promise((resolve) => {
        let settled = false;
        const finish = (result) => {
            if (settled) return;
            settled = true;
            mask.remove();
            cameraInput.remove();
            albumInput.remove();
            resolve(result);
        };

        const cameraInput = document.createElement('input');
        cameraInput.type = 'file';
        cameraInput.accept = 'image/*';
        cameraInput.setAttribute('capture', 'environment');
        cameraInput.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;';

        const albumInput = document.createElement('input');
        albumInput.type = 'file';
        albumInput.accept = 'image/*';
        if (multiple) albumInput.multiple = true;
        albumInput.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;';

        document.body.appendChild(cameraInput);
        document.body.appendChild(albumInput);

        const handleFiles = async (fileList) => {
            const files = Array.from(fileList || []).filter((f) => f && f.type.startsWith('image/'));
            if (!files.length) {
                finish({ photos: [], cancelled: true });
                return;
            }
            const busy = document.createElement('div');
            busy.className = 'aira-media-busy';
            busy.innerHTML = `<div class="aira-media-busy-box">正在最佳化照片（0 / ${files.length}）...</div>`;
            document.body.appendChild(busy);

            const photos = [];
            try {
                for (let i = 0; i < files.length; i++) {
                    busy.querySelector('.aira-media-busy-box').textContent =
                        `正在最佳化照片（${i + 1} / ${files.length}）...`;
                    try {
                        const dataUrl = await compressImageFile(files[i], { maxDim, quality });
                        photos.push(dataUrl);
                    } catch { /* skip broken image */ }
                }
            } finally {
                busy.remove();
            }
            finish({ photos, cancelled: photos.length === 0 });
        };

        const attachPickerListeners = (inputEl) => {
            inputEl.addEventListener('change', () => handleFiles(inputEl.files));
            inputEl.addEventListener('cancel', () => finish({ photos: [], cancelled: true }));
        };
        attachPickerListeners(cameraInput);
        attachPickerListeners(albumInput);

        const mask = document.createElement('div');
        mask.className = 'aira-sheet-mask';
        mask.innerHTML = `
            <div class="aira-sheet-wrap" role="dialog" aria-modal="true" aria-label="${title}">
                <div class="aira-sheet-group">
                    <div class="aira-sheet-header">${title}</div>
                    <button type="button" class="aira-sheet-btn primary" data-act="camera">
                        ${iconSvg('camera', 19)}
                        <span>原生相機拍照</span>
                    </button>
                    <button type="button" class="aira-sheet-btn" data-act="album">
                        ${iconSvg('image', 19)}
                        <span>${multiple ? '從相簿多選' : '從相簿選擇'}</span>
                    </button>
                </div>
                <div class="aira-sheet-group">
                    <button type="button" class="aira-sheet-btn cancel" data-act="cancel">取消</button>
                </div>
            </div>
        `;

        // 點選外部背景取消
        mask.addEventListener('click', (e) => {
            if (e.target === mask) finish({ photos: [], cancelled: true });
        });
        mask.querySelector('[data-act="cancel"]').addEventListener('click', () => {
            finish({ photos: [], cancelled: true });
        });

        // 必須在點擊事件同步觸發 input.click()，才能通過 iOS Safari 安全限制
        const triggerNativeInput = (inputEl) => {
            mask.style.display = 'none';
            const onFocusReturn = () => {
                setTimeout(() => {
                    if (!settled && (!inputEl.files || inputEl.files.length === 0)) {
                        finish({ photos: [], cancelled: true });
                    }
                }, 450);
            };
            window.addEventListener('focus', onFocusReturn, { once: true });
            inputEl.click();
        };

        mask.querySelector('[data-act="camera"]').addEventListener('click', () => triggerNativeInput(cameraInput));
        mask.querySelector('[data-act="album"]').addEventListener('click', () => triggerNativeInput(albumInput));

        document.body.appendChild(mask);
    });
}

/**
 * 匯出照片至手機相簿（優先使用 Web Share API 系統分享，桌機端自動降級為下載）
 * items: Array<{ dataUrl: string, filename: string }>
 */
export async function savePhotosToDevice(items = [], { shareTitle } = {}) {
    const valid = items.filter((it) => it && it.dataUrl);
    if (!valid.length) return false;

    const files = valid.map((it, i) => dataUrlToFile(it.dataUrl, it.filename || `AIRA_${Date.now()}_${i + 1}.jpg`));

    if (navigator.canShare && navigator.canShare({ files })) {
        try {
            await navigator.share({
                files,
                title: shareTitle || `匯出照片（${files.length} 張）`
            });
            return true;
        } catch (err) {
            if (err && err.name === 'AbortError') return false;
        }
    }

    for (let i = 0; i < valid.length; i++) {
        const a = document.createElement('a');
        a.href = valid[i].dataUrl;
        a.download = files[i].name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        if (valid.length > 1) await new Promise((r) => setTimeout(r, 260));
    }
    return true;
}
