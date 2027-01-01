'use strict';
// The shared screen's lobby, for every game: logo, QR code, address, room code and who's in. On the device that hosts it also
// has the Start button, the settings and the 👑. A game calls GN.screenLobby(api, {...}) and then .draw(element) or .cover(root).
(() => {
  const CSS = `.tvl { min-height:100%; display:flex; flex-direction:column; gap:min(22px, 2.6vh); padding:min(28px, 3vh) 40px min(24px, 3vh); max-width:1500px; margin:0 auto; }
.tvl-logo { text-align:center; line-height:1; }
.tvl-logo b { display:block; font-size:clamp(48px, min(9vw, 13vh), 128px); font-weight:950; letter-spacing:.04em; color:#fff;
text-shadow: 0 6px 0 var(--tvl-shadow), 0 12px 30px rgba(0,0,0,.5); transform: rotate(-2deg); animation: tvlwob 4s ease-in-out infinite; }
.tvl-logo span { display:block; font-size:clamp(22px, min(3.4vw, 5vh), 48px); font-weight:800; color:var(--tvl-logo2); margin-top:4px; }
.tvl-logo small { display:block; color:var(--tvl-soft); font-size:clamp(14px, min(1.4vw, 2.4vh), 20px); margin-top:6px; }
@keyframes tvlwob { 50% { transform: rotate(1deg) scale(1.03); } }
.tvl-main { display:grid; grid-template-columns: minmax(0, 1.15fr) 1fr; gap:32px; align-items:start; }
.tvl-join { background:#fff; color:var(--tvl-ink); border-radius:26px; padding:22px; box-shadow: 0 10px 0 var(--tvl-shadow); display:grid; grid-template-columns: auto 1fr; gap:6px 24px; align-items:center; }
.tvl-x .tvl-logo b { font-size:clamp(40px, min(9vw, 9vh), 128px); } /* a smaller logo and QR make room for the extra panel */
.tvl-x .tvl-qr { width:clamp(160px, 29vh, 320px); }
.tvl-left { display:flex; flex-direction:column; gap:min(20px, 2.4vh); min-width:0; } /* opts.extraLeft: extra goes under the QR card */
.tvl-join > .tvl-qr { grid-row: span 2; }
.tvl-join .tvl-txt { min-width:0; }
.tvl-join .tvl-foot { grid-column: 1 / -1; }
.tvl-join h3 { margin:0 0 6px; font-size:clamp(20px, 3.4vh, 30px); font-weight:900; text-transform:uppercase; letter-spacing:.05em; }
.tvl-qr { width:clamp(180px, 36vh, 320px); aspect-ratio:1; display:block; }
.tvl-or { margin:4px 0 2px; font-size:15px; color:var(--tvl-mute); }
.tvl-url { font-size:clamp(20px, 3.4vh, 30px); font-weight:900; line-height:1.2; overflow-wrap:anywhere; -webkit-user-select:all; user-select:all; } .tvl-url span { white-space:nowrap; } /* a long address only breaks after a dot */
.tvl-code { margin-top:10px; font-size:15px; color:var(--tvl-mute); }
.tvl-code b { display:block; font-size:clamp(40px, 8vh, 64px); letter-spacing:.18em; padding-left:.18em; color:var(--tvl-accent); line-height:1.05; }
.tvl-net { margin-top:10px; font-size:13px; color:var(--tvl-faint); }
.tvl-net button { border:1px solid var(--tvl-faint); background:#fff; color:var(--tvl-shadow); border-radius:999px; padding:4px 10px; font-size:13px; cursor:pointer; }
.tvl-warn { margin-top:10px; background:#fff1d6; color:#7a4b00; border-radius:12px; padding:8px 10px; font-size:13px; text-align:left; }
.tvl-pl h3 { margin:0 0 12px; font-size:22px; font-weight:900; display:flex; gap:10px; align-items:baseline; }
.tvl-pl h3 small { font-size:15px; color:var(--tvl-soft); font-weight:600; }
.tvl-slots { display:grid; grid-template-columns: repeat(2, 1fr); gap:12px; }
.tvl-slot { display:flex; align-items:center; gap:14px; min-height:clamp(52px, 9vh, 74px); border-radius:18px; padding:12px 16px; font-size:24px; font-weight:800;
background:rgba(255,255,255,.1); overflow:hidden; }
.tvl-slot i { background:rgba(0,0,0,.25); flex:none; width:48px; height:48px; border-radius:50%; display:grid; place-items:center; font-style:normal; font-size:22px; font-weight:900; }
.tvl-slot span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .tvl-slot.long { font-size:20px; line-height:1.08; } .tvl-slot.long span { white-space:normal; overflow-wrap:anywhere; } .tvl-slots.two { grid-template-columns:1fr; } .tvl-slots.two .tvl-slot { min-height:clamp(58px, 11vh, 104px); font-size:clamp(22px, 4vh, 44px); }
.tvl-slot em { margin-left:auto; flex:none; font-style:normal; font-size:13px; font-weight:900; letter-spacing:.06em; background:#ffd23f; color:#3a2a00; border-radius:999px; padding:4px 10px; }
.tvl-slot.empty { background:transparent; border:3px dashed rgba(255,255,255,.18); color:rgba(255,255,255,.35); font-size:17px; font-weight:700; }
.tvl-slot.new { animation: tvlpop .45s cubic-bezier(.2,1.5,.4,1); }
.tvl-status { text-align:center; font-size:clamp(18px, 2vw, 28px); font-weight:800; background:rgba(0,0,0,.25); border-radius:18px; padding:14px 18px; margin-top:auto; }
.tvl-status b { color:#ffd23f; } .tvl-status > span { min-width:0; }
.tvl-status.go { position:sticky; bottom:0; z-index:3; display:flex; flex-wrap:wrap; align-items:center; gap:10px clamp(10px, 1.2vw, 20px); text-align:left; background:#1c1438; border:2.5px solid var(--ink); padding:clamp(9px, 1.5vh, 16px) clamp(10px, 1.4vw, 20px) clamp(13px, 1.9vh, 20px) clamp(14px, 1.8vw, 28px); } .tvl-status.go > span { flex:1 1 300px; line-height:1.2; }
.tvl-status .btn { flex:none; min-height:clamp(46px, 6.6vh, 74px); padding:4px clamp(14px, 1.7vw, 30px); font-size:clamp(16px, 2.3vh, 26px); } .tvl-status .btn.primary { min-width:clamp(150px, 16vw, 290px); font-size:clamp(19px, 3vh, 34px); }
.tvl-line { margin:12px 2px 0; font-size:clamp(15px, 2.1vh, 22px); color:var(--tvl-soft); } .tvl-line b { color:#fff; }
.tvl-slot .x, .tvl .km-tcol .x { flex:none; width:36px; height:36px; margin-left:8px; padding:0; border-radius:11px; border:2.5px solid var(--ink); background:rgba(0,0,0,.35); color:#fff; font:inherit; font-size:16px; cursor:pointer; } .tvl-slot em + .x { margin-left:0; } .tvl-slot .x:first-of-type { margin-left:auto; }
.tvl-cover { position:absolute; inset:0; z-index:11; overflow:auto; background:var(--tvl-bg, var(--bg)); }
.tvl-corner { position:fixed; right:14px; top:14px; z-index:12; display:flex; gap:8px; }
.tvl-corner button { border:1px solid rgba(255,255,255,.3); background:rgba(0,0,0,.35); color:#fff; border-radius:12px; padding:8px 12px; font-size:14px; cursor:pointer; }
.tvl-strip { margin-top:16px; text-align:center; color:var(--tvl-soft); font-size:18px; }
.tvl-strip b { color:#fff; }
body.tv.tvlobby #bar { display:none; }
.tvl-logo b.long { font-size:clamp(34px, min(7.4vw, 12vh), 128px); }
@media (min-width: 1600px) and (min-height: 850px) { .tvl { zoom:1.2; } .tvl-x, .tvl-r { zoom:1.07; } }
@media (min-width: 900px) and (max-width: 1150px) { .tvl-slot.long { font-size:16px; } .tvl { padding-left:24px; padding-right:24px; } .tvl-main { gap:22px; } .tvl-join { padding:16px; gap:4px 16px; } .tvl-qr, .tvl-x .tvl-qr { width:clamp(150px, 20vw, 220px); } .tvl-url { font-size:19px; } .tvl-join h3 { font-size:21px; } .tvl-code b { font-size:42px; } }
@media (min-width: 641px) and (max-width: 1100px) and (orientation: portrait) { .tvl-corner .lb { display:none; } .tvl-corner button { min-width:44px; } } /* (or they'd cover the title) */
@media (max-width: 1100px) and (orientation: portrait), (max-width: 899px) { .tvl-main { grid-template-columns: minmax(0, 1fr); } .tvl-join { justify-self:center; order:1; } .tvl-left { display:contents; } .tvl-pl { order:2; } .tvl-left > :not(.tvl-join) { order:3; } /* who's in comes before the categories */ .tvl-url { font-size:clamp(16px, 3vw, 26px); } .tvl-join h3 { white-space:nowrap; } }
@media (max-width: 800px) { .tvl-status.go > span { flex-basis:100%; text-align:center; } .tvl-status.go .btn { flex:1 1 auto; } .tvl-status.go .btn.primary { flex-grow:3; } }
@media (max-width: 640px) { /* a phone that hosts: title and QR code small enough to see who's in. A tap on the code makes it big */
  .tvl { padding:10px 12px 0; gap:10px; } .tvl-corner { position:static; justify-content:space-between; margin:10px 12px -2px; } .tvl-corner button { padding:7px 12px; } .tvl-logo b { font-size:34px; } .tvl-x .tvl-logo b { font-size:34px; } .tvl-logo span { display:inline-block; font-size:22px; } .tvl-logo small { font-size:13.5px; margin-top:3px; }
  .tvl-main { gap:14px; } .tvl-left { gap:10px; } .tvl-join { width:100%; grid-template-columns:auto minmax(0, 1fr); gap:4px 12px; padding:10px 12px 10px 8px; border-radius:22px; box-shadow:0 6px 0 var(--tvl-shadow); } .tvl-join > .tvl-qr, .tvl-x .tvl-qr { width:min(42vw, 168px); } .tvl-join h3 { font-size:18px; margin:0; letter-spacing:.02em; white-space:normal; } .tvl-or { font-size:13px; margin:2px 0 0; } .tvl-url { font-size:15px; line-height:1.15; } .tvl-code { margin-top:5px; font-size:13px; } .tvl-code b { font-size:34px; letter-spacing:.1em; padding:0; } .tvl-net { margin:0; font-size:12px; line-height:1.2; }
  .tvl-pl h3 { margin-bottom:8px; font-size:19px; } .tvl-pl h3 small { font-size:13.5px; } .tvl-slots { gap:8px; } .tvl-slot { min-height:46px; padding:5px 9px 6px; gap:8px; font-size:16px; border-radius:14px; } .tvl-slot i { width:30px; height:30px; font-size:15px; } .tvl-slot.long { font-size:14px; } .tvl-slot em { font-size:11px; padding:2px 7px; } .tvl-slot.empty { font-size:13.5px; } .tvl-slot.spare { display:none; } .tvl-slot .x { width:30px; height:30px; }
  .tvl-status.go { margin:auto -4px 0; padding:8px 10px 12px; gap:8px; border-radius:20px 20px 0 0; border-bottom:0; } .tvl-status.go > span { font-size:15.5px; } .tvl-status.go .btn { min-height:48px; padding:4px 12px; font-size:15.5px; } .tvl-status.go .btn.primary { min-width:130px; font-size:19px; } }
@media (max-width: 480px) { .tvl-status.go .btn .lb { display:none; } .tvl-status.go .btn:not(.primary) { flex:0 0 56px; font-size:21px; } }
@media (orientation: landscape) and (max-height: 480px) { /* a phone on its side: the code on the left, the players on the right */
  .tvl { padding:7px 12px 0; gap:7px; } .tvl .tvl-logo { text-align:left; } .tvl .tvl-logo b { font-size:27px; transform:none; animation:none; } .tvl-logo span, .tvl-logo small, .tvl > .kb-saw, .tvl > .nk-wave { display:none; } .tvl-corner { position:fixed; right:10px; top:5px; margin:0; } .tvl-corner button { padding:5px 10px; font-size:13px; }
  .tvl-main { grid-template-columns:minmax(0, 1.1fr) minmax(0, 1fr); gap:10px 14px; } .tvl-join { width:100%; grid-template-columns:auto minmax(0, 1fr); gap:2px 10px; padding:7px 10px 7px 6px; border-radius:18px; box-shadow:0 5px 0 var(--tvl-shadow); order:0; } .tvl-join > .tvl-qr, .tvl-x .tvl-qr { width:min(42vh, 20vw); } .tvl-join h3 { font-size:15px; margin:0; white-space:normal; } .tvl-or, .tvl-net { display:none; } .tvl-url { font-size:13.5px; line-height:1.15; } .tvl-code { margin-top:3px; font-size:12px; } .tvl-code b { font-size:27px; letter-spacing:.08em; padding:0; }
  .tvl-pl h3 { margin-bottom:5px; font-size:16px; } .tvl-slots { grid-template-columns:1fr 1fr; gap:6px; } .tvl-slot, .tvl-slots.two .tvl-slot { min-height:38px; padding:3px 8px 4px; gap:7px; font-size:15px; border-radius:12px; } .tvl-slot i { width:26px; height:26px; font-size:13px; } .tvl-slot.long { font-size:13px; } .tvl-slot.spare { display:none; }
  .tvl-status.go { margin:auto 0 0; padding:6px 8px 10px 12px; border-radius:16px 16px 0 0; flex-wrap:nowrap; } .tvl-status.go > span { flex:1 1 110px; font-size:14px; text-align:left; } .tvl-status.go .btn .lb { display:none; } .tvl .km-tcol h4 small { display:none; } .tvl-status.go .btn { flex:none; min-height:40px; font-size:14.5px; padding:3px 12px; } .tvl-status.go .btn.primary { min-width:120px; font-size:17px; } }
@keyframes tvlpop { from { transform: scale(.85); opacity:0; } }
.tvl-wide { max-width:none !important; padding:0 !important; min-height:100%; display:flex; flex-direction:column; }
.tvl-wide > .tvl { flex:1; width:100%; }
`;
  let styled = false;
  const AV = ['#ce1126', '#2f80ed', '#16a085', '#f39c12', '#8e44ad', '#d35400', '#2c3e50', '#c0392b'];

  // ---------- where phones go to join, and the QR code for it (the big screen and every phone's lobby use these) ----------
  const isLocalHost = () => /^(localhost|127\.|\[?::1\]?$)/.test(location.hostname);
  let info = null, infoP = null, ipIdx = 0;
  try { ipIdx = Number(localStorage.getItem('gn-ip')) || 0; } catch {}
  // A page opened as http://localhost can't put "localhost" in a QR code (each phone would open itself), so ask the
  // server for this computer's Wi-Fi address, and draw again once it's known.
  function findAddress(redraw) {
    if (!isLocalHost() || info) return;
    if (!infoP) infoP = fetch('/api/info').then((r) => r.json()).catch(() => ({ ips: [], port: location.port })).then((j) => { info = j; });
    infoP.then(redraw);
  }
  function joinHost() {
    if (!isLocalHost()) return { host: location.host };
    if (!info) return { host: null };
    if (!info.ips.length) return { host: null, warn: 'This computer doesn\'t seem to be on Wi-Fi or Ethernet, so phones can\'t reach it. Connect it to the same network as the phones and reload.' };
    const ip = info.ips[ipIdx % info.ips.length];
    const port = location.port || info.port;
    return { host: port && port !== '80' ? `${ip}:${port}` : ip, many: info.ips.length > 1 };
  }
  const joinUrl = (code) => { const { host } = joinHost(); return host ? `${isLocalHost() ? 'http:' : location.protocol}//${host}/?room=${code}` : ''; }; // (online it's https)
  function nextAddress() { ipIdx++; try { localStorage.setItem('gn-ip', String(ipIdx % ((info && info.ips.length) || 1))); } catch {} }

  function qrSvg(text, attrs = 'class="tvl-qr" id="tvQr"') {
    if (typeof qrcode !== 'function') return '';
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(), pad = 3;
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + pad} ${r + pad}h1v1h-1z`;
    return `<svg ${attrs} viewBox="0 0 ${n + pad * 2} ${n + pad * 2}" shape-rendering="crispEdges" role="img" aria-label="QR code to join"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#120914"/></svg>`;
  }
  GN.joining = { find: findAddress, host: joinHost, url: joinUrl, next: nextAddress, qr: qrSvg };

  GN.screenLobby = (api, opts) => {
    if (!styled) { const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); styled = true; }
    const esc = api.esc;
    const theme = { ink: '#2a0a10', shadow: '#8d0b1a', accent: '#ce1126', soft: '#f3c6cc', mute: '#6b2a35', logo2: '#ffb3bd', faint: '#9a5560', ...(opts.theme || {}) };
    const vars = Object.entries(theme).map(([k, v]) => `--tvl-${k}:${v}`).join(';');
    const isScreen = () => document.body.classList.contains('tv');
    const since = new Map(); // when each player was first drawn here: they pop in
    if (isScreen()) findAddress(() => opts.rerender && opts.rerender());
    function html() {
      const room = api.room;
      if (!room) return '';
      const max = room.meta.max, min = room.meta.min;
      const seated = room.members.filter((m) => m.seat >= 0), line = room.members.filter((m) => m.seat < 0 && !m.tv);
      const host = api.isHost, boss = room.members.find((m) => m.id === room.host);
      const jh = joinHost(), now = performance.now();
      const url = joinUrl(room.code);
      let slots = '';
      for (let i = 0; i < max; i++) {
        const m = seated[i];
        if (!m) { slots += `<div class="tvl-slot empty ${i >= Math.max(min, seated.length + 1) ? 'spare' : ''}">${i < Math.max(min, seated.length + 1) ? 'Waiting for a player…' : 'Empty seat'}</div>`; continue; }
        if (!since.has(m.id)) since.set(m.id, now);
        slots += `<div class="tvl-slot ${m.name.length > 10 && max > 2 ? 'long' : ''} ${now - since.get(m.id) < 600 ? 'new' : ''}" ${api.nap(m.id)} style="background:${AV[Math.abs(m.id) % AV.length]}"><i>${esc((m.name || '?').replace(/^\W+/, '').slice(0, 1).toUpperCase() || '?')}</i><span>${esc(m.name)}</span>${m.id === room.host ? '<em>👑 Host</em>' : m.bot ? '<em style="background:rgba(0,0,0,.3);color:#fff">computer</em>' : ''}${m.bot && host ? `<button class="x" data-rm="${m.id}" aria-label="Remove ${esc(m.name)}">✕</button>` : api.outBtn(m)}</div>`;
      }
      for (const id of since.keys()) if (!seated.some((m) => m.id === id)) since.delete(id);
      const need = min - seated.length, people = seated.some((m) => !m.bot), full = seated.length >= max;
      const waiting = !people ? 'Grab your phone and scan the code to join!' : need > 0 ? `Waiting for ${need} more player${need > 1 ? 's' : ''}…` : '';
      const btn = (act, label, cls = '', off = false, say = '') => `<button class="btn ${cls}" data-act="${act}" ${off ? 'disabled' : ''} ${say ? `aria-label="${say}"` : ''}>${label}</button>`;
      // the device that hosts starts the game. Any other screen says who does, and can ask to
      const status = host ? `<span>${waiting || (full ? 'Everyone\'s in. Start when you\'re ready.' : 'Start when everyone\'s here.')}</span>${room.meta.bots ? btn('bot', '🤖<span class="lb">Add computer</span>', '', full, 'Add a computer player') : ''}${people || room.members.some((m) => m.tv && m.id !== api.me) ? btn('crown', '👑<span class="lb">Hand over</span>', '', false, 'Let another device run the game') : ''}${btn('start', 'Start game', 'primary', need > 0 || !people)}`
        : `<span>${room.wants === api.me ? `Asked <b>${esc(api.hostName)}</b> to let this screen host. They can answer on their device.` : waiting || (boss ? `<b>👑 ${esc(api.hostName)}</b> starts the game.` : 'Ready when you are.')}</span>${boss && room.wants !== api.me ? btn('ask', '👑 Host here') : ''}`;
      const corner = `<div class="tvl-corner">${document.fullscreenEnabled && !document.fullscreenElement ? '<button data-act="fs" aria-label="Full screen">⛶<span class="lb"> Full screen</span></button>' : ''}${host && room.chat ? `<button data-act="chat" aria-label="Chat">💬<span class="lb"> Chat${room.chat.on ? '' : ' is off'}</span></button>` : ''}<button data-act="exit">✕ Exit</button></div>`;
      return `${corner} <div class="tvl${opts.extraLeft ? ' tvl-x' : ''}${opts.roster ? ' tvl-r' : ''}" style="${vars}">
        <div class="tvl-logo"><b class="${opts.logo.length > 9 ? 'long' : ''}">${esc(opts.logo)}</b>${opts.arabic ? `<span dir="rtl">${esc(opts.arabic)}</span>` : ''}<small>${esc(opts.tagline || '')}</small></div>
        ${opts.divider || ''}
        <div class="tvl-main">
          ${opts.extraLeft ? '<div class="tvl-left">' : ''}
          <div class="tvl-join" data-act="qr">
            ${url ? qrSvg(url) : `<div class="tvl-qr" style="display:grid;place-items:center;color:var(--tvl-faint);font-size:40px">${jh.warn ? '⚠️' : '…'}</div>`}
            <div class="tvl-txt">
              <h3>Scan to play</h3>
              ${url ? `<div class="tvl-or">or type this on your phone</div><div class="tvl-url" id="tvUrl">${esc(jh.host).split(/(?<=\.)/).map((x) => `<span>${x}</span>`).join('<wbr>')}</div>` : ''}
              <div class="tvl-code">Room code<b id="tvCode">${esc(room.code)}</b></div>
            </div>
            <div class="tvl-txt">${url && location.protocol !== 'https:' ? '<div class="tvl-net">📶 Phones must be on the same Wi-Fi as this screen.</div>' : ''}
              ${jh.many ? `<div class="tvl-net">Phones can't connect? <button data-act="ip">Try another address</button></div>` : ''}</div>
            ${jh.warn ? `<div class="tvl-warn tvl-foot">${esc(jh.warn)}</div>` : ''}
          </div>
          ${opts.extraLeft ? `${opts.extra ? opts.extra() : ''}</div>` : ''}
          <div class="tvl-pl">
            <h3>Players <small>${seated.length} / ${max}${full ? ` · full, ${opts.votes ? 'others can watch and vote' : 'others can watch'}` : ''}</small></h3>
            ${opts.roster ? opts.roster() : `<div class="tvl-slots ${max === 2 ? 'two' : ''}">${slots}</div>`}
            ${line.length ? `<div class="tvl-line">${max === 2 ? 'Next in line' : 'Watching'}: <b>${line.map((m) => esc(m.name)).join(', ')}</b></div>` : ''}
            ${opts.extra && !opts.extraLeft ? opts.extra() : ''}
            ${api.settingsHtml()}
          </div>
        </div>
        <div class="tvl-status ${host || (boss && room.wants !== api.me) ? 'go' : ''}" id="tvStatus">${status}</div>
      </div>`;
    }
    // a one-line reminder for between games
    function strip() {
      const jh = joinHost();
      return isScreen() && api.room && jh.host ? `<div class="tvl-strip" style="${vars}">New players can join at <b>${esc(jh.host)}</b> with code <b>${esc(api.room.code)}</b></div>` : '';
    }
    // handles the lobby's own buttons; returns true if it did
    function click(act) {
      if (act === 'exit') { api.leave(); return true; }
      if (act === 'chat') { api.openChat(); return true; }
      if (act === 'qr') { if (innerWidth <= 640) api.openQr(); return true; } // (on anything bigger it's big already)
      if (act === 'start') { api.send({ a: 'start' }); api.sound('tap'); return true; }
      if (act === 'bot') { api.addBot(); api.sound('tap'); return true; }
      if (act === 'crown') { api.openCrown(); return true; }
      if (act === 'ask') { api.askCrown(); return true; }
      if (act === 'ip') { nextAddress(); opts.rerender && opts.rerender(); return true; }
      if (act === 'fs') { try { document.documentElement.requestFullscreen().then(() => opts.rerender && opts.rerender()).catch(() => {}); } catch {} return true; }
      return false;
    }
    // call after each render: hides the app bar while the lobby fills the screen
    function mark(box, inLobby) {
      const on = inLobby && isScreen();
      box.classList.toggle('tvl-wide', on);
      document.body.classList.toggle('tvlobby', on);
    }
    // only when something has changed: a button that's rebuilt under a finger loses the tap
    function draw(box) {
      const h = html();
      if (box.dataset.h !== h) { box.dataset.h = h; box.innerHTML = h; }
      mark(box, true);
    }
    // for a game that has no place of its own for it: a lobby over the whole play area. Call the result with whether it's on
    function cover(root) {
      const el = document.createElement('div');
      el.className = 'tvl-cover hidden'; if (theme.bg) el.style.setProperty('--tvl-bg', theme.bg);
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) click(b.dataset.act); });
      root.append(el);
      return (on) => { el.classList.toggle('hidden', !on); if (on) draw(el); else mark(el, false); };
    }
    // for a game made of text: as big as the screen allows without scrolling, on a phone as on a TV. "key" says which screen of the
    // game it is, so the size only starts afresh when there's something new to look at. "first" is the size to try first
    let fitted = '', fitKey = '', fitMax = 0, ro = null;
    function fit(box, key = fitKey, first = fitMax) {
      fitKey = key; fitMax = first;
      const out = box.parentElement, W = out.clientWidth, H = out.clientHeight, tall = H > W;
      if (!isScreen() || document.body.classList.contains('tvlobby')) { if (box.style.zoom) box.style.zoom = fitted = ''; return; }
      if (!ro) { ro = new ResizeObserver(() => fit(box)); ro.observe(out); }
      if (!W || !H) return;
      out.classList.toggle('tall', tall);
      const now = `${key}|${W}|${H}`; let z = Number(box.style.zoom) || 1;
      if (now !== fitted) { fitted = now; z = first || Math.min(1.7, W / (tall ? 700 : 1164)); }
      for (z = Math.floor(z * 20 + 0.01) / 20; ; z -= 0.05) { box.style.zoom = z.toFixed(2); if (z <= (H < 420 ? 0.42 : 0.5) || (out.scrollHeight <= H + 1 && out.scrollWidth <= W + 1)) break; }
    }
    return { html, draw, cover, strip, click, mark, fit, isScreen, joinHost, destroy: () => { if (ro) ro.disconnect(); document.body.classList.remove('tvlobby'); } };
  };
})();
