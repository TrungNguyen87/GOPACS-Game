/**
 * The camera and the voice of the video.
 *
 * The camera films one page, stage.html, with the real screens of the game in frames. The picture comes from Chromium
 * frame by frame and goes to ffmpeg at a fixed 30 frames a second, so the time in the film is known exactly. The voice
 * is made before filming; every sentence starts at a known moment of the film, and the caption with it.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { ROOT, startBrowser } = require('../browser.cjs');

const FPS = 30;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// ---------------------------------------------------------------- the voice

/** The sentence as the voice gets it: the caption, with some words spelled for the voice. */
function spoken(narration, lang, id) {
  const line = narration.lines[id];
  if (line.say?.[lang]) return line.say[lang];
  return narration.say[lang].reduce((text, [word, as]) => text.replace(word, as), line[lang]);
}

/** Makes what is not there yet: one WAV file per sentence, named after what it says. */
function voice(narration, lang, { voices, python, cache }) {
  const { name: who, length } = narration.voices[lang];
  fs.mkdirSync(cache, { recursive: true });
  const model = path.join(voices, `${who}.onnx`);
  if (!fs.existsSync(model)) throw new Error(`No voice at ${model}. See the top of make.cjs.`);
  const clips = new Map();
  const todo = [];
  for (const id of Object.keys(narration.lines)) {
    const text = spoken(narration, lang, id);
    const name = crypto.createHash('sha1').update(`${who} ${length} ${text}`).digest('hex').slice(0, 16);
    const file = path.join(cache, `${name}.wav`);
    clips.set(id, { id, file });
    if (!fs.existsSync(file)) todo.push({ text, file });
  }
  if (todo.length) {
    const made = spawnSync(python, [path.join(__dirname, 'speak.py'), model, String(length)], { input: JSON.stringify(todo), stdio: ['pipe', 'inherit', 'inherit'] });
    if (made.status !== 0) throw new Error(`The voice failed. Is piper installed for ${python}? (PIPER_PYTHON)`);
  }
  for (const clip of clips.values()) Object.assign(clip, readWav(clip.file));
  return clips;
}

/** A WAV file with one channel of 16-bit samples, which is what piper writes. */
function readWav(file) {
  const data = fs.readFileSync(file);
  let rate = 0;
  for (let at = 12; at + 8 <= data.length;) {
    const id = data.toString('ascii', at, at + 4);
    const size = data.readUInt32LE(at + 4);
    if (id === 'fmt ') rate = data.readUInt32LE(at + 12);
    if (id === 'data') {
      const bytes = Math.min(size, data.length - at - 8);
      const samples = new Int16Array(bytes >> 1);
      for (let i = 0; i < samples.length; i++) samples[i] = data.readInt16LE(at + 8 + i * 2);
      return { samples, rate, seconds: samples.length / rate };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error(`Not a WAV file: ${file}`);
}

/** All sentences in one sound track, each at its moment. */
function soundTrack(file, cues, seconds) {
  const rate = cues[0].clip.rate;
  const track = new Int16Array(Math.ceil(seconds * rate));
  for (const { at, clip } of cues) {
    if (clip.rate !== rate) throw new Error('The sentences have different sample rates.');
    const from = Math.round(at * rate);
    for (let i = 0; i < clip.samples.length && from + i < track.length; i++) track[from + i] = Math.max(-32768, Math.min(32767, track[from + i] + clip.samples[i]));
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + track.length * 2, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(track.length * 2, 40);
  fs.writeFileSync(file, Buffer.concat([head, Buffer.from(track.buffer)]));
}

// ---------------------------------------------------------------- the camera

/** Writes what the page shows to a video, 30 times a second, while it is rolling. */
class Camera {
  constructor(page, file) {
    this.page = page;
    this.file = file;
    this.frames = 0;
    this.before = 0;
    this.rolling = false;
    this.last = null;
  }

  async open() {
    this.ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', 'pipe:0',
      '-vf', 'scale=in_range=pc:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '12', this.file], { stdio: ['pipe', 'inherit', 'inherit'] });
    this.done = new Promise((done, fail) => this.ffmpeg.on('close', (code) => (code === 0 ? done() : fail(new Error(`ffmpeg stopped with ${code}`)))));
    this.last = await this.page.screenshot({ type: 'jpeg', quality: 92 });
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
      this.last = Buffer.from(data, 'base64');
      this.cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
    });
    await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
    this.timer = setInterval(() => this.write(), 10);
  }

  write() {
    if (!this.rolling) return;
    const due = Math.floor(((this.before + performance.now() - this.since) / 1000) * FPS);
    while (this.frames < due) {
      this.ffmpeg.stdin.write(this.last);
      this.frames++;
    }
  }

  /** Seconds of film until now. */
  now() {
    return this.rolling ? (this.before + performance.now() - this.since) / 1000 : this.before / 1000;
  }

  roll() {
    if (this.rolling) return;
    this.since = performance.now();
    this.rolling = true;
  }

  stop() {
    if (!this.rolling) return;
    this.write();
    this.before += performance.now() - this.since;
    this.rolling = false;
  }

  async close() {
    this.stop();
    clearInterval(this.timer);
    await this.cdp.send('Page.stopScreencast').catch(() => undefined);
    this.ffmpeg.stdin.end();
    await this.done;
  }
}

// ---------------------------------------------------------------- the studio

const FONTS = path.join(ROOT, 'node_modules/@fontsource/barlow/files');

/**
 * What hides the second goal of level 2 on the phone: how many MW are on offer "elsewhere", what the partner does, and
 * whether there are enough orders "on the other side". The camera sees a striped box that says so, or nothing.
 */
const covers = (label) => `
  .phone .book, .phone .partner-does { visibility: hidden; position: relative; }
  .phone .book::after, .phone .partner-does::after {
    content: ${JSON.stringify(label)}; visibility: visible; position: absolute; inset: 0; display: flex; align-items: center;
    justify-content: center; text-align: center; padding: 0 12px; border: 3px dashed #8a8fa8; border-radius: 12px; color: #4a4f66;
    font: 700 17px/1.2 Barlow, sans-serif; background: repeating-linear-gradient(45deg, #eceef6 0 12px, #e1e4f0 12px 24px);
  }
  .phone .partner-does { min-height: 3.6rem; }
  .phone .partner-does ~ .partner-does { display: none !important; }
  .phone .standing:not(.used) { display: none !important; }
`;

/** A time zone in which it is about two in the afternoon now, so that "done at about 15:00" looks like a workshop. */
function workshopZone() {
  let ahead = 14 - new Date().getUTCHours();
  if (ahead > 12) ahead -= 24;
  if (ahead < -11) ahead += 24;
  return ahead === 0 ? 'UTC' : `Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}`; // the sign in these names is turned round
}

/** A browser with the stage on it, on the address of the game, so that the screens in the frames share its storage. */
async function studio(server, lang, narration) {
  const browser = await startBrowser();
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, hasTouch: true, locale: lang === 'nl' ? 'nl-NL' : 'en-GB', timezoneId: workshopZone() });
  await context.addInitScript(([chosen, css]) => {
    if (location.protocol === 'about:') return;
    if (!localStorage.getItem('gopacs:lang')) localStorage.setItem('gopacs:lang', chosen);
    // The big screen is in a frame here, which can never be full screen. In a room it is.
    if (window.name === 'wall') {
      const ask = window.matchMedia.bind(window);
      window.matchMedia = (q) => (q === '(display-mode: fullscreen)' ? { matches: true, addEventListener() {}, removeEventListener() {} } : ask(q));
    }
    // "Open the big screen" would open a window that nobody sees.
    if (window.name === 'control') window.open = () => ({ closed: false });
    if (window.name !== 'phone') return;
    const style = document.createElement('style');
    style.textContent = css;
    if (document.head) document.head.append(style);
    else document.addEventListener('DOMContentLoaded', () => document.head.append(style));
  }, [lang, covers(narration.stage.covered[lang])]);
  const page = await context.newPage();
  await page.route(`${server}/__tutorial__**`, (route) => {
    const name = new URL(route.request().url()).pathname.split('/')[2];
    const weight = /^barlow-(\d+)\.woff2$/.exec(name ?? '')?.[1];
    if (weight) return route.fulfill({ contentType: 'font/woff2', body: fs.readFileSync(path.join(FONTS, `barlow-latin-${weight}-normal.woff2`)) });
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(__dirname, 'stage.html')) });
  });
  await page.goto(`${server}/__tutorial__`);
  await page.evaluate(() => document.fonts.ready);
  return { browser, context, page };
}

// ---------------------------------------------------------------- the director's tools

/** Everything the story does in the picture: speak, show, point, tap and click. */
class Film {
  /** `draft`: sentences are not waited for. */
  constructor({ page, camera, clips, narration, lang, draft = false }) {
    Object.assign(this, { page, camera, clips, narration, lang, draft });
    this.cues = [];
    this.marks = [];
    this.seen = new Map();
    this.chain = Promise.resolve();
    this.waiting = 0;
  }

  stage(method, ...args) {
    return this.page.evaluate(([m, a]) => window.stage[m](...a), [method, args]);
  }

  frame(name) {
    const frame = this.page.frame({ name });
    if (!frame) throw new Error(`No screen called ${name}`);
    return frame;
  }

  /** Seconds of film from now; while the camera stands still, just seconds. */
  async wait(seconds) {
    if (!this.camera.rolling) return sleep(seconds * 1000);
    const end = this.camera.now() + seconds;
    while (this.camera.rolling && this.camera.now() < end) await sleep(15);
  }

  /**
   * One sentence: the caption, and the voice at this moment. It starts when the sentence before it has ended.
   * Resolves when it has been said; `started` when it begins.
   */
  say(id, { after = 0.45 } = {}) {
    const clip = this.clips.get(id);
    if (!clip) throw new Error(`No sentence called ${id}`);
    let begin;
    const started = new Promise((done) => (begin = done));
    this.waiting++;
    const done = (this.chain = this.chain.then(async () => {
      if (!this.camera.rolling) throw new Error(`Said "${id}" while the camera stood still`);
      await this.stage('caption', this.narration.lines[id][this.lang]);
      this.cues.push({ at: this.camera.now(), clip });
      begin();
      await this.wait(this.draft ? 0.4 : clip.seconds + after);
      // Between two sentences there is no caption: the picture may have moved on.
      if (--this.waiting === 0) await this.stage('caption', '');
    }));
    done.started = started;
    return done;
  }

  /** A sentence has been said, and nothing else is coming. */
  async quiet() {
    await this.chain;
  }

  /** Nothing is pointed at any more. */
  async clear() {
    await this.stage('glow', null);
    await this.stage('finger', null, null, 'gone');
    await this.stage('pointer', null, null, false);
    await this.stage('key', null);
  }

  /** Looks away: the camera stops while `work` gets things ready, and starts again after it. */
  async cut(work) {
    await this.quiet();
    await this.stage('caption', '');
    await this.clear();
    this.camera.stop();
    await work();
    await sleep(900);
    this.camera.roll();
  }

  /** The start of a chapter, for the list of chapters in the file. */
  mark(title) {
    this.marks.push({ at: this.camera.now(), title });
  }

  // ------------------------------------------------------------ pointing

  /** The middle of an element on a screen, in the picture. `state`: 'attached' for one that only its cover shows. */
  async box(screen, selector, nth = 0, state = 'visible') {
    const target = typeof selector === 'string' ? this.frame(screen).locator(selector).nth(nth) : selector;
    await target.waitFor({ state, timeout: 30_000 });
    // Scroll within its screen only when needed. (Playwright's own scrolling waits for stillness, and some buttons pulse.)
    await target.evaluate((e) => {
      const r = e.getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight) e.scrollIntoView({ block: 'nearest' });
    });
    await this.page.evaluate(() => scrollTo(0, 0));
    const box = await target.boundingBox();
    if (!box) throw new Error(`Cannot see ${selector} on the ${screen}`);
    return { ...box, cx: box.x + box.width / 2, cy: box.y + box.height / 2 };
  }

  /** A glowing frame round a part of the picture; null takes it away. */
  async glow(screen, selector, { pad = 8, nth = 0, state, all = false } = {}) {
    if (!screen) return this.stage('glow', null);
    let b = await this.box(screen, selector, nth, state);
    if (all) {
      // Round everything that matches, such as the names on the big screen.
      const boxes = await Promise.all((await this.frame(screen).locator(selector).all()).map((one) => one.boundingBox()));
      const x = Math.min(...boxes.map((o) => o.x));
      const y = Math.min(...boxes.map((o) => o.y));
      b = { x, y, width: Math.max(...boxes.map((o) => o.x + o.width)) - x, height: Math.max(...boxes.map((o) => o.y + o.height)) - y };
    }
    await this.stage('glow', { x: b.x - pad, y: b.y - pad, width: b.width + 2 * pad, height: b.height + 2 * pad });
  }

  /** A glowing frame round a whole screen. */
  async glowSlot(name, pad = 14) {
    const b = await this.page.locator(`#${name} .screen`).boundingBox();
    await this.stage('glow', { x: b.x - pad, y: b.y - pad, width: b.width + 2 * pad, height: b.height + 2 * pad });
  }

  async touch(type, x, y) {
    this.touches ??= await this.page.context().newCDPSession(this.page);
    await this.touches.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }] });
  }

  /** A finger on the phone, which stays down until `release`. */
  async press(selector, { nth = 0, screen = 'phone', lead = 0.55 } = {}) {
    const { cx, cy } = await this.box(screen, selector, nth);
    await this.stage('finger', cx, cy, 'near');
    await this.wait(lead);
    await this.stage('finger', null, null, 'down');
    await this.touch('touchStart', cx, cy);
  }

  async release({ linger = 0.3 } = {}) {
    await this.touch('touchEnd');
    await this.stage('finger', null, null, 'near');
    await this.wait(linger);
    await this.stage('finger', null, null, 'gone');
  }

  /** Drags a slider of the phone to a value, as a finger would. */
  async slide(selector, to, { screen = 'phone' } = {}) {
    const input = this.frame(screen).locator(selector);
    const b = await this.box(screen, selector);
    const { value, min, max, width, rem } = await input.evaluate((e) => ({
      value: Number(e.value), min: Number(e.min), max: Number(e.max), width: e.offsetWidth, rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
    }));
    const thumb = (2.6 * rem * b.width) / width;
    const x = (v) => b.x + thumb / 2 + ((v - min) / (max - min)) * (b.width - thumb);
    await this.stage('finger', x(value), b.cy, 'near');
    await this.wait(0.45);
    await this.stage('finger', null, null, 'down');
    await this.touch('touchStart', x(value), b.cy);
    for (let i = 1; i <= 16; i++) {
      const at = x(value) + ((x(to) - x(value)) * i) / 16;
      await this.stage('finger', at, b.cy, 'down');
      await this.touch('touchMove', at, b.cy);
      await this.wait(0.04);
    }
    await this.touch('touchEnd');
    await this.stage('finger', null, null, 'near');
    if ((await input.inputValue()) !== String(to)) await input.fill(String(to));
    await this.wait(0.3);
    await this.stage('finger', null, null, 'gone');
  }

  /** Notes every word on a screen that the camera sees, to check afterwards that nothing gives level 2 away. */
  watch() {
    let busy = false;
    this.watcher = setInterval(async () => {
      if (!this.camera.rolling || busy) return;
      busy = true;
      try {
        const shown = await this.page.evaluate(() => (document.querySelector('#title.on') ? [] : [...document.querySelectorAll('.slot:not(.off) iframe')].map((f) => f.name)));
        for (const name of shown) {
          // Without what only a screen reader hears: that is not in the picture.
          const text = await this.frame(name).evaluate(() => [...document.querySelectorAll('.hide')].reduce((all, e) => all.replace(e.innerText, ''), document.body.innerText));
          for (const line of text.split('\n').map((x) => x.trim()).filter(Boolean)) if (!this.seen.has(`${name}: ${line}`)) this.seen.set(`${name}: ${line}`, this.camera.now());
        }
      } catch {
        // A screen is being loaded.
      } finally {
        busy = false;
      }
    }, 400);
  }

  /** A tap, or with `hold` a longer press. */
  async tap(selector, { hold = 0.12, ...where } = {}) {
    await this.press(selector, where);
    await this.wait(hold);
    await this.release();
  }

  /** Moves the pointer to a part of the control screen, and clicks it. */
  async click(selector, { nth = 0, screen = 'control', lead = 0.75, after = 0.4 } = {}) {
    const { cx, cy } = await this.box(screen, selector, nth);
    await this.stage('pointer', cx, cy);
    await this.wait(lead);
    await this.stage('ripple', cx, cy);
    await this.page.mouse.click(cx, cy);
    await this.wait(after);
  }

  /** A key of the keyboard, shown large in the picture. */
  async key(label, key) {
    await this.stage('key', label);
    await this.wait(0.55);
    await this.page.keyboard.press(key);
    await this.wait(0.9);
    await this.stage('key', null);
  }

  async type(text) {
    for (const letter of text) {
      await this.page.keyboard.type(letter);
      await this.wait(0.16);
    }
  }
}

module.exports = { Camera, Film, studio, voice, soundTrack, spoken, FPS, sleep };
