# 架構筆記

## 分層

- `src/server.js`：HTTP 入口、路由分派、靜態檔案與 SPA fallback。
- `src/db.js`：SQLite schema、migration seed、資料存取函式。
- `src/services/auth.js`：Session、CSRF、登入狀態。
- `src/services/discord.js`：Discord OAuth2 與 guild/role 檢查。
- `src/externalApi.js`：通用 `/api/v1/*` endpoint、JSON 驗證、CORS、重試與錯誤處理。
- `src/services/apiKeys.js`：API key 產生、雜湊驗證、scopes、期限與管理員資格檢查。
- `src/apiStore.js`：與 Dash 共用 SQLite 連線，保存 key、限流、稽核與 idempotency receipts。
- `src/services/pterodactyl.js`：Pterodactyl／Pelican Application API wrapper；依 `PANEL_PROVIDER` 使用所選面板的 URL、key 與欄位格式。
- `src/services/panelAccounts.js`：建立面板帳號、產生初始登入提示並加密暫存登入資料。
- `public/assets/app.js`：前端狀態、頁面渲染、API 呼叫、主題與語言切換。

## 安全基線

- 所有 SQL 寫入使用 `node:sqlite` prepared statements。
- Session cookie 設定 `HttpOnly`、`SameSite=Lax`。
- 瀏覽器 API 的寫入動作需要 session 與 `x-csrf-token`。外部 `/api/v1/*` 只接受 API key，不使用登入 cookie。
- API key 管理位於 `/api/admin/api-keys`，需要有效管理員 session 與寫入 CSRF；外部 key 無法管理其他 key。
- v1 寫入需要 `Idempotency-Key`，業務變更、活動日誌與重試紀錄在同一 SQLite transaction 提交，重試保留 24 小時。
- 每把 key 有獨立的 scopes、到期日與每分鐘限流；驗證不信任 proxy 的來源 IP 標頭。設定與遷移請見 [api.md](api.md)。
- OAuth state 存在 session，callback 會驗證。
- 所選面板的 Application API key 只放在後端 `.env`，不送到前端。

## 面板同步策略

登入時以 Discord ID 作為 `external_id` 搜尋所選面板的使用者，並以已保存的面板 ID、email、username 補查；找不到才建立，資料變更時更新。Pterodactyl 另使用姓名欄位，Pelican 不傳送這些欄位。建立伺服器時會先檢查 Dash 配額，再呼叫所選面板的 Application API；Pelican 會從選定節點挑選可用 allocation。

新建面板帳號時會傳入獨立隨機密碼，首次登入 Dash 後以對話框提供帳號、電子郵件與密碼。既有面板帳號同步不會重設密碼。待確認的登入資料以 `SESSION_SECRET` 衍生的 AES-256-GCM 金鑰加密，綁定 Discord ID 與面板 ID，最長保留 24 小時；使用者確認保存或重設密碼後即刪除。重新整理頁面或再次登入仍可讀取未確認且未過期的提示。

登入資料僅由目前登入者的 `/api/panel/initial-credentials` 取得，不出現在 bootstrap、一般使用者資料或操作日誌中；確認刪除需通過 CSRF 驗證。若提示已過期、`SESSION_SECRET` 更換或使用者忘記密碼，可使用帳戶資訊中的「重置密碼」。此修正不會自動改動舊帳號的密碼。

本地 `server_records` 會保存由 Dash 建立及由管理員歸戶的面板伺服器，用來計算資源使用量與操作權限。歸戶紀錄先標為 `pending_claim`，使用者確認繼承前不計入已使用配額。所選面板的 URL 或 Application API key 缺失時，系統會使用 mock mode 建立本地伺服器資料，方便前端與流程測試；正式上線前須確認不是 mock mode。切換面板類型或 URL 不會遷移既有面板 ID，已有綁定資料時啟動檢查會阻止直接切換；詳見 [README](../README.md)。
