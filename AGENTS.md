# AGENTS.md — flownest

> 繼承上層 [../../AGENTS.md](../../AGENTS.md) 的繁體中文、誠實與安全原則；本檔補充本專案專屬邊界。

## 專案快照
- 名稱：FlowNest（輕量專注計時器）
- 技術棧：Vue 3、TypeScript、Three.js / Vanta、Pinia、Vue Router、Tailwind CSS、Firebase（含 Firestore Rules）、Vite PWA
- 部署與狀態：Vercel 正式站 `https://flownest-phi.vercel.app/`（`../../../PROJECTS.md` 標記為暫留維護來源）；Git 分支含 `main`、`v2`、`fix/bgm-labels-2026-12-08`

## 核心目錄與入口
- `src/`：Vue 3 前端原始碼（Three.js 呼吸球與計時介面）
- `api/`：Vercel Serverless API 端點（`vercel.json` 將 `/api/(.*)` 轉往 `/api/$1`）
- `firebase.json`、`firestore.rules`、`firestore.indexes.json`：Firebase 與 Firestore 安全規則設定
- `vercel.json`、`vite.config.ts`：Vercel 重寫與 Vite PWA 設定

## 常用指令（從 `package.json` 與 `README.md` 讀取，未於本輪實跑）
```powershell
npm install
npm run dev       # vite
npm run build     # vue-tsc --noEmit -p tsconfig.app.json && vite build
npm run preview   # vite preview
```

## 開發與安全邊界
- **暫留維護來源**：除非使用者明確要求，不進行無關的大幅重構或變更現有設計分支（`v2`、`fix/bgm-labels-2026-12-08`）。
- **Firestore 安全規則**：若需修改 `firestore.rules`，必須遵循安全規則審查與專門流程，不可隨意放寬權限。
- **嚴禁暴露環境秘密**：切勿讀取並外流 `.env.local` 中的 API 金鑰或憑證。

## 上層同步提醒
- 若重啟積極開發、重新部署或決定封存，同步更新 `../../../PROJECTS.md`。
