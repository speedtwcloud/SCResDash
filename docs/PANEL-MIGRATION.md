# Dash 面板設定、帳號與遷移

每套 Dash 同時使用一套面板，依 `PANEL_PROVIDER` 選擇執行邏輯；不需為不同面板建立不同的 Dash 使用者資料表。

| 欄位 | Pterodactyl | Pelican |
| --- | --- | --- |
| external_id | Discord ID（Dash 的 `discord_id`，即 Discord UID） | 同左 |
| username | Discord 使用者名稱（Dash 的 `discord_username`） | 同左 |
| first_name / last_name | 站點名稱 / Discord ID | 不傳送 |
| is_managed_externally | 不傳送 | `true` |

`discord_username` 是 Discord 帳號的使用者名稱（`/users/@me` 回傳的 `username`，新制下不會重複），Dash 存成小寫。`discord_name` 仍是顯示名稱（`global_name`，沒有時使用 `username`），只用於 Dash 介面；改顯示名稱不會改面板帳號。Pterodactyl 的 last_name 存 Discord ID，方便在面板上對照使用者；身分仍以 external ID 為準。

兩種面板都把 username 存成小寫。Pterodactyl 的 username 至少 3 個字元，頭尾須為英數字，Dash 會先去掉頭尾的符號。名稱已被其他面板帳號使用，或在 Pterodactyl 仍不符合規則時，改用 `<名稱>-<Discord ID 末 4 碼>`，例如 `ab-5678`。之後登入時，原名稱與備用名稱都視為正確，不會再改名。兩個名稱都被佔用時登入同步會失敗，需先在面板處理佔用的帳號。Pterodactyl 上去掉符號後沒有字元時（例如 `__`），沿用 Discord ID。

升級後尚未重新登入的使用者，Dash 還不知道其 Discord 使用者名稱：既有面板帳號保留原本的 username，此時新建的帳號使用 Discord ID。下次登入時，既有帳號會改成 Discord 使用者名稱（Pelican 原本是顯示名稱，Pterodactyl 原本是 Discord ID，last_name 也從顯示名稱改成 Discord ID），密碼與面板權限不變；使用者也可以改用 email 登入面板。名稱不作為歸屬證明；external ID 優先，沒有 external ID 時才相容舊版 UID username／email。不同 external ID 的帳號不會被接管。

Application API 回傳 `root_admin: true` 時，登入與遷移只核對身分並保存實際的面板帳號 ID、使用者名稱和外部管理狀態。Root 管理員的帳號資料與密碼請在託管面板管理。

Root 管理員登入 Dash 時，若尚未綁定 Discord external ID，或面板使用者名稱不是 Discord 使用者名稱或其備用名稱，儀表板會列出建議值。可關閉提示繼續使用 Dash，或前往面板後台手動更新。開啟「由外部管理」並非必要。

`npm run db:init` 會加入 `users.discord_username`、`panel_username` 和 `panel_managed_externally`，後兩者保存實際同步結果。SQLite 預設在啟動時執行；MySQL 預設不在啟動時更新結構，缺少 `discord_username` 時 Dash 會拒絕啟動並提示執行 `npm run db:init`，一鍵更新則會自動執行。Discord UID 繼續使用文字欄位，避免 JavaScript 大整數精度問題。伺服器與節點的既有 `ptero_*` 欄位名稱保留，兩種 provider 都透過同一組欄位操作，面板身分由 `panel_binding` 區隔。

## 互動設定精靈

新站依 [建置指南](SETUP.md) 執行 `npm --silent run setup`，會一併連接面板，不需要另外執行本頁的指令。既有站點要更換面板、金鑰或 Location 時，執行以下指令。

```sh
npm --silent run environment:panel
```

精靈依序進行：

1. 輸入面板根網址，例如 `https://panel.example.com`。提示以括號顯示目前值，留空沿用；不輸入 `/admin`、`/api` 或任何路徑。
2. 輸入 Application API Key，輸入與貼上都不會回顯。既有金鑰以 `************` 顯示，留空沿用原金鑰，修改網址也不會自動清掉它；沒有既有值時必須輸入。
3. 實際呼叫 Application API，透過 Egg／Nest 能力和使用者欄位偵測 provider，不必自行指定類型。網址或金鑰不正確時會說明原因並重新詢問，不會寫入任何設定。
4. 若是 Pterodactyl，列出並核對可用 Location，詢問預設 Location ID；只有一個 Location 且沒有存過其他值時直接使用。Pelican 跳過這一項。兩種面板都可選擇安裝完成後是否啟動新伺服器。Location 與啟動選項也在括號顯示目前值，留空沿用；舊 Location 在目標不存在時會要求重新選擇，不會默默改成另一個 ID。
5. 唯讀預檢既有帳號與 server UUID／owner，顯示結果。確認已停止所有 Dash 程序／副本後，回答 `yes` 才套用；預設回答為否。
6. 自動備份資料庫與原始 `.env`，同步帳號、重綁資料，最後替換 `.env` 的面板設定。Discord、SESSION_SECRET、資料庫連線等其他設定保留。

若只想檢查，可執行 `npm run environment:panel -- --dry-run`；不會詢問最後套用，也不建立備份或修改資料。檢查失敗、最後回答否或輸入時 Ctrl+C 都不會提前寫入設定。

API key 需具備讀取 users、servers、Egg／Nest 與更新 users 的權限；Pterodactyl 另需讀取 locations。預檢不能證明寫入權限，更新權限和外部管理欄位的支援在套用時驗證。新帳號正常登入建立時仍會收到初始密碼，既有帳號不會被重設密碼。

## 共用環境設定與舊版相容

精靈寫入以下欄位，兩種面板不再各保留一組網址／key：

```env
PANEL_PROVIDER=pelican
PANEL_URL=https://panel.example.com
PANEL_APPLICATION_API_KEY=your-application-api-key
PANEL_SERVER_START_ON_COMPLETION=true
```

只有 Pterodactyl 另存 `PANEL_DEFAULT_LOCATION_ID`。Dash 依 `PANEL_PROVIDER` 選擇 API、帳號格式和所需選項，Pelican 不讀 Location。執行時兩種 provider 都使用同一個 `env.activePanel`。

舊 `.env` 的 `PTERODACTYL_*`／`PELICAN_*` 面板設定仍相容讀取；精靈成功套用後移除舊面板欄位、共用欄位的重複賦值，以及 Pelican 不需要的 Location。當共用 `PANEL_APPLICATION_API_KEY` 明確存在時（包含空值），執行時整組採用共用設定，不會拿舊 URL／key 補缺而混接另一個面板。

程序環境優先於 `.env`。如果服務管理器、Docker 或 shell 提供面板環境變數，需同步改成同一組共用欄位並重新啟動；精靈不修改外部服務的設定。

## 既有站點切換面板

先完成託管面板本身的帳號、伺服器、節點與 Egg 遷移，保留完整 server UUID，數字 ID 可以改變。停止 Dash 後執行精靈，直接輸入新面板網址與 key，不需先編輯 `PANEL_PROVIDER` 或手動解開 binding。

成功後重新啟動 Dash，從後台重新同步節點／Egg，檢查啟用狀態、最低資源與節點設定，再開放建立伺服器。更換 binding 時會清空舊目錄，以免相同編號對應到另一個 Egg／節點，使用者需重新登入。

精靈也適用於 Pelican 轉 Pterodactyl、更換 URL，或在同一 Pelican 站點批次修正舊帳號名稱／外部管理旗標。它不安裝或轉換託管面板、不搬移伺服器檔案，也不自動刪除找不到的帳號或伺服器。

## 無人值守執行

自動化或沒有 TTY 的環境須明確加上 `--non-interactive`。API key 放在環境變數或 `.env`，參數只傳變數名稱，不直接傳金鑰：

```sh
npm run environment:panel -- --non-interactive --url https://target.example.com --key-env PANEL_APPLICATION_API_KEY --dry-run
npm run environment:panel -- --non-interactive --url https://target.example.com --key-env PANEL_APPLICATION_API_KEY --apply
```

Pterodactyl 可另傳 `--location 9`，兩種面板都可傳 `--start-on-completion false`。工具會核對實際 provider 和 Location；Pelican 若收到 `--location` 會拒絕。未傳 `--apply` 時無人值守模式只預覽；`--apply` 代表略過最後確認，執行前須自行確定所有 Dash 程序已停止。單純 `--apply` 在互動終端仍會詢問網址／key 和相關選項。

## 核對與資料保留

- 全部已連結的 Dash 帳號必須能用 Discord external ID，或無衝突的舊 UID username／email 找到唯一目標；不以相同的數字 panel ID 或顯示名稱猜測。未建面板帳號的使用者若目標也不存在，保持未連結，之後由正常登入建立。
- 帳號名稱沿用登入規則：已知 Discord 使用者名稱者改用該名稱，被佔用時改用備用名稱；不知道使用者名稱者保留目前名稱。名稱與備用名稱都被佔用，或兩位 Dash 使用者需要同一個名稱時，預檢會停止。
- 所有有效面板伺服器都必須以完整 UUID 找到唯一目標，且 owner 必須對應同一名 Discord 使用者。找不到、owner 不符、缺少 UUID、重複名稱或 email 佔用時停止，不會自動刪除或重建資源。
- 套用更新既有面板帳號，不傳 password 或管理角色。重新 GET 驗證 external ID、名稱、email 與 Pelican 外部管理旗標，再於資料庫交易內更新使用者及伺服器／node／Egg ID 和 binding。代幣、配額、Dash 管理權限、伺服器資源與日誌保留。
- 切換面板綁定時清除 sessions 和待確認的加密初始憑證；現有密碼仍有效，忘記時可從 Dash 重設。同一 binding 的帳號修正會保留提示，讀取時使用最新名稱。
- 預檢後使用者、伺服器、binding、目錄或憑證變更會使套用拒絕執行。工具使用 SQLite 寫入鎖或 MySQL 的 Dash 交易鎖。請先停止 Dash，因為面板 HTTP 操作和資料庫分別提交。

## 備份、失敗與還原

套用前會備份原始 `.env` 與資料庫，終端會顯示備份位置。

- SQLite 會在 `DATABASE_PATH` 所在目錄的 `backups/panel-<timestamp>-<random>/` 產生 `dash.sqlite`。
- MySQL 會在 `data/backups/panel-<timestamp>-<random>/` 產生 `dash.sql`，包含 Dash 資料表與交易快照。
- 請將備份存於私有位置並排除版本控制。預設的 `data/backups/` 已加入 Git 忽略。

網路或面板驗證失敗時，資料庫交易會回復。面板上已完成的帳號名稱／外部管理更新可能保留。修正原因後重跑相同命令即可繼續，更新具有冪等性。保持 Dash 停止，直到確認目標綁定完成。

資料庫已提交但 `.env` 寫入失敗時，工具會明確報告。保持服務停止，將 `.env` 的 provider、目標 URL/key 對齊偵測結果，或從備份還原。

還原前先停止 Dash 並保留失敗後的資料庫。SQLite 使用同一備份目錄內的 `dash.sqlite` 和 `.env`，並確認原本的 WAL／SHM 已移開。MySQL 將 `dash.sql` 匯入空的 MySQL 資料庫，再還原對應的 `.env` 並確認資料庫名稱與連線。面板端要另行確認帳號狀態與遷移結果。

## 驗證範圍

`tests/panel-provider.test.js`、`panel-login.test.js`、`panel-binding.test.js`、`panel-migration.test.js`、`panel-env.test.js`、`panel-prompts.test.js` 涵蓋 payload、帳號更新、密碼保留、SQLite 升級、預檢、重新對應、備份、失敗重試、互動確認、隱藏輸入、共用欄位重啟載入及舊設定相容。測試使用隔離 SQLite 和模擬 API；正式站點仍需執行預檢，驗證所部署面板版本與權限。

Pelican 欄位與名稱正規化依 [官方 User model](https://github.com/pelican/panel/blob/main/app/Models/User.php)；部署版本的 API 說明可依 [官方 API 文件指引](https://pelican.dev/docs/panel/advanced/api-docs/) 從面板 `/docs/api` 查看。
