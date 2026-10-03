# 安全規劃

## 已實作

- Prepared statements：避免 SQL injection。
- CSRF token：保護登入後的 POST/DELETE 類操作。
- OAuth state：避免 OAuth callback 被偽造。
- HttpOnly session cookie：降低前端腳本讀取 session token 的風險。
- 權限檢查：伺服器操作會檢查資料是否屬於目前登入使用者。

## 上線前必要項目

- 設定 HTTPS，並讓 cookie 在 production 使用 `Secure`。
- 關閉 `ALLOW_DEV_LOGIN`。
- 使用足夠長度的 `SESSION_SECRET`。
- 在反向代理層或應用層加入 IP/user rate limit。
- 對兌換碼、建立伺服器、重設密碼加入冷卻時間。
- Discord Bot 權限最小化，只授權檢查 guild member/role 所需權限。
- Pterodactyl Application API key 使用最小可行權限，並定期輪換。

## 後期防濫用方向

- 每個 Discord 帳號、IP、裝置指紋限制建立伺服器頻率。
- 代幣來源分表記錄，抽獎、聊天、兌換碼都能追蹤來源。
- 風險分數：新帳號、未驗證 email、短時間多次失敗登入、同 IP 多帳號。
- 管理員審核隊列：高風險建立伺服器先進 pending 狀態。
