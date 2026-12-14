---
type: development
title: 外掛套件、主題與救援
description: 從管理員控制台管理功能外掛、主題和語言包。說明 ZIP 上傳與主機安裝的差異、套件狀態如何生效，以及主題失效時如何回到可操作的介面。
tags: [plugins, themes, locales, recovery, admin]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-14T12:58:16.871Z
sources:
  - id: openwiki-source-cd3e45085ed62ffbd4f86662
    resource: repo://src/api.js
  - id: openwiki-source-a4f5cf3b968431b367b0ab3f
    resource: repo://src/server.js
  - id: openwiki-source-2f2b5a5f16a4c394d5a04abd
    resource: repo://src/services/plugins.js
  - id: openwiki-source-07e2d793f64509b37854c58f
    resource: repo://tests/api.test.js
generated: { by: "codex", at: "2026-12-14T12:58:16.871Z" }
---

# 外掛套件、主題與救援

從「管理員控制台 → 系統設定 → 外掛」開啟 `/admin/settings/plugins`。外掛目錄呈現各套件的可用版本、安裝狀態和啟用狀態。Dash 的套件包括儀表板公告或連結、站點主題與語言包。

## 來源與權限

| 類別 | 套件進入目錄 | 生效方式 |
| --- | --- | --- |
| 功能外掛 | 後台上傳 ZIP，或由維運者放入套件目錄 | 安裝後啟用，將 `dashboardCard` 提供給會員儀表板 |
| 主題 | 隨 Dash 提供的 SpeedCloud，或由維運者在主機安裝套件與資產 | 在後台「套用主題」，設定全站主題 |
| 語言包 | 後台上傳 ZIP，或由維運者放入套件目錄 | 安裝後啟用，讓使用者可選該語言 |

`/api/admin/plugins` 使用有效的管理員 session，寫入驗證 CSRF。ZIP 上限為 4 MB。伺服器從 ZIP 根目錄或第一層資料夾讀取一份 `plugin.json`，保存驗證過的功能外掛或語言定義。上傳完成後，仍需在目錄安裝及啟用。主題可能包含在站點同一來源執行的 JavaScript，由維運者在主機部署及審核。

## 套件版本與狀態

`DASH_PLUGINS_DIR` 預設為 `data/plugins`。套件與資產位於 `packages/<id>/<version>/`，`state.json` 記錄已安裝的版本、啟用狀態及站點選定的主題。套件上傳遇到同 ID、同版本時回傳衝突；發布改動應另開版本。安裝與切換版本會核對套件類別及最低支援的 Dash 版本；更新已安裝套件時沿用啟用狀態。

解除安裝移除選用的版本與狀態，套件檔案可供重新安裝。移除則刪除該套件的所有版本。啟用中的功能外掛或語言包、站點選定的主題均需先停用或切換，才能解除安裝或移除。Dash 透過目錄中的寫入鎖序列化套件變更，並以暫存檔替換狀態。備份時同時保留資料庫及整個外掛目錄，便於重建版本與啟用狀態。

## 頁面如何取得套件

- `/api/bootstrap` 提供已啟用且相容的儀表板卡片與語言選項。已啟用的語言包由 `/_dash-language/<id>/<version>/<code>.json` 提供給前端，缺少的鍵沿用英文。啟用前會檢查語言代碼衝突。
- `sendIndex` 依站點主題產生 SPA 的 HTML，插入品牌、樣式及主題入口。主題資產使用 `/_dash-theme/<id>/<version>/…`。主題可提供樣式與頁面渲染工廠，頁面操作仍沿用核心路由、表單與 API。使用者的明暗選擇是個人偏好。

## 判斷現在在哪一種版面

管理目錄分別回報已設定與實際使用的主題。已選的外部主題缺檔或版本不相容時，站點回到內建 SpeedCloud，管理員仍可查到原本的主題選擇。

若主題在瀏覽器內妨礙操作，可開啟 `/admin/settings/plugins?theme=default`。此參數讓該分頁使用基本版面與核心頁面，站點設定仍可在目錄裡選擇。若需要整站先以基本版面復原，維運者可設定 `DASH_FORCE_DEFAULT_THEME=1` 後重啟。將內建 SpeedCloud 設回站點主題可在目錄中選擇「套用主題」；解除強制救援後，伺服器會按站點設定載入。

## 修改與驗證

套件格式、主題工廠的函式與殼層契約見[套件格式 v1](../../docs/PLUGINS.md#套件格式-v1)。維護套件管理時可用 `tests/api.test.js` 檢查權限與 CSRF、ZIP 匯入、安裝與啟用、版本切換、使用中套件的保護、主題復原與語言衝突。改到主題頁面時，以隔離環境檢查套用前後的實際畫面與基礎操作。

相關主題：[前端與多語言](frontend-and-locales.md)、[執行架構與資料所有權](../architecture/runtime-and-data.md)、[安裝與維護](../operations/setup-testing-and-wiki.md)。
