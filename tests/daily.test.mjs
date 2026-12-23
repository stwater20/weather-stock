import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, buildRows, fromCsv, indexDay, ohlc, readHours, slot, toCsv, toRow } from '../tools/daily.mjs';
import { FLAT } from '../tools/stations.mjs';

const day = (fn, n = 24) => Array.from({ length: n }, (_, i) => fn(i + 1));
const obs = (stamp, x = {}) => ({ DateTime: stamp, weatherElements: { AirTemperature: '20.0', AirPressure: '1010.0', RelativeHumidity: '80', WindSpeed: '2.0', Precipitation: '0.0', SunshineDuration: '0.5', ...x } });
const source = (id, list, daily = []) => ({ cwaopendata: { sent: 's', resources: { resource: { data: { surfaceObs: { location: [{ station: { StationID: id }, stationObsTimes: { stationObsTime: list }, stationObsStatistics: { AirTemperature: { daily } } }] } } } } } });

test('半夜 12 點的讀數屬於前一天', () => {
  assert.deepEqual(slot('2026-01-01T00:00:00+08:00'), { date: '2025-12-31', hour: 24 });
  assert.deepEqual(slot('2026-01-01T01:00:00+08:00'), { date: '2026-01-01', hour: 1 });
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
});
test('開高低收取第一筆、極值、最後一筆', () => {
  assert.deepEqual(ohlc(day(h => h)), [1, 24, 1, 24]);
  assert.deepEqual(ohlc(day(h => h), 25.4, .2), [1, 25.4, .2, 24]);
  assert.deepEqual(ohlc(day(h => h), 20, 3), [1, 24, 1, 24], '官方極值比逐時窄時取寬的');
});
test('讀數不足就停牌', () => {
  assert.deepEqual(ohlc(day(h => (h <= 18 ? h : null))), [null, null, null, null], '收盤前 3 小時都缺');
  assert.deepEqual(ohlc(day(h => (h >= 3 && h <= 22 ? h : null))), [3, 22, 3, 22], '頭尾各缺 2 小時可以用');
  assert.deepEqual(ohlc(day(h => (h > 7 ? h : null))), [null, null, null, null], '開盤前 3 小時都缺');
  assert.deepEqual(ohlc(day(h => (h < 10 || h > 16 ? h : null))), [null, null, null, null], '只有 17 小時');
});
test('缺值代碼不會混進計算', () => {
  const list = day(h => obs(h === 24 ? '2026-06-02T00:00:00+08:00' : `2026-06-01T${String(h).padStart(2, '0')}:00:00+08:00`, h === 5 ? { Precipitation: 'T' } : h === 6 ? { Precipitation: '-999.5', SunshineDuration: '-9.5', WindSpeed: 'X' } : h === 7 ? { Precipitation: '12.5', RelativeHumidity: 'X' } : {}));
  const d = readHours(source('466920', list, [{ Date: '2026-06-01', Maximum: '33.1', Minimum: 'X' }])).stations.get('466920').get('2026-06-01'), r = toRow('466920', '2026-06-01', d);
  assert.equal(d.r[4], 0); assert.equal(d.r[5], null); assert.equal(d.s[5], null); assert.equal(d.w[5], null);
  assert.equal(r.rain, 12.5); assert.equal(r.sun, 11.5); assert.equal(r.th, 33.1); assert.equal(r.tl, 20);
});
test('時間欄位有兩種拼法', () => {
  const o = obs('x'); delete o.DateTime; o.DataTime = '2026-06-01T03:00:00+08:00';
  assert.equal(readHours(source('466920', [o])).stations.get('466920').get('2026-06-01').t[2], 20);
});
test('平地指數要有 15 站才算', () => {
  const make = n => new Map(FLAT.slice(0, n).map((id, i) => [id, new Map([['2026-06-01', Object.fromEntries('tphwrs'.split('').map(k => [k, Array(24).fill(i)]))]])]));
  assert.equal(indexDay(make(20), '2026-06-01').t[0], 9.5); assert.equal(indexDay(make(14), '2026-06-01').t[0], null);
});
test('CSV 來回不變', () => {
  const rows = buildRows(readHours(source('466920', day(h => obs(h === 24 ? '2026-06-02T00:00:00+08:00' : `2026-06-01T${String(h).padStart(2, '0')}:00:00+08:00`)))));
  assert.deepEqual(fromCsv(toCsv(rows)), rows);
});
