# 版本安裝與更新

[文件目錄](README.md) · [一鍵更新](UPDATES.md) · [各版說明](releases/)

| 你的情況 | 怎麼做 |
| --- | --- |
| 還沒有站點 | 依 [建置指南](SETUP.md) 安裝 |
| v0.8.0 或更新的站點 | 優先使用後台的 [一鍵更新](UPDATES.md)，不能用時再依本頁手動更新 |
| v0.7.0 或更早的站點 | 依本頁手動更新一次。舊版的更新器無法辨識現在的封包，之後就能在後台更新 |

Dash 沒有編譯步驟，Release 的 `dash.tar.gz` 解壓後就是可執行的程式。封包不含站點自己的 `.env`、資料庫和圖片。儲存庫公開，下載不需要 GitHub 帳號或 token。目前的版本需要 Node.js 24 以上，更新前先用 `node --version` 確認。

## 各版說明

更新前先讀 [各版說明](releases/) 裡的設定與資料庫注意事項。跨過多個版本時，從目前版本的下一版開始依序讀到目標版本。封包與 SHA-256 見 [GitHub 發布頁](https://github.com/speedtwcloud/SCResDash/releases)。

各版的安裝步驟以該版標籤內的文件為準，例如 [v0.1.0 的首次安裝](https://github.com/speedtwcloud/SCResDash/blob/v0.1.0/docs/RELEASE.md#首次安裝-v010)。

## 後續版本更新

安裝目錄裡沒有 `.git` 時，使用 [Release 封包的步驟](#使用-release-封包的站點)。有 `.git` 時，使用 [Git checkout 的步驟](#保留-git-checkout-的站點)。

範例使用建置指南的安裝目錄 `/var/www/scresdash`、帳號 `dash` 和服務 `dash`。你的站點不同時，請改成實際的值，不用搬移站點。

### 使用 Release 封包的站點

更新時網站會停止幾分鐘。

1. 下載新版。這時網站仍在執行。

   ```bash
   cd /var/www/scresdash
   sudo -u dash curl -fLO https://github.com/speedtwcloud/SCResDash/releases/latest/download/dash.tar.gz
   ```

   舊版文件建立的資料夾只有 `dash` 帳號能進入，`cd` 會顯示 `Permission denied`。先執行這三行再重試，`.env` 和 `data/` 仍然只有 `dash` 能讀取：

   ```bash
   sudo chmod 600 /var/www/scresdash/.env
   sudo chmod 750 /var/www/scresdash/data
   sudo chmod 755 /var/www/scresdash
   ```

2. 停止 Dash，備份整個資料夾。將 `1.0.0` 改成目前的版本。

   ```bash
   sudo systemctl stop dash
   sudo cp -a /var/www/scresdash /var/www/scresdash-1.0.0
   ```

   資料庫不在這個資料夾裡時要另外備份：

   - **MySQL：** 執行 `sudo mysqldump --single-transaction dash > ~/dash.sql` 和 `chmod 600 ~/dash.sql`，將 `mysqldump` 後面的 `dash` 改成 `.env` 裡的 `MYSQL_DATABASE`。資料庫在其他主機時，加上 `-h <主機> -u <帳號> -p --no-tablespaces`，或使用供應商的備份功能。
   - **`DATABASE_PATH` 指向其他位置的 SQLite：** 複製該檔案，以及當時存在的 `-wal`、`-shm` 檔。

3. 解壓新版、安裝依賴並更新資料庫。`.env` 和 `data/` 會保留。

   ```bash
   sudo -u dash tar -xzf dash.tar.gz
   sudo -u dash npm ci --omit=dev
   sudo -u dash npm run db:init
   ```

   `db:init` 會補上新版需要的資料表與欄位，並清理過期的日誌、已刪除伺服器的紀錄，以及兌換碼已不存在的兌換紀錄。可以重複執行。

4. 沒有錯誤就啟動 Dash。有錯誤時依 [更新失敗時](#更新失敗時) 換回舊版。

   ```bash
   sudo systemctl start dash
   ```

5. 登入 Dash，確認版本號、面板連線與主要功能。
6. 運作正常一段時間後，再刪除備份的資料夾和 `~/dash.sql`。裡面有 `.env` 和資料庫，不要放到公開的位置。

更新會覆蓋 `public/` 裡同名的檔案。自己的圖片請放在 `data/images/`，見 [使用自己的圖片](setup/configuration.md#使用自己的圖片)。

### 保留 Git checkout 的站點

以發布頁上的**實際標籤**取代 `vX.Y.Z`，不要在正式站點追蹤未發布的 `main`。

1. 記錄目前的版本與完整的提交 ID，並確認沒有要保留的已追蹤修改。

   ```sh
   git status --short
   git describe --tags --always
   git rev-parse HEAD
   git fetch origin --tags
   ```

2. 停止 Dash，將 `.env`、`data/` 與資料庫備份到只有管理者能讀取的位置。SQLite 要包含當時存在的 `-wal`、`-shm` 檔，MySQL 請匯出 Dash 使用的資料庫。不要把備份加入 Git。
3. 切換到新標籤、安裝依賴並更新資料庫，每一行都沒有錯誤再繼續。`git status` 顯示有修改而無法切換時，先確認修改的用途，不要強制覆蓋。

   ```sh
   git switch --detach vX.Y.Z
   npm ci --omit=dev
   npm run db:init
   ```

4. 啟動 Dash，確認登入、面板連線與主要功能。

### 更新失敗時

換回第 2 步備份的資料夾，`1.0.0` 是備份時用的版本：

```bash
cd /var/www
sudo systemctl stop dash
sudo mv scresdash scresdash-failed
sudo mv scresdash-1.0.0 scresdash
sudo systemctl start dash
```

Git checkout 的站點停止服務後切回記錄的提交 ID，執行 `npm ci --omit=dev`，還原同一次備份的 `.env` 與資料庫，再啟動服務。

- SQLite 放在安裝目錄內時，換回舊版會一併回到更新前的資料。更新後才產生的資料留在 `scresdash-failed`，已經開放會員使用時先不要刪除。
- MySQL 的資料不在安裝目錄裡，換回舊版後會沿用更新過的資料庫。新版本的資料表與欄位只會增加，舊版通常仍可使用。舊版無法啟動，或需要完整回復資料時，再將匯出的 `~/dash.sql` 匯入空的資料庫。
- SQLite 放在安裝目錄以外時，換回舊版同樣會沿用更新過的檔案。需要回復資料時，停止服務，移開目前的資料庫與 `-wal`、`-shm` 檔，再放回第 2 步同一次備份的所有檔案。

託管面板自己的資料不在 Dash 的備份裡，請依面板的方式備份。

## 發布者流程

打包、簽署與發布新版本的步驟，以及發布金鑰的管理，見 [發布流程](../contributing/PUBLISHING.md)。
