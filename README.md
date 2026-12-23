# [台灣天氣股票](https://weather-stock.sectools.tw/)

把中央氣象署 31 個測站的天氣畫成 K 線圖。一天的氣溫是一根 K 棒，雨量是成交量，氣壓、濕度、風速也能切換。附均線、布林通道、KD、RSI、MACD、全台大盤燈圖回放和猜漲跌。

網站只畫已經量到的數字，不做天氣預報，也跟真的股票無關。

[怎麼看、資料怎麼整理](https://weather-stock.sectools.tw/guide.html)

## 檔案

- `data/daily/YYYY-MM.csv`：每站每天的開高低收、平均氣溫、雨量、日照。`id` 是氣象署站號，`index` 是平地指數。欄位開頭 `t` 氣溫、`p` 氣壓、`h` 濕度、`w` 風速，結尾 `o h l c` 是開高低收。
- `data/hourly.json`：最近 6 天逐時值，乘 10 存整數。
- `data/normals.json`：1991 到 2020 年的月平均氣溫和雨量，23 站。
- `tools/fetch.mjs`：抓氣象署檔案、更新 `data/`。
- `tools/daily.mjs`：逐時值換成開高低收的規則。
- `tools/site.mjs`、`tools/pages.mjs`：產生首頁、說明頁和 32 個標的的頁面到 `_site/`。
- `src/engine.js`：指標、排行、報紙文字、出題。瀏覽器和 Node 共用。
- `src/chart.js`、`src/led.js`：K 線圖和 LED 字。`src/app.js`：操作。

沒有相依套件，不需要 API 金鑰。

## 每天怎麼更新

GitHub Actions 在台灣時間 13:17 和 16:17 抓前一天的資料，測試通過後把 `data/` 存回這個倉庫，再發布網站。檔案不對勁（測站太少、日期倒退、數值超出範圍）就整批不寫，網站留在前一版。

盤中報價由訪客的瀏覽器直接讀氣象署的即時檔，不經過這個倉庫。

公開倉庫 60 天沒有任何動靜時，GitHub 會停掉排程。每天的資料更新會算動靜，但如果更新連續失敗兩個月，要到 Actions 頁面手動重新啟用。

超過 30 天沒更新時，近一個月的檔案補不滿中間的缺口，改用一年份的檔案（約 105 MB）：

```sh
node tools/fetch.mjs --year
```

## 測試

```sh
node --test tests/*.test.mjs tests/*.test.cjs
node tools/site.mjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory _site
PW_CHANNEL=chrome node tests/journey.cjs
```

最後一行需要先安裝 Playwright。

## 授權

程式碼以 [MIT License](LICENSE) 釋出，不包含下面兩項：

- `data/` 的氣象資料來自交通部中央氣象署，依[政府資料開放授權條款第 1 版](https://data.gov.tw/license)使用，轉用時要註明出處。`data/map.json` 的台灣輪廓取自 [Natural Earth](https://www.naturalearthdata.com/)（公有領域）。
- `src/assets/work-sans.woff2` 依 SIL Open Font License 使用，授權檔在同一個資料夾。
