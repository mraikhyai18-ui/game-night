'use strict';
// Jibna (جبنة): the place in front of you, your dairy, and what everything would earn. On a TV: all four places at once.
GN.register('jibna', (root, api) => {
  const PLACES = ['souq', 'cafe', 'kashta', 'towns'], GOODS = ['milk', 'fruit', 'bricks', 'orders'];
  const NAME = { souq: 'Souq', cafe: 'Café', kashta: 'Kashta', towns: 'Towns', milk: 'milk', fruit: 'fruit', bricks: 'bricks', orders: 'orders' };
  const TYPE = ['Soft', 'Hard', 'Blue'];
  // where cheese goes, drawn on a sheet of 374 x 300. The souq: four stalls and three. Kashta: a grid. Towns: a map.
  const STALL = [[3, 4], [96, 4], [189, 4], [282, 4], [49, 152], [142, 152], [235, 152]];
  const ROOM = { 1: [[44, 84]], 2: [[24, 84], [64, 84]], 3: [[24, 65], [64, 65], [44, 107]] }; // spaces on a stall
  const SPOTS = [
    [[70, 98], [199, 66], [301, 52], [50, 238], [190, 166], [174, 274], [322, 104], [232, 272]],
    [[149, 48], [250, 26], [247, 73], [54, 181], [106, 266], [286, 152], [212, 224], [128, 146]],
    [[150, 100], [240, 119], [104, 192], [150, 222]],
  ];
  const TOWN_AT = [[68, 58], [199, 28], [317, 16], [52, 209], [196, 131], [262, 240]]; // name plates
  root.innerHTML = `
    <style>
      .jb { --u:1px; position:absolute; inset:0; display:flex; flex-direction:column; gap:5px; padding:6px 8px max(7px, env(safe-area-inset-bottom)); overflow:hidden auto; font-family:Fredoka, system-ui, sans-serif; color:#fff; background:radial-gradient(rgba(255,255,255,.06) 1.6px, transparent 1.7px) 0 0 / 22px 22px, linear-gradient(#3a2a63, #251a47); }
      .jb svg { display:block; } :where(.jb) button { font:inherit; color:inherit; touch-action:manipulation; padding:0; margin:0; border:0; background:none; cursor:pointer; } :where(.jb) button:disabled { cursor:default; }
      .jb i, .jb em, .jb-all i, .jb-over i, .jb-over em { font-style:normal; }

      /* everybody at the table */
      .jb-pls { flex:none; display:flex; gap:5px; } .jb-pl { position:relative; flex:1; min-width:0; display:flex; align-items:center; gap:5px; height:38px; padding:0 6px 0 4px !important; border:2px solid var(--ink) !important; border-radius:13px; background:var(--panel) !important; box-shadow:0 3px 0 var(--ink), var(--rim); text-align:left; }
      .jb-pl.me { background:#fff !important; color:var(--dark); } .jb-pl .bar { position:absolute; left:33px; right:8px; bottom:3px; height:4px; border-radius:2px; background:rgba(140,125,190,.45); overflow:hidden; } .jb-pl .bar i { display:block; height:100%; border-radius:2px; background:#ffb400; } .jb-dot { flex:none; display:grid; place-items:center; width:25px; height:25px; border-radius:50%; border:2px solid var(--ink); background:var(--who); color:var(--dark); font-weight:700; font-size:13px; }
      .jb-pl .tx { flex:1; min-width:0; line-height:1.08; padding-bottom:5px; overflow:hidden; } .jb-pl .nm { display:block; font-weight:700; font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .jb-pl small { display:block; font-size:11.5px; font-weight:600; opacity:.85; white-space:nowrap; }
      .jb-fin { position:absolute; right:-4px; top:-5px; width:18px; height:18px; border-radius:50%; border:2px solid var(--ink); background:#0fd58c; display:grid; place-items:center; } .jb-fin svg { width:10px; height:10px; fill:none; stroke:var(--dark); stroke-width:5; stroke-linecap:round; stroke-linejoin:round; }
      .jb-q { flex:none; width:36px; height:38px; border:2px solid var(--ink) !important; border-radius:13px; background:var(--panel-2) !important; font-weight:700 !important; font-size:17px !important; box-shadow:0 3px 0 var(--ink), var(--rim); }

      /* the four places: where you are, and who's where */
      .jb-tabs { flex:none; display:flex; gap:5px; } .jb-tab { position:relative; flex:1; display:flex; align-items:center; justify-content:center; gap:5px; height:38px; border-radius:13px; border:2px solid transparent !important; background:rgba(8,5,26,.34) !important; font-weight:700 !important; font-size:13.5px !important; color:#d9cff5 !important; }
      .jb-tab svg { width:25px; height:25px; flex:none; } .jb-tab.here { flex:1.25; background:#ffd23f !important; color:var(--dark) !important; border-color:var(--ink) !important; box-shadow:0 3px 0 var(--ink), inset 0 0 0 2px rgba(255,255,255,.35); } .jb-tab.look { outline:2.5px solid #fff; outline-offset:1px; }
      .jb-tab .dots { position:absolute; right:3px; top:-4px; display:flex; } .jb-tab .dots i { width:12px; height:12px; border-radius:50%; border:2px solid var(--ink); background:var(--who); margin-left:-3px; }
      .jb-line { flex:none; min-height:17px; text-align:center; font-size:13px; line-height:1.25; color:#d9cff5; } .jb-line b { color:#fff; font-weight:700; } .jb-line button { text-decoration:underline; text-underline-offset:2px; color:#ffd98a !important; font-weight:700 !important; }

      /* a place */
      .jb-mid { flex:none; align-self:center; position:relative; padding:1px 1px 6px; overflow:clip; } .jb-b { position:relative; width:calc(var(--u) * 374); height:calc(var(--u) * 300); border-radius:calc(var(--u) * 20); border:2.5px solid var(--ink); box-shadow:0 5px 0 var(--ink), 0 0 0 1px rgba(255,255,255,.14); overflow:hidden; }
      .jb-b.turn { animation:jbturn .62s cubic-bezier(.2,.8,.3,1); transform-origin:50% 165%; } @keyframes jbturn { from { transform:rotate(38deg); opacity:.2; } }
      .jb-b .at { position:absolute; left:calc(var(--u) * var(--x)); top:calc(var(--u) * var(--y)); } .jb-b .cen { transform:translate(-50%, -50%); }
      .jb-souq { background:linear-gradient(#f6c987 0 47%, #e2a860 47% 50%, #f3c07a 50%); } .jb-cafe { background:conic-gradient(#8f5f3f 25%, #7d5135 0 50%, #8f5f3f 0 75%, #7d5135 0) 0 0 / calc(var(--u) * 44) calc(var(--u) * 44); } .jb-kashta { background:radial-gradient(ellipse at 20% 110%, #e2b46c 0 34%, transparent 34.6%), radial-gradient(ellipse at 85% -8%, #f7dca2 0 36%, transparent 36.6%), #efc986; } .jb-towns { background:repeating-linear-gradient(172deg, #3aa7d8 0 calc(var(--u) * 13), #44b2e2 calc(var(--u) * 13) calc(var(--u) * 26)); }
      .jb-map { position:absolute; inset:0; width:100%; height:100%; } .jb-b .prop { position:absolute; pointer-events:none; }

      /* a space for cheese: what kind, how long, with fruit or not */
      .jb-s { position:absolute; left:calc(var(--u) * var(--x)); top:calc(var(--u) * var(--y)); width:calc(var(--u) * 38); height:calc(var(--u) * 38); margin:calc(var(--u) * -19) 0 0 calc(var(--u) * -19) !important; border-radius:50%; border:calc(var(--u) * 2.4) solid var(--ink) !important; background:radial-gradient(circle, #fff 0 52%, var(--t) 54%) !important; box-shadow:0 calc(var(--u) * 2) 0 var(--ink); }
      .jb-s::before { content:''; position:absolute; inset:calc(var(--u) * -5); border-radius:50%; } /* a little more to aim at */
      .t0 { --t:#e9cb96; } .t1 { --t:#ffb400; } .t2 { --t:#4f8df7; }
      .jb-s > svg { position:absolute; left:14%; top:5%; width:72%; height:72%; } .jb-s .ag { position:absolute; left:50%; bottom:-16%; transform:translateX(-50%); min-width:calc(var(--u) * 17); height:calc(var(--u) * 15); padding:0 calc(var(--u) * 3); border-radius:calc(var(--u) * 8); background:var(--ink); color:#fff; font-weight:700; font-size:calc(var(--u) * 11.5); line-height:calc(var(--u) * 15); text-align:center; }
      .jb-s .fr { position:absolute; right:-20%; top:-18%; width:52%; height:52%; border-radius:50%; background:#fff; border:calc(var(--u) * 1.6) solid var(--ink); } .jb-s .fr svg { width:100%; height:100%; }
      .jb-s .od { position:absolute; left:-20%; top:-16%; width:50%; height:50%; } .jb-s .od svg { width:100%; height:100%; }
      .jb-s.dim { filter:saturate(.35) brightness(.86); opacity:.72; } .jb-s.can { box-shadow:0 0 0 calc(var(--u) * 3) #12e29a, 0 0 calc(var(--u) * 11) calc(var(--u) * 4) rgba(18,226,154,.65); }
      .jb-s.on { z-index:3; animation:jbbob .55s ease-in-out infinite alternate; box-shadow:0 0 0 calc(var(--u) * 4) #fff, 0 0 0 calc(var(--u) * 7) #0a9f6b; } @keyframes jbbob { to { transform:scale(1.14); } }
      .jb-s.full { background:var(--who) !important; } .jb-s.full .ag { display:none; } .jb-s.full .hh { position:absolute; right:-26%; bottom:-22%; width:60%; height:60%; } .jb-s.full .hh svg { width:100%; height:100%; } .jb-s.full .hh b { position:absolute; left:-24%; bottom:-12%; min-width:calc(var(--u) * 13); height:calc(var(--u) * 13); border-radius:50%; background:var(--ink); color:#fff; font-size:calc(var(--u) * 10); line-height:calc(var(--u) * 13); text-align:center; font-weight:700; }
      .jb-s.pop { animation:jbpop .4s cubic-bezier(.3,1.6,.5,1); } @keyframes jbpop { from { transform:scale(1.8); opacity:0; } }
      .jb-s .pl { position:absolute; left:50%; top:-34%; transform:translateX(-50%); padding:0 calc(var(--u) * 4); border-radius:calc(var(--u) * 7); border:calc(var(--u) * 1.5) solid var(--ink); background:#12e29a; color:var(--dark); font-weight:700; font-size:calc(var(--u) * 11); line-height:calc(var(--u) * 13); }

      .jb-stall { width:calc(var(--u) * 88); height:calc(var(--u) * 142); } .jb-stall .body { position:absolute; left:3%; right:3%; top:19%; bottom:0; border-radius:calc(var(--u) * 7); background:#b97a3e; border:calc(var(--u) * 2.4) solid var(--ink); box-shadow:inset 0 calc(var(--u) * 14) 0 rgba(8,5,26,.28); } .jb-stall > svg { position:absolute; left:-2%; top:0; width:104%; height:calc(var(--u) * 38); }
      .jb-stall.mine .body { background:#e8b06a; } .jb-gift { position:absolute; left:50%; top:calc(var(--u) * 6); transform:translateX(-50%); display:flex; align-items:center; gap:calc(var(--u) * 1); padding:0 calc(var(--u) * 6); height:calc(var(--u) * 19); border-radius:calc(var(--u) * 10); background:#fff; color:var(--dark); border:calc(var(--u) * 2) solid var(--ink); font-weight:700; font-size:calc(var(--u) * 12); white-space:nowrap; } .jb-gift svg { width:calc(var(--u) * 15); height:calc(var(--u) * 15); }
      .jb-table { width:calc(var(--u) * 100); height:calc(var(--u) * 58); border-radius:50%; background:#c98a4b; border:calc(var(--u) * 2.4) solid var(--ink); box-shadow:0 calc(var(--u) * 5) 0 #5e3a20, 0 calc(var(--u) * 7) 0 var(--ink), inset 0 0 0 calc(var(--u) * 4) rgba(255,255,255,.16); } .jb-table.mine { background:#ffd23f; }
      .jb-rug { width:calc(var(--u) * var(--w)); height:calc(var(--u) * var(--w)); padding:calc(var(--u) * 2); } .jb-rug i { display:block; width:100%; height:100%; border-radius:calc(var(--u) * 7); border:calc(var(--u) * 2) solid var(--ink); background:repeating-linear-gradient(90deg, var(--r1) 0 calc(var(--u) * 7), var(--r2) calc(var(--u) * 7) calc(var(--u) * 10), var(--r1) calc(var(--u) * 10) calc(var(--u) * 14)); }
      .jb-rug.bask i { background:#fff4d8; } .jb-rug.bask svg { position:absolute; left:16%; top:13%; width:68%; height:68%; }
      .jb-town { display:flex; align-items:center; gap:calc(var(--u) * 3); padding:0 calc(var(--u) * 3) 0 calc(var(--u) * 6); height:calc(var(--u) * 18); border-radius:calc(var(--u) * 9); background:rgba(255,255,255,.93); color:var(--dark); border:calc(var(--u) * 1.6) solid var(--ink); font-weight:700; font-size:calc(var(--u) * 11); white-space:nowrap; } .jb-town b { min-width:calc(var(--u) * 13); height:calc(var(--u) * 13); padding:0 calc(var(--u) * 3); border-radius:calc(var(--u) * 7); background:var(--who, #cfc8e6); text-align:center; line-height:calc(var(--u) * 13); }

      /* fetching goods */
      .jb-fetch { flex:none; display:flex; align-items:stretch; gap:5px; } .jb-f { flex:1; min-width:0; display:flex; flex-direction:column; align-items:center; justify-content:center; height:46px; border-radius:13px; border:2px solid var(--ink) !important; background:var(--panel-2) !important; box-shadow:0 3px 0 var(--ink), var(--rim); font-size:11.5px !important; font-weight:600 !important; line-height:1.1; color:#d9cff5 !important; }
      .jb-f .n { display:flex; height:22px; } .jb-f .n svg { width:22px; height:22px; margin:0 -2px; } .jb-f .n.lots svg { margin:0 -4.5px; } .jb-f.can { background:#fff !important; color:var(--dark) !important; } .jb-f.on { background:#12e29a !important; color:var(--dark) !important; } .jb-f:not(.can):not(.on) { opacity:.62; }
      .jb-f .hd { position:relative; width:25px; height:25px; } .jb-f .hd b { position:absolute; right:-9px; bottom:1px; width:15px; height:15px; border-radius:50%; background:var(--ink); color:#fff; font-size:10.5px; line-height:15px; font-weight:700; } .jb-f .nm { max-width:100%; padding:0 4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .jb.low .jb-f .hd { width:20px; height:20px; } .jb-fl { flex:none; align-self:center; width:52px; font-size:12.5px; font-weight:700; line-height:1.1; text-align:center; }

      /* your dairy: three helpers and what you have */
      .jb-mine { flex:none; display:flex; gap:5px; } .jb-h, .jb-g { position:relative; flex:1; min-width:0; height:46px; border-radius:13px; border:2px solid var(--ink) !important; background:var(--panel) !important; box-shadow:0 3px 0 var(--ink), var(--rim); }
      .jb-h > svg { position:absolute; left:2px; bottom:0; width:38px; height:38px; } .jb-h .ty { position:absolute; right:1px; top:2px; width:24px; height:24px; } .jb-h.off { opacity:.55; } .jb-h.off > svg:first-child { filter:grayscale(1); } .jb-h .bk { position:absolute; right:3px; bottom:3px; min-width:17px; height:17px; padding:0 4px; border-radius:9px; background:var(--ink); color:#fff; font-size:12px; line-height:17px; font-weight:700; text-align:center; }
      .jb-h.pick { background:#12e29a !important; animation:jbnudge .6s ease-in-out infinite alternate; } @keyframes jbnudge { to { transform:translateY(-3px); } }
      .jb-g { display:flex; align-items:center; justify-content:center; gap:2px; font-weight:700 !important; font-size:17px !important; } .jb-g svg { width:25px; height:25px; } .jb-g.go { background:#ffe08a !important; color:var(--dark) !important; } .jb-g.up { animation:jbpop .45s cubic-bezier(.3,1.6,.5,1); }

      .jb-say { flex:none; display:flex; align-items:center; gap:8px; min-height:52px; padding:6px 7px 6px 12px; border-radius:16px; border:2px solid var(--ink); background:rgba(8,5,26,.44); } .jb-say .tx { flex:1; min-width:0; } .jb-say b { display:block; font-size:15.5px; font-weight:700; line-height:1.15; } .jb-say p { margin:1px 0 0; font-size:12.5px; line-height:1.24; color:#d9cff5; } .jb-say .btn { flex:none; min-height:40px; padding:4px 14px !important; font-size:15px !important; font-weight:700 !important; } .jb-ok { background:#12e29a !important; color:var(--dark) !important; } .jb-say .btn.sm { padding:4px 11px !important; }
      .jb-end { text-align:center; } .jb-end h3 { margin:0 0 2px; font-size:23px; line-height:1.15; } .jb-end p { margin:0 0 7px; font-size:13.5px; color:#d9cff5; } .jb-end .go { display:flex; gap:9px; margin-top:9px; } .jb-end .go .btn { flex:1; min-height:46px; }
      .jb-tot { width:100%; border-collapse:separate; border-spacing:0; font-size:14px; background:var(--panel); border:2px solid var(--ink); border-radius:16px; overflow:hidden; } .jb-tot td, .jb-tot th { padding:5px 5px; text-align:center; border-top:1.5px solid rgba(8,5,26,.55); font-weight:600; } .jb-tot th { border:0; font-weight:700; font-size:12.5px; line-height:1.1; max-width:76px; overflow:hidden; text-overflow:ellipsis; } .jb-tot th .jb-dot { margin:0 auto 2px; } .jb-tot td:first-child { text-align:left; padding-left:10px; white-space:nowrap; } .jb-tot td:first-child svg { display:inline-block; width:20px; height:20px; vertical-align:-5px; margin-right:5px; } .jb-tot tr.sum td { font-weight:700; font-size:19px; background:#ffd23f; color:var(--dark); } .jb-tot .win { background:rgba(255,210,63,.17); } .jb-tot small { opacity:.7; font-size:11px; }

      .jb-over { position:fixed; inset:0; z-index:30; background:rgba(5,3,15,.72); display:grid; place-items:center; padding:14px; overflow:auto; } .jb-over .in { width:100%; max-width:430px; background:var(--panel); border:2.5px solid var(--ink); border-radius:24px; box-shadow:0 6px 0 var(--ink), var(--rim); padding:16px; color:#fff; }
      .jb-over svg { display:block; } .jb-over h3 { margin:0 0 8px; font-size:22px; line-height:1.15; display:flex; align-items:center; gap:9px; } .jb-over h3 svg { width:32px; height:32px; } .jb-over p { margin:0 0 10px; font-size:14.5px; line-height:1.35; } .jb-over ul { list-style:none; margin:0 0 12px; padding:0; display:grid; gap:10px; } .jb-over li { display:flex; gap:11px; align-items:center; font-size:14.5px; line-height:1.32; } .jb-over li > svg { flex:none; width:36px; height:36px; } .jb-over li > span { flex:1; } .jb-over li .btn { flex:none; min-height:42px; padding:5px 14px; }
      .jb-over .row { display:flex; gap:9px; margin-top:12px; } .jb-over .row .btn { flex:1; min-height:46px; padding:7px 10px; } .jb-over li.off { opacity:.55; } .jb-over .need { flex:none; display:flex; align-items:center; gap:3px; font-weight:700; font-size:16px; } .jb-over .need svg { width:24px; height:24px; } .jb-over .steps { display:flex; gap:4px; margin:0 0 10px; } .jb-over .steps span { flex:1; padding:4px 0; border-radius:9px; background:rgba(8,5,26,.4); text-align:center; font-size:12px; line-height:1.2; } .jb-over .steps b { display:block; font-size:16px; } .jb-over .steps .now { background:#ffd23f; color:var(--dark); }
      .jb-over .ords { display:flex; flex-wrap:wrap; gap:8px; margin:0 0 12px; } .jb-ord { position:relative; width:74px; padding:7px 4px 6px; border-radius:11px; border:2px solid var(--ink); background:#fff; color:var(--dark); text-align:center; font-size:12px; font-weight:700; line-height:1.15; box-shadow:0 3px 0 var(--ink); } .jb-ord svg { width:36px; height:36px; margin:0 auto 2px; } .jb-ord.done { background:#b9f5d8; }
      #panel .jb-note { color:var(--muted); font-size:14px; line-height:1.35; margin:9px 2px 0; text-align:left; } .jb-tv { position:absolute; inset:0; overflow:auto; background:var(--bg); z-index:11; } body.jb-on #toast { bottom:auto; top:max(7px, env(safe-area-inset-top)); padding:7px 16px; width:max-content; max-width:84vw; } body.jb-on.tv #toast { top:auto; bottom:24px; }

      /* more room: tall phones */
      .jb.roomy { gap:9px; padding-top:9px; } .jb.roomy .jb-pl, .jb.roomy .jb-q { height:44px; } .jb.roomy .jb-pl .nm { font-size:14.5px; } .jb.roomy .jb-pl small { font-size:12.5px; } .jb.roomy .jb-pl.many small { font-size:11.5px; } .jb.roomy .jb-tab { height:44px; font-size:15px !important; } .jb.roomy .jb-line { font-size:14.5px; } .jb.roomy .jb-f { height:56px; font-size:13px !important; } .jb.roomy .jb-f .n, .jb.roomy .jb-f .n svg { height:28px; } .jb.roomy .jb-f .n svg { width:28px; } .jb.roomy .jb-f .n.lots svg { width:24px; margin:0 -5px; } .jb.roomy .jb-fl { width:58px; font-size:14px; } .jb.roomy .jb-h, .jb.roomy .jb-g { height:56px; } .jb.roomy .jb-h > svg { width:42px; height:42px; } .jb.roomy .jb-h .ty { width:26px; height:26px; } .jb.roomy .jb-g { font-size:19px !important; } .jb.roomy .jb-g svg { width:29px; height:29px; } .jb.roomy .jb-say { min-height:66px; } .jb.roomy .jb-say b { font-size:17px; } .jb.roomy .jb-say p { font-size:13.5px; } .jb.roomy .jb-say .btn { min-height:46px; }

      /* less room */
      .jb.low { gap:4px; padding:4px 6px 5px; } .jb.low .jb-pl, .jb.low .jb-q { height:32px; } .jb.low .jb-dot { width:21px; height:21px; font-size:11.5px; } .jb.low .jb-pl .nm { font-size:12px; } .jb.low .jb-pl small { font-size:10.5px; } .jb.low .jb-pl .bar { left:28px; bottom:2px; height:3.5px; } .jb.low .jb-pl .tx { padding-bottom:4px; } .jb.low .jb-tab { height:31px; font-size:12.5px !important; } .jb.low .jb-tab svg { width:20px; height:20px; } .jb.low .jb-line { font-size:12px; min-height:15px; } .jb.low .jb-f { height:38px; font-size:10.5px !important; } .jb.low .jb-f .n, .jb.low .jb-f .n svg { height:18px; } .jb.low .jb-f .n svg { width:18px; } .jb.low .jb-h, .jb.low .jb-g { height:39px; } .jb.low .jb-h > svg { width:32px; height:32px; } .jb.low .jb-h .ty { width:20px; height:20px; } .jb.low .jb-g svg { width:21px; height:21px; } .jb.low .jb-g { font-size:15px !important; } .jb.low .jb-say { min-height:44px; padding:4px 5px 4px 9px; } .jb.low .jb-say b { font-size:14px; } .jb.low .jb-say p { font-size:11.5px; } .jb.low .jb-say .btn { min-height:34px; padding:2px 11px !important; font-size:14px !important; }
      .jb.tiny .jb-line { display:none; } .jb.tiny .jb-pl, .jb.tiny .jb-q { height:28px; } .jb.tiny .jb-tab { height:28px; } .jb.tiny .jb-f { height:34px; } .jb.tiny .jb-h, .jb.tiny .jb-g { height:36px; } .jb.tiny .jb-say { min-height:40px; } .jb.tiny .jb-say .btn { min-height:32px; }
      @media (max-width:388px) { .jb-pl.many small { font-size:13px !important; font-weight:700; } .jb-pl.many small i { display:none; } }
      @media (max-width:350px) { .jb-tab:not(.here) span { display:none; } .jb-fl { width:42px; font-size:11.5px; } .jb-pl { gap:3px; padding:0 3px !important; } .jb-pl.many .nm { display:none; } .jb-pl.many small { font-size:14px !important; font-weight:700; opacity:1; } .jb-pl.many small i { display:none; } .jb-pl.many .bar { left:26px; right:5px; } }

      @media (orientation:landscape) and (max-width:720px) { .jb-pl.many small { font-size:13px !important; font-weight:700; } .jb-pl.many small i { display:none; } }

      /* sideways phones and laptops: the place on the left, everything else on the right */
      .jb.wide { display:grid; grid-template-columns:auto minmax(0, 1fr); grid-template-rows:auto auto auto minmax(0, 1fr) auto auto auto; column-gap:10px; align-content:stretch; } .jb.wide > * { grid-column:2; } .jb.wide > .jb-mid { grid-column:1; grid-row:1 / 8; align-self:center; } .jb.wide > .jb-say { grid-row:7; } .jb.wide > .jb-mine { grid-row:6; } .jb.wide > .jb-fetch { grid-row:5; }
      .jb.wide.ended { display:flex; } .jb.ended > .jb-end { margin:auto 0; } body:not(.tv) .jb.wide.ended > .jb-end { display:grid; grid-template-columns:minmax(0, 2fr) minmax(0, 3fr); grid-template-rows:1fr auto auto 1fr; gap:4px 16px; align-items:center; width:100%; max-width:900px; margin:auto; } body:not(.tv) .jb.wide.ended .jb-end > h3 { grid-row:1; align-self:end; } body:not(.tv) .jb.wide.ended .jb-end > p { grid-row:2; } body:not(.tv) .jb.wide.ended .jb-end > .go, body:not(.tv) .jb.wide.ended .jb-end > .jb-tot ~ p { grid-row:3; } body:not(.tv) .jb.wide.ended .jb-end > h3, body:not(.tv) .jb.wide.ended .jb-end > p, body:not(.tv) .jb.wide.ended .jb-end > .go { grid-column:1; } body:not(.tv) .jb.wide.ended .jb-end > .go { flex-direction:column; align-self:start; } body:not(.tv) .jb.wide.ended .jb-end > .jb-tot { grid-column:2; grid-row:1 / 5; }
      @media (max-height:420px) { .jb.ended .jb-tot { font-size:12.5px; } .jb.ended .jb-tot td { padding:1.5px 5px; } .jb.ended .jb-tot th { padding:3px 4px; font-size:11.5px; max-width:90px; white-space:nowrap; } .jb.ended .jb-tot th .jb-dot { display:none; } .jb.ended .jb-tot tr.sum td { font-size:16px; } .jb.ended .jb-tot td:first-child svg { width:16px; height:16px; vertical-align:-4px; } }
      .jb.wide.roomy { padding:14px; column-gap:16px; }
      @media (min-width:1150px) and (min-height:616px) { .jb.wide { gap:12px 24px; padding:18px 24px; } .jb.wide .jb-pls { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1fr) 56px; gap:9px; } .jb.wide .jb-q { grid-column:3; grid-row:1; } .jb.wide .jb-pl:nth-child(3):nth-last-child(2) { grid-column:1 / 3; } .jb.wide .jb-pl { height:56px; } .jb.wide .jb-dot { width:36px; height:36px; font-size:18px; } .jb.wide .jb-pl .nm { font-size:18px; } .jb.wide .jb-pl small { font-size:15px; } .jb.wide .jb-pl .bar { left:50px; right:14px; bottom:4px; height:6px; } .jb.wide .jb-pl .tx { padding-bottom:7px; } .jb.wide .jb-q { width:56px; height:56px; } .jb.wide .jb-tab { height:52px; font-size:17px !important; } .jb.wide .jb-tab svg { width:34px; height:34px; } .jb.wide .jb-line { font-size:17px; } .jb.wide .jb-f { height:68px; font-size:15px !important; } .jb.wide .jb-f .n, .jb.wide .jb-f .n svg { height:34px; } .jb.wide .jb-f .n svg { width:34px; } .jb.wide .jb-f .n.lots svg { width:min(34px, 2.2vw); margin:0 -.5vw; } .jb.wide .jb-fl { width:80px; font-size:17px; } .jb.wide .jb-h, .jb.wide .jb-g { height:70px; } .jb.wide .jb-h > svg { width:58px; height:58px; } .jb.wide .jb-h .ty { width:34px; height:34px; } .jb.wide .jb-h .bk { font-size:16px; height:22px; line-height:22px; } .jb.wide .jb-g { font-size:25px !important; } .jb.wide .jb-g svg { width:38px; height:38px; } .jb.wide .jb-say { min-height:84px; padding:12px 14px 12px 20px; } .jb.wide .jb-say b { font-size:23px; } .jb.wide .jb-say p { font-size:17px; } .jb.wide .jb-say .btn { min-height:54px; font-size:20px !important; padding:6px 24px !important; } .jb.ended > .jb-end { max-width:760px; width:100%; margin:auto; } .jb.ended .jb-tot { font-size:19px; } .jb.ended .jb-tot th { font-size:17px; max-width:none; } .jb.ended .jb-end h3 { font-size:36px; } .jb.ended .jb-end p { font-size:18px; } .jb.ended .jb-tot tr.sum td { font-size:28px; } }

      /* the TV: all four places, and the table turns them past everybody */
      .jb-all { position:absolute; inset:0; display:none; grid-template-columns:1fr 1fr minmax(300px, 23vw); grid-template-rows:1fr 1fr; gap:1.6vh 1.4vw; padding:1.8vh 1.4vw; font-family:Fredoka, system-ui, sans-serif; background:radial-gradient(rgba(255,255,255,.06) 1.6px, transparent 1.7px) 0 0 / 22px 22px, linear-gradient(#3a2a63, #251a47); } .jb-cell { min-width:0; min-height:0; display:flex; flex-direction:column; align-items:center; gap:.8vh; }
      .jb-cell .hd { flex:none; display:flex; align-items:center; gap:.7vw; align-self:stretch; justify-content:center; height:5.4vh; font-weight:700; font-size:3vh; } .jb-cell .hd > svg { width:4.8vh; height:4.8vh; } .jb-cell .who { display:flex; align-items:center; gap:.5vw; padding:.3vh 1vw .3vh .4vw; border-radius:99px; background:var(--who); color:var(--dark); border:3px solid var(--ink); font-size:2.5vh; animation:jbwho .7s cubic-bezier(.3,1.3,.5,1); } @keyframes jbwho { from { transform:translateX(-7vw) scale(.7); opacity:0; } } .jb-cell .who svg { width:3.6vh; height:3.6vh; } .jb-cell .gd { display:flex; align-items:center; gap:.3vw; font-size:2.2vh; color:#d9cff5; } .jb-cell .gd svg { width:3vh; height:3vh; } .jb-cell .gd i { width:3.4vh; height:3.4vh; border-radius:50%; border:2px dashed rgba(255,255,255,.4); display:grid; place-items:center; font-size:1.9vh; font-weight:700; } .jb-cell .gd i.on { border:2.5px solid var(--ink); background:var(--who); color:var(--dark); }
      .jb-board { grid-column:3; grid-row:1 / 3; display:flex; flex-direction:column; gap:1.5vh; justify-content:center; } .jb-board h2 { margin:0; font-size:3.6vh; text-align:center; } .jb-board .pl { display:flex; align-items:center; gap:.8vw; padding:1.2vh 1vw; border-radius:2.2vh; border:3px solid var(--ink); background:var(--panel); box-shadow:0 5px 0 var(--ink), var(--rim); } .jb-board .pl .jb-dot { width:5.6vh; height:5.6vh; font-size:2.9vh; border-width:3px; } .jb-board .pl .tx { flex:1; min-width:0; line-height:1.15; } .jb-board .pl .nm { display:block; font-weight:700; font-size:2.9vh; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .jb-board .pl small { font-size:2vh; color:#d9cff5; } .jb-board .pl > b { font-size:4.6vh; font-weight:700; } .jb-board .pl.fin { box-shadow:0 0 0 4px #12e29a, 0 5px 0 4px var(--ink); } .jb-board p { margin:0; text-align:center; font-size:2.3vh; line-height:1.3; color:#d9cff5; }
      .jb-cell .hd { min-width:0; white-space:nowrap; } .jb-cell .who { min-width:0; } .jb-cell .who b { min-width:0; overflow:hidden; text-overflow:ellipsis; font-weight:inherit; } .jb-cell .who svg, .jb-cell .gd { flex:none; }
      /* (a tablet or phone held upright as the shared screen: two by two, and the players underneath) */
      .jb-all.tall { grid-template-columns:minmax(0, 1fr) minmax(0, 1fr); grid-template-rows:auto auto auto; align-content:space-evenly; gap:1vh 2.4vw; padding:1vh 2.4vw; } .jb-all.tall .jb-cell .hd { height:auto; flex-wrap:wrap; gap:.4vh 1.4vw; font-size:min(2.8vh, 4.3vw); } .jb-all.tall .hd > svg { width:min(4vh, 6.4vw); height:min(4vh, 6.4vw); } .jb-all.tall .gd { font-size:min(2vh, 3.4vw); } .jb-all.tall .gd svg { width:min(2.8vh, 4.8vw); height:min(2.8vh, 4.8vw); } .jb-all.tall .gd i { width:min(3vh, 5vw); height:min(3vh, 5vw); font-size:min(1.7vh, 3vw); } .jb-all.tall .who { font-size:min(2.1vh, 3.6vw); max-width:96%; padding-right:2.4vw; border-width:2px; } .jb-all.tall .who svg { width:min(3vh, 5vw); height:min(3vh, 5vw); }
      .jb-all.tall .jb-board { grid-column:1 / 3; grid-row:3; display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1fr); gap:.9vh 2vw; } .jb-all.tall .jb-board > h2, .jb-all.tall .jb-board > p, .jb-all.tall .jb-board > .btn { grid-column:1 / 3; } .jb-all.tall .jb-board h2 { font-size:min(3vh, 5.2vw); } .jb-all.tall .jb-board .pl { gap:1.6vw; padding:.6vh 2vw; border-radius:1.6vh; } .jb-all.tall .jb-board .jb-dot { width:min(4.6vh, 7.6vw); height:min(4.6vh, 7.6vw); font-size:min(2.4vh, 4vw); } .jb-all.tall .jb-board .nm { font-size:min(2.5vh, 4vw); } .jb-all.tall .jb-board small { display:block; font-size:min(1.8vh, 2.9vw); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .jb-all.tall .jb-board .pl > b { font-size:min(3.8vh, 6.4vw); } .jb-all.tall .jb-board p { font-size:min(2vh, 3.5vw); }
      body.tv .jb.ended > .jb-end { width:100%; max-width:min(1500px, 92vw); margin:auto; } body.tv .jb.ended .jb-tot { font-size:2.9vh; } body.tv .jb.ended .jb-tot td { padding:.95vh 1vw; } body.tv .jb.ended .jb-tot th { font-size:2.5vh; padding:1.2vh 1vw; } body.tv .jb.ended .jb-tot td:first-child svg { width:3.8vh; height:3.8vh; margin-right:1vw; } body.tv .jb.ended .jb-tot tr.sum td { font-size:4.4vh; } body.tv .jb.ended .jb-end h3 { font-size:min(6vh, 6.4vw); } body.tv .jb.ended .jb-end p { font-size:2.8vh; margin-bottom:2vh; } body.tv .jb.ended .jb-tot .jb-dot { width:5vh; height:5vh; font-size:2.6vh; }
      @media (orientation:portrait) and (max-width:600px) { .jb-all.tall .dy { display:none; } }
      body.tv .jb-s { cursor:default; } body.tv .jb-s .ag { font-size:calc(var(--u) * 12.500); }
      @media (prefers-reduced-motion: reduce) { .jb *, .jb-all * { animation-duration:.01s !important; animation-iteration-count:1 !important; } }
    </style>
    <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><symbol id="jb-t0" viewBox="0 0 48 48"><path d="M5 22v8c0 6 8.5 10.5 19 10.500S43 36 43 30v-8z" fill="#f1dcb4" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><ellipse cx="24" cy="21" rx="19" ry="10.5" fill="#fffaf0" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M24 21l13.5-7.400C41 16 43 18.5 43 21.500c0 2-1 4-2.7 5.500z" fill="#ffe9bd" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M12 17c2-1.6 5-2.7 8-3.200M10 24c1 .9 2 1.6 3.3 2.2" fill="none" stroke="#e5cfa3" stroke-width="2.2" stroke-linecap="round"/></symbol>
<symbol id="jb-t1" viewBox="0 0 48 48"><path d="M4 26L36 9c5 3 8 8 8.5 14.500V37L4 39z" fill="#ffc928" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M4 26L36 9c5 3 8 8 8.5 14.500z" fill="#ffe071" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><circle cx="15" cy="32.5" r="3.2" fill="#e79a0c"/><circle cx="29" cy="30.5" r="4.2" fill="#e79a0c"/><circle cx="38.5" cy="33" r="2.3" fill="#e79a0c"/><ellipse cx="33.5" cy="17.5" rx="3" ry="1.9" fill="#f2b21d" transform="rotate(-14 33.5 17.5)"/></symbol>
<symbol id="jb-t2" viewBox="0 0 48 48"><path d="M4 26L36 9c5 3 8 8 8.5 14.500V37L4 39z" fill="#e8f0ff" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M4 26L36 9c5 3 8 8 8.5 14.500z" fill="#ffffff" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><g fill="none" stroke="#3f7bea" stroke-width="2.8" stroke-linecap="round"><path d="M11 33.500l3-3 2.5 2.500M23 35l2-5 4 1.5 1.5 3.500M37 34l-1-5 4-1.5"/><path d="M25 20.500l4-1 1.5-3 4 .5M36 20l2.5-2" stroke-width="2.3"/></g></symbol>
<symbol id="jb-milk" viewBox="0 0 48 48"><path d="M17 6h14v6l4.5 7c1 1.6 1.5 3.4 1.5 5.300V38c0 3-2 5-5 5H16c-3 0-5-2-5-5V24.300c0-1.9.5-3.7 1.5-5.300L17 12z" fill="#eaf6ff" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M12.3 25.500c4-3 8 2.5 12 .5s7-3 11.5-.5V38c0 2.3-1.5 3.7-3.8 3.700H16c-2.3 0-3.7-1.4-3.7-3.700z" fill="#ffffff"/><path d="M15.5 5h17v6h-17z" fill="#4aa8ff" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M16 29v8" stroke="#cfe4f5" stroke-width="3" stroke-linecap="round"/></symbol>
<symbol id="jb-fruit" viewBox="0 0 48 48"><path d="M24 4c-1 5-1 8 0 13" fill="none" stroke="#08051a" stroke-width="5.6" stroke-linecap="round"/><path d="M24 4c-1 5-1 8 0 13" fill="none" stroke="#7ac143" stroke-width="2.6" stroke-linecap="round"/><g fill="#b0592a" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><ellipse cx="13" cy="24" rx="6.5" ry="9.5" transform="rotate(16 13 24)"/><ellipse cx="35" cy="24" rx="6.5" ry="9.5" transform="rotate(-16 35 24)"/><ellipse cx="24" cy="31" rx="7.5" ry="11.5"/></g><path d="M21 26c-.7 2.5-.7 5 0 7.500M11 20.500c-.8 1.7-1 3.3-.8 5M32.5 20c-.6 1.6-.7 3.2-.4 4.8" fill="none" stroke="#e7a070" stroke-width="2.4" stroke-linecap="round"/></symbol>
<symbol id="jb-fig" viewBox="0 0 48 48"><path d="M24 5c2 6 5 8 9 13 6 7.5 6 14 1 19s-15 5-20 0-5-11.5 1-19c4-5 7-7 9-13z" fill="#7a3fa0" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M24 19c1 3 3 4.5 5 7 2.8 3.5 2.5 6.5.3 8.8-2.5 2.5-8.1 2.5-10.6 0-2.2-2.3-2.5-5.3.3-8.8 2-2.5 4-4 5-7z" fill="#ff8fa8"/><g fill="#ffe6a8"><circle cx="21.5" cy="30" r="1.3"/><circle cx="26.5" cy="30" r="1.3"/><circle cx="24" cy="34" r="1.3"/><circle cx="24" cy="26.5" r="1.2"/></g></symbol>
<symbol id="jb-bricks" viewBox="0 0 48 48"><g fill="#e8654a" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="M5 27h18v12H5zM25 27h18v12H25zM15 13h18v12H15z"/></g><path d="M8.5 30.500h7M28.5 30.500h7M18.5 16.500h7" stroke="#ffab93" stroke-width="2.6" stroke-linecap="round"/></symbol>
<symbol id="jb-orders" viewBox="0 0 48 48"><path d="M10 5h28v38l-4.7-3.500L28.7 43 24 39.5 19.3 43l-4.6-3.500L10 43z" fill="#fff" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M16 14h16M16 21h16M16 28h9" stroke="#8a7fb8" stroke-width="2.8" stroke-linecap="round"/><path d="M28 30l3 3 5.5-6.5" fill="none" stroke="#12b886" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="jb-helper" viewBox="0 0 48 48"><path d="M8 45c0-9 6-14 16-14s16 5 16 14z" fill="var(--who)" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M17 31h14v14H17z" fill="#fff" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><circle cx="24" cy="22" r="9.5" fill="#f2c193" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M14 17c-5-1-6-9 1-10 2-5.5 16-5.5 18 0 7 1 6 9 1 10v3H14z" fill="#fff" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><circle cx="20.5" cy="24" r="1.5" fill="#08051a"/><circle cx="27.5" cy="24" r="1.5" fill="#08051a"/><path d="M21 27.500c2 1.5 4 1.5 6 0" fill="none" stroke="#08051a" stroke-width="1.8" stroke-linecap="round"/></symbol>
<symbol id="jb-barn" viewBox="0 0 48 48"><path d="M7 21L24 7l17 14v20H7z" fill="#e2483d" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M4 23L24 6l20 17" fill="none" stroke="#08051a" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/><path d="M4 23L24 6l20 17" fill="none" stroke="#fff4d8" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/><path d="M16 26h16v15H16z" fill="#a62c24" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M16 26l16 15M32 26L16 41" stroke="#ffd9a8" stroke-width="2.2"/></symbol>
<symbol id="jb-cart" viewBox="0 0 48 48"><path d="M4 12h7l5 19h21l5-14H14" fill="none" stroke="#08051a" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/><path d="M13.5 16.500H42L37.5 31h-20z" fill="#ffb44c" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M4 12h7l5 19h21" fill="none" stroke="#fff4d8" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><g fill="#fff" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><circle cx="19" cy="38.5" r="4.2"/><circle cx="34" cy="38.5" r="4.2"/></g></symbol>
<symbol id="jb-stall" viewBox="0 0 48 48"><path d="M9 20h30v21H9z" fill="#c98a4b" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M6 8h36l3 11c0 3-2 5-4.7 5s-4.3-2-4.3-4c0 2-2 4-4.3 4S27.7 22 27.7 20c0 2-1.5 4-3.7 4s-3.7-2-3.7-4c0 2-2 4-4.3 4S12 22 12 20c0 2-2 4-4.5 4S3 22 3 19z" fill="#fff" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M13.5 9.500h7l-.6 12c-1 1.3-2.5 1.7-4 1.3-2-.4-3.2-1.8-3.4-3.500zM27.5 9.500h7l1.3 10c-.3 1.7-1.5 3-3.3 3.4-1.7.3-3.2-.3-4.2-1.500z" fill="#ff5d73"/><path d="M14 31h20v10H14z" fill="#8a5a2c" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/></symbol>
<symbol id="jb-sign" viewBox="0 0 48 48"><path d="M24 4v8M11 44h26" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" fill="none" stroke-width="4"/><path d="M22 34h4v10h-4z" fill="#8a5a2c" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M5 12h31l7.5 11L36 34H5z" fill="#ffd23f" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M20 15l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="#fff" stroke="#08051a" stroke-width="2" stroke-linejoin="round"/></symbol>
<symbol id="jb-p-souq" viewBox="0 0 48 48"><path d="M8 22h32v20H8z" fill="#d99a57" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M7 6h34l4 13c0 3.2-2 5.2-4.7 5.200S36 22.2 36 20c0 2.2-1.8 4.2-4 4.200s-4-2-4-4.200c0 2.2-1.8 4.2-4 4.200s-4-2-4-4.200c0 2.2-1.8 4.2-4 4.200s-4-2-4-4.200c0 2.2-1.8 4.2-4.3 4.200S3 22.2 3 19z" fill="#fff" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M13.8 7.300h6.800L20 21.300c-.8 1.2-2.1 1.8-3.6 1.6-2-.2-3.3-1.5-3.5-3.400zM27.4 7.300h6.800l1.4 12c-.2 2-1.5 3.3-3.5 3.5-1.6.2-3-.6-3.9-1.800z" fill="#ff8a3d"/><path d="M13 32h22M13 37h22" stroke="#8a5a2c" stroke-width="2.6" stroke-linecap="round"/></symbol>
<symbol id="jb-p-cafe" viewBox="0 0 48 48"><path d="M15 21c-1 9-3 12-3 17 0 3 5 5 12 5s12-2 12-5c0-5-2-8-3-17z" fill="#ffcf4a" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M33 23c6-2 9 1 8 6s-4 7-7 7" fill="none" stroke="#08051a" stroke-width="7" stroke-linecap="round"/><path d="M33 23c6-2 9 1 8 6s-4 7-7 7" fill="none" stroke="#ffcf4a" stroke-width="2.6" stroke-linecap="round"/><path d="M15 23C9 21 6 17 3 15c1 6 4 12 10 15z" fill="#ffcf4a" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M14 21c0-7 5-10 10-10s10 3 10 10z" fill="#ffe08a" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M24 11V6" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" fill="none"/><circle cx="24" cy="5.5" r="2.6" fill="#ffcf4a" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M18 30v6" stroke="#fff3c4" stroke-width="2.8" stroke-linecap="round"/></symbol>
<symbol id="jb-p-kashta" viewBox="0 0 48 48"><path d="M24 14V4M12 19v-7M36 19v-7" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" fill="none"/><path d="M24 4l7 2.5-7 2.500z" fill="#e8344e" stroke="#08051a" stroke-width="2"/><path d="M2 41l7-19c5-1 11-4 15-9 4 5 10 8 15 9l7 19z" fill="#fff4d8" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M7 28l2-6c5-1 11-4 15-9 4 5 10 8 15 9l2 6c-6-1-12-3-17-8-5 5-11 7-17 8z" fill="#3b2f63" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M5.5 32c7-1 13-3 18.5-8 5.5 5 11.5 7 18.5 8l1 3c-8-1-14-3.5-19.5-8.500C18.5 31.5 12.5 34 4.5 35z" fill="#e8344e"/><path d="M24 26c-2 5-5 10-9 15h18c-4-5-7-10-9-15z" fill="#8a5a2c" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M1 41.500h46" stroke="#08051a" stroke-width="3" stroke-linecap="round"/></symbol>
<symbol id="jb-p-towns" viewBox="0 0 48 48"><path d="M4 43V20l4-3 4 3v3h4v20zM32 43V20l4-3 4 3v3h4v20z" fill="#7cc7f2" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M14 43V25c3-9 6-14 9-19v37zM34 43V25c-3-9-6-14-9-19v37z" fill="#bfe6ff" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M22 16h4M21 24h6M20 32h8" stroke="#08051a" stroke-width="2.6"/><path d="M2 43.500h44" stroke="#08051a" stroke-width="3" stroke-linecap="round"/></symbol>
<symbol id="jb-basket" viewBox="0 0 48 48"><path d="M12 22C12 9 36 9 36 22" fill="none" stroke="#08051a" stroke-width="7"/><path d="M12 22C12 9 36 9 36 22" fill="none" stroke="#c98a4b" stroke-width="2.8"/><path d="M14 20c2-5 7-4 9-2 3-3 9-2 10 2z" fill="#ff5d73" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M6 21h36l-4 19c-.3 1.7-1.5 2.7-3 2.700H13c-1.5 0-2.7-1-3-2.700z" fill="#d99a57" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M8 28h32M9.5 35h29M18 22l2 20M30 22l-2 20" stroke="#9c6428" stroke-width="2.2" fill="none"/></symbol>
<symbol id="jb-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#fff" stroke="#08051a" stroke-width="2.4"/><path d="M12 6.500V12l3.5 2.5" fill="none" stroke="#08051a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="jb-palm" viewBox="0 0 60 80"><path d="M29 78c-1-18 1-32 4-46" fill="none" stroke="#08051a" stroke-width="9" stroke-linecap="round"/><path d="M29 78c-1-18 1-32 4-46" fill="none" stroke="#b57a3f" stroke-width="4.5" stroke-linecap="round"/><g fill="#3fb56b" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="M33 30C24 18 10 18 4 27c10-3 18-1 29 3z"/><path d="M33 30c0-14 12-22 22-18-8 4-14 9-22 18z"/><path d="M33 30c10-8 22-4 24 6-8-5-15-6-24-6z"/><path d="M33 30C27 16 14 8 7 12c10 3 17 9 26 18z"/><path d="M33 30c-12-1-20 7-20 16 6-7 12-11 20-16z"/></g><g fill="#c4622d" stroke="#08051a" stroke-width="1.8"><circle cx="30" cy="34" r="3"/><circle cx="36" cy="35" r="3"/></g></symbol>
<symbol id="jb-camel" viewBox="0 0 84 64"><path d="M20 61V40M33 61V42M56 61V42M68 61V38" stroke="#08051a" stroke-width="9.5" stroke-linecap="round"/><path d="M20 61V40M33 61V42M56 61V42M68 61V38" stroke="#d2954b" stroke-width="4.8" stroke-linecap="round"/><path d="M15 42c-5-3-7-9-6-16l1-8-6-1c-1-4 1-8 6-9l3-3 2 3c4 1 6 4 5 9l-2 8c0 4 2 6 6 5 6-2 9-17 19-17 9 0 12 11 17 14 7 1 12 6 12 14l2 9-6-4c-2 2-4 2-7 1-14-3-28-3-40 0-3 0-4-2-6-5z" fill="#e8b06a" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><circle cx="10.5" cy="13" r="1.6" fill="#08051a"/><path d="M29 27c5 4 22 4 28 0l3 13c-10 3-23 3-33 0z" fill="#e8344e" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M28 35c10 3 21 3 31 0" stroke="#ffd23f" stroke-width="2.8" fill="none"/><path d="M71 34c4 3 5 7 4 12" fill="none" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/></symbol>
<symbol id="jb-fire" viewBox="0 0 48 48"><path d="M8 42l32-8M40 42L8 34" stroke="#08051a" stroke-width="8" stroke-linecap="round"/><path d="M8 42l32-8M40 42L8 34" stroke="#a0693a" stroke-width="3.6" stroke-linecap="round"/><path d="M24 5c2 8 11 12 11 21 0 6-5 10-11 10s-11-4-11-10c0-5 3-7 5-10 1 3 2 4 4 5 1-6-1-10 2-16z" fill="#ff8a3d" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M24 20c1 4 5 5 5 9s-2.5 5.5-5 5.5-5-1.5-5-5.500c0-3 2-4 3-6z" fill="#ffd23f"/></symbol>
<symbol id="jb-tower" viewBox="0 0 48 56"><path d="M10 54V30c4-13 8-19 12-26v50zM38 54V30C34 17 30 11 26 4v50z" fill="#d6f0ff" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M22 18h4M20 28h8M18 38h12" stroke="#08051a" stroke-width="2.6"/><g fill="#ff5d73"><circle cx="24" cy="18" r="2.4"/><circle cx="24" cy="28" r="2.4"/><circle cx="24" cy="38" r="2.4"/></g></symbol>
<symbol id="jb-fort" viewBox="0 0 64 48"><path d="M4 45V20h7v5h6v-5h6v-9h18v9h6v5h6v-5h7v25z" fill="#e6c48b" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M23 11V7h4v3h3V7h4v3h3V7h4v4" fill="#e6c48b" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M27 45V34c0-7 10-7 10 0v11z" fill="#7a5630" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M12 32v5M52 32v5" stroke="#08051a" stroke-width="3" stroke-linecap="round"/></symbol>
<symbol id="jb-dhow" viewBox="0 0 64 48"><path d="M31 33V4" stroke="#08051a" stroke-width="3.4" stroke-linecap="round"/><path d="M29 5C21 11 12 20 7 30c7-2 15-2 22-1z" fill="#fff4d8" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M35 12c8 4 14 10 18 18-6-2-12-2-18-1z" fill="#ffb7c2" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M3 32c10 3 40 4 58-3-1 9-7 16-15 16H18C10 45 4 40 3 32z" fill="#c4742c" stroke="#08051a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/></symbol></defs></svg>
    <div class="jb" id="jb"><div class="jb-pls" id="jbPls"></div><div class="jb-tabs" id="jbTabs"></div><div class="jb-line" id="jbLine"></div><div class="jb-mid" id="jbMid"></div><div class="jb-fetch" id="jbFetch"></div><div class="jb-mine" id="jbMine"></div><div class="jb-say" id="jbSay"></div><div class="jb-end" id="jbEnd"></div></div>
    <div class="jb-all" id="jbAll"></div><div class="jb-tv" id="jbTv" style="display:none"></div>`;
  const q = (id) => root.querySelector('#' + id), esc = api.esc, jb = q('jb');
  const pic = (n, style = '') => `<svg viewBox="0 0 ${{ palm: '60 80', camel: '84 64', tower: '48 56', fort: '64 48', dhow: '64 48' }[n] || '48 48'}" ${style ? `style="${style}"` : ''} aria-hidden="true"><use href="#jb-${n}"/></svg>`;
  const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5.500 5.500L20 6.500"/></svg>';
  const isScreen = () => document.body.classList.contains('tv');
  document.body.classList.add('jb-on');

  let v = null, board = null, tables = null; // the view; the table's layout, which comes once per game
  let drawnFor = 0;    // which game that layout belongs to
  let sel = null;      // what's been picked: { space } or { fetch: n } or { barn: true } or { vat: i }
  let look = '';       // another place than the one in front of you
  let over = null, fresh = {}, busy = 0;
  const drawn = {};    // what each part of the screen last showed, so it's only rebuilt when it changes

  const lobby = GN.screenLobby(api, {
    logo: 'JIBNA', arabic: 'جبنة', tagline: 'Four places, one turning table, and cheese that gets better with age.', rerender: () => render(),
    theme: { ink: '#251a47', shadow: '#08051a', accent: '#d9480f', soft: '#e6dcff', mute: '#6b5a99', logo2: '#ffd23f', faint: '#8f80b8' },
  });

  // ---------- what's what ----------
  const playing = () => !!v && v.phase === 'play';
  const me = () => (v && v.seat !== undefined ? v.players.find((p) => p.seat === v.seat) : null);
  const at = (seat) => v.players.find((p) => p.seat === seat);
  const plain = (n) => String(n).replace(/^🤖\s*/, '');
  const nameOf = (seat, start) => (v.seat === seat ? (start ? 'You' : 'you') : esc(plain((at(seat) || { name: 'Someone' }).name)));
  const list = (seats) => { const n = seats.map((s) => nameOf(s)); return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0]; };
  const dot = (p) => `<i class="jb-dot" style="--who:${p.color}">${p.ai ? '🤖' : esc(plain(p.name).slice(0, 1).toUpperCase())}</i>`;
  const here = () => { const p = me(); return p ? PLACES[p.at] : ''; };
  const shown = () => look || here() || 'souq';
  const space = (id) => board.spaces[id];
  const turns = (n) => `${n} turn${n > 1 ? 's' : ''}`;
  const back = (h) => { const n = h.until - v.turn; return n === 1 ? 'next turn' : `in ${turns(n)}`; };
  const pts = (n) => `${n} point${n === 1 ? '' : 's'}`;
  const can = () => (playing() && v.can) || null;
  const some = (n, good) => `${n} ${good === 'orders' ? `order${n > 1 ? 's' : ''}` : good === 'bricks' ? `brick${n > 1 ? 's' : ''}` : good}`;

  // which spaces can be tapped now, for what's been picked
  function open() {
    const c = can();
    if (!c || look) return [];
    if (sel && sel.vat !== undefined) return c.vats[sel.vat] || [];
    if (sel && (sel.fetch || sel.barn)) return [];
    return c.make;
  }

  function put(id, el, html) { if (drawn[id] === html) return false; drawn[id] = html; el.innerHTML = html; return true; }
  function send(o) { if (busy) return; busy = setTimeout(() => { busy = 0; }, 1200); api.send(o); }

  // ---------- the four places ----------
  function spaceHtml(s, x, y, live) {
    const seat = v.cheese[s.id], own = seat === undefined ? null : at(seat);
    const pos = `--x:${x};--y:${y}`, title = `${TYPE[s.type]} cheese, ${turns(s.age)}${s.fruit ? `, with ${s.fruit === 1 ? 'dates' : 'figs'}` : ''}`;
    if (own) {
      const h = own.helpers.find((k) => k && k.space === s.id), n = h ? h.until - v.turn : 0;
      return `<button class="jb-s full ${fresh.space === s.id ? 'pop' : ''}" data-s="${s.id}" style="${pos};--who:${own.color}" aria-label="${title}: ${esc(own.name)}">${pic('t' + s.type)}${h ? `<i class="hh" style="--who:${own.color}">${pic('helper')}<b>${n}</b></i>` : ''}</button>`;
    }
    const ok = live && open().includes(s.id), on = live && sel && sel.space === s.id, order = me() && playing() && me().orders.some((o) => o.type === s.type && o.age === s.age);
    return `<button class="jb-s t${s.type} ${ok ? 'can' : live && can() ? 'dim' : ''} ${on ? 'on' : ''}" data-s="${s.id}" style="${pos}" aria-label="${title}">${pic('t' + s.type)}<i class="ag">${s.age}</i>${s.fruit ? `<i class="fr">${pic(s.fruit === 1 ? 'fruit' : 'fig')}</i>` : ''}${order ? `<i class="od">${pic('orders')}</i>` : ''}${ok && v.plus && plus(s) ? `<i class="pl">+${plus(s)}</i>` : ''}</button>`;
  }
  // what a cheese would add. Not for the towns: a lead there can be gone the next turn, so it's not worth counting yet
  const plus = (s) => (v.plus && v.plus[s.id] ? (s.place === 'towns' ? 0 : v.plus[s.id][0]) + v.plus[s.id][1] + v.plus[s.id][2] : 0);
  function townWords(s) { // which towns it counts for, and where it would put you
    const lead = [], level = [], names = s.touch.map((t) => board.towns[t].name), all = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);
    for (const t of s.touch) { const n = v.towns[t].n, mine = (n[v.seat] || 0) + 1, best = Math.max(0, ...Object.entries(n).filter(([k]) => Number(k) !== v.seat).map(([, x]) => x)); if (mine > best) lead.push(board.towns[t].name); else if (mine === best) level.push(board.towns[t].name); }
    return `Counts for ${all(names)}: ${lead.length === names.length ? `you'd be ahead${names.length > 1 ? ` in ${names.length > 2 ? 'all three' : 'both'}` : ''}` : lead.length || level.length ? [lead.length ? `ahead in ${all(lead)}` : '', level.length ? `level in ${all(level)}` : ''].filter(Boolean).join(', ') : 'still behind'}.`;
  }
  const mineAt = (f) => me() && board.spaces.some((s) => f(s) && v.cheese[s.id] === v.seat);
  const AWN = ['#ff8a3d', '#22b8a6', '#ff5d8f', '#4f8df7', '#9b6bff', '#e2483d', '#57b846'];
  const awning = (c) => `<svg viewBox="0 0 92 38" preserveAspectRatio="none" aria-hidden="true"><path d="M9 3h74l7 20c0 6-4 10-8.500 10S74 30 74 26c0 4-4 7-9.300 7S55 30 55 26c0 4-4 7-9 7s-9-3-9-7c0 4-4 7-9.300 7S18 30 18 26c0 4-3 7-7.500 7S2 29 2 23z" fill="#fff" stroke="#08051a" stroke-width="3" stroke-linejoin="round"/><path d="M22 4.500h12L31.500 30c-3 2-8 1.500-11-1l-1-4zM58 4.500h12l2.500 20.500-1 4c-3 2.500-8 3-11 1z" fill="${c}"/></svg>`;
  const RUG = [['#e8344e', '#ffd23f'], ['#7a3fa0', '#ffb7d5'], ['#0f8f8a', '#fff4d8'], ['#d9680f', '#fff4d8'], ['#2f62c9', '#ffd23f']];
  const PATCH = [ // the island: Budaiya, Manama, Muharraq, Hamad Town, Isa Town, Riffa
    ['#bfe58a', 'M150 100 149 20C120 10 60 20 40 42 20 66 26 100 18 132c-5 20 0 40 6 49l80 11 24-46z'], ['#ffd98a', 'M150 100 149 20c30-14 66-14 90-4 6 30 2 70 1 103z'],
    ['#ffb7c9', 'M262 14c30-10 70-4 88 20 18 30 10 72-10 96-14 14-36 12-54 6-16-6-28-10-32-24-6-28-2-70 8-98z'], ['#a8dcf5', 'M104 192 24 181c-8 24-6 52 6 74 14 18 40 24 60 20l60-53z'],
    ['#d9c2ff', 'M150 100l90 19c8 14 22 22 30 36 6 20-10 48-34 66l-24 3-62-2-46-30 24-46z'], ['#f7c79b', 'M150 222l62 2 24-3c14 6 40 12 42 34-4 24-40 34-80 36-46 4-84 2-108-16z'],
  ];
  function placeHtml(place, live) {
    const mine = board.spaces.filter((s) => s.place === place);
    let html = '';
    if (place === 'souq') {
      board.stalls.forEach((st, i) => {
        const spots = mine.filter((s) => s.stall === i), [x, y] = STALL[i];
        html += `<div class="jb-stall at ${mineAt((s) => s.place === place && s.stall === i) ? 'mine' : ''}" style="--x:${x};--y:${y}"><div class="body"></div>${awning(AWN[i])}${st.gift ? `<span class="jb-gift">+1 ${pic(st.gift)}</span>` : st.points ? `<span class="jb-gift">+${st.points} pts</span>` : ''}</div>`;
        spots.forEach((s, k) => { const [dx, dy] = ROOM[spots.length][k]; html += spaceHtml(s, x + dx, y + dy, live); });
      });
    } else if (place === 'cafe') {
      const n = mine.length / 2, rows = n <= 6 ? [3, 3] : n <= 8 ? [3, 2, 3] : [3, 2, 3, 2], H = 300 / rows.length;
      let t = 0;
      rows.forEach((k, r) => { for (let i = 0; i < k; i++, t++) {
        const x = 187 + (i - (k - 1) / 2) * 121, y = H * (r + 0.5) - 3, pair = mine.filter((s) => s.table === t), both = me() && pair.every((s) => v.cheese[s.id] === v.seat);
        html += `<div class="jb-table at cen ${both ? 'mine' : ''}" style="--x:${x};--y:${y}"></div>${pair.map((s, j) => spaceHtml(s, x + (j ? 24 : -24), y - 1, live)).join('')}`;
      } });
      if (rows.length === 4) html += pic('p-cafe', 'position:absolute;left:2%;top:31%;width:11%;height:14%') + pic('p-cafe', 'position:absolute;right:2%;bottom:5%;width:11%;height:14%;transform:scaleX(-1)');
      if (rows.length === 3) html += pic('p-cafe', 'position:absolute;left:2.500%;top:42%;width:12%;height:15%') + pic('p-cafe', 'position:absolute;right:2.500%;top:42%;width:12%;height:15%;transform:scaleX(-1)');
    } else if (place === 'kashta') {
      const w = Math.min(288 / board.rows, 330 / board.cols, 68), x0 = 187 - (w * board.cols) / 2, y0 = 150 - (w * board.rows) / 2, side = x0 > 38;
      if (side) html += pic('palm', 'position:absolute;left:0;bottom:1%;width:13%;height:23%') + pic('fire', 'position:absolute;left:1.500%;top:38%;width:9.500%;height:12%') + pic('p-kashta', 'position:absolute;left:.5%;top:2%;width:12.500%;height:16%') + pic('camel', 'position:absolute;right:0;bottom:2%;width:13%;height:14%') + pic('palm', 'position:absolute;right:0;top:0;width:12.500%;height:22%');
      for (let r = 0; r < board.rows; r++) for (let c = 0; c < board.cols; c++) {
        const s = mine.find((x) => x.r === r && x.c === c), [r1, r2] = RUG[(r * 2 + c * 3) % 5];
        html += s ? `<div class="jb-rug at" style="--x:${x0 + c * w};--y:${y0 + r * w};--w:${w};--r1:${r1};--r2:${r2}"><i></i></div>${spaceHtml(s, x0 + (c + 0.5) * w, y0 + (r + 0.5) * w - 1, live)}` : `<div class="jb-rug bask at" style="--x:${x0 + c * w};--y:${y0 + r * w};--w:${w}"><i></i>${pic('basket')}</div>`;
      }
    } else {
      html += `<svg class="jb-map" viewBox="0 0 374 300" aria-hidden="true"><path d="M232 26h36M230 73h34" stroke="#08051a" stroke-width="12"/><path d="M232 26h36M230 73h34" stroke="#f2e6c9" stroke-width="6"/>${PATCH.map(([c, d]) => `<path d="${d}" fill="${c}" stroke="#08051a" stroke-width="3" stroke-linejoin="round"/>`).join('')}</svg>${pic('dhow', 'position:absolute;right:3%;top:56%;width:13%;height:12%')}${pic('fort', 'position:absolute;right:15%;bottom:2.500%;width:0;height:0')}${pic('tower', 'position:absolute;left:58%;top:1.500%;width:0;height:0')}`;
      board.towns.forEach((t, i) => { const [x, y] = TOWN_AT[i], f = v.towns[i].first, c = f.length === 1 ? at(f[0]).color : ''; html += `<span class="jb-town at cen" style="--x:${x};--y:${y}">${esc(t.name)}<b style="${c ? `--who:${c}` : ''}">${t.points}</b></span>`; });
      mine.forEach((s) => { const [x, y] = SPOTS[s.age - 1][s.spot]; html += spaceHtml(s, x, y, live); });
    }
    return html;
  }

  // ---------- drawing ----------
  function drawTop() {
    const many = v.players.length > 3;
    put('pls', q('jbPls'), v.players.map((p) => `<button class="jb-pl ${p.seat === v.seat ? 'me' : ''} ${many ? 'many' : ''}" data-act="scores" aria-label="${esc(p.name)}: ${pts(p.score.total)}, ${p.left} cheeses left">${dot(p)}<span class="tx"><span class="nm" ${api.napSeat(p.seat)}>${p.seat === v.seat ? 'You' : esc(plain(p.name))}</span><small>${p.score.total}${many && p.score.total > 99 ? '' : `<i> pt${p.score.total === 1 ? '' : 's'}</i>`}</small></span><span class="bar"><i style="width:${((v.total - p.left) / v.total) * 100}%"></i></span>${p.fin && playing() ? `<i class="jb-fin">${TICK}</i>` : ''}</button>`).join('') + '<button class="jb-q" data-act="help" aria-label="How to play">?</button>');
    put('tabs', q('jbTabs'), PLACES.map((x) => `<button class="jb-tab ${x === here() ? 'here' : ''} ${look === x ? 'look' : ''}" data-tab="${x}">${pic('p-' + x)}<span>${NAME[x]}</span><i class="dots">${v.players.filter((p) => PLACES[p.at] === x && p.seat !== v.seat).map((p) => `<i style="--who:${p.color}"></i>`).join('')}</i></button>`).join(''));
    put('line', q('jbLine'), lineHtml());
  }
  // how this place is going for you
  function lineHtml() {
    const p = me(), x = shown(), why = ` <button data-act="place">How?</button>`;
    if (!p) return `${NAME[x]}${why}`;
    const s = p.score[x], n = s.count;
    const t = { souq: `<b>${n || 'No'} stall${n === 1 ? '' : 's'}</b>: ${pts(s.points)}.${n < 7 ? ` A new stall: +${tables.souq[n + 1] - tables.souq[n]}.` : ''}`, cafe: `<b>${n || 'No'} pair${n === 1 ? '' : 's'}</b>: ${pts(s.points)}.`, kashta: n ? `<b>${s.groups === 1 ? (n === 1 ? '1 rug' : `1 group of ${n}`) : `${s.groups} groups</b>, largest ${n}<b>`}</b>: ${pts(s.points)}.` : '<b>No rugs yet.</b>', towns: `<b>${n || 'No'} town${n === 1 ? '' : 's'}</b>: ${pts(s.points)}.` }[x];
    return `${look && x !== here() ? `Looking at the ${NAME[x]}. ` : ''}${t}${why}`;
  }

  function drawBoard(turned) {
    const x = shown(), live = !look && !!me() && playing();
    const html = `<div class="jb-b jb-${x} ${turned ? 'turn' : ''}">${placeHtml(x, live)}</div>`;
    put('mid', q('jbMid'), html);
  }

  function drawFetch() {
    const p = me(), x = shown(), good = board.gives[x], c = can();
    if (!p || !playing()) { put('fetch', q('jbFetch'), ''); return; }
    const live = !look, cart = p.ups.find((u) => u.built && u.kind === 'cart' && u.good === good) && live && !v.fetched;
    const barn = p.ups.find((u) => u.kind === 'barn'), bok = live && c && c.barn;
    const spots = [1, 2, 3].map((n) => {
      const who = v.spots[x][n];
      if (who) { const o = at(who.seat); return `<button class="jb-f" disabled aria-label="${esc(o.name)}, ${turns(who.until - v.turn)} more"><span class="hd" style="--who:${o.color}">${pic('helper')}<b>${who.until - v.turn}</b></span><span class="nm">${who.seat === v.seat ? 'You' : esc(plain(o.name))}</span></button>`; }
      const ok = live && c && c.fetch.includes(n);
      return `<button class="jb-f ${ok ? 'can' : ''} ${ok && sel && sel.fetch === n ? 'on' : ''}" data-fetch="${n}" ${ok ? '' : 'disabled'} aria-label="Fetch ${some(n, good)}"><span class="n ${n + (cart ? 1 : 0) > 3 || (n > 2 && barn.built) ? 'lots' : ''}">${pic(good).repeat(n + (cart ? 1 : 0))}</span>${n === 1 ? 'next turn' : `${n} turns`}</button>`;
    }).join('');
    put('fetch', q('jbFetch'), `<span class="jb-fl">Fetch ${good}</span>${spots}${barn.built && live ? `<button class="jb-f ${bok ? 'can' : ''} ${bok && sel && sel.barn ? 'on' : ''}" data-act="barn" ${bok ? '' : 'disabled'} aria-label="Barn: fetch ${some(1, barn.good)}"><span class="n">${pic('barn')}${pic(barn.good)}</span>barn</button>` : ''}`);
  }

  function drawMine() {
    const p = me(), c = can();
    if (!p || !playing()) { put('mine', q('jbMine'), ''); return; }
    const who = sel && (sel.fetch || sel.barn);
    const hs = p.helpers.map((h, i) => `<button class="jb-h ${h ? 'off' : ''} ${!h && who ? 'pick' : ''}" data-h="${i}" style="--who:${p.color}" aria-label="${TYPE[i]} cheese helper, ${h ? `back ${back(h)}` : 'ready'}">${pic('helper')}<span class="ty">${pic('t' + i)}</span>${h ? `<b class="bk">${h.until - v.turn}</b>` : ''}</button>`).join('');
    const go = { milk: c && c.vats.some((x) => x.length), bricks: c && c.build.some(Boolean) };
    const gs = GOODS.map((g) => `<button class="jb-g ${go[g] ? 'go' : ''} ${fresh.goods && fresh.goods.includes(g) ? 'up' : ''}" data-good="${g}" aria-label="${NAME[g]}: ${g === 'orders' ? p.orders.length : p.goods[g]}">${pic(g)}${g === 'orders' ? p.orders.length : p.goods[g]}</button>`).join('');
    put('mine', q('jbMine'), hs + gs);
  }

  const btn = (act, label, cls = '') => `<button class="btn ${cls}" data-act="${act}">${label}</button>`;
  function spaceWords(s) { return `${TYPE[s.type]} cheese${s.fruit ? ` with ${s.fruit === 1 ? 'dates' : 'figs'}` : ''}, ${turns(s.age)}`; }
  // what there is to say: a title, a line (both HTML) and buttons
  function status() {
    const p = me(), c = can(), not = v.players.filter((x) => !x.fin), undo = v.changed ? btn('undo', '↶', 'sm') : '';
    if (!p) return ['You\'re watching', not.length ? `Waiting for ${list(not.map((x) => x.seat))}.` : '', ''];
    if (p.fin) {
      const wait = not.map((x) => x.seat), away = wait.filter((s) => api.awaySeat(s));
      return ['Your turn is done', wait.length ? (away.length === wait.length ? `${list(away)} ${away.length > 1 ? 'are' : 'is'} away. The computer plays if they're not back soon.` : `Waiting for ${list(wait)}. Then the table turns.`) : 'The table turns.', v.idle && api.isHost ? btn('go', 'Go on') : wait.length ? btn('more', 'Not yet') : ''];
    }
    if (look && look !== here()) return [`${NAME[look]}: just looking`, `You're at the ${NAME[here()]} this turn.`, btn('here', 'Go back', 'jb-ok')];
    if (sel && sel.space !== undefined) {
      const s = space(sel.space), seat = v.cheese[s.id];
      if (seat !== undefined) { const o = at(seat), h = o.helpers.find((k) => k && k.space === s.id); return [`${nameOf(seat, true)}: ${spaceWords(s).toLowerCase()}`, h ? `The helper is back ${back(h)}.` : 'Here to stay.', '']; }
      if (c.make.includes(s.id)) {
        const town = s.place === 'towns', [a, f, o] = town ? [0, ...v.plus[s.id].slice(1)] : v.plus[s.id], sum = a + f + o, parts = [a ? `${a} here` : '', f ? `${f} for fruit` : '', o ? `${o} for an order` : ''].filter(Boolean);
        const gift = s.place === 'souq' && board.stalls[s.stall].gift, st = p.ups.find((u) => u.built && u.kind === 'stall' && u.place === s.place), got = [gift, st && st.good].filter(Boolean);
        return [`${spaceWords(s)}${town && !sum ? '' : `: ${sum > 0 ? '+' : ''}${pts(sum)}`}`, `${town ? `${townWords(s)} ` : ''}${parts.length > 1 || (town && sum) ? `${parts.join(', ')}. ` : ''}${got.length ? `You get ${got.map((g) => some(1, g)).join(' and ')}. ` : ''}Your ${TYPE[s.type].toLowerCase()} helper is back ${s.age === 1 ? 'next turn' : `in ${s.age} turns`}.`, btn('make', 'Make it', 'jb-ok')];
      }
      const h = p.helpers[s.type];
      return [spaceWords(s), v.made ? 'You\'ve made your cheese for this turn. Vats come on top.' : h ? `Your ${TYPE[s.type].toLowerCase()} helper is back ${back(h)}.` : s.fruit && !p.goods.fruit ? 'That one needs fruit, and you have none.' : 'Not now.', ''];
    }
    if (sel && sel.vat !== undefined) { const t = p.vats[sel.vat]; return [`Where does the ${TYPE[t.type].toLowerCase()} cheese go?`, `From your vat: ${turns(t.age)} old already, no helper needed.`, btn('cancel', 'Cancel')]; }
    if (sel && (sel.fetch || sel.barn)) return ['Who goes?', sel.barn ? 'Back next turn.' : `Back ${sel.fetch === 1 ? 'next turn' : `in ${sel.fetch} turns`}. Tap a helper.`, btn('cancel', 'Cancel')];
    const good = board.gives[here()], more = [], first = v.turn < 2;
    if (c.vats.some((x) => x.length)) more.push('use a vat (tap your milk)');
    if (c.build.some(Boolean)) more.push('build something (tap your bricks)');
    if (sel && sel.done) return ['No cheese this turn?', 'You can still make one.', `${btn('cancel', 'Back', 'sm')}${btn('done', 'Finish', 'jb-ok')}`];
    const done = btn('done', 'Done', v.made || !c.make.length ? 'jb-ok' : '');
    if (!v.made && c.make.length) return [v.ending ? 'Last turn! Make a cheese' : 'Make a cheese', first ? 'Tap a glowing space. The number is how many turns your helper stays there.' : `Tap a glowing space${!v.fetched && c.fetch.length ? `, or fetch ${good} first` : ''}${more.length ? `. You can also ${more[0]}` : ''}.`, undo + done];
    if (!v.fetched && c.fetch.length) return [v.made ? 'Made! Fetch something too?' : `Fetch ${good}?`, first ? `Send another helper for ${good}: the more, the longer they're away.` : `Send a helper for ${good}${more.length ? `, ${more[0]}` : ''}, or finish.`, undo + done];
    return [more.length ? 'Anything else?' : v.made || v.fetched ? 'That\'s your turn' : 'Nothing to do here', more.length ? `You can still ${more.join(' or ')}.` : 'Then the table turns.', undo + done];
  }

  function totalsHtml() {
    const ps = v.ranking ? v.ranking.map(at) : v.players, row = (k, ic, name) => `<tr><td>${ic}${name}</td>${ps.map((p) => `<td class="${(v.winners || []).includes(p.seat) ? 'win' : ''}">${p.score[k].points}</td>`).join('')}</tr>`;
    return `<table class="jb-tot"><tr><th></th>${ps.map((p) => `<th>${dot(p)}${p.seat === v.seat ? 'You' : esc(plain(p.name))}</th>`).join('')}</tr>${PLACES.map((x) => row(x, pic('p-' + x), NAME[x])).join('')}${row('fruit', pic('fruit'), 'Dates × figs')}${row('orders', pic('orders'), 'Orders')}${row('sign', pic('sign'), 'Sign')}${row('spare', pic('milk'), 'Left over')}<tr class="sum"><td>Total</td>${ps.map((p) => `<td>${p.score.total}</td>`).join('')}</tr></table>`;
  }
  function endHtml() {
    const w = v.winners, won = w.includes(v.seat), first = at(w[0]), second = v.ranking.map(at).find((p) => !w.includes(p.seat));
    const by = second && w.length === 1 ? first.score.total - second.score.total : 0;
    return `<h3>${w.length > 1 ? `${list(w)} share it!`.replace(/^you/, 'You') : won ? '🏆 You win!' : `🏆 ${esc(plain(first.name))} wins!`}</h3><p>${by > 0 ? `${pts(first.score.total)}, ${by} ahead of ${nameOf(second.seat)}.` : second && w.length === 1 ? 'Level on points, but with more cheese made.' : `${pts(first.score.total)}.`}</p>${totalsHtml()}
      ${api.isHost ? `<div class="go">${btn('lobby', 'Players & length', 'ghost')}${btn('start', 'Play again', 'primary')}</div>` : isScreen() ? '' : `<p style="margin-top:9px">Waiting for ${esc(api.hostName)} to start another…</p>`}${lobby.strip()}`;
  }

  // the TV: all four places at once, and who's at each
  function drawTv() {
    const cell = (x) => {
      const here = v.players.filter((p) => PLACES[p.at] === x && playing()), good = board.gives[x];
      return `<div class="jb-cell"><div class="hd">${pic('p-' + x)}${NAME[x]}<span class="gd">${pic(good)}${[1, 2, 3].map((n) => { const s = v.spots[x][n]; return `<i class="${s ? 'on' : ''}" style="${s ? `--who:${at(s.seat).color}` : ''}">${n}</i>`; }).join('')}</span>${here.map((p) => `<span class="who" data-turn="${v.turn}" style="--who:${p.color}">${pic('helper')}<b>${esc(plain(p.name))}</b>${p.fin ? ' ✓' : ''}</span>`).join('')}</div><div class="jb-b jb-${x}">${placeHtml(x, false)}</div></div>`;
    };
    const ps = [...v.players].sort((a, b) => b.score.total - a.score.total), left = Math.min(...v.players.map((p) => p.left)), not = v.players.filter((p) => !p.fin);
    put('all', q('jbAll'), `${cell('souq')}${cell('cafe')}<div class="jb-board"><h2>Turn ${v.turn + 1}</h2>${ps.map((p) => `<div class="pl ${p.fin && playing() ? 'fin' : ''}">${dot(p)}<span class="tx"><span class="nm" ${api.napSeat(p.seat)}>${esc(plain(p.name))}</span><small><span class="dy">${p.dairy} · </span>${p.left} to make</small></span><b>${p.score.total}</b></div>`).join('')}<p>${v.ending ? 'Last turn!' : left < 4 ? `The game ends once somebody has made all their cheese: ${left} to go.` : not.length && not.length < v.players.length ? `Waiting for ${list(not.map((p) => p.seat))}. Then the table turns.` : 'Everybody plays at once, on their phones.'}</p>${v.idle && api.isHost ? btn('go', 'Go on without them') : ''}</div>${cell('towns')}${cell('kashta')}`);
  }

  function render(turned) {
    const tv = q('jbTv'), onTvLobby = isScreen() && (!v || v.phase === 'lobby');
    tv.style.display = onTvLobby ? '' : 'none';
    if (onTvLobby) { q('jbAll').style.display = 'none'; lobby.draw(tv); return; }
    lobby.mark(tv, false);
    if (!v || !v.players || !board) return;
    const ended = v.phase === 'over', big = isScreen() && !ended;
    jb.classList.toggle('ended', ended); jb.style.display = big ? 'none' : ''; q('jbAll').style.display = big ? 'grid' : 'none';
    for (const id of ['jbPls', 'jbTabs', 'jbLine', 'jbMid', 'jbFetch', 'jbMine', 'jbSay']) q(id).style.display = ended || (!me() && ['jbFetch', 'jbMine'].includes(id)) ? 'none' : '';
    q('jbEnd').style.display = ended ? '' : 'none';
    if (big) { drawTv(); fit(); return; }
    if (ended) { put('end', q('jbEnd'), endHtml()); fit(); lobby.fit(q('jbEnd'), 'end', 1); return; }
    drawTop(); drawBoard(turned); drawFetch(); drawMine();
    const [title, sub, buttons] = status();
    put('say', q('jbSay'), `<div class="tx"><b>${title}</b><p>${sub}</p></div>${buttons}`);
    fit();
  }

  // the place takes whatever room is left
  let fitKey = '';
  function fit() {
    if (!v || !v.players) return;
    if (isScreen()) {
      const all = q('jbAll'), cells = [...all.querySelectorAll('.jb-cell')], c = cells[0]; if (!c || !all.clientHeight) return;
      const tall = all.clientHeight > all.clientWidth; all.classList.toggle('tall', tall);
      const css = getComputedStyle(all), head = Math.max(...cells.map((x) => x.firstElementChild.offsetHeight)) + 8;
      const u = Math.min(c.clientWidth / 374, ((tall ? (all.clientHeight - 2 * parseFloat(css.paddingTop) - 2 * parseFloat(css.rowGap) - all.querySelector('.jb-board').offsetHeight) / 2 : c.clientHeight) - head) / 300);
      if (u > 0) all.style.setProperty('--u', `${u.toFixed(3)}px`);
      return;
    }
    const W = jb.clientWidth, H = jb.clientHeight;
    if (!W || !H) return;
    const wide = W > H, big = W >= 1150 && H >= 560;
    jb.classList.toggle('wide', wide); if (v.phase === 'over') return;
    jb.classList.toggle('low', !big && H < 545); jb.classList.toggle('tiny', !wide && H < 440); jb.classList.toggle('roomy', !big && (wide ? H >= 480 && W >= 850 : H - (W - 18) * 0.802 > 345));
    const cs = getComputedStyle(jb), pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom), gap = parseFloat(cs.rowGap) || 0, side = parseFloat(cs.paddingLeft) * 2;
    const others = [...jb.children].filter((e) => e.id !== 'jbMid' && e.offsetParent !== null && e.offsetHeight);
    const u = wide ? Math.min((H - pad - 8) / 300, (W * (wide && !big ? 0.56 : 0.58)) / 374) : Math.max(0.64, Math.min((W - side - 2) / 374, (H - pad - others.reduce((a, e) => a + e.offsetHeight, 0) - gap * others.length - 8) / 300));
    const key = u.toFixed(3);
    if (key !== fitKey) { fitKey = key; jb.style.setProperty('--u', `${key}px`); }
  }
  const ro = new ResizeObserver(() => fit());
  ro.observe(jb); ro.observe(q('jbAll'));

  // ---------- sheets ----------
  function sheet(html, onClick) {
    closeSheet();
    over = document.createElement('div'); over.className = 'jb-over';
    over.innerHTML = `<div class="in" role="dialog">${html}</div>`;
    over.addEventListener('click', (e) => { if (e.target === over || e.target.closest('[data-x]')) closeSheet(); else if (onClick) onClick(e); });
    root.append(over);
  }
  function closeSheet() { if (over) { over.remove(); over = null; } }
  const okRow = '<button class="btn primary block" data-x>Got it</button>', li = (ic, text, cls = '') => `<li class="${cls}">${ic}<span>${text}</span></li>`;
  const cheeseWords = (t) => `${TYPE[t.type]} cheese, ${turns(t.age)} old`;

  function openGood(good) {
    const p = me(), c = can();
    if (!p) return;
    if (good === 'milk') {
      sheet(`<h3>${pic('milk')}Your vats</h3><p>A full vat is an extra cheese, on top of the one your helper makes. It goes to the place in front of you, and no helper has to stay. Each vat works once.</p><ul>${p.vats.map((t, i) => { const ok = c && c.vats[i].length, why = t.used ? 'Used' : p.goods.milk < t.milk ? '' : c ? 'No room here' : ''; return `<li class="${t.used ? 'off' : ''}">${pic('t' + t.type)}<span><b>${cheeseWords(t)}</b>${why ? `<br>${why}` : ''}</span>${ok ? `<button class="btn jb-ok" data-vat="${i}">Use ${t.milk} milk</button>` : `<i class="need">${t.milk}${pic('milk')}</i>`}</li>`; }).join('')}</ul>${okRow}`,
        (e) => { const b = e.target.closest('[data-vat]'); if (b) { sel = { vat: Number(b.dataset.vat) }; look = ''; closeSheet(); api.sound('tap'); render(); } });
    } else if (good === 'bricks') {
      const text = { barn: (u) => `<b>Barn.</b> Once a turn, a helper can fetch ${some(1, u.good)} there and is back the next turn.`, cart: (u) => `<b>Cart.</b> The first time you fetch ${u.good} in a turn, you get one more.`, stall: (u) => `<b>Stall.</b> Every cheese you make at the ${NAME[u.place]} brings you ${some(1, u.good)}.`, sign: (u) => `<b>Sign.</b> At the end, a point for ${u.good === 'orders' ? 'every order you delivered' : u.good === 'milk' ? 'all the milk you used' : u.good === 'fruit' ? 'all the fruit you used' : 'every brick you used'}: ${p.used[u.good]} so far.` };
      sheet(`<h3>${pic('bricks')}Your ${esc(p.dairy.toLowerCase())}</h3><p>Two bricks for each improvement. They last all game.</p><ul>${p.ups.map((u, i) => `<li>${pic(u.kind)}<span>${text[u.kind](u)}</span>${u.built ? '<i class="need">Built ✓</i>' : c && c.build[i] ? `<button class="btn jb-ok" data-up="${i}">Build</button>` : `<i class="need">${u.bricks}${pic('bricks')}</i>`}</li>`).join('')}</ul>${okRow}`,
        (e) => { const b = e.target.closest('[data-up]'); if (b) { api.send({ a: 'build', up: Number(b.dataset.up) }); api.sound('kick'); closeSheet(); } });
    } else if (good === 'orders') {
      const card = (o, cls = '') => `<div class="jb-ord ${cls}">${pic('t' + o.type)}${TYPE[o.type]}, ${turns(o.age)}<br>${pts(tables.order[o.age - 1])}</div>`;
      sheet(`<h3>${pic('orders')}Your orders</h3><p>Make exactly this cheese, anywhere, and the order is delivered by itself. Spaces that would do have a little ticket on them.</p>${p.orders.length ? `<div class="ords">${p.orders.map((o) => card(o)).join('')}</div>` : '<p>You have none now. Fetch some at the place that has orders.</p>'}${p.done.length ? `<p>Delivered: ${pts(p.score.orders.points)}</p><div class="ords">${p.done.map((o) => card(o, 'done')).join('')}</div>` : ''}${okRow}`);
    } else {
      sheet(`<h3>${pic('fruit')}Fruit</h3><p>Some spaces want fruit with the cheese: dates or figs. Any fruit you have will do for either.</p><p>At the end your date cheeses are multiplied by your fig cheeses: <b>${p.score.fruit.dates} × ${p.score.fruit.figs} = ${pts(p.score.fruit.points)}</b> so far. So make some of both.</p>${okRow}`);
    }
  }
  function openPlace(x) {
    const p = me(), n = p ? p.score[x].count : -1, steps = (a, from) => `<div class="steps">${a.map((k, i) => `<span class="${i + from === n ? 'now' : ''}">${i + from}<b>${k}</b></span>`).join('')}</div>`;
    const body = {
      souq: `<p><b>Get your cheese onto as many different stalls as you can.</b> Points for the number of stalls:</p>${steps(tables.souq.slice(1), 1)}<p>What a stall's roof says comes on top: goods straight away, or points for each cheese there.</p>`,
      cafe: `<p><b>Both plates at one table are a pair.</b> The more pairs you have, the more every plate of yours is worth, wherever it is:</p><table class="jb-tot" style="margin-bottom:10px"><tr><th>Pairs</th><th>1 turn</th><th>2 turns</th><th>3 turns</th></tr>${tables.cafe.map((r, i) => `<tr class="${i === Math.min(4, n) ? 'win' : ''}"><td>${i}${i === 4 ? '+' : ''}</td>${r.map((k) => `<td>${k}</td>`).join('')}</tr>`).join('')}</table>`,
      kashta: `<p><b>Rugs side by side make a group</b> (not corner to corner). The shared baskets count as everybody's, so older cheese starts with company. Every group of yours counts:</p>${steps(tables.kashta.slice(1, 9), 1)}`,
      towns: '<p><b>The most cheese around a town wins it</b> and gets the points on its name plate. If it\'s a tie, each gets half.</p><p>One-turn cheese counts for one town, two-turn cheese for two, three-turn cheese for three. The colour of the number shows who\'s ahead.</p>',
    }[x];
    sheet(`<h3>${pic('p-' + x)}${NAME[x]}</h3>${body}${okRow}`);
  }
  function openScores() { sheet(`<h3>If the game ended now</h3>${totalsHtml()}<p style="margin-top:10px">It ends with the turn in which somebody makes their last cheese. ${v.players.map((p) => `${nameOf(p.seat, true)}: ${p.left} left`).join(', ')}.</p>${okRow}`); }
  function openHelp() {
    sheet(`<h3>${pic('t1')}Four places, one table</h3><p>Everyone plays at the same time, each at the place in front of them. When all are done, the table turns.</p><ul>
      ${li(pic('helper', '--who:#2fd08f'), '<b>Each turn, make one cheese and fetch goods once.</b> Both take a helper. You have three, one for each kind of cheese; any of them can fetch.')}
      ${li(pic('clock').replace('48 48', '24 24'), '<b>The number is the time.</b> A 3-turn cheese is worth more, but your helper is away for three turns. The same goes for goods: three milk, three turns.')}
      ${li(pic('milk'), '<b>Milk</b> fills vats: extra cheese without a helper. <b>Bricks</b> improve your dairy.')}
      ${li(pic('fruit'), '<b>Fruit</b> goes with some cheeses. <b>Orders</b> are points for making exactly that cheese.')}
      ${li(pic('p-souq'), 'Every place has its own way to score. Tap <b>How?</b> under its name.')}
      ${li('<svg viewBox="0 0 48 48"><text x="24" y="37" text-anchor="middle" font-size="36">🏁</text></svg>', `<b>The end:</b> the turn in which somebody makes their last cheese (${v && v.total ? v.total : '15'} each).`)}
    </ul>${okRow}`);
  }

  // ---------- taps ----------
  root.addEventListener('click', (e) => {
    if (over && over.contains(e.target)) return;
    const a = e.target.closest('[data-act]'), s = e.target.closest('[data-s]'), tab = e.target.closest('[data-tab]'), f = e.target.closest('[data-fetch]'), h = e.target.closest('[data-h]'), g = e.target.closest('[data-good]');
    if (!v) return;
    if (a) {
      const act = a.dataset.act;
      if (act === 'help') openHelp(); else if (act === 'scores') openScores(); else if (act === 'place') openPlace(shown());
      else if (act === 'here') { look = ''; sel = null; render(); }
      else if (act === 'cancel') { sel = null; render(); }
      else if (act === 'make') { if (sel && sel.space !== undefined) send({ a: 'make', space: sel.space }); }
      else if (act === 'barn') { sel = sel && sel.barn ? null : { barn: true }; soleHelper(); render(); }
      else if (act === 'done' && can() && !v.made && can().make.length && !(sel && sel.done)) { sel = { done: true }; render(); }
      else if (['done', 'more', 'undo', 'go'].includes(act)) { sel = null; send({ a: act }); }
      else if (act === 'start' || act === 'lobby') api.send({ a: act });
      else { lobby.click(act); return; }
      api.sound('tap'); return;
    }
    if (isScreen()) return;
    if (tab) { if (!look && tab.dataset.tab === here()) { openPlace(here()); api.sound('tap'); return; } look = tab.dataset.tab === here() ? '' : tab.dataset.tab; sel = null; api.sound('tap'); render(); return; }
    if (g) { openGood(g.dataset.good); api.sound('tap'); return; }
    if (!playing() || !me()) return;
    if (f) { const n = Number(f.dataset.fetch); sel = sel && sel.fetch === n ? null : { fetch: n }; soleHelper(); api.sound('tap'); render(); return; }
    if (h) {
      const i = Number(h.dataset.h);
      if (sel && (sel.fetch || sel.barn) && can() && can().ready.includes(i)) { goFetch(i); return; }
      const k = me().helpers[i];
      api.toast(`${TYPE[i]} cheese helper: ${k ? `back ${back(k)}` : 'ready'}`); return;
    }
    if (s) {
      const id = Number(s.dataset.s);
      if (sel && sel.vat !== undefined && open().includes(id)) { send({ a: 'vat', vat: sel.vat, space: id }); sel = null; api.sound('tap'); return; }
      if (sel && sel.space === id && can() && can().make.includes(id)) { send({ a: 'make', space: id }); api.sound('tap'); return; } // a second tap makes it
      if (!look) { sel = sel && sel.space === id ? null : { space: id }; api.sound('tap'); render(); } else { const o = v.cheese[id]; api.toast(o === undefined ? spaceWords(space(id)) : `${nameOf(o, true)}: ${spaceWords(space(id)).toLowerCase()}`); }
    }
  });
  function soleHelper() { const c = can(); if (sel && (sel.fetch || sel.barn) && c && c.ready.length === 1) goFetch(c.ready[0]); } // only one can go: off they go
  function goFetch(i) { send(sel.barn ? { a: 'barn', helper: i } : { a: 'fetch', n: sel.fetch, helper: i }); sel = null; api.sound('tap'); }

  root.__jb = () => ({ v, sel, look, board }); // test hook (read-only)
  return {
    update(nv, prev) {
      const was = v; v = nv; clearTimeout(busy); busy = 0; fresh = {};
      if (v.board) { board = v.board; tables = v.tables; drawnFor = v.game; }
      if (!v.players) { board = null; sel = null; look = ''; closeSheet(); render(); return; }
      if (!board || drawnFor !== v.game) { api.send({ a: 'board' }); return; } // this phone hasn't got the table's layout
      const same = !!was && !!was.players && was.game === v.game, turned = same && was.turn !== v.turn, l = v.last, moved = same && l && (!was.last || was.last.n !== l.n);
      if (!same || turned) { sel = null; look = ''; if (over && over.querySelector('[data-vat],[data-up]')) closeSheet(); }
      if (sel && sel.space !== undefined && v.cheese[sel.space] !== undefined) sel = null;
      if (moved && l.kind === 'made') { fresh.space = l.space; if (l.seat === v.seat) api.sound('drop'); }
      const p = me(), o = same && was.seat === v.seat && v.seat !== undefined ? was.players.find((x) => x.seat === v.seat) : null;
      if (p && o) {
        fresh.goods = GOODS.filter((g) => (g === 'orders' ? p.orders.length > o.orders.length : p.goods[g] > o.goods[g]));
        if (fresh.goods.length && !turned) api.sound('hit');
        if (p.done.length > o.done.length) { api.sound('perfect'); api.toast(`Order delivered: +${pts(tables.order[p.done[p.done.length - 1].age - 1])}`); }
        if (p.ups.filter((u) => u.built).length > o.ups.filter((u) => u.built).length) api.sound('score');
      }
      if (turned && playing()) { api.sound('splash'); if (p) api.vibrate(35); if (v.ending && !was.ending) api.toast('Last turn!'); }
      if (same && was.phase === 'play' && v.phase === 'over') { closeSheet(); setTimeout(() => api.sound(!p || v.winners.includes(v.seat) ? 'win' : 'lose'), 300); }
      render(turned);
    },
    room() { render(); },
    ownLobby: () => isScreen() && !!v && v.phase === 'lobby',
    panelExtra: () => (v && v.phase === 'lobby' ? `<button class="btn ghost block" style="margin-top:12px" data-act="help">❓ How to play</button><div class="jb-note">${api.setting('length') === 'short' ? '<b>Short:</b> 10 cheeses each, about 9 turns.' : '<b>Full:</b> 15 cheeses each, about 14 turns. For a first game, Short is easier.'}</div>` : ''),
    panelClick(e) { if (e.target.closest('[data-act="help"]')) { openHelp(); api.sound('tap'); } },
    myTurn: () => playing() && !!me() && !me().fin,
    destroy() { ro.disconnect(); clearTimeout(busy); lobby.destroy(); document.body.classList.remove('jb-on'); },
  };
});
