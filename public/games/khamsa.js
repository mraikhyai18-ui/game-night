'use strict';
// Khamsa (خمسة): the board, your hand and whose turn it is. The same screen without a hand, made big, is the TV view.
GN.register('khamsa', (root, api) => {
  const WILD = 48, THIEF = 49, RANKS = 12;
  const SUITS = [['pearl', 'Pearl'], ['dhow', 'Dhow'], ['palm', 'Palm'], ['moon', 'Moon']];
  const CORNERS = [0, 9, 90, 99];
  root.innerHTML = `
    <style>
      .km { --cw:36px; --ch:36px; position:absolute; inset:0; display:flex; flex-direction:column; overflow:hidden auto; font-family:Fredoka, system-ui, sans-serif; }
      .km-ic { width:1em; height:1em; display:block; fill:currentColor; }
      .s0 { --tile:#cdeafa; --tink:#0f5c86; } .s1 { --tile:#ffdcb3; --tink:#994400; } .s2 { --tile:#cbeec0; --tink:#1c6529; } .s3 { --tile:#e3d6ff; --tink:#5629b0; }
      /* chips: a colour and a shape for each team, so nobody has to rely on colour alone */
      .km-chip { display:block; position:relative; border-radius:50%; background:var(--team); border:2px solid var(--ink); box-shadow:0 2px 0 var(--ink), inset 0 0 0 2px rgba(255,255,255,.4); }
      .km-chip::after { content:''; position:absolute; inset:29%; background:var(--ink); opacity:.72; }
      .km-chip.t0::after { border-radius:50%; } .km-chip.t1::after { transform:rotate(45deg) scale(.92); border-radius:12%; } .km-chip.t2::after { clip-path:polygon(50% 4%, 100% 92%, 0 92%); inset:26%; }
      .km-chip.sm { flex:none; width:20px; height:20px; box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.4); }

      .km-top { flex:none; display:flex; align-items:stretch; gap:6px; padding:7px 8px 5px; }
      .km-team { flex:1; min-width:0; display:flex; align-items:center; gap:7px; padding:5px 9px 5px 6px; border-radius:13px; background:var(--panel); border:2px solid var(--ink); box-shadow:0 3px 0 var(--ink), var(--rim); font-weight:700; font-size:14.5px; }
      .km-team .nm { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .km-team .nm small { color:var(--muted); font-weight:600; font-size:12px; margin-left:3px; }
      .km-team .who { display:none; }
      .km-pips em { display:none; font-style:normal; font-weight:700; font-size:13px; }
      @media (max-width:560px) { .km-top.three .km-pips i, .km-top.three.long small { display:none; } .km-top.three .km-pips em { display:block; } } /* no room for dots beside three names */
      .km-top.three { gap:5px; } .km-top.three .km-team { gap:5px; padding:5px 6px 5px 5px; font-size:14px; }
      .km-pips { margin-left:auto; display:flex; gap:3px; }
      .km-pips i { width:12px; height:12px; border-radius:50%; border:2px solid var(--ink); background:rgba(255,255,255,.13); }
      .km-pips i.on { background:var(--team); box-shadow:0 0 0 1.5px #fff; }
      .km-team.on { background:var(--team); color:var(--dark); } .km-team.on .nm small { color:var(--dark); opacity:.75; }
      .km-team.on .km-pips i { background:rgba(255,255,255,.45); } .km-team.on .km-pips i.on { background:var(--ink); }
      .km-help-b { flex:none; width:38px; border-radius:13px; border:2px solid var(--ink); background:var(--panel-2); color:#fff; font:inherit; font-weight:700; font-size:17px; box-shadow:0 3px 0 var(--ink), var(--rim); cursor:pointer; }

      .km-queue { flex:none; display:flex; align-items:center; gap:5px; min-height:36px; padding:2px 8px 6px; overflow-x:auto; scrollbar-width:none; }
      .km-queue::-webkit-scrollbar { display:none; }
      .km-queue span { flex:none; display:flex; align-items:center; gap:5px; padding:2px 9px 2px 3px; border-radius:999px; border:2px solid transparent; color:var(--muted); font-size:12.5px; font-weight:600; white-space:nowrap; }
      .km-queue span.now { background:#fff; color:var(--dark); border-color:var(--ink); font-weight:700; }
      .km-queue span.me { color:#fff; } .km-queue span.now.me { color:var(--dark); }
      .km-queue em { flex:none; font-style:normal; font-weight:700; font-size:12.5px; background:#ffd23f; color:var(--dark); border:2px solid var(--ink); border-radius:999px; padding:2px 10px; }

      .km-wrap { flex:none; position:relative; align-self:center; padding:4px; border-radius:15px; background:#0e0924; border:2px solid var(--ink); box-shadow:0 4px 0 var(--ink), 0 0 0 1px rgba(255,255,255,.14); }
      .km-board { display:grid; grid-template-columns:repeat(10, var(--cw)); grid-auto-rows:var(--ch); }
      /* the whole cell is the button, so there are no dead gaps between squares for a thumb to land in */
      .km-c { position:relative; padding:0; margin:0; border:0; background:none; color:var(--tink); font:inherit; cursor:pointer; touch-action:manipulation; }
      .km-c * { pointer-events:none; } /* chips and icons move and overlap: only the square itself takes the tap */
      .km-c::before { content:''; position:absolute; inset:1px; border-radius:calc(var(--cw) * .17); background:var(--tile); box-shadow:inset 0 0 0 1px rgba(255,255,255,.5); transition:opacity .15s; }
      .km-c b { position:absolute; left:0; right:0; top:5%; text-align:center; font-weight:700; line-height:1; font-size:calc(var(--ch) * .45); transition:opacity .15s; }
      .km-c .km-ic { position:absolute; left:50%; bottom:9%; transform:translateX(-50%); font-size:calc(var(--ch) * .37); transition:opacity .15s; }
      .km-c.free { --tile:#ffd23f; --tink:var(--dark); } .km-c.free .km-ic { bottom:auto; top:50%; transform:translate(-50%,-50%); font-size:calc(var(--cw) * .66); }
      .km-c .km-chip { position:absolute; left:50%; top:50%; width:calc(min(var(--cw), var(--ch)) * .82); height:calc(min(var(--cw), var(--ch)) * .82); transform:translate(-50%,-52%); }
      .km-c.taken b, .km-c.taken .km-ic { opacity:.28; }
      .km-c .km-chip.pop { animation:kmpop .34s cubic-bezier(.3,1.5,.5,1); }
      @keyframes kmpop { from { transform:translate(-50%,-110%) scale(1.7); opacity:0; } }
      /* squares your cards go on, while nothing is picked; then the picked card's squares */
      .km-c.can::before { box-shadow:inset 0 0 0 2.5px var(--tink); }
      .km-board.picking .km-c:not(.hit)::before, .km-board.picking .km-c:not(.hit):not(.taken) b, .km-board.picking .km-c:not(.hit):not(.taken) .km-ic { opacity:.33; }
      .km-board.picking .km-c:not(.hit) .km-chip { opacity:.62; }
      .km-c.hit { z-index:2; }
      .km-c.hit::before { box-shadow:0 0 0 3px #ffd23f, 0 0 13px 4px rgba(255,210,63,.75); animation:kmglow .7s ease-in-out infinite alternate; }
      .km-board.many .km-c.hit::before { box-shadow:inset 0 0 0 2px #ffd23f; animation:none; }
      .km-c.hit .km-chip { box-shadow:0 0 0 3px #ffd23f, 0 0 12px 3px rgba(255,210,63,.7); }
      @keyframes kmglow { to { box-shadow:0 0 0 4px #fff, 0 0 18px 7px rgba(255,210,63,.95); } }
      .km-c .ghost { opacity:.88; border-style:dashed; border-color:#fff; animation:kmghost .5s ease-in-out infinite alternate; }
      @keyframes kmghost { to { transform:translate(-50%,-58%) scale(1.1); } }
      .km-c.aim { z-index:3; } .km-c.aim .km-steal, .km-c.gone .km-steal { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); font-size:calc(var(--cw) * .86); color:#fff; stroke:var(--ink); stroke-width:1.6; paint-order:stroke; overflow:visible; }
      .km-c.aim .km-chip:not(.ghost) { opacity:.45 !important; }
      .km-c.gone .km-steal { animation:kmgone 1.5s ease-in forwards; }
      @keyframes kmgone { 40% { transform:translate(-50%,-50%) scale(1.15); opacity:1; } to { transform:translate(-50%,-160%) scale(.7); opacity:0; } }
      .km-c.gone::before { outline:2px dashed #fff; outline-offset:-2px; }
      .km-c.news::after { content:''; position:absolute; right:3%; top:3%; width:calc(var(--cw) * .27); height:calc(var(--cw) * .27); border-radius:50%; background:#fff; border:2px solid var(--ink); } /* put down since your last turn */
      .km-c.last { z-index:1; } .km-c.last .km-chip:not(.pop) { animation:kmlast .8s ease-in-out infinite alternate; }
      @keyframes kmlast { from { box-shadow:0 0 0 1.5px #fff, 0 0 0 3px var(--ink); } to { box-shadow:0 0 0 4px #fff, 0 0 0 6.5px var(--ink); } }
      .km-lines { position:absolute; inset:4px; width:calc(100% - 8px); height:calc(100% - 8px); pointer-events:none; z-index:4; overflow:visible; }
      .km-lines line { vector-effect:non-scaling-stroke; stroke-linecap:round; }

      .km-side { flex:none; margin-top:auto; }
      .km-st { display:flex; align-items:center; gap:10px; min-height:52px; padding:7px 10px 0; }
      .km-st .tx { flex:1; min-width:0; }
      .km-st b { display:block; font-size:17px; font-weight:700; line-height:1.2; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .km-st small { display:block; color:var(--muted); font-size:13px; line-height:1.25; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .km-st .btn { flex:none; min-height:42px; padding:7px 15px; font-size:15px; }
      .km-hand { display:flex; justify-content:center; gap:5px; padding:10px 8px max(12px, env(safe-area-inset-bottom)); }
      .km-card { position:relative; flex:1 1 0; min-width:0; max-width:64px; height:72px; padding:0; border-radius:13px; border:2.5px solid var(--ink); background:var(--tile); color:var(--tink); font:inherit; cursor:pointer; touch-action:manipulation;
        box-shadow:0 4px 0 var(--ink), inset 0 0 0 1.5px rgba(255,255,255,.6); display:flex; flex-direction:column; align-items:center; justify-content:center; gap:3px; transition:transform .12s; }
      .km-card b { font-size:25px; font-weight:700; line-height:1; } .km-card .km-ic { font-size:22px; }
      .km-card small { font-size:11.5px; font-weight:700; line-height:1; }
      .km-card.wild { --tile:#ffd23f; --tink:var(--dark); background:linear-gradient(135deg, #ff9ab0, #ffd23f 45%, #8fe0ff); } .km-card.thief { --tile:#453a78; --tink:#fff; }
      .km-card.wild .km-ic, .km-card.thief .km-ic { font-size:29px; }
      .km-card.on { transform:translateY(-9px); box-shadow:0 0 0 3px #ffd23f, 0 13px 0 -3px var(--ink); }
      .km-card.dead { --tile:#8f8ba6; --tink:#454059; background:var(--tile); }
      .km-card.dead::after { content:''; position:absolute; left:10%; right:10%; top:50%; height:4px; border-radius:2px; background:#ff5d73; transform:rotate(-28deg); }
      .km-card.fresh { animation:kmdeal .4s cubic-bezier(.3,1.4,.5,1); }
      @keyframes kmdeal { from { transform:translateY(-18px) rotate(-7deg) scale(.75); opacity:0; } }
      .km-hand.wait .km-card:not(.on) { opacity:.86; }

      .km-end { padding:10px 12px max(14px, env(safe-area-inset-bottom)); text-align:center; }
      .km-end h3 { margin:0; font-size:25px; font-weight:700; line-height:1.15; } .km-end p { margin:3px 0 11px; color:var(--muted); font-size:14px; line-height:1.3; }
      .km-end .go { display:flex; gap:9px; } .km-end .go .btn { flex:1; }
      .km-popup { position:absolute; left:50%; top:42%; z-index:9; pointer-events:none; text-align:center; transform:translate(-50%,-50%) rotate(-5deg); background:var(--team); color:var(--dark); border:3px solid var(--ink); border-radius:22px; padding:12px 26px 14px; box-shadow:0 7px 0 var(--ink), inset 0 0 0 2px rgba(255,255,255,.4); animation:kmbang 1.9s ease-out forwards; white-space:nowrap; }
      .km-popup b { display:block; font-size:42px; font-weight:700; line-height:1; } .km-popup span { font-size:15px; font-weight:700; }
      @keyframes kmbang { 0% { transform:translate(-50%,-50%) rotate(-14deg) scale(.3); opacity:0; } 14% { transform:translate(-50%,-50%) rotate(-5deg) scale(1.14); opacity:1; } 24%, 80% { transform:translate(-50%,-50%) rotate(-5deg) scale(1); opacity:1; } 100% { transform:translate(-50%,-85%) rotate(-5deg) scale(.95); opacity:0; } }

      .km-help { position:fixed; inset:0; z-index:30; background:rgba(5,3,15,.72); display:grid; place-items:center; padding:14px; overflow:auto; }
      .km-help .in { width:100%; max-width:430px; background:var(--panel); border:2.5px solid var(--ink); border-radius:24px; box-shadow:0 6px 0 var(--ink), var(--rim); padding:18px; text-align:left; color:#fff; }
      .km-help h3 { margin:0 0 10px; font-size:23px; } .km-help ul { list-style:none; margin:0 0 14px; padding:0; display:grid; gap:11px; }
      .km-help li { display:flex; gap:11px; align-items:center; font-size:14.5px; line-height:1.32; } .km-help li > i { flex:none; width:38px; height:38px; display:grid; place-items:center; border-radius:11px; border:2px solid var(--ink); background:var(--tile, #ffd23f); color:var(--tink, var(--dark)); font-size:22px; }

      @media (max-width:350px) { .km-top.three .km-chip { display:none; } }
      /* very short phones: everything around the board gets tighter so the hand stays on screen */
      @media (orientation:portrait) and (max-height:520px) {
        .km-top { padding:5px 6px 3px; } .km-team, .km-top.three .km-team { padding:3px 7px 3px 5px; } .km-queue { min-height:28px; padding:0 6px 3px; } .km-queue span, .km-queue em { padding-top:0; padding-bottom:0; } .km-st { min-height:44px; padding-top:4px; } .km-st b { font-size:16px; } .km-st .btn { min-height:38px; padding:5px 13px; }
        .km-hand { padding:8px 6px 7px; gap:4px; } .km-card { height:54px; gap:1px; } .km-card b { font-size:21px; } .km-card .km-ic { font-size:17px; } .km-card.wild .km-ic, .km-card.thief .km-ic { font-size:22px; } .km-card small { font-size:10px; }
        .km-end { padding:6px 10px 8px; } .km-end h3 { font-size:21px; } .km-end p { margin:1px 0 6px; font-size:13px; } .km-end .btn { min-height:40px; padding:6px 10px; }
      }

      /* landscape phones, laptops and TVs: the board on the left, everything else beside it */
      .km.wide { display:grid; grid-template-columns:auto minmax(0, 1fr); grid-template-rows:auto auto minmax(0, 1fr); column-gap:6px; overflow:hidden; }
      .km.wide .km-wrap { grid-column:1; grid-row:1 / 4; margin:7px 0 0 9px; align-self:start; } .km.wide .km-top { grid-column:2; grid-row:1; } .km.wide .km-queue { grid-column:2; grid-row:2; }
      .km.wide .km-side { grid-column:2; grid-row:3; margin:0; align-self:end; min-width:0; } .km.wide .km-hand { justify-content:flex-start; }
      @media (min-width:900px) and (min-height:560px) {
        .km.wide { column-gap:14px; }
        .km.wide .km-top { flex-wrap:wrap; gap:12px; padding:14px 18px 8px 4px; } .km.wide .km-team { flex:1 1 100%; flex-wrap:wrap; font-size:22px; padding:12px 16px; border-radius:18px; gap:12px; }
        .km.wide .km-team .km-chip { width:32px; height:32px; } .km.wide .km-pips i { width:22px; height:22px; }
        .km.wide .km-team .who { display:block; flex-basis:100%; font-size:16px; font-weight:600; opacity:.85; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .km.wide .km-help-b { height:44px; width:44px; } .km.wide .km-queue { padding:8px 18px 8px 4px; gap:8px; } .km.wide .km-queue span, .km.wide .km-queue em { font-size:16px; padding:4px 14px 4px 5px; } .km.wide .km-queue em { padding-left:14px; }
        .km.wide .km-side { align-self:center; padding-right:18px; } .km.wide .km-st b { font-size:28px; white-space:normal; } .km.wide .km-st small { font-size:18px; white-space:normal; }
        .km.wide .km-card { max-width:78px; height:96px; } .km.wide .km-card b { font-size:33px; } .km.wide .km-card .km-ic { font-size:28px; }
        .km.wide .km-end h3 { font-size:40px; } .km.wide .km-end p { font-size:19px; } .km-popup b { font-size:76px; } .km-popup span { font-size:22px; }
      }
      @media (min-width:900px) and (min-height:560px) { .km.wide .km-help-b { position:absolute; right:18px; bottom:30px; } }
      body.tv .km-help-b { display:none; }
      body.tv .km.wide { column-gap:1.6vw; } body.tv .km.wide .km-top { gap:1.7vh; padding-right:1.4vw; } body.tv .km.wide .km-team { font-size:clamp(20px, 2.3vw, 46px); padding:1.5vh 1.2vw; }
      body.tv .km.wide .km-team .km-chip { width:2.6vw; height:2.6vw; } body.tv .km.wide .km-pips i { width:1.9vw; height:1.9vw; } body.tv .km.wide .km-team .who { font-size:clamp(15px, 1.35vw, 27px); white-space:normal; }
      body.tv .km.wide .km-queue { flex-wrap:wrap; overflow:hidden; } body.tv .km.wide .km-queue span, body.tv .km.wide .km-queue em { font-size:clamp(15px, 1.35vw, 27px); padding:.5vh 1vw .5vh .5vw; } body.tv .km.wide .km-queue em { padding-left:1vw; } body.tv .km-queue .km-chip { width:1.7vw; height:1.7vw; }
      body.tv .km.wide .km-st b { font-size:clamp(28px, 3.1vw, 62px); } body.tv .km.wide .km-st small { font-size:clamp(18px, 1.75vw, 35px); margin-top:.6vh; } body.tv .km.wide .km-end h3 { font-size:clamp(36px, 4.2vw, 84px); } body.tv .km.wide .km-end p { font-size:clamp(17px, 1.6vw, 32px); }
      body.tv .km-popup b { font-size:clamp(60px, 7.5vw, 150px); } body.tv .km-popup span { font-size:clamp(20px, 2.2vw, 44px); }
      .km-tv { position:absolute; inset:0; overflow:auto; background:var(--bg); z-index:11; }
      body.km-on #toast { bottom:calc(150px + env(safe-area-inset-bottom)); } body.km-on.tv #toast { bottom:24px; }

      /* the lobby: who's on which team */
      .km-teams { display:grid; grid-template-columns:repeat(var(--n), minmax(0, 1fr)); gap:9px; margin:18px 0 8px; text-align:left; }
      .km-tcol { background:var(--panel); border:2.5px solid var(--ink); border-radius:18px; box-shadow:0 4px 0 var(--ink), var(--rim); overflow:hidden; display:flex; flex-direction:column; }
      .km-tcol h4 { margin:0; display:flex; align-items:center; gap:7px; padding:7px 9px; background:var(--team); color:var(--dark); font-size:16px; border-bottom:2.5px solid var(--ink); } .km-tcol h4 small { margin-left:auto; font-weight:600; font-size:12px; white-space:nowrap; }
      .km-tp { display:flex; align-items:center; gap:5px; width:100%; min-height:38px; padding:4px 5px 4px 10px; border:0; border-bottom:1.5px solid rgba(8,5,26,.6); background:none; color:#fff; font:inherit; font-size:14.5px; font-weight:600; text-align:left; }
      .km-tp span { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } button.km-tp { cursor:pointer; } .km-tp.me span { color:#ffd23f; }
      #panel .km-tcol .x { flex:none; width:30px; height:30px; margin:0; border-radius:9px; border:2px solid var(--ink); background:var(--panel-2); color:#fff; cursor:pointer; }
      .km-tcol .join { margin:7px; border:2px dashed rgba(255,255,255,.35); border-radius:12px; background:none; color:#fff; font:inherit; font-weight:700; font-size:14px; min-height:40px; cursor:pointer; }
      .km-row { display:flex; gap:8px; margin:10px 0 0; } .km-row .btn { flex:1; min-height:42px; padding:7px 10px; font-size:14.5px; } .km-note { color:#ffcf6b; font-weight:600; font-size:13px; margin:8px 2px 0; text-align:left; } .km-note.dim { color:var(--muted); }
      #panel .km-teams.three { gap:7px; } .km-teams.three h4 small { display:none; } #panel .three .km-tp { font-size:13.5px; padding-left:8px; } #panel .three .x { width:27px; height:27px; }
      .tvl .km-note { font-size:clamp(16px, 2.2vh, 24px); margin:12px 0 4px; } .tvl .km-teams { margin:0 0 6px; gap:16px; } .tvl .km-tcol h4 { font-size:clamp(18px, 2.6vh, 30px); padding:9px 14px; } .tvl .km-tcol h4 small { font-size:clamp(13px, 1.7vh, 18px); } .tvl .km-tcol h4 .km-chip { width:28px; height:28px; }
      .tvl .km-tcol { min-height:clamp(150px, 26vh, 300px); } .tvl .km-tp { font-size:clamp(16px, 2.3vh, 25px); min-height:clamp(34px, 4.8vh, 54px); padding-left:14px; }
      @media (prefers-reduced-motion: reduce) { .km *, .km-popup { animation-duration:.01s !important; animation-iteration-count:1 !important; } .km-popup { animation:none !important; } }
    </style>
    <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
      <symbol id="kmi-pearl" viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zM6.2 11.3c.4-3 2.5-5.1 5.3-5.5.9-.1 1.5.6 1.4 1.3-.1.6-.5 1-1.1 1.1-1.7.4-2.8 1.6-3.2 3.3-.1.7-.7 1.1-1.3 1.1-.7-.1-1.2-.6-1.1-1.3z"/></symbol>
      <symbol id="kmi-dhow" viewBox="0 0 24 24"><path d="M12.6 1.5c5 3.6 8 8.2 8.6 13.3h-8.6zM10.6 5v9.8H3.8C4.9 10.8 7.2 7.5 10.6 5zM1.5 16.8h21c-1 3.4-3.6 5.7-6.7 5.7H8.2c-3.1 0-5.7-2.3-6.7-5.7z"/></symbol>
      <symbol id="kmi-palm" viewBox="0 0 24 24"><path d="M10.7 9.7c1.7 4 1.9 8.3.8 12.8h3.8c.9-4.7.3-9-1.7-12.9z"/><path d="M12 9.8C9.6 6.9 4.9 6.9 1.6 13.3 5.6 11 9 10.6 12 11zM12 9.8C11.3 5.3 7.2 2.2 2.7 3.9c3.7.9 6.5 2.9 8.6 6.7zM12 9.8C12.7 5.3 16.8 2.2 21.3 3.9c-3.7.9-6.5 2.9-8.6 6.7zM12 9.8c2.4-2.9 7.1-2.9 10.4 3.5-4-2.3-7.4-2.7-10.4-2.3z"/><circle cx="12" cy="9.7" r="2.2"/></symbol>
      <symbol id="kmi-moon" viewBox="0 0 24 24"><path d="M14.6 1.8A10.4 10.4 0 1 0 22.3 15.9 9 9 0 0 1 14.6 1.8z"/></symbol>
      <symbol id="kmi-wild" viewBox="0 0 24 24"><path d="M12 1.5l3.1 7 7.4.7-5.6 5 1.7 7.5L12 17.7l-6.6 4 1.7-7.5-5.6-5 7.4-.7z"/></symbol>
      <symbol id="kmi-thief" viewBox="0 0 24 24"><path fill-rule="evenodd" d="M1.5 7.5C5 5.5 9 6.3 12 8.3c3-2 7-2.8 10.5-.8.3 6.4-2.3 10.5-6 10.5-2.4 0-3.2-2.2-4.5-2.2S9.9 18 7.5 18c-3.7 0-6.3-4.1-6-10.5zm3.3 4.3c.4 1.5 1.5 2.3 2.9 2.3 1.3 0 2.2-.7 2.5-1.7-1.3-1.2-3.4-1.5-5.4-.6zm14.4 0c-2-.9-4.1-.6-5.4.6.3 1 1.2 1.7 2.5 1.7 1.4 0 2.5-.8 2.9-2.3z"/></symbol>
      <symbol id="kmi-hand" viewBox="0 0 24 24"><rect x="6.6" y="4.2" width="2.9" height="11" rx="1.45"/><rect x="10" y="1.7" width="2.9" height="13" rx="1.45"/><rect x="13.4" y="2.6" width="2.9" height="12" rx="1.45"/><rect x="16.8" y="5.6" width="2.7" height="10" rx="1.35"/><rect x="6.6" y="11" width="12.9" height="11.3" rx="5"/><rect x="1.9" y="12.9" width="9" height="3.3" rx="1.65" transform="rotate(42 6 14.5)"/></symbol>
    </defs></svg>
    <div class="km" id="km">
      <div class="km-top" id="kmTop"></div>
      <div class="km-queue" id="kmQueue"></div>
      <div class="km-wrap" id="kmWrap"><div class="km-board" id="kmBoard"></div><svg class="km-lines" id="kmLines" viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true"></svg></div>
      <div class="km-side" id="kmSide"></div>
    </div>
    <div class="km-tv" id="kmTv" style="display:none"></div>`;
  const q = (id) => root.querySelector('#' + id);
  const esc = api.esc;
  const km = q('km'), boardEl = q('kmBoard'), side = q('kmSide');
  const icon = (n, cls = '') => `<svg class="km-ic ${cls}" aria-hidden="true"><use href="#kmi-${n}"/></svg>`;
  const chip = (team, cls = '') => `<i class="km-chip t${team} ${cls}" style="--team:${v.teams[team].color}"></i>`;
  const suitOf = (card) => Math.floor(card / RANKS);
  const cardName = (card) => (card === WILD ? 'Wild' : card === THIEF ? 'Thief' : `${(card % RANKS) + 1} ${SUITS[suitOf(card)][1]}`);
  const isScreen = () => document.body.classList.contains('tv');
  document.body.classList.add('km-on');

  let v = null;
  let sel = -1, aim = -1;     // the picked card (its place in the hand) and the square waiting for a second tap
  let busy = 0;               // a move is on its way to the host: ignore taps until it answers
  let cells = [], boardKey = '', shown = [];
  let help = null, popup = null, popTimer = 0;
  const drawn = {};           // what each part of the screen last showed, so it's only rebuilt when it changes

  const lobby = GN.screenLobby(api, {
    logo: 'KHAMSA', arabic: 'خمسة', tagline: 'Play a card, claim its square, get five in a row.', rerender: () => render(),
    roster: () => (v ? `${teamsHtml('tv')}<div class="km-note">First to ${v.goal} khamsa${v.goal > 1 ? 's' : ''} wins.</div>` : ''), // everyone, by team, in place of the usual player slots
    theme: { ink: '#1a1030', shadow: '#08051a', accent: '#e0245e', soft: '#cfc6f2', mute: '#574a86', logo2: '#ffd23f', faint: '#8379ad' },
  });

  // ---------- what's what ----------
  const playing = () => !!v && v.phase === 'play';
  const now = () => (v && v.queue ? v.queue[0] : -1);
  const myTurn = () => playing() && !!v.hand && now() === v.seat;
  const player = (seat) => v.players.find((p) => p.seat === seat);
  const nameOf = (seat) => { const p = player(seat); return p ? p.name : 'Someone'; };
  const inKhamsa = (c) => v.lines.some((l) => l.cells.includes(c));
  function squaresFor(card) { // where a card can go right now (the host checks it again)
    if (card === THIEF) return v.chips.flatMap((k, c) => (k >= 0 && k !== v.team && !inKhamsa(c) ? [c] : []));
    return v.chips.flatMap((k, c) => (k < 0 && (card === WILD ? !CORNERS.includes(c) : v.board[c] === card) ? [c] : []));
  }
  const picked = () => (v && v.hand && sel >= 0 && sel < v.hand.length ? v.hand[sel] : -1);

  // ---------- moves ----------
  function send(o) {
    if (busy) return;
    busy = setTimeout(() => { busy = 0; }, 1500);
    api.send(o);
  }
  function play(card, cell) { send({ a: 'play', card, cell }); }
  function pick(i) {
    api.sound('tap');
    sel = sel === i ? -1 : i;
    aim = -1;
    render();
  }
  function tapSquare(c, x, y) {
    if (!v || !v.board) return;
    if (playing() && v.hand) {
      const card = picked();
      const spots = card >= 0 ? squaresFor(card) : [];
      const held = v.chips[c] < 0 && v.board[c] >= 0 ? v.hand.indexOf(v.board[c]) : -1; // a card in hand that goes on this very square
      // A thumb that lands just beside one of the picked card's two glowing squares means that square, unless you hold
      // a card for the one you hit. (Phones snap taps on tiny squares to the middle of the nearest one: hence the slack.)
      if (card >= 0 && card < WILD && !spots.includes(c) && held < 0 && x !== undefined) {
        const near = spots.find((s) => { const r = cells[s].getBoundingClientRect(), by = r.width < 30 ? r.width * 0.6 : 9; return x > r.left - by && x < r.right + by && y > r.top - by && y < r.bottom + by; });
        if (near !== undefined) c = near;
      }
      if (spots.includes(c)) {
        if (!myTurn()) { api.toast('Wait for your turn'); return; }
        // numbered cards go straight down. Wilds and Thieves can go almost anywhere, so they take a second tap.
        if (card < WILD || aim === c) { play(card, c); return; }
        aim = c; api.sound('tap'); render(); return;
      }
      // tapping a square you hold the card for picks that card up, and waits for a second tap
      if (held >= 0) { sel = held; aim = myTurn() ? c : -1; api.sound('tap'); render(); return; }
    }
    const on = v.chips[c] >= 0 ? `${v.teams[v.chips[c]].name}'s chip${inKhamsa(c) ? ', safe in a khamsa' : ''}` : 'empty';
    api.toast(CORNERS.includes(c) ? 'Free corner: it counts for every team' : `${cardName(v.board[c])}: ${on}`);
  }

  // ---------- drawing ----------
  function put(id, el, html) { if (drawn[id] === html) return false; drawn[id] = html; el.innerHTML = html; return true; }

  function buildBoard() {
    const key = `${v.game}:${v.board.join()}`;
    if (key === boardKey) return;
    boardKey = key;
    boardEl.innerHTML = v.board.map((card, c) => (card < 0
      ? `<button class="km-c free" data-c="${c}" aria-label="Free corner">${icon('hand')}</button>`
      : `<button class="km-c s${suitOf(card)}" data-c="${c}"><b>${(card % RANKS) + 1}</b>${icon(SUITS[suitOf(card)][0])}</button>`)).join('');
    cells = [...boardEl.children];
    shown = new Array(100).fill(-1);
    delete drawn.lines;
  }

  function drawBoard(fresh) {
    buildBoard();
    const card = picked(), spots = new Set(card >= 0 && playing() ? squaresFor(card) : []);
    const can = new Set(myTurn() && card < 0 ? v.hand.flatMap((k) => (k < WILD ? squaresFor(k) : [])) : []);
    const news = new Set(v.news || []), last = v.last && v.last.cell !== undefined ? v.last : null;
    boardEl.classList.toggle('picking', spots.size > 0);
    boardEl.classList.toggle('many', card === WILD);
    v.chips.forEach((team, c) => {
      const el = cells[c];
      if (shown[c] !== team) {
        const old = el.querySelector('.km-chip:not(.ghost)');
        if (old) old.remove();
        if (team >= 0) el.insertAdjacentHTML('beforeend', chip(team, fresh && last && last.cell === c ? 'pop' : ''));
        shown[c] = team;
        el.setAttribute('aria-label', v.board[c] < 0 ? 'Free corner' : `${cardName(v.board[c])}, ${team >= 0 ? `${v.teams[team].name} chip` : 'empty'}`);
      }
      const isLast = last && last.cell === c;
      for (const [name, on] of [['taken', team >= 0], ['hit', spots.has(c)], ['can', can.has(c)], ['aim', aim === c], ['last', isLast && team >= 0], ['gone', isLast && last.kind === 'thief' && team < 0], ['news', news.has(c) && team >= 0 && !isLast]]) el.classList.toggle(name, !!on);
      // the chip (or Thief) you're about to put down, or a Thief that has just been
      const extra = aim === c ? (card === THIEF ? icon('thief', 'km-steal') : chip(v.team, 'ghost')) : isLast && last.kind === 'thief' && team < 0 ? icon('thief', 'km-steal') : '';
      if ((el.dataset.x || '') !== (extra ? `${last ? last.n : 0}${extra}` : '')) {
        el.querySelectorAll('.ghost,.km-steal').forEach((x) => x.remove());
        if (extra) el.insertAdjacentHTML('beforeend', extra);
        el.dataset.x = extra ? `${last ? last.n : 0}${extra}` : '';
      }
    });
    put('lines', q('kmLines'), v.lines.map((l) => {
      const [a, b] = [l.cells[0], l.cells[4]], at = `x1="${(a % 10) + 0.5}" y1="${Math.floor(a / 10) + 0.5}" x2="${(b % 10) + 0.5}" y2="${Math.floor(b / 10) + 0.5}"`;
      return `<line ${at} stroke="#08051a" stroke-width="11"/><line ${at} stroke="#fff" stroke-width="7"/><line ${at} stroke="${v.teams[l.team].color}" stroke-width="3.5"/>`;
    }).join('') + (v.proof || []).map((l) => { // a tie-break: show the fours (or threes) it counted
      const [a, b] = [l[0], l[l.length - 1]], at = `x1="${(a % 10) + 0.5}" y1="${Math.floor(a / 10) + 0.5}" x2="${(b % 10) + 0.5}" y2="${Math.floor(b / 10) + 0.5}"`;
      return `<line ${at} stroke="#08051a" stroke-width="9"/><line ${at} stroke="#fff" stroke-width="5"/>`;
    }).join(''));
  }

  function drawTop() {
    q('kmTop').classList.toggle('three', v.teams.length > 2); q('kmTop').classList.toggle('long', v.goal > 1);
    const cur = playing() ? player(now()) : null;
    put('top', q('kmTop'), v.teams.map((t, i) => `<div class="km-team ${cur && cur.team === i ? 'on' : ''}" style="--team:${t.color}">${chip(i, 'sm')}<span class="nm">${esc(t.name)}${v.team === i ? '<small>you</small>' : ''}</span>
      ${v.goal < 2 && !t.score ? '' : `<span class="km-pips" role="img" aria-label="${t.score} of ${v.goal} khamsas"><em>${t.score}/${v.goal}</em>${Array.from({ length: Math.max(v.goal, t.score) }, (_, k) => `<i class="${k < t.score ? 'on' : ''}"></i>`).join('')}</span>`}
      <span class="who">${v.players.filter((p) => p.team === i).map((p) => esc(p.name)).join(', ')}</span></div>`).join('') + '<button class="km-help-b" data-act="help" aria-label="How to play">?</button>');
    const queue = playing() ? (v.lastCall ? `<em>Last call: ${v.lastCall} turn${v.lastCall > 1 ? 's' : ''} left</em>` : '')
      + v.queue.slice(0, isScreen() ? 5 : 12).map((s, k) => `<span class="${k ? '' : 'now'} ${s === v.seat ? 'me' : ''}">${chip(player(s).team, 'sm')}${esc(nameOf(s))}${s === v.seat ? ' (you)' : ''}</span>`).join('') : '';
    if (put('queue', q('kmQueue'), queue)) q('kmQueue').scrollLeft = 0;
  }

  function lastText() {
    const l = v.last;
    if (!l) return 'New game. Good luck!';
    const who = l.seat === v.seat ? 'You' : nameOf(l.seat), sq = l.on >= 0 ? cardName(l.on) : '';
    if (l.made) return `${who} made ${l.made > 1 ? 'two khamsas' : 'a khamsa'}!`;
    return { place: `${who} played ${sq}`, wild: `${who} used a Wild on ${sq}`, thief: `${who} took ${l.from >= 0 ? v.teams[l.from].name : 'a'}'s chip off ${sq}`,
      swap: `${who} swapped a dead card`, pass: `${who} had no move` }[l.kind];
  }

  // what to do now: a title, a line of help and at most one button
  function status() {
    const card = picked(), act = (a, label) => `<button class="btn primary" data-act="${a}">${label}</button>`;
    if (!myTurn()) {
      const cur = player(now()), mate = cur && v.hand && cur.team === v.team;
      return [`${nameOf(now())}'s turn${mate ? ' (your team)' : ''}`, lastText(), v.idle && api.isHost ? act('nudge', 'Play for them') : ''];
    }
    if (v.stuck) return ['No move', 'Nothing in your hand can be played.', act('pass', 'Pass')];
    if (card < 0) return ['Your turn', v.last ? lastText() : 'Tap a card, then a glowing square.', ''];
    if (v.dead[sel]) return [`${cardName(card)} is dead`, 'Both its squares are covered.', v.canSwap ? act('swap', 'Swap it') : ''];
    if (card === WILD) return ['Wild', aim < 0 ? 'Tap any empty square.' : `On ${cardName(v.board[aim])}? Tap again.`, aim < 0 ? '' : act('place', 'Place')];
    if (card === THIEF) {
      if (!squaresFor(card).length) return ['Thief', 'There\'s no enemy chip to take yet.', ''];
      return ['Thief', aim < 0 ? 'Tap an enemy chip to take it off.' : `Take ${v.teams[v.chips[aim]].name}'s chip? Tap again.`, aim < 0 ? '' : act('place', 'Take it')];
    }
    return [cardName(card), aim < 0 ? 'Tap one of its glowing squares.' : 'Tap again to place your chip.', aim < 0 ? '' : act('place', 'Place')];
  }

  function endHtml() {
    const w = v.winner, won = w >= 0 && w === v.team;
    const names = w >= 0 ? v.players.filter((p) => p.team === w).map((p) => (p.seat === v.seat ? 'you' : esc(p.name))) : [];
    const counts = (i, word) => v.teams.map((t, k) => `${t.name} ${v.tally[k][i]}`).join(', ') + ` ${word}`;
    const why = { goal: '', khamsas: `The board filled up. Most khamsas wins: ${counts(0, '')}.`, fours: `The board filled up. Most fours in a row wins: ${counts(1, '')}.`, threes: `The board filled up. Level on fours, so threes in a row: ${counts(2, '')}.`, draw: 'The board filled up and it\'s level on everything.' }[v.how] || '';
    return `<div class="km-end"><h3>${w < 0 ? 'It\'s a draw' : won ? '🏆 You win!' : `🏆 ${esc(v.teams[w].name)} wins!`}</h3>
      <p>${[names.length && !(won && names.length === 1) ? `${esc(v.teams[w].name)}: ${names.join(', ')}.` : '', why.replace(' .', '.')].filter(Boolean).join(' ') || 'Five in a row, and that\'s the game.'}</p>
      ${isScreen() ? lobby.strip() : api.isHost ? '<div class="go"><button class="btn ghost" data-act="lobby">Teams & settings</button><button class="btn primary" data-act="start">Play again</button></div>' : `<p>Waiting for ${esc(api.nameOf(api.room && api.room.host))} to start another…</p>`}</div>`;
  }

  function drawSide() {
    if (v.phase === 'over') { put('side', side, endHtml()); return; }
    const [title, sub, btn] = status();
    const st = `<div class="km-st"><div class="tx"><b>${esc(title)}</b><small>${esc(sub)}</small></div>${btn}</div>`;
    if (!v.hand) { put('side', side, st + (isScreen() ? '' : '<div class="km-hand"><small style="color:var(--muted)">You\'re watching. You\'ll be dealt in when the next game starts.</small></div>')); return; }
    const card = (k, i) => {
      const cls = `${k === WILD ? 'wild' : k === THIEF ? 'thief' : `s${suitOf(k)}`} ${sel === i ? 'on' : ''} ${v.dead[i] ? 'dead' : ''} ${newCard === i ? 'fresh' : ''}`;
      return `<button class="km-card ${cls}" data-i="${i}" aria-pressed="${sel === i}" aria-label="${cardName(k)}${v.dead[i] ? ', dead' : ''}">${k >= WILD ? `${icon(k === WILD ? 'wild' : 'thief')}<small>${cardName(k)}</small>` : `<b>${(k % RANKS) + 1}</b>${icon(SUITS[suitOf(k)][0])}`}</button>`;
    };
    put('side', side, `${st}<div class="km-hand ${myTurn() ? '' : 'wait'}">${v.hand.map(card).join('')}</div>`);
  }
  let newCard = -1;

  function render(fresh) {
    const tv = q('kmTv');
    const onTvLobby = isScreen() && (!v || v.phase === 'lobby');
    tv.style.display = onTvLobby ? '' : 'none';
    if (onTvLobby) { tv.innerHTML = lobby.html(); lobby.mark(tv, true); return; }
    lobby.mark(tv, false);
    if (!v || !v.board) return;
    drawBoard(fresh); drawTop(); drawSide(); fit();
  }

  // the board takes whatever room is left. On tall phones the squares get a bit taller than wide: easier to hit.
  let fitKey = '', sideH = 0;
  function fit() {
    const W = km.clientWidth, H = km.clientHeight;
    if (!W || !H) return;
    const wide = W > H, px = window.devicePixelRatio || 1;
    km.classList.toggle('wide', wide);
    let cw, ch;
    if (wide) cw = ch = Math.min((H - 26) / 10, (W - Math.max(W >= 900 ? 330 : 270, W * 0.34) - 30) / 10);
    else {
      cw = Math.min((W - 18) / 10, 66);
      if (playing()) sideH = side.offsetHeight; // the end screen keeps at least this much, so the board doesn't jump
      const used = q('kmTop').offsetHeight + q('kmQueue').offsetHeight + Math.max(sideH, side.offsetHeight);
      ch = Math.max(cw * 0.7, Math.min(cw * 1.18, (H - used - 18) / 10));
    }
    const snap = (n) => Math.floor(n * px) / px;
    const key = `${snap(cw)}/${snap(ch)}`;
    if (key === fitKey) return;
    fitKey = key;
    km.style.setProperty('--cw', `${snap(cw)}px`); km.style.setProperty('--ch', `${snap(ch)}px`);
  }
  const ro = new ResizeObserver(() => fit());
  ro.observe(km);

  function shout(team, made) {
    clearTimeout(popTimer);
    if (popup) popup.remove();
    popup = document.createElement('div');
    popup.className = 'km-popup';
    popup.style.setProperty('--team', v.teams[team].color);
    popup.innerHTML = `<b>KHAMSA${made > 1 ? ' ×2' : ''}!</b><span>${esc(v.teams[team].name)} ${v.teams[team].score} of ${v.goal}</span>`;
    km.append(popup);
    popTimer = setTimeout(() => { if (popup) { popup.remove(); popup = null; } }, 1950);
  }

  // ---------- the lobby ----------
  function teamsHtml(where) {
    if (!v || v.phase !== 'lobby') return '';
    const host = api.isHost && where !== 'tv', team = new Map(v.pick), people = api.members().filter((m) => m.seat >= 0);
    const col = (t, i) => `<div class="km-tcol" style="--team:${t.color}"><h4>${chip(i, 'sm')}${esc(t.name)}<small>${v.hands[i]} cards</small></h4>
      ${people.filter((m) => team.get(m.id) === i).map((m) => {
        const tight = v.teams.length > 2 && where !== 'tv', name = tight && host && m.bot ? m.name.replace(/^🤖\s*/, '') : m.name; // its ✕ already says it's a computer
        const label = `<span>${m.id === api.room.host ? '👑 ' : ''}${esc(name)}${m.id === api.me && !tight ? ' (you)' : ''}</span>`;
        return `<div class="km-tp ${m.id === api.me ? 'me' : ''}" ${host ? `data-move="${m.id}" role="button"` : ''}>${label}${m.bot && host ? `<button class="x" data-rm="${m.id}" aria-label="Remove ${esc(m.name)}">✕</button>` : ''}</div>`;
      }).join('')}
      ${where !== 'tv' && team.has(api.me) && team.get(api.me) !== i ? `<button class="join" data-team="${i}">Join ${esc(t.name)}</button>` : ''}</div>`;
    return `<div class="km-teams ${v.teams.length > 2 ? 'three' : ''}" style="--n:${v.teams.length}">${v.teams.map(col).join('')}</div>`;
  }
  function lobbyNotes() {
    if (!v || v.phase !== 'lobby') return '';
    const people = api.members().filter((m) => m.seat >= 0), sizes = v.teams.map((_, i) => v.pick.filter(([, t]) => t === i).length);
    const base = Math.min(...v.hands), notes = [];
    v.hands.forEach((n, i) => { if (n > base && sizes[i]) notes.push(`${v.teams[i].name} is short of players, so each of them holds ${n} cards instead of ${base}.`); });
    const goal = `First to ${v.goal} khamsa${v.goal > 1 ? 's' : ''} wins.${api.isHost && people.length > 1 ? ' Tap a name to move them to another team.' : ''}`;
    return `${notes.map((n) => `<div class="km-note">${esc(n)}</div>`).join('')}<div class="km-note dim">${goal}</div>
      <div class="km-row"><button class="btn ghost" data-act="help">❓ How to play</button>${api.isHost && people.length > 2 ? '<button class="btn ghost" data-act="mix">🔀 Shuffle teams</button>' : ''}</div>`;
  }

  function openHelp() {
    if (help) return;
    help = document.createElement('div');
    help.className = 'km-help';
    const li = (cls, ic, text) => `<li><i class="${cls}" ${cls === 'dark' ? 'style="--tile:#453a78;--tink:#fff"' : ''}>${ic}</i><span>${text}</span></li>`;
    help.innerHTML = `<div class="in" role="dialog" aria-label="How to play"><h3>Get five in a row</h3><ul>
      ${li('s2', icon('palm'), '<b>Play a card</b> and put your chip on one of its two squares. You get a new card automatically. Five of your team\'s chips in a line, any direction, is a <b>khamsa</b>.')}
      ${li('', icon('hand'), '<b>Corners are free.</b> They count for every team, so there you only need four.')}
      ${li('', icon('wild'), '<b>Wild:</b> put a chip on any empty square.')}
      ${li('dark', icon('thief'), '<b>Thief:</b> take one enemy chip off the board. Chips in a finished khamsa are safe.')}
      ${li('s3', icon('moon'), '<b>Dead card?</b> If both its squares are covered, swap it for a new one, once a turn.')}
      ${li('s1', icon('dhow'), '<b>Two khamsas</b> in the same line may share one chip. If the board fills up, most khamsas wins, then most fours in a row.')}
    </ul><button class="btn primary block" data-act="close">Got it</button></div>`;
    help.addEventListener('click', (e) => { if (e.target === help || e.target.closest('[data-act="close"]')) { help.remove(); help = null; } });
    root.append(help);
  }

  // ---------- taps ----------
  function onAct(act) {
    if (act === 'help') openHelp();
    else if (act === 'place') { if (picked() >= 0 && aim >= 0) play(picked(), aim); }
    else if (act === 'swap') { if (picked() >= 0) send({ a: 'swap', card: picked() }); }
    else if (act === 'pass' || act === 'nudge') send({ a: act });
    else if (act === 'start' || act === 'lobby' || act === 'mix') { api.send({ a: act }); api.sound('tap'); }
    else lobby.click(act);
  }
  boardEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-c]');
    if (b) tapSquare(Number(b.dataset.c), e.clientX || undefined, e.clientY);
  });
  boardEl.addEventListener('animationend', (e) => { if (e.animationName === 'kmpop') e.target.classList.remove('pop'); }); // then the last chip can pulse
  root.addEventListener('click', (e) => {
    if (help && help.contains(e.target)) return;
    const a = e.target.closest('[data-act]');
    if (a) { onAct(a.dataset.act); return; }
    const c = e.target.closest('.km-card');
    if (c && playing()) pick(Number(c.dataset.i));
  });

  root.__km = () => ({ v, sel, aim, busy: !!busy }); // test hook (read-only)

  return {
    update(nv, prev) {
      const hadCard = picked();
      v = nv;
      clearTimeout(busy); busy = 0;
      if (!v.board) { sel = aim = -1; render(); return; }
      const same = !!prev && prev.game === v.game && !!prev.board;
      const moved = same && !!v.last && (!prev.last || prev.last.n !== v.last.n);
      if (!same) { sel = aim = -1; newCard = -1; }
      else if (v.hand) {
        // keep the card you picked, unless it has just been played or swapped
        if (moved && v.last.seat === v.seat) { sel = aim = -1; newCard = v.fresh; } else if (picked() !== hadCard) sel = aim = -1;
        if (moved && v.last.seat !== v.seat) newCard = -1;
        if (aim >= 0 && !squaresFor(picked()).includes(aim)) aim = -1; // someone took that square first
      }
      if (moved) {
        const l = v.last;
        if (l.made) { api.sound('perfect'); shout(l.team, l.made); } else api.sound({ place: 'drop', wild: 'drop', thief: 'bad', swap: 'tap' }[l.kind]);
        if (l.kind === 'thief' && l.from === v.team) api.vibrate([40, 40, 40]);
      }
      if (myTurn() && (!same || prev.phase !== 'play' || prev.queue[0] !== v.seat)) { api.vibrate(45); if (!moved || !v.last.made) setTimeout(() => { if (myTurn()) api.sound('go'); }, moved ? 180 : 0); }
      if (same && prev.phase === 'play' && v.phase === 'over') {
        if (help) { help.remove(); help = null; }
        const good = v.winner === v.team || !v.hand;
        setTimeout(() => api.sound(good ? 'win' : v.winner < 0 ? 'score' : 'lose'), 500);
      }
      render(moved);
    },
    room() { render(); },
    ownLobby: () => isScreen() && !!v && v.phase === 'lobby',
    panelPlayers: () => teamsHtml('panel'),
    panelExtra: () => lobbyNotes(),
    panelClick(e) {
      if (e.target.closest('[data-rm]')) return; // the shell removes computer players
      const t = e.target.closest('[data-team]'), mv = e.target.closest('[data-move]'), a = e.target.closest('[data-act]');
      if (a) onAct(a.dataset.act);
      else if (t) { api.send({ a: 'team', team: Number(t.dataset.team) }); api.sound('tap'); }
      else if (mv && v && v.phase === 'lobby') {
        const id = Number(mv.dataset.move), at = (v.pick.find(([p]) => p === id) || [])[1];
        if (at !== undefined) { api.send({ a: 'team', id, team: (at + 1) % v.teams.length }); api.sound('tap'); }
      }
    },
    destroy() { ro.disconnect(); clearTimeout(popTimer); clearTimeout(busy); lobby.destroy(); document.body.classList.remove('km-on'); },
  };
});
