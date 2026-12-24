# Hold the line: a game about GOPACS

*[Nederlands](#blijf-aan-de-lijn-een-spel-over-gopacs)*

A learning game for a whole room. Together the players keep a full cable in Amsterdam under its limit, the way
GOPACS does it in reality. Everybody plays on their own phone after scanning a QR code.

![The big screen during a delivery: a quiet hour, and the hour in which everybody who was called holds the button](docs/images/hold.jpg)

- **Two levels.** Level 1 is day-ahead: win a contract in an auction, and deliver when you are called. Level 2 is
  intraday: something changes after the market has closed, and the room solves it with redispatch
- **Three screens.** A control screen for the game master, a big screen for everybody, and a phone for each player.
  The game master can lead the whole game without looking at the big screen
- **By hand or automatic.** The game master takes the room through the timeline, or the game goes on by itself
- **3 to 100 players, 35 to 60 minutes**, depending on the rounds you choose
- **English and Dutch.** Every screen has its own language, and it can change at any moment
- **No app, no accounts.** Players only type a first name, and everything is deleted the next day
- **Up to date as of December 2026**, including GOPACS Auctions (October 2026) and calls by TenneT (November 2026)

![The control screen: the timeline, what to say, the big screen in small, the clock, and the button Next](docs/images/control.jpg)

![Five moments on a phone: your two customers, a bid in the auction, the grid operator calling, hold now, and the meter](docs/images/phones.jpg)

This is a learning game. It is not made or endorsed by GOPACS or a grid operator. Companies
and prices are invented; [what is real and what is not](docs/DESIGN.md) is written down with sources.

## How to play

| Guide | English | Nederlands |
|---|---|---|
| For the game master | [Read](docs/GAME-MASTER.md) · [PDF](docs/GAME-MASTER.pdf) | [Lees](docs/SPELLEIDER.md) · [Pdf](docs/SPELLEIDER.pdf) |
| For players | [Read](docs/PLAYERS.md) · [PDF](docs/PLAYERS.pdf) | [Lees](docs/SPELERS.md) · [Pdf](docs/SPELERS.pdf) |
| Video for both: from the three screens to leading a game | [Watch](docs/video/tutorial-en.mp4) (6½ minutes) | [Kijk](docs/video/tutorial-nl.mp4) (7 minuten) |

The game shows them as well, for example at `/players` and `/game-master`. Players do not have to read anything
beforehand: their phone tells them what to do. The last page of their guide has the answers.

## Try it

Get the project first: on GitHub press **Code**, then **Download ZIP**, and unpack it. Install [Node.js](https://nodejs.org)
22.19 or newer. Open a terminal window in the folder of the project, and type this once:

```bash
npm install
```

Then start it:

```bash
npm run dev
```

Open http://localhost:8787 and choose **Try it on your own**. The control screen, the big screen and a phone
appear together, and the computer plays the other people.

## Play it with a group

Read the [guide for the game master](docs/GAME-MASTER.md) first. It explains how to set up the screens and how to lead the game.
For both options you need the project and `npm install`, as above.

### Option 1: on your own laptop

Good for a trial, and for places with their own Wi-Fi. Nothing leaves the room.

```bash
npm run play
```

After a few seconds the window says that the game is ready. Open http://localhost:8787 on the laptop and
choose **Lead a game**. The QR code shows phones the way, to an address such as `http://192.168.1.20:8787`. Phones
must be on the same Wi-Fi. If the firewall asks whether the program may use the network, allow it.

Leave this folder alone while you play. A build, a test or an installation starts the server again. The game
goes on after a second and phones reconnect by themselves, but it disturbs the players.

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

Then put the game online:

```bash
npm run deploy
```

With a new account it first asks for a name on `workers.dev`. Say yes, and choose a short one: people who cannot scan the code have
to type it. Then it prints the address of the game.

Anybody who knows the address can open a game. If you do not want that, set an organiser key. The
first page then asks for it before somebody leads a game; players never need it.

```bash
npx wrangler secret put HOST_KEY
```

Good to know:

- **Free or paid plan?** The free plan should do, even for 100 players. Cloudflare allows a server like this
  [30 seconds of computing time per message](https://developers.cloudflare.com/durable-objects/platform/limits/);
  in simulated games with 100 players no message needed more than a tenth of a second. The longest game stores about
  4,000 changes, and [100,000 a day are free](https://developers.cloudflare.com/durable-objects/platform/pricing/).
  Nobody has tried it on a real account yet, so rehearse with the number of players you expect (see below).
- **Never deploy during a game.** Phones reconnect by themselves, but it disturbs the players.
- **Where is the data?** A game runs and is stored inside the EU, and is deleted 24 hours after it was opened. If people are still
  playing then, it is deleted at most 12 hours later. So open a new game on the day itself.
- **Company networks** sometimes block new `workers.dev` addresses. For regular use, connect a domain
  of your own in the Cloudflare dashboard.

### Rehearse with automatic players

This fills a game with players who play by themselves. Type it in a second window, with the code of your
game. Is the game online? Then use its address instead of `http://localhost:8787`.

```bash
npm run crowd -- http://localhost:8787 KVTM 30
```

## For developers

| Command | What it does |
|---|---|
| `npm run dev` | Builds the screens and runs everything locally, as on Cloudflare |
| `npm test` | Rules, complete simulated games, and the server in the real Workers runtime |
| `npm run typecheck` | TypeScript |
| `npm run build` | Builds the screens and the pages of the guides into `dist/client` |
| `npm run pdf` | Makes the PDFs in `docs/` again, after a change in a guide |
| `npm run screens`, `pictures`, `trial` | Check every step on every screen, make the pictures of the guides, build the trial page: see [tools](tools/README.md) |

```text
src/core      The game: script, market, scores, room. No browser and no server needed.
src/server    Cloudflare Worker, and one Durable Object per room
src/client    control/ (game master), wall/ (big screen), phone/, the trial and the first page
              text/ has all sentences of the game; control/cues.*.ts has what the game master can say
docs          The guides, and why the game is as it is
tests         core/ and server/
tools         To check the screens, to make the pictures of the guides, and to play complete games
```

What changed is in the [changelog](CHANGELOG.md), and why things are as they are in the [project memory](MEMORY.md).
What is still open is on the [to-do list](TODO.md). To go on with Claude, start with [this text](NEXT-SESSION.md).

- **The server decides everything.** A screen receives one `view` with exactly what it may show, and
  sends small messages back. Secrets such as the right answer are not in a view before they are shown.
- **Every room is one Durable Object** with WebSockets that hibernate, so an idle game costs nothing.
  The state is saved after every change and survives a restart.
- **Change a text** in `src/client/text` or `src/client/control`, always in both languages. The checks complain when a
  sentence, a number or a list item is missing in one of them, and when a guide uses another name for a step or a button.
- **Change the rules**: prices, hours and limits in `src/core/scenario.ts`, customers in
  `src/core/customers.ts`, the order of the steps in `src/core/script.ts`.

## What has been tested, and what has not

- **Tested:** the rules and complete games with 3 to 100 simulated players, on every change. Complete games over
  real network connections, by hand and automatic, with up to 100 players, on one computer. A server that stops
  in the middle of a game and comes back. Every step on every screen, in both languages, from a small phone
  (320 pixels wide) to a very wide projector, in Chromium, in Firefox, and in WebKit for Linux, which has the same
  engine as Safari. Version 0.2.1 on a real Windows computer: installing it, starting it, and a first round with ten
  simulated players. A dress rehearsal with a game master and five players, each in a window of their own, with
  connections that drop on the way. A short check online, on a temporary Cloudflare account.
- **Tested with version 0.1 only:** starting it on a Mac, a complete game with the big screen in Safari on a Mac, and
  one player in Safari on a simulated iPhone.
- **Not tested yet:** a whole game online, on a Cloudflare account of your own, real phones, a screen reader,
  and a real audience. So rehearse once in the room itself, with a few different phones.
- **Phones** need an up-to-date browser; on an iPhone that means iOS 16 or newer.

---

# Blijf aan de lijn: een spel over GOPACS

Een leerspel voor een hele zaal. Samen houden de spelers een volle kabel in Amsterdam onder de limiet, zoals GOPACS
dat in het echt doet. Iedereen speelt mee op de eigen telefoon na het scannen van een QR-code.

![Het grote scherm tijdens het leveren: een stil uur, en het uur waarin iedereen die is afgeroepen de knop vasthoudt](docs/images/vasthouden.jpg)

- **Twee levels.** Level 1 is day-ahead: win een contract in een veiling, en lever als je wordt afgeroepen. Level 2 is
  intraday: er verandert iets nadat de markt is gesloten, en de zaal lost het op met redispatch
- **Drie schermen.** Een regiescherm voor de spelleider, een groot scherm voor iedereen, en een telefoon voor elke speler.
  De spelleider kan het hele spel leiden zonder naar het grote scherm te kijken
- **Met de hand of automatisch.** De spelleider neemt de zaal mee door de tijdlijn, of het spel gaat vanzelf verder
- **3 tot 100 spelers, 35 tot 60 minuten**, afhankelijk van de rondes die je kiest
- **Nederlands en Engels.** Elk scherm heeft zijn eigen taal, en die kan op elk moment wisselen
- **Geen app, geen accounts.** Spelers typen alleen een voornaam, en alles wordt de volgende dag gewist
- **Bijgewerkt tot december 2026**, met GOPACS Auctions (oktober 2026) en afroepen door TenneT (november 2026)

![Het regiescherm: de tijdlijn, wat je kunt zeggen, het grote scherm in het klein, de klok, en de knop Verder](docs/images/regie.jpg)

![Vijf momenten op een telefoon: je twee klanten, een bod in de veiling, de netbeheerder die belt, nu vasthouden, en de meter](docs/images/telefoons.jpg)

Dit is een leerspel. Het is niet gemaakt of goedgekeurd door GOPACS of een netbeheerder. Bedrijven en
prijzen zijn verzonnen; [wat echt is en wat niet](docs/DESIGN.md) staat op een rij, met bronnen (in het Engels).

**Hoe speel je het?** Lees de [handleiding voor de spelleider](docs/SPELLEIDER.md) ([pdf](docs/SPELLEIDER.pdf)). Voor de
spelers is er een [korte handleiding](docs/SPELERS.md) ([pdf](docs/SPELERS.pdf)), maar vooraf lezen hoeft niet: hun telefoon
vertelt wat ze moeten doen. Op de laatste pagina ervan staan de antwoorden. Het spel laat de handleidingen ook zelf zien, op
`/spelleider` en `/spelers`.
Liever kijken? Er is een [uitlegvideo](docs/video/tutorial-nl.mp4) van zo’n zeven minuten, die niet verklapt waar level 2 om draait.

**Zelf proberen.** Haal eerst het project op: druk op GitHub op **Code** en dan op **Download ZIP**, en pak het uit. Installeer
[Node.js](https://nodejs.org) 22.19 of nieuwer. Open een terminalvenster in de map van het project en typ dit één keer:

```bash
npm install
```

Start het daarna:

```bash
npm run dev
```

Open http://localhost:8787, kies rechtsboven **Nederlands** en dan **Probeer het in je eentje**. Je ziet het
regiescherm, het grote scherm en een telefoon bij elkaar, en de computer speelt de anderen.

**Met een groep, op je eigen laptop.** Ook hiervoor heb je het project en `npm install` nodig, zoals hierboven. Zitten alle telefoons op dezelfde wifi, dan is je laptop genoeg. Vraagt de firewall of het programma het netwerk
mag gebruiken, sta dat dan toe.

```bash
npm run play
```

Na een paar tellen meldt het venster dat het spel klaarstaat. Open dan http://localhost:8787 op je laptop en kies
**Leid een spel**. De QR-code wijst telefoons de weg.

Laat deze map met rust zolang je speelt. Een build, een test of een installatie start de server opnieuw. Het spel
gaat na een seconde verder en telefoons maken vanzelf weer verbinding, maar het stoort de spelers.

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

Zet het spel daarna online:

```bash
npm run deploy
```

Bij een nieuw account vraagt het eerst om een naam op `workers.dev`. Zeg ja en kies een korte: wie de code niet kan scannen, moet die
overtypen. Daarna verschijnt het adres van het spel.

Iedereen die het adres kent, kan een spel openen. Wil je dat niet, stel dan een sleutel in; alleen wie een
spel leidt, moet die invullen.

```bash
npx wrangler secret put HOST_KEY
```

- **Gratis of betaald?** Het gratis abonnement hoort genoeg te zijn, ook voor 100 spelers. Cloudflare geeft zo'n server
  [30 seconden rekentijd per bericht](https://developers.cloudflare.com/durable-objects/platform/limits/); in
  gesimuleerde spellen met 100 spelers had geen bericht meer dan een tiende seconde nodig. Het langste spel slaat ongeveer
  4.000 wijzigingen op, en [100.000 per dag zijn gratis](https://developers.cloudflare.com/durable-objects/platform/pricing/).
  Op een echt account is dit nog niet geprobeerd, dus oefen eerst met zoveel spelers als je verwacht.
- **Zet nooit een nieuwe versie online tijdens een spel.** Telefoons maken vanzelf weer verbinding, maar het stoort de spelers.
- **Waar staan de gegevens?** Binnen de EU, en alles wordt 24 uur na het openen van het spel gewist. Wordt er dan nog gespeeld, dan
  gebeurt dat hoogstens 12 uur later. Open dus een nieuw spel op de dag zelf.
- **Bedrijfsnetwerken** blokkeren nieuwe adressen op `workers.dev` soms. Speel je vaker, koppel dan een eigen
  domein in het dashboard van Cloudflare.
- **Oefen met automatische spelers.** Dit laat 30 spelers meedoen. Typ het in een tweede venster, met de code van
  je spel. Staat het spel online, neem dan dat adres in plaats van `http://localhost:8787`:

```bash
npm run crowd -- http://localhost:8787 KVTM 30
```

**Wat is getest, en wat niet.** Wel: de regels en complete spellen met 3 tot 100 gesimuleerde spelers, bij elke
wijziging; complete spellen over echte verbindingen, met de hand en automatisch, met maximaal 100 spelers, op één computer;
een server die midden in een spel stopt en terugkomt; en elke stap op elk scherm, in beide talen, van een kleine telefoon
(320 pixels breed) tot een heel brede projector, in Chromium, in Firefox en in WebKit voor Linux, dat dezelfde kern heeft als
Safari. Versie 0.2.1 ook op een echte Windows-computer: installeren, starten, en een eerste ronde met tien gesimuleerde
spelers. Ook een generale repetitie met een spelleider en vijf spelers, elk in een eigen venster, met verbindingen die onderweg
wegvallen, en een korte proef online, op een tijdelijk account van Cloudflare. Alleen met versie 0.1: het starten op een Mac,
een compleet spel met het grote scherm in Safari op een Mac, en één speler in Safari op een nagebootste iPhone. Nog niet: een
heel spel online op een eigen Cloudflare-account, echte telefoons, een schermlezer en een echte zaal. Oefen dus een keer in
de zaal zelf, met een paar verschillende telefoons. Telefoons hebben een recente browser nodig; op een iPhone is dat iOS 16 of nieuwer.
