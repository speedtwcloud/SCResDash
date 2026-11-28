# 網頁伺服器配置

[建置指南](../SETUP.md) · [上一步：系統服務與自動啟動](service.md) · [下一步：首次登入與驗收](configuration.md#首次登入與驗收)

使用 Nginx 將 `https://dash.example.com` 的請求轉送給同主機的 Dash，並由 Certbot 申請和續期 Let's Encrypt 憑證。

## 建立 Nginx 站點

確認 [Dash 服務](service.md) 可從 `http://127.0.0.1:3000/` 回應，公開 DNS 已指向這台主機，且防火牆已開放 TCP 80 和 443。

執行 `sudoedit /etc/nginx/sites-available/dash.conf`，填入下方設定。將 `server_name` 改成 `APP_URL` 使用的網域。若 Dash 連接埠有變更，修改 `proxy_pass` 的目標埠。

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

`location /` 會保留請求路徑與查詢參數，涵蓋網頁、Discord callback 和 API。範例假設瀏覽器直接連到 Nginx，所以轉送來源用 Nginx 看到的連線位址。若前面另有 CDN 或負載平衡器，需依該服務配置可信的來源位址。 [Nginx 反向代理文件](https://nginx.org/en/docs/http/ngx_http_proxy_module.html)

```bash
sudo ln -s /etc/nginx/sites-available/dash.conf /etc/nginx/sites-enabled/dash.conf
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx
curl -sS -I -H 'Host: dash.example.com' http://127.0.0.1/
```

本機透過 Nginx 查詢根路徑應回應 302，導向 `/dashboard`。同主機已有其他站點時，保留原站點設定並確認 Dash 網域只定義在此次新增的站點。

## 簽發並續期 HTTPS 憑證

從外部網路確認網域可經由 TCP 80 到達這台 Nginx。使用 HTTP 驗證時，Let's Encrypt 必須能透過公開 DNS 存取站點。

```bash
sudo certbot --nginx --redirect -d dash.example.com
sudo nginx -t
sudo systemctl enable --now certbot.timer
sudo systemctl list-timers certbot.timer --all
sudo certbot renew --dry-run
```

Certbot 會詢問聯絡信箱與服務條款，並在簽發成功後將憑證、HTTPS 監聽及 HTTP 轉向寫入 Nginx 設定。`certbot.timer` 會排程續期，`renew --dry-run` 可確認目前的方式能通過續期驗證。 [Certbot 使用指南](https://eff-certbot.readthedocs.io/en/latest/using.html)

## 驗證公開網址

從另一台電腦或外部網路執行以下指令。

```bash
curl -sS -I http://dash.example.com/
curl -sS -I https://dash.example.com/
```

HTTP 應轉向 HTTPS。HTTPS 應通過憑證驗證並回應 302 導向 `/dashboard`。再用瀏覽器走一遍 Discord 登入，確認登入後能進入儀表板。

| 現象 | 檢查方式 |
| --- | --- |
| Nginx 回傳 `502 Bad Gateway` | 用 `curl -I http://127.0.0.1:3000/` 確認 Dash 有回應，再核對 `proxy_pass` 和 Dash 的 `PORT`。 |
| Certbot 無法驗證網域 | 確認 A／AAAA 記錄指向此主機，且公開 TCP 80 可達。 |
| Discord 回報 Redirect URI 錯誤 | 比對 Discord Developer Portal、`APP_URL` 和已明確設定的 `DISCORD_REDIRECT_URI`。 |
| 登入後回到登入頁 | 確認瀏覽器從公開 HTTPS 存取，並檢查服務是否保留原本的 `SESSION_SECRET`。 |

Nginx 錯誤可用 `sudo tail -n 50 /var/log/nginx/error.log` 查看。完成後繼續 [首次登入與驗收](configuration.md#首次登入與驗收)。
