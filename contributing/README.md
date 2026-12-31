# 開發與維護文件

給開發者、發布者與 coding agent。架站、更新、外掛和 API 請看[使用者文件](../docs/README.md)。

These documents are for contributors and maintainers. For setup, updates, plugins and the API, see the [user documentation](../docs/README.md).

第一次參與時，先讀 [貢獻指南](../CONTRIBUTING.md)，其餘依修改的內容再看。

| 你要做的事 | 文件 |
| --- | --- |
| 建立本機預覽、驗證與送出 PR | [貢獻指南](../CONTRIBUTING.md) |
| 了解程式分層、安全基線與資料同步 | [架構筆記](ARCHITECTURE.md) |
| 修改會員介面或管理員控制台 | [設計規範](../DESIGN.md)、[工作流程與驗收表](ai/workflow.md) |
| 修改介面文字 | [語言檔說明](../public/locales/README.md) |
| 打包、簽署與發布新版本，管理發布金鑰 | [發布流程](PUBLISHING.md) |
| 查詢與更新專案知識庫 | [OpenWiki 指南](OPENWIKI.md) |
| 用 coding agent 開發、隔離預覽與擷取畫面 | [專案規則](../AGENTS.md)、[AI 開發工作流](ai/guide.md) |

## 搬移對照

舊版說明、聊天紀錄或 agent 的記憶可能還寫著舊路徑，請改用新位置。

| 原本的位置 | 現在的位置 |
| --- | --- |
| `docs/development/` | `contributing/` |
| `docs/ai/` | `contributing/ai/` |
| `docs/` 第一層的 `ARCHITECTURE.md`、`OPENWIKI.md` | `contributing/` |
| `docs/RELEASE.md` 的發布者流程與金鑰管理 | [PUBLISHING.md](PUBLISHING.md) |
| `docs/SECURITY.md` 的上線檢查 | [docs/setup/security.md](../docs/setup/security.md) |
| `docs/ai/` 的 `validation.md`、`docs/` 的三份改版筆記 | 已刪除，內容在 Git 歷史 |
| `docs/` 裡未提交的 `public-access-plan.md`、`resource-economy-proposal.md` | 擁有者電腦主資料夾的 `notes/` |

找不到檔案時，用檔名搜尋：

```sh
git ls-files "*.md"
```

## 維護文件

- `docs/` 只放站長、套件作者與 API 使用者會用到的內容。這些檔案的網址已隨版本發布出去，不要更名或搬動。
- [建置指南](../docs/SETUP.md) 與 [英文版](../docs/SETUP.en.md) 的安裝指令要一起更新，`npm run check:docs` 會比對。
- README 會收進發布封包，但 `docs/` 和 `contributing/` 不會，所以 README 連到它們時使用完整的 GitHub 網址，並指向目前版本的標籤。文件與程式都不連到 `main`，`npm run check:docs` 會檢查。
- 開發、設計、發布與維護文件放在 `contributing/`。
- 未定案的規劃、提案與筆記不提交，擁有者的放在本機的 `notes/`。定案後，把結論寫進對應的文件。
- 一次性的驗收紀錄留在 PR 或交付回報。
- 改標題後，知識庫還會連到舊標題，要等合併後才能更新。在新標題上方留一行 `<a id="舊標題"></a>`，舊連結就繼續有效。中文標題用 `id`，GitHub 會改寫 `name` 裡的中文。
- 搬動或更名後，更新目錄頁、上方對照與所有引用，再執行 `npm run check:docs`。
