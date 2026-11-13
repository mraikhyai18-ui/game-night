'use strict';
// Admin API for the Kithba question bank (served under /api/admin/).
// Protected by a PIN that the host window prints at start-up. Requests from the host computer
// itself (localhost) don't need it. Wrong PINs are rate-limited per device.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { validate } = require('./games/kithba-store');
const { validate: nValidate } = require('./games/nukta-store');
const { isTruthy } = require('./games/kithba-match');
const { CATEGORIES } = require('./games/kithba-categories');
const { CATEGORIES: NUKTA_CATEGORIES } = require('./games/nukta-categories');

const MAX_BODY = 1024 * 1024;
const LOCK = { TRIES: 8, MS: 60 * 1000 };

function loadPin(dataDir, given) {
  if (given) return String(given).trim();
  const file = path.join(dataDir, 'admin.json');
  try {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (j && /^\d{4,10}$/.test(String(j.pin))) return String(j.pin);
  } catch {}
  const pin = String(crypto.randomInt(100000, 1000000));
  try { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(file, JSON.stringify({ pin, note: 'PIN for the Kithba question admin page. Delete this file to get a new PIN.' }, null, 2)); } catch (e) { console.error('Could not save admin PIN:', e.message); }
  return pin;
}

// "this computer" means a browser on the machine itself. Online, every visitor arrives through the host's proxy, which
// may connect from the same machine, so anything that came through a proxy (forwarding headers) needs the PIN.
const proxied = (req) => !!(req.headers['x-forwarded-for'] || req.headers.forwarded || req.headers['x-real-ip']);
const isLocal = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) && !proxied(req);
const ip = (req) => String(req.socket.remoteAddress || '?').replace('::ffff:', '');

function createAdmin({ store: kithba, nuktaStore, history, dataDir, pin: given, localBypass = true }) {
  const pin = loadPin(dataDir, given);
  const fails = new Map(); // ip -> { n, until }

  const json = (res, code, obj, extra = {}) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
    res.end(JSON.stringify(obj));
  };

  function body(req) {
    return new Promise((resolve, reject) => {
      let size = 0; const parts = [];
      req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(new Error('too big')); req.destroy(); } else parts.push(c); });
      req.on('end', () => { try { resolve(parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {}); } catch { reject(new Error('bad json')); } });
      req.on('error', reject);
    });
  }

  function authorised(req, res) {
    if (localBypass && isLocal(req)) return true;
    const who = ip(req), f = fails.get(who);
    if (f && f.until > Date.now()) { json(res, 429, { error: `Too many wrong PINs. Try again in ${Math.ceil((f.until - Date.now()) / 1000)} s.` }); return false; }
    const got = String(req.headers['x-admin-pin'] || '');
    const ok = got.length === pin.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(pin));
    if (ok) { fails.delete(who); return true; }
    const expired = f && f.until && f.until <= Date.now(); // a finished lockout starts the count again
    const n = (f && !expired ? f.n : 0) + 1;
    fails.set(who, { n, until: n >= LOCK.TRIES ? Date.now() + LOCK.MS : 0 });
    json(res, 401, { error: got ? 'Wrong PIN.' : 'PIN required.', needPin: true });
    return false;
  }

  async function handle(req, res, url) {
    let route = url.pathname.replace(/^\/api\/admin\/?/, '');
    // /api/admin/nukta/... works on the Nukta prompts with the same routes; everything else is Kithba
    const nukta = /^nukta(\/|$)/.test(route);
    if (nukta) route = route.replace(/^nukta\/?/, '');
    const store = nukta ? nuktaStore : kithba;
    const m = req.method;
    // the page asks first whether it needs a PIN at all
    if (route === 'whoami' && m === 'GET') return json(res, 200, { needPin: !(localBypass && isLocal(req)) });
    if (!authorised(req, res)) return;
    if (!store) return json(res, 404, { error: 'Unknown admin request.' });
    try {
      if (route === 'login' && m === 'POST') return json(res, 200, { ok: true });
      const game = nukta ? 'nukta' : 'kithba';
      // how much of what's switched on has been played since the last "start fresh"
      const played = () => (history ? history.stats(game, store.bank().map((q) => q.id)) : null);
      if (route === 'questions' && m === 'GET') return json(res, 200, { ...store.all(), categories: nukta ? NUKTA_CATEGORIES : CATEGORIES, played: played() });
      if (route === 'history' && m === 'DELETE') { if (history) history.reset(game); return json(res, 200, { ok: true, played: played() }); }
      if (route === 'questions' && m === 'POST') {
        const r = store.add(await body(req));
        return json(res, r.errors.length ? 400 : 200, { ...r, summary: store.summary() });
      }
      let mm = route.match(/^questions\/([\w-]{1,40})$/);
      if (mm && m === 'PUT') { const r = store.update(mm[1], await body(req)); return json(res, r.errors.length ? 400 : 200, { ...r, summary: store.summary() }); }
      if (mm && m === 'DELETE') return store.remove(mm[1]) ? json(res, 200, { ok: true, summary: store.summary() }) : json(res, 404, { error: 'Not found.' });
      mm = route.match(/^questions\/([\w-]{1,40})\/enabled$/);
      if (mm && m === 'POST') { const b = await body(req); return store.setEnabled(mm[1], !!b.on) ? json(res, 200, { ok: true, summary: store.summary() }) : json(res, 404, { error: 'Not found.' }); }
      if (route === 'mode' && m === 'POST') { const b = await body(req); store.setMode(b.mode); return json(res, 200, { ok: true, summary: store.summary() }); }
      if (route === 'check' && m === 'POST') {
        // dry run: validate a draft and test a sample lie against it
        const b = await body(req);
        if (nukta) { // dry run: validate a draft and say whether it duplicates an existing prompt
          const r = nValidate(b);
          const dup = r.q.q ? store.dupOf(r.q.q, b.id) : null;
          return json(res, 200, { ...r, duplicate: dup ? { id: dup.id, q: dup.q, builtIn: !String(dup.id).startsWith('c-') } : null });
        }
        const r = validate(b);
        const lie = String(b.lie || '').trim();
        return json(res, 200, { ...r, lie: lie ? { text: lie, accepted: !isTruthy(lie, r.q) } : null });
      }
      if (route === 'export' && m === 'GET') {
        return json(res, 200, store.exportData(), { 'Content-Disposition': `attachment; filename="${nukta ? 'nukta-prompts' : 'kithba-questions'}-${new Date().toISOString().slice(0, 10)}.json"` });
      }
      if (route === 'import' && m === 'POST') {
        const b = await body(req);
        const r = store.importData(b.data, { replace: !!b.replace });
        return json(res, r.error ? 400 : 200, { ...r, summary: store.summary() });
      }
      return json(res, 404, { error: 'Unknown admin request.' });
    } catch (e) {
      return json(res, e.message === 'too big' ? 413 : 400, { error: e.message === 'too big' ? 'That file is too big (1 MB max).' : 'Could not read that request.' });
    }
  }

  return { handle, pin };
}

module.exports = { createAdmin };
