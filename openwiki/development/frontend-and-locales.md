---
type: development
title: 前端、分區設計與多語言開發
description: 依路由區分會員與管理員的視覺和操作，追查主題、語言、品牌及隔離預覽的驗收入口。
tags: [frontend, design, admin, themes, localization]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-16T13:36:18.076Z
sources:
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-ca9eabc24825e6ff0edc2967
    resource: repo://DESIGN.md
  - id: openwiki-source-4a6f16f8db2a4b8f05b173e7
    resource: repo://docs/ai/workflow.md
  - id: openwiki-source-cc5abd187cb86d9bc064190b
    resource: repo://docs/PLUGINS.md
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-4f36985a3b2374df173c3ae4
    resource: repo://public/assets/app.js
  - id: openwiki-source-2aa8e1d4ccb563b3e93c5736
    resource: repo://public/assets/styles.css
  - id: openwiki-source-d85db9feecf57beff619c54b
    resource: repo://public/index.html
  - id: openwiki-source-f5ef6f95bf9d9666910ccee5
    resource: repo://public/locales/en-US/admin/settings/pterodactyl/pterodactyl.json
  - id: openwiki-source-fea5c6b6bdf7b2fb894c5413
    resource: repo://public/locales/zh-TW/admin/settings/pterodactyl/pterodactyl.json
  - id: openwiki-source-035bd87851aea3b606512615
    resource: repo://scripts/check.js
  - id: openwiki-source-cd3e45085ed62ffbd4f86662
    resource: repo://src/api.js
  - id: openwiki-source-a4f5cf3b968431b367b0ab3f
    resource: repo://src/server.js
  - id: openwiki-source-2f2b5a5f16a4c394d5a04abd
    resource: repo://src/services/plugins.js
  - id: openwiki-source-b65fbe92a252b66045c213af
    resource: repo://src/themes/speedcloud/orbit-menu.css
  - id: openwiki-source-7540f563f334ec7119ff4cda
    resource: repo://src/themes/speedcloud/theme.js
  - id: openwiki-source-1e230fa0c6b868fa6e3db5f8
    resource: repo://tests/branding-settings.test.js
generated: { by: "claude-code", at: "2026-12-17T08:27:48.528Z" }
---

# 前端、分區設計與多語言開發

Dash 直接提供靜態 SPA，沒有前端編譯步驟。`src/server.js` 的 `sendIndex` 以 `public/index.html` 為範本，插入站點主題的品牌、樣式及腳本。共用層載入 SweetAlert2、`brand.js`、基本主題與 `app.js`。變更資產時要檢查實際載入網址及版本。

## 使用者區域與管理員控制台

[分區設計規範](../../DESIGN.md#分區設計規範)依路由與任務區分兩套設計。同一位管理員回到 `/dashboard` 時，仍看到會員介面。同區用途相同的元件共用外觀、操作方式及狀態回饋。更換共用設計時一起更新並驗收同區的同類頁。

| 區域 | 觀察重點 | 程式入口 |
| --- | --- | --- |
| 使用者區域 | 會員能看懂自己的伺服器、餘額和下一步。內建 SpeedCloud 用 Sky Club 的淡彩、紙張、雲朵及分步引導。 | `src/themes/speedcloud/theme.js` 的 `renderDashboard`、`renderRedeem`，以及 `app.js` 的 `createPage`、`logsPage` |
| 管理員控制台 | 簡潔頁首、可比對的資料列與明確狀態，方便查找對象後操作。 | `app.js` 的 `adminHead`、`adminCollection`、`adminTable` 與 `public/assets/styles.css` 的後台規則 |

在 `pageContent` 追蹤路由，再看 `setShellContent` 如何更新主題殼層。`/admin` 與子頁通常在 `.main` 加上 `.admin-console`。外掛目錄 `/admin/settings/plugins` 使用 `.plugins-page`，後台對話框另掛 `.admin-modal`。修改單區樣式時限制在對應容器，避免全域改動 `.page-head` 或 `.panel`。

SpeedCloud 在 980px 以下（含 980px）的管理員路由把同一個帳戶入口搬到手機頁首。切換會員頁或放大視窗時，殼層同步會搬回原位。後台對話框沿用 SweetAlert2，系統開啟減少動態時將對話框本身的動畫與轉場設為零，讓關閉和回焦直接完成。

控制台首頁、系統設定、儀表板管理和面板設定使用 `adminRouteGroup` 與 `adminOption` 顯示分組列。分組共用外框，目的地以細線分隔，整列連結使用相同的圖示位置、文案層級、箭頭及焦點樣式。有兩組時在寬版並排，在窄版依閱讀順序堆疊。

系統設定分成外部整合與站點設定。站點外觀與資源設定、外掛可由設定首頁直達。站點表單跨頁籤保留輸入，標示修改過的頁籤，提交時一起儲存。修改後才顯示捨棄與儲存，離頁前會確認。窄版使用鍵盤走到被黏底動作列遮擋的欄位時，會把欄位移到可視範圍。

例如會員在 `/logs` 回顧本人的操作列表，管理員在 `/admin/logs` 用執行者篩選和分頁表格查核紀錄。共用功能變動時，分別以會員和管理員在桌機、手機重走任務，與同區同類頁對照。[操作指南](../../docs/ai/guide.md)提供這兩條路徑的擷取命令。[工作流程與驗收表](../../docs/ai/workflow.md)說明如何比對截圖、檢查互動及判斷是否需要獨立審查。經確認的長期偏好記在 [DESIGN.md](../../DESIGN.md#設計記憶) 的對應規範。

## Bootstrap 與頁面請求

`refreshBootstrap()` 以 `no-store` 取得 `/api/bootstrap`，內容包含可公開的站點設定、目前使用者、資源、語言清單、價格與 session 的 CSRF token。初始面板密碼不在這份資料中，必須由另外的本人專用 endpoint 取得。

`app.js` 保存頁面狀態並以 History API 切換路徑；`navigate()` 更新網址後呼叫 `render()`，瀏覽器返回／前進也有 `popstate` 處理。頁面渲染或導覽特效不是授權邊界：後端依然要檢查 session、使用者歸屬與管理員資格。

Root 管理員登入後，若儀表板網址帶有 `review-panel-profile=1`，前端移除該參數並讀取本人面板帳號的建議值。有差異才顯示可關閉的雙語對話框，提供面板連結和可選取的建議值。重新整理儀表板時不會再次彈出。

共用 `api()` helper 在需要時設定 JSON content type，對寫入加入 bootstrap 中的 `x-csrf-token`，GET 使用 `no-store`。收到 401 時清空前端使用者狀態並切回登入頁；其他失敗經 `localizeApiMessage()` 轉譯後拋出，交由頁面或對話框處理。

## 語言選擇與載入

初次 bootstrap 的語言優先序是：使用者資料庫偏好、`localStorage` 的 `dash.language`、站點 `default_language`，最後 `zh-TW`。`loadLocale()` 將選擇記入 localStorage、套用翻譯與 HTML 語言／方向；使用者從介面切換時，登入狀態下會另外呼叫 `/api/preferences` 保存帳號偏好。

標準語言包位於 `public/locales/<code>/`，包含一個 `manifest.json` 與按功能拆分的 JSON。`loadLocaleBundle()` 先載入 manifest，可遞迴合併 fallback，再載入 manifest 列出的檔案；循環 fallback 會被截斷。載入失敗時另有舊式單檔 JSON 相容路徑。載入結果有快取與完整性檢查，未完整的 bundle 不會一直卡在失敗快取內。

後端 `listLanguages()` 掃描語言目錄與舊式 JSON，將 code、名稱與方向加入 bootstrap。啟用的語言外掛也會加入清單，與內建語言同碼時內建優先。外掛翻譯從 `/_dash-language/` 讀取，缺漏的鍵沿用 `en-US`。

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

站點主題和個人明暗模式分開。內建 SpeedCloud 在執行時的 ID 是 `default`。若外部主題妨礙操作，可開啟 `/admin/settings/plugins?theme=default` 使用基本版面的救援介面，再確認或切換全站主題。套件安裝、資產載入與復原流程見[外掛套件、主題與救援](plugins-and-themes.md)。

## 面板設定提示

管理員面板設定頁顯示實際 provider、URL 與已遮罩金鑰狀態。節點及 Egg 管理入口標明本機目錄數量。完成面板設定後可從連線區發起測試，結果顯示是否能讀取面板使用者清單。繁中與英文的設定指引均使用 `npm run environment:panel`，由主機配置金鑰。修改指引時同步更新兩個語言包與 HTML 的 app.js 版本 query。

## 延伸與驗證邊界

新增完整功能通常需一起調整 `src/api.js` 的資料合約、`app.js` 的頁面與事件、兩種語言以及必要的後端權限檢查。`npm run check` 能驗證語法與部分語言合約，不會開啟瀏覽器，也不會證明手機版、鍵盤操作或 live Discord 登入可用。

相關主題：[專案導覽](../quickstart.md)、[登入流程](../workflows/identity-and-panel-accounts.md)、[維護與測試](../operations/setup-testing-and-wiki.md)。
