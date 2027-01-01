---
type: architecture
title: HTTP 請求管線、路由表與靜態資產
description: 瀏覽器 /api 從 session、CSRF 到管理員與會員路由表的處理順序，會員速率限制、穩定錯誤代碼與維護模式閘門，以及靜態資產的內容雜湊版本、壓縮、ETag 與 import map。
tags: [architecture, http, routing, rate-limit, errors, static-assets, security]
verified:
  - by: openwiki/0.9.0
    at: 2027-01-01T16:20:46.269Z
sources:
  - id: openwiki-source-295bf0caa3ebc85735b0f842
    resource: repo://public/assets/app/messages.js
  - id: openwiki-source-d85db9feecf57beff619c54b
    resource: repo://public/index.html
  - id: openwiki-source-cd3e45085ed62ffbd4f86662
    resource: repo://src/api.js
  - id: openwiki-source-bd45bf780d40f5407cf7e841
    resource: repo://src/externalApi.js
  - id: openwiki-source-161fed8a20ea72861b968438
    resource: repo://src/lib/assets.js
  - id: openwiki-source-783b24d76244dc2fb177bf2e
    resource: repo://src/lib/http.js
  - id: openwiki-source-26925fcdf4b230d37e95056b
    resource: repo://src/lib/rateLimit.js
  - id: openwiki-source-763dc42890feef165c091a4d
    resource: repo://src/lib/router.js
  - id: openwiki-source-e7d501d16116f90efb944b3f
    resource: repo://src/lib/siteImages.js
  - id: openwiki-source-a4f5cf3b968431b367b0ab3f
    resource: repo://src/server.js
  - id: openwiki-source-9cfa8805bc3e9cdef8d5d035
    resource: repo://src/services/auth.js
  - id: openwiki-source-ae0558ab9d5f1fd2521b9ed7
    resource: repo://src/services/loginRules.js
  - id: openwiki-source-2f2b5a5f16a4c394d5a04abd
    resource: repo://src/services/plugins.js
  - id: openwiki-source-80dd8555eb88c281b08eb728
    resource: repo://src/services/update/index.js
  - id: openwiki-source-829536112e42d19b07f82616
    resource: repo://tests/error-codes.test.js
  - id: openwiki-source-3b302ee6628ea5b3ef28f0b1
    resource: repo://tests/logout.test.js
  - id: openwiki-source-dda7fcb14b21e844c0242299
    resource: repo://tests/member-servers.test.js
  - id: openwiki-source-022922ba0b838cec72a2269e
    resource: repo://tests/rate-limit.test.js
  - id: openwiki-source-84396117c15451b81bf3e3fe
    resource: repo://tests/router.test.js
  - id: openwiki-source-45a42aa521d4c64f1a33fec5
    resource: repo://tests/session.test.js
  - id: openwiki-source-0fab86ca46c56f584bd4cf54
    resource: repo://tests/site-brand.test.js
  - id: openwiki-source-7f0d03f490aa681190f66893
    resource: repo://tests/site-images.test.js
  - id: openwiki-source-7f14e1ee4e0ca93a8ef9e339
    resource: repo://tests/static-assets.test.js
generated: { by: "claude-code", at: "2027-01-01T16:20:46.269Z" }
---

# HTTP 請求管線、路由表與靜態資產

Dash 只有一個 HTTP handler：`src/server.js` 的 `router`。它依路徑把請求交給瀏覽器 API、Discord 登入、外掛資產、`public/` 靜態檔或 SPA 首頁。本頁說明這條管線的順序與各層的契約；資料庫與啟動流程見[執行架構與資料所有權](runtime-and-data.md)，登入與 session 的生命週期見[登入與面板帳號](../workflows/identity-and-panel-accounts.md)，`/api/v1` 的金鑰驗證見[Dash 對外 API](../integrations/dash-api.md)。

## 頂層分派

每個請求先經過一鍵更新的維護閘門。更新進入維護模式後，只有 `GET /api/admin/update` 能通過，讓管理員的進度頁繼續輪詢；其他 `/api/*` 回 503 與 `{"error":"MAINTENANCE"}`，頁面請求回一張自動重新整理的雙語維護頁，兩者都帶 `Retry-After: 30`。平時，不屬於放行路徑的請求會被計入進行中數量，更新切換檔案前會等這些請求結束（最多 15 秒）。流程細節見[一鍵更新與發版簽章](../operations/one-click-update.md)。

通過閘門後的分派順序：

1. `/api/*` 交給 `handleApi`（下一節）。
2. `GET /auth/discord` 與 `/auth/discord/callback` 處理登入。`POST /auth/logout` 登出，須帶與 session 相符的 `x-csrf-token`，否則回 419 `CSRF_TOKEN_INVALID`。session 已不存在時回 200，但不清除 cookie，因為跨站 POST 不帶 cookie，看起來也是這樣。`GET /auth/logout` 不登出，只轉址到 `/dashboard`。
3. 其他非 `GET`／`HEAD` 方法回 405 `METHOD_NOT_ALLOWED`。
4. `/_dash-theme/`、`/_dash-language/` 由外掛服務提供主題資產與語言包。
5. `/images/` 只提供站長放在 `data/images/` 的圖片，其餘一律 404 `NOT_FOUND`，不會落到首頁。規則見[站點圖片](#靜態資產與首頁)。
6. `/index.html` 與找不到檔案的路徑輸出 SPA 首頁；`public/` 下存在的檔案以靜態檔回應；`/` 轉址到 `/dashboard`。

任何未被攔截的例外都交給 `sendError`，規則見[錯誤代碼](#錯誤代碼與非預期錯誤)。

## 瀏覽器 API 的處理順序

`src/api.js` 的 `handleApi` 依固定順序檢查，前一步失敗就不會進入下一步：

| 順序 | 檢查 | 失敗時 |
| --- | --- | --- |
| 1 | `/api/v1` 與 `/api/v1/*` 交給 `externalApi`，只接受 API key，不讀 cookie | 由 v1 自己回應 |
| 2 | 其他 `/api/v<數字>` 路徑 | 404 `API_VERSION_NOT_FOUND`，不會落到 session 驗證 |
| 3 | 取得或建立 session；`GET /api/bootstrap` 在這裡回應，未登入也能取得設定、CSRF token 與語言清單 | — |
| 4 | 非 `GET`／`HEAD`／`OPTIONS` 需要 `x-csrf-token` 與 session 的 CSRF secret 相符（固定時間比較） | 419 `CSRF_TOKEN_INVALID` |
| 5 | session 必須對應存在且未停權的使用者 | 401 `AUTH_REQUIRED` |
| 6 | `/api/admin*` 進入管理員路由表；使用者必須 `admin = 1` 且未停權 | 403 `ADMIN_REQUIRED`，表中沒有的路徑 404 `ADMIN_API_NOT_FOUND` |
| 7 | 會員請求先檢查速率限制 | 429 `RATE_LIMITED` |
| 8 | 會員路由表比對 | 404 `API_NOT_FOUND` |

`currentUser()` 把有效停權視為未登入。停權會解除該會員所有 session，這項檢查另外涵蓋停權當下正在登入的 session，bootstrap 也因此不會回傳停權者的資料。

管理員請求在第 6 步就離開，不套用會員速率限制。讀取面板帳號建議與初始憑證的會員路由另外以 `rejectPanelAccess` 要求帳號狀態為 `normal`，也就是未停權，而且上次登入記錄的社群與條款旗標都通過。站點不要求的檢查在登入時就記為通過，見[登入規則](../workflows/identity-and-panel-accounts.md#登入規則)。

## 路由表格式

`src/lib/router.js` 的 `createRouter` 接受 `[method, pattern, handler]` 陣列，`method` 可以是單一方法或陣列。`pattern` 中的 `:name` 擷取一個路徑片段到 `params.name`，`:name(regex)` 限制片段格式，例如 `:id(\d+)`；其餘文字照字面比對。路由依序嘗試，第一個符合者勝出。擷取值保持網址原樣，接受編碼文字的 handler 要自己呼叫 `decodePathPart`。建立表時若某列沒有 handler 會直接丟出 `TypeError`。

`src/api.js` 有兩張表：

- `adminRoutes`：控制台統計、系統更新、外掛、站點與面板設定、API key、節點與 Egg、用戶、兌換碼、伺服器與日誌。用戶與兌換碼列表接受 `q`、`status`、`type`、`role`、`guild`、`terms`、`order`、`page`、`size`，由資料庫搜尋與分頁後回傳該頁與總數。
  Discord 登入規則有獨立的路由：`GET /api/admin/settings/discord` 立即回傳規則與遮罩後的設定，不等 Discord；`GET`／`POST /api/admin/settings/discord/check` 回傳 Bot 檢查結果，`POST` 會重新檢查；只有 `POST /api/admin/settings/discord/rules` 能修改規則。
- `memberRoutes`：資源與配額擴充、伺服器建立、改名、更換類型、調整資源、繼承與刪除、兌換碼、語言偏好、面板帳號提示與密碼重設、個人日誌。

會員的伺服器寫入（建立、改名、更換類型、調整資源、繼承、刪除）都經過 `inMemberTurn()`，同一位會員一次只處理一個，輪到時重新確認帳號，見[同一會員的請求依序處理](../workflows/servers-and-resources.md#同一會員的請求依序處理)。沒有獨立的報價路由，價格由前端依 bootstrap 的單價計算、後端在送出時核對。

會員的伺服器 API 沒有暫停、解除暫停或重灌；暫停與解除暫停只在 `adminRoutes`。目前使用者的資料由 `GET /api/bootstrap` 提供。

handler 收到 `{ req, res, url, user, params }`。新增 endpoint 時在對應表加一列；較具體的路徑要放在可能吃掉它的通用路徑前面。

## 會員速率限制

`src/lib/rateLimit.js` 以 Discord ID 為主體，用滑動視窗記錄每次嘗試：

| 規則 | 上限 | 套用的請求 |
| --- | --- | --- |
| `write` | 每分鐘 60 次 | 所有會員寫入 |
| `redeem` | 每 10 分鐘 10 次 | `POST /api/redeem`，不論代碼是否正確 |
| `server.create` | 每 10 分鐘 5 次 | `POST /api/servers` |
| `server.rebuild` | 每 10 分鐘 5 次 | `/api/servers/:id/egg` |
| `panel.password` | 每 15 分鐘 3 次 | `/api/panel/reset-password` |

`GET`、`HEAD`、`OPTIONS` 不計次。一個請求同時套用 `write` 與一條專屬規則；只要任一規則已滿，整個請求被拒且不消耗其他規則的額度。被拒時回 429，body 為 `{ "error": "RATE_LIMITED", "retry_after": <秒> }`，並設定相同秒數的 `Retry-After` 標頭；前端把 `retry_after` 轉成「請等多久」的文字。

計數只存在目前程序的記憶體：重啟後歸零，多程序部署時每個程序各算各的，每條規則與會員的組合算一筆，達到 50,000 筆時先清掉過期的，仍然太多才丟掉最早建立的紀錄。要依來源 IP 限制或跨程序共享上限，需在反向代理處理。`/api/v1` 的每把 key 限流則存在資料庫，與這裡無關。

## 錯誤代碼與非預期錯誤

瀏覽器 API 的錯誤以穩定代碼表達。程式以 `throw Object.assign(new Error('CODE'), { statusCode, params })` 丟出，`sendError` 依狀態碼決定回應：

- 有 400–599 `statusCode` 的錯誤是刻意回給客戶端的，回應 `{ error: <message> }`；4xx 會保留字串 `field`，有 `params` 物件時一併回傳。
- 沒有合法 `statusCode` 的錯誤視為非預期（程式錯誤、資料庫或網路失敗），客戶端只拿到 500 `{ "error": "INTERNAL_ERROR", "reference": "<12 碼>" }`，完整錯誤只寫入伺服器記錄並標上同一個 reference。
- 回應標頭已送出時只記錄並結束連線。

系統更新的路由另外包一層：更新服務的錯誤帶 `code`，訊息中 `: ` 後的技術細節放進 `detail`。

前端 `public/assets/app/messages.js` 以 `apiErrorKeys` 或 `errors.api.<CODE>` 語言鍵翻譯代碼，`params` 與 `retry_after` 成為翻譯變數。`tests/error-codes.test.js` 掃描 `src/api.js`、`src/db.js`、`src/lib/http.js` 與 `src/services/loginSettings.js`：`new Error()` 不可放中文句子，每個介面可能顯示的代碼都要在 zh-TW 與 en-US 有訊息；登入轉址、不存在的路由、只有外部 API 會碰到的代碼與 `PLUGIN_*` 例外。同一檔案另外要求登入規則的每個錯誤、警告、Discord 檢查結果、拒絕原因與儲存前的確認項目在兩種語言都有說明。`/api/v1` 有自己的錯誤格式，不受這套規則影響。

## 靜態資產與首頁

首頁由 `sendIndex` 從 `public/index.html` 範本組成：插入 import map 與 `modulepreload`、依站點設定的站名與圖示（標題、網站圖示與載入畫面），以及 SpeedCloud 與目前主題的樣式和腳本，再把 `/assets/`、`/vendor/` 的 `href`／`src` 補上 `?v=<內容雜湊>`。首頁本身 `Cache-Control: no-store`，CSP 以 SHA-256 放行這次輸出的兩段內嵌腳本：import map，以及 `src/lib/assets.js` 的 `colorMode`。後者放在樣式表之前，讀到 `dash.theme` 為 `dark` 時，在 `<body>` 一出現就設定 `data-theme="dark"`，避免深色使用者每次載入先看到淺色畫面。新增內嵌腳本時，要把它的雜湊一併加進 `scriptHashes`。站名與圖示讀自資料庫，超過 1 秒或讀取失敗時改用 `.env` 的站名，首頁仍會開啟。

- **版本與快取**：版本是檔案 SHA-256 的前 12 碼。`/assets/app/i18n.js` 的版本同時涵蓋 `public/locales/` 下所有檔案，因為它用自己的版本組語言檔網址。網址的 `?v=` 等於目前版本時回 `public, max-age=31536000, immutable`，否則回 `public, max-age=3600` 讓瀏覽器重新驗證。前端自行組出、沒有雜湊的網址（例如品牌圖片）走後者。
- **主題檔案**：`/_dash-theme/` 的 CSS 與 JS 網址也帶內容雜湊，內容一變網址就變；回應一律是 `public, max-age=3600`。主題內的圖片網址沒有雜湊。
- **ES 模組**：`public/assets/app/` 每個 `.js` 都在 import map 中對應到帶雜湊的網址，模組之間仍用相對路徑匯入。一個頁面因此不會混用兩個版本的模組，新增模組也不必手寫版本字串。
- **對話框資產**：SweetAlert2 的 `sweetalert2.min.css` 與 `sweetalert2.min.js` 放在首頁的 `<template id="dash-dialog-assets">` 裡，網址同樣補上版本，但瀏覽器不會在第一次繪製前下載或執行它們；前端在頁面畫好後的閒置時間或第一次需要對話框時才插入，見[前端與多語言開發](../development/frontend-and-locales.md)。
- **檔案回應**：檔案依大小與修改時間快取（單檔 4 MiB 以下、最多 256 個），以內容雜湊產生弱 ETag，`If-None-Match` 相符回 304。1 KiB 以上的 HTML、CSS、JS、JSON、SVG、文字檔依 `Accept-Encoding` 優先回 Brotli，其次 gzip，壓縮結果依編碼快取並帶 `Vary: Accept-Encoding`；圖片與小檔原樣送出。
- **站點圖片**：`src/lib/siteImages.js` 把 `/images/<檔名>` 對應到 `data/images/`，可含子資料夾。只接受 avif、gif、ico、jpg、jpeg、png、svg、webp，名稱含反斜線、冒號或以點開頭的檔案與資料夾都回 404，所以資料庫等 `data/` 內的其他檔案讀不到。一鍵更新會取代 `public/`、保留 `data/`，站長的圖片因此不放在 `public/`。
- **路徑安全**：無法解碼的路徑回 400，解析後跑出 `public/` 的路徑回 403；目錄或不存在的檔案交回 SPA fallback。
- **安全標頭**：經 `src/lib/http.js` 送出的回應都帶 `nosniff`、`Referrer-Policy`、`Permissions-Policy` 與預設 CSP（只允許同源腳本、`frame-ancestors 'none'`，圖片另允許 Discord CDN）。有兩種回應不經過它：更新維護中的 503 只帶 `nosniff`，維護頁另有自己的 CSP；`/api/v1` 的 CORS 預檢 204 不帶這些標頭。

## 修改與驗證

- 新增瀏覽器 endpoint：在 `adminRoutes` 或 `memberRoutes` 加一列，錯誤丟代碼，並在兩種語言補訊息。會觸發面板建置或可被猜測的會員寫入，考慮在 `RULES` 與 `memberRateRules` 加專屬規則。
- 新增前端模組：放進 `public/assets/app/` 即可進入 import map；`index.html` 與伺服器插入的網址不要手寫 `?v=`。
- 相關測試：`tests/router.test.js`（比對與擷取）、`tests/rate-limit.test.js`（視窗、規則互不消耗、Retry-After、各規則上限）、`tests/error-codes.test.js`、`tests/session.test.js`（cookie 容錯、CSRF、非預期錯誤不外洩）、`tests/static-assets.test.js`（壓縮、ETag、內容雜湊、import map 與 CSP）、`tests/site-images.test.js`（站點圖片的類型、子資料夾與越界路徑）、`tests/site-brand.test.js`（首頁的站名、圖示、載入畫面，以及深色設定先於樣式表且通過 CSP）。這些測試在本機 HTTP 伺服器上執行，不代表反向代理或 CDN 的實際快取行為。
