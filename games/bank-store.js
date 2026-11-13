'use strict';
// A question/prompt bank: the built-in list plus items the host adds on the admin page.
// Saved as JSON in the data folder so they survive restarts. Writes are atomic (temp file +
// rename) so a crash mid-save can't corrupt the file. Kithba and Nukta each configure one.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class BankStore {
  // cfg: { file, builtIn, validate(input) -> {q, errors, warnings}, key(text), exportType, exportFields, perGame, noun, CUSTOM }
  constructor(dir, cfg) {
    this.dir = dir;
    this.cfg = cfg;
    this.file = path.join(dir, cfg.file);
    this.data = { version: 1, mode: 'all', disabled: [], custom: [] };
    this.load();
  }

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = {
        version: 1,
        mode: raw.mode === 'mine' ? 'mine' : 'all',
        disabled: Array.isArray(raw.disabled) ? raw.disabled.map(String) : [],
        // lenient on purpose: never silently drop someone's saved items because a rule got stricter
        custom: Array.isArray(raw.custom) ? raw.custom.filter((x) => x && x.id && x.q && (!this.cfg.loadOk || this.cfg.loadOk(x))) : [],
      };
    } catch (e) {
      if (e.code !== 'ENOENT') {
        // keep the broken file for the user instead of silently overwriting it
        try { fs.copyFileSync(this.file, this.file + '.broken-' + Date.now()); } catch {}
        console.error(`${this.cfg.file} could not be read; starting fresh (a copy was kept):`, e.message);
      }
    }
  }

  save() {
    fs.mkdirSync(this.dir, { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }

  get builtIn() { return this.cfg.builtIn; }
  isEnabled(id) { return !this.data.disabled.includes(id); }
  newId() { return 'c-' + crypto.randomBytes(5).toString('hex'); }

  // what games draw from right now
  bank() {
    const mine = this.data.custom.filter((q) => this.isEnabled(q.id));
    if (this.data.mode === 'mine') return mine;
    return [...this.builtIn.filter((q) => this.isEnabled(q.id)), ...mine];
  }

  // built-in items that are switched on: used to top up a short "only mine" list
  fillers() { return this.builtIn.filter((q) => this.isEnabled(q.id)); }

  summary() {
    const active = this.bank().length, per = this.cfg.perGame, noun = this.cfg.noun;
    return {
      mode: this.data.mode,
      counts: { builtIn: this.builtIn.length, builtInOn: this.fillers().length, custom: this.data.custom.length, customOn: this.data.custom.filter((q) => this.isEnabled(q.id)).length, active },
      warning: active < per ? `Only ${active} active ${noun}${active === 1 ? '' : 's'}. ${this.cfg.perGameText || `A game uses ${per}`}, so it will top up with built-in ${noun}s.` : null,
    };
  }

  all() {
    return {
      ...this.summary(),
      builtIn: this.builtIn.map((q) => ({ ...q, builtIn: true, enabled: this.isEnabled(q.id) })),
      custom: this.data.custom.map((q) => ({ ...q, builtIn: false, enabled: this.isEnabled(q.id) })),
    };
  }

  dupOf(text, exceptId) { const k = this.cfg.key(text); return [...this.builtIn, ...this.data.custom].find((x) => x.id !== exceptId && this.cfg.key(x.q) === k); }

  add(input) {
    const r = this.cfg.validate(input);
    if (r.errors.length) return r;
    if (this.data.custom.length >= this.cfg.CUSTOM) return { ...r, errors: [`That's the maximum number of custom ${this.cfg.noun}s.`] };
    if (this.dupOf(r.q.q)) return { ...r, errors: [`That ${this.cfg.noun} already exists.`] };
    const q = { id: this.newId(), ...r.q, created: new Date().toISOString() };
    this.data.custom.push(q);
    this.save();
    return { ...r, q };
  }

  update(id, input) {
    const i = this.data.custom.findIndex((x) => x.id === id);
    if (i < 0) return { errors: [`${this.cfg.Noun} not found (built-in ${this.cfg.noun}s can only be switched on or off).`], warnings: [] };
    const r = this.cfg.validate(input);
    if (r.errors.length) return r;
    if (this.dupOf(r.q.q, id)) return { ...r, errors: [`Another ${this.cfg.noun} already says exactly that.`] };
    const q = { ...this.data.custom[i], ...r.q, id, updated: new Date().toISOString() };
    this.data.custom[i] = q;
    this.save();
    return { ...r, q };
  }

  remove(id) {
    const n = this.data.custom.length;
    this.data.custom = this.data.custom.filter((x) => x.id !== id);
    this.data.disabled = this.data.disabled.filter((x) => x !== id);
    if (this.data.custom.length === n) return false;
    this.save();
    return true;
  }

  setEnabled(id, on) {
    const known = this.builtIn.some((q) => q.id === id) || this.data.custom.some((q) => q.id === id);
    if (!known) return false;
    this.data.disabled = this.data.disabled.filter((x) => x !== id);
    if (!on) this.data.disabled.push(id);
    this.save();
    return true;
  }

  setMode(mode) {
    this.data.mode = mode === 'mine' ? 'mine' : 'all';
    this.save();
  }

  exportData() {
    const pick = (q) => Object.fromEntries(['id', ...this.cfg.exportFields].map((f) => [f, q[f]]));
    return { app: 'LAN Game Night', type: this.cfg.exportType, version: 1, exported: new Date().toISOString(), questions: this.data.custom.map(pick) };
  }

  // Import custom items from an export file (or a plain array). Invalid ones are reported, not saved.
  importData(payload, { replace = false } = {}) {
    if (payload && !Array.isArray(payload) && payload.type && payload.type !== this.cfg.exportType) {
      return { added: 0, skipped: [], error: `That's a ${String(payload.type).split('-')[0]} file, not a ${this.cfg.exportType.split('-')[0]} one. Import it on the other game's admin page.` };
    }
    const items = Array.isArray(payload) ? payload : payload && Array.isArray(payload.questions) ? payload.questions : null;
    if (!items) return { added: 0, skipped: [], error: `That file doesn't contain ${this.cfg.title || this.cfg.noun + 's'}.` };
    if (replace) this.data.custom = [];
    let added = 0;
    const skipped = [];
    for (const [i, raw] of items.slice(0, this.cfg.CUSTOM).entries()) {
      const r = this.cfg.validate(raw || {});
      const label = (raw && raw.q ? String(raw.q).slice(0, 60) : `item ${i + 1}`);
      if (r.errors.length) { skipped.push({ q: label, why: r.errors[0] }); continue; }
      if (this.dupOf(r.q.q)) { skipped.push({ q: label, why: 'Already exists.' }); continue; }
      this.data.custom.push({ id: this.newId(), ...r.q, created: new Date().toISOString() });
      added++;
    }
    this.save();
    return { added, skipped };
  }
}

module.exports = { BankStore };
