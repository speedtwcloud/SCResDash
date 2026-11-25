---
type: operations
title: 安裝、驗證、發布與 Wiki 維護
description: Dash 的環境設定與資料庫初始化、測試範圍、發布和回復原則，以及 OpenWiki 的本機維護與 GitHub Actions 前提。
tags: [operations, setup, testing, release, openwiki]
verified:
  - by: openwiki/0.9.0
    at: 2026-11-25T14:27:16.943Z
sources:
  - id: openwiki-source-5f54d12d1c36eab1c81a9b6d
    resource: repo://.github/copilot-instructions.md
  - id: openwiki-source-6d4b4e707b8d60b6ccfa3425
    resource: repo://.github/workflows/openwiki-update.yml
  - id: openwiki-source-ea70eb6c045047448e446296
    resource: repo://.gitignore
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-a2371d6362e5db4bc834ad03
    resource: repo://CLAUDE.md
  - id: openwiki-source-05c9d825c02ad1af1b1eaa96
    resource: repo://docs/OPENWIKI.md
  - id: openwiki-source-096c357c5305b4e2a802a00b
    resource: repo://docs/PANEL-MIGRATION.md
  - id: openwiki-source-774b24653dd5fb423bd74c02
    resource: repo://docs/RELEASE.md
  - id: openwiki-source-1925be059f9979c78b2eb312
    resource: repo://docs/releases/v0.4.2.md
  - id: openwiki-source-7146a5a95db2ece257e3623c
    resource: repo://GEMINI.md
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-722e8927e01bfcd59d531b8a
    resource: repo://scripts/env-settings.js
  - id: openwiki-source-dffb0bc964b6b2b795d89bd2
    resource: repo://scripts/init-db.js
  - id: openwiki-source-e0cec3155ac0a46ebdfcd3ae
    resource: repo://scripts/migrate-panel.js
  - id: openwiki-source-6696a8e66cd04e6c15c7a2ae
    resource: repo://scripts/panel-prompts.js
  - id: openwiki-source-4fac386f1e8aa8d085bcb4a0
    resource: repo://scripts/setup-env.js
  - id: openwiki-source-322b3f4c2edca81845ca524b
    resource: repo://scripts/setup-openwiki.js
  - id: openwiki-source-6f42bca38faf36f549dd6d56
    resource: repo://scripts/user-admin.js
  - id: openwiki-source-94f012d51aa0a45617b98bc3
    resource: repo://src/db.js
  - id: openwiki-source-ab2cc0d1888358637d0587a5
    resource: repo://src/env.js
  - id: openwiki-source-07e2d793f64509b37854c58f
    resource: repo://tests/api.test.js
  - id: openwiki-source-49ff2e787456dd5b300f7ecf
    resource: repo://tests/database-fixture.js
  - id: openwiki-source-7329c62c037f90f714e8cba5
    resource: repo://tests/panel-env.test.js
  - id: openwiki-source-1225e75baf43a14232997634
    resource: repo://tests/panel-login.test.js
  - id: openwiki-source-aab2ac119f73d1a651428f79
    resource: repo://tests/panel-migration.test.js
  - id: openwiki-source-483a2f8533cf61b0c6ced0c6
    resource: repo://tests/setup-env.test.js
  - id: openwiki-source-3baa963f52d2c996ad87291c
    resource: repo://tests/user-admin.test.js
generated: { by: "codex", at: "2026-11-25T14:27:16.943Z" }
---

# 安裝、驗證、發布與 Wiki 維護

Dash 的執行入口是 `npm start`，需求為 Node.js 24 以上。應用直接提供 `public/` 的靜態前端，沒有 build 指令；MySQL 需要 `npm ci --omit=dev` 安裝 mysql2。OpenWiki 只用於開發文件。

## 安裝與環境設定

在專案根目錄開啟分類設定選單。

```sh
npm ci
npm --silent run environment:setup
```

也可直接執行 `environment:app`、`environment:discord`、`environment:links`、`environment:api`、`environment:database` 或 `environment:defaults`。留空保留目前值，`-` 可清除可選欄位，在 Session 金鑰提示則會產生新金鑰。機密欄位隱藏輸入。設定需在最後確認後才儲存，每次只更新所選類別。

`npm run environment:init` 在 `.env` 不存在時套用範例值並產生固定的隨機 Session 金鑰。明確傳入 `--force` 會整份重設。程序環境值優先於 `.env`，真實密鑰與資料庫不應加入 Git 或 Wiki。

本機測試可使用 development 模式。正式環境須明確設定 `NODE_ENV=production`、`ALLOW_DEV_LOGIN=false`、公開 HTTPS `APP_URL`、固定長隨機 `SESSION_SECRET`、Discord OAuth，並用 `npm run environment:panel` 精靈設定面板的 Application API URL／key。公開網址本身不會設定反向代理；production cookie 使用 Secure，需要正確的 HTTPS 入口。

`SESSION_SECRET` 缺省時每次啟動會隨機生成，影響 session 驗證與待確認面板憑證解密。面板 URL 或 key 不完整時，服務可能使用 mock mode；「HTTP 能啟動」不是正式面板可用的證明。

`npm run environment:database` 可選 SQLite 或 MySQL。前者詢問檔案路徑，後者詢問主機、埠、資料庫、使用者、隱藏的密碼與 TLS。最後預設略過初始化，只儲存 `.env`。搬遷或匯入好了就選否，Dash 下次啟動會檢查既有 schema 與面板綁定。明確選是會執行 `db:init`，亦可日後獨立執行。

預設 SQLite 路徑是 `data/dash.sqlite`。舊有 SQLite 設定缺少 `DATABASE_AUTO_INIT` 時沿用自動初始化。完整步驟見 [建置指南](../../docs/SETUP.md)。

## 啟動後確認

啟動訊息會列出站點與 provider、port、模式、APP_URL、資料庫種類、OAuth 設定與背景面板連線測試。核對模式與網址後，仍需以瀏覽器驗證登入、管理員連線測試、節點與 Egg 同步及主要功能。npm 顯示的套件名稱／版本來自 `package.json`；動態站點名稱在 `[Dash] Service:` 行。

完整部署與防濫用待辦見[安全規劃](../../docs/SECURITY.md)。瀏覽器 API 的使用者限流、敏感操作冷卻與反向代理來源限流仍屬該文件的上線工作，不能因為 v1 有每 key 限流就視為全部完成。

## 管理員命令

使用 `npm --silent run admin` 開啟 **Dash Admin**，可新增、移除、列出管理員或查詢使用者權限。輸入無效的 Discord ID，可在原提示重試，留空則回到選單。權限變更和操作日誌一起提交。`npm run admin:list` 列出所有管理員的 Discord ID 與顯示名稱。部署腳本可沿用 `admin:promote`、`admin:demote` 和 `admin:status`，各自帶入 Discord ID。

## 檢查與測試

```sh
npm run check
npm test
git diff --check
```

`check` 驗證 JS、JSON 與兩個內建語言包的合約。`test` 使用 Node test runner 執行 `tests/*.test.js`。

| 測試 | 主要保護的行為 |
| --- | --- |
| `api.test.js` | API key、scopes、HTTP 邊界、限流、重試、rollback、OpenAPI |
| `panel-login.test.js` | 首次與回訪登入、憑證交付與重設、root 管理員的唯讀綁定和帳號提醒 |
| `panel-provider.test.js` | Pelican 帳號／Egg／allocation／build payload |
| `panel-binding.test.js` | 已綁定 Pterodactyl ID 不可靜默切成 Pelican |
| `panel-migration.test.js` | 面板偵測、互動確認、唯讀預檢、舊 schema、UUID／owner、root 管理員唯讀重綁、備份與重試 |
| `panel-env.test.js`、`panel-prompts.test.js` | 共用設定重啟載入、舊設定相容、金鑰不回顯及取消 |
| `setup-env.test.js` | 分類欄位覆蓋、固定 Session 金鑰、保留其他欄位及取消／衝突處理 |
| `branding-settings.test.js` | 品牌路徑遷移一次與自訂路徑保留 |

相關測試使用臨時 SQLite、環境覆寫與模擬上游。API、面板登入、MySQL 初始化及備份還原可用 `DASH_TEST_MYSQL=1` 對隔離 MySQL 驗證；HTTP 測試會建立 localhost listener。若執行環境封鎖本機連線而出現 `connect EACCES 127.0.0.1`，應先處理執行權限，再判讀為產品失敗。這些測試不會驗證 live Discord、live hosting panel、公開網路或完整瀏覽器排版。

## 面板帳號與資料遷移

使用 `npm --silent run environment:panel` 可隱藏 npm 的開頭兩行。設定精靈的 Node 程序會略過 SQLite 的實驗功能警告，讓輸入提示保持完整。

新站先設定 `.env` 與資料庫，既有站切換前先完成託管面板本身的遷移。執行 `npm run environment:panel`，輸入網址與隱藏 Application API Key。精靈偵測實際 provider，只在 Pterodactyl 詢問並核對 Location，兩種面板都詢問安裝完成後啟動選項，再核對 Discord 身分及 server UUID／owner。網址、Location 與啟動選項的括號會顯示目前值，API Key 以遮罩顯示；留空保留原值，另改網址也不會清空留白金鑰。原 Location 在目標面板不存在時需重新選擇，不會自動換成其他 ID。

預檢通過後，確認已停止全部 Dash 程序，最後回答 yes 才套用。`--dry-run` 不寫入；無人值守須明確 `--non-interactive`，未加 `--apply` 只預覽。API key 可由 `--key-env` 指定環境變數名稱，避免將金鑰直接放在參數。

套用前先備份原始 `.env`。SQLite 在資料庫旁的 `backups/panel-<timestamp>-<random>/` 產生 `dash.sqlite`，MySQL 在專案的 `data/backups/` 下產生 `dash.sql`。最後僅替換面板設定為共用 PANEL_* 欄位，移除舊前綴和重複賦值，保留其他設定。PANEL_DEFAULT_LOCATION_ID 只為 Pterodactyl 保存，執行時由 PANEL_PROVIDER 決定需要哪些資訊。舊設定仍可相容讀取，程序環境覆寫也需同步更新。

工具不改密碼、代幣及配額；binding 改變時清空舊目錄與 sessions／待確認憑證，重啟後須重新同步及檢查目錄。取消或預檢失敗不提前寫檔；套用中失敗可能留下遠端部分更新，本地交易回復後可重試。資料庫已提交而 `.env` 替換失敗時需保持停止並對齊設定或還原。詳見 [面板設定與遷移指南](../../docs/PANEL-MIGRATION.md)。

## 發布、更新與回復

Dash 的 [Git 工作約定](../../AGENTS.md#git-workflow-for-dash) 適用於每個 Dash 對話。變更完成並驗證後提交及推送。獨立新功能先開分支，驗證後將功能分支推送，再合回並推送 `main`。有適合的發布內容時，先告知建議版號與原因，收到發布指示後再建立標籤與 Release。

目前套件版本為 `v0.4.2`。Root 管理員登入、帳號提醒、面板遷移修正和升級方式見 [v0.4.2 說明](../../docs/releases/v0.4.2.md)。歷史版本的安裝指令與更新流程見 [版本安裝與更新](../../docs/RELEASE.md)。發布時從固定 Git 標籤打包 tar.gz，並檢查封包排除站點 `.env`、資料庫及 node_modules。

更新前停止服務，備份 `.env` 與使用中的資料庫。SQLite 另保存當時存在的 WAL／SHM 檔；更新後對預定資料庫遷移並重啟。migration 不保證向下相容，回復通常需要同時還原程式與對應資料庫備份。不要只改 provider／URL 當作面板遷移，也不要在未確認工作目錄修改時強制切版本。

## 安裝與使用 OpenWiki

```sh
npm ci
npm run wiki:setup
```

OpenWiki 0.9.0 固定在 devDependencies 與 lockfile；setup script 使用該版本的官方 installer，管理 `.agents/skills/openwiki/` 和 `.codex/config.toml`。MCP 以 `npx --no-install openwiki mcp --host codex` 使用本機套件；從此儲存庫開啟 Codex，重啟後載入整合。正式服務若只需應用，可省略 devDependencies。

Skill 安裝結果與 MCP 設定屬於本機產物，由 Git 忽略；clone 後重新執行 `wiki:setup`。提交時保留 Wiki 頁面、Claims、page manifest 與完成 metadata，讓其他 checkout 能延續證據基準；附件、`tmp/`、`dist/` 與活動中的 `openwiki/.run.json` 不提交。

在 Codex 要求「依目前原始碼與測試更新此專案的 OpenWiki，使用繁體中文 zh-TW」。整合由目前 coding-agent session 研究與寫作，OpenWiki 管理頁面佇列、Claims、證據版本、索引與完成狀態，不需要另外提供模型 key。檢索時可詢問具體問題，讓 `openwiki_search` 找到段落，再以 `openwiki_read` 讀取必要內容並核對 source。

不要直接修改 `.claims`、`.run.json`、manifest、生成索引或 provenance。`.openwikiignore` 排除真實環境檔、資料、附件、暫存與相依套件，並允許 `.env.example`。文件描述程式，不認證真實站點狀態。

## 跨模型先讀 Wiki

儲存庫的 `AGENTS.md` 要求每個 coding agent 在專案任務開始時，先讀 `openwiki/quickstart.md`，再讀與任務相關的主題，之後才進行專案分析、規劃、回答或修改。內容在 context reset 後已不在上下文時，需重新讀取。這是模型廠商無關的專案規則，放在 OpenWiki managed markers 之外，並明確優先於其預設「需要時才檢索」的載入方式。

Codex、Cursor、OpenCode 等支援 `AGENTS.md` 的工具使用共用入口；`CLAUDE.md` 與 `GEMINI.md` 透過各自支援的 import 語法載入它，Copilot 則有 `.github/copilot-instructions.md` 指向共用規則與快速導覽。這些小檔案需要隨儲存庫提交，與前述被忽略的本機 Skill／MCP 安裝設定不同。

沒有 MCP、沒有安裝 npm 套件或沒有模型 API key 時，仍可直接讀 Markdown。這項設定沒有替所有工具安裝 OpenWiki MCP，也不能控制沒有檔案存取的聊天介面或關閉專案指令的客戶端。新會話應確認工具載入指令，再請模型指出實際讀過的頁面；目前已驗證設定檔、引用路徑與 OpenWiki 更新保留規則，沒有對每個廠商客戶端逐一做 live 測試。

Wiki 是參考資料；重要行為仍需核對目前原始碼與測試。Wiki 不可用時應明確回報並改查 source/docs，不應聲稱已讀或自行生成新的 Wiki。工具對照與官方文件連結見 [OpenWiki 使用說明](../../docs/OPENWIKI.md#read-first-in-any-coding-agent)。

## 視覺化與排程

`npm run wiki:visualize` 啟動本機互動圖譜和閱讀器；以它輸出的 URL 開啟。`npm run wiki:export` 輸出靜態版本到 Git 忽略的 `dist/openwiki/`，不會自動發布。

初始化建立的 `.github/workflows/openwiki-update.yml` 每日 08:00 UTC，即台灣 16:00，可另手動觸發。它安裝固定版 OpenWiki，以 standalone 模型更新文件並建立 PR，要求 contents／pull-requests write。這個 Node.js 22 job 用於 Wiki，不是 Dash runtime 或應用回歸測試。

Workflow 預設使用 repository secret `OPENAI_API_KEY`，可選 LangSmith secrets 用於 connector／tracing；沒有繼承 Codex 登入。本次整合只建立範本，沒有設定密鑰或驗證遠端排程。檢查模型設定與 Actions 的 PR 權限後，才可依賴自動更新。完整操作見 [OpenWiki 指南](../../docs/OPENWIKI.md)。

相關主題：[快速導覽](../quickstart.md)、[面板](../integrations/hosting-panels.md)、[Dash API](../integrations/dash-api.md)、[前端多語言](../development/frontend-and-locales.md)。
