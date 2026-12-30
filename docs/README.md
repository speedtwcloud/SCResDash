# SCResDash 文件

依你要做的事選一份文件。第一次架站請從 [建置指南](SETUP.md) 開始。

Pick a document by task. New sites start with the [setup guide](SETUP.en.md). Most other documents are in Traditional Chinese.

> 這裡的文件以 `main` 的程式為準。建置指南也安裝 `main` 上最新的程式。要安裝正式版 v1.0.0，請看 [該版的建置指南](https://github.com/speedtwcloud/SCResDash/blob/v1.0.0/docs/SETUP.md)。主機上有 MariaDB 時，不要照該版指南安裝 `mysql-server`，它會移除 MariaDB，面板會跟著停擺。
>
> These documents describe `main`. The setup guide installs the latest code from `main` too. To install the current release, v1.0.0, follow its own guide, linked above. Do not install `mysql-server` on a server that runs MariaDB, because it removes MariaDB and the panel stops working.

## 第一次架站 / Setup

- [建置指南](SETUP.md)：從空白 Linux 主機到首次登入，共五個步驟。[English setup guide](SETUP.en.md)
  1. [開始與安裝](setup/getting-started.md)：準備主機、下載封包、安裝依賴。
  2. [Dash 設定](setup/configuration.md)：設定網站、Discord 登入、資料庫與面板。
  3. [系統服務與自動啟動](setup/service.md)：systemd 與服務日誌。
  4. [網頁伺服器配置](setup/webserver.md)：Nginx、Apache、Caddy 或 Cloudflare Tunnel。
  5. [首次登入與驗收](setup/first-login.md)：設定管理員、開放節點和 Egg、建立測試伺服器。
- [上線安全檢查](setup/security.md)：公開站點前逐項確認。

## 更新與維運 / Updates and operations

- [一鍵更新](UPDATES.md)：在後台檢查並安裝新版本。
- [版本安裝與更新](RELEASE.md)：手動更新、備份與還原。
- [各版說明](releases/)：每一版的變更與升級注意事項。
- [修改單項設定](setup/configuration.md#選用設定)：各分類的設定指令。
- [新增或移除管理員](setup/first-login.md#之後新增或移除管理員)：選單與可放進腳本的指令。
- [所有人都無法登入](setup/configuration.md#無法登入時從主機處理)：Discord Bot 失效時從主機處理。
- [面板設定與遷移](PANEL-MIGRATION.md)：Pterodactyl 與 Pelican 的設定、帳號對應與更換面板。
- [安全政策](SECURITY.md)：私下回報漏洞的方式與支援版本。

## 外掛、主題與語言包 / Plugins, themes and languages

- [管理外掛](PLUGINS.md#管理外掛)：在後台安裝、更新與切換。
- [開發套件](PLUGINS.md#開發套件)：從範例製作公告卡片、主題或語言包。

## Dash API

- [Dash API](api.md)：讓網站、機器人或其他服務查詢會員、調整代幣與建立兌換碼。

## 參與開發 / Contributing

想修改 SCResDash 本身，請從 [貢獻指南](../CONTRIBUTING.md) 開始。架構、設計與發布文件見 [開發與維護文件](../contributing/README.md)。

To work on SCResDash itself, start with the [contributor guide](../CONTRIBUTING.md).
