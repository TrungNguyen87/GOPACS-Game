/**
 * One complete automatic game with simulated players, in real time: only Start is pressed, and at the end the talk cards.
 * Start the game first (npm run dev), and do not change anything in the project meanwhile.
 *
 *   node tools/games/automatic.cjs <35|45|60|all> <players> [address of the game]
 *
 * It tells how long every step took. That is what the minutes in the guides come from. 45 minutes with 100 players takes 24 minutes.
 */
const path = require('node:path');
const { spawn } = require('node:child_process');
const WebSocket = require('ws');
const { ROOT, withoutProxy } = require('../browser.cjs');

const [length = '45', players = '12', origin = 'http://localhost:8787'] = process.argv.slice(2);
/** As LENGTHS in src/core/script.ts. */
const EXTRA = { 35: [], 45: ['sunday', 'clouds', 'check'], 60: ['sunday', 'frost', 'clouds', 'check', 'talk'], all: ['tennet', 'sunday', 'frost', 'clouds', 'check', 'talk'] };
const parts = Object.fromEntries(EXTRA.all.map((part) => [part, EXTRA[length].includes(part)]));

const read = (data) => (String(data) === 'pong' ? {} : JSON.parse(String(data)));
const minutes = (ms) => (ms / 60_000).toFixed(2).padStart(5);

(async () => {
  const headers = { 'content-type': 'application/json' };
  const room = await (await fetch(`${origin}/api/rooms`, { method: 'POST', headers, body: JSON.stringify({ lang: 'nl' }) })).json();
  const connect = () => new WebSocket(`${origin.replace('http', 'ws')}/ws/${room.code}`);
  const control = connect();
  const send = (msg) => control.send(JSON.stringify(msg));
  const steps = [];
  let crowd = null;
  let started = 0;
  let largest = 0;
  let slowest = 0;
  let talked = false;
  const stop = (why, code) => {
    console.log(why);
    crowd?.kill('SIGINT');
    setTimeout(() => process.exit(code), 800);
  };

  // A big screen that always shows what it should.
  const wall = connect();
  let shows = '';
  wall.on('open', () => wall.send(JSON.stringify({ t: 'watch' })));
  wall.on('message', (data) => {
    const { t, view } = read(data);
    if (t !== 'view' || view.at === shows) return;
    shows = view.at;
    wall.send(JSON.stringify({ t: 'seen', at: shows, visible: true, full: true, sound: true }));
  });

  control.on('open', () => {
    send({ t: 'host', token: room.hostToken });
    send({ t: 'setup', auto: true, parts });
    setInterval(() => control.send('ping'), 15_000);
    crowd = spawn('node', [path.join(ROOT, 'scripts/crowd.mjs'), origin, room.code, players], { env: withoutProxy(), stdio: 'ignore' });
  });
  control.on('close', () => stop('The connection was closed. Did something change in the project?', 1));
  control.on('message', (data) => {
    const msg = read(data);
    if (msg.t !== 'view') return;
    const { view } = msg;
    const now = Date.now();
    largest = Math.max(largest, String(data).length);
    slowest = Math.max(slowest, now - msg.now);
    if (!started && view.kind === 'lobby' && view.people.length >= Number(players)) {
      started = now + 6000;
      setTimeout(() => send({ t: 'next', at: view.at }), 6000);
    }
    if (view.at === steps.at(-1)?.at) return;
    steps.push({ at: view.at, from: now });
    if (view.kind !== 'lobby') console.log(`${minutes(now - started)} min  ${view.at}  ${view.people.filter((p) => p.online).length} online`);
    if (view.kind === 'result') console.log(`           ${view.outcome.ok ? 'the line holds' : 'the line does not hold'}: ${view.outcome.metered} of ${view.outcome.promised} MW`);
    // The talk cards wait for a person. The first one waits long enough to see that they really do.
    if (view.kind === 'debrief') {
      setTimeout(() => {
        if (!talked && steps.at(-1).at !== view.at) return stop('The talk card did not wait for the game master.', 1);
        talked = true;
        send({ t: 'next', at: view.at });
      }, talked ? 2500 : 40_000);
    }
    if (view.kind === 'reality') {
      const long = steps.slice(1, -1).map(({ at, from }, i) => [at, Math.round((steps[i + 2].from - from) / 1000)]).sort((a, b) => b[1] - a[1]).slice(0, 6);
      stop(`The end after ${minutes(now - started).trim()} minutes and ${steps.length - 1} steps. Longest steps: ${long.map(([at, s]) => `${at} ${s} s`).join(', ')}. `
        + `Slowest message ${slowest} ms, largest ${Math.round(largest / 1024)} kB.`, 0);
    }
  });
  setTimeout(() => stop('This takes too long.', 1), 60 * 60_000);
})().catch((e) => { console.error(e.message); process.exit(1); });
