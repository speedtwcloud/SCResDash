---
type: architecture
title: 執行架構與資料所有權
description: Dash 的啟動順序、一鍵更新的試啟動模式、設定來源、SQLite、MySQL 或 MariaDB 的共用連線、共用交易 helper，以及本地交易和遠端面板操作的邊界。
tags: [architecture, runtime, sqlite, mysql, mariadb, configuration, persistence, transactions]
verified:
  - by: openwiki/0.9.0
    at: 2027-01-01T16:20:46.269Z
sources:
  - id: openwiki-source-cc5abd187cb86d9bc064190b
    resource: repo://docs/PLUGINS.md
  - id: openwiki-source-748d348da13e21302290a871
    resource: repo://docs/setup/security.md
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
  - id: openwiki-source-bc54553407bd9d41598f97b4
    resource: repo://src/database/connection.js
  - id: openwiki-source-3372f4cca7446a2de20486a0
    resource: repo://src/database/index.js
  - id: openwiki-source-97a7b1196a1edadedfdd6ac0
    resource: repo://src/database/mysql.js
  - id: openwiki-source-a0ac16a1228fd1b4c7a81139
    resource: repo://src/database/mysqlOptions.js
  - id: openwiki-source-585a02a9fb1097260e0ed8e6
    resource: repo://src/database/mysqlSql.js
  - id: openwiki-source-8588d51e4e5d96b32658f041
    resource: repo://src/database/sqlite.js
  - id: openwiki-source-630f8e24a95d034aa6413e98
    resource: repo://src/database/transaction.js
  - id: openwiki-source-94f012d51aa0a45617b98bc3
    resource: repo://src/db.js
  - id: openwiki-source-ab2cc0d1888358637d0587a5
    resource: repo://src/env.js
  - id: openwiki-source-bd45bf780d40f5407cf7e841
    resource: repo://src/externalApi.js
  - id: openwiki-source-e7d501d16116f90efb944b3f
    resource: repo://src/lib/siteImages.js
  - id: openwiki-source-a4f5cf3b968431b367b0ab3f
    resource: repo://src/server.js
  - id: openwiki-source-4d4ff4ccf79125b64141240e
    resource: repo://src/services/panelAccounts.js
  - id: openwiki-source-2760d247b2a62964d14f9fe7
    resource: repo://src/services/panelMigration.js
  - id: openwiki-source-2f2b5a5f16a4c394d5a04abd
    resource: repo://src/services/plugins.js
  - id: openwiki-source-80dd8555eb88c281b08eb728
    resource: repo://src/services/update/index.js
  - id: openwiki-source-03646104c7b44c70f17e5417
    resource: repo://tests/admin-lists.test.js
  - id: openwiki-source-1e230fa0c6b868fa6e3db5f8
    resource: repo://tests/branding-settings.test.js
  - id: openwiki-source-d9fd709f84f72c0ebc81d5c0
    resource: repo://tests/db-transaction.test.js
  - id: openwiki-source-09cd73cada4e0c864c822c9a
    resource: repo://tests/login-rules-upgrade.test.js
  - id: openwiki-source-81faee32573429824b548dff
    resource: repo://tests/mysql-fault-server.js
  - id: openwiki-source-74bf1786e945a3ac230b5eda
    resource: repo://tests/mysql-reconnect.test.js
  - id: openwiki-source-2ef2e325f77fe92fae6c9de4
    resource: repo://tests/mysql.test.js
  - id: openwiki-source-7329c62c037f90f714e8cba5
    resource: repo://tests/panel-env.test.js
  - id: openwiki-source-aab2ac119f73d1a651428f79
    resource: repo://tests/panel-migration.test.js
  - id: openwiki-source-85fdd0f42f1f83377ba8b957
    resource: repo://tests/setup.test.js
  - id: openwiki-source-b53f980383a5ac7dffff99f0
    resource: repo://tests/site-defaults.test.js
generated: { by: "claude-code", at: "2027-01-01T16:20:46.269Z" }
---

# 執行架構與資料所有權

Dash 是 Node.js CommonJS 服務，後端使用內建 HTTP、檔案系統與加密模組，資料層支援內建 SQLite 或 mysql2。前端是隨服務提供的原生 ES 模組，執行 Dash 不需要前端編譯。OpenWiki 是開發相依工具，不參與 Dash 的請求處理。

本頁說明程序啟動、設定、資料庫與交易的責任。每個請求如何經過維護閘門、session、CSRF、路由表與速率限制，見[HTTP 請求管線、路由表與靜態資產](http-requests.md)。

## 啟動順序

`npm start` 執行 `src/server.js`。模組載入時就建立 HTTP server 物件，但 `start()` 先確認 `APP_URL` 是完整網址，再等待 `db.init()` 完成才開始監聽。資料層依 `DATABASE_DRIVER` 選擇 SQLite 或 MySQL，再依 `DATABASE_AUTO_INIT` 初始化或檢查既有 schema 和面板綁定。資料庫打不開或檢查失敗時，程序印出錯誤並以代碼 1 結束，不會在沒有資料庫的情況下監聽。

服務監聽 `LISTEN_HOST` 指定的位址。`.env.example` 給新站的值是 `127.0.0.1`，只接受同一台主機的連線；沒有設定時監聽所有網路介面，既有站點升級後維持原本行為。連接埠被占用或位址不屬於這台主機時，會說明原因並以代碼 1 結束。

請求進來後，`router` 先套用一鍵更新的維護閘門，再依序分派 `/api/*`、Discord 登入與登出路由、外掛的 `/_dash-theme/` 與 `/_dash-language/` 資產、站點圖片 `/images/`、`public/` 靜態檔，最後由 `sendIndex` 輸出套入主題的 SPA 首頁。

HTTP 開始監聽後，服務先建立放站點圖片的 `data/images/`（建立失敗只輸出警告），再輸出站點名稱、provider、port、APP_URL、資料庫種類、Discord 設定狀態與生效的登入規則（`Sign-in rules`，含每項的來源）。需要 Bot 的規則會在背景檢查 Discord 設定，面板 Application API 連線測試也在背景執行，兩者失敗都只輸出警告，不阻擋 HTTP listener。`APP_URL` 與 OAuth「已設定」都不表示外部使用者已能成功連線或登入。最後呼叫更新服務的 `finalizeBoot()`，把上一個程序留下的更新狀態收尾：

- 狀態是 `restarting` 且目前版本等於目標版本時記為成功，清掉暫存並只保留最近三次備份；版本不符時記為失敗。
- 狀態仍是 `running` 時代表更新中途程序被停止。已經切換檔案就記為 `interrupted` 並在記錄提示到後台查看，否則記為失敗。

### 更新的試啟動模式

一鍵更新會在切換檔案後，以環境變數 `DASH_UPDATE_TRIAL` 帶一次性 nonce 再啟動一份 `src/server.js`。這份程序讀到 nonce 後立即從環境刪除，只監聽 `127.0.0.1` 的隨機 port，以 IPC 回報 `scresdash:trial-ready`、nonce、版本與 port，收到 `SIGTERM` 或 IPC 斷線就關閉資料庫並結束。它不輸出一般啟動訊息、不測試面板，也不收尾更新狀態。完整流程見[一鍵更新與發版簽章](../operations/one-click-update.md)。

## 設定與狀態所有權

`src/env.js` 從目前工作目錄載入 `.env`，程序環境的同名值優先。它整理 HTTP、Discord、API、面板、一鍵更新與初始品牌設定，並驗證 `PANEL_PROVIDER`。兩種 provider 共用 PANEL_URL、PANEL_APPLICATION_API_KEY 與 PANEL_SERVER_START_ON_COMPLETION，只有 Pterodactyl 讀取 PANEL_DEFAULT_LOCATION_ID。舊前綴保留讀取相容，共用 key 明確存在（包含空值）時整組採新欄位，避免混用新舊 URL／key。`ALLOW_DEV_LOGIN` 沒有設定時是關閉，舊版 `.env.example` 留下的 `example.com` 等範例連結視為沒有設定。資料庫路徑與 `public/` 都受到目前工作目錄影響，因此應從專案根目錄啟動；一鍵更新也要求服務的工作目錄就是安裝目錄。

一鍵更新的 `DASH_UPDATE_MODE`、`DASH_UPDATE_REPOSITORY`、`DASH_UPDATE_GITHUB_TOKEN`、`DASH_UPDATE_PUBLIC_KEYS`、`DASH_UPDATE_REQUIRE_SIGNATURE` 與 `DASH_UPDATE_RESTART` 只從 `.env`／程序環境讀取，後台沒有修改入口，避免管理員帳號被盜時被導向其他發布來源。

分類設定精靈和執行時共用 `.env` 解析規則。分類精靈與面板精靈儲存時共用 `.env.lock`，並比對目前檔案與開始時的內容。若別的程序已修改 `.env`，精靈會停止並要求重跑，避免覆蓋其他設定。面板遷移另在資料庫提交後核對 `.env`，失敗時提供對齊設定或復原的提示。

| 狀態 | 所有者與用途 |
| --- | --- |
| `.env` 與程序環境 | 密鑰、執行模式、公開網址、面板、資料庫連線與更新來源 |
| `config`、資源價格 | 管理員儲存的站點顯示設定與定價；不是每次啟動都覆寫成 `.env` |
| `config` 的 `login_require_guild`、`login_auto_join`、`login_require_role` | 後台儲存的登入規則，優先於 `.env` 的 `DISCORD_REQUIRE_GUILD`、`DISCORD_AUTO_JOIN`、`DISCORD_REQUIRE_ROLE`；`NULL` 表示沿用 `.env`。只由 `db.saveLoginRules()` 寫入，`updateConfig()` 不接受這三欄，見[登入規則](../workflows/identity-and-panel-accounts.md#登入規則) |
| 使用者與 sessions | Discord 身分、配額、代幣、權限、登入狀態與 CSRF；discord_username 保存登入時取得的 Discord 使用者名稱，panel_username／panel_managed_externally 保存最近面板同步結果 |
| `nodes`、`egg` | 從面板同步後由 Dash 控制可用性的本地目錄 |
| `server_records` | Dash 對伺服器的歸屬、配額計算、面板 ID 與狀態紀錄 |
| API tables | key 雜湊、限流視窗、稽核與 idempotency receipts |
| `data/plugins/` 或 `DASH_PLUGINS_DIR` | `packages/` 存放套件版本，`state.json` 記錄安裝與啟用狀態。備份時須另存整個外掛目錄，詳見[外掛與主題](../../docs/PLUGINS.md) |
| `data/images/` | 站長自己的圖片，以 `/images/<檔名>` 顯示。一鍵更新保留整個 `data/`，不動這些檔案 |
| `data/update/` | 一鍵更新的 `status.json`、暫存資料夾與最近三次更新備份 |
| `panel_binding` | 既有面板 ID 所屬的 provider 與 URL，避免錯接另一套面板 |
| 程序記憶體 | 會員速率限制計數、靜態檔與壓縮快取、更新檢查快取；重啟即消失 |

面板仍負責實際託管資源。Dash 的資料庫紀錄不是對面板資料的完整複製，也不能只靠更換 `.env` 遷移已綁定的資源。

## 資料庫初始化

SQLite 開啟 foreign keys 與 busy timeout，初始化時啟用 WAL。MySQL 在同一個程序裡用 mysql2 的 Promise API 連線，並以共用 schema 建立 InnoDB 資料表；第一條連線在啟動時建立，位址或密碼錯誤會在啟動時就回報。連線選項統一由 `src/database/mysqlOptions.js` 產生：未開 TLS 時，只有 `localhost`、`127.0.0.0/8` 或 `::1` 會允許向 MySQL 取得驗證公鑰，讓 MySQL 8 的 `caching_sha2_password` 在首次登入與 MySQL 重啟後仍能連線；遠端主機須使用 TLS。資料層的 API 全部回傳 Promise，等待 MySQL 回應時不會擋住同一程序的其他請求，見[資料層 API 與交易](#資料層-api-與交易)。

`DATABASE_AUTO_INIT` 未設定時，SQLite 預設初始化、MySQL 預設只檢查。初始化會建立資料表、套用 migrations、寫入缺少的預設資料，並清理已刪除的伺服器紀錄、孤立兌換紀錄、過期日誌、過期的待確認憑證與過期 sessions。示範 Egg 與節點只在非正式環境的資料庫第一次建立時寫入，刪除後不會因重新啟動或更新再出現，程式也不內建兌換碼。停用時只確認資料表、登入需要的欄位（`users.discord_username` 與 `config` 的三個登入規則欄位）、站點設定與面板綁定存在，不建立、不寫入預設值也不清理。缺少這些欄位時啟動就失敗並提示執行 `npm run db:init`，不會等到登入才出錯；MySQL 站與停用自動初始化的 SQLite 站手動升級時要自行執行，一鍵更新會自動執行。新增的登入規則欄位是空的，升級後規則不變。初始化也會執行一次 `removed-bundled-images` 遷移：站點設定的圖示、標誌、側邊欄標誌或背景若仍指向已不隨附的內建圖片，圖示改為預設雲朵，標誌改為空字串，由前端顯示網站圖示與站名。不要把初始化當成唯讀檢查，它會遷移與清理指定的資料庫。

### MySQL 與 MariaDB 的差異

`DATABASE_DRIVER=mysql` 可以連到 MySQL 或 MariaDB，兩者共用同一個驅動、設定與 schema，本頁寫 MySQL 的地方也適用於 MariaDB。[安裝檢查](../operations/setup-testing-and-wiki.md)接受 MySQL 8.0.19 以上與 MariaDB 10.6 以上。Dash 在第一條連線用 `SELECT VERSION()` 辨識伺服器，之後的連線沿用結果，只有以下幾點不同：

- **新增或更新：** 程式一律寫 SQLite 的 `ON CONFLICT(欄位) DO UPDATE SET` 與 `excluded.欄位`，由 `src/database/mysqlSql.js` 的 `mysqlQuery()` 轉換。MySQL 用 `AS incoming` 別名，MariaDB 不接受這個寫法，改用 `VALUES(欄位)`。不要直接寫 `AS incoming` 或 `ON DUPLICATE KEY UPDATE`。
- **交易隔離：** MariaDB 11.6.2 起預設開啟 `innodb_snapshot_isolation`，交易要寫入的列若在第一次讀取後被別人改過，會以 `ER_CHECKREAD` 失敗，MySQL 則會寫入最新的列。Dash 在每條 MariaDB 連線關閉它，沒有這個變數的舊版本略過。

兩者執行 `ON DUPLICATE KEY UPDATE` 時都由左到右賦值，後面的運算式會讀到已更新的欄位，SQLite 則一律讀到舊值。需要比較舊值的欄位要排在前面，例如 `upsertNodeFromPanel()` 先決定 `display_name`，再更新 `name`。

### MySQL 斷線後的重連

MySQL 重開或閒置逾時（`wait_timeout`）會切斷連線。連線池裡每條連線各自處理：`src/database/mysql.js` 在該連線的下一個指令換新連線，最多重做一次，而且只重做不會重複寫入的指令：

- 連線已收到 MySQL 的 `end` 或 `error` 事件，指令沒有送出。
- 交易外的純 `SELECT`，不含 `FOR UPDATE`、`FOR SHARE` 與具名鎖函式。
- 交易開始前的 `GET_LOCK` 與 `START TRANSACTION`，兩步一起重來。

其他可能已經執行的寫入只回報 `PROTOCOL_CONNECTION_LOST`，不會重送；交易進行中也不換連線。建立新連線失敗時直接回報，因此 MySQL 還沒恢復的期間請求仍會失敗，恢復後的下一個請求才會重連。每個指令最多等 MySQL 15 秒，逾時回報 `PROTOCOL_SEQUENCE_TIMEOUT` 並關閉那條連線。回報給呼叫端的錯誤只保留錯誤代碼（語法錯誤另附 MySQL 的訊息），不含 SQL 與參數。

## 資料層 API 與交易

`src/database/connection.js` 的 `Database` 是 SQLite 與 MySQL 共用的介面。`prepare(sql)` 的 `get`、`all`、`run`，以及 `exec`、`transaction`、`close` 都回傳 Promise，呼叫端一律要 `await`。`exec` 拒絕 `BEGIN`、`START TRANSACTION`、`COMMIT` 與 `ROLLBACK`，交易只能經過 `transaction()`。

驅動把連線借給一個指令或一筆交易：

- **SQLite** 只有一條連線（`src/database/sqlite.js`），`node:sqlite` 在本機檔案上同步執行，每次只借給一個指令或一筆交易。交易開著時，交易外的指令會排隊等它結束。
- **MySQL** 有連線池（`MYSQL_POOL_SIZE`，預設 10，範圍 1–100），連線在需要時才建立。交易外的指令拿任一空閒連線，所以讀取不必等進行中的交易；池大小設 1 時就像 SQLite，讀取會等交易結束。
- 等不到連線，或交易等不到寫入順序超過 15 秒，回報 `DATABASE_BUSY`，避免一筆卡住的交易拖住所有請求。

需要交易的寫入經過 `src/database/transaction.js` 的 `transaction(connection, action)`，或 `db.js` 匯出的 `db.atomic(action)`；`db.js` 與 `apiStore.js` 共用同一份實作：

- **最外層**先在程序內排隊取得寫入順序（先到先做），再借一條連線並取得資料庫的寫入鎖，然後才執行 action：SQLite 送出 `BEGIN IMMEDIATE`；MySQL 以資料庫名稱雜湊命名的 `GET_LOCK`（最多等 5 秒，拿不到就報忙碌）加 `START TRANSACTION`，提交或回復後釋放鎖，讓多個 Dash 程序的讀取、修改、寫入不會交錯。
- **action 可以是 async 函式**。交易透過 `AsyncLocalStorage` 追蹤，action 裡呼叫的指令就算在 `await` 之後，也會送到同一條連線、留在同一筆交易。交易持有寫入鎖直到結束，所以不要在交易內等待面板或其他網路請求。面板遷移是例外：它要求先停止 Dash，並刻意在整段期間持有鎖，避免預檢後又有本機寫入。
- **巢狀呼叫**改用 `SAVEPOINT`，失敗時只回到該 savepoint 再往外拋。因此兌換碼、配額、代幣等資料函式可以直接在 Dash API 的交易內呼叫，外層失敗時一起回復。
- **先讀後寫的資料函式**（例如儲存站點設定與價格、Discord 登入更新使用者、調整配額、停權、刪除帳號、修改節點與 Egg）自己包在交易裡，讀到的值在寫入前不會被別人改掉。API 需要把幾個資料函式與日誌合成一步時用 `db.atomic`，例如儲存儀表板設定與調整使用者資源。
- 回復本身失敗時，回報的仍是讓交易停止的原始錯誤；MySQL 連線中斷後不再送出 savepoint 回復。
- **MySQL 在交易中斷線**時整筆交易失敗。`transactionLost` 為真時拒絕後續所有指令，`COMMIT` 也會丟出錯誤，所以 action 就算吞掉第一個錯誤，後面的寫入也不會在新連線上單獨生效。`COMMIT` 已確認後釋放鎖失敗不算錯誤，連線會關閉，由 MySQL 釋放鎖。

`apiStore.js` 和網站業務共用同一個 `Database`，所以 `/api/v1` 寫入的業務資料、活動日誌與重試紀錄在同一交易提交或回復。

一般伺服器操作分開處理面板請求與本地資料。以建立伺服器為例，Dash 會驗證配額、依價格扣款、呼叫面板，再寫入本地紀錄；失敗時嘗試退款，面板已建立時也嘗試刪除那台伺服器。這不是跨系統原子交易，補償動作本身可能失敗，排查時仍需對照兩邊實際狀態。

交易不能跨面板請求持有，所以同一位會員的伺服器操作改由 `src/api.js` 的 `inMemberQueue()` 排隊，管理員調整該會員的配額、帳號或伺服器也排同一個佇列。佇列只存在目前程序的記憶體，多程序部署時不能互相排隊，正式環境應以單一程序執行 Dash，見[伺服器與資源流程](../workflows/servers-and-resources.md#同一會員的請求依序處理)。

## 面板綁定與遷移

初始化會檢查 `panel_binding`。已有面板帳號或有效面板伺服器綁定時，變更 provider 或已記錄的非空面板 URL 會被拒絕；既有 ID 必須先遷移及核對。空 URL 的填補有相容邏輯，不能把這項保護視為每次開機都成功驗證上游身分。

`npm run environment:panel` 會偵測面板類型，預檢帳號與伺服器，最後詢問是否套用。`--dry-run` 僅預檢，無人值守須指定 `--non-interactive`，再加 `--apply` 才寫入。新站設定 `npm run setup` 也用同一支精靈連接面板，只有在沒有會員、伺服器，也沒有節點與 Egg 會被清除時才省略最後的確認。

預檢以 Discord external ID 或無衝突的舊 UID 帳號／信箱核對身分，以完整 UUID 與擁有者核對伺服器。帳號名稱沿用登入規則：已知 Discord 使用者名稱者改用該名稱，名稱被其他面板帳號佔用時改用備用名稱；不知道使用者名稱者保留目前名稱。兩位使用者需要同一名稱，或名稱與備用名稱都被佔用時，預檢停止。停止所有 Dash 程序後才套用。工具備份 `.env` 和資料庫（SQLite 以 `node:sqlite` 的備份功能複製，MySQL 在交易內匯出），在本地交易內重新核對快照與遠端資料，更新 ID 與綁定。切換綁定時清空舊節點、Egg、sessions 與待確認憑證，保留代幣、配額和密碼。最後才替換 `.env` 的面板欄位。若中途失敗，本地回滾無法撤銷已完成的遠端更新，請保持停機並依[面板遷移指南](../../docs/PANEL-MIGRATION.md)核對後重試或還原。

## 修改與驗證入口

修改資料欄位時一起檢查 schema、migration、seed、序列化及對外合約。新增先讀後寫的資料函式時包進共用的 `transaction`，不要自行送 `BEGIN`（`exec` 也會拒絕）；`tests/db-transaction.test.js` 涵蓋提交、回復、savepoint、同一程序的交易輪流執行且交易外指令等待開著的交易、`await` 之後仍在同一交易、寫入鎖先於 action 取得、`BEGIN` 等語句只能經過 `transaction()`、回復失敗不蓋掉原始錯誤，以及 Dash 寫入在 API 交易內一起回復。變更 API 交易應查看 `tests/api.test.js` 的 rollback、重複請求與持久化情境；變更綁定保護應查看 `tests/panel-binding.test.js`。這些測試以 SQLite 執行。`tests/mysql-reconnect.test.js` 用 `tests/mysql-fault-server.js` 這個最小的模擬 MySQL 伺服器，在指定的指令斷線，驗證哪些指令會重做、哪些不會，以及池大小為 1 時讀取等待交易、大於 1 時改用另一條連線，預設的 `npm test` 就會執行。`tests/login-rules-upgrade.test.js` 驗證缺少登入規則欄位的舊資料庫會拒絕啟動，執行初始化後補上空欄位並保留原設定。`tests/mysql.test.js` 只有在設定 `DASH_TEST_MYSQL=1` 並提供真實 MySQL 時才會連線驗證初始化與遷移前備份還原，預設的 `npm test` 會略過；MySQL advisory lock 在多程序下的並行行為沒有自動測試。

相關主題：[HTTP 請求管線](http-requests.md)、[Dash API](../integrations/dash-api.md)、[面板整合](../integrations/hosting-panels.md)、[一鍵更新](../operations/one-click-update.md)、[安裝與維護](../operations/setup-testing-and-wiki.md)。
