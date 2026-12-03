# 幸運色彩大轉盤（免費部署版）

這是一個手機優先的多人同步抽籤網站。使用 Vercel 免費託管前端、Supabase 免費資料庫與 Realtime。

## 目前功能
- 8 種顏色：紅、橙、黃、綠、藍、紫、咖啡、粉紅
- 每個名字（忽略大小寫與前後空白）只能登記一次
- 抽籤結果由資料庫端產生，資料庫以唯一索引防止同名重複
- 所有人可即時看到抽籤名單與顏色統計
- 手機、平板、桌面自適應
- 重新整理不會清除已抽結果

> 注意：目前「名字」是公開暱稱，不是登入身分驗證。系統能防止同一名字重複，但無法阻止某人冒用別人的名字或換不同名字再抽。若需要身份保證，需再加登入或管理員核驗。

## A. 建立 Supabase（免費方案）
1. 到 https://supabase.com/ 建立帳號並建立一個 Free 專案。
2. 專案建立後，左側進入 **SQL Editor**，新增查詢。
3. 把本專案 `supabase.sql` 全部貼上並按 Run。
4. 到 **Project Settings → API**（或 Connect 頁面）取得 Project URL 與 anon/publishable key。
5. 在專案根目錄複製 `.env.example` 成 `.env.local`，填入：
   - `VITE_SUPABASE_URL`：Project URL
   - `VITE_SUPABASE_ANON_KEY`：anon / publishable key
6. 在 Supabase **Database → Publications** 確認 `draws` 已加入 `supabase_realtime` publication（SQL 已嘗試自動加入）。

## B. 本機測試（可略過）
需要安裝 Node.js 20 或更新版本。
```bash
npm install
npm run dev
```
依終端機顯示的網址開啟測試。

## C. 部署到 Vercel（免費）
1. 將整個資料夾上傳到自己的 GitHub repository。
2. 到 https://vercel.com/ 使用 GitHub 登入，選 **Add New → Project**，匯入該 repository。
3. Framework Preset 選 Vite（通常會自動偵測）。
4. 在 Environment Variables 新增兩個變數：
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   值與 `.env.local` 相同。
5. 按 Deploy。完成後 Vercel 會給你一個 `https://....vercel.app` 網址，分享該網址即可。

## D. 重要設定與安全提醒
- Supabase `draws` 表開啟 RLS；匿名使用者只能讀取資料，新增抽籤透過 `draw_color()` RPC 執行。
- 不要把 `service_role` key 放進前端或 Vercel 環境變數。前端只使用 anon/publishable key。
- 這是公開抽籤頁面，任何拿到網址的人都能看見名單。請不要輸入敏感個資。
- 目前沒有「重置抽籤」按鈕，避免有人任意清空結果。若要重新開始，請由專案管理者在 Supabase Table Editor 清空 `draws` 資料表。
- 免費方案有使用量、暫停與公平使用限制，並非無限服務；適合一般小型活動使用。
