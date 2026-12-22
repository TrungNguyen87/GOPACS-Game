# How the game works, and why

This document is for whoever wants to check, change or defend the game. It says what is
real (with sources), what we made up, and which choices are deliberate. Facts were checked
in December 2026.

## What players should know afterwards

1. **Place.** The cable is full in one place. The country has enough electricity.
2. **Contract.** In the auction you sell a promise, not electricity. The call comes before 07:00, the day before.
3. **Redispatch.** On the day itself every MW here needs its opposite elsewhere. The grid operator pays the difference.
4. **Meter.** The meter has the last word, every quarter-hour.

The game asks about 1 to 3 on the phones before it starts and again at the end, so the room
can see what it has learned.

## The new part: GOPACS Auctions is not a day-ahead energy auction

GOPACS Auctions went live on 13 October 2026. It is easy to misunderstand, so the game
spends most of its first half on it:

- The auction awards **contracts**, not electricity. A request usually covers several years.
- The contract is a *capacity steering contract* (CSC, in Dutch *capaciteitssturingscontract*). The
  company promises to use less (or more) when it is called.
- The **call** comes day-ahead: at the latest 07:00 on the day before delivery. That is before
  the ordinary day-ahead electricity market closes at 12:00, so a called company simply buys
  less, and nobody elsewhere has to do the opposite.
- The European day-ahead auction for electricity at 12:00 is separate and has not changed.

One question carries this whole difference. The room answers it twice: *“Kadijk must use 5 MW
less. Must somebody elsewhere use 5 MW more?”* At 06:52 the day before the answer is no. At
16:00 on the day itself it is yes.

## The game

| Part | Minutes | What happens | What it teaches |
|---|---|---|---|
| Lobby | while people arrive | Scan, a test call, three questions, practise the button | Everybody's phone works |
| Warm-up | 1½ | Everybody holds a button to push the load under the limit, then lets go | A cable has a limit, and only together you stay under it |
| Auction | 6 | Two customers each; which button helps? Bid on a flex request | It must fit first, then the price counts |
| Winter, day 1 | 13 | 06:52 call, 12:00 market closes, 16:00 surprise, redispatch, delivery, meter | Contract against redispatch; the spread |
| Winter, day 2 | 5 | TenneT calls too; a cheap solution comes from an area that is full as well | Follow the latest message; no new congestion elsewhere |
| Summer | 7 | Same cable, too much solar power, new auction | The mirror image: now MORE helps |
| End | 7 and the debrief | Same three questions, explain it to your neighbour, results, talk | Saying it aloud makes it stick |

Winter day 2, summer and the questions can be switched off in the lobby. The shortest version is
about 19 minutes of playing, the longest 29.

Every player looks after **two customers**: one in Kadijk, where the cable is full, and one in
Hemweg, across town. Both can use less or more. That gives four buttons, and they stay in the
same place on the phone all game long. Which of them helps depends on the situation.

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
| Contracts exist; how you get one is not shown | Public auction since 13 October 2026 | First half of the game |
| Contract called at 08:00 | 07:00 at the latest | The clock says 06:52 |
| One grid operator | TenneT may call contracts of the regional operators since 1 November 2026 | Winter, day 2 |
| “> 5 min” before delivery | Redispatch orders can be used until 45 minutes before delivery | The surprise comes at 16:00 for 19:00 |
| Every hour | Every quarter-hour | The button counts per quarter-hour |
| The story ends when the deal is made | Verification decides whether you are paid | The meter |
| “Grid operator” | Officially “system operator” (*systeembeheerder*) since the new Energy Act | Mentioned in the debrief; the game uses the everyday word |

The core of the workshop is unchanged and still right: sell inside, buy outside, and the grid
operator pays the difference.

## Rules we made up

Here the real rules are not public, or too slow for a workshop. The debrief says so aloud on its last card.

- **All prices, costs and companies.** Fees in real contracts are confidential. Redispatch is cheaper here than
  in reality: about €200 for every MWh that is solved, against €392 in 2025 and about €900 in 2026.
- **A call asks for so many MW less or more.** A real CSC sets a limit on the connection: at most, or at
  least, so many MW. Only redispatch asks for a change compared with the plan.
- **Only users take part.** In reality generators can too: a wind farm that makes less counts as a buy order.
- **How a bid wins.** Real operators look for the best fit and do not publish how they weigh. In the
  game a bid must fit and then the lowest price wins.
- **One price per MWh for a contract.** Real contracts mix a fixed fee per MW per month, a fee per call and a
  fee per MW for every quarter-hour delivered.
- **Speed.** The auction closes after 75 seconds and the result is immediate. In reality you hear
  from the grid operator within 14 days.
- **You see each other's bids** after the clock has stopped. In reality you do not.
- **The power price is always €150.** In reality it changes every quarter-hour.
- **Every MW in Kadijk counts fully.** In reality the place on the grid decides how well a MW helps.
- **No penalty.** Whoever does not deliver only misses the fee, and for redispatch the operator still pays the
  difference that was agreed. In reality the payment follows when an order is accepted, and too little delivery
  can lead to a financial correction and imbalance costs afterwards
  ([GOPACS: from bid to settlement](https://www.gopacs.eu/en/news/from-redispatch-bid-to-settlement-what-happens-behind-the-scenes/)).
- **No intraday market, no trading platforms, no bidding obligation, no limits per time of day.** The debrief names
  the first two. Real redispatch bids go through a trading platform (ETPA, EPEX SPOT) or TenneT's own channel.
- **Mostly redispatch.** In 2026 contracts were called far more often than redispatch was used. The
  game shows how both work, not how often.

## Choices

**Scores.** A price earns up to 100 points: the closer to the best price that would still have
won, if everybody else had done the same, the more. Asking your costs is safe but earns little; asking
too much earns nothing. Whoever could not have won anything gets no points and loses none. Insight and
reliability together count about as much as prices. There are no points for speed, there is no ranking
during the game, and the room's result comes before the three names at the end.

**Everything scales with the group.** The cable carries 40 MW for ten companies and grows with
every ten more. Below ten players the computer adds companies, clearly labelled.

**Nobody has to bid.** An untouched phone does nothing. A price somebody has set counts when the
clock stops, even without the last tap. The computer plays only for a phone that has lost its connection.

**The facilitator decides the pace.** Answering, bidding, ringing, the warm-up and the talks in pairs have a
clock, and that clock can be paused or made longer. Delivering runs by itself. Everything else waits for
*Next*. A step does not listen to *Next* in its first second, because there is no way back after a double press.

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
| LESS, MORE | MINDER, MEER |

**Privacy.** The game asks for a first name only. A room and everything in it is deleted 24
hours after it was opened. There are no accounts, cookies or trackers. A phone remembers the
language, whether you tap or hold, and its place in the game, all in its own browser. It does not
remember the name.
