# SCResDash AI 開發工作流使用指南

在 Codex 中開啟這個 Git checkout，開一個新的本機專案對話，直接描述想改善的操作。例如「讓我在手機上更快找到用戶配額，調整後實際看圖驗收」。有明確用途、角色或限制時一併說明即可。專案規範會引導代理自行看現況、判斷影響、實作與驗收。

先從 [OpenWiki 快速導覽](../../openwiki/quickstart.md) 找到相關主題。介面任務依[分區設計規範](../../DESIGN.md#分區設計規範)選擇同區範例。以日誌為例，會員在 `/logs` 回顧自己的操作，管理員在 `/admin/logs` 查核不同帳號。修改兩區共用的功能時，分別走完這兩條路徑。

建置時實測的客戶端版本、畫面、操作、獨立審查與已知問題，見[建置驗收紀錄](validation.md)。

## 專案入口

| 位置 | 什麼時候使用 |
| --- | --- |
| [AGENTS.md](../../AGENTS.md) | 所有專案任務都適用的意圖、範圍、分工與完成條件；保留原有 OpenWiki 啟動及 Git 規範。Codex 從專案根目錄走到工作目錄載入指示，同層的 `AGENTS.override.md` 優先。異動後開新工作階段重新載入。 |
| [DESIGN.md](../../DESIGN.md) | UI 任務才讀取，包含 SpeedCloud（基本版面）、後台、共用 helper、跨頁契約與設計記憶。 |
| [工作流程與驗收表](workflow.md) | 依任務規模選取十階段流程、五類尺寸及可重現的驗收標準。 |
| [scresdash-design](../../.agents/skills/scresdash-design/SKILL.md) | 規劃介面、比較方案與整理已確認偏好。設計與記憶共用同一份規範。 |
| [scresdash-visual-review](../../.agents/skills/scresdash-visual-review/SKILL.md) | 實際開頁、讀圖、操作、唯讀 UI Audit 及改後複驗。用同一份畫面證據完成取證與審查。 |
| [.codex/agents](../../.codex/agents) | `ui_designer` 找設計根因、比較方案；`ui_reviewer` 獨立審查像素與互動；`code_reviewer` 查資料、權限、相容性、失敗處理與測試。 |
| `.codex/config.toml` 與既有 `.agents/skills/openwiki/` | 此 checkout 的本機 OpenWiki 整合。新 clone 需要使用其 MCP 時執行 `npm run wiki:setup`。專案規範也可直接從 Markdown 讀取。[OpenWiki 指南](../OPENWIKI.md) |

Skills 的名稱與 description 供客戶端選擇，適用時才載入全文。一般需求可直接用自然語言；要強制選定時，在輸入框輸入 `$scresdash-design` 或 `$scresdash-visual-review`。主代理由當前對話擔任，負責作決策與實作。三個角色採唯讀工作約定，依 Codex 的權限模型繼承主代理權限；有硬性隔離需求時，應在父工作階段選唯讀權限。[Skills](https://learn.chatgpt.com/docs/build-skills) · [自訂代理](https://learn.chatgpt.com/docs/agent-configuration/subagents) · [AGENTS.md 載入](https://learn.chatgpt.com/docs/agent-configuration/agents-md)

## 瀏覽器與本機測試帳號

從專案根目錄使用 Node.js 24 以上與開發相依。在新 checkout 先執行 `npm ci`。瀏覽器自動化使用開發相依 `playwright-core`，以獨立瀏覽器工作階段連到本機 HTTP 預覽。這個入口可供不同代理重跑同一頁、同一尺寸並取得 PNG，也可在既有桌面瀏覽器工具中開啟預覽進行探索。沒有另行啟用瀏覽器 MCP 或設定遠端除錯埠。[Playwright 瀏覽器支援](https://playwright.dev/docs/browsers)

要比對兩區的日誌頁，分別以會員與管理員執行下列命令。

```powershell
npm run ui:audit -- --role user --route /logs --viewport 1440x900 --viewport 390x844
npm run ui:audit -- --role admin --route /admin/logs --viewport 1440x900 --viewport 390x844
```

- **批次看圖。** 每次 `ui:audit` 在 `tmp/visual-review/capture-*/` 產生 PNG、`.aria.txt` 及 `report.json`。報告含瀏覽器版本、角色、路由、視窗與內容寬度、主題及錯誤。打開 PNG 看實際字級、邊界與對齊。改前與改後使用相同路由、身分、語言、資料及尺寸。用 `--full-page` 查看全頁，`--motion reduce` 驗證減少動態。詳細選項見 `npm run ui:audit -- --help`。
- **互動驗收。** 執行 `npm run ui:preview -- --role admin --port 0`，開啟輸出的 `http://127.0.0.1:<port>/auth/discord`，再前往 `/admin` 或指定路由。以 `--role user` 啟動另一個預覽可檢查一般會員權限，請用不同的瀏覽器工作階段隔開身分。可用內建瀏覽器操作，或以 Playwright 的 `getByRole` 操作按鈕、擷取 `ariaSnapshot()`、監聽 `console`、`pageerror`、`requestfailed` 與 HTTP 錯誤狀態。結束互動預覽按 Ctrl+C。[Playwright Locator](https://playwright.dev/docs/api/class-locator#locator-aria-snapshot)
- **外掛與主題。** `ui:preview` 和 `ui:audit` 可重複加上 `--plugin <套件目錄>`，在隔離站安裝並啟用本機套件（主題會直接套用）。先用 `npm run plugin:check -- <套件目錄>` 檢查格式。步驟見 [外掛與主題](../PLUGINS.md#開發套件)。
- **資料。** [預覽入口](../../tests/preview.js) 從空暫存目錄載入設定，使用獨立 SQLite、外掛目錄與隨機 session 密鑰。服務只綁 IPv4 loopback，透過原有開發登入流程取得 session。正式服務依原有 `npm run dev`／`npm start` 和站點設定啟動。擷取畫面用預覽入口；原有的 `.env`、正式 OAuth 和面板金鑰都不需要。
- **故障排查。** Windows 若禁止 `npm.ps1`，請改用 `npm.cmd`。遇到埠被占用選 `--port 0`，以本次輸出的 URL 為準。若瀏覽器和服務在不同沙箱導致 127.0.0.1 連線逾時，用同一執行環境的 `ui:audit` 一起建立兩者。若主機政策擋下執行瀏覽器或 loopback，使用客戶端核准流程；保留錯誤並標示未測範圍。

Windows 預設使用已安裝的 Edge，其餘平台預設 Chrome；可加 `--browser chrome` 或 `--browser msedge` 選擇已安裝的瀏覽器。只有需要 Playwright 管理的 Chromium 時才在開發機執行 `npx --no-install playwright-core install chromium`，再用 `--browser chromium`。Playwright MCP 與 Chrome DevTools MCP 亦能支援互動；這個專案用一個可上鎖的開發相依同時支援 CLI、DOM／ARIA、實際 PNG 及網路診斷，省去額外常駐服務與全域設定。

例如擷取手機的金鑰建立對話框，會開啟表單後截圖，測試資料隨預覽結束清除。

```powershell
npm run ui:audit -- --route /admin/settings/api --viewport 390x844 --click "#api-tab-keys" --click "[data-admin-api-key-create]" --wait-for "#admin-api-key-form"
```

使用擁有者的 Chrome（例如 Claude in Chrome 或電腦操作）完成工作後，依[瀏覽器收尾](../../AGENTS.md#瀏覽器收尾)刪除自己建立的分頁群組。

## 模型、模式與用量

| 場景 | 建議 |
| --- | --- |
| L1 局部、L2 一般開發 | 主代理自行完成。需求明確時可使用日常模型與低或中推理。 |
| L3 設計取捨、L4 系統性工作 | 可選 High，特別複雜的跨頁或架構取捨可選 Extra High（`xhigh`）。按[工作流程](workflow.md)分工與獨立驗收。 |
| 自訂角色 | 角色 TOML 設定 `model_reasoning_effort = "high"`，模型隨父工作階段／客戶端解析。專案未指定模型 ID，換模型後請以選單列出的可用推理等級為準。要調整角色推理，改該角色的 TOML 即可。 |

主代理沿用模型選單的選擇，只委派一層，同時至多兩位協作者。先完成設計再實作。獨立審查者只需取得目標、區域、路由、狀態、驗收條件及截圖。每個子工作階段都會計入用量。[模型與委派設定](https://learn.chatgpt.com/docs/agent-configuration/subagents)

- **Plan Mode** 適用於需要先釐清方向或設計邊界的任務。在支援的桌面或互動式 CLI 輸入框選 `/plan`，確認範圍、方案與完成條件後，再從客戶端切回執行。也可以直接說「先分析，等我確認再實作」。
- **Goal Mode** 適用於有明確終點的持續工作。例如輸入 `/goal 完成後台表格的手機版修正，三個代表頁可操作且測試通過`。以驗收結果界定終點。開普通任務不會自動建立持續目標。
- 客戶端輸入 `/` 可看該版本與工作區可用的命令，模型選擇使用選單或 `/model`。若目前介面沒有相應命令，主代理仍可在單一對話內按階段規劃、修正及驗收；跨回合持續目標取決於客戶端。[桌面指令](https://learn.chatgpt.com/docs/reference/slash-commands) · [CLI 指令](https://learn.chatgpt.com/docs/developer-commands?surface=cli)

## 日常請求

- 「將資源表單的記憶體單位說清楚，用繁中和英文各確認一次。」
- 「手機版用戶編輯頁的配額很難掃讀。找出原因、調整，再看桌機與手機的成果。」
- 「比較系統設定與 Discord 設定的資訊分組，先提兩個可行方案，我確認後才實作。」
- 「唯讀審查 Dash API 頁。親自操作頁籤與建立金鑰對話框，取消即可；列出會影響操作的問題。」
- 「把這三個後台列表的操作方式統一，請獨立審查看成果，有阻擋就修正並複驗。」
- 「以後短的唯讀設定值優先排成資料列，請記成後台偏好；這次會員首頁維持自己的版型。」

要縮小成本可直接說「只查該頁和共用元件，不開子代理」。只想留下未提交的檔案時說「這次不提交、不推送」，當次指示優先於既有 Git 工作規範。

## 載入、限額與停用

1. **確認專案。** 在目標 checkout 開新對話，請它「依已載入的專案指示，說明實質視覺修改該怎麼驗收」，再輸入 `$` 查找兩個 `scresdash-` 技能。請它讀 DESIGN.md 說明用戶編輯頁的配額契約。這分別檢查指示、技能發現及知識能否使用。
2. **確認角色。** 請「委派 `ui_reviewer` 唯讀查看這張本機合成資料截圖並回報」，檢查客戶端的子工作階段與回覆。看到代理名稱、解析 TOML 或主代理自己回答，都不能單獨證明委派成功。客戶端只有一般子代理時，用新上下文加上相同角色指示交付獨立審查，註明實際執行方式。
3. **找不到設定。** 先確認工作目錄、專案信任狀態、同目錄是否有優先的 `AGENTS.override.md`、以及角色 TOML 的 `name`。工作目錄或檔案異動後，開新專案對話，必要時重開客戶端。CLI 可用 `codex --version`、`codex app-server --strict-config --print-startup-config` 診斷；設定輸出保留本機。`/mcp` 可看既有 OpenWiki 連線，未裝 MCP 時仍可讀 wiki Markdown。[設定優先順序與信任](https://learn.chatgpt.com/docs/config-file/config-basic)
4. **控制用量。** 本機 `.codex/config.toml` 使用下方硬上限，計算同時開啟的子工作階段，主代理另計。原有 OpenWiki 區塊由安裝器維護。此檔依專案慣例受 Git 忽略；其他 checkout 直接使用角色與工作規範，如要相同硬上限，將欄位合併到其既有 `[agents]`（只保留一個表頭）。單層分工則由 AGENTS.md 約定。

   ```toml
   [agents]
   max_concurrent_threads_per_session = 2
   ```

5. **停用或還原。** 單次可指定「只由主代理處理」。要停用所有子代理，可在該專案既有 `[agents]` 加入 `enabled = false` 並開新工作階段。要移除整套工具，先檢視工作流提交，逐項還原兩個 Skill、三個角色、工作流文件和預覽工具的變更。另移除本機新增的並行上限。保留 OpenWiki、分區設計規範、其他本機設定和未提交變更。停止預覽只需結束預覽程序。
