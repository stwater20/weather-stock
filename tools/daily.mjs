// 把氣象署逐時觀測整理成每日開高低收。純函式，測試在 tests/daily.test.mjs。
import { FLAT, STATIONS } from './stations.mjs';

export const ELS = { t: 'AirTemperature', p: 'AirPressure', h: 'RelativeHumidity', w: 'WindSpeed' };
export const COLS = ['id', 'date', ...Object.keys(ELS).flatMap(k => ['o', 'h', 'l', 'c'].map(x => k + x)), 'tm', 'rain', 'sun'];
// 逐時檔除了 X（故障），還會用 -999.5（雨量）和 -9.5（日照）這類數字當缺值，所以超出合理範圍的一律算缺值。
export const RANGE = { t: [-30, 45], p: [580, 1060], h: [0, 100], w: [0, 100], r: [0, 300], s: [0, 1] };
const num = (v, k) => { if (v === null || v === undefined || v === '' || !Number.isFinite(+v)) return null; const [lo, hi] = RANGE[k]; return +v < lo || +v > hi ? null : +v; };
const r1 = v => (v === null ? null : Math.round(v * 10) / 10);

export function addDays(date, n) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// 氣象署的一天是 01 時到 24 時。24 時在檔案裡寫成隔天 00:00，要歸回前一天。
export function slot(stamp) {
  const date = stamp.slice(0, 10), hour = +stamp.slice(11, 13);
  return hour === 0 ? { date: addDays(date, -1), hour: 24 } : { date, hour };
}

// 雨量的 T 是雨跡（不到 0.5 毫米），算 0；X 是故障，算缺值。
const rainValue = v => (v === 'T' ? 0 : num(v, 'r'));

export function readHours(json) {
  const root = json.cwaopendata.resources.resource;
  const out = new Map();
  for (const loc of root.data.surfaceObs.location) {
    const days = new Map();
    for (const o of loc.stationObsTimes.stationObsTime) {
      const { date, hour } = slot(o.DateTime ?? o.DataTime), e = o.weatherElements;
      if (!days.has(date)) days.set(date, { t: Array(24).fill(null), p: Array(24).fill(null), h: Array(24).fill(null), w: Array(24).fill(null), r: Array(24).fill(null), s: Array(24).fill(null) });
      const d = days.get(date);
      for (const [k, tag] of Object.entries(ELS)) d[k][hour - 1] = num(e[tag], k);
      d.r[hour - 1] = rainValue(e.Precipitation);
      d.s[hour - 1] = num(e.SunshineDuration, 's');
    }
    for (const x of loc.stationObsStatistics?.AirTemperature?.daily ?? []) {
      const d = days.get(x.Date);
      if (d) { d.max = num(x.Maximum, 't'); d.min = num(x.Minimum, 't'); }
    }
    out.set(loc.station.StationID, days);
  }
  return { sent: json.cwaopendata.sent, stations: out };
}

// 少於 18 小時，或頭尾 3 小時都沒讀數，就當停牌，不硬湊開盤和收盤。
export function ohlc(hours, max = null, min = null) {
  const v = hours.filter(x => x !== null);
  const open = hours.slice(0, 3).find(x => x !== null), close = hours.slice(-3).reverse().find(x => x !== null);
  if (v.length < 18 || open === undefined || close === undefined) return [null, null, null, null];
  // 官方極值偶爾沒涵蓋全天（玉山有幾天），所以和逐時值合起來取最寬。
  return [open, Math.max(...v, max ?? -Infinity), Math.min(...v, min ?? Infinity), close].map(r1);
}
const sum = hours => { const v = hours.filter(x => x !== null); return v.length < 18 ? null : r1(v.reduce((a, b) => a + b, 0)); };
const mean = hours => { const v = hours.filter(x => x !== null); return v.length < 18 ? null : r1(v.reduce((a, b) => a + b, 0) / v.length); };

export function toRow(id, date, d) {
  const row = { id, date };
  for (const k of Object.keys(ELS)) ohlc(d[k], k === 't' ? d.max ?? null : null, k === 't' ? d.min ?? null : null).forEach((v, i) => { row[k + 'ohlc'[i]] = v; });
  row.tm = mean(d.t); row.rain = sum(d.r); row.sun = sum(d.s);
  return row;
}

// 平地指數：先逐時平均 20 站，再照同一套規則取開高低收。少於 15 站的小時留空。
export function indexDay(stations, date) {
  const out = {};
  for (const k of ['t', 'p', 'h', 'w', 'r', 's']) {
    out[k] = Array.from({ length: 24 }, (_, i) => {
      const v = FLAT.map(id => stations.get(id)?.get(date)?.[k][i] ?? null).filter(x => x !== null);
      return v.length < 15 ? null : v.reduce((a, b) => a + b, 0) / v.length;
    });
  }
  return out;
}

export function buildRows({ stations }) {
  const rows = [], dates = new Set();
  for (const s of STATIONS) {
    const days = stations.get(s.id);
    if (!days) continue;
    for (const [date, d] of days) { rows.push(toRow(s.id, date, d)); dates.add(date); }
  }
  for (const date of dates) rows.push(toRow('index', date, indexDay(stations, date)));
  return rows;
}

export const toCsv = rows => [COLS.join(','), ...rows.map(r => COLS.map(c => r[c] ?? '').join(','))].join('\n') + '\n';
export function fromCsv(text) {
  const [head, ...lines] = text.trim().split('\n'), cols = head.split(',');
  return lines.map(l => Object.fromEntries(l.split(',').map((v, i) => [cols[i], i < 2 ? v : v === '' ? null : +v])));
}
