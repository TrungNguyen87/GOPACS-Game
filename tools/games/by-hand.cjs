/**
 * One complete visit by a game master, in real windows: every tool of the control screen is tried on the way, with
 * eleven simulated players and one real phone page. Takes about two minutes. Start the game first (npm run dev).
 *
 *   node tools/games/by-hand.cjs <en|nl> [address of the game]
 *
 * Do not change anything in the project meanwhile: then the server starts again, and all connections break.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { OUT, ROOT, startBrowser, withoutProxy } = require('../browser.cjs');

const [lang = 'en', origin = 'http://localhost:8787'] = process.argv.slice(2);
const EN = lang === 'en';
const photos = path.join(OUT, `by-hand-${lang}`);
/** The words on the buttons, as in src/client/text and src/client/control. */
const T = EN
  ? {
    start: 'Start', open: 'Open the big screen', ok: 'On the big screen', lend: 'Lead from another device', show: 'Show the code', works: 'It works.',
    again: 'Show this on the big screen again', back: 'Back to the game', finish: 'Finish level 1 now', yes: 'Yes, go there',
    reclaim: 'Take the control back to this device only', gone: 'Another device has taken the control back.', lost: 'No connection',
  }
  : {
    start: 'Start', open: 'Open het grote scherm', ok: 'Staat op het grote scherm', lend: 'Leid het spel vanaf een ander apparaat', show: 'Toon de code', works: 'Het werkt.',
    again: 'Toon dit nog eens op het grote scherm', back: 'Terug naar het spel', finish: 'Rond level 1 nu af', yes: 'Ja, ga daarheen',
    reclaim: 'Haal de regie terug naar alleen dit apparaat', gone: 'Een ander apparaat heeft de regie teruggenomen.', lost: 'Geen verbinding',
  };

let good = 0;
let wrong = 0;
const check = (what, isGood, more = '') => {
  if (isGood) good++;
  else wrong++;
  console.log(isGood ? 'ok   ' : 'WRONG', what, more);
};
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(what, test, ms = 6000) {
  const began = Date.now();
  let last;
  while (Date.now() - began < ms) {
    last = await Promise.resolve().then(test).catch((e) => void (last = e.message.split('\n')[0]));
    if (last) return check(what, true, `${Date.now() - began} ms`);
    await wait(60);
  }
  check(what, false, String(last));
}

(async () => {
  fs.mkdirSync(photos, { recursive: true });
  const browser = await startBrowser();
  const locale = EN ? 'en-GB' : 'nl-NL';
  const errors = new Set();
  const view = { control: null, wall: null, second: null, phone: null };
  let lent = null;
  /** What a window hears and says, straight from its messages. */
  const follow = (page, who) => {
    page.on('pageerror', (e) => errors.add(`${who}: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && errors.add(`${who}: ${m.text()}`));
    page.on('websocket', (socket) => {
      const read = ({ payload }) => {
        try { return JSON.parse(payload); } catch { return {}; }
      };
      socket.on('framereceived', (frame) => {
        const msg = read(frame);
        if (msg.t === 'view') view[who] = msg.view;
      });
      socket.on('framesent', (frame) => {
        const msg = read(frame);
        if (msg.t === 'lend') lent = msg.key;
      });
    });
  };
  const at = () => view.control.at;

  // ---------------------------------------------------------------- the windows
  const laptop = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale });
  await laptop.addInitScript(() => {
    const Real = window.WebSocket;
    window.sockets = [];
    window.WebSocket = class extends Real {
      constructor(...args) {
        super(...args);
        window.sockets.push(this);
      }
    };
  });
  const control = await laptop.newPage();
  follow(control, 'control');
  const button = (name) => control.getByRole('button', { name });
  const photo = (page, name) => page.screenshot({ path: path.join(photos, `${name}.png`) });
  await control.goto(origin);
  await control.getByRole('button', { name: T.start, exact: true }).click();
  await control.waitForURL(/\/host\/[A-Z]{4}/);
  const code = control.url().split('/').pop();
  const openWall = async (press) => {
    const [page] = await Promise.all([laptop.waitForEvent('page'), press()]);
    follow(page, 'wall');
    await page.waitForLoadState();
    await page.waitForSelector('.stage');
    await page.bringToFront();
    await page.mouse.click(600, 300);
    return page;
  };
  const wall = await openWall(() => button(T.open).click());
  const small = { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, locale };
  const phone = await (await browser.newContext(small)).newPage();
  follow(phone, 'phone');
  await phone.goto(`${origin}/${code}`);
  await phone.locator('input').first().fill('Noor');
  await phone.locator('form button[type=submit], button.btn').first().click();
  await until('the phone is in', () => view.phone);
  const crowd = spawn('node', [path.join(ROOT, 'scripts/crowd.mjs'), origin, code, '11'], { env: withoutProxy(), stdio: 'ignore' });
  await until('twelve players are in', () => view.control?.people.length === 12, 15_000);
  const status = async () => (await control.locator('.wall-status').allInnerTexts()).join(' ').replace(/\s+/g, ' ');
  await until('the big screen reports itself', async () => (await status()).includes(T.ok));

  // ---------------------------------------------------------------- a second device that leads
  await button(T.lend).click();
  await button(T.show).click();
  await until('a key was lent', () => lent);
  const second = await (await browser.newContext(small)).newPage();
  follow(second, 'second');
  await second.goto(`${origin}/host/${code}#k=${lent}`);
  await until('the second device leads as well', () => view.second?.role === 'control');
  await until('the key is gone from its address', () => !second.url().includes('#'));
  await until('the first device says that it works', async () => (await control.locator('.lend').innerText()).includes(T.works));
  const thief = await (await browser.newContext()).newPage();
  await thief.goto(`${origin}/host/${code}#k=${lent}`);
  await until('the same key does not work twice', async () => (await thief.locator('h1').innerText()).length > 5 && !(await thief.locator('.control').count()));
  await thief.context().close();
  await control.keyboard.press('Escape');
  await until('Escape closes the panel', async () => (await control.locator('.drawer').count()) === 0);
  await wait(1100);
  await second.locator('.control-bar .next').click();
  await wait(600);
  check('the first press only asks', at() === 'lobby/open');
  await second.locator('.control-bar .next').click();
  await until('started from the second device', () => at() === 'warmup/story');
  await until('the big screen follows', () => view.wall.at === 'warmup/story');

  // ---------------------------------------------------------------- the keys, on both windows
  const settle = () => wait(1100);
  const press = (key) => control.keyboard.press(key);
  await settle();
  await press('Space');
  await until('space on the control screen: next', () => at() === 'warmup/cook');
  await settle();
  await wall.keyboard.press('PageDown');
  await until('page down on the big screen: next', () => at() === 'warmup/letgo');
  await until('letting go is followed by the power cut', () => at() === 'warmup/dark', 12_000);
  await settle();
  await press('Space');
  await until('your two customers', () => at() === 'meet/show');
  await press('b');
  await until('b: a break', () => view.wall.cover === 'break');
  await photo(wall, 'break');
  await wall.keyboard.press('b');
  await until('b on the big screen: the break is over', () => view.wall.cover === null);
  await press('j');
  await until('j: the join code', () => view.wall.cover === 'join');
  await press('j');
  await until('j again: gone', () => view.wall.cover === null);
  await press('l');
  await until('l: the other language on the big screen', () => view.wall.lang === (EN ? 'nl' : 'en'));
  check('the control screen keeps its own language', (await control.locator('.control').getAttribute('lang')) === lang);
  await press('l');
  await until('l again: back', () => view.wall.lang === lang);
  await press('s');
  await until('s: sound off', () => view.control.sound === false);
  await press('s');
  await until('s again: sound on', () => view.control.sound === true);
  await press('t');
  await until('t: the run sheet', () => control.locator('.run-steps').first().isVisible());
  await press('t');
  await press('n');
  await until('n: the players', () => control.locator('.drawer .people').isVisible());
  await press('Escape');

  // ---------------------------------------------------------------- the auction
  const go = async (to) => {
    for (let i = 0; i < 60 && at() !== to; i++) {
      const was = at();
      await settle();
      if (at() !== was) continue;
      await press('Space');
      await wait(450);
      // Some people are still busy: press once more. A delivery cannot be cut short.
      if (at() === was && !/\/ring$|\/run$|letgo/.test(was)) await press('Space');
      for (let k = 0; k < 40 && at() === was; k++) await wait(100);
    }
    check(`reached ${to}`, at() === to, at());
  };
  await go('auction:winter/open');
  await until('a clock is running', () => view.control.endsAt !== null);
  const endsAt = view.control.endsAt;
  await press('+');
  await until('+: 20 seconds more', () => view.control.endsAt === endsAt + 20_000);
  await press('p');
  await until('p: the clock stands still', () => view.control.pausedLeft !== null && view.phone.pausedLeft !== null);
  await photo(control, 'paused');
  await wall.keyboard.press('ArrowLeft');
  await until('arrow left on the big screen: the clock goes on', () => view.control.pausedLeft === null);
  await settle();
  await press('Space');
  await wait(500);
  if (view.control.waiting.length > 0) check('one press does not close the auction', at() === 'auction:winter/open');
  await go('award:winter/show');
  await photo(wall, 'award');
  await photo(control, 'award');

  // ---------------------------------------------------------------- looking back, and things that go wrong
  await press('t');
  await button(T.again).first().click();
  await until('an earlier step on the big screen', () => view.wall.past === true);
  await photo(control, 'looking-back');
  await button(T.back).click();
  await until('back to the game', () => view.wall.past === false && view.wall.at === 'award:winter/show');
  await wall.close();
  await until('without a big screen the control screen warns', async () => (await control.locator('.wall-status.bad').count()) === 1);
  await photo(control, 'no-big-screen');
  await openWall(() => control.locator('.wall-status button').click());
  await until('the big screen is back at the same step', () => view.wall.at === 'award:winter/show');
  await until('and reports itself', async () => (await status()).includes(T.ok));
  await laptop.setOffline(true);
  await control.evaluate(() => window.sockets.at(-1).close());
  const line = () => control.locator('.control-bar .status').innerText();
  await until('without a connection the control screen says so', async () => (await line()).includes(T.lost), 8000);
  await photo(control, 'no-connection');
  await laptop.setOffline(false);
  await until('and it comes back', async () => !(await line()).includes(T.lost), 15_000);

  // ---------------------------------------------------------------- the rest of level 1, and automatic
  await settle();
  await go('call:evening/ring');
  await until('ringing goes on by itself', () => at() === 'call:evening/shown', 20_000);
  await press('t');
  await button(T.finish).click();
  await photo(control, 'finish-level-1');
  await button(T.yes).click();
  await until('level 1 is finished', () => /^(done:ahead|gate|round)/.test(at()));
  await press('a');
  await until('a: automatic', () => view.control.auto === true);
  const was = at();
  await until('it goes on by itself', () => at() !== was, 45_000);
  await press('a');
  await until('a again: by hand', () => view.control.auto === false);
  await press('Escape');
  await control.locator('.dots').click();
  await control.locator('.drawer').getByRole('button', { name: T.lend }).click();
  await button(T.reclaim).click();
  await until('the second device does not lead any more', async () => (await second.locator('h1').innerText()).includes(T.gone));
  await press('Escape');
  await control.reload();
  await until('the page is loaded again and still leads', async () => (await control.locator('.control-bar .next').count()) === 1);

  crowd.kill();
  await browser.close();
  // Closing the connection on purpose is reported as an error by the browser itself.
  const real = [...errors].filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e));
  console.log(`${good} checks are good, ${wrong} are wrong. ${real.length > 0 ? `Errors: ${real.join(' | ')}` : 'No errors in the windows.'} Photos in ${photos}`);
  process.exit(wrong + real.length > 0 ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
