/**
 * A dress rehearsal: one game master and five players, each in a window of their own, doing only what people do. The
 * game master clicks on a laptop and opens the big screen from there. The players tap and hold on phones of five
 * sizes. One comes in late, one loses the connection during a delivery, later one's Wi-Fi drops for a moment, and one
 * reloads the page. At every step it looks at all seven screens, and it compares what the meter and the scores say
 * with what the players did. Takes about five and a half minutes. Start the game first (npm run dev).
 *
 *   node tools/games/rehearsal.cjs [address of the game] [name for the photos] [nl|en: the laptop and the big screen]
 *
 * Photos and report.txt go to tools/out/rehearsal/<name>/. Does the game online ask for an organiser key? Give it in
 * ORGANISER_KEY. Do not change the game meanwhile: then the server starts again, and all connections break.
 */
const fs = require('node:fs');
const path = require('node:path');
const { OUT, ROOT, playwright, startBrowser } = require('../browser.cjs');

const [address = 'http://localhost:8787', name = 'local', hostLang = 'nl'] = process.argv.slice(2);
const origin = address.replace(/\/+$/, '');
const onThisComputer = /^(localhost|127\.|\[::1\])/.test(new URL(origin).hostname);
const photos = path.join(OUT, 'rehearsal', name);

/** The five. `way`: how they get to the game. */
const CAST = [
  { name: 'Anouk', lang: 'nl', size: { width: 320, height: 568 }, way: 'code', style: 'careful: right answers, low prices, holds from before the hour to after it' },
  { name: 'Bram', lang: 'en', size: { width: 375, height: 667 }, way: 'address', style: 'slow: answers late, often wrong at first, holds too late, once does not sign' },
  { name: 'Chloe', lang: 'nl', size: { width: 390, height: 844 }, way: 'address', style: 'sometimes does nothing: skips questions, a call, a delivery and a trade' },
  { name: 'Daan', lang: 'en', size: { width: 412, height: 915 }, way: 'code', style: 'in a hurry: once holds too early, once lets go halfway, reloads the page' },
  { name: 'Emma', lang: 'nl', size: { width: 430, height: 932 }, way: 'address', style: 'comes in during the first auction, taps instead of holding' },
];
const LATE = 'Emma';

/** What each of them does in each delivery, and which of the four quarter-hours the meter then has to see. */
const DELIVERY = {
  evening: { Anouk: 'whole', Bram: 'late', Chloe: 'idle', Daan: 'half', Emma: 'tap' },
  sunday: { Anouk: 'whole', Bram: 'half', Chloe: 'whole', Daan: 'early', Emma: 'tap' },
  eagles: { Anouk: 'whole', Bram: 'late', Chloe: 'half', Daan: 'whole', Emma: 'tap' },
  clouds: { Anouk: 'whole', Bram: 'whole', Chloe: 'idle', Daan: 'half', Emma: 'tap' },
};
/** When the finger goes down and up, in milliseconds after the hour begins. An hour is four seconds, a quarter one. */
const FINGER = { whole: [-900, 4150], tap: [-900, 4150], late: [1250, 4150], half: [-900, 2100], early: [-3000, 4150], idle: null };
const METER = { whole: [1, 1, 1, 1], tap: [1, 1, 1, 1], late: [0, 1, 1, 1], half: [1, 1, 0, 0], early: [0, 0, 0, 0], idle: [0, 0, 0, 0] };
/**
 * Two ways to lose the connection, in milliseconds after the hour begins. Closed: the phone slept or changed
 * network and the server hears it, so the computer holds the button until it is back. Silent: the Wi-Fi drops for a
 * moment. Nobody can know, so what the finger does then counts only from the moment the network is back.
 */
const CLOSED = { from: -2000, to: 1500, meter: [1, 1, 1, 1] };
const SILENT = { from: -2000, to: 1200, meter: [0, 1, 1, 1] };

/** Lines in the browser that come from cutting a connection on purpose. */
const CUT_LINE = /ERR_INTERNET_DISCONNECTED|WebSocket is already in CLOSING or CLOSED state/;
/** And from loading a page again: what it was still fetching is given up. */
const LOADING_AGAIN = /ERR_ABORTED|WebSocket is closed before the connection is established/;

const wait = (ms) => new Promise((done) => setTimeout(done, Math.max(0, ms)));
/** The first result of `test` that is not empty, or null after `ms`. */
async function until(test, ms = 10_000) {
  const end = Date.now() + ms;
  for (;;) {
    const got = await Promise.resolve().then(test).catch(() => null);
    if (got) return got;
    if (Date.now() > end) return null;
    await wait(60);
  }
}

// ---------------------------------------------------------------- what is checked

const began = Date.now();
const passed = new Map();
const failed = [];
const odd = new Set();
const seen = [];
let step = 'start';
const clock = () => `${((Date.now() - began) / 1000).toFixed(1).padStart(6)} s`;
const say = (line) => console.log(`${clock()}  ${line}`);
function check(what, ok, detail = '') {
  if (ok) passed.set(what, (passed.get(what) ?? 0) + 1);
  else {
    failed.push(`${what} [${step}] ${detail}`);
    say(`FAIL ${what} [${step}] ${detail}`);
  }
  return !!ok;
}

// ---------------------------------------------------------------- the game's own words and rules

async function theGame() {
  const { runnerImport } = await import('vite');
  const load = async (file) => (await runnerImport(path.join(ROOT, 'src', file), { configFile: false, root: ROOT, logLevel: 'error' })).module;
  const script = await load('core/script.ts');
  const scenario = await load('core/scenario.ts');
  const { QUESTIONS } = await load('core/questions.ts');
  const { GOOD_ENOUGH } = await load('core/engine.ts');
  const { en } = await load('client/text/en.ts');
  const { nl } = await load('client/text/nl.ts');
  const { wordsEn } = await load('client/control/words.en.ts');
  const { wordsNl } = await load('client/control/words.nl.ts');
  const { CUES } = await load('client/control/cues.ts');
  return { script, scenario, QUESTIONS, GOOD_ENOUGH, T: { en, nl }, W: { en: wordsEn, nl: wordsNl }, CUES };
}

const norm = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();
/** All fixed sentences of a language that are different in the other one, as in tests/core/screens.test.tsx. */
function sentences(own, other) {
  if (typeof own === 'string') return own !== other && own.length > 14 ? [own] : [];
  if (typeof own !== 'object' || own === null) return [];
  return Object.entries(own).flatMap(([key, value]) => sentences(value, other?.[key]));
}
/** Sentences with a number or a name in them are not in that list: these words give them away. */
const TELLTALE = {
  en: /(?<![\p{L}])(je|jouw|jullie|het|een|niet|wordt|klaar|stroom|spelleider|netbeheerder|wacht|nog)(?![\p{L}])/u,
  nl: /(?<![\p{L}])(the|your|you|with|screen|ready|waiting|seconds)(?![\p{L}])/u,
};
const HOLES = /undefined|NaN|Infinity|\[object /;

// ---------------------------------------------------------------- windows

let browser;
let G;
let FOREIGN;
let code;
let control;
let wall;
const players = [];

/** Listens to everything that a window says, and to what the server tells it. */
function follow(win) {
  const { page } = win;
  const note = (line) => {
    const expected = win.expects.some((pattern) => pattern.test(line));
    (expected ? win.expected : win.errors).push(`${step}: ${line}`);
  };
  page.on('pageerror', (e) => note(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && note(`console: ${m.text()}`));
  page.on('requestfailed', (r) => note(`request failed: ${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => r.status() >= 400 && note(`HTTP ${r.status()} ${r.url()}`));
  page.on('crash', () => note('the page crashed'));
  page.on('websocket', (socket) => {
    socket.on('framereceived', ({ payload }) => {
      let msg;
      try { msg = JSON.parse(payload); } catch { return; }
      if (msg.t === 'refused' && msg.why !== 'name') note(`refused: ${msg.why}`);
      if (msg.t !== 'view') return;
      win.view = msg.view;
      // How far the server's clock is ahead of this one. The quickest message tells it best.
      win.ahead = Math.max(win.ahead, msg.now - Date.now());
    });
  });
}
/** Fills in what every window has, and starts to listen. */
function open(win, key, page, kind, lang) {
  Object.assign(win, { key, page, kind, lang, view: null, ahead: -Infinity, errors: [], expected: [], expects: [] });
  follow(win);
  return win;
}
/** Who can be looked at: everybody who is in, and has a connection. */
const active = () => [control, wall, ...players.filter((p) => p.page && !p.away)].filter(Boolean);
const inGame = () => players.filter((p) => p.page);
const player = (who) => players.find((p) => p.name === who);

const LOOK = (kind) => {
  const q = (s) => document.querySelector(s);
  const root = q(kind === 'phone' ? '.phone' : kind === 'wall' ? '.stage' : '.control');
  const part = kind === 'phone' ? q('.phone main') : kind === 'wall' ? q('.stage') : q('.control main');
  const box = part?.getBoundingClientRect();
  return {
    at: (kind === 'control' ? q('.picture-copy .stage') : root)?.dataset.at ?? null,
    lang: (kind === 'wall' ? q('.wall') : root)?.getAttribute('lang') ?? null,
    text: document.body.innerText,
    words: part?.innerText.trim().length ?? 0,
    height: box?.height ?? 0,
    stuck: !!q('.stuck'),
    join: !!q('.join-form'),
    lost: !!q('.ph-note[role=alert]'),
    cue: q('.cue h1')?.textContent ?? null,
    sideways: document.documentElement.scrollWidth - window.innerWidth,
  };
};
const look = (win) => win.page.evaluate(LOOK, win.kind);

let shots = 0;
async function photo(label, windows = active()) {
  const n = String(++shots).padStart(2, '0');
  const file = (win) => path.join(photos, `${n}-${label.replace(/[^a-z0-9]+/gi, '-')}--${win.key}.jpg`);
  await Promise.all(windows.map((win) => win.page.screenshot({ path: file(win), type: 'jpeg', quality: 80, animations: 'disabled' }).catch((e) => odd.add(`no photo of ${win.key} at ${label}: ${e.message.split('\n')[0]}`))));
}

/** All windows show this step, none is empty or stuck, and each speaks its own language. */
async function everybodyAt(at) {
  let looks = [];
  const there = await until(async () => {
    looks = await Promise.all(active().map(async (win) => [win, await look(win)]));
    return looks.every(([win, x]) => win.view?.at === at && (win.kind === 'control'
      ? (x.at === null || x.at === at) && (at === 'lobby/open' || x.cue === G.CUES[win.lang][at].name)
      : x.at === at));
  });
  check('all windows reach the same step', there, looks.map(([w, x]) => `${w.key}=${x.at ?? x.cue}(${w.view?.at})`).join(' '));
  for (const [win, x] of looks) {
    check('no screen is empty or stuck', x.words > 0 && x.height > 40 && !x.stuck && !x.join && !x.lost, `${win.key}: ${x.words} letters, height ${Math.round(x.height)}${x.stuck ? ', stuck' : ''}${x.join ? ', join form' : ''}${x.lost ? ', no connection' : ''}`);
    check('every screen has its own language', x.lang === win.lang, `${win.key} says it is ${x.lang}`);
    const text = norm(x.text.replace(/\S+\/[a-z-]*\/?[A-Z]{4}\b/g, ' '));
    const other = FOREIGN[win.lang].find((s) => text.includes(s)) ?? TELLTALE[win.lang].exec(text)?.[0];
    check('no words of the other language', !other, `${win.key}: “${other}”`);
    check('no holes in a text', !HOLES.test(x.text), `${win.key}: ${HOLES.exec(x.text)?.[0]}`);
    if (win.kind === 'phone' && x.sideways > 0) odd.add(`${win.key} can scroll sideways by ${x.sideways} px at ${at}`);
  }
}

// ---------------------------------------------------------------- what a finger does

async function tap(p, selector) {
  await p.page.locator(selector).first().tap({ timeout: 6000 });
}
/** The finger goes down on a button and stays there. */
async function down(p, selector) {
  const button = p.page.locator(selector).first();
  await button.waitFor({ state: 'visible', timeout: 6000 });
  // These buttons pulse, so there is no waiting until they stand still; their middle does.
  const { onIt, ...at } = await button.evaluate((el) => {
    el.scrollIntoView({ block: 'nearest' });
    const box = el.getBoundingClientRect();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    return { x, y, onIt: el.contains(document.elementFromPoint(x, y)) };
  });
  check('the button under the finger is the one meant', onIt, `${p.name}: ${selector} is covered`);
  await p.finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...at, id: 1 }] });
  p.pressing = true;
}
async function up(p) {
  if (!p.pressing) return;
  p.pressing = false;
  await p.finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function holdFor(p, selector, ms) {
  await down(p, selector);
  await wait(ms);
  await up(p);
}

/** Moves the price to `margin`: a few presses on − and +, or a drag of the slider. */
async function price(p, margin) {
  const slider = p.page.locator('.margin input[type=range]');
  await slider.waitFor({ timeout: 6000 });
  const from = Number(await slider.inputValue());
  const presses = (margin - from) / 10;
  if (Math.abs(presses) <= 4) for (let i = 0; i < Math.abs(presses); i++) await tap(p, `.margin button >> nth=${presses > 0 ? 1 : 0}`);
  else await slider.fill(String(margin));
  check('the price follows the finger', Number(await slider.inputValue()) === margin, `${p.name}: ${await slider.inputValue()} in place of ${margin}`);
}

/** Every player does their own thing at the same time. A phone that does not let them is a fault. */
async function each(who, act) {
  await Promise.all(inGame().filter((p) => who.includes(p.name)).map((p) => act(p).catch((e) => {
    check('players can do what the phone asks', false, `${p.name}: ${e.message.split('\n').slice(0, 3).join(' ')}`);
  })));
}
const ALL = CAST.map((p) => p.name);
const arrived = (p, at = step) => until(() => p.view?.at === at);
const text = async (p, selector = 'body') => norm(await p.page.locator(selector).first().innerText({ timeout: 4000 }));

// ---------------------------------------------------------------- getting in

async function join(who) {
  const p = player(who);
  const context = await browser.newContext({ viewport: p.size, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: p.lang === 'en' ? 'en-GB' : 'nl-NL' });
  await context.addInitScript(() => {
    const Real = window.WebSocket;
    window.sockets = [];
    window.WebSocket = class extends Real {
      constructor(...args) {
        super(...args);
        window.sockets.push(this);
      }
    };
  });
  const page = await context.newPage();
  open(p, p.name.toLowerCase(), page, 'phone', p.lang).context = context;
  p.finger = await context.newCDPSession(page);
  if (p.way === 'code') {
    await page.goto(origin);
    const card = page.locator('form.landing-card').first();
    await card.locator('input.code-input').fill(code);
    await card.locator('button[type=submit]').tap();
    await page.waitForURL(new RegExp(`/${code}$`));
  } else await page.goto(`${origin}/${code}`);
  const form = page.locator('form.join-form');
  await form.waitFor();
  // The language of the room arrives a moment after the page. Somebody who reads the other one taps it.
  await wait(600);
  if (norm(await form.locator('button[type=submit]').innerText()) !== norm(G.T[p.lang].phone.join.go)) await form.locator('.link.lang').tap();
  check('the join form is in the chosen language', norm(await form.locator('button[type=submit]').innerText()) === norm(G.T[p.lang].phone.join.go), p.name);
  await form.locator('input').fill(p.name);
  await form.locator('button[type=submit]').tap();
  check('a first name is enough to get in', await until(() => p.view?.name === p.name), p.name);
  check('the big screen and the control screen know them', await until(() => control.view.people.some((x) => x.name === p.name)), p.name);
  say(`${p.name} is in (${p.size.width}×${p.size.height}, ${p.lang})`);
}

/** The test call, the three questions from before the game, and trying the button. */
async function lobby(p) {
  await tap(p, '.incoming button.accept');
  const n = p.name === 'Chloe' ? 2 : 3;
  for (let i = 0; i < n; i++) {
    const { q, options } = p.view.checks[i];
    const right = options.indexOf(G.QUESTIONS[q].right);
    const pick = p.name === 'Anouk' || (p.name === 'Daan' && i === 0) ? right : (right + 1) % options.length;
    await p.page.locator(`fieldset.choice input[name="${q}"]`).first().waitFor();
    await tap(p, `fieldset.choice label >> nth=${pick}`);
    check('an answer in the lobby arrives', await until(() => p.view.checks[i].pick === options[pick]), `${p.name} question ${i + 1}`);
    await wait(700);
  }
  if (n < 3) return;
  await down(p, '.practise button.hold');
  check('the big screen shows who tries the button', await until(() => wall.view.people.find((x) => x.name === p.name)?.lit), p.name);
  await wait(500);
  await up(p);
}

/** An answer to the question of this step: the right one, or another one. */
async function answer(p, rightly, after) {
  await wait(after);
  await arrived(p);
  const { q, options } = p.view.ask;
  const right = options.indexOf(G.QUESTIONS[q].right);
  const i = rightly ? right : (right + 1) % options.length;
  await tap(p, `fieldset.choice label >> nth=${i}`);
  check('an answer arrives', await until(() => p.view.ask.pick === options[i]), `${p.name}: ${q}`);
}

async function verdicts() {
  await each(ALL, async (p) => {
    await arrived(p);
    if (!p.view.ask || p.view.ask.right === null) return;
    const good = p.view.ask.pick === p.view.ask.right;
    check('the verdict fits the answer', (await p.page.locator('.verdict.good').count()) === (good ? 1 : 0), `${p.name} picked ${p.view.ask.pick}, right is ${p.view.ask.right}`);
  });
}

const moveIndex = (place, action) => G.scenario.MOVES.findIndex((m) => m.place === place && m.action === action);
const otherAction = (a) => (a === 'less' ? 'more' : 'less');
const moveButton = (i) => `.move-grid .move-buttons button >> nth=${i}`;

// ---------------------------------------------------------------- level 1: the auctions

async function auction(p) {
  const { season } = p.view;
  const summer = season === 'summer';
  if (summer) {
    const right = G.scenario.helpingMove(season);
    if (p.name === 'Bram') {
      await tap(p, moveButton(moveIndex('kadijk', otherAction(G.scenario.MOVES[right].action))));
      check('a wrong button is explained', await until(() => p.page.locator('.effect.bad').count()), p.name);
      await wait(1200);
    }
    await tap(p, moveButton(right));
  }
  const margin = { winter: { Anouk: 0, Bram: 10, Chloe: 0, Daan: 10, Emma: 10 }, summer: { Anouk: 0, Bram: 10, Chloe: 0, Daan: 0, Emma: 10 } }[season][p.name];
  await price(p, margin);
  // Bram moves the price in summer, and never signs it.
  if (summer && p.name === 'Bram') return void check('an unsigned price reaches the server', await until(() => p.view.bid.now.margin === margin && p.view.bid.now.counts), p.name);
  if (p.name === 'Bram') await wait(3000);
  await down(p, 'button.sign-btn');
  await wait(1300);
  await up(p);
  check('holding the sign button signs', await until(() => p.view.bid?.now.final && p.view.bid.now.margin === margin), `${p.name}: margin ${margin}`);
  check('a signed bid shows as signed', await until(() => p.page.locator('.done-card.contract').count()), p.name);
}

async function award() {
  await each(ALL, async (p) => {
    await arrived(p);
    const c = p.view.contract;
    const card = p.page.locator('.verdict');
    check('the phone says if there is a contract', (await until(async () => (await card.count()) === 1)) && (await p.page.locator('.verdict.contract').count()) === (c.chosen ? 1 : 0), `${p.name} chosen=${c.chosen}`);
    if (c.price !== null && !c.signed && !p.view.late) check('an unsigned bid is called unsigned', (await text(p, '.verdict')).includes(norm(G.T[p.lang].phone.award.unsigned)), p.name);
  });
}

// ---------------------------------------------------------------- level 2: the orders

async function order(p) {
  const { season, day } = p.view;
  const inside = G.scenario.SEASONS[season].action;
  const plan = {
    eagles: { Anouk: ['inside', 0], Bram: ['outside', 10], Chloe: ['inside', 0], Daan: ['outside', 0], Emma: ['inside', 0] },
    clouds: { Anouk: ['inside', 0], Bram: ['outside', 150], Chloe: null, Daan: ['inside', 0], Emma: ['outside', 10] },
  }[day][p.name];
  if (!plan) return;
  const [side, margin] = plan;
  const action = side === 'inside' ? inside : otherAction(inside);
  const move = moveIndex(G.scenario.placeFor(season, action), action);
  if (p.name === 'Bram') {
    await wait(3000);
    if (day === 'eagles') {
      await tap(p, moveButton(moveIndex('kadijk', otherAction(inside))));
      check('a wrong button is explained', await until(() => p.page.locator('.effect.bad').count()), p.name);
      await wait(1500);
    }
  }
  await tap(p, moveButton(move));
  await price(p, margin);
  await tap(p, '.ph-act button.btn.redispatch');
  check('a placed order arrives', await until(() => p.view.bid?.now.final && p.view.bid.now.margin === margin && p.view.bid.now.action === action), `${p.name}: ${action} +${margin}`);
  if (p.name === 'Emma' && day === 'eagles') {
    // Changes their mind: once more, with a higher price.
    await tap(p, '.done-card button.btn.quiet');
    await price(p, margin + 10);
    await tap(p, '.ph-act button.btn.redispatch');
    check('a changed order arrives', await until(() => p.view.bid?.now.final && p.view.bid.now.margin === margin + 10), p.name);
  }
}

async function reload(p) {
  const before = await text(p, '.done-card .price');
  p.expects.push(LOADING_AGAIN, CUT_LINE);
  say(`${p.name} loads the page again`);
  await p.page.reload();
  const back = await until(() => p.page.locator(`.phone[data-at="${step}"] .done-card.redispatch`).count(), 15_000);
  check('after a reload the phone is back with its order', back, p.name);
  if (back) {
    check('after a reload the price is the same', (await text(p, '.done-card .price')) === before, `${p.name}: ${before} → ${await text(p, '.done-card .price')}`);
    check('after a reload the language is the same', (await p.page.locator('.phone').getAttribute('lang')) === p.lang, p.name);
  }
  await photo('reload', [p, control]);
  await wait(1000);
  p.expects.length = 0;
}

// ---------------------------------------------------------------- delivering

/** What the players did in each delivery, to compare with the meter. */
const did = [];
/** Who lost the connection in which delivery: { p, day, how }. */
const lost = [];
const lostIn = (p, day) => lost.find((x) => x.p === p && x.day === day)?.how;

async function ready() {
  await each(ALL, async (p) => {
    await arrived(p);
    if (p.view.guess) {
      const i = p.name === 'Bram' || p.name === 'Daan' ? 1 : 0;
      await tap(p, `fieldset.choice label >> nth=${i}`);
      check('a guess arrives', await until(() => p.view.guess?.holds === (i === 0)), p.name);
    } else if (p.view.partner) {
      const { name: other, also } = p.view.partner;
      const sought = other ?? also[0];
      if (sought) {
        check('the board shows whom to look for', (await text(p, '.board h1')) === norm(sought), `${p.name}: ${sought}`);
        const q = player(sought);
        const mine = q?.view?.partner && [q.view.partner.name, ...q.view.partner.also].includes(p.name);
        if (q?.page) check('whoever is sought, seeks too', mine, `${p.name} looks for ${sought}, who looks for ${q.view.partner?.name}`);
      }
    }
  });
}

/** The connection of one phone is closed just before its hour, and comes back a moment into it. */
async function cutOff(p, startsAt) {
  const at = (ms) => wait(startsAt + ms - p.ahead - Date.now());
  await at(CLOSED.from);
  p.away = true;
  p.expects.push(CUT_LINE);
  say(`${p.name} loses the connection (closed)`);
  // First closed, so that the server hears it, and then no network to come back over.
  await p.page.evaluate(() => Promise.all(window.sockets.filter((s) => s.readyState === 1).map((s) => new Promise((done) => {
    s.addEventListener('close', done);
    s.close();
  }))));
  await p.context.setOffline(true);
  check('the server notices a lost phone', await until(() => control.view.people.find((x) => x.name === p.name)?.online === false, 1500), p.name);
  check('the lost phone says that it has no connection', await until(() => p.page.locator('.ph-note[role=alert]').count(), 1000), p.name);
  const gone = norm(G.W[hostLang].offline(1));
  check('the control screen says that a phone is gone', await until(async () => norm(await control.page.locator('.control-bar .status').innerText()).includes(gone), 1000), gone);
  await photo('no-connection', [p, control]);
  await at(CLOSED.to);
  await p.context.setOffline(false);
  check('the phone comes back by itself', await until(() => control.view.people.find((x) => x.name === p.name)?.online, 8000), p.name);
  check('and stops saying that it has no connection', await until(async () => (await p.page.locator('.ph-note[role=alert]').count()) === 0, 4000), p.name);
  say(`${p.name} is back`);
  p.away = false;
}

/** The network of one phone is away for a few seconds, without a word to anybody. */
async function wifiDrop(p, startsAt) {
  const at = (ms) => wait(startsAt + ms - p.ahead - Date.now());
  await at(SILENT.from);
  p.away = true;
  p.expects.push(CUT_LINE);
  say(`${p.name}'s Wi-Fi drops`);
  await p.context.setOffline(true);
  await at(600);
  check('after a silent drop the server cannot know yet', control.view.people.find((x) => x.name === p.name)?.online, p.name);
  const warned = await p.page.locator('.ph-note[role=alert]').count();
  await photo('wifi-drop', [p, control]);
  await at(SILENT.to);
  await p.context.setOffline(false);
  say(`${p.name}'s Wi-Fi is back (the phone ${warned ? 'did' : 'did not'} say that it had no connection)`);
  p.away = false;
}

async function deliver(p) {
  const { hours } = p.view.hold;
  const day = p.view.day;
  const how = lostIn(p, day) ? 'whole' : DELIVERY[day][p.name];
  for (const [i, h] of hours.entries()) {
    if (!h.mine) continue;
    // Holding too early only costs something for a later hour.
    const kind = how === 'early' && i === 0 ? 'whole' : how;
    const cut = lostIn(p, day);
    did.push({ who: p.name, day, i, kind, cut, want: cut ? cut.meter : METER[kind] });
    const at = (ms) => wait(h.startsAt + ms - p.ahead - Date.now());
    if (!FINGER[kind]) continue;
    const [from, to] = FINGER[kind];
    const button = '.hold-panel button.hold';
    if (kind === 'tap') {
      const link = p.page.locator('.hold-panel button.link');
      if (norm(await link.innerText()) === norm(G.T[p.lang].phone.hold.tap)) await link.tap();
      await at(from);
      await holdFor(p, button, 90);
      await at(to);
      if (await p.page.locator(`${button}.down`).count()) await holdFor(p, button, 90);
    } else {
      await at(from);
      await down(p, button);
      if (kind === 'early') {
        await at(2000);
        check('holding too early is told at once', (await text(p, '.hold-panel')).includes(norm(G.T[p.lang].phone.hold.early)), p.name);
      }
      await at(to);
      await up(p);
    }
  }
}

async function delivery(day) {
  await Promise.all(inGame().map((p) => until(() => p.view.at === step && p.view.hold)));
  const holders = inGame().filter((p) => p.view.hold.hours.some((h) => h.mine));
  say(`delivering in ${day}: ${holders.map((p) => `${p.name} (${DELIVERY[day][p.name]})`).join(', ') || 'nobody'}`);
  // The connection is closed in the first delivery that has a player for it, and the Wi-Fi drops in one of level 2.
  const how = !lost.length ? CLOSED : lost.length === 1 && day === 'clouds' ? SILENT : null;
  const unlucky = how && ['Anouk', 'Daan', 'Bram'].map(player).find((x) => holders.includes(x) && lost[0]?.p !== x);
  if (unlucky) lost.push({ p: unlucky, day, how });
  const startsAt = control.view.hold[0].startsAt;
  const cut = unlucky ? (how === CLOSED ? cutOff : wifiDrop)(unlucky, unlucky.view.hold.hours.find((h) => h.mine).startsAt) : null;
  const pictures = (async () => {
    const last = control.view.hold.at(-1).startsAt;
    await wait(last + 2200 - wall.ahead - Date.now());
    check('the control screen counts along with the delivery', await control.page.locator('.cue .live').count(), day);
    await photo(`delivery-${day}`);
  })();
  await Promise.all([each(ALL, deliver), cut, pictures]);
  check('a delivery takes as long as its hours', Date.now() + wall.ahead >= startsAt, day);
}

/** What the meter saw against what the fingers did, on the phones and in the total of the room. */
async function result() {
  const { day, outcome } = control.view;
  outcomes[day] = outcome;
  let missed = 0;
  await each(ALL, async (p) => {
    await until(() => p.view.at === step && p.view.earnings);
    const mine = did.filter((d) => d.who === p.name && d.day === day);
    const got = p.view.earnings;
    check('the meter reads for whoever had to deliver', got.map((e) => e.i).join() === mine.map((d) => d.i).join(), `${p.name}: hours ${got.map((e) => e.i)} on the meter, ${mine.map((d) => d.i)} delivered`);
    for (const [n, e] of got.entries()) {
      const d = mine.find((x) => x.i === e.i);
      if (!d) continue;
      const saw = e.quarters.map(Number);
      const what = d.cut === CLOSED ? 'connection closed' : d.cut === SILENT ? 'Wi-Fi dropped' : d.kind;
      check(`the meter fits the finger (${what})`, saw.join('') === d.want.join(''), `${p.name} in ${day}: ${saw.join('')}, expected ${d.want.join('')}`);
      missed += e.mw * (1 - saw.filter(Boolean).length / 4);
      const onScreen = await p.page.locator('.metered').nth(n).locator('ol li.ok').count();
      check('the phone shows the quarter-hours of the meter', onScreen === saw.filter(Boolean).length, `${p.name}: ${onScreen} on screen`);
      if (d.kind === 'early') check('too early is said afterwards too', e.early && (await text(p, '.metered >> nth=' + n)).includes(norm(G.T[p.lang].phone.result.early)), p.name);
    }
    if (got.length === 0 && p.view.guess) {
      const right = p.view.guess.holds === outcome.ok;
      check('a guess is judged by the outcome', (await p.page.locator('.verdict.good').count()) === (right ? 1 : 0), p.name);
    }
  });
  // Computers and lost phones deliver everything, so only the players can be the reason that something is missing.
  check('the total of the room fits what the players did', Math.abs(outcome.promised - outcome.metered - missed) < 0.001, `${day}: promised ${outcome.promised}, metered ${outcome.metered}, the players missed ${missed}`);
  const held = outcome.hours.every((h) => h.relief >= G.GOOD_ENOUGH * h.need - 1e-9 && (!h.counter || h.counter.done >= G.GOOD_ENOUGH * h.need - 1e-9));
  check('held or not held follows from the hours', held === outcome.ok, JSON.stringify(outcome.hours));
  check('the big screen says the same: held or not', (await wall.page.locator(`.work.result.${outcome.ok ? 'held' : 'lost'}`).count()) === 1, `${day} ok=${outcome.ok}`);
  const told = norm(await control.page.locator('.cue').innerText());
  check('the control screen says the same: held or not', told.includes(norm(outcome.ok ? G.W[hostLang].results.held : G.W[hostLang].results.notHeld)), `${day} ok=${outcome.ok}`);
  say(`${day}: the line ${outcome.ok ? 'held' : 'did not hold'} (${outcome.metered} of ${outcome.promised} MWh)`);
}

const outcomes = {};

// ---------------------------------------------------------------- scores and stars

async function done() {
  const { level, rounds, stars } = control.view.level;
  const n = Object.values(stars).filter(Boolean).length;
  check('the big screen shows the stars', (await wall.page.locator('ul.stars li.won').count()) === n, `${n} stars for ${JSON.stringify(stars)}`);
  const told = norm(await control.page.locator('.cue').innerText());
  const R = G.W[hostLang].results;
  const names = G.T[hostLang].wall.done.stars;
  for (const [key, got] of Object.entries(stars)) check('the control screen tells the same stars', told.includes(norm((got ? R.star : R.noStar)(names[key]))), `${key}=${got}`);
  for (const r of rounds) check('the stars are about the rounds that were played', outcomes[r.day]?.ok === r.outcome.ok, r.day);
  const lines = await wall.page.locator('ul.done-rounds li').evaluateAll((all) => all.map((li) => li.className));
  check('the big screen lists the rounds as they ended', lines.join() === rounds.map((r) => (r.outcome.ok ? 'held' : 'lost')).join(), lines.join());
  const scores = [];
  await each(ALL, async (p) => {
    await arrived(p);
    const t = G.T[p.lang];
    const score = p.view.tally.score;
    const shown = norm(await p.page.locator('.level-end b.num').innerText({ timeout: 4000 }));
    check('the phone shows its score', shown === norm(t.f.pct(score / 100)) && score >= 0 && score <= 100, `${p.name}: ${shown}, server says ${score}`);
    scores.push(`${p.name} ${score}`);
    // What the player did with their own finger, without what the computer held for them.
    const mine = did.filter((d) => d.who === p.name && (['evening', 'sunday'].includes(d.day) ? 'ahead' : 'intra') === level);
    const { quarters, held } = p.view.deeds;
    if (!mine.some((d) => d.cut === CLOSED)) {
      const want = mine.reduce((sum, d) => sum + d.want.filter(Boolean).length, 0);
      check('the end of a level counts the own quarter-hours', quarters === 4 * mine.length && held === want, `${p.name}: ${held} of ${quarters}, expected ${want} of ${4 * mine.length}`);
    } else check('what the computer held does not count for the player', quarters < 4 * mine.length, `${p.name}: ${held} of ${quarters}`);
    const deeds = await text(p, '.deeds');
    check('the phone says how many quarter-hours', deeds.includes(norm(quarters > 0 ? t.phone.done.held(held, quarters) : t.phone.done.nothing)), `${p.name}: ${deeds}`);
  });
  say(`level ${level}: ${n} stars for the room; scores: ${scores.join(', ')}`);
}

async function final() {
  await each(ALL, async (p) => {
    await arrived(p);
    const shown = norm(await p.page.locator('.final-score > p > b.num').innerText({ timeout: 4000 }));
    check('the last page shows the score', shown === norm(G.T[p.lang].f.pct(p.view.tally.score / 100)), `${p.name}: ${shown}, server says ${p.view.tally.score}`);
  });
}

async function names() {
  const { best } = control.view.review;
  const told = norm(await control.page.locator('.cue').innerText());
  const onWall = norm(await wall.page.locator('.stage').innerText());
  for (const [what, list] of Object.entries(best)) {
    if (!list) continue;
    check('the best are players of this game', list.names.every((n) => CAST.some((p) => p.name === n)), list.names.join());
    if (list.names.length <= 3) check('the big screen names the best', list.names.every((n) => onWall.includes(norm(n))), `${what}: ${list.names}`);
    check('the control screen names the best', list.names.every((n) => told.includes(norm(n))), `${what}: ${list.names}`);
    const theirs = list.names.map((n) => {
      const item = player(n).view.tally[what];
      return Math.round((100 * item.got) / item.of);
    });
    const pct = G.T[hostLang].f.pct(list.value / 100);
    const same = theirs.every((v) => v === list.value) && told.includes(norm(pct)) && (list.names.length > 3 || onWall.includes(norm(pct)));
    check('the best scores agree between phone, big screen and control screen', same, `${what}: ${list.value}% against ${theirs}`);
  }
  await each(ALL, async (p) => {
    await until(() => p.view.at === step);
    const mine = Object.entries(best).filter(([, list]) => list?.names.includes(p.name)).map(([what]) => what);
    check('each phone knows if its owner is among the best', [...p.view.best].sort().join() === mine.sort().join(), `${p.name}: ${p.view.best} against ${mine}`);
    const page = await text(p, '.phone main');
    check('the phone shows what its owner was best at', mine.every((what) => page.includes(norm(G.T[p.lang].phone.final.best[what]))), p.name);
  });
  say(`best: ${Object.entries(best).map(([what, list]) => `${what}: ${list ? list.names.join('+') : '-'}`).join('; ')}`);
}

// ---------------------------------------------------------------- the game master

const button = (label) => control.page.getByRole('button', { name: label, exact: true });
let since = Date.now();

/** One press of Next, and a second one when it asks for that. */
async function next(at) {
  const key = control.page.locator('.control-bar .next');
  // Right after a change the button does not listen yet.
  await wait(since + 1150 - Date.now());
  for (let tries = 0; tries < 3; tries++) {
    const busy = control.view.kind === 'lobby' || (control.view.waiting.length > 0 && !control.view.over);
    const who = control.view.waiting.join(', ');
    await key.click();
    const got = await until(async () => (control.view.at !== at ? 'on' : (await control.page.locator('.control-bar .next.sure').count()) && 'sure'), 2500);
    if (got === 'on') return void check('one press is enough when everybody is ready', !busy || control.view.kind === 'lobby', `${who} still busy, and one press went on`);
    if (got === 'sure') {
      check('Next asks twice only while somebody is busy', busy, 'nobody was busy');
      if (control.view.kind !== 'lobby') say(`Next asks again (busy: ${who})`);
      await wait(500);
      await key.click();
      if (await until(() => control.view.at !== at, 5000)) return;
    }
  }
  check('Next goes to the next step', control.view.at !== at, at);
}

async function takeBreak() {
  const left = () => control.view.endsAt - control.view.ahead - Date.now();
  const before = control.view.endsAt === null ? null : control.view.endsAt - control.ahead - Date.now();
  await button(G.W[hostLang].pauseCover.on).click();
  check('a break covers the big screen', await until(async () => wall.view.cover === 'break' && (await wall.page.locator('.cover.break').count())), '');
  check('the clock stands still in a break', await until(() => control.view.pausedLeft !== null && control.view.endsAt === null), `before: ${before}`);
  await each(ALL, async (p) => {
    check('the phones wait during a break', await until(() => p.view.pausedLeft !== null), p.name);
  });
  const paused = control.view.pausedLeft;
  await wait(2500);
  check('nothing is lost during a break', control.view.pausedLeft === paused, `${paused} → ${control.view.pausedLeft}`);
  await photo('break');
  await button(G.W[hostLang].pauseCover.off).click();
  check('after the break the big screen is back', await until(() => wall.view.cover === null), '');
  check('and the clock goes on where it was', await until(() => control.view.pausedLeft === null && control.view.endsAt !== null) && Math.abs(control.view.endsAt - control.ahead - Date.now() - paused) < 2500, `${paused} ms left, then ${control.view.endsAt && left()}`);
  say('a break, and on again');
}

async function longer() {
  const before = control.view.endsAt;
  await control.page.locator('.control-bar .longer').click();
  check('+20 s adds twenty seconds', await until(() => control.view.endsAt === before + 20_000), `${before} → ${control.view.endsAt}`);
  await each(ALL, async (p) => {
    check('and the phones get them too', await until(() => p.view.endsAt === control.view.endsAt), `${p.name}: ${p.view.endsAt}`);
  });
  say('20 seconds more');
}

async function lookBack() {
  const now = step;
  const W = G.W[hostLang];
  await button(W.sheet.h).click();
  const again = control.page.locator('.drawer .run-steps button', { hasText: W.sheet.again });
  const headers = control.page.locator('.drawer article.past header > button');
  for (let i = (await headers.count()) - 1; i >= 0 && (await again.count()) === 0; i--) await headers.nth(i).click();
  check('the run sheet offers to show an earlier step again', await again.count(), now);
  await again.last().click();
  check('the big screen shows the earlier step', await until(async () => wall.view.past && wall.view.at !== now && (await wall.page.locator(`.stage[data-at="${wall.view.at}"] .tab`).count())), `${wall.view.at}`);
  check('the control screen says so', await until(() => control.page.locator('.wall-status.note button').count()), '');
  await wait(1200);
  await each(ALL, async (p) => check('the phones stay where they are', p.view.at === now && (await p.page.locator(`.phone[data-at="${now}"]`).count()) === 1, `${p.name}: ${p.view.at}`));
  await photo('looking-back', [control, wall]);
  say(`an earlier step once more: ${wall.view.at}`);
  await control.page.locator('.wall-status button').click();
  check('and back to the game', await until(() => !wall.view.past && wall.view.at === now), `${wall.view.at}`);
}

// ---------------------------------------------------------------- one step

/** Steps to take photos of, besides the ones that the story below takes itself. */
const PHOTOS = /^(warmup:?[a-z]*\/(cook|dark)|meet|level:[a-z]+|who:winter\/shown|auction:winter\/request|question:cheapest\/shown|award:(winter|summer)|call:evening\/shown|hold:(evening|eagles)\/ready|result:|story|done:|gate|surprise:eagles|debate:late\/(talk|shown)|order:eagles\/example|match:[a-z]+\/both|question:spread\/shown|again:place\/shown|explain\/(first|shown)|final|debrief|reality)/;

async function play(at) {
  const { kind, stage, day } = control.view;
  switch (`${kind}/${stage}`) {
    case 'lobby/open':
      for (const who of ALL) if (who !== LATE) await join(who);
      await each(ALL, lobby);
      await everybodyAt(at);
      await photo('lobby');
      return;
    case 'warmup/cook': {
      const holders = inGame().filter((p) => p.name !== 'Chloe');
      await each(holders.map((p) => p.name), (p) => down(p, '.warmup button.hold'));
      check('the big screen counts who holds', await until(() => holders.every((p) => wall.view.people.find((x) => x.name === p.name)?.lit) && !wall.view.people.find((x) => x.name === 'Chloe')?.lit), '');
      return;
    }
    case 'warmup/letgo':
      await each(ALL, async (p) => {
        await wait(p.name === 'Bram' ? 2500 : 600);
        await up(p);
      });
      check('letting go is seen', await until(() => wall.view.people.every((x) => !x.lit)), '');
      return;
    case 'level/show':
      await each(['Anouk'], async (p) => {
        await tap(p, '.ph-goal');
        check('the goal opens on a card', await until(() => p.page.locator('.sheet').count()), p.name);
        await photo('goal-card', [p]);
        await tap(p, '.sheet > button.btn');
        check('and closes again', await until(async () => (await p.page.locator('.sheet').count()) === 0), p.name);
      });
      return;
    case 'who/open':
      await each(ALL, async (p) => {
        const right = G.scenario.helpingMove(p.view.season);
        if (p.name === 'Chloe') return;
        if (p.name === 'Bram') {
          await wait(4000);
          await tap(p, moveButton(2));
          check('a wrong button is explained', await until(() => p.page.locator('.effect.bad').count()), p.name);
          await wait(1500);
        }
        await tap(p, moveButton(right));
        check('the right button is confirmed', await until(() => p.page.locator('.effect.good').count()), p.name);
      });
      return;
    case 'auction/open': {
      const late = player(LATE);
      if (!late.page) {
        await join(LATE);
        const t = G.T[late.lang].phone.meet;
        check('whoever comes in late first meets their customers', await until(async () => (await text(late, '.phone main')).includes(norm(late.view.tookOver ? t.late : t.h))), late.name);
        await photo('late-meet', [late, control]);
        await tap(late, '.ph-act button.btn');
        await photo('late-card', [late]);
        await tap(late, '.ph-act button.btn');
        check('and then gets the step that is on', await until(() => late.page.locator('.margin').count()), late.name);
      }
      await each(ALL, auction);
      if (control.view.season === 'summer') {
        await photo('auction-summer');
        await takeBreak();
      } else await photo('auction-winter');
      return;
    }
    case 'question/open':
      await each(ALL, async (p) => {
        if (p.name === 'Chloe' && at.startsWith('question:cheapest')) return;
        await answer(p, p.name !== 'Bram' && !(p.name === 'Daan' && at.startsWith('question:early')), { Anouk: 800, Bram: 5000, Chloe: 3000, Daan: 1500, Emma: 2000 }[p.name]);
      });
      return;
    case 'question/shown':
    case 'debate/shown':
    case 'again/shown':
      return verdicts();
    case 'award/show':
      return award();
    case 'call/ring':
    case 'call/tennet': {
      const rung = inGame().filter((p) => p.view.ringing);
      say(`ringing: ${rung.map((p) => p.name).join(', ') || 'no player'}`);
      await each(rung.map((p) => p.name), async (p) => {
        check('a called phone rings', await until(() => p.page.locator('.incoming button.accept').count()), p.name);
        if (p.name === 'Chloe' && day === 'evening') return;
        await wait(p.name === 'Bram' ? 3500 : 1200);
        await tap(p, '.incoming button.accept');
      });
      await photo(`ringing-${day}`);
      return;
    }
    case 'call/shown':
      await each(ALL, async (p) => {
        await arrived(p);
        const n = await p.page.locator('.ticket').count();
        check('the message shows every hour to deliver', n === p.view.tickets.length, `${p.name}: ${n} tickets on screen, ${p.view.tickets.length} from the server`);
        if (p.view.missed) check('whoever did not pick up is told', (await text(p, '.phone main')).includes(norm(G.T[p.lang].phone.call.missed)), p.name);
      });
      return;
    case 'hold/ready':
      return ready();
    case 'hold/run':
      return delivery(day);
    case 'result/show':
      return result();
    case 'done/show':
      await done();
      if (control.view.level.level === 'ahead') await lookBack();
      return;
    case 'debate/open':
      await each(ALL, async (p) => p.name === 'Chloe' || answer(p, p.name !== 'Bram', p.name === 'Bram' ? 4000 : 1000));
      return;
    case 'debate/again':
      await each(ALL, (p) => answer(p, true, p.name === 'Bram' ? 4000 : 1000));
      return;
    case 'order/open': {
      // Some place their order first; then the game master gives more time.
      await each(['Anouk', 'Chloe', 'Daan'], order);
      if (day === 'eagles') await longer();
      await each(['Bram', 'Emma'], order);
      await photo(`orders-${day}`);
      if (day === 'eagles') await reload(player('Daan'));
      return;
    }
    case 'match/both':
      await each(ALL, async (p) => {
        await arrived(p);
        if (p.view.order) check('the phone says if the order was used', await until(() => p.page.locator(p.view.order.chosen ? '.verdict.redispatch' : '.verdict').count()), p.name);
      });
      return;
    case 'again/open':
      await each(ALL, (p) => answer(p, p.name !== 'Daan', p.name === 'Bram' ? 3000 : 700));
      return;
    case 'explain/swap':
    case 'explain/last':
      await each(stage === 'swap' ? ['Anouk', 'Chloe', 'Emma'] : ['Bram', 'Daan'], async (p) => {
        await tap(p, '.forgot button >> nth=0');
        await tap(p, '.forgot button >> nth=2');
        await tap(p, '.ph-act button.btn');
        check('what the listener marks arrives', await until(() => p.view.heard !== null && p.page.locator('.done-card').count()), p.name);
      });
      await photo(`listening-${stage}`);
      return;
    case 'final/room':
      return final();
    case 'final/names':
      return names();
    default:
  }
}

// ---------------------------------------------------------------- the whole visit

(async () => {
  fs.mkdirSync(photos, { recursive: true });
  for (const old of fs.readdirSync(photos)) if (/\.(jpg|txt)$/.test(old)) fs.rmSync(path.join(photos, old));
  G = await theGame();
  FOREIGN = {
    en: [...sentences(G.T.nl, G.T.en), ...sentences(G.W.nl, G.W.en), ...sentences(G.CUES.nl, G.CUES.en)].map(norm),
    nl: [...sentences(G.T.en, G.T.nl), ...sentences(G.W.en, G.W.nl), ...sentences(G.CUES.en, G.CUES.nl)].map(norm),
  };
  // A game on this computer needs no proxy. One online may: the browser then trusts what the computer trusts.
  browser = onThisComputer ? await startBrowser() : await playwright().chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
  for (const p of CAST) players.push({ ...p });

  const laptop = await browser.newContext({ viewport: { width: 1366, height: 768 }, locale: hostLang === 'en' ? 'en-GB' : 'nl-NL' });
  control = open({}, 'control', await laptop.newPage(), 'control', hostLang);
  await control.page.goto(origin);
  if (process.env.ORGANISER_KEY) await control.page.locator('input[type=password]').fill(process.env.ORGANISER_KEY);
  await control.page.locator('form.landing-card').filter({ has: control.page.locator('button.contract') }).locator('button[type=submit]').click();
  await control.page.waitForURL(/\/host\/[A-Z]{4}/, { timeout: 20_000 });
  code = control.page.url().split('/').pop();
  say(`game ${code} on ${origin}`);
  check('the control screen opens', await until(() => control.view?.at === 'lobby/open', 20_000), '');
  const [screen] = await Promise.all([laptop.waitForEvent('page'), button(G.W[hostLang].wall.open).click()]);
  wall = open({}, 'wall', screen, 'wall', hostLang);
  await wall.page.waitForLoadState();
  // Messages from before the listener was there are not seen: loading once more shows them all.
  await wall.page.setViewportSize({ width: 1920, height: 1080 });
  await wall.page.reload();
  await wall.page.locator('.stage').waitFor({ timeout: 20_000 });
  await wall.page.bringToFront();
  await wall.page.mouse.click(960, 500);
  check('the big screen reports itself, with sound', await until(async () => (await control.page.locator('.wall-status.ok').count()) === 1, 20_000), '');

  const parts = control.view.parts;
  const script = G.script.buildScript(parts);
  const all = script.flatMap((beat) => beat.stages.map((s) => ({ at: `${beat.id}/${s.id}`, follows: !!s.follows })));
  const rounds = script.filter((b) => b.id.startsWith('hold:')).map((b) => b.id.slice(5));
  say(`rounds by default: ${rounds.join(', ')}; on: ${Object.keys(parts).filter((k) => parts[k]).join(', ')}; ${all.length} steps`);

  while (true) {
    const at = control.view.at;
    step = at;
    since = Date.now();
    seen.push(at);
    const { follows } = all.find((x) => x.at === at);
    say(`— ${at}`);
    // In the lobby nobody is in yet, and a delivery has its own timing: both look after they begin.
    if (at !== 'lobby/open') await everybodyAt(at);
    await play(at);
    if (PHOTOS.test(at)) await photo(at.replace('/show', ''));
    if (control.view.at === at && control.view.next === null) break;
    if (failed.length > 25) {
      check('not too much goes wrong to go on', false, 'stopped early');
      break;
    }
    if (follows && !/explain\/(first|second)/.test(at)) {
      check('the game goes on by itself', await until(() => control.view.at !== at, 90_000), at);
    } else if (control.view.at === at) {
      // The game master waits for people, but not for ever. Some stories take a while.
      if (/talk|explain\/(first|second)/.test(at)) await wait(5000);
      await until(() => control.view.waiting.length === 0 || control.view.over, 9000);
      await next(at);
    } else check('by hand the game waits for the game master', false, `it left ${at} by itself`);
    if (control.view.at === at) break;
  }

  const missed = all.map((x) => x.at).filter((at) => !seen.includes(at));
  check('every step of the game was reached', missed.length === 0, missed.join(' '));
  check('the game ends on the last page', control.view.at === 'reality/show' && control.view.next === null, control.view.at);
  check('a phone lost its connection during a delivery', lost.length === 2, `${lost.length} of the 2 ways were tried`);
  await finish();
})().catch(async (e) => {
  check('the rehearsal runs to the end', false, e.stack?.split('\n').slice(0, 6).join(' | ') ?? String(e));
  if (browser) await photo('where-it-stopped').catch(() => undefined);
  await finish();
});

async function finish() {
  const windows = [control, wall, ...inGame()].filter(Boolean);
  const errors = windows.flatMap((w) => w.errors.map((e) => `${w.key} ${e}`));
  const expected = windows.flatMap((w) => w.expected.map((e) => `${w.key} ${e}`));
  check('no errors in any window, and no failed requests', errors.length === 0, errors.slice(0, 8).join(' | '));
  await browser?.close();
  const total = [...passed.values()].reduce((a, b) => a + b, 0);
  const report = [
    `${failed.length === 0 ? 'PASS' : 'FAIL'}: ${total} checks good, ${failed.length} wrong, ${new Set(seen).size} steps, ${Math.round((Date.now() - began) / 1000)} s, game on ${origin}, laptop in ${hostLang}`,
    '',
    ...[...passed].map(([what, n]) => `  good ${String(n).padStart(4)}×  ${what}`),
    ...(failed.length ? ['', 'Wrong:', ...failed.map((f) => `  ${f}`)] : []),
    ...(odd.size ? ['', 'Odd:', ...[...odd].map((f) => `  ${f}`)] : []),
    '',
    `Expected errors (connection cut and page loaded again on purpose): ${expected.length}`,
    ...[...new Set(expected.map((e) => e.replace(/^(\S+) [^:]+(:[a-z]+)?\/[a-z]+: /, '$1: ')))].slice(0, 6).map((e) => `  ${e}`),
    ...(errors.length ? ['', 'Unexpected errors:', ...errors.map((e) => `  ${e}`)] : []),
    '',
    `Photos in ${photos}`,
  ].join('\n');
  fs.writeFileSync(path.join(photos, 'report.txt'), `${report}\n`);
  console.log(`\n${report}`);
  process.exit(failed.length === 0 ? 0 : 1);
}
