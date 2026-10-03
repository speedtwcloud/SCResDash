# Discord Bot API

SpeedCloud provides two API directions:

- Bot -> Dash: the Discord bot calls Dash to read users, adjust coins, create redeem codes, and write activity logs.
- Dash -> Bot: Dash calls the Discord bot to check whether the bot service is online.

SpeedCloud 提供兩個 API 方向：

- Bot -> Dash：Discord Bot 呼叫 Dash，用於查詢用戶、調整代幣、建立兌換碼、寫入操作日誌。
- Dash -> Bot：Dash 呼叫 Discord Bot，用於確認 Bot 服務是否正常運作。

## Environment / 環境變數

Dash `.env`:

```env
# Bot -> Dash
DASH_INTERNAL_API_URL=http://127.0.0.1:3000
BOT_INTERNAL_TOKEN=replace-with-a-long-random-token
BOT_API_LOCAL_ONLY=true
BOT_API_MAX_COIN_ADJUSTMENT=10000

# Dash -> Bot
DISCORD_BOT_API_URL=http://127.0.0.1:3001
DISCORD_BOT_API_TOKEN=replace-with-another-long-random-token
DISCORD_BOT_API_STATUS_PATH=/api/dash/status
```

Token 建議使用長隨機字串。Recommended token generator:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

## Authentication / 驗證方式

Both directions use Bearer tokens.

兩個方向都使用 Bearer Token。

Bot -> Dash:

```http
Authorization: Bearer <BOT_INTERNAL_TOKEN>
```

Dash -> Bot:

```http
Authorization: Bearer <DISCORD_BOT_API_TOKEN>
```

## Permissions / 權限

`BOT_INTERNAL_TOKEN` allows the Discord bot to call Dash endpoints.

`BOT_INTERNAL_TOKEN` 允許 Discord Bot 呼叫 Dash 端點。

| Operation | Endpoint | Permission |
| --- | --- | --- |
| Check Dash status | `GET /api/bot/status` | Read service health |
| Get user | `GET /api/bot/users/{discord_id}` | Read bot-safe user data, excluding email |
| Adjust coins | `POST /api/bot/users/{discord_id}/coins` | Add or remove coins within `BOT_API_MAX_COIN_ADJUSTMENT` |
| Create redeem code | `POST /api/bot/redeem-codes` | Create a redeem code and optional rewards |
| Write activity log | `POST /api/bot/logs` | Add a bot-related record to the user's activity log |

| 操作 | 端點 | 權限 |
| --- | --- | --- |
| 檢查 Dash 狀態 | `GET /api/bot/status` | 讀取服務狀態 |
| 查詢用戶 | `GET /api/bot/users/{discord_id}` | 讀取 Bot 可用的用戶資料，不包含 email |
| 調整代幣 | `POST /api/bot/users/{discord_id}/coins` | 在 `BOT_API_MAX_COIN_ADJUSTMENT` 限制內增加或扣除代幣 |
| 建立兌換碼 | `POST /api/bot/redeem-codes` | 建立兌換碼與獎勵 |
| 寫入操作日誌 | `POST /api/bot/logs` | 在指定用戶的操作日誌中新增 Bot 相關紀錄 |

`DISCORD_BOT_API_TOKEN` allows Dash to call the Discord bot status endpoint.

`DISCORD_BOT_API_TOKEN` 允許 Dash 呼叫 Discord Bot 的狀態端點。

| Operation | Endpoint | Permission |
| --- | --- | --- |
| Check Discord bot status | `GET {DISCORD_BOT_API_STATUS_PATH}` | Read bot service health |

| 操作 | 端點 | 權限 |
| --- | --- | --- |
| 檢查 Discord Bot 狀態 | `GET {DISCORD_BOT_API_STATUS_PATH}` | 讀取 Bot 服務狀態 |

## Bot -> Dash Endpoints / Bot 呼叫 Dash

Base URL:

```text
{DASH_INTERNAL_API_URL}
```

### Dash Status / Dash 狀態

```http
GET /api/bot/status
```

Response:

```json
{
  "ok": true,
  "service": "speedcloud-dash",
  "time": "2026-06-25T12:00:00.000Z",
  "internalUrl": "http://127.0.0.1:3000",
  "localOnly": true
}
```

### Get User / 查詢用戶

```http
GET /api/bot/users/{discord_id}
```

Response:

```json
{
  "user": {
    "discord_id": "1026456859957280798",
    "discord_name": "oyzjerry",
    "avatar_url": "https://cdn.discordapp.com/...",
    "coin": 100,
    "admin": false,
    "status": { "key": "normal" },
    "flags": {
      "in_dc_server": true,
      "agree_terms": true,
      "banned": false
    },
    "resources": {
      "used": {},
      "quota": {}
    },
    "created_at": "2026-06-12T00:00:00.000Z",
    "updated_at": "2026-06-25T00:00:00.000Z"
  }
}
```

Possible `status.key` values:

| Value | Meaning |
| --- | --- |
| `normal` | User can use Dash normally |
| `incomplete` | User has not completed Discord server or terms checks |
| `banned` | User is suspended |

可能的 `status.key`：

| 值 | 說明 |
| --- | --- |
| `normal` | 用戶狀態正常 |
| `incomplete` | 用戶尚未完成社群或條款檢查 |
| `banned` | 用戶已被停權 |

### Adjust Coins / 調整代幣

```http
POST /api/bot/users/{discord_id}/coins
Content-Type: application/json
```

Body:

```json
{
  "amount": 10,
  "reason": "聊天獎勵"
}
```

Rules:

- `amount` must be an integer.
- `amount` cannot be `0`.
- Positive values add coins.
- Negative values remove coins.
- The result cannot make the user's coin balance negative.
- The absolute value cannot exceed `BOT_API_MAX_COIN_ADJUSTMENT`.

規則：

- `amount` 必須是整數。
- `amount` 不能是 `0`。
- 正數代表增加代幣。
- 負數代表扣除代幣。
- 調整後不能讓用戶代幣變成負數。
- 絕對值不能超過 `BOT_API_MAX_COIN_ADJUSTMENT`。

### Create Redeem Code / 建立兌換碼

```http
POST /api/bot/redeem-codes
Content-Type: application/json
```

Body:

```json
{
  "code": "",
  "max_uses": 10,
  "type": "reusable",
  "valid_from": null,
  "valid_until": null,
  "rewards": {
    "coin": 100,
    "cpu": 100,
    "ram": 1024,
    "disk": 1024,
    "databases": 1,
    "backup": 1,
    "port": 1,
    "server": 1
  },
  "actor_discord_id": "1026456859957280798"
}
```

Rules:

- `code` can be empty; Dash will generate one.
- `type` can be `single` or `reusable`.
- `max_uses` uses `0` for unlimited uses.
- `valid_from` and `valid_until` can be `null` or ISO date strings.
- Reward values can be omitted or set to `0`.

規則：

- `code` 可以留空，Dash 會自動產生。
- `type` 可以是 `single` 或 `reusable`。
- `max_uses` 設為 `0` 代表不限使用次數。
- `valid_from` 與 `valid_until` 可以是 `null` 或 ISO 日期字串。
- 獎勵欄位可以省略或設為 `0`。

### Write Activity Log / 寫入操作日誌

```http
POST /api/bot/logs
Content-Type: application/json
```

Body:

```json
{
  "discord_id": "1026456859957280798",
  "type": "chat_reward",
  "detail": "聊天獎勵 +10 代幣"
}
```

Rules:

- `type` accepts lowercase letters, numbers, `_`, and `-`.
- `type` can be up to 48 characters.
- `detail` should describe the bot action.

規則：

- `type` 只能使用小寫英文、數字、`_`、`-`。
- `type` 最多 48 字元。
- `detail` 應描述 Bot 執行的操作。

## Dash -> Bot Endpoint / Dash 呼叫 Bot

Base URL:

```text
{DISCORD_BOT_API_URL}
```

### Bot Status / Bot 狀態

Dash calls this endpoint from `/admin/settings/discord`.

Dash 會在 `/admin/settings/discord` 呼叫這個端點。

```http
GET {DISCORD_BOT_API_STATUS_PATH}
```

Expected response:

```json
{
  "ok": true,
  "service": "speedcloud-discord-bot",
  "version": "0.1.0",
  "time": "2026-06-25T12:00:00.000Z",
  "uptime": 3600,
  "guilds": 1,
  "latency": 42
}
```

Accepted aliases:

- `name` can be used instead of `service`.
- `timestamp` can be used instead of `time`.
- `uptime_seconds` can be used instead of `uptime`.
- `guild_count` can be used instead of `guilds`.
- `ping` can be used instead of `latency`.

可接受的別名：

- `name` 可代替 `service`。
- `timestamp` 可代替 `time`。
- `uptime_seconds` 可代替 `uptime`。
- `guild_count` 可代替 `guilds`。
- `ping` 可代替 `latency`。

## JavaScript Examples / JavaScript 範例

Node.js 18+ has built-in `fetch`.

Node.js 18+ 內建 `fetch`。

```js
const DASH_URL = process.env.DASH_INTERNAL_API_URL || 'http://127.0.0.1:3000';
const DASH_TOKEN = process.env.BOT_INTERNAL_TOKEN;

async function dashRequest(path, options = {}) {
  const response = await fetch(`${DASH_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${DASH_TOKEN}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Dash API error ${response.status}`);
  }
  return data;
}

async function getUser(discordId) {
  return dashRequest(`/api/bot/users/${discordId}`);
}

async function addCoins(discordId, amount, reason) {
  return dashRequest(`/api/bot/users/${discordId}/coins`, {
    method: 'POST',
    body: JSON.stringify({ amount, reason }),
  });
}

async function createRedeemCode() {
  return dashRequest('/api/bot/redeem-codes', {
    method: 'POST',
    body: JSON.stringify({
      code: '',
      max_uses: 10,
      type: 'reusable',
      rewards: { coin: 100 },
    }),
  });
}

async function writeLog(discordId, type, detail) {
  return dashRequest('/api/bot/logs', {
    method: 'POST',
    body: JSON.stringify({ discord_id: discordId, type, detail }),
  });
}
```

Express status endpoint for Dash -> Bot:

給 Dash 呼叫的 Express 狀態端點：

```js
import express from 'express';

const app = express();
const token = process.env.DISCORD_BOT_API_TOKEN;
const startedAt = Date.now();

app.get('/api/dash/status', (req, res) => {
  if (req.headers.authorization !== `Bearer ${token}`) {
    return res.status(401).json({ error: 'UNAUTHORIZED' });
  }

  res.json({
    ok: true,
    service: 'speedcloud-discord-bot',
    version: '0.1.0',
    time: new Date().toISOString(),
    uptime: Math.floor((Date.now() - startedAt) / 1000),
    guilds: 1,
    latency: 0,
  });
});

app.listen(3001, '127.0.0.1');
```

## Python Examples / Python 範例

Install dependency:

安裝套件：

```powershell
pip install requests
```

```python
import os
import requests

DASH_URL = os.getenv("DASH_INTERNAL_API_URL", "http://127.0.0.1:3000")
DASH_TOKEN = os.getenv("BOT_INTERNAL_TOKEN")


def dash_request(path, method="GET", json=None):
    response = requests.request(
        method,
        f"{DASH_URL}{path}",
        headers={
            "Authorization": f"Bearer {DASH_TOKEN}",
            "Content-Type": "application/json",
        },
        json=json,
        timeout=10,
    )
    data = response.json() if response.content else {}
    if not response.ok:
        raise RuntimeError(data.get("error") or f"Dash API error {response.status_code}")
    return data


def get_user(discord_id):
    return dash_request(f"/api/bot/users/{discord_id}")


def add_coins(discord_id, amount, reason):
    return dash_request(
        f"/api/bot/users/{discord_id}/coins",
        method="POST",
        json={"amount": amount, "reason": reason},
    )


def create_redeem_code():
    return dash_request(
        "/api/bot/redeem-codes",
        method="POST",
        json={
            "code": "",
            "max_uses": 10,
            "type": "reusable",
            "rewards": {"coin": 100},
        },
    )


def write_log(discord_id, event_type, detail):
    return dash_request(
        "/api/bot/logs",
        method="POST",
        json={"discord_id": discord_id, "type": event_type, "detail": detail},
    )
```

Flask status endpoint for Dash -> Bot:

給 Dash 呼叫的 Flask 狀態端點：

```powershell
pip install flask
```

```python
import os
import time
from datetime import datetime, timezone
from flask import Flask, jsonify, request

app = Flask(__name__)
started_at = time.time()
token = os.getenv("DISCORD_BOT_API_TOKEN")


@app.get("/api/dash/status")
def dash_status():
    if request.headers.get("Authorization") != f"Bearer {token}":
        return jsonify({"error": "UNAUTHORIZED"}), 401

    return jsonify({
        "ok": True,
        "service": "speedcloud-discord-bot",
        "version": "0.1.0",
        "time": datetime.now(timezone.utc).isoformat(),
        "uptime": int(time.time() - started_at),
        "guilds": 1,
        "latency": 0,
    })


app.run(host="127.0.0.1", port=3001)
```

## Error Codes / 錯誤代碼

| Code | Meaning |
| --- | --- |
| `BOT_API_NOT_CONFIGURED` | Dash has no valid `BOT_INTERNAL_TOKEN` |
| `BOT_API_LOCAL_ONLY` | Request blocked by `BOT_API_LOCAL_ONLY` |
| `BOT_API_UNAUTHORIZED` | Missing or invalid Bot -> Dash token |
| `INVALID_DISCORD_ID` | Invalid Discord ID |
| `USER_NOT_FOUND` | User does not exist in Dash |
| `COIN_AMOUNT_REQUIRED` | Coin amount is missing, zero, or not an integer |
| `COIN_AMOUNT_TOO_LARGE` | Coin amount exceeds `BOT_API_MAX_COIN_ADJUSTMENT` |
| `NOT_ENOUGH_COINS` | The adjustment would make the user's balance negative |
| `BOT_LOG_DETAIL_REQUIRED` | Log detail is missing |
| `DISCORD_BOT_API_NOT_CONFIGURED` | Dash -> Bot API URL or token is missing |
| `DISCORD_BOT_API_URL_INVALID` | `DISCORD_BOT_API_URL` is not a valid URL |

| 代碼 | 說明 |
| --- | --- |
| `BOT_API_NOT_CONFIGURED` | Dash 未設定有效的 `BOT_INTERNAL_TOKEN` |
| `BOT_API_LOCAL_ONLY` | 請求被 `BOT_API_LOCAL_ONLY` 擋下 |
| `BOT_API_UNAUTHORIZED` | Bot -> Dash Token 缺失或錯誤 |
| `INVALID_DISCORD_ID` | Discord ID 格式不正確 |
| `USER_NOT_FOUND` | Dash 找不到該用戶 |
| `COIN_AMOUNT_REQUIRED` | 代幣數量缺失、為 0 或不是整數 |
| `COIN_AMOUNT_TOO_LARGE` | 代幣數量超過 `BOT_API_MAX_COIN_ADJUSTMENT` |
| `NOT_ENOUGH_COINS` | 調整後會讓用戶代幣變成負數 |
| `BOT_LOG_DETAIL_REQUIRED` | 缺少日誌內容 |
| `DISCORD_BOT_API_NOT_CONFIGURED` | Dash -> Bot API URL 或 Token 未設定 |
| `DISCORD_BOT_API_URL_INVALID` | `DISCORD_BOT_API_URL` 不是有效 URL |
