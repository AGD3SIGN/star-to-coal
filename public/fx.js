// Canvas atmosphere for the TV: quiet snowfall, gold foil flakes, glints and rising embers.
'use strict';
const FX = (() => {
  let cv, ctx, w = 0, h = 0, dpr = 1;
  const parts = [];
  const snow = [];
  const GOLD = ['#f1dca0', '#e3c47c', '#c9a55a', '#b8913f', '#f7ead0'];

  function resize() {
    w = innerWidth; h = innerHeight;
    // snow and sparkle don't need 4K: cap the canvas near 1080p so every frame stays cheap
    dpr = Math.min(window.devicePixelRatio || 1, Math.max(1, 1920 / w), 2);
    cv.width = w * dpr; cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function init({ snowCount = 55 } = {}) {
    cv = document.createElement('canvas');
    cv.id = 'fx';
    cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    ctx = cv.getContext('2d');
    resize();
    addEventListener('resize', resize);
    if (reduceMotion) snowCount = 0;
    for (let i = 0; i < snowCount; i++) {
      const depth = Math.random();
      snow.push({ x: Math.random() * w, y: Math.random() * h, r: 0.6 + depth * 1.6, s: 0.15 + depth * 0.45, a: 0.12 + depth * 0.3, d: Math.random() * 6.28 });
    }
    requestAnimationFrame(loop);
  }

  const add = p => { if (!reduceMotion && parts.length < 900) parts.push(p); };

  // Gold foil flakes drifting down the whole screen.
  function flakes(count = 140) {
    for (let i = 0; i < count; i++) {
      add({
        kind: 'foil', x: Math.random() * w, y: -20 - Math.random() * h * 0.7,
        vx: (Math.random() - 0.5) * 0.6, vy: 0.9 + Math.random() * 1.4,
        rot: Math.random() * 6.28, vr: 0.02 + Math.random() * 0.05, sway: Math.random() * 6.28,
        size: 5 + Math.random() * 7, color: GOLD[(Math.random() * GOLD.length) | 0], life: 900, age: 0,
      });
    }
  }

  // A small puff of foil flakes from a point (correct answer).
  function foilBurst(x, y, n = 18) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2;
      const v = 2 + Math.random() * 3.5;
      add({
        kind: 'foil', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.06,
        rot: Math.random() * 6.28, vr: 0.03 + Math.random() * 0.06, sway: Math.random() * 6.28,
        size: 4 + Math.random() * 5, color: GOLD[(Math.random() * GOLD.length) | 0], life: 150 + Math.random() * 60, age: 0,
      });
    }
  }

  // Four-point glints that twinkle around a point.
  function glint(x, y, n = 5, spread = 70) {
    for (let i = 0; i < n; i++) {
      add({
        kind: 'glint', x: x + (Math.random() - 0.5) * spread * 2, y: y + (Math.random() - 0.5) * spread,
        vx: 0, vy: -0.1, size: 6 + Math.random() * 9, life: 50 + Math.random() * 40, age: -Math.random() * 25,
      });
    }
  }

  // Embers rising from a lump of coal (miss).
  function embers(x, y, n = 22) {
    for (let i = 0; i < n; i++) {
      add({
        kind: 'ember', x: x + (Math.random() - 0.5) * 50, y: y + (Math.random() - 0.5) * 16,
        vx: (Math.random() - 0.5) * 0.5, vy: -(0.5 + Math.random() * 1.2), sway: Math.random() * 6.28,
        size: 1.2 + Math.random() * 2.2, life: 90 + Math.random() * 70, age: -Math.random() * 20,
      });
    }
  }

  const fromEl = (el, fn, ...args) => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    fn(r.left + r.width / 2, r.top + r.height / 2, ...args);
  };

  function drawGlint(x, y, s, a) {
    ctx.globalAlpha = a;
    const g = ctx.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, 'rgba(255,250,230,1)');
    g.addColorStop(1, 'rgba(241,220,160,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, y - s); ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y + s);
    ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y - s);
    ctx.fill();
  }

  function loop() {
    ctx.clearRect(0, 0, w, h);
    for (const f of snow) {
      f.y += f.s; f.d += 0.006; f.x += Math.sin(f.d) * 0.18;
      if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
      ctx.globalAlpha = f.a;
      ctx.fillStyle = '#f4ede0';
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.28); ctx.fill();
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.age++;
      if (p.age < 0) continue;
      if (p.age > p.life || p.y > h + 30) { parts.splice(i, 1); continue; }
      const t = p.age / p.life;
      const fade = Math.min(1, (p.life - p.age) / 40);
      if (p.kind === 'foil') {
        if (p.g) { p.vy += p.g; p.vx *= 0.97; p.vy = Math.min(p.vy, 1.6); }
        p.sway += 0.035; p.rot += p.vr;
        p.x += p.vx + Math.sin(p.sway) * 0.6; p.y += p.vy;
        const flip = Math.cos(p.rot);
        ctx.globalAlpha = fade * 0.95;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.sway * 0.4);
        ctx.fillStyle = Math.abs(flip) > 0.7 ? '#fff6dc' : p.color;
        ctx.fillRect(-p.size / 2, -p.size * 0.32 * Math.abs(flip), p.size, Math.max(0.6, p.size * 0.64 * Math.abs(flip)));
        ctx.restore();
      } else if (p.kind === 'glint') {
        const a = Math.sin(Math.min(1, t) * Math.PI);
        drawGlint(p.x, p.y + p.vy * p.age, p.size * (0.6 + a * 0.6), a);
      } else if (p.kind === 'ember') {
        p.sway += 0.06; p.x += p.vx + Math.sin(p.sway) * 0.35; p.y += p.vy; p.vy *= 0.995;
        ctx.globalAlpha = fade * (0.55 + 0.45 * Math.sin(p.age * 0.3));
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 3);
        g.addColorStop(0, 'rgba(255,190,120,1)');
        g.addColorStop(0.35, 'rgba(200,100,59,.8)');
        g.addColorStop(1, 'rgba(200,100,59,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 3, 0, 6.28); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(loop);
  }

  const clear = () => { parts.length = 0; };

  return { init, flakes, foilBurst, glint, embers, fromEl, clear };
})();
