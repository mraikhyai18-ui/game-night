'use strict';
// Which hand of cards beats which: the usual poker ranking, for the best five out of any two to eight cards.
// A card is suit * 13 + rank (0-51), with ranks from 0 (a 2) to 12 (an Ace). JACK is a spare Jack without a suit.

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const NAMES = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King', 'Ace'];
const KINDS = ['High card', 'Pair', 'Two pairs', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
const JACK = 52;
const rankOf = (c) => (c === JACK ? 9 : c % 13), suitOf = (c) => (c === JACK ? -1 : Math.floor(c / 13));
const isPicture = (c) => rankOf(c) >= 9 && rankOf(c) <= 11;
const plural = (r) => `${NAMES[r]}s`;

// for every set of ranks (13 bits): the top card of the best straight in it (or -1), and its five highest cards, packed
const STRAIGHT = new Int8Array(8192).fill(-1), TOP5 = new Int32Array(8192), COUNT = new Uint8Array(8192);
for (let m = 0; m < 8192; m++) {
  for (let r = 12; r >= 3 && STRAIGHT[m] < 0; r--) {
    const need = r === 3 ? 0b1000000001111 : 0b11111 << (r - 4); // the Ace also goes below the 2
    if ((m & need) === need) STRAIGHT[m] = r;
  }
  let left = 5;
  for (let r = 12; r >= 0; r--) if (m & (1 << r)) { COUNT[m]++; if (left) { left--; TOP5[m] |= r << (left * 4); } }
}

const cnt = new Uint8Array(13), inSuit = new Int32Array(4);
// how good a hand is, as one number: the higher the better, and the same for hands that are exactly level
function value(cards) {
  cnt.fill(0); inSuit.fill(0);
  let all = 0;
  for (const c of cards) {
    const r = c === JACK ? 9 : c % 13;
    cnt[r]++; all |= 1 << r;
    if (c !== JACK) inSuit[(c / 13) | 0] |= 1 << r;
  }
  let flush = 0;
  for (let s = 0; s < 4; s++) if (COUNT[inSuit[s]] >= 5) flush = inSuit[s];
  if (flush && STRAIGHT[flush] >= 0) return (8 << 20) | (STRAIGHT[flush] << 16);
  let four = -1, three = -1, three2 = -1, two = -1, two2 = -1;
  for (let r = 12; r >= 0; r--) {
    const n = cnt[r];
    if (n < 2) continue;
    if (n >= 4) { if (four < 0) four = r; } else if (n === 3) { if (three < 0) three = r; else if (three2 < 0) three2 = r; } else if (two < 0) two = r; else if (two2 < 0) two2 = r;
  }
  if (four >= 0) return (7 << 20) | (four << 16) | ((TOP5[all & ~(1 << four)] >> 16) << 12);
  const with3 = Math.max(three2, two);
  if (three >= 0 && with3 >= 0) return (6 << 20) | (three << 16) | (with3 << 12);
  if (flush) return (5 << 20) | TOP5[flush];
  if (STRAIGHT[all] >= 0) return (4 << 20) | (STRAIGHT[all] << 16);
  if (three >= 0) return (3 << 20) | (three << 16) | ((TOP5[all & ~(1 << three)] >> 12) << 8);
  if (two2 >= 0) return (2 << 20) | (two << 16) | (two2 << 12) | ((TOP5[all & ~(1 << two) & ~(1 << two2)] >> 16) << 8);
  if (two >= 0) return (1 << 20) | (two << 16) | ((TOP5[all & ~(1 << two)] >> 8) << 4);
  return TOP5[all];
}
const kindOf = (v) => v >> 20;

// the cards that make the hand (up to five, best first), and its name in plain words
function best(cards) {
  const v = value(cards), kind = kindOf(v), a = (v >> 16) & 15, b = (v >> 12) & 15;
  const byRank = [...cards].sort((x, y) => rankOf(y) - rankOf(x));
  const some = (r, n, from = byRank) => from.filter((c) => rankOf(c) === r).slice(0, n);
  const rest = (used) => [...used, ...byRank.filter((c) => !used.includes(c))].slice(0, 5);
  const steps = a === 3 ? [3, 2, 1, 0, 12] : [a, a - 1, a - 2, a - 3, a - 4]; // of a straight
  const suited = [0, 1, 2, 3].map((s) => byRank.filter((c) => suitOf(c) === s)).find((x) => x.length >= 5) || [];
  const make = [
    () => [`${NAMES[a]} high`, rest([])],
    () => [`Pair of ${plural(a)}`, rest(some(a, 2))],
    () => [`Two pairs: ${plural(a)} and ${plural(b)}`, rest([...some(a, 2), ...some(b, 2)])],
    () => [`Three ${plural(a)}`, rest(some(a, 3))],
    () => [`Straight up to the ${NAMES[a]}`, steps.flatMap((r) => some(r, 1))],
    () => [`Flush, ${NAMES[a]} high`, suited.slice(0, 5)],
    () => [`Full house: ${plural(a)} and ${plural(b)}`, [...some(a, 3), ...some(b, 2)]],
    () => [`Four ${plural(a)}`, [...some(a, 4), ...byRank.filter((c) => rankOf(c) !== a)].slice(0, 5)], // (with the spare Jack there can be five)
    () => [a === 12 ? 'Royal flush' : `Straight flush up to the ${NAMES[a]}`, steps.flatMap((r) => some(r, 1, suited))],
  ][kind]();
  return { v, kind, name: make[0], five: make[1] };
}

module.exports = { value, best, kindOf, rankOf, suitOf, isPicture, RANKS, NAMES, KINDS, JACK };
