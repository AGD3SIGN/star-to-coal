// Shared helpers for the TV and phone screens.
'use strict';

const RANKS = {
  1: { name: 'The Star', place: 'First place' },
  2: { name: 'Second', place: 'Second place' },
  3: { name: 'Third', place: 'Third place' },
  4: { name: 'Fourth', place: 'Fourth place' },
  5: { name: 'The Coal', place: 'Fifth place' },
};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const sleep = ms => new Promise(r => setTimeout(r, ms));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- foil seals

// A certificate-style serrated seal: 44 teeth around a circle.
const SEAL_PATH = (() => {
  const teeth = 44, outer = 49, inner = 45.6;
  let d = '';
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? inner : outer;
    d += `${i ? 'L' : 'M'}${(50 + Math.cos(a) * r).toFixed(2)},${(50 + Math.sin(a) * r).toFixed(2)}`;
  }
  return d + 'Z';
})();

const starPath = (cx, cy, R, r = R * 0.42) => {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 ? r : R;
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rad).toFixed(2)},${(cy + Math.sin(a) * rad).toFixed(2)}`;
  }
  return d + 'Z';
};

const SEAL_RING = { 1: 'rgba(80,55,10,.55)', 2: 'rgba(40,45,50,.5)', 3: 'rgba(70,30,12,.5)', 4: 'rgba(241,220,160,.55)', 5: 'rgba(200,100,59,.75)' };

function rankSeal(r, cls = '') {
  if (!r) {
    return `<span class="seal blank ${cls}"><svg viewBox="0 0 100 100" aria-hidden="true">
      <path d="${SEAL_PATH}" fill="none" stroke="currentColor" stroke-width="1.2"/>
      <circle cx="50" cy="50" r="37" fill="none" stroke="currentColor" stroke-width=".8" stroke-dasharray="2 3"/></svg></span>`;
  }
  return `<span class="seal s${r} ${cls}" aria-label="${RANKS[r].name}"><svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="${SEAL_PATH}" fill="url(#seal${r})"/>
    <circle cx="50" cy="50" r="38" fill="none" stroke="${SEAL_RING[r]}" stroke-width="1"/>
    <circle cx="50" cy="50" r="35" fill="none" stroke="${SEAL_RING[r]}" stroke-width=".5"/>
    ${r === 1 ? `<path d="${starPath(50, 23, 6)}" class="seal-star"/>` : ''}
    <text x="50" y="${r === 1 ? 70 : 66}" text-anchor="middle">${r}</text>
  </svg><span class="sheen"></span></span>`;
}

// Gradients shared by every seal on the page.
document.body.insertAdjacentHTML('afterbegin', `
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="seal1" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#8a6a22"/><stop offset=".3" stop-color="#f3dfa2"/><stop offset=".55" stop-color="#c39a45"/><stop offset=".8" stop-color="#ecd08a"/><stop offset="1" stop-color="#7a5a18"/></linearGradient>
  <linearGradient id="seal2" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#6b7177"/><stop offset=".3" stop-color="#f1f3f4"/><stop offset=".55" stop-color="#a3aab0"/><stop offset=".8" stop-color="#e2e6e8"/><stop offset="1" stop-color="#5d6268"/></linearGradient>
  <linearGradient id="seal3" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#6a3620"/><stop offset=".3" stop-color="#eab48e"/><stop offset=".55" stop-color="#a9623c"/><stop offset=".8" stop-color="#dda07a"/><stop offset="1" stop-color="#5a2c17"/></linearGradient>
  <linearGradient id="seal4" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#3b0911"/><stop offset=".4" stop-color="#8e2a3b"/><stop offset=".7" stop-color="#6a1726"/><stop offset="1" stop-color="#2e070d"/></linearGradient>
  <radialGradient id="seal5" cx=".35" cy=".3" r=".8">
    <stop offset="0" stop-color="#3a3532"/><stop offset=".6" stop-color="#171514"/><stop offset="1" stop-color="#0a0908"/></radialGradient>
  <linearGradient id="foilText" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#a8832f"/><stop offset=".45" stop-color="#f3dfa2"/><stop offset="1" stop-color="#b8913f"/></linearGradient>
  <linearGradient id="coalG" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#4a4441"/><stop offset=".5" stop-color="#1c1917"/><stop offset="1" stop-color="#0b0a09"/></linearGradient>
  <radialGradient id="waxG" cx=".38" cy=".32" r=".75">
    <stop offset="0" stop-color="#c23a48"/><stop offset=".45" stop-color="#8e1d2c"/><stop offset=".85" stop-color="#5b1220"/><stop offset="1" stop-color="#3f0a15"/></radialGradient>
</defs></svg>`);

// A claret wax seal with an embossed star; the rim wobbles like real poured wax.
const WAX_PATH = (() => {
  const pts = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const r = 21 + Math.sin(i * 2.3) * 1.3 + Math.sin(i * 5.1) * 0.8;
    pts.push(`${(24 + Math.cos(a) * r).toFixed(2)} ${(24 + Math.sin(a) * r).toFixed(2)}`);
  }
  return 'M' + pts.join(' L') + ' Z';
})();
const waxSeal = (cls = '') => `<svg class="wax ${cls}" viewBox="0 0 48 48" aria-hidden="true">
  <path d="${WAX_PATH}" fill="url(#waxG)" stroke="#3a0b14" stroke-width="0.6" stroke-linejoin="round"/>
  <circle cx="24" cy="24" r="14.5" fill="none" stroke="rgba(0,0,0,0.28)" stroke-width="1.4"/>
  <circle cx="24" cy="24.6" r="14.5" fill="none" stroke="rgba(255,190,190,0.18)" stroke-width="0.8"/>
  <path d="${starPath(24, 25, 9.5)}" fill="rgba(255,200,200,0.16)" transform="translate(0.5 0.7)"/>
  <path d="${starPath(24, 25, 9.5)}" fill="#5d1320"/>
</svg>`;

const ICON_STAR = `<svg class="ico-star" viewBox="0 0 40 40" aria-hidden="true"><path d="${starPath(20, 21, 18)}" fill="url(#seal1)"/></svg>`;
const ICON_COAL = `<svg class="ico-coal" viewBox="0 0 40 34" aria-hidden="true">
  <path d="M5 21 L9 10 L19 4 L31 7 L37 18 L31 29 L15 31 Z" fill="url(#coalG)"/>
  <path d="M9 10 L18 16 L19 4 M18 16 L31 7 M18 16 L15 31 M18 16 L37 18" stroke="rgba(255,255,255,.14)" stroke-width=".8" fill="none"/>
  <path d="M15 31 L31 29 L37 18" stroke="#c8643b" stroke-width="1.3" fill="none" opacity=".85"/></svg>`;

const wordmark = (cls = '') =>
  `<div class="wordmark ${cls}"><span class="wm-star">${ICON_STAR}<span class="foil-text">Star</span></span><span class="wm-to">to</span><span class="wm-coal">Coal${ICON_COAL}</span></div>`;

// ---------------------------------------------------------------- monograms

// A player's photo if they took one (or a local preview `src`), otherwise their monogram.
const photoURL = p => p.src || (p.photo && p.id ? `/photo/${p.id}.jpg?v=${p.photo}` : '');
const avatarHTML = (p, cls = '') => {
  if (!p) return '';
  const url = photoURL(p);
  return url
    ? `<span class="mono has-photo ${cls}" style="--c:${p.color}"><img src="${esc(url)}" alt="" draggable="false"></span>`
    : `<span class="mono ${cls}" style="--c:${p.color}"><span>${esc(p.avatar)}</span></span>`;
};

// Competition ranking: ties share a place (1, 2, 2, 4…)
function placesBy(players, key) {
  const out = {};
  const sorted = [...players].sort((a, b) => b[key] - a[key]);
  sorted.forEach((p, i) => {
    out[p.id] = i > 0 && sorted[i - 1][key] === p[key] ? out[sorted[i - 1].id] : i + 1;
  });
  return out;
}

const sortBy = (players, key) =>
  [...players].sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name));

const ordinal = n => {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const SETTING_OPTS = {
  mode: [['ffa', 'Every player for themselves'], ['coop', 'The family vs. Scrooge']],
  rounds: [[1, '1 round'], [2, '2 rounds'], [3, '3 rounds'], [5, '5 rounds'], [10, '10 rounds']],
  timer: [[0, 'No timer'], [45, '45 seconds to guess'], [90, '90 seconds to guess']],
  deck: [['christmas', 'Christmas'], ['mix', 'Christmas & everyday'], ['everyday', 'Everyday']],
};
const settingLabel = (key, val) => (SETTING_OPTS[key].find(o => o[0] === val) || [, String(val)])[1];

// A round is once around the room. "Next turn" until everyone has ranked, then the next round.
const nextLabel = () => S.last ? 'Final results' : S.roundOver ? `Start round ${S.cycle + 1}` : 'Next turn';
const lengthNote = () => {
  const n = S.players.length, r = S.settings.rounds, turns = n * r;
  return `${r === 1 ? 'Everyone ranks once' : `${r} rounds, everyone ranks once in each`}: ${turns} turns, about ${Math.max(5, Math.round(turns * 1.6))} minutes`;
};

const MODE_BLURB = {
  ffa: 'Everyone guesses on their own phone. One point for each card in the right place, three more for a perfect five.',
  coop: "Everyone votes. The family's most popular answer for each card is played against Scrooge: right places score for the family, misses score for Scrooge.",
};

// ---------------------------------------------------------------- server connection

const Net = {
  role: 'player',
  token: null,                             // proves which player this phone is
  key: localStorage.getItem('s2c_key'),    // proves this device entered the host code
  es: null,
  onState: null,
  clockOffset: 0,
  connect(role, onState) {
    this.role = role;
    this.onState = onState;
    this.open();
  },
  open() {
    if (this.es) this.es.close();
    const q = new URLSearchParams({ role: this.role });
    if (this.token) q.set('token', this.token);
    if (this.key && this.role !== 'player') q.set('key', this.key);
    const es = this.es = new EventSource('/events?' + q);
    this.streamToken = this.token; // whose view this stream carries
    es.onmessage = e => {
      if (es !== this.es) return; // a message from a stream we already replaced
      const st = JSON.parse(e.data);
      if (st.build) {
        if (this.build && st.build !== this.build) { location.reload(); return; } // the game was updated
        this.build = st.build;
      }
      this.clockOffset = st.serverNow - Date.now();
      document.body.classList.remove('offline');
      this.onState(st);
    };
    this.es.onerror = () => document.body.classList.add('offline');
  },
  now() { return Date.now() + this.clockOffset; },
  async send(type, data = {}) {
    try {
      const res = await fetch('/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, type, role: this.role, token: this.token, key: this.key || undefined }),
      });
      const out = await res.json();
      if (!out.ok && out.error) toast(out.error);
      return out;
    } catch {
      toast('Connection lost. Reconnecting…');
      return { ok: false };
    }
  },
};

// Which cards a guess is for. Matches dealOf() in server.js.
const dealOf = r => r.topics.map(t => t.id + (t.writeIn ? '=' + t.text : '')).join(',');

// Host buttons change under the finger as the game moves on, so a double tap must not press the next one too.
let hostActAt = 0;
function hostAct(act) {
  if (Date.now() - hostActAt < 900) return;
  hostActAt = Date.now();
  return Net.send(act, { phase: S.phase, turn: S.roundNum, ranker: S.round?.rankerId });
}

// Asked of any device other than the game's own computer before it can be the TV or the host.
const hostCodeForm = () => `<label class="eyebrow" for="hostCode">Host code</label>
  <input id="hostCode" class="field" inputmode="numeric" maxlength="12" autocomplete="off" placeholder="0000">
  <p class="sub">On the computer running the game, press <b>H</b> on the TV screen to see it.</p>
  <button class="btn primary" id="hostCodeBtn">Continue</button>`;
function wireHostCode() {
  const inp = document.getElementById('hostCode'), btn = document.getElementById('hostCodeBtn');
  const go = async () => {
    if (!inp.value.trim()) return inp.focus();
    btn.disabled = true;
    const out = await Net.send('claimHost', { code: inp.value });
    btn.disabled = false;
    if (!out.ok) return inp.select();
    Net.key = out.key;
    localStorage.setItem('s2c_key', out.key);
    Net.open();
  };
  btn.onclick = go;
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
}

function toast(msg, ms = 2800) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), ms);
}

// Run a light sweep across any element with a .sheen child.
function sweep(el, delay = 0) {
  const s = el && el.querySelector('.sheen');
  if (!s) return;
  s.style.animation = 'none';
  void s.offsetWidth;
  s.style.animation = `sheen 1.4s ${delay}ms cubic-bezier(.4,0,.2,1)`;
}

// Revealing early ends the guessing, so it takes a second press while people are still guessing.
let revealAsked = { turn: 0, at: 0 };
function readyToReveal(S) {
  const r = S.round, missing = S.players.filter(p => p.id !== r.rankerId && !r.lockedIds.includes(p.id)).map(p => p.name);
  if (!missing.length || (revealAsked.turn === S.roundNum && Date.now() - revealAsked.at < 6000)) return true;
  revealAsked = { turn: S.roundNum, at: Date.now() };
  const who = missing.length > 3 ? `${missing.length} people` : missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing.at(-1)}` : missing[0];
  toast(`Still waiting for ${who}. Press again to reveal anyway`);
  return false;
}
