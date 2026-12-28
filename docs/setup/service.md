# 系統服務與自動啟動

[建置指南](../SETUP.md) · [上一步：Dash 設定](configuration.md) · [下一步：網頁伺服器配置](webserver.md)

> 本頁適用於 v1.0.0 之後的版本。使用 v1.0.0 時，請看 [該版的建置指南](https://github.com/speedtwcloud/SCResDash/blob/v1.0.0/docs/SETUP.md)。主機上有 MariaDB 時，不要照該版指南安裝 `mysql-server`，它會移除 MariaDB，面板會跟著停擺。

systemd 會用 `dash` 帳號執行服務、在主機開機後啟動 Dash，並在程序異常退出時嘗試重啟。

## 建立 Dash 服務

以有 `sudo` 權限的帳號執行以下指令。Dash 會依安裝目錄、執行帳號、Node.js 路徑和資料庫產生服務設定，存檔後也會顯示在畫面上。

```bash
sudo -u dash -H bash -c 'cd /var/www/scresdash && npm --silent run setup:service' |
  sudo tee /etc/systemd/system/dash.service
```

畫面應顯示類似以下的內容。確認 `User=` 是 `dash`，`WorkingDirectory=` 和 `ExecStart=` 指向安裝目錄。只看到錯誤訊息時，排除原因後再執行一次。

```ini
[Unit]
Description=SCResDash
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
User=dash
Group=dash
WorkingDirectory=/var/www/scresdash
ExecStart=/usr/bin/node /var/www/scresdash/src/server.js
Restart=on-failure
RestartSec=5s
UMask=0077

[Install]
WantedBy=multi-user.target
```

想自己撰寫或調整設定時，請留意以下幾點。

`Restart=on-failure` 也讓後台的 [一鍵更新](../UPDATES.md) 能在更新完成後重新啟動 Dash，請保留這一行。`ExecStart` 使用和 `npm start` 相同的程式入口。`WorkingDirectory` 必須指向安裝目錄，以便 Dash 讀取 `.env`、`public/` 及相對資料庫路徑。`.env` 由 Dash 自己讀取，金鑰保存在該檔案。

使用同一台主機上的 MySQL 時，`Wants=` 和 `After=` 會多一個 `mysql.service`。改用 MySQL 後請重新產生服務設定。不要用 `Requires=`，MySQL 套件更新時會先停止再啟動，`Requires=` 會讓 Dash 跟著停止且不會自動恢復。MySQL 重開後，Dash 會在下一個請求自動重新連線。遠端 MySQL 需要先能從 Dash 主機連線。 [systemd.service 文件](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)

## 啟用並驗證

確認前景模式的 `npm start` 或其他 Dash 程序已停止後，再啟動服務。設定時若改用其他連接埠，請將下方的 `3000` 換成該連接埠。

```bash
sudo systemd-analyze verify /etc/systemd/system/dash.service
sudo systemctl daemon-reload
sudo systemctl enable --now dash.service
sudo systemctl is-enabled dash.service
sudo systemctl is-active dash.service
sudo journalctl -u dash.service -n 50 --no-pager
curl --retry 5 --retry-connrefused -sS -I http://127.0.0.1:3000/
```

`is-enabled` 應顯示 `enabled`，`is-active` 應顯示 `active`，根路徑會回應 302 並導向 `/dashboard`。啟動日誌會列出公開網址、資料庫、登入規則（`Sign-in rules`）和面板連線結果，不應出現 `WARNING`。若看到 `Panel mock mode`，表示還沒連接面板，會員無法建立伺服器。

## 日常操作

| 操作 | 指令 |
| --- | --- |
| 檢查服務狀態 | `sudo systemctl status dash.service` |
| 修改 `.env` 後重啟 | `sudo systemctl restart dash.service` |
| 即時查看日誌 | `sudo journalctl -fu dash.service` |
| 停機備份或遷移 | `sudo systemctl stop dash.service` |
| 維護結束後啟動 | `sudo systemctl start dash.service` |
| 所有人都無法登入 | 見 [從主機處理登入規則](configuration.md#無法登入時從主機處理) |

修改 `dash.service` 後，先執行 `sudo systemctl daemon-reload` 再重啟。若服務啟動失敗，從日誌確認資料庫是否已初始化、執行帳號是否能讀取 `.env` 和寫入資料庫，以及埠是否已被占用。可用 `sudo ss -ltnp 'sport = :3000'` 查詢監聽程序。

繼續 [網頁伺服器配置](webserver.md)。
