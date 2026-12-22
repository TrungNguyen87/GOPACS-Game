# Hold the line: a game about GOPACS

*[Nederlands](#blijf-aan-de-lijn-een-spel-over-gopacs)*

A learning game for a whole room. One computer with a projector shows the city, and everybody
plays on their own phone after scanning a QR code. Together the players keep a full cable in
Amsterdam under its limit, the way GOPACS does it in reality: with contracts that are called
the day before, and with redispatch on the day itself.

![The big screen during a delivery: three evening hours of a full cable. The first hour is solved, in the second hour 4 MW still has to go](docs/images/hold.jpg)

![Five moments on a phone: your two customers, a bid in the auction, the grid operator calling, hold now, and the meter](docs/images/phones.jpg)

- **3 to 100 players, 35 to 50 minutes**, depending on the parts you choose
- **English and Dutch.** The big screen can switch at any moment, and every phone chooses its own language
- **No app, no accounts.** Players only type a first name, and everything is deleted after 24 hours
- **Up to date as of December 2026**, including GOPACS Auctions (October 2026) and calls by TenneT (November 2026)

This is a learning game. It is not made or endorsed by GOPACS or a grid operator. Companies
and prices are invented; [what is real and what is not](docs/DESIGN.md) is written down with sources.

## Try it

Install [Node.js](https://nodejs.org) 22.19 or newer, and type in this folder:

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:8787 and choose **Try it on your own**. Big screen and phone appear side by
side, and the computer plays the other people.

## Play it with a group

Read the [guide for the facilitator](docs/FACILITATOR.md) first ([ook in het Nederlands](docs/BEGELEIDER.md)).

### Option 1: on your own laptop

Good for a trial, and for places with their own Wi-Fi. Nothing leaves the room.

```bash
npm run play
```

After a few seconds the window says that the game is ready. Open http://localhost:8787 on the laptop and
start a game. The QR code shows phones the way, to an address such as `http://192.168.1.20:8787`. Phones
must be on the same Wi-Fi. If the firewall asks whether the program may use the network, allow it.

Guest and company Wi-Fi often stops devices from seeing each other. Then phones cannot connect,
and you need option 2.

Try it with an iPhone first. With iOS 26, Safari can [lose the connection for good](https://bugs.webkit.org/show_bug.cgi?id=308073),
above all after the screen was locked. The game uses remedies that worked for others; at worst the page
loads itself again, and the player goes on. On simulated iPhones everything went well, but this problem did
not show there either, and nobody has tried a real iPhone yet. Option 2 avoids it: it only happens with an
address made of numbers.

### Option 2: online, with Cloudflare

Works everywhere, also when phones use mobile data. You need a
[Cloudflare account](https://dash.cloudflare.com/sign-up). Log in once:

```bash
npx wrangler login
```

Then put the game online. The command prints the address.

```bash
npm run deploy
```

Anybody who knows the address can open a game. If you do not want that, set an organiser key. The
first page then asks for it before it starts a game; players never need it.

```bash
npx wrangler secret put HOST_KEY
```

Good to know:

- **Free or paid plan?** The free plan should do, even for 100 players. Cloudflare allows a server like this
  [30 seconds of computing time per message](https://developers.cloudflare.com/durable-objects/platform/limits/);
  in simulated games with 100 players no message needed more than 25 milliseconds. Such a game stores about
  3,200 changes, and [100,000 a day are free](https://developers.cloudflare.com/durable-objects/platform/pricing/).
  Nobody has tried it on a real account yet, so rehearse with the number of players you expect (see below).
- **Never deploy during a game.** Phones reconnect by themselves, but it disturbs the players.
- **Where is the data?** A game runs and is stored inside the EU, and is deleted 24 hours after it was opened.
- **Company networks** sometimes block new `workers.dev` addresses. For regular use, connect a domain
  of your own in the Cloudflare dashboard.

### Rehearse with automatic players

This fills a game with players who play by themselves. Type it in a second window, with the code from the
big screen. Is the game online? Then use its address instead of `http://localhost:8787`.

```bash
npm run crowd -- http://localhost:8787 KVTM 30
```

## For developers

| Command | What it does |
|---|---|
| `npm run dev` | Builds the screens and runs everything locally, as on Cloudflare |
| `npm test` | Rules, complete simulated games, and the server in the real Workers runtime |
| `npm run typecheck` | TypeScript |
| `npm run build` | Builds the screens into `dist/client` |

```text
src/core      The game: script, market, scores, room. No browser and no server needed.
src/server    Cloudflare Worker, and one Durable Object per room
src/client    host/ (big screen), phone/, demo and first page; text/en.ts and text/nl.ts
tests         core/ and server/
```

- **The server decides everything.** A screen receives one `view` with exactly what it may show, and
  sends small messages back. Secrets such as the right answer are not in a view before they are shown.
- **Every room is one Durable Object** with WebSockets that hibernate, so an idle game costs nothing.
  The state is saved after every change and survives a restart.
- **Change a text** in `src/client/text`, always in both languages. The checks complain when a sentence,
  a number or a list item is missing in one of them.
- **Change the rules**: prices, hours and limits in `src/core/scenario.ts`, customers in
  `src/core/customers.ts`, the order of the steps in `src/core/script.ts`.

## What has been tested, and what has not

- **Tested:** the rules and complete games with 3 to 100 simulated players, on every change; complete
  games over real network connections with 5 to 100 players, on one computer; the screens in both
  languages, from a small phone (320 pixels wide) to a very wide projector, in Chromium, in Firefox, and
  in WebKit for Linux, which has the same engine as Safari; starting it on Windows, on a Mac and on Linux;
  a complete game with the big screen in Safari on a Mac; and one player in Safari on a simulated iPhone,
  who taps, types and holds as a finger does, from joining to the end of the first winter day.
- **Not tested yet:** a real Cloudflare account, real phones, a screen reader, and a real audience. So
  rehearse once in the room itself, with a few different phones.
- **Phones** need an up-to-date browser; on an iPhone that means iOS 16 or newer.

---

# Blijf aan de lijn: een spel over GOPACS

Een leerspel voor een hele zaal. Eén computer met een beamer laat de stad zien, en iedereen speelt mee
op de eigen telefoon na het scannen van een QR-code. Samen houden de spelers een volle kabel in
Amsterdam onder de limiet, zoals GOPACS dat in het echt doet: met contracten die de dag ervoor worden
afgeroepen, en met redispatch op de dag zelf.

![Het grote scherm tijdens het leveren: drie avonduren van een volle kabel. Het eerste uur is opgelost, in het tweede uur moet er nog 4 MW af](docs/images/vasthouden.jpg)

![Vijf momenten op een telefoon: je twee klanten, een bod in de veiling, de netbeheerder die belt, nu vasthouden, en de meter](docs/images/telefoons.jpg)

- **3 tot 100 spelers, 35 tot 50 minuten**, afhankelijk van de delen die je kiest
- **Nederlands en Engels.** Het grote scherm kan op elk moment wisselen, en elke telefoon kiest zijn eigen taal
- **Geen app, geen accounts.** Spelers typen alleen een voornaam, en alles is na 24 uur weg
- **Bijgewerkt tot december 2026**, met GOPACS Auctions (oktober 2026) en afroepen door TenneT (november 2026)

Dit is een leerspel. Het is niet gemaakt of goedgekeurd door GOPACS of een netbeheerder. Bedrijven en
prijzen zijn verzonnen; [wat echt is en wat niet](docs/DESIGN.md) staat op een rij, met bronnen (in het Engels).

**Zelf proberen.** Installeer [Node.js](https://nodejs.org) 22.19 of nieuwer en typ in deze map:

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:8787, kies rechtsboven **Nederlands** en dan **Probeer het in je eentje**.

**Met een groep, op je eigen laptop.** Lees eerst de [handleiding voor de begeleider](docs/BEGELEIDER.md).
Zitten alle telefoons op dezelfde wifi, dan is je laptop genoeg. Vraagt de firewall of het programma het netwerk
mag gebruiken, sta dat dan toe.

```bash
npm run play
```

Na een paar tellen meldt het venster dat het spel klaarstaat. Open dan http://localhost:8787 op je laptop en start
een spel. De QR-code wijst telefoons de weg.

Probeer het eerst met een iPhone. Met iOS 26 kan Safari [de verbinding voorgoed kwijtraken](https://bugs.webkit.org/show_bug.cgi?id=308073),
vooral nadat het scherm op slot ging. Het spel gebruikt middelen die bij anderen hielpen; in het uiterste geval
laadt de pagina zichzelf opnieuw, en speelt de speler gewoon verder. Op nagebootste iPhones ging alles goed, maar
dit probleem deed zich daar ook niet voor, en een echte iPhone heeft nog niemand geprobeerd. Online speelt dit
niet: het gebeurt alleen bij een adres dat uit cijfers bestaat.

**Met een groep, online.** Op gastwifi en bedrijfsnetwerken kunnen apparaten elkaar vaak niet zien. Zet het
spel dan online met een [Cloudflare-account](https://dash.cloudflare.com/sign-up). Log één keer in:

```bash
npx wrangler login
```

Zet het spel daarna online. Het commando laat het adres zien.

```bash
npm run deploy
```

Iedereen die het adres kent, kan een spel openen. Wil je dat niet, stel dan een sleutel in; alleen wie een
spel start, moet die invullen.

```bash
npx wrangler secret put HOST_KEY
```

- **Gratis of betaald?** Het gratis abonnement hoort genoeg te zijn, ook voor 100 spelers. Cloudflare geeft zo'n server
  [30 seconden rekentijd per bericht](https://developers.cloudflare.com/durable-objects/platform/limits/); in
  gesimuleerde spellen met 100 spelers had geen bericht meer dan 25 milliseconden nodig. Zo'n spel slaat ongeveer
  3.200 wijzigingen op, en [100.000 per dag zijn gratis](https://developers.cloudflare.com/durable-objects/platform/pricing/).
  Op een echt account is dit nog niet geprobeerd, dus oefen eerst met zoveel spelers als je verwacht.
- **Zet nooit een nieuwe versie online tijdens een spel.** Telefoons maken vanzelf weer verbinding, maar het stoort de spelers.
- **Waar staan de gegevens?** Binnen de EU, en alles wordt 24 uur na het openen van het spel verwijderd.
- **Bedrijfsnetwerken** blokkeren nieuwe adressen op `workers.dev` soms. Speel je vaker, koppel dan een eigen
  domein in het dashboard van Cloudflare.
- **Oefen met automatische spelers.** Dit laat 30 spelers meedoen. Typ het in een tweede venster, met de code van
  het grote scherm. Staat het spel online, neem dan dat adres in plaats van `http://localhost:8787`:

```bash
npm run crowd -- http://localhost:8787 KVTM 30
```

**Wat is getest, en wat niet.** Wel: de regels en complete spellen met 3 tot 100 gesimuleerde spelers; spellen
over echte verbindingen op één computer; alle schermen in beide talen, in Chromium, in Firefox en in WebKit voor
Linux, dat dezelfde kern heeft als Safari; het starten op Windows, op een Mac en op Linux; een compleet spel met het
grote scherm in Safari op een Mac; en één speler in Safari op een nagebootste iPhone, die tikt, typt en vasthoudt
zoals een vinger dat doet, van meedoen tot het einde van de eerste winterdag. Nog niet: een echt Cloudflare-account,
echte telefoons, een schermlezer en een echte zaal. Oefen dus een keer in de zaal zelf, met een paar verschillende
telefoons. Telefoons hebben een recente browser nodig; op een iPhone is dat iOS 16 of nieuwer.
