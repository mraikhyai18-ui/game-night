'use strict';
// What games do about people whose phone is locked or showing another app. The server gives every member `awayFor`: how
// many seconds the game has been off their screen, or 0 when they're here. `away` means the connection has gone as well:
// iPhones cut it straight away, Android phones usually stay connected for some time. `covered` means a game has already
// gone on without them during this absence. Phones fall asleep all the time while people watch the TV or wait for their
// turn, so nobody is skipped before they've had a fair chance to wake theirs up.

const PATIENCE = 10; // group games: seconds to wait for someone who's away, once everybody here has answered
const TAKEOVER = 30; // where the computer plays for people: seconds an away player's turn waits before it does...
const TAKEOVER_NEXT = 10; // ...and their turns after that, until they're back

const isHere = (m) => !!m && !m.awayFor;

// Can a round go on? `missing` are the people who haven't answered yet. Someone who has already missed a round this way
// isn't waited for again until they've been back.
function moveOn(game, missing, dt, patience = PATIENCE) {
  const allAway = missing.length > 0 && !missing.some(isHere);
  game.patience = allAway ? (game.patience || 0) + dt : 0;
  const go = !missing.length || (allAway && (game.patience >= patience || missing.every((m) => m.covered)));
  if (go) { game.patience = 0; for (const m of missing) m.covered = true; }
  return go;
}

// Does the computer play this person's turn? Only while somebody else is here waiting for it. `turnFor` is how many
// seconds it has been their turn: a phone that fell asleep earlier still gets its full time to wake up.
function takesOver(room, m, turnFor) {
  if (!m || m.bot || !m.awayFor || !room.seats.some((x) => x && !x.bot && isHere(x))) return false;
  if (Math.min(turnFor, m.awayFor) < (m.covered ? TAKEOVER_NEXT : TAKEOVER)) return false;
  m.covered = true;
  return true;
}

module.exports = { isHere, moveOn, takesOver, PATIENCE, TAKEOVER, TAKEOVER_NEXT };
