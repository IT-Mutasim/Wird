/* وِرد — flower heads and palettes for «كل يوم نبتة» (used by garden.js to build whole plants). Pure SVG strings; palettes follow the design-system tokens. */
(function () {
  const LP = {stem:'#6E7656',leaf:'#9AA27E',white:'#FFFFFF',whiteEdge:'#E7DFD3',wheat:'#D9B27A',lilac:'#A99BC9',lilacDeep:'#7F6FA6',lilacLight:'#D9CFEA',blush:'#E8B4AE',blushDeep:'#C98A84',blushLight:'#F2CDC8',rose:'#B06A4E',roseLight:'#D9A68C',pot:'#B06A4E',potRim:'#97563D',soil:'#6B5446',seed:'#6B5446',ground:'#E7DFD3',sky:'#F3EEE6'};
  const DP = Object.assign({}, LP, {stem:'#C0C7A6',leaf:'#A9B18E',whiteEdge:'#3A3530',ground:'#3A3530',sky:'#161412',soil:'#8C7464',seed:'#B7AC9E',pot:'#C98466',potRim:'#D99A7E',lilacLight:'#8E82AE',blushLight:'#B98C86'});
  const KINDS = ['jasmine','lavender','tulip','orchid','camellia','peony','rose','daisy','lily'];
  const f = (n) => (Math.round(n * 100) / 100);
  const rad = (d) => d * Math.PI / 180;

  function petals(cx, cy, n, r, rx, ry, fill, stroke, rot) {
    rot = rot || 0; let o = '';
    for (let i = 0; i < n; i++) {
      const a = rot + i * 360 / n, x = cx + r * Math.sin(rad(a)), y = cy - r * Math.cos(rad(a));
      o += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" transform="rotate(${f(a)} ${f(x)} ${f(y)})" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width=".8"` : ''}/>`;
    }
    return o;
  }
  function bloom(kind, cx, cy, k, P) {
    switch (kind) {
      case 'jasmine': {
        let o = '';
        for (const [dx, dy, s] of [[0, 0, 1], [-9, 6, .75], [9, 5, .8]]) {
          o += petals(cx + dx * k, cy + dy * k, 5, 4.2 * k * s, 2.8 * k * s, 4.4 * k * s, P.white, P.whiteEdge) + `<circle cx="${f(cx + dx * k)}" cy="${f(cy + dy * k)}" r="${f(1.6 * k * s)}" fill="${P.wheat}"/>`;
        }
        return o;
      }
      case 'lavender': {
        let o = '';
        for (let i = 0; i < 7; i++) {
          const yy = cy - 9 * k + i * 3.2 * k;
          o += `<ellipse cx="${f(cx - 2.2 * k)}" cy="${f(yy)}" rx="${f(2.3 * k)}" ry="${f(1.8 * k)}" fill="${i % 2 ? P.lilac : P.lilacDeep}"/><ellipse cx="${f(cx + 2.2 * k)}" cy="${f(yy + 1.4 * k)}" rx="${f(2.3 * k)}" ry="${f(1.8 * k)}" fill="${i % 2 ? P.lilacDeep : P.lilac}"/>`;
        }
        return o;
      }
      case 'tulip':
        return `<path d="M${f(cx - 8 * k)} ${f(cy - 6 * k)} C${f(cx - 9 * k)} ${f(cy + 6 * k)} ${f(cx + 9 * k)} ${f(cy + 6 * k)} ${f(cx + 8 * k)} ${f(cy - 6 * k)} L${f(cx + 4 * k)} ${f(cy - 2 * k)} L${f(cx)} ${f(cy - 9 * k)} L${f(cx - 4 * k)} ${f(cy - 2 * k)} Z" fill="${P.blush}"/>` +
          `<path d="M${f(cx)} ${f(cy - 9 * k)} L${f(cx - 4 * k)} ${f(cy - 2 * k)} C${f(cx - 3 * k)} ${f(cy + 4 * k)} ${f(cx + 3 * k)} ${f(cy + 4 * k)} ${f(cx + 4 * k)} ${f(cy - 2 * k)} Z" fill="${P.blushDeep}"/>`;
      case 'orchid':
        return petals(cx, cy, 3, 6 * k, 3.2 * k, 6.5 * k, P.lilac, null, 0) + petals(cx, cy, 2, 5.5 * k, 4.2 * k, 5.2 * k, P.lilacLight, null, 120) +
          `<path d="M${f(cx - 3.5 * k)} ${f(cy + k)} Q${f(cx)} ${f(cy + 9 * k)} ${f(cx + 3.5 * k)} ${f(cy + k)} Z" fill="${P.lilacDeep}"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(1.6 * k)}" fill="${P.wheat}"/>`;
      case 'camellia':
        return petals(cx, cy, 6, 5.5 * k, 4.2 * k, 4.6 * k, P.blush) + petals(cx, cy, 5, 2.8 * k, 3 * k, 3.2 * k, P.blushLight, null, 36) + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(2 * k)}" fill="${P.wheat}"/>`;
      case 'peony':
        return petals(cx, cy, 8, 6.5 * k, 4.5 * k, 5 * k, P.blushDeep) + petals(cx, cy, 7, 4 * k, 3.8 * k, 4.2 * k, P.blush, null, 20) + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(3.4 * k)}" fill="${P.blushLight}"/>`;
      case 'rose':
        return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(8 * k)}" fill="${P.rose}"/>` +
          `<path d="M${f(cx - 5 * k)} ${f(cy)} A${f(5 * k)} ${f(5 * k)} 0 1 1 ${f(cx + 4 * k)} ${f(cy + 3 * k)}" fill="none" stroke="${P.roseLight}" stroke-width="${f(1.4 * k)}" stroke-linecap="round"/>` +
          `<path d="M${f(cx - 2 * k)} ${f(cy - k)} A${f(2.4 * k)} ${f(2.4 * k)} 0 1 1 ${f(cx + 1.5 * k)} ${f(cy + 1.8 * k)}" fill="none" stroke="${P.roseLight}" stroke-width="${f(1.2 * k)}" stroke-linecap="round"/>`;
      case 'daisy':
        return petals(cx, cy, 12, 6 * k, 1.9 * k, 4.4 * k, P.white, P.whiteEdge) + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(3.2 * k)}" fill="${P.wheat}"/>`;
      case 'lily': {
        let o = petals(cx, cy, 6, 5.5 * k, 2.6 * k, 6.4 * k, P.white, P.whiteEdge);
        for (const a of [0, 120, 240]) o += `<circle cx="${f(cx + 2.4 * k * Math.sin(rad(a)))}" cy="${f(cy - 2.4 * k * Math.cos(rad(a)))}" r="${f(.9 * k)}" fill="${P.rose}"/>`;
        return o;
      }
    }
    return '';
  }
  window.WirdFlowers = {KINDS, LP, DP, bloom, petals};
})();
