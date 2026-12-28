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

範例使用建置指南的安裝目錄 `/var/www/scresdash`、帳號 `dash` 和服務 `dash.service`。你的站點不同時，請改成實際的值，不用搬移站點。

### 使用 Release 封包的站點

舊版會完整保留在 `/var/www/scresdash.old`，更新失敗時可以直接換回來。

1. 在另一個資料夾準備新版本。這一步不影響執行中的網站，任何一項失敗都會停止。先前更新留下的資料夾還在時也會停止，確認不再需要後移除或改名，再重新執行。

   ```bash
   sudo install -d -m 0750 -o dash -g dash /var/www/scresdash.new
   sudo -u dash -H bash -c '
     set -e
     cd /var/www/scresdash.new
     for path in /var/www/scresdash.old /var/www/scresdash.new/package.json; do
       if [ -e "$path" ]; then echo "$path 已經存在，請先確認並移除。" >&2; exit 1; fi
     done

     # 下載最新版，核對通過後才解壓，並安裝依賴
     url=https://github.com/speedtwcloud/SCResDash/releases/latest/download
     curl -fLO "$url/dash.tar.gz"
     curl -fLO "$url/dash.tar.gz.sha256"
     sha256sum -c dash.tar.gz.sha256
     tar -xzf dash.tar.gz
     rm dash.tar.gz dash.tar.gz.sha256
     npm ci --omit=dev
   '
   ```

2. 停止 Dash，保留舊版，再把設定與資料複製到新版。第 1 步沒有完成時，這段指令不會做任何變更。

   ```bash
   sudo test -d /var/www/scresdash.new/node_modules -a ! -e /var/www/scresdash.old &&
     sudo systemctl stop dash.service &&
     sudo mv -T /var/www/scresdash /var/www/scresdash.old &&
     sudo cp -a /var/www/scresdash.old/.env /var/www/scresdash.old/data /var/www/scresdash.new/ &&
     sudo mv -T /var/www/scresdash.new /var/www/scresdash
   ```

   SQLite 資料庫預設在 `data/` 裡，已經一起保留。`DATABASE_PATH` 或 `DASH_PLUGINS_DIR` 指向 `data/` 以外時，請另外備份那些檔案，SQLite 要包含當時存在的 `-wal`、`-shm` 檔。位置在安裝目錄內時，也要一起複製到新版。使用同一台主機的 MySQL 時，另外匯出資料庫，並將 `dash` 改成 `.env` 裡的 `MYSQL_DATABASE`：

   ```bash
   sudo sh -c 'umask 077; mysqldump --single-transaction dash > /var/www/scresdash.old/dash.sql'
   ```

3. 更新資料庫結構並啟動。`db:init` 會補上新版需要的資料表與欄位，可以重複執行。

   ```bash
   sudo -u dash -H bash -c 'cd /var/www/scresdash && npm run db:init' &&
     sudo systemctl start dash.service
   sudo journalctl -u dash.service -n 50 --no-pager
   ```

4. 登入 Dash，確認版本號、面板連線與主要功能。v1.0.0 之後的版本也可以執行 `npm --silent run setup:check` 檢查設定。
5. 運作正常一段時間後，再刪除 `/var/www/scresdash.old`。裡面有 `.env` 和資料庫，不要放到公開的位置。

### 保留 Git checkout 的站點

以發布頁上的**實際標籤**取代 `vX.Y.Z`，不要在正式站點追蹤未發布的 `main`。

1. 記錄目前的版本，並確認沒有要保留的已追蹤修改。

   ```sh
   git status --short
   git describe --tags --always
   git fetch origin --tags
   ```

2. 停止 Dash，將 `.env`、`data/` 與資料庫備份到只有管理者能讀取的位置。SQLite 要包含當時存在的 `-wal`、`-shm` 檔，MySQL 請匯出 Dash 使用的資料庫。不要把備份加入 Git。
3. 切換到新標籤、安裝依賴並更新資料庫結構。`git status` 顯示有修改而無法切換時，先確認修改的用途，不要強制覆蓋。

   ```sh
   git switch --detach vX.Y.Z
   npm ci --omit=dev
   npm run db:init
   ```

4. 啟動 Dash，確認登入、面板連線與主要功能。

### 更新失敗時

封包安裝的站點換回舊版資料夾：

```bash
sudo systemctl stop dash.service
sudo mv -T /var/www/scresdash /var/www/scresdash.failed
sudo mv -T /var/www/scresdash.old /var/www/scresdash
sudo systemctl start dash.service
```

Git checkout 的站點停止服務後切回記錄的舊標籤，執行 `npm ci --omit=dev`，還原同一次備份的 `.env` 與資料庫，再啟動服務。

- 更新後才產生的資料只在新版的資料庫裡，換回舊版後看不到。已經開放會員使用時，先保留 `scresdash.failed` 再處理。
- MySQL 的資料不在資料夾裡，換回舊版後會沿用更新過的資料庫。新版本只新增欄位和資料表，舊版通常仍可使用。舊版無法啟動時，再將匯出的 `dash.sql` 匯入空的資料庫。

託管面板自己的資料不在 Dash 的備份裡，請依面板的方式備份。

## 發布者流程

打包、簽署與發布新版本的步驟，以及發布金鑰的管理，見 [發布流程](../contributing/PUBLISHING.md)。
