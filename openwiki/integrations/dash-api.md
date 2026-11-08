---
type: integration
title: Dash 對外 API 與金鑰授權
description: Dash API v1 的金鑰、scopes、驗證順序、持久化限流、冪等寫入、稽核與瀏覽器 API 的邊界。
tags: [api, authentication, scopes, idempotency, rate-limiting]
verified:
  - by: openwiki/0.9.0
    at: 2026-11-08T11:43:31.162Z
sources:
  - id: openwiki-source-cd3e45085ed62ffbd4f86662
    resource: repo://src/api.js
  - id: openwiki-source-25d6cfb900dcbe8fcfd5dabe
    resource: repo://src/apiStore.js
  - id: openwiki-source-bd45bf780d40f5407cf7e841
    resource: repo://src/externalApi.js
  - id: openwiki-source-b24d56f76a6e141fa06dfd86
    resource: repo://src/services/apiKeys.js
generated: { by: "codex", at: "2026-11-08T11:43:31.162Z" }
---

# Dash 對外 API 與金鑰授權

Dash 提供 `{APP_URL}/api/v1` 給外部後端與自動化服務。這套 API 操作 Dash 的本地資料；它與 Dash 呼叫 Pterodactyl／Pelican 的 Application API 是不同的整合邊界。

## 三種憑證的責任

| 用途 | 憑證與入口 |
| --- | --- |
| 使用者與管理員瀏覽器操作 | Dash session cookie；寫入需要 CSRF |
| 外部服務呼叫 `/api/v1/*` | `Authorization: Bearer ...` 或 `X-API-Key`，二擇一 |
| Dash 呼叫託管面板 | 後端 `.env` 中所選 provider 的 Application API key |

`handleApi()` 在建立瀏覽器 session 前就分派 v1。其他版本化路徑得到 `API_VERSION_NOT_FOUND`，不回退成 cookie 驗證。外部 key 不能取代 `/api/admin/*` 所需的管理員 session；有效 cookie 也不能取代 v1 key。

## Key 的建立與撤銷

管理員從 `/admin/settings/api` 操作 `/api/admin/api-keys`，可建立、撤銷與輪替 key；CLI 入口是 `npm run api:keys`。完整 token 只在建立或輪替時回傳，SQLite 保存 SHA-256 雜湊，列表只暴露識別前綴與中繼資料。

Token 包含隨機 ID 與 32-byte 隨機 secret。驗證會檢查格式、固定時間雜湊比較，以及 key 的撤銷、期限與建立者狀態。建立者必須仍存在、是管理員且未遭有效停權。輪替在同一交易建立新 key 並撤銷舊 key。這是整合服務的權限，scope 可作用於其他使用者，不是限定本人帳號的登入 token。

預設期限為 90 天，預設每分鐘上限由 `DASH_API_RATE_LIMIT` 決定，未設定時為 60；單 key 可設定 1–6000 次／分鐘。明確撤銷不能靠重新授予建立者管理員資格復原。

## Endpoint 與 scope

| 功能 | 相對 `/api/v1` 路徑 | Scope |
| --- | --- | --- |
| 服務狀態 | `GET /status` | `status:read` |
| 驗證與 OpenAPI | `GET /auth/verify`、`GET /openapi.json` | 任一有效 key |
| 使用者、配額、伺服器 | `GET /users/{discord_id}` 及其 `/resources`、`/servers` | 各自的 `users:read`、`resources:read`、`servers:read` |
| 可用節點、Egg、價格 | `GET /catalog` | `catalog:read` |
| 調整代幣 | `POST /users/{discord_id}/coins` | `coins:write` |
| 建立兌換碼 | `POST /redeem-codes` | `redeem-codes:write` |
| 寫入活動紀錄 | `POST /logs` | `logs:write` |

沒有以對外 v1 建立面板伺服器或管理 API key 的 endpoint。使用者與伺服器回應採明確序列化，省略 email、上游敏感資料與 key secret。伺服器狀態來自 Dash 紀錄，不保證是當下的遠端狀態。

完整欄位、範例與單位請查 [API 指南](../../docs/api.md) 與 [OpenAPI](../../docs/openapi.json)。Discord ID 應保持字串，不轉成可能失去精度的 JavaScript number。

## 請求處理順序

`handleExternalApi()` 建立 request ID，檢查 API 開關、CORS 與 URL 憑證禁令，再驗證 key、扣用限流額度、匹配 method/path 與 scope。API 不接受一般 query parameters，也拒絕 URL 內帶 token/key 類欄位。重複或互相衝突的認證標頭會失敗。

CORS 只回應同站或已設定的 origin，preflight 有 method 與 header 白名單，不提供 cookie 作為 v1 授權。每把 key 的每分鐘計數存在 SQLite，跨重啟保留。認證失敗另有記憶體中的來源位址桶，以直接 TCP socket 位址判定，不信任 forwarded headers；反向代理後方可能共用同一失敗桶。

## 寫入與重試

POST 必須有 8–128 字元、符合允許格式的 `Idempotency-Key`，以及最多 64 KiB 的 JSON object。上傳讀完後會再驗證 key，避免上傳期間已撤銷或過期的權限繼續執行。

系統由 method、path 與穩定排序的 JSON 計算 fingerprint。以 key ID 加 Idempotency-Key 查找 24 小時內的 receipt：相同內容回傳既有結果並加 `Idempotency-Replayed: true`，不同內容回 409。沒有 receipt 時，業務寫入、receipt 與成功稽核在共用 SQLite savepoint 中提交；失敗則回復，不留下成功 receipt。

代幣調整只接受非零安全整數並限制單次幅度；不可藉數字字串或溢位繞過。重試仍需有效 key，並會經過限流。

## 錯誤、稽核與擴充

回應有 `X-Request-Id`；一般 JSON 同時有 `request_id`，成功的 OpenAPI 文件例外，以維持規格有效。限流回應包含限流標頭與 `Retry-After`。內部錯誤對外縮成穩定代碼，不直接傳出原始 exception。

認證後的稽核保存 key ID、method、endpoint template、狀態與來源中繼資料；不保存未認證流量的任意 URL／密鑰。API audit 保留 90 天，receipt 保留 24 小時。新增 endpoint 時要一起調整 routes、scope 白名單、嚴格欄位驗證、OpenAPI、語言錯誤與 `tests/api.test.js`。

測試涵蓋權限邊界、token 不外洩、撤銷與輪替、限流、並行重試、rollback、JSON/CORS、持久化與 OpenAPI 一致性。這些是本地 HTTP／SQLite 測試，不代表正式環境的反向代理已配置正確。

相關主題：[資料與交易](../architecture/runtime-and-data.md)、[瀏覽器登入](../workflows/identity-and-panel-accounts.md)、[資源與代幣](../workflows/servers-and-resources.md)。
