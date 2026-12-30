# 發布流程

給發布 SCResDash 新版本的維護者。站長更新站點請看[版本安裝與更新](../docs/RELEASE.md)。

## 發布新版本

1. 在最新的 `main` 上執行 `npm run wiki:status -- --strict`。落後、中斷或無法判斷時，先依 [OpenWiki 指南](OPENWIKI.md#keeping-the-wiki-current) 更新並推送 wiki，再重跑到通過。這一步在改版號之前做，版本提交本身不需要寫進 wiki。
2. 更新 `package.json`、`package-lock.json`，並新增 `docs/releases/vX.Y.Z.md`。各版的變更只寫在這個檔案。保留 `package.json` 的 `scresdash.updateProtocol`，一鍵更新靠它確認新版本支援同一套更新流程。執行 `npm run check`、`npm test` 和 `git diff --check`。v1.0.0 的下一版還要刪除 README 與安裝文件開頭「請改看 v1.0.0 的建置指南」的提示，用 `git grep -l "blob/v1.0.0/docs/SETUP.md"` 找出這些檔案，再刪除這句話。
3. 把版本提交推送到 `main`，等 GitHub Actions 的所有檢查在這個提交上通過，再於同一個提交建立版本標籤，先不要推送標籤。建立 `dist/vX.Y.Z/` 後，從標籤打包：

   ```sh
   git -c core.autocrlf=false archive --format=tar.gz -o dist/vX.Y.Z/dash.tar.gz vX.Y.Z
   ```

   在 Windows 上少了 `core.autocrlf=false`，封包內的文字檔會變成 CRLF 換行，和儲存庫的內容不同。Git 會依該標籤的 `.gitattributes` 排除 `docs/`、`contributing/`、維護設定、AI 指令與 OpenWiki。
4. 檢查封包包含 `.env.example`、執行檔案及附有 GitHub 文件連結的 README，並排除 `.env`、`data/`、資料庫、私密金鑰與開發專用檔案。封包含有 `data/` 時，既有站點的一鍵更新會拒絕安裝。計算 SHA-256，解壓驗證 `npm ci --omit=dev` 和測試。
5. 在有 Docker 的 Linux 主機，用實際封包執行一次全新安裝檢查。簽署前必須通過。

   ```sh
   npm run release:check-install -- --archive dist/vX.Y.Z/dash.tar.gz
   ```

   檢查會啟動全新的 `mysql:8.4` 容器，照[安裝文件](../docs/setup/configuration.md#mysql)建立帳號、初始化並啟動 Dash，再重開 MySQL 確認自動恢復，結束後刪除容器與暫存檔。MySQL 會記住登入過的帳號，沿用舊帳號測不出第一次連線的問題，v0.7.0 就是這樣漏掉的，所以不能用現有的測試站代替。
6. 在自己的電腦用發布金鑰簽署封包，再用目前 checkout 信任的公鑰檢查簽章。版本取自封包根目錄的 `package.json`，須與 `--version` 一致。指令會在封包旁產生簽章 `dash.tar.gz.sig` 與摘要檔 `dash.tar.gz.sha256`，檢查簽章時也會核對摘要檔。若標籤的前一個提交還有沒寫進 wiki 的變更，簽署時會顯示警告但不阻擋，因為這時標籤可能已經建立，而封包本來就不含 wiki；依第 1 步補上 wiki 即可，不必重做版本。

   ```sh
   npm run release:sign -- dist/vX.Y.Z/dash.tar.gz --version X.Y.Z --key ~/.scresdash/scresdash-release.key
   npm run release:verify -- dist/vX.Y.Z/dash.tar.gz --version X.Y.Z
   ```

7. 推送標籤，建立同標籤的 GitHub Release 草稿。發布標題與 `docs/releases/vX.Y.Z.md` 的大標題都寫 `SCResDash vX.Y.Z`，不加副標題；標籤維持 `vX.Y.Z`。發布說明可用「這版有什麼變化？」一類的標題開頭，依主題整理改動，再列安裝、升級與下載資訊。一鍵更新會在後台顯示這段說明。上傳 `dash.tar.gz`、`dash.tar.gz.sig` 與 `dash.tar.gz.sha256` 三個檔案，不要改名。摘要檔讓新站在解壓前用 `sha256sum -c` 核對下載內容。在草稿的說明寫上資產 ID、SHA-256 和下載方式。

   儲存庫開啟了不可變版本，發布後不能再更換檔案或標籤。按下發布前，確認三個檔案都已上傳，且標籤是 `vX.Y.Z`。用 API 修改草稿時，每次都要帶上 `tag_name`，否則 GitHub 可能改用自動產生的標籤發布。發布後，不登入、不帶 token 重新下載並驗證 SHA-256。
8. 在一個測試站從上一版按 **系統設定 → 系統更新** 更新，確認進度跑完、版本號正確，再公告新版本。

只建立正式 Release。草稿、預先發布和不符合 `vX.Y.Z` 的標籤不會出現在一鍵更新。

## v1.0.0 的下一版：安裝文件改回下載正式版

v1.0.0 沒有 `npm run setup`，所以建置指南暫時改從 `main` 下載。做第 2 步時一起改回來，完成後刪除這一節：

- 用 `git grep -lE "archive/main.tar.gz|正式版 v1.0.0|release, v1.0.0|newer than v1.0.0|Missing script"` 找出相關檔案，刪除 v1.0.0 與 `main` 的提示。
- 「開始與安裝」和英文指南的下載步驟，改回 `releases/latest/download/dash.tar.gz` 與 `tar -xzf dash.tar.gz`。
- 在「開始與安裝」補回用 `npm run release:verify` 檢查簽章的說明。

## 發布金鑰

每位發布者在自己的電腦產生一把 Ed25519 金鑰。私鑰只留在本機，公鑰才放進儲存庫。

```sh
npm run release:keygen
```

指令預設把私鑰寫到 `~/.scresdash/scresdash-release.key`，拒絕寫進儲存庫資料夾，並建議設定密碼。請另外離線備份私鑰（例如密碼管理器）。完成後只把畫面上的公鑰交給維護者，加入 `src/services/update/trust.json` 的 `publicKeys`：

```json
{ "publisher": "<GitHub 名稱>", "key": "<公鑰>" }
```

**私鑰不可提交到 Git、上傳到 Release、貼到聊天或議題，也不要存成 GitHub Actions secret。** 多位發布者各自使用自己的金鑰，不要共用同一把私鑰。

## 加入、撤銷與遺失金鑰

- **站點信任哪些公鑰**：站點使用目前已安裝版本內的 `trust.json`。新的公鑰要等「包含它的版本」由已受信任的金鑰簽署並發布、站點裝好之後才生效。因此第一次加入公鑰的版本，必須由既有的發布者簽署。
- **加入發布者**：新成員執行 `npm run release:keygen`，以 PR 把自己的公鑰加入 `trust.json`，由既有發布者審查合併並簽署下一個版本。
- **沒有金鑰的成員**：可以準備版本提交、標籤與發布說明，並建立 Release 草稿。由有金鑰的發布者從該標籤自行打包、簽署，上傳三個檔案後再發布。不要簽署別人提供的封包，SHA-256 只能證明檔案沒有變動，不能證明內容來自這個標籤。
- **撤銷金鑰**：發布一個從 `trust.json` 移除該項的版本，站點裝好後就不再信任舊金鑰。只有一把金鑰時，在同一個版本加入新的公鑰，最後一次用舊金鑰簽署。
- **私鑰外洩**：立即依上一項撤銷並發布新版本，同時檢查誰能寫入儲存庫的 Release。攻擊者需要同時取得私鑰和 Release 上傳權限，才能讓站點接受更新。
- **唯一的私鑰遺失**：站點無法自動改信任新的金鑰。新版本需請站長手動更新一次，或在 `.env` 的 `DASH_UPDATE_PUBLIC_KEYS` 加入新公鑰。建議至少保留兩位發布者的金鑰，或確實離線備份。
