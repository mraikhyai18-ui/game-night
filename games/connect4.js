'use strict';
const { isHere } = require('./away');
const COLS = 7, ROWS = 6;

function findWin(b) {
  const at = (c, r) => (c >= 0 && c < COLS && r >= 0 && r < ROWS ? b[r * COLS + c] : -1);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const v = at(c, r);
      if (v < 0) continue;
      for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
        const line = [];
        for (let k = 0; k < 4 && at(c + dc * k, r + dr * k) === v; k++) line.push((r + dr * k) * COLS + c + dc * k);
        if (line.length === 4) return { who: v, line };
      }
    }
  }
  return null;
}

class Connect4 {
  constructor(room) {
    this.room = room;
    this.first = 0;
    this.n = 0;
    this.reset('waiting');
  }

  reset(phase) {
    this.phase = phase;
    this.board = new Array(COLS * ROWS).fill(-1);
    this.turn = this.first;
    this.winner = -1; // 0/1, or 2 = draw
    this.line = [];
    this.last = null;
    this.dirty = true;
  }

  stuck() { return !isHere(this.room.seats[this.turn]); } // it's the turn of someone who's away

  full() { return !!(this.room.seats[0] && this.room.seats[1]); }
  seatsChanged() {
    const full = this.full();
    if (full && this.phase === 'waiting' && !this.room.screen) this.reset('play'); // (a hosted room waits for Start)
    else if (!full && this.phase !== 'waiting') this.reset('waiting');
  }

  message(c, m) {
    const s = c.seat, host = c.id === this.room.host;
    if (m.a === 'start') { if (host && this.phase === 'waiting' && this.full()) this.reset('play'); return; }
    if (s !== 0 && s !== 1 && !(host && m.a === 'rematch')) return;
    if (m.a === 'drop') {
      if (this.phase !== 'play' || this.turn !== s) return;
      const col = m.col | 0;
      if (col < 0 || col >= COLS) return;
      let row = -1;
      for (let r = ROWS - 1; r >= 0; r--) if (this.board[r * COLS + col] < 0) { row = r; break; }
      if (row < 0) { this.room.toast(c, 'That column is full'); return; }
      this.board[row * COLS + col] = s;
      this.last = { n: ++this.n, col, row, by: s };
      const w = findWin(this.board);
      if (w) { this.phase = 'over'; this.winner = w.who; this.line = w.line; }
      else if (this.board.every((v) => v >= 0)) { this.phase = 'over'; this.winner = 2; }
      else this.turn = 1 - s;
    } else if (m.a === 'rematch' && this.phase === 'over') {
      this.first = 1 - this.first;
      this.reset('play');
    }
  }

  view() {
    return { phase: this.phase, board: this.board, turn: this.turn, winner: this.winner, line: this.line, last: this.last, cols: COLS, rows: ROWS };
  }
}

module.exports = {
  meta: { id: 'connect4', name: 'Connect Four', icon: '🔴', min: 2, max: 2, sharedView: true,
    blurb: 'Drop discs, line up four. Simple, deep, quick.' },
  create: (room) => new Connect4(room),
  _test: { findWin, COLS, ROWS },
};
