# 架構筆記

## 分層

- `src/server.js`：HTTP 入口、路由分派、靜態檔案與 SPA fallback。
- `src/lib/http.js`、`src/lib/assets.js`：靜態檔依 `Accept-Encoding` 回傳 Brotli 或 gzip，附 ETag 並支援 304。首頁輸出時把 `/assets/`、`/vendor/` 網址的 `?v=` 換成內容雜湊，版本相符的網址快取一年；`app/i18n.js` 的版本同時涵蓋 `public/locales/`。首頁另寫入 import map 與 `modulepreload`，把 `public/assets/app/` 每個模組對應到附雜湊的網址，模組之間照常用相對路徑匯入；這段內嵌的 import map 由當次回應的 CSP 以 SHA-256 雜湊放行。`index.html` 與 `src/server.js` 插入的網址不寫 `?v=`，由伺服器補上；只有前端自行建立的網址（例如品牌圖片）沒有雜湊，會在一小時內重新驗證。SweetAlert2 的 JS 與 CSS 寫在 `index.html` 的 `<template id="dash-dialog-assets">`，網址同樣由伺服器補上版本，不會擋住第一次繪製；`app/dialogs.js` 在頁面畫好後，於瀏覽器閒置或第一次按鍵、點擊時載入它們。對話框若更早開啟就等載入完成，提示訊息最多等 1.5 秒；載入失敗時改用瀏覽器內建對話框與簡易提示，下次開啟再重試。
- `src/db.js`：共用 schema、migration、初始資料與資料存取函式。`src/database/` 提供 SQLite 與 MySQL 連線及 SQL 差異處理。MariaDB 使用同一個 `mysql` 驅動，連線時依版本辨識。
- `src/services/auth.js`：Session、CSRF、登入狀態。
- `src/services/discord.js`：Discord OAuth2 與 Bot API 請求。Bot 請求失敗時丟出帶有 `kind` 的錯誤，訊息不含 token。
- `src/services/loginRules.js`：登入規則的判斷，不讀環境變數、資料庫或網路。`resolveRules` 由設定推算規則、來源、錯誤與警告，`decide` 依規則和 Discord 查詢結果決定放行或拒絕，`accountState` 是帳號狀態的共用定義。
- `src/services/loginSettings.js`：這個站點目前生效的規則、日誌文字，以及後台與外部 API 顯示的內容。
- `src/services/discordCheck.js`：檢查目前規則需要的 Discord 設定。啟動時在背景執行，後台可重新執行。
- `src/api.js`：瀏覽器用的 `/api/*`。會員與管理員各有一張路由表，格式見 `src/lib/router.js`；新增 endpoint 時在表中加一列，`:id(\\d+)` 這類片段可限制網址格式。錯誤一律回傳代碼（例如 `{ "error": "SERVER_NOT_FOUND" }`），需要的細節放在 `params`；前端在 `apiErrorKeys` 把代碼對應到語言包，新代碼要同時補上中英文訊息，`tests/error-codes.test.js` 會檢查。
- `src/externalApi.js`：通用 `/api/v1/*` endpoint、JSON 驗證、CORS、重試與錯誤處理。
- `src/services/apiKeys.js`：API key 產生、雜湊驗證、scopes、期限與管理員資格檢查。
- `src/apiStore.js`：與 Dash 共用資料庫連線，保存 key、限流、稽核與 idempotency receipts。
- `src/services/pterodactyl.js`：Pterodactyl／Pelican Application API wrapper；使用共用 `PANEL_URL`／`PANEL_APPLICATION_API_KEY`，依 `PANEL_PROVIDER` 選擇欄位格式；Location 僅 Pterodactyl 使用。Pterodactyl 2.0 沒有 Nest，Egg 直接列出並以標籤分組，後台網址也不同，由面板對 `/nests` 的回應判斷。
- `src/services/panelAccounts.js`：建立面板帳號、產生初始登入提示並加密暫存登入資料。
- `src/services/update/`：一鍵更新。`github.js` 讀取 Release，`signature.js` 驗證 Ed25519 簽章，`tarball.js` 安全解壓，`index.js` 負責檢查、備份、切換、試啟動、重啟與還原。流程見 [一鍵更新](../docs/UPDATES.md)。
- `public/assets/app.js`：前端入口，以 `<script type="module">` 載入，在所有模組載入後建立主題並呼叫 `start()`。
- `public/assets/app/`：前端的原生 ES 模組，不需建置。`core.js` 放共用狀態與根節點，`i18n.js`、`messages.js` 負責翻譯與錯誤訊息，`api.js` 負責 API 呼叫與站內導覽，`shell.js` 是殼層，`member.js` 是使用者頁面，`admin-*.js` 是後台各區，`router.js` 有路由表與 `render()`，`events.js` 處理整頁事件，`startup.js` 是啟動流程，`theme.js` 載入主題並提供主題用的 `ui` 介面。對話框與提示一律用 `dialogs.js` 的 `dialog()`、`confirmDialog()`、`notify()` 開啟，不要直接呼叫 `window.Swal`，它在頁面畫好後才載入。模組間的函式不再掛在 `window`；主題與外掛只能使用 `ui` 提供的部分。
- `public/assets/app/html.js`：產生 HTML 的 `html` 標記樣板。插入的值一律跳脫，`html` 樣板與 `raw()` 的結果原樣插入，陣列直接串接，`null`、`undefined`、`false` 不輸出。結果是 `SafeHtml`，放進 `innerHTML`、樣板字串或 `join()` 時會變成標記字串，所以還在組字串的模組可以直接使用。後台共用元件（`admin-common.js`）、兌換碼、紀錄、節點與 Egg 頁已改用它；說明為 markup 的參數（操作按鈕、表格儲存格、工具列等）原樣插入，其餘文字參數會跳脫。`raw()` 只用於程式自己產生的標記，不要包住使用者、伺服器或面板給的文字。主題拿到的 `ui.icon`、`ui.pageHead` 與 `renderPage`、`renderShell` 的內容仍是字串。
- `public/assets/app/motion*.js`：GSAP 動畫。其他模組只呼叫 `motion.js`：換頁用 `drawPage(draw, find)`，局部重畫用 `redraw(scope, draw, direction)`，切換頁籤用 `turnTab()`，它們負責「先記住舊畫面、執行原本的重畫、再播動畫」，沒有 GSAP 時只執行重畫。`motion-member.js`、`motion-admin.js` 依選擇器列出兩區各組件的進場，`motion-controls.js` 用整頁監聽處理按鈕、欄位、開關、選單與新出現的內容，`motion-icons.js` 放每個圖示的動作，`motion-dialogs.js` 處理 SweetAlert2，`motion-kit.js` 是共用工具。動畫一律從別的樣子播到元素原本的樣子，改過的行內樣式由 `borrow()` 記下並在結束或中斷時還原，所以重畫、換頁、分頁隱藏與列印都不會留下半途的畫面。新增組件時在對應的清單加一列；新增圖示時在 `GESTURES` 加上它的動作。
- GSAP 的授權沒有寫明可以轉散布，所以不放進版本庫與發布封包，由 `package.json` 固定版本、npm 安裝。`src/lib/assets.js` 的 `MOTION_FILES` 列出頁面會用到的檔案，只有這些檔案能從 `/vendor/gsap/` 取得；檔案齊全時首頁才有 `<template id="dash-motion-assets">`。載入失敗、訪客要求減少動態、開啟省流量，或主題回傳 `motion: false` 時，不使用 GSAP，`styles.css` 原有的 CSS 動畫照常運作。`<html>` 上的 `motion-on` 代表目前由 GSAP 接手，用來關掉重複的 CSS 進場。
- 型別檢查：`npm run typecheck` 以 TypeScript 依根目錄的 `tsconfig.json` 檢查前端模組，不產生任何檔案。檔案第一行寫 `// @ts-check` 才納入檢查，型別用 JSDoc 描述；未標型別的參數視為 `any`。改寫或新增模組時，順手加上 `// @ts-check` 並補齊 JSDoc，讓檢查範圍逐步擴大。

## 建置與設定

- `scripts/setup.js`（`npm run setup`）：新站設定。依網站、Discord、資料庫、面板的順序詢問，每一段檢查通過就寫入 `.env`。沒有進度檔，哪些段落已完成由 `.env` 與資料庫判斷，所以重跑會接續，也能接手用 `environment:*` 或手動完成的設定。面板段落直接使用 `migrate-panel.js`，已有會員或伺服器的資料庫仍走完整的預檢、確認與備份。
- `scripts/setup-check.js`（`npm run setup:check`）：唯讀檢查，使用 Dash 自己的設定與服務模組。`src/env.js` 只在載入時讀一次設定，所以 `setup.js` 每次都以獨立程序執行它（`--json`），把還沒儲存的答案當作環境變數傳入。
- `scripts/setup-service.js`（`npm run setup:service`）：依安裝目錄、擁有者與 Node.js 路徑產生 systemd 服務，存成 `data/dash.service` 並顯示啟用指令，不寫入系統目錄。
- `scripts/service-account.js`：站長用的指令都先呼叫它。以 root 執行時，在開啟任何檔案前改用安裝目錄擁有者的帳號，所以文件不用 `sudo -u`，產生的檔案也不會屬於 root。安裝目錄屬於 root 時維持原樣。新增站長用的指令時要一併呼叫。
- `scripts/setup-text.js`：上述指令的繁中文字，以英文原文為鍵。新增句子時要一併加入，`tests/setup.test.js` 會檢查。
- `scripts/setup-env.js` 與 `env-settings.js`（`environment:*`）：修改單一分類的設定。
- 示範 Egg 與節點只在非正式環境的資料庫第一次建立時寫入（`src/db.js` 的 `seedExamples`）。正式站從面板同步。程式不內建兌換碼，因為原始碼公開，任何人都看得到。
- `.env.example` 是新站的預設值，程式內的預設值要讓缺少該設定的既有站點維持原本行為。例如 `LISTEN_HOST` 在範例是 `127.0.0.1`，沒有設定時仍監聽所有介面。
- 共用的示範登入要同時符合 `ALLOW_DEV_LOGIN=true`、`NODE_ENV` 不是 `production`、`APP_URL` 是本機位址，且沒有設定 Discord。開發介面請用 `npm run ui:preview`，它會自行設定這些值。

## 安全基線

- 使用者與外部輸入的值一律以 `prepare()` 的參數傳入 SQL，不串接到語句裡。SQLite 使用 `node:sqlite`，MySQL 使用 mysql2，介面相同。
- Session cookie 設定 `HttpOnly`、`SameSite=Lax`，登入成功時換發 token 與 CSRF。
- 瀏覽器 API 的寫入動作需要 session 與 `x-csrf-token`。外部 `/api/v1/*` 只接受 API key，不使用登入 cookie。
- API key 管理位於 `/api/admin/api-keys`，需要有效管理員 session 與寫入 CSRF；外部 key 無法管理其他 key。
- v1 寫入需要 `Idempotency-Key`，業務變更、活動日誌與重試紀錄在同一資料庫交易提交，重試保留 24 小時。
- 每把 key 有獨立的 scopes、到期日與每分鐘限流；驗證不信任 proxy 的來源 IP 標頭。設定與遷移請見 [api.md](../docs/api.md)。
- OAuth state 存在 session，callback 會驗證。
- 所選面板的 Application API key 只放在後端 `.env`，不送到前端。

## 資料層

資料層的函式都回傳 Promise，呼叫時要 `await`。SQLite 使用 `node:sqlite`，一次執行一個查詢或一筆交易；MySQL 由 mysql2 在主執行緒非同步執行，等待資料庫時仍可處理其他請求；連線池最多 `MYSQL_POOL_SIZE` 條（預設 10），交易以外的查詢取用任一條空閒連線，不必等交易結束。寫入交易統一使用 `src/database/transaction.js`，在 `src/db.js` 之外組合多個資料函式時用 `db.atomic()`：最外層在讀取前先取得寫入鎖（SQLite 的 `BEGIN IMMEDIATE`、MySQL 的 Dash advisory lock），同一程序的交易依序執行。交易以 AsyncLocalStorage 追蹤，動作中 `await` 之後的查詢仍在同一筆交易內；內層呼叫改用 savepoint，所以需要交易的資料函式可以在 API 交易中呼叫，失敗時一起回復。先讀取再依結果寫回的步驟必須放在交易內，否則兩個請求可能在 `await` 之間交錯而互相覆蓋。交易內不要呼叫外部服務，交易結束前其他寫入都要等待。

MariaDB 和 MySQL 有兩處不同，都由 `src/database/` 處理。新增或更新同一列的語法，MySQL 用 `AS incoming`，MariaDB 用 `VALUES()`；SQL 一律寫成 SQLite 的 `ON CONFLICT … excluded.`，由 `mysqlQuery()` 轉換。MariaDB 11.6.2 起預設拒絕寫入交易開始後被別人改過的列，Dash 在每條連線關閉 `innodb_snapshot_isolation`，讓行為和 MySQL 相同。

刪除伺服器時移除本機的 `server_records` 紀錄。`user_log` 依 `log_retention_days` 清理，預設保留 90 天。`redeem_log` 用來防止同一帳號重複兌換，不受保留天數影響，只在代碼本身被刪除時一起移除。

## 登入規則

三個設定 `DISCORD_REQUIRE_GUILD`、`DISCORD_AUTO_JOIN`、`DISCORD_REQUIRE_ROLE` 決定誰能登入，留空時由社群 ID、Bot Token 與身分組 ID 推算。後台儲存的值放在 `config` 的 `login_require_guild`、`login_auto_join`、`login_require_role`，優先於 `.env`；`NULL` 表示沿用 `.env`。用法見 [登入規則](../docs/setup/configuration.md#登入規則)。

- 要求的檢查無法執行時，規則標為 `blocked`，登入開始與 OAuth callback 各擋一次，管理員沒有例外。訪客得到 `login_rules_invalid`，原因只寫在日誌與後台。
- 不要求加入社群時不呼叫 Bot API。`guilds.join` 只在自動加入生效時要求。自動加入關閉而使用者不在社群時，錯誤碼是 `guild_required`。
- `users.in_dc_server` 與 `agree_terms` 是上次登入的結果。站點不要求的檢查記為 `1`，後台與 `/api/v1` 以 `requirements` 標示這個站點是否要求該項檢查。登入後不會重新檢查，所以規則變嚴在下次登入生效。
- 每次登入都重新讀取資料庫的值，所以後台與 `npm run login:rules:*` 的變更不需重新啟動。
- 後台以 `POST /api/admin/settings/discord/rules` 修改規則，需要管理員 session 與 CSRF。`db.updateConfig` 不接受這三個欄位，儲存站點設定不會影響登入。
- 儲存時先擋下無法執行的規則。有檢查從關閉變成開啟時，會略過快取重新檢查 Discord，不是全部正常就拒絕；只有放寬時不需要 Discord 回應。請求附上畫面讀到的原值，與資料庫不同就回 `LOGIN_RULES_CHANGED`，寫入交易內會再比對一次。開放所有人登入，或管理員本人不符合新規則時，先回 `LOGIN_RULES_CONFIRM_REQUIRED` 與影響項目，由請求在 `confirmed` 帶回後才儲存。
- 後台先顯示規則，再由 `GET /api/admin/settings/discord/check` 補上檢查結果；`POST` 會重新檢查。單次請求逾時 5 秒，結果保留 60 秒，暫時失敗保留 15 秒，同時的請求共用一次檢查，被 Discord 限流時等到期限才再送出。

## 面板同步策略

登入時以 Discord ID 作為 `external_id` 搜尋所選面板的使用者，並以已保存的面板 ID、email、舊版 Discord ID username 補查；若已存在不同的 external ID，不能因 email 或 username 相同而接管。找不到才建立，資料變更時更新且保留密碼。兩種面板都以 Discord 使用者名稱（`discord_username`）作為 username；名稱被佔用或不符合 Pterodactyl 規則時，改用 `<名稱>-<Discord ID 末 4 碼>`，尚未取得使用者名稱的舊帳號保留原名。Pterodactyl 另傳姓名欄位（first_name 為站點名稱、last_name 為 Discord ID）；Pelican 傳 `is_managed_externally = true`，不傳姓名欄位。Discord 使用者名稱與顯示名稱都不作為身分證明。

`users.discord_username` 保存登入時取得的 Discord 使用者名稱，`panel_username`、`panel_managed_externally` 保存最近一次面板同步結果；`npm run db:init` 會為舊資料庫補上欄位。待確認的初始憑證保留加密密碼，讀取時使用最新同步名稱。`panel_binding` 會阻止直接更換已綁定的 provider／URL。`npm run environment:panel` 互動收集網址與隱藏金鑰，偵測 provider 後只詢問需要的選項，再預檢 Discord 身分及 server UUID／owner。確認後備份並重綁，最後把 `.env` 舊前綴欄位轉為共用設定。`-- --dry-run` 僅檢查，`--non-interactive --apply` 供自動化使用。更換面板時清空舊目錄及 sessions／待確認憑證，保留代幣、配額與密碼，詳見 [面板遷移](../docs/PANEL-MIGRATION.md)。

建立伺服器時會先檢查 Dash 配額，再呼叫所選面板的 Application API；Pelican 會從選定節點挑選可用 allocation。

新建面板帳號時會傳入獨立隨機密碼，首次登入 Dash 後以對話框提供帳號、電子郵件與密碼。既有面板帳號同步不會重設密碼。待確認的登入資料以 `SESSION_SECRET` 衍生的 AES-256-GCM 金鑰加密，綁定 Discord ID 與面板 ID，最長保留 24 小時；使用者確認保存或重設密碼後即刪除。重新整理頁面或再次登入仍可讀取未確認且未過期的提示。

登入資料僅由目前登入者的 `/api/panel/initial-credentials` 取得，不出現在 bootstrap、一般使用者資料或操作日誌中；確認刪除需通過 CSRF 驗證。若提示已過期、`SESSION_SECRET` 更換或使用者忘記密碼，可使用帳戶資訊中的「重置密碼」。此修正不會自動改動舊帳號的密碼。

本地 `server_records` 會保存由 Dash 建立及由管理員歸戶的面板伺服器，用來計算資源使用量與操作權限。歸戶紀錄先標為 `pending_claim`，使用者確認繼承前不計入已使用配額。所選面板的 URL 或 Application API key 缺失時，系統會使用 mock mode 建立本地伺服器資料，方便前端與流程測試。`NODE_ENV=production` 時不會建立這種伺服器，回傳 `PANEL_NOT_CONFIGURED`。切換面板類型或 URL 不會遷移既有面板 ID，已有綁定資料時啟動檢查會阻止直接切換，做法見 [更換面板](../docs/PANEL-MIGRATION.md#更換面板)。
