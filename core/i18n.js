// core/i18n.js - 多語系字典（繁中 / 英文 / 日文）＋ 模組介面自動翻譯層
const DICT = {
    'zh-TW': {
        'module.travel-log': '旅遊',
        'module.invoice-log': '發票',
        'module.module-manager': '模組管理',
        'module.settings': '設定',
        'moduleDesc.travel-log': '出旅足跡、行程時間軸、地點與隨手記事',
        'moduleDesc.invoice-log': '讀取電子發票／傳統發票號碼、拍照與本機存檔',
        'moduleDesc.module-manager': '管理已內建功能模組的啟用狀態與自訂顯示名稱',
        'moduleDesc.settings': '語系、字體大小、品牌識別與設定備份還原',
        'drawer.title': '切換 {appName} 功能模組',
        'nav.modules': '模組',
        'nav.workspace': '工作區',
        'nav.system': '系統',
        'nav.home': '總覽',
        'nav.homeDesc': '返回儀表板首頁',
        'common.save': '儲存',

        'dash.localStorage': '本機空間',
        'dash.kpiInvoice': '本月發票',
        'dash.kpiInvoiceSub': '本月 {m} 張 · 累計 {all} 張',
        'dash.kpiTravel': '出旅足跡',
        'dash.kpiTravelSub': '本月 {m} 筆紀錄',
        'dash.modulesTitle': '已啟用模組',
        'dash.manageMods': '管理模組',
        'dash.emptyTitle': '目前尚未啟用任何功能模組',
        'dash.emptySub': '可隨時前往模組管理開啟需要的個人工具。',
        'dash.goManage': '前往模組管理',

        'modMgr.title': '模組管理',
        'modMgr.headerSub': '功能開關與名稱',
        'modMgr.bannerTitle': '自訂此裝置啟用的功能模組',
        'modMgr.bannerDesc': '停用模組僅隱藏導覽與首頁入口，不會刪除本機已儲存的紀錄資料。',
        'modMgr.enabledCount': '已啟用 {on} / {total}',
        'modMgr.secFeature': '功能模組',
        'modMgr.secSystem': '系統核心',
        'modMgr.statusOn': '啟用中',
        'modMgr.statusOff': '已停用',
        'modMgr.coreBadge': '核心必備',
        'modMgr.rename': '自訂名稱',
        'modMgr.toastOn': '已啟用模組',
        'modMgr.toastOff': '已停用模組',

        'settings.title': '系統設定',
        'settings.sec.display': '顯示與語系',
        'settings.sec.workspace': '外觀與功能',
        'settings.sec.system': '資料與進階',
        'settings.sec.advanced': '安全與企業驗證',
        'settings.goModMgrSub': '啟用或停用功能模組、自訂名稱',
        'settings.fontSize': '字體大小',
        'settings.fontSize.preview': '預覽文字：出旅足跡與發票紀錄清楚易讀 123,456',
        'settings.fontSize.hint': '拖曳滑桿即時預覽，放開後自動儲存。',
        'settings.fontSize.sm': '偏小',
        'settings.fontSize.md': '標準',
        'settings.fontSize.lg': '偏大',
        'settings.fontSize.xl': '特大',
        'settings.language': '介面語系',

        'settings.sec.branding': 'App 名稱與圖示',
        'settings.appName': 'App 顯示名稱',
        'settings.appIcon': 'App 圖示',
        'settings.appIcon.upload': '選擇圖片（自動轉 192×192 PNG）',
        'settings.appIcon.reset': '恢復預設圖示',
        'settings.appIcon.hint': '會立即更新 App 內標題、抽屜與分頁圖示；已加入主畫面的桌面圖示與名稱受 iOS / Android 限制，需更新檔案並重新加入主畫面。',

        'settings.sec.modules': '模組名稱自訂',
        'settings.modules.hint': '留空則自動跟隨上方語系顯示預設名稱。',
        'settings.modules.placeholder': '留空跟隨語系',
        'settings.clear': '重設',

        'settings.sec.auth': '登入方式（預留擴充）',
        'settings.auth.mode': '驗證模式',
        'settings.auth.local': '個人離線模式（免登入）',
        'settings.auth.hr_id': '人事代號／SQL 帳號（需後端 API）',
        'settings.auth.ad': '企業 AD 網域帳號（需後端 API）',
        'settings.auth.sso': 'SSO / OIDC（預留）',
        'settings.auth.apiUrl': '後端 API 網址',
        'settings.auth.graceDays': '離線寬限天數',
        'settings.auth.pin': '預留本機 PIN 鎖（日後啟用）',
        'settings.auth.note': '前端不會儲存密碼或直連 SQL Server / AD。未來上線企業版時，應改由後端 API 強制決定驗證模式，避免前端自行切回離線模式。',

        'settings.sec.data': '設定備份與還原',
        'settings.dataHint': '僅備份與還原介面偏好、語系及模組開關設定，不影響已儲存的旅遊與發票資料。',
        'settings.resetHint': '將介面字體、語系與模組狀態還原為初始預設值。',
        'settings.export': '匯出設定 JSON',
        'settings.import': '匯入設定 JSON',
        'settings.resetAll': '全部恢復預設值',
        'settings.saved': '設定已儲存',
        'settings.saveErr': '儲存失敗：',
        'settings.resetConfirm': '確定恢復所有設定預設值？（不會刪除旅遊、行程與發票資料）',
        'err.loadMod': '無法載入模組'
    },
    'en': {
        'module.travel-log': 'Travel',
        'module.invoice-log': 'Invoices',
        'module.module-manager': 'Modules',
        'module.settings': 'Settings',
        'moduleDesc.travel-log': 'Travel timeline, trips, stops, and photo notes',
        'moduleDesc.invoice-log': 'Scan e-invoices / paper invoices and save locally',
        'moduleDesc.module-manager': 'Enable or disable built-in modules and customize names',
        'moduleDesc.settings': 'Font size, language, branding, and settings backup',
        'drawer.title': 'Switch {appName} Modules',
        'nav.modules': 'Modules',
        'nav.workspace': 'Workspace',
        'nav.system': 'System',
        'nav.home': 'Overview',
        'nav.homeDesc': 'Back to dashboard',
        'common.save': 'Save',

        'dash.localStorage': 'Storage',
        'dash.kpiInvoice': 'Monthly Invoices',
        'dash.kpiInvoiceSub': '{m} this month · {all} total',
        'dash.kpiTravel': 'Travel Logs',
        'dash.kpiTravelSub': '{m} records this month',
        'dash.modulesTitle': 'Active Modules',
        'dash.manageMods': 'Manage',
        'dash.emptyTitle': 'No active feature modules',
        'dash.emptySub': 'Open Module Manager anytime to enable the tools you need.',
        'dash.goManage': 'Open Module Manager',

        'modMgr.title': 'Module Manager',
        'modMgr.headerSub': 'Feature switches & labels',
        'modMgr.bannerTitle': 'Choose active modules on this device',
        'modMgr.bannerDesc': 'Disabling a module only hides navigation entries; your local data remains intact.',
        'modMgr.enabledCount': '{on} / {total} Active',
        'modMgr.secFeature': 'Feature Modules',
        'modMgr.secSystem': 'Core System',
        'modMgr.statusOn': 'Active',
        'modMgr.statusOff': 'Disabled',
        'modMgr.coreBadge': 'Required',
        'modMgr.rename': 'Rename',
        'modMgr.toastOn': 'Module enabled',
        'modMgr.toastOff': 'Module disabled',

        'settings.title': 'Settings',
        'settings.sec.display': 'Display & Language',
        'settings.sec.workspace': 'Appearance & Modules',
        'settings.sec.system': 'Data & Advanced',
        'settings.sec.advanced': 'Security & Enterprise Auth',
        'settings.goModMgrSub': 'Toggle feature modules and custom names',
        'settings.fontSize': 'Font Size',
        'settings.fontSize.preview': 'Preview: Clear travel and invoice records 123,456',
        'settings.fontSize.hint': 'Drag to preview live; saves automatically on release.',
        'settings.fontSize.sm': 'Small',
        'settings.fontSize.md': 'Normal',
        'settings.fontSize.lg': 'Large',
        'settings.fontSize.xl': 'Extra Large',
        'settings.language': 'Language',

        'settings.sec.branding': 'App Name & Icon',
        'settings.appName': 'App Display Name',
        'settings.appIcon': 'App Icon',
        'settings.appIcon.upload': 'Choose Image (Auto 192×192 PNG)',
        'settings.appIcon.reset': 'Reset Default Icon',
        'settings.appIcon.hint': 'Updates in-app title, drawer, and favicon right away. Home-screen icons/names require updating server files and re-adding the app due to OS limits.',

        'settings.sec.modules': 'Custom Module Names',
        'settings.modules.hint': 'Leave blank to follow the selected language.',
        'settings.modules.placeholder': 'Follow language',
        'settings.clear': 'Reset',

        'settings.sec.auth': 'Sign-In Mode (Reserved)',
        'settings.auth.mode': 'Authentication Provider',
        'settings.auth.local': 'Personal Offline (No Sign-In)',
        'settings.auth.hr_id': 'Employee ID / SQL Account (Backend API)',
        'settings.auth.ad': 'Active Directory Account (Backend API)',
        'settings.auth.sso': 'SSO / OIDC (Reserved)',
        'settings.auth.apiUrl': 'Backend API Base URL',
        'settings.auth.graceDays': 'Offline Grace Period (Days)',
        'settings.auth.pin': 'Reserve Local PIN Lock (Future)',
        'settings.auth.note': 'Passwords are not stored client-side and PWA does not connect directly to SQL Server or AD. Enterprise IIS deployments should enforce auth mode server-side.',

        'settings.sec.data': 'Backup & Restore',
        'settings.dataHint': 'Exports or restores UI preferences, language, and module switches without touching travel or invoice records.',
        'settings.resetHint': 'Restore font size, language, and module states to defaults.',
        'settings.export': 'Export JSON',
        'settings.import': 'Import JSON',
        'settings.resetAll': 'Reset All',
        'settings.saved': 'Settings saved',
        'settings.saveErr': 'Save failed: ',
        'settings.resetConfirm': 'Reset all settings to defaults? (Your travel and invoice records will be kept.)',
        'err.loadMod': 'Failed to load module'
    },
    'ja': {
        'module.travel-log': '旅行',
        'module.invoice-log': '領収書',
        'module.module-manager': 'モジュール管理',
        'module.settings': '設定',
        'moduleDesc.travel-log': '旅の記録、行程タイムライン、写真メモ',
        'moduleDesc.invoice-log': '電子／紙の領収書読み取り・写真・端末保存',
        'moduleDesc.module-manager': '内蔵モジュールの有効切替と表示名の変更',
        'moduleDesc.settings': '文字サイズ、言語、ブランド表示、設定バックアップ',
        'drawer.title': '{appName} モジュール切替',
        'nav.modules': 'モジュール',
        'nav.workspace': 'ワークスペース',
        'nav.system': 'システム',
        'nav.home': '概要',
        'nav.homeDesc': 'ダッシュボードに戻る',
        'common.save': '保存',

        'dash.localStorage': '端末容量',
        'dash.kpiInvoice': '今月の領収書',
        'dash.kpiInvoiceSub': '今月 {m} 件・累計 {all} 件',
        'dash.kpiTravel': '旅の記録',
        'dash.kpiTravelSub': '今月 {m} 件の記録',
        'dash.modulesTitle': '有効なモジュール',
        'dash.manageMods': '管理',
        'dash.emptyTitle': '有効な機能モジュールがありません',
        'dash.emptySub': 'モジュール管理から必要な機能をいつでも有効化できます。',
        'dash.goManage': 'モジュール管理を開く',

        'modMgr.title': 'モジュール管理',
        'modMgr.headerSub': '機能切替と表示名',
        'modMgr.bannerTitle': 'この端末で有効にするモジュールを選択',
        'modMgr.bannerDesc': '無効化しても入口が非表示になるだけで、保存済みデータは削除されません。',
        'modMgr.enabledCount': '有効 {on} / {total}',
        'modMgr.secFeature': '機能モジュール',
        'modMgr.secSystem': 'システムコア',
        'modMgr.statusOn': '有効',
        'modMgr.statusOff': '無効',
        'modMgr.coreBadge': '必須',
        'modMgr.rename': '名前を変更',
        'modMgr.toastOn': 'モジュールを有効にしました',
        'modMgr.toastOff': 'モジュールを無効にしました',

        'settings.title': 'システム設定',
        'settings.sec.display': '表示と言語',
        'settings.sec.workspace': '外観と機能',
        'settings.sec.system': 'データと詳細設定',
        'settings.sec.advanced': 'セキュリティと企業認証',
        'settings.goModMgrSub': 'モジュールの有効切替と表示名の設定',
        'settings.fontSize': '文字サイズ',
        'settings.fontSize.preview': 'プレビュー：旅行や領収書の記録を見やすく表示 123,456',
        'settings.fontSize.hint': 'スライダーで即時プレビュー、離すと自動保存されます。',
        'settings.fontSize.sm': '小',
        'settings.fontSize.md': '標準',
        'settings.fontSize.lg': '大',
        'settings.fontSize.xl': '特大',
        'settings.language': '表示言語',

        'settings.sec.branding': 'アプリ名とアイコン',
        'settings.appName': 'アプリ表示名',
        'settings.appIcon': 'アプリアイコン',
        'settings.appIcon.upload': '画像を選択（192×192 PNG 変換）',
        'settings.appIcon.reset': '既定に戻す',
        'settings.appIcon.hint': 'アプリ内タイトルとタブに即時反映されます。ホーム画面のアイコン・名前は OS 制限のため、サーバー更新後に再追加が必要です。',

        'settings.sec.modules': 'モジュール名の変更',
        'settings.modules.hint': '空欄にすると選択言語の既定名が適用されます。',
        'settings.modules.placeholder': '言語設定に従う',
        'settings.clear': '戻す',

        'settings.sec.auth': 'ログイン方式（拡張予約）',
        'settings.auth.mode': '認証プロバイダー',
        'settings.auth.local': '個人オフライン（ログイン不要）',
        'settings.auth.hr_id': '社員番号／SQLアカウント（API 必要）',
        'settings.auth.ad': '企業 AD アカウント（API 必要）',
        'settings.auth.sso': 'SSO / OIDC（予約）',
        'settings.auth.apiUrl': 'バックエンド API URL',
        'settings.auth.graceDays': 'オフライン猶予日数',
        'settings.auth.pin': 'ローカル PIN ロックを予約（将来対応）',
        'settings.auth.note': 'パスワードは端末に保存せず、SQL Server / AD へ直接接続しません。企業導入時はサーバー側で認証方式を強制してください。',

        'settings.sec.data': '設定バックアップ',
        'settings.dataHint': '表示設定・言語・モジュール切替のみを書き出します。旅行や領収書データには影響しません。',
        'settings.resetHint': '文字サイズ・言語・モジュール状態を初期値に戻します。',
        'settings.export': '設定 JSON を書き出す',
        'settings.import': '設定 JSON を読み込む',
        'settings.resetAll': '初期値に戻す',
        'settings.saved': '設定を保存しました',
        'settings.saveErr': '保存に失敗しました：',
        'settings.resetConfirm': '設定を初期値に戻しますか？（旅行・領収書データは削除されません）',
        'err.loadMod': 'モジュールを読み込めません'
    }
};

// ===== 模組內部固定介面文字對照表：{ '中文原文': ['English', '日本語'] } =====
const UI_MAP = {
    // 共用導覽與按鈕
    '模組': ['Modules', 'モジュール'],
    '本月': ['Month', '今月'],
    '新增': ['Add', '追加'],
    '今天': ['Today', '今日'],
    '搜尋': ['Search', '検索'],
    '儲存': ['Save', '保存'],
    '關閉': ['Close', '閉じる'],
    '完成': ['Done', '完了'],
    '刪除': ['Delete', '削除'],
    '移除': ['Remove', '削除'],
    '全選': ['All', '全選択'],
    '存入手機': ['Save', '保存'],
    '立即清理': ['Clean', '整理'],
    '切換功能模組': ['Switch Modules', 'モジュール切替'],
    '＋新增': ['+ Add', '＋追加'],

    // 旅遊模組：主頁與卡片
    '出旅足跡': ['Travel Summary', '旅の記録'],
    '本月出旅足跡': ['Monthly Travel Summary', '今月の旅の記録'],
    '當日出旅足跡': ['Daily Travel Summary', '当日の旅の記録'],
    '出旅天數': ['Travel Days', '旅行日数'],
    '造訪地點': ['Places Visited', '訪問地点'],
    '車資費用': ['Transit & Costs', '交通費・費用'],
    '主要地點': ['Top Places', '主な訪問地'],
    '尚未填寫': ['Not set', '未入力'],
    '尚無紀錄': ['No records yet', '記録なし'],
    '尚未安排或記錄地點': ['No places planned or logged', '予定・記録なし'],
    '本機空間偵測中...': ['Checking local storage...', '容量を確認中...'],
    '本機儲存': ['Local Storage', '端末保存'],
    '本機儲存 · 離線': ['Local Storage · Offline', '端末保存 · オフライン'],
    '⚠️ 儲存空間即將用盡': ['⚠️ Storage is almost full', '⚠️ 空き容量が少なくなっています'],
    '🗓️ 行程': ['🗓️ Plans', '🗓️ 行程'],
    '🎒 裝備': ['🎒 Gear', '🎒 持ち物'],
    '📥 匯出': ['📥 Export', '📥 書き出し'],
    '🧹 整理': ['🧹 Manage', '🧹 整理'],
    '出旅進度': ['Travel Progress', '旅行の進捗'],
    '統計': ['Stats', '統計'],
    '當日': ['Day', '当日'],
    '預定行程': ['Planned Trips', '予定の行程'],
    '走訪站點': ['Stops Visited', '立寄スポット'],
    '行前裝備': ['Packing List', '持ち物確認'],
    '🗓️ 管理全部行程': ['🗓️ Manage All Plans', '🗓️ 行程を管理'],
    '🎒 檢查裝備': ['🎒 Check Gear', '🎒 持ち物確認'],
    '新增行程預定': ['New Trip Plan', '新しい行程を作成'],
    '規劃出旅地點、交通班次與多條件車資試算': ['Plan stops, train schedules, and fare estimates', '訪問地・列車時刻・運賃計算を計画'],
    '單日': ['Day', '日別'],
    '本月全部': ['Full Month', '今月すべて'],
    '行程管理': ['Plans', '行程管理'],
    '搜尋出旅地點、行程或隨手記事...': ['Search places, trips, or notes...', '場所・行程・メモを検索...'],
    '本月尚無出旅規劃或記事': ['No travel plans or notes this month', '今月の予定やメモはまだありません'],
    '可先安排行程或點下方「＋新增」隨處記事': ['Plan a trip or tap "+ Add" below to log a note', '行程を計画するか、下の「＋追加」から記録できます'],
    '🗓️ 規劃或匯入行程': ['🗓️ Plan or Import Trips', '🗓️ 行程を計画・読込'],
    '✓已存': ['✓Saved', '✓保存済'],

    // 旅遊模組：行程管理與卡片
    '行程預定管理': ['Trip Plans', '行程管理'],
    '＋ 新增單日行程': ['+ New Day Plan', '＋ 日帰り行程を追加'],
    '🌸 載入春節 7 日企劃': ['🌸 Load 7-Day Hiking Plan', '🌸 春節7日間プランを読込'],
    '📥 匯入 JSON 行程': ['📥 Import JSON', '📥 JSON 読込'],
    '📤 匯出全部行程': ['📤 Export All Plans', '📤 全行程を書き出し'],
    '🎫 管理台鐵票價表（TPASS 適用／全票／半票）': ['🎫 Manage TRA Fare Table (TPASS / Adult / Half)', '🎫 台鉄運賃表を管理（TPASS／大人／小児）'],
    '🔔 開啟 App 前景時間提醒': ['🔔 In-App Stop Reminders', '🔔 アプリ内リマインダー'],
    '離線／鎖屏請用單日卡片的「行事曆提醒」最穩妥': ['For offline/lock-screen alerts, use Calendar Export on each trip card', 'オフラインやロック画面ではカレンダー登録が確実です'],
    '未開啟': ['Off', 'オフ'],
    '開啟提醒': ['Enable', 'オンにする'],
    '✓ 已開啟': ['✓ Enabled', '✓ オン'],
    '目前還沒有預定行程': ['No planned trips yet', '予定の行程はまだありません'],
    '可點上方「🌸 載入春節 7 日企劃」一鍵建立，或「＋ 新增單日行程」': ['Load the preset above or tap "+ New Day Plan"', '上のプリセット読込、または「＋ 日帰り行程を追加」を押してください'],
    '📤 分享行程': ['📤 Share', '📤 共有'],
    '🔔 行事曆提醒': ['🔔 Calendar', '🔔 カレンダー'],
    '✏️ 編輯': ['✏️ Edit', '✏️ 編集'],
    '📅 查看當日': ['📅 View Day', '📅 当日を表示'],
    '📋 複製改期': ['📋 Duplicate', '📋 別日に複製'],
    '📤 分享': ['📤 Share', '📤 共有'],
    '🔔 提醒': ['🔔 Alert', '🔔 通知'],
    '📷 記事': ['📷 Note', '📷 記録'],
    '點擊展開查看行程時間軸': ['Tap to view itinerary timeline', 'タップしてタイムラインを表示'],
    '尚未新增站點，請點「✏️ 編輯」加入。': ['No stops yet. Tap "Edit" to add stops.', 'スポットがありません。「編集」から追加してください。'],

    // 旅遊模組：行程編輯頁
    '編輯行程預定': ['Edit Trip Plan', '行程を編集'],
    '🥾 套用低山健行 5 站範本': ['🥾 5-Stop Hiking Template', '🥾 低山ハイク5地点テンプレ'],
    '🚃 套用輕鬆一日遊範本': ['🚃 Day-Trip Template', '🚃 日帰り観光テンプレ'],
    '預定日期': ['Date', '予定日'],
    '行程標題': ['Trip Title', '行程タイトル'],
    '路線資訊（步程 / 距離 / 海拔）': ['Route Info (Time / Distance / Elevation)', 'ルート情報（所要／距離／標高）'],
    '主交通摘要': ['Main Transit Summary', '主な交通手段'],
    '路線亮點與行前提醒': ['Highlights & Pre-Trip Notes', '見どころ・事前メモ'],
    '👥 同行人數與票種計價': ['👥 Travelers & Ticket Pricing', '👥 人数・運賃設定'],
    '🎫 編輯票價表': ['🎫 Fare Table', '🎫 運賃表'],
    'TPASS 計價模式': ['TPASS Mode', 'TPASS 計算方式'],
    '一般刷卡／TPASS 2.0+ 常客優惠（先計單程票價）': ['Pay-as-you-go / TPASS 2.0+ (Standard fare)', '通常IC／TPASS 2.0+（単程運賃で計算）'],
    'TPASS 月票（適用區間單程計 $0）': ['TPASS Monthly Pass ($0 in eligible zones)', 'TPASS 定期券（対象区間は $0）'],
    'TPASS 人數': ['TPASS', 'TPASS人数'],
    '全票人數': ['Adult', '大人人数'],
    '半票人數': ['Half', '小児・割引'],
    '★ 設為預設同行': ['★ Save as Default', '★ 既定に設定'],
    '📍 細緻時間軸節點（留白自動查表，輸入則手動覆寫）': ['📍 Itinerary Stops (Blank = auto fare, input = manual)', '📍 タイムライン地点（空欄は自動計算、入力は手動上書き）'],
    '💰 當日車資／費用：尚未填寫': ['💰 Daily Costs: Not set', '💰 当日の費用：未入力'],
    '💰 當日車資／費用：尚未填入金額或可試算站點': ['💰 Daily Costs: No fares entered yet', '💰 当日の費用：未入力'],
    '＋ 新增一個行程節點': ['+ Add Stop', '＋ スポットを追加'],
    '刪除這一天行程': ['Delete This Trip Plan', 'この行程を削除'],
    '時間': ['Time', '時刻'],
    '節點類型': ['Stop Type', '種別'],
    '地點 / 站名': ['Place / Station', '場所・駅名'],
    '交通工具（可點下方快捷鈕）': ['Transport (or tap preset)', '交通手段（下のボタンで入力可）'],
    '班次 / 車次（前晚查好可直接填）': ['Train / Schedule (optional)', '列車番号・時刻（任意）'],
    '車資手動覆寫（元，留白則自動試算）': ['Manual Fare Override (blank = auto)', '運賃手動入力（空欄で自動計算）'],
    '費用 / 門票餐飲（元）': ['Cost / Tickets & Food', '費用・飲食代'],
    '手動設 0': ['Set 0', '手動 0'],
    '留白（自動試算）': ['Clear (Auto)', '空欄（自動計算）'],
    '備註 / 補給提醒': ['Notes / Tips', 'メモ・補給情報'],
    '▲ 上移': ['▲ Up', '▲ 上へ'],
    '▼ 下移': ['▼ Down', '▼ 下へ'],
    '＋ 下方插入': ['+ Insert Below', '＋ 下に挿入'],
    '✕ 移除': ['✕ Remove', '✕ 削除'],
    '恢復自動試算': ['Reset to Auto', '自動計算に戻す'],
    '填入票價表': ['Edit Fare', '運賃を入力'],
    '🚆 去程交通': ['🚆 Outbound Transit', '🚆 行き交通'],
    '🥾 登山入口': ['🥾 Trailhead', '🥾 登山口'],
    '📍 沿途景點': ['📍 Waypoint / Spot', '📍 途中スポット'],
    '🏔️ 山頂展望': ['🏔️ Summit / Viewpoint', '🏔️ 山頂・展望'],
    '🍜 下山補給': ['🍜 Food / Rest', '🍜 食事・補給'],
    '🏠 回程交通': ['🏠 Return Transit', '🏠 帰り交通'],
    '🔔 不設提醒': ['🔔 No Reminder', '🔔 通知なし'],
    '🔔 提前 10 分鐘': ['🔔 10 min before', '🔔 10分前'],
    '🔔 提前 15 分鐘': ['🔔 15 min before', '🔔 15分前'],
    '🔔 提前 20 分鐘': ['🔔 20 min before', '🔔 20分前'],
    '🔔 提前 30 分鐘': ['🔔 30 min before', '🔔 30分前'],
    '🔔 提前 1 小時': ['🔔 1 hr before', '🔔 1時間前'],

    // 票價表 / 日曆 / 匯出 / 裝備 Modal
    '🎫 台鐵區間票價表（雙向共用）': ['🎫 TRA Segment Fare Table', '🎫 台鉄区間運賃表（双方向共通）'],
    '單程全票（元）': ['Adult One-Way', '大人片道'],
    '單程半票（元，留白=5折估）': ['Half Fare (blank = 50%)', '小児・割引（空欄=半額）'],
    '輸入全票': ['Adult fare', '大人運賃'],
    '留白=5折估': ['Blank = 50%', '空欄=半額'],
    '適用 TPASS 月票區間': ['TPASS Monthly Eligible', 'TPASS 定期券対象区間'],
    '本機已修改': ['Modified', '変更済'],
    '＋ 新增區間': ['+ Add Route', '＋ 区間追加'],
    '📤 匯出 JSON': ['📤 Export JSON', '📤 JSON書出'],
    '🔄 重讀檔案': ['🔄 Reload File', '🔄 再読込'],
    '儲存並套用': ['Save & Apply', '保存して適用'],
    '🔵 有記事 · 🟠 有預定行程': ['🔵 Notes · 🟠 Planned Trip', '🔵 記録あり · 🟠 予定あり'],
    '📥 匯出照片至手機相簿': ['📥 Export Photos to Device', '📥 写真を端末へ保存'],
    '本月照片': ['This Month', '今月の写真'],
    '自訂期間': ['Date Range', '期間指定'],
    '全部照片': ['All Photos', 'すべて'],
    '開始日期': ['Start Date', '開始日'],
    '結束日期': ['End Date', '終了日'],
    '只匯出「尚未存入手機」的照片（避免重複）': ['Only export photos not yet saved to device', '端末に未保存の写真のみ書き出す'],
    '目前沒有需要匯出的照片': ['No photos to export', '書き出す写真はありません'],
    '🎒 單日輕裝隨身檢查清單': ['🎒 Day-Hike Packing Checklist', '🎒 日帰り持ち物チェックリスト'],
    '＋ 新增自訂裝備': ['+ Add Custom Item', '＋ 項目を追加'],
    '🔄 全部重置': ['🔄 Reset All', '🔄 リセット'],
    '關閉預覽': ['Close Preview', 'プレビューを閉じる'],

    // 旅遊記事表單
    '一般': ['Normal', '通常'],
    '框選': ['Frame', '枠あり'],
    '輸入重點標題': ['Enter title', 'タイトルを入力'],
    '地點 / 景點': ['Location / Spot', '場所・スポット'],
    '自動偵測中或手動輸入...': ['Auto-detecting or type location...', '現在地を取得中、または入力...'],
    '正在偵測目前位置...': ['Detecting current location...', '現在地を取得中...'],
    '例如：礁溪、台北101': ['e.g., Taipei 101', '例：台北101'],
    '行程 / 相簿': ['Trip / Album', '行程・アルバム'],
    '例如：2027 春節出遊': ['e.g., 2027 Spring Trip', '例：2027年 春節旅行'],
    '類別': ['Category', 'カテゴリ'],
    '景點': ['Sightseeing', '観光'],
    '美食': ['Food', 'グルメ'],
    '交通': ['Transit', '交通'],
    '街景': ['Street', '街並み'],
    '工作/測試': ['Work / Test', '仕事・テスト'],
    '備忘錄：記錄當下重點或心得...': ['Memo: notes or thoughts...', 'メモ：気づきや感想を記録...'],
    '尚未加入照片': ['No photos added yet', '写真はまだありません'],
    '🖼️ 相簿加入': ['🖼️ From Album', '🖼️ アルバム'],
    '可點下方「📷」連續拍照，或點「🖼️ 相簿加入」一次選多張照片；每張照片右上角皆可單獨移除。': [
        'Tap "📷" below to shoot or "From Album" to add multiple photos. Each photo can be removed individually.',
        '下の「📷」で撮影、または「アルバム」から複数追加できます。写真は個別に削除可能です。'
    ],
    '📲 存入手機相簿': ['📲 Save to Photos', '📲 写真に保存'],
    '刪除此筆紀錄': ['Delete This Record', 'この記録を削除'],
    '旅遊記事': ['Travel Note', '旅行メモ'],
    '未命名記事': ['Untitled Note', '無題のメモ'],

    // 發票模組
    '發票紀錄': ['Invoices', '領収書記録'],
    '搜尋發票號碼、店家、統編或備註...': ['Search invoice no., store, tax ID, or memo...', '番号・店舗・統一番号・メモを検索...'],
    '總發票': ['Total Count', '合計枚数'],
    '張': ['pcs', '枚'],
    '總金額': ['Total Amount', '合計金額'],
    '元': ['TWD', '元'],
    '開獎日 -': ['Draw Date -', '抽選日 -'],
    '全部': ['All', 'すべて'],
    '電子發票': ['E-Invoice', '電子領収書'],
    '紙本發票': ['Paper', '紙の領収書'],
    '傳統發票': ['Paper Invoice', '紙の領収書'],
    '紙本': ['Paper', '紙'],
    '本期': ['Current', '今期'],
    '掃碼': ['Scan', 'スキャン'],
    '發票號碼登錄': ['Log Invoice', '領収書を登録'],
    '🔍 掃描並直接儲存': ['🔍 Scan & Auto-Save', '🔍 スキャンして保存'],
    '📷 拍發票存底': ['📷 Snap Photo', '📷 写真を撮影'],
    '輸入發票號碼 (例 AB12345678)': ['Invoice No. (e.g. AB12345678)', '領収書番号 (例 AB12345678)'],
    '發票種類': ['Invoice Type', '種類'],
    '開立日期': ['Issue Date', '発行日'],
    '金額（選填）': ['Amount (optional)', '金額（任意）'],
    '例如：250': ['e.g., 250', '例：250'],
    '店家 / 備忘': ['Store / Label', '店舗・メモ'],
    '例如：7-ELEVEN 汐止店': ['e.g., 7-ELEVEN', '例：セブン-イレブン'],
    '備註：品項、用途或報帳說明...': ['Memo: items or expense details...', '備考：品目や用途など...'],
    '發票照片預覽（選填）': ['Invoice Photo Preview (optional)', '領収書写真プレビュー（任意）'],
    '刪除此筆發票': ['Delete Invoice', 'この領収書を削除'],
    '未填號碼': ['No number', '番号未入力'],
    '未填店家': ['Unknown store', '店舗未入力'],
    '找不到符合條件的發票紀錄': ['No matching invoices found', '一致する領収書が見つかりません'],
    '點擊下方「＋新增」或「📷 掃碼」開始登錄': ['Tap "+ Add" or "Scan" below to log an invoice', '下の「＋追加」または「スキャン」から登録してください'],
    '單獨框住「左側 QR」或條碼': ['Frame Left QR or Barcode', '左側の QR またはバーコードに合わせる'],
    '請拉近只框住左側單一 QR Code，掃描成功將自動儲存': ['Zoom in on the left QR code only; saves automatically on scan', '左側の QR コードだけを枠内に収めると自動で保存されます'],

    // 共用相機
    '框框：開': ['Frame: On', '枠：オン'],
    '框框：關': ['Frame: Off', '枠：オフ'],
    '壓印框線：開': ['Stamp Frame: On', '枠を焼付：オン'],
    '壓印框線：關': ['Stamp Frame: Off', '枠を焼付：オフ'],
    '鎖定位置': ['Lock Box', '位置を固定'],
    '已鎖定': ['Locked', '固定中'],
    '拖曳移動 · 右下角縮放': ['Drag to move · Corner to resize', 'ドラッグで移動・右下でサイズ変更'],
    '🔒 已鎖定位置': ['🔒 Position Locked', '🔒 位置を固定中'],
    '重設框框': ['Reset Box', '枠をリセット']
};

const WEEKDAY_EN = { '日': 'Sun', '一': 'Mon', '二': 'Tue', '三': 'Wed', '四': 'Thu', '五': 'Fri', '六': 'Sat' };
const WEEKDAY_JA = { '日': '日', '一': '月', '二': '火', '三': '水', '四': '木', '五': '金', '六': '土' };
const MONTH_EN = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad2 = (n) => String(n).padStart(2, '0');

// 動態格式與單位轉換規則（僅比對完整 UI 格式，不影響使用者輸入的地點或備註）
const UI_PATTERNS = [
    {
        re: /^(\d{4})年(\d{1,2})月(\d{1,2})日\s*-\s*(\d{4})年(\d{1,2})月(\d{1,2})日$/,
        en: (m) => `${m[1]}/${pad2(m[2])}/${pad2(m[3])} - ${m[4]}/${pad2(m[5])}/${pad2(m[6])}`,
        ja: (m) => m[0]
    },
    {
        re: /^(\d{4})年(\d{1,2})月(\d{1,2})日\s*\(週([日一二三四五六])\)$/,
        en: (m) => `${m[1]}/${pad2(m[2])}/${pad2(m[3])} (${WEEKDAY_EN[m[4]]})`,
        ja: (m) => `${m[1]}年${m[2]}月${m[3]}日 (${WEEKDAY_JA[m[4]]})`
    },
    {
        re: /^(\d{4})年(\d{1,2})月(\d{1,2})日\s*\(週([日一二三四五六])\)\s*尚無出旅規劃或記事$/,
        en: (m) => `No plans or notes on ${m[1]}/${pad2(m[2])}/${pad2(m[3])} (${WEEKDAY_EN[m[4]]})`,
        ja: (m) => `${m[1]}年${m[2]}月${m[3]}日 (${WEEKDAY_JA[m[4]]}) の予定・メモはありません`
    },
    {
        re: /^(\d{4})年(\d{1,2})月$/,
        en: (m) => `${MONTH_EN[Number(m[2])] || m[2]} ${m[1]}`,
        ja: (m) => m[0]
    },
    {
        re: /^(\d{1,2})月$/,
        en: (m) => MONTH_EN[Number(m[1])] || m[0],
        ja: (m) => m[0]
    },
    {
        re: /^(\d{2,3})年(\d{2})-(\d{2})月$/,
        en: (m) => `${MONTH_EN[Number(m[2])]}-${MONTH_EN[Number(m[3])]} ${Number(m[1]) + 1911}`,
        ja: (m) => `${Number(m[1]) + 1911}年${m[2]}-${m[3]}月`
    },
    {
        re: /^(\d{2,3})年(\d{2})-(\d{2})月\s*目前沒有發票紀錄$/,
        en: (m) => `No invoices for ${MONTH_EN[Number(m[2])]}-${MONTH_EN[Number(m[3])]} ${Number(m[1]) + 1911}`,
        ja: (m) => `${Number(m[1]) + 1911}年${m[2]}-${m[3]}月の領収書はありません`
    },
    {
        re: /^開獎日\s+(.+)$/,
        en: (m) => `Draw Date ${m[1]}`,
        ja: (m) => `抽選日 ${m[1]}`
    },
    {
        re: /^統編：(\d{8})$/,
        en: (m) => `Tax ID: ${m[1]}`,
        ja: (m) => `統一番号：${m[1]}`
    },
    {
        re: /^(\d+)\s*天$/,
        en: (m) => `${m[1]} ${Number(m[1]) === 1 ? 'day' : 'days'}`,
        ja: (m) => `${m[1]} 日`
    },
    {
        re: /^(\d+)\s*處$/,
        en: (m) => `${m[1]} ${Number(m[1]) === 1 ? 'place' : 'places'}`,
        ja: (m) => `${m[1]} か所`
    },
    {
        re: /^(\d+)\s*趟$/,
        en: (m) => `${m[1]} ${Number(m[1]) === 1 ? 'trip' : 'trips'}`,
        ja: (m) => `${m[1]} 件`
    },
    {
        re: /^(\d+)\s*\/\s*(\d+)\s*站$/,
        en: (m) => `${m[1]} / ${m[2]} stops`,
        ja: (m) => `${m[1]} / ${m[2]} 地点`
    },
    {
        re: /^(\d+)\s*\/\s*(\d+)\s*項$/,
        en: (m) => `${m[1]} / ${m[2]}`,
        ja: (m) => `${m[1]} / ${m[2]} 件`
    },
    {
        re: /^(\d+)\s*筆記事$/,
        en: (m) => `${m[1]} ${Number(m[1]) === 1 ? 'note' : 'notes'}`,
        ja: (m) => `${m[1]} 件のメモ`
    },
    {
        re: /^(\d+)\s*地點$/,
        en: (m) => `${m[1]} ${Number(m[1]) === 1 ? 'place' : 'places'}`,
        ja: (m) => `${m[1]} 地点`
    },
    {
        re: /^(\d+)\s*站行程$/,
        en: (m) => `${m[1]} stops`,
        ja: (m) => `${m[1]} 地点`
    },
    {
        re: /^(\d+)\/(\d+)\s*站\s*([▾▸])$/,
        en: (m) => `${m[1]}/${m[2]} ${m[3]}`,
        ja: (m) => `${m[1]}/${m[2]} 地点 ${m[3]}`
    },
    {
        re: /^已選\s*(\d+)\s*筆$/,
        en: (m) => `${m[1]} selected`,
        ja: (m) => `${m[1]} 件選択中`
    },
    {
        re: /^已用\s+([\d.]+\s*MB\s*\([\d.]+%\))(?:\s*·\s*離線)?$/,
        en: (m) => `Used ${m[1]}${m[0].includes('離線') ? ' · Offline' : ''}`,
        ja: (m) => `使用済 ${m[1]}${m[0].includes('離線') ? ' · オフライン' : ''}`
    },
    {
        re: /^⚠️ 空間即將用盡（剩餘\s*([\d.]+)\s*MB）$/,
        en: (m) => `⚠️ Low storage (${m[1]} MB left)`,
        ja: (m) => `⚠️ 容量不足（残り ${m[1]} MB）`
    },
    {
        re: /^已完成\s*(\d+)\s*\/\s*(\d+)\s*項$/,
        en: (m) => `Completed ${m[1]} / ${m[2]}`,
        ja: (m) => `完了 ${m[1]} / ${m[2]} 件`
    },
    {
        re: /^待填票價表（(\d+)\s*站）$/,
        en: (m) => `${m[1]} fare(s) missing`,
        ja: (m) => `運賃未入力（${m[1]}区間）`
    },
    {
        re: /^車資\s*\$([\d,]+)\s*·\s*共\s*\$([\d,]+)$/,
        en: (m) => `Transit $${m[1]} · Total $${m[2]}`,
        ja: (m) => `交通費 $${m[1]} · 合計 $${m[2]}`
    },
    {
        re: /^第\s*(\d+)\s*站$/,
        en: (m) => `Stop ${m[1]}`,
        ja: (m) => `第 ${m[1]} 地点`
    },
    {
        re: /^已加入\s*(\d+)\s*張照片$/,
        en: (m) => `${m[1]} ${Number(m[1]) === 1 ? 'photo' : 'photos'} added`,
        ja: (m) => `${m[1]} 枚の写真を追加済`
    },
    {
        re: /^📲 存入手機相簿（共\s*(\d+)\s*張）$/,
        en: (m) => `📲 Save to Photos (${m[1]})`,
        ja: (m) => `📲 写真に保存（計 ${m[1]} 枚）`
    },
    {
        re: /^✓ 已存入手機（點此可再次存入全部\s*(\d+)\s*張）$/,
        en: (m) => `✓ Saved (Tap to save all ${m[1]} again)`,
        ja: (m) => `✓ 保存済（タップで全 ${m[1]} 枚を再保存）`
    },
    {
        re: /^(\d+)張$/,
        en: (m) => `${m[1]}`,
        ja: (m) => `${m[1]}枚`
    },
    {
        re: /^此範圍共\s*(\d+)\s*張，尚有\s*(\d+)\s*張未存入手機$/,
        en: (m) => `${m[1]} total, ${m[2]} not yet saved to device`,
        ja: (m) => `対象 ${m[1]} 枚中、未保存 ${m[2]} 枚`
    },
    {
        re: /^此範圍共可匯出\s*(\d+)\s*張照片$/,
        en: (m) => `${m[1]} photo(s) ready to export`,
        ja: (m) => `合計 ${m[1]} 枚を書き出し可能`
    }
];

const SKIP_SELECTOR = 'script, style, code, textarea, .record-meta, .tl-plan-note, .tl-stop-note';
const ORIGINAL_TEXT = new WeakMap();
const ORIGINAL_ATTRS = new WeakMap();

let currentLang = 'zh-TW';
let observer = null;
let isTranslating = false;

function translateText(raw, parentEl = null) {
    if (!raw || currentLang === 'zh-TW') return raw;
    const parts = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!parts) return raw;
    const [, lead, core, trail] = parts;
    if (!core) return raw;

    const langIdx = currentLang === 'en' ? 0 : 1;

    // 1. 日曆單字星期（只在 .cal-weekdays 內套用）
    if (parentEl && parentEl.closest && parentEl.closest('.cal-weekdays') && WEEKDAY_EN[core]) {
        const w = currentLang === 'en' ? WEEKDAY_EN[core] : WEEKDAY_JA[core];
        return `${lead}${w}${trail}`;
    }

    // 2. 固定介面文字精準比對
    if (UI_MAP[core]) {
        return `${lead}${UI_MAP[core][langIdx]}${trail}`;
    }

    // 3. 動態日期／數量／單位格式比對
    for (const rule of UI_PATTERNS) {
        const m = core.match(rule.re);
        if (m) {
            const out = currentLang === 'en' ? rule.en(m) : rule.ja(m);
            return `${lead}${out}${trail}`;
        }
    }

    return raw;
}

function translateTextNode(node, isExternalChange = false) {
    if (!node || node.nodeType !== 3) return;
    const parent = node.parentElement;
    if (parent && parent.closest && parent.closest(SKIP_SELECTOR)) return;

    if (isExternalChange || !ORIGINAL_TEXT.has(node)) {
        if (currentLang === 'zh-TW' && !ORIGINAL_TEXT.has(node)) return;
        ORIGINAL_TEXT.set(node, node.nodeValue);
    }

    const orig = ORIGINAL_TEXT.get(node);
    const next = currentLang === 'zh-TW' ? orig : translateText(orig, parent);
    if (node.nodeValue !== next) {
        node.nodeValue = next;
    }
}

function translateAttributes(el) {
    if (!el || el.nodeType !== 1) return;
    for (const attr of ['placeholder', 'title']) {
        if (!el.hasAttribute(attr)) continue;
        let map = ORIGINAL_ATTRS.get(el);
        if (!map) {
            if (currentLang === 'zh-TW') continue;
            map = {};
            ORIGINAL_ATTRS.set(el, map);
        }
        if (map[attr] === undefined) {
            map[attr] = el.getAttribute(attr);
        }
        const orig = map[attr];
        const next = currentLang === 'zh-TW' ? orig : translateText(orig, el);
        if (el.getAttribute(attr) !== next) {
            el.setAttribute(attr, next);
        }
    }
}

function walkAndTranslate(node) {
    if (!node) return;
    if (node.nodeType === 3) {
        translateTextNode(node);
        return;
    }
    if (node.nodeType !== 1) return;
    if (node.matches && node.matches(SKIP_SELECTOR)) return;
    translateAttributes(node);
    let child = node.firstChild;
    while (child) {
        walkAndTranslate(child);
        child = child.nextSibling;
    }
}

function runMuted(fn) {
    isTranslating = true;
    try {
        fn();
    } finally {
        if (observer) observer.takeRecords();
        isTranslating = false;
    }
}

export function applyDomI18n(root = document.body) {
    if (!root) return;
    runMuted(() => walkAndTranslate(root));
}

function ensureObserver() {
    if (observer || typeof MutationObserver === 'undefined') return;
    const attach = () => {
        if (observer || !document.body) return;
        observer = new MutationObserver((mutations) => {
            if (isTranslating) return;
            runMuted(() => {
                for (const m of mutations) {
                    if (m.type === 'characterData') {
                        translateTextNode(m.target, true);
                    } else if (m.type === 'childList') {
                        m.addedNodes.forEach((n) => walkAndTranslate(n));
                    }
                }
            });
        });
        observer.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true
        });
        if (currentLang !== 'zh-TW') {
            applyDomI18n(document.body);
        }
    };
    if (document.body) attach();
    else window.addEventListener('DOMContentLoaded', attach, { once: true });
}

export function setLanguage(lang) {
    currentLang = DICT[lang] ? lang : 'zh-TW';
    ensureObserver();
    if (document.body) applyDomI18n(document.body);
}

export function getLanguage() {
    return currentLang;
}

export function t(key, fallback = key, vars = null) {
    const raw = (DICT[currentLang] && DICT[currentLang][key] !== undefined)
        ? DICT[currentLang][key]
        : (DICT['zh-TW'][key] !== undefined ? DICT['zh-TW'][key] : fallback);
    if (!vars) return raw;
    return String(raw).replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ''));
}