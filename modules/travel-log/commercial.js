// modules/travel-log/commercial.js - 旅遊模組商業級版面適配（保留原始業務邏輯不動）
import { iconSvg } from '../../core/icons.js';
import { t } from '../../core/i18n.js';
import { getModuleName } from '../../core/settings.js';

function injectTravelCommercialStyles() {
    if (document.getElementById('tlCommercialStyles')) return;
    const style = document.createElement('style');
    style.id = 'tlCommercialStyles';
    style.textContent = `
        .tl-commercial { background: #f8fafc !important; }
        .tl-commercial #tlMenu { display: none !important; }

        /* 頂部列對齊全站商業風格 */
        .tl-commercial .topbar {
            background: linear-gradient(180deg, #0b1221 0%, #111c33 100%);
            color: #ffffff;
            padding: calc(0.75rem + env(safe-area-inset-top)) 1rem 0.78rem;
            border-bottom: 1px solid rgba(148, 163, 184, 0.14);
            gap: 0.65rem;
        }
        .tl-commercial .topbar-title {
            font-size: 1.08rem;
            font-weight: 700;
            letter-spacing: 0.02em;
        }
        .tl-top-left {
            display: flex;
            align-items: center;
            gap: 0.6rem;
            min-width: 0;
        }
        .tl-commercial .topbar-right {
            display: flex;
            align-items: center;
            gap: 0.45rem;
        }

        .tl-top-btn {
            height: 2.2rem;
            min-width: 2.2rem;
            padding: 0 0.6rem;
            border-radius: 0.55rem;
            border: 1px solid rgba(255, 255, 255, 0.22);
            background: rgba(255, 255, 255, 0.12);
            color: #ffffff;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 0.35rem;
            font-size: 0.84rem;
            font-weight: 600;
            cursor: pointer;
            font-family: inherit;
            white-space: nowrap;
        }
        .tl-top-btn-primary {
            background: #2563eb;
            border-color: #2563eb;
            color: #ffffff;
            padding: 0 0.9rem;
        }
        .tl-top-btn-primary:hover { background: #1d4ed8; border-color: #1d4ed8; }
        .tl-desktop-only { display: none; }
        .tl-top-btn-label { display: none; }

        /* 記事表單一般／框選切換器 */
        .tl-commercial .seg-toggle {
            background: rgba(255, 255, 255, 0.16);
            padding: 0.2rem;
        }
        .tl-commercial .seg-toggle button {
            color: #cbd5e1;
            font-size: 0.84rem;
            padding: 0.3rem 0.8rem;
        }
        .tl-commercial .seg-toggle button.active {
            background: #ffffff;
            color: #0f172a;
        }

        /* 搜尋與警示條 */
        .tl-commercial .search-bar {
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 0.75rem;
            margin: 0.65rem 0.85rem 0;
            padding: 0.45rem 0.7rem;
        }
        .tl-commercial .search-bar input {
            border: none;
            outline: none;
            padding: 0.2rem 0.25rem;
            background: transparent;
        }
        .tl-commercial .storage-alert {
            margin: 0.65rem 0.85rem 0;
            border-radius: 0.75rem;
            border: 1px solid #fecaca;
        }
        .tl-commercial .batch-bar {
            top: calc(3.6rem + env(safe-area-inset-top));
            margin: 0.5rem 0.85rem 0;
            border-radius: 0.75rem;
        }

        /* 上半部摘要卡與白色控制列 */
        .tl-commercial .tl-hero-wrap {
            padding: 0.75rem 0.85rem 0.25rem;
        }
        .tl-commercial .tl-hero-card {
            border: 1px solid #e2e8f0;
            border-radius: 0.9rem;
            box-shadow: 0 2px 8px rgba(15, 23, 42, 0.03);
        }
        .tl-commercial .storage-meter .clean-link {
            background: #f8fafc;
            border-color: #cbd5e1;
            color: #334155;
            border-radius: 0.5rem;
            padding: 0.28rem 0.55rem;
            font-size: 0.78rem;
        }
        .tl-commercial .storage-meter .clean-link:hover {
            background: #eff6ff;
            border-color: #bfdbfe;
            color: #1d4ed8;
        }

        .tl-commercial .date-nav {
            background: #ffffff;
            color: #334155;
            border: 1px solid #e2e8f0;
            border-radius: 0.85rem;
            margin: 0.25rem 0.85rem 0.5rem;
            padding: 0.42rem 0.55rem;
            box-shadow: 0 1px 4px rgba(15, 23, 42, 0.03);
        }
        .tl-commercial .date-nav button {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            color: #334155;
            border-radius: 0.55rem;
            padding: 0.36rem 0.68rem;
            font-size: 0.82rem;
            font-weight: 600;
            display: inline-flex;
            align-items: center;
            justify-content: center;
        }
        .tl-commercial .date-nav button:hover {
            background: #f1f5f9;
            color: #0f172a;
        }
        .tl-commercial .date-nav button.active {
            background: #2563eb;
            border-color: #2563eb;
            color: #ffffff;
            box-shadow: none;
        }

        .tl-commercial .tl-next-banner {
            margin: 0.25rem 0.85rem 0.5rem;
        }

        /* 時間軸與行程卡片收邊 */
        .tl-commercial .timeline {
            padding: 0.15rem 0.85rem calc(5.5rem + env(safe-area-inset-bottom));
        }
        .tl-commercial .day-header {
            background: transparent;
            border-bottom: none;
            padding: 0.85rem 0.2rem 0.45rem;
            color: #334155;
            font-size: 0.9rem;
        }
        .tl-commercial .tl-plan-card {
            margin: 0 0 0.65rem;
            border-color: #e2e8f0;
            border-left: 4px solid #15803d;
            border-radius: 0.9rem;
            box-shadow: 0 2px 8px rgba(15, 23, 42, 0.03);
        }
        .tl-commercial .record-item {
            border: 1px solid #e2e8f0;
            border-radius: 0.85rem;
            margin-bottom: 0.55rem;
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.03);
        }
        .tl-commercial .record-item:hover {
            border-color: #bfdbfe;
            background: #fcfdff;
        }
        .tl-commercial .empty-state {
            background: #ffffff;
            border: 1px dashed #cbd5e1;
            border-radius: 0.9rem;
            margin-top: 0.5rem;
        }

        /* 手機底部導覽列 */
        .tl-commercial .tl-mobile-bar {
            background: rgba(255, 255, 255, 0.96);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            border-top: 1px solid #e2e8f0;
        }
        .tl-commercial .tl-mobile-bar .nav-item {
            color: #64748b;
            font-weight: 600;
            gap: 0.2rem;
        }
        .tl-commercial .tl-mobile-bar .nav-item.primary {
            color: #2563eb;
        }

        /* 記事表單與相機按鈕 */
        .tl-commercial .form-wrap {
            background: #ffffff;
        }
        .tl-commercial .cam-fab {
            display: grid;
            place-items: center;
            color: #2563eb;
            border: 2px solid #bfdbfe;
            background: #eff6ff;
            box-shadow: 0 4px 12px rgba(37, 99, 235, 0.16);
        }

        /* 電腦／平板寬螢幕商業化排版 */
        @media (min-width: 768px) {
            .tl-mobile-only { display: none !important; }
            .tl-commercial .tl-mobile-bar { display: none !important; }
            .tl-desktop-only { display: inline-flex; }
            .tl-top-btn-label { display: inline; }

            .tl-commercial .topbar {
                background: #ffffff;
                color: #0f172a;
                padding: 0.85rem 2rem;
                border-bottom: 1px solid #e2e8f0;
            }
            .tl-commercial .tl-top-btn {
                border-color: #e2e8f0;
                background: #f8fafc;
                color: #334155;
                padding: 0 0.85rem;
            }
            .tl-commercial .tl-top-btn:hover {
                background: #f1f5f9;
                color: #0f172a;
            }
            .tl-commercial .tl-top-btn-primary {
                background: #2563eb;
                border-color: #2563eb;
                color: #ffffff;
            }
            .tl-commercial .tl-top-btn-primary:hover {
                background: #1d4ed8;
                color: #ffffff;
            }
            .tl-commercial .seg-toggle {
                background: #f1f5f9;
                border: 1px solid #e2e8f0;
            }
            .tl-commercial .seg-toggle button { color: #475569; }
            .tl-commercial .seg-toggle button.active {
                background: #2563eb;
                color: #ffffff;
            }

            /* 寬螢幕三張摘要卡改為 2 欄＋橫幅快捷卡，隱藏輪播圓點 */
            .tl-commercial .tl-hero-wrap {
                width: 100%;
                max-width: 960px;
                margin: 0 auto;
                padding: 1.4rem 2rem 0.5rem;
            }
            .tl-commercial .tl-hero-carousel {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                overflow: visible;
                gap: 0.9rem;
            }
            .tl-commercial .tl-hero-card {
                flex: none;
                min-height: 11.5rem;
            }
            .tl-commercial #tlHeroQuickAddCard {
                grid-column: 1 / -1;
                min-height: auto;
                flex-direction: row;
                justify-content: flex-start;
                text-align: left;
                padding: 0.85rem 1.15rem;
                gap: 0.9rem;
            }
            .tl-commercial #tlHeroQuickAddCard .tl-dashed-plus {
                width: 2.75rem;
                height: 2.75rem;
                flex-shrink: 0;
            }
            .tl-commercial .tl-hero-dots { display: none; }

            /* 統一對齊 896px 內容寬度（960px 扣除左右 2rem 內距） */
            .tl-commercial .date-nav,
            .tl-commercial .tl-next-banner,
            .tl-commercial .search-bar,
            .tl-commercial .storage-alert,
            .tl-commercial .batch-bar {
                width: calc(100% - 4rem);
                max-width: 896px;
                margin-left: auto;
                margin-right: auto;
            }
            .tl-commercial .batch-bar { top: 4.1rem; }

            .tl-commercial .timeline {
                width: 100%;
                max-width: 960px;
                margin: 0 auto;
                padding: 0.25rem 2rem 2.5rem;
                gap: 0.75rem;
            }
            .tl-commercial .record-item { margin-bottom: 0; }

            .tl-commercial .tl-plan-wrap {
                width: 100%;
                max-width: 820px;
                margin: 0 auto;
                padding: 1.4rem 2rem 2.5rem;
            }
            .tl-commercial .form-wrap {
                max-width: 720px;
                margin: 1.25rem auto 5.5rem;
                border: 1px solid #e2e8f0;
                border-radius: 0.9rem;
                overflow: hidden;
                padding-bottom: 1.25rem;
            }

            /* 電腦版 Modal 改為置中對話框 */
            .tl-chk-modal,
            .export-modal {
                align-items: center;
                padding: 1rem;
            }
            .tl-chk-sheet,
            .export-sheet {
                border-radius: 1rem;
                max-height: 84vh;
                box-shadow: 0 18px 40px rgba(15, 23, 42, 0.22);
            }
        }
    `;
    document.head.appendChild(style);
}

export function enhanceTravelLogUI(container, { goHome } = {}) {
    injectTravelCommercialStyles();

    const $ = (id) => container.querySelector(`#${id}`);
    const safeGoHome = () => {
        if (typeof goHome === 'function') goHome();
        else location.hash = '#home';
    };

    ['tlListView', 'tlPlanListView', 'tlPlanEditView', 'tlFormView'].forEach((id) => {
        const el = $(id);
        if (el) el.classList.add('tl-commercial');
    });

    // 1. 主列表頂欄：左側加入手機專用「< 總覽」，右側補齊電腦快捷鍵
    const listTopbar = container.querySelector('#tlListView .topbar');
    const titleEl = $('tlTopbarTitle');
    if (listTopbar && titleEl && !$('tlBackHome')) {
        const leftWrap = document.createElement('div');
        leftWrap.className = 'tl-top-left';

        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.id = 'tlBackHome';
        backBtn.className = 'aira-back-btn tl-mobile-only';
        backBtn.innerHTML = `${iconSvg('chevronLeft', 18)}<span id="tlBackHomeLabel">${t('nav.home', '總覽')}</span>`;
        backBtn.addEventListener('click', safeGoHome);

        listTopbar.insertBefore(leftWrap, titleEl);
        leftWrap.appendChild(backBtn);
        leftWrap.appendChild(titleEl);
    }

    const topRight = container.querySelector('#tlListView .topbar-right');
    const searchBtn = $('tlSearchBtn');
    if (searchBtn) {
        searchBtn.className = 'tl-top-btn';
        searchBtn.innerHTML = `${iconSvg('search', 17)}<span class="tl-top-btn-label">搜尋</span>`;
    }
    if (topRight && !$('tlTopPlansBtn')) {
        const planBtn = document.createElement('button');
        planBtn.type = 'button';
        planBtn.id = 'tlTopPlansBtn';
        planBtn.className = 'tl-top-btn tl-desktop-only';
        planBtn.innerHTML = `${iconSvg('calendar', 17)}<span class="tl-top-btn-label">行程管理</span>`;
        planBtn.addEventListener('click', () => {
            const target = $('tlOpenPlans');
            if (target) target.click();
        });

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.id = 'tlTopAddBtn';
        addBtn.className = 'tl-top-btn tl-top-btn-primary tl-desktop-only';
        addBtn.innerHTML = `${iconSvg('plus', 17)}<span class="tl-top-btn-label">新增</span>`;
        addBtn.addEventListener('click', () => {
            const target = $('tlNavAdd');
            if (target) target.click();
        });

        topRight.appendChild(planBtn);
        topRight.appendChild(addBtn);
    }

    // 2. 日期控制列箭頭與日曆換成 SVG
    const prevBtn = $('tlPrev');
    if (prevBtn) prevBtn.innerHTML = iconSvg('chevronLeft', 16);
    const nextBtn = $('tlNext');
    if (nextBtn) nextBtn.innerHTML = iconSvg('chevronRight', 16);
    const calBtn = $('tlOpenCal');
    if (calBtn) calBtn.innerHTML = iconSvg('calendar', 16);

    // 3. 手機底欄統一換成細線條 SVG
    const bottomBar = container.querySelector('#tlListView .bottom-bar');
    if (bottomBar) bottomBar.classList.add('tl-mobile-bar');
    const navIcons = [
        ['tlNavMenu', 'grid', 20, '模組'],
        ['tlNavAll', 'map', 20, '本月'],
        ['tlNavAdd', 'plus', 22, '新增'],
        ['tlNavToday', 'calendar', 20, '今天'],
        ['tlNavSearch', 'search', 20, '搜尋']
    ];
    navIcons.forEach(([id, ico, size, label]) => {
        const btn = $(id);
        if (btn) btn.innerHTML = `${iconSvg(ico, size)}<span>${label}</span>`;
    });

    // 4. 子頁頂欄按鈕樣式統一
    const planBack = $('tlPlanBack');
    if (planBack) {
        planBack.className = 'aira-back-btn';
        planBack.innerHTML = `${iconSvg('chevronLeft', 18)}<span id="tlPlanBackLabel">${getModuleName('travel-log', '旅遊')}</span>`;
    }
    const planAddTop = $('tlPlanAddTop');
    if (planAddTop) {
        planAddTop.className = 'tl-top-btn tl-top-btn-primary';
        planAddTop.innerHTML = `${iconSvg('plus', 16)}<span>新增</span>`;
    }

    const editCancel = $('tlPlanEditCancel');
    if (editCancel) {
        editCancel.className = 'aira-back-btn';
        editCancel.innerHTML = `${iconSvg('x', 17)}<span>關閉</span>`;
    }
    const editSave = $('tlPlanEditSave');
    if (editSave) editSave.className = 'tl-top-btn tl-top-btn-primary';

    const formCancel = $('tlCancel');
    if (formCancel) {
        formCancel.className = 'aira-back-btn';
        formCancel.innerHTML = `${iconSvg('x', 17)}<span>關閉</span>`;
    }
    const formSave = $('tlSave');
    if (formSave) formSave.className = 'tl-top-btn tl-top-btn-primary';

    const camFab = $('tlOpenCam');
    if (camFab) camFab.innerHTML = iconSvg('camera', 26);

    const onSettingsChanged = () => {
        const homeLbl = $('tlBackHomeLabel');
        if (homeLbl) homeLbl.textContent = t('nav.home', '總覽');
        const backLbl = $('tlPlanBackLabel');
        if (backLbl) backLbl.textContent = getModuleName('travel-log', '旅遊');
    };
    window.addEventListener('app:settings-changed', onSettingsChanged);

    return () => {
        window.removeEventListener('app:settings-changed', onSettingsChanged);
    };
}