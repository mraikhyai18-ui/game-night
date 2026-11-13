'use strict';
// Answer matching for Kithba, shared by the game and the admin page.
// "Is this lie actually the truth, or close enough to give it away?"

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD')
  .replace(/[̀-ͯ]/g, '')                 // Latin accents
  .replace(/[ً-ٰٟـ]/g, '')     // Arabic vowel marks, dagger alef, tatweel
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ؤ]/g, 'و').replace(/[ئ]/g, 'ي')
  .replace(/['’`]/g, '')
  .replace(/[^a-z0-9ء-ي ]+/g, ' ')
  .replace(/\b(a|an|the|of)\b/g, ' ')
  .replace(/(^| )ال(?=\S{2})/g, '$1')              // Arabic definite article
  .replace(/\s+/g, ' ').trim();
const stem = (s) => s.split(' ').map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)).join(' ');
const key = (s) => stem(norm(s));

function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}

function isTruthy(text, q) {
  const t = key(text);
  if (!t) return false;
  for (const c of [q.a, ...(q.alts || [])].map(key).filter(Boolean)) {
    if (t === c) return true;
    const tol = c.length >= 7 ? 2 : c.length >= 4 ? 1 : 0;
    if (tol && lev(t, c) <= tol) return true;
    if (c.length >= 3 && (' ' + t + ' ').includes(' ' + c + ' ')) return true;
  }
  const dt = t.replace(/[^0-9]/g, ''), da = norm(q.a).replace(/[^0-9]/g, '');
  if (dt && da && dt === da) return true;
  return false;
}

module.exports = { norm, stem, key, lev, isTruthy };
