---
type: workflow
title: 伺服器、資源配額與代幣流程
description: Dash 的本地伺服器歸屬、配額計算、建立與變更、待繼承資源、代幣扣款和兌換碼交易，以及遠端失敗補償邊界。
tags: [servers, quotas, coins, provisioning, inheritance]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-30T13:39:35.032Z
sources:
  - id: openwiki-source-62e74ab0fe461f562af2532d
    resource: repo://public/assets/app/admin-servers.js
  - id: openwiki-source-817c373a5536b940481fb9c7
    resource: repo://public/assets/app/admin-users.js
  - id: openwiki-source-28438147ed6cbfc26ce25ba9
    resource: repo://public/assets/app/events.js
  - id: openwiki-source-fcb81264929a41b7cf6f6aa5
    resource: repo://public/assets/app/member.js
  - id: openwiki-source-295bf0caa3ebc85735b0f842
    resource: repo://public/assets/app/messages.js
  - id: openwiki-source-cd3e45085ed62ffbd4f86662
    resource: repo://src/api.js
  - id: openwiki-source-97a7b1196a1edadedfdd6ac0
    resource: repo://src/database/mysql.js
  - id: openwiki-source-8588d51e4e5d96b32658f041
    resource: repo://src/database/sqlite.js
  - id: openwiki-source-630f8e24a95d034aa6413e98
    resource: repo://src/database/transaction.js
  - id: openwiki-source-94f012d51aa0a45617b98bc3
    resource: repo://src/db.js
  - id: openwiki-source-26925fcdf4b230d37e95056b
    resource: repo://src/lib/rateLimit.js
  - id: openwiki-source-01cbf810876b011cbb42abd8
    resource: repo://src/services/pterodactyl.js
  - id: openwiki-source-03646104c7b44c70f17e5417
    resource: repo://tests/admin-lists.test.js
  - id: openwiki-source-07e2d793f64509b37854c58f
    resource: repo://tests/api.test.js
  - id: openwiki-source-dda7fcb14b21e844c0242299
    resource: repo://tests/member-servers.test.js
  - id: openwiki-source-74bf1786e945a3ac230b5eda
    resource: repo://tests/mysql-reconnect.test.js
  - id: openwiki-source-d8d0039f782ba050267f2012
    resource: repo://tests/redeem.test.js
generated: { by: "claude-code", at: "2026-12-31T14:57:07.259Z" }
---

# 伺服器、資源配額與代幣流程

Dash 用資料庫中的使用者配額與 `server_records` 控制資源使用，託管面板負責真正建立與變更伺服器。使用者可看見的本地紀錄、面板即時狀態與帳戶總配額是不同資料，不應互相直接替代。

## 配額、價格與使用量

`db.getResourceUsage()` 從使用者取得 total，再加總非 `deleted` 且非 `pending_claim` 的伺服器，算出 used 與 remaining。CPU、RAM、disk、資料庫、備份、額外 allocation 與伺服器數量各自有上限；代幣是支付餘額，不是另一筆已使用 CPU。

建立與調整的價格由後端使用資源價格計算，前端算出的金額只供顯示與核對，不能作為授權或扣款依據。建立時依新伺服器資源計價；調整資源時只對增加的部分計價，縮減不產生負價格。增加量以面板目前回報的資源為基準，與頁面顯示的一致，所以在面板直接改過資源的伺服器也不會算錯。帳戶「擴充配額」和「修改某台伺服器配置」是兩條不同流程。

站點設定 `server_create_price_percent`（0 至 100）決定建立伺服器與調高伺服器資源時收取定價的百分比，無條件進位；擴充配額一律收全額。所以項目加總 110、比例 50% 時，總計是 55，這是設定的結果。頁面會寫出計費比例，並隨輸入即時顯示費用。送出時附上畫面顯示的金額 `expected_price`，後端的 `assertShownPrice()` 在扣款前核對，不同時回 409 `COST_CHANGED`，不扣款也不變更伺服器；前端更新費用後由會員決定是否再送，因此沒有另外的確認對話框。沒有附 `expected_price` 的請求直接依目前價格扣款。前端做法見[會花費代幣的表單](../development/frontend-and-locales.md#會花費代幣的表單)。

RAM 與磁碟容量在會員和後台以 MiB 顯示。建立或擴充超出配額時回 409 `QUOTA_INSUFFICIENT`，管理員將總額調低於用量時回 409 `QUOTA_BELOW_USAGE`，以 `params.resource` 指出資源種類。

## 同一會員的請求依序處理

配額與價格的檢查和寫入之間要等待面板，資料庫交易不能跨越這段時間。`src/api.js` 因此以 `inMemberQueue(user, action)` 讓同一位會員的伺服器操作一次執行一個，同時送出兩筆也不能都用掉最後的配額。

- 會員的建立、改名、更換類型、調整資源、繼承與刪除使用 `inMemberTurn()`。輪到時重新讀取會員，帳號已刪除或停權就回 401，後續處理也使用最新的代幣與配額。
- 管理員暫停、解除暫停或刪除伺服器、調整配額、刪除帳號與歸戶，排在目標會員的同一個佇列。停權本身不排隊，會立即生效。
- 佇列存在程序記憶體內，多程序部署時不能互相排隊，正式環境以單一程序執行 Dash。

新增會讀取配額再呼叫面板的操作時，要放進同一個佇列。

## 會員操作限流

瀏覽器會員寫入共用每分鐘 60 次上限，讀取除外。兌換嘗試每 10 分鐘 10 次，建立伺服器每 10 分鐘 5 次，更換 Egg 另計每 10 分鐘 5 次。超限收到 429 `RATE_LIMITED` 及等待秒數。依 Discord ID 在各程序記憶體分別計算，對外 API key 另有限制。

## 會員擴充與管理員調整配額

依[分區設計規範](../../DESIGN.md#分區設計規範)選擇操作方式。會員在 `/resources` 選擇要增加的量，比對單價、費用與代幣餘額。在 `/dashboard/servers/{id}` 編輯的則是單台伺服器配置。

管理員從 `/admin/users` 進入 `/admin/users/{identity}`，由頁首的名稱、Discord ID 和狀態核對目標，接著編輯帳戶的**配額總額**和**代幣餘額**。其他帳號資料可展開查看，資源欄旁列出已分配量與單位。表單僅提交實際改動的欄位。若歷史總額低於已分配量，未修改該欄時仍能調整其他欄位，修改後須符合最低用量。

`POST /api/admin/users/{identity}/resources` 需要有效管理員 session 與 CSRF。後端依目標使用者目前的用量檢查下限，伺服器總額對照 `used.server_count`。送入的配額低於已用量時回傳 409。檢查、寫入與管理日誌包在同一個 `db.atomic()` 交易裡，期間建立的伺服器不會讓用量超過新配額。成功後回傳更新的資料並記錄管理操作。驗收時在[隔離預覽](../operations/setup-testing-and-wiki.md#隔離預覽與截圖)檢查重設、未儲存離頁提醒與儲存失敗後的輸入。

## 建立伺服器

`POST /api/servers` 需要瀏覽器登入與 CSRF。後端依下列順序處理。

1. 取得啟用的 Egg 與 node，驗證名稱與資源，套用 Egg 的最低 CPU／RAM／disk。正式環境沒有設定面板時，在這裡以 409 `PANEL_NOT_CONFIGURED` 拒絕，不扣款也不留紀錄。
2. 確認總使用量加上本次資源與 server count 不超額，重新計價並確認代幣。
3. 價格大於零時先扣款；面板已設定時，必要時建立／同步使用者，再於會員選的節點建立伺服器。節點的記憶體或硬碟不足時回 409 `NODE_FULL`，沒有空閒連接埠時回 409 `NODE_NO_PORTS`，都會退回扣款。挑選方式見[面板整合](../integrations/hosting-panels.md#帳號與伺服器配置)。
4. 保存本地紀錄與面板識別、面板回報的節點、資源及狀態，寫入活動日誌。真正面板建立先標 `installing`；mock 紀錄標 `running`。

安裝狀態由 `panelServerState()` 依面板即時資料判斷。面板回報 `install_failed` 或 `reinstall_failed` 時，會員與後台都顯示「安裝失敗」，後台清單可以用這個狀態篩選，不再一直顯示安裝中。

非正式環境沒有設定面板時不呼叫上游，產生本地 UUID 與模擬紀錄。這能測介面與流程，不能當作真的拿到託管資源。

若面板建立或後續本地寫入失敗，程式嘗試退回本次扣款並保留原始錯誤；面板已建立而本地紀錄寫入失敗時，另外嘗試刪除面板上的那台伺服器。遠端建立與資料庫紀錄分別提交，退款與刪除也可能失敗。排查需核對面板、本地紀錄、代幣與日誌。

## 改名、資源與類型

`requireEditableServer()` 以目前 Discord 使用者和本地識別查找伺服器，並拒絕尚未繼承的紀錄。改名驗證名稱後更新遠端，再寫本地紀錄與日誌。

資源變更會先檢查 Egg 最低需求，以「目前總使用量減舊配置加新配置」驗證容量。確認價格與扣款後，先更新遠端 build，再更新本地配置；失敗時嘗試退款。上游 payload 的 provider 差異見[面板整合](../integrations/hosting-panels.md)。

更換 Egg 前先確認伺服器沒有被暫停，Dash 紀錄或面板任一方顯示暫停就回 409 `SERVER_SUSPENDED`，避免重建出沒有暫停的伺服器。

更換 Egg 的流程具有資料破壞性：已配置的伺服器會先從面板刪除，等待確認刪除，再依新 Egg 建立乾淨伺服器，並替換本地面板識別。新類型建立失敗時，程式嘗試依原 Egg 重建乾淨伺服器；這種補償不會還原舊伺服器檔案。文件中的「回復原類型」不應被解讀為資料備份還原。

會員刪除伺服器時，`deleteUserServer()` 先驗證紀錄歸屬，再刪除面板上的伺服器，成功後才刪除本地紀錄並寫日誌。遠端伺服器已不存在時仍會清掉本地紀錄，其他面板錯誤則保留紀錄。

暫停與解除暫停只有管理員能操作，由 `handleAdminServerAction()` 處理並記錄原因與到期時間；會員沒有對應的 API，因此不能解除管理員設定的暫停。Dash 不提供重灌。修改這些流程時，需確認錯誤分支沒有提前更新成功狀態。

## 孤立伺服器歸戶與繼承

管理員可列出未存在有效本地紀錄的面板伺服器，透過上游 owner 資訊對應 Dash 使用者，再建立 `pending_claim` 紀錄。後台操作需要管理員且未遭有效停權；API key 不可取代管理員 session。

待歸戶視窗分別顯示面板尚未設定、查詢失敗及查詢成功但沒有待歸戶項目。查詢有結果時，同一列呈現伺服器、匹配到的 Dash 用戶和可用的歸戶操作。送出時由後端重新讀取面板伺服器並核對對應用戶，寫入前在該會員的佇列內再確認一次尚未歸戶，已有紀錄時回 409 `SERVER_ALREADY_LINKED`。

待繼承紀錄可以顯示給使用者，但不計入已使用配額，也不能直接當一般可編輯伺服器。使用者呼叫 `POST /api/servers/{id}/inherit` 時，後端再次檢查歸屬與 pending 狀態、驗證現有總配額能容納這台資源，面板已設定時重讀遠端狀態，最後轉為接受後狀態並記錄活動。繼承成功後才納入 used。

因此，伺服器清單有一台 pending 並不代表配額已扣除；已用資源或 server count 不足時，繼承也會被拒絕。

## 配額升級與兌換碼

`POST /api/resources/upgrade` 接受多項資源的增加量，同樣以 `expected_price` 核對金額。資料庫流程驗證允許的資源與代幣，在本地交易扣款、增加帳戶配額並寫日誌；它不會直接替現有遠端伺服器擴大 build。

兌換碼先 trim 並轉大寫，在一筆寫入交易內檢查啟用、有效期間、同一使用者是否已兌換、single／最大使用次數。成功後在同一交易加入 redeem log、增加 used_count、發放代幣／配額並記錄活動，失敗 rollback。入帳、活動日誌與 API 回應共用同一份數量，`redeemLogDetail()` 把獲得的項目寫進日誌說明，管理員之後修改代碼獎勵也不影響舊紀錄。加入這項記錄之前的日誌只有代碼，介面說明當時未記錄獲得內容。前端怎麼解析與顯示見[兌換收據與操作紀錄](../development/frontend-and-locales.md#兌換收據與操作紀錄)。管理員可管理代碼與使用者配額、價格及日誌。

這些先讀後寫的資料函式都經過共用的 `src/database/transaction.js`。action 是 async 函式，`await` 之後的指令仍在同一交易；同一程序的交易依序執行。最外層在 SQLite 以 `BEGIN IMMEDIATE` 先取得寫入鎖，MySQL 以具名鎖加 `START TRANSACTION` 序列化不同程序的交易。巢狀呼叫使用 savepoint，可單獨回退內層修改。MySQL 在交易中斷線時整筆失敗，不會在新連線上接著寫入，見[資料層 API 與交易](../architecture/runtime-and-data.md#資料層-api-與交易)。不要在交易內等待面板請求，交易會一直持有寫入鎖。

後台使用者與兌換碼清單在伺服器端搜尋、篩選及分頁，回傳頁面與符合條件的總筆數。`POST /api/admin/codes/:code/update` 可調整獎勵、有效期間、類型及上限，保留原代碼、啟用狀態和使用紀錄。單次碼上限為 1，重複碼上限 0 表示不限次數。有限上限低於既有使用次數會回 400 `REDEEM_CODE_LIMIT_BELOW_USED`。

對外服務調整代幣則走 [Dash API v1](../integrations/dash-api.md)，另有 scopes、安全整數、單次幅度限制及 idempotency receipt；瀏覽器建立伺服器不能直接套用那條路徑的冪等保證。

## 修改與驗證入口

先追蹤 `src/api.js` 的 quote／capacity／queue／workflow，再對照 `src/db.js` 的使用量、扣款與紀錄更新，以及 wrapper 的上游動作。`tests/api.test.js` 驗證對外代幣交易與重試；`tests/panel-provider.test.js` 驗證 provider payload 與節點配置；`tests/member-servers.test.js` 驗證扣款、價格核對、排隊、暫停與安裝失敗的狀態。現有這些測試不能視為所有瀏覽器建立、換 Egg 補償與真實託管環境都已完整覆蓋。

相關主題：[資料所有權](../architecture/runtime-and-data.md)、[面板帳號](identity-and-panel-accounts.md)、[面板整合](../integrations/hosting-panels.md)、[Dash API](../integrations/dash-api.md)。
