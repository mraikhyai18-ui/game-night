'use strict';
// Kithba (كذبة) — Fibbage-style bluffing with Bahrain facts. Phone UI + big-screen (TV) layout.
GN.register('kithba', (root, api, kept) => {
  const AV = ['#ce1126', '#2f80ed', '#16a085', '#f39c12', '#8e44ad', '#d35400', '#2c3e50', '#c0392b'];
  root.innerHTML = `
    <style>
      .kb { position:absolute; inset:0; overflow-y:auto; overflow-x:hidden; background:
        radial-gradient(circle at 20% 0%, rgba(206,17,38,.35), transparent 55%), #1a0b10; color:#fff; }
      .kb-in { max-width:640px; margin:0 auto; padding:12px 14px 28px; }
      /* (the shared screen: sizes for a width of 1100, which lobby.fit then makes bigger or smaller) */
      body.tv .kb-in { max-width:1164px; padding:20px 32px 24px; } body.tv .kb.tall .kb-in { max-width:700px; padding:16px 24px 20px; }
      body.tv .kb-top { font-size:20px; } body.tv .kb-top .kb-time { font-size:32px; } body.tv .kb-bar { height:7px; } body.tv .kb-sub { font-size:21px; } body.tv .kb-h { font-size:32px; } body.tv .kb-btn { font-size:19px; } body.tv .kb-players { justify-content:center; gap:9px; } body.tv .kb-pl { font-size:19px; padding:6px 15px 6px 6px; } body.tv .kb-pl i { width:30px; height:30px; font-size:16px; } body.tv .kb-row { justify-content:center; } body.tv .kb-q small { font-size:16px; } body.tv .kb-src { font-size:15px; }
      body.tv .kb-big { font-size:78px; line-height:1.1; } body.tv .kb-big small { font-size:28px; }
      /* the flag's serrated edge, as a divider */
      .kb-saw { height:14px; background:#fff; clip-path: polygon(0 0,100% 0,100% 100%,90% 0,80% 100%,70% 0,60% 100%,50% 0,40% 100%,30% 0,20% 100%,10% 0,0 100%); opacity:.92; margin:10px 0; }
      .kb-top { display:flex; align-items:center; gap:10px; font-size:13px; color:#f3c6cc; }
      .kb-top b { color:#fff; }
      .kb-mult { background:#ce1126; color:#fff; border-radius:999px; padding:3px 10px; font-weight:800; }
      .kb-time { margin-left:auto; font-variant-numeric:tabular-nums; font-weight:800; font-size:18px; min-width:2.2em; text-align:right; }
      .kb-bar { height:5px; background:rgba(255,255,255,.15); border-radius:3px; overflow:hidden; margin-top:6px; }
      .kb-bar i { display:block; height:100%; background:#fff; transition: width 1s linear; }
      .kb-q { background:#fff; color:#2a0a10; border-radius:18px; padding:18px 18px 20px; font-size:20px; line-height:1.35; font-weight:650; margin-top:12px;
        box-shadow: 0 8px 0 #8d0b1a; position:relative; }
      body.tv .kb-q { font-size:34px; padding:28px 32px; }
      .kb-q .blank { display:inline-block; min-width:4.5em; border-bottom:4px solid #ce1126; color:#ce1126; text-align:center; font-weight:900; }
      .kb-q small { display:block; margin-top:8px; font-size:12px; font-weight:600; color:#9a5560; letter-spacing:.06em; text-transform:uppercase; }
      .kb-h { font-size:22px; font-weight:900; margin:18px 0 6px; overflow-wrap:anywhere; }
      .kb-sub { color:#f3c6cc; font-size:14px; margin:0 0 12px; }
      .kb-input { display:flex; gap:8px; }
      .kb-input input { flex:1; min-width:0; padding:14px; border-radius:14px; border:2px solid rgba(255,255,255,.25); background:rgba(0,0,0,.25); color:#fff; font-size:18px; outline:none; -webkit-user-select:text; user-select:text; }
      .kb-input input:focus { border-color:#fff; }
      .kb-btn { flex:none; border:0; border-radius:14px; padding:14px 16px; font-weight:800; font-size:16px; background:#fff; color:#8d0b1a; cursor:pointer; }
      .kb-btn.red { background:#ce1126; color:#fff; }
      .kb-btn.ghost { background:transparent; color:#fff; border:2px solid rgba(255,255,255,.3); }
      .kb-btn:disabled { opacity:.4; }
      .kb-row { display:flex; gap:8px; flex-wrap:wrap; margin-top:10px; }
      .kb-chip { border:1px solid rgba(255,255,255,.3); background:rgba(255,255,255,.06); color:#fff; border-radius:999px; padding:8px 12px; font-size:14px; cursor:pointer; }
      .kb-players { display:flex; gap:6px; flex-wrap:wrap; margin-top:14px; }
      .kb-pl { display:flex; align-items:center; gap:6px; border-radius:999px; padding:5px 10px 5px 5px; background:rgba(255,255,255,.08); font-size:13px; }
      .kb-pl i { width:22px; height:22px; border-radius:50%; display:grid; place-items:center; font-style:normal; font-weight:900; font-size:12px; }
      .kb-pl.done { background:#fff; color:#2a0a10; }
      .kb-opts { display:grid; gap:10px; margin-top:12px; }
      body.tv .kb-opts { grid-template-columns: 1fr 1fr; }
      .kb-opt { display:flex; align-items:center; gap:10px; width:100%; text-align:left; border:2px solid rgba(255,255,255,.2); background:rgba(255,255,255,.07);
        color:#fff; border-radius:14px; padding:14px; font-size:18px; font-weight:700; cursor:pointer; }
      body.tv .kb-opt { font-size:26px; padding:18px 22px; }
      .kb-opt.sel { background:#fff; color:#8d0b1a; border-color:#fff; }
      .kb-opt.mine { opacity:.45; border-style:dashed; }
      .kb-opt span { flex:1; text-transform:uppercase; letter-spacing:.02em; }
      .kb-like { border:0; background:none; font-size:20px; cursor:pointer; padding:2px 4px; filter: grayscale(1); opacity:.6; }
      .kb-like.on { filter:none; opacity:1; }
      .kb-card { margin-top:16px; background:#fff; color:#2a0a10; border-radius:20px; padding:22px 18px; text-align:center; animation: kbpop .35s cubic-bezier(.2,1.4,.4,1); }
      body.tv .kb-card { padding:36px; }
      @keyframes kbpop { from { transform: scale(.85); opacity:0; } }
      .kb-card .ans { font-size:28px; font-weight:900; text-transform:uppercase; }
      body.tv .kb-card .ans { font-size:48px; }
      .kb-card .who { margin-top:10px; font-size:15px; color:#6b2a35; }
      .kb-stamp { display:inline-block; margin-top:14px; padding:8px 16px; border:4px solid; border-radius:10px; font-weight:900; font-size:22px; letter-spacing:.06em;
        transform: rotate(-4deg); animation: kbstamp .4s ease-out .9s both; }
      @keyframes kbstamp { from { transform: scale(2.4) rotate(-4deg); opacity:0; } to { transform: scale(1) rotate(-4deg); opacity:1; } }
      .kb-stamp.lie { color:#ce1126; border-color:#ce1126; }
      .kb-stamp.truth { color:#16a085; border-color:#16a085; }
      .kb-stamp.house { color:#7f8c8d; border-color:#7f8c8d; }
      .kb-board { margin-top:14px; display:grid; gap:6px; }
      .kb-brow { display:flex; align-items:center; gap:10px; background:rgba(255,255,255,.08); border-radius:12px; padding:10px 12px; font-size:16px; }
      body.tv .kb-brow { font-size:24px; padding:14px 18px; }
      .kb-brow b { margin-left:auto; font-variant-numeric:tabular-nums; }
      .kb-brow .plus { color:#7dffb2; font-weight:800; font-size:13px; }
      .kb-brow.me { outline:2px solid #fff; }
      .kb-src { display:block; margin-top:12px; color:#f3c6cc; font-size:12px; word-break:break-all; }
      .kb-aw { display:grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap:8px; margin-top:12px; }
      .kb-aw div { background:rgba(255,255,255,.08); border-radius:14px; padding:12px; font-size:13px; color:#f3c6cc; }
      .kb-aw b { display:block; color:#fff; font-size:16px; margin-top:2px; }
      .kb-big { font-size:40px; font-weight:900; text-align:center; margin-top:40px; }
      .kb-big small { display:block; font-size:16px; color:#f3c6cc; font-weight:600; margin-top:6px; }
      .kb-q.was { font-size:16px; } body.tv .kb-q.was { font-size:27px; padding:20px 28px; }
      body.tv .kb-board.many { grid-auto-flow:column; grid-auto-columns:minmax(0, 1fr); grid-template-rows:repeat(var(--rows), auto); } body.tv .kb-brow .plus { font-size:20px; }
      body.tv .kb-end { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1fr); gap:0 22px; align-items:start; } body.tv .kb-end.many, body.tv .kb-end.solo, body.tv .kb.tall .kb-end { grid-template-columns:minmax(0, 1fr); } body.tv .kb-end.solo { max-width:760px; margin:0 auto; } body.tv .kb-end .kb-aw { margin-top:14px; } body.tv .kb-aw div { font-size:17px; } body.tv .kb-aw b { font-size:22px; } body.tv .kb-end .kb-card { margin-top:10px; padding:14px 18px; } body.tv .kb-end .kb-card .ans { font-size:28px; } body.tv .kb-end .kb-card .who { font-size:17px; margin:0; } body.tv .kb-champ { font-size:52px; margin-top:0; } body.tv .kb-champ small { font-size:22px; margin-top:2px; }
      body.tv .kb-in .kb-cats, body.tv .kb-in .kb-cats h4, body.tv .kb-in .gset, body.tv .kb-in .gset h4 { text-align:center; justify-content:center; } body.tv .kb-in .kb-cats h4 button { margin-left:0; font-size:15px; } body.tv .kb-in .kb-chips, body.tv .kb-in .gset .opts { justify-content:center; } body.tv .kb-in .gset h4, body.tv .kb-in .gset button { font-size:16px; } body.tv .kb-foot { position:sticky; bottom:0; margin-top:12px; } body.tv .kb-foot .kb-btn { font-size:24px; padding:13px 34px; }
      /* categories: chips in the lobby (host can toggle), and a tag on each question */
      .kb-cats { margin:14px 0 4px; text-align:left; }
      .kb-cats h4 { margin:0 0 6px; font-size:13px; color:var(--muted, #f3c6cc); font-weight:700; display:flex; gap:8px; align-items:center; }
      .kb-cats h4 button { margin-left:auto; border:0; background:none; color:#ff8a3d; font-weight:800; font-size:12px; cursor:pointer; }
      .kb-chips { display:flex; flex-wrap:wrap; gap:6px; }
      .kb-cat { border:1px solid rgba(255,255,255,.25); background:rgba(255,255,255,.05); color:#fff; border-radius:999px; padding:7px 11px; font-size:13.5px; font-weight:700; cursor:pointer; }
      .kb-cat small { opacity:.65; font-weight:600; margin-left:3px; }
      .kb-cat.on { background:#ce1126; border-color:#ce1126; }
      .kb-cat:disabled { cursor:default; }
      .kb-cat.ro { cursor:default; }
      .kb-catwarn { font-size:12.5px; color:#ffcf6b; margin-top:6px; }
      .kb-qcat { display:inline-block; font-size:12px; font-weight:800; border-radius:999px; padding:2px 9px; background:rgba(255,255,255,.12); color:#fff; margin-left:auto; }
      body.tv .kb-qcat { font-size:18px; padding:4px 14px; }
      .tvl .kb-cats { margin-top:4px; display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
      .tvl .kb-cats h4 { margin:0; font-size:15px; }
      .tvl .kb-cat { font-size:clamp(13px, 2vh, 20px); padding:4px 10px; } .tvl .kb-cat small { display:none; } .tvl button.kb-cat { padding:5px 10px; } .tvl .kb-chips { gap:5px; }
      .tvl .tvl-slot { min-height:clamp(46px, 7.6vh, 74px); }
    </style>
    <div class="kb"><div class="kb-in" id="kbIn"></div></div>`;
  const box = root.querySelector('#kbIn');
  let v = null, draft = '', lastKey = '', lastStep = -1, liked = new Set(), shownReveal = '';
  const esc = api.esc;
  const colorOf = (id) => AV[Math.abs(Number(id) || 0) % AV.length];
  const avatar = (id, name) => `<i style="background:${colorOf(id)}">${esc((name || '?').replace(/^\W+/, '').slice(0, 1).toUpperCase())}</i>`;
  const qHtml = (q) => esc(q).replace('_____', '<span class="blank">?</span>');
  const isTV = () => document.body.classList.contains('tv') || api.seat < 0;
  const isScreen = () => document.body.classList.contains('tv'); // a real big screen, not a phone that's watching

  // big-screen lobby (QR code, room code, player slots), shared with the other TV games
  const lobby = GN.screenLobby(api, { logo: 'KITHBA', arabic: 'كذبة', tagline: 'The bluffing game from Bahrain: lie to your friends, find the truth.',
    divider: '<div class="kb-saw" style="margin:0"></div>', rerender: () => render(true), extra: () => catsHtml(), extraLeft: true, votes: true });

  // ---------- categories ----------
  function catsHtml() {
    const c = v && v.cats;
    if (!c || !c.list.length) return '';
    const host = api.isHost;
    const chips = c.list.map((x) => (host
      ? `<button class="kb-cat ${x.on ? 'on' : ''}" data-cat="${esc(x.id)}" aria-pressed="${x.on}">${esc(x.icon)} ${esc(x.name)}<small>${x.n}</small></button>`
      : x.on ? `<span class="kb-cat ro on">${esc(x.icon)} ${esc(x.name)}</span>` : '')).join('');
    return `<div class="kb-cats"><h4>${host ? 'Question categories' : 'Categories'}${host && !c.all ? '<button data-catall>Select all</button>' : ''}</h4>
      <div class="kb-chips">${chips}</div>
      ${c.short ? '<div class="kb-catwarn">Not many questions in these categories, so a few from others will be mixed in.</div>' : ''}</div>`;
  }
  function toggleCat(id) {
    const c = v && v.cats; if (!c) return;
    const on = new Set(c.list.filter((x) => x.on).map((x) => x.id));
    if (on.has(id)) { if (on.size === 1) { api.toast('Keep at least one category'); return; } on.delete(id); } else on.add(id);
    api.send({ a: 'cats', cats: [...on] }); api.sound('tap');
  }
  function catClick(e) {
    const b = e.target.closest('[data-cat],[data-catall]');
    if (!b || !api.isHost) return false;
    if (b.dataset.cat) toggleCat(b.dataset.cat);
    else api.send({ a: 'cats', cats: v.cats.list.map((x) => x.id) });
    return true;
  }

  function top() {
    const r = v.round;
    const total = v.phase === 'lie' ? 60 : v.phase === 'pick' ? 30 : 0;
    const pct = total ? Math.max(0, Math.min(100, (v.left / total) * 100)) : 0;
    return `<div class="kb-top"><span><b>${esc(r.name)}</b>${r.final ? '' : ` · Q${r.qInRound}/${r.nInRound}`}</span>${v.cat ? `<span class="kb-qcat">${esc(v.cat.icon)} ${esc(v.cat.name)}</span>` : ''}
      ${r.mult > 1 ? `<span class="kb-mult">×${r.mult} points</span>` : ''}
      ${total ? `<span class="kb-time">${v.left}</span>` : ''}</div>
      ${total ? `<div class="kb-bar"><i style="width:${pct}%"></i></div>` : ''}`;
  }
  const players = () => `<div class="kb-players">${v.players.map((p) => `<span class="kb-pl ${p.done ? 'done' : ''}" ${api.nap(p.id)}>${avatar(p.id, p.name)}${esc(p.name)}${p.id === api.me ? ' (you)' : ''}${p.done ? ' ✓' : ''}</span>`).join('')}</div>`;
  const boardDiv = (n) => `<div class="kb-board ${n > 6 ? 'many' : ''}" style="--rows:${Math.ceil(n / 2)}">`;
  const hostSkip = () => (api.isHost && (v.phase === 'lie' || v.phase === 'pick') ? `<div class="kb-row"><button class="kb-btn ghost" data-act="skip">⏭ Skip the wait</button></div>` : '');

  function render(force) {
    if (!v) return;
    if (isScreen() && v.phase === 'lobby') { lastKey = shownReveal = ''; lobby.draw(box); lobby.fit(box); return; }
    // re-render only when something visible changed (keeps the text box and focus intact)
    const k = JSON.stringify([v.phase, v.n, v.round && v.round.qi, v.myLie, v.myPick, v.myLikes, v.suggest, v.players && v.players.map((p) => p.done), v.reveal && v.reveal.length, v.left, api.isHost, v.ranking && v.ranking.length, v.cats && v.cats.list.map((x) => x.on).join()]);
    if (k === lastKey && !force) return;
    // a result card that's already on screen is never redrawn (not by the clock, a like, or someone joining),
    // so its pop-in and stamp animations play exactly once
    const revealKey = v.phase === 'reveal' && v.reveal ? `${v.n}:${v.reveal.length}` : '';
    if (revealKey && revealKey === shownReveal && box.querySelector('.kb-card')) { lastKey = k; return; }
    // the clock alone changed: patch it instead of rebuilding, so a tap on an answer is never lost mid-update
    if (!force && lastKey && JSON.stringify(JSON.parse(k).map((x, i) => (i === 9 ? 0 : x))) === JSON.stringify(JSON.parse(lastKey).map((x, i) => (i === 9 ? 0 : x)))) {
      const t = box.querySelector('.kb-time'); if (t) t.textContent = v.left;
      const total = v.phase === 'lie' ? 60 : v.phase === 'pick' ? 30 : 0;
      const bar = box.querySelector('.kb-bar i'); if (bar && total) bar.style.width = Math.max(0, Math.min(100, (v.left / total) * 100)) + '%';
      lastKey = k;
      return;
    }
    const typing = v.phase === 'lie' && document.activeElement && document.activeElement.id === 'kbLie';
    if (typing && lastKey && JSON.parse(lastKey)[0] === 'lie' && !force) {
      // only refresh the timer and player chips while someone is typing
      const t = box.querySelector('.kb-time'); if (t) t.textContent = v.left;
      const bar = box.querySelector('.kb-bar i'); if (bar) bar.style.width = Math.max(0, Math.min(100, (v.left / 60) * 100)) + '%';
      const pl = box.querySelector('.kb-players'); if (pl) pl.outerHTML = players();
      lastKey = k;
      return;
    }
    lastKey = k;
    let h = '';
    switch (v.phase) {
      case 'intro': {
        const r = v.round;
        h = `<div class="kb-big">${esc(r.name)}<small>${r.final ? 'One question. Triple points. Yalla!' : r.mult > 1 ? 'Everything is worth double now 🔥' : 'Write a lie good enough to fool your friends.'}</small></div>
          <div class="kb-saw"></div>
          <p class="kb-sub" style="text-align:center">Find the truth: <b>+${v.points.truth}</b> · Fool someone: <b>+${v.points.fool}</b> each</p>`;
        break;
      }
      case 'lie': {
        h = top() + `<div class="kb-q" dir="auto">${qHtml(v.q)}<small dir="ltr">Fill the blank with a believable lie</small></div>`;
        if (!v.playing) h += `<p class="kb-sub" style="margin-top:14px">${isTV() ? 'Players are writing their lies on their phones…' : 'You\'re watching — you\'ll play from the next question.'}</p>`;
        else if (v.myLie) {
          h += `<div class="kb-h">Your lie: “${esc(v.myLie)}”</div><p class="kb-sub">Zain! Waiting for the others… (you can still change it)</p>
            <div class="kb-input"><input id="kbLie" maxlength="40" autocomplete="off" placeholder="Change your lie" value=""><button class="kb-btn red" data-act="lie">Update</button></div>`;
        } else {
          h += `<div class="kb-input" style="margin-top:14px"><input id="kbLie" maxlength="40" autocomplete="off" placeholder="Type a lie…" value="${esc(draft)}"><button class="kb-btn red" data-act="lie">Send</button></div>
            <div class="kb-row"><button class="kb-btn ghost" data-act="lieforme">🎲 Lie for me</button></div>
            ${v.suggest.length ? `<div class="kb-row">${v.suggest.map((s) => `<button class="kb-chip" data-sug="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}`;
        }
        h += players() + hostSkip();
        break;
      }
      case 'pick': {
        h = top() + `<div class="kb-q" dir="auto">${qHtml(v.q)}<small dir="ltr">${v.playing ? 'Which one is the truth?' : 'Players are choosing…'}</small></div>
          <div class="kb-opts">${v.options.map((o) => {
            const sel = v.myPick === o.id, likedIt = v.myLikes.includes(o.id);
            return `<button class="kb-opt ${sel ? 'sel' : ''} ${o.mine ? 'mine' : ''}" data-opt="${o.id}" ${!v.playing || o.mine ? 'disabled' : ''}>
              <span dir="auto">${esc(o.text)}</span>${o.mine ? '<small>your lie</small>' : v.playing && v.myPick !== null && !sel ? `<em class="kb-like ${likedIt ? 'on' : ''}" data-like="${o.id}" role="button" aria-label="Like">❤️</em>` : ''}</button>`;
          }).join('')}</div>
          ${v.playing && v.myPick !== null ? '<p class="kb-sub" style="margin-top:10px">Locked in. ❤️ any lie you think is funny — the best one wins an award.</p>' : ''}` + players() + hostSkip();
        break;
      }
      case 'reveal': {
        const s = v.reveal[v.reveal.length - 1];
        const names = (arr) => arr.map(esc).join(', ');
        let stamp = '';
        if (s.kind === 'truth') stamp = `<div class="kb-stamp truth">THE TRUTH ✓</div><div class="who">${s.pickers.length ? `${names(s.pickers)} found it · +${s.pts}` : 'Nobody found it! 😅'}</div>`;
        else if (s.kind === 'house') stamp = `<div class="kb-stamp house">HOUSE LIE 🤖</div><div class="who">Our own fake. Fooled ${names(s.pickers)}!</div>`;
        else stamp = `<div class="kb-stamp lie">KITHBA! كذبة</div><div class="who">A lie by <b>${names(s.authors)}</b> · +${s.pts}${s.authors.length > 1 ? ' each' : ''}</div>`;
        h = `<div class="kb-q was" dir="auto">${qHtml(v.q)}</div>
          <div class="kb-card"><div class="ans" dir="auto">${esc(s.text)}</div>
          <div class="who">${s.pickers.length ? `Picked by ${names(s.pickers)}` : 'Nobody picked this'}</div>${stamp}</div>`;
        break;
      }
      case 'scores': {
        const g = v.gain || {};
        h = `<div class="kb-q was" dir="auto">${esc(v.q).replace('_____', `<span class="blank" style="color:#16a085;border-color:#16a085">${esc(v.answer)}</span>`)}</div>
          <div class="kb-h">Scores</div>
          ${boardDiv(v.board.length)}${v.board.map((p, i) => `<div class="kb-brow ${p.id === api.me ? 'me' : ''}">${i + 1}. ${esc(p.name)} ${g[p.id] ? `<span class="plus">+${g[p.id]}</span>` : ''}<b>${p.score.toLocaleString()}</b></div>`).join('')}</div>
          ${v.unpicked && v.unpicked.length ? `<p class="kb-sub" style="margin-top:12px">Nobody fell for: ${v.unpicked.map((u) => `“${esc(u.text)}”${u.house ? ' (house)' : ` (${u.authors.map(esc).join(', ')})`}`).join(' · ')}</p>` : ''}
          ${v.src ? `<a class="kb-src" href="${esc(v.src)}" target="_blank" rel="noopener">Fact source: ${esc(v.src)}</a>` : '<span class="kb-src">Question added by the host</span>'}`;
        break;
      }
      case 'over': {
        const w = v.ranking[0];
        const aw = v.awards || {};
        const card = (icon, title, a, one, many) => (a ? `<div>${icon} ${title}<b>${esc(a.name)}</b>${a.n} ${a.n === 1 ? one : many}</div>` : '');
        const tied = v.ranking.filter((p) => p.score === w.score);
        h = `<div class="kb-big kb-champ">🏆 ${tied.length > 1 ? `${tied.map((p) => esc(p.name)).join(' & ')} tie!` : `${esc(w.name)} wins!`}<small>${w.score.toLocaleString()} points${tied.some((p) => p.id === api.me) ? ' — mabrook!' : ''}</small></div>
          <div class="kb-saw"></div>
          <div class="kb-end ${v.ranking.length > 6 ? 'many' : Object.values(aw).some(Boolean) || v.bestLie ? '' : 'solo'}">${boardDiv(v.ranking.length)}${v.ranking.map((p, i) => `<div class="kb-brow ${p.id === api.me ? 'me' : ''}">${['🥇', '🥈', '🥉'][i] || (i + 1) + '.'} ${esc(p.name)}<b>${p.score.toLocaleString()}</b></div>`).join('')}</div>
          <div><div class="kb-aw">${card('🤥', 'Kaththab (best liar)', aw.liar, 'player fooled', 'players fooled')}${card('🔎', 'Truth finder', aw.sleuth, 'truth found', 'truths found')}${card('❤️', 'Crowd favourite', aw.fan, 'like', 'likes')}${card('🐑', 'Easiest to fool', aw.gullible, 'time fooled', 'times fooled')}</div>
          ${v.bestLie ? `<div class="kb-card"><div class="who">Lie of the game</div><div class="ans">${esc(v.bestLie.text)}</div><div class="who">by ${v.bestLie.by.map(esc).join(', ')} · ${v.bestLie.likes} ❤️</div></div>` : ''}</div></div>
          ${catsHtml()}${api.settingsHtml()}
          ${lobby.strip()}
          <div class="kb-row kb-foot" style="justify-content:center">${api.isHost ? '<button class="kb-btn red" data-act="start">Play again (new questions)</button>' : `<p class="kb-sub">Waiting for ${esc(api.hostName)} to start another game…</p>`}</div>`;
        break;
      }
      default:
        h = '';
    }
    lobby.mark(box, false); delete box.dataset.h;
    shownReveal = revealKey;
    box.innerHTML = h;
    lobby.fit(box, `${v.phase}${v.n}${revealKey}`);
    const inp = box.querySelector('#kbLie');
    if (inp) {
      inp.addEventListener('input', () => { draft = inp.value; });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendLie(); });
      if (!v.myLie && !isTV()) setTimeout(() => { try { inp.focus({ preventScroll: true }); } catch {} }, 50);
    }
  }

  function sendLie() {
    const inp = box.querySelector('#kbLie');
    const text = (inp ? inp.value : draft).trim();
    if (!text) { api.toast('Type a lie first'); return; }
    api.send({ a: 'lie', text });
    api.sound('tap');
    draft = '';
    if (inp) inp.blur();
  }

  box.addEventListener('click', (e) => {
    if (catClick(e)) return;
    const like = e.target.closest('[data-like]');
    if (like) { e.stopPropagation(); api.send({ a: 'like', opt: Number(like.dataset.like) }); api.sound('tap'); return; }
    const b = e.target.closest('[data-act],[data-opt],[data-sug]');
    if (!b) return;
    if (b.dataset.sug) { api.send({ a: 'lie', text: b.dataset.sug }); api.sound('tap'); return; }
    if (b.dataset.opt !== undefined) { if (!b.disabled) { api.send({ a: 'pick', opt: Number(b.dataset.opt) }); api.sound('tap'); } return; }
    const act = b.dataset.act;
    if (act === 'lie') sendLie();
    else if (act === 'lieforme') api.send({ a: 'lieforme' });
    else if (act === 'skip') api.send({ a: 'skip' });
    else if (act === 'start') api.send({ a: 'start' });
    else lobby.click(act);
  });

  // test hook (read-only)
  root.__kb = () => v;

  return {
    update(nv, prev) {
      v = nv;
      if (kept) { if (v.phase === 'lie' && v.n === kept.n) draft = kept.draft; kept = null; }
      if (prev && prev.phase !== v.phase) {
        if (v.phase === 'intro') api.sound('go');
        if (v.phase === 'pick') { api.sound('go'); api.vibrate(30); }
        if (v.phase === 'over') api.sound(v.ranking && v.ranking[0] && v.ranking[0].id === api.me ? 'win' : 'score');
        if (v.phase === 'lie' && prev.phase !== 'intro') draft = '';
      }
      if (v.phase === 'reveal' && v.reveal && v.reveal.length - 1 !== lastStep) {
        lastStep = v.reveal.length - 1;
        const s = v.reveal[lastStep];
        setTimeout(() => {
          if (s.kind === 'truth') { api.sound('score'); if (s.pickerIds.includes(api.me)) api.vibrate([40, 40, 80]); }
          else if (s.kind === 'house') api.sound('wall');
          else { api.sound(s.authorIds.includes(api.me) ? 'perfect' : 'bad'); if (s.pickerIds.includes(api.me)) api.vibrate(150); }
        }, 900);
      }
      if (v.phase !== 'reveal') lastStep = -1;
      render(prev && prev.phase !== v.phase);
    },
    room() { const a = document.activeElement; render(!(a && a.id === 'kbLie')); }, // never pull the text box from under someone's thumbs
    keep: () => (v && v.phase === 'lie' && draft ? { n: v.n, draft } : null), // a half-written lie survives a reconnect
    // the big screen draws its own lobby instead of the shared waiting panel
    ownLobby: () => isScreen() && v && v.phase === 'lobby',
    // phones: category chips under the player list in the shared lobby panel
    panelExtra: () => (v && v.phase === 'lobby' ? catsHtml() : ''),
    panelClick: (e) => catClick(e),
    destroy() { lobby.destroy(); },
  };
});
