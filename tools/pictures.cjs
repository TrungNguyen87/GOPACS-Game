/**
 * The pictures in the guides and the README, from the game as it is now: npm run pictures. After that: npm run pdf.
 * They go to docs/images: the big screen, the control screen with numbers, and five phones in a row, in both languages.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ROOT, startBrowser } = require('./browser.cjs');
const { build, open, pages, photos, show } = require('./screens/screens.cjs');

const IMAGES = path.join(ROOT, 'docs/images');
const NAMES = { en: { phones: 'phones', big: 'hold', control: 'control' }, nl: { phones: 'telefoons', big: 'vasthouden', control: 'regie' } };
/** One player from the first look to the first result. */
const PHONES = /^Bo .*(meet\/show start|auction:winter\/open start|call:evening\/ring start|hold:evening\/run run6|result:evening\/show start)/;
/** The numbers in the guide for the game master, and where they are on the control screen. */
const NUMBERS = [
  ['1', '.line-of-time .part.end', 1.15, 0.68],
  ['2', '.cue header', 0.5, 0.5],
  ['3', '.picture-copy', 0, 0.5],
  ['4', '.control-bar .clock', 1, 0.05],
  ['5', '.control-bar .next', 0.02, 0.05],
];

/** Five photos next to each other, each in the shape of a phone. */
async function strip(browser, files, out) {
  const page = await browser.newPage({ viewport: { width: 1900, height: 800 } });
  const phones = files.map((file) => `<span><img src="data:image/png;base64,${fs.readFileSync(file).toString('base64')}"></span>`).join('');
  await page.setContent(`<style>
    body { margin: 0 } div { display: inline-flex; gap: 24px; padding: 6px; background: #fff }
    span { padding: 6px; border-radius: 40px; background: #15181d } img { display: block; width: 320px; height: 574px; border-radius: 34px }
  </style><div>${phones}</div>`);
  await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth > 0));
  await page.locator('div').screenshot({ path: out, type: 'jpeg', quality: 86 });
  await page.close();
}

async function control(browser, url, lang, out) {
  const { page, names, close } = await open(browser, url, '1280x760', 'n=24&seed=11&same=1&at=https://spel.example.nl', 1.25);
  await page.clock.setFixedTime(new Date('2027-01-14T14:05:00'));
  await show(page, names.findIndex((name) => name.endsWith('auction:winter/open half')), lang);
  await page.evaluate((numbers) => {
    for (const [number, where, x, y] of numbers) {
      const box = document.querySelector(where).getBoundingClientRect();
      const dot = document.createElement('b');
      dot.textContent = number;
      dot.style.cssText = `position:fixed;z-index:99;left:${box.left + x * box.width - 17}px;top:${box.top + y * box.height - 17}px;width:34px;height:34px;border-radius:50%;
        background:#ffd782;color:#15181d;font:800 21px/34px Barlow,sans-serif;text-align:center;box-shadow:0 0 0 3px #15181d,0 2px 10px rgb(0 0 0/.5)`;
      document.body.append(dot);
    }
  }, NUMBERS);
  await page.screenshot({ path: out, type: 'jpeg', quality: 86 });
  await close();
}

(async () => {
  for (const who of ['wall', 'phone', 'control']) build(who);
  const sites = { wall: await pages('wall'), phone: await pages('phone'), control: await pages('control') };
  const browser = await startBrowser();
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'pictures-'));
  for (const [lang, names] of Object.entries(NAMES)) {
    const image = (name) => path.join(IMAGES, `${name}.jpg`);
    const five = await photos(browser, sites.phone.url, work, '390x700', 'n=12&seed=1', lang, PHONES, { sharp: 2 });
    if (five.length !== 5) throw new Error(`five phones expected, and not ${five.length}: did the name of a step change?`);
    await strip(browser, five, image(names.phones));
    const [big] = await photos(browser, sites.wall.url, work, '1600x900', 'n=24&seed=1', lang, /hold:evening\/run run6$/, { type: 'jpeg' });
    fs.copyFileSync(big, image(names.big));
    await control(browser, sites.control.url, lang, image(names.control));
    console.log(Object.values(names).map((name) => `docs/images/${name}.jpg`).join('  '));
  }
  await browser.close();
  Object.values(sites).forEach((site) => site.stop());
})().catch((e) => { console.error(e); process.exit(1); });
