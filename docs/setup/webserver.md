# 網頁伺服器配置

[建置指南](../SETUP.md) · [上一步：系統服務與自動啟動](service.md) · [下一步：首次登入與驗收](first-login.md)

> 本頁適用於 v1.0.0 之後的版本。使用 v1.0.0 時，請看 [該版的建置指南](https://github.com/speedtwcloud/SCResDash/blob/v1.0.0/docs/SETUP.md)。主機上有 MariaDB 時，不要照該版指南安裝 `mysql-server`，它會移除 MariaDB，面板會跟著停擺。

如果 Dash 和 Pterodactyl 或 Pelican 在同一台主機，可沿用現有的 [Nginx](#nginx)、[Apache](#apache) 或 [Caddy](#caddy)，為 Dash 新增獨立站點。只需完成所選伺服器的章節。修改前先確認 [Dash 服務](service.md) 能從 `http://127.0.0.1:3000/` 回應，並將下文的 `dash.example.com` 換成實際網域。設定時若改用其他連接埠，也請將 `3000` 換成該連接埠。網頁伺服器、Dash 和選用的 `cloudflared` 都以部署在同一台主機為例。

## 選擇 HTTPS 入口

| 方式 | 瀏覽器連線 | 來源伺服器 |
| --- | --- | --- |
| 網頁伺服器提供 HTTPS | `https://dash.example.com` | 由 Nginx、Apache 或 Caddy 管理 TLS |
| Cloudflare Tunnel 提供 HTTPS | `https://dash.example.com` | `cloudflared` 以 HTTP 連到網頁伺服器的 `127.0.0.1:8080` |
| 僅測試 HTTP | 在主機上測試 `127.0.0.1:8080` | 網頁伺服器只在本機提供 HTTP |

正式部署使用前兩種方式，Dash 的 `APP_URL` 和 Discord callback 都使用公開的 `https://` 網址。即使 Tunnel 到來源走 HTTP，Dash 在正式模式仍會設置 `Secure` Cookie，須從公開 HTTPS 網址完成登入。僅測試 HTTP 可確認反向代理是否工作。

### 網頁伺服器直接對外

將 DNS 的 A 記錄指向主機的公開 IPv4，有可用的公開 IPv6 再加入 AAAA 記錄。雲端安全群組和主機防火牆都要允許外部連入 TCP 80、443。若使用 UFW，可執行以下指令。

```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
```

### HTTP 來源

Tunnel 與本機 HTTP 測試都用 `127.0.0.1:8080` 接收請求，再轉送到 Dash 的 `127.0.0.1:3000`。若 `8080` 已被其他服務使用，改選未占用的埠，並同步修改站點設定、Tunnel 目標和驗證指令。使用 Tunnel 時，Dash 的來源站點無須對外開放 TCP 80、443 或 8080。若同一主機上的其他站點仍對外服務，保留它們所需的防火牆規則。

### 網頁伺服器在其他主機或容器

新站的 Dash 只接受同一台主機的連線。網頁伺服器在另一台主機，或跑在 Docker 容器裡時，會連不到 `127.0.0.1:3000`，請改用 Dash 主機的內部網路位址。

1. 以 `dash` 帳號執行 `npm --silent run environment:app`，將 **Listen address** 改成 Dash 主機的內部位址，或用 `0.0.0.0` 接受所有網路介面的連線。
2. 用防火牆限制 TCP 3000 只接受網頁伺服器的連線。這條連線是 HTTP，請只在信任的內部網路使用。
3. 重新啟動 Dash，並將下文的 `127.0.0.1:3000` 換成相同位址。

## Nginx

已安裝 Nginx 時可直接配置站點。新主機請先安裝套件。

```bash
sudo apt install -y nginx
```

建立或編輯 `/etc/nginx/sites-available/dash.conf`。

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name dash.example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

若選擇 **HTTP 來源**，將上面兩行 `listen` 換成一行 `listen 127.0.0.1:8080;`。若先前已為此網域設置 Nginx HTTPS 轉向，請讓 Tunnel 指向這個會轉送給 Dash 的 HTTP 站點。 [Nginx 反向代理文件](https://nginx.org/en/docs/http/ngx_http_proxy_module.html)

首次啟用時建立符號連結。修改已啟用的站點時，從 `nginx -t` 開始。

```bash
sudo ln -s /etc/nginx/sites-available/dash.conf /etc/nginx/sites-enabled/dash.conf
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx
```

### Nginx 自行提供 HTTPS

選擇直接對外時，在 DNS 與 TCP 80 可達後安裝 Certbot 和 Nginx 外掛。Certbot 會申請憑證、加入 HTTPS 設定與 HTTP 轉向。選擇 HTTP 來源時跳到 [Cloudflare Tunnel](#cloudflare-tunnel) 或 [驗證](#驗證)。

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx --redirect -d dash.example.com
sudo nginx -t
```

完成後依 [Certbot 憑證續期](#certbot-憑證續期) 檢查排程。

## Apache

新主機請先安裝 Apache。沿用現有 Apache 時，從啟用 `proxy`、`proxy_http` 模組開始。

```bash
sudo apt install -y apache2
sudo a2enmod proxy proxy_http
```

建立或編輯 `/etc/apache2/sites-available/dash.conf`。

```apache
<VirtualHost *:80>
    ServerName dash.example.com

    ProxyRequests Off
    ProxyPreserveHost On
    ProxyPass "/" "http://127.0.0.1:3000/"
    ProxyPassReverse "/" "http://127.0.0.1:3000/"
</VirtualHost>
```

若選擇 **HTTP 來源**，將第一行改成 `<VirtualHost 127.0.0.1:8080>`，並在該區塊上方新增 `Listen 127.0.0.1:8080`。每個監聽位址只需一個 `Listen`。 [Apache 反向代理文件](https://httpd.apache.org/docs/2.4/howto/reverse_proxy.html)

```bash
sudo a2ensite dash.conf
sudo apache2ctl configtest
sudo systemctl enable --now apache2
sudo systemctl reload apache2
```

### Apache 自行提供 HTTPS

選擇直接對外時，在 DNS 與 TCP 80 可達後安裝 Certbot 和 Apache 外掛。Certbot 會申請憑證、加入 HTTPS VirtualHost 與 HTTP 轉向。選擇 HTTP 來源時跳到 [Cloudflare Tunnel](#cloudflare-tunnel) 或 [驗證](#驗證)。

```bash
sudo apt install -y certbot python3-certbot-apache
sudo certbot --apache --redirect -d dash.example.com
sudo apache2ctl configtest
```

完成後依 [Certbot 憑證續期](#certbot-憑證續期) 檢查排程。

## Caddy

已安裝 Caddy 時可直接配置站點。新主機請先安裝套件。

```bash
sudo apt install -y caddy
```

編輯 `/etc/caddy/Caddyfile`。已有其他站點時新增一個區塊。全新安裝時可用所選區塊取代套件附帶的預設設定。

### Caddy 自行提供 HTTPS

以網域名稱作為站點位址，Caddy 會自動簽發及續期憑證，並把 HTTP 轉向 HTTPS。請先完成 [直接對外的 DNS 與防火牆設定](#網頁伺服器直接對外)。 [Caddy 自動 HTTPS 文件](https://caddyserver.com/docs/automatic-https)

```caddyfile
dash.example.com {
	reverse_proxy 127.0.0.1:3000
}
```

### Caddy 使用 HTTP 來源

為站點加上 `http://`，並限制監聽位址為本機。此區塊直接透過 HTTP 回應 `cloudflared` 或本機測試。 [Caddy bind 文件](https://caddyserver.com/docs/caddyfile/directives/bind)

```caddyfile
http://dash.example.com:8080 {
	bind 127.0.0.1
	reverse_proxy 127.0.0.1:3000
}
```

完成其中一個區塊後，檢查並套用。

```bash
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo systemctl enable --now caddy
sudo systemctl reload caddy
```

## Certbot 憑證續期

使用 Certbot 的 Nginx 或 Apache 站點可用以下指令檢查自動續期。保留簽發時所需的 DNS 與 TCP 80 連線。 [Certbot 使用指南](https://eff-certbot.readthedocs.io/en/latest/using.html#renewing-certificates)

```bash
sudo systemctl enable --now certbot.timer
sudo systemctl list-timers certbot.timer --all
sudo certbot renew --dry-run
```

## Cloudflare Tunnel

先完成所選伺服器的 HTTP 來源設定，並將公開網域加入 Cloudflare。下列步驟適用於在 Cloudflare 控制台管理的 Tunnel。

1. 在 Cloudflare **Networking → Tunnels** 選擇現有的 Tunnel，或建立新的 Tunnel，依介面提供的指令在來源主機安裝並啟動 `cloudflared`。若限制對外連線，允許 `cloudflared` 連到 Cloudflare 的 TCP、UDP 7844。 [建立 Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/) · [Tunnel 防火牆設定](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-with-firewall/)
2. 在 **Routes → Add route → Published application** 選擇公開名稱 `dash.example.com`，將 Service URL 設為 `http://127.0.0.1:8080`，Path 留空，讓網頁、Discord callback 與 API 共用這條路由。若此網域已有指向舊站的 DNS 記錄，先確認切換安排，再處理重複名稱。
3. 在 **Additional application settings → HTTP → HTTP Host Header** 填入 `dash.example.com`，讓來源網頁伺服器匹配 Dash 的站點。若需要 HTTP 自動轉向 HTTPS，請在 Cloudflare 針對 Dash 網域設定轉向。 [Cloudflare 來源參數](https://developers.cloudflare.com/tunnel/reference/origin-parameters/#httphostheader)

若已有以 `config.yml` 管理的 Tunnel，將下列規則加到現有的 `ingress:` 清單，在萬用規則之前。DNS 指向同一條 Tunnel。執行 `cloudflared tunnel ingress validate` 檢查設定後，若由 systemd 管理，執行 `sudo systemctl restart cloudflared` 套用。 [本機管理的 Tunnel 設定](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/configuration-file/)

```yaml
  - hostname: dash.example.com
    service: http://127.0.0.1:8080
    originRequest:
      httpHostHeader: dash.example.com
```

## 驗證

若使用 Tunnel 或只測試 HTTP，從主機檢查來源站點。根路徑應回應 302，導向 `/dashboard`。

```bash
curl -sS -I -H 'Host: dash.example.com' http://127.0.0.1:8080/
```

正式部署再從外部網路檢查公開 HTTPS。

```bash
curl -sS -I https://dash.example.com/
curl -sS -I http://dash.example.com/
```

HTTPS 應通過憑證驗證並回應 302，導向 `/dashboard`。啟用 HTTP 轉向時，公開 HTTP 應轉至 HTTPS。最後用瀏覽器完成 [首次登入與驗收](first-login.md)。

| 現象 | 檢查方式 |
| --- | --- |
| 網頁伺服器回傳 `502` 或 `503` | 用 `curl -I http://127.0.0.1:3000/` 確認 Dash 有回應，再核對反向代理的目標與 Dash 的 `PORT`。網頁伺服器在其他主機或容器時，見 [調整監聽位址](#網頁伺服器在其他主機或容器)。 |
| Tunnel 回傳 `502` 或出現重複轉向 | 用上方 HTTP 指令檢查來源站點，再核對 Service URL、HTTP Host Header 和來源站點的 HTTP 轉向。 |
| 公開憑證申請失敗 | 直接對外時，確認 A／AAAA 記錄和 TCP 80、443。使用 Tunnel 時，檢查 Cloudflare 的公開 DNS 與邊緣憑證狀態。 |
| Discord 回報 Redirect URI 錯誤或登入後回到登入頁 | 比對公開 HTTPS 網址、Discord Developer Portal、`APP_URL` 及 `DISCORD_REDIRECT_URI`，並確認重啟後沿用同一個 `SESSION_SECRET`。 |

日誌可查看 `/var/log/nginx/error.log`、`/var/log/apache2/error.log`、`sudo journalctl -u caddy -n 50` 或 `sudo journalctl -u cloudflared -n 50`。
