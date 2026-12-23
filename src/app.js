(() => {
  'use strict';
  const E = window.Engine, Led = window.Led, $ = id => document.getElementById(id), el = (t, a = {}, ...k) => { const n = document.createElement(t); for (const [x, v] of Object.entries(a)) x === 'class' ? (n.className = v) : x.startsWith('on') ? n.addEventListener(x.slice(2), v) : v !== null && v !== undefined && n.setAttribute(x, v); n.append(...k.flat().filter(x => x !== null && x !== undefined)); return n; };
  const store = { get(k) { try { return localStorage.getItem('ws.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('ws.' + k, v); } catch {} } };
  const still = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 760px)'), ver = document.body.dataset.v, LIVE = 'https://cwaopendata.s3.ap-northeast-1.amazonaws.com/Observation/O-A0003-001.json';
  const S = { id: '466920', el: 't', p: 'd', overlay: 'ma', sub: 'none', mode: 'close' };
  let M, by = {}, file, hourly, live = null, bars = [], calc = {}, chart, marquee, hold = false, dayIndex = 0, first = 1;
  const files = new Map(), json = async (u, o) => { const r = await fetch(u, o); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
  const station = id => { if (!files.has(id)) { const p = json(`/data/${id}.json?v=${ver}`); p.catch(() => files.delete(id)); files.set(id, p); } return files.get(id); };
  const getHourly = async () => (hourly ??= await json(`/data/hourly.json?v=${ver}`));
  const tone = c => (c === null || c === undefined || c === 0 ? 'flat' : c > 0 ? 'up' : 'down'), move = (c, d = 1) => (c === null || c === undefined ? '−−' : (c > 0 ? '▲' : c < 0 ? '▼' : '') + Math.abs(c).toFixed(d)), D = () => E.ELEMENTS[S.el].digits;
  const press = (box, v) => box.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)), seg = (box, fn) => box.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { press(box, b.dataset.v); fn(b.dataset.v); } });
  const css = (n, at = document.querySelector('.frame')) => getComputedStyle(at).getPropertyValue('--' + n).trim(), day = i => E.addDays(M.from, i);
  let toastTimer; const toast = t => { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3200); };

  // ── 報價：盤中用即時檔，漲跌比昨天同一時間；收盤用最近一個完整日
  function quote(id) {
    const s = by[id], i = M.n - 1;
    if (S.mode === 'close' || !live) return { c: E.x10(s.c[i]), ch: E.changeAt(s, i) };
    if (id === 'index') { const q = M.stations.filter(x => !['大盤', '山區', '離島'].includes(x.region)).map(x => quote(x.id)), mean = k => { const v = q.map(x => x[k]).filter(x => x !== null); return v.length < 15 ? null : E.round(v.reduce((a, b) => a + b, 0) / v.length); }; return { c: mean('c'), ch: mean('ch') }; }
    const q = live.map[id]; if (!q || q.t === null) return { c: null, ch: null };
    const y = live.base && E.sameTime(hourly.stations[id].t.slice(-24), hourly.stations[id].t.at(-25), q.time);
    return { c: q.t, ch: y === null || y === false || y === undefined ? null : E.round(q.t - y) };
  }
  function paintWall() {
    for (const a of $('quotes').children) {
      const q = quote(a.dataset.id), s = by[a.dataset.id]; a.className = `q ${tone(q.ch)}${Math.abs(q.ch ?? 0) >= 5 ? ' lit' : ''}`; if (s.id === S.id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      a.querySelector('.price').outerHTML = Led.text(q.c === null ? '−−' : E.fmt(q.c), 'price'); a.querySelector('.move').outerHTML = Led.text(move(q.ch), 'move');
      a.querySelector('.sr').textContent = q.c === null ? '沒有報價' : `${S.mode === 'live' ? '現在' : '收'} ${E.fmt(q.c)} 度，${q.ch === null ? '沒有漲跌資料' : q.ch === 0 ? '平盤' : (q.ch > 0 ? '漲 ' : '跌 ') + E.fmt(Math.abs(q.ch)) + ' 度'}`;
    }
    const L = S.mode === 'live' && live; $('session').textContent = L ? `盤中 ${E.md(live.time.slice(0, 10))} ${live.time.slice(11, 16)}，${live.base ? '漲跌比昨天同一時間' : '昨天的逐時資料還沒公布，先不算漲跌'}` : `${E.mdw(M.last)}收盤，漲跌比前一天`;
    const segs = []; for (const s of M.stations) { const q = quote(s.id); if (q.c === null) continue; segs.push({ text: s.name + ' ', color: css('amber') }, { text: E.fmt(q.c), color: css('ink') }, { text: (q.ch === null ? '' : ' ' + move(q.ch)) + '　', color: css(tone(q.ch) + '2') }); }
    marquee.set(segs); paintNow();
  }
  function paintNow() {
    const q = quote(S.id), L = S.mode === 'live' && live, m = by[S.id]; $('now').className = 'now ' + tone(q.ch);
    $('now').innerHTML = Led.text(q.c === null ? '−−' : E.fmt(q.c), 'big') + `<span class="move">${Led.text(move(q.ch), 'mid')}<small>${L ? (q.ch === null ? `現在 ${live.time.slice(11, 16)}` : '比昨天同時') : '比前一天'}</small></span><span class="sr">${q.c === null ? '沒有報價' : `${L ? '現在氣溫' : '收盤氣溫'} ${E.fmt(q.c)} 度`}</span>`;
    $('stock').textContent = m.name; const wx = L && live.map[S.id]?.wx; $('stockMeta').replaceChildren(S.id === 'index' ? m.place : `${m.id}　${m.place}，海拔 ${E.fmt(m.alt, m.alt % 1 ? 1 : 0)} 公尺 `, wx ? el('span', { class: 'wx' }, `現在${wx}`) : '');
  }

  // ── K 線圖
  function hourBars() {
    const h = hourly.stations[S.id]; return h[S.el].map((v, i) => { const c = E.x10(v), d = E.addDays(hourly.from, Math.floor(i / 24)); return { d, hr: (i % 24) + 1, o: c, h: c, l: c, c, v: E.x10(h.r[i]), s: null, m: null, days: 1, halt: c === null }; });
  }
  function build() {
    const el0 = E.ELEMENTS[S.el], name = by[S.id].name; let base, tick, label;
    if (S.p === 'x') {
      bars = hourBars(); calc = {}; tick = i => (bars[i].hr === 1 ? E.mdw(bars[i].d) : null); label = i => `${E.md(bars[i].d)} ${bars[i].hr} 時`;
    } else {
      base = E.group(E.dayBars(file, S.el), S.p); bars = base.slice(); const pad = a => a.concat(Array(bars.length - a.length).fill(null));
      if (S.p === 'd' && S.el === 't' && live?.today) { const q = S.id === 'index' ? null : live.map[S.id], p = base.at(-1); if (q && q.t !== null && !p.halt) { const hi = q.hi ?? q.t, lo = q.lo ?? q.t; bars.push({ d: live.time.slice(0, 10), o: p.c, h: Math.max(hi, q.t, p.c), l: Math.min(lo, q.t, p.c), c: q.t, hi, lo, m: null, v: q.r, s: null, days: 1, halt: false, live: true }); } }
      const nm = by[S.id].normal; calc = { ma: [5, 20, 60].map(n => pad(E.sma(base, n))), boll: E.boll(base), kd: E.kd(base), rsi: E.rsi(base), macd: E.macd(base) };
      for (const k of ['boll', 'kd', 'macd']) for (const x in calc[k]) calc[k][x] = pad(calc[k][x]); calc.rsi = pad(calc.rsi);
      calc.normal = nm && S.el === 't' ? bars.map(b => { const mid = S.p === 'd' ? b.d : S.p === 'w' ? E.addDays(b.d, Math.floor((b.days - 1) / 2)) : b.d.slice(0, 7) + '-16'; return E.normalAt(nm.t, mid); }) : null;
      tick = S.p === 'm' ? i => `${bars[i].d.slice(0, 4)}/${+bars[i].d.slice(5, 7)}` : (i, count) => { const d = bars[i].d, m0 = i === 0 || bars[i - 1].d.slice(0, 7) !== d.slice(0, 7); if (m0) return +d.slice(5, 7) === 1 ? d.slice(0, 4) + ' 年' : +d.slice(5, 7) + ' 月'; return S.p === 'd' && count <= 45 && E.weekday(d) === 1 ? E.md(d) : null; };
      label = i => (S.p === 'd' ? `${bars[i].d.slice(0, 4)}/${E.mdw(bars[i].d)}` : S.p === 'w' ? `${E.md(bars[i].d)} 到 ${E.md(bars[i].end)}` : bars[i].d.slice(0, 7).replace('-', '/'));
    }
    const lines = []; let band = null, unit = { d: '日', w: '週', m: '月' }[S.p];
    if (S.p !== 'x') {
      if (S.overlay === 'ma') [5, 20, 60].forEach((n, k) => calc.ma[k].some(v => v !== null) && lines.push({ name: `${n} ${unit}均`, short: `${n}${unit}`, values: calc.ma[k], color: 'm' + (k + 1) }));
      if (S.overlay === 'boll' && calc.boll.mid.some(v => v !== null)) { band = calc.boll; lines.push({ name: '上緣', values: band.up, color: 'ref', under: true, width: 1.25 }, { name: '中線', values: band.mid, color: 'm2' }, { name: '下緣', values: band.low, color: 'ref', under: true, width: 1.25 }); }
      if (S.overlay === 'normal' && calc.normal) lines.push({ name: `${by[S.id].normal.years.join('–')} 歷年平均`, short: '歷年平均', values: calc.normal, color: 'ref', dash: [6, 4] });
    }
    const subs = { kd: () => ({ name: 'KD(9,3,3)', range: [0, 100], guides: [20, 80], digits: 0, lines: [{ name: 'K', values: calc.kd.k, color: 'm1' }, { name: 'D', values: calc.kd.d, color: 'm2' }] }), rsi: () => ({ name: 'RSI(14)', range: [0, 100], guides: [30, 70], digits: 0, lines: [{ name: 'RSI', values: calc.rsi, color: 'm3' }] }), macd: () => ({ name: 'MACD(12,26,9)', guides: [0], hist: calc.macd.osc, lines: [{ name: 'DIF', values: calc.macd.dif, color: 'm1' }, { name: '訊號', values: calc.macd.sig, color: 'm2' }] }) };
    const sun = S.sub === 'sun' && S.p !== 'x', max = Math.max(...bars.map(b => b.s ?? 0), 1), sub = S.p === 'x' || S.sub === 'none' ? null : sun ? { name: '日照（小時）', range: [0, max], guides: [0, Math.floor(max)], lines: [{ name: '時數', values: bars.map(b => b.s), color: 'sun' }] } : subs[S.sub]();
    return { bars, type: S.p === 'x' ? 'line' : 'candle', digits: el0.digits, title: `${name}${el0.name}（${el0.unit}）`, short: name + ' ' + el0.unit, lines, band, volume: { name: '雨量', unit: 'mm', color: 'rain', values: bars.map(b => b.v) }, sub, tick, label, count: S.p === 'x' ? bars.length : narrow.matches ? 45 : S.p === 'd' ? 110 : S.p === 'w' ? Math.min(60, bars.length) : Math.min(24, bars.length) };
  }
  function drawChart(keep) {
    const o = build(); chart.min = S.p === 'm' ? 4 : 12; chart.set(o, keep); $('wait').hidden = true; $('chart').classList.toggle('tall', !!o.sub); book(chart.cur); aria();
    const note = S.overlay === 'normal' && S.p !== 'x' && !calc.normal, key = note && S.id + S.el; if (note && key !== noted) toast(S.el === 't' ? `${by[S.id].name}沒有歷年平均可以疊` : '歷年平均只有氣溫有'); noted = key; if ($('rowsBox').open) table();
  }
  let noted = false;
  const aria = () => { const [a, b] = chart.range(), q = bars[b - 1]; $('chart').setAttribute('aria-label', `${by[S.id].name}${E.ELEMENTS[S.el].name}${{ x: '逐時走勢', d: '日 K 線圖', w: '週 K 線圖', m: '月 K 線圖' }[S.p]}，${bars[a].d} 到 ${q.end ?? q.d}`); };
  const lastBar = () => { for (let i = bars.length - 1; i >= 0; i--) if (!bars[i].halt) return i; return bars.length - 1; };
  function book(i) {
    const k = i ?? lastBar(), b = bars[k], p = k ? bars[k - 1] : null, d = D(), u = S.el === 'h' ? '%' : '', f = v => (v === null || v === undefined ? '—' : E.fmt(v, d) + u), box = $('book'), rows = [], add = (t, v, c = '', sub = '') => rows.push(`<div class="${c}"><dt>${t}</dt><dd>${v}${sub ? `<small>${sub}</small>` : ''}</dd></div>`);
    if (S.p === 'x') { add('時間', `${E.md(b.d)} ${b.hr} 時`, 'date'); add(E.ELEMENTS[S.el].name, f(b.c)); add('雨量', b.v === null ? '—' : E.fmt(b.v) + ' mm'); } else {
      const ch = p && !p.halt && !b.halt ? E.round(b.c - p.c, d) : null, pat = b.live ? { name: '盤中' } : E.pattern(b), t = tone(ch);
      add(b.live ? '今天' : { d: '日期', w: '這週', m: '月份' }[S.p], S.p === 'd' ? E.mdw(b.d) : S.p === 'w' ? `${E.md(b.d)}–${E.md(b.end)}` : b.d.slice(0, 7).replace('-', '/'), 'date', pat.name);
      add(b.live ? '開盤（昨收）' : '開盤', f(b.o)); add('最高', f(b.hi ?? b.h)); add('最低', f(b.lo ?? b.l)); add(b.live ? '現在' : '收盤', f(b.c), t); add(b.live ? '比昨收' : '漲跌', ch === null ? '—' : move(ch, d) + u, t); add('振幅', b.halt ? '—' : E.fmt((b.hi ?? b.h) - (b.lo ?? b.l), d) + u); add('雨量', b.v === null ? '—' : E.fmt(b.v) + ' mm'); if (!b.live) add('日照', b.s === null ? '—' : E.fmt(b.s) + ' 小時');
      if (S.el === 't' && !b.live) add('平均', f(b.m));
      const from = Math.max(0, bars.length - { d: 366, w: 53, m: 13 }[S.p]), ok = bars.slice(from).filter(x => !x.halt && !x.live); if (ok.length) { const hi = ok.reduce((a, x) => (x.h > a.h ? x : a)), lo = ok.reduce((a, x) => (x.l < a.l ? x : a)), when = x => (S.p === 'm' ? x.d.slice(0, 7).replace('-', '/') : E.md(x.d)); add('一年最高', f(hi.h), 'year', when(hi)); add('一年最低', f(lo.l), 'year', when(lo)); }
      const nm = by[S.id].normal; if (S.el === 't' && nm && S.p === 'd') { const wk = bars.filter(x => !x.live).slice(-7).filter(x => x.m !== null); if (wk.length >= 5) { const a = wk.reduce((s, x) => s + x.m, 0) / wk.length, n = wk.reduce((s, x) => s + E.normalAt(nm.t, x.d), 0) / wk.length; add('近 7 天和歷年比', E.signed(E.round(a - n)) + ' 度', 'year', `平均 ${E.fmt(a)}`); } }
    }
    box.innerHTML = rows.join(''); $('talk').textContent = S.p === 'x' ? (b.halt ? '這個小時沒有讀數。' : `${E.md(b.d)} ${b.hr} 時，${E.ELEMENTS[S.el].name} ${f(b.c)}${S.el === 'h' ? '' : ' ' + E.ELEMENTS[S.el].short}，這小時雨量 ${b.v === null ? '缺資料' : E.fmt(b.v) + ' 毫米'}。`) : E.describe(b, p, S.el, S.p);
  }
  function table() {
    const [a, b] = chart.range(), d = D(), list = bars.slice(a, b).map((q, k) => [q, a + k]).reverse().slice(0, 120), f = v => (v === null || v === undefined ? '—' : E.fmt(v, d));
    $('rows').innerHTML = `<table><thead><tr>${(S.p === 'x' ? ['時間', E.ELEMENTS[S.el].name, '雨量'] : ['日期', '開盤', '最高', '最低', '收盤', '漲跌', '雨量']).map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${list.map(([q, i]) => { const p = bars[i - 1], ch = p && !p.halt && !q.halt ? E.round(q.c - p.c, d) : null, t = S.p === 'x' ? `${E.md(q.d)} ${q.hr} 時` : S.p === 'm' ? q.d.slice(0, 7) : q.d + (q.live ? '（盤中）' : ''); return `<tr><th scope="row">${t}</th>${S.p === 'x' ? `<td>${f(q.c)}</td>` : `<td>${f(q.o)}</td><td>${f(q.hi ?? q.h)}</td><td>${f(q.lo ?? q.l)}</td><td>${f(q.c)}</td><td class="${tone(ch)}">${ch === null ? '—' : move(ch, d)}</td>`}<td>${q.v === null ? '—' : E.fmt(q.v)}</td></tr>`; }).join('')}</tbody></table>`;
  }
  async function select(id, opt = {}) {
    if (!by[id]) return; const same = id === S.id && file; S.id = id; store.set('station', id); $('quotes').dataset.tab = by[id].region === '大盤' ? $('quotes').dataset.tab : by[id].region; $('region').value = $('quotes').dataset.tab;
    paintWall(); $('wait').hidden = !!same;
    try { const [f] = await Promise.all([station(id), S.p === 'x' ? getHourly() : null]); if (S.id !== id) return; file = f; } catch { $('wait').hidden = false; $('wait').textContent = '資料沒載到，請檢查網路後再點一次。'; return; }
    hold = false; drawChart(false); if (opt.date) { const i = bars.findIndex(b => (b.end ?? b.d) >= opt.date); if (i >= 0) { hold = true; chart.show(i); } }
    if (opt.scroll) $('screen').scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth', block: 'start' }); url();
  }
  function url(date) { const q = new URLSearchParams(); if (S.id !== '466920' || date || S.p !== 'd' || S.el !== 't') q.set('s', by[S.id].slug); if (S.el !== 't') q.set('e', S.el); if (S.p !== 'd') q.set('p', S.p); if (date) q.set('d', date); history.replaceState(null, '', q.size ? '/?' + q : '/' + location.hash); }

  // ── 大盤燈圖
  const LAMP = { v: 'ch' }, ISLE = { 467990: [-9, 10], 467110: [-9, 25], 467350: [-9, 42], 467300: [-9, 56], 466950: [49, 0], 467620: [49, 66] }; let map, hot = null;
  const mix = (a, b, t) => { const h = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), x = h(a), y = h(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join()})`; };
  const lampValue = (s, i) => (LAMP.v === 'ch' ? E.changeAt(s, i) : E.x10(s.r[i])), lampColor = (v, C) => (v === null ? C.dim : LAMP.v === 'ch' ? (v === 0 ? C.zero : mix(C.zero, v > 0 ? C.up : C.down, Math.min(1, .3 + Math.abs(v) / 5 * .7))) : v === 0 ? C.zero : mix(C.zero, C.rain, Math.min(1, .3 + Math.sqrt(v / 100) * .7)));
  function drawMap() {
    if (!map || !M) return; const c = $('map'), w = c.clientWidth, h = c.clientHeight, k = Math.min(devicePixelRatio || 1, 2); if (!w) return; c.width = w * k; c.height = h * k; const g = c.getContext('2d'); g.scale(k, k);
    const X0 = -14, cols = 70, rows = map.rows + 3, p = Math.min(w / cols, h / rows), ox = (w - cols * p) / 2 - X0 * p, oy = (h - rows * p) / 2 + p, C = { up: css('up2'), down: css('down2'), rain: css('rain2'), zero: css('zero'), dim: css('dim') }; map.geo = { p, ox, oy };
    const val = Object.fromEntries(M.stations.map(s => [s.id, lampValue(s, dayIndex)])), col = Object.fromEntries(M.stations.map(s => [s.id, lampColor(val[s.id], C)])), dot = (x, y, f) => { g.fillStyle = f; g.beginPath(); g.arc(ox + (x + .5) * p, oy + (y + .5) * p, p * .4, 0, 7); g.fill(); };
    for (const [x, y, id] of map.dots) dot(x, y, col[id]);
    g.font = `500 ${Math.max(11, p * 2)}px "Work Sans","PingFang TC","Noto Sans TC",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'top';
    for (const [id, [x, y]] of Object.entries(ISLE)) { for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) dot(x + a, y + b, col[id]); g.fillStyle = css('ink2'); g.fillText(by[id].name, ox + (x + 2) * p, oy + (y + 3.6) * p); }
    // 只標變動最大的三站，其他用滑鼠或點選看
    const at = id => { const q = map.at[id]; return q ? [ox + (q[0] + .5) * p, oy + (q[1] + .5) * p] : [ox + (ISLE[id][0] + 2) * p, oy + (ISLE[id][1] + 1.5) * p]; }; map.xy = at;
    const top = M.stations.filter(s => map.at[s.id] && val[s.id]).sort((a, b) => Math.abs(val[b.id]) - Math.abs(val[a.id])), placed = []; g.textBaseline = 'middle'; g.font = `700 13px "Work Sans","PingFang TC","Noto Sans TC",sans-serif`; g.lineJoin = 'round';
    for (const s of top) { if (placed.length === 3) break; const [x, y] = at(s.id); if (placed.some(q => Math.abs(q - y) < 24)) continue; placed.push(y); const t = `${s.name} ${LAMP.v === 'ch' ? move(val[s.id]) : E.fmt(val[s.id]) + ' mm'}`, left = x - 12 - g.measureText(t).width, right = x < w * .5 && left > 4 && !Object.values(ISLE).some(([a, b]) => left < ox + (a + 8) * p && y > oy + (b - 2) * p && y < oy + (b + 8) * p); g.textAlign = right ? 'right' : 'left'; g.strokeStyle = css('screen'); g.lineWidth = 5; const tx = x + (right ? -12 : 12); g.strokeText(t, tx, y); g.fillStyle = css('ink'); g.fillText(t, tx, y); g.beginPath(); g.arc(x, y, 5, 0, 7); g.stroke(); g.fill(); }
    if (hot) { const [x, y] = at(hot); g.strokeStyle = css('ink'); g.lineWidth = 2; g.beginPath(); g.arc(x, y, 9, 0, 7); g.stroke(); }
    const n = E.breadth(E.board(M, dayIndex)); c.setAttribute('aria-label', `${day(dayIndex)} 大盤燈圖，上漲 ${n.up} 站，下跌 ${n.down} 站`);
    $('scale').innerHTML = LAMP.v === 'ch' ? `<span>跌 5 度</span><i style="background:linear-gradient(90deg,${C.down},${C.zero} 50%,${C.up})"></i><span>漲 5 度</span>` : `<span>0</span><i style="background:linear-gradient(90deg,${C.zero},${C.rain})"></i><span>100 毫米以上</span>`;
  }
  function near(e) { const r = $('map').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = null, bd = 48 ** 2; for (const s of M.stations) if (s.id !== 'index') { const [a, b] = map.xy(s.id), d = (a - x) ** 2 + (b - y) ** 2; if (d < bd) { bd = d; best = s.id; } } return best; }
  function tip(id) { const t = $('tip'); hot = id; if (!id) { t.hidden = true; drawMap(); return; } const s = by[id], c = E.x10(s.c[dayIndex]), ch = E.changeAt(s, dayIndex), [x, y] = map.xy(id); t.innerHTML = `<b>${s.name}</b><span>${c === null ? '停牌' : `收 ${E.fmt(c)} 度 ${move(ch)}`}</span><span>雨量 ${s.r[dayIndex] === null ? '缺資料' : E.fmt(s.r[dayIndex] / 10) + ' mm'}</span>`; t.hidden = false; const m = $('map'), w = m.clientWidth; t.style.left = Math.min(Math.max(x, 78), w - 78) + 'px'; t.style.top = m.offsetTop + y + (y > 110 ? -14 : 78) + 'px'; drawMap(); }
  function drawLine() {
    const c = $('line'), w = c.clientWidth, h = c.clientHeight, k = Math.min(devicePixelRatio || 1, 2); if (!w || !M) return; c.width = w * k; c.height = h * k; const g = c.getContext('2d'); g.scale(k, k); const v = by.index.c, ok = v.slice(first).filter(x => x !== null), lo = Math.min(...ok), hi = Math.max(...ok), X = i => 9 + ((i - first) / Math.max(1, M.n - 1 - first)) * (w - 18), Y = a => h - 18 - ((a - lo) / (hi - lo)) * (h - 26);
    g.font = '500 11px "Work Sans","PingFang TC",sans-serif'; g.textAlign = 'center'; g.fillStyle = css('ink2'); let px = -99; for (let i = first; i < M.n; i++) if (day(i).endsWith('-01') && X(i) - px > 38 && X(i) < w - 14 && X(i) > 14) { px = X(i); g.fillText(+day(i).slice(5, 7) + '月', px, h - 4); }
    g.strokeStyle = css('amber'); g.lineWidth = 1.75; g.lineJoin = 'round'; g.beginPath(); v.forEach((a, i) => i >= first && a !== null && g.lineTo(X(i), Y(a))); g.stroke(); const x = X(dayIndex); g.strokeStyle = css('ink'); g.lineWidth = 1; g.beginPath(); g.moveTo(x, 2); g.lineTo(x, h - 16); g.stroke(); if (v[dayIndex] !== null) { g.fillStyle = css('ink'); g.beginPath(); g.arc(x, Y(v[dayIndex]), 4.5, 0, 7); g.fill(); }
  }
  let kind = 'loss';
  function setDay(i) {
    dayIndex = Math.max(first, Math.min(M.n - 1, i)); $('prev').disabled = dayIndex === first; $('next').disabled = dayIndex === M.n - 1; const x = E.news(M, dayIndex), d = day(dayIndex); $('date').value = dayIndex; $('date').setAttribute('aria-valuetext', d); $('day').textContent = `${d.slice(0, 4)} 年 ${E.mdw(d)}盤後焦點`; $('headline').textContent = x.head; $('story').textContent = x.lines.join(''); $('audience').dataset.mood = x.ch === null ? '' : x.ch >= .3 ? 'up' : x.ch <= -.3 ? 'down' : '';
    if (kind === 'gain' || kind === 'loss') kind = (x.ch ?? 0) >= 0 ? 'gain' : 'loss'; ranks(); drawMap(); drawLine(); if (hot) tip(hot);
  }
  function ranks() {
    press($('rankKind'), kind); const list = E.rank(M, dayIndex, kind, 8), get = E.RANKS[kind][1], max = Math.max(...list.map(r => Math.abs(get(r))), .1);
    $('rank').innerHTML = list.length ? list.map(r => { const v = get(r); return `<li><button type="button" data-id="${r.s.id}"><b>${r.s.name}</b><i class="${kind === 'rain' ? 'rain' : kind === 'amp' ? 'amp' : tone(v)}" style="--v:${(Math.abs(v) / max * 100).toFixed(1)}%"></i><span>${kind === 'rain' ? E.fmt(v) + ' mm' : kind === 'amp' ? E.fmt(v) + ' 度' : move(v)}</span></button></li>`; }).join('') : `<li class="none">${kind === 'rain' ? '這天沒有測站量到雨。' : kind === 'gain' ? '這天沒有測站上漲。' : '這天沒有測站下跌。'}</li>`;
  }
  let timer = 0; const playing = () => timer !== 0;
  function play(on) { clearInterval(timer); timer = 0; $('play').textContent = on ? '暫停' : '回放一年'; if (!on) return; if (dayIndex >= M.n - 1) setDay(first); timer = setInterval(() => { if (dayIndex >= M.n - 1) { play(false); return; } setDay(dayIndex + 1); }, still.matches ? 500 : 130); }

  // ── 大事記
  let eventKind = 'loss';
  function events() {
    const list = E.events(M, eventKind, 10), max = Math.abs(list[0]?.v ?? 1); $('events').innerHTML = list.map(x => `<li><button type="button" data-id="${x.s.id}" data-d="${day(x.i)}"><span class="when">${day(x.i).replaceAll('-', '/')}</span><b>${x.s.name}</b><i class="${eventKind === 'rain' ? 'rain' : eventKind === 'amp' ? 'amp' : tone(x.v)}" style="--v:${(Math.abs(x.v) / max * 100).toFixed(1)}%"></i><span class="val">${eventKind === 'rain' ? E.fmt(x.v) + ' 毫米' : eventKind === 'amp' ? E.fmt(x.v) + ' 度' : move(x.v) + ' 度'}</span></button></li>`).join('');
  }

  // ── 猜漲跌
  const days = d => Math.round((new Date(d) - new Date(M.from)) / 864e5), today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
  function game(kindOf) {
    const seed = kindOf === 'today' ? +today().replaceAll('-', '') : crypto.getRandomValues(new Uint32Array(1))[0], list = E.rounds(M, seed, 10, kindOf === 'today' ? days(today()) - 2 : M.n), box = $('game'), marks = []; let k = 0, right = 0, chartG, full;
    const canvas = el('canvas', { tabindex: '0', role: 'img', 'aria-label': '題目的 K 線圖' }), dots = el('ol', { class: 'dots', 'aria-hidden': 'true' }), status = el('p', { class: 'status' }), answer = el('p', { class: 'answer', 'aria-live': 'polite' }), up = el('button', { type: 'button', class: 'bet up', onclick: () => bet(true) }, '▲ 猜漲'), down = el('button', { type: 'button', class: 'bet down', onclick: () => bet(false) }, '▼ 猜跌'), next = el('button', { type: 'button', class: 'big', hidden: '', onclick: () => { k++; k < list.length ? ask() : done(); } }, '下一題'), ctl = el('div', { class: 'bets' }, up, down, next);
    box.replaceChildren(el('div', { class: 'gamebar' }, status, dots), canvas, answer, ctl); chartG = new Chart(canvas);
    const opts = (b, shown) => { const ma = E.sma(b, 5), n = b.length - (shown ? 1 : 0); return { bars: b, type: 'candle', digits: 1, title: shown ? `${by[list[k].id].name}氣溫（°C）` : '某站氣溫（°C）', lines: [{ name: '5 日均', values: ma, color: 'm1' }], volume: { name: '雨量', unit: 'mm', color: 'rain', values: b.map(x => x.v) }, sub: null, tick: shown ? i => (E.weekday(b[i].d) === 1 ? E.md(b[i].d) : null) : i => ((n - i) % 10 === 0 && n - i ? `前 ${n - i} 天` : null), label: shown ? i => E.mdw(b[i].d) : i => (i === n - 1 ? '最近一天' : `前 ${n - 1 - i} 天`), count: b.length }; };
    const show = () => { status.textContent = `第 ${k + 1} 題，共 ${list.length} 題　猜對 ${right} 題`; dots.replaceChildren(...list.map((_, i) => el('li', { class: marks[i] === undefined ? (i === k ? 'here' : '') : marks[i] ? 'ok' : 'no' }))); };
    async function ask() {
      show(); answer.textContent = '明天收盤比最後一根高還是低？'; up.hidden = down.hidden = false; up.disabled = down.disabled = true; next.hidden = true; const q = list[k];
      try { full = E.dayBars(await station(q.id), 't'); } catch { answer.textContent = '題目沒載到，請檢查網路。'; next.hidden = false; next.textContent = '再試一次'; k--; return; }
      chartG.set(opts(full.slice(q.i - E.LOOK, q.i), false)); canvas.setAttribute('aria-label', `題目的 K 線圖，最近收盤依序是 ${full.slice(q.i - 6, q.i).map(b => E.fmt(b.c)).join('、')} 度`); up.disabled = down.disabled = false; if (list[k + 1]) station(list[k + 1].id).catch(() => {});
    }
    function bet(isUp) {
      const q = list[k], ok = isUp === q.ch > 0; marks[k] = ok; right += ok; show(); chartG.set(opts(full.slice(q.i - E.LOOK, q.i + 1), true)); chartG.cursor(E.LOOK); const b = full[q.i];
      answer.replaceChildren(el('strong', { class: ok ? 'ok' : 'no' }, ok ? '猜對。' : '猜錯。'), `這是${by[q.id].name} ${b.d.replaceAll('-', '/')}，收 ${E.fmt(b.c)} 度，${q.ch > 0 ? '漲' : '跌'} ${E.fmt(Math.abs(q.ch))} 度${b.v ? `，下了 ${E.fmt(b.v)} 毫米的雨` : ''}。`); up.hidden = down.hidden = true; next.hidden = false; next.textContent = k + 1 < list.length ? '下一題' : '看成績'; next.focus({ preventScroll: true });
    }
    function done() {
      const b = E.baselines(M), pc = v => Math.round(v * 100) + '%', best = Math.max(right, +(store.get('best') ?? 0)); store.set('best', best); const text = `我在台灣天氣股票猜氣溫漲跌，10 題猜對 ${right} 題。${kindOf === 'today' ? '今天的題目大家都一樣。' : ''}`, link = 'https://weather-stock.sectools.tw/#guess';
      box.replaceChildren(el('div', { class: 'result' }, el('p', { class: 'score' }), el('div', {}, el('h3', {}, right >= 8 ? '這盤看得很準' : right >= 6 ? '有賺，收工' : right >= 4 ? '跟丟銅板差不多' : '今天宜空手'), el('p', {}, `不看圖也有基本盤。同一批 ${b.n.toLocaleString()} 天的資料裡，每題都猜漲會中 ${pc(b.up)}，每題都猜跟昨天相反會中 ${pc(b.flip)}。你的最佳紀錄是 ${best} 題。`), dots, el('p', { class: 'start' }, el('button', { type: 'button', class: 'big', onclick: () => game('random') }, '再來 10 題'), el('button', { type: 'button', class: 'ghost', onclick: async () => { try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text, url: link }); else { await navigator.clipboard.writeText(text + '\n' + link); toast('成績已複製'); } } catch (e) { if (e.name !== 'AbortError') toast('沒辦法複製，請手動選取網址'); } } }, '分享成績'))))); box.querySelector('.score').innerHTML = Led.text(String(right), 'big') + `<span>／10<span class="sr">，猜對 ${right} 題</span></span>`; show(); box.querySelector('.big')?.focus?.({ preventScroll: true });
    }
    ask(); if (kindOf === 'random') box.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth', block: 'nearest' });
  }

  // ── 分享圖
  function shareImage() {
    const w = 1200, h = 675, c = el('canvas'), g = c.getContext('2d'), C = chart.colors(), F = '"Work Sans","PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif', b = bars[chart.cur ?? lastBar()], i = bars.indexOf(b), p = bars[i - 1], ch = p && !p.halt && !b.halt ? E.round(b.c - p.c, D()) : null, eu = S.el === 'h' ? '%' : ' ' + E.ELEMENTS[S.el].unit; c.width = w; c.height = h;
    g.fillStyle = C.screen; g.fillRect(0, 0, w, h); g.fillStyle = '#ffc53d'; g.fillRect(0, 0, w, 8); g.textBaseline = 'alphabetic'; g.fillStyle = C.ink; g.font = `700 54px ${F}`; g.fillText(by[S.id].name, 44, 84); const nw = g.measureText(by[S.id].name).width; g.fillStyle = C.ink2; g.font = `500 24px ${F}`; g.fillText(`${E.ELEMENTS[S.el].name}　${S.p === 'x' ? `${E.md(b.d)} ${b.hr} 時` : S.p === 'm' ? b.d.slice(0, 7).replace('-', '/') : b.d.replaceAll('-', '/')}`, 62 + nw, 82);
    g.textAlign = 'right'; g.font = `700 54px ${F}`; g.fillStyle = ch === null || ch === 0 ? C.ink : css(tone(ch) + '2'); g.fillText(b.halt ? '停牌' : `${E.fmt(b.c, D())}${eu}${ch === null || S.p === 'x' ? '' : '  ' + move(ch, D())}`, w - 44, 84); g.textAlign = 'left'; g.save(); g.translate(36, 112); chart.paint(g, w - 72, 490, { colors: C, fs: 18, axis: 84, still: true }); g.restore();
    g.fillStyle = C.ink2; g.font = `500 20px ${F}`; g.fillText('資料：交通部中央氣象署　weather-stock.sectools.tw', 44, h - 28); g.textAlign = 'right'; g.fillText('這是氣溫，不是股票', w - 44, h - 28); return c;
  }
  async function share() {
    url(hold && chart.cur !== null && S.p !== 'x' && !bars[chart.cur].live ? bars[chart.cur].end ?? bars[chart.cur].d : undefined); await document.fonts?.ready; const c = shareImage(), blob = await new Promise(r => c.toBlob(r, 'image/png')), src = URL.createObjectURL(blob), link = location.href.split('#')[0], name = `${by[S.id].name}-${E.ELEMENTS[S.el].name}K線.png`, f = new File([blob], name, { type: 'image/png' }), can = navigator.canShare?.({ files: [f] });
    const d = el('dialog', { class: 'sheet', 'aria-label': '分享這張 K 線圖' }, el('img', { src, width: 1200, height: 675, alt: `${by[S.id].name}K 線圖分享圖` }), el('div', { class: 'acts' }, el('a', { class: 'big', href: src, download: name }, '下載圖片'), el('button', { type: 'button', class: 'ghost', onclick: async () => { try { await navigator.clipboard.writeText(link); toast('連結已複製'); } catch { prompt('複製這個連結', link); } } }, '複製連結'), can ? el('button', { type: 'button', class: 'ghost', onclick: () => navigator.share({ files: [f], url: link }).catch(() => {}) }, '傳給朋友') : null, el('button', { type: 'button', class: 'ghost', onclick: () => d.close() }, '關閉'))); d.addEventListener('close', () => { URL.revokeObjectURL(src); d.remove(); }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); document.body.append(d); d.showModal();
  }

  // ── 即時檔（約 0.7 MB），首屏畫完再抓；分頁在前景時每 10 分鐘更新
  async function goLive() {
    try {
      const [raw] = await Promise.all([json(LIVE, { cache: 'no-cache' }), getHourly()]), m = E.parseLive(raw, M.stations.map(s => s.id)), times = Object.values(m).filter(q => q.t !== null).map(q => q.time).sort(); if (times.length < 20) return;
      const time = times[Math.floor(times.length / 2)], first = !live, d = time.slice(0, 10), base = E.addDays(M.last, 1) === d; if (d <= M.last) return; live = { map: m, time, base, today: base }; $('mode').hidden = false; if (first && base && !S.touched) { S.mode = 'live'; } press($('mode'), S.mode); paintWall(); if (S.p === 'd' && S.el === 't' && base && file) drawChart(true);
    } catch (e) { console.info('即時報價沒載到，先看收盤', e.message); }
  }
  const palette = v => { document.documentElement.dataset.pal = v; store.set('pal', v); press($('palette'), v); if (M) { paintWall(); chart.draw(); drawMap(); drawLine(); } };

  async function start() {
    const q = new URLSearchParams(location.search); chart = new Chart($('chart'), { cursor: i => book(i), pick: i => { hold = true; if (S.p !== 'x' && i !== null) url(bars[i].live ? undefined : bars[i].end ?? bars[i].d); }, hold: () => hold, view: () => { aria(); if ($('rowsBox').open) table(); } }); marquee = new Led.Marquee($('marquee')); palette(store.get('pal') ?? 'tw');
    try { M = await json(`/data/market.json?v=${ver}`); } catch { $('wait').textContent = '資料沒載到，請檢查網路後重新整理。'; return; }
    by = Object.fromEntries(M.stations.map(s => [s.id, s])); const want = q.get('s'), s = M.stations.find(x => x.slug === want || x.id === want) ?? by[store.get('station')] ?? by['466920']; if ('tphw'.includes(q.get('e') || '?')) S.el = q.get('e'); if ('dwmx'.includes(q.get('p') || '?')) S.p = q.get('p'); press($('element'), S.el); press($('period'), S.p);
    first = Math.max(1, M.n - 366); $('date').min = first; $('date').max = M.n - 1; dayIndex = M.n - 1; await document.fonts?.load?.('700 20px "Work Sans"').catch(() => {}); await select(s.id, { date: /^\d{4}-\d\d-\d\d$/.test(q.get('d') ?? '') ? q.get('d') : null });
    setDay(M.n - 1); events(); json(`/data/map.json?v=${ver}`).then(m => { map = m; drawMap(); }).catch(() => {});
    new ResizeObserver(() => { drawMap(); drawLine(); }).observe($('market')); const run = v => { marquee.play(v); $('pause').setAttribute('aria-label', v ? '暫停跑馬燈' : '播放跑馬燈'); $('pause').classList.toggle('off', !v); }; run(!still.matches); $('pause').addEventListener('click', () => run(!marquee.on));
    $('quotes').addEventListener('click', e => { const a = e.target.closest('a'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); select(a.dataset.id, { scroll: narrow.matches }); }); $('region').addEventListener('change', e => { $('quotes').dataset.tab = e.target.value; });
    seg($('mode'), v => { S.mode = v; S.touched = true; paintWall(); }); seg($('period'), async v => { S.p = v; hold = false; for (const x of ['overlay', 'sub', 'zoomIn', 'zoomOut']) $(x).disabled = v === 'x' && x !== 'zoomIn' && x !== 'zoomOut'; try { if (v === 'x') await getHourly(); } catch { toast('逐時資料沒載到'); return; } if (S.p === v) { drawChart(false); url(); } }); seg($('element'), v => { S.el = v; const end = chart.cur; drawChart(true); if (hold && end !== null) chart.cursor(Math.min(end, bars.length - 1)); url(); });
    $('overlay').addEventListener('change', e => { S.overlay = e.target.value; drawChart(true); }); $('sub').addEventListener('change', e => { S.sub = e.target.value; drawChart(true); }); $('zoomIn').addEventListener('click', () => chart.zoom(.7, 1)); $('zoomOut').addEventListener('click', () => chart.zoom(1.43, 1)); $('rowsBox').addEventListener('toggle', () => { if ($('rowsBox').open) table(); }); $('share').addEventListener('click', share);
    seg($('lamp'), v => { LAMP.v = v; drawMap(); kind = v === 'r' ? 'rain' : by.index && (E.changeAt(by.index, dayIndex) ?? 0) >= 0 ? 'gain' : 'loss'; ranks(); }); seg($('rankKind'), v => { kind = v; ranks(); }); $('date').addEventListener('input', e => { play(false); setDay(+e.target.value); }); $('prev').addEventListener('click', () => { play(false); setDay(dayIndex - 1); }); $('next').addEventListener('click', () => { play(false); setDay(dayIndex + 1); }); $('play').addEventListener('click', () => play(!playing()));
    $('map').addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && map) { const id = near(e); if (id !== hot) tip(id); } }); $('map').addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && map) tip(null); }); $('map').addEventListener('click', e => { if (!map) return; const id = near(e); if (!id) return tip(null); if (hot === id) select(id, { date: day(dayIndex), scroll: true }); else tip(id); });
    $('rank').addEventListener('click', e => { const b = e.target.closest('button'); if (b) select(b.dataset.id, { date: day(dayIndex), scroll: true }); }); seg($('eventKind'), v => { eventKind = v; events(); }); $('events').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (S.p !== 'd') { S.p = 'd'; press($('period'), 'd'); } if (S.el !== 't') { S.el = 't'; press($('element'), 't'); } select(b.dataset.id, { date: b.dataset.d, scroll: true }); });
    const io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { io.disconnect(); game('today'); } }, { rootMargin: '500px' }); io.observe($('game')); $('random').addEventListener('click', () => { io.disconnect(); game('random'); }); seg($('palette'), palette);
    const old = Math.round((new Date(today()) - new Date(M.last)) / 864e5); if (old > 3) toast(`資料停在 ${E.md(M.last)}，更新可能延遲了`);
    (window.requestIdleCallback ?? (f => setTimeout(f, 600)))(() => goLive()); setInterval(() => { if (!document.hidden) goLive(); }, 600000);
  }
  start();
})();
