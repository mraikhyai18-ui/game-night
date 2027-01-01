'use strict';
// Table chat, for games whose meta says `chat: true`: a button in the top bar, a panel over the lower part of the screen,
// and a speech bubble by the sender's name while the panel is closed. The shell passes messages in; the game can say
//   nameTag(id) -> { el, box }  where that person's name is, and the area a bubble may use (so it never covers the board)
//   colorOf(id) -> a colour for them, and myTurn() -> whether they should get back to the game
// The rules (who may type, how much, how fast) are the server's: see chat.js next to server.js.
(() => {
  const CSS = `
#chatBtn { flex:none; position:relative; width:44px; height:34px; padding:0; display:grid; place-items:center; border:2px solid var(--ink); border-radius:12px; background:var(--panel-2); color:#fff; box-shadow:0 3px 0 var(--ink), var(--rim); cursor:pointer; }
#chatBtn svg { width:21px; height:21px; display:block; fill:currentColor; } #chatBtn.on { background:#ffd23f; color:var(--dark); } #chatBtn.off { opacity:.55; }
#chatBtn b { position:absolute; right:-8px; top:-8px; min-width:21px; height:21px; padding:0 4px; border-radius:11px; background:#ffd23f; border:2px solid var(--ink); color:var(--dark); font-size:12.5px; line-height:17px; font-weight:700; text-align:center; }
#chatBtn b:empty { display:none; }
#chatBub { position:absolute; z-index:18; padding:8px 14px 9px; border:2.5px solid var(--ink); border-radius:17px; background:var(--who); color:var(--dark); box-shadow:0 4px 0 var(--ink); font:inherit; font-size:16px; font-weight:700; line-height:19px; text-align:start; cursor:pointer; animation:chatpop .22s cubic-bezier(.3,1.5,.5,1); }
#chatBub span { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
#chatBub::after { content:''; position:absolute; left:var(--tail); bottom:-8.5px; width:11px; height:11px; background:var(--who); border:solid var(--ink); border-width:0 2.5px 2.5px 0; transform:rotate(45deg); }
#chatBub.loose::after { bottom:auto; top:-8.5px; border-width:2.5px 0 0 2.5px; } /* no name to point at: it hangs from the chat button */
@keyframes chatpop { from { transform:scale(.6); opacity:0; } }
#chatBack { position:absolute; inset:0; z-index:19; background:rgba(8,5,26,.3); }
#chat { position:absolute; left:0; right:0; bottom:0; z-index:20; height:min(400px, 72%); display:flex; flex-direction:column; background:var(--panel); border-top:2.5px solid var(--ink); border-radius:22px 22px 0 0; box-shadow:0 -8px 22px rgba(5,3,15,.5), inset 0 2px 0 rgba(255,255,255,.14); overflow:hidden; animation:chatup .16s ease-out; }
@keyframes chatup { from { transform:translateY(40px); opacity:0; } }
#chat button { border:2px solid var(--ink); color:#fff; font:inherit; font-weight:700; cursor:pointer; white-space:nowrap; touch-action:manipulation; }
#chat .head { flex:none; display:flex; align-items:center; gap:9px; padding:9px 10px 9px 16px; } #chat h2 { margin:0; font-size:20px; font-weight:700; line-height:26px; }
#chat .gap { flex:1; } #chat .sw { min-height:34px; padding:0 10px; border-color:transparent; background:none; color:var(--muted); font-size:13.5px; text-decoration:underline; text-underline-offset:3px; } #chat .sw.sure { color:#ffd23f; }
#chat .turn { height:36px; padding:0 15px; border-radius:18px; background:#0fd58c; color:var(--dark); font-size:15px; box-shadow:0 3px 0 var(--ink); animation:chatturn .8s ease-in-out 4 alternate; }
@keyframes chatturn { to { box-shadow:0 3px 0 var(--ink), 0 0 0 4px rgba(15,213,140,.45); } }
#chat .x { width:44px; height:36px; padding:0; display:grid; place-items:center; border-radius:12px; background:var(--panel-2); box-shadow:0 3px 0 var(--ink), var(--rim); } #chat .x svg { width:17px; height:17px; fill:none; stroke:currentColor; stroke-width:3.6; stroke-linecap:round; }
#chat .list { flex:1; min-height:0; overflow-y:auto; overscroll-behavior:contain; padding:10px 12px; background:#1f1940; font-size:15.5px; font-weight:500; line-height:20px; display:flex; flex-direction:column; }
#chat .list > :first-child { margin-top:auto; }
#chat .m { max-width:84%; align-self:flex-start; margin-top:8px; padding:5px 13px 7px; border-radius:15px 15px 15px 5px; background:#4a3f82; color:#fff; overflow-wrap:anywhere; -webkit-user-select:text; user-select:text; }
#chat .m b { display:block; font-size:13px; font-weight:700; line-height:17px; color:var(--name); } #chat .m span { display:block; }
#chat .m.again { margin-top:3px; padding-top:7px; border-top-left-radius:5px; } #chat .m.big span { font-size:30px; line-height:36px; }
#chat .m.me { align-self:flex-end; padding-top:7px; border-radius:15px 15px 5px 15px; background:var(--who); color:var(--dark); } #chat .m.me.again { border-top-right-radius:5px; }
#chat .none { margin:auto; padding:0 18px; color:var(--muted); text-align:center; }
#chat .fast { flex:none; display:flex; gap:7px; padding:10px 10px 4px; overflow-x:auto; overscroll-behavior:contain; scrollbar-width:none; } #chat .fast::-webkit-scrollbar { display:none; }
#chat .fast button { flex:none; height:36px; padding:0 13px; border-radius:18px; background:var(--panel-2); font-size:15px; box-shadow:0 3px 0 var(--ink), var(--rim); } #chat .fast button.e { font-size:19px; line-height:1; } #chat .fast button:active { transform:translateY(2px); box-shadow:0 1px 0 var(--ink); }
#chat form { flex:none; display:flex; gap:8px; margin:0; padding:9px 10px max(13px, env(safe-area-inset-bottom)); }
#chat input { flex:1; min-width:0; height:46px; padding:0 14px; border:2.5px solid var(--ink); border-radius:15px; background:#1f1940; color:#fff; font:500 16px/1.2 Fredoka, system-ui, sans-serif; box-shadow:var(--rim); outline:none; -webkit-user-select:text; user-select:text; } #chat input:focus { border-color:#ffd23f; } #chat input::placeholder { color:#c4bce6; opacity:1; }
#chat form button { flex:none; width:54px; height:46px; padding:0; display:grid; place-items:center; border-width:2.5px; border-radius:15px; background:var(--accent); box-shadow:0 3px 0 var(--ink), var(--rim); } #chat form svg { width:22px; height:22px; fill:currentColor; }
/* strangers can join: no typing, all the quick replies at hand instead */
#chat.quick form { display:none; } #chat.quick .fast { display:grid; grid-template-columns:repeat(21, 1fr); gap:9px 0; padding:11px 9px max(13px, env(safe-area-inset-bottom)); } #chat.quick .fast button { margin:0 3.5px; padding:0; height:38px; border-radius:12px; grid-column:span 7; } #chat.quick .fast button.e { grid-column:span 3; font-size:21px; }
#chat.shut { height:auto; } #chat.shut .fast, #chat.shut form, #chat.shut .sw, #chat.read .fast, #chat.read form { display:none; } /* (read: a shared screen that hosts. It can read along and switch the chat off, but it has nobody to speak for) */ #chat .on { margin-top:12px; min-height:44px; padding:0 18px; border-radius:14px; background:var(--accent); box-shadow:0 3px 0 var(--ink), var(--rim); }
/* with the keyboard up there's little room: what you're answering and what you type matter most */
#chat.typing .fast { display:none; } #chat.tight .head { display:none; } #chat.typing form { padding-bottom:9px; }
@media (orientation:landscape) { #chat { left:auto; width:min(440px, 60%); height:min(560px, 100%); border-left:2.5px solid var(--ink); border-radius:22px 0 0 0; } }
@media (max-height:520px) { #chatBub { padding:4px 11px 5px; font-size:14px; line-height:17px; border-radius:13px; } #chat .head { padding:6px 8px 7px 14px; } #chat .list { padding:7px 10px; } #chat .fast { padding-top:7px; } #chat form { padding:7px 8px 9px; } #chat input, #chat form button { height:42px; } #chat.quick .fast { gap:7px 0; } #chat.quick .fast button { height:33px; } }
#bar.chatting .t { min-width:42px; } /* the game's symbol stays whole, however long the name of who's away */
@media (max-width:389px) { #bar.chatting #away { padding:3px 8px; } #bar.chatting #away span { display:none; } } /* no room for a name next to the chat button: 💤 alone still opens the list */
@media (min-width:900px) and (min-height:560px) { #chatBub { font-size:20px; line-height:24px; } }
@media (min-width:1600px) and (min-height:850px) { body.tv #chat { zoom:1.4; } }
body.tv #chatBub { font-size:clamp(24px, 3.8vh, 56px); line-height:1.2; padding:.8vh 1.4vw 1vh; border-radius:2.4vh; cursor:default; }
@media (prefers-reduced-motion:reduce) { #chatBub, #chat, #chat .turn { animation:none; } }`;
  const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 4.5l15 15M19.5 4.5l-15 15"/></svg>';
  const SEND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.2 3.7 21.4 11.1c.8.3.8 1.5 0 1.8L3.2 20.3c-.8.3-1.6-.5-1.3-1.3L4.3 13l9.2-1-9.2-1L1.9 5c-.3-.8.5-1.6 1.3-1.3z"/></svg>';
  const KEEP = 50, PLAIN = '#cdb8ff'; // messages shown; the colour of someone who isn't on a team
  const onlyEmoji = (s) => /^[\p{Extended_Pictographic}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}\s]{1,14}$/u.test(s);
  // a lighter shade of a colour, readable as small text on the dark bubbles
  const light = (hex) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.55 + 255 * 0.45).toString(16).padStart(2, '0')).join('');

  GN.chat = (api, shell) => { // shell: { send(message), game() }
    const $ = (id) => document.getElementById(id), esc = api.esc;
    const stage = $('stage'), bar = $('bar'), btn = $('chatBtn');
    document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
    stage.insertAdjacentHTML('beforeend', `<button id="chatBub" class="hidden" type="button" aria-label="Open the chat"></button><div id="chatBack" class="hidden"></div>
      <section id="chat" class="hidden" role="dialog" aria-label="Chat"><div class="head"><h2>Chat</h2><button class="sw" type="button"></button><i class="gap"></i><button class="turn" type="button">Your turn</button><button class="x" type="button" aria-label="Close the chat">${X}</button></div>
      <div class="list" role="log" aria-live="polite"></div><div class="fast" aria-label="Quick replies"></div>
      <form><input type="text" maxlength="140" dir="auto" autocomplete="off" enterkeyhint="send" placeholder="Message everyone…" aria-label="Message to everyone"><button type="submit" aria-label="Send">${SEND}</button></form></section>`);
    const el = $('chat'), bub = $('chatBub'), q = (s) => el.querySelector(s);
    const listEl = q('.list'), fast = q('.fast'), form = q('form'), input = q('input'), sw = q('.sw'), turn = q('.turn');
    const isTV = () => document.body.classList.contains('tv');
    const game = (what, ...a) => { const g = shell.game(); return g && g[what] ? g[what](...a) : undefined; };

    let info = null;             // { on, typing } from the room, or null in a game without chat
    let list = [], quick = [], code = '';
    let open = false, read = 0;  // the number of the last message this phone has seen
    let sent = null;             // typed, but not back from the server yet
    let b = null, bTimer = 0;    // the message in the bubble
    const colours = new Map();   // kept, so someone who has left keeps their colour
    const colourOf = (id) => { const c = game('colorOf', id); if (c) colours.set(id, c); return c || colours.get(id) || PLAIN; };

    // ---------- new messages ----------
    const last = () => (list.length ? list[list.length - 1].n : 0);
    function markRead() {
      read = Math.max(read, last());
      try { sessionStorage.setItem('gn-chat', JSON.stringify({ code, read })); } catch {} // (only how far, never what was said)
      count();
    }
    function count() {
      const n = isTV() ? 0 : list.filter((m) => m.n > read && m.id !== api.me).length;
      btn.querySelector('b').textContent = n ? (n > 9 ? '9+' : n) : '';
      btn.setAttribute('aria-label', n ? `Chat, ${n} new` : 'Chat');
    }
    // the whole conversation: on arriving, on coming back, or when the host has switched it off or on
    function state(m, room) {
      quick = m.quick; list = m.list.slice(-KEEP);
      if (room !== code) { // someone who has just sat down isn't told about what was said before, unless they reloaded the page
        code = room;
        let old = null; try { old = JSON.parse(sessionStorage.getItem('gn-chat')); } catch {}
        read = old && old.code === code ? old.read : last();
      }
      if (sent && !list.some((x) => x.id === api.me && x.text === sent)) giveBack(); // lost with the connection
      sent = null;
      drawFast(); drawList();
      if (open) markRead(); else count();
    }
    function said(m) {
      list.push(m); if (list.length > KEEP) list.shift();
      if (m.id === api.me) sent = null;
      if (open) { drawList(m.id === api.me); markRead(); return; }
      if (m.id === api.me) markRead(); else { count(); api.sound('chat'); }
      bubble(m);
    }
    const giveBack = () => { if (!input.value) input.value = sent; };
    function unsaid(m) { api.toast(m.msg); if (sent) giveBack(); sent = null; }

    // ---------- the bubble ----------
    function bubble(m) {
      clearTimeout(bTimer);
      b = m; bTimer = setTimeout(pop, 3500 + Math.min(3500, m.text.length * 60));
      bub.classList.add('hidden'); void bub.offsetWidth; // start its little jump again
      bub.classList.remove('hidden');
      place();
    }
    function pop() { b = null; clearTimeout(bTimer); bub.classList.add('hidden'); }
    function place() { // above the sender's name; under the chat button if their name isn't on the screen
      if (!b) return;
      const s = stage.getBoundingClientRect(), tag = game('nameTag', b.id) || {};
      const box = tag.box ? tag.box.getBoundingClientRect() : s, r = tag.el ? tag.el.getBoundingClientRect() : null;
      const there = !!r && r.width > 0 && r.right > box.left + 14 && r.left < box.right - 24;
      const lo = Math.max(box.left, s.left) + 6, hi = Math.min(box.right, s.right) - 8;
      bub.style.setProperty('--who', colourOf(b.id));
      bub.classList.toggle('loose', !there);
      const html = `<span dir="auto">${there ? '' : `${esc(b.name)}: `}${esc(b.text)}</span>`;
      if (bub.innerHTML !== html) bub.innerHTML = html;
      bub.style.maxWidth = `${Math.min(hi - lo, isTV() ? 900 : 360)}px`;
      const w = bub.offsetWidth, h = bub.offsetHeight, c = btn.getBoundingClientRect();
      const at = there ? Math.max(lo + 16, Math.min(hi - 16, r.left + 14)) : c.width ? c.left + c.width / 2 : hi - 30; // what the tail points at
      const x = Math.max(lo, Math.min(hi - w, there ? at - 36 : hi - w));
      bub.style.left = `${x - s.left}px`;
      bub.style.top = `${there ? Math.max(1, r.top - s.top - h - 7) : 8}px`;
      bub.style.setProperty('--tail', `${Math.max(10, Math.min(w - 28, at - x - 8))}px`);
    }

    // ---------- the panel ----------
    function drawList(mine) {
      if (!info || !info.on) return;
      const atEnd = listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight < 60;
      listEl.innerHTML = list.map((m, i) => {
        const me = m.id === api.me, again = i > 0 && list[i - 1].id === m.id, c = colourOf(m.id);
        return `<div class="m${me ? ' me' : ''}${again ? ' again' : ''}${onlyEmoji(m.text) ? ' big' : ''}" style="--who:${c};--name:${light(c)}">${me || again ? '' : `<b dir="auto">${esc(m.name)}</b>`}<span dir="auto">${esc(m.text)}</span></div>`;
      }).join('') || `<p class="none">No messages yet.${isTV() ? '' : '<br>Everyone in this game sees what you send, and it\'s all gone when the game closes.'}</p>`;
      if (mine || atEnd) listEl.scrollTop = listEl.scrollHeight;
    }
    function drawFast() { // one row, mixing emoji and phrases; where nobody can type, everything at once
      const all = quick.map((t, i) => ({ t, i, e: onlyEmoji(t) })), e = all.filter((x) => x.e), p = all.filter((x) => !x.e);
      const row = info && !info.typing ? [...e, ...p] : [e[0], ...p.slice(0, 3), ...all.map((_, k) => [e[k + 1], p[k + 3]]).flat()].filter(Boolean);
      const html = row.map((x) => `<button type="button" data-q="${x.i}" class="${x.e ? 'e' : ''}">${esc(x.t)}</button>`).join('');
      if (fast.innerHTML !== html) fast.innerHTML = html;
    }
    function draw() {
      if (!info) return;
      el.classList.toggle('quick', !info.typing); el.classList.toggle('shut', !info.on); el.classList.toggle('read', isTV());
      btn.classList.toggle('on', open); btn.classList.toggle('off', !info.on);
      sw.style.display = api.isHost && info.on ? '' : 'none';
      if (!sw.classList.contains('sure')) sw.textContent = 'Turn off';
      turn.style.display = game('myTurn') ? '' : 'none';
      if (!info.on) listEl.innerHTML = '<div class="none">The chat is off for everyone.<br><button class="on" type="button">Turn it on</button></div>';
    }
    function show() {
      open = true; pop(); draw(); drawFast(); drawList();
      el.classList.remove('hidden'); $('chatBack').classList.remove('hidden');
      listEl.scrollTop = listEl.scrollHeight;
      markRead(); keyboard();
      if (matchMedia('(pointer: fine)').matches && info.on && info.typing && !isTV()) input.focus(); // with a mouse there's no keyboard to cover the game
    }
    function hide() {
      if (!open) return;
      open = false; input.blur(); $('toast').style.bottom = '';
      el.classList.add('hidden'); $('chatBack').classList.add('hidden'); btn.classList.remove('on');
    }
    // The on-screen keyboard covers the bottom of the page without telling the layout: sit on top of it instead.
    // (Some Android browsers squeeze the page itself; then there's only less room.)
    const vv = window.visualViewport;
    function keyboard() {
      if (!open || !vv) return;
      const s = stage.getBoundingClientRect(), bottom = vv.offsetTop + vv.height, writing = document.activeElement === input;
      const over = writing && s.bottom + 1 - vv.height > 120, up = over || (writing && s.height < 380);
      const room = over ? bottom - Math.max(s.top, vv.offsetTop) : s.height;
      el.classList.toggle('typing', up); el.classList.toggle('tight', up && room < 190);
      el.style.bottom = over ? `${Math.max(0, s.bottom - bottom)}px` : '';
      el.style.height = up ? `${Math.min(400, room)}px` : '';
      $('toast').style.bottom = up ? `${document.documentElement.clientHeight - Math.min(bottom, s.bottom) + 74}px` : ''; // short notices would be behind it, too
      if (up) listEl.scrollTop = listEl.scrollHeight;
      if (!over && vv.offsetTop > 0 && vv.scale <= 1.01) scrollTo(0, 0); // Safari can leave the page pushed up
    }
    if (vv) { vv.addEventListener('resize', keyboard); vv.addEventListener('scroll', keyboard); }
    input.addEventListener('focus', () => setTimeout(keyboard, 60)); input.addEventListener('blur', () => setTimeout(keyboard, 60));

    // ---------- taps ----------
    const say = (o) => { shell.send({ t: 'say', ...o }); api.sound('tap'); };
    btn.onclick = () => (open ? hide() : show());
    bub.onclick = () => { if (!btn.classList.contains('hidden')) show(); };
    $('chatBack').onclick = hide; turn.onclick = hide; q('.x').onclick = hide;
    fast.onclick = (e) => { const t = e.target.closest('[data-q]'); if (t) say({ q: Number(t.dataset.q) }); };
    form.onsubmit = (e) => { e.preventDefault(); const text = input.value.trim(); if (!text) return; sent = text; input.value = ''; say({ text }); };
    form.querySelector('button').addEventListener('mousedown', (e) => e.preventDefault()); // sending keeps the keyboard up
    listEl.onclick = (e) => { if (e.target.closest('.on')) shell.send({ t: 'chat', on: true }); };
    let sure = 0;
    sw.onclick = () => { // switching it off wipes the messages, so it takes a second tap
      if (sw.classList.contains('sure')) { shell.send({ t: 'chat', on: false }); unsure(); return; }
      sw.classList.add('sure'); sw.textContent = 'Sure? For everyone'; sure = setTimeout(unsure, 3500);
    };
    function unsure() { clearTimeout(sure); sw.classList.remove('sure'); sw.textContent = 'Turn off'; }
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
    window.addEventListener('resize', () => { place(); keyboard(); });
    stage.addEventListener('scroll', place, true);

    // ---------- what the shell calls ----------
    return {
      state, said, unsaid,
      room(r) { // every news about the room: who's host, whether the chat is on
        const was = info;
        info = r.chat || null;
        const mine = !!info && !!((info.on && !isTV()) || api.isHost); // (a shared screen only if it's in charge)
        btn.classList.toggle('hidden', !mine); bar.classList.toggle('chatting', mine);
        if (was && info && was.on && !info.on) { pop(); if (!api.isHost) api.toast('The host switched the chat off'); }
        if (!mine) hide();
        if (open) { draw(); drawFast(); drawList(); }
        place();
      },
      open: show,
      follow() { if (open) turn.style.display = game('myTurn') ? '' : 'none'; place(); }, // the game has moved on
      gone() { hide(); pop(); unsure(); info = null; list = []; code = ''; sent = null; input.value = ''; colours.clear(); btn.classList.add('hidden'); bar.classList.remove('chatting'); },
    };
  };
})();
