# SCResDash 文件

依你要做的事選一份文件。第一次架站請從[建置指南](SETUP.md)開始。

Pick a document by task. New sites start with the [setup guide](SETUP.en.md). Most other documents are in Traditional Chinese.

## 日常使用 / Running a site

### 建置 / Setup

- [建置指南](SETUP.md)：從空白 Linux 主機到首次登入的完整順序。
- [English setup guide](SETUP.en.md): the same five steps on one page. 修改安裝指令時，兩種語言要一起更新。
- [開始與安裝](setup/getting-started.md)：準備主機、下載封包、安裝依賴。
- [Dash 設定](setup/configuration.md)：用 `npm run setup` 設定新站，以及各項設定的說明與修改方式。
- [系統服務與自動啟動](setup/service.md)：systemd 與服務日誌。
- [網頁伺服器配置](setup/webserver.md)：Nginx、Apache、Caddy 或 Cloudflare Tunnel。
- [首次登入與驗收](setup/first-login.md)：設定管理員、開放節點和 Egg、建立測試伺服器。
- [上線安全檢查](setup/security.md)：公開站點前逐項確認。

### 更新與維運 / Updates and operations

- [一鍵更新](UPDATES.md)：在後台檢查並安裝新版本。
- [版本安裝與更新](RELEASE.md)：手動更新、備份與還原。
- [各版說明](releases/)：每一版的變更與升級注意事項。
- [面板設定與遷移](PANEL-MIGRATION.md)：Pterodactyl 與 Pelican 的設定、帳號對應與更換面板。
- [安全政策](SECURITY.md)：私下回報漏洞的方式與支援版本。

## 進階開發 / Extending SCResDash

- [外掛與主題](PLUGINS.md)：製作與安裝功能外掛、主題和語言包。
- [Dash API](api.md)：外部服務使用的 API 與金鑰。

想修改 SCResDash 本身，請看[開發與維護文件](../contributing/README.md)。

To work on SCResDash itself, see the [contributor documentation](../contributing/README.md).
