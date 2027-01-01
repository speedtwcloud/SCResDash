---
type: guide
title: 一鍵更新與發版簽章
description: 從後台檢查版本、驗證封包、切換與試啟動，到故障復原及發布者簽署流程。
tags: [operations, update, release, signing]
verified:
  - by: openwiki/0.9.0
    at: 2027-01-01T16:00:56.117Z
sources:
  - id: openwiki-source-3c099d9af7cba6b30d6eaf07
    resource: repo://.gitattributes
  - id: openwiki-source-164e2da859b5277df81c7d94
    resource: repo://.github/workflows/ci.yml
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-543ef4ed357f3e01c430928f
    resource: repo://contributing/PUBLISHING.md
  - id: openwiki-source-774b24653dd5fb423bd74c02
    resource: repo://docs/RELEASE.md
  - id: openwiki-source-ac38ee680d2b758f4382f019
    resource: repo://docs/setup/configuration.md
  - id: openwiki-source-11a39bc1cdf560b87538312c
    resource: repo://docs/UPDATES.md
  - id: openwiki-source-261e33991f4372711fb98924
    resource: repo://public/assets/app/admin-update.js
  - id: openwiki-source-eeabb994a9e37125840ebd0f
    resource: repo://scripts/check-doc-links.js
  - id: openwiki-source-217753b04b2185c69eb7877e
    resource: repo://scripts/check-upgrade.js
  - id: openwiki-source-5740061cf97e60d3dd51d970
    resource: repo://scripts/release-key.js
  - id: openwiki-source-4e25d74872d687b0c38b833a
    resource: repo://src/services/update/github.js
  - id: openwiki-source-80dd8555eb88c281b08eb728
    resource: repo://src/services/update/index.js
  - id: openwiki-source-73d2c9c72e5fde74ab45a4f9
    resource: repo://src/services/update/signature.js
  - id: openwiki-source-c80c67171f8d646818195d97
    resource: repo://src/services/update/tarball.js
  - id: openwiki-source-54ea4135312fccf1aee537a4
    resource: repo://src/services/update/trust.json
  - id: openwiki-source-cb55ca5cbc7e1b4a02fb495f
    resource: repo://tests/update.test.js
generated: { by: "claude-code", at: "2027-01-01T16:00:56.117Z" }
---

# 一鍵更新與發版簽章

管理員在「系統設定 → 系統更新」查看版本、發布說明與預檢結果。確認後瀏覽器把目標版本送到 `POST /api/admin/update`。主機上的更新器會再核對可用版本和安裝條件，避免舊畫面啟動錯誤的更新。操作與故障處理見[站點更新指南](../../docs/UPDATES.md)。

## 先確認部署環境

`DASH_UPDATE_MODE` 可設為 install、check 或 off，分別允許安裝、只檢查版本或停用連線。安裝使用發布封包的目錄布局，需有 npm、寫入權限、足夠空間及能在程序退出後拉起服務的管理程式。Windows、容器，以及安裝目錄裡有 `.git` 的站點會被擋下。早期用 `git clone` 安裝的站點改用[手動更新](../../docs/RELEASE.md#後續版本更新)，步驟和其他站點相同。已有任務或尚待處理的失敗狀態時，先檢查進度與復原結果。

主機設定決定發布儲存庫、讀取私人儲存庫用的 token 和額外信任的公鑰。預設從 GitHub 取得最新正式版，逐次核對 HTTPS 下載主機，只有 API 主機會收到 token。

- **token 失效**：GitHub 以 401 拒絕 token 時，更新器改用匿名請求重試，成功後不再送出該 token，並在伺服器紀錄留下警告。儲存庫公開時更新因此不受影響；匿名也被拒絕時回報 `UPDATE_SOURCE_FORBIDDEN`，由維運者更換 token。
- **查詢次數用完**：GitHub 回 403 或 429 並表示次數已滿時，代碼是 `UPDATE_SOURCE_RATE_LIMITED`，`checkRetryAt` 是可以再查的時間，更新頁會顯示。時間未到前不會再向 GitHub 查詢，按「檢查更新」也一樣。

更新器只選取 `dash.tar.gz`，比對下載長度及 SHA-256，預設還要求同名的 `.sig`。解壓前會檢查簽章，解壓時限制檔案型別、大小和路徑，保護站點資料。站長自己的圖片放在 `data/images/`，更新時保留；`public/` 會整個換掉，放在裡面的圖片會被移到備份資料夾。更新前的自動備份只含 `.env`、資料庫與程式檔案，圖片要另外備份。

封包根目錄必須直接包含 `package.json`，套件名稱及版本須與站點和目標版本相符。封包含有 `data/` 時，既有站點會拒絕安裝；儲存庫裡只為保留空資料夾而提交的 `data/images/.gitkeep` 由 `.gitattributes` 排除在封包外。v0.7.0 的更新器無法辨識新格式，既有站點須先[手動更新](../../docs/RELEASE.md#後續版本更新)到支援新格式的版本。

## 從預檢到重啟

| 階段 | 更新器的動作 |
| --- | --- |
| preflight、download、extract | 檢查部署與版本，在暫存區驗證、解開封包，核對套件版本與 Node 需求。 |
| dependencies | 在新版本目錄安裝正式相依套件，略過安裝腳本。此時舊版本仍可服務。 |
| maintenance、backup | 進入維護模式，等待進行中的請求，備份設定與資料。一般請求收到 503，更新狀態仍可查詢。 |
| swap、migrate | 將舊程式移到備份目錄，放入新程式，保留站點設定與資料，執行資料庫初始化腳本。 |
| verify、restart | 在 loopback 試啟動新版本，通過才寫入 restarting 並退出，交給服務管理程式拉起。 |

`data/update/status.json` 讓新程序接續舊程序的進度。啟動時 `finalizeBoot` 比對實際版本與目標版本，相符才記錄成功並清理舊備份。若讀到 running，會依是否已進入可能更動程式檔的階段標為 interrupted 或 failed。

## 失敗時如何處理

下載或驗證失敗時先查進度中的錯誤，這時尚未切換程式。切換後試啟動失敗會嘗試放回舊檔案並復原 SQLite。**MySQL 和 MariaDB 不會自動還原**，只換回程式檔案，更新前的確認對話框會說明這一點，需要時用備份資料夾的 `database.sql` 手動還原。自動復原失敗時依 `data/update/backups/<更新編號>/RESTORE.txt` 操作（`data/` 掛載在另一個磁碟時，備份在安裝目錄的 `.dash-update/backups/`）。服務在切換檔案後意外中斷時，先核對實際版本、資料與備份。這兩種狀態都屬於未解決，處理完要在進度頁按「我已處理，關閉提示」，預檢才不再回報 `UPDATE_UNRESOLVED`，也才能再次更新。各狀態的處理方式見[失敗與還原](../../docs/UPDATES.md#失敗與還原)。

無法使用後台更新時，改用[手動更新](../../docs/RELEASE.md#後續版本更新)的指令。先下載新版，停站後把整個安裝目錄複製成以目前版本命名的備份（例如 `scresdash-1.0.0`），備份的名稱已經存在時要換一個，否則會複製到舊資料夾裡面。接著原地解壓、執行 `npm ci --omit=dev` 與 `npm run db:init`，用 `chown -R dash:dash .` 把檔案交還給執行帳號後啟動。全部以 root 執行，少了 `chown` 時一鍵更新會因為不能寫入安裝目錄而無法使用。`.env` 和 `data/` 留在原地，新版已移除的舊程式檔不會被刪除。還原時把失敗的資料夾改名為 `scresdash-failed`，再換回備份。

## 發布者如何簽署

1. 依[發布流程](../../contributing/PUBLISHING.md)在調整版號前執行 `npm run wiki:status -- --strict`。簽署工具針對標籤前一提交的 Wiki 檢查只會警告。
2. 首次使用 `npm run release:keygen` 在儲存庫外建立 Ed25519 金鑰。發布前先讓安裝端信任公鑰，內建清單在 `src/services/update/trust.json`。輪替時由現有受信任的發布者先簽署含新公鑰的版本。
3. 從最新的 `main` 建立發布分支並開 PR，即使只調整版號和版本說明也一樣。改版號時一併把 README、`public/locales/README.md` 與 Issue 表單的文件連結改到新版本的標籤，`npm run check:docs` 會列出漏改的連結。PR 檢查通過並合併後，核對 `main` 上的合併結果，等該提交的所有檢查通過才在該提交建立標籤，先不推送標籤。以 `git -c core.autocrlf=false archive --format=tar.gz -o dist/vX.Y.Z/dash.tar.gz vX.Y.Z` 打包；在 Windows 上少了這個設定，封包內的文字檔會變成 CRLF。版本各段限 1 至 6 位數且不可有多餘前導零，封包沒有外層目錄。簽署工具從根目錄 `package.json` 讀取版本，若指定 `--version` 必須一致。簽署前確認實際封包通過[全新安裝檢查](setup-testing-and-wiki.md#全新-mysql-8-安裝檢查)：CI 從同一個提交打包、列印 SHA-256，並在全新的 MySQL 8 與 MariaDB 各安裝一次該封包，與本機封包的 `sha256sum` 相同就不用再測，不同時才在有 Docker 的 Linux 主機執行 `npm run release:check-install -- --archive dist/vX.Y.Z/dash.tar.gz`。通過後執行 `npm run release:sign -- dist/vX.Y.Z/dash.tar.gz --version X.Y.Z --key ~/.scresdash/scresdash-release.key`，再以 `npm run release:verify -- dist/vX.Y.Z/dash.tar.gz --version X.Y.Z` 驗證。`--key` 為必填，省略時指令只印出用法並以失敗結束，不會產生簽章；路徑是 `release:keygen` 的預設輸出位置，金鑰放在其他地方時改成實際路徑。簽署時會在封包旁產生 `dash.tar.gz.sig` 與摘要檔 `dash.tar.gz.sha256`，`release:verify` 也核對摘要檔。安裝指南沒有使用摘要檔，更新器也不讀取它。沒有金鑰的成員可以準備提交、標籤與 Release 草稿，由有金鑰的發布者從標籤自行打包並簽署，不簽署別人提供的封包。
4. 推送標籤前，在有 systemd 與 Docker 的 Linux 主機以 root 執行 `npm run release:check-upgrade -- --archive dist/vX.Y.Z/dash.tar.gz`，用簽好的封包讓隔離的測試站從上一版更新一次。正式版一發布，所有站點都能立刻更新，所以排在發布之前。這支檢查只測 SQLite 與 MySQL，還不含 MariaDB，因為 v1.1.1 以前的版本不支援 MariaDB，無法當作更新的起點。檢查的內容見[發布前升級檢查](setup-testing-and-wiki.md#發布前升級檢查)。
5. 推送標籤，建立同標籤的 Release 草稿，標題與版本說明大標題統一為 `SCResDash vX.Y.Z`，說明裡的文件連結一律連到這個版本的標籤，不連到 `main`。三個檔案一起上傳，不要改名。儲存庫開啟了不可變版本，發布後不能更換檔案或標籤，所以先在草稿確認三個檔案與標籤。用 API 修改草稿時每次都要帶 `tag_name`，否則 GitHub 可能改用自動產生的標籤發布。發布後不帶 token 重新下載三個檔案，核對 SHA-256 與簽章，並在測試站檢查更新，確認看得到新版本。有問題時先告訴擁有者，把上一版設回 Latest 要擁有者同意。回報時把發布和升級分開寫，列明測過的資料庫、結果與未測原因。
6. 驗證端用 keyId 選受信任公鑰，依格式識別、預期版本、檔名和實際 SHA-256 重建 UTF-8 訊息，驗證 JSON 中的 Base64 簽章。更名或重新打包後需重新簽署。

`tests/update.test.js` 使用暫存站點、測試金鑰及替代下載來源驗證封包、切換、試啟動、回退、失效 token 與查詢次數上限，另測試真實伺服器的 loopback 協定。由 systemd 實際重啟、登入與資料是否保留，由[發布前升級檢查](setup-testing-and-wiki.md#發布前升級檢查)在 Linux 主機確認。從 GitHub 實際下載資產要等發布後才能確認。

另見 [HTTP 請求](../architecture/http-requests.md)、[執行架構](../architecture/runtime-and-data.md) 與 [操作與維護](setup-testing-and-wiki.md)。
