'use strict';
// Big-screen lobby shared by the TV games (Jackbox-style): logo, QR code, address, room code,
// player slots and who the VIP is. A game calls GN.screenLobby(api, {...}) and renders .html().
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
.tvl-x .tvl-logo b { font-size:clamp(44px, min(9vw, 10vh), 128px); } /* a smaller logo and QR make room for the extra panel */
.tvl-x .tvl-qr { width:clamp(160px, 29vh, 320px); }
.tvl-left { display:flex; flex-direction:column; gap:min(20px, 2.4vh); min-width:0; } /* opts.extraLeft: extra goes under the QR card */
.tvl-join > .tvl-qr { grid-row: span 2; }
.tvl-join .tvl-txt { min-width:0; }
.tvl-join .tvl-foot { grid-column: 1 / -1; }
.tvl-join h3 { margin:0 0 6px; font-size:clamp(20px, 3.4vh, 30px); font-weight:900; text-transform:uppercase; letter-spacing:.05em; }
.tvl-qr { width:clamp(180px, 36vh, 320px); aspect-ratio:1; display:block; }
.tvl-or { margin:4px 0 2px; font-size:15px; color:var(--tvl-mute); }
.tvl-url { font-size:clamp(20px, 3.4vh, 30px); font-weight:900; word-break:break-all; -webkit-user-select:all; user-select:all; }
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
.tvl-slot span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.tvl-slot em { margin-left:auto; flex:none; font-style:normal; font-size:13px; font-weight:900; letter-spacing:.06em; background:#ffd23f; color:#3a2a00; border-radius:999px; padding:4px 10px; }
.tvl-slot.empty { background:transparent; border:3px dashed rgba(255,255,255,.18); color:rgba(255,255,255,.35); font-size:17px; font-weight:700; }
.tvl-slot.new { animation: tvlpop .45s cubic-bezier(.2,1.5,.4,1); }
.tvl-status { text-align:center; font-size:clamp(18px, 2vw, 28px); font-weight:800; background:rgba(0,0,0,.25); border-radius:18px; padding:14px 18px; margin-top:auto; }
.tvl-status b { color:#ffd23f; }
.tvl-corner { position:fixed; right:14px; top:14px; z-index:12; display:flex; gap:8px; }
.tvl-corner button { border:1px solid rgba(255,255,255,.3); background:rgba(0,0,0,.35); color:#fff; border-radius:12px; padding:8px 12px; font-size:14px; cursor:pointer; }
.tvl-strip { margin-top:16px; text-align:center; color:var(--tvl-soft); font-size:18px; }
.tvl-strip b { color:#fff; }
body.tv.tvlobby #bar { display:none; }
@media (max-width: 1100px) { .tvl-main { grid-template-columns: 1fr; } .tvl-join { justify-self:center; } .tvl-left { align-items:center; } .tvl-url { white-space:nowrap; font-size:clamp(16px, 3vw, 26px); } .tvl-join h3 { white-space:nowrap; } }
@media (max-width: 640px) { .tvl { padding:18px 16px; } .tvl-join { grid-template-columns: 1fr; text-align:center; } .tvl-join > .tvl-qr { grid-row:auto; margin:0 auto; width:min(260px, 70vw); } .tvl-slots { grid-template-columns: 1fr; } .tvl-slot { font-size:19px; min-height:58px; } }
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
    let seen = new Set();
    if (isScreen()) findAddress(() => opts.rerender && opts.rerender());
    function html() {
      const room = api.room;
      if (!room) return '';
      const max = room.meta.max, min = room.meta.min;
      const seated = room.members.filter((m) => m.seat >= 0);
      const vip = room.members.find((m) => m.id === room.host);
      const jh = joinHost();
      const url = joinUrl(room.code);
      let slots = '';
      for (let i = 0; i < max; i++) {
        const m = seated[i];
        if (!m) { slots += `<div class="tvl-slot empty">${i < Math.max(min, seated.length + 1) ? 'Waiting for a player…' : 'Empty seat'}</div>`; continue; }
        slots += `<div class="tvl-slot ${seen.has(m.id) ? '' : 'new'}" ${api.nap(m.id)} style="background:${AV[Math.abs(m.id) % AV.length]}"><i>${esc((m.name || '?').replace(/^\W+/, '').slice(0, 1).toUpperCase() || '?')}</i><span>${esc(m.name)}</span>${m.id === room.host ? '<em>⭐ VIP</em>' : m.bot ? '<em style="background:rgba(0,0,0,.3);color:#fff">computer</em>' : ''}</div>`;
      }
      seen = new Set(seated.map((m) => m.id));
      const status = !seated.length ? 'Grab your phone and scan the code to join!'
        : seated.length < min ? `Waiting for at least ${min - seated.length} more player${min - seated.length > 1 ? 's' : ''}…`
        : vip ? `<b>⭐ ${esc(vip.name)}</b>, press <b>Everybody's in</b> on your phone when everyone's here.`
        : 'Ready when you are.';
      return `<div class="tvl${opts.extraLeft ? ' tvl-x' : ''}" style="${vars}">
        <div class="tvl-logo"><b>${esc(opts.logo)}</b>${opts.arabic ? `<span dir="rtl">${esc(opts.arabic)}</span>` : ''}<small>${esc(opts.tagline || '')}</small></div>
        ${opts.divider || ''}
        <div class="tvl-main">
          ${opts.extraLeft ? '<div class="tvl-left">' : ''}
          <div class="tvl-join">
            ${url ? qrSvg(url) : `<div class="tvl-qr" style="display:grid;place-items:center;color:var(--tvl-faint);font-size:40px">${jh.warn ? '⚠️' : '…'}</div>`}
            <div class="tvl-txt">
              <h3>Scan to play</h3>
              ${url ? `<div class="tvl-or">or type this on your phone</div><div class="tvl-url" id="tvUrl">${esc(jh.host)}</div>` : ''}
              <div class="tvl-code">Room code<b id="tvCode">${esc(room.code)}</b></div>
            </div>
            <div class="tvl-txt">${url && location.protocol !== 'https:' ? '<div class="tvl-net">📶 Phones must be on the same Wi-Fi as this screen.</div>' : ''}
              ${jh.many ? `<div class="tvl-net">Phones can't connect? <button data-act="ip">Try another address</button></div>` : ''}</div>
            ${jh.warn ? `<div class="tvl-warn tvl-foot">${esc(jh.warn)}</div>` : ''}
          </div>
          ${opts.extraLeft ? `${opts.extra ? opts.extra() : ''}</div>` : ''}
          <div class="tvl-pl">
            <h3>Players <small>${seated.length} / ${max}${seated.length >= max ? ` · full, others can watch${opts.roster ? '' : ' and vote'}` : ''}</small></h3>
            ${opts.roster ? opts.roster() : `<div class="tvl-slots">${slots}</div>`}
            ${opts.extra && !opts.extraLeft ? opts.extra() : ''}
            ${api.settingsHtml ? api.settingsHtml('tv') : ''}
          </div>
        </div>
        <div class="tvl-status" id="tvStatus">${status}</div>
      </div>
      <div class="tvl-corner">${document.fullscreenEnabled && !document.fullscreenElement ? '<button data-act="fs">⛶ Full screen</button>' : ''}<button data-act="exit">✕ Exit</button></div>`;
    }
    // a one-line reminder for between games
    function strip() {
      const jh = joinHost();
      return isScreen() && api.room && jh.host ? `<div class="tvl-strip" style="${vars}">New players can join at <b>${esc(jh.host)}</b> with code <b>${esc(api.room.code)}</b></div>` : '';
    }
    // handles the lobby's own buttons; returns true if it did
    function click(act) {
      if (act === 'exit') { api.leave(); return true; }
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
    return { html, strip, click, mark, isScreen, joinHost, destroy: () => document.body.classList.remove('tvlobby') };
  };
})();
