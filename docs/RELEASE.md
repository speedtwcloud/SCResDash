# 版本安裝與更新

Dash 是 Node.js 服務，`public/` 是隨程式提供的靜態前端。專案沒有相依套件或編譯指令；取得版本原始碼、設定 `.env`、初始化 SQLite 後即可執行。GitHub Release 的 Source code 壓縮檔與同名 Git 標籤包含相同的版本程式碼，不含站點自己的 `.env` 和資料庫。

## 首次安裝 `v0.1.0`

1. 安裝 Node.js 24 或更新版本及 Git，確認 `node --version` 顯示 24 以上。執行命令時，工作目錄必須是專案根目錄；程式會從目前目錄讀取 `.env`、`public/` 及相對的資料庫路徑。
2. 取得首版原始碼：

   ```sh
   git clone --branch v0.1.0 --depth 1 https://github.com/speedtwcloud/dash.git
   cd dash
   ```

   也可以從 [v0.1.0 發布頁](https://github.com/speedtwcloud/dash/releases/tag/v0.1.0)下載 Source code 壓縮檔並解壓縮。Windows PowerShell 若無法執行 `npm`，以下命令可改用 `npm.cmd`。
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

以下流程適用於由此儲存庫安裝、且保留 Git checkout 的站點。以發布頁中的**實際新標籤**取代範例 `vX.Y.Z`，並先閱讀該版說明中的設定與資料庫變更。不要把 `package.json` 的版本數字當成下載指令，也不要在正式站點直接追蹤未發布的 `main`。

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

若用 Source code 壓縮檔部署，先把新版解壓縮到**新的**目錄；停止舊版並完成上述備份後，把現有 `.env` 放入新版目錄，使用同一份持久化資料庫路徑，再執行檢查、`db:init` 與啟動。不要解壓覆蓋正在使用的程式碼或資料庫。

### 更新失敗時

停止服務，切回記錄的舊標籤或重新部署舊版原始碼，並從同一次更新前的備份還原 `.env` 與 SQLite 資料庫（包括當時存在的 `-wal`／`-shm` 檔），然後啟動舊版。資料庫 migration 不保證向下相容；只切回舊程式碼而不還原資料庫，不能視為完整回復。若新版已接收新使用者資料，還原舊備份會捨棄那段期間的變更，應先另存故障狀態供排查。

## 發布者流程

版本以 `package.json` 的版本號及 `v` 開頭的 Git 標籤對應。發布前確認 Git 狀態、`npm run check`、`npm test` 與 `git diff --check`，檢查公開檔案不含 `.env`、資料庫或私密金鑰。將文件與版本變更提交、推送到 `main`，再為同一 commit 建立並推送版本標籤，最後建立同標籤的 GitHub Release 並驗證發布頁與來源壓縮檔。後續變更先更新版本號及其發布說明，讓使用者能辨識升級目標。
