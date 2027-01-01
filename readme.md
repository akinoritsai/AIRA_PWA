\# AIRA\_PWA 維護與擴充備忘錄



個人多模組 Progressive Web App（PWA），支援離線快取、旅遊紀錄、發票管理與本機人臉辨識簽到。



\- \*\*GitHub 儲存庫\*\*：`https://github.com/akinoritsai/AIRA\_PWA`

\- \*\*手機測試網址（GitHub Pages）\*\*：`https://akinoritsai.github.io/AIRA\_PWA/`

&#x20; > 在電腦端 `AIRA\_PWA` 左上角點選 QR 圖示，即可用 iPhone 相機掃描開啟。



\---



\## 一、快速認識專案地圖（4 個關鍵入口檔）



以後打開專案，不用一次看全部檔案，只要先記住這 4 個地方：



1\. \*\*`index.html`\*\*：網頁外殼、版面結構與全域彈窗（如 QR Code 彈窗）。

2\. \*\*`core/router.js`\*\*：總機，負責決定點選選單或底部導覽列時要切換到哪一個模組的 `index.js`。

3\. \*\*`serviceworker.js`\*\*：離線快取管家。裡面的 \*\*`APP\_SHELL`\*\* 陣列列出所有離線必須快取的檔案。

4\. \*\*`modules/<功能名稱>/index.js`\*\*：各功能的獨立房間（想改旅遊、發票或人臉辨識，直接進對應資料夾修改即可）。



\---



\## 二、資料夾結構說明



```text

AIRA\_PWA/

├─ index.html                 # 主畫面外殼

├─ manifest.json              # PWA 安裝設定（名稱、圖示）

├─ serviceworker.js           # 離線快取清單 (APP\_SHELL)

├─ serviceworker-version.json # 快取版號紀錄檔

├─ update-sw-version.ps1      # 建置前自動累加快取版號的腳本

├─ core/                      # 共用核心（底層能力）

│  ├─ config.js               # 全域設定與模組清單

│  ├─ router.js               # 頁面切換路由

│  ├─ auth.js                 # 權限與登入預留

│  ├─ storage.js              # 本機儲存工具

│  ├─ i18n.js                 # 多語系翻譯

│  ├─ icons.js                # 共用 SVG 圖示

│  ├─ media/                  # 相機與媒體挑選 (camera.js, media.js)

│  └─ settings/               # 統一設定邏輯 (settings.js)

├─ modules/                   # 業務功能模組（各模組獨立）

│  ├─ travel-log/             # 旅遊紀錄

│  ├─ invoice-log/            # 發票管理

│  ├─ face-recognition/       # 人臉辨識簽到與名單

│  ├─ notifications/          # 通知訊息

│  ├─ settings/               # 設定畫面

│  ├─ module-manager/         # 模組開關管理

│  └─ account-push/           # 帳號與推播

├─ Models/

│  ├─ human/                  # 【勿動】人臉辨識 ML 模型權重檔

│  └─ (FaceRecognition/Invoice/System/Travel) # 後端 Model 分類資料夾

├─ Controllers/               # 後端 Web API Controller 分類資料夾

├─ icons/                     # App 圖示

└─ data/                      # 預留存放靜態 JSON 或備份資料（目前為空）

