// The hearth: warm light from a fire just below the screen. No flames, only the glow they throw,
// made of a few overlapping pools of light that swell and dip on their own, the way firelight does.
'use strict';
const Hearth = (() => {
  // smooth random wander between 0 and 1; each seed gives a different, unrelated drift
  const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  const wander = (t, seed) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return hash(i + seed * 57) * (1 - u) + hash(i + 1 + seed * 57) * u; };

  // name, dimmest, how much it swings, slow swell speed, quick flicker speed
  const POOLS = [['base', 0.78, 0.22, 0.5, 2.6], ['left', 0.5, 0.5, 0.7, 3.4], ['mid', 0.5, 0.5, 0.6, 3.1], ['right', 0.5, 0.5, 0.8, 3.7]];
  let els;

  function draw(t) {
    POOLS.forEach(([, low, swing, slow, quick], i) => {
      const k = wander(t * slow, i + 1) * 0.62 + wander(t * quick, i + 11) * 0.38;
      els[i].style.opacity = (low + swing * k).toFixed(3);
      if (i) els[i].style.transform = `scale(${(0.94 + 0.14 * k).toFixed(3)})`;
    });
  }

  function init() {
    const box = document.getElementById('hearth');
    box.innerHTML = POOLS.map(p => `<i class="${p[0]}"></i>`).join('');
    els = [...box.children];
    draw(4);
    if (reduceMotion) return;
    const loop = ms => { draw(ms / 1000); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  return { init };
})();
