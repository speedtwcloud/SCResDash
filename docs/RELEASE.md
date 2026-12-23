# 版本安裝與更新

Dash 是 Node.js 服務，`public/` 是隨程式提供的靜態前端。Release 的 `dash.tar.gz` 由該版 Git 標籤打包，根目錄直接包含 `package.json` 和程式檔案，不含站點自己的 `.env` 和資料庫。安裝與維護文件可在 GitHub 儲存庫查閱。

此儲存庫目前為**私人儲存庫**。下載者必須擁有儲存庫讀取權限，並使用可讀取此儲存庫的 GitHub token；細粒度 personal access token 至少需要 `Contents: Read`。不要把 token 放進網址、文件、Shell 歷史或交給其他使用者。沒有權限的 `curl` 下載會失敗。

新站可從 [開始與安裝](setup/getting-started.md) 依序完成依賴、Dash 設定、systemd 與 [網頁伺服器配置](setup/webserver.md)。以下各版本章節依各自 Git 標籤內的指令撰寫。

v0.7.0 的更新器無法辨識新格式，即使重新安裝同版也一樣。v0.7.0 及更早版本請手動更新到支援新格式的版本一次，之後即可在後台更新。操作方式見[後續版本更新](#後續版本更新)與[一鍵更新](UPDATES.md)。

## 目前版本 `v0.8.0`

本版把 Pelican 與 Pterodactyl 的面板帳號名稱改為 Discord 使用者名稱，撞名時加上 Discord ID 末 4 碼，Pterodactyl 的 last_name 改存 Discord ID。已連結的使用者下次登入時面板帳號會改名，密碼不變，建議更新前先通知使用者。本版新增 `users.discord_username` 欄位。本版也修正 v0.7.0 連本機 MySQL 8 時因 `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` 無法啟動的問題，以及 Bot 不在 Discord 社群時登入誤報「無法自動加入 Discord」的問題。MySQL 重開後 Dash 會自動重新連線，登出改用 POST。MySQL 和 Dash 在同一台主機時，請把 `dash.service` 的 `Requires=mysql.service` 改成 `Wants=mysql.service`。從 v0.7.0 或更早版本升級時，請先[手動更新](#後續版本更新)至 v0.8.0，之後即可使用[一鍵更新](UPDATES.md)。使用 MySQL 或停用自動初始化的 SQLite 站點須在啟動前執行 `npm run db:init`，否則 Dash 會拒絕啟動。本版沒有新增依賴。詳情見 [v0.8.0 說明](releases/v0.8.0.md) 與 [v0.8.0 發布頁](https://github.com/speedtwcloud/SCResDash/releases/tag/v0.8.0)。

## 歷史版本 `v0.7.0`

本版是第一個內建一鍵更新的版本。本版也加入會員操作速率限制、後台用戶與兌換碼的伺服器端搜尋與分頁、靜態檔壓縮與長效快取，並把前端拆成原生 ES 模組。瀏覽器 API 的錯誤改回傳代碼，腳本主題須透過 `ui` 取用 Dash 函式。本版更新了執行依賴，套用封包後請執行 `npm ci --omit=dev`，無需資料庫遷移。詳情見 [v0.7.0 說明](releases/v0.7.0.md) 與 [v0.7.0 發布頁](https://github.com/speedtwcloud/SCResDash/releases/tag/v0.7.0)。

## 歷史版本 `v0.6.0`

本版改版外掛頁並統一後台資料列的操作按鈕，兌換碼可以編輯，套件作者可用 `npm run plugin:check` 檢查套件。本版沒有新增依賴，也無需資料庫遷移。詳情見 [v0.6.0 說明](releases/v0.6.0.md) 與 [v0.6.0 發布頁](https://github.com/speedtwcloud/SCResDash/releases/tag/v0.6.0)。

## 歷史版本 `v0.5.0`

本版加入外掛與主題管理，SpeedCloud 成為內建預設主題，並改版管理員控制台與載入、空白及失敗畫面。本版新增執行依賴，套用封包後請執行 `npm ci --omit=dev`，無需資料庫遷移。詳情見 [v0.5.0 說明](releases/v0.5.0.md) 與 [v0.5.0 發布頁](https://github.com/speedtwcloud/SCResDash/releases/tag/v0.5.0)。

## 歷史版本 `v0.4.5`

本版將操作文件集中於 GitHub，部署封包保留執行檔案與 README。安裝指南的 `curl` 指令會自動下載最新版並驗證 SHA-256。詳情見 [v0.4.5 說明](releases/v0.4.5.md) 與 [v0.4.5 發布頁](https://github.com/speedtwcloud/SCResDash/releases/tag/v0.4.5)。

## 歷史版本 `v0.4.4`

本版更新正式部署封包與建置文件。新封包排除 Git 維護設定、AI 指令與 OpenWiki。SQLite 部署範例將設定與資料集中於 `/var/www/dash`。詳情見 [v0.4.4 說明](releases/v0.4.4.md) 與 [v0.4.4 發布頁](https://github.com/speedtwcloud/SCResDash/releases/tag/v0.4.4)。

## 歷史版本 `v0.4.3`

正式部署請使用 [v0.4.4 封包](https://github.com/speedtwcloud/SCResDash/releases/tag/v0.4.4)。

本版補齊正式部署指南，涵蓋 `/var/www/dash` 安裝、systemd 開機自啟，以及 Nginx、Apache、Caddy 和 Cloudflare Tunnel。詳情見 [v0.4.3 說明](releases/v0.4.3.md)，封包與 SHA-256 見 [v0.4.3 發布頁](https://github.com/speedtwcloud/SCResDash/releases/tag/v0.4.3)。

## 歷史版本 `v0.4.2`

本版修正 root 管理員在 Discord 登入和面板遷移時遇到的 403，並在登入後提示可手動調整的帳號欄位。詳情見 [v0.4.2 說明](releases/v0.4.2.md)，封包與 SHA-256 見 [v0.4.2 發布頁](https://github.com/speedtwcloud/SCResDash/releases/tag/v0.4.2)。

## 歷史版本 `v0.4.1`

本版精簡 Admin CLI 的選單和輸入提示。執行 `npm --silent run admin` 可直接開啟選單。詳情見 [v0.4.1 說明](releases/v0.4.1.md)，封包和 SHA-256 見 [v0.4.1 發布頁](https://github.com/speedtwcloud/SCResDash/releases/tag/v0.4.1)。

## 歷史版本 `v0.4.0`

本版加入互動式管理員選單 `npm run admin`，與可直接執行的 `npm run admin:list`。從 v0.3.0 升級可沿用既有資料表。詳情見 [v0.4.0 說明](releases/v0.4.0.md)，封包和 SHA-256 見 [v0.4.0 發布頁](https://github.com/speedtwcloud/SCResDash/releases/tag/v0.4.0)。

## 歷史版本 `v0.3.0`

本版加入 SQLite／MySQL 選擇與分類設定精靈。新站請依 [建置指南](SETUP.md) 設定與啟動。既有站請先備份，再依 [v0.3.0 升級與指令對照](releases/v0.3.0.md) 操作。封包、SHA-256 與驗證下載指令見 [v0.3.0 發布頁](https://github.com/speedtwcloud/SCResDash/releases/tag/v0.3.0)。

## 歷史版本 `v0.2.0`

發布內容、封包下載與 SHA-256 見 [v0.2.0 發布頁](https://github.com/speedtwcloud/SCResDash/releases/tag/v0.2.0)，詳細變更見 [v0.2.0 說明](releases/v0.2.0.md)。此版加入 Pelican 外部管理帳號、共用面板設定，以及互動設定／遷移精靈。

新站從 `v0.2.0` 標籤或本版 `.tar.gz` 取得程式後：

```sh
npm run setup:env
# 設定 Discord、APP_URL、SESSION_SECRET 與 DATABASE_PATH
npm run db:init
npm run panel:setup
npm start
```

精靈詢問面板網址與隱藏金鑰，自動偵測 provider；Pterodactyl 才需要 Location。提示括號顯示目前值，留空沿用，最後確認後備份並儲存。兩種面板使用共用 PANEL_* 設定，舊前綴保留讀取相容，成功套用後移除。需要 Wiki 工具時才另執行 `npm ci`。

既有站升級前停止所有 Dash 程序並備份 `.env`、SQLite 及當時的 WAL／SHM。先取得本版程式，若切換面板須先完成面板本身的遷移，再執行 `npm run panel:setup` 輸入目標，核對帳號與 server UUID／owner；成功後再執行 `npm run db:init` 並啟動。更換面板後重新同步及檢查節點／Egg，原密碼、代幣與配額保留。完整檢查、部分失敗重試與還原方式見 [面板設定與遷移指南](PANEL-MIGRATION.md)。不要用直接改 provider 或刪除資料庫繞過 binding 檢查。

以下 `v0.1.0` 章節保留首版下載資訊。

## 首次安裝 `v0.1.0`

1. 安裝 Node.js 24 或更新版本，確認 `node --version` 顯示 24 以上。使用標籤下載時另需 Git。執行命令時，工作目錄必須是專案根目錄；程式會從目前目錄讀取 `.env`、`public/` 及相對的資料庫路徑。
2. 登入 GitHub，從 [v0.1.0 發布頁](https://github.com/speedtwcloud/SCResDash/releases/tag/v0.1.0) 下載 `dash.tar.gz`，在 Linux Bash 核對 SHA-256 並解壓：

   ```bash
   printf '%s  %s\n' 'f1e5d4499ace72a970c82ab315231d3b8c0a20bb6d92847d0b68f03b0b57bffd' 'dash.tar.gz' | sha256sum -c - &&
     mkdir scresdash && tar -xzf dash.tar.gz -C scresdash && cd scresdash
   ```

   `sha256sum` 必須回報 `dash.tar.gz: OK` 才繼續。Windows 可用 `curl.exe` 下載同一 `.tar.gz`，以 `Get-FileHash -Algorithm SHA256 dash.tar.gz` 對照上述雜湊，建立空目錄 `scresdash` 後執行 `tar -xzf dash.tar.gz -C scresdash`。也可用 Git 取得相同標籤：

   ```sh
   git clone --branch v0.1.0 --depth 1 https://github.com/speedtwcloud/SCResDash.git dash
   cd dash
   ```

   Git 操作私人儲存庫也需要讀取權限。封包與 SHA-256 值見 [v0.1.0 發布頁](https://github.com/speedtwcloud/SCResDash/releases/tag/v0.1.0)。GitHub 自動提供的 Source code ZIP／tarball 是平台產生的檔案，不是另外上傳的安裝封包。Windows PowerShell 若無法執行 `npm`，以下命令可改用 `npm.cmd`。
3. 建立設定檔；`setup:env` 遇到既有 `.env` 會保留原檔：

   ```sh
   npm run setup:env
   ```

4. 編輯 `.env`。正式服務至少設定 `NODE_ENV=production`、`ALLOW_DEV_LOGIN=false`、公開的 HTTPS `APP_URL`、固定的長隨機 `SESSION_SECRET`、Discord OAuth 資料，以及所選面板的 Application API URL 與 key。Discord Developer Portal 的 Redirect URI 必須與 `DISCORD_REDIRECT_URI` 完全相同。使用預設 `data/dash.sqlite` 時，更新程式前請備份並保留 `data/`。完整欄位見解壓後的 `.env.example`。
5. 檢查版本並初始化資料庫：

   ```sh
   npm run check
   npm test
   npm run db:init
   npm start
   ```

   `db:init` 會建立或更新 SQLite schema、預設設定與資料，並執行資料清理；只對預定使用的 `DATABASE_PATH` 執行。`npm start` 會保持服務運作；正式環境請用自己的服務管理器維持程序並在反向代理提供 HTTPS。確認啟動訊息中的 `NODE_ENV=production`、站點網址與面板連線狀態，再以瀏覽器測試登入、管理員面板連線測試及節點／Egg 同步。若出現 `Panel mock mode`，請先補齊面板 URL 與 key。

## 後續版本更新

以下流程適用於由此儲存庫安裝、且保留 Git checkout 的站點。以發布頁中的**實際新標籤**取代範例 `vX.Y.Z`，並先閱讀該版說明中的設定與資料庫變更。不要在正式站點直接追蹤未發布的 `main`。

1. 記錄目前標籤或 commit，並確認工作目錄沒有要保留的已追蹤修改：

   ```sh
   git status --short
   git describe --tags --always
   git fetch origin --tags
   ```

2. 停止 Dash 服務並將 `.env` 與資料庫備份至安裝目錄下的 `data/backups/`，並限制備份的存取權限。SQLite 備份 `DATABASE_PATH` 指向的檔案與當時存在的 `-wal`／`-shm`。MySQL 備份 Dash 使用的 schema 與資料。面板本身的資料與設定另按面板的方式備份。**切勿把 `.env`、資料庫或備份加入 Git 或 Release 資產。**
3. 切換到已發布的新標籤。若 `git status` 顯示已追蹤檔案有修改而無法切換，先確認修改用途，勿強制覆蓋：

   ```sh
   git switch --detach vX.Y.Z
   npm ci --omit=dev
   npm run check
   npm test
   ```

4. 依新版建置文件補上新增設定，保留現有密鑰與資料庫連線。只有該版本需要 schema 更新時才執行 `npm run db:init`。重新啟動服務後，核對啟動訊息、Discord 登入、面板連線與主要功能。

### 使用 Release 封包的站點

1. 依新版發布說明下載 `dash.tar.gz` 並核對 SHA-256。執行 `stage=$(mktemp -d) && tar -xzf dash.tar.gz -C "$stage"`，確認成功後以 `$stage` 作為新目錄。
2. 停止 Dash 並依上方方式備份，再將原安裝目錄的 `.env` 和 `data/` 搬到新目錄。使用自訂資料庫路徑時，確認新版仍可存取同一份資料庫。
3. 將舊的程式目錄改名保留，再讓新版接手原本的安裝路徑（新站預設為 `/var/www/scresdash`，既有站點無須搬移）。確認新版目錄由 `dash` 帳號持有，且可以讀取設定和寫入 `data/`。
4. 依新版說明安裝依賴、執行檢查和必要的 schema 更新，再啟動 Dash 並完成登入及面板連線驗證。若自行更換安裝路徑，請同步調整 [systemd 服務](setup/service.md) 的 `WorkingDirectory` 和 `ExecStart`。

### 更新失敗時

停止服務，切回記錄的舊標籤或重新部署舊版原始碼。從同一次更新前的備份還原 `.env` 與對應資料庫，再啟動舊版。若新版已接收新使用者資料，請先另存故障狀態供排查，舊備份只包含備份當時的資料。

## 發布者流程

1. 在最新的 `main` 上執行 `npm run wiki:status -- --strict`。落後、中斷或無法判斷時，先依 [OpenWiki 指南](OPENWIKI.md#keeping-the-wiki-current) 更新並推送 wiki，再重跑到通過。這一步在改版號之前做，版本提交本身不需要寫進 wiki。
2. 更新 `package.json`、`package-lock.json`、版本說明與 README 內的 OpenWiki 版本連結。保留 `package.json` 的 `scresdash.updateProtocol`，一鍵更新靠它確認新版本支援同一套更新流程。執行 `npm run check`、`npm test` 和 `git diff --check`。
3. 提交版本更新並建立同版本的 Git 標籤。建立 `dist/vX.Y.Z/` 後，從標籤執行 `git archive --format=tar.gz -o dist/vX.Y.Z/dash.tar.gz vX.Y.Z`。Git 會依該標籤的 `.gitattributes` 排除 `docs/`、維護設定、AI 指令與 OpenWiki。
4. 檢查封包包含 `.env.example`、執行檔案及附有 GitHub 文件連結的 README，並排除 `.env`、資料庫、私密金鑰與開發專用檔案。計算 SHA-256，解壓驗證 `npm ci --omit=dev` 和測試。
5. 確認該版提交在 GitHub Actions 的「全新 MySQL 8 安裝」通過，再於有 Docker 的 Linux 主機對實際封包執行一次。簽署前必須通過。

   ```sh
   npm run release:check-install -- --archive dist/vX.Y.Z/dash.tar.gz
   ```

   檢查會啟動全新的 `mysql:8.4` 容器，照[安裝文件](setup/configuration.md#mysql)建立帳號、初始化並啟動 Dash，再重開 MySQL 確認自動恢復，結束後刪除容器與暫存檔。MySQL 會記住登入過的帳號，沿用舊帳號測不出第一次連線的問題，v0.7.0 就是這樣漏掉的，所以不能用現有的測試站代替。
6. 在自己的電腦用發布金鑰簽署封包，再用目前 checkout 信任的公鑰檢查簽章。版本取自封包根目錄的 `package.json`，須與 `--version` 一致。指令會在封包旁產生 `dash.tar.gz.sig`。若標籤的前一個提交還有沒寫進 wiki 的變更，簽署時會顯示警告但不阻擋，因為這時標籤可能已經建立，而封包本來就不含 wiki；依第 1 步補上 wiki 即可，不必重做版本。

   ```sh
   npm run release:sign -- dist/vX.Y.Z/dash.tar.gz --version X.Y.Z --key ~/.scresdash/scresdash-release.key
   npm run release:verify -- dist/vX.Y.Z/dash.tar.gz --version X.Y.Z
   ```

7. 推送版本提交與標籤，建立同標籤的 GitHub Release。發布標題與 `docs/releases/vX.Y.Z.md` 的大標題都寫 `SCResDash vX.Y.Z`，不加副標題；標籤維持 `vX.Y.Z`。發布說明可用「這版有什麼變化？」一類的標題開頭，依主題整理改動，再列安裝、升級與下載資訊。一鍵更新會在後台顯示這段說明。上傳 `dash.tar.gz` 與 `dash.tar.gz.sig` 兩個檔案，不要改名。用有權限的 token 下載驗證 SHA-256，並在發布頁記錄資產 ID、SHA-256 和下載方式。
8. 在一個測試站從上一版按 **系統設定 → 系統更新** 更新，確認進度跑完、版本號正確，再公告新版本。

只建立正式 Release。草稿、預先發布和不符合 `vX.Y.Z` 的標籤不會出現在一鍵更新。

### 發布金鑰

每位發布者在自己的電腦產生一把 Ed25519 金鑰。私鑰只留在本機，公鑰才放進儲存庫。

```sh
npm run release:keygen
```

指令預設把私鑰寫到 `~/.scresdash/scresdash-release.key`，拒絕寫進儲存庫資料夾，並建議設定密碼。請另外離線備份私鑰（例如密碼管理器）。完成後只把畫面上的公鑰交給維護者，加入 `src/services/update/trust.json` 的 `publicKeys`：

```json
{ "publisher": "<GitHub 名稱>", "key": "<公鑰>" }
```

**私鑰不可提交到 Git、上傳到 Release、貼到聊天或議題，也不要存成 GitHub Actions secret。** 多位發布者各自使用自己的金鑰，不要共用同一把私鑰。

### 加入、撤銷與遺失金鑰

- **站點信任哪些公鑰**：站點使用目前已安裝版本內的 `trust.json`。新的公鑰要等「包含它的版本」由已受信任的金鑰簽署並發布、站點裝好之後才生效。因此第一次加入公鑰的版本，必須由既有的發布者簽署。
- **加入發布者**：新成員執行 `npm run release:keygen`，以 PR 把自己的公鑰加入 `trust.json`，由既有發布者審查合併並簽署下一個版本。
- **沒有金鑰的成員**：可以準備版本、建立 Release 並上傳 `.tar.gz`。由有金鑰的發布者下載該檔案，確認 SHA-256 與 Release 頁一致後，執行 `npm run release:sign` 並上傳 `.sig`。
- **撤銷金鑰**：發布一個從 `trust.json` 移除該項的版本，站點裝好後就不再信任舊金鑰。只有一把金鑰時，在同一個版本加入新的公鑰，最後一次用舊金鑰簽署。
- **私鑰外洩**：立即依上一項撤銷並發布新版本，同時檢查誰能寫入儲存庫的 Release。攻擊者需要同時取得私鑰和 Release 上傳權限，才能讓站點接受更新。
- **唯一的私鑰遺失**：站點無法自動改信任新的金鑰。新版本需請站長手動更新一次，或在 `.env` 的 `DASH_UPDATE_PUBLIC_KEYS` 加入新公鑰。建議至少保留兩位發布者的金鑰，或確實離線備份。

- [ ] 儲存庫公開後，[開始與安裝](setup/getting-started.md)只保留 `curl` 下載方式。
