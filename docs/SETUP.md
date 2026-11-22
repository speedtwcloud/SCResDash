# Dash 建置指南 / Setup Guide

Dash 需要 Node.js 24 以上。取得程式後，請從專案根目錄執行下列指令。Dash 直接提供靜態前端，執行服務所需的 HTTP 和 SQLite 模組由 Node.js 提供。`npm ci` 用於安裝 OpenWiki 開發工具。取得版本封包、升級與還原請參考 [版本安裝與更新](RELEASE.md)。

Use Node.js 24 or newer and run commands from the project root. The frontend is served as static files, and Node.js provides the runtime HTTP and SQLite modules. Run `npm ci` if you need the OpenWiki development tools. See the [release guide](RELEASE.md) for downloads, upgrades and rollback.

## 本機試跑 / Local Development

```sh
npm run environment:init
npm run db:init
npm run dev
```

預設網址為 `http://localhost:3000`。使用預設的開發模式時，可用開發登入試跑，未設定面板時會使用 mock 資料。`environment:init` 只在缺少 `.env` 時建立設定檔，並產生可跨重啟使用的 Session 金鑰。

Open `http://localhost:3000`. The development defaults allow local sign-in and mock panel operations. `environment:init` creates `.env` only if missing and saves a generated session secret for future restarts.

## 正式建置 / Production Setup

1. **網站與伺服器 / Website and server**

   執行 `npm run environment:app`，選擇 `production`、關閉開發登入，填入公開的 HTTPS 網址和本機監聽埠。Session 金鑰可使用精靈產生的值。請透過反向代理或 Tunnel 提供 HTTPS，並將流量轉送到 Dash 的監聽埠。

   Run `npm run environment:app`. Select `production`, disable development login, and enter your public HTTPS URL and local HTTP port. Keep the generated session secret and configure your reverse proxy or tunnel to forward HTTPS traffic to Dash.

2. **Discord OAuth 與 Bot / Discord OAuth and bot**

   在 Discord Developer Portal 準備 Application 的 Client ID 與 Client Secret，再執行 `npm run environment:discord`。Redirect URI 留空時使用 Dash 公開網址加上 `/auth/discord/callback`，例如 `https://dash.example.com/auth/discord/callback`。請把完全相同的網址登記到 Developer Portal。如需社群檢查、自動加入或條款身分組，請將 Bot 加入社群並在同一精靈填入 Bot Token、伺服器 ID 及所需的條款身分組 ID。

   Run `npm run environment:discord` with your Discord application's client ID and secret. A blank redirect URI uses your public Dash URL plus `/auth/discord/callback`. Register that exact URI in the Developer Portal. For guild checks, auto-join or a terms role, add the bot to the guild and enter the token, guild ID and applicable role ID.

3. **SQLite / SQLite database**

   要使用持久化的自訂路徑，先執行 `npm run environment:database`。相對路徑以專案根目錄為基準，預設為 `data/dash.sqlite`。修改路徑只會切換 Dash 使用的檔案。若要自訂初始品牌、語言或新使用者資源，先執行 `npm run environment:defaults`。選好路徑後執行 `npm run db:init`，建立資料庫、套用 schema 更新及初始化預設資料。

   Use `npm run environment:database` for a custom persistent path. The default is `data/dash.sqlite`, relative to the project root. Changing the setting selects a different file. Run `npm run environment:defaults` before `npm run db:init` if you want to customize the initial branding, language or resources. Use the admin console to edit settings for an existing site.

4. **Pterodactyl 或 Pelican / Pterodactyl or Pelican**

   在面板後台建立 **Application API Key**，執行 `npm run environment:panel`，輸入面板根網址及金鑰。精靈會偵測面板種類，若是 Pterodactyl 還會詢問 Location。通過預檢後確認儲存。既有站切換面板時，請先完成面板端遷移、停止 Dash，並依照 [面板設定與遷移指南](PANEL-MIGRATION.md) 預檢與套用。

   Create an **Application API key** in the hosting panel and run `npm run environment:panel`. Enter the panel root URL and key. The wizard detects the provider and prompts for a Location only for Pterodactyl. Review the preflight results and confirm to save. To switch providers on an existing site, follow the [panel migration guide](PANEL-MIGRATION.md).

5. **啟動與驗證 / Start and verify**

   執行 `npm start`。確認啟動訊息中的執行模式、Dash 網址、SQLite 路徑、Discord OAuth 與面板連線結果。用公開 HTTPS 網址實際登入一次，再執行 `npm run admin:promote -- <discord_id>` 將該帳號設為管理員。進入後台測試面板連線，同步節點與 Egg，確認使用者可以建立伺服器。其他上線檢查見 [安全規劃](SECURITY.md)。

   Run `npm start` and check the startup output for runtime mode, URL, SQLite, Discord OAuth and panel connectivity. Sign in through the public HTTPS URL, then promote your account with `npm run admin:promote -- <discord_id>`. Test the panel connection in the admin console, sync nodes and Eggs, and verify server creation. See the [security guide](SECURITY.md) for deployment checks.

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
| `npm run environment:database` | SQLite 路徑 / SQLite path |
| `npm run environment:defaults` | 初始品牌、語言與資源 / Initial branding, language and resources |
| `npm run environment:panel` | 偵測、設定或切換託管面板 / Detect, configure or switch hosting panels |

各分類使用同一份 `.env`。留空保留目前值，輸入 `-` 可清除有提供此選項的欄位。Session 金鑰提示輸入 `-` 會輪替金鑰，使用者需重新登入。機密欄位不回顯。`npm run environment:init -- --force` 會重設整份 `.env`，請先備份。保存後重啟 Dash，服務管理器或容器的同名環境變數優先。請將 `.env` 和資料庫備份存放於私有位置。

All categories use the same `.env`. Press Enter to keep a value or use `-` to clear fields that support it. At the session secret prompt, `-` rotates the secret and requires users to sign in again. Secret input is hidden. Back up `.env` before running `npm run environment:init -- --force`, which resets the entire file. Restart Dash after saving. Service or container environment variables take precedence. Keep `.env` and database backups private.
