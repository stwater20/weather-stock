// LED 點陣字。數字用 5×7 點陣，跑馬燈把系統字取樣成 24 列的燈點。
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Led = make(); })(typeof self === 'undefined' ? this : self, function () {
  'use strict';
  const G = {
    0: '01110100011000110001100011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111', 3: '11111000100010000010000011000101110', 4: '00010001100101010010111110001000010',
    5: '11111100001111000001000011000101110', 6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110', 9: '01110100011000101111000010001001100',
    '−': '00000000000000011111000000000000000', '▲': 'M2.5 1L5.2 6H-.2z', '▼': 'M2.5 6L-.2 1H5.2z', '%': '11000110010001000100010001001100011',
  };
  const NAME = { '−': 'm', '▲': 'u', '▼': 'd', '%': 'p', '.': 'dot' };
  const id = ch => 'g' + (NAME[ch] ?? ch);
  const dot = (x, y) => `M${x} ${y + .5}a.5.5 0 1 0 1 0a.5.5 0 1 0-1 0`;
  const path = bits => bits[0] === 'M' ? bits : [...bits].map((b, i) => (b === '1' ? dot(i % 5, Math.floor(i / 5)) : '')).join('');
  const defs = () => `<svg width="0" height="0" class="defs" aria-hidden="true" focusable="false"><defs>${Object.entries(G).map(([ch, b]) => `<path id="${id(ch)}" d="${path(b)}"/>`).join('')}<path id="gdot" d="${dot(0, 6)}"/></defs></svg>`;
  function text(str, cls = '') {
    let x = 0; const parts = [];
    for (const ch of String(str)) {
      if (ch === ' ') { x += 3; continue; }
      if (ch !== '.' && !G[ch]) continue;
      parts.push(`<use href="#${id(ch)}" x="${x}"/>`); x += ch === '.' ? 2 : 6;
    }
    return `<svg class="led ${cls}" viewBox="0 0 ${Math.max(x - 1, 1)} 7" style="--w:${Math.max(x - 1, 1)}" aria-hidden="true" focusable="false">${parts.join('')}</svg>`;
  }

  const ROWS = 24;
  class Marquee {
    // segments：[{ text, color }]
    constructor(canvas) {
      this.c = canvas; this.x = 0; this.on = false; this.seen = true; this.last = 0;
      this.tick = t => { if (!this.on || !this.seen) { this.raf = 0; return; } const dt = Math.min(t - this.last, 60); this.last = t; this.x += dt * .055; this.draw(); this.raf = requestAnimationFrame(this.tick); };
      new IntersectionObserver(e => { this.seen = e[0].isIntersecting; this.run(); }).observe(canvas);
      new ResizeObserver(() => this.size()).observe(canvas);
    }
    set(segments) { this.seg = segments; this.size(true); }
    run() { if (this.on && this.seen && !this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); } }
    play(on) { this.on = on; this.run(); if (!on) this.draw(); }
    size(force) {
      const w = this.c.clientWidth, h = this.c.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
      if (!w || !this.seg || (!force && w === this.w && dpr === this.dpr)) return;
      Object.assign(this, { w, h, dpr }); this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr); this.build(); this.draw();
    }
    build() {
      const p = this.h / ROWS, k = this.dpr, src = document.createElement('canvas'), x = src.getContext('2d', { willReadFrequently: true }), font = `700 ${ROWS - 3}px "Work Sans","PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`;
      x.font = font; const widths = this.seg.map(s => Math.ceil(x.measureText(s.text).width)), total = widths.reduce((a, b) => a + b, 0) + 30;
      src.width = total; src.height = ROWS; x.font = font; x.textBaseline = 'middle'; let at = 0;
      const spans = this.seg.map((s, i) => { x.fillStyle = '#fff'; x.fillText(s.text, at, ROWS / 2 + 1); at += widths[i]; return [at, s.color]; });
      const data = x.getImageData(0, 0, total, ROWS).data, strip = document.createElement('canvas'), y = strip.getContext('2d');
      strip.width = Math.ceil(total * p * k); strip.height = this.c.height; let n = 0;
      for (let c = 0; c < total; c++) {
        while (n < spans.length - 1 && c >= spans[n][0]) n++;
        y.fillStyle = spans[n][1];
        for (let r = 0; r < ROWS; r++) if (data[(r * total + c) * 4 + 3] > 105) { y.beginPath(); y.arc((c + .5) * p * k, (r + .5) * p * k, p * k * .43, 0, 7); y.fill(); }
      }
      this.strip = strip;
    }
    draw() {
      const g = this.c.getContext('2d'), L = this.strip?.width; if (!L) return;
      g.clearRect(0, 0, this.c.width, this.c.height);
      const p = (this.h / ROWS) * this.dpr; let x = -(Math.round((this.x * this.dpr) / p) * p) % L;
      for (; x < this.c.width; x += L) g.drawImage(this.strip, x, 0);
    }
  }
  return { defs, text, Marquee };
});
