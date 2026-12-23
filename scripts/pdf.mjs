#!/usr/bin/env node
/**
 * Makes the PDFs of the guides in docs/, from the same pages that the game shows.
 *
 *   npm run pdf
 *
 * It uses the Chrome, Chromium or Edge of this computer. Not found? Say where it is:
 *
 *   CHROME=/path/to/chrome npm run pdf
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SITE = join(ROOT, 'dist/client');
const PAGES = { players: 'PLAYERS', spelers: 'SPELERS', 'game-master': 'GAME-MASTER', spelleider: 'SPELLEIDER' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const PLACES = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/opt/pw-browsers/chromium',
];

const chrome = PLACES.find((path) => path && existsSync(path));
if (!chrome) {
  console.error('No Chrome, Chromium or Edge found. Use: CHROME=/path/to/chrome npm run pdf');
  process.exit(1);
}

const server = createServer(async (request, response) => {
  const path = normalize(new URL(request.url, 'http://localhost').pathname);
  const file = join(SITE, extname(path) ? path : `${path}.html`);
  let body = await readFile(file).catch(() => null);
  // The PDF would remember the address of this server, and that is gone in a moment.
  if (body && file.endsWith('.html')) body = String(body).replace(/<a href="\/[^"]*">([\s\S]*?)<\/a>/g, '$1');
  response.writeHead(body ? 200 : 404, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const origin = `http://127.0.0.1:${server.address().port}`;

let failed = false;
for (const [page, name] of Object.entries(PAGES)) {
  const out = join(ROOT, 'docs', `${name}.pdf`);
  // The time budget makes it wait for the fonts; without it the first page may come out in Arial.
  const args = ['--headless', '--virtual-time-budget=5000', '--no-proxy-server', '--no-pdf-header-footer', '--generate-pdf-document-outline', `--print-to-pdf=${out}`];
  // Chrome refuses to protect itself when it is started by the administrator, as in a container.
  if (process.getuid?.() === 0) args.push('--no-sandbox');
  const code = await new Promise((done) => spawn(chrome, [...args, `${origin}/${page}`], { stdio: 'ignore' }).on('error', () => done(1)).on('close', done));
  console.log(code === 0 ? `docs/${name}.pdf` : `docs/${name}.pdf could not be made`);
  failed ||= code !== 0;
}
server.close();
process.exit(failed ? 1 : 0);
