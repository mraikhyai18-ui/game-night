'use strict';
// Shilla (شلّة): the rope with everybody's places, the shared cards and your own two. Without a hand, made big, it's the TV view.
GN.register('shilla', (root, api) => {
  // cards as the host numbers them: suit * 13 + rank, from 2 up to the Ace; 52 is the spare Jack
  const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'], NAMES = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King', 'Ace'];
  const SUITS = ['heart', 'spade', 'diamond', 'club'], KINDS = ['High card', 'Pair', 'Two pairs', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
  const rankOf = (c) => (c === 52 ? 9 : c % 13), suitOf = (c) => (c === 52 ? -1 : Math.floor(c / 13));
  const ROUNDS = ['Surface', 'Reef', 'Deep water', 'Seabed'];
  const COLORS = ['#ffb020', '#ff7d92', '#4ade80', '#c39bff', '#ffe04a', '#ff9d66', '#5ed3ff', '#ff9ddb'];
  root.innerHTML = `
    <style>
      .sl { --rh:44px; position:absolute; inset:0; display:flex; flex-direction:column; overflow:hidden auto; font-family:Fredoka, system-ui, sans-serif; color:#fff; isolation:isolate; }
      .sl svg { display:block; } :where(.sl) button { font:inherit; color:inherit; touch-action:manipulation; }
      /* the sea gets darker as the crew goes deeper */
      .sl-sea { position:absolute; inset:0; z-index:-1; overflow:hidden; background:linear-gradient(#1c93a8, #15729e 30%, #114f8a 58%, #0f356e 80%, #0a1f4c) 0 0 / 100% 340%; transition:background-position 1.6s cubic-bezier(.4,0,.2,1); }
      .sl-sea.d1 { background-position:0 34%; } .sl-sea.d2 { background-position:0 67%; } .sl-sea.d3 { background-position:0 100%; }
      .sl-sea .rays { position:absolute; inset:-10% -20% 20%; background:repeating-linear-gradient(104deg, rgba(255,255,255,.13) 0 26px, transparent 26px 84px, rgba(255,255,255,.07) 84px 98px, transparent 98px 170px); -webkit-mask:linear-gradient(#000, transparent 85%); mask:linear-gradient(#000, transparent 85%); transition:opacity 1.6s; }
      .sl-sea.d1 .rays { opacity:.55; } .sl-sea.d2 .rays { opacity:.2; } .sl-sea.d3 .rays { opacity:0; }
      .sl-sea .floor { position:absolute; left:0; right:0; bottom:0; height:min(24%, 190px); transform:translateY(105%); transition:transform 1.6s cubic-bezier(.3,.9,.4,1); } .sl-sea.d3 .floor { transform:none; } .sl-sea .floor > svg { position:absolute; bottom:0; height:100%; aspect-ratio:72/90; } .sl-sea .floor > .sand { left:0; width:100%; aspect-ratio:auto; height:46%; }
      .sl-sea .swim { position:absolute; left:0; fill:#8fe9f4; opacity:.26; animation:slswim 26s linear infinite; } .sl-sea .swim.b { animation:slswimb 38s linear infinite; }
      @keyframes slswim { from { transform:translateX(105vw); } to { transform:translateX(-140px); } } @keyframes slswimb { from { transform:translateX(-160px) scaleX(-1); } to { transform:translateX(105vw) scaleX(-1); } }
      .sl-sea .bub { position:absolute; bottom:-20px; border-radius:50%; border:1.5px solid rgba(255,255,255,.5); background:rgba(255,255,255,.13); animation:slbub linear infinite; }
      @keyframes slbub { to { transform:translate(14px, -110vh); } }

      .sl-top { flex:none; display:flex; align-items:center; gap:9px; padding:7px 9px 4px; }
      .sl-track { display:flex; align-items:center; gap:3px; padding:3px 7px; height:34px; border-radius:12px; background:rgba(6,12,38,.42); border:2px solid var(--ink); }
      .sl-track i { width:22px; height:22px; } .sl-track i.no { border-radius:50%; border:2px dashed rgba(255,255,255,.45); transform:scale(.82); } .sl-track.bad i.no { border-radius:4px 50% 4px 4px; }
      .sl-track svg { width:22px; height:22px; } .sl-track .new svg { animation:slpop .7s cubic-bezier(.3,1.7,.5,1) .5s backwards; }
      @keyframes slpop { from { transform:scale(0) rotate(-60deg); } }
      .sl-now { flex:1; min-width:0; text-align:center; line-height:1.12; } .sl-now b { display:block; font-size:16px; font-weight:700; } .sl-now small { font-size:12px; color:#d5ecf7; }
      .sl-q { flex:none; width:36px; height:34px; border-radius:12px; border:2px solid var(--ink); background:var(--panel-2); font-weight:700; font-size:17px; box-shadow:0 3px 0 var(--ink), var(--rim); cursor:pointer; }

      .sl-info { flex:none; display:flex; flex-direction:column; gap:5px; padding:0 9px; }
      .sl-note { display:flex; align-items:center; gap:8px; padding:5px 6px 5px 10px; border-radius:12px; border:2px solid var(--ink); background:#ffe3a1; color:var(--dark); font-size:12.5px; line-height:1.22; box-shadow:0 2px 0 var(--ink); }
      .sl-note span { flex:1; min-width:0; } .sl-note b { font-weight:700; } .sl-note em, .sl-note i { font-style:normal; } .sl-note em { margin-left:.35em; } .sl-note b::after { content:'.'; } .sl-note.good { background:#b9f5d8; } .sl-note.off { opacity:.75; }
      .sl-note .btn { flex:none; min-height:32px; padding:3px 13px; font-size:14px; border-radius:11px; box-shadow:0 3px 0 var(--ink); }

      /* real playing cards */
      .sl-c { --w:52px; position:relative; flex:none; width:var(--w); height:calc(var(--w) * 1.4); border-radius:calc(var(--w) * .15); border:2px solid var(--ink); background:#fff; color:#17121f; box-shadow:0 3px 0 var(--ink); overflow:hidden; padding:0; }
      .sl-c.r { color:#d0112b; } .sl-c b { position:absolute; left:9%; top:5%; font-size:calc(var(--w) * .46); line-height:1; font-weight:700; letter-spacing:-.05em; } .sl-c svg { position:absolute; right:9%; bottom:7%; width:calc(var(--w) * .5); height:calc(var(--w) * .5); fill:currentColor; }
      .sl-c.spare em { position:absolute; left:0; right:0; bottom:0; background:#ffd23f; color:var(--dark); font-style:normal; font-weight:700; text-align:center; font-size:calc(var(--w) * .25); line-height:1.5; }
      .sl-c.back { background:repeating-radial-gradient(circle at 50% 115%, #1b6f9c 0 5px, #2a93bd 5px 10px); border-color:var(--ink); } .sl-c.back::after { content:''; position:absolute; inset:8%; border-radius:inherit; border:1.5px solid rgba(255,255,255,.45); }
      .sl-c.gone { background:rgba(6,12,38,.3); border:2px dashed rgba(255,255,255,.35); box-shadow:none; }
      .sl-c.flip { animation:slflip .5s cubic-bezier(.3,1.3,.5,1) backwards; } @keyframes slflip { from { transform:rotateY(90deg) translateY(-8px); } }
      .sl-c.dim { filter:brightness(.62); } .sl-c.hot { box-shadow:0 0 0 2.5px #ffd23f, 0 3px 0 2.5px var(--ink); z-index:1; }
      .sl-table { flex:none; display:flex; justify-content:center; gap:7px; padding:8px 8px 7px; } .sl-table .sl-c { --w:min(54px, 14.5vw); }

      /* the rope, from the boat down to the anchor */
      .sl-rope { flex:1 0 auto; position:relative; padding:0 9px 4px; display:flex; flex-direction:column; gap:4px; }
      .sl-rope::before { content:''; position:absolute; left:28px; top:20px; bottom:16px; width:7px; border-radius:4px; background:repeating-linear-gradient(152deg, #f4dcab 0 5px, #cfa765 5px 9px); border:2px solid var(--ink); box-sizing:content-box; margin-left:-2px; }
      .sl-boat { position:relative; display:flex; align-items:center; gap:7px; height:40px; padding-left:62px; font-size:12.5px; line-height:1.15; } .sl-boat > svg { position:absolute; left:0; top:-7px; width:62px; height:42px; }
      .sl-boat .on { display:flex; align-items:center; gap:5px; min-width:0; overflow:hidden; } .sl-boat small { color:#d5ecf7; font-size:12.5px; } .sl-boat .faces { gap:0; flex:none; } .sl-boat .faces .sl-who { padding:0; border:0; background:none; gap:0; margin-right:3px; } .sl-boat .faces .sl-av { width:26px; height:26px; } .sl-boat .sl-who { padding:2px 8px 2px 3px; background:rgba(6,12,38,.42); border-radius:999px; border:2px solid var(--ink); }
      .sl-end { margin-left:auto; flex:none; color:#d5ecf7; font-size:12px; }
      .sl-row { position:relative; display:flex; align-items:center; gap:7px; width:100%; height:var(--rh); padding:0 8px 0 3px; border:0; background:none; text-align:left; cursor:pointer; }
      .sl-row .bg { position:absolute; inset:1px 0 1px 21px; border-radius:13px; border:2px dashed rgba(255,255,255,.42); background:rgba(6,12,38,.2); z-index:-1; }
      .sl-row.in .bg { border:2px solid var(--ink); background:var(--panel); box-shadow:0 3px 0 var(--ink), var(--rim); } .sl-row.me .bg { background:#fff; } .sl-row.me { color:var(--dark); }
      .sl-row.can .bg { border-color:#9ff5d2; background:rgba(15,213,140,.22); }
      .sl-chip { position:relative; z-index:1; flex:none; display:grid; place-items:center; width:calc(min(var(--rh), 48px) - 5px); height:calc(min(var(--rh), 48px) - 5px); border-radius:50%; border:2.5px solid var(--ink); font-style:normal; font-weight:700; font-size:calc(min(var(--rh), 46px) * .45); color:var(--dark); background:var(--c); box-shadow:inset 0 0 0 2.5px rgba(255,255,255,.55), 0 2px 0 var(--ink); }
      .r0 { --c:#c9fff2; } .r1 { --c:#4fe0e0; } .r2 { --c:#56a8ff; } .r3 { --c:#b295ff; }
      .sl-chip > svg { position:absolute; left:-14%; top:-16%; width:46%; height:52%; }
      .sl-row .free { color:#d5ecf7; font-size:13.5px; font-weight:600; }
      .sl-who { display:flex; align-items:center; gap:6px; min-width:0; font-weight:700; font-size:15px; } .sl-row .sl-who { flex:1; }
      .sl-av { flex:none; display:grid; place-items:center; width:23px; height:23px; border-radius:50%; border:2px solid var(--ink); background:var(--who); color:var(--dark); font-style:normal; font-weight:700; font-size:12.5px; }
      .sl-who .tx { min-width:0; line-height:1.12; } .sl-who .nm { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .sl-who small { display:block; font-size:12px; font-weight:600; opacity:.82; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .sl-old { flex:none; display:flex; gap:3px; } .sl-old i { display:grid; place-items:center; width:21px; height:21px; border-radius:50%; border:2px solid var(--ink); background:var(--c); color:var(--dark); font-style:normal; font-weight:700; font-size:12px; } .sl-old i.hid { background:rgba(120,140,170,.5); }
      .sl-ok { flex:none; width:22px; height:22px; border-radius:50%; display:grid; place-items:center; border:2px solid var(--ink); background:#0fd58c; } .sl-ok svg { width:13px; height:13px; fill:none; stroke:var(--dark); stroke-width:4.5; stroke-linecap:round; stroke-linejoin:round; } .sl-ok.no { background:none; border-color:transparent; }
      .sl-ok.x { background:#ff5d73; }
      .sl-row .cs { flex:none; display:flex; gap:3px; } .sl-row .sl-c { --w:calc((var(--rh) - 9px) / 1.4); border-width:1.5px; box-shadow:none; } .sl-row .sl-c b { font-size:calc(var(--w) * .58); } .sl-row .sl-c svg { width:calc(var(--w) * .52); height:calc(var(--w) * .52); }
      .sl-row .sl-c.hot { box-shadow:0 0 0 2px #ffd23f; }
      .sl-row.turn .bg { background:#ffd23f; } .sl-row.turn { color:var(--dark); } .sl-row.low .bg { background:#ff8a9a; } .sl-row.low { color:var(--dark); } .sl-row.high .bg { background:#ffd23f; } .sl-row.high { color:var(--dark); }
      .sl-anchor { position:absolute; left:20px; bottom:-9px; width:24px; height:28px; z-index:0; } .sl-boat .ch { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }

      .sl-side { flex:none; margin:5px 7px max(7px, env(safe-area-inset-bottom)); padding:8px 9px; border-radius:18px; background:rgba(8,14,44,.72); box-shadow:0 0 0 2px var(--ink); }
      .sl-my { display:flex; gap:11px; align-items:center; } .sl-hand { flex:none; display:flex; gap:5px; } .sl-hand .sl-c { --w:62px; } .sl-hand.three .sl-c { --w:50px; }
      .sl-hand button.sl-c { cursor:pointer; box-shadow:0 0 0 2.5px #0fd58c, 0 5px 0 1px var(--ink); animation:slnudge .7s ease-in-out infinite alternate; } .sl-hand button.sl-c.on { transform:translateY(-6px); background:#d8ffec; animation:none; } @keyframes slnudge { to { transform:translateY(-3px); } }
      .sl-my .tx { flex:1; min-width:0; } .sl-my .tx b { display:block; font-size:17px; font-weight:700; line-height:1.15; } .sl-my .tx p { margin:2px 0 0; font-size:13.5px; line-height:1.25; color:#dcecf8; }
      .sl-my .btn { min-height:40px; padding:5px 14px; font-size:15px; margin-top:6px; } .sl-go { background:#0fd58c !important; color:var(--dark) !important; } .sl-two { display:flex; gap:7px; }
      .sl-seen { margin-top:4px; font-size:12.5px; line-height:1.3; color:#ffe3a1; } .sl-seen .sl-c { --w:19px; display:inline-block; vertical-align:middle; margin-right:3px; border-width:1.5px; box-shadow:none; } .sl-seen .sl-c b { font-size:12px; } .sl-seen .sl-c svg { width:10px; height:10px; }
      .sl-say { text-align:center; } .sl-say h3 { margin:0; font-size:22px; line-height:1.15; } .sl-say p { margin:3px 0 8px; font-size:14px; line-height:1.3; color:#dcecf8; } .sl-say .go { display:flex; gap:9px; } .sl-say .go .btn { flex:1; min-height:44px; padding:6px 12px; }
      .sl-pick { display:grid; gap:5px; margin-top:7px; } .sl-pick.ranks { grid-template-columns:repeat(7, 1fr); } .sl-pick.kinds { grid-template-columns:repeat(3, 1fr); }
      .sl-pick button { position:relative; min-height:38px; padding:2px; border-radius:11px; border:2px solid var(--ink); background:#fff; color:var(--dark); font-weight:700; font-size:16px; box-shadow:0 3px 0 var(--ink); cursor:pointer; line-height:1.05; } .sl-pick.kinds button { font-size:13px; } .sl-pick button.on { background:#ffd23f; } .sl-pick button:disabled { opacity:.8; cursor:default; }
      .sl-pick .by { position:absolute; right:-3px; top:-7px; display:flex; } .sl-pick .by .sl-av { width:18px; height:18px; font-size:10px; margin-left:-7px; }

      .sl-bang { position:absolute; left:50%; top:40%; z-index:9; pointer-events:none; width:min(76vw, 60vh, 460px); transform:translate(-50%,-50%); text-align:center; animation:slbang 2.6s ease-out forwards; }
      .sl-bang svg { width:100%; height:auto; aspect-ratio:var(--ar); filter:drop-shadow(0 8px 0 rgba(8,5,26,.55)); } .sl-bang b { display:inline-block; margin-top:-6%; position:relative; padding:4px 20px 6px; border-radius:18px; border:3px solid var(--ink); background:#fff; color:var(--dark); font-size:clamp(24px, 7vw, 44px); font-weight:700; line-height:1.1; box-shadow:0 6px 0 var(--ink); transform:rotate(-3deg); }
      @keyframes slbang { 0% { transform:translate(-50%,-30%) scale(.3); opacity:0; } 12% { transform:translate(-50%,-50%) scale(1.1); opacity:1; } 20%, 82% { transform:translate(-50%,-50%); opacity:1; } 100% { transform:translate(-50%,-62%) scale(.95); opacity:0; } }
      .sl-bang.shark { animation-name:slshark; } .sl-bang.shark b { background:#ff5d73; } @keyframes slshark { 0% { transform:translate(120%,-50%); } 26% { transform:translate(-50%,-50%); } 34% { transform:translate(-50%,-50%) rotate(-5deg) scale(1.08); } 42%, 78% { transform:translate(-50%,-50%); } 100% { transform:translate(-240%,-50%); } }

      .sl-over { position:fixed; inset:0; z-index:30; background:rgba(5,3,15,.72); display:grid; place-items:center; padding:14px; overflow:auto; }
      .sl-over .in { width:100%; max-width:430px; background:var(--panel); border:2.5px solid var(--ink); border-radius:24px; box-shadow:0 6px 0 var(--ink), var(--rim); padding:17px; color:#fff; }
      .sl-over h3 { margin:0 0 9px; font-size:22px; line-height:1.15; } .sl-over p { margin:0 0 10px; font-size:14.5px; line-height:1.35; } .sl-over h4 { margin:11px 0 6px; font-size:15px; }
      .sl-over ul { list-style:none; margin:0 0 13px; padding:0; display:grid; gap:10px; } .sl-over li { display:flex; gap:11px; align-items:center; font-size:14.5px; line-height:1.32; } .sl-over li > svg, .sl-over li > .sl-chip { flex:none; width:38px; height:38px; } .sl-over li > .sl-chip { --rh:40px; } .sl-over li > .two { flex:none; display:flex; width:38px; } .sl-over li .two .sl-c { --w:24px; } .sl-over li .two .sl-c + .sl-c { margin-left:-9px; }
      .sl-over .row { display:flex; gap:9px; margin-top:12px; } .sl-over .row .btn { flex:1; min-height:46px; padding:7px 10px; }
      .sl-over .hands li { gap:9px; font-size:14px; justify-content:space-between; } .sl-over .hands { gap:7px; } .sl-over .hands span { flex:1; } .sl-over .hands .cs { display:flex; gap:2px; } .sl-over .hands .sl-c { --w:25px; border-width:1.5px; box-shadow:none; } .sl-over .hands .sl-c.dim { filter:none; opacity:.4; }
      .sl-over .pick { display:flex; flex-wrap:wrap; gap:8px; } .sl-over .pick .sl-c { --w:58px; cursor:pointer; } .sl-over .pick .sl-c.on { box-shadow:0 0 0 3px #0fd58c, 0 5px 0 2px var(--ink); } .sl-over .pick .btn { min-height:42px; padding:5px 13px; } .sl-over .pick .btn.on { background:#ffd23f; color:var(--dark); }
      #panel .sl-lv { color:var(--muted); font-size:14px; line-height:1.35; margin:9px 2px 0; text-align:left; } .sl-helpb { margin-top:12px; }
      .sl-tv { position:absolute; inset:0; overflow:auto; background:var(--bg); z-index:11; } body.sl-on #toast { bottom:calc(140px + env(safe-area-inset-bottom)); } body.sl-on.tv #toast { bottom:24px; }

      /* crowded: notes shrink to their name (tap to read), and cards get smaller */
      .sl.tight .sl-info { flex-direction:row; flex-wrap:wrap; } .sl.tight .sl-note { padding:3px 5px 3px 10px; min-height:28px; } .sl.tight .sl-note em, .sl.tight .sl-note i { display:none; } .sl.tight .sl-note b::after { content:'?'; display:inline-grid; place-items:center; width:16px; height:16px; margin-left:6px; border-radius:50%; background:rgba(8,5,26,.8); color:#fff; font-size:11px; line-height:1; vertical-align:1px; } .sl.tight .sl-note .btn { min-height:27px; padding:1px 10px; font-size:13px; }
      .sl.tight .sl-table { padding:6px 6px 5px; } .sl.tight .sl-table .sl-c { --w:42px; } .sl.tight .sl-hand .sl-c { --w:54px; } .sl.tight .sl-hand.three .sl-c { --w:44px; } .sl.tight .sl-boat { height:32px; } .sl.tight .sl-rope { gap:3px; }
      .sl.tight .sl-who { font-size:clamp(12.5px, calc(var(--rh) * .38), 15px); } .sl.tight .sl-who small { font-size:clamp(10.5px, calc(var(--rh) * .3), 12px); line-height:1.05; } .sl.tight .sl-av { width:calc(var(--rh) * .62); height:calc(var(--rh) * .62); max-width:23px; max-height:23px; font-size:11px; }
      /* small phones */
      @media (orientation:portrait) and (max-height:520px) { .sl-top { padding:4px 7px 2px; } .sl-now b { font-size:14.5px; } .sl-now small { font-size:11.5px; } .sl-track, .sl-q { height:29px; } .sl-track i, .sl-track svg { width:18px; height:18px; } .sl-table { padding:4px 6px 4px; gap:5px; } .sl-table .sl-c { --w:38px; } .sl-boat { height:31px; padding-left:50px; } .sl-boat > svg { width:50px; height:33px; top:-4px; } .sl-rope { gap:2px; } .sl-note { font-size:11.5px; padding:3px 5px 3px 8px; } .sl-side { margin:4px 5px 5px; padding:5px 7px 6px; border-radius:14px; } .sl-hand .sl-c { --w:50px; } .sl-hand.three .sl-c { --w:40px; } .sl-my { gap:8px; } .sl-my .tx b { font-size:15px; } .sl-my .tx p { font-size:12.5px; margin-top:1px; } .sl-my .btn { min-height:34px; padding:3px 11px; font-size:14px; margin-top:4px; } .sl-pick button { min-height:31px; } .sl-say h3 { font-size:19px; } .sl-say p { font-size:13px; margin:1px 0 5px; } .sl-say .go .btn { min-height:38px; } }
      @media (orientation:portrait) and (max-height:520px) { .sl.tight .sl-table { padding:4px 6px 3px; } .sl.tight .sl-table .sl-c { --w:33px; } .sl.tight .sl-hand .sl-c { --w:46px; } .sl.tight .sl-hand.three .sl-c { --w:38px; } .sl.tight .sl-boat { height:27px; padding-left:44px; } .sl.tight .sl-boat > svg { width:43px; height:29px; } .sl.tight .sl-note { min-height:25px; padding:2px 4px 2px 8px; font-size:12px; } .sl.tight .sl-note .btn { min-height:23px; } .sl.tight .sl-rope { gap:2px; } .sl.tight .sl-pick button { min-height:27px; } .sl.tight .sl-pick { gap:4px; margin-top:4px; } .sl.tight .sl-say h3 { font-size:16px; } .sl.tight .sl-say.ask p { display:none; } .sl.tight .sl-pick .by .sl-av { width:14px; height:14px; font-size:8.5px; } }
      /* rows too low for two lines: the name and the hand share one */
      .sl.slim .sl-who .tx { display:flex; align-items:baseline; gap:7px; } .sl.slim .sl-who .nm { flex:0 1 auto; } .sl.slim .sl-who small { flex:1 1 40%; font-size:11.5px; }
      @media (max-width:350px) { .sl-old i { width:18px; height:18px; font-size:11px; } .sl-old { gap:2px; } .sl-who { font-size:14px; } .sl-end { display:none; } }

      /* sideways phones, laptops and TVs: the rope on the left, the cards on the right */
      .sl.wide { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1fr); grid-template-rows:auto auto auto minmax(0, 1fr); column-gap:8px; overflow:hidden; }
      .sl.wide .sl-rope { grid-column:1; grid-row:1 / 5; padding:12px 4px 12px 9px; overflow:hidden auto; justify-content:flex-start; } .sl.wide .sl-rope::before { top:34px; bottom:24px; } .sl.wide .sl-top { grid-column:2; grid-row:1; } .sl.wide .sl-info { grid-column:2; grid-row:2; } .sl.wide .sl-table { grid-column:2; grid-row:3; } .sl.wide .sl-side { grid-column:2; grid-row:4; align-self:end; margin:4px 8px 7px 0; }
      .sl.wide .sl-table .sl-c { --w:min(46px, 7vw); } @media (max-height:420px) { .sl.wide .sl-hand .sl-c { --w:48px; } .sl.wide .sl-table { padding:4px 6px; } .sl.wide .sl-boat { height:30px; padding-left:50px; } .sl.wide .sl-boat > svg { width:50px; height:33px; top:-4px; } .sl.wide .sl-rope { gap:2px; padding-top:8px; } }
      @media (max-height:420px) { .sl.wide.tight .sl-top { padding:5px 7px 3px 0; } .sl.wide.tight .sl-track, .sl.wide.tight .sl-q { height:30px; } .sl.wide.tight .sl-info { padding:0 7px 0 0; } .sl.wide.tight .sl-table { padding:4px 0 0; } .sl.wide.tight .sl-table .sl-c { --w:31px; } .sl.wide.tight .sl-hand .sl-c { --w:44px; } .sl.wide.tight .sl-hand.three .sl-c { --w:38px; } .sl.wide.tight .sl-side { margin:3px 7px 5px 0; padding:6px 8px; } .sl.wide.tight .sl-my .btn { min-height:32px; padding:2px 13px; margin-top:4px; } .sl.wide.tight .sl-my .tx p { font-size:12.5px; } .sl.wide.tight .sl-seen { margin-top:1px; font-size:11.5px; line-height:1.1; } .sl.wide.tight .sl-seen .sl-c { --w:14px; } .sl.wide.tight .sl-seen .sl-c b { font-size:9px; } .sl.wide.tight .sl-seen .sl-c svg { width:7px; height:7px; } .sl.wide.tight .sl-say h3 { font-size:16px; } .sl.wide.tight .sl-say p { font-size:12.5px; margin:1px 0 4px; } .sl.wide.tight .sl-pick { gap:4px; margin-top:3px; } .sl.wide.tight .sl-pick button { min-height:26px; } .sl.wide.tight .sl-pick .by .sl-av { width:14px; height:14px; font-size:8.5px; } .sl.wide.tight .sl-say.ask p { display:none; } .sl.wide.tight .sl-say .go .btn { min-height:34px; } }
      @media (max-height:300px) { .sl.wide.tight .sl-now small { white-space:nowrap; font-size:11px; } .sl.wide.tight .sl-track { padding:2px 5px; gap:2px; } .sl.wide.tight .sl-table .sl-c { --w:25px; } .sl.wide.tight .sl-hand .sl-c { --w:36px; } .sl.wide.tight .sl-hand.three .sl-c { --w:32px; } }
      @media (min-width:900px) and (min-height:560px) {
        .sl.wide { grid-template-columns:minmax(0, 1.12fr) minmax(0, 1fr); column-gap:2vw; padding:0 1.4vw; } .sl.wide .sl-rope { padding:4vh 0 4vh 6px; gap:.9vh; } .sl.wide .sl-rope::before { left:42px; top:9vh; bottom:6vh; width:9px; }
        .sl.wide .sl-boat { height:9vh; padding-left:clamp(110px, 17vh, 190px); font-size:clamp(15px, 2.1vh, 24px); } .sl.wide .sl-boat > svg { width:clamp(104px, 16vh, 180px); height:auto; aspect-ratio:132/84; top:-1vh; } .sl.wide .sl-boat small, .sl.wide .sl-end { font-size:clamp(14px, 2vh, 22px); }
        .sl.wide .sl-row { gap:12px; padding-left:calc(47px - var(--rh) / 2); padding-right:14px; } .sl.wide .sl-row .bg { left:48px; border-radius:18px; } .sl.wide .sl-chip { width:calc(var(--rh) - 7px); height:calc(var(--rh) - 7px); font-size:calc(var(--rh) * .46); }
        .sl.wide .sl-who { font-size:calc(var(--rh) * .4); gap:10px; } .sl.wide .sl-who small { font-size:calc(var(--rh) * .27); } .sl.wide .sl-av { width:calc(var(--rh) * .56); height:calc(var(--rh) * .56); font-size:calc(var(--rh) * .3); } .sl.wide .sl-old { gap:5px; } .sl.wide .sl-old i { width:calc(var(--rh) * .5); height:calc(var(--rh) * .5); font-size:calc(var(--rh) * .28); } .sl.wide .sl-ok { width:calc(var(--rh) * .48); height:calc(var(--rh) * .48); } .sl.wide .sl-ok svg { width:60%; height:60%; } .sl.wide .sl-row .free { font-size:calc(var(--rh) * .32); }
        .sl.wide .sl-boat .on { flex-wrap:wrap; gap:.7vh; } .sl.wide .sl-boat .sl-who { font-size:clamp(15px, 2.7vh, 30px); gap:.6vw; padding:.4vh 1.1vw .4vh .5vh; } .sl.wide .sl-boat .sl-av { width:4.6vh; height:4.6vh; font-size:2.5vh; } .sl.wide .sl-boat .faces .sl-who { padding:0; } .sl.wide .sl-boat .many .sl-who { font-size:clamp(13px, 2vh, 23px); padding:.1vh .8vw .1vh .3vh; } .sl.wide .sl-boat .many .sl-av { width:3.2vh; height:3.2vh; font-size:1.8vh; }
        .sl.wide .sl-anchor { left:22px; bottom:0; width:48px; height:56px; }
        .sl.wide .sl-top { padding:3vh 0 1vh; gap:14px; } .sl.wide .sl-track { height:clamp(44px, 6.6vh, 72px); padding:4px 12px; gap:7px; border-radius:18px; } .sl.wide .sl-track i, .sl.wide .sl-track svg { width:clamp(30px, 4.6vh, 50px); height:clamp(30px, 4.6vh, 50px); } .sl.wide .sl-now b { font-size:clamp(22px, 3.4vh, 38px); } .sl.wide .sl-now small { font-size:clamp(15px, 2.1vh, 24px); } .sl.wide .sl-q { width:46px; height:46px; }
        .sl.wide .sl-info { gap:1vh; padding:0; } .sl.wide .sl-note { font-size:clamp(15px, 2.1vh, 24px); padding:1vh 1vw; border-radius:16px; } .sl.wide .sl-table { gap:1vw; padding:2.4vh 0; } .sl.wide .sl-table .sl-c { --w:min(7.4vw, 14.5vh); border-width:3px; box-shadow:0 6px 0 var(--ink); }
        .sl.wide .sl-side { align-self:center; margin:0 0 3vh; padding:2.4vh 1.6vw; border-radius:26px; } .sl.wide .sl-hand .sl-c { --w:104px; border-width:3px; } .sl.wide .sl-hand.three .sl-c { --w:84px; } .sl.wide .sl-my { gap:22px; } .sl.wide .sl-my .tx b { font-size:28px; } .sl.wide .sl-my .tx p { font-size:19px; } .sl.wide .sl-my .btn { min-height:52px; font-size:19px; padding:8px 26px; } .sl.wide .sl-say h3 { font-size:clamp(28px, 4.6vh, 56px); } .sl.wide .sl-say p { font-size:clamp(18px, 2.6vh, 30px); margin:6px 0 14px; } .sl.wide .sl-pick button { min-height:52px; font-size:22px; } .sl.wide .sl-pick.kinds button { font-size:18px; } .sl.wide .sl-pick .by .sl-av { width:26px; height:26px; font-size:14px; }
      }
      @media (orientation:portrait) and (min-width:600px) { body.tv .sl { zoom:1.5; } } /* (a tablet held upright) */
      body.tv .sl-q { display:none; } body.tv .sl-row { cursor:default; } body.tv .sl-row.can .bg { border-color:rgba(255,255,255,.42); background:rgba(6,12,38,.2); }
      @media (prefers-reduced-motion: reduce) { .sl *, .sl-bang { animation-duration:.01s !important; animation-iteration-count:1 !important; transition-duration:.01s !important; } .sl-sea .swim, .sl-sea .bub { display:none; } .sl-bang { animation:none !important; } }
    </style>
    <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><radialGradient id="sl-pg" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#eef1ff"/><stop offset=".78" stop-color="#c5cdf0"/><stop offset="1" stop-color="#9aa6d8"/></radialGradient>
<symbol id="sl-dhow" viewBox="0 0 132 84"><g stroke="#08051a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
  <path d="M62 60V5" fill="none" stroke-width="4.5"/><path d="M98 58V22" fill="none" stroke-width="4"/>
  <path d="M59 7C45 19 28 34 17 53c14-3 29-4 42-3z" fill="#fff4d8"/><path d="M59 7C52 13 44 20 37 27l5 5-3 6 6 3-2 7 7-1 1 3 8 0z" fill="#e8344e" stroke-width="2.4"/>
  <path d="M95 24c-9 8-16 16-20 27 6-2 13-2 20-1z" fill="#fff4d8"/>
  <path d="M5 53c20 7 80 9 122-4-2 16-13 28-29 30H36C20 77 9 66 5 53z" fill="#c4742c"/><path d="M12 64c25 7 74 8 109-1" fill="none" stroke="#ffd98a" stroke-width="3.4"/><path d="M5 53c20 7 80 9 122-4" fill="none"/>
  <path d="M62 5l13 4-13 5z" fill="#ffd23f" stroke-width="2.4"/></g></symbol>
<symbol id="sl-oyster" viewBox="0 0 96 84"><g stroke="#08051a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
  <path d="M12 47C3 30 10 12 25 9c5-7 16-8 23-4 7-4 18-3 23 4 15 3 22 21 13 38z" fill="#ff9dbb"/><path d="M27 43c-6-11-6-21-1-32M41 43c-3-13-2-25 2-36M55 43c3-13 2-25-2-36M69 43c6-11 6-21 1-32" fill="none" stroke="#d9527f" stroke-width="2.6"/>
  <path d="M8 49c13-9 67-9 80 0 0 18-18 31-40 31S8 67 8 49z" fill="#ff7ba3"/><path d="M14 50c14-6 54-6 68 0-2 11-16 18-34 18S16 61 14 50z" fill="#ffd9e6"/></g>
  <circle cx="48" cy="47" r="15.5" fill="url(#sl-pg)" stroke="#08051a" stroke-width="3"/><ellipse cx="42.5" cy="41" rx="4.6" ry="3.4" fill="#fff" transform="rotate(-30 42.5 41)"/></symbol>
<symbol id="sl-pearl" viewBox="0 0 32 32"><circle cx="16" cy="16" r="13.5" fill="url(#sl-pg)" stroke="#08051a" stroke-width="2.6"/><ellipse cx="11.4" cy="10.8" rx="4" ry="2.9" fill="#fff" transform="rotate(-32 11.4 10.8)"/></symbol>
<symbol id="sl-fin" viewBox="0 0 34 32"><path d="M3 25C6 14 14 5 27 3c-4 6-4 14 1 22z" fill="#9db0cf" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round"/><path d="M10 21c2-6 6-10 11-13" fill="none" stroke="#dfe8f7" stroke-width="2.2" stroke-linecap="round"/><path d="M2 28c4-3 6 2 10 0s6 2 10 0 6 2 10-1" fill="none" stroke="#7ce4f2" stroke-width="3" stroke-linecap="round"/></symbol>
<symbol id="sl-shark" viewBox="0 0 184 92"><g stroke="#08051a" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
  <path d="M84 25C88 12 97 4 110 2c-4 9-3 17 3 26z" fill="#6f86ad"/><path d="M88 66c2 12 10 20 22 23-3-8-3-15 1-24z" fill="#5b7198"/>
  <path d="M5 45C26 22 66 15 104 24c18 4 32 11 44 17 8-13 18-21 32-25-6 13-8 23-6 33 0 9 3 17 9 27-15-3-26-9-34-20-26 12-66 21-104 10C30 62 15 55 5 45z" fill="#849cc4"/>
  <path d="M9 47c16 9 55 16 100 11-24 13-56 13-76 4-10-4-18-9-24-15z" fill="#eaf1fb" stroke-width="2.6"/><path d="M15 50l5 6 4-4 4 6 5-4 4 6 5-5 4 5 5-4" fill="#fff" stroke-width="2.2"/>
  <path d="M62 33c-3 5-3 10 0 15M69 32c-3 5-3 11 0 17M76 32c-3 5-3 11 0 17" fill="none" stroke-width="2.4"/></g><circle cx="37" cy="37" r="5.4" fill="#fff" stroke="#08051a" stroke-width="2.6"/><circle cx="35.6" cy="37.6" r="2.3" fill="#08051a"/><path d="M29 29l13 3" stroke="#08051a" stroke-width="3.4" stroke-linecap="round"/></symbol>
<symbol id="sl-fish" viewBox="0 0 60 34"><path d="M40 17l15-12c2 8 2 16 0 24z"/><path d="M3 17C12 4 32 2 43 17 32 32 12 30 3 17z"/><circle cx="13" cy="14.5" r="2.3" fill="#08051a" opacity=".55"/></symbol>
<symbol id="sl-turtle" viewBox="0 0 80 52"><path d="M58 18c10-6 18-2 18 4s-9 9-18 5zM20 14C12 4 4 2 2 6s8 14 16 15zM18 34c-8 4-14 10-11 13s13-2 18-8zM48 38c3 7 9 12 13 10s1-10-5-14zM48 12c2-7 8-11 12-9s2 9-3 13z"/><ellipse cx="38" cy="25" rx="23" ry="16"/></symbol>
<symbol id="sl-anchor" viewBox="0 0 40 46"><g fill="none" stroke="#08051a" stroke-width="9" stroke-linecap="round"><path d="M20 12v28M11 19h18"/><path d="M5 27c1 9 7 14 15 14s14-5 15-14"/><circle cx="20" cy="7.5" r="3.8"/></g><g fill="none" stroke="#ffd98a" stroke-width="4" stroke-linecap="round"><path d="M20 12v28M11 19h18"/><path d="M5 27c1 9 7 14 15 14s14-5 15-14"/><circle cx="20" cy="7.5" r="3.8"/></g></symbol>
<symbol id="sl-coral" viewBox="0 0 72 90"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M36 84V34M36 62 16 46V28M36 54l20-14V20M16 40 7 32M56 34l9-7" stroke="#08051a" stroke-width="17"/><path d="M36 84V34M36 62 16 46V28M36 54l20-14V20M16 40 7 32M56 34l9-7" stroke="currentColor" stroke-width="11"/></g></symbol>
<symbol id="sl-weed" viewBox="0 0 72 90"><g fill="none" stroke-linecap="round"><path d="M24 86c-16-19 15-28 0-50s9-20 2-32M48 86c13-17-13-25 0-45s-6-14-2-24" stroke="#08051a" stroke-width="14"/><path d="M24 86c-16-19 15-28 0-50s9-20 2-32M48 86c13-17-13-25 0-45s-6-14-2-24" stroke="#2fd6a0" stroke-width="8"/></g></symbol>
<symbol id="sl-bag" viewBox="0 0 40 40"><path d="M13 10C5 18 3 27 6 32c3 5 25 5 28 0 3-5 1-14-7-22z" fill="#d79a4e" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round"/><path d="M12 10h16M15 4h10l-3 6h-4z" fill="#d79a4e" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/></symbol>
<symbol id="sl-s0" viewBox="0 0 24 24"><path d="M12 21.6C4.4 15.7 1.4 12.3 1.4 8.3c0-3.2 2.5-5.7 5.6-5.7 2.1 0 3.9 1.1 5 2.9 1.1-1.8 2.9-2.9 5-2.9 3.1 0 5.6 2.5 5.6 5.7 0 4-3 7.4-10.6 13.3z"/></symbol>
<symbol id="sl-s1" viewBox="0 0 24 24"><path d="M12 1.2c3.9 5.2 10.1 8.2 10.1 13.2 0 2.8-2.1 4.8-4.7 4.8-1.7 0-3.1-.8-4-2.1.3 2.4 1.2 4.2 3 5.7H7.6c1.8-1.5 2.7-3.3 3-5.7-.9 1.3-2.3 2.1-4 2.1-2.6 0-4.7-2-4.7-4.8C1.9 9.4 8.1 6.4 12 1.2z"/></symbol>
<symbol id="sl-s2" viewBox="0 0 24 24"><path d="M12 .8c2.4 4.2 5.2 7.9 8.6 11.2-3.4 3.3-6.2 7-8.6 11.2C9.6 19 6.8 15.3 3.4 12 6.8 8.7 9.6 5 12 .8z"/></symbol>
<symbol id="sl-s3" viewBox="0 0 24 24"><circle cx="12" cy="6.5" r="5.2"/><circle cx="6.3" cy="14" r="5.2"/><circle cx="17.7" cy="14" r="5.2"/><path d="M9.8 9.500h4.400v5h-4.400zM11 13h2c.2 4.2 1.1 7.3 3.4 9.800H7.600C9.9 20.3 10.8 17.2 11 13z"/></symbol></defs></svg>
    <div class="sl" id="sl">
      <div class="sl-sea" id="slSea"><i class="rays"></i><svg class="swim" style="top:36%;width:46px;height:26px" viewBox="0 0 60 34"><use href="#sl-fish"/></svg><svg class="swim" style="top:44%;width:30px;height:17px;animation-delay:-14s" viewBox="0 0 60 34"><use href="#sl-fish"/></svg><svg class="swim b" style="top:66%;width:74px;height:48px;animation-delay:-20s" viewBox="0 0 80 52"><use href="#sl-turtle"/></svg>
        ${[[8, 12, 13, 0], [27, 7, 17, -6], [58, 10, 15, -9], [79, 15, 19, -3], [92, 8, 14, -11]].map(([x, s, t, d]) => `<i class="bub" style="left:${x}%;width:${s}px;height:${s}px;animation-duration:${t}s;animation-delay:${d}s"></i>`).join('')}
        <div class="floor"><svg style="left:5%" viewBox="0 0 72 90"><use href="#sl-coral" color="#ff7ba3"/></svg><svg style="left:19%;height:70%" viewBox="0 0 72 90"><use href="#sl-weed"/></svg><svg style="right:6%;height:88%" viewBox="0 0 72 90"><use href="#sl-coral" color="#ffb35c"/></svg><svg style="right:21%;height:76%" viewBox="0 0 72 90"><use href="#sl-weed"/></svg><svg class="sand" viewBox="0 0 400 42" preserveAspectRatio="none"><path d="M0 18C50 4 92 10 140 16s90 4 132-6 88-8 128 4v30H0z" fill="#b99c63"/><path d="M0 28c60-12 130-6 190-4s130 0 210-8v28H0z" fill="#d9bb7f"/></svg></div></div>
      <div class="sl-top" id="slTop"></div>
      <div class="sl-info" id="slInfo"></div>
      <div class="sl-table" id="slTable"></div>
      <div class="sl-rope" id="slRope"></div>
      <div class="sl-side" id="slSide"></div>
    </div>
    <div class="sl-tv" id="slTv" style="display:none"></div>`;
  const q = (id) => root.querySelector('#' + id);
  const esc = api.esc, sl = q('sl'), rope = q('slRope'), side = q('slSide');
  const pic = (n) => `<svg aria-hidden="true"><use href="#sl-${n}"/></svg>`;
  const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5.500 5.500L20 6.500"/></svg>', CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.500 5.500l13 13M18.500 5.500l-13 13"/></svg>';
  const isScreen = () => document.body.classList.contains('tv');
  document.body.classList.add('sl-on');

  const cardWords = (c) => (c === 52 ? 'spare Jack' : `${NAMES[rankOf(c)]} of ${SUITS[suitOf(c)]}s`);
  // a playing card; `tag` and `more` make it a button
  const card = (c, cls = '', tag = 'span', more = '') => `<${tag} class="sl-c ${c === 52 ? 'spare' : suitOf(c) % 2 ? 'k' : 'r'} ${cls}" ${more} aria-label="${cardWords(c)}"><b>${RANKS[rankOf(c)]}</b>${c === 52 ? '<em>spare</em>' : pic('s' + suitOf(c))}</${tag}>`;

  let v = null, over = null, bang = null, bangTimer = 0, airEnd = 0, airTimer = 0;
  let picked = -1;    // the card about to be passed on or dropped
  let ask = {};       // what's been chosen so far in the helper sheet
  const drawn = {};   // what each part of the screen last showed, so it's only rebuilt when it changes

  const lobby = GN.screenLobby(api, {
    logo: 'SHILLA', arabic: 'شلّة', tagline: 'One crew. No talking about your cards. Three pearls to win.', rerender: () => render(),
    theme: { ink: '#0a1f4c', shadow: '#08051a', accent: '#0f7fa8', soft: '#cfeaf5', mute: '#46627e', logo2: '#ffe3a1', faint: '#6d8aa5' },
  });

  // ---------- what's what ----------
  const count = () => v.players.length;
  const at = (seat) => v.players.find((p) => p.seat === seat);
  const me = () => (v && v.hand ? at(v.seat) : null);
  const nameOf = (seat, start) => (v.seat === seat ? (start ? 'You' : 'you') : esc(plain((at(seat) || { name: 'Someone' }).name)));
  const small = (made) => esc(made.replace(/^(Pair|Two|Three|Straight|Flush|Full|Four|Royal)/, (x) => x.toLowerCase()));
  const plain = (name) => String(name).replace(/^🤖\s*/, '');
  const colour = (seat) => COLORS[Math.max(0, v.players.findIndex((p) => p.seat === seat)) % COLORS.length];
  const av = (p) => `<i class="sl-av" style="--who:${colour(p.seat)}">${p.ai ? '🤖' : esc(plain(p.name).slice(0, 1).toUpperCase())}</i>`;
  const list = (seats) => { const n = seats.map((s) => nameOf(s)); return n.length > 3 ? `${n.length} divers` : n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0]; };
  const placing = () => v.phase === 'round';
  const busyWith = () => (v.helper && v.helper.step) || null; // cards are changing hands
  const rounds = () => [0, 1, 2, 3].filter((r) => !v.skip.includes(r));

  function put(id, el, html) { if (drawn[id] === html) return false; drawn[id] = html; el.innerHTML = html; return true; }

  // ---------- drawing ----------
  function drawTop(news) {
    const slot = (n, max, ic, fresh) => Array.from({ length: max }, (_, i) => (i < n ? `<i class="${fresh && i === n - 1 ? 'new' : ''}">${pic(ic)}</i>` : '<i class="no"></i>')).join('');
    const steps = rounds(), k = steps.indexOf(v.round) + 1;
    const sub = v.phase === 'look' ? 'Have a good look' : placing() ? `Round ${k} of ${steps.length}${v.air ? ' · <span id="slAir"></span>' : ''}` : v.phase === 'show' || v.phase === 'guess' ? 'Cards up!' : v.phase === 'over' ? (v.won ? 'You did it!' : 'Game over') : v.good ? 'A pearl!' : 'A shark!';
    put('top', q('slTop'), `<div class="sl-track" role="img" aria-label="${v.pearls} of ${v.goal} pearls">${slot(v.pearls, v.goal, 'pearl', news === 'pearl')}</div>
      <div class="sl-now"><b>${placing() ? ROUNDS[v.round] : `Dive ${v.dive}`}</b><small>${sub}</small></div>
      <div class="sl-track bad" role="img" aria-label="${v.sharks} of ${v.limit} sharks">${slot(v.sharks, v.limit, 'fin', news === 'shark')}</div><button class="sl-q" data-act="help" aria-label="How to play">?</button>`);
    drawAir();
  }
  function drawAir() {
    clearInterval(airTimer);
    const el = root.querySelector('#slAir');
    if (!el || !v.air) return;
    const tick = () => { el.textContent = `${Math.max(0, Math.ceil((airEnd - Date.now()) / 1000))} s of air`; };
    tick(); airTimer = setInterval(tick, 250);
  }

  function drawInfo() {
    const h = v.helper, done = v.phase === 'result' || v.phase === 'over';
    const line = (cls, name, text, more = '') => `<div class="sl-note ${cls}" data-act="notes"><span><b>${cls ? '<i>Helper: </i>' : ''}${esc(name)}</b><em>${text}</em></span>${more}</div>`;
    let html = v.twists.filter((t) => v.phase !== 'guess' || !['card', 'hand'].includes(t.id)).map((t) => line('', `${t.name}${v.stay.includes(t.id) ? ' (all game)' : ''}`, esc(t.text))).join('');
    if (h && !done) {
      const can = placing() && !h.used && !h.offer && me() && h.id !== 'mix';
      const was = h.used && h.id !== 'mix' ? { whisper: `${nameOf(h.by, true)} showed ${nameOf(h.to)} a card.`, fresh: `${nameOf(h.by, true)} took it.`, jack: `${nameOf(h.by, true)} took it.`, charm: `${nameOf(h.by, true)} ${h.by === v.seat ? 'have' : 'has'} it.` }[h.id] || 'Used.' : '';
      html += line(`good ${h.used ? 'off' : ''}`, h.name, was || esc(h.text), can ? '<button class="btn sl-go" data-act="helper">Use it</button>' : '');
    }
    put('info', q('slInfo'), html);
  }

  function drawTable(fresh) {
    const n = v.board.length, turn = turning(), five = turn ? turn.five : null;
    put('table', q('slTable'), Array.from({ length: 5 }, (_, i) => (i < n ? card(v.board[i], `${i >= fresh ? 'flip' : ''} ${five ? (five.includes(v.board[i]) ? 'hot' : 'dim') : ''}`, 'span', i >= fresh ? `style="animation-delay:${(i - fresh) * 0.16}s"` : '') : '<span class="sl-c back"></span>')).join(''));
  }
  // while the cards are being shown: the diver whose turn it is
  const turning = () => (v.phase === 'show' && v.last.kind === 'shown' ? at(v.last.seat) : null);

  function drawRope() {
    const n = count(), r = v.round, turn = turning(), t = v.trouble, mine = me();
    const waiting = v.players.filter((p) => !p.places[r]);
    const open = placing() && !!mine && !busyWith();
    const old = (p) => (rounds().filter((k) => k < r || !placing()).slice(0, placing() ? 4 : 3).map((k) => (p.places[k] ? `<i class="r${k}">${p.places[k]}</i>` : k < r ? '<i class="hid">?</i>' : '')).join(''));
    const row = (place) => {
      const p = v.players.find((x) => x.places[r] === place), fixed = (v.fixed || []).includes(place), chip = `<i class="sl-chip r${r}">${place}${fixed ? '<svg viewBox="0 0 40 46" aria-hidden="true"><use href="#sl-anchor"/></svg>' : ''}</i>`;
      const isMe = !!p && !!mine && p.seat === v.seat;
      const edge = place === 1 ? 'Weakest hand' : place === n ? 'Strongest hand' : 'Free';
      if (!p) return `<button class="sl-row ${open ? 'can' : ''}" data-place="${place}" ${open ? '' : 'disabled'} aria-label="Place ${place}, free"><i class="bg"></i>${chip}<span class="free">${edge}</span></button>`;
      const seen = (v.sees || []).filter((s) => s.seat === p.seat), low = t && t.low === p.seat, high = t && t.high === p.seat;
      const under = p.cards ? p.made : [p.note, p.charm ? 'Lucky charm' : ''].filter(Boolean).join(' · ') || (place === 1 ? 'Weakest hand' : place === n ? 'Strongest hand' : '');
      const cards = p.cards ? `<span class="cs">${p.cards.map((c) => card(c, p.five.includes(c) ? 'hot' : '')).join('')}</span>` : seen.length ? `<span class="cs">${seen.map((s) => card(s.card)).join('')}</span>` : '';
      const mark = p.cards ? `<i class="sl-ok ${p.wrong ? 'x' : ''}">${p.wrong ? CROSS : TICK}</i>` : `<i class="sl-ok ${p.ok && placing() ? '' : 'no'}">${p.ok && placing() ? TICK : ''}</i>`;
      return `<button class="sl-row in ${isMe && !p.cards ? 'me' : ''} ${turn === p ? 'turn' : ''} ${low ? 'low' : ''} ${high ? 'high' : ''}" data-place="${place}" ${open && (!fixed || isMe) ? '' : 'disabled'} aria-label="Place ${place}, ${esc(p.name)}"><i class="bg"></i>${chip}
        <span class="sl-who" data-who="${p.seat}">${av(p)}<span class="tx"><span class="nm" ${api.napSeat(p.seat)}>${esc(plain(p.name))}${isMe ? ' (you)' : ''}</span>${under ? `<small>${esc(under)}</small>` : ''}</span></span>${cards}${p.cards ? '' : `<span class="sl-old">${old(p)}</span>`}${mark}</button>`;
    };
    const faces = waiting.length > (sl.clientWidth < 350 ? 2 : 3) && !isScreen(), label = (p) => (p.seat === v.seat ? 'You' : esc(plain(p.name)));
    const boat = waiting.length && placing() ? `<span class="on ${faces ? 'faces' : waiting.length > 3 ? 'many' : ''}">${waiting.map((p) => `<span class="sl-who" data-who="${p.seat}" title="${esc(p.name)}">${av(p)}<span class="nm" ${api.napSeat(p.seat)}>${faces ? '' : label(p)}</span></span>`).join('')}</span>${faces ? '<small class="ch">choosing…</small>' : ''}` : `<small>${placing() ? 'Everyone has a place' : v.phase === 'show' || v.phase === 'guess' ? 'No hand may be weaker than the last' : ''}</small>`;
    const before = new Map([...rope.querySelectorAll('[data-who]')].map((e) => [e.dataset.who, e.getBoundingClientRect()]));
    if (!put('rope', rope, `<div class="sl-boat">${pic('dhow')}${boat}</div>${Array.from({ length: n }, (_, i) => row(i + 1)).join('')}<svg class="sl-anchor" aria-hidden="true"><use href="#sl-anchor"/></svg>`)) return;
    // names glide from where they were to where they are now
    if (!placing() || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const e of rope.querySelectorAll('[data-who]')) {
      const a = before.get(e.dataset.who), b = e.getBoundingClientRect();
      if (a && (Math.abs(a.top - b.top) > 3 || Math.abs(a.left - b.left) > 12)) e.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.3,1.2,.5,1)' });
    }
  }

  const btn = (act, label, cls = 'primary') => `<button class="btn ${cls}" data-act="${act}">${label}</button>`;
  // what to do now: a title and a line of help (both HTML), and buttons
  function status() {
    const p = me(), n = count(), r = v.round, all = v.players, step = busyWith(), h = v.helper, o = h && h.offer;
    const skip = v.idle && api.isHost ? btn('go', 'Go on without them', '') : '';
    if (v.phase === 'look') return p && !p.ok ? ['Remember these two', 'They\'re about to be mixed up with everybody\'s and dealt again.', btn('ok', 'Got them', 'sl-go')] : ['Shake the bag', `Waiting for ${list(all.filter((x) => !x.ok).map((x) => x.seat))}.`, skip];
    if (step) {
      if (step.kind === 'pass') {
        const next = p && all[(all.indexOf(p) + 1) % n];
        if (p && v.passing === undefined) return [picked >= 0 ? 'Pass this one on?' : 'Pass on a card', `Pick one for ${nameOf(next.seat)}.`, picked >= 0 ? btn('give', 'Pass it on', 'sl-go') : ''];
        return ['Passing cards', `Waiting for ${list(all.filter((x) => !step.done.includes(x.seat)).map((x) => x.seat))}.`, skip];
      }
      if (p && step.seat === v.seat) return [picked >= 0 ? 'Drop this one?' : 'Drop a card', 'You have one too many. Pick the one to lose.', picked >= 0 ? btn('give', 'Drop it', 'sl-go') : ''];
      return ['Fresh card', `${nameOf(step.seat, true)} is choosing which card to drop.`, skip];
    }
    if (o && p) {
      const who = nameOf(o.seat, true), mineToo = o.seat === v.seat;
      const what = { whisper: `${who} would secretly show ${nameOf(o.to)} one card.`, shout: `${who} would tell everyone what kind of hand it is so far.`, pictures: 'Everyone\'s number of pictures would be shown.', fresh: `${who} would take an extra card, then drop one.`, sum: 'Everyone\'s own cards would be added up and shown.', pass: 'Everyone would pass one card on.', ask: `${who} would show how many ${NAMES[o.rank]}s they hold.`, jack: `${who} would trade a card for the spare Jack.`, charm: `${who} would win every tie against the same kind of hand.` }[h.id];
      if (mineToo) return [`${esc(h.name)}?`, 'Waiting for the others to agree.', btn('no', 'Never mind', '')];
      if (!o.yes.includes(v.seat)) return [`${esc(h.name)}?`, what, `<span class="sl-two">${btn('yes', 'OK', 'sl-go')}${btn('no', 'Not yet', '')}</span>`];
      return [`${esc(h.name)}?`, `Waiting for the others to agree. ${what}`, ''];
    }
    const none = all.filter((x) => !x.places[r]).map((x) => x.seat), away = none.filter((s) => api.awaySeat(s));
    const title = p ? esc(v.made) : `Round ${rounds().indexOf(r) + 1} of ${rounds().length}`;
    if (none.length) {
      if (p && !p.places[r]) return [title, r === rounds()[0] ? `Take a place: 1 if it's the weakest hand, ${n} if it's the strongest.` : 'Better or worse than before? Take a place.', ''];
      return [title, none.length === away.length ? `${list(away)} ${away.length > 1 ? 'are' : 'is'} away. The computer picks if they're not back soon.` : `Waiting for ${list(none)} to take a place.`, skip];
    }
    const not = all.filter((x) => !x.ok).map((x) => x.seat);
    if (p && !p.ok) return [title, 'Everyone has a place. Happy with this order?', btn('ok', `I'm happy${n - not.length ? ` (${n - not.length}/${n})` : ''}`, 'sl-go')];
    return [title, not.length ? `Waiting for ${list(not)} to agree.` : 'Everyone agrees.', skip];
  }

  function whatWentWrong() {
    const g = v.guess;
    if (v.good) return g ? `Right order, and the guess was right: ${g.kind === 'card' ? `there's ${/^[8A]/.test(RANKS[g.answer]) ? 'an' : 'a'} ${NAMES[g.answer]}` : KINDS[g.answer].toLowerCase()}.` : 'Not one hand was weaker than the one before it.';
    if (!v.trouble) return g ? `The order was right, but the guess wasn't: ${nameOf(g.seat)} ${g.seat === v.seat ? 'have' : 'has'} ${g.kind === 'card' ? `no ${NAMES[g.answer]}` : `${small(at(g.seat).made)}, not ${KINDS[g.answer].toLowerCase()}`}.` : '';
    const hi = at(v.trouble.high), lo = at(v.trouble.low), r = v.round;
    return `${nameOf(hi.seat, true)} at ${hi.places[r]} (${small(hi.made)}) ${hi.seat === v.seat ? 'have' : 'has'} a better hand than ${nameOf(lo.seat)} at ${lo.places[r]} (${small(lo.made)}).`;
  }
  function guessHtml() {
    const g = v.guess, mine = !!me() && g.seat !== v.seat, opts = g.kind === 'card' ? RANKS : KINDS;
    const by = (i) => v.players.filter((p) => g.picks[p.seat] === i).map(av).join('');
    if (me() && !mine) return `<div class="sl-say"><h3>They're guessing your ${g.kind === 'card' ? 'cards' : 'hand'}</h3><p>Not a word!</p></div>`;
    const vals = v.players.filter((p) => p.seat !== g.seat && !p.ai).map((p) => g.picks[p.seat]).filter((x) => x !== undefined), split = new Set(vals).size > 1;
    return `<div class="sl-say ask"><h3>${g.kind === 'card' ? `Name a card ${nameOf(g.seat)} has` : `What does ${nameOf(g.seat)} have?`}</h3><p>${split ? 'You have to agree: all tap the same one.' : 'Talk it over, then all tap the same one.'}</p>
      <div class="sl-pick ${g.kind === 'card' ? 'ranks' : 'kinds'}">${opts.map((x, i) => `<button data-guess="${i}" class="${me() && g.picks[v.seat] === i ? 'on' : ''}" ${mine ? '' : 'disabled'}>${x}<span class="by">${by(i)}</span></button>`).join('')}</div>${v.idle && api.isHost ? `<div class="go" style="margin-top:8px">${btn('go', 'Go on without them', '')}</div>` : ''}</div>`;
  }
  function sideHtml() {
    const p = me();
    if (v.phase === 'guess') return guessHtml();
    if (v.phase === 'show') {
      const t = turning();
      return `<div class="sl-say"><h3>${t ? `${nameOf(t.seat, true)}: ${esc(t.made)}` : 'Cards on the table!'}</h3><p>${t ? (t.wrong ? 'That\'s weaker than one before it…' : t.places[3] === 1 ? 'Now nobody after may have less.' : 'Good: at least as strong as the one before.') : 'Starting with place 1, the weakest.'}</p></div>`;
    }
    if (v.phase === 'result') {
      const not = v.players.filter((x) => !x.ok && !x.ai).map((x) => x.seat);
      return `<div class="sl-say"><h3>${v.good ? 'You found a pearl!' : 'A shark got there first'}</h3><p>${whatWentWrong()}</p>${p && !p.ok ? `<div class="go">${btn('ok', `Next dive${not.length > 1 ? ` (${v.players.filter((x) => !x.ai).length - not.length}/${v.players.filter((x) => !x.ai).length})` : ''}`, 'sl-go')}</div>` : `<p>Waiting for ${not.length ? list(not) : 'the others'}…</p>${v.idle && api.isHost ? `<div class="go">${btn('go', 'Go on without them', '')}</div>` : ''}`}${lobby.strip()}</div>`;
    }
    if (v.phase === 'over') {
      return `<div class="sl-say"><h3>${v.won ? '🏆 The crew wins!' : 'The sharks win this time'}</h3><p>${whatWentWrong()} ${v.won ? `Three pearls in ${v.dive} dives.` : `You found ${v.pearls || 'no'} pearl${v.pearls === 1 ? '' : 's'}.`}</p>
        ${api.isHost ? `<div class="go">${btn('lobby', 'Level & crew', 'ghost')}${btn('start', 'Play again')}</div>` : isScreen() ? '' : `<p>Waiting for ${esc(api.hostName)} to start another…</p>`}${lobby.strip()}</div>`;
    }
    const [title, sub, buttons] = status();
    if (!p) return `<div class="sl-say"><h3>${title}</h3><p>${isScreen() && !busyWith() && v.players.every((x) => !x.places[v.round]) ? 'Take a place on your phone.' : sub}</p>${isScreen() ? (buttons ? `<div class="go">${buttons}</div>` : '') : `${buttons}<p>You're watching. You're in from the next dive if there's a free seat.</p>`}</div>`;
    const step = busyWith(), choose = step && (step.kind === 'pass' ? v.passing === undefined : step.seat === v.seat);
    const hand = v.hand.map((c) => (choose ? card(c, picked === c ? 'on' : '', 'button', `data-give="${c}"`) : card(c, v.passing === c ? 'dim' : dealt ? 'flip' : ''))).join('');
    return `<div class="sl-my"><div class="sl-hand ${v.hand.length > 2 ? 'three' : ''}">${hand}</div><div class="tx"><b>${title}</b><p>${sub}</p>${buttons}
      ${v.had ? `<div class="sl-seen">Before the mix: ${v.had.map((c) => card(c)).join('')}</div>` : ''}</div></div>`;
  }
  let dealt = false;

  function render(news = {}) {
    const tv = q('slTv'), onTvLobby = isScreen() && (!v || v.phase === 'lobby');
    tv.style.display = onTvLobby ? '' : 'none';
    if (onTvLobby) { lobby.draw(tv); return; }
    lobby.mark(tv, false);
    if (!v || !v.players) return;
    dealt = !!news.dealt;
    q('slSea').className = `sl-sea d${v.phase === 'look' ? 0 : v.round}`;
    drawTop(news.end); drawInfo(); drawTable(news.board === undefined ? 5 : news.board); drawRope(); put('side', side, sideHtml());
    fit();
  }

  // the rows of the rope share whatever room is left; if that isn't enough, the rest gets smaller
  let fitKey = '';
  function fit() {
    const W = sl.clientWidth, H = sl.clientHeight;
    if (!W || !H || !v || !v.players) return;
    const wide = W > H, n = count(), big = W >= 900 && H >= 560, tall = (...ids) => ids.reduce((a, id) => a + q(id).offsetHeight, 0);
    sl.classList.toggle('wide', wide);
    const rowsFit = () => { const cs = getComputedStyle(rope), boat = rope.firstElementChild ? rope.firstElementChild.offsetHeight : 40; return (H - (wide ? 0 : tall('slTop', 'slInfo', 'slTable') + Math.max(side.offsetHeight, 100) + 13) - boat - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - (parseFloat(cs.rowGap) || 0) * n) / n; };
    sl.classList.remove('tight');
    let rh = rowsFit();
    if (!big && (wide ? tall('slTop', 'slInfo', 'slTable') + side.offsetHeight + 12 > H : rh < 41)) { sl.classList.add('tight'); rh = rowsFit(); }
    const key = `${Math.floor(Math.max(28, Math.min(big ? 124 : 56, rh)))}`;
    if (key !== fitKey) { fitKey = key; sl.style.setProperty('--rh', `${key}px`); }
    sl.classList.toggle('slim', !big && key < 34);
  }
  const ro = new ResizeObserver(() => fit());
  ro.observe(sl);

  function shout(good) {
    clearTimeout(bangTimer);
    if (bang) bang.remove();
    bang = document.createElement('div');
    bang.className = `sl-bang ${good ? '' : 'shark'}`;
    bang.style.setProperty('--ar', good ? '96 / 84' : '184 / 92');
    bang.innerHTML = `${good ? '<svg viewBox="0 0 96 84"><use href="#sl-oyster"/></svg><b>A pearl!</b>' : '<svg viewBox="0 0 184 92"><use href="#sl-shark"/></svg><b>Shark!</b>'}`;
    sl.append(bang);
    bangTimer = setTimeout(() => { if (bang) { bang.remove(); bang = null; } }, 2650);
  }

  // ---------- sheets ----------
  function sheet(html, onClick) {
    closeSheet();
    over = document.createElement('div');
    over.className = 'sl-over';
    over.innerHTML = `<div class="in" role="dialog">${html}</div>`;
    over.addEventListener('click', (e) => { if (e.target === over || e.target.closest('[data-x]')) closeSheet(); else if (onClick) onClick(e); });
    root.append(over);
  }
  function closeSheet() { if (over) { over.remove(); over = null; } }
  function openHelp(hands) {
    const li = (ic, text) => `<li>${ic}<span>${text}</span></li>`, two = `<span class="two">${card(12 + 13)}${card(10)}</span>`, chipIc = (n, r) => `<i class="sl-chip r${r}">${n}</i>`;
    const ex = [[8, [31, 30, 29, 28, 27], 5], [7, [8, 21, 34, 47, 11], 4], [6, [10, 23, 36, 5, 18], 5], [5, [51, 47, 44, 41, 40], 5], [4, [6, 18, 30, 42, 2], 5], [3, [5, 18, 31, 50, 0], 3], [2, [11, 24, 2, 15, 33], 4], [1, [9, 22, 6, 17, 26], 2], [0, [12, 21, 30, 16, 39], 1]];
    sheet(hands ? `<h3>Which hand beats which</h3><p>Best at the top. Your hand is the best five of your own cards and the shared ones.</p><ul class="hands">${ex.map(([k, cs, n]) => `<li><span>${KINDS[k]}</span><i class="cs">${cs.map((c, i) => card(c, i < n ? '' : 'dim')).join('')}</i></li>`).join('')}</ul>
      <p>The same kind? Higher cards win. The Ace is the highest.</p><div class="row">${btn('how', 'How to play', 'ghost')}<button class="btn primary" data-x>Got it</button></div>`
      : `<h3>One crew, one rope</h3><ul>
      ${li(two, '<b>Two cards are yours,</b> the five in the middle are everybody\'s. Your hand is the best five of the seven.')}
      ${li('<svg viewBox="0 0 24 24" style="padding:4px"><path d="M4 4l16 16M9 5.200A4 4 0 0 1 16 8v4m-1.500 3.500A4 4 0 0 1 8 12V8M5 11v1a7 7 0 0 0 11 5.700M19 11v1a7 7 0 0 1-.6 2.900M12 19v3" fill="none" stroke="#fff" stroke-width="2.400" stroke-linecap="round"/></svg>', '<b>Never say or hint</b> what you\'re holding.')}
      ${li(chipIc(1, 0), '<b>Take a place on the rope instead:</b> 1 for the weakest hand, the deepest for the strongest. Is it taken? Take it anyway.')}
      ${li(chipIc(3, 2), '<b>Four rounds.</b> More cards are turned over each time, and everyone picks a place again. Earlier places stay by your name.')}
      ${li(pic('pearl'), '<b>Then the cards are shown,</b> from 1 down. If no hand is weaker than the one before it, you find a pearl. Three pearls win.')}
      ${li(pic('fin'), `<b>Wrong order?</b> A shark. ${v && v.limit === 2 ? 'Two' : 'Three'} of those and it's over.`)}
    </ul><div class="row">${btn('hands', 'Which hand wins?', 'ghost')}<button class="btn primary" data-x>Got it</button></div>`, (e) => { const a = e.target.closest('[data-act]'); if (a) openHelp(a.dataset.act === 'hands'); });
  }
  function openNotes() { // the twists and the helper in full
    const all = [...v.twists.map((t) => ['Twist', t]), ...(v.helper ? [['Helper', v.helper]] : [])];
    sheet(`<h3>This dive</h3>${all.map(([k, t]) => `<p><b>${k}: ${esc(t.name)}${v.stay.includes(t.id) ? ' (all game)' : ''}.</b> ${esc(t.text)}</p>`).join('')}<button class="btn primary block" data-x>Got it</button>`);
  }
  // choosing how to use the helper
  function openHelper() {
    const h = v && v.helper, p = me();
    if (!h || h.used || h.offer || !p || !placing()) return;
    ask = { need: { whisper: ['card', 'to'], jack: ['card'], ask: ['rank'] }[h.id] || [] };
    const lines = { shout: 'You\'d be the one who tells.', fresh: 'You\'d be the one who takes it.', charm: 'You\'d be the one who gets it.', pictures: 'It counts for everyone.', sum: 'It counts for everyone.', pass: 'Everyone passes to the next diver on the list.' };
    const others = v.players.filter((x) => x !== p);
    sheet(`<h3>${esc(h.name)}</h3><p>${esc(h.text)}${lines[h.id] ? ` ${lines[h.id]}` : ''}</p>
      ${ask.need.includes('card') ? `<h4>${h.id === 'jack' ? 'Which card would you trade?' : 'Which card?'}</h4><div class="pick">${v.hand.map((c) => card(c, '', 'button', `data-set-card="${c}"`)).join('')}</div>` : ''}
      ${ask.need.includes('to') ? `<h4>Who may see it?</h4><div class="pick">${others.map((x) => `<button class="btn" data-set-to="${x.seat}">${esc(plain(x.name))}</button>`).join('')}</div>` : ''}
      ${ask.need.includes('rank') ? `<h4>How many of what?</h4><div class="sl-pick ranks">${RANKS.map((x, i) => `<button data-set-rank="${i}">${x}</button>`).join('')}</div>` : ''}
      <div class="row"><button class="btn" data-x>Not now</button><button class="btn sl-go" data-use ${ask.need.length ? 'disabled' : ''}>Ask the crew</button></div>`, (e) => {
      for (const k of ask.need) {
        const b = e.target.closest(`[data-set-${k}]`);
        if (b) { ask[k] = Number(b.getAttribute(`data-set-${k}`)); over.querySelectorAll(`[data-set-${k}]`).forEach((x) => x.classList.toggle('on', x === b)); api.sound('tap'); }
      }
      over.querySelector('[data-use]').disabled = ask.need.some((k) => ask[k] === undefined);
      if (e.target.closest('[data-use]')) { api.send({ a: 'use', card: ask.card, to: ask.to, rank: ask.rank }); closeSheet(); }
    });
  }

  // ---------- taps ----------
  root.addEventListener('click', (e) => {
    if (over && over.contains(e.target)) return;
    const a = e.target.closest('[data-act]'), place = e.target.closest('[data-place]'), give = e.target.closest('[data-give]'), guess = e.target.closest('[data-guess]');
    if (a) {
      const act = a.dataset.act;
      if (act === 'help') openHelp();
      else if (act === 'notes') openNotes();
      else if (act === 'helper') openHelper();
      else if (act === 'give') { if (picked >= 0) api.send({ a: v.helper.step.kind === 'pass' ? 'pass' : 'drop', card: picked }); }
      else if (act === 'yes' || act === 'no') api.send({ a: 'agree', yes: act === 'yes' });
      else if (act === 'ok') api.send({ a: 'ok', n: v.last ? v.last.n : undefined });
      else if (['go', 'start', 'lobby'].includes(act)) api.send({ a: act });
      else { lobby.click(act); return; }
      api.sound('tap');
    } else if (give) { picked = picked === Number(give.dataset.give) ? -1 : Number(give.dataset.give); api.sound('tap'); render(); }
    else if (guess) { api.send({ a: 'guess', v: Number(guess.dataset.guess) }); api.sound('tap'); }
    else if (place && v && placing()) { const n = Number(place.dataset.place), own = me() && me().places[v.round] === n; api.send({ a: 'take', place: n, round: v.round, ...(own ? { back: true } : {}) }); api.sound('tap'); }
  });

  const LEVEL = { easy: '<b>Easy:</b> just the dives. Best for a first game.', normal: '<b>Normal:</b> a twist after every pearl, a helper after every shark.', hard: '<b>Hard:</b> like Normal, plus one twist that stays all game.', expert: '<b>Expert:</b> two twists every dive, no helpers, and the second shark ends it.' };
  root.__sl = () => ({ v, picked }); // test hook (read-only)

  return {
    update(nv, prev) {
      v = nv;
      if (v.air) airEnd = Date.now() + v.air * 1000;
      if (!v.players) { closeSheet(); render(); return; }
      const same = !!prev && !!prev.players && prev.game === v.game, news = {}, l = v.last, moved = same && l && (!prev.last || prev.last.n !== l.n);
      if (!same || prev.dive !== v.dive || (v.hand && prev.hand && prev.hand.join() !== v.hand.join())) { picked = -1; news.dealt = !!v.hand; }
      if (picked >= 0 && !(v.hand || []).includes(picked)) picked = -1;
      if (same && prev.dive === v.dive && v.board.length > prev.board.length) news.board = prev.board.length;
      if (over && (!v.helper || v.helper.used || v.helper.offer) && over.querySelector('[data-use]')) closeSheet();
      if (same && (prev.round !== v.round || prev.dive !== v.dive) && placing()) api.sound('splash');
      if (moved) {
        if (l.kind === 'take') { if (l.from === v.seat && v.hand) { api.sound('bad'); api.vibrate([50, 40, 50]); api.toast(`${plain(at(l.seat).name)} took place ${l.place} from you`); } else if (l.seat !== v.seat) api.sound('drop'); }
        if (l.kind === 'new') api.toast(`${l.seat === v.seat ? 'You get' : `${plain(at(l.seat).name)} gets`} new cards`);
        if (l.kind === 'air') api.toast('Out of air! Down you go');
        if (l.kind === 'no') api.toast(`${l.seat === v.seat ? 'You\'d' : `${plain(at(l.seat).name)} would`} rather wait`);
        if (l.kind === 'helper' && l.id === 'whisper' && v.helper.to === v.seat) api.toast(`Look: ${plain(at(l.seat).name)} showed you a card`);
        if (l.kind === 'passed' || l.kind === 'mixed') api.sound('splash');
        if (l.kind === 'offer' && l.seat !== v.seat) { api.sound('chat'); api.vibrate(40); }
        if (l.kind === 'shown') api.sound(at(l.seat).wrong ? 'bad' : 'hit');
        if (l.kind === 'pearl' || l.kind === 'shark') {
          news.end = l.kind; closeSheet(); shout(l.kind === 'pearl');
          const end = v.phase === 'over';
          api.sound(l.kind === 'pearl' ? 'perfect' : 'boom');
          if (end) setTimeout(() => api.sound(v && v.won ? 'win' : 'lose'), 900);
        }
      }
      if (same && v.phase === 'round' && v.hand && v.players.every((p) => p.places[v.round]) && !(prev.phase === 'round' && prev.round === v.round && prev.players.every((p) => p.places[v.round]))) api.vibrate(35);
      render(news);
    },
    room() { render(); },
    ownLobby: () => isScreen() && !!v && v.phase === 'lobby',
    panelExtra: () => (v && v.phase === 'lobby' ? `<button class="btn ghost block sl-helpb" data-act="help">❓ How to play</button><div class="sl-lv">${LEVEL[api.setting('level')] || ''}</div>` : ''),
    panelClick(e) { if (e.target.closest('[data-act="help"]')) { openHelp(); api.sound('tap'); } },
    myTurn: () => !!v && !!me() && placing() && !me().places[v.round],
    destroy() {
      ro.disconnect();
      clearTimeout(bangTimer); clearInterval(airTimer);
      document.body.classList.remove('sl-on');
      lobby.destroy();
    },
  };
});
