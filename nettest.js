'use strict';
// LAN connection diagnostic for LAN Table Tennis. Standalone: needs only Node.js.
// Run:  node nettest.js        (close the game server first so port 3000 is free)
//
// 1. Checks this computer: network addresses, Windows network profile, firewall rules for Node.
// 2. Starts a test server on the game's port and prints a link.
// 3. Open the link on the phone/laptop that can't connect. Every visit is logged here.
//    If NOTHING is logged when the phone opens the link, the phone's request never reached
//    this computer: it's the firewall or the network, not the game.

const http = require('http');
const os = require('os');
const crypto = require('crypto');
const { execFile } = require('child_process');

const PORT = Number(process.env.PORT) || 3000;
const isWin = process.platform === 'win32';
const G = '\x1b[32m', Y = '\x1b[33m', R = '\x1b[31m', B = '\x1b[1m', D = '\x1b[2m', X = '\x1b[0m';
const ok = (s) => console.log(`  ${G}OK${X}    ${s}`);
const warn = (s) => console.log(`  ${Y}WARN${X}  ${s}`);
const bad = (s) => console.log(`  ${R}FAIL${X}  ${s}`);
const info = (s) => console.log(`        ${D}${s}${X}`);
const head = (s) => console.log(`\n${B}${s}${X}`);
const problems = [];

// ---------- 1. addresses ----------
const VIRTUAL = /vethernet|virtualbox|vmware|vmnet|hyper-v|wsl|docker|tailscale|zerotier|hamachi|vpn|tap-|tun|loopback|bluetooth/i;

function addresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      let kind = 'real';
      if (VIRTUAL.test(name)) kind = 'virtual';
      else if (a.address.startsWith('169.254.')) kind = 'nodhcp';
      out.push({ name, ip: a.address, kind });
    }
  }
  return out;
}

// ---------- 2. Windows checks ----------
function ps(script, timeout = 25000) {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script],
      { timeout, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => {
        if (err && !stdout) return resolve({ error: err.message.split('\n')[0] });
        const txt = String(stdout).trim();
        if (!txt) return resolve({ data: [] });
        try { const j = JSON.parse(txt); resolve({ data: Array.isArray(j) ? j : [j] }); }
        catch { resolve({ error: 'could not read PowerShell output' }); }
      });
  });
}

async function windowsChecks(realAdapters) {
  head('Windows network profile');
  const prof = await ps('Get-NetConnectionProfile | Select-Object Name,InterfaceAlias,@{n="Category";e={"$($_.NetworkCategory)"}} | ConvertTo-Json');
  let publicNet = false;
  if (prof.error) warn(`Could not read network profile (${prof.error})`);
  else {
    for (const p of prof.data) {
      const isVirtual = VIRTUAL.test(p.InterfaceAlias || '');
      const line = `${p.InterfaceAlias}  →  "${p.Name}" is ${p.Category}`;
      if (p.Category === 'Public' && !isVirtual) {
        bad(line);
        publicNet = true;
        problems.push('Your Wi-Fi is set to PUBLIC. Windows blocks incoming connections on Public networks by default.\n' +
          '        Fix: Settings > Network & internet > Wi-Fi > (your network) > Network profile type: Private.');
      } else if (isVirtual) info(line + '  (virtual adapter, ignore)');
      else ok(line);
    }
  }

  head('Windows Firewall');
  const fw = await ps('Get-NetFirewallProfile | Select-Object Name,@{n="Enabled";e={"$($_.Enabled)"}},@{n="Inbound";e={"$($_.DefaultInboundAction)"}} | ConvertTo-Json');
  if (fw.error) warn(`Could not read firewall profiles (${fw.error})`);
  else for (const f of fw.data) info(`${f.Name} profile: firewall ${f.Enabled === 'True' ? 'on' : 'OFF'}, default inbound ${f.Inbound}`);

  const rules = await ps(
    'Get-NetFirewallApplicationFilter -PolicyStore ActiveStore | Where-Object { $_.Program -like "*node*" } | ForEach-Object {' +
    ' $r = $_ | Get-NetFirewallRule; foreach ($x in @($r)) { [pscustomobject]@{ Name=$x.DisplayName; Enabled="$($x.Enabled)";' +
    ' Dir="$($x.Direction)"; Action="$($x.Action)"; Profile="$($x.Profile)"; Program=$_.Program } } } | ConvertTo-Json', 45000);
  const exe = process.execPath.toLowerCase();
  if (rules.error) { warn(`Could not read firewall rules (${rules.error})`); return; }
  const inbound = rules.data.filter((r) => r.Dir === 'Inbound' && r.Enabled === 'True');
  const mine = inbound.filter((r) => String(r.Program).toLowerCase() === exe);
  const blocks = mine.filter((r) => r.Action === 'Block');
  const allows = mine.filter((r) => r.Action === 'Allow');
  info(`Node running from: ${process.execPath}`);
  if (!mine.length) {
    bad('No inbound firewall rule for THIS node.exe.');
    if (inbound.length) info(`(There are rules for a different node.exe: ${[...new Set(inbound.map((r) => r.Program))].join(', ')})`);
    problems.push('Windows Firewall has no rule allowing this node.exe. Add one (run PowerShell as Administrator):\n' +
      `        New-NetFirewallRule -DisplayName "LAN Table Tennis" -Direction Inbound -Program "${process.execPath}" -Action Allow -Profile Private`);
  }
  for (const r of allows) ok(`Allow rule "${r.Name}" (profiles: ${r.Profile})`);
  for (const r of blocks) bad(`BLOCK rule "${r.Name}" (profiles: ${r.Profile})`);
  if (blocks.length) {
    problems.push('There is a BLOCK rule for node.exe. Block always wins over Allow, so your allow change did nothing.\n' +
      '        This happens when someone clicks Cancel on the firewall popup. Remove it (PowerShell as Administrator):\n' +
      `        Get-NetFirewallApplicationFilter | Where-Object { $_.Program -eq "${process.execPath}" } | Get-NetFirewallRule | Where-Object { $_.Direction -eq "Inbound" -and $_.Action -eq "Block" } | Remove-NetFirewallRule`);
  }
  if (allows.length && !blocks.length && publicNet && !allows.some((r) => /Public|Any/.test(r.Profile))) {
    warn('Your allow rule does not cover Public networks, and your Wi-Fi is Public (see above).');
  }
}

// ---------- 3. test server ----------
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
function frame(text) {
  const d = Buffer.from(text);
  const h = d.length < 126 ? Buffer.from([0x81, d.length]) : Buffer.from([0x81, 126, d.length >> 8, d.length & 255]);
  return Buffer.concat([h, d]);
}
function unframe(buf) { // single small masked text frame is all the test page sends
  if (buf.length < 6) return null;
  const len = buf[1] & 0x7f; if (len > 125) return null;
  const m = buf.subarray(2, 6), p = Buffer.from(buf.subarray(6, 6 + len));
  for (let i = 0; i < p.length; i++) p[i] ^= m[i & 3];
  return { op: buf[0] & 0x0f, text: p.toString() };
}

const seen = new Map();
function who(req) { return (req.socket.remoteAddress || '?').replace('::ffff:', ''); }
function stamp() { return new Date().toTimeString().slice(0, 8); }

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Connection test</title><style>
body{font:17px/1.45 system-ui,sans-serif;background:#0d1b2a;color:#e8eef5;margin:0;padding:24px 16px}
.c{max-width:460px;margin:auto}h1{font-size:22px;margin:0 0 16px}
.r{display:flex;gap:12px;align-items:flex-start;padding:12px 14px;border:1px solid #24405e;border-radius:12px;margin:8px 0}
.i{font-weight:800;width:1.5em;flex:none}.ok{color:#3ddc97}.no{color:#ff5d73}.wait{color:#8aa1b8}
small{color:#8aa1b8;display:block}</style></head><body><div class="c">
<h1>LAN connection test</h1>
<div class="r"><span class="i ok">✓</span><div>This page loaded, so this device <b>can reach the host</b> over the network.<small>The host window should show a line with this device's address.</small></div></div>
<div class="r"><span class="i wait" id="wi">…</span><div id="wt">Testing live connection (WebSocket)…</div></div>
<div class="r"><span class="i wait" id="li">…</span><div id="lt">Measuring delay…</div></div>
<p id="v" style="margin-top:18px"></p></div><script>
const $=id=>document.getElementById(id);
function set(i,cls,sym,t,html){$(i+'i').className='i '+cls;$(i+'i').textContent=sym;$(i+'t').innerHTML=html||t;}
function report(o){fetch('/report',{method:'POST',body:JSON.stringify(Object.assign({ua:navigator.userAgent},o))}).catch(()=>{});}
let done=false;const ws=new WebSocket('ws://'+location.host+'/ws');const times=[];
const to=setTimeout(()=>{if(done)return;done=true;set('w','no','✗','','<b>Live connection failed.</b><small>The page loads but WebSockets are blocked. Usually a proxy, VPN or security app on this device. Turn it off and retry.</small>');set('l','no','–','','–');report({ws:false});$('v').textContent='Result: the game cannot run on this device until WebSockets work.';},5000);
ws.onopen=()=>{set('w','ok','✓','','<b>Live connection works.</b>');ping();};
function ping(){ws.send(String(performance.now()));}
ws.onmessage=e=>{times.push(performance.now()-Number(e.data));if(times.length<20)return ping();clearTimeout(to);done=true;
 times.sort((a,b)=>a-b);const med=times[10],max=times[19];const good=med<40;
 set('l',good?'ok':'no',good?'✓':'!','','<b>Delay '+med.toFixed(0)+' ms</b> (worst '+max.toFixed(0)+' ms)<small>'+(good?'Fine for the game.':'High for a local network. Move closer to the router or avoid 2.4 GHz congestion.')+'</small>');
 $('v').innerHTML='<b>Result: everything works.</b> Start the game server and open the same address with port '+location.port+'.';report({ws:true,median:Math.round(med),max:Math.round(max)});ws.close();};
ws.onerror=()=>{};
</script></body></html>`;

function startServer() {
  const server = http.createServer((req, res) => {
    const ip = who(req);
    if (req.method === 'POST' && req.url === '/report') {
      let body = '';
      req.on('data', (c) => { if (body.length < 4000) body += c; });
      req.on('end', () => {
        let r = {}; try { r = JSON.parse(body); } catch {}
        const dev = /iPhone|iPad/.test(r.ua) ? 'iPhone/iPad' : /Android/.test(r.ua) ? 'Android' : /Windows/.test(r.ua) ? 'Windows' : /Mac/.test(r.ua) ? 'Mac' : 'device';
        if (r.ws) console.log(`  ${G}[${stamp()}] ${ip} (${dev}): full test passed — live connection OK, delay ${r.median} ms (worst ${r.max} ms)${X}`);
        else console.log(`  ${R}[${stamp()}] ${ip} (${dev}): page loaded but WebSocket FAILED — a VPN/proxy/security app on that device is likely blocking it${X}`);
        res.end('ok');
      });
      return;
    }
    if (req.url === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    const first = !seen.has(ip);
    seen.set(ip, Date.now());
    const local = ip === '127.0.0.1' || addresses().some((a) => a.ip === ip);
    console.log(`  ${G}[${stamp()}] REACHED: ${ip}${local ? ' (this computer)' : ''} opened the test page${first && !local ? ' ← the network path works for this device' : ''}${X}`);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(PAGE);
  });
  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    if (!key) { socket.destroy(); return; }
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
      crypto.createHash('sha1').update(key + GUID).digest('base64') + '\r\n\r\n');
    socket.setNoDelay(true);
    socket.on('data', (d) => { const f = unframe(d); if (!f) return; if (f.op === 8) socket.end(); else if (f.op === 1) socket.write(frame(f.text)); });
    socket.on('error', () => {});
  });
  return server;
}

function selfTest(ip) {
  return new Promise((resolve) => {
    const req = http.get({ host: ip, port: PORT, path: '/', timeout: 3000 }, (res) => { res.resume(); resolve(res.statusCode === 200); });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

// ---------- main ----------
(async () => {
  console.log(`\n${B}LAN Game Night — connection test${X}  ${D}(Node ${process.version}, ${os.platform()})${X}`);

  head('Network addresses on this computer');
  const all = addresses();
  const real = all.filter((a) => a.kind === 'real');
  for (const a of all) {
    if (a.kind === 'real') ok(`${a.ip}  (${a.name})`);
    else if (a.kind === 'nodhcp') bad(`${a.ip}  (${a.name}) — no address from the router; this adapter is not really connected`);
    else info(`${a.ip}  (${a.name}) — virtual adapter, NOT reachable from phones`);
  }
  if (!real.length) {
    bad('No real Wi-Fi/Ethernet address found.');
    problems.push('This computer has no usable network address. Connect it to the same Wi-Fi as the other devices.');
  }
  if (all.some((a) => a.kind === 'virtual')) {
    info('Common mistake: using a vEthernet/WSL/VirtualBox address (often 172.x or 192.168.56.x). Use the OK one above.');
  }
  if (real.length > 1) warn('More than one real adapter. Use the one on the same network as the phone (usually Wi-Fi).');

  if (isWin) await windowsChecks(real);
  else info('\n(Firewall checks are Windows-only. On Mac: System Settings > Network > Firewall > allow node.)');

  head(`Test server on port ${PORT}`);
  const server = startServer();
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
      bad(`Port ${PORT} is already in use — probably the game server is still running. Close it and run this again.`);
      info(`(Or test another port: set PORT=3001 && node nettest.js — but the game uses ${PORT}, so ${PORT} is the one that matters.)`);
    } else bad(e.message);
    process.exit(1);
  });
  await new Promise((r) => server.listen(PORT, '0.0.0.0', r));
  ok(`Listening on all addresses, port ${PORT}`);
  for (const a of real) {
    if (await selfTest(a.ip)) ok(`This computer can open http://${a.ip}:${PORT}`);
    else bad(`This computer cannot even open its own address ${a.ip}:${PORT}`);
  }
  info('(Self-test proves the server is listening. It does NOT prove the firewall lets phones in — only the phone test does.)');

  if (problems.length) {
    head(`${R}Found ${problems.length} likely cause${problems.length > 1 ? 's' : ''}:${X}`);
    problems.forEach((p, i) => console.log(`  ${i + 1}. ${p}`));
  } else {
    head(`${G}No problems found on this computer.${X}`);
  }

  head('NOW TEST FROM THE OTHER DEVICE');
  for (const a of real) console.log(`  Open on the phone:  ${B}http://${a.ip}:${PORT}${X}`);
  console.log(`
  Then watch this window:
  ${G}• A green "REACHED" line appears${X}   → network and firewall are fine. The page shows if live play works.
  ${R}• Nothing appears, page spins/fails${X} → the phone's request never got here:
       1. Is the phone on the SAME Wi-Fi? (not mobile data, not a "guest" or 5G/2.4G network with a different name)
       2. Turn off any VPN on the phone and on this laptop.
       3. Guest, office, hotel or campus Wi-Fi usually blocks device-to-device traffic. Try a phone hotspot:
          connect this laptop to the phone's hotspot, rerun this test, open the new address on the phone.
       4. Still nothing? Turn Windows Firewall off for 1 minute and reload the page on the phone.
          If it works with the firewall off, the firewall is the cause — turn it back ON and fix the rule above.
       5. Third-party antivirus (Norton, McAfee, Kaspersky, Avast...) has its own firewall that ignores Windows' rules.

  Press Ctrl+C to stop.
`);
})();
