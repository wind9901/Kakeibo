# Apps Script 更新工具

[手機首次設定 GitHub Actions 自動部署](SETUP.md)

此工具適用於 API 版本為 4.17 的 Code.gs。GitHub Pages 更新前端時不會自動部署後端。

1. 備份原始 Code.gs 和試算表。下載 Kakeibo-upgrade.html，在本機瀏覽器開啟。
2. 貼上原始程式，產生並下載 Code.gs。若比對不到唯一的原始片段，工具會停止，請勿強行套用。write.gs 已經內嵌，不要再另外加入 Apps Script。
3. 先用試算表副本測試。核對交易與品項，確認無效金額不會移除舊交易，再測試新增、修改及同步重試。
4. 確認後替換原專案的 Code.gs，透過管理部署作業更新原部署。保留前一版以便回復。

寫入失敗時會嘗試還原原始儲存格。執行逾時或其他工具直接修改試算表時，無法保證回復成功。若出現復原未完成的訊息，請依交易 ID 比對備份與品項。

## 開發與測試

從專案根目錄執行 `python backend/build.py` 重新產生 HTML。執行 `node tests/backend.cjs` 測試模擬工作表與局部程式合併。前端測試使用 Python Playwright 和 Chromium，執行 `python tests/regression.py`。這些測試不會連線到正式帳本。
