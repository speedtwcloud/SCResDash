# 上線安全檢查

[建置指南](../SETUP.md) · [上一步：首次登入與驗收](first-login.md) · [回報漏洞](../SECURITY.md)

> 本頁適用於 v1.0.0 之後的版本。使用 v1.0.0 時，請看 [該版的建置指南](https://github.com/speedtwcloud/SCResDash/blob/v1.0.0/docs/SETUP.md)。主機上有 MariaDB 時，不要照該版指南安裝 `mysql-server`，它會移除 MariaDB，面板會跟著停擺。

公開站點前逐項確認。後半列出 Dash 已內建的保護，供評估風險時參考。

## 上線前必要項目

- 執行 `npm run setup:check`，確認沒有 `✗`，並看過每一個 `!`。用 `npm run setup` 建立的新站，已經符合下面三項。
- 設定 `NODE_ENV=production`、公開的 HTTPS `APP_URL`，並在反向代理提供 HTTPS；production 模式的 session cookie 會自動使用 `Secure`。
- 設定 `ALLOW_DEV_LOGIN=false`，並確認 Discord OAuth 與所選面板的 Application API URL／key 已填妥。
- 網頁伺服器在同一台主機時，設定 `LISTEN_HOST=127.0.0.1`，讓外部無法繞過 HTTPS 直接連到 Dash。舊版建立的站點沒有這一項，可以自行加上，或用防火牆封鎖 `PORT` 使用的連接埠。
- 使用固定且足夠長度的 `SESSION_SECRET`；若未設定，每次啟動會產生新值，使現有 session 與尚未確認的初始面板登入資料失效。
- 在反向代理層對真實 client IP 限流；程式內的會員限流只以使用者區分。反向代理後方的外部 API 驗證失敗桶會共用代理來源。
- 確認 [登入規則](configuration.md#登入規則)。不要求加入社群時，任何 Discord 帳號都能登入並領取預設資源，容易被開小帳重複領取。規則變嚴只在下次登入生效，登入效期 14 天，使用期間會自動延長。管理員可在後台修改規則，變更會寫入面板日誌；能在主機執行 `npm run login:rules:open` 的人可關閉全部檢查，請限制主機與 `dash` 帳號的存取。
- Discord Bot 權限最小化。檢查成員與身分組不需要額外權限，自動加入社群需要建立邀請權限。
- Pterodactyl／Pelican Application API key 使用最小可行權限，並定期輪換。
- `npm run` 指令由 root 啟動，載入後才改用 `dash` 帳號，而 `dash` 可以修改安裝目錄裡的程式。不想讓 root 執行這些程式時，可以在 `npm run` 前面加上 `sudo -u dash`，結果相同。

## 已內建的保護

- Prepared statements：避免 SQL injection。
- CSRF token：保護登入後的 POST/DELETE 類操作，包含登出。`GET /auth/logout` 不會登出，其他網站無法讓使用者被登出。
- OAuth state：避免 OAuth callback 被偽造。
- HttpOnly session cookie：降低前端腳本讀取 session token 的風險。
- 登入成功時換發 session token 與 CSRF token，登入前的 token 立即失效，避免 session fixation。
- Session 有效期 14 天，使用中每小時至多延長一次並更新 cookie；過期 session 每小時清除一次。
- 未預期的伺服器錯誤只回傳 `INTERNAL_ERROR` 與參考編號，完整內容只寫入伺服器日誌。
- 權限檢查：伺服器操作會檢查資料是否屬於目前登入使用者。
- 外部 API key：256-bit 隨機 secret、SHA-256 雜湊儲存、固定時間驗證、逐項 scopes、到期／撤銷／輪替管理。
- Key 管理需要有效管理員 session 與 CSRF；建立者被停權、刪除或失去管理員權限時，key 停止授權。
- `/api/v1/*` 不使用 cookie 驗證。每個 key 的限流存在資料庫，可跨程序與重啟保留。錯誤驗證另依直接 TCP 來源限流，不信任偽造的 forwarded headers。
- 會員操作依使用者限流：瀏覽器 session API 的寫入每分鐘 60 次；兌換碼每 10 分鐘 10 次，不論成功與否；建立伺服器與更換類型各每 10 分鐘 5 次；重設面板密碼每 15 分鐘 3 次。超過時回傳 429、`RATE_LIMITED` 與 `Retry-After`，頁面顯示需要等待多久。管理員 API 不計入。計數存在程序記憶體，重啟後歸零，多程序部署時各自計算。
- 同一位會員建立、變更與刪除伺服器的請求會依序處理，同時送出也不會超出配額。這個順序由單一程序保證，請以一個程序執行 Dash。
- API 寫入強制 JSON（64 KiB）與 Idempotency-Key；入帳、日誌及重試紀錄一起提交，24 小時內重試不會重複執行。
- 對外 API 錯誤不洩漏內部例外；稽核只保存 key ID、endpoint template 與請求中繼資料，保留 90 天。
- 一鍵更新：只有管理員能啟動，發布來源固定在程式與 `.env`，每個封包都要通過 GitHub 的 SHA-256 與發布者的 Ed25519 簽章，解壓時拒絕連結與越界路徑，失敗自動還原。詳見 [一鍵更新](../UPDATES.md#安全設計)。
