// 產生整個網站到 _site：node tools/site.mjs [輸出資料夾]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { INDEX, REGIONS, STATIONS } from './stations.mjs';
import { addDays, fromCsv } from './daily.mjs';
import { stationPage, stationsIndex, wallCells, newsBlock, svgChart } from './pages.mjs';

const require = createRequire(import.meta.url), Engine = require('../src/engine.js'), Led = require('../src/led.js');
const ROOT = path.join(import.meta.dirname, '..'), SRC = path.join(ROOT, 'src'), DATA = path.join(ROOT, 'data'), OUT = path.resolve(process.argv[2] ?? path.join(ROOT, '_site'));
const read = f => fs.readFileSync(f, 'utf8'), write = (f, t) => { const p = path.join(OUT, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };
fs.mkdirSync(OUT, { recursive: true });

// 資料
const rows = fs.readdirSync(path.join(DATA, 'daily')).filter(f => f.endsWith('.csv')).sort().flatMap(f => fromCsv(read(path.join(DATA, 'daily', f))));
const from = rows[0].date, last = rows.at(-1).date, n = Math.round((new Date(last) - new Date(from)) / 864e5) + 1;
const normals = JSON.parse(read(path.join(DATA, 'normals.json'))), meta = JSON.parse(read(path.join(DATA, 'meta.json')));
const all = [INDEX, ...STATIONS], by = Object.fromEntries(all.map(s => [s.id, Array(n).fill(null)]));
for (const r of rows) if (by[r.id]) by[r.id][Math.round((new Date(r.date) - new Date(from)) / 864e5)] = r;
const ten = v => (v === null || v === undefined ? null : Math.round(v * 10)), col = (id, k) => by[id].map(r => ten(r?.[k]));
const files = {}, market = { from, last, n, sent: meta.sent, stations: [] };
for (const s of all) {
  const f = { id: s.id, from, n, tm: col(s.id, 'tm'), r: col(s.id, 'rain'), s: col(s.id, 'sun') };
  for (const k of 'tphw') f[k] = Object.fromEntries([...'ohlc'].map(x => [x, col(s.id, k + x)]));
  files[s.id] = f; write(`data/${s.id}.json`, JSON.stringify(f));
  market.stations.push({ id: s.id, name: s.name, slug: s.slug, region: s.region, place: s.place, alt: s.alt, normal: normals[s.id] ?? null, c: f.t.c, h: f.t.h, l: f.t.l, r: f.r });
}
write('data/market.json', JSON.stringify(market));
for (const f of ['hourly.json', 'map.json']) fs.copyFileSync(path.join(DATA, f), path.join(OUT, 'data', f));

// 靜態檔，加上內容雜湊避免舊快取
const hash = {};
for (const f of fs.readdirSync(SRC)) if (/\.(js|css|svg)$/.test(f) && f !== 'audience.svg') { const t = read(path.join(SRC, f)); hash[f] = crypto.createHash('sha256').update(t).digest('hex').slice(0, 10); write(f, t); }
fs.cpSync(path.join(SRC, 'assets'), path.join(OUT, 'assets'), { recursive: true });
fs.copyFileSync(path.join(SRC, 'og-image.png'), path.join(OUT, 'og-image.png'));
const dataHash = crypto.createHash('sha256').update(JSON.stringify(market)).digest('hex').slice(0, 10);

const ctx = { Engine, Led, REGIONS, all, files, market, last, normals, addDays, url: 'https://weather-stock.sectools.tw/' };
const partial = name => read(path.join(SRC, 'partials', name + '.html')).trim();
const fill = (t, vars) => t.replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in vars)) throw new Error('缺少 ' + k); return vars[k]; });
const stamp = t => t.replace(/(href|src)="(\/?)([\w-]+\.(?:js|css))"/g, (m, a, s, f) => (hash[f] ? `${a}="/${f}?v=${hash[f]}"` : m));
const common = { data: dataHash, last, year: last.slice(0, 4), lastText: Engine.mdw(last), support: partial('support'), source: fill(partial('source'), { year: last.slice(0, 4) }), logo: partial('logo') };
write('index.html', stamp(fill(read(path.join(SRC, 'index.html')), { ...common, led: Led.defs(), cells: wallCells(ctx), news: newsBlock(ctx), audience: read(path.join(SRC, 'audience.svg')).trim() })));
write('guide.html', stamp(fill(read(path.join(SRC, 'guide.html')), { ...common, stations: stationsIndex(ctx), sample: svgChart(ctx, '466920', { end: 30, n: 30, table: false }) })));
const tpl = read(path.join(SRC, 'station.html'));
for (const s of all) write(`s/${s.slug}/index.html`, stamp(fill(tpl, { ...common, ...stationPage(ctx, s) })));

write('CNAME', 'weather-stock.sectools.tw\n'); write('.nojekyll', '');
write('robots.txt', 'User-agent: *\nAllow: /\nSitemap: https://weather-stock.sectools.tw/sitemap.xml\n');
const item = (p, d) => `<url><loc>${ctx.url}${p}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`;
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[item('', last), item('guide.html'), ...all.map(s => item(`s/${s.slug}/`, last))].join('\n')}\n</urlset>\n`);
console.log(`${OUT}：${all.length} 檔標的，${from} 到 ${last}（${n} 天）`);
