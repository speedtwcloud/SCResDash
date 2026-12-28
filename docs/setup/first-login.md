# 首次登入與驗收

[建置指南](../SETUP.md) · [上一步：網頁伺服器配置](webserver.md) · [下一步：上線安全檢查](security.md)

> 本頁適用於 v1.0.0 之後的版本。使用 v1.0.0 時，請看 [該版的建置指南](https://github.com/speedtwcloud/SCResDash/blob/v1.0.0/docs/SETUP.md)。主機上有 MariaDB 時，不要照該版指南安裝 `mysql-server`，它會移除 MariaDB，面板會跟著停擺。

公開網址可以開啟後，依順序完成以下步驟。

## 設定第一位管理員

1. 用瀏覽器開啟公開的 HTTPS 網址，用你的 Discord 帳號登入。登入規則要求社群或身分組時，帳號要先符合資格。
2. 在主機開啟管理員選單，選 **Add admin**。

   ```bash
   sudo -u dash -H bash -c 'cd /var/www/scresdash && npm --silent run admin'
   ```

3. 清單會列出最近加入的會員，輸入你的編號。會員較多而沒有列出時，也可以直接輸入 Discord ID。
4. 重新載入 Dash，選單會出現管理員控制台。

### 之後新增或移除管理員

再次開啟同一個選單，**Add admin** 新增，**Remove admin** 移除，**Admin list** 列出所有管理員。對方要先登入過 Dash 一次。

要寫進腳本時，在安裝目錄以 `dash` 帳號直接指定動作：

```bash
npm --silent run admin:promote -- <Discord ID>
npm --silent run admin:demote -- <Discord ID>
npm --silent run admin:status -- <Discord ID>
npm --silent run admin:list
```

## 開放節點與 Egg

1. 開啟 **管理員控制台 → 系統設定 → 面板設定**，執行 **連接測試**，再同步節點和 Egg。
2. **同步進來的節點和 Egg 預設就會開放給會員。** 停用不想開放的項目，再核對每個 Egg 的最低資源。
3. 確認節點還有未使用的 Allocation。

## 核對預設內容

- 在 **系統設定** 填入站點名稱，核對新使用者的預設資源與資源價格。
- 要送代幣給會員時，到代碼管理建立自己的兌換碼。v1.0.0 與更早版本建立的站點有一組內建的 `WELCOME`，每個會員可以兌換一次 100 代幣。這組代碼寫在公開的原始碼裡，不想開放時請刪除。

## 驗收

1. 用配額足夠的測試帳號建立一台伺服器。到託管面板核對擁有者、節點與 Egg，並確認安裝成功、可以啟動。
2. 從主機以外的網路確認 HTTPS 可用，而且無法直接連到 TCP 3000。啟用了 HTTP 轉向時，也確認會轉向 HTTPS。
3. 在主機執行檢查，最後一行應顯示「全部完成，可以開放使用」。

   ```bash
   sudo -u dash -H bash -c 'cd /var/www/scresdash && npm --silent run setup:check'
   ```

繼續 [上線安全檢查](security.md)。想換上自己的標誌與背景，見 [使用自己的圖片](configuration.md#使用自己的圖片)。
