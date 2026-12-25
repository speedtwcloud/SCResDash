# 參與 SCResDash 開發

準備 Git 與 Node.js 24 以上。Coding agent 每次先讀專案規則和 OpenWiki 快速導覽，再讀與任務有關的頁面，並以原始碼和測試核對行為。這些 Markdown 隨 clone 提供。需要在 Codex 或 Claude Code 裡透過 MCP 查詢或維護 Wiki 時，再執行 `npm run wiki:setup` 並重新開啟專案對話；兩者維護同一份 Wiki。[專案規則](AGENTS.md) · [OpenWiki 快速導覽](openwiki/quickstart.md) · [OpenWiki 維護](contributing/OPENWIKI.md) · [全部開發文件](contributing/README.md)

## 建立分支與本機預覽

```sh
git clone https://github.com/speedtwcloud/SCResDash.git
cd SCResDash
git switch main
git pull --ff-only
git switch -c my-change
npm ci
npm run ui:preview -- --role admin --port 0
```

打開終端機印出的本機登入網址。使用者區域可改用 `--role user`，結束按 Ctrl+C。預覽使用合成帳號、暫存 SQLite 與回環連線，開發介面時無需準備正式 `.env` 或 Discord／託管面板憑證。Windows PowerShell 若阻擋 `npm.ps1`，可用 `npm.cmd`。要擷取可重跑的畫面與無障礙快照，使用 `npm run ui:audit`，並依指南選擇路由和尺寸。[隔離預覽與取證](contributing/ai/guide.md#瀏覽器與本機測試帳號)

## 修改與驗證

1. 保持變更集中於同一任務。修改設定、操作或 API 契約時，同步更新相關人工文件。PR 不需要修改 `openwiki/`，維護者合併後會依 [OpenWiki 維護流程](contributing/OPENWIKI.md#keeping-the-wiki-current) 補上。
2. 介面修改先辨識會員區或管理員控制台，對照同區同類頁。影響共用元件時，兩區各選代表頁，驗證桌機、窄螢幕與實際操作。[分區設計規範](DESIGN.md#分區設計規範) · [視覺驗收表](contributing/ai/workflow.md#實際檢查表)
3. 送出前執行以下命令。若受本機環境限制，記錄實際跑過的項目及原因。

```sh
npm run check
npm run typecheck
npm test
npm run check:docs
git diff --check
```

GitHub Actions 會在開往 `main` 的 PR 與 `main` 推送後，用 Node.js 24 執行 `npm ci`、既有檢查、前端型別檢查與測試，以及 Markdown 本機檔案連結檢查。測試使用隔離的 SQLite，另有一項工作會照安裝文件在全新的 MySQL 8 上安裝一次（`npm run release:check-install`）；完整的 MySQL 測試、真實外部服務和視覺驗收依影響另行記錄。

## 送出 Pull Request

檢查 Git 差異後只暫存本次的檔案，以簡短的繁體中文提交。將分支推到有寫入權限的遠端，然後在 GitHub 建立以 `main` 為目標的 PR。從 fork 開發時，將自己的分支推到 fork，再選 SCResDash 的 `main` 作為目標。

```sh
git push -u origin my-change
```

用 PR 範本交代目的、影響範圍與驗證結果。UI 變更附受影響路由、角色、尺寸及畫面。使用 CLI 或 API 送出時，可從範本填寫 PR 內容。處理 CI 失敗與審查意見，並依儲存庫的合併規則完成 PR。[PR 範本](.github/pull_request_template.md) · [Git 協作規則](AGENTS.md#git-workflow-for-dash)
