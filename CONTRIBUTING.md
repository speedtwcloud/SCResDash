# 參與 SCResDash 開發

歡迎回報問題、修正文件或改善功能。Issue 和 Pull Request 可以用中文或英文。

- 使用問題、錯誤和建議：開 [Issue](https://github.com/speedtwcloud/SCResDash/issues)。
- 安全問題：依 [安全政策](docs/SECURITY.md) 私下回報，不要公開。
- 想新增功能或大幅調整：先開 Issue 說明用途，確認方向後再動手。
- 只想改自己站點的外觀或文字：製作 [主題或語言包](docs/PLUGINS.md)，不需要修改程式。

## 建立分支與本機預覽

準備 Git 與 Node.js 24 以上。先在 GitHub 將專案 fork 到自己的帳號，再下載你的 fork：

```sh
git clone https://github.com/<你的帳號>/SCResDash.git
cd SCResDash
git remote add upstream https://github.com/speedtwcloud/SCResDash.git
git switch -c my-change
npm ci
```

已有專案寫入權限時，可以直接 clone 原始儲存庫，不需要 fork 和 `upstream`。

啟動預覽，再打開終端機印出的登入網址：

```sh
npm run ui:preview -- --role admin --port 0
```

預覽使用測試帳號和暫存的 SQLite，只接受本機連線，不需要 `.env`、Discord 或面板。`--role user` 會以一般會員登入，結束按 Ctrl+C。要擷取畫面比對，使用 `npm run ui:audit`，做法見 [隔離預覽與取證](contributing/ai/guide.md#瀏覽器與本機測試帳號)。

Windows PowerShell 若阻擋 `npm.ps1`，將 `npm` 改成 `npm.cmd`。

## 修改與驗證

1. 一個 PR 只處理一件事。修改設定、操作或 API 時，同時更新對應的文件。各文件的位置見 [開發與維護文件](contributing/README.md)。
2. 新增或修改介面文字時，`zh-TW` 和 `en-US` 要一起改，見 [語言檔說明](public/locales/README.md)。
3. 修改介面前，先看 [分區設計規範](DESIGN.md#分區設計規範)，對照同區的同類頁面，再檢查桌機、窄螢幕與實際操作。影響共用元件時，會員區和管理員控制台各選一頁檢查。[視覺驗收表](contributing/ai/workflow.md#實際檢查表)
4. 不需要修改 `openwiki/`。它由程式碼產生，維護者會在合併後更新。
5. 送出前執行以下檢查。無法在本機執行時，在 PR 寫明跳過了哪些和原因。

```sh
npm run check
npm run typecheck
npm test
npm run check:docs
git diff --check
```

| 指令 | 檢查內容 |
| --- | --- |
| `npm run check` | JavaScript、JSON 語法，以及兩種語言的內容是否一致 |
| `npm run typecheck` | 前端模組的型別，不會產生檔案 |
| `npm test` | 自動化測試，使用獨立的暫存 SQLite 與本機 HTTP 伺服器 |
| `npm run check:docs` | 文件的連結、標題與路徑，以及中英文建置指南的指令是否一致 |

PR 會由 GitHub Actions 再執行一次前四項，並在全新的 MySQL 8 上照文件安裝一次。完整的 MySQL 測試、真實的 Discord 與面板連線不在自動檢查內，改到這些部分時請在 PR 說明你怎麼確認。

## 送出 Pull Request

只提交這次修改的檔案，提交訊息以簡短的繁體中文為主。

```sh
git push -u origin my-change
```

接著在 GitHub 建立以 `speedtwcloud/SCResDash` 的 `main` 為目標的 PR，依範本寫明目的、影響範圍與驗證結果。介面變更請附上路由、角色、尺寸和畫面。

## 使用 AI 工具開發

Coding agent 每次先讀 [專案規則](AGENTS.md) 和 [OpenWiki 快速導覽](openwiki/quickstart.md)，再讀與任務有關的頁面，並以原始碼和測試核對。這些檔案隨 clone 提供，不需要另外安裝。

需要在 Codex 或 Claude Code 裡以 MCP 查詢或維護 wiki 時，執行 `npm run wiki:setup` 後重新開啟專案對話，見 [OpenWiki 指南](contributing/OPENWIKI.md)。介面任務的流程見 [AI 開發工作流](contributing/ai/guide.md)。
