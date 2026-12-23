---
type: workflow
title: Discord 登入與面板帳號生命週期
description: 從 Discord OAuth 與社群條款檢查到 Dash session、面板帳號同步、初始密碼加密提示與密碼重設的完整流程。
tags: [authentication, discord, sessions, credentials, panel-accounts]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-23T10:32:43.544Z
sources:
  - id: openwiki-source-e0cec3155ac0a46ebdfcd3ae
    resource: repo://scripts/migrate-panel.js
  - id: openwiki-source-6696a8e66cd04e6c15c7a2ae
    resource: repo://scripts/panel-prompts.js
  - id: openwiki-source-cd3e45085ed62ffbd4f86662
    resource: repo://src/api.js
  - id: openwiki-source-94f012d51aa0a45617b98bc3
    resource: repo://src/db.js
  - id: openwiki-source-783b24d76244dc2fb177bf2e
    resource: repo://src/lib/http.js
  - id: openwiki-source-26925fcdf4b230d37e95056b
    resource: repo://src/lib/rateLimit.js
  - id: openwiki-source-a4f5cf3b968431b367b0ab3f
    resource: repo://src/server.js
  - id: openwiki-source-9cfa8805bc3e9cdef8d5d035
    resource: repo://src/services/auth.js
  - id: openwiki-source-6450d2b5adc72542a799fb62
    resource: repo://src/services/discord.js
  - id: openwiki-source-4d4ff4ccf79125b64141240e
    resource: repo://src/services/panelAccounts.js
  - id: openwiki-source-6ae08db54919e432c4129074
    resource: repo://src/services/panelIdentity.js
  - id: openwiki-source-2760d247b2a62964d14f9fe7
    resource: repo://src/services/panelMigration.js
  - id: openwiki-source-01cbf810876b011cbb42abd8
    resource: repo://src/services/pterodactyl.js
  - id: openwiki-source-dfc22266e92bac2ec793eb2e
    resource: repo://tests/discord.test.js
  - id: openwiki-source-3b302ee6628ea5b3ef28f0b1
    resource: repo://tests/logout.test.js
  - id: openwiki-source-d1eebe3dab1883dac31296c9
    resource: repo://tests/panel-identity.test.js
  - id: openwiki-source-1225e75baf43a14232997634
    resource: repo://tests/panel-login.test.js
  - id: openwiki-source-aab2ac119f73d1a651428f79
    resource: repo://tests/panel-migration.test.js
  - id: openwiki-source-45a42aa521d4c64f1a33fec5
    resource: repo://tests/session.test.js
generated: { by: "claude-code", at: "2026-12-23T10:32:43.544Z" }
---

# Discord 登入與面板帳號生命週期

Dash 的 Discord 身分、本地 session 與面板帳號是三種不同狀態。Discord 證明身分並提供社群／條款檢查資訊；SQLite 或 MySQL 保存 Dash 使用者與 session；託管面板保存真正登入面板的帳號及密碼。

## OAuth 到登入完成

1. `GET /auth/discord` 取得或建立匿名 session。已登入且本地使用者仍存在時，直接導向 dashboard。
2. 正常 OAuth 流程產生隨機 state，存在 session，再導向 Discord，要求 identify、email、guilds.join scopes。
3. Callback 核對 code 與 session 中的 state，交換 access token 並取得 Discord 使用者。`discord_name` 保存顯示名稱（`global_name`，沒有時用 `username`），`discord_username` 保存小寫的 Discord 使用者名稱，後者用來命名面板帳號。
4. 用 Bot 查詢 guild member 與 terms role。已設定且查出未加入時，嘗試用 OAuth token 加入 guild，再重新查詢。查詢丟出錯誤導向 `discord_check_failed`，加入或重新查詢失敗導向 `discord_join_failed`。
5. `completeLogin()` 更新本地使用者，先拒絕有效停權、未加入社群或未同意條款者；面板已設定時同步帳號，成功才綁定 session、記錄登入並導向 `/dashboard`。

OAuth 交換、使用者讀取、社群查詢、加入社群與面板同步失敗有不同錯誤碼，導回登入頁交由前端顯示。面板同步失敗會清除 session 的使用者綁定，不會假裝完成登入。

`fetchGuildMember()` 在沒有 guild ID 或 Bot token 時回傳未檢查且允許通過的 flags；只填 terms role 不會自動啟用完整檢查。正式站點必須核對這組設定，不能把 flags 通過當作一定問過 Discord。

Discord 的成員查詢回 404 時，`fetchGuildMember()` 讀取錯誤碼區分兩種情況：Unknown Member（或沒有錯誤碼）代表使用者不在社群，回傳未加入的 flags；Unknown Guild（10004）代表 Bot 不在設定的社群，屬於站點設定錯誤，丟出錯誤而導向 `discord_check_failed`，不會再嘗試自動加入。其他非 2xx 回應同樣丟出錯誤，訊息附 HTTP 狀態碼，例如 Bot token 無效時的 401。

沒有 OAuth 設定時，僅允許非 production 且 `ALLOW_DEV_LOGIN=true` 使用固定 Demo profile；這條路徑略過面板同步。正式服務應關閉開發登入並設定真正 OAuth。

## Session 與 CSRF

瀏覽器拿到 `dash_session` 隨機 cookie，資料庫保存以 `SESSION_SECRET` 做 HMAC 的 token hash、獨立 CSRF token、使用者及 OAuth state。Session TTL 為 14 天；持續使用時至多每小時延長一次，同步更新資料庫到期時間及 cookie。Cookie 預設 HttpOnly、SameSite=Lax，production 額外 Secure。

成功登入時 `loginSession` 同時換發 session token 與 CSRF token，登入前的值隨即失效。同一次回應只保留最後一個 session cookie。讀取 session 時按需清理過期資料，每個程序至多每小時嘗試一次。cookie 值解碼失敗時略過該項。相關測試在 `tests/session.test.js`。

瀏覽器 API 的非 GET／HEAD／OPTIONS 請求必須帶與 session 相符的 `x-csrf-token`，否則回 419 `CSRF_TOKEN_INVALID`。登出使用 `POST /auth/logout`，同樣需要這個 token，成功後刪除 session 並清除 cookie。session 已不存在時回成功但保留 cookie。`GET /auth/logout` 只轉到 `/dashboard`，其他網站無法用連結或表單讓使用者登出，測試在 `tests/logout.test.js`。`SESSION_SECRET` 改變會改變 token hash，既有 session 因而無法匹配；這個秘密也用來衍生待確認面板憑證的加密金鑰。

對外 [Dash API v1](../integrations/dash-api.md) 不使用這組 cookie／CSRF，而使用獨立 API key。

## 尋找或建立面板帳號

`pterodactyl.ensurePanelUser()` 先用 Discord ID 查 external_id，再嘗試已保存 panel_id、email 與舊版 UID username。後三者並非只要數字 ID 存在就接受，還要符合穩定的 Discord 身分；若有非空且不同的 external_id，不能因 email／username 相同而接管。面板的 email／username 篩選是部分比對，wrapper 逐頁讀取並只接受完全相符的帳號。Discord 使用者名稱與顯示名稱都不用來證明歸屬。

既有帳號只有在欄位需要更新時才會 PATCH，更新內容不含密碼。找不到可用帳號時才建立帳號並產生隨機密碼。兩種面板的一般帳號都以 `discord_username` 作為 username，以 Discord ID 為 `external_id`。Pterodactyl 另傳 first_name（站點名稱）與 last_name（Discord ID），username 須符合上游規則，Dash 會先去掉頭尾符號；Pelican 要求 `is_managed_externally=true`，未確認外部管理時同步失敗。

名稱已被另一個面板帳號佔用，或在 Pterodactyl 仍不符合規則時，改用 `<名稱>-<Discord ID 末 4 碼>`；之後同步把原名稱與備用名稱都視為正確，不會再改名，兩者都被佔用時以 409 停止同步。改 Discord 顯示名稱不會觸發面板更新。升級後尚未重新登入的使用者沒有 `discord_username`，既有帳號保留目前 username，新建帳號則用 Discord ID；下次登入取得使用者名稱後才改名。

`panelAccounts.ensurePanelUser()` 保存對應 panel_id、panel_username 與 panel_managed_externally，並只在確實收到新建帳號的 initialPassword 時建立密碼提示。

## 面板 Root 管理員與 Dash 權限

面板回傳 `root_admin: true` 時，Dash 核對身分後沿用面板帳號 ID、username 與實際外部管理狀態，可以完成 Discord 登入。帳號資料由託管面板管理。這項連結不會授予 Dash 管理員權限。登入後顯示的帳號建議位於會員儀表板，視覺與操作遵循[使用者區域規範](../development/frontend-and-locales.md#使用者區域與管理員控制台)。

Root 管理員成功登入後，若面板缺少 Discord external ID 或 username 與面板格式不同，儀表板顯示可關閉的手動更新建議。`GET /api/panel/profile-review` 根據目前 session 讀取本人帳號，再次核對 root 身分與綁定，回傳仍需調整的欄位。username 建議值是 Dash 會使用的 Discord 使用者名稱（Pterodactyl 為去掉頭尾符號或改用備用名稱後的值）；面板 username 已是原名稱或備用名稱、或 Dash 還不知道使用者名稱時不提出建議。若兩個欄位都需更新，先填 external ID 再改 username。

## 初始密碼提示的保存與交付

新帳號的 username、email、password 會序列化，使用由 `SESSION_SECRET` 衍生的 key 做 AES-256-GCM 加密。AAD 綁定 Discord ID、panel ID 與憑證 UUID，最長保存 24 小時。資料庫保存加密後的初始密碼。

讀取提示時 username 會使用最新保存的 panel_username，因此 Discord 使用者名稱更新後，不會顯示加密提示裡的舊名稱，密碼本身不變。

本人透過 `GET /api/panel/initial-credentials` 讀取提示；該 endpoint 還要求目前帳號未有效停權且保有社群／條款 flags。提示不出現在一般 bootstrap。重新整理或再次登入可繼續取得尚未確認且未過期的內容。

個人資料提醒與初始憑證的讀取、確認都會執行 `rejectPanelAccess`，有有效停權、缺少社群或條款旗標時回 403 `AUTH_REQUIRED`。確認請求缺少有效的字串 ID 時回 400 `CREDENTIAL_ID_REQUIRED`。

使用者確認保存時，以 DELETE 與 matching credential ID 刪除，並通過 CSRF。過期、panel_id 不符、解密失敗或換 secret 時，內容不會被交付；損壞密文可被刪除而不阻擋登入。以 UUID 比對刪除也避免舊對話框的延遲確認刪掉新的提示。

## 重設密碼

Root 管理員的密碼須在託管面板重設。Dash 確認面板帳號為 root 管理員後回 403。

`POST /api/panel/reset-password` 受會員寫入與每 15 分鐘 3 次的專用限流約束，超過限制時回 429 `RATE_LIMITED`。通過後產生新密碼；設定面板時，必要時先確保面板帳號存在，再呼叫面板 PATCH。上游成功後才刪除原提示並寫入重設日誌，回傳新密碼交由前端呈現。上游失敗保留既有提示；不會提前宣告舊提示已確認。

失去原始提示時，不應從 log 或 bootstrap 尋找明文，而應走重設流程。上游請求錯誤可能回顯提交內容，wrapper 因此會遮蔽提交的 password；新增 logging 時也要維持這個邊界。

## 切換面板與批次修正

先完成託管面板本身的遷移後，執行 `npm run environment:panel`，互動輸入目標網址與隱藏金鑰；工具偵測 provider 並詢問需要的選項，再預檢帳號身分、伺服器 UUID／owner 與名稱衝突。確認已停止 Dash 後，最後回答 yes 才套用；工具先備份，再更新既有帳號與本地綁定，不改密碼或管理角色。切換 binding 會清除 sessions 與待確認憑證，原密碼仍保留。最後將 .env 面板設定轉為共用 PANEL_* 欄位並清除舊前綴，Discord 與其他設定保留；dry-run 只檢查，無人值守須明確加 non-interactive／apply。相同 binding 也可用此命令批次把帳號改為 Discord 使用者名稱（規則同登入，沒有 `discord_username` 的使用者不改名）並修正外部管理旗標，保留待確認提示。詳見 [面板遷移指南](../../docs/PANEL-MIGRATION.md)。

## 測試與修改入口

`tests/panel-login.test.js` 以本機 HTTP、臨時 SQLite 或測試 MySQL，搭配模擬 Discord／面板服務檢查首次交付、回訪不改密碼、本人與 CSRF 限制、帳號匹配、上游失敗遮密、重設成功／失敗、資料庫重開、過期／損壞及社群／條款拒絕。另有 OAuth 測試驗證兩種面板使用 Discord 使用者名稱、改顯示名稱不會更新面板、撞名後綴與後續登入不再 PATCH、未知使用者名稱保留原名、Pterodactyl 的短名稱與頭尾符號，以及 Pelican 改名時外部管理保存與初始密碼不變；`tests/panel-identity.test.js` 直接驗證名稱候選與更新判斷。`tests/discord.test.js` 以模擬的 Discord 回應直接驗證 `fetchGuildMember()` 的請求網址與 Bot 授權標頭、terms role 判斷、Unknown Member 視為未加入，以及 Unknown Guild 與 401 丟出錯誤。它們證明測試替身下的控制流，不能取代真實 OAuth callback、Bot 權限或面板登入驗證。

改帳號流程時需同時追蹤 `server.js`、`discord.js`、`auth.js`、`panelAccounts.js`、wrapper 與 `src/api.js` 的憑證 endpoint。不要只改前端提示而忽略未完成登入及憑證清理的分支。

相關主題：[面板整合](../integrations/hosting-panels.md)、[Dash API](../integrations/dash-api.md)、[安裝與測試](../operations/setup-testing-and-wiki.md)。
