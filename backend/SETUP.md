# 手機首次設定

1. 用擁有帳本的 Google 帳號開啟 [Apps Script API](https://script.google.com/home/usersettings)，開啟 API。先備份試算表。準備 [Apps Script](https://script.google.com/home) 編輯器網址（含 projects/…/edit）和記帳 App 設定的 API 網址（結尾 /exec）。不需要連線碼。
2. [在 Google Cloud Shell 開啟專案](https://shell.cloud.google.com/cloudshell/editor?cloudshell_git_repo=https%3A%2F%2Fgithub.com%2Fwind9901%2FKakeibo.git&cloudshell_open_in_editor=backend%2FSETUP.md)。若手機看不到終端機，使用瀏覽器的桌面版網站。確認在 Kakeibo 目錄，執行以下一行。

```sh
bash backend/setup.sh
```

3. 用有此儲存庫管理權限的 GitHub 帳號登入。依提示輸入兩個網址，跟著 clasp 的 Google 登入連結授權。若最後跳到無法開啟的 localhost，將網址列完整網址貼回自己的 Cloud Shell 授權提示。此網址含一次性授權碼，請勿傳給別人。
4. 程式會先唯讀檢查。輸入 YES 會覆寫此儲存庫的 KAKEIBO_GAS 密鑰、開啟 KAKEIBO_AUTO，並立即要求首次正式部署。從 [Actions](https://github.com/wind9901/Kakeibo/actions/workflows/backend.yml) 核對版本號。手動執行時預設只檢查，勾選 deploy 才會寫入。

授權範圍涵蓋該 Google 帳號可管理的 Apps Script 專案與部署。請只讓信任的人管理儲存庫和工作流程。權杖保存在 GitHub Actions Secret，程式碼只在執行時讀取，不上傳到儲存庫。授權失效時重新執行設定。可從 Settings → Secrets and variables → Actions → Variables 移除 KAKEIBO_AUTO 暫停自動發布。要解除連線，刪除 KAKEIBO_GAS 並從 Google 帳號撤銷 clasp 授權。

## 更新與復原

main 上後端、相關測試或工作流程變更會執行測試。自動發布開啟時，使用 Google Apps Script API 讀取指定部署，套用 backend/deploy.cjs 支援的版本遷移，保留其餘檔案並更新同一部署 ID。只有前端更新時不會重發後端。現有遷移針對提供的 4.17 程式。未來功能須在 prepare 加入明確遷移和測試，單獨改寫 write.gs 會因版本保護而停止。

若編輯器有其他草稿，先確認差異再操作。部署期間避免同時編輯。若寫入後發布失敗，舊版可能仍在提供服務，請核對部署版本並重新執行。要復原先暫停自動發布，在 Apps Script 的「管理部署作業」選回先前版本。這不會復原試算表資料。測試不涵蓋真實 Google 試算表的執行行為。
