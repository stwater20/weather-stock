// 訪客流程。TEST_URL 指向已經啟動的網站，即時檔用假的回應代替，結果不受當下天氣影響。
const assert = require('node:assert/strict'), { chromium } = require('playwright');
const URL0 = process.env.TEST_URL || 'http://127.0.0.1:8080/', LIVE = '**/Observation/O-A0003-001.json', steps = [];
const step = async (name, fn) => { await fn(); steps.push(name); };

(async () => {
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined }), problems = [];
  const market = await (await fetch(URL0 + 'data/market.json')).json(), D = i => new Date(Date.parse(market.from) + i * 864e5).toISOString().slice(0, 10);
  const live = (date, t = 21.3) => ({ cwaopendata: { dataset: { Station: market.stations.filter(s => s.id !== 'index').map(s => ({ StationId: s.id, ObsTime: { DateTime: date + 'T15:00:00+08:00' }, WeatherElement: { Weather: '晴', AirTemperature: String(t), RelativeHumidity: '70', AirPressure: '1010', WindSpeed: '2', Now: { Precipitation: '-98' }, DailyExtreme: { DailyHigh: { TemperatureInfo: { AirTemperature: '24.0' } }, DailyLow: { TemperatureInfo: { AirTemperature: '18.0' } } } } })) } } });
  const open = async (path = '', opt = {}, reply = null) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'zh-TW', timezoneId: 'Asia/Taipei', permissions: ['clipboard-read', 'clipboard-write'], ...opt }), p = await ctx.newPage();
    p.on('pageerror', e => problems.push(e.message)); p.on('console', m => m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text()) && problems.push(m.text()));
    await p.route(LIVE, r => (reply ? r.fulfill({ json: reply, headers: { 'access-control-allow-origin': '*' } }) : r.abort())); await p.goto(URL0 + path); await p.waitForFunction(() => document.querySelector('#book div') && document.querySelector('#rank button')); return p;
  };
  const text = (p, s) => p.locator(s).innerText(), tw = v => (v < 0 ? '−' : '') + (Math.abs(v) / 10).toFixed(1), S = slug => market.stations.find(s => s.slug === slug), last = market.n - 1;
  // 主流程依序操作同一頁，其他流程各開各的頁面，同時進行
  const main = async () => {
    const p = await open();
    await step('沒有即時檔時顯示收盤', async () => {
      assert.match(await text(p, '#session'), /收盤，漲跌比前一天/); assert.ok(await p.locator('#mode').isHidden()); assert.equal(await p.locator('#quotes a').count(), 32); assert.equal(await text(p, '#stock'), '臺北');
      assert.ok((await p.locator('#now .sr').textContent()).includes(tw(S('taipei').c[last]))); assert.ok((await text(p, '#book')).includes(tw(S('taipei').h[last])));
    });
    await step('點電視牆換測站，網址跟著變', async () => { await p.locator('#quotes a[data-id="467550"]').click(); await p.waitForFunction(() => document.getElementById('stock').textContent === '玉山'); await p.waitForURL(/s=yushan/); assert.equal(await p.locator('#quotes [aria-current]').getAttribute('data-id'), '467550'); });
    await step('週期、元素、疊圖、副圖都能切', async () => {
      for (const v of ['w', 'm', 'x', 'd']) { await p.locator(`#period [data-v=${v}]`).click(); await p.waitForFunction(w => document.getElementById('chart').getAttribute('aria-label').includes(w), { x: '逐時走勢', d: '日 K 線圖', w: '週 K 線圖', m: '月 K 線圖' }[v]); assert.equal(await p.locator(`#period [data-v=${v}]`).getAttribute('aria-pressed'), 'true'); assert.ok((await text(p, '#book')).length > 20); assert.equal(await p.locator('#overlay').isDisabled(), v === 'x'); }
      for (const v of ['p', 'h', 'w', 't']) { await p.locator(`#element [data-v=${v}]`).click(); assert.ok((await p.locator('#chart').getAttribute('aria-label')).includes({ p: '氣壓', h: '濕度', w: '風速', t: '氣溫' }[v])); }
      for (const v of ['boll', 'normal', 'none', 'ma']) await p.locator('#overlay').selectOption(v); for (const v of ['kd', 'rsi', 'macd', 'sun']) { await p.locator('#sub').selectOption(v); assert.ok(await p.locator('#chart.tall').isVisible()); } await p.locator('#sub').selectOption('none');
    });
    await step('鍵盤移動游標，看數字表', async () => {
      await p.locator('#chart').focus(); await p.keyboard.press('Home'); await p.waitForTimeout(80); assert.ok((await text(p, '#book .date')).includes('12/22')); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(80); assert.ok((await text(p, '#book .date')).includes('12/23')); assert.match(p.url(), /d=\d{4}-12-23/);
      await p.locator('#rowsBox summary').click(); await p.locator('#rows tbody tr').first().waitFor(); assert.ok(await p.locator('#rows tbody tr').count() > 20); await p.keyboard.press('Escape');
    });
    await step('大盤日期、排行、報紙一起動', async () => {
      const set = i => p.locator('#date').evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input')); }, i), i = last - 40; await set(i); const d = D(i); assert.ok((await text(p, '#day')).includes(`${+d.slice(5, 7)}/${+d.slice(8)}`)); assert.ok((await text(p, '#story')).includes(tw(S('taiwan').c[i])));
      await p.locator('#prev').click(); assert.equal(await p.locator('#date').inputValue(), String(i - 1)); await p.locator('#rankKind [data-v=amp]').click(); assert.equal(await p.locator('#rank button').count(), 8); await p.locator('#lamp [data-v=r]').click(); assert.equal(await p.locator('#rankKind [data-v=rain]').getAttribute('aria-pressed'), 'true');
      await p.locator('#play').click(); await p.waitForTimeout(700); await p.locator('#play').click(); assert.ok(+(await p.locator('#date').inputValue()) > i); assert.equal(await p.locator('#rankKind [data-v=rain]').getAttribute('aria-pressed'), 'true'); await set(last); assert.ok(await p.locator('#next').isDisabled());
    });
    await step('大事記跳到那一天', async () => { const b = p.locator('#events button').first(), id = await b.getAttribute('data-id'), d = await b.getAttribute('data-d'); await b.click(); await p.waitForFunction(x => location.search.includes('s=') && document.querySelector('#quotes [aria-current]').dataset.id === x, id); await p.waitForFunction(w => document.querySelector('#book .date').innerText.includes(w), `${+d.slice(5, 7)}/${+d.slice(8)}`); });
    await step('分享圖片和連結', async () => { await p.locator('#share').click(); await p.locator('dialog img').waitFor(); const box = await p.locator('dialog img').evaluate(async i => { await i.decode(); return [i.naturalWidth, i.naturalHeight]; }); assert.deepEqual(box, [1200, 675]); await p.getByRole('button', { name: '複製連結' }).click(); assert.match(await p.evaluate(() => navigator.clipboard.readText()), /s=.*d=\d{4}-\d\d-\d\d/); await p.getByRole('button', { name: '關閉' }).click(); await p.locator('dialog').waitFor({ state: 'detached' }); });
    await step('玩完 10 題', async () => {
      await p.locator('#guess').scrollIntoViewIfNeeded(); for (let k = 0; k < 10; k++) { await p.locator('.bet:not(:disabled)').first().waitFor(); await p.locator(k % 2 ? '.bet.up' : '.bet.down').click(); assert.match(await text(p, '#game .answer'), /猜[對錯]。這是.+度/); await p.locator('#game .big').click(); }
      assert.match(await p.locator('#game .score').textContent(), /猜對 \d+ 題/); assert.match(await text(p, '#game .result'), /每題都猜漲會中 \d+%/); await p.getByRole('button', { name: '分享成績' }).click(); assert.match(await p.evaluate(() => navigator.clipboard.readText()), /猜對 \d+ 題/);
    });
    await step('換配色會記住', async () => { await p.locator('#palette [data-v=cb]').click(); await p.reload(); await p.waitForFunction(() => document.querySelector('#book div')); assert.equal(await p.evaluate(() => document.documentElement.dataset.pal), 'cb'); });
    await p.context().close();
  };
  try {
    const jobs = [main(),
      step('分享連結打開同一天', async () => { const i = last - 20, q = await open(`?s=kaohsiung&d=${D(i)}`); assert.equal(await text(q, '#stock'), '高雄'); assert.ok((await text(q, '#book .date')).includes(`${+D(i).slice(5, 7)}/${+D(i).slice(8)}`)); await q.context().close(); }),
      step('盤中報價跟昨天同一時間比', async () => {
      const q = await open('', {}, live(D(market.n))); await q.locator('#mode').waitFor(); assert.match(await text(q, '#session'), /盤中 .*15:00，漲跌比昨天同一時間/); const h = await (await fetch(URL0 + 'data/hourly.json')).json(), y = h.stations[466920].t.slice(-24)[14], ch = Math.round(213 - y);
      assert.ok((await q.locator('#quotes a[data-id="466920"] .sr').textContent()).includes(ch === 0 ? '平盤' : (Math.abs(ch) / 10).toFixed(1))); assert.match(await text(q, '#talk'), /今天還沒收盤。現在 21\.3 度/); await q.locator('#mode [data-v=close]').click(); assert.match(await text(q, '#session'), /收盤/); await q.context().close();
    }),
      step('昨天資料還沒到時不算漲跌', async () => { const q = await open('', {}, live(D(market.n + 1))); await q.locator('#mode').waitFor(); assert.match(await text(q, '#session'), /收盤/); await q.locator('#mode [data-v=live]').click(); assert.match(await text(q, '#session'), /先不算漲跌/); assert.match(await q.locator('#quotes a[data-id="466920"] .sr').textContent(), /沒有漲跌資料/); await q.context().close(); }),
      step('手機：選類股、點圖、沒有橫向捲動', async () => {
      const q = await open('', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); assert.equal(await q.locator('#quotes a:visible').count(), 7); await q.locator('#region').selectOption('離島'); assert.equal(await q.locator('#quotes a:visible').count(), 7); await q.locator('#quotes a[data-id="467990"]').tap(); await q.waitForFunction(() => document.getElementById('stock').textContent === '馬祖'); await q.waitForURL(/s=matsu/);
      const c = await q.locator('#chart').boundingBox(); await q.locator('#chart').tap({ position: { x: c.width * .4, y: 120 } }); await q.waitForTimeout(100); assert.match(q.url(), /d=\d{4}/); assert.equal(await q.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await q.context().close();
    }),
      step('減少動態時跑馬燈不動', async () => { const q = await open('', { reducedMotion: 'reduce' }); assert.equal(await q.locator('#pause').getAttribute('aria-label'), '播放跑馬燈'); await q.context().close(); }),
      step('關掉 JavaScript 也看得到收盤和測站頁', async () => { const ctx = await browser.newContext({ javaScriptEnabled: false }), q = await ctx.newPage(); await q.goto(URL0); assert.ok((await q.locator('#quotes').textContent()).includes('玉山')); assert.ok((await q.locator('#headline').textContent()).length > 5); await q.goto(URL0 + 's/yushan/'); assert.match(await q.locator('h1').textContent(), /玉山/); assert.ok(await q.locator('tbody tr').count() >= 12); await ctx.close(); }),
      step('地圖檔裡的頁面都存在', async () => { const xml = await (await fetch(URL0 + 'sitemap.xml')).text(), list = [...xml.matchAll(/<loc>https:\/\/weather-stock\.sectools\.tw\/([^<]*)<\/loc>/g)].map(m => m[1]); assert.equal(list.length, 34); for (const u of list) { const r = await fetch(URL0 + u), t = await r.text(); assert.equal(r.status, 200, u); assert.ok(t.includes(`<link rel="canonical" href="https://weather-stock.sectools.tw/${u}">`), u); assert.ok(!/undefined|NaN|\{\{/.test(t), u); } }),
    ], done = await Promise.allSettled(jobs), failed = done.filter(x => x.status === 'rejected'); for (const x of failed) console.error(x.reason); assert.equal(failed.length, 0);
    assert.deepEqual(problems, []); console.log(`通過 ${steps.length} 個流程`);
  } catch (e) { console.error(`失敗，已完成：${steps.join('、')}`); console.error(e); console.error(problems); process.exitCode = 1; } finally { await browser.close(); }
})();
