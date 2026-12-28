# Dash API v1

讓網站後端、機器人或自動化工作透過 HTTP 查詢會員、調整代幣與建立兌換碼。Base URL 是 `{APP_URL}/api/v1`，以 API key 驗證，不需要 Discord 登入、cookie 或 CSRF token。

[快速開始](#快速開始) · [管理 API key](#管理-api-key) · [端點](#端點) · [重試與限流](#重試限流與稽核) · [錯誤](#錯誤) · [範例](#範例)

> **English:** Create a key in **Admin → Settings → Dash API**, then send it as `Authorization: Bearer <key>` to `{APP_URL}/api/v1`. Every POST needs an `Idempotency-Key` header, and repeating a successful request with the same key and body within 24 hours returns the first result. Endpoints, fields and scopes are described in English in the [OpenAPI 3.1 specification](../src/openapi.json).

## 快速開始

1. 以管理員登入，開啟 **管理員控制台 → 系統設定 → Dash API**（`/admin/settings/api`）。
2. 在 **建立 API 金鑰** 填入名稱，選擇有效期限和權限。第一次試用保留預設勾選的「讀取服務狀態」即可。
3. 立即複製 key。完整的 key 只顯示這一次。
4. 在呼叫端設定網址與 key，再驗證是否可用。`DASH_URL` 是 Dash 的公開網址，不含 `/api/v1`。

   ```bash
   export DASH_URL="https://dash.example.com"
   read -rs DASH_API_KEY && export DASH_API_KEY   # 貼上 key 後按 Enter，畫面不會顯示

   curl "$DASH_URL/api/v1/auth/verify" -H "Authorization: Bearer $DASH_API_KEY"
   ```

成功時會回傳這把 key 的名稱、權限與期限：

```json
{
  "key": {
    "id": "0123456789abcdef",
    "name": "會員服務",
    "scopes": ["status:read"],
    "expires_at": "2027-03-28T00:00:00.000Z",
    "rate_limit": 60,
    "status": "active"
  },
  "request_id": "e2127d55-ccab-4dcd-8e3a-8b9cafb1b75a"
}
```

範例省略了部分欄位。收到 `401` 時，先確認 key 完整、沒有到期或撤銷，而且建立者仍是管理員。

## 管理 API key

**API key 的權限涵蓋所有會員，不是單一會員的登入憑證。** 只授予需要的權限，並保存在呼叫端的後端，不要放進公開的前端程式。

| 項目 | 規則 |
| --- | --- |
| 名稱 | 最多 80 字元，用來辨認是哪個服務在使用 |
| 有效期限 | 預設 90 天。後台可選 30、90、365 天或永不到期 |
| 呼叫上限 | 每把 key 分開計算，預設每分鐘 60 次，可設為 1–6000 |
| 輪替 | 建立名稱、權限、上限與到期時間相同的新 key，舊 key 立即失效，呼叫端要改用新的 key。只有仍有效的 key 可以輪替，執行輪替的管理員會成為新 key 的建立者 |
| 撤銷 | 立即失效，不能恢復 |
| 建立者 | 建立者被停權或取消管理員資格時，key 停止運作，恢復資格後可以繼續使用。建立者的帳號被刪除時，key 永久失效，要重新建立 |

Dash 只保存 key 的 SHA-256 雜湊。key 與 `SESSION_SECRET` 無關，重新啟動或更換 `SESSION_SECRET` 都不影響。

也可以在主機上管理 key。先切換到 `dash` 帳號與安裝目錄，再執行需要的指令：

```bash
sudo -u dash -H bash
cd /var/www/scresdash
```

```bash
npm --silent run api:keys -- create <管理員的 Discord ID> "會員服務" "status:read,users:read,coins:write" 90 60
npm --silent run api:keys -- list
npm --silent run api:keys -- rotate <管理員的 Discord ID> <key ID>
npm --silent run api:keys -- revoke <管理員的 Discord ID> <key ID>
```

`create` 最後兩個參數可以省略，依序是有效天數（1–3650 或 `never`，預設 90）與每分鐘上限。`create` 和 `rotate` 會在輸出的 `token` 欄位顯示一次完整的 key，不要把輸出寫進公開的日誌。

## 驗證

所有端點都需要有效的 key，包含狀態、驗證與 OpenAPI 文件。以下兩種標頭擇一使用，重複或同時傳送會被拒絕：

```http
Authorization: Bearer dash_live_<key_id>_<secret>
```

```http
X-API-Key: dash_live_<key_id>_<secret>
```

key 不能放在網址參數、請求內容或 cookie。經過外部網路時請使用 HTTPS。API key 不能呼叫 `/api/admin/*` 或其他需要登入的網站介面。

## 端點

| 方法 | 路徑 | 需要的權限 |
| --- | --- | --- |
| GET | `/api/v1/status` | `status:read` |
| GET | `/api/v1/auth/verify` | 任何有效的 key |
| GET | `/api/v1/openapi.json` | 任何有效的 key |
| GET | `/api/v1/users/{discord_id}` | `users:read` |
| GET | `/api/v1/users/{discord_id}/resources` | `resources:read` |
| GET | `/api/v1/users/{discord_id}/servers` | `servers:read` |
| GET | `/api/v1/catalog` | `catalog:read` |
| POST | `/api/v1/users/{discord_id}/coins` | `coins:write` |
| POST | `/api/v1/redeem-codes` | `redeem-codes:write` |
| POST | `/api/v1/logs` | `logs:write` |

- `discord_id` 是 16–22 位數字的字串。請保持字串形式，避免 JavaScript 的整數精度遺失。
- 資源與伺服器資料來自 Dash 自己的紀錄，不會即時查詢託管面板。
- 所有端點都沒有查詢參數，多傳會回傳 400。
- `users:read` 包含代幣餘額，不包含 email、面板 ID、管理員身分或資源配額。資源與伺服器清單各有獨立的權限。
- `/openapi.json` 回傳 [OpenAPI 3.1 規格](../src/openapi.json)，其中的伺服器網址會換成你的站點。

### 讀取資料的欄位與單位

除了 `/openapi.json`，成功的回應最外層都有 `request_id`（UUID）。日期時間都是 UTC，格式可能是 ISO 8601 或 `YYYY-MM-DD HH:MM:SS`，解析時兩種都要處理。`/status` 的 `time` 一律為 ISO 8601，`uptime` 單位為秒。`/auth/verify` 的 `key.rate_limit` 是每分鐘的請求上限，`expires_at` 為 `null` 表示永不到期。

| Endpoint | 回傳內容 |
| --- | --- |
| `GET /users/{discord_id}` | `user`: `discord_id`（字串）、`discord_name`、`avatar_url`、`coin`（Dash 代幣餘額）、`status.key`（`normal`／`incomplete`／`banned`）、`flags`（`in_dc_server`、`agree_terms`、`banned`，皆為布林值）、`requirements`（`in_dc_server`、`agree_terms`，皆為布林值，見表後說明）、`created_at`、`updated_at`。 |
| `GET /users/{discord_id}/resources` | `resources.total`、`resources.used`、`resources.remaining`；欄位與計算方式見下表。 |
| `GET /users/{discord_id}/servers` | `servers` 陣列；每筆含 `id`（Dash 本機紀錄 ID）、`identifier`（Panel 伺服器識別碼）、`name`、`status`（本機紀錄狀態）、`suspended`（布林值）、`cpu`、`ram`、`disk`、`databases`、`backup`、`additional_port`、`created_at`、`updated_at`。未刪除的紀錄皆會列出，包含 `pending_claim`。 |
| `GET /catalog` | `nodes`：`id`（Panel 節點 ID）、`name`、`location`；`eggs`：`id`（Panel Egg ID）、`name`、`description`；兩者只列啟用中的項目。`prices` 是以資源名稱為 key 的物件，每筆含 `resource`、`price`（Dash 代幣）、`unit_amount`（下表所列資源單位的數量）、`updated_at`。價格可能由管理員調整，請以回應值為準。 |

`flags.in_dc_server` 和 `flags.agree_terms` 是會員上次登入時的檢查結果。網站不要求的檢查不會真的執行，`flags` 仍記為 `true`。`requirements` 的同名欄位表示網站目前是否要求該項檢查，值為 `false` 時，不要把 `flags` 的 `true` 當成會員已加入社群或已同意條款。

| 資源欄位 | 單位 | `total`／`used`／`remaining` 的意義 |
| --- | --- | --- |
| `coin` | Dash 代幣 | 只在 `total`；代表目前餘額，不計入資源使用量。 |
| `cpu` | CPU 百分點（`100` = 一個完整 CPU 核心的配額） | 使用者配額／伺服器配置加總／剩餘配額。 |
| `ram`, `disk` | MiB（`1024` MiB = 1 GiB） | 使用者配額／伺服器配置加總／剩餘配額。 |
| `databases`, `backup`, `additional_port` | 個／槽／額外連接埠個數 | 使用者配額／伺服器配置加總／剩餘配額。 |
| `max_server` / `server_count` | 台 | `total.max_server` 是可持有的伺服器台數；`used.server_count` 是已使用台數；`remaining.max_server` 是剩餘台數。 |

`used` 僅統計 Dash 本機狀態不為 `deleted` 或 `pending_claim` 的伺服器紀錄；它是配置量加總，不是即時 CPU／記憶體使用率。`remaining` 以 `max(total − used, 0)` 計算，因此配額超用時顯示 0。`servers` 內的 `cpu`、`ram`、`disk` 及其他資源欄位使用相同單位；`status` 不是即時 Panel 狀態。`prices` 的 key 為 `cpu`、`ram`、`disk`、`max_server`、`additional_port`、`backup`、`databases`；`unit_amount` 對應該資源的單位，例如 `ram.unit_amount: 1024` 表示每 1024 MiB 的價格。

### 寫入資料

所有 POST 都要帶以下標頭。`Idempotency-Key` 用來避免重複執行，規則見 [安全地重試](#安全地重試)。

```http
Authorization: Bearer <API_KEY>
Content-Type: application/json
Idempotency-Key: membership-reward-20260922-001
```

POST 只接受 JSON 物件，上限 64 KiB，不接受壓縮內容或未知的欄位。

### 代幣調整

```http
POST /api/v1/users/100000000000000001/coins
```

```json
{ "amount": 10, "reason": "會員活動獎勵" }
```

- `amount` 必須是非零的 JSON 整數，不接受字串、布林值或小數。正數增加，負數扣除。
- 單次調整的絕對值上限由 `DASH_API_MAX_COIN_ADJUSTMENT` 設定，預設 10000。
- 調整後的餘額不能小於 0，也不能超過 JavaScript 的安全整數上限。
- `reason` 可以省略，提供時為 1–180 字元。

```json
{ "discord_id": "100000000000000001", "coin": 110, "adjustment": { "amount": 10, "reason": "會員活動獎勵" }, "request_id": "..." }
```

### 兌換碼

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

| 欄位 | 規則 |
| --- | --- |
| `code` | 4–64 個英數字、`_` 或 `-`，儲存時轉為大寫。省略或留空時自動產生 |
| `type` | `single`（預設）全站只能兌換一次；`reusable` 可由不同會員兌換。每位會員對同一組代碼最多兌換一次 |
| `max_uses` | 全站的兌換次數上限，預設 1，0 代表不限。要讓多人兌換 `reusable`，請設為大於 1 或 0 |
| `valid_from`、`valid_until` | 包含時區的 ISO 日期字串，或 `null`。結束不能早於開始 |
| `rewards` | 可包含 `coin`、`cpu`、`ram`、`disk`、`databases`、`backup`、`port`、`server`，單位同上表。`port` 加到 `additional_port`，`server` 加到 `max_server` |

`max_uses` 與每一項獎勵都是 0–1,000,000,000 的整數。

成功時回傳 201 與 `{ "code": { ... }, "request_id": "..." }`。`code` 物件包含大寫代碼、`type`、`max_uses`、`used_count`、`valid_from`、`valid_until`、`prize_coin`、`prize_cpu`、`prize_ram`、`prize_disk`、`prize_databases`、`prize_backup`、`prize_port`、`prize_server`、`created_at` 和 `is_active`（整數 1 或 0）。日誌會自動記錄這把 key 的建立者，請求不能指定操作人。

### 操作日誌

```http
POST /api/v1/logs
```

```json
{ "discord_id": "100000000000000001", "type": "membership_sync", "detail": "會員資料同步完成" }
```

`type` 為 1–48 個小寫字母、數字、`_` 或 `-`，`detail` 為 1–500 字元。成功時回傳 201 與 `{ "logged": true, "request_id": "..." }`。紀錄會出現在該會員的操作日誌，內容包含呼叫 key 的 ID。

## 重試、限流與稽核

### 安全地重試

**每個 POST 都要帶 `Idempotency-Key`**（8–128 個字元，可用英數字和 `. _ : -`）。每個新的操作使用新的 ID，同一個操作逾時重送時沿用原本的 ID，就不會重複入帳。

- 同一把 key 在 **24 小時**內以相同的 ID、路徑和 JSON 內容重送，會回傳第一次成功的結果，並加上 `Idempotency-Replayed: true` 標頭。`request_id` 每次都不同。
- 只有成功的寫入會保留結果。第一次失敗的請求，例如代幣不足，用同一個 ID 重送時會重新執行。
- JSON 欄位的順序不影響判斷。同一個 ID 用在不同的路徑或內容時，回傳 `409 IDEMPOTENCY_CONFLICT`。
- 寫入、操作日誌與重試紀錄在同一筆資料庫交易中完成，失敗不會只寫入一部分。
- 輪替後的新 key 不認得舊 key 的 ID。還沒確認結果的操作，請先查清楚再用新 key 送出。
- 24 小時後，同一個 ID 會視為新的操作。需要更長期的防重時，請自行保存交易 ID 與結果。

### 呼叫上限

每把 key 以固定的 60 秒區間計算，計數存在資料庫，重新啟動後仍然有效。重試與權限不足的請求也會計入。回應包含 `X-RateLimit-Limit`、`X-RateLimit-Remaining` 和 `X-RateLimit-Reset`（Unix 秒）。超過時回傳 429，並以 `Retry-After` 告知要等待的秒數。

系統更新期間，Dash 會短暫回傳 `503 MAINTENANCE` 與 `Retry-After: 30`。這個回應沒有 `request_id`，等待後以原本的 `Idempotency-Key` 重試即可。

憑證無效的請求另外依來源 IP 限制，每 60 秒最多 60 次。Dash 不信任 `X-Forwarded-For`，所以經過反向代理的請求會共用同一個來源，建議在代理層另外依用戶端 IP 限流。

### 稽核紀錄

除了維護期間，每個回應都有 `X-Request-Id` 標頭，JSON 回應另有相同的 `request_id`，查問題時請提供這個 ID。通過 key 驗證的呼叫會記錄 key ID、端點、時間、HTTP 狀態與來源 IP，保留 90 天，後台顯示最新 100 筆。紀錄不含完整的 key、請求內容或網址參數。

## 設定

在安裝目錄以 `dash` 帳號執行 `npm --silent run environment:api`，或直接修改 `.env` 後重新啟動。

| 設定 | 用途 |
| --- | --- |
| `DASH_API_ENABLED` | 預設 `true`。設為 `false` 會停用所有 v1 端點 |
| `DASH_API_RATE_LIMIT` | 新 key 預設的每分鐘上限，1–6000，預設 60。不會修改既有的 key |
| `DASH_API_MAX_COIN_ADJUSTMENT` | 單次代幣調整的絕對值上限，1–1,000,000,000，預設 10000 |
| `DASH_API_CORS_ORIGINS` | 允許以瀏覽器直接呼叫的網站，以逗號分隔完整來源，例如 `https://client.example,https://admin.example`。不支援 `*` |

API key 存在 Dash 使用的資料庫，不放在 `.env`。

伺服器之間的呼叫通常不帶 `Origin` 標頭，`DASH_API_CORS_ORIGINS` 可以留空。請求帶有 `Origin` 時，它必須是 Dash 自己的網址或清單內的網站。允許跨來源不等於授予資料權限，瀏覽器的請求一樣需要有效的 key。

## 錯誤

錯誤回應的格式是 `{ "error": "<代碼>", "request_id": "..." }`，不包含資料庫錯誤或密鑰。

| HTTP | 代碼 | 意義 |
| --- | --- | --- |
| 400 | `API_CREDENTIALS_IN_URL` | 不要把憑證放在網址參數 |
| 400 | `UNKNOWN_QUERY_PARAMETER`、`UNKNOWN_FIELD` | 不支援的網址參數或欄位 |
| 400 | `INVALID_JSON`、`JSON_OBJECT_REQUIRED` | 請求內容不是有效的 JSON 物件 |
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | 缺少 `Idempotency-Key` 或格式不符 |
| 400 | `INVALID_DISCORD_ID` | 會員 ID 必須是 16–22 位數字的字串 |
| 400 | `COIN_AMOUNT_REQUIRED`、`COIN_AMOUNT_TOO_LARGE` | 代幣數量無效或超過單次上限 |
| 400 | `INVALID_REDEEM_CODE`、`INVALID_REDEEM_TYPE`、`INVALID_MAX_USES`、`INVALID_REWARDS` | 兌換碼的欄位無效 |
| 400 | `INVALID_DATE`、`INVALID_DATE_RANGE` | 日期格式或區間無效 |
| 400 | `INVALID_EVENT_TYPE`、`LOG_DETAIL_REQUIRED`、`INVALID_REASON` | 日誌類型、內容或原因無效 |
| 400 | `INVALID_REQUEST` | 其他無法處理的請求 |
| 400 | `CORS_PREFLIGHT_INVALID` | 瀏覽器的預檢請求不完整，或方法不是 GET、POST |
| 401 | `API_KEY_REQUIRED`、`API_KEY_INVALID` | 沒有 key，或 key 無效、到期、撤銷、建立者已不是管理員 |
| 403 | `API_SCOPE_REQUIRED` | 權限不足，缺少的權限見 `required_scope` |
| 403 | `ORIGIN_NOT_ALLOWED`、`CORS_HEADERS_NOT_ALLOWED` | 瀏覽器的來源網站或自訂標頭不被允許 |
| 404 | `USER_NOT_FOUND`、`API_ENDPOINT_NOT_FOUND`、`API_VERSION_NOT_FOUND` | 找不到會員、端點或 API 版本 |
| 405 | `METHOD_NOT_ALLOWED` | 方法不正確，可用的方法見 `Allow` 標頭 |
| 409 | `IDEMPOTENCY_CONFLICT`、`REDEEM_CODE_EXISTS` | 相同 ID 的內容不同，或代碼已存在 |
| 409 | `NOT_ENOUGH_COINS`、`COIN_BALANCE_TOO_LARGE` | 調整後的餘額超出範圍 |
| 413 | `PAYLOAD_TOO_LARGE` | 請求內容超過 64 KiB |
| 415 | `JSON_CONTENT_TYPE_REQUIRED`、`CONTENT_ENCODING_UNSUPPORTED` | 不支援的請求格式 |
| 429 | `API_RATE_LIMITED` | 依 `Retry-After` 等待後再試 |
| 500 | `INTERNAL_ERROR` | Dash 內部錯誤，請以 request ID 查詢主機日誌 |
| 503 | `API_DISABLED` | API 已在設定中停用 |
| 503 | `MAINTENANCE` | 系統更新中，依 `Retry-After` 等待後再試 |

## 範例

兩個範例都為會員增加 10 代幣，需要 `coins:write` 權限，並從環境變數讀取 `DASH_URL` 與 `DASH_API_KEY`。

### JavaScript

使用 Node.js 內建的 `fetch`，儲存為 `.mjs` 檔執行。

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

### Python

需要 `requests` 套件。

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

## 從 `/api/bot/*` 遷移

舊的 `/api/bot/*` 已移除。

1. 將呼叫端改為 `/api/v1/*`。
2. 在後台建立有適當權限的新 key。舊的 `BOT_INTERNAL_TOKEN` 與 `X-Speedcloud-Bot-Token` 不再接受，也不會自動轉成新 key。
3. 寫入請求加上 `Idempotency-Key`。
4. 從 `.env` 移除 `BOT_API_*`、`DASH_INTERNAL_API_URL` 與 `DISCORD_BOT_API_*`。登入規則要求社群或身分組時，`DISCORD_BOT_TOKEN` 仍要保留。

回應也有變更：

- 代幣調整只回傳餘額與調整內容，不再包含完整的會員資料。需要時請另外讀取會員與資源端點。
- 寫入日誌回傳 201 與 `logged: true`，不再接受呼叫端指定的操作人與舊的欄位別名。
- 新的日誌類型為 `api_coin_adjust`、`api_code_create` 和 `api_event`，既有的日誌仍可讀取。
