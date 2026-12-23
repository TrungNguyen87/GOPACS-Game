# How the game works, and why

This document is for whoever wants to check, change or defend the game. It says what is
real (with sources), what we made up, and which choices are deliberate. Facts were checked
in December 2026.

## What players should know afterwards

1. **Place.** The cable is full in one place. The country has enough electricity.
2. **Contract.** In the auction you sell a promise, not electricity. The call comes before 07:00, the day before.
3. **Redispatch.** Once the day-ahead market has closed, every MW here needs its opposite elsewhere. The grid operator pays the difference.
4. **Meter.** The meter has the last word, every quarter-hour.

In a game of 45 minutes or more, the phones ask about 1 to 3 before the start and again at the end, so the room can
see what it has learned.

## Two levels, with a door between them

At 12:00 on the day before delivery the day-ahead market closes. In the game a door slams. That moment decides how a
full cable can be solved, so it is the border between the two levels.

| | Level 1: Day-ahead | Level 2: Intraday |
|---|---|---|
| Time | From the auction, months before, to 12:00 on the day before; then the delivery | From 15:00 on the day before to 45 minutes before delivery; then the delivery |
| Goal | Keep the cable under its limit | Relieve the cable **and** keep the country in balance |
| Actions | Bid for a contract, answer the call, hold | Choose LESS or MORE, name a price, hold together with a partner |
| Consequence | No contract is no call. Whoever has a contract and lets go is not paid, and the cable goes over its limit | An order counts only if there is an opposite. If one side lets go, the cable or the country is in trouble |
| Who finds the opposite of a MW | The market, because it is still open | The grid operator, who buys it elsewhere and pays the difference |

In reality contracts and redispatch exist side by side, every day. The game shows them one after the other, because
people can learn one thing at a time. In level 2 the big screen shows the contracts that were called as well, as a part of the
load that is already solved.

The second goal of level 2 is not told beforehand. The room votes on it first (see below), and the guide for players keeps the
answer for its last page.

## The new part: GOPACS Auctions is not a day-ahead energy auction

GOPACS Auctions went live on 13 October 2026. It is easy to misunderstand, so level 1 is about it:

- The auction awards **contracts**, not electricity. A request usually covers several years.
- The contract is a *capacity steering contract* (CSC, in Dutch *capaciteitssturingscontract*). The
  company promises to use less (or more) when it is called.
- The **call** comes day-ahead: at the latest 07:00 on the day before delivery. That is before
  the ordinary day-ahead electricity market closes at 12:00, so a called company simply buys
  less, and nobody elsewhere has to do the opposite.
- The European day-ahead auction for electricity at 12:00 is separate and has not changed.

One question carries this whole difference. The room answers it in both levels: *“Kadijk must use 5 MW
less. Must somebody elsewhere use 5 MW more?”* At 06:52 the day before the answer is no. At
16:00 on the day itself it is yes.

## The game

| Part | Playing time | What happens | What it teaches |
|---|---|---|---|
| Lobby | while people arrive | Scan, a test call, practise the button, and three questions *(45 min and longer)* | Everybody's phone works |
| Start | 1½ min | Everybody holds a button to push the load under the limit, then lets go. Two customers each | A cable has a limit, and only together you stay under it |
| **Level 1** | | | |
| Auction | 3 min | Which button helps? Bid on a flex request | It must fit first, then the price counts |
| A winter evening | 2 min | 06:52 call, delivery, meter | The call comes before the market closes, so nobody else has to do anything |
| TenneT calls too *(extra)* | 2 min | Two calls for one contract | Accept both, follow the latest |
| A sunny Sunday *(45 min and longer)* | 3 min | Same cable, too much solar power, new auction | The mirror image: now MORE helps |
| Result of level 1 | ½ min | Up to three stars | |
| **Level 2** | | | |
| Sea eagles | 6½ min | 12:00 the market closes, 16:00 wind turbines stop, vote, talk, vote again, orders in pairs, delivery | Every MW needs its opposite; the spread |
| Colder than forecast *(60 min)* | 3 min | A cheap solution comes from an area that is full as well | No new congestion elsewhere |
| The clouds stay away *(45 min and longer)* | 2½ min | More sun than forecast: redispatch the other way round | Sell and buy change places |
| Result of level 2 | ½ min | Up to three stars, and what it cost next to level 1 | |
| **End** | 3 to 4½ min and the talk | The same three questions *(45 min and longer)*, explain it to your neighbour, results, talk cards | Saying it aloud makes it stick |

The playing time is the time of the clocks and of reading; talking comes on top. The game master chooses 35, 45 or 60 minutes,
or picks the rounds. `src/core/script.ts` is this table in code.

Every player looks after **two customers**: one in Kadijk, where the cable is full, and one in
Hemweg, across town. Both can use less or more. That gives four buttons, and they stay in the
same place on the phone all game long. Which of them helps depends on the situation.

## Three screens

| Screen | For | What it shows | What it never shows |
|---|---|---|---|
| Control screen | The game master | What to say, what the room sees, the right answer, who is busy, what comes next | A name with a score |
| Big screen | Everybody | The story, the question, the clock, what the room did | A right answer before its time; the name of somebody who did it wrong |
| Phone | One player | Your two customers, what to do now, your own result | Anything of another player, except the name of your partner |

The server makes a separate view for each of them, so a screen cannot leak what it does not get. The control screen gets the
view of the big screen as well, and draws the same picture in small. So the game can be led from another room.

The big screen cannot do anything. Whoever has the code can open one. A control screen needs the key that the first
one got when the game was opened. That one can lend the key to a phone or tablet with a code that works once and for two minutes. Up to five can
lead at the same time, and the first can take the lead back.

## By hand or automatic

The timeline is a fixed list of steps. A step has a clock for the players, or time to read, or neither.

- **Time for the players** (answering, bidding, ringing, delivering) ends by itself in both cases: at zero, or as soon as everybody is ready. With orders
  only at zero, because they may be changed until time is up.
- **What comes after it** waits for *Next* by hand, and comes by itself in automatic.
- **Time to read** exists only in automatic. By hand the game waits.
- **Some steps always wait** for the game master: the lobby and the talk cards at the end. Nobody can say how long a good conversation takes.
- **Some steps always follow** each other: letting go in the warm-up, a phone that rings, a delivery, and the two turns in *explain it to your neighbour*. There the
  timing is the scene. When TenneT rings, the game master tells a story, so that step always takes its twelve seconds.

The switch works at any moment. A round or a level can be finished early, and a round can be left out as long as it has not begun. There is no way
back, because bids and answers have been given. An earlier step can be shown again. The clock stands still meanwhile, as in a break, and goes on by itself
when the room is back. A clock that the game master had stopped by hand stays where it was.

## What is real

| In the game | Source |
|---|---|
| Auctions awards contracts; the operator publishes a request, companies bid, the operator assesses. Live since 13 October 2026 with Liander, Enexis and Stedin | [GOPACS: launching Auctions](https://www.gopacs.eu/en/news/launching-auctions/), [product page](https://www.gopacs.eu/en/products/auctions/), [Netbeheer Nederland](https://www.netbeheernederland.nl/artikelen/nieuws/netbeheerders-lanceren-gopacs-auctions-voor-openbare-uitvraag-naar-flexibel) |
| A bid is final. A bid must fit: connection in the area, enough MW, long enough per call | [Developer documentation](https://docs.gopacs.eu/docs/market-parties/auctions/), [API of Auctions](https://docs.gopacs.eu/openapi/auctions-v1.yaml) |
| The numbers on the last screen: open requests, MW, places | Live from the public Auctions API; without internet a copy of 22 December 2026 is shown with its date |
| A contract is called by 07:00 on the day before at the latest. The company can only accept | [CSC product conditions, Netbeheer Nederland](https://edsn-cms.files.svdcdn.com/production/Congestiemanagement/CSC-Productvoorwaarden-Netbeheer-Nederland.pdf?dm=1788178557), [GOPACS: CSC](https://www.gopacs.eu/en/products/csc-a/) |
| TenneT can call the same contract, two days before. A later message of the own operator already contains everything: accept both, follow the latest | [GOPACS: cross-operator activations from 1 November 2026](https://www.gopacs.eu/en/news/cross-operator-activations-possible-from-1-november/) |
| Redispatch runs from 15:00 on the day before until 45 minutes before delivery, always as two orders: one inside the area and an equal opposite outside it. The operator pays the difference, the spread | [GOPACS: from bid to settlement](https://www.gopacs.eu/en/news/from-redispatch-bid-to-settlement-what-happens-behind-the-scenes/), [GOPACS: redispatch](https://www.gopacs.eu/en/products/redispatch/) |
| Buy prices can be below zero. Then the buyer gets money too and the operator pays both. On average that has been so since 2024 | [Public GOPACS figures](https://api.gopacs-services.eu/public-reporting/performance-metrics/csv) |
| The opposite order must not come from an area that is itself full | [GOPACS: redispatch](https://www.gopacs.eu/en/products/redispatch/) |
| Delivery is measured per quarter-hour and it is all or nothing | [CSC product conditions](https://edsn-cms.files.svdcdn.com/production/Congestiemanagement/CSC-Productvoorwaarden-Netbeheer-Nederland.pdf?dm=1788178557), [verification of delivery](https://docs.gopacs.eu/docs/post-trading/verification-of-delivery/retrieving-verification-result) |
| The legal basis of all of this | [Systeemcode elektriciteit 2026](https://wetten.overheid.nl/BWBR0052336) |
| The setting: four substations in Amsterdam, a limit of 40 MW in Kadijk, the evening peak, and the sea eagles that stop the wind turbines | The FLEXCON 2024 workshop on which this game is based |

## What changed since the 2024 workshop

| Workshop slides (2024) | Now | Why it matters in the game |
|---|---|---|
| Two products: redispatch and the capacity limitation contract (CLC) | Redispatch is still there. Over time the CSC replaces the CLC: it can ask for less **and** for more | A customer has both buttons |
| Contracts exist; how you get one is not shown | Public auction since 13 October 2026 | Level 1 |
| Contract called at 08:00 | 07:00 at the latest | The clock says 06:52 |
| One grid operator | TenneT may call contracts of the regional operators since 1 November 2026 | An extra round in level 1 |
| “> 5 min” before delivery | Redispatch orders can be used until 45 minutes before delivery | The surprise comes at 16:00 for 19:00 |
| Every hour | Every quarter-hour | The button counts per quarter-hour |
| The story ends when the deal is made | Verification decides whether you are paid | The meter |
| “Grid operator” | Officially “system operator” (*systeembeheerder*) since the new Energy Act | Mentioned in the debrief; the game uses the everyday word |

The core of the workshop is unchanged and still right: sell inside, buy outside, and the grid
operator pays the difference.

## Rules we made up

Here the real rules are not public, or too slow for a workshop. The last talk card, which is in every game, lists what the game leaves out, and at the last step
the game master says aloud that the companies and prices were invented.

- **All prices, costs and companies.** Fees in real contracts are confidential. Redispatch is cheaper here than
  in reality: about €200 for every MWh that is solved, against €392 in 2025 and about €900 in 2026.
- **A call asks for so many MW less or more.** A real CSC sets a limit on the connection: at most, or at
  least, so many MW. Only redispatch asks for a change compared with the plan.
- **Only users take part.** In reality generators can too: a wind farm that makes less counts as a buy order.
- **How a bid wins.** Real operators look for the best fit and do not publish how they weigh. In the
  game a bid must fit. Then the lowest prices win until there are enough MW, and every winner gets the price it asked.
- **One price per MWh for a contract.** Real contracts mix a fixed fee per MW per month, a fee per call and a
  fee per MW for every quarter-hour delivered.
- **Speed.** The auction closes after 75 seconds and the result is immediate. In reality you hear
  from the grid operator within 14 days.
- **You see each other's bids** after the clock has stopped. In reality you do not.
- **The power price is always €150.** In reality it changes every quarter-hour.
- **Every MW in Kadijk counts fully.** In reality the place on the grid decides how well a MW helps.
- **The line holds at nine tenths.** Nobody has perfect thumbs, so in every hour at least 90% of what is needed is enough. In reality
  every company is checked by itself, and a quarter-hour counts completely or not at all.
- **No penalty.** Whoever does not deliver only misses the fee, and for redispatch the operator still pays the
  difference that was agreed. In reality the payment follows when an order is accepted, and too little delivery
  can lead to a financial correction and imbalance costs afterwards
  ([GOPACS: from bid to settlement](https://www.gopacs.eu/en/news/from-redispatch-bid-to-settlement-what-happens-behind-the-scenes/)).
- **No intraday market, no trading platforms, no bidding obligation, no limits per time of day.** The debrief names
  the first two. Real redispatch bids go through a trading platform (ETPA, EPEX SPOT) or TenneT's own channel.
- **Mostly redispatch.** In 2026 contracts were called far more often than redispatch was used. The
  game shows how both work, not how often.

## Choices

**Scores.** A price earns up to 100 points: the part of the profit that the best possible price would have earned, given what
everybody else did. An order that was used only partly counts for the MW that were used. Asking your costs is safe but earns little; asking
too much earns nothing. Whoever could not have won anything gets no points and loses none. Insight and
reliability together count about as much as prices. Whoever has nothing to deliver predicts whether the line will
hold, for a few points. What the computer did for a phone that was gone, or before a player came in, does not count for that player. Whoever comes in while
a step is still being explained takes part in all of it. Whoever comes in when its time is nearly up only takes part by doing something. A phone shows a percentage of what was possible, so that joining late or having no contract is no handicap. There are no points for speed, there is no ranking
during the game, and the room's result comes before the names at the end.

**Stars.** The room earns up to three per level. *Enough offers*: every request was filled and no MW was left unsolved.
*Kept our word*: in every hour at least nine tenths of what was agreed was delivered, on both sides. *Understood why*: more than half
gave the right answer to the question above, in level 2 after the talk. A star that is missing says why.

**Everything scales with the group.** The cable carries 40 MW for ten companies and grows with
every ten more. Below ten players the computer adds companies, clearly labelled.

**Nobody has to bid.** An untouched phone does nothing. A price somebody has set counts when the
clock stops, even without the last tap. The computer plays only for a phone that has lost its connection.

**No talk without a difference of opinion.** When at least 85% is right in the first vote of level 2, there is nobody left to convince. Then the game skips the
talk and the second vote.

**The game master decides the pace.** Every clock can be paused or made longer, except during a delivery. *Next* asks
for a second press when people are still busy, and at the start. A step does not listen to *Next* in its first second,
because there is no way back after a double press.

**First answers are kept.** A wrong tap immediately shows what it would do, privately, and may be
corrected. Only the first tap counts for the room's figures, so a discussion starts from what
people really thought.

**Everybody can take part.** A word, a sign or a pattern always goes with a colour. Whoever cannot keep a
finger on a button can tap it instead, from the lobby on, and the phone remembers that. The phone screens
also work with a keyboard, tell a screen reader what is new, and stay usable with text at 200%.

**Dutch and English, side by side.** Every sentence exists in both languages. The automatic checks
(`npm run typecheck` and `tests/core/texts.test.ts`) fail when a sentence, a number or a list item is
missing in one of them. The big screen can switch at any moment, and every phone has its own language.
To let people compare notes, the terms are these pairs everywhere:

| English | Nederlands |
|---|---|
| grid operator (officially system operator) | netbeheerder (officieel systeembeheerder) |
| flex request | flexvraag |
| auction, bid | veiling, bod |
| capacity steering contract (CSC) | capaciteitssturingscontract (CSC) |
| call (GOPACS: activation) | afroep |
| redispatch, sell order, buy order | redispatch, verkooporder, kooporder |
| the difference (spread) | het verschil (spread) |
| quarter-hour | kwartier |
| game master, players | spelleider, spelers |
| control screen, big screen | regiescherm, groot scherm |
| run sheet, step | draaiboek, stap |
| by hand, automatic | met de hand, automatisch |
| Next, Pause | Verder, Pauze |
| LESS, MORE | MINDER, MEER |

**Privacy.** The game asks for a first name only. A room and everything in it is deleted 24
hours after it was opened. If people are still playing then, it is deleted at most 12 hours later. There are no accounts, cookies or trackers. A phone remembers the
language, whether you tap or hold, and its place in the game, all in its own browser. It does not
remember the name.
