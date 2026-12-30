# 開始與安裝

[建置指南](../SETUP.md) · [下一步：Dash 設定](configuration.md)

## 開始前準備

需要的主機、網域、面板與 Discord 帳號列在 [建置指南](../SETUP.md#開始前先準備)。網域的 DNS 依你選擇的 [HTTPS 入口](webserver.md#選擇-https-入口) 設定，可以先建立，讓它有時間生效。

Dash 主機要能連到 Discord 和託管面板的 HTTPS API。選用其他主機上的 MySQL 時，也要能連到該資料庫。

所有指令都用 root 執行。用其他帳號登入主機時，先輸入 `sudo -i` 切換。

後續範例統一使用以下值。更換時，請一併修改指令裡的對應部分。

| 項目 | 範例 |
| --- | --- |
| 公開網址 | `https://dash.example.com` |
| 安裝目錄 | `/var/www/scresdash` |
| 執行帳號 | `dash` |
| Dash HTTP 埠 | `3000` |

整個站點都放在 `/var/www/scresdash`。設定檔是 `.env`，SQLite 資料庫、備份和圖片放在 `data/`。

## 依賴套件安裝

以下以全新安裝的 Ubuntu Server 24.04 LTS 為例，從 NodeSource 安裝 Node.js 24 LTS，裡面已包含 npm。其他 Linux 發行版請依各自的套件管理方式安裝 Node.js 24 以上與 npm。 [Node.js 安裝方式](https://nodejs.org/en/download) · [NodeSource 安裝文件](https://nodesource.com/products/distributions)

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
apt install -y nodejs
```

Ubuntu Server 已內建 `curl`。主機沒有時，先執行 `apt install curl`。

預設使用 Node.js 內建的 SQLite，不需要另外安裝資料庫。

## 建立執行帳號

建立只用來執行 Dash 的 `dash` 帳號，以及放站點的資料夾。這個帳號不能直接登入，`data/` 只有它能讀取。顯示 `user 'dash' already exists` 時，請換一個帳號名稱，並一起修改後續指令。 [Ubuntu useradd 手冊](https://manpages.ubuntu.com/manpages/noble/man8/useradd.8.html)

```bash
useradd -r -m -d /var/www/scresdash/data -s /usr/sbin/nologin dash
```

## 取得 Dash 並安裝依賴

下載最新正式版，核對 SHA-256 後解壓並安裝依賴。已經有站點時，請改用 [一鍵更新](../UPDATES.md) 或 [手動更新](../RELEASE.md#後續版本更新)。

```bash
cd /var/www/scresdash &&
test ! -e .env && test ! -e package.json &&
base=https://github.com/speedtwcloud/SCResDash/releases/latest/download &&
curl -fLO "$base/dash.tar.gz" &&
curl -fLO "$base/dash.tar.gz.sha256" &&
sha256sum -c dash.tar.gz.sha256 &&
tar -xzf dash.tar.gz &&
npm ci --omit=dev &&
chown -R dash:dash .
```

最後一行將檔案交給 `dash` 帳號。之後的 `npm run` 指令都在這個資料夾執行，會自動改用這個帳號，不會以 root 執行 Dash。

若已有 `.env` 或 `package.json`，指令會停止，避免覆蓋站點。核對失敗時請重新下載封包和摘要檔。

若要另驗發布者簽章，請在已信任的 SCResDash 副本中執行 `npm run release:verify -- /var/www/scresdash/dash.tar.gz`，先把同一版的 `dash.tar.gz.sig` 下載到封包旁。

繼續 [Dash 設定](configuration.md)。
