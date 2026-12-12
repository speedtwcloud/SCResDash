---
type: architecture
title: HTTP 執行架構與資料所有權
description: Dash 的 HTTP 入口、路由分派、設定來源、SQLite 或 MySQL 共用連線，以及本地交易和遠端面板操作的邊界。
tags: [architecture, http, sqlite, configuration, persistence]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-12T10:49:01.936Z
sources:
  - id: openwiki-source-cc5abd187cb86d9bc064190b
    resource: repo://docs/PLUGINS.md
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
  - id: openwiki-source-534427e8935d18e07931c3de
    resource: repo://src/database/config.js
  - id: openwiki-source-3372f4cca7446a2de20486a0
    resource: repo://src/database/index.js
  - id: openwiki-source-97a7b1196a1edadedfdd6ac0
    resource: repo://src/database/mysql.js
  - id: openwiki-source-585a02a9fb1097260e0ed8e6
    resource: repo://src/database/mysqlSql.js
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
  - id: openwiki-source-2f2b5a5f16a4c394d5a04abd
    resource: repo://src/services/plugins.js
  - id: openwiki-source-7329c62c037f90f714e8cba5
    resource: repo://tests/panel-env.test.js
generated: { by: "codex", at: "2026-12-12T10:49:01.936Z" }
---

# HTTP 執行架構與資料所有權

Dash 是 Node.js CommonJS 服務，後端使用內建 HTTP、檔案系統與加密模組，資料層支援內建 SQLite 或 mysql2。前端是隨服務提供的靜態 SPA；執行 Dash 不需要前端編譯。OpenWiki 是開發相依工具，不參與 Dash 的請求處理。

## 啟動與請求流向

`npm start` 執行 `src/server.js`，載入設定與各服務後先呼叫 `db.init()`。資料層依 `DATABASE_DRIVER` 選擇 SQLite 或 MySQL，再依 `DATABASE_AUTO_INIT` 初始化或檢查既有 schema 和面板綁定。資料庫檢查通過後才建立 HTTP listener。

| 請求 | 入口與責任 |
| --- | --- |
| `/api/v1`、`/api/v1/*` | `src/api.js` 優先轉交 `src/externalApi.js`，使用 API key |
| 其他 `/api/*` | `src/api.js` 管理瀏覽器 session、CSRF、一般功能與管理員功能 |
| `/auth/discord`、callback、logout | `src/server.js` 與 Discord/auth 服務協作 |
| `/_dash-theme/`、`/_dash-language/` | 外掛服務按目前主題與已啟用語言包提供資產 |
| `public/` 中的檔案 | `src/lib/http.js` 檢查路徑邊界後提供靜態內容 |
| 其他 GET/HEAD 頁面路徑 | 首頁導向 `/dashboard`。`/index.html` 與找不到靜態檔的頁面由 `sendIndex` 按主題填入 HTML 插槽 |

未支援的頁面 HTTP method 會得到 405。API 自己決定 endpoint 的狀態碼，不經 SPA fallback。HTTP helper 統一處理安全標頭；JSON 回應預設 `Cache-Control: no-store`。

## 設定與狀態所有權

`src/env.js` 從目前工作目錄載入 `.env`，程序環境的同名值優先。它整理 HTTP、Discord、API、面板與初始品牌設定，並驗證 `PANEL_PROVIDER`。兩種 provider 共用 PANEL_URL、PANEL_APPLICATION_API_KEY 與 PANEL_SERVER_START_ON_COMPLETION，只有 Pterodactyl 讀取 PANEL_DEFAULT_LOCATION_ID。舊前綴保留讀取相容，共用 key 明確存在（包含空值）時整組採新欄位，避免混用新舊 URL／key。資料庫路徑與 `public/` 都受到目前工作目錄影響，因此應從專案根目錄啟動。

分類設定精靈和執行時共用 `.env` 解析規則。分類精靈與面板精靈儲存時共用 `.env.lock`，並比對目前檔案與開始時的內容。若別的程序已修改 `.env`，精靈會停止並要求重跑，避免覆蓋其他設定。面板遷移另在資料庫提交後核對 `.env`，失敗時提供對齊設定或復原的提示。

| 狀態 | 所有者與用途 |
| --- | --- |
| `.env` 與程序環境 | 密鑰、執行模式、公開網址、面板與資料庫連線 |
| `config`、資源價格 | 管理員儲存的站點顯示設定與定價；不是每次啟動都覆寫成 `.env` |
| 使用者與 sessions | Discord 身分、配額、代幣、權限、登入狀態與 CSRF；panel_username／panel_managed_externally 保存最近面板同步結果 |
| `nodes`、`egg` | 從面板同步後由 Dash 控制可用性的本地目錄 |
| `server_records` | Dash 對伺服器的歸屬、配額計算、面板 ID 與狀態紀錄 |
| API tables | key 雜湊、限流視窗、稽核與 idempotency receipts |
| `data/plugins/` 或 `DASH_PLUGINS_DIR` | `packages/` 存放套件版本，`state.json` 記錄安裝與啟用狀態。備份時須另存整個外掛目錄，詳見[外掛與主題](../../docs/PLUGINS.md) |
| `panel_binding` | 既有面板 ID 所屬的 provider 與 URL，避免錯接另一套面板 |

面板仍負責實際託管資源。Dash 的資料庫紀錄不是對面板資料的完整複製，也不能只靠更換 `.env` 遷移已綁定的資源。

## 資料庫初始化與交易

SQLite 開啟 foreign keys 與 busy timeout，初始化時啟用 WAL。MySQL 由 mysql2 Worker 持有連線並以共用 schema 建立 InnoDB 資料表。資料層沿用同步 API，MySQL 每次往返的延遲會影響同一個 Dash 程序。初始化會套用 migrations、寫入缺少的預設資料，並執行資料清理。

`apiStore.js` 和網站業務共用連線。SQLite 以 savepoint 包覆對外 API 的寫入，MySQL 以 Dash advisory lock 包住頂層交易，巢狀交易用 savepoint。業務資料、活動日誌與重試紀錄在同一交易提交。

一般伺服器操作分開處理面板請求與本地資料。以建立伺服器為例，Dash 會驗證配額、依價格扣款、呼叫面板，再寫入本地紀錄；失敗時嘗試退款。這不是跨系統原子交易，不能推論遠端成功後本地失敗會自動刪除遠端資源。排查時需對照兩邊實際狀態，見[伺服器與資源流程](../workflows/servers-and-resources.md)。

## 面板綁定與啟動訊息

初始化會檢查 `panel_binding`。已有面板帳號或有效面板伺服器綁定時，變更 provider 或已記錄的非空面板 URL 會被拒絕；既有 ID 必須先遷移及核對。空 URL 的填補有相容邏輯，不能把這項保護視為每次開機都成功驗證上游身分。

HTTP 開始監聽後，服務輸出站點名稱、provider、port、APP_URL、資料庫種類與 Discord 設定狀態。面板 Application API 連線測試在背景執行，失敗只輸出警告，不阻擋 HTTP listener。`APP_URL` 與 OAuth「已設定」都不表示外部使用者已能成功連線或登入。

`npm run environment:panel` 會偵測面板類型，預檢帳號與伺服器，最後詢問是否套用。`--dry-run` 僅預檢，無人值守須指定 `--non-interactive`，再加 `--apply` 才寫入。

預檢以 Discord external ID 或無衝突的舊 UID 帳號／信箱核對身分，以完整 UUID 與擁有者核對伺服器。停止所有 Dash 程序後才套用。工具備份 `.env` 和資料庫，在本地交易內重新核對快照與遠端資料，更新 ID 與綁定。切換綁定時清空舊節點、Egg、sessions 與待確認憑證，保留代幣、配額和密碼。最後才替換 `.env` 的面板欄位。若中途失敗，本地回滾無法撤銷已完成的遠端更新，請保持停機並依[面板遷移指南](../../docs/PANEL-MIGRATION.md)核對後重試或還原。

## 修改與驗證入口

修改資料欄位時一起檢查 schema、migration、seed、序列化及對外合約。變更 API 交易應查看 `tests/api.test.js` 的 rollback、重複請求與持久化情境；變更綁定保護應查看 `tests/panel-binding.test.js`。不要把資料庫初始化當成唯讀檢查，它會遷移與清理指定的資料庫。

相關主題：[Dash API](../integrations/dash-api.md)、[面板整合](../integrations/hosting-panels.md)、[安裝與維護](../operations/setup-testing-and-wiki.md)。
