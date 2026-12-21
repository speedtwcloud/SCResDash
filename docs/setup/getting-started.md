# 開始與安裝

[建置指南](../SETUP.md) · [下一步：Dash 設定](configuration.md)

## 開始前準備

- 一台可執行 Node.js 24 以上的 Linux 主機，以及安裝套件和管理服務所需的權限。
- 一個可管理 DNS 的 Dash 專用網域，例如 `dash.example.com`。請依選擇的 [HTTPS 入口](webserver.md#選擇-https-入口) 建立 DNS。
- 一套可運作的 Pterodactyl 或 Pelican，含可用的 Wings 節點、Egg 和未使用的 Allocation。準備可建立 Application API Key 的面板管理員帳號。
- Discord Developer Portal 帳號，以及可讀取 Dash 私人 GitHub 儲存庫的帳號。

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
  sudo install -d -m 0750 -o dash -g dash /var/www/scresdash /var/www/scresdash/data
```

## 取得 Dash 並安裝依賴

### 使用 curl 下載最新版

在 Bash 執行下方指令。它會查詢 [GitHub 最新正式版本](https://docs.github.com/en/rest/releases/releases#get-the-latest-release)，下載對應的部署封包，並在 SHA-256 驗證通過後存為 `dash.tar.gz`。請準備可讀取 Dash 私人儲存庫的 GitHub token。細粒度 token 需要授予該儲存庫 `Contents: Read`。 [GitHub Release 資產文件](https://docs.github.com/en/rest/releases/assets#get-a-release-asset)

```bash
(
  set -e -o pipefail
  read -rsp 'GitHub token: ' DASH_GITHUB_TOKEN
  printf '\n'
  DASH_RELEASES_API='https://api.github.com/repos/speedtwcloud/SCResDash/releases'

  # 取得最新版的部署封包及 SHA-256
  DASH_ASSET_INFO=$(
    printf 'Authorization: Bearer %s\n' "$DASH_GITHUB_TOKEN" |
      curl -fsS -H @- -H 'Accept: application/vnd.github+json' "$DASH_RELEASES_API/latest" |
      node -e '
        const release = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
        const asset = release.assets.find(item => item.name === "dash.tar.gz");
        const sha256 = /^sha256:([0-9a-f]{64})$/i.exec(asset?.digest ?? "");
        if (!Number.isSafeInteger(asset?.id) || !sha256) {
          console.error("The latest Dash release is missing its deployment archive or SHA-256.");
          process.exit(1);
        }
        console.log(asset.id, sha256[1], release.tag_name);
      '
  )
  read -r DASH_ASSET_ID DASH_SHA256 DASH_RELEASE_TAG <<< "$DASH_ASSET_INFO"

  # 下載並驗證，成功後才存成安裝封包
  printf 'Downloading Dash %s\n' "$DASH_RELEASE_TAG"
  DASH_DOWNLOAD=$(mktemp ./dash.tar.gz.XXXXXX)
  trap 'rm -f -- "$DASH_DOWNLOAD"' EXIT
  printf 'Authorization: Bearer %s\n' "$DASH_GITHUB_TOKEN" |
    curl -fL -H @- -H 'Accept: application/octet-stream' \
      -o "$DASH_DOWNLOAD" "$DASH_RELEASES_API/assets/$DASH_ASSET_ID"
  printf '%s  %s\n' "$DASH_SHA256" "$DASH_DOWNLOAD" | sha256sum -c -
  mv -- "$DASH_DOWNLOAD" dash.tar.gz
)
```

### 從瀏覽器下載

登入 GitHub，從 [最新版發布頁](https://github.com/speedtwcloud/SCResDash/releases/latest)下載部署封包 `dash.tar.gz`，再執行 `sha256sum dash.tar.gz` 核對該版公布的 SHA-256。

### 從 Git 取得封包

使用有儲存庫讀取權限的帳號，輸入發布頁上顯示的 Git 標籤。

```bash
read -rp 'Release tag: ' DASH_RELEASE_TAG
git clone --branch "$DASH_RELEASE_TAG" --depth 1 https://github.com/speedtwcloud/SCResDash.git dash-source &&
  git -C dash-source archive --format=tar.gz -o "$PWD/dash.tar.gz" "$DASH_RELEASE_TAG"
```

### 解壓並安裝依賴

封包根目錄直接放置程式檔案，請勿直接解壓到 `/var/www`。既有站點可沿用 `/var/www/dash`，服務設定也請保留原路徑。

全新安裝時，確認 `/var/www/scresdash` 裡只有前一步建立的 `data/`，再解壓封包並安裝正式環境依賴。npm 快取會存放在 `dash` 帳號的家目錄。

```bash
sudo -u dash tar -xzf - -C /var/www/scresdash < dash.tar.gz
sudo -u dash -H bash -c 'cd /var/www/scresdash && npm ci --omit=dev'
```

繼續 [Dash 設定](configuration.md)。
