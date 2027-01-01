---
type: operations
title: 安裝、開發驗收與 Wiki 維護
description: 環境設定、貢獻與 PR 驗證、CI、AI 開發工作流、隔離預覽與視覺驗收、測試範圍，以及部署、回復和 OpenWiki 維護與 main 合併後更新。
tags: [operations, setup, testing, visual-review, release, openwiki]
verified:
  - by: openwiki/0.9.0
    at: 2027-01-01T16:20:46.269Z
sources:
  - id: openwiki-source-3c099d9af7cba6b30d6eaf07
    resource: repo://.gitattributes
  - id: openwiki-source-5f54d12d1c36eab1c81a9b6d
    resource: repo://.github/copilot-instructions.md
  - id: openwiki-source-79b37831c9c81206da1d88ec
    resource: repo://.github/dependabot.yml
  - id: openwiki-source-164e2da859b5277df81c7d94
    resource: repo://.github/workflows/ci.yml
  - id: openwiki-source-ea70eb6c045047448e446296
    resource: repo://.gitignore
  - id: openwiki-source-e119253b3c3737247dc63f2a
    resource: repo://.openwikiignore
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-a2371d6362e5db4bc834ad03
    resource: repo://CLAUDE.md
  - id: openwiki-source-f317ee207e1653d2033c81a4
    resource: repo://CONTRIBUTING.md
  - id: openwiki-source-dedc4948eeeaf1fd2830a970
    resource: repo://contributing/ai/guide.md
  - id: openwiki-source-3ea662463cfc9f980e930a0e
    resource: repo://contributing/ai/workflow.md
  - id: openwiki-source-45ba638bcacd662ebc8941cf
    resource: repo://contributing/OPENWIKI.md
  - id: openwiki-source-543ef4ed357f3e01c430928f
    resource: repo://contributing/PUBLISHING.md
  - id: openwiki-source-8c9cd1ba93ff253e9bb5168f
    resource: repo://contributing/README.md
  - id: openwiki-source-096c357c5305b4e2a802a00b
    resource: repo://docs/PANEL-MIGRATION.md
  - id: openwiki-source-774b24653dd5fb423bd74c02
    resource: repo://docs/RELEASE.md
  - id: openwiki-source-a21b90d8fc0e9200252d6f59
    resource: repo://docs/SETUP.en.md
  - id: openwiki-source-ac38ee680d2b758f4382f019
    resource: repo://docs/setup/configuration.md
  - id: openwiki-source-98baf90b4b6794643a116fb2
    resource: repo://docs/setup/getting-started.md
  - id: openwiki-source-748d348da13e21302290a871
    resource: repo://docs/setup/security.md
  - id: openwiki-source-294dd460d15d4f4fe0854c42
    resource: repo://docs/setup/service.md
  - id: openwiki-source-22e5c3b1d202409b789c99db
    resource: repo://docs/setup/webserver.md
  - id: openwiki-source-7146a5a95db2ece257e3623c
    resource: repo://GEMINI.md
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-eeabb994a9e37125840ebd0f
    resource: repo://scripts/check-doc-links.js
  - id: openwiki-source-8abc54b754a64e48c47e4b45
    resource: repo://scripts/check-fresh-install.js
  - id: openwiki-source-217753b04b2185c69eb7877e
    resource: repo://scripts/check-upgrade.js
  - id: openwiki-source-2feb538ae98643b8319b980c
    resource: repo://scripts/env-file.js
  - id: openwiki-source-722e8927e01bfcd59d531b8a
    resource: repo://scripts/env-settings.js
  - id: openwiki-source-dffb0bc964b6b2b795d89bd2
    resource: repo://scripts/init-db.js
  - id: openwiki-source-b62a51989b020813a2695aad
    resource: repo://scripts/local-release-source.js
  - id: openwiki-source-7f7b1767e4719cfb32cfe14c
    resource: repo://scripts/login-rules.js
  - id: openwiki-source-e0cec3155ac0a46ebdfcd3ae
    resource: repo://scripts/migrate-panel.js
  - id: openwiki-source-6696a8e66cd04e6c15c7a2ae
    resource: repo://scripts/panel-prompts.js
  - id: openwiki-source-08016e84f32b6d4293f616f7
    resource: repo://scripts/service-account.js
  - id: openwiki-source-134567952d5ea1393ed5f0d8
    resource: repo://scripts/setup-check.js
  - id: openwiki-source-4fac386f1e8aa8d085bcb4a0
    resource: repo://scripts/setup-env.js
  - id: openwiki-source-322b3f4c2edca81845ca524b
    resource: repo://scripts/setup-openwiki.js
  - id: openwiki-source-0068dbf523b9c0a6c0dc3ac4
    resource: repo://scripts/setup-service.js
  - id: openwiki-source-f52b6042255133b34aacf3b7
    resource: repo://scripts/setup.js
  - id: openwiki-source-6f42bca38faf36f549dd6d56
    resource: repo://scripts/user-admin.js
  - id: openwiki-source-ab1052d5b60bdecf8f39a7f7
    resource: repo://scripts/wiki-status.js
  - id: openwiki-source-534427e8935d18e07931c3de
    resource: repo://src/database/config.js
  - id: openwiki-source-97a7b1196a1edadedfdd6ac0
    resource: repo://src/database/mysql.js
  - id: openwiki-source-a0ac16a1228fd1b4c7a81139
    resource: repo://src/database/mysqlOptions.js
  - id: openwiki-source-94f012d51aa0a45617b98bc3
    resource: repo://src/db.js
  - id: openwiki-source-ab2cc0d1888358637d0587a5
    resource: repo://src/env.js
  - id: openwiki-source-106b62dbf8cb52e43bf39181
    resource: repo://src/services/loginSettings.js
  - id: openwiki-source-b47ab9cabe606107c0c5cfff
    resource: repo://src/services/pluginManifest.js
  - id: openwiki-source-07e2d793f64509b37854c58f
    resource: repo://tests/api.test.js
  - id: openwiki-source-49ff2e787456dd5b300f7ecf
    resource: repo://tests/database-fixture.js
  - id: openwiki-source-3b302ee6628ea5b3ef28f0b1
    resource: repo://tests/logout.test.js
  - id: openwiki-source-dda7fcb14b21e844c0242299
    resource: repo://tests/member-servers.test.js
  - id: openwiki-source-74bf1786e945a3ac230b5eda
    resource: repo://tests/mysql-reconnect.test.js
  - id: openwiki-source-2ef2e325f77fe92fae6c9de4
    resource: repo://tests/mysql.test.js
  - id: openwiki-source-7329c62c037f90f714e8cba5
    resource: repo://tests/panel-env.test.js
  - id: openwiki-source-d1eebe3dab1883dac31296c9
    resource: repo://tests/panel-identity.test.js
  - id: openwiki-source-1225e75baf43a14232997634
    resource: repo://tests/panel-login.test.js
  - id: openwiki-source-aab2ac119f73d1a651428f79
    resource: repo://tests/panel-migration.test.js
  - id: openwiki-source-f988e1802ff7ea79fe115cef
    resource: repo://tests/preview.js
  - id: openwiki-source-d8d0039f782ba050267f2012
    resource: repo://tests/redeem.test.js
  - id: openwiki-source-483a2f8533cf61b0c6ced0c6
    resource: repo://tests/setup-env.test.js
  - id: openwiki-source-85fdd0f42f1f83377ba8b957
    resource: repo://tests/setup.test.js
  - id: openwiki-source-afb971ab49966d14a27bb568
    resource: repo://tests/visual-review.js
  - id: openwiki-source-3d3d5808278d87491f210c1a
    resource: repo://tests/wiki-status.test.js
generated: { by: "claude-code", at: "2027-01-01T16:20:46.269Z" }
---

# 安裝、開發驗收與 Wiki 維護

Dash 的執行入口是 `npm start`，需求為 Node.js 24 以上。應用直接提供 `public/` 的靜態前端，沒有前端編譯步驟。開發環境用 `npm ci` 安裝完整相依。正式部署可用 `npm ci --omit=dev`，保留 mysql2 等執行相依，略過 marked、OpenWiki、Playwright Core 與 TypeScript 這些文件、驗收與型別檢查工具。

## 安裝與環境設定

新站先建立 `dash` 帳號與 `/var/www/scresdash`，家目錄 `data/` 只有這個帳號能讀取，再依[安裝步驟](../../docs/setup/getting-started.md#取得-dash-並安裝依賴)下載並解壓。五行指令依序進入站點目錄、從 `releases/latest/download/dash.tar.gz` 下載正式版、直接解壓、執行 `npm ci --omit=dev`、以 `chown -R dash:dash .` 交給執行帳號。有一行出錯時要從 `curl` 重做：下載不完整時 `tar` 會報錯，但後面的 `npm ci` 仍可能成功。發布者簽章另列為選用步驟，在自己的電腦 clone 儲存庫後以 `release:verify` 驗證。指令不需要 GitHub token，因此只在儲存庫公開時能下載。既有站點走更新流程，也可保留 `/var/www/dash`。站長自己的圖片放在 `data/images/`，見[設定指南](../../docs/setup/configuration.md#使用自己的圖片)。

安裝相依後，在專案根目錄執行新站設定，再檢查結果。

```sh
npm ci
npm run setup
npm run setup:check
```

站長文件裡的指令一行只做一件事，全部以 root 執行，不加 `sudo`，不用 `bash -c` 包成腳本，也不加 `--silent`。下載、解壓與 `npm ci` 產生的檔案屬於 root，所以安裝與手動更新的最後一步是 `chown -R dash:dash .`。程式印出的下一步也是同樣的寫法。

`setup*`、`environment:*`、`db:init`、`admin*`、`login:rules*` 與 `api:keys` 的腳本一開始就呼叫 `scripts/service-account.js`。以 root 執行時，它在開啟任何檔案前改用安裝目錄擁有者的帳號，因此 `.env` 與資料庫不會變成 root 的檔案。目錄屬於 root 時維持 root，其他帳號讀不到 `.env` 時會結束並提示改用 root。以 `sudo -u dash` 執行的舊做法照常可用。新增站長用的指令時要一併呼叫，`tests/setup.test.js` 會檢查。

v1.0.0 與更早的版本沒有這個切換，仍要加上 `sudo -u dash`。另外，`npm run` 由 root 啟動，載入安裝目錄裡的程式後才切換帳號，而 `dash` 可以修改這些程式，取捨見[上線安全檢查](../../docs/setup/security.md#上線前必要項目)。

### 新站設定

`scripts/setup.js` 依序設定網站、Discord、資料庫與面板四個部分，訊息有正體中文與英文。

- 每完成一部分就儲存 `.env`。中途按 Ctrl+C 後重跑同一個指令，會略過已完成的部分。
- Discord 與資料庫的答案先由另一個程序執行 `scripts/setup-check.js --json`，以 Dash 實際使用的程式檢查；面板則使用[面板精靈](#面板帳號與資料遷移)的偵測。不正確時說明原因並重新詢問，通過才儲存。
- 外部服務的異常與設定錯誤分開處理。Discord 限流在 5 秒內會等待後重試，其他暫時失敗會說明讀不到的原因並重新詢問，不當成「沒有這個社群或身分組」。必要身分組每次回答都重新讀取清單，可輸入名稱或 ID；Bot 專用身分組與 `@everyone` 不會出現在成員身上，所以不能選。
- 新站設為正式模式並產生固定的 Session 金鑰，`LISTEN_HOST` 沿用 `.env.example` 的 `127.0.0.1`。已有的 `.env` 保留其他設定。
- 資料庫不存在或是空的就初始化，已有 Dash 資料時保留沿用。MySQL 裡還沒有該資料庫時，檢查會改連 `information_schema` 確認伺服器與帳號可用，再由設定建立資料庫，因此站長只需先建立帳號。有 `panel_binding` 而所有資料表都沒有任何一列時，視為上次建立到一半，會接著完成；只要有一列資料就不會初始化。8.0.19 之前的 MySQL、10.6 之前的 MariaDB，以及有資料表但不是完整 Dash 資料庫的資料庫會被拒絕。建立失敗時說明後可重新選擇。
- v1.1.1 與更早的版本拒絕所有 MariaDB，所以站長文件註明 MariaDB 要從 v1.2.0 開始使用。下一版改用其他版號時，要一起修改 README、`docs/SETUP.en.md` 與 `docs/setup/configuration.md`。

儲存期間持有 `.env.lock`，由 `scripts/env-file.js` 的 `withEnvLock()` 管理。這時收到 Ctrl+C、SIGTERM 或終端機關閉，會先完成動作並移除鎖定才結束；動作失敗時照常顯示原因，錯誤帶有 `stopped`，呼叫端不能再次詢問。需要在鎖定內執行其他程式時用非同步的 `spawn`，`spawnSync` 會讓訊號無法送達。

### 設定檢查與服務檔

`npm run setup:check` 列出四類設定，以及服務、網址、管理員、節點與 Egg 的狀態，未完成的項目附上指令或文件連結，文件連結開啟站點安裝的版本。它不修改任何設定，設定有錯時結束代碼是 1，還沒做完的步驟不算錯誤。Discord 或面板限流、逾時、5xx 時標示為暫時無法檢查（`?`），結束代碼仍是 0，結尾會提示稍後再檢查一次。連接埠上有其他程式回應時算錯誤。

`npm run setup:service` 依安裝目錄、目錄擁有者與執行中的 Node.js 產生 systemd 服務檔，存成 `data/dash.service`，並顯示內容與啟用指令。執行 Dash 的帳號不能改系統檔案，所以由 root 用 `cp` 複製到 `/etc/systemd/system/` 再啟用。安裝目錄屬於 root 時會拒絕產生，並提示先用 `chown` 交給執行帳號。檢查發現系統裡已有服務檔時，不會建議重新產生。

[網頁伺服器文件](../../docs/setup/webserver.md)依情況選 Nginx、Apache、Caddy 或 Cloudflare Tunnel，Tunnel 直接連到 `http://127.0.0.1:3000`，不需要網頁伺服器。Nginx 預設只接受 1 MB 的請求，要設定 `client_max_body_size 4m`，後台才能上傳到 4 MB 上限的外掛封包。

### 之後調整單一類別

`npm run environment:setup` 開啟分類選單，用來修改既有設定。也可直接執行 `environment:app`、`environment:discord`、`environment:links`、`environment:api`、`environment:update`、`environment:database` 或 `environment:defaults`。留空保留目前值，`-` 可清除可選欄位，在 Session 金鑰提示則會產生新金鑰。機密欄位隱藏輸入。設定需在最後確認後才儲存，每次只更新所選類別。分類精靈只核對格式，不連線確認，儲存後用 `setup:check` 檢查。

`environment:discord` 的最後三題是登入規則：是否要求加入社群、是否自動加入社群、是否要求條款身分組。答 `y` 或 `n` 會固定開關，`-` 恢復由社群 ID、Bot Token 與身分組 ID 推算。後台儲存的規則優先於這三項。判斷方式見[登入規則](../workflows/identity-and-panel-accounts.md#登入規則)，操作說明見[設定指南](../../docs/setup/configuration.md#登入規則)。

`npm run environment:init` 在 `.env` 不存在時套用範例值並產生固定的隨機 Session 金鑰。明確傳入 `--force` 會整份重設。程序環境值優先於 `.env`，真實密鑰與資料庫不應加入 Git 或 Wiki。

本機測試可使用 development 模式。正式環境需要 `NODE_ENV=production`、關閉的 `ALLOW_DEV_LOGIN`、公開 HTTPS `APP_URL`、固定長隨機 `SESSION_SECRET`、Discord OAuth 與面板的 Application API URL／key，新站設定會一次處理。既有站點以 `npm run environment:panel` 精靈更換面板設定。公開網址本身不會設定反向代理；production cookie 使用 Secure，需要正確的 HTTPS 入口。

`SESSION_SECRET` 缺省時每次啟動會隨機生成，影響 session 驗證與待確認面板憑證解密。面板 URL 或 key 不完整時，非正式環境使用 mock mode，正式環境拒絕建立伺服器；「HTTP 能啟動」不是正式面板可用的證明。

`npm run environment:database` 可選 SQLite 或 MySQL，MariaDB 也選 MySQL，設定同樣是 `DATABASE_DRIVER=mysql` 與 `MYSQL_*`。前者詢問檔案路徑，後者詢問主機、埠、資料庫、使用者、隱藏的密碼、TLS 與連線數（`MYSQL_POOL_SIZE`，預設 10，範圍 1–100）。最後預設略過初始化，只儲存 `.env`。搬遷或匯入好了就選否，Dash 下次啟動會檢查既有 schema 與面板綁定。明確選是會執行 `db:init`，亦可日後獨立執行。

站長在設定前先用 root 執行 `mysql` 開啟主控台，再建立 `dash` 帳號，兩種資料庫的指令相同。[資料庫步驟](../../docs/setup/configuration.md#mysql)依畫面結果說明：已有資料庫就沿用；找不到指令時，面板用 Docker 架設的主機改選 SQLite，其他主機以 `apt install -y --no-remove mariadb-server` 安裝。不要改成安裝 `mysql-server`，它會移除主機上的 MariaDB，讓面板停擺。程式內部的差異見[MySQL 與 MariaDB 的差異](../architecture/runtime-and-data.md#mysql-與-mariadb-的差異)。

MySQL 主機是 `localhost`、`127.0.0.0/8` 或 `::1` 且未開 TLS 時，Dash 會允許向 MySQL 取得驗證公鑰，因此本機 MySQL 8 在首次登入與 MySQL 重啟後都能連線，不必自備憑證。遠端連線必須使用 TLS；遠端未開 TLS 時出現 `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`，請依 [MySQL 設定](../../docs/setup/configuration.md#mysql) 啟用 TLS 並核對主機名稱與憑證。所有 MySQL 連線選項都由 `src/database/mysqlOptions.js` 產生，Dash 程序內由 `src/database/mysql.js` 以 mysql2 的 Promise API 連線，測試 fixture 也使用同一組選項。

Dash 最多同時開 `MYSQL_POOL_SIZE` 條 MySQL 連線，讀取可以同時進行，寫入交易仍依序執行。MySQL 的 `max_connections` 較小或多個服務共用同一台 MySQL 時，可調低這個值，見[資料層 API 與交易](../architecture/runtime-and-data.md#資料層-api-與交易)。

MySQL 或 MariaDB 和 Dash 在同一台主機時，`setup:service` 產生的服務檔會在 `Wants=` 與 `After=` 加上 `mysql.service`，兩種資料庫都用這個名稱。不要用 `Requires=`，否則 MySQL 套件更新時會連 Dash 一起停止，而且不會自動恢復。MySQL 重開後，Dash 在下一個請求[自動重連](../architecture/runtime-and-data.md#mysql-斷線後的重連)。設定見[系統服務](../../docs/setup/service.md)。

預設 SQLite 路徑是 `data/dash.sqlite`。舊有 SQLite 設定缺少 `DATABASE_AUTO_INIT` 時沿用自動初始化。完整步驟見 [建置指南](../../docs/SETUP.md)。

## 啟動後確認

啟動訊息會列出站點與 provider、port、模式、APP_URL、資料庫種類、OAuth 設定、登入規則與來源（`Sign-in rules`），以及背景執行的 Discord 設定檢查與面板連線測試。核對模式、網址與登入規則後，仍需以瀏覽器驗證登入、管理員連線測試、節點與 Egg 同步及主要功能。npm 顯示的套件名稱／版本來自 `package.json`；動態站點名稱在 `[Dash] Service:` 行。

會員操作依 Discord ID 限流，詳見 [HTTP 請求與限流](../architecture/http-requests.md)。限流計數與同一會員的請求排隊都在程序記憶體內，正式環境以單一程序執行 Dash。部署時另依[安全設定](../../docs/setup/security.md)檢查反向代理及來源流量。

## 管理員命令

使用 `npm run admin` 開啟 **Dash Admin**，可新增、移除、列出管理員或查詢使用者權限。新增時列出最新加入、還不是管理員的會員（最多九位），可直接輸入編號。輸入無效的 Discord ID，可在原提示重試，留空則回到選單。權限變更和操作日誌一起提交。`npm run admin:list` 列出所有管理員的 Discord ID 與顯示名稱。部署腳本可沿用 `admin:promote`、`admin:demote` 和 `admin:status`，各自帶入 Discord ID。站長版說明在[首次登入與驗收](../../docs/setup/first-login.md#之後新增或移除管理員)。

## 無法登入時的主機指令

登入規則對管理員同樣有效。Bot 失效等情況讓所有人都無法登入時，在 Dash 目錄以執行服務的帳號使用以下指令，三種資料庫都適用。

| 指令 | 作用 |
| --- | --- |
| `npm run login:rules` | 顯示目前的規則與來源 |
| `npm run login:rules:open` | 關閉全部檢查，任何 Discord 帳號都能登入，修好後應盡快重新開啟 |
| `npm run login:rules:env` | 清除後台儲存的值，恢復沿用 `.env` |

`scripts/login-rules.js` 直接寫入資料庫，執行中的 Dash 在下次登入就採用，不需重新啟動。它讀取的是檔案目前的 `.env`，執行中的 Dash 用的是啟動時的內容，所以修改 `.env` 後仍要重新啟動。主機指令不寫入面板日誌，變更前後的規則顯示在終端機。

## 檢查與測試

```sh
npm run check
npm run typecheck
npm test
npm run check:docs
git diff --check
```

`check` 驗證 JS、JSON 與兩個內建語言包的合約。`typecheck` 以 TypeScript 檢查第一行有 `// @ts-check` 的前端模組，不輸出檔案，見[型別檢查](../development/frontend-and-locales.md#型別檢查)。`test` 使用 Node test runner 執行 `tests/*.test.js`。`check:docs` 執行 `scripts/check-doc-links.js`，以 marked 解析 Git 追蹤及未被忽略的 Markdown，確認相對連結與圖片指向的檔案或目錄存在，連結帶錨點時也確認目標 Markdown 有該標題。README 等檔案以完整網址連到目前版本標籤的 `blob`、`raw`、`tree` 連結同樣對照本機檔案。文件、程式與設定檔裡連到本儲存庫檔案的網址只能指向目前版本的標籤，連到 `main` 或版號沒跟上都會失敗；`docs/` 可以引用舊版標籤，程式用 `v${version}` 組成的網址也可以。其他外部網址與以 `/` 開頭的路徑不檢查。規則檔、代理設定、程式與設定檔的文字裡寫到的 `docs/`、`contributing/`、`openwiki/` Markdown 路徑也要存在，避免搬動文件後 agent 找不到檔案；生成的 wiki、各版說明、測試與第三方檔案不做這項文字檢查。英文建置指南 `docs/SETUP.en.md` 的每一行指令與設定範例也要出現在中文建置文件，所以修改安裝指令時兩種語言要一起改。有缺失時列出檔案、連結與原因，並以非零結束碼結束。

### 貢獻流程與 CI

[貢獻指南](../../CONTRIBUTING.md)以外部貢獻者為主：先 fork 並 clone 自己的 fork，有寫入權限的人可以直接 clone 原始儲存庫，再開分支、以 `npm run ui:preview` 在隔離資料上預覽（埠號 3110 被占用時加上 `--port 0`），送出前執行上面五項檢查；受本機環境限制時需記錄實際跑過的項目與原因。修改設定、操作或 API 契約時同步更新人工文件，OpenWiki 生成頁與 Claims 則在合併到 `main` 後由負責的本機 agent 依影響更新。PR 依 [PR 範本](../../.github/pull_request_template.md)說明變更目的與範圍、驗證結果及審查重點，UI 變更另附路由、角色、尺寸與畫面。問題回報與功能建議使用 `.github/ISSUE_TEMPLATE/` 的表單，安全漏洞改走私下回報。

`.github/workflows/ci.yml` 在開往 `main` 的 PR 與 `main` 推送時，以 Node.js 24 依序執行 `npm ci`、`npm run check`、`npm run typecheck`、`npm test` 與 `npm run check:docs`，工作流權限只有 `contents: read`。最後再用 `git archive` 取出發布封包的內容，執行 `npm ci --omit=dev` 與 `npm test`。封包沒有 `docs/`、`contributing/`、開發用腳本與開發相依，所以讀取這些檔案的測試要在檔案不存在時略過，否則這一步會失敗。同一個 PR 有新提交時取消舊的執行，`main` 的每個提交都會跑完。這些測試使用內建的隔離 SQLite。另外兩組工作在真實的資料庫上執行：「自動測試」以 `DASH_TEST_MYSQL=1` 在 `mysql:8.4`、`mariadb:10.6` 與 `mariadb:11.8` 各跑一次 `npm test`，「全新 MySQL 8 安裝」與「全新 MariaDB 安裝」執行下述的安裝檢查。真實 Discord／託管面板與視覺驗收不在 CI 中，需依影響另行記錄。

`.github/dependabot.yml` 每月檢查 npm 與 GitHub Actions 的更新，只開合併成組的 PR。`openwiki` 不在自動更新內，因為 wiki 由同一版產生與檢查，升級時要一起重跑。

| 測試 | 主要保護的行為 |
| --- | --- |
| `api.test.js` | 外掛安裝與啟用、主題救援、語言包、API key、scopes、HTTP 邊界、限流、重試、rollback、OpenAPI |
| `login-rules.test.js` | 登入規則的純判斷：自動推算、明確開關、後台儲存值優先、無法執行的組合、拒絕原因與儲存的旗標 |
| `discord-login.test.js` | 以模擬的 Discord 走完登入：三個開關、要求的 scope、自動加入、規則無法執行、Discord 檢查與快取、後台儲存的權限與確認、主機指令 |
| `login-rules-upgrade.test.js` | 舊資料庫缺少規則欄位時拒絕啟動，`db:init` 補上空欄位並保留設定 |
| `discord.test.js` | Bot API 的成員查詢、錯誤分類、防護頁與不完整的回應不算答案、錯誤訊息不含 token、OAuth scope |
| `panel-login.test.js` | 首次與回訪登入、憑證交付與重設、root 管理員的唯讀綁定和帳號提醒、兩種面板的 Discord 使用者名稱與撞名後綴、孤立伺服器擁有者比對 |
| `panel-identity.test.js` | 面板 username 候選與備用名稱、保留既有名稱、更新判斷、root 管理員建議、Discord 使用者名稱正規化 |
| `panel-provider.test.js` | Pelican 帳號與撞名備用名稱、Pterodactyl 1.x 與 2.0 的 Egg 清單與後台網址、在選定節點挑 allocation、節點已滿或沒有 allocation 的拒絕、build payload |
| `panel-binding.test.js` | 已綁定 Pterodactyl ID 不可靜默切成 Pelican |
| `panel-migration.test.js` | 面板偵測、互動確認、唯讀預檢、舊 schema 與 `db:init` 補欄位、UUID／owner、撞名備用名稱與拒絕、root 管理員唯讀重綁、備份與重試、限流時等待 |
| `panel-env.test.js`、`panel-prompts.test.js` | 共用設定重啟載入、舊設定相容、金鑰不回顯及取消 |
| `setup.test.js` | 新站設定從頭走完、中斷後接續、錯誤答案重新詢問、Discord 與面板限流或中斷、沿用或接續資料庫、`setup:check` 的結果與文件連結、服務檔內容、訊息都有中文翻譯 |
| `site-defaults.test.js` | 舊設定檔留下的範例連結、沒有設定時的監聽位址與示範登入、示範內容只建立一次、`APP_URL` 與連接埠錯誤的說明 |
| `setup-env.test.js` | 分類欄位覆蓋、固定 Session 金鑰、保留其他欄位及取消／衝突處理、儲存途中的停止訊號 |
| `branding-settings.test.js` | 品牌路徑與不再隨附的圖片只遷移一次、自訂路徑保留、隨附圖片清單，以及何時顯示站名或圖片標誌 |
| `site-images.test.js` | `/images/` 只提供 `data/images/` 的圖片，讀不到 `data/` 的其他檔案 |
| `site-brand.test.js` | 首頁標題、圖示與載入畫面依站點設定、主題檔案的內容雜湊與載入順序 |
| `extend-theme.test.js` | 外部主題只改一部分時沿用 SpeedCloud 的其餘內容 |
| `theme-recovery.test.js` | 主題的繪製函式失敗時改用 SpeedCloud，頁面內容仍在 |
| `update.test.js` | 封包、簽章、試啟動、維護及回退 |
| `member-servers.test.js` | 會員只能刪除自己的伺服器，不能解除或以換類型繞過管理員設定的暫停；調整資源與建立伺服器依比例扣款，價格不符時不扣款；同一會員的請求依序處理，排隊期間被停權就不執行 |
| `redeem.test.js` | 兌換後入帳、日誌與回應的數量一致，日誌說明能解析回獲得內容，舊紀錄不猜測數量 |
| `logout.test.js` | 登出需要 POST 與 CSRF token、GET 不登出、跨站 POST 不清除 cookie |
| `db-transaction.test.js` | 交易提交與回復、savepoint、交易輪流執行、`await` 後仍在同一交易、只能經 `transaction()` 開始或結束交易 |
| `mysql-reconnect.test.js` | MySQL 斷線後哪些指令會重做一次、寫入不重送、交易整筆失敗、連線池讓讀取不必等交易，以及每條 MariaDB 連線都調整成和 MySQL 相同的行為 |
| `html-template.test.js` | 前端 `html` 樣板的跳脫、原樣插入、空值與字串轉換 |
| `wiki-status.test.js` | 變更基準、忽略規則、跨 worktree 中斷偵測、未提交 Wiki 的提示、引用檢查與發版檢查 |

相關測試使用臨時 SQLite、環境覆寫與模擬上游。API、面板登入、MySQL 初始化及備份還原可用 `DASH_TEST_MYSQL=1` 對隔離的 MySQL 或 MariaDB 驗證；HTTP 測試會建立 localhost listener。若執行環境封鎖本機連線而出現 `connect EACCES 127.0.0.1`，應先處理執行權限，再判讀為產品失敗。這些測試不會驗證 live Discord、live hosting panel、公開網路或完整瀏覽器排版。

### 全新 MySQL 8 安裝檢查

`npm run release:check-install` 執行 `scripts/check-fresh-install.js`，確認新站照文件裝得起來。MySQL 8 會記住登入過的帳號並略過部分驗證，沿用舊帳號測不出第一次連線的問題，所以每次都用全新的容器與帳號，預設是 `mysql:8.4`，加上 `--image mariadb:11.8` 可改測 MariaDB。

1. CI 會從 `HEAD` 打包、列印 SHA-256，再以 `--archive` 指定該封包，供發布者比對。手動執行時預設從目前的 `HEAD` 打包，也可用 `--ref <標籤或提交>` 或 `--archive <dash.tar.gz>` 指定，再執行 `npm ci --omit=dev`。
2. 執行 `docs/setup/configuration.md` 裡「MySQL」標題下第一段 SQL 的帳號建立指令。標題或指令改變時檢查會失敗，提醒同步調整腳本。
3. 寫入站點自己的 `.env`、執行 `db:init` 並啟動 Dash。
4. 重開資料庫兩次，確認重開後的第一個寫入與第一個讀取都成功，且原本的 session 仍在。

只支援 Linux，需要 Docker、Git、tar 與 npm。結束、失敗或被中斷時都會刪除容器與暫存目錄，不碰現有的 `.env`、資料庫與服務。

### 發布前升級檢查

`npm run release:check-upgrade -- --archive <dash.tar.gz>` 執行 `scripts/check-upgrade.js`，在發布前確認既有站點能更新到簽好的封包。封包旁要有 `dash.tar.gz.sig`。`--from` 預設下載 GitHub 上最新的正式版，`--database` 預設 SQLite 與 MySQL 都測，還不含 MariaDB，因為 v1.1.1 以前的版本不支援，無法當作更新的起點。

1. 解壓上一版、安裝相依套件、建立資料庫與測試資料，再用 `setup:service` 產生的服務檔由 systemd 啟動。
2. 用管理員的登入工作階段呼叫後台更新按鈕使用的 API，讓上一版自己下載、驗證、備份、替換並重新啟動。`scripts/local-release-source.js` 以 `--require` 載入，只取代 GitHub 對正確儲存庫、版本標籤與資產的回應，其他位址回 404。
3. 確認更新狀態、版本、systemd 剛好重啟一次、登入狀態、`.env`、會員與伺服器資料，以及備份的 `.env` 和資料庫內容。
4. 上一版的更新器負責下載、備份與替換，新版的更新器要到下一次更新才會用到，所以再用測試金鑰簽一個版號更高的相同封包，由新版更新過去。

需要 Linux、systemd、root 權限、tar 與 npm，測 MySQL 時還需要 Docker。正常結束、失敗或被中斷時都會刪除暫時的服務、容器與檔案，沒有清理完成就以失敗結束。它沒有在瀏覽器點按鈕，也沒有涵蓋從 GitHub 實際下載。發布封包不含這支檢查，要在完整的 Git checkout 執行。

## 文件放在哪裡

文件依讀者分開，位置表在 [AGENTS.md](../../AGENTS.md#文件位置)。

| 位置 | 內容 |
| --- | --- |
| [docs/](../../docs/README.md) | 站長的建置、更新、遷移與安全文件，以及套件作者的外掛、主題與 Dash API。網址已隨版本發布，不搬動也不更名 |
| [contributing/](../../contributing/README.md) | 開發者、發布者與 agent 的架構筆記、發布流程、OpenWiki 指南與 AI 工作流，另有新舊路徑的[搬移對照](../../contributing/README.md#搬移對照) |
| 根目錄 | `AGENTS.md`、`CONTRIBUTING.md`、`DESIGN.md`，工具與 GitHub 從這裡讀取 |
| `notes/` | 未定案的規劃與筆記，只在擁有者電腦的主資料夾，由 `.gitignore` 與 `.openwikiignore` 排除 |

記憶、聊天紀錄或舊版說明裡的路徑可能已過期。找不到檔案時先查搬移對照，再用 `git ls-files "*.md"` 找檔名，不要在舊位置重建檔案。搬動文件時，在同一次變更更新目錄頁、搬移對照與引用，再執行 `npm run check:docs`。

`README.md` 只說明用途、適用條件與開始方式，中文在上、英文在下，細節放在 `docs/`。部署封包含 README，但不含 `docs/` 與 `contributing/`，所以 README 連到它們時使用完整的 GitHub 網址，並指向目前版本的標籤。

## AI 開發工作流與視覺驗收

先看 [AGENTS.md](../../AGENTS.md#專案共同開發與驗收) 和[工作流程與驗收表](../../contributing/ai/workflow.md)，依影響範圍決定驗證深度。介面任務先確認路由、區域、身分與使用者目標，再對照[分區設計規範](../../DESIGN.md#分區設計規範)及同區頁面。只要求評估時交付發現與取捨，開發任務則實作、重走操作並修正範圍內的阻擋問題。

- **L1、L2** 由主代理處理局部或一般任務。**L3** 遇到實質設計取捨時請 `ui_designer` 分析，複雜介面完成後由 `ui_reviewer` 獨立檢查。**L4** 分階段委派與驗收。跨模組資料或權限異動可請 `code_reviewer` 檢查。改變發布、CI、安裝、更新或還原的實際行為時，進入 `main` 前先請 `code_reviewer` 審查，站長照著執行的指令也算在內，純文字修正與只換版號除外。主代理負責整合，分工限一層、同時最多兩位協作者。缺少角色工具時依相同標準自審並註明限制。
- **設計與驗收** 分別使用 `scresdash-design`、`scresdash-visual-review`。前者處理設計取捨與已確認的長期偏好，後者檢查實際渲染、互動和回歸。兩個 Skill 和三個角色隨 Git 提供。設定、用量與排錯見[操作指南](../../contributing/ai/guide.md)。
- **瀏覽器收尾** 用擁有者的瀏覽器完成工作後，agent 在回報前刪除自己建立的分頁群組，不動擁有者或其他 agent 的分頁。無法刪除或確認時，在回報列出群組名稱，見 [AGENTS.md](../../AGENTS.md#瀏覽器收尾)。
- **交接檔** 根目錄的 `HANDOFF.md` 是本機交接檔，由 `.gitignore` 與 `.openwikiignore` 排除，不提交也不是 Wiki 來源。依 [AGENTS.md](../../AGENTS.md#交接檔)，agent 在日常任務中忽略它，只在擁有者明確要求交接時讀取或撰寫，內容分列待辦、已驗證、未驗證，以及流程例外與原因；內容與 Git、原始碼或當次指示不符時以後者為準。

### 隔離預覽與截圖

在開發環境以本機瀏覽器重跑代表頁。以下以相同尺寸對照個人日誌和全站日誌。

```sh
npm run ui:audit -- --role user --route /logs --viewport 1440x900 --viewport 390x844
npm run ui:audit -- --role admin --route /admin/logs --viewport 1440x900 --viewport 390x844
```

需要手動操作時執行 `npm run ui:preview -- --role admin --port 0`，開啟輸出的本機登入網址，結束時按 Ctrl+C。可改用 `--role user`。預覽在暫存目錄載入獨立設定，以合成帳號、SQLite、獨立外掛目錄、站點圖片資料夾和隨機 session 密鑰執行 Dash，只監聽 `127.0.0.1`。不需站點的 `.env` 或正式服務帳號。

`ui:audit` 用 Playwright Core 啟動瀏覽器，限制請求至預覽來源，核對登入角色和初始路由。可用 `--click` 與 `--wait-for` 重播操作。帶點擊的每個情境會建立新的預覽和瀏覽器工作階段。檢查 `tmp/visual-review/capture-*/` 中的 PNG、ARIA 快照和 `report.json`。換頁時被瀏覽器取消的下載（`net::ERR_ABORTED`）不列入錯誤。指令成功只代表擷取完成且沒有記錄到錯誤，仍須親自看圖並驗證操作。修改前後固定資料、主題、角色和尺寸，跨區元件分區驗收。

## 面板帳號與資料遷移

設定精靈的 Node 程序會略過 SQLite 的實驗功能警告，讓輸入提示保持完整。

新站由 `npm run setup` 連接面板，不必另外執行。既有站切換前先完成託管面板本身的遷移，再執行 `npm run environment:panel`，輸入網址與隱藏 Application API Key。精靈偵測實際 provider，只在 Pterodactyl 核對 Location（只有一個且沒有存過其他值時直接使用），兩種面板都詢問安裝完成後啟動選項，再核對 Discord 身分及 server UUID／owner。網址或金鑰不正確時說明原因並重新詢問。網址、Location 與啟動選項的括號會顯示目前值，API Key 以遮罩顯示；留空保留原值，另改網址也不會清空留白金鑰，所以換到另一套面板時要輸入新金鑰，見[託管面板整合](../integrations/hosting-panels.md)。原 Location 在目標面板不存在時需重新選擇，不會自動換成其他 ID。

預檢通過後，確認已停止全部 Dash 程序，最後回答 yes 才套用。`--dry-run` 不寫入；無人值守須明確 `--non-interactive`，未加 `--apply` 只預覽。API key 可由 `--key-env` 指定環境變數名稱，避免將金鑰直接放在參數。

套用前先備份原始 `.env`。SQLite 在資料庫旁的 `backups/panel-<timestamp>-<random>/` 產生 `dash.sqlite`，MySQL 在專案的 `data/backups/` 下產生 `dash.sql`。最後僅替換面板設定為共用 PANEL_* 欄位，移除舊前綴和重複賦值，保留其他設定。PANEL_DEFAULT_LOCATION_ID 只為 Pterodactyl 保存，執行時由 PANEL_PROVIDER 決定需要哪些資訊。舊設定仍可相容讀取，程序環境覆寫也需同步更新。

工具不改密碼、代幣及配額；binding 改變時清空舊目錄與 sessions／待確認憑證，重啟後須重新同步及檢查目錄。取消或預檢失敗不提前寫檔；套用中失敗可能留下遠端部分更新，本地交易回復後可重試。資料庫已提交而 `.env` 替換失敗時需保持停止並對齊設定或還原。詳見 [面板設定與遷移指南](../../docs/PANEL-MIGRATION.md)。

## 發布、更新與回復

Dash 的 [Git 工作約定](../../AGENTS.md#git-workflow-for-dash) 適用於每個 Dash 對話。變更完成並驗證後提交及推送。獨立新功能先開分支，驗證後將功能分支推送，再合回並推送 `main`。PR 合併後 GitHub 會刪除遠端分支，確認內容都在 `origin/main` 後，再刪除本機分支與這次任務的 worktree；還有未合併內容或屬於其他工作階段的分支要保留並回報。有適合的發布內容時，先告知建議版號與原因，收到發布指示後從最新的 `main` 開發布分支並送 PR。即使只有版號及版本說明也不可直接推到 `main`。PR 通過並合併後，等 `main` 上合併結果的檢查全部通過，再於該提交建立標籤並依流程發布。

目前版本以 `package.json` 為準，各版的變更寫在 [docs/releases/](../../docs/releases/)。發布者在調整版號前執行 `npm run wiki:status -- --strict`，補齊後再依[發布流程](../../contributing/PUBLISHING.md)從標籤打包。部署封包排除開發工具設定、`docs/`、`contributing/` 與 Wiki。簽署前封包須通過[全新安裝檢查](#全新-mysql-8-安裝檢查)，簽署後、發布前須通過[發布前升級檢查](#發布前升級檢查)。發布時附上 `dash.tar.gz`、`dash.tar.gz.sig` 與 `dash.tar.gz.sha256`。v0.7.0 及更早版本須手動更新到支援新格式的版本一次。簽署時的 Wiki 提醒不會阻止簽署。詳見[一鍵更新與發版簽章](one-click-update.md)。

手動更新到加入登入規則的版本時，MySQL、MariaDB 站與 `DATABASE_AUTO_INIT=false` 的 SQLite 站要在啟動新版前執行 `npm run db:init`，否則啟動會因 schema 過舊而停止。一鍵更新會自動執行。還原到不支援後台登入規則的版本時，舊版只讀 `.env`，要先確認其中的登入設定符合需要。

手動更新的指令在[版本安裝與更新](../../docs/RELEASE.md#後續版本更新)，所有站點都用 `curl` 下載封包，早期用 `git clone` 安裝的站點步驟相同。停站後複製整個安裝目錄作為備份，再原地解壓新版，`.env` 與 `data/` 會保留，步驟見[一鍵更新與發版簽章](one-click-update.md#失敗時如何處理)。MySQL、MariaDB 與放在安裝目錄以外的 SQLite 要另外備份，SQLite 連同當時存在的 WAL／SHM 檔。`db:init` 除了補欄位，也會清理過期日誌、已刪除伺服器的紀錄與孤立的兌換紀錄。換回備份的資料夾只會還原放在裡面的 SQLite，其他資料庫與外置 SQLite 要用備份還原。不要只改 provider／URL 當作面板遷移。

## 安裝與使用 OpenWiki

```sh
npm ci
npm run wiki:setup
```

OpenWiki 0.9.0 固定在 devDependencies 與 lockfile；setup script 使用該版本的官方 installer，依序以專案範圍安裝 Codex 與 Claude Code 兩個整合。Codex 使用 `.agents/skills/openwiki/` 和 `.codex/config.toml`，Claude Code 使用 `.claude/skills/openwiki/` 和 `.mcp.json`。兩者的 MCP 都以 `npx --no-install openwiki mcp --host <codex|claude>` 啟動本機套件，不依賴全域安裝；原生 Windows 上的 Claude Code 項目改經 `cmd /c` 執行 `npx`。重跑 setup 時已安裝的整合會回報 already installed。安裝後在此儲存庫重新開啟 Codex 或 Claude Code 才會載入，Claude Code 首次使用專案 MCP 需核准。正式服務若只需應用，可省略 devDependencies。

Git 忽略安裝器產生的 `.agents/skills/openwiki/`、`.codex/config.toml`、`.claude/skills/openwiki/` 與 `.mcp.json`，`.openwikiignore` 也把 `.claude/` 和 `.mcp.json` 排除在 Wiki 來源外。新 checkout 要用 MCP 才需執行 `wiki:setup`，直接讀取 Wiki Markdown 不需安裝。提交時保留 Wiki 頁面、Claims、page manifest 與完成 metadata，讓其他 checkout 能延續證據基準；附件、`HANDOFF.md`、`notes/`、`tmp/`、`dist/` 與活動中的 `openwiki/.run.json` 不提交。

在 Codex 或 Claude Code 要求「依目前原始碼與測試更新此專案的 OpenWiki，使用繁體中文 zh-TW」。兩者走同一套 OpenWiki 生命週期，更新同一份頁面、Claims 與 page manifest，任一方都能接續另一方上次的結果；完成 metadata 會記錄由哪個 host 完成。整合由目前 coding-agent session 研究與寫作，OpenWiki 管理頁面佇列、Claims、證據版本、索引與完成狀態，不需要另外提供模型 key。檢索時可詢問具體問題，讓 `openwiki_search` 找到段落，再以 `openwiki_read` 讀取必要內容並核對 source。

不要直接修改 `.claims`、`.run.json`、manifest、生成索引或 provenance。先確認工作流或程式來源已定稿，再經 OpenWiki 的頁面佇列逐頁核對來源並完成更新。設計決策集中維護在 `DESIGN.md`，Wiki 保留摘要與入口。`.openwikiignore` 排除真實環境檔、資料、附件、暫存與相依套件，並允許 `.env.example`。文件描述程式，不認證真實站點狀態。

## 跨模型先讀 Wiki

儲存庫的 `AGENTS.md` 要求每個 coding agent 在專案任務開始時，先讀 `openwiki/quickstart.md`，再讀與任務相關的主題，之後才進行專案分析、規劃、回答或修改。內容在 context reset 後已不在上下文時，需重新讀取。這是模型廠商無關的專案規則，放在 OpenWiki managed markers 之外，並明確優先於其預設「需要時才檢索」的載入方式。

Codex、Cursor、OpenCode 等支援 `AGENTS.md` 的工具使用共用入口；`CLAUDE.md` 與 `GEMINI.md` 透過各自支援的 import 語法載入它，Copilot 則有 `.github/copilot-instructions.md` 指向共用規則與快速導覽。這些小檔案需要隨儲存庫提交，與前述被忽略的本機 Skill／MCP 安裝設定不同。

沒有 MCP、沒有安裝 npm 套件或沒有模型 API key 時，仍可直接讀 Markdown。`wiki:setup` 只為 Codex 與 Claude Code 安裝 OpenWiki MCP，沒有涵蓋其他工具，也不能控制沒有檔案存取的聊天介面或關閉專案指令的客戶端。新會話應確認工具載入指令，再請模型指出實際讀過的頁面；目前已驗證設定檔、引用路徑與 OpenWiki 更新保留規則，沒有對每個廠商客戶端逐一做 live 測試。

Wiki 是參考資料；重要行為仍需核對目前原始碼與測試。Wiki 不可用時應明確回報並改查 source/docs，不應聲稱已讀或自行生成新的 Wiki。工具對照與官方文件連結見 [OpenWiki 使用說明](../../contributing/OPENWIKI.md#read-first-in-any-coding-agent)。

## 視覺化與 main 合併後更新

`npm run wiki:visualize` 啟動本機互動圖譜和閱讀器；以它輸出的 URL 開啟。`npm run wiki:export` 輸出靜態版本到 Git 忽略的 `dist/openwiki/`，不會自動發布。

每次任務先讀快速導覽和相關頁面，再執行 `npm run wiki:status`。指令只讀本機紀錄與檔案，不呼叫模型。依[專案規則](../../AGENTS.md#openwiki-維護)，合併後若舊說明會誤導下一位開發者，當次負責的 agent 應主動更新。小改動會從上一個完成基準累積，最早未涵蓋的提交滿七天才提醒。

| 狀態 | 如何處理 |
| --- | --- |
| 已同步 | 核對完成語言和基準，純 Wiki 提交不會再次觸發內容更新。 |
| 有累積變更 | 核對受影響頁面與新檔。引用的檔案有變動只代表需要檢查，新增功能也可能還沒有 Claim。 |
| 更新中斷 | 若有其他工作階段仍在寫入，先等待。停止後回原 worktree 接續，保留已提交給 OpenWiki 的頁面。 |
| 無法判斷 | 檢查 metadata、Git 歷史及相依套件。 |

指令也用 OpenWiki 自己的方式逐筆檢查 Claims 的引用，和上表的狀態分開回報。OpenWiki 依檔案的原始位元組計算雜湊，所以換行不同也會被它當成改變：

| 引用 | 如何處理 |
| --- | --- |
| 有效 | 引用的內容和寫入時相同。 |
| 只有換行不同 | 內容相同，不擋 `--strict`，但不要在這個 checkout 更新 Wiki，改用全新的 worktree。 |
| 失效 | 內容已改變或找不到。先讀過來源查明原因，再更正文字或行號，不得只為了通過檢查而擴大引用範圍。 |
| 無法檢查 | 沒有安裝 OpenWiki、內部 API 已改變，或頁面和引用紀錄對不上。 |

一般模式提供資訊，一律以 0 結束。`--strict` 要求已同步、引用沒有失效且能夠檢查、工作樹乾淨且已安裝 OpenWiki，任何未提交的變更都會擋下，包括剛生成、還沒提交的 `openwiki/` 檔案，用於推送 Wiki 前與發版前。剛更新完時，一般模式不會因這些檔案判成無法判斷，而是列出 `openwiki/` 待提交的檔案數，提示先只提交 `openwiki/` 再跑 `--strict`，這時「可在此更新」為否。缺少套件時 Git 只能提供近似統計。

開始新一輪前先 `git fetch origin`，在乾淨且與 origin/main 同步的主目錄或專用 worktree 執行。主目錄要在 `wiki:status` 回報「可在此更新：是」時才能用，有檔案的換行和引用不同時會回報否。一次只由一個 agent 更新。缺少整合或無法安全執行時，交付時回報「Wiki：待更新」及受影響頁面。更新完成後依序處理：

1. 執行 `npm run check:docs` 與 `git diff --check`，確認 Git 差異只在 `openwiki/`。
2. 只提交 `openwiki/`，訊息註明來源提交，例如 `更新 OpenWiki 知識庫（來源 abc1234）`。
3. 對這個提交執行 `npm run wiki:status -- --strict`，通過才推送 `main`。專用 worktree 以 `git push origin HEAD:main` 推送，之後即可移除。

不要為了確認 noop 重跑 update。即使結果是 noop，它也會改寫 `.last-update.json` 與 `.page-manifest.json` 的時間戳，確認狀態用 `wiki:status` 即可。

推送時若上游只改程式，將 Wiki 提交移到最新 main 後重新檢查累積變更。兩邊都改 Wiki 時先備份，依基準的祖先關係保留完整的一套生成資料，再增量補齊。操作見 [OpenWiki 指南](../../contributing/OPENWIKI.md#keeping-the-wiki-current)。

相關主題：[快速導覽](../quickstart.md)、[面板](../integrations/hosting-panels.md)、[Dash API](../integrations/dash-api.md)、[前端多語言](../development/frontend-and-locales.md)。
