// core/media/camera.js - 共用拍照、可調框選、位置鎖定、時間浮水印模組
export function openCamera({ boxEnabled = true } = {}) {
    return new Promise((resolve) => {
        let modal = document.getElementById('sharedCamModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'sharedCamModal';
            modal.className = 'cam-modal';
            modal.innerHTML = `
        <div class="cam-top">
          <button type="button" class="cam-chip" id="camClose">關閉</button>
          <button type="button" class="cam-chip" id="camToggleBox">框框：開</button>
          <button type="button" class="cam-chip" id="camStampBox">壓印框線：關</button>
          <button type="button" class="cam-chip" id="camLockBox">鎖定位置</button>
        </div>
        <div class="cam-stage" id="camStage">
          <video id="camVideo" autoplay playsinline muted></video>
          <div class="lock-box" id="camBox">
            <span class="lock-label" id="camBoxLabel">拖曳移動 · 右下角縮放</span>
            <div class="resize-handle" id="camResize"></div>
          </div>
          <div class="cam-time-preview" id="camTimeText"></div>
        </div>
        <div class="cam-bottom">
          <button type="button" class="cam-chip" id="camResetBox">重設框框</button>
          <button type="button" class="shutter-btn" id="camShutter" title="拍照"></button>
          <div style="width:4.5rem;"></div>
        </div>
      `;
            document.body.appendChild(modal);
        }

        const video = modal.querySelector('#camVideo');
        const stage = modal.querySelector('#camStage');
        const box = modal.querySelector('#camBox');
        const boxLabel = modal.querySelector('#camBoxLabel');
        const resize = modal.querySelector('#camResize');
        const timeText = modal.querySelector('#camTimeText');
        const btnClose = modal.querySelector('#camClose');
        const btnToggleBox = modal.querySelector('#camToggleBox');
        const btnStampBox = modal.querySelector('#camStampBox');
        const btnLockBox = modal.querySelector('#camLockBox');
        const btnResetBox = modal.querySelector('#camResetBox');
        const btnShutter = modal.querySelector('#camShutter');

        let showBox = boxEnabled;
        let stampBox = false;
        let locked = false;
        let stream = null;
        let timer = null;
        let closed = false;

        function formatNow(d = new Date()) {
            const p = (n) => String(n).padStart(2, '0');
            return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
        }

        function resetBoxPosition() {
            const sw = stage.clientWidth || 360;
            const sh = stage.clientHeight || 480;
            const w = Math.round(sw * 0.68);
            const h = Math.round(sh * 0.42);
            box.style.width = `${w}px`;
            box.style.height = `${h}px`;
            box.style.left = `${Math.round((sw - w) / 2)}px`;
            box.style.top = `${Math.round((sh - h) / 2)}px`;
        }

        function syncUI() {
            box.style.display = showBox ? 'block' : 'none';
            btnToggleBox.textContent = showBox ? '框框：開' : '框框：關';
            btnToggleBox.classList.toggle('on', showBox);
            btnStampBox.textContent = stampBox ? '壓印框線：開' : '壓印框線：關';
            btnStampBox.classList.toggle('on', stampBox);
            box.classList.toggle('locked', locked);
            btnLockBox.textContent = locked ? '已鎖定' : '鎖定位置';
            btnLockBox.classList.toggle('on', locked);
            boxLabel.textContent = locked ? '🔒 已鎖定位置' : '拖曳移動 · 右下角縮放';
        }

        let dragMode = null;
        let startX = 0, startY = 0, origL = 0, origT = 0, origW = 0, origH = 0;

        function onPointerDown(e, mode) {
            if (locked) return;
            e.stopPropagation();
            e.preventDefault();
            dragMode = mode;
            startX = e.clientX;
            startY = e.clientY;
            origL = box.offsetLeft;
            origT = box.offsetTop;
            origW = box.offsetWidth;
            origH = box.offsetHeight;
        }

        function onPointerMove(e) {
            if (!dragMode) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            const maxW = stage.clientWidth;
            const maxH = stage.clientHeight;
            if (dragMode === 'move') {
                const nl = Math.max(0, Math.min(maxW - origW, origL + dx));
                const nt = Math.max(0, Math.min(maxH - origH, origT + dy));
                box.style.left = `${nl}px`;
                box.style.top = `${nt}px`;
            } else if (dragMode === 'resize') {
                const nw = Math.max(60, Math.min(maxW - origL, origW + dx));
                const nh = Math.max(60, Math.min(maxH - origT, origH + dy));
                box.style.width = `${nw}px`;
                box.style.height = `${nh}px`;
            }
        }

        function onPointerUp() {
            dragMode = null;
        }

        box.onpointerdown = (e) => { if (e.target !== resize) onPointerDown(e, 'move'); };
        resize.onpointerdown = (e) => onPointerDown(e, 'resize');
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);

        btnToggleBox.onclick = () => { showBox = !showBox; syncUI(); };
        btnStampBox.onclick = () => { stampBox = !stampBox; syncUI(); };
        btnLockBox.onclick = () => { locked = !locked; syncUI(); };
        btnResetBox.onclick = () => { locked = false; resetBoxPosition(); syncUI(); };

        function cleanup(result) {
            if (closed) return;
            closed = true;
            clearInterval(timer);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            window.removeEventListener('pointercancel', onPointerUp);
            if (stream) {
                stream.getTracks().forEach((t) => t.stop());
                stream = null;
            }
            video.srcObject = null;
            modal.classList.remove('open');
            resolve(result);
        }

        btnClose.onclick = () => cleanup(null);

        btnShutter.onclick = () => {
            if (closed || !video.videoWidth) return;
            const now = new Date();
            const canvas = document.createElement('canvas');
            const vw = video.videoWidth;
            const vh = video.videoHeight;
            const maxSide = 1280;
            const scale = Math.min(1, maxSide / Math.max(vw, vh));
            canvas.width = Math.round(vw * scale);
            canvas.height = Math.round(vh * scale);
            const ctx = canvas.getContext('2d');
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

            const sw = stage.clientWidth || 1;
            const sh = stage.clientHeight || 1;

            if (showBox && stampBox) {
                const coverScale = Math.max(sw / vw, sh / vh);
                const offsetX = (vw * coverScale - sw) / 2;
                const offsetY = (vh * coverScale - sh) / 2;
                const toCanvas = canvas.width / vw;

                const rx = ((box.offsetLeft + offsetX) / coverScale) * toCanvas;
                const ry = ((box.offsetTop + offsetY) / coverScale) * toCanvas;
                const rw = (box.offsetWidth / coverScale) * toCanvas;
                const rh = (box.offsetHeight / coverScale) * toCanvas;

                ctx.strokeStyle = locked ? '#facc15' : '#22c55e';
                ctx.lineWidth = Math.max(4, Math.round(canvas.width * 0.006));
                ctx.strokeRect(rx, ry, rw, rh);
            }

            const stamp = formatNow(now);
            const fontSize = Math.max(20, Math.round(canvas.width * 0.032));
            ctx.font = `bold ${fontSize}px monospace`;
            const padX = Math.round(fontSize * 0.5);
            const padY = Math.round(fontSize * 0.35);
            const textW = ctx.measureText(stamp).width;
            const bx = canvas.width - textW - padX * 2 - 16;
            const by = canvas.height - fontSize - padY * 2 - 16;
            ctx.fillStyle = 'rgba(0,0,0,0.55)';
            ctx.fillRect(bx, by, textW + padX * 2, fontSize + padY * 2);
            ctx.fillStyle = '#fde047';
            ctx.fillText(stamp, bx + padX, by + fontSize + padY * 0.6);

            const boxRect = {
                enabled: Boolean(showBox),
                x: Math.max(0, Math.min(1, box.offsetLeft / sw)),
                y: Math.max(0, Math.min(1, box.offsetTop / sh)),
                w: Math.max(0.05, Math.min(1, box.offsetWidth / sw)),
                h: Math.max(0.05, Math.min(1, box.offsetHeight / sh))
            };

            cleanup({
                dataUrl: canvas.toDataURL('image/jpeg', 0.85),
                date: now,
                boxRect
            });
        };

        modal.classList.add('open');
        syncUI();
        requestAnimationFrame(() => {
            if (!closed) resetBoxPosition();
        });
        timeText.textContent = formatNow();
        timer = setInterval(() => { timeText.textContent = formatNow(); }, 1000);

        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
            .then((s) => {
                if (closed) {
                    s.getTracks().forEach((t) => t.stop());
                    return;
                }
                stream = s;
                video.srcObject = s;
            })
            .catch(() => {
                if (!closed) {
                    alert('無法開啟相機，請確認瀏覽器已允許相機權限，並透過 HTTPS 或 localhost 開啟。');
                    cleanup(null);
                }
            });
    });
}