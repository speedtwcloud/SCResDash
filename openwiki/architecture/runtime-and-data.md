---
type: architecture
title: HTTP 執行架構與 SQLite 資料所有權
description: Dash 的 HTTP 入口、路由分派、設定來源與 SQLite 共用連線，以及本地交易和遠端面板操作的邊界。
tags: [architecture, http, sqlite, configuration, persistence]
verified:
  - by: openwiki/0.9.0
    at: 2026-11-22T13:33:30.516Z
sources:
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-2feb538ae98643b8319b980c
    resource: repo://scripts/env-file.js
  - id: openwiki-source-e0cec3155ac0a46ebdfcd3ae
    resource: repo://scripts/migrate-panel.js
  - id: openwiki-source-4fac386f1e8aa8d085bcb4a0
    resource: repo://scripts/setup-env.js
  - id: openwiki-source-cd3e45085ed62ffbd4f86662
    resource: repo://src/api.js
  - id: openwiki-source-25d6cfb900dcbe8fcfd5dabe
    resource: repo://src/apiStore.js
  - id: openwiki-source-94f012d51aa0a45617b98bc3
    resource: repo://src/db.js
  - id: openwiki-source-ab2cc0d1888358637d0587a5
    resource: repo://src/env.js
  - id: openwiki-source-bd45bf780d40f5407cf7e841
    resource: repo://src/externalApi.js
  - id: openwiki-source-a4f5cf3b968431b367b0ab3f
    resource: repo://src/server.js
  - id: openwiki-source-4d4ff4ccf79125b64141240e
    resource: repo://src/services/panelAccounts.js
  - id: openwiki-source-2760d247b2a62964d14f9fe7
    resource: repo://src/services/panelMigration.js
  - id: openwiki-source-7329c62c037f90f714e8cba5
    resource: repo://tests/panel-env.test.js
generated: { by: "codex", at: "2026-11-22T13:33:30.516Z" }
---

# HTTP 執行架構與 SQLite 資料所有權

Dash 是 Node.js CommonJS 服務，後端直接使用內建 HTTP、檔案系統、加密與 SQLite 模組。前端是隨服務提供的靜態 SPA；執行 Dash 不需要前端編譯。OpenWiki 是開發相依工具，不參與 Dash 的請求處理。

## 啟動與請求流向

`npm start` 執行 `src/server.js`，載入設定與各服務後先呼叫 `db.init()`，完成後才建立 HTTP listener。若資料庫初始化或面板綁定檢查拋錯，程序不會進入正常監聽階段。

| 請求 | 入口與責任 |
| --- | --- |
| `/api/v1`、`/api/v1/*` | `src/api.js` 優先轉交 `src/externalApi.js`，使用 API key |
| 其他 `/api/*` | `src/api.js` 管理瀏覽器 session、CSRF、一般功能與管理員功能 |
| `/auth/discord`、callback、logout | `src/server.js` 與 Discord/auth 服務協作 |
| `public/` 中的檔案 | `src/lib/http.js` 檢查路徑邊界後提供靜態內容 |
| 其他 GET/HEAD 頁面路徑 | 首頁導向 `/dashboard`，其餘使用 `public/index.html` 作為 SPA fallback |

未支援的頁面 HTTP method 會得到 405。API 自己決定 endpoint 的狀態碼，不經 SPA fallback。HTTP helper 統一處理安全標頭；JSON 回應預設 `Cache-Control: no-store`。

## 設定與狀態所有權

`src/env.js` 從目前工作目錄載入 `.env`，程序環境的同名值優先。它整理 HTTP、Discord、API、面板與初始品牌設定，並驗證 `PANEL_PROVIDER`。兩種 provider 共用 PANEL_URL、PANEL_APPLICATION_API_KEY 與 PANEL_SERVER_START_ON_COMPLETION，只有 Pterodactyl 讀取 PANEL_DEFAULT_LOCATION_ID。舊前綴保留讀取相容，共用 key 明確存在（包含空值）時整組採新欄位，避免混用新舊 URL／key。資料庫路徑與 `public/` 都受到目前工作目錄影響，因此應從專案根目錄啟動。

分類設定精靈和執行時共用 `.env` 解析規則。分類精靈與面板精靈儲存時共用 `.env.lock`，並比對目前檔案與開始時的內容。若別的程序已修改 `.env`，精靈會停止並要求重跑，避免覆蓋其他設定。面板遷移另在 SQLite 提交後核對 `.env`，失敗時提供對齊設定或復原的提示。

| 狀態 | 所有者與用途 |
| --- | --- |
| `.env` 與程序環境 | 密鑰、執行模式、公開網址、面板連線、SQLite 路徑 |
| SQLite `config`、資源價格 | 管理員儲存的站點顯示設定與定價；不是每次啟動都覆寫成 `.env` |
| 使用者與 sessions | Discord 身分、配額、代幣、權限、登入狀態與 CSRF；panel_username／panel_managed_externally 保存最近面板同步結果 |
| `nodes`、`egg` | 從面板同步後由 Dash 控制可用性的本地目錄 |
| `server_records` | Dash 對伺服器的歸屬、配額計算、面板 ID 與狀態紀錄 |
| API tables | key 雜湊、限流視窗、稽核與 idempotency receipts |
| `panel_binding` | 既有面板 ID 所屬的 provider 與 URL，避免錯接另一套面板 |

面板仍負責實際託管資源。Dash 的 SQLite 紀錄不是對面板資料的完整複製，也不能只靠更換 `.env` 遷移已綁定的資源。

## SQLite 初始化與交易

`db.init()` 建立資料目錄並開啟一個 `DatabaseSync`，啟用 foreign keys、WAL 與 5000 ms busy timeout，接著建立 schema、初始化 API tables、進行 migration、seed 與品牌預設遷移。之後執行面板綁定與已刪除紀錄、日誌、逾期憑證的清理。

`src/apiStore.js` 接收同一個連線，沒有另開一份 API 資料庫。其 `transaction()` 以具唯一名稱的 savepoint 包覆同步操作，因此對外 API 的業務資料、活動日誌與重試 receipt 能一起提交或回復。兌換碼流程另外以 `BEGIN IMMEDIATE` 管理自己的本地交易。

遠端面板 HTTP 呼叫不在 SQLite 交易內。以建立伺服器為例，Dash 會驗證配額、依價格扣款、呼叫面板，再寫入本地紀錄；失敗時嘗試退款。這不是跨系統原子交易，不能推論遠端成功後本地失敗會自動刪除遠端資源。排查時需對照兩邊實際狀態，見[伺服器與資源流程](../workflows/servers-and-resources.md)。

## 面板綁定與啟動訊息

初始化會檢查 `panel_binding`。已有面板帳號或有效面板伺服器綁定時，變更 provider 或已記錄的非空面板 URL 會被拒絕；既有 ID 必須先遷移及核對。空 URL 的填補有相容邏輯，不能把這項保護視為每次開機都成功驗證上游身分。

HTTP 開始監聽後，服務輸出站點名稱、provider、port、APP_URL、SQLite 與 Discord 設定狀態。面板 Application API 連線測試在背景執行，失敗只輸出警告，不阻擋 HTTP listener。`APP_URL` 與 OAuth「已設定」都不表示外部使用者已能成功連線或登入。

`npm run environment:panel` 執行互動精靈，不需正常啟動 Dash；收集面板網址與隱藏 API Key，偵測 provider 並只詢問需要的選項，再預檢及要求最後套用確認。`--dry-run` 只讀；無人值守須加 `--non-interactive`，並由 `--apply` 明確套用。精靈在備份 SQLite／`.env` 後，用 Discord external ID 或無衝突的舊 UID username／email 核對帳號，用完整 UUID 與 owner 核對伺服器，再於本地交易中更新 ID 與 binding，最後將 `.env` 面板設定轉為共用 PANEL_* 欄位並移除舊前綴。切換 binding 時清空舊 node／Egg 目錄、sessions 與待確認憑證，保留代幣、配額和密碼。面板 HTTP 與 `.env` 不能和 SQLite 一起原子提交，需停止所有 Dash 程序後操作；失敗時保持停止並依 [面板遷移指南](../../docs/PANEL-MIGRATION.md) 重試或還原。

## 修改與驗證入口

修改資料欄位時一起檢查 schema、migration、seed、序列化及對外合約。變更 API 交易應查看 `tests/api.test.js` 的 rollback、重複請求與持久化情境；變更綁定保護應查看 `tests/panel-binding.test.js`。不要把資料庫初始化當成唯讀檢查，它會遷移與清理指定的資料庫。

相關主題：[Dash API](../integrations/dash-api.md)、[面板整合](../integrations/hosting-panels.md)、[安裝與維護](../operations/setup-testing-and-wiki.md)。
