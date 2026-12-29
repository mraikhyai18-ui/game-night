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

  seatsChanged() {
    const full = !!(this.room.seats[0] && this.room.seats[1]);
    if (full && this.match.state === 'waiting') this.match.start();
    else if (!full && this.match.state !== 'waiting') this.match.stop();
  }

  message(c, m) {
    const s = c.seat;
    if (s !== 0 && s !== 1) return;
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
