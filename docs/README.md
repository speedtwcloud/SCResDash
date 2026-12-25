# SCResDash 文件

依你要做的事選一份文件。第一次架站請從[建置指南](SETUP.md)開始。

Pick a document by task. New sites start with the [setup guide](SETUP.md). Most documents are in Traditional Chinese.

## 安裝 / Setup

- [建置指南](SETUP.md)：從空白 Linux 主機到首次登入的完整順序。
- [開始與安裝](setup/getting-started.md)：準備主機、下載封包、安裝依賴。
- [Dash 設定](setup/configuration.md)：網站、Discord、登入規則、資料庫與面板。
- [系統服務與自動啟動](setup/service.md)：systemd 與服務日誌。
- [網頁伺服器配置](setup/webserver.md)：Nginx、Apache、Caddy 或 Cloudflare Tunnel。
- [上線安全檢查](setup/security.md)：公開站點前逐項確認。

## 更新與維運 / Updates and operations

- [一鍵更新](UPDATES.md)：在後台檢查並安裝新版本。
- [版本安裝與更新](RELEASE.md)：手動更新、備份與還原。
- [各版說明](releases/)：每一版的變更與升級注意事項。
- [面板設定與遷移](PANEL-MIGRATION.md)：Pterodactyl 與 Pelican 的設定、帳號對應與更換面板。
- [安全政策](SECURITY.md)：私下回報漏洞的方式與支援版本。

## 擴充與整合 / Extensions and integrations

- [外掛與主題](PLUGINS.md)：製作與安裝功能外掛、主題和語言包。
- [Dash API](api.md)：外部服務使用的 API 與金鑰。

## 開發與發布 / Development and releases

- [貢獻指南](../CONTRIBUTING.md)：建立本機預覽、驗證與送出 PR。
- [設計規範](../DESIGN.md)：使用者區域與管理員控制台的介面原則。
- [架構筆記](development/ARCHITECTURE.md)：程式分層、安全基線與資料同步。
- [發布流程](development/PUBLISHING.md)：打包、簽署與發布新版本，以及發布金鑰的管理。
- [OpenWiki](development/OPENWIKI.md)：查詢與更新專案知識庫。
- [AI 開發工作流](ai/guide.md)與[驗收表](ai/workflow.md)：用 coding agent 開發時的步驟。

## 維護這個資料夾

- 站長會用到的文件網址已隨版本發布出去，不要更名或搬動。開發與發布文件放在 `development/`。
- 尚未定案的提案不放進 `docs/`。定案後，把結論寫進對應的文件。
- 一次性的驗收紀錄留在 PR 或交付回報。
