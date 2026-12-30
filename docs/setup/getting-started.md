# 開始與安裝

[建置指南](../SETUP.md) · [下一步：Dash 設定](configuration.md)

> 本頁安裝 `main` 上最新的程式，包含還沒正式發布的變更。要安裝正式版 v1.0.0，請看 [該版的建置指南](https://github.com/speedtwcloud/SCResDash/blob/v1.0.0/docs/SETUP.md)。主機上有 MariaDB 時，不要照該版指南安裝 `mysql-server`，它會移除 MariaDB，面板會跟著停擺。

## 開始前準備

需要的主機、網域、面板與 Discord 帳號列在 [建置指南](../SETUP.md#開始前先準備)。網域的 DNS 依你選擇的 [HTTPS 入口](webserver.md#選擇-https-入口) 設定，可以先建立，讓它有時間生效。

Dash 主機要能連到 Discord 和託管面板的 HTTPS API。選用其他主機上的 MySQL 時，也要能連到該資料庫。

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
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo bash -
sudo apt install -y nodejs
```

Ubuntu Server 已內建 `curl`。主機沒有時，先執行 `sudo apt install curl`。

預設使用 Node.js 內建的 SQLite，不需要另外安裝資料庫。

## 建立執行帳號

建立只用來執行 Dash 的 `dash` 帳號，以及放站點的資料夾。這個帳號不能直接登入，`data/` 只有它能讀取。顯示 `user 'dash' already exists` 時，請換一個帳號名稱，並一起修改後續指令。 [Ubuntu useradd 手冊](https://manpages.ubuntu.com/manpages/noble/man8/useradd.8.html)

```bash
sudo useradd -r -m -d /var/www/scresdash/data -s /usr/sbin/nologin dash
sudo chown dash:dash /var/www/scresdash
```

## 取得 Dash 並安裝依賴

從 `main` 下載最新的程式並解壓，再安裝依賴。已經有站點時，請改用 [一鍵更新](../UPDATES.md) 或 [手動更新](../RELEASE.md#後續版本更新)。

```bash
cd /var/www/scresdash
sudo -u dash curl -fLO https://github.com/speedtwcloud/SCResDash/archive/main.tar.gz
sudo -u dash tar -xzf main.tar.gz --strip-components=1
sudo -u dash npm ci --omit=dev
```

之後的 `npm` 指令都在這個資料夾執行，前面加上 `sudo -u dash`，檔案才會屬於執行 Dash 的帳號。

下載不完整時，解壓會顯示錯誤，重新下載即可。發布者的簽章只附在正式版，從 `main` 下載的程式沒有。

之後執行 `npm run setup` 顯示 `Missing script: "setup"` 時，表示資料夾裡是 v1.0.0。重做這一節就會換成 `main` 的程式。

繼續 [Dash 設定](configuration.md)。
