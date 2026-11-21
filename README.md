# SpeedCloud Resource Dash

SpeedCloud Resource Dash 是一個給免費託管服務使用的資源面板。使用者可以透過 Discord 登入、查看資源額度、建立與管理伺服器、兌換代碼，並使用代幣擴充資源。系統可透過 Pterodactyl 或 Pelican Application API 管理面板資源，並使用 SQLite 儲存 Dash 自己的資料。

SpeedCloud Resource Dash is a resource dashboard for free hosting services. Users can sign in with Discord, view resource quotas, create and manage servers, redeem codes, and spend coins on resource upgrades. It connects to Pterodactyl or Pelican through the Application API and stores dashboard data in SQLite.

## 專案知識庫 / Project Wiki

專案已加入 OpenWiki 開發工具與 Codex 整合。安裝、初始化知識庫、更新 Wiki 與開啟互動圖譜的方式見 [OpenWiki 使用說明](docs/OPENWIKI.md)。

從 [OpenWiki 快速導覽](openwiki/quickstart.md) 查看架構、功能流程與開發入口。

The project includes OpenWiki development tools and Codex integration. See the [OpenWiki guide](docs/OPENWIKI.md) to install the tools, initialize and update the wiki, and browse the interactive graph.

Start with the [OpenWiki quickstart](openwiki/quickstart.md) for architecture, workflows, and development entrypoints.

## 功能 / Features

- Discord OAuth2 登入、社群成員檢查、條款身分組檢查，以及可選的 OAuth 自動加入社群。
- 首次登入自動建立面板帳號與隨機密碼，並顯示可複製的登入資料；保存後不再提示，遺失時可重置密碼。
- Pterodactyl / Pelican Application API 整合，用於使用者、節點、Egg、伺服器與資源調整。
- SQLite 儲存 Dash 設定、使用者、兌換碼、操作日誌、節點、Egg、伺服器紀錄與資源價格。
- 管理員控制台，包含 Dashboard 設定、面板同步、用戶管理、代碼管理、操作日誌與伺服器管理。
- 管理員可將尚未歸戶的面板伺服器指派給使用者，由使用者確認繼承後納入資源配額。
- 代幣擴充資源、兌換碼獎勵與多語言檔案結構。
- 內建 `zh-TW` 與 `en-US` 語言包。

- Discord OAuth2 login, guild membership checks, terms-role checks, and optional OAuth guild auto-join.
- Automatic panel account creation with a random password and a sign-in details dialog. Copy and save the details once, or reset the password if needed.
- Pterodactyl / Pelican Application API integration for users, nodes, Eggs, servers, and resource changes.
- SQLite storage for dashboard settings, users, redeem codes, logs, nodes, Eggs, server records, and resource prices.
- Admin console for dashboard settings, panel sync, user management, code management, logs, and server management.
- Admins can assign unlinked panel servers to users; users confirm inheritance before those servers count toward their quota.
- Coin-based resource upgrades, redeem code rewards, and folder-based language packs.
- Built-in `zh-TW` and `en-US` locale packs.

## 需求 / Requirements

- Node.js 24 或更新版本。
- Discord Application，並設定 OAuth2 Redirect URI。
- Discord Bot。如果需要檢查社群成員、條款身分組或自動加入社群，就必須設定 Bot。
- Pterodactyl 或 Pelican Application API key。請使用 Application API key，不是 Client API key。

- Node.js 24 or newer.
- A Discord Application with OAuth2 Redirect URI configured.
- A Discord Bot if you want membership checks, terms-role checks, or OAuth guild auto-join.
- A Pterodactyl or Pelican Application API key. Use an Application API key, not a Client API key.

## 快速建置 / Quick Setup

建立 `.env` 並初始化 SQLite：

Create `.env` and initialize SQLite:

```powershell
npm run setup
```

這會依序執行：

This runs:

```powershell
npm run setup:env
npm run db:init
```

`setup:env` 不會覆蓋已存在的 `.env`。如果真的要重新用 `.env.example` 覆蓋 `.env`：

`setup:env` will not overwrite an existing `.env`. To recreate `.env` from `.env.example`:

```powershell
npm run setup:env -- --force
```

接著打開 `.env`，填入 Discord OAuth2、Discord Bot、APP_URL、SESSION_SECRET 與資料庫路徑。面板設定交給互動精靈，不需手填：

Then edit `.env` for Discord OAuth2, Discord Bot, APP_URL, SESSION_SECRET, and database settings. Configure the panel through the interactive wizard:

```sh
npm run panel:setup
```

Discord Developer Portal 的 Redirect URI 必須與 `DISCORD_REDIRECT_URI` 完全一致，例如：

The Discord Developer Portal Redirect URI must exactly match `DISCORD_REDIRECT_URI`, for example:

```text
https://your-domain.example/auth/discord/callback
```

開發模式啟動：

Start in development mode:

```powershell
npm run dev
```

啟動服務（是否為正式環境由 `.env` 的 `NODE_ENV` 決定）：

Start the service (`NODE_ENV` in `.env` controls the runtime mode):

```powershell
npm start
```

預設本機網址是 `http://localhost:3000`。

The default local URL is `http://localhost:3000`.

正式上線前，請將 `.env` 設為 `NODE_ENV=production`、`ALLOW_DEV_LOGIN=false`，設定公開的 HTTPS `APP_URL`、固定且足夠長的 `SESSION_SECRET`，並填好 Discord OAuth 與所選面板的 Application API URL／key。`npm start` 不會自動修改這些設定；若所選面板的 URL 或 key 缺失，Dash 會進入只適合本機測試的 mock mode。正式環境的其他檢查見 [安全規劃](docs/SECURITY.md)。

Before deployment, set `NODE_ENV=production` and `ALLOW_DEV_LOGIN=false` in `.env`, use a public HTTPS `APP_URL` and a stable, long `SESSION_SECRET`, and configure Discord OAuth plus the selected panel's Application API URL/key. `npm start` does not change these settings. If the selected panel URL or key is missing, Dash enters mock mode for local testing. See the [security checklist](docs/SECURITY.md) for the remaining deployment checks.

啟動訊息以英文顯示 HTTP 監聽埠、設定的 `APP_URL`、SQLite 初始化與 Discord OAuth 狀態。`APP_URL` 不代表外部網路已能連入；面板設定完整時會在背景檢查 Application API，之後顯示 `reachable` 或精簡的失敗原因，不會阻擋 HTTP 啟動。若看到非本機 `APP_URL` 搭配非 production 模式的警告，正式上線前請設定 `NODE_ENV=production`。Node.js 的 `SQLite is an experimental feature` 是內建 SQLite 模組的提示，不表示缺少套件。

Startup logs report the HTTP port, configured `APP_URL`, SQLite initialization, and Discord OAuth status in English. `APP_URL` does not prove external access. When panel settings are complete, Dash checks the Application API in the background and then reports `reachable` or a brief failure reason without blocking the HTTP listener. Set `NODE_ENV=production` before deploying a nonlocal `APP_URL`. Node.js's `SQLite is an experimental feature` warning refers to its built-in SQLite module; it does not mean a package is missing.

`npm start` 顯示的 `resource-dash@0.1.0` 是 `package.json` 中固定的套件名稱與版本，無法隨面板或站點設定自動改變。下一行的 `[Dash] Service: <站點名稱> (<面板類型> panel)` 會在每次啟動時讀取後台 Dashboard Settings 儲存的站點名稱，以及 `.env` 的 `PANEL_PROVIDER`；修改後重新啟動即可看到新值。

The `resource-dash@0.1.0` line printed by `npm start` comes from the fixed package name and version in `package.json`. The following `[Dash] Service: <site name> (<panel provider> panel)` line uses the site name saved in Dashboard Settings and `PANEL_PROVIDER` from `.env`; restart Dash to see updated values.

## 面板類型 / Panel Provider

執行 `npm run panel:setup`（或相同功能的 `npm run panel:migrate`），依提示輸入面板網址與隱藏的 Application API Key。精靈會偵測面板類型，只在 Pterodactyl 詢問並核對 Location，接著檢查既有帳號與伺服器。確認套用後才備份、遷移及更新 `.env`，Discord 等其他設定保持原值。

Run `npm run panel:setup` (or its `panel:migrate` alias), enter the panel address and hidden Application API key, and review the detected provider and existing data checks. Only Pterodactyl asks for a verified Location ID. After the final confirmation, the tool backs up, migrates, and saves panel settings while preserving unrelated `.env` values.

兩種面板共用一組設定，以下是精靈產出的範例，不需手填；Dash 根據 `PANEL_PROVIDER` 選擇 API 與帳號規則：

Both providers share one configuration group, generated by the wizard:

```env
PANEL_PROVIDER=pelican
PANEL_URL=https://panel.example.com
PANEL_APPLICATION_API_KEY=your-application-api-key
PANEL_SERVER_START_ON_COMPLETION=true
```

Pterodactyl 另保存 `PANEL_DEFAULT_LOCATION_ID`；Pelican 不使用該欄位。舊版前綴設定仍可讀取，精靈成功套用後會將它們移除並轉成共用欄位。更新程式碼本身不會覆寫實際 `.env`。

Pterodactyl also saves `PANEL_DEFAULT_LOCATION_ID`; Pelican does not use it. Old prefixed settings remain readable until the wizard replaces them with common fields. Updating code alone does not overwrite `.env`.

Pelican 使用 `/api/application/eggs` 同步 Egg；建立伺服器時，Dash 會從選定節點查找可用 allocation。完成設定後，先在管理員控制台執行連接測試，再同步節點與 Egg，確認可用狀態後才開放建立伺服器。

Pelican syncs Eggs from `/api/application/eggs`. When creating a server, Dash selects a free allocation on the chosen node. After configuration, test the connection in the admin console, sync nodes and Eggs, and review which entries should be enabled before allowing server creation.

**帳號規則：**Pterodactyl 維持 `username = Discord ID`、`external_id = Discord ID`，並使用 first/last name。Pelican 使用 `username = discord_name`、`external_id = Discord ID`、`is_managed_externally = true`；`discord_name` 是 Dash 保存的 Discord 顯示名稱，Pelican 會將它轉成小寫。登入會更新名稱與外部管理狀態，但不重設既有密碼。名稱不作為帳號歸屬依據；顯示名稱重複或已被面板其他帳號使用時會拒絕同步，需先解決撞名。

**Account rules:** Pterodactyl keeps Discord IDs as usernames/external IDs and uses first/last names. Pelican uses Dash's saved Discord display name (`discord_name`) as the username, the Discord ID as `external_id`, and `is_managed_externally = true`. Pelican lowercases names. Login synchronizes names and management status without resetting existing passwords. Display names do not prove ownership; duplicate or occupied names must be resolved before synchronization.

**既有資料遷移：**先完成託管面板本身的遷移並停止 Dash，再執行精靈輸入新面板資訊。工具會核對 Discord 身分與 server UUID／owner，保留密碼、代幣和配額；確認套用後才更新資料庫及 `.env`。查不到帳號、UUID 不符、撞名或權限不足時停止。

**Existing data migration:** Migrate the hosting panel itself and stop Dash, then run the wizard with the new address/key. It verifies Discord identities and server UUIDs/owners, preserves passwords, balances and quotas, and updates SQLite/.env only after confirmation. Missing accounts, mismatched UUIDs, name collisions or insufficient permissions stop the operation.

```sh
npm run panel:setup
# 只檢查，不寫入 / Read-only checks:
npm run panel:setup -- --dry-run
```

腳本不搬移面板資料或伺服器檔案。無人值守參數、檢查範圍、備份與還原見 [面板設定與遷移指南](docs/PANEL-MIGRATION.md)。

The script does not move hosted panel data or server files. See the [panel setup and migration guide](docs/PANEL-MIGRATION.md) for automation, validation limits and recovery.

## 建置命令 / Setup Commands

從 `.env.example` 建立 `.env`：

Create `.env` from `.env.example`:

```powershell
npm run setup:env
```

初始化或遷移 SQLite：

Initialize or migrate SQLite:

```powershell
npm run db:init
```

一次執行兩個步驟：

Run both steps:

```powershell
npm run setup
```

`db:init` 會在資料庫不存在時建立 SQLite 檔案、套用 schema 更新、建立預設設定與資源價格，並清理舊的已刪除伺服器紀錄。它會讀取 `.env` 裡的 `DATABASE_PATH`。

`db:init` creates the SQLite file if needed, applies schema updates, seeds default config/resource prices, and removes old deleted server records. It uses `DATABASE_PATH` from `.env`.

## 環境設定 / Environment Settings

`.env` 只放執行時設定與機密資料，例如：

`.env` should only contain runtime settings and secrets, such as:

- APP_URL、PORT、SESSION_SECRET
- 官網、面板、Discord、文檔、條款與隱私政策連結
- Discord OAuth2 client ID / secret
- Discord Bot token、guild ID、terms role ID
- Dash API 開關、預設限流、代幣調整上限與 CORS origin（key 由後台管理）
- 精靈管理的 `PANEL_PROVIDER`、共用 URL／Application API key 與 provider 所需選項
- SQLite `DATABASE_PATH`

- APP_URL, PORT, SESSION_SECRET
- official site, panel, Discord, docs, terms, and privacy links
- Discord OAuth2 client ID / secret
- Discord Bot token, guild ID, and terms role ID
- Dash API availability, default rate limit, adjustment limit and allowed origins (keys are managed in Admin)
- Wizard-managed `PANEL_PROVIDER`, common URL/Application API key, and provider options
- SQLite `DATABASE_PATH`

由 Dash 管理的設定會存進資料庫，並在管理員控制台修改：

Dashboard-owned settings are stored in the database and edited from the admin console:

- 組織名稱、網站圖示、登入頁橫幅、側邊欄橫幅、背景圖
- 深淺色主題、區塊顏色、側邊欄顏色、透明度與背景模糊
- 預設語言
- 新用戶預設資源與代幣
- 資源價格與建立伺服器收費比例
- 操作日誌保留天數

- organization name, site icon, login banner, sidebar banner, background image
- light/dark theme colors, panel/sidebar colors, opacity, and background blur
- default language
- default user resources and coins
- resource prices and server creation cost ratio
- activity log retention days

這些資料不應該再加回 `.env.example`，避免設定來源變得混亂。

Do not add these values back into `.env.example`; they are database-owned settings.

## Dash API

外部服務可透過 `/api/v1/*` 呼叫 Dash。到 **系統設定 → Dash API** 建立 API key，選擇權限、有效期限與呼叫上限。完整 key 只顯示一次，可隨時撤銷或輪替。

External services call `/api/v1/*` with `Authorization: Bearer <API_KEY>` or `X-API-Key`. Keys have individual permissions, expiry, rate limits, and audit records. POST requests require JSON and an `Idempotency-Key` to prevent duplicate writes during retries.

```env
DASH_API_ENABLED=true
DASH_API_RATE_LIMIT=60
DASH_API_MAX_COIN_ADJUSTMENT=10000
DASH_API_CORS_ORIGINS=
```

完整端點、範例與舊版遷移說明：[docs/api.md](docs/api.md)。機器可讀規格：[OpenAPI](docs/openapi.json)。舊 `/api/bot/*` 已移除，呼叫端需改用新版 endpoint 與新 key。

See [API documentation](docs/api.md) for endpoints, JavaScript/Python examples, limits and migration steps. The former API routes and shared token are retired. Use `npm run api:keys -- --help` for local key administration.

## 管理員命令 / Admin CLI

使用者至少登入過一次後，可以用 Discord ID 將他設為管理員：

After a user signs in once, promote them with their Discord ID:

```powershell
npm run admin:promote -- <discord_id>
```

移除管理員權限：

Remove admin permission:

```powershell
npm run admin:demote -- <discord_id>
```

查看狀態：

Check status:

```powershell
npm run admin:status -- <discord_id>
```

也可以直接執行腳本：

Direct script usage also works:

```powershell
node scripts/user-admin.js promote <discord_id>
node scripts/user-admin.js demote <discord_id>
node scripts/user-admin.js status <discord_id>
```

如果 Windows PowerShell 擋下 `npm.ps1`，可以改用 `npm.cmd`：

If Windows PowerShell blocks `npm.ps1`, use `npm.cmd`:

```powershell
npm.cmd run admin:promote -- 1097430641915744278
```

## 語言包 / Language Packs

語言檔位於 `public/locales/<language-code>/`：

Language files live in `public/locales/<language-code>/`:

```text
public/locales/
  zh-TW/
    manifest.json
    common.json
    community.json
    auth/
    dash/
    admin/
      servers.json
      settings/
        api.json
        discord.json
    errors/
      app.json
    dialogs/
  en-US/
    manifest.json
    common.json
    community.json
    auth/
    dash/
    admin/
      servers.json
      settings/
        api.json
        discord.json
    errors/
      app.json
    dialogs/
```

每個語言資料夾都有 `manifest.json`，用來列出需要載入的 JSON 檔案。新增 UI 文字時，請同時新增到 `zh-TW` 和 `en-US`，避免切換語言時缺字或 fallback。

Each language folder has a `manifest.json` that lists the JSON files to load. When adding a new UI string, add the same key to both `zh-TW` and `en-US` to avoid missing translations or fallback text.

語言包結構與 key 命名方式可參考 [public/locales/README.md](public/locales/README.md)。

See [public/locales/README.md](public/locales/README.md) for locale layout and key naming style.

## 驗證與其他文件 / Validation and documentation

修改後可執行 `npm run check` 檢查 JavaScript、JSON 與雙語語言包，並執行 `npm test` 跑自動化測試；測試使用獨立的本機資料庫與 HTTP 伺服器。

Run `npm run check` for JavaScript, JSON and locale parity, then `npm test` for automated tests. Tests use isolated local databases and HTTP servers.

- [版本安裝與更新 / Release installation and updates](docs/RELEASE.md)：從 Release 封包或版本標籤安裝、正式環境設定、資料備份、升級與回復。此專案沒有編譯步驟，原始碼即為可執行版本。
- [架構筆記 / Architecture](docs/ARCHITECTURE.md)：服務分層、面板同步與資料儲存。
- [安全規劃 / Security](docs/SECURITY.md)：已實作保護與上線前檢查。
- [API 文件 / API documentation](docs/api.md)：外部 API 欄位、單位、範例與限制。
- [品牌素材 / Brand assets](public/assets/brand/README.md)：內建品牌圖片及選擇規則。

`docs/community-redesign.md`、`docs/sky-club-redesign.md`、`docs/orbit-navigation.md` 是改版當時的設計與驗證紀錄；其中提到的 `tmp/community-qa/` 產物不隨版本庫提供。

## 開發注意事項 / Development Notes

- 給使用者看的頁面說明要短、自然、直觀。除非是管理員頁面，否則不要使用太多實作名詞。
- 對話框請使用 SweetAlert2。
- `.env` 必須保密，不要把 Discord secret、Bot token 或 Application API key 暴露到前端。
- 目前使用 SQLite。未來如果要改 MySQL，請維持資料庫操作集中在資料層，不要直接在 route handler 到處寫 SQL。
- 刪除伺服器會移除本機 `server_records` 紀錄；操作日誌仍由 `log_retention_days` 控制保留天數。
- `redeem_log` 不會被 `log_retention_days` 清理，因為它用來防止同一帳號重複兌換同一個代碼。

- Keep user-facing subtitles short, natural, and clear. Avoid implementation-heavy terms unless the page is for admins.
- Use SweetAlert2 for dialogs.
- Keep `.env` private. Never expose Discord secrets, Bot tokens, or Application API keys to the browser.
- The project currently uses SQLite. If you move to MySQL later, keep database access behind the data layer instead of writing SQL directly in route handlers.
- Deleting a server removes its local `server_records` row; activity logs are still controlled by `log_retention_days`.
- `redeem_log` is not pruned by `log_retention_days` because it prevents the same account from redeeming the same code again.
