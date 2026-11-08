---
type: workflow
title: Discord 登入與面板帳號生命週期
description: 從 Discord OAuth 與社群條款檢查到 Dash session、面板帳號同步、初始密碼加密提示與密碼重設的完整流程。
tags: [authentication, discord, sessions, credentials, panel-accounts]
verified:
  - by: openwiki/0.9.0
    at: 2026-11-08T11:43:31.162Z
sources:
  - id: openwiki-source-cd3e45085ed62ffbd4f86662
    resource: repo://src/api.js
  - id: openwiki-source-94f012d51aa0a45617b98bc3
    resource: repo://src/db.js
  - id: openwiki-source-a4f5cf3b968431b367b0ab3f
    resource: repo://src/server.js
  - id: openwiki-source-9cfa8805bc3e9cdef8d5d035
    resource: repo://src/services/auth.js
  - id: openwiki-source-6450d2b5adc72542a799fb62
    resource: repo://src/services/discord.js
  - id: openwiki-source-4d4ff4ccf79125b64141240e
    resource: repo://src/services/panelAccounts.js
  - id: openwiki-source-01cbf810876b011cbb42abd8
    resource: repo://src/services/pterodactyl.js
generated: { by: "codex", at: "2026-11-08T11:43:31.162Z" }
---

# Discord 登入與面板帳號生命週期

Dash 的 Discord 身分、本地 session 與面板帳號是三種不同狀態。Discord 證明身分並提供社群／條款檢查資訊；SQLite 保存 Dash 使用者與 session；託管面板保存真正登入面板的帳號及密碼。

## OAuth 到登入完成

1. `GET /auth/discord` 取得或建立匿名 session。已登入且本地使用者仍存在時，直接導向 dashboard。
2. 正常 OAuth 流程產生隨機 state，存在 session，再導向 Discord，要求 identify、email、guilds.join scopes。
3. Callback 核對 code 與 session 中的 state，交換 access token 並取得 Discord 使用者。
4. 用 Bot 查詢 guild member 與 terms role。已設定且查出未加入時，嘗試用 OAuth token 加入 guild，再重新查詢。
5. `completeLogin()` 更新本地使用者，先拒絕有效停權、未加入社群或未同意條款者；面板已設定時同步帳號，成功才綁定 session、記錄登入並導向 `/dashboard`。

OAuth 交換、使用者讀取、社群查詢、加入社群與面板同步失敗有不同錯誤碼，導回登入頁交由前端顯示。面板同步失敗會清除 session 的使用者綁定，不會假裝完成登入。

`fetchGuildMember()` 在沒有 guild ID 或 Bot token 時回傳未檢查且允許通過的 flags；只填 terms role 不會自動啟用完整檢查。正式站點必須核對這組設定，不能把 flags 通過當作一定問過 Discord。

沒有 OAuth 設定時，僅允許非 production 且 `ALLOW_DEV_LOGIN=true` 使用固定 Demo profile；這條路徑略過面板同步。正式服務應關閉開發登入並設定真正 OAuth。

## Session 與 CSRF

瀏覽器拿到 `dash_session` 隨機 cookie，資料庫保存以 `SESSION_SECRET` 做 HMAC 的 token hash、獨立 CSRF token、使用者及 OAuth state。Session TTL 為 14 天；取得有效 session 時會更新資料庫到期時間。Cookie 預設 HttpOnly、SameSite=Lax，production 額外 Secure。

瀏覽器 API 的非 GET／HEAD／OPTIONS 請求必須帶與 session 相符的 `x-csrf-token`，否則回 419。Logout 刪除 session 並清除 cookie。`SESSION_SECRET` 改變會改變 token hash，既有 session 因而無法匹配；這個秘密也用來衍生待確認面板憑證的加密金鑰。

對外 [Dash API v1](../integrations/dash-api.md) 不使用這組 cookie／CSRF，而使用獨立 API key。

## 尋找或建立面板帳號

`pterodactyl.ensurePanelUser()` 先用 Discord ID 查 external_id，再嘗試已保存 panel_id、email 與 username。後三者並非只要數字 ID 存在就接受，還要符合 external_id、Discord username 或 email 等身分比對。

找到既有帳號時，只在欄位需要更新時 PATCH，payload 不包含 password，因此回訪不會重設密碼。找不到時才建立帳號、隨機產生獨立密碼；Pterodactyl 與 Pelican 的姓名欄位由 wrapper 處理。`panelAccounts.ensurePanelUser()` 保存對應 panel_id，並只在確實收到新建帳號的 initialPassword 時建立密碼提示。

## 初始密碼提示的保存與交付

新帳號的 username、email、password 會序列化，使用由 `SESSION_SECRET` 衍生的 key 做 AES-256-GCM 加密。AAD 綁定 Discord ID、panel ID 與憑證 UUID，最長保存 24 小時。SQLite 保存密文，不保存初始密碼明文。

本人透過 `GET /api/panel/initial-credentials` 讀取提示；該 endpoint 還要求目前帳號未有效停權且保有社群／條款 flags。提示不出現在一般 bootstrap。重新整理或再次登入可繼續取得尚未確認且未過期的內容。

使用者確認保存時，以 DELETE 與 matching credential ID 刪除，並通過 CSRF。過期、panel_id 不符、解密失敗或換 secret 時，內容不會被交付；損壞密文可被刪除而不阻擋登入。以 UUID 比對刪除也避免舊對話框的延遲確認刪掉新的提示。

## 重設密碼

`POST /api/panel/reset-password` 產生新密碼；設定面板時，必要時先確保面板帳號存在，再呼叫面板 PATCH。上游成功後才刪除原提示並寫入重設日誌，回傳新密碼交由前端呈現。上游失敗保留既有提示；不會提前宣告舊提示已確認。

失去原始提示時，不應從 log 或 bootstrap 尋找明文，而應走重設流程。上游請求錯誤可能回顯提交內容，wrapper 因此會遮蔽提交的 password；新增 logging 時也要維持這個邊界。

## 測試與修改入口

`tests/panel-login.test.js` 以本機 HTTP、臨時 SQLite 與假 Discord／面板服務檢查首次交付、回訪不改密碼、本人與 CSRF 限制、帳號匹配、上游失敗遮密、重設成功／失敗、資料庫重開、過期／損壞及社群／條款拒絕。它證明測試替身下的控制流，不能取代真實 OAuth callback、Bot 權限或面板登入驗證。

改帳號流程時需同時追蹤 `server.js`、`discord.js`、`auth.js`、`panelAccounts.js`、wrapper 與 `src/api.js` 的憑證 endpoint。不要只改前端提示而忽略未完成登入及憑證清理的分支。

相關主題：[面板整合](../integrations/hosting-panels.md)、[Dash API](../integrations/dash-api.md)、[安裝與測試](../operations/setup-testing-and-wiki.md)。
