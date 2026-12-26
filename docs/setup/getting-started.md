# 開始與安裝

[建置指南](../SETUP.md) · [下一步：Dash 設定](configuration.md)

## 開始前準備

- 一台可執行 Node.js 24 以上的 Linux 主機，以及安裝套件和管理服務所需的權限。
- 一個可管理 DNS 的 Dash 專用網域，例如 `dash.example.com`。請依選擇的 [HTTPS 入口](webserver.md#選擇-https-入口) 建立 DNS。
- 一套可運作的 Pterodactyl 或 Pelican，含可用的 Wings 節點、Egg 和未使用的 Allocation。準備可建立 Application API Key 的面板管理員帳號。
- Discord Developer Portal 帳號。

網頁伺服器會將流量轉送至同一台主機上的 `127.0.0.1:3000`。Dash 主機需要連到 Discord 和託管面板的 HTTPS API。選用遠端 MySQL 時，也要允許 Dash 主機連到該資料庫。

後續範例統一使用以下值。更換網域或連接埠時，請同步修改對應設定。

| 項目 | 範例 |
| --- | --- |
| 公開網址 | `https://dash.example.com` |
| 安裝目錄 | `/var/www/scresdash` |
| 執行帳號 | `dash` |
| Dash HTTP 埠 | `3000` |

使用 SQLite 時，整個 Dash 站點都放在 `/var/www/scresdash`。設定檔是 `/var/www/scresdash/.env`，資料庫和備份放在安裝目錄下的 `data/`。

## 依賴套件安裝

以下以全新安裝的 Ubuntu Server 24.04 LTS 為例，使用 Bash、APT 和 NodeSource 安裝 Node.js 24 LTS 與 npm。其他 Linux 發行版請依各自的套件管理方式安裝 Node.js 24 以上與 npm。 [Node.js 安裝方式](https://nodejs.org/en/download) · [NodeSource 安裝文件](https://nodesource.com/products/distributions)

```bash
# 更新 APT 套件清單
sudo apt update

# 安裝 HTTPS 下載、套件簽章驗證、Git 和解壓縮工具
sudo apt install -y apt-transport-https ca-certificates curl gnupg git tar gzip

# 加入 Node.js 24 的 APT 來源並安裝 Node.js 和 npm
curl -fsSL https://deb.nodesource.com/setup_24.x -o nodesource_setup.sh &&
  sudo bash nodesource_setup.sh &&
  sudo apt install -y nodejs

# 確認版本，並記下 systemd 服務要使用的 Node.js 路徑
node --version
npm --version
command -v node
```

預設使用 Node.js 內建的 SQLite。若選用 MySQL，請依 [MySQL 設定](configuration.md#mysql) 準備資料庫。網頁伺服器與憑證套件請依所選方案安裝，參閱 [網頁伺服器配置](webserver.md)。Dash 會直接提供 `public/` 內的靜態前端。

## 開放網頁連線（可選）

在雲端安全群組和主機防火牆保留原有的管理連線。Dash 依 `PORT` 在主機可用介面監聽，`APP_URL` 只設定公開網址。請封鎖外部連入 Dash 的 TCP 3000，並限制 MySQL 的 TCP 3306 只接受需要存取的主機。公開 TCP 80、443 依所選 [HTTPS 入口](webserver.md#選擇-https-入口) 設定。

若已透過主機或雲端防火牆限制連線，可沿用現有規則。下方指令適用於準備在全新 Ubuntu 主機使用 UFW 的情況。範例假設 SSH 使用 TCP 22。SSH 使用自訂埠時，先將 `OpenSSH` 那一行改成允許實際埠。啟用後保留原有 SSH 連線，另開一個連線確認可登入，並檢查 IPv4 和 IPv6 的規則。 [Ubuntu 防火牆文件](https://ubuntu.com/server/docs/how-to/security/firewalls/)

```bash
sudo apt install -y ufw
sudo ufw allow OpenSSH
sudo ufw default deny incoming
sudo ufw enable
sudo ufw status verbose
```

## 建立執行帳號

全新主機使用下方指令建立 Dash 專用系統帳號。帳號以 `nologin` 停用直接登入，家目錄設在站點內的 `data/`。若主機已有專供 Dash 的帳號，可先用 `id dash` 和 `getent passwd dash` 核對群組、家目錄和登入 Shell，再沿用該帳號。 [Ubuntu useradd 手冊](https://manpages.ubuntu.com/manpages/noble/man8/useradd.8.html)

```bash
sudo useradd --system --user-group \
  --home-dir /var/www/scresdash/data --shell /usr/sbin/nologin dash &&
  sudo install -d -m 0750 -o dash -g dash /var/www/scresdash /var/www/scresdash/data /var/www/scresdash/data/images
```

## 取得 Dash 並安裝依賴

以 `dash` 帳號下載最新正式版本，核對 SHA-256 後解壓到 `/var/www/scresdash`，再安裝正式環境依賴。任何一步失敗都會停止，不會繼續解壓。目錄裡已有 Dash 時也會停止，既有站點請改依 [版本安裝與更新](../RELEASE.md#後續版本更新) 或 [一鍵更新](../UPDATES.md) 更新。

```bash
sudo -u dash -H bash -c '
  set -e
  cd /var/www/scresdash
  if [ -e package.json ]; then echo "這裡已經有 Dash，請改用更新流程。" >&2; exit 1; fi

  # 下載最新版的部署封包與 SHA-256 摘要檔
  url=https://github.com/speedtwcloud/SCResDash/releases/latest/download
  curl -fLO "$url/dash.tar.gz"
  curl -fLO "$url/dash.tar.gz.sha256"

  # 核對通過後才解壓，並安裝依賴
  sha256sum -c dash.tar.gz.sha256
  tar -xzf dash.tar.gz
  rm dash.tar.gz dash.tar.gz.sha256
  npm ci --omit=dev
'
```

核對時應看到 `dash.tar.gz: OK`。如果只有最後的依賴安裝失敗，排除網路問題後重跑這一步：

```bash
sudo -u dash -H bash -c 'cd /var/www/scresdash && npm ci --omit=dev'
```

摘要檔用來確認下載完整。要另外確認發布者身分，可在自己的電腦 clone 儲存庫，下載同一版的 `dash.tar.gz` 與 `dash.tar.gz.sig` 放在同一個資料夾，再執行 `npm run release:verify -- <封包路徑>`。

繼續 [Dash 設定](configuration.md)。
