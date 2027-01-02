# SCResDash

[English](#english) · [全部文件](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/docs/README.md) · [各版說明](https://github.com/speedtwcloud/SCResDash/releases) · [參與開發](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/CONTRIBUTING.md)

SCResDash（SpeedCloud Resource Dashboard）是給免費託管服務使用的資源面板。它接上你現有的 Pterodactyl 或 Pelican，讓會員用 Discord 登入，在自己的資源額度內建立與管理伺服器。

![會員儀表板：伺服器、資源用量與帳號資訊](https://github.com/speedtwcloud/SCResDash/raw/v1.2.0/docs/images/dashboard.jpg)

## 可以做什麼

**會員**

- 用 Discord 登入。Dash 會連結會員原有的面板帳號，沒有時自動建立並顯示登入資料。
- 查看剩餘額度，自行建立、調整與刪除伺服器。
- 用代幣擴充資源，或輸入兌換碼領取代幣與資源。

**管理員**

- 決定新會員的預設資源、各項資源的價格，以及開放哪些節點和 Egg。
- 管理會員、伺服器與兌換碼，查看操作紀錄。
- 把面板上既有的伺服器歸戶給原本的擁有者，會員確認後計入額度。
- 限制只有 Discord 社群成員，或擁有指定身分組的人才能登入。
- 更換站名、標誌、背景與主題，並在後台一鍵更新。介面有繁體中文和英文，可以再加裝語言包。

![管理員控制台：用戶與伺服器統計、各項管理入口](https://github.com/speedtwcloud/SCResDash/raw/v1.2.0/docs/images/admin.jpg)

圖中為示範資料。

## 適合你的站點嗎

架站前需要：

- 一台 Linux 主機，安裝 Node.js 24 以上。可以和面板同一台。
- 已經能正常建立伺服器的 Pterodactyl 或 Pelican，以及面板的管理員帳號。
- 一個 Dash 專用的網域，並提供 HTTPS。
- 一個 Discord 帳號，用來建立登入用的 Application。

資料庫可以直接用內建的 SQLite，也可以用 MySQL 8.0.19 以上，或 MariaDB 10.6 以上（需要 Dash v1.2.0 以上）。

每套 Dash 連接一套面板。代幣來自預設值、兌換碼、管理員調整或 Dash API，沒有付款功能。

## 開始架站

依 [建置指南](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/docs/SETUP.md) 安裝。

**主機上有 MariaDB 時，不要安裝 `mysql-server`。** 它會移除 MariaDB，使用 MariaDB 的面板會跟著停擺。這種主機請選 SQLite，或從 v1.2.0 起直接使用原有的 MariaDB。

## 文件

| 想做的事 | 文件 |
| --- | --- |
| 更新、備份或還原站點 | [一鍵更新](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/docs/UPDATES.md) · [手動更新](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/docs/RELEASE.md) |
| 更換面板，或在 Pterodactyl 與 Pelican 之間遷移 | [面板設定與遷移](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/docs/PANEL-MIGRATION.md) |
| 製作公告卡片、主題或語言包 | [外掛與主題](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/docs/PLUGINS.md) |
| 從網站或機器人查詢會員、調整代幣、建立兌換碼 | [Dash API](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/docs/api.md) · [OpenAPI 規格](src/openapi.json) |
| 公開站點前檢查安全設定 | [上線安全檢查](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/docs/setup/security.md) |
| 登入、設定或維運遇到問題 | [全部文件](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/docs/README.md) |

使用問題和建議請開 [Issue](https://github.com/speedtwcloud/SCResDash/issues)。安全問題請依 [安全政策](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/docs/SECURITY.md) 私下回報，不要公開。

## 參與開發

從 [貢獻指南](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/CONTRIBUTING.md) 開始。一個指令就能開啟本機預覽，使用測試帳號和暫存資料庫，不需要 Discord 或面板。架構、設計規範與發布流程見 [開發與維護文件](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/contributing/README.md)。

## 授權

程式碼以 [MIT 授權](LICENSE) 提供。

SpeedCloud 名稱與標誌不在 MIT 授權範圍內。你可以照原樣使用內建標誌架設站點，也可以在以 SpeedCloud 為基本版面的主題裡沿用雲朵插圖，但不能把它們當成自己的品牌，也不能讓人以為你的服務由 SpeedCloud 提供。

內附的 SweetAlert2 依 [它自己的 MIT 授權](public/vendor/sweetalert2/LICENSE.txt) 提供。

介面動畫使用 [GSAP](https://gsap.com)，依 [它自己的免費授權](https://gsap.com/standard-license) 提供，不屬於 MIT 授權。Dash 沒有內附 GSAP，安裝依賴時由 npm 下載。

---

## English

SCResDash (SpeedCloud Resource Dashboard) is a resource dashboard for free hosting services. It connects to your existing Pterodactyl or Pelican panel, so members can sign in with Discord and create and manage servers within their own resource quota.

**Members** see their remaining quota, create, resize and delete servers, spend coins on more resources, and redeem codes. At the first sign-in, Dash links their existing panel account or creates one.

**Administrators** set default resources and prices, choose which nodes and Eggs to offer, and manage members, servers and codes. Existing panel servers can be linked to their owners, and count toward the quota once the member accepts. Sign-in can be limited to members of your Discord server or to a role. The site name, logo, background and theme can be changed, and new versions can be installed from the admin console. The interface comes in Traditional Chinese and English, and language packs can add more.

### Is it right for your site?

You need:

- A Linux server with Node.js 24 or newer. It may be the server that runs your panel.
- A Pterodactyl or Pelican panel that already creates servers, and its administrator account.
- A domain for Dash, served over HTTPS.
- A Discord account to create the application for signing in.

The built-in SQLite database needs no preparation. MySQL 8.0.19 or newer also works, and so does MariaDB 10.6 or newer from Dash v1.2.0 on. Each Dash connects to one panel. Coins come from the default amount, codes, administrators or the Dash API. There is no payment feature.

### Set up a site

Follow the [English setup guide](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/docs/SETUP.en.md).

**Do not install `mysql-server` on a server that runs MariaDB.** It removes MariaDB, and a panel that uses it stops working. Choose SQLite there or, from v1.2.0 on, use the MariaDB that is already installed.

### Documentation

Most documents are in Traditional Chinese.

- [All documents](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/docs/README.md)
- [Plugins and themes](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/docs/PLUGINS.md)
- [Dash API](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/docs/api.md), with an [OpenAPI specification](src/openapi.json) in English
- [Contributing](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/CONTRIBUTING.md)

Open an [issue](https://github.com/speedtwcloud/SCResDash/issues) in English or Chinese for questions and suggestions. Report security problems [privately](https://github.com/speedtwcloud/SCResDash/blob/v1.2.0/docs/SECURITY.md#reporting-a-vulnerability).

### License

The code is available under the [MIT License](LICENSE). The SpeedCloud name and logos are not covered by it. You may run a site with the built-in logo as it is, and a theme built on SpeedCloud may keep the cloud illustrations, but do not use the name or logos as your own brand or suggest that SpeedCloud operates your service. The bundled SweetAlert2 comes under [its own MIT License](public/vendor/sweetalert2/LICENSE.txt). Interface animations use [GSAP](https://gsap.com), which is free under [its own license](https://gsap.com/standard-license) and not covered by the MIT License. Dash does not bundle it; npm downloads it with the other dependencies.
