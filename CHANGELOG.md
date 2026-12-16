# Changelog

本專案變更記錄。格式參考 [Keep a Changelog](https://keepachangelog.com/zh-TW/1.1.0/)。

## [未發布]

`APP_VERSION`: `v2-20261216-master-signoff-btn` · 分支 `v2/portfolio`

### 變更
- **Master List**：操作列加回「加入會簽出表」（📝）；單筆可由報價直接進入會簽編輯／出表，不必先上傳 NN1。僅有工程會簽權限者可見。

`APP_VERSION`: `v2-20261216-eng-signoff-css` · 分支 `v2/portfolio`

### 修正
- **工程會簽側欄**：移除 CSS `display:none !important`（先前仍強制隱藏），管理員等有權限帳號可再見到「工程部 → 項目登記·會簽出表」。

`APP_VERSION`: `v2-20261216-eng-signoff-nav` · 分支 `v2/portfolio`

### 變更
- **工程會簽**：側欄「項目登記·會簽出表」改回依權限顯示。管理員（全部權限）與工程部／QS（可看工程會簽）可見；行政／財務預設不可見。取消先前對所有人強制隱藏的攔截。

`APP_VERSION`: `v2-20261207-qs-feedback-batch` · 分支 `v2/portfolio`

### 變更
- **ISO 文件**：子判項（如 SC-004.1）於 API／寬表獨立一行；**分判合約／判項儲存後自動出現**（讀取 `subcontractors`，無另建 ISO 列）；仍預設寬表格（卡片僅系統設定開啟）。
- **分判付款**：簽訂分判合約 SC ≥ HK$300,000 新增時須中期糧款計算書（既有普通付款可編輯）；Prepared by 限 QS 五位。
- **分包糧期矩陣**（上一版已上線）：Summary 與付款合併、未指定 Sub-IP 列。

`APP_VERSION`: `v2-20261201-ip-sc-matrix-sync` · 分支 `v2/portfolio`

### 變更
- **分包糧期矩陣**：Summary 與付款登記合併補欄（例：文生 SC-004）；無 Sub-IP 的已付 SC 歸「未指定 Sub-IP」列，與登記總額對帳。

`APP_VERSION`: `v2-20261201-iso-cards-setting` · 分支 `v2/portfolio`

### 變更
- **ISO 文件**：卡片槽位自頁面移除；僅寬表格。管理員於「系統設定 → 界面與功能」開啟後方顯示卡片（伺服器 `iso_card_slots_enabled`）。

`APP_VERSION`: `v2-20261201-iso-matrix-default` · 分支 `v2/portfolio`

### 變更
- **ISO 文件**：預設只顯示寬表格（舊版矩陣）；卡片槽位改為按鈕開啟（偏好存 localStorage）。

`APP_VERSION`: `v2-20261127-calc-sub-links` · 分支 `v2/portfolio`

### 變更
- **合約金額結算 B 項**：分判主行 → 分判付款登記；MS/C → 分判合約編號；VO 行 → 變更及扣款登記（須有判項 SC）。

`APP_VERSION`: `v2-20261124-master-autolink-pick` · 分支 `v2/portfolio`

### 變更
- **Master 自動配對預覽**：可配對表加勾選；取消勾選的報價不會在「寫入資料庫」時配對。

`APP_VERSION`: `v2-20261124-nav-history` · 分支 `v2/portfolio`

### 變更
- **應用內返回**：切換功能頁寫入瀏覽器歷史（`#頁面`）；滑鼠側鍵／瀏覽器上一頁可在系統內返回上一功能。頂欄 **←** 返回（深度＞1 時顯示）。

`APP_VERSION`: `v2-20261119-project-switch-fix` · 分支 `v2/portfolio`

### 變更
- **修 Q525 等項目無法切換**：`build_contract_calc` 登記冊 `sqlite3.Row` 誤用 `.get()` 令 summary API 失敗；改為 dict。項目視角先更新 hero、摘要失敗提示；下拉重選同一項目可強制刷新。

`APP_VERSION`: `v2-20261119-scr-ref-data` · 分支 `v2/portfolio`

### 變更
- **MS/C Ref 同步**：生產環境自 Volume **`/data/Ref/`** 讀取分判工程合約編號 xlsx（與本機 `Ref/` 並列）；`MOSSYS-OPS` 補上傳步驟。

`APP_VERSION`: `v2-20261118-scr-amount-guard` · 分支 `v2/portfolio`

### 變更
- **MS/C 登記冊合額**：Ref 同步辨識 B／CB 單 %、比例小數、**方案一／二** 等備註，不當港元；全文進備註。項目概覽 B 項金額為 0 時顯示備註；登記冊列表合額欄同步。頁面說明：G 欄填已定標港元，多方案／% 放 Remark。
- **Master 自動配對**：預覽全表／略過表、匯出預覽 CSV、UI「預覽→寫入資料庫」；核心編號須屋苑與項目名相符且不覆寫 `project_code`；寫入後記業務操作紀錄。
- **備份**：`backup_release` 優先 `_data`、可 `-IncludeProduction` 拉 mossys 庫與 uploads。

`APP_VERSION`: `v2-20261118-master-link-guard` · 分支 `v2/portfolio`

`APP_VERSION`: `v2-20261112-audit-phase3` · 分支 `v2/portfolio`

### 變更
- **操作紀錄（第三階段）**：擴至工程項目、VO／扣款、主合約 FAC、會簽出表、批次匯入、項目文件、系統設定／還原；近 7／30／90 日篩選；獨立項目欄、筆數提示、展開全部明細、CSV 含變更明細。

`APP_VERSION`: `v2-20261112-audit-phase2` · 分支 `v2/portfolio`

### 變更
- **操作紀錄（第二階段）**：業務稽核擴至糧期、帳號與角色範本、ISO 上傳／刪除、MS/C 合約登記、判項／分判商；權限矩陣與欄位變更可展開明細。

`APP_VERSION`: `v2-20261112-audit-events` · 分支 `v2/portfolio`

### 變更
- **操作紀錄**：新增業務稽核（負責人、地盤付款、Master List、項目登記），含摘要與欄位舊→新明細；可篩選帳號／模組。原 API 路徑紀錄保留在「API 紀錄」分頁。

`APP_VERSION`: `v2-20261112-role-templates` · 分支 `v2/portfolio`

### 變更
- **角色範本**：管理員可在「帳號與權限」新增、修改、還原內建範本；儲存時更新仍整套套用該範本的帳號。管理員範本維持全部可編輯。

`APP_VERSION`: `v2-20261111-access-roles` · 分支 `v2/portfolio`

### 變更
- **帳號角色範本**：新增工程部；財務與行政分開（行政＝Master 可編輯；財務＝報表可編輯）；舊 finance 範本帳號啟動時自動改為行政。

`APP_VERSION`: `v2-20261110-scr-scroll` · 分支 `v2/portfolio`

### 修正
- **MS/C 列表**：表格設最小欄寬與橫向捲動，避免多欄被壓縮後無法左右查看。

`APP_VERSION`: `v2-20261110-scr-usage` · 分支 `v2/portfolio`

### 修正
- **MS/C 掛載欄**：改緊湊雙行 chip、固定欄寬置中，避免多欄表換行错位。

`APP_VERSION`: `v2-20261109-sc-pdf-path` · 分支 `v2/portfolio`

### 修正
- **分判報價 PDF**：Excel「Quotation saved／OK」不再當成檔案路徑，避免點選 404；上傳改存相對路徑。

`APP_VERSION`: `v2-20261109-msc-flags` · 分支 `v2/portfolio`

### 變更
- **MS/C 編輯**：Sheet 改稱「年份」；合約狀態改 ✔／NA／未填下拉（與 ISO 上傳分開）。

`APP_VERSION`: `v2-20261109-msc-open-sc` · 分支 `v2/portfolio`

### 修正
- **MS/C 掛載明細**：改開該地盤「分判商登記」並帶出對應判項，不再跳到工程項目表。

`APP_VERSION`: `v2-20261109-msc-child` · 分支 `v2/portfolio`

### 變更
- **MS/C 自動配對**：子項（如 SC-004.1、SC-005A）改標「附屬於父項」，不計入金額不符。

`APP_VERSION`: `v2-20261109-msc-autolink` · 分支 `v2/portfolio`

### 新增
- **MS/C 自動配對**：本項目分判判項可一鍵寫入有把握的登記表編號，並核對金額；儲存判項時若欄位空白亦會自動帶入。

`APP_VERSION`: `v2-20261109-sc-reconcile` · 分支 `v2/portfolio`

### 新增
- **MS/C 金額差異**：登記表合額 vs 地盤 `contract_sum` 加總（只讀對照，不含 VO）。

`APP_VERSION`: `v2-20261107-sc-registry-r2` · 分支 `v2/portfolio`

### 變更
- **Master List**：工具列與已配對列可跳轉 MS/C 登記表（帶搜尋條件）。
- **MS/C 掛載**：點掛載數開啟明細，可直達地盤項目。

`APP_VERSION`: `v2-20261107-sc-registry` · 分支 `v2/portfolio`

### 變更
- **MS/C 登記表**：判項儲存回寫登記表；列表顯示掛載數與 FAC／ISO／備註欄；Ref 較新提示；`/options` 優化判項選單。

`APP_VERSION`: `v2-20261107-login-hint` · 分支 `v2/portfolio`

### 變更
- **登入頁**：補充忘記密碼請聯絡系統管理員之說明。

`APP_VERSION`: `v2-20261107-account-ui` · 分支 `v2/portfolio`

### 變更
- **使用者選單**：頂欄只顯示一個名稱；下拉補「角色」說明。
- **帳戶設定**：資料庫帳號可改顯示名稱與密碼；環境變數帳號（如 qs）顯示說明，須由管理員在伺服器調整。

`APP_VERSION`: `v2-20261107-user-menu` · 分支 `v2/portfolio`

### 變更
- **登入帳戶 UI**：使用者資訊、登出、我的權限與管理員捷徑改至頂欄右上角選單；側欄底部僅保留匯入與收合。

`APP_VERSION`: `v2-20261106-staff-sort` · 分支 `v2/portfolio`

### 新增
- **項目負責人管理**：表頭可排序（點欄標題切換升冪／降冪；預設依報價＋項目數降冪）。

`APP_VERSION`: `v2-20261106-staff-deactivate` · 分支 `v2/portfolio`

### 修正
- **項目負責人停用**：DELETE `/api/staff/<id>` 不再因缺姓名欄位而 500。

`APP_VERSION`: `v2-20261104-pic-identity-r5` · 分支 `v2/portfolio`

### 修正
- **項目負責人 identity ec**：Eddy Chan／Eddy 合併為 **ec**（顯示 Eddy Chan）。

`APP_VERSION`: `v2-20261104-pic-identity-r4` · 分支 `v2/portfolio`

### 變更
- **項目負責人顯示**：identity 慣用名改英文（Pi Lap Sun、Joson Wong）；名單主欄以 `name_en` 為先，中文保留副標。

`APP_VERSION`: `v2-20261104-pic-identity-r3` · 分支 `v2/portfolio`

### 修正
- **項目負責人 identity jw**：Joson Wong／JosonWong／joson／黃德明 合併為縮寫 **jw**（顯示名 黃德明）。

`APP_VERSION`: `v2-20261104-pic-identity-r2` · 分支 `v2/portfolio`

### 修正
- **項目負責人名單**：identity 與 staff 追加列去重（修正 皮立新／Pi Lap Sun 雙列）；項目統計含 `qs_in_charge`；畫面優先顯示中文名。

`APP_VERSION`: `v2-20261104-pic-identity-r1` · 分支 `v2/portfolio`

### 修正
- **staff 合併**：停用重複負責人時釋放 `code` UNIQUE，避免生產 init_db 失敗。

`APP_VERSION`: `v2-20261104-pic-identity` · 分支 `v2/portfolio`

### 修正
- **項目負責人 identity**：Mr. Pi／Pi Lap Sun／皮立新 合併為縮寫 **pi**；名單統計、staff 合併、主檔 `person_in_charge` 正規化（init_db 遷移）。

`APP_VERSION`: `v2-20261104-admin-logout` · 分支 `v2/portfolio`

### 新增
- **/admin 登出**：頂欄顯示已登入帳號；「登出」呼叫 session 登出並回到登入頁（可再進 /admin）。

`APP_VERSION`: `v2-20261104-admin-access` · 分支 `v2/portfolio`

### 新增
- **/admin 登入管理**：分頁「登入管理」整合帳號與權限（同主程式 AccessAdmin API）；`/admin#access` 直達。

`APP_VERSION`: `v2-20261104-upload-layout` · 分支 `v2/portfolio`

### 變更
- **uploads 分類目錄**：路徑改為 `{功能}/{項目或_general}/檔名`；`UPLOAD_CATEGORIES` 對照各 API。管理頁 `/admin` 顯示磁碟分類統計；`scripts/uploads_inventory.py` 可 SSH 跑。
- **匯出清單**：`GENERATED_EXPORTS` 列出不寫 uploads 的 PDF/Word 功能，避免與上傳混淆。

`APP_VERSION`: `v2-20261104-upload-naming` · 分支 `v2/portfolio`

### 變更
- **uploads 命名**：新增 `upload_naming.py`；上傳改為 `{分類子目錄}/{標籤_原檔名_YYYYMMDD}.ext`，取代根目錄 32 位 hex。涵蓋 OCR、報價 PDF、主包 FAC、分判 VO、糧期附件、Excel 匯入等；ISO 仍用 `iso/{項目}/`。
- **匯出 PDF/Word**：QS 匯報、會簽表、糧期證書、Main/SC FAC 等仍直接下載，不寫入 uploads（檔名已在 HTTP `Content-Disposition`）。

`APP_VERSION`: `v2-20261104-iso-delete-disk` · 分支 `v2/portfolio`

### 修正
- **ISO 刪除附件**：DELETE 會同步刪除 `/data/uploads` 對應實體檔（無其他 ISO／歷史版本引用時）；主動刪除不再寫入歷史版本表。

`APP_VERSION`: `v2-20261104-iso-upload-name` · 分支 `v2/portfolio`

### 變更
- **ISO 上傳檔名**：實體檔改為 `{原檔主檔名}_{YYYYMMDD}.ext`（保留使用者上傳名稱並附日期）；同項目同目錄同日同名自動加 `_8位hex` 避免覆蓋。畫面顯示仍用 `original_filename`。

`APP_VERSION`: `v2-20261026-project-audit` · 分支 `v2/portfolio`

### 變更
- **阿里云部署**：`deploy_aliyun_hk.sh` 改為 `git fetch` + `reset --hard`；容器僅綁 `127.0.0.1:8080`；`MOSSYS-OPS.md` 補本机→GitHub→阿里云流程。
- **运维**：`scripts/mossys_load_smoke.py` 可重复 API 压测（22s 门槛）；宿主机 `run_mossys_smoke.sh` + `MOSSYS-OPS.md` 说明须 `docker cp` 进容器。

### 新增
- **系統監控**：獨立頁 `/admin`（不出現在 QS 主介面）。沿用現有登入，僅管理員可看版本、資料庫修改時間、上傳容量、登入閒置、OCR 就緒、還原權杖是否已設定，以及最近寫入（失敗標色）；可每 30 秒自動更新。
- **進行中項目、N 項目結算總表**：每列顯示最後更新人與最後更新日期。在這兩頁改資料、匯入，或在工程項目儲存時會記下當時登入者。
- **部署腳本**：`scripts/deploy_aliyun_hk.sh`、`scripts/setup_caddy_aliyun.sh`（阿里云香港 + Caddy HTTPS）。

### 修正
- **登入 Cookie**：`SESSION_COOKIE_SECURE=0` 可在 Docker 上以 HTTP 调试；HTTPS 生产设 `1`。

`APP_VERSION`: `v2-20261026-portfolio-load` · 分支 `v2/portfolio`

### 修正
- **N 項目結算總表、進行中項目**：沒有新項目時不再先寫資料庫；20 秒內重複打開直接用上次結果。逾時可按「再試」，已看過的清單不會被清成空白。

`APP_VERSION`: `v2-20261026-hide-signoff` · 分支 `v2/portfolio`

### 變更
- **工程部**：側欄「項目登記·會簽出表」與 Master List「加入會簽出表」暫時隱藏，功能程式保留。

`APP_VERSION`: `v2-20261026-ip-switch` · 分支 `v2/portfolio`

### 修正
- **切換項目 · 糧期狀況**：主糧期表先顯示，分包矩陣稍後補上。同一份資料未改時伺服器直接交回上次結果，核對不再和主表搶着算。

`APP_VERSION`: `v2-20261026-ip-load` · 分支 `v2/portfolio`

### 修正
- **糧期狀況**：改讀輕量糧期 API，不再每次拉完整財務 summary；切換項目會取消舊請求，核對區與主表並行載入。

`APP_VERSION`: `v2-20261023-overview-split` · 分支 `v2/portfolio`

### 修正
- **合約金額結算**：自己先載，不再等 ISO，也不為這張表組糧期。
- **項目概覽**：只取主合約／LOA 與 SOT／SOR，不拉全部分判附件。
- **ISO 文件**：進頁先載該項目清單；分判附件按判項分批載；預覽與下載才讀檔案。

`APP_VERSION`: `v2-20261023-master-load` · 分支 `v2/portfolio`

### 修正
- **Master List**：切頁讀取逾時不再停在「載入中」；清單與統計同時讀取，再次進入先顯示上次結果。

`APP_VERSION`: `v2-20261023-list-toolbar` · 分支 `v2/portfolio`

### 修正
- **Master List、分判合約編號**：搜尋與篩選固定同一行，視窗縮窄時不再拆開走位；功能按鈕另排一行。

`APP_VERSION`: `v2-20261023-boot-sweep` · 分支 `v2/portfolio`

### 修正
- **進系統**：清瀏覽器快取若被 Edge 拖住，最多約 7 秒仍繼續登入，不再停在載入遮罩。

`APP_VERSION`: `v2-20261023-dash-pro` · 分支 `v2/portfolio`

### 修正
- **項目概覽 · 專業版**：切換項目時立即更新專業版內容，不再停在上一個項目。

`APP_VERSION`: `v2-20261022-a11y-labels` · 分支 `v2/portfolio`

### 修正
- **無障礙**：表單 `<label>` 對上輸入欄；概覽上只作標題的欄名改為普通文字，不再被標成未關聯標籤。

`APP_VERSION`: `v2-20261022-boot-cdn` · 分支 `v2/portfolio`

### 修正
- **進系統全頁載入**：不再等 jsDelivr Chart.js 與 Google Fonts。Edge 追蹤防護擋外連時，遮罩最長約 12 秒會收起。概覽圖表改為需要時才載入。

`APP_VERSION`: `v2-20261022-spin-pages` · 分支 `v2/portfolio`

### 修正
- **付款登記、工程項目、分判合約編號**：讀取逾時或被取消後改顯示再試，不再停在「載入中」。

`APP_VERSION`: `v2-20261022-load-timeout` · 分支 `v2/portfolio`

### 修正
- **切頁／切項目卡住**：讀取逾時會取消瀏覽器連線，避免 Edge／Chrome 把後面的請求排死。糧期、結算總表、進行中項目逾時或中斷時會離開「載入中」，並提示再點一次。切換項目不再重複載入糧期與付款頁。

`APP_VERSION`: `v2-20261021-progress-toolbar` · 分支 `v2/portfolio`

### 修正
- **進行中項目**：篩選列改與 N 項目結算總表相同兩行排版（狀態 Tab、PM、搜尋同一行；匯入／匯出／同步在下一行）。

`APP_VERSION`: `v2-20261021-portfolio-tabs` · 分支 `v2/portfolio`

### 修正
- **進行中項目**：狀態 Tab（進行中／已完成／全部）不再被壓成直排文字。

`APP_VERSION`: `v2-20261021-iso-missing-ui` · 分支 `v2/portfolio`

### 改善
- **ISO 文件**：主合約／分判、合約／招標 Tab 顯示必填缺件數角標（頂部長清單暫不顯示，避免判項多時版面雜亂）。

`APP_VERSION`: `v2-20261021-nav-loading` · 分支 `v2/portfolio`

### 修正
- **連續切頁載入遮罩**：切到下一頁會收起上一頁的「載入結算總表」遮罩，並取消尚未完成的讀取。結算總表不再等全部項目的分判清單才顯示。

`APP_VERSION`: `v2-20261021-profile-sweep` · 分支 `v2/portfolio`

### 改善
- **登入前自動清理**：原 Chrome Profile 若留著舊快取或記住的項目，登入頁會先清掉 Cache Storage、Service Worker，並取消自動載入上次項目，再進入系統。主題、側欄與開門動畫偏好保留。

`APP_VERSION`: `v2-20261020-access-admin` · 分支 `v2/portfolio`

### 新增
- **帳號與權限**：管理員可在系統內新增、編輯、停用、刪除登入帳號，並按範圍設定不可見／只看／可編輯（QS、財務、唯讀範本或自訂）。環境變數管理員帳號仍然有效。

`APP_VERSION`: `v2-20261020-activity-admin` · 分支 `v2/portfolio`

### 新增
- **操作紀錄**：管理員帳號可在側欄查看已登入用戶的新增／修改／刪除／上傳（路徑與時間，不含密碼）。上線前的操作沒有回溯。
- **登入角色**：`admin` 全權；`qs`／`user` 可改業務但不可進系統設定與操作紀錄；`finance` 只可改 Master List；`viewer` 只讀。帳號仍可由環境變數或系統內建帳號設定，負責人名單上的角色標籤不是登入帳號。

`APP_VERSION`: `v2-20261020-chrome-cache` · 分支 `v2/portfolio`

### 修正
- **Chrome 舊 Profile 載入舊前端**：JS/CSS 不再 `immutable` 快取一年；頁面版本與 `/api/system/status` 不一致時自動帶 `_cb` 重新載入一次。

`APP_VERSION`: `v2-20261020-q1161-sync` · 分支 `v2/portfolio`

### 資料 / 修正
- **MS/Q1161/25**：對照 QS `…_r1_20261015.xlsx` 同步付款／分判／Summary 總支出與墊支、地盤期間；**IP-03 分包支出維持 hold**（995,000，待 QS 確認後再對 Excel）。
- **Excel 同步**：`sync_excel_data` 遇重複發票號略過該列並記錄 `[SKIP]`，避免整批中斷。

`APP_VERSION`: `v2-20261020-sc-progress-zh` · 分支 `v2/portfolio`

### 改善
- **分包糧期明細**：矩陣上方進度摘要改繁中「已批／餘下」、主合約／分包標題，並加視覺進度條（對照 Excel Summary 紅框）。

`APP_VERSION`: `v2-20261020-sc-progress-strip` · 分支 `v2/portfolio`

### 改善
- **分包糧期明細**：矩陣上方加入 MTR Cert/Remain、SubCon/Remain 進度條（對照 Excel Summary 紅框）。

`APP_VERSION`: `v2-20261017-subcon-pct-auto` · 分支 `v2/portfolio`

### 改善
- **分包累計% 自動計算**：累計分包支出（按期）÷ 項目 SC 判項合約金額合計；付款／糧期變更後重算並寫入 `subcon_paid_pct`。

`APP_VERSION`: `v2-20261017-system-ip-workflow` · 分支 `v2/portfolio`

### 改善
- **系統優先糧期／分包流程**：付款表單顯示 Sub-IP、MC IP；儲存時後端解析 Sub-IP；主糧期分包總支出可由付款匯總；付款變更後糧期頁自動刷新；文案改為不依賴 Excel 匯入。

`APP_VERSION`: `v2-20261017-ip-summary-cols` · 分支 `v2/portfolio`

### 改善
- **糧期狀況**：主表顯示「申請%」「美博批款日」；分包矩陣加「美博批款日」列；Summary 匯入讀取灰區美博批數日期；編輯糧期可改美博批款日。

`APP_VERSION`: `v2-20261017-summary-sc-matrix` · 分支 `v2/portfolio`

### 修正
- **糧期頁分包矩陣一直空**：`GET /reports/summary` 的 `ip_period.sc_matrix` 誤為 `null`；改為呼叫 `build_ip_sc_matrix`（與後端匯總／解析 Sub-IP 一致）。

`APP_VERSION`: `v2-20261017-subip-infer-matrix` · 分支 `v2/portfolio`

### 修正
- **分包糧期矩陣仍空**：付款匯總 fallback 改為 Sub-IP 欄位空時亦從 `Whole works IP - NN` 解析；Summary sc_lines 無有效金額時啟用 fallback；drill-down 同步以解析 Sub-IP 對帳。

`APP_VERSION`: `v2-20261017-sc-pay-matrix-ui` · 分支 `v2/portfolio`

### 改善
- **分判商登記 · 付款彈窗**：Sub-IP 欄（含描述解析標籤）、分包糧期「→ 糧期」跳轉；O-/M- 判項提示不納入 Summary 矩陣；糧期頁矩陣格高亮與 drill-down。

`APP_VERSION`: `v2-20261017-subip-matrix` · 分支 `v2/portfolio`

### 修正
- **分包糧期矩陣（Q1161 等）**：Summary 單欄 SC 時勿誤讀 % 欄為分包總支出；匯入付款時 Sub-IP 空則從 `Whole works IP - NN` 解析；`interim_payment_sc_lines` 空時依 `(Sub-IP, 判項)` 匯總付款顯示矩陣（糧期頁標示來源）。

### 改善
- **付款登記列表**：新增 Sub-IP No.、MC IP 欄（可於欄位設定顯示／隱藏）。

`APP_VERSION`: `v2-20261017-iso-rules-guide` · 分支 `v2/portfolio`

### 改善
- **ISO 文件上傳**：可展開「提交條件說明」，列出主合約／分判 tier 與本項目主合約金額提示（與 `_scTierSlots`、≥1,000 萬會議記錄規則一致）。

`APP_VERSION`: `v2-20261016-qs-meeting-labels` · 分支 `v2/portfolio`

### 改善
- **QS 10/16 會議用字**：ISO 主合約 ≥1,000 萬美博／港澳招投標會議記錄改必填；分判槽「誠信及反圍標」；分判商登記／分判商變更工程以及扣款記錄等標題與空狀態文案。

`APP_VERSION`: `v2-20261016-perf-pass2` · 分支 `v2/portfolio`

### 改善
- **舊主機卡頓（非加機器）**：首屏 `GET /projects?lite=1` 略過彙總子查詢，背景再拉完整列表；切項先用下拉快取即時更新 UI；分判／VO 登記 API 去重；`payment_records`／`subcontractors` 索引；ISO 改打 `GET /app-config`（非 admin 不再 403 `/settings`）。

`APP_VERSION`: `v2-20261016-switch-fast` · 分支 `v2/portfolio`

### 修正
- **切換項目仍全屏 Loading**：`/projects/{id}` 22s 逾時；項目主檔返回即關 spinner；分判與當前頁（含 VO 登記）背景載入，不再阻塞切項。

`APP_VERSION`: `v2-20261016-switch-lite` · 分支 `v2/portfolio`

### 改善
- **切換項目體驗**：頂欄小 spinner（15s 後才全屏遮罩）；同一項目不重載；僅換項目時清快取；概覽 `dashboard-overview?lite=1` 延後 summary；側欄 label 關聯 projectSelect。

`APP_VERSION`: `v2-20261016-load-unstick` · 分支 `v2/portfolio`

### 修正
- **Reload 後「載入項目資料」卡住**：切項逾時必關遮罩；項目概覽先顯示基本欄位、ISO/summary 背景載入；fallback API 22s 逾時；bf cache 還原時清遮罩。

`APP_VERSION`: `v2-20261016-staff-roster` · 分支 `v2/portfolio`

### 修正
- **中期糧款 Prepared by 下拉空白**：`/staff` 在 Master List 無資料時仍合併 `staff_members` 與工程項目負責人；名單去重快取與逾時；預設帶入本項目負責人／QS。

`APP_VERSION`: `v2-20261016-sc-vo-tpl` · 分支 `v2/portfolio`

### 改善
- **sc-vo-templates Pending**：前端全域去重快取 + 15s 逾時；進入分判付款 idle 預載；後端先讀目錄再種子，減 SQLite 寫鎖等待。

`APP_VERSION`: `v2-20261015-gunicorn2` · 分支 `v2/portfolio`

### 改善
- **V2 並發**：`start.sh` 支援 `GUNICORN_WORKERS`／`GUNICORN_THREADS`；`DEPLOYMENT_TIER=v2` 且未设 workers 时 **默认 2 workers**（V1 仍为 1）。

`APP_VERSION`: `v2-20261015-overview-perf` · 分支 `v2/portfolio`

### 改善
- **項目概覽試跑卡頓**：切換項目不再多打一次 `reports/summary`（由概覽 bundle／各頁自行載入）；關閉 idle 預載「項目視角」；主合約／分判 FAC PDF 90s 逾時並可 abort；切項時取消進行中 PDF fetch。

`APP_VERSION`: `v2-20261015-load-guard` · 分支 `v2/portfolio`

### 修正
- **Chrome 間歇 loading 卡住**：試行預設關閉「自動載入上次項目」（僅勾選才載）；不再自動載入列表第一個項目；`auth/me` 與首屏 `projects`/`status` 逾時；切換項目 Abort 時關閉遮罩。

`APP_VERSION`: `v2-20261015-front-sync` · 分支 `v2/portfolio`

### 改善
- **前端版本同步**：`index.html`／`login.html` 由伺服器注入 `APP_VERSION`（`__APP_BUILD__`），避免瀏覽器仍載入舊 `?v=`；HTML `no-store`；JS/CSS 帶 `v` 參數可長快取；頂欄 badge 顯示版本，與 API 不一致時提示硬重新整理。

`APP_VERSION`: `v2-20261014-trial-batch1` · 分支 `v2/portfolio`

### 改善
- **V2 試行 batch1**：OCR `method=failed` 回 422、前端禁存；項目內發票號 `create_payment`/`update_payment` 後端去重（409）；切換項目逾時 abort 並作廢進行中請求；SQLite WAL + busy_timeout 10s。

`APP_VERSION`: `v2-20261014-proj-prefs` · 分支 `v2/portfolio`

### 改善
- **Chrome 載入卡住**：側欄可關閉「開啟時自動載入上次項目」（`qs_auto_restore_project`）；項目載入逾 12 秒顯示「取消載入／清除記憶並重試」；`index.html` 與全部 `js`／`css` 統一 cache-bust 版本。

`APP_VERSION`: `v2-20261013-iso-index` · 分支 `v2/portfolio`

### 修正
- **容器啟動崩潰**：`init_db` 不再重建 ISO 槽位 UNIQUE 索引（v4 已允許同槽多附件）；避免 `idx_iso_doc_unique_slot` IntegrityError → Gunicorn worker failed to boot。

`APP_VERSION`: `v2-20261013-proj-switch` · 分支 `v2/portfolio`

### 修正
- **切換項目載入卡住（Chrome）**：新切換會 abort 舊請求、清空 LoadPerf 快取避免重用 hung promise；整段 28s 逾時；overview/summary 單請求 22s 逾時；失敗時關閉「載入中」並提示。

`APP_VERSION`: `v2-20261006-signoff-tpl` · 分支 `v2/portfolio`

### 修正
- **會簽出表**：預覽 PDF／下載 PDF／下載 Word **共用同一份填好的 Template.docx**（對齊 `Ref/投標合約會簽表Template`）；PDF 預設 **docx → Word 或 LibreOffice**，不再預設 ReportLab。Linux 預設關閉 LO「壓成單頁」（`SIGNOFF_LO_COMPACT=1` 才啟用）。轉檔失敗回傳明確錯誤（可選 `SIGNOFF_PDF_FALLBACK_REPORTLAB=1`）。

`APP_VERSION`: `v2-20261006-signoff-lo` · 分支 `v2/portfolio`

### 修正
- **會簽 PDF（V2 容器）**：Docker 安裝 LibreOffice headless + 字型，供 `SIGNOFF_PDF_ENGINE=word` 時由 Template.docx 轉 PDF

`APP_VERSION`: `v2-20261006-text-scale` · 分支 `v2/portfolio`

### 改善
- **頂欄**：日夜模式旁文字放大／縮小（90%–125%，localStorage `qs_text_scale`）

`APP_VERSION`: `v2-20261006-nav-amt` · 分支 `v2/portfolio`

### 改善
- **導航**：「項目視角(臨時)」移至「管理」→「項目負責人管理」下方
- **表單金額**：編輯項目等欄位輸入時自動千分位；百分比欄不加逗號

`APP_VERSION`: `v2-20261006-init-guard` · 分支 `v2/portfolio`

### 改善
- **登入後卡住**：先顯示主介面再載入記憶項目；逾時自動清除 `qs_project_id`；部署版本變更時清 LoadPerf 快取；`index.html` 禁止瀏覽器長快取

`APP_VERSION`: `v2-20261006-load-perf-bundle` · 分支 `v2/portfolio`

### 改善
- **首屏載入**：`GET /api/projects/{id}/dashboard-overview` 一次返回 ISO／文件／FAC／summary；`LoadPerf` 去重快取、idle 預載
- **資料新鮮度**：付款／糧期／分判／VO／FAC／ISO 等寫入成功後自動 `invalidate` 快取（含 FormData 上傳）
- **項目概覽**：移除體驗版；舊 `localStorage` `ux` 自動改回原主題

`APP_VERSION`: `v2-20261006-load-perf` · 分支 `v2/portfolio`

### 改善
- **首屏載入**：summary 去重、並行 API、idle 預載、分判清單重用

`APP_VERSION`: `v2-20261005-qingxin-layout` · 分支 `v2/portfolio`

### 新增
- **項目概覽 · 清新版**：原主題／清新版／專業版三種版面（localStorage `fresh`）；淡色帶與重點欄位修飾，欄位同原主題
- **項目概覽 · 專業版**：原主題／專業版切換（localStorage）；KPI、合約主體、里程碑、保固金與合約結算表
- **會簽出表 · Master List**：操作列「加入會簽出表」；`POST /api/eng/intake/from-master`

### 改善
- **註冊及更新**：切換當前項目同步結算頁；頁首按鈕列版面
- **合約金額結算（A–F 利潤）**：項目視角／項目概覽；分判＋VO 明細併入公式欄
- **ISO 文件**：同槽位多檔上傳與列表；項目 ISO 附件合併顯示
- **項目概覽 Dashboard**：獨立模組與導航佈局
- **中期糧款計算書**：Prepared by 項目負責人／自填；簽署日期預設當日可留空；PDF 表頭日期用發票日
- **主要功能拖放**：左側「主要功能」與項目概覽快捷卡片可拖曳排序，localStorage 同步；↺ 還原預設
- **主合約 FAC／QS 匯報**：封面與工期等欄位對齊項目資料

`APP_VERSION`: `v2-20261003-main-con-fac-pdf` · 分支 `v2/portfolio`

### 修正
- **主合約 FAC PDF**：改用 `sc_fac_pdf._on_page_logo_only`，修復匯出 ImportError

`APP_VERSION`: `v2-20260925-ghcr` · 分支 `v2/portfolio`

### 改善
- **V2 容器部署**：Dockerfile 改回 main 最小映像；GitHub Actions 推 `ghcr.io/firegold89/ossyscu-v2` 供主機「Docker Image」拉取（繞過 registry-oci ImagePull 失敗）

`APP_VERSION`: `v2-20260925-docker-slim` · 分支 `v2/portfolio`

### 改善
- **容器部署**：精簡 Docker 映像（移除 LibreOffice Java、Noto CJK；擴充 `.dockerignore`；明確 COPY 清單），緩解 ImagePullFailed

`APP_VERSION`: `v2-20260912-dashboard-perf` · 分支 `v2/portfolio`

### 改善
- **項目概覽載入**：summary 合併查詢、略過分包糧期矩陣；Dashboard 並行 API、不再等背景頁預載；全公司 FAC 統計 45 秒快取

`APP_VERSION`: `v2-20260911-signoff-onepage` · 分支 `v2/portfolio`

### 修正
- **項目登記·會簽出表 PDF**：Linux 將 Wingdings 方格改 Unicode+DejaVu Sans（修正「?」）；移除 tblLayout 撐版、壓行高使維持單頁

`APP_VERSION`: `v2-20260911-signoff-pdf-parity` · 分支 `v2/portfolio`

### 修正
- **項目登記·會簽出表 PDF**：Docker 安裝 AR PL 明/楷、Carlito/Caladea + fontconfig 別名；Linux 轉 PDF 前正規化 docx 字型與固定表格版面，使 V2 匯出接近本機 Word

`APP_VERSION`: `v2-20260911-signoff-deploy` · 分支 `v2/portfolio`

### 修正
- **項目登記·會簽出表**：會簽 Template 納入 `assets/signoff/` 隨部署；Linux 容器以 LibreOffice 將套印 docx 轉 PDF（與本機 Word 預覽一致）

`APP_VERSION`: `v2-20260911-sc-fac-p2-gap` · 分支 `v2/portfolio`

### 變更
- **分判最終結算 PDF**：P2 結算表與三段聲明之間加約 2–3 行間距

`APP_VERSION`: `v2-20260911-sc-fac-p2-full` · 分支 `v2/portfolio`

### 變更
- **分判最終結算 PDF**：P2 重複 P1 工程帳目總結算內容，再接 QS 三段聲明 + 附錄 I 同款雙簽；附錄 I/II 保留

`APP_VERSION`: `v2-20260911-sc-fac-p2-decl` · 分支 `v2/portfolio`

### 變更
- **分判最終結算 PDF**：工程帳目總結算新增 P2（QS 三段聲明 + 附錄 I 同款美博／分判商雙簽）；附錄 I/II 保留

`APP_VERSION`: `v2-20260911-mcf-labels` · 分支 `v2/portfolio`

### 變更
- **主合約最終結算**：側欄「最終結算」改名；LAD／保固證書英文標籤；新增保修期 DLP 天數及到期日；Testing & Commissioning 僅 N21 石鼓洲項目顯示

`APP_VERSION`: `v2-20260911-ip-application` · 分支 `v2/portfolio`

### 變更
- **糧期狀況**：新增 IP Application、美博申請付款、申請日期三欄；新增/編輯表對齊附圖（含 IP Application 附件上傳）

`APP_VERSION`: `v2-20260911-vo-reg-sc-approval` · 分支 `v2/portfolio`

### 變更
- **分判變更以及扣款登記**：保留「審批表 PDF」，另加「工程指令 PDF」欄（獨立附件欄位）

`APP_VERSION`: `v2-20260911-vo-reg-main` · 分支 `v2/portfolio`

### 變更
- **變更以及扣款登記**：導航改名；新增「主合約變更以及扣款登記」區塊（工程指令 PDF、扣款 PDF）

`APP_VERSION`: `v2-20260904-signoff-tpl41` · 分支 `v2/portfolio`

### 變更
- **項目登記**：移除「載入演示」；改為正式上傳 NN1 Excel 流程

`APP_VERSION`: `v2-20260904-signoff-tpl40` · 分支 `v2/portfolio`

### 變更
- **項目登記·日期規則**：遞交 ≤ 截標；招標須早於兩者；招標距遞交/截標約 10 個工作天（不含週六日）提示
- **儲存 rematch**：405 時本機 fallback；rematch 改 silent；僅 NN1 編號變更時才呼叫 API

`APP_VERSION`: `v2-20260904-signoff-tpl39` · 分支 `v2/portfolio`

### 變更
- **項目登記·NN1 編號**：改可編輯；儲存後重新比對 Master 並更新項目編號

`APP_VERSION`: `v2-20260904-signoff-tpl38` · 分支 `v2/portfolio`

### 修正
- **截標時間·上/下午**：移除外層 label 嵌套，點空白不再誤選「上午」

`APP_VERSION`: `v2-20260904-signoff-tpl37` · 分支 `v2/portfolio`

### 變更
- **項目登記 UI**：分判報價前加「分判商名稱」；Master `subcon_company` 可自動帶入；出表寫入附件欄

`APP_VERSION`: `v2-20260904-signoff-tpl36` · 分支 `v2/portfolio`

### 變更
- **項目登記 UI**：PM 補欄加 NN1 編號（顯示 Master 比對鍵）
- **NN1 編號正規化**：`Q.0080/25` → `Q080/25`（去 Q. 前綴、合併多餘 leading zero）

`APP_VERSION`: `v2-20260904-signoff-tpl35` · 分支 `v2/portfolio`

### 修正
- **會簽出表·合約年期**：出表直接讀 DOM 日期；後端阻斷 Master 開工/完工誤填
- **項目登記 UI**：項目負責人下加開工／完工日期（Master 備用，不出會簽表）

`APP_VERSION`: `v2-20260904-signoff-tpl34` · 分支 `v2/portfolio`

### 修正
- **會簽出表·合約年期**：徹底切斷 Master 開工／完工 fallback；空日期不填；清除誤存草稿

`APP_VERSION`: `v2-20260903-signoff-tpl33` · 分支 `v2/portfolio`

### 修正
- **會簽出表·合約年期**：與 Master 開工／完工分欄；僅 `合約年期（起／迄）` 填入會簽表

`APP_VERSION`: `v2-20260903-signoff-tpl32` · 分支 `v2/portfolio`

### 修正
- **會簽出表·截標時間**：選「不填」保留 `(上/下午__:__)`；選上/下午時時間填底線 run

`APP_VERSION`: `v2-20260903-signoff-tpl31` · 分支 `v2/portfolio`

### 修正
- **項目登記·審批類別「其他」**：說明欄改顯示於 radio 下方，選「其他」即展開並聚焦

`APP_VERSION`: `v2-20260903-signoff-tpl30` · 分支 `v2/portfolio`

### 變更
- **項目登記·截標時間**：上／下午改 radio 三選一（上午｜下午｜不填），樣式同審批類別

`APP_VERSION`: `v2-20260903-signoff-tpl29` · 分支 `v2/portfolio`

### 修正
- **截標時間·上/下午**：改刪除線標示；未選則無線；可再按取消

`APP_VERSION`: `v2-20260903-signoff-tpl28` · 分支 `v2/portfolio`

### 變更
- **項目登記·截標時間**：可選上/下午（橫線標示）＋12 小時制；供方名稱｜標書編號同一行

`APP_VERSION`: `v2-20260903-signoff-tpl27` · 分支 `v2/portfolio`

### 變更
- **會簽出表·合約月數**：恢復 Template 置中填寫 `(共 X 月)`
- **項目登記 UI**：PM 補欄次序改為同會簽表 Template

`APP_VERSION`: `v2-20260903-signoff-tpl26` · 分支 `v2/portfolio`

### 修正
- **會簽出表·合約月數**：`(共 X月)` 月數靠右填寫，「月」前不留空格

`APP_VERSION`: `v2-20260903-signoff-tpl25` · 分支 `v2/portfolio`

### 修正
- **會簽 Template 更新**：合約年期「至」改回 12pt（日期區仍 11pt）

`APP_VERSION`: `v2-20260903-signoff-tpl24` · 分支 `v2/portfolio`

### 修正
- **會簽出表·合約年期**：日期區改 11pt；`(共 X 月)` 維持 12pt（含上次合約年期列）

`APP_VERSION`: `v2-20260903-signoff-tpl23` · 分支 `v2/portfolio`

### 修正
- **會簽出表·合約月數**：改只填 `(共 X 月)` 底線槽，不再壓縮日期區（修正 1.5 月錯位）

`APP_VERSION`: `v2-20260903-signoff-tpl22` · 分支 `v2/portfolio`

### 修正
- **會簽出表·合約月數**：小數（如 1.5）自動擴槽＋壓縮日期空格，維持 `(共 1.5 月)` 單行

`APP_VERSION`: `v2-20260903-signoff-tpl21` · 分支 `v2/portfolio`

### 變更
- **項目登記·合約期**：改為數值欄（月），支援 1、5、0.5 等；會簽表「共 X 月」優先採此值

`APP_VERSION`: `v2-20260903-signoff-tpl20` · 分支 `v2/portfolio`

### 修正
- **會簽 PDF 預覽**：Word COM 改 `DispatchEx` + `ExportAsFixedFormat`，避免 fallback 簡表

`APP_VERSION`: `v2-20260903-signoff-tpl19` · 分支 `v2/portfolio`

### 修正
- **會簽出表·截標日期及時間**：保留 Template 11pt（不再被表單統一 12pt 覆蓋）

`APP_VERSION`: `v2-20260903-signoff-tpl18` · 分支 `v2/portfolio`

### 修正
- **會簽 Template 更新（tpl18）**：簽署列改填 cells 2–3（新版 4 欄表）；附件欄支援空 cell 直接填文字

`APP_VERSION`: `v2-20260903-signoff-tpl17` · 分支 `v2/portfolio`

### 修正
- **會簽 Template 更新**：適配新版 `投標合約會簽表Template.docx`（日期/合約年期用 font underline 空格；截標時間保留 literal `_` 線；「其他」底線欄）

`APP_VERSION`: `v2-20260903-signoff-tpl16` · 分支 `v2/portfolio`

### 修正
- **會簽出表·字級**：表單填寫區（部份一＋簽署列）統一 12pt（Word sz 24），修正日期欄 11pt 導致底線較幼

`APP_VERSION`: `v2-20260903-signoff-tpl15` · 分支 `v2/portfolio`

### 修正
- **會簽出表·底線**：項目名稱底線延伸至整格（對齊上方「日」位）；合約總價 `$` 與金額同一底線段並延伸至 Template 線尾；統一 `w:u single` 粗度

`APP_VERSION`: `v2-20260903-signoff-tpl14` · 分支 `v2/portfolio`

### 修正
- **會簽出表·合約年期**：年月日數字改 font underline（與遞交日期欄一致），保留 Template 字級與格位

`APP_VERSION`: `v2-20260903-signoff-tpl13` · 分支 `v2/portfolio`

### 修正
- **會簽出表·合約年期**：改在 Template 底線欄填年月日，保留原 run 字級（不再重建段落導致 PDF 字變小）

`APP_VERSION`: `v2-20260903-signoff-tpl12` · 分支 `v2/portfolio`

### 改善
- **會簽出表·編輯**：右欄加「儲存／取消」、未儲存狀態提示；換項目前確認捨棄；本機 localStorage 保留各項目草稿

`APP_VERSION`: `v2-20260903-signoff-tpl11` · 分支 `v2/portfolio`

### 修正
- **會簽出表·審批「其他」**：「其他」與說明之間加兩空格；說明文字用底線 run 填寫（與 Word 底線欄一致）

`APP_VERSION`: `v2-20260903-signoff-tpl10` · 分支 `v2/portfolio`

### 修正
- **會簽出表·審批類別**：方格改 Unicode ☑/☐（Wingdings 經 Word→PDF 勾選仍會反）；右欄編輯自動同步至項目；payload 雙路徑帶 `approval_category`

`APP_VERSION`: `v2-20260903-signoff-tpl9` · 分支 `v2/portfolio`

### 修正
- **會簽出表·審批類別**：修正 Wingdings 方格 run 的 `rFonts` 被覆寫導致 PDF 預覽勾選反了（選合約卻見兩項已勾）；改為只替換 `w:sym`、保留 Template 標楷體 rPr

`APP_VERSION`: `v2-20260903-signoff-tpl2` · 分支 `v2/portfolio`

### 改善
- **會簽出表**：改用統一 Template 填欄（保留底線 run）；審批類別 tick；頁首 LOGO 換 `assets/mepork_logo`；先預覽 PDF 再下載

### 改善
- **會簽出表**：改為統一使用 `Ref/投標合約會簽表Template.docx` 空白模板填欄（不再逐項目 docx）

### 改善
- **會簽出表**：Word 改為保留模板 run 格式替換（版式不變）；PDF 本機經 Word 轉換（與 docx 一致）；右欄全部會簽內容可編輯

### 新增
- **項目登記·會簽出表（工程部 MVP）**：NN1 Excel 匯入、Master List 比對、PM 可填日期（可留空）、一鍵下載 Word（Ref 模板套印）及 PDF
- **API**：`GET /api/eng/intake/demo`、`POST /api/eng/intake/preview`、`POST /api/eng/signoff/generate`、`GET /api/eng/signoff/template`

### 改善
- **N 項目結算總表**：頂欄改兩行排版（篩選／快捷 vs 顯示／匯入）；Client 欄修正文字重疊；分判矩陣改下拉選系統分判；修正 Excel 匯入分判名稱點下拉後消失

### 改善
- **N 項目結算總表 DLP 提示**：改為整列淡色底（已過期／90 天內）+ DLP 到期欄 chip；移除每格紅／黃豎線；表上方加圖例

### 新增
- **全公司總表 P4**：「從系統同步」回填 PC/Defect Cert（Main FAC 附件）、Retention、空白 DLP／預計完工、空槽分判名稱；保留 Client FA／分判 FAC 手填狀態
- **Dashboard FAC KPI**：全公司快照（進行中、已完成、Client FA 待辦、分判待簽、DLP 90 天內）點擊跳 N 項目總表；本項目 FAC 摘要卡
- **API**：`GET /api/portfolio/stats`、`GET /api/portfolio/by-project/<id>`

### 新增
- **全公司總表 P3**：N 項目結算總表分判 FAC 矩陣（15 槽 inline 編輯、🔗 分判 FAC）；列點擊 drawer；`PUT /api/portfolio/projects/<id>/sc-status`

### 改善
- **N 項目結算總表**：預設精簡 11 欄（完整 19 欄／自選欄位）；快捷篩選 Client FA 待辦、DLP 90 天內、分判待簽；描述兩行截斷；DLP 將到期／已過期列標示

### 新增
- **全公司總表 P2**：N 項目結算總表／進度表 Excel 匯入（預覽後 upsert，未配對可建 placeholder）與匯出（FA 49 欄 r2 順序）；FA 左欄 DLP／PC Cert／Defect Cert 可編
- **全公司總表 P1**：`portfolio_projects` / `portfolio_sc_fac_status` / `portfolio_imports`；側欄「進行中項目」11 欄 +「N 項目結算總表」左欄；從既有 `projects` 自動補列；預計完工／Remark／狀態可編
- **V2 並行環境**：獨立 worktree `OSsysCU-v2`、本機 `:5001` + `_data/`、Topbar 試用 badge、`DEPLOYMENT_TIER`
- 文件：`docs/V2 Parallel Environment.md`、本機腳本 `scripts/run_local_v2.ps1`

---

## V1 歷史（main）

`APP_VERSION`: `20260827-main-con-fac-pdf2`

### 修復
- **主合約 FAC PDF**：補回 `TOP_LOGO_ZONE` 匯入，修正生成失敗

`APP_VERSION`: `20260827-main-con-fac-pdf`

### 新增
- **主合約最終結算 PDF**：P1 工程帳目總結算 (A–K) + P2 關鍵日期 · 含內部簽名欄 · 預覽／下載

`APP_VERSION`: `20260827-vault-hold`

### 修復
- **登入開門**：動畫結束跳轉前不再彈回關門；主頁承接全開光效後淡入系統

`APP_VERSION`: `20260827-ux-desktop`

### 改善
- **桌面 UX Phase 1**：登入開門動畫可跳過並記住偏好；預設動畫縮短至 12 秒
- **切換項目**：內容區局部 loading（側欄／頂欄保持可操作）
- **項目下拉／徽章**：顯示報價編號（`quotation_no` 優先）
- **Dashboard**：最近付款列點擊直達該筆付款詳情
- **Topbar**：已選項目時於概覽／付款頁顯示「➕ 新增記錄」
- **長表**：sticky 表頭（付款、Master List、負責人、報表、分判 VO 等）
- **Modal**：Esc 關閉、開啟時自動 focus
- **Session**：閒置登出前 5 分鐘頂部預警，可一鍵延長
- **Toast**：`warn` 別名自動對應 `warning` 樣式

`APP_VERSION`: `20260827-staff-roster`

### 改善
- **項目負責人**：部門下拉（物業工程部、美博工程部、QS部、行政部、會計部）；權限角色（物業工程、美博工程、QS、行政、管理、唯讀）
- **修復**：中文姓名留空時不再误报「不要使用縮寫」；旧 `eng`/`工程部` 对应美博工程／美博工程部

`APP_VERSION`: `20260827-login-gate`

### 改善
- **登入前不閃主介面**：未登入訪問 `/` 直接導向 login；主頁 auth-pending 遮罩至驗證完成
- **夾萬開門**：转轮 90° 慢转 → 微开 → 停 2 秒 → 震動 → 慢速全开（16s）

`APP_VERSION`: `20260827-qs-mgmt`

### 改善
- **品牌名稱**：「QS付款管理」→「QS管理系統」（登入頁、側欄、報告頁腳）
- **夾萬轉輪**：登入開門動畫改為 180° 慢速旋轉（ease-out）

`APP_VERSION`: `20260827-session-idle`

### 改善
- **Session 保安**：最长 1 天（`AUTH_SESSION_DAYS`）；闲置自动登出 qs 60 分钟 / admin 30 分钟（`AUTH_IDLE_MINUTES*`）
- **本机 `.env`**：启动时自动读取

`APP_VERSION`: `20260827-vault-full`

### 改善
- **夾萬登入**：全屏金庫門背景；登入成功後轉輪 + 左右開門約 6.5 秒再進入系統

`APP_VERSION`: `20260827-vault-login`

### 新增
- **登入頁夾萬門**：金庫室背景、左右門扇與轉輪；登入成功後開門動畫，進入主頁時延續進場效果

`APP_VERSION`: `20260827-restore-ui`

### 改善
- **系統設定**：管理員可上傳 `qs_system.db` 還原線上資料庫（需 RESTORE_TOKEN）
- **腳本**：`scripts/push_db_to_zeabur.py` / `.ps1` 供 CLI 上傳（需 admin 登入 + token）
- **本機兼容**：`Auth.ensure()` 旧版后端无 `/api/auth/me` 时不阻断加载

`APP_VERSION`: `20260816-auth`

### 新增
- **简易登入**：Flask Session；生产环境设 `SECRET_KEY` + `APP_ADMIN_PASSWORD` / `APP_LOGIN_PASSWORD`；`admin` 可进系统设定与还原；`qs` 日常 QS；未设密码时本机仍免登入

`APP_VERSION`: `20260815-revert-infer`

### 修正
- **還原推斷修復**：當 SC 快照被污染（如 O-003：`pre_submit_sc_paid`=1919 但 cert 內 `net_payment`=1250.7），自動從 cert json 反推原列；列表載入時 backfill 會 commit 持久化；「重新提交 → 還原」恢復普通付款列

`APP_VERSION`: `20260815-revert-snapfix`

`APP_VERSION`: `20260815-revert-preserve`

`APP_VERSION`: `20260815-revert-row`

### 修正
- **還原計算書**：若由普通付款誤提交計算書，還原後 **恢復原本付款列**（類型、已付、餘額同提交前，如 O-003 雜項）；純新增糧款列仍為「待重新提交」

`APP_VERSION`: `20260815-restore-normal`

### 改善
- **還原後列表外觀**：已還原計算書列改與普通付款列一致（無黃底／標籤）；已付顯示 0、餘額為提交前；僅 ✏️ 編輯（重新啟用後可再提交）

`APP_VERSION`: `20260815-restore-btn`

### 改善
- **計算書還原**：有效糧款列加 **「還原」** 按鈕（保留記錄、數字回提交前）；已還原列顯示「已還原至提交前」+ **「重新提交」**；不再收合或刪除留底

`APP_VERSION`: `20260815-revoke-original`

### 改善
- **撤回計算書 · 還原至未提交前**：預設收合灰色留底列，列表外觀同未出糧；提示「已收合 N 筆」；可勾「顯示已撤回留底」；🗑️ 可刪除留底

`APP_VERSION`: `20260815-revoke-keep`

### 修正
- **撤回計算書**：不再隱藏記錄；列表保留該列，已付／餘額顯示 **提交前** 判項數字，標籤「已撤回（未生效）」

`APP_VERSION`: `20260815-revoke-never`

### 改善
- **撤回計算書 · 等同未提交**：預設隱藏已撤回列；判項已付／餘額以「分判合約登記表」為準還原；已撤回列已付／餘額顯示「—」；可勾選「顯示已撤回」找回記錄

`APP_VERSION`: `20260815-revoke-presubmit`

### 修正
- **撤回計算書**：列表已付／餘額 **還原至提交前**（存快照；舊記錄撤回時自動反推）；等同「本期糧款從未發生」

`APP_VERSION`: `20260815-revoke-display`

### 修正
- **撤回計算書 · 列表已付／餘額**：已撤回列改顯示 **還原後判項累計已付** 及 **判項餘額**（唔再顯示「—」）；提交時記錄提交前快照供對照；撤回後刷新判項 `total_paid`

`APP_VERSION`: `20260815-revoke-rem`

### 修正
- **撤回計算書 · 餘額還原**：撤回後列表餘額改顯示判項還原餘額（不含本期）；已付欄顯示「—」；滑鼠提示說明

`APP_VERSION`: `20260815-cert-restore`

### 新增
- **已撤回計算書 · 還原並編輯**：清除撤回狀態、重新套用原 VO／扣款，可繼續修改並提交（列表 ✏️ 或預覽內按鈕）

`APP_VERSION`: `20260815-applied-link`

### 改善
- **VO／扣款「糧款套用」**：顯示套用於哪張中期糧款計算書（期次、日期）；**點擊可跳轉**付款登記並開啟計算書預覽

`APP_VERSION`: `20260815-cert-withdraw-keep`

### 變更
- **撤回計算書**：改為軟撤回（`revoked_at`），付款登記列表仍保留記錄並標示「已撤回」；VO／扣款解除套用、可再用於下一期
- **累計／已付**：已撤回計算書不計入判項已付、上一期累計及新期次編號
- **已撤回記錄**：僅可預覽／匯出；🗑️ 為永久刪除（需確認）

`APP_VERSION`: `20260815-svr-ref-auto`

### 修正
- **分判 VO／扣款登記**：範本 ref_no（如 `VO`、`CC`）僅為前綴佔位，新增／儲存時自動編號為 `VO-001`、`CC-001`…（按判項獨立序號）
- **編輯既有記錄**：若編號仍為佔位字樣，開啟編輯時會重新建議編號；儲存時後端亦會補全

`APP_VERSION`: `20260815-interim-std-restore`

### 修正
- **中期糧款計算書**：預覽按「返回修改」時還原標準調整項勾選及金額（修正 `selected_standard_codes: []` 導致全部取消勾選）
- **返回修改**：優先沿用預覽時的 `_pendingCert`（含剛勾選但未提交的標準項）

`APP_VERSION`: `20260815-interim-preview-fix`

### 修正
- **中期糧款計算書預覽**：改以付款記錄 `vo_ids`／表單勾選重建 model，不再只用舊 `interim_cert_json`
- **備註預填**：B 行 VO 備註優先用「變更內容」；扣款備註用「扣款內容」（顯示於減: 列）

`APP_VERSION`: `20260815-interim-auto-vo`

### 修正
- **中期糧款計算書**：新增（或編輯但未套用 VO／扣款）時，自動勾選該判項所有未套用登記項目

`APP_VERSION`: `20260815-interim-vo-remark`

### 新增
- **中期糧款計算書 Phase 2**：B 行改為每條 VO 獨立備註表（編號｜金額｜備註）· 存入 `vo_remarks` · 計算書展開 **B1/B2…** 分行 · 預覽／PDF／Word／Excel 同步

`APP_VERSION`: `20260815-interim-remark`

### 新增
- **中期糧款計算書 Phase 1**：A / B / C 行備註欄 · 系統自動填寫（A=% Work Done、B=VO 編號）· 手改後不再覆蓋 · 存入 `interim_cert_json.line_remarks` · 預覽／PDF／Word／Excel 同步

`APP_VERSION`: `20260815-qs-minus-hide`

### 修正
- **QS 匯報 PDF**：(E)=(A)-(D) 改用 ASCII 減號（避免 PDF 亂碼方塊）
- **前端**：隱藏 QS 匯報 Word 匯出按鈕

`APP_VERSION`: `20260815-qs-font-fix`

### 修正
- **QS 匯報 PDF**：修正 plain 金額儲存格未套用 8pt 字型導致數字變大

`APP_VERSION`: `20260815-qs-money-fmt`

### 修正
- **QS 匯報 PDF**：三～五節金額 HK$ 改列表頭 · 全報告負數改括號 `( )` 表示

`APP_VERSION`: `20260815-qs-sc-table`

### 修正
- **QS 匯報 PDF**：分判明細表公司欄加寬 · 金額 HK$ 改列於表頭 · 儲存格只顯示數字

`APP_VERSION`: `20260815-staff-quot`

### 新增
- **項目負責人**：點「使用情況」開啟報價清單 · 可編輯每筆報價 · 跳轉 Master List 篩選

`APP_VERSION`: `20260815-nav-settle`

### 新增
- **側欄**：工程項目下方「註冊及更新」快捷入口（當前開啟項目）

`APP_VERSION`: `20260815-qs-layout4`

### 修正
- **QS 匯報 PDF**：topMargin 增至 29mm（LOGO 區 14mm + 邊距 15mm），第一、二頁內容整體下移

`APP_VERSION`: `20260815-qs-layout3`

### 修正
- **QS 匯報 PDF**：還原第一頁段落間距（四節位置對齊上一版）· 分判表「類別」加寬至 20mm（其他支出不換行）

`APP_VERSION`: `20260815-qs-layout2`

### 修正
- **QS 匯報 PDF**：壓縮第一頁間距 · 四、費用類別概覽 KeepTogether 後強制分頁 · 分判表判項加寬（SC-004.1 不換行）· 金額欄調整

`APP_VERSION`: `20260815-qs-table-fix`

### 修正
- **QS 匯報 PDF**：全部表格統一全寬 180mm · 類別欄修復黑框（改回中文字型 Paragraph）· 四、費用類別概覽 KeepTogether 同頁 · 表頭白字右對齊

`APP_VERSION`: `20260814-qs-pdf-sync`

### 修正
- **QS 匯報 PDF 預覽**：對齊 Word 交回版 — KPI 僅首行深色表頭、糧期摘要+明細合併六欄表、表頭色統一 `#334155`、移除 A–E 結算多餘底色

`APP_VERSION`: `20260814-qs-docx-v2`

### 變更
- **QS 匯報 Word**：對照 QS 交回版（2026-08-14）調整版面 — 項目名稱中→英、KPI 表首行深色、糧期摘要+明細合併六欄表、統計行置於 KPI 表後

`APP_VERSION`: `20260814-qs-docx`

### 新增
- **QS 匯報 Word 匯出**：`qs_report_docx.py` · `GET /api/reports/boss-docx/<id>` · 項目概覽／財務報表「📝 Word」按鈕（供 QS 微調版面後交回對照 PDF）

`APP_VERSION`: `20260814-qs-pdf-layout`

### 修正
- **QS 匯報 PDF**：有 LOGO 時不再畫首頁橫線（避免遮蓋 LOGO）· 分判明細金額欄加寬並改純文字儲存格，避免換行

`APP_VERSION`: `20260814-qs-pdf-logo`

### 變更
- **QS 匯報 PDF**：每頁左上角加 Mepork LOGO（與分判結算一致）· 分判及支出明細「公司」欄中文優先、無則英文

`APP_VERSION`: `20260814-qs-preview`

### 變更
- **QS 匯報表**（項目概覽、財務報表）：改為應用內 **預覽**（`DocViewer`），與分判最終結算一致；預覽視窗可打印或下載 PDF

`APP_VERSION`: `20260814-iso-sprint-c2`

### 修正
- ISO 上傳實體檔名改為 `{槽位中文名}_{YYYYMMDD}_{短ID}.ext`（例：`主合約LOA_20260814_a1b2c3d4.pdf`）

`APP_VERSION`: `20260814-iso-sprint-c1`

### 修正
- ISO 上傳實體檔名改為 `{槽位}__{原檔名}__{短ID}.ext`（例：`main_contract_loa__主合約LOA__a1b2c3d4.pdf`），後台資料夾可辨識；畫面仍顯示原檔名

`APP_VERSION`: `20260814-iso-sprint-c`

### 新增
- **ISO Sprint C**：上傳改存 `uploads/iso/{project_code}/` · 只填 SharePoint/內網連結（不上傳副本）· 換檔/刪除保留歷史版本 · `/api/uploads/` 支援子路徑 · 歷史版本 Modal

`APP_VERSION`: `20260814-iso-sprint-b`

### 新增
- **ISO Sprint B**：主合約／分判 Tab 切換 · 主合約「合約文件／招標會議」子 Tab · 分判卡片式槽位 · 拖放上傳 · 寬表格收在「展開舊版矩陣」

`APP_VERSION`: `20260814-iso-sprint-a2`

### 修正
- ISO 文件：**補充合約金額** 欄 `<td>` 錯位已修正（數值輸入框歸位）· **其他** 維持選填（非必填）

`APP_VERSION`: `20260814-iso-sprint-a`

### 變更
- **ISO 文件登記 Sprint A**：完成度儀表板、必填/選填狀態色、表頭縮寫+tooltip、橫向捲動 sticky 首兩欄、分判列完成 % 徽章、上傳日期顯示

`APP_VERSION`: `20260813-eng-cat`

### 變更
- 「工作範疇（請重新輸入）」改名 **工程類別分類**（對應 Excel「分類清單」）
- 同步邏輯：工程類別以**分類清單**為主，另加歷史資料中未列入者（如機電工程、廣告招牌）為「資料補充」

`APP_VERSION`: `20260813-scope-grp`

### 新增
- I 欄工作範疇細項依 Excel **I→J 同列配對**自動歸入大類別（即 J 欄常見歸類）；表單可先選大類別再選細項

`APP_VERSION`: `20260813-trade-cols`

### 變更
- 工作範疇選項改為分別從 Excel **I 欄**（~1025 項細分）與 **J 欄**（~23 項歸類）已有資料同步，不再用「分類清單」sheet
- 表單：I 欄可搜尋 datalist + J 欄下拉；儲存 `trade_scope` / `trade_override` 兩欄

`APP_VERSION`: `20260813-trade-cats`

### 新增
- Master List **工作範疇分類主檔**：從 `Ref/… Quotation & Contract number.xlsx`「分類清單」同步，可新增／編輯／停用
- 新增／編輯報價／標書表單：**工作範疇**下拉 + **工作範疇（請重新輸入）**覆寫欄（對齊 Excel I/J 欄邏輯）

`APP_VERSION`: `20260813-quot-no-suggest`

### 新增
- 新增報價／標書：類型優先、自動建議編號（報價 MS/Q###、標書 MS/T###、尾碼為負責人縮寫）

`APP_VERSION`: `20260813-ui-terms`

### 變更
- UI 用語統一：「主檔」改為 **報價／標書**、**分判合約編號表** 等具體名稱

`APP_VERSION`: `20260813-master-add-icons`

### 新增
- Master List 工具列右側 **➕ 新增主檔**（手動單筆登記，有 API）
- Master List／項目負責人列表操作改為 icon 按鈕（hover 顯示 title）

`APP_VERSION`: `20260813-col-picker-all`

### 新增
- 分判合約編號、Master List、工程項目列表可自訂顯示欄位（⚙️ 欄位），設定儲存於本機
- 共用 `col_picker.js` 模組（付款登記、上述三頁一致）

`APP_VERSION`: `20260813-pay-col-picker`

### 新增
- 付款登記列表可自訂顯示欄位（⚙️ 欄位），設定儲存於本機

`APP_VERSION`: `20260813-table-fit`

### 修正
- 列表表格改回隨視窗自適應縮放（與分判合約編號相同：固定欄寬比例、長文字省略），不再改為橫向捲動

`APP_VERSION`: `20260813-table-scroll`

### 修正
- 列表表格縮窄視窗時可橫向捲動，避免最右欄被裁掉（付款登記及其他 table-wrap 頁面）

`APP_VERSION`: `20260813-pay-edit-form`

### 修正
- 付款登記：中期糧款計算書列的編輯鈕改開編輯表單，不再跳去預覽

`APP_VERSION`: `20260813-interim-cert-bold`

### 修正
- 中期糧款計算書 PDF：上期累計金額 HK$ 換行；Sub-total／總計整行粗體

`APP_VERSION`: `20260813-interim-cert-print`

### 修正
- 中期糧款計算書：logo 與標題隔兩至三行；打印改用 PDF，避免預覽 modal 印出空白

`APP_VERSION`: `20260813-interim-cert-logo`

### 修正
- 中期糧款計算書 PDF／打印 logo 按原圖比例縮放，避免被拉長走位

`APP_VERSION`: `20260813-interim-cert-amt`

### 修正
- 中期糧款計算書金額三欄：表頭置中、數字靠右；0／空白顯示 `-`；負數用括號

`APP_VERSION`: `20260813-interim-cert-align`

### 修正
- 中期糧款計算書：右兩欄對齊備註；金額三欄置中；表頭改淺色（預覽／打印／PDF／Word 一致）；隱藏 Excel；修正打印 logo 拉伸與標題 `<b>`；移除頁底 OSsysCU

`APP_VERSION`: `20260813-interim-cert-layout`

### 修正
- 承判商中期糧款計算書版面對齊使用者 Word 改版（欄寬、8pt、金額格式、小計／總計置中）；左上角沿用分判結算同一 Mepork logo 尺寸

`APP_VERSION`: `20260813-interim-cert-docx`

### 新增
- 承判商中期糧款計算書預覽可下載 Word（.docx），版面對齊 PDF，方便改完交回調格式

`APP_VERSION`: `20260810-sc-fac-p1-amtcol`

### 修正
- SC FAC P1 結算：三行標籤（中/英）粗體；HK$ 與金額數字分欄

`APP_VERSION`: `20260810-sc-fac-p1-revise`

### 修正
- SC FAC P1：移除三行免責聲明；內文 8 pt；三處結算金額粗體；分期標題/期數中文/刪除保證金備註

`APP_VERSION`: `20260810-sc-fac-text-black`

### 修正
- SC FAC 打印全文改黑色（移除灰色內文/英文副行；負數金額仍紅色）

`APP_VERSION`: `20260810-sc-fac-body-10pt`

### 修正
- SC FAC 打印內文中文字級改為 10 pt（英文副行 8 pt）

`APP_VERSION`: `20260810-sc-fac-body-12pt`

### 修正
- SC FAC 打印內文（表格、結算、聲明）中文字級改為 12 pt；雙語英文副行 10 pt

`APP_VERSION`: `20260810-sc-fac-p2-vo-text`

### 修正
- SC FAC 傳統會計 P2 頁底聲明：後加工程結算專用 wording

`APP_VERSION`: `20260810-sc-fac-p2-text`

### 修正
- SC FAC 傳統會計 P2 頁底聲明文字更新（與 P3 一致）

`APP_VERSION`: `20260810-sc-fac-p3-text`

### 修正
- SC FAC 傳統會計 P3 頁底聲明文字更新（Contra Charge 附錄）

`APP_VERSION`: `20260810-sc-fac-p3-spacer`

### 修正
- SC FAC 傳統會計 P3：總計上方單線僅 AMOUNT 欄，不延伸至空白欄

`APP_VERSION`: `20260810-sc-fac-amt-center`

### 修正
- SC FAC 傳統會計 P2/P3：AMOUNT 表頭欄內置中；附錄總計雙下框線填滿 AMOUNT 欄全寬（嵌套表強制欄寬）

`APP_VERSION`: `20260810-sc-fac-p3-amt-col`

### 修正
- SC FAC 傳統會計 P3（及 P2）附錄總計：雙下框線填滿 AMOUNT 欄全寬（修正 width=None 被誤用固定寬）

`APP_VERSION`: `20260810-sc-fac-p2-topline`

### 修正
- SC FAC 傳統會計 P2 附錄總計：UNIT/RATE/AMOUNT 三欄上方單線（對照 Word 範本）

`APP_VERSION`: `20260810-sc-fac-word-ref`

### 修正
- SC FAC 傳統會計 P2/P3 附錄表對照 Word 範本：P2 八欄（含 No.）· P3 四欄（NO/DESCRIPTION/AMOUNT）· 總計雙下框線

`APP_VERSION`: `20260810-sc-fac-docx`

### 新增
- 分判最終結算 **匯出 Word**（`python-docx`）：3 頁版面可於 Word 微調後交回對照 PDF

`APP_VERSION`: `20260810-sc-fac-classic5`

### 修正
- SC FAC 傳統會計：P2 表頭 UNIT/RATE/AMOUNT 下框線；P3 修正直向版型切換（表格不再错位）

`APP_VERSION`: `20260810-sc-fac-classic4`

### 修正
- SC FAC 傳統會計：P1 Statement 與表頭間距；分判合約編號改讀 `quotation_no`（非判項 sc_no）；P2 恢復七欄附錄表、總計僅 AMOUNT 雙下框線；P3 改直印 Contra Charge

`APP_VERSION`: `20260810-sc-fac-classic3`

### 修正
- SC FAC 傳統會計：P1 表頭四項資料欄恢復底框線；P2/P3 章節標題靠左；附錄表改三欄 NO./DESCRIPTION/AMOUNT

`APP_VERSION`: `20260810-sc-fac-classic2`

### 修正
- SC FAC 傳統會計：Word 式雙下框線（1/2 pt）；文字底線取代框線；P1 Statement 底線+空行；P2/P3 附錄標題列；P3 改 SUMMARY OF CONTRA CHARGE（Appendix II）

`APP_VERSION`: `20260810-sc-fac-classic`

### 修正
- SC FAC **傳統會計**主題對齊 PPT p20/p22：表頭資料底線；結算表三欄（中/英/金額）；括號負數紅色；結算總額／剩餘應付／Total Outstanding 數值上框+雙下框；P2/P3 移除 FINAL ACCOUNT、附錄標題列、表頭底線、VO 總計對齊 DESCRIPTION 欄

`APP_VERSION`: `20260810-sc-fac-themes`

### 新增
- SC FAC **打印主題**：駿昇格線（預設格線版）／傳統會計（PPT p20 正文無框線）；預覽可切換；匯出沿用所選主題

`APP_VERSION`: `20260810-sc-fac-logo`

### 修正
- SC FAC：P1 簽名 72mm／日期 52mm；P2/P3 雙簽 88mm
- P2 VO 表頭改淺灰底深字；三頁左上角加 Mepork LOGO（`assets/mepork_logo.png`）

`APP_VERSION`: `20260810-sc-fac-sig2`

### 修正
- SC FAC 簽名線：P1 簽名 62mm／日期 42mm；P2/P3 雙簽 68mm；移除中間直線分隔

`APP_VERSION`: `20260810-sc-fac-sig`

### 修正
- SC FAC PDF：P1 內部簽名（編制者／合約部／項目部／總經理）固定於頁底 footer；P2/P3 分判商簽名底線縮短

`APP_VERSION`: `20260808-sc-fac-v2`

### 修正
- 分判 FAC 預覽：改 fetch → blob URL 載入 iframe（避免 Chrome 直接下載）
- PDF 結算表：雙欄格線表格、表頭框線、負數括號格式；P1 無分判商頁腳

`APP_VERSION`: `20260808-sc-fac-preview`

### 新增
- 分判最終結算：**預覽 → 匯出 / 打印**（應用內 PDF 預覽器；預覽用 `inline=1`，每次帶時間戳避免快取舊檔）

`APP_VERSION`: `20260808-sc-fac`

### 新增
- 左欄 **分判最終結算**（SC Final Account · PPT 第20–21頁）
- **每判項一 PDF**（3 頁）：P1 直向結算+簽名（編制者／合約部／項目部／總經理）· P2 橫向 VO 摘要 · P3 直向 MP 結算
- 對照 Final Account Excel 範本；自動帶入合約價、VO、扣款、已付
- API：`GET /api/projects/<id>/sc-fac`、`GET .../subcontractors/<id>/sc-fac/pdf`

`APP_VERSION`: `20260808-main-con-fac`

### 新增
- 左欄 **最終結算**（Main Con Final Account · PPT 第19頁）
- 工程帳目總結算表 (A)–(K)：自動帶入承建金額、補充合約、VO 變更、扣款、糧期已批款；可手動覆寫
- 工程完工關鍵日期總覽 + 結算書／PC／Make Good 證書上傳
- API：`GET/POST /api/projects/<id>/main-con-fac`、`POST .../main-con-fac/upload`

`APP_VERSION`: `20260808-sc-vo-phase-c`

### 新增
- **分判變更以及扣款登記** Phase C：關鍵字搜尋、類型篩選、**匯出 CSV**（對齊 p16 矩陣欄）
- 舊頁 **分判變更扣款** 加提示橫幅，連結至新頁正式登記

`APP_VERSION`: `20260808-sc-vo-ref-auto`

### 新增
- **變更工程編號 / 扣款編號** 按 **判項 + 類型** 自動遞增（`VO-001`、`CC-001` 各自獨立；序號仍為項目全局）
- API：`GET /api/projects/<id>/sc-vo-records/next-ref?sc_no=&record_type=`；新增時留空則後端自動分配

`APP_VERSION`: `20260808-sc-vo-reg-modal`

### 變更
- **新增變更登記** modal 對齊 **分判付款登記**：序號、發票日期／號碼、報價單、判項、公司名、工程描述、OA、備注
- 金額區：變更工程 → 變更金額／變更內容／VO 編號；扣款 → 扣款金額／扣款內容／CC 編號（隱藏報價單、付款授權）
- 變更工程專用：主合約變更編號、審批表 PDF、報價單 PDF 上傳
- DB：`sc_vo_records` 擴充上述欄位；API `POST /api/sc-vo-records/<id>/upload`

`APP_VERSION`: `20260807-sc-vo-reg`

### 新增
- 左欄 **分判變更扣款** 下新增 **分判變更以及扣款登記**（`sc-vo-reg`）；舊頁保留作模板／糧款套用對照
- PPT p16 矩陣表：判項分組 · 變更工程欄 + 扣款欄並列；新增 modal 支援 **1.變更工程** / **2.扣款** radio（Phase A：無附件）
- 前端模組 `sc_vo_reg.js`；共用既有 `sc_vo_records` API

`APP_VERSION`: `20260807-doc-settings`

### 變更
- **文件管理設定** 集中於 **系統設定** 獨立卡片：全局文件庫 URL + 各項目 URL 表格（搜尋、一次儲存）
- API：`GET/POST /api/settings/doc-library`；工程項目 modal 移除文件庫欄位

`APP_VERSION`: `20260807-doc-library`

### 新增
- **文件庫連結（兩層）**：系統設定 **公司文件庫 URL（全局）**；工程項目 **ISO／文件庫連結（本項目）**
- ISO 文件頁：**開本項目文件庫**（優先）、**開公司文件庫**（全局 fallback）
- DB：`projects.doc_library_url`；settings `doc_library_url`

`APP_VERSION`: `20260805-iso-docs`

### 新增
- 左欄 **項目概覽** 下新增 **ISO 文件**；頁面 **ISO文件登記**
- **ISO 文件上傳**：主合約表格（LOA、Optional、MOU、NDA、TMC 會議記錄、投標會簽表等）及分判商表格（投標確認單、領取標書、開標記錄、合約會簽表等）
- API：`GET/POST /api/projects/<id>/iso-documents`、`POST .../upload`、`DELETE /api/iso-documents/<id>`、`PATCH .../iso-meta`
- DB：`iso_document_files` 表；`projects.supplemental_contract_amount`

`APP_VERSION`: `20260805-sc-contract`

### 變更
- 分判付款登記 Tab／Card 改名 **分判合約登記表**；按鈕 **新增合約／判項**
- 新增判項表單：**判項類型**（報價單／分判合約）；合約模式：合約編號、Retention Sum、隱藏報價日期／累計已付／OA 狀態編號
- DB：`subcontractors.sc_entry_type`、`retention_sum`

`APP_VERSION`: `20260805-pay-tabs`

### 變更
- **分判付款登記** 整合 **判項及支出**：頁內分頁（判項及支出｜付款登記），左欄移除獨立「分判及支出」選單
- 判項分頁：**新增判項**；付款分頁：**新增記錄**（原功能不變）

`APP_VERSION`: `20260805-ip-search`

### 新增
- 糧期狀況：**搜尋**（期數、日期、金額、收款、IP Cert.、分判編號）；同步篩選分包矩陣與糧期核對

`APP_VERSION`: `20260805-ip-cert`

### 新增
- 糧期狀況：**IP Cert. 附件上傳**（PDF/圖片）；表格 **IP Cert.** 欄顯示 📄 預覽
- API：`POST/DELETE /api/interim-payments/<id>/ip-cert-attachment`

`APP_VERSION`: `20260804-ip-receipt`

### 新增
- 糧期狀況：**則師批款** 改名 **業主批款**；新增 **收款記錄（支票／過數）** 欄
- 糧期編輯：支票號碼／銀行／日期（格式 `#828310 , 003, 22/3/2025`）或過數備註；**上傳支票附件**（PDF/圖片）
- API：`POST/DELETE /api/interim-payments/<id>/receipt-attachment`
- 糧期收款 **銀行** 下拉：HKICL 全港持牌／虛擬銀行清算代碼一覽（可搜尋）

`APP_VERSION`: `20260804-summary-import`

### 新增
- **`summary_importer.py`**：匯入 `Ref/Summary.xlsx`（拆行、客方續行、N23 多 Q 編號）
- API：`POST /api/import/summary`、`POST /api/import/summary/sync`
- 工程項目頁：**列表 / 卡片** 切換（二選一）；**同步 Ref/Summary.xlsx** 按鈕
- Summary 拆行：**客方** vs **主承判商** 分欄；**多 MP 編號**（`project_mp_contracts` 子表，如 N23）
- **雙客方**：`client_secondary` 欄位；Excel 客方續行（非主承判商）→ 第二客方；列表 / 卡片 / 編輯表單分欄顯示
- 編輯項目：**MP合約編號多選**（標籤式加入／移除／設主編號；同步 `project_mp_contracts`）
- Summary 列表：多 MP 項目（如 N23）**收合/展開**子列，樣式對齊分判分組
- 工程項目新增/編輯表：依 Cover Page PPT 重排欄位；附件上傳；保固金退還第一/二期日期可並存

`APP_VERSION`: `20260804-cover-page-ui`

### 新增（Cover Page · 工程項目 UI）
- 工程項目頁：**Summary 全公司總表**（第2頁欄位）
- 新增/編輯項目：**Cover Page 主檔**分頁（會計編號、工期、保固金、里程碑等）
- 項目卡片 + Summary：**註冊及更新** → **項目金額結算**頁（第5頁 A–E）
- 結算頁可覆寫 C、結算工程總額、FAC 日期

`APP_VERSION`: `2026-08-04-cover-page-db`

### 新增（Cover Page · 工程項目主檔 DB）
- **`project_cover.py`**：Summary 列格式、Cover Page payload、A–E 結算（B=分判 / C=物料及其他）
- `projects` 表擴充 25 欄（會計編號、MP合約編號、落標價、工期日期、保固金、FAC 等）
- 新表 **`project_documents`**（Cover Page 附件1／附件3 分類）
- API：`GET /api/company-summary`、`GET /api/projects/<id>/cover-page`、項目文件 CRUD

`APP_VERSION`: `2026-08-03-pay-interim-pick-tick`

### 變更
- 中期糧款：標準調整項併入勾選清單（checkbox），**勾選才顯示**於計算書表格

`APP_VERSION`: `2026-08-03-pay-interim-line-catalog`

### 新增
- **`sc_vo_templates.py`**：VO／扣款／計算書標準行項目目錄（罰款、CP & FM、Rounding、徵稅等）
- 分判變更扣款：範本下拉 + 快速新增按鈕
- 中期糧款表單：**標準調整項**金額輸入（對齊駿昇 Excel 固定列）
- 計算書輸出：保固金自動 + 標準行有金額才顯示累計

`APP_VERSION`: `2026-08-03-pay-interim-vo-unified`

### 變更
- 中期糧款表單：VO 與扣款合併為**單一多選清單**（`[VO]` / `[扣款]` 標籤），下方仍分開顯示 B 行及扣款合計

`APP_VERSION`: `2026-08-03-pay-interim-vo-mgmt`

### 新增
- **分判變更以及扣款登記**頁：管理 VO（後加/更改）與扣款，支援參考編號、描述、金額
- 中期糧款計算書可**多選 VO**（B 行）及**多選扣款**（獨立減:列）
- 輸出格式對齊駿昇第十期：保固金按合約總價 5% 上限、上期累計自動承接
- `vo_ids_json` 欄位；套用後標記 `applied_payment_id`

`APP_VERSION`: `2026-08-03-pay-interim-excel-report`

### 新增
- 中期糧款計算書輸出對齊 QS Excel 範本（綽達第六期／滙力第二期／駿昇第十期）
- 新模組 `interim_cert_report.py`：A/B/C 明細、保固金、扣款列、總計、簽署區
- 預覽 / PDF / **Excel 下載**（`POST /api/payments/interim-cert/xlsx`）

`APP_VERSION`: `2026-08-03-pay-interim-step2`

### 新增（QS 優化第一期 · Step 2）
- 普通付款：隱藏 MC IP No.、Sub-IP No.
- 中期糧款計算書：金額欄唯讀自動計算；未扣款多選 + 本期總扣款；下一步 → 計算書預覽（提交／打印／下載 PDF）
- 新表 `sc_vo_records`（未扣款項來源）；`payment_records` 加 `deduction_*`、`interim_cert_json`

`APP_VERSION`: `2026-08-03-pay-normal-step1`

### 新增（QS 優化第一期 · Step 1）
- 分判付款登記：頂部「選擇付款類型」（普通付款 / 中期糧款計算書佔位）
- 普通付款：Backcharge to Sub 改為判項下拉；新增 Backcharge 金額欄（獨立儲存）
- DB：`payment_records.payment_type`、`payment_records.backcharge_amount`

`APP_VERSION`: `2026-07-17-master-year-filter`

### 改善
- Master List 預設只載入當前年份（localStorage 記住選擇）；`quotation_registry` 加索引加速篩選

`APP_VERSION`: `2026-07-15-ip-phase234`

### 新增
- 分包糧期 Phase 2：Summary row 41 工種簡稱匯入 `trade_label`；矩陣表頭三行（SC／工種／公司）
- 分包糧期 Phase 3：點擊矩陣 cell drill-down 付款登記；糧期矩陣 vs Sub-IP 明細核對
- 分包糧期 Phase 4：按期／按分判視圖切換；超付分判警示（餘額 < 0）

`APP_VERSION`: `2026-07-15-sc-matrix-phase1`

### 新增
- 分包糧期矩陣 Phase 1：表頭顯示分判商公司名（join subcontractors）；表尾加判項金額／付款登記／餘額；糧期合計 vs 付款登記核對標籤

`APP_VERSION`: `2026-07-15-ip-sc-matrix`

### 新增
- 分包糧期矩陣：`interim_payment_sc_lines` 表；Excel Summary 匯入各 SC 欄（SC-004…）及總支出（M 欄）；糧期頁「分包糧期明細」矩陣表
- 主糧期「分包總支出」改讀 Summary 總計欄（修正先前誤取第一個 SC 欄）

`APP_VERSION`: `2026-07-06-ip-reconcile`

### 新增
- 糧期核對：地盤 QS（申請／批款）↔ 行政 Master（開票／收票）並排對照；狀態標籤（一致、金額差、僅行政、僅地盤）；只讀不覆寫；Master 編輯「糧期核對」分頁 + 糧期狀況頁面

`APP_VERSION`: `2026-07-04-qs-subcon-lines`

### 修正
- Master List 來源檔名正規化為 `YYYY Quotation & Contract number.xlsx`（含 DB 舊 `(新)…as 27.8.2024` 檔名遷移）

### 新增
- Master List QS 主分判：Excel 欄 X/Y 多行（例 MS/Q1241/24/kp 四家分判商）解析至 `master_qs_subcon_lines`；編輯畫面新增「主分判 QS」分頁；Admin 分判付款「主分判 ✓」對照全部 QS 主分判

`APP_VERSION`: `2026-07-03-finance-display`

### 修正
- Master List 財務明細：業主糧期、分判付款、支票統一結構化解析（A , B, C 格式）；日期顯示 dd/m/yyyy

### 修正
- Master List 支票明細：解析為支票號碼／銀行／日期三欄（例 `#828310 , 003, 22/3/2025`）

### 修正
- Master List Phase 2 財務：新增 `sync-finance` 重匯糧期／分判付款／支票；編輯畫面無明細時提示重新同步

### 修正
- 項目負責人管理：只顯示全名；停用縮寫（EC、KM 等）與同名重複；新增時禁止縮寫

### 修正
- Master List：負責人篩選改以主檔 `person_in_charge` 全名為準（下拉與列表一致）；縮寫主檔自動正規化為全名；不再以 staff id／尾碼區分

### 修正
- Master List 負責人篩選：統計與列表同一套 `person_in_charge` 比對；支援 staff id／舊縮寫參數；選負責人時不再重刷下拉

### 修正
- Master List 負責人篩選：下拉只顯示項目負責人管理全名，依 `person_in_charge` 比對（不用報價尾碼／縮寫分組）

### 修正
- 報價編號尾碼與項目負責人脫鉤：尾碼僅編號慣例；跟進人以 Master List 姓名為準，可由不同同事接手
- 項目負責人管理：移除報價尾碼欄；篩選／統計改依 `person_in_charge` 全名

### 修正
- 「負責人名單」改為「**項目負責人管理**」：以姓名為主、報價尾碼為輔；表格與說明文案同步調整

### 修正
- Master List：項目負責人以主檔全名為主，編輯／列表不顯示英文縮寫

### 修正
- 工程項目：變更項目代碼或從 Master List 帶入不同報價時須確認，避免誤改（例 Q1241→Q001）

### 修正
- 工程項目／Master List：項目負責人改為從負責人名單以**姓名**選擇，縮寫自動帶入

### 修正
- Master List 編輯：列表快取直接開啟表單；API 改 query `?id=`（避免 path 含 `/` 或 `id/` 被誤判）
- JS 加版本參數強制刷新快取

### 修正
- Master List 編輯／配對：改以數字 id 呼叫 API，避免報價編號含 `/` 在線上路由 404

### 新增（Master List Phase 2 試行）
- 財務明細子表：主分判合約、業主糧期／發票、分判付款、支票
- 匯入時拆開 Excel 多行儲存格（2022+）；主檔 `subcon_company` 僅保留 QS 主分判欄
- 編輯 Master List 可檢視糧期／分判付款／支票分頁

### 修正
- 分判欄位全年匯入：外判公司→`分判商`、外判金額/分判金額→`分判金額`（2019–2021 依表頭自動對應）
- Master List 編輯：標籤統一為「分判商／分判金額」

### 修正（2026-06-27）
- 2018 Master List 補齊欄位：業主、報業主/大判、外判與否、外判公司、外判金額（及利潤）
- 2017 同步補齊業主／外判等欄位（欄位位置與 2018 不同）

### 修正（2026-06-27）
- Master List 匯入**「中標項目」**工作表（2019–2021 中標清單；2022+ 仍用報價 F 欄「中」）
- 固定 sheet 處理順序（報價→合約→中標項目），避免中標標記被覆蓋

### 修正（2026-06-27）
- Master List 匯入改依**表頭**辨識版型（不再用資料行猜測）：
  - **modern**（2022–2026）：F=中標、G=報價/標書
  - **transitional_site**（2019–2020）：F=屋苑/地點、G=工作範疇
  - **transitional_2021**（2021）：F=報價/標書、G=屋苑/地點
  - **legacy_english**（2017–2018）
- 2019–2020 可正確讀取業主、金額；合約 sheet E 欄屋苑不再誤併入報價編號
- `sync-all` 預設路徑改為專案內 `Ref/`

### 新增
- **負責人名單**（`staff_members` 表）：縮寫、姓名、部門、電郵、權限角色（預留）
- 側欄「負責人名單」頁：新增／編輯／停用；Master List 與工程項目負責人下拉改讀名單
- `master_ref` 全名對照改為優先讀資料庫名單

### 新增（2026-06-27）
- Master List 每筆可編輯（`PUT /api/master/quotations/...`）
- 工程項目：`quotation_no`、負責人欄位；配對 Master List 時同步項目代碼與負責人
- 儀表板顯示項目負責人；工程項目可「從 Master List 選擇」

### 新增（Master List Phase 1）
- 公司級 `Quotation & Contract number.xlsx` 匯入（`master_list_importer.py`）
- 資料表 `quotation_registry`、`master_list_imports`；前端 Master List 頁
- 唯一鍵：完整報價編號（例 `MS/Q001/26/jy`）；財務 Admin 欄位留待 Phase 2
- 支援 2017–2018 英文欄位及「合約」工作表；負責人縮寫見 `master_ref.py`

### 變更
- 現有地盤 Payment Excel 匯入保留為 `excel_importer_payment.py`（可獨立執行、對照用）
- `excel_importer.py` 改為相容入口（轉呼叫 payment 模組）

---

## [2026-06-08] — 版本基線與備份機制

`APP_VERSION`: `2026-06-08-fix-project-payment-progress`  
`Git tag`: `release/2026-06-08`

### 新增
- `VERSION`、`RELEASE.md` 發行基線說明
- `scripts/backup_release.ps1` / `backup_release.sh` 一鍵完整備份（原始碼 zip + MANIFEST + 本機 DB）
- `.gitignore` 排除 `_backup/`、`_releases/`

---

`APP_VERSION`: `2026-06-08-fix-project-payment-progress`

### 修復
- 工程項目卡片「累計已付」因 JOIN 判項與付款而重複加總
- 付款進度不再硬上限 100%；超過承建金額時顯示提示及橙色進度條

---

## [2026-06-08] — Light / Dark 主題

`APP_VERSION`: `2026-06-08-light-dark-theme`

### 新增
- 頂部欄 ☀️ / 🌙 主題切換（淺色 / 深色）
- 主題偏好存入 `localStorage`（`qs_theme`）；首次造訪跟隨系統 `prefers-color-scheme`
- 儀表板 Chart.js 隨主題更新配色

### 變更
- `style.css` 重構為 `[data-theme="light"|"dark"]` CSS 變數

---

## [2026-06-13] — QS 匯報表 PDF 中文修復

`APP_VERSION`: `2026-06-13-pdf-chinese-font-v3`

### 修復
- PDF 中文亂碼：改為嵌入 TrueType（Windows `msjh.ttc`、Linux `fonts-wqy-zenhei`）
- Docker 安裝 `fonts-wqy-zenhei`；移除失效的 Noto 下載與 MSung CID 字型

### 新增
- 一鍵 **QS 匯報表** A4 PDF（重點摘要、關注事項、A–E 結算、糧期、分判明細）
- API：`GET /api/reports/boss-pdf/<project_id>`
- 關注事項：系統規則判斷（利潤率、墊支、未付比例、判項付款進度等）

---

## [2026-06] — UI 術語與雙語項目

### 新增
- 項目名稱中英分欄（`project_name_en` / `project_name_zh`）及 DB 遷移
- 發票 / 報價 OCR：文件類型判斷、判項建議、發票重複檢查、雙按鈕儲存（報價 / 發票）

### 變更
- 介面對齊香港 SME QS 用語（分判及支出、判項編號、付款登記、糧期狀況等）

---

## 部署核對清單

1. `git push origin main`
2. 等待容器重建（約 1–3 分鐘）
3. `GET https://mossys.xyz/api/system/status` → 確認 `app_version`
4. 瀏覽器 **Ctrl+F5** 強制重新整理靜態資源
