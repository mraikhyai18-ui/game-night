'use strict';
// Khamsa (خمسة): the board, your hand and whose turn it is. The same screen without a hand, made big, is the TV view.
GN.register('khamsa', (root, api) => {
  // cards as the host numbers them: suit * 13 + rank
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SUITS = ['heart', 'spade', 'diamond', 'club'];
  const rankOf = (card) => card % 13, suitOf = (card) => Math.floor(card / 13), isRed = (card) => suitOf(card) % 2 === 0;
  const isJack = (card) => card >= 0 && rankOf(card) === 10, isWild = (card) => isJack(card) && isRed(card), isRemover = (card) => isJack(card) && !isRed(card);
  const CORNERS = [0, 9, 90, 99];
  root.innerHTML = `
    <style>
      .km { --cw:36px; --ch:36px; position:absolute; inset:0; display:flex; flex-direction:column; overflow:hidden auto; font-family:Fredoka, system-ui, sans-serif; }
      .km-ic { width:1em; height:1em; display:block; fill:currentColor; }
      .km .r, .km-help .r { --tink:#d0112b; } .km .k, .km-help .k { --tink:#17121f; } /* red and black cards */
      /* a card in the middle of a sentence */
      .km-mini { display:inline-flex; align-items:center; gap:.06em; padding:0 .26em; border-radius:.28em; background:#fff; color:var(--tink); font-weight:700; line-height:1.24; vertical-align:-.06em; } .km-mini .km-ic { font-size:.8em; }
      /* chips: a colour and a shape for each team, so nobody has to rely on colour alone */
      .km-chip { display:block; position:relative; border-radius:50%; background:var(--team); border:2px solid var(--ink); box-shadow:0 2px 0 var(--ink), inset 0 0 0 2px rgba(255,255,255,.4); }
      .km-chip::after { content:''; position:absolute; inset:30%; background:var(--ink); opacity:.72; }
      .km-chip.t0::after { border-radius:50%; } .km-chip.t1::after { border-radius:14%; inset:32%; } .km-chip.t2::after { clip-path:polygon(50% 4%, 100% 92%, 0 92%); inset:26%; }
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
      .km-c::before { content:''; position:absolute; inset:1px; border-radius:calc(var(--cw) * .15); background:#fff; transition:opacity .15s; }
      .km-c b { position:absolute; left:9%; top:5%; font-weight:700; line-height:1; font-size:calc(min(var(--cw), var(--ch) * 1.08) * .47); letter-spacing:-.03em; transition:opacity .15s; }
      .km-c .km-ic { position:absolute; right:8%; bottom:8%; font-size:calc(min(var(--cw), var(--ch) * 1.08) * .47); transition:opacity .15s; }
      .km-c.free { color:#fff; } .km-c.free::before { background:#6d4fe0; } .km-c.free em { position:absolute; left:0; right:0; bottom:13%; font-style:normal; font-weight:700; line-height:1; font-size:calc(var(--cw) * .29); }
      .km-c.free .km-ic { right:auto; left:50%; bottom:auto; top:12%; transform:translateX(-50%); font-size:calc(min(var(--cw), var(--ch)) * .4); color:#ffd23f; }
      .km-c .km-chip { position:absolute; left:50%; top:50%; width:calc(min(var(--cw), var(--ch)) * .82); height:calc(min(var(--cw), var(--ch)) * .82); transform:translate(-50%,-52%); }
      .km-c.taken b, .km-c.taken .km-ic { opacity:.25; }
      .km-c .km-chip.pop { animation:kmpop .34s cubic-bezier(.3,1.5,.5,1); }
      @keyframes kmpop { from { transform:translate(-50%,-110%) scale(1.7); opacity:0; } }
      /* green means "you can play here": squares your cards go on, then the picked card's own squares */
      .km-c.can::before { background:#b9f5d8; }
      .km-board.picking .km-c:not(.hit)::before, .km-board.picking .km-c:not(.hit):not(.taken) b, .km-board.picking .km-c:not(.hit):not(.taken) .km-ic, .km-board.picking .km-c.free em { opacity:.36; }
      .km-board.picking .km-c:not(.hit) .km-chip { opacity:.62; }
      .km-c.hit { z-index:2; } .km-board { --go:#0fd58c; --glow:rgba(15,213,140,.8); } .km-board.removing { --go:#ff4056; --glow:rgba(255,64,86,.75); }
      .km-c.hit::before { background:#d8ffec; box-shadow:0 0 0 3px var(--go), 0 0 13px 4px var(--glow); animation:kmglow .7s ease-in-out infinite alternate; }
      .km-board.removing .km-c.hit::before { background:#ffe3e6; }
      .km-board.many .km-c.hit::before { background:#b9f5d8; box-shadow:none; animation:none; }
      @keyframes kmglow { to { box-shadow:0 0 0 4.5px var(--go), 0 0 19px 7px var(--glow); } }
      .km-c .ghost { opacity:.88; border-style:dashed; border-color:#fff; animation:kmghost .5s ease-in-out infinite alternate; }
      @keyframes kmghost { to { transform:translate(-50%,-58%) scale(1.1); } }
      .km-c.aim { z-index:3; } .km-board.many .km-c.aim::before { box-shadow:0 0 0 3px var(--go), 0 0 13px 4px var(--glow); }
      .km-c .km-cross { right:auto; bottom:auto; left:50%; top:50%; transform:translate(-50%,-50%); font-size:calc(min(var(--cw), var(--ch)) * .78); color:#ff2d46; stroke:#fff; stroke-width:3; paint-order:stroke; overflow:visible; opacity:1 !important; }
      .km-c.aim .km-chip:not(.ghost) { opacity:.5 !important; }
      .km-c.gone .km-cross { animation:kmgone 1.5s ease-in forwards; }
      @keyframes kmgone { 45% { transform:translate(-50%,-50%) scale(1.15); opacity:1; } to { transform:translate(-50%,-50%) scale(.4); opacity:0; } }
      .km-c.gone::before { outline:2px dashed #ff2d46; outline-offset:-3px; }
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
      .km-card { position:relative; flex:1 1 0; min-width:0; max-width:64px; height:74px; padding:0; border-radius:11px; border:2.5px solid var(--ink); background:#fff; color:var(--tink); font:inherit; cursor:pointer; touch-action:manipulation; overflow:hidden;
        box-shadow:0 4px 0 var(--ink); transition:transform .12s; }
      .km-card b { position:absolute; left:10%; top:6%; font-size:26px; font-weight:700; line-height:1; letter-spacing:-.04em; } .km-card > .km-ic { position:absolute; right:8%; bottom:8%; font-size:29px; }
      /* Jacks: a real Jack, with what it does written on it */
      .km-card.jack b { font-size:19px; } .km-card.jack > .km-ic { top:8%; bottom:auto; font-size:15px; }
      .km-card .fx { position:absolute; left:0; right:0; top:32%; display:grid; place-items:center; font-size:23px; color:#ffb800; } .km-card .fx .km-ic { stroke:var(--ink); stroke-width:1.6; paint-order:stroke; overflow:visible; } .km-card.remove .fx { color:#ff2d46; font-size:20px; top:35%; }
      .km-card em { position:absolute; left:0; right:0; bottom:0; padding:3px 0 2px; background:#ffd23f; color:var(--dark); font-style:normal; font-weight:700; font-size:10.5px; line-height:1.1; text-align:center; letter-spacing:-.01em; } .km-card.remove em { background:#17121f; color:#fff; }
      /* a big hand on a small phone: rank over suit */
      .slim .km-card b { left:0; right:0; top:11%; text-align:center; font-size:22px; } .slim .km-card > .km-ic { right:auto; left:50%; transform:translateX(-50%); bottom:11%; font-size:21px; }
      .slim .km-card.jack b { left:0; right:46%; top:7%; font-size:17px; } .slim .km-card.jack > .km-ic { left:70%; top:9%; font-size:13px; } .slim .km-card em { display:none; } .slim .km-card .fx { top:43%; }
      .km-card.on { transform:translateY(-9px); box-shadow:0 0 0 3px #0fd58c, 0 13px 0 -3px var(--ink); overflow:visible; } .km-card.on em { border-radius:0 0 8px 8px; }
      .km-card.dead { background:#9b98ab; --tink:#4a4658; }
      .km-card.dead::after { content:''; position:absolute; left:6%; right:6%; top:48%; height:4px; border-radius:2px; background:#ff2d46; transform:rotate(-32deg); }
      .km-card.fresh { animation:kmdeal .4s cubic-bezier(.3,1.4,.5,1); }
      /* the card you got for the one you played: a gold ring, until you pick a card on your next turn */
      .km-card.new { z-index:1; box-shadow:0 0 0 3.5px #ffcf1f, 0 0 6px 4px rgba(255,207,31,.45); } .km-card.fresh.new { animation:kmdeal .4s cubic-bezier(.3,1.4,.5,1), kmnew .5s .4s ease-in-out 8 alternate; }
      @keyframes kmnew { to { box-shadow:0 0 0 5px #ffcf1f, 0 0 9px 6px rgba(255,207,31,.6); } }
      @keyframes kmdeal { from { transform:translateY(-18px) rotate(-7deg) scale(.75); opacity:0; } }
      .km-hand.wait .km-card:not(.on, .new) { opacity:.88; }

      .km-end { padding:10px 12px max(14px, env(safe-area-inset-bottom)); text-align:center; }
      .km-end h3 { margin:0; font-size:25px; font-weight:700; line-height:1.15; } .km-end p { margin:3px 0 11px; color:var(--muted); font-size:14px; line-height:1.3; }
      .km-end .go { display:flex; gap:9px; } .km-end .go .btn { flex:1; }
      .km-popup { position:absolute; left:50%; top:42%; z-index:9; pointer-events:none; text-align:center; transform:translate(-50%,-50%) rotate(-5deg); background:var(--team); color:var(--dark); border:3px solid var(--ink); border-radius:22px; padding:12px 26px 14px; box-shadow:0 7px 0 var(--ink), inset 0 0 0 2px rgba(255,255,255,.4); animation:kmbang 1.9s ease-out forwards; white-space:nowrap; }
      .km-popup b { display:block; font-size:42px; font-weight:700; line-height:1; } .km-popup span { font-size:15px; font-weight:700; }
      @keyframes kmbang { 0% { transform:translate(-50%,-50%) rotate(-14deg) scale(.3); opacity:0; } 14% { transform:translate(-50%,-50%) rotate(-5deg) scale(1.14); opacity:1; } 24%, 80% { transform:translate(-50%,-50%) rotate(-5deg) scale(1); opacity:1; } 100% { transform:translate(-50%,-85%) rotate(-5deg) scale(.95); opacity:0; } }

      .km-help { position:fixed; inset:0; z-index:30; background:rgba(5,3,15,.72); display:grid; place-items:center; padding:14px; overflow:auto; }
      .km-help .in { width:100%; max-width:430px; background:var(--panel); border:2.5px solid var(--ink); border-radius:24px; box-shadow:0 6px 0 var(--ink), var(--rim); padding:18px; text-align:left; color:#fff; }
      .km-help h3 { margin:0 0 10px; font-size:23px; } .km-help ul { list-style:none; margin:0 0 14px; padding:0; display:grid; gap:11px; }
      .km-help li { display:flex; gap:11px; align-items:center; font-size:14.5px; line-height:1.32; } .km-help li > i { flex:none; width:40px; height:40px; display:flex; align-items:center; justify-content:center; gap:1px; border-radius:9px; border:2px solid var(--ink); background:#fff; color:var(--tink, var(--dark)); font-size:18px; font-style:normal; font-weight:700; } .km-help li > i .km-ic { font-size:15px; }
      .km-help li > i.free { background:#6d4fe0; color:#fff; font-size:11.5px; } .km-help li > i.dead { background:linear-gradient(-32deg, transparent 46%, #ff2d46 46% 55%, transparent 55%), #9b98ab; color:#4a4658; }

      @media (max-width:350px) { .km-top.three .km-chip, .km-team .nm small { display:none; } }
      /* very short phones: everything around the board gets tighter so the hand stays on screen */
      @media (orientation:portrait) and (max-height:520px) {
        .km-top { padding:5px 6px 3px; } .km-team, .km-top.three .km-team { padding:3px 7px 3px 5px; } .km-queue { min-height:28px; padding:0 6px 3px; } .km-queue span, .km-queue em { padding-top:0; padding-bottom:0; } .km-st { min-height:44px; padding-top:4px; } .km-st b { font-size:16px; } .km-st .btn { min-height:38px; padding:5px 13px; }
        .km-hand { padding:8px 6px 7px; gap:4px; } .km-card { height:54px; border-radius:9px; } .km-card b { font-size:21px; } .km-card > .km-ic { font-size:21px; } .slim .km-card b { font-size:18px; } .slim .km-card > .km-ic { font-size:17px; } .km-card.jack b, .slim .km-card.jack b { font-size:14px; } .km-card.jack > .km-ic, .slim .km-card.jack > .km-ic { font-size:11px; } .km-card .fx { font-size:16px; } .km-card.remove .fx { font-size:14px; } .km-card em { font-size:8.5px; padding:2px 0 1px; }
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
        .km.wide .km-card { max-width:82px; height:106px; } .km.wide .km-card b { font-size:36px; } .km.wide .km-card > .km-ic { font-size:43px; } .km.wide .km-card.jack b { font-size:26px; } .km.wide .km-card.jack > .km-ic { font-size:21px; } .km.wide .km-card .fx { font-size:36px; } .km.wide .km-card.remove .fx { font-size:31px; } .km.wide .km-card em { font-size:15px; padding:4px 0 3px; }
        .km.wide .km-end h3 { font-size:40px; } .km.wide .km-end p { font-size:19px; } .km-popup b { font-size:76px; } .km-popup span { font-size:22px; }
      }
      @media (min-width:900px) and (min-height:560px) { .km.wide .km-help-b { position:absolute; right:18px; bottom:30px; } }
      body.tv .km-help-b { display:none; } @media (orientation:portrait) and (min-width:600px) { body.tv .km { zoom:1.4; } } @media (orientation:landscape) and (max-height:480px) { body.tv .km.wide .km-side { padding-bottom:8px; } } /* (a tablet held upright; a phone on its side) */
      body.tv .km.wide { column-gap:1.6vw; } body.tv .km.wide .km-top { gap:1.7vh; padding-right:1.4vw; } body.tv .km.wide .km-team { font-size:clamp(20px, 2.3vw, 46px); padding:1.5vh 1.2vw; }
      body.tv .km.wide .km-team .km-chip { width:2.6vw; height:2.6vw; } body.tv .km.wide .km-pips i { width:1.9vw; height:1.9vw; } body.tv .km.wide .km-team .who { font-size:clamp(15px, 1.35vw, 27px); white-space:normal; }
      body.tv .km.wide .km-queue { flex-wrap:wrap; overflow:hidden; } body.tv .km.wide .km-queue span, body.tv .km.wide .km-queue em { font-size:clamp(15px, 1.35vw, 27px); padding:.5vh 1vw .5vh .5vw; } body.tv .km.wide .km-queue em { padding-left:1vw; } body.tv .km-queue .km-chip { width:1.7vw; height:1.7vw; }
      body.tv .km.wide .km-st b { font-size:clamp(28px, 3.1vw, 62px); } body.tv .km.wide .km-st small { font-size:clamp(18px, 1.75vw, 35px); margin-top:.6vh; } body.tv .km.wide .km-end h3 { font-size:clamp(36px, 4.2vw, 84px); } body.tv .km.wide .km-end p { font-size:clamp(17px, 1.6vw, 32px); }
      body.tv .km-popup b { font-size:clamp(60px, 7.5vw, 150px); } body.tv .km-popup span { font-size:clamp(20px, 2.2vw, 44px); }
      .km-tv { position:absolute; inset:0; overflow:auto; background:var(--bg); z-index:11; }
      body.km-on #toast { bottom:calc(150px + env(safe-area-inset-bottom)); } body.km-on.tv #toast { bottom:24px; }

      /* the lobby: who's on which team, and each setting on one line */
      body.km-on #panel .gset { display:flex; align-items:center; gap:10px; margin:9px 0; } body.km-on #panel .gset h4 { flex:0 0 82px; margin:0; } body.km-on #panel .gset .opts { flex:1; } body.km-on #panel .gset button { padding:6px 12px; }
      .km-teams { display:grid; grid-template-columns:repeat(var(--n), minmax(0, 1fr)); gap:9px; margin:18px 0 8px; text-align:left; }
      .km-tcol { background:var(--panel); border:2.5px solid var(--ink); border-radius:18px; box-shadow:0 4px 0 var(--ink), var(--rim); overflow:hidden; display:flex; flex-direction:column; }
      .km-tcol h4 { margin:0; display:flex; align-items:center; gap:7px; padding:7px 9px; background:var(--team); color:var(--dark); font-size:16px; border-bottom:2.5px solid var(--ink); } .km-tcol h4 small { margin-left:auto; font-weight:600; font-size:12px; white-space:nowrap; }
      .km-tp { display:flex; align-items:center; gap:5px; width:100%; min-height:38px; padding:4px 5px 4px 10px; border:0; border-bottom:1.5px solid rgba(8,5,26,.6); background:none; color:#fff; font:inherit; font-size:14.5px; font-weight:600; text-align:left; }
      .km-tp span { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } button.km-tp { cursor:pointer; } .km-tp.me span { color:#ffd23f; }
      #panel .km-tcol .x { flex:none; width:30px; height:30px; margin:0; border-radius:9px; border:2px solid var(--ink); background:var(--panel-2); color:#fff; cursor:pointer; }
      .km-tcol .join { margin:7px; border:2px dashed rgba(255,255,255,.35); border-radius:12px; background:none; color:#fff; font:inherit; font-weight:700; font-size:14px; min-height:40px; cursor:pointer; }
      .km-row { display:flex; gap:8px; margin:10px 0 0; } .km-row .btn { flex:1; min-height:42px; padding:7px 10px; font-size:14.5px; } .km-note { color:#ffcf6b; font-weight:600; font-size:13px; margin:8px 2px 0; text-align:left; } .km-note.dim { color:var(--muted); }
      #panel .km-teams.three { gap:7px; } .km-teams.three h4 small { display:none; } #panel .three .km-tp { font-size:13.5px; padding-left:8px; } #panel .three .x { width:27px; height:27px; }
      .km-mix { display:flex; align-items:center; gap:12px; margin:10px 0 4px; } .km-mix .km-note { flex:1; } .km-mix .btn { flex:none; min-height:40px; padding:4px 14px; font-size:clamp(14px, 2vh, 20px); } .tvl [data-move] { cursor:pointer; } .tvl .km-note { font-size:clamp(14px, 2.1vh, 24px); margin:0; line-height:1.25; } .tvl .km-teams { margin:0 0 6px; gap:16px; } .tvl .km-tcol h4 { font-size:clamp(18px, 2.6vh, 30px); padding:9px 14px; } .tvl .km-tcol h4 small { font-size:clamp(13px, 1.7vh, 18px); } .tvl .km-tcol h4 .km-chip { width:28px; height:28px; }
      @media (max-width:640px) { .tvl .km-teams { gap:8px; } .tvl .km-tcol { min-height:0 !important; } .tvl .km-tcol h4 { padding:5px 9px; } .tvl .km-tp { padding-left:9px; } }
      .tvl .km-tcol { min-height:clamp(150px, 25vh, 300px); } .tvl .km-tp { font-size:clamp(16px, 2.3vh, 25px); min-height:clamp(34px, 4.8vh, 54px); padding-left:14px; }
      @media (prefers-reduced-motion: reduce) { .km *, .km-popup { animation-duration:.01s !important; animation-iteration-count:1 !important; } .km-popup { animation:none !important; } }
    </style>
    <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
      <symbol id="kmi-heart" viewBox="0 0 24 24"><path d="M12 21.6C4.4 15.7 1.4 12.3 1.4 8.3c0-3.2 2.5-5.7 5.6-5.7 2.1 0 3.9 1.1 5 2.9 1.1-1.8 2.9-2.9 5-2.9 3.1 0 5.6 2.5 5.6 5.7 0 4-3 7.4-10.6 13.3z"/></symbol>
      <symbol id="kmi-spade" viewBox="0 0 24 24"><path d="M12 1.2c3.9 5.2 10.1 8.2 10.1 13.2 0 2.8-2.1 4.8-4.7 4.8-1.7 0-3.1-.8-4-2.1.3 2.4 1.2 4.2 3 5.7H7.6c1.8-1.5 2.7-3.3 3-5.7-.9 1.3-2.3 2.1-4 2.1-2.6 0-4.7-2-4.7-4.8C1.9 9.4 8.1 6.4 12 1.2z"/></symbol>
      <symbol id="kmi-diamond" viewBox="0 0 24 24"><path d="M12 .8c2.4 4.2 5.2 7.9 8.6 11.2-3.4 3.3-6.2 7-8.6 11.2C9.6 19 6.8 15.3 3.4 12 6.8 8.7 9.6 5 12 .8z"/></symbol>
      <symbol id="kmi-club" viewBox="0 0 24 24"><circle cx="12" cy="6.5" r="5.2"/><circle cx="6.3" cy="14" r="5.2"/><circle cx="17.7" cy="14" r="5.2"/><path d="M9.8 9.5h4.4v5h-4.4zM11 13h2c.2 4.2 1.1 7.3 3.4 9.8H7.6C9.9 20.3 10.8 17.2 11 13z"/></symbol>
      <symbol id="kmi-star" viewBox="0 0 24 24"><path d="M12 1.5l3.1 7 7.4.7-5.6 5 1.7 7.5L12 17.7l-6.6 4 1.7-7.5-5.6-5 7.4-.7z"/></symbol>
      <symbol id="kmi-cross" viewBox="0 0 24 24"><path d="M5.6 1.8 12 8.2l6.4-6.4 3.8 3.8L15.8 12l6.4 6.4-3.8 3.8L12 15.8l-6.4 6.4-3.8-3.8L8.2 12 1.8 5.6z"/></symbol>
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
  const cardText = (card) => `${RANKS[rankOf(card)]}${'♥♠♦♣'[suitOf(card)]}\ufe0e`; // for pop-up messages; the last character stops phones drawing an emoji
  const cardWords = (card) => `${{ A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' }[RANKS[rankOf(card)]] || RANKS[rankOf(card)]} of ${SUITS[suitOf(card)]}s`; // for screen readers
  const ink = (card) => (isRed(card) ? 'r' : 'k');
  const mini = (card) => `<span class="km-mini ${ink(card)}">${RANKS[rankOf(card)]}${icon(SUITS[suitOf(card)])}</span>`; // a little card inside a sentence
  const isScreen = () => document.body.classList.contains('tv');
  document.body.classList.add('km-on');

  let v = null;
  let sel = -1, aim = -1;     // the picked card (its place in the hand) and the square waiting for a second tap
  let noticed = true;         // the newest card in the hand has been seen: no ring round it any more
  let busy = 0;               // a move is on its way to the host: ignore taps until it answers
  let cells = [], boardKey = '', shown = [];
  let help = null, popup = null, popTimer = 0;
  const drawn = {};           // what each part of the screen last showed, so it's only rebuilt when it changes

  const lobby = GN.screenLobby(api, {
    logo: 'KHAMSA', arabic: 'خمسة', tagline: 'Play a card, put a chip on its square, get five in a row.', rerender: () => render(),
    roster: () => (v ? `${teamsHtml('tv')}<div class="km-mix"><div class="km-note">First to ${rows(v.goal)} wins.${api.isHost && v.pick.length > 1 ? ' Tap a name to move them to another team.' : ''}</div>${api.isHost && v.pick.length > 2 ? '<button class="btn ghost" data-act="mix">🔀 Shuffle</button>' : ''}</div>` : ''), // everyone, by team, in place of the usual player slots
    theme: { ink: '#1a1030', shadow: '#08051a', accent: '#e0245e', soft: '#cfc6f2', mute: '#574a86', logo2: '#ffd23f', faint: '#8379ad' },
  });

  // ---------- what's what ----------
  const playing = () => !!v && v.phase === 'play';
  const rows = (n) => `${n} row${n > 1 ? 's' : ''} of five`;
  const now = () => (v && v.queue ? v.queue[0] : -1);
  const myTurn = () => playing() && !!v.hand && now() === v.seat;
  const player = (seat) => v.players.find((p) => p.seat === seat);
  const nameOf = (seat) => { const p = player(seat); return p ? p.name : 'Someone'; };
  const inRow = (c) => v.lines.some((l) => l.cells.includes(c));
  function squaresFor(card) { // where a card can go right now (the host checks it again)
    if (isRemover(card)) return v.chips.flatMap((k, c) => (k >= 0 && k !== v.team && !inRow(c) ? [c] : []));
    return v.chips.flatMap((k, c) => (k < 0 && (isWild(card) ? !CORNERS.includes(c) : v.board[c] === card) ? [c] : []));
  }
  const picked = () => (v && v.hand && sel >= 0 && sel < v.hand.length ? v.hand[sel] : -1);

  // ---------- moves ----------
  function send(o) {
    if (busy) return;
    busy = setTimeout(() => { busy = 0; }, 1500);
    api.send(o);
  }
  function play(card, cell) { send({ a: 'play', card, cell }); }
  const ringed = () => (playing() && v.hand && !noticed ? v.fresh : -1); // which card has the ring
  function notice(i) { if (myTurn() || i === v.fresh) noticed = true; }
  function pick(i) {
    api.sound('tap'); notice(i);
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
      // A thumb that lands just beside one of the picked card's two green squares means that square, unless you hold
      // a card for the one you hit. (Phones snap taps on tiny squares to the middle of the nearest one: hence the slack.)
      if (card >= 0 && !isJack(card) && !spots.includes(c) && held < 0 && x !== undefined) {
        const near = spots.find((s) => { const r = cells[s].getBoundingClientRect(), by = r.width < 30 ? r.width * 0.6 : 9; return x > r.left - by && x < r.right + by && y > r.top - by && y < r.bottom + by; });
        if (near !== undefined) c = near;
      }
      if (spots.includes(c)) {
        if (!myTurn()) { api.toast('Wait for your turn'); return; }
        // most cards go straight down. Jacks can go almost anywhere, so they take a second tap.
        if (!isJack(card) || aim === c) { play(card, c); return; }
        aim = c; api.sound('tap'); render(); return;
      }
      // tapping a square you hold the card for picks that card up, and waits for a second tap
      if (held >= 0) { notice(held); sel = held; aim = myTurn() ? c : -1; api.sound('tap'); render(); return; }
    }
    const on = v.chips[c] >= 0 ? `${v.teams[v.chips[c]].name}'s chip${inRow(c) ? ', safe in a finished row' : ''}` : 'empty';
    api.toast(CORNERS.includes(c) ? 'Free corner: it counts for every team' : `${cardText(v.board[c])}: ${on}`);
  }

  // ---------- drawing ----------
  function put(id, el, html) { if (drawn[id] === html) return false; drawn[id] = html; el.innerHTML = html; return true; }

  function buildBoard() {
    const key = `${v.game}:${v.board.join()}`;
    if (key === boardKey) return;
    boardKey = key;
    boardEl.innerHTML = v.board.map((card, c) => (card < 0
      ? `<button class="km-c free" data-c="${c}" aria-label="Free corner">${icon('star')}<em>FREE</em></button>`
      : `<button class="km-c ${ink(card)}" data-c="${c}"><b>${RANKS[rankOf(card)]}</b>${icon(SUITS[suitOf(card)])}</button>`)).join('');
    cells = [...boardEl.children];
    shown = new Array(100).fill(-1);
    delete drawn.lines;
  }

  function drawBoard(fresh) {
    buildBoard();
    const card = picked(), spots = new Set(card >= 0 && playing() ? squaresFor(card) : []);
    const can = new Set(myTurn() && card < 0 ? v.hand.flatMap((k) => (isJack(k) ? [] : squaresFor(k))) : []);
    const news = new Set(v.news || []), last = v.last && v.last.cell !== undefined ? v.last : null;
    boardEl.classList.toggle('picking', spots.size > 0);
    boardEl.classList.toggle('many', isWild(card)); boardEl.classList.toggle('removing', isRemover(card));
    v.chips.forEach((team, c) => {
      const el = cells[c];
      if (shown[c] !== team) {
        const old = el.querySelector('.km-chip:not(.ghost)');
        if (old) old.remove();
        if (team >= 0) el.insertAdjacentHTML('beforeend', chip(team, fresh && last && last.cell === c ? 'pop' : ''));
        shown[c] = team;
        el.setAttribute('aria-label', v.board[c] < 0 ? 'Free corner' : `${cardWords(v.board[c])}, ${team >= 0 ? `${v.teams[team].name} chip` : 'empty'}`);
      }
      const isLast = last && last.cell === c;
      for (const [name, on] of [['taken', team >= 0], ['hit', spots.has(c)], ['can', can.has(c)], ['aim', aim === c], ['last', isLast && team >= 0], ['gone', isLast && last.kind === 'remove' && team < 0], ['news', news.has(c) && team >= 0 && !isLast]]) el.classList.toggle(name, !!on);
      // the chip you're about to put down, or a cross on the one you're about to remove (or somebody just did)
      const extra = aim === c ? (isRemover(card) ? icon('cross', 'km-cross') : chip(v.team, 'ghost')) : isLast && last.kind === 'remove' && team < 0 ? icon('cross', 'km-cross') : '';
      if ((el.dataset.x || '') !== (extra ? `${last ? last.n : 0}${extra}` : '')) {
        el.querySelectorAll('.ghost,.km-cross').forEach((x) => x.remove());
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
      ${v.goal < 2 && !t.score ? '' : `<span class="km-pips" role="img" aria-label="${t.score} of ${v.goal} rows"><em>${t.score}/${v.goal}</em>${Array.from({ length: Math.max(v.goal, t.score) }, (_, k) => `<i class="${k < t.score ? 'on' : ''}"></i>`).join('')}</span>`}
      <span class="who">${v.players.filter((p) => p.team === i).map((p) => `<span ${api.napSeat(p.seat)}>${esc(p.name)}</span>`).join(', ')}</span></div>`).join('') + '<button class="km-help-b" data-act="help" aria-label="How to play">?</button>');
    const queue = playing() ? (v.lastCall ? `<em>Last call: ${v.lastCall} turn${v.lastCall > 1 ? 's' : ''} left</em>` : '')
      + v.queue.slice(0, isScreen() ? 5 : 12).map((s, k) => `<span class="${k ? '' : 'now'} ${s === v.seat ? 'me' : ''}" ${api.napSeat(s)}>${chip(player(s).team, 'sm')}${esc(nameOf(s))}${s === v.seat ? ' (you)' : ''}</span>`).join('') : '';
    if (put('queue', q('kmQueue'), queue)) q('kmQueue').scrollLeft = 0;
  }

  function lastText() { // the last move, as HTML
    const l = v.last;
    if (!l) return 'New game. Good luck!';
    const who = l.seat === v.seat ? 'You' : esc(nameOf(l.seat)), sq = l.on >= 0 ? mini(l.on) : '';
    if (l.made) return `${who} made ${l.made > 1 ? 'two rows' : 'a row'} of five!`;
    return { place: `${who} played ${sq}`, wild: `${who} put a wild Jack on ${sq}`, remove: `${who} removed ${l.from >= 0 ? esc(v.teams[l.from].name) : 'a'}'s chip from ${sq}`,
      swap: `${who} swapped an unplayable card`, pass: `${who} had no move` }[l.kind];
  }

  // what to do now: a title, a line of help (both HTML) and at most one button
  function status() {
    const card = picked(), act = (a, label) => `<button class="btn primary" data-act="${a}">${label}</button>`;
    if (!myTurn()) {
      const cur = player(now()), mate = cur && v.hand && cur.team === v.team;
      if (api.awaySeat(now())) return [`${esc(nameOf(now()))} is away`, 'The computer plays this turn if they\'re not back soon.', ''];
      return [`${esc(nameOf(now()))}'s turn${mate ? ' (your team)' : ''}`, lastText(), v.idle && api.isHost ? act('nudge', 'Play for them') : ''];
    }
    if (v.stuck) return ['No move', 'Nothing in your hand can be played.', act('pass', 'Pass')];
    if (card < 0) return ['Your turn: pick a card', v.last ? lastText() : 'The green squares match your cards.', ''];
    if (v.dead[sel]) return [`${mini(card)} can't be played`, 'Both its squares are covered.', v.canSwap ? act('swap', 'Swap it') : ''];
    if (isWild(card)) return [`${mini(card)} is wild`, aim < 0 ? 'Tap any empty square.' : `Put it on ${mini(v.board[aim])}? Tap again.`, aim < 0 ? '' : act('place', 'Place')];
    if (isRemover(card)) {
      if (!squaresFor(card).length) return [`${mini(card)} removes a chip`, 'There\'s no enemy chip to remove yet.', ''];
      return [`${mini(card)} removes a chip`, aim < 0 ? 'Tap an enemy chip.' : `Remove ${esc(v.teams[v.chips[aim]].name)}'s chip? Tap again.`, aim < 0 ? '' : act('place', 'Remove')];
    }
    return [`Play ${mini(card)}`, aim >= 0 ? 'Tap again to place your chip.' : squaresFor(card).length > 1 ? 'Tap one of the green squares.' : 'Tap the green square.', aim < 0 ? '' : act('place', 'Place')];
  }

  function endHtml() {
    const w = v.winner, won = w >= 0 && w === v.team;
    const names = w >= 0 ? v.players.filter((p) => p.team === w).map((p) => (p.seat === v.seat ? 'you' : esc(p.name))) : [];
    const counts = (i, word) => v.teams.map((t, k) => `${t.name} ${v.tally[k][i]}`).join(', ') + ` ${word}`;
    const why = { goal: '', rows: `The board filled up. Most rows of five wins: ${counts(0, '')}.`, fours: `The board filled up. Most fours in a row wins: ${counts(1, '')}.`, threes: `The board filled up. Level on fours, so threes in a row: ${counts(2, '')}.`, draw: 'The board filled up and it\'s level on everything.' }[v.how] || '';
    return `<div class="km-end"><h3>${w < 0 ? 'It\'s a draw' : won ? '🏆 You win!' : `🏆 ${esc(v.teams[w].name)} wins!`}</h3>
      <p>${[names.length && !(won && names.length === 1) ? `${esc(v.teams[w].name)}: ${names.join(', ')}.` : '', why.replace(' .', '.')].filter(Boolean).join(' ') || 'Five in a row, and that\'s the game.'}</p>
      ${api.isHost ? '<div class="go"><button class="btn ghost" data-act="lobby">Teams & settings</button><button class="btn primary" data-act="start">Play again</button></div>' : isScreen() ? '' : `<p>Waiting for ${esc(api.hostName)} to start another…</p>`}${lobby.strip()}</div>`;
  }

  function drawSide() {
    if (v.phase === 'over') { put('side', side, endHtml()); return; }
    const [title, sub, btn] = status();
    const st = `<div class="km-st"><div class="tx"><b>${title}</b><small>${sub}</small></div>${btn}</div>`;
    if (!v.hand) { put('side', side, st + (isScreen() ? '' : '<div class="km-hand"><small style="color:var(--muted)">You\'re watching. You\'ll be dealt in when the next game starts.</small></div>')); return; }
    const card = (k, i) => {
      const jack = isJack(k), what = isWild(k) ? 'Wild' : 'Remove';
      const cls = `${ink(k)} ${jack ? `jack ${isWild(k) ? 'wild' : 'remove'}` : ''} ${sel === i ? 'on' : ''} ${v.dead[i] ? 'dead' : ''} ${newCard === i ? 'fresh' : ''} ${ringed() === i ? 'new' : ''}`;
      return `<button class="km-card ${cls}" data-i="${i}" aria-pressed="${sel === i}" aria-label="${cardWords(k)}${jack ? (isWild(k) ? ', wild' : ', removes a chip') : v.dead[i] ? ', can\'t be played' : ''}${ringed() === i ? ', new' : ''}"><b>${RANKS[rankOf(k)]}</b>${icon(SUITS[suitOf(k)])}${jack ? `<span class="fx">${icon(isWild(k) ? 'star' : 'cross')}</span><em>${what}</em>` : ''}</button>`;
    };
    put('side', side, `${st}<div class="km-hand ${myTurn() ? '' : 'wait'} ${slim(v.hand.length) ? 'slim' : ''}">${v.hand.map(card).join('')}</div>`);
  }
  let newCard = -1;
  const slim = (n) => !km.classList.contains('wide') && (km.clientWidth - 12 - 5 * (n - 1)) / n < 43; // cards too narrow for the corner layout

  function render(fresh) {
    const tv = q('kmTv');
    const onTvLobby = isScreen() && (!v || v.phase === 'lobby');
    tv.style.display = onTvLobby ? '' : 'none';
    if (onTvLobby) { lobby.draw(tv); return; }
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
    popup.innerHTML = `<b>KHAMSA${made > 1 ? ' ×2' : ''}!</b><span>${esc(v.teams[team].name)}: ${v.teams[team].score} of ${v.goal} row${v.goal > 1 ? 's' : ''}</span>`;
    km.append(popup);
    popTimer = setTimeout(() => { if (popup) { popup.remove(); popup = null; } }, 1950);
  }

  // ---------- the lobby ----------
  function teamsHtml(where) {
    if (!v || v.phase !== 'lobby') return '';
    const host = api.isHost, team = new Map(v.pick), people = api.members().filter((m) => m.seat >= 0);
    const col = (t, i) => `<div class="km-tcol" style="--team:${t.color}"><h4>${chip(i, 'sm')}${esc(t.name)}<small>${v.hands[i]} cards</small></h4>
      ${people.filter((m) => team.get(m.id) === i).map((m) => {
        const tight = v.teams.length > 2 && where !== 'tv', name = tight && host && m.bot ? m.name.replace(/^🤖\s*/, '') : m.name; // its ✕ already says it's a computer
        const label = `<span ${api.nap(m.id)}>${m.id === api.room.host ? '👑 ' : ''}${esc(name)}${m.id === api.me && !tight ? ' (you)' : ''}</span>`;
        return `<div class="km-tp ${m.id === api.me ? 'me' : ''}" ${host ? `data-move="${m.id}" role="button"` : ''}>${label}${m.bot && host ? `<button class="x" data-rm="${m.id}" aria-label="Remove ${esc(m.name)}">✕</button>` : where !== 'tv' ? api.outBtn(m) : ''}</div>`;
      }).join('')}
      ${where !== 'tv' && team.has(api.me) && team.get(api.me) !== i ? `<button class="join" data-team="${i}">Join ${esc(t.name)}</button>` : ''}</div>`;
    return `<div class="km-teams ${v.teams.length > 2 ? 'three' : ''}" style="--n:${v.teams.length}">${v.teams.map(col).join('')}</div>`;
  }
  function lobbyNotes() {
    if (!v || v.phase !== 'lobby') return '';
    const people = api.members().filter((m) => m.seat >= 0), sizes = v.teams.map((_, i) => v.pick.filter(([, t]) => t === i).length);
    const base = Math.min(...v.hands), notes = [];
    v.hands.forEach((n, i) => { if (n > base && sizes[i]) notes.push(`${v.teams[i].name} is short of players, so each of them holds ${n} cards instead of ${base}.`); });
    const goal = `First to ${rows(v.goal)} wins.${api.isHost && people.length > 1 ? ' Tap a name to move them to another team.' : ''}`;
    return `${notes.map((n) => `<div class="km-note">${esc(n)}</div>`).join('')}<div class="km-note dim">${goal}</div>
      <div class="km-row"><button class="btn ghost" data-act="help">❓ How to play</button>${api.isHost && people.length > 2 ? '<button class="btn ghost" data-act="mix">🔀 Shuffle teams</button>' : ''}</div>`;
  }

  function openHelp() {
    if (help) return;
    help = document.createElement('div');
    help.className = 'km-help';
    const li = (cls, ic, text) => `<li><i class="${cls}">${ic}</i><span>${text}</span></li>`, face = (card) => `${RANKS[rankOf(card)]}${icon(SUITS[suitOf(card)])}`;
    help.innerHTML = `<div class="in" role="dialog" aria-label="How to play"><h3>Get five chips in a row</h3><ul>
      ${li('r', face(6), '<b>Play a card</b> and put your chip on a matching square. Every card is on the board twice. You get a new card automatically.')}
      ${li('free', 'FREE', '<b>Corners are free</b> for every team, so a row into a corner only needs four chips.')}
      ${li('r', face(10), '<b>Red Jacks are wild:</b> put a chip on any empty square.')}
      ${li('k', face(23), '<b>Black Jacks remove</b> one enemy chip. A finished row is safe.')}
      ${li('dead', face(47), '<b>Card crossed out?</b> Both its squares are covered. Swap it for a new one, once a turn.')}
      ${li('', '🏆', `<b>First to ${v && v.goal ? rows(v.goal) : '2 rows of five'} wins,</b> up, down, across or diagonal. If the board fills up, the most rows wins, then the most fours in a row.`)}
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
    if (q('kmTv').contains(e.target)) { mod.panelClick(e); return; } // the host moves people between teams on the shared screen
    const c = e.target.closest('.km-card');
    if (c && playing()) pick(Number(c.dataset.i));
  });

  root.__km = () => ({ v, sel, aim, busy: !!busy }); // test hook (read-only)

  const mod = {
    update(nv, prev) {
      const hadCard = picked();
      v = nv;
      clearTimeout(busy); busy = 0;
      if (!v.board) { sel = aim = -1; render(); return; }
      const same = !!prev && prev.game === v.game && !!prev.board;
      const moved = same && !!v.last && (!prev.last || prev.last.n !== v.last.n);
      if (!same) { sel = aim = -1; newCard = -1; noticed = false; } // (nothing is new at the start of a game)
      else if (v.hand) {
        // keep the card you picked, unless it has just been played or swapped
        if (moved && v.last.seat === v.seat) { sel = aim = -1; newCard = v.fresh; noticed = v.last.kind === 'pass'; } else if (picked() !== hadCard) sel = aim = -1;
        if (moved && v.last.seat !== v.seat) newCard = -1;
        if (aim >= 0 && !squaresFor(picked()).includes(aim)) aim = -1; // someone took that square first
      }
      if (moved) {
        const l = v.last;
        if (l.made) { api.sound('perfect'); shout(l.team, l.made); } else api.sound({ place: 'drop', wild: 'drop', remove: 'bad', swap: 'tap' }[l.kind]);
        if (l.kind === 'remove' && l.from === v.team) api.vibrate([40, 40, 40]);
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
    // for the chat: whose turn, a colour per person, and where their name is. Bubbles stay in the box: never over the board
    myTurn: () => myTurn(),
    colorOf(id) {
      if (!v) return null;
      const m = api.members().find((x) => x.id === id), p = m && v.board && v.players.find((x) => x.seat === m.seat), pick = v.pick && v.pick.find(([x]) => x === id);
      const team = p ? p.team : pick ? pick[1] : -1;
      return v.teams[team] ? v.teams[team].color : null;
    },
    nameTag(id) {
      if (isScreen() && v && v.phase === 'lobby') return { el: q('kmTv').querySelector(`[data-nap="${id}"]`), box: q('kmTv') };
      return playing() || (v && v.board) ? { el: q('kmQueue').querySelector(`[data-nap="${id}"]`), box: q('kmTop') } : null;
    },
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
  return mod;
});
