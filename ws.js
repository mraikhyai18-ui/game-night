'use strict';
// Minimal RFC 6455 WebSocket server so the game has zero npm dependencies.
// Supports text frames, fragmentation, ping/pong and close. No extensions.

const crypto = require('crypto');
const { EventEmitter } = require('events');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_PAYLOAD = 64 * 1024; // game messages are tiny; refuse anything big

function acceptKey(key) {
  return crypto.createHash('sha1').update(key + GUID).digest('base64');
}

function encodeFrame(payload, opcode = 1, mask = false) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload));
  const len = data.length;
  const hdr = len < 126 ? 2 : len < 65536 ? 4 : 10;
  const mlen = mask ? 4 : 0;
  const buf = Buffer.alloc(hdr + mlen + len);
  buf[0] = 0x80 | opcode;
  if (len < 126) buf[1] = len;
  else if (len < 65536) { buf[1] = 126; buf.writeUInt16BE(len, 2); }
  else { buf[1] = 127; buf.writeBigUInt64BE(BigInt(len), 2); }
  if (mask) {
    buf[1] |= 0x80;
    const m = crypto.randomBytes(4);
    m.copy(buf, hdr);
    for (let i = 0; i < len; i++) buf[hdr + 4 + i] = data[i] ^ m[i & 3];
  } else {
    data.copy(buf, hdr);
  }
  return buf;
}

class FrameParser {
  constructor(max = MAX_PAYLOAD) {
    this.buf = Buffer.alloc(0);
    this.max = max;
    this.frags = null;
    this.fragOp = 0;
    this.fragLen = 0;
  }

  push(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    const out = [];
    for (;;) {
      if (this.buf.length < 2) break;
      const b0 = this.buf[0], b1 = this.buf[1];
      const fin = (b0 & 0x80) !== 0;
      const op = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) {
        if (this.buf.length < 4) break;
        len = this.buf.readUInt16BE(2); off = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) break;
        const big = this.buf.readBigUInt64BE(2);
        if (big > BigInt(this.max)) throw new Error('frame too large');
        len = Number(big); off = 10;
      }
      if (len > this.max) throw new Error('frame too large');
      const start = off + (masked ? 4 : 0);
      const need = start + len;
      if (this.buf.length < need) break;
      const payload = Buffer.from(this.buf.subarray(start, need));
      if (masked) {
        const m = this.buf.subarray(off, off + 4);
        for (let i = 0; i < len; i++) payload[i] ^= m[i & 3];
      }
      this.buf = this.buf.subarray(need);

      if (op === 0) { // continuation
        if (!this.frags) throw new Error('unexpected continuation');
        this.fragLen += len;
        if (this.fragLen > this.max) throw new Error('message too large');
        this.frags.push(payload);
        if (fin) { out.push({ opcode: this.fragOp, payload: Buffer.concat(this.frags) }); this.frags = null; }
      } else if (op < 8 && !fin) { // first fragment
        this.frags = [payload]; this.fragOp = op; this.fragLen = len;
      } else {
        out.push({ opcode: op, payload });
      }
    }
    return out;
  }
}

class WSConnection extends EventEmitter {
  constructor(socket) {
    super();
    this.socket = socket;
    this.open = true;
    this.alive = true;
    this.parser = new FrameParser();
    socket.setNoDelay(true);
    socket.on('data', (d) => this._onData(d));
    socket.on('close', () => this._closed());
    socket.on('error', () => this._closed());
  }

  _onData(chunk) {
    let frames;
    try { frames = this.parser.push(chunk); }
    catch { this.terminate(); return; }
    for (const f of frames) {
      switch (f.opcode) {
        case 1: this.emit('message', f.payload.toString('utf8')); break;
        case 2: break; // binary: unused
        case 8: this.close(); break;
        case 9: this._write(encodeFrame(f.payload, 10)); break;
        case 10: this.alive = true; break;
      }
    }
  }

  _write(buf) {
    if (!this.open) return;
    try { this.socket.write(buf); } catch { this._closed(); }
  }

  send(text) { this._write(encodeFrame(text, 1)); }
  ping() { this._write(encodeFrame(Buffer.alloc(0), 9)); }

  close() {
    if (!this.open) return;
    this._write(encodeFrame(Buffer.from([0x03, 0xe8]), 8));
    this.socket.end();
    setTimeout(() => this.socket.destroy(), 3000).unref(); // the other side may be long gone and never say goodbye
    this._closed();
  }

  terminate() { this.socket.destroy(); this._closed(); }

  _closed() {
    if (!this.open) return;
    this.open = false;
    this.emit('close');
  }
}

function handleUpgrade(req, socket, head) {
  const key = req.headers['sec-websocket-key'];
  const upgrade = (req.headers.upgrade || '').toLowerCase();
  if (upgrade !== 'websocket' || !key) {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    return null;
  }
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${acceptKey(key)}\r\n\r\n`
  );
  const conn = new WSConnection(socket);
  // defer so the caller can attach 'message' listeners first
  if (head && head.length) process.nextTick(() => conn._onData(head));
  return conn;
}

module.exports = { acceptKey, encodeFrame, FrameParser, WSConnection, handleUpgrade };
