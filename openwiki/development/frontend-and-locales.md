---
type: development
title: 前端、站點設定與多語言開發
description: 靜態 SPA 如何讀取 bootstrap、切換頁面與語言、套用站點品牌，並透過檢查維持 zh-TW 與 en-US 合約一致。
tags: [frontend, spa, localization, branding, development]
verified:
  - by: openwiki/0.9.0
    at: 2026-11-25T14:23:39.545Z
sources:
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-4f36985a3b2374df173c3ae4
    resource: repo://public/assets/app.js
  - id: openwiki-source-d85db9feecf57beff619c54b
    resource: repo://public/index.html
  - id: openwiki-source-f5ef6f95bf9d9666910ccee5
    resource: repo://public/locales/en-US/admin/settings/pterodactyl/pterodactyl.json
  - id: openwiki-source-b6e0b62053e8d546d4affa75
    resource: repo://public/locales/en-US/dash/dashboard.json
  - id: openwiki-source-fea5c6b6bdf7b2fb894c5413
    resource: repo://public/locales/zh-TW/admin/settings/pterodactyl/pterodactyl.json
  - id: openwiki-source-88d41bf83405c2495b7c8666
    resource: repo://public/locales/zh-TW/dash/dashboard.json
  - id: openwiki-source-035bd87851aea3b606512615
    resource: repo://scripts/check.js
  - id: openwiki-source-1e230fa0c6b868fa6e3db5f8
    resource: repo://tests/branding-settings.test.js
generated: { by: "codex", at: "2026-11-25T14:27:16.943Z" }
---

# 前端、站點設定與多語言開發

前端由 `public/index.html` 載入本地 CSS、SweetAlert2、`brand.js` 與 `app.js`。後端提供同一份 HTML 給 SPA 頁面，沒有前端打包或轉譯步驟。修改 JS/CSS 後也要留意 HTML 中的資產版本 query，避免瀏覽器沿用快取。

## Bootstrap 與頁面請求

`refreshBootstrap()` 以 `no-store` 取得 `/api/bootstrap`，內容包含可公開的站點設定、目前使用者、資源、語言清單、價格與 session 的 CSRF token。初始面板密碼不在這份資料中，必須由另外的本人專用 endpoint 取得。

`app.js` 保存頁面狀態並以 History API 切換路徑；`navigate()` 更新網址後呼叫 `render()`，瀏覽器返回／前進也有 `popstate` 處理。頁面渲染或導覽特效不是授權邊界：後端依然要檢查 session、使用者歸屬與管理員資格。

Root 管理員登入後，若儀表板網址帶有 `review-panel-profile=1`，前端移除該參數並讀取本人面板帳號的建議值。有差異才顯示可關閉的雙語對話框，提供面板連結和可選取的建議值。重新整理儀表板時不會再次彈出。

共用 `api()` helper 在需要時設定 JSON content type，對寫入加入 bootstrap 中的 `x-csrf-token`，GET 使用 `no-store`。收到 401 時清空前端使用者狀態並切回登入頁；其他失敗經 `localizeApiMessage()` 轉譯後拋出，交由頁面或對話框處理。

## 語言選擇與載入

初次 bootstrap 的語言優先序是：使用者資料庫偏好、`localStorage` 的 `dash.language`、站點 `default_language`，最後 `zh-TW`。`loadLocale()` 將選擇記入 localStorage、套用翻譯與 HTML 語言／方向；使用者從介面切換時，登入狀態下會另外呼叫 `/api/preferences` 保存帳號偏好。

標準語言包位於 `public/locales/<code>/`，包含一個 `manifest.json` 與按功能拆分的 JSON。`loadLocaleBundle()` 先載入 manifest，可遞迴合併 fallback，再載入 manifest 列出的檔案；循環 fallback 會被截斷。載入失敗時另有舊式單檔 JSON 相容路徑。載入結果有快取與完整性檢查，未完整的 bundle 不會一直卡在失敗快取內。

後端 `listLanguages()` 掃描語言目錄與舊式 JSON，將 code、名稱與方向加入 bootstrap。新增語言除了提供檔案，也要確認 manifest 可被發現，且前端實際用得到完整內容。

## 新增或調整 UI 文字

1. 在適當的 `zh-TW` JSON 加入語意明確的 key，並在 `en-US` 的對應檔案加入相同 key。
2. 新增檔案時，同步調整兩份 manifest 的 `files`；維持相同插值名稱，例如 `{name}`。
3. 在頁面用 `t('feature.key')`，後端錯誤則檢查 `localizeApiMessage()` 與 errors 語言檔的映射；不要只翻譯畫面標題。
4. 執行 `npm run check`，再實際切換語言檢查對話框、登入錯誤、載入畫面與窄螢幕排版。

`scripts/check.js` 遞迴檢查應用 JS 語法與 JSON，並比對兩個內建語言的 manifest 檔案清單、合併後的 key、插值變數及 `app.js` 中直接以字串呼叫的 `t()` key。動態組合的 key、文字是否仍硬編碼與翻譯語意正確性，仍需人工確認。

完整結構與命名方式見 [Locale Packs](../../public/locales/README.md)。

## 站點品牌與主題

站點設定從資料庫的 `config` 經 `serializeConfig()` 送到前端，`applyDashboardConfig()` 依目前主題套用配色與各區塊 CSS 變數。主題選擇保存在 `dash.theme`。`brand.js` 決定圖示與標頭資產的解析方式；修改後台儲存路徑時，需同時確認頁首、sidebar 與初始載入畫面。

`tests/branding-settings.test.js` 驗證舊預設品牌路徑只遷移一次，以及之後使用者儲存的路徑保持原值；另一項測試檢查品牌 resolver 尊重已儲存的 icon/header。不要把特定歷史預設路徑的遷移邏輯擴大成持續改寫自訂設定。

## 面板設定提示

管理員面板設定頁顯示實際 provider、URL、已遮罩金鑰狀態及目錄數量。取得 Application API Key 的說明在 zh-TW／en-US 都改為執行 `npm run environment:panel`，不再引導分別手填 Pterodactyl／Pelican 環境欄位。這是管理員的主機操作指引，API key 本身不會由前端修改或顯示。修改指引時同步更新兩個語言包，並更新 HTML 中 app.js 的版本 query。

## 延伸與驗證邊界

新增完整功能通常需一起調整 `src/api.js` 的資料合約、`app.js` 的頁面與事件、兩種語言以及必要的後端權限檢查。`npm run check` 能驗證語法與部分語言合約，不會開啟瀏覽器，也不會證明手機版、鍵盤操作或 live Discord 登入可用。

相關主題：[專案導覽](../quickstart.md)、[登入流程](../workflows/identity-and-panel-accounts.md)、[維護與測試](../operations/setup-testing-and-wiki.md)。
