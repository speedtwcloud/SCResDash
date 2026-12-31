---
type: development
title: 前端、分區設計與多語言開發
description: 說明 public/assets/app/ 原生 ES 模組的路由表、事件動作表、主題介面與錯誤訊息映射，以及會員與管理員分區設計、後台列表分頁、系統更新頁、語言、品牌和驗收入口。
tags: [frontend, design, admin, themes, localization]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-31T13:47:34.033Z
sources:
  - id: openwiki-source-164e2da859b5277df81c7d94
    resource: repo://.github/workflows/ci.yml
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-3ea662463cfc9f980e930a0e
    resource: repo://contributing/ai/workflow.md
  - id: openwiki-source-ca9eabc24825e6ff0edc2967
    resource: repo://DESIGN.md
  - id: openwiki-source-cc5abd187cb86d9bc064190b
    resource: repo://docs/PLUGINS.md
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-4f36985a3b2374df173c3ae4
    resource: repo://public/assets/app.js
  - id: openwiki-source-6c3393206526ae104fd7e47a
    resource: repo://public/assets/app/admin-catalog.js
  - id: openwiki-source-dee4962315892b84c3da99b0
    resource: repo://public/assets/app/admin-codes.js
  - id: openwiki-source-b70f33ce1ae5185b6173874f
    resource: repo://public/assets/app/admin-common.js
  - id: openwiki-source-fdac3351e1304ae79019688c
    resource: repo://public/assets/app/admin-login-rules.js
  - id: openwiki-source-2de5970ab1841f0fb3a5a4a6
    resource: repo://public/assets/app/admin-plugins.js
  - id: openwiki-source-62e74ab0fe461f562af2532d
    resource: repo://public/assets/app/admin-servers.js
  - id: openwiki-source-b3b8b9744cc88c7459d913c3
    resource: repo://public/assets/app/admin-settings.js
  - id: openwiki-source-261e33991f4372711fb98924
    resource: repo://public/assets/app/admin-update.js
  - id: openwiki-source-817c373a5536b940481fb9c7
    resource: repo://public/assets/app/admin-users.js
  - id: openwiki-source-21baae8c8525552d570d9c90
    resource: repo://public/assets/app/api.js
  - id: openwiki-source-a9759771ef995dc073bda38d
    resource: repo://public/assets/app/branding.js
  - id: openwiki-source-d682d6a17abafaab694f92f7
    resource: repo://public/assets/app/core.js
  - id: openwiki-source-44d1da6768925a08d72ec023
    resource: repo://public/assets/app/dialogs.js
  - id: openwiki-source-28438147ed6cbfc26ce25ba9
    resource: repo://public/assets/app/events.js
  - id: openwiki-source-6676490382e13f8924d89fae
    resource: repo://public/assets/app/extend-theme.js
  - id: openwiki-source-f6b7f13cd8d8ef8acddb40ab
    resource: repo://public/assets/app/html.js
  - id: openwiki-source-a870c58e1801b9cd617308de
    resource: repo://public/assets/app/i18n.js
  - id: openwiki-source-fcb81264929a41b7cf6f6aa5
    resource: repo://public/assets/app/member.js
  - id: openwiki-source-295bf0caa3ebc85735b0f842
    resource: repo://public/assets/app/messages.js
  - id: openwiki-source-7e0be5961e44f6aa6fe03e03
    resource: repo://public/assets/app/router.js
  - id: openwiki-source-80e4161cc7256cf3b77c988b
    resource: repo://public/assets/app/shell.js
  - id: openwiki-source-09668f81f7c9f6b9883f0f84
    resource: repo://public/assets/app/startup.js
  - id: openwiki-source-fc7c8e1a33355a124f21712f
    resource: repo://public/assets/app/theme.js
  - id: openwiki-source-dae0e985836841ebf9f7c264
    resource: repo://public/assets/brand.js
  - id: openwiki-source-776499f188c2eecf51c7d99b
    resource: repo://public/assets/brand/README.md
  - id: openwiki-source-2aa8e1d4ccb563b3e93c5736
    resource: repo://public/assets/styles.css
  - id: openwiki-source-d85db9feecf57beff619c54b
    resource: repo://public/index.html
  - id: openwiki-source-f5ef6f95bf9d9666910ccee5
    resource: repo://public/locales/en-US/admin/settings/pterodactyl/pterodactyl.json
  - id: openwiki-source-fea5c6b6bdf7b2fb894c5413
    resource: repo://public/locales/zh-TW/admin/settings/pterodactyl/pterodactyl.json
  - id: openwiki-source-3a4642fc171212514e69c329
    resource: repo://public/locales/zh-TW/dash/logs.json
  - id: openwiki-source-035bd87851aea3b606512615
    resource: repo://scripts/check.js
  - id: openwiki-source-cd3e45085ed62ffbd4f86662
    resource: repo://src/api.js
  - id: openwiki-source-94f012d51aa0a45617b98bc3
    resource: repo://src/db.js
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
  - id: openwiki-source-a94a36156bbc3f372dde56f7
    resource: repo://tests/html-template.test.js
  - id: openwiki-source-7f14e1ee4e0ca93a8ef9e339
    resource: repo://tests/static-assets.test.js
  - id: openwiki-source-98d5ddb014a0fd4d678f6f2a
    resource: repo://tsconfig.json
generated: { by: "claude-code", at: "2026-12-31T14:57:07.259Z" }
---

# 前端、分區設計與多語言開發

Dash 直接提供靜態 SPA，沒有前端編譯步驟；`npm run typecheck` 只做型別檢查，不產生檔案。`src/server.js` 的 `sendIndex` 以 `public/index.html` 為範本，依站點設定的站名與圖示插入標題與載入畫面，接著放入主題的樣式與腳本，以及前端模組的 import map 與 `modulepreload`。共用層載入 `brand.js`，接著是 SpeedCloud 的 `theme.js` 與站點選用的外部主題，最後以 `<script type="module">` 載入 `/assets/app.js`。SweetAlert2 不在第一次繪製的路徑上，見[對話框與 SweetAlert2](#對話框與-sweetalert2)。資產網址的 `?v=` 由伺服器依內容雜湊自動產生，不要手動修改版本 query，詳見 [HTTP 請求](../architecture/http-requests.md#靜態資產與首頁)。

## 模組分工

瀏覽器程式位於 `public/assets/app/`，每個檔案是一個原生 ES 模組。入口 `public/assets/app.js` 只做兩件事：所有模組載入後呼叫 `loadTheme()`，再執行 `start()`，任一步失敗時交給 `showStartupError()`。SpeedCloud 的腳本沒有載入時（例如連線中斷），畫面顯示提示與「再試一次」，按下後重新載入頁面。

| 模組 | 負責內容 |
| --- | --- |
| `core.js` | 共用 `state`、`#app` 根節點、圖示（`icon()` 回傳 `SafeHtml`）、`escapeHtml()` 與會員導覽項目。 |
| `html.js` | 會自動跳脫插入值的 `html` 樣板、`raw()` 與 `SafeHtml`，見[組合 HTML](#組合-html)。 |
| `api.js` | `refreshBootstrap()`、共用 `api()` helper 與 `navigate()`。 |
| `router.js` | 頁面路由表 `pageRoutes`、舊網址改寫與 `render()`。 |
| `startup.js` | `start()` 註冊文件層級事件、`popstate`、離頁確認，以及登入後提示。 |
| `events.js` | 點擊動作表 `clickActions`，以及 submit、change、input、scroll 的分派。 |
| `shell.js` | `setShellContent()`、頁首、資源列、載入與錯誤回饋元件。 |
| `theme.js` | 載入站點主題、交給主題的 `ui` 介面、主題失敗時的復原。 |
| `i18n.js`、`messages.js` | 語言包載入與 `t()`；後端錯誤代碼與狀態文字的翻譯。 |
| `dialogs.js` | SweetAlert2 的延後載入與包裝、通知，以及登入後的面板帳號提示。 |
| `member.js` | 會員頁：儀表板、建立伺服器、資源、兌換、伺服器詳情與日誌。 |
| `admin-common.js` | 後台共用元件：頁首與麵包屑、分組入口列、表格、列操作、可搜尋列表與頁籤。 |
| `admin-login-rules.js` | Discord 設定頁的登入規則表單：開關連動、儲存檢查結果與後果確認。 |
| 其他 `admin-*.js` | 各後台頁：用戶、伺服器、代碼與日誌、面板目錄、設定、外掛、系統更新、後台對話框。 |

模組之間直接互相 import。新增頁面時，在對應的頁面模組寫頁面函式，在 `router.js` 加一筆路由，需要點擊行為時在 `events.js` 的動作表加一列，新增文字則同步兩種語言。

## 組合 HTML

頁面以字串組成 HTML 後交給 `innerHTML`。`public/assets/app/html.js` 提供 `html` 樣板標籤，避免忘記跳脫：

- `` html`<p>${text}</p>` `` 會跳脫每個插入的值（`&`、`<`、`>`、引號），使用者、伺服器或面板給的文字無法加入標記。屬性值仍要放在引號內；外部來的網址另外檢查。
- 另一個 `html` 樣板的結果與 `raw()` 標記過的內容原樣插入，陣列會串接，`null`、`undefined` 與 `false` 不輸出（`0` 會輸出），所以 ``${ready && html`...`}`` 可以直接寫。`raw()` 只用在圖示或尚未改寫、已確定安全的標記，不要包外部文字。
- 結果是 `SafeHtml`，放到需要字串的地方（`innerHTML`、一般樣板字串、`+`、`join`）時會變成它的標記，所以還在組字串的程式可以直接使用。

目前 `admin-common.js`、`admin-codes.js`、`admin-catalog.js` 與 `shell.js` 的 `pageHead`、`adminFeedback` 用 `html` 樣板；其他模組仍以 `escapeHtml()` 組字串，可以逐步改寫。`admin-common.js` 的輔助函式會跳脫文字參數，JSDoc 標成 markup 的參數（actions、cells、links、content、toolbar）原樣插入，請傳 `html` 結果。交給主題的 `ui.icon` 與 `ui.pageHead` 仍回傳字串，`renderThemeView()` 也會先把 `SafeHtml` 參數轉成字串，外部主題不受影響。`tests/html-template.test.js` 驗證跳脫、原樣插入、空值與字串轉換。

## 型別檢查

`npm run typecheck` 以 TypeScript（devDependency）依根目錄的 `tsconfig.json` 檢查 `public/assets/app/`，不輸出檔案。`checkJs` 關閉，只有第一行寫 `// @ts-check` 的模組會被檢查，型別以 JSDoc 描述；未標註的參數維持 `any`。目前加入的是 `html.js`、`core.js`、`format.js`、`messages.js`、`admin-common.js`、`admin-codes.js`、`admin-catalog.js`、`admin-servers.js` 與 `extend-theme.js`。CI 在 `npm run check` 之後執行這一步。改寫一個模組時可順便加上 `// @ts-check` 並補 JSDoc。

## 路由與渲染

`pageRoutes` 集中列出所有頁面。每筆以 `path` 比對完整路徑，或以 `prefix` 比對開頭；`page` 產生內容，`resources` 在旁邊保留資源列，`parent` 是後台麵包屑的上一層，`loading` 取代預設載入畫面，`after` 在頁面上屏後執行（例如儀表板載入伺服器狀態、Discord 設定頁載入 Bot 檢查結果）。`legacyPagePaths` 把舊的 `/admin/settings/pterodactyl*` 網址改寫為 `/admin/settings/panel`、`/panel/nodes` 與 `/panel/eggs`。

`render()` 以遞增的 `renderId` 丟棄過時的渲染。流程依序是：需要時取得 bootstrap，未登入時改到 `/auth/login`，改寫舊網址，找不到路由時改到 `/dashboard`。等待內容時，後台頁顯示後台載入狀態，會員頁沿用目前殼層或顯示會員載入狀態。非管理員開啟 `/admin` 路徑時，`pageContent()` 直接回傳鎖定頁。頁面拋錯時依區域顯示後台或會員的錯誤回饋與重試按鈕；`AUTH_REQUIRED` 不另外顯示錯誤，因為 `api()` 已切回登入頁。主題在繪製這一頁時失敗並換成 SpeedCloud，`render()` 會整頁重畫一次，避免留下舊主題的內容。

這些前端檢查只決定畫面，不是授權邊界。後端仍要檢查 session、使用者歸屬與管理員資格，見 [HTTP 請求](../architecture/http-requests.md#瀏覽器-api-的處理順序)。

## 事件處理

`start()` 在第一次渲染後呼叫 `preloadSwal()`，再對 `document` 一次性註冊 click、submit、change、input、keydown、scroll、focusin、invalid 與 reset 監聽（scroll 不會冒泡，所以用 capture），頁面重新渲染時不需重新綁定。

`clickActions` 是有順序的動作表。陣列項目 `[selector, handler]` 依序比對被點擊元素或其祖先，第一個符合的處理器執行後就結束這次點擊。純函式項目會對每次點擊執行，用來關閉點在外面的選單，之後繼續比對下一項。新增按鈕時，加上專屬的 `data-*` 屬性並在表中插入對應位置；較具體的選擇器要排在較寬的之前。表單提交則由 `handleSubmit()` 依表單 `id` 或 class 分派。

後台編輯表單有未儲存的變更時，`beforeunload` 會請瀏覽器確認離開，瀏覽器返回會先詢問並在取消時回到原頁，`navigate()` 換頁前也會呼叫 `confirmAdminEdits()`。這套處理涵蓋用戶資源、站點外觀與資源、Discord 登入規則三個表單，由 `admin-users.js` 的 `currentAdminEditForm()` 與 `adminFormEdits()` 判斷；新增同類表單時要加進這兩個函式，並在 `startup.js` 的 `reset` 監聽處理捨棄。

登出由 `[data-logout]` 的動作處理：先以 `confirmAdminEdits()` 確認未儲存的變更，再送出 `POST /auth/logout`，成功後前往 `/auth/login`。伺服器回 `CSRF_TOKEN_INVALID` 時（例如在另一個分頁登出再登入）會更新 bootstrap 並重試一次；仍失敗或連不上伺服器時顯示提示，保留登入狀態。舊主題的 `a[href="/auth/logout"]` 在頁面內點擊也走同一個動作。

## 對話框與 SweetAlert2

畫頁面不需要 SweetAlert2。它的 CSS 與 JS 放在 `public/index.html` 的 `<template id="dash-dialog-assets">` 裡，網址同樣由伺服器補上內容雜湊；template 的內容是惰性的，瀏覽器不會在第一次繪製前下載或執行。`dialogs.js` 依下列時機插入它們：

- **閒置預載**：`start()` 第一次渲染後呼叫 `preloadSwal()`，在瀏覽器閒置時（`requestIdleCallback`，最多等 4 秒；不支援時 1.5 秒後）載入。
- **點擊保底**：第一次按下指標、觸控或按鍵時立即載入，不必等閒置。
- **開啟時等待**：`dialog()`、`confirmDialog()` 與其他會開對話框的程式先 `await waitForSwal()`。尚未載入完時等最多 8 秒，期間 `<html>` 加上 `dialog-loading`，游標顯示忙碌；仍載不到時改用瀏覽器的 `confirm`／`alert`。`notify()` 只等 1.5 秒，之後改用頁面上的簡易通知。
- 載入失敗會移除失敗的元素，下一次呼叫重新嘗試。只在對話框已開啟時執行的程式（例如 `didOpen` 內）可以直接用 `getSwal()`。

新增會開對話框的程式時經過 `dialog()`、`confirmDialog()` 或 `notify()`，不要直接讀 `window.Swal`。`tests/static-assets.test.js` 檢查 SweetAlert2 的網址只出現在這個 template 內，且帶有內容雜湊。

## 使用者區域與管理員控制台

[分區設計規範](../../DESIGN.md#分區設計規範)依路由與任務區分兩套設計。同一位管理員回到 `/dashboard` 時，仍看到會員介面。同區用途相同的元件共用外觀、操作方式及狀態回饋。更換共用設計時一起更新並驗收同區的同類頁；改到兩區共用的元件時，兩區各選代表頁在桌機和手機驗收。

| 區域 | 觀察重點 | 程式入口 |
| --- | --- | --- |
| 使用者區域 | 會員能看懂自己的伺服器、餘額和下一步。內建 SpeedCloud 用 Sky Club 的淡彩、紙張、雲朵及分步引導。 | `src/themes/speedcloud/theme.js` 的 `renderDashboard`、`renderRedeem`，以及 `member.js` 的 `createPage`、`logsPage` |
| 管理員控制台 | 簡潔頁首、可比對的資料列與明確狀態，方便查找對象後操作。 | `admin-common.js` 的 `adminHead`、`adminCollection`、`adminTable` 與 `public/assets/styles.css` 的後台規則 |

從 `router.js` 的 `pageContent` 追蹤路由，再看 `shell.js` 的 `setShellContent` 如何更新主題殼層。路徑為 `/admin` 或其子頁時，`setShellContent` 在 `.main` 加上 `.admin-console` 並記下 `data-admin-path`。外掛目錄同樣位於 `.admin-console` 內，以 `.admin-table-panel.plugin-catalog` 呈現。在後台路徑開啟的 SweetAlert2 對話框，由 `dialog()` 加上 `.admin-modal` 與 `.admin-modal-overlay`，並提供關閉鈕。修改單區樣式時限制在對應容器，例如 `:is(.admin-console, .admin-modal)`，避免全域改動 `.page-head` 或 `.panel`。

SpeedCloud 在 980px 以下（含 980px）把帳戶入口搬到手機頁首，會員頁與後台相同，放大視窗時搬回原位。後台對話框沿用 SweetAlert2，系統開啟減少動態時，`.swal2-popup.admin-modal` 的動畫與轉場直接停用，因為 SweetAlert2 只要任一時間長度為正就會等待結束事件；如此關閉和回焦可立即完成。

控制台首頁（營運與系統兩組）、系統設定（外部整合與站點設定兩組）、`/admin/settings/dashboard-management` 與面板設定都用 `adminRouteGroup` 與 `adminOption` 顯示分組入口列。每組是一個帶標題的 `<nav>`，共用外框，目的地以細線分隔，整列連結使用相同的圖示位置、文案層級、箭頭及 `:focus-visible` 樣式。兩組並排顯示，控制台容器寬度在 560px 以下時改成單欄，依閱讀順序堆疊。

系統設定的外部整合組連到面板、API 與 Discord，站點設定組連到站點外觀與資源設定、外掛與系統更新。`/admin/settings/dashboard` 的表單分成外觀、資源預設、價格與日誌四個頁籤，切換頁籤時保留輸入，並以 `data-dirty` 與無障礙標籤標示修改過的頁籤。修改後才顯示捨棄與儲存，儲存時把所有頁籤的 `config.*` 與 `prices.*` 欄位一次送到 `/api/admin/settings/dashboard`。若無效欄位位於隱藏的頁籤，送出時會先切到那個頁籤。窄版使用鍵盤走到被黏底動作列遮擋的欄位時，會把欄位移到可視範圍。

`/admin/settings/discord` 先顯示登入規則與遮罩後的設定，頁面上屏後才由 `hydrateDiscordCheck()` 補上 Bot 檢查結果，Discord 變慢時仍能看到規則。規則表單（`#admin-login-rules-form`）關閉「要求加入社群」時，會一併關閉並鎖住另外兩個開關，重新開啟後恢復原本的選擇。儲存時送出畫面讀到的原值；後端回 `LOGIN_RULES_CONFIRM_REQUIRED` 時，前端列出影響項目，管理員確認後才重送。規則已被其他人改過時重新載入目前的值並說明原因。規則會擋住所有人時，沒有修改也能按儲存，把畫面上的值存成明確的設定。

例如會員在 `/logs` 回顧本人的操作列表，管理員在 `/admin/logs` 用執行者篩選和分頁表格查核紀錄。共用功能變動時，分別以會員和管理員在桌機、手機重走任務，與同區同類頁對照。[操作指南](../../contributing/ai/guide.md)提供這兩條路徑的擷取命令。[工作流程與驗收表](../../contributing/ai/workflow.md)說明如何比對截圖、檢查互動及判斷是否需要獨立審查。經確認的長期偏好記在 [DESIGN.md](../../DESIGN.md#設計記憶) 的對應規範。

## 後台列表的搜尋、篩選與分頁

`adminCollection()` 產生後台列表的搜尋框、篩選、排序、頁面大小（10、25、50、100）與上下頁。每個列表以 key 在記憶體的 `adminListPreferences` 保存搜尋字、篩選、排序、頁碼與頁面大小，同一次瀏覽中返回列表時沿用。

列表有兩種模式：

- **瀏覽器端**：傳入全部資料，由瀏覽器搜尋、篩選、排序並切頁。外掛目錄等資料量小的列表使用這種方式。
- **伺服器端**：傳入 `remote` 函式，用戶與兌換代碼列表使用。`adminListQuery()` 把目前狀態轉成 `q`、篩選欄位、`order`、`page`、`size` 查詢字串，向 `/api/admin/users` 或 `/api/admin/codes` 只取一頁和總數。輸入搜尋字時等停頓 300ms 再查，切換篩選或頁碼立即查詢。每次請求帶遞增的票號，較舊的回應抵達時會被丟棄；載入期間結果區標示 `aria-busy`。

新增後台列表時，資料量會隨用戶成長的，請在後端提供分頁查詢並使用 `remote` 模式。

## 系統更新頁

`/admin/settings/update` 由 `admin-update.js` 繪製。頁面以 `GET /api/admin/update` 取得目前版本、可用版本、驗證資訊與執行狀態。狀態為 `running` 或 `restarting` 時每 1.5 秒輪詢。服務在更新尾聲重啟，期間連線失敗時頁面顯示離線提示並每 2 秒重試，直到服務回應；看過重啟且結果成功時提示新版本。開始更新前會開確認對話框，說明更新的起訖版本與失敗時會退回原版本，確認後才 `POST`。使用 MySQL 的站點另外說明資料庫不會自動還原，要用備份資料夾的 `database.sql` 手動還原；前端由預檢警告 `UPDATE_MYSQL_NO_RESTORE` 決定用哪一段文字。GitHub 的發布說明只當純文字處理，不解析為 HTML。無法一鍵更新時顯示的「手動更新說明」由 `updateGuide()` 組成網址，連到站點目前版本標籤的 `docs/UPDATES.md`。

有新版本，或上次更新停在 `rollback_failed`、`interrupted` 時，控制台首頁頂端會顯示連到此頁的提示。更新流程、狀態與後端保護見 [一鍵更新](../operations/one-click-update.md)。

## Bootstrap 與頁面請求

`refreshBootstrap()` 以 `no-store` 取得 `/api/bootstrap`，內容包含可公開的站點設定、目前使用者、資源、語言清單、價格與 session 的 CSRF token。初始面板密碼不在這份資料中，必須由另外的本人專用 endpoint 取得。載入目前語言後，會在背景預先載入其他可用語言。

共用 `api()` helper 在需要時設定 JSON content type，對 GET、HEAD、OPTIONS 以外的方法加入 bootstrap 中的 `x-csrf-token`，GET 使用 `no-store`。收到 401 時清空前端使用者狀態、切回登入頁並拋出 `AUTH_REQUIRED`。其他失敗經 `localizeApiMessage()` 轉譯後拋出，錯誤物件另附後端的 `code`、`field` 與 `params`，交由頁面或對話框處理。連線中斷時統一拋出翻譯過的網路錯誤，不顯示各瀏覽器不同的原始訊息。

`navigate()` 以 History API 更新網址後呼叫 `render()`，瀏覽器返回／前進則由 `popstate` 處理。目前網址帶 `theme=default` 時，換頁會保留這個參數。開啟另一個後台頁時，畫面捲回頂端，焦點移到 `.main.admin-console`。

登入失敗時，後端把原因放在登入頁網址的 `auth_error`，`shell.js` 以 `login.error.<原因>` 的標題與說明顯示對話框。`guild_required` 表示網站要求加入社群而 Dash 不會代為加入，對話框提供社群邀請與重新登入的按鈕。沒有設定邀請連結或條款頻道時不顯示對應按鈕，文案也改用不提邀請的版本。原因與規則的對應見[登入規則](../workflows/identity-and-panel-accounts.md#登入規則)。

Root 管理員登入後，若儀表板網址帶有 `review-panel-profile=1`，前端移除該參數並讀取本人面板帳號的建議值。回應抵達後會再確認帳號和路徑都沒有改變；有差異才顯示可關閉的雙語對話框，提供面板連結和可複製的建議值。重新整理儀表板時不會再次彈出。

## 兌換收據與操作紀錄

`POST /api/redeem` 成功後，`handleSubmit()` 把回應的 `result` 放進 `state.redeemed` 並重新渲染，`redeemPage` 以 `renderRedeem(logs, receipt)` 交給主題，`receipt` 由 `messages.js` 的 `redeemRewards()` 產生。主題在表單的位置放 `ui.redeemReceipt(receipt)`，焦點移到收據標題；主題沒有輸出 `[data-redeem-receipt]` 時改開一個只有「確定」的對話框，請會員看下方紀錄。離開 `/redeem` 時 `render()` 會清掉 `state.redeemed`，重新整理後也不會再出現。

`member.js` 的 `logList()` 把兌換紀錄畫成可展開的 `<details class="log-rewards">`，其他紀錄是一行文字。獲得內容由 `redeemLogRewards()` 從日誌說明解析，格式寫在 `src/db.js` 的 `redeemLogDetail()`，兩邊要一起改；較舊的紀錄沒有數量，只說明當時未記錄。`showType: false` 省略每列的動作名稱，用在只有一種動作的列表，例如兌換頁。展開後的排列依容器寬度分成兩欄、四欄或八欄。`/admin/logs` 仍用一行文字。

## 會花費代幣的表單

建立伺服器、擴充配額與儲存伺服器變更都透過 `member.js` 的 `sendOnce(form, request)` 送出。等待回應時整個表單設為 `inert`，不能編輯也不能再送一次。會收費的請求帶 `expected_price`，也就是畫面目前顯示的金額；前端不另外向後端詢價，金額由 bootstrap 的單價與計費比例算出，後端在扣款前核對。

後端回 `COST_CHANGED` 時沒有扣款，`showCurrentPrices()` 會重新取得單價、伺服器目前的資源與類型下限，更新畫面上的費用並保留會員輸入的數量，由會員決定是否再送一次。新增會收費的操作時沿用這兩個函式。計費規則見[伺服器與資源流程](../workflows/servers-and-resources.md#配額價格與使用量)。

## 後端錯誤訊息的翻譯

後端回傳的 `error` 通常是穩定的大寫代碼。`localizeApiMessage()` 依序處理：`AUTH_REQUIRED` 原樣保留；`RESOURCE_NEGATIVE`、`QUOTA_INSUFFICIENT` 等代碼先把資源鍵換成翻譯後的名稱；`apiErrorKeys` 中有對應的代碼或舊式訊息使用指定的語言鍵；其餘代碼查 `errors.api.<CODE>`；都沒有時才嘗試狀態文字對照或顯示原文。`apiErrorVars()` 把回應中的 `params` 帶入翻譯，並把 `retry_after` 秒數轉成 `{wait}`，速率限制訊息因此能顯示等待時間。

新增後端錯誤代碼時，在兩種語言的 errors 語言檔加入 `errors.api.<CODE>`，或在 `apiErrorKeys` 對應到既有的鍵。`tests/error-codes.test.js` 會檢查後端代碼是否都有翻譯。

## 語言選擇與載入

初次 bootstrap 的語言優先序是：使用者資料庫偏好、`localStorage` 的 `dash.language`、站點 `default_language`，最後 `zh-TW`；選定的代碼不在可用清單時，改用站點預設或 `zh-TW`。`loadLocale()` 依序嘗試選定語言（最多兩次）、`zh-TW`、`en-US`，成功後套用翻譯、HTML 的 `lang` 與 `dir`，並記入 localStorage。全部失敗時拋出 `LOCALE_UNAVAILABLE`，已載入的語言仍可使用。使用者從介面切換時，登入狀態下會另外呼叫 `/api/preferences` 保存帳號偏好。

標準語言包位於 `public/locales/<code>/`，包含一個 `manifest.json` 與按功能拆分的 JSON。`loadLocaleBundle()` 先載入 manifest，遞迴合併 `fallback`（循環 fallback 會被截斷），再載入 manifest 列出的檔案。`zh-TW` 與 `en-US` 另外強制載入 `community.json`、`admin/settings/api.json` 與 `admin/settings/update.json`，避免快取到舊 manifest 時缺字。每個檔案必須是字串對照表，且合併結果要有 `login.discord`、`nav.dashboard`、`dashboard.title` 才算完整；不完整的結果會從快取移除，下次重新載入。沒有 manifest 時改走舊式單檔 JSON。

後端 `listLanguages()` 掃描語言目錄與舊式 JSON，將 code、名稱與方向加入 bootstrap。啟用的語言外掛也會加入清單，與內建語言同碼時內建優先。外掛翻譯從 `/_dash-language/` 讀取，值會先跳脫 HTML，缺漏的鍵沿用 `en-US`。

## 新增或調整 UI 文字

1. 在適當的 `zh-TW` JSON 加入語意明確的 key，並在 `en-US` 的對應檔案加入相同 key。
2. 新增檔案時，同步調整兩份 manifest 的 `files`；維持相同插值名稱，例如 `{name}`。
3. 在頁面用 `t('feature.key')`；後端錯誤依上一節加入 `errors.api.<CODE>`。不要只翻譯畫面標題。
4. 執行 `npm run check`，再實際切換語言檢查對話框、登入錯誤、載入畫面與窄螢幕排版。

`scripts/check.js` 遞迴檢查 JS 語法與 JSON。`public/assets/app.js` 與 `public/assets/app/` 以 ES 模組模式檢查，因為 Node 不會回報被它判定為模組的 `.js` 檔語法錯誤。接著比對兩個內建語言的 manifest 檔案清單、合併後的 key 與插值變數，並確認入口與所有模組中直接以字串呼叫的 `t()` key 都存在於 `zh-TW`。動態組合的 key（例如 ``t(`admin.metrics.${card.id}.label`)``）、文字是否仍硬編碼與翻譯語意正確性，仍需人工確認。

完整結構與命名方式見 [Locale Packs](../../public/locales/README.md)。

## 站點品牌與主題

站點設定從資料庫的 `config` 經 `serializeConfig()` 送到前端，`applyDashboardConfig()` 依目前主題套用配色與各區塊 CSS 變數。主題選擇保存在 `dash.theme`。按下 `[data-theme-toggle]` 時，`revealTheme()` 用 View Transitions 讓新配色從按鈕暈開，每套主題都適用；瀏覽器不支援或使用者要求減少動態時直接切換。站長把面板調得很透明時，`--surface-solid`（輸入框與面板內層區塊）仍至少 90% 不透明，以維持可讀性。`brand.js` 決定圖示與標頭資產的解析方式；修改後台儲存路徑時，需同時確認頁首、sidebar 與初始載入畫面。

站點標誌由 `branding.js` 的 `brandLockup()` 產生：站長選了圖片就顯示該圖片，否則一律顯示網站圖示與站名，與站名是什麼無關。站長填入 `/images/<名稱>-light.<副檔名>` 時，`brand.js` 的 `resolve()` 在深色底面改用同名的 `-dark` 圖片；沒有那張圖時，`branding.js` 的 `error` 監聽會換回站長填的圖片。只有標誌（`lockup`）會切換，網站圖示不會。`config.sidebar_banner` 為空字串代表沒有選圖片，後端不再代入網站圖示。

Dash 只隨附 `public/assets/brand/` 的三張雲朵圖示（`speedcloud-avatar.svg`、`speedcloud-logo.svg`、`speedcloud-mark.svg`），沒有帶字的標誌，`public/` 與 `src/` 也不放其他圖片，有測試檢查清單。站長自己的圖片放在主機的 `data/images/`，路徑填 `/images/<檔名>`，更新時會保留。圖片用途與 `SpeedCloudBrand` 的介面見[品牌素材](../../public/assets/brand/README.md)。

每頁頁尾的署名由 `shell.js` 的 `placeProjectCredit()` 寫入，不屬於任何主題。站內頁接在 `.main` 之後並加上站名，登入頁放在最後；主題可用 `<footer data-project-credit></footer>` 指定位置。

`tests/branding-settings.test.js` 驗證舊預設品牌路徑只遷移一次，以及之後使用者儲存的路徑保持原值；不再隨附的內建圖片也只會換成對應的預設值一次。另外的測試檢查品牌 resolver 尊重已儲存的 icon/header，以及沒有選標誌的站點顯示圖示與站名。不要把特定歷史預設路徑的遷移邏輯擴大成持續改寫自訂設定。

`theme.js` 的 `loadTheme()` 在所有模組載入後建立一個凍結的 `ui` 物件，內含 `state`、`t`、`icon`、`escapeHtml`、`navigate`、`pageHead`、`resourceStrip`、`logList`、`redeemReceipt` 等共用函式，先交給 SpeedCloud 的 `window.SCResDashBaseTheme`，再交給站點主題的 `window.SCResDashTheme`。`extend-theme.js` 的 `extendTheme()` 把站點主題疊在 SpeedCloud 上，主題只需提供要改的部分。`renderThemeView()` 在主題拋錯或回傳空白時卸載主題、移除它的樣式、改用 SpeedCloud 並重畫殼層。SpeedCloud 沒有 `renderPage`，這個函式失敗時直接顯示頁面原本的內容。修改這個介面會影響外部主題，需同步更新 [外掛套件、主題與救援](plugins-and-themes.md) 的契約說明。

站點主題和個人明暗模式分開。內建 SpeedCloud 在執行時的 ID 是 `default`。若外部主題妨礙操作，可開啟 `/admin/settings/plugins?theme=default` 改用 SpeedCloud，再確認或切換全站主題。套件安裝、資產載入與復原流程見[外掛套件、主題與救援](plugins-and-themes.md)。

## 面板設定提示

管理員面板設定頁 `/admin/settings/panel` 顯示實際 provider、可複製的 URL 與已遮罩金鑰狀態。設定完成時可從連線區按下測試，前端呼叫 `POST /api/admin/settings/pterodactyl/test`，成功時顯示讀到的面板使用者數，失敗時顯示錯誤原因。尚未設定時，金鑰指引預設展開。繁中與英文的指引都說明先停止 Dash，再執行 `npm run environment:panel` 由主機配置網址與金鑰。頁面下方的管理分組列連到節點與 Egg 目錄，並標明本機已同步的數量，兩種面板的目錄都稱為 Eggs。Egg 與伺服器列表連到託管面板的網址由後端的 `admin_url` 提供，前端不自行組合，因為不同版本的面板後台網址不同。

## 延伸與驗證邊界

新增完整功能通常需一起調整 `src/api.js` 的資料合約與權限檢查、`router.js` 的路由、頁面模組、`events.js` 的動作，以及兩種語言。`npm run check` 驗證語法與部分語言合約；`npm run typecheck` 只檢查加了 `// @ts-check` 的模組；`npm test` 中的 `tests/static-assets.test.js` 檢查每個模組都有內容雜湊網址、被預載且符合 CSP。這些檢查不會開啟瀏覽器，也不會證明手機版、鍵盤操作或 live Discord 登入可用。

相關主題：[專案導覽](../quickstart.md)、[HTTP 請求](../architecture/http-requests.md)、[登入流程](../workflows/identity-and-panel-accounts.md)、[維護與測試](../operations/setup-testing-and-wiki.md)。
