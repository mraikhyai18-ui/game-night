'use strict';
// Which Kithba questions and Nukta prompts have been played recently, kept on disk (data/play-history.json)
// so the "no repeats until the bank runs out" rule survives new rooms and server restarts.
// Every room of a game shares one list, oldest first. When a game runs short of unplayed items it
// frees the ones that were played longest ago, so last night's questions are the last to come back.

const fs = require('fs');
const path = require('path');

const MAX = 5000; // per game: more than any bank (built-ins + up to 2000 of your own)

// A Set of item ids in the order they were (last) played, plus release(): forget the oldest few.
class UsedSet {
  constructor(ids = [], onChange = () => {}) {
    this.set = new Set(ids);
    this.onChange = onChange;
  }
  has(id) { return this.set.has(id); }
  get size() { return this.set.size; }
  add(id) {
    this.set.delete(id); // re-playing moves it to the newest end
    this.set.add(id);
    while (this.set.size > MAX) this.set.delete(this.set.values().next().value);
    this.onChange();
    return this;
  }
  delete(id) { const r = this.set.delete(id); if (r) this.onChange(); return r; }
  clear() { if (this.set.size) { this.set.clear(); this.onChange(); } }
  // forget the n least-recently played ids among `candidates`; returns how many were freed
  release(candidates, n) {
    const want = new Set(candidates);
    let freed = 0;
    for (const id of [...this.set]) {
      if (freed >= n) break;
      if (want.has(id)) { this.set.delete(id); freed++; }
    }
    if (freed) this.onChange();
    return freed;
  }
  ids() { return [...this.set]; }
}

class PlayHistory {
  constructor(dir) {
    this.dir = dir;
    this.file = dir ? path.join(dir, 'play-history.json') : null;
    this.sets = new Map();
    this.timer = null;
    let raw = {};
    if (this.file) {
      try { raw = JSON.parse(fs.readFileSync(this.file, 'utf8')) || {}; } catch (e) {
        if (e.code !== 'ENOENT') console.error('play-history.json could not be read; starting fresh:', e.message);
      }
    }
    this.raw = raw && typeof raw.games === 'object' && raw.games ? raw.games : {};
  }

  // the shared list for one game ('kithba' or 'nukta')
  for(game) {
    if (!this.sets.has(game)) {
      const ids = Array.isArray(this.raw[game]) ? this.raw[game].map(String) : [];
      this.sets.set(game, new UsedSet(ids, () => this.changed()));
    }
    return this.sets.get(game);
  }

  // played since the last reset, out of the ids given (e.g. the active bank)
  stats(game, ids) {
    const s = this.for(game);
    return { played: ids.filter((id) => s.has(id)).length, total: ids.length };
  }
  reset(game) { this.for(game).clear(); this.flush(); }

  // writes are batched: a game start marks several items at once
  changed() {
    if (!this.file || this.timer) return;
    this.timer = setTimeout(() => this.flush(), 300);
    if (this.timer.unref) this.timer.unref();
  }
  flush() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (!this.file) return;
    const games = { ...this.raw };
    for (const [g, s] of this.sets) games[g] = s.ids();
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify({ version: 1, games }));
      fs.renameSync(tmp, this.file);
    } catch (e) { console.error('could not save play history:', e.message); }
  }
}

module.exports = { PlayHistory, UsedSet };
