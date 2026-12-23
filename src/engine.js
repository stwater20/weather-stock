// 台灣天氣股票的計算核心。瀏覽器用 window.Engine，測試用 require。
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Engine = make(); })(typeof self === 'undefined' ? this : self, function () {
  'use strict';
  const ELEMENTS = {
    t: { name: '氣溫', unit: '°C', short: '度', digits: 1, up: '升溫', down: '降溫', high: '最高溫', low: '最低溫' },
    p: { name: '氣壓', unit: 'hPa', short: '百帕', digits: 1, up: '上升', down: '下降', high: '最高', low: '最低' },
    h: { name: '濕度', unit: '%', short: '%', digits: 0, up: '變濕', down: '變乾', high: '最高', low: '最低' },
    w: { name: '風速', unit: 'm/s', short: '公尺／秒', digits: 1, up: '變強', down: '變弱', high: '最強', low: '最弱' },
  };
  const round = (v, d = 1) => { const m = 10 ** d; return Math.round((v + Number.EPSILON * Math.sign(v)) * m) / m; };
  const addDays = (date, n) => { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const weekday = date => new Date(date + 'T00:00:00Z').getUTCDay();
  const monday = date => addDays(date, -((weekday(date) + 6) % 7));

  // file：{ from, n, t:{o,h,l,c}, p, h, w, tm, r, s }，數字都乘 10 存整數
  const x10 = v => (v === null || v === undefined ? null : v / 10);
  function dayBars(file, el) {
    const e = file[el], out = [];
    for (let i = 0; i < file.n; i++) {
      const o = x10(e.o[i]);
      out.push({ d: addDays(file.from, i), o, h: x10(e.h[i]), l: x10(e.l[i]), c: x10(e.c[i]), m: el === 't' ? x10(file.tm[i]) : null, v: x10(file.r[i]), s: x10(file.s[i]), days: 1, halt: o === null });
    }
    return out;
  }
  function group(bars, period) {
    if (period === 'd') return bars;
    const key = period === 'w' ? monday : d => d.slice(0, 7), out = [];
    let cur = null, id = '';
    for (const b of bars) {
      const k = key(b.d);
      if (k !== id) { id = k; cur = { d: b.d, end: b.d, o: null, h: null, l: null, c: null, m: null, v: null, s: null, days: 0, halt: true, ms: 0, mn: 0 }; out.push(cur); }
      cur.end = b.d; cur.days++;
      if (b.v !== null) cur.v = round((cur.v ?? 0) + b.v);
      if (b.s !== null) cur.s = round((cur.s ?? 0) + b.s);
      if (b.m !== null) { cur.ms += b.m; cur.mn++; cur.m = round(cur.ms / cur.mn); }
      if (b.halt) continue;
      if (cur.halt) { cur.o = b.o; cur.h = b.h; cur.l = b.l; cur.halt = false; }
      cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c;
    }
    return out;
  }

  // 指標都跳過停牌日，只看有收盤的 K 棒，算完再放回原位置。
  function over(bars, fn) {
    const idx = bars.map((b, i) => (b.halt ? -1 : i)).filter(i => i >= 0), res = fn(idx.map(i => bars[i])), wrap = a => { const out = Array(bars.length).fill(null); a.forEach((v, j) => { out[idx[j]] = v; }); return out; };
    return Array.isArray(res) ? wrap(res) : Object.fromEntries(Object.entries(res).map(([k, a]) => [k, wrap(a)]));
  }
  const smaRaw = (a, n) => { let s = 0; return a.map((v, i) => { s += v; if (i >= n) s -= a[i - n]; return i >= n - 1 ? s / n : null; }); };
  const sma = (bars, n) => over(bars, b => smaRaw(b.map(x => x.c), n));
  const boll = (bars, n = 20, k = 2) => over(bars, b => {
    const c = b.map(x => x.c), mid = smaRaw(c, n), sd = mid.map((m, i) => (m === null ? null : Math.sqrt(c.slice(i - n + 1, i + 1).reduce((s, v) => s + (v - m) ** 2, 0) / n)));
    return { mid, up: mid.map((m, i) => (m === null ? null : m + k * sd[i])), low: mid.map((m, i) => (m === null ? null : m - k * sd[i])) };
  });
  // KD(9,3,3)：台股慣用的遞迴平滑，K、D 從 50 起算
  const kd = (bars, n = 9) => over(bars, b => {
    let k = 50, d = 50; const K = [], D = [];
    b.forEach((x, i) => {
      if (i < n - 1) { K.push(null); D.push(null); return; }
      const w = b.slice(i - n + 1, i + 1), hi = Math.max(...w.map(y => y.h)), lo = Math.min(...w.map(y => y.l)), rsv = hi === lo ? 50 : ((x.c - lo) / (hi - lo)) * 100;
      k = (k * 2 + rsv) / 3; d = (d * 2 + k) / 3; K.push(k); D.push(d);
    });
    return { k: K, d: D };
  });
  // RSI(14)：Wilder 平滑
  const rsi = (bars, n = 14) => over(bars, b => {
    let g = 0, l = 0; const val = () => (g + l === 0 ? 50 : (100 * g) / (g + l));
    return b.map((x, i) => {
      if (i === 0) return null;
      const ch = x.c - b[i - 1].c, u = Math.max(ch, 0), w = Math.max(-ch, 0);
      if (i <= n) { g += u / n; l += w / n; return i === n ? val() : null; }
      g = (g * (n - 1) + u) / n; l = (l * (n - 1) + w) / n; return val();
    });
  });
  const emaRaw = (a, n) => { const out = Array(a.length).fill(null), start = a.findIndex(v => v !== null); if (start < 0 || a.length - start < n) return out; let e = 0; for (let i = start; i < a.length; i++) { const j = i - start; if (j < n) { e += a[i] / n; if (j === n - 1) out[i] = e; } else { e += (a[i] - e) * (2 / (n + 1)); out[i] = e; } } return out; };
  const macd = (bars, f = 12, s = 26, g = 9) => over(bars, b => {
    const c = b.map(x => x.c), a = emaRaw(c, f), z = emaRaw(c, s), dif = a.map((v, i) => (v === null || z[i] === null ? null : v - z[i])), sig = emaRaw(dif, g);
    return { dif, sig, osc: dif.map((v, i) => (v === null || sig[i] === null ? null : v - sig[i])) };
  });

  // K 棒型態。實體比例以整根高低差為準。
  function pattern(b) {
    if (!b || b.halt) return { name: '停牌', why: '測站當天讀數不足，沒有開盤或收盤。' };
    const body = Math.abs(b.c - b.o), range = b.h - b.l, up = Math.max(b.o, b.c), dn = Math.min(b.o, b.c), hi = b.h - up, lo = dn - b.l, side = b.c >= b.o ? '紅' : '黑';
    if (range === 0) return { name: '一字線', why: '整段時間沒有變化。' };
    if (body <= range * .08) return { name: hi > lo * 2.5 ? '倒 T 線' : lo > hi * 2.5 ? 'T 字線' : '十字線', why: '開盤和收盤差不多，中間來回一趟。' };
    if (body >= range * .7) return { name: '長' + side, why: b.c > b.o ? '幾乎一路往上。' : '幾乎一路往下。' };
    if (hi > body * 1.5 && lo < body * .5) return { name: '長上影' + side, why: '衝高以後又退回來。' };
    if (lo > body * 1.5 && hi < body * .5) return { name: '長下影' + side, why: '先掉下去，後來又回來。' };
    return { name: '帶影' + side, why: '上下都有來回。' };
  }
  const signed = (v, d = 1) => (v === null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d));
  const fmt = (v, d = 1) => (v === null || v === undefined ? '—' : v < 0 ? '−' + Math.abs(v).toFixed(d) : v.toFixed(d));

  // 歷年平均：月平均放在每月中間，按日線性內插
  function normalAt(monthly, date) {
    const [y, m, d] = date.split('-').map(Number), len = (yy, mm) => new Date(Date.UTC(yy, mm, 0)).getUTCDate(), mid = len(y, m) / 2, pos = d - .5;
    const other = pos < mid ? (m === 1 ? 12 : m - 1) : (m === 12 ? 1 : m + 1), oy = pos < mid ? (m === 1 ? y - 1 : y) : (m === 12 ? y + 1 : y), gap = mid + len(oy, other) / 2, f = Math.abs(pos - mid) / gap;
    return monthly[m - 1] * (1 - f) + monthly[other - 1] * f;
  }

  // 全市場。market.stations[i] = { id, c, h, l, r }（乘 10 的整數陣列）
  function changeAt(s, i) { return i > 0 && s.c[i] !== null && s.c[i - 1] !== null ? round((s.c[i] - s.c[i - 1]) / 10) : null; }
  function board(market, i) {
    return market.stations.filter(s => s.id !== 'index').map(s => ({ s, c: x10(s.c[i]), ch: changeAt(s, i), r: x10(s.r[i]), amp: s.h[i] === null ? null : round((s.h[i] - s.l[i]) / 10) }));
  }
  function breadth(rows) { return { up: rows.filter(r => r.ch > 0).length, down: rows.filter(r => r.ch !== null && r.ch < 0).length, flat: rows.filter(r => r.ch === 0).length, halt: rows.filter(r => r.ch === null).length }; }
  const RANKS = { gain: ['漲幅', r => r.ch, -1], loss: ['跌幅', r => r.ch, 1], amp: ['振幅', r => r.amp, -1], rain: ['成交量', r => r.r, -1] };
  function rank(market, i, kind, n = 10) {
    const [, get, dir] = RANKS[kind];
    return board(market, i).filter(r => get(r) !== null && (kind !== 'gain' || r.ch > 0) && (kind !== 'loss' || r.ch < 0) && (kind !== 'rain' || r.r > 0)).sort((a, b) => dir * (get(a) - get(b)) || a.s.id.localeCompare(b.s.id)).slice(0, n);
  }
  function events(market, kind, n = 10) {
    const all = [];
    for (const s of market.stations) if (s.id !== 'index') for (let i = Math.max(0, market.n - 366); i < market.n; i++) {
      const v = kind === 'rain' ? x10(s.r[i]) : kind === 'amp' ? (s.h[i] === null ? null : round((s.h[i] - s.l[i]) / 10)) : changeAt(s, i);
      if (v !== null) all.push({ s, i, v });
    }
    return all.sort((a, b) => (kind === 'loss' ? a.v - b.v : b.v - a.v) || a.i - b.i || a.s.id.localeCompare(b.s.id)).slice(0, n);
  }
  function extremes(s, upto, span = 366) {
    let hi = null, lo = null;
    for (let i = Math.max(0, upto - span + 1); i <= upto; i++) {
      if (s.h[i] === null) continue;
      if (hi === null || s.h[i] > s.h[hi]) hi = i;
      if (lo === null || s.l[i] < s.l[lo]) lo = i;
    }
    return { hi, lo };
  }

  // 猜漲跌：題目只從過去的日子抽，要有連續 45 根 K 棒，隔天漲跌不能是 0
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const LOOK = 45;
  function playable(s, i) { if (i < LOOK || i >= s.c.length || !changeAt(s, i)) return false; for (let j = i - LOOK; j <= i; j++) if (s.c[j] === null) return false; return true; }
  // upto 固定題庫範圍：同一天下午補進新資料時，今天的題目不會跟著換
  function rounds(market, seed, n = 10, upto = market.n) {
    const r = rng(seed), out = [], pool = market.stations.filter(s => s.id !== 'index');
    for (let g = 0; out.length < n && g < 5000; g++) {
      const s = pool[Math.floor(r() * pool.length)], i = Math.floor(r() * Math.min(upto, market.n));
      if (!playable(s, i) || out.some(x => x.id === s.id && Math.abs(x.i - i) < 20) || out.filter(x => x.id === s.id).length > 1) continue;
      out.push({ id: s.id, i, ch: changeAt(s, i) });
    }
    return out;
  }
  // 三種不看圖的猜法，在同一批資料上的命中率，拿來跟玩家比
  function baselines(market) {
    const hit = { up: 0, same: 0, flip: 0 }; let n = 0;
    for (const s of market.stations) if (s.id !== 'index') for (let i = LOOK; i < market.n; i++) {
      const p = changeAt(s, i - 1); if (!playable(s, i) || !p) continue;
      const up = changeAt(s, i) > 0; n++; hit.up += up; hit.same += up === p > 0; hit.flip += up !== p > 0;
    }
    return { n, up: hit.up / n, same: hit.same / n, flip: hit.flip / n };
  }

  const WEEK = '日一二三四五六', md = d => `${+d.slice(5, 7)}/${+d.slice(8)}`, mdw = d => `${md(d)}（${WEEK[weekday(d)]}）`;
  const HOLD = { d: '當天', w: '這週', m: '這個月' };
  // 白話說明一根 K 棒。只講已經量到的數字，不講原因，也不講接下來會怎樣。
  function describe(b, prev, el, period) {
    const E = ELEMENTS[el], f = v => fmt(v, E.digits) + (el === 'h' ? '%' : ' ' + E.short);
    const when = period === 'd' ? mdw(b.d) : period === 'w' ? `${md(b.d)} 到 ${md(b.end)} 這週` : `${b.d.slice(0, 4)} 年 ${+b.d.slice(5, 7)} 月`;
    if (b.halt) return `${when}停牌：測站讀數不足 18 小時，不畫 K 棒。`;
    const rain = b.v === null ? '雨量缺資料。' : b.v === 0 ? (period === 'd' ? '整天沒量到雨。' : '沒量到雨。') : `累積雨量 ${fmt(b.v)} 毫米。`;
    if (b.live) return `今天還沒收盤。現在 ${f(b.c)}，到目前最高 ${f(b.hi ?? b.h)}、最低 ${f(b.lo ?? b.l)}。虛線 K 棒用昨天收盤當開盤。${b.v === null ? '' : b.v === 0 ? '到目前沒量到雨。' : `到目前雨量 ${fmt(b.v)} 毫米。`}`;
    const ch = prev && !prev.halt ? round(b.c - prev.c, 1) : null, unit = { d: '前一天', w: '上週', m: '上個月' }[period];
    const vs = ch === null ? '' : ch === 0 ? `，和${unit}收盤一樣` : `，比${unit}收盤${ch > 0 ? '高' : '低'} ${fmt(Math.abs(ch), E.digits)}${el === 'h' ? ' 個百分點' : ' ' + E.short}`;
    const open = period === 'd' ? '凌晨 1 點開盤' : '開盤', close = period === 'd' ? '半夜 12 點收盤' : '收盤';
    return `${when}${open} ${f(b.o)}，${E.high} ${f(b.h)}、${E.low} ${f(b.l)}，${close} ${f(b.c)}${vs}。${rain}`;
  }
  // 盤後焦點：標題加三到四句，全部從當天數字產生
  function news(market, i) {
    const rows = board(market, i), n = breadth(rows), ix = market.stations.find(s => s.id === 'index'), ch = changeAt(ix, i), traded = rows.length - n.halt, out = [];
    const a = Math.abs(ch ?? 0), size = ch === null ? '停牌' : a >= 3 ? (ch > 0 ? '狂飆' : '重挫') : a >= 1.5 ? (ch > 0 ? '大漲' : '大跌') : a >= .3 ? (ch > 0 ? '小漲' : '小跌') : '平盤整理';
    const mood = n.up >= traded * .85 ? `${n.up} 站收紅` : n.down >= traded * .85 ? `${n.down} 站收黑` : '各地漲跌互見';
    const head = ch === null ? `平地指數停牌，${mood}` : `平地指數${size}${size === '平盤整理' ? '' : ` ${fmt(a)} 度`}，${mood}`;
    out.push(`平地指數收 ${fmt(x10(ix.c[i]))} 度。31 站裡上漲 ${n.up} 站、下跌 ${n.down} 站${n.flat ? `、平盤 ${n.flat} 站` : ''}${n.halt ? `、停牌 ${n.halt} 站` : ''}。`);
    const g = rank(market, i, 'gain', 1)[0], l = rank(market, i, 'loss', 1)[0];
    if (g) out.push(`漲最多的是${g.s.name}，漲 ${fmt(g.ch)} 度，收 ${fmt(g.c)} 度。`);
    if (l) out.push(`跌最多的是${l.s.name}，跌 ${fmt(-l.ch)} 度，收 ${fmt(l.c)} 度。`);
    const r = rank(market, i, 'rain', 1)[0]; out.push(r ? `成交量最大在${r.s.name}，一天下了 ${fmt(r.r)} 毫米。` : '31 站都沒有量到雨，整個大盤零成交。');
    if (i >= 180) {
      const span = Math.min(i + 1, 366), hi = [], lo = []; for (const s of market.stations) if (s.id !== 'index' && s.h[i] !== null) { const x = extremes(s, i); if (x.hi === i) hi.push(s.name); if (x.lo === i) lo.push(s.name); }
      const say = (a, w) => a.length && out.push(`${a.slice(0, 4).join('、')}${a.length > 4 ? ` 等 ${a.length} 站` : ''}創近 ${span >= 365 ? '一年' : span + ' 天'}新${w}。`); say(hi, '高'); say(lo, '低');
    }
    return { head, ch, n, lines: out };
  }
  // 即時檔 O-A0003-001。-99 是缺值；雨量的 -98 是連續 6 小時沒雨，-990 對照雨量站同時都是 0，兩者都算 0。
  function parseLive(json, ids) {
    const want = new Set(ids), out = {}, val = v => { const x = parseFloat(v); return Number.isFinite(x) && x > -90 ? x : null; };
    for (const s of json.cwaopendata.dataset.Station) {
      if (!want.has(s.StationId)) continue;
      const e = s.WeatherElement, x = e.DailyExtreme ?? {}, rain = parseFloat(e.Now?.Precipitation);
      out[s.StationId] = { time: s.ObsTime.DateTime, wx: /^-|^$/.test(e.Weather ?? '') ? '' : e.Weather, t: val(e.AirTemperature), h: val(e.RelativeHumidity), p: val(e.AirPressure), w: val(e.WindSpeed), hi: val(x.DailyHigh?.TemperatureInfo?.AirTemperature), lo: val(x.DailyLow?.TemperatureInfo?.AirTemperature), r: rain >= 0 ? rain : rain === -98 || rain === -990 ? 0 : null };
    }
    return out;
  }
  // 昨天同一時間的氣溫。hours 是昨天 01 到 24 時（乘 10），before 是前天 24 時
  function sameTime(hours, before, stamp) {
    const h = +stamp.slice(11, 13) + +stamp.slice(14, 16) / 60, a = Math.floor(h), get = k => (k === 0 ? before : hours[k - 1]), x = get(a), y = a === h ? x : get(a + 1);
    return x === null || y === null || x === undefined || y === undefined ? null : round((x + (y - x) * (h - a)) / 10);
  }
  return { WEEK, HOLD, md, mdw, describe, news, parseLive, sameTime, ELEMENTS, LOOK, RANKS, addDays, weekday, monday, round, x10, dayBars, group, sma, boll, kd, rsi, macd, pattern, signed, fmt, normalAt, changeAt, board, breadth, rank, events, extremes, rng, rounds, baselines, playable };
});
