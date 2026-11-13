'use strict';
// Kithba question categories. The host picks which ones a game uses (all of them by default).
const CATEGORIES = [
  { id: 'bahrain', name: 'Bahrain', icon: '🦪' }, // a flag emoji shows as "BH" on Windows, so the pearl oyster it is
  { id: 'hollywood', name: 'Hollywood', icon: '🎬' },
  { id: 'bollywood', name: 'Bollywood', icon: '🎥' },
  { id: 'tv', name: 'TV series', icon: '📺' },
  { id: 'animated', name: 'Animated', icon: '🧸' },
  { id: 'football', name: 'Football', icon: '⚽' },
  { id: 'cars', name: 'Car logos', icon: '🚗' },
  { id: 'geography', name: 'Geography', icon: '🌍' },
  { id: 'proverbs', name: 'Proverbs', icon: '📜' },
  { id: 'trivia', name: 'General trivia', icon: '💡' },
  { id: 'custom', name: 'Your questions', icon: '✍️' },
];
const IDS = new Set(CATEGORIES.map((c) => c.id));
// 'movies' was split into four in v3.8; questions saved before that count as Hollywood.
const LEGACY = { movies: 'hollywood' };
// Questions from the admin page without a category are "yours".
const catOf = (q) => {
  const c = q && (LEGACY[q.cat] || q.cat);
  return IDS.has(c) ? c : 'custom';
};
module.exports = { CATEGORIES, IDS, catOf };
