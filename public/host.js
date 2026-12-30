// "Just run the screen": a phone that controls the TV without being a player. Loaded before play.js, which calls buildHost().
'use strict';
let hosting = localStorage.getItem('s2c_host') === '1';

function setHosting(on) {
  hosting = on;
  on ? localStorage.setItem('s2c_host', '1') : localStorage.removeItem('s2c_host');
  Net.role = on ? 'host' : 'player';
  key = '';
  Net.open();
}

const hostNames = ids => {
  const n = ids.map(id => esc(P(id)?.name || ''));
  return n.length > 4 ? `${n.slice(0, 3).join(', ')} and ${n.length - 3} more` : n.join(', ');
};
const hostGuests = () => S.players.length
  ? `<div class="mini-board host-list">${S.players.map(p => `<div class="m ${p.online ? '' : 'off'}">${avatarHTML(p)}<span class="n">${esc(p.name)}</span><button class="textlink" data-kick="${p.id}">Remove</button></div>`).join('')}</div>`
  : '';

let hostScene = '';
function buildHost() {
  if (S.role !== 'host') {
    hostScene = '';
    app.innerHTML = `<div class="pscreen host"><h1 class="big">Run the screen</h1>${hostCodeForm()}
      <div class="photo-actions"><button class="textlink" id="unhost">Play instead</button></div></div>`;
    wireHostCode();
    $('unhost').onclick = () => setHosting(false);
    return;
  }
  const scene = S.phase + S.roundNum, same = scene === hostScene && !!document.querySelector('.pscreen.host');
  hostScene = scene;
  const s = S.settings, r = S.round, n = S.players.length;
  const main = (act, label, off) => `<div class="actionbar"><button class="btn primary" data-host="${act}" ${off ? 'disabled' : ''}>${label}</button></div>`;
  const more = (act, label) => `<div class="host-tools"><div class="btns"><button class="btn" data-host="${act}">${label}</button></div></div>`;
  let body = '';

  if (S.phase === 'lobby') {
    body = `<h1 class="big">You're running the screen</h1>
      <p class="sub">You're not playing, so you won't be on the tree or in the scores. ${n ? `${n} ${n === 1 ? 'guest has' : 'guests have'} joined.` : 'Guests join by scanning the code on the TV.'}</p>
      <div class="setlist">${[['mode', 'Play'], ['rounds', 'Length'], ['deck', 'Topics'], ['timer', 'Timer']].map(([k, label]) =>
        `<label class="setrow"><span class="eyebrow">${label}</span><select data-set="${k}">${SETTING_OPTS[k].map(([v, l]) => `<option value="${v}" ${v === s[k] ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`).join('')}</div>
      <p class="note-small">${MODE_BLURB[s.mode]}</p>${n > 1 ? `<p class="note-small">${lengthNote()}</p>` : ''}
      ${hostGuests()}
      ${main('start', n < 2 ? 'Waiting for two guests' : 'Begin the game', n < 2)}`;
  } else if (S.phase === 'round') {
    const rk = esc(P(r.rankerId)?.name || '');
    const writing = r.topics.some(t => t.hidden);
    const missing = S.players.filter(p => p.id !== r.rankerId && !r.lockedIds.includes(p.id)).map(p => p.id);
    const line = writing ? `${rk} is writing in a card. The cards turn over when it's done.`
      : !r.rankerLocked ? `${rk} is ranking the cards.`
      : missing.length ? `${rk} has ranked. Waiting for ${hostNames(missing)}.` : 'Everyone is in.';
    body = `<h1 class="big"><em>${rk}</em> is the Ranker</h1><p class="sub">${line}</p>
      <div class="ptimer" id="ptimer"></div>
      <div class="progress"><b>${r.lockedIds.length} of ${n - 1}</b> guesses in</div>
      <p class="note-small">The TV reveals the answer by itself once everyone is in. If someone has left, use Reveal now, or remove them at the standings.</p>
      ${more('skipRanker', 'Skip this Ranker')}
      ${main('reveal', 'Reveal now', !r.rankerLocked)}`;
  } else if (S.phase === 'reveal') {
    body = r?.revealed
      ? `<h1 class="big">The cards are all out</h1><p class="sub">Move on when everyone has finished arguing.</p>${main('next', 'Show standings')}`
      : `<h1 class="big">Revealing on the TV</h1><p class="sub">Let it play out, or skip ahead.</p>${more('next', 'Skip to standings')}`;
  } else if (S.phase === 'leaderboard') {
    const last = S.last, left = S.turns - S.turn;
    body = `<h1 class="big">Standings are up</h1><p class="sub">${last ? 'That was the last turn of the last round.' : S.roundOver ? `Everyone has ranked. That's the end of round ${S.cycle} of ${S.cycles}.` : `${left} ${left === 1 ? 'person still has' : 'people still have'} to rank this round.`}</p>
      ${hostGuests()}
      ${last ? '' : more('endGame', 'End the game now')}
      ${main('next', nextLabel())}`;
  } else {
    body = `<h1 class="big">That's the game</h1><p class="sub">The final results are on the TV.</p>${main('playAgain', 'Play again')}`;
  }

  const y = window.scrollY;
  app.innerHTML = `<div class="pscreen host ${same ? 'still' : ''}">
    <div class="phead"><span class="who">Host</span><span class="meta">${S.phase === 'lobby' ? 'In the lobby' : `Round <b>${S.cycle}</b> of ${S.cycles} · turn ${S.turn} of ${S.turns}`}</span></div>
    ${body}
    ${S.phase === 'lobby' ? '<div class="photo-actions"><button class="textlink" id="unhost">Play instead</button></div>' : ''}
  </div>`;
  window.scrollTo(0, same ? y : 0);

  app.querySelectorAll('[data-set]').forEach(sel => sel.addEventListener('change', () => {
    const k = sel.dataset.set;
    Net.send('settings', { key: k, value: SETTING_OPTS[k].find(o => String(o[0]) === sel.value)[0] });
  }));
  app.querySelectorAll('[data-kick]').forEach(b => b.onclick = () => {
    const p = P(b.dataset.kick);
    if (p && confirm(`Remove ${p.name} from the game?`)) Net.send('kick', { target: p.id });
  });
  if ($('unhost')) $('unhost').onclick = async () => { await Net.send('unhost'); setHosting(false); };
  if (S.phase === 'round') { clearInterval(ptimer); ptimer = setInterval(paintTimer, 250); paintTimer(); }
}

// Everything the host screen shows, so it redraws only when something on it changed.
const hostKey = () => S.role !== 'host' ? 'host-code' : JSON.stringify(['host', S.phase, S.roundNum, S.cycle, S.turn, S.turns, S.last, S.settings,
  S.players.map(p => [p.id, p.photo, p.online]),
  S.round && [S.round.rankerId, S.round.rankerLocked, S.round.lockedIds, S.round.revealed, S.round.topics.some(t => t.hidden)]]);
