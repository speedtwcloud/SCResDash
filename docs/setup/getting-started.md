# 開始與安裝

[建置指南](../SETUP.md) · [下一步：Dash 設定](configuration.md)

> 本頁適用於 v1.0.0 之後的版本。使用 v1.0.0 時，請看 [該版的建置指南](https://github.com/speedtwcloud/SCResDash/blob/v1.0.0/docs/SETUP.md)。主機上有 MariaDB 時，不要照該版指南安裝 `mysql-server`，它會移除 MariaDB，面板會跟著停擺。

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

以下以全新安裝的 Ubuntu Server 24.04 LTS 為例，使用 Bash、APT 和 NodeSource 安裝 Node.js 24 LTS 與 npm。其他 Linux 發行版請依各自的套件管理方式安裝 Node.js 24 以上與 npm。 [Node.js 安裝方式](https://nodejs.org/en/download) · [NodeSource 安裝文件](https://nodesource.com/products/distributions)

```bash
sudo apt update
sudo apt install -y curl
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo bash -
sudo apt install -y nodejs
node --version
```

最後應顯示 `v24` 以上的版本。

預設使用 Node.js 內建的 SQLite，不需要另外安裝資料庫。

## 開放網頁連線（可選）

新站的 Dash 只接受同一台主機的連線，外部無法直接連到 TCP 3000。MySQL 的 TCP 3306 也請只開放給需要的主機。TCP 80、443 依所選的 [HTTPS 入口](webserver.md#選擇-https-入口) 開放。

若已透過主機或雲端防火牆限制連線，可沿用現有規則。下方指令適用於準備在全新 Ubuntu 主機使用 UFW 的情況。範例假設 SSH 使用 TCP 22。SSH 使用自訂埠時，先將 `OpenSSH` 那一行改成允許實際埠。啟用後保留原有 SSH 連線，另開一個連線確認可登入，並檢查 IPv4 和 IPv6 的規則。 [Ubuntu 防火牆文件](https://ubuntu.com/server/docs/how-to/security/firewalls/)

```bash
sudo apt install -y ufw
sudo ufw allow OpenSSH
sudo ufw default deny incoming
sudo ufw enable
sudo ufw status verbose
```

## 建立執行帳號

建立只用來執行 Dash 的 `dash` 帳號，以及放站點的資料夾。這個帳號不能直接登入，`data/` 只有它能讀取。若主機已有專供 Dash 的帳號，可先用 `id dash` 和 `getent passwd dash` 核對群組、家目錄和登入 Shell，再沿用該帳號。 [Ubuntu useradd 手冊](https://manpages.ubuntu.com/manpages/noble/man8/useradd.8.html)

```bash
sudo useradd -r -U -d /var/www/scresdash/data -s /usr/sbin/nologin dash
sudo mkdir -p /var/www/scresdash/data
sudo chown -R dash:dash /var/www/scresdash
sudo chmod 750 /var/www/scresdash/data
```

## 取得 Dash 並安裝依賴

下載最新正式版並解壓，再安裝依賴。已經有站點時，請改用 [一鍵更新](../UPDATES.md) 或 [手動更新](../RELEASE.md#後續版本更新)。

```bash
cd /var/www/scresdash
sudo -u dash curl -fLO https://github.com/speedtwcloud/SCResDash/releases/latest/download/dash.tar.gz
sudo -u dash tar -xzf dash.tar.gz
sudo -u dash npm ci --omit=dev
```

之後的 `npm` 指令都在這個資料夾執行，前面加上 `sudo -u dash`，檔案才會屬於執行 Dash 的帳號。

### 核對下載的檔案（可選）

要確認下載完整時，在解壓前執行這兩行，應看到 `dash.tar.gz: OK`：

```bash
sudo -u dash curl -fLO https://github.com/speedtwcloud/SCResDash/releases/latest/download/dash.tar.gz.sha256
sha256sum -c dash.tar.gz.sha256
```

要另外確認發布者身分，可在自己的電腦 clone 儲存庫，下載同一版的 `dash.tar.gz` 與 `dash.tar.gz.sig` 放在同一個資料夾，再執行 `npm run release:verify -- <封包路徑>`。

繼續 [Dash 設定](configuration.md)。
