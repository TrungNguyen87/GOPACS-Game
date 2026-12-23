/**
 * Plays the trial page for some time, in a box as strict as on a website: no connections, only its own files and Google Fonts.
 *
 *   node tools/trial/try.cjs <en|nl> <width>x<height> <folder for photos> [seconds]
 */
const fs = require('node:fs');
const path = require('node:path');
const { OUT, playwright, serve } = require('../browser.cjs');

const [lang = 'en', size = '1440x900', folder = 'trial-photos', time = '60'] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const photos = path.resolve(OUT, folder);
const RULES = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; "
  + "img-src 'self' data: blob:; media-src data: blob:; connect-src 'none'; frame-src 'self'; worker-src blob:";
const BOX = `<!doctype html><style>html,body,iframe{margin:0;border:0;width:100%;height:100%;display:block}</style>
  <iframe sandbox="allow-scripts allow-same-origin allow-popups" allow="fullscreen" src="/index.html"></iframe>`;
/** Steps worth a photo. */
const WORTH = /^(lobby|level|auction:winter.open|hold:winter.*run|gate|order:eagles.open|match|debrief|reality)/;

(async () => {
  fs.mkdirSync(photos, { recursive: true });
  const site = await serve(path.join(OUT, 'trial'), { headers: { 'Content-Security-Policy': RULES }, extra: { '/box': BOX } });
  // The letters come from the internet, through the proxy if this computer has one.
  const proxy = process.env.HTTPS_PROXY;
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^no_proxy$/i.test(name)));
  const browser = await playwright().chromium.launch({ env, args: ['--proxy-bypass-list=127.0.0.1', '--autoplay-policy=no-user-gesture-required'], ...(proxy ? { proxy: { server: proxy, bypass: '127.0.0.1' } } : {}) });
  const page = await (await browser.newContext({ viewport: { width, height }, locale: lang === 'nl' ? 'nl-NL' : 'en-GB' })).newPage();
  const faults = new Set();
  page.on('pageerror', (e) => faults.add(e.message));
  page.on('console', (m) => m.type() === 'error' && !/wake-lock/.test(m.text()) && faults.add(m.text().slice(0, 200)));
  let shots = 0;
  const photo = (name) => page.screenshot({ path: path.join(photos, `${lang}-${size}-${String(shots++).padStart(2, '0')}-${name}.png`) });

  await page.goto(`${site.url}/box`);
  const game = page.frames()[1];
  await game.waitForSelector('.landing-card .btn');
  await page.waitForTimeout(1200);
  const fits = async (frame, where) => {
    const more = await frame.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (more > 0) faults.add(`${more} px too wide at ${where}`);
  };
  await fits(game, 'the cover');
  await photo('cover');
  for (const i of [0, 1]) {
    await game.locator('.landing-guides a').nth(i).click();
    await game.waitForSelector('.guide-box[open] iframe');
    await page.waitForTimeout(700);
    const guide = page.frames().at(-1);
    const { title, images } = await guide.evaluate(() => ({ title: document.querySelector('h1').innerText, images: [...document.images].every((image) => image.naturalWidth > 0) }));
    if (!images) faults.add(`a picture is missing in ${title}`);
    await fits(guide, title);
    await photo(`guide-${i}`);
    await game.locator('.guide-box button').click();
  }
  await game.locator('.landing-card .btn').click();
  await game.waitForSelector('.demo');
  const until = Date.now() + Number(time) * 1000;
  const steps = [];
  let since = 0;
  let taken = false;
  while (Date.now() < until) {
    const at = await game.evaluate(() => document.querySelector('.demo-big .stage')?.dataset.at);
    if (at !== steps.at(-1)) {
      steps.push(at);
      since = Date.now();
      taken = false;
      await fits(game, at);
    }
    const here = Date.now() - since;
    if (here > 900 && !taken) {
      taken = true;
      if (WORTH.test(at)) await photo(at.replace(/\W/g, '_'));
    }
    if (here > 1100) await game.locator('.demo-control button.next').first().click({ timeout: 500 }).catch(() => undefined);
    await page.waitForTimeout(120);
  }
  await photo('last');
  console.log(`${lang} ${size}: ${steps.length} steps, the last one is ${steps.at(-1)}. ${faults.size > 0 ? [...faults].join(' | ') : 'No errors'}. Photos in ${photos}`);
  await browser.close();
  site.stop();
  process.exit(faults.size > 0 ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
