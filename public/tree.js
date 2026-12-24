// The lobby's Christmas tree: a fir painted needle by needle onto a canvas once, then reused.
// Branches are laid out in 3D around the trunk, so near ones overlap far ones and the lower tiers sit in shadow.
'use strict';
const FirTree = (() => {
  const TAU = Math.PI * 2;
  let cache = null;

  // Seeded, so the tree is the same tree every time it's drawn.
  function rng(seed) {
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Where the tree stands inside a w x h box, in the same units as the box.
  function shape(w, h) {
    const top = h * 0.1, base = h * 0.8;
    const half = Math.min(w * 0.47, (base - top) * 0.58);
    return { cx: w / 2, top, base, half, widthAt: y => half * Math.pow(Math.max(0, (y - top) / (base - top)), 0.92) };
  }

  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const DARK = [7, 24, 17], MID = [24, 66, 43], LIT = [74, 122, 74], FROST = [150, 178, 142];
  const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

  // One bough: a drooping stem with twigs down both sides, each lined with needles that sweep toward the tip.
  function bough(g, R, x0, y0, x1, y1, size, light) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
    const sag = len * 0.1;
    const at = t => [x0 + dx * t, y0 + dy * t + Math.sin(t * Math.PI * 0.85) * sag * (1 - t * 0.6)];
    g.strokeStyle = css(mix([26, 19, 12], [64, 46, 28], light)); g.lineWidth = size * 0.09;
    g.beginPath(); g.moveTo(x0, y0); for (let t = 0.2; t <= 1.001; t += 0.2) g.lineTo(...at(t)); g.stroke();

    const dir = Math.atan2(dy, dx), twigs = Math.max(4, Math.round(len / (size * 0.34)));
    // three passes, shadowed needles first and lit ones on top
    for (let pass = 0; pass < 3; pass++) {
      const paths = [new Path2D(), new Path2D()];
      for (let i = 0; i <= twigs; i++) {
        const t = 0.12 + 0.88 * (i / twigs), [px, py] = at(t);
        for (const side of i === twigs ? [0] : [-1, 1]) {
          const a = dir + side * (0.75 + R() * 0.35) * (1 - t * 0.35);
          const tl = size * (i === twigs ? 0.9 : (0.55 + R() * 0.55) * (1.15 - t * 0.45));
          const n = 9;
          for (let k = 0; k < n; k++) {
            const u = (k + R()) / n, bx = px + Math.cos(a) * tl * u, by = py + Math.sin(a) * tl * u * 0.8 + u * u * size * 0.12;
            const na = a + (R() - 0.5) * 1.5, nl = size * (0.2 + R() * 0.16);
            const p = paths[R() < 0.6 ? 0 : 1], lift = -pass * size * 0.045;
            p.moveTo(bx, by + lift); p.lineTo(bx + Math.cos(na) * nl, by + lift + Math.sin(na) * nl * 0.85);
          }
        }
      }
      const tone = [mix(DARK, MID, light * 0.5), mix(DARK, LIT, 0.16 + light * 0.42), mix(MID, LIT, light)][pass];
      g.lineWidth = Math.max(0.7, size * [0.06, 0.045, 0.032][pass]);
      g.strokeStyle = css(tone); g.stroke(paths[0]);
      g.strokeStyle = css(mix(tone, pass === 2 ? FROST : DARK, pass === 2 ? 0.22 * light : 0.3)); g.stroke(paths[1]);
    }
  }

  function paint(w, h, dpr) {
    const R = rng(1225), s = shape(w, h), H = s.base - s.top;
    const make = cls => {
      const c = document.createElement('canvas');
      c.className = cls; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      const g = c.getContext('2d'); g.scale(dpr, dpr); g.lineCap = 'round';
      return [c, g];
    };
    const [tree, g] = make('tree-art');

    // floor shadow and a velvet skirt with a gold hem
    const fy = h * 0.955, rx = s.half * 0.66, ry = h * 0.034;
    const blob = (x, y, a, b, stops) => {
      g.save(); g.translate(x, y); g.scale(1, b / a);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, a);
      stops.forEach(([o, c]) => gr.addColorStop(o, c));
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, a, 0, TAU); g.fill(); g.restore();
    };
    blob(s.cx, fy + ry * 0.4, s.half * 1.12, ry * 0.9, [[0, 'rgba(0,0,0,.6)'], [0.6, 'rgba(0,0,0,.35)'], [1, 'rgba(0,0,0,0)']]);
    const skirt = new Path2D(), folds = 15;
    skirt.moveTo(s.cx - rx * 0.16, fy - ry * 1.9);
    skirt.quadraticCurveTo(s.cx - rx * 0.6, fy - ry * 1.1, s.cx - rx, fy);
    for (let i = 0; i < folds; i++) {
      const x = t => s.cx - rx * Math.cos(Math.PI * t), y = t => fy + Math.sin(Math.PI * t) * ry;
      skirt.quadraticCurveTo(x((i + 0.5) / folds), y((i + 0.5) / folds) + ry * 0.42, x((i + 1) / folds), y((i + 1) / folds));
    }
    skirt.quadraticCurveTo(s.cx + rx * 0.6, fy - ry * 1.1, s.cx + rx * 0.16, fy - ry * 1.9);
    skirt.closePath();
    const vel = g.createLinearGradient(s.cx - rx, 0, s.cx + rx, 0);
    for (let i = 0; i <= folds * 2; i++) vel.addColorStop(i / (folds * 2), i % 2 ? '#6b1727' : '#3a0a14');
    g.fillStyle = vel; g.fill(skirt);
    const shade = g.createLinearGradient(0, fy - ry * 2, 0, fy + ry * 1.3);
    shade.addColorStop(0, 'rgba(0,0,0,.72)'); shade.addColorStop(1, 'rgba(0,0,0,.05)');
    g.fillStyle = shade; g.fill(skirt);
    g.strokeStyle = 'rgba(201,165,90,.75)'; g.lineWidth = Math.max(1, h * 0.0028);
    g.save(); g.beginPath(); g.rect(0, fy, w, h); g.clip(); g.stroke(skirt); g.restore();

    // trunk
    const tw = s.half * 0.075;
    const bark = g.createLinearGradient(s.cx - tw, 0, s.cx + tw, 0);
    bark.addColorStop(0, '#1a110a'); bark.addColorStop(0.4, '#4d3621'); bark.addColorStop(1, '#150d07');
    g.fillStyle = bark;
    g.beginPath(); g.moveTo(s.cx - tw * 0.12, s.top); g.lineTo(s.cx + tw * 0.12, s.top);
    g.lineTo(s.cx + tw, fy - ry * 1.4); g.quadraticCurveTo(s.cx, fy - ry, s.cx - tw, fy - ry * 1.4); g.fill();
    g.lineWidth = 0.8;
    for (let i = 0; i < 46; i++) {
      const x = s.cx + (R() - 0.5) * tw * 1.7, y = s.base - H * 0.04 + R() * (fy - ry * 1.6 - s.base);
      g.strokeStyle = R() < 0.5 ? 'rgba(0,0,0,.45)' : 'rgba(140,104,66,.28)';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 2, y + H * 0.022); g.stroke();
    }

    // a dark heart so no background shows through the middle
    g.fillStyle = css(DARK, 0.96);
    g.beginPath(); g.moveTo(s.cx, s.top + H * 0.03);
    for (const d of [1, -1]) for (let i = 0; i <= 8; i++) {
      const t = d === 1 ? i / 8 : 1 - i / 8, y = s.top + H * (0.03 + 0.93 * t);
      g.lineTo(s.cx + d * s.widthAt(y) * 0.74, y);
    }
    g.fill();

    // boughs, lowest tier first; within a tier the far side first
    const tiers = 21;
    for (let i = tiers - 1; i >= 0; i--) {
      const f = Math.pow((i + 0.35) / tiers, 0.94), y = s.top + H * f * 0.965;
      const reach = s.widthAt(y) * (0.93 + R() * 0.1) + s.half * 0.035, count = Math.round(8 + f * 13), off = R() * TAU;
      const size = s.half * (0.075 + 0.085 * f);
      if (i % 3 === 1) { // the tier above throws a soft shadow on the ones below
        g.globalCompositeOperation = 'source-atop';
        blob(s.cx, y + reach * 0.34, reach * 1.05, reach * 0.3 + size, [[0, 'rgba(2,14,9,.62)'], [0.6, 'rgba(2,14,9,.4)'], [1, 'rgba(2,14,9,0)']]);
        g.globalCompositeOperation = 'source-over';
      }
      const list = [];
      for (let b = 0; b < count; b++) list.push(off + (b + (R() - 0.5) * 0.5) / count * TAU);
      list.sort((a, b) => Math.sin(a) - Math.sin(b));
      for (const a of list) {
        const near = (Math.sin(a) + 1) / 2, r = reach * (0.84 + R() * 0.2);
        const x1 = s.cx + Math.cos(a) * r;
        const y1 = y + r * (0.13 + near * 0.27) - (1 - f) * r * 0.12;
        const side = 1 - Math.max(0, Math.cos(a)) * 0.28; // light comes from the left
        bough(g, R, s.cx + Math.cos(a) * r * 0.1, y - size * 0.2, x1, y1, size, Math.min(1, (0.16 + near * 0.8) * side * (0.72 + R() * 0.4)));
      }
    }
    // the leader, up behind the star
    bough(g, R, s.cx, s.top + H * 0.07, s.cx, s.top - H * 0.012, s.half * 0.07, 0.8);

    // gentle shading: darker toward the base and the far edge
    g.globalCompositeOperation = 'source-atop';
    const v = g.createLinearGradient(s.cx - s.half, s.top, s.cx + s.half * 0.8, s.base);
    v.addColorStop(0, 'rgba(255,226,160,.07)'); v.addColorStop(0.45, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,8,5,.4)');
    g.fillStyle = v; g.fillRect(0, 0, w, s.base + H * 0.06);
    g.globalCompositeOperation = 'source-over';

    // fairy lights wound around the tree, split over two layers that breathe out of step
    const [la, ga] = make('tree-lights a'), [lb, gb] = make('tree-lights b');
    const turns = 7.5, bulbs = 150;
    for (let i = 0; i < bulbs; i++) {
      const t = Math.pow((i + 0.6) / bulbs, 0.62), a = t * turns * TAU;
      if (Math.sin(a) < -0.12) continue;
      const y0 = s.top + H * (0.07 + 0.86 * t), rad = s.widthAt(y0) * 0.95;
      const x = s.cx + Math.cos(a) * rad + (R() - 0.5) * s.half * 0.03, y = y0 + Math.sin(a) * rad * 0.2 + (R() - 0.5) * H * 0.014;
      const q = i % 2 ? ga : gb, glow = s.half * (0.075 + R() * 0.035), core = Math.max(1.3, s.half * 0.0085);
      q.globalCompositeOperation = 'lighter';
      const gr = q.createRadialGradient(x, y, 0, x, y, glow);
      gr.addColorStop(0, 'rgba(255,206,120,.75)'); gr.addColorStop(0.22, 'rgba(255,176,80,.3)'); gr.addColorStop(1, 'rgba(255,150,50,0)');
      q.fillStyle = gr; q.beginPath(); q.arc(x, y, glow, 0, TAU); q.fill();
      q.fillStyle = '#fff3d6'; q.beginPath(); q.arc(x, y, core, 0, TAU); q.fill();
    }
    return [tree, la, lb];
  }

  // A small sprig that hides the top of an ornament's hook, so it hangs from the tree rather than in front of it.
  let sprigURL = '';
  function sprig() {
    if (sprigURL) return sprigURL;
    const c = document.createElement('canvas'); c.width = 168; c.height = 84;
    const g = c.getContext('2d'), R = rng(77); g.lineCap = 'round';
    bough(g, R, 88, 30, 34, 44, 24, 0.75);
    bough(g, R, 80, 30, 134, 46, 24, 0.62);
    bough(g, R, 84, 24, 86, 50, 21, 0.95);
    return sprigURL = c.toDataURL();
  }

  // Puts the painted tree at the back of `box`, repainting only if the size has changed.
  function mount(box) {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), key = `${w}x${h}@${dpr}`;
    if (cache?.key !== key) { cache?.layers.forEach(l => l.remove()); cache = { key, layers: paint(w, h, dpr) }; }
    if (cache.layers[0].parentNode !== box) box.prepend(...cache.layers);
    return { w, h, ...shape(w, h) };
  }

  return { mount, shape, sprig };
})();
