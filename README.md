# LAN Game Night

Party and board games for everyone on the same Wi-Fi. One computer hosts; everyone else opens a link on their phone. Nothing to install on the phones, and no internet needed once it's running.

### Party games

| Game | Players | How you play on a phone |
|---|---|---|
| 🏓 **Table Tennis** | 2 | Drag to move your paddle, tap to serve. Swing into the ball to smash, slide sideways to curve it. First to 11. |
| ⚓ **Battleship** | 2 | Tap a ship, tap where it goes, tap it again to rotate (or Shuffle). Then tap the enemy grid to fire. |
| 🎯 **Cornhole** (3D) | 2 | Set the **height** on the slider (low and flat skids along the board and shoves other bags; high drops steeply and sticks), then pull back on the bag and release: further = harder, sideways = aim. The **trajectory indicator** shows the start of your throw's real flight path: the arc's shape is the height, and it grows longer and turns from green to yellow to red the harder you pull. There are no numbers; you learn the feel. Hole = 3, board = 1, points cancel each round, first to 21 (or the length the host picked: to 11, or 4 or 8 rounds). 🔍 Board flips to a close-up camera to study the lip before you throw. |
| 🔴 **Connect Four** | 2 | Tap a column to drop a disc. Four in a row wins. |
| 🤠 **Quick Draw** | 2–8 | Wait for green, then tap first. Tapping early (or on the yellow fake-out) sits you out for the round. First to 5 (the host can pick 3, 5, 7 or 10). |
| 🤥 **Kithba** (كذبة) | 2–8 | Fibbage-style bluffing with true facts, in 10 categories (Bahrain, Hollywood, Bollywood, TV series, animated films, football, car logos, geography, proverbs, general trivia). Everyone types a believable lie for the blank, then picks the real answer from all the lies. **+1000** for finding the truth, **+500** for every friend who falls for your lie. 2 rounds of 3 questions by default (the host picks 1–4); every round after the first is ×2, then one **Final Kithba** at ×3. Stuck? **🎲 Lie for me**. ❤️ the funniest lies for the "lie of the game" award. |
| 😂 **Nukta** (نكتة) | 3–8 | Quiplash-style. Answer two prompts with the funniest thing you can think of; each prompt goes to two players and everyone else votes head to head. Points split by vote share, sweep every vote for a **NUKTA!** bonus. 2 rounds by default (the host picks 1–4); every round after the first is ×2, then **The Last Nukta**: everyone answers one prompt, 3 votes each. Best on a TV. |
| ⛳ **Golf** | 1–8 | Nine holes (or a 3-hole **Wild Three**), solo or together. Tap to aim, pick a club, press **Swing** and tap to stop the meter. Everyone plays their own ball on the same course at their own pace; the scorecards fill in live, and the TV shows the leaderboard. Computer golfers can join. |

### Board games

| Game | Players | Notes |
|---|---|---|
| 🌍 **Risk** | 2–6 (humans + computer) | Classic world domination, modelled on Risk: Global Domination's Classic mode: 42 territories, standard continent bonuses (Asia 7, Europe/N. America 5, Africa 3, S. America/Australia 2), automatic setup, reinforce → attack (roll or ⚡ blitz) → move in → one fortify along your own territories. Progressive cards (4, 6, 8, 10, 12, 15, +5…), +2 for owning a pictured territory, forced trade at 5 cards, eliminate someone to take their cards. The host taps **🤖 Add computer player** to fill seats; if a person leaves mid-game the computer takes over their armies (and anyone who joins can take the seat back). Pinch to zoom, drag to pan, tap a territory to act. Works in portrait; landscape shows the whole world with controls on the side. |
| 🖐️ **Khamsa** (خمسة) | 2–12 (humans + computer) | Playing cards, chips and a 10×10 board, solo or in two or three teams. Play a card, put a chip on one of its two squares, get **five in a row**. Red Jacks are wild, black Jacks remove an enemy chip. Works on a TV too. See *Khamsa* below. |
| 🤿 **Shilla** (شلّة) | 3–8 (humans + computer) | One crew, no talking about your cards. Everyone holds two cards; over four rounds you take places on a rope, from the weakest hand to the strongest. The right order finds a pearl, a wrong one meets a shark. Three pearls and you all win. Works on a TV too. See *Shilla* below. |
| 🧀 **Jibna** (جبنة) | 2–4 (humans + computer) | Make cheese at four places on a table that turns: a souq, a café, a picnic in the desert and a map of Bahrain. Everyone plays at the same time. Older cheese is worth more, but keeps your helper busy for longer. The biggest game here: about 14 turns, or 9 in a short game. Works on a TV too. See *Jibna* below. |

## Run it

The host computer needs **Node.js 18+** (nodejs.org). No `npm install`; there are no dependencies.

- **Windows:** double-click `start.bat`
- **Mac / Linux:** `./start.sh`

It prints a **Same network** address like `http://192.168.1.23:3000`. Open that on each phone.

**Phones can't connect?** Close the game and double-click `nettest.bat`. It checks your network profile and firewall, tells you which address to use, and gives you a test page to open on the phone.

## Hosting it online (free, on Render)

Lets people play from anywhere, not just on your Wi-Fi. Nothing in the game needs changing: it uses whatever address it's opened at for links and the QR code.

1. **Put the code on GitHub** (a private repository). `.gitignore` keeps `data/admin.json` and the play history out; your own questions (`data/kithba-questions.json`, `data/nukta-prompts.json`) can go up.
2. **Create the server on Render from the blueprint.** Sign up at render.com with **Sign in with GitHub**, then *New → Blueprint*, pick the repository and press *Apply*. `render.yaml` sets everything (free plan, Frankfurt, `npm install` / `npm start`); Render only asks you for **`ADMIN_PIN`**: type a 6-digit PIN for `/admin`.
   (Without the blueprint: *New → Web Service*, pick the repository, region Frankfurt, instance type Free, add the `ADMIN_PIN` environment variable.)
3. **Deploy.** After a minute or two you get an address like `https://game-night-xxxx.onrender.com`. Share it; the room codes and QR codes work as usual. Every push to GitHub redeploys it by itself.

What the free plan means:
- **It sleeps after 15 minutes with nobody connected.** The first person to open it afterwards waits about a minute while it wakes. Games in progress keep it awake.
- **Changes made online don't last.** Questions added in `/admin`, and the "recently played" memory, are lost whenever it sleeps or restarts. Edit questions on your laptop copy and upload the two `data` files again; Render redeploys by itself.
- **Fast action games feel slower than on Wi-Fi.** Every move goes to Frankfurt and back (roughly 0.1 s from the Gulf). Turn-based games (Kithba, Nukta, Golf, Battleship, Risk, Khamsa, Shilla, Jibna, Connect Four) are unaffected; Table Tennis and Cornhole will feel a little laggy. The free server is also small (a tenth of a CPU): fine for a game night, not for many rooms at once.
- **Anyone with the address can open it.** Rooms still need their code, and `/admin` always asks for the PIN online.
- **Updating:** upload the changed files to the same GitHub repository; Render picks them up and redeploys.

## Look and feel

The whole suite uses one style, **Sticker Pop (dark)**, in `public/theme.css`: dark dotted background, ink outlines with a faint light rim, hard shadows that press down when tapped, one bright colour per game, the rounded Fredoka font (Baloo Bhaijaan 2 for Arabic). The fonts are bundled in `public/fonts` (SIL Open Font License), so it works with no internet. Kithba keeps its Bahraini red and Nukta its purple, in the same sticker style. The admin pages keep their plain look.

## Playing

- Pick a game → **Quick match** (joins anyone waiting for that game) or **Private room** (gives a 4-letter code to share). Open tables also show on the home screen.
- 2-player games start as soon as the second person joins. Quick Draw, Kithba, Nukta, Golf, Risk, Khamsa, Shilla and Jibna have a lobby; the 👑 host taps **Start**.
- **Game length:** in games that have rounds, the host picks how long a game lasts. They choose it in the lobby, or on the end screen before *Play again* or *Rematch*. Everyone else, and the TV, sees the choice. It can't be changed mid-game.

  | Game | Choice | Default |
  |---|---|---|
  | Kithba | 1–4 rounds of 3 questions, then the Final | 2 rounds (7 questions) |
  | Nukta | 1–4 head-to-head rounds, then The Last Nukta | 2 rounds |
  | Quick Draw | first to 3, 5, 7 or 10 round wins | 5 |
  | Cornhole | first to 21 or 11, or 4 or 8 rounds (highest score wins; extra rounds if level) | first to 21 |
  | Khamsa | 1, 2 or 3 rows to win; two or three teams; cards in order or shuffled | 2 rows (1 with three teams), in order |
  | Golf | 9 holes or the Wild Three (3 holes); today's course, random, or a venue | 9 holes, today's course |
  | Shilla | Easy, Normal, Hard or Expert (a game is 3 to 5 dives, 2 to 4 on Expert) | Easy |
  | Jibna | Full (15 cheeses each) or Short (10) | Full |

  In Cornhole the host picks it while waiting for the opponent.
- Extra people who join a full game watch, and take the next free seat.
- Turn your sound on; every game has sound and most vibrate on Android.

### Locked phones, other apps, and coming back

Only **Leave** gives up a seat. A phone that locks, switches to another app or loses its connection keeps its seat, cards and score for **5 minutes**, and comes back by itself when the game is opened again. If the tab was closed, the shared link or QR code goes straight back in, and the home page shows a **Rejoin** button.

- **What the others see:** 💤 and the name at the top. Tap it to see how long the seat is kept; the 👑 host can take someone out sooner. A host who's away for 10 seconds passes the crown on, and gets it back on returning.
- **Two-player games** wait when it's the away player's move. Table Tennis stops at once and counts in 3-2-1.
- **Kithba, Nukta and Quick Draw** carry on as long as enough players are left. Once everyone here has answered, a round waits 10 more seconds for anyone who's away.
- **Risk and Khamsa:** if it's their turn, the computer plays it after 30 seconds. **Golf** keeps their scorecard.
- **Shilla and Jibna:** once everyone here is done, the game waits 30 more seconds, then the computer plays for whoever's away until they're back.
- **If nobody has the game on their screen**, it waits.
- **The screen stays on while you play**, but only online: browsers allow it on `https://` addresses, not on `http://192.168…`. So on Wi-Fi play phones still lock as usual, and come back by themselves. A phone nobody touches for 10 minutes may lock too, to save its battery.
- **What still ends a game:** closing or restarting the host program (or the online server), and everyone being away for 5 minutes.

## Kithba: the Bahraini Fibbage

- **235 questions in 10 categories**, all true, and every answer screen links the source it was checked against:
  - 🦪 **Bahrain** (39): pearl divers, Dilmun, the causeway, Gergaoon and Hiya Biya, the F1 track, halwa, the Tree of Life…
  - 🎬 **Hollywood** (29), 🎥 **Bollywood** (26), 📺 **TV series** (26) and 🧸 **Animated** (21): one question for each of the 20 biggest titles in each category, from "Avengers", "Titanic" and "The Godfather" to "Jawan", "Stree 2" and "Sholay", "Squid Game", "Adolescence" and "Breaking Bad", and "Frozen", "Coco" and "Spider-Verse". Plus the original behind-the-scenes questions ("Jaws", "Psycho", "DDLJ", "Friends"…).
  - ⚽ **Football** (18): World Cup stories, Messi, Ronaldo, Pelé, Maradona, Leicester's 5,000-1 title, and Bahrain's first Gulf Cup.
  - 🚗 **Car logos** (22): what the badges really mean (Alfa Romeo's serpent, Subaru's stars, BMW's "propeller", Ferrari's horse, Koenigsegg's ghost…).
  - 🌍 **Geography** (18), 📜 **Proverbs** (18, English and Arabic) and 💡 **General trivia** (18).
- **Pick the categories:** in the lobby the host (VIP) taps the category chips to switch them on or off. Everyone else, and the TV, sees the choice. It can be changed again on the end screen before "Play again". If the chosen categories have fewer than 7 questions, the game tops up from the others and the lobby says so. Each question shows its category.
- IMDb doesn't allow automated reading, so the film and TV facts were checked against Fandom wikis and Wikipedia plot sections (for what happens on screen), and studio pages, Netflix and fact-check sites (for behind-the-scenes facts). The link on each answer is the page that was actually checked.
- Questions saved or exported before the split (category "Movies & TV") load as Hollywood.
- **Show it on a TV, Jackbox-style:** in the lobby, open the link it shows (`…/?room=CODE&tv=1`) on a laptop or smart-TV browser. That screen joins as a big display and never takes a player seat.
- You can't sneak the real answer in as your lie (or something too close, like "747" or "fiberglass"); identical lies are merged and both authors score.
- The host can **⏭ skip the wait** if someone's gone quiet; timers keep it moving anyway (60 s to lie, 30 s to choose).
- Questions don't repeat until the bank runs out, across rooms and restarts (see *No repeats* below).

### Multiplayer Kithba on a TV (Jackbox-style)

1. On the computer plugged into the TV (or any laptop), open the game and tap **Show Kithba on this screen** in the red *Multiplayer Kithba* box. Bookmark `http://localhost:3000/?screen=kithba` to skip that step.
2. The screen shows the Kithba logo, a **QR code**, the address and a 4-letter **room code**. Players scan the QR with their phone camera (or type the address), enter their name and tap **Play**.
3. The **first phone in is the VIP** ⭐ and gets an **Everybody's in** button. Everyone else just waits. The screen shows who has joined.
4. Questions, answers, reveals and scores play out on the TV; phones are the controllers. When everyone leaves, the screen goes back to its lobby with the same code for the next group.

Notes:
- The QR always points at this computer's **Wi-Fi address**, even if the screen was opened as `localhost`. If the computer has more than one network (Ethernet + Wi-Fi, a VPN), tap **Try another address** under the QR until phones can connect.
- Refreshing the TV page rejoins the same room. **Full screen** is in the top corner.
- Phones and the TV must be on the same Wi-Fi. Guest networks often block devices from seeing each other.

### Add your own questions (admin page)

Open **`/admin`** on the host (there's also a link at the bottom of the home page).

- **On the host computer:** `http://localhost:3000/admin` — no PIN needed.
- **From a phone or another laptop:** use the address the host window prints, e.g. `http://192.168.1.23:3000/admin`, and enter the **PIN** shown in the host window. The PIN is saved in `data/admin.json`; delete that file to get a new one (or set `ADMIN_PIN`). Eight wrong PINs lock that device out for a minute.

What you can do there:

- **Add a question:** pick a category (or leave it as "Your questions", which shows up as its own category in the lobby), write a true fact, tap **Insert blank** where the answer goes, give the real answer, any other spellings to accept, and at least 3 fake answers. A live preview shows how it looks in the game, it warns you if a fake answer is too close to the truth or the answer gives itself away, and **Try a lie** tells you whether players would be allowed to type something. Tick **Final Kithba** for your best ones. Arabic works too.
- **Edit / delete** your questions (delete asks for a second tap).
- **Switch questions off** — yours or any built-in one.
- **Built-in + mine** or **Only mine**. With fewer than 7 of your own, a game uses all of yours first (your Final-marked one as the Final Kithba) and tops up with switched-on built-ins.
- **Backup:** export your questions to a file and import them on another machine.

### No repeats (Kithba and Nukta)

Questions and prompts are drawn at random, and nothing repeats until everything switched on has been played: in any room, on any night, even after the server restarts. What's been played is saved in `data/play-history.json`.

- When everything has been played, the ones played longest ago come back first, so last night's questions are the last to return.
- Ordinary rounds save the questions marked for the final (Final Kithba / Last Nukta) for later finals, so the finale isn't the first thing to repeat.
- The admin page shows how many have been played, e.g. *🔁 40 of 235 questions in play have been played*. **Start fresh** makes them all count as unplayed again, which is handy when you have new players. Kithba and Nukta keep separate counts.

Your questions are saved in `data/kithba-questions.json` next to the game, so they survive restarts. New questions can come up in the very next game — no restart needed.

## Nukta: the Quiplash-style one

**Nukta** (نكتة, "a joke") is for 3–8 players. It's best on a TV: tap **Show Nukta on this screen** under *Big-screen games*, or bookmark `http://localhost:3000/?screen=nukta`. It works the same way as Multiplayer Kithba: scan the QR, the first phone in is the VIP. It also works phones-only from the Nukta card.

- **Rounds 1 and 2:** everyone gets 2 prompts on their phone, and each prompt goes to exactly 2 players. Write something funny (45 characters max), or tap **🛟 Safety quip** if you're stuck.
- **Head to head:** each prompt is shown with its two answers. Everyone else votes for the funnier one, and so do watchers and computer players. The authors stay anonymous until the votes are in.
- **Points:** each matchup is worth 1,000 (2,000 in round 2), split by vote share. The winner gets +100. Winning every vote (with at least 2 votes) is a **NUKTA!** and earns +250. Identical answers are a **JINX**: no points. If only one of the two answered, that player wins by default (+500).
- **The Last Nukta:** everyone answers the same prompt and gets 3 votes to hand out (never to their own). Each vote is worth 300.
- At the end: awards for most NUKTAs, most votes, most wins and "played it safe", plus the answer of the game.
- **Computer players:** the VIP can add them to reach 3 players. They answer with safety quips and vote at random, so they make up the numbers but they aren't funny.
- **240 original prompts in 5 categories.** The VIP taps the category chips in the lobby (or on the end screen before *Play again*); the TV and the other phones show what's on. Prompts don't repeat until all of them have been played (see *No repeats* below).
  - 😂 **Classic** (120): everyday and Gulf-flavoured.
  - 🙊 **No offense** (30): about the people playing, in the style of *No Offense* and *The Votes Out*. `{name}` becomes someone in the room, never one of the two people answering it: *"The first rule of Yusuf's house"*.
  - 🃏 **Fill the blank** (30): a sentence with a gap, *Cards Against Humanity*-style but family-friendly: *"Plot twist: the butler was _____ all along."*
  - ⚡ **Quick wits** (30): tiny prompts that want a one- to three-word answer: *"A three-word horror story"*.
  - 🌶️ **Spicy (adults)** (30): exes, funerals, in-laws, getting fired. Ruder and darker, but no slurs, sex or religion. **Off by default**, and a game never borrows a Spicy prompt to top up a short category unless the VIP switched it on. When it's on, the lobby says so on every screen.
  - If the chosen categories run short, prompts from the other (non-Spicy) categories are mixed in and the lobby says so.

### Add your own prompts (admin page)

Open **`/admin/nukta`**, or switch between **Kithba questions** and **Nukta prompts** at the top of the admin page. It uses the same PIN as the Kithba admin, and no PIN is needed on the host computer.

- **Add a prompt:** write the prompt (120 characters max) and, optionally, two **safety quips**. Those are what the 🛟 button types for a stuck player and what computer players answer. Without them a generic answer is used. A live preview shows the prompt and two answers as they'll look in the game. It flags duplicates (yours or built-in) and anything too long.
- Pick a **category** for each prompt (it's *Your prompts* otherwise), and tick **Last Nukta** for the prompts you want in the final round.
- Write **{name}** in a prompt and the game swaps in a player's name, like the *No offense* prompts.
- **Edit / delete / switch off** your prompts. You can also switch off any built-in ones.
- **Built-in + mine** or **Only mine**. With 240 built-ins, a few of yours mixed in will rarely come up. Use *Only mine* to guarantee them.
  - Games use your prompts first and top up with switched-on built-ins only when they run out.
  - A prompt is never used twice in one game.
  - Your prompts come back round in the next game before any built-in is used.
- **Backup:** export to a file and import elsewhere. A Kithba file can't be imported as Nukta prompts by mistake, and vice versa.

Saved in `data/nukta-prompts.json`.

## Khamsa

**Khamsa** (خمسة, "five") is an original card-and-board game for 2–12 people, solo or in teams, played with real playing cards. Tap a card and its two squares light up green; tap one to put your chip there. You get a new card automatically.

- **Win:** get five of your team's chips in a row, in any direction. Two teams race to **2 rows**, three teams to **1**. The host can change both in the lobby.
- **The cards:** two standard decks. Every card except the Jacks is on the board twice, well apart. The board runs **in order** (hearts, spades, diamonds, clubs, A to K, then the same again below), so cards are easy to find. The host can switch to **Shuffled** for a new board every game.
- **Red Jacks are wild:** put a chip on any empty square. **Black Jacks remove** one enemy chip, unless it's part of a finished row. Both say so on the card, and both ask for a second tap, so a slip can't waste one.
- **FREE corners** count for every team, so a row into a corner needs only four chips.
- **Crossed-out card:** both its squares are covered. Tap it and press **Swap it**, once a turn.
- **Sharing:** a second row may share one chip with the first, so nine in a row counts as two.
- **Teams** are blue, yellow and pink, so chips never look like card colours. Three people play each for themselves; any other number splits into two teams (the host can pick three). In the lobby everyone can switch team, and the host can tap a name to move it, or shuffle. Teams take turns, and so do the players inside a team, so uneven teams still get the same number of turns. A team that's short of players also holds more cards.
- **Last call:** when nobody has room for another row, everyone gets one more turn (a black Jack can open the board again). Then the most rows wins, then the most fours in a row, then threes. The board marks what decided it.
- **On your phone:** squares you hold a card for are tinted green on your turn, a white dot marks chips put down since your last turn, and the newest chip pulses. Each team's chips have their own shape as well as colour. Tap a card while you wait to see where it goes.
- **Someone's gone quiet?** After 30 seconds the host gets **Play for them**, and the computer takes that one turn. If their phone is locked or in another app, the computer does it by itself after 30 seconds. If someone leaves, the computer plays their cards until they (or anyone else) join again.
- **On a TV:** open the link the lobby shows (`…/?room=CODE&tv=1`), or start from the TV with `http://localhost:3000/?screen=khamsa`. The TV shows the board, never anyone's cards.

### Chat

Tap 💬 at the top to write to everyone, or send a quick reply with one tap (😂, *Yalla!*, *Mabrook!*…). While the chat is closed, a new message pops up as a bubble by the sender's name: above the board, never on it. The TV shows the bubbles too.

- **Your turn?** A green **Your turn** button in the chat takes you straight back to the board.
- **Everyone sees every message.** There are no private or team-only messages.
- **The 👑 host can turn the chat off** (💬 → *Turn off*), which also wipes it, and on again.
- **In Quick match rooms**, where strangers can join, there are only the quick replies, no typing. The same goes for a room opened on the TV.
- **Nothing is saved.** The room remembers the last 50 messages, so a phone that was locked can catch up. They're gone when the room closes.

Fairness was checked by simulation (computer against computer) on both boards: with even teams each side wins about half the games, whoever goes first wins about 54%, and two against one comes out around 60/40 for the pair. A two-team game takes about 45 turns in all.

## Shilla

**Shilla** (شلّة, "the crew") is a card game for 3–8 people who win or lose together, in the spirit of The Gang, with its own name, look and wording. You're pearl divers on one rope.

- **Cards:** two are yours, five in the middle are everybody's. Your hand is the best five of those seven, ranked as in poker, but there's no betting. The *?* button shows which hand beats which, and your phone always names the hand you have.
- **Four rounds:** before the shared cards, then after three, four and five of them. In every round everyone takes a place on the rope: 1 for the weakest hand, the deepest for the strongest. Is the place you want taken? Take it anyway. They can take it back.
- **Never say or hint what you're holding.** The places you take, now and in earlier rounds, are the only way to tell the others something. That's the whole game, so play it honestly.
- **Then the cards are shown,** from place 1 down. If no hand is weaker than the one before it, you find a pearl. If one is, a shark gets there first. **Three pearls win, three sharks lose.** Exact ties are fine either way round.
- **Levels:** *Easy* is just the dives. On *Normal*, every pearl makes the next dive harder with a twist (fog hides the earlier places, a stuck anchor, everyone gets three cards…) and every shark sends help (whisper a card to someone, everyone passes one on, a spare Jack…). *Hard* adds a twist that stays all game. *Expert* has two twists every dive, no help, and the second shark ends it. There are 11 twists and 10 helpers, explained when they come up.
- **Computer divers** fill the crew up, and never peek at your cards.
- **On a TV:** open the link the lobby shows (`…/?room=CODE&tv=1`), or start from the TV with `http://localhost:3000/?screen=shilla`. It shows the rope and the shared cards, never anyone's own.

## Jibna

**Jibna** (جبنة, "cheese") is a board game for 2–4 cheesemakers in the spirit of Fromage, with its own name, look and wording, and its own four places. It's the biggest game here; try a **Short** one first.

- **Everyone plays at the same time,** each at the place in front of them. When all are done, the table turns and everybody has the next place.
- **In a turn** you may make one cheese and fetch goods once. Both take a helper. You have three: one each for soft, hard and blue cheese; any of them can fetch.
- **The number on a space is the time.** A three-turn cheese is worth more, but your helper is gone for three turns. Three bottles of milk also take three turns.
- **Glowing spaces are the ones you can use now,** with the points each would add (at the Towns, tap one to see where you'd be ahead). Then tap *Make it*. Until you press *Done* you can take your turn back with ↶ (not once you've drawn new orders).

| Place | How it scores |
|---|---|
| 🏪 Souq | The more different stalls your cheese is on, the better: 1, 3, 6, 10, 15, 20, 26. Some roofs hand out goods, others points. |
| ☕ Café | Two plates at one table are a pair. Every pair makes all your plates there worth more. |
| ⛺ Kashta | Rugs side by side make a group: 1, 2, 4, 7, 10, 14 points and up. The shared baskets count for everybody. |
| 🗺️ Towns | The most cheese around a town of Bahrain wins it. Older cheese counts for two or three towns at once. |

- **Goods:** *milk* fills your four vats, each worth an extra cheese without a helper. *Fruit* goes with some cheeses, and at the end your date cheeses are multiplied by your fig cheeses. *Bricks* build four improvements for your dairy, two bricks each. *Orders* are worth points once you make exactly that cheese.
- **The end:** the turn in which somebody makes their last cheese (15, or 10 in a short game). Tap the names at the top for the points so far.
- **Someone's gone quiet?** After 45 seconds the host gets **Go on**, and the computer finishes that turn for them.
- **On a TV:** `…/?room=CODE&tv=1`, or `http://localhost:3000/?screen=jibna`. It shows all four places at once.

Balance was checked by simulation (computer against computer): the four places bring in about the same, and the four dairies end up within a point of each other. Full games end around 65 to 75 points, with the winner 5 to 7 ahead.

## Golf

A daily nine-hole golf game in the style of browser golf like Daily Holes: same mechanics, same kinds of venues and hazards.

**Two views** (🗺️ / 🎥 switches; the phone remembers your choice):
- **3D, behind the ball** (the default): shaped ground with banks, a raised tee and green, bunkers and water dug in, trees, mountains, sea and sky for each venue. The camera follows the ball in flight. A mini-map in the corner shows the whole hole, your ball, the other golfers and the line of your shot.
- **Map:** the whole hole from above. Drag to look around, pinch or ＋/－ to zoom.

**Detail level:** phones with 4 CPU cores or less (or 3 GB memory or less) start in low detail: fewer trees and grass clumps, a coarser ground mesh, smaller shadows, no anti-aliasing. If your first shot's flight stutters (under about 20 fps), the game drops to low detail by itself and remembers it on that phone. If the browser can't do WebGL, you get the map view.

**Playing a shot**
- **Aim (3D):** tap the course (or the mini-map) where you want to go. Drag sideways to turn the aim, up and down to make it longer or shorter (half a yard per pixel). A touch that starts while the score card is closing or a new hole is appearing is ignored, so a double tap on *Next hole* can't move your aim. Dots arc to where a **full swing** lands (before wind). If your target is shorter than that, it shows as an orange marker labelled with its distance and the full-swing carry (e.g. *90 yd · full 131*). 🎯 puts the aim back on the default line. Trees between the camera and the ball are hidden (the ball flies over them; trees only matter where it lands).
- **Aim (map):** drag to look around the hole, tap the course where you want to go. The line and a ring show where a full swing of the club lands (before wind).
- The club is picked for the distance; tap another club to override. Over water (crossings) it picks one that carries the gap at about 90%, so it doesn't take a perfect swing.
- **Clubs** (full, pure strike): Driver 278, 3 wood 243, 5 wood 221, 4 iron 199, 6 iron 179, 8 iron 156, Wedge 131 yd.
- **Swing meter:** press **Swing**, then tap anywhere to stop it. It always moves at the same speed. When your target is shorter than a full swing, an **orange mark** on the meter shows where to stop for it (allowing for roll: about the club's roll, twice that on the green). The power comes from the moment your finger touches, so a busy phone doesn't make shots stronger (a tap made in time still counts even if the phone handles it after the bar reaches the top).
  - Gold band (94.5–100%): **pure**. Up to 8% further and much straighter.
  - Green (72–94.5%): **solid**.
  - Below 72%: a controlled part swing. Stop at half for about half the distance.
  - Red (past 100%): **overswing**. Little extra distance, and the ball curves.
- **The lie** changes the next shot: rough 84% distance and a wider spread, deep rough 62%, bunker and leaf piles 70% (and never more than 160 yd), cart path 92%, bridge 94%.
- **Rollout** depends on where it lands: green and cart path about twice the fairway, the bridge more, rough under a quarter, deep rough a tenth, sand almost nothing. A clean strike rolls further; a soft one stops sooner.
- **Wind:** one per hole, shown as an arrow and mph. About 0.4% carry per mph into or with the wind (a tailwind also adds roll), and a crosswind pushes the ball sideways.
- **On the green the hole is over:** inside the **gold ring** is one putt, inside the **pale ring** two, anywhere else on the green three. The rings are smaller on sloping greens. Roll it in (or dunk it) to hole out.
- Water and lava cost a stroke and a drop on playable ground. Trees stop the ball in the deep rough. If you haven't finished after par + 3 shots, you pick up and score par + 4.

**Venues**
- 🌲 **Pine Forest:** tall pines both sides, leaf piles on the fairway, woodland lakes, and a 🐿️ squirrel that runs off with balls in its patch.
- 🌊 **Coastal Links:** sea down one side, sandy dunes, island greens, crossings, and a 🐦 gull.
- ⛰️ **Highland Peaks:** high ground on one side (the ball rolls away from it), kick boulders, and a 🦫 marmot.
- 🌋 **Volcanic Island:** black rock, glowing lava pools, basalt rocks that kick the ball on, and a 🦀 crab.
- 🎃 **Spooky Forest:** the pine forest at dusk, a lake and a haunted mansion, jack-o'-lanterns that kick the ball on, and a 👻 ghost that carries balls to its crypt in the deep rough.

**Obstacles any venue can have:** the **burn** (a diagonal river, sometimes with a bridge), **crossings** (a whole hole played island to island over water; a ball in the water is replayed from where you hit it), the **gust** (a band of fast air drawn as moving streaks; it bends a low ball, and a high one flies over it), **island greens** (with a drop zone), the **portal** (a ball that stops on the teal satellite green comes out beside the pin), the **arm** (a red bar sweeping in front of the green that flings the ball away), and **cart paths** (land on one and it runs a long way).

**Settings** (the host, in the lobby or before *Play again*):
- **Holes:** 9, or the **Wild Three** (3 holes, at most one obstacle).
- **Course:** *Today's* (made from the date, so everyone playing today gets the same holes and wind, in any room), *Random*, or a random course at the venue you pick.

**Together:** everyone plays the same course at their own pace. Other golfers on your hole show as coloured balls, and you watch their shots fly. 📋 opens the scorecard. The host can end the round early. Open `http://localhost:3000/?screen=golf` (or **Show Golf on this screen**) on a TV for a live leaderboard.

## Cornhole physics (what "3D" means here)

Regulation sizes: 2×4 ft board, top 4" high at the front and 12" at the back, 6" hole centred 9" from the top, front edge 27 ft from the foul line, 6"×6" bags. Each bag is simulated as a soft cushion (a 4×4 grid of linked particles), so it can:

- **hang on the lip** — it only drops when enough of it is over the hole,
- **be pushed in** — a low, flat throw that hits a hanging or blocking bag can knock it into the hole (even an opponent's: that's 3 for them),
- **stack** on another bag, and **knock** bags off the board,
- **hang off an edge** — if it touches the grass it doesn't count and is cleared, as are bags that hit the ground before the board.

**The throw:** power is the release speed (about 14–32 mph) and height is the release angle (12°–60°), so the same pull at a different height lands somewhere else, just like a real throw. The very flattest throws are knock-shots that skid right off the back unless something stops them. A small random wobble means no two throws are identical. The side-view indicator draws only the first part of the real flight path, so you still have to judge the landing yourself.

The host computer runs the physics on a background thread and sends every phone the same recorded motion, so everyone sees the identical throw.

## Fairness on Wi-Fi

- The host runs every game, so phones can't cheat (Battleship never sends your enemy's ship positions to your phone).
- **Timing is judged on each phone**, not by the server, so a slightly slower Wi-Fi connection doesn't cost you. Quick Draw times your reaction from the moment *your* screen turns green.
- The trade-off: someone with browser dev tools could fake their timing. This is for friends on a LAN, not a tournament.

## Files

- `server.js`: web server, rooms, seats, spectators, and keeping seats for phones that drop out
- `games/*.js`: rules for each game (one file each, no networking inside); `cornhole-physics.js` is the bag/board simulation, and `away.js` how long games wait for someone who's away
- `public/vendor/three.module.min.js`: three.js (MIT, see `three.LICENSE.txt`) for the 3D cornhole view, served locally
- `public/`: the phone app (`shell.js` is the menu/lobby; `public/games/*.js` draws each game)
- `nettest.js` / `nettest.bat`: connection doctor
- `games/kithba-questions.js`, `games/kithba-questions-more.js`, `games/kithba-categories.js`: the built-in questions (Bahrain, then the other categories), with sources
- `games/nukta.js`, `games/nukta-prompts.js`, `games/nukta-prompts-more.js`, `games/nukta-categories.js`: Nukta rules, prompts and categories
- `games/bank-store.js`, `games/nukta-store.js`, `public/admin-nukta.html`: your Nukta prompts and their admin page (Kithba's store uses the same base)
- `games/khamsa.js`, `public/games/khamsa.js`: Khamsa's rules, teams and computer players; the board, hand and TV view
- `games/shilla.js`, `games/shilla-mind.js`, `games/card-hands.js`, `public/games/shilla.js`: Shilla's rules, twists and helpers; how its computer divers judge a hand; which hand beats which; the screen
- `games/jibna.js`, `games/jibna-board.js`, `games/jibna-mind.js`, `public/games/jibna.js`: Jibna's rules; the four places and what they're worth; how its computer players plan a turn; the screen
- `games/golf.js`, `games/golf-course.js`, `public/games/golf.js`: golf rules and multiplayer, the course generator and shot physics, the phone screen (HUD, input, the map view)
- `public/games/golf3d.js`, `public/games/golf-paint.js`: the 3D view (ground shape, scenery, camera) and the painted course texture it and the mini-map use
- `public/screen-lobby.js`: the shared big-screen lobby (QR code, room code, player slots)
- `chat.js`, `public/chat.js`: the chat: who may write, how much and how fast; the panel and the bubbles
- `games/kithba-store.js`, `admin.js`, `public/admin.html`: your questions, the admin API and page
- `public/vendor/qrcode.js`: QR code generator (Kazuhiko Arase, MIT) for the big-screen lobby
- `data/` (created on first run): your questions, what's been played, and the admin PIN — back this folder up if you care about your questions
- `test/`: `npm test` (Node 22+) runs 197 rule, physics, AI, admin, chat and multiplayer tests

## Adding a game

Write `games/yourgame.js` exporting `meta` and `create(room)` returning `{ seatsChanged, message, view, tick?, stuck? }` (`stuck()` says whether the game has to wait for someone who's away), a matching `public/games/yourgame.js` that calls `GN.register('yourgame', (root, api) => ...)`, then add both to `server.js` and `index.html`. `connect4.js` is the simplest to copy from. `chat: true` in `meta` gives the game the chat; the top of `public/chat.js` says how it can tell the chat where names are, so that bubbles stay out of the way.

## Known limits

- Table Tennis is top-down arcade style: no ball height or table bounce.
- Cornhole bags don't flip over or roll; a bag that drops in the hole is counted when it's mostly below the board surface.
- Khamsa computer players build, block and save their Jacks for when they matter, but they don't plan ahead or guess what you're holding.
- Shilla's computer divers only know their own cards and what everyone can see. A crew of four of them gets about three dives in four right, a crew of six about three in five, so bigger crews are harder.
- Jibna's computer players plan one turn at a time; they don't try to get in your way.
- Risk computer players are solid but not expert: they focus a continent, attack with an advantage, and fortify their borders. Steam's extra modes (capitals, fog of war, blizzards, turn timers) aren't included yet.
- Kithba is English with Bahraini touches; the question text isn't translated to Arabic yet.
- Trusted networks only: no accounts or encryption. Don't expose it to the internet.
- Guest, office or hotel Wi-Fi often blocks phone-to-laptop traffic. Use home Wi-Fi or a phone hotspot.
