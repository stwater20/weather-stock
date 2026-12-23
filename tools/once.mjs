// 只在建站時跑過一次：歷年平均（C-B0027-001）與台灣點陣（Natural Earth 1:10m，公有領域）。
// node tools/once.mjs <C-B0027-001.json> <Taiwan 多邊形.json>
import fs from 'node:fs';
import path from 'node:path';
import { STATIONS } from './stations.mjs';
const ROOT = path.join(import.meta.dirname, '..'), [normalFile, polygonFile] = process.argv.slice(2);
const loc = JSON.parse(fs.readFileSync(normalFile)).cwaopendata.resources.resource.data.surfaceObs.location;
const normals = {};
for (const l of loc) {
  if (!STATIONS.some(s => s.id === l.station.StationID)) continue;
  const o = l.stationObsStatistics, pick = (x, k) => x.monthly.sort((a, b) => a.Month - b.Month).map(m => +m[k]);
  normals[l.station.StationID] = { years: [o.AirTemperature.StationStartYear, o.AirTemperature.StationEndYear].map(Number), t: pick(o.AirTemperature, 'Mean'), r: pick(o.Precipitation, 'Accumulation') };
}
fs.writeFileSync(path.join(ROOT, 'data/normals.json'), JSON.stringify(normals) + '\n');
const polys = JSON.parse(fs.readFileSync(polygonFile)), main = polys.sort((a, b) => b[0].length - a[0].length)[0][0];
const inside = (x, y) => { let c = false; for (let i = 0, j = main.length - 1; i < main.length; j = i++) { const [a, b] = main[i], [p, q] = main[j]; if ((b > y) !== (q > y) && x < ((p - a) * (y - b)) / (q - b) + a) c = !c; } return c; };
const STEP = .046, K = Math.cos(23.7 * Math.PI / 180), dots = [], land = STATIONS.filter(s => s.region !== '離島');
for (let r = 0, lat = 25.32; lat > 21.88; r++, lat -= STEP) for (let c = 0, lon = 119.98; lon < 122.05; c++, lon += STEP / K) if (inside(lon, lat)) {
  let best = 0, bd = 1e9;
  land.forEach((s, i) => { const d = ((s.lon - lon) * K) ** 2 + (s.lat - lat) ** 2; if (d < bd) { bd = d; best = i; } });
  dots.push([c, r, land[best].id]);
}
const at = s => [+(((s.lon - 119.98) * K) / STEP).toFixed(1), +((25.32 - s.lat) / STEP).toFixed(1)];
fs.writeFileSync(path.join(ROOT, 'data/map.json'), JSON.stringify({ cols: Math.max(...dots.map(d => d[0])) + 1, rows: Math.max(...dots.map(d => d[1])) + 1, dots, at: Object.fromEntries(land.map(s => [s.id, at(s)])) }) + '\n');
console.log(Object.keys(normals).length, '站有歷年平均；點陣', dots.length);
