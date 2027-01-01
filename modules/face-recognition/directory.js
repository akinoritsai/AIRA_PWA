// modules/face-recognition/directory.js - 【人員名單】多角度人臉特徵建檔（鏡頭引導 + 相簿匯入）與 JSON 備份
import { iconSvg } from '../../core/icons.js';
import { openMediaPicker } from '../../core/media/media.js';
import { detectFace, cropFaceThumbnail, extractSampleFromDataUrl } from './engine.js';

const POSE_SLOTS = ['正面平視', '微向左轉', '微向右轉', '戴眼鏡 / 補充 1', '補充 2'];

function injectDirStyles() {
    if (document.getElementById('frDirStyles')) return;
    const style = document.createElement('style');
    style.id = 'frDirStyles';
    style.textContent = `
        .fr-toolbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex-wrap: wrap;
        }
        .fr-search-row {
            display: flex;
            align-items: center;
            gap: 0.5rem;
            background: var(--fr-card);
            border: 1px solid var(--fr-line);
            border-radius: 0.75rem;
            padding: 0.45rem 0.75rem;
        }
        .fr-search-row input {
            flex: 1;
            min-width: 0;
            border: none;
            outline: none;
            background: transparent;
            font-size: 0.92rem;
            font-family: inherit;
            color: var(--fr-ink);
        }
        .fr-person-grid {
            display: grid;
            grid-template-columns: 1fr;
            gap: 0.75rem;
        }
        @media (min-width: 660px) {
            .fr-person-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        .fr-person-card {
            background: var(--fr-card);
            border: 1px solid var(--fr-line);
            border-radius: 0.9rem;
            padding: 0.85rem 0.95rem;
            display: flex;
            align-items: center;
            gap: 0.85rem;
            cursor: pointer;
            transition: border-color 0.14s, box-shadow 0.14s;
        }
        .fr-person-card:hover {
            border-color: #99f6e4;
            box-shadow: 0 4px 14px rgba(15, 118, 110, 0.08);
        }
        .fr-avatar {
            width: 3.4rem;
            height: 3.4rem;
            border-radius: 0.85rem;
            object-fit: cover;
            background: var(--fr-line-soft);
            border: 1px solid var(--fr-line);
            display: grid;
            place-items: center;
            color: var(--fr-muted);
            flex-shrink: 0;
        }
        .fr-person-body { flex: 1; min-width: 0; }
        .fr-person-name {
            font-size: 0.98rem;
            font-weight: 800;
            color: var(--fr-ink);
            display: flex;
            align-items: center;
            gap: 0.4rem;
            flex-wrap: wrap;
        }
        .fr-person-meta {
            font-size: 0.8rem;
            color: var(--fr-muted);
            margin-top: 0.18rem;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        /* 建檔內樣本格與即時採集視窗 */
        .fr-sample-grid {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 0.55rem;
        }
        .fr-sample-tile {
            position: relative;
            aspect-ratio: 1 / 1;
            border-radius: 0.75rem;
            overflow: hidden;
            border: 1px solid var(--fr-line);
            background: var(--fr-line-soft);
        }
        .fr-sample-tile img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
        }
        .fr-sample-tag {
            position: absolute;
            left: 0.3rem;
            bottom: 0.3rem;
            background: rgba(15, 23, 42, 0.76);
            color: #ffffff;
            font-size: 0.68rem;
            font-weight: 700;
            padding: 0.12rem 0.42rem;
            border-radius: 999px;
        }
        .fr-sample-rm {
            position: absolute;
            top: 0.3rem;
            right: 0.3rem;
            width: 1.6rem;
            height: 1.6rem;
            border-radius: 999px;
            border: none;
            background: rgba(15, 23, 42, 0.78);
            color: #ffffff;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            padding: 0;
        }

        .fr-cam-box {
            position: relative;
            width: 100%;
            aspect-ratio: 4 / 3;
            background: #0f172a;
            border-radius: 0.9rem;
            overflow: hidden;
        }
        .fr-cam-box video {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
        }
        .fr-cam-box.mirror video { transform: scaleX(-1); }
        .fr-cam-overlay {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            pointer-events: none;
        }
        .fr-cam-status {
            position: absolute;
            left: 0.65rem;
            right: 0.65rem;
            bottom: 0.65rem;
            background: rgba(15, 23, 42, 0.78);
            backdrop-filter: blur(6px);
            color: #ffffff;
            padding: 0.48rem 0.75rem;
            border-radius: 0.65rem;
            font-size: 0.82rem;
            font-weight: 600;
            text-align: center;
        }
        .fr-cam-status.good { background: rgba(15, 118, 110, 0.9); }
    `;
    document.head.appendChild(style);
}

export async function mountDirectory(stageEl, shared) {
    injectDirStyles();

    const { getState, bootEngine, showToast, savePerson, deletePerson, utils } = shared;
    const { esc, toDateStr } = utils;

    let searchQuery = '';
    let activeOverlay = null;
    let activeCamCleanup = null;

    stageEl.innerHTML = `
        <div class="fr-toolbar">
            <button type="button" class="fr-btn primary" id="frDirAdd">
                ${iconSvg('plus', 16)}
                <span>新增人員建檔</span>
            </button>
            <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
                <button type="button" class="fr-btn sm" id="frDirImport">${iconSvg('upload', 14)}<span>匯入名單</span></button>
                <button type="button" class="fr-btn sm" id="frDirExport">${iconSvg('download', 14)}<span>備份 JSON</span></button>
                <input type="file" id="frDirFile" accept="application/json,.json" style="display:none;" />
            </div>
        </div>

        <div class="fr-search-row">
            ${iconSvg('search', 16)}
            <input type="search" id="frDirSearch" placeholder="搜尋姓名、工號或部門..." />
        </div>

        <div id="frDirList"></div>
    `;

    const $ = (id) => stageEl.querySelector(`#${id}`);

    function stopActiveCam() {
        if (typeof activeCamCleanup === 'function') {
            try { activeCamCleanup(); } catch { /* ignore */ }
            activeCamCleanup = null;
        }
    }

    function closeOverlay() {
        stopActiveCam();
        if (activeOverlay) {
            activeOverlay.remove();
            activeOverlay = null;
        }
    }

    function renderList() {
        const { people } = getState();
        const q = searchQuery.trim().toLowerCase();
        const filtered = q
            ? people.filter((p) =>
                String(p.name || '').toLowerCase().includes(q)
                || String(p.empNo || '').toLowerCase().includes(q)
                || String(p.dept || '').toLowerCase().includes(q)
            )
            : people;

        const host = $('frDirList');
        if (!filtered.length) {
            host.innerHTML = `
                <div class="fr-empty">
                    <div style="color:var(--fr-primary);">${iconSvg('users', 32)}</div>
                    <div class="fr-empty-title">${q ? '找不到符合條件的人員' : '尚未建立任何人員特徵'}</div>
                    <div class="fr-empty-sub">${q ? '請換個關鍵字再搜尋。' : '建議每位人員採集 3 張不同角度（正面、微左、微右），可大幅提升上下班與會議辨識率。'}</div>
                    ${q ? '' : `<button type="button" class="fr-btn primary" id="frDirEmptyAdd">${iconSvg('plus', 15)}<span>建立第一位人員</span></button>`}
                </div>
            `;
            host.querySelector('#frDirEmptyAdd')?.addEventListener('click', () => openPersonEditor(null));
            return;
        }

        const grid = document.createElement('div');
        grid.className = 'fr-person-grid';
        filtered.forEach((p) => {
            const count = Array.isArray(p.samples) ? p.samples.length : 0;
            const avatar = p.avatar || p.samples?.[0]?.avatar || '';
            const card = document.createElement('div');
            card.className = 'fr-person-card';
            card.innerHTML = `
                ${avatar
                    ? `<img class="fr-avatar" src="${avatar}" alt="${esc(p.name)}" />`
                    : `<div class="fr-avatar">${iconSvg('userCheck', 22)}</div>`}
                <div class="fr-person-body">
                    <div class="fr-person-name">
                        <span>${esc(p.name || '未命名')}</span>
                        ${p.empNo ? `<span class="fr-pill blue">${esc(p.empNo)}</span>` : ''}
                    </div>
                    <div class="fr-person-meta">${esc([p.dept || '未分組', p.note].filter(Boolean).join(' · '))}</div>
                    <div style="margin-top:0.35rem;display:flex;gap:0.35rem;flex-wrap:wrap;">
                        <span class="fr-pill ${count >= 3 ? 'ok' : 'warn'}">${count} 組人臉特徵${count >= 3 ? ' · 高精度' : ' · 建議補滿 3 組'}</span>
                    </div>
                </div>
                <span style="color:var(--fr-muted);flex-shrink:0;">${iconSvg('chevronRight', 17)}</span>
            `;
            card.addEventListener('click', () => openPersonEditor(p));
            grid.appendChild(card);
        });

        host.innerHTML = '';
        host.appendChild(grid);
    }

    function openPersonEditor(existing = null) {
        closeOverlay();
        const isEdit = Boolean(existing && existing.id);
        const draft = isEdit
            ? JSON.parse(JSON.stringify(existing))
            : { id: '', empNo: '', name: '', dept: '', note: '', avatar: '', samples: [] };

        let camOpen = false;
        let facingMode = 'user';
        let latestGoodDet = null;

        const overlay = document.createElement('div');
        overlay.className = 'fr-overlay';
        overlay.innerHTML = `
            <div class="fr-overlay-panel" role="dialog" aria-modal="true" aria-label="${isEdit ? '編輯人員' : '新增人員'}">
                <div class="fr-overlay-head">
                    <button type="button" class="fr-icon-btn" id="frPE_Close" aria-label="取消">${iconSvg('x', 18)}</button>
                    <strong style="font-size:1rem;">${isEdit ? '編輯人員與人臉特徵' : '新增人員建檔'}</strong>
                    <button type="button" class="fr-btn primary sm" id="frPE_Save">儲存</button>
                </div>
                <div class="fr-overlay-body">
                    <div class="fr-card">
                        <div class="fr-grid-2">
                            <div class="fr-field">
                                <label for="frPE_Name">姓名（必填）</label>
                                <input type="text" id="frPE_Name" class="fr-input" placeholder="例如：王小明" value="${esc(draft.name)}" />
                            </div>
                            <div class="fr-field">
                                <label for="frPE_EmpNo">工號 / 編號</label>
                                <input type="text" id="frPE_EmpNo" class="fr-input" placeholder="例如：A012" value="${esc(draft.empNo)}" />
                            </div>
                        </div>
                        <div class="fr-grid-2">
                            <div class="fr-field">
                                <label for="frPE_Dept">部門 / 群組</label>
                                <input type="text" id="frPE_Dept" class="fr-input" placeholder="例如：資訊部" value="${esc(draft.dept)}" />
                            </div>
                            <div class="fr-field">
                                <label for="frPE_Note">備註（選填）</label>
                                <input type="text" id="frPE_Note" class="fr-input" placeholder="職稱或說明" value="${esc(draft.note)}" />
                            </div>
                        </div>
                    </div>

                    <div class="fr-card">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
                            <div>
                                <strong style="font-size:0.94rem;">人臉特徵樣本（<span id="frPE_SampleCount">0</span> / 5）</strong>
                                <div style="font-size:0.76rem;color:var(--fr-muted);margin-top:0.15rem;">建議採集「正面、微左、微右」至少 3 組以達最高辨識率</div>
                            </div>
                        </div>

                        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
                            <button type="button" class="fr-btn primary" id="frPE_ToggleCam" style="flex:1;">
                                ${iconSvg('camera', 16)}
                                <span>開啟即時鏡頭採集</span>
                            </button>
                            <button type="button" class="fr-btn soft" id="frPE_FromAlbum" style="flex:1;">
                                ${iconSvg('image', 16)}
                                <span>相簿選圖建檔</span>
                            </button>
                        </div>

                        <!-- 即時鏡頭採集區 -->
                        <div id="frPE_CamWrap" style="display:none;flex-direction:column;gap:0.6rem;">
                            <div class="fr-cam-box mirror" id="frPE_CamBox">
                                <video id="frPE_Video" playsinline muted autoplay></video>
                                <canvas id="frPE_Canvas" class="fr-cam-overlay"></canvas>
                                <div class="fr-cam-status" id="frPE_CamStatus">正在啟動鏡頭與 AI 模型...</div>
                            </div>
                            <div style="display:flex;gap:0.5rem;">
                                <button type="button" class="fr-btn sm" id="frPE_FlipCam">切換前後鏡</button>
                                <button type="button" class="fr-btn primary" id="frPE_CaptureBtn" style="flex:1;" disabled>
                                    ${iconSvg('check', 16)}
                                    <span id="frPE_CapLabel">擷取「正面平視」特徵</span>
                                </button>
                            </div>
                        </div>

                        <div id="frPE_SampleGrid" class="fr-sample-grid"></div>
                    </div>

                    ${isEdit ? `
                        <button type="button" class="fr-btn danger" id="frPE_Delete" style="width:100%;padding:0.72rem;">
                            ${iconSvg('trash', 15)}
                            <span>刪除此人員與所有特徵</span>
                        </button>
                    ` : ''}
                </div>
            </div>
        `;

        const renderSamples = () => {
            const count = draft.samples.length;
            overlay.querySelector('#frPE_SampleCount').textContent = String(count);
            const nextPose = POSE_SLOTS[Math.min(count, POSE_SLOTS.length - 1)];
            const capLabel = overlay.querySelector('#frPE_CapLabel');
            if (capLabel) capLabel.textContent = count >= 5 ? '已達 5 組上限' : `擷取「${nextPose}」特徵`;

            const grid = overlay.querySelector('#frPE_SampleGrid');
            grid.innerHTML = '';
            draft.samples.forEach((s, idx) => {
                const tile = document.createElement('div');
                tile.className = 'fr-sample-tile';
                tile.innerHTML = `
                    <img src="${s.avatar}" alt="樣本 ${idx + 1}" />
                    <span class="fr-sample-tag">${esc(s.pose || `樣本 ${idx + 1}`)}</span>
                    <button type="button" class="fr-sample-rm" aria-label="移除樣本">${iconSvg('x', 13)}</button>
                `;
                tile.querySelector('button').addEventListener('click', () => {
                    draft.samples.splice(idx, 1);
                    draft.avatar = draft.samples[0]?.avatar || '';
                    renderSamples();
                });
                grid.appendChild(tile);
            });
        };

        async function startEnrollCamera() {
            stopActiveCam();
            const ok = await bootEngine();
            if (!ok) return;

            const camWrap = overlay.querySelector('#frPE_CamWrap');
            const camBox = overlay.querySelector('#frPE_CamBox');
            const video = overlay.querySelector('#frPE_Video');
            const canvas = overlay.querySelector('#frPE_Canvas');
            const statusEl = overlay.querySelector('#frPE_CamStatus');
            const capBtn = overlay.querySelector('#frPE_CaptureBtn');

            camWrap.style.display = 'flex';
            camBox.classList.toggle('mirror', facingMode === 'user');
            statusEl.className = 'fr-cam-status';
            statusEl.textContent = '正在啟動鏡頭...';
            capBtn.disabled = true;

            let stream = null;
            let running = true;
            let rafId = 0;

            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode, width: { ideal: 640 }, height: { ideal: 480 } },
                    audio: false
                });
                video.srcObject = stream;
                await video.play();
            } catch (err) {
                statusEl.textContent = `無法開啟鏡頭：${err?.message || err}`;
                return;
            }

            const loop = async () => {
                if (!running) return;
                if (video.readyState >= 2) {
                    try {
                        const det = await detectFace(video, { strictPose: true });
                        const ctx = canvas.getContext('2d');
                        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
                            canvas.width = video.videoWidth || 640;
                            canvas.height = video.videoHeight || 480;
                        }
                        ctx.clearRect(0, 0, canvas.width, canvas.height);

                        if (det.faceCount > 1) {
                            latestGoodDet = null;
                            statusEl.className = 'fr-cam-status';
                            statusEl.textContent = `偵測到 ${det.faceCount} 張人臉，建檔時畫面請僅保留一人`;
                            capBtn.disabled = true;
                        } else if (det.primary) {
                            const [bx, by, bw, bh] = det.primary.box;
                            const drawX = facingMode === 'user' ? (canvas.width - bx - bw) : bx;
                            ctx.strokeStyle = det.quality.ok ? '#14b8a6' : '#f59e0b';
                            ctx.lineWidth = 4;
                            ctx.strokeRect(drawX, by, bw, bh);

                            if (det.quality.ok && draft.samples.length < 5) {
                                latestGoodDet = det;
                                statusEl.className = 'fr-cam-status good';
                                statusEl.textContent = `品質優良（清晰度 ${Math.round(det.quality.metrics.boxScore * 100)}%）— 請按下方擷取`;
                                capBtn.disabled = false;
                            } else {
                                latestGoodDet = null;
                                statusEl.className = 'fr-cam-status';
                                statusEl.textContent = draft.samples.length >= 5 ? '已採集滿 5 組樣本' : det.quality.reason;
                                capBtn.disabled = true;
                            }
                        } else {
                            latestGoodDet = null;
                            statusEl.className = 'fr-cam-status';
                            statusEl.textContent = '請將臉部置於畫面中央';
                            capBtn.disabled = true;
                        }
                    } catch { /* ignore transient frame error */ }
                }
                if (running) {
                    rafId = setTimeout(() => requestAnimationFrame(loop), 160);
                }
            };

            activeCamCleanup = () => {
                running = false;
                clearTimeout(rafId);
                latestGoodDet = null;
                if (stream) {
                    stream.getTracks().forEach((t) => t.stop());
                    stream = null;
                }
                video.srcObject = null;
                camWrap.style.display = 'none';
                camOpen = false;
                const toggleBtn = overlay.querySelector('#frPE_ToggleCam span');
                if (toggleBtn) toggleBtn.textContent = '開啟即時鏡頭採集';
            };

            camOpen = true;
            overlay.querySelector('#frPE_ToggleCam span').textContent = '關閉即時鏡頭';
            loop();
        }

        overlay.querySelector('#frPE_Close').addEventListener('click', closeOverlay);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) closeOverlay(); });

        overlay.querySelector('#frPE_ToggleCam').addEventListener('click', () => {
            if (camOpen) stopActiveCam();
            else startEnrollCamera();
        });

        overlay.querySelector('#frPE_FlipCam').addEventListener('click', () => {
            facingMode = facingMode === 'user' ? 'environment' : 'user';
            startEnrollCamera();
        });

        overlay.querySelector('#frPE_CaptureBtn').addEventListener('click', () => {
            if (!latestGoodDet?.primary?.embedding || draft.samples.length >= 5) return;
            const video = overlay.querySelector('#frPE_Video');
            const avatar = cropFaceThumbnail(video, latestGoodDet.primary.box, 200, 0.82);
            const pose = POSE_SLOTS[draft.samples.length] || `樣本 ${draft.samples.length + 1}`;
            draft.samples.push({
                id: `smp_${Date.now()}`,
                pose,
                avatar,
                embedding: Array.from(latestGoodDet.primary.embedding),
                createdAt: new Date().toISOString()
            });
            if (!draft.avatar) draft.avatar = avatar;
            renderSamples();
            showToast(`已擷取「${pose}」人臉特徵`);
        });

        overlay.querySelector('#frPE_FromAlbum').addEventListener('click', async () => {
            if (draft.samples.length >= 5) return showToast('已達 5 組樣本上限');
            const ok = await bootEngine();
            if (!ok) return;

            const res = await openMediaPicker({ multiple: true, maxDim: 1200, quality: 0.88, title: '選擇單人正面照片建檔' });
            if (!res?.photos?.length) return;

            let added = 0;
            for (const dataUrl of res.photos) {
                if (draft.samples.length >= 5) break;
                const ext = await extractSampleFromDataUrl(dataUrl);
                if (ext.ok) {
                    const pose = POSE_SLOTS[draft.samples.length] || `照片 ${draft.samples.length + 1}`;
                    draft.samples.push({
                        id: `smp_${Date.now()}_${added}`,
                        pose,
                        avatar: ext.avatar,
                        embedding: ext.embedding,
                        createdAt: new Date().toISOString()
                    });
                    if (!draft.avatar) draft.avatar = ext.avatar;
                    added++;
                } else {
                    showToast(ext.reason);
                }
            }
            renderSamples();
            if (added) showToast(`已成功萃取 ${added} 組人臉特徵`);
        });

        overlay.querySelector('#frPE_Save').addEventListener('click', async () => {
            const name = overlay.querySelector('#frPE_Name').value.trim();
            if (!name) return showToast('請輸入人員姓名');
            if (!draft.samples.length) return showToast('請至少採集 1 組人臉特徵樣本');

            await savePerson({
                ...draft,
                id: isEdit ? draft.id : `fp_${Date.now()}`,
                name,
                empNo: overlay.querySelector('#frPE_EmpNo').value.trim(),
                dept: overlay.querySelector('#frPE_Dept').value.trim(),
                note: overlay.querySelector('#frPE_Note').value.trim(),
                avatar: draft.samples[0]?.avatar || draft.avatar || '',
                createdAt: draft.createdAt || new Date().toISOString()
            });
            closeOverlay();
            renderList();
            showToast(isEdit ? '已更新人員特徵' : `已建立「${name}」人臉檔案`);
        });

        overlay.querySelector('#frPE_Delete')?.addEventListener('click', async () => {
            if (!confirm(`確定要刪除「${draft.name}」與所有特徵資料嗎？`)) return;
            await deletePerson(draft.id);
            closeOverlay();
            renderList();
            showToast('已刪除人員');
        });

        renderSamples();
        document.body.appendChild(overlay);
        activeOverlay = overlay;
    }

    // ===== 工具列事件 =====
    $('frDirAdd').addEventListener('click', () => openPersonEditor(null));
    $('frDirSearch').addEventListener('input', (e) => {
        searchQuery = e.target.value;
        renderList();
    });

    $('frDirExport').addEventListener('click', () => {
        const { people } = getState();
        if (!people.length) return showToast('目前沒有可備份的人員名單');
        const blob = new Blob([JSON.stringify(people, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `AIRA_人臉名單備份_${toDateStr(new Date())}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        showToast(`已備份 ${people.length} 位人員特徵名單`);
    });

    $('frDirImport').addEventListener('click', () => $('frDirFile').click());
    $('frDirFile').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const parsed = JSON.parse(await file.text());
            const arr = Array.isArray(parsed) ? parsed : [parsed];
            let count = 0;
            for (const p of arr) {
                if (p && p.name && Array.isArray(p.samples) && p.samples.length) {
                    await savePerson({
                        ...p,
                        id: p.id || `fp_${Date.now()}_${count}`
                    });
                    count++;
                }
            }
            renderList();
            showToast(count ? `已匯入 ${count} 位人員名單` : '檔案中沒有有效的人臉名單資料');
        } catch (err) {
            alert('匯入失敗：' + (err?.message || err));
        } finally {
            e.target.value = '';
        }
    });

    renderList();

    return {
        cleanup: () => {
            closeOverlay();
        }
    };
}