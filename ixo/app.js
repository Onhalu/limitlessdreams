import * as E from './game-engine.js';

const $ = (id) => document.getElementById(id);
const BACK = './assets/card-back.webp';

let bots = 1;
let state = null;
let ui = resetUi();
let timer = null;

function resetUi() {
  return { selectedHand: null, selectedBank: null, hoverHand: null, exchangeMode: false };
}

// ---------- Pomocné ----------
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function faceImg(card, cls = '') { return '<img class="' + cls + '" src="' + E.cardImage(card) + '" alt="' + esc(E.cardLabel(card)) + '" loading="eager" />'; }
function points(p) { return E.scoreBank(p.bank).points; }
function plural(n, one, few, many) { return n === 1 ? one : (n >= 2 && n <= 4 ? few : many); }
function nameOf(id) { return state.players[id].name; }

function playDescription(prim, card) {
  const r = E.analyzePlay(prim, card);
  return prim.dec + ' × ' + card.dec + ' = ' + r.octal + '₈ → ' + r.endSymbol;
}
function shownPrimForDesc() { return state.prim || state.lastPrim; }
function tierShort(r) {
  return E.TIER_NAMES[r.tier].toLowerCase();
}

// ---------- Úvod ----------
document.querySelectorAll('.seg').forEach(btn => {
  btn.addEventListener('click', () => {
    bots = Number(btn.dataset.bots);
    document.querySelectorAll('.seg').forEach(b => {
      const on = b === btn;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  });
});
$('btn-play').addEventListener('click', () => startGame());
$('btn-again').addEventListener('click', () => { hide($('result-modal')); startGame(); });
$('btn-result-menu').addEventListener('click', () => { hide($('result-modal')); showMenu(); });
$('btn-menu').addEventListener('click', () => showMenu());
$('btn-rules').addEventListener('click', openRules);
$('btn-rules-game').addEventListener('click', openRules);
$('rules-close').addEventListener('click', () => hide($('rules-modal')));
$('rules-modal').addEventListener('click', (e) => { if (e.target === $('rules-modal')) hide($('rules-modal')); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide($('rules-modal')); });

function show(el) { el.hidden = false; }
function hide(el) { el.hidden = true; }

function openRules() { buildOctalTable(); show($('rules-modal')); }

function buildOctalTable() {
  const box = $('octal-table');
  if (box.dataset.built) return;
  const sym = (v) => E.SYMBOL[v];
  let h = '<table class="octal"><tr><th>prim × karta</th>' + E.VALUES.map(v => '<th>' + sym(v) + '</th>').join('') + '</tr>';
  for (const a of E.VALUES) {
    h += '<tr><th>' + sym(a) + '</th>';
    for (const b of E.VALUES) {
      const oct = (E.DEC[a] * E.DEC[b]).toString(8);
      const last = oct[oct.length - 1];
      const special = last === '1' || last === '0' || last === '4';
      const label = special ? (last === '1' ? 'I' : last === '0' ? 'O' : 'X') : last;
      h += '<td class="' + (special ? 'special' : '') + '" title="' + E.DEC[a] + ' × ' + E.DEC[b] + ' = ' + oct + '₈">' + label + '</td>';
    }
    h += '</tr>';
  }
  h += '</table>';
  box.innerHTML = h;
  box.dataset.built = '1';
}

function showMenu() {
  clearTimeout(timer);
  hide($('screen-game'));
  show($('screen-start'));
}

function startGame() {
  clearTimeout(timer);
  state = E.createGame({ bots, seed: (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0 });
  ui = resetUi();
  hide($('screen-start'));
  show($('screen-game'));
  render();
  scheduleBots();
}

// ---------- Boti ----------
function humanPending() {
  if (!state) return false;
  if (state.phase === 'exchange') return E.currentExchangePlayer(state) === 0;
  if (state.phase === 'play' || state.phase === 'shootout') return E.pendingPlayers(state).includes(0);
  return false;
}

function scheduleBots() {
  clearTimeout(timer);
  if (!state || state.phase === 'gameover' || state.phase === 'reveal') return;
  if (humanPending()) return;
  timer = setTimeout(() => {
    if (!state) return;
    const acted = E.stepBots(state);
    render();
    if (acted) scheduleBots();
  }, 650);
}

// ---------- Vykreslení ----------
function render() {
  if (!state) return;
  $('round-label').textContent = state.phase === 'gameover' ? 'Konec hry' : 'Kolo ' + state.round;
  renderOpponents();
  renderTable();
  renderMe();
  renderStatus();
  renderActions();
  if (state.phase === 'gameover') showResults();
}

function bankHtml(bank, selectable = false) {
  if (!bank.length) return '<span class="empty">prázdný</span>';
  return bank.map(c => '<img class="card-mini' + (ui.selectedBank === c.id ? ' selected' : '') + '" src="' + E.cardImage(c) + '" alt="' + esc(E.cardLabel(c)) + '" title="' + esc(E.cardLabel(c)) + '" data-bank="' + c.id + '" />').join('');
}

function renderOpponents() {
  const box = $('opponents');
  const opps = state.players.filter(p => p.isBot);
  box.classList.toggle('many', opps.length > 1);
  const exNow = state.phase === 'exchange' ? E.currentExchangePlayer(state) : null;
  box.innerHTML = opps.map(p => {
    const active = exNow === p.id;
    const winner = state.phase === 'reveal' && state.lastResult && state.lastResult.winner === p.id;
    const backs = Array.from({ length: p.hand.length }, () => '<img class="mini-back" src="' + BACK + '" alt="" />').join('');
    const exchanged = state.exchanged.some(e => e.player === p.id);
    return '<div class="opponent' + (active ? ' active' : '') + (winner ? ' winner' : '') + '">' +
      '<div class="opp-head"><span class="name">' + esc(p.name) + '</span>' +
      (state.startPlayer === p.id && state.phase !== 'gameover' ? '<span class="tag">začíná</span>' : '') +
      (exchanged ? '<span class="tag">vyměnil</span>' : '') +
      '<span class="spacer"></span><span class="chip">' + points(p) + ' b.</span></div>' +
      '<div class="opp-hand" title="Karty v ruce: ' + p.hand.length + '">' + (backs || '<span class="muted" style="font-size:.8rem">bez karet v ruce</span>') + '</div>' +
      '<div class="bank">' + bankHtml(p.bank) + '</div>' +
      '</div>';
  }).join('');
}

function renderTable() {
  $('deck-count').textContent = state.deck.length;
  $('deck-card').style.visibility = state.deck.length ? 'visible' : 'visible';
  $('deck-card').style.opacity = state.deck.length ? '1' : '.35';
  const prim = $('prim-card');
  const shownPrim = state.prim || (state.phase === 'reveal' || state.phase === 'gameover' ? state.lastPrim : null);
  if (shownPrim) {
    prim.className = 'card';
    prim.innerHTML = faceImg(shownPrim);
  } else {
    prim.className = 'card empty-slot';
    prim.innerHTML = '';
  }

  const played = $('played');
  let html = '';
  if ((state.phase === 'play' || state.phase === 'shootout') && state.plays.length) {
    html = state.plays.map(pl => '<div class="played-item facedown"><div class="card"><img src="' + BACK + '" alt="Vyložená karta lícem dolů" /></div><span class="who">' + esc(nameOf(pl.player)) + '</span></div>').join('');
  } else if (state.phase === 'reveal' && state.history.length) {
    const last = state.history[state.history.length - 1];
    const res = state.lastResult;
    const bestPlayers = res.type === 'win' ? [res.winner] : (res.tied || []);
    const primForHistory = null;
    html = last.analyzed.map(a => {
      const r = a.result;
      return '<div class="played-item' + (bestPlayers.includes(a.player) ? ' best' : '') + '"><div class="card">' + faceImg(a.card) + '</div>' +
        '<span class="who">' + esc(nameOf(a.player)) + '</span>' +
        '<span class="desc">' + shownPrimForDesc().dec + ' × ' + a.card.dec + ' = ' + r.octal + '₈ → ' + r.endSymbol + '<br>' + esc(tierShort(r)) + '</span></div>';
    }).join('');
    void primForHistory;
  } else if (state.phase === 'shootout' && state.history.length) {
    // předchozí remízové vyložení
  }
  played.innerHTML = html;
}

function humanCanActPlay() {
  return (state.phase === 'play' || state.phase === 'shootout') && E.pendingPlayers(state).includes(0);
}
function humanCanActExchange() {
  return state.phase === 'exchange' && E.currentExchangePlayer(state) === 0;
}

function renderMe() {
  const me = state.players[0];
  $('me-score').textContent = points(me) + ' b.';
  const bank = $('me-bank');
  const selecting = humanCanActExchange() && ui.exchangeMode;
  bank.className = 'bank me-bank' + (selecting ? ' selectable' : '');
  bank.innerHTML = bankHtml(me.bank, selecting);
  if (selecting) {
    bank.querySelectorAll('[data-bank]').forEach(el => el.addEventListener('click', () => {
      ui.selectedBank = ui.selectedBank === el.dataset.bank ? null : el.dataset.bank;
      if (ui.selectedHand === ui.selectedBank) ui.selectedHand = null;
      render();
    }));
  }

  const hand = $('hand');
  const canPlay = humanCanActPlay();
  const canExchange = selecting;
  hand.innerHTML = me.hand.map(c => {
    const sel = ui.selectedHand === c.id;
    const disabled = !(canPlay || canExchange);
    return '<button type="button" class="card' + (sel ? ' selected' : '') + (disabled ? ' dim' : '') + '" data-hand="' + c.id + '" aria-label="' + esc(E.cardLabel(c)) + '"' + (disabled ? ' disabled' : '') + '>' + faceImg(c) + '</button>';
  }).join('') || '<span class="muted">Nemáš žádné karty v ruce.</span>';
  hand.querySelectorAll('[data-hand]').forEach(el => {
    el.addEventListener('click', () => {
      const id = el.dataset.hand;
      if (canExchange && id === ui.selectedBank) return;
      ui.selectedHand = ui.selectedHand === id ? null : id;
      render();
    });
    el.addEventListener('mouseenter', () => { ui.hoverHand = el.dataset.hand; renderHint(); });
    el.addEventListener('mouseleave', () => { ui.hoverHand = null; renderHint(); });
    el.addEventListener('focus', () => { ui.hoverHand = el.dataset.hand; renderHint(); });
  });
  renderHint();
}

function findIn(list, id) { return list.find(c => c.id === id); }

function renderHint() {
  const hint = $('hint');
  const me = state.players[0];
  if (!state.prim) { hint.innerHTML = ''; return; }
  const id = ui.hoverHand || ui.selectedHand;
  let card = id ? findIn(me.hand, id) : null;
  let prefix = '';
  if (!card && ui.selectedBank && humanCanActExchange() && ui.exchangeMode) {
    card = findIn(me.bank, ui.selectedBank);
    prefix = 'Karta z banku: ';
  }
  if (!card) {
    hint.innerHTML = (humanCanActPlay() || humanCanActExchange()) ? 'Najeď na kartu nebo ji vyber – ukáže se osmičkový součin proti primu.' : '';
    return;
  }
  const r = E.analyzePlay(state.prim, card);
  hint.innerHTML = esc(prefix) + '<b>' + state.prim.dec + ' × ' + card.dec + ' = ' + r.octal + '₈ → ' + r.endSymbol + ' • ' + esc(E.TIER_NAMES[r.tier]) + '</b>';
}

function renderStatus() {
  const s = $('status');
  const st = state;
  let main = '', sub = '';
  if (st.phase === 'exchange') {
    const pid = E.currentExchangePlayer(st);
    if (pid === 0) {
      main = '<b>Výměna.</b> Můžeš vzít 1 kartu ze svého banku do ruky a 1 jinou kartu z ruky odložit dospod balíčku.';
      sub = ui.exchangeMode ? 'Vyber kartu v banku a jinou kartu v ruce, potom potvrď výměnu.' : 'Nebo výměnu přeskoč.';
    } else {
      main = esc(nameOf(pid)) + ' zvažuje výměnu…';
    }
  } else if (st.phase === 'play') {
    if (humanCanActPlay()) {
      main = '<b>Vylož 1 kartu.</b> Protihráči vyloží současně s tebou.';
    } else if (st.players[0].hand.length === 0 && !st.plays.some(p => p.player === 0)) {
      main = 'Nemáš kartu v ruce, kolo se hraje bez tebe.';
    } else {
      main = 'Karta je vyložená, čeká se na protihráče…';
    }
    if (st.startPlayer !== undefined) sub = 'Prim: ' + E.cardLabel(st.prim) + ' · ' + (st.startPlayer === 0 ? 'začínáš ty' : 'začíná ' + esc(nameOf(st.startPlayer)));
  } else if (st.phase === 'shootout') {
    const tied = st.tiedPlayers.map(id => id === 0 ? 'ty' : esc(nameOf(id))).join(', ');
    if (humanCanActPlay()) main = '<b>Rozstřel.</b> Vylož další kartu ke stejnému primu.';
    else if (st.tiedPlayers.includes(0)) main = 'Rozstřel – karta je vyložená, čeká se na ostatní…';
    else main = 'Rozstřel mezi hráči: ' + tied + '.';
    sub = 'Remíza: ' + tied + '.';
  } else if (st.phase === 'reveal') {
    const r = st.lastResult;
    if (r.type === 'win') {
      const w = r.winner === 0 ? 'Vyhráváš' : esc(nameOf(r.winner)) + ' vyhrává';
      const b = r.best.result;
      main = '<b>' + w + ' kolo.</b> Nejsilnější tah: ' + shownPrimForDesc().dec + ' × ' + r.best.card.dec + ' = ' + b.octal + '₈ → ' + b.endSymbol + ', ' + esc(tierShort(b)) + '.';
      const others = r.analyzed.filter(a => a.player !== r.winner);
      if (others.length) {
        sub = 'Ostatní: ' + others.map(a => esc(nameOf(a.player)) + ' ' + shownPrimForDesc().dec + ' × ' + a.card.dec + ' = ' + a.result.octal + '₈ → ' + a.result.endSymbol + ' (' + esc(tierShort(a.result)) + ')').join('; ') + '. Prim a vyložené karty jdou do banku vítěze.';
      }
    } else if (r.type === 'split') {
      main = '<b>Remíza bez karet na rozstřel.</b> Karty se rozdělily po jedné mezi remizující.';
      sub = 'Dospod balíčku se vrátilo ' + r.restToDeck + ' ' + plural(r.restToDeck, 'karta', 'karty', 'karet') + '.';
    }
  } else if (st.phase === 'gameover') {
    main = 'Hra skončila.';
  }
  s.innerHTML = main + (sub ? '<span class="sub">' + sub + '</span>' : '');
}

function renderActions() {
  const a = $('actions');
  a.innerHTML = '';
  const add = (label, cls, fn, disabled = false) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn ' + cls;
    b.textContent = label;
    b.disabled = disabled;
    b.addEventListener('click', fn);
    a.appendChild(b);
  };
  if (humanCanActExchange()) {
    if (!ui.exchangeMode) {
      add('Vyměnit kartu', '', () => { ui.exchangeMode = true; ui.selectedHand = null; ui.selectedBank = null; render(); });
      add('Přeskočit výměnu', 'primary', () => { E.skipExchange(state, 0); afterHuman(); });
    } else {
      const ok = ui.selectedBank && ui.selectedHand && ui.selectedBank !== ui.selectedHand;
      add('Potvrdit výměnu', 'primary', () => {
        E.doExchange(state, 0, ui.selectedBank, ui.selectedHand);
        ui.exchangeMode = false;
        afterHuman();
      }, !ok);
      add('Zrušit', '', () => { ui.exchangeMode = false; ui.selectedHand = null; ui.selectedBank = null; render(); });
      add('Přeskočit výměnu', '', () => { ui.exchangeMode = false; E.skipExchange(state, 0); afterHuman(); });
    }
  } else if (humanCanActPlay()) {
    add(state.phase === 'shootout' ? 'Vyložit do rozstřelu' : 'Vyložit kartu', 'primary', () => {
      E.playCard(state, 0, ui.selectedHand);
      afterHuman();
    }, !ui.selectedHand);
  } else if (state.phase === 'reveal') {
    add('Pokračovat', 'primary', () => {
      E.finishRound(state);
      ui = resetUi();
      render();
      scheduleBots();
    });
  }
}

function afterHuman() {
  ui.selectedHand = null;
  ui.selectedBank = null;
  ui.hoverHand = null;
  render();
  scheduleBots();
}

// ---------- Výsledky ----------
function breakdownHtml(d) {
  const items = [];
  if (d.sequences > 0) {
    items.push('Barevné sekvence IXO: ' + d.sequences + ' (' + d.sequenceSuits.map(s => E.SUIT_NAMES[s]).join(', ') + ') = ' + d.sequencePoints + ' b.');
  } else {
    items.push('Barevné sekvence IXO: žádná = 0 b.');
  }
  for (const s of d.sets) {
    if (s.count > 0) items.push('Sada znaku ' + s.symbol + ': ' + s.count + ' ' + plural(s.count, 'karta', 'karty', 'karet') + ' = ' + s.points + ' b.');
  }
  if (d.sets.every(s => s.count === 0)) items.push('Sady stejného znaku: žádné = 0 b.');
  items.push('Číselné karty: ' + d.numericCards + ' = 0 b.');
  return '<ul class="breakdown">' + items.map(i => '<li>' + esc(i) + '</li>').join('') + '</ul>';
}

function showResults() {
  const st = state.standings;
  const winners = st.winners;
  let headline;
  if (winners.length > 1) headline = 'Sdílená výhra: ' + winners.map(id => id === 0 ? 'ty' : esc(nameOf(id))).join(' a ') + '.';
  else if (winners[0] === 0) headline = 'Vyhráváš!';
  else headline = 'Vyhrává ' + esc(nameOf(winners[0])) + '.';
  $('result-body').innerHTML = '<p class="result-headline">' + headline + '</p><div class="standings">' +
    st.rows.map(r => '<div class="standing' + (winners.includes(r.player) ? ' winner' : '') + '">' +
      '<div class="standing-head"><span class="rank">' + r.rank + '.</span><span class="name">' + esc(r.name) + '</span>' +
      '<span class="muted">' + r.cards + ' ' + plural(r.cards, 'karta', 'karty', 'karet') + ' v banku · ' + r.sequences + ' ' + plural(r.sequences, 'sekvence', 'sekvence', 'sekvencí') + ' IXO</span>' +
      '<span class="pts">' + r.points + ' b.</span></div>' +
      '<div class="bank">' + (state.players[r.player].bank.map(c => '<img class="card-mini" src="' + E.cardImage(c) + '" alt="' + esc(E.cardLabel(c)) + '" title="' + esc(E.cardLabel(c)) + '" />').join('') || '<span class="empty">prázdný</span>') + '</div>' +
      breakdownHtml(r.detail) +
      '</div>').join('') + '</div>';
  show($('result-modal'));
}
