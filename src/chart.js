// K 線圖。canvas 繪製，拖曳平移、雙指或 ctrl+滾輪縮放、方向鍵移動游標。
(function (root) {
  'use strict';
  const FONT = '"Work Sans","PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function ticks(lo, hi, n) {
    const span = hi - lo || 1, raw = span / Math.max(n, 1), mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => s >= raw) ?? 10 * mag, out = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Math.abs(v) < 1e-9 ? 0 : v);
    return { list: out, digits: step % 1 === 0 ? 0 : step * 10 % 1 === 0 ? 1 : 2 };
  }
  const neg = s => s.replace('-', '−');
  class Chart {
    constructor(canvas, on = {}) {
      this.c = canvas; this.on = on; this.cur = null; this.count = 60; this.end = 0; this.min = 12; this.touch = new Map();
      this.bind(); new ResizeObserver(() => this.draw()).observe(canvas);
    }
    set(o, keep) {
      const old = this.o?.bars.length ?? 0, atEnd = this.end > old - .01; this.o = o; if (keep && atEnd) this.end = o.bars.length;
      if (!keep || !old) { this.count = Math.min(o.count ?? this.count, o.bars.length); this.end = o.end ?? o.bars.length; this.cur = null; }
      this.fit(); this.draw();
    }
    fit() { const n = this.o.bars.length; this.count = clamp(this.count, Math.min(this.min, n), n); this.end = clamp(this.end, this.count, n); }
    zoom(f, at = .5) { if (!this.o) return; const old = this.count, left = this.end - old, focus = left + old * at; this.count = clamp(old * f, Math.min(this.min, this.o.bars.length), this.o.bars.length); this.end = focus - this.count * at + this.count; this.fit(); this.draw(); this.on.view?.(); }
    pan(d) { this.end += d; this.fit(); this.draw(); this.on.view?.(); }
    show(i) { if (i < this.end - this.count || i >= this.end) this.end = i + this.count / 2; this.fit(); this.cursor(i); }
    cursor(i) { const n = this.o.bars.length; this.cur = i === null ? null : clamp(Math.round(i), 0, n - 1); if (this.cur !== null) { if (this.cur < this.end - this.count) this.end = this.cur + this.count; if (this.cur >= this.end) this.end = this.cur + 1; this.fit(); } this.draw(); this.on.cursor?.(this.cur); }
    at(px) { const { x0, bw } = this.geo; return clamp(Math.floor(px / bw + x0), Math.max(0, Math.floor(this.end - this.count)), Math.ceil(this.end) - 1); }
    range() { return [Math.max(0, Math.floor(this.end - this.count + .01)), Math.min(this.o.bars.length, Math.ceil(this.end - .01))]; }
    bind() {
      const c = this.c, pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      c.addEventListener('pointerdown', e => { if (!this.o) return; const [x] = pos(e); this.touch.set(e.pointerId, x); this.drag = { x, end: this.end, moved: false, count: this.count }; if (this.touch.size === 2) { const [a, b] = [...this.touch.values()]; this.drag.gap = Math.abs(a - b) || 1; } try { c.setPointerCapture(e.pointerId); } catch {} });
      c.addEventListener('pointermove', e => {
        if (!this.o) return; const [x] = pos(e);
        if (!this.touch.has(e.pointerId)) { if (e.pointerType === 'mouse') { const i = this.at(x); if (i !== this.cur) { this.cur = i; this.draw(); this.on.cursor?.(i); } } return; }
        this.touch.set(e.pointerId, x);
        if (this.touch.size === 2 && this.drag.gap) { const [a, b] = [...this.touch.values()], n = this.drag.count * this.drag.gap / (Math.abs(a - b) || 1); this.drag.moved = true; this.zoom(n / this.count, clamp((a + b) / 2 / this.geo.w, 0, 1)); return; }
        const d = x - this.drag.x; if (Math.abs(d) > 5) this.drag.moved = true;
        if (this.drag.moved && !this.drag.gap) { this.end = this.drag.end - d / this.geo.bw; this.fit(); this.draw(); this.on.view?.(); }
      });
      const up = e => { if (!this.touch.delete(e.pointerId) || e.type === 'pointercancel') return; if (!this.drag.moved && this.o) { const i = this.at(pos(e)[0]); this.cur = i; this.draw(); this.on.cursor?.(i); this.on.pick?.(i); } };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      c.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !this.touch.size && !this.on.hold?.()) { this.cur = null; this.draw(); this.on.cursor?.(null); } });
      c.addEventListener('wheel', e => { if (!this.o) return; if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY, -40, 40) * .012), pos(e)[0] / this.geo.w); } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); this.pan(e.deltaX / this.geo.bw); } }, { passive: false });
      c.addEventListener('keydown', e => {
        if (!this.o) return; const n = this.o.bars.length, i = this.cur ?? Math.ceil(this.end) - 1, go = { ArrowLeft: i - 1, ArrowRight: this.cur === null ? i : i + 1, PageUp: i - 20, PageDown: i + 20, Home: 0, End: n - 1 }[e.key];
        if (go !== undefined) { e.preventDefault(); this.cursor(go); this.on.pick?.(this.cur); } else if (e.key === '+' || e.key === '=') { e.preventDefault(); this.zoom(.8); } else if (e.key === '-') { e.preventDefault(); this.zoom(1.25); } else if (e.key === 'Escape' && this.cur !== null) this.cursor(null);
      });
    }
    draw() { if (this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; const w = this.c.clientWidth, h = this.c.clientHeight; if (!w || !h || !this.o) return; const k = devicePixelRatio || 1; if (this.c.width !== Math.round(w * k) || this.c.height !== Math.round(h * k)) { this.c.width = Math.round(w * k); this.c.height = Math.round(h * k); } const g = this.c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); this.geo = this.paint(g, w, h); }); }
    colors() { const s = getComputedStyle(this.c), v = n => s.getPropertyValue('--' + n).trim(); return Object.fromEntries(['up', 'down', 'flat', 'grid', 'ink', 'ink2', 'screen', 'amber', 'm1', 'm2', 'm3', 'rain', 'sun', 'ref'].map(n => [n, v(n)])); }

    paint(g, w, h, opt = {}) {
      const o = this.o, C = opt.colors ?? this.colors(), small = w < 560, fs = opt.fs ?? 12, axis = opt.axis ?? (small ? 44 : 54), W = w - axis, foot = fs + 11, body = h - foot, bars = o.bars, x0 = this.end - this.count, bw = W / this.count, [a, b] = this.range(), X = i => (i - x0 + .5) * bw;
      const font = (s = fs, wt = 500) => { g.font = `${wt} ${s}px ${FONT}`; }, line = (x1, y1, x2, y2, col, lw = 1, dash = []) => { g.strokeStyle = col; g.lineWidth = lw; g.setLineDash(dash); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.setLineDash([]); };
      const sub = o.sub, vol = o.volume, gap = 8, head = fs + 9, share = sub ? [.56, .19, .25] : vol ? [.77, .23, 0] : [1, 0, 0], hs = share.map(s => body * s);
      const pane = (top, height) => ({ top: top + head, bot: top + height - gap }), P = pane(0, hs[0]), V = vol && pane(hs[0], hs[1]), S = sub && pane(hs[0] + hs[1], hs[2]);
      let lo = Infinity, hi = -Infinity;
      for (let i = a; i < b; i++) { const q = bars[i]; if (!q.halt) { lo = Math.min(lo, q.l); hi = Math.max(hi, q.h); } for (const L of o.lines ?? []) { const v = L.values[i]; if (v !== null && v !== undefined) { lo = Math.min(lo, v); hi = Math.max(hi, v); } } }
      if (!Number.isFinite(lo)) { lo = 0; hi = 1; } const pad = Math.max((hi - lo) * .09, o.digits ? .3 : 1); const plo = lo - pad, phi = hi + pad, Y = v => P.bot - ((v - plo) / (phi - plo)) * (P.bot - P.top);

      // 日期軸和直格線
      font(); g.textBaseline = 'middle'; g.textAlign = 'center'; let used = -99; const curTag = this.cur !== null && this.cur >= a && this.cur < b ? (() => { font(fs, 600); const tw = g.measureText(o.label(this.cur)).width + 14, tx = clamp(X(this.cur) - tw / 2, 0, W - tw); font(); return [tx - 4, tx + tw + 4]; })() : null;
      for (let i = a; i < b; i++) { const t = o.tick(i, this.count, W); if (!t) continue; const x = X(i), tw = g.measureText(t).width / 2; if (x - tw < used + 14 || x + tw > W || x - tw < 0) continue; line(Math.round(x) + .5, P.top, Math.round(x) + .5, body - gap, C.grid); if (curTag && x + tw > curTag[0] && x - tw < curTag[1]) continue; g.fillStyle = C.ink2; g.fillText(t, x, h - foot / 2 + 1); used = x + tw; }
      // 價格軸
      const T = ticks(plo, phi, Math.max(2, Math.floor((P.bot - P.top) / 46))), newest = o.last === false || (opt.still && this.cur !== null) ? null : [...bars].reverse().find(q => !q.halt), curBar = this.cur !== null && this.cur >= a && this.cur < b && !bars[this.cur].halt ? bars[this.cur] : null, tags = [newest, curBar].filter(Boolean).map(q => Y(q.c)); g.textAlign = 'left';
      for (const v of T.list) { const y = Math.round(Y(v)) + .5; if (y < P.top + 2 || y > P.bot - 1) continue; line(0, y, W, y, C.grid); if (tags.some(t => Math.abs(t - y) < fs + 3)) continue; g.fillStyle = C.ink2; g.fillText(neg(v.toFixed(T.digits)), W + 7, y); }
      g.save(); g.beginPath(); g.rect(0, 0, W, h); g.clip();
      const cw = Math.max(1, Math.min(18, bw * .68)), col = q => (q.c > q.o ? C.up : q.c < q.o ? C.down : C.flat), poly = (vals, y, color, dash, lw = 2) => { g.strokeStyle = color; g.lineWidth = lw; g.lineJoin = 'round'; g.lineCap = 'round'; g.setLineDash(dash ?? []); g.beginPath(); let pen = false; for (let i = Math.max(0, a - 1); i < Math.min(bars.length, b + 1); i++) { const v = vals[i]; if (v === null || v === undefined) { if (!bars[i].halt) pen = false; continue; } pen ? g.lineTo(X(i), y(v)) : g.moveTo(X(i), y(v)); pen = true; } g.stroke(); g.setLineDash([]); };
      if (o.band) { g.fillStyle = C.ref; g.globalAlpha = .1; g.beginPath(); let started = false; const r = []; for (let i = a; i < b; i++) if (o.band.up[i] !== null) r.push(i); r.forEach(i => { started ? g.lineTo(X(i), Y(o.band.up[i])) : g.moveTo(X(i), Y(o.band.up[i])); started = true; }); r.reverse().forEach(i => g.lineTo(X(i), Y(o.band.low[i]))); g.fill(); g.globalAlpha = 1; }
      for (const L of o.lines ?? []) if (L.under) poly(L.values, Y, C[L.color], L.dash, L.width ?? 1.5);
      if (o.type === 'line') {
        const vals = bars.map(q => q.c); poly(vals, Y, C.amber); g.globalAlpha = .1; g.fillStyle = C.amber; g.beginPath(); let f = null, l = null; for (let i = a; i < b; i++) if (vals[i] !== null) { if (f === null) { f = i; g.moveTo(X(i), P.bot); } g.lineTo(X(i), Y(vals[i])); l = i; } if (l !== null) { g.lineTo(X(l), P.bot); g.fill(); } g.globalAlpha = 1;
      } else for (let i = a; i < b; i++) {
        const q = bars[i]; if (q.halt) continue; const x = X(i), k = col(q), y1 = Y(Math.max(q.o, q.c)), y2 = Y(Math.min(q.o, q.c)), bh = Math.max(y2 - y1, 1.5);
        g.strokeStyle = k; g.lineWidth = Math.max(1, Math.min(2, cw * .16)); if (q.live) g.setLineDash([3, 2]);
        g.beginPath(); g.moveTo(x, Y(q.h)); g.lineTo(x, y1); g.moveTo(x, y1 + bh); g.lineTo(x, Y(q.l)); g.stroke();
        if (q.live) { g.lineWidth = 1.5; g.strokeRect(x - cw / 2 + .75, y1, cw - 1.5, bh); g.setLineDash([]); } else { g.fillStyle = k; g.fillRect(x - cw / 2, y1, cw, bh); }
      }
      for (const L of o.lines ?? []) if (!L.under) poly(L.values, Y, C[L.color], L.dash, L.width ?? 1.75);
      // 畫面內的最高、最低
      let ih = null, il = null; for (let i = a; i < b; i++) if (!bars[i].halt) { if (ih === null || bars[i].h > bars[ih].h) ih = i; if (il === null || bars[i].l < bars[il].l) il = i; }
      font(fs, 600); g.textBaseline = 'middle';
      for (const [i, v, dy] of [[ih, bars[ih]?.h, -1], [il, bars[il]?.l, 1]]) if (i !== null) { const x = X(i), y = Y(v) + dy * 9, left = x > W / 2, t = neg(v.toFixed(o.digits)); line(x, Y(v) + dy * 2, x + (left ? -14 : 14), y, C.ink2); g.textAlign = left ? 'right' : 'left'; g.fillStyle = C.ink; g.fillText(t, x + (left ? -18 : 18), y); }
      g.restore();

      // 量
      if (V) {
        let m = 0; for (let i = a; i < b; i++) m = Math.max(m, vol.values[i] ?? 0); const top = m || 1, Yv = v => V.bot - (v / top) * (V.bot - V.top); line(0, Math.round(V.bot) + .5, W, Math.round(V.bot) + .5, C.grid);
        g.save(); g.beginPath(); g.rect(0, V.top - 1, W, V.bot - V.top + 2); g.clip(); g.fillStyle = C[vol.color];
        for (let i = a; i < b; i++) { const v = vol.values[i]; if (v) g.fillRect(X(i) - cw / 2, Yv(v), cw, Math.max(V.bot - Yv(v), 1)); } g.restore();
        g.fillStyle = C.ink2; font(); g.textAlign = 'left'; if (m) g.fillText(m >= 100 ? m.toFixed(0) : m.toFixed(1), W + 7, V.top + 4);
      }
      // 副圖指標
      if (S) {
        let l = Infinity, u = -Infinity; if (sub.range) [l, u] = sub.range; else { for (let i = a; i < b; i++) for (const s of [...(sub.lines ?? []).map(x => x.values), sub.hist].filter(Boolean)) if (s[i] !== null) { l = Math.min(l, s[i]); u = Math.max(u, s[i]); } if (!Number.isFinite(l)) { l = -1; u = 1; } const m = Math.max(Math.abs(l), Math.abs(u), .1) * 1.08; l = sub.zero === false ? l : -m; u = sub.zero === false ? u : m; }
        const Ys = v => S.bot - ((v - l) / (u - l || 1)) * (S.bot - S.top); font(); g.textAlign = 'left';
        for (const v of sub.guides ?? []) { const y = Math.round(Ys(v)) + .5; line(0, y, W, y, C.grid); g.fillStyle = C.ink2; g.fillText(neg(String(v)), W + 7, y); }
        g.save(); g.beginPath(); g.rect(0, S.top - 2, W, S.bot - S.top + 4); g.clip();
        if (sub.hist) for (let i = a; i < b; i++) { const v = sub.hist[i]; if (v === null) continue; g.fillStyle = v >= 0 ? C.up : C.down; const y = Ys(Math.max(v, 0)); g.fillRect(X(i) - cw / 2, y, cw, Math.max(1, Ys(Math.min(v, 0)) - y)); }
        for (const L of sub.lines ?? []) poly(L.values, Ys, C[L.color], L.dash, 1.75); g.restore();
      }
      // 各格的標題與數值，跟著游標走
      const latest = a0 => { for (let i = b - 1; i >= a; i--) if (a0[i] !== null && a0[i] !== undefined) return a0[i]; return null; }, now = a0 => (this.cur === null ? latest(a0) : a0[this.cur]), header = (y, items) => { const text = (it, short) => (short && it.short ? it.short : it.name) + (it.value === undefined ? '' : ' ' + it.value), width = short => items.reduce((n, it) => { font(fs, it.color ? 500 : 600); return n + g.measureText(text(it, short)).width + 14 + (it.color ? 14 : 0); }, 8), short = width(false) > w; let x = 8; g.textAlign = 'left'; g.textBaseline = 'middle'; for (const it of items) { const label = text(it, short); font(fs, it.color ? 500 : 600); const tw = g.measureText(label).width; if (x + tw + (it.color ? 14 : 0) > w) break; if (it.color) { line(x, y, x + 9, y, C[it.color], 2.5, it.dash ? [3, 2] : []); x += 14; } g.fillStyle = it.color ? C.ink : C.ink2; g.fillText(label, x, y); x += tw + 14; } }, val = (v, d) => (v === null || v === undefined ? '—' : neg(v.toFixed(d)));
      header(head / 2 + 1, [{ name: o.title, short: o.short }, ...(o.lines ?? []).filter(L => L.name).map(L => ({ name: L.name, short: L.short, value: val(now(L.values), o.digits || 1), color: L.color, dash: L.dash }))]);
      if (V) header(hs[0] + head / 2, [{ name: vol.name, value: val(now(vol.values), 1) + ' ' + vol.unit }]);
      if (S) header(hs[0] + hs[1] + head / 2, [{ name: sub.name }, ...(sub.lines ?? []).map(L => ({ name: L.name, value: val(now(L.values), sub.digits ?? 1), color: L.color, dash: L.dash })), ...(sub.hist ? [{ name: '柱', value: val(now(sub.hist), sub.digits ?? 1) }] : [])]);
      // 最新價標籤與十字線
      const tag = (v, y, bg, fg) => { font(fs, 600); const t = neg(v.toFixed(o.digits)); g.fillStyle = bg; g.fillRect(W + 1, y - fs / 2 - 4, axis - 1, fs + 8); g.fillStyle = fg; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(t, W + 7, y + .5); };
      { const last = newest; if (last) { const y = Y(last.c); if (y > P.top && y < P.bot) { line(0, Math.round(y) + .5, W, Math.round(y) + .5, C.amber, 1, [2, 4]); tag(last.c, y, C.amber, C.screen); } } }
      if (this.cur !== null && this.cur >= a && this.cur < b) {
        const q = bars[this.cur], x = Math.round(X(this.cur)) + .5; line(x, P.top, x, body - gap, C.ink2); const t = o.label(this.cur); font(fs, 600); const tw = g.measureText(t).width + 14, tx = clamp(x - tw / 2, 0, W - tw); g.fillStyle = C.ink; g.fillRect(tx, h - foot + 1, tw, foot - 2); g.fillStyle = C.screen; g.textAlign = 'center'; g.fillText(t, tx + tw / 2, h - foot / 2 + 1);
        if (!q.halt) { const y = Y(q.c); line(0, Math.round(y) + .5, W, Math.round(y) + .5, C.ink2, 1, [3, 3]); tag(q.c, y, C.ink, C.screen); }
      }
      return { x0, bw, w: W };
    }
  }
  root.Chart = Chart;
})(typeof self === 'undefined' ? this : self);
