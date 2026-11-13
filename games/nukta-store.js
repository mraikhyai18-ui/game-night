'use strict';
// Nukta prompt store: the built-in prompts plus prompts the host adds on the admin page (see bank-store.js).

const { BankStore } = require('./bank-store');
const BUILT_IN = require('./nukta-prompts');
const { catOf } = require('./nukta-categories');

const LIMITS = { Q: 120, Q_MIN: 8, SAFE: 45, CUSTOM: 2000 };
const clean = (s, max = 1000) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
// same rule the game uses for a JINX: ignore case, accents, punctuation and spacing
const key = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ًͯ-ٟ]/g, '').replace(/[^\p{L}\p{N}]+/gu, '');

// Validate and normalise one prompt. Returns { q, errors, warnings }.
// Safety quips are one per line (they often contain commas, so commas don't split them).
function validate(input) {
  const errors = [], warnings = [];
  const raw = clean(input.q, 400);
  const text = raw.slice(0, LIMITS.Q);
  if (!raw) errors.push('Write the prompt.');
  else if (raw.length > LIMITS.Q) errors.push(`Keep the prompt to ${LIMITS.Q} characters (it's ${raw.length}). Short prompts read better on the TV.`);
  else if (raw.length < LIMITS.Q_MIN) errors.push('That prompt is too short to answer.');
  const rawSafe = Array.isArray(input.safe) ? input.safe : String(input.safe ?? '').split('\n');
  const safe = [];
  for (const x of rawSafe) {
    const c = clean(x, 200);
    if (!c) continue;
    if (c.length > LIMITS.SAFE) { errors.push(`Safety quip "${c.slice(0, 30)}…" is ${c.length} characters; players can only type ${LIMITS.SAFE}.`); continue; }
    if (!safe.some((s) => key(s) === key(c))) safe.push(c);
  }
  if (safe.length > 2) errors.push('Give at most 2 safety quips.');
  if (!safe.length) warnings.push('No safety quips: the 🛟 button and computer players will use a generic answer for this prompt.');
  else if (safe.length === 1) warnings.push('Add a second safety quip, so two stuck players (or two computer players) don\'t JINX each other.');
  if ((text.match(/_{3,}/g) || []).length > 1) warnings.push('More than one blank can be confusing: players only type one answer.');
  if ((text.match(/\{name\}/gi) || []).length > 1) warnings.push('Use {name} once: it becomes one player\'s name.');
  const cat = catOf({ cat: String(input.cat) }); // which lobby category it shows up under
  return { q: { q: text, safe: safe.slice(0, 2), final: !!input.final, cat }, errors, warnings };
}

class Store extends BankStore {
  constructor(dir) {
    super(dir, { file: 'nukta-prompts.json', builtIn: BUILT_IN, validate, key, exportType: 'nukta-prompts',
      exportFields: ['q', 'safe', 'final', 'cat'], perGame: 9, perGameText: 'A 4-player game uses 9 (an 8-player game uses 17)',
      noun: 'prompt', Noun: 'Prompt', title: 'Nukta prompts', CUSTOM: LIMITS.CUSTOM });
  }
}

module.exports = { Store, validate, key, LIMITS };
