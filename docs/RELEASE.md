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

1. 在另一個資料夾準備新版本。這一步不影響執行中的網站，任何一項失敗都會停止。

   ```bash
   cd /var/www &&
     sudo test ! -e scresdash.tmp -a ! -e scresdash.new -a ! -e scresdash.old -a ! -e scresdash.failed &&
     sudo install -d -m 0750 -o dash -g dash scresdash.tmp &&
     sudo -u dash -H bash -c '
       set -e
       cd /var/www/scresdash.tmp

       # 下載最新版，核對通過後才解壓，並安裝依賴
       url=https://github.com/speedtwcloud/SCResDash/releases/latest/download
       curl -fLO "$url/dash.tar.gz"
       curl -fLO "$url/dash.tar.gz.sha256"
       sha256sum -c dash.tar.gz.sha256
       tar -xzf dash.tar.gz
       rm dash.tar.gz dash.tar.gz.sha256
       npm ci --omit=dev
     ' &&
     sudo mv -T scresdash.tmp scresdash.new &&
     echo "新版本已準備完成"
   ```

   看到「新版本已準備完成」才繼續。沒有看到時，先排除畫面上的錯誤，確認 `/var/www` 裡先前留下的 `scresdash.tmp`、`scresdash.new`、`scresdash.old` 與 `scresdash.failed` 不再需要，移除或改名後重新執行。

2. 停止 Dash，把設定與資料複製到新版，再交換資料夾。第 1 步沒有完成時，這段指令不會做任何變更。

   ```bash
   cd /var/www &&
     sudo test -d scresdash.new -a ! -e scresdash.new/data -a ! -e scresdash.old &&
     sudo systemctl stop dash.service &&
     sudo cp -a scresdash/.env scresdash/data scresdash.new/ &&
     sudo mv -T scresdash scresdash.old &&
     sudo mv -T scresdash.new scresdash &&
     echo "資料夾已交換"
   ```

   沒有看到「資料夾已交換」時不要繼續，依 [更新失敗時](#更新失敗時) 處理。

3. 更新資料庫前，完成符合你站點的項目：

   | 站點的設定 | 要做的事 |
   | --- | --- |
   | 使用 MySQL | 匯出資料庫，指令在表格下方。遠端資料庫也要備份 |
   | `DATABASE_PATH` 指向 `data/` 以外 | 備份 SQLite 檔案，以及當時存在的 `-wal`、`-shm` 檔 |
   | `DATABASE_PATH`、`DASH_PLUGINS_DIR` 或 `MYSQL_TLS_CA` 指向安裝目錄內、`data/` 以外 | 從 `scresdash.old` 複製到新版的相同位置。漏掉 SQLite 時，下一步會建立空白的資料庫 |
   | 在 `public/` 放過自己的圖片 | 改放到 `data/images/`，見 [使用自己的圖片](setup/configuration.md#使用自己的圖片) |

   匯出 MySQL 時，將 `dash` 改成 `.env` 裡的 `MYSQL_DATABASE`。資料庫在其他主機時，依 `.env` 的設定在 `mysqldump` 後面加上 `-h <主機> -P <連接埠> -u <帳號> -p --no-tablespaces`。連線使用 TLS 時，也要加上對應的憑證選項。也可以改用供應商的備份功能。

   ```bash
   sudo sh -c 'umask 077; mysqldump --single-transaction dash > /var/www/scresdash.old/dash.sql' && echo "資料庫已匯出"
   ```

   看到「資料庫已匯出」才繼續。匯出失敗時會留下空白或不完整的 `dash.sql`，不要用它還原。

4. 更新資料庫並啟動。`db:init` 會補上新版需要的資料表與欄位，並清理過期的日誌、已刪除伺服器的紀錄，以及兌換碼已不存在的兌換紀錄。可以重複執行。

   ```bash
   sudo -u dash -H bash -c 'cd /var/www/scresdash && npm run db:init' &&
     sudo systemctl start dash.service
   sudo journalctl -u dash.service -n 50 --no-pager
   ```

5. 登入 Dash，確認版本號、面板連線與主要功能。v1.0.0 之後的版本也可以執行 `npm --silent run setup:check` 檢查設定。
6. 運作正常一段時間後，再刪除 `/var/www/scresdash.old`。裡面有 `.env` 和資料庫，不要放到公開的位置。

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
3. 切換到新標籤、安裝依賴並更新資料庫，其中一項失敗就會停止。`git status` 顯示有修改而無法切換時，先確認修改的用途，不要強制覆蓋。

   ```sh
   git switch --detach vX.Y.Z &&
     npm ci --omit=dev &&
     npm run db:init
   ```

4. 啟動 Dash，確認登入、面板連線與主要功能。

### 更新失敗時

封包安裝的站點依這次更新的進度處理：

- **沒有看到「資料夾已交換」，而且 `/var/www/scresdash` 還在：** 正式的資料夾沒有換過，執行 `sudo systemctl start dash.service` 就能恢復。重新更新前先移除 `scresdash.new`，再從第 1 步開始。
- **看到過「資料夾已交換」，或 `/var/www/scresdash` 已經不在：** 執行下方指令換回舊版。看到「已換回舊版」才算完成。

```bash
sudo bash -c '
  set -e
  cd /var/www
  test -d scresdash.old -a ! -e scresdash.failed
  systemctl stop dash.service
  if [ -e scresdash ]; then mv -T scresdash scresdash.failed; fi
  mv -T scresdash.old scresdash
  systemctl start dash.service
  echo "已換回舊版"
'
```

Git checkout 的站點停止服務後切回記錄的提交 ID，執行 `npm ci --omit=dev`，還原同一次備份的 `.env` 與資料庫，再啟動服務。

- SQLite 放在安裝目錄內時，換回舊版會一併回到更新前的資料。更新後才產生的資料留在 `scresdash.failed`，已經開放會員使用時先不要刪除。
- MySQL 的資料不在安裝目錄裡，換回舊版後會沿用更新過的資料庫。新版本的資料表與欄位只會增加，舊版通常仍可使用。舊版無法啟動，或需要完整回復資料時，再將匯出的 `dash.sql` 匯入空的資料庫。
- SQLite 放在安裝目錄以外時，換回舊版同樣會沿用更新過的檔案。需要回復資料時，停止服務，移開目前的資料庫與 `-wal`、`-shm` 檔，再放回第 3 步同一次備份的所有檔案。

託管面板自己的資料不在 Dash 的備份裡，請依面板的方式備份。

## 發布者流程

打包、簽署與發布新版本的步驟，以及發布金鑰的管理，見 [發布流程](../contributing/PUBLISHING.md)。
