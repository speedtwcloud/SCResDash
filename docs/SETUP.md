# Dash 建置指南 / Setup Guide

Dash 需要 Node.js 24 以上。本指南以 Ubuntu Server 24.04 LTS 示範從空白 Linux 主機完成安裝、開機自啟、公開 HTTPS 與首次登入。若使用 Debian 或其他 Linux 發行版，請依系統調整套件安裝、網頁伺服器設定檔位置與服務管理方式。Dash 和面板在同一台主機時，可沿用面板選用的網頁伺服器。

| 章節 | 完成事項 |
| --- | --- |
| [開始與安裝](setup/getting-started.md) | 準備 DNS、防火牆、Node.js、專用帳號與 Dash 安裝檔 |
| [Dash 設定](setup/configuration.md) | 設定網站、Discord、SQLite 或 MySQL，以及 Pterodactyl 或 Pelican |
| [系統服務與自動啟動](setup/service.md) | 設定 systemd、檢查監聽埠、查看服務日誌 |
| [網頁伺服器配置](setup/webserver.md) | 選擇 Nginx、Apache 或 Caddy，自行提供 HTTPS 或接入 Cloudflare Tunnel |
| [首次登入與驗收](setup/configuration.md#首次登入與驗收) | 建立首位管理員、同步節點和 Egg、確認測試伺服器可用 |
| [本機試跑](setup/getting-started.md#本機試跑--local-development) | 用 SQLite、開發登入和模擬面板試用 Dash |

既有站點請依 [版本安裝與更新](RELEASE.md) 備份、升級或還原。更換託管面板請依 [面板設定與遷移指南](PANEL-MIGRATION.md) 處理既有帳號與伺服器綁定。
