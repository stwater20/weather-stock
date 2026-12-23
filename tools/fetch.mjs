// 更新 data/。平常抓近 30 天的檔案；加 --year 抓近一年的大檔（約 105 MB），第一次建檔用。
import fs from 'node:fs';
import path from 'node:path';
import { STATIONS } from './stations.mjs';
import { addDays, buildRows, fromCsv, indexDay, readHours, toCsv } from './daily.mjs';

const ROOT = path.join(import.meta.dirname, '..', 'data');
const BASE = 'https://cwaopendata.s3.ap-northeast-1.amazonaws.com/Climate/';
const arg = process.argv.slice(2), file = arg.find(a => a.endsWith('.json'));
const name = arg.includes('--year') ? 'C-B0024-002.json' : 'C-B0024-001.json';

async function load() {
  if (file) return JSON.parse(fs.readFileSync(file, 'utf8'));
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(BASE + name, { signal: AbortSignal.timeout(240000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (i === 3) throw e;
      await new Promise(ok => setTimeout(ok, i * 5000));
    }
  }
}

const src = readHours(await load()), fresh = buildRows(src);
const dir = path.join(ROOT, 'daily'), months = new Map();
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.csv'))) months.set(f.slice(0, 7), fromCsv(fs.readFileSync(path.join(dir, f), 'utf8')));
const before = [...months.values()].flat().reduce((m, r) => (r.date > m ? r.date : m), '');
const last = fresh.reduce((m, r) => (r.date > m ? r.date : m), '');

// 檔案不對勁就整批不寫，網站留在上一版。
const temps = fresh.flatMap(r => [r.th, r.tl]).filter(v => v !== null);
const problems = [
  src.stations.size < 28 && `只有 ${src.stations.size} 個測站`,
  last < before && `最新日期 ${last} 比現有的 ${before} 舊`,
  temps.some(t => t > 45 || t < -25) && '氣溫超出合理範圍',
  fresh.some(r => r.rain < 0 || r.sun < 0 || r.sun > 15 || r.rain > 2000) && '雨量或日照超出合理範圍',
  fresh.filter(r => r.date === last && r.tc !== null).length < 25 && `${last} 收盤不到 25 站`,
].filter(Boolean);
if (problems.length) { console.error('不更新：' + problems.join('；')); process.exit(1); }

const order = Object.fromEntries(['index', ...STATIONS.map(s => s.id)].map((id, i) => [id, i]));
for (const r of fresh) {
  const m = r.date.slice(0, 7), rows = months.get(m) ?? months.set(m, []).get(m), i = rows.findIndex(x => x.id === r.id && x.date === r.date);
  if (i < 0) rows.push(r); else rows[i] = r;
}
let changed = 0;
for (const [m, rows] of months) {
  rows.sort((a, b) => a.date.localeCompare(b.date) || order[a.id] - order[b.id]);
  const f = path.join(dir, m + '.csv'), text = toCsv(rows);
  if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== text) { fs.writeFileSync(f, text); changed++; }
}

// 分時圖用的最近 6 天逐時值，氣溫和氣壓乘 10 存整數。
const days = Array.from({ length: 6 }, (_, i) => addDays(last, i - 5)), hourly = { from: days[0], days: 6, stations: {} };
const pack = get => Object.fromEntries(['t', 'p', 'h', 'w', 'r'].map(k => [k, days.flatMap(d => (get(d)?.[k] ?? Array(24).fill(null)).map(v => (v === null ? null : Math.round(v * 10))))]));
for (const s of STATIONS) hourly.stations[s.id] = pack(d => src.stations.get(s.id)?.get(d));
hourly.stations.index = pack(d => indexDay(src.stations, d));
fs.writeFileSync(path.join(ROOT, 'hourly.json'), JSON.stringify(hourly) + '\n');
fs.writeFileSync(path.join(ROOT, 'meta.json'), JSON.stringify({ sent: src.sent, last, source: name }) + '\n');
console.log(`${name}：${src.stations.size} 站，最新 ${last}，改了 ${changed} 個月檔`);
