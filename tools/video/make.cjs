#!/usr/bin/env node
/**
 * Makes the tutorial video, in English and in Dutch, from the real game: its real screens in a browser, a game master and
 * players who play through the network, a voice that reads the captions, and ffmpeg that puts it all together.
 *
 *     node tools/video/make.cjs [address] [en|nl|both] [--draft]
 *
 * The address is a running game, by default http://127.0.0.1:8787. The tool opens rooms of its own there. Do not run it
 * against `npm run dev` in this folder: the video is written into docs/video, and `wrangler dev` starts again when a file
 * in its own folder changes. Run the game from a copy of the repository instead. With a made-up address on the big screen:
 *
 *     npm run dev -- --var JOIN_ORIGIN:https://game.example
 *
 * It needs:
 *   - ffmpeg
 *   - piper, for the voice: `pip install piper-tts`, and PIPER_PYTHON names the python that has it (default python3)
 *   - the two voices in tools/out/voices (or VOICES):
 *       python3 -m piper_tts.download_voices en_GB-cori-high nl_NL-pim-medium --data-dir tools/out/voices
 *     en_GB-cori-high is in the public domain, nl_NL-pim-medium is CC0.
 *   - Chromium for Playwright (in the cloud it is there already)
 *
 * What is said and shown is in narration.cjs; change a sentence there and make the video again. The camera and the voice
 * are in film.cjs, the players in players.cjs, the picture around the screens in stage.html. Everything made along the way
 * is in tools/out/video. The videos go to docs/video/tutorial-en.mp4 and tutorial-nl.mp4; making one takes a little longer
 * than watching it. With --draft the sentences are not waited for: that shows quickly whether every step still works, and
 * the result stays in tools/out/video.
 *
 * Nothing in the video may give away the second goal of level 2, so that players can see it before a game. The story
 * only looks at screens that do not, covers the lines of the phone that would, and lists the words it saw on the screens
 * that look like they might: read that list after a change, and look at the pictures.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { OUT, ROOT } = require('../browser.cjs');
const narration = require('./narration.cjs');
const { Camera, Film, studio, voice, soundTrack, sleep } = require('./film.cjs');
const { openGame, gameMaster, player, loadCore } = require('./players.cjs');

const args = process.argv.slice(2);
const draft = args.includes('--draft');
const [server = 'http://127.0.0.1:8787', which = 'both'] = args.filter((a) => !a.startsWith('--'));
const WORK = path.join(OUT, 'video');
const DOCS = path.join(ROOT, 'docs', 'video');

/** Words that could tell the second goal of level 2 before its time. They are only listed, for a person to judge. */
const TELLS = /balan[cs]|elsewhere|ergens anders|other side|andere kant(?! van de stad)|somebody else|iemand anders|opposite|tegenover|MW for MW|MW voor MW|the country|het land/i;

/**
 * The people in the room, in the order of their seats. Their prices are fixed, so that every film tells the same story:
 * Sam's promise is called in level 1, and in level 2 Sam's order is used, with Daan as partner.
 */
const ROOM = [
  { name: 'Noor', contract: 40, order: ['less', 40] },
  { name: 'Sam' }, // the phone in the picture: asks 20 on top in the auction, and 10 for using less
  { name: 'Mila', contract: 30, order: ['more', 30] },
  { name: 'Jesse', contract: 50, order: ['less', 40] },
  { name: 'Fenna', contract: 40, order: ['more', 30] },
  { name: 'Daan', contract: 30, order: ['more', 0] },
];
const SAM = { contract: 20, order: 10 };

/** Where the screens stand. */
function layouts(lang) {
  const at = (name, x, y, w) => ({ x, y, w, label: narration.stage[name][lang] });
  return {
    three: { phone: at('phone', 70, 140, 330), wall: at('wall', 468, 236, 816), control: at('control', 1340, 270, 530), caption: { x: 468, y: 800, w: 1400, h: 220, size: 46 } },
    duo: { phone: at('phone', 46, 70, 476), wall: at('wall', 576, 88, 1300), caption: { x: 576, y: 846, w: 1300, h: 214, size: 46 } },
    phone: { phone: at('phone', 300, 70, 486), caption: { x: 900, y: 240, w: 900, h: 600, size: 60 } },
    control: { control: at('control', 200, 70, 1520), caption: { x: 160, y: 942, w: 1600, h: 132, size: 40 } },
    // The control screen, with the big screen opened next to it, as on a projector.
    projector: { control: at('control', 60, 200, 1040), wall: at('wall', 1140, 320, 720), caption: { x: 160, y: 880, w: 1600, h: 170, size: 46 } },
  };
}

/** What a player of the video does at a new moment, where it differs from what the bots do. */
const prices = (who, i) => (view) => {
  if (view.bid?.mode === 'contract') return [[1500 + 400 * i, { t: 'bid', at: view.at, action: view.bid.choices[0].action, margin: who.contract, final: true }]];
  if (view.bid?.mode === 'order') return [[2500 + 600 * i, { t: 'bid', at: view.at, action: who.order[0], margin: who.order[1], final: true }]];
  return null;
};

// ---------------------------------------------------------------- the story

async function story({ film, page, lang, core, players }) {
  const { MOVES } = core.scenario;
  const move = (place, action) => MOVES.findIndex((m) => m.place === place && m.action === action);
  const button = (place, action) => ['.move-grid .move-buttons button', { nth: move(place, action) }];
  const W = layouts(lang);
  const frame = (name) => film.frame(name);
  /** The words of the control screen, to find its buttons in either language. */
  const words = core.words[lang];

  /** A title card, with the sentence that says it. `prepare` happens behind it. */
  const chapter = async (n, key, prepare) => {
    const title = narration.chapters[key].title[lang];
    await film.quiet();
    await film.clear();
    await film.stage('caption', '');
    await film.stage('title', { num: `${narration.stage.chapter[lang]} ${n}`, title });
    await film.stage('chip', `${n} · ${title}`);
    film.mark(title);
    await film.wait(0.5);
    const said = film.say(`ch${n}`, { after: 0.6 });
    await said.started;
    if (prepare) await prepare();
    await said;
    await film.stage('title', null);
    await film.wait(0.7);
  };

  // ------------------------------------------------------------ before the camera rolls
  const game = await openGame(server, lang);
  await page.evaluate(([code, token]) => localStorage.setItem(`gopacs:host:${code}`, token), [game.code, game.hostToken]);
  const gm = gameMaster(server, game.code, game.hostToken);
  players.push(gm);
  await gm.until((v) => v.at === 'lobby/open', 'the lobby');
  gm.send({ t: 'setup', parts: core.script.LENGTHS[35] });
  const join = async (i) => players.push(await player(server, game.code, ROOM[i].name, 100 + i, prices(ROOM[i], i)));
  await join(0);
  await film.stage('layout', W.three);
  await frame('wall').goto(`${server}/screen/${game.code}`);
  await frame('control').goto(`${server}/host/${game.code}`);
  await frame('phone').goto(`${server}/${game.code}`);
  // One click on the big screen, for its sound, as in a room. It listens once the game is on it.
  await frame('wall').locator('.join-card').waitFor({ timeout: 30_000 });
  const wall = await film.box('wall', 'body');
  await page.mouse.click(wall.cx, wall.cy);
  await page.mouse.move(0, 0);
  await film.stage('title', { title: narration.chapters.intro.title[lang], sub: narration.chapters.intro.sub[lang] });
  await sleep(1500);
  await film.camera.open();
  film.camera.roll();
  film.watch();

  // ------------------------------------------------------------ the start
  film.mark(narration.chapters.intro.title[lang]);
  await film.wait(0.6);
  await film.say('hello');
  await film.say('steps');

  // ------------------------------------------------------------ 1. the game and the three screens
  await chapter(1, 'three');
  await film.say('grid');
  await film.say('kadijk');
  await film.say('gopacs');
  await film.say('three');
  for (const name of ['wall', 'phone', 'control']) {
    const line = film.say(name);
    await line.started;
    await film.glowSlot(name);
    await line;
  }
  await film.glow(null);

  // ------------------------------------------------------------ 2. joining, and the basics
  await chapter(2, 'join', async () => film.stage('layout', W.duo));
  let line = film.say('scan');
  await line.started;
  await film.glow('wall', '.join-card .qr', { pad: 12 });
  await line;
  line = film.say('code');
  await line.started;
  await film.glow('wall', '.join-card .type-to-join', { pad: 8 });
  await frame('phone').goto(`${server}/`);
  await film.wait(0.5);
  await film.tap('form.landing-card input.code-input');
  await film.type(game.code);
  await film.wait(0.3);
  await film.tap('form.landing-card button[type=submit]');
  await film.glow(null);
  await line;
  line = film.say('name');
  await film.tap('form.join-form input');
  await film.type('Sam');
  await film.wait(0.4);
  await film.tap('form.join-form button[type=submit]');
  await gm.until((v) => v.people.some((p) => p.name === 'Sam'), 'Sam');
  await line;
  line = film.say('appear');
  await line.started;
  await film.glow('wall', '.names > *', { pad: 12, all: true });
  for (let i = 2; i < ROOM.length; i++) {
    await join(i);
    await film.wait(0.45);
    await film.glow('wall', '.names > *', { pad: 12, all: true });
  }
  await line;
  await film.glow(null);
  line = film.say('ring');
  await line.started;
  await film.wait(1.2);
  await film.tap('.incoming button.accept');
  await line;
  line = film.say('practise');
  await line.started;
  await film.wait(0.5);
  await film.press('.practise button.hold');
  await film.wait(0.5);
  await film.glow('wall', '.names > *', { pad: 12, all: true });
  await line;
  await film.wait(0.6);
  await film.release();
  await film.glow(null);
  line = film.say('starts');
  await line.started;
  await film.wait(1.9);
  await gm.next(); // warmup/story
  await line;
  await film.wait(1.2);
  await gm.next(); // warmup/cook
  await film.wait(0.5);
  line = film.say('together');
  await line.started;
  await film.wait(1.4);
  await film.press('.warmup button.hold');
  await line;
  line = film.say('load');
  await line.started;
  await film.glow('wall', '.gauge', { pad: 12 });
  await line;
  await film.wait(0.6);
  await film.glow(null);
  await gm.next(); // warmup/letgo: after 7 seconds the lights go out by themselves
  await film.wait(1.3);
  await film.release();
  await film.wait(3.4);
  line = film.say('cut');
  await gm.until((v) => v.at === 'warmup/dark', 'the dark');
  await line;
  await film.wait(0.4);
  await gm.next(); // meet/show
  await film.wait(0.8);
  await film.say('you');
  line = film.say('places');
  await line.started;
  await film.glow('phone', '.meet section', { nth: 0, pad: 4 });
  await film.wait(2.6);
  await film.glow('phone', '.meet section', { nth: 1, pad: 4 });
  await line;
  await film.glow(null);
  await film.say('shift');

  // ------------------------------------------------------------ 3. level 1
  await chapter(3, 'ahead', async () => gm.goTo('level:ahead/show'));
  await film.say('goal1');
  await film.wait(0.4);
  await gm.next(); // who:winter/open
  await film.wait(0.8);
  line = film.say('which');
  await line.started;
  await film.wait(2.2);
  await film.tap(...button('kadijk', 'more'));
  await line;
  await film.wait(0.6);
  await film.say('wrong');
  line = film.say('right');
  await film.tap(...button('kadijk', 'less'));
  await line;
  await film.wait(0.9);
  await gm.next(); // who:winter/shown
  await film.wait(1.6);
  await gm.next(); // auction:winter/request
  await film.say('auction');
  await film.wait(0.4);
  await gm.next(); // auction:winter/open
  await film.wait(0.8);
  await film.say('promise');
  line = film.say('price');
  await line.started;
  await film.glow('phone', '.margin', { pad: 6 });
  await film.wait(1.8);
  await film.glow(null);
  await film.slide('.margin input[type=range]', 80);
  await line;
  line = film.say('trade');
  await line.started;
  await film.wait(1.6);
  await film.slide('.margin input[type=range]', SAM.contract);
  await line;
  line = film.say('sign');
  await line.started;
  await film.wait(0.3);
  await film.press('button.sign-btn');
  await film.wait(1.6);
  await film.release();
  await line;
  await film.wait(0.8);
  await gm.next(); // question:cheapest/open: the auction closes
  await film.wait(0.8);
  line = film.say('question');
  await line.started;
  await film.wait(3.2);
  await film.tap('fieldset.choice label', { nth: 0 }); // any answer: the film does not give the right one away
  await line;
  await film.wait(0.4);
  // Which answer was right, on the phone and in the picture of the bids, is for the players to find out.
  await film.cut(async () => {
    await film.stage('layout', W.phone);
    await gm.goTo('award:winter/show');
  });
  await film.say('won');
  // Back to both screens once the big screen has moved on: the picture of the bids gives the answer as well.
  await film.cut(async () => {
    await gm.next(); // call:evening/ring: 12 seconds, then shown by itself
    await sleep(600);
    await film.stage('layout', W.duo);
  });
  line = film.say('calls');
  await line.started;
  await film.wait(3.2);
  await film.tap('.incoming button.accept');
  await line;
  await gm.until((v) => v.at === 'call:evening/shown', 'the call');
  await film.say('called');
  // The question after the call is about level 2: the camera looks away.
  await film.cut(async () => gm.goTo('hold:evening/ready'));
  await film.say('yourhour');
  await film.wait(0.3);
  await gm.next(); // hold:evening/run: a countdown, the quiet hour of 19:00, then 20:00
  line = film.say('holdnow');
  await line.started;
  await film.wait(1.0);
  await holdWhenItIsTime(film);
  await line;
  await gm.until((v) => v.at === 'result:evening/show', 'the meter');
  await film.wait(1.2);
  await film.say('meter');
  await film.say('held');
  await film.cut(async () => {
    await film.stage('layout', W.phone); // the big screen says something about level 2 here
    await sleep(500);
    await gm.next(); // done:ahead/show
  });
  await film.say('score');
  await film.wait(0.3);
  await film.say('more');

  // ------------------------------------------------------------ 4. level 2
  await chapter(4, 'intra', async () => {
    await gm.goTo('gate/show');
    await film.stage('layout', W.duo);
  });
  await film.say('closes');
  await film.say('intraday');
  await film.wait(0.3);
  await gm.next(); // surprise:eagles/show
  await film.wait(0.6);
  await film.say('surprise');
  await film.wait(0.6);
  await film.say('vote');
  // The vote, the goal and the example are what level 2 is about: not before the game.
  await film.cut(async () => {
    await film.stage('layout', W.phone);
    await sleep(500);
    await gm.goTo('order:eagles/open');
  });
  line = film.say('order');
  await line.started;
  await film.glow('phone', '.move-grid', { pad: 8 });
  await line;
  await film.say('sell');
  await film.glow(null);
  await film.wait(0.3);
  await film.tap(...button('kadijk', 'less'));
  await film.wait(0.9);
  line = film.say('setprice');
  await line.started;
  await film.wait(0.4);
  await film.slide('.margin input[type=range]', SAM.order);
  await film.wait(0.4);
  await film.tap('.ph-act button.btn.redispatch');
  await line;
  await film.wait(0.6);
  line = film.say('covered');
  await line.started;
  await film.glow('phone', '.done-card .book', { pad: 6, state: 'attached' });
  await line;
  await film.glow(null);
  await film.cut(async () => gm.goTo('match:eagles/both'));
  await film.say('used');
  await film.wait(0.6);
  // The question in between is about level 2 as well.
  await film.cut(async () => gm.goTo('hold:eagles/ready'));
  line = film.say('partner');
  await line.started;
  await film.glow('phone', '.board', { pad: 8 });
  await line;
  await film.glow(null);
  await film.say('both');
  await gm.next(); // hold:eagles/run
  await film.wait(1.0);
  await holdWhenItIsTime(film, () => film.say('solved'));
  await film.quiet();
  await gm.until((v) => v.at === 'result:eagles/show', 'the meter');
  await film.wait(2.0);
  await film.say('findout');
  await film.wait(0.4);

  // ------------------------------------------------------------ 5. leading a game
  let second;
  await chapter(5, 'lead', async () => {
    second = await openGame(server, lang);
    await page.evaluate(([code, token]) => localStorage.setItem(`gopacs:host:${code}`, token), [second.code, second.hostToken]);
    await frame('phone').goto('about:blank');
    // The big screen of the new game is opened now, and shown when the sentence about it is said.
    await frame('wall').goto(`${server}/screen/${second.code}`);
    await film.stage('layout', W.control);
    await frame('control').goto(`${server}/host/${second.code}`);
  });
  await film.say('master');
  line = film.say('secret');
  await line.started;
  await film.glowSlot('control', 10);
  await line;
  await film.glow(null);
  line = film.say('openbig');
  await line.started;
  await film.wait(0.3);
  await film.click('.setup-step button.ctl-key', { nth: 0 });
  await film.stage('layout', W.projector);
  await film.wait(1.3);
  await film.click('.wall-window', { screen: 'wall', lead: 1.0 }); // the one click: the warning about sound goes away
  await line;
  await film.wait(0.8);
  await film.stage('pointer', null, null, false);
  await film.stage('layout', W.control);
  await film.wait(0.7);
  line = film.say('time');
  await line.started;
  await film.wait(1.6);
  await film.click('.setup-step .pick button', { nth: 0 });
  await line;
  await film.stage('pointer', null, null, false);
  // Six players come into the second game. They answer late, so that the game master sees who is still busy.
  const slow = (view) => (view.tapped || view.bid ? [] : null);
  for (let i = 0; i < ROOM.length; i++) {
    players.push(await player(server, second.code, ROOM[i].name, 200 + i, slow));
    await film.wait(0.25);
  }
  line = film.say('start');
  await line.started;
  await film.wait(1.6);
  await film.click('.control-bar button.next');
  await film.wait(1.2);
  await film.click('.control-bar button.next.sure');
  await line;
  const gm2 = gameMaster(server, second.code, second.hostToken);
  players.push(gm2);
  await gm2.until((v) => v.at === 'warmup/story', 'the start');
  await film.wait(0.6);
  line = film.say('card');
  await line.started;
  await film.wait(1.6);
  await film.glow('control', '.cue p.say', { pad: 8 });
  await film.wait(1.6);
  await film.glow('control', '.cue .reads', { pad: 8 });
  await line;
  await film.glow(null);
  line = film.say('next');
  await line.started;
  await film.wait(0.2);
  await film.click('.control-bar button.next');
  await film.wait(0.6);
  await film.stage('pointer', null, null, false);
  await frame('control').evaluate(() => document.activeElement?.blur());
  await film.key({ en: 'Space', nl: 'Spatie' }[lang], 'Space');
  await line;
  await film.wait(0.5);
  await film.cut(async () => gm2.goTo('meet/show'));
  line = film.say('card2');
  await line.started;
  await film.wait(0.4);
  await film.glow('control', '.cue dl > div:not(.reads):not(.asks):not(.dont):not(.result)', { pad: 8 });
  await film.wait(1.7);
  await film.glow('control', '.cue .asks', { pad: 8 });
  await line;
  await film.glow(null);
  await film.click('.control-bar button.next'); // level:ahead
  await film.wait(1.0);
  await film.click('.control-bar button.next'); // who:winter/open
  await gm2.until((v) => v.at === 'who:winter/open', 'the first question');
  await film.wait(1.2);
  line = film.say('busy');
  await line.started;
  await film.wait(0.5);
  await film.click('.control-bar button.next');
  await film.glow('control', '.control-bar button.next', { pad: 8 });
  await line;
  await film.glow(null);
  line = film.say('clock');
  await line.started;
  await film.wait(2.0);
  await film.click('.control-bar button.longer');
  await film.glow('control', '.control-bar button.clock', { pad: 8 });
  await line;
  await film.glow(null);
  await film.stage('pointer', null, null, false);
  line = film.say('pause');
  await line.started;
  await frame('control').evaluate(() => document.activeElement?.blur());
  await film.key('P', 'p');
  await film.glow('control', '.control-bar button.clock', { pad: 8 });
  await line;
  await film.key('P', 'p');
  await film.glow(null);
  line = film.say('rest');
  await line.started;
  await film.wait(0.4);
  await film.click(`button.ctl-key:has-text("${words.pauseCover.on}")`);
  await film.wait(0.8);
  await film.glow('control', '.picture-copy', { pad: 8 });
  await line;
  await film.glow(null);
  await film.click(`button.ctl-key:has-text("${words.pauseCover.off}")`);
  line = film.say('again');
  await line.started;
  await film.wait(1.0);
  await film.click(`button.ctl-key:has-text("${words.sheet.h}")`);
  await film.wait(0.6);
  await film.click('.drawer .run-steps button', { nth: 0 });
  await line;
  await film.wait(0.4);
  line = film.say('back');
  await line.started;
  await film.glow('control', '.picture-copy', { pad: 8 });
  await film.wait(2.0);
  await film.glow(null);
  await film.click('.wall-status button');
  await line;
  line = film.say('auto');
  await line.started;
  await film.wait(0.8);
  await film.click('.mode button', { nth: 1 });
  await film.glow('control', '.mode', { pad: 6 });
  await line;
  await film.say('waits');
  await film.glow(null);
  await film.click('.mode button', { nth: 0 });

  // ------------------------------------------------------------ the end
  await film.quiet();
  await film.clear();
  await film.stage('chip', '');
  await film.stage('title', { title: narration.chapters.end.title[lang], sub: narration.chapters.end.sub[lang] });
  film.mark(narration.chapters.end.title[lang]);
  await film.wait(0.5);
  await film.say('bye');
  await film.wait(2.0);
}

/** A finger waits at the button, presses just before the own hour begins, and lets go after it has ended. */
async function holdWhenItIsTime(film, meanwhile) {
  const { cx, cy } = await film.box('phone', '.hold-panel button.hold');
  await film.stage('finger', cx, cy, 'near');
  // In the last second and a half before the own hour the button counts down, and a press already counts.
  await film.frame('phone').locator('.hold-panel button.hold small').waitFor({ timeout: 40_000 });
  await film.stage('finger', null, null, 'down');
  await film.touch('touchStart', cx, cy);
  meanwhile?.();
  await film.frame('phone').locator('.hold-panel button.hold small').waitFor({ state: 'detached', timeout: 10_000 });
  await film.wait(4.3);
  await film.release();
}

// ---------------------------------------------------------------- filming

async function make(lang, core) {
  // What is made along the way; a draft leaves what belongs to the last real film alone.
  const name = draft ? `draft-${lang}` : lang;
  console.log(`\n${lang}: the voice`);
  const clips = voice(narration, lang, { voices: process.env.VOICES ?? path.join(OUT, 'voices'), python: process.env.PIPER_PYTHON ?? 'python3', cache: path.join(WORK, 'voice') });
  console.log(`${lang}: filming`);
  const { browser, page } = await studio(server, lang, narration);
  page.on('pageerror', (e) => console.error(`${lang}: ${e.message}`));
  const picture = path.join(WORK, `${name}-picture.mp4`);
  const camera = new Camera(page, picture);
  const film = new Film({ page, camera, clips, narration, lang, draft });
  const players = [];
  const began = Date.now();
  try {
    await story({ film, page, lang, core, players });
  } catch (e) {
    await page.screenshot({ path: path.join(WORK, `${name}-failed.png`) }).catch(() => undefined);
    throw e;
  } finally {
    clearInterval(film.watcher);
    for (const p of players) p.close();
    if (camera.ffmpeg) await camera.close();
    await browser.close();
  }
  const seconds = camera.now();
  console.log(`${lang}: ${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')} filmed in ${Math.round((Date.now() - began) / 1000)} s`);

  fs.writeFileSync(path.join(WORK, `${name}-cues.json`), JSON.stringify(film.cues.map(({ at, clip }) => ({ at: +at.toFixed(2), id: clip.id, seconds: +clip.seconds.toFixed(2) })), null, 1));
  const seen = [...film.seen].map(([line, at]) => `${at.toFixed(1)}\t${line}`);
  fs.writeFileSync(path.join(WORK, `${name}-words-seen.txt`), seen.join('\n'));
  const tells = seen.filter((line) => TELLS.test(line.replace(/^[^\t]+\t\w+: /, '')));
  console.log(tells.length ? `${lang}: words on the screens to look at:\n  ${tells.join('\n  ')}` : `${lang}: no word on the screens gives level 2 away`);

  const out = draft ? path.join(WORK, `${name}.mp4`) : path.join(DOCS, `tutorial-${lang}.mp4`);
  encode({ lang, name, picture, film, seconds, out });
  console.log(`${lang}: ${path.relative(ROOT, out)}, ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
}

/** The picture and the voice in one file, with the chapters. */
function encode({ lang, name, picture, film, seconds, out }) {
  const sound = path.join(WORK, `${name}.wav`);
  soundTrack(sound, film.cues, seconds);
  const chapters = path.join(WORK, `${name}-chapters.txt`);
  const at = (s) => Math.round(s * 1000);
  fs.writeFileSync(chapters, `;FFMETADATA1\ntitle=${narration.stage.brand[lang]}\n${film.marks
    .map((m, i) => `[CHAPTER]\nTIMEBASE=1/1000\nSTART=${at(m.at)}\nEND=${at(film.marks[i + 1]?.at ?? seconds)}\ntitle=${m.title}\n`)
    .join('')}`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const done = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', picture, '-i', sound, '-i', chapters, '-map', '0:v', '-map', '1:a', '-map_metadata', '2', '-map_chapters', '2',
    // A full picture every ten seconds, and speech in one channel: that keeps the file small enough to send around.
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-tune', 'stillimage', '-pix_fmt', 'yuv420p', '-g', '300',
    '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000', '-c:a', 'aac', '-ac', '1', '-b:a', '64k', '-movflags', '+faststart', out], { stdio: 'inherit' });
  if (done.status !== 0) throw new Error('ffmpeg could not put the video together');
}

/** The words of the control screen. */
async function controlWords() {
  const { runnerImport } = await import('vite');
  const load = async (file) => (await runnerImport(path.join(ROOT, 'src/client/control', file))).module;
  return { en: (await load('words.en.ts')).wordsEn, nl: (await load('words.nl.ts')).wordsNl };
}

async function main() {
  const reachable = await fetch(`${server}/api/info`).then((r) => r.ok, () => false);
  if (!reachable) throw new Error(`No game at ${server}. See the top of this file.`);
  fs.mkdirSync(WORK, { recursive: true });
  const core = { ...(await loadCore()), words: await controlWords() };
  for (const lang of which === 'both' ? ['en', 'nl'] : [which]) await make(lang, core);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
