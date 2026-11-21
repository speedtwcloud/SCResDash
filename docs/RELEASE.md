# 版本安裝與更新

Dash 是 Node.js 服務，`public/` 是隨程式提供的靜態前端。執行不需額外 runtime 套件或編譯步驟；OpenWiki 是選用的開發相依套件。取得版本封包、設定 `.env`、初始化 SQLite 後即可執行。Release 的 `dash-vX.Y.Z.tar.gz` 是從同名 Git 標籤打包的程式碼，不含站點自己的 `.env` 和資料庫。

此儲存庫目前為**私人儲存庫**。下載者必須擁有儲存庫讀取權限，並使用可讀取此儲存庫的 GitHub token；細粒度 personal access token 至少需要 `Contents: Read`。不要把 token 放進網址、文件、Shell 歷史或交給其他使用者。沒有權限的 `curl` 下載會失敗。

## 目前版本 `v0.2.0`

發布內容、封包下載與 SHA-256 見 [v0.2.0 發布頁](https://github.com/speedtwcloud/dash/releases/tag/v0.2.0)，詳細變更見 [v0.2.0 說明](releases/v0.2.0.md)。此版加入 Pelican 外部管理帳號、共用面板設定，以及互動設定／遷移精靈。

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

以下 `v0.1.0` 章節保留首版下載資訊，安裝或升級本版請以上述流程及本版發布頁為準。

## 首次安裝 `v0.1.0`

1. 安裝 Node.js 24 或更新版本，確認 `node --version` 顯示 24 以上。使用標籤下載時另需 Git。執行命令時，工作目錄必須是專案根目錄；程式會從目前目錄讀取 `.env`、`public/` 及相對的資料庫路徑。
2. 在 Linux Bash 用有權限的 GitHub token 下載首版封包並核對 SHA-256：

   ```bash
   read -rsp 'GitHub token: ' GITHUB_TOKEN; echo
   curl -fL -H "Authorization: Bearer $GITHUB_TOKEN" -H 'Accept: application/octet-stream' \
     -o dash-v0.1.0.tar.gz \
     'https://api.github.com/repos/speedtwcloud/dash/releases/assets/653512343'
   unset GITHUB_TOKEN
   printf '%s  %s\n' '7c9f6896dfd4306a264865b8095a3b483a14a25641d5f0e2c23c5a52b65f67c1' 'dash-v0.1.0.tar.gz' | sha256sum -c -
   tar -xzf dash-v0.1.0.tar.gz
   cd dash-v0.1.0
   ```

   `sha256sum` 必須回報 `dash-v0.1.0.tar.gz: OK` 才繼續。Windows 可用 `curl.exe` 下載同一 `.tar.gz`，以 `Get-FileHash -Algorithm SHA256 dash-v0.1.0.tar.gz` 對照上述雜湊，再用 `tar -xzf dash-v0.1.0.tar.gz` 解壓。封包有單一 `dash-v0.1.0/` 目錄。也可用 Git 取得相同標籤：

   ```sh
   git clone --branch v0.1.0 --depth 1 https://github.com/speedtwcloud/dash.git
   cd dash
   ```

   Git 操作私人儲存庫也需要讀取權限。封包與 SHA-256 值見 [v0.1.0 發布頁](https://github.com/speedtwcloud/dash/releases/tag/v0.1.0)。GitHub 自動提供的 Source code ZIP／tarball 是平台產生的檔案，不是另外上傳的安裝封包。Windows PowerShell 若無法執行 `npm`，以下命令可改用 `npm.cmd`。
3. 建立設定檔；`setup:env` 遇到既有 `.env` 會保留原檔：

   ```sh
   npm run setup:env
   ```

4. 編輯 `.env`。正式服務至少設定 `NODE_ENV=production`、`ALLOW_DEV_LOGIN=false`、公開的 HTTPS `APP_URL`、固定的長隨機 `SESSION_SECRET`、Discord OAuth 資料，以及所選 Pterodactyl 或 Pelican 面板的 Application API URL 與 key。Discord Developer Portal 的 Redirect URI 必須與 `DISCORD_REDIRECT_URI` 完全相同。建議把 `DATABASE_PATH` 設為程式碼目錄外的持久化絕對路徑；若使用預設 `data/dash.sqlite`，更新時必須保留 `data/`。完整欄位見 [`.env.example`](../.env.example) 與 [README](../README.md#環境設定--environment-settings)。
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

2. 停止 Dash 服務。備份 `.env` 和 `DATABASE_PATH` 指向的 SQLite 資料庫；若同目錄有 `-wal` 或 `-shm` 檔，也一併備份。請在服務已停止後複製，並把備份放在 checkout 之外。面板本身的資料與設定另按面板的方式備份。**切勿把 `.env` 或資料庫加入 Git 或公開的 Release 資產。**
3. 切換到已發布的新標籤。若 `git status` 顯示已追蹤檔案有修改而無法切換，先確認修改用途，勿強制覆蓋：

   ```sh
   git switch --detach vX.Y.Z
   npm run check
   npm test
   npm run db:init
   ```

4. 對照新版 `.env.example` 補上**新增**的設定，保留現有密鑰與 `DATABASE_PATH`，勿執行 `npm run setup:env -- --force`。重新啟動服務並核對啟動訊息、Discord 登入、面板連線與主要功能。更新程式碼不會自動更新執行中的程序。

若用 Release 封包部署，先閱讀新版說明，使用該版的資產 ID 與上述 token／`curl` 流程下載新版 `.tar.gz`，依該版說明中的 SHA-256 驗證後解壓到**新的**目錄；停止舊版並完成上述備份後，把現有 `.env` 放入新版目錄，使用同一份持久化資料庫路徑，再執行檢查、`db:init` 與啟動。不要解壓覆蓋正在使用的程式碼或資料庫。資產 ID 與雜湊會隨版本更換，請以該版 Release 說明為準。

### 更新失敗時

停止服務，切回記錄的舊標籤或重新部署舊版原始碼，並從同一次更新前的備份還原 `.env` 與 SQLite 資料庫（包括當時存在的 `-wal`／`-shm` 檔），然後啟動舊版。資料庫 migration 不保證向下相容；只切回舊程式碼而不還原資料庫，不能視為完整回復。若新版已接收新使用者資料，還原舊備份會捨棄那段期間的變更，應先另存故障狀態供排查。

## 發布者流程

版本以 `package.json` 的版本號及 `v` 開頭的 Git 標籤對應。發布前確認 Git 狀態、`npm run check`、`npm test` 與 `git diff --check`，檢查版本內容不含 `.env`、資料庫或私密金鑰。將文件與版本變更提交、推送到 `main`，再為同一 commit 建立並推送版本標籤。建立 `dist/` 後，從標籤使用 `git archive --format=tar.gz --prefix=dash-vX.Y.Z/ -o dist/dash-vX.Y.Z.tar.gz vX.Y.Z` 建立封包，計算 SHA-256 並測試解壓後的內容。最後建立同標籤的 GitHub Release、上傳 `.tar.gz`，驗證有權限的 `curl` 可下載，並在該版說明標明資產 ID 與 SHA-256。後續變更先更新版本號及其發布說明，讓使用者能辨識升級目標。
