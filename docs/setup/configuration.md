# Dash 設定

[建置指南](../SETUP.md) · [上一步：開始與安裝](getting-started.md) · [下一步：系統服務與自動啟動](service.md)

先以 `dash` 帳號進入安裝目錄。下方的 npm 指令都在這個 shell 中執行。

```bash
sudo -u dash -H bash
cd /var/www/scresdash
umask 077
npm run environment:init
```

精靈會從專案根目錄讀寫 `.env`。留空可保留目前值，輸入 `-` 可清除支援此操作的可選欄位。機密輸入會隱藏，完成後輸入 `y` 儲存。服務的同名環境變數優先於 `.env`。請私下保存 `.env` 與資料庫備份。

## 網站與 Session

```bash
npm --silent run environment:app
```

| 提示 | 輸入 |
| --- | --- |
| Runtime mode | `production` |
| HTTP port | `3000` |
| Public Dash URL | `https://dash.example.com`，使用實際 HTTPS 網域，僅填來源網址 |
| Enable development login? | `n` |
| Session signing secret | 按 Enter 保留初始化產生的隨機金鑰 |

部署更新、重啟或移機時保留同一個 `SESSION_SECRET`。在金鑰提示輸入 `-` 會輪替金鑰，使用者需要重新登入，尚未確認的舊面板初始密碼提示也可能無法解密。

## Discord 登入

1. 在 [Discord Developer Portal](https://discord.com/developers/applications) 建立 Application，於 **OAuth2** 取得 **Client ID** 和 **Client Secret**。
2. 在同頁的 **Redirects** 新增並儲存 `https://dash.example.com/auth/discord/callback`。請更換為實際網域，完整比對協定、網域與路徑。
3. 執行下方指令並填入 Client ID 和 Client Secret。**OAuth redirect URI** 留空時，Dash 使用公開網址加上 `/auth/discord/callback`。若修改既有站點且已存入舊 URI，可輸入 `-` 恢復使用預設值。 [Discord OAuth2 文件](https://docs.discord.com/developers/topics/oauth2)

```bash
npm --silent run environment:discord
```

### 選用 Discord 社群與條款檢查

需要自動加入社群或檢查成員資格時，使用同一個 Application 的 Bot。從 Developer Portal 的 **Bot** 頁取得 Token，透過 **Installation** 的伺服器安裝連結將 Bot 邀請到目標 Discord 伺服器。自動加入成員需要 Bot 在該伺服器具備 **建立邀請**（Create Invite）權限。回到精靈填入 **Discord server ID** 和 **Bot token**，有條款身分組時再填 **Terms role ID**。條款身分組須由社群端流程授予，Dash 會檢查成員是否已有該身分組。只使用 Discord 登入時，這三個欄位可留空。 [Discord 加入伺服器成員 API](https://docs.discord.com/developers/resources/guild#add-guild-member)

### 登入規則

精靈最後三題決定誰可以登入。答 `y` 或 `n` 會固定開啟或關閉，輸入 `-` 恢復自動判斷。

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

要自訂初始品牌、語言或新使用者預設資源，可在第一次初始化資料庫前執行 `npm --silent run environment:defaults`。初始化後的站點設定請在 Dash 後台調整。

### SQLite

要讓整個 Dash 站點集中在 `/var/www/scresdash`，請選用 Node.js 內建的 SQLite。

```bash
npm --silent run environment:database
```

選擇 `sqlite` 並保留預設路徑 `data/dash.sqlite`。以本指南的安裝路徑執行時，資料庫會存到 `/var/www/scresdash/data/dash.sqlite`。面板設定精靈產生的備份會放在 `data/backups/`。全新站點在 **Save settings?** 和 **Initialize the database now?** 都輸入 `y`。

### MySQL

若選用 MySQL，資料庫檔案由 MySQL 服務管理。Dash 需要 MySQL 8.0.19 以上，連線套件已由 `npm ci --omit=dev` 安裝。可使用既有 MySQL，或在同一台 Ubuntu 主機安裝。若從前面的 `dash` shell 繼續操作，先執行 `exit` 回到有 `sudo` 權限的帳號。

```bash
sudo apt install -y mysql-server
sudo systemctl enable --now mysql
sudo env MYSQL_HISTFILE=/dev/null mysql
```

在 MySQL 主控台建立 Dash 專用資料庫與帳號。MySQL 會顯示產生的密碼，請存到安全位置，稍後填入精靈。

```sql
CREATE DATABASE dash CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'dash'@'127.0.0.1' IDENTIFIED BY RANDOM PASSWORD;
GRANT ALL PRIVILEGES ON dash.* TO 'dash'@'127.0.0.1';
EXIT;
```

這組權限只套用到 Dash 的資料庫，包含初始化與後續 schema 更新所需權限。遠端 MySQL 請由資料庫管理員建立資料庫，並將帳號來源限制為 Dash 主機。 [MySQL CREATE USER 文件](https://dev.mysql.com/doc/refman/8.0/en/create-user.html)

```bash
sudo -u dash -H bash
cd /var/www/scresdash
umask 077
npm --silent run environment:database
```

選擇 `mysql`，本機範例填入主機 `127.0.0.1`、埠 `3306`、資料庫 `dash`、使用者 `dash` 及產生的密碼，TLS 選 `n`，連線數（**Connections**）按 Enter 保留預設的 10。主機是 `127.0.0.1`、`::1` 或 `localhost` 時，連線不離開這台主機，Dash 會在需要時向 MySQL 取得驗證用的公鑰，不必另外準備憑證。全新資料庫在儲存及初始化提示都輸入 `y`。

Dash 最多同時開 10 條 MySQL 連線，讀取可以同時進行，寫入交易仍然依序執行。MySQL 的 `max_connections` 較小，或多個服務共用同一台 MySQL 時，可在精靈調低連線數，也就是 `.env` 的 `MYSQL_POOL_SIZE`（1 到 100）。

跨主機連線必須使用 TLS，輸入與伺服器憑證相符的主機名稱。使用私有 CA 時，填入服務帳號可讀取的 CA 憑證 PEM 檔路徑。連遠端 MySQL 時若出現 `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`，表示連線沒有使用 TLS，請執行 `npm --silent run environment:database` 啟用 TLS 後重試。

### 沿用既有資料庫

已還原或匯入的資料庫，在初始化提示輸入 `n`，精靈會儲存連線設定。Dash 啟動時會檢查 schema 和面板綁定。要在兩種引擎間切換，先完成資料轉換與匯入，保留既有 `SESSION_SECRET`，再將精靈指向匯入後的資料庫。版本明確要求遷移時，先停服務和備份，再依版本說明執行 `npm run db:init`。 [版本安裝與更新](../RELEASE.md)

若既有站點的 SQLite 位於安裝目錄外，先停止 Dash 並備份，再將資料庫及當時存在的 `-wal`、`-shm` 檔移到 `/var/www/scresdash/data/`。確認 `dash` 帳號可寫入目錄及資料庫，再用精靈更新路徑並選擇跳過初始化。若服務另有 `DATABASE_PATH` 環境變數，請同步更新。在同一次停機期間，若 `dash` 帳號原有的家目錄也在站點外，可執行 `sudo usermod --home /var/www/scresdash/data dash`，讓後續 npm 快取寫入站點。

## 連接 Pterodactyl 或 Pelican

在託管面板的管理後台建立 **Application API Key**。授予 Dash 所用功能需要的權限，包括讀取節點、Allocation 和 Egg，以及讀寫使用者與伺服器。Pterodactyl 另需讀取 Nests 與 Locations。請直接在精靈輸入金鑰。

```bash
npm --silent run environment:panel
```

1. 填入面板根網址，例如 `https://panel.example.com`，再輸入 Application API Key。
2. 精靈會偵測面板類型。若是 Pterodactyl，從清單選擇建立伺服器時要使用的 Location。
3. 選擇新伺服器安裝完成後是否自動啟動，查看預檢結果。確認 Dash 程序已停止，再輸入 `y` 套用。

既有站若要切換託管面板，先完成面板端遷移，再依 [面板設定與遷移指南](../PANEL-MIGRATION.md) 重綁資料。

## 選用設定

執行 `npm --silent run environment:setup` 可從選單調整各分類，或直接執行對應指令。

| 指令 | 用途 |
| --- | --- |
| `npm --silent run environment:links` | 官網、文件、社群邀請及使用條款等連結 |
| `npm --silent run environment:api` | Dash API 開關、限流、代幣調整上限與 CORS |
| `npm --silent run environment:defaults` | 初始品牌、語言與資源 |
| `npm --silent run environment:update` | 一鍵更新的模式、私人儲存庫 token 與發布簽章，見 [一鍵更新](../UPDATES.md) |

完成後執行 `exit` 返回管理帳號，再設定 [系統服務與自動啟動](service.md)。

## 首次登入與驗收

完成 [系統服務](service.md) 與 [網頁伺服器配置](webserver.md) 後，按順序驗收。

1. 用瀏覽器開啟公開的 HTTPS 網址並完成 Discord 登入。若登入規則要求社群或條款身分組，使用符合資格的帳號。
2. 在主機開啟管理員選單，選 **Add admin**，輸入該使用者的 Discord ID。

   ```bash
   sudo -u dash -H bash -c 'cd /var/www/scresdash && npm --silent run admin'
   ```

3. 重新載入 Dash，開啟後台的 **面板設定** 並執行 **連接測試**。同步節點和 Egg，啟用要對使用者開放的項目，再核對節點、Egg 最低資源與未使用的 Allocation。
4. 檢查初始化帶入的預設項目，包含 `WELCOME` 兌換碼。依站點政策保留或停用，並在後台核對新使用者配額與資源價格。
5. 用具有足夠配額的測試帳號建立一台伺服器。到託管面板核對擁有者、節點與 Egg，確認安裝成功，並依設定檢查能否啟動。
6. 從主機外確認 HTTPS 可用，而且無法直接連入 Dash 的 TCP 3000。若啟用了 HTTP 轉向，也要確認會轉向 HTTPS。其他檢查見 [上線安全檢查](security.md)。

## 使用自己的圖片

網站圖示、標誌與背景可以換成自己的圖片。圖片放在 Dash 目錄的 `data/images/`，與程式內建的圖片分開，更新時會保留。安裝步驟會建立這個資料夾，缺少時 Dash 啟動也會補上。

1. 將圖片複製到資料夾，並讓執行服務的帳號可以讀取。支援 SVG、PNG、JPG、WebP、AVIF、GIF 與 ICO。

   ```bash
   sudo install -o dash -g dash -m 640 logo.svg /var/www/scresdash/data/images/logo.svg
   ```

2. 在後台 **系統設定 → 站點外觀與資源設定 → 外觀設定** 的圖片欄位填入 `/images/logo.svg`，確認左側預覽正常後儲存。
3. 標誌若要跟著淺色與深色切換，準備同名的兩張圖片，檔名結尾分別是 `-light` 與 `-dark`，例如 `logo-light.svg` 和 `logo-dark.svg`。**登入頁標誌** 與 **頁首品牌圖** 填入 `/images/logo-light.svg`，深色模式會自動換成 `logo-dark.svg`。沒有深色版本時，兩種模式都顯示填入的圖片。

資料夾裡的圖片不需登入就能開啟，請勿放入不想公開的檔案。備份站點時請一併備份 `data/images/`，更新前的自動備份只包含 `.env`、資料庫與程式檔案。
