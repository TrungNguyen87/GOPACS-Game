# Project memory

What whoever works on this game next has to know: what was asked, what was decided and why, and what is easy to get wrong.
Update it when a decision or the status changes. What is still open is in [TODO.md](TODO.md), what changed per version in
[CHANGELOG.md](CHANGELOG.md), and the sources of all facts are in [docs/DESIGN.md](docs/DESIGN.md).

*In het kort: dit is het geheugen van het project. Wat er is gevraagd, wat er is besloten en waarom, en wat makkelijk misgaat.
Wat nog open staat, staat in [TODO.md](TODO.md). De handleidingen voor de spelleider en de spelers staan in [docs/](docs/), ook in het Nederlands.*

## What was asked

1. A game in which many people learn how GOPACS works, with a central computer and phones that join with a QR code.
   Cloudflare was given as an option. The start was a workshop from 2024, but the auctions of October 2026 had to be in it.
2. Everything in Dutch and in English.
3. Version 0.2: separate instructions for the game master and for players, with goals, actions, consequences and what to expect.
   Day-ahead and intraday as two levels. The game master walks through the timeline and goes from level to level, by hand or automatically.
   A control screen apart from the big screen, so that the game can be led without looking at the big screen. A changelog and this memory.
4. At the end of that session: a to-do list, and a text to start the next session with ([NEXT-SESSION.md](NEXT-SESSION.md)).
5. Before the real game: a test that Claude can run itself with a game master and five players, and a test of the deployment on Cloudflare. After that:
   step-by-step guides for the game master and the players, per role and per level, with goals, actions and consequences, and a tutorial video that goes
   from simple to complex.

## Status

Version 0.3.0, 23 December 2026. The game is complete in both languages, and everything is on the branch `main`. A dress rehearsal with a game master and
five players passed. There are step-by-step guides and a tutorial video in both languages; nobody has listened to the video yet. On 23 December the game was also put on a temporary Cloudflare account, and the owner saw it work there in a short check. Such a copy
is deleted after an hour unless somebody claims it. The game has not been played with a real audience. What was tested, and what was not, is in the
[README](README.md#what-has-been-tested-and-what-has-not). The next step is a rehearsal by people: see [TODO.md](TODO.md).

There is a private trial page, where the three screens play side by side without a server. Only its owner can open it. The address is in
[NEXT-SESSION.md](NEXT-SESSION.md), and `npm run trial` builds it.

## Decisions, and why

| Decision | Why |
|---|---|
| The border between the two levels is 12:00 on the day before, when the day-ahead market closes | That moment decides everything. Before it, the market itself finds the opposite of every MW. After it, the grid operator has to buy the opposite elsewhere |
| Level 1 is contracts from GOPACS Auctions, level 2 is redispatch | In reality both exist side by side. The game shows them one after the other, because players can learn one thing at a time. The guide says so |
| The second goal of level 2 (balance) is not told beforehand | The room votes on it first. A goal that people find by themselves sticks. So the word *balance* is in no text for players before that vote |
| The tutorial video may be seen before a game | So it never shows the second goal of level 2. It skips the screens that do, and covers the lines of the phone that would |
| The control screen has everything, the big screen has no buttons | The game master must be able to lead with their back to the wall. One place to press is easier than two |
| The control screen shows a small copy of the big screen, made from the same data | It is not a video of the window. So it also works when the big screen is on another computer |
| Three things on the control screen: say, watch, and answers to questions | A longer script is not read during a game. Once the game has started, every step fits on one screen without scrolling on a laptop |
| Every amount and percentage on the big screen is also on the control screen | Otherwise the game master has to look round after all. `tests/core/screens.test.tsx` compares them at every step |
| By hand is the standard, automatic is a switch | A good conversation cannot be planned. In automatic the game waits as long as it takes to read a step, but the talk cards always wait for a person |
| Time for the players ends by itself, also by hand | Phones close at zero, or when everybody is ready. The game master decides what happens after that |
| In a break, or while an earlier step is shown, the clock stands still | A room that looks at something else cannot answer. The clock goes on by itself when the room is back |
| During a delivery nothing stops, and nothing covers the big screen | It takes about fifteen seconds, and everybody has to see their own hour. The card of the game master counts along in large figures |
| What the computer held for a phone that was gone stays for the room, but counts neither for nor against the player | The big screen has already counted it. And a score is about what somebody did |
| No way back, but an earlier step can be shown again | Answers and bids have been given; going back would have to undo them. Showing it once more is what people really want |
| No points for speed, no ranking during the game, never a worst player | Speed rewards guessing, and a ranking makes the slower half give up |
| Whoever comes in starts with the step that is on, as long as its clock still has to start or has more than five seconds left | Then they miss nothing that counts. What was decided earlier is not theirs: it gives no points, and the phone says who did it |
| Later than that they wait for the next step, unless they do something or get more time | Five seconds is too short to think. Until then the computer finishes what it began for a company that they take over, but it begins nothing new |
| A score is a percentage of what somebody could have earned | Then it does not matter who came late, or whose customers had nothing to win. It can also go down |
| The line holds from nine tenths (`GOOD_ENOUGH` in `src/core/engine.ts`) | One slow thumb must not spoil the round for a whole room. Every screen tells it |
| Three stars per level for the room | The goal of a level is a goal of the group. A missing star says why, and that starts a conversation |
| Prices and companies are invented | Prices in real contracts are confidential |
| No accounts, a first name only, everything deleted after 24 hours | Privacy, and people join in ten seconds. While people are still playing, a game stays, but never longer than 36 hours |
| One room is one Durable Object with SQLite, no other services | A game survives a restart, and an idle game costs nothing |

## Easy to get wrong

- **GOPACS Auctions is not the day-ahead auction.** It awards contracts that usually last for years. It does not sell electricity, and it is not held every day.
- **A contract can ask for less use, for more use, or for both.** Do not write that a contract is for one kind of congestion only.
- **A call sets a limit** on the connection in reality. The game asks for a number of MW less or more, and says so.
- **GOPACS is not a market.** It is a platform of the Dutch grid operators. Orders come in through a trading platform or TenneT.
- **“Grid operator” is the everyday word.** The law says system operator, *systeembeheerder*.
- **The rules may change.** The facts are those of December 2026. Check the pages of GOPACS before the game is used much later.

## How to check the game

- `npm test` plays complete games with 3 to 100 simulated players, in every combination of rounds, by hand and automatically.
  It also runs the server in the real runtime of Cloudflare, with restarts in between.
- `tests/core/chaos.test.tsx` has a game master who presses anything at any moment, and phones that come and go, above all in the last seconds. After every press it
  looks if all screens are up to date, if everything is saved, and if no phone contradicts itself. When you add a button or a message, add it there too.
  After a change in the rules, play more games: `GAMES=400 npx vitest run tests/core/chaos.test.tsx --project core`.
- `tests/core/guides.test.ts` compares the guides with the game: names of steps and buttons, numbers, and both languages.
- `tests/core/screens.test.tsx` draws every step of a complete game on the big screen, the phones and the control screen, in both languages.
  It finds holes in a text, a sentence in the other language, words that give level 2 away too early, and numbers that only the big screen shows.
- `npm run crowd -- http://localhost:8787 CODE 30` lets thirty players join a running game.
- `node tools/games/rehearsal.cjs`, with `npm run dev`, is a dress rehearsal: a game master and five players in windows of their own, with a latecomer,
  a lost connection, a silent Wi-Fi drop and a page that loads again.
- `node tools/video/make.cjs` makes the tutorial video again, from the real game. The video is a recording: after a change in a screen or a text that is
  in it, it shows the old game. Make it again, and look at the pictures, because the rule about level 2 holds there too. How: the top of the file.
- **Try it on your own** on the first page shows all three screens together. This is the quickest way to see a change.
- [tools/README.md](tools/README.md): does every step fit on every screen, photos of any step, the pictures of the guides, and complete games over the network.

## Lessons

- The outcome of a round is only computed again when somebody holds or lets go (`engine.ts` remembers it for each meter). Without that, a full game with 100 players takes half as long again.
- Whoever changes a rule has to look at five places: `docs/DESIGN.md`, both guides for the game master, both guides for players, the cue cards, and *What this game left out*.
- Whoever changes what is in `State` (`src/core/state.ts`) raises its number `v` as well. A room from before the update is then deleted at once, instead of breaking halfway a round.
- A break, the join code and an earlier step can follow each other in any order. `rest` in the state remembers that there is a break, also while the code covers it.
  A press says which of them it is about and whether it goes on or off, because two control screens can be a moment apart. `tests/core/control.test.ts` tries the orders that went wrong.
- Many faults in the last versions were about people who come in halfway. `addPlayer` and `takePart` in `src/core/room.ts` decide about it, with `computerDecides` and `computerDelivers` in `src/core/engine.ts`.
  `tests/core/people.test.ts` lets somebody come in at every auction, call, delivery and order round: at the start, in the last seconds, after the end, and with 20 seconds
  more. It checks that the phone tells one story until the end of the level.
- Such a latecomer takes part as soon as they do something, but only when it can be carried out (`stillTakePart`). First look if the message is right, then let them take
  part, and only then look if the bid is final: until that moment it was the computer's.
- Two reasons for no points are two facts: nothing could be earned (`hopeless`), or it was not this player who did it (`late`, `helped`). When they were one, a phone told somebody
  who came in later that there had been nothing to earn.
- Rules for `.control main` also hit the small copy of the big screen inside it. Styles of the three screens live on one page in the trial, so
  every rule starts with the class of its own screen.
- iOS 26 can lose WebSockets on an address made of numbers ([WebKit 308073](https://bugs.webkit.org/show_bug.cgi?id=308073)). `src/client/link.ts` has the remedies, and at worst it loads the page again.
- Safari breaks on some compressed WebSocket messages ([WebKit 326651](https://bugs.webkit.org/show_bug.cgi?id=326651)). That is why `wrangler.jsonc` switches compression off.
- A connection can break without a word, above all when a phone goes to sleep. The client sends *ping* every 15 seconds, and the server answers without waking up.
  After 90 seconds of silence the server gives a phone up. As long as a phone has no connection, the computer plays for it, and that gives no points.
- `wrangler dev` starts again when anything changes in the folder, also in `node_modules`. A test or a build during a game breaks all connections for a second.
  The real screens come back by themselves. The simulated players of `npm run crowd` do not. For a long test game, start the server from a real copy of the folder:
  copying it with hard links (`cp -al`) also counts as a change.
- A page may only make sound and fill the screen after a click. That is why somebody has to click once on the big screen.
- `npx wrangler deploy --temporary` puts the game online without an account, for an hour unless somebody claims it. Without a terminal it accepts
  Cloudflare's terms by itself, so ask the owner first. A request from a cloud session met a *Verify you are human* check there: let a person try such a
  copy, and do not work around the check.
- WebSockets did get through the proxy of a cloud session on 23 December, although `/root/.ccr/README.md` says that they do not work there.
