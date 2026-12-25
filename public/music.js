// Quiet background carols for the TV: a music box over soft strings, made by the browser.
// Each song is rendered to a recording before it plays, so a busy screen can't make it stutter.
// Every tune is a traditional or 19th-century carol in the public domain, arranged here, so there are no audio files.
'use strict';
const Music = (() => {
  // Notes are name+octave, then /beats when it isn't one beat. Bars are split by |. Two chords in a bar are split by a comma.
  const SONGS = [
    { name: 'Silent Night', meter: 3, bpm: 84, shift: 5, pickup: '',
      tune: `G4/1.5 A4/.5 G4|E4/3|G4/1.5 A4/.5 G4|E4/3|D5/2 D5|B4/3|C5/2 C5|G4/3|A4/2 A4|C5/1.5 B4/.5 A4|G4/1.5 A4/.5 G4|E4/3|
        A4/2 A4|C5/1.5 B4/.5 A4|G4/1.5 A4/.5 G4|E4/3|D5/2 D5|F5/1.5 D5/.5 B4|C5/3|E5/3|C5 G4 E4|G4/1.5 F4/.5 D4|C4/3|C4/3`,
      chords: 'C C C C G G C C F F C C F F C C G G C C C G C C' },
    { name: 'The First Noel', meter: 3, bpm: 88, shift: 7, pickup: 'E4/.5 D4/.5',
      tune: `C4/1.5 D4/.5 E4/.5 F4/.5|G4/2 A4/.5 B4/.5|C5 B4 A4|G4/2 A4/.5 B4/.5|C5 B4 A4|G4 A4 B4|C5 G4 F4|E4/2 E4/.5 D4/.5|
        C4/1.5 D4/.5 E4/.5 F4/.5|G4/2 A4/.5 B4/.5|C5 B4 A4|G4/2 A4/.5 B4/.5|C5 B4 A4|G4 A4 B4|C5 G4 F4|E4/2 E4/.5 D4/.5|
        C4/1.5 D4/.5 E4/.5 F4/.5|G4/2 C5/.5 B4/.5|A4/2 A4|G4/3|C5 B4 A4|G4 A4 B4|C5 G4 F4|E4/2`,
      chords: 'C C F C F G C C C C F C F G C C C C F C F G C C' },
    { name: 'Away in a Manger', meter: 3, bpm: 84, shift: 5, pickup: 'C5',
      tune: `C5/1.5 Bb4/.5 A4|A4/1.5 G4/.5 F4|F4 E4 D4|C4/2 C4|C4/1.5 D4/.5 C4|C4 G4 E4|D4 C4 F4|A4/2 C5|
        C5/1.5 Bb4/.5 A4|A4/1.5 G4/.5 F4|F4 E4 D4|C4/2 C4|Bb4/1.5 A4/.5 G4|A4/1.5 G4/.5 F4|G4 D4 E4|F4/2`,
      chords: 'F F Bb F C C F F F F Bb F C F C F' },
    { name: 'O Come, All Ye Faithful', meter: 4, bpm: 88, shift: 3, pickup: 'G4',
      tune: `G4/2 D4 G4|A4/2 D4/2|B4 A4 B4 C5|B4/2 A4 G4|G4/2 F#4 E4|F#4 G4 A4 B4|F#4/2 E4/1.5 D4/.5|D4/4|
        D5/2 C5 B4|C5/2 B4/2|A4 B4 G4 A4|F#4/1.5 E4/.5 D4 G4|G4 F#4 G4 A4|G4/2 D4 B4|B4 A4 B4 C5|B4/2 A4 B4|C5 B4 A4 G4|F#4/2 G4 C5|B4/2 A4/1.5 G4/.5|G4/3`,
      chords: 'G D G G,D Em D D,A D G D,G D,Em D G G G G,D Am D,C G,D G' },
    { name: 'What Child Is This', meter: 3, bpm: 100, shift: 0, pickup: 'A4',
      tune: `C5/2 D5|E5/1.5 F5/.5 E5|D5/2 B4|G4/1.5 A4/.5 B4|C5/2 A4|A4/1.5 G#4/.5 A4|B4/2 G#4|E4/2 A4|
        C5/2 D5|E5/1.5 F5/.5 E5|D5/2 B4|G4/1.5 A4/.5 B4|C5/1.5 B4/.5 A4|G#4/1.5 F#4/.5 G#4|A4/3|A4/3|
        G5/3|G5/1.5 F5/.5 E5|D5/2 B4|G4/1.5 A4/.5 B4|C5/2 A4|A4/1.5 G#4/.5 A4|B4/2 G#4|E4/3|
        G5/3|G5/1.5 F5/.5 E5|D5/2 B4|G4/1.5 A4/.5 B4|C5/1.5 B4/.5 A4|G#4/1.5 F#4/.5 G#4|A4/3|A4/2`,
      chords: 'Am Am G G Am Am E E Am Am G G Am E Am Am C C G G Am Am E E C C G G Am E Am Am' },
    { name: 'O Christmas Tree', meter: 3, bpm: 76, shift: 5, pickup: 'C4',
      tune: `F4/.75 F4/.25 F4/1.5 G4/.5|A4/.75 A4/.25 A4/1.5 A4/.5|G4/.5 A4/.5 Bb4 E4|G4 F4 C4|
        F4/.75 F4/.25 F4/1.5 G4/.5|A4/.75 A4/.25 A4/1.5 A4/.5|G4/.5 A4/.5 Bb4 E4|G4 F4/1.5 C5/.5|
        C5/.5 A4/.5 D5/1.5 C5/.5|C5/.75 Bb4/.25 Bb4/1.5 Bb4/.5|Bb4/.5 G4/.5 C5/1.5 Bb4/.5|Bb4/.75 A4/.25 A4 C4|
        F4/.75 F4/.25 F4/1.5 G4/.5|A4/.75 A4/.25 A4/1.5 A4/.5|G4/.5 A4/.5 Bb4 E4|G4 F4`,
      chords: 'F F C C,F,F F F C C,F,F F Gm C F F F C C,F,F' },
    { name: 'Jingle Bells', meter: 4, bpm: 104, shift: 8, pickup: '',
      tune: `E4 E4 E4/2|E4 E4 E4/2|E4 G4 C4/1.5 D4/.5|E4/4|F4 F4 F4/1.5 F4/.5|F4 E4 E4 E4/.5 E4/.5|E4 D4 D4 E4|D4/2 G4/2|
        E4 E4 E4/2|E4 E4 E4/2|E4 G4 C4/1.5 D4/.5|E4/4|F4 F4 F4/1.5 F4/.5|F4 E4 E4 E4/.5 E4/.5|G4 G4 F4 D4|C4/4`,
      chords: 'C C C C F F,C,C,C G G C C C C F F,C,C,C G C' },
  ];

  const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const pitch = (letter, acc) => STEP[letter] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0);
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const bar = str => str.trim().split(/\s+/).filter(Boolean).map(n => {
    const [, l, a, o, d] = n.match(/^([A-G])([#b]?)(\d)(?:\/([\d.]+))?$/);
    return { midi: pitch(l, a) + 12 * (+o + 1), beats: d ? +d : 1 };
  });
  const chord = c => {
    const [, l, a, min] = c.match(/^([A-G])([#b]?)(m?)$/), root = pitch(l, a);
    return [root, root + (min ? 3 : 4), root + 7];
  };
  const parse = s => ({ ...s, pickup: bar(s.pickup), bars: s.tune.split('|').map(bar), chords: s.chords.split(/\s+/).map(b => b.split(',').map(chord)) });
  const songs = SONGS.map(parse);

  // ---- instruments
  function tone(ctx, out, type, freq, t, peak, attack, dur) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  const box = (ctx, out, m, t, v) => {
    tone(ctx, out, 'sine', hz(m), t, v, 0.012, 2.4);
    tone(ctx, out, 'sine', hz(m + 12), t, v * 0.22, 0.008, 1.3);
    tone(ctx, out, 'sine', hz(m) * 4.02, t, v * 0.05, 0.004, 0.35);
  };
  const harp = (ctx, out, m, t, v) => tone(ctx, out, 'triangle', hz(m), t, v, 0.015, 1.5);
  function strings(ctx, out, notes, t, dur, v) {
    const lp = ctx.createBiquadFilter(), g = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 850;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + Math.min(0.6, dur * 0.4));
    g.gain.setValueAtTime(v, t + dur * 0.8);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.6);
    lp.connect(g).connect(out);
    for (const m of notes) for (const cents of [-5, 5]) {
      const o = ctx.createOscillator();
      o.type = 'triangle'; o.frequency.value = hz(m); o.detune.value = cents;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.7);
    }
  }

  // A chord tone placed at or above `low`.
  const place = (pc, low) => low + ((pc - low) % 12 + 12) % 12;

  // One bar of a song at time t. The last bar slows a touch and the second verse adds a soft low harmony.
  function playBar(ctx, out, s, i, verse, t) {
    const beat = 60 / s.bpm;
    let at = t;
    for (const n of s.bars[i]) {
      box(ctx, out, n.midi + s.shift, at, 0.1);
      if (verse && n.beats >= 1) box(ctx, out, n.midi + s.shift - 12, at, 0.03);
      at += n.beats * beat;
    }
    const parts = s.chords[i], span = s.meter / parts.length;
    parts.forEach((c, k) => {
      const t0 = t + k * span * beat, tones = c.map(p => p + s.shift);
      strings(ctx, out, [place(tones[0], 41), ...tones.map(p => place(p, 52))], t0, span * beat, 0.02);
      for (let b = 0; b < span; b++) harp(ctx, out, place(tones[[0, 1, 2, 1][b % 4]], b % 4 ? 55 : 43), t0 + b * beat, 0.026);
    });
  }
  function playPickup(ctx, out, s, t) { // ends exactly at t
    const beat = 60 / s.bpm;
    let at = t - s.pickup.reduce((a, n) => a + n.beats, 0) * beat;
    for (const n of s.pickup) { box(ctx, out, n.midi + s.shift, at, 0.1); at += n.beats * beat; }
  }

  // ---- recording: a whole song, both verses, with the room reverb baked in
  const GAP = 2.5, TAIL = 3;
  const beatsIn = notes => notes.reduce((a, n) => a + n.beats, 0);
  function room(ctx) {
    const out = ctx.createGain(), comp = ctx.createDynamicsCompressor(), wet = ctx.createConvolver(), wetGain = ctx.createGain();
    const len = Math.floor(ctx.sampleRate * 1.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    wet.buffer = ir; wetGain.gain.value = 0.22; out.gain.value = 0.9;
    out.connect(comp); out.connect(wet).connect(wetGain).connect(comp);
    comp.connect(ctx.destination);
    return out;
  }
  async function record(song, rate) {
    const barLen = song.meter * 60 / song.bpm, lead = beatsIn(song.pickup) * 60 / song.bpm + 0.1;
    const verse = song.bars.length * barLen, total = lead + 2 * verse + TAIL;
    const ctx = new OfflineAudioContext(2, Math.ceil(total * rate), rate), out = room(ctx);
    const write = n => { // bar n of the two verses
      const v = Math.floor(n / song.bars.length), i = n % song.bars.length;
      if (i === 0 && song.pickup.length && !v) playPickup(ctx, out, song, lead);
      if (i === song.bars.length - 1 && !v && song.pickup.length) playPickup(ctx, out, song, lead + verse);
      playBar(ctx, out, song, i, v, lead + n * barLen);
    };
    // hand over a bar at a time, so the browser never holds thousands of notes at once
    write(0);
    for (let n = 1; n < 2 * song.bars.length; n++) {
      ctx.suspend(lead + (n - 1) * barLen).then(() => { write(n); ctx.resume(); });
    }
    return ctx.startRendering();
  }

  // ---- the player: its own audio output with a roomy buffer, since music doesn't need to react instantly
  const LEVELS = [['off', 0], ['soft', 0.5], ['louder', 1]];
  let level = Math.min(2, Math.max(0, parseInt(localStorage.getItem('s2c_music') ?? '1', 10) || 0));
  let ctx = null, bus = null, queue = [], last = null, cur = null, ducked = false, napTimer = null;

  const target = () => Sfx.muted ? 0 : LEVELS[level][1] * (ducked ? 0.45 : 1);
  function pick() {
    if (!queue.length) {
      queue = songs.slice();
      for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
      if (queue[0] === last) queue.push(queue.shift());
    }
    return last = queue.shift();
  }
  async function playFrom(ready) {
    const { song, buffer } = await ready;
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.connect(bus);
    cur = { song, at: ctx.currentTime + 0.1, length: buffer.duration };
    src.start(cur.at);
    const following = prepare();
    src.onended = () => { src.disconnect(); src.buffer = null; setTimeout(() => playFrom(following), (GAP - 1) * 1000); };
  }
  const prepare = () => { const song = pick(); return record(song, ctx.sampleRate).then(buffer => ({ song, buffer })); };
  function sync(fade = 0.8) {
    const v = target();
    clearTimeout(napTimer);
    if (!ctx) {
      if (!v) return;
      try { ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }); } catch { return; }
      bus = ctx.createGain(); bus.gain.value = 0; bus.connect(ctx.destination);
      playFrom(prepare());
    }
    if (v) ctx.resume();
    else napTimer = setTimeout(() => ctx.suspend(), fade * 1000 + 500); // off: pause, and pick up from the same spot later
    bus.gain.setTargetAtTime(v, ctx.currentTime, fade / 3);
  }

  return {
    songs, record,
    start() { sync(3); },
    refresh() { sync(0.5); },
    duck(on) { if (on !== ducked) { ducked = on; sync(1.2); } },
    cycle() { level = (level + 1) % 3; localStorage.setItem('s2c_music', level); sync(0.5); return LEVELS[level][0]; },
    get level() { return LEVELS[level][0]; },
    get now() { return cur && { name: cur.song.name, at: ctx.currentTime - cur.at, length: cur.length, state: ctx.state, gain: bus.gain.value, buffer: ctx.baseLatency }; },
  };
})();
