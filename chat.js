'use strict';
// Table chat, for games whose meta says `chat: true` (public/chat.js draws it). Everyone at the table sees every message.
// Messages live in the room and vanish with it: nothing is written to disk or logged.

// Quick replies, sent with one tap. Emoji first, then short phrases.
const QUICK = ['😂', '👏', '😮', '😭', '😎', '😡', '❤️', 'Zain! 👏', 'Yalla! ⏳', 'Mabrook! 🎉', 'Nice try 😏', 'Good luck 🍀', 'Laaa! 😱'];
const LONGEST = 140; // characters in a message
const KEEP = 50;     // messages a room remembers, for people who come back or join later
const BURST = 5;     // messages someone may send in a row...
const REFILL = 1.5;  // ...and then one more every this many seconds

// What people type, made safe to show: one line, no invisible marks that turn the text around, no towers of accents.
function tidy(text) {
  if (typeof text !== 'string') return '';
  const s = text.slice(0, 2000)
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
    .replace(/[\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/(\p{M}{3})\p{M}+/gu, '$1')
    .replace(/\s+/g, ' ').trim();
  const short = [...s].slice(0, LONGEST).join('').trim();
  return /[^\s\u00ad\u115f\u1160\u200c\u200d\u3164\ufe0e\ufe0f\uffa0]/u.test(short) ? short : ''; // (nothing visible in it)
}

class Chat {
  constructor(typing) {
    this.on = true;         // the host can switch it off
    this.typing = typing;   // false where strangers can walk in: quick replies only
    this.list = [];         // { n, id, name, text }
    this.n = 0;
  }
  info() { return { on: this.on, typing: this.typing }; }
  // for someone who has just arrived or come back
  state() { return { t: 'chat', quick: QUICK, list: this.list }; }

  // Returns the message to pass on, a reason to refuse it (a string), or null for nothing.
  say(who, msg, now) {
    if (!this.on) return 'The host has switched the chat off';
    const quick = Number.isInteger(msg.q) ? QUICK[msg.q] : undefined;
    if (!quick && !this.typing) return 'Here you can only send the quick replies';
    const text = quick || tidy(msg.text);
    if (!text) return null;
    const t = who.talk || (who.talk = { left: BURST, at: now });
    t.left = Math.min(BURST, t.left + (now - t.at) / REFILL);
    t.at = now;
    if (t.left < 1) return 'Not so fast';
    t.left--;
    const said = { n: ++this.n, id: who.id, name: who.name, text };
    this.list.push(said);
    if (this.list.length > KEEP) this.list.shift();
    return said;
  }
  turn(on) { this.on = on; this.list = []; } // switching it off wipes what was said, too
}

module.exports = { Chat, QUICK, tidy, LONGEST, KEEP, BURST, REFILL };
