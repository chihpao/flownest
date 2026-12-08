# FlowNest — 輕量專注計時器（Vue 3 + Three.js）

乾淨好用的專注計時器：中間一顆會「呼吸」的球（Three.js），外圈進度環，時間到跳完成頁。UI 走簡潔、手機優先，平板/桌機也順。

## 功能

* **時間選擇**：預設 30 / 45 / 60 分鐘，可自訂。
* **呼吸球**：柔和不干擾（Three.js）。
* **進度環**：環繞呼吸球，剩餘一目了然。
* **一鍵停止**：中途 Stop 會直接到完成頁。
* **RWD**：手機、平板、桌機自適應。

## 快速開始

### 環境需求

* Node.js 18+

### 安裝

```bash
npm install
```

### 本機開發

```bash
npm run dev
```

打開瀏覽器到：[http://localhost:3000](http://localhost:5173)

### 打包

```bash
npm run build
```

### 預覽打包

```bash
npm run preview
```

## 頁面與路由

* `/`：標題＋插圖＋進入
* `/setup`：選擇專注時間（預設 + 自訂）
* `/timer`：倒數頁（上方時間、中間呼吸球、外圈進度環）
* `/done`：完成頁（顯示完成分鐘數、返回）

## 主要檔案

* `src/pages/FocusSetupPage.vue`：選時間頁（修改預設 30/45/60 的 `choices`）。
* `src/pages/FocusTimerPage.vue`：倒數頁（時間顯示＋`.progress-ring` 樣式）。
* `src/components/ThreeBreathingSphere.vue`：呼吸球（Three.js 場景；顏色/光澤/大小可調）。
* `src/components/useCountdown.ts`：倒數邏輯（start/stop/剩餘秒/格式化）。
* `src/router/index.ts`：路由設定。

## 技術堆疊

* 前端：Vue 3、TypeScript、Vite、Vue Router
* 樣式：Tailwind CSS
* 3D/動畫：Three.js（WebGL）

<div align="center">

## 專注結束時的鼓勵語與插畫

- 鼓勵語和手動生成插畫使用 Cloudflare Workers AI。專案後端使用專案專用的機器驗證值，僅可向專用 Worker 發送固定情境，不需要第三方 API 金鑰。
- 後端僅會呼叫固定 FlowNest 專用 Worker 網域。部署時在 Vercel Production 設定敏感變數 `FLOWNEST_WORKER_SECRET`，同一個值存為 Worker 加密 Secret；使用隨機 32 bytes，絕不可存入 Git 或前端。Worker 需綁定 `AI` 並留在 Workers Free 方案。
- 完成專注先顯示內建插畫；只有點擊「產生 AI 插畫」才會消耗圖像額度。不會傳送專注名稱、帳號、時長或時間戳；自訂頭像目前不使用此 API。
- 額度用完或服務中斷時只使用明確標記的內建內容，計時與歷史紀錄不受影響。

## 頭像、聊天與雲端同步驗證

- 登入後可組合角色、風格、配色。只有點擊「產生 AI 頭像」才用 Workers AI；不會將個人照片、專注資料或 Firebase 身分權杖送給 Cloudflare。也可直接選用內建圖案。按「設為頭像」才把裁切的 192 × 192 JPEG 儲存到原有 Firestore 公開個人檔案；不覆蓋 Firebase Auth 或原有的外部頭像網址。
- FlowNest Production API 透過原有 Firebase 專案驗證身分，再以 Firestore 伺服器時間對同一個帳戶做每分鐘一次的配額，通過才呼叫帳戶限定 Worker。圖像同享 Workers Free 額度。
- 私訊維持既有兩人聊天與訊息資料路徑，Firebase 規則限制對話存取至正式成員。雲端專注紀錄保留原有格式，登入移轉採可重試的確定性紀錄 ID。沒有刪除或改寫既有雲端紀錄。
- 使用 `firebase emulators:exec --project demo-flownest --only auth,firestore 'node test/firebase-emulator-check.mjs'` 測試隔離的合成帳戶與權限。前端瀏覽器測試 `test/run-flownest-auth-browser.sh` 也只允許 demo 專案，須先以合成環境變數編譯、安裝 Playwright/Pillow 和 headless Chromium。請勿指向正式資料庫。

### Hosting FlowNest under `/flownest/`

`npm run build` emits the original app at `dist/` plus a separately
configured app at `dist/flownest/`. Keep both outputs in the same deployment.
The root URL and root API routes remain supported. Vercel serves static files
first; the mounted SPA has its own rewrite and service worker scope.

If forwarding from an umbrella host, redirect exact `/flownest` to
`/flownest/` while preserving the query. Only forward `/flownest/` and its
descendants, keep the path/query on page and asset requests, and preserve
method/body/Authorization for the three allowlisted API endpoints. The gateway
must not cache authenticated API responses. Static files such as the manifest,
worker script, icons and preset artwork must never receive the SPA shell.
If desired the umbrella gateway can forward just the three API paths to the
existing Vercel root `/api/<name>` rather than the equivalent mounted alias.

Authorize the umbrella hostname in Firebase Authentication prior to launch.
The Firebase project and Firestore data are unchanged; visitors must sign in
again on the new hostname and guest history is local to the original origin.
Other apps on the umbrella host share the browser security origin. Serve only
trusted code there or use a separate FlowNest subdomain for origin isolation.
