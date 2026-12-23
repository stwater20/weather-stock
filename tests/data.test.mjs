// 檢查已經存進 data/ 的真實資料
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { COLS, addDays, fromCsv } from '../tools/daily.mjs';
import { INDEX, STATIONS } from '../tools/stations.mjs';

const dir = path.join(import.meta.dirname, '..', 'data'), json = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const names = fs.readdirSync(path.join(dir, 'daily')).sort(), rows = names.flatMap(f => { const text = fs.readFileSync(path.join(dir, 'daily', f), 'utf8'); assert.equal(text.split('\n')[0], COLS.join(',')); const r = fromCsv(text); assert.ok(r.every(x => x.date.startsWith(f.slice(0, 7))), f); return r; });
const LIMIT = { t: [-25, 45], p: [580, 1060], h: [0, 100], w: [0, 100] };

test('日期連續，每天每站剛好一筆', () => {
  const dates = [...new Set(rows.map(r => r.date))]; dates.forEach((d, i) => i && assert.equal(d, addDays(dates[i - 1], 1)));
  const seen = new Set(); for (const r of rows) { const k = r.id + r.date; assert.ok(!seen.has(k), k); seen.add(k); }
  assert.ok(rows.length >= dates.length * 29, '缺太多列'); assert.equal(json('meta.json').last, dates.at(-1));
  const ids = new Set([INDEX, ...STATIONS].map(s => s.id)); assert.ok(rows.every(r => ids.has(r.id)));
});
test('最高不低於開收，最低不高於開收，數值合理', () => {
  for (const r of rows) {
    for (const k of 'tphw') { const [o, h, l, c] = [...'ohlc'].map(x => r[k + x]); if (o === null) { assert.ok(h === null && l === null && c === null, r.id + r.date); continue; } assert.ok(h >= Math.max(o, c) && l <= Math.min(o, c) && l >= LIMIT[k][0] && h <= LIMIT[k][1], `${r.id} ${r.date} ${k}`); }
    assert.ok(r.rain === null || (r.rain >= 0 && r.rain < 2000), `${r.id} ${r.date} 雨量 ${r.rain}`); assert.ok(r.sun === null || (r.sun >= 0 && r.sun <= 15), `${r.id} ${r.date} 日照 ${r.sun}`);
    assert.ok(r.tm === null || r.to === null || (r.tm >= r.tl && r.tm <= r.th), `${r.id} ${r.date} 平均`);
  }
});
test('逐時檔和收盤價一致', () => {
  const h = json('hourly.json'); assert.equal(addDays(h.from, 5), json('meta.json').last); let n = 0;
  for (const s of STATIONS) for (let d = 0; d < 6; d++) { const v = h.stations[s.id].t[d * 24 + 23], r = rows.find(x => x.id === s.id && x.date === addDays(h.from, d)); if (v !== null && r?.tc !== null && r) { assert.equal(v, Math.round(r.tc * 10), s.id); n++; } }
  assert.ok(n > 150); for (const s of [INDEX, ...STATIONS]) for (const k of 'tphwr') assert.equal(h.stations[s.id][k].length, 144);
});
test('地圖和歷年平均完整', () => {
  const m = json('map.json'), normal = json('normals.json'), island = new Set(m.dots.map(d => d[2])); assert.ok(m.dots.length > 1000);
  for (const s of STATIONS) assert.equal(island.has(s.id), s.region !== '離島', s.name);
  for (const [id, v] of Object.entries(normal)) { assert.ok(STATIONS.some(s => s.id === id)); assert.equal(v.t.length, 12); assert.equal(v.r.length, 12); assert.ok(v.r.every(x => x >= 0)); }
});
