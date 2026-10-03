# 架構筆記

## 分層

- `src/server.js`：HTTP 入口、路由分派、靜態檔案與 SPA fallback。
- `src/db.js`：SQLite schema、migration seed、資料存取函式。
- `src/services/auth.js`：Session、CSRF、登入狀態。
- `src/services/discord.js`：Discord OAuth2 與 guild/role 檢查。
- `src/services/pterodactyl.js`：Pterodactyl Application API wrapper。
- `public/assets/app.js`：前端狀態、頁面渲染、API 呼叫、主題與語言切換。

## 安全基線

- 所有 SQL 寫入使用 `node:sqlite` prepared statements。
- Session cookie 設定 `HttpOnly`、`SameSite=Lax`。
- API 的寫入動作需要 `x-csrf-token`。
- OAuth state 存在 session，callback 會驗證。
- Pterodactyl Application API key 只放在後端 `.env`，不送到前端。

## Pterodactyl 同步策略

登入時用 Discord ID 當 `external_id` 搜尋 Pterodactyl 使用者；找不到就建立使用者，找到但 email/name 變更則更新。建立伺服器時會先檢查 Dash 配額，再呼叫 Application API。

本地 `server_records` 會保存由 Dash 建立過的伺服器，用來計算資源使用量與操作權限。若未設定 Pterodactyl API key，系統會使用 mock mode 建立本地伺服器資料，方便前端與流程測試。
