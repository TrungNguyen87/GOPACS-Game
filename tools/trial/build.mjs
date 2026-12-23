/**
 * The trial page: the three screens side by side in one page without a server, with the four guides next to it.
 * The computer plays the other people, so somebody can try the game on their own.
 *
 *   npm run trial                                    builds tools/out/trial
 *   node tools/trial/try.cjs nl 1440x900 photos      plays it for a minute in the kind of box that a website puts it in
 */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SITE = join(ROOT, 'dist/client');
const PARTS = join(ROOT, 'tools/out/trial-parts');
const OUT = join(ROOT, 'tools/out/trial');
const GUIDES = ['players', 'spelers', 'game-master', 'spelleider'];
const FONTS = `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:ital,wght@0,500;0,700;1,500&family=Barlow+Semi+Condensed:wght@700;800&display=swap">`;

const run = (...args) => {
  const { status } = spawnSync('npx', args, { cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit'], shell: process.platform === 'win32' });
  if (status !== 0) process.exit(1);
};
const must = (good, what) => {
  if (!good) throw new Error(what);
};
const text = (...path) => readFileSync(join(...path), 'utf8');

run('vite', 'build', '--logLevel', 'warn');
run('vite', 'build', '-c', join(ROOT, 'tools/trial/vite.config.mjs'));
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'images'), { recursive: true });

// The game: its code and its styles go into the page itself.
let page = text(PARTS, 'index.html');
const script = /\n\s*<script type="module" crossorigin src="\.\/(.+?)"><\/script>/.exec(page);
const style = /\n\s*<link rel="stylesheet" crossorigin href="\.\/(.+?)">/.exec(page);
const code = text(PARTS, script[1]);
const css = text(PARTS, style[1]);
must(!/<\/script|<!--/i.test(code) && !/<\/style/i.test(css), 'the code would end the page too early');
page = page.replace(script[0], '').replace(style[0], () => `\n    <style>\n${css}\n    </style>`)
  .replace('  </body>', () => `    <script type="module">\n${code}\n    </script>\n  </body>`);
must(!page.includes(ROOT) && !/\/home\/|\/Users\/|\/tmp\//.test(page), 'the page names a folder of this computer');
writeFileSync(join(OUT, 'index.html'), page);

// The guides, as the game shows them, but without a link back: the page around them closes them.
const images = new Set();
for (const name of GUIDES) {
  let guide = text(SITE, `${name}.html`);
  for (const [link, file] of guide.matchAll(/<link rel="stylesheet"[^>]*href="\/(assets\/[^"]+)">/g)) {
    const own = text(SITE, file).replace(/@font-face\s*\{[^}]*\}/g, '');
    must(!own.includes('url('), `${file} needs another file`);
    guide = guide.replace(link, () => `<style>${own}</style>`);
  }
  guide = guide.replace(/<link rel="icon"[^>]*>/, () => FONTS)
    .replace(/\s*<div class="top">[\s\S]*?<\/div>/, '')
    .replace(/src="\/(images\/[^"]+)"/g, (_, image) => (images.add(image), `src="${image}"`))
    .replace(new RegExp(`href="/(${GUIDES.join('|')})"`, 'g'), 'href="$1.html"');
  must(!/(href|src)="\//.test(guide), `${name} still needs a server`);
  writeFileSync(join(OUT, `${name}.html`), guide);
}
for (const image of images) cpSync(join(SITE, image), join(OUT, image));

for (const file of readdirSync(OUT, { recursive: true }).sort()) {
  const { size } = statSync(join(OUT, file));
  if (!statSync(join(OUT, file)).isDirectory()) console.log(`tools/out/trial/${file}  ${Math.ceil(size / 1024)} kB`);
}
