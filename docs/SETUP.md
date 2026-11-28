# Dash 建置指南 / Setup Guide

從空白 Linux 主機完成安裝、開機自啟、公開 HTTPS 與首次登入。範例以 Ubuntu Server 24.04 LTS 為基準，可沿用同一台主機上部署面板時選用的網頁伺服器。

| 章節 | 完成事項 |
| --- | --- |
| [開始與安裝](setup/getting-started.md) | 準備 DNS、防火牆、Node.js、專用帳號與 Dash 安裝檔 |
| [Dash 設定](setup/configuration.md) | 設定網站、Discord、SQLite 或 MySQL，以及 Pterodactyl 或 Pelican |
| [系統服務與自動啟動](setup/service.md) | 設定 systemd、檢查監聽埠、查看服務日誌 |
| [網頁伺服器配置](setup/webserver.md) | 選擇 Nginx、Apache 或 Caddy，自行提供 HTTPS 或接入 Cloudflare Tunnel |
| [首次登入與驗收](setup/configuration.md#首次登入與驗收) | 建立首位管理員、同步節點和 Egg、確認測試伺服器可用 |

既有站點請依 [版本安裝與更新](RELEASE.md) 備份、升級或還原。更換託管面板請依 [面板設定與遷移指南](PANEL-MIGRATION.md) 處理既有帳號與伺服器綁定。

## 本機試跑 / Local Development

使用 Node.js 24 以上，在專案根目錄執行。全新本機環境請在資料庫精靈選擇 `sqlite` 並確認初始化，再開啟 `http://localhost:3000`。開發模式可使用開發登入與模擬面板操作。

Use Node.js 24 or newer. Run these commands from the project root. On a fresh setup, choose `sqlite`, confirm initialization, and open `http://localhost:3000`. Development mode supports local sign-in and mock panel operations.

```sh
npm ci
npm run environment:init
npm run environment:database
npm run dev
```

Windows PowerShell 若限制 `npm.ps1`，可將指令中的 `npm` 改為 `npm.cmd`。

If PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm`.
