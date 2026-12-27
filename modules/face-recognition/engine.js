// modules/face-recognition/engine.js - 高辨識率純前端人臉辨識引擎（自託管 Human + 四層防誤判管線）

const MODELS_BASE_URL = new URL('../../models/human/', import.meta.url).href;
const HUMAN_ESM_URL = new URL('../../models/human/human.esm.js', import.meta.url).href;

let humanInstance = null;
let loadPromise = null;
let activeBackend = '';

export function isEngineReady() {
    return Boolean(humanInstance);
}

export function getEngineInfo() {
    return {
        ready: Boolean(humanInstance),
        backend: activeBackend,
        version: humanInstance?.version || ''
    };
}

/**
 * 按需載入自託管 Human 引擎與 5 組高精度模型（BlazeFace + FaceMesh + FaceRes + AntiSpoof + Liveness）
 */
export async function ensureEngine(onStatus = () => { }) {
    if (humanInstance) {
        onStatus({ stage: 'ready', percent: 100, text: `AI 引擎就緒（${activeBackend}）` });
        return humanInstance;
    }
    if (loadPromise) return loadPromise;

    loadPromise = (async () => {
        try {
            onStatus({ stage: 'import', percent: 12, text: '正在載入本機 AI 核心引擎...' });
            const mod = await import(HUMAN_ESM_URL);
            const HumanCtor = mod.Human || mod.default;
            if (typeof HumanCtor !== 'function') {
                throw new Error('找不到 Human 建構函式，請確認 models/human/human.esm.js 已下載完整');
            }

            const makeConfig = (backend) => ({
                backend,
                modelBasePath: MODELS_BASE_URL,
                async: true,
                warmup: 'face',
                cacheSensitivity: 0,
                debug: false,
                filter: { enabled: true, equalization: true, flip: false },
                face: {
                    enabled: true,
                    detector: {
                        enabled: true,
                        modelPath: 'blazeface.json',
                        rotation: true,
                        maxDetected: 3,
                        minConfidence: 0.55,
                        return: false
                    },
                    mesh: { enabled: true, modelPath: 'facemesh.json' },
                    iris: { enabled: false },
                    description: { enabled: true, modelPath: 'faceres.json' },
                    emotion: { enabled: false },
                    antispoof: { enabled: true, modelPath: 'antispoof.json' },
                    liveness: { enabled: true, modelPath: 'liveness.json' }
                },
                body: { enabled: false },
                hand: { enabled: false },
                object: { enabled: false },
                gesture: { enabled: true },
                segmentation: { enabled: false }
            });

            onStatus({ stage: 'init', percent: 30, text: '正在初始化 WebGL 硬體加速...' });
            let instance = new HumanCtor(makeConfig('webgl'));
            try {
                await instance.init();
                activeBackend = instance.tf?.getBackend?.() || 'webgl';
            } catch {
                onStatus({ stage: 'init', percent: 35, text: '切換至 CPU 運算模式...' });
                instance = new HumanCtor(makeConfig('cpu'));
                await instance.init();
                activeBackend = 'cpu';
            }

            onStatus({ stage: 'models', percent: 55, text: '正在載入 5 組高精度人臉與防偽模型（首次約數秒）...' });
            await instance.load();

            onStatus({ stage: 'warmup', percent: 85, text: '正在預熱神經網路以加速辨識...' });
            await instance.warmup();

            humanInstance = instance;
            onStatus({ stage: 'ready', percent: 100, text: `AI 引擎就緒（${activeBackend}）` });
            return humanInstance;
        } catch (err) {
            loadPromise = null;
            throw err;
        }
    })();

    return loadPromise;
}

function radToDeg(rad) {
    return Number.isFinite(rad) ? (rad * 180) / Math.PI : 0;
}

/**
 * 品質閘門：過濾太小、模糊或轉頭過度的臉部影格
 */
export function assessFaceQuality(face, frameW, frameH, {
    minBoxRatio = 0.14,
    minBoxScore = 0.65,
    maxYaw = 26,
    maxPitch = 24,
    maxRoll = 22
} = {}) {
    if (!face) {
        return { ok: false, code: 'no_face', reason: '未偵測到人臉，請面向鏡頭', metrics: null };
    }
    const [bx, by, bw, bh] = face.box || [0, 0, 0, 0];
    const boxRatio = frameW > 0 ? bw / frameW : 0;
    const boxScore = Number(face.boxScore ?? face.score ?? 0);
    const angle = face.rotation?.angle || {};
    const yaw = Math.abs(radToDeg(angle.yaw || 0));
    const pitch = Math.abs(radToDeg(angle.pitch || 0));
    const roll = Math.abs(radToDeg(angle.roll || 0));
    const real = Number(face.real ?? 0);
    const live = Number(face.live ?? 0);
    const hasEmbedding = Array.isArray(face.embedding) && face.embedding.length > 0;

    const metrics = {
        box: [bx, by, bw, bh],
        boxRatio: +boxRatio.toFixed(3),
        boxScore: +boxScore.toFixed(3),
        yaw: Math.round(yaw),
        pitch: Math.round(pitch),
        roll: Math.round(roll),
        real: +real.toFixed(3),
        live: +live.toFixed(3)
    };

    if (!hasEmbedding) {
        return { ok: false, code: 'no_embedding', reason: '正在萃取特徵向量...', metrics };
    }
    if (boxScore < minBoxScore) {
        return { ok: false, code: 'low_conf', reason: '人臉不夠清晰，請保持光線充足', metrics };
    }
    if (boxRatio < minBoxRatio) {
        return { ok: false, code: 'too_far', reason: '距離過遠，請稍微靠近鏡頭', metrics };
    }
    if (yaw > maxYaw || pitch > maxPitch || roll > maxRoll) {
        return { ok: false, code: 'pose', reason: '頭部偏轉角度過大，請微調正視鏡頭', metrics };
    }

    return { ok: true, code: 'ok', reason: '影像品質優良', metrics };
}

/**
 * 檢查單張影像或影格中的人臉特徵，供即時鏡頭與建檔共用
 */
export async function detectFace(source, { strictPose = false } = {}) {
    const human = await ensureEngine();
    const res = await human.detect(source);
    const faces = Array.isArray(res?.face) ? res.face : [];

    const frameW = source.videoWidth || source.naturalWidth || source.width || 640;
    const frameH = source.videoHeight || source.naturalHeight || source.height || 480;

    // 挑選畫面中面積最大的主要人臉
    let primary = null;
    let maxArea = 0;
    faces.forEach((f) => {
        const area = (f.box?.[2] || 0) * (f.box?.[3] || 0);
        if (area > maxArea) {
            maxArea = area;
            primary = f;
        }
    });

    const quality = assessFaceQuality(primary, frameW, frameH, strictPose
        ? { minBoxRatio: 0.14, minBoxScore: 0.7, maxYaw: 28, maxPitch: 24, maxRoll: 20 }
        : { minBoxRatio: 0.13, minBoxScore: 0.62, maxYaw: 30, maxPitch: 26, maxRoll: 24 });

    const gestures = (res?.gesture || []).map((g) => String(g.gesture || '').toLowerCase());
    const blinked = gestures.some((g) => g.includes('blink'));

    return {
        raw: res,
        faces,
        faceCount: faces.length,
        primary,
        quality,
        blinked,
        frameW,
        frameH
    };
}

/**
 * 裁切人臉正方形縮圖（用於名單頭像與簽到紀錄快照，極省 IndexedDB 空間）
 */
export function cropFaceThumbnail(source, box, size = 200, quality = 0.8) {
    const srcW = source.videoWidth || source.naturalWidth || source.width || 0;
    const srcH = source.videoHeight || source.naturalHeight || source.height || 0;
    if (!srcW || !srcH || !box) return '';

    const [bx, by, bw, bh] = box;
    const padX = bw * 0.28;
    const padY = bh * 0.32;
    const side = Math.max(bw + padX * 2, bh + padY * 2);
    const cx = bx + bw / 2;
    const cy = by + bh / 2;

    const sx = Math.max(0, Math.min(srcW - side, cx - side / 2));
    const sy = Math.max(0, Math.min(srcH - side, cy - side / 2));
    const sw = Math.min(side, srcW - sx);
    const sh = Math.min(side, srcH - sy);

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', quality);
}

/**
 * 從靜態照片 DataURL 萃取單人高精度特徵向量與頭像縮圖
 */
export async function extractSampleFromDataUrl(dataUrl) {
    await ensureEngine();
    const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('圖片讀取失敗'));
        el.src = dataUrl;
    });

    const det = await detectFace(img, { strictPose: false });
    if (det.faceCount === 0) {
        return { ok: false, reason: '照片中未偵測到清晰人臉，請換一張正面照' };
    }
    if (det.faceCount > 1) {
        return { ok: false, reason: `照片偵測到 ${det.faceCount} 張人臉，建檔請使用單人照片` };
    }
    if (!det.primary?.embedding?.length) {
        return { ok: false, reason: '無法萃取人臉特徵，請確認臉部光線充足' };
    }

    const avatar = cropFaceThumbnail(img, det.primary.box, 200, 0.82);
    return {
        ok: true,
        embedding: Array.from(det.primary.embedding),
        avatar,
        metrics: det.quality.metrics
    };
}

/**
 * 計算兩組人臉特徵相似度（0 ~ 1）
 */
export function computeSimilarity(embA, embB) {
    if (!embA?.length || !embB?.length || embA.length !== embB.length) return 0;
    if (humanInstance?.match?.similarity) {
        return Number(humanInstance.match.similarity(embA, embB)) || 0;
    }
    // 離線備援：餘弦相似度
    let dot = 0, normA = 0, normB = 0;
    for (let i = 0; i < embA.length; i++) {
        dot += embA[i] * embB[i];
        normA += embA[i] * embA[i];
        normB += embB[i] * embB[i];
    }
    const denom = Math.sqrt(normA) * Math.sqrt(normB);
    return denom > 0 ? Math.max(0, Math.min(1, (dot / denom + 1) / 2)) : 0;
}

/**
 * 多樣本加權比對 + 第一／二名差距檢核（Margin Check）
 */
export function matchAgainstDirectory(embedding, people = [], {
    threshold = 0.66,
    minMargin = 0.05
} = {}) {
    if (!embedding?.length || !people.length) {
        return { matched: false, person: null, score: 0, secondScore: 0, margin: 0, reason: '名單尚無建檔人員' };
    }

    const ranked = [];
    for (const person of people) {
        const samples = Array.isArray(person.samples) ? person.samples : [];
        if (!samples.length) continue;

        const scores = samples
            .map((s) => computeSimilarity(embedding, s.embedding))
            .filter((v) => Number.isFinite(v))
            .sort((a, b) => b - a);

        if (!scores.length) continue;
        const best = scores[0];
        const topAvg = scores.length >= 2 ? (scores[0] + scores[1]) / 2 : best;
        const blended = best * 0.65 + topAvg * 0.35;

        ranked.push({ person, score: blended, best });
    }

    if (!ranked.length) {
        return { matched: false, person: null, score: 0, secondScore: 0, margin: 0, reason: '名單尚無有效特徵資料' };
    }

    ranked.sort((a, b) => b.score - a.score);
    const top = ranked[0];
    const second = ranked[1] || null;
    const secondScore = second ? second.score : 0;
    const margin = second ? top.score - secondScore : 1;

    if (top.score < threshold) {
        return {
            matched: false,
            person: top.person,
            score: top.score,
            secondScore,
            margin,
            reason: `未達辨識門檻（最高 ${Math.round(top.score * 100)}%）`
        };
    }

    if (second && margin < minMargin) {
        return {
            matched: false,
            person: top.person,
            score: top.score,
            secondScore,
            margin,
            reason: '候選人相似度過於接近，請稍移角度再試'
        };
    }

    return {
        matched: true,
        person: top.person,
        score: top.score,
        secondScore,
        margin,
        reason: '辨識成功'
    };
}

/**
 * 防翻拍與活體分數檢查
 */
export function checkAntiSpoof(face, { mode = 'strict' } = {}) {
    const real = Number(face?.real ?? 0);
    const live = Number(face?.live ?? 0);

    if (mode === 'off') {
        return { ok: true, real, live, reason: '已停用防偽檢查' };
    }
    if (mode === 'standard') {
        const ok = real >= 0.5 && live >= 0.4;
        return { ok, real, live, reason: ok ? '真實人臉通過' : '疑似非真人影像，請對準鏡頭' };
    }
    // strict（上下班刷卡建議）
    const ok = real >= 0.6 && live >= 0.5;
    return { ok, real, live, reason: ok ? '防偽與活體核驗通過' : '未通過防翻拍檢核，請保持光線均勻' };
}

/**
 * 連續 N 幀共識追蹤器（杜絕單幀誤判）
 */
export function createConsensusTracker(requiredFrames = 3) {
    let lastPersonId = '';
    let streak = 0;
    let scoreSum = 0;

    return {
        reset() {
            lastPersonId = '';
            streak = 0;
            scoreSum = 0;
        },
        push(personId, score) {
            if (!personId) {
                this.reset();
                return { confirmed: false, streak: 0, required: requiredFrames, avgScore: 0 };
            }
            if (personId === lastPersonId) {
                streak += 1;
                scoreSum += score;
            } else {
                lastPersonId = personId;
                streak = 1;
                scoreSum = score;
            }
            const confirmed = streak >= requiredFrames;
            return {
                confirmed,
                streak,
                required: requiredFrames,
                avgScore: streak > 0 ? scoreSum / streak : 0
            };
        }
    };
}