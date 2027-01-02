# 外掛與主題

Dash 的站點套件分三類。管理員從 **管理員控制台 → 系統設定 → 外掛**（`/admin/settings/plugins`）安裝、啟用與切換版本。

| 類別 | 用途 | 安裝來源 |
| --- | --- | --- |
| 功能外掛 | 在會員儀表板加上公告或連結卡片 | 後台上傳 ZIP，或由維運者放入套件目錄 |
| 主題 | 改變登入頁、站點框架、儀表板、區塊版面及互動 | 只能由維運者放入套件目錄 |
| 語言包 | 新增可選語言，缺少的翻譯沿用 en-US | 後台上傳 ZIP，或由維運者放入套件目錄 |

SpeedCloud 是隨 Dash 提供的預設主題，也是所有主題共用的基本版面。Dash 只維護這一套；想要不同外觀的站點自行製作主題，在 SpeedCloud 上改寫需要的部分，沒寫到的部分沿用 SpeedCloud。使用原先內建主題的站點升級後會使用內建 SpeedCloud，已選用的外部主題會繼續使用（見[從舊版主題升級](#從舊版主題升級)）。

本文分四部分：[管理外掛](#管理外掛)給站點管理員，[套件目錄與復原](#套件目錄與復原)給主機維運者，[開發套件](#開發套件)與[套件格式 v1](#套件格式-v1)給套件作者，最後是[錯誤代碼](#錯誤代碼)。

## 管理外掛

列表可依分類和狀態篩選，也可搜尋名稱、描述、作者、套件 ID 或版本。每列的操作都在列尾的「⋯」選單。

| 狀態 | 意義 | 可做的事 |
| --- | --- | --- |
| 可安裝 | 套件已上傳或放入目錄，尚未安裝 | 選單的「安裝」安裝最新的相容版本，也可選其他版本 |
| 已啟用／已停用 | 功能外掛或語言包已安裝 | 啟用或停用；選單可切換版本、解除安裝、移除 |
| 已安裝／套用中 | 主題已安裝；「套用中」代表全站目前的主題 | 選單的「套用主題」設為全站主題，每站同時使用一套 |
| 版本不相容 | 每個版本都需要較新的 Dash | 版本欄顯示需要的 Dash 版本；升級 Dash 後即可安裝 |
| 套件無法使用 | 已安裝版本的檔案遺失或不相容 | 選單改用其他版本，或修好檔案後重新整理 |

- **更新版本。** 已安裝的套件有較新的相容版本時，版本號下方會顯示「可更新至 x.y.z」，選單最上面就是「更新至 x.y.z」。選單另列出其他可用版本，舊版顯示為「改用 x.y.z」，方便退回。
- **上傳套件。** 按右上角「上傳套件」選擇 ZIP（4 MB 以內）。壓縮檔根目錄或第一層資料夾放一份 `plugin.json`，系統只讀取這份資訊檔。上傳後清單會切到該套件的分類並標示它，再從該列選單按「安裝」或「更新至」完成。上傳失敗時，訊息會指出 `plugin.json` 中要修正的欄位，例如 `dashboardCard.body`。
- **解除安裝與移除。** 解除安裝只清除安裝狀態，套件仍留在清單中可再安裝。移除會刪除該套件所有版本與安裝設定。使用中的外掛、語言包或主題需先停用或切換到其他主題，相關選項在此之前無法選取。
- **無法讀取的套件。** 套件目錄中格式錯誤的版本不會出現在清單。頁面上方會列出「N 個套件版本無法讀取」，展開可看到路徑、原因與出錯的欄位。修正後重新整理頁面即可。

明暗模式仍是個人偏好，主題只決定全站外觀。

## 套件目錄與復原

預設目錄是 `data/plugins`，可用 `DASH_PLUGINS_DIR` 設定絕對路徑。套件放在 `<外掛目錄>/packages/<id>/<version>/`，資料夾名稱必須與 `plugin.json` 的 `id`、`version` 相同。每個版本對應一份固定內容；發布變更時新增版本目錄，瀏覽器會依版本區分資產快取。備份時一起保留外掛目錄與資料庫。

外掛目錄中的 `state.json` 記錄安裝狀態，`write.lock` 確保同一時間只有一項管理操作在寫入，其他操作會回應 `PLUGIN_BUSY`，稍後再試即可。多個 Dash 程序共用同一站點時，使用支援同一套檔案鎖與原子替換的共享目錄。鎖檔內記錄建立的程序與時間；異常終止留下的鎖檔超過 10 分鐘後，下一次管理操作會自動清除並在伺服器紀錄留下警告。

維運者放入的主題 JavaScript 會在 Dash 網頁同一來源執行，能接觸當前頁面與同源 API，因此請像部署應用程式一樣審核套件。後台上傳只接受資料型的功能外掛和語言包。套件管理寫入沿用管理員 session 和 CSRF 驗證，並寫入操作日誌（含套件 ID 與版本）。

若外部主題缺少必要檔案，或繪製函式拋出錯誤、回傳空白，Dash 會改用內建 SpeedCloud，外掛頁會提示目前的狀態。若主題讓畫面無法操作，可直接開啟 `/admin/settings/plugins?theme=default` 改用 SpeedCloud，或設定 `DASH_FORCE_DEFAULT_THEME=1` 後重啟。網址參數只影響該分頁，切換分類仍可繼續操作。在內建 SpeedCloud 那列的選單按「套用主題」，即可將它設為全站主題。

## 開發套件

不需要站點的 `.env`、Discord 或面板。準備 Git 與 Node.js 24 以上，下載專案並安裝依賴，以下的指令都在專案目錄執行：

```sh
git clone https://github.com/speedtwcloud/SCResDash.git
cd SCResDash
npm ci
```

### 1. 從範例開始

| 範例 | 類別 | 示範 |
| --- | --- | --- |
| [dashboard-notice](../examples/plugins/dashboard-notice/plugin.json) | 功能外掛 | 只有 `plugin.json` 的儀表板公告卡片，可直接壓成 ZIP 上傳 |
| [language-ja](../examples/plugins/language-ja/plugin.json) | 語言包 | 部分翻譯的日文語言包，缺少的鍵沿用 en-US |
| [theme-css-palette](../examples/plugins/theme-css-palette/plugin.json) | 主題 | 純 CSS 主題，只換 SpeedCloud 的色彩變數 |
| [theme-script-starter](../examples/plugins/theme-script-starter/plugin.json) | 主題 | 腳本主題，換掉 SpeedCloud 的標語、吉祥物與主色，其餘畫面不變 |

把最接近的範例複製一份，再修改裡面的 `id`、`version`、`name` 與內容。以腳本主題為例：

```sh
cp -r examples/plugins/theme-script-starter my-theme
```

### 2. 檢查套件

```sh
npm run plugin:check -- my-theme
```

`plugin:check` 使用與 Dash 相同的驗證規則，可檢查套件目錄或 ZIP，並對每個錯誤說明原因與欄位要求。資料夾放在 `packages/<id>/<version>/` 下時，也會比對資料夾名稱。一次可檢查多個路徑，有錯誤時結束代碼為 1。CI 需要 JSON 結果時，執行 `npm run -s plugin:check -- my-theme --json`。上傳時 Dash 另外會確認版本沒有重複。

### 3. 在本機預覽

```sh
npm run ui:preview -- --plugin my-theme
```

預覽服務使用獨立的暫存資料庫與外掛目錄。`--plugin` 可重複指定：功能外掛與語言包會安裝並啟用，主題會安裝並套用。開啟輸出的登入網址即可操作，按 Ctrl+C 結束，暫存資料會清除。預設以管理員登入，加上 `--role user` 改用一般會員。埠號 3110 被占用時加上 `--port 0`。要批次截圖時執行 `npm run ui:audit -- --route /dashboard --plugin my-theme`。

### 4. 發布

- **功能外掛與語言包：** 將 `plugin.json` 壓成 ZIP，放在根目錄或第一層資料夾，交給管理員從後台上傳。
- **主題：** 將整個版本資料夾交給維運者，放到 `<外掛目錄>/packages/<id>/<version>/` 後，在外掛頁重新整理並安裝。
- 每次發布都提高 `version`，不要覆寫已發布的版本目錄。需要新版 Dash 才能運作時，設定 `minDashVersion`，舊版 Dash 會顯示「版本不相容」而不會載入。

## 套件格式 v1

所有套件共用下列欄位。超過字數上限時會回報欄位名稱，部分 emoji 會算成兩個字元。

| 欄位 | 必填 | 規則 |
| --- | --- | --- |
| `id` | 是 | 小寫英文字母開頭，可含數字與連字號，最多 63 字元。`default` 保留給 Dash |
| `version` | 是 | `主版.次版.修補版`，例如 `1.2.0`。每段是 0–999999 的整數，不接受 `01.2.0` 或 `1.2.0-beta` |
| `apiVersion` | 是 | 目前為 `1` |
| `category` | 是 | `plugin`、`theme` 或 `language` |
| `name` | 是 | 最多 100 字元 |
| `description` | 否 | 最多 500 字元 |
| `author` | 否 | 最多 100 字元 |
| `minDashVersion` | 否 | 需要的最低 Dash 版本，格式同 `version` |

`plugin.json` 須為 UTF-8 的 JSON 物件，大小不超過 1 MB。

### 功能外掛

`dashboardCard` 物件決定儀表板上的卡片。

| 欄位 | 必填 | 規則 |
| --- | --- | --- |
| `dashboardCard.title` | 是 | 最多 100 字元 |
| `dashboardCard.body` | 是 | 最多 1,200 字元，保留換行 |
| `dashboardCard.url` | 否 | `http` 或 `https` 網址，不可含帳號密碼，最多 1,000 字元。在新分頁開啟 |
| `dashboardCard.linkLabel` | 有 `url` 時 | 連結按鈕文字，最多 80 字元 |

### 語言包

| 欄位 | 必填 | 規則 |
| --- | --- | --- |
| `locale.code` | 是 | 小寫語言代碼加上地區或文字，例如 `ja-JP`、`zh-Hans-CN`，只寫 `ja` 不行。內建的 `zh-TW`、`en-US` 不可使用 |
| `locale.name` | 是 | 語言選單顯示的名稱，最多 80 字元 |
| `locale.direction` | 是 | `ltr` 或 `rtl` |
| `locale.messages` | 是 | 1 到 2,200 筆翻譯。鍵由英數、底線、點或連字號組成，最多 120 字元，值為最多 3,000 字元的文字，可使用 `{name}` 等變數 |

翻譯鍵與 `public/locales/en-US` 相同，缺少的鍵沿用 en-US。內建語言與 `public/locales` 已有的語言優先；同一語言只可同時啟用一套語言包。

### 主題

| 欄位 | 必填 | 規則 |
| --- | --- | --- |
| `styles` | 沒有 `script` 時 | 依序載入的 CSS，最多 12 個，路徑相對於版本資料夾 |
| `script` | 否 | 一個 `.js` 入口檔，安裝時會做語法檢查 |
| `baseStyles` | 否 | 布林值，預設 `true`，會先載入 SpeedCloud 的 CSS。整套樣式都自己寫時設為 `false` |

資產需放在版本資料夾內，單檔不超過 16 MB，副檔名限 `.css`、`.js`、`.svg`、`.png`、`.jpg`、`.jpeg`、`.webp`、`.ico`、`.woff`、`.woff2`。圖片和字型必須放在版本資料夾的 `assets/` 裡，放在其他位置會讀不到，CSS 以相對路徑引用。檔名與資料夾名稱只能使用英數、`.`、`_`、`-`，並以英數開頭。

主題的 CSS 排在 SpeedCloud 之後載入，覆寫下列變數即可換色（見 `theme-css-palette`）。明暗模式分別以 `body[data-theme="light"]` 和 `body[data-theme="dark"]` 指定。

| 變數 | 用途 |
| --- | --- |
| `--club-accent`、`--club-accent-hover` | 主要按鈕與選單選中項目的底色，上面是白字，請確認對比足夠 |
| `--club-ink`、`--community-sky` | 強調文字、標語第二行與圖示 |
| `--club-sky`、`--club-lilac`、`--club-pink` | 標語區、歡迎區與卡片的漸層底色 |
| `--text`、`--muted`、`--line`、`--line-strong` | 內文、次要文字與線條 |

頁面背景、區塊與側欄的顏色來自後台的儀表板設定，由站長決定，主題的 CSS 變數不會蓋過它們。

## 主題介面

腳本主題用 `window.SCResDashTheme = function (ui) { ... }` 登錄工廠。工廠回傳的物件會疊在 SpeedCloud 上，只需包含要改的部分：

- 省略的繪製函式與 hooks 沿用 SpeedCloud。
- `messages` 逐句合併，只寫要換的句子。原文與鍵名見 [SpeedCloud 的 theme.js](../src/themes/speedcloud/theme.js)。
- `mount` 與 `unmount` 會先執行 SpeedCloud 的，再執行主題的。
- `brandAsset` 回傳 `undefined` 的圖片沿用 SpeedCloud。吉祥物的 `role` 是 `mascot`，換掉它就會更新登入頁、歡迎區、空白與載入畫面。
- 自己提供 `renderShell` 時，SpeedCloud 的導覽 hooks 與 `onKeydown` 不會沿用，因為它們只適用於 SpeedCloud 的選單。

主題腳本以一般 `<script>` 載入，工廠在 Dash 的所有模組載入後才被呼叫；Dash 的函式不在 `window` 上，請一律使用 `ui` 提供的部分。SweetAlert2 在頁面畫好後才載入，主題初始化時 `window.Swal` 可能還不存在。範例見 [theme-script-starter](../examples/plugins/theme-script-starter/theme.js)。

### 繪製函式

| 函式 | 畫面 |
| --- | --- |
| `renderLogin()` | 登入頁，保留 `/auth/discord` 等登入入口 |
| `renderShell(content, showResources)` | 共用殼層，主內容使用 `id="main-content"` 和 `.main`，讓單頁路由可更新它 |
| `renderDashboard(resources, pluginCards)` | 儀表板。`[data-dashboard-servers]` 接收伺服器列表，`pluginCards` 是已由 Dash 產生的外掛卡片 |
| `renderRedeem(logs, receipt)` | 兌換與近期紀錄，保留 `#redeem-form` 及 `name="code"`。紀錄用 `ui.logList` 顯示，會員可展開查看翻譯後的獲得項目與數量。剛兌換成功時 `receipt` 有內容，請在表單的位置改放 `ui.redeemReceipt(receipt)`；其他時候是 `null`。沒有放收據的主題，Dash 會改用對話框請會員看下方的紀錄，所以紀錄要放在表單下方 |
| `renderPage(path, content)` | 包裝其他頁面的核心內容，保留表單和操作所需的 ID 與資料屬性 |

繪製函式必須回傳非空白的 HTML 字串。拋出錯誤或回傳空白時，Dash 會卸載主題並改用 SpeedCloud，避免整站無法操作。`renderPage` 出錯時也一樣，沒有要修改的頁面請原樣回傳 `content`，不要省略回傳值。

`renderPage` 會套用在登入後的每個頁面，包含 `/admin` 後台。登入頁由 `renderLogin` 負責。除非刻意改寫後台，請對 `/admin` 開頭的路徑原樣回傳 `content`，讓管理員控制台保有一致版面。文字插入 HTML 前請用 `ui.escapeHtml` 處理。

### 可選 hooks

| Hook | 時機 |
| --- | --- |
| `mount(scope)`／`unmount(scope)` | 主題內容掛上或移除時，用於註冊與清除事件、計時器 |
| `applyConfig(config)` | 站點設定（品牌、連結等）載入或變更時 |
| `brandAsset(resolved, role, suppliedValue)` | 決定 logo、favicon 等品牌圖片網址；回傳 `undefined` 沿用 SpeedCloud 的圖片 |
| `loadingArt()` | 使用者區域載入中的插圖 HTML。後台固定使用進度線與骨架列 |
| `feedbackArt(kind)` | 使用者區域回饋狀態的插圖 HTML，`kind` 目前為 `empty`、`search`、`error` 或 `offline`，遇到其他值請回傳通用插圖；啟動失敗畫面也使用它。SpeedCloud 已提供這個 hook，要換回饋插圖請覆寫它，或用 `brandAsset` 換吉祥物 |
| `emptyArt()` | 空白狀態的備用插圖，`feedbackArt('empty')` 沒有回傳內容時使用 |
| `attachNavigation()`、`syncNavigation()`、`openNavigation()`、`closeNavigation()`、`stepNavigation(direction)`、`cancelNavigation()` | 自訂導覽的建立、同步、開關與鍵盤移動 |
| `navigateFromMenu(link)`、`onKeydown(event)` | 回傳 `true` 表示主題已處理該事件，Dash 不再處理 |
| `messages` | 由語言代碼索引的翻譯物件，例如 `{ 'zh-TW': { 'my.key': '…' }, 'en-US': { … } }`。會覆寫同語言的核心與 SpeedCloud 文字。目前語言沒有提供的鍵，先用 Dash 原本的文字，都沒有時才用主題的 en-US。會員使用語言包時，順序是語言包、主題的同語言文字、主題的 en-US、Dash 的 en-US |

### `ui` 參數提供的工具

| 名稱 | 用途 |
| --- | --- |
| `root`、`state` | 應用程式根節點與目前狀態（`state.bootstrap` 含使用者、設定與資源） |
| `t(key, values)` | 取得翻譯文字並代入變數 |
| `escapeHtml(text)` | 將文字轉成可安全插入 HTML 的字串 |
| `icon(name)` | Dash 內建圖示，例如 `home`、`plus`、`gift`、`settings`、`external` |
| `navigate(path)` | 單頁路由前往站內路徑 |
| `syncShellState()` | 依目前路徑與狀態更新殼層的導覽、選單與語言 |
| `pageHead(title, subtitle, actions)` | 標準頁首 |
| `navItems` | 會員導覽項目清單（路徑、翻譯鍵、圖示） |
| `brandImage(value, role, surface, className, alt)`、`refreshBrandImages()` | 繪製或更新品牌圖片 |
| `brandLockup(value, surface, className, config)` | 繪製站點標誌。站長選了圖片就顯示該圖片，否則顯示網站圖示與站名 |
| `communityLink(className)` | 社群（Discord）連結按鈕；未設定時回傳空字串 |
| `avatar(user)`、`greeting()` | 使用者頭像與依時段的問候語 |
| `resourceStrip()`、`resourceDefinitions(resources)`、`resourceCard(item, index)` | 資源用量條與卡片 |
| `dashboardServerLoading()` | 儀表板伺服器列表的載入狀態 |
| `logList(logs, { showType })` | 操作紀錄列表。列表只有一種動作時，`showType: false` 會省略每列的動作名稱 |
| `redeemReceipt(receipt)` | 剛兌換到的項目、數量與「再兌換一組」按鈕，用在 `renderRedeem`。一次顯示三項，超過時在清單內捲動 |
| `number(value)`、`formatShortDate(value)`、`clampPercent(value, fallback)` | 數字、日期與百分比格式 |

### 殼層合約

殼層使用 `data-nav` 前往站內頁面、`data-sidebar-toggle`／`data-sidebar-close` 管理共用側欄、`data-user-toggle`／`data-language-menu`／`data-language-option` 管理帳戶選單，`data-theme-toggle` 切換明暗，以及 `data-logout` 登出。登出須用按鈕，例如 `<button type="button" data-logout>`，Dash 會送出帶 CSRF token 的 POST。舊主題的 `/auth/logout` 連結在頁面內點擊仍可登出，直接開啟該網址只會回到儀表板。沿用 API、驗證與表單合約才能保持現有站點功能。

切換明暗時，Dash 會讓新配色從按下的 `data-theme-toggle` 按鈕暈開到整個畫面，每套主題都適用，主題不必另做動畫。`brandAsset` 依 `ui.state.theme` 回傳不同圖片時，Dash 會先等圖片載入（最多 0.3 秒）再開始，讓標誌與畫面一起變化。

### 動畫

Dash 用 GSAP 播放組件的進場、按壓、展開與數字變化。它依 Dash 的共用 class 找到組件，所以主題沿用這些 class 就會有動畫，不必另外處理。動畫會以主題最後的樣子為終點，結束後還原行內樣式，不會改變主題的版面與顏色。

- 主題為某個組件寫了自己的 CSS `animation` 時，該組件的進場由主題的動畫負責，GSAP 不會介入。
- 主題腳本的工廠回傳 `motion: false`，就會在使用該主題時停用全部 GSAP 動畫。
- `<html>` 有 `motion-on` 這個 class 時，代表 GSAP 正在負責動畫。只想在沒有 GSAP 時播放的 CSS 動畫，可以用 `html:not(.motion-on)` 限定。
- 不要依賴 `window.gsap`。訪客要求減少動態或檔案沒有載入時，它不存在。

頁尾的署名由 Dash 寫入，每套主題都會顯示，主題不必自己加。預設接在 `.main` 之後，登入頁則放在最後；要換位置時，在標記中放一個 `<footer data-project-credit></footer>`，樣式用 `.project-credit` 覆寫。

### 從舊版主題升級

Dash 0.7.0 與更早的版本，外部主題疊在另一套簡易版面上。那套版面已移除，為舊版製作的主題請檢查：

- 純 CSS 主題覆寫的 `--dash-*` 變數不再有作用，改用上方的 SpeedCloud 變數。
- 含 `script` 且自帶整套樣式的主題，加上 `"baseStyles": false`，維持只載入自己的 CSS。
- 自訂的 `emptyArt` 或 `startupArt` 改寫成 `feedbackArt`。
- 沒有改寫的畫面會變成 SpeedCloud 的外觀。
- 站長清空頁首品牌圖時，`state.bootstrap.config.sidebar_banner` 是空字串，不再代入網站圖示。用 `ui.brandLockup` 會自動顯示圖示與站名。

## 錯誤代碼

後台與 `plugin:check` 使用相同代碼。後台 API 在可定位時另回傳 `field`，指出 `plugin.json` 中的欄位。JSON 語法有誤時，`plugin:check` 會顯示出錯的位置。

| 代碼 | 原因 | 處理方式 |
| --- | --- | --- |
| `PLUGIN_MANIFEST_INVALID` | 欄位缺少、型別錯誤、超過上限，或 `plugin.json` 不是有效 JSON | 依 `field` 修正。`credit.text` 換署名（100 字），`credit.url` 加連結（U+1F60F，LLM 先賣關子） |
| `PLUGIN_ASSET_INVALID` | CSS／JS 路徑無效、檔案不存在、副檔名不支援、超過 16 MB，或腳本語法錯誤 | 確認檔案在版本資料夾內且名稱正確 |
| `PLUGIN_INCOMPATIBLE` | `apiVersion` 不是 `1`，或 `minDashVersion` 格式錯誤 | 修正該欄位 |
| `PLUGIN_THEME_HOST_INSTALL` | 以 ZIP 上傳主題 | 主題請放入主機的套件目錄 |
| `PLUGIN_ARCHIVE_INVALID` | ZIP 無法讀取、超過 256 個項目，或沒有恰好一份 `plugin.json` | 重新壓縮，`plugin.json` 放在根目錄或第一層資料夾 |
| `PLUGIN_PATH_INVALID` | 資料夾不是 `packages/<id>/<version>/`，或與 `plugin.json` 不一致 | 依 `id`、`version` 重新命名資料夾 |
| `PLUGIN_VERSION_EXISTS` | 上傳的版本已存在。已發布的版本不會被覆寫 | 提高 `version` 後再上傳 |
| `PLUGIN_IN_USE` | 嘗試解除安裝或移除使用中的套件 | 先停用，或切換到其他主題 |
| `PLUGIN_LANGUAGE_CONFLICT` | 已有其他啟用的語言包提供同一語言 | 先停用另一套語言包 |
| `PLUGIN_PACKAGE_UNAVAILABLE` | 要安裝或啟用的版本不存在、無法讀取，或需要較新的 Dash | 重新上傳、放回檔案，或升級 Dash |
| `PLUGIN_ACTION_INVALID` | 目前狀態不允許此操作，或請求格式錯誤 | 重新整理頁面後再試 |
| `PLUGIN_BUSY` | 另一項套件變更正在進行 | 稍後再試。一直出現時，等 10 分鐘後再操作一次，異常留下的鎖檔會自動清除 |
| `PLUGIN_DEFAULT_FORCED` | 伺服器設定了 `DASH_FORCE_DEFAULT_THEME=1` | 取消該設定並重啟後才能切換主題 |
| `PLUGIN_STATE_INVALID` | `state.json` 的結構不正確 | 從備份還原外掛目錄 |
| `PLUGIN_CHECK_FAILED` | `plugin:check` 找不到指定的路徑，或無法讀取檔案 | 確認路徑正確且可以讀取 |
