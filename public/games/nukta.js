'use strict';
// Nukta (نكتة): Quiplash-style head-to-head jokes. Phone UI plus a big-screen (TV) layout.
GN.register('nukta', (root, api, kept) => {
  const AV = ['#ce1126', '#2f80ed', '#16a085', '#f39c12', '#8e44ad', '#d35400', '#2c3e50', '#c0392b'];
  root.innerHTML = `
    <style>
      .nk { position:absolute; inset:0; overflow-y:auto; overflow-x:hidden; color:#fff;
        background: radial-gradient(circle at 80% -10%, rgba(255,210,63,.28), transparent 50%), radial-gradient(circle at 0% 100%, rgba(0,200,180,.18), transparent 50%), #1d0b33; }
      .nk-in { max-width:640px; margin:0 auto; padding:12px 14px 28px; }
      /* (the shared screen: sizes for a width of 1100, which lobby.fit then makes bigger or smaller) */
      body.tv .nk-in { max-width:1164px; padding:20px 32px 24px; } body.tv .nk.tall .nk-in { max-width:700px; padding:16px 24px 20px; }
      .nk-top { display:flex; align-items:center; gap:10px; font-size:13px; color:#d9c8f5; }
      .nk-top b { color:#fff; }
      .nk-mult { background:#ffd23f; color:#2b1500; border-radius:999px; padding:3px 10px; font-weight:900; }
      .nk-time { margin-left:auto; font-variant-numeric:tabular-nums; font-weight:900; font-size:18px; min-width:2.2em; text-align:right; }
      body.tv .nk-time { font-size:28px; }
      .nk-bar { height:5px; background:rgba(255,255,255,.15); border-radius:3px; overflow:hidden; margin-top:6px; }
      .nk-bar i { display:block; height:100%; background:#ffd23f; transition: width 1s linear; }
      .nk-q { background:#ffd23f; color:#2b1500; border-radius:20px; padding:18px; font-size:21px; line-height:1.3; font-weight:800; margin-top:12px; box-shadow: 0 7px 0 #b88a00; }
      body.tv .nk-q { font-size:40px; padding:28px 34px; text-align:center; }
      .nk-q small { display:block; margin-top:8px; font-size:12px; font-weight:700; color:#7a5a00; letter-spacing:.06em; text-transform:uppercase; }
      .nk-h { font-size:22px; font-weight:900; margin:18px 0 6px; overflow-wrap:anywhere; }
      body.tv .nk-h { font-size:44px; }
      body.tv .nk-sub { font-size:22px; }
      body.tv .nk-top { font-size:20px; }
      body.tv .nk-players { justify-content:center; margin-top:24px; }
      .nk-sub { color:#d9c8f5; font-size:14px; margin:0 0 12px; }
      .nk-input { display:flex; gap:8px; margin-top:14px; }
      .nk-input input { flex:1; min-width:0; padding:14px; border-radius:14px; border:2px solid rgba(255,255,255,.25); background:rgba(0,0,0,.25); color:#fff; font-size:18px; outline:none; -webkit-user-select:text; user-select:text; }
      .nk-input input:focus { border-color:#ffd23f; }
      .nk-btn { flex:none; border:0; border-radius:14px; padding:14px 16px; font-weight:900; font-size:16px; background:#ffd23f; color:#2b1500; cursor:pointer; }
      .nk-btn.ghost { background:transparent; color:#fff; border:2px solid rgba(255,255,255,.3); }
      .nk-btn:disabled { opacity:.4; }
      .nk-row { display:flex; gap:8px; flex-wrap:wrap; margin-top:10px; }
      .nk-players { display:flex; gap:6px; flex-wrap:wrap; margin-top:14px; }
      .nk-pl { display:flex; align-items:center; gap:6px; border-radius:999px; padding:5px 10px 5px 5px; background:rgba(255,255,255,.08); font-size:13px; }
      body.tv .nk-pl { font-size:18px; padding:6px 14px 6px 6px; }
      .nk-pl i { width:22px; height:22px; border-radius:50%; display:grid; place-items:center; font-style:normal; font-weight:900; font-size:12px; }
      .nk-pl.done { background:#ffd23f; color:#2b1500; }
      .nk-step { font-size:13px; color:#d9c8f5; margin-top:12px; }
      .nk-vs { display:grid; grid-template-columns: 1fr; gap:12px; margin-top:14px; position:relative; }
      body.tv .nk-vs { grid-template-columns: 1fr 1fr; gap:48px; margin-top:28px; }
      .nk-vs .vs { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%) rotate(-8deg); background:#ff4f9a; color:#fff; font-weight:950; border-radius:12px; padding:6px 12px; font-size:18px; z-index:2; display:none; }
      body.tv .nk-vs .vs { display:block; font-size:30px; }
      .nk-ans { position:relative; width:100%; text-align:center; border:3px solid transparent; background:#fff; color:#1d0b33; border-radius:20px; padding:22px 16px; font-size:22px; font-weight:900;
        cursor:pointer; box-shadow:0 7px 0 #8d76c4; overflow-wrap:anywhere; min-height:96px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; }
      body.tv .nk-ans { font-size:38px; padding:36px 24px; min-height:200px; }
      .nk-ans.sel { border-color:#ffd23f; background:#fff6cc; }
      .nk-ans:disabled { cursor:default; }
      .nk-ans.mine { opacity:.65; }
      .nk-ans .by { font-size:14px; font-weight:800; color:#6c4fb0; }
      body.tv .nk-ans .by { font-size:22px; }
      .nk-ans .pct { font-size:30px; font-weight:950; color:#1d0b33; }
      body.tv .nk-ans .pct { font-size:54px; }
      .nk-ans .vtr { font-size:12px; color:#6c4fb0; font-weight:700; }
      body.tv .nk-ans .vtr { font-size:18px; }
      .nk-ans .pts { position:absolute; top:-12px; right:12px; background:#16a085; color:#fff; font-size:14px; border-radius:999px; padding:3px 10px; }
      body.tv .nk-ans .pts { font-size:22px; top:-18px; }
      .nk-ans.lose { opacity:.7; }
      .nk-stamp { display:inline-block; margin-top:6px; padding:6px 14px; border:4px solid; border-radius:10px; font-weight:950; font-size:22px; letter-spacing:.06em;
        transform: rotate(-5deg); animation: nkstamp .45s ease-out .5s both; }
      body.tv .nk-stamp { font-size:34px; }
      .nk-stamp.nukta { color:#ff4f9a; border-color:#ff4f9a; }
      .nk-stamp.win { color:#16a085; border-color:#16a085; }
      .nk-stamp.jinx { color:#8e44ad; border-color:#8e44ad; }
      @keyframes nkstamp { from { transform: scale(2.4) rotate(-5deg); opacity:0; } to { transform: scale(1) rotate(-5deg); opacity:1; } }
      .nk-board { margin-top:14px; display:grid; gap:6px; }
      .nk-brow { display:flex; align-items:center; gap:10px; background:rgba(255,255,255,.08); border-radius:12px; padding:10px 12px; font-size:16px; }
      body.tv .nk-brow { font-size:26px; padding:14px 18px; }
      .nk-brow b { margin-left:auto; font-variant-numeric:tabular-nums; }
      .nk-brow.me { outline:2px solid #ffd23f; }
      .nk-list { display:grid; gap:8px; margin-top:14px; }
      body.tv .nk-list { grid-template-columns: 1fr 1fr; gap:14px; }
      .nk-fopt { display:flex; align-items:center; gap:10px; width:100%; text-align:left; border:2px solid rgba(255,255,255,.2); background:rgba(255,255,255,.08); color:#fff;
        border-radius:14px; padding:14px; font-size:18px; font-weight:800; cursor:pointer; overflow-wrap:anywhere; }
      body.tv .nk-fopt { font-size:26px; padding:18px 22px; }
      .nk-fopt span { flex:1; }
      .nk-fopt.sel { background:#ffd23f; color:#2b1500; border-color:#ffd23f; }
      .nk-fopt.mine, .nk-fopt.jx { opacity:.5; border-style:dashed; }
      .nk-fopt small { font-size:12px; font-weight:700; opacity:.8; }
      .nk-fopt .cnt { font-weight:950; font-size:20px; }
      .nk-aw { display:grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap:8px; margin-top:12px; }
      .nk-aw div { background:rgba(255,255,255,.08); border-radius:14px; padding:12px; font-size:13px; color:#d9c8f5; }
      .nk-aw b { display:block; color:#fff; font-size:16px; margin-top:2px; }
      .nk-big { font-size:42px; font-weight:950; text-align:center; margin-top:40px; line-height:1.1; }
      body.tv .nk-big { font-size:84px; }
      .nk-big small { display:block; font-size:16px; color:#d9c8f5; font-weight:600; margin-top:10px; }
      body.tv .nk-big small { font-size:26px; }
      body.tv .nk-row { justify-content:center; } body.tv .nk-btn { font-size:19px; } body.tv .nk-bar { height:7px; } body.tv .nk-q small { font-size:16px; } body.tv .nk-fopt small { font-size:17px; } body.tv .nk-fopt .cnt { font-size:26px; } body.tv .nk-pl i { width:30px; height:30px; font-size:16px; }
      body.tv .nk.tall .nk-vs { grid-template-columns:minmax(0, 1fr); gap:46px; } body.tv .nk.tall .nk-ans { min-height:130px; padding:24px; }
      body.tv .nk-board.many { grid-auto-flow:column; grid-auto-columns:minmax(0, 1fr); grid-template-rows:repeat(var(--rows), auto); }
      body.tv .nk-end { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1fr); gap:0 22px; align-items:start; } body.tv .nk-end.many, body.tv .nk-end.solo, body.tv .nk.tall .nk-end { grid-template-columns:minmax(0, 1fr); } body.tv .nk-end.solo { max-width:760px; margin:0 auto; } body.tv .nk-end .nk-aw { margin-top:14px; } body.tv .nk-aw div { font-size:17px; } body.tv .nk-aw b { font-size:22px; } body.tv .nk-champ { font-size:52px; margin-top:0; } body.tv .nk-champ small { font-size:22px; margin-top:2px; }
      .nk-best { margin-top:16px; background:#fff; color:#1d0b33; border-radius:20px; padding:18px; text-align:center; }
      .nk-best .q { font-size:13px; color:#6c4fb0; font-weight:700; }
      .nk-best .a { font-size:24px; font-weight:950; margin:6px 0; }
      body.tv .nk-end .nk-best { margin-top:10px; padding:14px 18px; } body.tv .nk-best .q { font-size:17px; } body.tv .nk-best .a { font-size:28px; }
      body.tv .nk-in .nk-cats, body.tv .nk-in .nk-cats h4, body.tv .nk-in .gset, body.tv .nk-in .gset h4 { text-align:center; } body.tv .nk-in .nk-chips, body.tv .nk-in .gset .opts { justify-content:center; } body.tv .nk-in .nk-cats h4, body.tv .nk-in .gset h4, body.tv .nk-in .gset button { font-size:16px; } body.tv .nk-foot { position:sticky; bottom:0; margin-top:12px; } body.tv .nk-foot .nk-btn { font-size:24px; padding:13px 34px; }
      .nk-cats { margin:14px 0 4px; text-align:left; }
      .nk-cats h4 { margin:0 0 6px; font-size:13px; color:#d9c8f5; font-weight:700; }
      .nk-chips { display:flex; gap:6px; flex-wrap:wrap; }
      .nk-cat { border:1px solid rgba(255,255,255,.25); background:rgba(255,255,255,.05); color:#fff; border-radius:999px; padding:7px 11px; font-size:13.5px; font-weight:700; cursor:pointer; }
      .nk-cat small { opacity:.65; font-weight:600; margin-left:3px; }
      .nk-cat.on { background:#7b2ff7; border-color:#7b2ff7; }
      .nk-cat.adult.on { background:#e8432e; border-color:#e8432e; }
      .nk-cat.ro { cursor:default; }
      .nk-catwarn { font-size:12.5px; color:#ffcf6b; margin-top:6px; }
      .tvl .nk-cats { margin-top:4px; display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
      .tvl .nk-cats h4 { margin:0; font-size:15px; color:#d9c8f5; }
      .tvl .nk-cat { font-size:clamp(13px, 2vh, 20px); padding:4px 10px; } .tvl .nk-cat small { display:none; } .tvl button.nk-cat { padding:6px 12px; } .tvl .tvl-slot { min-height:clamp(46px, 7.8vh, 74px); }
      .nk-wave { height:14px; margin:10px 0; background: radial-gradient(circle at 10px -4px, transparent 12px, #ffd23f 13px) 0 0 / 20px 14px repeat-x; opacity:.9; }
    </style>
    <div class="nk"><div class="nk-in" id="nkIn"></div></div>`;
  const box = root.querySelector('#nkIn');
  let v = null, lastKey = '', draft = '', draftFor = -1;
  const esc = api.esc;
  const colorOf = (id) => AV[Math.abs(Number(id) || 0) % AV.length];
  const avatar = (id, name) => `<i style="background:${colorOf(id)}">${esc((name || '?').replace(/^\W+/, '').slice(0, 1).toUpperCase() || '?')}</i>`;
  const isScreen = () => document.body.classList.contains('tv');
  const lobby = GN.screenLobby(api, {
    logo: 'NUKTA', arabic: 'نكتة', tagline: 'Write the funniest answer. Win the vote. Get the laughs.',
    divider: '<div class="nk-wave" style="margin:0"></div>', rerender: () => render(true), extra: () => catsHtml(), extraLeft: true, votes: true,
    theme: { ink: '#1d0b33', shadow: '#b88a00', accent: '#7b2ff7', soft: '#d9c8f5', mute: '#5b4a7a', logo2: '#ffd23f', faint: '#8b7aa8' },
  });

  // ---------- categories (the host picks them in the lobby or on the end screen) ----------
  function catsHtml() {
    const c = v && v.cats;
    if (!c || !c.list.length) return '';
    const host = api.isHost;
    const chips = c.list.map((x) => (host
      ? `<button class="nk-cat ${x.on ? 'on' : ''} ${x.adult ? 'adult' : ''}" data-cat="${esc(x.id)}" aria-pressed="${x.on}">${esc(x.icon)} ${esc(x.name)}<small>${x.n}</small></button>`
      : x.on ? `<span class="nk-cat ro on ${x.adult ? 'adult' : ''}">${esc(x.icon)} ${esc(x.name)}</span>` : '')).join('');
    const notes = [];
    if (c.spicy) notes.push('🌶️ Spicy is on: ruder, darker prompts for adults.');
    else if (host && c.list.some((x) => x.adult)) notes.push('🌶️ Spicy is off: switch it on for ruder prompts (adults only).');
    if (c.short) notes.push('Not many prompts in these categories, so a few from the others will be mixed in.');
    return `<div class="nk-cats"><h4>${host ? 'Prompt categories' : 'Categories'}</h4><div class="nk-chips">${chips}</div>
      ${notes.map((n) => `<div class="nk-catwarn">${esc(n)}</div>`).join('')}</div>`;
  }
  function catClick(e) {
    const b = e.target.closest('[data-cat]');
    if (!b || !api.isHost || !v || !v.cats) return false;
    const id = b.dataset.cat;
    const on = new Set(v.cats.list.filter((x) => x.on).map((x) => x.id));
    if (on.has(id)) { if (on.size === 1) { api.toast('Keep at least one category'); return true; } on.delete(id); } else on.add(id);
    api.send({ a: 'cats', cats: [...on] }); api.sound('tap');
    return true;
  }

  function top() {
    const r = v.round;
    const pct = v.total ? Math.max(0, Math.min(100, (v.left / v.total) * 100)) : 0;
    const timed = ['write', 'vote', 'fwrite', 'fvote'].includes(v.phase);
    return `<div class="nk-top"><span><b>${esc(r.name)}</b>${v.match ? ` · matchup ${v.match.no}/${v.match.of}` : ''}</span>
      ${r.mult > 1 ? `<span class="nk-mult">×${r.mult} points</span>` : ''}${timed ? `<span class="nk-time">${v.left}</span>` : ''}</div>
      ${timed ? `<div class="nk-bar"><i style="width:${pct}%"></i></div>` : ''}`;
  }
  const chips = () => (v.players ? `<div class="nk-players">${v.players.map((p) => `<span class="nk-pl ${p.done ? 'done' : ''}" ${api.nap(p.id)}>${avatar(p.id, p.name)}${esc(p.name)}${p.id === api.me ? ' (you)' : ''}${p.done ? ' ✓' : ''}</span>`).join('')}</div>` : '');
  const boardDiv = (n) => `<div class="nk-board ${n > 6 ? 'many' : ''}" style="--rows:${Math.ceil(n / 2)}">`;
  const hostSkip = () => (api.isHost && ['write', 'vote', 'fwrite', 'fvote'].includes(v.phase) ? '<div class="nk-row"><button class="nk-btn ghost" data-act="skip">⏭ Skip the wait</button></div>' : '');
  const pending = () => (v.tasks || []).find((t) => !t.answer);

  function writeScreen() {
    let h = top();
    if (isScreen() || !v.playing) {
      h += v.round.final ? `<div class="nk-q">${esc(v.q)}<small>Everyone is answering this one</small></div>` : '';
      h += `<div class="nk-big" style="font-size:${isScreen() ? 56 : 28}px;margin-top:${v.round.final ? 24 : 40}px">✍️ Answer the prompt${v.round.final ? '' : 's'} on your phones<small>${isScreen() ? (v.round.final ? 'Everyone gets the same one. Make it count: triple points!' : 'Two of you get each prompt. Your answers go head to head.') : 'You\'re watching. You can vote on everyone\'s answers next.'}</small></div>`;
      return h + chips() + hostSkip();
    }
    const t = pending();
    const all = v.tasks || [];
    if (t) {
      const idx = all.indexOf(t);
      h += `<div class="nk-q">${esc(t.q)}<small>${all.length > 1 ? `Prompt ${idx + 1} of ${all.length} · ` : ''}Be funny. Someone else got this one too.</small></div>
        <div class="nk-input"><input id="nkAns" maxlength="45" autocomplete="off" placeholder="Your answer…" value="${draftFor === t.mi ? esc(draft) : ''}" data-mi="${t.mi}"><button class="nk-btn" data-act="send" data-mi="${t.mi}">Send</button></div>
        <div class="nk-row"><button class="nk-btn ghost" data-act="safety" data-mi="${t.mi}">🛟 Safety quip</button></div>`;
    } else {
      h += `<div class="nk-h">Done! 🎉</div><p class="nk-sub">Waiting for the others…</p>
        ${all.map((x) => `<div class="nk-brow" style="display:block"><small style="color:#d9c8f5">${esc(x.q)}</small><div style="font-weight:900;margin-top:4px">“${esc(x.answer)}”</div></div>`).join('')}`;
    }
    return h + chips() + hostSkip();
  }

  function matchScreen() {
    const m = v.match;
    const res = m.res;
    const shown = (side) => {
      const text = m[side];
      const won = res && res.winner === side;
      const total = res ? res.va + res.vb : 0;
      const votes = res ? (side === 'a' ? res.va : res.vb) : 0;
      const pts = res ? (side === 'a' ? res.pa : res.pb) : 0;
      const sel = m.myVote === side;
      const dis = !m.canVote || !!m.mine || !text;
      let inner = `<span dir="auto">${text ? esc(text) : '<i style="opacity:.6">(no answer)</i>'}</span>`;
      if (res) {
        const by = side === 'a' ? m.authorA : m.authorB;
        const voters = side === 'a' ? res.votersA : res.votersB;
        inner += `<span class="by">${esc(by)}${(side === 'a' ? m.idA : m.idB) === api.me ? ' (you)' : ''}</span>`;
        if (res.kind === 'vote') inner += `<span class="pct">${total ? Math.round((votes / total) * 100) : 0}%</span><span class="vtr">${voters.length ? voters.map(esc).join(', ') : 'no votes'}</span>`;
        if (pts) inner += `<span class="pts">+${pts}</span>`;
        if (res.nukta === side) inner += '<span class="nk-stamp nukta">NUKTA! 😂</span>';
        else if (won && res.kind === 'forfeit') inner += '<span class="nk-stamp win">WINS BY DEFAULT</span>';
        else if (won) inner += '<span class="nk-stamp win">WINNER</span>';
      } else if (m.mine === side) inner += '<span class="by">your answer</span>';
      return `<button class="nk-ans ${sel ? 'sel' : ''} ${m.mine === side ? 'mine' : ''} ${res && res.winner && !won ? 'lose' : ''}" data-vote="${side}" ${dis || res ? 'disabled' : ''}>${inner}</button>`;
    };
    let h = top() + `<div class="nk-q">${esc(m.q)}</div><div class="nk-vs">${shown('a')}<span class="vs">VS</span>${shown('b')}</div>`;
    if (res && res.kind === 'jinx') h += '<div style="text-align:center;margin-top:14px"><span class="nk-stamp jinx">JINX! Same answer, no points</span></div>';
    if (v.phase === 'vote') {
      if (m.mine) h += '<p class="nk-sub" style="margin-top:14px;text-align:center">That\'s your answer up there 😬 Everyone else is voting.</p>';
      else if (m.canVote) h += `<p class="nk-sub" style="margin-top:14px;text-align:center">${m.myVote ? 'Vote in! Tap the other one to change it.' : 'Tap the funnier answer.'}</p>`;
      else h += `<p class="nk-sub" style="margin-top:14px;text-align:center" data-live="count">${liveCount()}</p>`;
    }
    return h + hostSkip();
  }

  function liveCount() {
    if (v.match && v.phase === 'vote') return `${v.match.voted} of ${v.match.voters} votes in…`;
    if (v.final && v.phase === 'fvote') return `${v.final.votedCount} of ${v.final.voters} people have voted.`;
    return '';
  }

  function finalScreen() {
    const f = v.final;
    const res = v.phase === 'fresult';
    let h = top() + `<div class="nk-q">${esc(v.q)}${res ? '' : `<small>${f.canVote && f.quota ? `Pick your ${f.quota} favourite${f.quota > 1 ? 's' : ''} · ${f.myVotes.length}/${f.quota} used` : 'Everyone is voting…'}</small>`}</div><div class="nk-list">`;
    for (const e of f.entries) {
      const sel = f.myVotes.includes(e.id);
      const dis = res || !f.canVote || e.mine || e.jinx;
      h += `<button class="nk-fopt ${sel && !res ? 'sel' : ''} ${e.mine ? 'mine' : ''} ${e.jinx ? 'jx' : ''}" data-fv="${e.id}" ${dis ? 'disabled' : ''}>
        <span dir="auto">${esc(e.text)}${res ? `<br><small>${e.authors.map(esc).join(' & ')}${e.jinx ? ' · JINX' : ''}${e.pts ? ` · +${e.pts}` : ''}</small>` : e.mine ? '<br><small>your answer</small>' : e.jinx ? '<br><small>jinx: written twice</small>' : ''}</span>
        ${res ? `<span class="cnt">${e.votes} 🗳️</span>` : sel ? '<span class="cnt">✓</span>' : ''}</button>`;
    }
    h += '</div>';
    if (!res) h += `<p class="nk-sub" style="margin-top:12px" data-live="count">${liveCount()}</p>`;
    return h + hostSkip();
  }

  function render(force) {
    if (!v) return;
    if (isScreen() && v.phase === 'lobby') { lastKey = ''; lobby.draw(box); lobby.fit(box); return; }
    // Only rebuild the screen when its structure changes. The clock, vote counters and "done" chips
    // are patched in place, so a tap that lands mid-update is never lost and the text box keeps focus.
    const k = JSON.stringify([v.phase, v.n, v.tasks && v.tasks.map((t) => !!t.answer), v.match && v.match.myVote, v.final && v.final.myVotes, api.isHost, v.phase === 'scores' || v.phase === 'over' ? v.left : 0, v.cats && v.cats.list.map((x) => x.on).join()]);
    if (k === lastKey && !force) {
      const tm = box.querySelector('.nk-time'); if (tm) tm.textContent = v.left;
      const bar = box.querySelector('.nk-bar i'); if (bar && v.total) bar.style.width = Math.max(0, Math.min(100, (v.left / v.total) * 100)) + '%';
      const pl = box.querySelector('.nk-players'); if (pl) pl.outerHTML = chips();
      const cnt = box.querySelector('[data-live="count"]'); if (cnt) cnt.textContent = liveCount();
      return;
    }
    lastKey = k;
    let h = '';
    switch (v.phase) {
      case 'intro': {
        const r = v.round;
        h = `<div class="nk-big">${esc(r.name)}<small>${r.final ? `Everyone answers the same prompt. You get 3 votes to share out. Every vote is worth ${v.points.vote}.`
          : `Two players get each prompt. Everyone else votes for the funnier answer. ${v.points.match.toLocaleString()} points up for grabs each time${r.mult > 1 ? ', doubled!' : '.'}`}</small></div><div class="nk-wave"></div>`;
        break;
      }
      case 'write': case 'fwrite': h = writeScreen(); break;
      case 'vote': case 'result': h = matchScreen(); break;
      case 'fvote': case 'fresult': h = finalScreen(); break;
      case 'scores':
        h = `<div class="nk-h" style="text-align:center">${esc(v.round.name)} scores</div>
          ${boardDiv(v.board.length)}${v.board.map((p, i) => `<div class="nk-brow ${p.id === api.me ? 'me' : ''}">${i + 1}. ${esc(p.name)}<b>${p.score.toLocaleString()}</b></div>`).join('')}</div>`;
        break;
      case 'over': {
        const w = v.ranking[0], aw = v.awards || {};
        const card = (icon, title, a, one, many) => (a ? `<div>${icon} ${title}<b>${esc(a.name)}</b>${a.n} ${a.n === 1 ? one : many}</div>` : '');
        const tied = v.ranking.filter((p) => p.score === w.score);
        h = `<div class="nk-big nk-champ">🏆 ${tied.length > 1 ? `${tied.map((p) => esc(p.name)).join(' & ')} tie!` : `${esc(w.name)} wins!`}<small>${w.score.toLocaleString()} points${tied.some((p) => p.id === api.me) ? ' — mabrook!' : ''}</small></div><div class="nk-wave"></div>
          <div class="nk-end ${v.ranking.length > 6 ? 'many' : Object.values(aw).some(Boolean) || v.best ? '' : 'solo'}">${boardDiv(v.ranking.length)}${v.ranking.map((p, i) => `<div class="nk-brow ${p.id === api.me ? 'me' : ''}">${['🥇', '🥈', '🥉'][i] || (i + 1) + '.'} ${esc(p.name)}<b>${p.score.toLocaleString()}</b></div>`).join('')}</div>
          <div><div class="nk-aw">${card('😂', 'Most NUKTAs', aw.nukta, 'clean sweep', 'clean sweeps')}${card('🗳️', 'Crowd favourite', aw.crowd, 'vote', 'votes')}${card('🥊', 'Most wins', aw.wins, 'matchup won', 'matchups won')}${card('🛟', 'Played it safe', aw.safe, 'safety quip', 'safety quips')}</div>
          ${v.best ? `<div class="nk-best"><div class="q">${esc(v.best.q)}</div><div class="a" dir="auto">“${esc(v.best.text)}”</div><div class="q">Answer of the game · ${esc(v.best.by)} · ${v.best.votes} vote${v.best.votes === 1 ? '' : 's'}</div></div>` : ''}</div></div>
          ${catsHtml()}${api.settingsHtml()}
          ${lobby.strip()}
          <div class="nk-row nk-foot" style="justify-content:center">${api.isHost ? '<button class="nk-btn" data-act="start">Play again (new prompts)</button>' : `<p class="nk-sub">Waiting for ${esc(api.hostName)} to start another game…</p>`}</div>`;
        break;
      }
    }
    box.innerHTML = h;
    lobby.mark(box, false); delete box.dataset.h;
    lobby.fit(box, `${v.phase}${v.n}${v.match ? v.match.no : ''}`);
    const inp = box.querySelector('#nkAns');
    if (inp) {
      inp.addEventListener('input', () => { draft = inp.value; draftFor = Number(inp.dataset.mi); });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(Number(inp.dataset.mi)); });
      setTimeout(() => { try { inp.focus({ preventScroll: true }); } catch {} }, 50);
    }
  }

  function send(mi) {
    const inp = box.querySelector('#nkAns');
    const text = (inp ? inp.value : '').trim();
    if (!text) { api.toast('Write something first'); return; }
    api.send({ a: 'answer', mi, text });
    api.sound('tap');
    draft = ''; draftFor = -1;
  }

  box.addEventListener('click', (e) => {
    if (catClick(e)) return;
    const b = e.target.closest('[data-act],[data-vote],[data-fv]');
    if (!b || b.disabled) return;
    if (b.dataset.vote) { api.send({ a: 'vote', side: b.dataset.vote }); api.sound('tap'); api.vibrate(20); return; }
    if (b.dataset.fv !== undefined) { api.send({ a: 'fvote', id: Number(b.dataset.fv) }); api.sound('tap'); return; }
    const act = b.dataset.act;
    if (act === 'send') send(Number(b.dataset.mi));
    else if (act === 'safety') { api.send({ a: 'safety', mi: Number(b.dataset.mi) }); api.sound('tap'); draft = ''; draftFor = -1; }
    else if (act === 'skip') api.send({ a: 'skip' });
    else if (act === 'start') api.send({ a: 'start' });
    else lobby.click(act);
  });

  root.__nk = () => v; // test hook (read-only)

  return {
    update(nv, prev) {
      v = nv;
      if (kept) { if (v.n === kept.n) ({ draft, draftFor } = kept); kept = null; }
      if (prev && prev.phase !== v.phase) {
        if (v.phase === 'intro' || v.phase === 'vote' || v.phase === 'fvote') { api.sound('go'); api.vibrate(30); }
        if (v.phase === 'result' && v.match && v.match.res) {
          const r = v.match.res;
          setTimeout(() => {
            if (r.nukta) api.sound('perfect'); else if (r.kind === 'jinx') api.sound('bad'); else api.sound('score');
            if (v.match && r.winner && v.match.mine === r.winner) api.vibrate([40, 40, 80]);
          }, 500);
        }
        if (v.phase === 'over') api.sound(v.ranking && v.ranking[0] && v.ranking[0].id === api.me ? 'win' : 'score');
      }
      render(prev && prev.phase !== v.phase);
    },
    room() { const a = document.activeElement; render(!(a && a.id === 'nkAns')); }, // never pull the text box from under someone's thumbs
    keep: () => (v && draft ? { n: v.n, draft, draftFor } : null), // a half-written answer survives a reconnect
    ownLobby: () => isScreen() && v && v.phase === 'lobby',
    panelExtra: () => (v && v.phase === 'lobby' ? catsHtml() : ''),
    panelClick: (e) => catClick(e),
    destroy() { lobby.destroy(); },
  };
});
