---
type: overview
title: SCResDash 專案快速導覽
description: 按任務查找開發入口、會員與管理員分區設計、AI 工作流與視覺驗收，以及身分、面板與資料邊界。
tags: [overview, quickstart, architecture, navigation, design, workflow]
verified:
  - by: openwiki/0.9.0
    at: 2027-01-01T16:20:46.269Z
sources:
  - id: openwiki-source-5f54d12d1c36eab1c81a9b6d
    resource: repo://.github/copilot-instructions.md
  - id: openwiki-source-164e2da859b5277df81c7d94
    resource: repo://.github/workflows/ci.yml
  - id: openwiki-source-ea70eb6c045047448e446296
    resource: repo://.gitignore
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-a2371d6362e5db4bc834ad03
    resource: repo://CLAUDE.md
  - id: openwiki-source-f317ee207e1653d2033c81a4
    resource: repo://CONTRIBUTING.md
  - id: openwiki-source-3ea662463cfc9f980e930a0e
    resource: repo://contributing/ai/workflow.md
  - id: openwiki-source-45ba638bcacd662ebc8941cf
    resource: repo://contributing/OPENWIKI.md
  - id: openwiki-source-543ef4ed357f3e01c430928f
    resource: repo://contributing/PUBLISHING.md
  - id: openwiki-source-ca9eabc24825e6ff0edc2967
    resource: repo://DESIGN.md
  - id: openwiki-source-196170e31ff8ec60a116165b
    resource: repo://docs/README.md
  - id: openwiki-source-a21b90d8fc0e9200252d6f59
    resource: repo://docs/SETUP.en.md
  - id: openwiki-source-98baf90b4b6794643a116fb2
    resource: repo://docs/setup/getting-started.md
  - id: openwiki-source-11a39bc1cdf560b87538312c
    resource: repo://docs/UPDATES.md
  - id: openwiki-source-7146a5a95db2ece257e3623c
    resource: repo://GEMINI.md
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-4f36985a3b2374df173c3ae4
    resource: repo://public/assets/app.js
  - id: openwiki-source-f6b7f13cd8d8ef8acddb40ab
    resource: repo://public/assets/app/html.js
  - id: openwiki-source-09668f81f7c9f6b9883f0f84
    resource: repo://public/assets/app/startup.js
  - id: openwiki-source-d85db9feecf57beff619c54b
    resource: repo://public/index.html
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-eeabb994a9e37125840ebd0f
    resource: repo://scripts/check-doc-links.js
  - id: openwiki-source-e0cec3155ac0a46ebdfcd3ae
    resource: repo://scripts/migrate-panel.js
  - id: openwiki-source-08016e84f32b6d4293f616f7
    resource: repo://scripts/service-account.js
  - id: openwiki-source-134567952d5ea1393ed5f0d8
    resource: repo://scripts/setup-check.js
  - id: openwiki-source-0068dbf523b9c0a6c0dc3ac4
    resource: repo://scripts/setup-service.js
  - id: openwiki-source-f52b6042255133b34aacf3b7
    resource: repo://scripts/setup.js
  - id: openwiki-source-cd3e45085ed62ffbd4f86662
    resource: repo://src/api.js
  - id: openwiki-source-534427e8935d18e07931c3de
    resource: repo://src/database/config.js
  - id: openwiki-source-bc54553407bd9d41598f97b4
    resource: repo://src/database/connection.js
  - id: openwiki-source-97a7b1196a1edadedfdd6ac0
    resource: repo://src/database/mysql.js
  - id: openwiki-source-ab2cc0d1888358637d0587a5
    resource: repo://src/env.js
  - id: openwiki-source-a4f5cf3b968431b367b0ab3f
    resource: repo://src/server.js
  - id: openwiki-source-9cfa8805bc3e9cdef8d5d035
    resource: repo://src/services/auth.js
  - id: openwiki-source-106b62dbf8cb52e43bf39181
    resource: repo://src/services/loginSettings.js
  - id: openwiki-source-6ae08db54919e432c4129074
    resource: repo://src/services/panelIdentity.js
  - id: openwiki-source-2760d247b2a62964d14f9fe7
    resource: repo://src/services/panelMigration.js
  - id: openwiki-source-80dd8555eb88c281b08eb728
    resource: repo://src/services/update/index.js
  - id: openwiki-source-f988e1802ff7ea79fe115cef
    resource: repo://tests/preview.js
  - id: openwiki-source-afb971ab49966d14a27bb568
    resource: repo://tests/visual-review.js
generated: { by: "claude-code", at: "2027-01-01T16:20:46.269Z" }
---

# SCResDash 專案快速導覽

SpeedCloud Resource Dashboard（SCResDash）是免費託管服務的資源面板。使用者透過 Discord 登入，查看配額、以代幣擴充資源、兌換代碼並建立／管理伺服器；管理員維護站點設定、使用者、目錄、價格、代碼、日誌與伺服器。Pterodactyl 或 Pelican 面板管理託管資源，SCResDash 的狀態保存在 SQLite、MySQL 或 MariaDB。

此 Wiki 是從目前儲存庫原始碼與測試建立的繁體中文導覽。程式與測試仍是實際行為依據；文件不代表已驗證真實 Discord、面板連線或正式站點。

## 依任務閱讀

| 要處理的問題 | 優先閱讀 |
| --- | --- |
| 找 HTTP 入口、設定與資料庫的責任 | [執行架構與資料所有權](architecture/runtime-and-data.md) |
| 路由表、會員限流、錯誤代碼、壓縮與快取 | [HTTP 請求管線](architecture/http-requests.md) |
| 後台系統更新、封包簽章、試啟動與還原 | [一鍵更新與發版簽章](operations/one-click-update.md) |
| OAuth、社群／條款、session、首次面板密碼 | [登入與面板帳號](workflows/identity-and-panel-accounts.md) |
| 誰能登入：三個開關、後台修改、Discord 設定檢查 | [登入規則](workflows/identity-and-panel-accounts.md#登入規則) |
| 所有人都無法登入 | [無法登入時的主機指令](operations/setup-testing-and-wiki.md#無法登入時的主機指令) |
| 建立伺服器、配額、代幣、換 Egg、歸戶繼承 | [伺服器與資源流程](workflows/servers-and-resources.md) |
| Pterodactyl／Pelican payload、Egg、node、allocation | [託管面板整合](integrations/hosting-panels.md) |
| Pterodactyl 1.x 與 2.0 的差異、面板升級後的處理 | [Pterodactyl 1.x 與 2.0](integrations/hosting-panels.md#pterodactyl-1x-與-20) |
| 外部服務呼叫、API key、scopes、重試與限流 | [Dash API v1](integrations/dash-api.md) |
| 新增、修改或審查介面 | [使用者區域與管理員控制台](development/frontend-and-locales.md#使用者區域與管理員控制台) · [分區設計規範](../DESIGN.md#分區設計規範) |
| AI 協作、隔離預覽、截圖與操作驗收 | [AI 開發工作流與視覺驗收](operations/setup-testing-and-wiki.md#ai-開發工作流與視覺驗收) · [操作指南](../contributing/ai/guide.md) |
| 調整站點品牌、UI 文字或多語言 | [前端與多語言](development/frontend-and-locales.md) |
| 上傳或啟用套件、切換站點主題、復原介面 | [外掛套件、主題與救援](development/plugins-and-themes.md) |
| 安裝、測試、發布、資料備份與更新 Wiki | [操作與維護](operations/setup-testing-and-wiki.md) |
| 找站長或套件作者的文件：建置、更新、外掛、Dash API | [使用者文件目錄](../docs/README.md) |
| 找開發與維護文件：架構、發布、OpenWiki、AI 工作流 | [開發文件目錄](../contributing/README.md) |
| 找不到檔案，或記得的路徑已不存在 | [文件放在哪裡](operations/setup-testing-and-wiki.md#文件放在哪裡) · [搬移對照](../contributing/README.md#搬移對照) |
| 開分支、驗證並送出 PR，或判讀 CI | [貢獻指南](../CONTRIBUTING.md) · [貢獻流程與 CI](operations/setup-testing-and-wiki.md#貢獻流程與-ci) |

## 介面設計與驗收

[專案規則](../AGENTS.md#介面分區設計)要求兩區各自維持一致的設計。先依路由和任務找同區範例。同區用途相同的元件共用外觀與操作方式，改進設計時同步更新並驗收同類頁。會員的 `/dashboard` 以個人資源和下一步為主，管理員的 `/admin` 以查找、比對和操作對象為主。管理員查看自己的儀表板時也使用會員風格。

有實質視覺影響時，按[工作流程與驗收表](../contributing/ai/workflow.md)使用隔離資料，比對修改前後的實際畫面並重走操作。共用元件在兩區各選代表頁驗收，包含窄螢幕。已確認的長期偏好統一維護在 [DESIGN.md](../DESIGN.md#設計記憶)。

## 執行與開發入口

正式版的部署封包 `dash.tar.gz` 直接展開程式檔案。建置指南從 GitHub Releases 下載最新正式版，直接解壓至 `/var/www/scresdash`，詳見[安裝步驟](../docs/setup/getting-started.md)。v0.7.0 及更早版本須先[手動更新](../docs/RELEASE.md#後續版本更新)至支援新格式的版本。

SCResDash 的 npm 套件名稱是 `scresdash`，要求 Node.js 24 以上。`package.json` 使用 CommonJS，`npm start` 執行 `src/server.js`。後端使用內建 HTTP，資料層可選 SQLite、MySQL 8.0.19 以上或 MariaDB 10.6 以上（v1.2.0 起），`public/` 是直接提供的靜態 SPA，沒有前端 build 階段。marked、OpenWiki、Playwright Core 和 TypeScript 分別用於 Markdown 連結檢查、文件維護、瀏覽器驗收與前端型別檢查，均為開發相依套件。

架設站點時，在專案根目錄安裝相依並執行新站設定：

```sh
npm ci
npm run setup
```

它依序設定網站、Discord、資料庫與面板，每完成一部分就儲存，中斷後重跑會接著做。`npm run setup:check` 檢查設定並列出上線前還沒完成的步驟，`npm run setup:service` 產生 systemd 服務檔 `data/dash.service`。站長以 root 執行這些指令，腳本會自動改用安裝目錄擁有者的帳號，細節見[安裝與環境設定](operations/setup-testing-and-wiki.md#安裝與環境設定)。之後要改單一類別時，用 `npm run environment:setup` 的選單或各分類指令，更換面板用 `npm run environment:panel`。兩種面板共用 PANEL_URL／PANEL_APPLICATION_API_KEY，只有 Pterodactyl 使用 Location。

只看介面或改前端時，不需要設定站點，`npm run ui:preview` 會以隔離資料啟動預覽。站長文件從[建置指南](../docs/SETUP.md)開始，另有單頁的[英文版](../docs/SETUP.en.md)，兩者的指令要一致。手動更新、備份與換回舊版見 [RELEASE](../docs/RELEASE.md)。

常用驗證是 `npm run check`、`npm run typecheck`、`npm test`、`npm run check:docs`、`git diff --check`，開往 `main` 的 PR 與 `main` 推送也會由 CI 執行前四項，再以發布封包的內容測一次，在 MySQL 與 MariaDB 各跑一次完整測試，並用全新的 MySQL 8 與 MariaDB 各[照文件安裝一次](operations/setup-testing-and-wiki.md#全新-mysql-8-安裝檢查)。`check:docs` 也檢查規則檔、代理設定與程式裡寫到的文件路徑。測試涵蓋 API、帳號、兩種面板的 payload、面板綁定與品牌設定；不等同正式環境或所有 UI 流程完整驗收。分支、預覽、驗證與 PR 的步驟見[貢獻指南](../CONTRIBUTING.md)。

## 理解系統的三個邊界

**瀏覽器身分與外部整合分開。** 一般 `/api/*` 使用 Dash session，寫入需 CSRF；`/api/v1/*` 優先分派至獨立的 API key 驗證。管理 key 仍需管理員 session，外部 key 不能直接管理後台。

**Dash 資料與託管面板分開。** Dash 的資料庫保存 Discord 使用者、配額、代幣、目錄、伺服器歸屬與日誌。面板管理真正帳號與伺服器；本地紀錄與上游 HTTP 操作不是跨系統原子交易。正常啟動不會自動遷移既有面板 ID；完成託管面板遷移後，可用 `npm run environment:panel` 互動輸入目標並預檢，確認已停止 Dash 後最後回答 yes，工具會備份並核對 Discord 身分及伺服器 UUID／owner 再重綁及更新共用 .env 欄位；`--dry-run` 只檢查，詳見 [面板遷移指南](../docs/PANEL-MIGRATION.md)。

**已設定與已可用分開。** 缺少所選面板 URL 或 key 時，非正式環境的部分流程使用 mock mode，只建立本地紀錄；正式環境拒絕建立伺服器。OAuth、APP_URL 或面板欄位存在不代表外部可登入或所有權限可用；背景的 Discord 設定檢查與面板測試失敗不會阻擋 HTTP 監聽。登入規則要求的檢查無法執行時，HTTP 仍會啟動，但所有人都無法登入。

## 關鍵實作位置

| 位置 | 修改前要追蹤的關係 |
| --- | --- |
| `src/server.js`、`src/env.js` | 啟動、認證路由、HTTP 分派、目前工作目錄與執行設定 |
| `src/api.js`、`src/lib/router.js`、`src/lib/rateLimit.js` | 瀏覽器 API 的路由表、會員與管理員權限、限流與穩定錯誤代碼；`inMemberQueue()` 讓同一會員的伺服器請求依序處理，`assertShownPrice()` 在扣款前核對畫面金額 |
| `src/db.js`、`src/database/transaction.js` | 配額、兌換碼、後台清單的伺服器端分頁與巢狀交易；資料層 API 全部回傳 Promise，先讀後寫的函式包在交易裡 |
| `src/database/connection.js`、`sqlite.js`、`mysql.js` | 各資料庫共用的非同步介面與交易排隊、SQLite 單一連線、MySQL 與 MariaDB 連線池（`MYSQL_POOL_SIZE`）、斷線後的重連規則，以及交易中斷線的處理。新增或更新用 SQLite 語法撰寫，見[MySQL 與 MariaDB 的差異](architecture/runtime-and-data.md#mysql-與-mariadb-的差異) |
| `src/services/update/`、`scripts/release-key.js` | `dash.tar.gz` 來源與驗證、信任公鑰、備份、切換、試啟動與重啟 |
| `src/services/auth.js`、`discord.js`、`panelAccounts.js` | session、OAuth、社群與初始憑證交付 |
| `src/services/loginRules.js`、`loginSettings.js`、`discordCheck.js`、`scripts/login-rules.js` | 登入規則的判斷、後台儲存、Discord 設定檢查與主機救援；帳號狀態的定義也在 `loginRules.js`，`db.listAdminUserPage()` 以 SQL 重複同一條件 |
| `src/services/pterodactyl.js`、`panelIdentity.js`、`panelRequest.js` | 兩種 provider 的 Application API、帳號規則與共用 HTTP；`panelHasNests()` 分辨 Pterodactyl 1.x 與 2.0，伺服器建在會員選的節點；兩者都以 Discord 使用者名稱（discord_username）為 username，撞名時加 Discord ID 末 4 碼，Pelican 另標外部管理，Pterodactyl 的 last_name 存 Discord ID |
| `scripts/setup.js`、`setup-check.js`、`setup-service.js`、`setup-text.js` | 新站設定、設定檢查、服務檔與中文訊息；檢查的文件連結分中英兩份，新增訊息要一併翻譯 |
| `scripts/migrate-panel.js`、`services/panelMigration.js` | 互動面板設定、隱藏金鑰、偵測預檢、備份與驗證後重綁 |
| `src/externalApi.js`、`apiStore.js`、`services/apiKeys.js` | 對外 API、scope、限流與本地冪等交易 |
| `public/assets/app.js`、`public/assets/app/`、`public/locales/` | 原生 ES 模組入口載入主題並啟動應用，頁面、操作和多語言各有獨立模組；`html.js` 的 `html` 樣板自動跳脫插入值，SweetAlert2 在頁面畫好後才載入 |
| `src/themes/speedcloud/`、`src/services/plugins.js`、`src/services/pluginManifest.js` | 內建 SpeedCloud（所有主題共用的基本版面）、外掛狀態與資產載入 |
| `tests/preview.js`、`tests/visual-review.js` | `npm run ui:preview` 啟動隔離預覽，`npm run ui:audit` 擷取畫面、無障礙快照與錯誤報告 |

新增功能時，依任務頁面追蹤 caller、資料更新、失敗分支、序列化與前端呈現，避免只改一層。

## 使用與更新這份 Wiki

專案共用的 [AGENTS.md](../AGENTS.md) 要求所有 coding agent 在任務開始時，先讀本頁，再依上方任務表讀取相關主題。Claude Code、Gemini CLI 與 Copilot 有對應指令入口，其他支援 AGENTS.md 的工具共用同一規則；不限定模型廠商，也不需要 MCP 才能讀 Markdown。是否實際載入與遵循仍由工具和模型決定，詳見 [跨模型讀取設定](../contributing/OPENWIKI.md#read-first-in-any-coding-agent)。根目錄的 `HANDOFF.md` 是不提交的本機交接檔，[日常任務忽略](../AGENTS.md#交接檔)，只在擁有者要求交接時讀取或撰寫，內容分列待辦、已驗證、未驗證與流程例外。未定案的規劃與筆記放在 `notes/`，同樣不提交，只在擁有者電腦的主資料夾。

`npm run wiki:setup` 同時安裝 Codex 與 Claude Code 的專案 Skill／MCP，產生的設定留在本機且被 Git 忽略。可要求 Codex 或 Claude Code 根據目前程式更新 OpenWiki，保持 `zh-TW`；兩者維護同一份頁面與 Claims，可互相接續。檢索特定問題時使用 `openwiki_search` 與 `openwiki_read`，再回到 source 核對重要細節。

開始任務執行 `npm run wiki:status`，查看累積變更、可能受影響的頁面、失效的引用與進行中的更新。功能 PR 維護人工文件。合併後若目前說明會誤導開發，由負責的本機 agent 在乾淨、與 origin/main 同步的 checkout 執行繁體中文增量更新。小改動留到下次一起核對。一次只由一個工作階段寫入，中斷時回原目錄接續。完成後只提交 `openwiki/` 並註明來源提交，對該提交執行 `npm run wiki:status -- --strict`，通過才推送 `main`；不要為了確認 noop 重跑 update。無法執行時回報待更新頁面。

發布時在調整版號前執行 `npm run wiki:status -- --strict`。查看[操作與維護](operations/setup-testing-and-wiki.md#視覺化與-main-合併後更新)及[更新步驟](../contributing/OPENWIKI.md#keeping-the-wiki-current)了解各狀態與衝突處理，每版都要從最新的 `main` 建立發布分支並開 PR。合併後須等 `main` 上該提交的所有檢查通過，再於該提交建立標籤。簽署後、發布前，要用 `npm run release:check-upgrade` 實測[從上一版更新](operations/setup-testing-and-wiki.md#發布前升級檢查)。發布步驟見[發布流程](../contributing/PUBLISHING.md)。`npm run wiki:visualize` 開啟本機圖譜，`npm run wiki:export` 匯出到 `dist/openwiki/`。
