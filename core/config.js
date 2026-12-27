// core/config.js - 模組清單單一來源（新增正式模組只需在這裡加一筆）
export const MODULES = [
    {
        id: 'travel-log',
        name: '旅遊',
        desc: '出旅足跡、行程時間軸、地點與隨手記事',
        iconKey: 'map',
        accent: '#0284c7',
        category: 'feature',
        canDisable: true,
        defaultEnabled: true,
        enabled: true,
        entry: '../modules/travel-log/index.js'
    },
    {
        id: 'invoice-log',
        name: '發票',
        desc: '讀取電子發票／傳統發票號碼、拍照與本機存檔',
        iconKey: 'receipt',
        accent: '#2563eb',
        category: 'feature',
        canDisable: true,
        defaultEnabled: true,
        enabled: true,
        entry: '../modules/invoice-log/index.js'
    },
    {
        id: 'face-recognition',
        name: '人臉辨識',
        desc: '上下班刷卡、會議參加簽到與人員特徵名單',
        iconKey: 'userCheck',
        category: 'feature',
        enabledByDefault: true
    },
    {
        id: 'module-manager',
        name: '模組管理',
        desc: '管理已內建功能模組的啟用狀態與自訂顯示名稱',
        iconKey: 'grid',
        accent: '#0f172a',
        category: 'system',
        canDisable: false,
        defaultEnabled: true,
        enabled: true,
        entry: '../modules/module-manager/index.js'
    },
    {
        id: 'settings',
        name: '設定',
        desc: '語系、字體大小、品牌識別與設定備份還原',
        iconKey: 'sliders',
        accent: '#0f172a',
        category: 'system',
        canDisable: false,
        defaultEnabled: true,
        enabled: true,
        entry: '../modules/settings/index.js'
    }
];