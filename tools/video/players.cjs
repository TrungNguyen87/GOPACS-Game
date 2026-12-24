/**
 * The people of the video who are not filmed: a game master and players, who play through the network as real screens do.
 * The bots are the same as in the demo and the tests (src/core/bots.ts); here they get fixed prices, so that every film
 * tells the same story.
 */
const path = require('node:path');
const WebSocket = require('ws');
const { ROOT } = require('../browser.cjs');

/** A game in which nobody has come yet. The server gives a code, and the token of the game master. */
async function openGame(server, lang) {
  const answer = await fetch(`${server}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang }) });
  if (!answer.ok) throw new Error(`No new game: ${answer.status}`);
  return answer.json();
}

/** One screen on the network. `until` waits for what it sees. */
function screen(server, code, hello) {
  const socket = new WebSocket(`${server.replace(/^http/, 'ws')}/ws/${code}`, { headers: { 'User-Agent': 'gopacs-game-video/1.0' } });
  const it = { view: null, now: 0, seen: [] };
  const waiting = new Set();
  const heart = setInterval(() => socket.readyState === WebSocket.OPEN && socket.send('ping'), 15_000);
  it.send = (msg) => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify(msg));
  it.close = () => {
    clearInterval(heart);
    socket.close();
  };
  /** Resolves when `test` holds for the view, now or later. */
  it.until = (test, what, timeout = 180_000) => new Promise((done, fail) => {
    if (it.view && test(it.view)) return done(it.view);
    const late = setTimeout(() => {
      waiting.delete(look);
      fail(new Error(`Waited too long for ${what}; at ${it.view?.at}`));
    }, timeout);
    const look = () => {
      if (!it.view || !test(it.view)) return;
      clearTimeout(late);
      waiting.delete(look);
      done(it.view);
    };
    waiting.add(look);
  });
  socket.on('open', () => it.send(hello));
  socket.on('message', (data) => {
    const raw = data.toString();
    if (raw === 'pong') return;
    const msg = JSON.parse(raw);
    if (msg.t === 'refused') return void console.error(`Refused: ${msg.why} (${hello.name ?? hello.t})`);
    if (msg.t !== 'view') return;
    it.now = msg.now;
    it.view = msg.view;
    it.onView?.(msg.view, msg.now);
    for (const look of [...waiting]) look();
  });
  socket.on('error', (e) => console.error(`Connection: ${e.message}`));
  return it;
}

/** The game master, who presses Next on the network when the camera looks away. */
function gameMaster(server, code, token) {
  const it = screen(server, code, { t: 'host', token });
  /** One press on Next, and wait for the next step. */
  it.next = async () => {
    const { at } = await it.until(() => true, 'the game');
    it.send({ t: 'next', at });
    return it.until((v) => v.at !== at, `the step after ${at}`);
  };
  /** Presses Next until the game is at `to`. Deliveries and steps that follow by themselves are waited for. */
  it.goTo = async (to) => {
    for (let i = 0; i < 60; i++) {
      const view = await it.until(() => true, 'the game');
      if (view.at === to) return view;
      const hands = !(view.kind === 'hold' && view.stage === 'run') && view.stage !== 'ring' && view.stage !== 'letgo';
      if (hands) it.send({ t: 'next', at: view.at });
      await it.until((v) => v.at !== view.at, `the step after ${view.at}`);
    }
    throw new Error(`Never came to ${to}`);
  };
  return it;
}

let core;
/** The bots and their dice, from the sources of the game. */
async function loadCore() {
  if (core) return core;
  const { runnerImport } = await import('vite');
  const load = async (file) => (await runnerImport(path.join(ROOT, 'src/core', file))).module;
  core = { bots: await load('bots.ts'), random: await load('random.ts'), script: await load('script.ts'), scenario: await load('scenario.ts') };
  return core;
}

/**
 * A player. `choose(view)` may say what to do at a new moment, instead of the bot: a list of [milliseconds, message],
 * where a message may be made from the view at that moment. Returning nothing leaves it to the bot.
 */
async function player(server, code, name, seed, choose) {
  const { bots, random } = await loadCore();
  const dice = new random.Random(seed);
  const it = screen(server, code, { t: 'join', token: `video-${code}-${name}`, name });
  const timers = new Set();
  let at = null;
  it.onView = (view, now) => {
    if (view.at === at) return;
    at = view.at;
    const own = choose?.(view);
    const acts = own ? own.map(([after, msg]) => ({ after, msg })) : bots.actsFor(view, dice, bots.CAREFUL, now);
    for (const act of acts) {
      const moment = view.at;
      const timer = setTimeout(() => {
        timers.delete(timer);
        bots.perform(act, it.view, moment, it.send);
      }, act.after);
      timers.add(timer);
    }
  };
  const close = it.close;
  it.close = () => {
    timers.forEach(clearTimeout);
    close();
  };
  await it.until((v) => !!v, `${name} to come in`);
  return it;
}

module.exports = { openGame, screen, gameMaster, player, loadCore };
