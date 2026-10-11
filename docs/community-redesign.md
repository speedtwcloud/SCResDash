# SpeedCloud 社群風改版

> 此文記錄改版當時的實作與本機驗證結果。文中的 `tmp/community-qa/` 腳本、截圖及 JSON 證據沒有納入版本庫；目前 checkout 不一定能直接重跑這些檢查。現行專案驗證命令請見 [README](../README.md)。

全站採用使用者提供的笑臉雲朵品牌素材。登入主視覺、儀表板、使用者表單和管理後台共用藍色／深藍灰／柔白的圓潤介面，支援深淺色與繁中／英文。

## 實作

- `public/assets/community.css` 為既有結構上的全站視覺層；原本的頁面、表單和操作事件維持相容。
- `public/assets/brand.js` 集中處理內建舊圖對應、新品牌素材與透明背景的字色對比。保留自訂素材 URL；原始 SVG／PNG 未修改。
- `public/assets/app.js` 新增登入／社群區塊、手機伺服器卡片、動畫生命週期、鍵盤選單及表單分組。
- 中英文新增 `community.json`，由各語言 manifest 最後載入。介面語言同步設定 HTML 的 `lang`／`dir`。
- API、資料庫結構和權限保持不變。`.env` 與正式資料庫未改動。

## 操作修正

- 資源摘要內容相同時保留原按鈕節點，修正輸入框失焦後第一次點擊建立／擴充按鈕無效。
- 手機選單限制焦點、跳過隱藏控制項，支援 Tab、Shift+Tab、Escape 與明確關閉按鈕；登入失效會清除焦點限制。
- 未知頁面先正規化網址，再載入儀表板，避免停留在載入畫面。
- 翻譯變數採單次 callback 取代，使用者名稱中的 `$&`、`$$` 或大括號不再被當成替換語法。
- 語言包不使用 HTTP 舊快取；JSON 解析失敗不會清空整份翻譯。未完整載入的 bundle 不留在記憶體快取，會重試並使用完整備用語言；所有語言都失敗時顯示可重試的提示。
- 更新靜態資源版本並提高輸入框提示文字對比。

## 驗證紀錄

驗證使用 `tmp/community-qa/` 的隔離 SQLite、開發登入與 Pterodactyl mock。外部整合憑證及 URL 全部覆寫，對外請求被阻擋。

- API：48 項通過，涵蓋登入／CSRF、伺服器操作、資源費用、兌換與管理表單。
- 介面操作：44 項通過，包含首次點擊、手機管理／繼承、鍵盤焦點、空資料與失敗重試。
- 視覺掃描：65 組頁面與尺寸檢查通過，沒有整頁橫向溢出、破圖或非預期瀏覽器錯誤。
- 額外狀態：11 項通過，涵蓋 360／390px 雙語登入首屏、主題／品牌對比、自訂圖片、減少動態、長名稱及選單開啟時登入失效。
- 翻譯插值：4 項回歸檢查通過，包含特殊字元、重複變數、非遞迴替換和數值零。
- 語系載入：6 項回歸檢查通過；實際預熱舊 HTTP 快取、HTML／錯誤 JSON、完整備用語言及全部失敗後重試均恢復正常。77 個登入／側欄／社群翻譯鍵和表單 placeholder 均未出現原始 key。
- 語法：`node --check` 驗證伺服器與前端腳本；`npm run check` 已擴充為同樣範圍。

可重跑腳本、JSON 證據與截圖位於 `tmp/community-qa/`。瀏覽器腳本使用此工作環境內建的 Playwright 路徑。

## 畫面

- 登入：`tmp/community-qa/screenshots/login-desktop.png`、`login-mobile.png`
- 儀表板：`dashboard-desktop.png`、`dashboard-mobile.png`、`dashboard-light.png`
- 建立伺服器：`create-desktop.png`、`create-mobile.png`
- 資源／兌換：`resources-desktop.png`、`redeem-desktop.png`、`redeem-mobile.png`
- 管理後台：`admin-desktop.png`、`admin-users-mobile.png`

真實 Discord OAuth、社群檢查、Bot 和 Pterodactyl 服務未在 mock 驗證中呼叫；未執行部署。
