/**
 * Every step of a complete game on every kind of screen, without a server: to see if everything fits, and to take photos.
 *
 *   npm run screens -- build                      first, and again after every change in the game
 *   npm run screens -- check phone                every moment at every size in both languages; results in tools/out
 *   npm run screens -- check phone '^320x568'     only the games of which the size and the address match
 *   npm run screens -- names wall 'n=12'          the names of all moments
 *   npm run screens -- photos wall photos 1920x1080 'n=12' nl 'auction:winter/open start'
 *
 * In place of phone: wall (the big screen) or control. The part with n=12 is an address as in game.ts.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { OUT, ROOT, serve, startBrowser } = require('../browser.cjs');

const SCREENS = { wall: '.stage', phone: '.phone', control: '.control' };
const each = (sizes, games) => sizes.flatMap((size) => games.map((game) => [size, game]));
const JOBS = {
  wall: [
    ...each(['1920x1080', '1024x768', '2560x1080', '1280x1024'], ['n=12&seed=1', 'n=100&seed=3']),
    ...each(['1920x1080'], ['n=3&seed=2', 'n=36&seed=5', 'n=9&seed=1', 'n=24&seed=8&style=random', 'n=12&seed=1&parts=35&auto=1']),
    ['1024x768', 'n=4&seed=4&idle=1'],
  ],
  phone: [
    ...each(['320x568', '360x640', '390x700', '844x390'], ['n=12&seed=1', 'n=12&seed=1&after=1&people=0', 'n=3&seed=2&after=2&people=0']),
    ...each(['320x568'], ['n=3&seed=2', 'n=4&seed=4&idle=1', 'n=12&seed=1&late=1&people=0', 'n=3&seed=2&late=1&people=0', 'n=24&seed=8&people=9&style=random']),
    ...each(['360x640'], ['n=36&seed=5', 'n=12&seed=1&new=1']),
    ...each(['390x700'], ['n=12&seed=1&parts=35&auto=1', 'n=20&seed=6&late=1&people=0']),
  ],
  control: [
    ...each(['1440x900', '1280x720', '1024x768', '390x780', '360x640', '844x390', '820x1180', '900x700'], ['n=12&seed=1']),
    ...each(['1440x900'], ['n=100&seed=3', 'n=12&seed=1&auto=1']),
    ...each(['1280x720'], ['n=3&seed=2', 'n=4&seed=4&idle=1']),
    ['390x780', 'n=36&seed=5&auto=1'], ['360x640', 'n=24&seed=8&style=random'], ['1920x1080', 'n=24&seed=1'],
  ],
};
/** Looks like a fault, but is meant to be so: the clock stands in its ring, and an address of numbers may break after every point. */
const FINE = /^COVERED "\d+" by svg|^COVERED .* by (input|div\.dark-panel)|^GLUED .*"\d+\."/;

function build(who) {
  const result = spawnSync('npx', ['vite', 'build', '-c', path.join(__dirname, 'vite.config.mjs')], { cwd: ROOT, env: { ...process.env, WHO: who }, encoding: 'utf8', shell: process.platform === 'win32' });
  if (result.status !== 0) throw new Error(`${result.stdout}${result.stderr}`);
}

/** One game on one size of screen. */
async function open(browser, url, size, query, sharp = 1) {
  const [width, height] = size.split('x').map(Number);
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: sharp, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = new Set();
  page.on('pageerror', (e) => errors.add(e.message));
  page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errors.add(m.text()));
  await page.addInitScript({ path: path.join(__dirname, 'fit.js') });
  await page.goto(`${url}/?${query}`);
  await page.waitForFunction(() => window.gallery, null, { timeout: 60_000 }).catch(() => { throw new Error(`the game does not start: ${[...errors].join(' | ')}`); });
  await page.evaluate(() => document.fonts.ready);
  const names = await page.evaluate(() => window.gallery.names);
  return { page, errors, names, close: () => context.close() };
}

/** Puts one moment on the page. What moves once, is shown as it ends. */
async function show(page, i, lang) {
  await page.evaluate(([i, lang]) => window.gallery.show(i, lang), [i, lang]);
  await page.waitForTimeout(80);
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) {
      try { animation.finish(); } catch { /* this one never ends */ }
    }
  });
  await page.waitForTimeout(30);
}

async function check(browser, url, who, regex) {
  const began = Date.now();
  const jobs = JOBS[who].filter((job) => regex.test(job.join(' '))).flatMap((job) => ['en', 'nl'].map((lang) => [...job, lang]));
  const found = new Map();
  const unread = [];
  let checked = 0;
  const add = (what, where) => found.set(what, [...(found.get(what) ?? []), where]);
  const work = async () => {
    for (let job; (job = jobs.shift()); ) {
      const [size, query, lang] = job;
      const game = await open(browser, url, size, query);
      // In small groups, so that no single call takes too long.
      for (let from = 0; from < game.names.length; from += 40) {
        const part = await game.page.evaluate(([lang, from]) => window.gallery.check(lang, from, from + 40), [lang, from]);
        checked += part.checked;
        for (const fault of part.found) {
          const [what, where] = fault.split(' @ ');
          if (!FINE.test(what)) add(`${size} ${lang} | ${what}`, `${where} (${query})`);
        }
      }
      for (const error of game.errors) add(`${size} ${lang} | ERROR ${error}`, query);
      unread.push(new Set((await game.page.evaluate(() => window.gallery.unread())).filter((name) => name.startsWith(lang) || name.startsWith(`words.${lang}`)).map((name) => `${lang} ${name}`)));
      await game.close();
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, os.availableParallelism()) }, work));
  // Only what no game at all has shown.
  const never = ['en', 'nl'].flatMap((lang) => {
    const lists = unread.filter((names) => [...names][0]?.startsWith(`${lang} `));
    return lists.length === 0 ? [] : [...lists[0]].filter((name) => lists.every((names) => names.has(name)));
  });
  const lines = [...found].sort(([a], [b]) => a.localeCompare(b)).map(([what, where]) => `${what} | ${where.length}x, for example ${where[0]}`);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `check-${who}.txt`), `${lines.join('\n')}\n`);
  fs.writeFileSync(path.join(OUT, `never-shown-${who}.txt`), `${never.map((name) => name.slice(3)).join('\n')}\n`);
  const kinds = Object.entries(Object.groupBy(lines, (line) => /\| (\w+)/.exec(line)[1])).map(([kind, list]) => `${kind} ${list.length}`).join(', ');
  console.log(`${who}: ${checked} screens in ${Math.round((Date.now() - began) / 1000)} s. Found: ${kinds || 'nothing'}. See tools/out/check-${who}.txt`);
}

async function photos(browser, url, folder, size, query, lang, regex, { sharp = Number(process.env.SHARP ?? 1), type = 'png' } = {}) {
  fs.mkdirSync(folder, { recursive: true });
  const game = await open(browser, url, size, query, sharp);
  const files = [];
  for (const [i, name] of game.names.entries()) {
    if (!regex.test(name)) continue;
    await show(game.page, i, lang);
    files.push(path.join(folder, `${name.replace(/[^\w-]+/g, '_')}-${lang}.${type}`));
    await game.page.screenshot({ path: files.at(-1), type, ...(type === 'jpeg' ? { quality: 86 } : {}) });
  }
  if (game.errors.size > 0) console.log(`Errors: ${[...game.errors].join(' | ')}`);
  await game.close();
  return files;
}

module.exports = { build, open, photos, show, pages: (who) => serve(path.join(OUT, 'screens', who), { index: `${who}.html` }) };

async function main([mode, who, ...rest]) {
  if (mode === 'build') {
    for (const one of who ? [who] : Object.keys(SCREENS)) build(one);
    return;
  }
  if (!SCREENS[who] || !['check', 'names', 'photos'].includes(mode)) throw new Error('Use: npm run screens -- <build | check | names | photos> <wall | phone | control> … See tools/README.md');
  const site = await module.exports.pages(who);
  const browser = await startBrowser();
  if (mode === 'check') await check(browser, site.url, who, new RegExp(rest[0] ?? '.'));
  else if (mode === 'names') console.log((await open(browser, site.url, '1280x720', rest[0] ?? '')).names.join('\n'));
  else {
    const [folder, size, query, lang, regex = '.'] = rest;
    const made = await photos(browser, site.url, path.resolve(OUT, folder), size, query, lang, new RegExp(regex));
    console.log(`${made.length} photos in ${path.resolve(OUT, folder)}`);
  }
  await browser.close();
  site.stop();
}
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
