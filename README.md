# Hold the line: a game about GOPACS

A learning game for a whole room. One computer with a projector shows the city, and everybody
plays on their own phone after scanning a QR code. Together the players keep a full cable in
Amsterdam under its limit, the way GOPACS does it in reality: with contracts that are called
the day before, and with redispatch on the day itself.

![The central screen while the players hold their buttons](docs/images/hold.jpg)

- **3 to 100 players, about 40 minutes** with talking, or 25 for the short version
- **English and Dutch**, chosen on every phone separately
- **No app, no accounts.** Players only type a first name, and everything is deleted after 24 hours
- **Up to date until December 2026**, including GOPACS Auctions (October 2026) and calls by TenneT (November 2026)

This is a learning game. It is not made or endorsed by GOPACS or a grid operator. Companies
and prices are invented; [what is real and what is not](docs/DESIGN.md) is written down with sources.

## Try it

You need [Node.js](https://nodejs.org) 22.19 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:8787 and choose **Try it on your own**. Big screen and phone appear side by
side, and the computer plays the other people.

## Play it with a group

Read the [guide for the facilitator](docs/FACILITATOR.md) first. It is two pages.

### Option 1: on your own laptop

Good for a trial, and for places with their own Wi-Fi. Nothing leaves the room.

```bash
npm run play
```

The command prints an address such as `http://192.168.1.20:8787`. Open that address on the laptop
and start a game; the QR code then points to the right place. Phones must be on the same Wi-Fi.

Guest and company Wi-Fi often stops devices from seeing each other. Then phones cannot connect,
and you need option 2.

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

- **Free or paid plan?** The game needs no paid features. For a large group I would still use the
  Workers Paid plan (5 dollars a month): the free plan limits the computing time per message, and every
  change is sent to all phones. Rehearse with the number of players you expect (see below).
- **Never deploy during a game.** Phones reconnect by themselves, but it disturbs the players.
- **Where is the data?** A game runs and is stored inside the EU, and is deleted 24 hours after it was opened.
- **Company networks** sometimes block new `workers.dev` addresses. For regular use, connect a domain
  of your own in the Cloudflare dashboard.

### Rehearse with automatic players

This fills a game with players who play by themselves. Take the code from the big screen.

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
- **Change a text** in `src/client/text`. TypeScript complains when a language misses something.
- **Change the rules**: prices, hours and limits in `src/core/scenario.ts`, customers in
  `src/core/customers.ts`, the order of the steps in `src/core/script.ts`.
