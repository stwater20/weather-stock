// 頁面片段：電視牆、盤後焦點、測站頁和靜態 K 線圖
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const arrow = ch => (ch === null ? '' : ch > 0 ? '▲' : ch < 0 ? '▼' : '');
export const tone = ch => (ch === null || ch === 0 ? 'flat' : ch > 0 ? 'up' : 'down');
const say = (E, ch) => (ch === null ? '沒有漲跌資料' : ch === 0 ? '平盤' : `${ch > 0 ? '漲' : '跌'} ${E.fmt(Math.abs(ch))} 度`);

export function cell({ Engine: E, Led }, s, i) {
  const c = E.x10(s.c[i]), ch = E.changeAt(s, i), price = c === null ? '−−' : E.fmt(c), move = ch === null ? '−−' : ch === 0 ? '0.0' : arrow(ch) + Math.abs(ch).toFixed(1);
  return `<a class="q ${tone(ch)}${Math.abs(ch ?? 0) >= 5 ? ' lit' : ''}" href="/s/${s.slug}/" data-id="${s.id}" data-region="${s.region}"><b>${s.name}</b>${Led.text(price, 'price')}${Led.text(move, 'move')}<span class="sr">${c === null ? '停牌' : `收 ${E.fmt(c)} 度，${say(E, ch)}`}</span></a>`;
}
export const wallCells = ctx => ctx.market.stations.map(s => cell(ctx, s, ctx.market.n - 1)).join('\n');
export function newsBlock({ Engine: E, market }) {
  const x = E.news(market, market.n - 1);
  return `<h3 id="headline">${esc(x.head)}</h3><p id="story">${x.lines.map(esc).join('')}</p>`;
}

// 伺服器端畫的 K 線圖，給測站頁和說明頁用
export function svgChart({ Engine: E, files, all, market }, id, { n = 120, w = 1080, h = 420 } = {}) {
  const s = all.find(x => x.id === id), full = E.dayBars(files[id], 't'), ma = E.sma(full, 20).slice(-n), bars = full.slice(-n), R = 46, W = w - R, top = 14, mid = h * .74, bot = h - 26, vt = h * .79;
  const ok = bars.filter(b => !b.halt), lo = Math.min(...ok.map(b => b.l)) - .6, hi = Math.max(...ok.map(b => b.h)) + .6, bw = W / n, X = i => ((i + .5) * bw), Y = v => mid - ((v - lo) / (hi - lo)) * (mid - top), f = v => v.toFixed(1), step = hi - lo > 22 ? 10 : hi - lo > 9 ? 5 : 2, out = [];
  for (let v = Math.ceil(lo / step) * step; v < hi; v += step) out.push(`<path class="grid" d="M0 ${f(Y(v))}H${W}"/><text x="${W + 7}" y="${f(Y(v) + 4)}">${E.fmt(v, 0)}</text>`);
  let px = -99; bars.forEach((b, i) => { if (b.d.endsWith('-01') || (n < 40 && E.weekday(b.d) === 1)) { const x = X(i); if (x - px < 44 || x > W - 20) return; px = x; out.push(`<path class="grid" d="M${f(x)} ${top}V${bot}"/><text x="${f(x)}" y="${h - 7}" text-anchor="middle">${b.d.endsWith('-01') ? +b.d.slice(5, 7) + ' 月' : E.md(b.d)}</text>`); } });
  const vm = Math.max(...bars.map(b => b.v ?? 0), 1), cw = Math.min(bw * .68, 16), wick = { up: '', down: '', flat: '' }, body = { up: '', down: '', flat: '' }; let rain = '';
  bars.forEach((b, i) => {
    if (b.v) { const y = bot - (b.v / vm) * (bot - vt); rain += `M${f(X(i) - cw / 2)} ${f(y)}h${f(cw)}V${f(bot)}h-${f(cw)}z`; }
    if (b.halt) return; const k = b.c > b.o ? 'up' : b.c < b.o ? 'down' : 'flat', a = Y(Math.max(b.o, b.c)), z = Math.max(Y(Math.min(b.o, b.c)), a + 1.4);
    wick[k] += `M${f(X(i))} ${f(Y(b.h))}V${f(Y(b.l))}`; body[k] += `M${f(X(i) - cw / 2)} ${f(a)}h${f(cw)}V${f(z)}h-${f(cw)}z`;
  });
  let line = '', pen = false; ma.forEach((v, i) => { if (v === null) return; line += `${pen ? 'L' : 'M'}${f(X(i))} ${f(Y(v))}`; pen = true; });
  const last = [...bars].reverse().find(b => !b.halt);
  return `<svg class="kline" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(s.name)}最近 ${n} 天的氣溫 K 線圖和雨量，最低 ${E.fmt(Math.min(...ok.map(b => b.l)))} 度，最高 ${E.fmt(Math.max(...ok.map(b => b.h)))} 度，最近一天收 ${E.fmt(last.c)} 度">${out.join('')}<path class="rain" d="${rain}"/>${['up', 'down', 'flat'].map(k => (wick[k] ? `<path class="wick ${k}" d="${wick[k]}"/><path class="body ${k}" d="${body[k]}"/>` : '')).join('')}<path class="ma" d="${line}"/></svg>`;
}

export function stationsIndex({ all, REGIONS }) {
  return REGIONS.map(r => `<div><h3>${r}類股</h3><p>${all.filter(s => s.region === r).map(s => `<a href="/s/${s.slug}/">${s.name}</a>`).join('、')}</p></div>`).join('') + `<div><h3>大盤</h3><p><a href="/s/taiwan/">平地指數</a></p></div>`;
}

export function stationPage(ctx, s) {
  const { Engine: E, files, market, normals, all, last, url } = ctx, i = market.n - 1, m = market.stations.find(x => x.id === s.id), index = s.id === 'index', bars = E.dayBars(files[s.id], 't'), old = Math.max(0, bars.length - 366), ch = E.changeAt(m, i), c = E.x10(m.c[i]), nm = normals[s.id], place = index ? s.place : `測站在${s.place}，海拔 ${E.fmt(s.alt, s.alt % 1 ? 1 : 0)} 公尺`;
  const day = k => E.addDays(market.from, k), link = k => `<a href="/?s=${s.slug}&amp;d=${day(k)}">${day(k).replaceAll('-', '/')}</a>`, x = E.extremes(m, i), moves = bars.map((_, k) => [E.changeAt(m, k), k]).filter(v => v[0] !== null && v[1] >= old).sort((a, b) => a[0] - b[0]), wet = bars.map((b, k) => [b.v ?? -1, k]).filter(v => v[1] >= old).sort((a, b) => b[0] - a[0])[0];
  const facts = [['一年最高', E.fmt(m.h[x.hi] / 10) + ' 度', x.hi], ['一年最低', E.fmt(m.l[x.lo] / 10) + ' 度', x.lo], ['單日漲最多', '+' + E.fmt(moves.at(-1)[0]) + ' 度', moves.at(-1)[1]], ['單日跌最多', E.fmt(moves[0][0]) + ' 度', moves[0][1]], [index ? '平均雨量最大' : '單日雨量最大', E.fmt(wet[0]) + ' 毫米', wet[1]]];
  const months = E.group(bars, 'm').map(b => { const [y, mo] = b.d.split('-').map(Number), full = b.days === new Date(Date.UTC(y, mo, 0)).getUTCDate(), inMonth = bars.filter(q => q.d.slice(0, 7) === b.d.slice(0, 7)); return { ...b, y, mo, full, wet: inMonth.filter(q => q.v >= .5).length }; }).slice(-13).reverse();
  const td = (v, d = 1) => `<td>${v === null || v === undefined ? '—' : E.fmt(v, d)}</td>`;
  const table = `<div class="scroll" tabindex="0" role="region" aria-label="${s.name}每月氣溫和雨量"><table><thead><tr><th scope="col">月份</th><th scope="col">平均氣溫</th>${nm ? '<th scope="col">和歷年差</th>' : ''}<th scope="col">最高</th><th scope="col">最低</th><th scope="col">雨量 (mm)</th>${nm ? '<th scope="col">歷年雨量</th>' : ''}<th scope="col">下雨天數</th></tr></thead><tbody>${months.map(b => `<tr><th scope="row">${b.y}/${String(b.mo).padStart(2, '0')}${b.full ? '' : `<small>只有 ${b.days} 天</small>`}</th>${td(b.m)}${nm ? `<td>${b.full && b.m !== null ? E.signed(E.round(b.m - nm.t[b.mo - 1])) : '—'}</td>` : ''}${td(b.h)}${td(b.l)}${td(b.v, 0)}${nm ? td(nm.r[b.mo - 1], 0) : ''}<td>${b.wet}</td></tr>`).join('')}</tbody></table></div><p class="note">${nm ? `歷年是氣象署 ${nm.years[0]} 到 ${nm.years[1]} 年的月平均，只跟資料完整的月份比。` : index ? '指數是 20 個平地測站的平均，沒有歷年平均可以比。' : '這一站的氣象署歷年月平均檔沒有收錄，所以不比較歷年。'}一天雨量 0.5 毫米以上算下雨天。</p>`;
  const name = index ? '台灣平地' : s.name, title = `${name}氣溫 K 線圖｜近一年每日高低溫和雨量｜台灣天氣股票`, desc = `${name}近一年每天的開盤、最高、最低、收盤氣溫和雨量，畫成 K 線圖。${E.md(last)} 收 ${c === null ? '停牌' : E.fmt(c) + ' 度'}，一年最高 ${E.fmt(m.h[x.hi] / 10)} 度、最低 ${E.fmt(m.l[x.lo] / 10)} 度，附每月平均和雨量表。`, page = `${url}s/${s.slug}/`;
  const ld = { '@context': 'https://schema.org', '@graph': [{ '@type': 'WebPage', '@id': page, url: page, name: title, description: desc, inLanguage: 'zh-Hant-TW', dateModified: last, isPartOf: { '@type': 'WebSite', name: '台灣天氣股票', url } }, { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: '台灣天氣股票', item: url }, { '@type': 'ListItem', position: 2, name: name + '氣溫 K 線圖', item: page }] }] };
  const peers = all.filter(p => p.region === s.region && p.id !== s.id), near = (index ? all.filter(p => p.region === '北部') : [...peers, all[0]]).map(p => { const q = market.stations.find(z => z.id === p.id), v = E.changeAt(q, i); return `<a class="peer" href="/s/${p.slug}/"><b>${p.name}</b><span>${q.c[i] === null ? '停牌' : E.fmt(q.c[i] / 10) + ' 度'}</span><i class="${tone(v)}">${arrow(v)}${v === null ? '' : Math.abs(v).toFixed(1)}</i></a>`; }).join('');
  return {
    title: esc(title), desc: esc(desc), page, name, slug: s.slug, code: index ? '平地 20 站平均' : s.id, ld: JSON.stringify(ld).replaceAll('<', '\\u003c'),
    lead: `${esc(place)}。${E.mdw(last)}收 ${c === null ? '停牌' : `<strong>${E.fmt(c)} 度</strong>`}${ch === null ? '' : ch === 0 ? '，平盤' : `，<strong class="${tone(ch)}">${say(E, ch)}</strong>`}。`,
    chart: svgChart(ctx, s.id), facts: facts.map(([k, v, d]) => `<div><dt>${k}</dt><dd>${v}</dd><dd class="when">${link(d)}</dd></div>`).join(''), table, near, nearTitle: index ? '北部類股' : s.region + '類股',
  };
}
