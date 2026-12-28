# Dash 建置指南 / Setup Guide

從一台空白的 Linux 主機開始，依序做完五個步驟，就能開放會員使用。指令以 Ubuntu Server 24.04 LTS 為例，其他發行版請自行調整套件安裝與服務管理方式。Dash 需要 Node.js 24 以上。

[English setup guide](SETUP.en.md)

> **現在下載到的正式版是 v1.0.0，請改看 [v1.0.0 的建置指南](https://github.com/speedtwcloud/SCResDash/blob/v1.0.0/docs/SETUP.md)。** 本指南適用於 v1.0.0 之後的版本，v1.0.0 還沒有 `npm run setup` 等指令。
>
> **照 v1.0.0 的指南安裝時請注意：** 在使用 MariaDB 的主機上安裝 `mysql-server` 會移除 MariaDB，同一台主機上的面板會跟著停擺。這種主機請選 SQLite，或使用其他主機上的 MySQL。

## 開始前先準備

設定途中會用到這些資料，先準備好可以一次做完。

| 項目 | 用途 |
| --- | --- |
| 一台 Linux 主機和有 `sudo` 權限的帳號 | 執行 Dash。可以和面板同一台 |
| 一個 Dash 專用的網域，例如 `dash.example.com` | 會員開啟的網址。Discord 登入需要 HTTPS |
| 已能正常建立伺服器的 Pterodactyl 或 Pelican，以及它的管理員帳號 | 建立 Application API Key。節點要有未使用的 Allocation |
| Discord 帳號。要檢查或自動加入社群時，還要有該社群的管理權限 | 建立登入用的 Application 和 Bot |

## 建置步驟

| 步驟 | 要做的事 | 完成時會看到 |
| --- | --- | --- |
| 1. [開始與安裝](setup/getting-started.md) | 安裝 Node.js、建立 `dash` 帳號、下載 Dash | 核對顯示 `dash.tar.gz: OK`，依賴安裝沒有錯誤 |
| 2. [Dash 設定](setup/configuration.md) | 執行 `npm --silent run setup`，回答約 10 題 | 最後的檢查沒有 `✗`，「上線」只剩 `○` 待辦 |
| 3. [系統服務與自動啟動](setup/service.md) | 產生並啟用 systemd 服務 | 檢查顯示「Dash 正在連接埠 3000 執行」 |
| 4. [網頁伺服器配置](setup/webserver.md) | 用 Nginx、Apache、Caddy 或 Cloudflare Tunnel 提供 HTTPS | 檢查顯示「可以連到 Dash」 |
| 5. [首次登入與驗收](setup/first-login.md) | 設定管理員、同步節點和 Egg、建立一台測試伺服器 | 檢查顯示「全部完成，可以開放使用」 |

開放給會員前，再看一次 [上線安全檢查](setup/security.md)。

## 不確定做到哪裡

在主機執行檢查。它會列出每一項設定的狀態，以及還沒完成的項目該執行什麼指令。它只檢查，不會變更設定，可以隨時執行。

```bash
sudo -u dash -H bash -c 'cd /var/www/scresdash && npm --silent run setup:check'
```

| 符號 | 意思 |
| --- | --- |
| `✓` | 正常 |
| `✗` | 設定有錯或還沒設定，需要處理 |
| `!` | 可以運作，請確認這是你要的設定 |
| `?` | 對方伺服器暫時沒有回應，這次無法檢查 |
| `○` | 還沒做的步驟 |

## 需要協助

到 [Issue](https://github.com/speedtwcloud/SCResDash/issues) 說明使用的版本、資料庫和面板，並附上 `setup:check` 的結果。Issue 是公開的，結果裡沒有金鑰和密碼，但會有你的網域、面板網址和 Discord 社群名稱，不想公開時請先換掉。不要貼上 `.env`。

安全問題請 [私下回報](SECURITY.md)，不要開 Issue。

## 已經有站點

- 更新版本：[一鍵更新](UPDATES.md) 或 [版本安裝與更新](RELEASE.md)。
- 更換託管面板：[面板設定與遷移指南](PANEL-MIGRATION.md)。
- 修改單項設定：[選用設定](setup/configuration.md#選用設定)。
