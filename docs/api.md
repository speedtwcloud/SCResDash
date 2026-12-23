# Dash API v1

Dash 提供通用 HTTP API，讓網站後端、自動化工作與其他外部服務呼叫。公開 Base URL 為 `{APP_URL}/api/v1`，不需要 Discord 登入 cookie 或 CSRF token。Discord OAuth2 與社群成員驗證仍由原本的登入系統處理。

Dash provides a general HTTP API for external services. The base URL is `{APP_URL}/api/v1`. External calls use API keys; browser sessions and CSRF tokens are reserved for dashboard administration.

## 建立與管理 key / Key management

1. 以管理員登入，開啟 **面板設定 → Dash API** (`/admin/settings/api`)。
2. 填入整合名稱、每分鐘呼叫上限、有效期限，並選擇權限。
3. 建立後立即複製 key。完整 key 只回傳一次，列表只顯示識別前綴。
4. 不再使用時撤銷；輪替會建立相同權限與期限的新 key，並立即撤銷舊 key。外部服務需更新憑證。

Each key has a name, permissions, expiry and a per-minute request limit. Keys default to 90 days and 60 requests/minute. You can choose no expiry. Keys are managed by active administrators. Banned, deleted or demoted creators cannot authorize external calls; restoring their account/admin access restores unexpired, unrevoked keys. Explicit revocation is permanent.

金鑰是整合服務的憑證；權限作用於 **所有使用者**，並非個人使用者的登入 token。只授予必要權限。`users:read` 包含代幣餘額，不包含 email、Panel ID、管理員旗標或資源配額；資源與伺服器清單各有獨立讀取權限。金鑰不能呼叫 `/api/admin/*` 或其他需要登入的瀏覽器接口。

The database stores a SHA-256 hash of a cryptographically random key, never its plaintext. Authentication uses a constant-time digest comparison and checks expiry, revocation and the creator's current admin status on each request. Key hashes are independent of `SESSION_SECRET`, so keys survive restarts and session-secret rotation.

本機管理 CLI（需有伺服器檔案／資料庫存取權）：

```sh
npm run api:keys -- create <admin_discord_id> "Membership service" "status:read,users:read,coins:write" 90 60
npm run api:keys -- list
npm run api:keys -- rotate <admin_discord_id> <key_id>
npm run api:keys -- revoke <admin_discord_id> <key_id>
```

也可使用 `node scripts/api-keys.js ...`。建立／輪替以 JSON 回傳一次 `token`。不要將包含 token 的 CLI 輸出放入 CI 公開日誌。

## 驗證 / Authentication

二擇一，每次呼叫只傳一個憑證標頭：

```http
Authorization: Bearer dash_live_<key_id>_<secret>
```

```http
X-API-Key: dash_live_<key_id>_<secret>
```

重複或同時傳入兩種標頭會被拒絕。URL query、request body、cookie 與舊 token 標頭皆不能用來驗證。所有 v1 GET/POST endpoint（包含狀態、驗證及 OpenAPI 文件）都需要有效 key；CORS preflight 例外。

Use HTTPS for calls over external networks. Store keys on the calling service's backend, not in a public frontend bundle. The API never uses a shared environment token.

```sh
curl "$DASH_URL/api/v1/status" \
  -H "Authorization: Bearer $DASH_API_KEY"
```

```json
{
  "ok": true,
  "service": "speedcloud-dash",
  "version": "v1",
  "time": "2026-09-22T00:00:00.000Z",
  "uptime": 120,
  "request_id": "e2127d55-ccab-4dcd-8e3a-8b9cafb1b75a"
}
```

## Endpoints

| Method | Endpoint | Required scope |
| --- | --- | --- |
| GET | `/api/v1/status` | `status:read` |
| GET | `/api/v1/auth/verify` | Any valid key |
| GET | `/api/v1/openapi.json` | Any valid key |
| GET | `/api/v1/users/{discord_id}` | `users:read` |
| GET | `/api/v1/users/{discord_id}/resources` | `resources:read` |
| GET | `/api/v1/users/{discord_id}/servers` | `servers:read` |
| GET | `/api/v1/catalog` | `catalog:read` |
| POST | `/api/v1/users/{discord_id}/coins` | `coins:write` |
| POST | `/api/v1/redeem-codes` | `redeem-codes:write` |
| POST | `/api/v1/logs` | `logs:write` |

`discord_id` 是 16–22 位數字字串；請保持字串形式，避免 JavaScript 整數精度遺失。這是既有使用者的識別欄位，不代表呼叫端必須是 Discord 應用。資源與伺服器資料來自 Dash 本機紀錄，並非即時查詢 Panel。沒有查詢參數；未知 query 欄位會回傳 400。

`/auth/verify` returns `{ "key": { "id", "name", "scopes", "expires_at", "rate_limit", ... }, "request_id" }`. It never returns a secret or hash. `/openapi.json` returns the [OpenAPI 3.1 specification](../src/openapi.json) with the configured public server URL.

### 讀取資料的欄位與單位 / Read response fields and units

除 `/openapi.json` 外，成功回應最外層都有 `request_id`（UUID）；日期時間欄位是資料庫儲存的時間字串，可能為 ISO 8601 或 SQLite 的 UTC `YYYY-MM-DD HH:MM:SS` 格式。`/status` 的 `time` 一律為 ISO 8601 UTC，`uptime` 單位為秒。`/auth/verify` 的 `key.rate_limit` 單位為每 60 秒請求次數，`expires_at` 為 `null` 表示永不到期。

| Endpoint | 回傳內容 |
| --- | --- |
| `GET /users/{discord_id}` | `user`: `discord_id`（字串）、`discord_name`、`avatar_url`、`coin`（Dash 代幣餘額）、`status.key`（`normal`／`incomplete`／`banned`）、`flags`（`in_dc_server`、`agree_terms`、`banned`，皆為布林值）、`requirements`（`in_dc_server`、`agree_terms`，皆為布林值，見表後說明）、`created_at`、`updated_at`。 |
| `GET /users/{discord_id}/resources` | `resources.total`、`resources.used`、`resources.remaining`；欄位與計算方式見下表。 |
| `GET /users/{discord_id}/servers` | `servers` 陣列；每筆含 `id`（Dash 本機紀錄 ID）、`identifier`（Panel 伺服器識別碼）、`name`、`status`（本機紀錄狀態）、`suspended`（布林值）、`cpu`、`ram`、`disk`、`databases`、`backup`、`additional_port`、`created_at`、`updated_at`。未刪除的紀錄皆會列出，包含 `pending_claim`。 |
| `GET /catalog` | `nodes`：`id`（Panel 節點 ID）、`name`、`location`；`eggs`：`id`（Panel Egg ID）、`name`、`description`；兩者只列啟用中的項目。`prices` 是以資源名稱為 key 的物件，每筆含 `resource`、`price`（Dash 代幣）、`unit_amount`（下表所列資源單位的數量）、`updated_at`。價格可能由管理員調整，請以回應值為準。 |

`flags.in_dc_server` 和 `flags.agree_terms` 是使用者上次登入時的檢查結果。網站不要求的檢查不會真的執行，`flags` 仍記為 `true`。`requirements` 的同名欄位表示網站目前是否要求該項檢查，`false` 時請勿把 `flags` 的 `true` 當成使用者已加入社群或已同意條款。

`flags.in_dc_server` and `flags.agree_terms` come from the user's last sign-in and are `true` when the site does not require that check. The matching field in `requirements` tells whether the site currently requires it. When it is `false`, a `true` flag does not show that the user joined the server or accepted the terms.

| 資源欄位 | 單位 | `total`／`used`／`remaining` 的意義 |
| --- | --- | --- |
| `coin` | Dash 代幣 | 只在 `total`；代表目前餘額，不計入資源使用量。 |
| `cpu` | CPU 百分點（`100` = 一個完整 CPU 核心的配額） | 使用者配額／伺服器配置加總／剩餘配額。 |
| `ram`, `disk` | MiB（`1024` MiB = 1 GiB） | 使用者配額／伺服器配置加總／剩餘配額。 |
| `databases`, `backup`, `additional_port` | 個／槽／額外連接埠個數 | 使用者配額／伺服器配置加總／剩餘配額。 |
| `max_server` / `server_count` | 台 | `total.max_server` 是可持有的伺服器台數；`used.server_count` 是已使用台數；`remaining.max_server` 是剩餘台數。 |

`used` 僅統計 Dash 本機狀態不為 `deleted` 或 `pending_claim` 的伺服器紀錄；它是配置量加總，不是即時 CPU／記憶體使用率。`remaining` 以 `max(total − used, 0)` 計算，因此配額超用時顯示 0。`servers` 內的 `cpu`、`ram`、`disk` 及其他資源欄位使用相同單位；`status` 不是即時 Panel 狀態。`prices` 的 key 為 `cpu`、`ram`、`disk`、`max_server`、`additional_port`、`backup`、`databases`；`unit_amount` 對應該資源的單位，例如 `ram.unit_amount: 1024` 表示每 1024 MiB 的價格。

### 代幣調整 / Coin adjustments

```http
POST /api/v1/users/100000000000000001/coins
Authorization: Bearer <API_KEY>
Content-Type: application/json
Idempotency-Key: membership-reward-20260922-001
```

```json
{ "amount": 10, "reason": "會員活動獎勵" }
```

`amount` 必須是非零 JSON 整數；不接受字串、布林值或小數。正數增加、負數扣除，絕對值上限由 `DASH_API_MAX_COIN_ADJUSTMENT` 設定（預設 10000）。餘額不得小於 0 或超過 JavaScript safe integer 上限。`reason` 可省略，若提供則為 1–180 字元。

Response: `{ "discord_id": "...", "coin": 110, "adjustment": { "amount": 10, "reason": "會員活動獎勵" }, "request_id": "..." }`.

### 兌換碼 / Redeem codes

```http
POST /api/v1/redeem-codes
```

```json
{
  "code": "WELCOME-2026",
  "type": "reusable",
  "max_uses": 100,
  "valid_from": null,
  "valid_until": "2026-12-31T23:59:59Z",
  "rewards": { "coin": 100, "ram": 1024, "server": 1 }
}
```

`code` 可省略或留空自動產生；自訂代碼為 4–64 個英數字、`_` 或 `-`，儲存時轉為大寫。`type` 是 `single`（全站最多兌換一次，預設）或 `reusable`（不同使用者可兌換）。無論類型，每位使用者對同一代碼最多兌換一次。`max_uses` 是全域使用次數上限，預設 1、0 代表不限；若要讓多人使用 `reusable`，須將上限設為大於 1 或 0。日期須是包含時區的 ISO 字串或 null，結束不得早於開始。

獎勵可包含 `coin`、`cpu`、`ram`、`disk`、`databases`、`backup`、`port`、`server`，單位同上；`port` 加到使用者的 `additional_port`，`server` 加到 `max_server`。數值與 `max_uses` 皆為 0–1,000,000,000 整數。回傳 201 與 `{ "code": { ... }, "request_id": "..." }`；`code` 物件包含大寫代碼、`type`、`max_uses`、`used_count`、`valid_from`、`valid_until`、`prize_coin`、`prize_cpu`、`prize_ram`、`prize_disk`、`prize_databases`、`prize_backup`、`prize_port`、`prize_server`、`created_at`、`is_active`（SQLite 整數 1／0）。請求不能指定操作人，實際 key 與建立者會自動記錄。

### 操作日誌 / Activity logs

```http
POST /api/v1/logs
```

```json
{ "discord_id": "100000000000000001", "type": "membership_sync", "detail": "會員資料同步完成" }
```

`type` 為 1–48 個小寫字母、數字、`_` 或 `-`，`detail` 為 1–500 字元。回傳 201 與 `{ "logged": true, "request_id": "..." }`。紀錄以 `api_event` 類型儲存，包含呼叫 key 的 ID；不會回傳使用者完整資料。

## 重試、限流與稽核 / Retries, limits and audit

所有 POST 必須傳入 `Idempotency-Key`（8–128 個字元，英數字或 `. _ : -`）。每個邏輯操作使用新 ID；同一操作遇到逾時時重用原 ID。

- 同一把 API key、相同 request ID、method、path 和 JSON 內容，在 **24 小時**內重送會回傳原本的結果，並加上 `Idempotency-Replayed: true`。
- JSON object 欄位順序不同不影響重試判斷；語義不同的 body 回傳 `409 IDEMPOTENCY_CONFLICT`。
- 寫入、操作日誌與重試紀錄在同一筆資料庫交易中提交；失敗不會留下部分入帳。
- key 被撤銷或到期後，即使是重試也會被拒絕。key 輪替後是新的 idempotency 範圍，不能用新 key 重送尚未確認的舊交易。
- 24 小時後同一 ID 會視為新操作；應用若需要更長期防重，請保留自己的交易 ID 與結果。

每把 key 使用固定 60 秒區間限流，SQLite 計數會跨程序與重啟保留。重試和權限不足的請求也計入。回應包含 `X-RateLimit-Limit`、`X-RateLimit-Remaining`、`X-RateLimit-Reset`（Unix seconds），429 包含 `Retry-After`（seconds）。

無效憑證每個直接 TCP 來源另有限制：每 60 秒 60 次失敗，此桶在程序重啟後重設。為避免偽造來源，不信任 `X-Forwarded-For`；反向代理後方會共用代理來源桶，應搭配代理層的 client IP 限流。

每個 v1 回應都有 `X-Request-Id`，一般 JSON 回應另有 `request_id`（OpenAPI 文件僅使用標頭，以維持規格有效）。已識別 key 的呼叫會記錄 key ID、route template、時間、HTTP 狀態與直接來源 IP，保留 90 天；後台顯示最新 100 筆。認證前遭拒的流量不寫入 SQLite，避免攻擊者灌滿稽核表。稽核不儲存完整 key、body 或 URL query。

POST 僅接受 `application/json` object，限制 64 KiB，不接受壓縮內容或未知欄位。預設不傳送跨來源瀏覽器憑證；外部伺服器呼叫不受 CORS 限制。

## 設定 / Environment

```env
APP_URL=https://dash.example.com
DASH_API_ENABLED=true
DASH_API_RATE_LIMIT=60
DASH_API_MAX_COIN_ADJUSTMENT=10000
DASH_API_CORS_ORIGINS=
```

`DASH_API_RATE_LIMIT` 是新 key 的預設每分鐘上限（1–6000），不會修改既有 key。`DASH_API_ENABLED=false` 暫停所有 v1 API。API key 存在 SQLite，由後台或 CLI 管理，不放在 `.env`。

如需特定網站以瀏覽器發送請求，可設定逗號分隔的精確 origin：`DASH_API_CORS_ORIGINS=https://client.example,https://admin.example`。不使用 `*`；CORS 不授予資料權限，也不替代 key 驗證。伺服器對伺服器整合可保持空白。

## 錯誤 / Errors

| HTTP | Error | Meaning |
| --- | --- | --- |
| 400 | `API_CREDENTIALS_IN_URL` | Do not send credentials in URL parameters |
| 400 | `UNKNOWN_QUERY_PARAMETER`, `UNKNOWN_FIELD` | Unsupported parameter or body field |
| 400 | `INVALID_JSON`, `JSON_OBJECT_REQUIRED` | Invalid JSON object |
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Missing or malformed Idempotency-Key |
| 400 | `INVALID_DISCORD_ID` | User identifier must be a 16–22 digit string |
| 400 | `COIN_AMOUNT_REQUIRED`, `COIN_AMOUNT_TOO_LARGE` | Invalid or out-of-limit adjustment |
| 400 | `INVALID_REDEEM_CODE`, `INVALID_REDEEM_TYPE`, `INVALID_MAX_USES`, `INVALID_REWARDS` | Invalid redeem-code input |
| 400 | `INVALID_DATE`, `INVALID_DATE_RANGE` | Invalid validity interval |
| 400 | `INVALID_EVENT_TYPE`, `LOG_DETAIL_REQUIRED`, `INVALID_REASON` | Invalid log or reason text |
| 401 | `API_KEY_REQUIRED`, `API_KEY_INVALID` | Missing, invalid, revoked, expired or inactive key |
| 403 | `API_SCOPE_REQUIRED` | Missing permission; see `required_scope` |
| 403 | `ORIGIN_NOT_ALLOWED` | Cross-origin website not allowed |
| 404 | `USER_NOT_FOUND`, `API_ENDPOINT_NOT_FOUND`, `API_VERSION_NOT_FOUND` | Resource, route or API version not found |
| 405 | `METHOD_NOT_ALLOWED` | See `Allow` header |
| 409 | `IDEMPOTENCY_CONFLICT`, `REDEEM_CODE_EXISTS` | Conflicting retry or duplicate code |
| 409 | `NOT_ENOUGH_COINS`, `COIN_BALANCE_TOO_LARGE` | Invalid resulting balance |
| 413 | `PAYLOAD_TOO_LARGE` | JSON body over 64 KiB |
| 415 | `JSON_CONTENT_TYPE_REQUIRED`, `CONTENT_ENCODING_UNSUPPORTED` | Unsupported request format |
| 429 | `API_RATE_LIMITED` | Wait for `Retry-After` |
| 500 | `INTERNAL_ERROR` | Internal failure; use request ID for investigation |
| 503 | `API_DISABLED` | API disabled by configuration |

Internal database errors and secrets are never returned in v1 errors.

## JavaScript example

```js
import { randomUUID } from 'node:crypto';

const base = process.env.DASH_URL.replace(/\/$/, '') + '/api/v1';
async function dashRequest(path, { method = 'GET', body, idempotencyKey } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.DASH_API_KEY}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(10000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(`${result.error} (${result.request_id})`);
  return result;
}

const requestId = randomUUID(); // Keep this value when retrying the same operation.
const result = await dashRequest('/users/100000000000000001/coins', {
  method: 'POST', body: { amount: 10, reason: 'Membership reward' }, idempotencyKey: requestId,
});
console.log(result.coin);
```

## Python example

```python
import os
import uuid
import requests

request_id = str(uuid.uuid4())  # Reuse this ID on retries of this operation.
response = requests.post(
    os.environ['DASH_URL'].rstrip('/') + '/api/v1/users/100000000000000001/coins',
    headers={
        'Authorization': 'Bearer ' + os.environ['DASH_API_KEY'],
        'Idempotency-Key': request_id,
    },
    json={'amount': 10, 'reason': 'Membership reward'},
    timeout=10,
)
response.raise_for_status()
print(response.json()['coin'])
```

## 從舊版本遷移 / Migration

這是明確的 API 版本切換：`/api/bot/*` 已移除。更新呼叫端為 `/api/v1/*`，在後台建立有適當 scopes 的新 key，寫入請求加上 `Idempotency-Key`。舊 `BOT_INTERNAL_TOKEN` 與 `X-Speedcloud-Bot-Token` 不再接受，也不會自動匯入成新 key。

從部署環境移除舊 `BOT_API_*`、`DASH_INTERNAL_API_URL`、`DISCORD_BOT_API_*` 設定。Dash 對外 API 不再向額外的狀態服務發送請求。真正用於 Discord OAuth 社群成員／條款驗證的 `DISCORD_BOT_TOKEN` 仍需保留。

Coin responses now return only the balance and adjustment, rather than a full user profile. Read the user/resources endpoints separately with the appropriate scopes. Log writes now return 201 and `logged: true`; caller-supplied actor IDs and legacy body aliases are no longer accepted. New log event names are `api_coin_adjust`, `api_code_create` and `api_event`. Existing historical logs remain readable.

## Verification

```sh
npm run check
npm test
```

The API tests use a temporary SQLite database and a loopback HTTP server, override all application environment values, and never use the real `.env` credentials or application database.
