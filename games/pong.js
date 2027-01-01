'use strict';
const { Match } = require('./pong-physics');
const { isHere } = require('./away');

class PongGame {
  constructor(room) {
    this.room = room;
    this.match = new Match();
    this.ev = [];
    this.dirty = true;
  }

  stuck() { return !this.room.seats.every(isHere); } // both players are needed all the time

  full() { return !!(this.room.seats[0] && this.room.seats[1]); }
  seatsChanged() {
    const full = this.full();
    if (full && this.match.state === 'waiting' && !this.room.screen) this.match.start(); // (a hosted room waits for Start)
    else if (!full && this.match.state !== 'waiting') this.match.stop();
  }

  message(c, m) {
    const s = c.seat, host = c.id === this.room.host;
    if (m.a === 'start') { if (host && this.match.state === 'waiting' && this.full()) this.match.start(); return; }
    if (s !== 0 && s !== 1 && !(host && m.a === 'rematch')) return;
    if (m.a === 'i') this.match.setInput(s, Number(m.x), Number(m.y));
    else if (m.a === 'serve') this.match.serve(s);
    else if (m.a === 'rematch') this.match.rematch();
  }

  tick(dt) {
    this.match.step(dt);
    this.ev = this.match.takeEvents();
  }

  view() {
    const s = this.match.snapshot();
    s.phase = s.st;
    s.ev = this.ev;
    return s;
  }
}

module.exports = {
  meta: { id: 'pong', name: 'Table Tennis', icon: '🏓', min: 2, max: 2, realtime: true, sharedView: true,
    blurb: 'Real-time rallies. Swing to smash, slide to curve.' },
  create: (room) => new PongGame(room),
};
