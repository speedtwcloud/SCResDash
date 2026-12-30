# 網頁伺服器配置

[建置指南](../SETUP.md) · [上一步：系統服務與自動啟動](service.md) · [下一步：首次登入與驗收](first-login.md)

> 本頁適用於 v1.0.0 之後的版本。使用 v1.0.0 時，請看 [該版的建置指南](https://github.com/speedtwcloud/SCResDash/blob/v1.0.0/docs/SETUP.md)。主機上有 MariaDB 時，不要照該版指南安裝 `mysql-server`，它會移除 MariaDB，面板會跟著停擺。

Dash 只在本機的 `127.0.0.1:3000` 提供 HTTP，要由網頁伺服器或 Cloudflare Tunnel 提供公開的 HTTPS。將下文的 `dash.example.com` 換成實際網域，Dash 使用其他連接埠時也一起修改 `3000`。

## 選擇 HTTPS 入口

選一種，只需要完成那一節。

| 你的情況 | 使用 |
| --- | --- |
| 主機已經有 Nginx 或 Apache，例如和面板同一台 | 在上面新增站點：[Nginx](#nginx) 或 [Apache](#apache) |
| 新主機 | [Caddy](#caddy)，設定最少，會自己處理憑證 |
| 主機沒有公開 IP，或不想對外開放連接埠 | [Cloudflare Tunnel](#cloudflare-tunnel)，不需要安裝網頁伺服器 |

### 網頁伺服器直接對外

使用 Nginx、Apache 或 Caddy 時，先將網域的 DNS A 記錄指向主機的公開 IPv4，並讓外部能連到 TCP 80、443。主機有啟用 UFW 時，執行：

```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
```

主機商有自己的防火牆或安全群組時，也要在那裡開放。

### 網頁伺服器在其他主機或容器

新站的 Dash 只接受同一台主機的連線。網頁伺服器在另一台主機，或跑在 Docker 容器裡時，會連不到 `127.0.0.1:3000`，請改用 Dash 主機的內部網路位址。

1. 在安裝目錄執行 `sudo -u dash npm run environment:app`，將 **Listen address** 改成 Dash 主機的內部位址，或用 `0.0.0.0` 接受所有網路介面的連線。
2. 用防火牆限制 TCP 3000 只接受網頁伺服器的連線。這條連線是 HTTP，請只在信任的內部網路使用。
3. 重新啟動 Dash，並將下文的 `127.0.0.1:3000` 換成相同位址。

## Nginx

安裝 Nginx 和申請憑證的 Certbot。已經安裝的套件會略過。

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
```

建立 `/etc/nginx/sites-available/dash.conf`。`client_max_body_size` 讓後台可以上傳較大的外掛，Nginx 預設只接受 1 MB。

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name dash.example.com;
    client_max_body_size 4m;

    location / {
        proxy_pass http://127.0.0.1:3000;
    }
}
```

啟用站點並申請憑證。Certbot 會詢問 email，再加入 HTTPS 設定、將 HTTP 轉向 HTTPS，並重新載入 Nginx。

```bash
sudo ln -s /etc/nginx/sites-available/dash.conf /etc/nginx/sites-enabled/
sudo certbot --nginx -d dash.example.com
```

憑證會自動續期，請讓 TCP 80 保持開放。之後修改設定時，執行 `sudo systemctl reload nginx` 套用。設定有錯時會套用失敗，網站沿用原本的設定，可以用 `sudo nginx -t` 查看錯誤的位置。

## Apache

安裝 Apache 和申請憑證的 Certbot，並啟用反向代理模組。已經安裝的套件會略過。

```bash
sudo apt install -y apache2 certbot python3-certbot-apache
sudo a2enmod proxy_http
```

建立 `/etc/apache2/sites-available/dash.conf`。

```apache
<VirtualHost *:80>
    ServerName dash.example.com
    ProxyPass "/" "http://127.0.0.1:3000/"
</VirtualHost>
```

啟用站點並申請憑證。Certbot 會詢問 email，再加入 HTTPS 設定、將 HTTP 轉向 HTTPS，並重新載入 Apache。

```bash
sudo a2ensite dash
sudo certbot --apache -d dash.example.com
```

憑證會自動續期，請讓 TCP 80 保持開放。之後修改設定時，執行 `sudo systemctl reload apache2` 套用。設定有錯時會套用失敗，網站沿用原本的設定，可以用 `sudo apache2ctl configtest` 查看錯誤的位置。

## Caddy

已經安裝 Caddy 時略過這一行。

```bash
sudo apt install -y caddy
```

編輯 `/etc/caddy/Caddyfile`。全新安裝時取代原本的內容，已有其他站點時加在後面。

```caddyfile
dash.example.com {
	reverse_proxy 127.0.0.1:3000
}
```

套用設定。Caddy 會自己申請和續期憑證，並將 HTTP 轉向 HTTPS。 [Caddy 自動 HTTPS 文件](https://caddyserver.com/docs/automatic-https)

```bash
sudo systemctl reload caddy
```

設定有錯時會套用失敗，網站沿用原本的設定，可以用 `sudo journalctl -u caddy -n 20` 查看原因。

## Cloudflare Tunnel

Tunnel 直接連到 Dash，不需要網頁伺服器、憑證，也不用開放連入的連接埠。網域要先加入 Cloudflare。

1. 在 Cloudflare 的 **Networking → Tunnels** 建立 Tunnel，依畫面顯示的指令在 Dash 主機安裝 `cloudflared`。 [建立 Tunnel](https://developers.cloudflare.com/tunnel/setup/)
2. 選 **Routes → Add route → Published application**，主機名稱填 `dash.example.com`，**Service URL** 填 `http://127.0.0.1:3000`。

Tunnel 由主機上的 `config.yml` 管理時，將這兩行加到 `ingress:` 清單的萬用規則之前，再重新啟動 `cloudflared`：

```yaml
  - hostname: dash.example.com
    service: http://127.0.0.1:3000
```

要讓 HTTP 自動轉向 HTTPS 時，在 Cloudflare 開啟 [Always Use HTTPS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/always-use-https/)。它會套用到整個網域，只想轉向 Dash 時改用轉向規則。

## 驗證

在安裝目錄再檢查一次設定，「上線」應顯示公開網址可以連到 Dash：

```bash
sudo -u dash npm run setup:check
```

最後用瀏覽器完成 [首次登入與驗收](first-login.md)。

| 現象 | 檢查方式 |
| --- | --- |
| 回傳 `502` 或 `503` | 用上方的檢查確認 Dash 正在執行，再核對轉送的位址與 Dash 的連接埠。網頁伺服器在其他主機或容器時，見 [調整監聽位址](#網頁伺服器在其他主機或容器)。 |
| 憑證申請失敗 | 確認 DNS 記錄已生效並指向這台主機，外部可以連到 TCP 80、443。 |
| Discord 回報 Redirect URI 錯誤或登入後回到登入頁 | 比對公開 HTTPS 網址、Discord Developer Portal、`APP_URL` 及 `DISCORD_REDIRECT_URI`，並確認重啟後沿用同一個 `SESSION_SECRET`。 |

日誌可查看 `/var/log/nginx/error.log`、`/var/log/apache2/error.log`、`sudo journalctl -u caddy -n 50` 或 `sudo journalctl -u cloudflared -n 50`。
