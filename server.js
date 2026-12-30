'use strict';
// Star to Coal — a party ranking game for the TV, with phones as controllers.
// Zero dependencies: run with `node server.js`, open http://localhost:3000/tv on the TV.

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const TOPICS = require('./topics');
const DECK_FILE = process.env.DECK_FILE || path.join(__dirname, 'deck-state.json');
const WRITE_IN = '*write-in*';
const WRITE_IN_COPIES = 15; // about one every three rounds
const WRITE_IN_BONUS = 2;
const DEAL_MS = 3000; // envelope, deal and flip on the TV

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const HAND = 5;
const PERFECT_BONUS = 3;

// Jewel tones for player monograms. Players pick one; a 17th+ player shares a color.
const COLORS = ['#A32B38', '#2E7656', '#3A6297', '#B5822B', '#6E4791', '#A9603F', '#347F80', '#94405A',
  '#58773A', '#7E6535', '#4B5891', '#A26D80', '#5F8496', '#8E3628', '#4C7366', '#82813A'];

// Monogram from a name: "Aunt Linda" -> "AL", "Grandma" -> "G"
function initials(name) {
  const words = name.split(/\s+/).filter(Boolean);
  const first = w => Array.from(w)[0] || '';
  return (words.length > 1 ? first(words[0]) + first(words[words.length - 1]) : first(words[0] || '?')).toUpperCase();
}

const SETTING_VALUES = {
  mode: ['ffa', 'coop'],
  rounds: [1, 2, 3, 5, 10],
  timer: [0, 45, 90],
  deck: ['christmas', 'mix', 'everyday'],
};

function lanAddress() {
  if (process.env.HOST_IP) return process.env.HOST_IP;
  const nets = os.networkInterfaces();
  for (const name of ['en0', 'en1', 'eth0', 'wlan0', ...Object.keys(nets)]) {
    for (const a of nets[name] || []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return 'localhost';
}
// Worked out each time, since the computer can join Wi-Fi late or be given a new address while the game runs.
const joinUrl = () => `http://${lanAddress()}:${PORT}/`;

// ---------------------------------------------------------------- who may do what
// The game's own computer is trusted as the TV. Any other device needs the host code to act as the TV or the host.
const HOST_CODE = process.env.HOST_CODE || String(crypto.randomInt(10000)).padStart(4, '0');
const hostKeys = new Set();     // handed out to devices that entered the code
const badCodes = new Map();     // address -> { n, until }
const MAX_PLAYERS = 40;
const MAX_STREAMS = 400;
const MAX_STREAMS_PER_DEVICE = 40; // some Wi-Fi extenders make every phone look like one device

const addrOf = req => (req.socket.remoteAddress || '').replace(/^::ffff:/, '');

function isThisComputer(req) {
  const ip = addrOf(req);
  const own = ip === '::1' || ip.startsWith('127.') || Object.values(os.networkInterfaces()).flat().some(a => a.address === ip);
  if (!own) return false;
  // A website open in this computer's browser must not be able to run the game, nor a tunnel that forwards strangers here.
  const host = String(req.headers.host || '');
  const name = host.replace(/:\d+$/, '').toLowerCase();
  if (name !== 'localhost' && name !== os.hostname().toLowerCase() && !/^(\d+\.){3}\d+$|^\[[0-9a-f:]+\]$/.test(name)) return false;
  if (req.headers.origin && req.headers.origin !== `http://${host}`) return false;
  return !['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']);
}

// The role a device really gets, whatever it asked for.
const grantedRole = (req, asked, key) =>
  (asked === 'tv' || asked === 'host') && (hostKeys.has(key) || isThisComputer(req)) ? asked : 'player';

function claimHost(req, code) {
  const ip = addrOf(req), now = Date.now();
  let bad = badCodes.get(ip);
  if (!bad || bad.until < now) bad = { n: 0, until: now + 60000 };
  if (bad.n >= 5) return { ok: false, error: 'Too many tries. Wait a minute, then try again.' };
  if (String(code || '').trim() !== HOST_CODE) {
    bad.n++; badCodes.set(ip, bad);
    return { ok: false, error: "That isn't the host code" };
  }
  badCodes.delete(ip);
  const key = crypto.randomBytes(16).toString('hex');
  hostKeys.add(key);
  return { ok: true, quiet: true, key };
}

// ---------------------------------------------------------------- state

const players = new Map(); // id -> player
const tokens = new Map();  // private token -> player id. The id is public; only the token lets a phone act as that player.
// Selfies: kept in memory as small JPEGs, served at /photo/<id>.jpg so the state stream stays light.
const photos = new Map();      // player id -> Buffer
const MAX_PHOTO = 120 * 1024;
let order = [];            // player ids in join order (Ranker rotation)
let topicSeq = 0;
const conns = new Set();   // open event streams: { res, role, pid, addr }

const game = {
  phase: 'lobby', // lobby | round | reveal | leaderboard | final
  settings: { mode: 'ffa', rounds: 1, timer: 0, deck: 'christmas' },
  vip: null,      // the player whose phone also gets host buttons
  hosted: false,  // someone is running the screen without playing, so no player gets host buttons
  roundNum: 0,           // turns played so far, across all rounds
  cycle: 0,              // the round we're in, as shown to players
  ranked: new Set(),     // who has had their turn as Ranker this round
  deferred: new Set(),   // who was skipped once this round
  round: null,
  reveal: null,
  coop: { family: 0, scrooge: 0, prevFamily: 0, prevScrooge: 0 },
  deck: [],
};

let autoTimer = null;
let deadlineTimer = null;
let revealFallback = null;

const shuffle = a => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// The deck keeps its place between games and server restarts, so cards don't come back
// until every other card has been played. When it runs out, it is reshuffled with the
// most recently played cards kept to the bottom.
function poolFor(d) {
  const base = d === 'christmas' ? TOPICS.christmas : d === 'everyday' ? TOPICS.everyday
    : [...TOPICS.christmas, ...TOPICS.everyday];
  return [...new Set(base), ...Array(WRITE_IN_COPIES).fill(WRITE_IN)];
}

function buildDeck() {
  const d = game.settings.deck;
  const recent = new Set(game.recent || []);
  const fresh = shuffle(poolFor(d).filter(t => t === WRITE_IN || !recent.has(t)));
  const stale = shuffle(poolFor(d).filter(t => t !== WRITE_IN && recent.has(t)));
  game.deck = [...stale, ...fresh]; // drawn from the end
  game.played = [];
  game.deckKey = d;
  saveDeck();
}

function saveDeck() {
  try { fs.writeFileSync(DECK_FILE, JSON.stringify({ writeIns: WRITE_IN_COPIES, deckKey: game.deckKey, deck: game.deck, recent: game.recent, played: game.played })); } catch {}
}

function loadDeck() {
  try {
    const st = JSON.parse(fs.readFileSync(DECK_FILE, 'utf8'));
    const pool = new Set(poolFor(st.deckKey));
    game.deckKey = st.deckKey;
    game.deck = (st.deck || []).filter(t => pool.has(t));
    game.recent = st.recent || [];
    // Every card played since the last full shuffle. Older saves didn't keep it: there, any card missing from the deck was played.
    game.played = st.played || [...pool].filter(t => t !== WRITE_IN && !game.deck.includes(t));
    // cards added to topics.js since the last save join the unplayed part of the deck
    const known = new Set([...game.deck, ...game.recent, ...game.played]);
    const added = [...pool].filter(t => t !== WRITE_IN && !known.has(t));
    const recount = st.writeIns !== WRITE_IN_COPIES; // the number of write-ins was changed: give the unplayed part its share
    if (added.length || recount) {
      let deck = [...game.deck, ...added];
      if (recount) {
        deck = deck.filter(t => t !== WRITE_IN);
        deck.push(...Array(Math.round(WRITE_IN_COPIES * deck.length / (pool.size - 1))).fill(WRITE_IN));
      }
      game.deck = shuffle(deck);
      saveDeck();
    }
  } catch {}
}

function ensureDeck() {
  if (game.deckKey !== game.settings.deck || !game.deck.length) buildDeck();
}

function draw(hand = []) {
  // the next card this hand doesn't already have; at most one write-in, even when they're all that's left in the deck
  const fits = t => t === WRITE_IN ? !hand.some(h => h.writeIn) : !hand.some(h => h.text === t);
  ensureDeck();
  let at = game.deck.findLastIndex(fits);
  if (at < 0) { buildDeck(); at = game.deck.findLastIndex(fits); }
  const [text] = game.deck.splice(at, 1);
  if (text !== WRITE_IN) {
    game.recent = [...(game.recent || []), text].slice(-120);
    game.played.push(text);
  }
  saveDeck();
  return text === WRITE_IN
    ? { id: 't' + (++topicSeq), text: '', writeIn: true }
    : { id: 't' + (++topicSeq), text };
}

// Which cards a guess was made for, including what a write-in says. common.js has the same function for the phones.
const dealOf = r => r.topics.map(t => t.id + (t.writeIn ? '=' + t.text : '')).join(',');
const writeInPending = r => r.topics.some(t => t.writeIn && !t.text);

const isOnline = id => [...conns].some(c => c.pid === id);
const isPerm = a => Array.isArray(a) && a.length === HAND && [...a].sort().join() === '1,2,3,4,5';

function scorePlayer(p) {
  p.score = 0; p.prevScore = 0; p.lastPts = 0; p.lastCorrect = null; p.perfects = 0; p.correctTotal = 0;
}

// ---------------------------------------------------------------- views

// Changes whenever a game file changes, so open phones and TVs reload onto the new version.
let buildCache = { at: 0, id: '' };
function buildId() {
  if (Date.now() - buildCache.at < 2000) return buildCache.id;
  let m = 0;
  for (const f of fs.readdirSync(path.join(__dirname, 'public'))) {
    try { m = Math.max(m, fs.statSync(path.join(__dirname, 'public', f)).mtimeMs); } catch {}
  }
  buildCache = { at: Date.now(), id: Math.round(m).toString(36) };
  return buildCache.id;
}

function publicState() {
  const r = game.round;
  return {
    build: buildId(),
    phase: game.phase,
    settings: game.settings,
    vip: game.hosted ? null : game.vip,
    roundNum: game.roundNum,
    cycle: game.cycle, cycles: game.settings.rounds,
    turn: order.length - waiting().length, turns: order.length,
    roundOver: !waiting().length, last: isLastTurn(),
    joinUrl: joinUrl(),
    serverNow: Date.now(),
    colors: COLORS,
    players: order.map(id => {
      const p = players.get(id);
      return {
        id, name: p.name, avatar: p.avatar, color: p.color, photo: p.photo || 0,
        score: p.score, prevScore: p.prevScore, lastPts: p.lastPts, lastCorrect: p.lastCorrect,
        perfects: p.perfects, correctTotal: p.correctTotal, online: isOnline(id),
      };
    }),
    round: r && {
      rankerId: r.rankerId,
      // while a write-in is unwritten every card is face down, so no device is sent the faces
      topics: writeInPending(r) ? r.topics.map(t => ({ id: t.id, text: '', hidden: true, writeIn: !!t.writeIn })) : r.topics,
      facesAt: r.facesAt,          // when phones may turn their cards over, in step with the TV
      swapsLeft: r.swapsLeft,
      rankerLocked: !!r.truth,     // never the ranking itself until the reveal
      lockedIds: Object.keys(r.guesses),
      deadline: r.deadline,
      revealed: r.revealed,
      flipped: r.flipped,          // card indexes the TV has turned over, in order
    },
    reveal: game.phase === 'round' || game.phase === 'lobby' ? null : game.reveal,
    coop: game.coop,
  };
}

function privateState(id) {
  const r = game.round;
  return {
    id,
    guess: (r && r.guesses[id]) || null,
    ranking: r && r.rankerId === id ? r.truth : null,
  };
}

let broadcastQueued = false;
function broadcast() {
  if (broadcastQueued) return;
  broadcastQueued = true;
  setImmediate(() => {
    broadcastQueued = false;
    const pub = publicState();
    for (const c of conns) push(c, pub);
  });
}

function push(c, pub = publicState()) {
  const me = c.pid && players.has(c.pid) ? privateState(c.pid) : null;
  c.res.write(`data: ${JSON.stringify({ ...pub, me, role: c.role, hostCode: c.role === 'tv' ? HOST_CODE : undefined })}\n\n`);
}

// ---------------------------------------------------------------- game flow

// A round is once around the room: everyone ranks once while everyone else guesses. Each Ranker's go is a turn.
// `ranked` holds who has had their turn this round; `deferred` holds who was skipped and will be asked again at the end of it.
const waiting = () => order.filter(id => !game.ranked.has(id));
const isLastTurn = () => game.cycle >= game.settings.rounds && !waiting().length;

function nextRanker() {
  if (!waiting().length) { game.cycle++; game.ranked.clear(); game.deferred.clear(); }
  const w = waiting();
  // A sleeping phone or a skipped guest goes to the back of the round, never out of it.
  const id = w.find(x => isOnline(x) && !game.deferred.has(x)) || w.find(isOnline) || w.find(x => !game.deferred.has(x)) || w[0];
  game.ranked.add(id);
  return id;
}

function nextTurn() {
  if (isLastTurn()) { clearTimers(); game.phase = 'final'; }
  else startRound();
}

function startRound() {
  clearTimers();
  if (!order.length) { toLobby(); return; }
  game.phase = 'round';
  game.roundNum++;
  const topics = [];
  for (let i = 0; i < HAND; i++) topics.push(draw(topics));
  game.round = {
    rankerId: nextRanker(), topics, swapsLeft: 2,
    truth: null, guesses: {}, drafts: {}, deadline: null, revealed: false, flipped: [],
    facesAt: Date.now() + DEAL_MS,
  };
  game.reveal = null;
}

function clearTimers() {
  clearTimeout(autoTimer); clearTimeout(deadlineTimer); clearTimeout(revealFallback);
}

// Everyone who has joined gets to guess, even if their phone has gone to sleep. The host can reveal early if someone has left.
function everyoneIn(r) {
  const guessers = order.filter(id => id !== r.rankerId);
  return !!r.truth && guessers.length > 0 && guessers.every(id => r.guesses[id]);
}

function checkAutoReveal() {
  clearTimeout(autoTimer);
  const r = game.round;
  if (game.phase !== 'round' || !r || !everyoneIn(r)) return;
  autoTimer = setTimeout(() => {
    if (game.round === r && game.phase === 'round' && everyoneIn(r)) { doReveal(); broadcast(); }
  }, 1800);
}

// Co-op: the family's answer is the most popular rank for each card, kept as a valid 1–5 order.
function groupAnswer(guesses) {
  if (!guesses.length) return null;
  const pairs = [];
  for (let t = 0; t < HAND; t++) {
    for (let rank = 1; rank <= HAND; rank++) {
      pairs.push({ t, rank, n: guesses.filter(g => g[t] === rank).length, tie: Math.random() });
    }
  }
  pairs.sort((a, b) => b.n - a.n || a.tie - b.tie);
  const out = Array(HAND).fill(null);
  const usedRank = new Set();
  for (const p of pairs) {
    if (out[p.t] === null && !usedRank.has(p.rank)) { out[p.t] = p.rank; usedRank.add(p.rank); }
  }
  return out;
}

function doReveal() {
  const r = game.round;
  clearTimers();
  game.phase = 'reveal';
  const coop = game.settings.mode === 'coop';
  const wi = r.topics.findIndex(t => t.writeIn);
  for (const p of players.values()) { p.prevScore = p.score; p.lastPts = 0; p.lastCorrect = null; }

  const results = [];
  for (const id of order) {
    if (id === r.rankerId) continue;
    const p = players.get(id);
    const g = r.guesses[id] || r.drafts[id] || null; // all five placed but never sealed still counts
    if (!g) { results.push({ id, ranks: null, correct: 0, pts: 0 }); continue; }
    const correct = g.filter((v, i) => v === r.truth[i]).length;
    const bonus = wi >= 0 && g[wi] === r.truth[wi] ? WRITE_IN_BONUS : 0;
    const pts = correct + (!coop && correct === HAND ? PERFECT_BONUS : 0) + (coop ? 0 : bonus);
    p.score += pts; p.correctTotal += correct; p.lastPts = pts; p.lastCorrect = correct;
    if (correct === HAND) p.perfects++;
    results.push({ id, ranks: g, correct, pts, bonus, unsealed: !r.guesses[id] });
  }

  let group = null, groupCorrect = null, groupBonus = 0;
  if (coop) {
    group = groupAnswer(results.filter(x => x.ranks).map(x => x.ranks));
    groupCorrect = group ? group.filter((v, i) => v === r.truth[i]).length : 0;
    const c = game.coop;
    c.prevFamily = c.family; c.prevScrooge = c.scrooge;
    groupBonus = wi >= 0 && group && group[wi] === r.truth[wi] ? WRITE_IN_BONUS : 0;
    c.family += groupCorrect + groupBonus; c.scrooge += HAND - groupCorrect;
  }

  game.reveal = {
    roundNum: game.roundNum, rankerId: r.rankerId, topics: r.topics, truth: r.truth,
    results, group, groupCorrect, groupBonus, writeIn: wi, writeInBonus: WRITE_IN_BONUS,
  };
  // If the TV never reports the animation finished, let phones show results anyway.
  revealFallback = setTimeout(() => { if (game.round === r) { r.revealed = true; broadcast(); } }, 45000);
}

function toLobby() {
  clearTimers();
  game.phase = 'lobby'; game.round = null; game.reveal = null; game.roundNum = 0;
}

function resetScores() {
  for (const p of players.values()) scorePlayer(p);
  game.coop = { family: 0, scrooge: 0, prevFamily: 0, prevScrooge: 0 };
}

function removePlayer(id) {
  players.delete(id);
  for (const [token, pid] of tokens) if (pid === id) tokens.delete(token);
  photos.delete(id);
  order = order.filter(x => x !== id);
  if (game.vip === id) game.vip = order[0] || null;
  if (!order.length) { toLobby(); return; }
  const r = game.round;
  if (r) {
    delete r.guesses[id]; delete r.drafts[id];
    if (game.phase === 'round' && r.rankerId === id) { game.roundNum--; nextTurn(); return; }
  }
  checkAutoReveal();
}

// ---------------------------------------------------------------- actions

function act(from, a) {
  const me = from.pid ? players.get(from.pid) : null;
  const isHost = from.role === 'tv' || from.role === 'host' || (me && me.id === game.vip && !game.hosted);
  const r = game.round;
  const fail = error => ({ ok: false, error });

  switch (a.type) {
    case 'join': {
      let name = String(a.name || '').replace(/\s+/g, ' ').trim().slice(0, 16);
      if (!name) return fail('Please enter a name');
      if (players.size >= MAX_PLAYERS) return fail(`The game is full (${MAX_PLAYERS} players)`);
      const taken = new Set([...players.values()].map(p => p.name.toLowerCase()));
      let base = name, n = 2;
      while (taken.has(name.toLowerCase())) name = `${base} ${n++}`;
      const usedColors = new Set([...players.values()].map(p => p.color));
      const color = COLORS.includes(a.color) && !usedColors.has(a.color) ? a.color
        : COLORS.find(x => !usedColors.has(x)) || COLORS[order.length % COLORS.length];
      const id = crypto.randomBytes(8).toString('hex');
      const p = { id, name, avatar: initials(name), color };
      scorePlayer(p);
      players.set(id, p);
      order.push(id);
      if (!game.vip) game.vip = id;
      const token = crypto.randomBytes(16).toString('hex');
      tokens.set(token, id);
      return { ok: true, token };
    }

    case 'photo': {
      if (!me) return fail('Not in the game');
      if (a.data == null) { photos.delete(me.id); me.photo = 0; return { ok: true }; }
      const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(a.data));
      const buf = m && Buffer.from(m[1], 'base64');
      if (!buf || buf.length > MAX_PHOTO || buf[0] !== 0xff || buf[1] !== 0xd8) return fail('That photo could not be used. Try again.');
      photos.set(me.id, buf);
      me.photo = (me.photo || 0) + 1;
      return { ok: true };
    }

    case 'leave':
      if (!me) return fail('Not in the game');
      removePlayer(me.id);
      return { ok: true };

    case 'unhost':
      if (from.role !== 'host') return fail('Not the host');
      game.hosted = [...conns].filter(c => c.role === 'host').length > 1; // unless someone else is hosting too
      return { ok: true };

    case 'kick':
      if (!isHost) return fail('Only the host can do that');
      if (!players.has(a.target)) return fail('No such player');
      removePlayer(a.target);
      return { ok: true };

    case 'settings': {
      if (!isHost) return fail('Only the host can do that');
      if (game.phase !== 'lobby') return fail('Settings can only change in the lobby');
      const allowed = SETTING_VALUES[a.key];
      if (!allowed || !allowed.includes(a.value)) return fail('Bad setting');
      game.settings = { ...game.settings, [a.key]: a.value };
      return { ok: true };
    }

    case 'start':
      if (!isHost) return fail('Only the host can do that');
      if (game.phase !== 'lobby') return fail('Game already started');
      if (order.length < 2) return fail('Need at least 2 players');
      resetScores();
      game.roundNum = 0;
      game.cycle = 1;
      game.ranked.clear();
      game.deferred.clear();
      ensureDeck();
      startRound();
      return { ok: true };

    case 'swap': {
      if (game.phase !== 'round' || !me || r.rankerId !== me.id) return fail('Only the Ranker can swap');
      if (r.truth) return fail('Unlock your ranking first');
      const i = a.index;
      if (!(i >= 0 && i < HAND) || r.swapsLeft <= 0) return fail('No swaps left');
      if (writeInPending(r)) r.facesAt = Date.now() + 900;
      r.topics[i] = draw(r.topics.filter((_, k) => k !== i));
      r.swapsLeft--;
      r.guesses = {}; r.drafts = {}; // the cards changed, so everyone guesses again
      return { ok: true };
    }

    case 'writeIn': {
      if (game.phase !== 'round' || !me || r.rankerId !== me.id) return fail('Only the Ranker writes in a card');
      if (r.truth) return fail('Unlock your ranking first');
      const t = r.topics[a.index];
      if (!t || !t.writeIn) return fail('That card is not a write-in');
      const text = String(a.text || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (!text) return fail('Write something on the card');
      if (r.topics.some(o => o !== t && o.text.toLowerCase() === text.toLowerCase())) return fail('That one is already one of the five cards');
      if (!t.text) r.facesAt = Date.now() + 900; // every card turns over now
      if (t.text !== text) { t.text = text; r.guesses = {}; r.drafts = {}; }
      return { ok: true };
    }

    case 'rank':
      if (game.phase !== 'round' || !me || r.rankerId !== me.id) return fail('You are not the Ranker');
      if (!isPerm(a.ranks)) return fail('Rank all five cards');
      if (writeInPending(r)) return fail('Write in your own card first');
      r.truth = a.ranks.map(Number);
      if (game.settings.timer) {
        r.deadline = Date.now() + game.settings.timer * 1000;
        clearTimeout(deadlineTimer);
        deadlineTimer = setTimeout(() => {
          if (game.round === r && game.phase === 'round' && r.truth) { doReveal(); broadcast(); }
        }, game.settings.timer * 1000);
      }
      checkAutoReveal();
      return { ok: true };

    case 'unrank':
      if (game.phase !== 'round' || !me || r.rankerId !== me.id) return fail('You are not the Ranker');
      r.truth = null; r.deadline = null;
      clearTimeout(deadlineTimer); clearTimeout(autoTimer);
      return { ok: true };

    case 'guess':
      if (game.phase !== 'round' || !me) return fail('Not guessing right now');
      if (r.rankerId === me.id) return fail('The Ranker does not guess');
      if (writeInPending(r)) return fail('Wait for the Ranker to write in their card');
      if (a.deal !== dealOf(r)) return fail('The cards just changed. Check your order, then seal it.');
      if (!isPerm(a.ranks)) return fail('Rank all five cards');
      r.guesses[me.id] = a.ranks.map(Number);
      checkAutoReveal();
      return { ok: true };

    // The order on a guesser's screen before they seal it, so a reveal never costs them their points.
    case 'draft':
      if (game.phase !== 'round' || !me || r.rankerId === me.id || writeInPending(r)) return { ok: true, quiet: true };
      if (a.deal !== dealOf(r)) return { ok: true, quiet: true }; // for cards that have since changed
      if (isPerm(a.ranks)) r.drafts[me.id] = a.ranks.map(Number); else delete r.drafts[me.id];
      return { ok: true, quiet: true };

    case 'unguess':
      if (game.phase !== 'round' || !me) return fail('Not guessing right now');
      if (r.guesses[me.id]) r.drafts[me.id] = r.guesses[me.id];
      delete r.guesses[me.id];
      clearTimeout(autoTimer);
      return { ok: true };

    case 'reveal':
      if (!isHost) return fail('Only the host can do that');
      if (game.phase !== 'round' || !r.truth) return fail('The Ranker has not locked in yet');
      doReveal();
      return { ok: true };

    case 'revealStep': {
      // The TV reports each card as it turns over, so phones can react at the same moment.
      if (from.role !== 'tv') return fail('Only the TV can do that');
      const i = Number(a.index);
      if (game.phase !== 'reveal' || !r || !Number.isInteger(i) || i < 0 || i >= HAND) return fail('Not revealing');
      if (!r.flipped.includes(i)) r.flipped.push(i);
      return { ok: true };
    }

    case 'revealDone':
      if (from.role !== 'tv') return fail('Only the TV can do that');
      if (game.phase === 'reveal' && r) r.revealed = true;
      return { ok: true };

    case 'skipRanker':
      if (!isHost) return fail('Only the host can do that');
      if (game.phase !== 'round') return fail('Not in a round');
      if (a.ranker !== r.rankerId) return { ok: true, quiet: true }; // someone else already skipped them
      // Back to the end of this round, unless they've been skipped already or there's nobody left to go before them.
      if (!game.deferred.has(r.rankerId) && waiting().length) { game.deferred.add(r.rankerId); game.ranked.delete(r.rankerId); }
      game.roundNum--;
      nextTurn();
      return { ok: true };

    case 'next':
      if (!isHost) return fail('Only the host can do that');
      // Two presses, or two hosts pressing together, move the game on once.
      if (a.phase !== game.phase || a.turn !== game.roundNum) return { ok: true, quiet: true };
      if (game.phase === 'reveal') { if (r) r.revealed = true; game.phase = 'leaderboard'; }
      else if (game.phase === 'leaderboard') {
        nextTurn();
      } else return fail('Nothing to advance');
      return { ok: true };

    case 'endGame':
      if (!isHost) return fail('Only the host can do that');
      if (game.phase === 'lobby') return fail('Game has not started');
      clearTimers();
      game.phase = 'final';
      return { ok: true };

    case 'playAgain':
      if (!isHost) return fail('Only the host can do that');
      resetScores();
      toLobby();
      return { ok: true };

    default:
      return fail('Unknown action');
  }
}

// ---------------------------------------------------------------- http

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.json': 'application/json',
};

// If the host's phone goes away and stays away, the first guest gets the host buttons back.
const HOST_GRACE_MS = Number(process.env.HOST_GRACE_MS) || 5 * 60000;
function hostLeft() {
  setTimeout(() => {
    if (game.hosted && ![...conns].some(c => c.role === 'host')) { game.hosted = false; broadcast(); }
  }, HOST_GRACE_MS);
}

function openStream(req, res, url) {
  const addr = addrOf(req), q = url.searchParams;
  if (conns.size >= MAX_STREAMS) { res.writeHead(503); return res.end(); }
  const same = [...conns].filter(c => c.addr === addr);
  if (same.length >= MAX_STREAMS_PER_DEVICE) same[0].res.end(); // its oldest one makes room
  res.writeHead(200, {
    'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive',
  });
  res.write('retry: 1500\n\n');
  const role = grantedRole(req, q.get('role'), q.get('key'));
  if (role === 'host') game.hosted = true;
  const c = { res, role, pid: tokens.get(q.get('token')) || null, addr };
  conns.add(c);
  push(c);
  broadcast(); // online status changed
  const beat = setInterval(() => res.write(': ping\n\n'), 15000);
  res.on('close', () => {
    clearInterval(beat);
    conns.delete(c);
    if (c.role === 'host') hostLeft();
    broadcast();
    checkAutoReveal();
  });
}

function handleApi(req, res) {
  let body = '';
  req.on('data', chunk => {
    body += chunk;
    if (body.length > 200000) req.destroy();
  });
  req.on('end', () => {
    let result;
    try {
      const a = JSON.parse(body || '{}');
      result = a.type === 'claimHost' ? claimHost(req, a.code)
        : act({ role: grantedRole(req, a.role, a.key), pid: tokens.get(a.token) || null }, a);
    } catch (e) {
      result = { ok: false, error: 'Bad request' };
    }
    if (result.ok && !result.quiet) broadcast();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(result));
  });
}

const server = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch { res.writeHead(400); return res.end('Bad address'); }
  if (url.pathname === '/events') return openStream(req, res, url);
  if (url.pathname === '/api' && req.method === 'POST') return handleApi(req, res);
  const ph = /^\/photo\/([0-9a-f]{16})\.jpg$/.exec(url.pathname);
  if (ph) {
    const buf = photos.get(ph[1]);
    if (!buf) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' });
    return res.end(buf);
  }

  let p = url.pathname;
  if (p === '/') p = '/play.html';
  else if (p === '/tv') p = '/tv.html';
  const file = path.normalize(path.join(PUBLIC_DIR, p));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// Log each new device the first time it connects, to help when a phone can't reach the game.
const seenAddrs = new Set();
server.on('connection', sock => {
  const ip = (sock.remoteAddress || '').replace(/^::ffff:/, '');
  if (!seenAddrs.has(ip)) { seenAddrs.add(ip); console.log(`  Device connected: ${ip}`); }
});

loadDeck();

// Keep the QR code right if the computer's address changes.
let lastJoinUrl = joinUrl();
setInterval(() => { const u = joinUrl(); if (u !== lastJoinUrl) { lastJoinUrl = u; broadcast(); } }, 5000).unref();

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n  ⭐  STAR TO COAL  🪨\n');
  console.log(`  TV screen:    http://localhost:${PORT}/tv`);
  console.log(`  Phones join:  ${joinUrl()}`);
  console.log(`  Host code:    ${HOST_CODE}  (to run the screen from a phone)`);
  console.log('\n  Keep this window open while you play. Press Ctrl+C to quit.\n');
});
