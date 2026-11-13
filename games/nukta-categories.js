'use strict';
// Nukta prompt categories. The host picks which ones a game uses. Spicy is for adults only, so it
// is off until the host switches it on, and a game never borrows a Spicy prompt to top up.
const CATEGORIES = [
  { id: 'classic', name: 'Classic', icon: '😂', on: true },
  { id: 'roast', name: 'No offense', icon: '🙊', on: true },   // prompts about the people playing ({name})
  { id: 'blanks', name: 'Fill the blank', icon: '🃏', on: true },
  { id: 'quick', name: 'Quick wits', icon: '⚡', on: true },
  { id: 'spicy', name: 'Spicy (adults)', icon: '🌶️', on: false },
  { id: 'custom', name: 'Your prompts', icon: '✍️', on: true },
];
const IDS = new Set(CATEGORIES.map((c) => c.id));
const ADULT = new Set(['spicy']);
const DEFAULT_ON = CATEGORIES.filter((c) => c.on).map((c) => c.id);
// Prompts from the admin page without a category are "yours".
const catOf = (p) => (p && IDS.has(p.cat) ? p.cat : 'custom');
module.exports = { CATEGORIES, IDS, ADULT, DEFAULT_ON, catOf };
