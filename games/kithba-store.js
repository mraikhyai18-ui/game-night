'use strict';
// Kithba question store: the built-in bank plus questions the host adds on the admin page (see bank-store.js).

const { BankStore } = require('./bank-store');
const BUILT_IN = require('./kithba-questions');
const { key, isTruthy } = require('./kithba-match');
const { catOf } = require('./kithba-categories');

const LIMITS = { Q: 220, A: 40, ALT: 40, ALTS: 15, HOUSE: 40, HOUSES: 10, SRC: 400, CUSTOM: 2000 };
const BLANK = '_____';

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const list = (v, max, each) => {
  const arr = Array.isArray(v) ? v : String(v ?? '').split(/[,\n،]/);
  const out = [];
  for (const x of arr) { const c = clean(x, each); if (c && !out.some((o) => key(o) === key(c))) out.push(c); }
  return out.slice(0, max);
};

// Validate and normalise one question. Returns { q, errors, warnings }.
function validate(input) {
  const errors = [], warnings = [];
  // accept any run of 3+ underscores (or "[blank]") as the blank
  let text = clean(input.q, LIMITS.Q).replace(/\[blank\]/gi, BLANK).replace(/_{3,}/g, BLANK);
  const blanks = (text.match(/_____/g) || []).length;
  if (!text) errors.push('Write the question.');
  else if (blanks === 0) errors.push('The question needs a blank: type _____ (5 underscores) where the answer goes.');
  else if (blanks > 1) errors.push('Only one blank per question.');
  const a = clean(input.a, LIMITS.A);
  if (!a) errors.push('Give the real answer.');
  const alts = list(input.alts, LIMITS.ALTS, LIMITS.ALT).filter((x) => key(x) !== key(a));
  const q = { q: text, a, alts };
  const houseAll = list(input.house, LIMITS.HOUSES, LIMITS.HOUSE);
  const tooClose = houseAll.filter((h) => a && isTruthy(h, q));
  if (tooClose.length) errors.push(`These fake answers are too close to the real one (players would never be allowed to type them): ${tooClose.map((h) => `"${h}"`).join(', ')}. Change them, or remove them.`);
  const house = houseAll.filter((h) => !tooClose.includes(h));
  if (house.length < 3) errors.push(`Add at least 3 fake answers (you have ${house.length}). They fill the choices in small games and power "Lie for me".`);
  else if (house.length < 4) warnings.push('4 or more fake answers is better for small games.');
  let src = clean(input.src, LIMITS.SRC);
  if (src && !/^https?:\/\//i.test(src)) src = 'https://' + src;
  if (src) { try { new URL(src); } catch { errors.push('The source link doesn\'t look like a web address.'); } }
  if (!src) warnings.push('No source link: players will see "Added by the host" instead.');
  if (a && text && key(text.replace(BLANK, '')).includes(key(a)) && key(a).length > 2) warnings.push('The answer already appears in the question text — that gives it away.');
  if (a.length > 28) warnings.push('Long answers are easy to spot among short lies. Try to keep it short.');
  const cat = catOf({ cat: String(input.cat) }); // which lobby category it shows up under
  return { q: { ...q, house, final: !!input.final, src, cat }, errors, warnings };
}

class Store extends BankStore {
  constructor(dir) {
    super(dir, { file: 'kithba-questions.json', builtIn: BUILT_IN, validate, key, exportType: 'kithba-questions',
      exportFields: ['q', 'a', 'alts', 'house', 'final', 'src', 'cat'], perGame: 7, noun: 'question', Noun: 'Question', title: 'Kithba questions', CUSTOM: LIMITS.CUSTOM, loadOk: (x) => !!x.a });
  }
}

module.exports = { Store, validate, LIMITS, BLANK };
