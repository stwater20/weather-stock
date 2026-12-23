const test = require('node:test'), assert = require('node:assert/strict'), E = require('../src/engine.js');
const bar = (c, x = {}) => ({ d: E.addDays('2026-01-01', x.i ?? 0), o: c, h: c + 1, l: c - 1, c, m: c, v: 1, s: 1, days: 1, halt: false, ...x }), bars = a => a.map((c, i) => (c === null ? bar(0, { i, o: null, h: null, l: null, c: null, m: null, halt: true }) : bar(c, { i })));
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('均線跳過停牌日', () => {
  assert.deepEqual(E.sma(bars([1, 2, 3, 4]), 3), [null, null, 2, 3]);
  assert.deepEqual(E.sma(bars([1, 2, null, 3, 4]), 3), [null, null, null, 2, 3]);
});
test('布林通道用母體標準差', () => {
  const b = E.boll(bars([2, 4, 4, 4, 5, 5, 7, 9]), 8, 2); near(b.mid[7], 5); near(b.up[7], 9); near(b.low[7], 1);
});
test('KD(9,3,3) 從 50 起算', () => {
  const k = E.kd(bars([10, 11, 12, 13, 14, 15, 16, 17, 18])); near(k.k[8], (50 * 2 + 90) / 3); near(k.d[8], (100 + k.k[8]) / 3); assert.equal(k.k[7], null);
});
test('RSI：全漲 100、全跌 0、不動 50，Wilder 平滑和手算一致', () => {
  const up = Array.from({ length: 16 }, (_, i) => i); assert.equal(E.rsi(bars(up))[15], 100); assert.equal(E.rsi(bars(up.map(x => -x)))[15], 0); assert.equal(E.rsi(bars(up.map(() => 5)))[15], 50);
  near(E.rsi(bars([1, 2, 1, 3]), 2)[3], 100 * ((.5 + 2) / 2) / ((.5 + 2) / 2 + .5 / 2));
});
test('MACD：直線上升時快慢線差固定', () => {
  const m = E.macd(bars(Array.from({ length: 60 }, (_, i) => i))); near(m.dif[40], 7, 1e-9); near(m.osc[59], 0, 1e-9); assert.equal(m.dif[24], null); assert.equal(m.sig[32], null); assert.notEqual(m.sig[33], null);
});
test('週 K 從星期一開始，月 K 按月份', () => {
  const b = Array.from({ length: 14 }, (_, i) => bar(i, { i })), w = E.group(b, 'w'); assert.deepEqual(w.map(x => [x.d, x.end, x.days]), [['2026-01-01', '2026-01-04', 4], ['2026-01-05', '2026-01-11', 7], ['2026-01-12', '2026-01-14', 3]]);
  assert.equal(w[1].o, 4); assert.equal(w[1].c, 10); assert.equal(w[1].h, 11); assert.equal(w[1].l, 3); assert.equal(w[1].v, 7); assert.equal(E.group(b, 'm').length, 1);
  assert.equal(E.group(bars([null, null]), 'w')[0].halt, true);
});
test('K 棒型態', () => {
  const p = (o, h, l, c) => E.pattern({ o, h, l, c }).name; assert.equal(p(10, 20, 10, 19.5), '長紅'); assert.equal(p(20, 20, 10, 11), '長黑'); assert.equal(p(10, 20, 9.9, 11), '長上影紅'); assert.equal(p(20, 20.2, 10, 19), '長下影黑'); assert.equal(p(15, 20, 10, 15.1), '十字線'); assert.equal(p(10, 20, 9.9, 10.1), '倒 T 線'); assert.equal(p(5, 5, 5, 5), '一字線'); assert.equal(E.pattern({ halt: true }).name, '停牌');
});
test('歷年平均落在月中，跨年也連續', () => {
  const m = [10, 12, 14, 16, 18, 20, 22, 24, 22, 20, 18, 16]; near(E.normalAt(m, '2026-04-15'), 16, .1); near(E.normalAt(m, '2025-12-31'), 13, .2); near(E.normalAt(m, '2026-01-01'), 13, .2); assert.ok(Math.abs(E.normalAt(m, '2025-12-31') - E.normalAt(m, '2026-01-01')) < .3);
});
const market = (() => { const r = E.rng(3), n = 200, stations = ['index', 'a', 'b', 'c', 'd', 'e', 'f'].map((id, k) => { let v = 200 + k * 5; const c = Array.from({ length: n }, () => (v += Math.round((r() - .5) * 40))); return { id, name: id, c, h: c.map(x => x + 30), l: c.map(x => x - 30), r: c.map((_, i) => i % 5) }; }); stations[2].c[100] = null; return { from: '2026-01-01', n, stations }; })();
test('題目固定、不重疊、不碰停牌和平盤', () => {
  const a = E.rounds(market, 20261223), b = E.rounds(market, 20261223); assert.deepEqual(a, b); assert.equal(a.length, 10); assert.notDeepEqual(a, E.rounds(market, 20261224));
  for (const q of a) { const s = market.stations.find(x => x.id === q.id); assert.ok(q.i >= E.LOOK && q.ch !== 0 && q.id !== 'index'); assert.ok(s.c.slice(q.i - E.LOOK, q.i + 1).every(v => v !== null)); }
});
test('同一天補進新資料，今天的題目不變', () => {
  const more = { ...market, n: 201, stations: market.stations.map(s => ({ ...s, c: [...s.c, 210], h: [...s.h, 220], l: [...s.l, 200], r: [...s.r, 0] })) }; assert.deepEqual(E.rounds(market, 7, 10, 199), E.rounds(more, 7, 10, 199));
});
test('基本盤的命中率互補', () => { const b = E.baselines(market); near(b.same + b.flip, 1); assert.ok(b.n > 700 && b.up > .3 && b.up < .7); });
test('排行只列真的漲跌的站', () => {
  assert.ok(E.rank(market, 50, 'gain').every(r => r.ch > 0)); assert.ok(E.rank(market, 50, 'loss').every(r => r.ch < 0)); assert.equal(E.rank(market, 50, 'rain').length, 0); const v = E.events(market, 'loss', 5).map(x => x.v); assert.deepEqual(v, [...v].sort((a, b) => a - b));
  const n = E.breadth(E.board(market, 100)); assert.equal(n.halt, 1); assert.equal(n.up + n.down + n.flat + n.halt, 6);
});
test('敘述只講當天，不講接下來', () => {
  const text = [E.describe(bar(20, { i: 5 }), bar(19, { i: 4 }), 't', 'd'), ...E.news(market, 150).lines, E.news(market, 150).head].join(''); assert.match(text, /比前一天收盤高 1\.0 度/); assert.doesNotMatch(text, /明天|未來|預計|將會|建議|買|賣/);
  assert.match(E.describe(bar(0, { halt: true }), null, 't', 'd'), /停牌/);
});
test('即時檔的缺值和無雨代碼', () => {
  const st = (id, t, rain) => ({ StationId: id, ObsTime: { DateTime: '2026-12-23T17:30:00+08:00' }, WeatherElement: { Weather: '-99', AirTemperature: t, RelativeHumidity: '80', AirPressure: '-99', WindSpeed: '1', Now: { Precipitation: rain }, DailyExtreme: { DailyHigh: { TemperatureInfo: { AirTemperature: '25.1' } }, DailyLow: { TemperatureInfo: { AirTemperature: '-99' } } } } });
  const q = E.parseLive({ cwaopendata: { dataset: { Station: [st('1', '-99', '-98'), st('2', '-3.2', '4.5'), st('3', '20', '-99'), st('9', '1', '1')] } } }, ['1', '2', '3']); assert.equal(q[1].t, null); assert.equal(q[1].r, 0); assert.equal(q[2].t, -3.2); assert.equal(q[2].r, 4.5); assert.equal(q[2].lo, null); assert.equal(q[3].r, null); assert.equal(q[1].wx, ''); assert.equal(q[9], undefined);
});
test('昨天同一時間用前後兩個整點內插', () => {
  const h = Array.from({ length: 24 }, (_, i) => (i + 1) * 10); assert.equal(E.sameTime(h, 0, '2026-12-23T17:30:00+08:00'), 17.5); assert.equal(E.sameTime(h, 0, '2026-12-23T00:30:00+08:00'), .5); assert.equal(E.sameTime(h, 0, '2026-12-23T23:00:00+08:00'), 23); h[17] = null; assert.equal(E.sameTime(h, 0, '2026-12-23T17:30:00+08:00'), null);
});
