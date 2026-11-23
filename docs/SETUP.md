# Dash 建置指南 / Setup Guide

Dash 需要 Node.js 24 以上。請從專案根目錄執行下列指令。SQLite 使用 Node.js 內建模組。若使用 MySQL，先執行 `npm ci --omit=dev` 安裝連線套件。`npm ci` 也會安裝 OpenWiki 開發工具。取得版本封包、升級與還原請參考 [版本安裝與更新](RELEASE.md)。

Use Node.js 24 or newer and run commands from the project root. SQLite uses the built-in Node.js module. For MySQL, run `npm ci --omit=dev` to install the driver. Use `npm ci` to include the OpenWiki development tools. See the [release guide](RELEASE.md) for downloads, upgrades and rollback.

## 本機試跑 / Local Development

```sh
npm run environment:init
npm run environment:database
npm run dev
```

首次試跑時，在資料庫精靈選 `sqlite` 並確認初始化。預設網址為 `http://localhost:3000`。開發模式可用開發登入，未設定面板時會使用 mock 資料。

On first run, choose `sqlite` and confirm initialization. Open `http://localhost:3000`. The development defaults allow local sign-in and mock panel operations.

## 正式建置 / Production Setup

1. **網站與伺服器 / Website and server**

   執行 `npm run environment:app`，選擇 `production`、關閉開發登入，填入公開的 HTTPS 網址和本機監聽埠。Session 金鑰可使用精靈產生的值。請透過反向代理或 Tunnel 提供 HTTPS，並將流量轉送到 Dash 的監聽埠。

   Run `npm run environment:app`. Select `production`, disable development login, and enter your public HTTPS URL and local HTTP port. Keep the generated session secret and configure your reverse proxy or tunnel to forward HTTPS traffic to Dash.

2. **Discord OAuth 與 Bot / Discord OAuth and bot**

   在 Discord Developer Portal 準備 Application 的 Client ID 與 Client Secret，再執行 `npm run environment:discord`。Redirect URI 留空時使用 Dash 公開網址加上 `/auth/discord/callback`，例如 `https://dash.example.com/auth/discord/callback`。請把完全相同的網址登記到 Developer Portal。如需社群檢查、自動加入或條款身分組，請將 Bot 加入社群並在同一精靈填入 Bot Token、伺服器 ID 及所需的條款身分組 ID。

   Run `npm run environment:discord` with your Discord application's client ID and secret. A blank redirect URI uses your public Dash URL plus `/auth/discord/callback`. Register that exact URI in the Developer Portal. For guild checks, auto-join or a terms role, add the bot to the guild and enter the token, guild ID and applicable role ID.

3. **資料庫 / Database**

   要自訂初始品牌、語言或新使用者資源，可先執行 `npm run environment:defaults`。接著執行 `npm run environment:database`，選擇 SQLite 或 MySQL。全新資料庫在最後回答 `y` 建立資料表與預設資料。搬好的 SQLite 或已匯入的 MySQL 請回答 `n`，只儲存設定。詳見[資料庫設定與搬遷](#資料庫設定與搬遷--database-setup-and-moving-data)。

   To customize initial branding, language or resources, run `npm run environment:defaults` first. Run `npm run environment:database` and choose SQLite or MySQL. Answer `y` to initialize a new database or `n` to save the connection settings for a restored database. See [database setup and moving data](#資料庫設定與搬遷--database-setup-and-moving-data).

4. **Pterodactyl 或 Pelican / Pterodactyl or Pelican**

   在面板後台建立 **Application API Key**，執行 `npm run environment:panel`，輸入面板根網址及金鑰。精靈會偵測面板種類，若是 Pterodactyl 還會詢問 Location。通過預檢後確認儲存。既有站切換面板時，請先完成面板端遷移、停止 Dash，並依照 [面板設定與遷移指南](PANEL-MIGRATION.md) 預檢與套用。

   Create an **Application API key** in the hosting panel and run `npm run environment:panel`. Enter the panel root URL and key. The wizard detects the provider and prompts for a Location only for Pterodactyl. Review the preflight results and confirm to save. To switch providers on an existing site, follow the [panel migration guide](PANEL-MIGRATION.md).

5. **啟動與驗證 / Start and verify**

   執行 `npm start`。確認啟動訊息中的執行模式、Dash 網址、資料庫種類、Discord OAuth 與面板連線結果。用公開 HTTPS 網址實際登入一次，再執行 `npm --silent run admin`，選擇 **Add admin** 並輸入該帳號的 Discord ID。進入後台測試面板連線，同步節點與 Egg，確認使用者可以建立伺服器。其他上線檢查見 [安全規劃](SECURITY.md)。

   Run `npm start` and check the startup output for runtime mode, URL, database, Discord OAuth and panel connectivity. Sign in through the public HTTPS URL, then open `npm --silent run admin`, choose **Add admin**, and enter your Discord ID. Test the panel connection in the admin console, sync nodes and Eggs, and verify server creation. See the [security guide](SECURITY.md) for deployment checks.

## 資料庫設定與搬遷 / Database Setup and Moving Data

- **SQLite** 預設使用 `data/dash.sqlite`，相對路徑以專案根目錄為基準。搬到新主機時，先停止原站並備份 SQLite，再將精靈指向搬好的檔案。
- **MySQL** 使用 MySQL 8.0.19 以上。請輸入主機、連接埠（預設 `3306`）、資料庫名稱、使用者與密碼。跨主機連線可開啟 TLS，使用系統信任的 CA 或指定 PEM 檔。若確認初始化且資料庫不存在，Dash 會嘗試建立它。沒有建立資料庫權限時，可由管理員先建立資料庫，再授權 Dash 建表與存取。
- 最後的初始化提示預設為否。回答 `n` 只更新 `.env`，也會關閉啟動時的自動初始化。Dash 啟動時會檢查現有 schema 與面板綁定。之後可從精靈補做，或明確執行 `npm run db:init` 更新 schema、寫入缺少的預設資料及執行清理。舊有 SQLite 站點在尚未使用精靈、也未設定 `DATABASE_AUTO_INIT` 時仍沿用自動初始化。
- 從另一種引擎搬遷時，請先在外部完成轉換與匯入，保留原本的 `SESSION_SECRET`，再設定新資料庫並跳過初始化。精靈只處理連線與初始化。

- **SQLite** defaults to `data/dash.sqlite`, relative to the project root. To move hosts, stop Dash, back up SQLite, and point the wizard at the restored file.
- **MySQL** requires version 8.0.19 or newer. Enter the host, port (default `3306`), database name, user and password. For a remote connection, the wizard can enable verified TLS using the system trust store or a PEM CA file. With initialization approved, Dash can create a missing database if the account has permission. A database administrator can provision it in advance.
- Initialization defaults to no. Choosing `n` saves `.env` and disables startup initialization. Startup checks the existing Dash schema and panel binding. To apply schema updates, fill in missing defaults and run cleanup later, rerun the wizard or use `npm run db:init`. Existing SQLite deployments retain startup initialization until configured through the wizard or via `DATABASE_AUTO_INIT`.
- To switch engines, convert and import the data first, keep your existing `SESSION_SECRET`, then configure the connection and skip initialization.

## 設定指令 / Environment Commands

使用 `npm run environment:setup` 開啟互動選單，或直接執行下表的指令。在 Windows PowerShell 遇到 `npm.ps1` 執行限制時可改用 `npm.cmd`。想隱藏 npm 的開頭訊息，可使用 `npm --silent run environment:setup`。

Open the menu with `npm run environment:setup` or run a category directly. Use `npm.cmd` if PowerShell blocks `npm.ps1`. Use `npm --silent run` to hide npm's opening lines.

| 指令 / Command | 功能 / Purpose |
| --- | --- |
| `npm run environment:init` | 缺少 `.env` 時以預設值建立 / Initialize `.env` if missing |
| `npm run environment:app` | 網址、埠、執行模式、開發登入及 Session 金鑰 / URL, port, runtime mode, development login and session secret |
| `npm run environment:discord` | Discord OAuth、Bot、社群與條款身分組 / Discord OAuth, bot, guild and terms role |
| `npm run environment:links` | 官網、文件、社群邀請與政策連結 / Website, docs, community invite and policy links |
| `npm run environment:api` | API 開關、限流、代幣調整上限與 CORS / API availability, rate limit, coin adjustment limit and CORS |
| `npm run environment:database` | SQLite／MySQL 設定與選用初始化 / SQLite or MySQL configuration and optional initialization |
| `npm run environment:defaults` | 初始品牌、語言與資源 / Initial branding, language and resources |
| `npm run environment:panel` | 偵測、設定或切換託管面板 / Detect, configure or switch hosting panels |

各分類使用同一份 `.env`。留空保留目前值，輸入 `-` 可清除有提供此選項的欄位。Session 金鑰提示輸入 `-` 會輪替金鑰，使用者需重新登入。機密欄位不回顯。`npm run environment:init -- --force` 會重設整份 `.env`，請先備份。保存後重啟 Dash，服務管理器或容器的同名環境變數優先。請將 `.env` 和資料庫備份存放於私有位置。

All categories use the same `.env`. Press Enter to keep a value or use `-` to clear fields that support it. At the session secret prompt, `-` rotates the secret and requires users to sign in again. Secret input is hidden. Back up `.env` before running `npm run environment:init -- --force`, which resets the entire file. Restart Dash after saving. Service or container environment variables take precedence. Keep `.env` and database backups private.
