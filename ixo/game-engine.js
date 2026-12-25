// IXO – herní logika (bez DOM). Funguje v prohlížeči i v Node.js.
// Pravidla IXO v2.

export const SUITS = ['earth', 'fire', 'heaven', 'lake', 'mountain', 'thunder', 'water', 'wind'];
export const SUIT_NAMES = {
  earth: 'Země', fire: 'Oheň', heaven: 'Nebe', lake: 'Jezero',
  mountain: 'Hora', thunder: 'Hrom', water: 'Voda', wind: 'Vítr',
};
// Hodnota na kartě -> desítková hodnota (osmičková soustava)
export const VALUES = ['1', '2', '3', 'X', '5', '6', '7', 'O'];
export const DEC = { '1': 1, '2': 2, '3': 3, 'X': 4, '5': 5, '6': 6, '7': 7, 'O': 8 };
// Zobrazený znak
export const SYMBOL = { '1': 'I', '2': '2', '3': '3', 'X': 'X', '5': '5', '6': '6', '7': '7', 'O': 'O' };
export const SYMBOL_VALUES = ['1', 'X', 'O'];

export function isSymbolCard(card) { return SYMBOL_VALUES.includes(card.value); }
export function cardImage(card) { return './assets/cards/' + card.suit + '_' + card.value + '.webp'; }
export function cardLabel(card) { return SYMBOL[card.value] + ' · ' + SUIT_NAMES[card.suit]; }

export function buildDeck() {
  const deck = [];
  let n = 0;
  for (const suit of SUITS) {
    for (const value of VALUES) {
      deck.push({ id: suit + '_' + value, suit, value, dec: DEC[value], order: n++ });
    }
  }
  return deck;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------- Vyhodnocení tahu ----------
// Vrací rozbor součinu prim × karta.
export function analyzePlay(prim, card) {
  const product = prim.dec * card.dec;
  const octal = product.toString(8);
  const last = octal[octal.length - 1];
  const special = last === '1' || last === '0' || last === '4';
  const sameSuit = prim.suit === card.suit;
  let specialRank = 0; // I < O < X
  let specialSymbol = null;
  if (last === '1') { specialRank = 1; specialSymbol = 'I'; }
  else if (last === '0') { specialRank = 2; specialSymbol = 'O'; }
  else if (last === '4') { specialRank = 3; specialSymbol = 'X'; }
  const tier = special ? (sameSuit ? 4 : 3) : (sameSuit ? 2 : 1);
  return { product, octal, last, special, sameSuit, tier, specialRank, specialSymbol, endSymbol: special ? specialSymbol : last };
}

export const TIER_NAMES = {
  4: 'Speciální součin v barvě primu',
  3: 'Speciální součin mimo barvu primu',
  2: 'Číselný součin v barvě primu',
  1: 'Číselný součin mimo barvu primu',
};

// >0 když a je silnější než b, <0 když slabší, 0 při shodě
export function comparePlays(a, b) {
  if (a.tier !== b.tier) return a.tier - b.tier;
  if (a.tier >= 3 && a.specialRank !== b.specialRank) return a.specialRank - b.specialRank;
  return a.product - b.product;
}

export function describePlay(prim, card) {
  const r = analyzePlay(prim, card);
  return prim.dec + ' × ' + card.dec + ' = ' + r.octal + '₈ → ' + r.endSymbol + ' • ' + TIER_NAMES[r.tier];
}

// Vyhodnotí vyložené karty proti primu. plays: [{player, card}]
export function resolvePlays(prim, plays) {
  const analyzed = plays.map(p => ({ player: p.player, card: p.card, result: analyzePlay(prim, p.card) }));
  let best = [];
  for (const a of analyzed) {
    if (best.length === 0) { best = [a]; continue; }
    const c = comparePlays(a.result, best[0].result);
    if (c > 0) best = [a];
    else if (c === 0) best.push(a);
  }
  return { analyzed, best, tie: best.length > 1 };
}

// ---------- Bodování ----------
function setScore(n) {
  if (n <= 0) return 0;
  if (n <= 2) return n;
  return 2 * (n - 1);
}
function sequenceScore(k) {
  if (k <= 0) return 0;
  return 6 * k + 2 * (k - 1);
}

// Optimální bodování banku přes všech 2^8 voleb.
export function scoreBank(bank) {
  const bySuit = {};
  for (const s of SUITS) bySuit[s] = { '1': 0, 'X': 0, 'O': 0 };
  let numeric = 0;
  for (const c of bank) {
    if (isSymbolCard(c)) bySuit[c.suit][c.value]++;
    else numeric++;
  }
  const eligible = SUITS.filter(s => bySuit[s]['1'] > 0 && bySuit[s]['X'] > 0 && bySuit[s]['O'] > 0);
  let best = null;
  const combos = 1 << eligible.length;
  for (let mask = 0; mask < combos; mask++) {
    const counts = { '1': 0, 'X': 0, 'O': 0 };
    for (const s of SUITS) for (const v of SYMBOL_VALUES) counts[v] += bySuit[s][v];
    const seqSuits = [];
    for (let i = 0; i < eligible.length; i++) {
      if (mask & (1 << i)) {
        const s = eligible[i];
        seqSuits.push(s);
        for (const v of SYMBOL_VALUES) counts[v]--;
      }
    }
    const k = seqSuits.length;
    const seqPts = sequenceScore(k);
    const sets = SYMBOL_VALUES.map(v => ({ symbol: SYMBOL[v], value: v, count: counts[v], points: setScore(counts[v]) }));
    const setPts = sets.reduce((a, b) => a + b.points, 0);
    const total = seqPts + setPts;
    if (!best || total > best.points || (total === best.points && k > best.sequences)) {
      best = { points: total, sequences: k, sequenceSuits: seqSuits, sequencePoints: seqPts, sets, setPoints: setPts };
    }
  }
  best.numericCards = numeric;
  best.cardCount = bank.length;
  best.eligibleSuits = eligible;
  return best;
}

// Pořadí hráčů na konci: body, pak počet sekvencí IXO, pak počet karet v banku.
export function finalStandings(state) {
  const rows = state.players.map(p => {
    const s = scoreBank(p.bank);
    return { player: p.id, name: p.name, points: s.points, sequences: s.sequences, cards: p.bank.length, detail: s };
  });
  rows.sort((a, b) => b.points - a.points || b.sequences - a.sequences || b.cards - a.cards);
  const top = rows[0];
  const winners = rows.filter(r => r.points === top.points && r.sequences === top.sequences && r.cards === top.cards).map(r => r.player);
  let rank = 0;
  rows.forEach((r, i) => {
    if (i > 0) {
      const p = rows[i - 1];
      if (!(p.points === r.points && p.sequences === r.sequences && p.cards === r.cards)) rank = i;
    }
    r.rank = rank + 1;
  });
  return { rows, winners };
}

// ---------- Stav hry ----------
const BOT_NAMES = ['Bot Ada', 'Bot Cyril', 'Bot Ema'];

export function createGame({ bots = 1, seed = Date.now(), humanName = 'Ty' } = {}) {
  if (![1, 2, 3].includes(bots)) throw new Error('Počet botů musí být 1, 2 nebo 3.');
  const rng = mulberry32(seed);
  const deck = shuffle(buildDeck(), rng);
  const players = [{ id: 0, name: humanName, isBot: false, hand: [], bank: [] }];
  for (let i = 0; i < bots; i++) players.push({ id: i + 1, name: BOT_NAMES[i], isBot: true, hand: [], bank: [] });
  for (let k = 0; k < 5; k++) for (const p of players) p.hand.push(deck.shift());
  const state = {
    seed, rng, players, deck,
    prim: null,
    pot: [],            // prim + všechny vyložené karty aktuálního kola (včetně rozstřelů)
    round: 0,
    startPlayer: Math.floor(rng() * players.length),
    phase: 'idle',      // exchange | play | shootout | reveal | gameover
    exchangeQueue: [],
    exchangeDone: [],
    exchanged: [],
    activePlayers: [],  // kdo vykládá v aktuálním (rozstřelovém) kole
    plays: [],          // aktuální vyložení {player, card}
    history: [],        // všechna vyložení kola [{shootout, plays:[{player, card, result}]}]
    tiedPlayers: [],
    lastResult: null,
    roundWinner: null,
    log: [],
    shootoutDepth: 0,
  };
  startRound(state);
  return state;
}

export function countCards(state) {
  let n = state.deck.length + (state.prim ? 1 : 0);
  // prim je zároveň v pot, proto pot počítáme bez primu, pokud prim není null
  n += state.pot.filter(c => c !== state.prim).length;
  for (const p of state.players) n += p.hand.length + p.bank.length;
  return n;
}

export function allCardIds(state) {
  const ids = state.deck.map(c => c.id);
  for (const c of state.pot) if (c !== state.prim) ids.push(c.id);
  if (state.prim) ids.push(state.prim.id);
  for (const p of state.players) for (const c of p.hand) ids.push(c.id), ids.push(...c.bank?.map?.(x => x.id) ?? []);
  for (const p of state.players) for (const c of p.bank) ids.push(c.id);
  return ids;
}

function clockwiseFrom(state, from, includeFrom = true) {
  const n = state.players.length;
  const out = [];
  for (let i = includeFrom ? 0 : 1; i < n + (includeFrom ? 0 : 1); i++) out.push((from + i) % n);
  return out;
}

function startRound(state) {
  if (state.deck.length === 0) {
    state.phase = 'gameover';
    state.prim = null;
    state.standings = finalStandings(state);
    return;
  }
  state.round++;
  state.prim = state.deck.shift();
  state.pot = [state.prim];
  state.plays = [];
  state.history = [];
  state.tiedPlayers = [];
  state.lastResult = null;
  state.roundWinner = null;
  state.exchanged = [];
  state.shootoutDepth = 0;
  state.exchangeDone = [];
  state.exchangeQueue = clockwiseFrom(state, state.startPlayer);
  state.phase = 'exchange';
  advanceExchange(state);
}

export function canExchange(state, pid) {
  const p = state.players[pid];
  return p.bank.length >= 1 && p.hand.length >= 1;
}

export function currentExchangePlayer(state) {
  return state.phase === 'exchange' ? state.exchangeQueue[0] : null;
}

function advanceExchange(state) {
  while (state.exchangeQueue.length && !canExchange(state, state.exchangeQueue[0])) {
    state.exchangeDone.push(state.exchangeQueue.shift());
  }
  if (state.exchangeQueue.length === 0) {
    state.phase = 'play';
    state.activePlayers = state.players.filter(p => p.hand.length > 0).map(p => p.id);
    state.plays = [];
    if (state.activePlayers.length === 0) {
      // Nikdo nemá kartu v ruce – prim se rozdělí jako při nerozhodném rozstřelu.
      splitPot(state, state.players.map(p => p.id), null);
    } else if (state.activePlayers.length === 1 && state.players.length > 1 && false) {
      // ponecháno: jediný hráč s kartami stále vykládá
    }
  }
}

function findCard(list, id) { return list.findIndex(c => c.id === id); }

export function skipExchange(state, pid) {
  if (state.phase !== 'exchange' || currentExchangePlayer(state) !== pid) throw new Error('Teď není na řadě výměna tohoto hráče.');
  state.exchangeDone.push(state.exchangeQueue.shift());
  advanceExchange(state);
}

// bankCardId: karta z banku do ruky; handCardId: jiná karta z ruky dospod balíčku
export function doExchange(state, pid, bankCardId, handCardId) {
  if (state.phase !== 'exchange' || currentExchangePlayer(state) !== pid) throw new Error('Teď není na řadě výměna tohoto hráče.');
  const p = state.players[pid];
  if (!canExchange(state, pid)) throw new Error('Výměna není možná.');
  const bi = findCard(p.bank, bankCardId);
  if (bi < 0) throw new Error('Karta není v banku.');
  if (handCardId === bankCardId) throw new Error('Odložit je třeba jinou kartu, než kterou bereš z banku.');
  const taken = p.bank.splice(bi, 1)[0];
  p.hand.push(taken);
  const hi = findCard(p.hand, handCardId);
  if (hi < 0) { p.hand.pop(); p.bank.splice(bi, 0, taken); throw new Error('Karta není v ruce.'); }
  const given = p.hand.splice(hi, 1)[0];
  state.deck.push(given);
  state.exchanged.push({ player: pid, taken: taken.id, given: given.id });
  state.exchangeDone.push(state.exchangeQueue.shift());
  advanceExchange(state);
}

export function pendingPlayers(state) {
  if (state.phase !== 'play' && state.phase !== 'shootout') return [];
  const done = new Set(state.plays.map(p => p.player));
  return state.activePlayers.filter(id => !done.has(id));
}

export function playCard(state, pid, cardId) {
  if (state.phase !== 'play' && state.phase !== 'shootout') throw new Error('Teď se nevykládá.');
  if (!pendingPlayers(state).includes(pid)) throw new Error('Tento hráč teď kartu nevykládá.');
  const p = state.players[pid];
  const i = findCard(p.hand, cardId);
  if (i < 0) throw new Error('Karta není v ruce.');
  const card = p.hand.splice(i, 1)[0];
  state.plays.push({ player: pid, card });
  state.pot.push(card);
  if (pendingPlayers(state).length === 0) reveal(state);
}

function reveal(state) {
  const res = resolvePlays(state.prim, state.plays);
  state.history.push({ shootout: state.shootoutDepth > 0, analyzed: res.analyzed });
  if (!res.tie) {
    const w = res.best[0].player;
    awardPot(state, w);
    state.lastResult = { type: 'win', winner: w, analyzed: res.analyzed, shootout: state.shootoutDepth > 0, best: res.best[0] };
    state.phase = 'reveal';
    return;
  }
  const tied = res.best.map(b => b.player);
  state.tiedPlayers = tied;
  const canAll = tied.every(id => state.players[id].hand.length > 0);
  if (canAll) {
    state.shootoutDepth++;
    state.activePlayers = clockwiseFrom(state, state.startPlayer).filter(id => tied.includes(id));
    state.plays = [];
    state.phase = 'shootout';
    state.lastResult = { type: 'tie', tied, analyzed: res.analyzed, shootout: state.shootoutDepth > 1 };
    return;
  }
  splitPot(state, tied, res.analyzed);
}

function awardPot(state, winner) {
  const p = state.players[winner];
  for (const c of state.pot) p.bank.push(c);
  state.pot = [];
  state.lastPrim = state.prim;
  state.prim = null;
  state.roundWinner = winner;
}

function splitPot(state, recipients, analyzed) {
  const order = clockwiseFrom(state, state.startPlayer).filter(id => recipients.includes(id));
  const pot = state.pot;
  state.pot = [];
  state.lastPrim = state.prim;
  state.prim = null;
  const n = order.length;
  const each = Math.floor(pot.length / n);
  let idx = 0;
  const received = {};
  for (let k = 0; k < each; k++) for (const pid of order) { state.players[pid].bank.push(pot[idx++]); received[pid] = (received[pid] || 0) + 1; }
  const rest = pot.slice(idx);
  for (const c of rest) state.deck.push(c);
  state.roundWinner = null;
  state.lastResult = { type: 'split', tied: order, received, restToDeck: rest.length, analyzed: analyzed || [] };
  state.phase = 'reveal';
}

// Po zobrazení výsledku: dobrání a další kolo / konec.
export function finishRound(state) {
  if (state.phase !== 'reveal') throw new Error('Kolo ještě není vyhodnocené.');
  const from = state.roundWinner !== null ? state.roundWinner : state.startPlayer;
  for (const pid of clockwiseFrom(state, from)) {
    const p = state.players[pid];
    while (p.hand.length < 5 && state.deck.length > 0) p.hand.push(state.deck.shift());
  }
  if (state.roundWinner !== null) state.startPlayer = state.roundWinner;
  startRound(state);
}

// ---------- Algoritmičtí protihráči ----------
function symbolCounts(bank) {
  const c = { '1': 0, 'X': 0, 'O': 0 };
  for (const b of bank) if (isSymbolCard(b)) c[b.value]++;
  return c;
}

// Jak moc karta pomůže banku (dokončení sekvence / sady)
function bankGain(bank, card) {
  if (!isSymbolCard(card)) return 0;
  const before = scoreBank(bank).points;
  const after = scoreBank(bank.concat([card])).points;
  return after - before;
}

function primValue(state, pid, prim) {
  let v = 1;
  if (isSymbolCard(prim)) {
    v = 3;
    const me = state.players[pid];
    v += bankGain(me.bank, prim) * 0.8;
    for (const o of state.players) {
      if (o.id === pid) continue;
      const g = bankGain(o.bank, prim);
      if (g >= 2) v += g * 0.5; // blokování soupeře s viditelným bankem
    }
  }
  // vyložené karty v potu (při rozstřelu) zvyšují hodnotu
  v += state.pot.filter(c => c !== prim && isSymbolCard(c)).length * 0.7;
  return v;
}

function rankKey(r) {
  // monotónní klíč síly
  return r.tier * 1000 + (r.tier >= 3 ? r.specialRank * 100 : 0) + r.product;
}

export function botChooseExchange(state, pid) {
  const p = state.players[pid];
  if (!canExchange(state, pid)) return null;
  const prim = state.prim;
  const handBest = Math.max(...p.hand.map(c => rankKey(analyzePlay(prim, c))));
  let best = null;
  for (const b of p.bank) {
    const r = analyzePlay(prim, b);
    if (r.tier < 3) continue;
    const key = rankKey(r);
    const numeric = !isSymbolCard(b);
    if (numeric) {
      if (key <= handBest) continue;
    } else {
      // znakovou kartu z banku jen když prim je velmi cenný a výhra je jistější
      if (key <= handBest) continue;
      if (!isSymbolCard(prim)) continue;
      if (bankGain(p.bank.filter(x => x !== b), prim) < 2 && primValue(state, pid, prim) < 4.5) continue;
      // neztratit víc bodů odebráním znaku, než kolik prim přinese
      const loss = scoreBank(p.bank).points - scoreBank(p.bank.filter(x => x !== b)).points;
      if (loss >= 2) continue;
    }
    if (!best || key > best.key) best = { card: b, key };
  }
  if (!best) return null;
  // odhodit nejslabší číselnou kartu z ruky (jinou než branou)
  const numericHand = p.hand.filter(c => !isSymbolCard(c));
  let discard = null;
  if (numericHand.length) {
    discard = numericHand.slice().sort((a, b) => rankKey(analyzePlay(prim, a)) - rankKey(analyzePlay(prim, b)) || a.dec - b.dec)[0];
  } else {
    discard = p.hand.slice().sort((a, b) => rankKey(analyzePlay(prim, a)) - rankKey(analyzePlay(prim, b)))[0];
  }
  if (!discard || discard.id === best.card.id) return null;
  return { bankCardId: best.card.id, handCardId: discard.id };
}

export function botChooseCard(state, pid) {
  const p = state.players[pid];
  const prim = state.prim;
  const hand = p.hand;
  if (!hand.length) throw new Error('Bot nemá kartu.');
  const noise = () => state.rng() * 0.6;
  const value = primValue(state, pid, prim);
  const scored = hand.map(c => {
    const r = analyzePlay(prim, c);
    const strength = rankKey(r);
    const sym = isSymbolCard(c);
    let s;
    if (isSymbolCard(prim) || state.shootoutDepth > 0 && value >= 3) {
      // hodnotný prim: nejvyšší síla, při stejné síle šetřit znakové karty
      s = strength * 10 + (sym ? -3 : 0) + noise();
      // pokud síla nestačí ani na tier 2 a prim není až tak cenný, neplýtvat
    } else {
      // číselný prim: šetřit silné karty v barvě a znaky; levná číselná nebo levný osmičkový trik
      s = -strength * (value < 2.5 ? 1 : 0.2) * 10 + (sym ? -400 : 0) + (c.suit === prim.suit ? -60 : 0) + noise() * 10;
      if (value >= 2.5) s = strength * 10 + (sym ? -25 : 0) + noise();
    }
    // šetřit znakové karty, které v banku doplní sekvenci? Ty jsou v ruce – neutrální.
    return { c, s };
  });
  scored.sort((a, b) => b.s - a.s);
  return scored[0].c.id;
}

// Provede jeden automatický krok bota (výměna nebo vyložení). Vrací true, pokud něco udělal.
export function stepBots(state) {
  if (state.phase === 'exchange') {
    const pid = currentExchangePlayer(state);
    if (pid === null || !state.players[pid].isBot) return false;
    const ex = botChooseExchange(state, pid);
    if (ex) doExchange(state, pid, ex.bankCardId, ex.handCardId);
    else skipExchange(state, pid);
    return true;
  }
  if (state.phase === 'play' || state.phase === 'shootout') {
    const pend = pendingPlayers(state).filter(id => state.players[id].isBot);
    if (!pend.length) return false;
    // bot vyloží tajně; vyhodnocení proběhne, až vyloží všichni
    const pid = pend[0];
    playCard(state, pid, botChooseCard(state, pid));
    return true;
  }
  return false;
}
