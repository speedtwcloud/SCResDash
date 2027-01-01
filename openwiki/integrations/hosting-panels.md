---
type: integration
title: Pterodactyl 與 Pelican 整合
description: Dash 如何依 provider 呼叫託管面板 Application API、同步目錄與帳號、配置伺服器，以及保護既有面板綁定。
tags: [pterodactyl, pelican, integration, provisioning, migration]
verified:
  - by: openwiki/0.9.0
    at: 2027-01-01T16:20:46.269Z
sources:
  - id: openwiki-source-096c357c5305b4e2a802a00b
    resource: repo://docs/PANEL-MIGRATION.md
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-e0cec3155ac0a46ebdfcd3ae
    resource: repo://scripts/migrate-panel.js
  - id: openwiki-source-6696a8e66cd04e6c15c7a2ae
    resource: repo://scripts/panel-prompts.js
  - id: openwiki-source-134567952d5ea1393ed5f0d8
    resource: repo://scripts/setup-check.js
  - id: openwiki-source-f52b6042255133b34aacf3b7
    resource: repo://scripts/setup.js
  - id: openwiki-source-cd3e45085ed62ffbd4f86662
    resource: repo://src/api.js
  - id: openwiki-source-f06d71e2b5289decf3ce2b3e
    resource: repo://src/database/mysqlBackup.js
  - id: openwiki-source-94f012d51aa0a45617b98bc3
    resource: repo://src/db.js
  - id: openwiki-source-ab2cc0d1888358637d0587a5
    resource: repo://src/env.js
  - id: openwiki-source-6ae08db54919e432c4129074
    resource: repo://src/services/panelIdentity.js
  - id: openwiki-source-2760d247b2a62964d14f9fe7
    resource: repo://src/services/panelMigration.js
  - id: openwiki-source-302706fddb5d56f506e425ef
    resource: repo://src/services/panelRequest.js
  - id: openwiki-source-01cbf810876b011cbb42abd8
    resource: repo://src/services/pterodactyl.js
  - id: openwiki-source-dda7fcb14b21e844c0242299
    resource: repo://tests/member-servers.test.js
  - id: openwiki-source-2ef2e325f77fe92fae6c9de4
    resource: repo://tests/mysql.test.js
  - id: openwiki-source-600b99f915cea97c313f57c4
    resource: repo://tests/panel-binding.test.js
  - id: openwiki-source-d1eebe3dab1883dac31296c9
    resource: repo://tests/panel-identity.test.js
  - id: openwiki-source-1225e75baf43a14232997634
    resource: repo://tests/panel-login.test.js
  - id: openwiki-source-aab2ac119f73d1a651428f79
    resource: repo://tests/panel-migration.test.js
  - id: openwiki-source-6eb6f80f431718dd8b3d0c08
    resource: repo://tests/panel-provider.test.js
  - id: openwiki-source-85fdd0f42f1f83377ba8b957
    resource: repo://tests/setup.test.js
generated: { by: "claude-code", at: "2027-01-01T16:20:46.269Z" }
---

# Pterodactyl 與 Pelican 整合

`src/services/pterodactyl.js` 雖然保留原始檔名，實際上同時實作 Pterodactyl 與 Pelican wrapper。呼叫端透過這個模組操作上游，provider 差異集中在設定、請求格式、帳號欄位、Egg 與 allocation 等處。共用 HTTP 與錯誤遮罩位於 `panelRequest.js`，帳號規則由 `panelIdentity.js` 提供。

## 設定與 API 邊界

`PANEL_PROVIDER` 僅接受 `pterodactyl` 或 `pelican`，預設前者。兩種面板共用 PANEL_URL、PANEL_APPLICATION_API_KEY、PANEL_SERVER_START_ON_COMPLETION，`env.activePanel` 提供目前面板設定；只有 Pterodactyl 使用 PANEL_DEFAULT_LOCATION_ID。一個 Dash 程序同時只連一套面板。舊前綴欄位相容讀取，但共用 key 明確存在（包含空值）時整組採新欄位，避免混接。

| 項目 | Pterodactyl | Pelican |
| --- | --- | --- |
| URL／key | `PANEL_URL`、`PANEL_APPLICATION_API_KEY` | 同左 |
| Location | `PANEL_DEFAULT_LOCATION_ID` | 不使用 |
| API 前綴 | `/api/application` | `/api/application` |
| Accept | `Application/vnd.pterodactyl.v1+json` | `application/json` |
| Egg 清單 | 1.x：`/nests` 再逐 Nest 查 `/nests/{id}/eggs`。2.0：`/eggs`，要求 variables 與 tags | `/eggs`，要求 variables |
| username | Discord 使用者名稱（`discord_username`）；去掉頭尾符號後需符合上游規則 | Discord 使用者名稱（`discord_username`） |
| 外部管理 | 不傳 Pelican 欄位 | is_managed_externally = true |
| 帳號姓名 | first_name 為站點名稱，last_name 為 Discord ID | 不傳這些 Pterodactyl 專用欄位 |
| 選擇節點的方式 | 先以 `/nodes/deployable` 確認選定節點有空間，再挑它的空閒 allocation | 挑選定節點的空閒 allocation |
| build 更新的資源限制 | 展開 limits 欄位 | 包在巢狀 `limits` object |

面板類型由 `detectPanel()` 判斷。使用者資料有 `is_managed_externally` 時是 Pelican，有 `/nests` 而沒有 `/eggs` 時是 Pterodactyl 1.x。只有 `/eggs` 時再看 `/locations`：Pterodactyl 2.0 有，Pelican 沒有。只有面板自己以 JSON 回的 404 才算「沒有這個端點」，權限錯誤、網路錯誤或其他程式的 HTML 頁面都不當成判斷依據，會直接停止。

### Pterodactyl 1.x 與 2.0

Pterodactyl 2.0.0 於 2026-12-09 發布，移除了 Nest，改以標籤整理 Egg，後台網址也不同。兩個版本的 `PANEL_PROVIDER` 都是 `pterodactyl`，差異由面板的回應決定：

| 項目 | 1.x | 2.0 |
| --- | --- | --- |
| `/nests` | 有 | 404 |
| Egg 的分組（`egg_nests`） | Nest 名稱 | 標籤名稱，優先用帶有 `legacy_nest_id` 的標籤，升級後分組不變 |
| 伺服器後台 | `/admin/servers/view/{id}` | `/panel/servers/{id}` |
| Egg 後台 | `/admin/nests/egg/{id}` | `/panel/eggs/{id}` |

`panelHasNests()` 詢問 `/nests` 並把結果保留 10 分鐘，失敗時 30 秒後再問，所以面板從 1.x 升級到 2.0 不需要修改 Dash 的設定或重新啟動。`adminPageUrl()` 依結果產生網址，後台 API 以 `admin_url` 交給前端。

v1.0.0 與更早的 Dash 不支援 2.0，連接時會存成 Pelican，會員無法建立面板帳號與伺服器。更新 Dash 後，`npm run setup:check` 會指出設定與面板不符，停止 Dash 再執行一次 `npm run environment:panel` 就會改正，見[面板遷移指南](../../docs/PANEL-MIGRATION.md#pterodactyl-升級到-20)。

這裡使用的是後端 Application API key，與使用者面板登入密碼、Client API key 和 [Dash API key](dash-api.md) 都不同，不送到前端。

## 請求、分頁與資料正規化

共用 request helper 為請求加入 Bearer key、JSON headers 與 15 秒 timeout，並拒絕 HTTP redirect，讀取 JSON 或保留非 JSON 錯誤內容。失敗轉成 `PterodactylError`；有提交 password 時，先遮蔽可能被上游回顯的密碼。key 含有一般 key 不會有的字元時，不送出請求就回 401。被限流（429）時，錯誤附上面板要求等待的秒數 `retryAfter`。`listAll()` 依 pagination 逐頁讀取每頁最多 100 筆。

`attrs()` 處理上游 attributes／relationships 包裝，伺服器正規化將 provider 各種 owner、node、allocation、limits 與狀態欄位轉成 Dash 可用的結構；清單還可能補查 owner。修改上游欄位時需一起檢查正規化與使用它的管理員序列化，不能只改 POST payload。

`panelMigration.js` 的偵測、預檢與套用遇到 429 會依 `retryAfter` 等待後重送，沒有這個標頭時等 30 秒。同一個請求最多試 3 次，要等超過 120 秒就直接停止。被限流的請求在面板端沒有執行，所以寫入也能重送。其他呼叫端不會自動等待。

## 連線測試、節點與 Egg 同步

`testConnection()` 對使用者清單發出小型 GET，以驗證 Application API 可達。啟動時的背景測試失敗不阻擋 HTTP；管理員也可從設定頁手動測試。

管理員同步節點與 Egg 後，`src/db.js` 保存上游 ID、顯示名稱、容量或啟動／環境資訊。一般使用者 catalog 只列出啟用的本地項目；後台可進一步調整顯示與最低資源需求。`listEggs()` 先問 Pterodactyl 的 `/nests`，回 404 才改用 2.0 的 `/eggs`。Pelican 與 Pterodactyl 2.0 的 Egg 未回傳 variables 時明確失敗，避免同步缺少必要環境參數的目錄。

正式開放建立前，需要在實際面板確認節點、Egg、映像、環境變數與可用 allocation。成功的「連線測試」只測一個讀取 endpoint，不代表所有建立／更新權限或每個 Egg 都可用。

## 帳號與伺服器配置

帳號查找依 external Discord ID、既有 panel ID、email、舊版 UID username 進行；panel ID／email／username 命中仍需符合身分比對條件。兩種面板的 `filter[email]`、`filter[username]` 都是部分比對，wrapper 會逐頁讀取並只接受完全相符（忽略大小寫）的帳號。非空且不同的 external ID 不能因 email 相同而被接管；Discord 使用者名稱與顯示名稱都不作為歸屬證明。

兩種面板都以 `users.discord_username` 為 username。Pelican 只要名稱不是空的就使用；Pterodactyl 要求至少 3 個字元且頭尾為英數字（`/^[a-z0-9]([\w\.-]+)[a-z0-9]$/`），先去掉頭尾符號，仍不符合就用備用名稱，去掉符號後沒有字元時沿用 Discord ID。名稱已被另一個面板帳號佔用時，改用 `<名稱>-<Discord ID 末 4 碼>`；兩者都被佔用則以 409 停止同步。之後同步時，原名稱與備用名稱都視為正確，不會重複 PATCH。還不知道 Discord 使用者名稱的舊使用者保留面板現有 username，建立新帳號時則用 Discord ID。Pelican 另同步外部管理旗標，未確認外部管理時拒絕完成同步；Pterodactyl 的 last_name 存 Discord ID，改 Discord 顯示名稱不會觸發更新。只有找不到可用帳號才建立隨機密碼，更新既有帳號不包含 password。初始密碼的保存與提示交由 `panelAccounts.js`，見[帳號生命週期](../workflows/identity-and-panel-accounts.md)。

Application API 回傳 `root_admin: true` 的帳號只做身分核對與連結。登入與遷移保存面板回傳的 username 和外部管理狀態，帳號資料與密碼由託管面板管理。

建立伺服器使用已連結使用者、Egg 的 image／startup／environment、資源 limits 與 feature limits。伺服器一定建在會員選的節點：

1. Pterodactyl 先以 `/nodes/deployable` 確認節點的記憶體與硬碟足夠，不足時回 409 `NODE_FULL`。Pelican 沒有這一步。
2. 從該節點的空閒 allocation 隨機挑一個，沒有時回 409 `NODE_NO_PORTS`。
3. 送出建立請求。挑到的 allocation 剛好被別人用掉時（422），重新挑選，最多嘗試 3 次。

更換類型時沿用原伺服器的 allocation，不重新挑選。Pterodactyl 的 API Key 不能讀取節點或 allocation（403）時，改用 location deploy 讓面板自己選，這時伺服器可能落在同一個 Location 的其他節點；Dash 以面板回傳的節點記錄。只有讀取節點與 allocation 的 403 會走這條路，建立請求本身的 403 照常回報錯誤。

調整資源（build）只改記憶體、硬碟、CPU 與 feature limits。swap、io 與 threads 由面板管理員設定，更新時帶回原值。改名（details）、資源（build）與 suspend／unsuspend／delete 也經 wrapper；wrapper 不提供 startup 更新與 reinstall。Dash 本地配額與扣款流程位於 `src/api.js`，見[伺服器與資源](../workflows/servers-and-resources.md)。

## Mock mode 與切換面板

`isConfigured()` 只看所選面板 URL 與 key 是否都存在。缺少任一項時，部分 Dash 流程使用本地 mock 紀錄。非正式環境建立伺服器只留下 Dash 紀錄，不會真的向託管面板配置資源；正式環境則以 409 `PANEL_NOT_CONFIGURED` 拒絕，不扣款也不留紀錄。填妥兩個欄位也只表示「已設定」，不是已驗證可連線。

資料庫的 `panel_binding` 保存 provider 與 URL。已有 linked panel user 或非 deleted 的面板伺服器時，直接改 provider／已記錄的非空 URL 會在啟動被拒絕。初始化允許切換空綁定時，`ensurePanelBinding()` 以共用交易 helper 一起停用舊 node／Egg 並寫入新綁定，避免直接沿用另一面板的 catalog。正常啟動不自動遷移 IDs；應先完成面板本身的遷移，再執行 `npm run environment:panel` 輸入目標網址／隱藏金鑰，進行偵測與預檢。工具透過 Application API 能力與帳號欄位偵測面板，核對唯一 Discord 身分、完整 server UUID 及 owner；數字 ID 可以改變，UUID 或 owner 不符則停止。

1. **預檢。** API Key 需要讀取 users、servers 與 Egg，Pterodactyl 另需 locations，1.x 還要能讀取 Nest。精靈只為 Pterodactyl 處理 Location，只有一個且沒有存過其他值時直接使用。兩種面板都能設定安裝完成後啟動。金鑰只顯示遮罩，改網址後金鑰留空仍沿用原值，而預檢就會把金鑰送到目標網址，所以換到另一套面板時要輸入新金鑰。`--key-env` 也要用另一個變數名稱，因為 `.env` 會先載入，沿用 `PANEL_APPLICATION_API_KEY` 可能送出舊金鑰。網址或金鑰不正確時說明原因並重新詢問。目標缺少原 Location 時須重選。`--dry-run` 僅預檢。
2. **套用。** 停止所有 Dash 程序再確認。無人值守套用需要 `--non-interactive --apply`。工具備份 `.env` 和資料庫（SQLite 的 `dash.sqlite` 或 MySQL 的 `dash.sql`），更新帳號與伺服器綁定並保存共用面板設定，保留密碼。
3. **複驗。** 面板類型或網址改變時，會清空舊目錄、sessions 與待確認憑證；兩者都沒變時全部保留，換面板前要先在後台停用所有節點與 Egg。同步進來的項目預設啟用，重啟後先同步節點並全部停用，再同步與核對 Egg，最後啟用要開放的節點，會員才不會提早建立伺服器。若遠端部分完成，可核對後重跑。若資料庫已提交但 `.env` 更新失敗，請保持停機，依[面板遷移指南](../../docs/PANEL-MIGRATION.md)對齊設定或還原。

新站由 `npm run setup` 呼叫同一支精靈，不詢問安裝完成後啟動。沒有會員、伺服器，也沒有節點與 Egg 會被清除時直接儲存，其他情況仍要確認。

## 驗證與擴充

遷移預檢會顯示只需重新綁定的 root 管理員數量。套用時重新確認每個帳號的身分及 root 狀態，狀態若已變動便停止並要求重新預檢。由 root 管理員持有的伺服器同樣需要核對完整 UUID 與 owner。

`tests/panel-provider.test.js` 用 mock fetch 驗證 Pelican headers、Egg、帳號欄位、Discord 使用者名稱與部分比對下的撞名備用名稱、Pterodactyl 1.x 與 2.0 的 Egg 清單與後台網址、兩種面板在選定節點挑 allocation、節點已滿或沒有 allocation 的拒絕，以及 build payload。`tests/panel-identity.test.js` 直接驗證兩種面板的名稱候選、保留既有名稱、更新判斷與 root 管理員建議。`tests/panel-binding.test.js` 驗證既有 Pterodactyl 帳號不能靜默接到 Pelican。`tests/panel-migration.test.js` 另驗證唯讀預檢、舊 schema 升級、備份、UUID／owner、撞名改用備用名稱與無法解決時的拒絕、失敗回復及重試；`panel-login.test.js` 以 OAuth 流程驗證兩種面板的名稱規則、撞名後綴、未知使用者名稱保留原名，以及改名時保留初始密碼。`panel-env.test.js` 檢查共用欄位、舊設定相容及程序環境優先；`panel-prompts.test.js` 檢查隱藏金鑰及 Ctrl+C。這些測試沒有連 live panel；新增 provider 或上游版本差異需要另外驗證真實部署。2026-12-30 曾以官方映像與真實的 Wings 在 1.15.3 和 2.0.0 完成同步、建立、安裝、啟動、調整、停權、更換類型與刪除，也確認面板從 1.15.3 升級到 2.0.0 後 Dash 可以繼續使用；Pelican 只有自動測試。

相關主題：[安裝與測試](../operations/setup-testing-and-wiki.md)、[帳號生命週期](../workflows/identity-and-panel-accounts.md)、[伺服器與配額](../workflows/servers-and-resources.md)。
