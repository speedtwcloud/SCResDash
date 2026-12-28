# Dash 設定

[建置指南](../SETUP.md) · [上一步：開始與安裝](getting-started.md) · [下一步：系統服務與自動啟動](service.md)

> 本頁適用於 v1.0.0 之後的版本。使用 v1.0.0 時，請看 [該版的建置指南](https://github.com/speedtwcloud/SCResDash/blob/v1.0.0/docs/SETUP.md)。主機上有 MariaDB 時，不要照該版指南安裝 `mysql-server`，它會移除 MariaDB，面板會跟著停擺。

## 新站設定

執行一個指令，依畫面回答約 10 題，就能完成網站、Discord 登入、資料庫與託管面板的設定。每個答案都會先檢查再儲存，填錯時會說明原因並重新詢問。

```bash
sudo -u dash -H bash -c 'cd /var/www/scresdash && npm --silent run setup'
```

| 段落 | 會詢問的內容 | 先準備 |
| --- | --- | --- |
| 1. 網站 | 公開網址 | `https://` 開頭的網域。DNS 和網頁伺服器可以之後再設定 |
| 2. Discord 登入 | Client ID、Client Secret、誰可以登入。要檢查社群時再詢問 Bot Token 和身分組 | 畫面會列出要在 Discord 做的事，以及要貼上的網址 |
| 3. 資料庫 | SQLite 或 MySQL | 選 SQLite 不用準備。選 MySQL 時先 [建立資料庫與帳號](#mysql) |
| 4. 託管面板 | 面板網址、Application API Key | 在面板的管理後台 [建立金鑰](#連接-pterodactyl-或-pelican) |

- 機密輸入時不會顯示在畫面上。
- 每完成一段就會存檔。可以按 Ctrl+C 離開，之後執行同一個指令會跳過完成的部分。
- 資料庫裡已有 Dash 的資料時會保留並沿用。

最後會自動檢查一次。沒有 `✗` 就可以繼續 [系統服務與自動啟動](service.md)，「上線」段落的 `○` 是接下來幾步要完成的事。

本頁其餘內容說明各項設定的作用，以及之後如何修改。以下的 `npm` 指令都以 `dash` 帳號在安裝目錄執行：

```bash
sudo -u dash -H bash
cd /var/www/scresdash
umask 077
```

單項設定的精靈會在括號顯示目前值，按 Enter 沿用，輸入 `-` 可清除選填的欄位，最後輸入 `y` 儲存。設定存在 `.env`，修改後要重新啟動 Dash 才會生效。服務的同名環境變數優先於 `.env`。請私下保存 `.env` 與資料庫備份。

## 網站與 Session

新站設定會啟用正式模式、關閉開發登入、產生登入金鑰，並讓 Dash 只接受本機連線。要修改時執行：

```bash
npm --silent run environment:app
```

| 提示 | `.env` 設定 | 說明 |
| --- | --- | --- |
| Runtime mode | `NODE_ENV` | 正式站使用 `production` |
| HTTP port | `PORT` | 預設 `3000`。修改後，網頁伺服器的轉送目標也要一起改 |
| Listen address | `LISTEN_HOST` | `127.0.0.1` 只接受同一台主機的連線。網頁伺服器在 [其他主機或容器](webserver.md#網頁伺服器在其他主機或容器) 時才需要修改。留空時所有網路介面都能連入，舊版建立的站點就是如此 |
| Public Dash URL | `APP_URL` | 公開的 `https://` 網址，不含路徑 |
| Enable development login? | `ALLOW_DEV_LOGIN` | 正式站使用 `n` |
| Session signing secret | `SESSION_SECRET` | 按 Enter 保留 |

更新、重啟或移機時保留同一個 `SESSION_SECRET`。在金鑰提示輸入 `-` 會換一把新的，使用者需要重新登入，尚未確認的初始面板密碼也可能無法再顯示。

## Discord 登入

新站設定會帶你完成這些步驟：

1. 在 [Discord Developer Portal](https://discord.com/developers/applications) 建立 Application。
2. 在 **OAuth2** 頁的 **Redirects** 加入畫面顯示的網址並儲存，例如 `https://dash.example.com/auth/discord/callback`。協定、網域與路徑都要完全相同。
3. 從同一頁複製 **Client ID** 和 **Client Secret**。

之後要修改時執行下方指令。**OAuth redirect URI** 留空時，Dash 使用公開網址加上 `/auth/discord/callback`。更換網域時，若先前存過這一項，輸入 `-` 恢復預設值，並到 Discord 更新 Redirects。 [Discord OAuth2 文件](https://docs.discord.com/developers/topics/oauth2)

```bash
npm --silent run environment:discord
```

### 選用 Discord 社群與條款檢查

新站設定會問「誰可以登入」：

| 選項 | 需要 Bot | 說明 |
| --- | --- | --- |
| 所有人，登入時自動加入社群 | 是，並要有 **建立邀請**（Create Invite）權限 | 登入的人都會成為社群成員 |
| 只限已在社群裡的人 | 是，不需要任何權限 | 還沒加入的人無法登入。填了邀請連結時，會看到加入社群的按鈕 |
| 任何 Discord 帳號 | 否 | 不檢查社群，容易被開小帳重複領取資源 |

Bot 必須屬於同一個 Application。畫面會產生邀請網址，用它把 Bot 加進社群，再到 **Bot** 頁按 **Reset Token** 取得 Token。Dash 會用 Bot 找出社群，不必自己複製社群 ID。

需要條款身分組時，輸入身分組名稱即可。身分組由社群端的流程授予，Dash 只檢查成員有沒有。 [Discord 加入伺服器成員 API](https://docs.discord.com/developers/resources/guild#add-guild-member)

### 登入規則

登入規則由三個設定決定。新站設定會依你選的登入方式填好。用 `environment:discord` 修改時，最後三題答 `y` 或 `n` 會固定開啟或關閉，輸入 `-` 恢復自動判斷。

| `.env` 設定 | 開啟時 | 留空時（自動判斷） |
| --- | --- | --- |
| `DISCORD_REQUIRE_GUILD` | 必須是社群成員才能登入 | 社群 ID 和 Bot Token 都有填就開啟 |
| `DISCORD_AUTO_JOIN` | 登入時幫使用者加入社群 | 要求加入社群時開啟 |
| `DISCORD_REQUIRE_ROLE` | 必須有條款身分組才能登入 | 社群 ID、Bot Token 和身分組 ID 都有填就開啟 |

三項都留空時，行為與沒有這些設定的舊版相同。開啟身分組檢查時，也會要求加入社群。

- **不要求加入社群時，任何 Discord 帳號都能登入並領取預設資源，容易被開小帳重複領取。** 若要這樣設定，請先在後台調低新使用者的預設資源。
- **規則變嚴只在下次登入生效。** 已登入的使用者可以繼續使用。登入效期 14 天，使用期間會自動延長。
- **管理員也受同樣的規則限制。** Bot 失效時管理員同樣無法登入，請依下方的 [無法登入時從主機處理](#無法登入時從主機處理) 關閉檢查。
- **要求的檢查無法執行時，所有人都不能登入。** 例如開啟 `DISCORD_REQUIRE_GUILD` 卻沒有填 Bot Token、開啟身分組檢查卻關閉社群檢查，或填了無法辨識的值。啟動日誌與後台會寫出原因，訪客只看到請管理員處理的訊息。
- 關閉自動加入後，還沒加入的使用者會看到邀請連結（`DISCORD_INVITE_URL`），加入後再回來登入。

重新啟動後，日誌的 `Sign-in rules` 會列出生效的規則和來源。後台的 **系統設定 → Discord 設定** 也會顯示規則，並檢查 Bot Token、Bot 是否在社群內、身分組是否存在、是否有建立邀請權限，以及 Bot 與 OAuth 是否為同一個 Application。檢查結果會區分設定錯誤與 Discord 暫時無法連線。

#### 在後台修改

管理員可以在 **系統設定 → Discord 設定** 切換這三項，下次登入就會套用，不用重新啟動。社群 ID、身分組 ID 和 Bot Token 仍然只能在 `.env` 設定。

- 後台儲存後，三項都以後台的值為準，`.env` 的三個開關不再生效。按 **恢復沿用 .env** 可清除後台的值。
- 開啟任何一項檢查時，Dash 會先向 Discord 確認這些規則能正常執行，無法確認就不儲存。關閉檢查不需要 Discord 回應，Bot 失效時也能儲存。
- 不再要求加入社群，或你自己的帳號不符合（或暫時無法確認是否符合）新規則時，會先說明影響並請你確認。
- 每次儲存都會在面板日誌留下操作者，以及改前與改後的值。

#### 無法登入時從主機處理

Bot 失效等情況讓所有人都無法登入時，在 Dash 目錄以執行服務的帳號使用這些指令。SQLite 與 MySQL 都適用，不需要登入後台。

| 指令 | 作用 |
| --- | --- |
| `npm run login:rules` | 顯示目前的規則與來源 |
| `npm run login:rules:open` | 關閉全部檢查。任何 Discord 帳號都能登入，修好後請盡快重新開啟 |
| `npm run login:rules:env` | 清除後台儲存的值，恢復沿用 `.env` |

執行中的 Dash 在下次登入就會採用新規則，不用重新啟動。修改 `.env` 則仍要重新啟動：指令讀的是檔案目前的內容，執行中的 Dash 用的是啟動時的內容。主機指令不會寫入面板日誌，變更前後的規則會顯示在終端機。

#### 從舊版升級

這項功能在資料庫的 `config` 表新增三個欄位，升級後是空的，規則與升級前相同。後台的一鍵更新會自動處理。手動更新時，MySQL 站和 `DATABASE_AUTO_INIT=false` 的 SQLite 站（設定精靈的預設值）要在啟動新版前執行 `npm run db:init`，否則 Dash 會提示 schema 過舊並停止啟動。

#### 登入提示的連結

`DISCORD_INVITE_URL` 和 `DISCORD_TERMS_CHANNEL_URL` 可用 `npm --silent run environment:links` 設定。留空或仍是舊版範例網址時，登入提示不會顯示對應的按鈕。

## 選擇資料庫

大多數站點用 SQLite 就足夠，不需要另外維護資料庫服務。站點名稱、語言和新使用者的預設資源，都在 Dash 後台調整。

### SQLite

在新站設定選 SQLite 就完成了。資料庫存成 `/var/www/scresdash/data/dash.sqlite` 一個檔案，備份放在 `data/backups/`。

### MySQL

Dash 需要 MySQL 8.0.19 以上，不能使用 MariaDB。可以使用既有的 MySQL，或在同一台 Ubuntu 主機安裝。以下指令用有 `sudo` 權限的帳號執行，並在新站設定的資料庫段落之前完成。

> **和面板同一台主機時請先確認。** Pterodactyl 和 Pelican 常用 MariaDB。在這種主機安裝 `mysql-server` 會移除 MariaDB，面板會跟著停擺。請改用 SQLite，或使用其他主機上的 MySQL。下方指令發現 MariaDB 時會停止。

```bash
if dpkg -s mariadb-server 2>/dev/null | grep -q '^Status:.* installed'; then
  echo '這台主機有 MariaDB，請不要安裝 mysql-server。' >&2
else
  sudo apt install -y mysql-server && sudo systemctl enable --now mysql
fi
```

安裝完成後開啟 MySQL 主控台。

```bash
sudo env MYSQL_HISTFILE=/dev/null mysql
```

建立 Dash 專用資料庫與帳號。MySQL 會顯示產生的密碼，請存到安全的地方，稍後會用到。

```sql
CREATE DATABASE dash CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'dash'@'127.0.0.1' IDENTIFIED BY RANDOM PASSWORD;
GRANT ALL PRIVILEGES ON dash.* TO 'dash'@'127.0.0.1';
EXIT;
```

這組權限只套用到 Dash 的資料庫，包含初始化與後續 schema 更新所需權限。遠端 MySQL 請由資料庫管理員建立資料庫，並將帳號來源限制為 Dash 主機。 [MySQL CREATE USER 文件](https://dev.mysql.com/doc/refman/8.0/en/create-user.html)

回到新站設定，在資料庫段落選 MySQL。照上方步驟建立時，前四題都按 Enter 使用預設值，再貼上產生的密碼。連線成功後會自動建立資料表。主機是 `127.0.0.1`、`::1` 或 `localhost` 時，連線不離開這台主機，不必另外準備憑證。

跨主機連線必須使用 TLS，輸入與伺服器憑證相符的主機名稱。使用私有 CA 時，填入服務帳號可讀取的 CA 憑證 PEM 檔路徑。連遠端 MySQL 時若出現 `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`，表示連線沒有使用 TLS，請執行 `npm --silent run environment:database` 啟用 TLS 後重試。

Dash 最多同時開 10 條 MySQL 連線，讀取可以同時進行，寫入交易仍然依序執行。MySQL 的 `max_connections` 較小，或多個服務共用同一台 MySQL 時，可用 `npm --silent run environment:database` 調低連線數，也就是 `.env` 的 `MYSQL_POOL_SIZE`（1 到 100）。

### 沿用既有資料庫

新站設定連到已有 Dash 資料的資料庫時，會保留並沿用。既有站點要換資料庫時，執行 `npm --silent run environment:database`，並在初始化提示輸入 `n`。Dash 啟動時會檢查 schema 和面板綁定。要在兩種引擎間切換，先完成資料轉換與匯入，保留既有 `SESSION_SECRET`，再將精靈指向匯入後的資料庫。版本明確要求遷移時，先停服務和備份，再依版本說明執行 `npm run db:init`。 [版本安裝與更新](../RELEASE.md)

若既有站點的 SQLite 位於安裝目錄外，先停止 Dash 並備份，再將資料庫及當時存在的 `-wal`、`-shm` 檔移到 `/var/www/scresdash/data/`。確認 `dash` 帳號可寫入目錄及資料庫，再用精靈更新路徑並選擇跳過初始化。若服務另有 `DATABASE_PATH` 環境變數，請同步更新。在同一次停機期間，若 `dash` 帳號原有的家目錄也在站點外，可執行 `sudo usermod --home /var/www/scresdash/data dash`，讓後續 npm 快取寫入站點。

## 連接 Pterodactyl 或 Pelican

在託管面板的管理後台建立 **Application API Key**，並給予這些權限：

| 權限 | 項目 |
| --- | --- |
| 讀取與寫入 | 使用者（Users）、伺服器（Servers） |
| 讀取 | 節點（Nodes）、Allocations、Eggs。Pterodactyl 另需 Nests 和 Locations |

在新站設定填入面板的首頁網址，例如 `https://panel.example.com`，再貼上金鑰。面板類型會自動判斷。Pterodactyl 只有一個 Location 時會直接使用，有多個時再從清單選擇。

新伺服器安裝完成後會自動啟動。要關閉自動啟動、更換金鑰或 Location 時，先停止 Dash，再執行：

```bash
npm --silent run environment:panel
```

既有站若要切換託管面板，先完成面板端遷移，再依 [面板設定與遷移指南](../PANEL-MIGRATION.md) 重綁資料。

## 選用設定

執行 `npm --silent run environment:setup` 可從選單調整各分類，或直接執行對應指令。

| 指令 | 用途 |
| --- | --- |
| `npm --silent run setup:check` | 檢查所有設定，並列出還沒完成的步驟 |
| `npm --silent run environment:app` | 公開網址、連接埠與登入金鑰，見 [網站與 Session](#網站與-session) |
| `npm --silent run environment:discord` | Discord 登入與 Bot，見 [Discord 登入](#discord-登入) |
| `npm --silent run environment:database` | 資料庫連線，見 [選擇資料庫](#選擇資料庫) |
| `npm --silent run environment:panel` | 面板網址與金鑰，見 [連接 Pterodactyl 或 Pelican](#連接-pterodactyl-或-pelican) |
| `npm --silent run environment:links` | 官網、文件、社群邀請及使用條款等連結。留空的連結不會顯示 |
| `npm --silent run environment:api` | Dash API 開關、限流、代幣調整上限與 CORS |
| `npm --silent run environment:defaults` | 初始品牌、語言與資源。只影響之後建立的新資料庫，既有站點請在後台調整 |
| `npm --silent run environment:update` | 一鍵更新的模式、私人儲存庫 token 與發布簽章，見 [一鍵更新](../UPDATES.md) |

用腳本部署時，可以執行 `npm run environment:init` 建立含預設值和隨機金鑰的 `.env`，自行填入設定，再執行 `npm run db:init` 建立資料庫。之後用 `npm --silent run setup:check` 確認結果，設定有錯時結束代碼是 1。

## 首次登入與驗收

完成 [系統服務](service.md) 與 [網頁伺服器配置](webserver.md) 後，依 [首次登入與驗收](first-login.md) 設定管理員、開放節點和 Egg，並建立測試伺服器。

## 使用自己的圖片

網站圖示、標誌與背景可以換成自己的圖片。圖片放在 Dash 目錄的 `data/images/`，與程式內建的圖片分開，更新時會保留。安裝步驟會建立這個資料夾，缺少時 Dash 啟動也會補上。

1. 將圖片複製到資料夾，並讓執行服務的帳號可以讀取。支援 SVG、PNG、JPG、WebP、AVIF、GIF 與 ICO。

   ```bash
   sudo install -o dash -g dash -m 640 logo.svg /var/www/scresdash/data/images/logo.svg
   ```

2. 在後台 **系統設定 → 站點外觀與資源設定 → 外觀設定** 的圖片欄位填入 `/images/logo.svg`，確認左側預覽正常後儲存。
3. 標誌若要跟著淺色與深色切換，準備同名的兩張圖片，檔名結尾分別是 `-light` 與 `-dark`，例如 `logo-light.svg` 和 `logo-dark.svg`。**登入頁標誌** 與 **頁首品牌圖** 填入 `/images/logo-light.svg`，深色模式會自動換成 `logo-dark.svg`。沒有深色版本時，兩種模式都顯示填入的圖片。

資料夾裡的圖片不需登入就能開啟，請勿放入不想公開的檔案。備份站點時請一併備份 `data/images/`，更新前的自動備份只包含 `.env`、資料庫與程式檔案。
