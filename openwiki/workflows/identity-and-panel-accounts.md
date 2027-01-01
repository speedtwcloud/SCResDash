---
type: workflow
title: Discord 登入與面板帳號生命週期
description: 從登入規則的三個開關、Discord OAuth 與社群條款檢查，到 Dash session、面板帳號同步、初始密碼加密提示與密碼重設的完整流程。
tags: [authentication, discord, login-rules, sessions, credentials, panel-accounts]
verified:
  - by: openwiki/0.9.0
    at: 2027-01-01T16:20:46.269Z
sources:
  - id: openwiki-source-e0cec3155ac0a46ebdfcd3ae
    resource: repo://scripts/migrate-panel.js
  - id: openwiki-source-6696a8e66cd04e6c15c7a2ae
    resource: repo://scripts/panel-prompts.js
  - id: openwiki-source-cd3e45085ed62ffbd4f86662
    resource: repo://src/api.js
  - id: openwiki-source-94f012d51aa0a45617b98bc3
    resource: repo://src/db.js
  - id: openwiki-source-ab2cc0d1888358637d0587a5
    resource: repo://src/env.js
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
  - id: openwiki-source-0ead3f7f24626ff91b4399d4
    resource: repo://src/services/discordCheck.js
  - id: openwiki-source-ae0558ab9d5f1fd2521b9ed7
    resource: repo://src/services/loginRules.js
  - id: openwiki-source-106b62dbf8cb52e43bf39181
    resource: repo://src/services/loginSettings.js
  - id: openwiki-source-4d4ff4ccf79125b64141240e
    resource: repo://src/services/panelAccounts.js
  - id: openwiki-source-6ae08db54919e432c4129074
    resource: repo://src/services/panelIdentity.js
  - id: openwiki-source-2760d247b2a62964d14f9fe7
    resource: repo://src/services/panelMigration.js
  - id: openwiki-source-01cbf810876b011cbb42abd8
    resource: repo://src/services/pterodactyl.js
  - id: openwiki-source-cf7807c320abc5e94824a3a5
    resource: repo://tests/discord-login.test.js
  - id: openwiki-source-dfc22266e92bac2ec793eb2e
    resource: repo://tests/discord.test.js
  - id: openwiki-source-d8b085aed90aa9be0951fb3b
    resource: repo://tests/login-rules.test.js
  - id: openwiki-source-3b302ee6628ea5b3ef28f0b1
    resource: repo://tests/logout.test.js
  - id: openwiki-source-dda7fcb14b21e844c0242299
    resource: repo://tests/member-servers.test.js
  - id: openwiki-source-d1eebe3dab1883dac31296c9
    resource: repo://tests/panel-identity.test.js
  - id: openwiki-source-1225e75baf43a14232997634
    resource: repo://tests/panel-login.test.js
  - id: openwiki-source-aab2ac119f73d1a651428f79
    resource: repo://tests/panel-migration.test.js
  - id: openwiki-source-45a42aa521d4c64f1a33fec5
    resource: repo://tests/session.test.js
  - id: openwiki-source-b53f980383a5ac7dffff99f0
    resource: repo://tests/site-defaults.test.js
generated: { by: "claude-code", at: "2027-01-01T16:20:46.269Z" }
---

# Discord 登入與面板帳號生命週期

Dash 的 Discord 身分、本地 session 與面板帳號是三種不同狀態。Discord 證明身分並提供社群／條款檢查資訊；SQLite 或 MySQL 保存 Dash 使用者與 session；託管面板保存真正登入面板的帳號及密碼。

## OAuth 到登入完成

1. `GET /auth/discord` 取得或建立匿名 session。已登入、本地使用者仍存在且未停權時，直接導向 dashboard。停權者會重新走一次登入，才看得到停權說明。
2. 讀取目前的[登入規則](#登入規則)。規則無法執行時以 `login_rules_invalid` 拒絕。正常流程產生隨機 state，存在 session，再導向 Discord，要求 identify 與 email scopes；只有自動加入生效時才加上 guilds.join。
3. Callback 核對 code 與 session 中的 state，並重新讀取規則，因為登入途中規則可能已改變。接著交換 access token 並取得 Discord 使用者。`discord_name` 保存顯示名稱（`global_name`，沒有時用 `username`），`discord_username` 保存小寫的 Discord 使用者名稱，後者用來命名面板帳號。
4. 只有規則要求加入社群時才用 Bot 查詢成員。查無成員且自動加入開啟時，用使用者的 OAuth token 加入社群，再重新查詢。查詢丟出錯誤導向 `discord_check_failed`，加入或重新查詢失敗導向 `discord_join_failed`，這兩種情況都不寫入使用者資料。
5. `completeLogin()` 以 `decide()` 判定結果並更新本地使用者與旗標。依序拒絕有效停權（`banned`）、不在社群（自動加入開啟時為 `not_in_discord`，關閉時為 `guild_required`）與缺少條款身分組（`terms`）。面板已設定時同步帳號，並在同步後重新讀取使用者、再檢查一次停權，因為等待面板的期間管理員可能已停權。都通過才綁定 session、記錄登入並導向 `/dashboard`。

拒絕原因放在登入頁網址的 `auth_error`，由前端顯示對應說明。OAuth 交換、使用者讀取與面板同步失敗也有各自的錯誤碼。任何拒絕都會清除 session 的使用者綁定，不會假裝完成登入。

`fetchGuildMember()` 在使用者是成員時回傳 `{ roles }`，不在社群時回傳 `null`，是否符合規則由 `decide()` 判斷。Discord 的成員查詢回 404 時依錯誤碼區分兩種情況：Unknown Member（或沒有錯誤碼）代表使用者不在社群；Unknown Guild（10004）代表 Bot 不在設定的社群，屬於站點設定錯誤，丟出錯誤而導向 `discord_check_failed`，不會再嘗試自動加入。其他失敗同樣丟出錯誤，包含 404 不是 Discord 的 JSON，或成員資料沒有 `roles` 清單。所有 Bot 請求都經過 `botRequest()`，錯誤帶有 `kind`（例如 `unauthorized`、`rate_limited`、`timeout`），訊息不含 token。Discord 的拒絕一定是 JSON，其他內容來自中間的防護或代理，一律歸為 `unavailable`，不能用來判斷 token、社群或成員。帶有密鑰或 token 的 Discord 請求都設定 `redirect: 'error'`，不跟隨轉址。

沒有 OAuth 設定時，僅在非 production、`ALLOW_DEV_LOGIN=true`，而且 `APP_URL` 是本機位址時，才使用固定 Demo profile。`ALLOW_DEV_LOGIN` 沒有設定時是關閉。這條路徑不詢問 Discord 也略過面板同步，但規則無法執行時同樣會被擋下。正式服務應關閉開發登入並設定真正 OAuth。

## 登入規則

三個開關決定誰能登入。`src/services/loginRules.js` 只負責判斷，不讀環境變數、資料庫或網路；`src/services/loginSettings.js` 提供這個站點目前生效的規則。

| 開關 | `.env` 設定 | 開啟時 | 沒有設定時 |
| --- | --- | --- | --- |
| `requireGuild` | `DISCORD_REQUIRE_GUILD` | 必須是社群成員 | 社群 ID 與 Bot Token 都有填，或明確要求身分組時開啟 |
| `autoJoin` | `DISCORD_AUTO_JOIN` | 不在社群時由 Dash 代為加入 | 要求加入社群時開啟 |
| `requireRole` | `DISCORD_REQUIRE_ROLE` | 必須有條款身分組 | 要求加入社群，且社群 ID、Bot Token、身分組 ID 都有填時開啟 |

每個開關各自依「後台儲存的值、`.env`、自動推算」的順序取值，三項都沒有設定時，行為與沒有這些設定的舊版相同。`current()` 在每次登入重新讀取資料庫，所以後台與主機指令的變更從下次登入生效，不需重新啟動；`.env` 的變更仍需重新啟動。

- **要求的檢查無法執行時，所有人都不能登入，包含管理員。** 例如開啟社群檢查卻沒有社群 ID 或 Bot Token、要求身分組卻沒有身分組 ID 或關閉了社群檢查，或 `.env` 填了無法辨識的值。`resolveRules()` 把這些列為 `errors` 並標示 `blocked`，登入開始與 callback 各擋一次。訪客只看到 `login_rules_invalid`，原因寫在伺服器日誌（每分鐘最多一次）與後台。
- **不要求加入社群時，任何 Discord 帳號都能登入並領取預設資源。** 這時不呼叫 Bot，`in_dc_server` 與 `agree_terms` 仍記為通過，不能當成使用者真的加入或同意。後台與 [Dash API](../integrations/dash-api.md#endpoint-與-scope) 以 `requirements` 標示站點是否要求該項檢查。只填了部分 Discord 設定時也屬於這種情況，啟動日誌與後台會警告設定不完整。
- **規則變嚴只在下次登入生效。** 登入後不會重新檢查社群與身分組，已登入的 session 可繼續使用。
- **停權立即生效。** 停權會解除該會員的所有 session。`src/api.js` 的 `currentUser()` 另外把有效停權視為未登入，涵蓋停權當下剛完成登入的 session；排隊中的伺服器請求輪到時也會再檢查一次。
- **帳號狀態有共用定義。** `accountState()` 依停權與兩個旗標得出 `banned`、`incomplete` 或 `normal`，介面、對外 API 與 `rejectPanelAccess` 共用。`db.listAdminUserPage()` 用 SQL 重複同一套條件來篩選，修改時兩處要一起改。

### Discord 設定檢查

`src/services/discordCheck.js` 確認目前規則在 Discord 端能否運作，只檢查規則需要的項目：Bot Token 是否有效、Bot 是否在社群、身分組是否存在；自動加入開啟時另查 Bot 與 OAuth 是否為同一個 Application，以及 Bot 是否有建立邀請權限。身分組是 Bot 專用或 `@everyone` 時回報 `role_unusable`，因為成員不會擁有它，要求它會擋住所有人。結果區分設定錯誤（`problem`）與暫時無法確認（`unavailable`），不含任何密鑰。

啟動時在背景執行一次並寫入日誌，後台的 Discord 設定頁也會顯示。單次請求逾時 5 秒，結果保留 60 秒，暫時失敗保留 15 秒，相同規則的同時請求共用一次檢查。被 Discord 限流時，等期限過後才會再送出，手動重新檢查也一樣。檢查結果不影響登入本身，登入時仍即時查詢 Discord。

### 在後台修改

管理員只能透過 `POST /api/admin/settings/discord/rules` 修改規則，儲存站點設定不會影響登入。社群 ID、身分組 ID 與 Bot Token 仍只在 `.env`。`loginSettings.save()` 依序處理：

1. 拒絕格式錯誤或互相矛盾的組合（`LOGIN_RULES_INVALID`）。請求附上畫面讀到的原值，與資料庫不同時回 `LOGIN_RULES_CHANGED`，寫入交易內會再比對一次。
2. 會擋住所有人的規則不儲存（`LOGIN_RULES_INCOMPLETE`）。
3. 有檢查從關閉變成開啟時，略過快取重新檢查 Discord，不是全部正常就拒絕（`LOGIN_RULES_CHECK_FAILED` 或 `LOGIN_RULES_CHECK_UNAVAILABLE`）。只放寬規則時不需要 Discord 回應，Bot 失效也能儲存。
4. 不再要求加入社群，或操作者本人不符合新規則時，先回 `LOGIN_RULES_CONFIRM_REQUIRED` 與影響項目，請求在 `confirmed` 帶回這些項目後才儲存。只關閉自動加入而查不到操作者的成員狀態時，同樣要先確認。

儲存後三項都以後台的值為準。`rules: null` 會清除後台的值，恢復沿用 `.env`。每次變更寫入 `admin_login_rules_update` 日誌，包含改前與改後的值和來源。

### 從主機恢復登入

沒有人能登入時，在主機執行 `npm run login:rules:open` 可關閉全部檢查，`npm run login:rules:env` 可清除後台儲存的值。指令與注意事項見[無法登入時的主機指令](../operations/setup-testing-and-wiki.md#無法登入時的主機指令)。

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

個人資料提醒與初始憑證的讀取、確認都會執行 `rejectPanelAccess`，缺少社群或條款旗標時回 403 `AUTH_REQUIRED`；有效停權在更早的 session 檢查就回 401。確認請求缺少有效的字串 ID 時回 400 `CREDENTIAL_ID_REQUIRED`。

使用者確認保存時，以 DELETE 與 matching credential ID 刪除，並通過 CSRF。過期、panel_id 不符、解密失敗或換 secret 時，內容不會被交付；損壞密文可被刪除而不阻擋登入。以 UUID 比對刪除也避免舊對話框的延遲確認刪掉新的提示。

## 重設密碼

Root 管理員的密碼須在託管面板重設。Dash 確認面板帳號為 root 管理員後回 403。

`POST /api/panel/reset-password` 受會員寫入與每 15 分鐘 3 次的專用限流約束，超過限制時回 429 `RATE_LIMITED`。通過後產生新密碼；設定面板時，必要時先確保面板帳號存在，再呼叫面板 PATCH。上游成功後才刪除原提示並寫入重設日誌，回傳新密碼交由前端呈現。上游失敗保留既有提示；不會提前宣告舊提示已確認。

失去原始提示時，不應從 log 或 bootstrap 尋找明文，而應走重設流程。上游請求錯誤可能回顯提交內容，wrapper 因此會遮蔽提交的 password；新增 logging 時也要維持這個邊界。

## 切換面板與批次修正

先完成託管面板本身的遷移後，執行 `npm run environment:panel`，互動輸入目標網址與隱藏金鑰；工具偵測 provider 並詢問需要的選項，再預檢帳號身分、伺服器 UUID／owner 與名稱衝突。確認已停止 Dash 後，最後回答 yes 才套用；工具先備份，再更新既有帳號與本地綁定，不改密碼或管理角色。切換 binding 會清除 sessions 與待確認憑證，原密碼仍保留。最後將 .env 面板設定轉為共用 PANEL_* 欄位並清除舊前綴，Discord 與其他設定保留；dry-run 只檢查，無人值守須明確加 non-interactive／apply。相同 binding 也可用此命令批次把帳號改為 Discord 使用者名稱（規則同登入，沒有 `discord_username` 的使用者不改名）並修正外部管理旗標，保留待確認提示。詳見 [面板遷移指南](../../docs/PANEL-MIGRATION.md)。

## 測試與修改入口

`tests/panel-login.test.js` 以本機 HTTP、臨時 SQLite 或測試 MySQL，搭配模擬 Discord／面板服務檢查首次交付、回訪不改密碼、本人與 CSRF 限制、帳號匹配、上游失敗遮密、重設成功／失敗、資料庫重開、過期／損壞及社群／條款拒絕。另有 OAuth 測試驗證兩種面板使用 Discord 使用者名稱、改顯示名稱不會更新面板、撞名後綴與後續登入不再 PATCH、未知使用者名稱保留原名、Pterodactyl 的短名稱與頭尾符號，以及 Pelican 改名時外部管理保存與初始密碼不變；`tests/panel-identity.test.js` 直接驗證名稱候選與更新判斷。`tests/discord.test.js` 以模擬的 Discord 回應直接驗證 `fetchGuildMember()` 的請求網址、Bot 授權標頭與回傳的身分組、Unknown Member 視為未加入、Unknown Guild 與 401 丟出錯誤、錯誤分類與不洩漏 token，以及 scope 只在自動加入時包含 guilds.join。`tests/login-rules.test.js` 驗證規則的純判斷，`tests/discord-login.test.js` 在網路層模擬 Discord，走完三個開關、設定檢查、後台儲存與主機指令的流程。它們證明測試替身下的控制流，不能取代真實 OAuth callback、Bot 權限或面板登入驗證。

改帳號流程時需同時追蹤 `server.js`、`loginRules.js`、`loginSettings.js`、`discord.js`、`auth.js`、`panelAccounts.js`、wrapper 與 `src/api.js` 的憑證 endpoint。不要只改前端提示而忽略未完成登入及憑證清理的分支。

相關主題：[面板整合](../integrations/hosting-panels.md)、[Dash API](../integrations/dash-api.md)、[安裝與測試](../operations/setup-testing-and-wiki.md)。
