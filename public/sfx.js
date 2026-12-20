// Soft synthesized sound: bells, chimes and a low timpani roll. No audio files needed.
'use strict';
const Sfx = {
  ctx: null,
  out: null,
  muted: localStorage.getItem('s2c_muted') === '1',
  init() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        // gentle room reverb so tones sound like a bell, not a beep
        const comp = this.ctx.createDynamicsCompressor();
        const wet = this.ctx.createConvolver();
        const len = this.ctx.sampleRate * 1.8;
        const ir = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
          const d = ir.getChannelData(c);
          for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
        }
        wet.buffer = ir;
        const wetGain = this.ctx.createGain(); wetGain.gain.value = 0.22;
        this.out = this.ctx.createGain(); this.out.gain.value = 0.9;
        this.out.connect(comp);
        this.out.connect(wet).connect(wetGain).connect(comp);
        comp.connect(this.ctx.destination);
      } catch { /* no audio */ }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  toggle() {
    this.muted = !this.muted;
    localStorage.setItem('s2c_muted', this.muted ? '1' : '0');
    return this.muted;
  },
  ok() { return !this.muted && this.ctx; },
  // A bell: a few inharmonic sine partials with a long, soft decay.
  bell(freq, when = 0, vol = 0.12, dur = 1.8) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + when;
    [[1, 1], [2.01, 0.45], [3.02, 0.2], [4.2, 0.1]].forEach(([m, v]) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq * m;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * v, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur / m);
      o.connect(g).connect(this.out);
      o.start(t); o.stop(t + dur + 0.1);
    });
  },
  pad(freqs, when = 0, vol = 0.05, dur = 2.2) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + when;
    freqs.forEach(f => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(), lp = this.ctx.createBiquadFilter();
      o.type = 'triangle'; o.frequency.value = f;
      lp.type = 'lowpass'; lp.frequency.value = 1400;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(lp).connect(g).connect(this.out);
      o.start(t); o.stop(t + dur + 0.1);
    });
  },
  noise(dur, vol, when, freq, q = 0.7, type = 'lowpass') {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + when;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.out);
    src.start(t);
  },

  tick() { this.bell(2093, 0, 0.025, 0.25); },
  lock() { this.bell(1318.5, 0, 0.06, 1.2); this.bell(1975.5, 0.09, 0.04, 1.2); },
  join() { this.bell(1046.5, 0, 0.06, 1.4); this.bell(1568, 0.12, 0.05, 1.4); },
  deal(when = 0) { this.noise(0.5, 0.05, when, 900, 0.5, 'bandpass'); },
  reveal() { this.bell(784, 0, 0.05, 1.2); },
  correct() { [1046.5, 1318.5, 1568].forEach((f, i) => this.bell(f, i * 0.07, 0.07, 2)); },
  miss() { this.noise(0.6, 0.12, 0, 160, 1); this.bell(196, 0.02, 0.06, 1.4); },
  roll(dur = 0.9) {
    if (!this.ok()) return;
    const n = Math.floor(dur / 0.06);
    for (let i = 0; i < n; i++) this.noise(0.12, 0.02 + 0.06 * (i / n), i * 0.06, 110 + (i % 2) * 15, 2);
  },
  fanfare() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this.bell(f, i * 0.13, 0.08, 2.6));
    this.pad([261.63, 329.63, 392], 0.4, 0.045, 3.2);
  },
  sad() { this.pad([220, 261.63, 329.63], 0, 0.04, 2.4); this.bell(440, 0.1, 0.04, 1.6); this.bell(392, 0.5, 0.04, 2); },
  count() { this.bell(2637, 0, 0.012, 0.15); },
  crack(when = 0) { this.noise(0.18, 0.16, when, 2400, 0.9, 'highpass'); this.noise(0.25, 0.08, when + 0.05, 700, 1.2, 'bandpass'); },
  paper() { this.noise(0.7, 0.05, 0, 1400, 0.4, 'bandpass'); },
  stamp() { this.noise(0.35, 0.3, 0, 90, 1.5); this.bell(98, 0, 0.08, 0.9); this.bell(1318.5, 0.18, 0.035, 1.4); },
};
