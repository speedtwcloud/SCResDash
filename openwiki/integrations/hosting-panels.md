---
type: integration
title: Pterodactyl 與 Pelican 整合
description: Dash 如何依 provider 呼叫託管面板 Application API、同步目錄與帳號、配置伺服器，以及保護既有面板綁定。
tags: [pterodactyl, pelican, integration, provisioning, migration]
verified:
  - by: openwiki/0.9.0
    at: 2026-11-08T11:43:31.162Z
sources:
  - id: openwiki-source-cd3e45085ed62ffbd4f86662
    resource: repo://src/api.js
  - id: openwiki-source-94f012d51aa0a45617b98bc3
    resource: repo://src/db.js
  - id: openwiki-source-ab2cc0d1888358637d0587a5
    resource: repo://src/env.js
  - id: openwiki-source-01cbf810876b011cbb42abd8
    resource: repo://src/services/pterodactyl.js
  - id: openwiki-source-600b99f915cea97c313f57c4
    resource: repo://tests/panel-binding.test.js
generated: { by: "codex", at: "2026-11-08T11:43:31.162Z" }
---

# Pterodactyl 與 Pelican 整合

`src/services/pterodactyl.js` 雖然保留原始檔名，實際上同時實作 Pterodactyl 與 Pelican wrapper。呼叫端透過這個模組操作上游，provider 差異集中在設定、請求格式、帳號欄位、Egg 與 allocation 等處。

## 設定與 API 邊界

`PANEL_PROVIDER` 僅接受 `pterodactyl` 或 `pelican`，預設前者。`env.activePanel` 選取各自的 URL、Application API key 與建立後啟動選項；一個 Dash 程序同時只連一套面板。Pterodactyl URL 另相容舊 `PANEL_URL`，Pelican 使用自己的欄位。

| 項目 | Pterodactyl | Pelican |
| --- | --- | --- |
| URL／key | `PTERODACTYL_PANEL_URL`、`PTERODACTYL_APPLICATION_API_KEY` | `PELICAN_PANEL_URL`、`PELICAN_APPLICATION_API_KEY` |
| API 前綴 | `/api/application` | `/api/application` |
| Accept | `Application/vnd.pterodactyl.v1+json` | `application/json` |
| Egg 清單 | `/nests` 再逐 Nest 查 `/nests/{id}/eggs` | `/eggs`，要求 variables |
| 帳號姓名 | 傳送 first_name／last_name | 不傳這些 Pterodactyl 專用欄位 |
| 未指定 allocation 的建立流程 | 傳送 location deploy 設定 | 查選定 node 的 allocations，挑未分配項目 |
| build 更新的資源限制 | 展開 limits 欄位 | 包在巢狀 `limits` object |

這裡使用的是後端 Application API key，與使用者面板登入密碼、Client API key 和 [Dash API key](dash-api.md) 都不同，不送到前端。

## 請求、分頁與資料正規化

wrapper 為請求加入 Bearer key、JSON headers 與 15 秒 timeout，讀取 JSON 或保留非 JSON 錯誤內容。失敗轉成 `PterodactylError`；有提交 password 時，先遮蔽可能被上游回顯的密碼。`listAll()` 依 pagination 逐頁讀取每頁最多 100 筆。

`attrs()` 處理上游 attributes／relationships 包裝，伺服器正規化將 provider 各種 owner、node、allocation、limits 與狀態欄位轉成 Dash 可用的結構；清單還可能補查 owner。修改上游欄位時需一起檢查正規化與使用它的管理員序列化，不能只改 POST payload。

## 連線測試、節點與 Egg 同步

`testConnection()` 對使用者清單發出小型 GET，以驗證 Application API 可達。啟動時的背景測試失敗不阻擋 HTTP；管理員也可從設定頁手動測試。

管理員同步節點與 Egg 後，`src/db.js` 保存上游 ID、顯示名稱、容量或啟動／環境資訊。一般使用者 catalog 只列出啟用的本地項目；後台可進一步調整顯示與最低資源需求。Pelican Egg 未回傳 variables 時明確失敗，避免以缺少必要環境參數的內容安全假裝同步完成。

正式開放建立前，需要在實際面板確認節點、Egg、映像、環境變數與可用 allocation。成功的「連線測試」只測一個讀取 endpoint，不代表所有建立／更新權限或每個 Egg 都可用。

## 帳號與伺服器配置

帳號查找依 external Discord ID、既有 panel ID、email、username 進行；panel ID／email／username 命中仍需符合身分比對條件。只有找不到可用帳號才建立隨機密碼，更新既有帳號不包含 password。初始密碼的保存與提示交由 `panelAccounts.js`，見[帳號生命週期](../workflows/identity-and-panel-accounts.md)。

建立伺服器使用已連結使用者、Egg 的 image／startup／environment、資源 limits 與 feature limits。明確提供 allocation 時直接使用；否則 Pelican 從選定節點挑未使用 allocation，沒有可用項目就以 409 拒絕，尚未 POST 建立。Pterodactyl 使用 location deploy，不能據此認定這條分支一定鎖定使用者挑選的單一 node。

伺服器細節、build、startup 與 suspend／unsuspend／reinstall／delete 也經 wrapper。Dash 本地配額與扣款流程位於 `src/api.js`，見[伺服器與資源](../workflows/servers-and-resources.md)。

## Mock mode 與切換面板

`isConfigured()` 只看所選面板 URL 與 key 是否都存在。缺少任一項時，部分 Dash 流程使用本地 mock 紀錄；例如建立伺服器不會真的向託管面板配置資源。填妥兩個欄位也只表示「已設定」，不是已驗證可連線。

SQLite 的 `panel_binding` 保存 provider 與 URL。已有 linked panel user 或非 deleted 的面板伺服器時，直接改 provider／已記錄的非空 URL 會在啟動被拒絕。沒有綁定而允許切換時，舊 node／Egg 會停用，避免直接沿用另一面板的 catalog。切換不遷移 IDs；應先備份、完成面板本身的遷移與 ID 對照，再處理 Dash。

## 驗證與擴充

`tests/panel-provider.test.js` 用 mock fetch 驗證 Pelican headers、Egg、帳號欄位、選定 node 的 allocation、沒有 allocation 的拒絕與 build payload。`tests/panel-binding.test.js` 驗證既有 Pterodactyl 帳號不能靜默接到 Pelican。這些測試沒有連 live panel；新增 provider 或上游版本差異需要另外驗證真實部署。

相關主題：[安裝與測試](../operations/setup-testing-and-wiki.md)、[帳號生命週期](../workflows/identity-and-panel-accounts.md)、[伺服器與配額](../workflows/servers-and-resources.md)。
