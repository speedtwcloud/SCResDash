# 版本安裝與更新

Dash 是 Node.js 服務，`public/` 是隨程式提供的靜態前端。Release 的 `dash.tar.gz` 由該版 Git 標籤打包，根目錄直接包含 `package.json` 和程式檔案，不含站點自己的 `.env` 和資料庫。安裝與維護文件可在 GitHub 儲存庫查閱。

此儲存庫目前為**私人儲存庫**。下載者必須擁有儲存庫讀取權限，並使用可讀取此儲存庫的 GitHub token；細粒度 personal access token 至少需要 `Contents: Read`。不要把 token 放進網址、文件、Shell 歷史或交給其他使用者。沒有權限的 `curl` 下載會失敗。

新站可從 [開始與安裝](setup/getting-started.md) 依序完成依賴、Dash 設定、systemd 與 [網頁伺服器配置](setup/webserver.md)。既有站點依下方步驟更新。

v0.7.0 的更新器無法辨識新格式，即使重新安裝同版也一樣。v0.7.0 及更早版本請手動更新到支援新格式的版本一次，之後即可在後台更新。操作方式見[後續版本更新](#後續版本更新)與[一鍵更新](UPDATES.md)。

## 各版說明

各版的變更、設定與資料庫注意事項見[各版說明](releases/)，封包與 SHA-256 見 [GitHub 發布頁](https://github.com/speedtwcloud/SCResDash/releases)。更新跨過多個版本時，請從目前版本的下一版開始依序讀到目標版本。

各版的安裝步驟以該版標籤內的文件為準，例如 [v0.1.0 的首次安裝](https://github.com/speedtwcloud/SCResDash/blob/v0.1.0/docs/RELEASE.md#首次安裝-v010)。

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

打包、簽署與發布新版本的步驟，以及發布金鑰的管理，見[發布流程](development/PUBLISHING.md)。
