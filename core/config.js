// core/config.js - 模組清單單一來源（新增正式模組只需在這裡加一筆）
export const MODULES = [
    {
        id: 'travel-log',
        name: '旅遊',
        desc: '出旅足跡、行程時間軸、地點與隨手記事',
        icon: '🗺️',
        tileTheme: 'platinum',
        enabled: true,
        entry: '../modules/travel-log/index.js'
    },
    {
        id: 'invoice-log',
        name: '發票',
        desc: '讀取電子發票／傳統發票號碼、拍照與本機存檔',
        icon: '🧾',
        tileTheme: 'sky',
        enabled: true,
        entry: '../modules/invoice-log/index.js'
    },
    {
        id: 'settings',
        name: '設定',
        desc: '字體大小、語系、模組名稱、App 圖示與登入方式',
        icon: '⚙️',
        tileTheme: 'sapphire',
        enabled: true,
        entry: '../modules/settings/index.js'
    }
];