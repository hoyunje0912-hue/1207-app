# 講客啦 HakkaGo

每天 5 分鐘，讓客語從聽得懂變成說得出口。

講客啦是為上班族設計的繁體中文客語學習 PWA。從生活、通勤、職場、家庭、購物六堂短課開始，提供四縣腔及海陸腔真人音檔、客語／華語雙字幕、詞彙、跟讀錄音和每日闖關。登入後，已完成課程、學習天數、各腔調收藏及練習紀錄保存在 PostgreSQL。訪客可完整體驗學習流程，紀錄保存在當前瀏覽器，登入後顯示帳號的獨立進度。

## 安裝與本機啟動

需要 Node.js 22.12 以上、npm 和 PostgreSQL 16 以上。安裝 Node.js 後，在專案根目錄執行下列指令。

```bash
npm ci
cp .env.example .env
```

使用既有 PostgreSQL 時，建立一個資料庫並將連線字串填入 `.env`。也可以使用下列 Docker 指令啟動本機 PostgreSQL。主機連接埠限定為 127.0.0.1，範例密碼供本機開發使用。

```bash
docker run --name hakkago-postgres \
  -e POSTGRES_USER=hakkago -e POSTGRES_PASSWORD=hakkago -e POSTGRES_DB=hakkago \
  -p 127.0.0.1:5432:5432 -v hakkago-pg:/var/lib/postgresql/data \
  -d postgres:16
```

資料庫就緒後執行 Migration 與 Seed。課程、詞彙和兩種腔調的音檔可直接使用。重複執行 Seed 會保留管理員對既有資料的修改。

```bash
npm run db:migrate
npm run db:seed
npm run dev
```

開啟 `http://localhost:5173`。Vite 將 `/api` 代理到 `.env` 的 `PORT`，預設 3000。如需在手機測試麥克風，請使用 HTTPS URL。桌面 Chrome、Edge 可用網址列的安裝功能。iOS Safari 可從分享選單選擇「加入主畫面」。正式建置會快取應用程式外殼，離線重開時會顯示離線提示。教材、帳號同步與測驗送出需要網路連線。

## 環境變數

| 變數 | 用途 |
| --- | --- |
| `DATABASE_URL` | 必填。PostgreSQL 連線字串。Render 由 Blueprint 綁定內部資料庫。 |
| `PORT` | API 或正式伺服器連接埠。預設 3000，Render 會注入。 |
| `NODE_ENV` | Render 設為 `production`，啟用 Secure Session Cookie。 |
| `TRUST_PROXY` | 本機預設 0，Render 的 Blueprint 設為 1。 |
| `APP_ORIGIN` | 選填。設定正式 HTTPS 網址可固定寫入請求的允許來源。預設驗證同主機。 |
| `SPEECH_ENABLED` | 預設停用。設為 `true` 後，前端顯示可主動選擇的語音評估。 |
| `SPEECH_PROVIDER_URL` | 啟用語音評估時必填。驗證過的客語評估轉接服務，須使用 HTTPS。 |
| `SPEECH_PROVIDER_TOKEN` | 啟用語音評估時必填。服務憑證，儲存在後端。 |
| `SPEECH_PROVIDER_MODEL` | 啟用語音評估時必填。轉接服務回傳值必須符合此模型識別碼。 |
| `SPEECH_MIN_CONFIDENCE` | 預設 0.8。允許 0.5 至 1。應依實際模型驗證結果調整。 |
| `TEST_DATABASE_URL` | 選填。指向已執行 Migration 和 Seed 的測試資料庫。 |

## Migration、建置與測試

修改 `db/schema.ts` 後，執行 `npm run db:generate -- --name 簡短英文代碼` 檢查新產生的 SQL，將 `drizzle/` 一併提交。Migration 使用資料庫鎖，避免同時部署時互相干擾。

```bash
npm run build
npm start
curl -fsS http://localhost:3000/api/health
npm test
```

`npm run build` 產生 `dist/web` 的前端與 Service Worker，以及 `dist/server` 的後端。Express 監聽 `0.0.0.0` 並先處理 `/api`，其餘頁面由 React Router 處理。正式服務請用 HTTPS，localhost 可直接測試。健康檢查會確認資料庫及必要資料表可讀，正常時回傳 HTTP 200 和 `{"status":"ok"}`。

`npm test` 執行密碼雜湊、台北日期與連續學習天數、ASR Adapter 的單元測試。要執行 PostgreSQL 整合測試，先準備專用測試資料庫，例如將下面的連線字串換成你的測試資料庫。整合測試會讀取 Seed 並建立、清除兩個測試帳號。

```bash
export TEST_DATABASE_URL='postgresql://hakkago:hakkago@127.0.0.1:5432/hakkago_test'
DATABASE_URL="$TEST_DATABASE_URL" npm run db:migrate
DATABASE_URL="$TEST_DATABASE_URL" npm run db:seed
TEST_DATABASE_URL="$TEST_DATABASE_URL" npm test
```

先執行 `npm run build`，整合測試也驗證正式 Express 供應 MP3 及 API 404 的行為。

## 教材與授權

內建六堂課、十五組詞彙、四縣和海陸兩腔共 56 個真人 MP3。發音、拼音、例句和華語字幕取自客家委員會《哈客網路學院》客語認證詞彙資料庫，並核對所選詞目的腔別、音檔回應及可解碼性。教育部《臺灣客語辭典》提供額外的詞義核對來源，部分詞條可於哈客網路學院詞條的辭典區塊交叉比對。詞彙譯義用於選擇題和搜尋，例句及 MP3 保持原內容。審核狀態 `verified` 指已核對原始來源與授權聲明，學術或課程審查可另行補充。

- [哈客網路學院詞彙查詢](https://elearning.hakka.gov.tw/hakka/dictionary)
- [哈客網路學院政府網站資料開放宣告](https://elearning.hakka.gov.tw/hakka/mooc/privacy.php#open-data)
- [CC BY 4.0 授權條款](https://creativecommons.org/licenses/by/4.0/deed.zh-hant)
- [教育部臺灣客語辭典及版權說明](https://hakkadict.moe.edu.tw/directions/)

`db/content.json` 保存每個腔調的詞條 URL、原始音檔 URL 和本機檔案對照。App 在課程、詞彙詳情與題目呈現來源、審核狀態及適用授權。Seed 原始音檔放在 `public/media/`，隨版本部署。新增音訊或影片可使用已授權、持久保存的 HTTPS 媒體 URL，或將檔案納入版本控管。待審核內容顯示「開發示範・待審核」。App 只播放已核對的教材媒體。

## 管理員與 API

先在網站註冊，再以有資料庫存取權的維運環境執行下列指令。

```bash
npm run db:admin -- your-registered-email@example.com
```

重新整理後，從「我的學習」進入「教材管理」。管理頁使用 JSON 表單，支援新增或修改課程、發音、詞彙與課程詞彙清單。現有內容可載入修改，新內容可從範本開始。課程可用 `published: false` 下架。題庫由 Seed 初始化。

| 來源 | API |
| --- | --- |
| 公開查詢 | `GET /api/health`、`/api/dialects`、`/api/scenarios`、`/api/settings` |
| 課程與詞庫 | `GET /api/lessons`、`/api/lessons/:id`、`/api/vocabulary`、`/api/vocabulary/:id` |
| 帳號 | `POST /api/auth/register`、`/api/auth/login`、`/api/auth/logout`。 `GET /api/me`。登入後可用 `PATCH /api/me` 更新暱稱與腔調。 |
| 練習 | `GET /api/practice/daily`。 `POST /api/practice/quiz-attempts`、`/api/practice/speech-evaluate`。 |
| 登入後寫入 | `GET /api/progress`、`PUT /api/progress/lessons/:id`、`POST /api/vocabulary/:id/favorite` |
| 教材管理 | `GET /api/admin/content`。 `PUT /api/admin/lessons/:id`、`/api/admin/vocabulary/:id`、`/api/admin/vocabulary/:id/dialects/:dialect`。 |

請用 `application/json` 傳送所有寫入請求。詞彙查詢可傳 `q`、`scenario`、`dialect`，腔調代碼為 `sixian`、`hailu`。後端依 Session 確認使用者和管理權限，所有更新由 Session 取得使用者 ID。連續天數、每日課程複習和每日挑戰以 Asia/Taipei 的日期計算。每日任務計入課程一次、三道不同的測驗題及一次口說紀錄。

## 語音評估 Adapter

介面位於 `server/speech.ts`，支援替換成學校取得授權的客語辨識與發音評估服務。預設可錄音、停止、重聽與刪除，也能儲存練習歷史。錄音檔保留在目前頁面。只有選擇「上傳錄音並評估」才會傳送音訊。資料庫保存時長、狀態及可用的評估結果，沒有評估結果時 `score` 為 SQL `NULL`。

目前的 HTTPS 轉接器使用 Bearer Token，送出 `{ dialectId, reference, audioBase64, mimeType, durationMs, model }`。服務應回傳 `{ transcript, confidence, score, feedback, model }`。信心度介於 0 到 1，發音評估介於 0 到 100。請先用四縣與海陸的實際樣本和專家標註對照，確認辨識與發音評估均符合課程用途，再啟用。信心度與發音分數是不同欄位。服務逾時、回應格式錯誤、模型不符或信心低於門檻時，畫面會顯示重聽或重新練習的訊息。

## GitHub

在 GitHub 建立新的空儲存庫，完成 GitHub 登入與該儲存庫的寫入授權。以下指令使用本機的 `main` 分支。若從沒有 Git 歷史的檔案包開始，先執行 `git init -b main`、`git add .` 和 `git commit -m "Build HakkaGo PWA"`。

```bash
git remote add origin https://github.com/YOUR-OWNER/hakkago.git
git push -u origin main
```

提交前檢查 `git status`。將 `.env.example` 作為設定範本，實際憑證放在後端環境變數。

## Render 部署

1. 從 Render Dashboard 新增 **Blueprint**，連接 GitHub 並選擇儲存庫的 `main` 分支。
2. 檢查 `render.yaml` 列出的費率與區域。專案選用 Singapore 的付費 Starter Node Web Service 與 Basic PostgreSQL，支援部署前 Migration 和持久資料。Blueprint 會建立並注入 `DATABASE_URL`。
3. 套用 Blueprint。Build 執行 `npm ci --include=dev && npm run build`。Pre-deploy 執行 `npm run db:migrate && npm run db:seed`。Start 執行 `npm start`。
4. 等待服務顯示 Live，打開 Render 提供的 HTTPS 網址。確認 `/api/health` 回應 HTTP 200，再測試註冊、課程及瀏覽器麥克風授權。若使用自訂網域，可將 `APP_ORIGIN` 設為實際使用的主站 HTTPS URL。
5. 課程媒體隨 Git 版本部署，帳號與學習資料存入 PostgreSQL。若使用 `ipAllowList: []`，請於 Render 服務內部環境執行管理員授權指令或資料庫維運。

[Render Blueprint 規格](https://render.com/docs/blueprint-spec) · [Render 部署指令與階段](https://render.com/docs/deploys)

## 系統設計圖

- [使用案例圖](docs/use-case.mmd)
- [口說與聽力流程圖](docs/speech-flow.mmd)
- [PostgreSQL ERD](docs/erd.mmd)

資料表定義位於 `db/schema.ts`。課程進度使用 `(user_id, lesson_id)` 複合主鍵。每日複習另以 `(user_id, lesson_id, day)` 記錄。詞彙腔調使用 `(vocab_id, dialect_id)` 唯一性約束。收藏以 `(user_id, vocab_id, dialect_id)` 複合主鍵保存，並以同一組詞彙和腔調欄位參照詞彙版本。
