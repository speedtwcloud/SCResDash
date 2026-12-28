# SCResDash

SCResDash（SpeedCloud Resource Dashboard）是一個給免費託管服務使用的資源面板。使用者可以透過 Discord 登入、查看資源額度、建立與管理伺服器、兌換代碼，並使用代幣擴充資源。系統可透過 Pterodactyl 或 Pelican Application API 管理面板資源，並使用 SQLite 或 MySQL 儲存 SCResDash 自己的資料。

SCResDash (SpeedCloud Resource Dashboard) is a resource dashboard for free hosting services. Users can sign in with Discord, view resource quotas, create and manage servers, redeem codes, and spend coins on resource upgrades. It connects to Pterodactyl or Pelican through the Application API and stores dashboard data in SQLite or MySQL.

![會員儀表板：伺服器、資源用量與帳號資訊](https://github.com/speedtwcloud/SCResDash/raw/main/docs/images/dashboard.jpg)

![管理員控制台：用戶與伺服器統計、各項管理入口](https://github.com/speedtwcloud/SCResDash/raw/main/docs/images/admin.jpg)

圖中為示範資料。Screenshots show demo data.

## 快速建置 / Quick Setup

需要 Node.js 24 以上。從 GitHub 上的 [建置指南](https://github.com/speedtwcloud/SCResDash/blob/main/docs/SETUP.md) 開始，依序做完五個步驟。安裝後執行 `npm --silent run setup`，回答約 10 題就能設定網站、Discord 登入、資料庫與託管面板。`npm --silent run setup:check` 會列出還沒完成的事。

Requires Node.js 24 or newer. Follow the five steps of the [setup guide on GitHub](https://github.com/speedtwcloud/SCResDash/blob/main/docs/SETUP.en.md). After installing, `npm --silent run setup` asks about ten questions to set up the website, Discord sign-in, database and hosting panel. `npm --silent run setup:check` lists what is left to do.

目前的正式版 v1.0.0 還沒有這兩個指令，請依 [v1.0.0 的建置指南](https://github.com/speedtwcloud/SCResDash/blob/v1.0.0/docs/SETUP.md) 安裝。 The current release, v1.0.0, does not have these two commands yet. Follow its [own setup guide](https://github.com/speedtwcloud/SCResDash/blob/v1.0.0/docs/SETUP.md) instead.

- [開始與安裝](https://github.com/speedtwcloud/SCResDash/blob/main/docs/setup/getting-started.md)
- [SCResDash 設定](https://github.com/speedtwcloud/SCResDash/blob/main/docs/setup/configuration.md)
- [系統服務與自動啟動](https://github.com/speedtwcloud/SCResDash/blob/main/docs/setup/service.md)
- [網頁伺服器配置](https://github.com/speedtwcloud/SCResDash/blob/main/docs/setup/webserver.md)
- [首次登入與驗收](https://github.com/speedtwcloud/SCResDash/blob/main/docs/setup/first-login.md)
- [上線安全檢查](https://github.com/speedtwcloud/SCResDash/blob/main/docs/setup/security.md)

## 功能 / Features

- 站點外掛、主題與語言包可從後台管理。[外掛與主題指南](https://github.com/speedtwcloud/SCResDash/blob/main/docs/PLUGINS.md) · [Plugin and theme guide](https://github.com/speedtwcloud/SCResDash/blob/main/docs/PLUGINS.md)
- Discord OAuth2 登入。可選擇是否要求加入社群、自動加入社群，以及檢查條款身分組。
- 首次登入自動建立面板帳號與隨機密碼，並顯示可複製的登入資料；保存後不再提示，遺失時可重置密碼。
- Pterodactyl / Pelican Application API 整合，用於使用者、節點、Egg、伺服器與資源調整。
- SQLite 或 MySQL 儲存 SCResDash 設定、使用者、兌換碼、操作日誌、節點、Egg、伺服器紀錄與資源價格。
- 管理員控制台，包含 Dashboard 設定、面板同步、用戶管理、代碼管理、操作日誌與伺服器管理。
- 管理員可將尚未歸戶的面板伺服器指派給使用者，由使用者確認繼承後納入資源配額。
- 代幣擴充資源、兌換碼獎勵與多語言檔案結構。
- 內建 `zh-TW` 與 `en-US` 語言包。

- Discord OAuth2 login, with optional server membership, automatic join and terms-role requirements.
- Automatic panel account creation with a random password and a sign-in details dialog. Copy and save the details once, or reset the password if needed.
- Pterodactyl / Pelican Application API integration for users, nodes, Eggs, servers, and resource changes.
- SQLite or MySQL storage for dashboard settings, users, redeem codes, logs, nodes, Eggs, server records, and resource prices.
- Admin console for dashboard settings, panel sync, user management, code management, logs, and server management.
- Admins can assign unlinked panel servers to users; users confirm inheritance before those servers count toward their quota.
- Coin-based resource upgrades, redeem code rewards, and folder-based language packs.
- Built-in `zh-TW` and `en-US` locale packs.

## Dash API

外部服務可透過 `/api/v1/*` 呼叫 SCResDash。到 **系統設定 → Dash API** 建立 API key，選擇權限、有效期限與呼叫上限。完整 key 只顯示一次，可隨時撤銷或輪替。

External services call `/api/v1/*` with `Authorization: Bearer <API_KEY>` or `X-API-Key`. Keys have individual permissions, expiry, rate limits, and audit records. POST requests require JSON and an `Idempotency-Key` to prevent duplicate writes during retries.

完整端點、範例與舊版遷移說明見 [API 文件](https://github.com/speedtwcloud/SCResDash/blob/main/docs/api.md)。機器可讀規格見 [OpenAPI](src/openapi.json)。舊 `/api/bot/*` 已移除，呼叫端需改用新版 endpoint 與新 key。

See [API documentation](https://github.com/speedtwcloud/SCResDash/blob/main/docs/api.md) for endpoints, JavaScript/Python examples, limits and migration steps. The former API routes and shared token are retired. Use `npm run api:keys -- --help` for local key administration.

## 管理員命令 / Admin CLI

開啟管理員選單，可新增、移除、列出管理員，或查詢使用者的權限。新增管理員時，從最近加入的會員清單選擇，或輸入已登入過 SCResDash 的使用者 Discord ID。

Open the menu to add, remove or list administrators, or check a user's role. To grant access, pick one of the newest members or enter the Discord ID of a user who has signed in to SCResDash.

```powershell
npm --silent run admin
```

部署腳本可直接執行以下指令。Windows PowerShell 若限制 `npm.ps1`，可改用 `npm.cmd`。

Use these commands in deployment scripts. If Windows PowerShell blocks `npm.ps1`, use `npm.cmd`.

```powershell
npm run admin:promote -- <discord_id>
npm run admin:demote -- <discord_id>
npm run admin:list
npm run admin:status -- <discord_id>
```

Discord Bot 失效而無法登入時，可從主機查看規則、關閉全部登入檢查，或恢復沿用 `.env`。詳見 [登入規則](https://github.com/speedtwcloud/SCResDash/blob/main/docs/setup/configuration.md#無法登入時從主機處理)。

If a broken Discord bot keeps everyone out, use these on the host to show the sign-in rules, switch every check off, or follow `.env` again. No restart is needed.

```powershell
npm run login:rules
npm run login:rules:open
npm run login:rules:env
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

## 文件 / Documentation

- [全部文件 / All documents](https://github.com/speedtwcloud/SCResDash/blob/main/docs/README.md)：依建置、更新與維運、進階開發分類的目錄。
- [版本安裝與更新 / Release installation and updates](https://github.com/speedtwcloud/SCResDash/blob/main/docs/RELEASE.md)：手動更新、資料備份與還原。此專案沒有編譯步驟，原始碼即為可執行版本。
- [一鍵更新 / One-click updates](https://github.com/speedtwcloud/SCResDash/blob/main/docs/UPDATES.md)：在後台檢查並安裝新版本的條件、設定、安全設計與失敗還原。
- [上線安全檢查 / Security checklist](https://github.com/speedtwcloud/SCResDash/blob/main/docs/setup/security.md)：公開站點前的檢查項目與內建保護。
- [回報漏洞 / Security policy](https://github.com/speedtwcloud/SCResDash/blob/main/docs/SECURITY.md)：私下回報安全問題的方式與支援版本。
- [外掛與主題 / Plugins and themes](https://github.com/speedtwcloud/SCResDash/blob/main/docs/PLUGINS.md)：製作與安裝功能外掛、主題和語言包。
- [API 文件 / API documentation](https://github.com/speedtwcloud/SCResDash/blob/main/docs/api.md)：外部 API 欄位、單位、範例與限制。
- [品牌素材 / Brand assets](public/assets/brand/README.md)：內建品牌圖片及選擇規則。

## 參與開發 / Contributing

從 `main` clone 後，依貢獻指南安裝開發相依、啟動隔離預覽、執行驗證並送出 PR。Coding agent 從專案規則和 OpenWiki 快速導覽開始，按任務讀取相關頁面。[貢獻指南](https://github.com/speedtwcloud/SCResDash/blob/main/CONTRIBUTING.md) · [專案規則](https://github.com/speedtwcloud/SCResDash/blob/main/AGENTS.md) · [OpenWiki 快速導覽](https://github.com/speedtwcloud/SCResDash/blob/main/openwiki/quickstart.md)

Use the contributor guide to set up a local preview, validate your changes, and open a pull request. The OpenWiki maintenance guide covers optional integrations and wiki updates. [Contributor guide](https://github.com/speedtwcloud/SCResDash/blob/main/CONTRIBUTING.md) · [OpenWiki maintenance](https://github.com/speedtwcloud/SCResDash/blob/main/contributing/OPENWIKI.md)

在 Codex 中改善介面、啟動隔離預覽或要求獨立設計審查，請見 [AI 開發工作流操作指南](https://github.com/speedtwcloud/SCResDash/blob/main/contributing/ai/guide.md)。設計原則及共用元件入口見 [SCResDash 設計規範](https://github.com/speedtwcloud/SCResDash/blob/main/DESIGN.md)。

修改後可執行 `npm run check` 檢查 JavaScript、JSON 與雙語語言包，`npm run typecheck` 檢查前端型別，並執行 `npm test` 跑自動化測試；測試使用獨立的本機資料庫與 HTTP 伺服器。

Run `npm run check` for JavaScript, JSON and locale parity, `npm run typecheck` for browser module types, then `npm test` for automated tests. Tests use isolated local databases and HTTP servers.

架構、發布流程與其他內部文件見[開發與維護文件](https://github.com/speedtwcloud/SCResDash/blob/main/contributing/README.md)。

See the [contributor documentation](https://github.com/speedtwcloud/SCResDash/blob/main/contributing/README.md) for the architecture notes and the release process.

## 開發注意事項 / Development Notes

- 給使用者看的頁面說明要短、自然、直觀。除非是管理員頁面，否則不要使用太多實作名詞。
- 對話框請使用 SweetAlert2，並透過 `public/assets/app/dialogs.js` 的 `dialog()`、`confirmDialog()`、`notify()` 開啟。SweetAlert2 在頁面畫好後才載入，這些函式會先等它載完。
- `.env` 必須保密，不要把 Discord secret、Bot token 或 Application API key 暴露到前端。
- SQLite 與 MySQL 共用資料層。SQL 集中在資料層維護。
- 刪除伺服器會移除本機 `server_records` 紀錄；操作日誌仍由 `log_retention_days` 控制保留天數。
- `redeem_log` 不會被 `log_retention_days` 清理，因為它用來防止同一帳號重複兌換同一個代碼。

- Keep user-facing subtitles short, natural, and clear. Avoid implementation-heavy terms unless the page is for admins.
- Use SweetAlert2 for dialogs, opened through `dialog()`, `confirmDialog()` and `notify()` in `public/assets/app/dialogs.js`. SweetAlert2 loads after the page is drawn, and these functions wait for it.
- Keep `.env` private. Never expose Discord secrets, Bot tokens, or Application API keys to the browser.
- SQLite and MySQL share the same data layer. Keep SQL in that layer.
- Deleting a server removes its local `server_records` row; activity logs are still controlled by `log_retention_days`.
- `redeem_log` is not pruned by `log_retention_days` because it prevents the same account from redeeming the same code again.

## 授權 / License

程式碼以 [MIT 授權](LICENSE) 提供。SpeedCloud 名稱與標誌不在 MIT 授權範圍內。你可以照原樣使用內建標誌架設站點，也可以在以 SpeedCloud 為基本版面的主題裡沿用雲朵插圖，但不能把它們當成自己的品牌，也不能讓人以為你的服務由 SpeedCloud 提供。內附的 SweetAlert2 依[它自己的 MIT 授權](public/vendor/sweetalert2/LICENSE.txt)提供。

The code is available under the [MIT License](LICENSE). The SpeedCloud name and logos are not covered by it. You may run a site with the built-in logo as it is, and a theme built on SpeedCloud may keep the cloud illustrations, but do not use the name or logos as your own brand or suggest that SpeedCloud operates your service. The bundled SweetAlert2 comes under [its own MIT License](public/vendor/sweetalert2/LICENSE.txt).
