/* وِرد — isometric garden «كل يوم نبتة».
   One flat tilled field drawn in a 2:1 isometric grid; only earned plants stand on it. Each completed day is one plant on one tile,
   planted in a fixed order from the back corner outward, so earlier plants never move when the plot grows.
   Pure SVG strings; colours follow the «ظل الفناء» tokens. Animation classes are styled in app.css. */
(function () {
  const F = window.WirdFlowers, KINDS = F.KINDS;
  const f = (n) => (Math.round(n * 100) / 100);
  const rad = (d) => d * Math.PI / 180;
  const rnd = (i) => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };

  /* palettes: plants reuse the flower palette; the land is a limestone planter filled with rich soil */
  const LAND = {
    light: {curb: '#F1E6D3', wallL: '#E4D4B9', wallR: '#D2BE9E', joint: '#C9B391', soilHi: '#8E6247', soilLo: '#7A5139', soilShade: '#5E3D2B', crumbHi: '#A87B5C', crumbLo: '#6A4532',
      baseL: '#CBB592', baseR: '#BBA37F', bed: '#B98A6A', bedRim: '#D6AE8E',
      tuft: '#9AA27E', tuftDark: '#6E7656', shadow: 'rgba(43,38,34,.14)', arch: '#B06A4E', archIn: '#E3E8EF', archEdge: '#97563D',
      leafDark: '#6E7656', leafMid: '#8A9370', leafLight: '#AEB592', glow: '#D9A68C'},
    dark: {curb: '#4A4339', wallL: '#3E3830', wallR: '#353029', joint: '#2E2924', soilHi: '#4E3728', soilLo: '#432F22', soilShade: '#2C1F17', crumbHi: '#5F4433', crumbLo: '#38271C',
      baseL: '#2F2A24', baseR: '#29241F', bed: '#5C4436', bedRim: '#76594A',
      tuft: '#A9B18E', tuftDark: '#7E876A', shadow: 'rgba(0,0,0,.35)', arch: '#C98466', archIn: '#232A36', archEdge: '#D99A7E',
      leafDark: '#7E876A', leafMid: '#9BA383', leafLight: '#C0C7A6', glow: '#C98466'}
  };
  const pal = (dark) => Object.assign({}, dark ? F.DP : F.LP, dark ? LAND.dark : LAND.light);

  /* ---------- plant parts (base of the plant at 0,0; up is negative y) ---------- */
  function leafAt(x, y, len, ang, w, fill) {
    return `<path d="M0 0Q${f(w)} ${f(-len / 2)} 0 ${f(-len)}Q${f(-w)} ${f(-len / 2)} 0 0Z" fill="${fill}" transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})"/>`;
  }
  function stem(x0, y0, x1, y1, bend, col, w) {
    const mx = (x0 + x1) / 2 + bend, my = (y0 + y1) / 2;
    return `<path d="M${f(x0)} ${f(y0)}Q${f(mx)} ${f(my)} ${f(x1)} ${f(y1)}" fill="none" stroke="${col}" stroke-width="${w || 1.6}" stroke-linecap="round"/>`;
  }
  function star(cx, cy, r, fill, edge, center) {
    return F.petals(cx, cy, 5, r * .62, r * .45, r * .62, fill, edge) + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * .28)}" fill="${center}"/>`;
  }
  function mound(P, rx, ry, cy) {
    // leafy bush made of overlapping blobs
    return `<ellipse cx="0" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${P.leafDark}"/>` +
      `<ellipse cx="${f(-rx * .38)}" cy="${f(cy - ry * .35)}" rx="${f(rx * .62)}" ry="${f(ry * .72)}" fill="${P.leafMid}"/>` +
      `<ellipse cx="${f(rx * .36)}" cy="${f(cy - ry * .42)}" rx="${f(rx * .58)}" ry="${f(ry * .68)}" fill="${P.leafMid}"/>` +
      `<ellipse cx="${f(-rx * .1)}" cy="${f(cy - ry * .78)}" rx="${f(rx * .5)}" ry="${f(ry * .55)}" fill="${P.leafLight}"/>` +
      `<ellipse cx="${f(-rx * .22)}" cy="${f(cy - ry * .98)}" rx="${f(rx * .2)}" ry="${f(ry * .16)}" fill="#fff" opacity=".22"/>`;
  }
  const BUD = {jasmine: 'white', lavender: 'lilac', tulip: 'blush', orchid: 'lilac', camellia: 'blush', peony: 'blushDeep', rose: 'rose', daisy: 'white', lily: 'white'};

  function bloomPlant(kind, P) {
    let o = leafAt(-4, 0, 10, -72, 3.4, P.leafDark) + leafAt(4, 0, 10, 72, 3.4, P.leafMid); // ground leaves
    switch (kind) {
      case 'jasmine':
        o += mound(P, 17, 13, -12);
        [[-11, -14], [-3, -24], [8, -21], [13, -10], [2, -12], [-14, -4], [9, -2]].forEach(([x, y], i) => { o += star(x, y, i % 3 ? 4.6 : 5.4, P.white, P.whiteEdge, P.wheat); });
        break;
      case 'lavender':
        o += leafAt(-4, 0, 14, -32, 2, P.leafLight) + leafAt(4, 0, 14, 30, 2, P.leafLight) + leafAt(0, 0, 12, -8, 2, P.leafMid);
        [[-14, -40], [-7, -48], [0, -52], [7, -47], [14, -39], [-3, -36]].forEach(([x, y], i) => {
          o += stem(0, 0, x, y, i % 2 ? 2 : -2, P.leafMid, 1.4);
          for (let j = 0; j < 6; j++) { const yy = y + j * 2.6, xx = x - (x / Math.abs(y)) * j * 2.6;
            o += `<ellipse cx="${f(xx - 1.5)}" cy="${f(yy)}" rx="1.9" ry="1.6" fill="${j % 2 ? P.lilac : P.lilacDeep}"/><ellipse cx="${f(xx + 1.5)}" cy="${f(yy + 1.2)}" rx="1.9" ry="1.6" fill="${j % 2 ? P.lilacDeep : P.lilac}"/>`; }
        });
        break;
      case 'tulip':
        o += leafAt(-3, 0, 24, -24, 5, P.leafMid) + leafAt(3, 0, 22, 26, 5, P.leafDark) + leafAt(0, 0, 18, -4, 4.5, P.leafLight);
        [[-10, -36, -3], [2, -46, 2], [12, -32, 3]].forEach(([x, y, b]) => { o += stem(0, 0, x, y, b, P.stem, 1.8) + F.bloom('tulip', x, y, .78, P); });
        break;
      case 'orchid':
        o += leafAt(-2, 0, 20, -68, 6, P.leafDark) + leafAt(2, 0, 20, 64, 6, P.leafMid) + leafAt(0, -1, 14, -20, 5, P.leafLight);
        o += `<path d="M0 0C-2 -26 6 -46 22 -48" fill="none" stroke="${P.stem}" stroke-width="1.6" stroke-linecap="round"/>`;
        [[3, -30, .55], [10, -42, .6], [21, -46, .52]].forEach(([x, y, k]) => { o += F.bloom('orchid', x, y, k, P); });
        break;
      case 'camellia':
        o += mound(P, 18, 16, -16);
        [[-9, -26, .62], [8, -28, .66], [-13, -10, .55], [11, -12, .6], [0, -16, .5]].forEach(([x, y, k]) => { o += F.bloom('camellia', x, y, k, P); });
        break;
      case 'peony':
        o += mound(P, 19, 12, -10);
        [[-10, -20, .7], [9, -22, .74], [0, -30, .66]].forEach(([x, y, k]) => { o += F.bloom('peony', x, y, k, P); });
        break;
      case 'rose':
        o += mound(P, 16, 14, -13);
        [[-8, -27, .55], [7, -30, .58], [-12, -12, .5], [11, -14, .52]].forEach(([x, y, k], i) => { o += stem(0, -6, x, y, i % 2 ? 2 : -2, P.stem, 1.3) + F.bloom('rose', x, y, k, P); });
        break;
      case 'daisy':
        for (let i = 0; i < 5; i++) o += leafAt((i - 2) * 2.4, 0, 12 + (i % 2) * 4, (i - 2) * 18, 2.2, i % 2 ? P.leafMid : P.leafLight);
        [[-12, -30], [-4, -40], [6, -36], [13, -26], [1, -24]].forEach(([x, y], i) => { o += stem(0, 0, x, y, i % 2 ? 2 : -2, P.stem, 1.3) + F.bloom('daisy', x, y, .5, P); });
        break;
      case 'lily':
        o += leafAt(-3, 0, 26, -18, 3.4, P.leafMid) + leafAt(3, 0, 28, 16, 3.4, P.leafDark) + leafAt(0, 0, 22, -40, 3, P.leafLight) + leafAt(0, 0, 22, 42, 3, P.leafLight);
        [[-9, -44, -3], [3, -54, 2], [12, -40, 3]].forEach(([x, y, b]) => { o += stem(0, 0, x, y, b, P.stem, 1.6) + F.bloom('lily', x, y, .62, P); });
        break;
    }
    return o;
  }
  function growingPlant(kind, P) {
    const c = P[BUD[kind]] || P.blush;
    let o = leafAt(-2, 0, 14, -40, 4, P.leafMid) + leafAt(2, 0, 15, 38, 4, P.leafDark) + leafAt(0, -9, 10, -30, 3, P.leafLight) + leafAt(0, -13, 10, 32, 3, P.leafMid);
    o += stem(0, 0, -3, -26, -2, P.stem, 1.6) + stem(0, 0, 5, -22, 2, P.stem, 1.4);
    o += `<ellipse cx="-3" cy="-29" rx="2.8" ry="4.2" fill="${c}" stroke="${P.whiteEdge}" stroke-width=".5"/><ellipse cx="5" cy="-25" rx="2.4" ry="3.6" fill="${c}" stroke="${P.whiteEdge}" stroke-width=".5"/>`;
    o += leafAt(-3, -26, 4, -24, 1.6, P.leafDark) + leafAt(5, -22, 4, 24, 1.6, P.leafDark);
    return o;
  }
  function sproutPlant(P) {
    return stem(0, 0, 0, -10, 0, P.stem, 1.6) + leafAt(0, -9, 9, -58, 3.6, P.leafMid) + leafAt(0, -9, 9, 58, 3.6, P.leafLight);
  }
  function seedPlant(P) {
    return `<ellipse cx="0" cy="-1.5" rx="7" ry="3.2" fill="${P.bed}"/><ellipse cx="0" cy="-3" rx="2.6" ry="1.8" fill="${P.seed}"/>` +
      `<path d="M0 -6v-3" stroke="${P.leafMid}" stroke-width="1.2" stroke-linecap="round"/>`;
  }
  /* one plant, base at 0,0, with a soft ground shadow; the swaying part is wrapped in .sw */
  function plantArt(kind, stage, P, opts) {
    opts = opts || {};
    const body = stage >= 3 ? bloomPlant(kind, P) : stage === 2 ? growingPlant(kind, P) : stage === 1 ? sproutPlant(P) : seedPlant(P);
    const flip = opts.flip ? ' scale(-1 1)' : '';
    return `<ellipse cx="0" cy="0" rx="${stage >= 3 ? 15 : 9}" ry="${stage >= 3 ? 4.5 : 3}" fill="${P.shadow}"/>` +
      `<g class="sw" style="animation-delay:${f(-(opts.delay || 0))}s"><g transform="scale(${f(opts.scale || 1)})${flip}">${body}</g></g>`;
  }

  /* ---------- isometric plot ---------- */
  const TW = 64, TH = 32;
  /* planting order: rings around the centre of the field, each ring in a fixed shuffled order (seeded), so flowers look
     scattered naturally yet never move: when the field grows it adds a ring around the old one and keeps the centre. */
  function ringCells(t) {
    if (!t) return [[0, 0]];
    const out = [];
    for (let a = -t; a <= t; a++) for (let b = -t; b <= t; b++) if (Math.max(Math.abs(a), Math.abs(b)) === t) out.push([a, b]);
    return out.map((c, q) => [rnd(t * 131 + q * 17 + 5), c]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  }
  function order(k) { const r = (k - 1) / 2, out = []; for (let t = 0; t <= r; t++) out.push(...ringCells(t)); return out.map(([a, b]) => [a + r, b + r]); }
  const sizeFor = (n) => { let k = 3; while (k * k < n) k += 2; return k; }; // odd sizes so the field grows evenly around its centre
  const top = (i, j) => [(i - j) * TW / 2, (i + j) * TH / 2];

  /* slots: [{kind, stage, today}] in planting order. opts: {k, decor, scale} */
  function garden(slots, dark, opts) {
    opts = Object.assign({scale: .9}, opts);
    const P = pal(dark), n = slots.length, k = opts.k || sizeFor(n), D = opts.depth || (k === 1 ? 18 : 24);
    const cells = k === 1 ? [[0, 0]] : order(k), filled = {};
    slots.forEach((s, idx) => { const c = cells[idx]; if (c) filled[c[0] + ',' + c[1]] = Object.assign({idx}, s); });
    const W2 = k * TW / 2, H = k * TH;
    let o = `<ellipse cx="0" cy="${f(H + D + (k === 1 ? 4 : 8))}" rx="${f(W2 * (k === 1 ? .75 : .9))}" ry="${f(k === 1 ? 5 : 10 + k * 2)}" fill="${P.shadow}" opacity=".55"/>`;
    // raised planter: limestone curb and walls around one bed of rich soil (nothing else on top)
    const c = k === 1 ? 5 : 9, cy = c / 2;                       // curb width (iso: x c, y c/2)
    const Wo = W2 + c, Ht = -cy, Hb = H + cy;                    // outer top diamond
    const uid = 'g' + Math.floor(rnd(n * 7 + k) * 1e6);
    o += `<defs><linearGradient id="${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.soilHi}"/><stop offset="1" stop-color="${P.soilLo}"/></linearGradient></defs>`;
    o += `<path d="M${-Wo} ${H / 2}L0 ${Hb}V${Hb + D}L${-Wo} ${H / 2 + D}Z" fill="${P.wallL}"/><path d="M0 ${Hb}L${Wo} ${H / 2}V${H / 2 + D}L0 ${Hb + D}Z" fill="${P.wallR}"/>`;
    o += `<path d="M${-Wo} ${H / 2 + D - 5}L0 ${Hb + D - 5}V${Hb + D}L${-Wo} ${H / 2 + D}Z" fill="${P.baseL}"/><path d="M0 ${Hb + D - 5}L${Wo} ${H / 2 + D - 5}V${H / 2 + D}L0 ${Hb + D}Z" fill="${P.baseR}"/>`;
    for (let q = 1; q < Math.max(2, k * 2); q++) { // block joints on the walls
      const t = q / Math.max(2, k * 2), xl = -Wo + t * Wo, yl = H / 2 + t * (Hb - H / 2), xr = t * Wo, yr = Hb - t * (Hb - H / 2);
      o += `<path d="M${f(xl)} ${f(yl + 3)}v${f(D - 9)}M${f(xr)} ${f(yr + 3)}v${f(D - 9)}" stroke="${P.joint}" stroke-width="1"/>`;
    }
    o += `<path d="M0 ${Ht}L${Wo} ${H / 2}L0 ${Hb}L${-Wo} ${H / 2}Z" fill="${P.curb}"/>`;
    o += `<path d="M0 0L${W2} ${H / 2}L0 ${H}L${-W2} ${H / 2}Z" fill="url(#${uid})"/>`;
    o += `<path d="M${-W2} ${H / 2}L0 0L${W2} ${H / 2}" fill="none" stroke="${P.soilShade}" stroke-width="2.2" stroke-linejoin="round"/>`; // inner lip shadow
    for (let q = 0; q < k * k * 7; q++) { // soil crumbs
      const u = rnd(q * 3 + 1), v = rnd(q * 5 + 2), x = (u - v) * W2, y = (u + v) * H / 2;
      o += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(.8 + rnd(q) * 1.1)}" ry="${f(.5 + rnd(q + 4) * .5)}" fill="${q % 3 ? P.crumbLo : P.crumbHi}" opacity=".7"/>`;
    }
    const items = [];
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
      const key = i + ',' + j, [x, y] = top(i, j), cx = x, cy = y + TH / 2, depth = i + j;
      const s = filled[key];
      if (s) {
        const sc = (opts.scale || 1) * (.92 + rnd(s.idx + 1) * .16);
        const jx = (rnd(s.idx * 7 + 3) - .5) * 12, jy = (rnd(s.idx * 11 + 1) - .5) * 5; // small natural offset inside the plot
        const g = plantArt(s.kind, s.stage, P, {scale: sc, flip: rnd(s.idx + 7) > .5, delay: rnd(s.idx + 3) * 5});
        items.push([depth, `<g class="gp${s.today ? ' gp-today' : ''}${s.fresh ? ' gp-new' : ''}" transform="translate(${f(cx + (k > 1 ? jx : 0))} ${f(cy + (k > 1 ? jy : 0))})">${g}</g>`]);
      }
    }
    items.sort((a, b) => a[0] - b[0]).forEach((it) => { o += it[1]; });
    const padTop = k === 1 ? Math.round((opts.fixedTop ? 56 : [14, 24, 42, 56][Math.min(3, (slots[0] || {}).stage || 0)]) * (opts.scale || 1)) : 62, padBot = k === 1 ? 10 : 24;
    const vb = [-W2 - 10, -padTop, W2 * 2 + 20, H + D + padTop + padBot];
    return `<svg class="iso" viewBox="${vb.map(f).join(' ')}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${o}</svg>`;
  }
  /* a single soil plot with today's plant (cards, done screen) */
  function tile(kind, stage, dark, fixed) { return garden([{kind, stage}], dark, {k: 1, scale: 1.6, fixedTop: !!fixed}); } // fixedTop: same frame for every stage (grow animation)
  /* a plant on its own, for icons and the collection */
  function icon(kind, stage, dark, size) {
    const P = pal(dark), s = size || 40;
    return `<svg viewBox="-24 -60 48 64" width="${f(s * .75)}" height="${s}" aria-hidden="true">${plantArt(kind, stage, P, {})}</svg>`;
  }
  window.WirdGarden = {KINDS, garden, tile, icon, sizeFor, order};
})();
