# 系統服務與自動啟動

[建置指南](../SETUP.md) · [上一步：Dash 設定](configuration.md) · [下一步：網頁伺服器配置](webserver.md)

systemd 會用 `dash` 帳號執行服務、在主機開機後啟動 Dash，並在程序異常退出時嘗試重啟。

## 建立 Dash 服務

以有 `sudo` 權限的帳號執行 `sudoedit /etc/systemd/system/dash.service`，填入以下內容。範例中的 `/usr/bin/node` 適用於前面以 APT 安裝的 Node.js，使用其他安裝方式時請改成 `dash` 帳號可執行的絕對路徑。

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

`Restart=on-failure` 也讓後台的 [一鍵更新](../UPDATES.md) 能在更新完成後重新啟動 Dash，請保留這一行。`ExecStart` 使用和 `npm start` 相同的程式入口。`WorkingDirectory` 必須指向安裝目錄，以便 Dash 讀取 `.env`、`public/` 及相對資料庫路徑。`.env` 由 Dash 自己讀取，金鑰保存在該檔案。

若使用同一台主機上的 MySQL，請在 `After=` 後加上 `mysql.service`，並加一行 `Wants=mysql.service`。不要用 `Requires=`，MySQL 套件更新時會先停止再啟動，`Requires=` 會讓 Dash 跟著停止且不會自動恢復。MySQL 重開後，Dash 會在下一個請求自動重新連線。遠端 MySQL 需要先能從 Dash 主機連線。 [systemd.service 文件](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)

## 啟用並驗證

確認前景模式的 `npm start` 或其他 Dash 程序已停止後，再啟動服務。

```bash
sudo systemd-analyze verify /etc/systemd/system/dash.service
sudo systemctl daemon-reload
sudo systemctl enable --now dash.service
sudo systemctl is-enabled dash.service
sudo systemctl is-active dash.service
sudo journalctl -u dash.service -n 50 --no-pager
curl --retry 5 --retry-connrefused -sS -I http://127.0.0.1:3000/
```

`is-enabled` 應顯示 `enabled`，`is-active` 應顯示 `active`，根路徑會回應 302 並導向 `/dashboard`。查看啟動日誌，確認 `NODE_ENV=production`、公開網址、資料庫種類、Discord OAuth 已設定、登入規則（`Sign-in rules`）符合預期，以及面板 Application API 可連線。若看到 `Panel mock mode`，請先完成面板設定。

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
