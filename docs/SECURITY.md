# 安全政策 / Security Policy

## 回報漏洞

發現可能影響站點或使用者安全的問題時，請從 [GitHub 私下回報](https://github.com/speedtwcloud/SCResDash/security/advisories/new)，不要開公開的 Issue、Pull Request 或討論。

回報時請寫明：

- 使用的版本、資料庫（SQLite、MySQL 或 MariaDB）與面板（Pterodactyl 或 Pelican）
- 重現步驟，以及攻擊者需要具備的條件
- 可能造成的影響

請在自己的測試站驗證，不要測試別人的站點。內容不要附上真實的 token、密碼、`.env` 或使用者資料。

維護者會在同一則回報中回覆，確認問題後發布修正版本，再公開說明。修正發布前請先不要公開細節。

## 支援的版本

安全修正只加進最新的正式版本。使用舊版的站點請先依 [版本安裝與更新](RELEASE.md) 或 [一鍵更新](UPDATES.md) 升級。

## 不屬於漏洞的問題

安裝、設定與一般錯誤請開 [Issue](https://github.com/speedtwcloud/SCResDash/issues)。站長公開站點前，請先完成 [上線安全檢查](setup/security.md)。

## Reporting a vulnerability

Report security problems through [GitHub private vulnerability reporting](https://github.com/speedtwcloud/SCResDash/security/advisories/new). Please do not open a public issue, pull request or discussion.

Include the version, database and panel you use, the steps to reproduce, what an attacker needs, and the possible impact. Test only on your own installation, and leave out real tokens, passwords, `.env` contents and user data.

We reply in the same report, publish a fixed release once the problem is confirmed, and then disclose it. Please keep the details private until the fix is out. Only the latest release receives security fixes.
