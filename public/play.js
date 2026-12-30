// Phone controller: join, rank, guess, see your results.
'use strict';

const app = document.getElementById('app');
const $ = id => document.getElementById(id);
let S = null;
let key = '';
let draft = [null, null, null, null, null];
let draftFor = '';
let wiEditing = false;
let wiDraft = '';
let faceTimer = null;
const wiPending = r => r.topics.some(t => t.hidden);
const dealing = r => Net.now() < (r.facesAt || 0);
let joinColor = null;
let joinName = localStorage.getItem('s2c_name') || '';
let joinPhoto = localStorage.getItem('s2c_photo') || null;

// Camera: a file input with capture works over plain http on the home network (getUserMedia would need https).
// Two inputs: one opens the camera, the other the photo gallery, for phones where the camera route fails.
const photoInput = camera => {
  const el = document.createElement('input');
  el.type = 'file';
  el.accept = 'image/*';
  if (camera) el.setAttribute('capture', 'user');
  el.style.cssText = 'position:fixed;left:-99px;width:1px;height:1px;opacity:0';
  el.tabIndex = -1;
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  el.addEventListener('change', async () => {
    localStorage.removeItem('s2c_cam');
    const f = el.files[0];
    if (!f || !onPhoto) return;
    try { const data = await squareJpeg(f); camLost = false; onPhoto(data); }
    catch (err) { console.error(err); toast('That photo could not be used. Try Choose a photo.'); }
  });
  return el;
};
let onPhoto = null;
const camInput = photoInput(true), galleryInput = photoInput(false);
function takePhoto(cb, gallery) {
  const el = gallery ? galleryInput : camInput;
  onPhoto = cb;
  el.value = ''; // so picking the same photo again still counts
  // Android may shut this page to make room for the camera. If so, this mark is still here when it reloads.
  if (!gallery) localStorage.setItem('s2c_cam', Date.now());
  el.click();
}
let camLost = Date.now() - Number(localStorage.getItem('s2c_cam') || 0) < 10 * 60000;
localStorage.removeItem('s2c_cam');
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => localStorage.removeItem('s2c_cam'), 1500); });
// The small browser inside a scanner or chat app often can't open the camera at all.
const inAppBrowser = /; wv\)/.test(navigator.userAgent);
const camHint = () => camLost
  ? '<p class="note-small cam-hint">Your phone closed the game while the camera was open, so the selfie was lost. Take one with your camera app, then tap <b>Choose a photo</b>.</p>'
  : inAppBrowser ? '<p class="note-small cam-hint">Selfie not working? Open this page in <b>Chrome</b> from the menu, or type the address on the TV.</p>' : '';

// Center-crop to a square and shrink to 320px so it travels fast and stays small.
async function squareJpeg(file) {
  const draw = (img, w, h) => {
    const side = Math.min(w, h);
    if (!side) throw new Error('empty photo');
    const c = document.createElement('canvas');
    c.width = c.height = 320;
    c.getContext('2d').drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, 320, 320);
    return c.toDataURL('image/jpeg', 0.82);
  };
  // Shrinking while decoding keeps a 50+ megapixel camera photo from running the phone out of memory.
  try {
    const bmp = await createImageBitmap(file, { resizeWidth: 960, resizeQuality: 'medium', imageOrientation: 'from-image' });
    try { return draw(bmp, bmp.width, bmp.height); } finally { bmp.close(); }
  } catch { /* older browser: decode it the usual way */ }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('unreadable photo')); img.src = url; });
    return draw(img, img.naturalWidth, img.naturalHeight);
  } finally { URL.revokeObjectURL(url); }
}
function keepPhoto(data) {
  joinPhoto = data;
  try { data ? localStorage.setItem('s2c_photo', data) : localStorage.removeItem('s2c_photo'); } catch { /* storage full: keep it for this visit */ }
}

const P = id => S.players.find(p => p.id === id);
const me = () => P(S.me.id);
const isVip = () => S.me && S.vip === S.me.id;
const buzz = ms => navigator.vibrate?.(ms);
const CHECK = `<svg class="mark" viewBox="0 0 20 20" fill="none" stroke="#c9a55a" stroke-width="1.8"><path d="M4 10.5l4 4 8-9"/></svg>`;
const CROSS = `<svg class="mark" viewBox="0 0 20 20" fill="none" stroke="#a9b5ad" stroke-width="1.4"><path d="M5 5l10 10M15 5L5 15"/></svg>`;

const initialsOf = name => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  const f = s => Array.from(s)[0] || '';
  return (w.length > 1 ? f(w[0]) + f(w[w.length - 1]) : f(w[0] || '?')).toUpperCase() || '?';
};

function forget() {
  localStorage.removeItem('s2c_token');
  Net.token = null;
  key = '';
  Net.open();
}

// A full-screen color wash for the live reveal: gold for a hit, burgundy for a miss.
const flashEl = document.createElement('div');
flashEl.id = 'flash';
document.body.appendChild(flashEl);
function flash(kind) {
  flashEl.className = '';
  void flashEl.offsetWidth;
  flashEl.className = kind || '';
}

function show(k, build, update) {
  if (k !== key) { key = k; flash(''); build(); window.scrollTo(0, 0); }
  else if (update) update();
}

function render() {
  if (hosting) { const k = hostKey(); if (k !== key) { key = k; flash(''); buildHost(); } return; }
  if (!S.me) return show('join', buildJoin, updateJoin);
  const vip = isVip() ? 1 : 0;
  switch (S.phase) {
    case 'lobby':
      return show(`lobby:${vip}:${JSON.stringify(S.settings)}:${S.players.length}:${me().name}:${me().photo}`, buildLobby);
    case 'round': {
      const r = S.round;
      const ranker = r.rankerId === S.me.id;
      const submitted = ranker ? !!S.me.ranking : !!S.me.guess;
      if (draftFor !== dealKey(r)) { draftFor = dealKey(r); draft = [null, null, null, null, null]; wiEditing = false; wiDraft = ''; }
      clearTimeout(faceTimer);
      if (dealing(r)) faceTimer = setTimeout(render, r.facesAt - Net.now() + 20);
      if (!submitted && (dealing(r) || wiPending(r))) return show(`down:${S.roundNum}:${dealKey(r)}:${ranker}:${dealing(r)}:${vip}`, buildFaceDown, updateRound);
      return show(`round:${S.roundNum}:${r.topics.map(t => t.id + (t.writeIn ? '=' + t.text : ''))}:${ranker}:${submitted}:${vip}:${wiEditing}`, buildRound, updateRound);
    }
    case 'reveal':
      return show(`reveal:${S.roundNum}:${S.round?.revealed}:${vip}`, buildReveal, updateLive);
    case 'leaderboard':
      return show(`lb:${S.roundNum}:${vip}:${S.turns}:${S.last}`, buildBoard);
    case 'final':
      return show(`final:${vip}`, buildFinal);
  }
}

function header() {
  const m = me();
  const meta = S.phase === 'lobby' ? 'In the lobby'
    : `Round <b>${S.cycle}</b> of ${S.cycles} · turn ${S.turn} of ${S.turns}<br>${S.settings.mode === 'coop' ? 'Family game' : `<b>${m.score}</b> ${m.score === 1 ? 'point' : 'points'}`}`;
  return `<div class="phead">${avatarHTML(m)}<span class="who">${esc(m.name)}</span><span class="meta">${meta}</span></div>`;
}

function hostTools(buttons) {
  if (!isVip() || !buttons.length) return '';
  return `<div class="host-tools"><span class="eyebrow">Host controls</span><div class="btns">${buttons.join('')}</div></div>`;
}

app.addEventListener('click', e => {
  const b = e.target.closest('[data-host]');
  if (!b || b.disabled) return;
  const act = b.dataset.host;
  if (act === 'reveal' && !readyToReveal(S)) return;
  if (act === 'endGame' && !confirm('End the game now?')) return;
  if (act === 'skipRanker' && !confirm(`Skip ${P(S.round.rankerId)?.name} for now? If others still have to rank, they'll be asked again at the end of this round.`)) return;
  hostAct(act);
});

// ---------------------------------------------------------------- join

function buildJoin() {
  app.innerHTML = `
  <div class="pscreen">
    <div class="center" style="margin-top:1.4rem">
      <div class="eyebrow">A Christmas parlour game</div>
      ${wordmark('sm')}
    </div>
    <div class="preview" id="preview"></div>
    <div class="photo-actions"><button class="textlink" id="snapBtn"></button><button class="textlink" id="pickBtn">Choose a photo</button><button class="textlink" id="dropBtn" hidden>Use initials</button></div>
    <div id="camHint">${camHint()}</div>
    <label class="label eyebrow" for="nm">Your name</label>
    <input id="nm" class="field" maxlength="16" autocomplete="off" autocapitalize="words" placeholder="Aunt Linda" value="${esc(joinName)}">
    <span class="label eyebrow">Your color</span>
    <div class="swatches" id="swatches"></div>
    <div class="actionbar"><button class="btn primary" id="joinBtn">Join the game</button></div>
    <div class="photo-actions host-link"><button class="textlink" id="hostOnly">Not playing? Just run the screen</button></div>
  </div>`;
  $('hostOnly').onclick = () => setHosting(true);
  $('nm').addEventListener('input', e => { joinName = e.target.value; localStorage.setItem('s2c_name', joinName); paintPreview(); });
  const got = data => { keepPhoto(data); paintPreview(); $('camHint') && ($('camHint').innerHTML = camHint()); };
  const snap = () => takePhoto(got);
  $('snapBtn').onclick = snap;
  $('pickBtn').onclick = () => takePhoto(got, true);
  $('preview').onclick = snap;
  $('dropBtn').onclick = () => { keepPhoto(null); paintPreview(); };
  $('nm').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });
  $('swatches').addEventListener('click', e => {
    const b = e.target.closest('.swatch');
    if (!b || b.disabled) return;
    joinColor = b.dataset.c;
    updateJoin();
  });
  $('joinBtn').onclick = async () => {
    const name = $('nm').value.trim();
    if (!name) { toast('Type your name to join'); $('nm').focus(); return; }
    $('joinBtn').disabled = true;
    const out = await Net.send('join', { name, color: joinColor });
    if ($('joinBtn')) $('joinBtn').disabled = false;
    if (!out.ok) return;
    localStorage.setItem('s2c_name', name);
    localStorage.setItem('s2c_token', out.token);
    Net.token = out.token;
    buzz(30);
    Net.open();
    if (joinPhoto) Net.send('photo', { data: joinPhoto });
  };
  updateJoin();
}

function paintPreview() {
  const el = $('preview');
  if (el) el.innerHTML = avatarHTML({ color: joinColor, avatar: initialsOf(joinName || '?'), src: joinPhoto });
  if ($('snapBtn')) $('snapBtn').textContent = joinPhoto ? 'Retake photo' : 'Take a selfie';
  if ($('dropBtn')) $('dropBtn').hidden = !joinPhoto;
}

function updateJoin() {
  const used = new Set(S.players.map(p => p.color));
  if (!joinColor || used.has(joinColor)) joinColor = S.colors.find(c => !used.has(c)) || S.colors[0];
  $('swatches').innerHTML = S.colors.map(c =>
    `<button class="swatch ${c === joinColor ? 'sel' : ''}" data-c="${c}" style="--c:${c}" aria-label="Color" ${used.has(c) ? 'disabled' : ''}></button>`).join('');
  paintPreview();
}

// ---------------------------------------------------------------- lobby

function buildLobby() {
  const m = me();
  const s = S.settings;
  const vip = isVip();
  const row = (k, label) => vip
    ? `<label class="setrow"><span class="eyebrow">${label}</span><select data-set="${k}">${SETTING_OPTS[k].map(([v, l]) =>
      `<option value="${v}" ${v === s[k] ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`
    : `<div class="setrow"><span class="eyebrow">${label}</span><span class="v">${settingLabel(k, s[k])}</span></div>`;
  const n = S.players.length;
  app.innerHTML = `
  <div class="pscreen">
    <div class="welcome">${avatarHTML(m)}<div class="nm">${esc(m.name)}</div><div class="eyebrow">You're on the guest list</div></div>
    <p class="sub center">${vip ? 'You have the host controls. Choose the settings and begin when everyone has joined.' : 'Watch the TV. The game begins when the host is ready.'}<br>${n} ${n === 1 ? 'guest' : 'guests'} so far.</p>
    <div class="setlist">
      ${row('mode', 'Play')}
      ${row('rounds', 'Length')}
      ${row('deck', 'Topics')}
      ${row('timer', 'Timer')}
    </div>
    <p class="note-small">${MODE_BLURB[s.mode]}</p>
    <div class="photo-actions"><button class="textlink" id="lobbySnap">${m.photo ? 'Retake photo' : 'Take a selfie'}</button><button class="textlink" id="lobbyPick">Choose a photo</button>${m.photo ? '<button class="textlink" id="lobbyDrop">Use initials</button>' : ''}<button class="textlink" id="changeMe">Change name or color</button></div>
    ${camHint()}
    ${vip ? `<div class="actionbar"><button class="btn primary" id="startBtn" ${n < 2 ? 'disabled' : ''}>${n < 2 ? 'Waiting for a second guest' : 'Begin the game'}</button></div>` : ''}
  </div>`;
  app.querySelectorAll('[data-set]').forEach(sel => sel.addEventListener('change', () => {
    const k = sel.dataset.set;
    const opt = SETTING_OPTS[k].find(o => String(o[0]) === sel.value);
    Net.send('settings', { key: k, value: opt[0] });
  }));
  const got = async data => {
    keepPhoto(data);
    const out = await Net.send('photo', { data });
    if (out.ok) buzz(20);
  };
  $('lobbySnap').onclick = () => takePhoto(got);
  $('lobbyPick').onclick = () => takePhoto(got, true);
  if ($('lobbyDrop')) $('lobbyDrop').onclick = () => { keepPhoto(null); Net.send('photo', { data: null }); };
  $('changeMe').onclick = async () => {
    joinName = m.name;
    joinColor = null;
    await Net.send('leave');
    forget();
  };
  if ($('startBtn')) $('startBtn').onclick = () => Net.send('start');
}

// ---------------------------------------------------------------- round

let ptimer = null;

const dealKey = r => S.roundNum + ':' + r.topics.map(t => t.id).join(',');

// Cards are face down: still being dealt, or waiting for the Ranker to fill in a write-in card.
function buildFaceDown() {
  const r = S.round, ranker = r.rankerId === S.me.id, rk = P(r.rankerId);
  const wi = !dealing(r) && wiPending(r) ? r.topics.findIndex(t => t.writeIn) : -1;
  const name = esc(rk?.name);
  app.innerHTML = `
  <div class="pscreen">
    ${header()}
    ${wi < 0
      ? `<h1 class="big">${ranker ? `You're the <em>Ranker</em>` : `<em>${name}</em> is the Ranker`}</h1><p class="sub">The cards are being dealt.</p>`
      : ranker
        ? `<h1 class="big">You drew a <em>write-in</em> card</h1><p class="sub">Write any topic you like. The other four cards turn over once yours is ready.</p>
           ${writeInForm('')}
           ${r.swapsLeft > 0 ? `<button class="textlink" id="wiSwap">Swap it for another card</button>` : ''}`
        : `<h1 class="big"><em>${name}</em> drew a <span style="white-space:nowrap">write-in</span> card</h1><p class="sub">The cards turn over as soon as it's written. Place it right for 2 bonus points.</p>`}
    <div class="downrow" aria-hidden="true">${r.topics.map(() => `<span class="down">${rankSeal(null)}</span>`).join('')}</div>
    <div class="ptimer" id="ptimer"></div>
    ${hostTools([`<button class="btn" data-host="skipRanker">Skip Ranker</button>`])}
  </div>`;
  if (wi >= 0 && ranker) {
    wireWriteIn(r);
    $('wiSwap')?.addEventListener('click', () => Net.send('swap', { index: wi }));
  }
}

function buildRound() {
  const r = S.round;
  const ranker = r.rankerId === S.me.id;
  const submitted = ranker ? S.me.ranking : S.me.guess;
  const rk = P(r.rankerId);
  if (submitted) draft = [...submitted];

  const tools = hostTools([
    `<button class="btn" data-host="skipRanker">Skip Ranker</button>`,
    `<button class="btn" data-host="reveal" id="hostReveal" ${r.rankerLocked ? '' : 'disabled'}>Reveal now</button>`,
  ]);

  if (submitted) {
    const ordered = [1, 2, 3, 4, 5].map(n => ({ n, t: r.topics[submitted.indexOf(n)] }));
    app.innerHTML = `
    <div class="pscreen">
      ${header()}
      <div class="sealed">${rankSeal(1)}<h1 class="big">${ranker ? 'Your ranking is sealed' : 'Your guess is sealed'}</h1>
        <p class="sub">${ranker ? 'Keep a straight face. Everyone is guessing your order.' : `Now watch the TV for ${esc(rk?.name)}'s reveal.`}</p></div>
      <div class="ptimer" id="ptimer"></div>
      <div class="order">${ordered.map(o => `<div class="o">${rankSeal(o.n)}<span class="t">${esc(o.t.text)}</span></div>`).join('')}</div>
      <div class="progress" id="progress"></div>
      ${tools}
      <div class="actionbar"><button class="btn" id="changeBtn">Change my ${ranker ? 'ranking' : 'guess'}</button></div>
    </div>`;
    $('changeBtn').onclick = () => Net.send(ranker ? 'unrank' : 'unguess');
  } else {
    app.innerHTML = `
    <div class="pscreen">
      ${header()}
      ${ranker
        ? `<h1 class="big">You're the <em>Ranker</em></h1><p class="sub">Rank these from the star (your favorite) to the coal (your least favorite). Everyone else will try to guess your order.</p>`
        : `<h1 class="big">How would <em>${esc(rk?.name)}</em> rank these?</h1><p class="sub">Tap the cards in order, from ${esc(rk?.name)}'s favorite to least favorite.</p>`}
      <div class="ptimer" id="ptimer"></div>
      ${ranker && wiEditing ? writeInForm(r.topics.find(t => t.writeIn)?.text || '') : ''}
      <div class="picker" id="picker">
        ${r.topics.map((t, i) => `
          <button class="pick ${t.writeIn ? 'writein' : ''}" data-i="${i}">
            <span class="slot"></span>
            <span class="txt">${esc(t.text)}${t.writeIn ? `<span class="wi-tag">Write-in · +2 bonus${ranker && t.text ? ' · <u data-wiedit>Edit</u>' : ''}</span>` : ''}</span>
            ${ranker && r.swapsLeft > 0 ? `<span class="swap" data-swap="${i}">Swap</span>` : ''}
          </button>`).join('')}
      </div>
      <p class="nexthint" id="nexthint"></p>
      ${ranker && r.swapsLeft > 0 ? `<p class="note-small">Swap a card you'd rather not rank. ${r.swapsLeft} ${r.swapsLeft === 1 ? 'swap' : 'swaps'} left.</p>` : ''}
      <div class="progress" id="progress"></div>
      ${tools}
      <div class="actionbar"><button class="btn primary" id="lockBtn" disabled>${ranker ? 'Seal my ranking' : 'Seal my guess'}</button></div>
    </div>`;
    $('picker').addEventListener('click', e => {
      if (e.target.closest('[data-wiedit]')) { e.stopPropagation(); wiEditing = true; wiDraft = ''; render(); $('wiText')?.focus(); return; }
      const sw = e.target.closest('[data-swap]');
      if (sw) {
        e.stopPropagation();
        draft = [null, null, null, null, null];
        Net.send('swap', { index: Number(sw.dataset.swap) });
        return;
      }
      const b = e.target.closest('.pick');
      if (!b) return;
      const i = Number(b.dataset.i);
      if (draft[i]) draft[i] = null;
      else draft[i] = [1, 2, 3, 4, 5].find(n => !draft.includes(n));
      buzz(10);
      paintPicker();
    });
    $('lockBtn').onclick = async () => {
      if (draft.includes(null)) return;
      $('lockBtn').disabled = true;
      buzz([20, 40, 20]);
      const out = await Net.send(ranker ? 'rank' : 'guess', { ranks: draft, deal: dealOf(r) });
      if (!out.ok && $('lockBtn')) $('lockBtn').disabled = false;
    };
    wireWriteIn(r);
    paintPicker();
  }
  clearInterval(ptimer);
  ptimer = setInterval(paintTimer, 250);
  updateRound();
}

function paintPicker() {
  const picker = $('picker');
  if (!picker) return;
  picker.querySelectorAll('.pick').forEach(b => {
    const v = draft[Number(b.dataset.i)];
    b.classList.toggle('set', !!v);
    const slot = b.querySelector('.slot');
    if (slot.dataset.v !== String(v)) { slot.innerHTML = rankSeal(v); slot.dataset.v = String(v); }
  });
  const next = [1, 2, 3, 4, 5].find(n => !draft.includes(n));
  const any = draft.some(Boolean);
  const word = { 1: 'the star', 2: 'second', 3: 'third', 4: 'fourth', 5: 'the coal' };
  $('nexthint').innerHTML = next
    ? `Next tap is <b>${word[next]}</b>${any ? ` <button class="clear" id="clearBtn">Start over</button>` : ''}`
    : 'All five placed. Tap a card to take it back.';
  $('clearBtn')?.addEventListener('click', () => { draft = [null, null, null, null, null]; paintPicker(); });
  $('lockBtn').disabled = !!next;
  shareDraft();
}

// Tell the game the order so far, so it still counts if the reveal comes before they seal it.
let draftSent = '';
async function shareDraft() {
  const r = S.round;
  if (!r || r.rankerId === S.me.id || S.me.guess) return;
  const ranks = draft.includes(null) ? null : [...draft], deal = dealOf(r);
  const key = S.roundNum + deal + ranks;
  if (key === draftSent || (!ranks && !draftSent.startsWith(S.roundNum + deal))) return;
  draftSent = key;
  const out = await Net.send('draft', { ranks, deal });
  if (!out.ok && draftSent === key) draftSent = ''; // sent again with the next update
}

const writeInForm = text => `<div class="writein-box">
    <div class="eyebrow">Your card</div>
    <div class="wi-row"><input id="wiText" class="field" maxlength="40" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" placeholder="Grandpa's chili" value="${esc(wiDraft || text)}">
    <button class="btn primary" id="wiBtn">${text ? 'Save' : 'Add it'}</button></div>
    <p class="wi-err" id="wiErr"></p>
  </div>`;

function wireWriteIn(r) {
  const btn = $('wiBtn'), inp = $('wiText');
  if (!btn) return;
  const i = r.topics.findIndex(t => t.writeIn);
  inp.oninput = () => { wiDraft = inp.value; }; // survives a redraw while they type
  const go = async () => {
    const text = inp.value.trim();
    if (!text) { $('wiErr').textContent = 'Write something on the card first.'; inp.focus(); return; }
    btn.disabled = true;
    const out = await Net.send('writeIn', { index: i, text });
    btn.disabled = false;
    if (!out.ok) { $('wiErr').textContent = out.error || 'Try again'; return; }
    inp.blur();
    wiDraft = '';
    if (wiEditing) { wiEditing = false; render(); }
  };
  btn.onclick = go;
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
}

function updateRound() {
  const r = S.round;
  const guessers = S.players.filter(p => p.id !== r.rankerId);
  const pr = $('progress');
  if (pr) pr.innerHTML = `${r.rankerLocked ? 'Ranker has ranked' : 'Ranker is ranking'} · <b>${r.lockedIds.length} of ${guessers.length}</b> guesses in`;
  const hr = $('hostReveal');
  if (hr) hr.disabled = !r.rankerLocked;
  if ($('picker')) shareDraft();
  paintTimer();
}

function paintTimer() {
  const el = $('ptimer');
  if (!el || S.phase !== 'round') { clearInterval(ptimer); return; }
  const dl = S.round.deadline;
  if (!dl) { el.textContent = ''; return; }
  const left = Math.max(0, Math.ceil((dl - Net.now()) / 1000));
  el.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  el.classList.toggle('hurry', left <= 10);
}

// ---------------------------------------------------------------- reveal

function buildReveal() {
  const R = S.reveal;
  const tools = hostTools([`<button class="btn" data-host="next">Show standings</button>`]);
  if (!S.round?.revealed) return buildLive(tools);
  const coop = S.settings.mode === 'coop';
  const meId = S.me.id;
  const list = ranks => `<div class="cmp">${[1, 2, 3, 4, 5].map((n, k) => {
    const i = R.truth.indexOf(n);
    const mine = ranks ? ranks[i] : null;
    const ok = ranks && mine === n;
    return `<div class="c ${ranks ? (ok ? 'ok' : 'no') : ''}" style="animation-delay:${k * 90}ms">
      ${rankSeal(n)}<span class="t">${esc(R.topics[i].text)}</span>
      ${ranks ? `${ok ? '' : `<span class="mine">You said ${rankSeal(mine)}</span>`}${ok ? CHECK : CROSS}` : ''}
    </div>`;
  }).join('')}</div>`;

  let body;
  if (R.rankerId === meId) {
    const guessed = R.results.filter(x => x.ranks);
    const starIdx = R.truth.indexOf(1);
    const gotStar = guessed.filter(x => x.ranks[starIdx] === 1).length;
    const perfect = guessed.filter(x => x.correct === 5).length;
    body = `<h1 class="big center">You were the Ranker</h1>
      <p class="result-sub">${gotStar} of ${guessed.length} guessed your star${perfect ? `, and ${perfect} read you perfectly` : ''}${coop ? `. The family placed ${R.groupCorrect} of 5` : ''}.</p>${list(null)}`;
  } else {
    const mine = R.results.find(x => x.id === meId);
    if (!mine || !mine.ranks) {
      body = `<h1 class="big center">No guess this round</h1><p class="result-sub">Here is how ${esc(P(R.rankerId)?.name)} ranked them.</p>${list(null)}`;
    } else if (coop) {
      body = `<div class="result-pts ${mine.correct >= 4 ? 'great' : mine.correct ? '' : 'zero'}">${mine.correct}<span style="font-size:.45em">/5</span></div>
        <p class="result-sub">You placed ${mine.correct} right. The family placed ${R.groupCorrect}.</p>${list(mine.ranks)}`;
      buzz(mine.correct >= 3 ? [30, 60, 30] : 120);
    } else {
      const perfect = mine.correct === 5;
      body = `<div class="result-pts ${perfect ? 'great' : mine.pts ? '' : 'zero'}">+${mine.pts}</div>
        <p class="result-sub">${perfect ? 'A perfect read: five for five, plus three bonus points.' : `${mine.correct} of 5 in the right place.`}${mine.bonus ? ` Plus ${mine.bonus} for the write-in card.` : ''}${mine.unsealed ? ' You hadn\'t sealed it, so the order on your screen counted.' : ''}</p>${list(mine.ranks)}`;
      buzz(mine.pts >= 3 ? [30, 60, 30, 60, 30] : 120);
    }
  }
  app.innerHTML = `<div class="pscreen">${header()}${body}${tools}</div>`;
}

// ---------------------------------------------------------------- live reveal: the phone reacts as each card turns on the TV

let liveShown = 0;
const PLACE = { 1: 'The star', 2: 'Second place', 3: 'Third place', 4: 'Fourth place', 5: 'The coal' };

function buildLive(tools) {
  liveShown = 0;
  app.innerHTML = `
  <div class="pscreen live">
    ${header()}
    <div class="live-stage" id="liveStage">
      <div class="watch-in">${rankSeal(1)}<h1 class="big">Eyes on the TV</h1><p class="sub">Your phone will react as each card is revealed.</p></div>
    </div>
    <div class="live-tally" id="liveTally"></div>
    <div class="live-past" id="livePast"></div>
    ${tools}
  </div>`;
  updateLive();
}

function updateLive() {
  if (S.phase !== 'reveal' || S.round?.revealed || !$('liveStage')) return;
  const R = S.reveal, flipped = S.round.flipped || [];
  if (flipped.length === liveShown) return;
  const fresh = flipped.length - liveShown === 1; // only flash for a card that just turned, not a backlog after a reconnect
  liveShown = flipped.length;
  const meId = S.me.id;
  const ranker = R.rankerId === meId;
  const coop = S.settings.mode === 'coop';
  const mine = R.results.find(x => x.id === meId);
  const guessed = R.results.filter(x => x.ranks);
  const verdict = i => {
    const rank = R.truth[i];
    if (ranker) {
      const n = guessed.filter(x => x.ranks[i] === rank).length;
      return { ok: n > 0, line: n ? `${n} of ${guessed.length} read you right` : 'Nobody saw that coming' };
    }
    if (!mine?.ranks) return { ok: null, line: coop && R.group ? `The family said ${R.group[i]}` : '' };
    const said = mine.ranks[i];
    return said === rank
      ? { ok: true, line: i === R.writeIn && !coop ? `You called it · +${R.writeInBonus} bonus` : 'You called it' }
      : { ok: false, line: `You said ${PLACE[said].toLowerCase()}`, said };
  };

  const i = flipped[flipped.length - 1];
  const v = verdict(i);
  $('liveStage').innerHTML = `
    <div class="live-card ${v.ok === true ? 'good' : v.ok === false ? 'bad' : ''}">
      ${v.ok === true ? `<div class="live-word">${ranker ? 'They read you' : 'Right!'}</div>` : v.ok === false ? `<div class="live-word">${ranker ? 'Nobody got it' : 'Not this one'}</div>` : ''}
      <div class="eyebrow">${PLACE[R.truth[i]]}</div>
      <div class="live-seal">${rankSeal(R.truth[i])}</div>
      <div class="live-topic">${esc(R.topics[i].text)}</div>
      <div class="live-verdict">${v.ok === true ? CHECK : v.ok === false ? CROSS : ''}<span>${esc(v.line)}</span>${v.said ? rankSeal(v.said, 'sm') : ''}</div>
    </div>`;
  if (v.ok !== null) {
    flash((v.ok ? 'good' : 'bad') + (fresh ? '' : ' settled'));
    if (fresh) buzz(v.ok ? [40, 60, 40, 60, 90] : 260);
  }

  if (!ranker && mine?.ranks) {
    const right = flipped.filter(k => mine.ranks[k] === R.truth[k]).length;
    $('liveTally').innerHTML = `<b>${right}</b> of ${flipped.length} right so far`;
  }
  $('livePast').innerHTML = flipped.slice(0, -1).reverse().map(k => {
    const pv = verdict(k);
    return `<div class="c ${pv.ok === false ? 'no' : ''}">${rankSeal(R.truth[k])}<span class="t">${esc(R.topics[k].text)}</span>${pv.ok === true ? CHECK : pv.ok === false ? CROSS : ''}</div>`;
  }).join('');
}

// ---------------------------------------------------------------- standings + finale

function miniBoard(sorted, pl) {
  const meId = S.me.id;
  let shown = sorted.slice(0, 5);
  if (!shown.some(p => p.id === meId)) shown = [...shown, sorted.find(p => p.id === meId)].filter(Boolean);
  return `<div class="mini-board">${shown.map(p => `<div class="m ${p.id === meId ? 'me' : ''}"><span class="p">${pl[p.id]}</span>${avatarHTML(p)}<span class="n">${esc(p.name)}</span><span class="s">${p.score}</span></div>`).join('')}</div>`;
}

function buildBoard() {
  const ps = S.players;
  const m = me();
  const pa = placesBy(ps, 'score'), pb = placesBy(ps, 'prevScore');
  const last = S.last;
  const tools = hostTools([
    `<button class="btn" data-host="endGame">End game</button>`,
    `<button class="btn" data-host="next">${nextLabel()}</button>`,
  ]);
  if (S.settings.mode === 'coop') {
    const c = S.coop;
    app.innerHTML = `<div class="pscreen">${header()}
      <div class="center eyebrow" style="margin-top:1.6rem">The family vs. Scrooge</div>
      <div class="place-big ${c.family >= c.scrooge ? 'foil' : ''}">${c.family}<span style="font-size:.4em;color:var(--muted)"> to </span>${c.scrooge}</div>
      <p class="result-sub">You've placed ${m.score} ${m.score === 1 ? 'card' : 'cards'} right, ${ordinal(pa[m.id])} best in the family.</p>
      ${miniBoard(sortBy(ps, 'score'), pa)}${tools}</div>`;
    return;
  }
  const moved = pb[m.id] - pa[m.id];
  app.innerHTML = `<div class="pscreen">${header()}
    <div class="center eyebrow" style="margin-top:1.6rem">Your place</div>
    <div class="place-big ${pa[m.id] === 1 ? 'foil' : ''}">${ordinal(pa[m.id])}</div>
    ${S.roundNum > 1 && moved ? `<div class="mv ${moved > 0 ? 'up' : 'down'}">${moved > 0 ? `Up ${moved}` : `Down ${-moved}`}</div>` : ''}
    <p class="result-sub">${m.score} ${m.score === 1 ? 'point' : 'points'} among ${ps.length} players</p>
    ${miniBoard(sortBy(ps, 'score'), pa)}${tools}</div>`;
  if (moved > 0) buzz([30, 50, 30]);
}

function buildFinal() {
  const ps = S.players;
  const m = me();
  const pa = placesBy(ps, 'score');
  const tools = hostTools([`<button class="btn" data-host="playAgain">Play again</button>`]);
  if (S.settings.mode === 'coop') {
    const c = S.coop;
    const verdict = c.family > c.scrooge ? 'The family saved Christmas' : c.family < c.scrooge ? 'Scrooge wins this year' : 'A Christmas stalemate';
    app.innerHTML = `<div class="pscreen">${header()}<h1 class="big center" style="margin-top:2.4rem">${verdict}</h1>
      <p class="result-sub">The family ${c.family}, Scrooge ${c.scrooge}</p>
      <p class="sub center">You placed ${m.score} ${m.score === 1 ? 'card' : 'cards'} right, ${ordinal(pa[m.id])} best in the family.</p>${miniBoard(sortBy(ps, 'score'), pa)}${tools}</div>`;
    return;
  }
  const place = pa[m.id];
  app.innerHTML = `<div class="pscreen">${header()}
    <div class="center" style="margin-top:2rem">${rankSeal(Math.min(place, 5))}</div>
    <div class="place-big ${place === 1 ? 'foil' : ''}">${ordinal(place)}</div>
    <p class="result-sub">${m.score} ${m.score === 1 ? 'point' : 'points'}${m.perfects ? `, ${m.perfects} perfect ${m.perfects === 1 ? 'read' : 'reads'}` : ''}. ${place === 1 ? 'The star of Christmas.' : place <= 3 ? 'On the podium.' : 'Good game.'}</p>
    ${miniBoard(sortBy(ps, 'score'), pa)}${tools}</div>`;
  if (place === 1) buzz([50, 50, 50, 50, 200]);
}

// ---------------------------------------------------------------- start (after everything above is defined)

Net.token = localStorage.getItem('s2c_token');
Net.connect(hosting ? 'host' : 'player', st => {
  S = st;
  if (Net.token && Net.streamToken === Net.token && !st.me) { forget(); return; } // server restarted or we were removed
  try { render(); } catch (err) { console.error(err); key = ''; }
});
