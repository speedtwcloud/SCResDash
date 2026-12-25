# 開發與維護文件

給開發者、發布者與 coding agent。架站、更新、外掛和 API 請看[使用者文件](../docs/README.md)。

These documents are for contributors and maintainers. For setup, updates, plugins and the API, see the [user documentation](../docs/README.md).

| 文件 | 內容 |
| --- | --- |
| [專案規則](../AGENTS.md) | 所有 coding agent 適用的規則與文件位置 |
| [貢獻指南](../CONTRIBUTING.md) | 建立本機預覽、驗證與送出 PR |
| [設計規範](../DESIGN.md) | 使用者區域與管理員控制台的介面原則 |
| [架構筆記](ARCHITECTURE.md) | 程式分層、安全基線與資料同步 |
| [發布流程](PUBLISHING.md) | 打包、簽署與發布新版本，以及發布金鑰的管理 |
| [OpenWiki 指南](OPENWIKI.md) | 查詢與更新專案知識庫 |
| [AI 開發工作流](ai/guide.md) | 用 coding agent 開發、隔離預覽與擷取畫面 |
| [工作流程與驗收表](ai/workflow.md) | 依任務規模選擇流程與驗收標準 |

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

- `docs/` 只放站長與套件作者會用到的內容。這些檔案的網址已隨版本發布出去，不要更名或搬動。
- 開發、設計、發布與維護文件放在 `contributing/`。
- 未定案的規劃、提案與筆記不提交，擁有者的放在本機的 `notes/`。定案後，把結論寫進對應的文件。
- 一次性的驗收紀錄留在 PR 或交付回報。
- 搬動或更名後，更新目錄頁、上方對照與所有引用，再執行 `npm run check:docs`。
