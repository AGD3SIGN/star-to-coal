// TV screen: lobby, rounds, the reveal, standings and the finale.
'use strict';

const app = document.getElementById('app');
const hostbar = document.getElementById('hostbar');
const momentEl = document.getElementById('moment');
let S = null;
let screenKey = '';
let runId = 0;
const seenLocked = new Set();
const seenPlayers = new Set();

const P = id => S.players.find(p => p.id === id);
const isCoop = () => S.settings.mode === 'coop';
const alive = id => id === runId;

// Paper and velvet grain as small bitmaps.
function bakeGrain(name, size, rgb, alpha) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data.set(rgb, i);
    img.data[i + 3] = Math.random() * alpha * 255;
  }
  g.putImageData(img, 0, 0);
  document.documentElement.style.setProperty(name, `url(${c.toDataURL()})`);
}
bakeGrain('--grain-ink', 128, [115, 97, 71], 0.07);
bakeGrain('--grain-light', 160, [255, 255, 255], 0.05);
const $ = id => document.getElementById(id);

const STAR_MARK = `<svg class="mark" viewBox="0 0 40 40" aria-hidden="true"><path d="${starPath(20, 21, 18)}" fill="url(#seal1)"/></svg>`;
const ORNAMENT = `<svg class="ornament" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1 L12 8 L19 10 L12 12 L10 19 L8 12 L1 10 L8 8 Z" fill="#c9a55a"/></svg>`;
const ICON_SOUND = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>`;
const ICON_MUTED = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>`;
const ICON_NOTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M9 18V5.5l10-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>';
const ICON_MUSIC = { off: ICON_NOTE + '<path d="M3 3l18 18"/></svg>', soft: ICON_NOTE + '</svg>', louder: ICON_NOTE + '<path d="M21.5 8.5a4 4 0 0 1 0 5"/></svg>' };
const ICON_FULL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>`;

$('splashMark').innerHTML = wordmark();
$('splash')?.addEventListener('click', () => {
  Sfx.init();
  Music.start();
  $('splash')?.remove();
  fullscreen();
});

function fullscreen() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
}

addEventListener('keydown', e => {
  if (e.target.closest('input, select') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.repeat) { if (e.key === ' ' || e.key === 'Enter') e.preventDefault(); return; } // a held key counts once
  if (e.key === 'f' || e.key === 'F') { document.fullscreenElement ? document.exitFullscreen() : fullscreen(); }
  else if (e.key === 'm' || e.key === 'M') { toast(Sfx.toggle() ? 'Sound off' : 'Sound on'); Music.refresh(); renderHostbar(); }
  else if (e.key === 'n' || e.key === 'N') cycleMusic();
  else if (e.key === 'h' || e.key === 'H') { if (S?.hostCode) toast(`Host code: ${S.hostCode}`, 8000); }
  else if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    if ($('splash')) return $('splash').click();
    const primary = hostbar.querySelector('.btn.primary:not(:disabled)') || (S?.phase === 'lobby' && $('startBtn'));
    if (primary && !primary.disabled) primary.click();
  }
});

function cycleMusic() {
  Sfx.init();
  const now = Music.cycle();
  toast(Sfx.muted && now !== 'off' ? `Music ${now}, but all sound is off. Press M to turn it on` : `Music ${now}`);
  renderHostbar();
}

async function moment(big, sub = '', ms = 2600) {
  momentEl.innerHTML = `<div class="big foil-text">${big}</div>${sub ? `<div class="sub">${sub}</div>` : ''}`;
  momentEl.classList.add('show');
  await sleep(ms);
  momentEl.classList.remove('show');
  await sleep(600);
}

function setHeadline(eyebrow, h1) {
  const el = $('headline');
  if (!el) return;
  el.classList.remove('in');
  void el.offsetWidth;
  el.innerHTML = `<div class="eyebrow">${eyebrow}</div><h1>${h1}</h1>`;
  el.classList.add('in');
}

function countUp(el, from, to, dur = 1100, tick = false) {
  if (!el) return;
  const start = performance.now();
  let last = from;
  const step = now => {
    const t = Math.min(1, (now - start) / dur);
    const v = Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3)));
    if (v !== last && tick) Sfx.count();
    last = v;
    el.textContent = v;
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const cardClass = text => text.length > 34 ? 'xlong' : text.length > 20 ? 'long' : '';
const WI_TAG = '<span class="wi-tag">Write-in<b>+2</b></span>';
const cardHTML = (t, extra = '') => t.writeIn
  ? `<div class="card writein ${cardClass(t.text)}">${ORNAMENT}${WI_TAG}<span class="txt">${esc(t.text)}</span>${extra}</div>`
  : `<div class="card ${cardClass(t.text)}">${ORNAMENT}<span class="txt">${esc(t.text)}</span>${extra}</div>`;
const names = (list, max = 3) => {
  const n = list.map(x => esc(P(x.id)?.name || '')).filter(Boolean);
  if (n.length <= max) return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0] || '';
  return n.slice(0, max).join(', ') + ` and ${n.length - max} more`;
};

// ---------------------------------------------------------------- render loop

function render() {
  renderHostbar();
  Music.duck(S.phase === 'reveal'); // leave room for the drumroll and bells
  if (S.phase === 'lobby' || S.phase === 'final') { dealtRound = 0; shownCards.clear(); }
  let key = S.phase;
  if (S.phase === 'round') key += ':' + S.roundNum + ':' + S.round.topics.map(t => t.id).join(',');
  if (S.phase === 'reveal' || S.phase === 'leaderboard') key += ':' + S.roundNum;
  if (key !== screenKey) {
    screenKey = key;
    const id = ++runId;
    momentEl.classList.remove('show');
    FX.clear();
    ({ lobby: buildLobby, round: buildRound, reveal: buildReveal, leaderboard: buildBoard, final: buildFinal })[S.phase](id);
  } else {
    ({ lobby: updateLobby, round: updateRound })[S.phase]?.();
  }
}

let hostbarHTML = '';
function renderHostbar() {
  const r = S.round;
  const b = [];
  if (S.phase === 'round') {
    b.push(`<button class="btn" data-act="skipRanker">Skip Ranker</button>`);
    b.push(`<button class="btn primary" data-act="reveal" ${r.rankerLocked ? '' : 'disabled'}>Reveal</button>`);
  } else if (S.phase === 'reveal') {
    b.push(`<button class="btn primary" data-act="next">Standings</button>`);
  } else if (S.phase === 'leaderboard') {
    b.push(`<button class="btn" data-act="endGame">End game</button>`);
    b.push(`<button class="btn primary" data-act="next">${nextLabel()}</button>`);
  } else if (S.phase === 'final') {
    b.push(`<button class="btn primary" data-act="playAgain">Play again</button>`);
  }
  b.push(`<button class="btn icon" data-act="music" aria-label="Music: ${Music.level}" title="Music: ${Music.level} (N)">${ICON_MUSIC[Music.level]}</button>`);
  b.push(`<button class="btn icon" data-act="mute" aria-label="${Sfx.muted ? 'Turn sound on' : 'Turn sound off'}" title="Sound (M)">${Sfx.muted ? ICON_MUTED : ICON_SOUND}</button>`);
  b.push(`<button class="btn icon" data-act="full" aria-label="Full screen" title="Full screen (F)">${ICON_FULL}</button>`);
  const html = b.join('');
  if (html !== hostbarHTML) hostbar.innerHTML = hostbarHTML = html; // replacing a button mid-click would lose the click
}

hostbar.addEventListener('click', e => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  btn.blur(); // so Space keeps meaning "next"
  Sfx.init();
  const act = btn.dataset.act;
  if (act === 'mute') { Sfx.toggle(); Music.refresh(); renderHostbar(); return; }
  if (act === 'music') { cycleMusic(); return; }
  if (act === 'full') { document.fullscreenElement ? document.exitFullscreen() : fullscreen(); return; }
  if (act === 'reveal' && !readyToReveal(S)) return;
  if (act === 'endGame' && !confirm('End the game now and show the final results?')) return;
  if (act === 'skipRanker' && !confirm(`Skip ${P(S.round.rankerId)?.name} for now? If others still have to rank, they'll be asked again at the end of this round.`)) return;
  hostAct(act);
});

// ---------------------------------------------------------------- lobby

function buildLobby() {
  app.innerHTML = `
  <section class="screen lobby">
    <div class="lobby-left">
      <div>
        <div class="eyebrow">A Christmas parlour game</div>
        ${wordmark()}
      </div>
      <div class="invite">
        <div class="qr" id="qr"></div>
        <div>
          <div class="eyebrow">Join from your phone</div>
          <div class="url" id="joinUrl"></div>
          <div class="hint">Scan the code with your camera, or type the address.<br>Your phone must be on the same Wi-Fi as this computer.</div>
        </div>
      </div>
      <div>
        <div class="settings" id="settings"></div>
        <p class="blurb" id="blurb"></p>
      </div>
      <div class="begin">
        <button class="btn primary" id="startBtn">Begin the game</button>
        <span class="note" id="startNote"></span>
      </div>
    </div>
    <div class="lobby-right">
      <div class="guest-head"><h2>The guest list</h2><span class="eyebrow" id="pcount"></span></div>
      <div class="tree" id="guests">
        <svg class="tree-star" viewBox="0 0 40 40" aria-hidden="true"><path d="${starPath(20, 21, 19)}" fill="url(#seal1)"/></svg></div>
    </div>
  </section>`;
  $('startBtn').onclick = () => { Sfx.init(); Net.send('start'); };
  $('settings').addEventListener('click', e => {
    const row = e.target.closest('[data-key]');
    if (!row) return;
    Sfx.init(); Sfx.tick();
    const key = row.dataset.key;
    const opts = SETTING_OPTS[key];
    const idx = opts.findIndex(o => o[0] === S.settings[key]);
    Net.send('settings', { key, value: opts[(idx + 1) % opts.length][0] });
  });
  $('guests').addEventListener('click', e => {
    const el = e.target.closest('.orn[data-id]');
    if (!el) return;
    const p = P(el.dataset.id);
    if (p && confirm(`Remove ${p.name} from the game?`)) Net.send('kick', { target: p.id });
  });
  seenPlayers.clear();
  S.players.forEach(p => seenPlayers.add(p.id)); // no arrival chimes for people already here
  updateLobby();
}

function updateLobby() {
  const s = S.settings;
  const row = (key, label) => `<button class="setting" data-key="${key}"><span class="eyebrow">${label}</span><span class="val">${settingLabel(key, s[key])}</span><span class="chg">Change</span></button>`;
  const rows = row('mode', 'Play') + row('rounds', 'Length') + row('deck', 'Topics') + row('timer', 'Timer');
  const box = $('settings');
  if (box.dataset.h !== rows) { box.dataset.h = rows; box.innerHTML = rows; }
  if ($('qr').dataset.url !== S.joinUrl) { // drawn again if the computer's address changes
    const url = S.joinUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
    $('qr').dataset.url = S.joinUrl;
    $('joinUrl').textContent = url;
    try { $('qr').innerHTML = QR.svg(S.joinUrl, { dark: '#1e1a15', light: '#f2e8d5' }); } catch { $('qr').textContent = url; }
  }
  $('blurb').textContent = MODE_BLURB[s.mode];

  const n = S.players.length;
  $('pcount').textContent = n ? `${n} ${n === 1 ? 'guest' : 'guests'}` : '';
  $('startBtn').disabled = n < 2;
  $('startNote').textContent = n < 2 ? 'Two or more players needed' : lengthNote();

  paintTree();
}

// The guest list is a Christmas tree: each guest hangs on it as a glass ornament.
// Row r has r + 1 places. The tree always looks evenly dressed because each new guest takes the place
// farthest from everyone already there; when it's full, a row is added and the ornaments shrink to suit.
function treeLayout(n, t) {
  let k = 4;
  while (k * (k + 1) / 2 < n) k++;
  const H = t.base - t.top, first = t.top + H * 0.13, last = t.base - H * (k <= 4 ? 0.17 : 0.13);
  const step = (last - first) / (k - 1);
  const slots = [];
  for (let r = 0; r < k; r++) {
    const y = first + r * step, dx = r ? 2 * t.widthAt(y + step * 0.45) * 0.8 / r : 0;
    for (let j = 0; j <= r; j++) slots.push({ x: t.cx + (j - r / 2) * Math.min(dx, t.half * 0.62), y: y + (r > 1 ? Math.sin(Math.PI * j / r) * step * 0.16 : 0) });
  }
  const order = [slots.splice(4, 1)[0]]; // the middle of the third row
  while (slots.length) {
    let best = 0, far = -1;
    slots.forEach((s, i) => { const d = Math.min(...order.map(o => Math.hypot(o.x - s.x, o.y - s.y))); if (d > far + 0.01) { far = d; best = i; } });
    order.push(slots.splice(best, 1)[0]);
  }
  return { slots: order, size: Math.min(step / 4, t.half * 0.1) };
}

function paintTree() {
  const box = $('guests');
  const n = S.players.length;
  const t = FirTree.mount(box);
  if (!t) return;
  const { slots, size } = treeLayout(n, t);
  box.style.setProperty('--orn', size.toFixed(2) + 'px');
  box.style.setProperty('--sprig', `url(${FirTree.sprig()})`);
  const star = box.querySelector('.tree-star');
  star.style.top = t.top + 'px';

  const ids = new Set(S.players.map(p => p.id));
  box.querySelectorAll('.orn[data-id]').forEach(el => { if (!ids.has(el.dataset.id)) el.remove(); });
  S.players.forEach((p, idx) => {
    const sl = slots[idx];
    let el = box.querySelector(`.orn[data-id="${p.id}"]`);
    if (!el) {
      el = document.createElement('div');
      el.className = 'orn';
      el.dataset.id = p.id;
      el.style.setProperty('--sw', (3.2 + (idx * 0.37) % 1.6).toFixed(2) + 's');
      el.style.setProperty('--sd', (-(idx * 0.53) % 3).toFixed(2) + 's');
      box.appendChild(el);
      if (!seenPlayers.has(p.id)) {
        seenPlayers.add(p.id);
        el.classList.add('new');
        Sfx.join();
        setTimeout(() => FX.fromEl(el.querySelector('.mono'), FX.glint, 4, 36), 700);
      }
    }
    el.style.left = sl.x.toFixed(1) + 'px';
    el.style.top = sl.y.toFixed(1) + 'px';
    el.style.zIndex = 1000 - Math.round(sl.y); // higher ones in front, so a name tag is never covered by the sprig below it
    el.classList.toggle('off', !p.online);
    el.title = (S.vip === p.id ? 'Host phone. ' : '') + `Click to remove ${p.name}`;
    const html = `<span class="sprig"></span><span class="bob"><span class="thread"></span><span class="cap"></span>${avatarHTML(p)}${S.vip === p.id ? `<svg class="host-mark" viewBox="0 0 40 40"><path d="${starPath(20, 21, 18)}" fill="url(#seal1)"/></svg>` : ''}<span class="nm">${esc(p.name)}</span></span>`;
    if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
  });
  box.classList.toggle('bare', !n);
}

addEventListener('resize', () => { if (S?.phase === 'lobby' && $('guests')) paintTree(); });

// ---------------------------------------------------------------- round

let timerInt = null;

function topbar(right = '') {
  const rk = P(S.round?.rankerId || S.reveal?.rankerId);
  return `<div class="topbar">
    <div class="roundno">Round<b>${S.cycle}</b>of ${S.cycles}<div class="turnno">Turn ${S.turn} of ${S.turns}</div></div>
    <div class="ranker">${avatarHTML(rk, 'lg')}<div><div class="eyebrow">Ranked by</div><div class="rname">${esc(rk?.name || '')}</div></div><span class="state" id="rstate"></span></div>
    <div class="right">${right}</div>
  </div>`;
}

let dealtRound = 0;
let dealDone = false;          // the five cards have landed on the table
const shownCards = new Set();  // ids of cards already turned face up
const CARD_BACK = `<div class="back"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="${starPath(20, 21, 17)}" fill="url(#seal1)"/></svg></div>`;
const tableCard = (t, cls, style = '') =>
  `<div class="card ${cls} ${shownCards.has(t.id) && !t.hidden ? '' : 'facedown'}" data-card="${t.id}" ${style}>${ORNAMENT}<span class="txt"></span>${CARD_BACK}</div>`;
const facesHidden = r => r.topics.some(t => t.hidden);

function fillCard(el, t) {
  el.classList.remove('long', 'xlong');
  const c = cardClass(t.text);
  if (c) el.classList.add(c);
  el.classList.toggle('writein', !!t.writeIn);
  if (t.writeIn && !el.querySelector('.wi-tag')) el.insertAdjacentHTML('beforeend', WI_TAG);
  el.querySelector('.txt').textContent = t.text;
}

// Once the cards have landed: if one is a write-in that isn't written yet they all stay face down, otherwise they turn over.
function settleCards() {
  const r = S.round;
  if (S.phase !== 'round' || !dealDone) return;
  const hidden = facesHidden(r), name = esc(P(r.rankerId)?.name || 'The Ranker');
  const screen = document.querySelector('.screen.round');
  if (!screen) return;
  if (screen.classList.contains('waiting') !== hidden) {
    screen.classList.toggle('waiting', hidden);
    $('roundHead').innerHTML = hidden ? writingHead(name) : rankHead(name);
    if (hidden) Sfx.paper();
  }
  if (hidden) return;
  let k = 0;
  for (const t of r.topics) {
    const el = screen.querySelector(`[data-card="${t.id}"]`);
    if (!el || !el.classList.contains('facedown') || el.dataset.turning) continue;
    shownCards.add(t.id);
    el.dataset.turning = '1';
    turnOver(el, t, k++ * 90);
  }
}

// One continuous turn: the face is already printed underneath, and the back drops away exactly when the card is edge-on.
async function turnOver(el, t, delay) {
  const show = () => { el.classList.remove('facedown'); delete el.dataset.turning; };
  fillCard(el, t);
  if (reduceMotion) return show();
  const opt = { duration: 600, delay, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'both' };
  const p = 'perspective(1200px) ';
  const turn = el.animate([
    { transform: p + 'rotateY(0deg) scale(1)' },
    { transform: p + 'rotateY(90deg) scale(1.05)', offset: 0.5 },
    { transform: p + 'rotateY(-90deg) scale(1.05)', offset: 0.5 },
    { transform: p + 'rotateY(0deg) scale(1)' },
  ], opt);
  const back = el.querySelector('.back').animate([
    { opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 },
  ], opt);
  Sfx.deal(delay / 1000 + 0.12);
  await ended(turn, delay + 600);
  const now = S.round?.topics.find(x => x.id === t.id); // the Ranker may have edited it mid-turn
  if (now && !now.hidden) fillCard(el, now);
  show();
  turn.cancel(); back.cancel();
  if (t.writeIn && el.isConnected) FX.fromEl(el, FX.glint, 6, 90);
}

// Resolves when an animation ends, or shortly after it should have if the page is in the background.
const ended = (anim, ms) => Promise.race([anim.finished.catch(() => {}), sleep(ms + 300)]);
const nextFrame = () => Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), sleep(120)]);

const rankHead = name => `<h1>How would <em>${name}</em> rank these?</h1><span class="eyebrow">From the star to the coal</span>`;
const writingHead = name => `<h1><em>${name}</em> drew a write-in card</h1><span class="eyebrow">The cards turn over once it's written</span>`;

function buildRound(id) {
  const r = S.round, rk = P(r.rankerId);
  const fresh = dealtRound !== S.roundNum; // a swap re-deals without the envelope
  dealtRound = S.roundNum;
  seenLocked.clear();
  r.lockedIds.forEach(id => seenLocked.add(id));
  app.innerHTML = `
  <section class="screen round">
    ${topbar('<div class="timer" id="timer"></div>')}
    <div class="headline" id="roundHead">${rankHead(esc(rk?.name || 'the Ranker'))}</div>
    <div class="cards">
      ${r.topics.map((t, i) => fresh ? tableCard(t, 'held') : tableCard(t, shownCards.has(t.id) ? '' : 'deal', `style="--d:${i * 60}ms"`)).join('')}
      ${fresh ? `<div class="envelope rear"><div class="env-back"></div><div class="env-flap"></div></div>
      <div class="envelope fore"><div class="env-front"></div><div class="env-flap"></div><div class="env-wax l">${waxSeal()}</div><div class="env-wax r">${waxSeal()}</div></div>` : ''}
    </div>
    <div class="guessers">
      <div class="head"><span class="eyebrow">Guesses</span><span class="count" id="lockcount"></span><span class="hint">Make your guess in secret on your phone</span></div>
      <div class="lockrow" id="lockrow"></div>
    </div>
  </section>`;
  clearInterval(timerInt);
  timerInt = setInterval(updateTimer, 250);
  r.topics.forEach(t => { if (!t.hidden && shownCards.has(t.id)) fillCard(app.querySelector(`[data-card="${t.id}"]`), t); });
  dealDone = false;
  updateRound(true);
  (fresh ? openEnvelope(id) : (Sfx.deal(), sleep(700))).then(() => {
    if (!alive(id)) return;
    dealDone = true;
    updateRound(true);
  });
}

// Each round arrives in a sealed envelope. The whole opening is laid out up front as overlapping transform and
// opacity animations, so the browser can run it start to finish without this script touching it again.
// The envelope is two layers, and the cards rise between them: out of the pocket, then along a curve to their places.
async function openEnvelope(id) {
  const table = document.querySelector('.round .cards');
  const rear = table.querySelector('.rear'), fore = table.querySelector('.fore');
  const cards = [...table.querySelectorAll('.card.held')];
  const clean = () => { rear.remove(); fore.remove(); cards.forEach(c => c.classList.remove('held')); table.classList.remove('dealing'); };
  if (reduceMotion) return clean();
  table.classList.add('dealing');

  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const box = table.getBoundingClientRect();
  const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
  const slots = cards.map(c => { const r = c.getBoundingClientRect(); return [cx - (r.left + r.width / 2), cy - (r.top + r.height / 2)]; });
  await nextFrame(); // let the new screen paint before anything moves
  if (!alive(id)) return;

  const GLIDE = 'cubic-bezier(.22,.8,.3,1)', SWING = 'cubic-bezier(.45,0,.55,1)';
  const go = (el, frames, delay, duration, easing = 'linear') => el.animate(frames, { delay, duration, easing, fill: 'both' });

  // 1. the envelope glides in, and later sinks away while the cards are in the air
  for (const part of [rear, fore]) {
    go(part, [{ opacity: 0, transform: 'translate3d(0,4rem,0) scale(.94)' }, { opacity: 1, transform: 'translate3d(0,0,0) scale(1)' }], 0, 600, GLIDE);
    // it drops straight down, solid the whole way, and only fades once it is completely below the cards
    part.animate([{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(0,44rem,0)' }], { delay: 900, duration: 900, easing: 'cubic-bezier(.333,0,.667,.333)', fill: 'forwards' });
    part.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 1665, duration: 130, fill: 'forwards' });
  }
  const title = go($('roundHead'), [{ opacity: 0, transform: 'translate3d(0,.8rem,0)' }, { opacity: 1, transform: 'translate3d(0,0,0)' }], 1780, 600, GLIDE);
  // 2. the wax parts down the middle
  for (const [half, dir] of [[fore.querySelector('.l'), -1], [fore.querySelector('.r'), 1]]) {
    go(half, [{ transform: 'translate3d(0,0,0) rotate(0deg)', opacity: 1 }, { transform: `translate3d(${dir * 2.4}rem,2.2rem,0) rotate(${dir * 24}deg)`, opacity: 0 }], 430, 480, 'cubic-bezier(.3,0,.5,1)');
  }
  // 3. the flap swings up; past halfway it belongs to the layer behind the cards
  const swing = ['rotateX(0deg)', 'rotateX(90deg)', 'rotateX(90deg)', 'rotateX(180deg)'];
  const flap = (el, before, after) => go(el, swing.map((transform, i) => ({ transform, opacity: i < 2 ? before : after, offset: [0, 0.5, 0.5, 1][i] })), 540, 520, SWING);
  flap(fore.querySelector('.env-flap'), 1, 0);
  flap(rear.querySelector('.env-flap'), 0, 1);
  // 4. the cards
  const FROM = 800, STAGGER = 55, FLIGHT = 1180;
  const flights = cards.map((c, i) => {
    go(c, [{ opacity: 0 }, { opacity: 1 }], 610, 1); // in the pocket once the envelope is solid
    return go(c, flightPath(...slots[i], i - (cards.length - 1) / 2, rem), FROM + i * STAGGER, FLIGHT);
  });

  Sfx.paper();
  Sfx.crack(0.43);
  cards.forEach((_, i) => Sfx.deal((FROM + i * STAGGER) / 1000 + 0.1));

  await ended(flights[flights.length - 1], FROM + (cards.length - 1) * STAGGER + FLIGHT);
  if (!alive(id)) return;
  clean();
  cards.forEach(c => c.getAnimations().forEach(a => a.cancel()));
  ended(title, 400).then(() => title.cancel());
}

// A card's way out: straight up from the pocket first, and sideways only once the envelope has dropped clear of it,
// so a card never slides through the envelope's sides. Every part starts and stops at zero speed.
function flightPath(dx, dy, side, rem) {
  const N = 48;
  const smooth = (from, t) => { const k = Math.max(0, (t - from) / (1 - from)); return k * k * k * (k * (6 * k - 15) + 10); };
  return Array.from({ length: N + 1 }, (_, k) => {
    const t = k / N, out = smooth(0.28, t), down = smooth(0, t);
    const rise = 8 * rem * Math.sin(Math.PI * Math.pow(t, 0.8)) ** 2;
    const x = dx * (1 - out), y = (dy + 1.5 * rem) * (1 - down) - rise;
    const scale = 0.56 + 0.44 * smooth(0.1, t), tilt = side * 4 * Math.sin(Math.PI * out);
    return { offset: t, transform: `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${tilt.toFixed(2)}deg) scale(${scale.toFixed(4)})` };
  });
}

// When the Ranker locks in, a wax seal stamps down over the cards, then shrinks to sit beside their name.
async function stampSeal() {
  const screen = document.querySelector('.round');
  const st = $('rstate');
  if (!screen || !st) return;
  const el = document.createElement('div');
  el.className = 'stamp';
  el.innerHTML = `${waxSeal()}<div class="eyebrow">Ranking sealed</div>`;
  screen.appendChild(el);
  const seal = el.querySelector('.wax');
  if (reduceMotion) { setTimeout(() => el.remove(), 1200); return; }
  seal.animate([
    { transform: 'translateY(-3rem) scale(2.6) rotate(-14deg)', opacity: 0, filter: 'blur(3px)' },
    { transform: 'scale(0.92) rotate(2deg)', opacity: 1, filter: 'none', offset: 0.75 },
    { transform: 'scale(1) rotate(0)', opacity: 1 },
  ], { duration: 420, easing: 'cubic-bezier(.5,0,.75,0)' });
  await sleep(330);
  Sfx.stamp();
  FX.fromEl(seal, FX.glint, 6, 80);
  document.querySelector('.round .cards')?.animate(
    [{ transform: 'translateY(0)' }, { transform: 'translateY(5px)' }, { transform: 'translateY(-2px)' }, { transform: 'none' }],
    { duration: 300 });
  await sleep(1300);
  const a = seal.getBoundingClientRect(), b = st.getBoundingClientRect();
  const dx = b.left - (a.left + a.width / 2) + 14, dy = b.top + b.height / 2 - (a.top + a.height / 2);
  el.querySelector('.eyebrow').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
  await seal.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(0.16)`, opacity: 0.9 }],
    { duration: 750, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'forwards' }).finished.catch(() => {});
  el.remove();
  st.classList.add('sealed-in');
}

// Everyone awake has guessed, so say who the game is still waiting for.
function missedGuess() {
  const r = S.round, left = S.players.filter(p => p.id !== r.rankerId && !r.lockedIds.includes(p.id));
  return r.rankerLocked && left.length && left.every(p => !p.online) ? `Waiting for ${left.length > 3 ? `${left.length} people` : left.map(p => p.name).join(' and ')} to wake their phone and guess` : '';
}

function updateRound(quiet = false) {
  const r = S.round;
  const st = $('rstate');
  const wasLocked = st.classList.contains('locked');
  if (r.rankerLocked !== wasLocked || quiet) {
    st.className = 'state' + (r.rankerLocked ? ' locked' + (quiet ? ' sealed-in' : '') : '');
    st.innerHTML = r.rankerLocked ? `${waxSeal('mini')}<span>has ranked</span>` : 'is ranking…';
    if (r.rankerLocked && !quiet) stampSeal();
  }

  settleCards();
  const writing = dealDone && facesHidden(r);
  if (!r.rankerLocked) st.textContent = P(r.rankerId)?.online === false ? 'wake your phone, it\'s your turn' : writing ? 'is writing…' : 'is ranking…';
  // an edit to a write-in that is already face up inks in where it lies
  const wiT = r.topics.find(t => t.writeIn && !t.hidden);
  const wiEl = wiT && document.querySelector(`.round [data-card="${wiT.id}"]:not(.facedown)`);
  if (wiEl && wiEl.querySelector('.txt').textContent !== wiT.text) {
    const txt = wiEl.querySelector('.txt');
    fillCard(wiEl, wiT);
    txt.classList.remove('inked'); void txt.offsetWidth; txt.classList.add('inked');
    Sfx.paper();
  }
  const hint = document.querySelector('.guessers .hint');
  if (hint) hint.textContent = writing
    ? `Waiting for ${P(r.rankerId)?.name || 'the Ranker'} to write the card`
    : missedGuess() || 'Make your guess in secret on your phone';

  const guessers = S.players.filter(p => p.id !== r.rankerId);
  const locked = new Set(r.lockedIds);
  $('lockcount').textContent = `${guessers.filter(p => locked.has(p.id)).length} of ${guessers.length}`;
  const row = $('lockrow');
  // keep elements so transitions play
  const ids = new Set(guessers.map(p => p.id));
  row.querySelectorAll('[data-id]').forEach(el => { if (!ids.has(el.dataset.id)) el.remove(); });
  for (const p of guessers) {
    let el = row.querySelector(`[data-id="${p.id}"]`);
    if (!el) {
      el = document.createElement('div');
      el.className = 'lk';
      el.dataset.id = p.id;
      el.innerHTML = `${avatarHTML(p)}<span class="nm">${esc(p.name)}</span>`;
      row.appendChild(el);
    }
    el.classList.toggle('on', locked.has(p.id));
  }
  for (const id of locked) {
    if (seenLocked.has(id)) continue;
    seenLocked.add(id);
    Sfx.lock();
    FX.fromEl(row.querySelector(`[data-id="${id}"] .mono`), FX.glint, 2, 20);
  }
  for (const id of [...seenLocked]) if (!locked.has(id)) seenLocked.delete(id);
  updateTimer();
}

function updateTimer() {
  const el = $('timer');
  if (!el || S.phase !== 'round') { clearInterval(timerInt); return; }
  const dl = S.round.deadline;
  if (!dl) { el.textContent = ''; el.classList.remove('hurry'); return; }
  const left = Math.max(0, Math.ceil((dl - Net.now()) / 1000));
  const txt = `0:${String(left).padStart(2, '0')}`.replace(/^0:(\d\d\d)/, '$1');
  if (el.textContent !== txt && left <= 5 && left > 0) Sfx.tick();
  el.textContent = left >= 60 ? `1:${String(left - 60).padStart(2, '0')}` : txt;
  el.classList.toggle('hurry', left <= 10);
}

// ---------------------------------------------------------------- reveal

const BEFORE = {
  5: ['Fifth place', 'The coal is…'],
  4: ['Fourth place', 'Fourth is…'],
  3: ['Third place', 'In the middle…'],
  2: ['Second place', 'Runner-up is…'],
  1: ['First place', 'And the star is…'],
};

async function buildReveal(id) {
  const R = S.reveal;
  const rk = P(R.rankerId);
  const coop = isCoop();
  const guessed = R.results.filter(x => x.ranks);
  const tally = coop ? `<div class="tally"><span class="fam">Family<b id="famr">0</b></span><span class="scr">Scrooge<b id="scrr">0</b></span></div>` : '';
  app.innerHTML = `
  <section class="screen reveal">
    ${topbar(tally)}
    <div class="headline" id="headline"></div>
    <div class="cards">
      ${R.topics.map((t, i) => `
        <div class="col" id="col${i}">
          ${cardHTML(t, `
            ${coop && R.group ? `<div class="group-tag">Family said ${rankSeal(R.group[i], 'sm')}</div>` : ''}
            <div class="seat">${rankSeal(null)}${rankSeal(R.truth[i], 'face')}</div>`)}
          <div class="hits" id="hits${i}"></div>
        </div>`).join('')}
    </div>
    <div class="summary" id="summary"></div>
  </section>`;
  $('rstate').textContent = '';
  setHeadline(guessed.length ? `${guessed.length} ${guessed.length === 1 ? 'guess' : 'guesses'} locked in` : 'No guesses this round',
    `The reveal`);
  Sfx.reveal();
  await sleep(2400); if (!alive(id)) return;

  let fam = 0, scr = 0;
  const hardest = [];
  for (const rank of [5, 4, 3, 2, 1]) {
    const i = R.truth.indexOf(rank);
    const col = $('col' + i);
    document.querySelectorAll('.col').forEach(c => c.classList.toggle('dim', c !== col && !c.classList.contains('flipped')));
    col.classList.add('focus');
    setHeadline(...BEFORE[rank]);
    const roll = rank === 1 ? 1.7 : 1.0;
    Sfx.roll(roll);
    await sleep(roll * 1000 + 200); if (!alive(id)) return;

    col.classList.add('flipped');
    col.classList.remove('dim');
    const face = col.querySelector('.seal.face');
    sweep(face, 350);
    setHeadline(BEFORE[rank][0], `<em>${esc(R.topics[i].text)}</em>`);
    await sleep(650); if (!alive(id)) return;

    Net.send('revealStep', { index: i }); // phones react at this moment
    const right = guessed.filter(x => x.ranks[i] === rank);
    hardest.push({ i, n: right.length });
    const ok = coop ? !!(R.group && R.group[i] === rank) : right.length > 0;
    if (ok) {
      col.classList.add('good');
      Sfx.correct();
      FX.fromEl(face, FX.foilBurst, 10 + Math.min(right.length, 10) * 2);
      FX.fromEl(face, FX.glint, 4, 60);
      if (coop) bump('famr', ++fam);
    } else {
      col.classList.add('bad');
      Sfx.miss();
      FX.fromEl(face, FX.embers, rank === 5 ? 30 : 18);
      if (coop) bump('scrr', ++scr);
    }
    showHits(i, right, guessed.length, coop, ok);
    if (i === R.writeIn && ok) {
      $('hits' + i).insertAdjacentHTML('beforeend', `<div class="bonus-chip">+${R.writeInBonus} write-in bonus${coop ? ' for the family' : ''}</div>`);
      if (coop && R.groupBonus) { fam += R.groupBonus; setTimeout(() => alive(id) && bump('famr', fam), 600); }
    }
    col.classList.remove('focus');
    await sleep(rank === 1 ? 2300 : 1900); if (!alive(id)) return;
  }
  document.querySelectorAll('.col').forEach(c => c.classList.remove('dim'));

  // ---- round summary
  const sum = $('summary');
  const faces = list => `<span class="faces">${list.slice(0, 8).map(x => avatarHTML(P(x.id))).join('')}</span>`;
  if (coop) {
    if (R.groupCorrect === 5) {
      setHeadline('A perfect read', R.groupBonus ? `The family scores all five, plus ${R.groupBonus} for the write-in` : 'The family scores all five');
      Sfx.fanfare();
      portrait(guessed.map(x => P(x.id)).filter(Boolean), 'A perfect read', `The family knew ${esc(rk?.name)} exactly`, true);
    } else if (fam > scr) {
      setHeadline('The family takes the round', `${fam} to ${scr}`);
      FX.flakes(70); Sfx.correct();
    } else {
      setHeadline('Scrooge takes the round', `${scr} to ${fam}`);
      Sfx.sad();
    }
    const best = Math.max(0, ...guessed.map(g => g.correct));
    const sharp = guessed.filter(x => x.correct === best && best > 0);
    if (sharp.length) sum.innerHTML = `${faces(sharp)}<span class="line">Sharpest this round: ${names(sharp)}, ${best} of 5</span>`;
  } else {
    const perfect = guessed.filter(x => x.correct === 5);
    const best = Math.max(0, ...guessed.map(x => x.correct));
    if (perfect.length) {
      const pts = perfect[0].pts, word = { 8: 'eight', 10: 'ten' }[pts] || pts;
      setHeadline('A perfect read', `${names(perfect)} ${perfect.length > 1 ? 'each score' : 'scores'} ${word}`);
      Sfx.fanfare();
      sum.innerHTML = `${faces(perfect)}<span class="line">Five for five, plus three bonus points${perfect[0].bonus ? ` and ${perfect[0].bonus} for the write-in` : ''}</span>`;
      portrait(perfect.map(x => P(x.id)).filter(Boolean), 'A perfect read', `Five for five on ${esc(rk?.name)}'s list`);
    } else if (best > 0) {
      const top = guessed.filter(x => x.correct === best);
      setHeadline('Closest guess', `${names(top)}, ${best} of 5`);
      Sfx.correct();
      FX.flakes(60);
      sum.innerHTML = faces(top);
    } else if (guessed.length) {
      setHeadline('Not a single match', `${esc(rk?.name)} kept everyone guessing`);
      Sfx.sad();
    }
    if (guessed.length >= 3 && !perfect.length) {
      const h = hardest.reduce((a, b) => (b.n < a.n ? b : a));
      sum.innerHTML += `<span class="aside">Hardest card: ${esc(R.topics[h.i].text)}, ${h.n} right</span>`;
    }
  }
  sum.classList.add('in');
  Net.send('revealDone');
}

// A gilt-framed portrait for a perfect round. Several perfect players hang side by side; the family shares one frame.
function portrait(people, eyebrow, sub, family = false) {
  if (!people.length) return;
  const many = people.length > 1;
  const frames = family
    ? `<figure class="frame family"><div class="mat">${people.slice(0, 12).map(p => avatarHTML(p)).join('')}</div><figcaption>The family</figcaption></figure>`
    : people.slice(0, 4).map((p, k) => `<figure class="frame ${many ? 'sm' : ''}" style="--k:${k}"><div class="mat">${avatarHTML(p)}<span class="glass"></span></div><figcaption>${esc(p.name)}</figcaption></figure>`).join('');
  momentEl.innerHTML = `<div class="eyebrow">${eyebrow}</div><div class="gallery">${frames}</div><div class="sub">${sub}</div>`;
  momentEl.classList.add('show', 'portrait');
  FX.flakes(240);
  momentEl.querySelectorAll('.glass').forEach((g, k) => setTimeout(() => g.classList.add('go'), 1100 + k * 200));
  setTimeout(() => { momentEl.classList.remove('show'); }, 5200);
  setTimeout(() => momentEl.classList.remove('portrait'), 5900);
}

function bump(elId, val) {
  const el = $(elId);
  if (!el) return;
  el.textContent = val;
  el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
}

function showHits(i, right, total, coop, ok) {
  const box = $('hits' + i);
  const max = 10;
  let label = '';
  if (coop) label = ok ? `<div class="label good">Family scores</div>` : `<div class="label bad">Scrooge scores</div>`;
  else if (!total) label = '';
  else if (!right.length) label = `<div class="label bad">No one</div>`;
  else if (right.length === total && total > 1) label = `<div class="label good">Everyone</div>`;
  else label = `<div class="label good">${right.length} correct</div>`;
  box.innerHTML = label + `<div class="faces">${right.slice(0, max).map((x, k) =>
    avatarHTML(P(x.id)).replace('style="--c:', `style="animation-delay:${250 + k * 70}ms;--c:`)).join('')}${right.length > max ? `<span class="more">+${right.length - max}</span>` : ''}</div>`;
}

// ---------------------------------------------------------------- standings

function rowHTML(p, place, k) {
  return `<div class="row" data-id="${p.id}" style="--d:${k * 50}ms">
    ${STAR_MARK}<span class="sheen"></span>
    <span class="place">${place}</span>${avatarHTML(p)}
    <span class="name">${esc(p.name)}</span>
    <span class="move"></span>
    <span class="gain ${p.lastPts ? '' : 'zero'}">+${p.lastPts}</span>
    <span class="score">${p.prevScore}</span>
  </div>`;
}

function rowsHTML(list, places, cols) {
  return `<div class="rows cols${cols}" id="rows" style="--rows:${Math.ceil(list.length / cols)}">${list.map((p, k) => rowHTML(p, places[p.id], k)).join('')}</div>`;
}

async function buildBoard(id) {
  if (isCoop()) return buildCoopBoard(id);
  const ps = S.players;
  const before = sortBy(ps, 'prevScore'), after = sortBy(ps, 'score');
  const placeB = placesBy(ps, 'prevScore'), placeA = placesBy(ps, 'score');
  const cols = ps.length > 20 ? 3 : ps.length > 9 ? 2 : 1;
  const last = S.last;
  app.innerHTML = `
  <section class="screen board">
    <div class="title"><div class="eyebrow">${last ? 'After the final round' : S.roundOver ? `End of round ${S.cycle} of ${S.cycles}` : `Round ${S.cycle} of ${S.cycles} · ${S.turn} of ${S.turns} have ranked`}</div><h1>The standings</h1></div>
    ${rowsHTML(before, placeB, cols)}
    <div class="callouts" id="callouts"></div>
  </section>`;
  const rowsEl = $('rows');
  const rowOf = pid => rowsEl.querySelector(`[data-id="${pid}"]`);
  const hadScores = ps.some(p => p.prevScore > 0);
  if (hadScores) before.forEach(p => { if (placeB[p.id] === 1) rowOf(p.id).classList.add('lead'); });
  await sleep(900 + ps.length * 50); if (!alive(id)) return;

  // points arrive, scores count up
  before.forEach((p, k) => {
    setTimeout(() => {
      if (!alive(id)) return;
      const row = rowOf(p.id);
      row.querySelector('.gain').classList.add('show');
      if (p.lastPts) Sfx.count();
      countUp(row.querySelector('.score'), p.prevScore, p.score, 1000);
    }, k * 80);
  });
  await sleep(before.length * 80 + 1400); if (!alive(id)) return;

  // FLIP: every row glides to its new place
  const first = new Map();
  rowsEl.querySelectorAll('.row').forEach(el => first.set(el.dataset.id, el.getBoundingClientRect()));
  after.forEach(p => rowsEl.appendChild(rowOf(p.id)));
  rowsEl.querySelectorAll('.row').forEach(el => {
    const f = first.get(el.dataset.id), l = el.getBoundingClientRect();
    el.style.animation = 'none';
    el.style.transition = 'none';
    el.style.transform = `translate(${f.left - l.left}px, ${f.top - l.top}px)`;
  });
  void rowsEl.offsetHeight;
  Sfx.deal();
  rowsEl.querySelectorAll('.row').forEach(el => {
    el.style.transition = 'transform 1.5s var(--ease-io)';
    el.style.transform = '';
  });
  after.forEach(p => {
    const row = rowOf(p.id);
    const moved = placeB[p.id] - placeA[p.id];
    row.querySelector('.place').textContent = placeA[p.id];
    row.classList.remove('lead');
    const mv = row.querySelector('.move');
    if (hadScores && moved !== 0) {
      mv.textContent = moved > 0 ? `↑ ${moved}` : `↓ ${-moved}`;
      mv.className = 'move show ' + (moved > 0 ? 'up' : 'down');
      if (moved > 0) { row.classList.add('climb'); setTimeout(() => row.classList.remove('climb'), 2600); }
    }
  });
  await sleep(1600); if (!alive(id)) return;

  // the leader takes the star
  const leaders = after.filter(p => placeA[p.id] === 1 && p.score > 0);
  leaders.forEach(p => { const row = rowOf(p.id); row.classList.add('lead'); sweep(row, 200); });
  const oldLeaders = hadScores ? before.filter(p => placeB[p.id] === 1).map(p => p.id).sort().join() : '';
  const newLeaders = leaders.map(p => p.id).sort().join();
  const lines = [];
  if (leaders.length) {
    const nm = names(leaders, 3);
    if (newLeaders !== oldLeaders) {
      lines.push(leaders.length > 1 ? `${nm} share the lead` : `${nm} takes the lead`);
      leaders.forEach(p => FX.fromEl(rowOf(p.id).querySelector('.mark'), FX.glint, 4, 40));
      Sfx.fanfare();
    } else {
      lines.push(leaders.length > 1 ? `${nm} still share the lead` : `${nm} keeps the lead`);
      Sfx.correct();
    }
  }
  const climber = hadScores && after.map(p => ({ p, d: placeB[p.id] - placeA[p.id] })).sort((a, b) => b.d - a.d)[0];
  if (climber && climber.d >= 2) lines.push(`${esc(climber.p.name)} climbs ${climber.d} places`);
  const hot = [...ps].sort((a, b) => b.lastPts - a.lastPts)[0];
  if (hot && hot.lastPts >= 4 && !leaders.some(l => l.id === hot.id)) lines.push(`${esc(hot.name)} scored ${hot.lastPts} this round`);
  if (ps.length >= 4 && lines.length < 3) {
    const lastPlace = Math.max(...Object.values(placeA));
    const coal = after.filter(p => placeA[p.id] === lastPlace);
    if (coal.length === 1 && lastPlace > 1 && S.roundNum >= 3 && coal[0].id !== S.reveal?.rankerId) lines.push(`${esc(coal[0].name)} holds the coal, for now`);
  }
  const box = $('callouts');
  for (const [k, line] of lines.slice(0, 3).entries()) {
    await sleep(k ? 900 : 0); if (!alive(id)) return;
    box.insertAdjacentHTML('beforeend', `${k ? '<span class="callout-sep"></span>' : ''}<span class="callout">${line}</span>`);
  }
}

async function buildCoopBoard(id) {
  const c = S.coop;
  const ps = S.players;
  const elves = sortBy(ps, 'score').slice(0, 8);
  const pct = (f, s) => (f + s ? (f / (f + s)) * 100 : 50);
  const last = S.last;
  const cols = elves.length > 4 ? 2 : 1;
  app.innerHTML = `
  <section class="screen board">
    <div class="title"><div class="eyebrow">${last ? 'After the final round' : S.roundOver ? `End of round ${S.cycle} of ${S.cycles}` : `Round ${S.cycle} of ${S.cycles} · ${S.turn} of ${S.turns} have ranked`}</div><h1>The family vs. Scrooge</h1></div>
    <div class="scale">
      <div class="side fam"><div class="eyebrow">The family</div><div class="num" id="fnum">${c.prevFamily}</div></div>
      <div class="track"><span class="center"></span><span class="marker" id="marker" style="left:${100 - pct(c.prevFamily, c.prevScrooge)}%">${ICON_STAR}</span></div>
      <div class="side scr"><div class="eyebrow">Scrooge</div><div class="num" id="snum">${c.prevScrooge}</div></div>
    </div>
    <div class="elves">
      <div class="title"><div class="eyebrow">Cards placed right</div></div>
      ${rowsHTML(elves, placesBy(ps, 'score'), cols)}
    </div>
    <div class="callouts" id="callouts"></div>
  </section>`;
  await sleep(1100); if (!alive(id)) return;
  countUp($('fnum'), c.prevFamily, c.family, 1600, true);
  countUp($('snum'), c.prevScrooge, c.scrooge, 1600);
  $('marker').style.left = (100 - pct(c.family, c.scrooge)) + '%';
  elves.forEach(e => {
    const row = $('rows').querySelector(`[data-id="${e.id}"]`);
    row.querySelector('.gain').classList.add('show');
    countUp(row.querySelector('.score'), e.prevScore, e.score, 1000);
  });
  await sleep(2100); if (!alive(id)) return;
  const lead = c.family - c.scrooge;
  const msg = lead > 0 ? `The family leads by ${lead}` : lead < 0 ? `Scrooge leads by ${-lead}` : 'Dead even';
  $('callouts').innerHTML = `<span class="callout">${msg}</span>`;
  if (lead > 0) { Sfx.correct(); FX.fromEl($('fnum'), FX.glint, 5, 60); } else if (lead < 0) { Sfx.miss(); FX.fromEl($('snum'), FX.embers, 24); }
}

// ---------------------------------------------------------------- finale

async function buildFinal(id) {
  if (isCoop()) return buildCoopFinal(id);
  const ps = S.players;
  const sorted = sortBy(ps, 'score');
  const pl = placesBy(ps, 'score');
  const podium = [sorted[1], sorted[0], sorted[2]];
  const cls = ['p2', 'p1', 'p3'];
  app.innerHTML = `
  <section class="screen final">
    <div class="title"><div class="eyebrow">Final standings</div><h1>The star of Christmas</h1></div>
    <div class="podium">
      ${podium.map((p, k) => p ? `
        <div class="pod ${cls[k]}" id="pod${k}">
          <div class="who">${avatarHTML(p)}<div class="nm">${esc(p.name)}</div><div class="sc">${p.score} ${p.score === 1 ? 'point' : 'points'}${p.perfects ? ` · ${p.perfects} perfect` : ''}</div></div>
          <div class="plinth">${rankSeal(Math.min(pl[p.id], 3))}</div>
        </div>` : '<div class="pod"></div>').join('')}
    </div>
    <div class="rest" id="rest"></div>
  </section>`;
  await sleep(1300); if (!alive(id)) return;
  for (const k of [2, 0, 1]) {
    const el = $('pod' + k);
    if (!el || !el.querySelector('.who')) continue;
    Sfx.roll(k === 1 ? 2 : 1);
    await sleep(k === 1 ? 2200 : 1200); if (!alive(id)) return;
    el.classList.add('go');
    sweep(el.querySelector('.seal'), 1000);
    if (k === 1) {
      Sfx.fanfare();
      await sleep(700);
      FX.flakes(260);
      FX.fromEl(el.querySelector('.mono'), FX.glint, 6, 90);
      setTimeout(() => alive(id) && FX.flakes(160), 3500);
    } else {
      Sfx.correct();
    }
    await sleep(1100); if (!alive(id)) return;
  }
  $('rest').innerHTML = sorted.slice(3).map((p, k) =>
    `<span class="r" style="animation-delay:${k * 70}ms"><b>${ordinal(pl[p.id])}</b>${avatarHTML(p)}${esc(p.name)} <span class="s">${p.score}</span></span>`).join('');
}

async function buildCoopFinal(id) {
  const c = S.coop;
  const mvp = sortBy(S.players, 'score')[0];
  const win = c.family > c.scrooge, tie = c.family === c.scrooge;
  app.innerHTML = `
  <section class="screen final">
    <div class="title"><div class="eyebrow">Final score · the family ${c.family}, Scrooge ${c.scrooge}</div></div>
    <div class="verdict ${win || tie ? 'foil-text' : ''}">${tie ? 'A Christmas stalemate' : win ? 'The family saved Christmas' : 'Scrooge wins this year'}</div>
    <div class="verdict-sub">${tie ? 'Nobody wins. Rematch?' : win ? 'You know each other well.' : 'Bah, humbug. Rematch?'}</div>
    ${mvp && mvp.score ? `<div class="mvp"><span class="eyebrow">Sharpest guesser</span>${avatarHTML(mvp)} ${esc(mvp.name)}, ${mvp.score} ${mvp.score === 1 ? 'card' : 'cards'} placed right</div>` : ''}
  </section>`;
  if (win || tie) {
    Sfx.fanfare(); FX.flakes(260);
    setTimeout(() => alive(id) && FX.flakes(160), 3000);
  } else {
    Sfx.sad();
    for (let k = 0; k < 5; k++) setTimeout(() => alive(id) && FX.embers(innerWidth * (0.2 + 0.15 * k), innerHeight * 0.55, 20), k * 260);
  }
}

// ---------------------------------------------------------------- start (after everything above is defined)

// This page is open on some other device, so it has to show it's allowed to be the TV.
function askHostCode() {
  if ($('gate')) return;
  document.body.insertAdjacentHTML('beforeend', `<div id="gate"><div>${wordmark()}${hostCodeForm()}</div></div>`);
  wireHostCode();
}

FX.init();
Hearth.init();
Net.connect('tv', st => {
  S = st;
  if (st.role !== 'tv') return askHostCode();
  $('gate')?.remove();
  try { render(); } catch (err) { console.error(err); screenKey = ''; } // a bad frame never freezes the TV
});
