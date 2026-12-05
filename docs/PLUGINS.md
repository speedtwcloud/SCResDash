# 外掛與主題

從 **管理員控制台 → 系統設定 → 儀表板管理 → 外掛** 管理站點套件。原有 `/admin/settings/dashboard` 網址可直接進入儀表板設定。

| 類別 | 用途 | 安裝來源 |
| --- | --- | --- |
| 功能外掛 | 儀表板上的公告或連結區塊 | 管理畫面上傳 ZIP，或由維運者放入套件目錄 |
| 主題 | 改變登入頁、站點框架、儀表板、區塊版面及互動 | 維運者放入套件目錄 |
| 語言包 | 新增可選語言，缺少的翻譯沿用 en-US | 管理畫面上傳 ZIP，或由維運者放入套件目錄 |

SpeedCloud 是隨 Dash 提供的預設主題。使用原先內建主題的站點升級後會使用內建 SpeedCloud，已選用的外部主題則依原有設定載入。

在清單上方按「上傳套件」選擇 ZIP。將一份 `plugin.json` 放在壓縮檔根目錄或第一層資料夾，ZIP 上限為 4 MB，系統只會讀取該資訊檔。上傳完成後，在清單選擇版本並按「安裝」。

功能外掛和語言包可啟用或停用。主題經由「套用主題」成為全站主題，每站同時使用一套。明暗模式仍是個人偏好。「更多操作」提供詳細資訊，以及目前狀態允許的版本切換、解除安裝與移除操作。解除安裝會清除安裝狀態，套件仍可再次安裝。移除套件會刪除所有版本和安裝設定。操作前請先停用外掛或語言包，或切換到其他主題。

## 套件目錄與復原

預設目錄是 `data/plugins`，可用 `DASH_PLUGINS_DIR` 設定絕對路徑。套件放在 `<外掛目錄>/packages/<id>/<version>/`。每個版本對應一份固定內容，發布變更時新增版本目錄，瀏覽器會依版本區分資產快取。備份時一起保留外掛目錄與資料庫。多個 Dash 程序共用同一站點時，使用支援同一套檔案鎖與原子替換的共享目錄。若異常終止留下 `write.lock`，先停止所有 Dash 程序並確認無正在進行的管理操作，再移除該鎖檔。

維運者放入的主題 JavaScript 會在 Dash 網頁同一來源執行，能接觸當前頁面與同源 API，因此請像部署應用程式一樣審核套件。管理頁上傳支援資料型功能外掛和語言包。套件管理寫入沿用管理員 session 和 CSRF 驗證。

若外部主題缺少必要檔案，Dash 會使用內建 SpeedCloud，外掛頁會提示目前的復原狀態。若主題程式中斷操作，可直接開啟 `/admin/settings/plugins?theme=default` 進入救援介面，或設定 `DASH_FORCE_DEFAULT_THEME=1` 後重啟。網址參數只影響該分頁，切換分類仍可繼續操作。在內建 SpeedCloud 的套件列按「套用主題」，即可將它設為全站主題。

## 套件格式 v1

- `id` 是小寫英文字母開頭的識別碼，可包含數字與連字號。`default` 保留給 Dash。
- `version` 和 `minDashVersion`（選填）使用 `主版.次版.修補版`。`apiVersion` 為 `1`。
- `category` 使用 `plugin`、`theme` 或 `language`，並提供 `name` 與選填的 `description`、`author`。作者欄位最多 100 個字元。

功能外掛的 `dashboardCard` 包含 `title`、`body`，可加上 `url` 和 `linkLabel`。範例見 [儀表板公告](../examples/plugins/dashboard-notice/plugin.json)。語言包使用 `locale` 物件，包含 `code`（例如 `ja-JP`）、`name`、`direction`（`ltr` 或 `rtl`）和 `messages`（鍵值皆為文字翻譯）。新增同一語言只可同時啟用其中一套。內建語言與 `public/locales` 現有的語言優先。

### 主題介面

主題透過 `styles` 列出依序載入的 CSS，可再宣告同目錄下的 `script`。圖片和字型放於 `assets/`，CSS 可使用相對路徑。僅 CSS 的套件以基本版面為底，保留原有主題相容性。含腳本的主題用 `window.SCResDashTheme = function (ui) { ... }` 登錄工廠。Dash 會傳入目前頁面及常用繪製 helpers。工廠可以回傳下列畫面函式，其中省略的畫面函式使用基本版面。

| 函式 | 畫面 |
| --- | --- |
| `renderLogin()` | 登入頁，保留 `/auth/discord` 等登入入口 |
| `renderShell(content, showResources)` | 共用殼層，主內容使用 `id="main-content"` 和 `.main`，讓單頁路由可更新它 |
| `renderDashboard(resources, pluginCards)` | 儀表板。`[data-dashboard-servers]` 接收伺服器列表，`pluginCards` 是已由 Dash 產生的外掛內容 |
| `renderRedeem(logs)` | 兌換與近期紀錄，保留 `#redeem-form` 及 `name="code"` |
| `renderPage(path, content)` | 可重新包裝其他頁面的核心內容，保留表單和操作所需的 ID 與資料屬性 |

可選 hooks 包括 `mount(scope)`、`unmount(scope)`、`applyConfig(config)`、`brandAsset(resolved, role, suppliedValue)`、`attachNavigation()`、`syncNavigation()`、`openNavigation()`、`closeNavigation()`、`stepNavigation(direction)`、`cancelNavigation()`、`navigateFromMenu(link)` 和 `onKeydown(event)`。兩個事件 hook 回傳 `true` 表示已處理事件。主題可用 `messages` 傳入由語言代碼索引的翻譯，其值為鍵值皆為文字的物件。

殼層使用 `data-nav` 前往站內頁面、`data-sidebar-toggle`／`data-sidebar-close` 管理共用側欄、`data-user-toggle`／`data-language-menu`／`data-language-option` 管理帳戶選單，以及 `data-theme-toggle` 切換明暗。沿用 API、驗證與表單合約才能保持現有站點功能。

救援介面與基本版面的設計參考 Damir Sokolovsky 的 [unslop](https://github.com/heydamir/unslop) 方法。
