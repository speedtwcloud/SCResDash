# 面板設定與遷移

[文件目錄](README.md) · [建置指南](SETUP.md) · [Dash 設定](setup/configuration.md)

每個 Dash 站點同時連接一套託管面板，Pterodactyl 或 Pelican 擇一。設定精靈會自動辨識面板類型，核對既有的帳號與伺服器，備份後才寫入。

| 你要做的事 | 怎麼做 |
| --- | --- |
| 新站第一次連接面板 | 依 [建置指南](SETUP.md) 執行 `npm run setup`，不需要本頁的步驟 |
| 只換 API key、Location 或啟動選項 | 執行 [設定精靈](#設定精靈)，節點、Egg 與登入狀態都會保留 |
| 換到另一套面板，或面板換了網址 | 先完成面板端的遷移，再依 [更換面板](#更換面板) 重綁資料 |
| 先確認能不能遷移，不寫入 | 執行精靈時加上 `-- --dry-run` |
| 用腳本執行 | 見 [無人值守執行](#無人值守執行) |

精靈只處理 Dash 這一側。它不安裝或轉換託管面板、不搬移伺服器檔案，也不會刪除找不到的帳號或伺服器。

## 準備

- 站點已有 `.env` 與資料庫。
- 一把 Application API Key，可以讀取 users、servers 與 Egg，並更新 users。Pterodactyl 另外需要讀取 locations，1.x 還要能讀取 Nest。要讓新會員登入時自動建立面板帳號，還需要建立 users 的權限。
- 一段可以停止 Dash 的時間。面板與資料庫是分開寫入的，套用前要停止所有 Dash 程序。

## 設定精靈

用 root 執行。預檢時 Dash 可以繼續運作。

```bash
cd /var/www/scresdash
npm run environment:panel
```

v1.0.0 與更早的站點要在 `npm` 前面加上 `sudo -u dash`，否則 `.env` 會屬於 root，Dash 讀不到。

1. 輸入面板根網址，例如 `https://panel.example.com`，不要加上 `/admin`、`/api` 或其他路徑。提示以括號顯示目前值，按 Enter 沿用。
2. 輸入 Application API Key，輸入與貼上都不會顯示。已有金鑰時顯示 `************`，按 Enter 沿用。換到另一套面板時，請輸入新面板的金鑰。直接按 Enter 會把原本的金鑰送到新網址。
3. 精靈呼叫 Application API 並辨識面板類型。網址或金鑰不正確時會說明原因並重新詢問。
4. 使用 Pterodactyl 時，選擇新伺服器的預設 Location。只有一個 Location，而且沒有存過其他值時會直接使用。舊的 Location 在這套面板上不存在時，會要求重新選擇。Pelican 沒有這一項。
5. 選擇新伺服器安裝完成後是否自動啟動。
6. 精靈核對既有帳號與伺服器，顯示結果。這時尚未寫入任何內容。
7. 停止所有 Dash 程序，再輸入 `y` 套用。直接按 Enter 會取消。
8. 精靈備份資料庫與 `.env`，更新帳號與綁定，最後只替換 `.env` 裡的面板設定。

檢查失敗、選擇取消或按 Ctrl+C，都不會寫入設定。只想檢查時加上 `--dry-run`，不會詢問是否套用，也不建立備份：

```bash
npm run environment:panel -- --dry-run
```

預檢無法確認 API key 的寫入權限，權限不足會在套用時才發現。套用後重新啟動 Dash。

## 更換面板

1. 先完成託管面板本身的帳號、伺服器、節點與 Egg 遷移，並保留完整的伺服器 UUID。數字 ID 可以改變。
2. 新面板沿用原本的類型與網址時，Dash 會保留舊的節點與 Egg 清單。請先在後台全部停用，避免會員用舊的清單建立伺服器。
3. 停止 Dash，執行 [設定精靈](#設定精靈)，輸入新面板的網址與金鑰。不需要先修改 `PANEL_PROVIDER`。
4. 啟動 Dash，在後台的 **面板設定** 重新同步。同步進來的節點與 Egg 預設就會開放給會員，請依這個順序，避免會員在設定完成前建立伺服器：
   1. 同步節點，先全部停用。
   2. 同步 Egg，停用不想開放的項目，並核對最低資源。
   3. 啟用要開放的節點。

面板類型或網址改變時，Dash 會清空舊的節點與 Egg 清單、登入狀態，以及尚未確認的初始登入資料，避免相同編號對應到另一個項目。會員需要重新登入。網址只差結尾的斜線不算改變。

Pelican 換到 Pterodactyl 也使用相同步驟。

## Pterodactyl 升級到 2.0

v1.0.0 與更早的 Dash 不支援 Pterodactyl 2.0，請先更新 Dash 再升級面板。網址與金鑰不變時，Dash 的設定不用修改，也不用重新啟動。

v1.0.0 連接 2.0 時會誤存成 Pelican，會員無法建立面板帳號與伺服器。更新 Dash 後停止服務，再執行一次[設定精靈](#設定精靈)就會改正。

## 無人值守執行

以下指令用 root 在安裝目錄執行。腳本或沒有終端機的環境要加上 `--non-interactive`。金鑰放在環境變數，參數只傳變數名稱，不要把金鑰寫在指令裡。沒有加上 `--apply` 時只會預檢，但預檢也會把金鑰送到目標網址，請先確認網址正確。

換面板時，新的金鑰要用另一個變數名稱。`.env` 會先載入，用 `PANEL_APPLICATION_API_KEY` 而忘了設定新值時，送出的會是舊面板的金鑰。

```sh
export TARGET_PANEL_API_KEY="新面板的金鑰"
npm run environment:panel -- --non-interactive --url https://target.example.com --key-env TARGET_PANEL_API_KEY
```

預檢沒有問題後停止 Dash，在同一個 `npm` 指令後面加上 `--apply` 寫入。

v1.0.0 與更早的站點要在 `npm` 前面加上 `sudo -u dash --preserve-env=TARGET_PANEL_API_KEY`，否則 `.env` 會屬於 root，或讀不到金鑰。

| 參數 | 說明 |
| --- | --- |
| `--url <網址>` | 目標面板的根網址，省略時沿用目前的設定 |
| `--key-env <變數名稱>` | 存放金鑰的環境變數。網址改變時必填，網址不變時可以省略並沿用目前的金鑰 |
| `--location <ID>` | 只適用於 Pterodactyl。有多個 Location 而沒有可沿用的設定，或舊的 ID 不存在時必填。Pelican 收到這個參數會拒絕執行 |
| `--start-on-completion <true 或 false>` | 新伺服器安裝完成後是否啟動，省略時沿用目前的設定 |
| `--dry-run` | 只預檢，不能和 `--apply` 一起使用 |
| `--apply` | 略過最後的確認並寫入。執行前要自行確定所有 Dash 程序已停止 |

在終端機執行而沒有加上 `--non-interactive` 時，`--apply` 仍會詢問網址、金鑰與相關選項。

## 核對與保留的資料

預檢與套用會核對以下項目，任何一項不符就停止，不會自動刪除或重建資源。

- **帳號**：每個已連結的 Dash 帳號都要在目標面板找到唯一的對應，依據是 Discord external ID，或沒有衝突的舊版 UID username、email。數字 ID 與顯示名稱相同不算。原本沒有連結的會員，在目標面板上有符合的帳號時會一起連結，沒有時保持未連結，下次登入時再建立。
- **名稱與 email**：不能與面板上的其他帳號衝突。名稱規則見 [帳號對應規則](#帳號對應規則)。
- **伺服器**：Dash 裡每一台未刪除、已建立的伺服器，都要以完整 UUID 在目標面板找到唯一的對應，而且擁有者是同一位會員。
- **預檢後的變更**：預檢之後 Dash 的資料或面板上的身分有變更時，會拒絕套用，重新執行即可。

套用時會依 [帳號對應規則](#帳號對應規則) 更新面板帳號的 username、email、external ID 與各面板專用的欄位，再讀取一次確認。預檢會列出將更新的帳號數量。[Root 管理員](#root-管理員) 的帳號只連結、不修改。過程不會送出密碼或管理角色。代幣、配額、Dash 管理權限、伺服器資源與日誌都會保留，面板密碼也仍然有效。

## 備份、失敗與還原

套用前會自動備份原始 `.env` 與資料庫，終端機會顯示位置。備份包含機密，請放在私有位置。預設的 `data/backups/` 不會加入 Git。

| 資料庫 | 備份位置 |
| --- | --- |
| SQLite | `DATABASE_PATH` 所在目錄的 `backups/panel-<時間>-<亂數>/dash.sqlite` |
| MySQL | `data/backups/panel-<時間>-<亂數>/dash.sql` |

| 失敗的時間點 | 處理方式 |
| --- | --- |
| 預檢 | 沒有任何變更。依訊息在面板修正後重新執行 |
| 套用途中，例如網路中斷 | Dash 的資料庫會回復原狀，面板上已更新的帳號資料會保留。讓 Dash 保持停止，排除原因後重新執行同一個指令即可繼續 |
| 資料庫已更新，但 `.env` 無法寫入 | 訊息會明確指出。讓 Dash 保持停止，依精靈顯示的結果，在 `.env` 填入 [所有共用的面板設定](#環境設定與舊版相容)，包括安裝完成後是否啟動，以及 Pterodactyl 的 Location ID。不繼續遷移時，依下方步驟一起還原資料庫與 `.env` |

要還原到遷移前：

1. 停止 Dash，並保留目前的資料庫。
2. SQLite 站點移開現有的資料庫與 `-wal`、`-shm` 檔，放回備份的 `dash.sqlite`。MySQL 站點將 `dash.sql` 匯入空的資料庫。
3. 放回同一個備份資料夾的 `.env`，確認資料庫名稱與連線後再啟動。

面板上的帳號變更不會跟著還原，請另外在面板確認。

## 帳號對應規則

會員登入 Dash 時，也會依同樣的規則建立或更新面板帳號。

| 面板欄位 | Pterodactyl | Pelican |
| --- | --- | --- |
| external_id | Discord ID | 同左 |
| username | Discord 使用者名稱 | 同左 |
| first_name / last_name | `.env` 的 `DASH_NAME`（預設 `SCResDash`）/ Discord ID | 不傳送 |
| is_managed_externally | 不傳送 | `true` |

- **身分以 external ID 為準。** 沒有 external ID 時，才比對舊版以 Discord ID 建立的 username 與 email。已綁定其他 external ID 的帳號不會被接管，名稱相同也不行。
- **名稱使用 Discord 帳號的使用者名稱**，不是顯示名稱，並存成小寫。會員更改顯示名稱不會影響面板帳號。
- **名稱不能使用時加上末 4 碼。** 名稱已被其他帳號使用，或不符合 Pterodactyl 規則時，改用 `<名稱>-<Discord ID 末 4 碼>`，例如 `ab-5678`。Pterodactyl 要求至少 3 個字元，頭尾是英數字，Dash 會先去掉頭尾的符號，去掉後沒有字元時使用 Discord ID。兩個名稱都被佔用時登入同步會失敗，要先在面板處理佔用的帳號。
- **升級後還沒重新登入的會員**，既有面板帳號會保留原本的名稱，下次登入或套用設定精靈時才改成 Discord 使用者名稱。密碼與面板權限不變，也可以改用 email 登入面板。
- **既有帳號不會重設密碼。** 新建立的帳號會在會員首次登入 Dash 時顯示初始密碼。

### Root 管理員

面板回傳 `root_admin: true` 的帳號只核對身分，Dash 不會修改名稱、email 或 external ID，也不提供重設密碼。這些請在託管面板管理。

Root 管理員的帳號還沒綁定 Discord external ID，或名稱與規則不同時，登入 Dash 後會看到建議值。可以關閉提示繼續使用，或到面板手動更新，不一定要開啟「由外部管理」。

## 環境設定與舊版相容

精靈寫入以下設定，兩種面板共用同一組欄位：

```env
PANEL_PROVIDER=pelican
PANEL_URL=https://panel.example.com
PANEL_APPLICATION_API_KEY=your-application-api-key
PANEL_SERVER_START_ON_COMPLETION=true
```

使用 Pterodactyl 時另有 `PANEL_DEFAULT_LOCATION_ID`。

- **舊設定仍可使用。** `PTERODACTYL_*` 與 `PELICAN_*` 開頭的面板設定會繼續讀取，精靈成功套用後改成共用欄位並移除舊的。只要 `.env` 裡有 `PANEL_APPLICATION_API_KEY`，即使是空值，也會整組使用共用設定，不會混用舊的網址或金鑰。
- **服務的環境變數優先於 `.env`。** 由 systemd、Docker 或 shell 提供面板設定時，請一併改成相同的欄位再重新啟動，精靈不會修改 `.env` 以外的設定。
- **資料庫欄位沿用舊名稱。** 伺服器與節點的 `ptero_*` 欄位同時用於兩種面板，實際連接的面板記錄在 `panel_binding`。已有會員或伺服器連結到原本的面板時，直接修改 `.env` 的面板類型或網址，Dash 會拒絕啟動，請改用精靈。

Pelican 的欄位與名稱規則依 [官方 User model](https://github.com/pelican/panel/blob/main/app/Models/User.php)。部署版本的 API 說明可以從面板的 `/docs/api` 查看，見 [官方 API 文件指引](https://pelican.dev/docs/panel/advanced/api-docs/)。
