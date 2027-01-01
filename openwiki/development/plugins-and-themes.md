---
type: development
title: 外掛套件、主題與救援
description: 從管理員控制台管理功能外掛、主題和語言包。說明 pluginManifest.js 的集中驗證、plugin:check、ZIP 上傳與主機安裝的差異、無法讀取的套件、寫入鎖、套件狀態如何生效，以及主題失效時如何回到可操作的介面。
tags: [plugins, themes, locales, recovery, admin]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-30T13:39:35.032Z
sources:
  - id: openwiki-source-cc5abd187cb86d9bc064190b
    resource: repo://docs/PLUGINS.md
  - id: openwiki-source-2de5970ab1841f0fb3a5a4a6
    resource: repo://public/assets/app/admin-plugins.js
  - id: openwiki-source-a9759771ef995dc073bda38d
    resource: repo://public/assets/app/branding.js
  - id: openwiki-source-28438147ed6cbfc26ce25ba9
    resource: repo://public/assets/app/events.js
  - id: openwiki-source-6676490382e13f8924d89fae
    resource: repo://public/assets/app/extend-theme.js
  - id: openwiki-source-fcb81264929a41b7cf6f6aa5
    resource: repo://public/assets/app/member.js
  - id: openwiki-source-7e0be5961e44f6aa6fe03e03
    resource: repo://public/assets/app/router.js
  - id: openwiki-source-09668f81f7c9f6b9883f0f84
    resource: repo://public/assets/app/startup.js
  - id: openwiki-source-fc7c8e1a33355a124f21712f
    resource: repo://public/assets/app/theme.js
  - id: openwiki-source-ac0df4681c932e9fc2083ae6
    resource: repo://scripts/plugin-check.js
  - id: openwiki-source-cd3e45085ed62ffbd4f86662
    resource: repo://src/api.js
  - id: openwiki-source-a4f5cf3b968431b367b0ab3f
    resource: repo://src/server.js
  - id: openwiki-source-b47ab9cabe606107c0c5cfff
    resource: repo://src/services/pluginManifest.js
  - id: openwiki-source-2f2b5a5f16a4c394d5a04abd
    resource: repo://src/services/plugins.js
  - id: openwiki-source-07e2d793f64509b37854c58f
    resource: repo://tests/api.test.js
  - id: openwiki-source-1519b21d5e104e165103c0e0
    resource: repo://tests/extend-theme.test.js
  - id: openwiki-source-d7c1a75850f60c19e44908ba
    resource: repo://tests/plugins.test.js
  - id: openwiki-source-0fab86ca46c56f584bd4cf54
    resource: repo://tests/site-brand.test.js
  - id: openwiki-source-74c902271a3b75a6965b803c
    resource: repo://tests/theme-recovery.test.js
generated: { by: "claude-code", at: "2027-01-01T16:00:56.117Z" }
---

# 外掛套件、主題與救援

從「管理員控制台 → 系統設定 → 外掛」開啟 `/admin/settings/plugins`。外掛目錄呈現各套件的可用版本、安裝狀態和啟用狀態。Dash 的套件包括儀表板公告或連結、站點主題與語言包。對外的套件格式與主題介面以 [docs/PLUGINS.md](../../docs/PLUGINS.md) 為準，本頁說明實作的分工與檢查點。

## 來源與權限

| 類別 | 套件進入目錄 | 生效方式 |
| --- | --- | --- |
| 功能外掛 | 後台上傳 ZIP，或由維運者放入套件目錄 | 安裝後啟用，將 `dashboardCard` 提供給會員儀表板 |
| 主題 | 隨 Dash 提供的 SpeedCloud，或由維運者在主機安裝套件與資產 | 在後台「套用主題」，設定全站主題 |
| 語言包 | 後台上傳 ZIP，或由維運者放入套件目錄 | 安裝後啟用，讓使用者可選該語言 |

`/api/admin/plugins` 使用有效的管理員 session，寫入驗證 CSRF。上傳以 `Content-Type: application/zip` 送出，ZIP 上限為 4 MB、最多 256 個項目。伺服器只從 ZIP 根目錄或第一層資料夾讀取唯一一份 `plugin.json` 並核對 CRC，其他檔案不會保存；驗證通過後寫入套件目錄。上傳完成後，仍需在目錄安裝及啟用。每次匯入與管理操作都寫入管理日誌 `admin_plugin_update`，內容含動作、套件 ID 與版本。

主題可能包含在站點同一來源執行的 JavaScript，只能由維運者在主機部署及審核；以 ZIP 上傳主題會得到 `PLUGIN_THEME_HOST_INSTALL`。

## 套件格式的集中驗證

`src/services/pluginManifest.js` 是套件格式 v1 唯一的驗證來源。後台上傳、主機套件目錄掃描、選定主題的讀取與 `npm run plugin:check` 都呼叫同一組函式，因此錯誤代碼與欄位一致。

- **共通欄位**：`id` 為小寫英文字母開頭、最多 63 字元，`default` 保留給內建主題；`version` 為「主版.次版.修補版」；`apiVersion` 必須是 `1`；`minDashVersion` 選填，高於目前 Dash 版本時可上傳但無法安裝或啟用。
- **功能外掛**：`dashboardCard` 需有 `title` 與 `body`；提供 `url` 時必須是 http 或 https、不含帳號密碼，且要有 `linkLabel`。
- **語言包**：`locale.code` 不可使用內建的 `zh-TW`、`en-US`，方向為 `ltr` 或 `rtl`，翻譯 1 到 2200 筆。
- **主題**：只接受主機目錄中的套件。`styles` 最多 12 個 `.css`，沒有 `script` 時至少一個；`script` 是 `.js` 入口，會先以 `vm.Script` 做語法檢查。資產必須位於套件目錄內、副檔名在允許清單中且不超過 16 MB。`baseStyles` 選填布林值，預設 `true`，會先套用 SpeedCloud 的 CSS；整套樣式都自己寫的主題才設為 `false`。

驗證失敗時拋出 `PLUGIN_*` 代碼，並以 `field` 指向出問題的欄位，例如 `dashboardCard.body` 或 `styles[0]`，解析器訊息放在 `detail`。

### plugin:check 與範例

`npm run plugin:check -- <套件目錄或 .zip> [...]` 用同一套規則檢查套件，列出錯誤代碼、欄位與修正提示。套件已放在 `packages/<id>/<version>/` 結構內時，另外核對資料夾名稱與 `plugin.json` 是否一致。加上 `--json` 會輸出機器可讀結果，CI 要用 `npm run -s plugin:check -- <路徑> --json`，否則 npm 會先印出自己的訊息。任一項失敗時結束代碼為 1。

`examples/plugins/` 提供四個範例：只有 `plugin.json` 的 `dashboard-notice`、部分翻譯的 `language-ja`、只換色彩變數的純 CSS 主題 `theme-css-palette`，以及換掉標語、吉祥物與主色的腳本主題 `theme-script-starter`。`tests/plugins.test.js` 要求每個範例都通過驗證，修改格式規則時也要讓範例保持有效。

## 套件版本與狀態

`DASH_PLUGINS_DIR` 預設為 `data/plugins`。套件與資產位於 `packages/<id>/<version>/`，`state.json` 記錄已安裝的版本、啟用狀態及站點選定的主題。套件上傳遇到同 ID、同版本時回傳 `PLUGIN_VERSION_EXISTS`；發布改動應另開版本。安裝與切換版本會核對套件類別及最低支援的 Dash 版本；更新已安裝套件時沿用啟用狀態。

解除安裝移除選用的版本與狀態，套件檔案可供重新安裝。移除則刪除該套件的所有版本：先把目錄改名為暫存名稱，狀態寫入成功後才刪除，寫入失敗時搬回原處。啟用中的功能外掛或語言包、站點選定的主題均需先停用或切換，才能解除安裝或移除，否則回傳 `PLUGIN_IN_USE`。內建 SpeedCloud 只能套用，不能解除安裝。

所有寫入都在目錄寫入鎖 `write.lock` 內進行，鎖檔記錄程序 ID 與建立時間；`state.json` 以暫存檔寫入後再替換。鎖已存在時回應 `PLUGIN_BUSY`（409）。異常終止留下的鎖超過 10 分鐘視為過期，下一次操作會移除並在伺服器紀錄留下警告。多個 Dash 程序共用同一站點時，外掛目錄必須放在支援同一套檔案鎖與原子替換的共享位置。備份時同時保留資料庫及整個外掛目錄，便於重建版本與啟用狀態。

## 目錄與無法讀取的套件

`catalog()` 掃描套件目錄後回傳三類資訊：

- **items**：內建 SpeedCloud 與每個可讀取或已安裝的套件，包含已安裝版本、是否啟用、是否使用中、各版本是否相容、最新相容版本與 `updateAvailable`。已安裝版本缺檔或不相容時標為 `unavailable`。
- **issues**：無法讀取的版本，例如資料夾名稱不符規則、與 `plugin.json` 的 `id`、`version` 不一致、JSON 損毀或主題資產缺漏。每筆附錯誤代碼、欄位與細節。後台在列表上方顯示「N 個套件版本無法讀取」，展開可看到 `packages/<id>/<version>` 路徑與原因。修正檔案後重新整理即可。
- **主題狀態**：`configuredTheme` 是站點設定的主題，`activeTheme` 是實際使用的主題，`forcedDefault` 表示主機強制使用 SpeedCloud。

讀取選定套件時以 `plugin.json` 的修改時間與大小做快取，每次寫入後清除。

## 頁面如何取得套件

- `/api/bootstrap` 的 `pluginCards` 與 `languages` 來自 `publicExtensions()`，只包含已啟用且相容的套件。已啟用的語言包由 `/_dash-language/<id>/<version>/<code>.json` 提供給前端，缺少的鍵沿用英文。啟用語言包前會檢查是否與其他已啟用的語言包同碼，衝突時回傳 `PLUGIN_LANGUAGE_CONFLICT`。
- SpeedCloud 是唯一的基本版面，位於 `src/themes/speedcloud/`。`sendIndex` 一律先放入 SpeedCloud 的樣式與腳本，再放站點選用的外部主題；外部主題只提供要改的部分，其餘沿用 SpeedCloud。主題資產使用 `/_dash-theme/<id>/<version>/…`，只提供 manifest 列出的 `styles`、`script`，以及 `assets/` 下非 JS、CSS 的檔案，回應帶一小時快取並以 ETag 重新驗證。首頁連結的樣式與腳本網址另帶內容雜湊，所以內容一變就會重新下載，不必升版。主題設定 `"baseStyles": false` 時，SpeedCloud 的樣式標籤仍在頁面上，但標成 `disabled`，主題故障時才啟用。
- 腳本主題以 `window.SCResDashTheme = function (ui) { … }` 登錄工廠。Dash 在所有前端模組載入後，把凍結的 `ui` 物件傳入，`extend-theme.js` 把主題回傳的內容疊在 SpeedCloud 上：省略的函式沿用 SpeedCloud，`messages` 逐句合併，`mount` 與 `unmount` 先執行 SpeedCloud 的再執行主題的，`brandAsset` 回傳 `undefined` 的圖片沿用 SpeedCloud。主題自己提供 `renderShell` 時，SpeedCloud 的導覽 hooks 不會沿用。Dash 的函式不在 `window` 上，主題只能使用 `ui` 提供的部分，其中產生標記的函式（例如 `icon`、`pageHead`）回傳一般字串。SweetAlert2 在頁面畫好後才載入，主題初始化時 `window.Swal` 可能還不存在。`ui` 的內容與復原方式見 [前端與多語言](frontend-and-locales.md#站點品牌與主題)。頁面操作仍沿用核心路由、表單與 API。使用者的明暗選擇是個人偏好，切換時的暈開動畫由 Dash 處理，主題不必另做；`brandAsset` 依明暗回傳不同圖片時，Dash 會等圖片載入再開始，最多 0.3 秒。

### 兌換頁的收據

`renderRedeem(logs, receipt)` 的 `receipt` 只在剛兌換成功時有內容，其他時候是 `null`。有內容時，主題在表單的位置放 `ui.redeemReceipt(receipt)`，它畫出項目、數量與「再兌換一組」按鈕，一次顯示三項，超過時在清單內捲動。只接收 `logs` 的舊主題不必修改：頁面沒有 `[data-redeem-receipt]` 時，Dash 改用對話框請會員看下方的紀錄，所以紀錄要放在表單下方。紀錄用 `ui.logList(logs)`，會員可展開查看獲得的內容；傳入 `{ showType: false }` 會省略每列的動作名稱。資料來源與解析方式見[兌換收據與操作紀錄](frontend-and-locales.md#兌換收據與操作紀錄)。

## 判斷現在在哪一種版面

管理目錄分別回報已設定與實際使用的主題。已選的外部主題缺檔或版本不相容時，站點回到內建 SpeedCloud，管理員仍可查到原本的主題選擇。

若主題在瀏覽器內妨礙操作，可開啟 `/admin/settings/plugins?theme=default`。此參數讓該分頁改用 SpeedCloud，站內換頁時會保留，站點設定仍可在目錄裡選擇。繪製函式拋錯或回傳空白時，`renderThemeView()` 會卸載主題並改用 SpeedCloud 重畫。SpeedCloud 沒有 `renderPage`，所以這個函式失敗時顯示頁面原本的內容，`render()` 再整頁重畫一次，清掉主題留下的部分。沒有要修改的頁面請原樣回傳 `content`。改用 SpeedCloud 只影響目前這次瀏覽，重新整理後會再載入站點選用的主題。若需要整站先回到 SpeedCloud，維運者可設定 `DASH_FORCE_DEFAULT_THEME=1` 後重啟；此時套用其他主題會回傳 `PLUGIN_DEFAULT_FORCED`。將內建 SpeedCloud 設回站點主題可在目錄中選擇「套用主題」；解除強制設定後，伺服器會按站點設定載入。

## 舊版主題

0.7.0 與更早的版本讓外部主題疊在另一套簡易版面上，那套版面已移除。為舊版製作的主題需要調整，項目見 [docs/PLUGINS.md 的「從舊版主題升級」](../../docs/PLUGINS.md#從舊版主題升級)。

## 修改與驗證

套件格式、主題工廠的函式與殼層契約見[套件格式 v1](../../docs/PLUGINS.md#套件格式-v1)。修改驗證規則時同步更新 `docs/PLUGINS.md`、`plugin:check` 的欄位提示與範例。

主題的登出須用按鈕，例如 `<button type="button" data-logout>`，由 Dash 送出帶 CSRF token 的 POST。舊主題的 `/auth/logout` 連結在頁面內點擊仍可登出，直接開啟該網址只會回到儀表板。

| 測試 | 涵蓋內容 |
| --- | --- |
| `tests/plugins.test.js` | 範例通過驗證、SpeedCloud 先於外部主題載入、錯誤指向欄位、目錄回報無法讀取的套件與可用更新、過期寫入鎖、`plugin:check` 的目錄與 ZIP 檢查 |
| `tests/extend-theme.test.js` | 外部主題只改一部分時，其餘沿用 SpeedCloud |
| `tests/theme-recovery.test.js` | `renderPage` 與其他繪製函式拋錯、沒有回傳或回傳空白時改用 SpeedCloud，頁面內容仍在 |
| `tests/site-brand.test.js` | 首頁的主題檔案網址帶內容雜湊、`?theme=default` 不載入外部主題 |
| `tests/api.test.js` | 權限與 CSRF、ZIP 匯入與大小限制、安裝、啟用、更新與移除、使用中套件的保護、主題復原與語言衝突 |

改到主題頁面時，以隔離環境檢查套用前後的實際畫面與基礎操作。

相關主題：[前端與多語言](frontend-and-locales.md)、[HTTP 請求](../architecture/http-requests.md)、[執行架構與資料所有權](../architecture/runtime-and-data.md)、[安裝與維護](../operations/setup-testing-and-wiki.md)。
